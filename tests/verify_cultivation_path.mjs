// 真实规则跑表。物资和建设按阶段预置，估算的是主动行功与战斗的模拟时长，不含菜单与筹料。
import assert from 'node:assert/strict';
import { ITEMS, CROPS, ENEMY_TYPES, REALMS, TILE_SIZE } from '../js/config.js';
import { dispatchNetCommand as dispatch } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { syncBuildingIndexForTile } from '../js/world.js';
import { triggerBreakthrough, getPlayerStats } from '../js/entities.js';
import * as Core from '../js/coreOverhaul.js';
import * as Path from '../js/cultivationPath.js';

function session() {
  const w = { width: 32, height: 32, spawnX: 5, spawnY: 5, tiles: Array.from({ length: 32 }, () => []) };
  const g = {
    running: true, activeLayer: 'surface', elapsed: 0, simElapsed: 0, day: 1, seasonIdx: 0, era: 0,
    worlds: { surface: w }, getCurrentWorld: () => w,
    inv: { credits: 220, science: 0 }, beasts: [], disciples: [], unlockedTechs: [], activePolicies: [],
    effects: [], particles: [], lootDrops: [], stats: { kills: 0, breakthroughs: 0, cropsHarvested: 0, craftsDone: 0 },
    player: { x: TILE_SIZE * 5.5, y: TILE_SIZE * 5.5, hp: 90, maxHp: 110, qi: 80, maxQi: 100, facing: 0,
      weapon: 'wood_sword', armor: 'cloth_robe', cult: 65, hunger: 80, sanity: 65, realm: 0, daoPoints: 0 },
    audio: { play() {} }, addLog() {}, toast() {}, spawnParticles() {}, spawnFloat() {}, syncBackpack() {},
    hasTech: () => false, hasPolicy: () => false,
    _advanceRealm() { return { ok: triggerBreakthrough(g) }; },
  };
  Core.ensureCoreOverhaulState(g);
  return g;
}
function construct(g, id) {
  const w = g.worlds.surface, x = (w._buildingCoords?.size || 0) % 25;
  const tile = { x, y: 4, building: { id, playerBuilt: true } };
  w.tiles[4][x] = tile;
  syncBuildingIndexForTile(w, tile);
}
function brew(g, crop, count = 1, realm = g.player.realm) {
  return dispatch(g, 'cultivation:brew', { crop, count, realm });
}
function give(g, cost) {
  for (const [id,n] of Object.entries(cost)) g.inv[id] = (g.inv[id] || 0) + n;
}
const crops = Object.values(Path.INFUSIONS).flatMap(v => v.inputs);
assert.deepEqual([...crops].sort(), Object.values(CROPS).map(c => c.yieldItem).sort());
for (const crop of crops) {
  const g = session(), cost = Path.brewCost(g, crop);
  assert.ok(ITEMS[crop] && cost?.[crop] >= 2);
  give(g, cost);
  const res = brew(g, crop);
  assert.ok(res.ok);
  assert.equal(g.inv[crop], 0);
  assert.equal(Path.practice(g).queue[0].crop, crop);
  const before = { ...g.player };
  Core.updateCoreOverhaul(g, 1);
  const stat = Path.INFUSIONS.stock.inputs.includes(crop) ? 'hp' : Path.INFUSIONS.tea.inputs.includes(crop) ? 'sanity' : 'qi';
  assert.ok(g.player[stat] > before[stat] && g.player.cult > before.cult);
}
console.log('[PASS] Every harvest is usable and consumed once, three distinct restoration effects');

