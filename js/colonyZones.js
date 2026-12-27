// 《灵枢纪元：万象宗门》v3.4.0 —— 宗门划区统筹 × 1–4 级工种优先级 × 四维心境需求 × 征召战术点控引擎
// ---------------------------------------------------------------------------------
// 1. 拖拽划区系统（zones）：种植区（指定灵植）、储存区（按 8 大品类筛选）、家园区（修缮/灭火/清扫）、采伐区（采矿/伐木）
// 2. 门人 1–4 级工作优先级表（workPriorities）：8 大清晰工种（0 禁用 / 1 最高 ~ 4 最低），按级与左至右序确定性择务
// 3. 四维需求与心境系统（needs / mood / thoughts）：饱食/精力/雅趣/舒适度 → 逐条中文思绪 → 灵感迸发（>=85）与克制停工散心（<=18）
// 4. 一键「征召（drafted）」：瞬时中断劳作，精确执行右键走位与集火指令
// 5. Schema v5 严格校验、纯 JSON 序列化与原子水合（100% 兼容旧档与多槽位隔离，0 外部参考游戏原名）
// ---------------------------------------------------------------------------------

import {
  TILE_SIZE,
  CROPS,
  BUILDINGS,
  ITEMS,
  ITEM_CATEGORY_ORDER,
  getItemCategory,
} from './config.js';
import * as WorldMod from './world.js';
import { discipleSeed } from './farming.js';
import { storedUnits } from './coreOverhaul.js';
import { consumeLedgerStock } from './farmEconomy.js';
import {
  getStockpilePriority,
  isTargetReservedByOther,
  makeTaskTargetKey,
  reserveTaskTarget,
} from './sandboxFusion.js';

// ============================================================================
// 0. 常量、区域定义、8 大工种与状态表（100% 原创国风仙侠 × 天工设定）
// ============================================================================

export const ZONE_KINDS = Object.freeze([
  'growing',
  'stockpile',
  'home',
  'harvest_mine',
]);

const ZONE_KIND_SET = new Set(ZONE_KINDS);

export const ZONE_DEFS = Object.freeze({
  growing: Object.freeze({
    id: 'growing',
    name: '种植区',
    shortName: '种植',
    color: '#4ade80',
    fillRgba: 'rgba(74, 222, 128, 0.18)',
    borderRgba: 'rgba(74, 222, 128, 0.72)',
    isOverlay: false,
    defaultCropId: 'rice',
    desc: '指定灵植作物区域，门人自动翻土播种、灌溉与收获。',
  }),
  stockpile: Object.freeze({
    id: 'stockpile',
    name: '储存区',
    shortName: '储存',
    color: '#60a5fa',
    fillRgba: 'rgba(96, 165, 250, 0.18)',
    borderRgba: 'rgba(96, 165, 250, 0.72)',
    isOverlay: false,
    desc: '按八大物品品类筛选存放，门人自动将地面物资搬运归仓。',
  }),
  home: Object.freeze({
    id: 'home',
    name: '家园区',
    shortName: '家园',
    color: '#fbbf24',
    fillRgba: 'rgba(251, 191, 36, 0.14)',
    borderRgba: 'rgba(251, 191, 36, 0.65)',
    isOverlay: true,
    desc: '门人优先自动修补受损建筑、扑灭火情与清扫维护区域。',
  }),
  harvest_mine: Object.freeze({
    id: 'harvest_mine',
    name: '采伐区',
    shortName: '采伐',
    color: '#f97316',
    fillRgba: 'rgba(249, 115, 22, 0.16)',
    borderRgba: 'rgba(249, 115, 22, 0.72)',
    isOverlay: false,
    desc: '指派门人集中开采山体矿脉、凿岩与伐木采竹。',
  }),
});

export const WORK_JOB_KEYS = Object.freeze([
  'guard',
  'doctor',
  'farm',
  'build',
  'mine',
  'chop',
  'craft',
  'haul',
]);

const WORK_JOB_SET = new Set(WORK_JOB_KEYS);

export const WORK_JOB_DEFS = Object.freeze({
  guard: Object.freeze({ id: 'guard', name: '警卫', fullName: '警卫迎敌', order: 1, desc: '优先迎击入侵敌怪与守卫宗门安全。' }),
  doctor: Object.freeze({ id: 'doctor', name: '救护', fullName: '疗伤救护', order: 2, desc: '优先包扎伤员、照料负伤同门。' }),
  farm: Object.freeze({ id: 'farm', name: '耕作', fullName: '耕种灌溉收割', order: 3, desc: '在种植区自动翻地、播种、浇水与收获灵植。' }),
  build: Object.freeze({ id: 'build', name: '营造', fullName: '建造与修缮', order: 4, desc: '修筑蓝图设施、修补家园区受损建筑与灭火。' }),
  mine: Object.freeze({ id: 'mine', name: '采矿', fullName: '采矿凿岩', order: 5, desc: '开采采伐区或暴露山崖中的灵矿与山岩。' }),
  chop: Object.freeze({ id: 'chop', name: '伐木', fullName: '伐木采竹', order: 6, desc: '砍伐采伐区内的灵竹与古松获取灵木。' }),
  craft: Object.freeze({ id: 'craft', name: '炼造', fullName: '炼丹与加工', order: 7, desc: '照料工坊、丹炉与研发天工科技。' }),
  haul: Object.freeze({ id: 'haul', name: '搬运', fullName: '搬运入库', order: 8, desc: '将散落物资按储存区品类筛选搬运归仓。' }),
});

export const NEED_KEYS = Object.freeze(['hunger', 'rest', 'recreation', 'comfort']);

export const INSPIRATION_DEFS = Object.freeze({
  craft_inspiration: Object.freeze({
    id: 'craft_inspiration',
    name: '天工灵感',
    desc: '灵思泉涌，制作与炼造效率提升 +40%！',
    duration: 120,
    craftSpeedMult: 1.4,
    combatDmgMult: 1.0,
    moveSpeedMult: 1.05,
  }),
  combat_inspiration: Object.freeze({
    id: 'combat_inspiration',
    name: '剑意悟道',
    desc: '剑气通明，战斗威力提升 +25%！',
    duration: 120,
    craftSpeedMult: 1.0,
    combatDmgMult: 1.25,
    moveSpeedMult: 1.08,
  }),
});

export const MENTAL_STATE_DEFS = Object.freeze({
  irritable_wander: Object.freeze({
    id: 'irritable_wander',
    name: '停工散心',
    desc: '心绪烦躁，暂离工位前往篝火或灵泉散心片刻（绝不毁坏建筑）。',
    duration: 35,
  }),
});

const ITEM_CATEGORY_SET = new Set(ITEM_CATEGORY_ORDER);
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const TILE_KEY_RE = /^(-?\d+),(-?\d+)$/;

const MAX_ZONES = 64;
const MAX_RECT_TILES = 1024;
const MAX_TOTAL_ZONE_TILES = 4096;
const MAX_COORD = 100000;

const CHOPPABLE_RESOURCE_TYPES = new Set(['pine', 'oak', 'bamboo', 'berry_bush', 'wild_herb']);
const MINEABLE_RESOURCE_TYPES = new Set(['stone', 'iron_ore', 'copper_ore', 'coal', 'spirit_ore', 'spirit_crystal', 'crystal_vein']);
const EDIBLE_FOOD_ORDER = Object.freeze(['spirit_meal', 'cooked_rice', 'spirit_stew', 'canned_food', 'berry', 'rice', 'fish']);

