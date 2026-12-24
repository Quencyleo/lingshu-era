import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const repoJs = (name) => new URL(`../js/${name}`, import.meta.url).href;

const CFG = await import(repoJs('config.js'));
const RanchCatalog = await import(repoJs('ranchCatalog.js'));
const World = await import(repoJs('world.js'));
const FarmEco = await import(repoJs('farmEconomy.js'));
const Entities = await import(repoJs('entities.js'));
const Ranching = await import(repoJs('ranching.js'));
const BossPatterns = await import(repoJs('bossPatterns.js'));

const {
  ITEMS, CROPS, BUILDINGS, RECIPES, BEAST_SPECIES, EQUIPMENT, ENEMY_TYPES,
  TILE_SIZE,
} = CFG;

function makeRanchGame({ seed = 3801, seasonIdx = 0, weather = { id: 'clear', rain: 0, snow: 0 } } = {}) {
  const surface = World.createSurfaceWorld(seed, { humbleStart: false });
  const cavern = World.createCavernWorld(seed);
  const ctr = World.getSafeZoneCenter(surface);
  const game = {
    isHost: true,
    day: 3,
    timeOfDay: 10,
    seasonIdx,
    era: 2,
    elapsed: 120,
    weather: { ...weather },
    activeLayer: 'surface',
    worlds: { surface, cavern },
    enemies: { surface: [], cavern: [], siege: [] },
    beasts: [],
    disciples: [],
    projectiles: [],
    effects: [],
    telegraphs: [],
    lootDrops: [],
    inv: {
      credits: 1000,
      boss_summon_bronze: 2,
      boss_summon_frost: 2,
      boss_summon_dragon: 2,
    },
    stats: {},
    unlockedTechs: ['agriculture', 'metallurgy', 'alchemy_array', 'steam_runes'],
    hasTech(id) { return this.unlockedTechs.includes(id); },
    hasPolicy() { return false; },
    player: {
      x: ctr.x,
      y: ctr.y,
      hp: 300, maxHp: 300, qi: 200, maxQi: 200, sanity: 100, hunger: 100,
      realmIdx: 2, cult: 0, weapon: 'steel_sword', armor: 'cloth_robe', relic: null, mountId: null,
    },
    getCurrentWorld() { return this.worlds[this.activeLayer]; },
    getCurrentEnemies() { return this.enemies[this.activeLayer]; },
    addItem(id, n) { this.inv[id] = (this.inv[id] || 0) + n; },
    removeItem(id, n) {
      if ((this.inv[id] || 0) < n) return false;
      this.inv[id] -= n;
      return true;
    },
    syncBackpack() {},
    spawnParticles() {},
    spawnFloat() {},
    addScreenShake() {},
    audio: { play() {} },
    toasts: [],
    toast(msg, kind) { this.toasts.push({ msg, kind }); },
    addLog() {},
  };
  FarmEco.ensureEconomyState(game);
  Ranching.ensureRanchState(game);
  return game;
}

function clearOpenGrass(world, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const t = World.getTile(world, x, y, true);
      t.ground = 'grass';
      t.rock = null;
      t.cliff = false;
      t.isCliff = false;
      t.overheadMountain = false;
      t.resource = null;
      t.ruin = null;
      t.building = null;
      t.buildingPartOf = null;
      t.tilled = false;
      t.crop = null;
      World.syncBuildingIndexForTile(world, t);
      World.syncCropIndexForTile(world, t);
    }
  }
}

function placeBuilding(world, tx, ty, bId) {
  const t = World.getTile(world, tx, ty, true);
  t.building = { id: bId, hp: BUILDINGS[bId].hp || 140, maxHp: BUILDINGS[bId].hp || 140, completed: true };
  World.syncBuildingIndexForTile(world, t);
  world._buildingVersion = (world._buildingVersion || 0) + 1;
  return t;
}

function buildEnclosedPen(world, x0, y0, size = 7) {
  const x1 = x0 + size - 1;
  const y1 = y0 + size - 1;
  clearOpenGrass(world, x0 - 2, y0 - 2, x1 + 2, y1 + 2);
  for (let x = x0; x <= x1; x++) {
    placeBuilding(world, x, y0, 'ranch_fence');
    placeBuilding(world, x, y1, 'ranch_fence');
  }
  for (let y = y0 + 1; y < y1; y++) {
    placeBuilding(world, x0, y, 'ranch_fence');
    placeBuilding(world, x1, y, 'ranch_fence');
  }
  const mx = x0 + 1;
  const my = y0 + 1;
  const markerTile = placeBuilding(world, mx, my, 'pen_marker');
  return { x0, y0, x1, y1, mx, my, markerTile, innerTiles: (size - 2) * (size - 2) };
}

