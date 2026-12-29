// 林地手册。地表树木仍由世界格保存，手册仅记录残桩、幼株和在树上的采液盏。
import { FELLABLE_TREE_TYPES, ITEMS, SEASONAL_FORAGE_POOL, TILE_SIZE } from './config.js';
import { registerModuleState } from './saveMigrator.js';
import { pulse as practicePulse } from './cultivationPath.js';
import { registerSyncChannel, registerNetCommand, dispatchNetCommand, hasSimulationAuthority, matchesGuestEscrow } from './coreRegistry.js';
import { getTile, markTileDirty, regrowWildNature } from './world.js';
import { canHarvestTile, getToolSweepOffsets, TOOL_REACH } from './sandboxFusion.js';
import { accessibleUnits, storedUnits, isPlayerNearStorage, reconcilePocketAndStorage, bundleHarvest } from './coreOverhaul.js';
import { exchangeStock, ensureEconomyState } from './farmEconomy.js';

const source={source:'forestry'};
const key=(x,y)=>x+','+y;
const coord=n=>Number.isSafeInteger(n) && Math.abs(n)<=99999;
const day=g=>Number.isSafeInteger(g.day) && g.day>0 ? g.day : 1;
const now=g=>Math.floor((day(g)-1)*96+Math.max(0,Math.min(24,Number(g.timeOfDay)||0))*4);
const unit=n=>Number.isSafeInteger(n) && n>=0 && n<1e9;
const center=n=>(n+.5)*TILE_SIZE;
const surface=g=>g?.worlds?.surface;
const slots=256;
const TAP_COST=Object.freeze({wood:2,copper:1});
const PLANT_COST=Object.freeze({fertilizer:1});
const phases=new Set(['root','shoot','sapling','young','cup']);
const title={pine:'松',frost_pine:'雪松',bamboo:'翠竹',tree:'枫',oak:'橡',spirit_tree:'灵枫',blossom_tree:'樱',palm_tree:'椰'};
const blank=()=>({rows:Object.create(null),last:0});
const stateOf=g=>g.forestry ??=blank();
const invalid=reason=>({ok:false,reason});
const hitKinds=new Set(['wood','oak_resin','pine_tar','maple_syrup','tree_sap']);
export const forestProduct=id=>hitKinds.has(id);
const usable=t=>t && !t.resource && !t.building && !t.buildingPartOf && !t.rock && !t.crop && !t.tilled && !t.ruin &&
  !t.landmark && !t.overheadMountain && !t.townAwning && !t.isCourtyard && !t.isBridge && !t.isMountainPass &&
  !['water','deep_water','lava','road','stone_road','floor','cave_floor','cliff'].includes(t.ground);

function decode(data) {
  const out=blank();
  if (!Array.isArray(data?.rows)) return out;
  if (unit(data.last)) out.last=data.last;
  for (const row of data.rows.slice(0,slots)) {
    if (!Array.isArray(row) || row.length!==7) continue;
    const [x,y,kind,phase,start,due,old]=row;
    if (!coord(x)||!coord(y)||!FELLABLE_TREE_TYPES.has(kind)||!phases.has(phase)||!unit(start)||!unit(due)||
        due<start || ![0,1].includes(old)) continue;
    out.rows[key(x,y)]={x,y,kind,phase,start,due,old};
  }
  return out;
}
function snapshot(g) {
  const state=g.forestry;
  return {last:state?.last||0,rows:Object.values(state?.rows||{}).slice(0,slots)
    .map(r=>[r.x,r.y,r.kind,r.phase,r.start,r.due,r.old])};
}
registerModuleState('forestry',{
  version:1, defaultState:()=>({last:0,rows:[]}),serialize:snapshot,hydrate(g,data){g.forestry=decode(data);},
},source);
registerSyncChannel('forestry',{
  intervalSec:2,serializeHost:snapshot,
  hydrateGuest(g,data){if (!hasSimulationAuthority(g) && Array.isArray(data?.rows)) g.forestry=decode(data);},
},source);

