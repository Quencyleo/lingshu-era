import assert from 'node:assert/strict';
import { scene, X, Y } from './duelFixture.mjs';
import { LingShuGame } from '../js/game.js';
import { ITEMS, REALMS } from '../js/config.js';
import { dispatchNetCommand as act } from '../js/coreRegistry.js';
import * as Core from '../js/coreOverhaul.js';
import * as Farm from '../js/farming.js';
import * as Eco from '../js/farmEconomy.js';
import * as Net from '../js/netAuthority.js';
import * as Path from '../js/cultivationPath.js';
import * as Ent from '../js/entities.js';
import * as World from '../js/world.js';
import * as Grove from '../js/forestry.js';
import * as Market from '../js/strategy.js';
import * as Health from '../js/anatomy.js';
import { hydrateExtensions, serializeExtensions } from '../js/saveMigrator.js';
import { OFFERING_BUNDLES } from '../js/sandboxFusion.js';

const qi='pill_qi', found='pill_foundation', nine='pill_nine_turn';
const near=(actual,expected)=>assert(Math.abs(actual-expected)<1e-7,actual+' != '+expected);
function tick(g,seconds,step=.05) {
  for(let i=0;i<seconds-1e-9;i+=step) Core.updateCoreOverhaul(g,Math.min(step,seconds-i));
}
const supply=(g,id,n=2,held=n)=>{
  const bank={day:g.day,inv:g.inv,farmEconomy:g.farmEconomy};
  assert(Eco.recordProduction(bank,{itemId:id,quantity:n,source:'market',quality:'silver'}).ok,id);
  g.coreOverhaul.pocket[id]=(g.coreOverhaul.pocket[id]||0)+held;
  Core.reconcilePocketAndStorage(g);
};
function check(g,id,qty,held=qty) {
  const lots=g.farmEconomy.ledger.filter(b=>b.itemId===id);
  assert.deepEqual([g.inv[id]||0,g.coreOverhaul.pocket[id]||0,g.coreOverhaul.stored[id]||0,lots.reduce((n,b)=>n+b.quantity,0)],
    [qty,held,qty-held,qty],id);
}
function game(realm=1) {
  const g=scene('wood_sword',realm);
  Object.setPrototypeOf(g,LingShuGame.prototype);
  Object.assign(g,{inv:{},day:1,power:{},noiseLevel:0,backpackSlots:Array(30).fill(null)});
  g.player.cult=0;
  Core.ensureCoreOverhaulState(g);
  Eco.ensureEconomyState(g);
  Farm.ensureFarmState(g);
  Net.initNetAuthority(g);
  return g;
}

{
  const ids=Object.keys(ITEMS).filter(Path.hasMedicine);
  assert(ids.length>=28);
  for(const id of ids) {
    const g=game();
    supply(g,id);
    assert(g.useConsumable(id),id);
    const first=g.player.cult;
    assert(first>0 && first<ITEMS[id].cult,id);
    assert(!g.useConsumable(id),id);
    check(g,id,1);
    tick(g,3);
    near(g.player.cult,first);
    Path.pulse(g,'forge',170);
    tick(g,100,.5);
    near(g.player.cult-Path.practice(g).total,ITEMS[id].cult);
    assert.equal(Path.medicineStatus(g),null);
  }
}
console.log('[PASS] Every medicine, raw herb, fish and prepared food has a single paid dose with its exact yield');

