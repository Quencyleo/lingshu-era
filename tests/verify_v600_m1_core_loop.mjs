// 《灵枢纪元》v6.0.0 Milestone 1 核心循环重铸自动化验收套件
// 验证：10h 修仙曲线与四维破境、低阶怪衰减、金丹穿山越海/化神肉身渡虚、
// 真实行囊容量+储物箱/大仓+一键归仓+门人搬运+储物袋升级、
// 伐木物理高耐久+1.15s实体掉落停留、野生动物稀缺生态、作物灵膳与工业灵油！

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REALMS, BUILDINGS, TILE_SIZE, ITEMS } from '../js/config.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import * as CoreOverhaul from '../js/coreOverhaul.js';

function makeMockGame() {
  const world = World.createSurfaceWorld(202606, { wildernessStart: true, mapStrategy: 'bamboo_valley' });
  const cx = world.spawnX * TILE_SIZE + 16;
  const cy = world.spawnY * TILE_SIZE + 16;
  const g = {
    running: true,
    activeLayer: 'surface',
    elapsed: 10,
    simElapsed: 10,
    seasonIdx: 0,
    era: 0,
    worlds: { surface: world, cavern: null },
    getCurrentWorld() { return this.worlds.surface; },
    inv: { credits: 200, science: 0 },
    unlockedTechs: [],
    activePolicies: [],
    beasts: [],
    disciples: [],
    merchants: [],
    enemies: { surface: [], cavern: [], siege: [] },
    lootDrops: [],
    fallingTrees: [],
    effects: [],
    particles: [],
    floats: [],
    stats: { breakthroughs: 0 },
    player: {
      x: cx, y: cy, hp: 110, maxHp: 110, qi: 100, maxQi: 100,
      hunger: 80, sanity: 100, cult: 0, realm: 0, daoPoints: 0,
      weapon: 'wood_sword', armor: 'cloth_robe', facing: 0,
      swordFlight: false, swordFlightHeight: 0,
    },
    addItem(id, qty) { this.inv[id] = (this.inv[id] || 0) + qty; },
    canAffordCost(cost) {
      for (const [k, v] of Object.entries(cost || {})) {
        if ((this.inv[k] || 0) < v) return false;
      }
      return true;
    },
    consumeCost(cost) {
      if (!this.canAffordCost(cost)) return false;
      for (const [k, v] of Object.entries(cost || {})) this.inv[k] -= v;
      return true;
    },
    hasTech(id) { return this.unlockedTechs.includes(id); },
    hasPolicy(id) { return this.activePolicies.includes(id); },
    audio: { play() {} },
    toast() {},
    addLog() {},
    spawnParticles() {},
    spawnFloat() {},
    addScreenShake() {},
    triggerPlayerAction() {},
    syncBackpack() {},
    ui: { updateHud() {} },
  };
  CoreOverhaul.ensureCoreOverhaulState(g);
  return g;
}

// 1. 十小时指数修仙曲线 + 四维破境门槛 + 低阶怪衰减 + 灵膳修炼倍率
{
  const totalCult0to6 = REALMS.slice(0, 7).reduce((s, r) => s + r.reqCult, 0);
  assert.ok(totalCult0to6 >= 500000, `Total cultivation 0->6 should be >= 500k for 10h pacing, got ${totalCult0to6}`);
  const g = makeMockGame();
  g.player.cult = 600;
  // 缺少灵膳/熟肉/灵稻 ×2 时严禁突破！
  const evMiss = CoreOverhaul.evaluateBreakthroughRequirements(g);
  assert.equal(evMiss.ok, false, 'Realm 0->1 must block breakthrough when missing spirit food');
  assert.equal(Entities.triggerBreakthrough(g), false);
  assert.equal(g.player.realm, 0);

  // 凑齐灵膳×2 后原子消耗并突破至炼气初期
  g.inv.spirit_meal = 2;
  const evOk = CoreOverhaul.evaluateBreakthroughRequirements(g);
  assert.equal(evOk.ok, true, 'Realm 0->1 should succeed when cult + food met');
  assert.equal(Entities.triggerBreakthrough(g), true);
  assert.equal(g.player.realm, 1);
  assert.equal(g.inv.spirit_meal, 0, 'Breakthrough must consume required spirit_meal');

  // 刷低阶怪衰减（筑基/金丹斩杀 65HP 杂兵修为大幅衰减）
  g.player.realm = 4;
  const trash = { maxHp: 65, isBoss: false };
  const boss = { maxHp: 2400, isBoss: true };
  const sTrash = CoreOverhaul.scaleCombatCultGain(g, trash, 100);
  const sBoss = CoreOverhaul.scaleCombatCultGain(g, boss, 100);
  assert.equal(sTrash.diminished, true);
  assert.ok(sTrash.gain <= 15, `Trash mob at gap>=4 should grant <=15%, got ${sTrash.gain}`);
  assert.ok(sBoss.gain >= 95, `Peer boss should grant full/bonus cult, got ${sBoss.gain}`);

  // 灵膳修炼倍率生效
  const mb = CoreOverhaul.applyMealCultBuff(g, 'spirit_meal');
  assert.ok(mb && mb.cultMult >= 1.5);
  const sBossMeal = CoreOverhaul.scaleCombatCultGain(g, boss, 100);
  assert.ok(sBossMeal.gain > sBoss.gain, 'Spirit meal buff must increase cultivation gain');
  console.log('[PASS] 1. 10h cultivation curve, 4-pillar breakthrough, trash-mob diminishing & meal buff');
}

