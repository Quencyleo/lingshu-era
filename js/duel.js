import { titanWarnings } from './titanTerritory.js';
import { cancelField } from './duelField.js';
// 锁定预警、踏隙与还击。玩家的瞬时出手机会不进存档，也不写入敌方同步状态。
import { hasSimulationAuthority } from './coreRegistry.js';

export const LAST_BEAT = 0.26;
const COUNTER_TIME = 1.25;
const routes = new WeakMap();
const counters = new WeakMap();
const marks = new WeakMap();
const volleys = new WeakMap();

// 与地面预警使用同一原点、方向和边缘。以脚下投影判定，没有隐藏外扩。
export function withinStrike(part, target) {
  if (!part || !target) return false;
  const x = target.x - part.x, y = target.y - part.y;
  if (part.shape === 'circle') return x*x + y*y <= part.radius*part.radius;
  if (part.shape === 'ring') {
    const r = Math.hypot(x,y);
    return r >= part.innerRadius && r <= part.radius;
  }
  const c = Math.cos(part.angle), s = Math.sin(part.angle);
  const along = x*c + y*s;
  if (part.shape === 'cone') {
    const range = Math.hypot(x,y);
    return range <= part.range && along + 1e-7 >= Math.cos(part.halfAngle) * range;
  }
  return part.shape === 'rail' && along >= 0 && along <= part.length
    && Math.abs(y*c - x*s) <= part.width/2;
}

function dropCounter(p) {
  const current = counters.get(p);
  if (current && marks.get(current.enemy) === current) marks.delete(current.enemy);
  counters.delete(p);
}

export function tickDuel(game,dt) {
  const p = game.player;
  if (!(p.dashTimer > 0) || p.downed) routes.delete(p);
  const c = counters.get(p);
  if (c && ((c.life -= dt) <= 0 || c.enemy.hp <= 0 || p.downed || p.hp <= 0 || c.layer !== game.activeLayer)) {
    dropCounter(p);
  }
}

// 只在起步时检查一次。多人客端只读主机下发的预警，绝不推进怪物状态。
export function beginDash(game) {
  const p = game.player;
  routes.delete(p);
  const authority = hasSimulationAuthority(game);
  let best = null;
  const consider = (enemy, part, time, zones) => {
    if (!(time > 0 && time <= LAST_BEAT) || (best && time >= best.time) || !withinStrike(part,p)) return;
    best = { enemy, zones:zones || [part], time, x:p.x, y:p.y, layer:game.activeLayer };
  };
  for (const en of game.getCurrentEnemies?.() || game.enemies?.[game.activeLayer] || []) {
    if (!(en?.hp > 0)) continue;
    if (!authority) {
      for (const part of en._netHints?.parts || []) consider(en,part,part.timer,en._netHints.parts);
      continue;
    }
    if (en.stunTimer > 0 || en.moraleFleeTimer > 0) continue;
    for (const part of en._tell?.parts || []) consider(en,part,en._tell.timer,en._tell.parts);
    if (en.isColossalTitan) {
      const threats = titanWarnings(en);
      for (const part of threats) consider(en,part,part.timer,threats);
    }
    const st = en.bossPattern;
    if (st?.telegraph) consider(en,st.telegraph,st.telegraph.timer);
    if (st?.echoSlam) consider(en,st.echoSlam.telegraph,st.echoSlam.timer);
  }
  if (best) routes.set(p,best);
}

