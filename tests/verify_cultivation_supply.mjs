import assert from 'node:assert/strict';
import {scene, X, Y, tick} from './duelFixture.mjs';
import {LingShuGame} from '../js/game.js';
import * as Realm from '../js/realm.js';
import * as Core from '../js/coreOverhaul.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import {craftRecipe} from '../js/sandboxFusion.js';
import {RECIPES, TECHS} from '../js/config.js';
import {breakthroughSource, openBreakthroughSource} from '../js/visualUiCodex.js';

const copy=value=>JSON.parse(JSON.stringify(value));
function session(realm=2) {
  const g=scene('steel_sword',realm);
  g.worlds.cavern=null;
  Object.assign(g,{inv:{},ownedEquip:['steel_sword'],noiseLevel:0,day:14,era:1,
    unlockedTechs:['agriculture','alchemy_array'],stats:{kills:0,breakthroughs:0,craftsDone:0}});
  g.addItem=LingShuGame.prototype.addItem;
  Core.ensureCoreOverhaulState(g);
  home(g);
  const stats=Entities.getPlayerStats(g);
  Object.assign(g.player,{hp:stats.maxHp,maxHp:stats.maxHp,qi:stats.maxQi,maxQi:stats.maxQi});
  return g;
}
function home(g) {
  g.player.x=(g.worlds.surface.spawnX+.5)*32;
  g.player.y=(g.worlds.surface.spawnY+.5)*32;
}
function construct(world,id,x,y,extra={}) {
  const result=World.placeMultiTileBuilding(world,x,y,id,{force:true,playerBuilt:true,...extra});
  assert(result.ok,id+' '+result.reason);
  return World.getTile(world,x,y).building;
}
function buildSect(g) {
  for(let i=0;i<8;i++) construct(g.world,i===0?'alchemy_stove':'wall',9+i*3,26);
}
function craft(g,id) {
  const def=RECIPES.find(r=>r.id===id);
  for (const [item,n] of Object.entries(def.in)) g.addItem(item,n);
  const before={...g.inv};
  assert(craftRecipe(g,id).ok,id);
  for (const [item,n] of Object.entries(def.in)) assert.equal(g.inv[item],before[item]-n);
}
function needs(g,id) {
  const m=Core.evaluateBreakthroughRequirements(g).missing.find(m=>m.req?.id===id || m.req?.anyOf?.includes(id));
  assert(m,id);
  return breakthroughSource(g,m);
}
function whenFixed(fn) {
  const original=Math.random;
  try { Math.random=()=>.73; fn(); } finally { Math.random=original; }
}

function verifyHome(g,buildings,storage) {
  const requirements=Core.evaluateBreakthroughRequirements(g);
  assert.equal(requirements.pillars.find(p=>p.kind==='building_count').have,buildings);
  assert.equal(Core.getWarehouseCapacity(g).maxUnits,storage);
}

