import assert from 'node:assert/strict';
import { installHeadlessCanvasShim } from '../tools/pixel_workbench.mjs';
import { BUILDINGS } from '../js/config.js';
import * as World from '../js/world.js';
import * as Registry from '../js/coreRegistry.js';
import * as Works from '../js/megastructures.js';
import * as Port from '../js/starportIndustry.js';
import * as Net from '../js/netAuthority.js';
import { registerPlanetWorks } from '../js/planetWorksArt.js';
import { orbitRoutes, placeFacilities, renderAtlas } from '../js/fieldAtlas.js';
import { inspectHull, inspectProject, surveyOrbit, renderOrbit, groupedProjects, projectSprite, projectStatus, supportReadout } from '../js/orbitAtlas.js';
import { PixelRenderer } from '../js/renderer.js';

installHeadlessCanvasShim();
const surface = World.createSurfaceWorld(178321, { wildernessStart:true });
const ctr = World.getSafeZoneCenter(surface);
const choices = [];
const g = {
  activeLayer:'surface', worlds:{surface}, player:{x:0,y:0,realm:3}, inv:{}, day:7,
  power:{gen:500,ratio:1}, sprites:{}, isUnlocked:()=>true, hasTech:()=>true,
  panCameraToTile:(tx,ty,name)=>choices.push(['camera',tx,ty,name]),
  selectMegastructureBuild:kind=>choices.push(['select',kind]),
  colonyHud:{chooseBuild:id=>choices.push(['choose',id])},
  ui:{ openModal:(type,tab)=>choices.push(['open',type,tab]), closeModal:()=>choices.push(['close']) },
};
g.ui.game=g;
registerPlanetWorks(g.sprites);
const bank=g.sprites.megastructures;
for(const [id,def] of Object.entries(Works.MEGASTRUCTURE_DEFS)) {
  const frames=['_s1','_s2','_idle','_s3_0','_s3_1'].map(key=>bank[id+key]);
  for (const canvas of frames) {
    assert.equal(canvas.width,def.width*64);
    assert.equal(canvas.height,def.height*64);
    assert(!canvas._emissiveCanvas);
  }
  for(let i=1;i<frames.length;i++) assert(!Buffer.from(frames[i-1].rgba).equals(Buffer.from(frames[i].rgba)));
}
function clear(x,y,w=3,h=3) {
  for(let u=x;u<x+w;u++) for(let v=y;v<y+h;v++) {
    const t=World.getTile(surface,u,v,true);
    Object.assign(t,{ground:'grass',resource:null,rock:null,building:null,crop:null,tilled:false});
    delete t.buildingPartOf;delete t.megaFootprint;
    World.syncBuildingIndexForTile(surface,t);
  }
}
const kinds=['surface_shipyard','orbital_elevator_base','planetary_dyson_relay'];
function place(id,x,y,opts={}) {
  clear(x,y);
  const b={id,hp:BUILDINGS[id].hp,...opts};
  const put=World.placeMultiTileBuilding(surface,x,y,id,b);
  assert(put && put.ok!==false, JSON.stringify(put));
  return World.getTile(surface,x,y,false);
}
const grounds=[place(kinds[0],-33,24),place(kinds[1],-8,-17),place(kinds[2],49,-41),place(kinds[0],21,-2)];
place(kinds[1],65,-5,{blueprint:true,buildProgress:62});
const collect=()=>{
  const fac=Port.scanSurfaceAerospaceFacilities(g);
  return {ctr,fac,megas:placeFacilities(g,null,fac,ctr,true),strongholds:[],frontier:[],towns:[],wonders:[]};
};
for(const tile of grounds) {
  const b=tile.building, tx=tile.x, ty=tile.y;
  for(const select of [
    ()=>Registry.triggerRegisteredBuildingInteract(g,tile,tx,ty,surface),
    ()=>Registry.getRegisteredBuildingInspectorInfo(g,b,{kind:'building',tx,ty,ref:b}).actions[0].onClick(g),
  ]) {
    g.ui._astrolabeSelection=null;
    g.ui._astrolabeOrbit=false;
    choices.length=0;
    select();
    assert.equal(choices.at(-1)?.[1],'worldmap');
    assert.equal(g.ui._astrolabeOrbit,true);
    const {kind,id}=g.ui._astrolabeSelection;
    assert.equal(kind,'megastructure');
    const focused=collect().megas.find(t=>t.id===id);
    assert.deepEqual([focused?.kind,focused?.tx,focused?.ty],[b.id,tx+1,ty+1]);
  }
}
let planet=collect();
assert.equal(planet.megas.length,5);
const plan=planet.megas.find(t=>t.building);
assert(plan && !plan.powered && plan.progress===62);
assert.equal(planet.fac.elevators,1);
const support=()=>Object.keys(Port.SPACE_ZONES).map(k=>supportReadout(collect().megas,k));
assert.equal(support().filter(Boolean).length,4);
const routes=orbitRoutes(g,Port.SPACE_ZONES,{},planet.megas);
for(const line of support()) assert(routes.includes(line));
grounds[1].building.opStatus='no_power';
assert.equal(supportReadout(collect().megas,'asteroid_belt'),'');
grounds[1].building.opStatus='running';
console.log('[PASS] Three surface facilities, six live entry actions, duplicate yards, power and route support');

