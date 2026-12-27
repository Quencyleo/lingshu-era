// =====================================================================
// 《灵枢纪元：万象宗门》v3.2.0 核心引擎 —— 上古肉鸽秘境试炼 (js/expeditions.js)
// 1. 3 分钟极乐肉鸽秘境闭环（单人 & 好友联机共斗）：
//    - 3 波递进魔潮 + 第 4 波秘境魔将 Boss
//    - 每清 1 波自动暂停刷怪防偷袭，弹出 8 选 3 极简无废话【秘境赐福】卡
//    - 8 枚实战肉鸽赐福 1:1 桥接 entities.js（连锁闪电/剑气三裂/暴击爆燃/嗜血灵盾/
//      闪避留雷/冰霜新星/狂风疾步/聚宝磁暴）
//    - 击杀第 4 波秘境魔将触发满地【聚宝大爆装】（必掉 1 赛博义体芯片 + 1 武器改装件 +
//      战车模块 + 纯化灵石 + 大量灵石币），幂等结算并计入 stats.riftsCleared
// 2. 完整安全退出与战败兜底：撤退或倒地安全传回表世界原点可达格，绝不卡进山岩/水域
// 3. 完整 Schema v5 可选段持久化：serialize / validate / hydrate / reset
//    严拒原型污染、非法布尔/浮点计数与无效赐福 ID，100% 向下兼容旧档 null/undefined
// =====================================================================
import { ITEMS, TILE_SIZE } from './config.js';
import * as World from './world.js';
import * as Entities from './entities.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const MAX_WAVES_DEFAULT = 4;
const PAR_CLEAR_SEC = 180;
const VICTORY_LOOT_GRACE_SEC = 20;
const VALID_PHASES = new Set(['idle', 'combat', 'choosing_blessing', 'victory']);
const VALID_ORIGIN_LAYERS = new Set(['surface', 'cavern', 'siege']);

// 懒加载 multiplayer.js（零循环依赖，仅在联机房激活时同步波次与全员独立宝箱）
let _multiplayerMod = null;
import('./multiplayer.js')
  .then((m) => { _multiplayerMod = m; })
  .catch(() => { _multiplayerMod = null; });

function _getMultiplayer(game) {
  return game?._multiplayerMod || _multiplayerMod;
}

// ---------------------------------------------------------------------
// 一、8 枚极简无废话肉鸽赐福目录（标题 ≤ 6 字，效果 ≤ 10 字）
// ---------------------------------------------------------------------
export const RIFT_BLESSING_DEFS = Object.freeze({
  chain_lightning: Object.freeze({
    id: 'chain_lightning',
    icon: '⚡',
    name: '连锁闪电弹',
    shortDesc: '命中弹跳3敌电弧',
    effect: '命中弹跳3敌电弧',
    desc: '命中弹跳3敌电弧',
    color: '#38bdf8',
    accent: '#7dd3fc',
  }),
  triple_blade: Object.freeze({
    id: 'triple_blade',
    icon: '🗡️',
    name: '剑气三裂',
    shortDesc: '普攻三道扇形剑气',
    effect: '普攻三道扇形剑气',
    desc: '普攻三道扇形剑气',
    color: '#38f9d7',
    accent: '#99f6e4',
  }),
  crit_nova: Object.freeze({
    id: 'crit_nova',
    icon: '🔥',
    name: '暴击爆燃',
    shortDesc: '暴击引爆范围烈焰',
    effect: '暴击引爆范围烈焰',
    desc: '暴击引爆范围烈焰',
    color: '#fb923c',
    accent: '#fde047',
  }),
  vampiric_shield: Object.freeze({
    id: 'vampiric_shield',
    icon: '🧲',
    name: '嗜血灵盾',
    shortDesc: '击杀回血并叠灵盾',
    effect: '击杀回血并叠灵盾',
    desc: '击杀回血并叠灵盾',
    color: '#f43f5e',
    accent: '#fda4af',
  }),
  dash_mine: Object.freeze({
    id: 'dash_mine',
    icon: '🚀',
    name: '闪避留雷',
    shortDesc: '闪避原地留高爆雷',
    effect: '闪避原地留高爆雷',
    desc: '闪避原地留高爆雷',
    color: '#f59e0b',
    accent: '#fef08a',
  }),
  frost_ring: Object.freeze({
    id: 'frost_ring',
    icon: '❄️',
    name: '冰霜新星',
    shortDesc: '每4击冰环冻结敌群',
    effect: '每4击冰环冻结敌群',
    desc: '每4击冰环冻结敌群',
    color: '#60a5fa',
    accent: '#bae6fd',
  }),
  gale_fury: Object.freeze({
    id: 'gale_fury',
    icon: '🌪️',
    name: '狂风疾步',
    shortDesc: '攻速移速+25%',
    effect: '攻速移速+25%',
    desc: '攻速移速+25%',
    color: '#34d399',
    accent: '#a7f3d0',
  }),
  treasure_magnet: Object.freeze({
    id: 'treasure_magnet',
    icon: '💎',
    name: '聚宝磁暴',
    shortDesc: '双倍爆装双倍磁吸',
    effect: '双倍爆装双倍磁吸',
    desc: '双倍爆装双倍磁吸',
    color: '#c084fc',
    accent: '#f5d0fe',
  }),
});

export const RIFT_BLESSING_IDS = Object.freeze(Object.keys(RIFT_BLESSING_DEFS));
const VALID_BLESSING_SET = new Set(RIFT_BLESSING_IDS);

// 秘境阶位与 4 波魔潮 / 魔将配置
export const RIFT_TIERS = Object.freeze({
  1: Object.freeze({ tier: 1, name: '太初试炼裂隙', scale: 0.92, bossType: 'boss_lord', bossName: '秘境魔将·赤霄煞尊', bossHpOverride: 520 }),
  2: Object.freeze({ tier: 2, name: '玄冥魔潮裂隙', scale: 1.32, bossType: 'boss_bronze', bossName: '秘境魔将·青铜古煞', bossHpOverride: 920 }),
  3: Object.freeze({ tier: 3, name: '天工禁域裂隙', scale: 1.80, bossType: 'boss_deerclops', bossName: '秘境魔将·昆仑寒渊王', bossHpOverride: 1450 }),
  4: Object.freeze({ tier: 4, name: '太古星渊裂隙', scale: 2.35, bossType: 'boss_crystal_dragon', bossName: '秘境魔将·玄晶裂隙龙', bossHpOverride: 2150 }),
  5: Object.freeze({ tier: 5, name: '混元绝境裂隙', scale: 3.00, bossType: 'boss_cosmic_deity', bossName: '秘境魔将·虚空星穹帝', bossHpOverride: 2950 }),
});

// 100% 合法 config.js 规范奖励池（保证击杀 Boss 必掉 1 义体 + 1 改装件 + 战车/灵石 + 灵石币）
export const BIONIC_LOOT_POOL = Object.freeze([
  'bionic_neural_overclock',
  'bionic_exo_tendon',
  'bionic_em_shield',
  'bionic_dantian_cell',
  'bionic_night_eye',
  'bionic_stealth_dampener',
  'bionic_nano_hemostat',
  'bionic_portable_furnace',
]);

export const WEAPON_MOD_LOOT_POOL = Object.freeze([
  'mod_rune_scope',
  'mod_accel_barrel',
  'mod_qi_tassel',
  'mod_silencer',
  'mod_ext_mag',
]);

export const VEHICLE_LOOT_POOL = Object.freeze([
  'veh_turret',
  'veh_engine',
  'veh_armor',
  'veh_chassis',
  'veh_cargo',
]);

// ---------------------------------------------------------------------
// 二、内部基础校验与确定性 PRNG 工具
// ---------------------------------------------------------------------
function _isPlainObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function _isStrictFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function _isStrictSafeInt(v) {
  return typeof v === 'number' && Number.isSafeInteger(v);
}

function _hasForbiddenKeysDeep(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 8) return false;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (_hasForbiddenKeysDeep(obj[i], depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (_hasForbiddenKeysDeep(obj[k], depth + 1)) return true;
  }
  return false;
}

function _mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 0x9e3779b9;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _hashSeed(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || 'lingshu_rift');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function _createFreshState() {
  return {
    v: 1,
    active: false,
    runId: '',
    runSeq: 1,
    seed: 2026,
    tier: 1,
    wave: 0,
    maxWaves: MAX_WAVES_DEFAULT,
    phase: 'idle', // 'idle' | 'combat' | 'choosing_blessing' | 'victory'
    elapsed: 0,
    elapsedSec: 0,
    parTime: PAR_CLEAR_SEC,
    parSec: PAR_CLEAR_SEC,
    parRemainingSec: PAR_CLEAR_SEC,
    speedBonusEligible: true,
    waveTotalEnemies: 0,
    waveKills: 0,
    waveProgressPct: 0,
    runProgressPct: 0,
    blessings: [],
    activeBlessings: [],
    pendingChoices: [],
    origin: null,
    arenaCenter: null,
    portalPos: null,
    killsThisRun: 0,
    bossSpawned: false,
    bossId: null,
    bossName: '',
    bossHp: 0,
    bossMaxHp: 0,
    lastBossPos: null,
    lastBossLoot: null,
    victoryLootGraceTimer: 0,
    riftsCleared: 0,
    highestTier: 0,
    totalRiftKills: 0,
    totalBlessingsPicked: 0,
    bestClearSec: null,
    settledRunIds: [],
    _settledLootKeys: new Set(),
    _departedRunIds: new Set(),
    _needsWaveRespawn: false,
    _pendingDespawnSweep: false,
    _inviteSentRunId: '',
    _lastSyncAt: 0,
  };
}

function _syncBlessingAliases(st) {
  if (!Array.isArray(st.blessings)) st.blessings = [];
  st.activeBlessings = [...st.blessings];
}

// #21 权威赐福激活状态查询（供 entities.js / ui.js / renderer.js 统一查询）
export function isBlessingsActive(game) {
  const exp = game?.expeditions;
  if (!exp || typeof exp !== 'object') return false;
  if (exp.active === true) return true;
  return exp.phase === 'victory'
    && _isStrictFiniteNum(exp.victoryLootGraceTimer)
    && exp.victoryLootGraceTimer > 0;
}

// 手感 #2：同步实时 3 分钟竞速节奏与真实波次击杀进度（取代固定 35% 假进度）
function _syncPacingMetrics(game, exp, aliveOverride = null) {
  if (!exp || typeof exp !== 'object') return;
  const par = _isStrictFiniteNum(exp.parTime) && exp.parTime > 0 ? exp.parTime : PAR_CLEAR_SEC;
  const elapsedSec = Math.max(0, Math.round((Number(exp.elapsed) || 0) * 10) / 10);
  exp.elapsedSec = elapsedSec;
  exp.parTime = par;
  exp.parSec = par;
  exp.parRemainingSec = Math.max(0, Math.round((par - elapsedSec) * 10) / 10);
  exp.speedBonusEligible = elapsedSec <= par;

  if (exp.phase === 'victory') {
    exp.waveProgressPct = 100;
    exp.runProgressPct = 100;
    return;
  }
  if (!exp.active) {
    exp.waveProgressPct = 0;
    exp.runProgressPct = 0;
    return;
  }
  if (exp.phase === 'choosing_blessing') {
    exp.waveProgressPct = 100;
    exp.runProgressPct = Math.min(100, Math.round((Math.max(0, exp.wave) / Math.max(1, exp.maxWaves)) * 100));
    return;
  }
  const aliveLen = Array.isArray(aliveOverride) ? aliveOverride.length : _getAliveRiftEnemies(game, exp).length;
  const waveTotal = Math.max(aliveLen, Math.floor(Number(exp.waveTotalEnemies) || 0));
  exp.waveTotalEnemies = waveTotal;
  const clearedInWave = Math.max(0, waveTotal - aliveLen);
  exp.waveKills = clearedInWave;
  const wavePct = waveTotal > 0 ? Math.min(100, Math.max(0, Math.round((clearedInWave / waveTotal) * 100))) : 0;
  exp.waveProgressPct = wavePct;
  const doneWaves = Math.max(0, (exp.wave || 1) - 1);
  exp.runProgressPct = Math.min(100, Math.max(0, Math.round(((doneWaves + wavePct / 100) / Math.max(1, exp.maxWaves)) * 100)));
}

