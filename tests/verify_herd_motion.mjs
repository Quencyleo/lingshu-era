import assert from 'node:assert/strict';
import { TILE_SIZE } from '../js/config.js';
import { createSurfaceWorld, getTile, syncBuildingIndexForTile } from '../js/world.js';
import { createBeast, updateBeasts } from '../js/entities.js';
import * as Ranch from '../js/ranching.js';
import { initNetAuthority, onHostMigrated } from '../js/netAuthority.js';
import { getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { recentPrints, animalPose, animalLift, animalFrame } from '../js/wildlifeArt.js';
import { encounterStride } from '../js/encounterArt.js';
import { installHeadlessCanvasShim, lintRgbaAsset, lintAnimationLoop } from '../tools/pixel_workbench.mjs';

const copy=v=>JSON.parse(JSON.stringify(v));
const mid=n=>(n+.5)*TILE_SIZE;
function pasture(winter=false) {
  const world=createSurfaceWorld(388211,{wildernessStart:true});
  const x=world.spawnX+5, y=world.spawnY+5;
  const tile=(i,j)=>getTile(world,x+i,y+j,true);
  function set(i,j,id) {
    const t=tile(i,j);
    t.building=id?{id,hp:110,maxHp:110,completed:true}:null;
    syncBuildingIndexForTile(world,t);
    world._buildingVersion=(world._buildingVersion || 0)+1;
    return t;
  }
  for(let j=-1;j<10;j++) for(let i=-1;i<10;i++) {
    Object.assign(tile(i,j),{ground:'grass',rock:null,resource:null,ruin:null,cliff:false,isCliff:false,
      overheadMountain:false,buildingPartOf:null,tilled:false,crop:null});
    const edge=i>=0 && i<=8 && j>=0 && j<=8 && (i===0 || j===0 || i===8 || j===8);
    set(i,j,edge?'ranch_fence':null);
  }
  set(1,1,'pen_marker');
  const game={
    day:2,seasonIdx:winter?3:0,timeOfDay:10,elapsed:0,simElapsed:0,activeLayer:'surface',worlds:{surface:world},
    beasts:[],disciples:[],enemies:{surface:[]},inv:{},stats:{},player:{x:mid(x-4),y:mid(y-4)},
    coreOverhaul:{pocket:{}},weather:{},effects:[],projectiles:[],telegraphs:[],ui:{},
    getCurrentWorld(){return world;},getCurrentEnemies(){return this.enemies.surface;},
    hasTech(){return false;},hasPolicy(){return false;},spawnFloat(){},spawnParticles(){},syncBackpack(){},
  };
  function animal(id,i,j,options={}) {
    const a=createBeast(id,mid(x+i),mid(y+j),true);
    Ranch.initBeastRanchFields(a,{sex:'F',...options});
    game.beasts.push(a);
    return a;
  }
  function step(seconds,each=()=>{}) {
    for(let k=0;k<Math.round(seconds*20);k++) {
      game.elapsed=game.simElapsed+=.05;
      Ranch.updateRanching(game,.05);
      updateBeasts(game,.05);
      each();
    }
  }
  return {game,world,x,y,tile,set,animal,step};
}

{
  const {game,world,x,y,set,animal,step}=pasture(true);
  const rack=set(6,2,'feed_trough');
  for(let j=1;j<=5;j++) set(4,j,'ranch_fence');
  const cow=animal('spirit_cow',2,2,{hunger:18});
  game.inv.hay_bundle=game.coreOverhaul.pocket.hay_bundle=1;
  const chunks=world.chunks.size;
  step(.5);
  assert.ok(cow.hunger<18);
  assert.equal(game.inv.hay_bundle,1);
  game.inv.hay_bundle++;
  const actions=new Set();
  let crossed=false;
  step(26,()=>{
    const dx=Math.floor(cow.x/TILE_SIZE)-x,dy=Math.floor(cow.y/TILE_SIZE)-y;
    if(dx===4) {assert.ok(dy>5);crossed=true;}
    assert.ok(dx>0&&dy>0&&dx<8&&dy<8);
    actions.add(cow._pastureAction);
    if(cow._pastureAction==='feed') {
      assert.ok(Math.hypot(cow.x-mid(rack.x),cow.y-mid(rack.y))<1.56*TILE_SIZE);
    }
  });
  assert.ok(crossed);
  assert.ok(actions.has('feed'));
  assert.equal(game.inv.hay_bundle,1);
  assert.equal(game.coreOverhaul.pocket.hay_bundle,1);
  assert.ok(cow.hunger>60);
  assert.equal(world.chunks.size,chunks);
  assert.doesNotThrow(()=>JSON.stringify(game.beasts));
  assert.ok(!('path' in cow));
}
{
  const {game,animal,step}=pasture();
  const dam=animal('spirit_goat',2,2);
  const calf=animal('spirit_goat',7,7,{ageStage:'juvenile'});
  const d=()=>Math.hypot(dam.x-calf.x,dam.y-calf.y);
  const far=d();
  step(.2);
  assert.equal(calf._pastureAction,'follow');
  step(10);
  assert.ok(d()<far*.65);
  game.timeOfDay=23;
  step(12);
  assert.equal(calf._pastureAction,'sleep');
  assert.equal(dam._pastureAction,'sleep');
  const old=[dam.x,dam.y];
  game.enemies.surface=[{x:dam.x-14,y:dam.y,hp:30}];
  step(1.5);
  assert.notEqual(dam._pastureAction,'sleep');
  assert.notDeepEqual([dam.x,dam.y],old);
  game.enemies.surface=[];
  game.timeOfDay=9;
  const acts=new Set();
  step(23,()=>acts.add(dam._pastureAction));
  assert.ok(acts.has('graze') && acts.has('browse'));
  game.isHost=false;
  const snapshot=copy(game.beasts);
  step(3);
  assert.deepEqual(copy(game.beasts),snapshot);
  Ranch.onHandFed(game,dam);
  assert.deepEqual(copy(game.beasts),snapshot);
}
{
  const {game:h,animal,step}=pasture(), {game:g}=pasture();
  const b=animal('spirit_sheep',4,4,{hunger:36});
  b.hp=80;
  h.multiplayer={connected:true,isHost:true,playerId:'owner'};
  g.isHost=false; g._coopSaveIsolated=g._isCoopIsolatedWorld=true;
  g.multiplayer={connected:true,isHost:false,playerId:'friend'};
  initNetAuthority(h);
  initNetAuthority(g);
  const cmd=getNetCommand('ranching:feed'), ch=getSyncChannel('pastoral_artisan');
  const req={foodId:'rice',tamed:true,beastId:b.id};
  const context={isRemoteGuest:true};
  h.inv={rice:5};
  g.inv={rice:88};
  assert.equal(cmd.executeHost(h,req,context).ok,false);
  assert.equal(b.hunger,36);
  req._escrowSummary=[{itemId:'rice',quantity:1,source:'legacy',quality:'normal',harvestedDay:0}];
  assert.ok(cmd.executeHost(h,req,context).ok);
  assert.equal(h.inv.rice,5);
  assert.equal(b.hunger,71);
  const old=[b.x,b.y];
  step(2);
  assert.deepEqual([b.x,b.y],old);
  assert.equal(b._pastureAction,'feed');
  const snap=copy(ch.serializeHost(h));
  assert.equal(snap.beastsSummary[0].pose,'feed');
  ch.hydrateGuest(g,snap);
  assert.equal(g.beasts[0]._pastureAction,'feed');
  snap.beastsSummary[0].pose='<tag>';
  ch.hydrateGuest(g,snap);
  assert.equal(g.beasts[0]._pastureAction,'');
  delete snap.beastsSummary[0].pose;
  ch.hydrateGuest(g,snap);
  assert.equal(g.beasts[0]._pastureAction,'');
  assert.deepEqual(g.inv,{rice:88});
  step(4);
  assert.notDeepEqual([b.x,b.y],old);
  g.multiplayer.isHost=g.isHost=true;
  onHostMigrated(g,{wasHost:false,isNowHost:true,prevHostId:'owner'});
  Ranch.updateRanching(g,.05);
  updateBeasts(g,.05);
  assert.ok(g.beasts[0]._pastureAction);
  assert.ok(g._coopSaveIsolated);
}


{
  const {game,animal}=pasture();
  const deer=animal('spirit_stag',3,3), hen=animal('spirit_chicken',3,3);
  deer.tamed=false;
  game.ui._trackedSpecies='spirit_stag';
  const start={...deer};
  assert.equal(recentPrints(game,0).length,0);
  for(let i=1;i<=8;i++) {
    deer.x+=12;
    hen.x+=12;
    recentPrints(game,i*.1);
  }
  const marks=recentPrints(game,.85);
  assert.equal(marks.length,5);
  assert.ok(marks.every(m=>m.key==='trace_hoof_e'));
  assert.ok(marks[0].x>start.x && marks[0].x<deer.x);
  const n=marks.length;
  deer.x+=400;
  assert.equal(recentPrints(game,1).length,n);
  game.beasts=[];
  assert.equal(recentPrints(game,3).length,n);
  assert.equal(recentPrints(game,7).length,0);
  game.beasts=[deer]; game.ui._trackedSpecies=null;
  deer.x+=15;
  assert.equal(recentPrints(game,7.5,true).length,0);
  game.ui._trackedSpecies='spirit_stag';
  for(let i=0;i<160;i++) {
    deer.x+=28;
    assert.ok(recentPrints(game,8+i*.08,true).length<=72);
  }
  assert.ok(recentPrints(game,20.9,true).length>0);
  game.activeLayer='cavern';
  assert.equal(recentPrints(game,21,true).length,0);
  assert.equal('marks' in game,false);
}

installHeadlessCanvasShim();
const { PixelSpriteBank }=await import('../js/sprites.js');
const { PixelRenderer }=await import('../js/renderer.js');
const { triggerStrike }=await import('../js/combatAnim.js');
const bank=new PixelSpriteBank();
const frameSets=new Map();
for(const [group,assets,prefix] of [['beasts',bank.beasts,'gait_'],['units',bank.units,'stride_'],['items',bank.items,'trace_']]) {
  const icons=group==='items';
  for(const [key,asset] of Object.entries(assets)) {
    if (!key.startsWith(prefix)) continue;
    const id=group+':'+key, size=icons?32:64;
    assert.deepEqual([asset.width,asset.height,asset.drawW,asset.drawH],[size,size,size/2,size/2],id);
    const rgba=asset.getContext('2d').getImageData(0,0,size,size).data;
    const lint=lintRgbaAsset(rgba,size,size,{id,profile:icons?'icon32':'character',...asset._meta});
    assert.deepEqual(lint.issues,[],id+' '+JSON.stringify(lint.issues));
    assert.ok(!asset._emissiveCanvas);
    for(let n=0;n<size;n++) for(const p of [n,n*size,n*size+size-1,(size-1)*size+n]) {
      assert.equal(rgba[4*p+3],0,id+' edge '+p);
    }
    if(!/_\d$/.test(key)) continue;
    const groupId=id.slice(0,-2);
    if (!frameSets.has(groupId)) frameSets.set(groupId,[]);
    frameSets.get(groupId)[Number(id.at(-1))]={id,width:size,height:size,rgba};
  }
}
for(const [id,set] of frameSets) {
  assert.equal(set.length,8,id);
  assert.equal(new Set(set.map(f=>Buffer.from(f.rgba).toString('base64'))).size,8,id);
  assert.deepEqual(lintAnimationLoop(set,{groupId:id,profile:'character'}).issues,[],id);
}
assert.equal(frameSets.size,46);
{
  const b={speciesId:'wild_rabbit',x:15,y:24,vx:44,sex:'F'};
  animalPose(b,2);
  const poses=new Set();
  let min=0;
  for(let i=0;i<8;i++) {
    b.x+=18/8;
    poses.add(animalPose(b,2.05+i*.05));
    min=Math.min(min,animalLift(b));
  }
  assert.equal(poses.size,8);
  assert.ok(min<=-4);
  b.knockedOut=true;
  assert.equal(animalPose(b,2.5),animalFrame('wild_rabbit',1,'down'));
  assert.equal(animalLift(b),0);
  b.tamed=true; b.knockedOut=false; b._pastureAction='sleep';
  assert.equal(animalPose(b,3),animalFrame('wild_rabbit',1,'sleep'));
  b._pastureAction='feed';
  assert.ok(['feed','peck'].some(p=>animalPose(b,3.15)===animalFrame('wild_rabbit',1,p)));
  b._pastureAction='walk'; b.x-=3;
  assert.ok(Array.from({length:8},(_,i)=>animalFrame('wild_rabbit',-1,i)).includes(animalPose(b,3.2)));
  const quiet={...b};
  animalPose(quiet,3.2);
  for(let n=0;n<6;n++) assert.ok(!poses.has(animalPose(quiet,3.4+n)));
}
{
  const e={typeId:'zombie',x:22,y:18,vx:33,hp:95,maxHp:95};
  const before=copy(e);
  assert.equal(encounterStride(e,1),null);
  assert.deepEqual(e,before);
  const frames=new Set();
  for(let k=0;k<8;k++) {
    e.x+=21/8;
    frames.add(encounterStride(e,1.06+k*.06));
  }
  assert.equal(frames.size,8);
  assert.ok(!frames.has(null));
  for(const [key,value] of [['_tell',{}],['frozen',true],['stunTimer',.5],['lungeTelegraph',.3],
    ['_burrowed',true],['hitFlash',.1]]) {
    e[key]=value; e.x+=4;
    assert.equal(encounterStride(e,1.56),null);
    delete e[key];
  }
  e.x+=4;
  assert.equal(encounterStride(e,1.62,{parts:[{timer:.3}]}),null);
  e.x+=4;
  assert.equal(encounterStride(e,1.67,null,true),null);
  e.x+=120;
  assert.equal(encounterStride(e,1.77),null);
  const view=Object.assign(Object.create(PixelRenderer.prototype),{
    sprites:bank, _drawHpBar(){},_drawPixelShadow(){},_drawHitFlashSprite(){},
  });
  const scenes=[];
  const ctx=new Proxy({drawImage(sprite){scenes.push(sprite);}},{get:(o,k)=>o[k]??(()=>{})});
  const draw=t=>{scenes.length=0;view._drawEnemy(ctx,e,t,.015);return scenes[0];};
  draw(2.5);
  e.x+=5;
  assert.ok(frames.has(draw(2.55)));
  e.x+=5; e._tell={};
  assert.equal(draw(2.6),bank.units.zombie_1);
  delete e._tell;
  e.x+=5; triggerStrike(e,{weaponType:'melee',angle:0});
  assert.ok([bank.units.zombie_0,bank.units.zombie_1].includes(draw(2.65)));
}
console.log('[PASS] 46 locomotion loops, 40 track sprites, contact edges, grazing paths, sleep, flight, juvenile following, guest feeding and combat priorities');
