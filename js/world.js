// 无限 16×16 区块流式世界引擎：表世界无限生态 + 多格可入室旧世建筑 + 山海奇观 + 地下古墓地宫 + 深空/封闭要塞攻城地图
import { MAP_W, MAP_H, TILE_SIZE, BIOMES, BUILDINGS, resolveMineableVeinOutput, getBuildingFootprint } from './config.js';
import * as Landmarks from './landmarks.js';
import * as SiegeOrders from './siegeOrders.js';
import { SEAM_VERSION, veinAt } from './cavernGeology.js';

export const CHUNK_SIZE = 16;

function hash2d(x, y, seed) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise(x, y, scale, seed) {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx), y0 = Math.floor(sy);
  const fx = sx - x0, fy = sy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2d(x0, y0, seed);
  const b = hash2d(x0 + 1, y0, seed);
  const c = hash2d(x0, y0 + 1, seed);
  const d = hash2d(x0 + 1, y0 + 1, seed);
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

// 2D 分形脊线噪声（Ridge Noise）：构筑厚重连绵的自然山脊与峡谷格局，杜绝散点碎石感
function ridgeNoise(x, y, scale, seed) {
  const n1 = 1 - Math.abs(valueNoise(x, y, scale, seed) * 2 - 1);
  const n2 = 1 - Math.abs(valueNoise(x, y, scale * 0.46, seed + 701) * 2 - 1);
  return n1 * n1 * 0.70 + n2 * n2 * 0.30;
}

export const VALID_ROCK_TYPES = new Set([
  'granite', 'slate', 'marble',
  'iron_seam', 'copper_seam', 'coal_seam', 'crystal_seam',
]);

export const ORE_SEAM_ROCK_TYPES = new Set([
  'iron_seam', 'copper_seam', 'coal_seam', 'crystal_seam',
]);

export const MOUNTAIN_ROCK_SPECS = Object.freeze({
  granite:      { hp: 140, reserves: 5, name: '花岗山岩' },
  slate:        { hp: 120, reserves: 4, name: '青玄山岩' },
  marble:       { hp: 155, reserves: 5, name: '苍白玉岩' },
  iron_seam:    { hp: 175, reserves: 5, name: '玄铁岩脉' },
  copper_seam:  { hp: 165, reserves: 5, name: '赤铜岩脉' },
  coal_seam:    { hp: 150, reserves: 5, name: '灵炭矿脉' },
  crystal_seam: { hp: 200, reserves: 4, name: '灵晶岩脉' },
});

const CORE_LANDMARK_PREFS = [
  [-9, -9], [-16, 8], [8, 6], [19, -9], [-6, -21], [-22, -4], [6, 22],
];

export const TERRAFORMED_TERRAINS = Object.freeze([
  'glassed_crater',
  'reclaimed_land',
  'spirit_rift',
]);

export const VALID_TERRAINS = new Set([
  'grass', 'bamboo', 'sand', 'snow', 'tundra', 'mountain', 'water', 'dirt',
  'stone', 'stone_floor', 'siege_stone', 'cave_stone', 'cavern', 'cursed',
  'ruins_plain', 'ruin_floor', 'ruin_wall', 'courtyard', 'lava_moat',
  'poison_moat', 'void_space', 'space_deck',
  'glassed_crater', 'reclaimed_land', 'spirit_rift',
  'rich_loam', 'jungle_moss', 'swamp_mud', 'savanna', 'desert_sand',
  'red_sandstone', 'taiga_floor', 'glacier_ice', 'volcanic_ash', 'beach_sand',
  'meadow', 'forest_floor', 'deep_water', 'red_canyon', 'fungus_floor',
  'lava', 'basalt', 'magma_tile', 'stone_path', 'path', 'ruins',
]);

const BLOCKED_STRUCTURE_GROUNDS = new Set([
  'water', 'lava_moat', 'poison_moat', 'void_space', 'ruin_wall',
]);

const ROCK_CONFLICT_GROUNDS = new Set([
  'cave_stone', 'water', 'ruin_wall', 'ruin_floor',
  'glassed_crater', 'reclaimed_land', 'spirit_rift',
]);

let _externalDrillVeinValidator = null;

/** 允许 factory.js 注册唯一权威钻机矿脉判定函数，彻底消除 world/factory/blueprints 三套规则分歧 (#17) */
export function registerDrillVeinValidator(fn) {
  _externalDrillVeinValidator = typeof fn === 'function' ? fn : null;
}

function _isValidRockDrillReserves(rock) {
  if (!rock || typeof rock !== 'object') return false;
  if (rock.drillReserves === undefined) return true;
  return typeof rock.drillReserves === 'number' && Number.isSafeInteger(rock.drillReserves) && rock.drillReserves > 0;
}

// v3.0 多格巨构 / 3×3 星舰坠骸保留占位权威判定
export function hasReservedFootprint(tile) {
  const fp = tile?.megaFootprint;
  if (!fp || typeof fp !== 'object' || Array.isArray(fp)) return false;
  return typeof fp.id === 'string' && fp.id.length > 0;
}

// MT-07 唯一权威山体判定源：仅以 tile.rock 为准（严禁脱离 tile.rock 孤立判定）
export function hasMountainRock(tile) {
  if (!tile || !tile.rock || typeof tile.rock !== 'object' || Array.isArray(tile.rock)) return false;
  if (typeof tile.rock.type !== 'string' || !VALID_ROCK_TYPES.has(tile.rock.type)) return false;
  if (tile.rock.hp !== undefined && (typeof tile.rock.hp !== 'number' || !Number.isFinite(tile.rock.hp) || tile.rock.hp <= 0)) {
    return false;
  }
  return true;
}

// v3.2.2/v3.2.3 检查目标格四邻是否存在有效未枯竭山体矿脉（玄铁/赤铜/灵炭/灵晶岩脉，跳过非法/耗尽 drillReserves）
export function hasAdjacentMountainOreSeam(world, tx, ty) {
  if (!world || !Number.isFinite(tx) || !Number.isFinite(ty)) return false;
  const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  for (let i = 0; i < dirs.length; i++) {
    const adj = getTile(world, tx + dirs[i][0], ty + dirs[i][1], false);
    if (adj && hasMountainRock(adj) && ORE_SEAM_ROCK_TYPES.has(adj.rock.type) && _isValidRockDrillReserves(adj.rock)) {
      return true;
    }
  }
  return false;
}

// MT-07 权威清岩函数：原子清除 tile.rock 与 isMountainRock 兼容占位，并记录已掘矿脉类型供山腹深层钻机衔接！
export function clearMountainRock(tile) {
  if (!tile || typeof tile !== 'object') return false;
  const had = Boolean(tile.rock || tile.resource?.isMountainRock);
  if (tile.rock && typeof tile.rock.type === 'string' && ORE_SEAM_ROCK_TYPES.has(tile.rock.type)) {
    tile.minedRockType = tile.rock.type;
  }
  tile.rock = null;
  tile.artificialRock = false;
  if (tile.resource && tile.resource.isMountainRock) {
    tile.resource = null;
  }
  return had;
}

// v3.3.1 真多格建筑尺寸权威查询（兼容建筑 ID 字符串与配置对象，默认 1×1）
export function getBuildingSize(bIdOrDef) {
  if (typeof bIdOrDef === 'string') {
    if (typeof getBuildingFootprint === 'function') {
      const fp = getBuildingFootprint(bIdOrDef);
      if (fp && Number.isInteger(fp.w) && fp.w > 0 && Number.isInteger(fp.h) && fp.h > 0) {
        return { w: Math.min(8, fp.w), h: Math.min(8, fp.h) };
      }
    }
    const def = Object.hasOwn(BUILDINGS, bIdOrDef) ? BUILDINGS[bIdOrDef] : null;
    const w = Number.isInteger(def?.sizeW) && def.sizeW > 0 ? Math.min(8, def.sizeW) : 1;
    const h = Number.isInteger(def?.sizeH) && def.sizeH > 0 ? Math.min(8, def.sizeH) : 1;
    return { w, h };
  }
  if (bIdOrDef && typeof bIdOrDef === 'object') {
    const rawW = Number(bIdOrDef.bWidth ?? bIdOrDef.sizeW ?? bIdOrDef.width ?? 1);
    const rawH = Number(bIdOrDef.bHeight ?? bIdOrDef.sizeH ?? bIdOrDef.height ?? 1);
    const w = Number.isFinite(rawW) && rawW >= 1 ? Math.min(8, Math.floor(rawW)) : 1;
    const h = Number.isFinite(rawH) && rawH >= 1 ? Math.min(8, Math.floor(rawH)) : 1;
    return { w, h };
  }
  return { w: 1, h: 1 };
}

// v3.3.1 检查地块是否为多格建筑的副占位格（buildingPartOf: { ox, oy, id }）
export function hasBuildingPart(tile) {
  const p = tile?.buildingPartOf;
  if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
  return (
    typeof p.ox === 'number' && Number.isSafeInteger(p.ox) &&
    typeof p.oy === 'number' && Number.isSafeInteger(p.oy) &&
    typeof p.id === 'string' && p.id.length > 0 && p.id.length <= 80
  );
}

// v3.3.1 由任意建筑格（主锚点或副占位格）反查主锚点地块
export function getBuildingAnchorTile(world, tileOrTx, maybeTy) {
  const tile = (typeof tileOrTx === 'number' && typeof maybeTy === 'number')
    ? getTile(world, tileOrTx, maybeTy, false)
    : tileOrTx;
  if (!tile || typeof tile !== 'object') return null;
  if (tile.building) return tile;
  if (hasBuildingPart(tile) && world) {
    const anchor = getTile(world, tile.buildingPartOf.ox, tile.buildingPartOf.oy, false);
    if (anchor?.building) return anchor;
  }
  return null;
}

// MT-07 & v3.3.1 权威单格/多格建筑准入单源判定（完整校验 BUILDINGS[bId] 的 sizeW × sizeH 占地，#17 钻机规则统一委托 Factory.isValidDrillVein）
function _canPlaceSingleStructureCell(tile, buildingId, world = null) {
  if (!tile || typeof tile !== 'object' || tile.cityHouse === true) return false;
  if (hasMountainRock(tile)) return false;
  if (hasReservedFootprint(tile)) return false;
  if (BLOCKED_STRUCTURE_GROUNDS.has(tile.ground) || tile.ruin || tile.building || hasBuildingPart(tile) || tile.crop) {
    return false;
  }
  if (buildingId === 'drill') {
    if (typeof _externalDrillVeinValidator === 'function') {
      return Boolean(_externalDrillVeinValidator(tile, world));
    }
    if (tile.resource) {
      if (tile.resource.isMountainRock) return false;
      return typeof resolveMineableVeinOutput === 'function'
        ? resolveMineableVeinOutput(tile.resource) !== null
        : false;
    }
    if (tile.ground === 'cave_stone') return true;
    if (world && Number.isFinite(tile.x) && Number.isFinite(tile.y)) {
      return hasAdjacentMountainOreSeam(world, tile.x, tile.y);
    }
    return false;
  }
  if (tile.resource) return false;
  return true;
}

export function isSurfaceOnlyIndustry(buildingId) {
  const def = BUILDINGS[buildingId];
  return def?.cat === 'factory' || def?.isArmory === true || buildingId === 'warehouse_grand';
}

function allowsBuildingLayer(world, buildingId) {
  return (world?.layerType || world?.layer || 'surface') === 'surface' || !isSurfaceOnlyIndustry(buildingId);
}

export function canPlaceStructure(tile, buildingId, world = null) {
  if (!tile || typeof tile !== 'object') return false;
  if (!allowsBuildingLayer(world, buildingId)) return false;
  const { w, h } = getBuildingSize(buildingId);
  if (w === 1 && h === 1) {
    return _canPlaceSingleStructureCell(tile, buildingId, world);
  }
  if (!_canPlaceSingleStructureCell(tile, buildingId, world)) return false;
  if (!world || typeof tile.x !== 'number' || !Number.isSafeInteger(tile.x) || typeof tile.y !== 'number' || !Number.isSafeInteger(tile.y)) {
    return false;
  }
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = tile.x + dx;
      const ny = tile.y + dy;
      if (!world.isInfinite && (nx < 0 || ny < 0 || nx >= world.width || ny >= world.height)) {
        return false;
      }
      const cell = getTile(world, nx, ny, true);
      if (!_canPlaceSingleStructureCell(cell, buildingId, world)) {
        return false;
      }
    }
  }
  return true;
}

const _MULTI_TILE_CTRL_KEYS = new Set(['force', 'skipRecompute', 'extra', 'sizeW', 'sizeH']);

// v3.3.1 真多格建筑落盘：主格存 building (含 bWidth/bHeight) 与 bWidth/bHeight，其余占地格存 buildingPartOf: { ox, oy, id }
export function placeMultiTileBuilding(world, tx, ty, bId, opts = {}) {
  if (!world || typeof world !== 'object') return { ok: false, reason: 'no_world', tiles: [] };
  const ox = Math.floor(Number(tx));
  const oy = Math.floor(Number(ty));
  if (!Number.isSafeInteger(ox) || !Number.isSafeInteger(oy)) {
    return { ok: false, reason: 'invalid_coords', tiles: [] };
  }
  if (typeof bId !== 'string' || !bId) {
    return { ok: false, reason: 'invalid_building_id', tiles: [] };
  }
  if (!allowsBuildingLayer(world, bId)) return { ok: false, reason: 'surface_only', tiles: [] };

  const def = Object.hasOwn(BUILDINGS, bId) ? BUILDINGS[bId] : null;
  const defaultSize = getBuildingSize(bId);
  const rawW = Number(opts?.bWidth ?? opts?.sizeW ?? defaultSize.w);
  const rawH = Number(opts?.bHeight ?? opts?.sizeH ?? defaultSize.h);
  const w = Number.isInteger(rawW) && rawW >= 1 ? Math.min(8, rawW) : defaultSize.w;
  const h = Number.isInteger(rawH) && rawH >= 1 ? Math.min(8, rawH) : defaultSize.h;

  if (!world.isInfinite && (ox < 0 || oy < 0 || ox + w > world.width || oy + h > world.height)) {
    return { ok: false, reason: 'out_of_bounds', tiles: [] };
  }

  const anchor = getTile(world, ox, oy, true);
  if (!anchor) return { ok: false, reason: 'tile_unavailable', tiles: [] };

  const force = opts?.force === true;
  if (!force) {
    if (w === defaultSize.w && h === defaultSize.h) {
      if (!canPlaceStructure(anchor, bId, world)) {
        return { ok: false, reason: 'cannot_place', tiles: [] };
      }
    } else {
      for (let dy = 0; dy < h; dy++) {
        for (let dx = 0; dx < w; dx++) {
          const cell = getTile(world, ox + dx, oy + dy, true);
          if (!_canPlaceSingleStructureCell(cell, bId, world)) {
            return { ok: false, reason: 'cannot_place', tiles: [] };
          }
        }
      }
    }
  } else {
    // 强制落盘（如世界生成预设）：先干净清除占地内既有旧建筑与障碍
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const cell = getTile(world, ox + dx, oy + dy, true);
        if (!cell) continue;
        if (cell.building || hasBuildingPart(cell)) {
          removeMultiTileBuilding(world, ox + dx, oy + dy, { skipRecompute: true });
        }
        clearMountainRock(cell);
        cell.resource = null;
        cell.ruin = null;
        cell.crop = null;
      }
    }
  }

  const rawDir = Number(opts?.dir ?? 1);
  const dir = Number.isFinite(rawDir) ? (((Math.trunc(rawDir) % 4) + 4) % 4) : 1;
  const maxHp = Number.isFinite(Number(opts?.maxHp ?? opts?.hp))
    ? Math.max(1, Math.round(Number(opts?.maxHp ?? opts?.hp)))
    : Math.max(1, Math.round(Number(def?.hp) || 200));
  const hp = Number.isFinite(Number(opts?.hp)) ? Math.max(1, Math.round(Number(opts.hp))) : maxHp;

  const buildingObj = {};
  if (opts?.extra && typeof opts.extra === 'object') {
    for (const [k, v] of Object.entries(opts.extra)) {
      if (k !== '__proto__' && k !== 'constructor' && k !== 'prototype') buildingObj[k] = v;
    }
  }
  if (opts && typeof opts === 'object') {
    for (const [k, v] of Object.entries(opts)) {
      if (_MULTI_TILE_CTRL_KEYS.has(k) || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (v !== undefined) buildingObj[k] = v;
    }
  }
  buildingObj.id = bId;
  buildingObj.dir = dir;
  buildingObj.hp = hp;
  buildingObj.maxHp = maxHp;
  buildingObj.bWidth = w;
  buildingObj.bHeight = h;

  const occupiedTiles = [];
  world._suppressMultiBlockAutoRecompute = (world._suppressMultiBlockAutoRecompute || 0) + 1;
  try {
    anchor.building = buildingObj;
    anchor.bWidth = w;
    anchor.bHeight = h;
    anchor.buildingPartOf = null;
    markTileDirty(world, anchor);
    syncBuildingIndexForTile(world, anchor);
    occupiedTiles.push(anchor);

    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (dx === 0 && dy === 0) continue;
        const cell = getTile(world, ox + dx, oy + dy, true);
        if (!cell) continue;
        cell.building = null;
        delete cell.bWidth;
        delete cell.bHeight;
        cell.buildingPartOf = { ox, oy, id: bId };
        markTileDirty(world, cell);
        syncBuildingIndexForTile(world, cell);
        occupiedTiles.push(cell);
      }
    }
  } finally {
    world._suppressMultiBlockAutoRecompute = Math.max(0, (world._suppressMultiBlockAutoRecompute || 1) - 1);
  }

  let multiBlockUpdate = null;
  if (!opts?.skipRecompute && (world._multiBlockDirty || isMultiBlockRelevantBuildingId(bId))) {
    multiBlockUpdate = recomputeMultiBlockStructures(world);
  }

  return {
    ok: true,
    id: bId,
    ox,
    oy,
    bWidth: w,
    bHeight: h,
    anchor,
    building: buildingObj,
    tiles: occupiedTiles,
    multiBlockUpdate,
  };
}

// v3.3.1 真多格建筑拆除：点击主锚点或任意副占位格，均完整清理全部 sizeW × sizeH 占地并更新房间/大阵！
export function removeMultiTileBuilding(world, tx, ty, opts = {}) {
  if (!world || typeof world !== 'object') return { ok: false, id: null, building: null, tiles: [] };
  const ix = Math.floor(Number(tx));
  const iy = Math.floor(Number(ty));
  if (!Number.isSafeInteger(ix) || !Number.isSafeInteger(iy)) {
    return { ok: false, id: null, building: null, tiles: [] };
  }
  const tile = getTile(world, ix, iy, false);
  if (!tile) return { ok: false, id: null, building: null, tiles: [] };

  let ox = ix;
  let oy = iy;
  let anchor = null;
  if (tile.building) {
    anchor = tile;
  } else if (hasBuildingPart(tile)) {
    ox = tile.buildingPartOf.ox;
    oy = tile.buildingPartOf.oy;
    anchor = getTile(world, ox, oy, false);
  } else {
    return { ok: false, id: null, building: null, tiles: [] };
  }

  const removedBuilding = anchor?.building ? { ...anchor.building } : null;
  const removedId = removedBuilding?.id || tile.buildingPartOf?.id || null;
  const defSize = removedId ? getBuildingSize(removedId) : { w: 1, h: 1 };
  const rawW = Number(anchor?.building?.bWidth ?? anchor?.bWidth ?? defSize.w);
  const rawH = Number(anchor?.building?.bHeight ?? anchor?.bHeight ?? defSize.h);
  const w = Number.isInteger(rawW) && rawW >= 1 ? Math.min(8, rawW) : defSize.w;
  const h = Number.isInteger(rawH) && rawH >= 1 ? Math.min(8, rawH) : defSize.h;

  const clearedTiles = [];
  const clearedKeys = new Set();

  const clearCell = (cell) => {
    if (!cell) return;
    const key = `${cell.x},${cell.y}`;
    if (clearedKeys.has(key)) return;
    clearedKeys.add(key);
    cell.building = null;
    cell.beltItem = null;
    cell.buildingPartOf = null;
    delete cell.bWidth;
    delete cell.bHeight;
    markTileDirty(world, cell);
    syncBuildingIndexForTile(world, cell);
    clearedTiles.push(cell);
  };

  world._suppressMultiBlockAutoRecompute = (world._suppressMultiBlockAutoRecompute || 0) + 1;
  try {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const cell = getTile(world, ox + dx, oy + dy, false);
        if (!cell) continue;
        if (dx === 0 && dy === 0) {
          clearCell(cell);
        } else if (
          hasBuildingPart(cell) &&
          cell.buildingPartOf.ox === ox &&
          cell.buildingPartOf.oy === oy
        ) {
          clearCell(cell);
        } else if (!cell.building && !hasBuildingPart(cell)) {
          // 已空白的格不误伤其他建筑
        }
      }
    }
    // 兜底：若目标格为孤立副格，确保其被彻底清零
    if (!clearedKeys.has(`${tile.x},${tile.y}`) && hasBuildingPart(tile) && tile.buildingPartOf.ox === ox && tile.buildingPartOf.oy === oy) {
      clearCell(tile);
    }
  } finally {
    world._suppressMultiBlockAutoRecompute = Math.max(0, (world._suppressMultiBlockAutoRecompute || 1) - 1);
  }

  let multiBlockUpdate = null;
  if (!opts?.skipRecompute && (world._multiBlockDirty || isMultiBlockRelevantBuildingId(removedId) || world.multiBlockRooms?.length || world.spiritArrays?.length)) {
    multiBlockUpdate = recomputeMultiBlockStructures(world);
  }

  return {
    ok: clearedTiles.length > 0,
    id: removedId,
    ox,
    oy,
    bWidth: w,
    bHeight: h,
    building: removedBuilding,
    tiles: clearedTiles,
    multiBlockUpdate,
  };
}

// =============================================================================
// v3.3.1 手动围墙自由成房 & 封闭灵兽牧场 & 四柱聚灵大阵自动检测引擎
// 仅在建造/拆除墙门/围栏/阵柱/家具与读档时触发，单次洪泛严格上限 160 格，每帧 0 开销！
// =============================================================================
export const MAX_ROOM_FLOOD_TILES = 160;
const MIN_ROOM_INTERIOR_AREA = 4;
const MIN_ROOM_SPAN = 2;
const MAX_ROOM_SPAN = 12;

const EXTRA_WALL_IDS = new Set([
  'brick_wall', 'wood_wall', 'stone_wall', 'jade_wall', 'iron_wall', 'spirit_wall',
]);
const EXTRA_DOOR_IDS = new Set([
  'auto_door', 'wood_gate', 'iron_gate', 'jade_gate', 'spirit_gate', 'wood_door', 'iron_door',
]);
const EXTRA_FENCE_IDS = new Set([
  'wood_fence', 'stone_fence', 'iron_fence', 'jade_fence',
]);
const EXTRA_BED_IDS = new Set([
  'bed_house', 'med_bed', 'spirit_bed', 'bed',
]);
const EXTRA_BEDROOM_LIGHT_IDS = new Set([
  'spirit_lamp', 'campfire', 'lantern',
]);
const EXTRA_WORKSHOP_IDS = new Set([
  'alchemy_stove', 'alchemy_hall', 'furnace', 'resonance_furnace', 'assembler',
  'workbench', 'forge', 'smith_forge', 'artisan_keg',
]);
const EXTRA_STORAGE_IDS = new Set([
  'grand_warehouse', 'collector', 'warehouse', 'storage_chest', 'shelf', 'drone_hub',
]);
const EXTRA_PASTURE_IDS = new Set([
  'feeding_trough', 'beast_pen',
]);

function _isWallBuildingId(id) {
  if (typeof id !== 'string' || !id || id === 'ruin_wall') return false;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  if (def?.hostileOnly) return false;
  if (def?.isWall === true) return true;
  if (EXTRA_WALL_IDS.has(id)) return true;
  return id.endsWith('_wall');
}

function _isDoorBuildingId(id) {
  if (typeof id !== 'string' || !id || id === 'fortress_gate') return false;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  if (def?.hostileOnly) return false;
  if (def?.isDoor === true || def?.blocksHostileOnly === true) return true;
  if (EXTRA_DOOR_IDS.has(id)) return true;
  return id.endsWith('_gate') || id.endsWith('_door');
}

function _isFenceBuildingId(id) {
  if (typeof id !== 'string' || !id) return false;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  if (def?.hostileOnly) return false;
  if (def?.isFence === true) return true;
  if (EXTRA_FENCE_IDS.has(id)) return true;
  return id.endsWith('_fence');
}

function _isArrayPillarId(id) {
  if (typeof id !== 'string' || !id) return false;
  if (id === 'array_pillar') return true;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  return def?.isArrayPillar === true;
}

function _isWorkshopFurnitureId(id) {
  if (typeof id !== 'string' || !id) return false;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  if (def?.isWorkshopStation === true) return true;
  return EXTRA_WORKSHOP_IDS.has(id);
}

function _isRealBedFurnitureId(id) {
  if (typeof id !== 'string' || !id) return false;
  return EXTRA_BED_IDS.has(id);
}

function _isBedroomLightFurnitureId(id) {
  if (typeof id !== 'string' || !id) return false;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  if (def?.isBedroomFurn === true) return true;
  return EXTRA_BEDROOM_LIGHT_IDS.has(id);
}

function _isStorageFurnitureId(id) {
  if (typeof id !== 'string' || !id) return false;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  if (def?.isStorageHall === true) return true;
  return EXTRA_STORAGE_IDS.has(id);
}

function _isPastureFurnitureId(id) {
  if (typeof id !== 'string' || !id) return false;
  const def = Object.hasOwn(BUILDINGS, id) ? BUILDINGS[id] : null;
  if (def?.isTrough === true || def?.isPastureStation === true) return true;
  return EXTRA_PASTURE_IDS.has(id);
}

export function isMultiBlockRelevantBuildingId(id) {
  if (typeof id !== 'string' || !id) return false;
  return (
    _isWallBuildingId(id) ||
    _isDoorBuildingId(id) ||
    _isFenceBuildingId(id) ||
    _isArrayPillarId(id) ||
    _isWorkshopFurnitureId(id) ||
    _isRealBedFurnitureId(id) ||
    _isStorageFurnitureId(id) ||
    _isPastureFurnitureId(id)
  );
}

function _isCompletedFriendlyTileBuilding(tile) {
  const b = tile?.building;
  return Boolean(b && typeof b.id === 'string' && !b.blueprint && !b.hostile);
}

function _resolveTileFurnitureId(world, tile) {
  if (!tile) return null;
  if (_isCompletedFriendlyTileBuilding(tile)) return tile.building.id;
  if (hasBuildingPart(tile)) {
    const anchor = getTile(world, tile.buildingPartOf.ox, tile.buildingPartOf.oy, false);
    if (_isCompletedFriendlyTileBuilding(anchor)) return anchor.building.id;
  }
  return null;
}