function _getTierSpec(tier) {
  const t = Math.max(1, Math.min(5, Math.floor(Number(tier) || 1)));
  return RIFT_TIERS[t] || RIFT_TIERS[1];
}

function _isOwnedRiftEnemy(enemy, exp) {
  if (!enemy || typeof enemy !== 'object') return false;
  if (enemy.isRiftEnemy === true) {
    if (!exp?.runId || !enemy.riftRunId || enemy.riftRunId === exp.runId) return true;
  }
  if (exp?.runId && typeof enemy.id === 'string' && enemy.id.startsWith(`rift_${exp.runId}_`)) {
    return true;
  }
  return false;
}

function _getSurfaceEnemies(game) {
  if (!game) return [];
  if (!game.enemies || typeof game.enemies !== 'object') {
    game.enemies = { surface: [], cavern: [], siege: [] };
  }
  if (!Array.isArray(game.enemies.surface)) {
    game.enemies.surface = [];
  }
  return game.enemies.surface;
}

function _getAliveRiftEnemies(game, exp) {
  const list = _getSurfaceEnemies(game);
  const alive = [];
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e && e.hp > 0 && !e._riftDespawnPending && _isOwnedRiftEnemy(e, exp)) {
      alive.push(e);
    }
  }
  return alive;
}

function _ensurePortalAnchor(game, exp) {
  if (game?.riftPortalPos && _isStrictFiniteNum(game.riftPortalPos.x) && _isStrictFiniteNum(game.riftPortalPos.y)) {
    if (exp) exp.portalPos = { ...game.riftPortalPos };
    return game.riftPortalPos;
  }
  if (typeof Entities.ensureRiftPortalPos === 'function') {
    const pos = Entities.ensureRiftPortalPos(game);
    if (pos) {
      if (exp) exp.portalPos = { ...pos };
      return pos;
    }
  }
  const w = game?.worlds?.surface;
  if (!w) return null;
  const spTx = Number.isFinite(w.spawnX) ? Math.floor(w.spawnX) : 44;
  const spTy = Number.isFinite(w.spawnY) ? Math.floor(w.spawnY) : 44;
  const spot = World.findReachableSpawn?.(w, {
    origin: { tx: spTx, ty: spTy },
    target: { tx: spTx, ty: spTy - 6 },
    minTiles: 4,
    maxTiles: 10,
    clearanceRadius: 1,
    avoidRock: true,
    isHostile: false,
  });
  const tx = spot ? spot.tx : spTx;
  const ty = spot ? spot.ty : (spTy - 6);
  const pos = {
    tx,
    ty,
    x: tx * TILE_SIZE + 16,
    y: ty * TILE_SIZE + 16,
    radius: 46,
    label: '秘境试炼',
    active: true,
  };
  game.riftPortalPos = pos;
  if (exp) exp.portalPos = { ...pos };
  return pos;
}

function _resolveSafeReturnTile(game, origin) {
  const targetLayer = (origin && VALID_ORIGIN_LAYERS.has(origin.layer) && game?.worlds?.[origin.layer])
    ? origin.layer
    : 'surface';
  const world = game?.worlds?.[targetLayer] || game?.worlds?.surface;
  if (!world) {
    return {
      layer: 'surface',
      x: _isStrictFiniteNum(origin?.x) ? origin.x : 44 * TILE_SIZE + 16,
      y: _isStrictFiniteNum(origin?.y) ? origin.y : 44 * TILE_SIZE + 16,
    };
  }

  const desiredX = _isStrictFiniteNum(origin?.x) ? origin.x : (world.spawnX ?? 44) * TILE_SIZE + 16;
  const desiredY = _isStrictFiniteNum(origin?.y) ? origin.y : (world.spawnY ?? 44) * TILE_SIZE + 16;
  const desiredTx = Math.floor(desiredX / TILE_SIZE);
  const desiredTy = Math.floor(desiredY / TILE_SIZE);

  // 先核验原点本身是否完全畅通且无山岩/阻挡
  const tile = World.getTile?.(world, desiredTx, desiredTy, false);
  const originBlocked = !tile || World.isTileBlocked?.(world, desiredTx, desiredTy, false, false) || World.hasMountainRock?.(tile);
  if (!originBlocked) {
    return { layer: targetLayer, x: desiredX, y: desiredY };
  }

  // 若原点已被建筑/山岩占据，先试近邻螺旋空地 + 权威寻路找最近可达空地，绝不卡地形！
  for (let r = 1; r <= 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
        const cx = desiredTx + dx;
        const cy = desiredTy + dy;
        const ct = World.getTile?.(world, cx, cy, false);
        if (ct && !World.isTileBlocked?.(world, cx, cy, false, false) && !World.hasMountainRock?.(ct)) {
          return { layer: targetLayer, x: cx * TILE_SIZE + 16, y: cy * TILE_SIZE + 16 };
        }
      }
    }
  }

  const fallback = World.findReachableSpawn?.(world, {
    origin: { tx: world.spawnX ?? 44, ty: world.spawnY ?? 44 },
    target: { tx: desiredTx, ty: desiredTy },
    minTiles: 0,
    maxTiles: 12,
    clearanceRadius: 0,
    avoidRock: true,
    isHostile: false,
  });
  if (fallback && _isStrictFiniteNum(fallback.x) && _isStrictFiniteNum(fallback.y)) {
    return { layer: targetLayer, x: fallback.x, y: fallback.y };
  }

  const spX = (Number.isFinite(world.spawnX) ? world.spawnX : 44) * TILE_SIZE + 16;
  const spY = (Number.isFinite(world.spawnY) ? world.spawnY : 44) * TILE_SIZE + 16;
  return { layer: 'surface', x: spX, y: spY };
}

function _rollThreeBlessings(exp, rng) {
  const ownedCounts = Object.create(null);
  for (const id of (exp.blessings || [])) {
    if (VALID_BLESSING_SET.has(id)) {
      ownedCounts[id] = (ownedCounts[id] || 0) + 1;
    }
  }
  // 优先推荐本局未拾取的赐福，保证三张卡互不重复且局局都有新鲜构筑
  const unpicked = RIFT_BLESSING_IDS.filter((id) => !ownedCounts[id]);
  const stackable = RIFT_BLESSING_IDS.filter((id) => (ownedCounts[id] || 0) > 0 && (ownedCounts[id] || 0) < 3);

  const shuffle = (arr) => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  };

  const picked = [];
  for (const id of shuffle(unpicked)) {
    if (picked.length >= 3) break;
    picked.push(id);
  }
  if (picked.length < 3) {
    for (const id of shuffle(stackable)) {
      if (picked.length >= 3) break;
      if (!picked.includes(id)) picked.push(id);
    }
  }
  if (picked.length < 3) {
    for (const id of shuffle(RIFT_BLESSING_IDS)) {
      if (picked.length >= 3) break;
      if (!picked.includes(id)) picked.push(id);
    }
  }
  return picked.slice(0, 3);
}

// #23 联机秘境单一邀请发射器：开荒与「再刷一把」统一走此入口，完整携带 { runId, riftId, tier, wave, seed }
export function emitCoopRiftInvite(game, expOverride = null, opts = {}) {
  if (!game?.multiplayer?.connected) return false;
  const exp = expOverride || ensureExpeditionState(game);
  if (!exp || !exp.runId) return false;
  if (!opts.force && exp._inviteSentRunId === exp.runId) {
    return false;
  }
  exp._inviteSentRunId = exp.runId;
  const mp = _getMultiplayer(game);
  const safeTier = Math.max(1, Math.min(10, Math.floor(Number(exp.tier) || 1)));
  const safeWave = Math.max(1, Math.min(exp.maxWaves || MAX_WAVES_DEFAULT, Math.floor(Number(exp.wave) || 1)));
  const safeSeed = Math.round(Number(exp.seed ?? game.worlds?.surface?.seed ?? 2026));
  const payload = {
    runId: exp.runId,
    riftId: exp.runId,
    tier: safeTier,
    wave: safeWave,
    seed: safeSeed,
    hostName: game.player?.name || game.multiplayer?.nickname || '掌门',
  };
  if (typeof mp?.broadcastRiftInvite === 'function') {
    try {
      return !!mp.broadcastRiftInvite(game, safeTier, payload);
    } catch (_) {
      return false;
    }
  }
  if (typeof mp?.broadcastAction === 'function') {
    try {
      return !!mp.broadcastAction(game, 'rift_invite', payload);
    } catch (_) {
      return false;
    }
  }
  return false;
}

function _emitCoopWaveSync(game, exp, force = false) {
  if (!game?.multiplayer?.connected) return;
  const now = Date.now();
  if (!force && now - (exp._lastSyncAt || 0) < 450) return;
  exp._lastSyncAt = now;
  const alive = _getAliveRiftEnemies(game, exp);
  const mp = _getMultiplayer(game);
  const payload = {
    runId: exp.runId,
    riftId: exp.runId,
    tier: exp.tier,
    wave: exp.wave,
    maxWaves: exp.maxWaves,
    seed: Math.round(Number(exp.seed ?? game.worlds?.surface?.seed ?? 2026)),
    remaining: alive.length,
    state: exp.phase,
    bossHp: Math.max(0, Math.round(exp.bossHp || 0)),
    bossMaxHp: Math.max(0, Math.round(exp.bossMaxHp || 0)),
  };
  if (typeof mp?.broadcastRiftWaveSync === 'function') {
    try { mp.broadcastRiftWaveSync(game, payload); } catch (_) {}
  } else if (typeof mp?.broadcastAction === 'function') {
    try { mp.broadcastAction(game, 'rift_wave_sync', payload); } catch (_) {}
  }
}

// ---------------------------------------------------------------------
// 三、波次刷新与魔将 Boss 生成（安全可达环带，绝不刷在山岩里/主角脸上）
// ---------------------------------------------------------------------
function _buildWaveRoster(wave, tier) {
  const extra = Math.min(2, Math.max(0, Math.floor((tier - 1) / 2)));
  if (wave === 1) {
    const base = ['zombie', 'runner_zombie', 'zombie', 'shadow_fiend', 'runner_zombie'];
    for (let i = 0; i < extra; i++) base.push('shadow_fiend');
    return base;
  }
  if (wave === 2) {
    const base = ['raider', 'runner_zombie', 'shield_sentinel', 'volatile_golem', 'shadow_fiend', 'raider'];
    for (let i = 0; i < extra; i++) base.push('volatile_golem');
    return base;
  }
  if (wave === 3) {
    const base = ['shield_sentinel', 'qi_leech_priest', 'cave_golem', 'raider', 'volatile_golem', 'shadow_fiend', 'runner_zombie'];
    for (let i = 0; i < extra; i++) base.push('cave_golem');
    return base;
  }
  // 第 4 波：1 尊秘境魔将 Boss + 2 精英护卫
  const spec = _getTierSpec(tier);
  return [
    { typeId: spec.bossType, isRiftBoss: true, bossName: spec.bossName, bossHpOverride: spec.bossHpOverride },
    'shield_sentinel',
    'qi_leech_priest',
  ];
}

