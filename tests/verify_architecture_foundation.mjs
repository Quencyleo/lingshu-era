// 《灵枢纪元：万象宗门》渐进式可拓展底层架构专项单元测试
// 覆盖：
//   1. CoreRegistry 五大注册域校验、重复 ID 告警与创意工坊 Mod 显式覆盖溯源
//   2. 建筑行为全生命周期钩子 + starportIndustry.js 三大地表航天巨构无损迁移验证
//   3. 物品效果 + 可叠加状态 Buff 注入 Entities.getPlayerStats & updatePlayer 到期过期验证
//   4. colonySim.js 7 大天道叙事者事件注册表迁移 + 动态扩展第 8 个新奇遇验证
//   5. 34 把武器动作注册表桥接 + 外部 combatAnim 模块接入 + 千人千面外观/灵裔 Schema 桥接
//   6. EventBus (on / once / off / 优先级 / 重入安全 / 异常隔离) + 真实引擎生命周期事件触发验证
//   7. SaveMigrator (v1->v5 增量前向迁移、受控 save.ext 读写与未加载 Mod 保全、server.py 后端强校验兼容、纯 JSON Mod 包加载)
//   8. scripts/sync_manifest.mjs --check 全端白名单零漂移 + 新模块零 Emoji / 零外部游戏名纯净度强校验

import { PYTHON_BIN } from './python_bin.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createEventBus, ensureGameEventBus, STANDARD_GAME_EVENTS } from '../js/eventBus.js';
import * as CoreRegistry from '../js/coreRegistry.js';
import * as SaveMigrator from '../js/saveMigrator.js';
import * as Config from '../js/config.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import * as Factory from '../js/factory.js';
import * as Strategy from '../js/strategy.js';
import * as ColonySim from '../js/colonySim.js';
import '../js/arsenalCatalog.js';
import '../js/characterAppearance.js';
import '../js/starportIndustry.js';
import { syncAllTargets } from '../scripts/sync_manifest.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`[PASS] ${passed}. ${name}`);
}

function makeTestGame(seed = 6100) {
  const surface = World.createSurfaceWorld(seed);
  const events = createEventBus({ name: 'TestGameBus', silentErrors: true });
  const player = {
    name: '林玄机',
    x: surface.spawnX * Config.TILE_SIZE + 16,
    y: surface.spawnY * Config.TILE_SIZE + 16,
    hp: 120,
    maxHp: 120,
    qi: 80,
    maxQi: 80,
    cult: 0,
    realm: 1,
    daoPoints: 1,
    daoSkills: [],
    weapon: 'wood_sword',
    armor: 'cloth_robe',
    relic: null,
    facing: 0,
    atkCd: 0,
    dashCd: 0,
    invuln: 0,
    hunger: 100,
    sanity: 100,
    activeBuffs: [],
  };
  const game = {
    events,
    ITEMS: Config.ITEMS,
    sectName: '万象架构测试宗',
    year: 1,
    day: 4,
    seasonIdx: 0,
    timeOfDay: 12,
    era: 1,
    activeLayer: 'surface',
    controlMode: 'rpg',
    running: true,
    speed: 1,
    weather: { ...Config.WEATHERS[0] },
    player,
    disciples: [Entities.createDisciple(player.x + 32, player.y, 'worker', '苏清秋')],
    beasts: [],
    enemies: { surface: [], cavern: [], siege: [] },
    projectiles: [],
    effects: [],
    particles: [],
    floats: [],
    lootDrops: [],
    inv: { credits: 500, iron: 40, copper: 30, stone: 40, wood: 40, spirit_stone: 25, chip: 10, battery: 6 },
    ownedEquip: ['wood_sword', 'cloth_robe'],
    unlockedTechs: ['metallurgy', 'steam_runes', 'electric_qi'],
    activePolicies: [],
    completedQuests: [],
    settlements: JSON.parse(JSON.stringify(Config.INITIAL_SETTLEMENTS)),
    marketMults: Strategy.initMarketPrices(),
    stats: { kills: 0, buildingsPlaced: 0, bonds: {} },
    power: {
      revision: 1,
      priority: 'industry',
      gen: 120,
      use: 30,
      ratio: 1,
      surplus: 90,
      industryRatio: 1,
      defenseRatio: 1,
      otherRatio: 1,
      poweredIndustry: true,
      poweredDefense: true,
      poweredFormation: true,
    },
    worlds: { surface, cavern: null, siege: null },
    logs: [],
    toasts: [],
    modalsOpened: [],
    ui: {
      openModal: (tab) => game.modalsOpened.push(tab),
      updateHud: () => {},
      renderHotbar: () => {},
    },
    audio: { play: () => {} },
    addItem(id, qty = 1) {
      this.inv[id] = (this.inv[id] || 0) + qty;
      return true;
    },
    hasTech(id) {
      return this.unlockedTechs.includes(id);
    },
    hasPolicy(id) {
      return this.activePolicies.includes(id);
    },
    isUnlocked() {
      return true;
    },
    getCurrentWorld() {
      return this.worlds[this.activeLayer] || this.worlds.surface;
    },
    getCurrentEnemies() {
      return this.enemies[this.activeLayer] || this.enemies.surface;
    },
    spawnParticles() {},
    spawnFloat() {},
    toast(msg, tone = 'info') {
      this.toasts.push({ msg, tone });
    },
    addLog(msg, color = '') {
      this.logs.push({ msg, color });
    },
  };
  return game;
}