{
 const g=game(),p=g.player;
 supply(g,qi,4,1);supply(g,found);supply(g,nine);
 p.qi-=100;
 assert(g.useConsumable(qi)); check(g,qi,3,0);
 assert.equal(p.qi,p.maxQi-30);assert.equal(p.cult,13);
 assert(!g.useConsumable(qi)); check(g,qi,3,0);
 assert(Core.medicineReadout(g,found).plan.replace);
 assert(g.useConsumable(found));check(g,found,1);
 assert.equal(p.qi,p.maxQi);assert.equal(p.cult,13);
 assert.equal(Path.medicineStatus(g).left,180);
 p.x=g.worlds.surface.spawnX*32+16;
 assert(!g.useConsumable(qi));check(g,qi,3,0);
 p.qi=0;
 assert(g.useConsumable(qi));check(g,qi,2,0);
 assert.equal(p.qi,70);assert.equal(p.cult,13);
 assert.equal(Path.medicineStatus(g).id,found);
 assert.equal(Path.medicineStatus(g).left,180);
 p.downed=true;
 assert.equal(g.useConsumable(nine),false);check(g,nine,2);
 p.downed=false;p.hp=14;p.qi=2;p.bleeding=90;
 const a=Health.ensureAnatomyState(g);
 a.parts.arms=42;
 a.conditions.push({id:'bleeding',part:'arms',severity:30,remaining:90});
 assert(g.useConsumable(nine,'bleeding'));check(g,nine,1);
 assert.equal(p.bleeding,0);assert(a.parts.arms>42);
 assert.equal(p.qi,262);assert.equal(p.hp,234);
 assert.equal(Path.medicineStatus(g).id,nine);
 assert.equal(Path.medicineStatus(g).left,440);
 assert(!g.useConsumable(nine,'bleeding'));check(g,nine,1);
 p.hp=3;
 assert(g.useConsumable(found));check(g,found,0);
 assert.equal(p.hp,83);assert.equal(p.cult,13);
 assert.equal(Path.medicineStatus(g).left,440);
}
console.log('[PASS] Strong medicine replaces weak reserves, emergency treatment preserves them, no duplicate spend');

{
  const g=game(), p=g.player;
  supply(g,qi,4);
  p.daoSkills=['herb_master'];
  const bundle=OFFERING_BUNDLES.find(b=>b.id==='alchemy');
  g.sandboxFusion={bundles:{alchemy:bundle.slots.map(s=>s.itemId)}};
  p.qi=0;
  assert(g.useConsumable(qi));assert.equal(p.qi,113);
  const dose=Path.practice(g).medicine;
  assert.equal(dose.potency,105);
  const paid=p.cult;
  p.downed=true;
  Path.pulse(g,'sword',60);tick(g,3);assert.equal(p.cult,paid);
  p.downed=false;
  tick(g,5);assert(p.cult>paid);
  const old=serializeExtensions(g),next=game();
  hydrateExtensions(next,structuredClone(old));
  assert.deepEqual(Path.practice(next).medicine,dose);
  const invalid=structuredClone(old);
  invalid.cultivation_path.data.medicine.left=9999;
  hydrateExtensions(next,invalid);
  assert.equal(Path.practice(next).medicine,null);
  delete old.cultivation_path.data.medicine;
  hydrateExtensions(next,old);
  assert.equal(Path.practice(next).medicine,null);
  assert.equal(Path.practice(next).pulses.sword,Path.practice(g).pulses.sword);
  p.cult=REALMS[p.realm].reqCult; p.qi=p.maxQi;
  assert(!g.useConsumable(qi));check(g,qi,3);
  p.realm++;p.cult=0;tick(g,.05);
  assert.equal(Path.practice(g).medicine,null);
  assert(p.cult<1);
  p.realm=REALMS.length-1;
  assert(!g.useConsumable(qi));p.qi=0;
  assert(g.useConsumable(qi));assert.equal(p.qi,113);
  assert.equal(Path.medicineStatus(g),null);
}
console.log('[PASS] Herb mastery, offerings, downed state, old saves, invalid residue and realm transitions');

