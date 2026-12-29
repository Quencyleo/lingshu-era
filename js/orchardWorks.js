// 地表农艺。投料与交货仍由 artisanMachines 的单一账本执行；本模块只保存工位和取货人。
import { ARTISAN_MACHINE_RULES, CROPS, ITEMS, PASTORAL_BUILDINGS, SEASONS, TILE_SIZE } from './config.js';
import { registerModuleState } from './saveMigrator.js';
import { registerSyncChannel, registerNetCommand, hasSimulationAuthority } from './coreRegistry.js';
import { getTile, forEachBuildingTile } from './world.js';
import { STOCK_REACH, storedUnits, storageRoom, moveCargo } from './coreOverhaul.js';
import * as Freight from './workshopFreight.js';

export const ARTISAN_BUILDING_IDS=new Set(
  Object.keys(ARTISAN_MACHINE_RULES).filter(id=>Object.hasOwn(PASTORAL_BUILDINGS,id))
);
export const isArtisanBuilding=id=>ARTISAN_BUILDING_IDS.has(id);
const seeds = new Map(Object.entries(ITEMS).filter(([,i])=>i.crop).map(([id,i])=>[i.crop,id]));
const crops = new Map(Object.values(CROPS).map(c=>[c.yieldItem,c]));
const validItem = id=>typeof id==='string' && Object.hasOwn(ITEMS,id);
const safeCoord = n=>Number.isSafeInteger(n) && Math.abs(n)<1e7;
const count = n=>Number.isSafeInteger(n) && n>=0 && n<1e12 ? n : 0;
const where = (x,y)=>x+','+y;
const sphere = g=>g?.worlds?.surface ?? g?.world;
const owner = g=>g.multiplayer?.connected ? g.multiplayer.playerId : 'local';
const eps = 1e-6;
const fail=reason=>({ok:false,reason});
export const PICKS=Object.freeze([2,4,8,16]);
export const RESERVES=Object.freeze([0,2,4,8,16]);
export const CROSS_SEEDS=Object.freeze({
  ancient_immortal_fruit:{flower:'star_flower',out:'seed_void_starfruit'},
  void_starfruit:{flower:'sun_flower',out:'seed_sweet_gem_berry'},
  sweet_gem_berry:{flower:'frost_plum',out:'seed_ancient_immortal_fruit'},
});
export const BLOOM_RANGE=5;
export const CROSS_TIME=72;

export function resolveArtisanRecipe(id,input,mix=false) {
  if (!isArtisanBuilding(id) || !validItem(input)) return null;
  const rule=ARTISAN_MACHINE_RULES[id];
  if (rule.passive || (mix && id!=='seed_extractor')) return null;
  const crop=crops.get(input);
  if (id==='seed_extractor') {
    if (mix) {
      const link=CROSS_SEEDS[input];
      return link ? {outputId:link.out,outputCount:2,duration:CROSS_TIME,flower:link.flower} : null;
    }
    const outputId=crop?.seedId ?? seeds.get(crop?.id);
    return outputId ? {outputId,outputCount:2,duration:rule.cycleSec} : null;
  }
  let recipe=rule.exact[input];
  recipe ??= rule.byCropGroup[crop?.cropGroup];
  if (!recipe) return null;
  return {outputId:recipe.out, outputCount:recipe.qty, duration:recipe.timeSec,
    minQuality:recipe.minQuality, qualityBoost:!!recipe.preserveQualityBoost};
}

export const completed = b=>b && !b.townOwned && !b.isPart && !b.isSubTile && !b.blueprint && !b.hostile &&
  b.completed!==false && (b.hp==null || b.hp>0);
export function machineAt(world,x,y) {
  if (!world || !safeCoord(x) || !safeCoord(y)) return null;
  const t=getTile(world,x,y,false);
  return completed(t?.building) && isArtisanBuilding(t.building.id) ? t : null;
}
export function inReach(g,t,actorId='') {
  if (!t) return false;
  const remote=actorId && actorId!==owner(g);
  const p=remote ? g.multiplayer?.remotePlayers?.find(n=>n.playerId===actorId) : g.player;
  // 无人物的纯田园模拟依旧可以调度机器。实际世界总有行囊与人物。
  if (!p) return !g.coreOverhaul;
  if ((remote?p.layer:g.activeLayer) && (remote?p.layer:g.activeLayer)!=='surface') return false;
  const x=remote?(p.targetX??p.x):p.x, y=remote?(p.targetY??p.y):p.y;
  return !p.downed && !(p.hp<=0) && Math.hypot(x-(t.x+.5)*TILE_SIZE,y-(t.y+.5)*TILE_SIZE)<=5*TILE_SIZE;
}
export function seasonName(g) {
  const season=g.seasonIdx ?? g.season ?? 0;
  return Number.isInteger(season)?SEASONS[season]?.id:season?.id??season;
}