test('CoreRegistry validates IDs, warns on accidental duplicates, and tracks Mod overrides', () => {
  CoreRegistry.clearRegistryWarnings();
  assert.throws(() => CoreRegistry.registerBuff('__proto__', { name: '非法原型键' }));
  assert.throws(() => CoreRegistry.registerBuff('bad space id', { name: '空格非法键' }));
  assert.throws(() => CoreRegistry.registerBuildingBehavior('empty_hooks_bld', {}));

  const first = CoreRegistry.registerBuff('unit_test_dup_buff', {
    name: '初版剑意',
    defaultDuration: 10,
    modifiers: { dmgBonus: 5 },
  }, { source: 'devA' });
  assert.equal(first.ok, true);

  const dup = CoreRegistry.registerBuff('unit_test_dup_buff', {
    name: '撞车剑意',
    defaultDuration: 10,
    modifiers: { dmgBonus: 99 },
  }, { source: 'devB' });
  assert.equal(dup.ok, false);
  assert.equal(dup.duplicate, true);
  assert.equal(CoreRegistry.getBuff('unit_test_dup_buff').name, '初版剑意');
  assert.ok(CoreRegistry.getRegistryWarnings().some((w) => w.id === 'unit_test_dup_buff'));

  const modOverride = CoreRegistry.registerBuff('unit_test_dup_buff', {
    name: '工坊强化剑意',
    defaultDuration: 18,
    modifiers: { dmgBonus: 15 },
  }, { allowOverride: true, source: 'mod:sword_overhaul' });
  assert.equal(modOverride.ok, true);
  assert.equal(modOverride.overridden, true);
  assert.equal(CoreRegistry.getBuff('unit_test_dup_buff').name, '工坊强化剑意');
  assert.equal(CoreRegistry.getBuff('unit_test_dup_buff').overrodeSource, 'devA');

  CoreRegistry.unregisterEntry('buff', 'unit_test_dup_buff');
});

