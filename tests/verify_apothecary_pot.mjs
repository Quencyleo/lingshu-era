// 四象配伍。检查已悟丹方、行军扣料、真实批次、客机托管与一次性回执。
import assert from 'node:assert/strict';
import { ITEMS, TILE_SIZE } from '../js/config.js';
import { initNetAuthority, handleIncomingRpcReq, handleIncomingRpcAck } from '../js/netAuthority.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { ensureEconomyState } from '../js/farmEconomy.js';
import { ensureCoreOverhaulState, reconcilePocketAndStorage, getPocketUsage } from '../js/coreOverhaul.js';
import { cauldronStock, suggestKnownFormula } from '../js/recipeBook.js';
import { ALCHEMY_INGREDIENT_TAGS as tags, ALCHEMY_POT_FORMULAS as formulas, ensureSandboxFusionState,
  evaluateAlchemyPot, planAlchemyPot, brewAlchemyPot } from '../js/sandboxFusion.js';

const xy=t=>(t+.5)*TILE_SIZE;
const copy=obj=>JSON.parse(JSON.stringify(obj));
const levels=(g,id)=>[g.inv[id]||0,g.coreOverhaul.pocket[id]||0,g.coreOverhaul.stored[id]||0];
const wallet=g=>copy({i:g.inv,p:g.coreOverhaul.pocket,s:g.coreOverhaul.stored,l:g.farmEconomy.ledger});
const near=g=>Object.assign(g.player,{x:xy(44),y:xy(44)});
const slots=['rice','lingzhi','rice','lingzhi'];
function game(bag={},inv={rice:6,lingzhi:5}) {
  const surface={spawnX:44,spawnY:44};
  const g={day:2,elapsed:2,inv:{...inv},activeLayer:'surface',worlds:{surface},stats:{},power:{},player:{x:xy(60),y:xy(60),sanity:65},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;}, syncBackpack(){},toast(){},audio:{play(){}},
  };
  ensureCoreOverhaulState(g);
  Object.assign(g.coreOverhaul.pocket,bag);
  reconcilePocketAndStorage(g);
  ensureEconomyState(g);
  ensureSandboxFusionState(g);
  initNetAuthority(g);
  return g;
}
const brew=(g,slotItemIds=slots)=>dispatchNetCommand(g,'fusion:brew_alchemy',{slotItemIds});

{
  const g=game({rice:3,lingzhi:1});
  assert.equal(cauldronStock(g).counts.rice,3);
  assert.equal(cauldronStock(g).counts.lingzhi,1);
  const before=wallet(g);
  assert.equal(brew(g).missing,'lingzhi');
  assert.deepEqual(wallet(g),before);
  assert.equal(g.sandboxFusion.stats.potCrafts||0,0);
  near(g);
  assert.equal(cauldronStock(g).counts.rice,6);
  assert.equal(planAlchemyPot(g,slots).field,false);
  assert.equal(brew(g).ok,true);
  assert.deepEqual(levels(g,'rice'),[4,3,1]);
  assert.deepEqual(levels(g,'lingzhi'),[3,1,2]);
  assert.deepEqual(levels(g,'spirit_wine'),[2,0,2]);
  assert.equal(g.player.sanity,77);
  assert.equal(g.inv.science,15);
  assert.equal(brew(g).ok,true);
  assert.deepEqual(levels(g,'rice'),[2,2,0]);
  assert.deepEqual(levels(g,'lingzhi'),[1,1,0]);
  assert.deepEqual(levels(g,'spirit_wine'),[4,0,4]);
  assert.equal(g.player.sanity,77);
  assert.equal(g.inv.science,15);
}
{
  const g=game({rice:3,lingzhi:2});
  assert.equal(brew(g).ok,true);
  assert.deepEqual(levels(g,'rice'),[4,1,3]);
  assert.deepEqual(levels(g,'lingzhi'),[3,0,3]);
  assert.deepEqual(levels(g,'spirit_wine'),[2,2,0]);
  assert.equal(g.farmEconomy.ledger.filter(b=>b.itemId==='spirit_wine'&&b.source==='crafted').reduce((n,b)=>n+b.quantity,0),2);
  const before=wallet(g);
  assert.equal(brew(g).ok,false);
  assert.deepEqual(wallet(g),before);
  const m=game({rice:2,lingzhi:2});
  m.inv.spirit_wine=Number.MAX_SAFE_INTEGER;
  reconcilePocketAndStorage(m);
  const frozen=wallet(m);
  assert.equal(brew(m).ok,false);
  assert.deepEqual(wallet(m),frozen);
  m.isHost=false;
  assert.equal(brewAlchemyPot(m,slots).reason,'host_only');
  assert.deepEqual(wallet(m),frozen);
}
{
  const max=getPocketUsage(game()).maxSlots;
  const bag={rice:3,lingzhi:3};
  for(const id of Object.keys(ITEMS)) {
    if(Object.keys(bag).length===max) break;
    if(ITEMS[id].cat!=='currency' && !['rice','lingzhi','spirit_wine'].includes(id)) bag[id]=1;
  }
  const g=game(bag,bag);
  const before=wallet(g);
  assert.equal(brew(g).reason,'slots_full');
  assert.deepEqual(wallet(g),before);
  g.coreOverhaul.pocket.rice=2;
  assert.equal(brew(g).ok,true);
  assert.deepEqual(levels(g,'rice'),[1,0,1]);
  assert.deepEqual(levels(g,'spirit_wine'),[2,2,0]);
}
console.log('[PASS] Field costs, in-range warehouse, freed pouch slots, no minting on rejected orders');

