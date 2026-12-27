import assert from 'node:assert/strict';
import { scene, foe, tick, X,Y } from './duelFixture.mjs';
import * as Entities from '../js/entities.js';

function drill(id) {
  const g=scene(id,0);
  g.mouse={worldX:X+160,worldY:Y,down:false};
  return g;
}
const fixed=Math.random;
Math.random=()=>.73;

import { FIELD_ACTS } from '../js/duelField.js';
import { getActiveBossTelegraphs } from '../js/bossPatterns.js';
import { buildFullBestiaryEntries } from '../js/visualUiCodex.js';
import * as Duel from '../js/duel.js';
import * as Net from '../js/netAuthority.js';
function trial(id,x=180,y=0) {
  let g=drill('horn_longbow');g.noiseLevel=2;g.player.qi=200;
  let e=Entities.createEnemy(id,X+x,Y+y,1); e.aggro=true; g.enemies.surface.push(e);
  return [g,e];
}
const copy=v=>JSON.parse(JSON.stringify(v));
function step(g,fps=60) {tick(g,1/fps,fps);}
function prime(g,e,fps=60) {
  for (let f=0;f<fps*6 && !e._tell;f++) step(g,fps);
  assert(e._tell,e.typeId+' tell');
  return e._tell;
}
function release(g,e,fps=60) {
  for (let f=0;f<fps*2 && e._tell;f++) step(g,fps);
  assert(!e._tell,e.typeId+' release');
}
const encounters={zombie:28,raider:158,shield_sentinel:54,qi_leech_priest:150,volatile_golem:62,shadow_splitter:128};
function pair(id,x=encounters[id]){
 const [host,e]=trial(id,x);
 const guest=drill('horn_longbow');
 guest.player.qi=host.player.qi;
 host.multiplayer={connected:true,isHost:true,hostId:'leader',playerId:'leader'};
 guest.multiplayer={connected:true,isHost:false,hostId:'leader',playerId:'guest'};
 e._techCooldown=0;
 return {host,e,guest};
}
function deliver(guest,packet){return Net.applyGuestEnemySync(guest,{playerId:'leader',payload:packet})}
function transfer(host,guest){
 const packet=copy(Net.buildEnemySyncPayload(host,{layers:['surface']}));
 deliver(guest,packet);
 return packet;
}
function packetFrames(h,g,seconds,fps=60) {
 for(let i=0;i<Math.round(seconds*fps);i++) {
   step(h,fps);step(g,fps);Net.tickGuestEnemyInterpolation(g,1/fps);
   if((i+1)%(fps/5)===0)transfer(h,g);
 }
}

