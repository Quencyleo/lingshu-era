import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const repoJs = (name) => new URL(`../js/${name}`, import.meta.url).href;

const CFG = await import(repoJs('config.js'));
const Catalog = await import(repoJs('pastoralCatalog.js'));
const World = await import(repoJs('world.js'));
const Farming = await import(repoJs('farming.js'));
const FarmEco = await import(repoJs('farmEconomy.js'));
const Artisan = await import(repoJs('artisanMachines.js'));

const {
  ITEMS, CROPS, BUILDINGS, RECIPES, ITEM_CATEGORY_MAP, ITEM_CATEGORY_META,
  ARTISAN_MACHINE_RULES, GEODE_LOOT_TABLES, SEASONAL_FISH_POOL, SEASONAL_FORAGE_POOL,
  PASTORAL_DISH_BUFFS, SEASONS, TILE_SIZE,
} = CFG;

function makePastoralGame({ seed = 3701, seasonIdx = 0, weather = { id: 'clear', rain: 0, snow: 0 } } = {}) {
  const surface = World.createSurfaceWorld(seed, { humbleStart: false });
  const game = {
    isHost: true,
    day: 2,
    timeOfDay: 8,
    seasonIdx,
    era: 1,
    elapsed: 100,
    weather: { ...weather },
    activeLayer: 'surface',
    worlds: { surface },
    getCurrentWorld() { return this.worlds[this.activeLayer]; },
    inv: { credits: 1000, science: 0 },
    player: {
      x: surface.spawnX * TILE_SIZE + 16,
      y: surface.spawnY * TILE_SIZE + 16,
      hp: 60, maxHp: 150, qi: 40, maxQi: 180, sanity: 50, maxSanity: 100,
      hunger: 40, maxHunger: 100, cult: 0,
    },
    disciples: [],
    beasts: [],
    stats: {},
    unlockedTechs: ['agriculture', 'alchemy_array', 'steam_runes'],
    hasTech(id) { return this.unlockedTechs.includes(id); },
    hasPolicy() { return false; },
    syncBackpack() { this._syncCount = (this._syncCount || 0) + 1; },
    addLog() {},
    toast() {},
  };
  FarmEco.ensureEconomyState(game);
  Farming.ensureFarmState(game);
  return game;
}

function clearPatch(world, x0, y0, x1, y1) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const t = World.getTile(world, x, y, true);
      t.ground = 'grass';
      t.rock = null;
      t.overheadMountain = false;
      t.resource = null;
      t.ruin = null;
      t.building = null;
      t.buildingPartOf = null;
      t.tilled = false;
      t.crop = null;
      t.watered = false;
      t.moisture = 0;
      t.lastMoisture = 0;
      t.draining = false;
      t.spiritInfused = false;
      delete t.fertType;
      delete t.fertilized;
      World.syncBuildingIndexForTile(world, t);
      World.syncCropIndexForTile(world, t);
    }
  }
}

function placeCompletedBuilding(world, tx, ty, bId) {
  const t = World.getTile(world, tx, ty, true);
  t.building = { id: bId, hp: BUILDINGS[bId].hp || 160, maxHp: BUILDINGS[bId].hp || 160, completed: true };
  World.syncBuildingIndexForTile(world, t);
  return t;
}

function prepTilledPlot(world, tx, ty, { moisture = 0.85, cropId = null, growth = 0, cycleId = 1 } = {}) {
  const t = World.getTile(world, tx, ty, true);
  t.tilled = true;
  t.rowId = ty;
  t.moisture = moisture;
  t.lastMoisture = moisture;
  t.watered = moisture >= 0.45;
  t.draining = false;
  t.cycleId = cycleId;
  t.soilQuality = 'normal';
  delete t.fertType;
  delete t.fertilized;
  if (cropId) {
    const max = CROPS[cropId].growTime;
    t.crop = {
      id: cropId, growth, maxGrowth: max, cycleId,
      stage: growth >= max ? 'ripe' : 'growing',
      dryStress: 0, excessWet: 0, quality: 'gold',
    };
  } else {
    t.crop = null;
  }
  World.syncCropIndexForTile(world, t);
  World.markTileDirty(world, t);
  return t;
}

function ledgerTotal(game, itemId) {
  return (game.farmEconomy?.ledger || [])
    .filter(lot => lot.itemId === itemId)
    .reduce((sum, lot) => sum + lot.quantity, 0);
}

