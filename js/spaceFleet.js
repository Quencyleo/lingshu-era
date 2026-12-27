// 舰籍随船保存。只有出航时实际编入战斗的本地舰艇参与检修结算。
import { storedUnits } from './coreOverhaul.js';
import { impactTime, aimedPod, aimsAtPost } from './spaceFront.js';

export const HELMS = Object.freeze({
  swift_corvette: {velocity:1240,fire:'双联点射', hint:'高速侧移，跃迁后 1.6 秒追加脉冲。', speed:1.2,turn:15,period:.11,armor:.91,shield:.95},
  mining_barge: {velocity:860,fire:'聚焦矿钻', hint:'贴近至 450 内持续开火，三束聚焦。碎岩快，吸矿远。', speed:.86,turn:8,period:.15,armor:1.17,shield:.94},
  torpedo_frigate: {fire:'舷侧齐雷', hint:'准星锁敌，六枚重雷从两舷包抄。', speed:.94,turn:10,period:.84,armor:1,shield:1.06},
  sword_cruiser: {velocity:1130,fire:'游刃剑匣', hint:'松开左键蓄剑，近身剑能截弹。再次开火齐放。', speed:1.06,turn:13,period:.2,armor:1,shield:1.09},
  aegis_carrier: {fire:'蜂群轮射', hint:'四架舰载机轮射，第四轮回充附近友军护盾。', speed:.88,turn:9,period:.16,armor:1.12,shield:1.24},
  dreadnought_titan: {velocity:1780,fire:'贯甲光矛', hint:'轴向重炮贯穿三艘护卫。低速定向开火增伤。', speed:.78,turn:6.6,period:.78,armor:1.31,shield:1.08},
});

export const MODULES = Object.freeze({
  boost: {name:'云梭喷口',hint:'推进提速 15%，挂帅时跃迁冷却缩短 25%。',cost:{copper:6,battery:2}},
  screen: {name:'玄鳞装甲',hint:'护盾耗尽后的舰体损伤降低 30%。',cost:{iron:8,spirit_stone:3}},
  relay: {name:'追星阵列',hint:'每隔 1.8 秒随主武器追加一对追击弹。',cost:{chip:3,battery:1,copper:4}},
});
const owns = (table,key) => typeof key === 'string' && Object.hasOwn(table,key);
const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export function integrity(ship, hull = ship.hull) {
  return Number.isFinite(ship.integrity) ? clamp(Math.round(ship.integrity),0,hull) : hull;
}
export function loadService(raw, hull) {
  const fitted = Object.keys(MODULES).filter(k=>Array.isArray(raw.fitted) && raw.fitted.includes(k));
  return {integrity:integrity(raw,hull),fitted,mount:fitted.includes(raw.mount)?raw.mount:null};
}
export function serviceQuote(ship, action, st, facilities) {
  const hp = integrity(ship);
  const workshop = st.orbitalStarportLevel >= 1 ||
    facilities?.sites?.some(s=>s.kind==='surface_shipyard' && s.powered);
  if (action === 'command') return hp > 0 ? {cost:{}} : {reason:'disabled'};
  if (action === 'repair' || action === 'contract' || action === 'redeem') {
    if (hp >= ship.hull) return {reason:'full'};
    const loss = ship.hull-hp;
    if (action === 'redeem') return st.yardCredit ? {cost:{}} : {reason:'no_credit'};
    if (action === 'contract') return {cost:{credits:Math.ceil(loss/4)+24}};
    return {cost:{iron:Math.ceil(loss/(workshop?160:90)), copper:Math.ceil(loss/(workshop?350:210))}};
  }
  if (!owns(MODULES,action)) return {reason:'unknown_module'};
  if (ship.fitted?.includes(action)) return {cost:{},owned:true};
  return {cost:MODULES[action].cost, reason:workshop ? null : 'need_yard'};
}

// 星港个人账册。重复选择已装配模块只拆装，永不重复消耗，也不返还材料。
export function serviceShip(game, st, facilities, uid, action) {
  if (game.isHost===false && !game.multiplayer?.connected) return {ok:false,reason:'host_only'};
  if (game.spaceBattle?.active) return {ok:false,reason:'in_flight'};
  const ship = st.fleet.find(s=>s.uid===uid);
  if (!ship) return {ok:false,reason:'missing_ship'};
  const quote = serviceQuote(ship,action,st,facilities);
  if (quote.reason) return {ok:false,reason:quote.reason};
  for (const [id,n] of Object.entries(quote.cost)) {
    const count = id==='credits' ? Number(game.inv?.credits) : storedUnits(game,id);
    if (!Number.isFinite(count) || count<n || !(game.inv?.[id]>=n))
      return {ok:false,reason:'insufficient_materials',missing:id};
  }
  for (const [id,n] of Object.entries(quote.cost)) game.inv[id]-=n;
  if (action==='command') {
    st.commandUid = st.commandUid===ship.uid ? null : ship.uid;
  } else if (owns(MODULES,action)) {
    if (!quote.owned) (ship.fitted ||= []).push(action);
    ship.mount = ship.mount===action ? null : action;
  } else {
    if (action==='redeem') st.yardCredit = false;
    ship.integrity = ship.hull;
  }
  return {ok:true,cost:quote.cost};
}