const _CARDINAL_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function recomputeMultiBlockStructures(world) {
  if (!world || typeof world !== 'object') {
    return { rooms: [], spiritArrays: [], newlyFormedRooms: [], newlyFormedArrays: [] };
  }

  const prevRoomIds = new Set(Array.isArray(world.multiBlockRooms) ? world.multiBlockRooms.map((r) => r.id) : []);
  const prevArrayIds = new Set(Array.isArray(world.spiritArrays) ? world.spiritArrays.map((a) => a.id) : []);

  const wallDoorSet = new Set();
  const fenceSet = new Set();
  const wallDoorTiles = [];
  const fenceTiles = [];
  const pastureStationTiles = [];
  const pillarCoords = new Set();
  const pillarList = [];

  world._suppressMultiBlockAutoRecompute = (world._suppressMultiBlockAutoRecompute || 0) + 1;
  try {
    forEachLoadedTile(world, (t) => {
      if (!_isCompletedFriendlyTileBuilding(t)) return;
      const id = t.building.id;
      const k = `${t.x},${t.y}`;
      // 顺带兜底同步未走 syncBuildingIndexForTile 的建筑坐标索引
      if (world._buildingCoords instanceof Set && !world._buildingCoords.has(k)) {
        syncBuildingIndexForTile(world, t);
      }
      if (_isWallBuildingId(id) || _isDoorBuildingId(id)) {
        wallDoorSet.add(k);
        wallDoorTiles.push(t);
      } else if (_isFenceBuildingId(id)) {
        fenceSet.add(k);
        fenceTiles.push(t);
      }
      if (_isPastureFurnitureId(id)) {
        pastureStationTiles.push(t);
      }
      if (_isArrayPillarId(id)) {
        pillarCoords.add(k);
        pillarList.push({ x: t.x, y: t.y });
      }
    });
  } finally {
    world._suppressMultiBlockAutoRecompute = Math.max(0, (world._suppressMultiBlockAutoRecompute || 1) - 1);
  }

  // 1. 四角聚灵大阵检测（3×3 / 4×4 / 5×5 正方形四顶点均立有 array_pillar）
  const spiritArrays = [];
  const arrayByTile = new Map();
  if (pillarList.length >= 4) {
    pillarList.sort((a, b) => (a.y - b.y) || (a.x - b.x));
    for (let i = 0; i < pillarList.length; i++) {
      const { x, y } = pillarList[i];
      for (const step of [2, 3, 4]) {
        if (
          pillarCoords.has(`${x + step},${y}`) &&
          pillarCoords.has(`${x},${y + step}`) &&
          pillarCoords.has(`${x + step},${y + step}`)
        ) {
          const size = step + 1;
          const tiles = [];
          const interiorTiles = [];
          for (let ty = y; ty <= y + step; ty++) {
            for (let tx = x; tx <= x + step; tx++) {
              tiles.push({ x: tx, y: ty });
              if (tx > x && tx < x + step && ty > y && ty < y + step) {
                interiorTiles.push({ x: tx, y: ty });
              }
            }
          }
          const arrObj = {
            id: `spirit_array_${x}_${y}_${size}`,
            type: 'spirit_array',
            name: '四角聚灵大阵',
            bonusLabel: '阵内打坐修炼速度 2×',
            x,
            y,
            minX: x,
            minY: y,
            maxX: x + step,
            maxY: y + step,
            width: size,
            height: size,
            cx: x + step / 2,
            cy: y + step / 2,
            cultMult: 2.0,
            pillars: [
              { x, y },
              { x: x + step, y },
              { x: x + step, y: y + step },
              { x, y: y + step },
            ],
            tiles,
            interiorTiles,
          };
          spiritArrays.push(arrObj);
          for (let j = 0; j < tiles.length; j++) {
            const tk = `${tiles[j].x},${tiles[j].y}`;
            if (!arrayByTile.has(tk)) arrayByTile.set(tk, arrObj);
          }
        }
      }
    }
  }

  // 2. 封闭房间 & 封闭灵兽牧场有界洪泛检测（单次上限 MAX_ROOM_FLOOD_TILES = 160）
  // 双集合严格分离 closedRegionSet（已封闭区域）与 openExteriorSet（连通开放外界），彻底杜绝外溢截断形成「假墙」误判！
  const rooms = [];
  const roomByTile = new Map();
  const claimedIndoorTiles = new Set();

  const runBoundedFlood = (startX, startY, allowFences, closedRegionSet, openExteriorSet) => {
    const startKey = `${startX},${startY}`;
    if (closedRegionSet.has(startKey) || openExteriorSet.has(startKey)) return null;
    if (wallDoorSet.has(startKey) || (allowFences && fenceSet.has(startKey))) return null;
    if (allowFences && claimedIndoorTiles.has(startKey)) return null;

    const queue = [[startX, startY]];
    let head = 0;
    const localVisited = new Set([startKey]);

    const region = [];
    const doorContacts = [];
    let minX = startX, maxX = startX, minY = startY, maxY = startY;
    let enclosed = true;
    let doorCount = 0;
    let fenceBoundaryCount = 0;
    let wallBoundaryCount = 0;

    while (head < queue.length) {
      const [cx, cy] = queue[head++];
      const tile = getTile(world, cx, cy, false);
      if (!tile) {
        enclosed = false;
        break;
      }
      region.push(tile);
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      if (region.length > MAX_ROOM_FLOOD_TILES) {
        enclosed = false;
        break;
      }

      for (let d = 0; d < 4; d++) {
        const nx = cx + _CARDINAL_DIRS[d][0];
        const ny = cy + _CARDINAL_DIRS[d][1];
        const nk = `${nx},${ny}`;

        if (wallDoorSet.has(nk)) {
          const bt = getTile(world, nx, ny, false);
          if (bt?.building && _isDoorBuildingId(bt.building.id)) {
            doorCount += 1;
            doorContacts.push({ x: nx, y: ny, insideX: cx, insideY: cy });
          } else {
            wallBoundaryCount += 1;
          }
          continue;
        }
        if (allowFences && fenceSet.has(nk)) {
          fenceBoundaryCount += 1;
          continue;
        }
        if (allowFences && claimedIndoorTiles.has(nk)) {
          continue;
        }
        if (openExteriorSet.has(nk)) {
          enclosed = false;
          break;
        }
        if (closedRegionSet.has(nk) || localVisited.has(nk)) continue;
        localVisited.add(nk);
        queue.push([nx, ny]);
      }
      if (!enclosed) break;
    }

    if (!enclosed) {
      for (const k of localVisited) openExteriorSet.add(k);
      return null;
    }
    for (const k of localVisited) closedRegionSet.add(k);

    const innerW = maxX - minX + 1;
    const innerH = maxY - minY + 1;
    if (
      region.length < MIN_ROOM_INTERIOR_AREA ||
      region.length > MAX_ROOM_FLOOD_TILES ||
      innerW < MIN_ROOM_SPAN ||
      innerH < MIN_ROOM_SPAN ||
      innerW > MAX_ROOM_SPAN ||
      innerH > MAX_ROOM_SPAN
    ) {
      return null;
    }

    // §2.3 校验可达门洞：门本身、门内紧邻格及门外至少 1 个非本室邻格均需对友方单位可通行
    let reachableDoorCount = 0;
    const seenReachableDoors = new Set();
    for (let i = 0; i < doorContacts.length; i++) {
      const dc = doorContacts[i];
      const dk = `${dc.x},${dc.y}`;
      if (seenReachableDoors.has(dk)) continue;
      if (isTileSolid(world, dc.x, dc.y, false)) continue;
      if (isTileSolid(world, dc.insideX, dc.insideY, false)) continue;
      let hasOutsideExit = false;
      for (let d = 0; d < 4; d++) {
        const ox = dc.x + _CARDINAL_DIRS[d][0];
        const oy = dc.y + _CARDINAL_DIRS[d][1];
        if (localVisited.has(`${ox},${oy}`)) continue;
        const ot = getTile(world, ox, oy, false);
        if (ot && !isTileSolid(world, ox, oy, false)) {
          hasOutsideExit = true;
          break;
        }
      }
      if (hasOutsideExit) {
        seenReachableDoors.add(dk);
        reachableDoorCount += 1;
      }
    }

    return {
      region,
      minX,
      maxX,
      minY,
      maxY,
      innerW,
      innerH,
      doorCount,
      reachableDoorCount,
      wallBoundaryCount,
      fenceBoundaryCount,
    };
  };

  // Pass A：砖/木/石/玉/铁墙 + 可达门洞围合的可用封闭室内空间（挡雨保暖；严格要求可达门洞，厢房严格要求真实床铺！）
  if (wallDoorTiles.length >= 4) {
    const closedIndoor = new Set();
    const openIndoor = new Set();
    for (let i = 0; i < wallDoorTiles.length; i++) {
      const wt = wallDoorTiles[i];
      for (let d = 0; d < 4; d++) {
        const sx = wt.x + _CARDINAL_DIRS[d][0];
        const sy = wt.y + _CARDINAL_DIRS[d][1];
        const flood = runBoundedFlood(sx, sy, false, closedIndoor, openIndoor);
        if (!flood) continue;
        // §2.3 可用封闭室内房间必须具备至少 1 处可达门洞（严禁全封闭无门石箱误判为可用房间）
        if (flood.reachableDoorCount <= 0) continue;

        let hasWorkshop = false;
        let hasRealBed = false;
        let hasStorage = false;
        const furnitureSet = new Set();

        for (let j = 0; j < flood.region.length; j++) {
          const fId = _resolveTileFurnitureId(world, flood.region[j]);
          if (!fId) continue;
          furnitureSet.add(fId);
          if (_isWorkshopFurnitureId(fId)) hasWorkshop = true;
          if (_isRealBedFurnitureId(fId)) hasRealBed = true;
          if (_isStorageFurnitureId(fId)) hasStorage = true;
        }

        let roomType = null;
        let specialty = '';
        let prodBonus = 0;
        let name = '';
        let bonusLabel = '';
        if (hasWorkshop) {
          roomType = 'workshop';
          // Keep the old workshop type, door/flood test and all original stations.
          // Specialties are derived only from finished furniture, never saved.
          const alchemy = furnitureSet.has('alchemy_stove') || furnitureSet.has('alchemy_hall');
          const industrial = ['assembler', 'furnace', 'resonance_furnace', 'workbench', 'forge', 'smith_forge']
            .some(id => furnitureSet.has(id));
          const brewing = furnitureSet.has('artisan_keg');
          if (Number(alchemy) + Number(industrial) + Number(brewing) === 1) {
            specialty = brewing ? 'cellar' : alchemy ? 'alchemy' : 'industry';
          }
          prodBonus = specialty === 'cellar' ? 0.25 : specialty || industrial ? 0.30 : 0;
          name = ({ cellar: '曲香酒坊', alchemy: '炼丹房', industry: '工业车间' })[specialty] || '天工工坊';
          bonusLabel = specialty === 'cellar' ? '酿造与陈化 +25%' :
            specialty === 'alchemy' ? '丹药工单 +30%' : industrial ? '熔炼与装配 +30%' : '混用炉灶，分室可提速';
        } else if (hasRealBed) {
          roomType = 'bedroom';
          name = '弟子厢房';
          bonusLabel = '挡雨保暖 · 休息回复 +45%';
        } else if (hasStorage) {
          roomType = 'storage_hall';
          name = '宗门大库';
          bonusLabel = '宗门仓储重地';
        }

        if (!roomType) continue;

        const tilesCoords = flood.region.map((rt) => ({ x: rt.x, y: rt.y }));
        const roomObj = {
          id: `${roomType}_${flood.minX}_${flood.minY}_${flood.region.length}`,
          type: roomType,
          specialty,
          name,
          bonusLabel,
          minX: flood.minX,
          minY: flood.minY,
          maxX: flood.maxX,
          maxY: flood.maxY,
          width: flood.innerW,
          height: flood.innerH,
          cx: (flood.minX + flood.maxX) / 2,
          cy: (flood.minY + flood.maxY) / 2,
          area: flood.region.length,
          sheltered: true,
          restBonus: roomType === 'bedroom' ? 0.45 : 0,
          prodBonus,
          tameBonus: 0,
          hasDoor: flood.reachableDoorCount > 0,
          reachableDoorCount: flood.reachableDoorCount,
          tiles: tilesCoords,
          furniture: Array.from(furnitureSet),
        };
        rooms.push(roomObj);
        for (let j = 0; j < tilesCoords.length; j++) {
          const tk = `${tilesCoords[j].x},${tilesCoords[j].y}`;
          roomByTile.set(tk, roomObj);
          claimedIndoorTiles.add(tk);
        }
      }
    }
  }

  // Pass B：独立围栏/围墙封闭【灵兽牧场】检测（由食槽/牧棚直接起种，独立于室内房门禁，零浪费洪泛！）
  if (pastureStationTiles.length > 0 && (fenceTiles.length + wallDoorTiles.length) >= 4) {
    const closedPasture = new Set();
    const openPasture = new Set();
    for (let i = 0; i < pastureStationTiles.length; i++) {
      const pt = pastureStationTiles[i];
      const flood = runBoundedFlood(pt.x, pt.y, true, closedPasture, openPasture);
      if (!flood) continue;

      let hasPasture = false;
      const furnitureSet = new Set();
      for (let j = 0; j < flood.region.length; j++) {
        const fId = _resolveTileFurnitureId(world, flood.region[j]);
        if (!fId) continue;
        furnitureSet.add(fId);
        if (_isPastureFurnitureId(fId)) hasPasture = true;
      }
      if (!hasPasture) continue;

      const tilesCoords = flood.region.map((rt) => ({ x: rt.x, y: rt.y }));
      const roomObj = {
        id: `pasture_${flood.minX}_${flood.minY}_${flood.region.length}`,
        type: 'pasture',
        name: '灵兽牧场',
        bonusLabel: '驯兽效率 +50% · 灵兽安心栖息',
        minX: flood.minX,
        minY: flood.minY,
        maxX: flood.maxX,
        maxY: flood.maxY,
        width: flood.innerW,
        height: flood.innerH,
        cx: (flood.minX + flood.maxX) / 2,
        cy: (flood.minY + flood.maxY) / 2,
        area: flood.region.length,
        sheltered: false,
        restBonus: 0,
        prodBonus: 0,
        tameBonus: 0.50,
        hasDoor: flood.doorCount > 0,
        reachableDoorCount: flood.reachableDoorCount,
        tiles: tilesCoords,
        furniture: Array.from(furnitureSet),
      };
      rooms.push(roomObj);
      for (let j = 0; j < tilesCoords.length; j++) {
        const tk = `${tilesCoords[j].x},${tilesCoords[j].y}`;
        if (!roomByTile.has(tk)) roomByTile.set(tk, roomObj);
      }
    }
  }

  world.multiBlockRooms = rooms;
  world.spiritArrays = spiritArrays;
  world._roomByTile = roomByTile;
  world._arrayByTile = arrayByTile;
  world._multiBlockDirty = false;

  const newlyFormedRooms = rooms.filter((r) => !prevRoomIds.has(r.id));
  const newlyFormedArrays = spiritArrays.filter((a) => !prevArrayIds.has(a.id));
  return { rooms, spiritArrays, newlyFormedRooms, newlyFormedArrays };
}

// O(1) 查询指定地块所属房间（含脏标记按需自愈，平常每帧零开销供 entities/factory/renderer/game 直查）
export function getRoomAtTile(world, tx, ty) {
  if (!world) return null;
  if (world._multiBlockDirty && !(world._suppressMultiBlockAutoRecompute > 0)) {
    recomputeMultiBlockStructures(world);
  }
  if (!(world._roomByTile instanceof Map)) return null;
  return world._roomByTile.get(`${Math.floor(tx)},${Math.floor(ty)}`) || null;
}

// O(1) 查询指定地块所属四角聚灵大阵（含脏标记按需自愈，平常每帧零开销）
export function getSpiritArrayAtTile(world, tx, ty) {
  if (!world) return null;
  if (world._multiBlockDirty && !(world._suppressMultiBlockAutoRecompute > 0)) {
    recomputeMultiBlockStructures(world);
  }
  if (!(world._arrayByTile instanceof Map)) return null;
  return world._arrayByTile.get(`${Math.floor(tx)},${Math.floor(ty)}`) || null;
}

// 读档多格建筑一致性校验：清孤立副格、补全显式多格主锚点副格，并 100% 兼容旧 1×1 存档！
function reconcileMultiTileBuildings(world) {
  if (!world) return;
  const multiAnchors = [];
  forEachLoadedTile(world, (t) => {
    if (!t) return;
    if (hasBuildingPart(t)) {
      const anchor = getTile(world, t.buildingPartOf.ox, t.buildingPartOf.oy, false);
      if (!anchor?.building || anchor.building.id !== t.buildingPartOf.id) {
        t.buildingPartOf = null;
      }
    }
    if (t.building) {
      const bw = Number(t.building.bWidth ?? t.bWidth ?? 1);
      const bh = Number(t.building.bHeight ?? t.bHeight ?? 1);
      if (Number.isInteger(bw) && Number.isInteger(bh) && (bw > 1 || bh > 1)) {
        const w = Math.min(8, bw);
        const h = Math.min(8, bh);
        t.building.bWidth = w;
        t.building.bHeight = h;
        t.bWidth = w;
        t.bHeight = h;
        multiAnchors.push({ tile: t, w, h });
      }
    }
  });
  for (const { tile, w, h } of multiAnchors) {
    const ox = tile.x;
    const oy = tile.y;
    const bId = tile.building.id;
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (dx === 0 && dy === 0) continue;
        const cell = getTile(world, ox + dx, oy + dy, true);
        if (!cell || cell.building) continue;
        cell.buildingPartOf = { ox, oy, id: bId };
        clearMountainRock(cell);
      }
    }
  }
}

// MT-07 统一地形格规范化（覆盖 88×88 旧有限网格、增量元组、字典三套读档迁移路径，并完整支持 v3.0 永久改造地形与多格占位！）
export function normalizeTerrainTile(tile) {
  if (!tile || typeof tile !== 'object') return tile;
  if (typeof tile.ground !== 'string' || !VALID_TERRAINS.has(tile.ground)) {
    tile.ground = 'grass';
  }
  if (!hasReservedFootprint(tile)) {
    tile.megaFootprint = null;
  } else {
    const fp = tile.megaFootprint;
    tile.megaFootprint = {
      id: fp.id,
      kind: typeof fp.kind === 'string' ? fp.kind : 'megastructure',
      anchorTx: Number.isFinite(Number(fp.anchorTx)) ? Math.floor(Number(fp.anchorTx)) : (tile.x ?? 0),
      anchorTy: Number.isFinite(Number(fp.anchorTy)) ? Math.floor(Number(fp.anchorTy)) : (tile.y ?? 0),
      width: Number.isFinite(Number(fp.width)) ? Math.max(1, Math.floor(Number(fp.width))) : 1,
      height: Number.isFinite(Number(fp.height)) ? Math.max(1, Math.floor(Number(fp.height))) : 1,
      dx: Number.isFinite(Number(fp.dx)) ? Math.floor(Number(fp.dx)) : 0,
      dy: Number.isFinite(Number(fp.dy)) ? Math.floor(Number(fp.dy)) : 0,
      isAnchor: Boolean(fp.isAnchor),
      solid: fp.solid !== false,
    };
  }
  if (!hasBuildingPart(tile)) {
    tile.buildingPartOf = null;
  } else {
    tile.buildingPartOf = {
      ox: tile.buildingPartOf.ox,
      oy: tile.buildingPartOf.oy,
      id: tile.buildingPartOf.id,
    };
  }
  if (tile.building && typeof tile.building === 'object') {
    const bw = Number(tile.building.bWidth ?? tile.bWidth);
    const bh = Number(tile.building.bHeight ?? tile.bHeight);
    if (Number.isInteger(bw) && bw >= 1 && bw <= 8 && Number.isInteger(bh) && bh >= 1 && bh <= 8) {
      tile.building.bWidth = bw;
      tile.building.bHeight = bh;
      tile.bWidth = bw;
      tile.bHeight = bh;
    }
  } else {
    delete tile.bWidth;
    delete tile.bHeight;
  }
  const rockValid = hasMountainRock(tile);
  if (!rockValid) {
    clearMountainRock(tile);
  } else {
    const conflictsWithRock = Boolean(
      tile.building || hasBuildingPart(tile) || tile.tilled || tile.crop || tile.ruin ||
      tile.isCourtyard || tile.isBridge || tile.overheadMountain ||
      tile.megaFootprint ||
      ROCK_CONFLICT_GROUNDS.has(tile.ground)
    );
    if (conflictsWithRock) {
      clearMountainRock(tile);
    } else {
      tile.resource = makeMountainRockResourceShim(tile.rock);
    }
  }
  tile.overheadMountain = Boolean(tile.overheadMountain);
  tile.isMountainPass = Boolean(tile.isMountainPass);
  tile.artificialRock = Boolean(tile.artificialRock && tile.rock);
  if (typeof tile.minedRockType !== 'string' || !VALID_ROCK_TYPES.has(tile.minedRockType)) {
    tile.minedRockType = null;
  }
  tile.terraformed = Boolean(
    tile.terraformed ||
    tile.ground === 'glassed_crater' ||
    tile.ground === 'reclaimed_land' ||
    tile.ground === 'spirit_rift'
  );
  return tile;
}

// §4.5 构建 4 大规范战略关隘记录（北关·听雪关 / 西关·铸岳关 / 东关·归墟关 / 南关·渡云关）
function buildWorldPasses(world) {
  const cx = Number.isFinite(world?.spawnX) ? world.spawnX : Math.floor(MAP_W / 2);
  const cy = Number.isFinite(world?.spawnY) ? world.spawnY : Math.floor(MAP_H / 2);

  const northLine = [];
  for (let dy = -8; dy >= -34; dy--) {
    northLine.push({ x: Math.round(cx + Math.sin(dy * 0.20) * 1.8), y: cy + dy });
  }
  const nGateX = Math.round(cx + Math.sin(-17 * 0.20) * 1.8);
  const northSockets = [];
  for (let dx = -2; dx <= 2; dx++) northSockets.push({ x: nGateX + dx, y: cy - 17 });

  const westLine = [];
  for (let dx = -8; dx >= -34; dx--) {
    westLine.push({ x: cx + dx, y: Math.round(cy - 1 + Math.sin(dx * 0.18) * 1.6) });
  }
  const wGateY = Math.round(cy - 1 + Math.sin(-17 * 0.18) * 1.6);
  const westSockets = [];
  for (let dy = -2; dy <= 2; dy++) westSockets.push({ x: cx - 17, y: wGateY + dy });

  const eastLine = [];
  for (let dx = 8; dx <= 38; dx++) {
    eastLine.push({ x: cx + dx, y: cy });
  }
  const eastSockets = [];
  for (let dy = -1; dy <= 2; dy++) eastSockets.push({ x: cx + 24, y: cy + dy });

  const southLine = [];
  for (let dy = 10; dy <= 36; dy++) {
    southLine.push({ x: Math.round(cx + 1.0 + Math.sin((dy - 10) * 0.18) * 2.1), y: cy + dy });
  }
  const sGateX = Math.round(cx + 1.0 + Math.sin(10 * 0.18) * 2.1);
  const southSockets = [];
  for (let dx = -2; dx <= 2; dx++) southSockets.push({ x: sGateX + dx, y: cy + 20 });

  return {
    north: {
      id: 'north',
      name: '北关·听雪关',
      axis: 'vertical',
      innerAnchor: { ...northLine[0] },
      outerAnchor: { ...northLine[northLine.length - 1] },
      centerline: northLine,
      gateSockets: northSockets,
      minimumWidth: 4,
    },
    west: {
      id: 'west',
      name: '西关·铸岳关',
      axis: 'horizontal',
      innerAnchor: { ...westLine[0] },
      outerAnchor: { ...westLine[westLine.length - 1] },
      centerline: westLine,
      gateSockets: westSockets,
      minimumWidth: 4,
    },
    east: {
      id: 'east',
      name: '东关·归墟关',
      axis: 'horizontal',
      innerAnchor: { ...eastLine[0] },
      outerAnchor: { ...eastLine[eastLine.length - 1] },
      centerline: eastLine,
      gateSockets: eastSockets,
      minimumWidth: 4,
    },
    south: {
      id: 'south',
      name: '南关·渡云关',
      axis: 'vertical',
      innerAnchor: { ...southLine[0] },
      outerAnchor: { ...southLine[southLine.length - 1] },
      centerline: southLine,
      gateSockets: southSockets,
      minimumWidth: 4,
    },
  };
}

export function getPass(world, passId) {
  if (!world?.passes || !passId) return null;
  if (Array.isArray(world.passes)) {
    return world.passes.find(p => p && p.id === passId) || null;
  }
  return Object.prototype.hasOwnProperty.call(world.passes, passId) ? world.passes[passId] : null;
}

// §4.5 在资源、废墟与奇观全部生成之后，对 4 条战略关隘走廊执行连通性兜底清障（含南关松林清障与东关走廊标记）
function verifyAndEnsurePassCorridors(world) {
  if (!world) return;
  if (!world.passes) world.passes = buildWorldPasses(world);
  const seed = world.seed || 2026;
  const passList = Array.isArray(world.passes) ? world.passes : Object.values(world.passes);

  for (const pass of passList) {
    if (!pass || !Array.isArray(pass.centerline)) continue;
    const isEast = pass.id === 'east';
    const isVert = pass.axis === 'vertical';
    const minOff = isEast ? -1 : -2;
    const maxOff = 2;

    for (const pt of pass.centerline) {
      for (let off = minOff; off <= maxOff; off++) {
        const tx = isVert ? pt.x + off : pt.x;
        const ty = isVert ? pt.y : pt.y + off;
        const t = getTile(world, tx, ty, true);
        if (!t) continue;
        // 绝不擦除已存在建筑或入室废墟实体墙
        if (t.building || t.ground === 'ruin_wall' || t.ground === 'ruin_floor') continue;

        clearMountainRock(t);
        if (t.ground === 'water' || t.ground === 'lava_moat' || t.ground === 'poison_moat' || t.ground === 'void_space') {
          t.ground = 'siege_stone';
          t.isBridge = true;
        }
        // 清除走廊内阻挡行军的古松与杂石（保留不阻挡的灵草/浆果/矿脉，或清掉松石确保 4 格满宽畅通！）
        if (t.resource && !t.resource.vein && (t.resource.type === 'pine' || t.resource.type === 'stone' || t.resource.isMountainRock)) {
          t.resource = null;
        }
        t.isMountainPass = true;
        // 沿关隘中轴线铺设稀疏自然踏石古道
        if (off === 0 && !t.isCourtyard && !t.isBridge && t.ground !== 'siege_stone' && hash2d(tx, ty, seed + 8111) > 0.38) {
          t.ground = 'siege_stone';
        }
      }
    }
  }
}

function makeMountainRockResourceShim(rock) {
  if (!rock) return null;
  return {
    type: 'mountain_rock',
    rockType: rock.type,
    isMountainRock: true,
    hp: rock.hp,
    maxHp: rock.maxHp,
    shakeTimer: rock.shakeTimer || 0,
    hitFlash: rock.hitFlash || 0,
  };
}

function createMountainRock(tx, ty, biome, dist, seed, cx = 44, cy = 44, mapStrategy = null) {
  const dx = tx - cx;
  const dy = ty - cy;
  const seamCluster = valueNoise(tx, ty, 3.2, seed + 6151);
  const seamRoll = hash2d(tx, ty, seed + 6217);
  const strata = valueNoise(tx, ty, 18, seed + 4099);

  // v3.2.2 全部矿石优雅埋入 2.5D 连绵山体与山崖边缘；若选「峻岭富矿」或「昆仑雪原」地图策略则显著提高近崖矿脉富集度！
  const isNearValleyCliff = dist >= 7.0 && dist <= 24.5;
  let clusterThresh = isNearValleyCliff ? 0.50 : 0.68;
  let rollThresh = isNearValleyCliff ? 0.24 : 0.36;
  if (mapStrategy === 'mountain_fortress' || mapStrategy === 'volcanic_caldera') {
    clusterThresh = isNearValleyCliff ? 0.34 : 0.54;
    rollThresh = isNearValleyCliff ? 0.14 : 0.24;
  } else if (mapStrategy === 'frozen_tundra' || mapStrategy === 'polar_glacier' || mapStrategy === 'red_mesa') {
    clusterThresh = isNearValleyCliff ? 0.40 : 0.58;
    rollThresh = isNearValleyCliff ? 0.17 : 0.28;
  }

  let rockType = 'granite';
  if (seamCluster > clusterThresh && seamRoll > rollThresh) {
    const kindRoll = hash2d(Math.floor(tx / 3), Math.floor(ty / 3), seed + 6311);
    if (mapStrategy === 'frozen_tundra' || mapStrategy === 'polar_glacier') {
      rockType = kindRoll < 0.54 ? 'crystal_seam' : (kindRoll < 0.82 ? 'iron_seam' : 'coal_seam');
    } else if (mapStrategy === 'volcanic_caldera') {
      rockType = kindRoll < 0.42 ? 'coal_seam' : (kindRoll < 0.76 ? 'iron_seam' : 'crystal_seam');
    } else if (mapStrategy === 'red_mesa') {
      rockType = kindRoll < 0.52 ? 'copper_seam' : (kindRoll < 0.82 ? 'iron_seam' : 'coal_seam');
    } else if (mapStrategy === 'cursed_badlands' || mapStrategy === 'cursed_ruins') {
      rockType = kindRoll < 0.44 ? 'coal_seam' : (kindRoll < 0.78 ? 'iron_seam' : 'copper_seam');
    } else if (isNearValleyCliff) {
      // 近谷四向山崖按地质带自然分簇，确保全种子开局周边山崖必见玄铁/赤铜/灵炭/灵晶全部 4 类矿脉！
      if (dx >= 2 && dy <= -5) {
        rockType = kindRoll < 0.78 ? 'crystal_seam' : 'copper_seam';
      } else if (dy <= -7 && dx > -10 && dx < 3) {
        rockType = kindRoll < 0.74 ? 'coal_seam' : 'iron_seam';
      } else if (dx <= -8 && dy <= 0) {
        rockType = kindRoll < 0.68 ? 'iron_seam' : 'coal_seam';
      } else if (dx <= -8 && dy > 0) {
        rockType = kindRoll < 0.68 ? 'copper_seam' : 'coal_seam';
      } else {
        rockType = kindRoll < 0.32 ? 'coal_seam' : (kindRoll < 0.60 ? 'copper_seam' : (kindRoll < 0.84 ? 'iron_seam' : 'crystal_seam'));
      }
    } else if (biome === 'tundra') {
      rockType = kindRoll < 0.52 ? 'crystal_seam' : (kindRoll < 0.78 ? 'iron_seam' : 'coal_seam');
    } else if (biome === 'cursed') {
      rockType = kindRoll < 0.48 ? 'coal_seam' : (kindRoll < 0.80 ? 'crystal_seam' : 'iron_seam');
    } else if (kindRoll < 0.30) {
      rockType = 'iron_seam';
    } else if (kindRoll < 0.56) {
      rockType = 'copper_seam';
    } else if (kindRoll < 0.82) {
      rockType = 'coal_seam';
    } else {
      rockType = 'crystal_seam';
    }
  } else if (biome === 'tundra' || biome === 'cursed' || strata < 0.36) {
    rockType = 'slate';
  } else if (strata > 0.80) {
    rockType = 'marble';
  } else {
    rockType = 'granite';
  }

  const spec = MOUNTAIN_ROCK_SPECS[rockType] || MOUNTAIN_ROCK_SPECS.granite;
  const rock = {
    type: rockType,
    hp: spec.hp,
    maxHp: spec.hp,
    reserves: spec.reserves,
    shakeTimer: 0,
    hitFlash: 0,
    markedForMine: false,
  };
  return rock;
}

