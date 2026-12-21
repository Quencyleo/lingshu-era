// 天工灵枢自动化产线引擎 (无限世界流式区块支持 + 传送带 + 双向分流器 + 飞空物流无人机 + 钻机 + 熔炉 + 装配机 + 储物枢纽 + 灵能电网 + 戴森环共鸣)
import { BUILDINGS, CROPS, ITEMS, SEASONS, ERAS, TILE_SIZE, resolveMineableVeinOutput, getMineableVeinReserves, resolveMountainRockOutput } from './config.js';
import * as World from './world.js';
import {
  getTile as getWorldTile, markTileDirty, syncCropIndexForTile, syncBuildingIndexForTile,
  forEachBuildingTile, rebuildBuildingIndex,
  forEachCropTile, rebuildCropIndex, updateLivingNature
} from './world.js';
import { getCosmicRelicModifiers, getNgPlusModifiers } from './cosmos.js';
import { getCompanionOathBuff } from './bonds.js';
import { getMasterworkPassiveBonuses } from './kinship.js';
import * as Ecology from './ecology.js';
import * as Resonance from './resonance.js';
import * as Megastructures from './megastructures.js';
import * as Farming from './farming.js';
import * as FarmEconomy from './farmEconomy.js';
import { getDiscipleInspirationModifiers } from './colonyZones.js';

export const DIR_DX = [0, 1, 0, -1]; // 0:N 1:E 2:S 3:W
export const DIR_DY = [-1, 0, 1, 0];

const ANALYTICS_WINDOW_SEC = 60;
const DEFENSE_POWER_IDS = new Set(['spirit_pillar', 'tesla_turret']);
const BLOCKED_GROUNDS = new Set(['water', 'deep_water', 'lava', 'lava_moat', 'poison_moat', 'void_space', 'ruin_wall', 'abyss']);
const CROP_YIELD_SET = new Set(Object.values(CROPS || {}).map((c) => c?.yieldItem).filter(Boolean));

let _droneDeliverySeq = 0;

export const SMELT_MAP = {
  iron_ore: 'iron',
  copper_ore: 'copper',
  spirit_ore: 'spirit_stone',
  rice: 'spirit_meal',
  meat: 'spirit_meal',
  scrap: 'iron',
  cyberwheat: 'battery',
  lingzhi: 'pill_qi',
};

const AUTO_SMELT_PRIORITY = ['iron_ore', 'copper_ore', 'spirit_ore', 'scrap'];

const BELT_AGRI_FUSION = {
  cyberwheat: { outItem: 'battery', outCount: 1 },
  lingzhi:    { outItem: 'pill_qi', outCount: 1 },
};

export const ASSEMBLER_RECIPES = [
  { id: 'ammo',          inItem: 'iron',         inLabel: '精铁',   outItem: 'ammo',        outCount: 4, label: '灵能弹药' },
  { id: 'chip',          inItem: 'copper',       inLabel: '赤铜',   outItem: 'chip',        outCount: 1, label: '符篆芯片' },
  { id: 'battery',       inItem: 'spirit_stone', inLabel: '纯灵石', outItem: 'battery',     outCount: 1, label: '聚灵电池' },
  { id: 'war_gear',      inItem: 'iron',         inLabel: '精铁',   outItem: 'war_gear',    outCount: 1, label: '制式玄铁军备' },
  { id: 'siege_kit',     inItem: 'copper',       inLabel: '赤铜',   outItem: 'siege_kit',   outCount: 1, label: '破城火炮套件' },
  { id: 'wheat_battery', inItem: 'cyberwheat',   inLabel: '光伏麦', outItem: 'battery',     outCount: 1, label: '灵麦聚能电池' },
  { id: 'lingzhi_pill',  inItem: 'lingzhi',      inLabel: '九叶芝', outItem: 'pill_qi',     outCount: 1, label: '灵芝聚气丹' },
  { id: 'lotus_tea',     inItem: 'icelotus',     inLabel: '寒冰莲', outItem: 'pill_sanity', outCount: 2, label: '寒莲清心茶' },
];

export function getAssemblerRecipe(idx = 0) {
  const n = Number(idx);
  const safeBase = Number.isFinite(n) ? Math.trunc(n) : 0;
  const safeIdx = ((safeBase % ASSEMBLER_RECIPES.length) + ASSEMBLER_RECIPES.length) % ASSEMBLER_RECIPES.length;
  return ASSEMBLER_RECIPES[safeIdx];
}

export function getAssemblerRecipeLabel(buildingOrIdx = 0, detailed = false) {
  const idx = typeof buildingOrIdx === 'object' && buildingOrIdx !== null
    ? (buildingOrIdx.recipeIdx || 0)
    : (buildingOrIdx || 0);
  const rec = getAssemblerRecipe(idx);
  return detailed ? `${rec.label} (${rec.inLabel}→×${rec.outCount})` : rec.label;
}

function getTile(world, tx, ty) {
  return getWorldTile(world, tx, ty, false);
}

function isCompletedFriendlyBuilding(b, expectedId = null) {
  if (!b || typeof b !== 'object') return false;
  if (expectedId && b.id !== expectedId) return false;
  if (b.blueprint || b.isBlueprint || b.hostile) return false;
  if (b.hp !== undefined && (!Number.isFinite(Number(b.hp)) || Number(b.hp) <= 0)) return false;
  return true;
}

function isMultiTileSubPart(b, tx, ty) {
  if (!b || typeof b !== 'object') return false;
  if (b.isPart || b.isSubTile || b.isProxy) return true;
  if (Number.isFinite(b.masterX) && Number.isFinite(b.masterY) && (b.masterX !== tx || b.masterY !== ty)) {
    return true;
  }
  return false;
}

