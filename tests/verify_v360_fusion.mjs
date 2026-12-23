import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const repoJs = (name) => new URL(`../js/${name}`, import.meta.url).href;

const SF = await import(repoJs('sandboxFusion.js'));
const CZ = await import(repoJs('colonyZones.js'));
const Farming = await import(repoJs('farming.js'));
const FarmEco = await import(repoJs('farmEconomy.js'));
const World = await import(repoJs('world.js'));

function makeMockGame() {
  const surface = World.createSurfaceWorld(12345, { humbleStart: false });
  const game = {
    isHost: true,
    day: 1,
    timeOfDay: 9,
    seasonIdx: 0,
    era: 2,
    elapsed: 100,
    activeLayer: 'surface',
    worlds: { surface },
    getCurrentWorld() { return this.worlds[this.activeLayer]; },
    inv: {
      credits: 2000, science: 0,
      wood: 60, stone: 60, coal: 40, iron: 80, copper: 60, spirit_stone: 60,
      alloy_plate: 20, scrap: 30, circuit_board: 10, battery: 10, chip: 10,
      rice: 20, lingzhi: 15, icelotus: 10, bloodginseng: 8, peach_fruit: 10,
      star_flower: 8, quantum_shroom: 8, fish: 10, meat: 12,
      dragon_koi: 2, void_pearl: 2, dragon_scale: 2, realm_core: 2,
      spirit_meal: 8, spirit_jerky: 6, pill_qi: 6, jade_incense: 4,
      spirit_wine: 4, dried_lingzhi: 4, war_gear: 6, boss_talisman: 2,
    },
    ownedEquip: ['jade_pendant', 'wind_wheels', 'gas_mask', 'drone_shield'],
    player: { x: surface.spawnX * 32 + 16, y: surface.spawnY * 32 + 16, hp: 100, maxHp: 120, qi: 50, maxQi: 150, sanity: 80, cultivation: 0, realm: 2 },
    disciples: [
      { id: 'd1', name: '林一', hp: 100, maxHp: 100, x: surface.spawnX * 32, y: surface.spawnY * 32, workPriorities: { guard: 2, doctor: 2, farm: 1, build: 2, mine: 2, chop: 2, craft: 1, haul: 1 } },
      { id: 'd2', name: '苏二', hp: 100, maxHp: 100, x: surface.spawnX * 32 + 8, y: surface.spawnY * 32 + 8, workPriorities: { guard: 2, doctor: 2, farm: 1, build: 2, mine: 2, chop: 2, craft: 2, haul: 1 } },
    ],
    beasts: [],
    lootDrops: [],
    effects: [],
    stats: {},
    unlockedTechs: ['agriculture', 'metallurgy', 'alchemy_array', 'steam_runes', 'electric_qi'],
    hasTech(t) { return this.unlockedTechs.includes(t); },
    hasPolicy() { return false; },
    addItem(id, amt) {
      this.inv[id] = (this.inv[id] || 0) + amt;
      if (amt > 0 && SF.PERISHABLE_ITEMS.includes(id)) SF.blendFreshnessOnGain(this, id, amt);
    },
    consumeCost(cost) {
      for (const [k, v] of Object.entries(cost || {})) if ((this.inv[k] || 0) < v) return false;
      for (const [k, v] of Object.entries(cost || {})) this.inv[k] -= v;
      return true;
    },
    syncBackpack() {},
    sortBackpackStorage() {},
    toast() {},
    addLog() {},
    spawnFloat() {},
    spawnParticles() {},
    audio: { play() {} },
  };
  FarmEco.ensureEconomyState(game);
  Farming.ensureFarmState(game);
  CZ.resetColonyState(game);
  SF.resetSandboxFusionState(game);
  const sx = surface.spawnX, sy = surface.spawnY;
  const stTile = World.getTile(surface, sx + 2, sy, true);
  stTile.building = { id: 'alchemy_stove', hp: 180, maxHp: 180 };
  World.syncBuildingIndexForTile(surface, stTile);
  const wsTile = World.getTile(surface, sx + 15, sy, true);
  wsTile.building = { id: 'watchtower', hp: 300, maxHp: 300 };
  World.syncBuildingIndexForTile(surface, wsTile);
  return game;
}

