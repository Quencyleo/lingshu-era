import { boltCount, canFeedRack, setBolts } from './sentries.js';
import { RECOVERY_TILES, recoveryGroundJobs, liftGroundGoods } from './stockyard.js';
// 天工灵枢自动化产线引擎 (无限世界流式区块支持 + 传送带 + 双向分流器 + 飞空物流无人机 + 钻机 + 熔炉 + 装配机 + 储物枢纽 + 灵能电网 + 戴森环共鸣)
import { getWorkBillStatus } from './sandboxFusion.js';
import { BUILDINGS, CROPS, ITEMS, RECIPES, SEASONS, ERAS, TILE_SIZE, resolveMineableVeinOutput, getMineableVeinReserves, resolveMountainRockOutput } from './config.js';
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
import { linkFields } from './shieldGrid.js';
import { fly as flyWorkshopTrip } from './workshopFreight.js';
import * as FarmEconomy from './farmEconomy.js';
import { getDiscipleInspirationModifiers } from './colonyZones.js';
import { shaftPower, stepTram } from './mineTram.js';
import { STOCK_REACH, getFactoryLubricantMultiplier, storageRoom, storedUnits } from './coreOverhaul.js';
import * as CoreRegistry from './coreRegistry.js';
import { getWonderPassiveModifiers } from './worldDepthAndAi.js';

export const DIR_DX = [0, 1, 0, -1]; // 0:N 1:E 2:S 3:W
export const DIR_DY = [-1, 0, 1, 0];

const ANALYTICS_WINDOW_SEC = 60;
const DEFENSE_POWER_IDS = new Set(['tesla_turret', 'planetary_dome', 'orbital_railcannon']);
const FORMATION_POWER_IDS = new Set(['spirit_pillar', 'pass_gatehouse']);
const STORAGE_IDS = new Set(['collector', 'grand_warehouse', 'warehouse_grand', 'armory', 'storage_chest']);
const PROCESSORS = new Set(['drill', 'furnace', 'resonance_furnace', 'assembler']);
const PILL_RECIPES = new Set(RECIPES.filter(r => r.cat === 'pill').map(r => r.id));
const ARMORY_ITEMS = new Set(['war_gear', 'siege_kit', 'ammo', 'army_armor', 'army_rifle', 'siege_ram_crate', 'siege_cannon_crate']);
const isCargo = id => typeof id === 'string' && (Object.hasOwn(ITEMS, id) || ARMORY_ITEMS.has(id));
const isBelt = b => b?.id === 'belt' || b?.id === 'splitter';
const direction = b => Number.isFinite(Number(b?.dir)) ? (Math.trunc(Number(b.dir)) % 4 + 4) % 4 : 1;
const isIndustry = id => BUILDINGS[id]?.cat === 'factory' || STORAGE_IDS.has(id) || PROCESSORS.has(id) || id === 'drone_hub';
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

const BELT_AGRI_FUSION = { cyberwheat: 'wheat_battery', lingzhi: 'lingzhi_pill' };

export const ASSEMBLER_RECIPES = [
  { id: 'ammo',          inItem: 'iron',         inLabel: '精铁',   outItem: 'ammo',        outCount: 4, label: '灵能弹药' },
  { id: 'chip',          inItem: 'copper',       inLabel: '赤铜',   outItem: 'chip',        outCount: 1, label: '符篆芯片' },
  { id: 'battery',       inItem: 'spirit_stone', inLabel: '纯灵石', outItem: 'battery',     outCount: 1, label: '聚灵电池' },
  { id: 'war_gear',      inItem: 'iron',         inLabel: '精铁',   outItem: 'war_gear',    outCount: 1, label: '制式玄铁军备' },
  { id: 'siege_kit',     inItem: 'copper',       inLabel: '赤铜',   outItem: 'siege_kit',   outCount: 1, label: '破城火炮套件' },
  { id: 'wheat_battery', inItem: 'cyberwheat',   inLabel: '光伏麦', outItem: 'battery',     outCount: 1, label: '灵麦聚能电池' },
  { id: 'lingzhi_pill',  inItem: 'lingzhi',      inLabel: '九叶芝', outItem: 'pill_qi',     outCount: 1, label: '灵芝聚气丹' },
  { id: 'lotus_tea',     inItem: 'icelotus',     inLabel: '寒冰莲', outItem: 'pill_sanity', outCount: 2, label: '寒莲清心茶' },
  { id: 'army_armor', inItem: 'war_gear', inLabel: '军备', inputs: { war_gear: 1 }, outItem: 'army_armor', outCount: 1, label: '制式玄铁甲' },
  { id: 'army_rifle', inItem: 'war_gear', inLabel: '军备、芯片', inputs: { war_gear: 1, chip: 1 }, outItem: 'army_rifle', outCount: 1, label: '灵能步枪' },
  { id: 'siege_ram_crate', inItem: 'siege_kit', inLabel: '破城套件、精铁×6', inputs: { siege_kit: 1, iron: 6 }, outItem: 'siege_ram_crate', outCount: 1, label: '破城冲车箱' },
  { id: 'siege_cannon_crate', inItem: 'siege_kit', inLabel: '破城套件、精铁×14、赤铜×8', inputs: { siege_kit: 1, iron: 14, copper: 8 }, outItem: 'siege_cannon_crate', outCount: 1, label: '破城火炮箱' },
];
const recipesById = new Map();
for (const rec of ASSEMBLER_RECIPES) {
  rec.inputs ??= { [rec.inItem]: 1 };
  recipesById.set(rec.id, rec);
}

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
  if (b.blueprint || b.isBlueprint || b.hostile || b.dormant || b.townOwned) return false;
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
  // The exact tile index includes concave room cut-outs. Do not grant a
  // bonus just because the tile lies in the room's bounding rectangle.
  if (world._multiBlockDirty && world._buildingCoords instanceof Set) {
    World.getRoomAtTile(world, tx, ty);
  }
  const index = world._roomByTile;
  if (index) {
    const hit = typeof index.get === 'function' ? index.get(key) : index[key];
    if (hit && typeof hit === 'object') return hit;
    if (index instanceof Map && hit == null) return null;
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
  if (rType !== 'workshop' || room.specialty === 'cellar' || room.specialty === 'alchemy') return 1;
  return 1 + (room.prodBonus ?? 0.30);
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

// Existing installations stay accessible in pre-unlock saves. Construction
// still validates the specific tech, unlock and layer before placement.
export function canUseFactory(game) {
  if (!game) return false;
  if (game._devGodMode || game._devUnlocked || game.devMode === true || game.tutorialDone || game.sandbox === true || game.isSandbox === true ||
      game.gameMode === 'sandbox' || (game.isUnlocked?.('build') && game.isUnlocked?.('tool_belt'))) return true;
  const world = game.worlds?.surface;
  if (!world || (!world.tiles && !world.chunks)) return false;
  if (!(world._buildingCoords instanceof Set)) {
    // Visibility queries must not install an empty index while loading a world.
    const placed = t => isCompletedFriendlyBuilding(t?.building) && isIndustry(t.building.id);
    if (!world.isInfinite) return world.tiles?.some(row => row?.some(placed)) || false;
    for (const chunk of world.chunks.values()) if (chunk.tiles.some(placed)) return true;
    return false;
  }
  for (const key of world._buildingCoords) {
    const id = world._buildingIdByCoord?.get(key);
    if (id && !isIndustry(id)) continue;
    const [x, y] = key.split(',').map(Number);
    const b = getTile(world, x, y)?.building;
    if (isCompletedFriendlyBuilding(b) && isIndustry(b.id)) return true;
  }
  return false;
}

function anchorAt(world, tile) {
  if (!tile) return null;
  const part = tile.buildingPartOf;
  if (part) {
    const anchor = getTile(world, part.ox, part.oy);
    return anchor?.building && (!part.id || part.id === anchor.building.id) ? anchor : null;
  }
  const b = tile.building;
  if (!b) {
    // Some old layouts persisted the anchor dimensions without proxies.
    // Search only the five possible preceding cells of a 3x2 footprint.
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 3; dx++) {
      if (!dx && !dy) continue;
      const anchor = getTile(world, tile.x - dx, tile.y - dy);
      const other = anchor?.building;
      if (!other || !STORAGE_IDS.has(other.id) || other.id === 'collector') continue;
      const w = other.bWidth || anchor.bWidth || other.sizeW || (other.id === 'warehouse_grand' ? 3 : 2);
      const h = other.bHeight || anchor.bHeight || other.sizeH || 2;
      if (dx < w && dy < h) return anchor;
    }
    return null;
  }
  if (isMultiTileSubPart(b, tile.x, tile.y)) {
    const anchor = getTile(world, b.masterX, b.masterY);
    return anchor?.building?.id === b.id ? anchor : null;
  }
  return tile;
}

function powerCircuit(id) {
  if (FORMATION_POWER_IDS.has(id)) return 'formation';
  if (DEFENSE_POWER_IDS.has(id) || BUILDINGS[id]?.cat === 'defense') return 'defense';
  if (isIndustry(id) || BUILDINGS[id]?.isMachine) return 'industry';
  return 'other';
}

