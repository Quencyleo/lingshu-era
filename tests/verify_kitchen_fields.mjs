import assert from 'node:assert/strict';
import * as World from '../js/world.js';
import * as Farm from '../js/farming.js';
import * as Factory from '../js/factory.js';
import { STORY_EVENTS } from '../js/strategy.js';
import * as Ledger from '../js/farmEconomy.js';
import * as Core from '../js/coreOverhaul.js';
import * as Save from '../js/saveMigrator.js';
import * as Net from '../js/netAuthority.js';
import * as Registry from '../js/coreRegistry.js';
import { ITEMS, TILE_SIZE } from '../js/config.js';

const xy=n=>(n+.5)*TILE_SIZE;
const copy=raw=>JSON.parse(JSON.stringify(raw));
const world=g=>g.worlds.surface;
function game() {
  const surface=World.createSurfaceWorld(12761,{wildernessStart:false});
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

const stand=(g,t)=>Object.assign(g.player,{x:xy(t.x),y:xy(t.y)});

import * as Entities from '../js/entities.js';
import * as Kitchen from '../js/kitchen.js';
import * as Colony from '../js/colonySim.js';
import * as Bills from '../js/sandboxFusion.js';
import { renderKitchen } from '../js/kitchenPanel.js';
import { discipleMotion } from '../js/dutyArt.js';

function fieldGame(n=3) {
 const g=game(), w=world(g);
 Object.assign(g,{day:1,timeOfDay:8,tutorialDone:true,tutorialStep:7,weather:{id:'clear',rain:0},_cavernBossChecked:true});
 Object.assign(g.player,{cult:0,weapon:'wood_sword',armor:'cloth_robe',facing:0,atkCd:0});
 g.inv={credits:180,science:30,wood:45,stone:35,coal:12,iron_ore:8,iron:14,copper_ore:6,copper:10,
    spirit_ore:6,spirit_stone:8,scrap:8,ammo:24, seed_rice:12,seed_lingzhi:5,seed_cyberwheat:2,rice:8,
    ration:5,meat:4,spirit_meal:3,bandage:3,antibiotic:2,pill_qi:2,tranq_dart:6};
 Core.packStartingSupplies(g);
 g.farmEconomy=null;
 Ledger.ensureEconomyState(g);
 for(let i=0;i<n;i++){
   const d=Colony.ensureDiscipleProfile(Entities.createDisciple(xy(w.spawnX-1+i),xy(w.spawnY),i===2?'soldier':'worker',['林明','林青','韩墨'][i]),i);
   d.trait={};d.traits=[];
   g.disciples.push(d);
 }
 return g;
}
const row=g=>{const cells=[];World.forEachTilledTile(world(g),t=>{if(Math.hypot(t.x-world(g).spawnX,t.y-world(g).spawnY)<=18) cells.push(t);});return cells;};
// 门人采集野外稻草时种子可能落到掌门脚边。只允许真实、已离地且入账的拾取增加行囊种子。
const groundSeeds=(g,id)=>g.lootDrops.reduce((n,x)=>n+(x.itemId===id&&!x.visualOnly&&!x.settled?x.qty:0),0);
function step(g,s,dt=.2,audit=null){
 const chunks=Math.round(s/dt);
 for(let i=0;i<chunks;i++) {
   g.elapsed+=dt;g.simElapsed+=dt;
   g.timeOfDay+=dt*.25;
   if(g.timeOfDay>=24){g.timeOfDay-=24;g.day++;g.seasonIdx=Math.floor((g.day-1)/3)%4;}
   Farm.stepFarm(g,dt);
   Entities.updateDisciples(g,dt);
   if (!audit) { Entities.updateLootDrops(g,dt); continue; }
   for(const a of audit) {
     assert.equal(g.coreOverhaul.pocket[a.id],a.start+a.received,'worker touched personal '+a.id);
     a.ground=groundSeeds(g,a.id);
     a.total=g.inv[a.id]||0;
   }
   Entities.updateLootDrops(g,dt);
   for(const a of audit) {
     const gain=(g.inv[a.id]||0)-a.total;
     assert.ok(gain>=0);
     assert.equal(a.ground-groundSeeds(g,a.id),gain,'seed pickup must remove the same quantity from ground');
     a.received+=gain;
     assert.equal(g.coreOverhaul.pocket[a.id],a.start+a.received);
   }
 }
}
{
 const g=fieldGame(0),t=row(g)[0];
 assert.deepEqual(Farm.cropBaseline('rice'),{seconds:24,min:2,max:2});
 assert.deepEqual(Farm.cropBaseline('lingzhi'),{seconds:24,min:1,max:1});
 assert.deepEqual([Core.storedUnits(g,'seed_rice'),g.coreOverhaul.pocket.seed_rice],[10,2]);
 assert.deepEqual([Core.storedUnits(g,'ration'),g.coreOverhaul.pocket.ration],[3,2]);
 assert.equal(g.coreOverhaul.pocket.ammo,24);
 assert.equal(g.coreOverhaul.pocket.spirit_meal,1);
 assert.ok(Farm.trainingPlot(g,t));
 assert.ok(act(g,t,'farming:sow',{seed:'seed_rice'}).ok);
 assert.equal(g.stats.cropsPlanted,1);
 assert.equal(g.inv.seed_rice,11);
 assert.ok(act(g,t,'farming:tend',{mode:'water'}).ok);
 assert.ok(t.moisture>=.78);
 assert.equal(Farm.needsIrrigation(t),false);
 t.moisture=.59;
 assert.equal(Farm.needsIrrigation(t),true);
 t.draining=true;
 assert.equal(Farm.needsIrrigation(t),false);
 t.draining=false;
 t.crop.growth=t.crop.maxGrowth;
 assert.equal(Farm.harvestFits(g,t,0),false);
 assert.equal(Farm.harvestFits(g,t,1),false);
 assert.equal(Farm.harvestFits(g,t,2),true);
 const hand=act(g,t,'farming:harvest',{cycleId:1});
 assert.equal(hand.ok,true);
 assert.equal(hand.ground,true);
 assert.equal(g.player.cult,6);
 assert.equal(g.stats.cropsHarvested,1);
 assert.equal(Farm.trainingPlot(g,t),false);
 assert.equal(g.lootDrops.filter(d=>!d.visualOnly).reduce((n,d)=>n+d.qty,0),2);
 assert.equal(act(g,t,'farming:harvest',{cycleId:1}).reason,'stale_cycle');
 assert.equal(g.player.cult,6);
 const far=place(g,null,14);
 far.tilled=true;
 assert.equal(act(g,far,'farming:sow',{seed:'seed_rice'}).reason,'out_of_range');
 stand(g,far);
 assert.ok(act(g,far,'farming:sow',{seed:'seed_rice'}).ok);
 assert.equal(g.inv.seed_rice,10);
 assert.equal(g.coreOverhaul.pocket.seed_rice,1);
 assert.equal(Core.storedUnits(g,'seed_rice'),9);
 materials(g,'fert_retain',4,1);
 assert.equal(act(g,t,'farming:fertilize',{fertId:'fert_retain'}).reason,'out_of_range');
 assert.ok(act(g,far,'farming:fertilize',{fertId:'fert_retain'}).ok);
 assert.equal(g.inv.fert_retain,3);
 assert.equal(Core.storedUnits(g,'fert_retain'),3);
 assert.equal(g.coreOverhaul.pocket.fert_retain||0,0);
 materials(g,'fert_speed',3);
 assert.equal(act(g,far,'farming:fertilize',{fertId:'fert_speed'}).reason,'insufficient_stock');
 assert.equal(g.inv.fert_speed,3);
 assert.equal(far.fertType,'retain');
 assert.ok(Ledger.validateEconomyState(Ledger.serializeEconomyState(g)).ok);
}
console.log('[PASS] Split starting kit, player tutorial ownership, crop-specific irrigation, measured reach and hand harvest');
{
 const g=fieldGame(), t=row(g)[0];
 const d=g.disciples[0];
 d.needs={hunger:10,rest:82,recreation:80,comfort:70};
 g.inv={rice:8,seed_rice:2,seed_cyberwheat:2,wild_leek:3,cyberwheat:1,ancient_immortal_fruit:4};
 g.coreOverhaul.pocket={seed_rice:2,wild_leek:1};
 Core.reconcilePocketAndStorage(g);
 g.farmEconomy=null;
 Ledger.ensureEconomyState(g);
 assert.equal(Farm.discipleSeed(g,t,'rice'),null);
 assert.ok(Kitchen.kitchenPlan(g,'seeding','save').ok);
 assert.equal(Farm.discipleSeed(g,t,'rice'),'rice');
 assert.equal(Farm.sowByDisciple(g,t,'rice'),true);
 assert.equal(g.inv.rice,6);
 assert.equal(g.inv.seed_rice,2);
 assert.equal(g.stats.cropsPlanted||0,0);
 assert.equal(Farm.sowByDisciple(g,row(g)[1],'rice'),false);
 materials(g,'rice',16);
 assert.equal(Farm.sowByDisciple(g,row(g)[1],'rice'),false);
 assert.equal(Kitchen.kitchenPlan(g,'grainGoal',17).ok,false);
 assert.ok(Kitchen.kitchenPlan(g,'grainGoal',32).ok);
 assert.ok(Farm.sowByDisciple(g,row(g)[1],'rice'));
 assert.equal(g.inv.rice,14);
 assert.ok(Kitchen.kitchenPlan(g,'reserve',16).ok);
 assert.equal(Kitchen.serveHomeMeal(g,d),false);
 assert.ok(Kitchen.kitchenPlan(g,'pantry','wild').ok);
 d.needs.hunger=13;
 assert.equal(Kitchen.serveHomeMeal(g,d),false);
 d.needs.hunger=12;
 assert.equal(Kitchen.serveHomeMeal(g,d),true);
 assert.equal(d.needs.hunger,12+ITEMS.wild_leek.hunger);
 assert.equal(g.inv.wild_leek,2);
 d.needs.hunger=8;
 assert.equal(Kitchen.serveHomeMeal(g,d),true);
 assert.equal(g.inv.wild_leek,1);
 d.needs.hunger=7;
 assert.equal(Kitchen.serveHomeMeal(g,d),false);
 assert.ok(Kitchen.kitchenPlan(g,'pantry','harvest').ok);
 assert.equal(Kitchen.serveHomeMeal(g,d),true);
 assert.equal(d.needs.hunger,7+ITEMS.cyberwheat.hunger);
 assert.equal(g.inv.wild_leek,1);
 assert.equal(g.inv.ancient_immortal_fruit,4);
 assert.equal(g.inv.rice,14);
 g.seasonIdx=3;
 assert.equal(Farm.householdCrop(g),'rice');
 assert.equal(Farm.discipleSeed(g,row(g)[2],'rice'),null);
 assert.ok(Kitchen.kitchenPlan(g,'seeding','manual').ok);
 assert.equal(Farm.householdCrop(g),null);
 assert.ok(Kitchen.kitchenPlan(g,'seeding','winter').ok);
 assert.equal(Farm.householdCrop(g),'cyberwheat');
 assert.ok(Farm.sowByDisciple(g,row(g)[2],Farm.householdCrop(g)));
 assert.equal(g.inv.seed_cyberwheat,1);
 assert.equal(Kitchen.kitchenPlan(g,'pantry','harvest',null,0).reason,'stale');
 const ext=copy(Save.serializeExtensions(g));
 Save.hydrateExtensions(g,{kitchen:ext.kitchen});
 assert.deepEqual([g.kitchen.pantry,g.kitchen.seeding,g.kitchen.grainGoal],['harvest','winter',32]);
 const chan=Registry.getSyncChannel('kitchen'), peer=fieldGame(0);
 peer.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'owner'};
 chan.hydrateGuest(peer,copy(chan.serializeHost(g)));
 const panel=Kitchen.kitchenView(peer);
 assert.equal(panel.field.crop,'cyberwheat');
 assert.ok(panel.field.beds.length>=4);
 assert.equal('pocket' in panel,false);
 assert.equal(Kitchen.kitchenPlan(peer,'pantry','wild').ok,false);
 assert.equal(Farm.sowByDisciple(peer,row(peer)[0],'rice'),false);
 Save.hydrateExtensions(g,{});
 assert.deepEqual([g.kitchen.pantry,g.kitchen.seeding,g.kitchen.grainGoal],['staples','bags',16]);
}
console.log('[PASS] Replant controls, protected reserves, emergency menu, crop rotation, save recovery and host-only decisions');
{
 const h=fieldGame(0), g=fieldGame(0);
 const t=row(h)[0], u=row(g)[0];
 const actor={playerId:'visitor',x:xy(t.x),y:xy(t.y),hp:80,layer:'surface'};
 let request,ack;
 h.multiplayer={connected:true,isHost:true,playerId:'owner',hostId:'owner',remotePlayers:[actor],
   sendAuthorityAction(kind,payload){ if(kind==='coop_rpc_ack') ack=copy({playerId:'owner',payload}); }};
 g.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'owner',
   sendAuthorityAction(kind,payload){ if(kind==='coop_rpc_req') request=copy({playerId:'visitor',payload}); }};
 const prepare=(cmd,p={})=>{
   for(const peer of [g,h]) peer._netAuthority.rateBuckets.clear();
   request=ack=null;
   const res=act(g,u,'farming:'+cmd,{cycleId:u.cycleId||1,...p});
   return res;
 };
 const wallet=who=>copy({p:who.coreOverhaul.pocket,s:who.coreOverhaul.stored,i:who.inv,l:who.farmEconomy.ledger,c:who.player.cult});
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
 const sow=()=>prepare('sow',{seed:'seed_rice'});
 t.tilled=u.tilled=false;
 assert.ok(prepare('tend',{tool:'tool_hoe',mode:'till'}).pending);
 settle();
 assert.equal(t.tilled,true);
 assert.equal(u.tilled,false);
 Object.assign(u,copy(t));
 materials(g,'fert_speed',3,2);
 const spread=()=>prepare('fertilize',{fertId:'fert_speed'});
 assert.ok(spread().pending);
 request.payload.args.fertId='fert_retain';
 assert.equal(settle(false).reason,'escrow_mismatch');
 assert.equal(g.inv.fert_speed,3);
 assert.ok(spread().pending);
 request.payload.args.plotKey='11,10';
 assert.equal(settle(false).reason,'invalid_plot');
 assert.equal(g.inv.fert_speed,3);
 assert.ok(spread().pending);
 settle();
 assert.equal(t.fertType,'speed');
 assert.equal(h.inv.fert_speed,undefined);
 assert.equal(g.inv.fert_speed,2);
 assert.equal(g.coreOverhaul.pocket.fert_speed,1);
 assert.ok(spread().pending);
 assert.equal(settle(false).reason,'cannot_fertilize');
 assert.equal(g.inv.fert_speed,2);
 assert.equal(Farm.sowByHand(g,u,'seed_rice').reason,'host_only');
 assert.equal(Farm.tendSoil(g,u,'water',[[0,0]]).reason,'host_only');
 assert.ok(sow().pending);
 assert.deepEqual([g.inv.seed_rice,g.coreOverhaul.pocket.seed_rice],[11,1]);
 assert.equal(Net.cancelGuestRequests(g,'owner'),1);
 assert.deepEqual([g.inv.seed_rice,g.coreOverhaul.pocket.seed_rice],[12,2]);
 assert.ok(sow().pending);
 request.payload.args.seed='seed_lingzhi';
 assert.equal(settle(false).reason,'escrow_mismatch');
 assert.ok(sow().pending);
 request.payload.args.tx++;
 assert.equal(settle(false).reason,'invalid_plot');
 assert.ok(sow().pending);
 actor.x+=500;
 assert.equal(settle(false).reason,'out_of_range');
 assert.equal(h.inv.seed_rice,12);
 assert.deepEqual([g.inv.seed_rice,g.coreOverhaul.pocket.seed_rice],[12,2]);
 actor.x=xy(t.x);
 assert.ok(sow().pending);
 settle();
 assert.deepEqual([g.inv.seed_rice,g.coreOverhaul.pocket.seed_rice],[11,1]);
 assert.equal(t.crop.id,'rice');
 assert.equal(g.stats.cropsPlanted,1);
 assert.equal(h.stats.cropsPlanted||0,0);
 assert.ok(sow().pending);
 assert.equal(settle(false).reason,'invalid_plot');
 assert.deepEqual([g.inv.seed_rice,g.coreOverhaul.pocket.seed_rice],[11,1]);
 Object.assign(u,copy(t));
 assert.ok(prepare('tend',{mode:'water'}).pending);
 settle();
 assert.equal(t.moisture,.78);
 t.crop.growth=t.crop.maxGrowth;
 t.spiritInfused=true;
 g.player.qi=2;
 Object.assign(u,copy(t));
 assert.ok(prepare('harvest').pending);
 const res=settle();
 assert.equal(res.quantity,2);
 assert.equal(g.player.cult,14);
 assert.equal(g.player.qi,12);
 assert.equal(h.player.cult,0);
 assert.equal(h.stats.cropsHarvested||0,0);
 assert.equal(g.stats.cropsHarvested,1);
 assert.equal(Kitchen.kitchenView(h).harvest.plots,0);
 assert.equal(g.inv.rice,10);
 assert.equal(g.coreOverhaul.pocket.rice,2);
 assert.equal(h.inv.rice,8);
 assert.ok(prepare('harvest').pending);
 assert.equal(settle(false).reason,'stale_cycle');
 assert.equal(g.player.cult,14);
 assert.ok(sow().pending);
 assert.equal(settle(false).reason,'stale_cycle');
 assert.equal(g.inv.seed_rice,11);
 Object.assign(u,copy(t));
 g.coreOverhaul.pocket.seed_rice=0;
 Core.reconcilePocketAndStorage(g);
 assert.equal(sow().ok,false);
 assert.equal(request,null);
 assert.equal(h.inv.seed_rice,12);
 assert.equal(g.inv.seed_rice,11);
}
console.log('[PASS] Guest tills, pays and waters with escrow, rejected stale requests and once-only player reward');
{
 const old=globalThis.document, handlers={};
 globalThis.document={createElement:()=>({
   setAttribute(){},contains(){return false;},querySelector(){return {};},
   addEventListener(k,f) { handlers[k]=f; },
 })};
 try {
   const g=fieldGame(), ui={game:g,_pxIconHtml:id=>'<i>'+id+'</i>'};
   let el;
   renderKitchen(ui,{appendChild(node){el=node;}});
   const click=dataset=>handlers.click({target:{closest:()=>({dataset})}});
   click({pane:'fields'});
   assert.match(el.innerHTML,/掌门练习/);
   assert.match(el.innerHTML,/冬麦轮作/);
   assert.equal(el.innerHTML.match(/data-store=/g).length,6);
   handlers.change({target:{dataset:{control:'seeding'},value:'winter'}});
   handlers.change({target:{dataset:{control:'grainGoal'},value:'32'}});
   handlers.change({target:{dataset:{control:'pantry'},value:'wild'}});
   assert.equal(g.kitchen.grainGoal,32);
   assert.equal(g.kitchen.seeding,'winter');
   assert.equal(g.kitchen.pantry,'wild');
   click({store:'seed_rice',count:'2'});
   assert.equal(Core.storedUnits(g,'seed_rice'),12);
   assert.equal(g.inv.seed_rice,12);
   g.player.x+=40*TILE_SIZE;
   click({store:'ration',count:'1'});
   assert.equal(Core.storedUnits(g,'ration'),3);
   const t=row(g)[0];
   stand(g,t);
   g.disciples[0].name='<田青>';
   assert.ok(act(g,t,'farming:sow',{seed:'seed_rice'}).ok);
   t.crop.growth=t.crop.maxGrowth;
   assert.ok(Entities.harvestCropTile(g,t,g.disciples[0].id));
   click({pane:'harvest'});
   assert.match(el.innerHTML,/门人累计入仓 1 畦 · 2 份/);
   assert.match(el.innerHTML,/&lt;田青&gt;/);
   assert.doesNotMatch(el.innerHTML,/<田青>/);
   assert.match(el.innerHTML,/meter min=/);
   click({pane:'harvest'});
   assert.match(el.innerHTML,/收成簿/);
   click({pane:'fields'});
   assert.match(el.innerHTML,/data-dish=/);
 } finally {
   if(old===undefined) delete globalThis.document;
   else globalThis.document=old;
 }
}
console.log('[PASS] Household field report, policy buttons and local stock transfer');
{
 const g=fieldGame();
 place(g,'alchemy_stove');
 assert.ok(Kitchen.kitchenPlan(g,'reserve',8).ok);
 const order=Bills.addWorkBill(g,'cook_meal',{mode:'count',target:1});
 assert.ok(order.ok);
 assert.equal(Bills.getWorkBillStatus(g,order.bill).state,'no_input');
 Bills.updateSandboxFusion(g,5);
 assert.equal(g.inv.rice,8);
 assert.equal(g.inv.spirit_meal,3);
 assert.equal(order.bill.remaining,1);
 assert.ok(Kitchen.kitchenPlan(g,'reserve',4).ok);
 Bills.updateSandboxFusion(g,5);
 assert.equal(g.inv.rice,6);
 assert.equal(g.inv.spirit_meal,5);
 assert.equal(order.bill.remaining,0);
}
console.log('[PASS] Private crafting orders respect the kitchen grain floor and resume without double charging');

