// v5.0.0 殖民模拟全栈 + 生态聚落 + 144px 巨型世界Boss + 境界左键蜕变 自动化验证
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TILE_SIZE, BUILDINGS, ENEMY_TYPES } from '../js/config.js';
import * as World from '../js/world.js';
import * as ColonySim from '../js/colonySim.js';
import * as LivingWorld from '../js/livingWorld.js';
import { createDisciple, createEnemy } from '../js/entities.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}:`, err?.stack || err);
    failed++;
  }
}

function makeMockGame(seed = 5001) {
  const surface = World.createSurfaceWorld(seed, { humbleStart: false });
  const ctr = World.getSafeZoneCenter(surface);
  const game = {
    day: 5,
    seasonIdx: 0,
    timeOfDay: 13.0,
    elapsed: 10,
    activeLayer: 'surface',
    weather: { id: 'clear', name: '晴朗', rain: 0 },
    power: { ratio: 1.0, gen: 100, use: 40 },
    inv: { credits: 500, wood: 100, stone: 100, iron: 50, meat: 20, rice: 20 },
    stats: {},
    worlds: { surface },
    player: {
      name: '林玄机',
      x: (ctr.tx + 0.5) * TILE_SIZE,
      y: (ctr.ty + 0.5) * TILE_SIZE,
      hp: 300, maxHp: 300, qi: 200, maxQi: 200,
      realm: 0,
    },
    disciples: [
      createDisciple((ctr.tx - 1) * TILE_SIZE, (ctr.ty + 1) * TILE_SIZE, 'worker', '苏清秋'),
      createDisciple((ctr.tx + 1) * TILE_SIZE, (ctr.ty + 1) * TILE_SIZE, 'soldier', '顾长风'),
    ],
    beasts: [],
    enemies: { surface: [] },
    townNpcs: [],
    projectiles: [],
    effects: [],
    particles: [],
    floats: [],
    lootDrops: [],
    audio: { play() {} },
    toast() {},
    addLog() {},
    addScreenShake() {},
    spawnFloat() {},
    spawnParticles() {},
    getCurrentWorld() { return this.worlds.surface; },
    getCurrentEnemies() { return this.enemies.surface; },
    hasPolicy() { return false; },
    hasTech() { return false; },
  };
  ColonySim.ensureColonySimState(game);
  return game;
}

console.log('=== v5.0.0 Colony-Sim & Living World High-Craft Suite ===');

test('1. 3 Storytellers & wealth calculation scale cleanly', () => {
  const g = makeMockGame(5001);
  assert.equal(Object.keys(ColonySim.STORYTELLERS).length, 3);
  const w0 = ColonySim.computeColonyWealth(g);
  assert.ok(w0.total > 1000 && w0.colonists > 0 && w0.items > 0);
  g.inv.credits += 3000;
  const w1 = ColonySim.computeColonyWealth(g);
  assert.ok(w1.total >= w0.total + 3000);
});

test('2. Colonist candidate reroll generates 12 skills, passions, 2 traits, 13 priorities & 24h schedule', () => {
  const c1 = ColonySim.rollColonistCandidate(10001);
  const c2 = ColonySim.rollColonistCandidate(20002);
  assert.notEqual(c1.name, c2.name);
  assert.equal(Object.keys(c1.skills).length, 12);
  assert.equal(Object.keys(c1.passions).length, 12);
  assert.equal(c1.traits.length, 2);
  assert.equal(Object.keys(c1.workPriorities).length, 13);
  assert.equal(c1.schedule.length, 24);
  for (const sk of ColonySim.SKILL_DEFS) {
    assert.ok(c1.skills[sk.id] >= 0 && c1.skills[sk.id] <= 20);
    assert.ok([0, 1, 2].includes(c1.passions[sk.id]));
  }
});

test('3. 1–4 Work Priority cycling & 24-hour Schedule painter', () => {
  const g = makeMockGame(5002);
  const d = g.disciples[0];
  ColonySim.ensureDiscipleProfile(d);
  d.colonyWorkPriorities.mine = 0;
  assert.equal(ColonySim.cycleWorkPriority(d, 'mine', 1), 1);
  assert.equal(ColonySim.cycleWorkPriority(d, 'mine', 1), 2);
  assert.equal(ColonySim.cycleWorkPriority(d, 'mine', 1), 3);
  assert.equal(ColonySim.cycleWorkPriority(d, 'mine', 1), 4);
  assert.equal(ColonySim.cycleWorkPriority(d, 'mine', 1), 0);
  assert.equal(ColonySim.setScheduleHour(d, 14, 'joy'), true);
  assert.equal(d.schedule[14], 'joy');
});