// ============================================================================
// 1. 255 物品 / 32 作物 / 58 建筑 / 123 配方完整性 + 反套利 + 0 外部名 / 0 Emoji
// ============================================================================
{
  const expectedRegrow = {
    green_bean: 18,
    spring_berry: 22,
    flame_pepper: 18,
    star_blueberry: 20,
    golden_corn: 22,
    crimson_tomato: 18,
    purple_eggplant: 20,
    frost_cranberry: 20,
    violet_grape: 18,
    frost_plum: 24,
    ancient_immortal_fruit: 36,
    spirit_tea_leaf: 16,
  };
  assert.equal(Object.keys(Catalog.PASTORAL_ITEMS).length, 139);
  assert.equal(Object.keys(Catalog.PASTORAL_CROPS).length, 24);
  assert.equal(Object.keys(Catalog.PASTORAL_BUILDINGS).length, 10);
  assert.ok(Object.keys(ITEMS).length >= 255, `ITEMS must have >= 255 entries, got ${Object.keys(ITEMS).length}`);
  assert.ok(Object.keys(CROPS).length >= 32, `CROPS must have >= 32 entries, got ${Object.keys(CROPS).length}`);
  assert.ok(Object.keys(BUILDINGS).length >= 58, `BUILDINGS must have >= 58 entries, got ${Object.keys(BUILDINGS).length}`);
  assert.ok(RECIPES.length >= 123, `RECIPES must have >= 123 entries, got ${RECIPES.length}`);

  for (const [id, def] of Object.entries(Catalog.PASTORAL_ITEMS)) {
    assert.ok(Object.hasOwn(ITEMS, id), `missing item ${id}`);
    assert.ok(Object.hasOwn(ITEM_CATEGORY_MAP, id), `missing category map for ${id}`);
    assert.ok(Object.hasOwn(ITEM_CATEGORY_META, ITEM_CATEGORY_MAP[id]), `invalid category for ${id}`);
    assert.ok(typeof def.desc === 'string' && def.desc.trim().length >= 8, `missing desc for ${id}`);
  }
  for (const [cid, cDef] of Object.entries(Catalog.PASTORAL_CROPS)) {
    assert.ok(Object.hasOwn(CROPS, cid), `missing crop ${cid}`);
    assert.ok(Object.hasOwn(ITEMS, `seed_${cid}`), `missing seed_${cid}`);
    assert.deepEqual(ITEMS[`seed_${cid}`].seasons, cDef.seasons);
    if (Object.hasOwn(expectedRegrow, cid)) {
      assert.equal(cDef.regrowTime, expectedRegrow[cid], `${cid} regrowTime mismatch`);
    } else {
      assert.equal(cDef.regrowTime, undefined, `${cid} should not regrow`);
    }
  }
  for (const [bId, bDef] of Object.entries(Catalog.PASTORAL_BUILDINGS)) {
    assert.ok(Object.hasOwn(BUILDINGS, bId), `missing building ${bId}`);
    assert.equal(bDef.cat, 'farming');
    assert.ok(typeof bDef.desc === 'string' && bDef.desc.trim().length >= 8);
    for (const mat of Object.keys(bDef.cost || {})) {
      assert.ok(Object.hasOwn(ITEMS, mat), `building ${bId} unknown cost ${mat}`);
    }
  }

  // Fertilizer descriptions strictly aligned with farming.js mechanics
  assert.ok(ITEMS.fert_speed.desc.includes('25%'), 'fert_speed desc must reflect +25%');
  assert.equal(ITEMS.fert_speed.speedBonus, 0.25);
  assert.ok(ITEMS.fert_retain.desc.includes('水分蒸发减半') && ITEMS.fert_retain.desc.includes('保水时间翻倍'),
    'fert_retain desc must reflect half evaporation / double moisture retention');

  // Anti-arbitrage: all 32 pastoral workbench recipes satisfy outVal < inVal
  const seenIds = new Set();
  for (const r of RECIPES) {
    assert.ok(!seenIds.has(r.id), `duplicate recipe id ${r.id}`);
    seenIds.add(r.id);
  }
  for (const r of Catalog.PASTORAL_RECIPES) {
    let inVal = 0;
    let outVal = 0;
    for (const [k, q] of Object.entries(r.in)) {
      assert.ok(Object.hasOwn(ITEMS, k), `recipe ${r.id} missing input ${k}`);
      inVal += (ITEMS[k].price || 0) * q;
    }
    for (const [k, q] of Object.entries(r.out)) {
      assert.ok(Object.hasOwn(ITEMS, k), `recipe ${r.id} missing output ${k}`);
      outVal += (ITEMS[k].price || 0) * q;
    }
    assert.ok(outVal < inVal, `recipe ${r.id} arbitrage risk: out=${outVal} >= in=${inVal}`);
  }

  // Purity & zero system Emoji in pastoral modules
  const extTokens = [
    '\u661f\u9732\u8c37', '\u73af\u4e16\u754c', '\u9a91\u780d', '\u65b9\u821f',
    '\u9965\u8352', '\u6cf0\u62c9\u745e\u4e9a', '\u50f5\u6bc1', '\u6234\u68ee\u7403', '\u5f02\u661f\u5de5\u5382',
    'stardew', 'rimworld', 'factorio', 'terraria', 'zomboid', 'dont starve', "don't starve", 'dyson sphere',
  ];
  const extRe = new RegExp(extTokens.join('|'), 'gi');
  const emojiRe = /\p{Extended_Pictographic}/gu;
  for (const fname of ['pastoralCatalog.js', 'artisanMachines.js', 'farming.js', 'config.js']) {
    const src = readFileSync(new URL(`../js/${fname}`, import.meta.url), 'utf8');
    assert.deepEqual(src.match(extRe) || [], [], `external game name in ${fname}`);
    if (fname === 'pastoralCatalog.js' || fname === 'artisanMachines.js') {
      assert.deepEqual(src.match(emojiRe) || [], [], `system emoji in ${fname}`);
    }
  }
}
console.log('[PASS] 1. Catalog integrity (255 items / 32 crops / 58 buildings / 123 recipes), anti-arbitrage, 0 ext names & 0 emojis');

