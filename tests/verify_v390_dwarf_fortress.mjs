import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TILE_SIZE, ITEMS, BUILDINGS, RECIPES, BEAST_SPECIES, ENEMY_TYPES,
} from '../js/config.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import * as Ranching from '../js/ranching.js';
import * as DwarfFortress from '../js/dwarfFortress.js';
import * as FortressCatalog from '../js/fortressCatalog.js';

function makeGame(seed = 3901) {
  const surface = World.createSurfaceWorld(seed);
  const cavern = World.createCavernWorld(seed);
  const g = {
    seed,
    day: 5,
    seasonIdx: 0,
    timeOfDay: 10,
    activeLayer: 'surface',
    worlds: { surface, cavern },
    enemies: { surface: [], cavern: [], cavern_z2: [], cavern_z3: [], siege: [] },
    disciples: [
      Entities.createDisciple((surface.spawnX + 1) * TILE_SIZE, surface.spawnY * TILE_SIZE, 'worker', '苏清秋'),
      Entities.createDisciple((surface.spawnX - 1) * TILE_SIZE, surface.spawnY * TILE_SIZE, 'worker', '陈墨白'),
      Entities.createDisciple(surface.spawnX * TILE_SIZE, (surface.spawnY + 1) * TILE_SIZE, 'soldier', '顾长风'),
    ],
    beasts: [],
    lootDrops: [],
    inv: {
      credits: 1000, wood: 100, stone: 100, iron: 40, coal: 30,
      adamantine_ore: 20, mechanism_gear: 10, fortress_ale: 10,
      spirit_stone: 20, iron_ore: 20, copper: 20, copper_wire: 20,
      cavern_fungus_wood: 20, plump_shroom: 20,
    },
    stats: {},
    camera: { x: surface.spawnX * TILE_SIZE, y: surface.spawnY * TILE_SIZE, zoom: 1.2 },
    player: {
      x: surface.spawnX * TILE_SIZE + 16,
      y: surface.spawnY * TILE_SIZE + 16,
      hp: 200, maxHp: 200, qi: 100, maxQi: 100,
      weapon: 'wood_sword', armor: 'cloth_robe', relic: null, realm: 1,
    },
    getCurrentWorld() { return this.worlds[this.activeLayer]; },
    getCurrentEnemies() { return this.enemies[this.activeLayer] || []; },
    toast() {},
    addLog() {},
    spawnParticles() {},
    spawnFloat() {},
    syncBackpack() {},
    audio: { play() {} },
  };
  Ranching.ensureRanchState(g);
  DwarfFortress.ensureFortressState(g);
  return g;
}

function placeBld(world, tx, ty, id, extra = {}) {
  const t = World.getTile(world, tx, ty, true);
  t.ground = 'grass';
  t.rock = null;
  t.resource = null;
  t.building = { id, hp: BUILDINGS[id]?.hp || 100, maxHp: BUILDINGS[id]?.hp || 100, blueprint: false, hostile: false, ...extra };
  World.markTileDirty(world, t);
  return t;
}