// 评估地表坐标的自然连绵山脉与 4 大天然关隘隘口 + 外域防封死峡谷主干道（支持 14 套地貌策略 × 4 档起伏 hilliness！）
function evaluateSurfaceMountain(seed, cx, cy, tx, ty, biome, ground, isBridge, mapStrategy = null, hilliness = null) {
  if (ground === 'water' || ground === 'lava_moat' || isBridge) return { isRock: false, isPass: false, onPassCenter: false };
  const dx = tx - cx;
  const dy = ty - cy;
  const dist = Math.hypot(dx, dy);

  // 1. 蜿蜒灵河/熔岩沟/海滩走廊保留洁净岸线（绝不把水岸堵死）
  if (Math.abs(dx) < 30 && Math.abs(dy) < 22) {
    const ry = cy + 6.5 + Math.sin(dx * 0.14) * 2.6;
    if (Math.abs(ty - ry) < (mapStrategy === 'jade_delta' || mapStrategy === 'jade_coast' ? 3.4 : 2.5)) return { isRock: false, isPass: false, onPassCenter: false };
    if (mapStrategy === 'jade_delta') {
      const ry2 = cy - 6.8 + Math.cos(dx * 0.16) * 2.0;
      if (Math.abs(ty - ry2) < 2.6) return { isRock: false, isPass: false, onPassCenter: false };
    }
    if (mapStrategy === 'jade_coast' && dy >= 5) return { isRock: false, isPass: false, onPassCenter: false };
  } else if (dist > 46 && biome !== 'ruins') {
    const rNoise = valueNoise(tx, ty, 28, seed + 9001);
    if (Math.abs(rNoise - 0.5) < 0.055) return { isRock: false, isPass: false, onPassCenter: false };
  }

  // 2. 开局降落谷地保底空旷（沃野/疏原/大漠/冰盖大幅拓宽视野，矿岭/丹霞/火山适度收拢成堡垒/峡谷！）
  const vEdge = (valueNoise(tx, ty, 8, seed + 1013) - 0.5) * 2.2;
  const isWideOpen = mapStrategy === 'fertile_plains' || mapStrategy === 'golden_savanna' || mapStrategy === 'crimson_desert' || mapStrategy === 'polar_glacier';
  const isTightFort = mapStrategy === 'mountain_fortress' || mapStrategy === 'red_mesa' || mapStrategy === 'volcanic_caldera';
  const hillDelta = hilliness === 'flat' ? 3.5 : (hilliness === 'mountainous' ? -1.4 : (hilliness === 'large_hills' ? -0.6 : 0));
  const clearX = Math.max(6.4, (isWideOpen ? 16.5 : (isTightFort ? 7.4 : 9.2)) + (mapStrategy ? hillDelta : 0));
  const clearYTop = Math.max(5.2, (isWideOpen ? 13.5 : (isTightFort ? 5.8 : 6.5)) + (mapStrategy ? hillDelta * 0.7 : 0));
  const clearYBot = isWideOpen ? 11.5 : 5.5;
  if (dx >= -clearX && dx <= clearX + 0.3 && dy >= -clearYTop && dy <= clearYBot && Math.abs(dx) < clearX - 0.2 + vEdge) {
    return { isRock: false, isPass: false, onPassCenter: false };
  }
  if (dx >= 8 && dx <= 29 && dy >= -6 && dy <= 7) {
    return { isRock: false, isPass: false, onPassCenter: false };
  }
  if (biome === 'ruins' && dx >= 17 && dx <= 43 && dy >= -33 && dy <= 7) {
    return { isRock: false, isPass: false, onPassCenter: false };
  }
  for (let i = 0; i < CORE_LANDMARK_PREFS.length; i++) {
    const [lx, ly] = CORE_LANDMARK_PREFS[i];
    if (Math.hypot(dx - lx, dy - ly) < 4.4) {
      return { isRock: false, isPass: false, onPassCenter: false };
    }
  }

  // 3. 雕刻 4 条核心天然战略关隘隘口（宽 4~6 格）+ 外域 38 格周期防封死峡谷干道
  let inPass = false;
  let onPassCenter = false;

  // 北关隘口（连宗门大殿 → 北境寒玉奇观与外域）
  if (dy >= -44 && dy <= -6) {
    const dN = Math.abs(dx - Math.sin(dy * 0.20) * 1.8);
    if (dN < 2.5) { inPass = true; if (dN < 0.75) onPassCenter = true; }
  }
  if (dy >= -24 && dy <= -17 && dx >= -8.5 && dx <= 2.0) inPass = true;

  // 西峡铁关（连宗门西门 → 赤炎炼炉 & 上古剑冢）
  if (dx >= -44 && dx <= -7) {
    const dW = Math.abs(dy - (-1.0 + Math.sin(dx * 0.18) * 1.6));
    if (dW < 2.5) { inPass = true; if (dW < 0.75) onPassCenter = true; }
  }
  if (dy >= -1 && dy <= 10) {
    const dSw = Math.abs(dx - (-14.5 - (dy - 1) * 0.22));
    if (dSw < 2.5) { inPass = true; if (dSw < 0.75) onPassCenter = true; }
  }

  // 东路废墟大峡（连东门 → 现代遗迹区）
  if (dx >= 7 && dx <= 44 && dy >= -5.5 && dy <= 5.5) {
    inPass = true;
    if (Math.abs(dy) < 0.75) onPassCenter = true;
  }

  // 南渡河谷关口（连灵泉石桥 → 幽冥古碑与南疆外域）
  if (dy >= 9 && dy <= 44) {
    const dS = Math.abs(dx - (1.0 + Math.sin((dy - 10) * 0.18) * 2.1));
    if (dS < 2.6) { inPass = true; if (dS < 0.75) onPassCenter = true; }
  }
  if (dy >= 18 && dy <= 25 && dx >= 0 && dx <= 8) inPass = true;

  // 外域无限区块：沿有机曲折 38 格主干网络雕刻峡谷通路，保证绝无封闭死岛！
  if (dist > 36) {
    const relX = dx + Math.sin(dy * 0.085) * 4.0;
    const relY = dy + Math.sin(dx * 0.085) * 4.0;
    const modNS = ((relX % 38) + 38) % 38;
    const modEW = ((relY % 38) + 38) % 38;
    const dHwyNS = Math.min(modNS, 38 - modNS);
    const dHwyEW = Math.min(modEW, 38 - modEW);
    if (dHwyNS < 2.6 || dHwyEW < 2.6) {
      inPass = true;
      if (dHwyNS < 0.7 || dHwyEW < 0.7) onPassCenter = true;
    }
  }

  // 4. 域扭曲分形脊线噪声 + 核心半环抱战略山屏
  const wx = tx + (valueNoise(tx, ty, 19, seed + 191) - 0.5) * 9.0;
  const wy = ty + (valueNoise(tx, ty, 19, seed + 383) - 0.5) * 9.0;
  const rVal = ridgeNoise(wx, wy, 16, seed + 5051);
  const blob = valueNoise(wx, wy, 12, seed + 7717);
  const baseMtn = rVal * 0.62 + blob * 0.38;

  let ring = 0;
  const ringMinDist = isWideOpen ? 17.5 : (isTightFort ? 7.2 : 9.0);
  if (dist >= ringMinDist && dist <= 37) {
    const hillBoost = hilliness === 'mountainous' ? 0.14 : (hilliness === 'large_hills' ? 0.07 : (hilliness === 'flat' ? -0.14 : 0));
    const fortBoost = (isTightFort ? 0.20 : (isWideOpen ? -0.24 : (mapStrategy === 'jade_delta' || mapStrategy === 'jade_coast' || mapStrategy === 'emerald_swamp' ? -0.15 : 0))) + (mapStrategy ? hillBoost : 0);
    // 西岭玄山主脉（紧邻初始铁铜矿外侧，天然适合掏山建家！）
    if (dx <= -(ringMinDist + 0.2) && dy >= -27 && dy <= 25) {
      const dW = Math.abs(dx - (-20.0));
      ring = Math.max(ring, Math.max(0, 1 - dW / 16.0) * Math.max(0.16, 0.62 + fortBoost));
    }
    // 西峡口两侧绝壁肩部微强化（视野内即可望见厚重立体山壁）
    if (dx >= -14.5 && dx <= -ringMinDist && ((dy >= -8 && dy <= -3.5) || (dy >= 2 && dy <= 5.5))) {
      ring = Math.max(ring, Math.max(0.16, 0.58 + fortBoost));
    }
    // 北屏山脉（护佑宗门大殿北侧）
    if (dy <= -(isTightFort ? 6.6 : 8.2) && dx >= -26 && dx <= 16) {
      const dN = Math.abs(dy - (-18.5));
      ring = Math.max(ring, Math.max(0, 1 - dN / 15.0) * Math.max(0.16, 0.62 + fortBoost));
    }
    // 东北悬崖山肩（初始灵矿北侧天然晶岩绝壁）
    if (dx >= 4 && dx <= 15 && dy >= -16 && dy <= -6.8) {
      ring = Math.max(ring, Math.max(0.16, 0.58 + fortBoost));
    }
    // 南疆夹江双峰（灵河以南西南/东南山岬，锁死南渡峡口）
    if (dy >= 11.2 && dx >= -28 && dx <= 28 && mapStrategy !== 'jade_coast') {
      const dS = Math.abs(dy - 21.5);
      ring = Math.max(ring, Math.max(0, 1 - dS / 14.5) * Math.max(0.16, 0.54 + fortBoost));
    }
    const innerFade = Math.min(1, Math.max(0, (dist - (ringMinDist - 0.4)) / 2.2));
    const outerFade = Math.min(1, Math.max(0, (38.0 - dist) / 5.5));
    ring *= innerFade * outerFade;
  }

  let outerBoost = 0;
  if (dist > 30) {
    const t = Math.min(1, (dist - 30) / 10);
    const bBias = biome === 'mountain' ? 0.22 : (biome === 'tundra' ? 0.13 : 0.04);
    outerBoost = t * (0.10 + bBias);
  }

  const isRockZone = (baseMtn + ring + outerBoost) > 0.68 && biome !== 'ruins';
  if (inPass) {
    return { isRock: false, isPass: isRockZone, onPassCenter: isRockZone && onPassCenter };
  }
  return { isRock: isRockZone, isPass: false, onPassCenter: false };
}

const RUIN_SHELVES = {
  ruin_mart:     ['冷柜货架', '零食货架', '收银台物资'],
  ruin_pharm:    ['处方药柜', '急救医疗箱', '灵草标本柜'],
  ruin_hardware: ['工具零件架', '合金建材箱', '弹药储物柜'],
  ruin_lab:      ['晶圆服务器', '灵能电池柜', '科研终端机'],
};

const RUIN_KINDS = [
  { kind: 'ruin_mart',     name: '24h灵能便利店' },
  { kind: 'ruin_pharm',    name: '同仁赛博药房' },
  { kind: 'ruin_hardware', name: '天工五金机电铺' },
  { kind: 'ruin_lab',      name: '灵脉芯片研究所' },
];

function makeChunkObj(cx, cy, tiles) {
  const rows = [];
  for (let ly = 0; ly < CHUNK_SIZE; ly++) {
    rows.push(tiles.slice(ly * CHUNK_SIZE, (ly + 1) * CHUNK_SIZE));
  }
  return {
    cx,
    cy,
    key: `${cx},${cy}`,
    tiles,
    rows,
    entitiesSpawned: false,
  };
}

function generateSurfaceTile(world, tx, ty) {
  const seed = world.seed;
  const cx = world.spawnX;
  const cy = world.spawnY;
  const dx = tx - cx;
  const dy = ty - cy;
  const dist = Math.hypot(dx, dy);
  const n1 = valueNoise(tx, ty, 12, seed);
  const n2 = valueNoise(tx, ty, 6, seed + 99);
  const r = hash2d(tx, ty, seed + 333);

  const strat = world.mapStrategy || null;
  const hilliness = world.hilliness || null;
  let biome = 'bamboo';
  let ground = 'grass';

  // 若来自 3D 星球择地，核心降落盆地 (dist <= 30) 严按 14 套差异化地貌策略生成专属高清地表！
  if (strat === 'frozen_tundra' && dist <= 30) {
    biome = 'tundra';
    ground = 'tundra';
  } else if (strat === 'polar_glacier' && dist <= 32) {
    biome = 'tundra';
    ground = (n1 > 0.66) ? 'tundra' : 'glacier_ice';
  } else if (strat === 'boreal_taiga' && dist <= 30) {
    biome = 'bamboo';
    ground = (n2 > 0.78 && dist > 12) ? 'tundra' : 'taiga_floor';
  } else if (strat === 'tropical_rainforest' && dist <= 30) {
    biome = 'bamboo';
    ground = 'jungle_moss';
  } else if (strat === 'emerald_swamp' && dist <= 30) {
    biome = 'bamboo';
    ground = 'swamp_mud';
  } else if (strat === 'golden_savanna' && dist <= 32) {
    biome = 'bamboo';
    ground = 'savanna';
  } else if (strat === 'crimson_desert' && dist <= 32) {
    biome = 'mountain';
    ground = 'desert_sand';
  } else if (strat === 'red_mesa' && dist <= 30) {
    biome = 'mountain';
    ground = (n2 > 0.76) ? 'desert_sand' : 'red_sandstone';
  } else if (strat === 'volcanic_caldera' && dist <= 30) {
    biome = 'mountain';
    ground = 'volcanic_ash';
  } else if (strat === 'mountain_fortress' && dist <= 26) {
    biome = 'mountain';
    ground = (n2 > 0.58 && dist <= 16) ? 'grass' : 'mountain';
  } else if ((strat === 'cursed_badlands' || strat === 'cursed_ruins') && dist <= 28) {
    if (dx > 9 && dy < 8) {
      biome = 'ruins';
      const bx = ((tx - cx) % 9 + 9) % 9;
      const by = ((ty - cy) % 8 + 8) % 8;
      ground = (bx === 0 || by === 0) ? 'ruins' : 'ruins_plain';
    } else {
      biome = n1 > 0.45 ? 'cursed' : 'mountain';
      ground = n1 > 0.45 ? 'cursed' : 'mountain';
    }
  } else if (strat === 'fertile_plains' && dist <= 34) {
    biome = 'bamboo';
    ground = (n1 > 0.54 && n2 > 0.44) ? 'rich_loam' : 'grass';
  } else if ((strat === 'jade_delta' || strat === 'jade_coast') && dist <= 30) {
    biome = 'bamboo';
    const coastLineY = cy + 3.5 + Math.sin(dx * 0.13) * 2.2;
    if (strat === 'jade_coast' && ty >= coastLineY - 2.6 && ty <= coastLineY + 2.2) {
      ground = 'beach_sand';
    } else {
      ground = 'grass';
    }
  } else if (dist > 14 && dist <= 44) {
    // 核心初始四方生态圈（v3.2.3 适度外推废墟/雪原/幽冥过渡线，让开局青云谷首屏保持清雅通透的青绿山水构图！）
    if (dx > 15 && dy < 8) {
      biome = 'ruins';
      const bx = ((tx - cx) % 9 + 9) % 9;
      const by = ((ty - cy) % 8 + 8) % 8;
      ground = (bx === 0 || by === 0) ? 'ruins' : 'ruins_plain';
    } else if (dy < -16 && dx <= 14) {
      biome = 'tundra';
      ground = 'tundra';
    } else if (dx < -13 && dy > -10) {
      biome = 'mountain';
      // v3.2.3 视觉微调：山脚开阔草地边缘（dist <= 26）降低 ~35% 装饰性碎石地皮密度，绿谷视野更清爽
      ground = (dist <= 26 && hash2d(tx, ty, seed + 4409) < 0.35) ? 'grass' : 'mountain';
    } else if (dy > 16 && dx > -10) {
      biome = 'cursed';
      ground = 'cursed';
    }
  } else if (dist > 44) {
    // 无尽外域连续多生态噪声（支持任意负坐标与无穷正坐标！）
    const bmTemp = valueNoise(tx, ty, 42, seed + 1234);
    const bmCorrupt = valueNoise(tx, ty, 46, seed + 4321);
    if (bmCorrupt > 0.67) {
      biome = 'ruins';
      const lx = ((tx % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      const ly = ((ty % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
      ground = (lx === 0 || ly === 0) ? 'ruins' : 'ruins_plain';
    } else if (bmCorrupt < 0.24) {
      biome = 'cursed';
      ground = 'cursed';
    } else if (bmTemp < 0.30) {
      biome = 'tundra';
      ground = 'tundra';
    } else if (bmTemp > 0.65) {
      biome = 'mountain';
      ground = 'mountain';
    } else {
      biome = 'bamboo';
      ground = 'grass';
    }
  }

  // 14 套专属水文/熔岩/绿洲/海岸/沼泽生成策略！
  let isBridge = false;
  if (strat === 'crimson_desert' && Math.abs(dx) < 30 && Math.abs(dy) < 22) {
    // 赤炎大漠：无大河，唯东南近旁生一口珍贵翡翠绿洲泉（水池 + 外圈青草绿带！）
    const dOasis = Math.hypot(dx - 5.5, dy - 4.5);
    if (dOasis < 2.3) {
      ground = 'water';
    } else if (dOasis < 4.5) {
      ground = 'grass';
      biome = 'bamboo';
    }
  } else if (strat === 'polar_glacier' && Math.abs(dx) < 30 && Math.abs(dy) < 22) {
    // 太阴冰盖：冰封海峡（零明水，全冰层通行）
  } else if (strat === 'volcanic_caldera' && Math.abs(dx) < 30 && Math.abs(dy) < 22) {
    // 赤煞火山：炽热熔岩沟壑（南侧熔岩裂谷配玄石跨桥，绝不封路！）
    const lavaY = cy + 6.8 + Math.sin(dx * 0.16) * 2.2;
    if (Math.abs(ty - lavaY) < 1.35) {
      if (Math.abs(dx) <= 1) {
        ground = 'siege_stone';
        isBridge = true;
      } else {
        ground = 'lava_moat';
      }
    }
  } else if (strat === 'jade_coast' && Math.abs(dx) < 34 && Math.abs(dy) < 26) {
    // 金沙仙港：南侧整片碧蓝海湾 + 蜿蜒金沙滩 + 南向木栈桥！
    const seaY = cy + 5.6 + Math.sin(dx * 0.13) * 2.2;
    if (ty > seaY) {
      if (Math.abs(dx) <= 1 && ty <= seaY + 5.5) {
        ground = 'siege_stone';
        isBridge = true;
      } else {
        ground = 'water';
      }
    }
  } else if (strat === 'emerald_swamp' && Math.abs(dx) < 30 && Math.abs(dy) < 22) {
    // 灵泽沼泽：经典南河 + 四周星罗棋布的有机浅水沼泽池塘（中心 5 格保持干燥着陆岛！）
    const riverY = cy + 7.2 + Math.sin(dx * 0.14) * 2.4;
    const bogPool = dist > 5.4 && Math.abs(dx) > 1.5 && Math.abs(dy) > 1.5 && valueNoise(tx, ty, 5.2, seed + 5153) > 0.67;
    if (Math.abs(ty - riverY) < 1.5) {
      if (Math.abs(dx) <= 1) {
        ground = 'siege_stone';
        isBridge = true;
      } else {
        ground = 'water';
      }
    } else if (bogPool) {
      ground = 'water';
    }
  } else if (Math.abs(dx) < 30 && Math.abs(dy) < 22) {
    const riverY = cy + (strat === 'fertile_plains' || strat === 'golden_savanna' ? 9.5 : 6.5) + Math.sin(dx * 0.14) * 2.6;
    const halfW = strat === 'jade_delta' ? 2.15 : (strat === 'cursed_badlands' || strat === 'cursed_ruins' || strat === 'red_mesa' ? 0.95 : 1.4);
    if (Math.abs(ty - riverY) < halfW) {
      if (Math.abs(dx) <= 1) {
        ground = 'siege_stone';
        isBridge = true;
      } else {
        ground = 'water';
      }
    }
    if (strat === 'jade_delta' && ground !== 'water' && !isBridge) {
      const riverY2 = cy - 6.8 + Math.cos(dx * 0.16) * 2.0;
      if (Math.abs(ty - riverY2) < 1.35) {
        if (Math.abs(dx) <= 1) {
          ground = 'siege_stone';
          isBridge = true;
        } else {
          ground = 'water';
        }
      }
    }
  } else if (dist > 46 && biome !== 'ruins') {
    const rNoise = valueNoise(tx, ty, 28, seed + 9001);
    if (Math.abs(rNoise - 0.5) < 0.028) {
      // 每隔 24 格自然留出浅滩石桥方便横渡
      if (((tx % 24) + 24) % 24 <= 1 || ((ty % 24) + 24) % 24 <= 1) {
        ground = 'siege_stone';
        isBridge = true;
      } else {
        ground = 'water';
      }
    }
  }

  const tile = {
    x: tx,
    y: ty,
    biome,
    ground,
    variant: Math.floor(r * 3),
    isBridge,
    isCourtyard: false,
    isMountainPass: false,
    overheadMountain: false,
    tilled: false,
    watered: false,
    crop: null,
    rock: null,
    resource: null,
    ruin: null,
    building: null,
    beltItem: null,
  };

  // 连绵自然山体与天然关隘隘口（在常规零散资源前判定，确保山体厚重连片、关隘宽敞畅行！）
  const mtnEval = evaluateSurfaceMountain(seed, cx, cy, tx, ty, biome, ground, isBridge, strat, hilliness);
  if (mtnEval.isRock) {
    const rock = createMountainRock(tx, ty, biome, dist, seed, cx, cy, strat);
    tile.rock = rock;
    tile.resource = makeMountainRockResourceShim(rock);
    if (biome === 'bamboo' && !strat) tile.ground = 'mountain';
    return tile;
  }
  if (mtnEval.isPass) {
    tile.isMountainPass = true;
    // 关隘古道铺设自然风化石阶/山道；非主道边缘保留 ~35% 绿草过渡，减轻山脚碎石杂乱感
    if (mtnEval.onPassCenter && hash2d(tx, ty, seed + 8111) > 0.34) {
      tile.ground = 'siege_stone';
    } else if (tile.ground === 'grass' && hash2d(tx, ty, seed + 4421) > 0.35) {
      tile.ground = 'mountain';
    }
  }

  // v3.2.2/v3.2.3 表世界开阔平地彻底清空散落矿石与大石块（全部矿脉已自然埋入 2.5D 连绵山体与山崖边缘！）
  // 草地/荒野/雪原仅保留清爽自然植被，出生核心 10.5 格留出青绿呼吸草坪，竹林按团簇点缀更有“一步一景”层次！
  if (dist > 5.2 && ground !== 'water' && ground !== 'lava_moat' && !isBridge && !tile.isMountainPass) {
    if (strat === 'tropical_rainforest' && dist <= 30) {
      if (dist > 7.5 && n2 > 0.60 && r > 0.34) {
        const isBig = r > 0.72;
        tile.resource = { type: isBig ? 'pine' : 'bamboo', hp: isBig ? 140 : 80, maxHp: isBig ? 140 : 80 };
      }
      else if (r > 0.02 && r < 0.068) tile.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
      else if (r >= 0.068 && r < 0.105) tile.resource = { type: 'berry_bush', hp: 18, maxHp: 18, forage: true };
    } else if (strat === 'boreal_taiga' && dist <= 30) {
      if (dist > 7.8 && n1 > 0.62 && r > 0.44) tile.resource = { type: 'pine', hp: 135, maxHp: 135 };
      else if (r > 0.02 && r < 0.045) tile.resource = { type: 'berry_bush', hp: 18, maxHp: 18, forage: true };
    } else if (strat === 'emerald_swamp' && dist <= 30) {
      if (dist > 8.2 && n2 > 0.68 && r > 0.50) tile.resource = { type: 'bamboo', hp: 78, maxHp: 78 };
      else if (r > 0.02 && r < 0.062) tile.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
      else if (r >= 0.062 && r < 0.095) tile.resource = { type: 'wild_mushroom', hp: 14, maxHp: 14, forage: true };
    } else if ((strat === 'crimson_desert' || strat === 'polar_glacier' || strat === 'volcanic_caldera') && dist <= 30) {
      if (strat === 'crimson_desert' && ground === 'grass' && r < 0.25) {
        const isBam = r < 0.14;
        tile.resource = { type: isBam ? 'bamboo' : 'wild_herb', hp: isBam ? 75 : 18, maxHp: isBam ? 75 : 18, forage: !isBam };
      } else if (strat === 'polar_glacier' && r > 0.985) {
        tile.resource = { type: 'pine', hp: 140, maxHp: 140 };
      }
    } else if (biome === 'bamboo') {
      if (dist > 10.5) {
        if (n2 > 0.72 && r > 0.48) tile.resource = { type: 'bamboo', hp: 75, maxHp: 75 };
        else if (n1 > 0.78 && r > 0.72) tile.resource = { type: 'pine', hp: 135, maxHp: 135 };
        else if (r > 0.022 && r < 0.036) tile.resource = { type: 'berry_bush', hp: 18, maxHp: 18, forage: true };
        else if (r > 0.036 && r < 0.049) tile.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
      } else if (dist > 7.8) {
        // 呼吸带外沿仅保留极克制的低矮野生浆果与灵草，不挡青绿视野
        if (r > 0.022 && r < 0.031) tile.resource = { type: 'berry_bush', hp: 18, maxHp: 18, forage: true };
        else if (r > 0.036 && r < 0.044) tile.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
      }
    } else if (biome === 'mountain') {
      if (r > 0.968 && r <= 0.982) tile.resource = { type: 'pine', hp: 135, maxHp: 135 };
      else if (r > 0.982) tile.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
    } else if (biome === 'tundra') {
      if (r < 0.09) tile.resource = { type: 'pine', hp: 140, maxHp: 140 };
      else if (r > 0.978) tile.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
    } else if (biome === 'cursed') {
      if (r > 0.982) tile.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
    }
  }

  // 同一林带保留树木总数与既有生命值，山门外的背风坡才混生枫树和橡树。
  if ((tile.resource?.type==='pine'||tile.resource?.type==='bamboo') && dist>12 && biome!=='tundra' && ground==='grass') {
    const stand=valueNoise(tx,ty,4,seed+18427)*.63+hash2d(tx,ty,seed+18433)*.37;
    if (stand<.24) tile.resource.type='oak';
    else if (stand>.76) tile.resource.type='tree';
  }
  return tile;
}

function generateCavernTile(world, tx, ty) {
  const seed = world.seed;
  const cx = world.spawnX;
  const cy = world.spawnY;
  const dist = Math.hypot(tx - cx, ty - cy);
  const r = hash2d(tx, ty, seed);
  const n = valueNoise(tx, ty, 7, seed + 55);
  const tunnel = valueNoise(tx, ty, 13, seed + 2027);

  const tile = {
    x: tx,
    y: ty,
    biome: 'cavern',
    ground: 'cavern',
    variant: 0,
    tilled: false,
    watered: false,
    crop: null,
    resource: null,
    ruin: null,
    building: null,
    beltItem: null,
  };

  if (dist > 4.2) {
    const cavReserves = () => Math.min(1800, 220 + Math.floor(dist * 2.8 + hash2d(tx, ty, seed + 666) * 160));
    // 外域自动穿插平滑溶洞通道 (tunnel 接近 0.5 处为畅通暗道)
    const isTunnel = dist > 38 && Math.abs(tunnel - 0.5) < 0.09;
    if (!isTunnel) {
      if (world.seamVersion === SEAM_VERSION) {
        const deposit = veinAt(tx, ty, seed, dist);
        if (deposit) tile.resource = deposit;
        else if (n < 0.34) tile.resource = { type:'stone', hp:70, maxHp:70 };
        return tile;
      }
      if (n < 0.34) tile.resource = { type: 'stone', hp: 70, maxHp: 70 };
      else if (r < 0.09) tile.resource = { type: 'spirit_ore', hp: 100, maxHp: 100, vein: true, reserves: cavReserves() };
      else if (r < 0.15) tile.resource = { type: 'iron_ore', hp: 90, maxHp: 90, vein: true, reserves: cavReserves() };
      else if (r < 0.20) tile.resource = { type: 'copper_ore', hp: 90, maxHp: 90, vein: true, reserves: cavReserves() };
      else if (r < 0.24) tile.resource = { type: 'coal', hp: 70, maxHp: 70, vein: true, reserves: cavReserves() };
    }
  }
  return tile;
}

// 在单个外域区块内安全雕筑一座 5×4 可入室现代废墟建筑（绝不跨区块裁剪！）
function stampOuterChunkRuin(chunk, world) {
  const bx = 5, by = 5, bw = 5, bh = 4;
  // 确保区块内部该区域没有水域或山体岩壁
  for (let dy = -1; dy <= bh; dy++) {
    for (let dx = -1; dx <= bw; dx++) {
      const t = chunk.tiles[(by + dy) * CHUNK_SIZE + (bx + dx)];
      if (!t || t.ground === 'water' || t.building || t.rock) return;
    }
  }
  const h = hash2d(chunk.cx, chunk.cy, world.seed + 7777);
  const pick = RUIN_KINDS[Math.floor(h * RUIN_KINDS.length)];
  const shelves = RUIN_SHELVES[pick.kind] || ['旧世货架', '零件柜', '储物箱'];
  const doorLx = bx + 2;

  for (let dy = -1; dy <= bh; dy++) {
    for (let dx = -1; dx <= bw; dx++) {
      const lx = bx + dx, ly = by + dy;
      const t = chunk.tiles[ly * CHUNK_SIZE + lx];
      if (dx < 0 || dx >= bw || dy < 0 || dy >= bh) {
        t.ground = 'ruins_plain';
        t.biome = 'ruins';
        t.resource = null;
        continue;
      }
      const isSouthDoor = (dy === bh - 1) && lx === doorLx;
      const isWall = !isSouthDoor && (dx === 0 || dx === bw - 1 || dy === 0 || dy === bh - 1);
      t.biome = 'ruins';
      t.ground = isWall ? 'ruin_wall' : 'ruin_floor';
      t.resource = null;
      t.ruin = null;
      t.ruinBuilding = null;
    }
  }
  chunk.tiles[by * CHUNK_SIZE + bx].ruinBuilding = { kind: pick.kind, name: pick.name, w: bw, h: bh };
  const shelfLocal = [[bx + 1, by + 1], [bx + 3, by + 1], [bx + 3, by + 2]];
  for (let i = 0; i < shelfLocal.length; i++) {
    const [sx, sy] = shelfLocal[i];
    chunk.tiles[sy * CHUNK_SIZE + sx].ruin = {
      kind: pick.kind,
      name: shelves[i % shelves.length],
      parentName: pick.name,
      looted: false,
      interior: true,
    };
  }
}

// 在外域荒野/深层地宫区块内点缀隐藏秘宝祭坛 (tomb_chest)
function stampOuterTreasureShrine(chunk, world, dist) {
  const cxL = 8, cyL = 8;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const t = chunk.tiles[(cyL + dy) * CHUNK_SIZE + (cxL + dx)];
      if (!t || t.ground === 'water' || t.building || t.rock) return;
    }
  }
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const t = chunk.tiles[(cyL + dy) * CHUNK_SIZE + (cxL + dx)];
      t.ground = 'siege_stone';
      t.resource = null;
      t.ruin = null;
    }
  }
  const tier = dist > 150 ? 3 : 2;
  const centerTile = chunk.tiles[cyL * CHUNK_SIZE + cxL];
  centerTile.building = {
    id: 'tomb_chest',
    dir: 2,
    hp: 240,
    maxHp: 240,
    looted: false,
    tier,
    chamberName: world.layerType === 'cavern' ? '深脉秘窟' : '荒野古宝坛',
  };
  if (world.layerType === 'cavern') {
    chunk.tiles[(cyL - 1) * CHUNK_SIZE + (cxL - 1)].building = { id: 'campfire', dir: 1, hp: 140, maxHp: 140 };
  }
}