function _spawnWaveEnemies(game, exp, wave) {
  const world = game?.worlds?.surface;
  if (!world) return 0;
  const list = _getSurfaceEnemies(game);
  const spec = _getTierSpec(exp.tier);

  // 联机人数动态小幅缩放，保证单人爽快、多人过瘾不刮痧
  const remotePeers = game?.multiplayer?.connected && game.multiplayer.remotePlayers
    ? Object.keys(game.multiplayer.remotePlayers).length
    : 0;
  const coopScale = 1 + Math.min(3, remotePeers) * 0.30;
  const waveScale = spec.scale * (1 + (wave - 1) * 0.12) * coopScale;

  const center = exp.arenaCenter || _ensurePortalAnchor(game, exp) || {
    x: game.player?.x ?? 44 * TILE_SIZE + 16,
    y: game.player?.y ?? 44 * TILE_SIZE + 16,
  };
  const roster = _buildWaveRoster(wave, exp.tier);
  const runSeed = Math.round(Number(exp.seed ?? world.seed ?? 2026));
  const rng = _mulberry32(_hashSeed(`${exp.runId}_s${runSeed}_w${wave}_t${exp.tier}`));
  let spawned = 0;

  for (let i = 0; i < roster.length; i++) {
    const entry = roster[i];
    const isBossEntry = _isPlainObj(entry) && entry.isRiftBoss === true;
    const typeId = isBossEntry ? entry.typeId : String(entry);
    const angle = (Math.PI * 2 * i) / Math.max(1, roster.length) + (rng() - 0.5) * 0.35;
    const ringDist = isBossEntry ? 240 : (190 + rng() * 95);
    const rawTx = Math.floor((center.x + Math.cos(angle) * ringDist) / TILE_SIZE);
    const rawTy = Math.floor((center.y + Math.sin(angle) * ringDist) / TILE_SIZE);

    const spot = World.findReachableSpawn?.(world, {
      origin: { tx: Math.floor(center.x / TILE_SIZE), ty: Math.floor(center.y / TILE_SIZE) },
      target: { tx: rawTx, ty: rawTy },
      minTiles: 5,
      maxTiles: 12,
      clearanceRadius: isBossEntry ? 1 : 0,
      avoidRock: true,
      isHostile: true,
    });
    const sx = spot ? spot.x : (center.x + Math.cos(angle) * 210);
    const sy = spot ? spot.y : (center.y + Math.sin(angle) * 210);

    const detId = `rift_${exp.runId}_w${wave}_${i}`;
    const en = Entities.createEnemy(typeId, sx, sy, isBossEntry ? 1.0 : waveScale, {
      id: detId,
      netId: detId,
    });
    if (!en) continue;

    // #19 全部秘境敌怪与魔将显式标记 isRiftEnemy & skipWorldBossFlags，严禁写入永久世界 Boss 击杀标记！
    en.isRiftEnemy = true;
    en.skipWorldBossFlags = true;
    en.isWorldBoss = false;
    en.riftRunId = exp.runId;
    en.riftWave = wave;
    en.riftTier = exp.tier;
    en.aggro = true;
    en.ignoreBuildings = true;
    en.layer = 'surface';

    if (isBossEntry) {
      en.isBoss = true;
      en.riftBoss = true;
      en.isRiftBoss = true;
      en.name = entry.bossName || spec.bossName;
      const bossHp = Math.max(360, Math.round((entry.bossHpOverride || 560) * coopScale));
      en.hp = bossHp;
      en.maxHp = bossHp;
      en.dmg = Math.max(16, Math.round(en.dmg * Math.max(0.78, spec.scale * 0.85)));
      exp.bossSpawned = true;
      exp.bossId = en.id;
      exp.bossName = en.name;
      exp.bossHp = en.hp;
      exp.bossMaxHp = en.maxHp;
      exp.lastBossPos = { x: sx, y: sy };
    }

    list.push(en);
    spawned += 1;
    game.spawnParticles?.(sx, sy, isBossEntry ? '#c084fc' : '#38f9d7', isBossEntry ? 20 : 8);
  }

  exp.waveTotalEnemies = spawned;
  exp.waveKills = 0;
  _syncPacingMetrics(game, exp);

  if (wave >= exp.maxWaves) {
    game.addScreenShake?.(7);
    game.audio?.play?.('rift_portal') || game.audio?.play?.('gong');
    game.toast?.(`👹 第 ${wave}/${exp.maxWaves} 波：【${exp.bossName || spec.bossName}】降临！`, 'warn');
  } else {
    game.toast?.(`🌀 上古秘境第 ${wave}/${exp.maxWaves} 波来袭（${spawned} 敌）！`, 'good');
  }
  _emitCoopWaveSync(game, exp, true);
  return spawned;
}

// #20 延迟标记清场（用于伤害/死亡回调内部，绝不原位 splice 移位导致外层循环误删无关活怪！）
function _markRiftEnemiesForDespawn(game, exp, excludeEnemy = null) {
  const list = _getSurfaceEnemies(game);
  let marked = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (!e || e === excludeEnemy) continue;
    if (e._riftDespawnPending === true || e.isRiftEnemy === true || _isOwnedRiftEnemy(e, exp)) {
      e._riftDespawnPending = true;
      e._deathSettled = true;
      e.hp = 0;
      e.aggro = false;
      marked += 1;
    }
  }
  if (exp) exp._pendingDespawnSweep = true;
  return marked;
}

// 按对象标记安全过滤清理全部秘境敌怪（仅在非敌人遍历回调的安全时机调用，绝不误删非秘境活怪）
function _despawnRiftEnemies(game, exp) {
  const list = _getSurfaceEnemies(game);
  if (list.length === 0) {
    if (exp) exp._pendingDespawnSweep = false;
    return 0;
  }
  const keep = [];
  let removed = 0;
  for (let i = 0; i < list.length; i++) {
    const e = list[i];
    if (e && (e._riftDespawnPending === true || e.isRiftEnemy === true || _isOwnedRiftEnemy(e, exp))) {
      removed += 1;
    } else {
      keep.push(e);
    }
  }
  if (removed > 0) {
    list.length = 0;
    for (let i = 0; i < keep.length; i++) list.push(keep[i]);
  }
  if (exp) exp._pendingDespawnSweep = false;
  return removed;
}

// ---------------------------------------------------------------------
// 四、击杀第 4 波秘境魔将 · 聚宝大爆装（幂等防刷 + 必掉义体/改装/战车/灵石/灵钞）
// ---------------------------------------------------------------------
export function buildRiftBossLootTable(game, tier = 1, opts = {}) {
  const t = Math.max(1, Math.min(5, Math.floor(Number(tier) || 1)));
  const rng = _mulberry32(_hashSeed(`${opts.runId || 'loot'}_${t}_${game?.day || 1}_${game?.stats?.riftsCleared || 0}`));

  // 1) 必掉 1 枚赛博义体芯片（优先挑选玩家尚未持有的义体）
  const ownedBionics = new Set(Object.keys(game?.anatomy?.bionics || {}));
  const preferredBionics = BIONIC_LOOT_POOL.filter((id) => !ownedBionics.has(id) && !(Number(game?.inv?.[id]) > 0));
  const bionicPool = preferredBionics.length > 0 ? preferredBionics : BIONIC_LOOT_POOL;
  const bionicItem = bionicPool[Math.floor(rng() * bionicPool.length)] || BIONIC_LOOT_POOL[0];

  // 2) 必掉 1 枚武器改装件
  const modItem = WEAPON_MOD_LOOT_POOL[Math.floor(rng() * WEAPON_MOD_LOOT_POOL.length)] || WEAPON_MOD_LOOT_POOL[0];

  // 3) 必掉战车模块 + 纯化灵石 + 大量灵石币
  const vehItem = VEHICLE_LOOT_POOL[Math.floor(rng() * VEHICLE_LOOT_POOL.length)] || VEHICLE_LOOT_POOL[0];
  const vehQty = t >= 3 ? 2 : 1;
  const spiritStoneQty = 10 + t * 6 + (opts.speedBonus ? 6 : 0);
  const creditsQty = 240 + t * 140 + (opts.speedBonus ? 120 : 0);

  const drops = [
    [bionicItem, 1],
    [modItem, 1],
    [vehItem, vehQty],
    ['spirit_stone', spiritStoneQty],
    ['credits', creditsQty],
    ['chip', 2 + t],
  ];
  if (t >= 3) drops.push(['mech_core', 1]);
  if (t >= 4) drops.push(['void_crystal', 1]);

  return {
    bionicItem,
    modItem,
    vehItem,
    vehQty,
    spiritStoneQty,
    creditsQty,
    drops,
  };
}

function _resolveRiftPlayerId(game, explicitPlayerId = null) {
  if (typeof explicitPlayerId === 'string' && explicitPlayerId.trim()) {
    return explicitPlayerId.trim().slice(0, 48);
  }
  const mpId = game?.multiplayer?.playerId || game?.mp?.playerId || game?.mp?.peerId || '';
  if (typeof mpId === 'string' && mpId.trim()) return mpId.trim().slice(0, 48);
  return 'local';
}

// #24 统一 (runId, playerId) 秘境领奖幂等键与早退隔离（与 multiplayer.js 共享 _settledRiftLoot 防双份领奖）
export function getRiftSettlementKey(runId, playerId = 'local') {
  const rid = (typeof runId === 'string' && runId.trim()) ? runId.trim().slice(0, 64) : '';
  if (!rid) return '';
  const pid = (typeof playerId === 'string' && playerId.trim()) ? playerId.trim().slice(0, 48) : 'local';
  return `${rid}::${pid}`;
}

export function hasDepartedRiftRun(game, runId) {
  const rid = (typeof runId === 'string' && runId.trim()) ? runId.trim().slice(0, 64) : '';
  if (!rid || !game) return false;
  const exp = game.expeditions;
  if (exp?._departedRunIds instanceof Set && exp._departedRunIds.has(rid)) return true;
  const mp = game.multiplayer || game.mp || null;
  if (mp?._departedRifts instanceof Set && mp._departedRifts.has(rid)) return true;
  return false;
}

export function hasSettledRiftLoot(game, runId, playerId = null) {
  const rid = (typeof runId === 'string' && runId.trim()) ? runId.trim().slice(0, 64) : '';
  if (!rid || !game) return false;
  const pid = _resolveRiftPlayerId(game, playerId);
  const key = getRiftSettlementKey(rid, pid);
  const exp = game.expeditions;
  if (exp?._settledLootKeys instanceof Set && (exp._settledLootKeys.has(key) || exp._settledLootKeys.has(rid))) {
    return true;
  }
  if (Array.isArray(exp?.settledRunIds) && (exp.settledRunIds.includes(key) || exp.settledRunIds.includes(rid))) {
    return true;
  }
  const mp = game.multiplayer || game.mp || null;
  if (mp?._settledRiftLoot instanceof Set && (mp._settledRiftLoot.has(key) || mp._settledRiftLoot.has(rid))) {
    return true;
  }
  if (game._settledRiftLootKeys instanceof Set && (game._settledRiftLootKeys.has(key) || game._settledRiftLootKeys.has(rid))) {
    return true;
  }
  return false;
}

