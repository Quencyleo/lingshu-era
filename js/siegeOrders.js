// 《灵枢纪元》统一攻城与征召战术指令引擎 + 共享反向 BFS 距离场寻路 + 真实破口判定
// 彻底解决冲车右键破门与 moveTarget 互斥死锁（0 伤害）、桥头叠兵卡死及局部撤退误触守关胜利的问题。

import { TILE_SIZE } from './config.js';
import * as World from './world.js';
import { consumeUnitAmmo } from './armory.js';

export const ORDER_KINDS = Object.freeze([
  'rally',
  'charge',
  'attackBuilding',
  'breach',
  'focus',
  'retreat',
]);

export const SIEGE_BREACH_BUILDINGS = new Set([
  'fortress_gate',
  'brick_wall',
  'wood_wall',
  'stone_wall',
  'jade_wall',
  'iron_wall',
  'pass_gatehouse',
  'arrow_turret',
  'tesla_turret',
  'enemy_barracks',
]);

const DIR4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const DIR8 = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [1, 1], [1, -1], [-1, 1], [-1, -1],
];

// 按 world 实例挂载反向 BFS 距离场缓存（随地形版本自动失效，零内存泄漏）
const _flowFieldCache = new WeakMap();
let _orderSeqFallback = 1;

function _isFinitePos(x, y) {
  return Number.isFinite(Number(x)) && Number.isFinite(Number(y));
}

function _isUnitAlive(u) {
  return Boolean(u && typeof u === 'object' && !u.dead && Number(u.hp ?? 0) > 0);
}

function _isSiegeEngine(u) {
  return Boolean(
    u && (
      u.isSiegeEngine
      || u.unitClass === 'siege_ram'
      || u.unitClass === 'siege_cannon'
      || u.engineKind === 'ram'
      || u.engineKind === 'cannon'
    )
  );
}

function _getWorldTile(world, tx, ty) {
  if (!world) return null;
  if (!world.isInfinite) {
    if (tx < 0 || ty < 0 || tx >= (world.width || 0) || ty >= (world.height || 0)) return null;
    if (Array.isArray(world.tiles)) {
      return world.tiles[ty]?.[tx] || null;
    }
  }
  return World.getTile(world, tx, ty, false);
}

function _isPassableForFriendly(world, tx, ty) {
  if (!world) return false;
  if (!world.isInfinite && (tx < 0 || ty < 0 || tx >= (world.width || 0) || ty >= (world.height || 0))) {
    return false;
  }
  return !World.isTileBlocked(world, tx, ty, false, false, false);
}

function _isHostileBuildingTile(tile) {
  return Boolean(
    tile?.building
    && tile.building.hostile
    && Number(tile.building.hp ?? 0) > 0
  );
}

function _getTerrainVersion(world, overrideVer = null) {
  if (overrideVer !== null && overrideVer !== undefined) return String(overrideVer);
  if (!world) return '0';
  if (Number.isFinite(world._siegeTerrainVer)) {
    return `sv${world._siegeTerrainVer}`;
  }
  // 在有限攻城图上用极低开销统计现存敌方建筑数与城门数作精确拓扑版本
  if (!world.isInfinite && Array.isArray(world.tiles)) {
    let hostileCount = 0;
    let gateCount = 0;
    let wallCount = 0;
    const h = world.height || world.tiles.length;
    const w = world.width || (world.tiles[0]?.length || 0);
    for (let y = 0; y < h; y++) {
      const row = world.tiles[y];
      if (!row) continue;
      for (let x = 0; x < w; x++) {
        const b = row[x]?.building;
        if (b && b.hostile && Number(b.hp ?? 0) > 0) {
          hostileCount++;
          if (b.id === 'fortress_gate') gateCount++;
          else if (b.id === 'brick_wall') wallCount++;
        }
      }
    }
    return `f${hostileCount}_${gateCount}_${wallCount}`;
  }
  return `b${world._buildingCoords?.size || 0}_m${world.modifiedKeys?.size || 0}`;
}

/**
 * 城门或城墙摧毁时立刻使旧寻路距离场缓存失效。
 */
export function invalidateSiegeFlowCache(world) {
  if (!world || typeof world !== 'object') return;
  world._siegeTerrainVer = (Number(world._siegeTerrainVer) || 0) + 1;
  _flowFieldCache.delete(world);
}

/**
 * 原子清除单位所有互相竞争的移动/征召/攻击目标状态（防止撤离攻城或切换指令后死锁残留）。
 */
export function clearUnitOrders(unit) {
  if (!unit || typeof unit !== 'object') return unit;
  unit.activeOrder = null;
  unit.siegeOrder = null;
  unit.focusBuilding = null;
  unit.moveTarget = null;
  unit.draftOrder = null;
  unit.attackSpot = null;
  unit.holdPosition = false;
  unit.retreating = false;
  unit._stuckTimer = 0;
  unit._lastProgressX = Number(unit.x) || 0;
  unit._lastProgressY = Number(unit.y) || 0;
  return unit;
}

/**
 * 判定封闭要塞是否存在真实可通行的破口：
 * 从攻城方集结出生点 (spawnX, spawnY) 出发做 4 向 BFS，仅当能沿合法可通行格跨入城内（x >= 20, y ∈ [4, 25]）时返回 breached: true！
 * 城门与西墙全完好时严格返回 breached: false。
 */
