// 山门四野。账册只记复建史，设施可在地图上损毁；读档不会凭记录补造已失去的建筑。
import { BUILDINGS, ITEMS, TILE_SIZE } from './config.js';
import { getTile, markTileDirty, syncBuildingIndexForTile, clearMountainRock, isTileBlocked } from './world.js';
import { registerModuleState } from './saveMigrator.js';
import { registerNetCommand, dispatchNetCommand, registerSyncChannel, hasSimulationAuthority, matchesGuestEscrow } from './coreRegistry.js';
import { accessibleUnits, spendPersonalGoods } from './coreOverhaul.js';

const plans = Object.freeze({
  mill: { name:'北麓风庄', dx:-25, dy:-23, art:'wind_gen', result:'shipping_bin',
    cost:{ wood:12, copper:6 }, benefit:'重接风车，发电 28。旧农庄设出货箱，山田可划区续种。' },
  ferry: { name:'青石驿', dx:-23, dy:15, art:'storage_chest', result:'storage_chest',
    cost:{ wood:10, iron:3 }, benefit:'驿站联网，仓容增加 340。桥头可取物，沿路双灯接入电网。' },
  beacon: { name:'雁回烽堡', dx:25, dy:-25, art:'arrow_turret', result:'arrow_turret',
    cost:{ wood:10, iron:6, ammo:8 }, benefit:'连弩守住北路。烽火传讯，血月预警从 11 时提前至 7 时。' },
  canal: { name:'石渡泉渠', dx:25, dy:25, art:'sprinkler', result:'sprinkler',
    cost:{ stone:12, copper:4 }, benefit:'渡槽四灯联网，为山门十格内偏干的灵田补水。排水行不受影响。' },
});
const ids=Object.keys(plans);
const own=id=>Object.hasOwn(plans,id);
const at=(w,dx,dy)=>w && Number.isFinite(w.spawnX) && Number.isFinite(w.spawnY)
  ? getTile(w,w.spawnX+dx,w.spawnY+dy,false) : null;
const anchor=(w,id)=>at(w,plans[id].dx,plans[id].dy);
const price=plan=>Object.entries(plan.cost).map(([k,n])=>ITEMS[k].name+'×'+n).join(' · ');
const history=g=>ids.filter(id=>g.frontierSites?.includes?.(id));
function reader(g, list) {
  g.frontierSites=Array.isArray(list)?ids.filter(id=>list.includes(id)):[];
}
registerModuleState('frontier_sites',{
  version:1,defaultState:()=>[],serialize:history,hydrate:reader,
},{source:'frontierSites'});

export function siteAt(g,tile) {
  if (g?.activeLayer!=='surface' || tile?.building?.id!=='tomb_chest' || tile.building.looted) return null;
  const w=g.worlds?.surface;
  if (!w || tile.building.playerBuilt) return null;
  for (const id of ids) {
    const s=plans[id];
    if (tile.x!==w.spawnX+s.dx || tile.y!==w.spawnY+s.dy || tile!==anchor(w,id)) continue;
    if (!tile.building.chamberName && !tile.building.tier && (!tile.building.relicSite || tile.building.relicSite===id)) return id;
  }
  return null;
}

// The old road can still be followed after a building has been dismantled.
export function frontierBearing(g,id) {
  const w=g.worlds?.surface;
  if (!own(id) || !Number.isInteger(w?.spawnX) || !Number.isInteger(w?.spawnY)) return null;
  const site=plans[id];
  return {name:site.name,tx:w.spawnX+site.dx,ty:w.spawnY+site.dy};
}

export function frontierLocations(g,ctr) {
  const w=g.worlds?.surface;
  const out=[];
  for (const id of ids) {
    const site=plans[id], t=anchor(w,id), b=t?.building;
    if (!b) continue;
    const done=b.restoredSite===id && b.id===site.result && b.hp>0 && !b.blueprint;
    if (!done && (b.id!=='tomb_chest' || b.looted || b.tier || b.chamberName || b.playerBuilt)) continue;
    out.push({ ...site,id,done,tx:t.x,ty:t.y,dx:t.x-ctr.tx,dy:t.y-ctr.ty,price:price(site) });
  }
  return out;
}

