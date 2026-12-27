// 地面射术。姿态属于操作者，单轮命中记录只随实际发出的投射物存活。
import { hasSimulationAuthority } from './coreRegistry.js';

export const SHOOTING_ARTS=Object.freeze({
  horn_longbow: {
    name:'引弓', short:'穿云角弓', kind:'broadhead', hold:.7,
    beats:['移动中随射','停步 0.7 秒拉满','强矢穿过三敌'],
    desc:'静立 0.7 秒后满弓，箭速提高 30%，射程延长两成，增伤 65%。每箭最多连穿三敌。',
  },
  chukonu_crossbow: {
    name:'拨弩', short:'诸葛连弩', kind:'bolt',
    beats:['首箭点中前锋','左键按住划向侧翼','余箭转向新准星'],
    desc:'一扣四矢。按住左键并移动准星，未发出的短矢会逐支转向，可边走边扫过一排敌人。',
  },
  matchlock_musket: {
    name:'迎击', short:'火绳重铳', kind:'lead',
    beats:['远铳贯穿两敌','守到三格内','重铅破盾打断'],
    desc:'一枪穿两敌，无视正面格挡。三格内铅弹增伤 35%、加重击退，并能在最后一刻打断普通敌人的蓄力。',
  },
  flintlock_duals: {
    name:'分火', short:'燧发双铳', kind:'split',
    beats:['准星指向主敌','副铳寻找侧敌','无侧敌则合击'],
    desc:'每发弹药左右双铳齐射。副铳瞄向前方可见的第二敌人。只有一敌时两路弹丸在准星处交汇。',
  },
  hand_crank_gatling: {
    name:'定轴', short:'手摇转管炮', kind:'brass',
    beats:['持续摇柄提速','转速升至六成','站稳使散射收束'],
    desc:'连发提速至 2.2 倍。预热六发后站稳，散射缩至两成。停火 0.45 秒或换枪后需重新预热。',
  },
  tactical_smg: {
    name:'侧步', short:'战术冲锋枪', kind:'streak',
    beats:['面向敌人','横移半格','收束弹道追击'],
    desc:'朝准星侧向移动半格后进入走射，散射缩至四分之一、增伤 24%。持续横移可维持。',
  },
  assault_carbine: {
    name:'凿甲', short:'三连发步枪', kind:'burst',
    beats:['同一轮三连射','前两弹稳住目标','三弹全中凿穿护甲'],
    desc:'单轮三弹连中同一敌人，末弹穿透一敌，伤害提高 70%，并使原目标破甲 2.4 秒。',
  },
  anti_materiel_sniper: {
    name:'屏息', short:'反器材狙击枪', kind:'needle', hold:.45,
    beats:['静立瞄准单敌','跟住 0.45 秒','锁定必暴击'],
    desc:'静立并将准星保持在可见敌人身上 0.45 秒，下一枪对锁定目标必暴击。穿透五敌，暴击倍率另加 0.8。',
  },
  rotary_minigun: {
    name:'贯流', short:'电驱机枪', kind:'rotor',
    beats:['双管交错连射','预热至满速','每四轮交替贯穿'],
    desc:'双管连发提速至 2.2 倍。满速后每四轮有一发穿甲弹，左右管交替射出，穿过正面格挡和两名敌人。',
  },
});

const posture=new WeakMap(), bursts=new WeakMap();
const mobileSlow=.16;
const artFor=id=>Object.hasOwn(SHOOTING_ARTS,id)?SHOOTING_ARTS[id]:null;
const clamp=(n,hi)=>Math.max(0,Math.min(hi,n));
const spin=id=>id==='hand_crank_gatling' || id==='rotary_minigun';
const clear=(game,enemy,visible)=>!visible || visible(game.getCurrentWorld?.(),
  game.player.x,game.player.y,enemy.x,enemy.y);

function state(game,id) {
  const p=game.player;
  let st=posture.get(p);
  if (!st || st.id!==id || st.layer!==game.activeLayer) {
    st={id,layer:game.activeLayer,x:p.x,y:p.y,planted:0,burst:0,loaded:0,spin:0,elapsed:0,side:0,moving:false};
    posture.set(p,st);
  }
  return st;
}