// 必须真正穿出原有预警。撞墙原地空闪、走在范围外或朝圈心冲刺都不奖励。
export function finishDash(game) {
  const p = game.player, route = routes.get(p);
  if (!route) return false;
  routes.delete(p);
  const { enemy, zones, x, y, layer } = route;
  if (game.activeLayer !== layer || enemy.hp <= 0 || p.hp <= 0 || p.downed || !(p.dashInvuln > 0)
    || Math.hypot(p.x-x,p.y-y) < 16 || zones.some(zone=>withinStrike(zone,p))) return false;
  dropCounter(p);
  const c = { enemy, life:COUNTER_TIME, layer };
  counters.set(p,c);
  marks.set(enemy,c);
  p.qi = Math.min(p.maxQi || Infinity,(p.qi || 0)+4);
  if (p.atkCd > 0.08) p.atkCd = 0.08;
  game.spawnParticles?.(p.x,p.y-6,'#75e1ce',9);
  game.spawnFloat?.(p.x,p.y-32,'踏隙 · 回气 4','#8ff1da');
  return true;
}

// 只有获得机会后亲自打出的招式可消耗一次。旧弹、余焰、召唤物与阵法不会抢走反击。
export function tagVolley(game,start) {
  const c = counters.get(game.player);
  if (!c || !game.projectiles) return;
  for (let i=start;i<game.projectiles.length;i++) {
    const pr = game.projectiles[i];
    if (pr?.from === 'player' && !pr.isRemote) volleys.set(pr,c);
  }
}

export function consumeCounter(game,enemy,opts) {
  if (!opts?.fromPlayer || opts.isChain || opts.fromRemote || opts.fromCoop) return false;
  const p = game.player, c = counters.get(p);
  if (!c || c.enemy !== enemy || c.layer !== game.activeLayer || p.downed || p.hp <= 0) return false;
  if (!opts.directStrike && volleys.get(opts.projectile) !== c) return false;
  dropCounter(p);
  game.spawnParticles?.(enemy.x,enemy.y-10,'#75e1ce',12);
  game.spawnFloat?.(enemy.x,enemy.y-42,'还击 ×1.6','#8ff1da');
  return true;
}

export function cueFor(enemy,hints) {
  const mark = marks.get(enemy);
  if (mark) return 'duel_riposte';
  if (enemy.stunTimer > 0 || enemy.moraleFleeTimer > 0) return null;
  const t = enemy._tell?.timer ?? enemy.bossPattern?.telegraph?.timer ?? enemy.bossPattern?.echoSlam?.timer ?? hints?.parts?.[0]?.timer;
  if (!(t > 0 && t <= LAST_BEAT)) return null;
  const st = enemy.bossPattern;
  const braced = hints || (st && (st.state !== 'windup' || st.totalPatternsExecuted < (st.bracedUntil || 0)));
  if (braced && (st?.telegraph?.shape || hints?.parts?.[0]?.shape) === 'ring') return null;
  return braced ? 'duel_step' : 'duel_opening';
}

export function canInterrupt(game,enemy,pressure) {
  if (!pressure || !hasSimulationAuthority(game) || !(enemy.hp > 0) || enemy.stunTimer > 0) return false;
  const st = enemy.bossPattern;
  const time = enemy.isBoss ? st?.telegraph?.timer : enemy._tell?.timer;
  if (!(time > 0 && time <= LAST_BEAT)) return false;
  if (!enemy.isBoss) return true;
  if (st.state !== 'windup' || !st.activeMove || st.totalPatternsExecuted < (st.bracedUntil || 0)) return false;
  const shape = st.telegraph.shape;
  return pressure === 'finisher' || pressure === 'hammer' || (pressure === 'spear' && shape === 'rail')
    || (pressure === 'backstab' && shape === 'cone') || (pressure === 'guard' && shape !== 'circle');
}

export function interruptOrdinary(game,enemy) {
  if (!hasSimulationAuthority(game) || enemy?.isBoss || !enemy?._tell) return false;
  cancelField(enemy,2.4);
  if (enemy.typeId==='shadow_splitter') enemy.splitSealed=true;
  enemy.stunTimer = Math.max(0.95,enemy.stunTimer || 0);
  enemy.vulnerableTimer = enemy.stunTimer;
  enemy.vulnerableMult = 1.5;
  enemy.atkCd = Math.max(1.25,enemy.atkCd || 0);
  game.spawnFloat?.(enemy.x,enemy.y-36,enemy.splitSealed?'截招封影':'截招','#ffe19d');
  game.audio?.play?.('crit_crunch');
}