// ============================================================================
// 2. 12 种复收作物采后不消失、防重采、二次成熟再收 & 非复收/换季清空校验
// ============================================================================
{
  const regrowCrops = Object.values(Catalog.PASTORAL_CROPS).filter(c => c.regrowTime > 0);
  assert.equal(regrowCrops.length, 12);

  for (const def of regrowCrops) {
    const sIdx = SEASONS.findIndex(s => s.id === def.seasons[0]);
    const g = makePastoralGame({ seasonIdx: sIdx });
    const w = g.worlds.surface;
    const tx = w.spawnX + 10;
    const ty = w.spawnY + 10;
    clearPatch(w, tx - 1, ty - 1, tx + 1, ty + 1);
    const tile = prepTilledPlot(w, tx, ty, { moisture: 0.9, cropId: def.id, growth: def.growTime, cycleId: 1 });
    const key = `${tx},${ty}`;

    const first = Farming.harvestOnce(g, key, 1, 'player');
    assert.equal(first.ok, true, `${def.id} first harvest failed: ${first.reason}`);
    assert.ok(tile.crop !== null, `${def.id} regrowing crop must remain planted`);
    assert.equal(tile.crop.id, def.id);
    assert.equal(tile.crop.regrowing, true);
    assert.equal(tile.crop.stage, 'growing');
    assert.equal(tile.crop.growth, Math.max(0, def.growTime - def.regrowTime));
    assert.equal(tile.cycleId, 2);

    // Anti-double-harvest: stale cycleId and not-yet-ripe new cycleId both rejected
    assert.equal(Farming.harvestOnce(g, key, 1, 'player').reason, 'stale_cycle');
    assert.equal(Farming.harvestOnce(g, key, 2, 'player').reason, 'not_ripe');

    const countAfterFirst = g.inv[def.yieldItem];
    assert.ok(countAfterFirst >= def.yieldMin);
    assert.equal(ledgerTotal(g, def.yieldItem), countAfterFirst);

    // Regrow to maturity with continuous irrigation (spiritInfused keeps moisture high)
    tile.spiritInfused = true;
    Farming.stepFarm(g, def.regrowTime + 1);
    assert.equal(tile.crop.stage, 'ripe', `${def.id} should be ripe after regrowTime=${def.regrowTime}s`);
    assert.equal(tile.crop.regrowing, undefined);

    const second = Farming.harvestOnce(g, key, 2, 'player');
    assert.equal(second.ok, true, `${def.id} second harvest failed: ${second.reason}`);
    assert.ok(g.inv[def.yieldItem] > countAfterFirst);
    assert.equal(ledgerTotal(g, def.yieldItem), g.inv[def.yieldItem]);
  }

  // Non-regrowing crop (turnip_jade) clears tile.crop after harvest
  const gNon = makePastoralGame({ seasonIdx: 0 });
  const wNon = gNon.worlds.surface;
  clearPatch(wNon, wNon.spawnX + 10, wNon.spawnY + 10, wNon.spawnX + 12, wNon.spawnY + 12);
  const tNon = prepTilledPlot(wNon, wNon.spawnX + 10, wNon.spawnY + 10, {
    moisture: 0.9, cropId: 'turnip_jade', growth: CROPS.turnip_jade.growTime, cycleId: 1,
  });
  const resNon = Farming.harvestOnce(gNon, `${tNon.x},${tNon.y}`, 1, 'player');
  assert.equal(resNon.ok, true);
  assert.equal(tNon.crop, null, 'non-regrowing crop must clear after harvest');

  // Out-of-season regrowing crop (spring_berry in winter) clears after harvest
  const gOff = makePastoralGame({ seasonIdx: 3 });
  const wOff = gOff.worlds.surface;
  clearPatch(wOff, wOff.spawnX + 10, wOff.spawnY + 10, wOff.spawnX + 12, wOff.spawnY + 12);
  const tOff = prepTilledPlot(wOff, wOff.spawnX + 10, wOff.spawnY + 10, {
    moisture: 0.9, cropId: 'spring_berry', growth: CROPS.spring_berry.growTime, cycleId: 1,
  });
  assert.equal(Farming.harvestOnce(gOff, `${tOff.x},${tOff.y}`, 1, 'player').ok, true);
  assert.equal(tOff.crop, null, 'out-of-season regrowing crop must not regrow');
}
console.log('[PASS] 2. All 12 regrowing crops persist, block double-harvest, regrow to 2nd harvest & clear off-season');

