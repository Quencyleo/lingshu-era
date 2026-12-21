// ============================================================================
//  《灵枢纪元》v3.0.0 — 宇宙舰队临凡 × 移山填海天基敕令引擎 (js/orbitalDescent.js)
//  纯原创仙侠 × 科幻深空巨构架构（零外部参考游戏名，非阻塞运行于表世界主循环）
//  - 遮天敌舰/友舰日蚀巨影 + 天穹极光裂变
//  - 敌舰碎岳天基光矛（3.5s 预警 → 夷平 2.5D 山脉）与蒸海轨炮（蒸干河湖）
//  - 周天护界星穹塔 / 护山大阵半空拦截联动（Formation.tryInterceptOrbitalStrike）
//  - 敌舰空投舱砸地刷精锐 + 我方九霄乾坤拒止巨炮对天反击 → 3×3 燃烧星舰坠骸
//  - 玩家主动「超越自然伟力」6 大天基/地脉敕令（移山/起峰/填海/开河/天基光矛/舰队临凡）
//  - Schema v5 完整 serialize / validate / hydrate / reset（100% 兼容 v2.8/v2.9 旧档）
// ============================================================================

import { TILE_SIZE } from './config.js';
import * as WorldMod from './world.js';
import * as TerrainOps from './terrainOps.js';
import * as Megastructures from './megastructures.js';
import * as Formation from './formation.js';
import * as Entities from './entities.js';
import { getOrbitalShipSpaceBonuses } from './spacebattle.js';

const TWO_PI = Math.PI * 2;
const SCHEMA_VERSION = 1;
const MAX_SHIPS = 12;
const MAX_STRIKES = 24;
const MAX_COUNTER_BEAMS = 16;
const MAX_DROP_PODS = 16;
const MAX_FALLING_WRECKS = 8;

const VALID_PHASES = new Set(['idle', 'approach', 'engagement', 'climax', 'aftermath']);
const VALID_FACTIONS = new Set(['enemy', 'ally']);
const VALID_SHIP_KINDS = new Set(['dreadnought', 'harvester', 'escort', 'orbital_flagship']);
const VALID_STRIKE_KINDS = new Set([
  'shatter_mountain',
  'reclaim_water',
  'raise_mountain',
  'carve_river',
  'orbital_lance',
]);
const VALID_STRIKE_STATES = new Set(['telegraph', 'firing', 'intercepted', 'fade']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON']);

export const ORBITAL_SHIP_TEMPLATES = Object.freeze({
  dreadnought: Object.freeze({
    kind: 'dreadnought',
    name: '星海灭世母舰 · 虚空穹主',
    hp: 3800,
    shield: 1400,
    shadowWidth: 560,
    shadowHeight: 220,
    speed: 34,
    altitude: 0.78,
    attackInterval: 11.5,
    dropPodInterval: 15.0,
    color: '#f43f5e',
    accentColor: '#c084fc',
  }),
  harvester: Object.freeze({
    kind: 'harvester',
    name: '裂岳蒸海工程母舰',
    hp: 2600,
    shield: 950,
    shadowWidth: 460,
    shadowHeight: 185,
    speed: 44,
    altitude: 0.70,
    attackInterval: 9.5,
    dropPodInterval: 18.0,
    color: '#fb923c',
    accentColor: '#f43f5e',
  }),
  escort: Object.freeze({
    kind: 'escort',
    name: '虚空先遣突击巡洋舰',
    hp: 1550,
    shield: 520,
    shadowWidth: 320,
    shadowHeight: 132,
    speed: 62,
    altitude: 0.62,
    attackInterval: 13.0,
    dropPodInterval: 12.0,
    color: '#e879f9',
    accentColor: '#fb7185',
  }),
  orbital_flagship: Object.freeze({
    kind: 'orbital_flagship',
    name: '太初巡天仙舰 · 护宗神舟',
    hp: 5200,
    shield: 2400,
    shadowWidth: 490,
    shadowHeight: 196,
    speed: 52,
    altitude: 0.68,
    attackInterval: 3.4,
    dropPodInterval: 999,
    color: '#38f9d7',
    accentColor: '#fde047',
  }),
});

export const TERRAFORMING_EDICTS = Object.freeze({
  move_mountain: Object.freeze({
    id: 'move_mountain',
    name: '移山碎岳',
    icon: '🏔️',
    strikeKind: 'shatter_mountain',
    desc: '降下天基碎岳光矛，永久夷平选定 3 格半径山脊为焦熔晶坑/地脉裂隙，并回收玄铁与灵石矿渣。',
    cost: Object.freeze({ spirit_stone: 6, credits: 120 }),
    cooldown: 12,
    radius: 3,
    requiresTarget: true,
    color: '#fb923c',
    unlockHint: '需竣工【地脉重塑天枢 (3×3)】或启用【巡天母舰】',
  }),
  raise_mountain: Object.freeze({
    id: 'raise_mountain',
    name: '拔地起峰',
    icon: '⛰️',
    strikeKind: 'raise_mountain',
    desc: '引动宗门地脉灵枢，在选定 2 格半径拔地起造天然山脊屏障（自动避让主殿与四关要道）。',
    cost: Object.freeze({ spirit_stone: 6, credits: 120 }),
    cooldown: 12,
    radius: 2,
    requiresTarget: true,
    color: '#34d399',
    unlockHint: '需竣工【地脉重塑天枢 (3×3)】或启用【巡天母舰】',
  }),
  fill_sea: Object.freeze({
    id: 'fill_sea',
    name: '蒸海填陆',
    icon: '🌊',
    strikeKind: 'reclaim_water',
    desc: '引导聚变天基轨炮瞬息蒸干选定 3 格半径水域，化作肥沃可建建筑的【填海灵土】。',
    cost: Object.freeze({ spirit_stone: 6, credits: 120 }),
    cooldown: 12,
    radius: 3,
    requiresTarget: true,
    color: '#38bdf8',
    unlockHint: '需竣工【地脉重塑天枢 (3×3)】或启用【巡天母舰】',
  }),
  carve_river: Object.freeze({
    id: 'carve_river',
    name: '引脉开河',
    icon: '💧',
    strikeKind: 'carve_river',
    desc: '以地脉天枢开凿选定 2 格半径灵泉水脉，构筑天然护宗水堑与灵田润泽水源。',
    cost: Object.freeze({ spirit_stone: 6, credits: 120 }),
    cooldown: 12,
    radius: 2,
    requiresTarget: true,
    color: '#22d3ee',
    unlockHint: '需竣工【地脉重塑天枢 (3×3)】或启用【巡天母舰】',
  }),
  orbital_lance: Object.freeze({
    id: 'orbital_lance',
    name: '天基光矛',
    icon: '☄️',
    strikeKind: 'orbital_lance',
    desc: '自近地轨道向选定 4 格半径倾泻炽金天基光矛，瞬间蒸发区域全部敌军与攻城器械（绝不伤己方建筑）。',
    cost: Object.freeze({ spirit_stone: 10, credits: 200 }),
    cooldown: 18,
    radius: 4,
    requiresTarget: true,
    color: '#fde047',
    unlockHint: '需竣工【九霄乾坤拒止巨炮】/【地脉重塑天枢】或启用【巡天母舰】',
  }),
  summon_fleet: Object.freeze({
    id: 'summon_fleet',
    name: '巡天舰队临凡',
    icon: '🛸',
    strikeKind: null,
    desc: '敕令我方【巡天仙舰】跃迁悬停大陆苍穹 60 秒，自动轰击高轨敌方母舰并精准清扫地表敌寇！',
    cost: Object.freeze({ spirit_stone: 15, credits: 350 }),
    cooldown: 45,
    radius: 0,
    requiresTarget: false,
    color: '#38f9d7',
    unlockHint: '需启用【巡天母舰】、竣工【地脉重塑天枢】或星图达到恒星系',
  }),
});

// ============================================================================
//  基础数学与安全辅助
// ============================================================================
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function safeNum(v, fallback = 0, lo = -1e9, hi = 1e9) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return clamp(n, lo, hi);
}

function safeInt(v, fallback = 0, lo = -1e7, hi = 1e7) {
  return Math.round(safeNum(v, fallback, lo, hi));
}

function safeStr(v, fallback = '', maxLen = 80) {
  if (typeof v !== 'string') return fallback;
  return v.slice(0, maxLen);
}

function isPlainObject(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function isStrictFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStrictNonNegNum(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isStrictNonNegInt(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

function isSafeJsonSubtree(v, depth = 0) {
  if (depth > 16) return false;
  if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'string') return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length; i++) {
      if (!isSafeJsonSubtree(v[i], depth + 1)) return false;
    }
    return true;
  }
  if (!isPlainObject(v)) return false;
  for (const k of Object.keys(v)) {
    if (DANGEROUS_KEYS.has(k)) return false;
    if (!isSafeJsonSubtree(v[k], depth + 1)) return false;
  }
  return true;
}

function hasDangerousOwnKeys(obj) {
  if (!obj || typeof obj !== 'object') return false;
  for (const k of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(k)) return true;
  }
  return false;
}

function tileToWorld(tx, ty) {
  const ts = Number(TILE_SIZE) || 32;
  return { x: tx * ts + ts * 0.5, y: ty * ts + ts * 0.5 };
}

function worldToTile(x, y) {
  const ts = Number(TILE_SIZE) || 32;
  return { tx: Math.floor(x / ts), ty: Math.floor(y / ts) };
}

function getTerrainOps(game) {
  return game?._terrainOps || TerrainOps;
}

function getSurfaceWorld(game) {
  return game?.worlds?.surface || null;
}

function getSurfaceEnemyList(game) {
  if (!game || typeof game !== 'object') return [];
  if (Array.isArray(game.enemies?.surface)) return game.enemies.surface;
  if (Array.isArray(game.enemies)) return game.enemies;
  if (!game.enemies || typeof game.enemies !== 'object') {
    game.enemies = { surface: [], cavern: [], siege: [] };
  }
  if (!Array.isArray(game.enemies.surface)) game.enemies.surface = [];
  return game.enemies.surface;
}

function getSectAnchorTile(game) {
  const w = getSurfaceWorld(game);
  if (w?._buildingCoords instanceof Set) {
    for (const key of w._buildingCoords) {
      const [tx, ty] = String(key).split(',').map(Number);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      const tile = WorldMod.getTile?.(w, tx, ty, false);
      const b = tile?.building;
      if (b && b.id === 'sect_palace' && !b.blueprint && !b.isBlueprint && !b.hostile && !(Number.isFinite(b.hp) && b.hp <= 0)) {
        return { tx, ty };
      }
    }
  }
  return {
    tx: Math.round(Number(w?.spawnX ?? 44)),
    ty: Math.round(Number(w?.spawnY ?? 44)),
  };
}

function playOrbitalSfx(game, preferred, fallback = 'boss', opts = undefined) {
  const audio = game?.audio;
  if (!audio || typeof audio.play !== 'function') return;
  const key = (typeof audio[`_s_${preferred}`] === 'function') ? preferred : fallback;
  try {
    audio.play(key, opts);
  } catch (_) {}
}

function applyCameraShake(game, amt) {
  if (!game || game.a11y?.noScreenShake) return;
  const v = Math.max(0, Number(amt) || 0);
  if (v <= 0) return;
  if (typeof game.addScreenShake === 'function') {
    game.addScreenShake(v);
  } else if (typeof game.shakeScreen === 'function') {
    game.shakeScreen(v);
  } else {
    game.screenShake = Math.max(Number(game.screenShake || 0), v);
    if (game.camera && typeof game.camera === 'object') {
      game.camera.shake = Math.max(Number(game.camera.shake || 0), v);
    }
  }
}

function unlockAchievementSafe(game, achId) {
  if (!achId) return;
  try {
    if (typeof game?.unlockAchievement === 'function') {
      game.unlockAchievement(achId);
    } else {
      game.stats = game.stats || {};
      game.stats.ach = game.stats.ach || {};
      game.stats.ach[achId] = true;
    }
    if (typeof window !== 'undefined') {
      window?.lingshuDesktop?.steam?.unlockAchievement?.(achId);
    }
  } catch (_) {}
}

