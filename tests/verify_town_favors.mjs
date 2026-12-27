// 五镇街坊、地标、档期、定向引荐和主客分账。
import assert from 'node:assert/strict';
import { ITEMS, RECIPES, TILE_SIZE } from '../js/config.js';
import { dispatchNetCommand, getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import * as Save from '../js/saveMigrator.js';
import { createSurfaceWorld } from '../js/world.js';
import * as Living from '../js/livingWorld.js';
import * as Town from '../js/townFavors.js';
import * as Panel from '../js/townFavorsPanel.js';
import * as Net from '../js/netAuthority.js';
import * as Farm from '../js/farmEconomy.js';
import * as Bag from '../js/coreOverhaul.js';

const cmd='town_favors:serve';
const qing='qingyun_town';
const copy=x=>JSON.parse(JSON.stringify(x));
function game(seed=4001) {
  const g={activeLayer:'surface', worlds:{surface:createSurfaceWorld(seed)}, day:1,timeOfDay:8,
    townNpcs:[],enemies:{surface:[]},disciples:[],beasts:[],stats:{},towns:[],
    inv:{credits:400},player:{x:0,y:0,hp:43,maxHp:90,qi:2,maxQi:115,bleeding:1,infected:2},
    isUnlocked:()=>true,hasTech:()=>true};
  Living.stampTownsAndEcology(g);
  Net.initNetAuthority(g);
  Bag.ensureCoreOverhaulState(g);
  return g;
}
function pack(g,cost={},extra={}) {
  g.inv={credits:g.inv.credits,...cost};
  for (const [id,q] of Object.entries(extra)) g.inv[id]=(g.inv[id]||0)+q;
  g.coreOverhaul.pocket={...cost};
  Bag.reconcilePocketAndStorage(g);
  g.farmEconomy=null;
  Farm.ensureEconomyState(g);
}
const wallet=g=>copy([g.inv,g.coreOverhaul.pocket,g.coreOverhaul.stored,g.farmEconomy]);
const person=(g,id,i)=>g.townNpcs.find(n=>n.townId===id && (i===-1?n.isLeader:Town.slotOf(n)===i));
const pos=(g,n)=>Object.assign(g.player,{x:n.x,y:n.y});
const register=(g,n,action,titan)=>dispatchNetCommand(g,cmd,Town.servicePayload(g,n,action,titan));
const counter=n=>({x:(n.counter.tx+.5)*TILE_SIZE,y:(n.counter.ty+.5)*TILE_SIZE});
function openShop(g,n) {
  let next=null;
  g.ui={openTownServiceModal:who=>{next=who;}};
  const dialogue=Panel.talk(g,n,'招呼');
  assert.ok(dialogue.instantChoices);
  assert.equal(dialogue.choices.at(-1).label,'告辞');
  dialogue.choices[0].onClick();
  assert.equal(next,n);
  delete g.ui;
}
function checkTrade(g,n,hardware,action) {
  const item=ITEMS[hardware.item], recipe=RECIPES.find(r=>r.out?.[hardware.item]);
  assert.ok(item && recipe && Number.isFinite(item.price),hardware.item);
  const cost=Object.entries(hardware.cost).reduce((sum,[k,q])=>sum+ITEMS[k].price*q,0);
  assert.ok(cost>=item.price*hardware.qty,hardware.item);
  pack(g,hardware.cost);
  const price=g.inv.credits;
  if (recipe.minUnlock || recipe.reqTech) {
    const was=wallet(g);
    g.isUnlocked=g.hasTech=()=>false;
    assert.equal(register(g,n,action).reason,'locked');
    assert.deepEqual(wallet(g),was);
    g.isUnlocked=g.hasTech=()=>true;
  }
  const old=Town.servicePayload(g,n,action);
  const res=Town.submitService(g,old);
  assert.equal(res.ok,true,[item.name,res.reason].join(' '));
  assert.deepEqual([res.item,res.qty],[hardware.item,hardware.qty]);
  assert.equal(g.inv.credits,price);
  assert.equal(g.inv[res.item],res.qty);
  assert.equal(g.coreOverhaul.pocket[res.item],res.qty);
  for (const id in hardware.cost) assert.equal(g.inv[id]||0,0);
  assert.equal(g.farmEconomy.ledger.find(l=>l.itemId===res.item)?.source,'market');
  assert.ok(Farm.validateEconomyState(Farm.serializeEconomyState(g)).ok);
  const after=wallet(g);
  assert.equal(dispatchNetCommand(g,cmd,old).reason,'stale_order');
  assert.deepEqual(wallet(g),after);
}

{
  const g=game();
  assert.equal(Object.keys(Town.TOWN_STALLS).length,5);
  const special=new Set();
  for (const [id,pair] of Object.entries(Town.TOWN_STALLS)) {
    const boss=person(g,id,-1);
    for (const [i,shop] of pair.entries()) {
      const n=person(g,id,i);
      const p=counter(n);
      assert.equal(Town.counterDistance(g,n,p.x,p.y),0,shop.place);
      pos(g,p);
      const hint=Living.nearestTownInteraction(g);
      assert.equal(hint.target,n);
      assert.equal(hint.itemKey,shop.quick.item);
      assert.equal(register(g,n,'reserve').reason,'not_introduced');
      openShop(g,n);
      checkTrade(g,n,shop.quick,'quick');
      assert.equal(register(g,n,'quick').reason,'sold_out');
    }
    assert.ok(Town.townLedger(g,id).familiar);
    for (const [i,shop] of pair.entries()) {
      const n=person(g,id,i);
      pos(g,n);
      pack(g,{});
      const before=wallet(g);
      const order=register(g,n,'reserve');
      assert.ok(order.ok);
      assert.equal(order.ready,(g.day-1)*1440+Math.floor(g.timeOfDay*60)+shop.hours*60);
      assert.deepEqual(wallet(g),before);
      assert.equal(register(g,n,'reserve').reason,'occupied');
      assert.equal(register(g,n,'collect').reason,'not_ready');
      const stamp=copy(Save.serializeExtensions(g));
      const ledger=Town.townLedger(g,id);
      g.townFavors=null;
      Save.hydrateExtensions(g,{town_favors:stamp.town_favors});
      assert.deepEqual(Town.townLedger(g,id),ledger);
      const arrive=t=>{g.day=1+Math.floor(t/1440);g.timeOfDay=(t%1440)/60};
      arrive(order.ready-1);
      assert.equal(Town.townLedger(g,id).ready,false);
      arrive(order.ready);
      assert.equal(Town.townLedger(g,id).ready,true);
      assert.equal(Living.nearestTownInteraction(g).ready,true);
      assert.equal(register(g,n,'collect').reason,'missing_goods');
      assert.equal(Town.townLedger(g,id).booked.slot,i);
      checkTrade(g,n,shop.joint,'collect');
      assert.equal(register(g,n,'reserve').reason,'next_day');
      assert.equal(Town.townLedger(g,id).sponsor,i);
      pos(g,boss);
      const fee=Town.townHiring(g,boss).cost;
      assert.equal(fee,Math.ceil(boss.recruitCost*.85));
      const funds=g.inv.credits=200;
      const hire=register(g,boss,'hire');
      assert.equal(hire.ok,true);
      const d=g.disciples.at(-1);
      assert.equal(d.adulthoodId,shop.career);
      assert.equal(hire.hired,d.name);
      assert.equal(g.inv.credits,funds-fee);
      special.add(d.adulthoodId);
      g.day++;
    }
  }
  assert.equal(special.size,10);
  assert.equal(g.disciples.length,10);
  assert.equal(new Set(g.disciples.map(d=>d.name)).size,10);
  const guard=g.townNpcs.find(n=>n.isGuard);
  const seen=[];
  g.panCameraToTile=(x,y)=>seen.push([x,y]);
  g.enemies.surface=[{x:guard.x+20,y:guard.y,hp:10}];
  const notes=Panel.talk(g,guard,'守望');
  assert.equal(notes.choices.length,4);
  for (const ch of notes.choices) ch.onClick?.();
  assert.equal(seen.length,3);
  assert.ok(seen.every(coords=>coords.every(Number.isFinite)));
  Save.hydrateExtensions(g,{});
  assert.equal(Town.townLedger(g,qing).sponsor,null);
  assert.equal(Town.townLedger(g,qing).rev,0);
  Save.hydrateExtensions(g,{town_favors:{_v:1,data:{other:{},[qing]:{sold:[-1,{}],rev:'1',sponsor:3,booked:{slot:8,ready:50}}}}});
  assert.equal(Town.townLedger(g,qing).booked,null);
  assert.ok(!g.townFavors.other);
}
console.log('[PASS] Five towns, twenty trades with progression gates, physical counters, guard directions, ten distinct sponsors and save compatibility');

{
  const g=game(), n=person(g,qing,1), mate=person(g,qing,0);
  const shop=Town.TOWN_STALLS[qing][1];
  pos(g,n);
  pack(g,{rice:3},{rice:17});
  let before=wallet(g);
  assert.equal(register(g,n,'quick').reason,'missing_goods');
  assert.deepEqual(wallet(g),before);
  const inventory={rice:5};
  for (const id of ['wood','stone','iron','spirit_stone','beast_bone','beast_leather','coal','lingzhi',
    'copper','battery','scrap','hay_bundle','sun_flower','tree_sap','icelotus']) inventory[id]=1;
  pack(g,inventory);
  assert.equal(Bag.getPocketUsage(g).usedSlots,16);
  before=wallet(g);
  assert.equal(register(g,n,'quick').reason,'pack_full');
  assert.deepEqual(wallet(g),before);
  // A fully consumed input may make room for the output.
  pack(g,{...inventory,rice:4},{rice:17});
  g.farmEconomy.nextBatch=Number.MAX_SAFE_INTEGER;
  before=wallet(g);
  assert.equal(register(g,n,'quick').reason,'invalid_batch');
  assert.deepEqual(wallet(g),before);
  g.farmEconomy.nextBatch=1;
  assert.ok(register(g,n,'quick').ok);
  assert.equal(g.coreOverhaul.stored.rice,17);
  assert.equal(g.coreOverhaul.pocket.spirit_wine,1);
  assert.equal(g.inv.rice,17);
  const committed=wallet(g);
  for (const bad of [null,{npcId:3,action:'quick'},{npcId:n.id,rev:1,action:'hire'},
    {npcId:n.id,rev:1,action:'__proto__'},{npcId:n.id,rev:1,action:'bounty',titan:'invalid'}]) {
    assert.equal(dispatchNetCommand(g,cmd,bad).ok,false);
    assert.deepEqual(wallet(g),committed);
  }
  pos(g,mate);
  pack(g,Town.TOWN_STALLS[qing][0].quick.cost);
  assert.ok(register(g,mate,'quick').ok);
  assert.ok(register(g,mate,'reserve').ok);
  pos(g,n);
  g.day++;
  assert.equal(register(g,n,'reserve').reason,'occupied');
  g.day++;
  assert.ok(register(g,n,'reserve').ok);
  assert.equal(Town.townLedger(g,qing).booked.slot,1);
  g.day++;
  pos(g,mate);
  assert.equal(register(g,mate,'collect').reason,'not_ready');
  pos(g,n);
  pack(g,shop.joint.cost);
  g.activeLayer='cavern';
  assert.equal(register(g,n,'collect').reason,'out_of_range');
  assert.equal(Living.nearestTownInteraction(g),null);
  g.activeLayer='surface';
  g.player.downed=true;
  assert.equal(register(g,n,'collect').reason,'out_of_range');
  g.player.downed=false;
  pos(g,{x:0,y:0});
  assert.equal(register(g,n,'collect').reason,'out_of_range');
  pos(g,n);
  assert.ok(register(g,n,'collect').ok);
  g.isHost=false;
  assert.equal(Town.serveTown(g,Town.servicePayload(g,n,'quick'),{},Living).reason,'host_only');
  assert.equal(Living.performTownRecruit(g,n).reason,'host_only');
  assert.equal(Living.performTownHeal(g,n).reason,'host_only');
  assert.equal(Living.claimTitanBounty(g,'titan_mountain_ape').reason,'host_only');
}
console.log('[PASS] Pack-only trades, released slots, failed batch rollback, expiry and movement safeguards');

// Real outgoing escrow, incoming envelope and reply. Keep distinct player and wallet objects.
{
  const h=game(), g=game(), n=person(g,qing,1), buyer=person(g,qing,0);
  const actor={playerId:'visitor',x:n.x,y:n.y,hp:80,layer:'surface'};
  let request,ack;
  h.multiplayer={connected:true,isHost:true,playerId:'owner',hostId:'owner',remotePlayers:[actor],
    sendAuthorityAction(kind,payload) { if (kind==='coop_rpc_ack') ack=copy({playerId:'owner',payload}); }};
  g.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'owner',
    sendAuthorityAction(kind,payload) { if (kind==='coop_rpc_req') request=copy({playerId:'visitor',payload}); }};
  const prepare=(who,action,titan)=>{
    pos(g,who);
    Object.assign(actor,{x:who.x,y:who.y});
    for (const peer of [g,h]) peer._netAuthority.rateBuckets.clear();
    request=ack=null;
    return register(g,who,action,titan);
  };
  const settle=(expected=true)=>{
    const owner=wallet(h), ownerPlayer=copy(h.player);
    const r=Net.handleIncomingRpcReq(h,request);
    assert.equal(r.ok,expected,r.reason||'host');
    assert.ok(ack);
    assert.equal(Net.handleIncomingRpcReq(h,request).reason,'duplicate_req');
    assert.deepEqual(wallet(h),owner);
    assert.deepEqual(h.player,ownerPlayer);
    const res=Net.handleIncomingRpcAck(g,ack);
    assert.equal(res.ok,expected,res.reason||'guest');
    const once=wallet(g);
    assert.equal(Net.handleIncomingRpcAck(g,ack).reason,'unknown_or_duplicate_ack');
    assert.deepEqual(wallet(g),once);
    assert.equal(g._netAuthority.escrow.size,0);
    return res;
  };
  const channel=getSyncChannel('town_favors');
  assert.ok(channel && getNetCommand(cmd).allowGuest);
  const sync=()=>channel.hydrateGuest(g,copy(channel.serializeHost(h)));
  pack(h,{rice:70,spirit_wine:5,tree_sap:18},{rice:90});
  pack(g,{rice:2},{rice:6});
  assert.equal(prepare(n,'quick').reason,'missing_goods');
  assert.equal(request,null);
  pack(g,{rice:4},{rice:6});
  assert.ok(prepare(n,'quick').pending);
  assert.equal(Net.cancelGuestRequests(g,'owner'),1);
  assert.equal(g.coreOverhaul.pocket.rice,4);
  assert.equal(g.coreOverhaul.stored.rice,6);
  assert.equal(g.inv.rice,10);
  assert.equal(Net.cancelGuestRequests(g,'owner'),0);
  for (const tamper of [
    a=>{a._escrowSummary=[];},a=>{a._escrowSummary[0].itemId='wood';},
    a=>{a._escrowSummary[0].quantity=5;},a=>{a._escrowSummary[0].quantity=3;},
    a=>{a._escrowSummary[0].quantity=4.1;},
  ]) {
    assert.ok(prepare(n,'quick').pending);
    tamper(request.payload.args);
    assert.equal(settle(false).reason,'escrow_mismatch');
    assert.equal(g.inv.rice,10);
    assert.equal(g.coreOverhaul.pocket.rice,4);
    assert.equal(g.coreOverhaul.stored.rice,6);
    assert.equal(Town.townLedger(h,qing).rev,0);
  }
  assert.ok(prepare(n,'quick').pending);
  actor.layer='space';
  assert.equal(settle(false).reason,'out_of_range');
  actor.layer='surface';
  assert.ok(prepare(n,'quick').pending);
  assert.equal(g.inv.rice,6);
  assert.ok(!g.coreOverhaul.pocket.rice);
  assert.equal(settle().item,'spirit_wine');
  assert.equal(g.inv.spirit_wine,1);
  assert.equal(g.coreOverhaul.pocket.spirit_wine,1);
  assert.equal(g.coreOverhaul.stored.rice,6);
  assert.equal(g.farmEconomy.ledger.find(l=>l.itemId==='spirit_wine').source,'market');
  assert.deepEqual(Town.townLedger(h,qing),Town.townLedger(g,qing));
  pack(g,Town.TOWN_STALLS[qing][0].quick.cost);
  assert.ok(prepare(buyer,'quick').pending);
  assert.equal(settle().item,'artisan_flower_honey');
  assert.ok(prepare(n,'reserve').pending);
  assert.equal(request.payload.args._escrowSummary,undefined);
  assert.equal(settle().action,'reserve');
  h.day=g.day=2;
  pack(g,Town.TOWN_STALLS[qing][1].joint.cost);
  assert.ok(prepare(n,'collect').pending);
  // Host and guest chose the same appointment. The second action must be refunded.
  pos(h,person(h,qing,1));
  pack(h,Town.TOWN_STALLS[qing][1].joint.cost);
  assert.ok(register(h,person(h,qing,1),'collect').ok);
  assert.equal(settle(false).reason,'stale_order');
  assert.equal(g.inv.artisan_aged_wine,undefined);
  assert.equal(g.coreOverhaul.pocket.spirit_wine,1);
  assert.equal(g.coreOverhaul.pocket.rice,3);
  assert.equal(g.coreOverhaul.pocket.artisan_flower_honey,1);
  sync();
  const leader=person(g,qing,-1);
  assert.ok(prepare(leader,'hire').pending);
  assert.equal(request.payload.args._escrowSummary[0].quantity,43);
  const hired=settle();
  assert.equal(g.inv.credits,357);
  assert.equal(h.disciples.length,1);
  assert.equal(h.disciples[0].name,hired.hired);
  assert.equal(h.disciples[0].adulthoodId,'spirit_chef');
  const smith=person(g,'ironforge_city',-1);
  assert.ok(prepare(smith,'heal').pending);
  assert.equal(request.payload.args._escrowSummary[0].quantity,15);
  assert.ok(settle().ok);
  assert.equal(g.inv.credits,342);
  assert.equal(g.player.hp,g.player.maxHp);
  assert.equal(g.player.qi,g.player.maxQi);
  assert.equal(g.player.bleeding+g.player.infected,0);
  const monster='titan_mountain_ape';
  h.stats.titansDefeated={[monster]:true};
  sync();
  assert.equal(g.stats.titansDefeated[monster],true);
  assert.ok(prepare(smith,'bounty',monster).pending);
  assert.equal(settle().credits,1600);
  assert.equal(g.inv.credits,1942);
  assert.equal(g.stats.titanBountiesClaimed[monster],true);
  assert.ok(prepare(leader,'bounty',monster).pending);
  assert.equal(settle(false).reason,'bounty_unavailable');
  assert.equal(g.inv.credits,1942);
  pack(g,{rice:4});
  assert.ok(prepare(n,'quick').pending);
  assert.ok(settle().ok);
  sync();
  g._coopSaveIsolated=true;
  g._isCoopIsolatedWorld=true;
  g.multiplayer.isHost=true;
  g.multiplayer.hostId='visitor';
  assert.equal(register(g,n,'quick').reason,'sold_out');
  assert.equal(Town.townLedger(g,qing).trade.career,'spirit_chef');
  // Local production still gets its own batch numbers after receiving a remote batch.
  for (let i=0;i<4;i++) assert.ok(Farm.recordProduction(g,{itemId:'rice',quantity:1,source:'farm'}).ok);
  assert.equal(g._coopSaveIsolated,true);
}
console.log('[PASS] Cooperative actor wallets, malformed escrow rejection, race refund, recruitment, healing, one-off bounties and promotion');