/** v3.3.1 O(1) 查询地块所属多方块房间（兼容 Map / 普通字典及 multiBlockRooms 回退扫描） */
export function getMultiBlockRoomAt(world, tx, ty) {
  if (!world || !Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const key = `${tx},${ty}`;
  const index = world._roomByTile;
  if (index) {
    const hit = typeof index.get === 'function' ? index.get(key) : index[key];
    if (hit && typeof hit === 'object') return hit;
    if (typeof hit === 'number' && Array.isArray(world.multiBlockRooms)) {
      return world.multiBlockRooms[hit] || null;
    }
    if (typeof hit === 'string' && Array.isArray(world.multiBlockRooms)) {
      const byId = world.multiBlockRooms.find((r) => r && (r.id === hit || r.type === hit || r.kind === hit));
      if (byId) return byId;
      return { type: hit };
    }
  }
  const rooms = world.multiBlockRooms;
  if (!Array.isArray(rooms) || rooms.length === 0) return null;
  for (const r of rooms) {
    if (!r || typeof r !== 'object') continue;
    if (r.tiles) {
      if (typeof r.tiles.has === 'function' && r.tiles.has(key)) return r;
      if (Array.isArray(r.tiles)) {
        for (const item of r.tiles) {
          if (item === key) return r;
          if (Array.isArray(item) && item[0] === tx && item[1] === ty) return r;
          if (item && typeof item === 'object' && ((item.x === tx && item.y === ty) || (item.tx === tx && item.ty === ty))) {
            return r;
          }
        }
      }
    }
    const box = r.bounds || r;
    if (Number.isFinite(box.minX) && Number.isFinite(box.minY) && Number.isFinite(box.maxX) && Number.isFinite(box.maxY)) {
      if (tx >= box.minX && tx <= box.maxX && ty >= box.minY && ty <= box.maxY) return r;
    } else if (Number.isFinite(box.x) && Number.isFinite(box.y) && Number.isFinite(box.w) && Number.isFinite(box.h)) {
      if (tx >= box.x && tx < box.x + box.w && ty >= box.y && ty < box.y + box.h) return r;
    }
  }
  return null;
}

/** v3.3.1 多方块【天工工坊 workshop】加成：室内熔炉/共鸣炉/装配机/炼丹设施制造速度 +30% (×1.30) */
export function getWorkshopSpeedMult(world, tx, ty) {
  const room = getMultiBlockRoomAt(world, tx, ty);
  const rType = room?.type || room?.kind;
  return rType === 'workshop' ? 1.30 : 1.0;
}

/** 校验山岩钻机储量（#18：若存在必须为正有限安全整数，拒收 0/负数/小数/字符串） */
function _hasValidRockDrillReserves(rock) {
  if (!rock || typeof rock !== 'object') return false;
  if (rock.drillReserves === undefined) return true;
  return typeof rock.drillReserves === 'number' && Number.isSafeInteger(rock.drillReserves) && rock.drillReserves > 0;
}

/** 权威矿脉/山体矿脉校验（#17 world/factory/blueprints/renderer/game 唯一同源函数！） */
export function isValidDrillVein(tileOrRes, world = null) {
  if (!tileOrRes || typeof tileOrRes !== 'object') return false;
  if ('resource' in tileOrRes) {
    if (_hasMountainRock(tileOrRes)) return false;
    if (tileOrRes.resource) {
      return resolveMineableVeinOutput(tileOrRes.resource) !== null;
    }
    if (tileOrRes.ground === 'cave_stone') return true;
    if (world && Number.isFinite(tileOrRes.x) && Number.isFinite(tileOrRes.y)) {
      return Boolean(findAdjacentMountainRock(world, tileOrRes, true));
    }
    return false;
  }
  return resolveMineableVeinOutput(tileOrRes) !== null;
}

// 启动时自动向 world.js 注册唯一权威钻机矿脉判定器 (#17)
if (typeof World.registerDrillVeinValidator === 'function') {
  World.registerDrillVeinValidator(isValidDrillVein);
}

function _hasMountainRock(tile) {
  if (!tile) return false;
  if (typeof World.hasMountainRock === 'function') return !!World.hasMountainRock(tile);
  return !!(tile.rock || tile.resource?.isMountainRock);
}

function _canPlaceStructureOnTile(tile, bId, world = null) {
  if (!tile) return false;
  if (_hasMountainRock(tile)) return false;
  if (typeof World.canPlaceStructure === 'function') {
    const res = World.canPlaceStructure(tile, bId, world);
    if (res === false || (res && typeof res === 'object' && (res.ok === false || res.valid === false))) {
      return false;
    }
  }
  return true;
}

/** 扫描钻机四邻有效未枯竭山体矿脉/山岩（#18 自动跳过非法/耗尽 drillReserves 矿源；优先玄铁/赤铜/灵炭/灵晶四大矿脉） */
export function findAdjacentMountainRock(world, tile, oreSeamsOnly = false) {
  if (!world || !tile || !Number.isFinite(tile.x) || !Number.isFinite(tile.y)) return null;
  let plainRockFallback = null;
  for (let d = 0; d < 4; d++) {
    const adj = getWorldTile(world, tile.x + DIR_DX[d], tile.y + DIR_DY[d], false);
    if (!adj || !_hasMountainRock(adj) || !_hasValidRockDrillReserves(adj.rock)) continue;
    const out = resolveMountainRockOutput(adj.rock);
    if (!out) continue;
    if (out.isOreVein) return adj;
    if (!oreSeamsOnly && !plainRockFallback) plainRockFallback = adj;
  }
  return oreSeamsOnly ? null : plainRockFallback;
}

/** 已凿出的山腹岩地 (cave_stone) 深层钻探产出（优先继承原矿脉属性，否则按坐标哈希稳定产出铁/铜/炭/原灵矿/青石） */
export function resolveDeepStrataOre(world, tile) {
  if (!tile || tile.ground !== 'cave_stone' || tile.resource || _hasMountainRock(tile)) return null;
  if (tile.minedRockType) {
    const info = resolveMountainRockOutput(tile.minedRockType);
    if (info && info.isOreVein && info.primary) return info.primary;
  }
  const tx = Number.isFinite(tile.x) ? Math.trunc(tile.x) : 0;
  const ty = Number.isFinite(tile.y) ? Math.trunc(tile.y) : 0;
  const seed = Number.isFinite(world?.seed) ? Math.trunc(world.seed) : 2026;
  let n = Math.imul(tx, 374761393) + Math.imul(ty, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  const r = ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  if (r < 0.28) return 'iron_ore';
  if (r < 0.52) return 'copper_ore';
  if (r < 0.72) return 'coal';
  if (r < 0.86) return 'spirit_ore';
  return 'stone';
}

/** 预测自动灵脉钻机在指定地块运行时的实际首个产出物（与 updateFactory 三级选源顺序 100% 一致） */
export function predictDrillOutputItem(tile, world = null) {
  if (!tile || typeof tile !== 'object' || _hasMountainRock(tile)) return null;
  if (tile.resource) {
    return resolveMineableVeinOutput(tile.resource);
  }
  if (world) {
    const veinTile = findAdjacentOreVein(world, tile);
    if (veinTile) {
      return resolveMineableVeinOutput(veinTile.resource);
    }
    const rockTile = findAdjacentMountainRock(world, tile, false);
    if (rockTile) {
      const rockOut = resolveMountainRockOutput(rockTile.rock);
      return rockOut?.primary || null;
    }
  }
  if (tile.ground === 'cave_stone') {
    return resolveDeepStrataOre(world, tile);
  }
  return null;
}

/**
 * #16 筛出「可入熔炉冶炼」的合法钻机矿脉位（供工程师开局产线与蓝图精准选位，绝不卡炉！）：
 * 仅当钻机在该格合法放置且实际产出物存在于 SMELT_MAP（如 iron_seam→iron_ore、copper_seam→copper_ore、spirit_ore）时返回 true；
 * 自动排除 crystal_seam（产出 spirit_stone）、coal_seam（产出 coal）与普通石岩（产出 stone）等不可入炉矿源！
 */
export function isSmeltableDrillVein(tile, world = null) {
  if (!isValidDrillVein(tile, world)) return false;
  const outItem = predictDrillOutputItem(tile, world);
  return Boolean(outItem && Object.hasOwn(SMELT_MAP, outItem));
}

function _resolveWorldLayer(game, world) {
  if (world && typeof world.layer === 'string' && world.layer) return world.layer;
  if (world && typeof world.layerType === 'string' && world.layerType) return world.layerType;
  if (game?.worlds?.cavern && world === game.worlds.cavern) return 'cavern';
  if (game?.worlds?.siege && world === game.worlds.siege) return 'siege';
  return 'surface';
}

function isRealOreVein(res) {
  return isValidDrillVein(res);
}

function doesBeltPointTo(beltTile, targetX, targetY) {
  if (!beltTile || !isCompletedFriendlyBuilding(beltTile.building, 'belt')) return false;
  const rawDir = Number(beltTile.building.dir ?? 1);
  const bd = Number.isFinite(rawDir) ? (((Math.trunc(rawDir) % 4) + 4) % 4) : 1;
  return (beltTile.x + DIR_DX[bd] === targetX) && (beltTile.y + DIR_DY[bd] === targetY);
}

function _grantItem(game, itemId, qty) {
  if (!game || !itemId || qty <= 0) return;
  if (typeof game.addItem === 'function') {
    game.addItem(itemId, qty);
  } else {
    if (!game.inv || typeof game.inv !== 'object') game.inv = {};
    game.inv[itemId] = (Number(game.inv[itemId]) || 0) + qty;
  }
}

function computePowerLinks(generators, consumers, powered) {
  const links = [];
  if (generators.length === 0) return links;

  const MAX_LINK_DIST = TILE_SIZE * 20;
  const FALLBACK_LINK_DIST = TILE_SIZE * 32;

  // 每个耗电设备连接至最近的一座发电机，保持电网线条清晰美观
  for (const c of consumers) {
    let best = null;
    let bestD = Infinity;
    for (const g of generators) {
      const d = Math.hypot(g.cx - c.cx, g.cy - c.cy);
      if (d < bestD) { bestD = d; best = g; }
    }
    if (best && bestD <= FALLBACK_LINK_DIST) {
      links.push({
        x1: best.cx, y1: best.cy,
        x2: c.cx, y2: c.cy,
        powered,
        fromId: best.id,
        toId: c.id,
        isBackbone: false,
      });
    }
  }

  // 相邻发电机之间建立骨干互联（构成整齐的灵能主干电网）
  for (let i = 0; i < generators.length; i++) {
    const g1 = generators[i];
    let nearest = null;
    let bestD = MAX_LINK_DIST;
    for (let j = i + 1; j < generators.length; j++) {
      const g2 = generators[j];
      const d = Math.hypot(g1.cx - g2.cx, g1.cy - g2.cy);
      if (d < bestD) { bestD = d; nearest = g2; }
    }
    if (nearest) {
      links.push({
        x1: g1.cx, y1: g1.cy,
        x2: nearest.cx, y2: nearest.cy,
        powered,
        fromId: g1.id,
        toId: nearest.id,
        isBackbone: true,
      });
    }
  }

  return links;
}

// =========================================================================
// 60 秒 1 秒粒度 O(1) 环形桶产销统计（彻底替代原始事件数组与 Array.shift()）
// =========================================================================
function _simNow(game) {
  return (typeof game?.simElapsed === 'number' && Number.isFinite(game.simElapsed))
    ? game.simElapsed
    : (Number.isFinite(Number(game?.elapsed)) ? Number(game.elapsed) : 0);
}

function _makeRingBucket(sec = -1) {
  return {
    sec,
    deliveries: 0,
    beltMoves: 0,
    prodTotal: 0,
    items: Object.create(null), // itemId -> { prod, cons, deliv }
  };
}

function _createAnalyticsRing(startSec = 0) {
  const buckets = new Array(ANALYTICS_WINDOW_SEC);
  for (let i = 0; i < ANALYTICS_WINDOW_SEC; i++) {
    buckets[i] = _makeRingBucket(-1);
  }
  const baseSec = Number.isFinite(startSec) ? Math.floor(Math.max(0, startSec)) : 0;
  return {
    size: ANALYTICS_WINDOW_SEC,
    buckets,
    lastSec: baseSec,
    startSec: baseSec,
  };
}

function _ensureAnalyticsRing(game) {
  const ring = game?._factoryAnalyticsRing;
  if (ring && Array.isArray(ring.buckets) && ring.buckets.length === ANALYTICS_WINDOW_SEC) {
    return ring;
  }
  const fresh = _createAnalyticsRing(_simNow(game));
  if (game && typeof game === 'object') game._factoryAnalyticsRing = fresh;
  return fresh;
}

function _advanceRing(ring, nowSec) {
  const curSec = Math.floor(Math.max(0, Number(nowSec) || 0));
  if (curSec < ring.lastSec) {
    // 模拟时钟回退（换档或测试重置）：清空全部 60 桶
    for (let i = 0; i < ANALYTICS_WINDOW_SEC; i++) {
      ring.buckets[i] = _makeRingBucket(-1);
    }
    ring.lastSec = curSec;
    ring.startSec = curSec;
    return curSec;
  }
  const delta = curSec - ring.lastSec;
  if (delta >= ANALYTICS_WINDOW_SEC) {
    for (let i = 0; i < ANALYTICS_WINDOW_SEC; i++) {
      ring.buckets[i] = _makeRingBucket(-1);
    }
  } else if (delta > 0) {
    for (let s = ring.lastSec + 1; s <= curSec; s++) {
      ring.buckets[s % ANALYTICS_WINDOW_SEC] = _makeRingBucket(s);
    }
  }
  ring.lastSec = curSec;
  return curSec;
}

function _getCurrentBucket(ring, nowSec) {
  const curSec = _advanceRing(ring, nowSec);
  const idx = curSec % ANALYTICS_WINDOW_SEC;
  if (ring.buckets[idx].sec !== curSec) {
    ring.buckets[idx] = _makeRingBucket(curSec);
  }
  return ring.buckets[idx];
}

/** 换档或重置工业统计时清空全部 60 秒环形桶、旧事件缓冲与幂等交割记录 */
export function resetFactoryAnalytics(game) {
  if (!game || typeof game !== 'object') return;
  game._factoryAnalyticsRing = _createAnalyticsRing(_simNow(game));
  game._factoryDeliveries = null;
  game._factoryBeltMoves = null;
  game._factoryItemEvents = null;
  game._settledDroneDeliveries = new Set();
  game.factoryAnalytics = null;
  game.factoryThroughput = {
    itemsPerMin: 0,
    deliveredPerMin: 0,
    beltMovesPerMin: 0,
    activeMachines: 0,
    droneCount: Array.isArray(game.logisticsDrones) ? game.logisticsDrones.length : 0,
    totalDelivered: game.stats?.factoryDelivered || 0,
  };
}

/**
 * 真正入库成品计数（O(1) 写入 60 秒环形桶 + 工业溯源）：
 * 仅当 meta?.industrial === true（真实供电工业产线：矿机/熔炉/装配机/传送带/收集器/工业无人机）
 * 才递增 game.stats.industrialDelivered（炼丹炉丹药与农田无人机收获绝不计入！）。
 */
export function recordDelivered(game, count = 1, itemId = null, meta = null) {
  if (!game) return;
  const qty = Math.max(0, Math.round(Number(count) || 0));
  if (!Number.isFinite(qty) || qty <= 0) return;

  const ring = _ensureAnalyticsRing(game);
  const bucket = _getCurrentBucket(ring, _simNow(game));
  bucket.deliveries += qty;

  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.factoryDelivered = (Number(game.stats.factoryDelivered) || 0) + qty;
  if (meta && meta.industrial === true) {
    game.stats.industrialDelivered = (Number(game.stats.industrialDelivered) || 0) + qty;
  }
  if (itemId) recordItemFlow(game, itemId, qty, 'deliv');
}

// 60 秒分物品产销流水记录（产出 prod / 消耗 cons / 终极入库 deliv）— O(1) 环形桶累加
function recordItemFlow(game, itemId, qty = 1, kind = 'prod') {
  if (!game || typeof itemId !== 'string' || !itemId) return;
  const n = Math.max(0, Math.round(Number(qty) || 0));
  if (!Number.isFinite(n) || n <= 0) return;
  const ring = _ensureAnalyticsRing(game);
  const bucket = _getCurrentBucket(ring, _simNow(game));
  let rec = bucket.items[itemId];
  if (!rec) {
    rec = { prod: 0, cons: 0, deliv: 0 };
    bucket.items[itemId] = rec;
  }
  if (kind === 'cons') {
    rec.cons += n;
  } else if (kind === 'deliv') {
    rec.deliv += n;
  } else {
    rec.prod += n;
    bucket.prodTotal += n;
  }
}

// 传送带/分流器逐格搬运计数（O(1) 环形桶累加，与真正入库分离避免虚高吞吐率）
function recordBeltMove(game, count = 1) {
  if (!game) return;
  const n = Math.max(0, Math.round(Number(count) || 0));
  if (!Number.isFinite(n) || n <= 0) return;
  const ring = _ensureAnalyticsRing(game);
  const bucket = _getCurrentBucket(ring, _simNow(game));
  bucket.beltMoves += n;
}

// 统一读取佳节吉运倍率（与 strategy.js getFestivalMultipliers 严格一致）
function getUnifiedFestivalMults(game) {
  if (game?.festivalBuff && game.festivalBuff.day === (game.day || 1)) {
    return {
      cropMult: Number(game.festivalBuff.cropMult) || 1.5,
      factoryMult: Number(game.festivalBuff.factoryMult) || 1.5,
    };
  }
  if (game?.festivalActive) {
    return { cropMult: 1.15, factoryMult: 1.15 };
  }
  return { cropMult: 1.0, factoryMult: 1.0 };
}

function _safePosMult(v, min = 0.25, max = 4.0) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return 1.0;
  return Math.max(min, Math.min(max, v));
}

function _safeEcologyModifiers(game) {
  if (typeof Ecology.getEcologyModifiers !== 'function') return null;
  try {
    return Ecology.getEcologyModifiers(game);
  } catch (_) {
    return null;
  }
}

function _buildCropGrowthContext(game) {
  const season = SEASONS[game?.seasonIdx ?? 0] || SEASONS[0];
  const eraDef = ERAS[game?.era ?? 0];
  const isRain = (game?.weather?.rain || 0) > 0;
  const relicMods = typeof getCosmicRelicModifiers === 'function' ? getCosmicRelicModifiers(game) : null;
  const ngMods = typeof getNgPlusModifiers === 'function' ? getNgPlusModifiers(game) : null;
  const festMods = getUnifiedFestivalMults(game);
  const oathBuff = typeof getCompanionOathBuff === 'function' ? getCompanionOathBuff(game) : null;
  const ecoMods = _safeEcologyModifiers(game);

  let baseMult = Number(season?.cropMult) || 1;
  if (eraDef?.cropBonus) baseMult *= (1 + eraDef.cropBonus);
  if (game?.hasTech?.('agriculture')) baseMult *= 1.15;
  if (game?.hasPolicy?.('farming_first')) baseMult *= 1.35;
  if (relicMods?.cropMult && Number.isFinite(Number(relicMods.cropMult)) && Number(relicMods.cropMult) > 0 && Number(relicMods.cropMult) !== 1) {
    baseMult *= Number(relicMods.cropMult);
  }
  const ngCropMult = Number(ngMods?.cropGrowthMult ?? ngMods?.cropMult ?? 1);
  if (Number.isFinite(ngCropMult) && ngCropMult > 0 && ngCropMult !== 1) {
    baseMult *= ngCropMult;
  }
  if (festMods?.cropMult && Number.isFinite(Number(festMods.cropMult)) && Number(festMods.cropMult) > 0 && Number(festMods.cropMult) !== 1) {
    baseMult *= Number(festMods.cropMult);
  }
  if (oathBuff?.cropMult && Number.isFinite(Number(oathBuff.cropMult)) && Number(oathBuff.cropMult) > 0 && Number(oathBuff.cropMult) !== 1) {
    baseMult *= Number(oathBuff.cropMult);
  }
  const ecoCropMult = _safePosMult(ecoMods?.cropMult, 0.25, 4.0);
  if (ecoCropMult !== 1.0) {
    baseMult *= ecoCropMult;
  }

  const tamedStags = Array.isArray(game?.beasts)
    ? game.beasts.filter((b) => b && b.tamed && b.hp > 0 && b.speciesId === 'spirit_stag')
    : [];

  return { season, isRain, baseMult, tamedStags };
}

/**
 * 唯一权威灵田作物生长倍率计算（供 factory.js 外域灵田与 strategy.js 核心灵田 100% 同源复用）：
 * - 传入 tile 时：返回单格完整生长速率（baseMult × 应季 × 浇水/灵雨 × 八卦聚灵滋养 × 九色灵鹿光环）；
 * - 省略 tile 时：返回不含单格因子的全局基数倍率 baseMult（已统一叠乘 NG+ 鸿蒙金潮 cropMult 与伙伴誓约 cropMult 等全部倍率）。
 */
export function getEffectiveCropGrowthMult(game, tile = null, _ctx = null) {
  const ctx = _ctx || _buildCropGrowthContext(game);
  if (!tile || typeof tile !== 'object') return ctx.baseMult;

  const cropId = tile.crop?.id;
  const cdef = (typeof cropId === 'string' && Object.hasOwn(CROPS, cropId)) ? CROPS[cropId] : null;
  const inSeason = cdef ? (cdef.seasons.includes(ctx.season.id) ? 1.0 : 0.45) : 1.0;
  const waterBoost = (tile.watered || ctx.isRain) ? 1.4 : 0.45;
  const infusedBoost = tile.spiritInfused ? 1.35 : 1.0;
  let stagBoost = 1.0;
  if (ctx.tamedStags.length > 0 && Number.isFinite(Number(tile.x)) && Number.isFinite(Number(tile.y))) {
    const cx = tile.x * TILE_SIZE + 16;
    const cy = tile.y * TILE_SIZE + 16;
    for (let i = 0; i < ctx.tamedStags.length; i++) {
      const st = ctx.tamedStags[i];
      if (Math.hypot(st.x - cx, st.y - cy) <= 140) { stagBoost = 1.5; break; }
    }
  }
  return ctx.baseMult * inSeason * waterBoost * infusedBoost * stagBoost;
}

/** 统一工业供电运行判定：全链路（机器 / 传送带 / 分流器 / 收集器 / 工业无人机）共享唯一权威门槛 */
export function canIndustrialRun(game) {
  if (!game || !game.power || typeof game.power !== 'object') return false;
  const gen = Number(game.power.gen || 0);
  const ratio = Number(game.power.industryRatio ?? 0);
  return Number.isFinite(gen) && gen > 0 && Number.isFinite(ratio) && ratio >= 0.25;
}

/** 切换宗门灵能配电优先级：'industry'（工业优先）或 'formation'（护山优先），并立即重算电网 */
export function setPowerPriority(game, mode = 'industry') {
  if (!game) return 'industry';
  const next = mode === 'formation' ? 'formation' : 'industry';
  game.powerPriority = next;
  if (game.power && typeof game.power === 'object') game.power.priority = next;
  if (game.worlds?.surface) {
    updatePowerGrid(game, 0);
  }
  return next;
}

/** 获取最近 60 秒天工产销分析与瓶颈诊断快照 */
export function getFactoryAnalytics(game) {
  if (!game?.factoryAnalytics) {
    return {
      windowSec: ANALYTICS_WINDOW_SEC,
      ringSize: ANALYTICS_WINDOW_SEC,
      priority: game?.powerPriority === 'formation' ? 'formation' : 'industry',
      powerGen: game?.power?.gen || 0,
      powerUse: game?.power?.use || 0,
      industryRatio: game?.power?.industryRatio ?? 0,
      defenseRatio: game?.power?.defenseRatio ?? 0,
      items: [],
      byItem: {},
      sparkline: new Array(12).fill(0),
      bottlenecks: [],
      counts: { running: 0, idle: 0, no_power: 0, no_ore: 0, jammed: 0, total: 0 },
    };
  }
  return game.factoryAnalytics;
}

function findAdjacentOreVein(world, tile) {
  if (tile && isRealOreVein(tile.resource)) {
    return tile;
  }
  for (let d = 0; d < 4; d++) {
    const adj = getTile(world, tile.x + DIR_DX[d], tile.y + DIR_DY[d]);
    if (adj && isRealOreVein(adj.resource)) {
      return adj;
    }
  }
  return null;
}

function consumeVeinReserve(game, world, veinTile) {
  if (!veinTile || !veinTile.resource || !isRealOreVein(veinTile.resource)) return false;
  const res = veinTile.resource;
  const currentReserves = getMineableVeinReserves(res);
  if (!Number.isFinite(currentReserves) || currentReserves <= 0) return false;
  // 严格仅当 reserves === undefined 时初始化储量；严禁把畸形字符串（如 "1"）或非法值重置为 90！
  if (res.reserves === undefined) {
    res.reserves = currentReserves;
  } else if (typeof res.reserves !== 'number' || !Number.isFinite(res.reserves) || res.reserves <= 0) {
    return false;
  }
  res.reserves -= 1;
  markTileDirty(world, veinTile);
  if (res.reserves <= 0) {
    const layer = _resolveWorldLayer(game, world);
    veinTile.resource = null;
    veinTile._layer = layer;
    markTileDirty(world, veinTile);
    game?.notifyTileMutation?.(veinTile.x, veinTile.y, veinTile, { layer });
    if (game.activeLayer === layer) {
      game.spawnFloat?.(veinTile.x * TILE_SIZE + 16, veinTile.y * TILE_SIZE - 8, '矿脉枯竭！', '#f97316');
    }
    game.addLog?.('一处自动钻机开采的矿脉已枯竭，请向外围山脉或地下矿洞铺设新产线！', 'warn');
  }
  return true;
}

function consumeMountainRockDrillReserve(game, world, rockTile) {
  if (!rockTile || !_hasMountainRock(rockTile)) return false;
  const rock = rockTile.rock;
  if (rock.drillReserves === undefined) {
    const baseRes = (typeof rock.reserves === 'number' && Number.isFinite(rock.reserves) && rock.reserves > 0)
      ? rock.reserves
      : 5;
    rock.drillReserves = Math.max(40, Math.round(baseRes * 16));
  } else if (typeof rock.drillReserves !== 'number' || !Number.isSafeInteger(rock.drillReserves) || rock.drillReserves <= 0) {
    return false;
  }
  rock.drillReserves -= 1;
  markTileDirty(world, rockTile);
  if (rock.drillReserves <= 0) {
    const layer = _resolveWorldLayer(game, world);
    const oldType = rock.type;
    World.clearMountainRock(rockTile);
    rockTile.ground = 'cave_stone';
    rockTile.overheadMountain = true;
    rockTile._layer = layer;
    markTileDirty(world, rockTile);
    game?.notifyTileMutation?.(rockTile.x, rockTile.y, rockTile, { layer });
    if (game.activeLayer === layer) {
      game.spawnFloat?.(rockTile.x * TILE_SIZE + 16, rockTile.y * TILE_SIZE - 8, '山体矿脉已钻穿！', '#38f9d7');
    }
    game.addLog?.(`自动灵脉钻机已钻穿一格山体岩壁（${oldType}），开辟出山腹空间！`, 'info');
  }
  return true;
}

function countCosmicMegastructure(game, megaId) {
  const layers = game?.cosmos?.layers;
  if (!layers) return 0;
  let total = 0;
  for (const nodes of Object.values(layers)) {
    if (!Array.isArray(nodes)) continue;
    for (const nd of nodes) {
      if (nd?.faction === 'player' && Array.isArray(nd.megastructures) && nd.megastructures.includes(megaId)) {
        total += 1;
      }
    }
  }
  return total;
}

function hasSectElder(game, titleId) {
  return Array.isArray(game?.disciples) && game.disciples.some((d) => d && d.hp > 0 && d.elderTitle === titleId);
}

function ownsSettlement(game, cityId) {
  return Array.isArray(game?.settlements) && game.settlements.some(
    (s) => s && s.id === cityId && s.faction === 'player'
  );
}

// =========================================================================
// 统一权威电网计算 (updatePowerGrid) — 可在暂停态切优先级时直接调用！
// 严守单源真理：竣工友方灵柱仅按 BUILDINGS.spirit_pillar.powerUse (4kW) 计费一次！
// =========================================================================
export function updatePowerGrid(game, dt = 0, _outBuckets = null) {
  if (!game || typeof game !== 'object') return null;
  if (!game.power || typeof game.power !== 'object') {
    game.power = { gen: 0, use: 0, ratio: 0 };
  }
  const world = game.worlds?.surface;
  const priority = game.powerPriority === 'formation' ? 'formation' : 'industry';
  game.powerPriority = priority;

  if (!world) {
    game.powerLinks = [];
    game.power.gen = 0;
    game.power.use = 0;
    game.power.ratio = 0;
    game.power.priority = priority;
    game.power.defenseUse = 0;
    game.power.industryUse = 0;
    game.power.otherUse = 0;
    game.power.defenseRatio = 0;
    game.power.formationRatio = 0;
    game.power.industryRatio = 0;
    game.power.otherRatio = 0;
    game.power.surplus = 0;
    game.hasWonderTaiji = false;
    return game.power;
  }

  if (!(world._buildingCoords instanceof Set)) {
    rebuildBuildingIndex(world);
  }

  const timeOfDay = Number.isFinite(Number(game.timeOfDay)) ? Number(game.timeOfDay) : 12;
  const isDay = timeOfDay >= 6 && timeOfDay <= 18.5;
  const solarMult = isDay ? (game.weather?.solarMult ?? 1) : 0.15;
  const ngMods = typeof getNgPlusModifiers === 'function'
    ? getNgPlusModifiers(game)
    : { powerMult: 1, sciMult: 1, factoryMult: 1, cropMult: 1 };

  let powerGen = 0;
  let defenseUse = 0;
  let industryUse = 0;
  let otherUse = 0;
  let scienceGain = 0;
  let machineNoise = 0;
  let wonderTaiji = false;

  const generators = [];
  const consumers = [];

  forEachBuildingTile(world, (tile) => {
    const b = tile?.building;
    if (!isCompletedFriendlyBuilding(b)) return;
    if (tile.buildingPartOf || isMultiTileSubPart(b, tile.x, tile.y)) return;
    const def = Object.hasOwn(BUILDINGS, b.id) ? BUILDINGS[b.id] : null;
    if (!def) return;

    const x = tile.x, y = tile.y;
    const cx = x * TILE_SIZE + TILE_SIZE / 2;
    const cy = y * TILE_SIZE + TILE_SIZE / 2;

    if (b.id === 'wonder_taiji') wonderTaiji = true;
    if (def.powerGen) {
      powerGen += b.id === 'solar_bagua' ? def.powerGen * solarMult : def.powerGen;
      generators.push({ id: b.id, x, y, cx, cy });
    }
    if (def.powerUse) {
      // 每座已竣工友方灵柱 (spirit_pillar) 严格只在此处按 def.powerUse (4kW) 计入一次，绝不重复扣费！
      if (DEFENSE_POWER_IDS.has(b.id) || def.cat === 'defense') defenseUse += def.powerUse;
      else if (def.isMachine || b.id === 'drone_hub') industryUse += def.powerUse;
      else otherUse += def.powerUse;
      consumers.push({ id: b.id, x, y, cx, cy });
    }

    if (_outBuckets) {
      if (def.scienceRate) scienceGain += def.scienceRate;
      if (def.noise) machineNoise += def.noise * 0.25;
      if (b.id === 'belt' || b.id === 'splitter') _outBuckets.belts.push(tile);
      else if (b.id === 'drone_hub') _outBuckets.droneHubs.push(tile);
      else if (def.isMachine) _outBuckets.machines.push(tile);
      else if (b.id === 'sprinkler') _outBuckets.sprinklers.push(tile);
      else if (b.id === 'alchemy_stove' || b.id === 'alchemy_hall') _outBuckets.alchemyStoves.push(tile);
      else if (b.id === 'ferment_barrel' || b.id === 'drying_rack') {
        if (!Array.isArray(_outBuckets.artisanStations)) _outBuckets.artisanStations = [];
        _outBuckets.artisanStations.push(tile);
      }
    }
  });

  // 诸天巨构【戴森聚灵环】：每建成 1 座为地面电网永久输电 +120kW！
  const dysonCount = countCosmicMegastructure(game, 'dyson_ring');
  const dysonPower = dysonCount * 120;
  powerGen += dysonPower;
  game.power.dysonBonus = dysonPower;

  // 征服【赛博南天门】（【南天星轨接入】）：地面灵能电网永久 +80kW！+ 宇宙遗物电网加成
  const relicMods = typeof getCosmicRelicModifiers === 'function' ? getCosmicRelicModifiers(game) : {};
  const factionPowerBonus = ownsSettlement(game, 'cybertianting') ? 80 : 0;
  powerGen += factionPowerBonus + (relicMods?.powerBonus || 0);
  game.power.factionBonus = factionPowerBonus;

  // 天工赛博大道节点【cyber_root】：电网发电效率 +15% + NG+ 轮回法则发电倍率
  const hasCyberRoot = Array.isArray(game.player?.daoSkills) && game.player.daoSkills.includes('cyber_root');
  if (hasCyberRoot) powerGen *= 1.15;
  if (ngMods?.powerMult && ngMods.powerMult !== 1) powerGen *= ngMods.powerMult;
  powerGen = Math.max(0, Number.isFinite(powerGen) ? powerGen : 0);

  // P1-09 接入多格巨构权威耗电负荷（护界星穹塔/拒止巨炮归防御回路，地脉天枢/发射井归工业回路）
  let megaPowerUse = 0;
  try {
    if (typeof Megastructures.getMegastructurePowerBreakdown === 'function') {
      const mb = Megastructures.getMegastructurePowerBreakdown(game);
      if (mb && Number.isFinite(mb.totalUse) && mb.totalUse > 0) {
        defenseUse += Number.isFinite(mb.defenseUse) ? mb.defenseUse : 0;
        industryUse += Number.isFinite(mb.industryUse) ? mb.industryUse : 0;
        megaPowerUse = mb.totalUse;
        if (Array.isArray(mb.consumers)) {
          for (const mc of mb.consumers) consumers.push(mc);
        }
      }
    } else if (typeof Megastructures.getTotalMegastructurePowerUse === 'function') {
      const mTotal = Megastructures.getTotalMegastructurePowerUse(game);
      if (Number.isFinite(mTotal) && mTotal > 0) {
        defenseUse += mTotal;
        megaPowerUse = mTotal;
      }
    }
  } catch (_) {}
  game.power.megaUse = Math.round(megaPowerUse);

  const powerUse = defenseUse + industryUse + otherUse;

  // 权威配电优先级分配：
  // · 0W 发电时所有用电分项 ratio 严格为 0（杜绝无发电时误判 100% 满电！）
  // · 供电不足时按「工业优先 / 护山优先」顺序严格切分可用电力，剩余 0W 的次级回路 ratio 严格为 0！
  let overallRatio = 0;
  let defenseRatio = 0;
  let industryRatio = 0;
  let otherRatio = 0;

  if (powerGen <= 0) {
    overallRatio = 0;
    defenseRatio = 0;
    industryRatio = 0;
    otherRatio = 0;
  } else if (powerUse <= 0 || powerGen >= powerUse) {
    overallRatio = 1;
    defenseRatio = 1;
    industryRatio = 1;
    otherRatio = 1;
  } else {
    overallRatio = Math.min(1, powerGen / powerUse);
    if (priority === 'formation') {
      const defAlloc = Math.min(powerGen, defenseUse);
      defenseRatio = defenseUse <= 0 ? 1 : (defAlloc / defenseUse);
      const rem1 = Math.max(0, powerGen - defAlloc);
      const indAlloc = Math.min(rem1, industryUse);
      industryRatio = industryUse <= 0 ? (rem1 > 0 ? 1 : 0) : (indAlloc / industryUse);
      const rem2 = Math.max(0, rem1 - indAlloc);
      otherRatio = otherUse <= 0 ? (rem2 > 0 ? 1 : 0) : Math.min(1, rem2 / otherUse);
    } else {
      const indAlloc = Math.min(powerGen, industryUse);
      industryRatio = industryUse <= 0 ? 1 : (indAlloc / industryUse);
      const rem1 = Math.max(0, powerGen - indAlloc);
      const defAlloc = Math.min(rem1, defenseUse);
      defenseRatio = defenseUse <= 0 ? (rem1 > 0 ? 1 : 0) : (defAlloc / defenseUse);
      const rem2 = Math.max(0, rem1 - defAlloc);
      otherRatio = otherUse <= 0 ? (rem2 > 0 ? 1 : 0) : Math.min(1, rem2 / otherUse);
    }
  }

  game.power.gen = Math.round(powerGen);
  game.power.use = Math.round(powerUse);
  game.power.ratio = overallRatio;
  game.power.priority = priority;
  game.power.defenseUse = Math.round(defenseUse);
  game.power.industryUse = Math.round(industryUse);
  game.power.otherUse = Math.round(otherUse);
  game.power.defenseRatio = defenseRatio;
  game.power.formationRatio = defenseRatio;
  game.power.industryRatio = industryRatio;
  game.power.otherRatio = otherRatio;
  game.power.surplus = Math.max(0, Math.round(powerGen - powerUse));
  game.hasWonderTaiji = wonderTaiji;

  // 若面板缓存已存在，同步刷新配电字段（暂停态切换配电优先级立即生效）
  if (game.factoryAnalytics && typeof game.factoryAnalytics === 'object') {
    game.factoryAnalytics.priority = priority;
    game.factoryAnalytics.powerGen = game.power.gen;
    game.factoryAnalytics.powerUse = game.power.use;
    game.factoryAnalytics.industryRatio = industryRatio;
    game.factoryAnalytics.defenseRatio = defenseRatio;
  }

  // 增量电网拓扑缓存：仅在建筑增删 (_powerGridDirty) / 供电通断变化 / 每 1.5s 重建电线连线，200+ 机器稳 60FPS！
  const gridPowered = powerGen > 0 && overallRatio >= 0.25;
  world._powerLinksAge = (world._powerLinksAge || 0) + Math.max(0, Number(dt) || 0);
  const sigCount = generators.length * 10000 + consumers.length;
  if (
    world._powerGridDirty ||
    !Array.isArray(world._cachedPowerLinks) ||
    world._cachedPowerPowered !== gridPowered ||
    world._cachedPowerSig !== sigCount ||
    world._powerLinksAge >= 1.5
  ) {
    world._cachedPowerLinks = computePowerLinks(generators, consumers, gridPowered);
    world._powerGridDirty = false;
    world._powerLinksAge = 0;
    world._cachedPowerPowered = gridPowered;
    world._cachedPowerSig = sigCount;
  }
  game.powerLinks = world._cachedPowerLinks;

  if (_outBuckets) {
    _outBuckets.scienceGain = scienceGain;
    _outBuckets.machineNoise = machineNoise;
    _outBuckets.hasCyberRoot = hasCyberRoot;
    _outBuckets.relicMods = relicMods;
    _outBuckets.ngMods = ngMods;
    _outBuckets.powerGenRaw = powerGen;
  }

  return game.power;
}

// =========================================================================
// 集中式工业进料 / 收集 / 传输逻辑（全路径受 canIndustrialRun(game) 严格门禁！）
// =========================================================================
function deliverToCollector(game, collectorTile, item, count = 1, source = 'collector') {
  if (!canIndustrialRun(game)) return false;
  if (!collectorTile || !isCompletedFriendlyBuilding(collectorTile.building, 'collector')) return false;
  if (typeof item !== 'string' || !item) return false;
  const cnt = Math.max(1, Math.round(Number(count) || 1));
  _grantItem(game, item, cnt);
  recordDelivered(game, cnt, item, { industrial: true, source });
  collectorTile.building.workProgress = 1;
  collectorTile.building.activeGlow = 4.0;
  if (game.activeLayer === 'surface') {
    game.spawnFloat?.(collectorTile.x * TILE_SIZE + 16, collectorTile.y * TILE_SIZE, `+${cnt}`, '#38f9d7');
  }
  return true;
}

function tryDeliverToTarget(game, targetTile, item, excessProgress = 0, fromDir = null) {
  // 统一工业供电检查：0W 或低电停机态严禁任何传送/进料/收集发生！
  if (!canIndustrialRun(game)) return false;
  if (!targetTile || !isCompletedFriendlyBuilding(targetTile.building)) return false;
  if (typeof item !== 'string' || !item) return false;
  const tb = targetTile.building;

  if ((tb.id === 'belt' || tb.id === 'splitter') && !targetTile.beltItem) {
    targetTile.beltItem = {
      item,
      progress: tb.id === 'splitter' ? 0.52 : Math.min(0.28, Math.max(0, excessProgress)),
      fromDir,
    };
    recordBeltMove(game, 1);
    return true;
  }
  if (tb.id === 'collector') {
    return deliverToCollector(game, targetTile, item, 1, 'collector');
  }
  if ((tb.id === 'furnace' || tb.id === 'resonance_furnace') && !tb.inputItem && !tb.readyOutput && Object.hasOwn(SMELT_MAP, item)) {
    tb.inputItem = item;
    tb.timer = 0;
    tb.idleTimer = 0;
    tb._cycleOverclockWork = 0;
    tb._cycleTotalWork = 0;
    tb.workProgress = 0.02;
    recordBeltMove(game, 1);
    recordItemFlow(game, item, 1, 'cons');
    return true;
  }
  if (tb.id === 'assembler' && !tb.hasMat && !tb.readyOutput) {
    const rec = getAssemblerRecipe(tb.recipeIdx || 0);
    if (rec.inItem === item) {
      tb.hasMat = true;
      tb.customOut = null;
      tb.timer = 0;
      tb.workProgress = 0.02;
      recordBeltMove(game, 1);
      recordItemFlow(game, item, 1, 'cons');
      return true;
    }
    // 农耕×炼丹×天工融合：传送带送入光伏灵麦自动提炼聚灵电池，送入九叶灵芝自动炼制聚气丹！
    if (Object.hasOwn(BELT_AGRI_FUSION, item)) {
      tb.hasMat = true;
      tb.customOut = BELT_AGRI_FUSION[item];
      tb.timer = 0;
      tb.workProgress = 0.02;
      recordBeltMove(game, 1);
      recordItemFlow(game, item, 1, 'cons');
      return true;
    }
  }
  return false;
}

export function updateFactory(game, dt) {
  const world = game?.worlds?.surface;
  if (!world) {
    if (game) game.powerLinks = [];
    return;
  }

  // 1. 权威单源电网计算 + 一次性收集全图设施桶（零重复扫描）
  const buckets = {
    belts: [],
    machines: [],
    sprinklers: [],
    droneHubs: [],
    alchemyStoves: [],
    artisanStations: [],
    scienceGain: 0,
    machineNoise: 0,
    hasCyberRoot: false,
    relicMods: {},
    ngMods: { powerMult: 1, sciMult: 1, factoryMult: 1, cropMult: 1 },
    powerGenRaw: 0,
  };
  updatePowerGrid(game, dt, buckets);

  const {
    belts, machines, sprinklers, droneHubs, alchemyStoves, artisanStations,
    scienceGain, machineNoise, hasCyberRoot, relicMods, ngMods, powerGenRaw,
  } = buckets;
  const priority = game.power.priority;
  const overallRatio = game.power.ratio;
  const defenseRatio = game.power.defenseRatio;
  const industryRatio = game.power.industryRatio;
  const otherRatio = game.power.otherRatio;

  const hasAlchemyElder = hasSectElder(game, 'alchemy_elder');
  const festMods = getUnifiedFestivalMults(game);

  if (!(world._cropCoords instanceof Set)) {
    rebuildCropIndex(world);
  }

  // 仅清除上帧被八卦灵泉滋养过的格子标记（免全图清零）
  if (Array.isArray(world._prevInfusedTiles) && world._prevInfusedTiles.length > 0) {
    for (let i = 0; i < world._prevInfusedTiles.length; i++) {
      world._prevInfusedTiles[i].spiritInfused = false;
    }
    world._prevInfusedTiles.length = 0;
  }

  // 太极炼丹灶 / 丹房（非工业用电产线：绝不计入 stats.industrialDelivered！天工工坊室内加速 +30%）
  for (const tile of alchemyStoves) {
    const b = tile.building;
    const workshopMult = getWorkshopSpeedMult(world, tile.x, tile.y);
    b.inWorkshop = workshopMult > 1;
    const alcSpeed = (hasAlchemyElder ? 1.25 : 1.0) * (ngMods.factoryMult || 1) * festMods.factoryMult * workshopMult;
    b.timer = (b.timer || 0) + dt * alcSpeed;
    b.workProgress = Math.min(1, b.timer / 28);
    b.opStatus = 'running';
    if (b.timer >= 28) {
      b.timer = 0;
      b.workProgress = 0;
      _grantItem(game, 'pill_qi', 1);
      recordItemFlow(game, 'pill_qi', 1, 'prod');
      recordDelivered(game, 1, 'pill_qi', { industrial: false, source: 'alchemy_stove' });
      if (game.activeLayer === 'surface') {
        game.spawnFloat?.(tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE, '+1 聚气丹', '#d8b4fe');
      }
    }
  }

  // v3.4.0 田园手作加工站（ferment_barrel 仙酿木桶 → 青云灵酒；drying_rack 灵植烘干架 → 金纹干芝）
  // 产出走 FarmEconomy.recordProduction(..., { source: 'crafted' })，严防市场购粮套利并继承上品星级！
  if (artisanStations.length > 0) {
    const inspiredCrafters = Array.isArray(game.disciples)
      ? game.disciples.filter((d) => d && d.hp > 0 && !d.dead && getDiscipleInspirationModifiers(d).craftSpeedMult > 1)
      : [];
    const gradeRank = { normal: 0, silver: 1, gold: 2 };
    const rankGrade = ['normal', 'silver', 'gold'];

    for (const tile of artisanStations) {
      const b = tile.building;
      const isBarrel = b.id === 'ferment_barrel';
      const cycle = isBarrel ? 18.0 : 14.0;
      const outItemId = isBarrel ? 'spirit_wine' : 'dried_lingzhi';
      const outLabel = isBarrel ? '青云灵酒' : '金纹干芝';
      const workshopMult = getWorkshopSpeedMult(world, tile.x, tile.y);
      b.inWorkshop = workshopMult > 1;

      // 周围 192px 内若有处于「天工灵感」态的门人，享 +40% 制作加速！
      let inspMult = 1.0;
      if (inspiredCrafters.length > 0) {
        const bxPx = tile.x * TILE_SIZE + 16;
        const byPx = tile.y * TILE_SIZE + 16;
        for (const d of inspiredCrafters) {
          if (Math.hypot((d.x || 0) - bxPx, (d.y || 0) - byPx) <= 192) {
            inspMult = Math.max(inspMult, getDiscipleInspirationModifiers(d).craftSpeedMult);
          }
        }
      }

      if (!b.inputItem) {
        const candidates = isBarrel
          ? [{ itemId: 'rice', qty: 2 }, { itemId: 'peach_fruit', qty: 1 }]
          : [{ itemId: 'lingzhi', qty: 1 }];
        // 优先从朝向本设施的传送带取料，其次经 FarmEconomy.consumeLedgerStock 从仓库核销取料
        for (const cand of candidates) {
          if (cand.qty === 1) {
            let beltLoaded = false;
            for (let d = 0; d < 4; d++) {
              const inTile = getTile(world, tile.x + DIR_DX[d], tile.y + DIR_DY[d]);
              if (doesBeltPointTo(inTile, tile.x, tile.y) && inTile.beltItem && inTile.beltItem.progress >= 0.85 && inTile.beltItem.item === cand.itemId) {
                inTile.beltItem = null;
                b.inputItem = cand.itemId;
                b._inputQuality = 'normal';
                b._fromMarket = false;
                b.timer = 0;
                recordItemFlow(game, cand.itemId, 1, 'cons');
                beltLoaded = true;
                break;
              }
            }
            if (beltLoaded) break;
          }
          if ((game.inv?.[cand.itemId] || 0) >= cand.qty) {
            // 优先消耗已验证自产农田库存，保证自产作物酿制/烘干稳定输出 source: 'crafted'
            let spent = FarmEconomy.consumeLedgerStock(game, cand.itemId, cand.qty, { source: 'farm' });
            if (!spent?.ok) {
              spent = FarmEconomy.consumeLedgerStock(game, cand.itemId, cand.qty);
            }
            if (spent?.ok) {
              const batches = Array.isArray(spent.batches) ? spent.batches : [];
              let minRank = batches.length > 0 ? 2 : 0;
              let anyMarket = false;
              for (const lot of batches) {
                const r = gradeRank[lot.quality] ?? 0;
                if (r < minRank) minRank = r;
                if (lot.source === 'market') anyMarket = true;
              }
              b.inputItem = cand.itemId;
              b._inputQuality = rankGrade[minRank] || 'normal';
              b._fromMarket = anyMarket;
              b.timer = 0;
              recordItemFlow(game, cand.itemId, cand.qty, 'cons');
              break;
            }
          }
        }
      }

      if (b.inputItem) {
        const artisanSpeed = (hasAlchemyElder ? 1.25 : 1.0) * (ngMods.factoryMult || 1) * festMods.factoryMult * workshopMult * inspMult;
        b.timer = (b.timer || 0) + dt * artisanSpeed;
        b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));
        b.opStatus = 'running';
        if (b.timer >= cycle) {
          const outQuality = b._inputQuality || 'normal';
          const outSource = b._fromMarket ? 'market' : 'crafted';
          b.inputItem = null;
          b._inputQuality = 'normal';
          b._fromMarket = false;
          b.timer = 0;
          b.workProgress = 0;
          const prodRes = FarmEconomy.recordProduction(game, {
            itemId: outItemId,
            quantity: 1,
            quality: outQuality,
            source: outSource,
          });
          if (!prodRes?.ok) {
            _grantItem(game, outItemId, 1);
          }
          recordItemFlow(game, outItemId, 1, 'prod');
          recordDelivered(game, 1, outItemId, { industrial: false, source: b.id });
          if (game.activeLayer === 'surface') {
            const qTag = outQuality === 'gold' ? ' · 金星' : (outQuality === 'silver' ? ' · 银星' : '');
            game.spawnFloat?.(tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE - 4, `+1 ${outLabel}${qTag}`, isBarrel ? '#fbbf24' : '#e9c46a');
          }
        }
      } else {
        b.workProgress = 0;
        b.opStatus = 'idle';
      }
    }
  }

  // 安全读取流域生态持久倍率（带异常/非有限数兜底，杜绝畸形存档导致工厂更新崩溃）
  const ecoMods = _safeEcologyModifiers(game);
  const ecoFactoryMult = _safePosMult(ecoMods?.factorySpeedMult, 0.25, 4.0);
  const ecoSciMult = _safePosMult(ecoMods?.sciMult, 0.25, 4.0);
  const ecoMiningMult = _safePosMult(ecoMods?.miningYieldMult, 0.25, 4.0);

  // 书院持续产出悟道科研点（大长老 +15%、灵脉共鸣 +35%、cyber_root +25%、NG+ 与流域山灵科研倍率）
  if (scienceGain > 0) {
    let mult = 1;
    if (game.hasPolicy?.('dao_resonance')) mult *= 1.35;
    if (hasCyberRoot) mult *= 1.25;
    if (hasSectElder(game, 'grand_elder')) mult *= 1.15;
    if (relicMods?.sciMult) mult *= relicMods.sciMult;
    if (ngMods?.sciMult) mult *= ngMods.sciMult;
    if (ecoSciMult !== 1.0) mult *= ecoSciMult;
    const sciPowerMult = otherRatio >= 0.25 ? (0.4 + 0.6 * otherRatio) : 0.25;
    _grantItem(game, 'science', scienceGain * mult * dt * sciPowerMult);
  }

  // 机器产线产生噪音吸引远方丧尸（坚壁清野国策降低噪音）
  if (machineNoise > 0) {
    const nMult = game.hasPolicy?.('iron_bastion') ? 0.6 : 1.0;
    game.noiseLevel = Math.min(100, Math.max(game.noiseLevel || 0, machineNoise * nMult));
  }

  // 2. 青玉洒水器 × 灵能电网 × 修仙联动：润泽周围 3x3 灵田（尊重水闸排水行 draining，不破坏金星灵芝排干！）；供电 >= 50% 赋予 spiritInfused
  const sprinklerPowered = powerGenRaw > 0 && overallRatio >= 0.5;
  const sprinklerRadius = Number.isSafeInteger(BUILDINGS.sprinkler?.waterRadius) ? BUILDINGS.sprinkler.waterRadius : 1;
  if (!Array.isArray(world._prevInfusedTiles)) world._prevInfusedTiles = [];
  for (const st of sprinklers) {
    for (let dy = -sprinklerRadius; dy <= sprinklerRadius; dy++) {
      for (let dx = -sprinklerRadius; dx <= sprinklerRadius; dx++) {
        const nt = getTile(world, st.x + dx, st.y + dy);
        if (nt && nt.tilled && !nt.draining) {
          nt.watered = true;
          nt.moisture = Math.max(Number(nt.moisture) || 0, 0.85);
          syncCropIndexForTile(world, nt);
          if (sprinklerPowered) {
            nt.spiritInfused = true;
            world._prevInfusedTiles.push(nt);
          }
        }
      }
    }
  }

  // 2a. 推进大世界活态自然生态（雨后野生灵菇萌发；表世界全部作物生长现统一由 Farming.stepFarm 权威推进，此处绝不重复双写！）
  updateLivingNature(world, game, dt);

  const oathBuff = typeof getCompanionOathBuff === 'function' ? getCompanionOathBuff(game) : null;
  const mwBonuses = typeof getMasterworkPassiveBonuses === 'function' ? getMasterworkPassiveBonuses(game) : null;
  const mwFactoryMult = _safePosMult(mwBonuses?.factorySpeedMult, 0.25, 4.0);

  // 工业加速倍率（严格依 canIndustrialRun(game) 与 industryRatio 驱动，0W/低电全链路绝对停机！并接入署名杰作与山灵缔约产线加速）
  const indRun = canIndustrialRun(game);
  const speedMult = (indRun ? industryRatio : 0)
    * (game.hasPolicy?.('industrial_rush') ? 1.45 : 1.0)
    * (hasSectElder(game, 'tiangong_elder') ? 1.25 : 1.0)
    * (ownsSettlement(game, 'mojia') ? 1.30 : 1.0)
    * (relicMods?.factoryMult || 1.0)
    * (ngMods?.factoryMult || 1.0)
    * (oathBuff?.factorySpeedMult || 1.0)
    * (festMods.factoryMult || 1.0)
    * mwFactoryMult
    * ecoFactoryMult;
  const tamedOxen = Array.isArray(game.beasts)
    ? game.beasts.filter((bx) => bx && bx.tamed && bx.hp > 0 && bx.speciesId === 'armored_ox')
    : [];

  // 辅助：尝试将机器已完成的 readyOutput 排往出口建筑（严格受供电与出口容积约束，绝不堵塞瞬移！）
  const tryFlushReadyOutput = (b, outTile, dir) => {
    if (!indRun) return false;
    const ro = b.readyOutput;
    if (!ro || !ro.item || (ro.count || 0) <= 0) {
      b.readyOutput = null;
      return true;
    }
    if (outTile && isCompletedFriendlyBuilding(outTile.building, 'collector')) {
      if (deliverToCollector(game, outTile, ro.item, ro.count, 'machine_collector')) {
        b.readyOutput = null;
        b.timer = 0;
        b.workProgress = 0;
        return true;
      }
      return false;
    }
    if (tryDeliverToTarget(game, outTile, ro.item, 0, dir)) {
      ro.count -= 1;
      if (ro.count <= 0) {
        b.readyOutput = null;
        b.timer = 0;
        b.workProgress = 0;
        return true;
      }
      b.workProgress = 1;
      return false;
    }
    b.workProgress = 1;
    return false;
  };

  // 3. 自动化机器逻辑 (钻机 / 熔炉 / 装配机 / 储物枢纽) — 严打无电生产、无矿产石、堵塞瞬移、侧方偷吸！
  for (const tile of machines) {
    const b = tile.building;
    const dir = Number.isFinite(Number(b.dir)) ? (((Math.trunc(Number(b.dir)) % 4) + 4) % 4) : 1;
    const outX = tile.x + DIR_DX[dir];
    const outY = tile.y + DIR_DY[dir];
    const outTile = getTile(world, outX, outY);

    if (b.id === 'drill') {
      const cycle = 3.0;
      const hasInvalidDirectRes = Boolean(tile.resource && !isRealOreVein(tile.resource));
      const veinTile = hasInvalidDirectRes ? null : findAdjacentOreVein(world, tile);
      const rockTile = (!veinTile && !tile.resource) ? findAdjacentMountainRock(world, tile, false) : null;
      const deepOre = (!veinTile && !rockTile && !tile.resource && tile.ground === 'cave_stone')
        ? resolveDeepStrataOre(world, tile)
        : null;
      if (!indRun) {
        b.opStatus = 'no_power';
        continue;
      }
      if (b.readyOutput) {
        if (!tryFlushReadyOutput(b, outTile, dir)) {
          b.opStatus = 'jammed';
          continue;
        }
      }
      // 仅当存在真实矿脉、相邻山体矿脉/岩壁、或已凿穿的山腹岩地 (cave_stone) 时才允许开采，严禁空草地凭空产矿！
      if (!veinTile && !rockTile && !deepOre) {
        b.timer = 0;
        b.workProgress = 0;
        b.opStatus = 'no_ore';
        continue;
      }

      const dxPx = tile.x * TILE_SIZE + 16, dyPx = tile.y * TILE_SIZE + 16;
      const nearOx = tamedOxen.some((ox) => Math.hypot(ox.x - dxPx, ox.y - dyPx) <= 180);
      const drillEcoRate = ecoMiningMult < 1.0 ? ecoMiningMult : 1.0;
      b.timer = (b.timer || 0) + dt * speedMult * (nearOx ? 1.4 : 1.0) * drillEcoRate;
      b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));
      b.opStatus = 'running';

      if (b.timer >= cycle) {
        let oreType = null;
        if (veinTile) {
          oreType = resolveMineableVeinOutput(veinTile.resource);
          const reservesNow = getMineableVeinReserves(veinTile.resource);
          if (!oreType || !Number.isFinite(reservesNow) || reservesNow <= 0 || !consumeVeinReserve(game, world, veinTile)) {
            b.timer = 0;
            b.workProgress = 0;
            b.opStatus = 'no_ore';
            continue;
          }
        } else if (rockTile) {
          const rockOut = resolveMountainRockOutput(rockTile.rock);
          if (!rockOut || !rockOut.primary || !consumeMountainRockDrillReserve(game, world, rockTile)) {
            b.timer = 0;
            b.workProgress = 0;
            b.opStatus = 'no_ore';
            continue;
          }
          oreType = rockOut.primary;
        } else {
          oreType = deepOre;
        }
        let outCount = 1;
        if (ecoMiningMult > 1.0) {
          b._ecoBonusFrac = (Number.isFinite(b._ecoBonusFrac) ? b._ecoBonusFrac : 0) + (ecoMiningMult - 1.0);
          if (b._ecoBonusFrac >= 1.0) {
            const extra = Math.floor(b._ecoBonusFrac);
            b._ecoBonusFrac -= extra;
            outCount += extra;
          }
        }
        recordItemFlow(game, oreType, outCount, 'prod');
        b.readyOutput = { item: oreType, count: outCount };
        if (!tryFlushReadyOutput(b, outTile, dir)) {
          b.opStatus = 'jammed';
        }
      }
    } else if (b.id === 'furnace') {
      const cycle = 2.6;
      if (!indRun) {
        b.opStatus = 'no_power';
        continue;
      }
      if (b.readyOutput) {
        if (!tryFlushReadyOutput(b, outTile, dir)) {
          b.opStatus = 'jammed';
          continue;
        }
      }
      // 仅允许从「朝向正指本熔炉」的相邻传送带进料（堵死的侧向横排传送带严禁被偷吸！）
      if (!b.inputItem) {
        for (let d = 0; d < 4; d++) {
          const ix = tile.x + DIR_DX[d], iy = tile.y + DIR_DY[d];
          if (ix === outX && iy === outY) continue;
          const inTile = getTile(world, ix, iy);
          if (
            doesBeltPointTo(inTile, tile.x, tile.y) &&
            inTile.beltItem &&
            inTile.beltItem.progress >= 0.85 &&
            Object.hasOwn(SMELT_MAP, inTile.beltItem.item)
          ) {
            b.inputItem = inTile.beltItem.item;
            inTile.beltItem = null;
            b.timer = 0;
            b.idleTimer = 0;
            recordItemFlow(game, b.inputItem, 1, 'cons');
            break;
          }
        }
        // 自动冶炼兜底：若空闲超过 1.2 秒且没有传送带供料，则从宗门仓库自动抽取原矿冶炼！
        if (!b.inputItem) {
          b.idleTimer = (b.idleTimer || 0) + dt;
          if (b.idleTimer >= 1.2) {
            for (const oreId of AUTO_SMELT_PRIORITY) {
              if ((game.inv?.[oreId] || 0) >= 1) {
                game.inv[oreId] -= 1;
                b.inputItem = oreId;
                b.timer = 0;
                b.idleTimer = 0;
                recordItemFlow(game, oreId, 1, 'cons');
                break;
              }
            }
          }
        }
      }

      const workshopMult = getWorkshopSpeedMult(world, tile.x, tile.y);
      b.inWorkshop = workshopMult > 1;
      if (b.inputItem) {
        b.timer = (b.timer || 0) + dt * speedMult * workshopMult;
        b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));
        b.opStatus = 'running';
        if (b.timer >= cycle) {
          const produced = SMELT_MAP[b.inputItem];
          b.inputItem = null;
          recordItemFlow(game, produced, 1, 'prod');
          b.readyOutput = { item: produced, count: 1 };
          if (!tryFlushReadyOutput(b, outTile, dir)) {
            b.opStatus = 'jammed';
          }
        }
      } else {
        b.workProgress = 0;
        b.opStatus = 'idle';
      }
    } else if (b.id === 'resonance_furnace') {
      // 地脉共鸣炉（山腹洞府专属高阶工业炉：受 Resonance.getRoomState 洞府共鸣加速，按静默/超频向流域汇报生态扰动！）
      const cycle = 2.2;
      const room = Resonance.getRoomState(world, tile.x, tile.y);
      const mode = b.furnaceMode === 'overclock' ? 'overclock' : 'quiet';
      b.furnaceMode = mode;
      b.roomScore = room.score;
      b.roomTier = room.tier;
      if (!indRun) {
        b.opStatus = 'no_power';
        continue;
      }
      if (b.readyOutput) {
        if (!tryFlushReadyOutput(b, outTile, dir)) {
          b.opStatus = 'jammed';
          continue;
        }
      }
      if (!b.inputItem) {
        for (let d = 0; d < 4; d++) {
          const ix = tile.x + DIR_DX[d], iy = tile.y + DIR_DY[d];
          if (ix === outX && iy === outY) continue;
          const inTile = getTile(world, ix, iy);
          if (
            doesBeltPointTo(inTile, tile.x, tile.y) &&
            inTile.beltItem &&
            inTile.beltItem.progress >= 0.85 &&
            Object.hasOwn(SMELT_MAP, inTile.beltItem.item)
          ) {
            b.inputItem = inTile.beltItem.item;
            inTile.beltItem = null;
            b.timer = 0;
            b.idleTimer = 0;
            b._cycleOverclockWork = 0;
            b._cycleTotalWork = 0;
            recordItemFlow(game, b.inputItem, 1, 'cons');
            break;
          }
        }
        if (!b.inputItem) {
          b.idleTimer = (b.idleTimer || 0) + dt;
          if (b.idleTimer >= 1.2) {
            for (const oreId of AUTO_SMELT_PRIORITY) {
              if ((game.inv?.[oreId] || 0) >= 1) {
                game.inv[oreId] -= 1;
                b.inputItem = oreId;
                b.timer = 0;
                b.idleTimer = 0;
                b._cycleOverclockWork = 0;
                b._cycleTotalWork = 0;
                recordItemFlow(game, oreId, 1, 'cons');
                break;
              }
            }
          }
        }
      }

      const workshopMult = getWorkshopSpeedMult(world, tile.x, tile.y);
      b.inWorkshop = workshopMult > 1;
      if (b.inputItem) {
        const modeMult = mode === 'overclock' ? 1.45 : 1.0;
        const roomMult = _safePosMult(room.factorySpeedMult, 0.5, 3.0);
        const workDelta = dt * speedMult * modeMult * roomMult * workshopMult;
        b.timer = (b.timer || 0) + workDelta;
        b._cycleTotalWork = (Number.isFinite(b._cycleTotalWork) ? b._cycleTotalWork : 0) + workDelta;
        if (mode === 'overclock') {
          b._cycleOverclockWork = (Number.isFinite(b._cycleOverclockWork) ? b._cycleOverclockWork : 0) + workDelta;
        }
        b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));
        b.opStatus = 'running';

        // 按模式独立累积生态时长（彻底杜绝 99% 超频→1% 切静默逃避扰动，或反过来混算生态账！）
        if (mode === 'overclock') {
          b._ecoOverclockAccum = (Number.isFinite(b._ecoOverclockAccum) ? b._ecoOverclockAccum : 0) + dt;
          if (b._ecoOverclockAccum >= 1.0) {
            const span = b._ecoOverclockAccum;
            b._ecoOverclockAccum = 0;
            Ecology.recordEcologicalEvent(game, {
              kind: 'furnace_overclock',
              tx: tile.x,
              ty: tile.y,
              amount: Math.max(0.25, span * (1 - (room.acousticShield || 0))),
            });
          }
        } else {
          b._ecoQuietAccum = (Number.isFinite(b._ecoQuietAccum) ? b._ecoQuietAccum : 0) + dt;
          if (b._ecoQuietAccum >= 1.0) {
            const span = b._ecoQuietAccum;
            b._ecoQuietAccum = 0;
            Ecology.recordEcologicalEvent(game, {
              kind: 'furnace_quiet',
              tx: tile.x,
              ty: tile.y,
              amount: span,
            });
          }
        }

        if (b.timer >= cycle) {
          const produced = SMELT_MAP[b.inputItem];
          b.inputItem = null;
          // 仅当本炉周期至少 85% 实际冶炼进度在超频态完成时，才计入真正超频周期并参与每 2 炉双倍精材暴击！
          const totalWork = Math.max(cycle, Number.isFinite(b._cycleTotalWork) ? b._cycleTotalWork : (b.timer || cycle));
          const ocWork = Math.max(0, Number.isFinite(b._cycleOverclockWork) ? b._cycleOverclockWork : 0);
          const isGenuineOverclockCycle = (mode === 'overclock') && (ocWork / totalWork >= 0.85);
          b._cycleOverclockWork = 0;
          b._cycleTotalWork = 0;
          b._cycles = (b._cycles || 0) + 1;
          if (isGenuineOverclockCycle) {
            b._overclockCycles = (b._overclockCycles || 0) + 1;
          }
          const bonusYield = (isGenuineOverclockCycle && room.isCaveRoom && room.score >= 52 && (b._overclockCycles % 2 === 0)) ? 2 : 1;
          recordItemFlow(game, produced, bonusYield, 'prod');
          b.readyOutput = { item: produced, count: bonusYield };
          if (!tryFlushReadyOutput(b, outTile, dir)) {
            b.opStatus = 'jammed';
          }
        }
      } else {
        b.workProgress = 0;
        b.opStatus = 'idle';
      }
    } else if (b.id === 'assembler') {
      const cycle = 4.0;
      const rec = getAssemblerRecipe(b.recipeIdx || 0);
      b.recipeLabel = rec.label;
      if (!indRun) {
        b.opStatus = 'no_power';
        continue;
      }
      if (b.readyOutput) {
        if (!tryFlushReadyOutput(b, outTile, dir)) {
          b.opStatus = 'jammed';
          continue;
        }
      }
      if (!b.hasMat) {
        // 仅允许从「朝向正指本装配机」的相邻传送带进料（严禁侧向偷吸！）
        for (let d = 0; d < 4; d++) {
          const ix = tile.x + DIR_DX[d], iy = tile.y + DIR_DY[d];
          if (ix === outX && iy === outY) continue;
          const inTile = getTile(world, ix, iy);
          if (!doesBeltPointTo(inTile, tile.x, tile.y) || !inTile.beltItem || inTile.beltItem.progress < 0.85) {
            continue;
          }
          const beltItemId = inTile.beltItem.item;
          if (beltItemId === rec.inItem) {
            inTile.beltItem = null;
            b.hasMat = true;
            b.customOut = null;
            b.timer = 0;
            recordItemFlow(game, beltItemId, 1, 'cons');
            break;
          }
          if (Object.hasOwn(BELT_AGRI_FUSION, beltItemId)) {
            inTile.beltItem = null;
            b.hasMat = true;
            b.customOut = BELT_AGRI_FUSION[beltItemId];
            b.timer = 0;
            recordItemFlow(game, beltItemId, 1, 'cons');
            break;
          }
        }
        // 或者直接从仓库原料自动补料
        if (!b.hasMat && (game.inv?.[rec.inItem] || 0) >= 1) {
          game.inv[rec.inItem] -= 1;
          b.hasMat = true;
          b.customOut = null;
          b.timer = 0;
          recordItemFlow(game, rec.inItem, 1, 'cons');
        }
      }

      const workshopMult = getWorkshopSpeedMult(world, tile.x, tile.y);
      b.inWorkshop = workshopMult > 1;
      if (b.hasMat) {
        b.timer = (b.timer || 0) + dt * speedMult * workshopMult;
        b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));
        b.opStatus = 'running';
        if (b.timer >= cycle) {
          const outSpec = b.customOut || rec;
          const cnt = outSpec.outCount || 1;
          b.hasMat = false;
          b.customOut = null;
          recordItemFlow(game, outSpec.outItem, cnt, 'prod');
          b.readyOutput = { item: outSpec.outItem, count: cnt };
          if (!tryFlushReadyOutput(b, outTile, dir)) {
            b.opStatus = 'jammed';
          }
        }
      } else {
        b.workProgress = 0;
        b.opStatus = 'idle';
      }
    } else if (b.id === 'collector') {
      b.workProgress = Math.max(0, (b.workProgress || 0) - dt * 2.2);
      b.activeGlow = Math.max(0, (b.activeGlow || 0) - dt);
      // 收集器必须有工业供电，否则严格停机绝不偷吸传送带！
      if (!indRun) {
        b.opStatus = 'no_power';
        continue;
      }
      // 严格校验相邻传送带朝向必须正指向本收集器（堵死的侧向横排传送带严禁被偷吸！）
      for (let d = 0; d < 4; d++) {
        const ix = tile.x + DIR_DX[d], iy = tile.y + DIR_DY[d];
        const inTile = getTile(world, ix, iy);
        if (
          doesBeltPointTo(inTile, tile.x, tile.y) &&
          inTile.beltItem &&
          inTile.beltItem.progress >= 0.85
        ) {
          const itId = inTile.beltItem.item;
          if (deliverToCollector(game, tile, itId, 1, 'collector')) {
            inTile.beltItem = null;
          }
        }
      }
      b.opStatus = (b.activeGlow || 0) > 0 ? 'running' : 'idle';
    }
  }

  // 4. 传送带物品实体流动（0W/低电时全链路 0 移动，彻底移除 0.40 保底速度！）
  const beltSpeed = indRun ? (1.65 * industryRatio) : 0;

  if (indRun && beltSpeed > 0) {
    // 阶段 A：推进所有传送带上物品的进度
    for (const tile of belts) {
      if (!tile.beltItem) continue;
      tile.beltItem.progress += dt * beltSpeed;
    }

    // 阶段 B：多轮接力传递，确保长链条和 90° 拐角紧密相连时不互相卡死，且同一物品每帧最多移动一次
    const movedItems = new Set();
    for (let pass = 0; pass < 4; pass++) {
      let anyMoved = false;
      for (const tile of belts) {
        const bi = tile.beltItem;
        if (!bi || bi.progress < 1.0 || movedItems.has(bi)) continue;

        const dir = Number.isFinite(Number(tile.building.dir))
          ? (((Math.trunc(Number(tile.building.dir)) % 4) + 4) % 4)
          : 1;
        const excess = bi.progress - 1.0;

        // 双向灵能分流器 (splitter)：自动左右/直行轮流分流，遇堵自动切换另一支路！
        if (tile.building.id === 'splitter') {
          const backDir = typeof bi.fromDir === 'number' ? (bi.fromDir + 2) % 4 : (dir + 2) % 4;
          const candDirs = [(dir + 3) % 4, (dir + 1) % 4, dir].filter((d) => d !== backDir);
          const startIdx = (tile.building.splitIdx || 0) % Math.max(1, candDirs.length);
          let splitDone = false;
          for (let off = 0; off < candDirs.length; off++) {
            const outD = candDirs[(startIdx + off) % candDirs.length];
            const targetT = getTile(world, tile.x + DIR_DX[outD], tile.y + DIR_DY[outD]);
            if (!targetT || !isCompletedFriendlyBuilding(targetT.building)) continue;
            if (targetT.building.id === 'belt' && (targetT.building.dir ?? 1) === (outD + 2) % 4) continue;
            if (tryDeliverToTarget(game, targetT, bi.item, excess, outD)) {
              if (targetT.beltItem) movedItems.add(targetT.beltItem);
              tile.beltItem = null;
              tile.building.splitIdx = (startIdx + off + 1) % Math.max(1, candDirs.length);
              splitDone = true;
              anyMoved = true;
              break;
            }
          }
          if (splitDone) continue;
        }

        const forward = getTile(world, tile.x + DIR_DX[dir], tile.y + DIR_DY[dir]);

        // 严格向前方目标传递（传送带、分流器、储物枢纽、熔炉、装配机）
        if (tryDeliverToTarget(game, forward, bi.item, excess, dir)) {
          if (forward?.beltItem) movedItems.add(forward.beltItem);
          tile.beltItem = null;
          anyMoved = true;
          continue;
        }

        // 仅允许传送带间 90° 拐角顺接（严禁向侧方 collector / furnace / assembler 偷排！）
        const forwardIsReceiver = forward && isCompletedFriendlyBuilding(forward.building)
          && ['belt', 'splitter', 'collector', 'furnace', 'resonance_furnace', 'assembler'].includes(forward.building.id);
        if (!forwardIsReceiver) {
          let turned = false;
          for (const sideDir of [(dir + 1) % 4, (dir + 3) % 4]) {
            const sideTile = getTile(world, tile.x + DIR_DX[sideDir], tile.y + DIR_DY[sideDir]);
            if (!sideTile || !isCompletedFriendlyBuilding(sideTile.building)) continue;
            // 严禁侧向倾倒至收集器/熔炉/装配机，只允许转接至非逆向传送带/分流器
            if (sideTile.building.id !== 'belt' && sideTile.building.id !== 'splitter') continue;
            if (sideTile.building.id === 'belt') {
              const sDir = sideTile.building.dir ?? 1;
              if (sDir === (sideDir + 2) % 4) continue;
            }
            if (tryDeliverToTarget(game, sideTile, bi.item, excess, sideDir)) {
              if (sideTile.beltItem) movedItems.add(sideTile.beltItem);
              tile.beltItem = null;
              turned = true;
              anyMoved = true;
              break;
            }
          }
          if (turned) continue;
        }
      }
      if (!anyMoved) break;
    }

    // 阶段 C：仍被前方占用的物品停留在带尾等待空位
    for (const tile of belts) {
      if (tile.beltItem && tile.beltItem.progress >= 1.0) {
        tile.beltItem.progress = 0.99;
      }
    }
  }

  // 5. 灵能物流无人机港 (drone_hub) — 每座满电港派遣 2 架飞空翡翠无人机，仅拾取成熟作物、带尾滞留物与 100% 完工成品！
  updateLogisticsDrones(game, world, droneHubs, indRun ? industryRatio : 0, dt);
  for (const hub of droneHubs) {
    if (!hub?.building) continue;
    const hKey = `${hub.x},${hub.y}`;
    const busy = (game.logisticsDrones || []).some((d) => d.hubKey === hKey && d.state !== 'idle');
    hub.building.opStatus = !indRun ? 'no_power' : (busy ? 'running' : 'idle');
  }

  // 6. 基于 60 秒 1 秒环形桶的 O(1) 实时产线分析 + 12 点趋势曲线 + 瓶颈精准坐标诊断
  const nowSec = _simNow(game);
  const ring = _ensureAnalyticsRing(game);
  const curSec = _advanceRing(ring, nowSec);
  const minValidSec = curSec - ANALYTICS_WINDOW_SEC + 1;

  let totalDeliveries60 = 0;
  let totalBeltMoves60 = 0;
  const agg = Object.create(null);
  const sparkline = new Array(12).fill(0);

  for (let i = 0; i < ANALYTICS_WINDOW_SEC; i++) {
    const b = ring.buckets[i];
    if (b.sec < minValidSec || b.sec > curSec) continue;
    totalDeliveries60 += b.deliveries;
    totalBeltMoves60 += b.beltMoves;
    const ageSec = curSec - b.sec;
    const spIdx = Math.max(0, Math.min(11, 11 - Math.floor(ageSec / 5)));
    sparkline[spIdx] += b.prodTotal;

    for (const itemId in b.items) {
      const src = b.items[itemId];
      let dst = agg[itemId];
      if (!dst) {
        dst = { prod: 0, cons: 0, deliv: 0 };
        agg[itemId] = dst;
      }
      dst.prod += src.prod;
      dst.cons += src.cons;
      dst.deliv += src.deliv;
    }
  }

  const activeSpan = Math.max(1, curSec - ring.startSec + 1);
  const elapsedWindow = Math.max(8, Math.min(ANALYTICS_WINDOW_SEC, activeSpan));
  const rateScale = 60 / elapsedWindow;

  const byItem = {};
  const itemRows = [];
  for (const id of Object.keys(agg)) {
    const v = agg[id];
    const prodPerMin = Math.round(v.prod * rateScale * 10) / 10;
    const consPerMin = Math.round(v.cons * rateScale * 10) / 10;
    const netPerMin = Math.round((prodPerMin - consPerMin) * 10) / 10;
    const itemDef = Object.hasOwn(ITEMS, id) ? ITEMS[id] : null;
    const row = {
      id,
      name: itemDef?.name || id,
      icon: itemDef?.icon || '📦',
      prodPerMin,
      consPerMin,
      netPerMin,
      produced60: v.prod,
      consumed60: v.cons,
      delivered60: v.deliv,
    };
    byItem[id] = row;
    itemRows.push(row);
  }
  itemRows.sort((a, b) => (b.prodPerMin + b.consPerMin) - (a.prodPerMin + a.consPerMin));

  const counts = { running: 0, idle: 0, no_power: 0, no_ore: 0, jammed: 0, total: 0 };
  const bottlenecks = [];
  const STATUS_REASON = {
    no_power: '电力不足停机（请扩建发电或切换配电优先级）',
    no_ore: '下方及邻格无未枯竭矿脉（请迁至矿脉旁）',
    jammed: '出口传送带堵塞或未连接储物枢纽',
  };
  for (const t of [...machines, ...droneHubs]) {
    const b = t?.building;
    if (!b) continue;
    counts.total += 1;
    const st = b.opStatus || 'idle';
    if (Object.hasOwn(counts, st)) counts[st] += 1;
    if (st === 'no_power' || st === 'no_ore' || st === 'jammed') {
      const def = Object.hasOwn(BUILDINGS, b.id) ? BUILDINGS[b.id] : null;
      bottlenecks.push({
        tx: t.x,
        ty: t.y,
        wx: t.x * TILE_SIZE + 16,
        wy: t.y * TILE_SIZE + 16,
        buildingId: b.id,
        name: def?.name || b.id,
        icon: def?.icon || '⚙️',
        status: st,
        reason: STATUS_REASON[st],
      });
    }
  }

  game.factoryAnalytics = {
    windowSec: Math.round(elapsedWindow),
    ringSize: ANALYTICS_WINDOW_SEC,
    priority,
    powerGen: game.power.gen,
    powerUse: game.power.use,
    industryRatio,
    defenseRatio,
    items: itemRows,
    byItem,
    sparkline,
    bottlenecks,
    counts,
  };

  const activeMachines = counts.running;
  const deliveredPerMin = Math.round((totalDeliveries60 / elapsedWindow) * 60);
  const beltMovesPerMin = Math.round((totalBeltMoves60 / elapsedWindow) * 60);
  game.factoryThroughput = {
    itemsPerMin: deliveredPerMin,
    deliveredPerMin,
    beltMovesPerMin,
    activeMachines,
    droneCount: (game.logisticsDrones || []).length,
    totalDelivered: game.stats?.factoryDelivered || 0,
  };
}