const sorties = new WeakMap();
function logShip(sb,ship,runtime) {
  if (!ship.uid || sb.bodyFlight || sb.passenger) return;
  let roster=sorties.get(sb);
  if (!roster) { roster=new Map(); sorties.set(sb,roster); }
  roster.set(ship.uid,{actor:runtime,initial:runtime.hp});
}
function mountOf(ship) {
  return owns(MODULES,ship.mount) && ship.fitted?.includes(ship.mount) ? ship.mount : null;
}
export function readyEscort(sb,ship,ally) {
  ally.hp = integrity(ship,ally.maxHp);
  ally.mount=mountOf(ship);
  if (ally.mount==='boost') ally.spd*=1.15;
  logShip(sb,ship,ally);
}
export function takeCommand(sb,ship) {
  const f = sb.flagship;
  if (!f || sb.bodyFlight || sb.passenger || !ship || !owns(HELMS,ship.blueprintId)) return;
  const spec=HELMS[ship.blueprintId];
  const mount=mountOf(ship);
  f.helm = {id:ship.blueprintId, name:ship.name, spec, blades:0, charge:0, wake:0, focus:0};
  f.mount=mount;
  if (mount==='boost') f.dashMaxCd*=.75;
  f.maxHp=Math.round(f.maxHp*spec.armor);
  f.hp=Math.max(1,Math.round(f.maxHp*integrity(ship)/ship.hull));
  f.maxShield=Math.round(f.maxShield*spec.shield);
  f.shield=f.maxShield;
  if (ship.blueprintId==='sword_cruiser') f.helm.blades=4;
  logShip(sb,ship,f);
}

export function settleSortie(game,sb) {
  const records=sorties.get(sb);
  if (!records) return null;
  sorties.delete(sb);
  if (sb.bodyFlight || sb.passenger || (sb.coop && !sb.coop.isRunHost)) return null;
  const st=game.starportIndustry;
  if (!st?.fleet?.length) return null;
  const report={damaged:0,down:0,loss:0};
  for(const ship of st.fleet) {
    const combat=records.get(ship.uid);
    if (!combat) continue;
    const {actor,initial}=combat;
    const hp=integrity(ship);
    if (!(actor.hp < initial) || !(initial>0)) continue;
    const loss=clamp(Math.ceil((initial-Math.max(0,actor.hp))*hp/initial-1e-9),1,hp);
    ship.integrity=hp-loss;
    report.loss+=loss;
    report.damaged++;
    if (!ship.integrity) {
      report.down++;
      if (st.commandUid===ship.uid) st.commandUid=null;
    }
  }
  if (!report.damaged) return null;
  report.text='待修 '+report.damaged+' 艘'+(report.down?' · 拖回 '+report.down+' 艘':'')+' · 星图机库检修';
  return report;
}

export function normalizeHelm(snapshot) {
  if (!owns(HELMS,snapshot?.helm)) return null;
  return {id:snapshot.helm,mount:owns(MODULES,snapshot.mount)?snapshot.mount:null};
}
export const propulsion = actor => (actor.helm?.spec?.speed || 1)*(actor.mount==='boost'?1.15:1);
export const armorHit = (actor,dmg) => actor.mount==='screen'?Math.min(dmg,Math.max(1,Math.round(dmg*.7))):dmg;

