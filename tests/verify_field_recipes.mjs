import assert from 'node:assert/strict';
import { ITEMS, TILE_SIZE } from '../js/config.js';
import { initNetAuthority, handleIncomingRpcReq, handleIncomingRpcAck } from '../js/netAuthority.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { ensureEconomyState } from '../js/farmEconomy.js';
import { ensureCoreOverhaulState, reconcilePocketAndStorage, getPocketUsage } from '../js/coreOverhaul.js';
import {RECIPES} from '../js/config.js';
import {getWarehouseCapacity,receiveToPocket,moveCargo} from '../js/coreOverhaul.js';
import {ensureSandboxFusionState,craftRecipe,recipePreview,addWorkBill,getWorkBillStatus,updateSandboxFusion} from '../js/sandboxFusion.js';
const hay='craft_hay_bundle';
const ammo='craft_ammo';
const make=(g,id=hay,qty=12)=>dispatchNetCommand(g,'fusion:craft',{recipeId:id,qty});
const craft=(g,id=hay,qty=12)=>craftRecipe(g,id,qty);
const recipe=id=>RECIPES.find(r=>r.id===id);
const xy=t=>(t+.5)*TILE_SIZE;
const copy=obj=>JSON.parse(JSON.stringify(obj));
const levels=(g,id)=>[g.inv[id]||0,g.coreOverhaul.pocket[id]||0,g.coreOverhaul.stored[id]||0];
const wallet=g=>copy({i:g.inv,p:g.coreOverhaul.pocket,s:g.coreOverhaul.stored,l:g.farmEconomy.ledger});
const near=g=>Object.assign(g.player,{x:xy(44),y:xy(44)});
function game(bag={rice:12,wood:12},stock={rice:3,wood:257}){
  const inv={...stock};
  for(const [k,n] of Object.entries(bag)) inv[k]=(inv[k]||0)+n;
  const surface={spawnX:44,spawnY:44};
  const g={day:2,elapsed:2,inv,activeLayer:'surface',worlds:{surface},stats:{},power:{},player:{x:xy(61),y:xy(44),sanity:65},
    hasTech(){return true;},addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    syncBackpack(){reconcilePocketAndStorage(this);},toast(){},audio:{play(){}},
  };
  ensureCoreOverhaulState(g);
  Object.assign(g.coreOverhaul.pocket,bag);
  reconcilePocketAndStorage(g);
  ensureEconomyState(g);
  ensureSandboxFusionState(g);
  initNetAuthority(g);
  return g;
}

{
  const g=game();
  assert.equal(getWarehouseCapacity(g).usedUnits,260);
  assert.equal(recipePreview(g).maxBatch(recipe(hay)),12);
  assert.ok(make(g).ok);
  assert.deepEqual(levels(g,'wood'),[257,0,257]);
  assert.deepEqual(levels(g,'rice'),[3,0,3]);
  assert.deepEqual(levels(g,'hay_bundle'),[24,24,0]);
  assert.equal(getWarehouseCapacity(g).usedUnits,260);
  assert.equal(g.stats.craftsDone,12);
  const held=wallet(g);
  assert.equal(craft(g,hay,1).reason,'insufficient_stock');
  assert.deepEqual(wallet(g),held);
  assert.equal(recipePreview(g).maxBatch(recipe(hay)),0);
  near(g);
  assert.equal(recipePreview(g).maxBatch(recipe(hay)),3);
  assert.ok(craft(g,hay,3).ok);
  assert.deepEqual(levels(g,'hay_bundle'),[30,24,6]);
  assert.equal(getWarehouseCapacity(g).usedUnits,260);
}
{
  const g=game();
  near(g);
  const before=wallet(g);
  assert.equal(make(g).reason,'warehouse_full');
  assert.deepEqual(wallet(g),before);
  assert.equal(recipePreview(g).maxBatch(recipe(hay)),3);
}
{
  const g=game({iron:4,copper:4,coal:2,stone:155},{wood:260});
  const before=wallet(g);
  assert.equal(craft(g,ammo,2).reason,'weight_full');
  assert.deepEqual(wallet(g),before);
  assert.equal(recipePreview(g).maxBatch(recipe(ammo)),1);
  assert.ok(craft(g,ammo,1).ok);
  assert.equal(getPocketUsage(g).usedUnits,180);
  assert.deepEqual(levels(g,'ammo'),[20,20,0]);
}
{
  const pack={rice:2,wood:2};
  for(const id of Object.keys(ITEMS).filter(k=>ITEMS[k].cat!=='currency'&&!['rice','wood','hay_bundle'].includes(k)).slice(0,14)) pack[id]=1;
  const g=game(pack,{});
  const before=wallet(g);
  assert.equal(craft(g,hay,1).reason,'slots_full');
  assert.deepEqual(wallet(g),before);
  assert.ok(craft(g,hay,2).ok);
  assert.equal(getPocketUsage(g).usedSlots,15);
}
console.log('[PASS] Full remote store, local spending, batch limits, weight, released slots and rollback');