export function sitePrompt(g,tile) {
  const id=siteAt(g,tile);
  return id ? '复建'+plans[id].name+' · '+price(plans[id]) : '开启 上古地宫金箱';
}

function restore(g,id) {
  const w=g.worlds.surface,t=anchor(w,id),spec=plans[id];
  if (t?.building?.id!=='tomb_chest' || t.building.looted || t.building.tier || t.building.chamberName || t.building.playerBuilt) return false;
  const maxHp=BUILDINGS[spec.result].hp;
  t.building={id:spec.result,hp:maxHp,maxHp,dir:1,restoredSite:id};
  syncBuildingIndexForTile(w,t);
  markTileDirty(w,t);
  if (id==='mill') {
    const mill=at(w,-24,-22);
    if (mill?.building?.id==='wind_gen' && mill.building.dormant) {
      delete mill.building.dormant;
      markTileDirty(w,mill);
    }
  }
  if (id==='ferry' || id==='canal') {
    const lights=id==='ferry' ? [[-28,15],[-24,17]] : [-3,-1,1,3].map(x=>[22+x,23]);
    for (const [dx,dy] of lights) {
      const lamp=at(w,dx,dy);
      if (lamp?.building?.relicSite!==id || !lamp.building.dormant) continue;
      delete lamp.building.dormant;
      markTileDirty(w,lamp);
    }
  }
  return true;
}

export function operatingSite(g,id) {
  if (!own(id) || !g?.frontierSites?.includes?.(id)) return false;
  const b=anchor(g.worlds?.surface,id)?.building;
  return b?.id===plans[id].result && b.restoredSite===id && !b.blueprint && !b.hostile && b.hp>0;
}

// 每次同步只发送四个已复建标识。世界同步若先到，已替换的箱体不会再次复建。
registerSyncChannel('frontier_sites',{
  intervalSec:1,
  serializeHost(g){ return { sites:history(g) }; },
  hydrateGuest(g,data){
    if (hasSimulationAuthority(g) || !g.worlds?.surface || !Array.isArray(data?.sites)) return;
    reader(g,data.sites);
    for (const id of g.frontierSites) restore(g,id);
  },
},{source:'frontierSites'});

registerNetCommand('frontier:restore',{
  domain:'world',syncChannel:'frontier_sites',rateLimitMs:180,
  validate(_g,p){return own(p?.id);},
  prepareGuestEscrow(_g,p){return {items:{...plans[p.id].cost},fieldCost:true};},
  executeHost(g,p,ctx){
    if (!hasSimulationAuthority(g)) return {ok:false,reason:'host_only'};
    if (!own(p?.id) || g.activeLayer!=='surface' || !g.worlds?.surface) return {ok:false,reason:'unavailable'};
    const id=p.id, site=plans[id], t=anchor(g.worlds.surface,id);
    if (siteAt(g,t)!==id || history(g).includes(id)) return {ok:false,reason:'unavailable'};
    const actor=ctx.isRemoteGuest?g.multiplayer?.remotePlayersById?.[ctx.actorId]:g.player;
    const x=(t.x+.5)*TILE_SIZE,y=(t.y+.5)*TILE_SIZE;
    if (!actor || actor.downed || actor.hp<=0 || (ctx.isRemoteGuest && actor.layer!=='surface') ||
        !(Math.hypot(actor.x-x,actor.y-y)<=126)) return {ok:false,reason:'distance'};
    if (BUILDINGS[site.result].solid && Math.floor(actor.x/TILE_SIZE)===t.x && Math.floor(actor.y/TILE_SIZE)===t.y)
      return {ok:false,reason:'occupied'};
    if (id==='mill' && at(g.worlds.surface,-24,-22)?.building?.id!=='wind_gen') return {ok:false,reason:'windmill'};
    if (ctx.isRemoteGuest ? !matchesGuestEscrow(p,site.cost) : !spendPersonalGoods(g,site.cost)) return {ok:false,reason:'stock'};
    restore(g,id);
    g.frontierSites=[...history(g),id];
    g.stats ||= {};
    g.stats.ruinsLooted=(g.stats.ruinsLooted||0)+1;
    g.spawnParticles?.(x,y,'#f3cb7a',18,{gravity:260,vyBias:-150});
    g.spawnFloat?.(x,y-24,site.name+' · 复建','#9ce5b9');
    g.addLog?.(site.name+' · '+site.benefit,'good');
    g.audio?.play?.('achievement');
    return {ok:true,id};
  },
  applyAck(g,r){
    if (!r.ok || !own(r.id)) return;
    if (!hasSimulationAuthority(g) && g.worlds?.surface) {
      restore(g,r.id);
      reader(g,[...history(g),r.id]);
    }
    g.toast?.(plans[r.id].benefit,'good');
  },
},{source:'frontierSites'});