// 蜂箱取花种数，育种机只取目标花种。只读已加载地块，不按帧扫描或创造地形。
export function blossoms(world,t) {
  const flora=ARTISAN_MACHINE_RULES.bee_house.flowerCropIds, found=new Set();
  for(let y=t.y-BLOOM_RANGE;y<=t.y+BLOOM_RANGE;y++) {
    for(let x=t.x-BLOOM_RANGE;x<=t.x+BLOOM_RANGE;x++) {
      const crop=getTile(world,x,y,false)?.crop;
      if (!crop || crop.withered || !flora.includes(crop.id)) continue;
      const duration=crop.maxGrowth || CROPS[crop.id].growTime;
      if (crop.stage==='ripe' || crop.growth+eps>=duration*.5) found.add(crop.id);
    }
  }
  return found;
}
export function pollen(g,t) {
  const kinds=blossoms(sphere(g),t);
  if (seasonName(g)==='winter') kinds.delete('sun_flower');
  return {kinds,active:seasonName(g)!=='winter' || kinds.has('frost_plum'),
    item:kinds.size?'artisan_flower_honey':'wild_honey',quality:kinds.size>=3?'gold':kinds.size>=2?'silver':'normal'};
}

// 供料由起点、已竣工仓点或有工业供电的无人机港承担。每个调度步只收集一次仓点。
export function supply(g) {
  const world=sphere(g), stores=[];
  if (!world) return stores;
  if (safeCoord(world.spawnX) && safeCoord(world.spawnY)) stores.push({id:'camp',x:world.spawnX,y:world.spawnY});
  forEachBuildingTile(world,t=>{
    const b=t.building;
    if (!completed(b) || b.dormant || b.ancient || b.isBlueprint || !Object.hasOwn(STOCK_REACH,b.id) || b.id==='camp') return;
    if (b.id==='drone_hub' && !(g.power?.gen>0 && g.power?.industryRatio>=.25)) return;
    stores.push({x:t.x,y:t.y,id:b.id});
  });
  return stores;
}
export function connection(g,t,nodes=supply(g)) {
  let best=null;
  for (const s of nodes) {
    const d=(s.x-t.x)**2+(s.y-t.y)**2;
    if (d<=STOCK_REACH[s.id]**2 && (!best || d<best.d)) best={...s,d};
  }
  return best;
}

const source={source:'orchardWorks'};
const bindings=new WeakMap();
const fresh=()=>({rev:0,lines:{}});
function matches(t,line) {
  if (!line || t?.building?.id!==line.id) return false;
  const b=bindings.get(line);
  if (!b) bindings.set(line,t.building);
  return !b || b===t.building;
}
export function lineOf(g,t) {
  if (!t?.building) return null;
  const line=g.orchardWorks?.lines?.[where(t.x,t.y)];
  return matches(t,line)?line:null;
}
const validPlan=(id,p)=>!!p && PICKS.includes(p.target) && RESERVES.includes(p.keep) &&
  (ARTISAN_MACHINE_RULES[id].passive ? p.input==='' && !p.mix : !!resolveArtisanRecipe(id,p.input,p.mix));
