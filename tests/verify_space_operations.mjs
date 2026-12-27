import assert from 'node:assert/strict';
import * as Space from '../js/spacebattle.js';
import * as Port from '../js/starportIndustry.js';
import * as Ops from '../js/spaceOperations.js';
import * as Save from '../js/saveMigrator.js';
import { ITEMS } from '../js/config.js';

const noop=()=>{};
const elements=new Map();
const drawing=new Proxy({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:()=>({addColorStop:noop}), createRadialGradient:()=>({addColorStop:noop}),
  measureText:t=>({width:t.length*7}),
},{get:(obj,k)=>k in obj?obj[k]:noop});
function element(tag) {
  const bySelector=new Map();
  return {tagName:tag.toUpperCase(),dataset:{},style:{},children:[],innerHTML:'',
    remove(){elements.delete(this.id);},appendChild(el){this.children.push(el); if (el.id) elements.set(el.id,el);return el;},
    classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},
    getContext:()=>drawing, toDataURL:()=>'',addEventListener(k,fn){this[k]=fn;},
    setAttribute:noop,getAttribute:noop,removeEventListener:noop,querySelectorAll:()=>[],
    querySelector(key){if(!bySelector.has(key)) bySelector.set(key,element('span'));return bySelector.get(key);},
  };
}
globalThis.ImageData??=class {constructor(data,w,h){this.data=data;this.width=w;this.height=h;}};
globalThis.window={innerWidth:1280,innerHeight:720,devicePixelRatio:1,addEventListener:noop,removeEventListener:noop};
globalThis.document={head:element('head'),body:element('body'),createElement:element,
  getElementById:id=>elements.get(id),querySelector:()=>null,querySelectorAll:()=>[],addEventListener:noop,removeEventListener:noop};