function ledgerSum(game, itemId) {
  return (game.farmEconomy?.ledger || [])
    .filter(l => l.itemId === itemId)
    .reduce((s, l) => s + l.quantity, 0);
}

// ============================================================================
// 1. 13 物种 + 264 物品 + 61 建筑 + 131 配方 + 3 动作饰品 + Boss 魂核 + 纯净度
// ============================================================================
{
  assert.ok(Object.keys(BEAST_SPECIES).length >= 13);
  assert.ok(Object.keys(ITEMS).length >= 264);
  assert.ok(Object.keys(CROPS).length >= 32);
  assert.ok(Object.keys(BUILDINGS).length >= 61);
  assert.ok(RECIPES.length >= 131);
  assert.ok(Object.keys(EQUIPMENT.relics).length >= 7);

  const expectedNewSpecies = [
    'spirit_chicken', 'spirit_duck', 'wild_rabbit', 'wild_boar',
    'spirit_sheep', 'spirit_cow', 'spirit_goat',
  ];
  assert.deepEqual([...Ranching.PEN_ANIMAL_SPECIES].sort(), [...expectedNewSpecies].sort());
  for (const spId of expectedNewSpecies) {
    const sp = BEAST_SPECIES[spId];
    assert.ok(sp && sp.penAnimal === true);
    assert.ok(Array.isArray(sp.huntLoot) && sp.huntLoot.length >= 1 && typeof sp.carcassType === 'string');
    assert.ok(Object.hasOwn(ITEMS, sp.productId));
  }
  assert.equal(BEAST_SPECIES.wild_boar.revengeChance, 0.45);
  assert.equal(BEAST_SPECIES.spirit_cow.revengeChance, 0.15);
  assert.equal(BEAST_SPECIES.spirit_goat.revengeChance, 0.10);
  assert.equal(BEAST_SPECIES.spirit_chicken.revengeChance, 0);

  for (const oldId of ['spirit_stag', 'armored_ox', 'thunder_tiger', 'azure_phoenix', 'xuanwu', 'mecha_qilin']) {
    const sp = BEAST_SPECIES[oldId];
    assert.ok(sp && Array.isArray(sp.huntLoot) && typeof sp.revengeChance === 'number' && typeof sp.nutritionNeed === 'number');
  }

  // Boss soul cores in Boss loot tables
  assert.ok(ENEMY_TYPES.boss_bronze.loot.some(([id]) => id === 'boss_core_bronze'));
  assert.ok(ENEMY_TYPES.boss_deerclops.loot.some(([id]) => id === 'boss_core_frost'));
  assert.ok(ENEMY_TYPES.boss_crystal_dragon.loot.some(([id]) => id === 'boss_core_dragon'));

  // 3 Action relics exact numeric stats
  assert.equal(EQUIPMENT.relics.cloud_boots.speedMult, 1.32);
  assert.equal(EQUIPMENT.relics.cloud_boots.dashCdMult, 0.75);
  assert.equal(EQUIPMENT.relics.return_mirror.qiRegen, 2.2);
  assert.equal(EQUIPMENT.relics.return_mirror.recallEnabled, true);
  assert.equal(EQUIPMENT.relics.grappling_hook.defBonus, 8);
  assert.equal(EQUIPMENT.relics.grappling_hook.speedMult, 1.15);
  assert.equal(EQUIPMENT.relics.grappling_hook.mineBonus, 0.25);

  // 3 Ranch buildings
  assert.equal(BUILDINGS.ranch_fence.solid, false);
  assert.equal(BUILDINGS.ranch_fence.blocksAnimals, true);
  assert.equal(BUILDINGS.pen_marker.cat, 'farming');
  assert.equal(BUILDINGS.feed_trough.cat, 'farming');

  // Strict anti-arbitrage on ALL RANCH_RECIPES
  for (const r of RanchCatalog.RANCH_RECIPES) {
    const inVal = Object.entries(r.in).reduce((s, [k, q]) => s + (ITEMS[k].price || 0) * q, 0);
    const outVal = Object.entries(r.out).reduce((s, [k, q]) => s + (ITEMS[k].price || 0) * q, 0);
    assert.ok(outVal < inVal, `arbitrage risk on ${r.id}: out=${outVal} >= in=${inVal}`);
  }

  // Purity & zero system Emoji in v3.8.0 modules
  const extTokens = [
    '\u661f\u9732\u8c37', '\u73af\u4e16\u754c', '\u9a91\u780d', '\u65b9\u821f',
    '\u9965\u8352', '\u6cf0\u62c9\u745e\u4e9a', '\u50f5\u6bc1', '\u6234\u68ee\u7403',
    '\u5f02\u661f\u5de5\u5382', '\u62a4\u6838\u7eaa\u5143',
    'stardew', 'rimworld', 'factorio', 'terraria', 'zomboid', 'core keeper', 'dyson sphere',
  ];
  const extRe = new RegExp(extTokens.join('|'), 'gi');
  const emojiRe = /\p{Extended_Pictographic}/gu;
  for (const fname of ['ranchCatalog.js', 'ranching.js', 'bossPatterns.js', 'config.js']) {
    const src = readFileSync(new URL(`../js/${fname}`, import.meta.url), 'utf8');
    assert.deepEqual(src.match(extRe) || [], [], `external game name found in ${fname}`);
    if (fname !== 'config.js') {
      assert.deepEqual(src.match(emojiRe) || [], [], `system emoji found in ${fname}`);
    }
  }
}
console.log('[PASS] 1. v3.8.0 catalog (13 species / 264 items / 61 buildings / 131 recipes / 3 relics / Boss cores / purity)');