export function markRiftLootSettled(game, runId, playerId = null) {
  const rid = (typeof runId === 'string' && runId.trim()) ? runId.trim().slice(0, 64) : '';
  if (!rid || !game) return '';
  const exp = ensureExpeditionState(game);
  const pid = _resolveRiftPlayerId(game, playerId);
  const key = getRiftSettlementKey(rid, pid);
  if (!(exp._settledLootKeys instanceof Set)) exp._settledLootKeys = new Set();
  exp._settledLootKeys.add(key);
  exp._settledLootKeys.add(rid);
  if (!exp.settledRunIds.includes(rid)) {
    exp.settledRunIds.push(rid);
    if (exp.settledRunIds.length > 50) exp.settledRunIds.shift();
  }
  if (!(game._settledRiftLootKeys instanceof Set)) game._settledRiftLootKeys = new Set();
  game._settledRiftLootKeys.add(key);
  game._settledRiftLootKeys.add(rid);
  const mp = game.multiplayer || game.mp || null;
  if (mp && typeof mp === 'object') {
    if (!(mp._settledRiftLoot instanceof Set)) mp._settledRiftLoot = new Set();
    mp._settledRiftLoot.add(key);
    mp._settledRiftLoot.add(rid);
  }
  return key;
}

export function spawnRiftLootBurstForPlayer(game, tier = 1, x = null, y = null, opts = {}) {
  if (!game) return { ok: false, reason: 'no_game', drops: [] };
  const exp = ensureExpeditionState(game);
  const rawRunId = (typeof opts.runId === 'string' && opts.runId.trim())
    ? opts.runId.trim()
    : ((typeof opts.riftId === 'string' && opts.riftId.trim()) ? opts.riftId.trim() : '');
  const runId = rawRunId ? rawRunId.slice(0, 64) : '';
  const playerId = _resolveRiftPlayerId(game, opts.playerId);
  const settlementKey = runId ? getRiftSettlementKey(runId, playerId) : '';

  // #24 已提前离场/退秘境的参与者绝不可领取通关宝箱！
  if (runId && hasDepartedRiftRun(game, runId)) {
    return { ok: false, reason: 'departed_participant', runId, playerId, settlementKey, drops: [] };
  }
  // #24 统一按 (runId, playerId) 跨模块幂等去重，防止活跃客机既收 rift_boss_loot 又本地二次领奖！
  if (runId && hasSettledRiftLoot(game, runId, playerId)) {
    return { ok: false, reason: 'already_settled', alreadySettled: true, runId, playerId, settlementKey, drops: [] };
  }
  if (runId) {
    markRiftLootSettled(game, runId, playerId);
  }

  const bx = _isStrictFiniteNum(x) ? x : (game.player?.x ?? exp.arenaCenter?.x ?? 44 * TILE_SIZE + 16);
  const by = _isStrictFiniteNum(y) ? y : (game.player?.y ?? exp.arenaCenter?.y ?? 44 * TILE_SIZE + 16);
  const table = buildRiftBossLootTable(game, tier, { runId, speedBonus: !!opts.speedBonus });

  let orbs = [];
  if (typeof Entities.spawnLootBurst === 'function') {
    orbs = Entities.spawnLootBurst(game, bx, by, table.drops, {
      layer: 'surface', riftId: runId,
      maxOrbsPerEntry: 4,
      instantMagnet: false,
      silent: !!opts.silent,
    });
  } else {
    const mods = getExpeditionBlessingModifiers(game);
    const mult = mods.lootMult > 1 ? mods.lootMult : 1;
    for (const [itemId, qty] of table.drops) {
      const finalQty = Math.max(1, Math.round(qty * mult));
      if (typeof game.addItem === 'function') game.addItem(itemId, finalQty);
      else if (game.inv) game.inv[itemId] = (Number(game.inv[itemId]) || 0) + finalQty;
    }
  }

  game.effects?.push?.({ type: 'shockwave', x: bx, y: by, radius: 220, life: 0.9, maxLife: 0.9, color: '#fbbf24' });
  game.spawnParticles?.(bx, by, '#fbbf24', 36);
  game.spawnParticles?.(bx, by, '#c084fc', 24);
  game.spawnFloat?.(bx, by - 36, '灵物散落', '#fde047');

  return {
    ok: true,
    runId,
    playerId,
    settlementKey,
    table,
    orbsSpawned: orbs.length,
    drops: table.drops,
  };
}

function _completeRiftVictory(game, exp, bossPos = null, opts = {}) {
  if (!exp || exp.phase === 'victory') return false;
  // #24 若本机已提前离场退出该场秘境，严禁再触发本地通关结算与领奖
  if (exp.runId && hasDepartedRiftRun(game, exp.runId)) {
    exp.active = false;
    exp.phase = 'idle';
    return false;
  }
  const spec = _getTierSpec(exp.tier);
  const clearSec = Math.max(1, Math.round((exp.elapsed || 0) * 10) / 10);
  const speedBonus = clearSec <= (exp.parTime || PAR_CLEAR_SEC);

  // #20 清除第 4 波残余护卫：若处于敌人遍历/死亡回调中，必须延迟标记清理而非原位 splice，杜绝误删后续无关活怪！
  if (opts.deferEnemyDespawn) {
    _markRiftEnemiesForDespawn(game, exp, opts.killedEnemy || null);
  } else {
    _despawnRiftEnemies(game, exp);
  }

  const bx = bossPos?.x ?? exp.lastBossPos?.x ?? exp.arenaCenter?.x ?? game.player?.x ?? 44 * TILE_SIZE + 16;
  const by = bossPos?.y ?? exp.lastBossPos?.y ?? exp.arenaCenter?.y ?? game.player?.y ?? 44 * TILE_SIZE + 16;

  // #24 统一按 (runId, playerId) 幂等锁结算聚宝大爆装；若客机已通过联机 rift_boss_loot 领奖则绝不双发！
  const playerId = _resolveRiftPlayerId(game);
  const lootRes = spawnRiftLootBurstForPlayer(game, exp.tier, bx, by, {
    runId: exp.runId,
    playerId,
    speedBonus,
  });

  exp.active = false;
  exp.phase = 'victory';
  exp.pendingChoices = [];
  exp.bossHp = 0;
  if (!lootRes.alreadySettled) {
    exp.riftsCleared += 1;
    exp.highestTier = Math.max(exp.highestTier || 0, exp.tier);
    if (exp.bestClearSec === null || clearSec < exp.bestClearSec) {
      exp.bestClearSec = clearSec;
    }
    exp.lastBossLoot = lootRes.table || null;
  }
  exp.victoryLootGraceTimer = VICTORY_LOOT_GRACE_SEC;
  _syncPacingMetrics(game, exp, []);

  if (!lootRes.alreadySettled) {
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.riftsCleared = Math.max((Number(game.stats.riftsCleared) || 0) + 1, exp.riftsCleared);

    game.audio?.play?.('blessing_pick');
    game.audio?.play?.('gong');
    game.addScreenShake?.(9);
    game.unlockAchievement?.('ACH_RIFT_CONQUEROR');

    const bionicName = ITEMS?.[lootRes.table?.bionicItem]?.name || lootRes.table?.bionicItem || '赛博义体';
    const modName = ITEMS?.[lootRes.table?.modItem]?.name || lootRes.table?.modItem || '武器改装件';
    const speedTag = speedBonus ? ` ⚡极速通关(${Math.round(clearSec)}s)` : '';
    game.toast?.(`🏆 秘境大捷！击破【${exp.bossName || spec.bossName}】${speedTag} · 爆落 ${bionicName} + ${modName}！`, 'good');
    game.addLog?.(`🏆 上古秘境【${spec.name}】通关！累计通关 ${game.stats.riftsCleared} 次，爆落【${bionicName}】【${modName}】与大量灵石币。`, 'gold');

    // 联机广播全员独立宝箱（含规范 runId + riftId）
    if (game?.multiplayer?.connected) {
      const mp = _getMultiplayer(game);
      const lootMsg = {
        runId: exp.runId,
        riftId: exp.runId,
        tier: exp.tier,
        bossName: exp.bossName || spec.bossName,
        x: Math.round(bx),
        y: Math.round(by),
      };
      if (typeof mp?.broadcastRiftBossLoot === 'function') {
        try { mp.broadcastRiftBossLoot(game, lootMsg); } catch (_) {}
      } else if (typeof game.multiplayer?.broadcastRiftBossLoot === 'function') {
        try { game.multiplayer.broadcastRiftBossLoot(game, lootMsg); } catch (_) {}
      } else if (typeof mp?.broadcastAction === 'function') {
        try { mp.broadcastAction(game, 'rift_boss_loot', lootMsg); } catch (_) {}
      }
      _emitCoopWaveSync(game, exp, true);
      game.unlockAchievement?.('ACH_COOP_REVIVE');
    }
  }

  game.ui?.updateHud?.();
  return true;
}

function _onWaveCleared(game, exp, opts = {}) {
  if (!exp || !exp.active || exp.phase !== 'combat') return false;
  if (exp.wave >= exp.maxWaves) {
    return _completeRiftVictory(game, exp, exp.lastBossPos, opts);
  }
  const rng = _mulberry32(_hashSeed(`${exp.runId}_choice_w${exp.wave}_${exp.totalBlessingsPicked}`));
  exp.pendingChoices = _rollThreeBlessings(exp, rng);
  exp.phase = 'choosing_blessing';
  _syncPacingMetrics(game, exp, []);
  if (game.player) {
    game.player.invuln = Math.max(Number(game.player.invuln) || 0, 1.0);
  }
  game.audio?.play?.('achievement') || game.audio?.play?.('blessing_pick');
  game.toast?.(`✨ 第 ${exp.wave}/${exp.maxWaves} 波清剿完毕！请三选一【秘境赐福】！`, 'good');
  _emitCoopWaveSync(game, exp, true);
  game.ui?.updateHud?.();
  return true;
}