// 1. Catalog counts, modernized everyday names, anti-arbitrage, purity (0 external names & 0 emojis)
{
  assert.ok(Object.keys(ITEMS).length >= 276);
  assert.equal(ITEMS.leather.name, '精选兽皮');
  assert.ok(Object.keys(BUILDINGS).length >= 70);
  assert.equal(RECIPES.length, 142);
  assert.ok(Object.keys(ENEMY_TYPES).length >= 17);

  // Modern everyday names (no excessive "灵" on everyday animals/crops/machines)
  assert.equal(BEAST_SPECIES.spirit_chicken.name, '家鸡');
  assert.equal(BEAST_SPECIES.spirit_cow.name, '奶牛');
  assert.equal(ITEMS.turnip_jade.name, '白萝卜');
  assert.equal(ITEMS.spring_berry.name, '草莓');
  assert.equal(ITEMS.beast_leather.name, '兽皮');
  assert.equal(ITEMS.carcass_large.name, '大型兽尸');
  assert.equal(BUILDINGS.butcher_table.name, '屠宰台');
  assert.equal(BUILDINGS.drawbridge.name, '升降吊桥');
  assert.equal(BUILDINGS.mech_lever.name, '机械拉杆');
  assert.equal(BUILDINGS.magma_forge.name, '地热锻造厂');

  // Strict anti-arbitrage on fortress recipes
  for (const r of FortressCatalog.FORTRESS_RECIPES) {
    const inVal = Object.entries(r.in).reduce((s, [k, q]) => s + (ITEMS[k].price || 0) * q, 0);
    const outVal = Object.entries(r.out).reduce((s, [k, q]) => s + (ITEMS[k].price || 0) * q, 0);
    assert.ok(outVal < inVal, `arbitrage risk on ${r.id}: out=${outVal} >= in=${inVal}`);
  }

  // Zero external reference game names & zero system emojis in new v3.9.0 modules
  const extRe = /矮人要塞|dwarf fortress|星露谷|环世界|泰拉瑞亚|异星工厂|rimworld|stardew|terraria|factorio/gi;
  const emojiRe = /\p{Extended_Pictographic}/gu;
  for (const fname of ['fortressCatalog.js', 'fortressSprites.js', 'dwarfFortress.js']) {
    const src = readFileSync(new URL(`../js/${fname}`, import.meta.url), 'utf8');
    assert.deepEqual(src.match(extRe) || [], [], `external game name found in ${fname}`);
    assert.deepEqual(src.match(emojiRe) || [], [], `system emoji found in ${fname}`);
  }
}
console.log('[PASS] 1. v3.9.0 catalog (276+ items / 70 buildings / 142 recipes / 17 enemies / modern names / purity)');

// 2. Multi-Z subterranean world generation (Z=0 -> -1 -> -2 -> -3), stairs, harvesting, engraving
{
  const g = makeGame(3902);
  const w0 = g.worlds.surface;
  placeBld(w0, w0.spawnX + 1, w0.spawnY, 'spiral_stair');

  assert.equal(DwarfFortress.switchCavernDepth(g, -1).ok, true);
  assert.equal(g.activeLayer, 'cavern');
  assert.equal(DwarfFortress.switchCavernDepth(g, -2).reason, 'stair_required');
  placeBld(g.worlds.cavern, g.worlds.cavern.spawnX + 1, g.worlds.cavern.spawnY, 'spiral_stair');
  assert.equal(DwarfFortress.switchCavernDepth(g, -2).ok, true);
  assert.equal(g.activeLayer, 'cavern_z2');
  assert.ok(g.worlds.cavern_z2, 'Z-2 fungal cavern must exist');
  placeBld(g.worlds.cavern_z2, g.worlds.cavern_z2.spawnX + 1, g.worlds.cavern_z2.spawnY, 'spiral_stair');
  assert.equal(DwarfFortress.switchCavernDepth(g, -3).ok, true);
  assert.equal(g.activeLayer, 'cavern_z3');
  assert.ok(g.worlds.cavern_z3, 'Z-3 magma sea must exist');
  assert.equal(DwarfFortress.ensureFortressState(g).activeDepth, -3);

  // Engrave a stone tile in Z-3
  const w3 = g.worlds.cavern_z3;
  let stoneCoord = null;
  for (let y = 2; y < w3.height - 2 && !stoneCoord; y++) {
    for (let x = 2; x < w3.width - 2 && !stoneCoord; x++) {
      const t = w3.tiles[y][x];
      if (t && t.ground !== 'lava' && !t.rock && !t.building) stoneCoord = { x, y };
    }
  }
  assert.ok(stoneCoord);
  const eng = DwarfFortress.engraveTile(g, w3, stoneCoord.x, stoneCoord.y);
  assert.equal(eng.ok, true);
  assert.ok(typeof w3.tiles[stoneCoord.y][stoneCoord.x].engraving === 'string' && w3.tiles[stoneCoord.y][stoneCoord.x].engraving.length > 4);
}
console.log('[PASS] 2. Multi-Z depths (Z0 -> Z-1 -> Z-2 -> Z-3), spiral stairs & wall/floor engraving');