{
 const g=fieldGame();
 const vat=place(g,'ferment_barrel');
 const dryer=place(g,'drying_rack',14,-2);
 materials(g,'lingzhi',6);
 assert.ok(Kitchen.kitchenPlan(g,'reserve',8).ok);
 Factory.updateFactory(g,.5);
 assert.equal(g.inv.rice,8);
 assert.equal(vat.building.opStatus,'idle');
 assert.equal(dryer.building.opStatus,'idle');
 assert.ok(Kitchen.kitchenPlan(g,'reserve',4).ok);
 Factory.updateFactory(g,.5);
 assert.equal(g.inv.rice,6);
 assert.equal(vat.building.inputItem,'rice');
 assert.equal(dryer.building.opStatus,'idle');
 place(g,'storage_chest',14,-3);
 Factory.updateFactory(g,.5);
 assert.equal(g.inv.lingzhi,5);
 assert.equal(dryer.building.inputItem,'lingzhi');
 assert.equal(g.inv.rice,6);
}
{
 const g=fieldGame();
 const beast=STORY_EVENTS.find(e=>e.id==='beast_migration').choices[0];
 const tribute=STORY_EVENTS.find(e=>e.id==='undead_extortion').choices[2];
 g.settlements=[{id:'baigu',faction:'enemy',relation:-50}];
 g.isHost=false;
 beast.run(g);
 tribute.run(g);
 assert.equal(g.beasts.length,0);
 assert.equal(g.inv.rice,8);
 g.isHost=true;
 g.inv.credits=69;
 tribute.run(g);
 assert.equal(g.inv.credits,69);
 assert.equal(g.settlements[0].relation,-50);
 assert.equal(g.inv.rice,8);
 g.inv.credits=180;
 materials(g,'rice',9,4);
 stand(g,place(g,null,14,-2));
 assert.equal(beast.unavailable(g),'');
 beast.run(g);
 assert.equal(g.beasts.length,1);
 assert.equal(g.inv.rice,5);
 assert.equal(Core.storedUnits(g,'rice'),5);
 assert.ok(beast.unavailable(g));
 beast.run(g);
 tribute.run(g);
 assert.equal(g.beasts.length,1);
 assert.equal(g.inv.credits,180);
 assert.equal(g.inv.rice,5);
 stand(g,row(g)[0]);
 assert.equal(tribute.unavailable(g),'');
 tribute.run(g);
 assert.equal(g.inv.credits,110);
 assert.equal(g.inv.rice,2);
 assert.equal(g.settlements[0].relation,-22);
 assert.ok(Ledger.validateEconomyState(Ledger.serializeEconomyState(g)).ok);
}
console.log('[PASS] Brewers protect reserves, drying racks need a store, migrations and tribute require full payment');

 {
 const g=fieldGame(), d=g.disciples[0],t=row(g)[0];
 const delivery=()=>Kitchen.kitchenView(g).harvest;
 assert.equal(delivery().plots,0);
 stand(g,t);
 assert.ok(act(g,t,'farming:sow',{seed:'seed_rice'}).ok);
 t.crop.growth=t.crop.maxGrowth;
 const old=g.inv.rice;
 const failId='drone:12';
 assert.equal(Farm.harvestOnce(g,t.x+','+t.y,t.cycleId||1,failId,{room:0}).reason,'warehouse_full');
 assert.equal(delivery().plots,0);
 assert.ok(Entities.harvestCropTile(g,t,d.id));
 assert.equal(Entities.harvestCropTile(g,t,d.id),false);
 assert.equal(delivery().plots,1);
 assert.equal(delivery().units,g.inv.rice-old);
 assert.equal(delivery().last.name,d.name);
 assert.deepEqual(delivery().days,[{day:1,plots:1,items:[['rice',2]]}]);
 assert.equal(g.stats.cropsHarvested||0,0);
 assert.equal(g.player.cult,0);
 const saved=delivery();
 Save.hydrateExtensions(g,copy(Save.serializeExtensions(g)));
 assert.deepEqual(delivery(),saved);
 const ch=Registry.getSyncChannel('kitchen'),guest=fieldGame();
 guest.isHost=false;
 ch.hydrateGuest(guest,copy(ch.serializeHost(g)));
 assert.deepEqual(Kitchen.kitchenView(guest).harvest,saved);
 guest.isHost=true;
 ch.onHostMigrate(guest,true);
 assert.deepEqual(Kitchen.kitchenView(guest).harvest,saved);
 assert.equal(guest.inv.rice,old);
 g.day=8;
 assert.equal(delivery().days.length,0);
 assert.equal(delivery().plots,1);
 assert.equal(delivery().units,2);
 assert.ok(act(g,t,'farming:sow',{seed:'seed_rice'}).ok);
 t.crop.growth=t.crop.maxGrowth;
 assert.ok(Entities.harvestCropTile(g,t,failId));
 assert.equal(delivery().plots,1);
 assert.equal(g.player.cult,0);
}
console.log('[PASS] Real warehouse deliveries, personal credit, failed and duplicate harvests, seven-day records and host migration');
{
 const g=fieldGame(1),d=g.disciples[0];
 const view=()=>discipleMotion(g,d,g.elapsed,true);
 d.hunger=10;
 d.needs={hunger:10,rest:85,comfort:82,recreation:70};
 d.stateText='搬运归仓';
 const count=()=>Object.values(g.inv).reduce((a,b)=>a+b,0);
 const before=count();
 g.isHost=false;
 Entities.updateDisciples(g,.1);
 assert.equal(count(),before);
 assert.equal(d.mealBreak,undefined);
 g.isHost=true;
 step(g,.1,.1);
 assert.equal(count(),before-1);
 assert.equal(d.stateText,undefined);
 assert.equal(d.state,'捧碗用饭');
 assert.equal(view().id,'meal');
 const paid=count();
 d.moveTarget={x:d.x+88,y:d.y};
 step(g,.1,.1);
 assert.equal(view().id,'','a movement order takes priority over lunch');
 d.moveTarget=null;
 step(g,.3,.1);
 assert.equal(count(),paid);
 assert.equal(g.kitchen.log.filter(r=>r.action==='serve').length,1);
 step(g,1.4,.1);
 assert.equal(d.mealBreak,undefined);
 assert.notEqual(view().id,'meal');
 g.day=3;
 d.colonyWorkPriorities.grow=1;d.workPriorities.farm=1;
 const t=row(g)[0];
 Object.assign(d,{x:xy(t.x)-22,y:xy(t.y),workTimer:0,_aiThinkTimer:1,_aiTask:{kind:'farm',tx:t.x,ty:t.y}});
 t.crop=null;t.tilled=true;
 World.syncCropIndexForTile(world(g),t);
 const seeds=g.inv.seed_rice;
 step(g,.1,.1);
 assert.equal(g.inv.seed_rice,seeds-1,JSON.stringify([d.state,d.workPriorities,d._aiTask,!!t.resource,t.x,t.y]));
 assert.equal(view().id,'plant');
 assert.equal(view().dir,'east');
 t.crop.growth=t.crop.maxGrowth;
 d.workTimer=0;d._aiTask={kind:'farm',tx:t.x,ty:t.y};d._aiThinkTimer=1;
 step(g,.1,.1);
 assert.equal(view().id,'reap');
 assert.equal(g.player.cult,0);
}
console.log('[PASS] Authoritative meal break, commands interrupting lunch, once-only charging and real planting/harvest gestures');
{
 const g=fieldGame(1),d=g.disciples[0],old=Math.random;
 const bonus=15+3*d.level,before=g.inv.science;
 Object.assign(d,{mood:100,inspirationCd:0,workTimer:100,_aiThinkTimer:2,_aiTask:{kind:'idle'}});
 const xp=d.xp||0;
 try {
   // 固定在门人顿悟区间，避开较低概率的另一条灵感状态。
   Math.random=()=>.002;
   Entities.updateDisciples(g,.1);
   assert.equal(g.inv.science,before+bonus);
   assert.equal(g.player.cult,0);
   assert.ok((d.xp||0)>xp);
   Entities.updateDisciples(g,.1);
   assert.equal(g.inv.science,before+bonus,'cooldown');
   assert.equal(g.player.cult,0);
 } finally {Math.random=old;}
}
console.log('[PASS] Disciple insight benefits its owner and shared research without granting the master cultivation');
function prepareGarrison(enabled) {
 const g=fieldGame();
 g.hasTech=id=>id==='agriculture';
 g.unlockedTechs=['agriculture'];
 g.disciples[0].colonyWorkPriorities.grow=1;
 if(enabled) {
   const price={wood:12,coal:1,rice:2};
   for (const [id,n] of Object.entries(price)) assert.ok(Ledger.consumeLedgerStock(g,id,n).ok);
   place(g,'scarecrow_ward',1,2);
 }
 if (enabled) {
   Kitchen.kitchenPlan(g,'seeding','winter');
   Kitchen.kitchenPlan(g,'pantry','harvest');
   Kitchen.kitchenPlan(g,'grainGoal',32);
 }
 return g;
}
function annual(g) {
 let minH=100,maxGrain=0,winter=false;
 const audit=[{id:'seed_rice',start:2,received:0},{id:'seed_cyberwheat',start:1,received:0}];
 for(let i=0;i<66;i++) {
  step(g,48,.2,audit);
  minH=Math.min(minH,...g.disciples.map(d=>d.hunger));
  maxGrain=Math.max(maxGrain,g.inv.rice||0);
  winter||=g.inv.cyberwheat>0;
 }
 return {day:g.day,minH,maxGrain,winter,picked:audit.map(a=>a.received),stock:g.inv.rice||0,remaining:Kitchen.kitchenView(g).field.days,crops:row(g).map(t=>t.cycleId||1),cult:g.player.cult};
}

