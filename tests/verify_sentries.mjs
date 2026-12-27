import assert from 'node:assert/strict';
import * as W from '../js/world.js';
import * as Net from '../js/netAuthority.js';
import { ensureCoreOverhaulState, receiveToPocket, moveCargo } from '../js/coreOverhaul.js';
import { getNetCommand, getSyncChannel, getRegisteredBuildingInteractPrompt, triggerRegisteredBuildingInteract } from '../js/coreRegistry.js';
import { computePowerSnapshot, updateFactory, ASSEMBLER_RECIPES, salvageFactoryBuilding } from '../js/factory.js';
import { boltCount, canFeedRack, fireBolt, BOLT_LIMIT } from '../js/sentries.js';
import { arbalestFrame } from '../js/defenseArt.js';

const near=(x=44,y=44)=>({x:(x+.5)*32,y:(y+.5)*32,hp:100,layer:'surface'});
const at=(g,x,y)=>W.getTile(g.worlds.surface,x,y);
function place(g,x,y,id,dir=1) {
  const w=g.worlds.surface,t=at(g,x,y);
  Object.assign(t,{resource:null,buildingPartOf:null,rock:null,crop:null,ground:'grass',ruin:null,
    building:{id,hp:200,maxHp:200,dir,playerBuilt:true}});
  W.markTileDirty(w,t);
  W.syncBuildingIndexForTile(w,t);
  return t;
}
function base() {
  const surface=W.createSurfaceWorld(1261,{wildernessStart:true});
  W.forEachBuildingTile(surface,t=>{t.building=null;});
  W.rebuildBuildingIndex(surface);
  const g={
    worlds:{surface},activeLayer:'surface',player:near(44,45),day:1,timeOfDay:13,
    inv:{},stats:{},effects:[],projectiles:[],disciples:[],beasts:[],power:{},lootDrops:[],
    unlockedTechs:['steam_runes','electric_qi'],getCurrentWorld(){return surface;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    hasTech(){return true;},hasPolicy(){return false;},isUnlocked(){return true;},
    toast(){},addLog(){},spawnFloat(){},spawnParticles(){},syncBackpack(){},
  };
  ensureCoreOverhaulState(g);
  Net.initNetAuthority(g);
  place(g,44,44,'arrow_turret');
  return g;
}
function step(g,n) {
  for(let i=0;i<n;i++)updateFactory(g,.1,computePowerSnapshot(g,.1));
}

{
  const g=base(), t=at(g,44,44), b=t.building;
  receiveToPocket(g,'ammo',19);
  const action=getRegisteredBuildingInteractPrompt(g,t,44,44,g.worlds.surface);
  assert.ok(action.label.includes('12'));
  assert.ok(triggerRegisteredBuildingInteract(g,t,44,44,g.worlds.surface));
  assert.equal(boltCount(b),12);
  assert.equal(g.inv.ammo,7);
  assert.equal(canFeedRack(b,'ammo'),false);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/4;
    const shot=fireBolt(g,t,{x:near().x+100*Math.cos(a),y:near().y+100*Math.sin(a)},22);
    assert.equal(shot.dmg,29);
    assert.equal(shot.burn,2.5);
    assert.equal(shot.pierce,1);
    assert.equal(b.boltFacing,i%8);
    b.cd=.9;
    assert.equal(arbalestFrame(b,false),'arbalest_'+i%8+'_1');
    b.cd=.6;
    assert.equal(arbalestFrame(b,false),'arbalest_'+i%8+'_2');
    b.cd=0;
    assert.equal(arbalestFrame(b,false),'arbalest_'+i%8+'_0');
  }
  assert.equal(boltCount(b),0);
  const shot=fireBolt(g,t,near(45,44),22);
  assert.equal(shot.dmg,22);
  assert.equal(shot.burn,undefined);
  assert.equal(g.inv.ammo,7);
  b.hostile=true;
  b.boltStock=9;
  assert.equal(fireBolt(g,t,near(41,44),14).from,'enemy');
  assert.equal(boltCount(b),9);
}
console.log('[PASS] Arm from pocket, eight facings, recoil, hot penetration and dry fire fallback');