{
  const g=session(3);
  const seed=12761;
  const cavern=World.createCavernWorld(seed+77);
  const cavePayload=World.serializeWorld(cavern);
  const restore=data=>LingShuGame.prototype._hydrateSavedWorlds(copy(data));
  for(const [origin,scenario,buildings,storage] of [
    [{},'classic_sect',5,780],
    [{humbleStart:true},null,1,260],
    [{wildernessStart:true,landingSite:'iron_highland',mapStrategy:'red_mesa',hilliness:'mountainous',
      planetLon:-63.4,planetLat:0,planetBiomeId:'red_mesa',planetBiomeName:'红岩台地',planetTempC:12.5},'crashlanded',0,260],
  ]) {
    const w=World.createSurfaceWorld(seed,origin);
    g.worlds={surface:w,cavern};
    verifyHome(g,buildings,storage);
    const openingConfig=scenario ? {...origin,seed,scenario} : null;
    const data={openingConfig,worlds:{surface:World.serializeWorld(w),cavern:cavePayload}};
    for(const legacy of [false,true]) {
      if(legacy) {
        delete data.worlds.surface.wildernessStart;
        for(const key of Object.keys(origin)) if(key!=='humbleStart') delete data.worlds.surface[key];
      }
      g.worlds=restore(data);
      verifyHome(g,buildings,storage);
      const loaded=g.worlds.surface;
      for(const key of Object.keys(origin)) assert.equal(loaded[key],origin[key],key);
      // An unmodified patch of the original landing site and an undiscovered chunk must both match.
      for(const [x,y] of [[45,40],[38,43],[44,50],[121,-80]]) {
        const a=World.getTile(w,x,y,true),b=World.getTile(loaded,x,y,true);
        assert.deepEqual([a.ground,a.biome,a.rock?.type,a.building?.id],[b.ground,b.biome,b.rock?.type,b.building?.id]);
      }
      const again={worlds:{surface:World.serializeWorld(loaded),cavern:cavePayload}};
      g.worlds=restore(again);
      verifyHome(g,buildings,storage);
      assert.equal(again.worlds.surface.wildernessStart,!!origin.wildernessStart);
    }
  }
  // Keep the removed original palace, its replacement and untagged underground buildings distinct.
  const w=World.createSurfaceWorld(seed);
  const cx=w.spawnX, cy=w.spawnY;
  const removed=World.removeMultiTileBuilding(w,cx,cy-5);
  assert(removed.ok && removed.id==='sect_palace');
  assert(World.removeMultiTileBuilding(w,cx+4,cy-4).ok);
  construct(w,'bed_house',cx+19,cy-8);
  construct(w,'wall',cx+4,cy-4);
  construct(cavern,'storage_chest',cx+17,cy,{playerBuilt:false});
  construct(cavern,'campfire',cx+17,cy+2,{playerBuilt:false});
  for (const [i,flag] of ['townOwned','ancient','dormant','hostile','blueprint','isBlueprint','isPart'].entries()) {
    const b=construct(w,'storage_chest',cx-10+i,cy+1,{[flag]:true});
    assert(!Core.isCampStorage(b));
  }
  const broken=construct(w,'storage_chest',cx-1,cy+1);
  broken.hp=0;
  assert(!Core.isCampStorage(broken));
  g.worlds={surface:w,cavern};
  verifyHome(g,7,740);
  const older={openingConfig:{scenario:'classic_sect',seed},
    worlds:{surface:World.serializeWorld(w),cavern:World.serializeWorld(cavern)}};
  delete older.worlds.surface.wildernessStart;
  g.worlds=restore(older);
  verifyHome(g,7,740);
  assert(!World.getTile(g.worlds.surface,cx,cy-5).building);
  assert.equal(World.getTile(g.worlds.surface,cx+4,cy-4).building.id,'wall');
  assert.equal(World.getTile(g.worlds.surface,cx+19,cy-8).building.id,'bed_house');
  older.openingConfig={scenario:'crashlanded',seed:seed+1,mapStrategy:'red_mesa'};
  assert(!restore(older).surface.wildernessStart);
  older.openingConfig.seed=seed;
  older.worlds.surface.wildernessStart=false;
  assert(!restore(older).surface.wildernessStart);
}
console.log('[PASS] Fresh and legacy starter sites, land generation, demolition, relocation and underground storage');