// 2. 金丹御剑穿山越海 & 化神肉身横渡虚空（零耗气 + 物理越山岩）
{
  const g = makeMockGame();
  const w = g.worlds.surface;
  g.player.realm = 4;
  const p4 = CoreOverhaul.getFlightPrivilege(g);
  assert.equal(p4.unlocked, true);
  assert.equal(p4.canCrossMountains, true);
  assert.ok(p4.speedMult >= 1.45);

  // 在玩家东侧 1 格人为放置坚硬山岩，验证御剑飞行时能真正穿山而过！
  const curTx = Math.floor(g.player.x / TILE_SIZE);
  const curTy = Math.floor(g.player.y / TILE_SIZE);
  const rockTile = World.getTile(w, curTx + 1, curTy, true);
  rockTile.rock = { type: 'granite', hp: 140, maxHp: 140 };
  const beforeX = g.player.x;
  Entities.moveEntity(w, g.player, TILE_SIZE, 0, false, false, false, false);
  assert.ok(g.player.x - beforeX < TILE_SIZE * 0.7, 'Ground movement must be blocked by mountain rock');
  Entities.moveEntity(w, g.player, TILE_SIZE * 1.4, 0, false, false, false, true);
  assert.ok(g.player.x - beforeX >= TILE_SIZE * 1.2, 'Golden Core sword flight must cross mountain rock cleanly');

  g.player.realm = 6;
  const p6 = CoreOverhaul.getFlightPrivilege(g);
  assert.equal(p6.qiPerSec, 0, 'Soul Transformation flight must have 0 Qi drain');
  assert.equal(p6.canCrossSpaceByBody, true, 'Soul Transformation unlocks body space traversal');
  console.log('[PASS] 2. Golden Core mountain-crossing flight & Soul Transformation zero-Qi astral flight');
}

// 3. 真实个人行囊限制 + 原木储物箱/巨仓扩容 + 一键归仓 + 门人搬运地物 + 储物袋进阶
{
  const g = makeMockGame();
  assert.ok(BUILDINGS.storage_chest, 'storage_chest building must exist');
  // 填满 180 负重上限
  const fill = CoreOverhaul.receiveToPocket(g, 'wood', 180);
  assert.equal(fill.acceptedQty, 180);
  const over = CoreOverhaul.canPocketAccept(g, 'stone', 10);
  assert.equal(over.ok, false, 'Full pocket (180/180) must reject additional stone');

  // 地面留有物理掉落物（12 块青石分成 4 个弹跳石块），满包状态下 updateLootDrops 绝不强行吸进背包！
  Entities.spawnLootBurst(g, g.player.x + 8, g.player.y + 8, [['stone', 12]], { fromHarvest: true, pickupDelay: 0.1 });
  g.simElapsed = 11;
  Entities.updateLootDrops(g, 0.5);
  assert.equal(g.inv.stone || 0, 0, 'Full backpack must leave ground stone on the floor instead of swallowing it');
  assert.equal(g.lootDrops.length, 4, 'All 4 physical stone chunks remain visibly on the floor');

  // 建造原木储物箱扩容并一键归仓，释放行囊后立刻能捡起地面青石！
  const chestTile = World.getTile(g.worlds.surface, g.worlds.surface.spawnX + 2, g.worlds.surface.spawnY, true);
  chestTile.building = { id: 'storage_chest', hp: 160, maxHp: 160 };
  World.syncBuildingIndexForTile(g.worlds.surface, chestTile);
  const whCap = CoreOverhaul.getWarehouseCapacity(g);
  assert.ok(whCap.maxUnits >= 600, `storage_chest must expand warehouse capacity >= 600, got ${whCap.maxUnits}`);

  const dep = CoreOverhaul.depositPocketToWarehouse(g, { silent: true });
  assert.equal(dep.ok, true);
  assert.equal(dep.movedUnits, 180);
  assert.equal(CoreOverhaul.getPocketUsage(g).usedUnits, 0, 'Quick-stack must empty pocket units into warehouse');

  // 门人搬运地面停留超过 2.5s 的全部物理掉落直接入仓库
  for (const dr of g.lootDrops) dr.age = 3.0;
  const worker = { id: 'w1', role: 'worker', hp: 100, x: g.lootDrops[0].x, y: g.lootDrops[0].y, speed: 100 };
  let haulSteps = 0;
  while (g.lootDrops.length > 0 && haulSteps < 40) {
    worker.x = g.lootDrops[0].x + 4;
    worker.y = g.lootDrops[0].y + 4;
    assert.equal(CoreOverhaul.tryDiscipleHaulGroundDrop(g, worker, 0.1), true);
    haulSteps++;
  }
  assert.equal(g.inv.stone, 12);
  assert.equal(g.lootDrops.length, 0);

  // 升级至灵丝储物袋（20格 / 240负重）
  g.inv.wood = 200; g.inv.leather = 10; g.inv.spirit_stone = 10;
  const up = CoreOverhaul.upgradePouchTier(g, { silent: true });
  assert.equal(up.ok, true);
  assert.equal(CoreOverhaul.getPocketUsage(g).maxSlots, 20);
  assert.equal(CoreOverhaul.getPocketUsage(g).maxUnits, 240);
  console.log('[PASS] 3. Real backpack cap, ground-drop stay, storage_chest, quick-stack, hauler & pouch upgrade');
}