export function hasPassableFortressBreach(world) {
  if (!world || world.isInfinite || !Array.isArray(world.tiles)) {
    return { breached: true, breachTiles: [], reachableInteriorTiles: 0, reason: 'open_world' };
  }
  const W = world.width || (world.tiles[0]?.length || 0);
  const H = world.height || world.tiles.length;
  if (W <= 0 || H <= 0) {
    return { breached: false, breachTiles: [], reachableInteriorTiles: 0, reason: 'empty_world' };
  }

  // 确认这是一张封闭要塞地图（西墙位于 x=19，护城河 x=16..17，城内 x∈[20,37], y∈[4,25]）
  const startTx = Math.max(0, Math.min(W - 1, Math.round(Number(world.spawnX ?? 6))));
  const startTy = Math.max(0, Math.min(H - 1, Math.round(Number(world.spawnY ?? 14))));

  // 若出生格偶被遮挡，向周边找最近可行走起点
  let sx = startTx;
  let sy = startTy;
  if (!_isPassableForFriendly(world, sx, sy)) {
    let found = false;
    for (let r = 1; r <= 4 && !found; r++) {
      for (let dy = -r; dy <= r && !found; dy++) {
        for (let dx = -r; dx <= r && !found; dx++) {
          if (_isPassableForFriendly(world, startTx + dx, startTy + dy)) {
            sx = startTx + dx;
            sy = startTy + dy;
            found = true;
          }
        }
      }
    }
    if (!found) {
      return { breached: false, breachTiles: [], reachableInteriorTiles: 0, reason: 'no_start_tile' };
    }
  }

  const visited = new Uint8Array(W * H);
  const qx = new Int16Array(W * H);
  const qy = new Int16Array(W * H);
  let head = 0;
  let tail = 0;
  visited[sy * W + sx] = 1;
  qx[tail] = sx;
  qy[tail] = sy;
  tail++;

  const breachTiles = [];
  let reachableInteriorTiles = 0;

  const iz = world.interiorZone || { minX: 20, maxX: 37, minY: 4, maxY: 25 };
  const breachX = Number.isFinite(world.breachLineX) ? world.breachLineX : 19;

  while (head < tail) {
    const cx = qx[head];
    const cy = qy[head];
    head++;

    // 主城墙线缺口记录为真实破口
    if (cx === breachX && cy >= 3 && cy <= 26) {
      breachTiles.push({ tx: cx, ty: cy });
    }
    if (cx >= iz.minX && cx <= iz.maxX && cy >= iz.minY && cy <= iz.maxY) {
      reachableInteriorTiles++;
    }

    for (let i = 0; i < 4; i++) {
      const nx = cx + DIR4[i][0];
      const ny = cy + DIR4[i][1];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const idx = ny * W + nx;
      if (visited[idx]) continue;
      if (!_isPassableForFriendly(world, nx, ny)) continue;
      visited[idx] = 1;
      qx[tail] = nx;
      qy[tail] = ny;
      tail++;
    }
  }

  return {
    breached: reachableInteriorTiles > 0,
    breachTiles,
    reachableInteriorTiles,
  };
}

/**
 * 构建并按地形版本缓存共享反向 BFS 距离场（支持单个或多个目标格；
 * 若目标格本身是实心城门/建筑，则自动以该格紧邻的可行走外侧格作为距离 0 种子，确保单位直达外侧攻击位！）。
 */
export function buildSiegeFlowField(world, targets, terrainVer = null) {
  if (!world) return null;
  const targetList = (Array.isArray(targets) ? targets : [targets])
    .filter((t) => t && Number.isFinite(Number(t.tx ?? t.x)) && Number.isFinite(Number(t.ty ?? t.y)))
    .map((t) => ({ tx: Math.floor(Number(t.tx ?? t.x)), ty: Math.floor(Number(t.ty ?? t.y)) }));

  if (targetList.length === 0) return null;

  // 有限攻城图用全图边界；无限地表图以目标群外扩 36 格作为有界窗口
  let minX = 0;
  let minY = 0;
  let width = 0;
  let height = 0;
  if (!world.isInfinite && Number(world.width) > 0 && Number(world.height) > 0) {
    minX = 0;
    minY = 0;
    width = world.width;
    height = world.height;
  } else {
    let loX = Infinity;
    let hiX = -Infinity;
    let loY = Infinity;
    let hiY = -Infinity;
    for (const t of targetList) {
      if (t.tx < loX) loX = t.tx;
      if (t.tx > hiX) hiX = t.tx;
      if (t.ty < loY) loY = t.ty;
      if (t.ty > hiY) hiY = t.ty;
    }
    const pad = 32;
    minX = loX - pad;
    minY = loY - pad;
    width = Math.min(96, hiX - loX + pad * 2 + 1);
    height = Math.min(96, hiY - loY + pad * 2 + 1);
  }

  const ver = _getTerrainVersion(world, terrainVer);
  const sortedKey = targetList
    .map((t) => `${t.tx},${t.ty}`)
    .sort()
    .join(';');
  const cacheKey = `${ver}|${minX},${minY},${width},${height}|${sortedKey}`;

  let worldCache = _flowFieldCache.get(world);
  if (!worldCache) {
    worldCache = new Map();
    _flowFieldCache.set(world, worldCache);
  }
  const hit = worldCache.get(cacheKey);
  if (hit) return hit;

  const total = width * height;
  const dist = new Int16Array(total);
  dist.fill(-1);
  const qx = new Int16Array(total);
  const qy = new Int16Array(total);
  let head = 0;
  let tail = 0;

  const seedCell = (gx, gy) => {
    const lx = gx - minX;
    const ly = gy - minY;
    if (lx < 0 || ly < 0 || lx >= width || ly >= height) return;
    if (!_isPassableForFriendly(world, gx, gy)) return;
    const idx = ly * width + lx;
    if (dist[idx] !== -1) return;
    dist[idx] = 0;
    qx[tail] = gx;
    qy[tail] = gy;
    tail++;
  };

  for (let i = 0; i < targetList.length; i++) {
    const t = targetList[i];
    if (_isPassableForFriendly(world, t.tx, t.ty)) {
      seedCell(t.tx, t.ty);
    } else {
      // 目标是实心建筑（如城门/城墙/兵营）：以其四邻可行走攻击位为 0 距种子
      for (let d = 0; d < 4; d++) {
        seedCell(t.tx + DIR4[d][0], t.ty + DIR4[d][1]);
      }
      // 若四邻皆堵再尝试斜角相邻格
      if (tail === 0) {
        for (let d = 4; d < 8; d++) {
          seedCell(t.tx + DIR8[d][0], t.ty + DIR8[d][1]);
        }
      }
    }
  }

  while (head < tail) {
    const cx = qx[head];
    const cy = qy[head];
    head++;
    const cd = dist[(cy - minY) * width + (cx - minX)];
    const nd = cd + 1;

    for (let i = 0; i < 4; i++) {
      const nx = cx + DIR4[i][0];
      const ny = cy + DIR4[i][1];
      const lx = nx - minX;
      const ly = ny - minY;
      if (lx < 0 || ly < 0 || lx >= width || ly >= height) continue;
      const idx = ly * width + lx;
      if (dist[idx] !== -1) continue;
      if (!_isPassableForFriendly(world, nx, ny)) continue;
      dist[idx] = nd;
      qx[tail] = nx;
      qy[tail] = ny;
      tail++;
    }
  }

  const field = {
    version: ver,
    cacheKey,
    minX,
    minY,
    width,
    height,
    targets: targetList,
    dist,
    getDistance(tx, ty) {
      const lx = Math.floor(tx) - minX;
      const ly = Math.floor(ty) - minY;
      if (lx < 0 || ly < 0 || lx >= width || ly >= height) return -1;
      return dist[ly * width + lx];
    },
    isReachable(tx, ty) {
      return this.getDistance(tx, ty) >= 0;
    },
    getStep(tx, ty) {
      const cx = Math.floor(tx);
      const cy = Math.floor(ty);
      const cd = this.getDistance(cx, cy);
      if (cd <= 0) return { tx: cx, ty: cy, dx: 0, dy: 0, dist: cd };
      let bestX = cx;
      let bestY = cy;
      let bestD = cd;
      for (let i = 0; i < 4; i++) {
        const nx = cx + DIR4[i][0];
        const ny = cy + DIR4[i][1];
        const d = this.getDistance(nx, ny);
        if (d >= 0 && d < bestD) {
          bestD = d;
          bestX = nx;
          bestY = ny;
        }
      }
      return { tx: bestX, ty: bestY, dx: bestX - cx, dy: bestY - cy, dist: bestD };
    },
  };

  if (worldCache.size >= 24) {
    const oldest = worldCache.keys().next().value;
    if (oldest !== undefined) worldCache.delete(oldest);
  }
  worldCache.set(cacheKey, field);
  return field;
}