test('Exemplar Migration #1: Surface Aerospace 3x3 buildings run via CoreRegistry (tick / interact / overlay / inspector)', () => {
  const g = makeTestGame(6101);
  for (const bid of ['surface_shipyard', 'orbital_elevator_base', 'planetary_dyson_relay']) {
    assert.equal(CoreRegistry.hasBuildingBehavior(bid), true, `${bid} should be registered in CoreRegistry`);
  }

  const w = g.worlds.surface;
  const tx = w.spawnX + 6;
  const ty = w.spawnY + 4;
  // 清空 3x3 测试建造位确保落基成功
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      const t = World.getTile(w, tx + dx, ty + dy, true);
      t.ground = 'grass';
      t.rock = null;
      t.resource = null;
      t.building = null;
      delete t.buildingPartOf;
    }
  }
  // 放置一座聚灵反应堆确保工业电网充沛，再放置 3x3 星舰建造干船坞
  const reactorTile = World.getTile(w, tx - 2, ty, true);
  reactorTile.ground = 'grass';
  reactorTile.rock = null;
  reactorTile.resource = null;
  reactorTile.building = { id: 'spirit_reactor', hp: 300, maxHp: 300 };
  World.syncBuildingIndexForTile(w, reactorTile);

  const placed = World.placeMultiTileBuilding(w, tx, ty, 'surface_shipyard', {
    id: 'surface_shipyard',
    hp: 960,
    maxHp: 960,
    bWidth: 3,
    bHeight: 3,
  });
  assert.ok(placed && placed.ok !== false);
  const shipTile = World.getTile(w, tx, ty, false);

  // 通过真实 Factory.updateFactory 驱动注册表建筑 onTick
  Factory.updateFactory(g, 0.5);
  assert.equal(shipTile.building.opStatus, 'running');
  assert.ok(shipTile.building._beaconPhase > 0);

  // 验证 [F] 交互提示与触发打开星港总控台
  const prompt = CoreRegistry.getRegisteredBuildingInteractPrompt(g, shipTile, tx, ty, w);
  assert.ok(prompt && prompt.label.includes('星舰建造干船坞'));
  assert.equal(CoreRegistry.triggerRegisteredBuildingInteract(g, shipTile, tx, ty, w), true);
  assert.equal(g.modalsOpened.at(-1), 'worldmap');
  assert.equal(g.ui._astrolabeOrbit, true);
  assert.deepEqual(g.ui._astrolabeSelection, { kind: 'megastructure', id: 'surface_shipyard_' + (tx + 1) + '_' + (ty + 1) });

  // 验证检视器声明式信息与按钮
  const insp = CoreRegistry.getRegisteredBuildingInspectorInfo(g, shipTile.building, {
    kind: 'building',
    ref: shipTile.building,
    tx,
    ty,
  });
  assert.ok(insp && Array.isArray(insp.rows) && insp.rows.length >= 2);
  assert.ok(Array.isArray(insp.actions) && insp.actions[0].id === 'open_shipyard_hub');

  // 验证画布 Overlay 渲染零报错
  const drawCalls = [];
  const mockCtx = {
    save: () => drawCalls.push('save'),
    restore: () => drawCalls.push('restore'),
    beginPath: () => {},
    arc: () => drawCalls.push('arc'),
    fill: () => drawCalls.push('fill'),
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
  };
  assert.equal(
    CoreRegistry.renderRegisteredBuildingOverlay(mockCtx, g, {
      world: w,
      tile: shipTile,
      building: shipTile.building,
      tx,
      ty,
      px: 100,
      py: 100,
      fpW: 96,
      fpH: 96,
      centerX: 148,
      centerY: 148,
      footBottomY: 196,
      elapsed: 1.2,
      poweredOn: true,
      lowFx: false,
    }),
    true
  );
  assert.ok(drawCalls.includes('arc'));
});