// =========================================================================
// 物流无人机在途货运持久化 (sanitizeLogisticsDrones / serializeLogisticsDrones / hydrateLogisticsDrones)
// =========================================================================
const MIN_DRONE_SERIALIZE_CAP = 256;
const MAX_PERSISTED_SETTLED_DRONE_IDS = 512;

function _countActiveDroneHubs(world) {
  if (!world) return 0;
  let count = 0;
  try {
    if (!(world._buildingCoords instanceof Set)) rebuildBuildingIndex(world);
    forEachBuildingTile(world, (t) => {
      if (isCompletedFriendlyBuilding(t?.building, 'drone_hub')) count += 1;
    });
  } catch (_) {}
  return count;
}

function _ensureSettledDroneSet(game) {
  if (!(game._settledDroneDeliveries instanceof Set)) {
    const init = Array.isArray(game._settledDroneDeliveries)
      ? game._settledDroneDeliveries.filter((id) => typeof id === 'string' && id.length > 0 && id.length <= 64)
      : [];
    game._settledDroneDeliveries = new Set(init);
  }
  return game._settledDroneDeliveries;
}

function _markDroneDeliverySettled(game, deliveryId) {
  if (!game || typeof deliveryId !== 'string' || !deliveryId) return;
  const settled = _ensureSettledDroneSet(game);
  settled.add(deliveryId);
  if (settled.size > MAX_PERSISTED_SETTLED_DRONE_IDS) {
    const excess = settled.size - MAX_PERSISTED_SETTLED_DRONE_IDS;
    let removed = 0;
    for (const oldId of settled) {
      settled.delete(oldId);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function _nextDeliveryId(hubKey) {
  _droneDeliverySeq += 1;
  return `dlv_${hubKey || '0,0'}_${Date.now().toString(36)}_${_droneDeliverySeq}`;
}

function _parseHubKey(hubKey) {
  if (typeof hubKey !== 'string') return null;
  const parts = hubKey.split(',');
  if (parts.length !== 2) return null;
  const tx = Number(parts[0]);
  const ty = Number(parts[1]);
  if (!Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isInteger(tx) || !Number.isInteger(ty)) {
    return null;
  }
  return { tx, ty, key: `${tx},${ty}` };
}

function _settleDroneCargoOnce(game, carryItem, carryCount, deliveryId, isIndustrial, source, alreadyCredited = false) {
  if (!game || typeof carryItem !== 'string' || !carryItem) return false;
  const qty = Math.max(0, Math.floor(Number(carryCount) || 0));
  if (!Number.isFinite(qty) || qty <= 0) return false;
  const settled = _ensureSettledDroneSet(game);
  if (deliveryId && settled.has(deliveryId)) return false;
  if (deliveryId) _markDroneDeliverySettled(game, deliveryId);
  if (!alreadyCredited) {
    _grantItem(game, carryItem, qty);
  }
  recordDelivered(game, qty, carryItem, { industrial: !!isIndustrial, source });
  return true;
}

/**
 * 统一清洗在途物流无人机列表（供 game.js 存档导入/校验 与 factory.js 存读档 100% 同源复用）：
 * - 容量上限至少 Math.max(256, hubCount * 4)（支持 33+ 枢纽 66+ 架满载无人机零截断！）；
 * - 完整保留 carryIndustrial 工业溯源字段；
 * - 剔除非法物品/非正数数量/重复或已结算 deliveryId。
 */
export function sanitizeLogisticsDrones(list, opts = null) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const world = opts?.world || opts?.game?.worlds?.surface || null;
  const worldHubCount = _countActiveDroneHubs(world);
  const uniqueListHubs = new Set();
  for (let i = 0; i < list.length; i++) {
    const raw = list[i];
    if (raw && typeof raw === 'object' && typeof raw.hubKey === 'string' && raw.hubKey.trim()) {
      uniqueListHubs.add(raw.hubKey.trim());
    }
  }
  const effectiveHubCount = Math.max(worldHubCount, uniqueListHubs.size, Number(opts?.hubCount) || 0);
  const cap = Math.max(MIN_DRONE_SERIALIZE_CAP, effectiveHubCount * 4, Number(opts?.maxEntries) || 0);
  const settledSet = opts?.settledSet instanceof Set
    ? opts.settledSet
    : (opts?.game ? _ensureSettledDroneSet(opts.game) : null);

  const out = [];
  const seenIds = new Set();
  for (let i = 0; i < list.length && out.length < cap; i++) {
    const raw = list[i];
    if (!raw || typeof raw !== 'object') continue;
    if (typeof raw.carryItem !== 'string' || !raw.carryItem || !Object.hasOwn(ITEMS, raw.carryItem)) continue;

    const carryCount = Math.floor(Number(raw.carryCount) || 0);
    if (!Number.isFinite(carryCount) || carryCount <= 0) continue;
    const safeCount = Math.min(9999, carryCount);

    const parsedHub = _parseHubKey(raw.hubKey)
      || (Number.isInteger(raw.hubTx) && Number.isInteger(raw.hubTy)
        ? { tx: raw.hubTx, ty: raw.hubTy, key: `${raw.hubTx},${raw.hubTy}` }
        : null);
    const hubKey = parsedHub
      ? parsedHub.key
      : String(raw.hubKey || '0,0').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 32) || '0,0';

    const deliveryId = (typeof raw.deliveryId === 'string' && raw.deliveryId.trim())
      ? raw.deliveryId.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 64)
      : `dlv_${hubKey}_${raw.carryItem}_${i}`;

    if (seenIds.has(deliveryId)) continue;
    if (settledSet && settledSet.has(deliveryId)) continue;
    seenIds.add(deliveryId);

    const rawX = Number(raw.x);
    const rawY = Number(raw.y);
    const fallbackX = parsedHub ? parsedHub.tx * TILE_SIZE + 16 : 0;
    const fallbackY = parsedHub ? parsedHub.ty * TILE_SIZE + 16 : 0;
    const x = Number.isFinite(rawX) ? Math.max(-1e7, Math.min(1e7, Math.round(rawX))) : fallbackX;
    const y = Number.isFinite(rawY) ? Math.max(-1e7, Math.min(1e7, Math.round(rawY))) : fallbackY;
    const carryIndustrial = typeof raw.carryIndustrial === 'boolean'
      ? raw.carryIndustrial
      : !CROP_YIELD_SET.has(raw.carryItem);

    out.push({
      hubKey,
      carryItem: raw.carryItem,
      carryCount: safeCount,
      carryIndustrial,
      deliveryId,
      x,
      y,
    });
  }
  return out;
}