/**
 * 网格步进检查从 (tx0, ty0) 到目标建筑 (tx1, ty1) 之间是否存在实心建筑阻挡射界（不含起点与终点自身）。
 */
export function hasClearBuildingLOS(world, tx0, ty0, tx1, ty1) {
  const dx = tx1 - tx0;
  const dy = ty1 - ty0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy), 1) * 2;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const gx = Math.round(tx0 + dx * t);
    const gy = Math.round(ty0 + dy * t);
    if ((gx === tx0 && gy === ty0) || (gx === tx1 && gy === ty1)) continue;
    const tile = _getWorldTile(world, gx, gy);
    if (!tile) continue;
    if (World.hasMountainRock(tile) || tile.ground === 'ruin_wall') return false;
    if (tile.building && Number(tile.building.hp ?? 1) > 0) {
      const id = tile.building.id;
      if (id === 'fortress_gate' || id === 'brick_wall' || id === 'wood_wall' || id === 'stone_wall' || id === 'jade_wall' || id === 'iron_wall' || id === 'pass_gatehouse') {
        return false;
      }
    }
  }
  return true;
}

/**
 * 为攻城单位在目标建筑 (tx, ty) 外侧寻找真实可达的合法攻击站位（彻底解决冲车卡在实心城门中心 0 伤害问题！）。
 * - 近战/冲车：优先从城门/建筑外侧 4 邻可行走格（如西城门 (19,14) 外的桥头格 (18,14)/(18,13)/(18,15)）选出从单位当前位置真实可达的最近格；
 * - 远程/火炮：在射程内且有清晰射界的可达格中选出最近格，自动错开同桥面拥堵站位。
 */
