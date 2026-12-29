import assert from 'node:assert/strict';
import * as World from '../js/world.js';
import * as Farm from '../js/farming.js';
import * as Ledger from '../js/farmEconomy.js';
import * as Core from '../js/coreOverhaul.js';
import * as Net from '../js/netAuthority.js';
import { ITEMS, TILE_SIZE } from '../js/config.js';
import * as Factory from '../js/factory.js';
import * as Orders from '../js/sandboxFusion.js';
import { hammerBlueprintTile } from '../js/entities.js';

const xy=n=>(n+.5)*TILE_SIZE;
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
function place(g,id,dx=1,dy=0) {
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

// Compare finished, reachable chambers with the same stations outdoors.
// Fixtures only; no player data or admin flags are required.
function site(id,closed=true) {
  const g=game(), w=world(g);
  for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
    const wall=Math.abs(x)===2||Math.abs(y)===2;
    place(g,wall&&Math.max(Math.abs(x),Math.abs(y))===2
      ? y===2&&x===1?'auto_door':!closed&&x===0&&y===-2?null:'brick_wall':null,x,y);
  }
  const t=place(g,id,0,0);
  for(let k=0;k<2;k++)g.disciples.push({id:'worker'+k,hp:90,maxHp:90,state:'idle',role:'worker',x:g.player.x,y:g.player.y});
  for(const item of ['lingzhi','spirit_stone','rice','meat','iron']) materials(g,item,14);
  World.recomputeMultiBlockStructures(w);
  return {g,w,t};
}
function order(g,id='brew_qi') {
  const row=Orders.addWorkBill(g,id,{mode:'count',target:1});
  assert(row.ok);return row.bill;
}
function run(g,ticks) {for(let k=0;k<ticks;k++)Orders.updateSandboxFusion(g,.05)}
for(const closed of [true,false]) {
  const {g,w,t}=site('alchemy_stove',closed);
  assert.equal(World.getRoomAtTile(w,t.x,t.y)?.specialty,closed?'alchemy':undefined);
  const pill=order(g),food=order(g,'cook_meal');
  run(g,76);
  assert.equal(g.inv.pill_qi||0,0);
  run(g,1);
  assert.equal(pill.remaining,closed?0:1);
  assert.equal(food.remaining,1);
  assert.equal(g.inv.lingzhi,closed?12:14);
  console.log('alchemy',closed?'closed':'open','3.85s',g.inv.pill_qi||0,'pill(s), food',g.inv.spirit_meal||0);
  run(g,23);
  assert.equal(g.inv.lingzhi,12);assert.equal(g.inv.spirit_stone,12);
  assert.equal(food.remaining,0);
  assert.equal(g.sandboxFusion.stats.billsFulfilled,2);
  run(g,110);
  assert.equal(g.sandboxFusion.stats.billsFulfilled,2);
}
{
  const {g,w,t}=site('alchemy_stove'),pill=order(g);
  run(g,40);
  assert(Math.abs(Orders.getWorkBillStatus(g,pill).progress-.52)<.0001);
  assert(World.removeMultiTileBuilding(w,t.x,t.y-2).ok);
  assert.equal(World.getRoomAtTile(w,t.x,t.y),null);
  run(g,47);assert.equal(pill.remaining,1);
  run(g,1);assert.equal(pill.remaining,0);
  console.log('breach: 2s x 1.3 + 2.4s x 1; one original bill, no reset or duplicate');
}
{
  const {g,w,t}=site('alchemy_stove');
  place(g,'assembler',-1,0);
  World.recomputeMultiBlockStructures(w);
  assert.equal(World.getRoomAtTile(w,t.x,t.y).specialty,'');
  const pill=order(g);run(g,77);assert.equal(pill.remaining,1);
  console.log('mixed: generic workshop, no pill specialty');
}
function machine(closed){
  const {g,w,t}=site('assembler',closed);
  for(let k=-1;k<=1;k++)place(g,'wind_gen',k,-3);
  World.recomputeMultiBlockStructures(w);
  assert.equal(Factory.getWorkshopSpeedMult(w,t.x,t.y),closed?1.30:1);
  assert.equal(World.getRoomAtTile(w,t.x,t.y)?.specialty,closed?'industry':undefined);
  Factory.setMachineFeedMode(t.building,'hybrid');
  t.building.production.inputBins.iron=1;
  for(let i=0;i<10;i++)Factory.updateFactory(g,.05);
  const a=t.building.production.activeJob;
  console.log('industry',closed?'closed':'open',t.building.opStatus,'assembly work',a?.work);
  assert(a?.work>0);
  const first=a.work;
  if(closed) {
    assert(World.removeMultiTileBuilding(w,t.x,t.y-2).ok);
    assert.equal(Factory.getWorkshopSpeedMult(w,t.x,t.y),1);
    for(let i=0;i<10;i++)Factory.updateFactory(g,.05);
    assert(Math.abs((a.work-first)*1.3-first)<.0001);
  }
  return first;
}
assert(Math.abs(machine(true)/machine(false)-1.3)<.0001);
console.log('PASS original recipe settlement and active industrial job');