// ---------------------------------------------------------------------
// 五、公开核心 API
// ---------------------------------------------------------------------
export function ensureExpeditionState(game) {
  if (!game || typeof game !== 'object') return _createFreshState();
  if (!_isPlainObj(game.expeditions)) {
    game.expeditions = _createFreshState();
  }
  const st = game.expeditions;
  if (!_isStrictSafeInt(st.v) || st.v < 1) st.v = 1;
  if (typeof st.active !== 'boolean') st.active = false;
  if (typeof st.runId !== 'string') st.runId = '';
  if (!_isStrictSafeInt(st.runSeq) || st.runSeq < 1) st.runSeq = 1;
  if (!_isStrictSafeInt(st.tier) || st.tier < 1) st.tier = 1;
  if (!_isStrictSafeInt(st.wave) || st.wave < 0) st.wave = 0;
  if (!_isStrictSafeInt(st.maxWaves) || st.maxWaves < 1) st.maxWaves = MAX_WAVES_DEFAULT;
  if (typeof st.phase !== 'string' || !VALID_PHASES.has(st.phase)) st.phase = st.active ? 'combat' : 'idle';
  if (!_isStrictFiniteNum(st.elapsed) || st.elapsed < 0) st.elapsed = 0;
  if (!_isStrictFiniteNum(st.parTime) || st.parTime <= 0) st.parTime = PAR_CLEAR_SEC;
  if (!Array.isArray(st.blessings)) st.blessings = [];
  _syncBlessingAliases(st);
  if (!Array.isArray(st.pendingChoices)) st.pendingChoices = [];
  if (!_isStrictSafeInt(st.killsThisRun) || st.killsThisRun < 0) st.killsThisRun = 0;
  if (!_isStrictSafeInt(st.riftsCleared) || st.riftsCleared < 0) st.riftsCleared = 0;
  if (!_isStrictSafeInt(st.highestTier) || st.highestTier < 0) st.highestTier = 0;
  if (!_isStrictSafeInt(st.totalRiftKills) || st.totalRiftKills < 0) st.totalRiftKills = 0;
  if (!_isStrictSafeInt(st.totalBlessingsPicked) || st.totalBlessingsPicked < 0) st.totalBlessingsPicked = 0;
  if (!Array.isArray(st.settledRunIds)) st.settledRunIds = [];
  if (!(st._settledLootKeys instanceof Set)) {
    st._settledLootKeys = new Set(st.settledRunIds);
  }
  if (!(st._departedRunIds instanceof Set)) {
    st._departedRunIds = new Set();
  }
  if (!_isStrictFiniteNum(st.victoryLootGraceTimer) || st.victoryLootGraceTimer < 0) st.victoryLootGraceTimer = 0;
  // #21 非激活秘境且无胜利宽限计时器时，彻底清零残留赐福，杜绝临时赐福变永久！
  if (!st.active && !(st.phase === 'victory' && st.victoryLootGraceTimer > 0)) {
    if (st.blessings.length > 0 || st.activeBlessings.length > 0) {
      st.blessings = [];
      _syncBlessingAliases(st);
    }
    if (st.phase === 'victory') st.phase = 'idle';
  }
  if (!_isStrictSafeInt(st.waveTotalEnemies) || st.waveTotalEnemies < 0) st.waveTotalEnemies = 0;
  if (!_isStrictSafeInt(st.waveKills) || st.waveKills < 0) st.waveKills = 0;
  _syncPacingMetrics(game, st);
  if (game.worlds?.surface && !game.riftPortalPos) {
    _ensurePortalAnchor(game, st);
  }
  return st;
}

export function resetExpedition(game) {
  if (!game || typeof game !== 'object') return _createFreshState();
  if (game.expeditions) {
    _despawnRiftEnemies(game, game.expeditions);
  }
  game.expeditions = _createFreshState();
  return game.expeditions;
}

export function startRiftExpedition(game, tier = 1, opts = {}) {
  if (!game || !game.player || !game.worlds?.surface) {
    return { ok: false, reason: 'no_world', message: '世界尚未就绪' };
  }
  // #25 濒死/阵亡状态下严禁主动开启、重开或加入秘境自救（恢复仅归属正常救援或战败结算）
  if ((game.player.downed === true || !(Number(game.player.hp) > 0)) && !opts.allowWhileDowned) {
    game.toast?.('⚠️ 濒死重伤状态无法开启上古秘境，请等待救援或战败结算！', 'warn');
    return { ok: false, reason: 'player_downed', message: '濒死状态下无法开启秘境' };
  }
  if (game.activeLayer === 'siege' && !opts.force) {
    return { ok: false, reason: 'in_siege', message: '请先结束当前城防攻城战' };
  }
  const exp = ensureExpeditionState(game);
  if (exp.active && !opts.force) {
    return { ok: false, reason: 'already_active', message: '秘境试炼正在进行中' };
  }

  // 若已有旧局残余秘境敌怪则先彻底清理
  _despawnRiftEnemies(game, exp);

  const prevOrigin = (exp.active && _isPlainObj(exp.origin)) ? exp.origin : null;
  const safeOrigin = prevOrigin || {
    x: _isStrictFiniteNum(game.player.x) ? game.player.x : (game.worlds.surface.spawnX ?? 44) * TILE_SIZE + 16,
    y: _isStrictFiniteNum(game.player.y) ? game.player.y : (game.worlds.surface.spawnY ?? 44) * TILE_SIZE + 16,
    layer: VALID_ORIGIN_LAYERS.has(game.activeLayer) ? game.activeLayer : 'surface',
  };

  if (game.activeLayer !== 'surface') {
    game.activeLayer = 'surface';
  }

  const portal = _ensurePortalAnchor(game, exp);
  const center = (_isPlainObj(opts.center) && _isStrictFiniteNum(opts.center.x) && _isStrictFiniteNum(opts.center.y))
    ? { x: opts.center.x, y: opts.center.y }
    : (portal ? { x: portal.x, y: portal.y } : { x: game.player.x, y: game.player.y });

  // 若玩家距离传送阵较远则将其安全传至传送阵中心可达格
  if (!opts.keepPlayerPos) {
    const dist = Math.hypot((game.player.x || 0) - center.x, (game.player.y || 0) - center.y);
    if (dist > 160) {
      const safeLanding = _resolveSafeReturnTile(game, { x: center.x, y: center.y, layer: 'surface' });
      game.player.x = safeLanding.x;
      game.player.y = safeLanding.y;
    }
  }

  const clampedTier = Math.max(1, Math.min(5, Math.floor(Number(tier) || 1)));
  const startWave = Math.max(1, Math.min(MAX_WAVES_DEFAULT, Math.floor(Number(opts.wave) || 1)));
  const runSeed = Math.round(Number(opts.seed ?? game.worlds.surface.seed ?? 2026));
  const rawRunId = (typeof opts.runId === 'string' && opts.runId.trim())
    ? opts.runId.trim()
    : ((typeof opts.riftId === 'string' && opts.riftId.trim()) ? opts.riftId.trim() : '');
  const runId = rawRunId
    ? rawRunId.slice(0, 64)
    : `r${clampedTier}_${Date.now().toString(36)}_${exp.runSeq++}`;

  exp.active = true;
  exp.runId = runId;
  exp.seed = runSeed;
  exp.tier = clampedTier;
  exp.wave = startWave;
  exp.maxWaves = MAX_WAVES_DEFAULT;
  exp.phase = 'combat';
  exp.elapsed = 0;
  exp.parTime = PAR_CLEAR_SEC;
  exp.blessings = [];
  _syncBlessingAliases(exp);
  exp.pendingChoices = [];
  exp.origin = safeOrigin;
  exp.arenaCenter = { x: center.x, y: center.y };
  exp.killsThisRun = 0;
  exp.bossSpawned = false;
  exp.bossId = null;
  exp.bossName = '';
  exp.bossHp = 0;
  exp.bossMaxHp = 0;
  exp.lastBossPos = null;
  exp.lastBossLoot = null;
  exp.victoryLootGraceTimer = 0;
  exp._needsWaveRespawn = false;
  exp._pendingDespawnSweep = false;
  exp._inviteSentRunId = '';

  game.player.invuln = Math.max(Number(game.player.invuln) || 0, 1.0);

  game.effects?.push?.({ type: 'shockwave', x: center.x, y: center.y, radius: 180, life: 0.7, maxLife: 0.7, color: '#a855f7' });
  game.audio?.play?.('rift_portal');

  const spawnedCount = _spawnWaveEnemies(game, exp, startWave);

  // #23 统一经单一邀请发射器发送规范 { runId, riftId, tier, wave, seed }
  if (game?.multiplayer?.connected && !opts.skipCoopInvite) {
    emitCoopRiftInvite(game, exp);
  }

  game.ui?.updateHud?.();
  return {
    ok: true,
    runId,
    riftId: runId,
    tier: clampedTier,
    wave: startWave,
    seed: runSeed,
    maxWaves: exp.maxWaves,
    spawnedCount,
    state: exp,
  };
}

// #23 & #25 「再刷一把」统一入口（与开荒共用同一邀请协议，且严禁濒死自救）
export function rematchRiftExpedition(game, tier = null, opts = {}) {
  const exp = ensureExpeditionState(game);
  const nextTier = tier !== null && tier !== undefined ? tier : (exp.tier || 1);
  return startRiftExpedition(game, nextTier, { ...opts, force: true });
}

// #23 & #25 客机按房主规范邀请精确加入同一场次 { runId, tier, wave, seed }（绝不重开 T1 单人局）
export function joinCoopRiftFromInvite(game, invite, opts = {}) {
  if (!invite || typeof invite !== 'object') {
    return { ok: false, reason: 'invalid_invite', message: '无效的联机秘境邀请' };
  }
  const runId = (typeof invite.runId === 'string' && invite.runId.trim())
    ? invite.runId.trim().slice(0, 64)
    : ((typeof invite.riftId === 'string' && invite.riftId.trim()) ? invite.riftId.trim().slice(0, 64) : '');
  if (!runId) {
    return { ok: false, reason: 'missing_runId', message: '邀请缺少秘境场次编号' };
  }
  const tier = Math.max(1, Math.min(5, Math.floor(Number(invite.tier) || 1)));
  const wave = Math.max(1, Math.min(MAX_WAVES_DEFAULT, Math.floor(Number(invite.wave) || 1)));
  const seed = Number.isFinite(Number(invite.seed)) ? Math.round(Number(invite.seed)) : (game?.worlds?.surface?.seed ?? 2026);
  return startRiftExpedition(game, tier, {
    ...opts,
    runId,
    wave,
    seed,
    skipCoopInvite: true,
    force: true,
  });
}

export function chooseRiftBlessing(game, blessingId) {
  if (!game) return { ok: false, reason: 'no_game' };
  const exp = ensureExpeditionState(game);
  if (!exp.active) {
    return { ok: false, reason: 'not_active', message: '当前未处于秘境试炼中' };
  }
  const id = typeof blessingId === 'string' ? blessingId.trim() : (blessingId?.id || '');
  if (!id || !VALID_BLESSING_SET.has(id)) {
    return { ok: false, reason: 'invalid_blessing', message: '无效的秘境赐福' };
  }
  if (!Array.isArray(exp.pendingChoices) || exp.pendingChoices.length === 0) {
    return { ok: false, reason: 'no_pending_choices', message: '当前无待选赐福' };
  }
  if (!exp.pendingChoices.includes(id)) {
    return { ok: false, reason: 'choice_not_offered', message: '该赐福不在本次三选一列表内' };
  }

  exp.blessings.push(id);
  _syncBlessingAliases(exp);
  exp.totalBlessingsPicked += 1;
  exp.pendingChoices = [];

  const def = RIFT_BLESSING_DEFS[id];
  const stackCount = exp.blessings.filter((b) => b === id).length;

  // 立刻给予 1.2s 护体无敌，确保选完赐福切波绝不被偷袭
  if (game.player) {
    game.player.invuln = Math.max(Number(game.player.invuln) || 0, 1.2);
    if (id === 'vampiric_shield') {
      game.player.shield = Math.min((game.player.maxHp || 100) + 80, (Number(game.player.shield) || 0) + 35);
    }
  }

  game.audio?.play?.('blessing_pick');
  game.spawnParticles?.(game.player?.x ?? 0, game.player?.y ?? 0, def.color || '#fbbf24', 18);
  game.toast?.(`${def.icon} 获得赐福【${def.name}】${stackCount > 1 ? `×${stackCount}` : ''} · ${def.shortDesc}`, 'good');

  // 若正处于波间选卡态（当前波已清），立即推进并刷出下一波；若处于演示态仍有活敌，保持当前波立即生效
  const aliveNow = _getAliveRiftEnemies(game, exp);
  let spawnedCount = 0;
  if (exp.phase === 'choosing_blessing' || aliveNow.length === 0) {
    if (exp.wave < exp.maxWaves) {
      exp.wave += 1;
      exp.phase = 'combat';
      spawnedCount = _spawnWaveEnemies(game, exp, exp.wave);
    } else {
      _completeRiftVictory(game, exp, exp.lastBossPos);
    }
  } else {
    exp.phase = 'combat';
    _emitCoopWaveSync(game, exp, true);
  }

  game.ui?.updateHud?.();
  return {
    ok: true,
    blessingId: id,
    stacks: stackCount,
    wave: exp.wave,
    spawnedCount,
    modifiers: getExpeditionBlessingModifiers(game),
  };
}