test('Registered ItemEffect & stackable Buff integrate directly with Entities.getPlayerStats and expire cleanly', () => {
  const g = makeTestGame(6102);
  const baseStats = Entities.getPlayerStats(g);

  CoreRegistry.registerBuff('test_battle_trance', {
    name: '天罡战意',
    maxStacks: 2,
    defaultDuration: 5.0,
    modifiers: {
      dmgBonus: 20,
      defBonus: 8,
      speedMult: 1.10,
      atkSpeedMult: 1.15,
      qiRegenBonus: 3.0,
      maxHpBonus: 30,
    },
  });
  CoreRegistry.registerItemEffect('test_trance_pill', {
    usable: true,
    consumeOnUse: true,
    onUse(game) {
      CoreRegistry.applyEntityBuff(game, game.player, 'test_battle_trance', { stacks: 1, duration: 5.0 });
      return { ok: true };
    },
  });

  g.inv.test_trance_pill = 2;
  const r1 = CoreRegistry.triggerRegisteredItemUse(g, 'test_trance_pill');
  const r2 = CoreRegistry.triggerRegisteredItemUse(g, 'test_trance_pill');
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(g.inv.test_trance_pill, 0);

  const buffedStats = Entities.getPlayerStats(g);
  assert.ok(buffedStats.dmg >= baseStats.dmg + 40, `Expected +40 dmg from 2 stacks (${baseStats.dmg} -> ${buffedStats.dmg})`);
  assert.equal(buffedStats.def, baseStats.def + 16);
  assert.equal(buffedStats.maxHp, baseStats.maxHp + 60);
  assert.ok(buffedStats.qiRegen >= baseStats.qiRegen + 5.9);
  assert.ok(buffedStats.speed > baseStats.speed * 1.18);

  let expiredEvent = null;
  g.events.once(STANDARD_GAME_EVENTS.BUFF_EXPIRED, (ev) => {
    expiredEvent = ev;
  });

  CoreRegistry.tickEntityBuffs(g, g.player, 5.5);
  assert.equal(CoreRegistry.hasEntityBuff(g.player, 'test_battle_trance'), false);
  assert.equal(expiredEvent?.buffId, 'test_battle_trance');

  const afterStats = Entities.getPlayerStats(g);
  assert.equal(afterStats.def, baseStats.def);
  assert.equal(afterStats.maxHp, baseStats.maxHp);

  CoreRegistry.unregisterEntry('itemEffect', 'test_trance_pill');
  CoreRegistry.unregisterEntry('buff', 'test_battle_trance');
});

test('Exemplar Migration #2: All 7 built-in Storyteller incidents + custom 8th incident dispatch via CoreRegistry', () => {
  const g = makeTestGame(6103);
  const builtinIds = ['cargo_pods', 'escape_pod', 'heat_wave', 'cold_snap', 'solar_flare', 'raider_party', 'trade_caravan'];
  for (const id of builtinIds) {
    assert.ok(CoreRegistry.getIncident(id), `Missing built-in incident ${id}`);
    const out = ColonySim.triggerStorytellerIncident(g, id);
    assert.equal(out.ok, true);
  }

  let incidentEv = null;
  g.events.once(STANDARD_GAME_EVENTS.INCIDENT_TRIGGERED, (ev) => {
    incidentEv = ev;
  });

  CoreRegistry.registerIncident('custom_spirit_spring_gush', {
    name: '地脉灵泉喷涌',
    category: 'boon',
    tone: 'good',
    execute(game) {
      game.addItem('spirit_stone', 12);
      return { text: '宗门后山地脉灵泉喷涌，凝结【纯化灵石 ×12】！', tone: 'good' };
    },
  });

  const beforeStones = g.inv.spirit_stone;
  const customRes = ColonySim.triggerStorytellerIncident(g, 'custom_spirit_spring_gush');
  assert.equal(customRes.ok, true);
  assert.equal(g.inv.spirit_stone, beforeStones + 12);
  assert.equal(incidentEv?.id, 'custom_spirit_spring_gush');

  CoreRegistry.unregisterEntry('incident', 'custom_spirit_spring_gush');
});