{
  const {g,w,t}=site('brick_wall');
  t.building.blueprint=true;
  t.building.maxHp=340;
  const unit=g.disciples[0];
  const origin=[unit.x,unit.y];
  assert(hammerBlueprintTile(g,t,100));
  assert(!t.building.blueprint);
  for(const u of [unit,g.player]){
    assert.equal(Math.hypot(u.x-origin[0],u.y-origin[1]),TILE_SIZE);
    assert(!World.isTileBlocked(w,Math.floor(u.x/TILE_SIZE),Math.floor(u.y/TILE_SIZE),false,false,false));
  }
  console.log('PASS builder and hero both clear a wall footprint on completion');
}
{
  const {g,t}=site('brick_wall');
  t.building.blueprint=true;
  for(const [x,y] of [[-1,0],[1,0],[0,1],[0,-1]])place(g,'brick_wall',x,y);
  assert(!hammerBlueprintTile(g,t,100));
  assert(t.building.blueprint);
  assert.equal(g.player.x,xy(t.x));assert.equal(g.player.y,xy(t.y));
  console.log('PASS surrounded occupants never teleported through walls');
}

import * as Plans from '../js/roomPlans.js';
import * as Blueprints from '../js/blueprints.js';
import * as Artisan from '../js/artisanMachines.js';
import {roomCutaway} from '../js/roofArt.js';
const stock=(g,i)=>[g.inv[i]||0,g.farmEconomy.ledger.filter(l=>l.itemId===i).reduce((a,b)=>a+b.quantity,0)];
function yard(id='cellar',turn=0) {
  const g=game(),w=world(g),bp=Plans.roomPlan('room_'+id,turn);
  const x=w.spawnX+2,y=w.spawnY-2;
  for(let j=-1;j<8;j++)for(let i=-1;i<8;i++) place(g,null,i+2,j-2);
  for(const [key,n] of Object.entries(bp.totalCost)) materials(g,key,n+3);
  return {g,w,bp,x,y};
}
for(const style of ['cellar','alchemy','industry','bedroom']) {
  for(let r=0;r<4;r++) {
    const {g,w,bp,x,y}=yard(style,r),inv={...g.inv};
    assert(Plans.previewRoomPlan(g,bp,x,y).ok);
    const got=Plans.orderRoomPlan(g,bp,x,y);
    assert(got.ok,JSON.stringify(got));
    assert.equal(got.placed,bp.items.length);
    for(const k of Object.keys(bp.totalCost))assert.deepEqual(stock(g,k),[3,3],style+' '+k);
    const room=w.multiBlockRooms.find(t=>t.sheltered);
    assert.equal(room?.specialty||room?.type,style);
    assert.equal(roomCutaway(g,room,w),false);
    g.hoverTile={tx:x+1,ty:y+1};
    assert.equal(roomCutaway(g,room,w),true);
    const count=g.stats.buildingsPlaced;
    assert(!Plans.orderRoomPlan(g,bp,x,y).ok);
    assert.equal(g.stats.buildingsPlaced,count);
    assert.equal(inv.wood-g.inv.wood,bp.totalCost.wood);
  }
}
{
  const {g,w,bp,x,y}=yard();
  const inv={...g.inv};
  assert.match(Plans.previewRoomPlan(g,bp,x+40,y).blocked,/靠近/);
  g.disciples.push({hp:98,x:xy(x),y:xy(y),targetX:0,targetY:0});
  assert.match(Plans.previewRoomPlan(g,bp,x,y).blocked,/有人/);
  assert(!Plans.orderRoomPlan(g,bp,x,y).ok);
  g.disciples.length=0;
  place(g,'brick_wall',4,2);
  assert.match(Plans.previewRoomPlan(g,bp,x,y).blocked,/通道/);
  const res=Plans.orderRoomPlan(g,bp,x,y);
  assert(!res.ok && res.reason.includes('通道'));
  assert.deepEqual(g.inv,inv);
  assert(!World.getTile(w,x,y).building);
  place(g,null,4,2);
  const t=World.getTile(w,x+2,y+1);
  t.resource={type:'tree',hp:12};
  assert.equal(Plans.previewRoomPlan(g,bp,x,y).obstacle.gx,x+2);
  assert(!Plans.orderRoomPlan(g,bp,x,y).ok);
  assert.deepEqual(g.inv,inv);
  t.resource=null;
  g.player.x+=12*TILE_SIZE;
  assert(Plans.previewRoomPlan(g,bp,x,y).missing.some(m=>m.id==='wood' && m.short===bp.totalCost.wood));
  assert(!Plans.orderRoomPlan(g,bp,x,y).ok);
  assert.deepEqual(g.inv,inv);
  for(const [id,n] of Object.entries(bp.totalCost))g.coreOverhaul.pocket[id]=n;
  assert(Plans.orderRoomPlan(g,bp,x,y).ok);
  assert(!g.coreOverhaul.pocket.wood);
  assert.deepEqual(stock(g,'wood'),[3,3]);
}
{
  const {g,w,bp,x,y}=yard();
  g.disciples.push({id:'artisan',role:'worker',hp:100,x:g.player.x,y:g.player.y});
  const plan=Plans.orderRoomPlan(g,bp,x,y);
  assert.equal(plan.blueprints,15);
  assert(!World.getRoomAtTile(w,x+1,y+1));
  const cells=bp.items.map(it=>World.getTile(w,x+it.dx,y+it.dy));
  // Finish every wall before the still-unbuilt keg.
  const keg=cells.find(t=>t.building.id==='artisan_keg');
  for(const t of cells) if(t!==keg) assert(hammerBlueprintTile(g,t,100));
  assert(!World.getRoomAtTile(w,x+1,y+1));
  assert(hammerBlueprintTile(g,keg,100));
  assert.equal(World.getRoomAtTile(w,keg.x,keg.y)?.specialty,'cellar');
  materials(g,'rice',3,2);
  assert(Artisan.loadArtisanMachine(g,keg.x,keg.y,'rice').ok);
  const status=()=>Artisan.getArtisanMachineStatus(g,keg.x,keg.y);
  assert.equal(status().remainingSec,38.4);
  Artisan.updateArtisanMachines(g,12);
  assert.equal(keg.building.artisan.progress,15);
  assert(World.removeMultiTileBuilding(w,x+1,y).ok);
  assert.equal(status().remainingSec,33);
  Artisan.updateArtisanMachines(g,32.9);
  assert.equal(status().state,'working');
  Artisan.updateArtisanMachines(g,.1);
  assert.equal(status().state,'ready');
  assert(Artisan.collectArtisanMachine(g,keg.x,keg.y).ok);
  assert(!Artisan.collectArtisanMachine(g,keg.x,keg.y).ok);
  assert.deepEqual(stock(g,'rice'),[2,2]);
  assert.deepEqual(stock(g,'spirit_wine'),[1,1]);
}
const copy=x=>JSON.parse(JSON.stringify(x));
for (const test of ['clear','occupied','short','tampered']) {
  const {g,bp,x,y}=yard(), {g:h,w:hw}=yard(),wire={};
  const actor={playerId:'guest',layer:'surface',targetX:g.player.x,targetY:g.player.y,hp:90};
  h.multiplayer={connected:true,isHost:true,playerId:'host',hostId:'host',remotePlayers:[actor],
    sendAuthorityAction(type,payload){if(type==='coop_rpc_ack')wire.ack=copy({playerId:'host',payload});}};
  g.multiplayer={connected:true,isHost:false,playerId:'guest',hostId:'host',
    sendAuthorityAction(type,payload){if(type==='coop_rpc_req')wire.request=copy({playerId:'guest',payload});}};
  if(test==='occupied') place(h,'brick_wall',4,2);
  if(test==='short') materials(g,'copper',0);
  const personal={...g.inv},authority={...h.inv};
  assert.equal(Blueprints.placeCustomBlueprint(g,bp,x,y).reason,'host_only');
  const placed=Plans.orderRoomPlan(g,bp,x,y);
  if(test==='short') {
    assert(!placed.ok);
    assert.deepEqual(g.inv,personal);
    assert(!wire.request);
    continue;
  }
  assert(placed.pending,JSON.stringify(placed));
  if (test==='tampered')wire.request.payload.args._escrowSummary[0].quantity--;
  const deliver=()=>Net.handleIncomingRpcReq(h,wire.request);
  const first=deliver();
  const done=test==='clear';
  assert.equal(first.ok,done,JSON.stringify(first));
  const initial=copy(wire.ack);
  deliver();
  Net.handleIncomingRpcAck(g,initial);
  Net.handleIncomingRpcAck(g,initial);
  assert.deepEqual(h.inv,authority);
  for(const [k,c] of Object.entries(bp.totalCost)) {
    const n=personal[k]-(done?c:0);
    assert.deepEqual(stock(g,k),[n,n],test+' '+k);
  }
  assert.equal(h.stats.buildingsPlaced||0,done?15:0);
  assert.equal(!!World.getRoomAtTile(hw,x+1,y+1),done);
}
console.log('[PASS] four room plans in all rotations, door clearance, field inventory, brewery, completion and duplicate deliveries');