// ============================================================================
// 3. 3 种高阶田园灵肥（fert_speed +25% / fert_retain 蒸发减半 / fert_quality 抗旱保品级）
// ============================================================================
{
  const g = makePastoralGame({ seasonIdx: 0 });
  const w = g.worlds.surface;
  const bx = w.spawnX + 8;
  const by = w.spawnY + 8;
  clearPatch(w, bx - 1, by - 1, bx + 6, by + 2);

  FarmEco.recordProduction(g, { itemId: 'fert_speed', quantity: 2, source: 'crafted' });
  FarmEco.recordProduction(g, { itemId: 'fert_retain', quantity: 2, source: 'crafted' });
  FarmEco.recordProduction(g, { itemId: 'fert_quality', quantity: 2, source: 'crafted' });

  // 3a. fert_speed: exact +25% growth rate
  const pCtrl = prepTilledPlot(w, bx, by, { moisture: 0.95, cropId: 'cauliflower_jade', growth: 0 });
  const pSpd = prepTilledPlot(w, bx + 1, by, { moisture: 0.95, cropId: 'cauliflower_jade', growth: 0 });
  pCtrl.spiritInfused = true;
  pSpd.spiritInfused = true;
  assert.equal(Farming.applyFertilizer(g, `${pSpd.x},${pSpd.y}`, 'fert_speed').ok, true);
  assert.equal(g.inv.fert_speed, 1);
  assert.equal(ledgerTotal(g, 'fert_speed'), 1);
  // Duplicate same fertilizer type rejected cleanly without spending stock
  assert.equal(Farming.applyFertilizer(g, `${pSpd.x},${pSpd.y}`, 'fert_speed').reason, 'cannot_fertilize');
  assert.equal(g.inv.fert_speed, 1);

  Farming.stepFarm(g, 10);
  const ratio = pSpd.crop.growth / pCtrl.crop.growth;
  assert.ok(Math.abs(ratio - 1.25) < 1e-6, `fert_speed expected 1.25x growth, got ${ratio}`);

  // 3b. fert_retain: exact 0.5x evaporation rate (double moisture retention)
  const pDryCtrl = prepTilledPlot(w, bx + 2, by, { moisture: 0.85, cropId: 'turnip_jade', growth: 0 });
  const pRetain = prepTilledPlot(w, bx + 3, by, { moisture: 0.85, cropId: 'turnip_jade', growth: 0 });
  assert.equal(Farming.applyFertilizer(g, `${pRetain.x},${pRetain.y}`, 'fert_retain').ok, true);
  assert.equal(g.inv.fert_retain, 1);
  Farming.stepFarm(g, 5);
  const dropCtrl = 0.85 - pDryCtrl.moisture;
  const dropRetain = 0.85 - pRetain.moisture;
  assert.ok(dropCtrl > 0.3 && Math.abs(dropRetain / dropCtrl - 0.5) < 1e-6,
    `fert_retain expected half evaporation (${dropRetain} vs ${dropCtrl})`);

  // 3c. fert_quality: offsets 1 tier of dry-stress grade drop (silver -> gold)
  const pQualCtrl = prepTilledPlot(w, bx + 4, by, { moisture: 0.1, cropId: 'spring_potato', growth: 0 });
  const pQual = prepTilledPlot(w, bx + 5, by, { moisture: 0.1, cropId: 'spring_potato', growth: 0 });
  assert.equal(Farming.applyFertilizer(g, `${pQual.x},${pQual.y}`, 'fert_quality').ok, true);
  assert.equal(g.inv.fert_quality, 1);
  Farming.stepFarm(g, 5); // 5s dryStress > 3 -> dryGrade drops from 2 (gold) to 1 (silver)
  assert.equal(Farming.getPlotQualityGrade(pQualCtrl), 'silver');
  assert.equal(Farming.getPlotQualityGrade(pQual), 'gold');

  // 3d. Zero-stock rollback check
  g.inv.fert_speed = 0;
  FarmEco.ensureEconomyState(g);
  const pEmpty = prepTilledPlot(w, bx, by + 1, { moisture: 0.8 });
  const failFert = Farming.applyFertilizer(g, `${pEmpty.x},${pEmpty.y}`, 'fert_speed');
  assert.equal(failFert.ok, false);
  assert.equal(pEmpty.fertType, undefined);
}
console.log('[PASS] 3. All 3 fertilizers (fert_speed +25%, fert_retain 0.5x evap, fert_quality grade shield & rollback)');

// ============================================================================
// 4. 3 阶洒水器精确 4 / 8 / 24 格润湿 + 破晓/周期脉动 + 镇田灵偶 8 格增产加成
// ============================================================================
{
  // Coordinate coverage checks
  const c4 = Artisan.getSprinklerCoveredCoords(50, 50, 'sprinkler_basic');
  const c8 = Artisan.getSprinklerCoveredCoords(50, 50, 'sprinkler_quality');
  const c24 = Artisan.getSprinklerCoveredCoords(50, 50, 'sprinkler_jade');
  assert.equal(c4.length, 4);
  assert.equal(c8.length, 8);
  assert.equal(c24.length, 24);
  assert.ok(c4.every(([x, y]) => Math.abs(x - 50) + Math.abs(y - 50) === 1));
  assert.ok(c8.every(([x, y]) => Math.max(Math.abs(x - 50), Math.abs(y - 50)) === 1));
  assert.ok(c24.every(([x, y]) => Math.max(Math.abs(x - 50), Math.abs(y - 50)) >= 1 && Math.max(Math.abs(x - 50), Math.abs(y - 50)) <= 2));

  // Real world watering pulse verification for each tier independently
  for (const [bId, expectedCount] of [['sprinkler_basic', 4], ['sprinkler_quality', 8], ['sprinkler_jade', 24]]) {
    const g = makePastoralGame();
    const w = g.worlds.surface;
    const cx = w.spawnX + 12;
    const cy = w.spawnY + 12;
    clearPatch(w, cx - 3, cy - 3, cx + 3, cy + 3);
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx === 0 && dy === 0) continue;
        prepTilledPlot(w, cx + dx, cy + dy, { moisture: 0 });
      }
    }
    const sTile = placeCompletedBuilding(w, cx, cy, bId);
    const watered = Artisan.updateSprinklersAndScarecrows(g, 0, { forceDawn: true });
    assert.equal(watered, expectedCount, `${bId} expected ${expectedCount} watered plots, got ${watered}`);
    assert.equal(sTile.building.lastWaterPulseAt, g.elapsed);

    // Count actual watered tiles in 7x7 patch
    let actualWet = 0;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (World.getTile(w, cx + dx, cy + dy, false).watered) actualWet++;
      }
    }
    assert.equal(actualWet, expectedCount);
  }

  // Scarecrow ward (Chebyshev radius 8, non-stacking, +1 harvest yield)
  const gSc = makePastoralGame({ seasonIdx: 0 });
  const wSc = gSc.worlds.surface;
  const sx = wSc.spawnX + 10;
  const sy = wSc.spawnY + 10;
  clearPatch(wSc, sx - 2, sy - 10, sx + 12, sy + 10);

  // Blueprint scarecrow grants 0 bonus
  const scTile = World.getTile(wSc, sx, sy, true);
  scTile.building = { id: 'scarecrow_ward', blueprint: true, hp: 150, maxHp: 150 };
  World.syncBuildingIndexForTile(wSc, scTile);
  assert.equal(Artisan.getScarecrowYieldBonus(wSc, sx + 4, sy), 0);

  // Completed scarecrow grants 0.12 within Chebyshev <= 8 and 0 at 9
  scTile.building = { id: 'scarecrow_ward', completed: true, hp: 150, maxHp: 150 };
  World.syncBuildingIndexForTile(wSc, scTile);
  assert.equal(Artisan.getScarecrowYieldBonus(wSc, sx + 8, sy - 8), 0.12);
  assert.equal(Artisan.getScarecrowYieldBonus(wSc, sx + 9, sy), 0);

  // Actual harvest comparison: warded plot yields +1 over unwarded plot
  const pIn = prepTilledPlot(wSc, sx + 3, sy, { moisture: 0.9, cropId: 'turnip_jade', growth: CROPS.turnip_jade.growTime });
  const pOut = prepTilledPlot(wSc, sx + 10, sy, { moisture: 0.9, cropId: 'turnip_jade', growth: CROPS.turnip_jade.growTime });
  const inv0 = gSc.inv.turnip_jade || 0;
  const hIn = Farming.harvestOnce(gSc, `${pIn.x},${pIn.y}`, 1, 'player');
  const qtyIn = (gSc.inv.turnip_jade || 0) - inv0;
  const hOut = Farming.harvestOnce(gSc, `${pOut.x},${pOut.y}`, 1, 'player');
  const qtyOut = (gSc.inv.turnip_jade || 0) - inv0 - qtyIn;
  assert.equal(hIn.ok, true);
  assert.equal(hOut.ok, true);
  assert.equal(qtyIn - qtyOut, 1, `scarecrow ward must add +1 crop yield (in=${qtyIn}, out=${qtyOut})`);
}
console.log('[PASS] 4. 3-tier sprinklers (exact 4/8/24 tiles + dawn pulse) & scarecrow ward (radius 8 +1 yield)');