// ============================================================================
// 1. 通用工具函数
// ============================================================================

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isPlainObject(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function hasForbiddenKeyRecursive(obj, depth = 0) {
  if (depth > 8 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (hasForbiddenKeyRecursive(obj[i], depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasForbiddenKeyRecursive(obj[k], depth + 1)) return true;
  }
  return false;
}

function tileKey(tx, ty) {
  return `${Math.floor(tx)},${Math.floor(ty)}`;
}

function parseTileKey(key) {
  if (typeof key !== 'string') return null;
  const m = TILE_KEY_RE.exec(key);
  if (!m) return null;
  const tx = Number(m[1]);
  const ty = Number(m[2]);
  if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) return null;
  if (Math.abs(tx) > MAX_COORD || Math.abs(ty) > MAX_COORD) return null;
  return { tx, ty, key: `${tx},${ty}` };
}

function isValidCropId(cropId) {
  return typeof cropId === 'string' && cropId.length > 0 && Object.prototype.hasOwnProperty.call(CROPS, cropId);
}

function isPermanentLivingDisciple(d) {
  return !!(
    d && typeof d === 'object'
    && !d.dead
    && !d._isAllyReinforcement
    && !d.isAllyReinforcement
    && Number(d.hp) > 0
  );
}

function getSurfaceWorld(game) {
  return game?.worlds?.surface || null;
}

function getWorldTileSafe(world, tx, ty) {
  if (!world) return null;
  if (typeof WorldMod.getTile === 'function') {
    return WorldMod.getTile(world, tx, ty, false);
  }
  return world.tiles?.[ty]?.[tx] || null;
}

function getSectCenterPx(game) {
  const world = getSurfaceWorld(game);
  const tx = Number.isFinite(world?.spawnX) ? Math.floor(world.spawnX) : 44;
  const ty = Number.isFinite(world?.spawnY) ? Math.floor(world.spawnY) : 44;
  return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
}

function isRainyWeather(game) {
  const w = game?.weather;
  if (!w) return false;
  if (typeof w === 'string') return w === 'rain' || w === 'storm';
  return w.id === 'rain' || w.id === 'storm' || w.isRain === true;
}

// ============================================================================
// 2. 殖民地状态初始化与 O(1) 空间索引维护
// ============================================================================

function attachRuntimeIndices(state) {
  const primaryIndex = new Map();
  const homeIndex = new Map();

  for (const z of state.zones) {
    if (!z || typeof z !== 'object') continue;
    const isHome = z.kind === 'home';
    const tileSet = new Set();
    const deduped = [];
    for (const rawKey of (Array.isArray(z.tiles) ? z.tiles : [])) {
      const parsed = parseTileKey(rawKey);
      if (!parsed || tileSet.has(parsed.key)) continue;
      tileSet.add(parsed.key);
      deduped.push(parsed.key);
      if (isHome) homeIndex.set(parsed.key, z);
      else primaryIndex.set(parsed.key, z);
    }
    z.tiles = deduped;
    Object.defineProperty(z, '_tileSet', {
      value: tileSet,
      writable: true,
      enumerable: false,
      configurable: true,
    });
  }

  Object.defineProperty(state, '_primaryIndex', {
    value: primaryIndex,
    writable: true,
    enumerable: false,
    configurable: true,
  });
  Object.defineProperty(state, '_homeIndex', {
    value: homeIndex,
    writable: true,
    enumerable: false,
    configurable: true,
  });
  return state;
}

export function createColonyState() {
  const st = {
    v: 1,
    nextZoneSeq: 1,
    zones: [],
  };
  return attachRuntimeIndices(st);
}

export function ensureColonyState(game) {
  if (!game || typeof game !== 'object') return createColonyState();
  if (!game.colony || typeof game.colony !== 'object' || !Array.isArray(game.colony.zones)) {
    game.colony = createColonyState();
  }
  const st = game.colony;
  if (!Number.isSafeInteger(st.v) || st.v < 1) st.v = 1;
  if (!Number.isSafeInteger(st.nextZoneSeq) || st.nextZoneSeq < 1) st.nextZoneSeq = 1;
  if (!(st._primaryIndex instanceof Map) || !(st._homeIndex instanceof Map)) {
    attachRuntimeIndices(st);
  }
  return st;
}

export function resetColonyState(game) {
  if (!game || typeof game !== 'object') return createColonyState();
  game.colony = createColonyState();
  for (const d of game.disciples || []) {
    if (!d || typeof d !== 'object') continue;
    d.drafted = false;
    d.draftOrder = null;
    d._draftTargetRef = null;
    d.activeZoneTask = null;
    d.inspiration = null;
    d.mentalState = null;
    d.inspirationCd = 0;
    d.mentalBreakCd = 0;
    d._catharsisTimer = 0;
  }
  return game.colony;
}

// ============================================================================
// 3. 拖拽划区系统（种植区 / 储存区 / 家园区 / 采伐区）
// ============================================================================

function countTotalZoneTiles(st) {
  let total = 0;
  for (const z of st.zones) {
    total += Array.isArray(z?.tiles) ? z.tiles.length : 0;
  }
  return total;
}

function removeKeyFromZone(st, zone, key) {
  if (!zone || !zone._tileSet?.has(key)) return false;
  zone._tileSet.delete(key);
  const idx = zone.tiles.indexOf(key);
  if (idx >= 0) zone.tiles.splice(idx, 1);
  if (zone.kind === 'home') {
    if (st._homeIndex.get(key) === zone) st._homeIndex.delete(key);
  } else if (st._primaryIndex.get(key) === zone) {
    st._primaryIndex.delete(key);
  }
  return true;
}

function pruneEmptyZones(st) {
  const pruned = [];
  for (let i = st.zones.length - 1; i >= 0; i--) {
    const z = st.zones[i];
    if (!z || !Array.isArray(z.tiles) || z.tiles.length === 0) {
      if (z?.id) pruned.push(z.id);
      st.zones.splice(i, 1);
    }
  }
  return pruned;
}

/**
 * 拖拽划定区域矩形（支持反方向拖拽，自动归一化 min..max）：
 * - home 为覆盖层（可与种植区/储存区共存，默认合并至既有家园区）；
 * - growing / stockpile / harvest_mine 为互斥主区域层，新划格自动从冲突旧主区移除并清理空区。
 */
export function addZoneRect(game, kind, x1, y1, x2, y2, opts = {}) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  if (typeof kind !== 'string' || !ZONE_KIND_SET.has(kind)) {
    return { ok: false, reason: 'invalid_zone_kind' };
  }
  if (![x1, y1, x2, y2].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return { ok: false, reason: 'invalid_coords' };
  }

  const st = ensureColonyState(game);
  const minX = Math.floor(Math.min(x1, x2));
  const maxX = Math.floor(Math.max(x1, x2));
  const minY = Math.floor(Math.min(y1, y2));
  const maxY = Math.floor(Math.max(y1, y2));

  if (Math.abs(minX) > MAX_COORD || Math.abs(maxX) > MAX_COORD || Math.abs(minY) > MAX_COORD || Math.abs(maxY) > MAX_COORD) {
    return { ok: false, reason: 'coords_out_of_bounds' };
  }

  const area = (maxX - minX + 1) * (maxY - minY + 1);
  if (area <= 0 || area > MAX_RECT_TILES) {
    return { ok: false, reason: 'rect_too_large', maxTiles: MAX_RECT_TILES };
  }

  const world = getSurfaceWorld(game);
  const candidateKeys = [];
  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      if (world && !world.isInfinite) {
        const w = Number.isFinite(world.width) ? world.width : 88;
        const h = Number.isFinite(world.height) ? world.height : 88;
        if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
      }
      candidateKeys.push(tileKey(tx, ty));
    }
  }
  if (candidateKeys.length === 0) {
    return { ok: false, reason: 'no_valid_tiles' };
  }

  const def = ZONE_DEFS[kind];
  const isHome = kind === 'home';

  // 查找是否合并至已有区域
  let targetZone = null;
  if (typeof opts.zoneId === 'string' && opts.zoneId) {
    const found = st.zones.find((z) => z.id === opts.zoneId && z.kind === kind);
    if (found) targetZone = found;
  } else if (isHome && opts.merge !== false) {
    targetZone = st.zones.find((z) => z.kind === 'home') || null;
  }

  if (!targetZone) {
    if (st.zones.length >= MAX_ZONES) {
      return { ok: false, reason: 'max_zones_reached', maxZones: MAX_ZONES };
    }
    const seq = st.nextZoneSeq++;
    const cropId = (kind === 'growing' && isValidCropId(opts.cropId))
      ? opts.cropId
      : (kind === 'growing' ? def.defaultCropId : null);
    let allowedCategories = null;
    if (kind === 'stockpile') {
      if (Array.isArray(opts.allowedCategories)) {
        allowedCategories = Array.from(new Set(opts.allowedCategories.filter((c) => ITEM_CATEGORY_SET.has(c))));
      } else {
        allowedCategories = [...ITEM_CATEGORY_ORDER];
      }
    }
    const customName = (typeof opts.name === 'string' && opts.name.trim())
      ? opts.name.trim().slice(0, 32)
      : (isHome ? def.name : `${def.name} #${seq}`);

    targetZone = {
      id: `zone_${kind}_${seq}`,
      kind,
      name: customName,
      tiles: [],
      ...(kind === 'growing' ? { cropId } : {}),
      ...(kind === 'stockpile' ? { allowedCategories } : {}),
      createdDay: Math.max(1, Math.floor(Number(game.day) || 1)),
    };
    Object.defineProperty(targetZone, '_tileSet', {
      value: new Set(),
      writable: true,
      enumerable: false,
      configurable: true,
    });
    st.zones.push(targetZone);
  } else if (kind === 'growing' && isValidCropId(opts.cropId)) {
    targetZone.cropId = opts.cropId;
  } else if (kind === 'stockpile' && Array.isArray(opts.allowedCategories)) {
    targetZone.allowedCategories = Array.from(new Set(opts.allowedCategories.filter((c) => ITEM_CATEGORY_SET.has(c))));
  }

  let currentTotal = countTotalZoneTiles(st);
  let addedCount = 0;
  let removedFromOther = 0;
  const idxMap = isHome ? st._homeIndex : st._primaryIndex;

  for (const key of candidateKeys) {
    const existing = idxMap.get(key);
    if (existing === targetZone) continue;
    if (existing && existing !== targetZone) {
      if (removeKeyFromZone(st, existing, key)) {
        removedFromOther++;
        currentTotal--;
      }
    }
    if (currentTotal >= MAX_TOTAL_ZONE_TILES) break;
    targetZone._tileSet.add(key);
    targetZone.tiles.push(key);
    idxMap.set(key, targetZone);
    addedCount++;
    currentTotal++;
  }

  const prunedZones = pruneEmptyZones(st);
  if (targetZone.tiles.length === 0) {
    return { ok: false, reason: 'zone_tile_cap_reached' };
  }
  return { ok: true, zone: targetZone, addedCount, removedFromOther, prunedZones };
}

/** 框选擦除区域格子（可按 opts.kind 仅擦除指定类型，空区自动销毁） */
export function removeZoneTiles(game, x1, y1, x2, y2, opts = {}) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  if (![x1, y1, x2, y2].every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return { ok: false, reason: 'invalid_coords' };
  }
  const st = ensureColonyState(game);
  const minX = Math.floor(Math.min(x1, x2));
  const maxX = Math.floor(Math.max(x1, x2));
  const minY = Math.floor(Math.min(y1, y2));
  const maxY = Math.floor(Math.max(y1, y2));
  const area = (maxX - minX + 1) * (maxY - minY + 1);
  if (area <= 0 || area > MAX_RECT_TILES) {
    return { ok: false, reason: 'rect_too_large' };
  }

  const filterKind = (typeof opts.kind === 'string' && ZONE_KIND_SET.has(opts.kind)) ? opts.kind : null;
  let removedCount = 0;

  for (let ty = minY; ty <= maxY; ty++) {
    for (let tx = minX; tx <= maxX; tx++) {
      const key = tileKey(tx, ty);
      if (!filterKind || filterKind !== 'home') {
        const pz = st._primaryIndex.get(key);
        if (pz && (!filterKind || pz.kind === filterKind)) {
          if (removeKeyFromZone(st, pz, key)) removedCount++;
        }
      }
      if (!filterKind || filterKind === 'home') {
        const hz = st._homeIndex.get(key);
        if (hz && removeKeyFromZone(st, hz, key)) removedCount++;
      }
    }
  }

  const prunedZones = pruneEmptyZones(st);
  return { ok: true, removedCount, prunedZones };
}