{
  const {g}=site('alchemy_stove');
  const normal=order(g,'cook_meal'),first=order(g),second=order(g);
  run(g,40);
  assert(Math.abs(first.work-2.6)<.00001);
  assert(Math.abs(normal.work-2)<.00001);
  assert.equal(Orders.getWorkBillStatus(g,second).state,'queued');
  assert.equal(second.work,undefined);
  const saved=Orders.serializeSandboxFusion(g);
  Orders.hydrateSandboxFusion(g,saved);
  const [a,b,c]=g.sandboxFusion.bills;
  run(g,37);
  assert.equal(b.remaining,0);
  assert.equal(a.remaining,1);
  assert.equal(c.remaining,1);
  run(g,23);
  assert.equal(a.remaining,0);
  assert(c.work>1.4 && c.work<1.51);
  run(g,54);
  assert.equal(c.remaining,0);
  assert.equal(g.inv.pill_qi,4);
  assert.equal(g.sandboxFusion.stats.billsFulfilled,3);
  const bad=structuredClone(saved);
  bad.bills[1].work=5;
  assert(!Orders.validateSandboxFusionPayload(bad).ok);
}
{
  const {g,t}=site('alchemy_stove');
  g.disciples.length=1;
  const normal=order(g,'cook_meal'),pill=order(g);
  run(g,99);
  assert.equal(normal.remaining,1);assert(!pill.work);
  run(g,1);
  assert.equal(normal.remaining,0);assert(!pill.work);
  run(g,20);
  Orders.updateWorkBill(g,pill.id,{enabled:false});
  const work=pill.work;
  run(g,30);
  assert.equal(work,pill.work);
  Orders.updateWorkBill(g,pill.id,{enabled:true});
  t.building.dormant=true;run(g,100);
  assert.equal(work,pill.work);
  t.building.dormant=false;run(g,57);
  assert.equal(pill.remaining,0);
}
{
  const {g,w,t}=site('alchemy_stove');
  const outside=place(g,'alchemy_stove',3,0);
  World.recomputeMultiBlockStructures(w);
  const a=order(g),b=order(g);
  run(g,20);Factory.updateFactory(g,.05);
  assert(Math.abs(t.building.workProgress-.26)<.001);
  assert(Math.abs(outside.building.workProgress-.20)<.001);
  run(g,57);
  assert.equal(a.remaining,0);assert.equal(b.remaining,1);
  // Relocating to the vacated faster stove helps only the remaining time.
  run(g,17);assert.equal(b.remaining,1);run(g,1);assert.equal(b.remaining,0);
}
{
  const {g}=site('artisan_keg'),bill=order(g);
  assert.equal(Orders.getWorkBillStatus(g,bill).state,'no_station');
  run(g,140);assert(!bill.work);assert.equal(bill.remaining,1);
}
console.log('[PASS] bill-specific work, one resident one order, one stove one batch, dormant and reloaded work');