/**
 * 序列化所有携带在途货物的物流无人机，供存档保存：
 * - 容量对齐 Math.max(256, hubCount * 4)，33+ 枢纽 66+ 架满载无人机 100% 零截断；
 * - 已结算的 deliveryId 严禁再次写入存档。
 */
export function serializeLogisticsDrones(game) {
  if (!game || !Array.isArray(game.logisticsDrones)) return [];
  const settled = _ensureSettledDroneSet(game);
  const candidates = [];
  for (let i = 0; i < game.logisticsDrones.length; i++) {
    const d = game.logisticsDrones[i];
    if (!d || typeof d !== 'object') continue;
    if (d.carryAlreadyCredited) continue;
    if (typeof d.carryItem !== 'string' || !d.carryItem || !Object.hasOwn(ITEMS, d.carryItem)) continue;
    const carryCount = Math.floor(Number(d.carryCount) || 0);
    if (!Number.isFinite(carryCount) || carryCount <= 0) continue;

    const parsedHub = _parseHubKey(d.hubKey)
      || (Number.isInteger(d.hubTx) && Number.isInteger(d.hubTy)
        ? { tx: d.hubTx, ty: d.hubTy, key: `${d.hubTx},${d.hubTy}` }
        : null);
    const hubKey = parsedHub ? parsedHub.key : String(d.hubKey || '0,0');
    if (!d.deliveryId || typeof d.deliveryId !== 'string') {
      d.deliveryId = _nextDeliveryId(hubKey);
    }
    if (settled.has(d.deliveryId)) continue;
    candidates.push(d);
  }
  return sanitizeLogisticsDrones(candidates, { game, settledSet: settled });
}