export function ensureChunk(world, cx, cy) {
  const key = `${cx},${cy}`;
  let chunk = world.chunks.get(key);
  if (chunk) return chunk;

  const tiles = new Array(CHUNK_SIZE * CHUNK_SIZE);
  const isSurface = world.layerType === 'surface';
  for (let ly = 0; ly < CHUNK_SIZE; ly++) {
    const ty = cy * CHUNK_SIZE + ly;
    for (let lx = 0; lx < CHUNK_SIZE; lx++) {
      const tx = cx * CHUNK_SIZE + lx;
      tiles[ly * CHUNK_SIZE + lx] = isSurface
        ? generateSurfaceTile(world, tx, ty)
        : generateCavernTile(world, tx, ty);
    }
  }
  chunk = makeChunkObj(cx, cy, tiles);

  // 仅对核心区之外的无限外域区块生成外域废墟城镇与隐藏宝坛
  const isCoreChunk = cx >= 0 && cy >= 0 && cx < Math.ceil(MAP_W / CHUNK_SIZE) && cy < Math.ceil(MAP_H / CHUNK_SIZE);
  if (!isCoreChunk) {
    const midTx = cx * CHUNK_SIZE + 8;
    const midTy = cy * CHUNK_SIZE + 8;
    const dist = Math.hypot(midTx - world.spawnX, midTy - world.spawnY);
    const midTile = tiles[8 * CHUNK_SIZE + 8];
    if (isSurface) {
      if (midTile.biome === 'ruins' && hash2d(cx, cy, world.seed + 8888) < 0.62) {
        stampOuterChunkRuin(chunk, world);
      } else if (dist > 48 && midTile.ground !== 'water' && hash2d(cx, cy, world.seed + 9999) < 0.14) {
        stampOuterTreasureShrine(chunk, world, dist);
      }
    } else if (dist > 45 && hash2d(cx, cy, world.seed + 7171) < 0.16) {
      stampOuterTreasureShrine(chunk, world, dist);
    }
  }

  if (world._persistedSpawnedChunks?.has(key)) {
    chunk.entitiesSpawned = true;
  }
  world.chunks.set(key, chunk);
  // 若新生成的区块含外域神龛金箱等建筑或耕地作物，自动纳入 60FPS 空间索引（仅电网/灵柱/大殿建筑标脏）
  const hasBldIdx = world._buildingCoords instanceof Set;
  const hasCropIdx = world._cropCoords instanceof Set;
  const hasTilledIdx = world._tilledCoords instanceof Set;
  if (hasBldIdx || hasCropIdx || hasTilledIdx) {
    if (hasBldIdx && !(world._buildingIdByCoord instanceof Map)) {
      world._buildingIdByCoord = new Map();
    }
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (!t) continue;
      const k = `${t.x},${t.y}`;
      if (hasBldIdx && t.building) {
        const sig = t.building.blueprint ? `${t.building.id}:bp` : t.building.id;
        world._buildingCoords.add(k);
        world._buildingIdByCoord.set(k, sig);
        if (isPowerOrFormationBuildingId(t.building.id)) world._powerGridDirty = true;
        if (isFormationBuildingId(t.building.id)) world._formationDirty = true;
      }
      if (hasCropIdx && t.crop) {
        world._cropCoords.add(k);
      }
      if (hasTilledIdx && (t.tilled || t.crop)) {
        world._tilledCoords.add(k);
      }
    }
  }
  return chunk;
}

export function getTile(world, tx, ty, create = true) {
  if (!world) return null;
  if (!world.isInfinite) {
    if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return null;
    return world.tiles[ty]?.[tx] || null;
  }
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  const cx = Math.floor(ix / CHUNK_SIZE);
  const cy = Math.floor(iy / CHUNK_SIZE);
  const key = `${cx},${cy}`;
  let chunk = world.chunks.get(key);
  if (!chunk) {
    if (!create) return null;
    chunk = ensureChunk(world, cx, cy);
  }
  const lx = ix - cx * CHUNK_SIZE;
  const ly = iy - cy * CHUNK_SIZE;
  return chunk.tiles[ly * CHUNK_SIZE + lx] || null;
}

const POWER_FORMATION_EXTRA_IDS = new Set([
  'spirit_pillar', 'sect_palace', 'pass_gatehouse', 'warning_bell', 'resonance_furnace',
  'sprinkler', 'drone_hub', 'academy',
  'alchemy_stove', 'wonder_taiji', 'wonder_stargate', 'arrow_turret',
  'tesla_turret', 'wind_gen', 'solar_bagua', 'spirit_reactor',
  'drill', 'furnace', 'assembler', 'collector', 'belt', 'splitter',
]);

function stripBlueprintSuffix(sig) {
  if (typeof sig !== 'string') return '';
  return sig.endsWith(':bp') ? sig.slice(0, -3) : sig;
}

function isPowerOrFormationBuildingId(sigOrId) {
  const id = stripBlueprintSuffix(sigOrId);
  if (!id) return false;
  if (POWER_FORMATION_EXTRA_IDS.has(id)) return true;
  const def = BUILDINGS?.[id];
  return !!(def && (def.powerGen || def.powerUse || def.isMachine || def.scienceRate));
}

function isFormationBuildingId(sigOrId) {
  const id = stripBlueprintSuffix(sigOrId);
  return id === 'spirit_pillar' || id === 'sect_palace' || id === 'pass_gatehouse';
}

// 60FPS 建筑空间索引同步助手（精准隔离电网脏标记：农田播种/浇水/收获不再误置 _powerGridDirty！）
export function syncBuildingIndexForTile(world, tile) {
  if (!world || !tile) return;
  if (!(world._buildingCoords instanceof Set)) {
    world._buildingCoords = new Set();
  }
  if (!(world._buildingIdByCoord instanceof Map)) {
    world._buildingIdByCoord = new Map();
  }
  const k = `${tile.x},${tile.y}`;
  const prevSig = world._buildingIdByCoord.get(k) || null;
  const nextSig = tile.building
    ? (tile.building.blueprint ? `${tile.building.id}:bp` : tile.building.id)
    : null;
  if (nextSig) {
    world._buildingCoords.add(k);
    world._buildingIdByCoord.set(k, nextSig);
  } else {
    world._buildingCoords.delete(k);
    buildingOffsets.get(world._buildingCoords)?.delete(k);
    world._buildingIdByCoord.delete(k);
  }
  if (prevSig !== nextSig) {
    world._buildingVersion = (world._buildingVersion || 0) + 1;
    if (isPowerOrFormationBuildingId(prevSig) || isPowerOrFormationBuildingId(nextSig)) {
      world._powerGridDirty = true;
    }
    if (isFormationBuildingId(prevSig) || isFormationBuildingId(nextSig)) {
      world._formationDirty = true;
    }
    const prevId = stripBlueprintSuffix(prevSig);
    const nextId = stripBlueprintSuffix(nextSig);
    if (world.layerType === 'siege' || SiegeOrders.SIEGE_BREACH_BUILDINGS.has(prevId) ||
        SiegeOrders.SIEGE_BREACH_BUILDINGS.has(nextId)) {
      SiegeOrders.invalidateSiegeFlowCache(world);
    }
    const affectsTopology =
      isMultiBlockRelevantBuildingId(prevId) ||
      isMultiBlockRelevantBuildingId(nextId) ||
      (Array.isArray(world.multiBlockRooms) && world.multiBlockRooms.length > 0 && (_isSolidBuildingId(prevId) || _isSolidBuildingId(nextId)));
    if (affectsTopology) {
      world._multiBlockDirty = true;
      if (!(world._suppressMultiBlockAutoRecompute > 0)) {
        recomputeMultiBlockStructures(world);
      }
    }
  }
}

export function rebuildBuildingIndex(world) {
  if (!world) return;
  const set = new Set();
  const idMap = new Map();
  forEachLoadedTile(world, (t) => {
    if (t?.building) {
      const k = `${t.x},${t.y}`;
      set.add(k);
      idMap.set(k, t.building.blueprint ? `${t.building.id}:bp` : t.building.id);
    }
  });
  world._buildingCoords = set;
  world._buildingIdByCoord = idMap;
  world._buildingVersion = (world._buildingVersion || 0) + 1;
  if (world.layerType === 'siege') SiegeOrders.invalidateSiegeFlowCache(world);
  world._powerGridDirty = true;
  world._formationDirty = true;
}

// 缓存位置的解码结果，不缓存地块本身。卸载区块、原地换砖和读档后仍访问当前对象。
const buildingOffsets=new WeakMap();
function decodeBuildingKey(key) {
  const at=key.indexOf(','),x=Number(key.slice(0,at)),y=Number(key.slice(at+1));
  const cx=Math.floor(x/CHUNK_SIZE),cy=Math.floor(y/CHUNK_SIZE);
  return {x,y,chunk:cx+','+cy,slot:(y-cy*CHUNK_SIZE)*CHUNK_SIZE+x-cx*CHUNK_SIZE};
}
export function forEachBuildingTile(world, fn) {
  if (!world || typeof fn !== 'function') return;
  if (!(world._buildingCoords instanceof Set)) {
    rebuildBuildingIndex(world);
  }
  const keys=world._buildingCoords;
  let offsets=buildingOffsets.get(keys);
  if(!offsets || offsets.size>keys.size*2+128)buildingOffsets.set(keys,offsets=new Map());
  for (const key of keys) {
    let p=offsets.get(key);
    if(!p)offsets.set(key,p=decodeBuildingKey(key));
    const tile=world.isInfinite ? world.chunks.get(p.chunk)?.tiles[p.slot] :
      (p.x>=0&&p.y>=0&&p.x<world.width&&p.y<world.height?world.tiles[p.y]?.[p.x]:null);
    if (!tile?.building) {
      const prevSig = world._buildingIdByCoord?.get(key) || null;
      world._buildingCoords.delete(key);
      offsets.delete(key);
      world._buildingIdByCoord?.delete(key);
      world._buildingVersion = (world._buildingVersion || 0) + 1;
      if (world.layerType === 'siege') SiegeOrders.invalidateSiegeFlowCache(world);
      if (isPowerOrFormationBuildingId(prevSig)) world._powerGridDirty = true;
      if (isFormationBuildingId(prevSig)) world._formationDirty = true;
      if (isMultiBlockRelevantBuildingId(stripBlueprintSuffix(prevSig))) world._multiBlockDirty = true;
      continue;
    }
    fn(tile);
  }
}

// 60FPS 农田/灵植增量空间索引（O(crops) 与 O(tilled) 遍历，彻底消灭每帧 9,216 格全图扫描！）
export function syncCropIndexForTile(world, tile) {
  if (!world || !tile) return;
  if (!(world._cropCoords instanceof Set)) {
    world._cropCoords = new Set();
  }
  if (!(world._tilledCoords instanceof Set)) {
    world._tilledCoords = new Set();
  }
  const k = `${tile.x},${tile.y}`;
  if (tile.crop) {
    world._cropCoords.add(k);
  } else {
    world._cropCoords.delete(k);
  }
  if (tile.tilled || tile.crop) {
    world._tilledCoords.add(k);
  } else {
    world._tilledCoords.delete(k);
  }
}

export function rebuildCropIndex(world) {
  if (!world) return;
  const cropSet = new Set();
  const tilledSet = new Set();
  forEachLoadedTile(world, (t) => {
    if (!t) return;
    const k = `${t.x},${t.y}`;
    if (t.crop) cropSet.add(k);
    if (t.tilled || t.crop) tilledSet.add(k);
  });
  world._cropCoords = cropSet;
  world._tilledCoords = tilledSet;
}

export function forEachCropTile(world, fn) {
  if (!world || typeof fn !== 'function') return;
  if (!(world._cropCoords instanceof Set)) {
    rebuildCropIndex(world);
  }
  for (const key of world._cropCoords) {
    const comma = key.indexOf(',');
    const tx = Number(key.slice(0, comma));
    const ty = Number(key.slice(comma + 1));
    const tile = getTile(world, tx, ty, false);
    if (!tile?.crop) {
      world._cropCoords.delete(key);
      continue;
    }
    fn(tile);
  }
}

export function forEachTilledTile(world, fn) {
  if (!world || typeof fn !== 'function') return;
  if (!(world._tilledCoords instanceof Set)) {
    rebuildCropIndex(world);
  }
  for (const key of world._tilledCoords) {
    const comma = key.indexOf(',');
    const tx = Number(key.slice(0, comma));
    const ty = Number(key.slice(comma + 1));
    const tile = getTile(world, tx, ty, false);
    if (!tile || (!tile.tilled && !tile.crop)) {
      world._tilledCoords.delete(key);
      continue;
    }
    fn(tile);
  }
}

export function markTileDirty(world, tileOrTx, maybeTy) {
  if (!world) return;
  const terrainVersion = world._siegeTerrainVer;
  let tx, ty, tileObj = null;
  if (tileOrTx && typeof tileOrTx === 'object') {
    tileObj = tileOrTx;
    tx = tileOrTx.x;
    ty = tileOrTx.y;
  } else if (Number.isInteger(tileOrTx) && Number.isInteger(maybeTy)) {
    tx = tileOrTx;
    ty = maybeTy;
    tileObj = getTile(world, tx, ty, false);
  } else {
    return;
  }
  if (tileObj) {
    syncBuildingIndexForTile(world, tileObj);
    syncCropIndexForTile(world, tileObj);
  } else if (world._buildingCoords?.has(`${tx},${ty}`)) {
    const prevSig = world._buildingIdByCoord?.get(`${tx},${ty}`) || null;
    if (isPowerOrFormationBuildingId(prevSig)) world._powerGridDirty = true;
    if (isFormationBuildingId(prevSig)) world._formationDirty = true;
    if (isMultiBlockRelevantBuildingId(stripBlueprintSuffix(prevSig))) world._multiBlockDirty = true;
  }
  // 地形、矿岩和建筑副格也能改变可通行性。建筑索引若已失效过流场则不重复处理。
  if (world.layerType === 'siege' && terrainVersion === world._siegeTerrainVer) {
    SiegeOrders.invalidateSiegeFlowCache(world);
  }
  if (!world.isInfinite) return;
  world.modifiedKeys.add(`${tx},${ty}`);
  const cx = Math.floor(tx / CHUNK_SIZE);
  const cy = Math.floor(ty / CHUNK_SIZE);
  world.activeChunks.add(`${cx},${cy}`);
}

export function forEachLoadedTile(world, fn) {
  if (!world || typeof fn !== 'function') return;
  if (world.isInfinite && world.chunks) {
    for (const chunk of world.chunks.values()) {
      const arr = chunk.tiles;
      for (let i = 0; i < arr.length; i++) fn(arr[i]);
    }
    return;
  }
  for (let y = 0; y < world.height; y++) {
    const row = world.tiles[y];
    if (!row) continue;
    for (let x = 0; x < world.width; x++) fn(row[x]);
  }
}

export function forEachActiveChunkTile(world, fn) {
  if (!world || typeof fn !== 'function') return;
  if (world.isInfinite && world.chunks) {
    if (world.activeChunks && world.activeChunks.size > 0) {
      for (const key of world.activeChunks) {
        const chunk = world.chunks.get(key);
        if (!chunk) continue;
        const arr = chunk.tiles;
        for (let i = 0; i < arr.length; i++) fn(arr[i]);
      }
      return;
    }
    forEachLoadedTile(world, fn);
    return;
  }
  forEachLoadedTile(world, fn);
}

// 透明兼容 Proxy：支持 world.tiles[ty]?.[tx]（含任意负坐标！）及 for (const row of world.tiles) 全区块遍历！
function attachTilesProxy(world) {
  const rowProxyCache = new Map();
  const getRowProxy = (ty) => {
    let rp = rowProxyCache.get(ty);
    if (rp) return rp;
    rp = new Proxy({}, {
      get(_t, prop) {
        if (typeof prop === 'string') {
          const tx = Number(prop);
          if (Number.isInteger(tx)) return getTile(world, tx, ty, false);
        }
        if (prop === 'length') return world.width;
        if (prop === Symbol.iterator) {
          return function* () {
            for (const ch of world.chunks.values()) {
              const ly = ty - ch.cy * CHUNK_SIZE;
              if (ly >= 0 && ly < CHUNK_SIZE) {
                const base = ly * CHUNK_SIZE;
                for (let lx = 0; lx < CHUNK_SIZE; lx++) yield ch.tiles[base + lx];
              }
            }
          };
        }
        return undefined;
      },
    });
    if (rowProxyCache.size > 512) rowProxyCache.clear();
    rowProxyCache.set(ty, rp);
    return rp;
  };

  world.tiles = new Proxy([], {
    get(_t, prop) {
      if (prop === Symbol.iterator) {
        return function* () {
          for (const ch of world.chunks.values()) {
            for (let ly = 0; ly < CHUNK_SIZE; ly++) {
              yield ch.rows[ly];
            }
          }
        };
      }
      if (prop === 'length') return world.height;
      if (typeof prop === 'string') {
        const ty = Number(prop);
        if (Number.isInteger(ty)) return getRowProxy(ty);
      }
      return undefined;
    },
  });

  // 即使外部代码直接 JSON.stringify(world)，也自动产出极速轻量增量存档！
  world.toJSON = () => serializeWorld(world);
  return world;
}

// 增量存档只写发生过变化的格子。重放这些格子前必须先还原同一份地表底图，
// 尤其不能在荒野档未改动过的出生点生成旧宗的主殿和客舍。
function surfaceGeneration(source) {
  const options = { wildernessStart: source.wildernessStart === true };
  for (const key of ['landingSite', 'mapStrategy', 'hilliness', 'planetBiomeId']) {
    const value = source[key];
    if (typeof value === 'string' && /^[a-zA-Z0-9_]{1,64}$/.test(value)) options[key] = value;
  }
  const biome = source.planetBiomeName;
  if (typeof biome === 'string' && biome.length <= 64 && !/[<>&]/.test(biome)) options.planetBiomeName = biome;
  for (const key of ['planetLon', 'planetLat', 'planetTempC']) {
    if (Number.isFinite(source[key])) options[key] = source[key];
  }
  return options;
}

export function serializeWorld(world) {
  if (!world) return null;
  if (!world.isInfinite) return world;

  const seen = new Set();
  const modifiedTiles = [];

  const packTile = (t) => {
    if (!t) return;
    const k = `${t.x},${t.y}`;
    if (seen.has(k)) return;
    seen.add(k);
    const patch = {
      ground: t.ground,
      biome: t.biome,
      tilled: !!t.tilled,
      watered: !!t.watered,
      crop: t.crop || null,
      rock: t.rock || null,
      resource: t.resource || null,
      ruin: t.ruin || null,
      building: t.building || null,
      beltItem: t.beltItem || null,
      isCourtyard: !!t.isCourtyard,
      isBridge: !!t.isBridge,
    };
    if (Number.isInteger(t.bWidth) && t.bWidth > 1) patch.bWidth = t.bWidth;
    if (Number.isInteger(t.bHeight) && t.bHeight > 1) patch.bHeight = t.bHeight;
    if (hasBuildingPart(t)) {
      patch.buildingPartOf = { ox: t.buildingPartOf.ox, oy: t.buildingPartOf.oy, id: t.buildingPartOf.id };
    }
    if (t.overheadMountain) patch.overheadMountain = true;
    if (t.isMountainPass) patch.isMountainPass = true;
    if (t.subterraneanSpring) patch.subterraneanSpring = true;
    if (t.artificialRock) patch.artificialRock = true;
    if (t.terraformed) patch.terraformed = true;
    if (typeof t.minedRockType === 'string' && VALID_ROCK_TYPES.has(t.minedRockType)) {
      patch.minedRockType = t.minedRockType;
    }
    if (hasReservedFootprint(t)) patch.megaFootprint = { ...t.megaFootprint };
    if (t.ruinBuilding) patch.ruinBuilding = t.ruinBuilding;
    if (t.spiritInfused) patch.spiritInfused = true;
    if (t.landmark) patch.landmark = t.landmark;
    if (typeof t.moisture === 'number') patch.moisture = Math.round(t.moisture * 100) / 100;
    modifiedTiles.push([t.x, t.y, patch]);
  };

  // 1. 所有显式标记脏格
  if (world.modifiedKeys) {
    for (const k of world.modifiedKeys) {
      const [sx, sy] = k.split(',');
      const t = getTile(world, Number(sx), Number(sy), false);
      if (t) packTile(t);
    }
  }
  // 2. 兜底扫描所有已加载区块中带建筑、作物、耕地、传送带物品、已搜刮废墟、掏山洞厅、受损山岩、已采矿脉溯源、永久改造地形或巨构占位的格子
  forEachLoadedTile(world, (t) => {
    if (
      t.building || hasBuildingPart(t) || t.crop || t.tilled || t.beltItem || t.ruin?.looted ||
      t.overheadMountain || t.terraformed || t.artificialRock || t.minedRockType || hasReservedFootprint(t) ||
      t.ground === 'glassed_crater' || t.ground === 'reclaimed_land' || t.ground === 'spirit_rift' ||
      (t.rock && (t.rock.hp < t.rock.maxHp || t.rock.drillReserves !== undefined))
    ) {
      packTile(t);
    }
  });

  // 3. 持久化所有已刷怪区块键（合并之前存档未重访的已刷怪区块，彻底杜绝读档重复刷怪！）
  const spawnedSet = new Set(world._persistedSpawnedChunks || []);
  if (world.chunks) {
    for (const ch of world.chunks.values()) {
      if (ch?.entitiesSpawned && ch.key) spawnedSet.add(ch.key);
    }
  }
  const spawnedChunks = Array.from(spawnedSet);

  return {
    isInfinite: true,
    layerType: world.layerType || 'surface',
    ...(world.layerType === 'cavern' && world.seamVersion === SEAM_VERSION ? { seamVersion: SEAM_VERSION } : {}),
    seed: Number.isFinite(world.seed) ? world.seed : 2026,
    humbleStart: !!world.humbleStart,
    ...(world.layerType === 'cavern' ? {} : surfaceGeneration(world)),
    width: world.width,
    height: world.height,
    spawnX: world.spawnX,
    spawnY: world.spawnY,
    landmarks: world.landmarks || null,
    ultimateQuest: world.ultimateQuest || null,
    tombChambers: world.tombChambers || null,
    dragonSpawn: world.dragonSpawn || null,
    spawnedChunks,
    modifiedTiles,
  };
}

const MODIFIED_TILE_COORD_KEY_RE = /^-?\d+,-?\d+$/;

// P0-14 权威坐标键校验：仅放行严格整数坐标串 /^-?\d+,-?\d+$/ 且解析值为安全整数（单源供 world.js 与 game.js 复用）
export function isValidModifiedTileCoordKey(key) {
  if (typeof key !== 'string' || !MODIFIED_TILE_COORD_KEY_RE.test(key)) return false;
  const comma = key.indexOf(',');
  const x = Number(key.slice(0, comma));
  const y = Number(key.slice(comma + 1));
  return Number.isSafeInteger(x) && Number.isSafeInteger(y);
}