// 旧版已投的特殊批次可以做完；不再让原果跳过果酒，也不以向日葵代替咖啡原料。
export function retiredBatch(id,input) {
  if (id!=='artisan_keg') return null;
  if (input==='sun_flower') return {out:'artisan_coffee',duration:38};
  if (input==='ancient_immortal_fruit' || input==='void_starfruit') return {out:'artisan_aged_wine',duration:110};
  return null;
}
function restore(raw) {
  const state=fresh();
  state.rev=count(raw?.rev);
  const bins=Freight.readBins(raw?.bins);
  if (Object.keys(bins).length) state.bins=bins;
  if (!Array.isArray(raw?.lines)) return state;
  for (const r of raw.lines.slice(0,128)) {
    if (!safeCoord(r?.x) || !safeCoord(r?.y) || !isArtisanBuilding(r?.id)) continue;
    const line={x:r.x,y:r.y,id:r.id};
    if (validPlan(r.id,r.plan) && (!r.plan.bin || Freight.validBinKey(r.plan.bin))) {
      const {input,mix,keep,target}=r.plan;
      line.plan={input,mix:!!mix,keep,target};
      if (input && Freight.validBinKey(r.plan.bin)) line.plan.bin=r.plan.bin;
      if (!line.plan.bin && retiredBatch(r.id,input)) delete line.plan;
    }
    if (r.toStore===true) line.toStore=true;
    else if (typeof r.owner==='string' && /^[\w.-]{1,64}$/.test(r.owner)) {
      line.owner=r.owner;
      line.day=count(r.day);
    }
    if (line.owner || line.plan || line.toStore) state.lines[where(r.x,r.y)]=line;
  }
  return state;
}
function snapshot(g) {
  const state=g.orchardWorks, rows=[];
  for(const line of Object.values(state?.lines || {})) {
    const t=machineAt(sphere(g),line.x,line.y);
    if (matches(t,line) || (!t && !getTile(sphere(g),line.x,line.y,false))) rows.push({...line,plan:line.plan?{...line.plan}:undefined});
  }
  const bins=Freight.snapshotBins(g);
  return {rev:state?.rev||0,lines:rows,...(bins.length?{bins}:{})};
}
registerModuleState('orchard_works',{
  version:1,defaultState:()=>({rev:0,lines:[]}),
  serialize:snapshot,hydrate(g,v){g.orchardWorks=restore(v);},
},source);
registerSyncChannel('orchard_works',{
  intervalSec:1,serializeHost:snapshot,
  hydrateGuest(g,v) {
    if (!Array.isArray(v?.lines)) return;
    const old=g.orchardWorks?.rev;
    g.orchardWorks=restore(v);
    if (old!==g.orchardWorks.rev && g.ui?.currentModal==='orchard') g.ui.renderModal?.();
  },
},source);

function write(g,t,change) {
  const state=g.orchardWorks??=fresh();
  const key=where(t.x,t.y);
  const line=lineOf(g,t)||{id:t.building.id,x:t.x,y:t.y};
  change(line);
  if (line.owner || line.plan || line.toStore) {
    bindings.set(line,t.building);
    state.lines[key]=line;
  } else delete state.lines[key];
  state.rev++;
}
export function routeJob(g,t,{toStore,actorId}) {
  write(g,t,line=>{
    if (toStore) line.toStore=true;
    else { line.owner=actorId||owner(g); line.day=count(g.day)||1; }
  });
}
export function closeJob(g,t) {
  if (!lineOf(g,t)) return;
  write(g,t,line=>{delete line.toStore; delete line.owner;delete line.day;});
}
export function canClaim(g,t,actorId='',remote=false) {
  const line=lineOf(g,t);
  // 旧档酒桶可能缺少投料人。领取和续作都由房主处理，蜂箱等公共采收不受影响。
  if (remote && t?.building?.id==='artisan_keg' && !line?.owner) return false;
  if (!line) return true;
  if (line.toStore || line.plan) return !remote;
  if (!line.owner || line.owner===(actorId||owner(g)) || (!remote && line.owner==='local')) return true;
  // 离队者的已付原料不会蒸发。次日仍未归队，由房主代收入仓。
  return !remote && hasSimulationAuthority(g) && g.day>line.day &&
    !g.multiplayer?.remotePlayers?.some(p=>p.playerId===line.owner);
}

// 单人/房主的手动交筐也只在随身袋与总仓之间移货，货签绝不另发一份。
registerNetCommand('orchard:bin',{
  domain:'artisan',syncChannel:'orchard_works',allowGuest:false,
  executeHost(g,p,ctx) {
    if (!hasSimulationAuthority(g) || ctx?.isRemoteGuest) return fail('host_only');
    if (!safeCoord(p?.tx) || !safeCoord(p?.ty)) return fail('invalid_machine');
    const t=getTile(sphere(g),p.tx,p.ty,false);
    if (!Freight.isChest(t?.building)) return fail('invalid_machine');
    if (!inReach(g,t)) return fail('out_of_range');
    const state=g.orchardWorks??=fresh(), k=where(t.x,t.y), prev=Freight.binAt(g,t);
    if (p.clear===true) {
      if (Freight.binLocked(g,k)) return fail('bin_busy');
      Freight.markBin(g,t,null);
      return {ok:true,cleared:true};
    }
    const put=p.deposit===true;
    if (!validItem(p.item) || (prev && p.item!==prev) || (!put && !prev)) return fail('wrong_bin');
    if (!prev && Object.keys(state.bins||{}).length>=128) return fail('limit');
    const res=moveCargo(g,{itemId:p.item,qty:1,direction:put?'to_warehouse':'to_pocket'});
    if (!res.ok) return res;
    if (!prev) Freight.markBin(g,t,p.item);
    g.syncBackpack?.();
    return res;
  },
},source);