/**
 * 读档恢复物流无人机在途货运：
 * - 容量与 serializeLogisticsDrones 严格对齐（>= Math.max(256, hubCount * 4)），零截断；
 * - 若对应 drone_hub 仍竣工存在，则将无人机直接恢复为返航态 ('to_hub') 并完整保留 carryIndustrial；
 * - 若对应枢纽已被拆除或同港超出 2 架上限，则一次性安全结算入库并持久化记录 deliveryId 于
 *   _settledDroneDeliveries，彻底移出在途列表，严禁二次读档重复发货！
 */
export function hydrateLogisticsDrones(game, list) {
  if (!game || typeof game !== 'object') return { restored: 0, salvaged: 0 };
  game.logisticsDrones = [];
  if (!Array.isArray(list) || list.length === 0) return { restored: 0, salvaged: 0 };

  const world = game.worlds?.surface || null;
  const settled = _ensureSettledDroneSet(game);
  const cleanList = sanitizeLogisticsDrones(list, { game, settledSet: settled });
  const perHubCount = Object.create(null);
  let restored = 0;
  let salvaged = 0;

  for (let i = 0; i < cleanList.length; i++) {
    const entry = cleanList[i];
    const parsedHub = _parseHubKey(entry.hubKey);
    const hubKey = parsedHub ? parsedHub.key : entry.hubKey;
    const hubTile = (world && parsedHub) ? getWorldTile(world, parsedHub.tx, parsedHub.ty, false) : null;
    const hubAlive = !!(hubTile && isCompletedFriendlyBuilding(hubTile.building, 'drone_hub'));
    const hubSlotIdx = perHubCount[hubKey] || 0;

    if (hubAlive && hubSlotIdx < 2) {
      const hubX = parsedHub.tx * TILE_SIZE + 16;
      const hubY = parsedHub.ty * TILE_SIZE + 16;
      perHubCount[hubKey] = hubSlotIdx + 1;

      game.logisticsDrones.push({
        id: `drone_${hubKey}_${hubSlotIdx}`,
        hubKey,
        hubTx: parsedHub.tx,
        hubTy: parsedHub.ty,
        hubX,
        hubY,
        x: entry.x,
        y: entry.y,
        vx: 0,
        vy: 0,
        state: 'to_hub',
        targetX: hubX,
        targetY: hubY,
        targetTile: null,
        carryItem: entry.carryItem,
        carryCount: entry.carryCount,
        carryIndustrial: entry.carryIndustrial,
        deliveryId: entry.deliveryId,
        waitTimer: 0,
        speed: 165,
      });
      restored += 1;
    } else {
      // 枢纽已拆除或超编：一次性安全结算入库并持久化 deliveryId，彻底清除出在途列表绝不二次发货！
      if (_settleDroneCargoOnce(game, entry.carryItem, entry.carryCount, entry.deliveryId, entry.carryIndustrial, 'drone_salvage')) {
        salvaged += entry.carryCount;
      }
    }
  }

  return { restored, salvaged };
}