test('CombatAnim & Modular Appearance / Xenotype schemas bridge arsenalCatalog and characterAppearance', () => {
  const snap = CoreRegistry.getRegistrySnapshot();
  assert.ok(snap.combatAnims >= 37, `Expected >= 37 bridged weapon/hit combat anims, got ${snap.combatAnims}`);
  assert.ok(CoreRegistry.getCombatAnim('weapon:wood_sword'));
  assert.ok(CoreRegistry.getCombatAnim('weapon:bamboo_spear'));
  assert.ok(CoreRegistry.getCombatAnim('weapon:void_dimension_blade'));
  assert.ok(CoreRegistry.getCombatAnim('hit:heavy_impact'));

  // 模拟并行开发分支挂载独立 combatAnim.js 模块
  const imported = CoreRegistry.bindCombatAnimModule({
    COMBAT_ANIMS: {
      'weapon:custom_star_glaive': { kind: 'melee_strike', pattern: 'star_sweep', duration: 0.3 },
    },
  });
  assert.equal(imported, 1);
  assert.equal(CoreRegistry.getCombatAnim('weapon:custom_star_glaive')?.pattern, 'star_sweep');
  CoreRegistry.unregisterEntry('combatAnim', 'weapon:custom_star_glaive');

  // 验证千人千面 10 层外观基因词库已完整桥接（排列组合 > 170 亿种）
  assert.ok(
    snap.appearance.estimatedCombinations > 10_000_000_000,
    `Expected > 10B appearance combinations, got ${snap.appearance.estimatedCombinations}`
  );
  assert.ok(CoreRegistry.getXenotype('terran_cultivator'));
});

test('EventBus enforces priority ordering, once/off re-entrancy safety, exception isolation, and real engine hooks', () => {
  const g = makeTestGame(6104);
  const bus = ensureGameEventBus(g);
  const order = [];

  bus.on('test:order', () => order.push('normal_1'), { priority: 0 });
  bus.once('test:order', () => {
    order.push('high_once_throws');
    throw new Error('Intentional subscriber failure');
  }, { priority: 10, tag: 'faulty_sub' });
  bus.on('test:order', () => order.push('normal_2'), { priority: 0 });

  const emit1 = bus.emit('test:order', { ok: true });
  assert.equal(emit1.errors, 1, 'Faulty listener error must be isolated and counted');
  assert.equal(emit1.delivered, 2, 'Remaining healthy listeners must still execute');
  assert.deepEqual(order, ['high_once_throws', 'normal_1', 'normal_2']);
  assert.equal(bus.getErrors().length, 1);

  order.length = 0;
  bus.emit('test:order', { ok: true });
  assert.deepEqual(order, ['normal_1', 'normal_2'], 'once() listener must not fire twice even after throwing');

  // 验证真实战斗伤害与击杀生命周期事件 (combat:damaged / combat:killed)
  const combatEvents = [];
  bus.on(STANDARD_GAME_EVENTS.COMBAT_DAMAGED, (p) => combatEvents.push(['damaged', p.amount, p.killed]));
  bus.on(STANDARD_GAME_EVENTS.COMBAT_KILLED, (p) => combatEvents.push(['killed', p.typeId, p.totalKills]));

  const dummy = Entities.createEnemy('zombie', g.player.x + 24, g.player.y, 1.0);
  dummy.hp = 30;
  dummy.maxHp = 30;
  g.enemies.surface.push(dummy);

  Entities.damageEnemy(g, dummy, 12, '#fde047', g.player.x, g.player.y, { fromPlayer: true });
  Entities.damageEnemy(g, dummy, 50, '#fde047', g.player.x, g.player.y, { fromPlayer: true });
  // 推进一帧敌人战斗结算以触发权威死亡收口
  Entities.updateCombatAndEnemies(g, 0.016);

  assert.ok(combatEvents.some((e) => e[0] === 'damaged' && e[1] === 12 && e[2] === false));
  assert.ok(combatEvents.some((e) => e[0] === 'damaged' && e[2] === true));
  assert.ok(combatEvents.some((e) => e[0] === 'killed' && e[1] === 'zombie'));

  // 验证真实午夜跨日事件 (day:started)
  let newDayPayload = null;
  bus.once(STANDARD_GAME_EVENTS.DAY_STARTED, (p) => {
    newDayPayload = p;
  });
  g.timeOfDay = 23.98;
  Strategy.updateWorldTimeAndEconomy(g, 2.0);
  assert.equal(newDayPayload?.day, 5);
});