// 显示按当前航速估计的提前量。直射武器仍沿舰首发射，只有追击弹会修正航向。
const drillReach=h=>16+860*(.49+.16*h.focus);
export function aimGuide(sb) {
  const f=sb.flagship,h=f.helm;
  const range=Math.hypot(sb.mouseWorldX-f.x,sb.mouseWorldY-f.y);
  if (f.starBeam.state!=='idle') return {key:'lock'};
  if (h?.id==='mining_barge' && range>drillReach(h)) return {key:'limit'};
  const pod=aimedPod(sb);
  if (!pod && aimsAtPost(sb,sb.mouseWorldX,sb.mouseWorldY)) return {key:'lock'};
  const target=pod || markTarget(sb);
  if (!target) return {key:'aim'};
  const guide=h?.id==='aegis_carrier' || h?.id==='torpedo_frigate' ||
    (h?.id==='sword_cruiser' && h.blades>0);
  const blade=sb.bodyFlight && (pod || Math.hypot(sb.mouseWorldX-target.x,sb.mouseWorldY-target.y)<target.radius+22);
  if (guide || blade) return {key:'lock',target};
  if (sb.coop && !sb.coop.isRunHost) return {key:'aim'};
  const speed=h?.spec?.velocity || (sb.bodyFlight?1120:980);
  const move=target.kind==='siege'?126:target.kind==='drone'?178:0;
  const vx=target.vx ?? (move?Math.cos(target.angle)*move:0);
  const vy=target.vy ?? (move?Math.sin(target.angle)*move:0);
  const dx=target.x-f.x,dy=target.y-f.y;
  const closing=speed*speed-vx*vx-vy*vy, dot=dx*vx+dy*vy;
  if (closing<=0) return {key:'aim'};
  const eta=(dot+Math.sqrt(dot*dot+closing*(dx*dx+dy*dy)))/closing;
  if (eta>1.5 || Math.hypot(vx,vy)*eta<14) return {key:pod?'lock':'aim'};
  return {key:'aim',target,lead:{x:target.x+vx*eta,y:target.y+vy*eta}};
}