export function findReachableAttackSpot(world, unit, tx, ty, rangePx = null, opts = {}) {
  if (!world || !Number.isFinite(Number(tx)) || !Number.isFinite(Number(ty))) {
    return { ok: false, reason: 'invalid_target' };
  }
  const targetTx = Math.floor(Number(tx));
  const targetTy = Math.floor(Number(ty));
  const ux = Number.isFinite(Number(unit?.x)) ? Number(unit.x) : ((world.spawnX || 6) * TILE_SIZE + 16);
  const uy = Number.isFinite(Number(unit?.y)) ? Number(unit.y) : ((world.spawnY || 14) * TILE_SIZE + 16);
  const startTx = Math.floor(ux / TILE_SIZE);
  const startTy = Math.floor(uy / TILE_SIZE);

  const effRangePx = Number.isFinite(Number(rangePx)) && Number(rangePx) > 0
    ? Number(rangePx)
    : Math.max(44, Number(unit?.range) || (unit?.unitClass === 'siege_ram' ? 52 : (unit?.ranged ? 225 : 46)));
  const isRanged = Boolean(unit?.ranged) || effRangePx >= TILE_SIZE * 2.6;
  const occupied = opts.occupiedSlots instanceof Set ? opts.occupiedSlots : null;

  // 从单位出发构建有界 BFS 可达距离表，保证绝不选到封闭城墙背面的不可达格！
  const unitReachField = buildSiegeFlowField(world, [{ tx: startTx, ty: startTy }], opts.terrainVer ?? null);
  const targetCx = targetTx * TILE_SIZE + TILE_SIZE * 0.5;
  const targetCy = targetTy * TILE_SIZE + TILE_SIZE * 0.5;

  const candidates = [];
  const searchTileRad = isRanged
    ? Math.min(11, Math.max(2, Math.floor((effRangePx - 8) / TILE_SIZE)))
    : Math.max(1, Math.ceil(effRangePx / TILE_SIZE));

  for (let dy = -searchTileRad; dy <= searchTileRad; dy++) {
    for (let dx = -searchTileRad; dx <= searchTileRad; dx++) {
      if (dx === 0 && dy === 0 && !_isPassableForFriendly(world, targetTx, targetTy)) continue;
      const gx = targetTx + dx;
      const gy = targetTy + dy;
      if (!_isPassableForFriendly(world, gx, gy)) continue;

      const cx = gx * TILE_SIZE + TILE_SIZE * 0.5;
      const cy = gy * TILE_SIZE + TILE_SIZE * 0.5;
      const distToTargetPx = Math.hypot(cx - targetCx, cy - targetCy);

      if (!isRanged) {
        // 近战/冲车：须贴近目标格边缘（4 邻 32px，或射程 >= 46 时的 8 邻 45.25px）
        const maxMeleeDist = Math.max(effRangePx, TILE_SIZE * 1.15);
        if (distToTargetPx > maxMeleeDist) continue;
      } else {
        if (distToTargetPx > effRangePx - 6) continue;
        if (!hasClearBuildingLOS(world, gx, gy, targetTx, targetTy)) continue;
      }

      const distFromUnit = unitReachField ? unitReachField.getDistance(gx, gy) : -1;
      if (distFromUnit < 0) continue; // 必须从单位当前格真实步行可达！

      const key = `${gx},${gy}`;
      const occPenalty = occupied && occupied.has(key) ? 4.5 : 0;
      const cardinalBonus = (Math.abs(dx) + Math.abs(dy) === 1) ? -0.8 : 0;
      // 远程单位偏向保持适中射距减少行军，近战/冲车偏向紧贴正交格
      const score = distFromUnit + occPenalty + cardinalBonus + (isRanged ? distToTargetPx * 0.002 : distToTargetPx * 0.01);

      candidates.push({
        tx: gx,
        ty: gy,
        x: cx,
        y: cy,
        distToTargetPx,
        distFromUnitTiles: distFromUnit,
        score,
      });
    }
  }

  if (candidates.length === 0) {
    return {
      ok: false,
      reason: 'no_reachable_attack_spot',
      targetTx,
      targetTy,
    };
  }

  candidates.sort((a, b) => a.score - b.score);
  const chosen = candidates[0];
  if (occupied) occupied.add(`${chosen.tx},${chosen.ty}`);

  const curDistToTarget = Math.hypot(ux - targetCx, uy - targetCy);
  const inRangeNow = curDistToTarget <= Math.max(effRangePx, TILE_SIZE * 1.35)
    && (!isRanged || hasClearBuildingLOS(world, startTx, startTy, targetTx, targetTy));

  return {
    ok: true,
    tx: chosen.tx,
    ty: chosen.ty,
    x: chosen.x,
    y: chosen.y,
    targetTx,
    targetTy,
    distToTargetPx: chosen.distToTargetPx,
    distFromUnitTiles: chosen.distFromUnitTiles,
    inRangeNow,
  };
}

/**
 * 自动挑选当前要塞最适合破门的封闭目标（优先西城门 fortress_gate，其次受损西墙，其次敌方兵营/箭塔）。
 */
export function resolveSiegeBreachTarget(world, preferredTarget = null) {
  if (!world) return null;
  if (preferredTarget && Number.isFinite(Number(preferredTarget.tx)) && Number.isFinite(Number(preferredTarget.ty))) {
    const ptx = Math.floor(Number(preferredTarget.tx));
    const pty = Math.floor(Number(preferredTarget.ty));
    const pt = _getWorldTile(world, ptx, pty);
    if (_isHostileBuildingTile(pt)) {
      return { tx: ptx, ty: pty, id: pt.building.id, building: pt.building };
    }
  }

  const gates = [];
  const westWalls = [];
  const barracks = [];
  const turrets = [];

  const inspect = (t) => {
    if (!_isHostileBuildingTile(t)) return;
    const id = t.building.id;
    const item = { tx: t.x, ty: t.y, id, building: t.building, hp: Number(t.building.hp || 0) };
    if (id === 'fortress_gate' || id === 'pass_gatehouse') gates.push(item);
    else if (id === 'brick_wall' && t.x === 19) westWalls.push(item);
    else if (id === 'enemy_barracks') barracks.push(item);
    else if (id === 'arrow_turret' || id === 'tesla_turret') turrets.push(item);
  };

  if (!world.isInfinite && Array.isArray(world.tiles)) {
    for (let y = 0; y < world.tiles.length; y++) {
      const row = world.tiles[y];
      if (!row) continue;
      for (let x = 0; x < row.length; x++) inspect(row[x]);
    }
  } else if (world._buildingCoords instanceof Set) {
    for (const k of world._buildingCoords) {
      const [tx, ty] = String(k).split(',').map(Number);
      if (Number.isFinite(tx) && Number.isFinite(ty)) inspect(_getWorldTile(world, tx, ty));
    }
  }

  // 优先选最外层可达城门 (按 tx 由西向东，以完美支持双层瓮城先破外门再破内门！)
  if (gates.length > 0) {
    gates.sort((a, b) => (a.tx - b.tx) || (a.hp - b.hp) || (Math.abs(a.ty - 14) - Math.abs(b.ty - 14)));
    return gates[0];
  }
  if (westWalls.length > 0) {
    westWalls.sort((a, b) => (a.hp - b.hp) || (Math.abs(a.ty - 14) - Math.abs(b.ty - 14)));
    return westWalls[0];
  }
  if (barracks.length > 0) return barracks[0];
  if (turrets.length > 0) return turrets[0];
  return null;
}