const g = makeMockGame();
const sw = g.worlds.surface;

// 1. Atomic Task Reservation Lock + Stockpile Priority (1-4)
const z1 = CZ.addZoneRect(g, 'stockpile', sw.spawnX + 1, sw.spawnY + 1, sw.spawnX + 2, sw.spawnY + 2);
const z2 = CZ.addZoneRect(g, 'stockpile', sw.spawnX + 5, sw.spawnY + 5, sw.spawnX + 6, sw.spawnY + 6);
assert.equal(z1.ok, true);
assert.equal(z2.ok, true);
SF.setStockpilePriority(g, z2.zone.id, 4);
SF.setStockpilePriority(g, z1.zone.id, 1);
g.lootDrops.push(
  { id: 'dropA', itemId: 'wood', qty: 3, x: (sw.spawnX - 2) * 32, y: sw.spawnY * 32, layer: 'surface' },
  { id: 'dropB', itemId: 'stone', qty: 3, x: (sw.spawnX - 3) * 32, y: sw.spawnY * 32, layer: 'surface' },
);
const t1 = CZ.getNextZoneTaskForDisciple(g, g.disciples[0]);
const t2 = CZ.getNextZoneTaskForDisciple(g, g.disciples[1]);
assert.equal(t1.zoneId, z2.zone.id);
assert.notEqual(t1.reserveKey, t2.reserveKey);
assert.equal(SF.getActiveReservationCount(g), 2);
console.log('[PASS] 1. Atomic Task Reservation Lock + Stockpile Priority (1-4)');

// 2. Smart Work Bills ("Do until X") + Live Diagnostic Status
const startMeal = g.inv.spirit_meal;
const billRes = SF.addWorkBill(g, 'cook_meal', { mode: 'until', target: startMeal + 4 });
assert.equal(billRes.ok, true);
assert.equal(SF.getWorkBillStatus(g, billRes.bill).state, 'running');
SF.updateSandboxFusion(g, 5.1);
SF.updateSandboxFusion(g, 5.1);
assert.equal(SF.getWorkBillStatus(g, billRes.bill).state, 'satisfied');
const afterTarget = g.inv.spirit_meal;
SF.updateSandboxFusion(g, 5.1);
assert.equal(g.inv.spirit_meal, afterTarget);
console.log('[PASS] 2. Smart Work Bills + Live Diagnostic Status');

// 3. Tiered AoE Tools (1x1 -> 1x3 -> 3x3) & Tool Runes
assert.equal(SF.getToolSweepOffsets(g, 'tool_hoe', 0, 0, 5, 0).length, 1);
assert.equal(SF.upgradeToolTier(g, 'tool_hoe').ok, true);
assert.equal(SF.getToolSweepOffsets(g, 'tool_hoe', 0, 0, 5, 0).length, 3);
assert.equal(SF.upgradeToolTier(g, 'tool_hoe').ok, true);
assert.equal(SF.getToolSweepOffsets(g, 'tool_hoe', 0, 0, 5, 0).length, 9);
assert.equal(SF.engraveToolRune(g, 'tool_pick', 'efficiency').ok, true);
assert.equal(SF.getToolPowerMultiplier(g, 'tool_pick') >= 1.45, true);
assert.equal(SF.engraveToolRune(g, 'tool_axe', 'mending').ok, true);
const qiBefore = g.player.qi;
SF.onToolActionSuccess(g, 'tool_axe', 'wood', 0, 0);
assert.equal(g.player.qi, qiBefore + 3);
console.log('[PASS] 3. Tiered AoE Tools (1x1->1x3->3x3) & Tool Runes');