{
 const h=game(),g=game(),wire={};
 const actor={playerId:'g',layer:'surface',hp:120,x:X,y:Y};
 const copy=structuredClone;
 const events=[];
 h.multiplayer={connected:true,isHost:true,playerId:'h',hostId:'h',remotePlayers:[actor],
   sendAuthorityAction(kind,payload){
     if(kind==='coop_rpc_ack')wire.ack=copy({playerId:'h',payload});
     if(kind==='coop_drop_spawn')events.push(copy(payload));
     return true;
   }};
 g.multiplayer={connected:true,isHost:false,playerId:'g',hostId:'h',
   sendAuthorityAction(kind,payload){if(kind==='coop_rpc_req')wire.request=copy({playerId:'g',payload});return true;}};
 supply(h,qi,5);supply(g,qi,3,1);
 const res=act(g,'cultivation:medicine',{id:qi,realm:g.player.realm,instant:90000});
 assert(res.ok);assert.equal(res._mode,'actor');
 assert.equal(g.player.cult,13);check(g,qi,2,0);check(h,qi,5);
 assert(!wire.request);assert(!Path.medicineStatus(h));
 const pitch=(owner,type,hp,x)=>{
   const t=World.getTile(owner.worlds.surface,x,24,true);
   t.resource={type,hp,maxHp:hp,forage:type==='wild_shroom'};
   return t;
 };
 const plants=[['pine',100,49],['wild_shroom',10,47]];
 const matches=plants.map(args=>[pitch(h,...args),pitch(g,...args)]);
 function send(pair,ok=true){
   for(const v of [g,h])v._netAuthority.rateBuckets.clear();
   const [target,local]=pair;
   wire.request=wire.ack=null;
   if(local.resource.type==='pine')assert(Grove.chop(g,local).pending);
   else assert(Ent.requestWildGather(g,local));
   assert(wire.request);
   assert.equal(Net.handleIncomingRpcReq(h,wire.request).ok,ok);
   assert.equal(Net.handleIncomingRpcReq(h,wire.request).reason,'duplicate_req');
   assert(wire.ack);
   const r=Net.handleIncomingRpcAck(g,wire.ack);
   assert.equal(r.ok,ok,r.reason);
   assert.equal(Net.handleIncomingRpcAck(g,wire.ack).reason,'unknown_or_duplicate_ack');
   if(ok) local.resource=copy(target.resource);
 }
 actor.layer='cavern';send(matches[0],false);actor.layer='surface';
 assert.equal(Path.practice(g).pulses.forge,0);
 for(let i=0;i<8 && matches[0][0].resource;i++){
   send(matches[0]);
   if(matches[0][0].resource)assert.equal(Path.practice(g).pulses.forge,0);
 }
 assert.equal(matches[0][0].resource,null);
 assert.equal(Path.practice(g).pulses.forge,18);
 send(matches[1]);assert.equal(Path.practice(g).pulses.field,18);
 assert.equal(Path.practice(h).pulses.forge+Path.practice(h).pulses.field,0);
 assert.equal(events.filter(e=>e.itemId==='lingzhi').length,1);
 tick(g,4);assert(g.player.cult>13);assert.equal(h.player.cult,0);
 check(g,qi,2,0);check(h,qi,5);
}
console.log('[PASS] Private co-op medicine and guest-only practice on confirmed harvesting, no replay or stale swing credit');

{
 const g=game();
 supply(g,qi);
 assert(g.useConsumable(qi));
 const t=World.getTile(g.worlds.surface,49,24,true);
 const put=()=>{t.resource={type:'stone',hp:78,maxHp:78};};
 put();
 assert(!Ent.mineResourceTile(g,t,15,true));
 assert(Ent.mineResourceTile(g,t,120,false));
 assert.equal(Path.practice(g).pulses.forge,0);
 put();
 assert(Ent.mineResourceTile(g,t,120,true));
 const practice=Path.practice(g);
 assert.equal(practice.pulses.forge,18);
 tick(g,2);
 const one=Path.medicineStatus(g).rate;
 assert(one>0);
 g.stats.kills++;
 tick(g,2);assert(practice.pulses.sword>0);
 assert(Path.medicineStatus(g).rate>one);
 g.player.x+=25*32;
 tick(g,2);assert(practice.pulses.road>0);
 g.stats.cropsHarvested=(g.stats.cropsHarvested||0)+1;
 tick(g,2);assert(practice.pulses.field>0);
 assert(Path.medicineStatus(g).rate>1.6*one);
}
console.log('[PASS] A real strike, a worker, defeated enemies, new terrain and harvests affect the correct channels');

