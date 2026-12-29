// 《灵枢纪元》天工自定义产线蓝图引擎 (js/blueprints.js)
// -----------------------------------------------------------------------------
// · 支持框选复制现有产线建筑布局 (captureBlueprintRect)
// · 支持 90° 顺时针旋转传送带与机器朝向 (rotateBlueprint)
// · 命名收藏与管理至 game.customBlueprints (saveCustomBlueprint / deleteCustomBlueprint)
// · 单格同源校验 (validateBlueprintTile) 供 renderer.js 预览与落地建造 100% 一致
// · 两阶段原子事务铺设 (placeCustomBlueprint)：Pass 1 实体化全格校验，Pass 2 预检扣料并支持完整回滚
// · 严格白名单字段清洗与尺寸/字节硬限：宽≤24、高≤24、格数≤576、重算成本、总序列化字节≤120KB
// -----------------------------------------------------------------------------

import { BUILDINGS, ITEMS, TILE_SIZE, resolveMineableVeinOutput, getBuildingFootprint } from './config.js';
import * as World from './world.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import {
  getTile as getWorldTile,
  markTileDirty,
  syncBuildingIndexForTile,
  getBuildingSize,
  hasBuildingPart,
  placeMultiTileBuilding,
  recomputeMultiBlockStructures,
} from './world.js';
import { ASSEMBLER_RECIPES, isValidDrillVein as factoryIsValidDrillVein } from './factory.js';

export const MAX_BLUEPRINT_SPAN = 24;
export const MAX_BLUEPRINT_ITEMS = 576; // 24 × 24
export const MAX_SAVED_BLUEPRINTS = 24;
export const MAX_BLUEPRINTS_BYTES = 120000; // <= 120KB (同时严格满足 <= 120,000 与 <= 120*1024)

// 禁止被蓝图批量克隆的唯一奇观/核心大殿/敌方建筑
const NON_COPYABLE_IDS = new Set([
  'sect_palace',
  'palace',
  'wonder_taiji',
  'wonder_stargate',
  'fortress_gate',
  'enemy_barracks',
  'mine_shaft',
]);

// 不可建造地块类型（水域 / 岩浆 / 毒潭 / 虚空 / 废墟墙）
const BLOCKED_GROUNDS = new Set([
  'water',
  'deep_water',
  'lava',
  'lava_moat',
  'poison_moat',
  'void_space',
  'ruin_wall',
  'abyss',
]);

const _textEncoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;

export function getSerializedByteLength(value) {
  let json = '';
  try {
    json = typeof value === 'string' ? value : JSON.stringify(value);
  } catch (_) {
    return Infinity;
  }
  if (_textEncoder) return _textEncoder.encode(json).length;
  // 无 TextEncoder 环境下的 UTF-8 字节数精确计算
  let bytes = 0;
  for (let i = 0; i < json.length; i++) {
    const code = json.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff) { bytes += 4; i += 1; }
    else bytes += 3;
  }
  return bytes;
}

function _normDir(dir) {
  const n = Number(dir);
  if (!Number.isFinite(n)) return 1;
  return ((Math.trunc(n) % 4) + 4) % 4;
}

function _normRecipeIdx(idx) {
  const n = Number(idx);
  if (!Number.isFinite(n)) return 0;
  const len = Array.isArray(ASSEMBLER_RECIPES) && ASSEMBLER_RECIPES.length > 0 ? ASSEMBLER_RECIPES.length : 8;
  return ((Math.trunc(n) % len) + len) % len;
}

function _cleanText(raw, fallback, maxLen) {
  const str = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, maxLen);
  return str || fallback;
}

function _isCopyableBuilding(bId) {
  if (typeof bId !== 'string' || !bId || NON_COPYABLE_IDS.has(bId)) return false;
  const def = Object.hasOwn(BUILDINGS, bId) ? BUILDINGS[bId] : null;
  if (!def || def.hostileOnly || def.unique) return false;
  return true;
}

/**
 * 权威矿脉/山体矿脉校验（#17 与 world.js / factory.js / renderer.js / game.js 100% 同源复用）：
 * 统一委托 Factory.isValidDrillVein(tileOrRes, world)，支持真实矿脉、已凿山腹 cave_stone 与邻接山体矿脉！
 */
export function isValidDrillVein(tileOrRes, world = null) {
  if (typeof factoryIsValidDrillVein === 'function') {
    return Boolean(factoryIsValidDrillVein(tileOrRes, world));
  }
  if (!tileOrRes || typeof tileOrRes !== 'object') return false;
  const resource = ('resource' in tileOrRes) ? tileOrRes.resource : tileOrRes;
  return resolveMineableVeinOutput(resource) !== null;
}