{
  const g = session();
  g.player.realm = 6;
  const cost = Path.brewCost(g, 'rice', 3);
  give(g, cost);
  g.inv.spirit_stone--;
  const snapshot = { ...g.inv };
  for (const args of [['rice', 3], ['rice', 1, 5], ['rice', 4], ['rice', 1.25], ['rice', -2], ['wood'], ['toString']]) {
    assert.equal(brew(g, ...args).ok, false);
    assert.deepEqual(g.inv, snapshot);
  }
  g.inv.spirit_stone++;
  Core.reconcilePocketAndStorage(g);
  g.player.x += 10 * TILE_SIZE;
  assert.equal(brew(g, 'rice', 3).ok, false);
  assert.equal(Path.practice(g).queue.length, 0);
  g.player.x -= 10 * TILE_SIZE;
  const res = brew(g, 'rice', 3);
  assert.equal(res.ok, true);
  assert.deepEqual(res.cost, cost);
  give(g, cost);
  assert.equal(brew(g, 'rice', 1).reason, 'full');
  for (const [id,n] of Object.entries(cost)) assert.equal(g.inv[id], n);
  g.player.cult = REALMS[6].reqCult;
  Core.updateCoreOverhaul(g, 1);
  assert.equal(Path.practice(g).queue[0].left, 480);
  g.player.cult = 0;
  Core.updateCoreOverhaul(g, 1);
  assert.equal(Path.practice(g).queue[0].left, 479);
  const ext = JSON.parse(JSON.stringify(serializeExtensions(g)));
  const reloaded = session();
  reloaded.stats.cropsHarvested = 200;
  hydrateExtensions(reloaded, ext);
  assert.deepEqual(reloaded.cultivationPath.queue, g.cultivationPath.queue);
  Core.updateCoreOverhaul(reloaded, 1);
  assert.equal(reloaded.cultivationPath.pulses.field, 0);
  assert.equal(reloaded.cultivationPath.queue[0].left, 478);
  for (let n = 0; n < 90; n++) Core.updateCoreOverhaul(reloaded, 1);
  const idle = reloaded.cultivationPath.queue[0].left;
  for (let n = 0; n < 300; n++) Core.updateCoreOverhaul(reloaded, 1);
  assert.equal(reloaded.cultivationPath.queue[0].left, idle);
  console.log('[PASS] Atomic recipes, range, queue, save boundary, no idle or past production credit');
}

function prep(g, stage) {
  const req = Core.REALM_BREAKTHROUGH_DEFS[stage];
  for (const c of req.items) give(g, { [c.id || c.anyOf[0]]: c.qty });
  if (req.building) construct(g, req.building.anyOf[0]);
  while ((g.worlds.surface._buildingCoords?.size || 0) < req.minBuildings) construct(g, 'wall');
  g.colonySim = { wealth: { total: req.minWealth } };
}
function advance(g, realm) {
  const res = dispatch(g, 'cultivation:advance', { realm });
  assert.equal(res.ok, true, JSON.stringify(Core.evaluateBreakthroughRequirements(g).missing));
  assert.equal(g.player.realm, realm + 1);
  assert.equal(dispatch(g, 'cultivation:advance', { realm }).ok, false);
}
function kill(g, typeId, mult = 1) {
  const d = ENEMY_TYPES[typeId];
  const enemy = { typeId, maxHp: d.hp, isBoss: d.isBoss };
  g.player.cult += Core.scaleCombatCultGain(g, enemy, d.cult * mult).gain;
  g.stats.kills++;
}

{
  const g = session();
  prep(g, 0);
  for (let i = 0; i < 50; i++) {
    kill(g, 'zombie', 100);
    if (Core.evaluateBreakthroughRequirements(g).ok) {
      advance(g, g.player.realm);
      prep(g, g.player.realm);
    }
  }
  assert.ok(g.player.realm <= 1);
  g.player.realm = 6;
  const hit = Core.scaleCombatCultGain(g, { typeId: 'zombie', maxHp: 9999 }, 1e8);
  assert.ok(hit.diminished && hit.gain <= 4);
  console.log('[PASS] Fifty overbuffed kills cannot reach the third stage');
}