{
 // 12761, 33 days, 3 settlers. No attack simulation. Leave harvesting, mining, transport and the crop clock running.
 const old=Math.random;
 const random=seed=>()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 try {
   Math.random=random(12761);
   const baseline=annual(prepareGarrison(false));
   assert.equal(baseline.day,34);
   assert.equal(baseline.stock,0);
   assert.equal(baseline.minH,0);
   Math.random=random(12761);
   const town=prepareGarrison(true),result=annual(town);
   assert.equal(result.day,34);
   assert.ok(result.minH>=25,JSON.stringify(result));
   assert.ok(result.stock>=8 && result.stock<60);
   assert.ok(result.winter);
   assert.ok(result.crops.every(c=>c>5));
   assert.equal(result.cult,0);
   assert.equal(town.stats.cropsPlanted||0,0);
   assert.equal(town.stats.cropsHarvested||0,0);
   const entered=Kitchen.kitchenView(town).harvest;
   assert.equal(entered.plots,result.crops.reduce((n,id)=>n+id-1,0));
   assert.ok(entered.units>=entered.plots && entered.days.length>0 && entered.days.length<=7);
   assert.equal(town.coreOverhaul.pocket.seed_rice,2+result.picked[0]);
   assert.equal(town.coreOverhaul.pocket.seed_cyberwheat,1+result.picked[1]);
   assert.ok(Ledger.validateEconomyState(Ledger.serializeEconomyState(town)).ok);
   console.log('[PASS] 33 days of farming alongside mining and transport, minimum sampled hunger '+result.minH.toFixed(1)+', remaining grain '+result.stock);
 } finally {Math.random=old;}
}
