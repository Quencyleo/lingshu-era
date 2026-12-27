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
const waystonePosition = { x: g.player.x, y: g.player.y };
assert.equal(SF.quickStackNearbyLoot(g).collectedQty, 0, 'Remote loot must stay at the previous location');
g.player.x = sw.spawnX * 32 + 16;
g.player.y = sw.spawnY * 32 + 16;
assert.equal(SF.quickStackNearbyLoot(g).collectedQty, 6);
Object.assign(g.player, waystonePosition);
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


// v3.6.2：保留三波全歼判定，同时回收跨日旧档（只认本场标记）。
const Strategy = await import(repoJs('strategy.js'));
const Raids = await import(repoJs('raidDirector.js'));
const E = await import(repoJs('entities.js'));
const Factory = await import(repoJs('factory.js'));
{
  const m = makeMockGame();
  Object.assign(m, { day: 5, timeOfDay: 5.99, isBloodMoon: true, enemies: { surface: [] } });
  const outsider = { hp: 100, waveTag: 'other' };
  const bm = m.bloodMoonWave = { active: true, day: 4, wave: 1, totalWaves: 3, phase: 'fighting',
    waveTag: 'night_4', kills: 3, remaining: 2, rewardsClaimed: false };
  const before = { ...m.inv };
  m.enemies.surface.push({ hp: 1, _bloodWaveTag: bm.waveTag }, outsider,
    { hp: 5, isSplitChild: true, _bloodMoonWaveTag: bm.waveTag });
  Strategy.updateBloodMoonWave(m, 0.2);
  assert(bm.active);
  m.timeOfDay = 6;
  Strategy.updateBloodMoonWave(m, 0.2);
  assert.deepEqual(m.enemies.surface, [outsider]);
  assert.deepEqual(m.inv, before);
  assert(!bm.active && !bm.rewardsClaimed && !m.isBloodMoon && bm.kills === 3);
  assert.equal(Raids.triggerRaid(m).reason, 'regrouping');
  m.timeOfDay = 12;
  assert(!Raids.isRegrouping(m));
  Object.assign(bm, { active: true, phase: 'prep', prepTimer: 0, waveTag: '' });
  m.day = 10;
  Strategy.updateBloodMoonWave(m, 0.2);
  assert(!bm.active && Raids.isRegrouping(m));
  assert.deepEqual(m.enemies.surface, [outsider]);
  m.timeOfDay = 18;
  assert(!Raids.isRegrouping(m));
  Object.assign(bm, { active: true, day: 9, phase: 'fighting', wave: 3, waveTag: 'last',
    remaining: 1, _oathRescueTriggered: true });
  m.timeOfDay = 6;
  Strategy.updateBloodMoonWave(m, 0.2);
  assert(bm.rewardsClaimed && m.stats.bloodMoonClears === 1);
  const credits = m.inv.credits;
  assert(credits > before.credits);
  Strategy.updateBloodMoonWave(m, 0.2);
  assert.equal(m.inv.credits, credits);
}
console.log('[PASS] 19. Dawn, stale saves, split children, regroup window and one-time victory');
{
  const m = makeMockGame();
  const c = World.getSafeZoneCenter(m.worlds.surface);
  const boss = E.createEnemy('boss_deerclops', c.x + 15 * 32, c.y);
  m.enemies = { surface: [boss] };
  assert.equal(Strategy.trySpawnWinterBoss(m).reason, 'already_alive');
  assert(E.isTerritorialBoss(boss));
  assert(!E.isTerritorialBoss({ ...boss, passSiegeId: 'east' }));
  assert(E.isDailyWildEnemy(E.createEnemy('zombie', 1, 1), { isBloodMoon: true }));
  assert(!E.isDailyWildEnemy({ _bloodWaveTag: 'n' }));
  const can = dx => E.canPursueOutsideGate(boss, { x: c.x + dx * 32, y: c.y }, c);
  assert(!can(8) && can(9) && !can(26));
  boss.aggro = true;
  assert(can(26) && !can(28) && !can(8));
  const raid = Raids.updateRaidDirector(m, 0.01);
  const scout = { waveTag: 'scout', hp: 42 };
  m.enemies.surface.push(scout);
  raid.activeOffworld = { actId: 'act1_alien_probe', status: 'active', elapsed: 35.9,
    tag: 'scout', spawnedCount: 1, remaining: 1 };
  const old = { ...m.inv };
  Raids.updateRaidDirector(m, 0.2);
  assert(!raid.activeOffworld && !raid.completedActs.length && !m.enemies.surface.includes(scout));
  assert.deepEqual(m.enemies.surface, [boss]);
  assert.deepEqual(m.inv, old);
}
console.log('[PASS] 20. Guardian leash, winter uniqueness, intact wild boundary and scout withdrawal');