// 4. 6-Hall Offering Bundles
for (const slot of SF.OFFERING_BUNDLES[0].slots) {
  assert.equal(SF.submitOfferingSlot(g, 'pastoral', slot.itemId).ok, true);
}
assert.equal(SF.isBundleComplete(g, 'pastoral'), true);
assert.equal(SF.getFusionStatModifiers(g).cropGrowthMult, 1.25);
console.log('[PASS] 4. 6-Hall Sect Offering Bundles + Crop Growth Passive');

// 5. 4-Slot Tag Alchemy Pot & Discovery Codex
const potPreview = SF.evaluateAlchemyPot(['rice', 'rice', 'meat', 'lingzhi']);
assert.equal(potPreview.ok, true);
assert.equal(potPreview.formula.outItem, 'spirit_meal');
const potBrew = SF.brewAlchemyPot(g, ['rice', 'rice', 'meat', 'lingzhi']);
assert.equal(potBrew.ok, true);
assert.equal(potBrew.newlyDiscovered, true);
assert.equal(SF.evaluateAlchemyPot(['wood', 'stone', 'rice', 'meat']).formula.outItem, 'fertilizer');
console.log('[PASS] 5. 4-Slot Tag Alchemy Pot & Discovery Codex');

// 6. Freshness Blending, Auto-Compost & Low-Sanity Risk-Reward Inversion
g.sandboxFusion.freshness.meat = 22;
g.addItem('meat', 12);
assert.equal(g.sandboxFusion.freshness.meat > 50, true, 'Fresh harvest should blend freshness upward');
g.sandboxFusion.freshness.meat = 22;
const fertBefore = g.inv.fertilizer || 0;
g.day = 2;
SF.onNewDayFusion(g);
assert.equal((g.inv.fertilizer || 0) > fertBefore, true);
g.player.sanity = 30;
assert.equal(SF.getFusionStatModifiers(g).lowSanityEdge, true);
const ssBefore = g.inv.spirit_stone;
const killRes = SF.onEnemyKilledInFusion(g, { typeId: 'shadow_fiend', name: '虚空影魔', x: 0, y: 0 });
assert.equal(killRes.stoneBonus, 2);
assert.equal(g.inv.spirit_stone >= ssBefore + 2, true);
assert.equal(g.player.sanity, 48);
console.log('[PASS] 6. Freshness Blending/Compost & Low-Sanity Risk-Reward Inversion');

// 7. Relic Tinkering, Spirit Waystones, Quick Stack & Reverse Lookup
assert.equal(SF.fuseRelic(g, 'myriad_armillary').ok, true);
const fMods = SF.getFusionStatModifiers(g);
assert.equal(fMods.autoZap, true);
assert.equal(fMods.defBonus, 24);
assert.equal(fMods.speedMult >= 1.44, true);
const ws = SF.getSpiritWaystones(g);
assert.equal(ws.length >= 2, true);
assert.equal(SF.teleportToWaystone(g, ws[1].id).ok, true);
assert.equal(SF.quickStackNearbyLoot(g).collectedQty, 6);
const usage = SF.lookupItemUsages('lingzhi');
assert.equal(usage.recipes.length > 0 && usage.bundles.length > 0 && Boolean(usage.potTags), true);
console.log('[PASS] 7. Relic Fusion, Waystones, Quick Stack & Reverse Lookup');

// 8. Schema v5 Round-Trip & Legacy Compatibility
const serialized = SF.serializeSandboxFusion(g);
assert.equal(SF.validateSandboxFusionPayload(serialized).ok, true);
assert.equal(SF.validateSandboxFusionPayload(null).isLegacy, true);
assert.equal(SF.validateSandboxFusionPayload({ version: 999 }).ok, false);
const g2 = makeMockGame();
SF.hydrateSandboxFusion(g2, serialized);
assert.deepEqual(SF.serializeSandboxFusion(g2), serialized);
console.log('[PASS] 8. Schema v5 Serialization, Validation & Round-Trip');

