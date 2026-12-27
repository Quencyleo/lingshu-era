import assert from 'node:assert/strict';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import * as Net from '../js/netAuthority.js';
import { getPocketUsage, receiveToPocket } from '../js/coreOverhaul.js';

function player(isHost) {
  const sent=[];
  const g={
    player:{x:64,y:64},activeLayer:'surface',inv:{},lootDrops:[],day:1,
    multiplayer:{connected:true,playerId:isHost?'h':'g',isHost,hostId:'h',
      sendAuthorityAction(type,payload) {sent.push([type,payload]);return true;}},
    sent,showReceipt(d,n){this.received=(this.received||0)+n;},
  };
  Net.initNetAuthority(g);
  return g;
}
const host=player(true),guest=player(false);
const at={itemId:'scrap',qty:4,layer:'surface',x:70,y:60,pickupDelay:.94};
const publish=(g,a=at)=>dispatchNetCommand(g,'combat:publish',a);
assert.equal(publish(guest).reason,'host_only');
assert.deepEqual(guest.sent,[]);
assert.equal(publish({...host,isHost:false}).reason,'host_only');
for (const bad of [{qty:-1},{qty:1.5},{qty:10000},{x:NaN},{y:3e6},{layer:'realm'},{itemId:'credits'},{itemId:'constructor'},{itemId:'not_in_catalogue'}]){
  assert.equal(publish(host,{...at,...bad}).ok,false);
}
assert.equal(host.sent.length,0);
const find=(g,k)=>g._netAuthority.activeDrops.get(k);
const id=publish(host).dropId;
assert.ok(id);
const msg=host.sent.find(([type])=>type==='coop_drop_spawn')[1];
assert.equal(msg.dropId,id);
assert.equal(msg.itemId,'scrap');
assert.equal(msg.meta.delay,940);
assert.equal(Net.handleCoopDropSpawn(guest,{playerId:'h',payload:msg}).ok,true);
assert.equal(find(guest,id).qty,4);
assert.equal(Net.canClaimCombatDrop(guest,find(guest,id),find(guest,id).ts+939).reason,'dropping');
assert.equal(Net.canClaimCombatDrop(guest,find(guest,id),find(guest,id).ts+940).ok,true);
guest.activeLayer='cavern';
assert.equal(Net.requestClaimCoopDrop(guest,id).reason,'layer_mismatch');
guest.activeLayer='surface';
guest.player.x=200;
assert.equal(Net.requestClaimCoopDrop(guest,id).reason,'out_of_range');
guest.player.x=64;
for(const g of [host,guest]){
  find(g,id).ts-=1500;
  assert.equal(Net.requestClaimCoopDrop(g,id).pending,true);
  assert.equal(g.inv.scrap,undefined);
}
const ack={dropId:id,winnerPlayerId:'g',drop:msg,accepted:true};
assert.equal(Net.handleCoopDropClaimAck(host,ack).granted,false);
assert.equal(Net.handleCoopDropClaimAck(guest,ack).granted,true);
assert.equal(Net.handleCoopDropClaimAck(guest,ack).granted,false);
assert.equal(Net.handleCoopDropSpawn(guest,msg).ok,false);
assert.equal(guest.inv.scrap,4);
assert.equal(guest.received,4);
assert.equal(getPocketUsage(guest).usedUnits,4);
assert.equal(host.inv.scrap,undefined);
assert.equal(find(host,id),undefined);
assert.equal(find(guest,id),undefined);

const id2=publish(host).dropId;
const parcel=find(host,id2);
parcel.ts-=1500;
assert.equal(Net.requestClaimCoopDrop(host,id2).pending,true);
const capacity=getPocketUsage(host).maxUnits;
assert.equal(receiveToPocket(host,'wood',capacity-1).acceptedQty,capacity-1);
assert.equal(Net.canClaimCombatDrop(host,parcel).reason,'pack_full');
const full={dropId:id2,accepted:true,winnerPlayerId:'h',drop:parcel};
assert.equal(Net.handleCoopDropClaimAck(host,full).granted,true);
assert.equal(Net.handleCoopDropClaimAck(host,full).granted,false);
assert.equal(host.inv.scrap,1);
assert.equal(host.lootDrops.filter(d=>d.itemId==='scrap').reduce((n,d)=>n+d.qty,0),3);
assert.equal(getPocketUsage(host).usedUnits,capacity);
host.multiplayer.sendAuthorityAction=()=>false;
assert.equal(publish(host).reason,'send_failed');
assert.equal(host._netAuthority.activeDrops.size,0);
console.log('[PASS] 双端战利品发布、落地、跨层、抢拾裁决、背包溢出及重放');