test('4. Enclosed Room detection + Freezer (<= 0°C) + Dining Room (+5 vs -3 thought)', () => {
  const g = makeMockGame(5003);
  const w = g.worlds.surface;
  const ctr = World.getSafeZoneCenter(w);
  const d = g.disciples[0];
  // Without dining room -> "没有餐桌吃饭 -3"
  ColonySim.scanRoomsAndTemperatures(g);
  const beforeThoughts = ColonySim.computeColonistThoughts(g, d);
  assert.ok(beforeThoughts.thoughts.some(t => t.label.includes('没有餐桌') && t.delta < 0));

  // Build enclosed 5x5 freezer room with cooler (at ctr + 6, ctr - 6)
  const fx = ctr.tx + 6, fy = ctr.ty - 6;
  for (let dy = 0; dy < 5; dy++) {
    for (let dx = 0; dx < 5; dx++) {
      const t = World.getTile(w, fx + dx, fy + dy, true);
      t.rock = null;
      t.ground = 'stone_floor';
      const border = dx === 0 || dy === 0 || dx === 4 || dy === 4;
      t.building = border ? { id: 'stone_wall', hp: 100, maxHp: 100 } : null;
    }
  }
  World.getTile(w, fx + 2, fy + 2, true).building = { id: 'cooler', hp: 100, maxHp: 100 };

  // Build enclosed 5x5 dining room with dining_table (at ctr - 10, ctr - 6)
  const dx0 = ctr.tx - 10, dy0 = ctr.ty - 6;
  for (let dy = 0; dy < 5; dy++) {
    for (let dx = 0; dx < 5; dx++) {
      const t = World.getTile(w, dx0 + dx, dy0 + dy, true);
      t.rock = null;
      t.ground = 'stone_floor';
      const border = dx === 0 || dy === 0 || dx === 4 || dy === 4;
      t.building = border ? { id: 'stone_wall', hp: 100, maxHp: 100 } : null;
    }
  }
  World.getTile(w, dx0 + 2, dy0 + 2, true).building = { id: 'dining_table', hp: 100, maxHp: 100 };

  const rooms = ColonySim.scanRoomsAndTemperatures(g);
  const freezer = rooms.find(r => r.isFreezer);
  const dining = rooms.find(r => r.tables > 0);
  assert.ok(freezer && freezer.tempC <= 0, `Expected <= 0°C freezer, got ${freezer?.tempC}`);
  assert.equal(ColonySim.isTileInFreezer(g, fx + 1, fy + 1), true);
  assert.ok(dining && dining.role === '宗门食堂');

  const afterThoughts = ColonySim.computeColonistThoughts(g, d);
  assert.ok(afterThoughts.thoughts.some(t => t.label.includes('食堂') && t.delta > 0));
});

test('5. Storyteller incidents (all 7 types) execute cleanly and log history', () => {
  const g = makeMockGame(5004);
  const ids = ['cargo_pods', 'escape_pod', 'heat_wave', 'cold_snap', 'solar_flare', 'raider_party', 'trade_caravan'];
  for (const id of ids) {
    const res = ColonySim.triggerStorytellerIncident(g, id);
    assert.equal(res.ok, true, `Incident ${id} failed`);
  }
  assert.ok(g.stats.colonySim.historyLog.length >= 7);
  assert.ok(g.enemies.surface.some(e => e.canCapture === true));
});

test('6. Prisoner capture, resistance reduction -> recruit, and release', () => {
  const g = makeMockGame(5005);
  const raider = createEnemy('zombie', 1200, 1200, 1.0);
  raider.name = '掠夺者·赤狼';
  raider.canCapture = true;
  g.enemies.surface.push(raider);

  const cap = ColonySim.captureDownedRaider(g, raider);
  assert.equal(cap.ok, true);
  assert.equal(g.stats.colonySim.prisoners.length, 1);

  const pid = cap.prisoner.id;
  const startDisciples = g.disciples.length;
  let recruited = false;
  for (let i = 0; i < 10; i++) {
    const step = ColonySim.wardenInteractPrisoner(g, pid, 10);
    if (step.action === 'recruited') { recruited = true; break; }
  }
  assert.equal(recruited, true);
  assert.equal(g.disciples.length, startDisciples + 1);
  assert.equal(g.stats.colonySim.prisoners.length, 0);

  // Release flow
  const r2 = createEnemy('zombie', 1300, 1300, 1.0);
  r2.name = '掠夺者·黑鸦';
  const cap2 = ColonySim.captureDownedRaider(g, r2);
  ColonySim.setPrisonerMode(g, cap2.prisoner.id, 'release');
  const crBefore = g.inv.credits;
  const rel = ColonySim.wardenInteractPrisoner(g, cap2.prisoner.id, 6);
  assert.equal(rel.action, 'released');
  assert.ok(g.inv.credits > crBefore);
});