function _resolveEligibleUnits(game, unitIds = null, layer = null) {
  const list = Array.isArray(game?.disciples) ? game.disciples : [];
  const activeLayer = layer || game?.activeLayer || 'surface';
  const idSet = Array.isArray(unitIds) && unitIds.length > 0 ? new Set(unitIds.map(String)) : null;

  return list.filter((u) => {
    if (!_isUnitAlive(u)) return false;
    if (u.layer && u.layer !== activeLayer) return false;
    // 围城战绝不调动后方未参战的非战斗农工！
    if (activeLayer === 'siege' && u.role !== 'soldier' && !u.drafted && !_isSiegeEngine(u)) return false;
    if (idSet) return idSet.has(String(u.id));
    if (activeLayer === 'siege') return true;
    return Boolean(u.drafted || u.role === 'soldier' || _isSiegeEngine(u));
  });
}

function _computeFormationSlot(world, centerX, centerY, idx, total) {
  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(total))));
  const row = Math.floor(idx / cols);
  const col = idx % cols;
  const ox = (col - (cols - 1) * 0.5) * 34;
  const oy = (row - Math.floor((total - 1) / cols) * 0.5) * 34;
  let fx = centerX + ox;
  let fy = centerY + oy;
  if (world) {
    const tx = Math.floor(fx / TILE_SIZE);
    const ty = Math.floor(fy / TILE_SIZE);
    if (!_isPassableForFriendly(world, tx, ty)) {
      fx = centerX;
      fy = centerY;
    }
  }
  return { x: fx, y: fy, tx: Math.floor(fx / TILE_SIZE), ty: Math.floor(fy / TILE_SIZE) };
}

/**
 * 统一攻城与征召战术下令入口：
 * - 支持 rally（集结守点）、charge（自动推进，遇封门先破口）、attackBuilding/breach（破门直拆，绝不死锁）、
 *   focus（集火敌军/炮塔/兵营/城门）、retreat（局部战术撤退，绝不误触 passSiege 胜利结算）。
 */
