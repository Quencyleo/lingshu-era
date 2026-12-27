import assert from 'node:assert/strict';
import { TILE_SIZE as S } from '../js/config.js';
import * as W from '../js/world.js';
import { stampTownsAndEcology, getTownCoords, nearestTownInteraction } from '../js/livingWorld.js';
import { drawTownDistricts, roomOpening, streetRooms } from '../js/townDistricts.js';
import { connectFrontier } from '../js/frontierSites.js';
import { registerTownArt } from '../js/townArt.js';
import { installHeadlessCanvasShim } from '../tools/pixel_workbench.mjs';

function game(surface) {
  const player={x:(surface.spawnX+.5)*S,y:(surface.spawnY+.5)*S,hp:100};
  return {worlds:{surface},player,enemies:{surface:[]},townNpcs:[],activeLayer:'surface',timeOfDay:11};
}
const point=(t,x,y)=>({x:t.worldX+S*x,y:t.worldY+S*y});
const cell=(w,t,x,y)=>W.getTile(w,t.cx+x,t.cy+y,false);
const fromSave=w=>W.hydrateWorld(JSON.parse(JSON.stringify(W.serializeWorld(w))));

// Follow the same solid-cell checks as a walking player without generating terrain to force a path.
function findPaths(w) {
  const queue=[[w.spawnX,w.spawnY]],index=(x,y)=>y*2048+x;
  const seen=new Set([index(w.spawnX,w.spawnY)]);
  for(const [x,y] of queue) {
    for(const [u,v] of [[x+1,y],[x,y-1],[x-1,y],[x,y+1]]) {
      if (Math.abs(u-w.spawnX)>68 || Math.abs(v-w.spawnY)>70 || seen.has(index(u,v))) continue;
      if (W.isTileBlockedNoGen(w,u,v)) continue;
      seen.add(index(u,v)); queue.push([u,v]);
    }
  }
  return (x,y)=>seen.has(index(x,y));
}

function audit(g) {
  const w=g.worlds.surface, reachable=findPaths(w);
  assert.equal(w.towns.length,5);
  assert.equal(w.landmarks.length,7);
  for(const lm of w.landmarks) for(const [dx,dy] of [[0,0],[0,1],[-1,1],[1,1]]) {
    assert(reachable(lm.tx+dx,lm.ty+dy),[w.seed,w.mapStrategy,lm.id,dx,dy].join(' '));
  }
  let rooms=0,shops=0,counters=0;
  for(const t of w.towns) {
    const at=(x,y)=>cell(w,t,x,y);
    const access=(x,y)=>reachable(t.cx+x,t.cy+y);
    const plan=t.district;
    assert(access(1,1),t.id);
    assert.equal(plan.halls.length,streetRooms(t).halls.length,t.id);
    assert(plan.paths.length>8);
    for(const h of plan.halls) {
      const left=h.x-(h.w-1)/2;
      const message=[w.seed,w.mapStrategy,t.id,h.kind,h.x,h.y].join(' ');
      for(let k=0;k<h.w;k++) {
        const wall=at(left+k,h.y-1);
        assert(wall?.cityHouse && !wall.building && W.isTileSolid(wall),message);
        assert(W.isTileBlockedNoGen(w,wall.x,wall.y,false,true),message);
        assert(!W.canPlaceStructure(wall,'campfire',w),message);
      }
      for(const x of [left,left+h.w-1]) assert(at(x,h.y)?.cityHouse,message);
      assert(access(Math.floor(h.x),h.y+1),message);
      const {x,y}=point(t,h.x,h.y);
      assert.equal(roomOpening(point(t,Math.floor(h.x),h.y+1),x,y,h.w),1);
      assert.equal(roomOpening(point(t,h.x,h.y+3),x,y,h.w),0);
      rooms++;
    }
    for(const stall of plan.stalls) {
      assert.equal(at(stall.x-.5,stall.y).building.id,'market_stall');
      assert(W.isTileSolid(at(stall.x+.5,stall.y)));
      assert(access(stall.x-.5,stall.y+1),t.id+' '+stall.goods);
      shops++;
    }
    for(const n of g.townNpcs.filter(p=>p.townId===t.id)) {
      const tx=Math.floor(n.x/S),ty=Math.floor(n.y/S);
      assert(reachable(tx,ty),n.name);
      assert(!W.getTile(w,tx,ty,false).townAwning,n.name);
      if (!n.counter) continue;
      const x=n.counter.tx-t.cx,y=n.counter.ty-t.cy+(t.harbor && n.counter.id==='harbor_boat'?-1:1);
      assert(access(x,y),n.name);
      Object.assign(g.player,point(t,x,y));
      assert.equal(nearestTownInteraction(g)?.target?.id,n.id,n.name);
      counters++;
    }
    if(t.walled) for(const v of [-t.halfH,t.halfH]) assert(access(0,v),t.id+' gate');
    if(t.harbor) {
      assert.deepEqual(plan.ships,[-5,4]);
      assert(plan.crane);
      for(const x of [-5,0,5]) for(let y=4;y<=(x===0?7:5);y++) assert(access(x,y) && at(x,y).isBridge);
      // Natural bridge tiles survive. A neighboring channel must still reach the outer bay.
      for(let y=8;y<=13;y++) assert([-2,-1,0,1,2].some(x=>at(x,y).ground==='water'));
      assert(!access(-5,6) && !access(5,6));
    }
    if(t.style==='industrial') assert(plan.tram);
  }
  assert.deepEqual([rooms,shops,counters],[34,12,10]);
}

