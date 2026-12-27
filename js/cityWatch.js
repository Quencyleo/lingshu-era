// 公地由街坊接管。长期账目保存在城籍中，护送进度只归本次入城。
// 公所不扣隔地仓储。民用只从下一次日税留成，守备要亲自带来军粮。
import { TILE_SIZE } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { isTileBlocked } from './world.js';
import { working } from './cityIndustry.js';

export const HALLS=Object.freeze({
  qingyun:{
    x:30,y:7, civil:'渡口粥棚', ward:'巡潮哨', packet:['spirit_meal',3], prize:['artisan_aged_wine',2],
    event:'运新米到西渡口', enemy:'劫粮水寇', theme:'merchant',
    stops:[[26,10],[17,10],[8,10],[8,19]],
  },
  xuantian:{
    x:30,y:21, civil:'山门茶寮', ward:'护剑台', packet:['jade_incense',4], prize:['scroll_sword_rain',1],
    event:'护剑匣过两道山关', enemy:'截剑客', theme:'sword',
    stops:[[26,14],[22,8],[17,8],[11,8]],
  },
  mojia:{
    x:28,y:6, civil:'机修铺', ward:'铜索岗', packet:['mech_repair_kit',1], prize:['mech_core',1],
    event:'送机芯穿过旧雷网', enemy:'失控机关', theme:'mojia',
    stops:[[22,12],[17,12],[12,14],[12,22]],
  },
  chiyan:{
    x:26,y:14, civil:'炉边补给所', ward:'赤铁垒', packet:['ammo',18], prize:['siege_kit',2],
    event:'转移炉心余烬', enemy:'叛营火铳手', theme:'corp',
    stops:[[24,10],[19,10],[14,14],[12,20]],
  },
  baigu:{
    x:22,y:14, civil:'归乡药棚', ward:'守夜亭', packet:['meridian_salve',2], prize:['bloodginseng',4],
    event:'护送伤户出北隧', enemy:'离冢游魂', theme:'undead',
    stops:[[23,10],[23,6],[17,6],[10,6]],
  },
  cybertianting:{
    x:21,y:13, civil:'引力充能站', ward:'护航灯塔', packet:['battery',3], prize:['vein_microchip',2],
    event:'护送舱箱过南岸', enemy:'失序天兵', theme:'tianting',
    stops:[[23,17],[23,22],[18,21],[9,21]],
  },
});
export const CIVIL=1, WATCH=2, CYCLE=3, CAP=2, PATROL_DAYS=5;
export const COSTS=Object.freeze({
  civil:{wood:10,stone:10,credits:130}, ward:{iron:8,wood:12,credits:180},
  retrain:{wood:4,credits:50}, patrol:{rice:4,bandage:1},
});
const clip=(v,max)=>Number.isSafeInteger(v)?Math.max(0,Math.min(max,v)):0;
const odds=(n,min,max)=>Number.isFinite(n) && n>=min && n<=max;
const count=(n,max)=>Number.isSafeInteger(n) && odds(n,0,max);
const dist=(actor,x,y)=>Math.hypot(actor.x/TILE_SIZE-x-.5,actor.y/TILE_SIZE-y-.5);
const present=p=>p && p.hp>0 && !p.dead && !p.downed;
const types={civil:CIVIL,ward:WATCH};
export function normalize(raw,office) {
  const built=office?.active && clip(raw?.built,3) || 0;
  const selected=clip(raw?.active,2);
  const active=built&selected || built&CIVIL || built&WATCH;
  const victories=built&WATCH ? clip(raw?.victories,1000000) : 0;
  return {built,active,victories,
    since:built?clip(raw?.since,1e8):0,
    last:built&WATCH?clip(raw?.last,1e8):0,
    bonus:victories?clip(raw?.bonus,PATROL_DAYS):0,
    packet:built&CIVIL?clip(raw?.packet,CAP):0,
    shifts:built&CIVIL?clip(raw?.shifts,CYCLE-1):0,
  };
}
export const ready=(p,day)=>p?.active===WATCH && (!p.last || day>=p.last+PATROL_DAYS);
export const available=row=>row?.mode==='annex' && row.level && row.office?.active && !!row.hall;
export function budget(row,tax,actual=true) {
  if(!actual || !available(row) || working(row)) return tax;
  const p=row.hall;
  if(p.active===CIVIL && p.packet<CAP) return Math.floor(tax*.8);
  if(p.active===WATCH && p.bonus) return tax+Math.floor(tax/4);
  return tax;
}
// Called once under the existing host settlement lock, before the factory
// advances. Neither a levy nor a rush order also pays for a public service.
export function morning(row,day) {
  if(!available(row) || working(row) || day<=row.hall.since) return '';
  const p=row.hall;
  if(p.active===CIVIL && p.packet<CAP && ++p.shifts>=CYCLE) {
    p.shifts=0;
    p.packet++;
    return 'stocked';
  }
  if(p.active===WATCH && p.bonus>0 && !--p.bonus) return 'end';
  return '';
}
export function serviceName(id,p) {
  const def=HALLS[id];
  return p?.active===CIVIL?def.civil:p?.active===WATCH?def.ward:'街坊公地';
}
export function status(id,p,day) {
  if(!p?.active) return '待选民用或守备';
  if(p.active===CIVIL) return p.packet?'备有 '+p.packet+' 份物资':'筹办 '+p.shifts+'/'+CYCLE+' 日';
  if(ready(p,day)) return eventName(id,p);
  return '第 '+(p.last+PATROL_DAYS)+' 日可护送';
}
export function proposal(row,action,day) {
  const p=row?.hall;
  if(!available(row) || !Object.hasOwn(types,action) || p.active===types[action] || day<=p.since) return null;
  const kind=types[action];
  return {kind,cost:p.built&kind?COSTS.retrain:COSTS[action]};
}