// 4. 伐木物理高耐久 + 倾倒动画 + 1.15s 物理原木落地停留（非瞬间进包）
{
  const g = makeMockGame();
  const w = g.worlds.surface;
  const treeTile = World.getTile(w, w.spawnX + 1, w.spawnY, true);
  treeTile.resource = { type: 'pine', hp: 135, maxHp: 135 };
  const hit1 = Entities.mineResourceTile(g, treeTile, 22, true);
  assert.equal(hit1, false, 'Pine tree (135 HP) must NOT die in 1 swing');
  assert.ok(treeTile.resource && treeTile.resource.hp > 90);
  // 砍倒古松：触发 fallingTrees 动画 + 真实 physical lootDrops（visualOnly: false, pickupDelay: 1.15）
  const hitFinal = Entities.mineResourceTile(g, treeTile, 200, true);
  assert.equal(hitFinal, true);
  assert.equal(g.fallingTrees.length, 1, 'Felled tree must trigger fallingTrees topple physics');
  const woodDrop = g.lootDrops.find(d => d.itemId === 'wood');
  assert.ok(woodDrop && woodDrop.visualOnly === false && woodDrop.pickupDelay >= 1.1, 'Felled wood must spawn real physical drop with >=1.1s visible ground dwell');
  assert.equal(g.inv.wood || 0, 0, 'Wood must NOT instantly teleport into inventory before pickup dwell');
  console.log('[PASS] 4. Hefty tree felling, fallingTrees animation & real 1.15s visible ground wood drops');
}

// 5. 稀缺野生生态 + 工业作物提炼机械灵油 + Lore 纯净度
{
  const g = makeMockGame();
  Entities.spawnInitialEcosystem(g);
  const w = g.worlds.surface;
  const cx = w.spawnX * TILE_SIZE + 16;
  const cy = w.spawnY * TILE_SIZE + 16;
  const nearCount = g.beasts.filter(b => Math.hypot(b.x - cx, b.y - cy) < 22 * TILE_SIZE).length;
  assert.ok(nearCount <= 1, `Spawn lawn must NOT be a petting zoo (<=1 beast within 22 tiles), got ${nearCount}`);
  assert.ok(g.beasts.length >= 6 && g.beasts.length <= 16, `Sparse outer wildlife expected (6..16), got ${g.beasts.length}`);

  assert.ok(ITEMS.wild_bamboo_shoot);
  g.inv.wild_bamboo_shoot = 4;
  const lub = CoreOverhaul.refineIndustrialLubricant(g, { silent: true });
  assert.equal(lub.ok, true);
  assert.equal(g.inv.wild_bamboo_shoot, 1);
  assert.equal(CoreOverhaul.getFactoryLubricantMultiplier(g), 1.30);

  const src = readFileSync(new URL('../js/coreOverhaul.js', import.meta.url), 'utf8');
  const forbidden = ['星露谷', '环世界', '泰拉瑞亚', '我的世界', '饥荒', 'stardew', 'rimworld', 'minecraft', 'terraria'];
  for (const wBad of forbidden) {
    assert.ok(!src.toLowerCase().includes(wBad), `Forbidden external name found: ${wBad}`);
  }
  console.log('[PASS] 5. Wild scarcity rebalance, industrial lubricant +30% & lore purity');
}

console.log('\nALL 5/5 v6.0.0 MILESTONE 1 CORE-LOOP OVERHAUL TESTS PASSED!');