test('SaveMigrator upgrades v1->v5, isolates & persists save.ext, passes server.py validator, and loads JSON Mod packs', () => {
  // 1) v1 -> v5 增量前向迁移
  const legacyV1 = {
    schemaVersion: 1,
    sectName: '古旧初版宗门',
    player: { name: '林玄机', hp: 95, maxHp: 100, qi: 40, maxQi: 50, realm: 0 },
    worlds: {
      surface: { seed: 2026, width: 88, height: 88, spawnX: 44, spawnY: 44, modifiedTiles: {} },
    },
  };
  const mig = SaveMigrator.migrateSavePayload(legacyV1);
  assert.equal(mig.ok, true);
  assert.equal(mig.fromVersion, 1);
  assert.equal(mig.toVersion, 5);
  assert.deepEqual(mig.stepsApplied, ['v1->v2', 'v2->v3', 'v3->v4', 'v4->v5']);
  assert.equal(mig.data.schemaVersion, 5);
  assert.equal(mig.data.meta.schemaVersion, 5);
  assert.ok(Array.isArray(mig.data.unlockedTechs));

  // 拒绝高于当前引擎版本的未来存档
  assert.throws(() => SaveMigrator.migrateSavePayload({ schemaVersion: 99, player: {}, worlds: {} }));

  // 2) 受控 save.ext 模块命名空间读写 + 小版本迁移 + 未加载第三方 Mod 字段无损保留
  SaveMigrator.registerModuleState('parallel_dev.quest_board', {
    version: 2,
    defaultState: () => ({ completed: 0, rank: 'bronze' }),
    migrateNamespace: (oldData, fromVer) => ({
      completed: Number(oldData?.count ?? oldData?.completed ?? 0),
      rank: fromVer < 2 ? 'silver_upgraded' : (oldData?.rank || 'bronze'),
    }),
    serialize: (game) => game._questBoardState || { completed: 0, rank: 'bronze' },
    hydrate: (game, state) => {
      game._questBoardState = state;
    },
  });

  const g = makeTestGame(6105);
  SaveMigrator.hydrateExtensions(g, {
    'parallel_dev.quest_board': { _v: 1, data: { count: 7 } },
    'mod.unloaded_friend_mod.state': { _v: 1, data: { relicsFound: 3 } },
  });
  assert.deepEqual(g._questBoardState, { completed: 7, rank: 'silver_upgraded' });

  const serializedExt = SaveMigrator.serializeExtensions(g);
  assert.deepEqual(serializedExt['parallel_dev.quest_board'], {
    _v: 2,
    data: { completed: 7, rank: 'silver_upgraded' },
  });
  assert.deepEqual(serializedExt['mod.unloaded_friend_mod.state'], {
    _v: 1,
    data: { relicsFound: 3 },
  });
  SaveMigrator.unregisterModuleState('parallel_dev.quest_board');

  // 3) 与 server.py _validate_lingshu_save 100% 跨语言存档兼容性实测
  const validSaveForPython = {
    schemaVersion: 5,
    meta: {
      schemaVersion: 5,
      savedAt: '2026-12-25T03:00:00.000Z',
      savedAtMs: Date.UTC(2026, 11, 25, 3, 0, 0),
      saveRev: 1,
    },
    player: { name: '林玄机', hp: 100, maxHp: 100 },
    inv: { credits: 100 },
    worlds: {
      surface: { seed: 2026, isInfinite: true, spawnX: 44, spawnY: 44, modifiedTiles: {} },
    },
    ext: serializedExt,
  };

  const pyScript = [
    'import json, sys, server',
    'payload = json.loads(sys.stdin.read())',
    'ok1, msg1 = server._validate_lingshu_save(payload)',
    'bad = dict(payload, ext={"Bad Uppercase!": 1})',
    'ok2, _ = server._validate_lingshu_save(bad)',
    'print(json.dumps({"okValid": ok1, "msgValid": msg1, "okInvalid": ok2}))',
  ].join('; ');
  const pyOut = execFileSync(PYTHON_BIN, ['-c', pyScript], {
    cwd: ROOT,
    input: JSON.stringify(validSaveForPython),
    encoding: 'utf8',
  });
  const pyRes = JSON.parse(pyOut.trim());
  assert.equal(pyRes.okValid, true, `server.py rejected valid save.ext: ${pyRes.msgValid}`);
  assert.equal(pyRes.okInvalid, false, 'server.py must reject malformed save.ext namespace');

  // 4) 纯 JSON 声明式创意工坊 Mod 数据包加载
  const modRes = SaveMigrator.loadDeclarativeModPack({
    id: 'azure_alchemy_pack',
    name: '青云丹道扩展包',
    version: '1.0.0',
    author: 'CoDevPartner',
    buffs: [
      { id: 'mod_azure_clarity', name: '青云澄明', duration: 25, modifiers: { qiRegenBonus: 4.0 } },
    ],
    itemEffects: [
      { id: 'mod_azure_pill', restoreQi: 25, applyBuff: 'mod_azure_clarity', toast: '服用青云澄明丹！' },
    ],
    xenotypes: [
      { id: 'mod_azure_alchemist', name: '青云丹裔', desc: '擅长草木炼丹的灵修谱系' },
    ],
    incidents: [
      { id: 'mod_herb_rain', name: '百草灵雨', grantItems: { spirit_stone: 5 }, text: '百草灵雨润泽山门！' },
    ],
  });
  assert.equal(modRes.ok, true);
  assert.ok(CoreRegistry.getBuff('mod_azure_clarity'));
  assert.ok(CoreRegistry.getXenotype('mod_azure_alchemist'));

  g.inv.mod_azure_pill = 1;
  g.player.qi = 10;
  const pillRes = CoreRegistry.triggerRegisteredItemUse(g, 'mod_azure_pill');
  assert.equal(pillRes.ok, true);
  assert.equal(g.player.qi, 35);
  assert.equal(CoreRegistry.hasEntityBuff(g.player, 'mod_azure_clarity'), true);

  CoreRegistry.unregisterEntry('buff', 'mod_azure_clarity');
  CoreRegistry.unregisterEntry('itemEffect', 'mod_azure_pill');
  CoreRegistry.unregisterEntry('xenotype', 'mod_azure_alchemist');
  CoreRegistry.unregisterEntry('incident', 'mod_herb_rain');
});