function pilot({ships=true,realm=2}={}) {
  const sw={tiles:[],layer:'surface',w:64,h:64,spawnX:32,spawnY:32};
  const g={day:2,year:1,era:2,seasonIdx:0,timeOfDay:13,running:true,paused:false,speed:1,
    activeLayer:'surface',worlds:{surface:sw},world:sw,keys:{},isHost:true,
    canvas:{width:1280,height:720,getBoundingClientRect:()=>({width:1280,height:720})},
    player:{x:1024,y:1024,realm,qi:100,hp:160,maxHp:160,maxQi:100,weapon:'wood_sword',armor:'cloth_robe',activeBuffs:[]},
    disciples:[],beasts:[],enemies:{surface:[],cavern:[],siege:[]},projectiles:[],effects:[],particles:[],floats:[],lootDrops:[],
    inv:{credits:4000,battery:10,iron:16,chip:4,copper:9,spirit_stone:11}, ITEMS,
    cosmos:{pendingRelicChoices:null,relics:[],nodes:[]},ownedEquip:['wood_sword','cloth_robe'],unlockedTechs:[],
    stats:{kills:0,achievements:{}},ui:{updateHud:noop,closeModal:noop},audio:{play:noop,setMood:noop,setBossPhase:noop},
    getCurrentWorld:()=>sw,addItem(id,n) {this.inv[id]=(this.inv[id]||0)+n;return true;},
    toast:noop,addLog:noop,syncBackpack:noop,spawnFloat:noop,spawnParticles:noop,unloadOrbitalFreight(goods){this.loose=goods;},
  };
  if (ships) assert(Port.orderStarship(g,'buy','swift_corvette').ok);
  return g;
}
const launch=(g,id,mode)=>Port.launchSpaceZone(g,id,Space.startSpaceBattle,mode);
const key=(g,code='KeyC')=>Space.handleSpaceBattleKeyDown(g,code);
function frames(g,n,fps=60) {
  for(let i=0;i<Math.round(n*fps);i++) Space.updateSpaceBattle(g,1/fps);
}
function approach(g,sb) {
  const op=sb.fieldOp;
  assert.equal(key(g),true);
  assert(op.approach);
  for(let i=0;i<300 && op.approach;i++) Space.updateSpaceBattle(g,1/60);
  assert(!op.approach);
  assert.equal(op.phase,'ready');
}
function seeded(value,callback) {
  const rnd=Math.random;
  let state=value>>>0;
  Math.random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  try{return callback();}finally{Math.random=rnd;}
}
function steer(g,sb,goal) {
  const f=sb.flagship,dx=goal.x-f.x,dy=goal.y-f.y;
  g.keys={KeyW:dy < -24,KeyS:dy>24,KeyA:dx < -24,KeyD:dx>24};
}
function convoy(g,sb,guard=true,shoot=true,fps=60) {
  const op=sb.fieldOp,f=sb.flagship;
  for(let i=0;i<45*fps && op.phase==='active';i++) {
    steer(g,sb,op.point);
    if(guard && op.guard<=0 && op.cooldown<=0 && f.shield>f.maxShield*.15 && Math.hypot(op.point.x-f.x,op.point.y-f.y)<210) key(g);
    const target=sb.enemies[0];
    if(shoot && target){
      sb._mouseViaHandler=true;
      sb.mouseScreenX=target.x-sb.camera.x+640;
      sb.mouseScreenY=target.y-sb.camera.y+360;
      sb.mouseDown=true;
    }
    Space.updateSpaceBattle(g,1/fps);
  }
}
const mine='asteroid_belt',yard='derelict_graveyard',port='trade_starport';
function start(g,id,mode) {
  const sb=launch(g,id,mode);
  assert.equal(sb.fieldOp.def,Ops.FIELD_KITS[id]);
  const before={...g.inv};
  approach(g,sb);
  assert.deepEqual(g.inv,before,'navigation has no fee');
  assert.equal(key(g),true);
  assert.equal(sb.fieldOp.phase,'active');
  assert.equal(Space.handleSpaceBattleKeyDown(g,'KeyC',true),true);
  assert.equal(sb.fieldOp.phase,'active','holding down C cannot start and finish');
  Space.renderSpaceBattle(drawing,g.canvas,g);
  return sb;
}
function home(g) {
  assert(key(g,'KeyH'));
  assert(!g.spaceBattle);
  assert.equal(g.activeLayer,'surface');
}
for(const fps of [30,60,120]) seeded(42,()=>{
  const g=pilot(),fuel=g.inv.battery;
  const sb=start(g,mine);
  assert.equal(g.inv.battery,fuel-1);
  frames(g,2.5,fps);
  assert.equal(sb.fieldOp.depth,2);
  assert.equal(sb.fieldOp.reserve,6);
  assert.equal(sb.cargoUsed,0);
  assert(!g.inv.iron_ore);
  assert(Ops.controlOperation(g).ok);
  assert.equal(sb.cargoUsed,6);
  assert.equal(Ops.controlOperation(g).reason,'settled');
  assert.equal(sb.cargoUsed,6);
  home(g);
  assert.equal(g.inv.iron_ore,4);
  assert.equal(g.starportIndustry.fieldOps.drill.cleared,1);
  assert.equal(g.starportIndustry.fieldOps.drill.best,2);
  assert.equal(Port.unloadSpaceCargo(g,sb,100).delivered,0);
  assert.equal(g.inv.iron_ore,4);
});
{
  const g=pilot(),sb=launch(g,mine);
  g.inv.battery=0;
  approach(g,sb);
  assert.equal(Ops.controlOperation(g).reason,'materials');
  g.inv.battery=1;
  sb.cargoUsed=sb.cargoCapacity-3;
  assert.equal(Ops.controlOperation(g).reason,'cargo');
  assert.equal(g.inv.battery,1);
  sb.cargoUsed=sb.cargoCapacity-6;
  key(g);
  frames(g,1.3);
  const f=sb.flagship;
  sb.orePickups.push({x:f.x,y:f.y,itemId:'copper_ore',qty:12,vx:0,vy:0});
  frames(g,0.1);
  assert.equal(sb.zoneLootBag.copper_ore,2,'ore pickups respect pending drill samples');
  frames(g,1.1);
  assert.equal(sb.fieldOp.phase,'secured');
  assert.equal(sb.cargoUsed,sb.cargoCapacity);
  home(g);
  assert.equal(g.inv.copper_ore,2);
  assert.equal(g.inv.iron_ore,4);
}
{
  const g=pilot(),sb=start(g,mine);
  const f=sb.flagship;
  sb.orePickups.push({x:f.x,y:f.y,itemId:'copper_ore',qty:2,vx:0,vy:0});
  frames(g,7.75);
  assert.equal(sb.fieldOp.phase,'lost');
  assert.equal(sb.fieldOp.reserve,0);
  assert(f.shield<f.maxShield);
  home(g);
  assert.equal(g.inv.copper_ore,2,'a burned drill cannot destroy ore already in the hold');
  assert.equal(g.starportIndustry.fieldOps.drill.cleared,0);
}
{
  const g=pilot({ships:false,realm:6});
  const sb=start(g,mine,'body_transcend');
  assert(sb.bodyFlight && !sb.allies.length);
  assert.equal(g.player.qi,88);
  assert.equal(g.inv.battery,10);
  frames(g,7.02);
  assert.equal(sb.fieldOp.depth,5);
  home(g);
  assert.equal(g.inv.void_crystal,1,'H can secure the last stratum');
  assert.equal(g.starportIndustry.fieldOps.drill.best,5);
}
console.log('[PASS] real launch, piloting, fee, staged hold, early extraction, overheating and body flight');