// v3.6.1: deterministic small map, with no procedural generation in a preview.
function grid(size = 21) {
  const tiles = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => ({ x, y, ground: 'grass' })));
  return { width: size, height: size, tiles };
}
const center = i => i * 32 + 16;

{
  const world = grid();
  const t = world.tiles, p = { x: center(10), y: center(10) };
  const aim = (tool, x = 10, y = 10, pointer) => SF.resolveHarvestTarget(world, p, tool, x, y, pointer);
  t[9][9].resource = { type: 'bamboo', hp: 5 };
  t[10][11].resource = { type: 'pine', hp: 5 };
  t[11][10].resource = { type: 'iron_ore', hp: 20, reserves: 2 };
  assert.equal(aim('tool_axe'), t[10][11]);
  assert.equal(aim('tool_axe', 10, 10, { worldX: 321, worldY: 321 }), t[9][9]);
  assert.equal(aim('tool_pick'), t[11][10]);
  assert.equal(aim('tool_axe', 9, 9), t[9][9]);
  assert.equal(aim('tool_pick', 10, 9), null, 'no two-tile snap');
  t[11][10].resource.reserves = 0;
  assert.equal(aim('tool_pick'), null, 'depleted vein');
  t[10][10].building = { blueprint: true };
  assert.equal(aim('tool_axe'), null);
  delete t[10][10].building;
  t[10][14].resource = { type: 'pine', hp: 5 };
  assert.equal(aim('tool_axe', 13), null, 'no reach extension');
  const unloaded = { isInfinite: true, chunks: new Map() };
  assert.equal(SF.resolveHarvestTarget(unloaded, p, 'tool_pick', 10, 10), null);
  assert.equal(unloaded.chunks.size, 0);
  const old = Object.freeze({});
  assert.equal(SF.getToolTier(old, 'tool_pick'), 1);
  assert.equal(SF.getToolRune(old, 'tool_pick'), null);
  assert.equal(SF.isBundleComplete(old, 'pastoral'), false);
}
console.log('[PASS] 9. Reach, nearest edge, target type, blocked tiles and read-only previews');

{
  const surface = grid();
  const game = { activeLayer: 'cavern', worlds: { surface, cavern: { spawnX: 4, spawnY: 7 } },
    player: { x: center(3), y: center(8) }, surfacePos: { x: center(10), y: center(10) } };
  assert.deepEqual(World.cavernFoldTarget(game).landing, { tx: 6, ty: 14 });
  surface.tiles[14][6].building = { id: 'wall' };
  const near = World.cavernFoldTarget(game);
  assert.notDeepEqual(near.landing, { tx: 6, ty: 14 });
  assert.deepEqual(World.cavernFoldTarget(game, true), near);
  for (const row of surface.tiles) for (const t of row) t.ground = 'water';
  assert.equal(World.cavernFoldTarget(game).landing, null);
  game.worlds.surface = { isInfinite: true, chunks: new Map() };
  assert.equal(World.cavernFoldTarget(game).unknown, true);
  assert.equal(game.worlds.surface.chunks.size, 0);
  delete game.surfacePos;
  assert.equal(World.cavernFoldTarget(game), null);
}
console.log('[PASS] 10. Anchored 1:4 fold, obstruction, no exit and missing old anchor');