function circuitPowered(power, circuit) {
  if (!Number.isFinite(power?.gen) || power.gen <= 0) return false;
  if (circuit === 'backbone') return true;
  return power[circuit + 'Ratio'] >= (circuit === 'formation' ? 0.50 : 0.25);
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

function computePowerLinks(generators, consumers) {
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
        circuit: c.circuit || powerCircuit(c.id),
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
        circuit: 'backbone',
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
  return circuitPowered(game?.power, 'industry');
}

/** 切换宗门灵能配电优先级：'industry'（工业优先）或 'formation'（护山优先），并立即重算电网 */
export function setPowerPriority(game, mode = 'industry') {
  if (!game) return 'industry';
  const next = mode === 'formation' || mode === 'defense' ? 'formation' : 'industry';
  game.powerPriority = next;
  updatePowerGrid(game, 0);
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
    if (layer === 'surface') game.addLog?.('矿脉耗尽（' + veinTile.x + '，' + veinTile.y + '）· 钻机将探取邻脉。', 'note');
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
// Passing the returned snapshot to updateFactory(game, dt, snapshot) lets
// combat and production share one scan. Never cache a scan across simulation steps.
const preparedGrids = new WeakMap();
function newBuckets() {
  return { sampled:[], belts: [], machines: [], sprinklers: [], droneHubs: [], armories: [],
    alchemyStoves: [], artisanStations: [], registeredBehaviors: [] };
}

export function computePowerSnapshot(game, dt = 0) {
  if (!game) return null;
  const buckets = newBuckets();
  const snapshot = updatePowerGrid(game, dt, buckets);
  if (snapshot) preparedGrids.set(snapshot, {
    game,world:game.worlds?.surface,version:game.worlds?.surface?._buildingVersion,buckets,
  });
  return snapshot;
}

export function updatePowerGrid(game, dt = 0, _outBuckets = null) {
  if (!game || typeof game !== 'object') return null;
  const world = game.worlds?.surface;
  const priority = ['formation', 'defense'].includes(game.powerPriority) ? 'formation' : 'industry';
  game.powerPriority = priority;
  game.power = {
    revision: (Number(game.power?.revision) || 0) + 1, priority,
    gen: 0, use: 0, ratio: 0, surplus: 0,
    defenseUse: 0, industryUse: 0, otherUse: 0,
    defenseRatio: 0, formationRatio: 0, industryRatio: 0, otherRatio: 0,
    poweredIndustry: false, poweredDefense: false, poweredFormation: false,
  };
  if (!world || _resolveWorldLayer(game, world) !== 'surface') {
    game.powerLinks = [];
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
  const supply = [], cores = [], guns = [];

  forEachBuildingTile(world, (tile) => {
    const b = tile?.building;
    if (!isCompletedFriendlyBuilding(b)) return;
    if (tile.buildingPartOf || isMultiTileSubPart(b, tile.x, tile.y)) return;
    const def = Object.hasOwn(BUILDINGS, b.id) ? BUILDINGS[b.id] : null;
    if (_outBuckets?.sampled) _outBuckets.sampled.push(tile,b);
    if (_outBuckets && b.id === 'armory') (_outBuckets.armories ??= []).push(tile);
    if (!def) {
      if (_outBuckets && STORAGE_IDS.has(b.id)) _outBuckets.machines.push(tile);
      return;
    }

    const x = tile.x, y = tile.y;
    const cx = x * TILE_SIZE + TILE_SIZE / 2;
    const cy = y * TILE_SIZE + TILE_SIZE / 2;

    if (Object.hasOwn(STOCK_REACH,b.id)) supply.push(tile);
    if (!b.dormant && !b.townOwned) {
      if (b.id==='spirit_reactor') cores.push(tile);
      else if (b.id==='tesla_turret') guns.push(tile);
    }
    if (b.id === 'wonder_taiji') wonderTaiji = true;
    if (b.id === 'mine_shaft') {
      const kw = shaftPower(game,tile);
      if (kw) {
        industryUse += kw;
        consumers.push({ id: b.id, x, y, cx, cy, circuit: 'industry' });
      }
    }
    if (def.powerGen) {
      powerGen += b.id === 'solar_bagua' ? def.powerGen * solarMult : def.powerGen;
      generators.push({ id: b.id, x, y, cx, cy });
    }
    if (def.powerUse) {
      const circuit = powerCircuit(b.id);
      if (circuit === 'defense' || circuit === 'formation') defenseUse += def.powerUse;
      else if (circuit === 'industry') industryUse += def.powerUse;
      else otherUse += def.powerUse;
      consumers.push({ id: b.id, x, y, cx, cy });
    }

    if (_outBuckets) {
      if (def.scienceRate) scienceGain += def.scienceRate;
      if (def.noise) machineNoise += def.noise * 0.25;
      if (b.id === 'belt' || b.id === 'splitter') _outBuckets.belts.push(tile);
      else if (b.id === 'drone_hub') _outBuckets.droneHubs.push(tile);
      else if (def.isMachine || STORAGE_IDS.has(b.id)) _outBuckets.machines.push(tile);
      else if (b.id === 'sprinkler') _outBuckets.sprinklers.push(tile);
      else if (b.id === 'alchemy_stove' || b.id === 'alchemy_hall') _outBuckets.alchemyStoves.push(tile);
      else if (b.id === 'ferment_barrel' || b.id === 'drying_rack') {
        if (!Array.isArray(_outBuckets.artisanStations)) _outBuckets.artisanStations = [];
        _outBuckets.artisanStations.push(tile);
      }
      if (CoreRegistry.hasBuildingBehavior(b.id)) {
        (_outBuckets.registeredBehaviors ??= []).push(tile);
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
  const wonderPowerBonus = game?.wonderBuffs?.volcanoPower ? 45 : 0;
  const sanctuary = getWonderPassiveModifiers(game);
  if (_outBuckets) _outBuckets.sanctuary = sanctuary;
  game.power.wonderCleanKw = sanctuary.cleanPowerKw;
  powerGen += factionPowerBonus + wonderPowerBonus + sanctuary.cleanPowerKw + (relicMods?.powerBonus || 0);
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
          for (const mc of mb.consumers) consumers.push({ ...mc, circuit: DEFENSE_POWER_IDS.has(mc.id) ? 'defense' : 'industry' });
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

  const old = supplyNetworks.get(world);
  if (!old || old.nodes.length !== supply.length || old.nodes.some((t,i)=>t!==supply[i]) ||
      old.version !== world._buildingVersion) {
    supplyNetworks.set(world,{nodes:supply,version:world._buildingVersion});
  }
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

  game.power.gen = powerGen;
  game.power.use = powerUse;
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
  game.power.poweredIndustry = circuitPowered(game.power, 'industry');
  game.power.poweredDefense = circuitPowered(game.power, 'defense');
  linkFields(game,cores,guns);
  game.power.poweredFormation = circuitPowered(game.power, 'formation');
  game.hasWonderTaiji = wonderTaiji;

  // 若面板缓存已存在，同步刷新配电字段（暂停态切换配电优先级立即生效）
  if (game.factoryAnalytics && typeof game.factoryAnalytics === 'object') {
    game.factoryAnalytics.priority = priority;
    game.factoryAnalytics.powerGen = game.power.gen;
    game.factoryAnalytics.powerUse = game.power.use;
    game.factoryAnalytics.industryRatio = industryRatio;
    game.factoryAnalytics.defenseRatio = defenseRatio;
  }

  // Only geometry is cached. Every allocation, including a paused priority
  // change, immediately refreshes the legacy renderer's per-link powered bit.
  world._powerLinksAge = (world._powerLinksAge || 0) + Math.max(0, Number(dt) || 0);
  const sigCount = generators.length * 10000 + consumers.length;
  if (world._powerGridDirty || !Array.isArray(world._cachedPowerLinks) ||
      world._cachedPowerSig !== sigCount || world._powerLinksAge >= 1.5) {
    world._cachedPowerLinks = computePowerLinks(generators, consumers);
    world._powerGridDirty = false;
    world._powerLinksAge = 0;
    world._cachedPowerSig = sigCount;
    game.powerLinks = world._cachedPowerLinks.map(link => ({ ...link }));
  }
  if (!Array.isArray(game.powerLinks) || game.powerLinks.length !== world._cachedPowerLinks.length) {
    game.powerLinks = world._cachedPowerLinks.map(link => ({ ...link }));
  }
  for (const link of game.powerLinks) link.powered = circuitPowered(game.power, link.circuit);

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


// 供料半径由真实仓储和无人机港提供。电网刷新时收集节点，不在每台机器上遍历地图。
const supplyNetworks=new WeakMap();
const coverage=new WeakMap();

function stockReach(game,tile) {
  const w=game.worlds?.surface;
  if(!tile||!w)return false;
  const dx=tile.x-w.spawnX,dy=tile.y-w.spawnY;
  if(dx*dx+dy*dy<=STOCK_REACH.camp**2)return true;
  const net=supplyNetworks.get(w);
  if(!net)return false;
  const entry=coverage.get(tile);
  let from=entry;
  if(!entry||entry.net!==net||entry.x!==tile.x||entry.y!==tile.y){
    from={net,x:tile.x,y:tile.y,storage:null,drones:null};
    for(const t of net.nodes){
      const id=t.building?.id,r=STOCK_REACH[id],x=t.x-tile.x,y=t.y-tile.y;
      if(!Number.isFinite(r)||x*x+y*y>r*r)continue;
      if(id==='drone_hub')from.drones=t;
      else {from.storage=t;break;}
    }
    coverage.set(tile,from);
  }
  return isCompletedFriendlyBuilding(from.storage?.building)||
    (isCompletedFriendlyBuilding(from.drones?.building,'drone_hub')&&canIndustrialRun(game));
}
function wantsConveyor(w,tile){
  for(let i=0;i<4;i++){
    const feeder=getTile(w,tile.x-DIR_DX[i],tile.y-DIR_DY[i])?.building;
    if(!isCompletedFriendlyBuilding(feeder)||direction(tile.building)===(i+2)%4)continue;
    const d=direction(feeder);
    if(feeder.id==='splitter'?d!==(i+2)%4:(feeder.id==='belt'||feeder.id==='drill')&&d===i)return true;
  }
  return false;
}
export function supplyRoute(g,tile) {
  const b=tile?.building;
  if(!b||!['assembler','furnace','resonance_furnace'].includes(b.id))return '';
  const mode=b.production?.feedMode;
  if(mode==='belt'||(mode!=='warehouse'&&b.id!=='assembler'&&wantsConveyor(g.worlds?.surface,tile)))return 'belt';
  return stockReach(g,tile)?'stock':'remote';
}

const FEED_MODES = ['hybrid', 'belt', 'warehouse'];
const machineViews = new WeakMap();
const flowHistory = new WeakMap();
let nextBatch = 0;
const batchId = () => 'batch_' + Date.now().toString(36) + '_' + (++nextBatch);

function makeJob(rec, work = 0) {
  // The recipe selector and the queue may change freely after this point.
  return { batchId: batchId(), recipeId: rec.id, inputs: Object.freeze({ ...rec.inputs }),
    outputs: Object.freeze({ [rec.outItem]: rec.outCount }), duration: rec.duration ?? 4, work };
}

function furnaceJob(b, item) {
  return makeJob({ id: item, inputs: { [item]: 1 }, outItem: SMELT_MAP[item], outCount: 1,
    duration: b.id === 'resonance_furnace' ? 2.2 : 2.6 }, Number(b.timer) || 0);
}

function setOutput(b, output) {
  b.production.readyOutput = b.readyOutput = output;
  b.production.blockedSeconds = 0;
  b.timer = 0;
  b.workProgress = output ? 1 : 0;
  if (machineViews.has(b)) machineViews.get(b).output = output;
}

function productionFor(b) {
  let p = b.production;
  const view = machineViews.get(b);
  if (view && view.production === p) {
    // Older integrations still write b.readyOutput. Both aliases point to
    // the same object again after JSON restoration or an external pickup.
    if (b.readyOutput !== view.output) setOutput(b, b.readyOutput || null);
    else if (p.readyOutput !== view.output) setOutput(b, p.readyOutput || null);
    return p;
  }
  if (p?.version !== 1) {
    p = b.production = { version: 1, feedMode: 'hybrid', queue: [], inputBins: {},
      activeJob: null, readyOutput: b.readyOutput || null, blockedSeconds: 0 };
    if (!p.readyOutput && b.id === 'assembler' && b.hasMat) {
      const custom = b.customOut;
      const paid = ASSEMBLER_RECIPES.find(rec => rec.label === b.recipeLabel);
      const rec = custom?.outItem === 'battery' ? recipesById.get('wheat_battery')
        : custom?.outItem === 'pill_qi' ? recipesById.get('lingzhi_pill') : paid || getAssemblerRecipe(b.recipeIdx);
      p.activeJob = makeJob(rec, Number(b.timer) || (Number(b.workProgress) || 0) * 4);
    } else if (!p.readyOutput && b.id !== 'assembler' && Object.hasOwn(SMELT_MAP, b.inputItem)) {
      p.activeJob = furnaceJob(b, b.inputItem);
    }
  }
  if (!Array.isArray(p.queue)) p.queue = [];
  if (!p.inputBins || typeof p.inputBins !== 'object') p.inputBins = {};
  if (!FEED_MODES.includes(p.feedMode)) p.feedMode = 'hybrid';
  if (p.activeJob?.inputs && p.activeJob.outputs) {
    Object.freeze(p.activeJob.inputs);
    Object.freeze(p.activeJob.outputs);
  }
  p.blockedSeconds = Math.max(0, Number(p.blockedSeconds) || 0);
  p.readyOutput ??= b.readyOutput || null;
  if (p.readyOutput) {
    p.readyOutput.batchId ??= batchId();
    p.activeJob = null;
    b.workProgress = 1;
  }
  b.readyOutput = p.readyOutput;
  if (b.id === 'assembler') {
    b.customOut = null;
    b.hasMat = !!p.activeJob;
  }
  machineViews.set(b, { production: p, output: p.readyOutput });
  return p;
}

export function enqueueAssemblerRecipe(building, recipeId, count = 1) {
  if (building?.id !== 'assembler' || !recipesById.has(recipeId) || !Number.isSafeInteger(count) || count < 1) return false;
  const p = productionFor(building);
  const tail = p.queue[p.queue.length - 1];
  if (tail?.recipeId === recipeId) {
    if (!Number.isSafeInteger(tail.count + count)) return false;
    tail.count += count;
  } else p.queue.push({ recipeId, count });
  p.queueOnly = true;
  return true;
}

export function setMachineFeedMode(building, mode) {
  if (!building || !PROCESSORS.has(building.id) || building.id === 'drill') return false;
  if (mode === 'belt_only') mode = 'belt';
  if (mode === 'warehouse_only' || mode === 'inventory') mode = 'warehouse';
  if (!FEED_MODES.includes(mode)) return false;
  productionFor(building).feedMode = mode;
  return true;
}

export function cycleMachineRecipe(building, dir = 1) {
  if (building?.id !== 'assembler') return null;
  const p = productionFor(building); // migrate the old paid job before changing the index
  const next = getAssemblerRecipe((Number(building.recipeIdx) || 0) + (dir < 0 ? -1 : 1));
  building.recipeIdx = ASSEMBLER_RECIPES.indexOf(next);
  delete p.queueOnly;
  return next;
}


// 所有工厂检视器、快捷交互和合作请求共用这一路径。工作中的批次沿用原有配方。
const machineOps=new Set(['rotate','recipe','feed']);
function configuration(b) {
  return [b.id,direction(b),b.recipeIdx||0,b.production?.feedMode||'hybrid'].join('/');
}
CoreRegistry.registerNetCommand('industry:configure',{
  domain:'world',rateLimitMs:100,allowWhilePaused:true,
  validate(_g,p){
    return !!p && Number.isSafeInteger(p.tx)&&Number.isSafeInteger(p.ty)&&
      Math.abs(p.tx)<2000000&&Math.abs(p.ty)<2000000&&machineOps.has(p.op)&&
      typeof p.before==='string'&&p.before.length<80;
  },
  executeHost(g,p,ctx={}){
    if(!CoreRegistry.hasSimulationAuthority(g))return {ok:false,reason:'host_only'};
    const w=g.worlds?.surface;
    const layer=ctx.isRemoteGuest?g.multiplayer?.remotePlayersById?.[ctx.actorId]?.layer:g.activeLayer;
    if(!w||layer!=='surface')return {ok:false,reason:'layer'};
    const t=getTile(w,p.tx,p.ty),b=t?.building;
    if(!isCompletedFriendlyBuilding(b)||!isIndustry(b.id)||configuration(b)!==p.before)return {ok:false,reason:'changed'};
    let note='';
    if(p.op==='rotate')b.dir=(direction(b)+1)%4;
    else if(p.op==='recipe'&&b.id==='assembler'){
      const next=cycleMachineRecipe(b,1);
      note=(b.production?.activeJob?'本批后切换为':'装配机 · ')+next.label;
    }else if(p.op==='feed'&&PROCESSORS.has(b.id)&&b.id!=='drill'){
      const old=productionFor(b).feedMode;
      setMachineFeedMode(b,FEED_MODES[(FEED_MODES.indexOf(old)+1)%FEED_MODES.length]);
    }else return {ok:false,reason:'unsupported'};
    markTileDirty(w,t);
    g.notifyTileMutation?.(t.x,t.y,t,{layer:'surface'});
    return {ok:true,note};
  },
},{source:'factory'});
export function configureMachine(game,tile,op) {
  if(!tile?.building)return {ok:false,reason:'missing'};
  const feedback=r=>{
    if(!r.ok)game.toast?.('设备状态已有变化，请重新选取。','warn');
    else {
      game.audio?.play?.('click');
      if(r.note)game.toast?.(r.note,'good');
    }
  };
  const out=CoreRegistry.dispatchNetCommand(game,'industry:configure',
    {tx:tile.x,ty:tile.y,op,before:configuration(tile.building)},{onAck:feedback});
  if(!out.pending && !out.queued)feedback(out);
  return out;
}

function nextRecipe(b, p) {
  if (p?.queue?.length) return recipesById.get(p.queue[0].recipeId) || null;
  return p?.queueOnly ? null : getAssemblerRecipe(b.recipeIdx);
}

// 直连带上的货已出仓。只有自动抽取的仓内余粮须服从伙房留稻。
function drawStock(game,id) {
  return Math.max(0,storedUnits(game,id)-(id==='rice'?(game.kitchen?.reserve||0):0));
}

function canStart(game, p, rec, tile) {
  if (!rec) return false;
  for (const [id, count] of Object.entries(rec.inputs)) {
    const stock = p.feedMode !== 'belt' && stockReach(game,tile) ? drawStock(game,id) : 0;
    if (!(stock + (p.inputBins[id] || 0) >= count)) return false;
  }
  return true;
}

function startAssembly(game, b, rec, tile) {
  const p = productionFor(b);
  if (p.activeJob || p.readyOutput || !canStart(game, p, rec, tile)) return false;
  // Reserve the whole bill before touching bins, farm lots, stock or queue.
  const job = makeJob(rec);
  for (const [id, count] of Object.entries(job.inputs)) {
    const fromBin = Math.min(p.inputBins[id] || 0, count);
    const fromStock = count - fromBin;
    if (fromStock && CROP_YIELD_SET.has(id)) {
      // Crop recipes have one ingredient. Preserve its provenance for salvage.
      const spent = FarmEconomy.consumeLedgerStock(game, id, fromStock);
      if (!spent?.ok) return false;
      job.lots = spent.batches;
    } else if (fromStock) game.inv[id] -= fromStock;
    if (fromBin) {
      p.inputBins[id] -= fromBin;
      if (!p.inputBins[id]) delete p.inputBins[id];
    }
    recordItemFlow(game, id, count, 'cons');
  }
  if (p.queue.length && --p.queue[0].count <= 0) p.queue.shift();
  p.activeJob = job;
  b.hasMat = true;
  b.timer = b.workProgress = 0;
  b.recipeLabel = rec.label;
  return true;
}

function startSmelt(game, b, item) {
  const p = productionFor(b);
  b.inputItem = item;
  b.timer = b.idleTimer = b.workProgress = 0;
  b._cycleOverclockWork = b._cycleTotalWork = 0;
  p.activeJob = furnaceJob(b, item);
  recordItemFlow(game, item, 1, 'cons');
}

// Count actual handoffs in the last simulation minute, independent of total
// output for other machines making the same item. History is not save data.
function noteHandoff(game, b, count) {
  const sec = Math.floor(_simNow(game));
  let flow = flowHistory.get(b);
  if (!flow) flowHistory.set(b, flow = new Map());
  flow.set(sec, (flow.get(sec) || 0) + count);
  for (const t of flow.keys()) {
    if (t > sec - 60) break;
    flow.delete(t);
  }
}

function throughput(game, b) {
  let n = 0;
  const sec = Math.floor(_simNow(game));
  for (const [t, count] of flowHistory.get(b) || []) if (t <= sec && t > sec - 60) n += count;
  return n;
}

function trackArmory(game, item, count) {
  const stats = game.armoryStats ??= {};
  stats.received ??= {};
  stats.received[item] = (Number(stats.received[item]) || 0) + count;
  stats.totalReceived = (Number(stats.totalReceived) || 0) + count;
}

function creditCargo(game, cargo, count) {
  const { item, source, quality, harvestedDay } = cargo;
  // Only carry verified provenance forward. Unlabelled belt goods stay legacy.
  if (CROP_YIELD_SET.has(item) && (source === 'farm' || source === 'market')) {
    const recorded = FarmEconomy.recordProduction(game, { itemId: item, quantity: count, quality, source, harvestedDay });
    if (recorded.ok) return;
  }
  _grantItem(game, item, count);
}

function receiveStorage(game, tile, cargo, count, source) {
  const b = tile.building;
  const { item } = cargo;
  creditCargo(game, cargo, count);
  if (b.id === 'armory') trackArmory(game, item, count);
  noteHandoff(game, b, count);
  recordDelivered(game, count, item, { industrial: true, source });
  b.opStatus = 'running';
  b.workProgress = 1;
  b.activeGlow = 4;
  if (game.activeLayer === 'surface') game.spawnFloat?.(tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE, '+' + count, '#38f9d7');
}

// A reservation describes the only allowed receiver. Belt exits may turn
// into the side of a downstream belt, never into its output edge.
function reserveTarget(game, world, target, item, dir) {
  const tile = anchorAt(world, target);
  const b = tile?.building;
  if (!canIndustrialRun(game) || !isCompletedFriendlyBuilding(b) || !isCargo(item)) return null;
  if (STORAGE_IDS.has(b.id)) {
    if (b.id === 'armory' && !ARMORY_ITEMS.has(item)) return null;
    return { tile, dir, kind: 'storage' };
  }
  if (canFeedRack(b,item)) return {tile,dir,kind:'sentry'};
  if (direction(b) === (dir + 2) % 4) return null;
  if (isBelt(b)) return { tile, dir, kind: 'belt' };
  if (b.id === 'ferment_barrel' || b.id === 'drying_rack') {
    if (!b.inputItem && item === (b.id === 'drying_rack' ? 'lingzhi' : 'peach_fruit')) return { tile, dir, kind: 'artisan' };
    return null;
  }
  if (!PROCESSORS.has(b.id) || b.id === 'drill') return null;
  const p = productionFor(b);
  if (p.feedMode === 'warehouse' || p.readyOutput || p.activeJob) return null;
  if (b.id !== 'assembler') {
    return !b.inputItem && Object.hasOwn(SMELT_MAP, item) ? { tile, dir, kind: 'smelt' } : null;
  }
  let rec = nextRecipe(b, p);
  if (!rec) return null;
  if (!rec.inputs[item] && !p.queue.length && Object.hasOwn(BELT_AGRI_FUSION, item)) {
    rec = recipesById.get(BELT_AGRI_FUSION[item]);
  }
  return (p.inputBins[item] || 0) < (rec.inputs[item] || 0) ? { tile, dir, kind: 'bin', rec } : null;
}

function commitTarget(game, port, cargo, count = 1) {
  const { tile, kind, dir, rec } = port;
  const { item } = cargo;
  const b = tile.building;
  if (kind === 'storage') {
    receiveStorage(game, tile, cargo, count, b.id);
    return;
  }
  if (kind === 'belt') {
    tile.beltItem = { ...cargo, count: 1, fromDir: dir,
      progress: b.id === 'splitter' ? 0.52 : Math.min(0.28, Math.max(0, (cargo.progress || 0) - 1)) };
    if (tile.beltItem.blocked) delete tile.beltItem.blocked;
  } else if (kind === 'sentry') {
    setBolts(game,tile,boltCount(b)+1);
  } else if (kind === 'bin') {
    const p = b.production;
    p.inputBins[item] = (p.inputBins[item] || 0) + 1;
    // Freeze as soon as the final ingredient arrives, even between ticks.
    startAssembly(game, b, rec, tile);
  } else if (kind === 'smelt') {
    startSmelt(game, b, item);
  } else if (kind === 'artisan') {
    b.inputItem = item;
    b._inputQuality = cargo.quality || 'normal';
    b._fromMarket = cargo.source === 'market';
    b._inputLots = [{ itemId: item, quantity: 1, quality: b._inputQuality,
      source: cargo.source || 'legacy', harvestedDay: cargo.harvestedDay }];
    b.timer = 0;
    recordItemFlow(game, item, 1, 'cons');
  }
  recordBeltMove(game);
}

function factoryRoom(game) {
  return game.coreOverhaul ? storageRoom(game) : Infinity;
}

function flushOutput(game, world, b, outTile, dir, dt) {
  const p = b.production;
  const cargo = p.readyOutput;
  const port = reserveTarget(game, world, outTile, cargo.item, dir);
  const count = port?.kind === 'storage' ? Math.min(cargo.count, factoryRoom(game)) : 1;
  if (!port || count === 0 || (port.kind === 'belt' && port.tile.beltItem)) {
    p.blockedSeconds += dt;
    b.workProgress = 1;
    b.opStatus = p.blockedSeconds + 1e-9 >= 1 ? 'jammed' : 'running';
    return false;
  }
  const drained = count === cargo.count;
  if (drained) setOutput(b, null);
  else cargo.count -= count;
  p.blockedSeconds = 0;
  b.opStatus = 'running';
  commitTarget(game, port, cargo, count);
  noteHandoff(game, b, count);
  return drained;
}

function finishOutput(game, world, b, outTile, dir, item, count) {
  const p = b.production;
  const job = p.activeJob;
  p.activeJob = null;
  b.hasMat = false;
  recordItemFlow(game, item, count, 'prod');
  setOutput(b, { item, count, batchId: job?.batchId ?? batchId(), recipeId: job?.recipeId });
  flushOutput(game, world, b, outTile, dir, 0);
}

// 从井口方向开始依序找接收端，沿用传送带、熔炉和仓库的准入与容量检验。
function unloadTram(game,world,shaft,item) {
  for(let i=0;i<4;i++){
    const d=(direction(shaft.building)+i)&3;
    const target=getTile(world,shaft.x+DIR_DX[d],shaft.y+DIR_DY[d],false);
    const port=reserveTarget(game,world,target,item,d);
    if(!port || (port.kind==='belt'&&port.tile.beltItem) ||
        (port.kind==='storage'&&factoryRoom(game)<1))continue;
    commitTarget(game,port,{item,count:1,batchId:batchId()});
    recordItemFlow(game,item,1,'prod');
    markTileDirty(world,port.tile);
    return true;
  }
  return false;
}

function stepBelts(game, world, belts, dt) {
  if (!canIndustrialRun(game) || !belts.length) return;
  const delta = dt * 1.65 * game.power.industryRatio;
  const pending = new Map(), waiting = new Map(), claimed = new Set(), moves = [];
  // 先预留本批输送带共用的库位，避免多条皮带在同一帧抢占最后一格。
  let freeStorage;
  const reserve = (source, port) => {
    if (port.kind === 'storage') freeStorage -= 1;
    else claimed.add(port.tile);
    moves.push({ source, port, cargo: source.beltItem });
    pending.delete(source);
  };

  for (const tile of belts) {
    const cargo = tile.beltItem;
    if (!cargo) continue;
    cargo.progress = (Number(cargo.progress) || 0) + delta;
    if (cargo.progress < 1) continue;
    const b = tile.building;
    const dir = direction(b);
    const back = ((cargo.fromDir ?? dir) + 2) % 4;
    const choices = b.id === 'splitter' ? [(dir + 3) % 4, (dir + 1) % 4, dir].filter(d => d !== back) : [dir];
    const start = (b.splitIdx || 0) % choices.length;
    const ports = [];
    for (let i = 0; i < choices.length; i++) {
      const index = (start + i) % choices.length;
      const d = choices[index];
      const port = reserveTarget(game, world, getTile(world, tile.x + DIR_DX[d], tile.y + DIR_DY[d]), cargo.item, d);
      if (!port || claimed.has(port.tile)) continue;
      if (port.kind === 'storage' && (freeStorage ??= factoryRoom(game)) <= 0) continue;
      port.next = (index + 1) % choices.length;
      ports.push(port);
    }
    const free = ports.find(p => p.kind !== 'belt' || !p.tile.beltItem);
    if (free) reserve(tile, free);
    else {
      pending.set(tile, ports);
      for (const port of ports) {
        if (!waiting.has(port.tile)) waiting.set(port.tile, []);
        waiting.get(port.tile).push({ tile, port });
      }
    }
  }

  // Propagate vacancies backwards along arbitrarily long lines.
  for (const { source } of moves) {
    for (const w of waiting.get(source) || []) {
      if (pending.has(w.tile) && !claimed.has(source)) reserve(w.tile, w.port);
    }
  }
  // A full closed loop has no initial vacancy. Reserve the cycle as a unit.
  const visited = new Set();
  for (const start of pending.keys()) {
    if (visited.has(start)) continue;
    const path = new Map();
    let tile = start;
    while (pending.has(tile) && !visited.has(tile)) {
      visited.add(tile);
      const port = pending.get(tile).find(p => pending.has(p.tile) && !claimed.has(p.tile));
      if (!port) break;
      path.set(tile, port);
      tile = port.tile;
      if (path.has(tile)) {
        do {
          const edge = path.get(tile);
          reserve(tile, edge);
          tile = edge.tile;
        } while (pending.has(tile));
        break;
      }
    }
  }

  // No source is cleared before every destination has a reservation.
  for (const { source } of moves) source.beltItem = null;
  for (const { source, port, cargo } of moves) {
    commitTarget(game, port, cargo);
    noteHandoff(game, source.building, 1);
    if (source.building.id === 'splitter') source.building.splitIdx = port.next;
  }
  for (const tile of pending.keys()) { tile.beltItem.progress = 0.99; tile.beltItem.blocked = true; }
}

export function updateFactory(game, dt, snapshot = null) {
  const world = game?.worlds?.surface;
  if (!world || _resolveWorldLayer(game, world) !== 'surface') {
    updatePowerGrid(game);
    return;
  }
  dt = Number.isFinite(dt) ? Math.max(0, dt) : 0;
  const prepared = snapshot && snapshot === game.power && preparedGrids.get(snapshot);
  // 攻防在电网采样和工厂结算之间推进，木箱、丹炉、输送带也可能在这一步倒塌。
  // 一处被毁就重取所有产线端点，避免残留引用继续收货或在空地上读写机器。
  let reuse = prepared?.game === game && prepared.world === world && !world._powerGridDirty &&
    prepared.version===world._buildingVersion;
  if(reuse){
    const rows=prepared.buckets.sampled;
    for(let i=0;i<rows.length;i+=2){
      if(rows[i].building!==rows[i+1] || !isCompletedFriendlyBuilding(rows[i+1])){
        reuse=false;break;
      }
    }
  }
  const buckets = reuse ? prepared.buckets : newBuckets();
  if (prepared) preparedGrids.delete(snapshot);
  if (!reuse) updatePowerGrid(game,prepared?0:dt,buckets);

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

  // 丹药由手动炼制或宗门工单统一扣料、入账。灶台只反映工单进度，旧档计时不再单独产丹。
  if (alchemyStoves.length) {
    for (const tile of alchemyStoves) {
      const b = tile.building;
      b.inWorkshop = getMultiBlockRoomAt(world, tile.x, tile.y)?.specialty === 'alchemy';
      if (b.billOutput) delete b.billOutput;
      b.timer = b.workProgress = 0;
      b.opStatus = 'idle';
    }
    for (const bill of game.sandboxFusion?.bills || []) {
      if (!bill?.enabled || !PILL_RECIPES.has(bill.recipeId)) continue;
      const status = getWorkBillStatus(game, bill);
      if (status.state !== 'running') continue;
      const t = alchemyStoves.find(tile => tile.x===status.station?.x && tile.y===status.station?.y);
      if (!t) continue;
      t.building.opStatus = 'running';
      t.building.workProgress = status.progress;
      Object.defineProperty(t.building,'billOutput',{value:status.output,configurable:true,enumerable:false});
    }
  }
  // Settle physical arrivals before any station may draw from the warehouse.
  stepBelts(game, world, belts, dt);
  stepTram(game,dt,canIndustrialRun(game),consumeVeinReserve,unloadTram);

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

      if (!b.inputItem && stockReach(game,tile)) {
        const candidates = isBarrel
          ? [{ itemId: 'rice', qty: 2 }, { itemId: 'peach_fruit', qty: 1 }]
          : [{ itemId: 'lingzhi', qty: 1 }];
        for (const cand of candidates) {
          if (drawStock(game,cand.itemId) >= cand.qty) {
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
              b._inputLots = batches;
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
          if (factoryRoom(game) < 1) { b.timer = cycle; b.opStatus = 'jammed'; continue; }
          const outQuality = b._inputQuality || 'normal';
          const outSource = b._fromMarket ? 'market' : 'crafted';
          b.inputItem = null;
          b._inputLots = null;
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
  const sanctuary = buckets.sanctuary || getWonderPassiveModifiers(game);
  const speedMult = (indRun ? industryRatio : 0)
    * sanctuary.machineSpeedMult
    * (game.hasPolicy?.('industrial_rush') ? 1.45 : 1.0)
    * getFactoryLubricantMultiplier(game)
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


  // 3. 自动化机器逻辑 (钻机 / 熔炉 / 装配机 / 储物枢纽) — 严打无电生产、无矿产石、堵塞瞬移、侧方偷吸！
  for (const tile of machines) {
    const b = tile.building;
    if (!isCompletedFriendlyBuilding(b)) continue;
    const dir = direction(b);
    const outTile = getTile(world, tile.x + DIR_DX[dir], tile.y + DIR_DY[dir]);
    if (STORAGE_IDS.has(b.id)) {
      b.workProgress = Math.max(0, (b.workProgress || 0) - dt * 2.2);
      b.activeGlow = Math.max(0, (b.activeGlow || 0) - dt);
      b.opStatus = !indRun ? 'no_power' : b.activeGlow > 0 ? 'running' : 'idle';
      continue;
    }
    if (!PROCESSORS.has(b.id)) continue;
    const p = productionFor(b);
    if (!indRun) {
      b.opStatus = 'no_power';
      continue;
    }
    if (p.readyOutput && !flushOutput(game, world, b, outTile, dir, dt)) continue;

    if (b.id === 'drill') {
      const cycle = 3.0;
      const hasInvalidDirectRes = Boolean(tile.resource && !isRealOreVein(tile.resource));
      const veinTile = hasInvalidDirectRes ? null : findAdjacentOreVein(world, tile);
      const rockTile = (!veinTile && !tile.resource) ? findAdjacentMountainRock(world, tile, false) : null;
      const deepOre = (!veinTile && !rockTile && !tile.resource && tile.ground === 'cave_stone')
        ? resolveDeepStrataOre(world, tile)
        : null;
      // 仅当存在真实矿脉、相邻山体矿脉/岩壁、或已凿穿的山腹岩地 (cave_stone) 时才允许开采，严禁空草地凭空产矿！
      if (!veinTile && !rockTile && !deepOre) {
        b.timer = 0;
        b.workProgress = 0;
        b.opStatus = 'no_ore';
        if (!reportedDry.has(b)) {
          reportedDry.add(b);
          game.ui?.reportDryDrill?.(tile);
        }
        continue;
      }

      reportedDry.delete(b);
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
        finishOutput(game, world, b, outTile, dir, oreType, outCount);
      }
    } else if (b.id === 'furnace' || b.id === 'resonance_furnace') {
      const resonance = b.id === 'resonance_furnace';
      const room = resonance ? Resonance.getRoomState(world, tile.x, tile.y) : null;
      const mode = resonance && b.furnaceMode === 'overclock' ? 'overclock' : 'quiet';
      if (resonance) {
        b.furnaceMode = mode;
        b.roomScore = room.score;
        b.roomTier = room.tier;
      }
      if (!p.activeJob && supplyRoute(game,tile)==='stock') {
        b.idleTimer = (b.idleTimer || 0) + dt;
        if (p.feedMode === 'warehouse' || b.idleTimer >= 1.2) {
          const ore = AUTO_SMELT_PRIORITY.find(id => storedUnits(game, id) >= 1);
          if (ore) {
            game.inv[ore] -= 1;
            startSmelt(game, b, ore);
          }
        }
      }

      const workshopMult = getWorkshopSpeedMult(world, tile.x, tile.y);
      b.inWorkshop = workshopMult > 1;
      const job = p.activeJob;
      if (job) {
        const cycle = job.duration;
        const modeMult = mode === 'overclock' ? 1.45 : 1.0;
        const roomMult = resonance ? _safePosMult(room.factorySpeedMult, 0.5, 3.0) : 1;
        const workDelta = dt * speedMult * sanctuary.smeltForgeSpeedMult * modeMult * roomMult * workshopMult;
        b.timer = job.work += workDelta;
        if (!resonance) {
          b.workProgress = Math.min(1, b.timer / cycle);
          b.opStatus = 'running';
          if (b.timer >= cycle) {
            b.inputItem = null;
            finishOutput(game, world, b, outTile, dir, Object.keys(job.outputs)[0], 1);
          }
          continue;
        }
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
          const produced = Object.keys(job.outputs)[0];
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
          finishOutput(game, world, b, outTile, dir, produced, bonusYield);
        }
      } else {
        b.workProgress = 0;
        b.opStatus = 'idle';
      }
    } else if (b.id === 'assembler') {
      if (!p.activeJob) startAssembly(game, b, nextRecipe(b, p), tile);
      const job = p.activeJob;
      b.recipeLabel = (recipesById.get(job?.recipeId) || nextRecipe(b, p))?.label || '';
      if (!job) {
        b.opStatus = 'idle';
        b.workProgress = 0;
        continue;
      }
      const workshopMult = getWorkshopSpeedMult(world, tile.x, tile.y);
      b.inWorkshop = workshopMult > 1;
      b.timer = job.work += dt * speedMult * workshopMult;
      b.workProgress = Math.min(1, job.work / job.duration);
      b.opStatus = 'running';
      if (job.work >= job.duration) {
        const [item, count] = Object.entries(job.outputs)[0];
        finishOutput(game, world, b, outTile, dir, item, count);
      }
    }
  }

  // 3b. 统一驱动通过 CoreRegistry.registerBuildingBehavior 注册的扩展建筑与巨构机器钩子 (onTick)
  if (Array.isArray(buckets.registeredBehaviors) && buckets.registeredBehaviors.length > 0) {
    for (const tile of buckets.registeredBehaviors) {
      if (tile?.building) {
        CoreRegistry.tickBuildingBehavior(game, world, tile, tile.building, dt, game.power);
      }
    }
  }

  // A missing hub must settle its cargo even during a blackout.
  updateLogisticsDrones(game, world, droneHubs, indRun ? industryRatio : 0, dt, buckets.armories);
  if (droneHubs.length) {
    const busy = new Set();
    for (const d of game.logisticsDrones) if (d.state !== 'idle') busy.add(d.hubKey);
    for (const hub of droneHubs) {
      if (!isCompletedFriendlyBuilding(hub.building,'drone_hub')) continue;
      hub.building.opStatus = !indRun ? 'no_power' : busy.has(hub.x + ',' + hub.y) ? 'running' : 'idle';
    }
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
      icon: itemDef?.icon || '箱',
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
        icon: def?.icon || '工',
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

const STATUS_LABELS = { remote: '仓区外', ok: '运转正常', no_power: '缺电', blocked: '堵料', no_input: '缺料', no_vein: '缺矿', idle: '待机' };

/** Read-only, constant-size lookup. Overlay callers may pass (game, world, tile). */
export function getMachineDiagnostics(game, tx, ty) {
  const byTile = tx && typeof tx === 'object';
  const world = byTile ? tx : game?.worlds?.surface;
  const tile = anchorAt(world, byTile ? ty : getTile(world, tx, ty));
  const b = tile?.building;
  const def = BUILDINGS[b?.id];
  const p = b?.production;
  const job = p?.activeJob;
  const ready = p?.readyOutput ?? b?.readyOutput ?? null;
  const inputBins = { ...p?.inputBins };
  const powered = game?.power;
  const circuit = isIndustry(b?.id) ? 'industry' : powerCircuit(b?.id);
  const powerNeed = def?.powerUse || 0;
  const surface = world && _resolveWorldLayer(game, world) === 'surface';
  const powerActual = surface && powered?.gen > 0 ? powerNeed * (powered[circuit + 'Ratio'] ?? 0) : 0;
  const dir = direction(b);
  const target = tile && anchorAt(world, getTile(world, tile.x + DIR_DX[dir], tile.y + DIR_DY[dir]))?.building;
  let recipe = null, status = 'idle';
  if (b?.id === 'assembler') {
    recipe = recipesById.get(job?.recipeId || ready?.recipeId) || nextRecipe(b, p);
  } else if (b?.id === 'drill') {
    const ore = ready?.item || predictDrillOutputItem(tile, world);
    if (ore) recipe = { id: ore, label: ITEMS[ore]?.name || ore, outItem: ore, outCount: 1 };
  } else if (b?.inputItem || ready) {
    const item = ready?.item || SMELT_MAP[b.inputItem];
    if (item) recipe = { id: item, label: ITEMS[item]?.name || item, outItem: item, outCount: ready?.count || 1 };
  }
  if (isCompletedFriendlyBuilding(b)) {
    if ((powerNeed || (isIndustry(b.id) && !def?.powerGen)) && (!surface || !circuitPowered(powered, circuit))) status = 'no_power';
    else if (ready && p?.blockedSeconds + 1e-9 >= 1) status = 'blocked';
    else if (ready || job || b.inputItem || b.hasMat || tile.beltItem || def?.powerGen) status = 'ok';
    else if (b.id === 'drill' && !recipe) status = 'no_vein';
    else if (b.id === 'assembler' && recipe && !canStart(game, p || { inputBins: {} }, recipe, tile)) status = 'no_input';
    else if (b.id === 'furnace' || b.id === 'resonance_furnace') status = 'no_input';
    else if (b.opStatus === 'running' || (powerNeed && !isIndustry(b.id))) status = 'ok';
  }
  const supply = supplyRoute(game,tile);
  if(status==='no_input' && supply==='remote')status='remote';
  const progress = ready ? 1 : job ? job.work / job.duration : tile?.beltItem?.progress ?? b?.workProgress ?? 0;
  return { status, supply, statusLabel: STATUS_LABELS[status], recipe, progress: Math.max(0, Math.min(1, progress)),
    powerNeed, powerActual, inputBins, readyOutput: ready && { ...ready }, outputDir: dir,
    targetName: target ? BUILDINGS[target.id]?.name || (target.id === 'warehouse_grand' ? '宗门巨仓' : target.id) : '未连接',
    throughputPerMin: throughput(game, b) };
}

// 只在掌门点「勘脉」和确认时进行反向寻路。保留旧出口、原带货物与仓储归属。
// 直带可弯折；分流器、装配配方与军械线路须手工排线，不能以“附近有仓”假定可通。
const reportedDry = new WeakSet();
function drillLineEnd(world, source) {
  let tile = source;
  const seen = new Set();
  for (let n = 0; n < 64; n++) {
    const dir = direction(tile.building);
    tile = getTile(world, tile.x + DIR_DX[dir], tile.y + DIR_DY[dir]);
    if (!isCompletedFriendlyBuilding(tile?.building) || seen.has(tile)) break;
    seen.add(tile);
    const b = tile.building;
    if (STORAGE_IDS.has(b.id) && b.id !== 'armory') return { smelt: false, name: '入仓' };
    if (direction(b) === (dir + 2) % 4) break;
    if (b.id === 'furnace' || b.id === 'resonance_furnace') {
      return b.production?.feedMode === 'warehouse' ? null : { smelt: true, name: '入炉' };
    }
    if (b.id !== 'belt') break;
  }
  return null;
}

const cannotMove = reason => ({ ok: false, reason });
export function surveyDryDrill(game, tx, ty) {
  const world = game?.worlds?.surface;
  if (!world || game.activeLayer !== 'surface') return cannotMove('请回到地表勘脉');
  if (game.isHost === false || game._isCoopIsolatedWorld || game._inCoopIsolatedWorld ||
      (game.multiplayer?.connected && !game.multiplayer.isHost)) return cannotMove('请由宗主迁机');
  const source = getTile(world, tx, ty);
  const drill = source?.building;
  if (!isCompletedFriendlyBuilding(drill, 'drill') || isMultiTileSubPart(drill, tx, ty)
      || drill.bWidth > 1 || drill.bHeight > 1) return cannotMove('原机已变更');
  if (!game._devGodMode && !game.hasTech?.(BUILDINGS.drill.reqTech)) return cannotMove('需先参悟蒸汽符文');
  if (predictDrillOutputItem(source, world)) return cannotMove('此处仍有矿可采');
  if (drill.readyOutput || drill.production?.readyOutput || drill.production?.activeJob || source.beltItem ||
      drill.hasMat || drill.inputItem || Object.values(drill.production?.inputBins || {}).some(Boolean)) {
    return cannotMove('请先疏通旧线，送走机内余料');
  }
  const end = drillLineEnd(world, source);
  if (!end) return cannotMove('请先将旧出口用单向带接到仓或收料熔炉');
  const dir = direction(drill);
  const outlet = getTile(world, tx + DIR_DX[dir], ty + DIR_DY[dir]);
  const queue = [{ tile: outlet, depth: 0, prev: null }];
  const seen = new Set([outlet]);
  const occupied = new Set([game.player, ...(game.disciples || []), ...(game.beasts || [])]
    .filter(Boolean).map(unit => Math.floor(unit.x / TILE_SIZE) + ',' + Math.floor(unit.y / TILE_SIZE)));
  for (let i = 0; i < queue.length; i++) {
    const prev = queue[i];
    for (let d = 0; d < 4; d++) {
      if (i === 0 && !STORAGE_IDS.has(outlet.building.id) && (d + 2) % 4 === direction(outlet.building)) continue;
      const tile = getTile(world, prev.tile.x - DIR_DX[d], prev.tile.y - DIR_DY[d]);
      if (!tile || seen.has(tile) || tile.beltItem || tile.tilled || tile.buildingPartOf) continue;
      seen.add(tile);
      const cell = tile === source ? { ...tile, building: null } : tile;
      if (tile !== source && !occupied.has(tile.x + ',' + tile.y) && World.canPlaceStructure(cell, 'drill', world)) {
        const ore = predictDrillOutputItem(tile, world);
        if (ore && (!end.smelt || Object.hasOwn(SMELT_MAP, ore))) {
          const belts = [];
          for (let p = prev; p.prev; p = p.prev) belts.push({ tile: p.tile, dir: p.dir });
          const cost = {};
          if (belts.length) for (const [k, v] of Object.entries(BUILDINGS.belt.cost)) cost[k] = v * belts.length;
          const route = [[tile.x, tile.y, d], ...belts.map(b => [b.tile.x, b.tile.y, b.dir])];
          return { ok: true, source, drill, tile, dir: d, belts, ore, cost, dest: end.name,
            signature: JSON.stringify([tx, ty, dir, ore, end.name, route]) };
        }
      }
      if (prev.depth < 16 && World.canPlaceStructure(cell, 'belt', world)) {
        queue.push({ tile, dir: d, depth: prev.depth + 1, prev });
      }
    }
  }
  return cannotMove('十六段内未寻到通路 · 清障或在新矿旁另建枢纽');
}

export function moveDryDrill(game, preview) {
  if (!preview?.ok) return cannotMove('请先勘脉');
  const plan = surveyDryDrill(game, preview.source.x, preview.source.y);
  if (!plan.ok) return plan;
  if (plan.drill !== preview.drill || plan.tile !== preview.tile || plan.signature !== preview.signature) {
    return cannotMove('地形或走线已变，请重新勘脉');
  }
  const { source, drill, tile, dir, belts, cost } = plan;
  const lacking = Object.entries(cost).filter(([k, n]) => (game.inv?.[k] || 0) < n);
  if (lacking.length) return cannotMove(lacking.map(([k, n]) => ITEMS[k].name + '缺' + (n - (game.inv?.[k] || 0))).join(' · '));

  // 同步小事务：先暂置无货的实体并同步空间索引，账本最后扣费。失败只撤销本次铺设，
  // 不调用拆除返料，不克隆钻机、在途物或矿藏。网络通知在成功后发送。
  const world = game.worlds.surface;
  const cells = new Set([source, tile, ...belts.map(b => b.tile)]);
  const before = Array.from(cells, t => [t, t.building, t.bWidth, t.bHeight]);
  const oldDir = drill.dir;
  let paid = false;
  try {
    source.building = null;
    delete source.bWidth;
    delete source.bHeight;
    tile.building = drill;
    drill.dir = dir;
    for (const b of belts) {
      b.tile.building = { id: 'belt', playerBuilt: true, dir: b.dir, hp: BUILDINGS.belt.hp, maxHp: BUILDINGS.belt.hp };
    }
    for (const t of cells) markTileDirty(world, t);
    paid = !belts.length || FarmEconomy.exchangeStock(game, cost).ok;
  } finally {
    if (!paid) {
      drill.dir = oldDir;
      for (const [t, building, w, h] of before) {
        t.building = building;
        if (w != null) t.bWidth = w;
        if (h != null) t.bHeight = h;
        markTileDirty(world, t);
      }
    }
  }
  if (!paid) return cannotMove('仓储核销失败，原线未动');
  reportedDry.delete(drill);
  drill.opStatus = 'idle';
  drill.timer = drill.workProgress = 0;
  for (const t of cells) game.notifyTileMutation?.(t.x, t.y, t, { layer: 'surface' });
  game.addLog?.('钻机迁至（' + tile.x + '，' + tile.y + '），续接符带 ' + belts.length + ' 段。', 'good');
  return plan;
}

// Invoke before removing the anchor. Construction costs stay with the existing
// demolition tool. Clear the physical contents first so a second call is safe.
export function salvageFactoryBuilding(game, tile, world = game?.worlds?.[game.activeLayer || 'surface']) {
  tile = anchorAt(world, tile);
  const b = tile?.building;
  if (!game || !b || b.hostile || b.blueprint || b.isBlueprint) return {};
  const refund = {};
  const add = (item, qty) => {
    if (isCargo(item) && Number.isSafeInteger(qty) && qty > 0) refund[item] = (refund[item] || 0) + qty;
  };
  let lots = [];
  if (b.id==='arrow_turret' && !b.townOwned && CoreRegistry.hasSimulationAuthority(game)) {
    add('ammo',boltCount(b));
    b.boltStock=0;
  } else if (PROCESSORS.has(b.id)) {
    const p = productionFor(b);
    for (const [id, n] of Object.entries(p.inputBins)) add(id, n);
    for (const [id, n] of Object.entries(p.activeJob?.inputs || {})) add(id, n);
    lots = p.activeJob?.lots || [];
    if (p.readyOutput) add(p.readyOutput.item, p.readyOutput.count);
    p.inputBins = {};
    p.activeJob = null;
    b.inputItem = null;
    b.hasMat = false;
    setOutput(b, null);
  } else if (isBelt(b) && tile.beltItem) {
    const cargo = tile.beltItem;
    add(cargo.item, 1);
    tile.beltItem = null;
    if (refund[cargo.item]) creditCargo(game, cargo, 1);
    return refund;
  } else if (b.id === 'drone_hub' && world === game.worlds?.surface) {
    const key = tile.x + ',' + tile.y;
    game.logisticsDrones = (game.logisticsDrones || []).filter(d => {
      if (d?.hubKey !== key) return true;
      settleDrone(game, d, 'drone_salvage');
      return false;
    });
  } else if (['ferment_barrel', 'drying_rack'].includes(b.id) && b.inputItem) {
    add(b.inputItem, b.inputItem === 'rice' ? 2 : 1);
    lots = b._inputLots || [];
    b._inputLots = b.inputItem = null;
  }
  const remaining = { ...refund };
  for (const lot of lots) {
    const { itemId, quality, source, quantity, harvestedDay } = lot;
    if (remaining[itemId] >= quantity && FarmEconomy.recordProduction(game, { itemId, quality, source, quantity, harvestedDay }).ok) {
      remaining[itemId] -= quantity;
    }
  }
  for (const [id, n] of Object.entries(remaining)) _grantItem(game, id, n);
  return refund;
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

function cargoManifest(d) {
  const m = d.manifest || {};
  return {
    item: m.item ?? m.itemId ?? d.carryItem,
    count: m.count ?? m.quantity ?? d.carryCount,
    industrial: m.industrial ?? d.carryIndustrial,
    alreadyCredited: m.alreadyCredited === true || d.carryAlreadyCredited === true || d.alreadyCredited === true,
    deliveryId: m.deliveryId || d.deliveryId,
    batchId: m.batchId ?? d.batchId ?? null,
    quality: m.quality ?? d.quality ?? null,
    harvestedDay: m.harvestedDay ?? d.harvestedDay,
    source: m.source ?? d.source ?? null,
  };
}

function loadCargo(d, m) {
  d.manifest = m;
  d.carryItem = m.item;
  d.carryCount = m.count;
  d.carryIndustrial = m.industrial;
  d.carryAlreadyCredited = m.alreadyCredited;
  d.deliveryId = m.deliveryId;
}

// Normal arrival, cancelled flights, save restoration and hub removal all
// consume the same manifest. harvestOnce has already credited the farm lot.
function settleDrone(game, d, source, armory = null) {
  const m = cargoManifest(d);
  if (!isCargo(m.item) || !Number.isSafeInteger(m.count) || m.count <= 0) return false;
  const id = m.deliveryId || _nextDeliveryId(d.hubKey);
  d.manifest = d.carryItem = d.deliveryId = d.destination = null;
  d.carryCount = 0;
  d.carryIndustrial = d.carryAlreadyCredited = d.alreadyCredited = false;
  if (_ensureSettledDroneSet(game).has(id)) return false;
  _markDroneDeliverySettled(game, id);
  if (!m.alreadyCredited) {
    if (ARMORY_ITEMS.has(m.item) && isCompletedFriendlyBuilding(armory?.building, 'armory')) {
      receiveStorage(game, armory, m, m.count, 'drone_armory');
      return true;
    }
    creditCargo(game, m, m.count);
  }
  recordDelivered(game, m.count, m.item, { industrial: !!m.industrial, source });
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
    const m = cargoManifest(raw);
    if (!isCargo(m.item)) continue;

    const carryCount = Math.floor(Number(m.count) || 0);
    if (!Number.isFinite(carryCount) || carryCount <= 0) continue;
    const safeCount = Math.min(9999, carryCount);

    const parsedHub = _parseHubKey(raw.hubKey)
      || (Number.isInteger(raw.hubTx) && Number.isInteger(raw.hubTy)
        ? { tx: raw.hubTx, ty: raw.hubTy, key: `${raw.hubTx},${raw.hubTy}` }
        : null);
    const hubKey = parsedHub
      ? parsedHub.key
      : String(raw.hubKey || '0,0').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 32) || '0,0';

    const deliveryId = (typeof m.deliveryId === 'string' && m.deliveryId.trim())
      ? m.deliveryId.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 64)
      : 'dlv_' + hubKey + '_' + m.item + '_' + i;

    if (seenIds.has(deliveryId)) continue;
    if (settledSet && settledSet.has(deliveryId)) continue;
    seenIds.add(deliveryId);

    const rawX = Number(raw.x);
    const rawY = Number(raw.y);
    const fallbackX = parsedHub ? parsedHub.tx * TILE_SIZE + 16 : 0;
    const fallbackY = parsedHub ? parsedHub.ty * TILE_SIZE + 16 : 0;
    const x = Number.isFinite(rawX) ? Math.max(-1e7, Math.min(1e7, Math.round(rawX))) : fallbackX;
    const y = Number.isFinite(rawY) ? Math.max(-1e7, Math.min(1e7, Math.round(rawY))) : fallbackY;
    const industrial = typeof m.industrial === 'boolean' ? m.industrial : !CROP_YIELD_SET.has(m.item);
    const safeText = v => typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, 160) : null;
    const entry = { hubKey, x, y };
    if (Number.isSafeInteger(raw.destination?.tx) && Number.isSafeInteger(raw.destination?.ty) && ARMORY_ITEMS.has(m.item)) {
      entry.destination = { tx: raw.destination.tx, ty: raw.destination.ty };
    }
    loadCargo(entry, { item: m.item, count: safeCount, industrial, alreadyCredited: m.alreadyCredited,
      batchId: Number.isSafeInteger(m.batchId) ? m.batchId : safeText(m.batchId),
      harvestedDay: Number.isSafeInteger(m.harvestedDay) ? m.harvestedDay : undefined,
      quality: safeText(m.quality), source: safeText(m.source), deliveryId });
    out.push(entry);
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
    const m = cargoManifest(d);
    if (!isCargo(m.item)) continue;
    const carryCount = Math.floor(Number(m.count) || 0);
    if (!Number.isFinite(carryCount) || carryCount <= 0) continue;

    const parsedHub = _parseHubKey(d.hubKey)
      || (Number.isInteger(d.hubTx) && Number.isInteger(d.hubTy)
        ? { tx: d.hubTx, ty: d.hubTy, key: `${d.hubTx},${d.hubTy}` }
        : null);
    const hubKey = parsedHub ? parsedHub.key : String(d.hubKey || '0,0');
    d.deliveryId = m.deliveryId || _nextDeliveryId(hubKey);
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
        ...entry,
        waitTimer: 0,
        speed: 165,
      });
      restored += 1;
    } else {
      // 枢纽已拆除或超编：一次性安全结算入库并持久化 deliveryId，彻底清除出在途列表绝不二次发货！
      const qty = entry.carryCount;
      if (settleDrone(game, entry, 'drone_salvage')) salvaged += qty;
    }
  }

  return { restored, salvaged };
}

// Runtime identity also distinguishes a demolished and rebuilt machine with
// the same coordinates, type and stock. Pickup reservations never survive load.
const identities = new WeakMap();
let identitySeq = 0;
function identity(obj) {
  if (!obj) return 0;
  if (!identities.has(obj)) identities.set(obj, ++identitySeq);
  return identities.get(obj);
}

function pickupAt(t, kind) {
  if (!t) return null;
  const b = t.building;
  if (kind === 'crop') {
    const c = t.crop;
    if (!c || !(c.stage === 'ripe' || c.growth >= c.maxGrowth) || !CROPS[c.id]) return null;
    const cycleId = t.cycleId || c.cycleId || 1;
    return { kind, expectedItem: CROPS[c.id].yieldItem, expectedCount: Farming.forecastHarvest(t)?.quantity,
      batchId: cycleId, generation: identity(c) };
  }
  if (!isCompletedFriendlyBuilding(b)) return null;
  const belt = kind === 'belt';
  if (belt ? !isBelt(b) : !PROCESSORS.has(b.id)) return null;
  const cargo = belt ? t.beltItem : b.readyOutput;
  if (!isCargo(cargo?.item) || (belt && !(cargo.progress >= 0.92))) return null;
  const count = belt ? cargo.count ?? 1 : cargo.count;
  if (!Number.isSafeInteger(count) || count <= 0) return null;
  return { kind, expectedItem: cargo.item, expectedCount: count, batchId: cargo.batchId ?? identity(cargo),
    generation: identity(b), buildingGeneration: b.generation ?? b.buildingGeneration, buildingId: b.id };
}

function collectReservation(game, world, drone) {
  const r = drone.targetTile;
  if (!r) return false;
  if (r.kind==='salvage') {
    const cargo=liftGroundGoods(game,r,factoryRoom(game));
    if (!cargo) return false;
    loadCargo(drone,{...cargo,deliveryId:_nextDeliveryId(drone.hubKey)});
    return true;
  }
  const t = getTile(world, r.tx, r.ty);
  const now = pickupAt(t, r.kind);
  if (!now || now.expectedItem !== r.expectedItem || now.expectedCount !== r.expectedCount ||
      now.batchId !== r.batchId || now.generation !== r.generation ||
      now.buildingGeneration !== r.buildingGeneration || now.buildingId !== r.buildingId) return false;
  const manifest = { item: r.expectedItem, count: r.expectedCount, batchId: r.batchId, source: r.kind,
    industrial: r.kind !== 'crop', alreadyCredited: false, deliveryId: _nextDeliveryId(drone.hubKey) };
  if (r.kind === 'crop') {
    const harvest = Farming.harvestOnce(game, t.x + ',' + t.y, r.batchId, 'drone:' + drone.id,
      { room: game.coreOverhaul ? storageRoom(game) : Infinity });
    if (!harvest?.ok) return false;
    Object.assign(manifest, { item: harvest.itemId, count: harvest.quantity,
      batchId: harvest.batchId, quality: harvest.quality, harvestedDay: harvest.harvestedDay, alreadyCredited: true });
    syncCropIndexForTile(world, t);
    recordItemFlow(game, manifest.item, manifest.count, 'prod');
  } else {
    if (r.kind === 'belt') {
      manifest.quality = t.beltItem.quality;
      manifest.harvestedDay = t.beltItem.harvestedDay;
      manifest.source = t.beltItem.source || 'belt';
      t.beltItem = null;
    } else {
      setOutput(t.building, null);
      t.building.opStatus = 'idle';
    }
    noteHandoff(game, t.building, manifest.count);
  }
  loadCargo(drone, manifest);
  return true;
}

function reconcileDrones(game, hubs) {
  const byKey = new Map();
  for (const hub of hubs) byKey.set(hub.x + ',' + hub.y, { hub, slots: [null, null] });
  const kept = [];
  for (const d of game.logisticsDrones || []) {
    if (!d) continue;
    const entry = byKey.get(d.hubKey);
    if (entry?.slots.includes(d)) continue;
    const slot = d.id === 'drone_' + d.hubKey + '_1' ? 1 : 0;
    const free = entry && !entry.slots[slot] ? slot : entry?.slots.indexOf(null);
    if (!entry || free < 0 || (d.hubGeneration && d.hubGeneration !== identity(entry.hub.building))) {
      settleDrone(game, d, 'drone_salvage');
      continue;
    }
    entry.slots[free] = d;
    d.hubGeneration = identity(entry.hub.building);
    d.id = 'drone_' + d.hubKey + '_' + free;
    kept.push(d);
  }
  for (const [key, { hub, slots }] of byKey) {
    const hubX = (hub.x + 0.5) * TILE_SIZE, hubY = (hub.y + 0.5) * TILE_SIZE;
    for (let slot = 0; slot < 2; slot++) {
      if (slots[slot]) continue;
      kept.push({ id: 'drone_' + key + '_' + slot, hubKey: key, hubTx: hub.x, hubTy: hub.y,
        hubGeneration: identity(hub.building), hubX, hubY, x: hubX + (slot ? 10 : -10), y: hubY - 8,
        vx: 0, vy: 0, state: 'idle', targetX: hubX, targetY: hubY, targetTile: null,
        carryItem: null, carryCount: 0, carryIndustrial: false, deliveryId: null,
        waitTimer: 0.4 + slot * 0.6, speed: 165 });
    }
  }
  game.logisticsDrones = kept;
}

function updateLogisticsDrones(game, world, droneHubs, powerRatio, dt, armories) {
  if (!droneHubs.length && !game.logisticsDrones?.length) {
    game.logisticsDrones ??= [];
    return;
  }
  reconcileDrones(game, droneHubs);
  const flySpeed = 165 * (0.55 + 0.45 * powerRatio);
  const reserved = new Set();
  for (const d of game.logisticsDrones) {
    if (d.state === 'to_pickup' && d.targetTile) reserved.add(d.targetTile.tx + ',' + d.targetTile.ty);
  }

  // At most one scan of the loaded indices per dispatch step, shared by
  // all hubs. Rotate pickup classes so a busy field cannot starve machines.
  let pools;
  function findJob(d) {
    if (!pools) {
      pools = [[], [], [], recoveryGroundJobs(game)];
      forEachCropTile(world, t => {
        if (t.crop && (t.crop.stage === 'ripe' || t.crop.growth >= t.crop.maxGrowth)) pools[0].push(t);
      });
      forEachBuildingTile(world, t => {
        if (isBelt(t.building) && t.beltItem?.progress >= 0.92) pools[1].push(t);
        else if (t.building.readyOutput) pools[2].push(t);
      });
    }
    for (let off = 0; off < pools.length; off++) {
      const i = ((d.nextKind || 0) + off) % pools.length;
      let best = null, distance = Infinity;
      for (const t of pools[i]) {
        const dx = t.x - d.hubTx, dy = t.y - d.hubTy;
        if (Math.abs(dx) > 22 || Math.abs(dy) > 22 || dx * dx + dy * dy >= distance || reserved.has(t.x + ',' + t.y)) continue;
        if (t.drop && (dx*dx+dy*dy>RECOVERY_TILES**2 || !factoryRoom(game))) continue;
        const info = t.drop
          ? {kind:'salvage',drop:t.drop,expectedItem:t.drop.itemId,expectedCount:t.drop.qty}
          : pickupAt(t, ['crop', 'belt', 'machine'][i]);
        if (!info) continue;
        distance = dx * dx + dy * dy;
        best = { tx: t.x, ty: t.y, ...info };
      }
      if (best) {
        d.nextKind = (i + 1) % pools.length;
        reserved.add(best.tx + ',' + best.ty);
        return best;
      }
    }
    return null;
  }

  for (const d of game.logisticsDrones) {
    if ((d.manifest || d.carryItem) && d.state !== 'to_hub') d.state = 'to_hub';
    if (powerRatio < 0.25 || !canIndustrialRun(game)) {
      d.vx = d.vy = 0;
      continue;
    }
    if (d.state === 'workshop') {
      flyWorkshopTrip(game,d,flySpeed,dt);
      continue;
    }
    if (d.state === 'idle') {
      d.waitTimer -= dt;
      const angle = (game.elapsed || 0) * 2.2 + (d.id.endsWith('_0') ? 0 : Math.PI);
      d.x += (d.hubX + Math.cos(angle) * 14 - d.x) * Math.min(1, dt * 4);
      d.y += (d.hubY - 10 + Math.sin(angle) * 6 - d.y) * Math.min(1, dt * 4);
      if (d.waitTimer <= 0) {
        const job = findJob(d);
        if (!job) { d.waitTimer = 1; continue; }
        d.targetTile = job;
        d.targetX = (job.tx + 0.5) * TILE_SIZE;
        d.targetY = (job.ty + 0.5) * TILE_SIZE;
        d.state = 'to_pickup';
      }
      continue;
    }
    const pickup = d.state === 'to_pickup';
    let armory = null;
    if (!pickup) {
      if (d.destination) armory = getTile(world, d.destination.tx, d.destination.ty);
      if (!isCompletedFriendlyBuilding(armory?.building, 'armory')) {
        d.destination = armory = null;
        if (ARMORY_ITEMS.has(d.carryItem)) {
          let best = Infinity;
          for (const t of armories) {
            const distance = Math.hypot(t.x - d.hubTx, t.y - d.hubTy);
            if (distance <= 22 && distance < best) { armory = t; best = distance; }
          }
          if (armory) d.destination = { tx: armory.x, ty: armory.y };
        }
      }
      d.targetX = armory ? (armory.x + 0.5) * TILE_SIZE : d.hubX;
      d.targetY = armory ? (armory.y + 0.5) * TILE_SIZE : d.hubY;
    }
    const dx = d.targetX - d.x, dy = d.targetY - d.y;
    const dist = Math.hypot(dx, dy);
    if (dist > Math.max(12, flySpeed * dt)) {
      d.vx = dx / dist * flySpeed;
      d.vy = dy / dist * flySpeed;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      continue;
    }
    d.x = d.targetX;
    d.y = d.targetY;
    d.vx = d.vy = 0;
    if (pickup) {
      const got = collectReservation(game, world, d);
      d.targetTile = null;
      d.state = got ? 'to_hub' : 'idle';
      d.waitTimer = 0.6;
    } else {
      const qty = d.carryCount;
      const manifest = cargoManifest(d);
      if (!manifest.alreadyCredited && manifest.count > factoryRoom(game)) {
        // 保留舱单和交付编号，下帧有空位再卸货。
        d.state = 'to_hub';
        continue;
      }
      const salvaged=manifest.source==='salvage';
      if (settleDrone(game,d,salvaged ? 'drone_salvage' : d.carryIndustrial ? 'drone_industry' : 'drone_crop',armory)) {
        if (salvaged && game.coreOverhaul?.stats) {
          const stats=game.coreOverhaul.stats;
          stats.recoveredCargo=(stats.recoveredCargo || 0)+qty;
        }
        const hub = getTile(world, d.hubTx, d.hubTy)?.building;
        if (hub) noteHandoff(game, hub, qty);
        if (!armory && game.activeLayer === 'surface') game.spawnFloat?.(d.x, d.y - 12, '灵机入库 +' + qty, '#38f9d7');
      }
      d.state = armory ? 'to_hub' : 'idle';
      d.targetTile = null;
      d.waitTimer = 0.35;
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
    icon: '工',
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
    icon: '枪',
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
    icon: '能',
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
    if (typeof game.isUnlocked === 'function' && !canUseFactory(game)) {
      game.toast?.(`尚未解锁天工产线权限，暂不可铺设【${stamp.name}】！`, 'warn');
      return { ok: false, reason: '尚未解锁工业产线权限' };
    }
    if (stamp.reqTech && typeof game.hasTech === 'function' && !game.hasTech(stamp.reqTech)) {
      game.toast?.(`【${stamp.name}】需先研究前置科技！`, 'warn');
      return { ok: false, reason: `尚未研究前置科技（${stamp.name}）` };
    }
    for (const it of stamp.items) {
      const bDef = BUILDINGS[it.id];
      if (!bDef) continue;
      if (bDef.minUnlock && typeof game.isUnlocked === 'function' && !game.isUnlocked(bDef.minUnlock)) {
        game.toast?.(`【${stamp.name}】含尚未解锁建筑（${bDef.name}），请先推进宗门历程！`, 'warn');
        return { ok: false, reason: `尚未解锁建筑权限（${bDef.name}）` };
      }
      if (bDef.reqTech && typeof game.hasTech === 'function' && !game.hasTech(bDef.reqTech)) {
        game.toast?.(`【${stamp.name}】需先研究前置科技（${bDef.name}）！`, 'warn');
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
      const ore = predictDrillOutputItem(tile, world);
      const expected = stamp.items.find(cell => cell.id === 'assembler');
      if (!isValidDrillVein(tile, world) || !isSmeltableDrillVein(tile, world) ||
          (stampId === 'stamp_iron_line' && SMELT_MAP[ore] !== 'iron') ||
          (expected && SMELT_MAP[ore] !== getAssemblerRecipe(expected.recipeIdx).inItem)) {
        game.toast?.('此产线需要与冶炼配方匹配的有效矿脉。', 'warn');
        return { ok: false, reason: '钻机矿种与产线不匹配' };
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
        playerBuilt: true,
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
  game.toast?.(`一键铺设【${stamp.name}】成功！${modeHint}`, 'good');
  game.addLog?.(`天工速建：一键铺设【${stamp.name}】(${placed} 座设施)${modeHint}`, 'good');
  return { ok: true, placed, blueprints, stamp };
}