seeded(24,()=>{
  const g=pilot(),sb=start(g,yard);
  const op=sb.fieldOp;
  assert(op.attached);
  assert.equal(g.inv.iron,14);
  assert(key(g));
  assert(!op.attached);
  assert(key(g));
  assert.equal(g.inv.iron,14,'cannot double-charge a reattached cable');
  g.keys={KeyA:true};
  key(g,'ShiftLeft');
  frames(g,0.1);
  assert(!op.attached,'a warp beyond cable reach breaks it');
  g.keys={};
  key(g);
  frames(g,1.5);
  key(g);
  assert(op.attached);
  for(let i=0;i<600 && op.attached;i++) {
    steer(g,sb,op.destination);
    Space.updateSpaceBattle(g,1/60);
  }
  assert(!op.attached);
  assert.equal(op.integrity,1);
  assert.equal(op.phase,'active');
  Port.updateSpaceZoneObjects(g,sb,43);
  assert.equal(op.phase,'lost');
  home(g);
  assert(!g.inv.mech_core);
});
seeded(48,()=>{
  const g=pilot(),sb=start(g,yard);
  const op=sb.fieldOp;
  for(let i=0;i<1200 && op.phase==='active';i++) {
    const target=op.mines.find(m=>m.hp>0);
    sb.mouseDown=!!target;
    if (target) {
      sb._mouseViaHandler=true;
      sb.mouseScreenX=target.x-sb.camera.x+640;
      sb.mouseScreenY=target.y-sb.camera.y+360;
    } else steer(g,sb,op.destination);
    Space.updateSpaceBattle(g,1/60);
  }
  assert(op.mines.every(m=>m.hp<=0 && m.fuse===null));
  assert.equal(op.integrity,2);
  assert.equal(op.phase,'secured');
  assert(!g.inv.mech_core);
  assert.equal(sb.zoneLootBag.mech_core,1);
  home(g);
  assert.equal(g.inv.mech_core,1);
  assert.equal(g.starportIndustry.fieldOps.tow.cleared,1);
  assert(g.starportIndustry.fieldOps.tow.best>0);
});
console.log('[PASS] dynamic cable, reattachment, timed mines, deliberate gun clearance and cargo delivery');

