import {UIManager} from '../js/ui.js';
import assert from 'node:assert/strict';
import {scene,X,Y,foe} from './duelFixture.mjs';
import {LingShuGame} from '../js/game.js';
import * as Ent from '../js/entities.js';
import * as Core from '../js/coreOverhaul.js';
import * as Farm from '../js/farming.js';
import * as Eco from '../js/farmEconomy.js';
import * as Dish from '../js/artisanMachines.js';
import * as Net from '../js/netAuthority.js';
import * as Reg from '../js/coreRegistry.js';
import {ITEMS,PASTORAL_DISH_BUFFS} from '../js/config.js';

const wine='artisan_aged_wine', soup='dish_pumpkin_stew', feast='dish_lavish_feast', coffee='artisan_coffee';
const copy=x=>JSON.parse(JSON.stringify(x));
function game() {
  const g=scene('wood_sword',0);
  Object.setPrototypeOf(g,LingShuGame.prototype);
  Object.assign(g,{inv:{},activeHotbar:0,speed:1,settings:{},fishing:{active:false},
    backpackSlots:Array(30).fill(null),_heldPhysicalKeys:new Map()});
  g.backpackSlots[0]={type:'weapon',id:'wood_sword'};
  g.syncBackpack=LingShuGame.prototype.syncBackpack;
  Object.assign(g.ui,{renderHotbar(){},currentModal:null});
  Object.assign(g.player,{hp:40,maxHp:400,qi:2,maxQi:180,invuln:0,cult:0});
  Net.initNetAuthority(g);
  Core.ensureCoreOverhaulState(g);
  Farm.ensureFarmState(g);
  Eco.ensureEconomyState(g);
  return g;
}
function add(g,id,n,carry=0) {
  const source=['rice','ration'].includes(id)?'market':'crafted';
  assert(Eco.recordProduction({inv:g.inv,day:g.day,farmEconomy:g.farmEconomy},{itemId:id,quantity:n,source,quality:'silver'}).ok);
  g.coreOverhaul.pocket[id]=(g.coreOverhaul.pocket[id]||0)+carry;
  Core.reconcilePocketAndStorage(g);
}
function stock(g,id) {
  return [g.inv[id]||0,g.coreOverhaul.pocket[id]||0,g.coreOverhaul.stored[id]||0,
    g.farmEconomy.ledger.filter(b=>b.itemId===id).reduce((n,b)=>n+b.quantity,0)];
}
const near=g=>{g.player.x=12*32+16;g.player.y=Y;};
const issue=(g,id)=>Reg.dispatchNetCommand(g,'artisan:consume_dish',{itemId:id});
function bind(g,id,index=9){
  g.backpackSlots[index]={type:'item',id};
  g.syncBackpack();
}
function pair() {
  const h=game(), g=game();
  const actor={playerId:'guest',layer:'surface',targetX:X,targetY:Y,hp:40};
  const wire={};
  h.multiplayer={connected:true,isHost:true,playerId:'host',hostId:'host',remotePlayers:[actor],
    sendAuthorityAction(type,payload){if(type==='coop_rpc_ack')wire.ack=copy({playerId:'host',payload});}};
  g.multiplayer={connected:true,isHost:false,playerId:'guest',hostId:'host',
    sendAuthorityAction(type,payload){if(type==='coop_rpc_req')wire.request=copy({playerId:'guest',payload});}};
  return {g,h,actor,wire,request:()=>Net.handleIncomingRpcReq(h,wire.request),ack:()=>Net.handleIncomingRpcAck(g,wire.ack)};
}