const _FORBIDDEN_PATCH_KEYS = new Set([
  '__proto__', 'prototype', 'constructor', 'toString', 'valueOf', 'toJSON',
]);

function _hasForbiddenOwnKey(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const names = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < names.length; i++) {
    if (_FORBIDDEN_PATCH_KEYS.has(names[i])) return true;
  }
  return false;
}

function isValidModifiedTilePatch(patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)
      || Object.prototype.toString.call(patch) !== '[object Object]') {
    return false;
  }
  if (_hasForbiddenOwnKey(patch)) return false;
  if (Object.prototype.hasOwnProperty.call(patch, 'rock') && patch.rock !== undefined) {
    if (patch.rock !== null) {
      const r = patch.rock;
      if (typeof r !== 'object' || Array.isArray(r) || Object.prototype.toString.call(r) !== '[object Object]') {
        return false;
      }
      if (_hasForbiddenOwnKey(r)) return false;
      if (typeof r.type !== 'string' || !VALID_ROCK_TYPES.has(r.type)) return false;
      if (typeof r.hp !== 'number' || !Number.isFinite(r.hp) || r.hp < 0) return false;
      if (typeof r.maxHp !== 'number' || !Number.isFinite(r.maxHp) || r.maxHp <= 0) return false;
      // #18 钻机山岩储量强校验：若存在必须为正有限安全整数（严拒 0/负数/小数/字符串）
      if (Object.prototype.hasOwnProperty.call(r, 'drillReserves') && r.drillReserves !== undefined) {
        if (typeof r.drillReserves !== 'number' || !Number.isSafeInteger(r.drillReserves) || r.drillReserves <= 0) {
          return false;
        }
      }
    }
  }
  // #15 已采掘矿脉类型校验：若存在且非 null 必须属于 VALID_ROCK_TYPES
  if (Object.prototype.hasOwnProperty.call(patch, 'minedRockType') && patch.minedRockType !== undefined && patch.minedRockType !== null) {
    if (typeof patch.minedRockType !== 'string' || !VALID_ROCK_TYPES.has(patch.minedRockType)) return false;
  }
  // #18 顶层可选 drillReserves 同步按正有限安全整数校验
  if (Object.prototype.hasOwnProperty.call(patch, 'drillReserves') && patch.drillReserves !== undefined && patch.drillReserves !== null) {
    if (typeof patch.drillReserves !== 'number' || !Number.isSafeInteger(patch.drillReserves) || patch.drillReserves <= 0) return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'ground') && patch.ground !== undefined) {
    if (typeof patch.ground !== 'string' || !VALID_TERRAINS.has(patch.ground)) return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'overheadMountain') && patch.overheadMountain !== undefined) {
    if (typeof patch.overheadMountain !== 'boolean') return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'isMountainPass') && patch.isMountainPass !== undefined) {
    if (typeof patch.isMountainPass !== 'boolean') return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'subterraneanSpring') && patch.subterraneanSpring !== undefined) {
    if (typeof patch.subterraneanSpring !== 'boolean') return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'artificialRock') && patch.artificialRock !== undefined) {
    if (typeof patch.artificialRock !== 'boolean') return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'terraformed') && patch.terraformed !== undefined) {
    if (typeof patch.terraformed !== 'boolean') return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'megaFootprint') && patch.megaFootprint !== undefined && patch.megaFootprint !== null) {
    const fp = patch.megaFootprint;
    if (typeof fp !== 'object' || Array.isArray(fp) || Object.prototype.toString.call(fp) !== '[object Object]') return false;
    if (_hasForbiddenOwnKey(fp)) return false;
    if (typeof fp.id !== 'string' || fp.id.length === 0 || fp.id.length > 120) return false;
    if (fp.anchorTx !== undefined && (typeof fp.anchorTx !== 'number' || !Number.isSafeInteger(fp.anchorTx))) return false;
    if (fp.anchorTy !== undefined && (typeof fp.anchorTy !== 'number' || !Number.isSafeInteger(fp.anchorTy))) return false;
    if (fp.solid !== undefined && typeof fp.solid !== 'boolean') return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'bWidth') && patch.bWidth !== undefined && patch.bWidth !== null) {
    if (typeof patch.bWidth !== 'number' || !Number.isSafeInteger(patch.bWidth) || patch.bWidth < 1 || patch.bWidth > 8) return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'bHeight') && patch.bHeight !== undefined && patch.bHeight !== null) {
    if (typeof patch.bHeight !== 'number' || !Number.isSafeInteger(patch.bHeight) || patch.bHeight < 1 || patch.bHeight > 8) return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'buildingPartOf') && patch.buildingPartOf !== undefined && patch.buildingPartOf !== null) {
    const bp = patch.buildingPartOf;
    if (typeof bp !== 'object' || Array.isArray(bp) || Object.prototype.toString.call(bp) !== '[object Object]') return false;
    if (_hasForbiddenOwnKey(bp)) return false;
    if (typeof bp.ox !== 'number' || !Number.isSafeInteger(bp.ox)) return false;
    if (typeof bp.oy !== 'number' || !Number.isSafeInteger(bp.oy)) return false;
    if (typeof bp.id !== 'string' || bp.id.length === 0 || bp.id.length > 80) return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'supplyCrate') && patch.supplyCrate !== undefined && patch.supplyCrate !== null) {
    if (typeof patch.supplyCrate !== 'object' || Array.isArray(patch.supplyCrate)) return false;
  }
  return true;
}

// P0-14 权威 modifiedTiles 容器校验：支持元组数组 [int x, int y, plainObj] 或严格整数坐标字典 { "x,y": plainObj }
export function isValidModifiedTilesContainer(mt) {
  if (!mt || typeof mt !== 'object') return false;
  if (Array.isArray(mt)) {
    for (const row of mt) {
      if (!Array.isArray(row) || row.length < 3) return false;
      if (typeof row[0] !== 'number' || !Number.isSafeInteger(row[0])) return false;
      if (typeof row[1] !== 'number' || !Number.isSafeInteger(row[1])) return false;
      if (!isValidModifiedTilePatch(row[2])) return false;
    }
    return true;
  }
  if (Object.prototype.toString.call(mt) !== '[object Object]') return false;
  for (const [key, patch] of Object.entries(mt)) {
    if (!isValidModifiedTileCoordKey(key)) return false;
    if (!isValidModifiedTilePatch(patch)) return false;
  }
  return true;
}

const MAX_LEGACY_GRID_DIM = 128;

// P0 奇观水合权威过滤：剔除 null/非纯对象/原型污染键/非法 id 或非安全整数坐标，防止下游 landmarks.js 与 renderer.js 崩溃
export function sanitizeWorldLandmarks(rawLandmarks) {
  if (!Array.isArray(rawLandmarks)) return null;
  const cleaned = [];
  for (let i = 0; i < rawLandmarks.length; i++) {
    const lm = rawLandmarks[i];
    if (!lm || typeof lm !== 'object' || Array.isArray(lm) || Object.prototype.toString.call(lm) !== '[object Object]') {
      continue;
    }
    if (_hasForbiddenOwnKey(lm)) continue;
    if (typeof lm.id !== 'string' || lm.id.trim().length === 0 || lm.id.length > 80) continue;
    if (typeof lm.tx !== 'number' || !Number.isSafeInteger(lm.tx) || typeof lm.ty !== 'number' || !Number.isSafeInteger(lm.ty)) {
      continue;
    }
    cleaned.push({
      ...lm,
      id: lm.id.trim(),
      tx: lm.tx,
      ty: lm.ty,
      discovered: Boolean(lm.discovered),
    });
  }
  return cleaned;
}

function replayLandmarkFootprintsSafe(world, savedLandmarks) {
  const validLandmarks = sanitizeWorldLandmarks(savedLandmarks);
  if (!world || !validLandmarks || validLandmarks.length === 0) return;
  if (typeof Landmarks?.replayLandmarkTerrainFootprints === 'function') {
    try {
      Landmarks.replayLandmarkTerrainFootprints(world, validLandmarks);
      return;
    } catch (_) {}
  }
  // 兜底：若奇观模块尚未提供 replayLandmarkTerrainFootprints，至少确定性清理奇观周边山岩与阻挡杂物（不动建筑）
  for (const lm of validLandmarks) {
    if (!Number.isFinite(lm?.tx) || !Number.isFinite(lm?.ty)) continue;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const lt = getTile(world, lm.tx + dx, lm.ty + dy, true);
        if (!lt || lt.building) continue;
        clearMountainRock(lt);
        if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && lt.ground !== 'water') {
          if (lt.resource && !lt.resource.vein) lt.resource = null;
          if (!lt.landmark && lm.id) lt.landmark = lm.id;
        }
      }
    }
  }
}

export function hydrateWorld(data) {
  if (!data) return null;
  if (typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('[world] Invalid serialized world payload: expected plain object');
  }

  // P0-14 & v3.3.1 P0：严格前置校验 tiles（必须真实行数组且 <= 128）、chunks 与 modifiedTiles 结构，防 1e20 冻死并绝不静默丢弃建筑！
  if (data.tiles !== undefined) {
    if (!Array.isArray(data.tiles) || data.tiles.length === 0 || data.tiles.length > MAX_LEGACY_GRID_DIM) {
      throw new Error(`[world] Invalid tiles payload: expected non-empty array with height <= ${MAX_LEGACY_GRID_DIM}`);
    }
    for (let y = 0; y < data.tiles.length; y++) {
      const row = data.tiles[y];
      if (row === null || row === undefined) continue;
      if (!Array.isArray(row) || row.length > MAX_LEGACY_GRID_DIM) {
        throw new Error(`[world] Invalid tiles row at y=${y}: expected Array with length <= ${MAX_LEGACY_GRID_DIM}`);
      }
    }
  }
  if (data.chunks !== undefined && (data.chunks === null || typeof data.chunks !== 'object' || Array.isArray(data.chunks))) {
    throw new Error('[world] Invalid chunks payload: expected plain object');
  }
  if (data.modifiedTiles !== undefined && !isValidModifiedTilesContainer(data.modifiedTiles)) {
    throw new Error('[world] Invalid modifiedTiles: expected valid tuple array or coord-keyed plain object');
  }

  const cleanLandmarks = sanitizeWorldLandmarks(data.landmarks);

  // 兼容旧版非无限 88×88 存档：严格校验安全整数尺寸 <= 128 后无缝升级为无限流式世界并 100% 保留旧地图全部格子！
  if (!data.isInfinite && Array.isArray(data.tiles)) {
    if (data.width !== undefined && (typeof data.width !== 'number' || !Number.isSafeInteger(data.width) || data.width < 1 || data.width > MAX_LEGACY_GRID_DIM)) {
      throw new Error(`[world] Invalid legacy world width: expected safe integer 1..${MAX_LEGACY_GRID_DIM}`);
    }
    if (data.height !== undefined && (typeof data.height !== 'number' || !Number.isSafeInteger(data.height) || data.height < 1 || data.height > MAX_LEGACY_GRID_DIM)) {
      throw new Error(`[world] Invalid legacy world height: expected safe integer 1..${MAX_LEGACY_GRID_DIM}`);
    }
    let maxRowLen = 0;
    for (let y = 0; y < data.tiles.length; y++) {
      if (Array.isArray(data.tiles[y]) && data.tiles[y].length > maxRowLen) {
        maxRowLen = data.tiles[y].length;
      }
    }
    const legacyW = Math.min(MAX_LEGACY_GRID_DIM, Math.max(1, data.width ?? Math.max(MAP_W, maxRowLen)));
    const legacyH = Math.min(MAX_LEGACY_GRID_DIM, Math.max(1, data.height ?? Math.max(MAP_H, data.tiles.length)));
    const isCavern = data.tiles[0]?.[0]?.biome === 'cavern' || !!data.dragonSpawn;
    const safeSpawnX = (typeof data.spawnX === 'number' && Number.isSafeInteger(data.spawnX) && data.spawnX >= 0 && data.spawnX < legacyW)
      ? data.spawnX : Math.floor(legacyW / 2);
    const safeSpawnY = (typeof data.spawnY === 'number' && Number.isSafeInteger(data.spawnY) && data.spawnY >= 0 && data.spawnY < legacyH)
      ? data.spawnY : Math.floor(legacyH / 2);
    const world = {
      isInfinite: true,
      layerType: isCavern ? 'cavern' : 'surface',
      seed: Number.isFinite(Number(data.seed)) ? Math.trunc(Number(data.seed)) : (isCavern ? 8088 : 2026),
      humbleStart: !!data.humbleStart,
      ...(isCavern ? {} : surfaceGeneration(data)),
      width: legacyW,
      height: legacyH,
      spawnX: safeSpawnX,
      spawnY: safeSpawnY,
      chunks: new Map(),
      activeChunks: new Set(),
      modifiedKeys: new Set(),
      landmarks: (cleanLandmarks && cleanLandmarks.length > 0) ? cleanLandmarks : null,
      ultimateQuest: data.ultimateQuest || null,
      tombChambers: data.tombChambers || null,
      dragonSpawn: data.dragonSpawn || null,
      _suppressMultiBlockAutoRecompute: 1,
    };
    try {
      const coreChunksX = Math.ceil(world.width / CHUNK_SIZE);
      const coreChunksY = Math.ceil(world.height / CHUNK_SIZE);
      for (let cy = 0; cy < coreChunksY; cy++) {
        for (let cx = 0; cx < coreChunksX; cx++) {
          ensureChunk(world, cx, cy);
          world.activeChunks.add(`${cx},${cy}`);
        }
      }
      for (let y = 0; y < data.tiles.length; y++) {
        const row = data.tiles[y];
        if (!Array.isArray(row)) continue;
        for (let x = 0; x < row.length; x++) {
          const saved = row[x];
          if (!saved || typeof saved !== 'object' || Array.isArray(saved) || _hasForbiddenOwnKey(saved)) continue;
          const target = getTile(world, x, y, true);
          if (target) {
            Object.assign(target, saved);
            // §4.4：旧版有限 88×88 迁移同步走 normalizeTerrainTile，清掉与旧格冲突的新生山岩！
            if (saved.rock === undefined && target.rock) {
              clearMountainRock(target);
            }
            normalizeTerrainTile(target);
          }
        }
      }
      attachTilesProxy(world);
      if (!isCavern) {
        world.passes = buildWorldPasses(world);
        if (!world.landmarks || world.landmarks.length === 0) {
          try { Landmarks.generateWorldLandmarks?.(world); } catch (_) { world.landmarks = []; }
        } else {
          replayLandmarkFootprintsSafe(world, world.landmarks);
        }
      }
      reconcileMultiTileBuildings(world);
      rebuildBuildingIndex(world);
      rebuildCropIndex(world);
    } finally {
      world._suppressMultiBlockAutoRecompute = 0;
    }
    recomputeMultiBlockStructures(world);
    return world;
  }

  // 新版增量无限世界恢复：确定性重建基底 → 先回放奇观清岩脚印（MT-01）→ 再回放 modifiedTiles 增量变更格！
  const hasValidSavedLandmarks = Boolean(cleanLandmarks && cleanLandmarks.length > 0);
  const world = data.layerType === 'cavern'
    ? createCavernWorld(data.seed ?? 8088, {seamVersion:data.seamVersion===SEAM_VERSION ? SEAM_VERSION : 0})
    : createSurfaceWorld(Number.isFinite(data.seed) ? data.seed : 2026, {
        ...surfaceGeneration(data), humbleStart: !!data.humbleStart, skipLandmarks: hasValidSavedLandmarks,
      });

  if (hasValidSavedLandmarks) {
    world.landmarks = cleanLandmarks;
    if (world.layerType === 'surface') {
      replayLandmarkFootprintsSafe(world, world.landmarks);
    }
  } else if (Array.isArray(world.landmarks)) {
    world.landmarks = sanitizeWorldLandmarks(world.landmarks) || [];
  }
  if (data.ultimateQuest) world.ultimateQuest = data.ultimateQuest;
  if (data.tombChambers) world.tombChambers = data.tombChambers;
  if (data.dragonSpawn) world.dragonSpawn = data.dragonSpawn;

  // 还原已刷怪区块集合（已加载的立即打标，未加载的存入 _persistedSpawnedChunks，重访 ensureChunk 时自动标记！）
  if (Array.isArray(data.spawnedChunks) && data.spawnedChunks.length > 0) {
    world._persistedSpawnedChunks = new Set(data.spawnedChunks.filter(k => typeof k === 'string'));
    for (const k of world._persistedSpawnedChunks) {
      const ch = world.chunks.get(k);
      if (ch) ch.entitiesSpawned = true;
    }
  }

  const applyTilePatch = (t, patch) => {
    if (!t || !patch) return;
    const baseRockType = (t.rock && typeof t.rock.type === 'string' && ORE_SEAM_ROCK_TYPES.has(t.rock.type))
      ? t.rock.type
      : null;
    Object.assign(t, patch);
    // 补给箱实体引用统一由 rebuildStarterCrateTileRefs 从顶层 starterCrates 重建，绝不沿用残影旧引用
    if (t.supplyCrate !== undefined) t.supplyCrate = null;
    if (patch.rock === null) {
      if (patch.minedRockType === undefined && baseRockType && patch.ground === 'cave_stone') {
        t.minedRockType = baseRockType;
      }
      clearMountainRock(t);
    } else if (
      patch.rock === undefined && t.rock &&
      (patch.building || patch.buildingPartOf || patch.tilled || patch.crop || patch.ruin ||
       patch.isCourtyard || patch.isBridge || patch.overheadMountain ||
       patch.megaFootprint || ROCK_CONFLICT_GROUNDS.has(patch.ground))
    ) {
      clearMountainRock(t);
    }
    normalizeTerrainTile(t);
    markTileDirty(world, t);
  };

  world._suppressMultiBlockAutoRecompute = (world._suppressMultiBlockAutoRecompute || 0) + 1;
  try {
    if (Array.isArray(data.modifiedTiles)) {
      for (const entry of data.modifiedTiles) {
        const [tx, ty, patch] = entry;
        applyTilePatch(getTile(world, tx, ty, true), patch);
      }
    } else if (data.modifiedTiles && typeof data.modifiedTiles === 'object') {
      for (const [key, patch] of Object.entries(data.modifiedTiles)) {
        const comma = key.indexOf(',');
        const tx = Number(key.slice(0, comma));
        const ty = Number(key.slice(comma + 1));
        applyTilePatch(getTile(world, tx, ty, true), patch);
      }
    }
    reconcileMultiTileBuildings(world);
    rebuildBuildingIndex(world);
    rebuildCropIndex(world);
  } finally {
    world._suppressMultiBlockAutoRecompute = Math.max(0, (world._suppressMultiBlockAutoRecompute || 1) - 1);
  }
  recomputeMultiBlockStructures(world);
  return world;
}

// #13 联机地块权威快照：完整打包地形/山岩/资源/洞顶/已采矿脉溯源/钻机储量，供联机广播与重连重放！
export function snapshotTile(tile) {
  if (!tile || typeof tile !== 'object') return null;
  const rock = tile.rock && typeof tile.rock === 'object' && !Array.isArray(tile.rock)
    ? {
        type: tile.rock.type,
        hp: tile.rock.hp,
        maxHp: tile.rock.maxHp,
        ...(tile.rock.reserves !== undefined ? { reserves: tile.rock.reserves } : {}),
        ...(typeof tile.rock.drillReserves === 'number' && Number.isSafeInteger(tile.rock.drillReserves) && tile.rock.drillReserves > 0
          ? { drillReserves: tile.rock.drillReserves }
          : {}),
      }
    : null;
  const resource = tile.resource && typeof tile.resource === 'object' && !Array.isArray(tile.resource)
    ? { ...tile.resource }
    : null;
  const minedRockType = (typeof tile.minedRockType === 'string' && VALID_ROCK_TYPES.has(tile.minedRockType))
    ? tile.minedRockType
    : null;
  const drillReserves = (rock && typeof rock.drillReserves === 'number' && Number.isSafeInteger(rock.drillReserves) && rock.drillReserves > 0)
    ? rock.drillReserves
    : null;
  return {
    x: Number.isFinite(tile.x) ? Math.floor(tile.x) : 0,
    y: Number.isFinite(tile.y) ? Math.floor(tile.y) : 0,
    ground: typeof tile.ground === 'string' && VALID_TERRAINS.has(tile.ground) ? tile.ground : 'grass',
    rock,
    resource,
    overhead: Boolean(tile.overheadMountain),
    overheadMountain: Boolean(tile.overheadMountain),
    minedRockType,
    drillReserves,
    artificialRock: Boolean(tile.artificialRock && rock),
    terraformed: Boolean(tile.terraformed),
    isMountainPass: Boolean(tile.isMountainPass),
    isBridge: Boolean(tile.isBridge),
    tilled: Boolean(tile.tilled),
    watered: Boolean(tile.watered),
    crop: tile.crop && typeof tile.crop === 'object' ? { ...tile.crop } : null,
    building: tile.building && typeof tile.building === 'object' ? { ...tile.building } : null,
    ...(Number.isInteger(tile.bWidth) && tile.bWidth > 1 ? { bWidth: tile.bWidth } : {}),
    ...(Number.isInteger(tile.bHeight) && tile.bHeight > 1 ? { bHeight: tile.bHeight } : {}),
    buildingPartOf: hasBuildingPart(tile)
      ? { ox: tile.buildingPartOf.ox, oy: tile.buildingPartOf.oy, id: tile.buildingPartOf.id }
      : null,
  };
}

// #13 联机地块权威应用：严检纯对象/白名单字段（含 ground/rock/resource/overhead/minedRockType/drillReserves），规范化并调 markTileDirty！
export function applyTileMutation(world, tx, ty, patch) {
  if (!world || typeof world !== 'object') return { ok: false, reason: 'no_world' };
  if (typeof tx !== 'number' || !Number.isSafeInteger(tx) || typeof ty !== 'number' || !Number.isSafeInteger(ty)) {
    return { ok: false, reason: 'invalid_coords' };
  }
  if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.prototype.toString.call(patch) !== '[object Object]') {
    return { ok: false, reason: 'invalid_patch' };
  }
  const FORBIDDEN = new Set(['__proto__', 'prototype', 'constructor']);
  for (const k of Object.keys(patch)) {
    if (FORBIDDEN.has(k)) return { ok: false, reason: 'forbidden_key' };
  }
  if (!isValidModifiedTilePatch(patch)) {
    return { ok: false, reason: 'patch_validation_failed' };
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'overhead') && patch.overhead !== undefined && typeof patch.overhead !== 'boolean') {
    return { ok: false, reason: 'invalid_overhead' };
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'resource') && patch.resource !== undefined && patch.resource !== null) {
    if (typeof patch.resource !== 'object' || Array.isArray(patch.resource)) return { ok: false, reason: 'invalid_resource' };
  }

  const tile = getTile(world, tx, ty, true);
  if (!tile) return { ok: false, reason: 'tile_unavailable' };
  // 允许旧地下设施同步现状或拆除，禁止用新补丁绕过放置检查。
  const buildingId = patch.building?.id || patch.buildingPartOf?.id;
  if (buildingId && !allowsBuildingLayer(world, buildingId) &&
      buildingId !== (tile.building?.id || tile.buildingPartOf?.id)) {
    return { ok: false, reason: 'surface_only' };
  }

  if (Object.prototype.hasOwnProperty.call(patch, 'ground') && patch.ground !== undefined) {
    tile.ground = patch.ground;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'minedRockType')) {
    tile.minedRockType = patch.minedRockType === null ? null : patch.minedRockType;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'rock')) {
    if (patch.rock === null) {
      const prevMined = tile.minedRockType;
      clearMountainRock(tile);
      if (Object.prototype.hasOwnProperty.call(patch, 'minedRockType')) {
        tile.minedRockType = patch.minedRockType === null ? null : patch.minedRockType;
      } else if (prevMined && !tile.minedRockType) {
        tile.minedRockType = prevMined;
      }
    } else if (patch.rock !== undefined) {
      tile.rock = { ...patch.rock };
      tile.resource = makeMountainRockResourceShim(tile.rock);
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'drillReserves') && tile.rock) {
    if (patch.drillReserves === null) {
      delete tile.rock.drillReserves;
    } else if (patch.drillReserves !== undefined) {
      tile.rock.drillReserves = patch.drillReserves;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'resource')) {
    if (patch.resource === null) {
      if (!tile.rock) tile.resource = null;
    } else if (patch.resource !== undefined && !tile.rock) {
      tile.resource = { ...patch.resource };
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'overheadMountain') && patch.overheadMountain !== undefined) {
    tile.overheadMountain = patch.overheadMountain;
  } else if (Object.prototype.hasOwnProperty.call(patch, 'overhead') && patch.overhead !== undefined) {
    tile.overheadMountain = patch.overhead;
  }
  for (const bf of ['artificialRock', 'terraformed', 'isMountainPass', 'isBridge', 'tilled', 'watered']) {
    if (Object.prototype.hasOwnProperty.call(patch, bf) && typeof patch[bf] === 'boolean') {
      tile[bf] = patch[bf];
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'crop')) {
    tile.crop = patch.crop && typeof patch.crop === 'object' ? { ...patch.crop } : null;
    syncCropIndexForTile(world, tile);
  }
  let buildingChanged = false;
  if (Object.prototype.hasOwnProperty.call(patch, 'building')) {
    tile.building = patch.building && typeof patch.building === 'object' ? { ...patch.building } : null;
    syncBuildingIndexForTile(world, tile);
    buildingChanged = true;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'bWidth')) {
    if (Number.isInteger(patch.bWidth) && patch.bWidth >= 1 && patch.bWidth <= 8) tile.bWidth = patch.bWidth;
    else delete tile.bWidth;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'bHeight')) {
    if (Number.isInteger(patch.bHeight) && patch.bHeight >= 1 && patch.bHeight <= 8) tile.bHeight = patch.bHeight;
    else delete tile.bHeight;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'buildingPartOf')) {
    tile.buildingPartOf = patch.buildingPartOf && typeof patch.buildingPartOf === 'object'
      ? { ox: patch.buildingPartOf.ox, oy: patch.buildingPartOf.oy, id: patch.buildingPartOf.id }
      : null;
    buildingChanged = true;
  }

  normalizeTerrainTile(tile);
  markTileDirty(world, tile);
  if (buildingChanged) {
    recomputeMultiBlockStructures(world);
  }
  return { ok: true, tile, snapshot: snapshotTile(tile) };
}

/**
 * P1-02：读档 / 开局安全重建表世界「旧世军火补给箱」地块引用 (tile.supplyCrate)：
 * 先清空已加载区块中的陈旧引用，再把每个未开启补给箱精确挂载回目标格，确保读档后左键/[F] 100% 正常砸开！
 */
export function rebuildStarterCrateTileRefs(world, starterCrates) {
  if (!world || typeof world !== 'object') return { linked: 0, cleared: 0 };
  let cleared = 0;
  forEachLoadedTile(world, (t) => {
    if (t && t.supplyCrate) {
      t.supplyCrate = null;
      cleared++;
    }
  });
  let linked = 0;
  if (Array.isArray(starterCrates)) {
    for (const crate of starterCrates) {
      if (!crate || typeof crate !== 'object' || crate.opened) continue;
      const tx = Number.isFinite(Number(crate.tx))
        ? Math.floor(Number(crate.tx))
        : (Number.isFinite(Number(crate.x)) ? Math.floor(Number(crate.x) / TILE_SIZE) : null);
      const ty = Number.isFinite(Number(crate.ty))
        ? Math.floor(Number(crate.ty))
        : (Number.isFinite(Number(crate.y)) ? Math.floor(Number(crate.y) / TILE_SIZE) : null);
      if (tx === null || ty === null) continue;
      const t = getTile(world, tx, ty, true);
      if (!t) continue;
      if (hasMountainRock(t)) clearMountainRock(t);
      crate.tx = tx;
      crate.ty = ty;
      if (!Number.isFinite(Number(crate.x))) crate.x = tx * TILE_SIZE + TILE_SIZE / 2;
      if (!Number.isFinite(Number(crate.y))) crate.y = ty * TILE_SIZE + TILE_SIZE / 2;
      t.supplyCrate = crate;
      linked++;
    }
  }
  return { linked, cleared };
}