seeded(1,()=>{
  const g=pilot(),before=g.inv.credits;
  const sb=start(g,port),op=sb.fieldOp;
  assert.equal(g.inv.credits,before-80);
  frames(g,0.04);
  assert.equal(Port.orderStarship(g,'sell').reason,'not_docked');
  const shield=sb.flagship.shield;
  assert(Ops.controlOperation(g).ok);
  assert(sb.flagship.shield<shield);
  assert.equal(Ops.controlOperation(g).reason,'cooldown');
  assert(Ops.hitCourier(sb,{team:'enemy',...op.point,dmg:200}));
  assert.equal(op.hp,op.maxHp,'transferred shield catches hits');
  convoy(g,sb);
  assert.equal(op.phase,'secured');
  assert(op.score>0 && op.score<=100);
  assert.equal(sb.enemies.length,0,'free trade resumes without lingering enemies');
  assert(!sb.projectiles.some(p=>p.team==='enemy'));
  assert.equal(g.inv.credits,before-80,'rewards travel in cargo until return');
  home(g);
  assert.equal(g.inv.credits,before+140+Math.round(op.score*2.2));
  assert.equal(g.starportIndustry.fieldOps.escort.best,op.score);
});
seeded(3,()=>{
  const g=pilot(),before=g.inv.credits;
  const sb=start(g,port);
  frames(g,3);
  assert.equal(sb.fieldOp.guard,0);
  assert(Ops.hitCourier(sb,{team:'enemy',...sb.fieldOp.point,dmg:500}));
  frames(g,0.08);
  assert.equal(sb.fieldOp.phase,'lost');
  home(g);
  assert.equal(g.inv.credits,before-80);
  assert.equal(g.starportIndustry.fieldOps.escort.cleared,0);
  start(g,port);
  home(g);
  assert.equal(g.inv.credits,before-160,'abandoning a contract forfeits its deposit once');
});
console.log('[PASS] optional escort, enemy fire, manual shield sharing, deposit risk and condition-based pay');

{
  const g=pilot({ships:false});
  g.inv.copper_ore=2;
  const sb=launch(g,port);
  approach(g,sb);
  assert(sb.tradeStation.inDockRange);
  assert.equal(Ops.controlOperation(g).reason,'shuttle');
  assert.equal(g.inv.credits,4000);
  assert.equal(Port.orderStarship(g,'sell').units,2);
  assert.equal(g.inv.copper_ore,0);
  const n=sb.allies.length;
  assert(Port.orderStarship(g,'buy','swift_corvette').ok);
  assert(!sb.fieldOp.shuttle);
  assert.equal(sb.allies.length,n+1);
  const paid=g.inv.credits;
  assert(Ops.controlOperation(g).ok);
  assert.equal(g.inv.credits,paid-80);
  assert.equal(Port.orderStarship(g,'buy','swift_corvette').reason,'not_docked');
  home(g);
}
{
  const g=pilot({ships:false,realm:6});
  const sb=start(g,port,'body_transcend');
  assert(sb.bodyFlight && !sb.allies.length);
  assert.equal(g.inv.credits,3920);
  home(g);
}
console.log('[PASS] shuttle trade, immediate purchase and deployment, body flight escort exception');