{
  const g=game(), p=g.player;
  add(g,soup,4,0);
  assert(!Core.isPlayerNearStorage(g).ok);
  assert.equal(g.useConsumable(soup),false);
  assert.equal(Dish.consumePastoralDish(g,soup).reason,'in_storage');
  assert.equal(issue(g,soup).reason,'in_storage');
  assert.deepEqual(stock(g,soup),[4,0,4,4]);
  assert.equal(p.hp,40);
  add(g,soup,1,1);
  assert(Dish.dishReadout(g,soup).rescueReady);
  assert(g.useConsumable(soup));
  assert.deepEqual(stock(g,soup),[4,0,4,4]);
  assert.equal(p.hp,180);
  assert.equal(p.invuln,2);
  assert.equal(g.coreOverhaul.stats.mealsEatenForCult,1);
  p.hp=2;p.invuln=0;
  assert(!g.useConsumable(soup));
  add(g,feast,1,1);
  assert.equal(Dish.dishReadout(g,feast).rescueWait,45);
  assert(!issue(g,feast).rescued);
  assert.equal(p.hp,182);
  assert.equal(p.invuln,0);
  near(g);p.hp=1;
  g.farm.ticks+=90;
  assert(Dish.consumePastoralDish(g,soup).rescued);
  assert.deepEqual(stock(g,soup),[3,0,3,3]);
  assert.equal(p.hp,141);
}
{
  const g=game(), p=g.player;
  add(g,wine,3,2);
  assert(g.useConsumable(wine));
  assert.equal(issue(g,wine).reason,'wine_active');
  assert.equal(Dish.dishReadout(g,wine).remaining,90);
  Ent.damagePlayerFromBoss(g,{isBoss:true,x:X+40,y:Y,name:'试招'},9000);
  assert.equal(p.hp,100);
  assert.equal(p.invuln,2);
  p.pastoralBuffs=copy(p.pastoralBuffs);
  assert.equal(Dish.dishReadout(g,wine).remaining,120);
  assert.equal(issue(g,wine).reason,'wine_cooling');
  assert.deepEqual(stock(g,wine),[2,1,1,2]);
  g.farm.ticks+=240;
  assert(g.useConsumable(wine));
  assert.deepEqual(stock(g,wine),[1,0,1,1]);
}
console.log('[PASS] Personal supply, near storage, emergency cooldown and one lethal hit');

function fixed(value,fn) {
  const old=Math.random;
  try { Math.random=()=>value; return fn(); } finally { Math.random=old; }
}
function effects(ids) {
  const g=game();
  for(const id of ids) {
    add(g,id,1,1);
    assert(g.useConsumable(id));
    assert.deepEqual(stock(g,id),[0,0,0,0]);
    assert(Dish.dishEffectText(id));
  }
  // Compare equal cultivation and equipment to isolate the active effects.
  g.player.cult=0;
  const d=Ent.getPlayerStats(g);
  const en=foe(g,35);
  assert(fixed(.9,()=>Ent.playerAttack(g,en.x,en.y)));
  const damage=en.maxHp-en.hp;
  const delay=g.player.atkCd;
  g.player.qi=1;
  Ent.updatePlayer(g,.1);
  return {g,d,damage,delay,regen:g.player.qi-1};
}
{
  const base=effects([]), dinner=effects([feast]);
  assert.equal(dinner.d.dmg,Math.round(base.d.dmg*1.2));
  assert(dinner.damage>base.damage);
  assert.equal(dinner.d.qiRegen,base.d.qiRegen+3.5);
  assert(dinner.regen>base.regen);
  assert(Math.abs(dinner.d.critChance-base.d.critChance-.07)<1e-6);
  assert.equal(dinner.g.coreOverhaul.mealBuff.cultMult,1.25);
  assert.equal(dinner.g.coreOverhaul.mealBuff.maxSec,360);
  const pie=effects(['dish_fruit_pie']);
  assert.equal(pie.g.coreOverhaul.mealBuff.cultMult,1.22);
  assert.equal(pie.g.coreOverhaul.mealBuff.maxSec,240);
  const rush=effects([coffee]);
  assert(Math.abs(rush.delay*1.08-base.delay)<1e-6);
  assert(rush.d.speed>base.d.speed);
  for(const id of Object.keys(PASTORAL_DISH_BUFFS)) {
    const e=effects([id]), def=PASTORAL_DISH_BUFFS[id];
    assert.equal(e.d.dmg,Math.round(base.d.dmg*(def.combatDmgMult||1)),id);
    assert.equal(e.d.def,base.d.def+(def.defBonus||0),id);
    assert.equal(e.d.maxHp,base.d.maxHp+(def.maxHpBonus||0),id);
    assert.equal(e.d.qiRegen,base.d.qiRegen+(def.qiRegenBonus||0),id);
    e.g.farm.ticks+=def.durationSec*2;
    assert.deepEqual(Dish.getActivePastoralBuffModifiers(e.g),base.d.pastoralMods,id);
  }
  const stack=effects([feast,'dish_truffle_risotto','dish_seafood_platter','dish_ginger_tea',coffee,coffee]);
  assert.equal(stack.d.dmg,dinner.d.dmg);
  assert.equal(stack.d.qiRegen,dinner.d.qiRegen);
  assert.equal(stack.delay,rush.delay);
  assert.equal(stack.g.player.pastoralBuffs.length,5);
}
console.log('[PASS] Actual weapon damage, firing interval, active limits, qi recovery, cultivation and expiry');