{
  const g=game({},Object.fromEntries(Object.keys(tags).map(id=>[id,4])));
  near(g);
  const before=wallet(g), best=new Map(), ids=Object.keys(tags), slots=[];
  function visit(i,value) {
    if(slots.length===4) {
      const key=evaluateAlchemyPot(slots).formula.id;
      best.set(key,Math.min(best.get(key)??Infinity,value));
      return;
    }
    for(let j=i;j<ids.length;j++) {
      slots.push(ids[j]);
      visit(j,value+ITEMS[ids[j]].price);
      slots.pop();
    }
  }
  visit(0,0);
  for(const f of formulas) {
    assert.equal(suggestKnownFormula(g,f.id),null);
    g.sandboxFusion.discoveredPotFormulas.push(f.id);
    const suggested=suggestKnownFormula(g,f.id);
    assert.equal(evaluateAlchemyPot(suggested).formula.id,f.id);
    assert.equal(suggested.reduce((sum,id)=>sum+ITEMS[id].price,0),best.get(f.id));
  }
  assert.deepEqual(wallet(g),before);
  g.player.x=xy(60);
  assert.equal(suggestKnownFormula(g,formulas[0].id),null);
}
console.log('[PASS] All '+formulas.length+' learned formulas use the cheapest eligible four-ingredient combination, no implicit spend');

{
  const host=game({rice:1},{rice:40,lingzhi:15,spirit_wine:2});
  const guest=game({rice:2,lingzhi:2});
  const actor={playerId:'visit',x:guest.player.x,y:guest.player.y,hp:100,layer:'surface'};
  let req,ack;
  host.multiplayer={connected:true,isHost:true,playerId:'host',hostId:'host',remotePlayers:[actor],
    sendAuthorityAction(kind,payload){if(kind==='coop_rpc_ack') ack=copy({playerId:'host',payload});}};
  guest.multiplayer={connected:true,isHost:false,playerId:'visit',hostId:'host',
    sendAuthorityAction(kind,payload){if(kind==='coop_rpc_req') req=copy({playerId:'visit',payload});}};
  const fire=()=>{
    req=ack=null;
    for(const peer of [guest,host]) peer._netAuthority.rateBuckets.clear();
    return brew(guest);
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
  assert.ok(fire().pending);
  req.payload.args._escrowSummary[0].quantity--;
  settle(false);
  assert.deepEqual(wallet(guest),guestWallet);
  assert.ok(fire().pending);
  assert.deepEqual(levels(guest,'rice'),[4,0,4]);
  assert.deepEqual(levels(guest,'lingzhi'),[3,0,3]);
  near(guest);
  settle(true);
  assert.deepEqual(levels(guest,'spirit_wine'),[2,2,0]);
  assert.equal(guest.inv.science,15);
  assert.equal(guest.player.sanity,77);
  guest.player.x=xy(65);
  assert.equal(fire().ok,false);
  assert.equal(req,null);
  near(guest);
  assert.equal(fire().pending,true);
  guest.player.x=xy(65);
  settle(true);
  assert.deepEqual(levels(guest,'spirit_wine'),[4,2,2]);
  assert.equal(guest.inv.science,15);
  assert.equal(guest.player.sanity,77);
}
console.log('[PASS] Real coop escrow, client-side capacity, refund, once-only grants and location fixed at dispatch');
