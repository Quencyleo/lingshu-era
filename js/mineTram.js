// 井下由巷道决定路程，地表由现有井口决定卸料点。装车后矿石只属于这辆车。
import { TILE_SIZE, ITEMS } from './config.js';
import { getTile, forEachBuildingTile, isTileSolid } from './world.js';
import { registerModuleState } from './saveMigrator.js';
import { hasSimulationAuthority, registerNetCommand, matchesGuestEscrow,
  registerSyncChannel, dispatchNetCommand } from './coreRegistry.js';
import { spendPersonalGoods } from './coreOverhaul.js';

const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
const ores=['copper_ore','iron_ore','coal','spirit_ore'];
const maxRail=52;
const key=(x,y)=>x+','+y;
const int=n=>Number.isSafeInteger(n)&&Math.abs(n)<2000000;
const uint=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e9;
const fail=reason=>({ok:false,reason});
const done=b=>b?.id==='mine_shaft'&&!b.blueprint&&!b.hostile&&!(b.hp<=0);
const lineByWorld=new WeakMap();
const between=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const flags=['empty','no_power','no_exit','blocked','out','dig','home','lift','jammed','rest'];
const poweredState=['out','dig','home','lift'];
export const TRAM_WATTS=8;
export const tramMoving=line=>!!line && poweredState.includes(line.status);
export const tramOf=g=>lineByWorld.get(g.worlds)||null;
const activeOre=(w,a)=>getTile(w,a.tx,a.ty,false)?.resource;
const hasOre=(w,a)=>{
  const r=activeOre(w,a);
  return r?.type===a.type&&r.vein===true&&Number.isSafeInteger(r.reserves)&&r.reserves>0;
};
const allowedTech=g=>g.hasTech?.('steam_runes')||g.unlockedTechs?.includes('steam_runes');
function entrance(g){
  const w=g.worlds?.surface;
  if(!w)return null;
  let best=null,dist=Infinity;
  forEachBuildingTile(w,t=>{
    if(!done(t?.building))return;
    const d=Math.abs(t.x-w.spawnX)+Math.abs(t.y-w.spawnY);
    if(!best||d<dist||(d===dist&&(t.x<best.x||(t.x===best.x&&t.y<best.y)))){best=t;dist=d;}
  });
  return best;
}
const same=(a,b)=>a?.tx===b?.tx&&a?.ty===b?.ty;
function unpack(w,route) {
  let tx=w.spawnX,ty=w.spawnY;
  const coords=[{tx,ty}];
  const seen=new Set([key(tx,ty)]);
  for(const d of route) {
    tx+=dirs[d][0]; ty+=dirs[d][1];
    if(seen.has(key(tx,ty)))return null;
    seen.add(key(tx,ty));
    coords.push({tx,ty});
  }
  return coords;
}
const open=t=>!!t&&!isTileSolid(t)&&!t.building&&!t.buildingPartOf&&!t.ruin&&!t.crop;
// 优先直行，等长路线的转角可复现；只走已开凿、已加载的地块。
export function traceRail(w,tx,ty){
  if(!w||!int(tx)||!int(ty)||Math.abs(tx-w.spawnX)+Math.abs(ty-w.spawnY)>maxRail)return '';
  const seen=new Set([key(w.spawnX,w.spawnY)]);
  const q=[{x:w.spawnX,y:w.spawnY,d:1,path:''}];
  for(let i=0;i<q.length;i++){
    const {x,y,d,path}=q[i];
    if(path.length>=maxRail)continue;
    for(let turn=0;turn<4;turn++){
      const k=(d+turn)&3;
      const u=x+dirs[k][0],v=y+dirs[k][1];
      if(u===tx&&v===ty)return path+k;
      const id=key(u,v);
      if(seen.has(id))continue;
      seen.add(id);
      if(open(getTile(w,u,v,false)))q.push({x:u,y:v,d:k,path:path+k});
    }
  }
  return '';
}
function toData(g){
  const t=tramOf(g);
  if(!t)return null;
  const {rx,ry,tx,ty,type,route,loaded,progress,dwell,rev,delivered,status}=t;
  return {rx,ry,tx,ty,type,route,loaded,progress,dwell,rev,delivered,status};
}
function read(w,t) {
  if(!w||!t||![t.tx,t.ty,t.rx,t.ry].every(int)||!ores.includes(t.type)||
    !uint(t.rev)||!uint(t.delivered)||typeof t.route!=='string'||!t.route.length||
    t.route.length>maxRail||/[^0-3]/.test(t.route)||!flags.includes(t.status)||
    typeof t.loaded!=='boolean'||!between(t.progress,0,t.route.length)||
    !between(t.dwell,0,4))return null;
  const points=unpack(w,t.route);
  if(!points||!same(points.at(-1),t))return null;
  const {rx,ry,tx,ty,type,route,loaded,progress,dwell,rev,delivered,status}=t;
  return {rx,ry,tx,ty,type,route,loaded,progress,dwell,rev,delivered,status,points};
}
function install(g,raw){
  if(!g.worlds?.cavern)return;
  const a=read(g.worlds.cavern,raw);
  if(!a)lineByWorld.delete(g.worlds);
  else lineByWorld.set(g.worlds,a);
}
registerModuleState('mine_tram',{
  version:1,defaultState:()=>null,serialize:toData,hydrate:install,
},{source:'mineTram'});
registerSyncChannel('mine_tram',{
  scope:'world',intervalSec:.33,
  dirtySig(g){
    const a=tramOf(g);
    return a?[a.rev,a.status,a.loaded,a.delivered,Math.round(a.progress*12)].join('/'):'-';
  },
  serializeHost(g){return {seed:g.worlds?.cavern?.seed,line:toData(g)};},
  hydrateGuest(g,data){
    if(!g.worlds?.cavern||hasSimulationAuthority(g)||data?.seed!==g.worlds.cavern.seed)return;
    const old=tramOf(g);
    if(data.line && old && data.line.rev<old.rev)return;
    if(data.line===null||read(g.worlds.cavern,data.line))install(g,data.line);
  },
},{source:'mineTram'});