function frost(id) {
  const g=game();
  g.seasonIdx=3;
  if(id){add(g,id,1,1);assert(g.useConsumable(id));}
  fixed(0,()=>Ent.updatePlayer(g,.1));
  return g.anatomy.conditions.some(c=>c.id==='frostbite');
}
function forage(id,byPlayer=true) {
  const g=game();
  if(id){add(g,id,1,1);assert(g.useConsumable(id));}
  const tile=g.world.tiles[24][49];
  tile.resource={type:'berry_bush',forage:true,hp:1,maxHp:1};
  assert(fixed(.8,()=>Ent.mineResourceTile(g,tile,50,byPlayer)));
  return g.lootDrops.map(drop=>drop.itemId);
}
{
  assert(frost());
  assert(!frost('dish_ginger_tea'));
  assert.deepEqual(forage(),['rice']);
  assert.equal(forage('dish_glazed_yam').length,2);
  assert.deepEqual(forage('dish_glazed_yam',false),['rice']);
}
console.log('[PASS] Winter exposure and personal seasonal foraging');

class Element {
  constructor(){this.events={};this.children=[];this.dataset={};this.style={};this.classList={add(){},remove(){}};}
  getBoundingClientRect(){return {width:48,left:0};}
  appendChild(el){this.children.push(el);el.parentElement=this;}
  append(...els){for(const el of els)this.appendChild(el);}
  addEventListener(k,cb){(this.events[k]??=[]).push(cb);}
  emit(type,data){
    const ev={...data,preventDefault(){this.defaultPrevented=true;},stopPropagation(){}};
    for(const fn of this.events[type]||[])fn(ev);
    return !!ev.defaultPrevented;
  }
}
function setup(g) {
  const bar=new Element(),tip=new Element();
  tip.parentElement = bar;
  globalThis.document={getElementById:id=>id==='hotbarSlots'?bar:id==='hotbarNameTip'?tip:null,activeElement:null,createElement:()=>new Element(),querySelector:()=>null};
  globalThis.window=new Element();
  g.canvas=new Element();
  g._bindInputs();
  g.ui.game=g;
  Object.assign(g.ui,{renderHotbar:UIManager.prototype.renderHotbar,_showHotbarTip:UIManager.prototype._showHotbarTip,
    _hideHotbarTip:UIManager.prototype._hideHotbarTip,_ensureHotbarTip:()=>tip,_pxIconHtml(){return '';},_cleanUiText:v=>v});
  g.ui.renderHotbar();
  const key=(i,mods={})=>window.emit('keydown',{code:'Digit'+i,key:String(i),shiftKey:true,...mods});
  const right=i=>bar.children[i].emit('contextmenu',{button:2});
  return {bar,key,right,tip};
}