function site(g,id,powered=true) {
  const x=g.world.tiles.length;
  const building={id,powered};
  g.world.tiles.push([{building,x,y:0}]);
  return building;
}
{
  const g=pilot();
  const fit=()=>Port.orderStarship(g,'outfit',mine);
  assert.equal(fit().reason,'no_clearance');
  const sb=start(g,mine);
  frames(g,2.5);
  assert.equal(fit().reason,'in_flight');
  home(g);
  assert.equal(fit().reason,'no_yard');
  const dock=site(g,'surface_shipyard',false);
  assert.equal(fit().reason,'no_yard');
  dock.powered=true;
  g.coreOverhaul={pocket:{copper:4}};
  const before={...g.inv};
  assert.equal(fit().reason,'insufficient_materials');
  assert.deepEqual(g.inv,before);
  g.coreOverhaul.pocket.copper=3;
  assert(fit().ok);
  assert.equal(g.inv.copper,3);
  assert.equal(g.coreOverhaul.pocket.copper,3);
  assert(!g.coreOverhaul.stored.copper);
  assert.equal(g.coreOverhaul.stored.iron,g.inv.iron);
  assert.equal(g.inv.iron,before.iron-8);
  assert.equal(g.inv.spirit_stone,before.spirit_stone-4);
  assert.equal(fit().reason,'installed');
  assert.equal(g.inv.iron,before.iron-8);
  delete g.coreOverhaul;
  const x=Save.serializeExtensions(g);
  assert(x.starport_industry.data.fieldOps.drill.fitted);
  const next=pilot({ships:false});
  Save.hydrateExtensions(next,x);
  const oldRecords=next.starportIndustry.fieldOps;
  assert.deepEqual(oldRecords,g.starportIndustry.fieldOps);
  site(next,'orbital_elevator_base');
  const s=start(next,mine);
  assert(s.fieldOp.fitted);
  frames(next,6.15);
  assert.equal(s.fieldOp.depth,5,'powered elevator speeds extraction');
  frames(next,2.2);
  assert.equal(s.fieldOp.phase,'active','cooler extends extraction window');
  key(next);
  home(next);
  assert.equal(next.starportIndustry.fieldOps.drill.best,5);
  assert.equal(next.starportIndustry.fieldOps.drill.cleared,2);
  delete x.starport_industry.data.fieldOps;
  Save.hydrateExtensions(next,x);
  assert.deepEqual(next.starportIndustry.fieldOps,Ops.packFlightRecords());
  assert.equal(next.starportIndustry.fleet.length,1);
  next.starportIndustry.fieldOps.drill.cleared=5;
  Save.hydrateExtensions(next,null);
  assert.deepEqual(next.starportIndustry.fieldOps,Ops.packFlightRecords());
  assert.equal(next.starportIndustry.fleet.length,0);
  assert(!Ops.packFlightRecords({drill:{cleared:NaN,fitted:true}}).drill.fitted);
}
console.log('[PASS] duty record, powered workshop, warehouse costs, cooler, elevators and legacy slots');