registerNetCommand('orchard:plan',{
  domain:'artisan',syncChannel:'orchard_works',allowGuest:false,
  executeHost(g,p,ctx) {
    if (!hasSimulationAuthority(g) || ctx?.isRemoteGuest) return fail('host_only');
    const t=machineAt(sphere(g),p?.tx,p?.ty);
    if (!t || p.id!==t.building.id) return fail('invalid_machine');
    if (!inReach(g,t)) return fail('out_of_range');
    if (p.rev!==(g.orchardWorks?.rev||0)) return fail('stale');
    const prev=lineOf(g,t);
    if (p.stop!==true) {
      if (!validPlan(t.building.id,p)) return fail('invalid_plan');
      if (prev?.owner || t.building.artisan?.inputId && !prev?.toStore) return fail('machine_busy');
      if (!prev && Object.keys(g.orchardWorks?.lines || {}).length>=96) return fail('limit');
      const {input,mix,keep,target}=p;
      const plan={input,mix:!!mix,keep,target};
      if (p.bin) {
        const link=Freight.route(g,t,p.bin,supply(g)), recipe=resolveArtisanRecipe(p.id,input,mix);
        if (!link || !recipe) return fail('no_route');
        const label=Freight.binAt(g,link.box);
        if (label && label!==recipe.outputId) return fail('wrong_bin');
        if (prev?.toStore && t.building.artisan?.outputId!==recipe.outputId) return fail('machine_busy');
        if (!label && Object.keys(g.orchardWorks?.bins||{}).length>=128) return fail('limit');
        plan.bin=p.bin;
        g.orchardWorks??=fresh();
        Freight.markBin(g,link.box,recipe.outputId);
      }
      write(g,t,line=>{line.plan=plan;});
    } else {
      if (!prev?.plan) return fail('stale');
      write(g,t,line=>{
        delete line.plan;
        if (line.toStore) {
          delete line.toStore;
          line.owner=owner(g)||'local';
          line.day=count(g.day)||1;
        }
      });
    }
    return {ok:true,rev:g.orchardWorks.rev,stopped:p.stop===true,bin:lineOf(g,t)?.plan?.bin};
  },
},source);

const passiveOutput=(g,t,id)=>id==='bee_house'?pollen(g,t).item:ARTISAN_MACHINE_RULES[id].out;
export function orderStatus(g,t,nodes,scheduled={},reserved={}) {
  const l=lineOf(g,t),plan=l?.plan;
  if (!plan && !l?.toStore) return '';
  if (plan?.bin) {
    const link=Freight.route(g,t,plan.bin,nodes??supply(g));
    if (!link || Freight.binAt(g,link.box)!==resolveArtisanRecipe(l.id,plan.input,plan.mix)?.outputId) return '待接通机港或成品筐';
    if (t.building.artisan?.ready) return storageRoom(g)<t.building.artisan.outputCount?'仓已满':'待送筐';
  }
  if (!connection(g,t,nodes)) return '未接仓';
  if (t.building.artisan?.ready) return storageRoom(g)<t.building.artisan.outputCount?'仓已满':'待入仓';
  if (t.building.artisan?.inputId) return '加工中';
  if (!plan) return '';
  const {id}=l;
  const r=resolveArtisanRecipe(id,plan.input,plan.mix);
  const out=r?.outputId || passiveOutput(g,t,id);
  if (storedUnits(g,out)+(scheduled[out]||0)+(r?.outputCount||1)>plan.target) return '已备足';
  if (!r) return '自动收取';
  const reserve=Math.max(plan.keep,plan.input==='rice'?(g.kitchen?.reserve||0):0);
  if (storedUnits(g,plan.input)-(reserved[plan.input]||0)<=reserve) return reserve?'保留原料':'缺原料';
  if (r.flower && !blossoms(sphere(g),t).has(r.flower)) return '缺花粉';
  return '待投料';
}