const at=(g,t)=>g?.forestry?.rows?.[key(t.x,t.y)];
function add(g,t,kind,phase,start,due,old=0) {
  const rows=stateOf(g).rows, id=key(t.x,t.y);
  g.forestry.last ||=day(g);
  if (!rows[id] && Object.keys(rows).length>=slots) {
    const spare=Object.values(rows).find(r=>r.phase==='root');
    if (!spare) return false;
    delete rows[key(spare.x,spare.y)];
  }
  rows[id]={x:t.x,y:t.y,kind,phase,start,due,old};
  return true;
}

function hash(x,y) {
  const v=Math.imul(x,73856093)^Math.imul(y,19349663);
  return (v^(v>>>15))>>>0;
}
export function isOldTree(g,t) {
  const id=t?.resource?.type;
  if (!FELLABLE_TREE_TYPES.has(id) || id==='bamboo') return false;
  const r=at(g,t);
  if (r?.kind===id && r.phase==='young' && day(g)<r.due) return false;
  if (r?.kind===id && r.phase==='cup') return !!r.old;
  return id==='spirit_tree' || hash(t.x,t.y)%9===0;
}
export function canLog(g,t,zoned=false) {
  if (!FELLABLE_TREE_TYPES.has(t?.resource?.type)) return true;
  const r=at(g,t);
  if (r?.phase==='cup' && r.kind===t.resource.type) return false;
  return zoned || !isOldTree(g,t);
}
function occupies(g,t) {
  const inside=a=>a && (!a.layer || a.layer==='surface') && a.hp!==0 &&
    Math.abs(center(t.x)-a.x)<25 && Math.abs(center(t.y)-a.y)<25;
  return (g.activeLayer==='surface' && inside(g.player)) || g.disciples?.some(inside) ||
    g.multiplayer?.remotePlayers?.some(inside) || g.beasts?.some(inside) || g.enemies?.surface?.some(inside);
}

// 只保留部分自然萌蘖，铲掉或改作田地即永久退让。施肥抚育必定成林，若有人站在树位则顺延。
export function felled(g,t,kind) {
  if (!hasSimulationAuthority(g) || !FELLABLE_TREE_TYPES.has(kind) || !surface(g) ||
      getTile(surface(g),t.x,t.y,false)!==t || t.resource) return;
  if (!usable(t)) {
    if (g.forestry?.rows) delete g.forestry.rows[key(t.x,t.y)];
    return;
  }
  const bamboo=kind==='bamboo';
  const live=(hash(t.x,t.y)+day(g))%(bamboo?3:5)<(bamboo?2:1);
  const delay=live ? (bamboo?5:10) : 4;
  add(g,t,kind,live?'shoot':'root',day(g),day(g)+delay);
}
function grow(g,r,id,rows) {
  const t=getTile(surface(g),r.x,r.y,false);
  if (!t) return;
  if (r.phase==='cup' || r.phase==='young') {
    if (t.resource?.type!==r.kind || (r.phase==='young' && day(g)>=r.due)) delete rows[id];
    return;
  }
  if (!usable(t)) {delete rows[id];return;}
  if (day(g)<r.due) return;
  if (r.phase==='root') {delete rows[id];return;}
  if (occupies(g,t)) return;
  const hp=r.kind==='bamboo'?75:r.kind==='spirit_tree'?178:135;
  t.resource={type:r.kind,hp,maxHp:hp};
  add(g,t,r.kind,'young',day(g),day(g)+12);
  markTileDirty(surface(g),t);
  g.notifyTileMutation?.(r.x,r.y,t,{layer:'surface'});
}
export function advanceForest(g) {
  const w=surface(g);
  if (!w || !hasSimulationAuthority(g)) return;
  const state=stateOf(g), current=day(g);
  if (state.last===current) return;
  const before=state.last;
  state.last=current;
  if (!before || before>current) return;
  for (const [id,r] of Object.entries(state.rows)) grow(g,r,id,state.rows);
  regrowWildNature(w,null,(t,type)=>{
    if (at(g,t)) return false;
    if (!FELLABLE_TREE_TYPES.has(type)) return true;
    const h=hash(t.x,t.y)%5;
    const kind=type==='pine' && t.biome!=='tundra' && h<=1 ? (h?'oak':'tree') : type;
    add(g,t,kind,'sapling',current,current+(type==='bamboo'?3:6));
    return false;
  },t=>g.notifyTileMutation?.(t.x,t.y,t,{layer:'surface'}));
}
export function undergrowth(g,t) {
  const r=at(g,t);
  if (!r || !usable(t) || r.phase==='cup' || r.phase==='young') return '';
  const age=day(g)-r.start;
  if (r.phase==='root' || (r.phase==='shoot' && age<2)) return r.kind==='bamboo'?'cane':'stump';
  const part=age*2<r.due-r.start?'bud':'sapling';
  return part+(r.kind==='bamboo'?'_cane':r.kind.includes('pine')?'_pine':'_leaf');
}