export function createSurfaceWorld(seed = 2026, options = {}) {
  const humbleStart = !!options?.humbleStart;
  const wildernessStart = !!options?.wildernessStart;
  const landingSite = options?.landingSite || 'qingyun_valley';
  const mapStrategy = options?.mapStrategy || null;
  const hilliness = options?.hilliness || null;
  const cx = Math.floor(MAP_W / 2);
  const cy = Math.floor(MAP_H / 2);

  const world = {
    isInfinite: true,
    layerType: 'surface',
    seed,
    humbleStart,
    wildernessStart,
    landingSite,
    mapStrategy,
    hilliness,
    planetLon: Number.isFinite(Number(options?.planetLon)) ? Number(options.planetLon) : null,
    planetLat: Number.isFinite(Number(options?.planetLat)) ? Number(options.planetLat) : null,
    planetBiomeId: options?.planetBiomeId || null,
    planetBiomeName: options?.planetBiomeName || null,
    planetTempC: Number.isFinite(Number(options?.planetTempC)) ? Number(options.planetTempC) : null,
    width: MAP_W,
    height: MAP_H,
    spawnX: cx,
    spawnY: cy,
    chunks: new Map(),
    activeChunks: new Set(),
    modifiedKeys: new Set(),
    landmarks: [],
  };

  // 预生成核心初始区域 (0..87 × 0..87，即 6×6 区块)
  const coreChunksX = Math.ceil(MAP_W / CHUNK_SIZE);
  const coreChunksY = Math.ceil(MAP_H / CHUNK_SIZE);
  for (let chY = 0; chY < coreChunksY; chY++) {
    for (let chX = 0; chX < coreChunksX; chX++) {
      ensureChunk(world, chX, chY);
      world.activeChunks.add(`${chX},${chY}`);
    }
  }
  attachTilesProxy(world);

  const getRiverY = (x) => cy + (mapStrategy === 'fertile_plains' || mapStrategy === 'golden_savanna' ? 9.5 : 6.5) + Math.sin((x - cx) * 0.14) * 2.6;

  // 清空降落核心呼吸空地（严按 14 套星球地貌策略保留专属高清底色，零误刷绿草！）
  for (let y = cy - 7; y <= cy + 5; y++) {
    for (let x = cx - 8; x <= cx + 13; x++) {
      const t = getTile(world, x, y, true);
      if (!t || t.ground === 'water' || t.ground === 'lava_moat') continue;
      if (Math.hypot(x - cx, y - cy) <= 13.5 && !t.rock) {
        if (mapStrategy === 'frozen_tundra') {
          t.ground = 'tundra'; t.biome = 'tundra';
        } else if (mapStrategy === 'polar_glacier') {
          t.ground = hash2d(x, y, seed + 613) > 0.68 ? 'tundra' : 'glacier_ice'; t.biome = 'tundra';
        } else if (mapStrategy === 'boreal_taiga') {
          t.ground = 'taiga_floor'; t.biome = 'bamboo';
        } else if (mapStrategy === 'tropical_rainforest') {
          t.ground = 'jungle_moss'; t.biome = 'bamboo';
        } else if (mapStrategy === 'emerald_swamp') {
          t.ground = 'swamp_mud'; t.biome = 'bamboo';
        } else if (mapStrategy === 'golden_savanna') {
          t.ground = 'savanna'; t.biome = 'bamboo';
        } else if (mapStrategy === 'crimson_desert') {
          const dOasis = Math.hypot((x - cx) - 5.5, (y - cy) - 4.5);
          t.ground = dOasis < 4.5 ? 'grass' : 'desert_sand';
          t.biome = dOasis < 4.5 ? 'bamboo' : 'mountain';
        } else if (mapStrategy === 'red_mesa') {
          t.ground = 'red_sandstone'; t.biome = 'mountain';
        } else if (mapStrategy === 'volcanic_caldera') {
          t.ground = 'volcanic_ash'; t.biome = 'mountain';
        } else if (mapStrategy === 'jade_coast') {
          const coastY = cy + 3.5 + Math.sin((x - cx) * 0.13) * 2.2;
          t.ground = y >= coastY - 2.6 ? 'beach_sand' : 'grass';
          t.biome = 'bamboo';
        } else if (mapStrategy === 'fertile_plains') {
          t.ground = valueNoise(x, y, 7, seed + 221) > 0.54 ? 'rich_loam' : 'grass';
          t.biome = 'bamboo';
        } else if (mapStrategy === 'cursed_badlands' || mapStrategy === 'cursed_ruins') {
          const isCursed = hash2d(x, y, seed + 911) > 0.45;
          t.ground = isCursed ? 'cursed' : 'mountain';
          t.biome = isCursed ? 'cursed' : 'mountain';
        } else if (mapStrategy === 'mountain_fortress') {
          const isMtn = hash2d(x, y, seed + 733) > 0.42;
          t.ground = isMtn ? 'mountain' : 'grass';
          t.biome = 'mountain';
        } else {
          t.ground = 'grass';
          t.biome = 'bamboo';
        }
      }
      if (x >= cx - 7 && x <= cx + 12 && y >= cy - 6 && y <= cy + 4) {
        t.rock = null;
        t.resource = null;
        t.ruin = null;
      }
    }
  }

  // 1. 青云谷中心青石小广场与自然石板小径（灵舟坠降/荒野初创模式不预建石板广场与预垦农田，保留纯天然空地与南向独木小桥！）
  const setCourtyard = (tx, ty, bridge = false) => {
    const t = getTile(world, tx, ty, true);
    if (!t) return;
    t.ground = 'siege_stone';
    t.isCourtyard = true;
    if (bridge) t.isBridge = true;
    t.rock = null;
    t.resource = null;
    t.ruin = null;
  };
  if (wildernessStart) {
    // 按地貌水文保留合理木桥/石桥（大漠绿洲与极地冰盖不强行建桥，其余水路与熔岩沟保障南北畅通！）
    if (mapStrategy !== 'crimson_desert' && mapStrategy !== 'polar_glacier') {
      const yStart = mapStrategy === 'jade_delta' ? cy - 10 : cy + 3;
      const yEnd = (mapStrategy === 'fertile_plains' || mapStrategy === 'golden_savanna') ? cy + 13 : cy + 10;
      for (let y = yStart; y <= yEnd; y++) {
        const curT = getTile(world, cx, y, false);
        const isLiquid = curT && (curT.ground === 'water' || curT.ground === 'lava_moat');
        const onSouthRiver = mapStrategy !== 'jade_coast' && Math.abs(y - getRiverY(cx)) < (mapStrategy === 'jade_delta' ? 2.5 : 2.2);
        const onNorthRiver = mapStrategy === 'jade_delta' && Math.abs(y - (cy - 6.8 + Math.cos(0) * 2.0)) < 1.8;
        if (isLiquid || onSouthRiver || onNorthRiver) {
          setCourtyard(cx, y, true);
          setCourtyard(cx - 1, y, true);
          setCourtyard(cx + 1, y, true);
        }
      }
    }
  } else {
    if (humbleStart) {
      setCourtyard(cx, cy);
    } else {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          setCourtyard(cx + dx, cy + dy);
        }
      }
    }
    for (let y = cy - 4; y <= cy - 1; y++) setCourtyard(cx, y);
    if (!humbleStart) setCourtyard(cx - 1, cy - 4);
    setCourtyard(cx + 1, cy - 4);
    // 南向青石径直抵灵泉石桥
    for (let y = cy + 1; y <= cy + 10; y++) {
      const onRiver = Math.abs(y - getRiverY(cx)) < 2.2;
      setCourtyard(cx, y, onRiver);
      if (onRiver) {
        setCourtyard(cx - 1, y, true);
        setCourtyard(cx + 1, y, true);
      }
    }
    // 西向青石小径 + 步石延伸向西岭山崖
    for (let x = cx - 5; x <= cx - 1; x++) setCourtyard(x, cy);
    setCourtyard(cx - 7, cy);
    // 东向青石主径 + 雅致错落汀步石引导探访东侧旧世废墟街区（避免生硬水泥跑道）
    for (let x = cx + 1; x <= cx + 6; x++) setCourtyard(x, cy);
    for (const sx of [cx + 8, cx + 10, cx + 12, cx + 14]) {
      setCourtyard(sx, cy);
    }

    // 2. 广场东南侧预开垦 4 块空置湿润灵田（与主石道留出 1 格青草呼吸边）
    for (const [fx, fy] of [[cx + 2, cy + 2], [cx + 3, cy + 2], [cx + 2, cy + 3], [cx + 3, cy + 3]]) {
      const ft = getTile(world, fx, fy, true);
      ft.ground = 'grass';
      ft.isCourtyard = false;
      ft.tilled = true;
      ft.watered = true;
      ft.crop = null;
      ft.resource = null;
      ft.ruin = null;
    }
  }

  // 3. v3.2.2 彻底移除平地散落矿石！所有玄铁/赤铜/灵炭/灵晶矿脉均由 createMountainRock 确定性嵌于 2.5D 连绵山崖与山腹内

  // 4. 依 14 套星球地貌策略布设极具辨识度的降落区外缘植被、绿洲与露头矿脉！
  const starterPropsByStrategy = {
    frozen_tundra: [
      [cx - 6, cy - 5, 'pine', 150, false], [cx - 5, cy - 4, 'pine', 150, false],
      [cx + 6, cy - 5, 'pine', 150, false], [cx + 7, cy - 4, 'pine', 150, false],
      [cx - 6, cy + 3, 'pine', 150, false], [cx + 5, cy + 4, 'pine', 150, false],
      [cx - 4, cy - 4, 'spirit_ore', 55, false], [cx + 4, cy - 4, 'iron_ore', 45, false],
      [cx - 4, cy + 3, 'wild_herb', 15, true],
    ],
    polar_glacier: [
      [cx - 5, cy - 4, 'spirit_ore', 60, false], [cx + 5, cy - 4, 'spirit_ore', 60, false],
      [cx - 4, cy + 3, 'spirit_ore', 60, false], [cx + 6, cy + 2, 'iron_ore', 48, false],
      [cx - 6, cy - 5, 'pine', 150, false], [cx + 7, cy - 5, 'pine', 150, false],
    ],
    boreal_taiga: [
      [cx - 6, cy - 5, 'pine', 150, false], [cx - 5, cy - 5, 'pine', 150, false], [cx - 6, cy - 4, 'pine', 150, false],
      [cx + 6, cy - 5, 'pine', 150, false], [cx + 7, cy - 5, 'pine', 150, false], [cx + 7, cy - 4, 'pine', 150, false],
      [cx - 6, cy + 3, 'pine', 150, false], [cx - 5, cy + 4, 'pine', 150, false], [cx + 5, cy + 4, 'pine', 150, false],
      [cx - 4, cy - 3, 'iron_ore', 45, false], [cx + 4, cy - 3, 'berry_bush', 15, true], [cx - 4, cy + 2, 'wild_herb', 15, true],
    ],
    tropical_rainforest: [
      [cx - 6, cy - 5, 'bamboo', 94, false], [cx - 5, cy - 5, 'spirit_tree', 178, false], [cx - 6, cy - 4, 'bamboo', 94, false],
      [cx + 6, cy - 5, 'bamboo', 94, false], [cx + 7, cy - 5, 'spirit_tree', 178, false], [cx + 7, cy - 4, 'bamboo', 94, false],
      [cx - 6, cy + 3, 'pine', 150, false], [cx - 5, cy + 4, 'bamboo', 94, false], [cx + 5, cy + 4, 'bamboo', 94, false],
      [cx - 4, cy - 4, 'wild_herb', 15, true], [cx - 3, cy - 4, 'berry_bush', 15, true], [cx + 4, cy - 4, 'wild_herb', 15, true],
      [cx - 4, cy + 3, 'berry_bush', 15, true], [cx + 4, cy + 3, 'wild_herb', 15, true], [cx + 3, cy + 4, 'berry_bush', 15, true],
    ],
    emerald_swamp: [
      [cx - 6, cy - 5, 'bamboo', 94, false], [cx + 6, cy - 5, 'bamboo', 94, false], [cx - 5, cy + 3, 'bamboo', 94, false],
      [cx - 4, cy - 3, 'wild_herb', 15, true], [cx + 4, cy - 3, 'wild_herb', 15, true], [cx - 3, cy + 2, 'wild_mushroom', 12, true],
      [cx + 3, cy + 2, 'wild_mushroom', 12, true], [cx + 5, cy - 1, 'berry_bush', 15, true], [cx - 5, cy - 1, 'wild_herb', 15, true],
    ],
    golden_savanna: [
      [cx - 7, cy - 5, 'pine', 150, false], [cx + 7, cy - 5, 'pine', 150, false], [cx - 6, cy + 4, 'pine', 150, false],
      [cx - 4, cy - 4, 'berry_bush', 15, true], [cx + 5, cy - 3, 'berry_bush', 15, true], [cx + 4, cy + 3, 'wild_herb', 15, true],
    ],
    crimson_desert: [
      // 仅在翡翠绿洲泉周边生翠竹与灵草，大漠其余区域晒满烈日金沙与裸露矿石！
      [cx + 3, cy + 2, 'bamboo', 94, false], [cx + 8, cy + 3, 'bamboo', 94, false],
      [cx + 2, cy + 4, 'wild_herb', 15, true], [cx + 7, cy + 2, 'berry_bush', 15, true],
      [cx - 6, cy - 4, 'copper_ore', 42, false], [cx - 5, cy + 2, 'iron_ore', 45, false], [cx + 5, cy - 5, 'stone', 35, false],
    ],
    red_mesa: [
      [cx - 5, cy - 4, 'copper_ore', 42, false], [cx + 5, cy - 4, 'copper_ore', 42, false],
      [cx - 6, cy + 2, 'iron_ore', 45, false], [cx + 6, cy + 2, 'stone', 35, false],
      [cx - 4, cy - 2, 'pine', 150, false], [cx + 4, cy + 3, 'wild_herb', 15, true],
    ],
    volcanic_caldera: [
      [cx - 5, cy - 4, 'coal', 42, false], [cx - 4, cy - 3, 'iron_ore', 48, false],
      [cx + 5, cy - 4, 'coal', 42, false], [cx + 6, cy - 3, 'spirit_ore', 58, false],
      [cx - 5, cy + 3, 'iron_ore', 48, false], [cx + 5, cy + 3, 'copper_ore', 44, false],
    ],
    mountain_fortress: [
      [cx - 5, cy - 4, 'pine', 150, false], [cx + 5, cy - 4, 'pine', 150, false],
      [cx - 5, cy - 2, 'iron_ore', 45, false], [cx - 4, cy - 2, 'coal', 38, false],
      [cx + 5, cy - 2, 'copper_ore', 42, false], [cx + 6, cy - 2, 'iron_ore', 45, false],
      [cx - 4, cy + 2, 'stone', 35, false], [cx + 5, cy + 3, 'spirit_ore', 55, false],
      [cx + 4, cy + 4, 'wild_herb', 15, true],
    ],
    cursed_ruins: [
      [cx - 6, cy - 4, 'pine', 150, false], [cx - 5, cy + 3, 'pine', 150, false],
      [cx - 4, cy - 3, 'iron_ore', 42, false], [cx + 4, cy - 4, 'coal', 36, false],
      [cx - 4, cy + 2, 'spirit_ore', 50, false], [cx + 4, cy + 4, 'wild_herb', 15, true],
    ],
    cursed_badlands: [
      [cx - 6, cy - 4, 'pine', 150, false], [cx - 5, cy + 3, 'pine', 150, false],
      [cx - 4, cy - 3, 'iron_ore', 42, false], [cx + 4, cy - 4, 'coal', 36, false],
      [cx - 4, cy + 2, 'spirit_ore', 50, false], [cx + 4, cy + 4, 'wild_herb', 15, true],
    ],
    fertile_plains: [
      [cx - 7, cy - 5, 'bamboo', 94, false], [cx + 7, cy - 5, 'bamboo', 94, false],
      [cx - 7, cy + 4, 'pine', 150, false], [cx + 7, cy + 4, 'pine', 150, false],
      [cx - 4, cy - 4, 'berry_bush', 15, true], [cx + 5, cy - 4, 'berry_bush', 15, true],
      [cx - 4, cy + 3, 'wild_herb', 15, true], [cx + 4, cy + 4, 'wild_herb', 15, true],
    ],
    jade_coast: [
      [cx - 6, cy - 5, 'bamboo', 94, false], [cx - 5, cy - 5, 'bamboo', 94, false],
      [cx + 6, cy - 5, 'bamboo', 94, false], [cx + 7, cy - 5, 'bamboo', 94, false],
      [cx - 4, cy - 3, 'wild_herb', 15, true], [cx + 4, cy - 3, 'berry_bush', 15, true],
      [cx - 5, cy + 1, 'bamboo', 94, false], [cx + 5, cy + 1, 'wild_herb', 15, true],
    ],
  };
  const starterProps = starterPropsByStrategy[mapStrategy] || [
    [cx - 6, cy - 5, 'bamboo', 94, false], [cx - 5, cy - 5, 'bamboo', 94, false], [cx - 6, cy - 4, 'bamboo', 94, false],
    [cx + 6, cy - 5, 'bamboo', 94, false], [cx + 7, cy - 5, 'bamboo', 94, false], [cx + 7, cy - 4, 'bamboo', 94, false],
    [cx - 6, cy + 3, 'bamboo', 94, false], [cx - 5, cy + 4, 'bamboo', 94, false], [cx - 6, cy + 4, 'bamboo', 94, false],
    [cx + 5, cy + 4, 'bamboo', 94, false], [cx + 6, cy + 4, 'bamboo', 94, false],
    [cx - 4, cy - 4, 'wild_herb', 15, true], [cx + 5, cy - 4, 'berry_bush', 15, true],
    [cx - 4, cy + 3, 'berry_bush', 15, true], [cx + 4, cy + 4, 'wild_herb', 15, true],
  ];
  for (const [px, py, type, hp, forage] of starterProps) {
    const t = getTile(world, px, py, true);
    if (!t || t.ground === 'water' || t.ground === 'lava_moat' || t.isCourtyard || t.tilled || hasMountainRock(t)) continue;
    t.resource = { type, hp, maxHp: hp, forage };
  }
  if (wildernessStart && !starterPropsByStrategy[mapStrategy]) {
    const siteExtras = landingSite === 'iron_highland'
      ? [[cx - 6, cy + 1, 'iron_ore', 45, false], [cx + 6, cy + 1, 'copper_ore', 40, false], [cx - 3, cy + 3, 'stone', 35, false]]
      : (landingSite === 'jade_riverbank'
        ? [[cx - 3, cy + 3, 'wild_herb', 15, true], [cx + 3, cy + 3, 'wild_herb', 15, true], [cx - 5, cy + 1, 'berry_bush', 15, true]]
        : [[cx - 3, cy - 5, 'pine', 150, false], [cx + 4, cy - 5, 'pine', 150, false]]);
    for (const [px, py, type, hp, forage] of siteExtras) {
      const t = getTile(world, px, py, true);
      if (!t || t.ground === 'water' || t.ground === 'lava_moat' || t.isCourtyard || t.tilled || t.resource || hasMountainRock(t)) continue;
      t.resource = { type, hp, maxHp: hp, forage };
    }
  }

  // 清理东北九色灵鹿草坪与东路废墟过渡草甸走廊
  for (let y = cy - 6; y <= cy - 4; y++) {
    for (let x = cx + 3; x <= cx + 5; x++) {
      const gt = getTile(world, x, y, true);
      if (gt && gt.ground !== 'water' && !gt.resource?.vein && gt.resource?.type !== 'bamboo') gt.resource = null;
    }
  }
  for (let y = cy - 4; y <= cy + 2; y++) {
    for (let x = cx + 10; x <= cx + 16; x++) {
      const rt = getTile(world, x, y, true);
      if (rt && rt.ground !== 'water' && !rt.ruin && rt.resource && (rt.resource.type === 'pine' || rt.resource.type === 'stone')) {
        rt.resource = null;
      }
    }
  }

  // 5. 多格可入室旧世现代建筑（5×4 / 6×5 实体外墙 + 南向敞开大门 + 室内地砖 + 多处独立可搜刮货架！）
  const placeWalkInRuin = (x0, y0, w, h, kind, name, forceClear = false) => {
    for (let y = y0 - 1; y <= y0 + h; y++) {
      for (let x = x0 - 1; x <= x0 + w; x++) {
        const t = getTile(world, x, y, true);
        if (!t) return false;
        if (t.ground === 'water' || t.isBridge || t.building) return false;
        if (t.ground === 'ruin_wall' || t.ground === 'ruin_floor') return false;
        if (!forceClear && (t.isCourtyard || t.rock)) return false;
      }
    }

    for (let y = y0 - 1; y <= y0 + h; y++) {
      for (let x = x0 - 1; x <= x0 + w; x++) {
        const pt = getTile(world, x, y, true);
        if (!pt || pt.ground === 'water' || pt.isCourtyard || pt.isBridge) continue;
        if (x < x0 || x >= x0 + w || y < y0 || y >= y0 + h) {
          pt.ground = 'ruins_plain';
          pt.biome = 'ruins';
          pt.rock = null;
          if (pt.resource && !pt.resource.vein) pt.resource = null;
        }
      }
    }

    const doorXs = w >= 6
      ? [x0 + Math.floor(w / 2) - 1, x0 + Math.floor(w / 2)]
      : [x0 + Math.floor(w / 2)];

    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const tx = x0 + dx, ty = y0 + dy;
        const t = getTile(world, tx, ty, true);
        const isSouthDoor = (dy === h - 1) && doorXs.includes(tx);
        const isWall = !isSouthDoor && (dx === 0 || dx === w - 1 || dy === 0 || dy === h - 1);
        t.biome = 'ruins';
        t.ground = isWall ? 'ruin_wall' : 'ruin_floor';
        t.isCourtyard = false;
        t.tilled = false;
        t.crop = null;
        t.rock = null;
        t.resource = null;
        t.ruin = null;
        t.ruinBuilding = null;
      }
    }

    getTile(world, x0, y0, true).ruinBuilding = { kind, name, w, h };

    const shelves = RUIN_SHELVES[kind] || ['旧世储物柜', '残破货架'];
    const shelfCoords = w >= 6
      ? [[x0 + 1, y0 + 1], [x0 + w - 2, y0 + 1], [x0 + 1, y0 + h - 2]]
      : [[x0 + 1, y0 + 1], [x0 + w - 2, y0 + 1], [x0 + w - 2, y0 + h - 2]];
    for (let i = 0; i < Math.min(shelves.length, shelfCoords.length); i++) {
      const [sx, sy] = shelfCoords[i];
      getTile(world, sx, sy, true).ruin = {
        kind,
        name: shelves[i],
        parentName: name,
        looted: false,
        interior: true,
      };
    }
    return true;
  };

  // 若选「幽冥古墟 / 赤煞荒原」废土摸金地图策略，将旧世建筑群前移至空地近旁（距出生点 10~16 格），开局即临废墟街区！
  const ruinShiftX = (mapStrategy === 'cursed_badlands' || mapStrategy === 'cursed_ruins') ? -6 : 0;
  placeWalkInRuin(cx + 16 + ruinShiftX, cy - 5, 5, 4, 'ruin_mart',     '24h灵能便利店', true);
  placeWalkInRuin(cx + 22 + ruinShiftX, cy - 5, 5, 4, 'ruin_pharm',    '同仁赛博药房',  true);
  placeWalkInRuin(cx + 17 + ruinShiftX, cy + 3, 5, 4, 'ruin_hardware', '天工五金机电铺', true);

  const outerSpecs = [
    [cx + 29, cy - 15, 6, 5, 'ruin_lab',      '灵脉芯片研究所'],
    [cx + 29, cy - 7,  5, 4, 'ruin_mart',     '24h灵能便利店'],
    [cx + 20, cy - 23, 5, 4, 'ruin_pharm',    '同仁赛博药房'],
    [cx + 29, cy - 23, 6, 5, 'ruin_hardware', '天工五金机电铺'],
    [cx + 20, cy - 31, 6, 5, 'ruin_lab',      '灵脉芯片研究所'],
    [cx + 29, cy + 3,  6, 5, 'ruin_lab',      '灵脉芯片研究所'],
    [cx + 38, cy - 15, 5, 4, 'ruin_mart',     '24h灵能便利店'],
    [cx + 38, cy - 7,  5, 4, 'ruin_pharm',    '同仁赛博药房'],
  ];
  for (const [bx, by, bw, bh, kind, name] of outerSpecs) {
    placeWalkInRuin(bx, by, bw, bh, kind, name, false);
  }

  // 6. 开局预置建筑（荒野初创模式零预建建筑，真正从零伐木起灶；经典模式保留舒展对称宗门广场与 3×3 主殿）
  if (!wildernessStart) {
    getTile(world, cx + 1, cy - 4, true).building = { id: 'campfire', dir: 1, hp: 100, maxHp: 100 };
    if (!humbleStart) {
      const palSize = getBuildingSize('sect_palace');
      const palOx = palSize.w > 1 ? cx - Math.floor(palSize.w / 2) : cx;
      const palOy = palSize.h > 1 ? cy - 5 - (palSize.h - 1) : cy - 5;
      placeMultiTileBuilding(world, palOx, palOy, 'sect_palace', {
        dir: 2, hp: 900, maxHp: 900, force: true, skipRecompute: true,
      });
      getTile(world, cx - 3, cy - 4, true).building = { id: 'mine_shaft', dir: 1, hp: 320, maxHp: 320 };
      const bh = getTile(world, cx + 4, cy - 4, true);
      bh.resource = null;
      bh.building = { id: 'bed_house', dir: 2, hp: 260, maxHp: 260 };
      const sl = getTile(world, cx - 2, cy - 1, true);
      sl.resource = null;
      sl.building = { id: 'spirit_lamp', dir: 1, hp: 120, maxHp: 120 };
    } else {
      const pal = getTile(world, cx, cy - 5, true);
      pal.resource = null; pal.ruin = null;
    }
  }

  // 7. 生成 7 大山海奇观、野外人造古迹建筑群与驻地剧情 NPC，并执行 4 大战略关隘终态清障与 60FPS 建筑空间索引
  if (!options?.skipLandmarks) {
    try {
      Landmarks.generateWorldLandmarks?.(world);
      replayLandmarkFootprintsSafe(world, world.landmarks);
    } catch (_) {
      world.landmarks = world.landmarks || [];
    }
    try { stampWildManMadeStructures(world, cx, cy); } catch (_) {}
  }
  world.passes = buildWorldPasses(world);
  verifyAndEnsurePassCorridors(world);
  rebuildBuildingIndex(world);
  rebuildCropIndex(world);
  recomputeMultiBlockStructures(world);
  return world;
}

export function respawnRuins(world, chance = 1.0) {
  if (!world) return 0;
  let refreshed = 0;
  forEachLoadedTile(world, (t) => {
    if (t?.ruin && t.ruin.looted && Math.random() <= chance) {
      t.ruin.looted = false;
      markTileDirty(world, t);
      refreshed += 1;
    }
  });
  return refreshed;
}

// 自然林木与灵草每日再生：在远离宗门建筑的野外草地/雪原萌发 3~5 株新灵竹、古松、浆果丛或野生灵草
export function regrowWildNature(world, count = null, sprout = null, notify = null) {
  if (!world) return 0;
  const target = count ?? (3 + Math.floor(Math.random() * 3));
  const cx = world.spawnX ?? Math.floor(MAP_W / 2);
  const cy = world.spawnY ?? Math.floor(MAP_H / 2);
  let sprouted = 0;

  const hasNearbyBuilding = (tx, ty) => {
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const nt = getTile(world, tx + dx, ty + dy, false);
        if (nt?.building || nt?.tilled || nt?.ruinBuilding) return true;
      }
    }
    return false;
  };

  for (let attempt = 0; attempt < 90 && sprouted < target; attempt++) {
    const tx = 3 + Math.floor(Math.random() * (MAP_W - 6));
    const ty = 3 + Math.floor(Math.random() * (MAP_H - 6));
    if (Math.hypot(tx - cx, ty - cy) < 7) continue;
    const t = getTile(world, tx, ty, false);
    if (!t || (t.ground !== 'grass' && t.ground !== 'tundra')) continue;
    if (t.rock || t.overheadMountain || t.isMountainPass || t.tilled || t.crop || t.resource || t.ruin || t.building || t.isCourtyard || t.isBridge || t.landmark) continue;
    if (hasNearbyBuilding(tx, ty)) continue;

    if (t.biome === 'tundra') {
      const isPine = Math.random() < 0.55;
      t.resource = isPine
        ? { type: 'pine', hp: 135, maxHp: 135 }
        : { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
    } else {
      const r = Math.random();
      if (r < 0.36) t.resource = { type: 'bamboo', hp: 75, maxHp: 75 };
      else if (r < 0.56) t.resource = { type: 'pine', hp: 135, maxHp: 135 };
      else if (r < 0.78) t.resource = { type: 'berry_bush', hp: 18, maxHp: 18, forage: true };
      else t.resource = { type: 'wild_herb', hp: 18, maxHp: 18, forage: true };
    }
    if (sprout && !sprout(t,t.resource.type)) {
      t.resource=null;
    } else {
      markTileDirty(world,t);
      notify?.(t);
    }
    sprouted += 1;
  }
  return sprouted;
}

