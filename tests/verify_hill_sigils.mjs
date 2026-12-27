import assert from 'node:assert/strict';
import { createSurfaceWorld, getTile, isTileSolid } from '../js/world.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { SIGILS, resetSigils, hillReading, chooseSigil, carries, findHill, hillPoint, tickSigils, pendingSigil } from '../js/hillSigils.js';
import { getPlayerStats } from '../js/entities.js';
import { TILE_SIZE as T } from '../js/config.js';

function scene(seed=12761){
  const w=createSurfaceWorld(seed,{wildernessStart:true});
  return {activeLayer:'surface',worlds:{surface:w},stats:{},disciples:[],beasts:[],weather:{},inv:{},unlockedTechs:[],
    activePolicies:[],elapsed:2,day:3,era:2,hasTech:()=>false,hasPolicy:()=>false,getCurrentWorld:()=>w,
    player:{x:(w.spawnX+.5)*T,y:(w.spawnY+.5)*T,hp:123,qi:40,maxQi:100,hunger:85,weapon:'wood_sword',armor:'cloth_robe',cult:50,realm:7},
    riftPortalPos:{tx:44,ty:35},
  };
}
function point(g,dir){Object.assign(g.player,hillPoint(g.hillSigils.target,dir));}
function step(g,n,dt=.05){for(let j=0;j<n;j++)tickSigils(g,dt);}
function work(g,i,dt=.05) {
  const t=chooseSigil(g,i,'seek');
  assert.ok(t.ok,JSON.stringify(t));
  point(g,4);
  tickSigils(g,dt);
  for(let k=0;k<90/dt && g._hillTrial;k++){
    const r=hillReading(g);
    point(g,r.preview?4:r.goalDir);
    tickSigils(g,dt);
  }
  assert.ok(carries(g,i),'Trial '+i);
  assert.equal(g.hillSigils.target,null);
  assert.equal(chooseSigil(g,i,'seek').ok,false);
}
function reachable(g) {
  const w=g.worlds.surface,queue=[[w.spawnX,w.spawnY]],visited=new Set([w.spawnX+','+w.spawnY]);
  for(let k=0;k<queue.length;k++){
    const [tx,ty]=queue[k];
    for(const [x,y] of [[tx-1,ty],[tx+1,ty],[tx,ty-1],[tx,ty+1]]){
      if(Math.abs(x-w.spawnX)>52||Math.abs(y-w.spawnY)>52||isTileSolid(w,x,y)||visited.has(x+','+y))continue;
      visited.add(x+','+y);
      queue.push([x,y]);
    }
  }
  return visited;
}
for(let j=0;j<20;j++) {
  const g=scene(12761+j*613),w=g.worlds.surface;
  const paths=reachable(g);
  for(const i of SIGILS.keys()){
    const t=findHill(g,i);
    assert.ok(t,'site '+j+'/'+i);
    assert.deepEqual(t,findHill(g,i));
    for(const a of [...w.landmarks,g.riftPortalPos])assert.ok(Math.hypot(a.tx-t.tx,a.ty-t.ty)>=7);
    for(let s=0;s<=4;s++){
      const {x,y}=hillPoint(t,s);
      assert.ok(paths.has(Math.floor(x/T)+','+Math.floor(y/T)),'route '+j+'/'+i);
    }
  }
}
console.log('[PASS] 160 reachable ritual sites and 800 pads, clear of landmarks and rifts');
for(const dt of [.05,1/60,.15]){
  const g=scene();
  for(const i of SIGILS.keys()) {
    g.player.x=g.player.y=T*44.5;
    work(g,i,dt);
  }
  assert.equal(g.hillSigils.wins,255);
  assert.equal(pendingSigil(g),-1);
  assert.ok(chooseSigil(g,2,'wear').ok);
  const loaded=scene();
  hydrateExtensions(loaded,JSON.parse(JSON.stringify(serializeExtensions(g))));
  assert.deepEqual(loaded.hillSigils,g.hillSigils);
  assert.ok(carries(loaded,2));
  assert.ok(!carries(loaded,7));
  const before=getPlayerStats(loaded);
  loaded.player.qi=25;
  assert.ok(getPlayerStats(loaded).dmg>before.dmg);
  chooseSigil(loaded,3,'wear');
  assert.equal(getPlayerStats(loaded).dashCdMult,before.dashCdMult*.75);
  assert.equal(getPlayerStats(loaded).dmg,before.dmg);
  chooseSigil(loaded,7,'wear');
  loaded.player.qi=100;
  assert.ok(getPlayerStats(loaded).dmg>before.dmg);
}
console.log('[PASS] Eight distinct formations, three tick sizes, one equipped boon, per-player saves');

{
  const g=scene();
  g.player.realm=0;
  assert.equal(chooseSigil(g,2,'seek').ok,false);
  assert.equal(chooseSigil(g,0,'wear').ok,false);
  assert.equal(dispatchNetCommand(g,'sigils:choose',{op:'finish',i:0}).ok,false);
  assert.equal(dispatchNetCommand(g,'sigils:choose',{op:'seek',i:'0'}).ok,false);
  g.player.realm=7;
  chooseSigil(g,1,'seek');
  point(g,4);step(g,1);
  point(g,hillReading(g).lit);step(g,13);
  assert.equal(g._hillTrial.step,0);
  point(g,hillReading(g).goalDir);step(g,8);
  assert.equal(g._hillTrial.step,1);
  g.player.downed=true;
  step(g,1);assert.equal(g._hillTrial,null);
  g.player.downed=false;
  const t=g.hillSigils.target;
  getTile(g.worlds.surface,t.tx,t.ty).building={id:'storage_chest'};
  point(g,4);step(g,1);
  assert.equal(g.hillSigils.target,null);
  g.player.x=g.player.y=44.5*T;
  chooseSigil(g,5,'seek');
  point(g,4);step(g,1);
  point(g,hillReading(g).goalDir);step(g,6);
  assert.equal(g._hillTrial.step,1);
  point(g,4);step(g,65);
  assert.equal(g._hillTrial.step,0);
  g.player.x=g.player.y=44.5*T;
  chooseSigil(g,6,'seek');
  point(g,4);step(g,122);
  point(g,3);step(g,11);
  assert.ok(g._hillTrial.watch>0);
  const saved=JSON.parse(JSON.stringify(serializeExtensions(g)));
  const again=scene();hydrateExtensions(again,saved);
  assert.equal(again._hillTrial,null);
  assert.deepEqual(again.hillSigils.target,g.hillSigils.target);
  assert.ok(chooseSigil(g,6,'cancel').ok);
  assert.equal(g._hillTrial,null);
  resetSigils(g,{wins:256,worn:7,target:{i:8,tx:1,ty:1,gap:8}});
  assert.deepEqual(g.hillSigils,{wins:0,worn:-1,target:null});
}
console.log('[PASS] False completion, unavailable powers, mirror, timeout, injury, replay, tile occupation and corrupt data');
