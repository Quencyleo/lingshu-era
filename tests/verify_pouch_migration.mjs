import assert from 'node:assert/strict';
import * as Core from '../js/coreOverhaul.js';
import {ITEMS} from '../js/config.js';
import {dispatchNetCommand} from '../js/coreRegistry.js';
import {scene} from './duelFixture.mjs';

const copy=value=>JSON.parse(JSON.stringify(value));
function recover(tier,pocket,stored={}) {
  const g=scene('wood_sword',0);
  const notes=[];
  g.addLog=msg=>notes.push(msg);
  g.inv={credits:127, ...stored};
  for (const [id,n] of Object.entries(pocket)) g.inv[id]=(g.inv[id]||0)+n;
  const before=copy(g.inv);
  const load=data=>Core.hydrateCoreOverhaul(g,copy(data));
  load({pouchTier:tier,pocket,stored});
  const first=copy(Core.serializeCoreOverhaul(g));
  load(first);
  assert.deepEqual(copy(Core.serializeCoreOverhaul(g)),first);
  assert.deepEqual(g.inv,before);
  for(const [id,n] of Object.entries(before)) {
    if(ITEMS[id].cat==='currency') continue;
    assert.equal((first.pocket[id]||0)+(first.stored[id]||0),n,id);
  }
  return {g,notes,usage:Core.getPocketUsage(g),...first};
}

const caps=[[16,180],[20,240],[28,480],[36,860]];
for (const [tier,[slots,units]] of caps.entries()) {
  const {usage,notes}=recover(tier,{wood:units-2,bandage:2});
  assert.deepEqual([usage.maxSlots,usage.maxUnits],[slots,units]);
  assert.equal(usage.usedUnits,units);
  assert.equal(notes.length,0);
  assert(usage.pouchDef.desc.includes(slots+(tier?' 格':' 种')) && usage.pouchDef.desc.includes(units+' 件'));
}
console.log('[PASS] Four matching pouch sizes, current saves and exact capacity');

for(const [tier,oldCapacity,oldSlots] of [[1,480,24],[2,640,30]]) {
  const [slots,capacity]=caps[tier];
  const {g,notes,pocket,stored,usage}=recover(tier,{wood:oldCapacity-27,bandage:2,ration:5,ammo:20},{stone:260});
  assert.equal(notes.length,1);
  assert.equal(usage.usedUnits,capacity);
  assert.deepEqual(pocket,{wood:capacity-27,bandage:2,ration:5,ammo:20});
  assert.deepEqual(stored,{wood:oldCapacity-capacity,stone:260});
  assert.equal(Core.storageRoom(g),0);
  assert.equal(Core.accessibleUnits(g,'wood'),capacity-27);
  assert.equal(Core.accessibleUnits(g,'stone'),0);
  assert.equal(dispatchNetCommand(g,'pouch:deposit',{}).reason,'too_far');
  g.player.x=(g.worlds.surface.spawnX+.5)*32;
  g.player.y=(g.worlds.surface.spawnY+.5)*32;
  assert.equal(dispatchNetCommand(g,'pouch:deposit',{}).reason,'warehouse_full');
  assert.equal(Core.accessibleUnits(g,'wood'),oldCapacity-27);
  assert.equal(Core.accessibleUnits(g,'stone'),260);
  assert(Core.consumeFieldUnits(g,'stone',260));
  assert.equal(Core.storageRoom(g),260-(oldCapacity-capacity));
  const ids=Object.keys(ITEMS).filter(id=>!['currency','med','pill','food'].includes(ITEMS[id].cat) && !['ammo','tranq_dart'].includes(id)).slice(0,oldSlots-3);
  const stacked=recover(tier,{...Object.fromEntries(ids.map(id=>[id,1])),bandage:2,ration:3,ammo:5});
  assert.equal(stacked.usage.usedSlots,slots);
  assert.equal(stacked.notes.length,1);
  assert.equal(Object.keys(stacked.stored).length,oldSlots-slots);
  for (const k of ['bandage','ration','ammo']) assert(stacked.pocket[k]);
  assert.equal(Core.canPocketAccept(stacked.g,Object.keys(stacked.stored)[0],1).reason,'slots_full');
  assert.equal(Core.canPocketAccept(stacked.g,'ammo',1).acceptedQty,1);
}
console.log('[PASS] Legacy 24/480 and 30/640 cargo survives overflow, prioritizes supplies and logs only once');