{
  const g=base(), t=at(g,44,44), b=t.building;
  const cmd=getNetCommand('sentry:load'), channel=getSyncChannel('sentries');
  const role={isRemoteGuest:true,actorId:'guest'};
  const p={tx:44,ty:44,n:5,before:0,_escrowSummary:[{itemId:'ammo',quantity:5}]};
  const peer={...near(45,44),playerId:'guest'};
  g.multiplayer={connected:true,isHost:true,remotePlayers:[peer]};
  const guest=base();
  guest.multiplayer={connected:true,isHost:false};
  assert.equal(cmd.executeHost(guest,p,role).reason,'host_only');
  assert.deepEqual(cmd.prepareGuestEscrow(guest,p).items,{ammo:5});
  assert.equal(cmd.executeHost(g,{...p,n:4},role).ok,false);
  for(const key of ['townOwned','hostile','blueprint','dormant']){
    b[key]=true;
    assert.equal(cmd.executeHost(g,p,role).ok,false);
    delete b[key];
  }
  peer.layer='cavern';
  assert.equal(cmd.executeHost(g,p,role).ok,false);
  peer.layer='surface';peer.targetX=200;
  assert.equal(cmd.executeHost(g,p,role).ok,false);
  delete peer.targetX;
  assert.ok(cmd.executeHost(g,p,role).ok);
  assert.equal(cmd.executeHost(g,p,role).ok,false);
  assert.equal(boltCount(b),5);
  assert.ok(!g.inv.ammo);
  fireBolt(g,t,near(44,42),22);
  b.cd=.9;
  channel.hydrateGuest(guest,channel.serializeHost(g));
  assert.equal(at(guest,44,44).building.boltFacing,6);
  assert.equal(at(guest,44,44).building.boltStock,4);
  assert.equal(at(guest,44,44).building.cd,.9);
  assert.equal(W.snapshotTile(t).building.boltStock,4);
  channel.hydrateGuest(g,[[44,44,12,0,0]]);
  assert.equal(boltCount(b),4);
  assert.deepEqual(salvageFactoryBuilding(guest,at(guest,44,44)),{});
  assert.deepEqual(salvageFactoryBuilding(g,t),{ammo:4});
  assert.deepEqual(salvageFactoryBuilding(g,t),{});
  assert.equal(g.inv.ammo,4);
}
console.log('[PASS] Guest exact payment, custody, stale load, compact state, host-only salvage');

{
  const g=base(), t=at(g,44,44), b=t.building;
  const belt=place(g,43,44,'belt');
  place(g,42,44,'belt');
  place(g,41,44,'assembler').building.recipeIdx=ASSEMBLER_RECIPES.findIndex(a=>a.id==='ammo');
  place(g,40,44,'wind_gen');
  place(g,40,45,'wind_gen');
  place(g,41,45,'storage_chest');
  receiveToPocket(g,'iron',6);
  moveCargo(g,{itemId:'iron',qty:6,direction:'to_warehouse'});
  belt.beltItem={item:'coal',count:1,progress:.93,fromDir:1};
  step(g,32);
  assert.equal(boltCount(b),0);
  assert.equal(belt.beltItem.item,'coal');
  assert.deepEqual(salvageFactoryBuilding(g,belt),{coal:1});
  step(g,600);
  assert.equal(boltCount(b),BOLT_LIMIT);
  assert.equal(belt.beltItem.item,'ammo');
  assert.equal(belt.beltItem.progress,.99);
  assert.equal(belt.beltItem.blocked,true);
  fireBolt(g,t,near(44,42),22);
  step(g,1);
  assert.ok(!belt.beltItem?.blocked);
  step(g,2);
  assert.equal(boltCount(b),BOLT_LIMIT);
  assert.equal(g.inv.ammo||0,0);
  assert.equal(g.inv.coal,1);
}
console.log('[PASS] Working assembler and two belts, foreign cargo, full rack jam and automatic resume');

for (const id of ['storage_chest','collector','alchemy_stove','belt','drone_hub','ferment_barrel','furnace','sprinkler']) {
  const g=base(), t=place(g,44,40,id);
  const power=computePowerSnapshot(g,.05);
  const removed=t.building;
  t.building=null;
  W.syncBuildingIndexForTile(g.worlds.surface,t);
  updateFactory(g,.05,power);
  assert.equal(removed.workProgress,undefined);
  assert.equal(t.building,null);
  const restored=place(g,44,40,id);
  const second=computePowerSnapshot(g,.05);
  restored.building=null; // 兼容只改了旧地块、未通知电网的事件
  updateFactory(g,.05,second);
  assert.equal(restored.building,null);
}
console.log('[PASS] Structures destroyed after the power scan never receive cargo or run a stale work tick');

{
  const g=base(), t=place(g,-33,65,'storage_chest'), w=g.worlds.surface;
  const seen=()=>{let found;W.forEachBuildingTile(w,it=>{if(it.x===t.x&&it.y===t.y)found=it;});return found;};
  assert.equal(seen(),t);
  const chunk=[...w.chunks.entries()].find(([,c])=>c.tiles.includes(t));
  const tiles=chunk[1].tiles.slice();
  const replacement=tiles[tiles.indexOf(t)]={...t,building:{id:'spirit_lamp',hp:30}};
  w.chunks.set(chunk[0],{...chunk[1],tiles});
  assert.equal(seen(),replacement);
  w.chunks.delete(chunk[0]);
  assert.equal(seen(),undefined);
  assert.ok(!w.chunks.has(chunk[0]));
  assert.ok(!w._buildingCoords.has('-33,65'));
}
console.log('[PASS] Cached addresses respect negative coordinates, replaced tiles and unloaded chunks');