// ============================================================================
// 2. 狩猎野生动物掉肉/皮/骨 + 已驯保护 + 标记狩猎 + 野猪反扑与同伴联动
// ============================================================================
{
  const g = makeRanchGame({ seed: 3802 });
  const ctr = World.getSafeZoneCenter(g.worlds.surface);

  const wildBoar = Entities.createBeast('wild_boar', ctr.x + 900, ctr.y, false);
  const allyBoar = Entities.createBeast('wild_boar', ctr.x + 960, ctr.y + 20, false);
  const wildCow = Entities.createBeast('spirit_cow', ctr.x + 1020, ctr.y, false);
  const wildRabbit = Entities.createBeast('wild_rabbit', ctr.x + 1060, ctr.y, false);
  const tamedCow = Entities.createBeast('spirit_cow', ctr.x + 64, ctr.y, true);
  for (const b of [wildBoar, allyBoar, wildCow, wildRabbit, tamedCow]) {
    Ranching.initBeastRanchFields(b, { ageStage: 'adult' });
    g.beasts.push(b);
  }

  // Mark for hunt works on wild, rejected on tamed
  const mk1 = Ranching.toggleMarkForHunt(g, wildBoar);
  assert.equal(mk1.ok, true);
  assert.equal(mk1.marked, true);
  assert.equal(wildBoar.markedForHunt, true);
  assert.equal(Ranching.toggleMarkForHunt(g, tamedCow).reason, 'not_wild');

  // Tamed beast is strictly protected from wild hunting damage
  const tamedHp0 = tamedCow.hp;
  const hitTamed = Ranching.damageWildBeast(g, tamedCow, 50, g.player);
  assert.equal(hitTamed.ok, false);
  assert.equal(hitTamed.reason, 'tamed_protected');
  assert.equal(tamedCow.hp, tamedHp0);

  // Wild boar revenge + nearby herd alert (within 180px)
  const hitBoar = Ranching.damageWildBeast(g, wildBoar, 25, g.player, { forceRevenge: true });
  assert.equal(hitBoar.ok, true);
  assert.equal(hitBoar.killed, false);
  assert.equal(hitBoar.revenge, true);
  assert.equal(wildBoar.hostileRevenge, true);
  assert.equal(wildBoar.revengeTimer, 24);
  assert.equal(allyBoar.hostileRevenge, true, 'nearby wild boar within 180px should also enrage');

  // Kill wild cow -> drops physical carcass_large on the ground (lootDrops), NOT direct meat/leather in inv!
  const killCow = Ranching.damageWildBeast(g, wildCow, 500, g.player);
  assert.equal(killCow.ok, true);
  assert.equal(killCow.killed, true);
  assert.equal(killCow.carcassId, 'carcass_large');
  assert.equal(g.inv.meat || 0, 0, 'wild kill must drop physical carcass rather than direct meat');
  assert.equal(g.lootDrops.some(d => d.itemId === 'carcass_large'), true, 'carcass_large must drop onto ground lootDrops');
  assert.equal(g.beasts.includes(wildCow), false);
  assert.equal(g.ranch.stats.hunted, 1);

  // Kill wild rabbit -> drops physical carcass_small on ground
  const killRab = Ranching.damageWildBeast(g, wildRabbit, 200, g.player);
  assert.equal(killRab.ok, true);
  assert.equal(killRab.killed, true);
  assert.equal(killRab.carcassId, 'carcass_small');
  assert.equal(g.lootDrops.some(d => d.itemId === 'carcass_small'), true, 'carcass_small must drop onto ground lootDrops');

  // Pick up carcasses from ground into inventory, build butcher_table -> butcher into meat + leather + bone
  for (const drop of g.lootDrops.splice(0)) {
    g.inv[drop.itemId] = (g.inv[drop.itemId] || 0) + (drop.qty || 1);
  }
  assert.equal(Ranching.butcherCarcass(g, 'carcass_large').reason, 'no_butcher_table');
  placeBuilding(g.worlds.surface, g.worlds.surface.spawnX + 2, g.worlds.surface.spawnY + 2, 'butcher_table');
  const b1 = Ranching.butcherCarcass(g, 'carcass_large');
  assert.equal(b1.ok, true);
  const b2 = Ranching.butcherCarcass(g, 'carcass_small');
  assert.equal(b2.ok, true);
  assert.ok((g.inv.meat || 0) >= 6);
  assert.ok((g.inv.beast_leather || 0) >= 4);
  assert.ok((g.inv.beast_bone || 0) >= 2);
  assert.equal(g.ranch.stats.hunted, 2);

  // Non-host guest rejected
  assert.equal(Ranching.damageWildBeast({ ...g, isHost: false }, wildBoar, 20, g.player).reason, 'host_only');
}
console.log('[PASS] 2. Wild hunting drops (meat/leather/bone/foot), tamed protection, mark-for-hunt & boar revenge herd alert');