function lineTest() {
  const m = makeMockGame(), w = m.worlds.surface = grid();
  for (const row of w.tiles) for (const t of row) t.resource = null;
  const [s, out, dest] = w.tiles[10].slice(9, 12);
  s.building = { id: 'drill', hp: 127, maxHp: 220, dir: 1 };
  out.building = { id: 'belt', hp: 80, dir: 1 };
  out.beltItem = { item: 'iron_ore', progress: 0.4, count: 1 };
  dest.building = { id: 'collector', hp: 220 };
  const target = w.tiles[7][10];
  target.resource = { type: 'copper_ore', reserves: 3 };
  return { m, w, s, out, dest, target, survey: () => Factory.surveyDryDrill(m, s.x, s.y) };
}
{
  const { m, w, s, out, target, survey } = lineTest();
  const before = structuredClone(w.tiles), inv = { ...m.inv }, original = s.building;
  const plan = survey();
  assert(plan.ok && plan.belts.length === 2 && plan.tile === target, plan.reason);
  assert.deepEqual(w.tiles, before);
  assert.deepEqual(m.inv, inv);
  m.inv.wood = 1;
  assert(!Factory.moveDryDrill(m, plan).ok);
  assert.equal(m.inv.iron, inv.iron);
  m.inv.wood = inv.wood;
  w.tiles[9][10].tilled = true;
  assert(!Factory.moveDryDrill(m, plan).ok);
  w.tiles[9][10].tilled = false;
  assert.deepEqual(m.inv, inv);
  assert.equal(s.building, original);
  m.isHost = false;
  assert(!Factory.moveDryDrill(m, plan).ok);
  m.isHost = true;
  assert(Factory.moveDryDrill(m, plan).ok);
  assert(!Factory.moveDryDrill(m, plan).ok);
  assert(!s.building && target.building === original && original.hp === 127);
  assert.equal(m.inv.iron, inv.iron - 2);
  assert.equal(m.inv.wood, inv.wood - 2);
  assert.deepEqual(out.beltItem, before[10][10].beltItem);
  assert.equal(target.resource.reserves, 3);
  assert.deepEqual(w.tiles.slice(7, 10).map(row => row[10].building.dir), [2,2,2]);
}
console.log('[PASS] 21. Dry drill preview, stale plan, precise belt cost, in-transit cargo and replay');
{
  const { m, s, out, dest, target, survey } = lineTest();
  m.unlockedTechs = [];
  assert(!survey().ok);
  m.unlockedTechs.push('steam_runes');
  s.building.readyOutput = { item: 'coal', count: 1 };
  assert(!survey().ok);
  delete s.building.readyOutput;
  out.building.dir = 3;
  assert(!survey().ok);
  out.building.dir = 1;
  dest.building.id = 'furnace';
  assert(survey().ok);
  target.resource.type = 'coal';
  assert(!survey().ok);
  target.resource.type = 'iron_ore';
  dest.building.production = { feedMode: 'warehouse' };
  assert(!survey().ok);
  dest.building.id = 'collector';
  target.resource.reserves = 0;
  assert(!survey().ok);
  s.resource = { type: 'iron_ore', reserves: 1 };
  assert(!survey().ok);
}
console.log('[PASS] 22. Reject blocked output, reversed belts, incompatible furnace and exhausted sites');
{
  const m = makeMockGame();
  m.inv.seed_rice = 0;
  m.inv.rice = 8;
  const w = m.worlds.surface, t = World.getTile(w, w.spawnX + 3, w.spawnY + 3, true);
  Object.assign(t, { tilled: true, resource: null, rock: null, crop: null, building: null, ruin: null, ground: 'grass' });
  assert(!Farming.sowByDisciple(m, t, 'rice'));
  assert(SF.setStewardship(m, true));
  m.seasonIdx = 3;
  assert(!Farming.sowByDisciple(m, t, 'rice'));
  m.seasonIdx = 0;
  assert(Farming.sowByDisciple(m, t, 'rice'));
  assert(!Farming.sowByDisciple(m, t, 'rice'));
  assert.equal(m.inv.rice, 6);
  t.crop = null;
  assert(!Farming.sowByDisciple(m, t, 'rice'));
  FarmEco.recordProduction(m, { itemId: 'seed_rice', quantity: 1, source: 'market' });
  assert(Farming.sowByDisciple(m, t, 'rice'));
  assert.equal(m.inv.rice, 6);
  assert.equal(m.inv.seed_rice, 0);
  assert(!m.farmEconomy.ledger.some(b => b.itemId === 'seed_rice'));
  const saved = SF.serializeSandboxFusion(m);
  SF.hydrateSandboxFusion(m, saved);
  assert(!SF.isStewarding(m));
  m.isHost = false;
  assert(!SF.setStewardship(m, true));
}
console.log('[PASS] 23. Opt-in seed saving, six-rice floor, season, one charge, host and reload');
{
  const m = makeMockGame(), [a,b] = m.disciples;
  Object.assign(m.inv, { rice: 8, spirit_meal: 0, meat: 1 });
  SF.setStewardship(m, true);
  const bill = SF.addWorkBill(m, 'cook_meal', { mode: 'until', target: 2 }).bill;
  SF.updateWorkBill(m, bill.id, { enabled: false });
  SF.updateSandboxFusion(m, 5);
  assert.equal(m.inv.rice, 8);
  SF.removeWorkBill(m, bill.id);
  a.drafted = true; b.away = true;
  SF.updateSandboxFusion(m, 5);
  assert.equal(m.inv.rice, 8);
  a.drafted = false; b.away = false;
  SF.updateSandboxFusion(m, 5);
  assert.equal(m.inv.rice, 6);
  assert.equal(m.inv.meat, 0);
  assert.equal(m.inv.spirit_meal, 2);
  SF.updateSandboxFusion(m, 5);
  assert.equal(m.inv.rice, 6);
  assert.equal(m.inv.fish, 10);
  m.inv.rice = 7;
  SF.updateSandboxFusion(m, 5);
  assert.equal(m.inv.rice, 6);
  assert.equal(m.inv.fish, 8);
  assert.equal(m.inv.spirit_meal, 5);
  a.needs = { hunger: 20 };
  CZ.stepColonyNeedsAndMood(m, 0.2);
  assert.equal(m.inv.spirit_meal, 4);
  assert.equal(m.farmEconomy.ledger.filter(l => l.itemId === 'spirit_meal').reduce((n,l) => n + l.quantity, 0), 4);
  assert.equal(SF.getNightWatch(m), null);
  m.timeOfDay = 18;
  const watch = SF.getNightWatch(m);
  assert(watch);
  m.day++; m.timeOfDay = 0;
  assert.notEqual(SF.getNightWatch(m), watch);
  a.workPriorities.guard = 0; b._haulCarrying = { itemId: 'rice' };
  assert.equal(SF.getNightWatch(m), null);
}
console.log('[PASS] 24. Meals, timed shift handoff, manual locks, hauling, consumption and reserve');

