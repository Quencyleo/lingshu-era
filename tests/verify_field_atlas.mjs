import { SPACE_ZONES, SURFACE_AEROSPACE_BUILDINGS, scanSurfaceAerospaceFacilities } from '../js/starportIndustry.js';
import { BUILDINGS } from '../js/config.js';
import assert from 'node:assert/strict';
import { createSurfaceWorld, getTile, getSafeZoneCenter, syncBuildingIndexForTile } from '../js/world.js';
import { survey, placeFacilities, layoutAtlas, orbitRoutes, drawBearing } from '../js/fieldAtlas.js';


for (const [id,def] of Object.entries(SURFACE_AEROSPACE_BUILDINGS)) assert.equal(BUILDINGS[id],def);
console.log('[PASS] Standalone starport import shares the building catalog without an initialization cycle');
const s = createSurfaceWorld(12803, { wildernessStart: true });
const ctr = getSafeZoneCenter(s);
const g = { worlds:{surface:s}, player:{x:0,y:0}, activeLayer:'surface', worldDepth:{} };
function place(id,x,y,b={}) {
  const t=getTile(s,x,y,true);
  t.building={id,hp:300,...b};
  syncBuildingIndexForTile(s,t);
  return t;
}
assert.ok(s.isInfinite);
const ids=['surface_shipyard','orbital_elevator_base','planetary_dyson_relay'];
const shipyard=place(ids[0],-22,-30);
place(ids[0],-13,3);
place(ids[1],-33,44);
place(ids[2],77,88);
place(ids[1],18,-8,{blueprint:true});
place(ids[1],20,-8,{hostile:true});
place(ids[2],-80,-43,{hp:0});
const chunks=s.chunks.size;
const fac=scanSurfaceAerospaceFacilities(g);
assert.deepEqual([fac.shipyards,fac.elevators,fac.dysonRelays],[2,1,1]);
assert.equal(fac.firstShipyardTile,shipyard);
assert.deepEqual(fac.sites.map(t=>[t.tx,t.ty]),[[-21,-29],[-12,4],[-32,45],[78,89]]);
g.megastructures={structures:[
  {kind:'rocket_starport',anchorTx:-5,anchorTy:10,commissioned:true},
  {kind:'terraforming_nexus',anchorTx:0,anchorTy:2,commissioned:false},
  {kind:'planetary_dome',anchorTx:5,anchorTy:15,commissioned:true},
  {kind:'orbital_railcannon',anchorTx:9,anchorTy:11,commissioned:true,hp:0},
]};
const mapped=placeFacilities(g,ids.map(id=>({id})),fac,ctr);
assert.equal(mapped.length,6);
assert.equal(new Set(mapped.map(s=>s.id)).size,6);
assert.equal(mapped.find(t=>t.kind==='rocket_starport').tx,-3);
const map=survey(s,ctr);
assert.equal(map.w,320);
assert.equal(map.h,280);
assert.ok(map.rgba.some(v=>v>0));
assert.equal(s.chunks.size,chunks);
console.log('[PASS] Survey uses real loaded chunks, including negative coordinates and building centers');

const marks=layoutAtlas(Array.from({length:27},()=>({dx:1,dy:0})));
for (const a of marks) for(const b of marks) if(a!==b) {
  assert.ok(Math.abs(a.x-b.x)>=66 || Math.abs(a.y-b.y)>=52);
  assert.equal(a.ax,b.ax);
  assert.equal(a.ay,b.ay);
}
const routes=orbitRoutes(g, SPACE_ZONES, {});
assert.equal((routes.match(/data-kind="space_zone"/g)||[]).length,4);
let label;
const ctx=new Proxy({fillText(line){label=line;}},{get(o,k){return o[k]??(()=>{});}});
const site=g.worldDepth.compassTarget={...mapped[0],name:'干船坞'};
drawBearing(ctx,g);
assert.match(label,/干船坞.*格/);
g.player.x=site.x;
g.player.y=site.y;
drawBearing(ctx,g);
assert.match(label,/抵达/);
label=null;g.activeLayer='siege';drawBearing(ctx,g);
assert.equal(label,null);
console.log('[PASS] Pinned symbols separate without moving target tiles, compass responds to movement and map layer');

const scene={activeLayer:'surface',player:{x:16,y:16},_trailBearing:{tx:0,ty:-30,name:'街坊'}};
const canvas={translate(x,y){this.x=x;this.y=y;},measureText:()=>({width:72}),fillText(line,x,y){this.title=line;this.labelY=y;}};
const pen=new Proxy(canvas,{get(o,k){return o[k]??(()=>{});}});
for (const zoom of [.75,1,1.375,2,2.75]) {
  const view={left:16-512/zoom,right:16+512/zoom,top:16-300/zoom,bottom:16+300/zoom,scale:1/zoom};
  const blocker={left:-22,right:56,top:-140,bottom:-94};
  canvas.title=null;
  drawBearing(pen,scene,[blocker],view);
  assert(canvas.y>-94 && canvas.y<0);
  assert.equal(canvas.x,16);
  assert.match(canvas.title,/街坊.*30格/);
  assert(canvas.y+canvas.labelY/zoom-10/zoom>=blocker.bottom);
  canvas.title=null;
  drawBearing(pen,scene,[view],view);
  assert.equal(canvas.title,null);
}
scene._trailBearing.ty=-2;
const point={tx:scene._trailBearing.tx,ty:scene._trailBearing.ty};
drawBearing(pen,scene,[],{left:-200,right:260,top:-200,bottom:200,scale:.5});
assert.match(canvas.title,/抵达/);
assert.equal(canvas.y,-48);
assert.equal(canvas.x,16);
assert.deepEqual(point,{tx:scene._trailBearing.tx,ty:scene._trailBearing.ty});
console.log('[PASS] Bearing avoids reserved labels at five zoom levels, retains angle and exact arrival point');