let maps=0;
for (const mapStrategy of [null,'jade_delta','jade_coast','volcanic_caldera','red_mesa',
  'mountain_fortress','frozen_tundra','emerald_swamp','cursed_badlands']) {
  for(const seed of mapStrategy?[2026,71,276]:[2026,71,276,81,102]) {
    const g=game(W.createSurfaceWorld(seed,{humbleStart:true,mapStrategy,hilliness:'mountainous'}));
    stampTownsAndEcology(g);
    connectFrontier(g);
    audit(g);
    if (seed===81) {
      const w=g.worlds.surface;
      assert.equal(cell(w,w.towns[1],-8,-4).building.id,'tomb_chest');
    }
    maps++;
  }
}
console.log('[PASS] '+maps+' surface maps: walking paths to 34 halls, 12 stalls, 10 actual shop targets, piers and seven sites');

{
  const g=game(W.createSurfaceWorld(154));
  stampTownsAndEcology(g);
  const w=fromSave(g.worlds.surface),loaded=game(w),[farm]=getTownCoords(w);
  Object.assign(loaded.player,point(farm,-8,-7));
  stampTownsAndEcology(loaded);
  assert(!W.isTileSolid(w,Math.floor(loaded.player.x/S),Math.floor(loaded.player.y/S)));
  assert(cell(w,farm,-8,-7).cityHouse);
  const count=loaded.townNpcs.length;
  audit(loaded);
  stampTownsAndEcology(loaded);
  assert.equal(loaded.townNpcs.length,count);

  const old=W.createSurfaceWorld(807);
  const [town,,,,port]=getTownCoords(old);
  const saved=game(old);
  for (const [t,x,y,patch] of [[town,-8,-7,{building:{id:'chest',hp:137},ground:'grass'}],
    [town,4,-2,{crop:{id:'rice',progress:2},tilled:true}],
    [port,1,11,{ground:'courtyard',terraformed:true}],
    [port,-2,12,{building:{id:'drill',level:3}}],
    [town,-4,-7,{landmark:'rail_overpass'}]]) {
    Object.assign(W.getTile(old,t.cx+x,t.cy+y,true),patch);
  }
  Object.assign(saved.player,point(port,0,11));
  stampTownsAndEcology(saved);
  assert.equal(cell(old,town,-8,-7).building.hp,137);
  assert(!cell(old,town,-8,-7).cityHouse);
  assert.equal(cell(old,town,4,-2).crop.progress,2);
  assert.equal(cell(old,port,1,11).ground,'courtyard');
  assert.equal(cell(old,port,-2,12).building.level,3);
  assert.equal(cell(old,town,-4,-7).landmark,'rail_overpass');
  assert(!old.towns[0].district.halls.some(h=>h.y===-6 && (h.x===-8 || h.x===-4)));
  assert(!old.towns[0].district.stalls.some(h=>h.x===4.5 && h.y===-2));
  assert(!W.isTileSolid(old,Math.floor(saved.player.x/S),Math.floor(saved.player.y/S)));
}
console.log('[PASS] Reload rebuilds town walls without taking player structures, crops, legacy monuments or terrain');