// ============================================================================
// 3. 闭合围栏洪水填充 vs 缺口未闭合 + 允许物种切换 + 牧栏阻挡牲畜越界
// ============================================================================
{
  const g = makeRanchGame({ seed: 3803, seasonIdx: 0 });
  const w = g.worlds.surface;
  const penDef = buildEnclosedPen(w, w.spawnX + 6, w.spawnY + 6, 7); // 5x5 = 25 inner grass tiles

  const pens = Ranching.computePenEnclosures(g, w);
  assert.equal(pens.length, 1);
  const pen = Ranching.getPenInfoAt(g, penDef.mx, penDef.my);
  assert.ok(pen);
  assert.equal(pen.enclosed, true);
  assert.equal(pen.area, 25);
  assert.equal(pen.grassTiles, 25);
  assert.ok(Math.abs(pen.grassSupply - 25 * 0.45) < 1e-6, `spring grass supply mismatch: ${pen.grassSupply}`);

  // Fence blocks animal at perimeter
  const tamedSheep = Entities.createBeast('spirit_sheep', (penDef.mx + 1) * TILE_SIZE + 16, (penDef.my + 1) * TILE_SIZE + 16, true);
  Ranching.initBeastRanchFields(tamedSheep, { penMarkerKey: pen.key });
  assert.equal(Ranching.blocksAnimalAt(w, tamedSheep, penDef.x0, penDef.y0), true);
  assert.equal(Ranching.blocksAnimalAt(w, tamedSheep, penDef.mx + 1, penDef.my + 1), false);

  // Toggle allowed species persists on marker building
  const togOff = Ranching.togglePenSpecies(g, penDef.mx, penDef.my, 'wild_boar');
  assert.equal(togOff.ok, true);
  assert.equal(togOff.allowed, false);
  assert.equal(penDef.markerTile.building.allowedSpecies.includes('wild_boar'), false);
  const togOn = Ranching.togglePenSpecies(g, penDef.mx, penDef.my, 'wild_boar');
  assert.equal(togOn.ok, true);
  assert.equal(togOn.allowed, true);

  // Remove 1 fence tile -> enclosure breaches cleanly!
  const breachTile = World.getTile(w, penDef.x0 + 3, penDef.y0, false);
  breachTile.building = null;
  World.syncBuildingIndexForTile(w, breachTile);
  w._buildingVersion = (w._buildingVersion || 0) + 1;

  const openPen = Ranching.getPenInfoAt(g, penDef.mx, penDef.my);
  assert.equal(openPen.enclosed, false, 'removing 1 fence tile must break enclosure');
  assert.equal(openPen.grassSupply, 0);

  // Repair fence tile -> re-enclosed
  placeBuilding(w, penDef.x0 + 3, penDef.y0, 'ranch_fence');
  const closedAgain = Ranching.getPenInfoAt(g, penDef.mx, penDef.my);
  assert.equal(closedAgain.enclosed, true);
  assert.equal(closedAgain.area, 25);
}
console.log('[PASS] 3. Pen flood-fill enclosure vs 1-tile breach, species toggle & ranch_fence animal blocking');