export function onRiftEnemyKilled(game, enemy) {
  if (!game || !enemy) return false;
  const exp = game.expeditions;
  if (!exp || !exp.active) return false;
  if (!_isOwnedRiftEnemy(enemy, exp)) return false;

  const isBoss = enemy.riftBoss === true || enemy.isRiftBoss === true || enemy.id === exp.bossId || enemy.isBoss === true;
  // #19 秘境魔将死亡瞬间解除世界 Boss 标记，彻底阻断 entities.js 写入 game.bossesDefeated 抹除地底真晶龙！
  enemy.isRiftEnemy = true;
  enemy.skipWorldBossFlags = true;
  if (isBoss) {
    enemy.isRiftBoss = true;
    enemy.riftBoss = true;
    enemy._wasRiftBoss = true;
    enemy.isBoss = false;
    exp.lastBossPos = { x: enemy.x, y: enemy.y };
    exp.bossHp = 0;
  }

  if (!enemy._riftKillCounted) {
    enemy._riftKillCounted = true;
    exp.killsThisRun += 1;
    exp.totalRiftKills += 1;
    exp.waveKills = (Number(exp.waveKills) || 0) + 1;
  }

  if (exp.phase === 'combat') {
    if (exp.wave >= exp.maxWaves && isBoss) {
      // #20 延迟清场绝不在伤害/死亡回调内部原位 splice enemies 数组
      _completeRiftVictory(game, exp, { x: enemy.x, y: enemy.y }, { deferEnemyDespawn: true, killedEnemy: enemy });
      return true;
    }
    const alive = _getAliveRiftEnemies(game, exp).filter((e) => e !== enemy);
    _syncPacingMetrics(game, exp, alive);
    if (alive.length === 0) {
      _onWaveCleared(game, exp, { deferEnemyDespawn: true, killedEnemy: enemy });
      return true;
    }
    _emitCoopWaveSync(game, exp, false);
  }
  return true;
}

export function updateExpedition(game, dt) {
  if (!game || !(dt > 0) || game.paused) return;
  const exp = ensureExpeditionState(game);

  // #20 在安全帧边界清扫延迟标记的残余秘境敌怪（按对象标记精准过滤，绝不误删非秘境活怪）
  if (exp._pendingDespawnSweep) {
    _despawnRiftEnemies(game, exp);
  }

  // 通关后的聚宝磁吸宽限窗：保留本局赐福 20s 助玩家吸完满地爆装，到期自动归零
  if (!exp.active) {
    if (exp.phase === 'victory' && exp.victoryLootGraceTimer > 0) {
      exp.victoryLootGraceTimer = Math.max(0, exp.victoryLootGraceTimer - dt);
      if (exp.victoryLootGraceTimer <= 0) {
        exp.phase = 'idle';
        exp.blessings = [];
        _syncBlessingAliases(exp);
      }
    }
    _syncPacingMetrics(game, exp, []);
    return;
  }

  // 单人死亡或倒地耗尽 -> 安全撤离传回原点，绝不卡死
  const p = game.player;
  if (p && !p.downed && p.hp <= 0) {
    exitRiftExpedition(game, 'defeated');
    return;
  }

  // 若切出表世界则暂停推进，避免误判波次清空
  if (game.activeLayer !== 'surface') return;

  // 读档恢复战斗波若无残留活敌，先补刷当前波防空判跳过
  if (exp._needsWaveRespawn && exp.phase === 'combat') {
    exp._needsWaveRespawn = false;
    _spawnWaveEnemies(game, exp, Math.max(1, Math.min(exp.maxWaves, exp.wave || 1)));
    return;
  }

  // 波间三选一赐福态：严格暂停刷怪 + 持续护体，绝不偷袭！
  if (exp.phase === 'choosing_blessing' || (Array.isArray(exp.pendingChoices) && exp.pendingChoices.length > 0)) {
    if (p) {
      p.invuln = Math.max(Number(p.invuln) || 0, 0.25);
    }
    _syncPacingMetrics(game, exp, []);
    return;
  }

  exp.elapsed = Math.min(86400, (exp.elapsed || 0) + dt);

  const alive = _getAliveRiftEnemies(game, exp);
  _syncPacingMetrics(game, exp, alive);
  const center = exp.arenaCenter || _ensurePortalAnchor(game, exp);

  // 轻度拉回跑太远的秘境怪，防怪物卡出屏外软锁波次
  let bossAlive = null;
  for (let i = 0; i < alive.length; i++) {
    const e = alive[i];
    e.aggro = true;
    if (e.riftBoss || e.isRiftBoss || e.id === exp.bossId || (exp.wave >= exp.maxWaves && e.isBoss)) {
      bossAlive = e;
      exp.bossHp = Math.max(0, Math.round(e.hp));
      exp.bossMaxHp = Math.max(1, Math.round(e.maxHp || e.hp));
      exp.lastBossPos = { x: e.x, y: e.y };
    }
    if (center && Math.hypot(e.x - center.x, e.y - center.y) > 540) {
      const ang = Math.atan2(center.y - e.y, center.x - e.x);
      e.x += Math.cos(ang) * 140 * dt;
      e.y += Math.sin(ang) * 140 * dt;
    }
  }

  if (exp.phase === 'combat') {
    if (exp.wave >= exp.maxWaves && exp.bossSpawned && !bossAlive) {
      _completeRiftVictory(game, exp, exp.lastBossPos);
      return;
    }
    if (alive.length === 0) {
      _onWaveCleared(game, exp);
      return;
    }
    _emitCoopWaveSync(game, exp, false);
  }
}

export function exitRiftExpedition(game, reason = 'manual') {
  if (!game) return { ok: false, reason: 'no_game' };
  const isDefeatSettlement = reason === 'defeated' || reason === 'death';
  // #25 濒死状态下严禁通过手动撤离秘境白嫖回血自救（仅允许显式战败结算或正常队友救援）
  if (!isDefeatSettlement && game.player && (game.player.downed === true || !(Number(game.player.hp) > 0))) {
    game.toast?.('⚠️ 濒死重伤状态无法主动撤离秘境，请等待救援或战败结算！', 'warn');
    return { ok: false, reason: 'player_downed', message: '濒死状态下无法主动撤离秘境' };
  }

  const exp = ensureExpeditionState(game);
  const wasActive = exp.active || exp.phase === 'victory';
  const leavingRunId = (typeof exp.runId === 'string' && exp.runId.trim()) ? exp.runId.trim().slice(0, 64) : '';
  const isVictoryExtract = reason === 'victory' || reason === 'extract' || exp.phase === 'victory';
  const isEarlyDeparture = !isVictoryExtract && !!leavingRunId && (exp.active || exp.wave > 0 || exp.phase === 'combat' || exp.phase === 'choosing_blessing');

  // #24 玩家提前离场/退秘境时立刻登记早退并广播 rift_leave，确保早退参与者绝不领取通关宝箱！
  let departureBroadcast = false;
  if (isEarlyDeparture) {
    if (!(exp._departedRunIds instanceof Set)) exp._departedRunIds = new Set();
    exp._departedRunIds.add(leavingRunId);
    const mpState = game.multiplayer || game.mp || null;
    if (mpState && typeof mpState === 'object') {
      if (!(mpState._departedRifts instanceof Set)) mpState._departedRifts = new Set();
      mpState._departedRifts.add(leavingRunId);
      mpState._participatedRifts?.delete?.(leavingRunId);
      if (mpState._riftParticipantsByRun instanceof Map && mpState.playerId) {
        mpState._riftParticipantsByRun.get(leavingRunId)?.delete?.(mpState.playerId);
      }
      if (mpState.activeRiftSync && (mpState.activeRiftSync.runId === leavingRunId || mpState.activeRiftSync.riftId === leavingRunId)) {
        mpState.activeRiftSync = null;
      }
    }
    const mpMod = _getMultiplayer(game);
    if (typeof mpMod?.broadcastRiftLeave === 'function') {
      try { departureBroadcast = !!mpMod.broadcastRiftLeave(game, leavingRunId, reason); } catch (_) {}
    }
    if (!departureBroadcast && typeof game.multiplayer?.broadcastRiftLeave === 'function') {
      try { departureBroadcast = !!game.multiplayer.broadcastRiftLeave(game, leavingRunId, reason); } catch (_) {}
    }
    if (!departureBroadcast && game.multiplayer?.connected && typeof mpMod?.broadcastAction === 'function') {
      try {
        departureBroadcast = !!mpMod.broadcastAction(game, 'rift_leave', {
          runId: leavingRunId,
          riftId: leavingRunId,
          reason: String(reason || 'manual').slice(0, 32),
        });
      } catch (_) {}
    }
  }

  const clearedEnemies = _despawnRiftEnemies(game, exp);
  const safeDest = _resolveSafeReturnTile(game, exp.origin);
  if (isVictoryExtract && leavingRunId) {
    Entities.returnGroundCargo(game, safeDest, safeDest.layer, d => d.riftId === leavingRunId);
  }

  exp.active = false;
  exp.phase = 'idle';
  if (!isVictoryExtract) {
    exp.runId = '';
  }
  exp.wave = 0;
  exp.pendingChoices = [];
  exp.blessings = [];
  _syncBlessingAliases(exp);
  exp.bossSpawned = false;
  exp.bossId = null;
  exp.bossHp = 0;
  exp.bossMaxHp = 0;
  exp.waveTotalEnemies = 0;
  exp.waveKills = 0;
  exp.victoryLootGraceTimer = 0;
  exp._needsWaveRespawn = false;
  exp._pendingDespawnSweep = false;
  _syncPacingMetrics(game, exp, []);

  if (game.player) {
    if (isDefeatSettlement) {
      game.player.hp = Math.max(25, Math.round((game.player.maxHp || 100) * 0.45));
      game.player.downed = false;
      game.player.downedTimer = 0;
      game.player.invuln = Math.max(Number(game.player.invuln) || 0, 2.0);
    }
    game.player.vx = 0;
    game.player.vy = 0;
    game.activeLayer = safeDest.layer;
    game.player.x = safeDest.x;
    game.player.y = safeDest.y;
    if (game.camera) {
      game.camera.x = safeDest.x;
      game.camera.y = safeDest.y;
    }
  }

  if (wasActive) {
    if (reason === 'defeated' || reason === 'death') {
      game.toast?.('🌀 秘境护符发动！已安全传回表世界原点，修整后再战！', 'warn');
    } else if (reason === 'manual') {
      game.toast?.('🌀 已撤出上古秘境并安全返回表世界原点。', 'info');
    }
  }
  game.ui?.updateHud?.();

  return {
    ok: true,
    reason,
    returnedTo: safeDest,
    clearedEnemies,
    departedRunId: isEarlyDeparture ? leavingRunId : null,
    departureBroadcast,
  };
}