// 3. Zero-fuel 2x magma smelter/forge adjacent to lava
{
  const g = makeGame(3903);
  const w3 = DwarfFortress.generateDepthWorld(3903, -3);
  g.worlds.cavern_z3 = w3;
  g.activeLayer = 'cavern_z3';
  const sx = 12, sy = 12;
  w3.tiles[sy][sx + 1].ground = 'lava';
  w3.tiles[sy][sx].ground = 'basalt';
  w3.tiles[sy][sx].rock = null;
  w3.tiles[sy][sx].building = { id: 'magma_smelter', hp: 320, maxHp: 320, blueprint: false, hostile: false };

  assert.equal(DwarfFortress.isAdjacentToMagma(w3, sx, sy, 1, 1), true);
  const oreBefore = g.inv.adamantine_ore;
  const barBefore = g.inv.adamantine_bar || 0;
  const q = DwarfFortress.craftAtMagmaStation(g, w3, sx, sy, 'smelt_adamantine_bar', 1);
  assert.equal(q.ok, true);
  DwarfFortress.updateMagmaWorkshops(g, 15);
  assert.ok(g.inv.adamantine_ore < oreBefore);
  assert.equal(g.inv.adamantine_bar, barBefore + 1);
}
console.log('[PASS] 3. Zero-fuel 2x magma smelter/forge adjacent to magma sea');

// 4. Strange Mood -> Fulfill -> Engraved Unique Artifact + Permanent Passive Bonuses in getPlayerStats
{
  const g = makeGame(3904);
  const d = g.disciples[0];
  const trig = DwarfFortress.triggerStrangeMood(g, d);
  assert.equal(trig.ok, true);
  assert.ok(d.strangeMood && Array.isArray(d.strangeMood.demands) && d.strangeMood.demands.length > 0);
  for (const dem of d.strangeMood.demands) {
    g.inv[dem.itemId] = (g.inv[dem.itemId] || 0) + (dem.count || 1) + 2;
  }
  const ful = DwarfFortress.fulfillStrangeMood(g, d);
  assert.equal(ful.ok, true);
  assert.ok(ful.artifact && ful.artifact.name && ful.artifact.inscription);
  assert.equal(DwarfFortress.ensureFortressState(g).artifacts.length, 1);
  const bonuses = DwarfFortress.getArtifactPassiveBonuses(g);
  assert.ok((bonuses.atkBonus + bonuses.defBonus + (bonuses.craftMult - 1) + bonuses.moodBonus + bonuses.cultBonus) > 0);
}
console.log('[PASS] 4. Strange Mood -> Engraved Unique Artifact + Chronicle + Passive Bonuses');