{
  const g=game();
  add(g,coffee,3,3);bind(g,coffee);
  const {bar,key,right,tip}=setup(g);
  try {
    assert.match(bar.children[9].title,/Shift\+0/);
    assert.equal(right(0),false);
    for (const [obj,k,value] of [[g.ui,'currentModal','inventory'],[g.ui,'currentModal','build'],
      [g,'activeEvent',{}],[g,'npcDialogueOpen',true],[g.ui,'hotkeyOverlayOpen',true],
      [g,'speed',0],[g,'running',false],[g.fishing,'active',true],[document,'activeElement',{tagName:'INPUT'}],
      [document,'activeElement',{tagName:'TEXTAREA'}],[document,'activeElement',{isContentEditable:true}]]) {
      const old=obj[k];obj[k]=value;
      key(0);right(9);obj[k]=old;
      assert.equal(g.inv[coffee],3,k);
    }
    key(0,{shiftKey:false});
    assert.equal(g.activeHotbar,9);
    assert.equal(g.inv[coffee],3);
    key(1,{shiftKey:false});assert.equal(g.activeHotbar,0);
    assert(key(0));assert.equal(g.inv[coffee],2);assert.equal(g.activeHotbar,0);
    key(0,{repeat:true});assert.equal(g.inv[coffee],2);
    bar.children[9].emit('mouseenter');
    assert.match(tip.textContent,/× 2/);
    assert(right(9));assert.equal(g.inv[coffee],1);
    assert.match(tip.textContent,/× 1/);
    key(0);key(0,{repeat:true});key(0,{repeat:true,shiftKey:false});
    assert.deepEqual(stock(g,coffee),[0,0,0,0]);
    assert.equal(tip.textContent,'');
    assert.equal(g.activeHotbar,0);assert.equal(g.player.weapon,'wood_sword');
  } finally { delete globalThis.window;delete globalThis.document; }
}
{
  const g=game(), id='pill_qi';
  g.player.qi=g.player.maxQi;
  add(g,id,2,2);bind(g,id,7);
  const {bar,key,right,tip}=setup(g);
  try {
    bar.children[7].emit('mouseenter');
    assert.match(tip.textContent,/Shift\+8/);
    assert(right(7));
    assert.match(tip.textContent,/× 1 · 药力未化/);
    assert(key(8));assert.deepEqual(stock(g,id),[1,1,0,1]);
    g.player.qi=10;
    assert(key(8));assert.deepEqual(stock(g,id),[0,0,0,0]);
    assert.equal(g.player.qi,80);assert.equal(g.player.cult,13);
    assert.equal(tip.textContent,'');
    assert.equal(g.activeHotbar,0);
  } finally { delete globalThis.window;delete globalThis.document; }
}
{
  const g=game(),p=g.player;
  add(g,wine,2,2);bind(g,wine,7);
  const {bar,right,tip}=setup(g);
  try {
    bar.children[7].emit('mouseenter');
    assert.match(tip.textContent,/× 2 · 右键/);
    assert(right(7));assert.match(tip.textContent,/× 1 · 续命在身 90秒/);
    assert(right(7));assert.equal(g.inv[wine],1);
    assert.equal(p.cult,135);
    g.farm.ticks+=180;
    assert(right(7));assert.equal(tip.textContent,'');
  } finally { delete globalThis.window;delete globalThis.document; }
}
console.log('[PASS] Real hotbar mouse and keyboard handlers, focus, pause, repetition, live tooltip and unchanged weapon slot');


