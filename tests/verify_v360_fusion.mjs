import assert from 'node:assert/strict';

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