function _hasMountainRock(tile) {
  if (!tile) return false;
  if (typeof World.hasMountainRock === 'function') return !!World.hasMountainRock(tile);
  return !!(tile.rock || tile.resource?.isMountainRock);
}

function _getFootprint(bId) {
  if (typeof getBuildingSize === 'function') return getBuildingSize(bId);
  if (typeof getBuildingFootprint === 'function') return getBuildingFootprint(bId);
  return { w: 1, h: 1 };
}

function _canPlaceStructureOnTile(tile, bId, world = null) {
  if (!tile) return false;
  if (_hasMountainRock(tile)) return false;
  if (hasBuildingPart(tile)) return false;
  if (typeof World.canPlaceStructure === 'function') {
    const res = World.canPlaceStructure(tile, bId, world);
    if (res === false || (res && typeof res === 'object' && (res.ok === false || res.valid === false))) {
      return false;
    }
  }
  return true;
}

function _isRealOreVein(resource, world = null) {
  return isValidDrillVein(resource, world);
}

export function computeBlueprintCost(items = []) {
  const total = {};
  if (!Array.isArray(items)) return total;
  for (const it of items) {
    const def = it && typeof it.id === 'string' && Object.hasOwn(BUILDINGS, it.id) ? BUILDINGS[it.id] : null;
    if (!def?.cost) continue;
    for (const [resId, amt] of Object.entries(def.cost)) {
      if (!Object.hasOwn(def.cost, resId)) continue;
      const n = Math.max(0, Math.floor(Number(amt) || 0));
      if (n > 0) total[resId] = (total[resId] || 0) + n;
    }
  }
  return total;
}

// 严格白名单清洗：仅保留结构布局 (dx, dy, id, dir, recipeIdx)，绝对剥离任何机器库存/进度/血量/beltItem
// 同时严格校验宽≤24、高≤24、格数≤576、坐标/方向/配方均为合法整数！
function _sanitizeItems(rawItems = []) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, items: [], width: 0, height: 0, reason: '蓝图不含任何建筑' };
  }
  if (rawItems.length > MAX_BLUEPRINT_ITEMS) {
    return { ok: false, items: [], width: 0, height: 0, reason: `蓝图建筑数超出上限（最多 ${MAX_BLUEPRINT_ITEMS} 格）` };
  }

  const valid = [];
  let minX = Infinity, minY = Infinity;
  let maxRawX = -Infinity, maxRawY = -Infinity;
  const seenPos = new Set();

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    if (!_isCopyableBuilding(raw.id)) continue;
    const dx = Number(raw.dx);
    const dy = Number(raw.dy);
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || !Number.isInteger(dx) || !Number.isInteger(dy)) continue;

    // 校验方向必须为有限数（避免注入非法对象/NaN 绕过）
    const rawDir = raw.dir === undefined ? 1 : Number(raw.dir);
    if (!Number.isFinite(rawDir)) continue;

    const { w: bw, h: bh } = _getFootprint(raw.id);
    let overlaps = false;
    for (let fy = 0; fy < bh && !overlaps; fy++) {
      for (let fx = 0; fx < bw; fx++) {
        if (seenPos.has(`${dx + fx},${dy + fy}`)) {
          overlaps = true;
          break;
        }
      }
    }
    if (overlaps) continue;
    for (let fy = 0; fy < bh; fy++) {
      for (let fx = 0; fx < bw; fx++) {
        seenPos.add(`${dx + fx},${dy + fy}`);
      }
    }

    if (dx < minX) minX = dx;
    if (dy < minY) minY = dy;
    if (dx + bw - 1 > maxRawX) maxRawX = dx + bw - 1;
    if (dy + bh - 1 > maxRawY) maxRawY = dy + bh - 1;

    const cleanEntry = {
      dx,
      dy,
      id: raw.id,
      dir: _normDir(rawDir),
    };
    if (raw.id === 'assembler') {
      cleanEntry.recipeIdx = _normRecipeIdx(raw.recipeIdx ?? 0);
    } else if (raw.id === 'resonance_furnace') {
      cleanEntry.furnaceMode = raw.furnaceMode === 'overclock' ? 'overclock' : 'quiet';
    }
    valid.push(cleanEntry);
    if (valid.length > MAX_BLUEPRINT_ITEMS) {
      return { ok: false, items: [], width: 0, height: 0, reason: `蓝图建筑数超出上限（最多 ${MAX_BLUEPRINT_ITEMS} 格）` };
    }
  }

  if (valid.length === 0) {
    return { ok: false, items: [], width: 0, height: 0, reason: '选区内无可复制的合法设施' };
  }

  const width = (maxRawX - minX) + 1;
  const height = (maxRawY - minY) + 1;
  if (width > MAX_BLUEPRINT_SPAN || height > MAX_BLUEPRINT_SPAN) {
    return {
      ok: false,
      items: [],
      width,
      height,
      reason: `蓝图尺寸（${width}×${height}）超过上限（最大 ${MAX_BLUEPRINT_SPAN}×${MAX_BLUEPRINT_SPAN}）`,
    };
  }

  const normalized = valid.map((it) => ({
    ...it,
    dx: it.dx - minX,
    dy: it.dy - minY,
  }));

  return { ok: true, items: normalized, width, height, reason: '' };
}