{
  const m = makeMockGame(), [a, b] = m.disciples;
  Object.assign(a, { role: 'worker', hp: 25 });
  assert(!SF.shouldRegroupWorker(m, a));
  SF.setStewardship(m, true);
  assert(SF.shouldRegroupWorker(m, a));
  a.drafted = true;
  assert(!SF.shouldRegroupWorker(m, a));
  a.drafted = false;
  a.hp = 65;
  assert(!SF.shouldRegroupWorker(m, a));
  const w = m.worlds.surface;
  const x = w.spawnX + 4, y = w.spawnY + 4;
  const t = World.getTile(w, x, y, true);
  Object.assign(t, { tilled: true, resource: null, crop: null, rock: null, building: null, ground: 'grass', ruin: null });
  const zone = CZ.addZoneRect(m, 'growing', x, y, x, y, { cropId: 'lingzhi' });
  assert(zone.ok);
  m.inv.seed_rice = 2;
  m.inv.seed_lingzhi = 0;
  assert(!CZ.getNextZoneTaskForDisciple(m, a));
  m.inv.seed_lingzhi = 1;
  const task = CZ.getNextZoneTaskForDisciple(m, a);
  assert.equal(task?.cropId, 'lingzhi');
  assert.equal(task?.reserveKey, SF.makeTaskTargetKey('farm', x, y));
  assert(!CZ.getNextZoneTaskForDisciple(m, b));
  assert(Farming.sowByDisciple(m, t, 'lingzhi', true));
  assert.equal(t.crop.id, 'lingzhi');
  assert.equal(m.inv.seed_rice, 2);
  assert.equal(m.inv.seed_lingzhi, 0);
}
console.log('[PASS] 25. Injured worker stand-down, specific seed, zone and plot share one lock');

