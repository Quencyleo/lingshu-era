import assert from 'node:assert/strict';
import * as Space from '../js/spacebattle.js';
import * as Port from '../js/starportIndustry.js';
import * as Ops from '../js/spaceOperations.js';
import * as Save from '../js/saveMigrator.js';
import {drawing,pilot,launch,key,frames,approach,seeded,steer,convoy,mine,yard,port,start,home} from './spaceFixture.mjs';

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

{
  for (const bp of Object.values(Port.STARSHIP_BLUEPRINTS)) {
    const g=pilot({ships:false});
    const dock=site(g,'surface_shipyard',false);
    Object.assign(g.inv,bp.surfaceCost,{credits:bp.buyCredits});
    const before={...g.inv};
    const forge=()=>Port.orderStarship(g,'surface',bp.id);
    const offer=()=>Port.getShipQuote(g,bp.id);
    assert.equal(offer().canSurface,false);
    assert.match(offer().surfaceHint,/停电/);
    assert.equal(forge().reason,'no_power');
    dock.powered=true;
    dock.opStatus='no_power';
    assert.equal(forge().reason,'no_power');
    assert.deepEqual(g.inv,before);
    assert.equal(g.starportIndustry.fleet.length,0);
    assert.ok(offer().canBuy);
    assert.ok(Port.orderStarship(g,'buy',bp.id).ok);
    assert.equal(g.inv.credits,0);
    const twin=site(g,'surface_shipyard',true);
    twin.isBlueprint=true;
    assert.equal(forge().reason,'no_power');
    twin.isBlueprint=false;
    const fac=Port.scanSurfaceAerospaceFacilities(g);
    assert.equal(fac.shipyards,2);
    assert.equal(fac.poweredShipyards,1);
    assert.ok(offer().canSurface);
    assert.ok(forge().ok);
    assert.equal(g.starportIndustry.fleet.length,2);
    for(const id of Object.keys(bp.surfaceCost)) assert.equal(g.inv[id]||0,0);
  }
  console.log('[PASS] 六舰断电拒造、不扣料、直购仍可用、另一座通电船坞可接单');
}
{
  const g=pilot({ships:false}), lift=site(g,'orbital_elevator_base',false);
  const quote=lv=>Port.getOrbitalStarportUpgradeCost(lv,Port.scanSurfaceAerospaceFacilities(g));
  for(let lv=0;lv<3;lv++) {
    lift.powered=false;
    const full=Port.getOrbitalStarportUpgradeCost(lv);
    assert.deepEqual(quote(lv),full);
    lift.powered=true;
    lift.opStatus='no_power';
    assert.deepEqual(quote(lv),full);
    delete lift.opStatus;
    const cut=quote(lv);
    for(const [id,n] of Object.entries(full)) assert.equal(cut[id],Math.round(n*.75));
    g.inv={...cut};
    lift.powered=false;
    assert.equal(Port.orderStarship(g,'upgrade').reason,'insufficient_materials');
    assert.deepEqual(g.inv,cut);
    lift.powered=true;
    assert.ok(Port.orderStarship(g,'upgrade').ok);
    assert.equal(g.starportIndustry.orbitalStarportLevel,lv+1);
    for(const id of Object.keys(cut)) assert.equal(g.inv[id]||0,0);
  }
  const h=pilot({ships:false});
  site(h,'orbital_elevator_base',false);
  h.inv=Port.getOrbitalStarportUpgradeCost(0);
  assert.ok(Port.orderStarship(h,'upgrade').ok);
  assert.equal(h.inv.credits||0,0);
  console.log('[PASS] 天梯断电按原价、复电约七五折，三级星港报价与实扣一致');
}
