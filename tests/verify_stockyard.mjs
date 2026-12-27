import assert from 'node:assert/strict';
import * as W from '../js/world.js';
import * as Core from '../js/coreOverhaul.js';
import { updateFactory, computePowerSnapshot, serializeLogisticsDrones, hydrateLogisticsDrones } from '../js/factory.js';
import { stackGroundGoods, liftGroundGoods, recoveryGroundJobs } from '../js/stockyard.js';
const at=v=>32*v+16;
function makeCamp() {
  const w=W.createSurfaceWorld(1261,{wildernessStart:true});
  const g={
    worlds:{surface:w},activeLayer:'surface',player:{x:at(41),y:at(47),hp:100},day:1,timeOfDay:13,
    inv:{},stats:{},effects:[],disciples:[],beasts:[],power:{},lootDrops:[],unlockedTechs:['steam_runes','electric_qi'],
    getCurrentWorld(){return w;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    hasTech(){return true;},hasPolicy(){return false;},isUnlocked(){return true;},
    toast(){},addLog(){},spawnFloat(){},spawnParticles(){},syncBackpack(){},
  };
  Core.ensureCoreOverhaulState(g);
  W.forEachBuildingTile(w,t=>{t.building=null;});
  W.rebuildBuildingIndex(w);
  place(g,43,42,'drone_hub');
  place(g,47,45,'wind_gen');
  place(g,49,47,'wind_gen');
  return g;
}
function place(g,x,y,id) {
  const w=g.worlds.surface,t=W.getTile(w,x,y,true);
  t.resource=null;t.rock=null;t.ruin=null;t.crop=null;
  t.building=id?{id,dir:1,playerBuilt:true,hp:200,maxHp:200}:null;
  W.markTileDirty(w,t);
  W.syncBuildingIndexForTile(w,t);
  return t;
}
function run(g,seconds) {
  for(let i=0;i<Math.round(seconds*10);i++)updateFactory(g,.1,computePowerSnapshot(g,.1));
}
function drop(g,x,qty,opts={}) {
  const d={itemId:'wood',qty,x:at(x),y:at(42),layer:'surface',age:12,pickupDelay:0.8,...opts};
  g.lootDrops.push(d);
  return d;
}
{
  const g=makeCamp();
  const first=drop(g,49,12);
  drop(g,51,8);
  drop(g,50,9,{age:3});
  drop(g,50,13,{_claimedBy:'a',_claimUntil:16});
  drop(g,50,9,{layer:'cavern'});
  drop(g,50,8,{itemId:'rice',harvest:{quality:'silver',harvestedDay:1}});
  drop(g,50,9,{itemId:'rice',harvest:{quality:'gold',harvestedDay:1}});
  stackGroundGoods(g);
  assert.equal(first.qty,20);
  assert.equal(g.lootDrops.length,6);
  assert.equal(recoveryGroundJobs(g).length,3);
  g.multiplayer={connected:true,isHost:false};
  assert.deepEqual(recoveryGroundJobs(g),[]);
  assert.equal(liftGroundGoods(g,{tx:49,ty:42,expectedItem:'wood',expectedCount:20,drop:first},20),null);
  assert.equal(first.qty,20);
}
{
  const g=makeCamp();
  const pile=drop(g,56,22);
  drop(g,59,17);
  drop(g,47,5,{age:4.99});
  drop(g,48,3,{magnetizing:true});
  drop(g,49,3,{visualOnly:true});
  drop(g,50,3,{riftId:'realm'});
  drop(g,51,3,{layer:'siege'});
  drop(g,50,1,{_claimedBy:'worker',_claimUntil:13});
  run(g,1.4);
  assert.equal(g.logisticsDrones.filter(d=>d.targetTile?.kind==='salvage').length,1);
  pile.collected=true;
  run(g,4);
  assert(!g.inv.wood);
  pile.collected=false;
  for(let i=0;i<60 && pile.qty===22;i++)run(g,.1);
  assert.equal(pile.qty,4);
  assert(!g.inv.wood);
  const pack=serializeLogisticsDrones(g);
  assert.equal(pack.length,1);
  const resumed=makeCamp();
  hydrateLogisticsDrones(resumed,pack);
  run(resumed,5);
  assert.equal(resumed.inv.wood,18);
  hydrateLogisticsDrones(resumed,pack);
  run(resumed,5);
  assert.equal(resumed.inv.wood,18);
  place(g,47,45,null);
  place(g,49,47,null);
  run(g,6);
  assert(!g.inv.wood);
  assert.equal(pile.qty,4);
  place(g,47,45,'wind_gen');
  place(g,49,47,'wind_gen');
  run(g,16);
  assert.equal(g.inv.wood,22);
  assert.equal(g.coreOverhaul.stats.recoveredCargo,22);
  assert.equal(g.lootDrops.length,7);
  assert.equal(Core.getPocketUsage(g).usedSlots,0);
}
{
  const g=makeCamp();
  const pile=drop(g,50,12);
  g.inv.stone=Core.getWarehouseCapacity(g).maxUnits-3;
  run(g,10);
  assert.equal(g.inv.wood,3);
  assert.equal(pile.qty,9);
  assert.equal(Core.storageRoom(g),0);
  place(g,43,45,'storage_chest');
  run(g,10);
  assert.equal(g.inv.wood,12);
  assert.equal(g.lootDrops.length,0);
}
console.log('[PASS] 货堆驻留、无人机抢运、仓满分批、断电续航、在途保存去重与客机隔离');

import * as S from '../js/strategy.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { spawnLootBurst } from '../js/entities.js';
import { ITEMS } from '../js/config.js';

{
  const g=makeCamp(),w=g.worlds.surface;
  g.inv={stone:258,credits:30000};
  g.activeLayer='cave';
  const deliver=n=>{
    const put=Core.acceptDelivery(g,'spirit_stone',n,spawnLootBurst);
    if(put)g.addItem('spirit_stone',put);
    return put;
  };
  assert.equal(deliver(17),2);
  assert.equal(g.inv.spirit_stone,2);
  assert.equal(Core.storageRoom(g),0);
  assert.equal(g.lootDrops.length,1);
  const d=g.lootDrops[0];
  assert.equal(d.layer,'surface');
  assert.equal(d.qty,15);
  assert.ok(d.pickupDelay>=1.7);
  assert.ok(Math.hypot(d.x-at(w.spawnX),d.y-at(w.spawnY))<32);
  g.inv.stone+=700;
  assert.equal(deliver(30),0);
  assert.equal(g.inv.stone,958);
  assert.equal(g.lootDrops.reduce((n,d)=>n+d.qty,0),45);
  g.isHost=false;
  assert.equal(deliver(22),0);
  delete g.isHost;
  g.multiplayer={connected:true,isHost:false};
  assert.equal(deliver(22),0);
  assert.equal(g.lootDrops.reduce((n,d)=>n+d.qty,0),45);
  assert.equal(Core.acceptDelivery(g,'credits',500,spawnLootBurst),500);
}
{
  const g=makeCamp(),w=g.worlds.surface;
  g.player.x=at(w.spawnX);g.player.y=at(w.spawnY);
  g.inv={stone:258,credits:30000};
  const tx=(mode,id,qty)=>dispatchNetCommand(g,'market:trade',{id,qty,mode});
  assert.ok(S.MARKET_BUYABLE_ITEMS.every(id=>ITEMS[id]?.price>0),S.MARKET_BUYABLE_ITEMS.filter(id=>!ITEMS[id]?.price).join(','));
  const first=tx('buy','wood',5);
  assert.ok(first.ok,JSON.stringify(first));
  assert.equal(first.toPocket,3);
  assert.equal(first.toWarehouse,2);
  assert.equal(g.inv.wood,5);
  assert.equal(Core.storedUnits(g,'wood'),2);
  assert.equal(g.inv.credits,30000-first.totalCost);
  g.player.x+=at(30);
  assert.equal(S.marketCapacity(g,'wood').near,false);
  const second=tx('buy','wood',4);
  assert.equal(second.toPocket,4);
  assert.equal(g.coreOverhaul.pocket.wood,7);
  const snapshot=JSON.stringify(g.inv);
  assert.equal(tx('sell','wood',8).reason,'too_far');
  assert.equal(tx('buy','wood',S.marketCapacity(g,'wood').max+1).reason,'no_room');
  assert.equal(tx('buy','credits',3).ok,false);
  assert.equal(tx('buy','wood',1.5).ok,false);
  assert.equal(tx('sell','credits',3).ok,false);
  assert.equal(JSON.stringify(g.inv),snapshot);
  assert.ok(tx('sell','wood',7).ok);
  assert.equal(Core.storedUnits(g,'wood'),2);
  assert.equal(g.inv.wood,2);
  assert.equal(g.coreOverhaul.pocket.wood||0,0);
  assert.equal(g.stats.marketTrades,3);
}
console.log('[PASS] 山门溢货、旧仓保留、远行随身结算、灵市入仓分流与拒单不扣款');