export function eventName(id,p) {
  const def=HALLS[id];
  if(!(p.victories%2)) return def.event;
  return {qingyun:'护粮船经南岸转运',xuantian:'走南关运旧剑',mojia:'北枢急送机芯',
    chiyan:'为北窑押送炭车',baigu:'送伤户出南隧',cybertianting:'护送舱箱至北泊位'}[id];
}
const detours={
  qingyun:[[24,14],[18,19],[12,19],[8,19]],
  xuantian:[[26,16],[22,21],[17,21],[11,21]],
  mojia:[[21,11],[17,12],[11,14],[12,6]],
  chiyan:[[23,19],[18,19],[14,14],[12,9]],
  baigu:[[23,19],[23,23],[17,23],[10,23]],
  cybertianting:[[24,11],[23,7],[18,8],[9,7]],
};
const roads=new WeakMap();
export function way(world,origin,target) {
  if(isTileBlocked(world,...origin) || isTileBlocked(world,...target)) return null;
  const queue=[[...origin,-1]],seen=new Set([origin[1]*44+origin[0]]);
  for(let i=0;i<queue.length;i++) {
    const [x,y]=queue[i];
    if(x===target[0] && y===target[1]) {
      const path=[];
      for(let n=i;n>=0;n=queue[n][2]) path.push(queue[n].slice(0,2));
      return path.reverse();
    }
    for(const [a,b] of [[x-1,y],[x,y+1],[x,y-1],[x+1,y]]) {
      const key=44*b+a;
      if(!world.tiles[b]?.[a] || seen.has(key) || isTileBlocked(world,a,b)) continue;
      seen.add(key); queue.push([a,b,i]);
    }
  }
  return null;
}
export function route(world,detour=0) {
  const cache=roads.get(world) || [];
  if(cache[detour]) return cache[detour];
  const def=HALLS[world?.operation?.id];
  if(!def || !world.victoryClaimed) return null;
  let path=[[def.x,def.y]];
  for(const target of detour?detours[world.operation.id]:def.stops) {
    const part=way(world,path.at(-1),target);
    if(!part) return null;
    path.push(...part.slice(1));
  }
  cache[detour]=path;
  roads.set(world,cache);
  return path;
}

export const ACTIONS=['civil','ward','packet','rush','patrol','reinforce'];
const faults=reason=>({ok:false,reason});
const special='city_patrol_';
const raider=e=>String(e?.netId||'').startsWith(special);
const escorts=game=>[game.player,...(game.multiplayer?.connected ? Object.values(game.multiplayer.remotePlayersById||{})
  .filter(a=>a?.layer==='siege'):[])].filter(present);