const begin=(kind,x,y)=>{
  const def=Works.MEGASTRUCTURE_DEFS[kind];
  clear(x,y,def.width,def.height);
  Object.assign(g.inv,def.cost);
  const start=Works.startMegastructure(g,kind,x,y,{silent:true});
  assert(start.ok,start.message||start.reason);
  for(const id in def.cost) assert.equal(g.inv[id],0);
  return start.mega;
};
const dome=begin('planetary_dome',-22,2);
const focus=()=>collect().megas.find(m=>m.kind==='planetary_dome');
const draw=game=>{
  const layers=[],bars=[],lights=[];
  const r={
    sprites:g.sprites,_a11y:{lowFx:true}, _shouldShowWorldLabel:()=>false,
    _drawPixelProgressBar:(_ctx,_x,_y,_w,p)=>bars.push(p),
  };
  const ctx=new Proxy({drawImage:(...a)=>layers.push(a)},{get:(o,k)=>o[k]??(()=>{})});
  PixelRenderer.prototype._renderMegastructures.call(r,ctx,game,game.worlds.surface,0,0,lights);
  return {layers,bars,lights};
};
assert.equal(focus().progress,0);
assert.equal(projectSprite(g,focus()),bank.planetary_dome_s1);
Works.contributeConstructionWork(g,dome.id,12,{silent:true});
assert.equal(focus().progress,25);
assert.equal(projectSprite(g,focus()),bank.planetary_dome_s2);
Works.contributeConstructionWork(g,dome.id,24,{silent:true});
assert.equal(focus().progress,75);
assert(focus().building && !focus().powered);
assert.equal(projectSprite(g,focus()),bank.planetary_dome_idle);
assert.equal(draw(g).layers[0][0],bank.planetary_dome_idle);
assert.equal(draw(g).bars.length,1);
assert(draw(g).lights.every(s=>s.r<175));
Works.contributeConstructionWork(g,dome.id,12,{silent:true});
assert(!focus().building && focus().powered);
assert.equal(focus().progress,100);
assert.equal(draw(g).layers[0][0],bank.planetary_dome);
assert.equal(draw(g).bars.length,0);
assert.equal(draw(g).lights[0].r,175);
g.power.ratio=.249;
assert.equal(draw(g).layers[0][0],bank.planetary_dome_idle);
assert.equal(draw(g).lights.length,0);
assert.equal(projectStatus(focus()),'待供电');
g.power.ratio=.25;
assert(focus().powered);
g.power.ratio=1;
console.log('[PASS] Paid three-stage commissioning, surface render, real grid threshold and dormant dome');

const port=begin('rocket_starport',-49,-18);
Works.completeMegastructureInstant(g,port.id,{silent:true});
const portSite=()=>collect().megas.find(t=>t.kind==='rocket_starport');
Object.assign(g.inv,{hull_keel:3,...Works.MEGASTRUCTURE_DEFS.rocket_starport.launchFuelCost});
assert(Works.loadRocketPayload(g,port.id,'hull_keel',3).ok);
assert.equal(g.inv.hull_keel,0);
assert.equal(portSite().loaded,3);
assert.equal(portSite().tx,-47);
assert(draw(g).layers.some(layer=>layer[0]===bank.orbital_rocket));
assert(Works.launchRocket(g,port.id).ok);
Works.updateMegastructures(g,1);
assert.equal(portSite().loaded,0);
assert.equal(portSite().flight.quantity,3);
assert.equal(portSite().flight.progress,18);
assert.equal(Works.launchRocket(g,port.id).reason,'launch_in_progress');
const flightSave=Works.serializeMegastructures(g);
const fromSave={worlds:{surface:World.hydrateWorld(JSON.parse(JSON.stringify(World.serializeWorld(surface))))},
  activeLayer:'surface',power:g.power,inv:{}};