{
  const m = makeMockGame();
  const pot = ['rice', 'rice', 'lingzhi', 'lingzhi'];
  assert.equal(SF.evaluateAlchemyPot(pot).formula.outItem, 'spirit_wine');
  m.inv.spirit_wine = Number.MAX_SAFE_INTEGER;
  const snapshot = () => JSON.stringify([m.inv, m.farmEconomy, m.sandboxFusion.stats, m.stats]);
  const before = snapshot();
  assert.equal(SF.brewAlchemyPot(m, pot).ok, false);
  assert.equal(snapshot(), before, 'failed output must restore batches, inventory and stats');
  assert.equal(FarmEco.exchangeStock(m, { credits: 1, iron: 3 }, { fertilizer: 1, spirit_wine: 2 }).ok, false);
  assert.equal(snapshot(), before, 'roll back the first output and the currency too');
  assert.equal(SF.craftRecipe(m, 'cook_meal', 0).ok, false);
  assert.equal(SF.craftRecipe(m, 'cook_meal', 100).ok, false);
  assert.equal(snapshot(), before);
  m.isHost = false;
  assert.equal(SF.craftRecipe(m, 'cook_meal').ok, false);
  assert.equal(snapshot(), before);

  const k = makeMockGame();
  assert.ok(FarmEco.consumeLedgerStock(k, 'rice', k.inv.rice).ok);
  assert.ok(FarmEco.recordProduction(k, { itemId: 'rice', source: 'market', quantity: 6 }).ok);
  k.sandboxFusion.freshness.spirit_meal = 20;
  assert.ok(SF.craftRecipe(k, 'cook_meal', 2).ok);
  assert.equal(k.inv.spirit_meal, 12);
  assert.ok(k.sandboxFusion.freshness.spirit_meal > 20 && k.sandboxFusion.freshness.spirit_meal < 100);
  assert.ok(SF.brewAlchemyPot(k, pot).ok);
  assert.equal(k.inv.rice, 0);
  assert.equal(k.inv.lingzhi, 13);
  assert.equal(k.inv.spirit_wine, 6);
  for (const id of ['spirit_meal', 'spirit_wine']) {
    const batches = k.farmEconomy.ledger.filter(b => b.itemId === id);
    assert.equal(batches.at(-1).source, 'market');
    assert.equal(batches.reduce((n, b) => n + b.quantity, 0), k.inv[id]);
  }
  assert.ok(FarmEco.validateEconomyState(k.farmEconomy).ok);
}
console.log('[PASS] 11. Atomic rollback, guest guard, provenance and freshness blending');

{
  const ingredients = Object.keys(SF.ALCHEMY_INGREDIENT_TAGS);
  const reachable = new Set();
  let total = 0;
  function choose(first, pot) {
    if (pot.length === 4) {
      const { ok, formula } = SF.evaluateAlchemyPot(pot);
      assert.ok(ok);
      reachable.add(formula.id);
      total++;
      return;
    }
    for (let i = first; i < ingredients.length; i++) choose(i, [...pot, ingredients[i]]);
  }
  choose(0, []);
  assert.equal(total, 7315);
  assert.deepEqual(reachable, new Set(SF.ALCHEMY_POT_FORMULAS.map(f => f.id)));
  const m = makeMockGame();
  for (const b of SF.OFFERING_BUNDLES) {
    for (const slot of b.slots) {
      const count = m.inv[slot.itemId];
      assert.ok(SF.submitOfferingSlot(m, b.id, slot.itemId).ok);
      assert.equal(SF.submitOfferingSlot(m, b.id, slot.itemId).ok, false);
      assert.equal(m.inv[slot.itemId], count - slot.qty);
    }
    assert.ok(SF.isBundleComplete(m, b.id));
  }
  assert.equal(SF.getCompletedBundleIds(m).length, 6);
}
console.log('[PASS] 12. All 7315 ingredient multisets, every formula and 24 one-time offerings');

{
  const p = { moisture: 0.78, crop: { id: 'rice' } };
  const ctx = { rates: { rice: 1, lingzhi: 1 } };
  Farming.stepPlot(p, ctx, 12);
  assert.equal(p.moisture, 0.6);
  assert.equal(p.crop.growth, 12);
  Farming.stepPlot(p, ctx, 1);
  assert.equal(p.crop.growth, 12);
  p.moisture = 0.78;
  Farming.stepPlot(p, ctx, 12);
  assert.equal(p.crop.stage, 'ripe');
  const fungus = { moisture: 0.78, crop: { id: 'lingzhi' } };
  Farming.stepPlot(fungus, ctx, 1);
  assert.equal(fungus.moisture, 0.7);
  const m = makeMockGame();
  Object.assign(m.inv, { iron: 6, stone: 4, credits: 99 });
  assert.equal(SF.upgradeToolTier(m, 'tool_axe').ok, false);
  assert.equal(m.inv.iron, 6);
  m.inv.credits++;
  assert.ok(SF.upgradeToolTier(m, 'tool_axe').ok);
  assert.deepEqual([m.inv.iron, m.inv.stone, m.inv.credits], [0, 0, 0]);
  assert.equal(SF.upgradeToolTier(m, 'tool_axe').ok, false);
}
console.log('[PASS] 13. Two rice watering windows, original herb drainage and exact T2 cost');