// ============================================================================
// 5. 6 台工坊加工 + 蜂箱花蜜升级/冬眠 + 引雷柱雨天充能 + 反洗白单账本守恒
// ============================================================================
{
  const g = makePastoralGame({ seasonIdx: 0, weather: { id: 'clear', rain: 0, snow: 0 } });
  const w = g.worlds.surface;
  const x0 = w.spawnX + 6;
  const y0 = w.spawnY + 6;
  clearPatch(w, x0 - 2, y0 - 2, x0 + 16, y0 + 6);

  const kegTile = placeCompletedBuilding(w, x0, y0, 'artisan_keg');
  const jarTile = placeCompletedBuilding(w, x0 + 2, y0, 'artisan_jar');
  const pressTile = placeCompletedBuilding(w, x0 + 4, y0, 'artisan_press');
  const seedTile = placeCompletedBuilding(w, x0 + 6, y0, 'seed_extractor');
  const beeTile = placeCompletedBuilding(w, x0 + 8, y0, 'bee_house');
  const boltTile = placeCompletedBuilding(w, x0 + 10, y0, 'lightning_collector');

  // Seed inputs via ledger (non-CROPS raw ranch/forage items use legacy provenance per schema v5)
  assert.equal(FarmEco.recordProduction(g, { itemId: 'violet_grape', quantity: 2, source: 'farm', quality: 'normal' }).ok, true);
  assert.equal(FarmEco.recordProduction(g, { itemId: 'violet_grape', quantity: 1, source: 'market', quality: 'normal' }).ok, true);
  assert.equal(FarmEco.recordProduction(g, { itemId: 'fish_roe', quantity: 1, source: 'legacy', batchId: 'test:roe' }).ok, true);
  assert.equal(FarmEco.recordProduction(g, { itemId: 'wild_truffle', quantity: 1, source: 'legacy', batchId: 'test:truffle' }).ok, true);
  assert.equal(FarmEco.recordProduction(g, { itemId: 'large_spirit_milk', quantity: 1, source: 'legacy', batchId: 'test:milk' }).ok, true);
  assert.equal(FarmEco.recordProduction(g, { itemId: 'sun_melon', quantity: 1, source: 'farm' }).ok, true);

  // 5a. artisan_keg: grape -> fruit_wine (crafted), then age -> aged_wine (silver quality boost!)
  assert.equal(Artisan.getArtisanMachineStatus(g, kegTile.x, kegTile.y).state, 'idle');
  const loadKeg = Artisan.loadArtisanMachine(g, kegTile.x, kegTile.y, 'violet_grape');
  assert.equal(loadKeg.ok, true);
  assert.equal(loadKeg.outputId, 'artisan_fruit_wine');
  assert.equal(Artisan.loadArtisanMachine(g, kegTile.x, kegTile.y, 'violet_grape').reason, 'machine_busy');
  assert.equal(Artisan.getArtisanMachineStatus(g, kegTile.x, kegTile.y).state, 'working');
  assert.equal(Artisan.collectArtisanMachine(g, kegTile.x, kegTile.y).reason, 'not_ready');

  // 5b. artisan_jar: fish_roe -> artisan_caviar
  const loadJar = Artisan.loadArtisanMachine(g, jarTile.x, jarTile.y, 'fish_roe');
  assert.equal(loadJar.ok, true);
  assert.equal(loadJar.outputId, 'artisan_caviar');

  // 5c. artisan_press: wild_truffle -> artisan_truffle_oil
  const loadPress = Artisan.loadArtisanMachine(g, pressTile.x, pressTile.y, 'wild_truffle');
  assert.equal(loadPress.ok, true);
  assert.equal(loadPress.outputId, 'artisan_truffle_oil');

  // 5d. seed_extractor: sun_melon -> 2x seed_sun_melon
  const loadSeed = Artisan.loadArtisanMachine(g, seedTile.x, seedTile.y, 'sun_melon');
  assert.equal(loadSeed.ok, true);
  assert.equal(loadSeed.outputId, 'seed_sun_melon');
  assert.equal(loadSeed.outputCount, 2);

  // 5e. lightning_collector dormant in clear weather
  assert.equal(Artisan.getArtisanMachineStatus(g, boltTile.x, boltTile.y).state, 'dormant');

  // Advance 70s -> keg, jar, press, seed_extractor, bee_house (no flowers -> wild_honey) all finish; lightning_collector stays dormant
  const doneCount = Artisan.updateArtisanMachines(g, 70);
  assert.equal(doneCount, 5);
  assert.equal(Artisan.getArtisanMachineStatus(g, kegTile.x, kegTile.y).state, 'ready');
  assert.equal(boltTile.building.artisan, undefined);

  const cKeg = Artisan.collectArtisanMachine(g, kegTile.x, kegTile.y);
  const cJar = Artisan.collectArtisanMachine(g, jarTile.x, jarTile.y);
  const cPress = Artisan.collectArtisanMachine(g, pressTile.x, pressTile.y);
  const cSeed = Artisan.collectArtisanMachine(g, seedTile.x, seedTile.y);
  const cBee1 = Artisan.collectArtisanMachine(g, beeTile.x, beeTile.y);
  assert.equal(cKeg.itemId, 'artisan_fruit_wine');
  assert.equal(cJar.itemId, 'artisan_caviar');
  assert.equal(cPress.itemId, 'artisan_truffle_oil');
  assert.equal(cSeed.itemId, 'seed_sun_melon');
  assert.equal(cSeed.count, 2);
  assert.equal(cBee1.itemId, 'wild_honey');
  // Double-collect prevented
  assert.equal(Artisan.collectArtisanMachine(g, kegTile.x, kegTile.y).reason, 'not_ready');

  // Age artisan_fruit_wine -> artisan_aged_wine with quality upgrade (normal -> silver)
  const loadAge = Artisan.loadArtisanMachine(g, kegTile.x, kegTile.y, 'artisan_fruit_wine');
  assert.equal(loadAge.ok, true);
  assert.equal(loadAge.outputId, 'artisan_aged_wine');
  assert.equal(loadAge.quality, 'silver');
  Artisan.updateArtisanMachines(g, 115);
  const cAge = Artisan.collectArtisanMachine(g, kegTile.x, kegTile.y);
  assert.equal(cAge.ok, true);
  assert.equal(cAge.itemId, 'artisan_aged_wine');
  assert.equal(cAge.quality, 'silver');

  // large_spirit_milk -> gold artisan_cheese in press
  assert.equal(Artisan.loadArtisanMachine(g, pressTile.x, pressTile.y, 'large_spirit_milk').quality, 'gold');
  Artisan.updateArtisanMachines(g, 40);
  assert.equal(Artisan.collectArtisanMachine(g, pressTile.x, pressTile.y).quality, 'gold');

  // Anti-laundering: consume market-sourced grape -> artisan_fruit_wine must stay source='market'
  const gMarket = makePastoralGame({ seasonIdx: 0 });
  const wM = gMarket.worlds.surface;
  clearPatch(wM, wM.spawnX + 6, wM.spawnY + 6, wM.spawnX + 8, wM.spawnY + 8);
  const mKeg = placeCompletedBuilding(wM, wM.spawnX + 7, wM.spawnY + 7, 'artisan_keg');
  FarmEco.recordProduction(gMarket, { itemId: 'violet_grape', quantity: 1, source: 'market' });
  assert.equal(Artisan.loadArtisanMachine(gMarket, mKeg.x, mKeg.y, 'violet_grape').ok, true);
  Artisan.updateArtisanMachines(gMarket, 60);
  assert.equal(Artisan.collectArtisanMachine(gMarket, mKeg.x, mKeg.y).ok, true);
  const mLot = gMarket.farmEconomy.ledger.find(l => l.itemId === 'artisan_fruit_wine');
  assert.equal(mLot?.source, 'market', 'market-bought input must not be laundered into crafted provenance');

  // Bee house flower upgrade (sun_flower within radius 5 -> artisan_flower_honey) & winter dormancy
  prepTilledPlot(w, beeTile.x + 3, beeTile.y, { moisture: 0.9, cropId: 'sun_flower', growth: 20 });
  beeTile.building.artisan = null;
  Artisan.updateArtisanMachines(g, 65);
  const cBeeFlower = Artisan.collectArtisanMachine(g, beeTile.x, beeTile.y);
  assert.equal(cBeeFlower.ok, true);
  assert.equal(cBeeFlower.itemId, 'artisan_flower_honey', 'nearby flower must upgrade honey to artisan_flower_honey');

  g.seasonIdx = 3; // Winter -> bee_house dormant
  assert.equal(Artisan.getArtisanMachineStatus(g, beeTile.x, beeTile.y).state, 'dormant');
  assert.equal(Artisan.updateArtisanMachines(g, 100), 0);

  // Lightning collector charges during rain -> produces battery
  g.weather = { id: 'rain', rain: 1, snow: 0 };
  assert.equal(Artisan.getArtisanMachineStatus(g, boltTile.x, boltTile.y).state, 'working');
  assert.equal(Artisan.updateArtisanMachines(g, 90), 1);
  const cBolt = Artisan.collectArtisanMachine(g, boltTile.x, boltTile.y);
  assert.equal(cBolt.ok, true);
  assert.equal(cBolt.itemId, 'battery');
  assert.equal(g.inv.battery, 1);

  // Non-host guest rejected on artisan actions
  const guest = { ...g, isHost: false };
  assert.equal(Artisan.loadArtisanMachine(guest, kegTile.x, kegTile.y, 'violet_grape').reason, 'host_only');
}
console.log('[PASS] 5. All 6 artisan machines, bee flower upgrade & winter dormancy, lightning rain charge & anti-laundering');