{
  const {g,h,request,ack,wire}=pair();
  add(h,wine,1,1);assert(h.useConsumable(wine));
  const before=copy(h.player);
  add(g,wine,3,1);
  assert.equal(Dish.consumePastoralDish(g,wine).reason,'host_only');
  assert(g.useConsumable(wine));
  assert.equal(issue(g,wine).reason,'dish_pending');
  assert.deepEqual(stock(g,wine),[2,0,2,2]);
  assert.equal(g.player.hp,40);
  assert(request().ok);
  assert.equal(request().reason,'duplicate_req');
  assert.deepEqual(copy(h.player),before);
  assert.equal(Net.handleIncomingRpcAck(g,{...wire.ack,playerId:'outsider'}).reason,'untrusted_ack_sender');
  assert(ack().ok);
  assert.equal(ack().reason,'unknown_or_duplicate_ack');
  assert.equal(g.player.hp,100);assert.equal(g.player.cult,ITEMS[wine].cult);
  assert.equal(g.coreOverhaul.stats.mealsEatenForCult,1);
  assert.equal(h.coreOverhaul.stats.mealsEatenForCult,1);
  assert.deepEqual(stock(g,wine),[2,0,2,2]);
  assert.equal(g._netAuthority.escrow.size,0);
  g.farm.ticks+=180;
  assert(!issue(g,wine).ok);
  assert.equal(g._netAuthority.escrow.size,0);
}
{
  const {g,h,request,ack,wire}=pair();
  near(h);h.player.downed=true;h.player.hp=0;
  h.disciples=[{x:X,y:Y,mood:40,hp:100},{x:h.player.x,y:h.player.y,mood:40,hp:100}];
  add(g,feast,2,2);
  assert(issue(g,feast).pending);
  wire.request.payload.args.x=h.player.x;
  wire.request.payload.args.y=h.player.y;
  assert(request().ok);
  assert.equal(request().reason,'duplicate_req');
  assert.deepEqual(h.disciples.map(d=>d.mood),[55,40]);
  assert.equal(h.player.hp,0);
  assert.equal(g.player.hp,40);
  g.player.hp=5;
  assert(ack().rescued);
  assert.equal(g.player.hp,245);
  assert.equal(g.player.invuln,2);
  assert.equal(g.player.mealRescueUntil,45);
  assert.deepEqual(stock(g,feast),[1,1,0,1]);
}
console.log('[PASS] Independent host and guest needs, authoritative feast radius, single expense and receipt');
for (const mode of ['offline','short','reject','migrate','malformed','changed','spoof','downed','near']) {
  const {g,h,actor,request,ack,wire}=pair();
  if(mode==='near')near(g);
  add(g,soup,1,1);bind(g,soup);
  const initial=copy(g.farmEconomy.ledger);
  if (mode==='offline') g.multiplayer.sendAuthorityAction=()=>false;
  assert.equal(g.quickUseDish(9),mode!=='offline',mode);
  Core.reconcilePocketAndStorage(g);
  if (mode==='short')wire.request.payload.args._escrowSummary=[];
  if (mode==='reject'||mode==='near')actor.downed=true;
  if (mode==='migrate') {
    assert.equal(Net.onHostMigrated(g,{prevHostId:'host'}).refundedCount,1);
    assert(request().ok);
    assert.equal(ack().reason,'unknown_or_duplicate_ack');
  } else if(mode!=='offline') {
    assert.equal(request().ok,!['short','reject','near'].includes(mode),mode);
    if(mode==='malformed')delete wire.ack.payload.result.statDeltas;
    if(mode==='changed')wire.ack.payload.result.itemId=wine;
    if(mode==='spoof')wire.ack.payload.grantItems=[{itemId:soup,qty:9}];
    if(mode==='downed'){g.player.downed=true;g.player.hp=0;}
    assert(!ack().ok,mode);
    assert.equal(ack().reason,'unknown_or_duplicate_ack');
  }
  assert.deepEqual(stock(g,soup),[1,1,0,1],mode);
  assert.deepEqual(copy(g.farmEconomy.ledger),initial,mode);
  assert.equal(g.backpackSlots[9]?.id,soup,mode);
  assert.equal(g.activeHotbar,0,mode);
  assert.equal(g.player.hp,mode==='downed'?0:40,mode);
  assert(!g.player.invuln);
  assert(!g.player.pastoralBuffs?.length);
  assert(!h.player.pastoralBuffs?.length);
  assert.equal(g._netAuthority.escrow.size,0);
  assert.equal(g._netAuthority.pendingRpcs.size,0);
}
console.log('[PASS] Rejections, disconnects, invalid, delayed and replayed receipts refund the original batch and slot');