// 5. Mechanical Lever <-> Drawbridge (raise/lower + bridge-crush damage + passability) + Cage/Weapon Traps
{
  const g = makeGame(3905);
  const w = g.worlds.surface;
  const lx = w.spawnX + 3, ly = w.spawnY;
  const bx = w.spawnX + 5, by = w.spawnY;
  placeBld(w, lx, ly, 'mech_lever');
  const bTile = placeBld(w, bx, by, 'drawbridge', { raised: false });
  bTile.ground = 'water';

  // Lowered drawbridge is passable over water
  assert.equal(World.isTileSolid(w, bx, by), false);
  const link = DwarfFortress.linkLeverToTarget(g, lx, ly, bx, by, 'surface');
  assert.equal(link.ok, true);

  // Pull lever -> raise drawbridge (blocks passage)
  const p1 = DwarfFortress.pullLever(g, w, lx, ly);
  assert.equal(p1.ok, true);
  assert.equal(bTile.building.raised, true);
  assert.equal(World.isTileSolid(w, bx, by), true);

  // Put enemy under raised drawbridge, pull lever again -> lower & bridge-crush!
  const en = Entities.createEnemy('zombie', (bx + 0.5) * TILE_SIZE, (by + 0.5) * TILE_SIZE, 1);
  en.hp = 200;
  g.enemies.surface.push(en);
  const p2 = DwarfFortress.pullLever(g, w, lx, ly);
  assert.equal(p2.ok, true);
  assert.equal(bTile.building.raised, false);
  assert.ok(en.hp <= 0, 'lowering drawbridge must atomize/crush enemy beneath it');

  // Cage trap captures enemy -> trapped_cage -> ransom credits
  const tx = w.spawnX + 7, ty = w.spawnY;
  placeBld(w, tx, ty, 'cage_trap', { armed: true });
  const en2 = Entities.createEnemy('cavern_spider', (tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, 1);
  g.enemies.surface.push(en2);
  DwarfFortress.updateFortressTraps(g, w, 1);
  assert.ok((g.inv.trapped_cage || 0) >= 1, 'cage_trap must capture invader into trapped_cage');
  const cr0 = g.inv.credits;
  const rel = DwarfFortress.releaseCagedCreature(g, 'ransom');
  assert.equal(rel.ok, true);
  assert.ok(g.inv.credits > cr0);
}
console.log('[PASS] 5. Lever <-> Drawbridge raise/lower/crush + Cage Trap capture & ransom');

// 6. Nobles appointment, Mandates, Carcass ground drop -> Butcher Table + idle disciple auto-butchering
{
  const g = makeGame(3906);
  const d = g.disciples[0];
  assert.equal(DwarfFortress.appointNoble(g, 'bookkeeper', d.id).ok, true);
  assert.ok(DwarfFortress.getFortressTradeValue(g, 100) > 100);
  const mRes = DwarfFortress.issueNobleMandate(g, 'bookkeeper');
  assert.equal(mRes.ok, true);

  // Ground carcass drop on wild kill -> pickup -> butcher_table
  const w = g.worlds.surface;
  const boar = Entities.createBeast('wild_boar', (w.spawnX + 10) * TILE_SIZE, w.spawnY * TILE_SIZE, false);
  Ranching.initBeastRanchFields(boar, { ageStage: 'adult' });
  g.beasts.push(boar);
  const kill = Ranching.damageWildBeast(g, boar, 500, g.player);
  assert.equal(kill.ok, true);
  assert.equal(g.lootDrops.length, 1);
  assert.equal(g.lootDrops[0].itemId, 'carcass_medium');
  assert.equal(g.inv.meat || 0, 0);

  // Pick up carcass & butcher at butcher_table
  g.inv.carcass_medium = 1;
  placeBld(w, w.spawnX + 2, w.spawnY + 2, 'butcher_table');
  const butchered = Ranching.butcherCarcass(g, 'carcass_medium');
  assert.equal(butchered.ok, true);
  assert.ok((g.inv.meat || 0) >= 3 && (g.inv.beast_leather || 0) >= 2);
}
console.log('[PASS] 6. Nobles/Mandates + Wild Carcass ground drop -> Butcher Table decomposition');

// 7. Schema v5 Save / Hydrate round-trip
{
  const g = makeGame(3907);
  DwarfFortress.appointNoble(g, 'militia_commander', g.disciples[2].id);
  const trig = DwarfFortress.triggerStrangeMood(g, g.disciples[0]);
  for (const dem of g.disciples[0].strangeMood.demands) g.inv[dem.itemId] = (g.inv[dem.itemId] || 0) + (dem.count || 1);
  DwarfFortress.fulfillStrangeMood(g, g.disciples[0]);

  const payload = { schemaVersion: 5, stats: { ...(g.stats || {}) } };
  DwarfFortress.prepareFortressSave(g, payload);
  assert.ok(payload.stats.fortressState);

  const g2 = makeGame(3907);
  g2.stats = JSON.parse(JSON.stringify(payload.stats));
  DwarfFortress.hydrateFortressState(g2);
  const fs2 = DwarfFortress.ensureFortressState(g2);
  assert.equal(fs2.artifacts.length, 1);
  assert.equal(fs2.nobles.militia_commander, g.disciples[2].id);
}
console.log('[PASS] 7. Schema v5 fortressState save/hydrate round-trip');
console.log('\nALL 7/7 v3.9.0 DWARF FORTRESS & CARCASS BUTCHERING TESTS PASSED!');