/** O(1) 查询指定地块所属区域（传 kind 时精确筛选；未传时优先返回主区域，其次返回家园区） */
export function getZoneAtTile(game, tx, ty, kind = null) {
  if (!game || !Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const st = ensureColonyState(game);
  const key = tileKey(tx, ty);
  if (kind === 'home') return st._homeIndex.get(key) || null;
  if (kind && ZONE_KIND_SET.has(kind)) {
    const z = st._primaryIndex.get(key);
    return (z && z.kind === kind) ? z : null;
  }
  return st._primaryIndex.get(key) || st._homeIndex.get(key) || null;
}

/** O(1) 查询覆盖指定地块的全部区域（主区 + 家园区，0~2 项） */
export function getZonesAtTile(game, tx, ty) {
  if (!game || !Number.isFinite(tx) || !Number.isFinite(ty)) return [];
  const st = ensureColonyState(game);
  const key = tileKey(tx, ty);
  const out = [];
  const pz = st._primaryIndex.get(key);
  if (pz) out.push(pz);
  const hz = st._homeIndex.get(key);
  if (hz) out.push(hz);
  return out;
}

/** 修改种植区目标灵植作物 */
export function setGrowingZoneCrop(game, zoneId, cropId) {
  if (!game || typeof zoneId !== 'string') return { ok: false, reason: 'invalid_args' };
  if (!isValidCropId(cropId)) return { ok: false, reason: 'invalid_crop_id' };
  const st = ensureColonyState(game);
  const zone = st.zones.find((z) => z.id === zoneId);
  if (!zone) return { ok: false, reason: 'zone_not_found' };
  if (zone.kind !== 'growing') return { ok: false, reason: 'not_growing_zone' };
  zone.cropId = cropId;
  return { ok: true, zone, cropId, cropName: CROPS[cropId]?.name || cropId };
}

/** 批量设置储存区允许存放的 8 大物品分类 */
export function setStockpileCategories(game, zoneId, categories) {
  if (!game || typeof zoneId !== 'string' || !Array.isArray(categories)) {
    return { ok: false, reason: 'invalid_args' };
  }
  const st = ensureColonyState(game);
  const zone = st.zones.find((z) => z.id === zoneId);
  if (!zone) return { ok: false, reason: 'zone_not_found' };
  if (zone.kind !== 'stockpile') return { ok: false, reason: 'not_stockpile_zone' };
  const valid = [];
  for (const c of categories) {
    if (typeof c !== 'string' || !ITEM_CATEGORY_SET.has(c)) {
      return { ok: false, reason: 'invalid_category', category: c };
    }
    if (!valid.includes(c)) valid.push(c);
  }
  zone.allowedCategories = valid;
  return { ok: true, zone, allowedCategories: [...valid] };
}

/** 单项勾选/取消储存区允许品类 */
export function toggleStockpileCategory(game, zoneId, categoryKey, allowed = null) {
  if (!game || typeof zoneId !== 'string' || !ITEM_CATEGORY_SET.has(categoryKey)) {
    return { ok: false, reason: 'invalid_args' };
  }
  const st = ensureColonyState(game);
  const zone = st.zones.find((z) => z.id === zoneId && z.kind === 'stockpile');
  if (!zone) return { ok: false, reason: 'zone_not_found' };
  if (!Array.isArray(zone.allowedCategories)) zone.allowedCategories = [...ITEM_CATEGORY_ORDER];
  const has = zone.allowedCategories.includes(categoryKey);
  const next = allowed === null ? !has : Boolean(allowed);
  if (next && !has) zone.allowedCategories.push(categoryKey);
  else if (!next && has) zone.allowedCategories = zone.allowedCategories.filter((c) => c !== categoryKey);
  return { ok: true, zone, categoryKey, allowed: next, allowedCategories: [...zone.allowedCategories] };
}

/** 判定物品是否允许放入指定储存区（基于 config.js 唯一权威 8 大分类） */
export function isItemAllowedInStockpile(zone, itemId) {
  if (!zone || zone.kind !== 'stockpile' || !itemId) return false;
  if (!Array.isArray(zone.allowedCategories) || zone.allowedCategories.length === 0) return false;
  const cat = getItemCategory(itemId);
  return zone.allowedCategories.includes(cat);
}

// ============================================================================
// 4. 门人 1–4 级工作优先级表（0 禁用 / 1 最高 ~ 4 最低）
// ============================================================================

function getDefaultPrioritiesForRole(role = 'worker') {
  if (role === 'soldier') {
    return { guard: 1, doctor: 2, farm: 0, build: 3, mine: 0, chop: 0, craft: 0, haul: 3 };
  }
  return { guard: 3, doctor: 2, farm: 2, build: 2, mine: 2, chop: 2, craft: 2, haul: 3 };
}

function syncLegacyJobsFromPriorities(d) {
  if (!d || !d.workPriorities) return;
  if (!d.jobs || typeof d.jobs !== 'object' || Array.isArray(d.jobs)) d.jobs = {};
  const p = d.workPriorities;
  d.jobs.guard = p.guard > 0;
  d.jobs.doctor = p.doctor > 0;
  d.jobs.farm = p.farm > 0;
  d.jobs.build = p.build > 0;
  d.jobs.repair = p.build > 0;
  d.jobs.mine = p.mine > 0;
  d.jobs.chop = p.chop > 0;
  d.jobs.craft = p.craft > 0;
  d.jobs.research = p.craft > 0;
  d.jobs.haul = p.haul > 0;
}

/** 初始化或规范化门人 1–4 级工作优先级表（0 禁用 / 1 最高 / 4 最低） */
export function ensureDisciplePriorities(d) {
  const defaults = getDefaultPrioritiesForRole(d?.role);
  if (!d || typeof d !== 'object') return { ...defaults };
  const raw = isPlainObject(d.workPriorities) ? d.workPriorities : null;
  const normalized = {};
  for (const key of WORK_JOB_KEYS) {
    const val = raw ? raw[key] : undefined;
    if (typeof val === 'number' && Number.isSafeInteger(val) && val >= 0 && val <= 4) {
      normalized[key] = val;
    } else if (d.jobs && typeof d.jobs[key] === 'boolean') {
      normalized[key] = d.jobs[key] ? (defaults[key] || 2) : 0;
    } else {
      normalized[key] = defaults[key];
    }
  }
  d.workPriorities = normalized;
  syncLegacyJobsFromPriorities(d);
  return d.workPriorities;
}

/** 为指定门人设定某工种优先级（0=禁用, 1=最高, 2, 3, 4=最低） */
export function setDisciplePriority(d, jobKey, level) {
  if (!d || typeof d !== 'object') return { ok: false, reason: 'invalid_disciple' };
  if (typeof jobKey !== 'string' || !WORK_JOB_SET.has(jobKey)) {
    return { ok: false, reason: 'invalid_job_key' };
  }
  if (typeof level !== 'number' || !Number.isSafeInteger(level) || level < 0 || level > 4) {
    return { ok: false, reason: 'invalid_priority_level' };
  }
  const prios = ensureDisciplePriorities(d);
  prios[jobKey] = level;
  syncLegacyJobsFromPriorities(d);
  return { ok: true, jobKey, level, priorities: { ...prios } };
}

/**
 * 从可用工种列表/任务列表/映射中，按 1 > 2 > 3 > 4 优先级（同级按左至右工种序）挑出最高优先级任务：
 * - 优先级为 0 的工种严格跳过；
 * - 支持传入 string[]、{ jobKey|job|type }[] 或 Record<jobKey, truthy>；
 * - 门人处于征召态或停工散心时返回 null（除非 opts.ignoreState === true）。
 */
export function pickHighestPriorityJob(game, d, availableJobs, opts = {}) {
  if (!isPermanentLivingDisciple(d)) return null;
  if (!opts.ignoreState && (d.drafted === true || d.mentalState?.active)) return null;
  const prios = ensureDisciplePriorities(d);

  const entries = [];
  if (Array.isArray(availableJobs)) {
    for (const item of availableJobs) {
      if (typeof item === 'string') {
        if (WORK_JOB_SET.has(item)) entries.push({ key: item, value: item });
      } else if (item && typeof item === 'object') {
        const key = item.jobKey || item.job || item.type;
        if (typeof key === 'string' && WORK_JOB_SET.has(key)) {
          entries.push({ key, value: item });
        }
      }
    }
  } else if (isPlainObject(availableJobs)) {
    for (const key of WORK_JOB_KEYS) {
      if (availableJobs[key]) entries.push({ key, value: key });
    }
  }
  if (entries.length === 0) return null;

  let best = null;
  let bestPrio = 99;
  let bestOrder = 99;

  for (const entry of entries) {
    // Research shares the legacy craft slot for old saves, but has an independent
    // rank in the work matrix. An explicit zero must not inherit craft priority.
    const rank = entry.value?.kind === 'research' ? d.colonyWorkPriorities?.research : null;
    const lvl = Number.isInteger(rank) ? rank : prios[entry.key] || 0;
    if (lvl <= 0) continue;
    const ord = WORK_JOB_KEYS.indexOf(entry.key);
    if (lvl < bestPrio || (lvl === bestPrio && ord < bestOrder)) {
      bestPrio = lvl;
      bestOrder = ord;
      best = entry.value;
    }
  }
  return best;
}

/**
 * 综合门人 1–4 级工作优先级与宗门全部划区，为门人分配下一项可执行区域任务：
 * 优先级 1 < 2 < 3 < 4 严格主导，同级按工种序与最近距离决胜。
 */
export function getNextZoneTaskForDisciple(game, disciple, opts = {}) {
  if (!game || !isPermanentLivingDisciple(disciple)) return null;
  if (!opts.ignoreState && (disciple.drafted === true || disciple.mentalState?.active)) return null;
  const st = ensureColonyState(game);
  if (st.zones.length === 0) return null;

  const prios = ensureDisciplePriorities(disciple);
  const world = getSurfaceWorld(game);
  const dx0 = Number.isFinite(disciple.x) ? disciple.x : 0;
  const dy0 = Number.isFinite(disciple.y) ? disciple.y : 0;

  const ownerId = disciple.id ?? disciple.name ?? 'disciple';
  let bestTask = null;
  let bestPrio = 99;
  let bestOrder = 99;
  let bestZoneRank = -1;
  let bestDist = Infinity;

  const consider = (task) => {
    const lvl = prios[task.jobKey] || 0;
    if (lvl <= 0) return;
    const rKey = task.reserveKey || makeTaskTargetKey(task.jobKey === 'farm' ? 'farm' : task.action || task.jobKey, task.tx ?? 0, task.ty ?? 0);
    if (!opts.ignoreReservations && isTargetReservedByOther(game, ownerId, rKey)) return;
    const ord = WORK_JOB_KEYS.indexOf(task.jobKey);
    const zRank = Number.isFinite(task.zonePriority) ? task.zonePriority : 2;
    const dist = Math.hypot((task.x ?? 0) - dx0, (task.y ?? 0) - dy0);
    if (
      lvl < bestPrio
      || (lvl === bestPrio && ord < bestOrder)
      || (lvl === bestPrio && ord === bestOrder && zRank > bestZoneRank)
      || (lvl === bestPrio && ord === bestOrder && zRank === bestZoneRank && dist < bestDist)
    ) {
      bestPrio = lvl;
      bestOrder = ord;
      bestZoneRank = zRank;
      bestDist = dist;
      bestTask = { ...task, reserveKey: rKey, priority: lvl, dist: Math.round(dist) };
    }
  };

  for (const zone of st.zones) {
    if (!zone || !Array.isArray(zone.tiles) || zone.tiles.length === 0) continue;

    // 1) 家园区：灭火 > 修补受损建筑 > 修筑蓝图 > 清扫污渍（build）
    if (zone.kind === 'home' && prios.build > 0 && world) {
      for (const key of zone.tiles) {
        const pt = parseTileKey(key);
        if (!pt) continue;
        const tile = getWorldTileSafe(world, pt.tx, pt.ty);
        if (!tile) continue;
        const wx = pt.tx * TILE_SIZE + 16;
        const wy = pt.ty * TILE_SIZE + 16;
        if (tile.burning || (Number(tile.fire) || 0) > 0) {
          consider({ jobKey: 'build', action: 'extinguish', kind: 'home', zoneId: zone.id, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
        } else if (tile.building && !tile.building.hostile) {
          const b = tile.building;
          if (b.blueprint || b.isBlueprint) {
            consider({ jobKey: 'build', action: 'construct', kind: 'home', zoneId: zone.id, buildingId: b.id, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
          } else if (Number.isFinite(b.hp) && Number.isFinite(b.maxHp) && b.hp > 0 && b.hp < b.maxHp) {
            consider({ jobKey: 'build', action: 'repair', kind: 'home', zoneId: zone.id, buildingId: b.id, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
          }
        } else if ((Number(tile.filth) || 0) > 0) {
          consider({ jobKey: 'build', action: 'clean', kind: 'home', zoneId: zone.id, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
        }
      }
      continue;
    }

    // 2) 种植区：成熟收割 > 缺水浇灌 > 空地播种（farm）
    if (zone.kind === 'growing' && prios.farm > 0 && world) {
      const targetCropId = isValidCropId(zone.cropId) ? zone.cropId : 'rice';
      for (const key of zone.tiles) {
        const pt = parseTileKey(key);
        if (!pt) continue;
        const tile = getWorldTileSafe(world, pt.tx, pt.ty);
        if (!tile) continue;
        const wx = pt.tx * TILE_SIZE + 16;
        const wy = pt.ty * TILE_SIZE + 16;
        if (tile.crop) {
          const maxG = Number(tile.crop.maxGrowth) || 100;
          if ((Number(tile.crop.growth) || 0) >= maxG) {
            consider({ jobKey: 'farm', action: 'harvest', kind: 'growing', zoneId: zone.id, cropId: tile.crop.id || targetCropId, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
          } else if (!tile.watered && !tile.draining) {
            consider({ jobKey: 'farm', action: 'water', kind: 'growing', zoneId: zone.id, cropId: tile.crop.id || targetCropId, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
          }
        } else {
          const blocked = tile.building
            || tile.resource
            || (typeof WorldMod.hasMountainRock === 'function' && WorldMod.hasMountainRock(tile))
            || tile.ground === 'water'
            || tile.ground === 'lava_moat'
            || tile.ground === 'void_space'
            || tile.ground === 'ruin_wall';
          if (!blocked && discipleSeed(game, tile, targetCropId, true)) {
            consider({ jobKey: 'farm', action: 'plant', kind: 'growing', zoneId: zone.id, cropId: targetCropId, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
          }
        }
      }
      continue;
    }

    // 3) 采伐区：山体矿岩（mine）与林木灵竹（chop）
    if (zone.kind === 'harvest_mine' && (prios.mine > 0 || prios.chop > 0) && world) {
      for (const key of zone.tiles) {
        const pt = parseTileKey(key);
        if (!pt) continue;
        const tile = getWorldTileSafe(world, pt.tx, pt.ty);
        if (!tile) continue;
        const wx = pt.tx * TILE_SIZE + 16;
        const wy = pt.ty * TILE_SIZE + 16;
        const hasRock = typeof WorldMod.hasMountainRock === 'function'
          ? WorldMod.hasMountainRock(tile)
          : !!(tile.rock && tile.rock.hp > 0);
        if (hasRock && prios.mine > 0) {
          consider({
            jobKey: 'mine',
            action: 'mine_rock',
            kind: 'harvest_mine',
            zoneId: zone.id,
            rockType: tile.rock?.type || 'granite',
            tx: pt.tx,
            ty: pt.ty,
            x: wx,
            y: wy,
          });
        } else if (tile.resource && Number(tile.resource.hp ?? 1) > 0) {
          const rType = tile.resource.type;
          if (MINEABLE_RESOURCE_TYPES.has(rType) && prios.mine > 0) {
            consider({ jobKey: 'mine', action: 'mine_ore', kind: 'harvest_mine', zoneId: zone.id, resourceType: rType, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
          } else if (CHOPPABLE_RESOURCE_TYPES.has(rType) && prios.chop > 0) {
            consider({ jobKey: 'chop', action: 'chop_tree', kind: 'harvest_mine', zoneId: zone.id, resourceType: rType, tx: pt.tx, ty: pt.ty, x: wx, y: wy });
          }
        }
      }
      continue;
    }

    // 4) 储存区：将地上散落且匹配勾选品类的掉落物搬运入库（haul，按 1~4 储存区优先级梯度排序）
    if (zone.kind === 'stockpile' && prios.haul > 0 && Array.isArray(game.lootDrops) && game.lootDrops.length > 0) {
      const anchor = parseTileKey(zone.tiles[0]);
      if (!anchor) continue;
      const destX = anchor.tx * TILE_SIZE + 16;
      const destY = anchor.ty * TILE_SIZE + 16;
      const zonePriority = getStockpilePriority(game, zone.id);
      for (let dIdx = 0; dIdx < game.lootDrops.length; dIdx++) {
        const drop = game.lootDrops[dIdx];
        if (!drop || drop.collected || drop.visualOnly || drop.settled || drop.magnetizing || !drop.itemId) continue;
        if ((drop.age || 0) < (drop.pickupDelay || 0) || (drop._claimedBy && drop._claimUntil > drop.age)) continue;
        if (drop.layer && drop.layer !== 'surface') continue;
        if (!isItemAllowedInStockpile(zone, drop.itemId)) continue;
        const dtx = Math.floor((Number(drop.x) || 0) / TILE_SIZE);
        const dty = Math.floor((Number(drop.y) || 0) / TILE_SIZE);
        // 若掉落物已在允许该品类且优先级不低于目标的储存区内则无需重复搬运
        const existingStock = getZoneAtTile(game, dtx, dty, 'stockpile');
        if (existingStock && isItemAllowedInStockpile(existingStock, drop.itemId)
            && getStockpilePriority(game, existingStock.id) >= zonePriority) continue;
        const dropKey = drop.id != null ? String(drop.id) : `${drop.itemId}_${Math.round(drop.x || 0)}_${Math.round(drop.y || 0)}_${dIdx}`;
        consider({
          jobKey: 'haul',
          action: 'haul_to_stockpile',
          kind: 'stockpile',
          zoneId: zone.id,
          zonePriority,
          reserveKey: makeTaskTargetKey('haul', dtx, dty, dropKey),
          itemId: drop.itemId,
          dropId: drop.id,
          qty: Math.max(1, Math.floor(Number(drop.qty) || 1)),
          fromX: Number(drop.x) || destX,
          fromY: Number(drop.y) || destY,
          tx: anchor.tx,
          ty: anchor.ty,
          x: destX,
          y: destY,
        });
      }
    }
  }

  if (bestTask && !opts.peekOnly && !opts.ignoreReservations && bestTask.reserveKey) {
    reserveTaskTarget(game, ownerId, bestTask.reserveKey, 12);
  }
  return bestTask;
}

// ============================================================================
// 5. 门人四维需求、心情思绪、正面灵感、克制情绪波动与一键「征召」点控
// ============================================================================

export function ensureDiscipleNeeds(d) {
  if (!d || typeof d !== 'object') {
    return { hunger: 88, rest: 88, recreation: 82, comfort: 70 };
  }
  const raw = isPlainObject(d.needs) ? d.needs : {};
  const initHunger = Number.isFinite(raw.hunger)
    ? raw.hunger
    : (Number.isFinite(d.hunger) ? d.hunger : 88);
  d.needs = {
    hunger: clamp(Number(initHunger), 0, 100),
    rest: clamp(Number.isFinite(raw.rest) ? Number(raw.rest) : 88, 0, 100),
    recreation: clamp(Number.isFinite(raw.recreation) ? Number(raw.recreation) : 82, 0, 100),
    comfort: clamp(Number.isFinite(raw.comfort) ? Number(raw.comfort) : 70, 0, 100),
  };
  d.hunger = d.needs.hunger;
  if (!Number.isFinite(d.mood)) d.mood = 75;
  d.mood = clamp(d.mood, 0, 100);
  if (!Array.isArray(d.thoughts)) d.thoughts = [];
  if (!Number.isFinite(d.inspirationCd) || d.inspirationCd < 0) d.inspirationCd = 0;
  if (!Number.isFinite(d.mentalBreakCd) || d.mentalBreakCd < 0) d.mentalBreakCd = 0;
  if (!Number.isFinite(d._catharsisTimer) || d._catharsisTimer < 0) d._catharsisTimer = 0;
  d.drafted = Boolean(d.drafted);
  return d.needs;
}

function scanColonyShelterInfo(game, d) {
  const world = getSurfaceWorld(game);
  let inEnclosedBedroom = false;
  let inAnyRoom = false;
  let inSpiritArray = false;
  let hasWarmQuarters = false;
  let hasSectPalace = false;
  let nearCampfire = false;

  const tx = Number.isFinite(d.x) ? Math.floor(d.x / TILE_SIZE) : 44;
  const ty = Number.isFinite(d.y) ? Math.floor(d.y / TILE_SIZE) : 44;

  if (world) {
    try {
      const room = typeof WorldMod.getRoomAtTile === 'function' ? WorldMod.getRoomAtTile(world, tx, ty) : null;
      if (room) {
        inAnyRoom = true;
        if (room.type === 'bedroom' || room.kind === 'bedroom' || String(room.name || '').includes('厢房') || String(room.name || '').includes('居')) {
          inEnclosedBedroom = true;
          hasWarmQuarters = true;
        }
      }
      const arr = typeof WorldMod.getSpiritArrayAtTile === 'function' ? WorldMod.getSpiritArrayAtTile(world, tx, ty) : null;
      if (arr) inSpiritArray = true;
    } catch (_) {}

    const coords = world._buildingCoords;
    if (coords && typeof coords[Symbol.iterator] === 'function') {
      for (const key of coords) {
        const pt = parseTileKey(key);
        if (!pt) continue;
        const t = getWorldTileSafe(world, pt.tx, pt.ty);
        const b = t?.building;
        if (!b || b.blueprint || b.isBlueprint || b.hostile || !(Number(b.hp) > 0)) continue;
        if (b.id === 'house' || b.id === 'disciple_quarters' || b.id === 'bed') hasWarmQuarters = true;
        if (b.id === 'sect_palace') hasSectPalace = true;
        if (b.id === 'campfire' || b.id === 'spirit_lamp' || b.id === 'tea_table') {
          if (Math.hypot(pt.tx - tx, pt.ty - ty) <= 7) nearCampfire = true;
        }
      }
    }
  }

  const inHomeZone = !!getZoneAtTile(game, tx, ty, 'home');
  return { inEnclosedBedroom, inAnyRoom, inSpiritArray, hasWarmQuarters, hasSectPalace, nearCampfire, inHomeZone };
}

/** 计算门人当前逐条可读中文思绪列表与目标心情值（0–100） */
export function evaluateDiscipleThoughts(game, d, envOverride = null) {
  const needs = ensureDiscipleNeeds(d);
  const env = envOverride || scanColonyShelterInfo(game, d);
  const thoughts = [];
  const push = (id, label, delta) => {
    thoughts.push({ id, label, delta });
  };

  // 1. 居所与舒适度
  if (env.inEnclosedBedroom || env.hasWarmQuarters) {
    push('warm_quarters', '住进了温暖的弟子厢房', 12);
  } else if (needs.comfort >= 75) {
    push('cozy_comfort', '居所整洁舒心', 6);
  } else if (needs.comfort <= 25) {
    push('rough_camp', '露天简陋风餐露宿', -6);
  }

  // 2. 饮食饱腹
  if (needs.hunger >= 80) {
    push('fine_meal', '享用灵米仙膳', 8);
  } else if (needs.hunger <= 20) {
    push('starving', '极度饥饿', -15);
  } else if (needs.hunger <= 40) {
    push('hungry', '腹中饥饿', -8);
  }

  // 3. 精力作息
  if (needs.rest >= 80) {
    push('well_rested', '精力充沛神清气爽', 6);
  } else if (needs.rest <= 20) {
    push('exhausted', '精力透支疲惫不堪', -12);
  } else if (needs.rest <= 38) {
    push('tired', '劳作疲惫亟待歇息', -6);
  }

  // 4. 雅趣娱乐
  if (needs.recreation >= 80) {
    push('high_recreation', '闲情雅致心旷神怡', 6);
  } else if (needs.recreation <= 22) {
    push('low_recreation', '缺乏雅趣心神枯燥', -8);
  }

  // 5. 天时、宗门大殿、聚灵大阵与伤痛
  if (isRainyWeather(game) && !env.inAnyRoom) {
    push('wet_rain', '冒雨劳作湿冷', -6);
  }
  if (env.hasSectPalace) {
    push('sect_palace', '太初宗门大殿庇佑', 8);
  }
  if (env.inSpiritArray) {
    push('spirit_array', '聚灵大阵心境澄明', 10);
  }
  if (game?.isBloodMoon || game?.bloodMoonWave?.active) {
    push('blood_moon', '血月妖气侵扰', -8);
  }
  if (Number(d.maxHp) > 0 && Number(d.hp) / Number(d.maxHp) < 0.6) {
    push('wounded', '伤势未愈隐隐作痛', -8);
  }
  if (d.inspiration?.active) {
    push('inspiration_glow', `${d.inspiration.name}意气风发`, 8);
  }
  if ((d._catharsisTimer || 0) > 0) {
    push('catharsis', '散心释怀心境平复', 10);
  }

  // 6. 宗门集体记忆（至多纳入最近 2 条）
  if (Array.isArray(game?.sectMemories) && game.sectMemories.length > 0) {
    let addedMem = 0;
    for (let i = game.sectMemories.length - 1; i >= 0 && addedMem < 2; i--) {
      const m = game.sectMemories[i];
      if (!m || typeof m.label !== 'string' || !Number.isFinite(Number(m.delta))) continue;
      push(`mem_${m.tag || i}`, m.label.slice(0, 28), clamp(Math.round(Number(m.delta)), -15, 15));
      addedMem++;
    }
  }

  let totalDelta = 0;
  for (const t of thoughts) totalDelta += t.delta;
  const targetMood = clamp(Math.round(50 + totalDelta), 0, 100);
  return { thoughts, targetMood, env };
}

/** 读取门人当前正面灵感加成（制作速度 +40% / 战力 +25%） */
export function getDiscipleInspirationModifiers(d) {
  const ins = d?.inspiration;
  if (!ins || !ins.active || !(Number(ins.timer) > 0)) {
    return { active: false, id: null, name: null, craftSpeedMult: 1.0, combatDmgMult: 1.0, moveSpeedMult: 1.0, remainingSec: 0 };
  }
  const def = INSPIRATION_DEFS[ins.id] || INSPIRATION_DEFS.craft_inspiration;
  return {
    active: true,
    id: def.id,
    name: def.name,
    craftSpeedMult: def.craftSpeedMult,
    combatDmgMult: def.combatDmgMult,
    moveSpeedMult: def.moveSpeedMult,
    remainingSec: Number(Math.max(0, ins.timer).toFixed(1)),
  };
}

function tryFeedDiscipleFromStock(game, d) {
  if (!game?.inv || typeof game.inv !== 'object') return false;
  for (const itemId of EDIBLE_FOOD_ORDER) {
    const have = storedUnits(game, itemId);
    if (have > 0 && consumeLedgerStock(game, itemId, 1).ok) {
      d.needs.hunger = clamp(d.needs.hunger + (itemId === 'spirit_meal' ? ITEMS.spirit_meal.hunger : 48), 0, 100);
      d.hunger = d.needs.hunger;
      return true;
    }
  }
  return false;
}

/**
 * 每帧推进全体门人四维需求、心情收敛、思绪刷新、正面灵感（>=85）与克制停工散心（<=18）：
 * - 绝不触发毁坏建筑或误伤同门的恶性精神崩溃；
 * - 停工散心自动向篝火/宗门中心漫步恢复雅趣并定时自愈；
 * - 自动清理已阵亡目标的征召集火指令。
 */
export function stepColonyNeedsAndMood(game, dt, opts = {}) {
  if (!game || typeof game !== 'object' || !Number.isFinite(dt) || dt <= 0) return null;
  if (game.paused && !opts.force) return null;
  ensureColonyState(game);

  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const hour = Number.isFinite(game.timeOfDay) ? game.timeOfDay : 12;
  const isNight = hour >= 21 || hour < 6;
  const rainy = isRainyWeather(game);
  const sectCenter = getSectCenterPx(game);
  const surfaceEnemies = Array.isArray(game.enemies?.surface) ? game.enemies.surface : [];

  const summary = {
    updated: 0,
    inspirationsTriggered: [],
    mentalBreaksTriggered: [],
  };

  for (const d of game.disciples || []) {
    if (!isPermanentLivingDisciple(d) || d.away || d.onExpedition || (d.layer && d.layer !== 'surface')) continue;
    summary.updated++;

    ensureDisciplePriorities(d);
    const needs = ensureDiscipleNeeds(d);
    const env = scanColonyShelterInfo(game, d);

    // 1. 递减冷却与灵感/释怀倒计时
    if (d.inspirationCd > 0) d.inspirationCd = Math.max(0, d.inspirationCd - dt);
    if (d.mentalBreakCd > 0) d.mentalBreakCd = Math.max(0, d.mentalBreakCd - dt);
    if (d._catharsisTimer > 0) d._catharsisTimer = Math.max(0, d._catharsisTimer - dt);

    if (d.inspiration?.active) {
      d.inspiration.timer = Math.max(0, (Number(d.inspiration.timer) || 0) - dt);
      if (d.inspiration.timer <= 0) d.inspiration = null;
    }

    // 2. 四维需求自然演化
    const hungerMult = Number.isFinite(Number(d.trait?.hungerMult)) && Number(d.trait.hungerMult) > 0
      ? Number(d.trait.hungerMult)
      : 1.0;
    const isWorking = !isNight && !d.mentalState?.active && (d.drafted || d.activeZoneTask || d.state === '劳作中');

    needs.hunger = clamp(needs.hunger - dt * 0.28 * hungerMult, 0, 100);
    if (needs.hunger <= 28 && !opts.disableAutoEat) {
      tryFeedDiscipleFromStock(game, d);
    }
    d.hunger = needs.hunger;

    if (isNight || env.inEnclosedBedroom || d.mentalState?.active) {
      needs.rest = clamp(needs.rest + dt * (env.inEnclosedBedroom ? 2.6 : 1.6), 0, 100);
    } else {
      needs.rest = clamp(needs.rest - dt * (isWorking ? 0.26 : 0.14), 0, 100);
    }

    if (d.mentalState?.active || env.nearCampfire || isNight) {
      needs.recreation = clamp(needs.recreation + dt * (d.mentalState?.active ? 2.8 : 1.5), 0, 100);
    } else {
      needs.recreation = clamp(needs.recreation - dt * (isWorking ? 0.22 : 0.10), 0, 100);
    }

    const comfortTarget = env.inEnclosedBedroom
      ? 92
      : (env.hasWarmQuarters ? 82 : (env.inHomeZone ? 70 : (rainy ? 26 : 56)));
    needs.comfort = clamp(needs.comfort + (comfortTarget - needs.comfort) * Math.min(1, dt * 0.35), 0, 100);

    // 3. 思绪刷新与心情收敛（0–100）
    const { thoughts, targetMood } = evaluateDiscipleThoughts(game, d, env);
    d.thoughts = thoughts;
    const convergeStep = opts.instantMood ? 1 : Math.min(1, dt * 0.45);
    d.mood = clamp(Number((d.mood + (targetMood - d.mood) * convergeStep).toFixed(2)), 0, 100);

    // 4. 正面灵感触发（mood >= 85）
    if (
      !d.inspiration?.active
      && !d.mentalState?.active
      && d.inspirationCd <= 0
      && d.mood >= 85
    ) {
      const chance = clamp(dt * 0.015, 0, 0.35);
      if (opts.forceInspiration || rng() < chance) {
        const chosenId = (typeof opts.forceInspiration === 'string' && Object.prototype.hasOwnProperty.call(INSPIRATION_DEFS, opts.forceInspiration))
          ? opts.forceInspiration
          : (d.role === 'soldier' ? 'combat_inspiration' : 'craft_inspiration');
        const def = INSPIRATION_DEFS[chosenId];
        d.inspiration = {
          active: true,
          id: def.id,
          name: def.name,
          timer: def.duration,
          maxTimer: def.duration,
        };
        d.inspirationCd = 240;
        summary.inspirationsTriggered.push({ discipleId: d.id, name: d.name, inspirationId: def.id });
        game.addLog?.(`【${d.name}】心境澄明，触发「${def.name}」（${def.desc}）`, 'gold');
        game.toast?.(`${d.name} 触发「${def.name}」！`, 'good');
      }
    }

    // 5. 克制可控的停工散心（mood <= 18，绝不破坏建筑或伤害同门）
    if (d.mentalState?.active) {
      d.mentalState.timer = Math.max(0, (Number(d.mentalState.timer) || 0) - dt);
      // 温和漫步向宗门中心/篝火散心
      if (Number.isFinite(d.x) && Number.isFinite(d.y)) {
        const destX = Number.isFinite(d.mentalState.calmX) ? d.mentalState.calmX : sectCenter.x;
        const destY = Number.isFinite(d.mentalState.calmY) ? d.mentalState.calmY : sectCenter.y;
        const dist = Math.hypot(destX - d.x, destY - d.y);
        if (dist > 36) {
          const step = Math.min(dist, 46 * dt);
          d.x += ((destX - d.x) / dist) * step;
          d.y += ((destY - d.y) / dist) * step;
        }
      }
      if (d.mentalState.timer <= 0 || d.mood >= 35) {
        d.mentalState = null;
        d._catharsisTimer = 90;
        d.mentalBreakCd = 180;
        if (!d.drafted) d.state = '巡视中';
        game.addLog?.(`【${d.name}】散心归来，心绪已然平复。`, 'good');
      }
    } else if (!d.drafted && d.mentalBreakCd <= 0 && d.mood <= 18) {
      const breakChance = clamp(dt * 0.03, 0, 0.45);
      if (opts.forceMentalBreak || rng() < breakChance) {
        const mdef = MENTAL_STATE_DEFS.irritable_wander;
        d.activeZoneTask = null;
        d.mentalState = {
          active: true,
          id: mdef.id,
          name: mdef.name,
          timer: mdef.duration,
          maxTimer: mdef.duration,
          calmX: sectCenter.x,
          calmY: sectCenter.y,
        };
        d.state = '停工散心';
        summary.mentalBreaksTriggered.push({ discipleId: d.id, name: d.name, mentalStateId: mdef.id });
        game.addLog?.(`【${d.name}】心绪烦躁，暂离工位前往宗门篝火旁散心片刻。`, 'warn');
      }
    }

    // 6. 校验征召集火目标是否仍存活
    if (d.drafted && d.draftOrder?.type === 'attack') {
      let target = d._draftTargetRef;
      if (!target && d.draftOrder.targetId !== null && d.draftOrder.targetId !== undefined) {
        target = surfaceEnemies.find((e) => e && Number(e.hp) > 0 && (e.id === d.draftOrder.targetId || e.netId === d.draftOrder.targetId)) || null;
        d._draftTargetRef = target;
      }
      if (!target || !(Number(target.hp) > 0)) {
        d._draftTargetRef = null;
        d.draftOrder = { type: 'hold', x: Number(d.x) || 0, y: Number(d.y) || 0 };
      } else {
        d.draftOrder.x = Math.round(Number(target.x) || 0);
        d.draftOrder.y = Math.round(Number(target.y) || 0);
      }
    }
  }

  return summary;
}

/** 一键切换门人「征召（drafted）」态：征召后立即中断一切劳作，听从玩家右键走位与集火 */
export function setDiscipleDrafted(d, flag) {
  if (!isPermanentLivingDisciple(d)) return { ok: false, reason: 'invalid_disciple' };
  const next = Boolean(flag);
  d.drafted = next;
  if (next) {
    d.activeZoneTask = null;
    d.mentalState = null;
    d._draftTargetRef = null;
    d.state = '征召待命';
    d.draftOrder = {
      type: 'hold',
      x: Math.round(Number(d.x) || 0),
      y: Math.round(Number(d.y) || 0),
    };
  } else {
    d._draftTargetRef = null;
    d.draftOrder = null;
    d.state = '巡视中';
  }
  return { ok: true, drafted: d.drafted, order: d.draftOrder };
}

/** 向已征召门人下达右键精准走位指令（可选 opts.autoDraft 自动征召） */
export function issueDraftMoveOrder(d, wx, wy, opts = {}) {
  if (!isPermanentLivingDisciple(d)) return { ok: false, reason: 'invalid_disciple' };
  if (!Number.isFinite(wx) || !Number.isFinite(wy)) return { ok: false, reason: 'invalid_coords' };
  if (!d.drafted) {
    if (opts.autoDraft === true) setDiscipleDrafted(d, true);
    else return { ok: false, reason: 'not_drafted' };
  }
  d.activeZoneTask = null;
  d._draftTargetRef = null;
  d.state = '征召行军';
  d.draftOrder = {
    type: 'move',
    x: Math.round(wx),
    y: Math.round(wy),
  };
  return { ok: true, order: { ...d.draftOrder } };
}

/** 向已征召门人下达集火敌怪指令（可选 opts.autoDraft 自动征召） */
export function issueDraftAttackOrder(d, enemy, opts = {}) {
  if (!isPermanentLivingDisciple(d)) return { ok: false, reason: 'invalid_disciple' };
  if (!enemy || typeof enemy !== 'object' || !(Number(enemy.hp) > 0)) {
    return { ok: false, reason: 'invalid_target' };
  }
  if (!d.drafted) {
    if (opts.autoDraft === true) setDiscipleDrafted(d, true);
    else return { ok: false, reason: 'not_drafted' };
  }
  const targetId = (typeof enemy.netId === 'string' && enemy.netId)
    ? enemy.netId
    : ((typeof enemy.id === 'string' || Number.isSafeInteger(enemy.id)) ? enemy.id : null);
  d.activeZoneTask = null;
  d._draftTargetRef = enemy;
  d.state = '征召集火';
  d.draftOrder = {
    type: 'attack',
    targetId,
    x: Math.round(Number(enemy.x) || 0),
    y: Math.round(Number(enemy.y) || 0),
  };
  return { ok: true, order: { ...d.draftOrder } };
}

// ============================================================================
// 6. Schema v5 严格校验、纯 JSON 序列化与原子水合（100% 兼容旧档与多槽位隔离）
// ============================================================================

export function serializeColonyState(game) {
  const st = ensureColonyState(game);
  const zones = [];
  for (const z of st.zones) {
    if (!z || !ZONE_KIND_SET.has(z.kind) || !Array.isArray(z.tiles) || z.tiles.length === 0) continue;
    const item = {
      id: String(z.id).slice(0, 64),
      kind: z.kind,
      name: String(z.name || ZONE_DEFS[z.kind].name).slice(0, 32),
      tiles: z.tiles.slice(0, MAX_RECT_TILES),
      createdDay: Math.max(1, Math.floor(Number(z.createdDay) || 1)),
    };
    if (z.kind === 'growing') {
      item.cropId = isValidCropId(z.cropId) ? z.cropId : ZONE_DEFS.growing.defaultCropId;
    } else if (z.kind === 'stockpile') {
      item.allowedCategories = Array.isArray(z.allowedCategories)
        ? z.allowedCategories.filter((c) => ITEM_CATEGORY_SET.has(c))
        : [...ITEM_CATEGORY_ORDER];
    }
    zones.push(item);
    if (zones.length >= MAX_ZONES) break;
  }

  const disciples = {};
  for (const d of game?.disciples || []) {
    if (!isPermanentLivingDisciple(d)) continue;
    const did = (typeof d.id === 'string' && d.id.trim()) ? d.id.trim().slice(0, 64) : null;
    if (!did || FORBIDDEN_KEYS.has(did)) continue;
    const prios = ensureDisciplePriorities(d);
    const needs = ensureDiscipleNeeds(d);
    const ins = d.inspiration?.active && Number(d.inspiration.timer) > 0 && Object.prototype.hasOwnProperty.call(INSPIRATION_DEFS, d.inspiration.id)
      ? {
          active: true,
          id: d.inspiration.id,
          name: INSPIRATION_DEFS[d.inspiration.id].name,
          timer: Number(Math.max(0, d.inspiration.timer).toFixed(2)),
          maxTimer: INSPIRATION_DEFS[d.inspiration.id].duration,
        }
      : null;
    const ms = d.mentalState?.active && Number(d.mentalState.timer) > 0 && Object.prototype.hasOwnProperty.call(MENTAL_STATE_DEFS, d.mentalState.id)
      ? {
          active: true,
          id: d.mentalState.id,
          name: MENTAL_STATE_DEFS[d.mentalState.id].name,
          timer: Number(Math.max(0, d.mentalState.timer).toFixed(2)),
          maxTimer: MENTAL_STATE_DEFS[d.mentalState.id].duration,
          calmX: Math.round(Number(d.mentalState.calmX) || 0),
          calmY: Math.round(Number(d.mentalState.calmY) || 0),
        }
      : null;
    const ord = (d.drafted && d.draftOrder && isPlainObject(d.draftOrder))
      ? {
          type: d.draftOrder.type === 'move' || d.draftOrder.type === 'attack' ? d.draftOrder.type : 'hold',
          x: Math.round(Number(d.draftOrder.x) || 0),
          y: Math.round(Number(d.draftOrder.y) || 0),
          ...(d.draftOrder.type === 'attack' && d.draftOrder.targetId !== undefined ? { targetId: d.draftOrder.targetId } : {}),
        }
      : null;

    disciples[did] = {
      workPriorities: { ...prios },
      needs: {
        hunger: Number(needs.hunger.toFixed(2)),
        rest: Number(needs.rest.toFixed(2)),
        recreation: Number(needs.recreation.toFixed(2)),
        comfort: Number(needs.comfort.toFixed(2)),
      },
      mood: Number(clamp(Number(d.mood) || 75, 0, 100).toFixed(2)),
      thoughts: (Array.isArray(d.thoughts) ? d.thoughts : []).slice(0, 16).map((t) => ({
        id: String(t.id || 't').slice(0, 48),
        label: String(t.label || '').slice(0, 40),
        delta: clamp(Math.round(Number(t.delta) || 0), -50, 50),
      })),
      inspiration: ins,
      mentalState: ms,
      inspirationCd: Number(Math.max(0, Number(d.inspirationCd) || 0).toFixed(2)),
      mentalBreakCd: Number(Math.max(0, Number(d.mentalBreakCd) || 0).toFixed(2)),
      catharsisTimer: Number(Math.max(0, Number(d._catharsisTimer) || 0).toFixed(2)),
      drafted: !!d.drafted,
      draftOrder: ord,
    };
  }

  return {
    v: 1,
    nextZoneSeq: Math.max(1, Math.floor(Number(st.nextZoneSeq) || 1)),
    zones,
    disciples,
  };
}

/** Schema v5 深度校验：null/undefined 返回净零态兼容旧档；严拒毒键、浮点整数、非法工种/区域/作物与越界数值 */
export function validateColonyState(raw) {
  if (raw === null || raw === undefined) {
    return { ok: true, isLegacyEmpty: true, normalized: createColonyState(), disciples: {} };
  }
  try {
    if (!isPlainObject(raw) || hasForbiddenKeyRecursive(raw)) {
      throw new TypeError('[ColonyZones] Payload must be a safe plain object');
    }
    const src = (raw.colony !== undefined)
      ? (isPlainObject(raw.colony) ? raw.colony : (() => { throw new TypeError('[ColonyZones] Invalid nested colony'); })())
      : raw;

    const v = src.v === undefined ? 1 : src.v;
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1 || v > 5) {
      throw new TypeError('[ColonyZones] Invalid v');
    }
    const nextZoneSeq = src.nextZoneSeq === undefined ? 1 : src.nextZoneSeq;
    if (typeof nextZoneSeq !== 'number' || !Number.isSafeInteger(nextZoneSeq) || nextZoneSeq < 1 || nextZoneSeq > 1e7) {
      throw new TypeError('[ColonyZones] Invalid nextZoneSeq');
    }

    const zones = [];
    const seenZoneIds = new Set();
    let totalTiles = 0;
    if (src.zones !== undefined) {
      if (!Array.isArray(src.zones) || src.zones.length > MAX_ZONES) {
        throw new TypeError(`[ColonyZones] zones must be an array (max ${MAX_ZONES})`);
      }
      for (let i = 0; i < src.zones.length; i++) {
        const z = src.zones[i];
        if (!isPlainObject(z)) throw new TypeError(`[ColonyZones] zones[${i}] must be a plain object`);
        if (typeof z.id !== 'string' || !z.id.trim() || z.id.length > 64 || seenZoneIds.has(z.id)) {
          throw new TypeError(`[ColonyZones] Invalid or duplicate zones[${i}].id`);
        }
        seenZoneIds.add(z.id);
        if (typeof z.kind !== 'string' || !ZONE_KIND_SET.has(z.kind)) {
          throw new TypeError(`[ColonyZones] Invalid zones[${i}].kind`);
        }
        if (z.name !== undefined && (typeof z.name !== 'string' || z.name.length > 64)) {
          throw new TypeError(`[ColonyZones] Invalid zones[${i}].name`);
        }
        if (z.createdDay !== undefined && (typeof z.createdDay !== 'number' || !Number.isSafeInteger(z.createdDay) || z.createdDay < 1 || z.createdDay > 1e6)) {
          throw new TypeError(`[ColonyZones] Invalid zones[${i}].createdDay`);
        }
        if (!Array.isArray(z.tiles) || z.tiles.length > MAX_RECT_TILES) {
          throw new TypeError(`[ColonyZones] Invalid zones[${i}].tiles`);
        }
        const cleanTiles = [];
        const localSeen = new Set();
        for (let j = 0; j < z.tiles.length; j++) {
          const parsed = parseTileKey(z.tiles[j]);
          if (!parsed) throw new TypeError(`[ColonyZones] Invalid tile key at zones[${i}].tiles[${j}]`);
          if (!localSeen.has(parsed.key)) {
            localSeen.add(parsed.key);
            cleanTiles.push(parsed.key);
          }
        }
        totalTiles += cleanTiles.length;
        if (totalTiles > MAX_TOTAL_ZONE_TILES) {
          throw new RangeError('[ColonyZones] Total zone tiles exceeded cap');
        }

        const normZone = {
          id: z.id.trim(),
          kind: z.kind,
          name: (typeof z.name === 'string' && z.name.trim()) ? z.name.trim().slice(0, 32) : ZONE_DEFS[z.kind].name,
          tiles: cleanTiles,
          createdDay: z.createdDay ?? 1,
        };
        if (z.kind === 'growing') {
          const cid = z.cropId === undefined ? ZONE_DEFS.growing.defaultCropId : z.cropId;
          if (!isValidCropId(cid)) throw new TypeError(`[ColonyZones] Invalid zones[${i}].cropId`);
          normZone.cropId = cid;
        } else if (z.kind === 'stockpile') {
          if (z.allowedCategories !== undefined) {
            if (!Array.isArray(z.allowedCategories) || z.allowedCategories.length > ITEM_CATEGORY_ORDER.length) {
              throw new TypeError(`[ColonyZones] Invalid zones[${i}].allowedCategories`);
            }
            const cats = [];
            for (const c of z.allowedCategories) {
              if (typeof c !== 'string' || !ITEM_CATEGORY_SET.has(c)) {
                throw new TypeError(`[ColonyZones] Invalid stockpile category "${c}"`);
              }
              if (!cats.includes(c)) cats.push(c);
            }
            normZone.allowedCategories = cats;
          } else {
            normZone.allowedCategories = [...ITEM_CATEGORY_ORDER];
          }
        }
        if (cleanTiles.length > 0) zones.push(normZone);
      }
    }

    const disciples = {};
    if (src.disciples !== undefined) {
      if (!isPlainObject(src.disciples)) throw new TypeError('[ColonyZones] disciples must be a plain object');
      const dKeys = Object.keys(src.disciples);
      if (dKeys.length > 128) throw new RangeError('[ColonyZones] Too many disciple entries');
      for (const did of dKeys) {
        if (!did || did.length > 64 || FORBIDDEN_KEYS.has(did)) {
          throw new TypeError(`[ColonyZones] Invalid disciple key "${did}"`);
        }
        const entry = src.disciples[did];
        if (!isPlainObject(entry)) throw new TypeError(`[ColonyZones] Invalid disciple entry "${did}"`);

        // workPriorities
        let workPriorities = null;
        if (entry.workPriorities !== undefined && entry.workPriorities !== null) {
          if (!isPlainObject(entry.workPriorities)) throw new TypeError(`[ColonyZones] Invalid workPriorities for "${did}"`);
          workPriorities = {};
          for (const jk of Object.keys(entry.workPriorities)) {
            if (!WORK_JOB_SET.has(jk)) throw new TypeError(`[ColonyZones] Unknown jobKey "${jk}"`);
            const lv = entry.workPriorities[jk];
            if (typeof lv !== 'number' || !Number.isSafeInteger(lv) || lv < 0 || lv > 4) {
              throw new TypeError(`[ColonyZones] Invalid priority level for "${did}.${jk}"`);
            }
            workPriorities[jk] = lv;
          }
        }

        // needs
        let needs = null;
        if (entry.needs !== undefined && entry.needs !== null) {
          if (!isPlainObject(entry.needs)) throw new TypeError(`[ColonyZones] Invalid needs for "${did}"`);
          needs = {};
          for (const nk of NEED_KEYS) {
            if (entry.needs[nk] !== undefined) {
              const nv = entry.needs[nk];
              if (typeof nv !== 'number' || !Number.isFinite(nv) || nv < 0 || nv > 100) {
                throw new TypeError(`[ColonyZones] Invalid need "${did}.${nk}"`);
              }
              needs[nk] = nv;
            }
          }
        }

        // mood
        if (entry.mood !== undefined && (typeof entry.mood !== 'number' || !Number.isFinite(entry.mood) || entry.mood < 0 || entry.mood > 100)) {
          throw new TypeError(`[ColonyZones] Invalid mood for "${did}"`);
        }

        // drafted
        if (entry.drafted !== undefined && typeof entry.drafted !== 'boolean') {
          throw new TypeError(`[ColonyZones] Invalid drafted flag for "${did}"`);
        }

        // draftOrder
        let draftOrder = null;
        if (entry.draftOrder !== undefined && entry.draftOrder !== null) {
          if (!isPlainObject(entry.draftOrder)) throw new TypeError(`[ColonyZones] Invalid draftOrder for "${did}"`);
          const ot = entry.draftOrder.type;
          if (ot !== 'hold' && ot !== 'move' && ot !== 'attack') {
            throw new TypeError(`[ColonyZones] Invalid draftOrder.type for "${did}"`);
          }
          const ox = entry.draftOrder.x;
          const oy = entry.draftOrder.y;
          if (typeof ox !== 'number' || !Number.isFinite(ox) || typeof oy !== 'number' || !Number.isFinite(oy)) {
            throw new TypeError(`[ColonyZones] Invalid draftOrder coords for "${did}"`);
          }
          draftOrder = { type: ot, x: ox, y: oy };
          if (ot === 'attack' && entry.draftOrder.targetId !== undefined && entry.draftOrder.targetId !== null) {
            const tid = entry.draftOrder.targetId;
            if (typeof tid !== 'string' && !(typeof tid === 'number' && Number.isSafeInteger(tid) && tid >= 0)) {
              throw new TypeError(`[ColonyZones] Invalid draftOrder.targetId for "${did}"`);
            }
            draftOrder.targetId = tid;
          }
        }

        // inspiration
        let inspiration = null;
        if (entry.inspiration !== undefined && entry.inspiration !== null) {
          if (!isPlainObject(entry.inspiration)) throw new TypeError(`[ColonyZones] Invalid inspiration for "${did}"`);
          if (typeof entry.inspiration.active !== 'boolean') throw new TypeError(`[ColonyZones] Invalid inspiration.active`);
          if (!Object.prototype.hasOwnProperty.call(INSPIRATION_DEFS, entry.inspiration.id)) {
            throw new TypeError(`[ColonyZones] Invalid inspiration.id`);
          }
          const tm = entry.inspiration.timer;
          if (typeof tm !== 'number' || !Number.isFinite(tm) || tm < 0 || tm > 600) {
            throw new TypeError(`[ColonyZones] Invalid inspiration.timer`);
          }
          if (entry.inspiration.active && tm > 0) {
            const idef = INSPIRATION_DEFS[entry.inspiration.id];
            inspiration = { active: true, id: idef.id, name: idef.name, timer: tm, maxTimer: idef.duration };
          }
        }

        // mentalState
        let mentalState = null;
        if (entry.mentalState !== undefined && entry.mentalState !== null) {
          if (!isPlainObject(entry.mentalState)) throw new TypeError(`[ColonyZones] Invalid mentalState for "${did}"`);
          if (typeof entry.mentalState.active !== 'boolean') throw new TypeError(`[ColonyZones] Invalid mentalState.active`);
          if (!Object.prototype.hasOwnProperty.call(MENTAL_STATE_DEFS, entry.mentalState.id)) {
            throw new TypeError(`[ColonyZones] Invalid mentalState.id`);
          }
          const tm = entry.mentalState.timer;
          if (typeof tm !== 'number' || !Number.isFinite(tm) || tm < 0 || tm > 300) {
            throw new TypeError(`[ColonyZones] Invalid mentalState.timer`);
          }
          if (entry.mentalState.active && tm > 0) {
            const mdef = MENTAL_STATE_DEFS[entry.mentalState.id];
            mentalState = {
              active: true,
              id: mdef.id,
              name: mdef.name,
              timer: tm,
              maxTimer: mdef.duration,
              calmX: Number.isFinite(entry.mentalState.calmX) ? entry.mentalState.calmX : 0,
              calmY: Number.isFinite(entry.mentalState.calmY) ? entry.mentalState.calmY : 0,
            };
          }
        }

        // cooldowns
        for (const cdKey of ['inspirationCd', 'mentalBreakCd', 'catharsisTimer']) {
          if (entry[cdKey] !== undefined && (typeof entry[cdKey] !== 'number' || !Number.isFinite(entry[cdKey]) || entry[cdKey] < 0 || entry[cdKey] > 3600)) {
            throw new TypeError(`[ColonyZones] Invalid ${cdKey} for "${did}"`);
          }
        }

        // thoughts
        const thoughts = [];
        if (entry.thoughts !== undefined) {
          if (!Array.isArray(entry.thoughts) || entry.thoughts.length > 24) {
            throw new TypeError(`[ColonyZones] Invalid thoughts for "${did}"`);
          }
          for (const th of entry.thoughts) {
            if (!isPlainObject(th) || typeof th.label !== 'string' || typeof th.delta !== 'number' || !Number.isFinite(th.delta)) {
              throw new TypeError(`[ColonyZones] Invalid thought item for "${did}"`);
            }
            thoughts.push({
              id: (typeof th.id === 'string' && th.id) ? th.id.slice(0, 48) : 't',
              label: th.label.slice(0, 40),
              delta: clamp(Math.round(th.delta), -50, 50),
            });
          }
        }

        disciples[did] = {
          workPriorities,
          needs,
          mood: entry.mood,
          thoughts,
          inspiration,
          mentalState,
          inspirationCd: entry.inspirationCd ?? 0,
          mentalBreakCd: entry.mentalBreakCd ?? 0,
          catharsisTimer: entry.catharsisTimer ?? 0,
          drafted: entry.drafted ?? false,
          draftOrder,
        };
      }
    }

    const normalized = attachRuntimeIndices({ v, nextZoneSeq, zones });
    return { ok: true, normalized, disciples };
  } catch (err) {
    return { ok: false, error: err?.message || 'invalid_colony_state' };
  }
}

/** 原子化水合殖民地划区、优先级、需求心境与征召态（校验失败先抛 TypeError 绝不污染活态，旧档 null 净零隔离） */
export function hydrateColonyState(game, data = null) {
  if (!game || typeof game !== 'object') return null;
  if (data === null || data === undefined) {
    return resetColonyState(game);
  }
  const check = validateColonyState(data);
  if (!check.ok) {
    throw new TypeError(check.error || '[ColonyZones] Invalid colony state payload');
  }

  game.colony = check.normalized;
  const savedDisciples = check.disciples || {};
  const surfaceEnemies = Array.isArray(game.enemies?.surface) ? game.enemies.surface : [];

  for (const d of game.disciples || []) {
    if (!d || typeof d !== 'object') continue;
    const saved = (typeof d.id === 'string' && Object.prototype.hasOwnProperty.call(savedDisciples, d.id))
      ? savedDisciples[d.id]
      : null;

    if (!saved) {
      d.drafted = false;
      d.draftOrder = null;
      d._draftTargetRef = null;
      d.inspiration = null;
      d.mentalState = null;
      ensureDisciplePriorities(d);
      ensureDiscipleNeeds(d);
      continue;
    }

    if (saved.workPriorities) {
      d.workPriorities = { ...getDefaultPrioritiesForRole(d.role), ...saved.workPriorities };
    }
    ensureDisciplePriorities(d);

    const needs = ensureDiscipleNeeds(d);
    if (saved.needs) {
      for (const nk of NEED_KEYS) {
        if (saved.needs[nk] !== undefined) needs[nk] = saved.needs[nk];
      }
      d.hunger = needs.hunger;
    }
    if (saved.mood !== undefined) d.mood = saved.mood;
    d.thoughts = Array.isArray(saved.thoughts) ? saved.thoughts.map((t) => ({ ...t })) : [];
    d.inspiration = saved.inspiration ? { ...saved.inspiration } : null;
    d.mentalState = saved.mentalState ? { ...saved.mentalState } : null;
    d.inspirationCd = saved.inspirationCd || 0;
    d.mentalBreakCd = saved.mentalBreakCd || 0;
    d._catharsisTimer = saved.catharsisTimer || 0;
    d.drafted = Boolean(saved.drafted);
    d._draftTargetRef = null;

    if (d.drafted && saved.draftOrder) {
      if (saved.draftOrder.type === 'attack') {
        const matched = surfaceEnemies.find(
          (e) => e && Number(e.hp) > 0 && (e.netId === saved.draftOrder.targetId || e.id === saved.draftOrder.targetId)
        ) || null;
        if (matched) {
          d._draftTargetRef = matched;
          d.draftOrder = { ...saved.draftOrder, x: Math.round(Number(matched.x) || 0), y: Math.round(Number(matched.y) || 0) };
          d.state = '征召集火';
        } else {
          d.draftOrder = { type: 'hold', x: Math.round(Number(d.x) || 0), y: Math.round(Number(d.y) || 0) };
          d.state = '征召待命';
        }
      } else {
        d.draftOrder = { ...saved.draftOrder };
        d.state = saved.draftOrder.type === 'move' ? '征召行军' : '征召待命';
      }
    } else {
      d.draftOrder = null;
      if (d.mentalState?.active) d.state = '停工散心';
    }
  }

  return game.colony;
}

// 简洁统一别名导出（与 raidDirector / expeditions 等模块契约一致）
export {
  serializeColonyState as serialize,
  validateColonyState as validate,
  hydrateColonyState as hydrate,
  resetColonyState as reset,
};