for(const [total,carried] of [[1,0],[3,1],[2,2]]) {
  const {g,actor,request,ack}=pair();
  near(g);add(g,soup,total,carried);
  const start=stock(g,soup);
  assert(issue(g,soup).pending);
  assert.deepEqual(stock(g,soup),[total-1,Math.min(total-1,carried),Math.max(0,total-1-carried),total-1]);
  actor.downed=true;
  assert(!request().ok);
  assert(!ack().ok);
  assert.deepEqual(stock(g,soup),start);
}
{
  const {g,actor,request,ack}=pair();
  add(g,soup,1,1);bind(g,soup);
  assert(g.quickUseDish(9));
  add(g,coffee,1,1);bind(g,coffee);
  actor.downed=true;assert(!request().ok);assert(!ack().ok);
  assert.equal(g.backpackSlots[9].id,coffee);
  assert.deepEqual(stock(g,soup),[1,1,0,1]);
}
console.log('[PASS] Failed near-storage reservations and explicit hotbar replacements');

for (const remote of [true,false]) {
  const wire=remote?pair():null, g=wire?.g || game();
  add(g,feast,3,3);
  const consume=()=>{
    if(wire)for(const v of [wire.g,wire.h])v._netAuthority.rateBuckets.clear();
    const answer=issue(g,feast);
    if(!remote)return answer;
    assert(answer.pending);assert(wire.request().ok);assert(wire.ack().ok);
    assert.equal(wire.ack().reason,'unknown_or_duplicate_ack');
  };
  consume();
  assert.equal(g.player.cult,ITEMS[feast].cult);
  g.player.hp=4;
  consume();
  assert(g.player.hp>4);
  assert.equal(g.player.cult,ITEMS[feast].cult);
  g.farm.ticks+=2*PASTORAL_DISH_BUFFS[feast].durationSec;
  consume();
  assert.equal(g.player.cult,2*ITEMS[feast].cult);
  assert.deepEqual(stock(g,feast),[0,0,0,0]);
}
console.log('[PASS] Repeated feasts can heal but grant cultivation only once per active serving');

