import assert from 'node:assert/strict';
import { createCavernWorld as cave, serializeWorld, hydrateWorld, getTile, markTileDirty } from '../js/world.js';
import { dispatchNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { receiveToPocket } from '../js/coreOverhaul.js';
import { initNetAuthority } from '../js/netAuthority.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { readGauge, useGauge, surveyBearing, rotateGauge } from '../js/cavernSurvey.js';
import { traceRail } from '../js/mineTram.js';
import { TILE_SIZE } from '../js/config.js';

function census(w) {
  const counts = {};
  for (let y=0; y<88; y++) for (let x=0; x<88; x++) {
    const r=getTile(w,x,y,false)?.resource;
    if (!r) continue;
    counts[r.type]=(counts[r.type]||0)+1;
    if (r.vein) assert.ok(Number.isSafeInteger(r.reserves) && r.reserves>0);
  }
  return counts;
}
const copy=w=>hydrateWorld(JSON.parse(JSON.stringify(serializeWorld(w))));
const old=cave(12838,{seamVersion:0}), w=cave(12838);
assert.equal(serializeWorld(old).seamVersion,undefined);
assert.equal(census(copy(old)).spirit_ore,476);
assert.deepEqual(census(copy(w)),{stone:1570,iron_ore:73,copper_ore:88,coal:54,spirit_ore:31});
const spread=[];
for (let i=0; i<64; i++) {
  const c=cave(12838+104729*i), stats=census(c);
  for (const [dx,dy,type] of [[-4,3,'iron_ore'],[4,3,'copper_ore'],[0,5,'coal']]) {
    const r=getTile(c,c.spawnX+dx,c.spawnY+dy,false).resource;
    assert.equal(r.type,type);
    assert.equal(r.reserves,33);
    const track=traceRail(c,c.spawnX+dx,c.spawnY+dy);
    assert.equal(track.length,Math.abs(dx)+Math.abs(dy),'reachable starter '+type+' on seed '+c.seed);
    assert.ok(stats[type]>=1);
  }
  assert.ok(stats.spirit_ore>=8 && stats.spirit_ore<125);
  spread.push(stats.spirit_ore);
}
const again=copy(w);
for (let y=-85;y<-60;y++) for(let x=-18;x<0;x++) {
  assert.deepEqual(getTile(w,x,y,true).resource,getTile(again,x,y,true).resource);
}
const game=(c,isHost=true)=>{
  const g={activeLayer:'cavern', isHost, worlds:{cavern:c}, inv:{},day:1,
    player:{x:(c.spawnX+.5)*TILE_SIZE,y:(c.spawnY+.5)*TILE_SIZE,hp:100}};
  initNetAuthority(g);
  return g;
};
const g=game(w,false);
g.multiplayer={connected:true,isHost:false};
const locate=id=>dispatchNetCommand(g,'survey:locate',{id});
assert.equal(locate('iron_ore').reason,'need_wire');
assert.equal(receiveToPocket(g,'copper',3).acceptedQty,3);
g.activeLayer='surface';
assert.equal(locate('iron_ore').reason,'not_in_mine');
g.activeLayer='cavern';
assert.equal(locate('coal').reason,'wrong_sample');
const n=w.chunks.size;
const pos={...g.player};
g.player.x=-1e6;
assert.equal(locate('iron_ore').reason,'empty');
assert.equal(w.chunks.size,n);
assert.equal(g.inv.copper,3);
g.player=pos;
assert.equal(useGauge(g,'iron_ore').ok,true);
assert.equal(locate('iron_ore').reason,'recorded');
assert.equal(surveyBearing(g).amount,33);
useGauge(g,'iron_ore');
assert.equal(surveyBearing(g),null);
useGauge(g,'iron_ore');
assert.equal(g.inv.copper,2);
rotateGauge(g);
assert.equal(useGauge(g,'copper_ore').ok,true);
assert.equal(g.inv.copper,1);
const restored=game(copy(w));
hydrateExtensions(restored,JSON.parse(JSON.stringify(serializeExtensions(g))));
assert.deepEqual(readGauge(g),readGauge(restored));
const {tx,ty}=surveyBearing(g);
getTile(w,tx,ty).resource=null;
markTileDirty(w,tx,ty);
assert.equal(surveyBearing(g),null);
assert.equal(getTile(copy(w),tx,ty).resource,null);
const ch=getSyncChannel('cavern_geology');
const trial=w._trials={sentinel:true};
ch.hydrateGuest(g,ch.serializeHost(game(old)));
assert.equal(g.worlds.cavern.seamVersion,0);
assert.equal(g.worlds.cavern._trials,trial);
assert.equal(getTile(g.worlds.cavern,tx,ty).resource,null);
assert.equal(census(g.worlds.cavern).spirit_ore,476);
assert.equal(readGauge(g).id,'copper_ore');
const legacy=g.worlds.cavern;
ch.hydrateGuest(g,{version:'1'});
assert.equal(g.worlds.cavern,legacy);
ch.hydrateGuest(restored,{version:0});
assert.equal(restored.worlds.cavern.seamVersion,1);
ch.hydrateGuest(g,{version:1});
assert.equal(census(g.worlds.cavern).spirit_ore,31);
assert.equal(getTile(g.worlds.cavern,tx,ty).resource,null);
console.log('[PASS] 64 cave seeds, starters, old saves, survey, paid actor, guest layer, spent veins, spirit range',Math.min(...spread),Math.max(...spread));