export function getExpeditionBlessingModifiers(game) {
  const counts = Object.create(null);
  for (const id of RIFT_BLESSING_IDS) counts[id] = 0;

  const exp = game?.expeditions;
  // #21 严格经由权威 isBlessingsActive(game) 判定临时赐福是否生效
  const activeForBuffs = isBlessingsActive(game);
  const activeList = [];

  if (activeForBuffs && Array.isArray(exp.blessings)) {
    for (const raw of exp.blessings) {
      const id = typeof raw === 'string' ? raw : raw?.id;
      if (id && VALID_BLESSING_SET.has(id)) {
        counts[id] = Math.min(5, (counts[id] || 0) + 1);
        activeList.push(id);
      }
    }
  }

  const cl = counts.chain_lightning;
  const tb = counts.triple_blade;
  const cn = counts.crit_nova;
  const vs = counts.vampiric_shield;
  const dm = counts.dash_mine;
  const fr = counts.frost_ring;
  const gf = counts.gale_fury;
  const tm = counts.treasure_magnet;

  const speedMult = gf > 0 ? Math.min(2.0, 1 + 0.25 * Math.min(3, gf)) : 1.0;
  const atkSpeedMult = gf > 0 ? Math.min(2.2, 1 + 0.25 * Math.min(3, gf)) : 1.0;
  const dashCdMult = gf > 0 ? Math.max(0.5, 1 - 0.22 * Math.min(2, gf)) : 1.0;
  const lootMult = tm > 0 ? Math.min(3.0, 1 + 1.0 * Math.min(2, tm)) : 1.0;
  const magnetMult = tm > 0 ? Math.min(3.0, 1 + 1.0 * Math.min(2, tm)) : 1.0;

  return {
    active: activeForBuffs,
    blessings: activeList,
    activeBlessings: activeList,
    counts: { ...counts },
    // 8 枚核心赐福层数（与 entities.js getSafeExpeditionBlessingMods 1:1 对齐）
    chain_lightning: cl,
    triple_blade: tb,
    crit_nova: cn,
    vampiric_shield: vs,
    dash_mine: dm,
    frost_ring: fr,
    gale_fury: gf,
    treasure_magnet: tm,
    // 驼峰快捷字段 + 数值参数
    chainLightning: cl,
    chainBounces: cl > 0 ? Math.min(6, 2 + cl) : 0,
    chainLightningBounces: cl > 0 ? Math.min(6, 2 + cl) : 0,
    chainLightningDmgRatio: cl > 0 ? Math.min(0.95, 0.55 + (cl - 1) * 0.12) : 0,
    tripleBlade: tb,
    extraProjectiles: tb > 0 ? Math.min(4, tb * 2) : 0,
    critNova: cn,
    critNovaRadius: cn > 0 ? (115 + (cn - 1) * 18) : 0,
    critNovaDmgRatio: cn > 0 ? (0.85 + (cn - 1) * 0.22) : 0,
    // #22 嗜血灵盾严格仅限击杀触发（vampiricKillOnly: true，命中不吸血不叠盾）
    vampiricShield: vs,
    vampiricKillOnly: true,
    vampiricHealOnHit: 0,
    vampiricShieldOnHit: 0,
    lifestealOnKill: vs > 0 ? (12 + (vs - 1) * 6) : 0,
    shieldOnKill: vs > 0 ? (18 + (vs - 1) * 8) : 0,
    dashMine: dm,
    dashMineDamage: dm > 0 ? (75 + (dm - 1) * 35) : 0,
    frostRing: fr,
    frostRingEveryHits: fr > 1 ? 3 : 4,
    frostRingRadius: fr > 0 ? (135 + (fr - 1) * 18) : 0,
    galeFury: gf,
    speedMult,
    moveSpeedMult: speedMult,
    atkSpeedMult,
    attackSpeedMult: atkSpeedMult,
    dashCdMult,
    treasureMagnet: tm,
    lootMult,
    magnetMult,
    magnetRadiusMult: magnetMult,
  };
}

// #22 嗜血灵盾权威结算入口：严格要求 isKill === true 并使用声明的 lifestealOnKill / shieldOnKill 数值
export function applyVampiricShieldOnKill(game, opts = {}) {
  if (!game || !game.player || opts?.isKill !== true || opts?.isChain === true) {
    return { triggered: false, healed: 0, shieldGained: 0 };
  }
  const p = game.player;
  if (p.downed === true || !(Number(p.hp) > 0)) {
    return { triggered: false, healed: 0, shieldGained: 0 };
  }
  const mods = getExpeditionBlessingModifiers(game);
  if (!mods.active || mods.vampiricShield <= 0) {
    return { triggered: false, healed: 0, shieldGained: 0 };
  }
  const healAmt = Math.max(0, Math.round(Number(mods.lifestealOnKill) || 0));
  const shieldAmt = Math.max(0, Math.round(Number(mods.shieldOnKill) || 0));
  const maxHp = Number(p.maxHp) || 120;
  const prevHp = Number(p.hp) || 0;
  p.hp = Math.min(maxHp, prevHp + healAmt);
  const healed = Math.max(0, Math.round(p.hp - prevHp));

  const shCap = Math.max(80, Math.round(maxHp * 0.65));
  const prevSh = Number(p.shield) || 0;
  p.shield = Math.min(shCap, prevSh + shieldAmt);
  p.shieldTimer = Math.max(Number(p.shieldTimer) || 0, 10.0);
  const shieldGained = Math.max(0, Math.round(p.shield - prevSh));

  game.spawnParticles?.(p.x, p.y - 6, '#f43f5e', 4);
  game.spawnParticles?.(p.x, p.y - 6, '#38f9d7', 3);
  return { triggered: true, healed, shieldGained, lifestealOnKill: healAmt, shieldOnKill: shieldAmt };
}

export function getExpeditionHudSummary(game) {
  const exp = ensureExpeditionState(game);
  const alive = exp.active ? _getAliveRiftEnemies(game, exp) : [];
  _syncPacingMetrics(game, exp, alive);
  const spec = _getTierSpec(exp.tier);
  const buffsOn = isBlessingsActive(game);
  return {
    active: exp.active,
    runId: exp.runId,
    seed: exp.seed || 2026,
    tier: exp.tier,
    tierName: spec.name,
    wave: exp.wave,
    maxWaves: exp.maxWaves,
    phase: exp.phase,
    remainingEnemies: alive.length,
    enemiesRemaining: alive.length,
    waveTotalEnemies: exp.waveTotalEnemies || 0,
    waveKills: exp.waveKills || 0,
    waveProgressPct: exp.waveProgressPct || 0,
    runProgressPct: exp.runProgressPct || 0,
    blessingsActive: buffsOn,
    blessings: buffsOn ? [...exp.blessings] : [],
    activeBlessings: buffsOn ? [...exp.blessings] : [],
    pendingChoices: exp.active ? [...exp.pendingChoices] : [],
    elapsed: exp.elapsedSec,
    elapsedSec: exp.elapsedSec,
    parTime: exp.parSec,
    parSec: exp.parSec,
    parRemainingSec: exp.parRemainingSec,
    speedBonusEligible: exp.speedBonusEligible,
    killsThisRun: exp.killsThisRun || 0,
    bossName: exp.bossName || '',
    bossHp: Math.max(0, Math.round(exp.bossHp || 0)),
    bossMaxHp: Math.max(0, Math.round(exp.bossMaxHp || 0)),
    riftsCleared: exp.riftsCleared || 0,
    highestTier: exp.highestTier || 0,
    bestClearSec: exp.bestClearSec,
  };
}

// ---------------------------------------------------------------------
// 六、Schema v5 持久化：serialize / validate / hydrate（原子防污 + 旧档兼容）
// ---------------------------------------------------------------------
export function serializeExpedition(game) {
  const exp = ensureExpeditionState(game);
  const keepActiveRun = exp.active === true;
  return {
    v: 1,
    active: keepActiveRun,
    runId: keepActiveRun ? String(exp.runId || '').slice(0, 64) : '',
    tier: Math.max(1, Math.min(10, Math.floor(Number(exp.tier) || 1))),
    wave: keepActiveRun ? Math.max(0, Math.min(10, Math.floor(Number(exp.wave) || 0))) : 0,
    maxWaves: Math.max(1, Math.min(10, Math.floor(Number(exp.maxWaves) || MAX_WAVES_DEFAULT))),
    // #21 非激活秘境存盘严格归零为 idle 并清空临时赐福，绝不让 20s 宽限赐福持久化为永久属性
    phase: keepActiveRun ? (VALID_PHASES.has(exp.phase) ? exp.phase : 'combat') : 'idle',
    elapsed: keepActiveRun ? Math.max(0, Math.min(86400, Math.round((Number(exp.elapsed) || 0) * 100) / 100)) : 0,
    blessings: keepActiveRun ? (exp.blessings || []).filter((id) => VALID_BLESSING_SET.has(id)).slice(0, 32) : [],
    pendingChoices: keepActiveRun ? (exp.pendingChoices || []).filter((id) => VALID_BLESSING_SET.has(id)).slice(0, 6) : [],
    origin: (_isPlainObj(exp.origin) && _isStrictFiniteNum(exp.origin.x) && _isStrictFiniteNum(exp.origin.y))
      ? {
          x: Math.round(exp.origin.x * 10) / 10,
          y: Math.round(exp.origin.y * 10) / 10,
          layer: VALID_ORIGIN_LAYERS.has(exp.origin.layer) ? exp.origin.layer : 'surface',
        }
      : null,
    arenaCenter: (_isPlainObj(exp.arenaCenter) && _isStrictFiniteNum(exp.arenaCenter.x) && _isStrictFiniteNum(exp.arenaCenter.y))
      ? {
          x: Math.round(exp.arenaCenter.x * 10) / 10,
          y: Math.round(exp.arenaCenter.y * 10) / 10,
        }
      : null,
    killsThisRun: Math.max(0, Math.floor(Number(exp.killsThisRun) || 0)),
    riftsCleared: Math.max(0, Math.floor(Number(exp.riftsCleared) || 0)),
    highestTier: Math.max(0, Math.min(10, Math.floor(Number(exp.highestTier) || 0))),
    totalRiftKills: Math.max(0, Math.floor(Number(exp.totalRiftKills) || 0)),
    totalBlessingsPicked: Math.max(0, Math.floor(Number(exp.totalBlessingsPicked) || 0)),
    bestClearSec: (_isStrictFiniteNum(exp.bestClearSec) && exp.bestClearSec >= 0)
      ? Math.min(86400, Math.round(exp.bestClearSec * 10) / 10)
      : null,
    settledRunIds: (exp.settledRunIds || [])
      .filter((s) => typeof s === 'string' && s.trim().length > 0)
      .map((s) => s.trim().slice(0, 64))
      .slice(-50),
  };
}