/**
 * 清洗单套自定义蓝图（严格校验宽≤24、高≤24、格数≤576、合法整数方向/配方、重算建材成本，超限返回 null）。
 */
export function sanitizeCustomBlueprint(bp, fallbackName = '自定义产线') {
  if (!bp || typeof bp !== 'object') return null;
  const res = _sanitizeItems(bp.items);
  if (!res.ok || res.items.length === 0) return null;

  const cleanName = _cleanText(bp.name, fallbackName, 24);
  const cleanId = _cleanText(
    typeof bp.id === 'string' ? bp.id : '',
    `bp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    48
  );
  const cleanIcon = _cleanText(typeof bp.icon === 'string' ? bp.icon : '', '尺', 4);
  const createdAtRaw = Number(bp.createdAt);

  const sanitized = {
    id: cleanId,
    name: cleanName,
    icon: cleanIcon,
    width: res.width,
    height: res.height,
    rotation: _normDir(bp.rotation ?? 0),
    items: res.items,
    totalCost: computeBlueprintCost(res.items),
    createdAt: Number.isFinite(createdAtRaw) && createdAtRaw > 0 ? Math.floor(createdAtRaw) : Date.now(),
  };

  if (getSerializedByteLength(sanitized) > MAX_BLUEPRINTS_BYTES) return null;
  return sanitized;
}

/**
 * 批量清洗自定义蓝图列表（用于存档导入/反序列化/保存校验）：
 * 过滤非法或超尺寸条目、按 id 去重、重算成本、限制最多 24 套且总 UTF-8 序列化字节严格 ≤ 120KB。
 */
export function sanitizeCustomBlueprints(list, maxBytes = MAX_BLUEPRINTS_BYTES) {
  if (!Array.isArray(list) || list.length === 0) return [];
  const capBytes = Math.max(1024, Math.min(MAX_BLUEPRINTS_BYTES, Math.floor(Number(maxBytes) || MAX_BLUEPRINTS_BYTES)));
  const seenIds = new Set();
  const cleaned = [];

  for (let i = 0; i < list.length && cleaned.length < MAX_SAVED_BLUEPRINTS; i++) {
    const bp = sanitizeCustomBlueprint(list[i], `自定义产线#${cleaned.length + 1}`);
    if (!bp) continue;
    if (seenIds.has(bp.id)) continue;
    seenIds.add(bp.id);
    cleaned.push(bp);
  }

  // 严格保证整体 JSON 序列化后的 UTF-8 字节数 <= capBytes
  while (cleaned.length > 0 && getSerializedByteLength(cleaned) > capBytes) {
    cleaned.pop();
  }
  return cleaned;
}

/**
 * 序列化自定义蓝图数组供存盘写入（严格执行全部尺寸、合法性与 <=120KB 字节约束）。
 */
export function serializeCustomBlueprints(list, maxBytes = MAX_BLUEPRINTS_BYTES) {
  return sanitizeCustomBlueprints(list, maxBytes);
}

/**
 * 框选复制世界矩形区域内的现有产线建筑布局（严格仅采集布局与朝向，不复制库存或生产进度）。
 * 选区超 24×24 时自动按 MAX_BLUEPRINT_SPAN 截断，保证输出始终合法。
 */