function marked(game,x,y,visible) {
  const p=game.player;
  let pick=null, best=Infinity;
  for (const enemy of game.getCurrentEnemies?.() || []) {
    if (!(enemy.hp>0) || enemy._burrowed || enemy.speciesId) continue;
    const d=Math.hypot(enemy.x-x,enemy.y-y);
    if (d>=(enemy.isBoss?30:18) || d>=best || Math.hypot(enemy.x-p.x,enemy.y-p.y)>540) continue;
    if (!clear(game,enemy,visible)) continue;
    pick=enemy;
    best=d;
  }
  return pick;
}

export function tickArms(game,dt,visible) {
  const p=game.player, id=p.weapon, art=artFor(id);
  if (!art || p.downed || p.hp<=0 || p.inVehicleId || p.seatedAtPalace) {
    posture.delete(p);
    return;
  }
  if (!(dt>0)) return;
  const st=state(game,id), dx=p.x-st.x, dy=p.y-st.y;
  st.x=p.x; st.y=p.y;
  const stride=Math.hypot(dx,dy);
  st.moving=stride>.025 || p.dashTimer>0;
  st.elapsed+=dt;
  if (spin(id) && st.elapsed>=.45-1e-8) st.burst=st.spin=0;
  const x=game.mouse?.worldX,y=game.mouse?.worldY;
  const aiming=Number.isFinite(x) && Number.isFinite(y);
  if (art.hold) {
    st.planted=st.moving?0:Math.min(art.hold,st.planted+dt);
    if (id==='anti_materiel_sniper') {
      const foe=!st.moving && aiming ? marked(game,x,y,visible) : null;
      st.loaded=foe ? Math.min(art.hold,(st.focus===foe?st.loaded:0)+dt) : 0;
      st.focus=foe;
    } else st.loaded=st.planted;
  } else if (id==='tactical_smg') {
    const aim=aiming ? Math.atan2(y-p.y,x-p.x) : p.facing || 0;
    const across=Math.abs(dx*Math.sin(aim)-dy*Math.cos(aim));
    if (across>stride*.65 && stride<dt*620 && !(p.dashTimer>0)) {
      st.side=mobileSlow;
      st.loaded=Math.min(16,st.loaded+across);
    } else {
      st.side=Math.max(0,st.side-dt);
      if (!st.side || stride>=dt*620) st.loaded=0;
    }
  }
}

export function armsGauge(game) {
  const p=game.player, id=p.weapon, st=posture.get(p), art=artFor(id);
  if (!art || !st || st.id!==id || st.layer!==game.activeLayer) return null;
  let fill=0, ready=false;
  if (art.hold || id==='tactical_smg') {
    fill=st.loaded/(art.hold || 16);
    ready=fill>=1-1e-8;
  } else if (spin(id)) {
    fill=st.spin/10;
    ready=id==='hand_crank_gatling' ? !st.moving && st.spin>=6 : st.spin===10;
  } else if (id==='matchlock_musket') {
    fill=Number((game.getCurrentEnemies?.() || []).some(en=>en.hp>0 && !en._burrowed &&
      Math.hypot(en.x-p.x,en.y-p.y)<=96));
    ready=!!fill;
  } else return null;
  return fill>0 ? {id,kind:art.kind,fill:Math.min(1,fill),ready} : null;
}

export function sightedShot(game,w,x,y,visible) {
  const p=game.player,st=state(game,w.id);
  const charged=st.loaded>=SHOOTING_ARTS.anti_materiel_sniper.hold-1e-8;
  const target=charged && !st.moving && Math.hypot(st.x-p.x,st.y-p.y)<1 && marked(game,x,y,visible);
  st.loaded=st.planted=0;
  return target && target===st.focus ? target : null;
}

function secondBarrel(game,w,tx,ty,angle,visible) {
  const p=game.player;
  let first=null,second=null,near=Infinity,next=Infinity;
  for(const enemy of game.getCurrentEnemies?.() || []) {
    if (!(enemy.hp>0) || enemy._burrowed || enemy.speciesId) continue;
    const x=enemy.x-p.x,y=enemy.y-p.y,d=Math.hypot(x,y);
    if (d>w.range || x*Math.cos(angle)+y*Math.sin(angle)<d*.55 || !clear(game,enemy,visible)) continue;
    const aimDist=Math.hypot(enemy.x-tx,enemy.y-ty);
    if (aimDist<near) {
      second=first; next=near; first=enemy; near=aimDist;
    } else if (aimDist<next) { second=enemy; next=aimDist; }
  }
  return near<60 ? second : null;
}

