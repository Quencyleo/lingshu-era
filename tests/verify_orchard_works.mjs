import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as World from '../js/world.js';
import * as Works from '../js/orchardWorks.js';
import * as Workshop from '../js/artisanMachines.js';
import * as Farm from '../js/farming.js';
import * as Ledger from '../js/farmEconomy.js';
import * as Core from '../js/coreOverhaul.js';
import * as Save from '../js/saveMigrator.js';
import * as Net from '../js/netAuthority.js';
import * as Registry from '../js/coreRegistry.js';
import { updateWorldTimeAndEconomy } from '../js/strategy.js';
import { ITEMS, CROPS, TILE_SIZE } from '../js/config.js';

const xy=n=>(n+.5)*TILE_SIZE;
const copy=raw=>JSON.parse(JSON.stringify(raw));
const world=g=>g.worlds.surface;
function game() {
  const surface=World.createSurfaceWorld(12761,{wildernessStart:true});
  const g={
    day:2,year:1,seasonIdx:0,era:1,timeOfDay:11,running:true,elapsed:0,simElapsed:0,activeLayer:'surface',
    worlds:{surface},enemies:{surface:[]},disciples:[],settlements:[],quests:[],completedQuests:[],factions:[],beasts:[],merchants:[],lootDrops:[],inv:{},ITEMS,
    projectiles:[],effects:[],telegraphs:[],squadOrder:'follow',activePolicies:[],starterCrates:[],
    stats:{kills:0},ownedEquip:['wood_sword'],weather:{id:'clear'},power:{},unlockedTechs:[],noiseLevel:8,
    player:{x:xy(surface.spawnX),y:xy(surface.spawnY),realm:0,qi:80,maxQi:80,hp:90,maxHp:90,hunger:96,sanity:100},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(){return true;},hasPolicy(){return false;},isUnlocked(){return true;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},addLog(){},
    addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
  Net.initNetAuthority(g);
  Core.ensureCoreOverhaulState(g);
  Farm.ensureFarmState(g);
  Ledger.ensureEconomyState(g);
  return g;
}
function place(g,id='artisan_press',dx=1,dy=0) {
  const w=world(g), t=World.getTile(w,w.spawnX+dx,w.spawnY+dy,true);
  Object.assign(t,{ground:'grass',tilled:false,resource:null,rock:null,crop:null,ruin:null});
  t.building=id ? {id,hp:100,maxHp:100,blueprint:false} : null;
  World.syncBuildingIndexForTile(w,t);
  World.markTileDirty(w,t);
  return t;
}
function materials(g,id,n,carried=0) {
  g.inv[id]=n;
  g.coreOverhaul.pocket[id]=carried;
  Core.reconcilePocketAndStorage(g);
  g.farmEconomy=null;
  Ledger.ensureEconomyState(g);
}
const act=(g,t,id,args={})=>Registry.dispatchNetCommand(g,id,{tx:t.x,ty:t.y,...args});
const schedule=(g,t,input='',args={})=>act(g,t,'orchard:plan',{rev:g.orchardWorks?.rev||0,id:t.building.id,keep:2,target:4,input,...args});
const manual=(g,t,id,mix=false)=>act(g,t,'artisan:load',{inputItemId:id,mix});
const take=(g,t,args={})=>act(g,t,'artisan:collect',args);
const stand=(g,t)=>Object.assign(g.player,{x:xy(t.x),y:xy(t.y)});

const advance=Workshop.updateArtisanMachines;
const levels=(g,id)=>[g.inv[id]||0,g.coreOverhaul.pocket[id]||0,g.coreOverhaul.stored[id]||0];
const run=(g,s)=>{for(let i=0;i<s*20;i++) updateWorldTimeAndEconomy(g,.05);};
const bloom=(g,id,x,y,growth=1)=>{
  const t=place(g,null,x,y);
  t.crop={id,maxGrowth:CROPS[id].growTime,growth:CROPS[id].growTime*growth};
  return t;
};
const blue='star_blueberry',fert='fert_retain';
{
  // One fixed agricultural clock, including fast-forward and dawn irrigation.
  const main=readFileSync(new URL('../js/game.js',import.meta.url),'utf8');
  assert.doesNotMatch(main,/ArtisanMachines\.(updateArtisanMachines|updateSprinklersAndScarecrows)\(/);
  const g=game(),t=place(g);
  materials(g,blue,14,2);
  assert.equal(schedule(g,t,blue).ok,true);
  assert.equal(schedule(g,t,blue,{rev:0}).reason,'stale');
  const preview=Works.forecastOrder(g,t,blue,false,4,2);
  assert.deepEqual([preview.batches,preview.left,preview.seconds],[4,8,136]);
  assert.equal(manual(g,t,blue).reason,'machine_busy');
  run(g,17);
  assert.deepEqual(levels(g,blue),[13,2,11]);
  assert.equal(t.building.artisan.progress,17);
  assert.equal(g.inv[fert],undefined);
  run(g,17);
  assert.equal(t.building.artisan.progress,0);
  assert.deepEqual(levels(g,blue),[12,2,10]);
  assert.deepEqual(levels(g,fert),[1,0,1]);
  const forecast=Works.forecastOrder(g,t,blue,false,4,2);
  assert.deepEqual([forecast.pending,forecast.batches,forecast.seconds],[1,2,102]);
  Farm.stepFarm(g,102);
  assert.deepEqual(levels(g,blue),[10,2,8]);
  assert.deepEqual(levels(g,fert),[4,0,4]);
  assert.equal(Works.orderStatus(g,t),'已备足');
  assert.equal(t.building.artisan,null);
  const spray=place(g,'sprinkler_basic',-2), field=place(g,null,-3);
  Object.assign(field,{tilled:true,watered:false,moisture:0});
  g.timeOfDay=5.99;
  g.farm.sprinklerElapsed=1;
  updateWorldTimeAndEconomy(g,.05);
  assert.equal(g.farm.sprinklerElapsed,0);
  assert.ok(field.watered);
  assert.ok(spray.building.lastWaterPulseAt!=null);
  assert.ok(Ledger.validateEconomyState(Ledger.serializeEconomyState(g)).ok);
}
console.log('[PASS] Single clock, exact batch boundary, dawn pulse and stock forecasts');

{
  const g=game(), a=place(g), b=place(g,'artisan_press',2);
  materials(g,blue,7,2);
  materials(g,fert,3);
  assert.ok(schedule(g,a,blue).ok);
  assert.ok(schedule(g,b,blue).ok);
  advance(g,1);
  assert.deepEqual(levels(g,blue),[6,2,4]);
  assert.equal([a,b].filter(t=>t.building.artisan).length,1);
  advance(g,33);
  assert.deepEqual(levels(g,fert),[4,0,4]);
  assert.ok(schedule(g,a,blue,{target:8}).ok);
  assert.ok(schedule(g,b,blue,{target:8}).ok);
  advance(g,34);
  assert.deepEqual(levels(g,blue),[4,2,2]);
  assert.deepEqual(levels(g,fert),[6,0,6]);
  assert.equal(Works.orderStatus(g,b),'保留原料');
  assert.equal(schedule(g,b,'wood').reason,'invalid_plan');
  assert.equal(schedule(g,b,blue,{keep:-1}).reason,'invalid_plan');
  assert.equal(schedule(g,b,blue,{target:999}).reason,'invalid_plan');
  assert.equal(schedule(g,b,blue,{mix:true}).reason,'invalid_plan');
  assert.equal(schedule(g,b,blue,{id:'seed_extractor'}).reason,'invalid_machine');
  assert.ok(schedule(g,b,'',{stop:true}).ok);
  assert.equal(manual(g,b,blue).ok,true);
  assert.deepEqual(levels(g,blue),[3,1,2]);
  advance(g,34);
  assert.equal(take(g,b).ok,true);
  assert.deepEqual(levels(g,fert),[7,1,6]);
  assert.equal(take(g,b).reason,'not_ready');
  const m=place(g,'seed_extractor',3);
  materials(g,'rice',6,2);
  g.kitchen={reserve:4};
  assert.ok(schedule(g,m,'rice',{keep:0}).ok);
  advance(g,30);
  assert.equal(Works.orderStatus(g,m),'保留原料');
  assert.deepEqual(levels(g,'rice'),[6,2,4]);
  assert.ok(schedule(g,m,'',{stop:true}).ok);
  assert.ok(schedule(g,m,'rice',{keep:0}).ok);
  g.kitchen.reserve=3;
  advance(g,30);
  assert.deepEqual(levels(g,'seed_rice'),[2,0,2]);
  assert.deepEqual(levels(g,'rice'),[5,2,3]);
}
console.log('[PASS] Multiple workshops share stock targets, kitchen reserve and separate manual pickup');

{
  const g=game(), t=place(g,'artisan_press',32);
  assert.equal(schedule(g,t,blue).reason,'out_of_range');
  stand(g,t);
  materials(g,blue,9,3);
  assert.equal(manual(g,t,blue).ok,true);
  assert.equal(schedule(g,t,blue).reason,'machine_busy');
  advance(g,34);
  assert.equal(take(g,t,{toStore:true}).reason,'no_warehouse');
  assert.ok(take(g,t).ok);
  assert.ok(schedule(g,t,blue).ok);
  assert.equal(Works.orderStatus(g,t),'未接仓');
  for(const [id,n] of Object.entries(Core.STOCK_REACH)) {
    if(id==='camp')continue;
    const slot=place(g,id,32+n+1);
    assert.equal(Works.connection(g,t),null);
    place(g,null,32+n+1);
    const gate=place(g,id,32+n);
    if(id==='drone_hub'){
      g.power={gen:0,industryRatio:1};
      assert.equal(Works.connection(g,t),null);
      g.power={gen:2,industryRatio:.24};
      assert.equal(Works.connection(g,t),null);
      g.power={gen:2,industryRatio:.25};
    }
    assert.equal(Works.connection(g,t)?.id,id);
    for(const flags of [{townOwned:true},{hp:0},{blueprint:true},{isPart:true},{isSubTile:true},{hostile:true}]) {
      const before=gate.building;
      gate.building={...before,...flags};
      assert.equal(Works.connection(g,t),null);
      gate.building=before;
    }
    place(g,null,32+n);
  }
  const hub=place(g,'drone_hub',44);
  advance(g,10);
  assert.equal(t.building.artisan.progress,10);
  g.power.gen=0;
  advance(g,24);
  assert.ok(t.building.artisan.ready);
  assert.equal(take(g,t).reason,'no_warehouse');
  assert.deepEqual(levels(g,fert),[1,1,0]);
  g.power.gen=1;
  advance(g,1);
  assert.deepEqual(levels(g,fert),[2,1,1]);
  assert.equal(t.building.artisan.progress,1);
  hub.building=null;
  assert.ok(schedule(g,t,'',{stop:true}).ok);
  advance(g,33);
  assert.ok(take(g,t).ok);
  assert.deepEqual(levels(g,fert),[3,2,1]);
}
console.log('[PASS] Real warehouse radii, unpowered relay, inactive structures and stopped-job recovery');

{
  const g=game(), t=place(g,'seed_extractor');
  materials(g,'rice',8);
  assert.ok(schedule(g,t,'rice').ok);
  advance(g,1);
  materials(g,'wood',Core.storageRoom(g)-1);
  assert.equal(Core.storageRoom(g),1);
  advance(g,29);
  assert.ok(t.building.artisan.ready);
  assert.equal(Works.orderStatus(g,t),'仓已满');
  assert.equal(take(g,t).reason,'warehouse_full');
  assert.deepEqual(levels(g,'seed_rice'),[0,0,0]);
  const save=copy(Save.serializeExtensions(g));
  assert.equal(save.orchard_works.data.lines[0].toStore,true);
  const before=copy(World.serializeWorld(world(g)));
  const h=game();
  h.worlds.surface=World.hydrateWorld(before);
  materials(h,'rice',7);
  Save.hydrateExtensions(h,{orchard_works:save.orchard_works});
  const tt=Works.machineAt(world(h),t.x,t.y);
  assert.equal(Works.lineOf(h,tt).plan.input,'rice');
  advance(h,.5);
  assert.deepEqual(levels(h,'seed_rice'),[2,0,2]);
  assert.deepEqual(levels(h,'rice'),[6,0,6]);
  assert.equal(tt.building.artisan.progress,.5);
  advance(h,29.5);
  assert.deepEqual(levels(h,'seed_rice'),[4,0,4]);
  const replacement=place(h,'seed_extractor');
  assert.equal(Works.lineOf(h,replacement),null);
  advance(h,40);
  assert.equal(Object.keys(h.orchardWorks.lines).length,0);
  assert.equal(replacement.building.artisan,undefined);
  Save.hydrateExtensions(h,{});
  assert.deepEqual(h.orchardWorks,{rev:0,lines:{}});
  Save.hydrateExtensions(h,{orchard_works:{_v:1,data:{rev:-2,lines:[
    {x:t.x,y:t.y,id:'seed_extractor',plan:{input:'rice',target:999,keep:0}},
    {x:'unsafe',y:1,id:'artisan_press',owner:'bad'},
    {x:1,y:1,id:'not_a_building',owner:'bad'},
    {x:1,y:1,id:'artisan_press',owner:'???'},
  ]}}});
  assert.deepEqual(h.orchardWorks,{rev:0,lines:{}});
}
console.log('[PASS] Full warehouse keeps output, world and extension resume once, no schedule inheritance');

{
  const routes=Object.entries(ITEMS).filter(([id,d])=>d.crop);
  assert.equal(routes.length,32);
  for(const [id,def] of routes){
    const crop=CROPS[def.crop];
    const route=Works.resolveArtisanRecipe('seed_extractor',crop.yieldItem);
    assert.deepEqual([route.outputId,route.outputCount,route.duration],[id,2,30]);
  }
  for(const [input,link] of Object.entries(Works.CROSS_SEEDS)) {
    const g=game(), t=place(g,'seed_extractor');
    materials(g,input,7,2);
    assert.equal(manual(g,t,input,true).reason,'no_flower');
    bloom(g,link.flower,7,0);
    const edge=bloom(g,link.flower,6,0,.49);
    assert.equal(manual(g,t,input,true).reason,'no_flower');
    edge.crop.growth=edge.crop.maxGrowth;
    edge.crop.withered=true;
    assert.equal(manual(g,t,input,true).reason,'no_flower');
    assert.deepEqual(levels(g,input),[7,2,5]);
    assert.ok(schedule(g,t,input,{mix:true,target:2}).ok);
    advance(g,75);
    assert.equal(Works.orderStatus(g,t),'缺花粉');
    edge.crop.withered=false;
    advance(g,71.5);
    assert.equal(t.building.artisan.ready,false);
    edge.crop=null;
    advance(g,.5);
    assert.deepEqual(levels(g,input),[6,2,4]);
    assert.deepEqual(levels(g,link.out),[2,0,2]);
    assert.equal(take(g,t).reason,'not_ready');
    assert.ok(Ledger.validateEconomyState(Ledger.serializeEconomyState(g)).ok);
  }
  const g=game(),t=place(g,'bee_house');
  g.seasonIdx=3;
  const star=bloom(g,'star_flower',2,0);
  bloom(g,'icelotus',2,1);
  assert.equal(Works.pollen(g,t).active,false);
  advance(g,65);
  assert.equal(t.building.artisan,undefined);
  bloom(g,'frost_plum',3,0);
  assert.equal(Works.pollen(g,t).quality,'gold');
  advance(g,60);
  star.crop=null;
  advance(g,5);
  const honey=take(g,t);
  assert.equal(honey.quality,'silver');
  assert.equal(honey.count,1);
  assert.equal(g.farmEconomy.ledger[0].quality,'silver');
  assert.ok(schedule(g,t,'',{target:2}).ok);
  advance(g,65);
  advance(g,65);
  assert.deepEqual(levels(g,'artisan_flower_honey'),[3,1,2]);
  advance(g,65);
  assert.deepEqual(levels(g,'artisan_flower_honey'),[3,1,2]);
  assert.equal(t.building.artisan.ready,true);
  const pole=place(g,'lightning_collector',-2);
  assert.ok(schedule(g,pole).ok);
  advance(g,90);
  assert.equal(pole.building.artisan,undefined);
  g.weather.id='storm';
  advance(g,45);
  g.weather.id='clear';
  advance(g,100);
  assert.equal(pole.building.artisan.progress,45);
  g.weather.id='rain';
  advance(g,45);
  assert.deepEqual(levels(g,'battery'),[1,0,1]);
}
console.log('[PASS] All crop seeds, three pollination routes, hive diversity and rain-only generation');

{
  // Exercise the actual escrow and acknowledgement code with separate worlds and inventories.
  const h=game(), g=game(), station=place(h), t=place(g);
  const actor={playerId:'visitor',x:xy(t.x),y:xy(t.y),hp:80,layer:'surface'};
  let request,ack;
  h.multiplayer={connected:true,isHost:true,playerId:'owner',hostId:'owner',remotePlayers:[actor],
    sendAuthorityAction(kind,payload){ if (kind==='coop_rpc_ack') ack=copy({playerId:'owner',payload}); }};
  g.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'owner',
    sendAuthorityAction(kind,payload){ if (kind==='coop_rpc_req') request=copy({playerId:'visitor',payload}); }};
  const prepare=(job=()=>manual(g,t,blue))=>{
    for (const peer of [g,h]) peer._netAuthority.rateBuckets.clear();
    request=ack=null;
    return job();
  };
  const wallet=who=>copy({p:who.coreOverhaul.pocket,s:who.coreOverhaul.stored,i:who.inv,l:who.farmEconomy.ledger});
  const settle=(success=true)=>{
    const old=wallet(h);
    const r=Net.handleIncomingRpcReq(h,request);
    assert.equal(r.ok,success,r.reason);
    assert.ok(ack);
    assert.equal(Net.handleIncomingRpcReq(h,request).reason,'duplicate_req');
    assert.deepEqual(wallet(h),old);
    const res=Net.handleIncomingRpcAck(g,ack);
    assert.equal(res.ok,success,res.reason);
    const once=wallet(g);
    assert.equal(Net.handleIncomingRpcAck(g,ack).reason,'unknown_or_duplicate_ack');
    assert.deepEqual(wallet(g),once);
    assert.equal(g._netAuthority.escrow.size,0);
    return res;
  };
  const channel=Registry.getSyncChannel('orchard_works');
  const sync=()=>{
    t.building=copy(station.building);
    channel.hydrateGuest(g,copy(channel.serializeHost(h)));
  };
  materials(h,blue,23,4);
  materials(g,blue,7);
  assert.equal(prepare().ok,false);
  assert.equal(request,null);
  materials(g,blue,7,2);
  assert.equal(schedule(g,t,blue).ok,false);
  assert.equal(Workshop.loadArtisanMachine(g,t.x,t.y,blue).reason,'host_only');
  assert.equal(Workshop.collectArtisanMachine(g,t.x,t.y).reason,'host_only');
  assert.equal(Farm.stepFarm(g,100),0);
  assert.equal(advance(g,100),0);
  assert.ok(prepare().pending);
  assert.equal(Net.cancelGuestRequests(g,'owner'),1);
  assert.deepEqual(levels(g,blue),[7,2,5]);
  assert.ok(prepare().pending);
  request.payload.args._escrowSummary[0].quantity=3;
  assert.equal(settle(false).reason,'escrow_mismatch');
  assert.deepEqual(levels(g,blue),[7,2,5]);
  assert.ok(prepare().pending);
  actor.x+=TILE_SIZE*50;
  assert.equal(settle(false).reason,'out_of_range');
  actor.x=xy(t.x);
  assert.deepEqual(levels(g,blue),[7,2,5]);
  assert.ok(prepare().pending);
  settle();
  sync();
  assert.equal(Works.lineOf(g,t).owner,'visitor');
  assert.deepEqual(levels(g,blue),[6,1,5]);
  assert.deepEqual(levels(h,blue),[23,4,19]);
  assert.equal(schedule(h,station,blue).reason,'machine_busy');
  advance(h,34);
  assert.equal(take(h,station).reason,'reserved');
  sync();
  assert.ok(prepare(()=>take(g,t)).pending);
  settle();
  assert.deepEqual(levels(g,fert),[1,1,0]);
  assert.deepEqual(levels(h,fert),[0,0,0]);
  assert.equal(g.farmEconomy.ledger.find(l=>l.itemId===fert).source,'market');
  sync();
  assert.ok(prepare().pending);
  settle();
  advance(h,34);
  h.multiplayer.remotePlayers=[];
  assert.equal(take(h,station).reason,'reserved');
  h.day++;
  assert.equal(take(h,station).toStore,true);
  assert.deepEqual(levels(h,fert),[1,0,1]);
  h.multiplayer.remotePlayers=[actor];
  assert.ok(schedule(h,station,blue).ok);
  advance(h,33);
  sync();
  assert.equal(Works.lineOf(g,t).toStore,true);
  assert.equal(Works.lineOf(g,t).plan.input,blue);
  assert.ok(prepare(()=>take(g,t)).pending);
  assert.equal(settle(false).reason,'not_ready');
  assert.deepEqual(levels(h,blue),[22,4,18]);
  // A promoted guest owns its own warehouse. Only the already paid job can finish here.
  g.multiplayer.isHost=true;
  g.multiplayer.hostId='visitor';
  g._coopSaveIsolated=true;
  materials(g,blue,2,2);
  advance(g,1);
  assert.deepEqual(levels(g,fert),[2,1,1]);
  assert.equal(t.building.artisan,null);
  assert.deepEqual(levels(g,blue),[2,2,0]);
  advance(g,70);
  assert.deepEqual(levels(g,fert),[2,1,1]);
  assert.equal(g._coopSaveIsolated,true);
  assert.ok(Ledger.validateEconomyState(Ledger.serializeEconomyState(g)).ok);
}
console.log('[PASS] Guest pocket escrow, cancellation, malformed lots, distance, claims, disconnection and migration');