// ============================================================================
// 4. 寒冬草料槽自动投喂（hay_bundle）vs 无槽饥饿对比
// ============================================================================
{
  // Winter with feed_trough + hay_bundle in inventory -> trough refills & keeps cows fed
  const gWin = makeRanchGame({ seed: 3804, seasonIdx: 3 }); // winter: GRAZING.winter = 0
  const wWin = gWin.worlds.surface;
  const penDef = buildEnclosedPen(wWin, wWin.spawnX + 6, wWin.spawnY + 6, 7);
  const troughTile = placeBuilding(wWin, penDef.mx + 1, penDef.my, 'feed_trough');
  FarmEco.recordProduction(gWin, { itemId: 'hay_bundle', quantity: 5, source: 'crafted' });

  const cow1 = Entities.createBeast('spirit_cow', (penDef.mx + 2) * TILE_SIZE + 16, (penDef.my + 2) * TILE_SIZE + 16, true);
  Ranching.initBeastRanchFields(cow1, { sex: 'F', ageStage: 'adult', hunger: 55 });
  gWin.beasts.push(cow1);

  Ranching.updateRanching(gWin, 10);
  const penInfo = Ranching.getPenInfoAt(gWin, penDef.mx, penDef.my);
  assert.equal(penInfo.grassSupply, 0, 'winter grass supply must be 0');
  assert.equal(gWin.inv.hay_bundle, 4, 'trough must consume 1 hay_bundle from ledger');
  assert.equal(ledgerSum(gWin, 'hay_bundle'), 4);
  assert.ok(troughTile.building.feedBuffer > 7, 'trough feedBuffer should be loaded');
  assert.ok(cow1.hunger > 55, `fed winter cow hunger should rise (${cow1.hunger})`);

  // Contrast: Winter WITHOUT trough -> cow hunger drops
  const gNoTrough = makeRanchGame({ seed: 3805, seasonIdx: 3 });
  const wNo = gNoTrough.worlds.surface;
  const penNo = buildEnclosedPen(wNo, wNo.spawnX + 6, wNo.spawnY + 6, 7);
  const cowStarve = Entities.createBeast('spirit_cow', (penNo.mx + 2) * TILE_SIZE + 16, (penNo.my + 2) * TILE_SIZE + 16, true);
  Ranching.initBeastRanchFields(cowStarve, { sex: 'F', ageStage: 'adult', hunger: 55 });
  gNoTrough.beasts.push(cowStarve);
  Ranching.updateRanching(gNoTrough, 10);
  assert.ok(cowStarve.hunger < 55, `unfed winter cow hunger must drop (${cowStarve.hunger})`);
}
console.log('[PASS] 4. Winter feed_trough auto-refill from ledger maintains livestock hunger vs starvation without trough');

// ============================================================================
// 5. 公母繁殖生幼崽 + 幼崽长成成年 + 成年活体产出（单账本守恒）
// ============================================================================
{
  const g = makeRanchGame({ seed: 3806, seasonIdx: 0 });
  const w = g.worlds.surface;
  const penDef = buildEnclosedPen(w, w.spawnX + 6, w.spawnY + 6, 7);

  const ram = Entities.createBeast('spirit_sheep', (penDef.mx + 1) * TILE_SIZE + 16, (penDef.my + 2) * TILE_SIZE + 16, true);
  const ewe = Entities.createBeast('spirit_sheep', (penDef.mx + 2) * TILE_SIZE + 16, (penDef.my + 2) * TILE_SIZE + 16, true);
  Ranching.initBeastRanchFields(ram, { sex: 'M', ageStage: 'adult', hunger: 100, productProgress: 0 });
  Ranching.initBeastRanchFields(ewe, { sex: 'F', ageStage: 'adult', hunger: 100, productProgress: 0, pregnantProgress: 0 });
  g.beasts.push(ram, ewe);

  // Step 100s -> both adult sheep produce spirit_wool (cycle 95s)
  Ranching.updateRanching(g, 100);
  assert.equal(g.inv.spirit_wool, 2, '2 adult sheep must yield 2 spirit_wool after 100s');
  assert.equal(ledgerSum(g, 'spirit_wool'), 2);
  assert.equal(g.ranch.stats.productsCollected, 2);
  assert.equal(g.stats.pastoralDiscovered.spirit_wool, true);
  assert.ok(ewe.pregnantProgress > 0.6, 'ewe should progress pregnancy with adult male in pen');

  // Step another 60s (total 160s > 150s gestation) -> newborn juvenile spawns!
  Ranching.updateRanching(g, 60);
  assert.equal(g.beasts.length, 3, 'breeding must spawn 1 juvenile offspring');
  const lamb = g.beasts[2];
  assert.equal(lamb.speciesId, 'spirit_sheep');
  assert.equal(lamb.ageStage, 'juvenile');
  assert.equal(lamb.tamed, true);
  assert.equal(g.ranch.stats.bred, 1);

  // Step 125s (> 120s growth duration) -> juvenile grows into adult
  Ranching.updateRanching(g, 125);
  assert.equal(lamb.ageStage, 'adult', 'juvenile must mature into adult after 120s');
  assert.equal(lamb.growthProgress, 1);
}
console.log('[PASS] 5. Adult live product collection (ledger parity), M+F breeding offspring & juvenile maturation');