{
  // 实机复现：大殿占据 3×3，门人原先在正北墙边沿反复直走。
  const m = makeMockGame(), w = m.worlds.surface, d = m.disciples[0];
  const sx = w.spawnX, sy = w.spawnY;
  for (let x = -4; x <= 4; x++) for (let y = -5; y <= 5; y++) {
    const t = World.getTile(w, sx + x, sy + y, true);
    Object.assign(t, { resource: null, rock: null, building: null, buildingPartOf: null, ruin: null,
      ground: Math.abs(x) <= 1 && Math.abs(y) <= 1 ? 'ruin_wall' : 'grass' });
  }
  const gx = (sx + 0.5) * 32, gy = (sy + 3.5) * 32;
  d.x = gx; d.y = (sy - 1.1) * 32;
  let detour = false;
  for (let i = 0; i < 100 && Math.hypot(d.x - gx, d.y - gy) > 28; i++) {
    m.elapsed += 0.05;
    E.stepToDuty(m, w, d, gx, gy, 5);
    if (Math.abs(d.x - gx) > 48) detour = true;
    assert(!World.isTileBlocked(w, Math.floor(d.x / 32), Math.floor(d.y / 32), false, false, false));
  }
  assert(detour && Math.hypot(d.x - gx, d.y - gy) <= 28);
}
console.log('[PASS] 26. Duty path rounds a 3x3 obstruction without passing through it');

{
  const Pass = await import(repoJs('passSiege.js'));
  const m = makeMockGame();
  m.day = 5;
  const gate = Pass.resetPassSiegeState(m);
  const r = Raids.ensureRaidDirectorState(m);
  const siege = gate.activeSiege = { passId: 'west', day: 5, phase: 'assault', remaining: 1, tag: 'pass-west', kills: 0 };
  gate.passes.west.victories = 1; // 往年的捷报不应让本次失守被导演记功。
  r.activeRaid = { status: 'active', delegatedPassSiegeTag: siege.tag, passId: 'west', day: 5, tactic: 'pass_assault' };
  const before = { ...m.inv };
  const soldier = { hp: 97, waveTag: siege.tag, x: m.player.x + 141, y: m.player.y };
  const other = { hp: 9, waveTag: 'else', x: m.player.x, y: m.player.y };
  m.enemies = { surface: [soldier, other] };
  assert(!Pass.concedeBreachedPassOnRescue(m));
  soldier.x = m.player.x;
  siege.isSouthPassSlice = true;
  assert(!Pass.concedeBreachedPassOnRescue(m));
  siege.isSouthPassSlice = false;
  siege.day = 11;
  assert(!Pass.concedeBreachedPassOnRescue(m));
  siege.day = m.day;
  assert(Pass.concedeBreachedPassOnRescue(m));
  assert(!Pass.concedeBreachedPassOnRescue(m));
  assert.equal(gate.passes.west.breaches, 1);
  assert.equal(gate.passes.west.rebuildingUntilDay, 6);
  assert.equal(siege.outcome, 'breach');
  assert.equal(soldier.hp, 97);
  assert.deepEqual(m.enemies.surface, [other]);
  assert.deepEqual(m.inv, before);
  Raids.updateRaidDirector(m, 0.15);
  assert(!r.activeRaid && !r.totalRaidsDefeated);
}
console.log('[PASS] 27. Early breach needs penetration and rescue, no unrelated removal or historic victory');