// 三把剑保留连击、破招与誓约。收招生成的护弧、剑气和余火都由战斗时钟驱动。
export function finishSword(game,w,angle,stats,tempered,hit,hot) {
  const p=game.player;
  const base={
    from:'player',weaponId:w.id,x:p.x,y:p.y,vx:0,vy:0,dmg:0,
    forged:tempered,kind:'sword',angle,
  };
  if (w.id==='wood_sword') {
    const life=tempered?0.65:0.35;
    game.projectiles.push({...base, art:'ward', zone:'guard_arc', life,maxLife:life,
      color:'#a1e9b2', capacity:tempered?3:1});
  } else if (w.id==='steel_sword') {
    const speed=485;
    game.projectiles.push({...base, art:'edge', color:'#b6eaff',
      vx:Math.cos(angle)*speed,vy:Math.sin(angle)*speed,life:224/speed,
      dmg:Math.round(stats.dmg*0.90),pierce:2,ignoreShield:tempered,
      enemyHits:hit,hitBeasts:hit});
  } else if (w.id==='flame_blade' && hot) {
    game.projectiles.push({...base,art:'ember', zone:'ember_field', x:hot.x,y:hot.y,
      life:0.25,maxLife:0.25,radius:62,color:'#ff9859',dmg:Math.round(stats.dmg*0.72)});
  }
}

// 首次击中的印记只属于本地射手，不写入怪物档、快照或战利品。
const sightingByPlayer=new WeakMap();
const sightingByEnemy=new WeakMap();
function clearSight(p) {
  const tag=sightingByPlayer.get(p);
  if (tag && sightingByEnemy.get(tag.enemy)===tag) sightingByEnemy.delete(tag.enemy);
  sightingByPlayer.delete(p);
}
export function tickSight(game,dt) {
  const p=game.player, tag=sightingByPlayer.get(p);
  if (tag && ((tag.life-=dt)<=0 || tag.enemy.hp<=0 || tag.layer!==game.activeLayer
      || p.weapon!==tag.weapon || p.downed || !(p.hp>0))) clearSight(p);
}
export function techniqueCue(en) {
  return sightingByEnemy.get(en);
}

function plantSight(game,pr,en,angle) {
  const p=game.player;
  clearSight(p);
  if (!(en.hp>0) || p.weapon!==pr.weaponId) return;
  const tag={enemy:en,angle,weapon:pr.weaponId,art:pr.art,life:pr.art==='brand'?2.4:1.6,layer:game.activeLayer};
  sightingByPlayer.set(p,tag);
  sightingByEnemy.set(en,tag);
}

// 祝福额外分出的侧刃保留原有轨迹，不重复触发主武器技法。
export function shapeVolley(game,start,aimX,aimY,angle,tempered) {
  const p=game.player;
  for (let i=start;i<game.projectiles.length;i++) {
    const pr=game.projectiles[i];
    if (pr.isBlessingSplit || pr.from!=='player') continue;
    const id=pr.weaponId;
    if (id==='rune_pistol' || id==='spirit_rifle') {
      pr.art=id==='rune_pistol'?'brand':'arc';
      pr.color=pr.art==='brand'?'#ffbe79':'#67ddf2';
      pr.originX=p.x;
      pr.originY=p.y;
      pr.forged=tempered;
    } else if (id==='flying_sword' || id==='quantum_saber') {
      const speed=Math.hypot(pr.vx,pr.vy);
      const target=Math.max(24,Math.min(speed*pr.life,Math.hypot(aimX-p.x,aimY-p.y)));
      pr.forged=tempered;
      pr.angle=angle;
      if (id==='flying_sword') {
        const cross=Math.cos(angle)*pr.vy-Math.sin(angle)*pr.vx;
        Object.assign(pr,{ art:'triad', side:Math.abs(cross)<0.01?0:Math.sign(cross),
          advance:0, speed, target, color:tempered?'#bbf2ff':'#72e9c6' });
      } else {
        Object.assign(pr,{ art:'fault',life:target/speed,pierce:0,color:'#e6aafa' });
      }
    }
  }
}