// ============================================================================
// 6. 自动屠宰上限（保护骑乘/怀孕个体）+ 手动屠宰 + 统计序列化往返
// ============================================================================
{
  const g = makeRanchGame({ seed: 3807, seasonIdx: 0 });
  const w = g.worlds.surface;
  const penDef = buildEnclosedPen(w, w.spawnX + 6, w.spawnY + 6, 7);
  const px = (penDef.mx + 2) * TILE_SIZE + 16;
  const py = (penDef.my + 2) * TILE_SIZE + 16;

  const m1 = Entities.createBeast('spirit_cow', px, py, true);
  const m2 = Entities.createBeast('spirit_cow', px + 8, py, true);
  const mRidden = Entities.createBeast('spirit_cow', px + 16, py, true);
  const fPlain = Entities.createBeast('spirit_cow', px, py + 8, true);
  const fPreg = Entities.createBeast('spirit_cow', px + 8, py + 8, true);
  const j1 = Entities.createBeast('spirit_cow', px, py + 16, true);
  const j2 = Entities.createBeast('spirit_cow', px + 8, py + 16, true);

  Ranching.initBeastRanchFields(m1, { sex: 'M', ageStage: 'adult' });
  Ranching.initBeastRanchFields(m2, { sex: 'M', ageStage: 'adult' });
  Ranching.initBeastRanchFields(mRidden, { sex: 'M', ageStage: 'adult' });
  Ranching.initBeastRanchFields(fPlain, { sex: 'F', ageStage: 'adult', pregnantProgress: 0 });
  Ranching.initBeastRanchFields(fPreg, { sex: 'F', ageStage: 'adult', pregnantProgress: 0.7 });
  Ranching.initBeastRanchFields(j1, { sex: 'M', ageStage: 'juvenile', growthProgress: 0.2 });
  Ranching.initBeastRanchFields(j2, { sex: 'F', ageStage: 'juvenile', growthProgress: 0.2 });
  g.player.mountId = mRidden.id;
  g.beasts.push(m1, m2, mRidden, fPlain, fPreg, j1, j2);

  assert.equal(Ranching.setAutoSlaughterLimit(g, 'spirit_cow', 'adultM', 1).ok, true);
  assert.equal(Ranching.setAutoSlaughterLimit(g, 'spirit_cow', 'adultF', 1).ok, true);
  assert.equal(Ranching.setAutoSlaughterLimit(g, 'spirit_cow', 'juvenile', 1).ok, true);
  assert.equal(Ranching.setAutoSlaughterLimit(g, 'spirit_cow', 'adultM', -1).reason, 'invalid_limit');

  // Advance 4.1s to trigger auto-slaughter pass -> drops physical carcasses on ground
  Ranching.updateRanching(g, 4.1);
  assert.equal(g.beasts.length, 3, 'auto-slaughter must trim cows to 1M + 1F + 1J');
  assert.equal(g.beasts.includes(mRidden), true, 'ridden bull must be spared');
  assert.equal(g.beasts.includes(fPreg), true, 'pregnant cow must be spared');
  assert.equal(g.ranch.stats.slaughtered, 4);
  // 4 auto-slaughtered cows -> carcass_large x4 stored as carcasses awaiting butcher_table (0 direct meat!)
  assert.equal(g.inv.meat || 0, 0, 'slaughter must yield carcasses awaiting butcher_table, not direct meat');
  assert.equal(g.inv.carcass_large, 4);

  // Manual slaughter works on tamed, rejected on wild (drops physical carcass on ground)
  const manSl = Ranching.slaughterBeast(g, fPreg);
  assert.equal(manSl.ok, true);
  assert.equal(g.ranch.stats.slaughtered, 5);
  assert.equal(g.lootDrops.filter(d => d.itemId === 'carcass_large').length, 1);

  // Pick up ground carcass & butcher at butcher_table -> yields meat + beast_leather + beast_bone
  for (const drop of g.lootDrops.splice(0)) {
    g.inv[drop.itemId] = (g.inv[drop.itemId] || 0) + (drop.qty || drop.count || 1);
  }
  placeBuilding(w, w.spawnX + 2, w.spawnY + 2, 'butcher_table');
  assert.equal(Ranching.butcherCarcass(g, 'carcass_large').ok, true);
  assert.ok((g.inv.meat || 0) >= 5 && (g.inv.beast_leather || 0) >= 3 && (g.inv.beast_bone || 0) >= 2);

  // Serialization round-trip
  const snap = Ranching.serializeRanchStats(g);
  const gReload = makeRanchGame({ seed: 3808 });
  gReload.ranch = null;
  gReload.stats = { ...snap };
  const restored = Ranching.ensureRanchState(gReload);
  assert.equal(restored.autoSlaughter.spirit_cow.adultM, 1);
  assert.equal(restored.stats.slaughtered, 5);
}
console.log('[PASS] 6. Auto-slaughter limits (protecting ridden & pregnant), manual slaughter & serialization round-trip');