function bill(route,old){
  const n=route.length;
  // 初建需卷扬机。改线复用机头，轨道与枕木按新线路支付。
  return {iron:(old?0:4)+Math.ceil(n/5),wood:2+Math.ceil(n/2),copper:old?1:3};
}
const nearby=(actor,x,y)=>Number.isFinite(actor?.x)&&Number.isFinite(actor?.y)&&
  Math.hypot(actor.x/TILE_SIZE-x-.5,actor.y/TILE_SIZE-y-.5)<=3.5;
const valid=p=>p && uint(p.rev) && int(p.tx) && int(p.ty) && ores.includes(p.type) &&
  typeof p.route==='string' && p.route.length>=1 && p.route.length<=maxRail && !/[^0-3]/.test(p.route);
export function planTram(g,target,actor=g.player) {
  const w=g.worlds?.cavern,a=tramOf(g);
  if(!w||!target||!int(target.tx)||!int(target.ty)||!ores.includes(target.type))return fail('select');
  if(!hasOre(w,target))return fail('dry');
  if(!nearby(actor,target.tx,target.ty))return fail('distance');
  if(!allowedTech(g))return fail('tech');
  if(a?.loaded)return fail('loaded');
  if(!done(getTile(w,w.spawnX,w.spawnY,false)?.building))return fail('origin');
  const exit=entrance(g);
  if(!exit)return fail('no_exit');
  const route=traceRail(w,target.tx,target.ty);
  if(!route)return fail('blocked');
  if(a && same(a,target) && a.route===route)return fail('active');
  return {ok:true,tx:target.tx,ty:target.ty,type:target.type,rx:exit.x,ry:exit.y,
    route,rev:a?.rev||0,cost:bill(route,a)};
}
const why={
  select:'在大道页换矿样、测脉，再走到矿旁。',dry:'这处矿脉已经枯竭。',distance:'以矿样为引，走到矿脉三格内。',tech:'研习天工蒸汽符学后再来。',loaded:'先让矿车卸下这车货。',origin:'井底的矿井入口已被拆除。',no_exit:'地表需一座完好的矿井。',blocked:'在井口与矿脉之间清出一条不超过 52 格的巷道。',active:'这处矿脉已经通车。',changed:'轨道已改变，请重新查看。',materials:'把铁、木材和赤铜线带在身上。',away:'需亲自到井下铺轨。',escrow:'凭据与线路费用不符。'
};
export const tramHint=reason=>why[reason]||'暂时无法铺轨。';
function feedback(g,r){
  if(!r.ok){g.toast?.(tramHint(r.reason),'warn');return;}
  g.audio?.play?.('build');
  g.toast?.('轨道已接通。地表井边接出传送带，需另供 8 灵能。','good');
}
registerNetCommand('tram:lay',{
  domain:'world',syncChannel:'mine_tram',rateLimitMs:260,allowWhilePaused:true,
  validate(_g,p){return !!valid(p);},
  prepareGuestEscrow(g,p){
    return {items:bill(p.route,tramOf(g)),fieldCost:true};
  },
  executeHost(g,p,ctx={}){
    if(!hasSimulationAuthority(g))return fail('host_only');
    if(!valid(p))return fail('select');
    const remote=ctx.isRemoteGuest;
    const actor=remote?g.multiplayer?.remotePlayersById?.[ctx.actorId]:g.player;
    if(!actor||actor.downed||actor.hp<=0||(remote?actor.layer:g.activeLayer)!=='cavern')return fail('away');
    const a=tramOf(g);
    if(p.rev!==(a?.rev||0))return fail('changed');
    const quote=planTram(g,p,actor);
    if(!quote.ok)return quote;
    if(p.route!==quote.route)return fail('changed');
    const {tx,ty,type,rx,ry,route,cost}=quote;
    if(remote&&!matchesGuestEscrow(p,cost))return fail('escrow');
    const next=read(g.worlds.cavern,{tx,ty,type,rx,ry,route,loaded:false,progress:0,
      dwell:0,rev:p.rev+1,delivered:0,status:'rest'});
    if(!next)return fail('changed');
    if(!remote&&!spendPersonalGoods(g,cost))return fail('materials');
    lineByWorld.set(g.worlds,next);
    g.worlds.surface._powerGridDirty=true;
    g.addLog?.('矿轨竣工 · '+ITEMS[type].name+'　'+route.length+' 格，地表井口（'+rx+'，'+ry+'）','note');
    return {ok:true,line:toData(g)};
  },
  applyAck(g,res){
    if(res.ok && res.line?.rev>(tramOf(g)?.rev||0)&&!hasSimulationAuthority(g))install(g,res.line);
  },
},{source:'mineTram'});
export function layRail(g,plan) {
  if(!plan?.ok){feedback(g,plan||fail('select'));return;}
  const {tx,ty,type,route,rev}=plan;
  const r=dispatchNetCommand(g,'tram:lay',{tx,ty,type,route,rev},{onAck:res=>feedback(g,res)});
  if(!r.pending&&!r.queued)feedback(g,r);
  return r;
}
export function shaftPower(g,t){
  const a=tramOf(g);
  if(!a||t.x!==a.rx||t.y!==a.ry||!done(t.building))return 0;
  return a.loaded||hasOre(g.worlds.cavern,a)?TRAM_WATTS:0;
}
function obstruction(w,a) {
  const pts=a.points;
  for(let i=1;i<pts.length-1;i++){
    const {tx,ty}=pts[i];
    if(!open(getTile(w,tx,ty,false)))return pts[i];
  }
  return null;
}
const end=(g,a,status)=>{
  if(a.status!==status){
    if(status==='empty')g.addLog?.('矿车归井 · '+ITEMS[a.type].name+'已采完，测量新矿样可重铺轨道。','note');
    if(status==='jammed')g.addLog?.('矿车候卸 · 在地表矿井旁接出传送带、熔炉或入库口。','note');
  }
  a.status=status;
};
// 一次只装一份原矿。失电、堵转、重载或矿工抢先挖空矿点都不会再次扣减在途物资。
export function stepTram(g,dt,running,mine,unload) {
  const a=tramOf(g),w=g.worlds?.cavern,sw=g.worlds?.surface;
  if(!a||!w||!sw||!Number.isFinite(dt)||dt<=0||!hasSimulationAuthority(g))return;
  const exit=getTile(sw,a.rx,a.ry,false);
  if(!done(exit?.building)){
    const fresh=entrance(g);
    if(fresh){a.rx=fresh.x;a.ry=fresh.y;sw._powerGridDirty=true;}
    return end(g,a,'no_exit');
  }
  if(!a.loaded&&!hasOre(w,a)) {
    a.progress=0;a.dwell=0;
    return end(g,a,'empty');
  }
  if(!running)return end(g,a,'no_power');
  if(!done(getTile(w,w.spawnX,w.spawnY,false)?.building)||obstruction(w,a))return end(g,a,'blocked');
  const speed=Math.min(1,Math.max(0,g.power?.industryRatio??1));
  const tick=Math.min(.5,dt)*speed;
  if(!a.loaded){
    if(a.progress<a.route.length){
      a.progress=Math.min(a.route.length,a.progress+tick*4.5);
      return end(g,a,'out');
    }
    a.dwell+=tick;
    if(a.dwell<2)return end(g,a,'dig');
    a.dwell=0;
    if(!mine(g,w,getTile(w,a.tx,a.ty,false)))return end(g,a,'empty');
    a.loaded=true;
    return end(g,a,'home');
  }
  if(a.progress>0){
    a.progress=Math.max(0,a.progress-tick*3.5);
    return end(g,a,'home');
  }
  a.dwell=Math.min(1.5,a.dwell+tick);
  if(a.dwell<1.5)return end(g,a,'lift');
  if(!unload(g,sw,exit,a.type))return end(g,a,'jammed');
  a.loaded=false;
  a.dwell=0;
  a.delivered++;
  end(g,a,hasOre(w,a)?'out':'empty');
}
const statusText={out:'空车下行',dig:'装矿',home:'满车回程',lift:'卷扬起吊',jammed:'井口候卸',no_exit:'缺地表矿井',blocked:'巷道受阻',no_power:'缺电',empty:'矿脉采尽',rest:'备车'};
export function tramStatus(g) {
  const a=tramOf(g);
  if(!a)return null;
  const count=hasOre(g.worlds.cavern,a)?activeOre(g.worlds.cavern,a).reserves:0;
  const block=a.status==='blocked'?obstruction(g.worlds.cavern,a):null;
  const hint=a.status==='no_power'?'接通地表电网，卷扬机需要 8 灵能。':
    a.status==='jammed'?'井旁向外接带，或清理出口。':
    a.status==='empty'?'换矿样后去新矿脉旁改线。':
    a.status==='no_exit'?'请在地表重建矿井。':
    a.status==='blocked'?block?'清理轨道（'+block.tx+'，'+block.ty+'）':'井底需要矿井入口。':
    a.route.length+' 格 · 已卸 '+a.delivered+' 车 · 余矿 '+count;
  return {title:ITEMS[a.type].name+' · '+statusText[a.status],hint,
    id:a.type,qty:a.delivered,total:a.delivered+Number(a.loaded)+count,
    shaft:{tx:a.rx,ty:a.ry,name:'卸货井'},ore:{tx:a.tx,ty:a.ty,name:ITEMS[a.type].name}};
}