export function helmReadout(sb) {
  const f=sb.flagship, h=f.helm;
  if (!h) return '';
  switch(h.id) {
    case 'swift_corvette': return h.wake>0?'增射 '+h.wake.toFixed(1)+' 秒':'跃迁增射';
    case 'mining_barge': {
      const range=drillReach(h);
      if (Math.hypot(sb.mouseWorldX-f.x,sb.mouseWorldY-f.y)>range) return '靠近至 '+Math.floor(range);
      return '聚焦 '+Math.round(h.focus*100)+'%';
    }
    case 'sword_cruiser':return '蓄剑 '+h.blades+'/8';
    case 'torpedo_frigate':return markTarget(sb)?'锁定齐雷':'瞄准锁敌';
    case 'aegis_carrier':return '回盾 '+(f.shotCounter%4)+'/4';
    case 'dreadnought_titan':return Math.hypot(f.vx,f.vy)<68?'定向增伤':'减速增伤';
    default:return '';
  }
}
function markTarget(sb) {
  const pod=aimedPod(sb);
  if (pod) return pod;
  if (aimsAtPost(sb,sb.mouseWorldX,sb.mouseWorldY)) return null;
  let target=null, dist=90;
  for(const en of sb.enemies) {
    if (!(en.hp>0)) continue;
    const d=Math.hypot(sb.mouseWorldX-en.x,sb.mouseWorldY-en.y);
    if (d<=dist) {target=en;dist=d;}
  }
  return target;
}
function launch(sb,source,angle,across,speed,dmg,kind,col,opts={}) {
  const side=source.angle+Math.PI/2;
  const shot={
    team:'ally', kind, col, fromFlagship:source===sb.flagship,
    x:source.x+Math.cos(source.angle)*16+Math.cos(side)*across,
    y:source.y+Math.sin(source.angle)*16+Math.sin(side)*across,
    vx:Math.cos(angle)*speed, vy:Math.sin(angle)*speed,
    angle, spd:speed, dmg:Math.max(1,Math.round(dmg)), life:1.6, r:4, ...opts,
  };
  sb.projectiles.push(shot);
  return shot;
}
export function fireRelay(sb,source,dmg,postAim=false) {
  if (source.mount!=='relay' || sb.elapsed<(source.relayAt || 0)) return;
  source.relayAt=sb.elapsed+1.8;
  const mark=source===sb.flagship && !postAim ? aimedPod(sb) : null;
  for(const side of [-1,1])
    launch(sb,source,source.angle+(postAim?0:side*.58),side*10,730,dmg*.82,'sword_bolt','#ce9cff',
      {mark,homing:!postAim && !mark,postAim,art:'relay',life:2.1});
}
export function trackHelm(sb,dt,held) {
  const f=sb.flagship, h=f.helm;
  if (!h) return;
  h.wake=Math.max(0,h.wake-dt);
  if (h.id==='mining_barge') h.focus=clamp(h.focus+(held?dt*1.6:-dt*3),0,1);
  if (h.id==='sword_cruiser' && h.blades<8 && !held) {
    h.charge+=dt;
    if (h.charge>=.24-1e-7) { h.blades++; h.charge-=.24; }
  }
  // 只有停火时才为下一轮连续开火清除上一帧的计时余量。
  if (!held && f.fireCd<0) f.fireCd=0;
}
export function repelWithBlades(sb,shot) {
  const f=sb.flagship,h=f.helm;
  if (!(h?.blades>0) || !Number.isFinite(impactTime(shot,f,53))) return false;
  h.blades--;
  f.shieldFlash=.35;
  return true;
}
export function fireHull(sb,boltDmg,postAim,rollCrit) {
  const f=sb.flagship, h=f.helm, aim=f.angle;
  const salvo=(a,side,speed,ratio,kind,col,extra)=>{
    const result=rollCrit(sb,Math.round(boltDmg*ratio));
    return launch(sb,f,a,side,speed,result.dmg,kind,col,{postAim,critRolled:true,isCrit:result.isCrit,...extra});
  };
  const ship=h.id;
  fireRelay(sb,f,boltDmg*2,postAim);
  if (ship==='swift_corvette') {
    for(const sign of [-1,1]) salvo(aim,sign*8,h.spec.velocity,1.06,'railgun','#47e6d2',{art:'pulse'});
    if (h.wake>0) salvo(aim,0,1420,.68,'railgun','#ffe085',{art:'pulse'});
    return 'gun';
  }
  if (ship==='mining_barge') {
    for(const sign of [-1,0,1])
      salvo(aim+sign*(.22-.2*h.focus),sign*9,h.spec.velocity,1.06+.28*h.focus,'plasma','#ffca61',
        {r:6,life:.49+.16*h.focus,art:'drill'});
    return 'magic';
  }
  if (ship==='torpedo_frigate') {
    const mark=postAim?null:markTarget(sb);
    for(const sign of [-1,1]) for(let i=0;i<3;i++) {
      const a=aim+sign*(postAim?0:.25+i*.27);
      salvo(a,sign*(6+i*4),520+i*64,3.5*(sb.cosmicLaws?.effects?.heavyDmgMult || 1),'torpedo','#ff9750',
        {mark,homing:!mark && !postAim,life:3.1,r:6,art:'torpedo'});
    }
    return 'cannon';
  }
  if (ship==='sword_cruiser') {
    const mark=postAim?null:markTarget(sb);
    for(const sign of [-1,1]) salvo(aim,sign*7,h.spec.velocity,2.12,'sky_shard','#73cafa');
    for(let i=0;i<h.blades;i++) {
      const yaw=h.blades>1 ? i/(h.blades-1)-.5 : 0;
      salvo(aim+(postAim?0:yaw*1.7),yaw*38,790,1.95,'sky_shard','#afecfb',
        {mark,homing:!mark && !postAim,life:2.1});
    }
    h.blades=0;
    h.charge=0;
    return 'sword';
  }
  if (ship==='aegis_carrier') {
    const mark=postAim?null:markTarget(sb);
    const bank=(f.shotCounter%2)*2;
    for (let i=0;i<2;i++) {
      const theta=droneAngle(sb.elapsed,i+bank);
      const shot=salvo(aim,0,980,1.74,'plasma','#cb9dff',{mark,r:5,art:'pulse'});
      shot.x=f.x+Math.cos(theta)*43;
      shot.y=f.y+Math.sin(theta)*43;
      if (!mark) {
        shot.angle=Math.atan2(sb.mouseWorldY-shot.y,sb.mouseWorldX-shot.x);
        shot.vx=Math.cos(shot.angle)*shot.spd;
        shot.vy=Math.sin(shot.angle)*shot.spd;
      }
    }
    if (!(f.shotCounter%4)) {
      for(const ship of sb.allies) if (ship.hp>0 && ship.shield<ship.maxShield && Math.hypot(ship.x-f.x,ship.y-f.y)<320) {
        ship.shield=Math.min(ship.maxShield,ship.shield+25);
        ship.shieldFlash=.4;
      }
      h.pulse=sb.elapsed;
    }
    return 'gun';
  }
  const braced=Math.hypot(f.vx,f.vy)<68;
  salvo(aim,0,h.spec.velocity,(braced?22.6:17.2)*(sb.cosmicLaws?.effects?.heavyDmgMult || 1),'gold_lance','#ffd571',
    {art:'lance',r:9,life:1.1,pierced:new Set(),fromSkill:true});
  h.pulse=sb.elapsed;
  return 'cannon';
}
export function droneAngle(elapsed,index) {
  return elapsed*2.15+index*Math.PI/2;
}