{
  const LM = await import(repoJs('landmarks.js'));
  const Strategy = await import(repoJs('strategy.js'));
  const m = makeMockGame(), scrolls = [];
  const prime = game => {
    game.era = 3;
    game.power = { gen: 60 };
    game.player.realm = 3;
    game.stats.cropsPlanted = 1;
    game.cosmos = { maxScale: 6, layers: { 6: [{ faction: 'player', isHome: false }] } };
    game.ui = { showMilestone: (title, read) => scrolls.push({ title, read }) };
    game.tutorialDone = true;
  };
  prime(m);
  const tick = game => LM.evaluateUltimateQuest(game, { force: true }).newlyCompleted;
  assert.deepEqual(tick(m), ['ember']);
  m.inv.credits += 200;
  for (const stage of LM.ULTIMATE_STAGES.slice(1)) assert.deepEqual(tick(m), [stage.id]);
  assert.ok(m.ultimateVictory && m.eternalFreeEra);
  assert.equal(scrolls.length, 6);
  const balance = m.inv.credits;
  assert.deepEqual(tick(m), []);
  assert.equal(m.inv.credits, balance);
  assert.equal(m.inv.pill_nine_turn, 3);
  assert.ok(!m.npcDialogueOpen && !m.activeEvent && !m.paused);
  m.isBloodMoon = true;
  assert.equal(Strategy.notifyMilestoneOrNarration(m, { title: '宗门新进' }).mode, 'scroll');
  assert.ok(!m.activeEvent);
  m.ui.showStoryEvent = ev => assert.equal(ev.title, '宗门新进');
  scrolls.pop().read();
  assert.equal(m.activeEvent.title, '宗门新进');

  const legacy = makeMockGame();
  prime(legacy);
  legacy.day = 10;
  tick(legacy);
  assert.ok(legacy.ultimateVictory && legacy.eternalFreeEra);
  assert.equal(legacy.inv.credits, 2000);
  assert.equal(scrolls.length, 6);
}
console.log('[PASS] 14. Six scrolls, combat, manual reading, one-time rewards and silent legacy catch-up');

{
  const m = makeMockGame(), w = m.worlds.surface;
  const store = World.getTile(w, w.spawnX - 15, w.spawnY, true);
  store.building = { id: 'grand_warehouse', hp: 200, blueprint: true };
  World.syncBuildingIndexForTile(w, store);
  assert.equal(SF.hasColdPreservationFacility(m), false);
  store.building.blueprint = false;
  World.syncBuildingIndexForTile(w, store);
  assert.ok(SF.hasColdPreservationFacility(m));
  assert.ok(SF.getSpiritWaystones(m).some(x => x.buildingId === 'grand_warehouse'));
  const soil = m.inv.fertilizer || 0, rice = m.inv.rice;
  assert.ok(SF.compostPerishableItem(m, 'rice', 2).ok);
  assert.equal(m.inv.rice, rice - 2);
  assert.equal(m.inv.fertilizer, soil + 4);
  const original = m.inv.rice;
  for (let day = 2; day <= 10; day++) {
    m.day = day;
    SF.onNewDayFusion(m);
    const stock = { ...m.inv };
    SF.onNewDayFusion(m);
    assert.deepEqual(m.inv, stock, 'no double settlement in one day');
    assert.ok(Object.values(m.inv).every(n => Number.isFinite(n) && n >= 0));
  }
  assert.equal(m.inv.rice, original, 'preserved spring rice should last through day 10');
  assert.ok(FarmEco.validateEconomyState(m.farmEconomy).ok);
}
console.log('[PASS] 15. Built grand warehouse, waystone, compost and daily preservation through Day 10');

