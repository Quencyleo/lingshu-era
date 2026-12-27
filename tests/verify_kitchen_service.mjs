import assert from 'node:assert/strict';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import * as Kitchen from '../js/kitchen.js';
import * as Core from '../js/coreOverhaul.js';
import * as Sim from '../js/colonySim.js';
import * as Farm from '../js/farmEconomy.js';
import * as Farming from '../js/farming.js';
import * as Ranch from '../js/ranching.js';
import * as Night from '../js/nightWatch.js';
import * as Save from '../js/saveMigrator.js';
import * as Registry from '../js/coreRegistry.js';
import * as Net from '../js/netAuthority.js';
import { ITEMS, TILE_SIZE } from '../js/config.js';
import { KITCHEN_MENU } from '../js/kitchenCatalog.js';
import { renderKitchen } from '../js/kitchenPanel.js';

const copy = data => JSON.parse(JSON.stringify(data));
const at = cell => (cell+.5)*TILE_SIZE;
const order = (g,id,n=1) => Kitchen.kitchenPlan(g,'order',n,id);
const channel = Registry.getSyncChannel('kitchen');
const total = (g,id) => g.farmEconomy.ledger.filter(l=>l.itemId===id).reduce((n,r)=>n+r.quantity,0);
const porridge = 'mess_porridge';
function arena() {
  const surface=World.createSurfaceWorld(12761,{wildernessStart:true});
  const x=at(surface.spawnX), y=at(surface.spawnY);
  const disciples=['南烛','竹音','长风'].map((name,i)=>{
    const d=Sim.ensureDiscipleProfile(Entities.createDisciple(x,y+32*i,'worker',name));
    d.traits=['kind','tough'];
    d.trait={};
    d.schedule.fill('anything');
    d.skills.cooking=i?4:8;
    d.needs={rest:80,hunger:82,recreation:82,comfort:70};
    for (const k in d.colonyWorkPriorities) d.colonyWorkPriorities[k]=0;
    d.colonyWorkPriorities.cook=i?0:1;
    d.workPriorities={guard:0,doctor:0,farm:0,build:0,mine:0,chop:0,craft:0,haul:0};
    return d;
  });
  const g={
    day:2,year:1,seasonIdx:0,era:1,timeOfDay:11,running:true,elapsed:0,simElapsed:0,activeLayer:'surface',
    worlds:{surface},enemies:{surface:[]},disciples,beasts:[],merchants:[],lootDrops:[],inv:{},ITEMS,
    projectiles:[],effects:[],telegraphs:[],squadOrder:'follow',activePolicies:[],starterCrates:[],
    stats:{kills:0},ownedEquip:['wood_sword'],weather:{},power:{},unlockedTechs:[],
    player:{x,y,realm:0,cult:0,qi:500,maxQi:500,hp:1000,maxHp:1000,hunger:100,sanity:100,weapon:'wood_sword'},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(){return false;},hasPolicy(){return false;},isUnlocked(){return true;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},addLog(){},
    addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
  Core.ensureCoreOverhaulState(g);
  return g;
}
function place(g,id='campfire',dx=1) {
  const w=g.worlds.surface, t=World.getTile(w,w.spawnX+dx,w.spawnY,true);
  t.building=id ? {id,hp:100,maxHp:100,blueprint:false} : null;
  World.syncBuildingIndexForTile(w,t);
  return t;
}
function tick(g,seconds,fps=20) {
  const dt=1/fps;
  for (let i=0;i<Math.round(seconds*fps);i++) {
    g.elapsed+=dt;
    g.simElapsed+=dt;
    Entities.updateDisciples(g,dt);
  }
}
function reload(g) {
  const fresh=arena(), ext=copy(Save.serializeExtensions(g));
  assert.ok(Save.validateExtSection(ext).ok);
  fresh.inv=copy(g.inv);
  fresh.disciples=copy(g.disciples);
  fresh.day=g.day;
  fresh.coreOverhaul=copy(g.coreOverhaul);
  fresh.farmEconomy=copy(Farm.serializeEconomyState(g));
  Save.hydrateExtensions(fresh,ext);
  return fresh;
}
function stock(g,id,n=1) {
  for(const [k,q] of Object.entries(KITCHEN_MENU[id].cost)) g.inv[k]=(g.inv[k]||0)+q*n;
}
{
  const g=arena();
  Save.hydrateExtensions(g,undefined);
  assert.equal(Kitchen.kitchenView(g).diet,'regular');
  assert.equal(Kitchen.kitchenView(g).march,'none');
  assert.ok(order(g,porridge).ok);
  const chef=g.disciples[0];
  stock(g,porridge);
  const hearth=place(g,'campfire',4);
  const x=chef.x;
  tick(g,.5);
  assert.ok(chef.x>x,chef.state);
  assert.equal(g.kitchen.orders[0].progress,0);
  tick(g,3);
  assert.ok(g.kitchen.orders[0].progress>0);
  assert.equal(g.inv.spirit_egg,1);
  const prev=g.kitchen.orders[0].progress;
  chef.drafted=true;
  tick(g,1);
  assert.equal(g.kitchen.orders[0].progress,prev);
  chef.drafted=false;
  chef.schedule.fill('sleep');
  tick(g,1);
  assert.equal(g.kitchen.orders[0].progress,prev);
  chef.schedule.fill('anything');
  place(g,null,4);
  tick(g,3);
  assert.ok(!g.inv[porridge]);
  assert.equal(hearth.building,null);
  const loaded=reload(g);
  place(loaded,'campfire',4);
  tick(loaded,9);
  assert.equal(loaded.inv[porridge],2);
  assert.equal(loaded.inv.rice,0);
  assert.equal(loaded.inv.spirit_egg,0);
  assert.equal(loaded.kitchen.orders.length,0);
  assert.equal(total(loaded,porridge),2);
  assert.equal(total(loaded,'rice'),0);
  assert.equal(loaded.kitchen.log[0].name,chef.name);
  assert.equal(loaded.farmEconomy.ledger.find(l=>l.itemId===porridge).source,'crafted');
  assert.equal(Core.applyMealCultBuff(loaded,porridge),null);
}
for (const [id,m] of Object.entries(KITCHEN_MENU)) {
  const g=arena();
  stock(g,id);
  g.inv.rice=(g.inv.rice||0)+2;
  g.coreOverhaul.pocket.rice=2;
  place(g);
  assert.ok(order(g,id).ok);
  if (m.stove) {
    tick(g,1);
    assert.equal(g.kitchen.orders[0].progress,0);
    place(g,'alchemy_stove');
  }
  tick(g,m.sec+1);
  assert.equal(g.inv[id],m.portions,id);
  assert.equal(total(g,id),m.portions);
  assert.equal(g.inv.rice,2);
  assert.equal(g.coreOverhaul.pocket.rice,2);
  assert.ok(Farm.validateEconomyState(Farm.serializeEconomyState(g)).ok);
}

// 菜谱串单和中途取料不能扣走背包，也不能拿下一份订单的材料算前一锅。
{
  const g=arena();
  place(g);
  stock(g,porridge,2);
  stock(g,'mess_dairy');
  g.coreOverhaul.pocket.rice=3;
  assert.ok(order(g,porridge).ok);
  assert.ok(order(g,'mess_dairy').ok);
  tick(g,11);
  assert.ok(!g.inv[porridge]);
  assert.equal(g.inv.mess_dairy,2);
  assert.equal(g.inv.rice,4);
  assert.equal(g.inv.spirit_egg,2);
  assert.equal(g.coreOverhaul.pocket.rice,3);
  g.coreOverhaul.pocket.rice=2;
  tick(g,4);
  assert.ok(g.kitchen.orders[0].progress>0);
  g.coreOverhaul.pocket.rice=3;
  tick(g,6);
  assert.ok(!g.inv[porridge]);
  assert.equal(g.inv.rice,4);
  assert.equal(g.inv.spirit_egg,2);
  g.coreOverhaul.pocket.rice=2;
  tick(g,7);
  assert.equal(g.inv[porridge],2);
  assert.equal(g.inv.rice,2);
  assert.equal(g.inv.spirit_egg,1);
  assert.equal(Core.storedUnits(g,'rice'),0);
}
{
  const g=arena();
  place(g);
  stock(g,porridge,4);
  assert.ok(Kitchen.kitchenPlan(g,'reserve',4).ok);
  const rev=g.kitchen.rev;
  assert.ok(order(g,porridge,4).ok);
  assert.equal(Kitchen.kitchenPlan(g,'diet','nursing',null,rev).reason,'stale');
  tick(g,22);
  assert.equal(g.inv[porridge],4);
  assert.equal(g.inv.rice,4);
  const [a,b]=g.disciples;
  a.needs.hunger=20;
  b.needs.hunger=20;
  tick(g,8);
  assert.equal(g.inv[porridge],2);
  assert.equal(g.inv.rice,4);
  assert.equal(total(g,porridge),2);
  assert.equal(g.kitchen.log[0].action,'serve');
  assert.ok(Kitchen.kitchenPlan(g,'reserve',0).ok);
  tick(g,9);
  assert.equal(g.inv[porridge],4);
  assert.equal(g.inv.rice,2);
  assert.equal(g.inv.spirit_egg,1);
  assert.ok(order(g,porridge,0).ok);
  assert.equal(g.kitchen.orders.length,0);
}
{
  const g=arena();
  place(g,'campfire',10);
  stock(g,porridge);
  order(g,porridge);
  tick(g,9);
  assert.ok(!g.inv[porridge]);
  assert.equal(g.kitchen.orders[0].progress,0);
  place(g,'storage_chest',7);
  tick(g,14);
  assert.equal(g.inv[porridge],2);
}
{
  const g=arena();
  place(g);
  stock(g,porridge);
  g.inv[porridge]=Number.MAX_SAFE_INTEGER;
  Farm.ensureEconomyState(g);
  const before=copy(g.inv);
  order(g,porridge);
  tick(g,10);
  assert.deepEqual(g.inv,before);
  assert.equal(total(g,'rice'),2);
  assert.equal(total(g,'spirit_egg'),1);
  assert.equal(g.kitchen.orders.length,1);
}
{
  const g=arena(), d=g.disciples[0];
  g.inv={rice:8,spirit_meal:3,mess_broth:1,mess_watch:2,mess_medicine:2};
  g.coreOverhaul.pocket={rice:4,spirit_meal:2};
  Kitchen.kitchenPlan(g,'reserve',4);
  Kitchen.kitchenPlan(g,'diet','frugal');
  d.needs.hunger=15;
  tick(g,.2);
  assert.equal(g.inv.rice,8);
  assert.equal(g.inv.spirit_meal,3);
  assert.equal(g.inv.mess_broth,1);
  Kitchen.kitchenPlan(g,'diet','regular');
  tick(g,.2);
  assert.equal(g.inv.spirit_meal,2);
  assert.equal(g.coreOverhaul.pocket.spirit_meal,2);
  d.needs.hunger=48;
  d.hp=40;
  Kitchen.kitchenPlan(g,'diet','nursing');
  tick(g,.2);
  assert.equal(g.inv.mess_broth,0);
  assert.ok(d.hp>=72);
  assert.equal(g.inv.mess_watch,2);
  assert.equal(g.inv.mess_medicine,2);
  assert.equal(g.inv.rice,8);
  assert.equal(g.inv.spirit_meal,2);
  assert.equal(g.player.cult,0);
}

function depart(g,run='field_1') {
  g.activeLayer='siege';
  g.siegeBattleId=run;
  g.worlds.siege={returnUnits:new Map()};
  for (const d of g.disciples) {
    d._siegeDeployed=true;
    d.layer='siege';
    g.worlds.siege.returnUnits.set(d,{});
  }
}
function back(g) {
  g.activeLayer='surface';
  for (const d of g.disciples) {d.layer='surface';d._siegeDeployed=false;}
}
{
  const g=arena(), [a,b,c]=g.disciples;
  g.inv={mess_medicine:2,rice:12};
  g.coreOverhaul.pocket.mess_medicine=1;
  Farm.recordProduction(g,{itemId:'mess_medicine',quantity:1,source:'crafted',quality:'gold'});
  c.isSiegeEngine=true;
  Kitchen.kitchenPlan(g,'march','mess_medicine');
  depart(g);
  assert.equal(Kitchen.issueMarchMeals(g,[a,a,b,c]),2);
  assert.equal(Kitchen.issueMarchMeals(g,[a,a,b,c]),0);
  assert.equal(g.inv.mess_medicine,1);
  assert.equal(g.coreOverhaul.pocket.mess_medicine,1);
  assert.equal(g.kitchen.kits.length,2);
  assert.equal(Kitchen.serveAwayMeal(g,a),false);
  a.hp=40;
  assert.equal(Kitchen.serveAwayMeal(g,a),true);
  assert.equal(a.hp,78);
  a.hp=30;
  assert.equal(Kitchen.serveAwayMeal(g,a),false);
  b.hp=0;
  assert.equal(Kitchen.serveAwayMeal(g,b),false);
  assert.equal(Kitchen.clearMarchMeals(g),0);
  const restored=reload(g);
  back(restored);
  tick(restored,.2);
  assert.equal(restored.inv.mess_medicine,2);
  assert.equal(total(restored,'mess_medicine'),2);
  assert.equal(restored.kitchen.kits.length,0);
  assert.ok(restored.farmEconomy.ledger.some(l=>l.quality==='gold'&&l.itemId==='mess_medicine'));
  assert.equal(Kitchen.clearMarchMeals(restored),0);
  back(g);
  assert.equal(Kitchen.clearMarchMeals(g),1);
  assert.equal(Kitchen.clearMarchMeals(g),0);
  assert.equal(g.inv.mess_medicine,2);
  assert.equal(g.coreOverhaul.pocket.mess_medicine,1);
  assert.equal(g.inv.rice,12);
  depart(g);
  assert.equal(Kitchen.issueMarchMeals(g,g.disciples),0);
}
{
  const g=arena(), [a,b,c]=g.disciples;
  g.inv={mess_flatbread:2,meat:20};
  Kitchen.kitchenPlan(g,'march','mess_flatbread');
  depart(g);
  g.worlds.siege.returnUnits.delete(c);
  assert.equal(Kitchen.issueMarchMeals(g,[a,b,c]),2);
  a.hunger=32;
  assert.ok(Kitchen.serveAwayMeal(g,a));
  assert.equal(a.hunger,96);
  c.hunger=10;
  assert.equal(Kitchen.serveAwayMeal(g,c),false);
  assert.equal(g.inv.meat,20);
  back(g);
  g.inv.wood=10000;
  assert.equal(Kitchen.clearMarchMeals(g),0);
  assert.equal(g.kitchen.kits.length,1);
  const again=reload(g);
  tick(again,.5);
  assert.equal(again.inv.mess_flatbread,0);
  again.inv.wood=1;
  tick(again,1);
  assert.equal(again.inv.mess_flatbread,1);
  assert.equal(again.kitchen.kits.length,0);
  tick(again,1);
  assert.equal(again.inv.mess_flatbread,1);
}
{
  const g=arena();
  g.bloodMoonWarning=20;
  g.inv.mess_watch=2;
  g.coreOverhaul.pocket.mess_watch=1;
  assert.equal(Night.provision(g,'mess_watch').ok,false);
  assert.equal(g.inv.mess_watch,2);
  g.inv.mess_watch++;
  assert.ok(Night.provision(g,'mess_watch').ok);
  assert.equal(g.inv.mess_watch,1);
  assert.equal(g.coreOverhaul.pocket.mess_watch,1);
  assert.equal(total(g,'mess_watch'),1);
  assert.equal(Night.provision(g,'mess_watch').ok,false);
  g.disciples[0].hp=34;
  g.bloodMoonWave={active:true,day:g.day,wave:1};
  Night.serveWatch(g);
  Night.serveWatch(g);
  assert.equal(g.disciples[0].hp,66);
  assert.equal(Night.watchProtection(g,g.disciples[0],100),76);
  const q=arena();
  q.bloodMoonWarning=12;
  q.inv.mess_watch=4;
  const cmd=Registry.getNetCommand('watch:supply');
  assert.equal(cmd.prepareGuestEscrow(q,{dish:'mess_watch'}).ok,false);
  assert.equal(cmd.executeHost(q,{dish:'mess_watch',day:q.day},{isRemoteGuest:true}).ok,false);
  assert.equal(q.inv.mess_watch,4);
}

{
  const g=arena();
  Net.initNetAuthority(g);
  const id='carcass_large';
  const cmd=Registry.getNetCommand('ranching:butcher');
  const args={ carcassId:id,bypassTable:true };
  const lot={itemId:id,quantity:1,source:'legacy',quality:'normal',harvestedDay:0};
  const dispatch=lots=>cmd.executeHost(g,{...args,_escrowSummary:lots},{isRemoteGuest:true});
  g.inv={wood:50000,meat:7,carcass_large:2};
  g.coreOverhaul.pocket={carcass_large:2,meat:7};
  Farm.ensureEconomyState(g);
  const home=()=>copy([g.inv,g.coreOverhaul.pocket,g.farmEconomy]);
  const before=home();
  for (const invalid of [undefined,[],[{...lot,itemId:'carcass_small'}],[{...lot,quantity:2}],[lot,lot]]) {
    assert.match(dispatch(invalid).reason,/^(escrow_mismatch|missing_carcass_escrow)$/);
  }
  assert.equal(dispatch([lot]).reason,'no_butcher_table');
  place(g,'butcher_table');
  assert.equal(Ranch.butcherCarcass(g,id).reason,'storage_full');
  assert.deepEqual(home(),before);
  const ack=dispatch([lot]);
  assert.equal(ack.ok,true);
  assert.deepEqual(ack.grantedBatches.map(b=>[b.itemId,b.quantity,b.source]),
    [['meat',6,'crafted'],['beast_leather',4,'crafted'],['beast_bone',2,'crafted']]);
  assert.deepEqual(home(),before);
  assert.equal(g.ranch.stats.butchered,1);
}
{
  const g=arena(), id='carcass_small';
  place(g,'butcher_table');
  g.inv={[id]:1};
  g.coreOverhaul.pocket[id]=1;
  g.disciples[0].workPriorities.craft=1;
  Ranch.updateRanching(g,7);
  assert.equal(g.inv[id],1);
  assert.equal(g.inv.meat,undefined);
  g.isHost=false;
  assert.equal(Ranch.butcherCarcass(g,id).reason,'host_only');
  g.isHost=true;
  const state=Farm.ensureEconomyState(g);
  state.nextBatch=Number.MAX_SAFE_INTEGER-2;
  const before=copy([g.inv,g.coreOverhaul.pocket,state]);
  assert.equal(Ranch.butcherCarcass(g,id).reason,'invalid_batch');
  assert.deepEqual(copy([g.inv,g.coreOverhaul.pocket,g.farmEconomy]),before);
  state.nextBatch=1;
  assert.equal(Ranch.butcherCarcass(g,id).ok,true);
  assert.equal(g.inv[id],0);
  assert.equal(g.coreOverhaul.pocket[id] || 0,0);
  assert.equal(g.inv.meat,2);
  assert.equal(total(g,'meat'),2);
  assert.equal(g.inv.beast_leather,1);
  assert.equal(g.inv.duck_feather,1);
  assert.equal(Ranch.butcherCarcass(g,id).ok,false);
  assert.equal(g.inv.meat,2);
  g.inv.carcass_large=1;
  Ranch.updateRanching(g,7);
  assert.equal(g.inv.meat,8);
}

{
  const h=arena(), q=arena();
  h.multiplayer={connected:true,isHost:true,playerId:'owner'};
  q.multiplayer={connected:true,isHost:false,playerId:'guest'};
  q.isHost=false;
  q._isCoopIsolatedWorld=q._coopSaveIsolated=true;
  Net.initNetAuthority(h);
  Net.initNetAuthority(q);
  h.inv={mess_flatbread:2,rice:11};
  q.inv={mess_medicine:20,rice:1};
  h.coreOverhaul.pocket.rice=3;
  q.coreOverhaul.pocket.rice=1;
  Kitchen.kitchenPlan(h,'march','mess_flatbread');
  order(h,porridge);
  depart(h);
  assert.equal(Kitchen.issueMarchMeals(h,h.disciples),2);
  const before=copy([h.inv,h.kitchen,q.inv,q.coreOverhaul.pocket]);
  const args={ op:'order',id:porridge,value:8,rev:h.kitchen.rev };
  const cmd=Registry.getNetCommand('kitchen:plan');
  assert.equal(cmd.allowGuest,false);
  assert.equal(cmd.executeHost(h,args,{isRemoteGuest:true}).reason,'host_only');
  const req={playerId:'guest',payload:{cmdId:'kitchen:plan',reqId:'desk-1',args}};
  assert.equal(Net.handleIncomingRpcReq(h,req).reason,'host_only');
  const summary=copy(channel.serializeHost(h));
  assert.equal(summary.pending,2);
  assert.ok(!('kits' in summary));
  channel.hydrateGuest(q,{...summary,kits:copy(h.kitchen.kits)});
  const status=Kitchen.kitchenView(q);
  assert.equal(status.pending,2);
  assert.equal(status.stock.rice,8);
  assert.equal(status.orders[0].target,1);
  assert.equal(Kitchen.clearMarchMeals(q),0);
  assert.equal(q.kitchen?.kits?.length || 0,0);
  assert.deepEqual(copy([h.inv,h.kitchen,q.inv,q.coreOverhaul.pocket]),before);
  q.isHost=q.multiplayer.isHost=true;
  Net.onHostMigrated(q,{wasHost:false,isNowHost:true,prevHostId:'owner'});
  assert.equal(q._coopSaveIsolated,true);
  assert.equal(Kitchen.kitchenView(q).pending,0);
  assert.equal(Kitchen.clearMarchMeals(q),0);
  assert.equal(q.inv.mess_flatbread,undefined);
  place(q);
  stock(q,porridge);
  assert.ok(order(q,porridge).ok);
  tick(q,12);
  assert.equal(q.inv[porridge],2);
  assert.equal(q.inv.rice,1);
  assert.equal(q.coreOverhaul.pocket.rice,1);
  assert.equal(q.inv.mess_medicine,20);
}
{
  const g=arena(), t=place(g,null);
  Object.assign(t,{tilled:true,resource:null,rock:null,buildingPartOf:null,ruin:null,crop:null});
  const id=Object.keys(ITEMS).find(k=>ITEMS[k].crop==='rice');
  g.inv[id]=g.coreOverhaul.pocket[id]=1;
  assert.equal(Farming.sowByDisciple(g,t,'rice'),false);
  g.inv[id]++;
  assert.equal(Farming.sowByDisciple(g,t,'rice'),true);
  assert.equal(t.crop.id,'rice');
  assert.equal(g.inv[id],1);
  assert.equal(g.coreOverhaul.pocket[id],1);
}
{
  const g=arena();
  place(g);
  for(const [itemId,quantity,source] of [['rice',2,'farm'],['spirit_egg',1,'market']]) {
    assert.ok(Farm.recordProduction(g,{itemId,quantity,source}).ok);
  }
  order(g,porridge);
  tick(g,12);
  assert.equal(total(g,porridge),2);
  assert.equal(g.farmEconomy.ledger.find(b=>b.itemId===porridge).source,'market');
  for (const id of Object.keys(KITCHEN_MENU)) {
    assert.equal(Core.classifyItemPurpose(id).id,'sect_meal');
    assert.equal(Core.applyMealCultBuff(g,id),null);
  }
}

{
  const old=globalThis.document, handlers={};
  globalThis.document={createElement:()=>({
    setAttribute(){},contains(){return false;},querySelector(){return {};},
    addEventListener(k,f) { handlers[k]=f; },
  })};
  try {
    const g=arena();
    g.inv={rice:12,meat:2};
    g.disciples[0].name='<b>竹音</b>';
    place(g);
    const ui={game:g,_pxIconHtml:id=>'<i>'+id+'</i>'};
    let el;
    renderKitchen(ui,{appendChild(node){el=node;}});
    assert.match(el.innerHTML,/家鸡 · 养至成年/);
    assert.match(el.innerHTML,/&lt;b&gt;竹音&lt;\/b&gt;/);
    assert.ok(!el.innerHTML.includes(g.disciples[0].name));
    const click=dataset=>handlers.click({target:{closest:()=>({dataset})}});
    click({material:'rice'});
    assert.match(el.innerHTML,/季播种/);
    click({dish:'mess_medicine'});
    assert.match(el.innerHTML,/乳酪榨油机/);
    assert.match(el.innerHTML,/aria-label="火候"/);
    assert.equal(el.innerHTML.match(/data-material=/g).length,5);
    click({send:'march'});
    click({target:'4'});
    assert.equal(g.kitchen.march,'mess_medicine');
    assert.equal(g.kitchen.orders[0].target,4);
    handlers.change({target:{dataset:{control:'reserve'},value:'8'}});
    assert.equal(g.kitchen.reserve,8);
    assert.match(el.innerHTML,/仓 12 \/ 需 1 · 留 8/);
    click({target:'0'});
    assert.equal(g.kitchen.orders.length,0);
  } finally {
    if (old===undefined) delete globalThis.document;
    else globalThis.document=old;
  }
}
console.log('[PASS] Six staffed kitchen recipes, meal policies, crops, march kits, night watch, butchery, save recovery, guest escrow and migration');