{
  installHeadlessCanvasShim();
  const bank={};
  registerTownArt(bank);
  const names=new Map();
  for(const [id,sprite] of Object.entries(bank.props)) {
    assert.equal(sprite.drawW*2,sprite.width,id);
    assert.equal(sprite.drawH*2,sprite.height,id);
    assert(!sprite._emissiveCanvas,id);
    names.set(sprite,id.replace(/^street_/,''));
  }
  bank.props.siege_quarter_wick={_emissiveCanvas:true};
  const g=game(W.createSurfaceWorld(765));
  stampTownsAndEcology(g);
  const w=g.worlds.surface,chunks=w.chunks.size;
  function frame(t,hour,elapsed,view,inside=false) {
    const images=[],lights=[],lamps=[],shadows=[];
    const ctx={globalAlpha:1,drawImage(sprite,x,y,width,height) {
      assert([x,y,width,height].every(Number.isFinite));
      assert(names.has(sprite));
      assert(ctx.globalAlpha>=0 && ctx.globalAlpha<=1);
      images.push({key:names.get(sprite),x,y,a:ctx.globalAlpha});
    }};
    const renderer={sprites:bank,_frameDarkness:hour===22?0.8:0,
      _enqueueEmissive(...args){lamps.push(args);},
      _gpuActiveThisFrame:true,gpu:{pushShadow(...args){shadows.push(args);}}};
    g.timeOfDay=hour;
    Object.assign(g.player,view||point(t,0,0));
    const x=t.cx+(inside?2000:0);
    for(const top of [false,true]) drawTownDistricts(renderer,ctx,g,w,x-12,x+12,t.cy-12,t.cy+12,elapsed,lights,top);
    assert.equal(ctx.globalAlpha,1);
    if(!inside) assert(shadows.length>=t.district.halls.length);
    return {lights,lamps,images,has:key=>images.some(img=>img.key===key),
      find:key=>images.find(img=>img.key===key)};
  }
  for(const t of w.towns) {
    const day=frame(t,11,0),night=frame(t,22,0);
    assert.equal(day.lights.length+day.lamps.length,0);
    assert(night.lights.length>5 && night.lamps.length>=night.lights.length);
    assert(!day.has('curtain') && night.has('curtain'));
    assert.equal(frame(t,11,0,null,true).images.length,0);
    for(const stall of t.district.stalls) assert(day.has('stall_'+stall.goods));
    for(const hall of t.district.halls) {
      assert(day.has('front_'+hall.kind));
      const open=frame(t,11,3,point(t,hall.x,hall.y+1));
      assert(open.has('room_'+hall.kind),hall.kind);
      const mid=frame(t,11,3,point(t,hall.x,hall.y+1.6));
      assert(mid.find('room_'+hall.kind)?.a<1,hall.kind);
    }
    if (t.harbor) {
      for(const id of ['merchant','fishing','crane','beacon','seawall','buoy']) assert(day.has(id),id);
      const later=frame(t,11,2);
      assert.notEqual(later.find('merchant').y,day.find('merchant').y);
    }
    if (t.style==='industrial') {
      const carts=f=>f.images.filter(img=>img.key==='prop_cart').map(img=>img.y);
      assert.notDeepEqual(carts(frame(t,11,2)),carts(day));
      assert.deepEqual(carts(frame(t,22,2)),carts(night));
      assert(day.has('steam') && !night.has('steam'));
    }
    if (t.hotSpring) assert(day.has('pool_lotus') && night.has('steam'));
  }
  assert.equal(w.chunks.size,chunks);
  console.log('[PASS] '+names.size+' street sprites, roof transitions, steam, night shutters, shared lamps, tide and tram');
}