{
  const host=game({rice:1},{wood:260});
  const guest=game();
  const actor={playerId:'visit',x:guest.player.x,y:guest.player.y,hp:100,layer:'surface'};
  let req,ack;
  host.multiplayer={connected:true,isHost:true,playerId:'host',hostId:'host',remotePlayers:[actor],
    sendAuthorityAction(kind,payload){if(kind==='coop_rpc_ack') ack=copy({playerId:'host',payload});}};
  guest.multiplayer={connected:true,isHost:false,playerId:'visit',hostId:'host',
    sendAuthorityAction(kind,payload){if(kind==='coop_rpc_req') req=copy({playerId:'visit',payload});}};
  const fire=()=>{
    req=ack=null;
    for(const peer of [guest,host]) peer._netAuthority.rateBuckets.clear();
    return make(guest);
  };
  const hostWallet=wallet(host), guestWallet=wallet(guest);
  const settle=ok=>{
    assert.equal(handleIncomingRpcReq(host,req).ok,ok);
    assert.equal(handleIncomingRpcReq(host,req).reason,'duplicate_req');
    assert.deepEqual(wallet(host),hostWallet);
    assert.equal(host.player.sanity,65);
    assert.equal(handleIncomingRpcAck(guest,ack).ok,ok);
    const once=wallet(guest);
    assert.equal(handleIncomingRpcAck(guest,ack).reason,'unknown_or_duplicate_ack');
    assert.deepEqual(wallet(guest),once);
    assert.equal(guest._netAuthority.escrow.size,0);
  };
  assert.equal(craft(guest).reason,'host_only');
  assert.ok(fire().pending);
  req.payload.args._escrowSummary[0].quantity--;
  settle(false);
  assert.deepEqual(wallet(guest),guestWallet);
  assert.ok(fire().pending);
  assert.deepEqual(levels(guest,'rice'),[3,0,3]);
  guest._netAuthority.rateBuckets.clear();
  assert.equal(make(guest).reason,'craft_pending');
  near(guest);
  settle(true);
  assert.equal(guest.inv.science,10);
  assert.deepEqual(levels(guest,'hay_bundle'),[24,24,0]);
  assert.equal(getWarehouseCapacity(guest).usedUnits,260);
  guest.player.x=xy(61);
  assert.equal(fire().ok,false);
  assert.equal(req,null);
}
console.log('[PASS] Guest escrow, altered lot rejection, refund, host isolation, dispatch location and duplicate acknowledgements');

for (const local of [false,true]) for (const ok of [false,true]) {
  const g=game({wood:12,rice:12,stone:1},{wood:248,rice:12});
  if(local) near(g);
  g.multiplayer={connected:true,isHost:false,playerId:'visit',hostId:'host',sendAuthorityAction(){}};
  const cmd=make(g);
  assert(cmd.pending);
  if(local) {
    assert.equal(moveCargo(g,{itemId:'stone',direction:'to_warehouse',qty:1}).ok,false);
  } else {
    assert.equal(receiveToPocket(g,'stone',180).acceptedQty,131);
  }
  const mult=local?1:2;
  const payload={reqId:cmd.reqId,cmdId:'fusion:craft',ok,result:{ok,outMult:mult}};
  if (ok) payload.grantItems=[{itemId:'hay_bundle',quantity:24*mult,source:'crafted'}];
  assert.equal(handleIncomingRpcAck(g,{playerId:'host',payload}).ok,ok);
  assert.equal(getPocketUsage(g).craftPending,false);
  assert.equal(getWarehouseCapacity(g).usedUnits,260);
  assert.equal(getPocketUsage(g).usedUnits,local ? 25:ok?180:156);
  assert.equal(g.inv.hay_bundle||0,ok?24*mult:0);
}
{
  const bag={wood:12,rice:12};
  for (const id of Object.keys(ITEMS).filter(id=>ITEMS[id].cat!=='currency' && !['wood','rice','stone','hay_bundle'].includes(id)).slice(0,14)) bag[id]=1;
  const g=game(bag,{wood:260});
  g.multiplayer={connected:true,isHost:false,playerId:'visit',hostId:'host',sendAuthorityAction(){}};
  const cmd=make(g);
  assert(cmd.pending);
  assert.equal(receiveToPocket(g,'stone',1).reason,'slots_full');
  handleIncomingRpcAck(g,{playerId:'host',payload:{reqId:cmd.reqId,cmdId:'fusion:craft',ok:false}});
  assert.deepEqual({...g.coreOverhaul.pocket},bag);
  assert.equal(getWarehouseCapacity(g).usedUnits,260);
}
{
  const g=game({wood:12,rice:12},{wood:6,rice:6});
  near(g);
  const before=wallet(g);
  g.multiplayer={connected:true,isHost:false,playerId:'visit',hostId:'host',sendAuthorityAction(){}};
  const cmd=make(g);
  assert(cmd.pending);
  handleIncomingRpcAck(g,{playerId:'host',payload:{reqId:cmd.reqId,cmdId:'fusion:craft',ok:false}});
  assert.deepEqual(wallet(g),before);
}
console.log('[PASS] Space for a late delivery or a refund survives pickup and deposit attempts');

{
  const g=game({iron:2,coal:1,copper:2},{wood:255,iron:2,copper:2,coal:1});
  g.disciples=[{id:'smith',hp:80,maxHp:80}];
  Object.assign(g.worlds.surface,{width:1,height:1,tiles:[[{x:0,y:0,building:{id:'furnace',hp:80}}]],
    _buildingCoords:new Set(['0,0'])});
  const order=addWorkBill(g,ammo,{mode:'count',target:1});
  assert.ok(order.ok);
  assert.equal(getWorkBillStatus(g,order.bill).state,'warehouse_full');
  updateSandboxFusion(g,5);
  assert.equal(order.bill.remaining,1);
  assert.deepEqual(levels(g,'iron'),[4,2,2]);
  g.inv.wood-=15;
  updateSandboxFusion(g,5);
  assert.equal(order.bill.remaining,0);
  assert.deepEqual(levels(g,'iron'),[2,2,0]);
  assert.deepEqual(levels(g,'ammo'),[20,0,20]);
  assert.equal(getWarehouseCapacity(g).usedUnits,260);
}
console.log('[PASS] Remote workshop waits for space, then spends only stock and preserves the travelling pouch');