function updateLogisticsDrones(game, world, droneHubs, powerRatio, dt) {
  if (!Array.isArray(game.logisticsDrones)) game.logisticsDrones = [];
  const activeKeys = new Set();

  // 确保每座已竣工的 drone_hub 维护 2 架自主物流无人机
  for (const hub of droneHubs) {
    const key = `${hub.x},${hub.y}`;
    activeKeys.add(key);
    const hubX = hub.x * TILE_SIZE + 16;
    const hubY = hub.y * TILE_SIZE + 16;
    const existing = game.logisticsDrones.filter((d) => d && d.hubKey === key);
    for (let k = existing.length; k < 2; k++) {
      const usedSlot0 = existing.some((d) => d.id === `drone_${key}_0`);
      const slot = (!usedSlot0 && k === 0) ? 0 : (usedSlot0 ? 1 : k);
      game.logisticsDrones.push({
        id: `drone_${key}_${slot}`,
        hubKey: key,
        hubTx: hub.x,
        hubTy: hub.y,
        hubX,
        hubY,
        x: hubX + (slot === 0 ? -10 : 10),
        y: hubY - 8,
        vx: 0,
        vy: 0,
        state: 'idle',
        targetX: hubX,
        targetY: hubY,
        targetTile: null,
        carryItem: null,
        carryCount: 0,
        carryIndustrial: false,
        deliveryId: null,
        waitTimer: 0.4 + k * 0.6,
        speed: 165,
      });
    }
  }

  // 清理已被拆除港口的无人机：先将携带的在途货物一次性安全入库，绝不吞货！
  const keptDrones = [];
  for (const d of game.logisticsDrones) {
    if (!d) continue;
    if (activeKeys.has(d.hubKey)) {
      keptDrones.push(d);
    } else if (d.carryItem && d.carryCount > 0) {
      const dlvId = d.deliveryId || _nextDeliveryId(d.hubKey);
      _settleDroneCargoOnce(game, d.carryItem, d.carryCount, dlvId, !!d.carryIndustrial, 'drone_salvage');
      d.carryItem = null;
      d.carryCount = 0;
      d.deliveryId = null;
    }
  }
  game.logisticsDrones = keptDrones;
  if (game.logisticsDrones.length === 0) return;

  const powered = powerRatio >= 0.25;
  const flySpeed = powered ? (165 * (0.55 + 0.45 * powerRatio)) : 0;

  const reservedPickupKeys = new Set();
  for (const d of game.logisticsDrones) {
    if (d.state === 'to_pickup' && d.targetTile) {
      reservedPickupKeys.add(`${d.targetTile.tx},${d.targetTile.ty}`);
    }
  }

  const findDroneJob = (drone) => {
    const radius = 22;
    let bestCrop = null, bestCropD = Infinity;
    let bestBelt = null, bestBeltD = Infinity, bestBeltItem = null;
    let bestMachine = null, bestMachD = Infinity;

    forEachCropTile(world, (t) => {
      if (reservedPickupKeys.has(`${t.x},${t.y}`)) return;
      const dx = t.x - drone.hubTx, dy = t.y - drone.hubTy;
      if (Math.abs(dx) > radius || Math.abs(dy) > radius) return;
      const d2 = dx * dx + dy * dy;
      if (t.crop && t.crop.growth >= t.crop.maxGrowth && d2 < bestCropD) {
        bestCropD = d2; bestCrop = t;
      }
    });
    if (bestCrop) return { tile: bestCrop, kind: 'crop', expectedItem: null };

    forEachBuildingTile(world, (t) => {
      if (reservedPickupKeys.has(`${t.x},${t.y}`)) return;
      const dx = t.x - drone.hubTx, dy = t.y - drone.hubTy;
      if (Math.abs(dx) > radius || Math.abs(dy) > radius) return;
      const d2 = dx * dx + dy * dy;
      if (
        isCompletedFriendlyBuilding(t.building, 'belt') &&
        t.beltItem &&
        typeof t.beltItem.item === 'string' &&
        t.beltItem.progress >= 0.92 &&
        d2 < bestBeltD
      ) {
        bestBeltD = d2;
        bestBelt = t;
        bestBeltItem = t.beltItem.item;
      } else if (
        isCompletedFriendlyBuilding(t.building) &&
        (t.building.id === 'drill' || t.building.id === 'furnace' || t.building.id === 'resonance_furnace' || t.building.id === 'assembler') &&
        t.building.readyOutput && t.building.readyOutput.item && (t.building.readyOutput.count || 0) > 0 &&
        d2 < bestMachD
      ) {
        // 严禁无人机提前偷取未完成产物：仅当机器 100% 完工并暂存于 readyOutput 时才派机取走！
        bestMachD = d2; bestMachine = t;
      }
    });
    if (bestBelt) return { tile: bestBelt, kind: 'belt', expectedItem: bestBeltItem };
    if (bestMachine) return { tile: bestMachine, kind: 'machine', expectedItem: bestMachine.building.readyOutput.item };
    return null;
  };

  for (const drone of game.logisticsDrones) {
    if (!powered) {
      // 电力不足时悬停原地待机（严禁在 0W 断电态完成投递或拾取！）
      drone.vx = 0;
      drone.vy = 0;
      continue;
    }

    if (drone.state === 'idle') {
      drone.waitTimer -= dt;
      // 港口上方轻盈盘旋
      const ang = (game.elapsed || 0) * 2.2 + (drone.id.endsWith('_0') ? 0 : Math.PI);
      const hoverX = drone.hubX + Math.cos(ang) * 14;
      const hoverY = drone.hubY - 10 + Math.sin(ang) * 6;
      drone.x += (hoverX - drone.x) * Math.min(1, dt * 4);
      drone.y += (hoverY - drone.y) * Math.min(1, dt * 4);
      if (drone.waitTimer <= 0) {
        const job = findDroneJob(drone);
        if (job) {
          drone.targetTile = {
            tx: job.tile.x,
            ty: job.tile.y,
            kind: job.kind,
            expectedItem: job.expectedItem || null,
          };
          reservedPickupKeys.add(`${job.tile.x},${job.tile.y}`);
          drone.targetX = job.tile.x * TILE_SIZE + 16;
          drone.targetY = job.tile.y * TILE_SIZE + 16;
          drone.state = 'to_pickup';
        } else {
          drone.waitTimer = 1.0;
        }
      }
    } else if (drone.state === 'to_pickup') {
      const dx = drone.targetX - drone.x, dy = drone.targetY - drone.y;
      const dist = Math.hypot(dx, dy);
      const step = flySpeed * dt;
      if (dist > Math.max(12, step)) {
        drone.vx = (dx / dist) * flySpeed;
        drone.vy = (dy / dist) * flySpeed;
        drone.x += (dx / dist) * step;
        drone.y += (dy / dist) * step;
      } else {
        drone.x = drone.targetX;
        drone.y = drone.targetY;
        const t = getTile(world, drone.targetTile?.tx, drone.targetTile?.ty);
        let picked = null, qty = 1, isIndustrialPickup = false, alreadyCredited = false;
        if (t && drone.targetTile?.kind === 'crop' && t.crop && t.crop.growth >= t.crop.maxGrowth) {
          // v3.4.0 严格经 Farming.harvestOnce 原子单次收割（彻底杜绝无人机与主角/门人重复收割同一块熟地！）
          const cycleId = (Number.isSafeInteger(t.cycleId) && t.cycleId > 0) ? t.cycleId : 1;
          const hRes = Farming.harvestOnce(game, `${t.x},${t.y}`, cycleId, `drone:${drone.id}`);
          if (hRes?.ok) {
            picked = hRes.itemId;
            qty = hRes.quantity;
            alreadyCredited = true; // harvestOnce 已原子写入 game.inv 与 farmEconomy 账本，回港不重复入库！
            syncCropIndexForTile(world, t);
            recordItemFlow(game, picked, qty, 'prod');
            isIndustrialPickup = false; // 农田无人机收获绝不计入 stats.industrialDelivered！
          }
        } else if (
          t &&
          drone.targetTile?.kind === 'belt' &&
          isCompletedFriendlyBuilding(t.building, 'belt') &&
          t.beltItem &&
          typeof t.beltItem.item === 'string' &&
          t.beltItem.progress >= 0.92 &&
          (!drone.targetTile.expectedItem || t.beltItem.item === drone.targetTile.expectedItem)
        ) {
          // 抵达时二次校验 itemId 与 >=0.92 滞留进度，杜绝错抓途中移动中的异种物料！
          picked = t.beltItem.item;
          qty = 1;
          isIndustrialPickup = true;
          t.beltItem = null;
        } else if (t && isCompletedFriendlyBuilding(t.building) && drone.targetTile?.kind === 'machine') {
          const mb = t.building;
          // 仅拾取 100% 已完工的 readyOutput（杜绝无矿脉取石与提前偷走未完工产物）
          if (mb.readyOutput && mb.readyOutput.item && (mb.readyOutput.count || 0) > 0) {
            picked = mb.readyOutput.item;
            qty = mb.readyOutput.count || 1;
            isIndustrialPickup = true;
            mb.readyOutput = null;
            mb.timer = 0;
            mb.workProgress = 0;
          }
        }
        if (picked) {
          drone.carryItem = picked;
          drone.carryCount = qty;
          drone.carryIndustrial = isIndustrialPickup;
          drone.carryAlreadyCredited = alreadyCredited;
          drone.deliveryId = _nextDeliveryId(drone.hubKey);
          drone.state = 'to_hub';
        } else {
          drone.targetTile = null;
          drone.state = 'idle';
          drone.waitTimer = 0.6;
        }
      }
    } else if (drone.state === 'to_hub') {
      const dx = drone.hubX - drone.x, dy = drone.hubY - drone.y;
      const dist = Math.hypot(dx, dy);
      const step = flySpeed * dt;
      if (dist > Math.max(12, step)) {
        drone.vx = (dx / dist) * flySpeed;
        drone.vy = (dy / dist) * flySpeed;
        drone.x += (dx / dist) * step;
        drone.y += (dy / dist) * step;
      } else {
        drone.x = drone.hubX;
        drone.y = drone.hubY;
        if (drone.carryItem && drone.carryCount > 0) {
          const cQty = drone.carryCount || 1;
          const dlvId = drone.deliveryId || _nextDeliveryId(drone.hubKey);
          const source = drone.carryIndustrial ? 'drone_industry' : 'drone_crop';
          if (_settleDroneCargoOnce(game, drone.carryItem, cQty, dlvId, !!drone.carryIndustrial, source, !!drone.carryAlreadyCredited)) {
            if (game.activeLayer === 'surface') {
              game.spawnFloat?.(drone.hubX, drone.hubY - 12, `灵机入库 +${cQty}`, '#38f9d7');
            }
          }
        }
        drone.carryItem = null;
        drone.carryCount = 0;
        drone.carryIndustrial = false;
        drone.carryAlreadyCredited = false;
        drone.deliveryId = null;
        drone.targetTile = null;
        drone.state = 'idle';
        drone.waitTimer = 0.35;
      }
    }
  }
}