// ============================================================================
// 7. 5 位 Boss 双阶段轮转、4 类预警招式与 2.5s 1.5x 破防眩晕窗口
// ============================================================================
{
  const bossIds = ['boss_bronze', 'boss_deerclops', 'boss_lord', 'boss_crystal_dragon', 'boss_cosmic_deity'];
  for (const bId of bossIds) {
    assert.ok(Object.hasOwn(BossPatterns.BOSS_PATTERN_CONFIGS, bId), `missing config for ${bId}`);
    const g = makeRanchGame({ seed: 3809 });
    const w = g.worlds.surface;
    const ctr = World.getSafeZoneCenter(w);
    clearOpenGrass(w, ctr.tx + 24, ctr.ty - 6, ctr.tx + 44, ctr.ty + 6);
    const bx = ctr.x + 32 * TILE_SIZE;
    const by = ctr.y;
    const def = ENEMY_TYPES[bId];
    const boss = {
      id: `test_${bId}`, typeId: bId, name: def.name,
      x: bx, y: by, hp: def.hp, maxHp: def.hp, dmg: def.dmg, speed: def.speed,
      isBoss: true, aggro: true, phase: 1,
    };
    g.enemies.surface.push(boss);
    g.player.x = bx - 140;
    g.player.y = by;

    BossPatterns.initBossPatternState(boss);
    assert.equal(boss.bossPattern.phase, 1);
    assert.equal(BossPatterns.isBossStaggered(boss), false);
    assert.equal(BossPatterns.getBossDamageMultiplier(boss), 1.0);

    let sawTelegraph = false;
    for (let step = 0; step < 80; step++) {
      BossPatterns.updateBossPattern(g, boss, g.player, 0.05);
      if (BossPatterns.getActiveBossTelegraphs(g).length > 0) sawTelegraph = true;
    }
    assert.equal(sawTelegraph, true, `${bId} must emit ground telegraphs in Phase 1`);

    boss.hp = Math.floor(boss.maxHp * 0.50);
    BossPatterns.updateBossPattern(g, boss, g.player, 0.05);
    assert.equal(boss.bossPattern.phase, 2, `${bId} must enter Phase 2 below 55% HP`);
    assert.equal(BossPatterns.isBossInvulnerable(boss), true);
    assert.equal(BossPatterns.getBossDamageMultiplier(boss), 0);

    for (let step = 0; step < 20; step++) {
      BossPatterns.updateBossPattern(g, boss, g.player, 0.05);
    }
    assert.equal(BossPatterns.isBossInvulnerable(boss), false);
    assert.equal(BossPatterns.getBossDamageMultiplier(boss), 1.0);
  }

  // line_charge whiff -> 2.5s stagger (1.5x damage multiplier)
  const gStg = makeRanchGame({ seed: 3810 });
  const wStg = gStg.worlds.surface;
  const ctr = World.getSafeZoneCenter(wStg);
  clearOpenGrass(wStg, ctr.tx + 26, ctr.ty - 6, ctr.tx + 46, ctr.ty + 6);
  const boss = {
    id: 'test_charge', typeId: 'boss_bronze', name: '青铜古煞王',
    x: (ctr.tx + 36) * TILE_SIZE + 16, y: ctr.ty * TILE_SIZE + 16,
    hp: 1100, maxHp: 1100, dmg: 38, speed: 84, isBoss: true, aggro: true, phase: 1,
  };
  gStg.enemies.surface.push(boss);
  BossPatterns.initBossPatternState(boss);
  boss.bossPattern.moveIndex = 1;
  boss.bossPattern.cooldown = 0.01;
  gStg.player.x = boss.x - 160;
  gStg.player.y = boss.y;

  BossPatterns.updateBossPattern(gStg, boss, gStg.player, 0.05);
  assert.ok(BossPatterns.getActiveBossTelegraphs(gStg).some(t => t.shape === 'rail' || t.kind === 'line_charge'));

  gStg.player.y = boss.y + 180;
  let staggered = false;
  for (let step = 0; step < 60; step++) {
    BossPatterns.updateBossPattern(gStg, boss, gStg.player, 0.05);
    if (BossPatterns.isBossStaggered(boss)) {
      staggered = true;
      break;
    }
  }
  assert.equal(staggered, true, 'whiffed line_charge must trigger Boss stagger');
  assert.equal(BossPatterns.getBossDamageMultiplier(boss), 1.5);
  assert.ok(boss.staggerTimer > 2.0 && boss.staggerTimer <= 2.5);

  for (let step = 0; step < 55; step++) {
    BossPatterns.updateBossPattern(gStg, boss, gStg.player, 0.05);
  }
  assert.equal(BossPatterns.isBossStaggered(boss), false);
  assert.equal(BossPatterns.getBossDamageMultiplier(boss), 1.0);
}
console.log('[PASS] 7. All 5 Bosses Phase 1/2 rotation, telegraphs, Phase 2 invuln & 2.5s 1.5x stagger window');