try {
for(const fps of [30,60,120]) {
  for(const id of ['runner_zombie','shield_sentinel','cave_golem','zombie']) {
    const [g,e]=trial(id,190);
    tick(g,.4,fps);
    assert(Math.abs((190-(e.x-X))/.4-e.speed)<1e-6,id+' has one movement budget');
  }
  for(const id of ['raider','qi_leech_priest','frost_wraith']) {
    const [g,e]=trial(id,190);
    e._techCooldown=2;
    tick(g,.4,fps);
    assert(Math.abs(e.y-Y)>12 && Math.hypot(e.x-X,e.y-Y)>176,id+' strafes in range');
  }
  const [g,e]=trial('cave_golem',86);
  const tile=g.world.tiles[24][50];
  tile.building={id:'brick_wall',hp:400};
  step(g,fps);
  assert(e._slamTelegraph && !e._tell);
  tick(g,.8,fps);
  assert(tile.building.hp<400,'heavy breach retained');
}
console.log('[PASS] one movement budget, lateral skirmish and separate obstacle breach at 30/60/120');

const entries=buildFullBestiaryEntries(drill('horn_longbow'));
for(const [id,move] of Object.entries(FIELD_ACTS)) {
  const entry=entries.find(b=>b.id===id);
  assert.equal(entry.cast,move.cast,id);
  assert.equal(entry.behaviorLabel,move.label);
  assert.equal(entry.weakness,move.hint);
  for(const fps of [30,60,120]) {
    const [g,e]=trial(id,178);
    g.player.invuln=12;
    const wind=prime(g,e,fps);
    assert(!e._slamTelegraph && !e.chargeTelegraph,id+' single windup');
    const shown=getActiveBossTelegraphs(g);
    assert.equal(shown.length,move.flank || move.fork ? 2:1);
    assert(shown.every(p=>p.shape===move.shape && p.dmg===0 && p.visualOnly));
    const hold=[e.x,e.y];
    tick(g,.15,fps);
    assert.deepEqual([e.x,e.y],hold);
    const save=copy(g._compactEnemies([e]));
    const [restored]=g._hydrateEnemies(save);
    assert(restored._tell,id+' resumes');
    assert.equal(restored._tell.parts.length,wind.parts.length);
    assert(Math.abs(restored._tell.timer-wind.timer)<.0001);
    assert.equal(restored._tell.parts[0].layer,'surface');
    assert(Math.hypot(restored._tell.parts[0].x-wind.parts[0].x,restored._tell.parts[0].y-wind.parts[0].y)<=.72);
    g.enemies.surface=[restored];
    release(g,restored,fps);
    if (move.detonate) assert.equal(g.enemies.surface.length,0);
    else {
      const [rest]=g._hydrateEnemies(copy(g._compactEnemies([restored])));
      assert(!rest._tell && rest._recovery>0 && rest._techCooldown>0);
    }
    delete save[0].aiState.field;
    const [old]=g._hydrateEnemies(copy(save));
    assert(!old._tell && !old._burrowed && !old.primed);
    if(id==='iron_halberdier')assert.equal(old.behavior,'shield_wall');
    g.enemies.surface=[old];
    step(g,fps);
  }
}
{
  const [g,e]=trial('shadow_splitter',122);
  e._techCooldown=0;prime(g,e);
  const save=g._compactEnemies([e]);
  for(const invalid of [[1,0,1000000,'surface'],[.5,5,136,'surface'],[.25,1,132,'other'],['1',1,1,'surface']]) {
    save[0].aiState.field.cast=invalid;
    assert(!g._hydrateEnemies(save)[0]._tell);
  }
}
console.log('[PASS] sixteen naturally triggered attacks, bestiary, fixed geometry, active and legacy saves');

for(const fps of [30,60,120]) {
  for(const [id,d] of Object.entries(encounters)) {
    for(const block of [false,true]) {
      if(block && id==='zombie') continue;
      const [g,e]=trial(id,d);
      e._techCooldown=0;prime(g,e,fps);
      const tile=g.world.tiles[24][49];
      if (block) tile.building={id:'brick_wall',hp:120};
      else if (id==='shadow_splitter') g.player.x=e.x-8;
      else g.player.y+=120;
      release(g,e,fps);
      if (id==='raider') {
        assert.equal(g.projectiles.length,1);
        tick(g,.54,fps);
        if (block) assert(tile.building.hp<120);
      }
      assert.equal(g.player.hp,1000,id+' avoided');
      assert.equal(g.player.qi,200);
    }
  }
}
{
  const [g,e]=trial('shield_sentinel',52);
  e._techCooldown=0;e.shieldUp=true;e.shieldCycle=.2;
  prime(g,e);assert(!e.shieldUp);
  release(g,e);tick(g,.72);
  assert(!e.shieldUp && e._recovery>0);
}
for(const pool of [0,3,14,200]) {
  const [g,e]=trial('qi_leech_priest',150);
  g.player.qi=pool;
  const allies=[foe(g,152,18),foe(g,159,24),foe(g,176,32),foe(g,152,260)];
  for(const [i,a] of allies.entries()) {a.maxHp=100;a.hp=[94,32,65,3][i];}
  e._techCooldown=0;prime(g,e);release(g,e);
  const spent=Math.min(14,pool);
  assert.equal(g.player.qi,pool-spent);
  assert.deepEqual(allies.map(a=>a.hp),[94,32+2*spent,65,3]);
  assert.deepEqual(allies.map(a=>a.shieldHp),[0,3*spent,3*spent,0]);
}
{
  const [g,e]=trial('volatile_golem',65);
  const ally=foe(g,95);
  const before=ally.hp;
  prime(g,e);
  e.kbVx=900;release(g,e);
  assert.equal(e.x,X+65);
  assert(ally.hp<before && g.player.hp<1000);
}
console.log('[PASS] melee, shield opening, cross blades, walls, stationary detonation and paid healing');

for(const id of ['volatile_golem','shadow_splitter','qi_leech_priest']) {
  const [g,e]=trial(id,encounters[id]);
  e._techCooldown=0;prime(g,e);e._tell.timer=.2;
  Entities.damageEnemy(g,e,20,'#fff',X,Y,{fromPlayer:true,directStrike:true,pressure:'hammer'});
  assert(!e._tell && e.stunTimer>.9 && !e.primed);
  tick(g,1.12);
  assert.equal(g.player.qi,200);
  assert.equal(g.player.hp,1000);
  if(id==='shadow_splitter') {
    const [restored]=g._hydrateEnemies(copy(g._compactEnemies([e])));
    assert(restored.splitSealed);
  }
}
for (const time of [.21,.57]) {
  const [g,e]=trial('shadow_splitter',120);
  e._techCooldown=0;prime(g,e);e._tell.timer=time;
  Entities.damageEnemy(g,e,10000,'#fff',X,Y,{fromPlayer:true,directStrike:true,pressure:'hammer'});
  step(g);
  const children=g.getCurrentEnemies().filter(en=>en.isSplitChild);
  assert.equal(children.length,time<=Duel.LAST_BEAT?0:2);
  for (const b of children) Entities.damageEnemy(g,b,10000);
  step(g);assert.equal(g.getCurrentEnemies().length,0);
}
console.log('[PASS] timed intercepts stop fuses and seal the split even on a lethal finisher');

for (const fps of [30,60,120]) {
  for (const id of Object.keys(encounters)) {
    const {host,guest}=pair(id);
    packetFrames(host,guest,1.4,fps);
    assert.equal(guest.player.hp,host.player.hp,id+' remote hp');
    assert.equal(guest.player.qi,host.player.qi,id+' remote qi');
    assert(guest.player.hp<1000 || guest.player.qi<200,id+' received');
    assert.equal(guest.lootDrops.length,0);
    if(id==='volatile_golem') assert.equal(guest.enemies.surface.length,0);
  }
  for (const id of ['volatile_golem','qi_leech_priest','shadow_splitter']) {
    const {host,guest,e}=pair(id);
    packetFrames(host,guest,.4,fps);
    assert(getActiveBossTelegraphs(guest).length);
    e.stunTimer=4;
    packetFrames(host,guest,1.1,fps);
    assert.equal(guest.player.hp,1000);
    assert.equal(guest.player.qi,200);
  }
}
for(const mode of ['normal','replay','dodge','late','old','migration','cover','wrong-layer','unseen','wrong-cast']) {
  const {host,guest,e}=pair('qi_leech_priest');
  const hurt=foe(host,151,30);hurt.hp=50;hurt.maxHp=100;
  prime(host,e);
  const start=copy(Net.buildEnemySyncPayload(host,{layers:['surface']}));
  if (mode==='old') for(const tuple of start.layers.surface) tuple.length=11;
  if (mode==='wrong-cast') start.layers.surface[0][11][4]=1000;
  if(mode!=='unseen') deliver(guest,start);
  release(host,e);
  const packet=copy(Net.buildEnemySyncPayload(host,{layers:['surface']}));
  assert.equal(packet.layers.surface.at(-1)[0],'release');
  if(mode==='dodge')guest.player.y+=130;
  if(mode==='cover')guest.world.tiles[24][49].building={id:'brick_wall',hp:100};
  if(mode==='migration')guest.multiplayer.hostId='next';
  if(mode==='wrong-layer')guest.activeLayer='cavern';
  tick(guest,mode==='late'?1.55:1.04);
  guest.player.y=Y;
  const before=guest.player.qi;
  assert.equal(before,200);
  deliver(guest,packet);step(guest);
  if(mode==='replay') {
    const once=guest.player.qi;
    deliver(guest,start);deliver(guest,packet);tick(guest,1.1);
    const stale=copy(start);stale.rev+=2;
    const repeated=copy(packet);repeated.rev+=2;
    deliver(guest,stale);deliver(guest,repeated);tick(guest,1.12);
    assert.equal(guest.player.qi,once);
  }
  assert.equal(guest.player.qi,['normal','replay'].includes(mode)?186:200,mode);
  assert.equal(guest.lootDrops.length,0);
}
console.log('[PASS] 5 Hz cooperation honors impact, cancellation, replay, migration, late packets and old tuples');

{
  const g=drill('horn_longbow');
  g.player.invuln=10000;
  const ids=Object.keys(FIELD_ACTS).filter(k=>k!=='volatile_golem');
  for(let i=0;i<64;i++){
    const a=i*2.399,r=175+(i%9)*10;
    const e=Entities.createEnemy(ids[i%ids.length],X+Math.cos(a)*r,Y+Math.sin(a)*r,1);
    e.aggro=true; g.enemies.surface.push(e);
  }
  let max=0,casts=0,shown=0;
  const start=performance.now();
  for(let i=0;i<3600;i++) {
    if (i===1600) g.enemies.surface=g._hydrateEnemies(copy(g._compactEnemies(g.enemies.surface)));
    g.player.x=X+Math.sin(i*.017)*80;
    g.player.y=Y+Math.cos(i*.009)*63;
    step(g);
    g.effects.length=0;
    max=Math.max(max,g.projectiles.length);
    for(const e of g.enemies.surface){
      assert(Number.isFinite(e.x+e.y+e.hp));
      assert(!(e._tell && e._slamTelegraph));
      if(e._tell) casts++;
    }
    if (i%20===0) shown=Math.max(shown,getActiveBossTelegraphs(g).length);
  }
  assert(casts>1500);
  assert(max<64*4);
  assert(shown>=1 && shown<=128);
  assert.equal(g.enemies.surface.length,64);
  console.log('[PASS] 3600 combat frames with 64 actors, save/load mid-wave, peak shots '+max+', peak cues '+shown+
    ', simulation '+((performance.now()-start)/3600).toFixed(3)+' ms/frame');
}
} finally {
  Math.random=fixed;
}