// 雨后野生灵菇萌发：在草地林缘或河畔自然长出可采集的野生灵菇（wild_mushroom）
export function spawnAfterRainMushrooms(world, count = null) {
  if (!world || world.layerType === 'cavern' || world.layerType === 'siege') return 0;
  let existing = 0;
  forEachLoadedTile(world, (t) => {
    if (t?.resource?.type === 'wild_mushroom') existing += 1;
  });
  const maxAllowed = 18;
  if (existing >= maxAllowed) return 0;

  const target = Math.min(maxAllowed - existing, count ?? (6 + Math.floor(Math.random() * 4)));
  const cx = world.spawnX ?? Math.floor(MAP_W / 2);
  const cy = world.spawnY ?? Math.floor(MAP_H / 2);
  let sprouted = 0;

  for (let tries = 0; tries < target * 30 && sprouted < target; tries++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 6 + Math.random() * 26;
    const tx = Math.round(cx + Math.cos(ang) * rad);
    const ty = Math.round(cy + Math.sin(ang) * rad);
    const t = getTile(world, tx, ty, false);
    if (!t || t.ground !== 'grass' || t.rock || t.overheadMountain || t.resource || t.building || t.ruin || t.tilled || t.isCourtyard || t.isBridge || t.landmark) continue;

    // 偏好林木、水畔或庭院外缘草地，视觉自然错落
    let nearEdge = false;
    for (let dy = -1; dy <= 1 && !nearEdge; dy++) {
      for (let dx = -1; dx <= 1 && !nearEdge; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nt = getTile(world, tx + dx, ty + dy, false);
        if (nt && (nt.ground === 'water' || nt.isCourtyard || nt.resource?.type === 'bamboo' || nt.resource?.type === 'pine')) {
          nearEdge = true;
        }
      }
    }
    if (!nearEdge && tries < target * 18) continue;

    t.resource = { type: 'wild_mushroom', hp: 12, maxHp: 12, forage: true, postRain: true };
    markTileDirty(world, t);
    sprouted += 1;
  }
  return sprouted;
}

// 活态自然生态推进：晴天农田土壤湿度自然缓慢蒸发 + 灵雨过后草地边缘自然萌发野生灵菇！
export function updateLivingNature(world, game, dt) {
  if (!world || world.layerType === 'cavern' || world.layerType === 'siege') return;
  world._natureStepAccum = (world._natureStepAccum || 0) + dt;
  if (world._natureStepAccum < 0.5) return;
  const step = world._natureStepAccum;
  world._natureStepAccum = 0;

  const isRain = (game?.weather?.rain || 0) > 0;
  const seasonIdx = game?.seasonIdx || 0;
  // 夏季晴日蒸发略快，冬季温和，约 120~240 秒自然变干，凸显浇水、八卦灵泉与九色灵鹿润田价值！
  const dryRate = seasonIdx === 1 ? 0.0085 : (seasonIdx === 3 ? 0.0038 : 0.0055);

  forEachTilledTile(world, (tile) => {
    if (!tile || !tile.tilled) return;
    if (isRain || tile.spiritInfused) {
      tile.watered = true;
      tile.moisture = 1.0;
    } else if (tile.watered) {
      if (typeof tile.moisture !== 'number') tile.moisture = 1.0;
      tile.moisture -= step * dryRate;
      if (tile.moisture <= 0) {
        tile.moisture = 0;
        tile.watered = false;
        markTileDirty(world, tile);
      }
    }
  });

  // 监测灵雨→放晴转换，或在持续灵雨中自然在草地边缘长出雨后灵菇
  if (isRain) {
    world._wasRaining = true;
    world._rainDuration = (world._rainDuration || 0) + step;
    if (world._rainDuration >= 22 && !world._rainSproutDone) {
      world._rainSproutDone = true;
      const n = spawnAfterRainMushrooms(world, 4);
      if (n > 0 && game?.activeLayer === 'surface') {
        game.addLog?.(`灵雨润泽草木，林缘冒出了 ${n} 株晶莹的野生灵菇！`, 'good');
      }
    }
  } else if (world._wasRaining) {
    const dur = world._rainDuration || 0;
    world._wasRaining = false;
    world._rainDuration = 0;
    world._rainSproutDone = false;
    if (dur >= 5) {
      const n = spawnAfterRainMushrooms(world, 6 + Math.floor(Math.random() * 4));
      if (n > 0 && game?.activeLayer === 'surface') {
        game.toast?.(`雨过天晴！草地边缘萌发了 ${n} 株野生灵菇，快去采集！`, 'good');
        game.addLog?.(`灵雨初歇，草地边缘新长出 ${n} 株可采集的雨后野生灵菇！`, 'good');
      }
    }
  }
}

export function createCavernWorld(seed = 8088, {seamVersion=SEAM_VERSION}={}) {
  const cx = Math.floor(MAP_W / 2);
  const cy = Math.floor(MAP_H / 2);

  const world = {
    isInfinite: true,
    layerType: 'cavern',
    seamVersion,
    seed,
    width: MAP_W,
    height: MAP_H,
    spawnX: cx,
    spawnY: cy,
    chunks: new Map(),
    activeChunks: new Set(),
    modifiedKeys: new Set(),
  };

  const coreChunksX = Math.ceil(MAP_W / CHUNK_SIZE);
  const coreChunksY = Math.ceil(MAP_H / CHUNK_SIZE);
  for (let chY = 0; chY < coreChunksY; chY++) {
    for (let chX = 0; chX < coreChunksX; chX++) {
      ensureChunk(world, chX, chY);
      world.activeChunks.add(`${chX},${chY}`);
    }
  }
  attachTilesProxy(world);

  // 矿洞入口附近保底高储量矿脉
  if (seamVersion === SEAM_VERSION) {
    // 两侧工作面离井心略超四格。保留可站立的凿面，避免起步矿被石围死。
    for(const dx of [-3,3])getTile(world,cx+dx,cy+3,true).resource=null;
  }
  const cavernStarter = seamVersion === SEAM_VERSION ? [
    [cx - 4, cy + 3, 'iron_ore'],
    [cx + 4, cy + 3, 'copper_ore'],
    [cx, cy + 5, 'coal'],
  ] : [
    [cx - 5, cy - 1, 'spirit_ore'],
    [cx + 5, cy - 1, 'spirit_ore'],
    [cx - 4, cy + 3, 'iron_ore'],
    [cx + 4, cy + 3, 'copper_ore'],
    [cx, cy + 5, 'coal'],
  ];
  for (const [vx, vy, type] of cavernStarter) {
    getTile(world, vx, vy, true).resource = { type, hp: 100, maxHp: 100, vein: true, reserves: seamVersion === SEAM_VERSION ? 33 : 280 };
  }

  const carveCorridor = (x1, y1, x2, y2) => {
    const sx = Math.min(x1, x2), ex = Math.max(x1, x2);
    const sy = Math.min(y1, y2), ey = Math.max(y1, y2);
    for (let y = sy; y <= ey; y++) {
      for (let x = sx; x <= ex; x++) {
        const t = getTile(world, x, y, true);
        if (!t) continue;
        t.ground = 'siege_stone';
        t.resource = null;
        if (t.building?.ancient) t.building = null;
      }
    }
  };

  // 雕凿 4 座有墙古墓秘室
  const tombChambers = [];
  const buildTombChamber = (tx, ty, doorSide, chamberName, tier) => {
    const half = 3;
    for (let dy = -half; dy <= half; dy++) {
      for (let dx = -half; dx <= half; dx++) {
        const x = tx + dx, y = ty + dy;
        const t = getTile(world, x, y, true);
        if (!t) continue;
        t.resource = null;
        t.building = null;
        t.ground = 'siege_stone';
        const isEdge = Math.abs(dx) === half || Math.abs(dy) === half;
        const isDoor =
          (doorSide === 'E' && dx === half && Math.abs(dy) <= 1) ||
          (doorSide === 'W' && dx === -half && Math.abs(dy) <= 1) ||
          (doorSide === 'N' && dy === -half && Math.abs(dx) <= 1) ||
          (doorSide === 'S' && dy === half && Math.abs(dx) <= 1);
        if (isEdge && !isDoor) {
          t.building = { id: 'brick_wall', dir: 1, hp: 600, maxHp: 600, ancient: true };
        }
      }
    }
    const poolDx = doorSide === 'E' ? -2 : (doorSide === 'W' ? 2 : -2);
    getTile(world, tx + poolDx, ty - 2, true).ground = 'water';
    getTile(world, tx + poolDx, ty + 2, true).resource = { type: 'spirit_ore', hp: 100, maxHp: 100, vein: true, reserves: seamVersion === SEAM_VERSION ? 24 : 300 };
    getTile(world, tx, ty, true).building = {
      id: 'tomb_chest', dir: 2, hp: 220, maxHp: 220,
      looted: false, tier, chamberName,
    };
    getTile(world, tx + (doorSide === 'E' ? 2 : -2), ty - 1, true).building = { id: 'campfire', dir: 1, hp: 140, maxHp: 140 };
    tombChambers.push({ name: chamberName, tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16, tier });
  };

  carveCorridor(cx - 15, cy - 1, cx - 3, cy + 1);
  carveCorridor(cx + 3, cy - 1, cx + 15, cy + 1);
  carveCorridor(cx - 14, cy + 2, cx - 13, cy + 13);
  carveCorridor(cx + 13, cy + 2, cx + 14, cy + 13);
  carveCorridor(cx - 1, cy - 15, cx + 1, cy - 3);

  buildTombChamber(cx - 18, cy,      'E', '西陵玄墓',     1);
  buildTombChamber(cx + 18, cy,      'W', '东岳藏珍殿',   1);
  buildTombChamber(cx - 14, cy + 16, 'N', '幽泉古冢',     2);
  buildTombChamber(cx + 14, cy + 16, 'N', '太初丹室遗迹', 2);

  // 北侧宏伟古龙王Boss巢穴
  const lairX = cx, lairY = cy - 20;
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -6; dx <= 6; dx++) {
      const x = lairX + dx, y = lairY + dy;
      const t = getTile(world, x, y, true);
      if (!t) continue;
      t.resource = null;
      t.building = null;
      t.ground = 'siege_stone';
      const isEdge = Math.abs(dx) === 6 || Math.abs(dy) === 5;
      const isSouthEntrance = dy === 5 && Math.abs(dx) <= 1;
      if (isEdge && !isSouthEntrance) {
        t.building = { id: 'brick_wall', dir: 1, hp: 900, maxHp: 900, ancient: true };
      }
    }
  }
  for (const [px, py] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) {
    getTile(world, lairX + px, lairY + py, true).resource = { type: 'spirit_ore', hp: 120, maxHp: 120, vein: true, reserves: seamVersion === SEAM_VERSION ? 48 : 340 };
  }
  getTile(world, lairX - 3, lairY + 4, true).building = { id: 'campfire', dir: 1, hp: 160, maxHp: 160 };
  getTile(world, lairX + 3, lairY + 4, true).building = { id: 'campfire', dir: 1, hp: 160, maxHp: 160 };
  getTile(world, lairX, lairY - 3, true).building = {
    id: 'tomb_chest', dir: 2, hp: 260, maxHp: 260,
    looted: false, tier: 3, chamberName: '龙王秘宝坛',
  };

  getTile(world, cx, cy, true).building = { id: 'mine_shaft', dir: 1, hp: 999, maxHp: 999 };
  getTile(world, cx, cy - 2, true).building = { id: 'campfire', dir: 1, hp: 120, maxHp: 120 };

  world.dragonSpawn = {
    tx: lairX,
    ty: lairY,
    x: lairX * TILE_SIZE + 16,
    y: lairY * TILE_SIZE + 16,
  };
  world.tombChambers = tombChambers;
  rebuildBuildingIndex(world);
  rebuildCropIndex(world);
  recomputeMultiBlockStructures(world);
  return world;
}

// 攻城战地图保持固定 44×30 封闭要塞/六大势力专属地形/深空虚空要塞 (isInfinite: false)
const SIEGE_THEME_BY_SETTLEMENT_ID = {
  qingyun: 'merchant',
  xuantian: 'sword',
  mojia: 'mojia',
  chiyan: 'corp',
  baigu: 'undead',
  cybertianting: 'tianting',
};

function resolveSiegeTheme(settlement, isSpaceSiege) {
  if (isSpaceSiege) return 'space';
  const raw = settlement?.originalFaction || settlement?.faction;
  if (raw && ['merchant', 'sword', 'mojia', 'corp', 'undead', 'tianting'].includes(raw)) return raw;
  return SIEGE_THEME_BY_SETTLEMENT_ID[settlement?.id] || 'merchant';
}

// v6.0.0 Milestone 5C：在荒野大地图上生成有真实建筑逻辑的人造古迹群（石拱桥驿亭、荒原旧风车农庄、边塞烽火瞭望堡、上古引水石渡槽）
function stampWildManMadeStructures(world, cx, cy) {
  if (!world) return;
  const prep = (tx, ty, ground = 'stone_floor') => {
    const t = getTile(world, tx, ty, true);
    if (!t) return null;
    clearMountainRock(t);
    t.resource = null;
    t.ruin = null;
    t.building = null;
    t.buildingPartOf = null;
    t.tilled = false;
    t.crop = null;
    if (ground) t.ground = ground;
    return t;
  };

  // 1) 西南古青石跨水拱桥与官道驿亭 (cx - 26, cy + 16)
  {
    const ox = cx - 26, oy = cy + 16;
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const isCanal = dx >= -1 && dx <= 0 && Math.abs(dy) >= 2;
        const isBridge = Math.abs(dy) <= 1;
        const t = prep(ox + dx, oy + dy, isCanal ? 'water' : isBridge ? 'stone_floor' : null);
        if (t && isBridge) t.isBridge = true;
      }
    }
    const l1 = prep(ox - 2, oy - 1, 'stone_floor');
    if (l1) l1.building = { id: 'spirit_lamp', dir: 1, dormant: true, relicSite: 'ferry', hp: 140, maxHp: 140 };
    const l2 = prep(ox + 2, oy + 1, 'stone_floor');
    if (l2) l2.building = { id: 'spirit_lamp', dir: 1, dormant: true, relicSite: 'ferry', hp: 140, maxHp: 140 };
    const chest = prep(ox + 3, oy - 1, 'stone_floor');
    if (chest) chest.building = { id: 'tomb_chest', relicSite: 'ferry', dir: 1, hp: 180, maxHp: 180, looted: false };
  }

  // 2) 西北荒原旧世风车农庄遗址 (cx - 24, cy - 22)
  {
    const ox = cx - 24, oy = cy - 22;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const edge = Math.abs(dx) === 2 || Math.abs(dy) === 2;
        const door = dy === 2 && dx === 0;
        const t = prep(ox + dx, oy + dy, 'stone_floor');
        if (t && edge && !door && !(dx === 2 && dy === -2)) {
          t.building = { id: 'stone_wall', dir: 1, hp: 220, maxHp: 220 };
        }
      }
    }
    const mill = prep(ox, oy, 'stone_floor');
    if (mill) mill.building = { id: 'wind_gen', dormant: true, dir: 1, hp: 200, maxHp: 200 };
    const stash = prep(ox - 1, oy - 1, 'stone_floor');
    if (stash) stash.building = { id: 'tomb_chest', relicSite: 'mill', dir: 1, hp: 220, maxHp: 220, looted: false };
    for (let fx = 3; fx <= 5; fx++) {
      for (let fy = -1; fy <= 1; fy++) {
        const ft = prep(ox + fx, oy + fy, 'grass');
        if (ft) {
          ft.tilled = true;
          ft.watered = true;
          ft.crop = { id: fy === 0 ? 'cyberwheat' : 'rice', progress: 0.85, stage: 3 };
        }
      }
    }
  }

  // 3) 东北边塞烽火瞭望戍堡 (cx + 24, cy - 24)
  {
    const ox = cx + 24, oy = cy - 24;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const edge = Math.abs(dx) === 2 || Math.abs(dy) === 2;
        const door = dx === -2 && dy === 0;
        const t = prep(ox + dx, oy + dy, 'siege_stone');
        if (t && edge && !door) {
          t.building = { id: 'brick_wall', dir: 1, hp: 260, maxHp: 260 };
        }
      }
    }
    const fire = prep(ox, oy, 'siege_stone');
    if (fire) fire.building = { id: 'campfire', dir: 1, hp: 140, maxHp: 140 };
    const chest = prep(ox + 1, oy - 1, 'siege_stone');
    if (chest) chest.building = { id: 'tomb_chest', relicSite: 'beacon', dir: 1, hp: 180, maxHp: 180, looted: false };
  }

  // 4) 东南上古引水石渡槽与灵泉圃 (cx + 22, cy + 24)
  {
    const ox = cx + 22, oy = cy + 24;
    for (let dx = -4; dx <= 4; dx++) {
      const top = prep(ox + dx, oy - 1, 'stone_floor');
      const mid = prep(ox + dx, oy, dx === 0 ? 'stone_floor' : 'water');
      const bot = prep(ox + dx, oy + 1, 'stone_floor');
      if (mid && dx === 0) mid.isBridge = true;
      if (top && Math.abs(dx) % 2 === 1) top.building = { id: 'spirit_lamp', dir: 1, dormant: true, relicSite: 'canal', hp: 120, maxHp: 120 };
      if (bot && dx === 3) bot.building = { id: 'tomb_chest', relicSite: 'canal', dir: 1, hp: 180, maxHp: 180, looted: false };
    }
  }
}

export function createSiegeWorld(settlement) {
  const W = 44, H = 30;
  const tiles = [];
  const garrison = settlement?.garrison || 12;
  const cosmicScale = settlement?.cosmicScale || 0;
  const isSpaceSiege = cosmicScale >= 2;
  const siegeTheme = resolveSiegeTheme(settlement, isSpaceSiege);
  const isFloatingDeck = isSpaceSiege || siegeTheme === 'tianting';
  const scaleHpMult = isSpaceSiege ? (1 + (cosmicScale - 1) * 0.35) : 1.0;

  // v6.0.0 Milestone 5A：彻底终结“永远都是换皮护城河加矩形城墙”！5 大差异化地面要塞建筑拓扑 + 浮空星港甲板
  const archetypeMap = {
    sword: 'canyon_keep',          // 层台双桥绝谷剑关（天然峭壁峡谷 + 南北双石桥 + 阶梯内外剑坛）
    merchant: 'harbor_bastion',    // 沧海双闸军港水寨（西北海湾码头栈桥 + 城内运河水闸 + 港务货仓）
    corp: 'desert_citadel',        // 赤漠双层瓮城重工堡（无水护城河！外瓮城诱敌杀伤院 + 熔渣沟 + 错位双内门）
    undead: 'catacomb_lair',       // 幽冥三岔地窟迷宫（岩体洞窟凿刻 + 中路重骨门 + 南北两条木栅暗道奇袭线）
    mojia: 'arcane_pylon_spire',   // 墨家三才星芒机关城（八角星芒棱堡 + 城外三座独立护盾雷塔前哨台）
  };
  const strongholdArchetype = isFloatingDeck ? 'orbital_deck' : (archetypeMap[siegeTheme] || 'harbor_bastion');

  const themeBiome = {
    space: 'cavern', tianting: 'cavern', merchant: 'bamboo',
    sword: 'tundra', mojia: 'ruins', corp: 'mountain', undead: 'cursed',
  }[siegeTheme] || 'ruins';

  const baseGround = isFloatingDeck ? 'void_space'
    : strongholdArchetype === 'canyon_keep' ? 'tundra'
    : strongholdArchetype === 'harbor_bastion' ? 'meadow'
    : strongholdArchetype === 'desert_citadel' ? 'desert_sand'
    : strongholdArchetype === 'catacomb_lair' ? 'cursed'
    : 'ruins_plain';

  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      row.push({
        x, y,
        biome: themeBiome,
        ground: baseGround,
        variant: (x + y) % 3,
        isBridge: false,
        isEnergyBridge: false,
        isCourtyard: false,
        tilled: false, watered: false, crop: null, resource: null, ruin: null, building: null, beltItem: null,
      });
    }
    tiles.push(row);
  }

  const themeWallMult = {
    merchant: 1.0, sword: 1.1, mojia: 1.15, corp: 1.2, undead: 0.95, tianting: 1.25, space: 1.25,
  }[siegeTheme] || 1.0;
  const wallHp = Math.round((isFloatingDeck ? 320 : 260) * scaleHpMult * themeWallMult);
  const gateHp = Math.round((isFloatingDeck ? 660 : 520) * scaleHpMult * themeWallMult);
  const barrackHp = Math.round((isFloatingDeck ? 460 : 380) * scaleHpMult);

  const setWall = (wx, wy, wallId = 'brick_wall', hpMult = 1) => {
    if (wy < 0 || wy >= H || wx < 0 || wx >= W) return;
    const hp = Math.round(wallHp * hpMult);
    tiles[wy][wx].resource = null;
    tiles[wy][wx].building = { id: wallId, dir: 1, hp, maxHp: hp, hostile: true };
  };
  const setGate = (gx, gy, hpMult = 1) => {
    if (gy < 0 || gy >= H || gx < 0 || gx >= W) return;
    const hp = Math.round(gateHp * hpMult);
    tiles[gy][gx].resource = null;
    tiles[gy][gx].building = { id: 'fortress_gate', dir: 3, hp, maxHp: hp, hostile: true };
  };
  const setTurret = (tx, ty, id = 'arrow_turret') => {
    if (ty < 0 || ty >= H || tx < 0 || tx >= W) return;
    const hp = Math.round((id === 'tesla_turret' ? 320 : 210) * scaleHpMult);
    tiles[ty][tx].resource = null;
    tiles[ty][tx].building = { id, dir: 3, hp, maxHp: hp, hostile: true, cd: 0.45, siegeTheme };
  };
  const setRock = (rx, ry) => {
    if (ry < 0 || ry >= H || rx < 0 || rx >= W) return;
    tiles[ry][rx].ground = 'mountain';
    tiles[ry][rx].resource = null;
    tiles[ry][rx].rock = { type: siegeTheme === 'undead' ? 'slate' : 'marble', hp: 160, maxHp: 160 };
  };

  let interiorZone = { minX: 22, maxX: 38, minY: 5, maxY: 24 };
  let breachLineX = 19;

  if (isFloatingDeck) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if ((x >= 16 && x <= 18 && y >= 13 && y <= 15) || (x >= 2 && x <= 15 && y >= 6 && y <= 23) || (x >= 19 && x <= 39 && y >= 3 && y <= 26)) {
          tiles[y][x].ground = 'space_deck';
          if (x >= 16 && x <= 18) { tiles[y][x].isBridge = true; tiles[y][x].isEnergyBridge = true; }
        }
      }
    }
    for (let y = 3; y <= 26; y++) {
      if (y >= 13 && y <= 15) setGate(19, y); else setWall(19, y);
      setWall(39, y);
    }
    for (let x = 20; x <= 38; x++) { setWall(x, 3); setWall(x, 26); }
    setTurret(20, 10, 'tesla_turret'); setTurret(20, 18, 'tesla_turret');
    setTurret(29, 9, 'tesla_turret');  setTurret(29, 19, 'tesla_turret');
  } else if (strongholdArchetype === 'canyon_keep') {
    // ① 层台双桥绝谷剑关：中路深涧断崖不可直渡，必须走北上桥(y=7..9)或南下桥(y=20..22)攻破双涧剑门！
    breachLineX = 19;
    for (let y = 0; y < H; y++) {
      for (let x = 14; x <= 17; x++) {
        const onNorthBridge = y >= 7 && y <= 9;
        const onSouthBridge = y >= 20 && y <= 22;
        if (onNorthBridge || onSouthBridge) {
          tiles[y][x].ground = 'stone_floor';
          tiles[y][x].isBridge = true;
        } else {
          tiles[y][x].ground = 'water';
        }
      }
      if (y <= 2 || y >= 27) {
        for (let x = 12; x <= 41; x++) setRock(x, y);
      }
    }
    // 中央孤峰峭壁把峡谷一分为二
    for (let y = 12; y <= 17; y++) for (let x = 11; x <= 13; x++) setRock(x, y);
    for (let y = 3; y <= 26; y++) {
      for (let x = 19; x <= 39; x++) {
        tiles[y][x].ground = x >= 28 ? 'stone_floor' : 'siege_stone';
        tiles[y][x].isCourtyard = true;
      }
      if ((y >= 7 && y <= 9) || (y >= 20 && y <= 22)) setGate(19, y, 0.92);
      else setWall(19, y, 'jade_wall');
      setWall(39, y, 'jade_wall');
    }
    for (let x = 20; x <= 38; x++) { setWall(x, 3, 'jade_wall'); setWall(x, 26, 'jade_wall'); }
    // 二阶内剑坛矮墙与中门
    for (let y = 6; y <= 23; y++) {
      if (y < 12 || y > 17) setWall(28, y, 'jade_wall', 0.8);
    }
    setTurret(20, 5, 'arrow_turret'); setTurret(20, 11, 'arrow_turret');
    setTurret(20, 18, 'arrow_turret'); setTurret(20, 24, 'arrow_turret');
    setTurret(29, 11, 'tesla_turret'); setTurret(29, 18, 'tesla_turret');
  } else if (strongholdArchetype === 'harbor_bastion') {
    // ② 沧海双闸军港水寨：北侧与西侧外港碧海 + 双木栈码头桥 + 城内十字运河船坞与商帮金库
    breachLineX = 18;
    interiorZone = { minX: 19, maxX: 38, minY: 5, maxY: 25 };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const isHarborSea = (y <= 4 && x >= 8) || (x >= 13 && x <= 16 && !((y >= 9 && y <= 11) || (y >= 18 && y <= 20)));
        if (isHarborSea) tiles[y][x].ground = 'water';
        else if (x >= 13 && x <= 17 && ((y >= 9 && y <= 11) || (y >= 18 && y <= 20))) {
          tiles[y][x].ground = 'stone_floor';
          tiles[y][x].isBridge = true;
        } else if (x >= 18 && x <= 39 && y >= 5 && y <= 26) {
          // 城内横贯运河 + 南北跨河拱桥
          const innerCanal = y === 14 && x >= 20 && x <= 35 && x !== 25 && x !== 26 && x !== 32;
          tiles[y][x].ground = innerCanal ? 'water' : 'stone_floor';
          if (y === 14 && !innerCanal) tiles[y][x].isBridge = true;
          tiles[y][x].isCourtyard = !innerCanal;
        }
      }
    }
    for (let y = 5; y <= 26; y++) {
      if ((y >= 9 && y <= 11) || (y >= 18 && y <= 20)) setGate(18, y);
      else setWall(18, y);
      setWall(39, y);
    }
    for (let x = 19; x <= 38; x++) { setWall(x, 5); setWall(x, 26); }
    setTurret(19, 7, 'arrow_turret'); setTurret(19, 13, 'arrow_turret');
    setTurret(19, 22, 'arrow_turret'); setTurret(29, 10, 'tesla_turret'); setTurret(29, 19, 'tesla_turret');
    tiles[7][24].building = { id: 'storage_chest', dir: 1, hp: 240, maxHp: 240 };
    tiles[22][24].building = { id: 'storage_chest', dir: 1, hp: 240, maxHp: 240 };
  } else if (strongholdArchetype === 'desert_citadel') {
    // ③ 赤漠双层瓮城重工堡：无水护城河！第一道西瓮城门(x=14) -> 瓮城交叉火力院 -> 错位南北两道内城铁门(x=23) -> 熔炉核心
    breachLineX = 23;
    interiorZone = { minX: 24, maxX: 38, minY: 4, maxY: 25 };
    for (let y = 3; y <= 26; y++) {
      for (let x = 14; x <= 39; x++) {
        tiles[y][x].ground = x < 23 ? 'red_canyon' : 'siege_stone';
        tiles[y][x].isCourtyard = x >= 23;
      }
    }
    // 外瓮城围墙 (x=14..22, y=7..22)
    for (let y = 7; y <= 22; y++) {
      if (y >= 13 && y <= 15) setGate(14, y, 0.82);
      else setWall(14, y, 'iron_wall', 0.95);
    }
    for (let x = 14; x <= 22; x++) { setWall(x, 7, 'iron_wall', 0.95); setWall(x, 22, 'iron_wall', 0.95); }
    // 瓮城中央熔岩阻车壕，逼迫攻城军分流南北内门
    for (let y = 13; y <= 16; y++) for (let x = 19; x <= 21; x++) tiles[y][x].ground = 'lava_moat';
    // 主内城铁壁 (x=23..39, y=3..26)，南北双错位内门
    for (let y = 3; y <= 26; y++) {
      if ((y >= 9 && y <= 11) || (y >= 18 && y <= 20)) setGate(23, y, 0.95);
      else setWall(23, y, 'iron_wall');
      setWall(39, y, 'iron_wall');
    }
    for (let x = 24; x <= 38; x++) { setWall(x, 3, 'iron_wall'); setWall(x, 26, 'iron_wall'); }
    setTurret(18, 9, 'arrow_turret'); setTurret(18, 20, 'arrow_turret');
    setTurret(25, 14, 'tesla_turret'); setTurret(31, 8, 'tesla_turret'); setTurret(31, 21, 'tesla_turret');
  } else if (strongholdArchetype === 'catacomb_lair') {
    // ④ 幽冥三岔地窟迷宫：无方盒子城墙！天然山体岩窟凿出中路重骨门 + 北路/南路两条隐秘侧翼木栅甬道！
    breachLineX = 18;
    interiorZone = { minX: 21, maxX: 38, minY: 4, maxY: 25 };
    for (let y = 0; y < H; y++) {
      for (let x = 13; x < W; x++) {
        const inMainHall = x >= 21 && x <= 38 && y >= 5 && y <= 24;
        const inMidTunnel = x >= 13 && x <= 20 && y >= 13 && y <= 16;
        const inNorthFlank = x >= 13 && x <= 22 && y >= 5 && y <= 7;
        const inSouthFlank = x >= 13 && x <= 22 && y >= 22 && y <= 24;
        if (inMainHall || inMidTunnel || inNorthFlank || inSouthFlank) {
          tiles[y][x].ground = inMainHall ? 'siege_stone' : 'ruins_plain';
        } else {
          setRock(x, y);
        }
      }
    }
    // 窟内毒沼池点缀
    for (const [px, py] of [[25, 9], [26, 9], [25, 20], [26, 20]]) tiles[py][px].ground = 'poison_moat';
    // 中路正门重防 + 南北两条薄弱暗道木栅（玩家可走侧翼奇袭破栅绕后！）
    for (let y = 13; y <= 16; y++) setGate(18, y);
    for (let y = 5; y <= 7; y++) setWall(18, y, 'wood_wall', 0.55);
    for (let y = 22; y <= 24; y++) setWall(18, y, 'wood_wall', 0.55);
    setTurret(21, 12, 'arrow_turret'); setTurret(21, 17, 'arrow_turret');
    setTurret(30, 10, 'arrow_turret'); setTurret(30, 19, 'arrow_turret');
  } else {
    // ⑤ 墨家三才星芒机关城 (arcane_pylon_spire)：城外 3 座护盾雷塔前哨墩 + 斜切星芒棱堡双斜门
    breachLineX = 19;
    interiorZone = { minX: 20, maxX: 38, minY: 4, maxY: 25 };
    for (let y = 3; y <= 26; y++) {
      for (let x = 19; x <= 39; x++) {
        // 星芒切角护城壕
        const cornerCut = (x - 19 + Math.abs(y - 14.5)) < 4;
        tiles[y][x].ground = cornerCut ? 'water' : 'siege_stone';
        tiles[y][x].isCourtyard = !cornerCut;
      }
    }
    // 城外三才独立机关雷塔前哨墩
    for (const [px, py] of [[12, 6], [11, 14], [12, 22]]) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) tiles[py + dy][px + dx].ground = 'stone_floor';
      setTurret(px, py, 'tesla_turret');
    }
    for (let y = 3; y <= 26; y++) {
      if ((y >= 11 && y <= 13) || (y >= 16 && y <= 18)) setGate(19, y);
      else setWall(19, y);
      setWall(39, y);
    }
    for (let x = 20; x <= 38; x++) { setWall(x, 3); setWall(x, 26); }
    setTurret(21, 9, 'tesla_turret'); setTurret(21, 20, 'tesla_turret');
    setTurret(30, 11, 'tesla_turret'); setTurret(30, 18, 'tesla_turret');
  }

  // 在各城入口留出辨识度足够的轮廓和可利用的掩体。城内货路与主旗台始终可达。
  if (strongholdArchetype === 'harbor_bastion') {
    // 两条潮沟夹出仓栈和码头，北闸引入东岸，西南盐商栈道接应。
    for (let y = 0; y < H; y++) for (let x = 0; x < 13; x++) {
      const pier = x >= 7 && x <= 9 && y >= 17 && y <= 22;
      if (pier || (x >= 5 && (y === 10 || y === 19))) tiles[y][x].ground = 'stone_floor';
      else if (y <= 3 + Math.floor(x / 4) || y >= 26 - Math.floor(x / 3) || (x >= 8 && y >= 13 && y <= 15)) {
        tiles[y][x].ground = 'water';
      }
    }
    for (const x of [22, 29]) for (let y = 11; y <= 16; y++) {
      if (y !== 14 && !tiles[y][x].building) tiles[y][x].ground = 'water';
    }
    tiles[14][34].ground = 'stone_floor';
  } else if (strongholdArchetype === 'canyon_keep') {
    for (let x = 1; x <= 12; x++) {
      const top = 3 + Math.floor(x / 5);
      for (let y = 0; y < top; y++) { setRock(x, y); setRock(x, H - 1 - y); }
    }
    for (let y = 8; y <= 21; y++) {
      const r = Math.min(y - 8, 21 - y);
      for (let x = 8 - Math.min(2, r); x <= 8; x++) tiles[y][x].ground = 'stone_floor';
    }
  } else if (strongholdArchetype === 'arcane_pylon_spire') {
    // 三支导轨连着塔基，切开的水角要保留可走的内桥。
    for (let x = 19; x <= 24; x++) for (const y of [11,12,13,16,17,18]) {
      tiles[y][x].ground = 'stone_floor';
    }
    for (let i = 0; i <= 8; i++) for (const y of [14 - i, 14 + i]) {
      const x = 11 + Math.floor(i / 8);
      tiles[y][x].ground = 'stone_floor';
      if (i >= 2 && i <= 5) {
        tiles[y][x - 2].ground = 'water';
        tiles[y][x + 2].ground = 'water';
      }
    }
  } else if (strongholdArchetype === 'desert_citadel') {
    for (let y = 4; y <= 25; y++) {
      for (const x of [9, 10]) tiles[y][x].ground = 'siege_stone';
      if (y < 8 || y > 21) for (const x of [5, 6, 7, 12, 13]) tiles[y][x].ground = 'lava_moat';
    }
    // 热沟贯穿双层门之间的杀伤院，泄压成功后可走中线。
    for (let y = 11; y <= 18; y++) for (let x = 19; x <= 21; x++) tiles[y][x].ground = 'lava_moat';
  } else if (strongholdArchetype === 'catacomb_lair') {
    for (let y = 0; y < H; y++) {
      const dy = Math.min(y, H - 1 - y);
      if (dy <= 3 || (dy >= 9 && dy <= 11)) for (let x = 8; x < 13; x++) setRock(x, y);
    }
    for (const x of [26, 32]) for (let y = 10; y <= 19; y++) {
      if (y < 13 || y > 16) setRock(x, y);
    }
  } else if (strongholdArchetype === 'orbital_deck' && !isSpaceSiege) {
    // 断开的弧形廊桥围绕三座独立泊位，星轨启动后接通横向渡桥。
    for (let y = 6; y <= 23; y++) for (let x = 2; x <= 15; x++) {
      const distance = Math.abs(y - 14.5);
      if ((distance >= 4 && x < 7) || (distance >= 2 && distance <= 5 && x > 8)) tiles[y][x].ground = 'void_space';
    }
    for (const cy of [10, 19]) for (let x = 24; x <= 34; x++) {
      if (x !== 29 && x !== 30) tiles[cy][x].ground = 'void_space';
    }
  }

  // 共同的兵营、三座战后金库与主旗台。
  const fastUndead = siegeTheme === 'undead';
  tiles[7][27].resource = null;
  tiles[7][27].building = { id: 'enemy_barracks', dir: 3, hp: barrackHp, maxHp: barrackHp, hostile: true, spawnCd: fastUndead ? 7 : 12, fastUndead, siegeTheme };
  tiles[22][27].resource = null;
  tiles[22][27].building = { id: 'enemy_barracks', dir: 3, hp: barrackHp, maxHp: barrackHp, hostile: true, spawnCd: fastUndead ? 9 : 15, fastUndead, siegeTheme };

  const vaultCoords = [[35, 8], [37, 14], [35, 21]];
  for (const [vx, vy] of vaultCoords) {
    if (tiles[vy]?.[vx] && !tiles[vy][vx].building) {
      tiles[vy][vx].ground = isFloatingDeck ? 'space_deck' : 'stone_floor';
      tiles[vy][vx].resource = null;
      tiles[vy][vx].building = { id: 'tomb_chest', dir: 3, hp: 260, maxHp: 260, looted: false };
    }
  }

  const siegeWorld = {
    isInfinite: false,
    layerType: 'siege',
    width: W, height: H, tiles,
    spawnX: 5, spawnY: 14,
    settlement,
    cosmicScale,
    isSpaceSiege,
    siegeTheme,
    strongholdArchetype,
    interiorZone,
    breachLineX,
    conquestPedestal: { tx: 34, ty: 14 },
    victoryClaimed: false,
    postVictoryDecision: null,
    bossType: (isSpaceSiege || siegeTheme === 'tianting') ? 'boss_cosmic_deity' : 'boss_lord',
  };
  rebuildBuildingIndex(siegeWorld);
  rebuildCropIndex(siegeWorld);
  recomputeMultiBlockStructures(siegeWorld);
  return siegeWorld;
}