// ============================================================================
// 6. 4 种晶簇抽取（geode_earth / geode_frozen / geode_magma / geode_omni）+ 原子回滚
// ============================================================================
{
  const g = makePastoralGame({ seed: 98765 });
  const geodes = ['geode_earth', 'geode_frozen', 'geode_magma', 'geode_omni'];
  for (const gid of geodes) {
    FarmEco.recordProduction(g, { itemId: gid, quantity: 3, source: 'legacy', batchId: `seed:${gid}` });
    const allowed = new Set(GEODE_LOOT_TABLES[gid].map(r => r.itemId));
    for (let k = 0; k < 3; k++) {
      const prevCracked = g.stats.geodesCracked || 0;
      const beforeQty = g.inv[gid];
      const res = Artisan.crackGeode(g, gid);
      assert.equal(res.ok, true, `crackGeode ${gid} failed: ${res.reason}`);
      assert.equal(g.inv[gid], beforeQty - 1);
      assert.ok(allowed.has(res.itemId), `unexpected loot ${res.itemId} from ${gid}`);
      assert.equal(g.stats.geodesCracked, prevCracked + 1);
      assert.equal(g.stats.pastoralDiscovered[res.itemId], true);
      assert.equal(ledgerTotal(g, res.itemId), g.inv[res.itemId]);
    }
    // Empty geode fails cleanly
    assert.equal(Artisan.crackGeode(g, gid).ok, false);
  }
  assert.equal(Artisan.crackGeode(g, 'unknown_geode').reason, 'invalid_geode');

  // Overflow rollback check
  const gOv = makePastoralGame({ seed: 42 });
  FarmEco.recordProduction(gOv, { itemId: 'geode_earth', quantity: 1, source: 'legacy', batchId: 'ov:g' });
  for (const row of GEODE_LOOT_TABLES.geode_earth) {
    gOv.inv[row.itemId] = Number.MAX_SAFE_INTEGER;
  }
  const failOv = Artisan.crackGeode(gOv, 'geode_earth');
  assert.equal(failOv.ok, false);
  assert.equal(gOv.inv.geode_earth, 1, 'failed geode crack must roll back geode stock');
}
console.log('[PASS] 6. All 4 geodes crack deterministically with ledger parity, discovery tracking & atomic rollback');