export const escorting=w=>!!w?.patrol;
export const canRush=row=>working(row) && !row.industry.expedited && row.hall?.active===CIVIL && row.hall.packet>0;
export function enact(game,world,row,day,action,spend) {
  if(!hasSimulationAuthority(game) || game.activeLayer!=='siege' || game.worlds?.siege!==world ||
      !world?.victoryClaimed || !present(game.player) || !available(row) || escorting(world)) return faults('inactive');
  const p=row.hall, id=world.operation.id, def=HALLS[id];
  if(!def || !(dist(game.player,def.x,def.y)<=2.15)) return faults('far');
  let message='';
  const plan=proposal(row,action,day);
  if(plan) {
    if(!spend(game,plan.cost)) return faults('insufficient_stock');
    p.built|=plan.kind;
    p.active=plan.kind;
    p.since=day;
    message=serviceName(id,p)+'启用。';
  } else if(action==='packet' && p.active===CIVIL && p.packet && typeof game._scatterSiegeCargo==='function') {
    p.packet--;
    game._scatterSiegeCargo((def.x+.5)*TILE_SIZE,(def.y+.5)*TILE_SIZE,[def.packet]);
    message=def.civil+'分发一份行装。';
  } else if(action==='rush' && canRush(row)) {
    row.industry.expedited=true;
    row.industry.steps++;
    p.packet--;
    message=working(row)?'街坊凑齐人手，省下一天工期。':'街坊帮工完毕，可到工坊取货。';
  } else if((action==='patrol' || action==='reinforce') && ready(p,day) && typeof game._scatterSiegeCargo==='function') {
    const heavy=action==='reinforce';
    const detour=p.victories%2;
    if(!route(world,detour)?.length || (game.enemies?.siege||[]).some(present)) return faults('no_road');
    if(heavy && !row.industry?.aid) return faults('no_target');
    if(!spend(game,COSTS.patrol)) return faults('insufficient_stock');
    if(heavy) row.industry.aid--;
    p.last=day;
    world.patrol={detour,elapsed:0,step:0,wave:0,signal:0,damage:0,hp:heavy?7:5,bells:heavy?3:2,
      heavy,held:false,near:true};
    world.cityTarget=null;
    world.cityPreview=null;
    message=eventName(id,p)+' · 靠近推车，按 F 鸣锣解围。';
  } else return faults('inactive');
  row.office.seq++;
  game.addLog?.(world.settlement.name+' · '+message,'gold');
  game.toast?.(message,'good');
  game.audio?.play?.('gong');
  game.spawnParticles?.((def.x+.5)*TILE_SIZE,(def.y+.5)*TILE_SIZE,'#ffd579',20);
  return {ok:true};
}