Works.hydrateMegastructures(fromSave,JSON.parse(JSON.stringify(flightSave)));
const restored=placeFacilities(fromSave,null,null,ctr,true).find(t=>t.kind==='rocket_starport');
assert.equal(restored.flight.quantity,3);
assert.equal(restored.flight.progress,18);
const chunks=surface.chunks.size;
const snapshot=surveyOrbit(surface,ctr);
assert.deepEqual([snapshot.w,snapshot.h],[620,420]);
assert(snapshot.rgba.some(v=>v>0));
planet=collect();
const selection={kind:'megastructure',id:portSite().id};
const summary=Port.getFleetSummary(g);
const orbit=renderOrbit(g,planet,selection,summary);
assert.equal((orbit.match(/class="ls-astro-node /g)||[]).length,8);
assert.equal((orbit.match(/data-kind="works_plan"/g)||[]).length,2);
assert(orbit.includes('升空 18%') && orbit.includes('工程') && !orbit.includes('undefined'));
const field=renderAtlas(g,planet,selection);
for (const m of planet.megas) assert(field.includes('data-id="'+m.id+'"'),m.id);
assert.equal(surface.chunks.size,chunks);
assert.deepEqual(Works.serializeMegastructures(g),flightSave);
console.log('[PASS] Rocket freight survives save/load and both maps reflect its live location without generating terrain');

function dock(game,sel,stock=planet) {
  const buttons=[],info={};
  inspectProject(game.ui,stock,sel,{
    info,act:{appendChild:b=>buttons.push(b)},btn:(label,_style,click,opts={})=>({label,click,...opts}),
    track:m=>choices.push(['track',m]),pick:(kind,id)=>choices.push(['pick',kind,id]),
    upCost:Port.getOrbitalStarportUpgradeCost(0,stock.fac),upgrade:()=>Port.orderStarship(game,'upgrade'),
  });
  return {html:info.innerHTML,buttons,find:prefix=>buttons.find(b=>b.label.startsWith(prefix))};
}
const portDock=dock(g,selection);
assert(portDock.html.includes('运送 3 件') && !portDock.html.includes('undefined'));
portDock.find('实景定位').click();
assert.deepEqual(choices.at(-1).slice(0,3),['camera',-47,-17]);
portDock.find('罗盘追踪').click();
const tracked=choices.at(-1)[1];
assert.deepEqual([tracked.id,tracked.tx,tracked.ty],[portSite().id,-47,-17]);
portDock.find('装载与点火').click();
assert.deepEqual(choices.at(-1),['open','build','mega']);
const yards=groupedProjects(planet.megas,selection).find(p=>p.kind===kinds[0]).list;
for (const [i,yard] of yards.entries()) {
  const panel=dock(g,{kind:'megastructure',id:yard.id});
  panel.find('下一座').click();
  assert.deepEqual(choices.at(-1),['pick','megastructure',yards[1-i].id]);
  panel.find('古舰回收').click();
  assert.deepEqual(choices.at(-1),['pick','space_zone','derelict_graveyard']);
}
const naked={...planet,megas:[]};
for (const id of [...kinds,...Works.MEGASTRUCTURE_IDS]) {
  const planDock=dock(g,{kind:'works_plan',id},naked);
  assert(!planDock.html.includes('undefined'));
  planDock.find('选址营造').click();
  assert.deepEqual(choices.at(-1),[kinds.includes(id)?'choose':'select',id]);
}
g.activeLayer='cavern';
assert(dock(g,selection).find('实景定位').disabled);
g.activeLayer='surface';
const portSel={kind:'orbital_port',id:'orbital_port'};
const actualCost=Port.getOrbitalStarportUpgradeCost(0,planet.fac);
Object.assign(g.inv,actualCost);
const upgradeDock=dock(g,portSel);
assert(upgradeDock.html.includes('天梯减免'));
upgradeDock.find('建设近地锚站').click();
assert.equal(g.starportIndustry.orbitalStarportLevel,1);
for(const id in actualCost) assert.equal(g.inv[id],0);
console.log('[PASS] Inspector actions lock real tiles, cycle duplicate yards, open build controls and charge discounted station costs');

const wallet=JSON.stringify(g.inv);
for (const ship of Object.values(Port.STARSHIP_BLUEPRINTS)) {
  const quote=Port.getShipQuote(g,ship.id);
  const info={}, actions=[];
  inspectHull(g.ui,planet,ship,quote,{
    info,act:{appendChild:b=>actions.push(b)},btn:(label,_style,click)=>({label,click}),
    pick:(kind,id)=>choices.push(['pick',kind,id]),
  });
  assert(info.innerHTML.includes(ship.name));
  assert(info.innerHTML.includes(quote.price+' 币'));
  assert(info.innerHTML.includes('省 '+(quote.price-quote.surfaceValue)+' 币'));
  assert(info.innerHTML.includes('省 '+(quote.price-quote.orbitalValue)+' 币'));
  assert.equal((info.innerHTML.match(/class="ow-material/g)||[]).length,
    Object.keys(ship.surfaceCost).length+Object.keys(ship.orbitalCost).length);
  for (const [i,id] of ['surface_shipyard','orbital_port','trade_starport'].entries()) {
    actions[i].click();
    assert.equal(choices.at(-1)[2],id);
  }
}
assert.equal(JSON.stringify(g.inv),wallet);
console.log('[PASS] Six live construction comparisons reflect both bills, market savings and free navigation');

const channel=Registry.getSyncChannel('planet_works');
const serialize=()=>JSON.parse(JSON.stringify(channel.serializeHost(g)));
const data=serialize();
assert.equal(data.rows.length,2);
assert(!JSON.stringify(data).includes('hull_keel'));
assert(!JSON.stringify(data).includes('rocketPayload'));
const guest={
  worlds:{surface:World.createSurfaceWorld(178321,{wildernessStart:true})},inv:{hull_keel:19},activeLayer:'surface',
  multiplayer:{connected:true,isHost:false,roomId:'work-board',hostId:'home'},power:{gen:0},
  megastructures:{structures:[],pendingLaunches:[]},_coopSaveIsolated:true,
};
guest.ui={game:guest};
function receive(payload,rev,playerId='home') {
  return Net.handleIncomingStateSync(guest,{playerId,payload:{rev,channels:{planet_works:payload}}});
}
const guestBefore=JSON.stringify(guest.megastructures);
assert.equal(receive(data,1,'elsewhere').reason,'untrusted_sync_sender');
assert.equal(Works.visibleMegastructures(guest).structures.length,0);
assert(receive(data,1).applied.includes('planet_works'));
const projected=()=>placeFacilities(guest,null,null,ctr,true);
assert.equal(projected().length,2);
const preview=projected().find(t=>t.kind==='rocket_starport');
assert.equal(preview.flight.quantity,3);
assert(preview.powered);
assert(draw(guest).layers.some(layer=>layer[0]===bank.orbital_rocket));
const previewDock=dock(guest,selection,{...planet,megas:projected()});
assert(!previewDock.find('装载与点火'));
assert(previewDock.find('实景定位'));
assert(!dock(guest,{kind:'works_plan',id:'terraforming_nexus'},naked).find('选址营造'));
assert.deepEqual(receive({live:0,rows:[]},1).applied,[]);
assert.equal(projected().length,2);
const poisoned=structuredClone(data);
poisoned.rows[1][0]=1024;
assert.equal(channel.hydrateGuest(guest,poisoned),false);
assert.equal(channel.hydrateGuest(guest,{...data,rows:[...data.rows,...data.rows]}),false);
assert.equal(channel.hydrateGuest(guest,{...data,rows:Array(65).fill(data.rows[0])}),false);
assert.equal(projected().length,2);
guest.multiplayer.roomId='other-room';
assert.equal(projected().length,0);
guest.multiplayer.roomId='work-board';
assert.equal(projected().length,2);
const conflict=JSON.parse(JSON.stringify(guest.inv));
Works.updateMegastructures(g,6);
assert.equal(portSite().flight,null);
g.power.ratio=0;
assert(receive(serialize(),2).applied.includes('planet_works'));
assert(projected().every(t=>!t.flight&&!t.powered));
assert(draw(guest).layers.every(layer=>layer[0]!==bank.orbital_rocket));
assert.deepEqual(guest.inv,conflict);
assert.equal(guestBefore,JSON.stringify(guest.megastructures));
guest.multiplayer.isHost=true;
channel.onHostMigrate(guest,true);
assert.equal(Works.visibleMegastructures(guest),guest.megastructures);
assert.equal(channel.hydrateGuest(guest,data),false);
assert(guest._coopSaveIsolated);
assert.equal(guestBefore,JSON.stringify(guest.megastructures));
console.log('[PASS] Read-only projection honors sender, revision, room, grid, launch delivery and host promotion without copying a wallet');