{
  const g=session(), ui={game:g,recipeFavOnly:true,craftRecipeFilter:'food',realmHardMode:true,
    openModal(...args){this.opened=args;}};
  function follow(action,...dest) {
    delete ui.opened;
    openBreakthroughSource(ui,action);
    assert.deepEqual(ui.opened,dest);
  }
  g.unlockedTechs=[];
  const material='pill_foundation';
  follow(needs(g,material).actions[0],'tech','tree');
  assert.equal(ui._selectedTechId,'alchemy_array');
  g.unlockedTechs.push('agriculture','alchemy_array');
  const routes=needs(g,material).actions;
  follow(routes[0],'craft','recipes');
  assert(!ui.recipeFavOnly && ui.craftRecipeFilter==='all' && ui._selectedRecipeId==='brew_found');
  follow(routes[1],'craft','recipes');
  assert.equal(ui._selectedRecipeId,'craft_boss_summon_bronze');
  follow(routes[2],'tech','bestiary');
  assert.equal(ui._selectedBestiaryId,'boss_bronze');

  for(let stage=2;stage<=6;stage++) {
    g.player.realm=stage;
    for(const m of Core.evaluateBreakthroughRequirements(g).missing.filter(m=>m.kind==='item')) {
      const route=breakthroughSource(g,m);
      assert(route?.actions.length,m.label);
      for(const a of route.actions) {
        if(a.kind==='recipe') assert(RECIPES.some(r=>r.id===a.key && r.out[a.item]),a.key);
        if(a.kind==='research') assert(TECHS.some(r=>r.id===a.key),a.key);
      }
    }
  }
  g.player.realm=3;
  const goal=needs(g,'realm_core').actions[0];
  follow(goal,'realm');
  assert(!ui.realmHardMode && !g.secretRealm?.active);
  g.expeditions={active:true};
  delete ui.opened;
  openBreakthroughSource(ui,goal);
  assert(!ui.opened);
  g.expeditions=null;
  g.addItem(material,2);
  Core.reconcilePocketAndStorage(g);
  g.player.x=X;
  const route=needs(g,material);
  assert.equal(route.stored,2);
  assert.match(route.tip,/仓中 2/);
  follow(route.actions[0],'inventory','grid');
  assert.equal(Core.accessibleUnits(g,material),0);
  home(g);
  assert.equal(Core.accessibleUnits(g,material),2);
}
console.log('[PASS] Missing costs link to live research, recipes, bestiary, realm choice and stored goods');

whenFixed(()=>{
  const g=session();
  buildSect(g);
  const p=g.player;
  p.cult=4800;
  assert(!Entities.triggerBreakthrough(g));
  craft(g,'brew_found');
  craft(g,'craft_boss_summon_bronze');
  assert(!Entities.triggerBreakthrough(g));
  assert.equal(g.inv.pill_foundation,1);
  g.addItem('spirit_stone',8);
  assert(Entities.triggerBreakthrough(g));
  assert.deepEqual([p.realm,p.cult,g.inv.pill_foundation,g.inv.spirit_stone],[3,0,0,0]);
  const bell='boss_summon_bronze';
  assert(Core.moveCargo(g,{itemId:bell,direction:'to_pocket',qty:1}).ok);
  p.x=X; p.y=Y;
  assert(g.useConsumable(bell));
  assert(!g.inv[bell]);
  const boss=g.enemies.surface[0];
  assert.equal(boss.typeId,'boss_bronze');
  for(let frame=0;frame<1200 && p.hp>0 && boss.hp>0;frame++) {
    const dx=boss.x-p.x,dy=boss.y-p.y;
    g.keys={KeyA:dx<-35,KeyD:dx>35,KeyW:dy<-35,KeyS:dy>35};
    if(Math.hypot(dx,dy)<57) Entities.playerAttack(g,boss.x,boss.y);
    Entities.updatePlayer(g,1/60);
    tick(g,1/60);
  }
  assert(p.hp>0 && boss.hp<=0);
  assert(!g.inv.boss_core_bronze && !g.inv.pill_foundation);
  assert(g.lootDrops.some(d=>d.itemId==='boss_core_bronze' && d.qty===1));
  assert(g.lootDrops.some(d=>d.itemId==='pill_foundation' && d.qty===1));
  for(let i=0;i<240;i++){
    g.simElapsed+=1/60;
    g.elapsed+=1/60;
    Entities.updateLootDrops(g,1/60);
  }
  assert.equal(g.inv.boss_core_bronze,1);
  assert.equal(g.inv.pill_foundation,1);
  p.cult=14500;
  assert(!Entities.triggerBreakthrough(g));
  assert.equal(g.inv.boss_core_bronze,1);
  home(g);
  craft(g,'brew_found');
  assert(Entities.triggerBreakthrough(g));
  assert.deepEqual([p.realm,p.cult,g.inv.boss_core_bronze,g.inv.pill_foundation],[4,0,0,0]);
  assert(!Entities.triggerBreakthrough(g));
});
console.log('[PASS] Paid brewing, foundation breakthrough, live steel sword hunt, pickup and exact golden core costs');