// =========================================================================
// 工厂一键产线蓝图模组 (FACTORY_STAMPS & placeFactoryStamp)
// 5 秒一键铺设预连工业流水线（统筹规划模式自动铺蓝图交由门人施工，RPG模式材料充足直接落地！）
// =========================================================================
function buildStampCost(items) {
  const total = {};
  for (const it of items) {
    const cost = BUILDINGS[it.id]?.cost;
    if (!cost) continue;
    for (const [k, v] of Object.entries(cost)) {
      total[k] = (total[k] || 0) + v;
    }
  }
  return total;
}

const RAW_FACTORY_STAMPS = [
  {
    id: 'stamp_iron_line',
    name: '精铁自动冶炼线',
    icon: '⚙️',
    desc: '风雷电桩 + 钻机 + 2段传送带 + 符篆熔炉 + 传送带 + 储物枢纽（对准矿脉一键成线！）',
    reqTech: 'steam_runes',
    width: 6,
    height: 2,
    items: [
      { dx: 0, dy: -1, id: 'wind_gen',  dir: 1 },
      { dx: 0, dy: 0,  id: 'drill',     dir: 1 },
      { dx: 1, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 2, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 3, dy: 0,  id: 'furnace',   dir: 1 },
      { dx: 4, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 5, dy: 0,  id: 'collector', dir: 1 },
    ],
  },
  {
    id: 'stamp_ammo_line',
    name: '灵能军备产线',
    icon: '🔫',
    desc: '风雷电桩 + 熔炉 + 传送带 + 灵能弹药/军备装配机 + 传送带 + 储物枢纽',
    reqTech: 'electric_qi',
    width: 5,
    height: 2,
    items: [
      { dx: 1, dy: -1, id: 'wind_gen',  dir: 1 },
      { dx: 0, dy: 0,  id: 'furnace',   dir: 1 },
      { dx: 1, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 2, dy: 0,  id: 'assembler', dir: 1, recipeIdx: 0 },
      { dx: 3, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 4, dy: 0,  id: 'collector', dir: 1 },
    ],
  },
  {
    id: 'stamp_battery_line',
    name: '芯片电池高压产线',
    icon: '🔋',
    desc: '光伏八卦灵阵 + 熔炉 + 传送带 + 聚灵电池装配机 + 传送带 + 储物枢纽',
    reqTech: 'electric_qi',
    width: 5,
    height: 2,
    items: [
      { dx: 1, dy: -1, id: 'solar_bagua', dir: 1 },
      { dx: 0, dy: 0,  id: 'furnace',     dir: 1 },
      { dx: 1, dy: 0,  id: 'belt',        dir: 1 },
      { dx: 2, dy: 0,  id: 'assembler',   dir: 1, recipeIdx: 2 },
      { dx: 3, dy: 0,  id: 'belt',        dir: 1 },
      { dx: 4, dy: 0,  id: 'collector',   dir: 1 },
    ],
  },
];