// P1-10: 严格仅承认真正竣工且存活的多格巨构（commissioned === true && hp > 0，绝不把未竣工的施工 Stage 3 误判为已竣工！）
export function findCompletedMegastructures(game, kind = null) {
  const out = [];
  const seen = new Set();

  const pushIfMatch = (m) => {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return;
    if (m.destroyed || m.removed) return;
    const mKind = m.kind || m.type || m.blueprintId || m.id || '';
    if (kind && mKind !== kind) return;
    // 权威竣工判定：显式存在 commissioned 字段时必须严格为 true；仅当旧式 mock 省略 commissioned 字段时兼容 completed === true
    const hasCommissionedField = Object.prototype.hasOwnProperty.call(m, 'commissioned');
    const isDone = hasCommissionedField
      ? (m.commissioned === true)
      : (m.completed === true);
    if (!isDone) return;
    if (Number.isFinite(Number(m.hp)) && Number(m.hp) <= 0) return;
    const w = Math.max(1, Number(m.width ?? m.w ?? 3) || 3);
    const h = Math.max(1, Number(m.height ?? m.h ?? 3) || 3);
    const tx = Number.isFinite(Number(m.centerTx)) ? Number(m.centerTx)
      : Number.isFinite(Number(m.cx)) ? Number(m.cx)
      : Number.isFinite(Number(m.anchorTx)) ? Math.round(Number(m.anchorTx) + (w - 1) * 0.5)
      : Number.isFinite(Number(m.tx)) ? Math.round(Number(m.tx) + (w - 1) * 0.5)
      : Number.isFinite(Number(m.x)) ? Math.round(Number(m.x) + (w - 1) * 0.5)
      : null;
    const ty = Number.isFinite(Number(m.centerTy)) ? Number(m.centerTy)
      : Number.isFinite(Number(m.cy)) ? Number(m.cy)
      : Number.isFinite(Number(m.anchorTy)) ? Math.round(Number(m.anchorTy) + (h - 1) * 0.5)
      : Number.isFinite(Number(m.ty)) ? Math.round(Number(m.ty) + (h - 1) * 0.5)
      : Number.isFinite(Number(m.y)) ? Math.round(Number(m.y) + (h - 1) * 0.5)
      : null;
    if (tx === null || ty === null) return;
    const sig = `${mKind}:${tx},${ty}`;
    if (seen.has(sig)) return;
    seen.add(sig);
    out.push({
      id: m.id || m.uid || m.instanceId || sig,
      kind: mKind,
      tx,
      ty,
      stage: Math.max(3, Number(m.stage || 3)),
      commissioned: true,
      powered: m.powered !== false,
      raw: m,
    });
  };

  const mg = game?.megastructures;
  if (Array.isArray(mg)) {
    for (const m of mg) pushIfMatch(m);
  } else if (mg && typeof mg === 'object') {
    const arrCandidates = [mg.list, mg.structures, mg.instances, mg.items];
    for (const arr of arrCandidates) {
      if (Array.isArray(arr)) {
        for (const m of arr) pushIfMatch(m);
      }
    }
    if (mg.byId && typeof mg.byId === 'object') {
      for (const m of Object.values(mg.byId)) pushIfMatch(m);
    }
    for (const [k, v] of Object.entries(mg)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && (v.commissioned !== undefined || v.completed !== undefined)) {
        pushIfMatch({ kind: v.kind || v.type || k, ...v });
      }
    }
  }

  // 兜底检查表世界直接放置的巨构建筑标记（同样严格要求 commissioned === true，严拒施工中建筑）
  const world = getSurfaceWorld(game);
  if (world?._buildingCoords instanceof Set) {
    for (const key of world._buildingCoords) {
      const [tx, ty] = String(key).split(',').map(Number);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      const b = WorldMod.getTile?.(world, tx, ty, false)?.building;
      if (!b || b.blueprint || b.isBlueprint || b.hostile || (Number.isFinite(b.hp) && b.hp <= 0)) continue;
      const bId = b.id || b.type || '';
      if (kind && bId !== kind) continue;
      if (!kind && !['terraforming_nexus', 'orbital_railcannon', 'planetary_dome', 'rocket_starport'].includes(bId)) continue;
      if (b.commissioned !== true) continue;
      const sig = `${bId}:${tx},${ty}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      out.push({ id: sig, kind: bId, tx, ty, stage: 3, commissioned: true, powered: true, raw: b });
    }
  }
  return out;
}

function getGridDefensePowerRatio(game) {
  if (game?._devGodMode) return 1.0;
  const p = game?.power;
  if (!p || typeof p !== 'object') return 1.0;
  if (Number.isFinite(p.defenseRatio)) return clamp(p.defenseRatio, 0, 1);
  if (Number.isFinite(p.ratio)) return clamp(p.ratio, 0, 1);
  if (Number.isFinite(p.gen) && p.gen <= 0 && Number(p.use || 0) > 0) return 0;
  return 1.0;
}

function hasItemCost(game, cost) {
  if (!cost || game?._devGodMode) return true;
  const inv = game?.inv || {};
  for (const [id, qty] of Object.entries(cost)) {
    if (Number(inv[id] || 0) < Number(qty || 0)) return false;
  }
  return true;
}

function deductItemCost(game, cost) {
  if (!cost || game?._devGodMode) return;
  game.inv = game.inv || {};
  for (const [id, qty] of Object.entries(cost)) {
    const need = Math.max(0, Number(qty || 0));
    if (need <= 0) continue;
    if (typeof game.removeItem === 'function') {
      game.removeItem(id, need);
    } else {
      game.inv[id] = Math.max(0, Number(game.inv[id] || 0) - need);
    }
  }
}

function isEdictUnlocked(game, kind) {
  if (game?._devGodMode) return true;
  const hasNexus = findCompletedMegastructures(game, 'terraforming_nexus').length > 0;
  const hasRailcannon = findCompletedMegastructures(game, 'orbital_railcannon').length > 0;
  const shipMods = getOrbitalShipSpaceBonuses(game);
  const hasOrbitalShip = shipMods.active;
  const flagUnlocked = !!(
    game?.unlocks?.terraforming_edicts
    || game?.unlockedFeatures?.terraforming_edicts
    || (typeof game?.isUnlocked === 'function' && game.isUnlocked('terraforming_edicts'))
  );

  if (kind === 'orbital_lance') {
    return hasOrbitalShip || hasRailcannon || hasNexus || flagUnlocked;
  }
  if (kind === 'summon_fleet') {
    const maxScale = Number(game?.cosmos?.maxScale || 0);
    return hasOrbitalShip || hasNexus || maxScale >= 2 || flagUnlocked;
  }
  // move_mountain / raise_mountain / fill_sea / carve_river
  return hasNexus || hasOrbitalShip || flagUnlocked;
}

// ============================================================================
//  状态创建、查询与 HUD 摘要
// ============================================================================
export function createEmptyOrbitalDescentState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    active: false,
    encounterId: null,
    phase: 'idle',
    outcome: null,
    vanguardDefeated: false,
    elapsed: 0,
    severity: 1,
    auroraIntensity: 0,
    eclipseAlpha: 0,
    skyTint: '#38f9d7',
    ships: [],
    strikes: [],
    counterBeams: [],
    dropPods: [],
    fallingWrecks: [],
    edictCooldowns: {},
    stats: {
      encountersStarted: 0,
      encountersWon: 0,
      shipsDestroyed: 0,
      mountainsShattered: 0,
      mountainsRaised: 0,
      watersReclaimed: 0,
      riversCarved: 0,
      strikesIntercepted: 0,
      edictsCast: 0,
      wrecksSpawned: 0,
    },
    _nextStrikeCd: 3.5,
    _nextDropPodCd: 8.5,
    _nextRailcannonCd: 2.2,
    _nextAllySupportCd: 2.8,
    _nextId: 1,
    _prevAudioMood: null,
  };
}

export function ensureOrbitalDescentState(game) {
  if (!game || typeof game !== 'object') return createEmptyOrbitalDescentState();
  if (!game.orbitalDescent || typeof game.orbitalDescent !== 'object' || Array.isArray(game.orbitalDescent)) {
    game.orbitalDescent = createEmptyOrbitalDescentState();
  }
  const od = game.orbitalDescent;
  if (!Array.isArray(od.ships)) od.ships = [];
  if (!Array.isArray(od.strikes)) od.strikes = [];
  if (!Array.isArray(od.counterBeams)) od.counterBeams = [];
  if (!Array.isArray(od.dropPods)) od.dropPods = [];
  if (!Array.isArray(od.fallingWrecks)) od.fallingWrecks = [];
  if (!od.edictCooldowns || typeof od.edictCooldowns !== 'object' || Array.isArray(od.edictCooldowns)) {
    od.edictCooldowns = {};
  }
  if (!od.stats || typeof od.stats !== 'object' || Array.isArray(od.stats)) {
    od.stats = createEmptyOrbitalDescentState().stats;
  }
  return od;
}

export function getOrbitalDescentState(game) {
  return ensureOrbitalDescentState(game);
}

export function isOrbitalDescentActive(game) {
  const od = game?.orbitalDescent;
  if (!od || typeof od !== 'object') return false;
  return !!(
    od.active
    || (Array.isArray(od.ships) && od.ships.length > 0)
    || (Array.isArray(od.strikes) && od.strikes.length > 0)
    || (Array.isArray(od.counterBeams) && od.counterBeams.length > 0)
    || (Array.isArray(od.dropPods) && od.dropPods.length > 0)
    || (Array.isArray(od.fallingWrecks) && od.fallingWrecks.length > 0)
  );
}

export function getOrbitalDescentHudInfo(game) {
  const od = ensureOrbitalDescentState(game);
  const enemyShips = od.ships.filter((s) => s.faction === 'enemy' && s.hp > 0);
  const allyShips = od.ships.filter((s) => s.faction === 'ally' && s.hp > 0);
  const telegraphStrikes = od.strikes.filter((st) => st.state === 'telegraph');
  const railcannons = findCompletedMegastructures(game, 'orbital_railcannon').length;
  const domes = findCompletedMegastructures(game, 'planetary_dome').length;
  const totalEnemyHp = enemyShips.reduce((acc, s) => acc + Math.max(0, s.hp), 0);
  const totalEnemyMaxHp = enemyShips.reduce((acc, s) => acc + Math.max(1, s.maxHp), 0);
  const totalEnemyShield = enemyShips.reduce((acc, s) => acc + Math.max(0, s.shield), 0);
  const totalEnemyMaxShield = enemyShips.reduce((acc, s) => acc + Math.max(0, s.maxShield), 0);

  return {
    active: od.active || enemyShips.length > 0 || allyShips.length > 0,
    phase: od.phase,
    severity: od.severity,
    enemyShipCount: enemyShips.length,
    allyShipCount: allyShips.length,
    primaryEnemyName: enemyShips[0]?.name || '',
    totalEnemyHp: Math.ceil(totalEnemyHp),
    totalEnemyMaxHp: Math.ceil(totalEnemyMaxHp),
    totalEnemyShield: Math.ceil(totalEnemyShield),
    totalEnemyMaxShield: Math.ceil(totalEnemyMaxShield),
    incomingStrikes: telegraphStrikes.length,
    nextStrikeEta: telegraphStrikes.length > 0
      ? Number(Math.min(...telegraphStrikes.map((s) => s.timer)).toFixed(1))
      : 0,
    incomingDropPods: od.dropPods.length,
    fallingWrecks: od.fallingWrecks.length,
    railcannonCount: railcannons,
    domeCount: domes,
    auroraIntensity: od.auroraIntensity,
    eclipseAlpha: od.eclipseAlpha,
    stats: { ...od.stats },
  };
}

export function canCastTerraformingEdict(game, kind) {
  const def = TERRAFORMING_EDICTS[kind];
  if (!def) return { ok: false, reason: '未知天基敕令类型' };
  const od = ensureOrbitalDescentState(game);
  if (!isEdictUnlocked(game, kind)) {
    return { ok: false, reason: def.unlockHint || '尚未解锁该天基伟力' };
  }
  const cd = Math.max(0, Number(od.edictCooldowns[kind] || 0));
  if (cd > 0.05 && !game?._devGodMode) {
    return { ok: false, reason: `【${def.name}】充能冷却中（剩余 ${cd.toFixed(1)} 秒）`, cooldown: cd };
  }
  if (!hasItemCost(game, def.cost)) {
    return { ok: false, reason: `灵石或灵币不足，无法催动【${def.name}】` };
  }
  return { ok: true, def };
}

export function getTerraformingEdicts(game) {
  const od = ensureOrbitalDescentState(game);
  return Object.values(TERRAFORMING_EDICTS).map((def) => {
    const unlocked = isEdictUnlocked(game, def.id);
    const cd = Math.max(0, Number(od.edictCooldowns[def.id] || 0));
    const affordable = hasItemCost(game, def.cost);
    return {
      ...def,
      unlocked,
      cooldownRemaining: Number(cd.toFixed(1)),
      affordable,
      ready: unlocked && affordable && (cd <= 0.05 || !!game?._devGodMode),
    };
  });
}

// ============================================================================
//  轨道舰队临凡遭遇创建、目标选点与空投/反击逻辑
// ============================================================================
function nextEntityId(od, prefix) {
  const n = Math.max(1, Math.floor(Number(od._nextId || 1)));
  od._nextId = n + 1;
  return `${prefix}_${n}`;
}

function createOrbitalShip(od, kind, faction, tx, ty, severity = 1, customBonus = null) {
  const tpl = ORBITAL_SHIP_TEMPLATES[kind] || ORBITAL_SHIP_TEMPLATES.dreadnought;
  const pos = tileToWorld(tx, ty);
  const diffScale = faction === 'enemy' ? (1 + (Math.max(1, severity) - 1) * 0.42) : 1.0;
  const hpBonus = customBonus?.hullMult || 1.0;
  const shBonus = customBonus?.shieldMult || 1.0;
  const maxHp = Math.round(tpl.hp * diffScale * hpBonus);
  const maxShield = Math.round(tpl.shield * diffScale * shBonus);
  return {
    id: nextEntityId(od, 'ship'),
    faction,
    side: faction,
    hostile: faction === 'enemy',
    kind: tpl.kind,
    name: customBonus?.shipName || tpl.name,
    x: pos.x,
    y: pos.y,
    tx,
    ty,
    vx: faction === 'enemy' ? 22 : 28,
    vy: 6,
    angle: faction === 'enemy' ? Math.PI : 0,
    altitude: tpl.altitude,
    shadowWidth: tpl.shadowWidth,
    shadowHeight: tpl.shadowHeight,
    hp: maxHp,
    maxHp,
    shield: maxShield,
    maxShield,
    hitFlash: 0,
    shieldFlash: 0,
    chargeProgress: 0,
    attackCd: faction === 'enemy' ? 3.2 : 1.8,
    attackInterval: tpl.attackInterval,
    dropPodCd: tpl.dropPodInterval,
    dropPodInterval: tpl.dropPodInterval,
    orbitPhase: Math.random() * TWO_PI,
    orbitRadiusPx: faction === 'enemy' ? (360 + Math.random() * 190) : 280,
    life: faction === 'ally' ? 60 : 9999,
    maxLife: faction === 'ally' ? 60 : 9999,
    color: tpl.color,
    accentColor: tpl.accentColor,
  };
}

// 扫描表世界真实山脉或水域，供敌舰精准发动「碎岳天基光矛」与「蒸海轨炮」
function findRealTerrainTarget(game, wantKind, anchorTx, anchorTy) {
  const world = getSurfaceWorld(game);
  if (!world) return { tx: anchorTx + 14, ty: anchorTy - 8, kind: wantKind };

  const candidates = [];
  const minR = 8;
  const maxR = 26;
  for (let dy = -maxR; dy <= maxR; dy += 2) {
    for (let dx = -maxR; dx <= maxR; dx += 2) {
      const dist = Math.hypot(dx, dy);
      if (dist < minR || dist > maxR) continue;
      const tx = anchorTx + dx;
      const ty = anchorTy + dy;
      const tile = WorldMod.getTile?.(world, tx, ty, false);
      if (!tile) continue;
      if (wantKind === 'shatter_mountain') {
        if (WorldMod.hasMountainRock?.(tile)) {
          candidates.push({ tx, ty, score: Math.abs(dist - 15) });
        }
      } else if (wantKind === 'reclaim_water') {
        if (tile.ground === 'water') {
          candidates.push({ tx, ty, score: Math.abs(dist - 15) });
        }
      }
    }
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => a.score - b.score);
    const pick = candidates[Math.floor(Math.random() * Math.min(6, candidates.length))];
    return { tx: pick.tx, ty: pick.ty, kind: wantKind };
  }
  // 若目标地形暂未生成，优先自动切换另一类真实地形；仍无则落点于外围山海环带
  const altKind = wantKind === 'shatter_mountain' ? 'reclaim_water' : 'shatter_mountain';
  for (let dy = -maxR; dy <= maxR; dy += 3) {
    for (let dx = -maxR; dx <= maxR; dx += 3) {
      const dist = Math.hypot(dx, dy);
      if (dist < minR || dist > maxR) continue;
      const tx = anchorTx + dx;
      const ty = anchorTy + dy;
      const tile = WorldMod.getTile?.(world, tx, ty, false);
      if (!tile) continue;
      if ((altKind === 'shatter_mountain' && WorldMod.hasMountainRock?.(tile))
        || (altKind === 'reclaim_water' && tile.ground === 'water')) {
        return { tx, ty, kind: altKind };
      }
    }
  }
  const ang = Math.random() * TWO_PI;
  return {
    tx: Math.round(anchorTx + Math.cos(ang) * 15),
    ty: Math.round(anchorTy + Math.sin(ang) * 13),
    kind: wantKind,
  };
}

function findSafeDropOrCrashTile(game, anchorTx, anchorTy, minR = 11, maxR = 23) {
  const world = getSurfaceWorld(game);
  for (let attempt = 0; attempt < 28; attempt++) {
    const ang = (attempt / 28) * TWO_PI + Math.random() * 0.4;
    const r = minR + Math.random() * (maxR - minR);
    const tx = Math.round(anchorTx + Math.cos(ang) * r);
    const ty = Math.round(anchorTy + Math.sin(ang) * r);
    const tile = world ? WorldMod.getTile?.(world, tx, ty, false) : null;
    if (!tile) return { tx, ty };
    if (tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat') continue;
    if (WorldMod.hasMountainRock?.(tile)) continue;
    if (tile.building) continue;
    return { tx, ty };
  }
  return { tx: anchorTx + 14, ty: anchorTy + 8 };
}

export function startOrbitalDescent(game, options = {}) {
  if (!game || typeof game !== 'object') return { ok: false, reason: '无效游戏实例' };
  const od = ensureOrbitalDescentState(game);
  const anchor = getSectAnchorTile(game);
  const severity = clamp(Math.floor(Number(options.severity || (game.era >= 4 ? 3 : game.era >= 3 ? 2 : 1))), 1, 3);
  const shipCount = clamp(
    Math.floor(Number(options.shipCount ?? (severity >= 3 ? 3 : severity >= 2 ? 2 : 1))),
    1,
    4
  );

  // 保存先前的背景音乐曲风，以便击退敌舰后纯净恢复
  if (!od.active && !od._prevAudioMood) {
    const curMood = typeof game.audio?.getMood === 'function'
      ? game.audio.getMood()
      : (game._lastAudioMood || (game.activeLayer === 'cavern' ? 'cavern' : 'day'));
    od._prevAudioMood = curMood === 'cosmic_descent' ? 'day' : (curMood || 'day');
  }

  od.active = true;
  od.encounterId = nextEntityId(od, 'od');
  od.phase = 'approach';
  od.outcome = null;
  od.vanguardDefeated = false;
  od.elapsed = 0;
  od.severity = severity;
  od.skyTint = '#c084fc';
  od.auroraIntensity = Math.max(od.auroraIntensity, 0.35);
  od.eclipseAlpha = Math.max(od.eclipseAlpha, 0.16);
  od.stats.encountersStarted++;

  const roster = shipCount === 1
    ? ['dreadnought']
    : shipCount === 2
      ? ['dreadnought', 'harvester']
      : ['dreadnought', 'harvester', 'escort', 'escort'].slice(0, shipCount);

  const spawned = [];
  for (let i = 0; i < roster.length && od.ships.length < MAX_SHIPS; i++) {
    const ang = -Math.PI * 0.65 + i * 1.45;
    const tx = Math.round(anchor.tx + Math.cos(ang) * (14 + i * 3));
    const ty = Math.round(anchor.ty + Math.sin(ang) * (10 + i * 2));
    const ship = createOrbitalShip(od, roster[i], 'enemy', tx, ty, severity);
    ship.attackCd = Number.isFinite(Number(options.initialStrikeDelay))
      ? Math.max(0.5, Number(options.initialStrikeDelay) + i * 3.5)
      : (2.6 + i * 3.8);
    od.ships.push(ship);
    spawned.push(ship);
  }

  if (options.allySupport) {
    summonAlliedOrbitalShipInternal(game, od, anchor);
  }

  od._nextStrikeCd = Number.isFinite(Number(options.initialStrikeDelay))
    ? Math.max(0.5, Number(options.initialStrikeDelay))
    : 2.5;
  od._nextDropPodCd = 7.5;
  od._nextRailcannonCd = 2.0;

  // 切换天外临凡动态曲风（兼容未注册旧版 audio.js，回退 siege）并复位阶段为 1
  if (typeof game.audio?.setMood === 'function') {
    game.audio.setMood('cosmic_descent');
    const cur = typeof game.audio.getMood === 'function' ? game.audio.getMood() : 'cosmic_descent';
    if (cur !== 'cosmic_descent') game.audio.setMood('siege');
  }
  game.audio?.setBossPhase?.(1);
  playOrbitalSfx(game, 'orbital_charge', 'boss');
  playOrbitalSfx(game, 'gong', 'gong');
  applyCameraShake(game, 8);

  game.toast?.(
    `🛸 天穹撕裂！${spawned.length} 艘【星海巨舰】日蚀巨影笼罩大陆！敌舰正锁定山川河湖准备发动【碎岳光矛 / 蒸海轨炮】！`,
    'warn'
  );
  game.addLog?.(
    `🌌 天外临凡警报：${spawned.map((s) => s.name).join('、')}降临宗门上空！启动【周天护界星穹塔】拦截光矛，以【九霄乾坤拒止巨炮】击落敌舰！`,
    'bad'
  );

  return { ok: true, encounterId: od.encounterId, ships: spawned };
}

function summonAlliedOrbitalShipInternal(game, od, anchor) {
  const existing = od.ships.find((s) => s.faction === 'ally' && s.hp > 0);
  if (existing) {
    existing.life = existing.maxLife;
    existing.hp = existing.maxHp;
    existing.shield = existing.maxShield;
    return existing;
  }
  if (od.ships.length >= MAX_SHIPS) return null;
  const shipMods = getOrbitalShipSpaceBonuses(game);
  const ship = createOrbitalShip(
    od,
    'orbital_flagship',
    'ally',
    anchor.tx - 6,
    anchor.ty - 6,
    1,
    shipMods.active ? shipMods : { shipName: '太初巡天仙舰', hullMult: 1, shieldMult: 1 }
  );
  od.ships.push(ship);
  return ship;
}

export function triggerEnemyOrbitalStrike(game, kind = 'shatter_mountain', tx = null, ty = null, sourceShip = null) {
  const od = ensureOrbitalDescentState(game);
  if (od.strikes.length >= MAX_STRIKES) return null;
  const safeKind = (kind === 'reclaim_water' || kind === 'shatter_mountain' || kind === 'orbital_lance')
    ? kind
    : 'shatter_mountain';
  const anchor = getSectAnchorTile(game);
  let targetTx = Number.isFinite(Number(tx)) ? Math.round(Number(tx)) : null;
  let targetTy = Number.isFinite(Number(ty)) ? Math.round(Number(ty)) : null;
  let resolvedKind = safeKind;

  if (targetTx === null || targetTy === null) {
    const picked = findRealTerrainTarget(game, safeKind, anchor.tx, anchor.ty);
    targetTx = picked.tx;
    targetTy = picked.ty;
    resolvedKind = picked.kind;
  }

  const pos = tileToWorld(targetTx, targetTy);
  const radius = resolvedKind === 'reclaim_water' ? 3 : 3;
  const dmg = 160 + (od.severity - 1) * 55;
  const strike = {
    id: nextEntityId(od, 'strike'),
    kind: resolvedKind,
    faction: 'enemy',
    sourceShipId: sourceShip?.id || null,
    tx: targetTx,
    ty: targetTy,
    x: pos.x,
    y: pos.y,
    radius,
    radiusPx: radius * (Number(TILE_SIZE) || 32),
    dmg,
    state: 'telegraph',
    timer: 3.5,
    duration: 3.5,
    progress: 0,
    impactApplied: false,
    intercepted: false,
    interceptReason: '',
    color: resolvedKind === 'reclaim_water' ? '#38bdf8' : '#f43f5e',
    beamWidth: 58,
  };
  od.strikes.push(strike);
  playOrbitalSfx(game, 'orbital_charge', 'lightning', { volume: 0.85 });

  const label = resolvedKind === 'reclaim_water' ? '蒸海轨炮' : '碎岳天基光矛';
  game.toast?.(`⚠️ 轨道锁定！敌舰【${label}】3.5秒后轰击坐标 (${targetTx}, ${targetTy})！`, 'warn');
  return strike;
}

function tryInterceptEnemyStrike(game, strike) {
  // 1) 优先调用 formation.js 单源权威拦截接口（周天护界星穹塔 + 四关关楼 + 护山大阵联防）
  if (typeof Formation.tryInterceptOrbitalStrike === 'function') {
    try {
      const res = Formation.tryInterceptOrbitalStrike(game, strike.tx, strike.ty, strike.dmg);
      if (res === true || (res && typeof res === 'object' && res.intercepted)) {
        return {
          intercepted: true,
          reason: (typeof res === 'object' && res.reason) ? res.reason : '周天护界星穹塔与护山大阵联防拦截',
        };
      }
    } catch (_) {}
  }

  // 2) 若大阵外围或独立部署了已竣工充能的 3×3【周天护界星穹塔】，调用 megastructures.js 拦截补位
  if (typeof Megastructures.tryInterceptWithDome === 'function') {
    try {
      const mRes = Megastructures.tryInterceptWithDome(game, strike.tx, strike.ty, strike.dmg);
      if (mRes && mRes.intercepted) {
        return { intercepted: true, reason: '周天护界星穹塔天穹护盾半空拦截' };
      }
    } catch (_) {}
  }
  return { intercepted: false, reason: '' };
}

function executeTerrainOp(game, kind, tx, ty, radius) {
  const ops = getTerrainOps(game);
  let res = null;
  try {
    if (kind === 'shatter_mountain' && typeof ops?.shatterMountain === 'function') {
      res = ops.shatterMountain(game, tx, ty, radius);
    } else if (kind === 'raise_mountain' && typeof ops?.raiseMountain === 'function') {
      res = ops.raiseMountain(game, tx, ty, radius);
    } else if (kind === 'reclaim_water' && typeof ops?.reclaimWater === 'function') {
      res = ops.reclaimWater(game, tx, ty, radius);
    } else if (kind === 'carve_river' && typeof ops?.carveSpiritRiver === 'function') {
      res = ops.carveSpiritRiver(game, tx, ty, radius);
    } else {
      return { ok: false, reason: '地形改造模块未就绪', changedCount: 0 };
    }
  } catch (err) {
    return { ok: false, reason: err?.message || '地形改造异常回滚', changedCount: 0 };
  }

  if (res === false || (res && typeof res === 'object' && res.ok === false)) {
    return {
      ok: false,
      reason: (res && typeof res === 'object' && (res.reason || res.error)) || '目标区域受主殿或四关地脉保护，改造已安全取消',
      changedCount: 0,
      raw: res,
    };
  }
  const changedCount = typeof res === 'number'
    ? res
    : Number(res?.changedCount ?? res?.changed ?? res?.count ?? (Array.isArray(res?.modified) ? res.modified.length : 1));
  return { ok: true, changedCount: Math.max(0, changedCount), raw: res };
}

function applyOrbitalBlastDamage(game, strike) {
  const rPx = strike.radiusPx * 1.25;
  const r2 = rPx * rPx;

  if (strike.faction === 'ally') {
    // 玩家天基光矛仅蒸发敌对单位（绝不伤己方建筑与门人）
    let kills = 0;
    let hits = 0;
    const enemies = getSurfaceEnemyList(game);
    for (let i = enemies.length - 1; i >= 0; i--) {
      const en = enemies[i];
      if (!en || en.hp <= 0) continue;
      if (en.layer && en.layer !== 'surface') continue;
      const dx = en.x - strike.x;
      const dy = en.y - strike.y;
      if (dx * dx + dy * dy <= r2) {
        en.hp = Math.max(0, en.hp - strike.dmg);
        en.hitFlash = 0.25;
        hits++;
        if (en.hp <= 0) kills++;
      }
    }
    return { hits, kills };
  }

  // 敌舰天基打击：若在玩家附近，经过护山大阵分担后再结算，且尊重 DevConsole 无敌模式
  const p = game?.player;
  if (p && !game?._devGodMode && p.hp > 0 && game.activeLayer === 'surface') {
    const dx = p.x - strike.x;
    const dy = p.y - strike.y;
    if (dx * dx + dy * dy <= r2) {
      let rem = Math.round(strike.dmg * 0.35);
      if (typeof Formation.absorbFormationDamage === 'function') {
        try {
          const abs = Formation.absorbFormationDamage(game, p.x, p.y, rem, { originX: strike.x, originY: strike.y }, { targetType: 'player' });
          if (typeof abs === 'number') rem = abs;
          else if (abs && typeof abs === 'object' && Number.isFinite(abs.remainingDamage)) rem = abs.remainingDamage;
        } catch (_) {}
      }
      if (rem > 0) {
        p.hp = Math.max(1, p.hp - rem);
      }
    }
  }
  return { hits: 0, kills: 0 };
}

function resolveStrikeImpact(game, od, strike) {
  if (strike.impactApplied) return;
  strike.impactApplied = true;

  if (strike.faction === 'enemy') {
    const intercept = tryInterceptEnemyStrike(game, strike);
    if (intercept.intercepted) {
      strike.state = 'intercepted';
      strike.timer = 1.1;
      strike.duration = 1.1;
      strike.progress = 0;
      strike.intercepted = true;
      strike.interceptReason = intercept.reason;
      od.stats.strikesIntercepted++;
      playOrbitalSfx(game, 'shield_hit', 'lightning');
      game.toast?.(`🛡️ ${intercept.reason}！敌舰天基光矛在半空轰然瓦解，山川毫发无损！`, 'good');
      return;
    }
  }

  strike.state = 'firing';
  strike.timer = 1.35;
  strike.duration = 1.35;
  strike.progress = 0;

  if (strike.kind === 'shatter_mountain' || strike.kind === 'reclaim_water' || strike.kind === 'raise_mountain' || strike.kind === 'carve_river') {
    const opRes = executeTerrainOp(game, strike.kind, strike.tx, strike.ty, strike.radius);
    if (opRes.ok) {
      if (strike.kind === 'shatter_mountain') od.stats.mountainsShattered++;
      else if (strike.kind === 'reclaim_water') od.stats.watersReclaimed++;
      else if (strike.kind === 'raise_mountain') od.stats.mountainsRaised++;
      else if (strike.kind === 'carve_river') od.stats.riversCarved++;
    }
  }

  applyOrbitalBlastDamage(game, strike);
  playOrbitalSfx(game, 'orbital_lance_impact', 'orbital');
  playOrbitalSfx(game, 'terraforming_quake', 'meteor', { volume: 0.78 });
  applyCameraShake(game, 12);

  if (strike.faction === 'enemy') {
    const verb = strike.kind === 'reclaim_water' ? '蒸干河湖化作焦土' : '夷平山脉化作焦熔晶坑';
    game.addLog?.(`☄️ 敌舰天基光矛轰击 (${strike.tx}, ${strike.ty})，${verb}！`, 'bad');
  }
}

function spawnEnemyDropPod(game, od, ship) {
  if (od.dropPods.length >= MAX_DROP_PODS) return null;
  const anchor = getSectAnchorTile(game);
  const spot = findSafeDropOrCrashTile(game, anchor.tx, anchor.ty, 10, 22);
  const pos = tileToWorld(spot.tx, spot.ty);
  const pod = {
    id: nextEntityId(od, 'pod'),
    sourceShipId: ship?.id || null,
    tx: spot.tx,
    ty: spot.ty,
    x: pos.x,
    y: pos.y,
    timer: 3.2,
    duration: 3.2,
    progress: 0,
    squadSize: clamp(2 + Math.floor(od.severity * 0.7), 2, 4),
    color: '#fb923c',
  };
  od.dropPods.push(pod);
  playOrbitalSfx(game, 'orbital_charge', 'dash', { volume: 0.65 });
  game.toast?.(`☄️ 敌方空投舱锁定外围 (${spot.tx}, ${spot.ty})，3.2 秒后强袭着陆！`, 'warn');
  return pod;
}

function resolveDropPodImpact(game, od, pod) {
  playOrbitalSfx(game, 'drop_pod_boom', 'cannon');
  applyCameraShake(game, 7);

  const enemyList = getSurfaceEnemyList(game);
  // 控场上限：防止低端机同屏敌怪过多
  if (enemyList.length >= 65) return;

  const pool = ['raider', 'shield_sentinel', 'volatile_golem', 'shadow_splitter'];
  const scale = 1.05 + (od.severity - 1) * 0.25 + Number(game.era || 0) * 0.08;
  for (let i = 0; i < pod.squadSize; i++) {
    const ang = (i / Math.max(1, pod.squadSize)) * TWO_PI;
    const ex = pod.x + Math.cos(ang) * 28;
    const ey = pod.y + Math.sin(ang) * 28;
    const kind = pool[(i + od.stats.encountersStarted) % pool.length];
    let enemy = null;
    if (typeof Entities.createEnemy === 'function') {
      enemy = Entities.createEnemy(kind, ex, ey, scale);
    } else {
      enemy = {
        id: nextEntityId(od, 'pod_en'),
        typeId: kind,
        name: '星海空降精锐',
        x: ex,
        y: ey,
        hp: Math.round(140 * scale),
        maxHp: Math.round(140 * scale),
        dmg: Math.round(22 * scale),
        speed: 96,
      };
    }
    if (enemy) {
      enemy.layer = 'surface';
      enemy.aggro = true;
      enemy._fromOrbitalPod = true;
      enemyList.push(enemy);
    }
  }
  game.addLog?.(`💥 敌方星际空投舱砸落 (${pod.tx}, ${pod.ty})，涌出 ${pod.squadSize} 名天外先遣精锐！`, 'bad');
}

export function damageOrbitalShip(game, shipId, rawDmg, source = 'railcannon') {
  const od = ensureOrbitalDescentState(game);
  const idx = od.ships.findIndex((s) => s.id === shipId);
  if (idx === -1) return { ok: false, destroyed: false };
  const ship = od.ships[idx];
  const dmg = Math.max(1, Math.round(Number(rawDmg) || 0));

  let rem = dmg;
  if (ship.shield > 0) {
    const shAbsorb = Math.min(ship.shield, rem);
    ship.shield -= shAbsorb;
    rem -= shAbsorb;
    ship.shieldFlash = 0.45;
  }
  if (rem > 0) {
    ship.hp = Math.max(0, ship.hp - rem);
    ship.hitFlash = 0.35;
  }

  if (ship.hp <= 0) {
    od.ships.splice(idx, 1);
    if (ship.faction === 'enemy') {
      onEnemyOrbitalShipDestroyed(game, od, ship, source);
    }
    return { ok: true, destroyed: true, ship };
  }
  return { ok: true, destroyed: false, hp: ship.hp, shield: ship.shield };
}

function onEnemyOrbitalShipDestroyed(game, od, ship, source) {
  od.stats.shipsDestroyed++;
  game.stats = game.stats || {};
  game.stats.orbitalShipsDowned = (game.stats.orbitalShipsDowned || 0) + 1;

  // 选定安全坠落点，触发燃烧的 3×3 星舰坠骸砸落大陆！
  const anchor = getSectAnchorTile(game);
  const crash = findSafeDropOrCrashTile(game, anchor.tx, anchor.ty, 12, 24);
  const pos = tileToWorld(crash.tx, crash.ty);
  if (od.fallingWrecks.length < MAX_FALLING_WRECKS) {
    od.fallingWrecks.push({
      id: nextEntityId(od, 'wreck'),
      shipName: ship.name,
      tx: crash.tx,
      ty: crash.ty,
      x: pos.x,
      y: pos.y,
      startX: ship.x,
      startY: ship.y - 260,
      timer: 1.85,
      duration: 1.85,
      progress: 0,
      stamped: false,
    });
  }

  // 缴获高轨科技战利品 + 解锁轨道巡天母舰与移山填海敕令进度
  const credits = 420 * od.severity;
  const science = 160 * od.severity;
  const voidCrystals = Math.max(1, od.severity);
  const mechCores = Math.max(1, od.severity);
  game.addItem?.('credits', credits);
  game.addItem?.('science', science);
  game.addItem?.('void_crystal', voidCrystals);
  game.addItem?.('mech_core', mechCores);
  if (game.unlocks && typeof game.unlocks === 'object') {
    game.unlocks.orbital_ship = true;
    game.unlocks.terraforming_edicts = true;
  }

  playOrbitalSfx(game, 'orbital_lance_impact', 'supernova');
  playOrbitalSfx(game, 'gong', 'gong');
  applyCameraShake(game, 14);

  const viaTxt = source === 'ally_fleet' ? '巡天仙舰' : source === 'edict' ? '天基光矛' : '九霄乾坤拒止巨炮';
  game.toast?.(
    `💥 【${viaTxt}】一炮洞穿【${ship.name}】！燃烧的 3×3 星舰残骸正坠向 (${crash.tx}, ${crash.ty})！（+${credits}灵币 +${science}科研 +${voidCrystals}虚空结晶）`,
    'good'
  );
  game.addLog?.(
    `🏆 击落高轨巨舰：【${ship.name}】遭【${viaTxt}】击毁坠落大陆，残骸可派遣门人采掘稀有星舰组件！`,
    'gold'
  );
}

function resolveFallingWreckImpact(game, od, wreck) {
  if (wreck.stamped) return;
  wreck.stamped = true;
  let stampedOk = false;
  let finalTx = wreck.tx;
  let finalTy = wreck.ty;

  // P1-05: 强制统一走 Megastructures.spawnCrashWreck 原子创建 3×3 占位与可拆解坠骸台账（绝不绕过留死块！）
  if (typeof Megastructures.spawnCrashWreck === 'function') {
    try {
      let mr = Megastructures.spawnCrashWreck(game, wreck.tx, wreck.ty, { shipName: wreck.shipName, silent: true });
      if ((!mr || mr.ok === false) && typeof TerrainOps.findSafeFootprintSite === 'function') {
        const w = getSurfaceWorld(game);
        const alt = w ? TerrainOps.findSafeFootprintSite(w, wreck.tx, wreck.ty, 3, 3, { clearRock: true, clearResources: true }) : null;
        if (alt && Number.isFinite(alt.anchorTx) && Number.isFinite(alt.anchorTy)) {
          mr = Megastructures.spawnCrashWreck(game, alt.anchorTx + 1, alt.anchorTy + 1, { shipName: wreck.shipName, silent: true });
        }
      }
      if (mr && mr.ok !== false) {
        stampedOk = true;
        if (mr.wreck && Number.isFinite(mr.wreck.anchorTx) && Number.isFinite(mr.wreck.anchorTy)) {
          finalTx = mr.wreck.anchorTx + 1;
          finalTy = mr.wreck.anchorTy + 1;
        }
      }
    } catch (_) {}
  }

  if (stampedOk) {
    od.stats.wrecksSpawned++;
  }
  playOrbitalSfx(game, 'drop_pod_boom', 'meteor');
  playOrbitalSfx(game, 'terraforming_quake', 'cannon');
  applyCameraShake(game, 13);
  game.toast?.(`🔥 【${wreck.shipName}】3×3 星舰坠骸已砸落大陆 (${finalTx}, ${finalTy})，快去采掘星舰组件！`, 'good');
}

// 供 megastructures.js fireOrbitalRailcannon 回调的精确对接接口
export function applyRailcannonHit(game, payload = {}) {
  const od = ensureOrbitalDescentState(game);
  const enemyShips = od.ships.filter((s) => s.faction === 'enemy' && s.hp > 0);
  if (enemyShips.length === 0) {
    return { ok: false, reason: 'no_enemy_ship', destroyed: false };
  }
  const target = (payload.targetShipId && enemyShips.find((s) => s.id === payload.targetShipId)) || enemyShips[0];
  const fromTx = Number.isFinite(Number(payload.fromTx)) ? Math.round(Number(payload.fromTx)) : getSectAnchorTile(game).tx;
  const fromTy = Number.isFinite(Number(payload.fromTy)) ? Math.round(Number(payload.fromTy)) : getSectAnchorTile(game).ty;
  const fromPos = tileToWorld(fromTx, fromTy);
  const dmg = Math.max(1, Math.round(Number(payload.damage ?? payload.dmg ?? 720)));

  if (od.counterBeams.length < MAX_COUNTER_BEAMS) {
    od.counterBeams.push({
      id: nextEntityId(od, 'cb'),
      fromTx,
      fromTy,
      fromX: fromPos.x,
      fromY: fromPos.y,
      toShipId: target.id,
      toX: target.x,
      toY: target.y,
      dmg,
      timer: 1.35,
      duration: 1.35,
      color: '#38f9d7',
      coreColor: '#fef08a',
    });
  }
  const res = damageOrbitalShip(game, target.id, dmg, 'railcannon');
  return { ok: true, targetShipId: target.id, damage: dmg, destroyed: !!res.destroyed, remainingHp: res.destroyed ? 0 : res.hp };
}

// P1-07: 统一归口至 Megastructures.fireOrbitalRailcannon 单一权威充能（>=100）、供电与射击计数事务，杜绝 0 充能白嫖与无限连射！
export function fireOrbitalRailcannon(game, targetShipId = null, opts = {}) {
  const od = ensureOrbitalDescentState(game);
  const enemyShips = od.ships.filter((s) => s.faction === 'enemy' && s.hp > 0);
  if (enemyShips.length === 0) {
    return { ok: false, reason: 'no_enemy_ship', message: '当前苍穹无敌方高轨巨舰目标' };
  }
  const pwrRatio = getGridDefensePowerRatio(game);
  if (!opts?.force && pwrRatio < 0.25) {
    const message = '灵能电网供电不足（需防御配电 ≥ 25%），拒止巨炮无法开火';
    if (!opts?.silent) game?.toast?.(`⚠️ ${message}`, 'warn');
    return { ok: false, reason: 'low_power', message };
  }

  const target = (targetShipId && enemyShips.find((s) => s.id === targetShipId)) || enemyShips[0];

  if (typeof Megastructures.fireOrbitalRailcannon === 'function') {
    const megaRes = Megastructures.fireOrbitalRailcannon(game, target.id, {
      force: !!opts?.force,
      silent: !!opts?.silent,
      damage: opts?.damage,
    });
    if (!megaRes || !megaRes.ok) {
      return megaRes || { ok: false, reason: 'no_railcannon', message: '尚未竣工或充能不足' };
    }
    // 若 megastructures 内部异步绑定 _orbitalMod 已完成则直接复用其命中结果，避免双倍扣血；否则精确补调一次
    let hit = megaRes.hitResult;
    if (!hit || !hit.ok) {
      const fromTx = megaRes.beamAnim ? Math.floor(megaRes.beamAnim.x / (Number(TILE_SIZE) || 32)) : getSectAnchorTile(game).tx;
      const fromTy = megaRes.beamAnim ? Math.floor(megaRes.beamAnim.y / (Number(TILE_SIZE) || 32)) : getSectAnchorTile(game).ty;
      hit = applyRailcannonHit(game, {
        megaId: megaRes.megaId,
        fromTx,
        fromTy,
        damage: megaRes.damage,
        targetShipId: target.id,
      });
    }
    return {
      ok: true,
      megaId: megaRes.megaId,
      targetShipId: hit?.targetShipId || target.id,
      totalDmg: megaRes.damage,
      damage: megaRes.damage,
      destroyed: !!hit?.destroyed,
      cannonsFired: 1,
      hitResult: hit,
    };
  }

  return { ok: false, reason: 'no_railcannon', message: '巨构拒止系统未就绪' };
}

// ============================================================================
//  玩家主动「超越自然伟力」6 大移山填海 / 天基敕令
// ============================================================================
export function castTerraformingEdict(game, kind, tx = null, ty = null, opts = {}) {
  const gate = canCastTerraformingEdict(game, kind);
  if (!gate.ok) {
    if (!opts?.silent) game?.toast?.(`⚠️ ${gate.reason}`, 'warn');
    return { ok: false, reason: gate.reason };
  }

  const def = gate.def;
  const od = ensureOrbitalDescentState(game);
  const anchor = getSectAnchorTile(game);

  // 敕令 6：巡天舰队临凡（无需坐标）
  if (kind === 'summon_fleet') {
    deductItemCost(game, def.cost);
    od.edictCooldowns[kind] = def.cooldown;
    od.stats.edictsCast++;
    const ship = summonAlliedOrbitalShipInternal(game, od, anchor);
    od.skyTint = od.ships.some((s) => s.faction === 'enemy') ? '#c084fc' : '#38f9d7';
    od.auroraIntensity = Math.max(od.auroraIntensity, 0.55);
    playOrbitalSfx(game, 'orbital_charge', 'gong');
    applyCameraShake(game, 6);
    game.toast?.(`🛸 敕令奏效！【${ship?.name || '太初巡天仙舰'}】跃迁临凡悬停护宗 60 秒！`, 'good');
    game.addLog?.(`🛸 掌门催动【巡天舰队临凡】，我方巨舰降临大陆苍穹巡航护宗！`, 'gold');
    return { ok: true, kind, shipId: ship?.id || null };
  }

  // 解析坐标（若未传入则取玩家面朝前方或鼠标指向格）
  let targetTx = Number.isFinite(Number(tx)) ? Math.round(Number(tx)) : null;
  let targetTy = Number.isFinite(Number(ty)) ? Math.round(Number(ty)) : null;
  if (targetTx === null || targetTy === null) {
    if (game?.player && Number.isFinite(game.player.x) && Number.isFinite(game.player.y)) {
      const pt = worldToTile(game.player.x, game.player.y);
      targetTx = pt.tx + 4;
      targetTy = pt.ty;
    } else {
      targetTx = anchor.tx + 10;
      targetTy = anchor.ty;
    }
  }

  const radius = Math.max(1, Math.min(5, Math.round(Number(opts.radius ?? def.radius))));
  const pos = tileToWorld(targetTx, targetTy);

  // 敕令 1–4：移山 / 起峰 / 填海 / 开河 — 先原子执行 TerrainOps，失败绝不扣费不进冷却！
  let terrainChanged = 0;
  if (def.strikeKind && def.strikeKind !== 'orbital_lance') {
    const opRes = executeTerrainOp(game, def.strikeKind, targetTx, targetTy, radius);
    if (!opRes.ok) {
      if (!opts?.silent) game?.toast?.(`⚠️ ${opRes.reason}`, 'warn');
      return { ok: false, reason: opRes.reason, kind, tx: targetTx, ty: targetTy };
    }
    terrainChanged = opRes.changedCount;
    if (kind === 'move_mountain') {
      od.stats.mountainsShattered++;
      // 移山回收矿渣战利品
      const oreYield = Math.max(3, Math.min(18, terrainChanged * 2));
      game.addItem?.('stone', oreYield);
      game.addItem?.('iron_ore', Math.max(1, Math.floor(oreYield * 0.5)));
    } else if (kind === 'raise_mountain') {
      od.stats.mountainsRaised++;
    } else if (kind === 'fill_sea') {
      od.stats.watersReclaimed++;
    } else if (kind === 'carve_river') {
      od.stats.riversCarved++;
    }
    unlockAchievementSafe(game, 'ACH_MOVE_MOUNTAINS');
  }

  // 全部通过后再原子扣费 + 记冷却
  deductItemCost(game, def.cost);
  od.edictCooldowns[kind] = def.cooldown;
  od.stats.edictsCast++;

  const shipMods = getOrbitalShipSpaceBonuses(game);
  const dmg = kind === 'orbital_lance'
    ? Math.round((520 + Number(game.era || 0) * 140) * (shipMods.lanceMult || 1.0))
    : 120;

  const strike = {
    id: nextEntityId(od, 'edict'),
    kind: def.strikeKind || 'orbital_lance',
    faction: 'ally',
    sourceShipId: null,
    tx: targetTx,
    ty: targetTy,
    x: pos.x,
    y: pos.y,
    radius,
    radiusPx: radius * (Number(TILE_SIZE) || 32),
    dmg,
    state: 'firing',
    timer: 1.45,
    duration: 1.45,
    progress: 0,
    impactApplied: true,
    intercepted: false,
    interceptReason: '',
    color: def.color,
    beamWidth: kind === 'orbital_lance' ? 64 : 52,
  };
  if (od.strikes.length < MAX_STRIKES) od.strikes.push(strike);

  let combatRes = { hits: 0, kills: 0 };
  let orbitalHit = null;
  if (kind === 'orbital_lance') {
    combatRes = applyOrbitalBlastDamage(game, strike);
    const overheadEnemy = od.ships.find((s) => s.faction === 'enemy' && s.hp > 0);
    if (overheadEnemy) {
      orbitalHit = damageOrbitalShip(game, overheadEnemy.id, Math.round(dmg * 1.15), 'edict');
    }
  }

  od.auroraIntensity = Math.max(od.auroraIntensity, 0.52);
  playOrbitalSfx(game, 'orbital_lance_impact', 'orbital');
  playOrbitalSfx(game, 'terraforming_quake', 'cannon', { volume: 0.8 });
  applyCameraShake(game, 10);

  if (!opts?.silent) {
    const extra = kind === 'orbital_lance'
      ? `命中 ${combatRes.hits} 名敌军（蒸发 ${combatRes.kills} 名）${orbitalHit?.ok ? '并重创高轨敌舰' : ''}！`
      : `成功重塑 ${terrainChanged} 格大陆地貌！`;
    game.toast?.(`${def.icon} 天基敕令【${def.name}】降临 (${targetTx}, ${targetTy})！${extra}`, 'good');
  }
  game.addLog?.(`${def.icon} 掌门施展超越自然伟力【${def.name}】于 (${targetTx}, ${targetTy})！`, 'gold');

  return {
    ok: true,
    kind,
    tx: targetTx,
    ty: targetTy,
    radius,
    changedCount: terrainChanged,
    strikeId: strike.id,
    combatRes,
    orbitalHit,
  };
}

// ============================================================================
//  非阻塞主循环更新（挂载于 game.js 表世界 update）
// ============================================================================
export function updateOrbitalDescent(game, rawDt = 0.016) {
  const od = game?.orbitalDescent;
  if (!od || typeof od !== 'object') return;
  const dt = clamp(Number(rawDt) || 0.016, 0.001, 0.08);

  // 1) 敕令冷却在任何图层均可顺畅递减
  let anyCd = false;
  if (od.edictCooldowns && typeof od.edictCooldowns === 'object') {
    for (const k of Object.keys(od.edictCooldowns)) {
      if (od.edictCooldowns[k] > 0) {
        od.edictCooldowns[k] = Math.max(0, od.edictCooldowns[k] - dt);
        anyCd = true;
      }
    }
  }

  // O(1) Day-1 静默早退：无临凡遭遇且无任何光束/残骸时几乎零消耗
  const hasEntities = od.active
    || od.ships.length > 0
    || od.strikes.length > 0
    || od.counterBeams.length > 0
    || od.dropPods.length > 0
    || od.fallingWrecks.length > 0
    || od.auroraIntensity > 0.005
    || od.eclipseAlpha > 0.005;
  if (!hasEntities) return;

  od.elapsed += dt;

  // 2) 天穹极光裂变与日蚀巨影氛围平滑插值
  const enemyShips = od.ships.filter((s) => s.faction === 'enemy' && s.hp > 0);
  const allyShips = od.ships.filter((s) => s.faction === 'ally' && s.hp > 0);
  const hasFiringBeam = od.strikes.some((s) => s.state === 'firing') || od.counterBeams.length > 0;

  const targetEclipse = enemyShips.length > 0
    ? clamp(0.24 + enemyShips.length * 0.09, 0.24, 0.50)
    : allyShips.length > 0 ? 0.12 : 0;
  const targetAurora = enemyShips.length > 0
    ? (hasFiringBeam ? 0.95 : 0.62)
    : (allyShips.length > 0 || hasFiringBeam) ? 0.48 : 0;

  od.eclipseAlpha = lerp(od.eclipseAlpha, targetEclipse, dt * 1.8);
  od.auroraIntensity = lerp(od.auroraIntensity, targetAurora, dt * 2.2);
  if (od.eclipseAlpha < 0.004) od.eclipseAlpha = 0;
  if (od.auroraIntensity < 0.004) od.auroraIntensity = 0;
  od.skyTint = enemyShips.length > 0 ? '#c084fc' : '#38f9d7';

  // 若玩家正处于洞穴或太空战独立画布，仅推进视觉衰减，不刷表世界空投或打击
  const onSurface = !game.activeLayer || game.activeLayer === 'surface';
  const anchor = getSectAnchorTile(game);
  const anchorWorld = tileToWorld(anchor.tx, anchor.ty);

  // 3) 更新所有高轨巨舰（敌方日蚀巡航 + 友方巡天仙舰护航）
  for (let i = od.ships.length - 1; i >= 0; i--) {
    const s = od.ships[i];
    if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
    if (s.shieldFlash > 0) s.shieldFlash = Math.max(0, s.shieldFlash - dt);

    // 友方限时护航倒计时
    if (s.faction === 'ally') {
      s.life -= dt;
      if (s.life <= 0) {
        od.ships.splice(i, 1);
        game.toast?.(`🛸 【${s.name}】护宗巡航结束，跃迁返回近地轨道船坞。`, 'info');
        continue;
      }
    }

    // 巨舰绕宗门外围雄伟缓行，拖曳半屏日蚀巨影
    const angSpd = s.faction === 'enemy' ? 0.085 : 0.125;
    s.orbitPhase = (s.orbitPhase || 0) + dt * angSpd * (i % 2 === 0 ? 1 : -1);
    const goalX = anchorWorld.x + Math.cos(s.orbitPhase) * (s.orbitRadiusPx || 380);
    const goalY = anchorWorld.y + Math.sin(s.orbitPhase) * ((s.orbitRadiusPx || 380) * 0.68);
    const nx = lerp(s.x, goalX, dt * 0.55);
    const ny = lerp(s.y, goalY, dt * 0.55);
    s.vx = (nx - s.x) / dt;
    s.vy = (ny - s.y) / dt;
    if (Math.hypot(s.vx, s.vy) > 2) s.angle = Math.atan2(s.vy, s.vx);
    s.x = nx;
    s.y = ny;
    const tPos = worldToTile(s.x, s.y);
    s.tx = tPos.tx;
    s.ty = tPos.ty;

    if (!onSurface) continue;

    if (s.faction === 'enemy') {
      // 敌舰定时发动「碎岳天基光矛」或「蒸海轨炮」（3.5s 锁定预警）
      s.attackCd -= dt;
      s.chargeProgress = s.attackCd < 2.2 ? clamp(1 - s.attackCd / 2.2, 0, 1) : 0;
      if (s.attackCd <= 0) {
        s.attackCd = (s.attackInterval || 11.0) * (0.9 + Math.random() * 0.2);
        s.chargeProgress = 0;
        const wantKind = (s.kind === 'harvester' || Math.random() < 0.42)
          ? 'reclaim_water'
          : 'shatter_mountain';
        triggerEnemyOrbitalStrike(game, wantKind, null, null, s);
      }
      // 敌舰定时投射空投舱砸地刷精锐
      s.dropPodCd -= dt;
      if (s.dropPodCd <= 0) {
        s.dropPodCd = (s.dropPodInterval || 15.0) * (0.9 + Math.random() * 0.25);
        spawnEnemyDropPod(game, od, s);
      }
    } else if (s.faction === 'ally') {
      // 友方【巡天仙舰】自动对高轨敌舰或地表敌怪倾泻轨道光矛！
      s.attackCd -= dt;
      if (s.attackCd <= 0) {
        s.attackCd = 3.2;
        const foeShip = od.ships.find((e) => e.faction === 'enemy' && e.hp > 0);
        if (foeShip) {
          const shipMods = getOrbitalShipSpaceBonuses(game);
          const dmg = Math.round(480 * (shipMods.lanceMult || 1.0));
          if (od.counterBeams.length < MAX_COUNTER_BEAMS) {
            od.counterBeams.push({
              id: nextEntityId(od, 'ally_beam'),
              fromTx: s.tx,
              fromTy: s.ty,
              fromX: s.x,
              fromY: s.y,
              toShipId: foeShip.id,
              toX: foeShip.x,
              toY: foeShip.y,
              dmg,
              timer: 0.9,
              duration: 0.9,
              color: '#fde047',
              coreColor: '#ffffff',
            });
          }
          playOrbitalSfx(game, 'railcannon_fire', 'orbital', { volume: 0.72 });
          damageOrbitalShip(game, foeShip.id, dmg, 'ally_fleet');
        } else {
          // 若无高轨敌舰，精准轰击地表敌怪
          const surfaceFoe = getSurfaceEnemyList(game)
            .find((en) => en && en.hp > 0 && (!en.layer || en.layer === 'surface'));
          if (surfaceFoe && od.strikes.length < MAX_STRIKES) {
            const ft = worldToTile(surfaceFoe.x, surfaceFoe.y);
            const shipMods = getOrbitalShipSpaceBonuses(game);
            const allyStrike = {
              id: nextEntityId(od, 'ally_lance'),
              kind: 'orbital_lance',
              faction: 'ally',
              sourceShipId: s.id,
              tx: ft.tx,
              ty: ft.ty,
              x: surfaceFoe.x,
              y: surfaceFoe.y,
              radius: 2,
              radiusPx: 2 * (Number(TILE_SIZE) || 32),
              dmg: Math.round(280 * (shipMods.lanceMult || 1.0)),
              state: 'firing',
              timer: 0.95,
              duration: 0.95,
              progress: 0,
              impactApplied: true,
              intercepted: false,
              interceptReason: '',
              color: '#38f9d7',
              beamWidth: 38,
            };
            od.strikes.push(allyStrike);
            applyOrbitalBlastDamage(game, allyStrike);
            playOrbitalSfx(game, 'orbital_lance_impact', 'lightning', { volume: 0.6 });
          }
        }
      }
    }
  }

  // 4) 已竣工且满充能通电的【九霄乾坤拒止巨炮】经单一权威充能事务自动反击高轨敌舰！
  if (onSurface && od.ships.some((s) => s.faction === 'enemy' && s.hp > 0)) {
    od._nextRailcannonCd = Math.max(0, Number(od._nextRailcannonCd ?? 2.2) - dt);
    if (od._nextRailcannonCd <= 0) {
      od._nextRailcannonCd = 1.5;
      const cannons = findCompletedMegastructures(game, 'orbital_railcannon');
      if (cannons.length > 0 && getGridDefensePowerRatio(game) >= 0.25) {
        const res = fireOrbitalRailcannon(game, null, { silent: true });
        if (res?.ok) od._nextRailcannonCd = 4.2;
      }
    }
  }

  // 5) 更新所有天基光矛与改造光柱（telegraph 3.5s -> firing 1.35s / intercepted 1.1s -> fade 0.75s）
  for (let i = od.strikes.length - 1; i >= 0; i--) {
    const st = od.strikes[i];
    st.timer -= dt;
    st.progress = st.duration > 0 ? clamp(1 - st.timer / st.duration, 0, 1) : 1;
    if (st.timer <= 0) {
      if (st.state === 'telegraph') {
        resolveStrikeImpact(game, od, st);
      } else if (st.state === 'firing') {
        st.state = 'fade';
        st.timer = 0.75;
        st.duration = 0.75;
        st.progress = 0;
      } else {
        od.strikes.splice(i, 1);
      }
    }
  }

  // 6) 更新地面拒止巨炮反制光柱
  for (let i = od.counterBeams.length - 1; i >= 0; i--) {
    const cb = od.counterBeams[i];
    cb.timer -= dt;
    const liveTarget = od.ships.find((s) => s.id === cb.toShipId);
    if (liveTarget) {
      cb.toX = liveTarget.x;
      cb.toY = liveTarget.y;
    }
    if (cb.timer <= 0) od.counterBeams.splice(i, 1);
  }

  // 7) 更新敌方空投舱着陆
  for (let i = od.dropPods.length - 1; i >= 0; i--) {
    const pod = od.dropPods[i];
    pod.timer -= dt;
    pod.progress = pod.duration > 0 ? clamp(1 - pod.timer / pod.duration, 0, 1) : 1;
    if (pod.timer <= 0) {
      od.dropPods.splice(i, 1);
      if (onSurface) resolveDropPodImpact(game, od, pod);
    }
  }

  // 8) 更新燃烧坠落的 3×3 星舰残骸
  for (let i = od.fallingWrecks.length - 1; i >= 0; i--) {
    const wr = od.fallingWrecks[i];
    wr.timer -= dt;
    wr.progress = wr.duration > 0 ? clamp(1 - wr.timer / wr.duration, 0, 1) : 1;
    if (wr.timer <= 0) {
      od.fallingWrecks.splice(i, 1);
      resolveFallingWreckImpact(game, od, wr);
    }
  }

  // 9) 更新遭遇阶段（同步驱动 cosmic_descent 三阶段动态配乐）与胜利收束
  const remainEnemies = od.ships.filter((s) => s.faction === 'enemy' && s.hp > 0);
  if (od.active) {
    if (remainEnemies.length > 0) {
      const hpRatio = remainEnemies.reduce((a, s) => a + s.hp, 0) / Math.max(1, remainEnemies.reduce((a, s) => a + s.maxHp, 0));
      const nextPhase = od.elapsed < 3.0 ? 'approach' : hpRatio <= 0.45 ? 'climax' : 'engagement';
      if (nextPhase !== od.phase) {
        od.phase = nextPhase;
        const audioPhase = nextPhase === 'climax' ? 3 : nextPhase === 'engagement' ? 2 : 1;
        game.audio?.setBossPhase?.(audioPhase);
      }
    } else if (od.fallingWrecks.length > 0 || od.strikes.some((s) => s.faction === 'enemy')) {
      od.phase = 'aftermath';
    } else {
      endOrbitalDescent(game, true);
    }
  } else if (!anyCd && od.ships.length === 0 && od.strikes.length === 0 && od.counterBeams.length === 0) {
    od.phase = 'idle';
  }
}

export function endOrbitalDescent(game, victory = true) {
  const od = ensureOrbitalDescentState(game);
  const wasActive = od.active;
  od.active = false;
  od.phase = 'idle';
  if (wasActive && victory) {
    od.outcome = 'victory';
    od.vanguardDefeated = true;
    od.stats.encountersWon++;
    game.toast?.('🏆 天穹澄明！来犯星海巨舰已全数击落，大陆转危为安！', 'good');
    game.addLog?.('🌅 星海临凡之战大捷！高轨巨舰坠骸已散落大陆，宗门正式迈入巡天母舰纪元！', 'gold');
    try {
      game.onOrbitalDescentVictory?.(od);
    } catch (_) {}
  } else if (wasActive && !victory) {
    od.outcome = 'retreat';
  }
  game.audio?.setBossPhase?.(1);
  // 恢复先前背景音乐曲风，绝不滞留 cosmic_descent
  if (od._prevAudioMood) {
    const restore = od._prevAudioMood;
    od._prevAudioMood = null;
    if (typeof game.audio?.getMood === 'function' && game.audio.getMood() === 'cosmic_descent') {
      game.audio?.setMood?.(restore);
    } else if (wasActive && typeof game.audio?.setMood === 'function' && game.activeLayer === 'surface') {
      game.audio.setMood(restore);
    }
  }
  return { ok: true, victory };
}

// ============================================================================
//  Schema v5 持久化：serialize / validate / hydrate / reset
//  （100% 向后兼容 v2.8 / v2.9 Schema v4 旧档，严防原型污染与脏态残留）
// ============================================================================
function sanitizeShipRecord(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasDangerousOwnKeys(raw)) return null;
  const faction = VALID_FACTIONS.has(raw.faction) ? raw.faction : 'enemy';
  const kind = VALID_SHIP_KINDS.has(raw.kind) ? raw.kind : (faction === 'ally' ? 'orbital_flagship' : 'dreadnought');
  const tpl = ORBITAL_SHIP_TEMPLATES[kind];
  const maxHp = safeInt(raw.maxHp, tpl.hp, 1, 1e7);
  const hp = safeInt(raw.hp, maxHp, 0, maxHp);
  if (hp <= 0) return null;
  const maxShield = safeInt(raw.maxShield, tpl.shield, 0, 1e7);
  const shield = safeInt(raw.shield, maxShield, 0, maxShield);
  const tx = safeInt(raw.tx, 44, -50000, 50000);
  const ty = safeInt(raw.ty, 44, -50000, 50000);
  const pos = tileToWorld(tx, ty);
  return {
    id: safeStr(raw.id, `ship_${fallbackIdx + 1}`, 40),
    faction,
    side: faction,
    hostile: faction === 'enemy',
    kind,
    name: safeStr(raw.name, tpl.name, 48),
    x: safeNum(raw.x, pos.x, -2e6, 2e6),
    y: safeNum(raw.y, pos.y, -2e6, 2e6),
    tx,
    ty,
    vx: safeNum(raw.vx, 0, -2000, 2000),
    vy: safeNum(raw.vy, 0, -2000, 2000),
    angle: safeNum(raw.angle, 0, -100, 100),
    altitude: safeNum(raw.altitude, tpl.altitude, 0.2, 2.0),
    shadowWidth: safeNum(raw.shadowWidth, tpl.shadowWidth, 80, 1200),
    shadowHeight: safeNum(raw.shadowHeight, tpl.shadowHeight, 40, 600),
    hp,
    maxHp,
    shield,
    maxShield,
    hitFlash: safeNum(raw.hitFlash, 0, 0, 2),
    shieldFlash: safeNum(raw.shieldFlash, 0, 0, 2),
    chargeProgress: safeNum(raw.chargeProgress, 0, 0, 1),
    attackCd: safeNum(raw.attackCd, tpl.attackInterval, 0, 120),
    attackInterval: safeNum(raw.attackInterval, tpl.attackInterval, 1, 120),
    dropPodCd: safeNum(raw.dropPodCd, tpl.dropPodInterval, 0, 999),
    dropPodInterval: safeNum(raw.dropPodInterval, tpl.dropPodInterval, 2, 999),
    orbitPhase: safeNum(raw.orbitPhase, 0, -1e6, 1e6),
    orbitRadiusPx: safeNum(raw.orbitRadiusPx, 380, 60, 2400),
    life: safeNum(raw.life, faction === 'ally' ? 60 : 9999, 0, 99999),
    maxLife: safeNum(raw.maxLife, faction === 'ally' ? 60 : 9999, 1, 99999),
    color: safeStr(raw.color, tpl.color, 24),
    accentColor: safeStr(raw.accentColor, tpl.accentColor, 24),
  };
}

function sanitizeStrikeRecord(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasDangerousOwnKeys(raw)) return null;
  const kind = VALID_STRIKE_KINDS.has(raw.kind) ? raw.kind : 'shatter_mountain';
  const faction = VALID_FACTIONS.has(raw.faction) ? raw.faction : 'enemy';
  const state = VALID_STRIKE_STATES.has(raw.state) ? raw.state : 'telegraph';
  const tx = safeInt(raw.tx, 44, -50000, 50000);
  const ty = safeInt(raw.ty, 44, -50000, 50000);
  const pos = tileToWorld(tx, ty);
  const radius = safeInt(raw.radius, 3, 1, 8);
  const duration = safeNum(raw.duration, 3.5, 0.1, 30);
  const timer = safeNum(raw.timer, duration, 0, 30);
  return {
    id: safeStr(raw.id, `strike_${fallbackIdx + 1}`, 40),
    kind,
    faction,
    sourceShipId: raw.sourceShipId ? safeStr(String(raw.sourceShipId), '', 40) : null,
    tx,
    ty,
    x: safeNum(raw.x, pos.x, -2e6, 2e6),
    y: safeNum(raw.y, pos.y, -2e6, 2e6),
    radius,
    radiusPx: radius * (Number(TILE_SIZE) || 32),
    dmg: safeInt(raw.dmg, 160, 0, 1e6),
    state,
    timer,
    duration,
    progress: safeNum(raw.progress, duration > 0 ? clamp(1 - timer / duration, 0, 1) : 1, 0, 1),
    impactApplied: !!raw.impactApplied,
    intercepted: !!raw.intercepted,
    interceptReason: safeStr(raw.interceptReason, '', 80),
    color: safeStr(raw.color, '#f43f5e', 24),
    beamWidth: safeNum(raw.beamWidth, 54, 10, 160),
  };
}

function sanitizeCounterBeamRecord(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasDangerousOwnKeys(raw)) return null;
  const duration = safeNum(raw.duration, 1.25, 0.1, 15);
  const timer = safeNum(raw.timer, duration, 0, 15);
  if (timer <= 0) return null;
  return {
    id: safeStr(raw.id, `cb_${fallbackIdx + 1}`, 40),
    fromTx: safeInt(raw.fromTx, 44, -50000, 50000),
    fromTy: safeInt(raw.fromTy, 44, -50000, 50000),
    fromX: safeNum(raw.fromX, 1408, -2e6, 2e6),
    fromY: safeNum(raw.fromY, 1408, -2e6, 2e6),
    toShipId: raw.toShipId ? safeStr(String(raw.toShipId), '', 40) : null,
    toX: safeNum(raw.toX, 1408, -2e6, 2e6),
    toY: safeNum(raw.toY, 1200, -2e6, 2e6),
    dmg: safeInt(raw.dmg, 680, 0, 1e6),
    timer,
    duration,
    color: safeStr(raw.color, '#38f9d7', 24),
    coreColor: safeStr(raw.coreColor, '#fef08a', 24),
  };
}

function sanitizeDropPodRecord(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasDangerousOwnKeys(raw)) return null;
  const tx = safeInt(raw.tx, 44, -50000, 50000);
  const ty = safeInt(raw.ty, 44, -50000, 50000);
  const pos = tileToWorld(tx, ty);
  const duration = safeNum(raw.duration, 3.2, 0.1, 20);
  const timer = safeNum(raw.timer, duration, 0, 20);
  if (timer <= 0) return null;
  return {
    id: safeStr(raw.id, `pod_${fallbackIdx + 1}`, 40),
    sourceShipId: raw.sourceShipId ? safeStr(String(raw.sourceShipId), '', 40) : null,
    tx,
    ty,
    x: safeNum(raw.x, pos.x, -2e6, 2e6),
    y: safeNum(raw.y, pos.y, -2e6, 2e6),
    timer,
    duration,
    progress: safeNum(raw.progress, duration > 0 ? clamp(1 - timer / duration, 0, 1) : 1, 0, 1),
    squadSize: safeInt(raw.squadSize, 2, 1, 6),
    color: safeStr(raw.color, '#fb923c', 24),
  };
}

function sanitizeFallingWreckRecord(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasDangerousOwnKeys(raw)) return null;
  const tx = safeInt(raw.tx, 44, -50000, 50000);
  const ty = safeInt(raw.ty, 44, -50000, 50000);
  const pos = tileToWorld(tx, ty);
  const duration = safeNum(raw.duration, 1.85, 0.1, 20);
  const timer = safeNum(raw.timer, duration, 0, 20);
  if (timer <= 0) return null;
  return {
    id: safeStr(raw.id, `wreck_${fallbackIdx + 1}`, 40),
    shipName: safeStr(raw.shipName, '星海坠毁母舰', 48),
    tx,
    ty,
    x: safeNum(raw.x, pos.x, -2e6, 2e6),
    y: safeNum(raw.y, pos.y, -2e6, 2e6),
    startX: safeNum(raw.startX, pos.x - 180, -2e6, 2e6),
    startY: safeNum(raw.startY, pos.y - 260, -2e6, 2e6),
    timer,
    duration,
    progress: safeNum(raw.progress, duration > 0 ? clamp(1 - timer / duration, 0, 1) : 1, 0, 1),
    stamped: !!raw.stamped,
  };
}

export function validateOrbitalDescent(raw) {
  // v2.8 / v2.9 Schema v4 旧档不含 orbitalDescent 字段，优雅视为合法初始空态
  if (raw === null || raw === undefined) {
    return { ok: true, sanitized: createEmptyOrbitalDescentState() };
  }
  // P1-01: 与 desktop/main.js 与 server.py 100% 三端一致的严格类型校验（严拒字符串布尔 "false"、非有限数、小数计数与毒键）
  if (!isPlainObject(raw) || !isSafeJsonSubtree(raw)) {
    return { ok: false, error: 'orbitalDescent 必须为安全非数组对象且不含非法值或原型键' };
  }
  if (raw.schemaVersion !== undefined && (!isStrictNonNegInt(raw.schemaVersion) || raw.schemaVersion < 1 || raw.schemaVersion > 10)) {
    return { ok: false, error: 'orbitalDescent.schemaVersion 必须为 1..10 整数' };
  }
  if (raw.active !== undefined && typeof raw.active !== 'boolean') {
    return { ok: false, error: 'orbitalDescent.active 必须为严格布尔值' };
  }
  if (raw.encounterId !== undefined && raw.encounterId !== null && typeof raw.encounterId !== 'string') {
    return { ok: false, error: 'orbitalDescent.encounterId 必须为字符串或 null' };
  }
  if (raw.phase !== undefined && (typeof raw.phase !== 'string' || !VALID_PHASES.has(raw.phase))) {
    return { ok: false, error: 'orbitalDescent.phase 非法枚举值' };
  }
  if (raw.outcome !== undefined && raw.outcome !== null && raw.outcome !== 'victory' && raw.outcome !== 'retreat') {
    return { ok: false, error: 'orbitalDescent.outcome 非法枚举值' };
  }
  if (raw.vanguardDefeated !== undefined && typeof raw.vanguardDefeated !== 'boolean') {
    return { ok: false, error: 'orbitalDescent.vanguardDefeated 必须为严格布尔值' };
  }
  if (raw.elapsed !== undefined && (!isStrictNonNegNum(raw.elapsed) || raw.elapsed > 1e7)) {
    return { ok: false, error: 'orbitalDescent.elapsed 必须为有效非负数' };
  }
  if (raw.severity !== undefined && (!isStrictNonNegInt(raw.severity) || raw.severity < 1 || raw.severity > 3)) {
    return { ok: false, error: 'orbitalDescent.severity 必须为 1..3 整数' };
  }
  if (raw.auroraIntensity !== undefined && (!isStrictNonNegNum(raw.auroraIntensity) || raw.auroraIntensity > 1)) {
    return { ok: false, error: 'orbitalDescent.auroraIntensity 必须为 0..1 有效数值' };
  }
  if (raw.eclipseAlpha !== undefined && (!isStrictNonNegNum(raw.eclipseAlpha) || raw.eclipseAlpha > 1)) {
    return { ok: false, error: 'orbitalDescent.eclipseAlpha 必须为 0..1 有效数值' };
  }
  if (raw.skyTint !== undefined && typeof raw.skyTint !== 'string') {
    return { ok: false, error: 'orbitalDescent.skyTint 必须为字符串' };
  }
  for (const listKey of ['ships', 'strikes', 'counterBeams', 'dropPods', 'fallingWrecks']) {
    if (raw[listKey] !== undefined) {
      if (!Array.isArray(raw[listKey])) {
        return { ok: false, error: `orbitalDescent.${listKey} 必须为数组` };
      }
      for (const item of raw[listKey]) {
        if (!isPlainObject(item)) {
          return { ok: false, error: `orbitalDescent.${listKey} 仅允许包含非数组对象` };
        }
      }
    }
  }
  if (raw.edictCooldowns !== undefined) {
    if (!isPlainObject(raw.edictCooldowns)) {
      return { ok: false, error: 'orbitalDescent.edictCooldowns 格式无效' };
    }
    for (const v of Object.values(raw.edictCooldowns)) {
      if (!isStrictNonNegNum(v) || v > 3600) {
        return { ok: false, error: 'orbitalDescent.edictCooldowns 仅允许 0..3600 有限非负数' };
      }
    }
  }
  if (raw.stats !== undefined) {
    if (!isPlainObject(raw.stats)) {
      return { ok: false, error: 'orbitalDescent.stats 格式无效' };
    }
    for (const v of Object.values(raw.stats)) {
      if (!isStrictNonNegInt(v) || v > 1e7) {
        return { ok: false, error: 'orbitalDescent.stats 仅允许 0..1e7 非负整数' };
      }
    }
  }
  for (const cdKey of ['_nextStrikeCd', '_nextDropPodCd', '_nextRailcannonCd', '_nextAllySupportCd']) {
    if (raw[cdKey] !== undefined && !isStrictNonNegNum(raw[cdKey])) {
      return { ok: false, error: `orbitalDescent.${cdKey} 必须为非负有限数值` };
    }
  }
  if (raw._nextId !== undefined && (!isStrictNonNegInt(raw._nextId) || raw._nextId < 1)) {
    return { ok: false, error: 'orbitalDescent._nextId 必须为正整数' };
  }
  if (raw._prevAudioMood !== undefined && raw._prevAudioMood !== null && typeof raw._prevAudioMood !== 'string') {
    return { ok: false, error: 'orbitalDescent._prevAudioMood 必须为字符串或 null' };
  }

  const base = createEmptyOrbitalDescentState();
  const ships = (raw.ships || []).slice(0, MAX_SHIPS).map(sanitizeShipRecord).filter(Boolean);
  const strikes = (raw.strikes || []).slice(0, MAX_STRIKES).map(sanitizeStrikeRecord).filter(Boolean);
  const counterBeams = (raw.counterBeams || []).slice(0, MAX_COUNTER_BEAMS).map(sanitizeCounterBeamRecord).filter(Boolean);
  const dropPods = (raw.dropPods || []).slice(0, MAX_DROP_PODS).map(sanitizeDropPodRecord).filter(Boolean);
  const fallingWrecks = (raw.fallingWrecks || []).slice(0, MAX_FALLING_WRECKS).map(sanitizeFallingWreckRecord).filter(Boolean);

  const edictCooldowns = {};
  if (raw.edictCooldowns) {
    for (const k of Object.keys(TERRAFORMING_EDICTS)) {
      const v = safeNum(raw.edictCooldowns[k], 0, 0, 300);
      if (v > 0) edictCooldowns[k] = Number(v.toFixed(2));
    }
  }

  const rawStats = raw.stats || {};
  const stats = {};
  for (const k of Object.keys(base.stats)) {
    stats[k] = safeInt(rawStats[k], 0, 0, 1e7);
  }

  const sanitized = {
    schemaVersion: SCHEMA_VERSION,
    active: !!raw.active && (ships.some((s) => s.faction === 'enemy') || fallingWrecks.length > 0),
    encounterId: raw.encounterId ? safeStr(String(raw.encounterId), '', 40) : null,
    phase: VALID_PHASES.has(raw.phase) ? raw.phase : 'idle',
    outcome: (raw.outcome === 'victory' || raw.outcome === 'retreat') ? raw.outcome : null,
    vanguardDefeated: !!raw.vanguardDefeated,
    elapsed: safeNum(raw.elapsed, 0, 0, 1e7),
    severity: safeInt(raw.severity, 1, 1, 3),
    auroraIntensity: safeNum(raw.auroraIntensity, 0, 0, 1),
    eclipseAlpha: safeNum(raw.eclipseAlpha, 0, 0, 0.6),
    skyTint: safeStr(raw.skyTint, '#38f9d7', 24),
    ships,
    strikes,
    counterBeams,
    dropPods,
    fallingWrecks,
    edictCooldowns,
    stats,
    _nextStrikeCd: safeNum(raw._nextStrikeCd, 3.5, 0, 120),
    _nextDropPodCd: safeNum(raw._nextDropPodCd, 8.5, 0, 120),
    _nextRailcannonCd: safeNum(raw._nextRailcannonCd, 2.2, 0, 60),
    _nextAllySupportCd: safeNum(raw._nextAllySupportCd, 2.8, 0, 60),
    _nextId: safeInt(raw._nextId, 1, 1, 1e8),
    _prevAudioMood: raw._prevAudioMood ? safeStr(String(raw._prevAudioMood), 'day', 24) : null,
  };

  return { ok: true, sanitized };
}

export function serializeOrbitalDescent(game) {
  const od = ensureOrbitalDescentState(game);
  // 先收敛运行态可能出现的负计时器或浮点抖动，保证序列化产物 100% 通过三端严检
  const normalized = {
    schemaVersion: SCHEMA_VERSION,
    active: Boolean(od.active),
    encounterId: typeof od.encounterId === 'string' && od.encounterId ? od.encounterId : null,
    phase: VALID_PHASES.has(od.phase) ? od.phase : 'idle',
    outcome: (od.outcome === 'victory' || od.outcome === 'retreat') ? od.outcome : null,
    vanguardDefeated: Boolean(od.vanguardDefeated),
    elapsed: safeNum(od.elapsed, 0, 0, 1e7),
    severity: safeInt(od.severity, 1, 1, 3),
    auroraIntensity: safeNum(od.auroraIntensity, 0, 0, 1),
    eclipseAlpha: safeNum(od.eclipseAlpha, 0, 0, 1),
    skyTint: typeof od.skyTint === 'string' ? od.skyTint : '#38f9d7',
    ships: Array.isArray(od.ships) ? od.ships.slice(0, MAX_SHIPS).map(sanitizeShipRecord).filter(Boolean) : [],
    strikes: Array.isArray(od.strikes) ? od.strikes.slice(0, MAX_STRIKES).map(sanitizeStrikeRecord).filter(Boolean) : [],
    counterBeams: Array.isArray(od.counterBeams) ? od.counterBeams.slice(0, MAX_COUNTER_BEAMS).map(sanitizeCounterBeamRecord).filter(Boolean) : [],
    dropPods: Array.isArray(od.dropPods) ? od.dropPods.slice(0, MAX_DROP_PODS).map(sanitizeDropPodRecord).filter(Boolean) : [],
    fallingWrecks: Array.isArray(od.fallingWrecks) ? od.fallingWrecks.slice(0, MAX_FALLING_WRECKS).map(sanitizeFallingWreckRecord).filter(Boolean) : [],
    edictCooldowns: {},
    stats: {},
    _nextStrikeCd: safeNum(od._nextStrikeCd, 3.5, 0, 120),
    _nextDropPodCd: safeNum(od._nextDropPodCd, 8.5, 0, 120),
    _nextRailcannonCd: safeNum(od._nextRailcannonCd, 2.2, 0, 60),
    _nextAllySupportCd: safeNum(od._nextAllySupportCd, 2.8, 0, 60),
    _nextId: safeInt(od._nextId, 1, 1, 1e8),
    _prevAudioMood: typeof od._prevAudioMood === 'string' && od._prevAudioMood ? od._prevAudioMood : null,
  };
  const baseStats = createEmptyOrbitalDescentState().stats;
  for (const k of Object.keys(baseStats)) {
    normalized.stats[k] = safeInt(od.stats?.[k], 0, 0, 1e7);
  }
  if (od.edictCooldowns && typeof od.edictCooldowns === 'object' && !Array.isArray(od.edictCooldowns)) {
    for (const k of Object.keys(TERRAFORMING_EDICTS)) {
      const v = safeNum(od.edictCooldowns[k], 0, 0, 300);
      if (v > 0) normalized.edictCooldowns[k] = Number(v.toFixed(2));
    }
  }
  const v = validateOrbitalDescent(normalized);
  return v.ok ? v.sanitized : createEmptyOrbitalDescentState();
}

export function hydrateOrbitalDescent(game, raw) {
  if (!game || typeof game !== 'object') return { ok: false, error: '无效游戏实例' };
  const v = validateOrbitalDescent(raw);
  if (!v.ok) return v;
  game.orbitalDescent = v.sanitized;
  return { ok: true, state: game.orbitalDescent };
}

export function resetOrbitalDescent(game) {
  if (!game || typeof game !== 'object') return createEmptyOrbitalDescentState();
  const prevMood = game.orbitalDescent?._prevAudioMood || null;
  game.orbitalDescent = createEmptyOrbitalDescentState();
  game.audio?.setBossPhase?.(1);
  if (prevMood && typeof game.audio?.getMood === 'function' && game.audio.getMood() === 'cosmic_descent') {
    game.audio?.setMood?.(prevMood);
  }
  return game.orbitalDescent;
}

// 统一命名空间短别名（供 game.js / Schema v5 批量注册复用）
export const serialize = serializeOrbitalDescent;
export const validate = validateOrbitalDescent;
export const hydrate = hydrateOrbitalDescent;
export const reset = resetOrbitalDescent;