export function issueOrder(game, payload = {}) {
  if (!game || typeof game !== 'object') {
    return { ok: false, reason: 'no_game', affectedCount: 0, unitIds: [] };
  }
  const rawKind = payload?.kind;
  const kind = rawKind === 'breach' ? 'attackBuilding' : rawKind;
  if (!ORDER_KINDS.includes(rawKind)) {
    return { ok: false, reason: 'invalid_order_kind', kind: rawKind, affectedCount: 0, unitIds: [] };
  }

  const layer = payload?.target?.layer || game.activeLayer || 'surface';
  const world = game.worlds?.[layer]
    || (typeof game.getCurrentWorld === 'function' ? game.getCurrentWorld() : game.worlds?.surface)
    || null;
  const battleId = payload.battleId ?? game.siegeBattleId ?? `${layer}_battle`;
  const seq = Number.isSafeInteger(payload.seq)
    ? payload.seq
    : ((game._orderSeq = (Number(game._orderSeq) || 0) + 1) || _orderSeqFallback++);

  const units = _resolveEligibleUnits(game, payload.unitIds || null, layer);
  if (units.length === 0) {
    return { ok: false, reason: 'no_eligible_units', kind: rawKind, seq, battleId, affectedCount: 0, unitIds: [] };
  }

  const assigned = [];
  const occupiedSlots = new Set();
  let targetSummary = '';

  const localizeSiegeBuilding = (id) => {
    if (id === 'fortress_gate') return '西城门';
    if (id === 'enemy_barracks') return '敌方军营';
    if (id === 'arrow_turret' || id === 'tesla_turret') return '敌方炮塔';
    if (id === 'wood_wall' || id === 'stone_wall' || id === 'reinforced_wall') return '敌方城墙';
    return '敌方城防';
  };

  // 针对 attackBuilding / breach 提前确定目标建筑
  let buildingTarget = null;
  if (kind === 'attackBuilding') {
    const reqTx = payload.target?.tx ?? (Number.isFinite(Number(payload.target?.x)) ? Math.floor(Number(payload.target.x) / TILE_SIZE) : null);
    const reqTy = payload.target?.ty ?? (Number.isFinite(Number(payload.target?.y)) ? Math.floor(Number(payload.target.y) / TILE_SIZE) : null);
    buildingTarget = resolveSiegeBreachTarget(world, (reqTx !== null && reqTy !== null) ? { tx: reqTx, ty: reqTy } : null);
    if (!buildingTarget) {
      return { ok: false, reason: 'no_hostile_building_target', kind: rawKind, seq, battleId, affectedCount: 0, unitIds: [] };
    }
    targetSummary = localizeSiegeBuilding(buildingTarget.id);
  }

  // 针对 charge：若封闭要塞尚未破口，自动锁定破口城门作为先遣目标
  let chargeBreachTarget = null;
  if (kind === 'charge' && layer === 'siege' && world) {
    const breachState = hasPassableFortressBreach(world);
    if (!breachState.breached) {
      chargeBreachTarget = resolveSiegeBreachTarget(world, null);
    }
    targetSummary = chargeBreachTarget ? '破门冲锋' : '全军冲锋';
  } else if (kind === 'charge') {
    targetSummary = '全军冲锋';
  }

  // 针对 rally / retreat 确定安全集结点（局部撤退绝不触碰 passSiege 敌军撤退胜利结算！）
  let rallyX = Number(payload.target?.x);
  let rallyY = Number(payload.target?.y);
  if (kind === 'rally') {
    if (!_isFinitePos(rallyX, rallyY)) {
      rallyX = Number.isFinite(Number(game.player?.x)) ? Number(game.player.x) : ((world?.spawnX || 6) * TILE_SIZE + 16);
      rallyY = Number.isFinite(Number(game.player?.y)) ? Number(game.player.y) : ((world?.spawnY || 14) * TILE_SIZE + 16);
    }
    targetSummary = '集结阵位';
  } else if (kind === 'retreat') {
    if (!_isFinitePos(rallyX, rallyY)) {
      if (layer === 'siege') {
        rallyX = (Number(world?.spawnX ?? 6)) * TILE_SIZE + 16;
        rallyY = (Number(world?.spawnY ?? 14)) * TILE_SIZE + 16;
      } else {
        rallyX = (Number(world?.spawnX ?? 44)) * TILE_SIZE + 16;
        rallyY = (Number(world?.spawnY ?? 44)) * TILE_SIZE + 16;
      }
    }
    targetSummary = '安全集结点';
  }

  // 针对 focus 解析建筑或敌军目标
  let focusTarget = null;
  if (kind === 'focus') {
    const t = payload.target || {};
    if (Number.isFinite(Number(t.tx)) && Number.isFinite(Number(t.ty))) {
      const tile = _getWorldTile(world, Math.floor(t.tx), Math.floor(t.ty));
      if (_isHostileBuildingTile(tile)) {
        focusTarget = { targetType: 'building', tx: Math.floor(t.tx), ty: Math.floor(t.ty), buildingId: tile.building.id };
        targetSummary = localizeSiegeBuilding(tile.building.id);
      }
    }
    if (!focusTarget && (t.enemyId || t.enemy)) {
      focusTarget = {
        targetType: 'enemy',
        enemyId: t.enemyId || t.enemy?.id || null,
        enemy: t.enemy || null,
      };
      targetSummary = t.enemy?.name || '锁定敌军';
    }
    if (!focusTarget && world) {
      const bFallback = resolveSiegeBreachTarget(world, null);
      if (bFallback) {
        focusTarget = { targetType: 'building', tx: bFallback.tx, ty: bFallback.ty, buildingId: bFallback.id };
        targetSummary = localizeSiegeBuilding(bFallback.id);
      }
    }
  }

  // 逐单位清除互斥旧状态并写入唯一权威 activeOrder
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    clearUnitOrders(u);

    if (kind === 'attackBuilding') {
      const spot = findReachableAttackSpot(world, u, buildingTarget.tx, buildingTarget.ty, u.range, { occupiedSlots });
      const targetObj = {
        layer,
        tx: buildingTarget.tx,
        ty: buildingTarget.ty,
        buildingId: buildingTarget.id,
      };
      u.focusBuilding = { tx: buildingTarget.tx, ty: buildingTarget.ty, id: buildingTarget.id };
      u.attackSpot = spot.ok ? { tx: spot.tx, ty: spot.ty, x: spot.x, y: spot.y } : null;
      u.activeOrder = {
        kind: 'attackBuilding',
        displayKind: rawKind,
        seq,
        battleId,
        layer,
        target: targetObj,
        attackSpot: u.attackSpot,
        issuedAt: Date.now(),
        state: 'active',
      };
      u.siegeOrder = u.activeOrder;
      u.state = _isSiegeEngine(u) ? '破门推进' : '集火建筑';
      assigned.push({ unitId: u.id, kind: 'attackBuilding', target: targetObj, attackSpot: u.attackSpot, spotOk: spot.ok });
    } else if (kind === 'rally') {
      const slot = _computeFormationSlot(world, rallyX, rallyY, i, units.length);
      u.holdPosition = true;
      u.activeOrder = {
        kind: 'rally',
        displayKind: 'rally',
        seq,
        battleId,
        layer,
        target: { layer, x: slot.x, y: slot.y, tx: slot.tx, ty: slot.ty },
        holdPosition: true,
        issuedAt: Date.now(),
        state: 'active',
      };
      u.siegeOrder = u.activeOrder;
      u.state = '列阵集结';
      assigned.push({ unitId: u.id, kind: 'rally', slot });
    } else if (kind === 'charge') {
      let spot = null;
      if (chargeBreachTarget) {
        const sRes = findReachableAttackSpot(world, u, chargeBreachTarget.tx, chargeBreachTarget.ty, u.range, { occupiedSlots });
        if (sRes.ok) spot = { tx: sRes.tx, ty: sRes.ty, x: sRes.x, y: sRes.y };
        u.focusBuilding = { tx: chargeBreachTarget.tx, ty: chargeBreachTarget.ty, id: chargeBreachTarget.id };
      }
      u.attackSpot = spot;
      u.activeOrder = {
        kind: 'charge',
        displayKind: 'charge',
        seq,
        battleId,
        layer,
        breachFirst: Boolean(chargeBreachTarget),
        target: chargeBreachTarget
          ? { layer, tx: chargeBreachTarget.tx, ty: chargeBreachTarget.ty, buildingId: chargeBreachTarget.id }
          : (payload.target || null),
        attackSpot: spot,
        issuedAt: Date.now(),
        state: 'active',
      };
      u.siegeOrder = u.activeOrder;
      u.state = chargeBreachTarget ? '破门冲锋' : '全军冲锋';
      assigned.push({ unitId: u.id, kind: 'charge', breachFirst: Boolean(chargeBreachTarget), attackSpot: spot });
    } else if (kind === 'focus') {
      let spot = null;
      if (focusTarget?.targetType === 'building') {
        const sRes = findReachableAttackSpot(world, u, focusTarget.tx, focusTarget.ty, u.range, { occupiedSlots });
        if (sRes.ok) spot = { tx: sRes.tx, ty: sRes.ty, x: sRes.x, y: sRes.y };
        u.focusBuilding = { tx: focusTarget.tx, ty: focusTarget.ty, id: focusTarget.buildingId };
      }
      u.attackSpot = spot;
      u.activeOrder = {
        kind: 'focus',
        displayKind: 'focus',
        seq,
        battleId,
        layer,
        target: focusTarget ? { layer, ...focusTarget } : null,
        attackSpot: spot,
        issuedAt: Date.now(),
        state: 'active',
      };
      u.siegeOrder = u.activeOrder;
      u.state = '集火目标';
      assigned.push({ unitId: u.id, kind: 'focus', target: focusTarget, attackSpot: spot });
    } else if (kind === 'retreat') {
      const slot = _computeFormationSlot(world, rallyX, rallyY, i, units.length);
      u.holdPosition = true;
      u.retreating = true;
      u.activeOrder = {
        kind: 'retreat',
        displayKind: 'retreat',
        seq,
        battleId,
        layer,
        target: { layer, x: slot.x, y: slot.y, tx: slot.tx, ty: slot.ty },
        localTacticalRetreat: true,
        triggersPassSiegeEnd: false,
        issuedAt: Date.now(),
        state: 'active',
      };
      u.siegeOrder = u.activeOrder;
      u.state = '战术撤退';
      assigned.push({ unitId: u.id, kind: 'retreat', slot, triggersPassSiegeEnd: false });
    }
  }

  // 同步历史兼容字段 squadOrder，绝不调用 passSiege 敌军退兵胜利逻辑
  if (kind === 'charge') game.squadOrder = 'charge';
  else if (kind === 'rally' || kind === 'retreat') game.squadOrder = 'hold';

  game.lastTacticalOrder = {
    kind: rawKind,
    canonicalKind: kind,
    seq,
    battleId,
    layer,
    targetSummary,
    affectedCount: units.length,
    issuedAt: Date.now(),
  };

  return {
    ok: true,
    kind: rawKind,
    canonicalKind: kind,
    seq,
    battleId,
    layer,
    affectedCount: units.length,
    unitIds: units.map((u) => u.id),
    assigned,
    targetSummary,
    triggersPassSiegeEnd: false,
  };
}