export const FACTORY_STAMPS = Object.fromEntries(
  RAW_FACTORY_STAMPS.map((st) => [st.id, { ...st, totalCost: buildStampCost(st.items) }])
);

export function placeFactoryStamp(game, stampId, tx, ty) {
  const stamp = (typeof stampId === 'string' && Object.hasOwn(FACTORY_STAMPS, stampId))
    ? FACTORY_STAMPS[stampId]
    : null;
  if (!game || !stamp) return { ok: false, reason: '未知的产线蓝图模组！' };
  if (game.activeLayer !== 'surface') {
    game.toast?.('工业产线仅可在表世界宗门领地架设！', 'warn');
    return { ok: false, reason: '工业产线仅可在表世界宗门领地架设' };
  }
  const world = game.worlds?.surface;
  if (!world) return { ok: false, reason: '当前世界未就绪' };

  const ptx = game.player ? Math.floor(game.player.x / TILE_SIZE) : null;
  const pty = game.player ? Math.floor(game.player.y / TILE_SIZE) : null;

  // Pass 0: 前置解锁与科技门禁（必须在地形检查前拦截，严禁绕过解锁或科技铺设产线模组！）
  const devBypass = !!(game._devGodMode || game._devUnlocked);
  if (!devBypass) {
    if (typeof game.isUnlocked === 'function' && !game.isUnlocked('factory')) {
      game.toast?.(`🔒 尚未解锁天工产线权限，暂不可铺设【${stamp.name}】！`, 'warn');
      return { ok: false, reason: '尚未解锁工业产线权限' };
    }
    if (stamp.reqTech && typeof game.hasTech === 'function' && !game.hasTech(stamp.reqTech)) {
      game.toast?.(`🔒 【${stamp.name}】需先研究前置科技！`, 'warn');
      return { ok: false, reason: `尚未研究前置科技（${stamp.name}）` };
    }
    for (const it of stamp.items) {
      const bDef = BUILDINGS[it.id];
      if (!bDef) continue;
      if (bDef.minUnlock && typeof game.isUnlocked === 'function' && !game.isUnlocked(bDef.minUnlock)) {
        game.toast?.(`🔒 【${stamp.name}】含尚未解锁建筑（${bDef.name}），请先推进宗门历程！`, 'warn');
        return { ok: false, reason: `尚未解锁建筑权限（${bDef.name}）` };
      }
      if (bDef.reqTech && typeof game.hasTech === 'function' && !game.hasTech(bDef.reqTech)) {
        game.toast?.(`🔒 【${stamp.name}】需先研究前置科技（${bDef.name}）！`, 'warn');
        return { ok: false, reason: `尚未研究前置科技（${bDef.name}）` };
      }
    }
  }

  // Pass 1: 实体化所有目标格并完整校验（严禁压覆水域/岩浆/已有建筑/作物/树木，钻机仅可覆真实矿脉）
  const resolvedTiles = [];
  for (const it of stamp.items) {
    const gx = Math.floor(tx) + it.dx;
    const gy = Math.floor(ty) + it.dy;
    if (!world.isInfinite && (gx < 0 || gy < 0 || gx >= world.width || gy >= world.height)) {
      game.toast?.('产线模组超出地图边界，请换一处空地铺设！', 'warn');
      return { ok: false, reason: '超出边界' };
    }
    if (BUILDINGS[it.id]?.solid && ptx !== null && gx === ptx && gy === pty) {
      game.toast?.('产线实体机器不可直接盖在掌门脚下，请稍移脚步再铺设！', 'warn');
      return { ok: false, reason: '掌门位于实体机器占地内' };
    }
    const tile = getWorldTile(world, gx, gy, true);
    if (!tile) return { ok: false, reason: '地块无效' };
    if (_hasMountainRock(tile)) {
      game.toast?.(`【${stamp.name}】路径存在未挖穿的实体山岩，请先采掘开辟洞厅！`, 'warn');
      return { ok: false, reason: '存在实体山岩阻挡' };
    }
    if (BLOCKED_GROUNDS.has(tile.ground) || tile.ruin || tile.building || tile.crop || !_canPlaceStructureOnTile(tile, it.id, world)) {
      game.toast?.(`【${stamp.name}】占地受阻（遇到水域、山岩、墙体、作物或已有建筑），请寻空旷平地！`, 'warn');
      return { ok: false, reason: '地块被占用' };
    }
    if (it.id === 'drill') {
      if (!isValidDrillVein(tile, world)) {
        game.toast?.(`【${stamp.name}】钻机位必须紧贴山体矿脉、位于已凿山腹岩地或真实矿脉上，严禁空草地或压覆树木建造！`, 'warn');
        return { ok: false, reason: '钻机位缺少真实矿脉' };
      }
    } else if (tile.resource) {
      game.toast?.(`【${stamp.name}】路径上有树木或石块阻挡，请先清理空地！`, 'warn');
      return { ok: false, reason: '存在资源障碍' };
    }
    resolvedTiles.push({ it, tile, gx, gy });
  }

  // Pass 2: 校验与原子扣除总建材，支持异常回滚
  const missing = [];
  const savedInv = {};
  if (!game._devGodMode) {
    for (const [resId, req] of Object.entries(stamp.totalCost)) {
      const have = Number(game.inv?.[resId] || 0);
      if (!Number.isFinite(have) || have < req) {
        missing.push(`${ITEMS[resId]?.name || resId}×${req - Math.max(0, have)}`);
      }
    }
    if (missing.length > 0) {
      const msg = `铺设【${stamp.name}】材料不足，还差：${missing.slice(0, 4).join('、')}`;
      game.toast?.(msg, 'warn');
      return { ok: false, reason: msg, missing };
    }
    for (const [resId, req] of Object.entries(stamp.totalCost)) {
      savedInv[resId] = game.inv[resId];
      game.inv[resId] = Math.max(0, (Number(game.inv[resId]) || 0) - req);
    }
  }

  const hasWorkers = Array.isArray(game.disciples) && game.disciples.some((d) => d && d.hp > 0 && d.role === 'worker');
  const isColonyPlan = game.controlMode === 'colony' && hasWorkers;
  const committed = [];
  let placed = 0;
  let blueprints = 0;

  try {
    for (const { it, tile, gx, gy } of resolvedTiles) {
      const def = BUILDINGS[it.id];
      if (!def) throw new Error(`未知设施 ${it.id}`);
      if (_hasMountainRock(tile) || !_canPlaceStructureOnTile(tile, it.id, world)) {
        throw new Error(`地块(${gx},${gy})存在实体山岩或不可建造`);
      }
      if (it.id === 'drill' && !isValidDrillVein(tile, world)) {
        throw new Error(`地块(${gx},${gy})缺少真实未枯竭矿脉`);
      }
      if (it.id !== 'drill' && tile.resource) {
        throw new Error(`地块(${gx},${gy})存在资源障碍`);
      }
      committed.push({ tile, prevBuilding: tile.building, prevBeltItem: tile.beltItem });
      const asBlueprint = isColonyPlan && it.id !== 'belt';
      tile.building = {
        id: it.id,
        dir: it.dir ?? 1,
        hp: def.hp || 160,
        maxHp: def.hp || 160,
        recipeIdx: it.recipeIdx ?? 0,
        ...(asBlueprint ? { blueprint: true, buildProgress: 0 } : {}),
      };
      markTileDirty(world, tile);
      syncBuildingIndexForTile(world, tile);
      placed += 1;
      if (asBlueprint) blueprints += 1;
    }
  } catch (err) {
    for (let i = committed.length - 1; i >= 0; i--) {
      const rec = committed[i];
      rec.tile.building = rec.prevBuilding;
      rec.tile.beltItem = rec.prevBeltItem;
      try { markTileDirty(world, rec.tile); } catch (_) {}
      try { syncBuildingIndexForTile(world, rec.tile); } catch (_) {}
    }
    if (!game._devGodMode && game.inv) {
      for (const [resId, orig] of Object.entries(savedInv)) {
        if (orig === undefined) delete game.inv[resId];
        else game.inv[resId] = orig;
      }
    }
    world._powerGridDirty = true;
    return { ok: false, reason: err?.message || '铺设产线模组失败已回滚', rolledBack: true };
  }

  for (const { gx, gy, tile } of resolvedTiles) {
    const asBlueprint = !!tile.building?.blueprint;
    game.spawnParticles?.(gx * TILE_SIZE + 16, gy * TILE_SIZE + 16, asBlueprint ? '#e6bc66' : '#38f9d7', 6);
  }
  world._powerGridDirty = true;

  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.buildingsPlaced = (game.stats.buildingsPlaced || 0) + placed;
  game.audio?.play?.('build');
  const modeHint = blueprints > 0 ? `（含 ${blueprints} 座施工蓝图，门人正赶来营造！）` : '（已全线通电待产！）';
  game.spawnFloat?.(tx * TILE_SIZE + 16, ty * TILE_SIZE - 12, `落图 · ${stamp.name}`, '#38f9d7');
  game.toast?.(`📐 一键铺设【${stamp.name}】成功！${modeHint}`, 'good');
  game.addLog?.(`天工速建：一键铺设【${stamp.name}】(${placed} 座设施)${modeHint}`, 'good');
  return { ok: true, placed, blueprints, stamp };
}