export function restoreAt(g,tile) {
  const id=siteAt(g,tile);
  if (!id) return false;
  const site=plans[id];
  const missing=Object.entries(site.cost).filter(([k,n])=>accessibleUnits(g,k)<n);
  if (missing.length) {
    g.toast?.('行囊还缺 '+missing.map(([k,n])=>ITEMS[k].name+'×'+(n-accessibleUnits(g,k))).join(' · '),'warn');
    return false;
  }
  const r=dispatchNetCommand(g,'frontier:restore',{id});
  if (r.ok && r._mode!=='guest') g.toast?.(site.benefit,'good');
  if (!r.ok) g.toast?.(r.reason==='occupied'?'请让出地基，退开一格复建。':r.reason==='windmill'?'先在原址补建风车。':'需靠近未修复的遗址，携带足够材料。','warn');
  return r.ok;
}

// 只在新世界布设。用小整数代价搜索已有山口，必要时修短栈桥，不挖穿建筑或奇观。
// 四条路共用一张代价表，不在帧更新和读档时开路。
export function connectFrontier(g) {
  const w=g.worlds?.surface;
  if (!w || !hasSimulationAuthority(g)) return;
  const sites=frontierLocations(g,{tx:w.spawnX,ty:w.spawnY});
  if (!sites.length) return;
  const radius=34, width=2*radius+1;
  const index=(x,y)=>(y-w.spawnY+radius)*width+(x-w.spawnX+radius);
  const first=getTile(w,w.spawnX,w.spawnY,false);
  if (!first) return;
  const visited=new Uint8Array(width*width);
  const costs=[[{tile:first,prev:null}]];
  visited[index(first.x,first.y)]=1;
  const steps=[[0,1],[-1,0],[0,-1],[1,0]];
  for (let c=0;c<costs.length && sites.length;c++) {
    for (const here of costs[c]||[]) {
      const {x,y}=here.tile;
      for (let i=sites.length-1;i>=0;i--) {
        const site=sites[i];
        if (Math.abs(x-site.tx)+Math.abs(y-site.ty)!==1) continue;
        sites.splice(i,1);
        for (let n=here;n.prev;n=n.prev) {
          const t=n.tile;
          if (t.building || t.tilled || t.landmark || t.isMountainPass || t.isBridge || t.isCourtyard) continue;
          const blocked=isTileBlocked(w,t.x,t.y,false,false,false);
          if (blocked) {
            if (t.ground==='water') t.isBridge=true;
            clearMountainRock(t);
            t.resource=null;
            t.overheadMountain=false;
            t.ground='siege_stone';
          } else if (t.ground==='grass' && !t.resource && (t.x*3+t.y*5)%7<2 &&
              Math.hypot(t.x-w.spawnX,t.y-w.spawnY)>11) t.ground='siege_stone';
          else continue;
          markTileDirty(w,t);
        }
      }
      for (const [dx,dy] of steps) {
        const tx=x+dx,ty=y+dy;
        if (Math.abs(tx-w.spawnX)>radius || Math.abs(ty-w.spawnY)>radius) continue;
        const pos=index(tx,ty);
        if (visited[pos]) continue;
        visited[pos]=1;
        const t=getTile(w,tx,ty,false);
        if (!t) continue;
        let cost=1;
        if (isTileBlocked(w,tx,ty,false,false,false)) {
          if (t.building || t.buildingPartOf || t.landmark || t.megaFootprint || t.ruin ||
              t.isMountainPass || t.isBridge || t.isCourtyard || t.tilled || t.ground==='ruin_wall' ||
              t.ground==='void_space' || t.ground==='lava') continue;
          cost=t.rock ? 32 : t.ground==='water'?12:7;
        }
        (costs[c+cost]||=[]).push({tile:t,prev:here});
      }
    }
  }
}