export function validateExpedition(raw) {
  if (raw === null || raw === undefined) {
    return { ok: true, isLegacy: true, sanitized: null, data: null };
  }
  if (!_isPlainObj(raw)) {
    return { ok: false, reason: 'expeditions_not_object' };
  }
  if (_hasForbiddenKeysDeep(raw)) {
    return { ok: false, reason: 'expeditions_forbidden_key' };
  }

  const out = {
    v: 1,
    active: false,
    runId: '',
    tier: 1,
    wave: 0,
    maxWaves: MAX_WAVES_DEFAULT,
    phase: 'idle',
    elapsed: 0,
    blessings: [],
    pendingChoices: [],
    origin: null,
    arenaCenter: null,
    killsThisRun: 0,
    riftsCleared: 0,
    highestTier: 0,
    totalRiftKills: 0,
    totalBlessingsPicked: 0,
    bestClearSec: null,
    settledRunIds: [],
  };

  if ('v' in raw && raw.v !== undefined) {
    if (!_isStrictSafeInt(raw.v) || raw.v < 1 || raw.v > 5) {
      return { ok: false, reason: 'expeditions_invalid_version' };
    }
    out.v = raw.v;
  }

  if ('active' in raw && raw.active !== undefined) {
    if (typeof raw.active !== 'boolean') {
      return { ok: false, reason: 'expeditions_invalid_active' };
    }
    out.active = raw.active;
  }

  if ('runId' in raw && raw.runId !== undefined) {
    if (typeof raw.runId !== 'string' || raw.runId.length > 64) {
      return { ok: false, reason: 'expeditions_invalid_runId' };
    }
    out.runId = raw.runId;
  }

  if ('tier' in raw && raw.tier !== undefined) {
    if (!_isStrictSafeInt(raw.tier) || raw.tier < 1 || raw.tier > 10) {
      return { ok: false, reason: 'expeditions_invalid_tier' };
    }
    out.tier = raw.tier;
  }

  if ('maxWaves' in raw && raw.maxWaves !== undefined) {
    if (!_isStrictSafeInt(raw.maxWaves) || raw.maxWaves < 1 || raw.maxWaves > 10) {
      return { ok: false, reason: 'expeditions_invalid_maxWaves' };
    }
    out.maxWaves = raw.maxWaves;
  }

  if ('wave' in raw && raw.wave !== undefined) {
    if (!_isStrictSafeInt(raw.wave) || raw.wave < 0 || raw.wave > out.maxWaves) {
      return { ok: false, reason: 'expeditions_invalid_wave' };
    }
    out.wave = raw.wave;
  }

  if ('phase' in raw && raw.phase !== undefined) {
    if (typeof raw.phase !== 'string' || !VALID_PHASES.has(raw.phase)) {
      return { ok: false, reason: 'expeditions_invalid_phase' };
    }
    out.phase = raw.phase;
  }

  if ('elapsed' in raw && raw.elapsed !== undefined) {
    if (!_isStrictFiniteNum(raw.elapsed) || raw.elapsed < 0 || raw.elapsed > 86400) {
      return { ok: false, reason: 'expeditions_invalid_elapsed' };
    }
    out.elapsed = raw.elapsed;
  }

  if ('blessings' in raw && raw.blessings !== undefined) {
    if (!Array.isArray(raw.blessings) || raw.blessings.length > 32) {
      return { ok: false, reason: 'expeditions_invalid_blessings' };
    }
    for (let i = 0; i < raw.blessings.length; i++) {
      const bid = raw.blessings[i];
      if (typeof bid !== 'string' || !VALID_BLESSING_SET.has(bid)) {
        return { ok: false, reason: `expeditions_invalid_blessing_${i}` };
      }
      out.blessings.push(bid);
    }
  }

  if ('pendingChoices' in raw && raw.pendingChoices !== undefined) {
    if (!Array.isArray(raw.pendingChoices) || raw.pendingChoices.length > 6) {
      return { ok: false, reason: 'expeditions_invalid_pendingChoices' };
    }
    for (let i = 0; i < raw.pendingChoices.length; i++) {
      const bid = raw.pendingChoices[i];
      if (typeof bid !== 'string' || !VALID_BLESSING_SET.has(bid)) {
        return { ok: false, reason: `expeditions_invalid_pendingChoice_${i}` };
      }
      out.pendingChoices.push(bid);
    }
  }

  if ('origin' in raw && raw.origin !== undefined && raw.origin !== null) {
    if (!_isPlainObj(raw.origin) || !_isStrictFiniteNum(raw.origin.x) || !_isStrictFiniteNum(raw.origin.y)) {
      return { ok: false, reason: 'expeditions_invalid_origin' };
    }
    if ('layer' in raw.origin && raw.origin.layer !== undefined) {
      if (typeof raw.origin.layer !== 'string' || !VALID_ORIGIN_LAYERS.has(raw.origin.layer)) {
        return { ok: false, reason: 'expeditions_invalid_origin_layer' };
      }
    }
    out.origin = {
      x: raw.origin.x,
      y: raw.origin.y,
      layer: raw.origin.layer || 'surface',
    };
  }

  if ('arenaCenter' in raw && raw.arenaCenter !== undefined && raw.arenaCenter !== null) {
    if (!_isPlainObj(raw.arenaCenter) || !_isStrictFiniteNum(raw.arenaCenter.x) || !_isStrictFiniteNum(raw.arenaCenter.y)) {
      return { ok: false, reason: 'expeditions_invalid_arenaCenter' };
    }
    out.arenaCenter = { x: raw.arenaCenter.x, y: raw.arenaCenter.y };
  }

  for (const [k, maxVal] of [
    ['killsThisRun', 1e9],
    ['riftsCleared', 1e9],
    ['highestTier', 10],
    ['totalRiftKills', 1e9],
    ['totalBlessingsPicked', 1e9],
  ]) {
    if (k in raw && raw[k] !== undefined) {
      if (!_isStrictSafeInt(raw[k]) || raw[k] < 0 || raw[k] > maxVal) {
        return { ok: false, reason: `expeditions_invalid_${k}` };
      }
      out[k] = raw[k];
    }
  }

  if ('bestClearSec' in raw && raw.bestClearSec !== undefined && raw.bestClearSec !== null) {
    if (!_isStrictFiniteNum(raw.bestClearSec) || raw.bestClearSec < 0 || raw.bestClearSec > 86400) {
      return { ok: false, reason: 'expeditions_invalid_bestClearSec' };
    }
    out.bestClearSec = raw.bestClearSec;
  }

  if ('settledRunIds' in raw && raw.settledRunIds !== undefined) {
    if (!Array.isArray(raw.settledRunIds) || raw.settledRunIds.length > 64) {
      return { ok: false, reason: 'expeditions_invalid_settledRunIds' };
    }
    const seen = new Set();
    for (let i = 0; i < raw.settledRunIds.length; i++) {
      const s = raw.settledRunIds[i];
      if (typeof s !== 'string' || s.length === 0 || s.length > 64) {
        return { ok: false, reason: `expeditions_invalid_settledRunId_${i}` };
      }
      if (!seen.has(s)) {
        seen.add(s);
        out.settledRunIds.push(s);
      }
    }
  }

  return { ok: true, isLegacy: false, sanitized: out, data: out };
}

export function hydrateExpedition(game, raw) {
  if (!game || typeof game !== 'object') {
    throw new Error('[LingShu Expeditions] hydrateExpedition requires a valid game instance');
  }
  const check = validateExpedition(raw);
  if (!check.ok) {
    throw new Error(`[LingShu Expeditions] Invalid expeditions save payload (${check.reason})`);
  }
  if (check.isLegacy) {
    game.expeditions = _createFreshState();
    _ensurePortalAnchor(game, game.expeditions);
    return { ok: true, isLegacy: true, state: game.expeditions };
  }

  const d = check.sanitized;
  const candidate = _createFreshState();
  candidate.v = d.v;
  candidate.active = d.active;
  candidate.runId = d.runId;
  candidate.tier = d.tier;
  candidate.wave = d.wave;
  candidate.maxWaves = d.maxWaves;
  candidate.phase = d.active ? (d.pendingChoices.length > 0 ? 'choosing_blessing' : 'combat') : 'idle';
  candidate.elapsed = d.active ? d.elapsed : 0;
  // #21 读档若非激活秘境态，立即清空残留赐福数组（含历史旧档在 victory 宽限期存盘残留的赐福！）
  candidate.blessings = d.active ? [...d.blessings] : [];
  _syncBlessingAliases(candidate);
  candidate.pendingChoices = d.active ? [...d.pendingChoices] : [];
  candidate.victoryLootGraceTimer = 0;
  candidate.origin = d.origin ? { ...d.origin } : null;
  candidate.arenaCenter = d.arenaCenter ? { ...d.arenaCenter } : null;
  candidate.killsThisRun = d.active ? d.killsThisRun : 0;
  candidate.riftsCleared = d.riftsCleared;
  candidate.highestTier = d.highestTier;
  candidate.totalRiftKills = d.totalRiftKills;
  candidate.totalBlessingsPicked = d.totalBlessingsPicked;
  candidate.bestClearSec = d.bestClearSec;
  candidate.settledRunIds = [...d.settledRunIds];
  candidate._settledLootKeys = new Set(d.settledRunIds);

  // 原子安装候选态
  game.expeditions = candidate;
  _ensurePortalAnchor(game, candidate);

  if (game.stats && typeof game.stats === 'object') {
    game.stats.riftsCleared = Math.max(Number(game.stats.riftsCleared) || 0, candidate.riftsCleared);
  }

  // 若存盘时正处于秘境战斗中，重绑幸存秘境敌怪标签；若敌怪已清空则标记下一帧补刷当前波
  if (candidate.active && candidate.phase === 'combat') {
    const list = _getSurfaceEnemies(game);
    let matched = 0;
    const prefix = candidate.runId ? `rift_${candidate.runId}_` : null;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e || e.hp <= 0) continue;
      if (e.isRiftEnemy || (prefix && typeof e.id === 'string' && e.id.startsWith(prefix))) {
        e.isRiftEnemy = true;
        e.skipWorldBossFlags = true;
        e.isWorldBoss = false;
        e.riftRunId = candidate.runId;
        e.riftWave = candidate.wave;
        e.aggro = true;
        e.ignoreBuildings = true;
        if (e.isBoss || e.riftBoss || e.isRiftBoss) {
          e.riftBoss = true;
          e.isRiftBoss = true;
          candidate.bossSpawned = true;
          candidate.bossId = e.id;
          candidate.bossName = e.name || _getTierSpec(candidate.tier).bossName;
          candidate.bossHp = Math.round(e.hp);
          candidate.bossMaxHp = Math.round(e.maxHp || e.hp);
        }
        matched += 1;
      }
    }
    if (matched === 0) {
      candidate._needsWaveRespawn = true;
    } else {
      const expectedRosterLen = _buildWaveRoster(candidate.wave || 1, candidate.tier).length;
      candidate.waveTotalEnemies = Math.max(matched, expectedRosterLen);
      candidate.waveKills = Math.max(0, candidate.waveTotalEnemies - matched);
    }
  }
  _syncPacingMetrics(game, candidate);

  return { ok: true, isLegacy: false, state: game.expeditions };
}

// 统一 Schema v5 简写别名
export const init = ensureExpeditionState;
export const tick = updateExpedition;
export const serialize = serializeExpedition;
export const validate = validateExpedition;
export const hydrate = hydrateExpedition;
export const reset = resetExpedition;