// 按工位收成，再算所有在途批次，避免两台设备同时补齐同一份缺口。
export function dispatchOrders(g,load,collect) {
  const state=g.orchardWorks;
  if (!state || !hasSimulationAuthority(g)) return;
  const world=sphere(g), work=[], scheduled={}, reserved={}, rows=Object.entries(state.lines);
  if (!rows.length && !g.logisticsDrones?.some(d=>d.workshopTrip)) return;
  let nodes, desk;
  if (rows.some(([,l])=>l.plan?.bin) || g.logisticsDrones?.some(d=>d.workshopTrip)) desk=Freight.flightDesk(g);
  for(const [key,l] of rows) {
    const t=machineAt(world,l.x,l.y);
    if (!t && !getTile(world,l.x,l.y,false)) continue;
    if (!matches(t,l)) {delete state.lines[key];state.rev++;continue;}
    if (l.owner) {
      if (!t.building.artisan?.inputId) closeJob(g,t);
      continue;
    }
    nodes??=supply(g);
    const job=t.building.artisan;
    if (l.toStore && !job?.outputId) closeJob(g,t);
    if (job?.ready && connection(g,t,nodes) && (l.toStore || (l.plan && storedUnits(g,job.outputId)<l.plan.target))) {
      const link=l.plan?.bin && Freight.route(g,t,l.plan.bin,nodes);
      const docked=!l.plan?.bin || (link && Freight.binAt(g,link.box)===job.outputId &&
        storageRoom(g)>=job.outputCount && desk.arrived(t,link,true,job.outputId));
      const res=docked && collect(g,t.x,t.y,{toStore:true,nodes,delivered:true});
      if (res?.ok && g.activeLayer==='surface') {
        const dest=link?.box||t;
        g.spawnFloat?.((dest.x+.5)*TILE_SIZE,dest.y*TILE_SIZE,(link?'入筐 ':'入仓 ')+ITEMS[res.itemId].name+' ×'+res.count,'#9de6b4');
      }
    }
    if (l.toStore && t.building.artisan?.outputId) {
      const id=t.building.artisan.outputId;
      scheduled[id]=(scheduled[id]||0)+t.building.artisan.outputCount;
    }
    if (l.plan && !t.building.artisan && l.plan.input) work.push(t);
  }
  for(const t of work) {
    const l=lineOf(g,t);
    if (!l?.plan || orderStatus(g,t,nodes,scheduled,reserved)!=='待投料') continue;
    if (l.plan.bin) {
      const link=Freight.route(g,t,l.plan.bin,nodes);
      if (!link) continue;
      if (!desk.arrived(t,link,false,l.plan.input)) {
        if (desk.reserved.has(where(t.x,t.y))) {
          const r=resolveArtisanRecipe(l.id,l.plan.input,l.plan.mix);
          scheduled[r.outputId]=(scheduled[r.outputId]||0)+r.outputCount;
          reserved[l.plan.input]=(reserved[l.plan.input]||0)+1;
        }
        continue;
      }
    }
    const res=load(g,t.x,t.y,l.plan.input,{toStore:true,mix:l.plan.mix,nodes});
    if (res.ok) scheduled[res.outputId]=(scheduled[res.outputId]||0)+res.outputCount;
  }
  desk?.finish();
}

// 从仓中余量与已排在途数量估算本机还能做几批。时间只计入本机后续批次。
export function forecastOrder(g,t,input,mix,target,keep) {
  const r=resolveArtisanRecipe(t.building.id,input,mix);
  if (!r) return null;
  const linked=!!connection(g,t);
  let pending=0, underway=0;
  for(const l of Object.values(g.orchardWorks?.lines || {})) {
    if (!l.toStore) continue;
    const place=machineAt(sphere(g),l.x,l.y),job=place?.building?.artisan;
    if (!matches(place,l) || !job) continue;
    if (job.outputId===r.outputId) pending+=job.outputCount;
    if (t===place) underway=Math.max(0,job.duration-job.progress);
  }
  const stored=storedUnits(g,input), floor=Math.max(keep,input==='rice'?(g.kitchen?.reserve||0):0);
  const shortfall=Math.max(0,target-storedUnits(g,r.outputId)-pending);
  const required=Math.floor(shortfall/r.outputCount);
  const allowed=Math.max(0,stored-floor);
  const pollinated=!r.flower || blossoms(sphere(g),t).has(r.flower);
  const batches=linked && pollinated ? Math.min(allowed,required) : 0;
  return {linked,pollinated,batches,required,pending,stored,floor,underway,output:r.outputId,
    count:batches*r.outputCount,left:stored-batches,seconds:Math.ceil(underway+r.duration*batches)};
}