export function captureBlueprintRect(world, x1, y1, x2, y2, name = '自定义产线') {
  if (!world) return null;
  const n1x = Number(x1), n2x = Number(x2), n1y = Number(y1), n2y = Number(y2);
  if (!Number.isFinite(n1x) || !Number.isFinite(n2x) || !Number.isFinite(n1y) || !Number.isFinite(n2y)) {
    return null;
  }

  const rawMinX = Math.floor(Math.min(n1x, n2x));
  const rawMaxX = Math.floor(Math.max(n1x, n2x));
  const rawMinY = Math.floor(Math.min(n1y, n2y));
  const rawMaxY = Math.floor(Math.max(n1y, n2y));

  const maxX = Math.min(rawMaxX, rawMinX + MAX_BLUEPRINT_SPAN - 1);
  const maxY = Math.min(rawMaxY, rawMinY + MAX_BLUEPRINT_SPAN - 1);
  const captured = [];

  for (let ty = rawMinY; ty <= maxY; ty++) {
    for (let tx = rawMinX; tx <= maxX; tx++) {
      const tile = getWorldTile(world, tx, ty, false);
      const b = tile?.building;
      if (!b || b.hostile || !_isCopyableBuilding(b.id)) continue;
      // 严禁采集 beltItem / inputItem / hasMat / readyOutput / timer / workProgress / hp！
      const entry = {
        dx: tx - rawMinX,
        dy: ty - rawMinY,
        id: b.id,
        dir: _normDir(b.dir ?? 1),
      };
      if (b.id === 'assembler') {
        entry.recipeIdx = _normRecipeIdx(b.recipeIdx ?? 0);
      } else if (b.id === 'resonance_furnace') {
        entry.furnaceMode = b.furnaceMode === 'overclock' ? 'overclock' : 'quiet';
      }
      captured.push(entry);
    }
  }

  if (captured.length === 0) return null;
  return sanitizeCustomBlueprint({ name, items: captured, rotation: 0 }, name);
}

/**
 * 将蓝图顺时针旋转 90°（返回新对象，不修改原蓝图；同步旋转每个传送带/分流器/机器的 dir 朝向）。
 * 坐标系：+x 为东，+y 为南，dir 0:N / 1:E / 2:S / 3:W。
 * 90° 顺时针：(dx, dy) -> (height - 1 - dy, dx)，dir -> (dir + 1) % 4。
 */
export function rotateBlueprint(bp) {
  const clean = sanitizeCustomBlueprint(bp);
  if (!clean) return null;
  const h = clean.height;
  const rotatedItems = clean.items.map((it) => {
    const { h: bh } = _getFootprint(it.id);
    return {
      ...it,
      dx: (h - bh) - it.dy,
      dy: it.dx,
      dir: (it.dir + 1) % 4,
    };
  });
  return sanitizeCustomBlueprint({
    ...clean,
    items: rotatedItems,
    rotation: (clean.rotation + 1) % 4,
  });
}

function _resolveBlueprint(game, bpOrId) {
  if (typeof bpOrId === 'string') {
    const list = Array.isArray(game?.customBlueprints) ? game.customBlueprints : [];
    return sanitizeCustomBlueprint(list.find((b) => b && b.id === bpOrId));
  }
  return sanitizeCustomBlueprint(bpOrId);
}

const CYCLE5_UNLOCK_SET = new Set([
  'pass_gatehouse', 'pass_command', 'mountain_engineering', 'ecology_survey',
  'guardian_encounter', 'resonance_industry', 'sect_traditions', 'mountain_ascension',
]);

function _isBuildingUnlockAllowed(game, def) {
  if (!def || !def.minUnlock) return true;
  if (!game || typeof game !== 'object') return true;
  if (game._devGodMode || game._devUnlocked) return true;
  if (typeof game.isUnlocked === 'function') {
    return Boolean(game.isUnlocked(def.minUnlock));
  }
  if (CYCLE5_UNLOCK_SET.has(def.minUnlock)) {
    return Array.isArray(game.unlockedSystems) && game.unlockedSystems.includes(def.minUnlock);
  }
  if (game.tutorialDone) return true;
  if (Array.isArray(game.unlockedSystems)) {
    return game.unlockedSystems.includes(def.minUnlock);
  }
  if (game.tutorialDone === false) return false;
  return true;
}

/**
 * 单格蓝图建造合法性权威判定（供 renderer.js 蓝图绿/红格预览 与 placeCustomBlueprint Pass 1 100% 同源复用！）：
 * 1. 先用 getTile(world, gx, gy, true) 实体化目标格（杜绝无限世界未生成区块绕过水域/树木校验）；
 * 2. 统一校验可复制性、渐进解锁权限 (minUnlock)、前置科技 (reqTech)、地图边界、掌门站位、水域/岩浆/毒潭/虚空/废墟墙、已有建筑、灵田作物、资源障碍；
 * 3. 钻机仅允许覆盖真实未枯竭矿脉/晶脉（或空地），严禁压覆树木、杂石与野生草药！
 */