import * as Command from '../js/coreRegistry.js';
import * as Works from '../js/orchardWorks.js';
import * as Save from '../js/saveMigrator.js';
const wine='spirit_wine', aged='artisan_aged_wine';
function cask(closed=true) {
  const {g,w,t}=site('artisan_keg',closed);
  materials(g,'rice',4,2);
  return {g,w,t};
}
const act=(g,t,key,args={})=>Command.dispatchNetCommand(g,key,{tx:t.x,ty:t.y,...args});
const pitch=(g,t)=>act(g,t,'artisan:load',{inputItemId:'rice'});
const seal=(g,t,expect=wine)=>act(g,t,'artisan:seal',{expect});
const draw=(g,t)=>act(g,t,'artisan:collect');
const plan=(g,t)=>act(g,t,'orchard:plan',{id:t.building.id,input:'rice',target:2,keep:0,rev:g.orchardWorks?.rev||0});

// 手投的青云灵酒可原桶封存。半成品一直留在桶内，不能再从任一背包领取。
for (const closed of [true,false]) {
  const {g,w,t}=cask(closed);
  const first=pitch(g,t);
  assert(first.ok);
  assert.equal(first.seconds,closed?38.4:48);
  assert.equal(seal(g,t).reason,'stale');
  assert.equal(Artisan.updateArtisanMachines(g,first.seconds),1);
  assert.equal(plan(g,t).reason,'machine_busy');
  const pending=copy(t.building.artisan);
  const initial=copy(g.inv);
  assert.equal(seal(g,t,'rice').reason,'stale');
  for (const edit of [{progress:47},{outputCount:2},{duration:49,progress:49},{quality:'invalid'},{inputId:'stone'}]) {
    t.building.artisan={...pending,...edit};
    assert.equal(Artisan.caskChoice(g,t),null);
    assert(!seal(g,t).ok);
    assert.equal(draw(g,t).reason,'invalid_output');
    assert.deepEqual(g.inv,initial);
  }
  t.building.artisan=pending;
  const choice=Artisan.caskChoice(g,t);
  assert.deepEqual(choice,{inputId:wine,outputId:aged,quality:'silver',outputCount:1,duration:110,seconds:closed?88:110});
  const batch=seal(g,t);
  assert(batch.ok);
  assert.equal(batch.seconds,choice.seconds);
  assert.equal(seal(g,t).reason,'stale');
  assert.equal(draw(g,t).reason,'not_ready');
  assert.deepEqual(g.inv,initial);
  assert.deepEqual(stock(g,'rice'),[3,3]);
  assert.equal(g.coreOverhaul.pocket.rice,1);
  assert.deepEqual(stock(g,wine),[0,0]);
  Artisan.updateArtisanMachines(g,8);
  const partial=copy(t.building.artisan);
  assert.equal(partial.progress,closed?10:8);
  // 重新读取世界与工位归属，剩余时长按当前建筑状态计算。
  const save=copy(Save.serializeExtensions(g));
  const h=game();
  h.worlds.surface=World.hydrateWorld(copy(World.serializeWorld(w)));
  h.inv=copy(g.inv); h.coreOverhaul=copy(g.coreOverhaul); h.farmEconomy=copy(g.farmEconomy);
  Save.hydrateExtensions(h,{orchard_works:save.orchard_works});
  World.recomputeMultiBlockStructures(world(h));
  const tile=Works.machineAt(world(h),t.x,t.y);
  assert.deepEqual(tile.building.artisan,partial);
  assert.equal(Works.lineOf(h,tile).owner,'local');
  const left=Artisan.getArtisanMachineStatus(h,t.x,t.y).remainingSec;
  assert.equal(left,batch.seconds-8);
  Artisan.updateArtisanMachines(h,left-.1);
  assert(!draw(h,tile).ok);
  assert.equal(Artisan.updateArtisanMachines(h,.1),1);
  assert.equal(Artisan.caskChoice(h,tile),null);
  assert.equal(seal(h,tile,aged).reason,'reserved');
  const out=draw(h,tile);
  assert(out.ok);
  assert.equal(out.quality,'silver');
  assert.equal(out.count,1);
  assert.equal(out.itemId,aged);
  assert(!draw(h,tile).ok);
  assert(!seal(h,tile).ok);
  assert.deepEqual(stock(h,'rice'),[3,3]);
  assert.deepEqual(stock(h,wine),[0,0]);
  assert.deepEqual(stock(h,aged),[1,1]);
  assert.equal(h.coreOverhaul.pocket[aged],1);
}
console.log('[PASS] Hand-sealed cask, invalid jobs, 88/110 second maturation, save/load and single collection');
{
  const {g,t}=cask();
  assert(plan(g,t).ok);
  Artisan.updateArtisanMachines(g,.1);
  materials(g,'wood',Core.storageRoom(g));
  Artisan.updateArtisanMachines(g,100);
  assert(t.building.artisan.ready);
  assert(Works.lineOf(g,t).toStore);
  assert.equal(Artisan.caskChoice(g,t),null);
  assert.equal(seal(g,t).reason,'reserved');
  assert.equal(draw(g,t).reason,'warehouse_full');
  assert.deepEqual(stock(g,wine),[0,0]);
  materials(g,'wood',0);
  assert(draw(g,t).toStore);
  assert(!draw(g,t).ok);
  assert.deepEqual(stock(g,wine),[1,1]);
  assert.equal(Core.storedUnits(g,wine),1);
  assert.deepEqual(stock(g,aged),[0,0]);
}
console.log('[PASS] Automated batches stay reserved in a full warehouse, then transfer the original wine only once');