/**
 * 推进单个参战单位执行 activeOrder（含共享反向 BFS 流场行军、0.75s 卡阻重规划、射程/射界/弹药检查与真实破门伤害）。
 * 供 entities.js 主循环与独立攻城闭环测试直接调用。
 */
export function stepUnitSiegeOrder(game, world, unit, dt = 0.05, callbacks = {}) {
  const order = unit?.activeOrder;
  if (!order || order.state !== 'active' || !_isUnitAlive(unit) || !world) {
    return { handled: false, action: 'none', damageDealt: 0, targetDestroyed: false };
  }

  const safeDt = Math.max(0.001, Math.min(0.15, Number(dt) || 0.05));
  if (Number(unit.atkCd) > 0) {
    unit.atkCd = Math.max(0, Number(unit.atkCd) - safeDt);
  }

  const moveTowardSpot = (spotX, spotY, goalTx, goalTy) => {
    const ux = Number(unit.x) || 0;
    const uy = Number(unit.y) || 0;
    const utx = Math.floor(ux / TILE_SIZE);
    const uty = Math.floor(uy / TILE_SIZE);
    const speed = Math.max(36, Number(unit.speed) || 96);

    // 优先查共享反向 BFS 流场逐格绕过护城河与封闭城墙
    let nextX = spotX;
    let nextY = spotY;
    const flow = buildSiegeFlowField(world, [{ tx: goalTx, ty: goalTy }]);
    if (flow && flow.isReachable(utx, uty)) {
      const step = flow.getStep(utx, uty);
      if (step.dx !== 0 || step.dy !== 0) {
        nextX = step.tx * TILE_SIZE + TILE_SIZE * 0.5;
        nextY = step.ty * TILE_SIZE + TILE_SIZE * 0.5;
      }
    }

    const dx = nextX - ux;
    const dy = nextY - uy;
    const dist = Math.hypot(dx, dy);
    if (dist <= 2) return { moved: false, arrived: Math.hypot(spotX - ux, spotY - uy) <= 10 };

    const stepPx = Math.min(dist, speed * safeDt);
    const candX = ux + (dx / dist) * stepPx;
    const candY = uy + (dy / dist) * stepPx;
    const ctx = Math.floor(candX / TILE_SIZE);
    const cty = Math.floor(candY / TILE_SIZE);
    if (_isPassableForFriendly(world, ctx, cty)) {
      unit.x = candX;
      unit.y = candY;
    } else if (_isPassableForFriendly(world, ctx, uty)) {
      unit.x = candX;
    } else if (_isPassableForFriendly(world, utx, cty)) {
      unit.y = candY;
    }

    // 0.75s 无进展卡阻检测
    const prog = Math.hypot((unit.x || 0) - (unit._lastProgressX ?? ux), (unit.y || 0) - (unit._lastProgressY ?? uy));
    if (prog < 1.5) {
      unit._stuckTimer = (Number(unit._stuckTimer) || 0) + safeDt;
    } else {
      unit._stuckTimer = 0;
      unit._lastProgressX = unit.x;
      unit._lastProgressY = unit.y;
    }

    return { moved: true, arrived: Math.hypot(spotX - unit.x, spotY - unit.y) <= 10 };
  };

  // 1) 建筑破门 / 集火建筑 / 冲锋破口分支
  const isBuildingOrder = order.kind === 'attackBuilding'
    || (order.kind === 'focus' && order.target?.targetType === 'building')
    || (order.kind === 'charge' && order.breachFirst && order.target?.tx !== undefined);

  if (isBuildingOrder) {
    const btx = Math.floor(Number(order.target?.tx));
    const bty = Math.floor(Number(order.target?.ty));
    const tile = _getWorldTile(world, btx, bty);
    if (!_isHostileBuildingTile(tile)) {
      // 目标已摧毁：立刻失效流场缓存并按指令自然切换
      invalidateSiegeFlowCache(world);
      unit.focusBuilding = null;
      unit.attackSpot = null;
      if (order.kind === 'charge') {
        order.breachFirst = false;
        order.target = null;
      } else {
        order.state = 'completed';
        unit.activeOrder = null;
        unit.siegeOrder = null;
        unit.state = '破门完成';
      }
      return { handled: true, action: 'target_cleared', damageDealt: 0, targetDestroyed: true };
    }

    const bx = btx * TILE_SIZE + TILE_SIZE * 0.5;
    const by = bty * TILE_SIZE + TILE_SIZE * 0.5;
    const effRange = Math.max(46, Number(unit.range) || (unit.unitClass === 'siege_ram' ? 52 : 46));
    const isRanged = Boolean(unit.ranged) || effRange >= TILE_SIZE * 2.6;
    const distToBldg = Math.hypot((unit.x || 0) - bx, (unit.y || 0) - by);
    const utx = Math.floor((unit.x || 0) / TILE_SIZE);
    const uty = Math.floor((unit.y || 0) / TILE_SIZE);
    const inRange = distToBldg <= (isRanged ? effRange : Math.max(effRange, TILE_SIZE * 1.48))
      && (!isRanged || hasClearBuildingLOS(world, utx, uty, btx, bty));

    if (!inRange) {
      if (!order.attackSpot || (Number(unit._stuckTimer) || 0) >= 0.75) {
        const nextSpot = findReachableAttackSpot(world, unit, btx, bty, effRange);
        if (nextSpot.ok) {
          order.attackSpot = { tx: nextSpot.tx, ty: nextSpot.ty, x: nextSpot.x, y: nextSpot.y };
          unit.attackSpot = order.attackSpot;
        }
        unit._stuckTimer = 0;
      }
      if (!order.attackSpot) {
        return { handled: true, action: 'unreachable', damageDealt: 0, targetDestroyed: false };
      }
      moveTowardSpot(order.attackSpot.x, order.attackSpot.y, order.attackSpot.tx, order.attackSpot.ty);
      return { handled: true, action: 'moving_to_breach', damageDealt: 0, targetDestroyed: false };
    }

    // 已进入攻击位：校验冷却与弹药后直接结算真实建筑伤害！
    if (Number(unit.atkCd) > 0) {
      return { handled: true, action: 'reloading', damageDealt: 0, targetDestroyed: false };
    }

    if (unit.usesArmoryAmmo) {
      const ammoRes = consumeUnitAmmo(game, unit, unit.ammoPerShot || 1);
      if (!ammoRes.ok) {
        unit.state = '弹药耗尽';
        return { handled: true, action: 'out_of_ammo', damageDealt: 0, targetDestroyed: false };
      }
    }

    const baseDmg = Math.max(8, Number(unit.dmg) || 24);
    const siegeMult = Math.max(1, Number(unit.siegeMult) || (unit.unitClass === 'siege_ram' ? 3.5 : (unit.unitClass === 'siege_cannon' ? 3.0 : 1.2)));
    const dealt = Math.round(baseDmg * siegeMult);

    unit.atkCd = unit.unitClass === 'siege_cannon'
      ? (Number(unit.reloadSec) || 1.65)
      : (unit.unitClass === 'siege_ram' ? 0.95 : (isRanged ? 0.55 : 0.68));

    let destroyed = false;
    if (typeof callbacks.onDamageBuilding === 'function') {
      const res = callbacks.onDamageBuilding(world, tile, btx, bty, dealt, unit);
      destroyed = Boolean(res?.destroyed || !tile.building || Number(tile.building.hp) <= 0);
    } else {
      tile.building.hp = Math.max(0, Number(tile.building.hp || 0) - dealt);
      if (tile.building.hp <= 0) {
        tile.building = null;
        if (typeof World.syncBuildingIndexForTile === 'function') {
          World.syncBuildingIndexForTile(world, tile);
        }
        destroyed = true;
      }
    }

    if (destroyed) {
      invalidateSiegeFlowCache(world);
      unit.focusBuilding = null;
      unit.attackSpot = null;
      if (order.kind === 'charge') {
        order.breachFirst = false;
        order.target = null;
      } else {
        order.state = 'completed';
        unit.activeOrder = null;
        unit.siegeOrder = null;
        unit.state = '破门完成';
      }
    }

    return { handled: true, action: 'attacked_building', damageDealt: dealt, targetDestroyed: destroyed };
  }

  // 2) 集结 / 局部战术撤退分支（到达后原地守点，不主动追敌，不误触守关退兵结算）
  if (order.kind === 'rally' || order.kind === 'retreat') {
    const tx = Math.floor(Number(order.target?.tx ?? (Number(order.target?.x || 0) / TILE_SIZE)));
    const ty = Math.floor(Number(order.target?.ty ?? (Number(order.target?.y || 0) / TILE_SIZE)));
    const sx = Number(order.target?.x ?? (tx * TILE_SIZE + 16));
    const sy = Number(order.target?.y ?? (ty * TILE_SIZE + 16));
    const mv = moveTowardSpot(sx, sy, tx, ty);
    if (mv.arrived) {
      unit.state = order.kind === 'retreat' ? '安全待命' : '坚守阵位';
      return { handled: true, action: 'holding_position', damageDealt: 0, targetDestroyed: false };
    }
    return { handled: true, action: order.kind === 'retreat' ? 'retreating' : 'rallying', damageDealt: 0, targetDestroyed: false };
  }

  return { handled: false, action: 'delegate_combat', damageDealt: 0, targetDestroyed: false };
}
