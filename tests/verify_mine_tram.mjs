import assert from 'node:assert/strict';
import * as W from '../js/world.js';
import * as Net from '../js/netAuthority.js';
import * as Core from '../js/coreOverhaul.js';
import { dispatchNetCommand, getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { serializeExtensions,hydrateExtensions } from '../js/saveMigrator.js';
import { planTram, tramOf, tramStatus, TRAM_WATTS, traceRail } from '../js/mineTram.js';
import { computePowerSnapshot, updateFactory } from '../js/factory.js';

const at=t=>(t+.5)*32;
const source={tx:40,ty:47,type:'iron_ore'};
function rig() {
  const w=W.createSurfaceWorld(1261,{wildernessStart:true});
  const c=W.createCavernWorld(1338);
  const g={
    worlds:{surface:w,cavern:c},activeLayer:'cavern',player:{x:at(41),y:at(47),hp:100},day:1,timeOfDay:13,
    inv:{},stats:{},effects:[],disciples:[],beasts:[],power:{},lootDrops:[],unlockedTechs:['steam_runes'],
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    hasTech(id){return this.unlockedTechs.includes(id);},hasPolicy(){return false;},isUnlocked(){return true;},
    toast(){},addLog(){},spawnFloat(){},spawnParticles(){},syncBackpack(){},
  };
  Core.ensureCoreOverhaulState(g);
  Net.initNetAuthority(g);
  W.forEachBuildingTile(w,t=>{t.building=null;});
  W.rebuildBuildingIndex(w);
  place(g,43,42,'mine_shaft');
  return g;
}
function place(g,x,y,id,dir=1){
  const w=g.worlds.surface,t=W.getTile(w,x,y);
  t.resource=null;t.rock=null;t.ruin=null;t.crop=null;
  t.building=id?{id,dir,playerBuilt:true,hp:200,maxHp:200}:null;
  W.markTileDirty(w,t);
  W.syncBuildingIndexForTile(w,t);
  return t;
}
function step(g,seconds) {
  for(let i=0;i<Math.round(seconds*10);i++)updateFactory(g,.1,computePowerSnapshot(g,.1));
}
const supply=(g,p)=>{for(const [id,n] of Object.entries(p.cost))assert.equal(Core.receiveToPocket(g,id,n).acceptedQty,n);};
const commit=(g,q)=>dispatchNetCommand(g,'tram:lay',q);
const quote=g=>planTram(g,source);
const g=rig(),c=g.worlds.cavern,vein=W.getTile(c,40,47);
assert.equal(vein.resource.reserves,33);
const q=quote(g);
assert.ok(q.ok,JSON.stringify(q));
assert.equal(q.route.length,7);
assert.equal(commit(g,q).reason,'materials');
supply(g,q);
g.unlockedTechs=[];
assert.equal(commit(g,q).reason,'tech');
g.unlockedTechs=['steam_runes'];
g.activeLayer='surface';
assert.equal(commit(g,q).reason,'away');
g.activeLayer='cavern';
assert.equal(commit(g,{...q,route:'123'}).reason,'changed');
assert.equal(g.inv.copper,3);
assert.equal(commit(g,q).ok,true);
assert.equal(g.inv.copper||0,0);
assert.equal(commit(g,q).reason,'changed');
step(g,3);
assert.equal(tramOf(g).status,'no_power');
assert.equal(g.power.industryUse,TRAM_WATTS);
assert.equal(vein.resource.reserves,33);
place(g,46,44,'wind_gen');
place(g,48,44,'assembler').building.townOwned=true;
place(g,49,44,'tesla_turret').building.townOwned=true;
place(g,50,44,'wind_gen').building.townOwned=true;
const draw=computePowerSnapshot(g,.1);
assert.equal(draw.use,TRAM_WATTS);
assert.equal(draw.gen,28);
const bend=tramOf(g).points[1],road=W.getTile(c,bend.tx,bend.ty);
road.building={id:'campfire'};
step(g,.5);
assert.equal(tramOf(g).status,'blocked');
assert.ok(!traceRail(c,99,99));
road.building=null;
step(g,15);
assert.equal(tramOf(g).status,'jammed');
assert.equal(tramOf(g).loaded,true);
assert.equal(vein.resource.reserves,32);
step(g,20);
assert.equal(vein.resource.reserves,32);
assert.equal(g.inv.iron_ore||0,0);
const saved=JSON.parse(JSON.stringify(serializeExtensions(g)));
const back=rig();
back.worlds.cavern=W.hydrateWorld(JSON.parse(JSON.stringify(W.serializeWorld(c))));
hydrateExtensions(back,saved);
assert.equal(W.getTile(back.worlds.cavern,40,47).resource.reserves,32);
assert.deepEqual(tramStatus(g),tramStatus(back));
place(back,46,44,'wind_gen');
const belt=place(back,44,42,'belt');
belt.beltItem={item:'coal',count:1,progress:0,fromDir:1};
step(back,1);
assert.equal(tramOf(back).loaded,true);
assert.equal(belt.beltItem.item,'coal');
place(back,45,42,'collector');
step(back,2);
assert.equal(back.inv.coal,1);
assert.equal(back.inv.iron_ore,1);
assert.equal(tramOf(back).delivered,1);
assert.equal(tramOf(back).loaded,false);
const last=W.getTile(back.worlds.cavern,40,47);
last.resource.reserves=1;
step(back,19);
assert.equal(last.resource,null);
assert.equal(tramOf(back).status,'empty');
assert.equal(back.inv.iron_ore,2);
assert.equal(tramOf(back).delivered,2);
assert.equal(back.power.industryUse<TRAM_WATTS+2,true);
const bad=structuredClone(saved);
bad.mine_tram.data.route='13';
hydrateExtensions(back,bad);
assert.equal(tramOf(back),null);
const host=rig(),guest=rig(),plan=quote(host),def=getNetCommand('tram:lay');
guest.isHost=false;
assert.equal(def.executeHost(guest,plan).reason,'host_only');
host.multiplayer={connected:true,isHost:true,remotePlayersById:{u:{...guest.player,layer:'cavern'}}};
host.player.x=0;host.activeLayer='surface';
const ctx={isRemoteGuest:true,actorId:'u'};
assert.deepEqual(def.prepareGuestEscrow(guest,plan).items,plan.cost);
assert.equal(def.executeHost(host,plan,ctx).reason,'escrow');
const req={...plan,_escrowSummary:Object.entries(plan.cost).map(([itemId,quantity])=>({itemId,quantity}))};
assert.equal(def.executeHost(host,req,ctx).ok,true);
assert.equal(def.executeHost(host,req,ctx).reason,'changed');
assert.equal(host.inv.copper||0,0);
const channel=getSyncChannel('mine_tram');
channel.hydrateGuest(guest,channel.serializeHost(host));
assert.deepEqual(tramOf(guest),tramOf(host));
step(guest,1);
assert.deepEqual(tramOf(guest),tramOf(host));
console.log('[PASS] Powered mine tram, finite seams, power cuts, blockage, in-flight save, escrow, load and handoff');

{
  const { configureMachine,getMachineDiagnostics }=await import('../js/factory.js');
  const desk=rig();
  desk.activeLayer='surface';
  desk.inv.iron_ore=36;
  place(desk,44,43,'spirit_reactor');
  const belt=place(desk,43,44,'belt'),near=place(desk,44,44,'furnace');
  place(desk,45,44,'collector');
  const far=place(desk,57,44,'furnace');
  place(desk,58,44,'collector');
  step(desk,6);
  assert.equal(getMachineDiagnostics(desk,44,44).supply,'belt');
  assert.equal(getMachineDiagnostics(desk,57,44).status,'remote');
  assert.equal(desk.inv.iron_ore,36);
  belt.beltItem={item:'iron_ore',count:1,progress:.3,fromDir:1};
  step(desk,6);
  assert.equal(desk.inv.iron_ore,36);
  assert.equal(desk.inv.iron,1);
  const chest=place(desk,57,48,'storage_chest');
  step(desk,1.5);
  assert.equal(getMachineDiagnostics(desk,57,44).supply,'stock');
  assert.equal(desk.inv.iron_ore,35);
  chest.building=null;
  W.syncBuildingIndexForTile(desk.worlds.surface,chest);
  step(desk,7);
  assert.equal(desk.inv.iron,2);
  assert.equal(desk.inv.iron_ore,35);
  assert.equal(getMachineDiagnostics(desk,57,44).supply,'remote');
  assert.equal(configureMachine(desk,near,'feed').ok,true);
  assert.equal(near.building.production.feedMode,'belt');
  configureMachine(desk,near,'feed');
  assert.equal(near.building.production.feedMode,'warehouse');
  step(desk,1);
  assert.equal(desk.inv.iron_ore,34);
  const dir=far.building.dir;
  assert.equal(configureMachine(desk,far,'rotate').ok,true);
  assert.equal(far.building.dir,(dir+1)%4);
  assert.equal(getNetCommand('industry:configure').executeHost(desk,
    {tx:57,ty:44,op:'rotate',before:'furnace/1/0/hybrid'}).reason,'changed');
  desk.isHost=false;
  assert.equal(configureMachine(desk,far,'rotate').reason,'host_only');
}
console.log('[PASS] Belt priority, warehouse radius, retained paid work and machine controls');