// ============================================================================
// 7. 16 种四季全水域灵鱼与蟹笼 + 16 种四季采集与割胶树蜜全覆盖
// ============================================================================
{
  const seenFish = new Set();
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    for (const weather of ['clear', 'rain', 'snow']) {
      for (let i = 0; i < 200; i++) {
        const f = Artisan.rollSeasonalFish(season, weather, 12, () => i / 200);
        assert.ok(f && Object.hasOwn(ITEMS, f), `invalid fish ${f}`);
        seenFish.add(f);
      }
    }
  }
  // Rain-only spring fish must NOT appear in clear spring
  const clearSpringFish = new Set();
  for (let i = 0; i < 200; i++) clearSpringFish.add(Artisan.rollSeasonalFish('spring', 'clear', 12, () => i / 200));
  assert.equal(clearSpringFish.has('fish_eel'), false, 'fish_eel requires rain');
  assert.equal(clearSpringFish.has('fish_legend_dragon'), false, 'fish_legend_dragon requires rain/snow');

  const rainSpringFish = new Set();
  for (let i = 0; i < 200; i++) rainSpringFish.add(Artisan.rollSeasonalFish('spring', 'rain', 12, () => i / 200));
  assert.equal(rainSpringFish.has('fish_eel'), true);
  assert.equal(rainSpringFish.has('fish_legend_dragon'), true);

  for (const row of SEASONAL_FISH_POOL.crab_pot) seenFish.add(row.id);
  const allCatalogFish = Object.keys(Catalog.PASTORAL_ITEMS).filter(id => id.startsWith('fish_') && id !== 'fish_roe');
  assert.deepEqual([...seenFish].sort(), allCatalogFish.sort(), 'all 16 seasonal/crab_pot fish must be reachable');

  // All 16 forage & tree-tap items reachable
  const seenForage = new Set();
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    for (let i = 0; i < 200; i++) {
      const item = Artisan.rollSeasonalForage(season, () => i / 200);
      assert.ok(item && Object.hasOwn(ITEMS, item), `invalid forage ${item}`);
      seenForage.add(item);
    }
  }
  for (const tap of Object.values(SEASONAL_FORAGE_POOL.tree_tap)) {
    assert.ok(Object.hasOwn(ITEMS, tap.id));
    seenForage.add(tap.id);
  }
  const expectedForage = [
    'wild_bamboo_shoot', 'wild_leek', 'wild_plum_berry', 'summer_lotus_seed',
    'cicada_shell', 'wild_hazelnut', 'wild_chanterelle', 'wild_morel',
    'wild_truffle', 'snow_yam', 'crystal_winter_berry', 'tree_sap',
    'oak_resin', 'pine_tar', 'maple_syrup', 'wild_honey',
  ];
  assert.deepEqual([...seenForage].sort(), [...expectedForage].sort(), 'all 16 forage/tree_tap items must be reachable');
}
console.log('[PASS] 7. All 16 seasonal/crab_pot fish (weather-gated) & all 16 forage/tree_tap items verified');