test('7. Ancient Danger sealed vault stamps & awakens guards + relics on wall breach', () => {
  const g = makeMockGame(5006);
  const ad = ColonySim.stampAncientDanger(g);
  assert.ok(ad && ad.w === 7 && ad.h === 7);
  assert.equal(ColonySim.checkAncientDangerBreach(g), false);

  // Breach one border wall
  const wallTile = World.getTile(g.worlds.surface, ad.tx + 3, ad.ty, false);
  assert.ok(wallTile?.building?.isAncientVaultWall);
  wallTile.building = null;
  const opened = ColonySim.checkAncientDangerBreach(g);
  assert.equal(opened, true);
  assert.equal(g.stats.colonySim.ancientDangerOpened, true);
  assert.ok(g.enemies.surface.filter(e => e.isAncientGuard).length === 2);
  assert.ok(g.lootDrops.length >= 4);
});

test('8. Box Order Designator marks tiles and disciples execute orders', () => {
  const g = makeMockGame(5007);
  const w = g.worlds.surface;
  const ctr = World.getSafeZoneCenter(w);
  const rockTile = World.getTile(w, ctr.tx + 2, ctr.ty, true);
  rockTile.rock = { hp: 50, maxHp: 50, kind: 'iron_vein' };
  const res = ColonySim.applyBoxOrder(g, 'mine', ctr.tx + 1, ctr.ty - 1, ctr.tx + 3, ctr.ty + 1);
  assert.equal(res.ok, true);
  assert.ok(res.count >= 1);

  const stoneBefore = g.inv.stone;
  ColonySim.updateColonySim(g, 2.0);
  assert.ok(g.inv.stone > stoneBefore, 'Expected nearby worker to execute mine order');
});

test('9. Multi-District Towns with Guards + 3 Colossal Titans + Realm 1–7 Left-Click Evolutions', () => {
  const g = makeMockGame(5008);
  LivingWorld.stampTownsAndEcology(g);
  assert.equal(LivingWorld.TOWN_DEFS.length, 5);
  assert.equal(Object.keys(LivingWorld.ECOLOGY_BIOMES).length, 6);
  assert.ok(g.townNpcs.some(n => n.isGuard === true), 'Towns must spawn patrolling City Guards');

  // Verify towns purge stray monsters inside perimeter
  const qy = g.worlds.surface.towns[0];
  const stray = createEnemy('zombie', qy.cx * TILE_SIZE, qy.cy * TILE_SIZE, 1);
  g.enemies.surface.push(stray);
  LivingWorld.updateLivingWorld(g, 0.5);
  assert.ok(!g.enemies.surface.includes(stray), 'Town guards must purge stray mobs inside town');

  // Verify all 3 Colossal Titans exist
  const titans = g.enemies.surface.filter(e => e.isColossalTitan);
  assert.equal(titans.length, 3, 'All 3 Colossal Titans must be alive');

  // Verify Realm 1–7 bespoke Left-Click Evolutions (with nearby enemies for chain arc!)
  const z1 = createEnemy('zombie', g.player.x + 110, g.player.y + 10, 1);
  const z2 = createEnemy('zombie', g.player.x + 150, g.player.y - 20, 1);
  z1.hp = z1.maxHp = 500;
  z2.hp = z2.maxHp = 500;
  g.enemies.surface.push(z1, z2);
  const seenTypes = new Set();
  g.player.realm = 7;
  g.player._realmAtkSeq = 5; // next call is seq = 6 (divisible by 2 and 3!)
  const r7 = LivingWorld.triggerRealmLeftClickEvolutions(g, g.player.x + 120, g.player.y, 0, 80);
  assert.equal(r7.triggered.length, 7);
  for (const eff of g.effects) seenTypes.add(eff.type);
  assert.ok(seenTypes.has('realm_crescent'));
  assert.ok(seenTypes.has('realm_sky_bolt'));
  assert.ok(seenTypes.has('realm_earth_shatter'));
  assert.ok(seenTypes.has('realm_chain_arc'));
  assert.ok(seenTypes.has('realm_singularity'));
});

test('10. Zero reference game names & zero system emojis in new v5.0.0 runtime code', () => {
  const files = ['js/colonySim.js', 'js/livingWorld.js', 'js/livingWorldSprites.js'];
  const forbidden = ['环世界', 'RimWorld', '星露谷', 'Stardew', '泰拉瑞亚', 'Terraria'];
  const emojiRe = /\p{Extended_Pictographic}/u;
  for (const rel of files) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    for (const word of forbidden) {
      assert.ok(!src.includes(word), `Forbidden reference name "${word}" found in ${rel}`);
    }
    assert.ok(!emojiRe.test(src), `System emoji found in ${rel}`);
  }
  assert.ok(BUILDINGS.heater && BUILDINGS.cooler && BUILDINGS.dining_table && BUILDINGS.prison_bed && BUILDINGS.market_stall && BUILDINGS.town_gatehouse);
  assert.ok(ENEMY_TYPES.titan_mountain_ape && ENEMY_TYPES.titan_sea_leviathan && ENEMY_TYPES.titan_magma_colossus);
});

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