export function opening(game,w,x,y,angle,visible) {
  const p=game.player, id=w.id, art=artFor(id);
  if (!art) return {};
  const st=state(game,id);
  const plan={kind:art.kind};
  if (id==='horn_longbow') {
    if (st.loaded>=art.hold-1e-8 && Math.hypot(st.x-p.x,st.y-p.y)<1) {
      plan.kind='longshaft'; plan.velocity=1.3; plan.power=1.65; plan.range=1.2;
    }
    st.loaded=st.planted=0;
  } else if (id==='flintlock_duals') {
    plan.secondary=secondBarrel(game,w,x,y,angle,visible);
  } else if (id==='assault_carbine') {
    plan.volley={hits:0};
  } else if (id==='tactical_smg' && st.loaded>=16) {
    plan.scatter=.25; plan.power=1.24; plan.kind='rush';
  } else if (spin(id)) {
    if (st.elapsed>=.45-1e-8) st.spin=st.burst=0;
    st.elapsed=0;
    st.spin=Math.min(10,st.spin+1);
    p.atkCd/=1+st.spin*.12;
    if (id==='hand_crank_gatling') {
      if (!st.moving && st.spin>=6) plan.scatter=.2;
    } else if (st.spin===10 && ++st.burst%4===0) plan.tracer=(st.burst/4-1)%2;
  }
  return plan;
}

export function loadRound(game,pr,plan,index,tx,ty) {
  if (!plan.kind) return;
  pr.round=plan.kind;
  if (plan.volley) {
    bursts.set(pr,plan.volley);
    pr.burstIndex=index;
  }
  if (plan.kind==='bolt' && index>0) pr.follow=game.activeLayer;
  if (plan.kind==='lead') {
    pr.muzzleX=pr.x; pr.muzzleY=pr.y;
  }
  if (plan.kind==='split') {
    const other=index===1 && plan.secondary;
    const a=Math.atan2((other?other.y:ty)-pr.y,(other?other.x:tx)-pr.x);
    const speed=Math.hypot(pr.vx,pr.vy);
    pr.vx=Math.cos(a)*speed; pr.vy=Math.sin(a)*speed;
  } else if (index===plan.tracer) {
    pr.pierce=2;
    pr.ignoreShield=true;
    pr.round='hot';
  }
}

export function guideBolt(game,pr) {
  const p=game.player, layer=pr.follow;
  pr.follow=null;
  const mouse=game.mouse;
  if (!mouse?.down || !Number.isFinite(mouse.worldX) || !Number.isFinite(mouse.worldY) ||
      pr.from!=='player' || pr.isRemote || p.downed || p.weapon!==pr.weaponId ||
      game.activeLayer!==layer || Math.hypot(p.x-pr.x,p.y-pr.y)>64) return;
  const a=Math.atan2(mouse.worldY-p.y,mouse.worldX-p.x);
  const speed=Math.hypot(pr.vx,pr.vy);
  pr.x=p.x; pr.y=p.y;
  pr.vx=Math.cos(a)*speed; pr.vy=Math.sin(a)*speed;
}

export function roundImpact(pr,enemy) {
  if (pr.isRemote || pr.from!=='player' || pr.reflected || pr.isBlessingSplit) return null;
  if (pr.round==='lead' && Math.hypot(enemy.x-pr.muzzleX,enemy.y-pr.muzzleY)<=96) {
    return {dmg:Math.round(pr.dmg*1.35),pressure:'musket',knockback:240};
  }
  const volley=bursts.get(pr);
  if (!volley) return null;
  bursts.delete(pr);
  if (!volley.hits) volley.target=enemy;
  if (volley.hits!==pr.burstIndex || volley.target!==enemy) { volley.hits=-1;return null; }
  if (++volley.hits<3) return {dmg:pr.dmg,stable:true};
  pr.pierce=1;
  return {dmg:Math.round(pr.dmg*1.7),shred:true};
}

export function finishRound(game,en,result) {
  if (!result?.shred) return;
  if (en.hp>0 && hasSimulationAuthority(game)) en.shredTimer=Math.max(en.shredTimer || 0,2.4);
  game.spawnParticles?.(en.x,en.y,'#ffb778',7);
}