{
  let steps = 0;
  const g = session();
  for (let realm = 0; realm < 7; realm++) {
    const p = g.player;
    p.realm = realm; p.cult = 0;
    const count = Path.trainingCycle(p).count;
    // 同一件衣甲与词条也会影响上限，比较角色实际破境前后的面板。
    p.realm = realm + 1;
    const next = getPlayerStats(g);
    p.realm = realm;
    const before = getPlayerStats(g);
    for (let step = 1; step < count; step++) {
      p.cult = Path.trainingCycle(p).need;
      const cycle = Path.trainingCycle(p);
      assert.equal(cycle.done, step);
      const after = getPlayerStats(g);
      assert.ok(after.maxHp > before.maxHp && after.maxHp < next.maxHp);
      assert.ok(after.maxQi > before.maxQi && after.maxQi < next.maxQi);
      assert.equal(getPlayerStats(g).maxQi, after.maxQi);
      steps++;
    }
  }
  assert.equal(steps, 43);
  console.log('[PASS] All 43 milestones affect actor attributes without stacking on refresh');
}

{
  const g=session();
  prep(g,0);
  g.player.cult=1e7;
  Core.updateCoreOverhaul(g,1);
  assert.equal(g.player.cult,504);
  g.player.cult=1e7;
  advance(g,0);
  assert.equal(g.player.cult,24);
  assert.equal(Core.evaluateBreakthroughRequirements(g).ok,false);
  console.log('[PASS] Surplus from old saves and late rewards cannot fund a chain of breakthroughs');
}

function campaign(withSupply) {
  const g = session();
  const stages = [];
  let seconds = 0;
  Core.updateCoreOverhaul(g, 1);
  const foe = ['zombie','runner_zombie','raider','cave_golem','shield_sentinel','void_stalker','magma_crab'];
  for (let realm = 0; realm < 7; realm++) {
    prep(g, realm);
    let t = 0;
    while (g.player.cult < REALMS[realm].reqCult) {
      // 每 96 秒按四块田、三次遭遇、两批制作、一次新地区行旅记。
      if (t % 96 === 8) {
        g.stats.cropsHarvested += 4;
        g.player.cult += 4 * 6;
      }
      if (t % 32 === 18) kill(g, foe[realm], realm >= 3 ? 1.7 : 1);
      if (t % 48 === 30) g.stats.craftsDone++;
      if (t % 96 === 60) {
        const x = g.player.x;
        g.player.x = 768 * (1 + Math.floor(seconds / 96));
        Core.updateCoreOverhaul(g, 1);
        g.player.x = x;
      } else Core.updateCoreOverhaul(g, 1);
      // 预备材料，隔五天补药膳，晚期每十二天打一次首领。
      if (withSupply && t % 480 === 1) {
        Core.applyMealCultBuff(g, 'spirit_meal');
        if (Path.practice(g).queue.length < 2) {
          give(g, Path.brewCost(g, 'rice'));
          assert.ok(brew(g, 'rice').ok);
        }
      }
      if (t % 1152 === 840 && realm >= 3) kill(g, realm < 5 ? 'boss_bronze' : 'boss_crystal_dragon', 1.7);
      g.day = Math.floor(seconds / 96) + 1;
      seconds++;
      t++;
      assert.ok(t < 100000, 'unreachable stage ' + realm);
    }
    advance(g, realm);
    stages.push(Math.round(t / 60));
  }
  assert.equal(g.player.daoPoints, 7);
  assert.equal(g.stats.breakthroughs, 7);
  assert.equal(brew(g,'rice').ok, false);
  return { stages, seconds, hours: +(seconds / 3600).toFixed(2) };
}
const fed = campaign(true), plain = campaign(false);
console.log('[MODEL]', JSON.stringify({ fed, plain }));
assert.ok(fed.hours >= 10 && fed.hours < 12);
assert.ok(fed.stages[0] <= 9, 'First stage needs an early reward');
assert.ok(plain.seconds > fed.seconds * 1.2);