test('Manifest single-source sync parity and zero-emoji / zero-external-IP purity guard', () => {
  const syncCheck = syncAllTargets({ checkOnly: true });
  assert.equal(syncCheck.ok, true, `Manifest drift detected: ${syncCheck.drift.join(', ')}`);
  assert.ok(syncCheck.moduleCount >= 74);

  const emojiRe = /\p{Extended_Pictographic}/u;
  const forbiddenExternalIpRe = /RimWorld|Stardew|Terraria|Minecraft|Factorio|Dwarf\s*Fortress|Don't\s*Starve|环世界|星露谷|泰拉瑞亚|我的世界|饥荒|异星工厂|矮人要塞/i;

  const newRuntimeFiles = [
    'js/eventBus.js',
    'js/coreRegistry.js',
    'js/saveMigrator.js',
    'js/starportIndustry.js',
    'js/arsenalCatalog.js',
    'js/characterAppearance.js',
    'scripts/sync_manifest.mjs',
    'types/lingshu.d.ts',
    'docs/PARALLEL_DEV_ARCHITECTURE.md',
  ];
  for (const rel of newRuntimeFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(
      emojiRe.test(content),
      false,
      `Found forbidden Extended_Pictographic emoji in ${rel}`
    );
    assert.equal(
      forbiddenExternalIpRe.test(content),
      false,
      `Found forbidden external game/IP name in ${rel}`
    );
  }
});

console.log(`\n[ALL PASSED] ${passed}/${passed} Progressive Extensible Architecture checks succeeded!`);