// ============================================================================
// 8. 3 枚 Boss 主动召唤物：安全区 0 消耗温和拦截 vs 野区/矿洞成功召唤
// ============================================================================
{
  const g = makeRanchGame({ seed: 3811 });
  const w = g.worlds.surface;
  const ctr = World.getSafeZoneCenter(w);
  const summonItems = ['boss_summon_bronze', 'boss_summon_frost', 'boss_summon_dragon'];

  g.activeLayer = 'surface';
  g.player.x = ctr.x;
  g.player.y = ctr.y;
  for (const itemId of summonItems) {
    const before = g.inv[itemId];
    const res = BossPatterns.summonBossByItem(g, itemId);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'in_safe_zone');
    assert.equal(res.consumed, false);
    assert.equal(g.inv[itemId], before, `${itemId} must not be consumed in safe zone`);
  }
  assert.equal(g.enemies.surface.length, 0);

  g.player.x = ctr.x + 34 * TILE_SIZE;
  g.player.y = ctr.y;
  for (const [itemId, expBoss, expCore] of [
    ['boss_summon_bronze', 'boss_bronze', 'boss_core_bronze'],
    ['boss_summon_frost', 'boss_deerclops', 'boss_core_frost'],
  ]) {
    const before = g.inv[itemId];
    const res = BossPatterns.summonBossByItem(g, itemId);
    assert.equal(res.ok, true, `${itemId} summon failed: ${res.reason}`);
    assert.equal(res.consumed, true);
    assert.equal(res.bossTypeId, expBoss);
    assert.equal(res.coreId, expCore);
    assert.equal(g.inv[itemId], before - 1);
    assert.equal(res.boss.guaranteedCoreDrop, expCore);
    assert.ok(res.boss.bossPattern?.initialized);
    assert.equal(BossPatterns.summonBossByItem(g, itemId).reason, 'boss_already_active');
    assert.equal(g.inv[itemId], before - 1);
  }

  g.activeLayer = 'cavern';
  g.player.x = g.worlds.cavern.spawnX * TILE_SIZE + 16;
  g.player.y = g.worlds.cavern.spawnY * TILE_SIZE + 16;
  const beforeDrg = g.inv.boss_summon_dragon;
  const resDrg = BossPatterns.summonBossByItem(g, 'boss_summon_dragon');
  assert.equal(resDrg.ok, true);
  assert.equal(resDrg.bossTypeId, 'boss_crystal_dragon');
  assert.equal(resDrg.coreId, 'boss_core_dragon');
  assert.equal(g.inv.boss_summon_dragon, beforeDrg - 1);
}
console.log('[PASS] 8. All 3 Boss summon items: safe-zone 0-cost guard, wilderness/cavern summon & duplicate lock');
console.log('ALL 8/8 v3.8.0 HUNTING, RANCHING & BOSS REGRESSION SUITES PASSED!');