// ============================================================================
// 8. 12 道田园仙膳增益 + 叠层/刷新/过期 + 门人心情 + 单账本守恒 + 牧场日产
// ============================================================================
{
  const g = makePastoralGame();
  const nearDisc = { id: 'd_near', name: '林青', hp: 100, maxHp: 100, x: g.player.x + 64, y: g.player.y, mood: 70 };
  const farDisc = { id: 'd_far', name: '陆远', hp: 100, maxHp: 100, x: g.player.x + TILE_SIZE * 12, y: g.player.y, mood: 70 };
  g.disciples.push(nearDisc, farDisc);

  const dishes = Object.keys(Catalog.PASTORAL_ITEMS).filter(id => id.startsWith('dish_'));
  assert.equal(dishes.length, 12);

  for (const dishId of dishes) {
    FarmEco.recordProduction(g, { itemId: dishId, quantity: 2, source: 'crafted' });
    g.player.hunger = 20;
    g.player.hp = 40;
    g.player.qi = 20;
    g.player.sanity = 20;
    const cultBefore = g.player.cult;

    const res = Artisan.consumePastoralDish(g, dishId);
    assert.equal(res.ok, true, `consumePastoralDish ${dishId} failed: ${res.reason}`);
    assert.equal(g.inv[dishId], 1);
    assert.equal(ledgerTotal(g, dishId), 1, `ledger mismatch after consuming ${dishId}`);
    if (ITEMS[dishId].hunger) assert.ok(g.player.hunger > 20);
    if (ITEMS[dishId].cult) assert.equal(g.player.cult, cultBefore + ITEMS[dishId].cult);
  }

  // dish_lavish_feast boosts nearby disciple (+15) but not distant disciple
  assert.equal(nearDisc.mood, 85);
  assert.equal(farDisc.mood, 70);

  // Stacked active modifiers from distinct dishes
  const mods = Artisan.getActivePastoralBuffModifiers(g);
  assert.ok(mods.speedMult > 1.3, `expected stacked speedMult > 1.3, got ${mods.speedMult}`);
  assert.ok(mods.farmBonus > 0.5, `expected stacked farmBonus > 0.5, got ${mods.farmBonus}`);
  assert.ok(mods.mineBonus >= 0.2);
  assert.ok(mods.fishBonus >= 0.6);
  assert.ok(mods.defBonus >= 40);

  // Eating same dish refreshes without duplicating buff entry
  const countBeforeRefresh = g.player.pastoralBuffs.length;
  assert.equal(Artisan.consumePastoralDish(g, 'dish_fried_egg').ok, true);
  assert.equal(g.player.pastoralBuffs.length, countBeforeRefresh);
  assert.equal(g.inv.dish_fried_egg, 0);
  assert.equal(ledgerTotal(g, 'dish_fried_egg'), 0);

  // Advancing farm ticks past max duration expires all buffs cleanly
  Farming.stepFarm(g, 400);
  const expired = Artisan.getActivePastoralBuffModifiers(g);
  assert.deepEqual(expired, { speedMult: 1, farmBonus: 0, mineBonus: 0, fishBonus: 0, defBonus: 0 });

  // Pasture daily animal products: once per day, bounded, ledger conserved
  const gP = makePastoralGame();
  const wP = gP.worlds.surface;
  clearPatch(wP, wP.spawnX + 10, wP.spawnY + 10, wP.spawnX + 12, wP.spawnY + 12);
  placeCompletedBuilding(wP, wP.spawnX + 10, wP.spawnY + 10, 'beast_pen');
  gP.beasts.push(
    { id: 'b1', speciesId: 'armored_ox', tamed: true, hp: 100 },
    { id: 'b2', speciesId: 'azure_phoenix', tamed: true, hp: 100 },
    { id: 'b3', speciesId: 'spirit_stag', tamed: true, hp: 100 },
  );
  const day2Prod = Artisan.updatePastureAnimalProducts(gP, 1);
  assert.equal(day2Prod, 4, '3 tamed beasts + 1 beast_pen should yield 4 ranch products');
  assert.equal(Artisan.updatePastureAnimalProducts(gP, 1), 0, 'same-day re-run must be idempotent');
  assert.equal(gP.inv.spirit_milk, 1);
  assert.equal(gP.inv.spirit_egg, 1);
  assert.equal(gP.inv.goat_milk, 1);
  assert.equal(ledgerTotal(gP, 'spirit_milk'), gP.inv.spirit_milk);
  gP.day = 3;
  assert.equal(Artisan.updatePastureAnimalProducts(gP, 1), 4, 'new day yields next batch');
}
console.log('[PASS] 8. All 12 dishes (buff stacking/refresh/expiry/feast mood), ledger conservation & daily ranch products');
console.log('ALL 8/8 v3.7.0 PASTORAL REGRESSION SUITES PASSED!');