// 两翼先向外分开，再于准星交汇。按解析曲线取每帧位移，仍由原扫掠碰撞处理墙和盾。
export function bendSword(pr,dt) {
  const d0=pr.advance,d1=d0+pr.speed*dt;
  const width=Math.min(64,pr.target*0.28);
  const offset=d=>d<pr.target ? width*Math.sin(d*Math.PI/pr.target) : -Math.min(88,(d-pr.target)*0.35);
  const side=(offset(d1)-offset(d0))*pr.side/dt;
  pr.vx=pr.speed*Math.cos(pr.angle)-side*Math.sin(pr.angle);
  pr.vy=pr.speed*Math.sin(pr.angle)+side*Math.cos(pr.angle);
  pr.advance=d1;
}

export function leaveFault(game,pr) {
  if (pr.from!=='player' || pr.isRemote) return;
  game.projectiles.push({
    from:'player',weaponId:pr.weaponId,affixSnap:pr.affixSnap,art:'fault',
    x:pr.x,y:pr.y,vx:0,vy:0,kind:'sword',zone:'fault_line',angle:pr.angle+Math.PI/2,
    life:0.22,maxLife:0.22,radius:108,forged:pr.forged,color:'#eba5ff',dmg:Math.round(pr.dmg*0.7),
  });
}

function pulse(game,pr,enemies,damageEnemy,except=null) {
  const authoritative=hasSimulationAuthority(game);
  for (const en of enemies) {
    if (!en || en===except || en.hp<=0 || en._burrowed || en._riftDespawnPending
        || Math.hypot(en.x-pr.x,en.y-pr.y)>pr.radius) continue;
    damageEnemy(game,en,pr.dmg,pr.color,pr.x,pr.y,{fromPlayer:true,isChain:true,
      holdPosition:true,weaponId:pr.weaponId,affixSnap:pr.affixSnap});
    if (authoritative && pr.art==='ember' && en.hp>0) en.burnTimer=Math.max(en.burnTimer||0,2.5);
  }
  game.effects.push({type:'shockwave',x:pr.x,y:pr.y,radius:pr.radius,life:0.32,maxLife:0.32,color:pr.color});
  game.spawnParticles?.(pr.x,pr.y,pr.color,9);
  game.audio?.play?.(pr.art==='ember'?'fireball':'magic');
}