export function validateBlueprintTile(world, game, gx, gy, bId) {
  const x = Math.floor(Number(gx));
  const y = Math.floor(Number(gy));
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { ok: false, valid: false, reason: '目标坐标无效', tile: null };
  }

  const def = (typeof bId === 'string' && Object.hasOwn(BUILDINGS, bId)) ? BUILDINGS[bId] : null;
  if (!def || !_isCopyableBuilding(bId)) {
    return { ok: false, valid: false, reason: '含不可复制建筑', tile: null };
  }

  if (game && game.activeLayer && game.activeLayer !== 'surface') {
    return { ok: false, valid: false, reason: '自定义蓝图仅可在表世界宗门领地架设', tile: null };
  }

  const devBypass = !!(game?._devGodMode || game?._devUnlocked);
  if (!devBypass && !_isBuildingUnlockAllowed(game, def)) {
    return { ok: false, valid: false, reason: `尚未解锁建筑权限（${def.name}）`, tile: null };
  }
  if (!devBypass && def.reqTech && typeof game?.hasTech === 'function' && !game.hasTech(def.reqTech)) {
    return { ok: false, valid: false, reason: `尚未研究前置科技（${def.name}）`, tile: null };
  }

  if (!world) {
    return { ok: false, valid: false, reason: '当前世界未就绪', tile: null };
  }

  const { w: bw, h: bh } = _getFootprint(bId);

  if (!world.isInfinite && (x < 0 || y < 0 || x + bw > world.width || y + bh > world.height)) {
    return { ok: false, valid: false, reason: '超出地图边界', tile: null, sizeW: bw, sizeH: bh };
  }

  // 掌门站位校验：禁止将实体建筑（含多格建筑全占地）盖在掌门脚下
  if (def.solid && game?.player && Number.isFinite(game.player.x) && Number.isFinite(game.player.y)) {
    const ptx = Math.floor(game.player.x / TILE_SIZE);
    const pty = Math.floor(game.player.y / TILE_SIZE);
    if (ptx >= x && ptx < x + bw && pty >= y && pty < y + bh) {
      return { ok: false, valid: false, reason: '实体建筑不可盖在掌门脚下', tile: null, sizeW: bw, sizeH: bh };
    }
  }

  // 实体化全部 sizeW × sizeH 占地格后再执行地形/障碍/作物/矿脉检查
  let anchorTile = null;
  for (let fy = 0; fy < bh; fy++) {
    for (let fx = 0; fx < bw; fx++) {
      const cell = getWorldTile(world, x + fx, y + fy, true);
      if (fx === 0 && fy === 0) anchorTile = cell;
      if (!cell) {
        return { ok: false, valid: false, reason: '目标地块无效或无法生成', tile: anchorTile, sizeW: bw, sizeH: bh };
      }
      if (_hasMountainRock(cell)) {
        return { ok: false, valid: false, reason: '未挖穿的实体山岩不可建造（请先采掘开辟洞厅）', tile: anchorTile, sizeW: bw, sizeH: bh };
      }
      const hasMegaFootprint = typeof World.hasReservedFootprint === 'function'
        ? World.hasReservedFootprint(cell)
        : Boolean(cell.megaFootprint && typeof cell.megaFootprint === 'object' && typeof cell.megaFootprint.id === 'string' && cell.megaFootprint.id.length > 0);
      if (hasMegaFootprint) {
        return { ok: false, valid: false, reason: '地块已被多格巨构或星舰坠骸占位（请避让其占地范围）', tile: anchorTile, sizeW: bw, sizeH: bh };
      }
      if (BLOCKED_GROUNDS.has(cell.ground) || cell.ruin || cell.building || hasBuildingPart(cell)) {
        return { ok: false, valid: false, reason: '地块被水域、岩浆、墙体、山岩或已有建筑占用', tile: anchorTile, sizeW: bw, sizeH: bh };
      }
      if (cell.crop) {
        return { ok: false, valid: false, reason: '地块上已有生长中的灵田作物', tile: anchorTile, sizeW: bw, sizeH: bh };
      }
      if (bId === 'drill') {
        if (!isValidDrillVein(cell, world)) {
          return { ok: false, valid: false, reason: '钻机必须架设于真实未枯竭矿脉、已凿山腹岩地或紧贴山体矿脉旁，严禁空草地与树林', tile: anchorTile, sizeW: bw, sizeH: bh };
        }
      } else if (cell.resource) {
        return { ok: false, valid: false, reason: '路径存在树木、矿石或资源阻挡', tile: anchorTile, sizeW: bw, sizeH: bh };
      }
    }
  }

  if (!_canPlaceStructureOnTile(anchorTile, bId, world)) {
    return { ok: false, valid: false, reason: '地块被水域、岩浆、墙体、山岩或已有建筑占用', tile: anchorTile, sizeW: bw, sizeH: bh };
  }

  return { ok: true, valid: true, reason: '', tile: anchorTile, sizeW: bw, sizeH: bh };
}

/**
 * 整组蓝图占地与建材预检（可供 renderer.js 绘制红/绿预览框，亦供 placeCustomBlueprint Pass 1 原子校验）。
 */