whenFixed(()=>{
  const g=session();
  const run=Realm.enterSecretRealm(g,'sword_ruin',{seed:12761});
  assert(run?.active);
  function move(dx,dy,deadZone) {
    g.keys={KeyA:dx<-deadZone,KeyD:dx>deadZone,KeyW:dy<-deadZone,KeyS:dy>deadZone};
  }
  function fight() {
    for(let i=0;i<60*40 && run.active && !run.currentRoom.cleared;i++) {
      const distance=e=>Math.hypot(e.x-run.px,e.y-run.py);
      const target=run.enemies.filter(e=>e.hp>0).sort((a,b)=>distance(a)-distance(b))[0];
      if(target) {
        run.aimX=target.x; run.aimY=target.y;
        move(target.x-run.px,target.y-run.py,25);
        run.mouseDown=distance(target)<95;
        if(distance(target)<110) Realm.handleSecretRealmKeyDown(g,'KeyQ');
      }
      Realm.updateSecretRealm(g,1/60);
    }
    assert(run.currentRoom.cleared && run.hp>0);
    assert(!g.inv.realm_core);
  }
  function enter(gate) {
    assert(gate);
    run.mouseDown=false;
    // Clear rooms allow F to choose the nearest branch without walking through a pillar.
    for(let i=0;i<300 && gate.kind==='extract' && Math.hypot(gate.x-run.px,gate.y-run.py)>16;i++) {
      move(gate.x-run.px,gate.y-run.py,5);
      Realm.updateSecretRealm(g,1/60);
    }
    g.keys={};
    const distance=p=>Math.hypot(p.x-run.px,p.y-run.py);
    if(gate.kind==='extract') assert(distance(gate)<24);
    assert(run.portals.every(p=>distance(p)>=distance(gate)));
    assert(Realm.handleSecretRealmKeyDown(g,'KeyF'));
  }
  fight();
  const first=run.lootBag.realm_core||0;
  enter(run.portals.find(p=>p.targetRoom?.type==='elite'));
  assert.equal(run.currentRoom.type,'elite');
  fight();
  assert.equal(run.lootBag.realm_core,first+1);
  enter(run.portals.find(p=>p.kind==='extract'));
  assert(!run.active);
  assert.equal(g.inv.realm_core,first+1);
  Realm.handleSecretRealmKeyDown(g,'KeyF');
  assert.equal(g.inv.realm_core,first+1);
  buildSect(g);
  for(let i=0;i<3;i++) craft(g,'brew_found');
  g.addItem('spirit_stone',8);
  g.player.cult=4800;
  assert(Entities.triggerBreakthrough(g));
  g.player.cult=14500;
  assert(Entities.triggerBreakthrough(g));
  assert.deepEqual([g.player.realm,g.inv.pill_foundation,g.inv.realm_core],[4,0,first]);
});
console.log('[PASS] Steel sword trial, elite portal and extraction using F, single settlement and core substitution');

for (let realm=3;realm<=7;realm++) {
  const g=session(realm);
  const p=g.player;
  p.x=X; p.y=Y;
  p.swordFlight=true;
  delete p.swordFlightHeight;
  for (const t of g.world.tiles[24].slice(49,53)) Object.assign(t,{rock:{type:'granite',hp:120},ground:'mountain'});
  assert(World.isTileBlocked(g.world,49,24));
  const before=p.qi;
  g.keys.KeyD=true;
  for(let i=0;i<60;i++) Entities.updatePlayer(g,1/60);
  if (realm===3) assert(p.x-X<17 && !p.swordFlight);
  else {
    assert(p.swordFlight && p.x-X>150);
    assert(Math.abs(before-p.qi-Entities.flightQiRate(g))<.01);
  }
}
console.log('[PASS] Legacy sword flight crosses solid granite only from the golden core realm, matching displayed qi rate');