{
  const {g,t}=cask(), {g:h,t:original}=cask();
  let station=original;
  const actor={playerId:'visitor',targetX:xy(t.x),targetY:xy(t.y),hp:80,layer:'surface'};
  let req,ack;
  h.multiplayer={connected:true,isHost:true,playerId:'host',hostId:'host',remotePlayers:[actor],
    sendAuthorityAction(kind,payload){if(kind==='coop_rpc_ack')ack=copy({playerId:'host',payload});}};
  g.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'host',
    sendAuthorityAction(kind,payload){if(kind==='coop_rpc_req')req=copy({playerId:'visitor',payload});}};
  const channel=Command.getSyncChannel('orchard_works');
  function sync() {
    t.building=copy(station.building);
    channel.hydrateGuest(g,copy(channel.serializeHost(h)));
  }
  function relay(fn,reason) {
    req=ack=null;
    for(const peer of [g,h]) peer._netAuthority.rateBuckets.clear();
    const before=copy(h.inv);
    const sent=fn(g,t);
    assert(sent.pending,JSON.stringify(sent));
    const result=Net.handleIncomingRpcReq(h,req);
    assert.equal(result.ok,!reason,JSON.stringify(result));
    if(reason)assert.equal(result.reason,reason);
    const receipt=copy(ack), batch=copy(station.building);
    assert.equal(Net.handleIncomingRpcReq(h,req).reason,'duplicate_req');
    assert.deepEqual(station.building,batch);
    assert.deepEqual(h.inv,before);
    const settled=Net.handleIncomingRpcAck(g,receipt);
    assert.equal(settled.ok,!reason,JSON.stringify(settled));
    const after=copy(g.inv);
    assert.equal(Net.handleIncomingRpcAck(g,receipt).reason,'unknown_or_duplicate_ack');
    assert.deepEqual(g.inv,after);
    assert.equal(g._netAuthority.escrow.size,0);
    sync();
  }
  assert(pitch(h,station).ok);
  Artisan.updateArtisanMachines(h,39);
  sync();
  assert.equal(Artisan.caskChoice(g,t,'visitor',true),null);
  relay(seal,'reserved');
  assert(station.building.artisan.ready);
  assert(draw(h,station).ok);
  sync();
  relay(pitch);
  assert.deepEqual(stock(g,'rice'),[3,3]);
  Artisan.updateArtisanMachines(h,39);
  sync();
  assert.equal(seal(h,station).reason,'reserved');
  assert.equal(Artisan.caskChoice(g,t,'visitor',true).seconds,88);
  actor.targetX+=6*TILE_SIZE;
  relay(seal,'out_of_range');
  actor.targetX=xy(t.x);
  actor.downed=true;
  relay(seal,'out_of_range');
  actor.downed=false;
  relay(seal);
  assert.equal(Works.lineOf(h,station).owner,'visitor');
  assert.equal(station.building.artisan.inputId,wine);
  assert.equal(station.building.artisan.progress,0);
  assert.deepEqual(stock(h,wine),[1,1]);
  assert.deepEqual(stock(g,wine),[0,0]);
  relay(seal,'stale');
  Artisan.updateArtisanMachines(h,88);
  assert.equal(draw(h,station).reason,'reserved');
  sync();
  relay(draw);
  assert.deepEqual(stock(g,aged),[1,1]);
  assert.deepEqual(stock(h,aged),[0,0]);
  assert.equal(g.coreOverhaul.pocket[aged],1);
  relay(draw,'not_ready');
  assert.deepEqual(stock(g,aged),[1,1]);

  // 旧存档的世界保留在制酒，未必有工位归属扩展。恢复后由房主续作并指定入仓。
  assert(pitch(h,station).ok);
  Artisan.updateArtisanMachines(h,39);
  h.worlds.surface=World.hydrateWorld(copy(World.serializeWorld(world(h))));
  World.recomputeMultiBlockStructures(world(h));
  station=Works.machineAt(world(h),t.x,t.y);
  delete h.orchardWorks;
  assert(!Works.lineOf(h,station));
  sync();
  assert.equal(Artisan.caskChoice(h,station,'visitor',true),null);
  relay(seal,'reserved');
  relay(draw,'reserved');
  assert(station.building.artisan.ready);
  assert.equal(Artisan.caskChoice(h,station,'host').inputId,wine);
  assert(seal(h,station).ok);
  assert.equal(Works.lineOf(h,station).owner,'host');
  Artisan.updateArtisanMachines(h,88);
  const transferred=act(h,station,'artisan:collect',{toStore:true});
  assert(transferred.ok && transferred.toStore);
  assert.deepEqual(stock(h,aged),[1,1]);
  assert.equal(Core.storedUnits(h,aged),1);
  assert.equal(h.coreOverhaul.pocket[aged]||0,0);
  assert(!draw(h,station).ok);
  assert.deepEqual(stock(g,aged),[1,1]);
}
console.log('[PASS] Visitor cannot seal another batch, actor distance checked, guest-owned cask and idempotent delivery');