const kinds=Object.freeze({frost_pine:'pine',palm_tree:'bamboo',blossom_tree:'tree'});
export const treeProduct=id=>SEASONAL_FORAGE_POOL.tree_tap[kinds[id]||id];
export function cupState(g,t) {
  const r=at(g,t);
  if (!r || r.phase!=='cup' || t.resource?.type!==r.kind) return '';
  return now(g)>=r.due ? 'full' : 'empty';
}
const stamp=(r,t)=>key(t.x,t.y)+':'+(r ? [r.kind,r.phase,r.start,r.due].join('.') : t.resource?.type || '');
function choice(g,t) {
  const id=t.resource?.type, r=at(g,t);
  if (t.building || t.rock || t.tilled || t.crop || t.ruin) return null;
  if (!id && r && usable(t)) {
    if (r.phase==='shoot' && r.due-day(g)<=(r.kind==='bamboo'?2:3))
      return {mode:'inspect',label:title[r.kind]+'苗 · 第'+r.due+'日自然长成'};
    if (r.phase==='root' || r.phase==='shoot') return {mode:'tend',cost:PLANT_COST,
      label:(r.phase==='shoot'?'萌蘖待发':'旧根将朽')+' · 施肥一份复育'+title[r.kind]+'林'};
    if (r.phase==='sapling') return {mode:'inspect',label:title[r.kind]+'苗 · 第'+r.due+'日长成'};
    return null;
  }
  if (!FELLABLE_TREE_TYPES.has(id) || !(t.resource.hp>0)) return null;
  const tap=treeProduct(id);
  if (!tap) return null;
  const product=ITEMS[tap.id].name;
  const old=isOldTree(g,t);
  const name=(old?'古':'')+title[id];
  const status=cupState(g,t);
  if (status==='full') return {mode:'take',cost:{},label:'收取'+name+'盏 · '+product+' ×'+(old?2:1)};
  if (status==='empty') return {mode:'inspect',label:name+'盏 · '+(r.due-now(g))+' 秒后可取'+product};
  if (t.resource.hp<t.resource.maxHp) return null;
  return {mode:'tap',cost:TAP_COST,label:name+'挂盏 · 木2 铜1 · 产'+product+(old?' ×2':'')};
}
export function forestAction(g,t,dist) {
  if (g.activeLayer!=='surface' || !t || dist>65 || (!t.resource && !at(g,t))) return null;
  const onTree=cupState(g,t);
  if (!onTree && g.getActiveSlot?.()?.id!=='tool_axe') return null;
  const c=choice(g,t);
  if (!c || c.mode==='inspect' && g.getActiveSlot?.()?.id!=='tool_axe') return null;
  return {kind:'forest',key:'F',target:t,label:c.label,mode:c.mode,mark:stamp(at(g,t),t),
    prio:c.mode==='take'?3.6:c.mode==='inspect'?7:6};
}
function focus(g,p,ctx,range) {
  if (!p || !coord(p.tx) || !coord(p.ty) || !surface(g)) return null;
  const other=ctx?.isRemoteGuest;
  const a=other?g.multiplayer?.remotePlayers?.find(a=>a?.playerId===ctx.actorId):g.player;
  const layer=other?a?.layer:g.activeLayer;
  const x=other?(a?.targetX??a?.x):a?.x, y=other?(a?.targetY??a?.y):a?.y;
  if (!a || a.downed || a.hp<=0 || (layer && layer!=='surface') ||
      !(Math.hypot(x-center(p.tx),y-center(p.ty))<=range)) return null;
  const t=getTile(surface(g),p.tx,p.ty,false);
  return t && {x,y,t};
}
function spend(g,cost) {
  if (!Object.keys(cost).length) return true;
  const delta=[];
  const near=!g.coreOverhaul || isPlayerNearStorage(g).ok;
  for (const [id,n] of Object.entries(cost)) {
    if (accessibleUnits(g,id)<n) return false;
    const carry=n-(near?storedUnits(g,id):0);
    if (carry>0) delta.push([id,carry]);
  }
  const tx={day:g.day,inv:g.inv,farmEconomy:ensureEconomyState(g)};
  if (!exchangeStock(tx,cost).ok) return false;
  for (const [id,n] of delta) g.coreOverhaul.pocket[id]-=n;
  if (g.coreOverhaul) reconcilePocketAndStorage(g);
  return true;
}
// 实体模块可能先完成初始化。保留其绑定，不用延后执行的局部赋值覆盖回调。
var swing, scatter;
export function wireForestry(mine,spawn) {
  swing=mine;
  scatter=spawn;
}
function scatterGoods(g,t,id,qty,dir,worker) {
  const wood=id==='wood',x=center(t.x)+dir*(wood?11:4),y=center(t.y)+7;
  const delay=wood?2.2:1.3;
  if (g.multiplayer?.connected && dispatchNetCommand(g,'combat:publish',{
    itemId:id,qty,x,y,layer:'surface',pickupDelay:delay,
  }).ok) return;
  const piles=scatter(g,x,y,[[id,qty]],{layer:'surface',fromHarvest:true,skipBlessingDouble:true,
    pickupDelay:delay,maxOrbsPerEntry:wood && !worker?2:1,maxAge:180});
  for (let i=0;i<piles.length;i++) {
    const d=piles[i];
    if (!d || d.age>0 || d.x!==x || d.y!==y) continue;
    if (wood) {
      d.timber=dir;
      d.vx=dir*(i?156:52);
      d.vy=i?-28:23;
      d.vz=i?98:132;
      d.z=2;
      d.pillarHeight=0;
    }
  }
  if (worker && piles[0]) bundleHarvest(worker,piles[0]);
}
export function scatterTimber(g,t,goods,dir,worker) {
  if (!hasSimulationAuthority(g) || !scatter) return;
  for (const [id,n] of goods) scatterGoods(g,t,id,n,dir,worker);
}
function careOrder(g,p,ctx) {
  const pos=focus(g,p,ctx,68);
  if (!pos) return invalid('out_of_range');
  const {t}=pos, r=at(g,t), c=choice(g,t);
  if (!c || !c.cost || c.mode!==p.mode || p.mark!==stamp(r,t)) return invalid('stale');
  if (!r && Object.keys(g.forestry?.rows||{}).length>=slots &&
    !Object.values(g.forestry.rows).some(r=>r.phase==='root')) return invalid('full');
  return {ok:true,c,t,r};
}
registerNetCommand('forest:care',{
  domain:'farming',syncChannel:'forestry',rateLimitMs:150,
  validate(g,p,ctx) {return careOrder(g,p,ctx);},
  prepareGuestEscrow(g,p,ctx) {
    const v=careOrder(g,p,ctx);
    return v.ok ? {items:v.c.cost,pocketOnly:true} : v;
  },
  executeHost(g,p,ctx) {
    if (!hasSimulationAuthority(g) || !scatter) return invalid('host_only');
    const v=careOrder(g,p,ctx);
    if (!v.ok) return v;
    const {c,t,r}=v, kind=t.resource?.type || r.kind;
    if (ctx.isRemoteGuest) {
      if (!matchesGuestEscrow(p,c.cost)) return invalid('escrow_mismatch');
    } else if (!spend(g,c.cost)) return invalid('insufficient_stock');
    let msg;
    if (c.mode==='tend') {
      const due=day(g)+(kind==='bamboo'?2:3);
      add(g,t,kind,'sapling',day(g),due);
      msg=title[kind]+'苗已立 · 第'+due+'日长成，留好空地';
    } else {
      const old=isOldTree(g,t), tap=treeProduct(kind), start=now(g);
      add(g,t,kind,'cup',start,start+tap.cycleSec,old?1:0);
      if (c.mode==='take') {
        scatterGoods(g,t,tap.id,old?2:1,1);
        msg=ITEMS[tap.id].name+'已落地 · 挂盏可再用';
      } else msg='挂盏后门人会绕开此树 · '+tap.cycleSec+' 秒后可收';
    }
    if (!ctx.isRemoteGuest) g.syncBackpack?.();
    return {ok:true,msg};
  },
},source);
export function tend(g,action) {
  const t=action.target;
  if (action.mode==='inspect') {g.toast?.(action.label,'info');return;}
  const finish=res=>{
    if (!res?.ok) {
      const hints={out_of_range:'走近树根再试。',full:'抚育中的林木已满。',insufficient_stock:'材料不足，请将材料装进行囊。'};
      g.toast?.(hints[res?.reason]||'林木状态已变，重新查看再动手。','warn');
      return;
    }
    g.toast?.(res.msg,'good');
    g.audio?.play('plant');
    g.triggerPlayerAction?.('plant',center(t.x),center(t.y));
  };
  const answer=dispatchNetCommand(g,'forest:care',{tx:t.x,ty:t.y,mode:action.mode,mark:action.mark},{onAck:finish});
  if (!answer.pending) finish(answer);
}