{
const nop=()=>{};
const proxy=()=>new Proxy({},{get:(u,k)=>k in u?u[k]:nop});
const vl=()=>({classList:proxy(),style:proxy(),dataset:{},appendChild:nop,remove:nop,addEventListener:nop,querySelector:()=>null,querySelectorAll:()=>[],setAttribute:nop});
globalThis.document={body:vl(),getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],createElement:vl,addEventListener:nop};
globalThis.window={addEventListener:nop};
globalThis.localStorage={getItem:()=>null,setItem:nop,removeItem:nop};
globalThis.requestAnimationFrame=nop;
function session(){
 return Object.assign(Object.create(LingShuGame.prototype),{
  day:1,simElapsed:0,elapsed:0,ui:proxy(),audio:proxy(),camera:{},keys:{},mouse:{},events:proxy(),_showEntryControlsGuide:nop,
  _syncSquadOrderUi:nop,addLog:nop,toast:nop,spawnParticles:nop,spawnFloat:nop,addScreenShake:nop,
  pendingSaveQueue:[],_slotOpGen:{},saveGame:nop,settings:{},running:true
 });
}
const freeze=g=>JSON.parse(JSON.stringify(g.buildSavePayload()));


 const g=session();
 g.startNewGame({seed:12761,skipPrologue:true,playerName:'夏青',sectName:'青羽',guided:false});
 g.ui.currentModal=null;
 Net.initNetAuthority(g);
 const p=g.player,w=g.worlds.surface,before=p.cult;
 const trade=(mode,id,qty)=>act(g,'market:trade',{mode,id,qty});
 const count=Math.ceil((REALMS[0].reqCult-before)/ITEMS[qi].cult);
 const need=count-(g.inv[qi]||0),bill=need*Market.getBuyPrice(g,qi);
 for(const id of ['ammo','scrap','stone','wood','tranq_dart','iron']){
   if(g.inv.credits>=bill)break;
   if(!g.inv[id])continue;
   let qty=1;
   while(qty<g.inv[id] && Market.quoteSale(g,id,qty).earned+g.inv.credits<bill)qty++;
   assert(trade('sell',id,qty).ok);
 }
 assert(trade('buy',qi,need).ok);
 assert(g.useConsumable(qi));
 for(let i=0;i<count+12;i++)assert(!g.useConsumable(qi));
 assert.equal(p.cult,before+13);
 assert.equal(g.attemptBreakthrough().reason,'insufficient_cult');
 check(g,qi,count-1,g.coreOverhaul.pocket[qi]);
 tick(g,40);assert.equal(p.cult,before+13);
 const x=w.spawnX-12,y=w.spawnY;
 const place=(i,j,id)=>{
   const t=World.getTile(w,x+i,y+j,true);
   Object.assign(t,{ground:'grass',tilled:false,resource:null,rock:null,buildingPartOf:null,crop:null,ruin:null,
     building:id?{id,hp:100,maxHp:100,blueprint:false,playerBuilt:true}:null});
   World.syncBuildingIndexForTile(w,t);
   World.markTileDirty(w,t);
 };
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++) {
   const edge=Math.max(Math.abs(i),Math.abs(j))===2;
   place(i,j,edge?(j===2&&i===1?'auto_door':i===0&&j===-2?null:'brick_wall'):null);
 }
 place(0,0,'alchemy_stove');
 p.x=(x+1.5)*32;p.y=(y+.5)*32;
 World.recomputeMultiBlockStructures(w);
 tick(g,2);
 assert(!Path.medicineStatus(g).alchemy);
 const figure=p.cult;
 tick(g,2);
 near(p.cult,figure);
 place(0,-2,'brick_wall');
 World.recomputeMultiBlockStructures(w);
 assert.equal(World.getRoomAtTile(w,x+1,y)?.specialty,'alchemy');
 tick(g,3);
 assert(Path.medicineStatus(g).alchemy);
 assert(p.cult>figure);
 const restored=session(), state=freeze(g);
 const chk=restored._validateAndSanitizeSaveData(state);
 assert(chk.ok,chk.reason);restored._applySaveData(chk.data);
 assert.deepEqual(restored.cultivationPath.medicine,g.cultivationPath.medicine);
 check(restored,qi,count-1,g.coreOverhaul.pocket[qi]);
 Path.pulse(g,'field',60);
 const rate=Path.medicineStatus(g).rate;
 assert(rate>0);
 const bulk=Path.brewCost(g,'rice');
 supply(g,'rice',bulk.rice);
 assert(act(g,'cultivation:brew',{realm:p.realm,crop:'rice',count:1}).ok);
 assert(Path.medicineStatus(g).rate>rate*1.55);
 tick(g,40);
 near(p.cult-g.cultivationPath.total,before+65);
 assert.equal(Path.medicineStatus(g),null);
}
console.log('[PASS] New game sale and eight-pill skip blocked, real sealed room and brewed meal accelerate a persistent reserve');