export function validateCustomBlueprintPlacement(game, bpOrId, tx, ty) {
  const bp = _resolveBlueprint(game, bpOrId);
  if (!game || !bp) {
    return { ok: false, reason: '无效或超限的自定义蓝图！', cells: [], totalCost: {}, missing: [] };
  }
  if (game.activeLayer !== 'surface') {
    return { ok: false, reason: '自定义蓝图仅可在表世界宗门领地架设！', cells: [], totalCost: bp.totalCost, missing: [] };
  }
  const world = game.worlds?.surface;
  if (!world) {
    return { ok: false, reason: '当前世界未就绪', cells: [], totalCost: bp.totalCost, missing: [] };
  }

  const baseTx = Math.floor(Number(tx));
  const baseTy = Math.floor(Number(ty));
  if (!Number.isFinite(baseTx) || !Number.isFinite(baseTy)) {
    return { ok: false, reason: '放置坐标无效', cells: [], totalCost: bp.totalCost, missing: [] };
  }

  const cells = [];
  const seenCoords = new Set();
  let firstError = null;

  for (const it of bp.items) {
    const gx = baseTx + it.dx;
    const gy = baseTy + it.dy;
    const { w: bw, h: bh } = _getFootprint(it.id);
    let overlaps = false;
    for (let fy = 0; fy < bh && !overlaps; fy++) {
      for (let fx = 0; fx < bw; fx++) {
        if (seenCoords.has(`${gx + fx},${gy + fy}`)) {
          overlaps = true;
          break;
        }
      }
    }
    let res;
    if (overlaps) {
      res = { ok: false, valid: false, reason: '蓝图存在重叠地块', tile: null, sizeW: bw, sizeH: bh };
    } else {
      for (let fy = 0; fy < bh; fy++) {
        for (let fx = 0; fx < bw; fx++) {
          seenCoords.add(`${gx + fx},${gy + fy}`);
        }
      }
      res = validateBlueprintTile(world, game, gx, gy, it.id);
    }

    if (!res.ok && !firstError) firstError = res.reason;
    cells.push({
      gx,
      gy,
      id: it.id,
      dir: it.dir,
      sizeW: bw,
      sizeH: bh,
      recipeIdx: it.id === 'assembler' ? _normRecipeIdx(it.recipeIdx ?? 0) : 0,
      ...(it.id === 'resonance_furnace' ? { furnaceMode: it.furnaceMode === 'overclock' ? 'overclock' : 'quiet' } : {}),
      valid: res.ok,
      ok: res.ok,
      reason: res.reason,
      tile: res.tile,
    });
  }

  const missing = [];
  if (!game._devGodMode) {
    for (const [resId, req] of Object.entries(bp.totalCost)) {
      const haveRaw = Number(game.inv?.[resId] || 0);
      const have = Number.isFinite(haveRaw) ? haveRaw : 0;
      if (have < req) {
        missing.push({ id: resId, name: ITEMS[resId]?.name || resId, need: req, have, short: req - have });
      }
    }
  }

  const ok = !firstError && missing.length === 0;
  const reason = firstError
    || (missing.length > 0
      ? `铺设【${bp.name}】材料不足，还差：${missing.slice(0, 4).map((m) => `${m.name}×${m.short}`).join('、')}`
      : '');

  return { ok, reason, cells, totalCost: bp.totalCost, missing, blueprint: bp };
}

/**
 * 两阶段原子事务铺设自定义蓝图：
 * - Pass 1：调用 validateCustomBlueprintPlacement（内部以 getTile(..., true) 实体化全格）完成全部地形/作物/矿脉/科技/费用预检；
 * - Pass 2：快照库存 → 扣除总建材 → 逐格干净落地；若任意单格发生异常或二次断言失败，立即完整回滚所有已写入地块与库存！
 */