const zones=[.16,.51,.79];
const pingTime=2.6;
export const hitDelay=3.8;
export const duration=86;
export const maxHp=p=>p?.heavy?7:5;
export function pose(world) {
  const p=world?.patrol;
  if(!p) return null;
  const road=route(world,p.detour);
  if(!road?.length) return null;
  const end=road.length-1;
  const n=Math.min(end-1,Math.floor(p.step));
  const [a,b]=road[n],[x,y]=road[n+1];
  const u=Math.min(1,p.step-n);
  const dir=x>a?'east':x<a?'west':y>b?'south':'north';
  return {x:a+u*(x-a),y:b+u*(y-b),dir,end,road,n};
}
export function heading(world) {
  const p=world.patrol;
  if(!p) return '';
  if(!p.near) return '靠近车队行进';
  if(p.held) return p.bells?'鸣锣退敌':'清除近敌';
  if(p.signal>0) return '准备迎击';
  return p.hp<maxHp(p) && p.bells ? '鸣锣修车' : '护送车队';
}
const raiders=game=>(game.enemies?.siege||[]).filter(e=>raider(e)&&present(e));
export function ring(game,world,row,actor,seq) {
  const p=world?.patrol, near=pose(world);
  if(!hasSimulationAuthority(game) || game.activeLayer!=='siege' || game.worlds?.siege!==world ||
      !p?.bells || !near || !present(actor) || seq!==row?.office.seq || !(dist(actor,near.x,near.y)<=2.15)) return faults('inactive');
  const foes=raiders(game).filter(e=>dist(e,near.x,near.y)<=4.5);
  if(!foes.length && p.hp>=maxHp(p)) return faults('no_target');
  for(const foe of foes) {
    foe.stunTimer=Math.max(3.2,foe.stunTimer||0);
    foe.vulnerableTimer=Math.max(4,foe.vulnerableTimer||0);
    game.spawnFloat?.(foe.x,foe.y-18,'失神','#f2da89');
  }
  p.hp=Math.min(maxHp(p),p.hp+1);
  p.bells--;p.damage=0;p.held=false;
  row.office.seq++;
  game.audio?.play?.('gong');
  game.spawnParticles?.((near.x+.5)*TILE_SIZE,(near.y+.5)*TILE_SIZE,'#fff7bf',26);
  return {ok:true};
}
// Announce the real approach cells. Pausing the wagon for the signal keeps
// the warned doorways and the bandit spawn points identical on both peers.
export function approaches(world) {
  const p=world?.patrol, at=pose(world);
  if(!at || p.wave>=zones.length) return [];
  const a=at.road[Math.min(at.end,at.n+3)], b=at.road[Math.max(0,at.n-2)];
  return !p.wave ? [a] : [a,b];
}
function alarm(game,world,row,create) {
  const p=world.patrol;
  const def=HALLS[world.operation.id];
  const scale=1+Math.min(.7,(game.era||0)*.08+row.hall.victories*.04);
  for(const [i,[x,y]] of approaches(world).entries()) {
    const unit=create(def.theme,(x+.5)*TILE_SIZE,(y+.5)*TILE_SIZE,scale,i+p.wave);
    if(!unit) continue;
    const serial=special+world.operation.id+'_'+row.hall.last+'_'+p.wave+'_'+i;
    unit.id=unit.netId=serial;
    unit.name=def.enemy;
    game.enemies.siege.push(unit);
    game.spawnParticles?.(unit.x,unit.y,'#ec976c',12);
  }
  p.wave++;
}
function endPatrol(game,w,row,won) {
  const p=w.patrol;
  const at=pose(w);
  const def=HALLS[w.operation.id];
  w.patrol=null;
  const foes=game.enemies?.siege||[];
  for(let i=foes.length-1;i>=0;i--) if(raider(foes[i])) foes.splice(i,1);
  row.office.seq++;
  let msg='车队退回，城池无损，第 '+(row.hall.last+PATROL_DAYS)+' 日可再护送。';
  if(won) {
    row.hall.bonus=PATROL_DAYS;
    row.hall.victories=Math.min(1000000,row.hall.victories+1);
    const coins=p.hp===maxHp(p)?180:90;
    game._scatterSiegeCargo((at.x+.5)*TILE_SIZE,(at.y+.5)*TILE_SIZE,[def.prize,['credits',coins]]);
    msg=(coins===180?'无损抵达':'车队抵达')+' · '+coins+' 币与货物，守备增税五日。';
  }
  game.toast?.(msg,won?'good':'warn');
  game.addLog?.(w.settlement.name+' · '+msg,won?'gold':'warn');
  game.audio?.play?.(won?'coin':'hit');
  return won?'won':'lost';
}
export function tick(game,w,row,delta,create) {
  const p=w?.patrol;
  if(!p || !hasSimulationAuthority(game) || game.activeLayer!=='siege' || game.worlds?.siege!==w ||
      !w.victoryClaimed || !available(row) || !(delta>0) || !Number.isFinite(delta)) return;
  const dt=Math.min(.2,delta), at=pose(w);
  p.elapsed+=dt;
  if(!at || p.elapsed>=duration) return endPatrol(game,w,row,false);
  p.near=escorts(game).some(actor=>dist(actor,at.x,at.y)<=3.1);
  if(p.signal>0) {
    p.signal=Math.max(0,p.signal-dt);
    if(!p.signal) alarm(game,w,row,create);
  } else if(p.wave<zones.length && p.step>=zones[p.wave]*at.end) {
    p.signal=pingTime;
    game.audio?.play?.('gong');
    game.spawnFloat?.((at.x+.5)*TILE_SIZE,(at.y-.7)*TILE_SIZE,'街巷有伏兵','#ffc581');
  }
  p.held=raiders(game).some(e=>!(e.stunTimer>0) && dist(e,at.x,at.y)<=(e.ranged?3.35:2.15));
  if(p.held) {
    p.damage+=dt;
    if(p.damage>=hitDelay) {
      p.damage=0;
      p.hp--;
      game.spawnFloat?.((at.x+.5)*TILE_SIZE,(at.y-.7)*TILE_SIZE,'车损 -1','#ff946f');
      if(p.hp<=0) return endPatrol(game,w,row,false);
    }
  } else {
    p.damage=0;
    if(!p.signal && p.near) p.step=Math.min(at.end,p.step+1.63*dt);
    if(p.step>=at.end) return endPatrol(game,w,row,true);
  }
}

export function snapshot(w) {
  const p=w?.patrol;
  if(!p) return null;
  // Route indices, no remote geometry, item lists, character health or money.
  return [p.detour,+p.elapsed.toFixed(3),+p.step.toFixed(3),p.wave,+p.signal.toFixed(3),
    +p.damage.toFixed(3),p.hp,p.bells,p.heavy?1:0,p.held?1:0,p.near?1:0];
}
export function mirror(game,w,row,data) {
  if(hasSimulationAuthority(game) || !w?.victoryClaimed || game.activeLayer!=='siege' || game.worlds?.siege!==w) return;
  const p=row?.hall;
  if(!Array.isArray(data) || data.length!==11 || p?.active!==WATCH || !p.last) {
    w.patrol=null;
    return;
  }
  const [detour,elapsed,step,wave,signal,damage,hp,bells,heavy,held,near]=data;
  if(detour!==p.victories%2 || !odds(elapsed,0,duration) || !odds(step,0,route(w,detour)?.length-1) ||
      !count(wave,zones.length) || !odds(signal,0,pingTime) || signal && wave===zones.length ||
      !odds(damage,0,hitDelay) || !count(heavy,1) || !count(hp,heavy?7:5) || hp<=0 ||
      !count(bells,heavy?3:2) || !count(held,1) || !count(near,1)) return;
  w.patrol={detour,elapsed,step,wave,signal,damage,hp,bells,heavy:!!heavy,held:!!held,near:!!near};
}