export function onTechniqueHit(game,pr,en,enemies,damageEnemy) {
  if (pr.from!=='player' || pr.isRemote || en.speciesId || en._burrowed || en._riftDespawnPending) return;
  if (pr.art==='fault') return leaveFault(game,pr);
  if (pr.art!=='arc' && pr.art!=='brand') {
    if (!pr.forged || !hasSimulationAuthority(game) || !(en.hp>0)) return;
    if (pr.art==='edge') en.shredTimer=Math.max(en.shredTimer||0,3);
    if (pr.art==='link') en.slowTimer=Math.max(en.slowTimer||0,1.25);
    if (pr.art==='triad' && pr.side && Math.abs(pr.advance-pr.target)<=45) {
      en.frostSlowTimer=Math.max(en.frostSlowTimer||0,1.5);
      game.spawnParticles?.(en.x,en.y,'#c3f4ff',5);
    }
    return;
  }
  const p=game.player;
  if (p.weapon!==pr.weaponId || p.downed || p.hp<=0) return;
  const tag=sightingByPlayer.get(p);
  const last=tag?.weapon===pr.weaponId && tag.layer===game.activeLayer && tag.life>0?tag.enemy:null;
  const angle=Math.atan2(pr.originY-en.y,pr.originX-en.x);
  if (pr.art==='brand') {
    if (last!==en) return plantSight(game,pr,en,angle);
    if (Math.cos(angle-tag.angle)>Math.cos(Math.PI/8)) return;
    clearSight(p);
    const dmg=Math.round(pr.dmg*1.55);
    damageEnemy(game,en,dmg,'#ffcd81',pr.originX,pr.originY,
      {fromPlayer:true,isChain:true,isHeavy:true,weaponId:pr.weaponId,affixSnap:pr.affixSnap});
    game.spawnParticles?.(en.x,en.y,'#ffdba5',9);
    game.audio?.play?.('crit_crunch');
    if (pr.forged) pulse(game,{...pr,x:en.x,y:en.y,dmg:Math.round(pr.dmg*0.85),radius:64},enemies,damageEnemy,en);
    return;
  }
  if (last && last!==en && last.hp>0 && !last._burrowed && enemies.includes(last)) {
    const dx=last.x-en.x,dy=last.y-en.y,d=Math.hypot(dx,dy);
    if (d>1 && d<=(pr.forged?288:192)) {
      const speed=860;
      game.projectiles.push({
        from:'player',kind:'bullet',art:'link',forged:pr.forged,weaponId:pr.weaponId,
        x:en.x,y:en.y,originX:en.x,originY:en.y, vx:dx/d*speed,vy:dy/d*speed,
        dmg:Math.round(pr.dmg*0.68),life:(d+9)/speed,affixSnap:pr.affixSnap,
        pierce:5,enemyHits:new Set([en]),color:'#90eafe',
      });
      game.audio?.play?.('lightning');
    }
  }
  plantSight(game,pr,en,angle);
}

export function tickTechniqueZone(game,pr,enemies,dt,damageEnemy) {
  const p=game.player;
  pr.life-=dt;
  if (pr.zone==='guard_arc') {
    if (!p || p.downed || !(p.hp>0)) return true;
    pr.x=p.x; pr.y=p.y;
    const c=Math.cos(pr.angle),s=Math.sin(pr.angle);
    for (const other of game.projectiles) {
      if (!other || other.from!=='enemy' || other.splash || other.reflected || !(other.life>0)) continue;
      const dx=other.x-p.x,dy=other.y-p.y,d=Math.hypot(dx,dy);
      if (d>63 || dx*c+dy*s<d*0.32 || dx*other.vx+dy*other.vy>=0) continue;
      other.life=0;
      game.spawnParticles?.(other.x,other.y,'#bbeaa4',7);
      game.audio?.play?.('shield_reflect');
      if (--pr.capacity<=0) return true;
    }
    return pr.life<=1e-8;
  }
  if (pr.life>1e-8) return false;
  if (pr.zone==='ember_field') {
    pulse(game,pr,enemies,damageEnemy);
    if (!pr.forged || pr.echo) return true;
    pr.echo=true; pr.life=pr.maxLife=0.42; pr.radius=91;
    return false;
  }
  if (pr.zone==='fault_line') {
    const hits=new Set(),beasts=new Set(),speed=680;
    for(const sign of [-1,1]) {
      game.projectiles.push({
        from:'player',weaponId:pr.weaponId,affixSnap:pr.affixSnap,kind:'sword',art:'cut',
        x:pr.x,y:pr.y,vx:Math.cos(pr.angle)*speed*sign,vy:Math.sin(pr.angle)*speed*sign,
        life:pr.radius/speed,dmg:pr.dmg,pierce:4,enemyHits:hits,hitBeasts:beasts,color:pr.color,
      });
    }
    game.audio?.play?.('sword');
    if (!pr.forged || pr.echo) return true;
    pr.angle+=Math.PI/2; pr.echo=true; pr.life=pr.maxLife=0.19;
    return false;
  }
  return true;
}