export function placeCustomBlueprint(game, bpOrId, tx, ty, settle = null) {
  if (!hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  // ===== Pass 1: 实体化全部目标格 + 完整占地与建材预检 =====
  const check = validateCustomBlueprintPlacement(game, bpOrId, tx, ty);
  if (!check.ok) {
    if (check.reason) game?.toast?.(check.reason, 'warn');
    return { ok: false, reason: check.reason, missing: check.missing, cells: check.cells };
  }

  const bp = check.blueprint;
  const world = game.worlds.surface;

  // ===== Pass 2: 预检费用后原子提交，任何单格失败完整回滚 =====
  const savedInv = {};
  const committed = [];

  const rollback = () => {
    for (let i = committed.length - 1; i >= 0; i--) {
      const rec = committed[i];
      if (!rec.tile) continue;
      rec.tile.building = rec.prevBuilding;
      rec.tile.buildingPartOf = rec.prevBuildingPartOf;
      if (rec.prevBWidth === undefined) delete rec.tile.bWidth;
      else rec.tile.bWidth = rec.prevBWidth;
      if (rec.prevBHeight === undefined) delete rec.tile.bHeight;
      else rec.tile.bHeight = rec.prevBHeight;
      rec.tile.beltItem = rec.prevBeltItem;
      try { markTileDirty(world, rec.tile); } catch (_) {}
      try { syncBuildingIndexForTile(world, rec.tile); } catch (_) {}
    }
    if (!game._devGodMode && game.inv && typeof game.inv === 'object') {
      for (const [resId, origAmt] of Object.entries(savedInv)) {
        if (origAmt === undefined) delete game.inv[resId];
        else game.inv[resId] = origAmt;
      }
    }
    world._powerGridDirty = true;
    try { recomputeMultiBlockStructures(world); } catch (_) {}
  };

  let placed = 0;
  let blueprints = 0;

  try {
    // 2a. 费用二次复核与原子扣料（先存快照以便回滚）
    if (!game._devGodMode) {
      if (!game.inv || typeof game.inv !== 'object') {
        throw new Error('宗门仓库未就绪，无法扣除建材');
      }
      for (const [resId, req] of Object.entries(bp.totalCost)) {
        const cur = Number(game.inv[resId] || 0);
        if (!Number.isFinite(cur) || cur < req) {
          throw new Error(`建材【${ITEMS[resId]?.name || resId}】不足`);
        }
        savedInv[resId] = game.inv[resId];
      }
      for (const [resId, req] of Object.entries(bp.totalCost)) {
        game.inv[resId] = Math.max(0, (Number(game.inv[resId]) || 0) - req);
      }
    }

    // 2b. 全新干净状态逐格落地建造（零残留库存/进度）
    const hasWorkers = Array.isArray(game.disciples) && game.disciples.some((d) => d && d.hp > 0 && d.role === 'worker');
    const isColonyPlan = game.controlMode === 'colony' && hasWorkers;
    const hasFortification = typeof game.hasTech === 'function' && game.hasTech('fortification');

    for (const cell of check.cells) {
      const def = Object.hasOwn(BUILDINGS, cell.id) ? BUILDINGS[cell.id] : null;
      if (!def) throw new Error(`未知设施类型：${cell.id}`);

      const tile = cell.tile || getWorldTile(world, cell.gx, cell.gy, true);
      if (!tile) throw new Error(`地块(${cell.gx},${cell.gy})实体化失败`);
      const { w: bw, h: bh } = _getFootprint(cell.id);
      const footprintTiles = [];
      for (let fy = 0; fy < bh; fy++) {
        for (let fx = 0; fx < bw; fx++) {
          const ft = (fx === 0 && fy === 0) ? tile : getWorldTile(world, cell.gx + fx, cell.gy + fy, true);
          if (!ft) throw new Error(`地块(${cell.gx + fx},${cell.gy + fy})实体化失败`);
          if (_hasMountainRock(ft)) {
            throw new Error(`地块(${cell.gx + fx},${cell.gy + fy})为未挖穿的实体山岩，不可建造`);
          }
          if (BLOCKED_GROUNDS.has(ft.ground) || ft.ruin || ft.building || hasBuildingPart(ft) || ft.crop) {
            throw new Error(`地块(${cell.gx + fx},${cell.gy + fy})已被占用或不可建造`);
          }
          if (cell.id === 'drill') {
            if (!isValidDrillVein(ft, world)) {
              throw new Error(`地块(${cell.gx + fx},${cell.gy + fy})缺少真实未枯竭矿脉/山体矿脉，无法架设钻机`);
            }
          } else if (ft.resource) {
            throw new Error(`地块(${cell.gx + fx},${cell.gy + fy})存在不可覆盖的资源障碍`);
          }
          footprintTiles.push(ft);
        }
      }
      if (!_canPlaceStructureOnTile(tile, cell.id, world)) {
        throw new Error(`地块(${cell.gx},${cell.gy})已被占用或不可建造`);
      }

      for (const ft of footprintTiles) {
        committed.push({
          tile: ft,
          prevBuilding: ft.building,
          prevBuildingPartOf: ft.buildingPartOf,
          prevBWidth: ft.bWidth,
          prevBHeight: ft.bHeight,
          prevBeltItem: ft.beltItem,
        });
      }

      const hpMult = (def.cat === 'defense' && hasFortification) ? 1.5 : 1.0;
      const maxHp = Math.round((def.hp || 160) * hpMult);
      const asBlueprint = isColonyPlan && cell.id !== 'belt' && cell.id !== 'stone_floor';

      const placedRes = placeMultiTileBuilding(world, cell.gx, cell.gy, cell.id, {
        dir: _normDir(cell.dir),
        playerBuilt: true,
        hp: maxHp,
        maxHp,
        ...(cell.id === 'assembler' ? { recipeIdx: _normRecipeIdx(cell.recipeIdx ?? 0) } : {}),
        ...(cell.id === 'resonance_furnace' ? { furnaceMode: cell.furnaceMode === 'overclock' ? 'overclock' : 'quiet' } : {}),
        ...(asBlueprint ? { blueprint: true, buildProgress: 0 } : {}),
        skipRecompute: true,
      });
      if (!placedRes?.ok) {
        throw new Error(`地块(${cell.gx},${cell.gy})多格建筑落地失败`);
      }
      placed += 1;
      if (asBlueprint) blueprints += 1;
    }
    // A room layout quotes an isolated bill. Charge the actual wallet only
    // once the last tile succeeds, still inside the all-or-nothing rollback.
    if (settle && !settle()) throw new Error('可用材料不足，请回仓取材');
  } catch (err) {
    rollback();
    const reason = err?.message ? `铺设蓝图失败已完整回滚：${err.message}` : '铺设蓝图失败，已回滚全部地块与建材';
    game?.toast?.(reason, 'warn');
    return { ok: false, reason, rolledBack: true, placed: 0, cells: check.cells };
  }

  // 全部提交成功后才播放特效、音效与统计
  for (const cell of check.cells) {
    const asBlueprint = !!cell.tile?.building?.blueprint;
    game.spawnParticles?.(cell.gx * TILE_SIZE + 16, cell.gy * TILE_SIZE + 16, asBlueprint ? '#e6bc66' : '#38f9d7', 6);
  }
  world._powerGridDirty = true;
  try { recomputeMultiBlockStructures(world); } catch (_) {}

  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.buildingsPlaced = (game.stats.buildingsPlaced || 0) + placed;
  game.audio?.play?.('build');
  const modeHint = blueprints > 0 ? `（含 ${blueprints} 座施工蓝图，门人正赶来营造！）` : '（已全线落地就位！）';
  game.spawnFloat?.(Math.floor(tx) * TILE_SIZE + 16, Math.floor(ty) * TILE_SIZE - 12, `${bp.name}`, '#38f9d7');
  game.toast?.(`铺设自定义蓝图【${bp.name}】成功！${modeHint}`, 'good');
  game.addLog?.(`天工蓝图：铺设【${bp.name}】（${placed} 座建筑）${modeHint}`, 'good');
  return { ok: true, placed, blueprints, blueprint: bp };
}

/**
 * 命名收藏自定义蓝图至 game.customBlueprints（同 id 覆盖更新，最多保留 24 套，总字节严格 ≤ 120KB）。
 */
export function saveCustomBlueprint(game, bp) {
  if (!game) return null;
  const clean = sanitizeCustomBlueprint(bp);
  if (!clean) {
    game.toast?.('选区内没有可保存的合法产线建筑（或尺寸超过 24×24 上限）！', 'warn');
    return null;
  }

  const current = sanitizeCustomBlueprints(Array.isArray(game.customBlueprints) ? game.customBlueprints : []);
  const next = current.filter((x) => x && x.id !== clean.id);
  const existingIdx = current.findIndex((x) => x && x.id === clean.id);
  if (existingIdx >= 0) {
    next.splice(Math.min(existingIdx, next.length), 0, clean);
  } else {
    next.push(clean);
  }

  while (next.length > MAX_SAVED_BLUEPRINTS) {
    next.shift();
  }
  // 超过 120KB 总字节硬限时淘汰最早收藏，确保新收藏不越界
  while (next.length > 1 && getSerializedByteLength(next) > MAX_BLUEPRINTS_BYTES) {
    const dropIdx = next[0].id === clean.id ? 1 : 0;
    next.splice(dropIdx, 1);
  }
  if (getSerializedByteLength(next) > MAX_BLUEPRINTS_BYTES) {
    game.toast?.('蓝图总存储体积超出 120KB 上限，无法保存！', 'warn');
    return null;
  }

  game.customBlueprints = next;
  game.toast?.(`已收藏自定义蓝图【${clean.name}】（${clean.items.length} 座设施）！`, 'good');
  return clean;
}

/**
 * 从 game.customBlueprints 删除指定 ID 的自定义蓝图。
 */
export function deleteCustomBlueprint(game, id) {
  if (!game || !Array.isArray(game.customBlueprints) || !id) return false;
  const before = game.customBlueprints.length;
  game.customBlueprints = game.customBlueprints.filter((b) => b && b.id !== id);
  return game.customBlueprints.length < before;
}