const SOLID_BUILDING_IDS = new Set([
  'sect_palace', 'palace', 'bed_house', 'alchemy_stove', 'alchemy_hall', 'grand_warehouse', 'storage_chest', 'beast_pen',
  'academy', 'brick_wall', 'wood_wall', 'stone_wall', 'jade_wall', 'iron_wall', 'wood_fence',
  'array_pillar', 'fortress_gate', 'enemy_barracks',
  'arrow_turret', 'tesla_turret', 'drill', 'furnace', 'assembler', 'collector',
  'wind_gen', 'spirit_reactor', 'wonder_taiji', 'wonder_stargate',
  'drone_hub', 'training_dummy', 'tomb_chest', 'spirit_pillar',
  'pass_gatehouse', 'warning_bell', 'resonance_furnace', 'memorial_stele',
  'surface_shipyard', 'orbital_elevator_base', 'planetary_dyson_relay',
]);

function _isSolidBuildingId(bId, isHostile = false, hostileBuilding = false) {
  if (typeof bId !== 'string' || !bId) return false;
  const def = Object.hasOwn(BUILDINGS, bId) ? BUILDINGS[bId] : null;
  if (bId === 'auto_door' || bId === 'wood_gate' || bId === 'iron_gate' || def?.blocksHostileOnly === true) {
    return !!isHostile && !hostileBuilding;
  }
  if (SOLID_BUILDING_IDS.has(bId)) return true;
  return Boolean(def?.solid);
}

const SOLID_RESOURCE_TYPES = new Set([
  'pine',
  'stone',
  'stone_vein',
  'iron_ore',
  'copper_ore',
  'coal',
  'coal_ore',
  'spirit_ore',
  'crystal_vein',
  'spirit_crystal',
  'mountain_rock',
]);

// 权威单格实体阻挡判定（兼容传 tile 对象，或传 (world, tx, ty) 坐标；v3.3.1 完整覆盖多格建筑副占位格 buildingPartOf！）
export function isTileSolid(tileOrWorld, tx, ty, isHostile = false) {
  const hasWorld = typeof tx === 'number' && typeof ty === 'number';
  const tile = hasWorld
    ? getTile(tileOrWorld, tx, ty, false)
    : tileOrWorld;
  if (!tile || tile.cityHouse === true) return true;
  // v3.9.0 升降吊桥权威判定：放下时可通行（即使跨越水域/岩浆），收起时彻底封道阻挡
  const rawBld = tile.building && !tile.building.blueprint ? tile.building : null;
  let partAnchorBld = null;
  if (hasBuildingPart(tile)) {
    const part = tile.buildingPartOf;
    if (hasWorld) {
      const anchor = getTile(tileOrWorld, part.ox, part.oy, false);
      if (anchor?.building && !anchor.building.blueprint) partAnchorBld = anchor.building;
    } else if (part.id === 'drawbridge') {
      partAnchorBld = { id: 'drawbridge', raised: Boolean(part.raised) };
    }
  }
  const activeBridge = rawBld?.id === 'drawbridge' ? rawBld : (partAnchorBld?.id === 'drawbridge' ? partAnchorBld : null);
  if (activeBridge) return Boolean(activeBridge.raised);
  if (rawBld?.id === 'auto_door' && rawBld.lockedClosed) return true;
  if (hasMountainRock(tile)) return true;
  if (hasReservedFootprint(tile) && tile.megaFootprint.solid !== false) return true;
  if (
    tile.ground === 'water' ||
    tile.ground === 'lava' ||
    tile.ground === 'lava_moat' ||
    tile.ground === 'poison_moat' ||
    tile.ground === 'ruin_wall' ||
    tile.ground === 'void_space'
  ) return true;
  if (tile.resource && SOLID_RESOURCE_TYPES.has(tile.resource.type)) return true;
  if (tile.building && !tile.building.blueprint) {
    if (_isSolidBuildingId(tile.building.id, isHostile, tile.building.hostile)) return true;
  }
  if (hasBuildingPart(tile)) {
    const part = tile.buildingPartOf;
    if (hasWorld) {
      const anchor = getTile(tileOrWorld, part.ox, part.oy, false);
      if (anchor?.building) {
        if (anchor.building.blueprint) return false;
        if (_isSolidBuildingId(anchor.building.id, isHostile, anchor.building.hostile)) return true;
      }
    } else {
      if (_isSolidBuildingId(part.id, isHostile, false)) return true;
    }
  }
  return false;
}

export function isTileBlocked(world, tx, ty, flying = false, isHostile = false, allowGenerate = true) {
  if (!world) return true;
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return true;
  if (!world.isInfinite && (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height)) return true;
  // P0 零生块防线：敌对单位或 allowGenerate === false（自主野生生物/血月奔逃）绝不触发新区块流式生成，未加载区块视为边界（即使飞行态亦然！）
  const shouldCreate = Boolean(world.isInfinite && !isHostile && allowGenerate !== false);
  const tile = getTile(world, tx, ty, shouldCreate);
  if (!tile) return true;
  if (flying) return false;
  return isTileSolid(world, tx, ty, isHostile);
}

// 井口为局部原点。地宫每走一格，落点沿同一方向平移四格。
// 预览绝不生成区块；仅在玩家确认折跃时加载目标与相邻两圈。
export function cavernFoldTarget(game, generate = false) {
  const { surface, cavern } = game.worlds || {};
  const origin = game.surfacePos, p = game.player;
  if (game.activeLayer !== 'cavern' || !surface || !cavern || !origin || !p ||
      ![origin.x, origin.y, p.x, p.y, cavern.spawnX, cavern.spawnY].every(Number.isFinite)) return null;
  const x = Math.floor(p.x / TILE_SIZE), y = Math.floor(p.y / TILE_SIZE);
  const tx = Math.floor(origin.x / TILE_SIZE) + (x - cavern.spawnX) * 4;
  const ty = Math.floor(origin.y / TILE_SIZE) + (y - cavern.spawnY) * 4;
  if (![tx, ty].every(Number.isSafeInteger)) return null;
  const aim = { x, y, tx, ty, landing: null };
  for (let r = 0; r <= 2; r++) {
    for (let j = -r; j <= r; j++) {
      for (let i = -r; i <= r; i++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        const t = getTile(surface, tx + i, ty + j, generate);
        if (!t && !generate && surface.isInfinite) return { ...aim, unknown: true };
        if (!t || t.building || t.buildingPartOf || t.ruin || t.resource || t.crop ||
            isTileBlocked(surface, tx + i, ty + j, false, false, false)) continue;
        const open = [[0, 1], [1, 0], [-1, 0], [0, -1]].some(([dx, dy]) =>
          !isTileBlocked(surface, tx + i + dx, ty + j + dy, false, false, generate));
        if (open) return { ...aim, landing: { tx: tx + i, ty: ty + j } };
      }
    }
  }
  return aim;
}

// P0 零生块碰撞查询独立导出（供野生灵兽等自主单位防血月长距离奔逃无限撑爆区块！）
export function isTileBlockedNoGen(world, tx, ty, flying = false, isHostile = false) {
  return isTileBlocked(world, tx, ty, flying, isHostile, false);
}

// MT-02/03/04 唯一权威安全刷怪/召唤落点解析器（单次有界 4 向 BFS 保证无山岩、无阻挡、净空合规且 4 向连通可达；无解严格返回 null！）
export function findReachableSpawn(world, opts = {}) {
  if (!world) return null;
  const avoidRock = opts.avoidRock !== false;
  const isHostile = opts.isHostile !== undefined ? !!opts.isHostile : true;
  const clearanceRadius = Math.max(0, Math.min(3, Math.floor(Number(opts.clearanceRadius) || 0)));
  const maxNodes = Math.max(256, Math.min(12000, Math.floor(Number(opts.maxSearchNodes) || 4096)));

  // 单位自适应判定：显式传 unit:'tiles' 或 minTiles/maxTiles 按格计；否则 >64 像素按像素换算
  const useTileUnitsForDist = opts.unit === 'tiles'
    || (opts.unit !== 'px' && opts.unit !== 'pixels'
      && opts.minTiles === undefined && opts.maxTiles === undefined
      && ((opts.maxDistance !== undefined && opts.maxDistance <= 64) && (opts.minDistance === undefined || opts.minDistance < 64)));

  const parsePointToTile = (pt, fallbackTx, fallbackTy) => {
    if (!pt || typeof pt !== 'object') return { tx: fallbackTx, ty: fallbackTy };
    if (Number.isFinite(pt.tx) && Number.isFinite(pt.ty)) {
      return { tx: Math.floor(pt.tx), ty: Math.floor(pt.ty) };
    }
    if (Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
      if (opts.unit === 'tiles' || (useTileUnitsForDist && Math.abs(pt.x) <= 128 && Math.abs(pt.y) <= 128)) {
        return { tx: Math.floor(pt.x), ty: Math.floor(pt.y) };
      }
      return { tx: Math.floor(pt.x / TILE_SIZE), ty: Math.floor(pt.y / TILE_SIZE) };
    }
    return { tx: fallbackTx, ty: fallbackTy };
  };

  const defTx = Number.isFinite(world.spawnX) ? Math.floor(world.spawnX) : Math.floor(MAP_W / 2);
  const defTy = Number.isFinite(world.spawnY) ? Math.floor(world.spawnY) : Math.floor(MAP_H / 2);
  const orig = parsePointToTile(opts.origin, defTx, defTy);
  const reach = opts.reachTarget ? parsePointToTile(opts.reachTarget, orig.tx, orig.ty) : orig;
  const prefTarget = opts.target ? parsePointToTile(opts.target, orig.tx, orig.ty) : null;

  let minTiles = 0;
  let maxTiles = 28;
  if (Number.isFinite(opts.minTiles)) {
    minTiles = Math.max(0, opts.minTiles);
  } else if (Number.isFinite(opts.minDistance)) {
    minTiles = Math.max(0, useTileUnitsForDist ? opts.minDistance : opts.minDistance / TILE_SIZE);
  }
  if (Number.isFinite(opts.maxTiles)) {
    maxTiles = Math.max(minTiles + 1, opts.maxTiles);
  } else if (Number.isFinite(opts.maxDistance)) {
    maxTiles = Math.max(minTiles + 1, useTileUnitsForDist ? opts.maxDistance : opts.maxDistance / TILE_SIZE);
  }
  const searchCap = Math.min(46, Math.ceil(Math.max(maxTiles + 4, prefTarget ? Math.hypot(prefTarget.tx - reach.tx, prefTarget.ty - reach.ty) + 6 : 0)));

  const canTraverseTile = (tx, ty) => {
    if (!world.isInfinite && (tx < 1 || ty < 1 || tx >= world.width - 1 || ty >= world.height - 1)) return false;
    const t = getTile(world, tx, ty, !!world.isInfinite);
    if (!t) return false;
    if (avoidRock && hasMountainRock(t)) return false;
    return !isTileBlocked(world, tx, ty, false, isHostile);
  };

  const hasClearance = (tx, ty, rad) => {
    if (!canTraverseTile(tx, ty)) return false;
    if (rad <= 0) return true;
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (dx === 0 && dy === 0) continue;
        if (!canTraverseTile(tx + dx, ty + dy)) return false;
      }
    }
    return true;
  };

  // 找到紧贴 reach 起点的可通行 BFS 种子格（防起点恰好站在大殿/桥边）
  let startTx = null, startTy = null;
  for (let rad = 0; rad <= 3 && startTx === null; rad++) {
    for (let dy = -rad; dy <= rad && startTx === null; dy++) {
      for (let dx = -rad; dx <= rad && startTx === null; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        if (canTraverseTile(reach.tx + dx, reach.ty + dy)) {
          startTx = reach.tx + dx;
          startTy = reach.ty + dy;
        }
      }
    }
  }
  if (startTx === null) return null;

  // 单次高速有界 4 向 BFS（使用扁平队列避免 shift 开销）
  const visited = new Set([`${startTx},${startTy}`]);
  const qx = [startTx];
  const qy = [startTy];
  let head = 0;
  const candidates = [];

  while (head < qx.length && visited.size < maxNodes) {
    const cx = qx[head];
    const cy = qy[head];
    head++;

    const dOrig = Math.hypot(cx - orig.tx, cy - orig.ty);
    if (dOrig >= minTiles && dOrig <= maxTiles && hasClearance(cx, cy, clearanceRadius)) {
      candidates.push({ tx: cx, ty: cy, distTiles: dOrig });
    }

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let i = 0; i < 4; i++) {
      const nx = cx + dirs[i][0];
      const ny = cy + dirs[i][1];
      if (Math.hypot(nx - reach.tx, ny - reach.ty) > searchCap) continue;
      const k = `${nx},${ny}`;
      if (visited.has(k)) continue;
      if (!canTraverseTile(nx, ny)) continue;
      visited.add(k);
      qx.push(nx);
      qy.push(ny);
    }
  }

  if (candidates.length === 0) return null;

  let chosen = null;
  if (prefTarget) {
    // 优先选择最靠近 target 的合法可达落点（支持可选小抖动防多怪叠点）
    candidates.sort((a, b) => {
      const da = Math.hypot(a.tx - prefTarget.tx, a.ty - prefTarget.ty);
      const db = Math.hypot(b.tx - prefTarget.tx, b.ty - prefTarget.ty);
      return da - db;
    });
    const poolSize = opts.jitter ? Math.min(candidates.length, Math.max(1, Math.floor(Number(opts.jitter) || 1))) : 1;
    chosen = candidates[Math.floor(Math.random() * poolSize)];
  } else if (Number.isFinite(opts.angle)) {
    const wantDx = Math.cos(opts.angle);
    const wantDy = Math.sin(opts.angle);
    candidates.sort((a, b) => {
      const la = Math.hypot(a.tx - orig.tx, a.ty - orig.ty) || 1;
      const lb = Math.hypot(b.tx - orig.tx, b.ty - orig.ty) || 1;
      const dotA = ((a.tx - orig.tx) / la) * wantDx + ((a.ty - orig.ty) / la) * wantDy;
      const dotB = ((b.tx - orig.tx) / lb) * wantDx + ((b.ty - orig.ty) / lb) * wantDy;
      return dotB - dotA;
    });
    const poolSize = Math.min(candidates.length, Math.max(1, Math.floor(Number(opts.jitter) || 4)));
    chosen = candidates[Math.floor(Math.random() * poolSize)];
  } else {
    chosen = candidates[Math.floor(Math.random() * candidates.length)];
  }

  const tile = getTile(world, chosen.tx, chosen.ty, false);
  return {
    tx: chosen.tx,
    ty: chosen.ty,
    x: chosen.tx * TILE_SIZE + 16,
    y: chosen.ty * TILE_SIZE + 16,
    tile,
    distTiles: chosen.distTiles,
    distPx: chosen.distTiles * TILE_SIZE,
  };
}

export function getBiomeName(world, tx, ty) {
  const tile = getTile(world, tx, ty, false);
  if (!tile) return '无尽灵域';
  const b = tile.biome;
  return (BIOMES[b] && BIOMES[b].name) || '灵域';
}

// =========================================================================
// v3.5.0 宗门安全区 × 荒野险境分级（地表宗门核心 24 格内零随机野怪刷新）
// =========================================================================
export const SAFE_ZONE_RADIUS_TILES = 24;

export function getSafeZoneCenter(world) {
  const tx = Number.isFinite(Number(world?.spawnX))
    ? Number(world.spawnX)
    : (Number.isFinite(Number(world?.spawnTx)) ? Number(world.spawnTx) : 44);
  const ty = Number.isFinite(Number(world?.spawnY))
    ? Number(world.spawnY)
    : (Number.isFinite(Number(world?.spawnTy)) ? Number(world.spawnTy) : 44);
  return {
    tx,
    ty,
    x: tx * TILE_SIZE + TILE_SIZE / 2,
    y: ty * TILE_SIZE + TILE_SIZE / 2,
  };
}

function isSurfaceSafeZoneWorld(world) {
  if (!world || typeof world !== 'object') return false;
  if (world.isSiege || world.isSpaceSiege || world.isCavern) return false;
  const layer = world.layerType || world.layer || 'surface';
  return layer === 'surface';
}

export function isInSafeZone(world, xOrTx, yOrTy, isTiles = false) {
  if (!isSurfaceSafeZoneWorld(world)) return false;
  const nx = Number(xOrTx);
  const ny = Number(yOrTy);
  if (!Number.isFinite(nx) || !Number.isFinite(ny)) return false;
  const ctr = getSafeZoneCenter(world);
  const tx = isTiles ? nx : (nx / TILE_SIZE - 0.5);
  const ty = isTiles ? ny : (ny / TILE_SIZE - 0.5);
  return Math.hypot(tx - ctr.tx, ty - ctr.ty) <= SAFE_ZONE_RADIUS_TILES;
}

export function getWildernessTier(world, xOrTx, yOrTy, isTiles = false) {
  const nx = Number(xOrTx);
  const ny = Number(yOrTy);
  const ctr = getSafeZoneCenter(world);
  const distTiles = (Number.isFinite(nx) && Number.isFinite(ny))
    ? Math.hypot((isTiles ? nx : (nx / TILE_SIZE - 0.5)) - ctr.tx, (isTiles ? ny : (ny / TILE_SIZE - 0.5)) - ctr.ty)
    : Infinity;

  if (!isSurfaceSafeZoneWorld(world)) {
    const layer = world?.layerType || world?.layer || '';
    if (world?.isSiege || world?.isSpaceSiege || layer === 'siege') {
      return { tier: 3, label: '要塞战区', safe: false, distTiles };
    }
    if (world?.isCavern || layer === 'cavern') {
      return { tier: 2, label: '地脉险境', safe: false, distTiles };
    }
    return { tier: 1, label: '近郊野林', safe: false, distTiles };
  }

  if (distTiles <= SAFE_ZONE_RADIUS_TILES) {
    return { tier: 0, label: '安全区', safe: true, distTiles };
  }
  if (distTiles <= 48) {
    return { tier: 1, label: '近郊野林', safe: false, distTiles };
  }
  if (distTiles <= 84) {
    return { tier: 2, label: '幽谷险境', safe: false, distTiles };
  }
  return { tier: 3, label: '荒原禁地', safe: false, distTiles };
}
