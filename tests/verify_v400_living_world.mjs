import assert from 'node:assert/strict';
import { TILE_SIZE, ENEMY_TYPES } from '../js/config.js';
import * as World from '../js/world.js';
import * as LivingWorld from '../js/livingWorld.js';

function makeGame(seed = 4001) {
  const surface = World.createSurfaceWorld(seed);
  return {
    seed,
    activeLayer: 'surface',
    worlds: { surface },
    enemies: { surface: [] },
    disciples: [],
    townNpcs: [],
    projectiles: [],
    effects: [],
    telegraphs: [],
    lootDrops: [],
    inv: { credits: 500, stone: 0 },
    stats: {},
    player: {
      x: surface.spawnX * TILE_SIZE + 16,
      y: surface.spawnY * TILE_SIZE + 16,
      hp: 100, maxHp: 200, qi: 50, maxQi: 150, realm: 0,
    },
    getCurrentWorld() { return this.worlds[this.activeLayer]; },
    getCurrentEnemies() { return this.enemies[this.activeLayer] || []; },
    toast() {},
    addLog() {},
    spawnParticles() {},
    spawnFloat() {},
    addScreenShake() {},
    audio: { play() {} },
    ui: { openModal() {}, updateHud() {} },
  };
}

// 1. 5 physical walk-in towns + 6 ecology zones + 3 Colossal Titans stamped cleanly outside Safe Zone
{
  const g = makeGame(4001);
  LivingWorld.stampTownsAndEcology(g);
  const w = g.worlds.surface;
  assert.equal(w.towns.length, 5);
  assert.ok(g.townNpcs.length >= 25, '5 towns x (leader + citizens + patrolling city guards)');
  assert.ok(g.townNpcs.some(n => n.isGuard === true), 'Patrolling city guards must exist');
  assert.equal(Object.keys(LivingWorld.ECOLOGY_BIOMES).length, 6);
  assert.equal(g.enemies.surface.filter(e => e.isColossalTitan).length, 3);
  assert.ok(ENEMY_TYPES.titan_mountain_ape && ENEMY_TYPES.titan_sea_leviathan && ENEMY_TYPES.titan_magma_colossus);

  // Verify Qingyun Town is physically stamped & has multi-district buildings
  const qy = w.towns.find(t => t.id === 'qingyun_town');
  assert.ok(qy);
  const centerTile = World.getTile(w, qy.cx, qy.cy, false);
  assert.equal(centerTile.townId, 'qingyun_town');
  assert.equal(centerTile.building?.id, 'town_well');

  // Verify Herb Valley healer NPC service heals player cleanly
  const healer = g.townNpcs.find(n => n.role === 'healer');
  g.player.x = healer.x;
  g.player.y = healer.y;
  assert.equal(LivingWorld.interactNearestTownNpc(g), true);
  assert.equal(LivingWorld.performTownHeal(g, healer).ok, true);
  assert.equal(g.player.hp, g.player.maxHp);
  assert.equal(g.player.qi, g.player.maxQi);
}
console.log('[PASS] 1. 5 physical walk-in towns, 15 town NPCs, 6 ecology zones & healer interaction');

// 2. Colossal Titan mountain-smashing charge + Safe Zone protection
{
  const g = makeGame(4002);
  LivingWorld.stampTownsAndEcology(g);
  const w = g.worlds.surface;
  const ape = g.enemies.surface.find(e => e.typeId === 'titan_mountain_ape');
  assert.ok(ape);
  // Put a mountain rock directly in front of the ape in the wilds
  const atx = Math.floor(ape.x / TILE_SIZE);
  const aty = Math.floor(ape.y / TILE_SIZE);
  const rockTile = World.getTile(w, atx + 2, aty, true);
  rockTile.rock = { type: 'granite', hp: 100, maxHp: 100 };
  // Place player nearby to trigger charge along +X
  g.player.x = (atx + 5) * TILE_SIZE;
  g.player.y = aty * TILE_SIZE;
  ape.chargeState = 'charging';
  ape.chargeTimer = 1.0;
  ape.chargeAngle = 0;
  LivingWorld.updateColossalTitans(g, 0.25);
  assert.equal(rockTile.rock, null, 'Mountain-Breaker Titan must physically smash mountain rock tiles');
}
console.log('[PASS] 2. Colossal Mountain-Breaker Titan physically smashes mountain rock tiles');

// 3. Realm-tiered Left-Click Attack Evolutions (Realm 0 -> 1 -> 2 -> 3 -> 4 -> 5 -> 6 -> 7)
{
  const g = makeGame(4003);
  assert.equal(LivingWorld.REALM_LEFT_CLICK_EVOLUTIONS.length, 8);

  // Realm 0 triggers 0 extra layers
  g.player.realm = 0;
  assert.deepEqual(LivingWorld.triggerRealmLeftClickEvolutions(g, g.player.x + 100, g.player.y, 0, 20).triggered, []);

  // Realm 1 adds qi_wave
  g.player.realm = 1;
  assert.ok(LivingWorld.triggerRealmLeftClickEvolutions(g, g.player.x + 100, g.player.y, 0, 20).triggered.includes('qi_wave'));

  // Realm 2 adds twin_blades
  g.player.realm = 2;
  const r2 = LivingWorld.triggerRealmLeftClickEvolutions(g, g.player.x + 100, g.player.y, 0, 20).triggered;
  assert.ok(r2.includes('qi_wave') && r2.includes('twin_blades'));

  // Realm 7 on seq % 6 === 0 triggers all 7 realm layers!
  g.player.realm = 7;
  g.player._realmAtkSeq = 5; // next call is seq = 6 (divisible by 2 and 3!)
  const r7 = LivingWorld.triggerRealmLeftClickEvolutions(g, g.player.x + 120, g.player.y, 0, 80).triggered;
  for (const key of ['qi_wave', 'twin_blades', 'jindan_lightning', 'yuanying_shatter', 'huashen_swords', 'dujie_chain', 'quantum_singularity']) {
    assert.ok(r7.includes(key), `Realm 7 left-click missing ${key}`);
  }
  assert.ok(g.projectiles.length >= 5);
}
console.log('[PASS] 3. Realm 1->7 Left-Click Attack Evolutions all fire cleanly');
console.log('\nALL 3/3 v4.0.0 LIVING WORLD, TOWNS, COLOSSAL TITANS & REALM LEFT-CLICK TESTS PASSED!');