// Fail a release when a core module reaches only one of the distribution targets.
{
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const modules = readdirSync(new URL('../js/', import.meta.url)).filter(f => f.endsWith('.js')).sort();
  const pkg = JSON.parse(read('desktop/package.json'));
  const desktop = read('desktop/main.js');
  const target = pkg.build.extraResources.find(r => r.to === 'game/js');
  assert.deepEqual(target.filter.filter(f => /^\w+\.js$/.test(f)).sort(), modules);
  const paths = [...pkg.scripts['verify:assets'].matchAll(/\.\.\/js\/(\w+\.js)'/g)].map(m => m[1]);
  assert.deepEqual(paths.sort(), modules);
  assert.equal(Number(desktop.match(/CORE_JS_MODULE_COUNT\s*=\s*(\d+)/)[1]), modules.length);
  assert.match(desktop, /MAX_SCHEMA_VERSION\s*=\s*5\b/);
  for (const [path, variable] of [['server.py', 'CORE_JS_MODULES'],
    ['deploy_cloudflare.ps1', '$CoreJs'], ['pack_server_release.ps1', '$ExpectedCoreJsModules']]) {
    const list = read(path).split(variable + ' = ')[1].split(')')[0];
    assert.deepEqual([...list.matchAll(/"(\w+\.js)"/g)].map(m => m[1]).sort(), modules, path);
  }
  const assets = [...read('index.html').matchAll(/(?:href|src)="(?:css|js)\/[^"?]+\?v=(\d+)"/g)];
  assert.ok(assets.length >= 5);
  assert.ok(assets.every(m => m[1] === pkg.version.replaceAll('.', '')));
  assert.match(read('js/game.js'), /schemaVersion:\s*5\b/);
  console.log('[PASS] 16. Core manifest parity (' + modules.length + ' JS), schema and asset version');
}

{
  const { getRescueTerms } = await import(repoJs('entities.js'));
  const m = makeMockGame(), w = m.worlds.surface;
  m.inv.credits = 300;
  m.enemies = { surface: [{ x: center(w.spawnX + 9), y: center(w.spawnY), hp: 50 }] };
  assert.deepEqual(getRescueTerms(m), { seconds: 2, cost: 35 });
  m.enemies.surface[0].x -= 32;
  assert.deepEqual(getRescueTerms(m), { seconds: 8, cost: 15 });
  m.enemies.surface[0].hp = 0;
  assert.deepEqual(getRescueTerms(m), { seconds: 2, cost: 35 });
  m.isBloodMoon = true;
  for (const [credits, cost] of [[0, 0], [19, 0], [20, 1], [101, 5], [700, 35], [999, 35]]) {
    m.inv.credits = credits;
    assert.deepEqual(getRescueTerms(m), { seconds: 8, cost });
    assert.equal(m.inv.credits, credits);
  }
}
console.log('[PASS] 17. Safe return, siege protection, hostile range and capped recovery cost');

{
  const { prefersWeaponStrike } = await import(repoJs('entities.js'));
  const player = { x: 0, y: 0, atkCd: 0 };
  const enemy = { x: 120, y: 0, hp: 20, aggro: false };
  const scene = { player, getCurrentEnemies: () => [enemy] };
  assert.equal(prefersWeaponStrike(scene, 10, 0), true);
  enemy.x = 300;
  assert.equal(prefersWeaponStrike(scene, 290, 0), true);
  enemy.hp = 0;
  assert.equal(prefersWeaponStrike(scene, 290, 0), false);
  player.atkCd = 0.1;
  assert.equal(prefersWeaponStrike(scene, 10, 0), true);
}
console.log('[PASS] 18. Sword input over workstations, nearby enemies, distant targets and cooldown');