{
  const m = makeMockGame(), r = Raids.ensureRaidDirectorState(m);
  m.day = 5;
  assert(!Raids.isRegrouping(m));
  r.lastRaidDay = 5;
  m.day = 6;
  assert(Raids.isRegrouping(m));
  m.day = 7;
  assert(!Raids.isRegrouping(m));
  m.day = 8;
  assert(Raids.isRegrouping(m));
  m.day = 9;
  assert(!Raids.isRegrouping(m));
  r.lastOffworldResolveDay = 9;
  m.day = 10;
  assert(Raids.isRegrouping(m));
  m.day = 11;
  m.passSiege = { lastAutoSiegeDay: 10 };
  assert(!Raids.isRegrouping(m));
  assert(Raids.bloodMoonDue(6, 1.3) && !Raids.bloodMoonDue(6, 1));
}
console.log('[PASS] 28. Automatic threats respect moon nights and recovery days across schedulers');

{
  const m = makeMockGame(), e = { isBoss: true, typeId: 'boss_deerclops', hp: 20, aggro: false };
  assert(!E.showsBossBar(m, e));
  assert(E.showsBossBar(m, { ...e, aggro: true }));
  assert(E.showsBossBar(m, { ...e, isRiftBoss: true }));
  assert(!E.showsBossBar(m, { ...e, aggro: true, hp: 0 }));
  m.activeLayer = 'cavern';
  assert(E.showsBossBar(m, e));
}
console.log('[PASS] 29. Boss bars and HUD reservations agree across retreat, rifts and layers');

{
  const { prefersStoveCenter } = await import(repoJs('colonyHud.js'));
  const m = makeMockGame(), t = { x: 45, y: 44, building: { id: 'alchemy_stove' } };
  const x = 45.5 * 32, y = 44.5 * 32;
  Object.assign(m.player, { x: x - 32, y });
  m.controlMode = 'rpg';
  assert(prefersStoveCenter(m, t, x, y));
  assert(!prefersStoveCenter(m, t, x + 12, y));
  m.controlMode = 'colony';
  assert(!prefersStoveCenter(m, t, x, y));
  m.controlMode = 'rpg';
  t.building.blueprint = true;
  assert(!prefersStoveCenter(m, t, x, y));
  t.building.blueprint = false;
  m.player.x = x - 129;
  assert(!prefersStoveCenter(m, t, x, y));
}
console.log('[PASS] 30. Stove center vs overlapping worker, edge selection, blueprints and range');

{
  const m = makeMockGame(), rd = Raids.ensureRaidDirectorState(m);
  m.day = 9;
  const probe = rd.activeOffworld = { tag: 'q9', actId: 'act1_alien_probe', status: 'active', day: 9 };
  const scout = { waveTag: 'q9', hp: 80, x: m.player.x + 257, y: m.player.y };
  const unrelated = { waveTag: 'q8', hp: 15, x: m.player.x, y: m.player.y };
  m.enemies = { surface: [scout, unrelated] };
  const stock = { ...m.inv };
  assert(!Raids.withdrawInvadingProbeOnRescue(m));
  scout.x = m.player.x;
  probe.actId = 'act2_orbital_scout';
  assert(!Raids.withdrawInvadingProbeOnRescue(m));
  probe.actId = 'act1_alien_probe';
  assert(Raids.withdrawInvadingProbeOnRescue(m));
  assert(!Raids.withdrawInvadingProbeOnRescue(m));
  assert.deepEqual(m.enemies.surface, [unrelated]);
  assert.deepEqual(m.inv, stock);
  assert(!rd.activeOffworld && rd.lastOffworldResolveDay === 9 && !rd.completedActs.length);
}
console.log('[PASS] 31. Early rescue clears the invading probe only, no skip, loot or repeat');