function cutOrder(g,p,ctx) {
  const pos=focus(g,p,ctx,TOOL_REACH);
  if (!pos) return invalid('out_of_range');
  const {t}=pos;
  if (!FELLABLE_TREE_TYPES.has(p.kind) || !canHarvestTile(t,'tool_axe') || p.kind!==t.resource.type ||
      !(t.resource.hp>0) || p.hp!==t.resource.hp || stamp(at(g,t),t)!==p.mark) return invalid('stale');
  return {ok:true,...pos};
}
registerNetCommand('forest:cut',{
  domain:'farming',syncChannel:'forestry',rateLimitMs:100,
  validate(g,p,ctx){return cutOrder(g,p,ctx);},
  executeHost(g,p,ctx){
    if (!hasSimulationAuthority(g) || !swing) return invalid('host_only');
    const pos=cutOrder(g,p,ctx);
    if (!pos.ok) return pos;
    const {x,y,t}=pos;
    const offsets=getToolSweepOffsets(g,'tool_axe',x,y,t.x,t.y);
    const sweep={center:t,add(){},remote:ctx.isRemoteGuest,x,y};
    let count=0,cut=0;
    for (const [dx,dy] of offsets) {
      const st=getTile(surface(g),t.x+dx,t.y+dy,false);
      if (!canHarvestTile(st,'tool_axe') || Math.hypot(center(st.x)-x,center(st.y)-y)>TOOL_REACH) continue;
      if (st!==t && !canLog(g,st)) continue;
      if (swing(g,st,34,true,sweep)) cut++;
      count++;
    }
    return {ok:true,count,cut,tx:t.x,ty:t.y};
  },
  applyAck(g,res,p){
    if (hasSimulationAuthority(g) || !res.ok || res.tx!==p.tx || res.ty!==p.ty ||
        !Number.isSafeInteger(res.count) || !Number.isSafeInteger(res.cut) || res.cut<1 || res.cut>res.count) return;
    practicePulse(g,'forge',18*res.cut);
  },
},source);
export function chop(g,t) {
  const payload={tx:t.x,ty:t.y,kind:t.resource?.type,hp:t.resource?.hp,mark:stamp(at(g,t),t)};
  const result=dispatchNetCommand(g,'forest:cut',payload,{onAck:res=>{
    if (!res?.ok) return;
    g.audio?.play('chop');
    g.triggerPlayerAction?.('chop',center(t.x),center(t.y));
    g.addScreenShake?.(res.cut?2.2:.8);
  }});
  return result;
}