// 保留暂停时主动用餐。用墙钟模拟双点，游戏倍速及同帧重绘均不得额外扣粮。
{
  const old=Object.getOwnPropertyDescriptor(performance,'now');
  let now=50000;
  Object.defineProperty(performance,'now',{configurable:true,value:()=>now});
  const ids=g=>g.fieldMeals()?.map(m=>m.id) || [];
  try {
    {
      const g=game(), p=g.player;
      p.hunger=0;
      add(g,'ration',22,0);
      add(g,'rice',5,2);
      add(g,'spirit_meal',2,1);
      for(const id of [feast,soup,coffee,wine]) add(g,id,1,1);
      const rare=copy(stock(g,feast)), choice=copy(stock(g,'spirit_meal'));
      assert(!Core.isPlayerNearStorage(g).ok);
      assert.deepEqual(ids(g).sort(),['rice','spirit_meal']);
      assert.equal(g.fieldMeals().find(m=>m.id==='rice').qty,2);
      assert.equal(g.fieldMeals().find(m=>m.id==='spirit_meal').qty,1);
      assert(!g.eatFieldMeal('ration'));
      assert(!g.eatFieldMeal(feast));
      assert(!g.eatFieldMeal(''));
      assert(!g.eatFieldMeal());
      assert.equal(p.hunger,0);
      assert.deepEqual(stock(g,'spirit_meal'),choice);
      assert.deepEqual(stock(g,feast),rare);
      assert.deepEqual(stock(g,'ration'),[22,0,22,22]);
      near(g);
      assert.equal(g.fieldMeals().find(m=>m.id==='ration').qty,22);
      g.player.x=X;
      assert(!g.eatFieldMeal('ration'),'stale pantry button at a new position');
      assert.deepEqual(stock(g,'ration'),[22,0,22,22]);
      assert.deepEqual(stock(g,'spirit_meal'),choice);
      near(g);
      p.daoSkills=['herb_master'];
      const r=g.fieldMeals().find(m=>m.id==='ration');
      assert.equal(r.gain,Math.round(ITEMS.ration.hunger*1.35));
      assert(g.eatFieldMeal('ration'));
      assert.equal(p.hunger,r.gain);
      assert.equal(p.hp,40+Math.round(ITEMS.ration.hp*1.35));
      assert.deepEqual(stock(g,'ration'),[21,0,21,21]);
      assert.deepEqual(stock(g,'spirit_meal'),choice);
      assert.deepEqual(stock(g,feast),rare);
      assert.equal(g.activeHotbar,0);
      assert.equal(p.weapon,'wood_sword');
      assert(!ids(g).length);
    }
    console.log('[PASS] Outdoor food counts, stale storage buttons, exact perk gains, no automatic substitutions');

    for(const mode of ['downed','dead','zero_hp','fed','modal','wheel','event','stopped','no_cargo']) {
      const g=game(), p=g.player;
      add(g,'ration',2,mode==='no_cargo'?0:1);
      p.hunger=25;
      if(mode==='downed')p.downed=true;
      if(mode==='dead')p.dead=true;
      if(mode==='zero_hp')p.hp=0;
      if(mode==='fed')p.hunger=25.01;
      if(mode==='modal')g.ui.currentModal='inventory';
      if(mode==='wheel')g.ui.radialWheelOpen=true;
      if(mode==='event')g.activeEvent={};
      if(mode==='stopped')g.running=false;
      const before=stock(g,'ration'), hunger=p.hunger;
      assert(!ids(g).length,mode);
      assert(!g.eatFieldMeal('ration'),mode);
      assert.deepEqual(stock(g,'ration'),before,mode);
      assert.equal(p.hunger,hunger,mode);
    }
    console.log('[PASS] Knockdown, death, threshold, modal and active event preserve the entire food batch');

    for(const mode of ['normal','paused','guest','offline']) {
      now+=5000;
      const {g,h,wire}=mode==='guest'||mode==='offline'?pair():{g:game()};
      const p=g.player;
      p.hunger=0;
      add(g,'rice',6,2);
      add(g,'ration',1,1);
      add(g,'spirit_meal',1,1);
      const host=h&&copy(h.player);
      if(mode==='offline') {
        g.multiplayer.connected=false;
        g.isHost=false;
        g._coopSaveIsolated=g._isCoopIsolatedWorld=g._inCoopIsolatedWorld=true;
        assert(!g.eatFieldMeal('rice'));
        assert.deepEqual(stock(g,'rice'),[6,2,4,6]);
        assert.equal(p.hunger,0);
        assert.deepEqual(copy(h.player),host);
        assert(!wire.request);
        continue;
      }
      if(mode==='paused')g.speed=0;
      const frozen=g.simElapsed;
      assert.equal(g.paused,mode==='paused');
      assert(g.eatFieldMeal('rice'),mode);
      assert.equal(p.hunger,ITEMS.rice.hunger);
      assert.deepEqual(stock(g,'rice'),[5,1,4,5]);
      assert(!g.eatFieldMeal('rice'),mode);
      now+=449;
      assert(!g.eatFieldMeal('ration'),mode);
      assert(!g.eatFieldMeal('spirit_meal'),mode);
      assert.deepEqual(stock(g,'ration'),[1,1,0,1]);
      assert.deepEqual(stock(g,'spirit_meal'),[1,1,0,1]);
      assert.deepEqual(stock(g,'rice'),[5,1,4,5]);
      now+=1;
      assert(g.eatFieldMeal('rice'),mode);
      assert.deepEqual(stock(g,'rice'),[4,0,4,4]);
      assert.equal(p.hunger,2*ITEMS.rice.hunger);
      assert.equal(g.simElapsed,frozen);
      assert.equal(g.paused,mode==='paused');
      if(h) {
        assert.deepEqual(copy(h.player),host);
        assert.deepEqual(h.inv,{});
        assert(!wire.request);
      }
    }
    console.log('[PASS] Manual eating while paused, 450 ms debounce across dishes, guest wallet and disconnected isolation');
  } finally {
    if(old)Object.defineProperty(performance,'now',old);
    else delete performance.now;
  }
}