{
  const g=pilot();
  const sb=start(g,mine);
  frames(g,2.5);
  key(g);
  sb.flagship.hp=0;
  Space.endSpaceBattle(g,false);
  assert.equal(g.inv.iron_ore,2);
  assert.equal(g.starportIndustry.fieldOps.drill.cleared,0,'no engineering credit if flagship lost');
  assert.equal(Ops.controlOperation(g).reason,'inactive');
  assert.equal(Port.unloadSpaceCargo(g,sb,100).delivered,0);
  assert.equal(g.inv.iron_ore,2);
}
{
  const g=pilot();
  const sb=start(g,mine);
  frames(g,2.5);
  const unload=Port.unloadSpaceCargo(g,sb,1,goods=>{ g.loose=goods; });
  assert.deepEqual(unload,{delivered:1,loose:5,lost:0});
  assert.deepEqual(g.loose,{iron_ore:3,spirit_stone:2});
  assert.equal(g.inv.iron_ore,1);
  assert.equal(Ops.controlOperation(g).reason,'inactive');
  home(g);
  assert.equal(g.starportIndustry.fieldOps.drill.cleared,1);
}
console.log('[PASS] destroyed flagship, protected clearance, full warehouse and single delivery');
{
  const g=pilot();
  g.starportIndustry.orbitalStarportLevel=1;
  g.starportIndustry.fieldOps.tow.cleared=1;
  assert.equal(Port.orderStarship(g,'outfit',yard).reason,'insufficient_materials');
  g.inv.servo_motor=2;
  assert(Port.orderStarship(g,'outfit',yard).ok);
  assert.equal(g.inv.servo_motor,1);
  site(g,'surface_shipyard');
  const tow=start(g,yard);
  assert.equal(tow.fieldOp.limit,198+18+44);
  assert.equal(tow.fieldOp.load.alloy_plate,5);
  home(g);
  const station=pilot();
  station.starportIndustry.orbitalStarportLevel=2;
  station.starportIndustry.fieldOps.escort.cleared=1;
  site(station,'planetary_dyson_relay');
  assert(Port.orderStarship(station,'outfit',port).ok);
  const s=start(station,port);
  assert.equal(s.fieldOp.maxHp,210+60+30);
  const points=s.flagship.shield;
  assert(Ops.controlOperation(station).ok);
  assert.equal(s.fieldOp.guard,4.3);
  assert.equal(s.flagship.shield,points-Math.ceil(s.flagship.maxShield*0.09));
  home(station);
}
console.log('[PASS] orbital yard, servo winch, salvage bonus, relay and shield fitting');
{
  const g=pilot();
  const sb=launch(g,mine);
  approach(g,sb);
  g.isHost=false;
  assert.equal(Ops.controlOperation(g).reason,'host_only');
  assert.equal(Ops.operate(g,sb).reason,'host_only');
  assert.equal(g.inv.battery,10);
  g.multiplayer={isHost:false,connected:true,playerId:'guest',roomCode:'orbit',_awaitingGuestWorld:true};
  assert.equal(Ops.controlOperation(g).reason,'world_not_ready');
  g.multiplayer._awaitingGuestWorld=false;
  assert.equal(Ops.controlOperation(g)._mode,'actor');
  assert.equal(g.inv.battery,9);
  frames(g,1.3);
  home(g);
  assert.equal(g.inv.iron_ore,4);
  g.starportIndustry.orbitalStarportLevel=1;
  assert.equal(Port.orderStarship(g,'outfit',mine)._mode,'actor');
  assert.equal(g.inv.iron,8);
}
{
  const g=pilot();
  g.multiplayer={isHost:true,connected:true,playerId:'leader',roomCode:'orbit'};
  const sb=launch(g,'blockade_fleet');
  assert.equal(sb.coop.role,'flagship');
  assert(!sb.fieldOp);
  assert.equal(Ops.controlOperation(g).reason,'inactive');
  assert.equal(g.inv.battery,10);
  Space.endSpaceBattle(g,false);
}
console.log('[PASS] actor-local authority, world hydration guard and co-op blockade isolation');

for (const leg of [1,2]) seeded(5,()=>{
  const g=pilot({ships:false,realm:6});
  const ledger=Port.ensureStarportState(g);
  ledger.fieldOps.drill.cleared=leg;
  ledger.fieldOps.tow.cleared=leg;
  ledger.fieldOps.escort.cleared=leg;
  const skipped=launch(g,mine,'body_transcend').fieldOp.itinerary;
  home(g);
  const sb=start(g,mine,'body_transcend');
  assert.equal(sb.fieldOp.itinerary,skipped,'returning empty cannot reroll the next route');
  frames(g,leg===1?6.55:8.05);
  assert.equal(sb.fieldOp.depth,5);
  home(g);
  assert.equal(g.inv.spirit_ore,leg===1?3:6);
  assert.equal(ledger.totalOresMinedInSpace,leg===1?17:11);
  const tow=start(g,yard,'body_transcend');
  assert.equal(tow.fieldOp.mines.length,4);
  assert.equal(Math.sign(tow.fieldOp.destination.y-tow.fieldOp.point.y),leg===1?-1:0);
  home(g);
  const trip=start(g,port,'body_transcend');
  frames(g,0.75);
  Space.renderSpaceBattle(drawing,g.canvas,g);
  convoy(g,trip);
  assert.equal(trip.fieldOp.phase,'secured');
  home(g);
  assert.equal(ledger.fieldOps.escort.cleared,leg+1);
});
console.log('[PASS] replayable route rotation, alternative seams, minefields and ambush headings');
