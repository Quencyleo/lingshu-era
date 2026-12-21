// 《灵枢纪元》第五境 · 巨构移山 — 大陆永久地形改写与多格占地唯一权威事务引擎
// ---------------------------------------------------------------------------------
// · 永久地形改写（仅作用于表世界 surface，经 World.markTileDirty 永久写入 modifiedTiles）：
//   - shatterMountain(game, tx, ty, radius, opts)  移山碎岳 → glassed_crater / spirit_rift
//   - raiseMountain(game, tx, ty, radius, opts)    拔地起山 → granite 山脉（artificialRock 防刷罕见晶脉）
//   - reclaimWater(game, tx, ty, radius, opts)     填海蒸湖 → reclaimed_land（可行走、可耕作、可建造）
//   - carveSpiritRiver(game, tx, ty, radius, opts) 引脉开河 → water + subterraneanSpring
//   - stampCrashWreck(game, tx, ty, opts)          砸落 3×3 星舰坠骸（自动安全选址 + 外圈焦熔晶坑）
// · 多格占地事务（支持跨 16×16 区块的 3×3 / 5×3 巨构与坠骸原子占格/释格）：
//   - canReserveFootprint / reserveFootprint / releaseFootprint / getFootprintAt / findSafeFootprintSite
// · 铁律守护：主殿安全半径保护 + 4 关战略走廊连通 BFS 校验 + 玩家防困死 + 全量快照原子回滚！
// ---------------------------------------------------------------------------------

import { TILE_SIZE } from './config.js';
import * as World from './world.js';
import * as Ecology from './ecology.js';

export const PALACE_SAFE_RADIUS = 5;
export const PASS_IDS = Object.freeze(['north', 'west', 'east', 'south']);

const BLOCKED_FOOTPRINT_GROUNDS = new Set([
  'water', 'lava_moat', 'poison_moat', 'void_space', 'ruin_wall',
]);

function _intCoord(v) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return Math.floor(v);
}

function _clampInt(v, lo, hi, fallback) {
  const n = _intCoord(Number(v));
  if (n === null) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function _getSurfaceWorld(gameOrWorld) {
  if (!gameOrWorld || typeof gameOrWorld !== 'object') return null;
  if (gameOrWorld.worlds?.surface) return gameOrWorld.worlds.surface;
  if (gameOrWorld.layerType === 'surface' && gameOrWorld.chunks instanceof Map) return gameOrWorld;
  return null;
}

function _isGameObj(x) {
  return Boolean(x && typeof x === 'object' && x.worlds && typeof x.worlds === 'object');
}

function _unlockKeySafe(game, key) {
  if (!game || !key) return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes(key)) game.unlockedSystems.push(key);
}

function _cloneShallow(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  return Array.isArray(obj) ? obj.map((x) => _cloneShallow(x)) : { ...obj };
}

function _snapshotTile(world, tile) {
  const key = `${tile.x},${tile.y}`;
  return {
    tile,
    key,
    wasDirty: Boolean(world.modifiedKeys?.has(key)),
    ground: tile.ground,
    biome: tile.biome,
    rock: _cloneShallow(tile.rock),
    resource: _cloneShallow(tile.resource),
    building: tile.building,
    crop: _cloneShallow(tile.crop),
    ruin: _cloneShallow(tile.ruin),
    beltItem: _cloneShallow(tile.beltItem),
    tilled: Boolean(tile.tilled),
    watered: Boolean(tile.watered),
    isBridge: Boolean(tile.isBridge),
    isCourtyard: Boolean(tile.isCourtyard),
    overheadMountain: Boolean(tile.overheadMountain),
    isMountainPass: Boolean(tile.isMountainPass),
    subterraneanSpring: Boolean(tile.subterraneanSpring),
    artificialRock: Boolean(tile.artificialRock),
    terraformed: Boolean(tile.terraformed),
    megaFootprint: _cloneShallow(tile.megaFootprint),
    moisture: tile.moisture,
  };
}

function _restoreSnapshots(world, snaps) {
  for (let i = snaps.length - 1; i >= 0; i--) {
    const s = snaps[i];
    const t = s.tile;
    t.ground = s.ground;
    t.biome = s.biome;
    t.rock = s.rock;
    t.resource = s.resource;
    t.building = s.building;
    t.crop = s.crop;
    t.ruin = s.ruin;
    t.beltItem = s.beltItem;
    t.tilled = s.tilled;
    t.watered = s.watered;
    t.isBridge = s.isBridge;
    t.isCourtyard = s.isCourtyard;
    t.overheadMountain = s.overheadMountain;
    t.isMountainPass = s.isMountainPass;
    t.subterraneanSpring = s.subterraneanSpring;
    t.artificialRock = s.artificialRock;
    t.terraformed = s.terraformed;
    t.megaFootprint = s.megaFootprint;
    t.moisture = s.moisture;
    World.normalizeTerrainTile(t);
    World.syncBuildingIndexForTile(world, t);
    World.syncCropIndexForTile(world, t);
    if (!s.wasDirty) {
      world.modifiedKeys?.delete(s.key);
    }
  }
}

function _extractPassAnchor(pt) {
  if (!pt || typeof pt !== 'object') return null;
  const tx = _intCoord(pt.tx ?? pt.x);
  const ty = _intCoord(pt.ty ?? pt.y);
  if (tx === null || ty === null) return null;
  return { tx, ty };
}

function _packCoordKey(tx, ty) {
  return (ty + 4096) * 8192 + (tx + 4096);
}

function _notifyTileMutation(game, tx, ty, tile) {
  if (!game || typeof game.notifyTileMutation !== 'function' || !tile) return;
  try {
    game.notifyTileMutation(tx, ty, tile);
  } catch (_) {}
}

/**
 * 判定指定格是否处于主殿核心保护区、奇观、已有巨构占位、桥梁、农田、四大关隘或重要建筑保护范围内。
 */
export function isProtectedTile(world, tx, ty, opts = {}) {
  if (!world) return true;
  const sx = _intCoord(world.spawnX) ?? 44;
  const sy = _intCoord(world.spawnY) ?? 44;
  const safeR = opts.palaceSafeRadius !== undefined ? Math.max(0, Number(opts.palaceSafeRadius)) : PALACE_SAFE_RADIUS;
  if (safeR > 0 && Math.hypot(tx - sx, ty - sy) <= safeR) {
    return true;
  }

  const tile = World.getTile(world, tx, ty, false);
  if (!tile) return false;
  if (tile.isCourtyard && !opts.allowCourtyard) return true;
  if (tile.isBridge && opts.protectBridges !== false) return true;
  if (tile.isMountainPass && opts.protectPassCorridors !== false) return true;
  if ((tile.crop || tile.tilled) && opts.protectFarms === true) return true;
  if (tile.landmark && !opts.allowLandmark) return true;
  if (tile.building) {
    if (tile.building.id === 'sect_palace' || tile.building.id === 'pass_gatehouse' || tile.building.id === 'wonder_taiji' || tile.building.id === 'wonder_stargate') {
      return true;
    }
    if (!opts.allowDestroyBuildings) return true;
  }
  if (World.hasReservedFootprint(tile)) {
    if (!opts.ignoreFootprintId || tile.megaFootprint.id !== opts.ignoreFootprintId) {
      return true;
    }
  }
  return false;
}

/**
 * 权威共享破坏保护谓词（供 terrainOps.js 与 realmPowers.js 主/被动破地形及掉落收集统一调用）：
 * 严禁摧毁主殿核心区、建筑、遗迹/奇观、巨构占位、桥梁、四大关隘通道与已耕农田/灵植作物！
 */
export function isTileProtectedFromDestruction(world, tx, ty, opts = {}) {
  if (!world) return true;
  if (isProtectedTile(world, tx, ty, {
    palaceSafeRadius: opts.palaceSafeRadius ?? PALACE_SAFE_RADIUS,
    allowDestroyBuildings: false,
    allowCourtyard: Boolean(opts.allowCourtyard),
    allowLandmark: false,
    protectPassCorridors: opts.protectPassCorridors !== false,
    protectBridges: opts.protectBridges !== false,
    protectFarms: opts.allowDestroyFarms ? false : true,
    ignoreFootprintId: opts.ignoreFootprintId,
  })) {
    return true;
  }
  const tile = World.getTile(world, tx, ty, false);
  if (!tile) return false;
  if (tile.building || tile.ruin || tile.landmark || World.hasReservedFootprint(tile)) return true;
  if (tile.isBridge && opts.protectBridges !== false) return true;
  if (tile.isMountainPass && opts.protectPassCorridors !== false) return true;
  if ((tile.crop || tile.tilled) && !opts.allowDestroyFarms) return true;
  return false;
}

/**
 * 4 向高速有界 BFS 连通性校验：从宗门出生点出发，检查北/西/东/南四关内外锚点（以及可选目标格如掌门站位）是否均 4 向步行可达。
 * 传 baselineSet（改地前的可达集合）时，确保改地后绝不切断任何原本可达的关隘或掌门退路！
 */
export function verifyFourPassReachability(world, baselineSet = null, extraTargetTile = null) {
  if (!world) return { ok: false, reachablePasses: [], blockedPasses: [...PASS_IDS], reachedKeys: new Set(), extraReached: false };
  const sx = _intCoord(world.spawnX) ?? 44;
  const sy = _intCoord(world.spawnY) ?? 44;

  // 寻找出生点紧邻的可通行 BFS 起点（避开 sect_palace 本体）
  let startTx = null;
  let startTy = null;
  for (let rad = 0; rad <= 4 && startTx === null; rad++) {
    for (let dy = -rad; dy <= rad && startTx === null; dy++) {
      for (let dx = -rad; dx <= rad && startTx === null; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        if (!World.isTileBlocked(world, sx + dx, sy + dy, false, false)) {
          startTx = sx + dx;
          startTy = sy + dy;
        }
      }
    }
  }
  if (startTx === null) {
    return { ok: false, reachablePasses: [], blockedPasses: [...PASS_IDS], reachedKeys: new Set(), extraReached: false };
  }

  // 收集需验证的关隘锚点
  const passTargets = [];
  let maxDistNeeded = 42;
  for (const pid of PASS_IDS) {
    const passObj = typeof World.getPass === 'function' ? World.getPass(world, pid) : null;
    const inner = _extractPassAnchor(passObj?.innerAnchor);
    const outer = _extractPassAnchor(passObj?.outerAnchor);
    if (inner) {
      passTargets.push({ key: `${pid}:inner`, passId: pid, tx: inner.tx, ty: inner.ty });
      maxDistNeeded = Math.max(maxDistNeeded, Math.ceil(Math.hypot(inner.tx - sx, inner.ty - sy)) + 6);
    }
    if (outer) {
      passTargets.push({ key: `${pid}:outer`, passId: pid, tx: outer.tx, ty: outer.ty });
      maxDistNeeded = Math.max(maxDistNeeded, Math.ceil(Math.hypot(outer.tx - sx, outer.ty - sy)) + 6);
    }
  }
  const searchRadius = Math.min(54, maxDistNeeded);
  const minX = sx - searchRadius;
  const maxX = sx + searchRadius;
  const minY = sy - searchRadius;
  const maxY = sy + searchRadius;

  const visited = new Set();
  const qx = [startTx];
  const qy = [startTy];
  visited.add(_packCoordKey(startTx, startTy));
  let head = 0;
  const maxNodes = 12000;

  while (head < qx.length && visited.size < maxNodes) {
    const cx = qx[head];
    const cy = qy[head];
    head++;

    const neighbors = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
    for (let i = 0; i < 4; i++) {
      const nx = neighbors[i][0];
      const ny = neighbors[i][1];
      if (nx < minX || nx > maxX || ny < minY || ny > maxY) continue;
      const pk = _packCoordKey(nx, ny);
      if (visited.has(pk)) continue;
      if (World.isTileBlocked(world, nx, ny, false, false)) continue;
      visited.add(pk);
      qx.push(nx);
      qy.push(ny);
    }
  }

  const isNearVisited = (tx, ty, rad = 2) => {
    for (let r = 0; r <= rad; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          if (visited.has(_packCoordKey(tx + dx, ty + dy))) return true;
        }
      }
    }
    return false;
  };

  const reachedKeys = new Set();
  const passReachMap = { north: true, west: true, east: true, south: true };
  for (const pt of passTargets) {
    const ok = isNearVisited(pt.tx, pt.ty, 2);
    if (ok) {
      reachedKeys.add(pt.key);
    } else {
      passReachMap[pt.passId] = false;
    }
  }

  const reachablePasses = PASS_IDS.filter((p) => passReachMap[p]);
  const blockedPasses = [];
  if (baselineSet instanceof Set) {
    for (const pt of passTargets) {
      if (baselineSet.has(pt.key) && !reachedKeys.has(pt.key)) {
        if (!blockedPasses.includes(pt.passId)) blockedPasses.push(pt.passId);
      }
    }
  } else {
    for (const p of PASS_IDS) {
      if (!passReachMap[p]) blockedPasses.push(p);
    }
  }

  let extraReached = true;
  if (extraTargetTile && Number.isFinite(extraTargetTile.tx) && Number.isFinite(extraTargetTile.ty)) {
    const dExtra = Math.hypot(extraTargetTile.tx - sx, extraTargetTile.ty - sy);
    if (dExtra <= searchRadius - 2) {
      extraReached = isNearVisited(extraTargetTile.tx, extraTargetTile.ty, 2);
    }
  }

  return {
    ok: blockedPasses.length === 0 && extraReached,
    reachablePasses,
    blockedPasses,
    reachedKeys,
    extraReached,
  };
}

function _evacuateUnitsOffBlockedTiles(game, world, affectedSet) {
  if (!game || !world || !affectedSet || affectedSet.size === 0) return { ok: true, moved: [] };
  const moved = [];
  const checkUnit = (unit, isPlayer = false) => {
    if (!unit || !Number.isFinite(unit.x) || !Number.isFinite(unit.y)) return true;
    const utx = Math.floor(unit.x / TILE_SIZE);
    const uty = Math.floor(unit.y / TILE_SIZE);
    if (!affectedSet.has(`${utx},${uty}`)) return true;
    if (!World.isTileBlocked(world, utx, uty, false, false)) return true;
    const spot = World.findReachableSpawn(world, {
      origin: { tx: utx, ty: uty },
      target: { tx: utx, ty: uty },
      minTiles: 1,
      maxTiles: 6,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: false,
    });
    if (!spot) return !isPlayer;
    moved.push({ unit, prevX: unit.x, prevY: unit.y, nextX: spot.x, nextY: spot.y });
    return true;
  };

  if (game.activeLayer === 'surface' || !game.activeLayer) {
    if (!checkUnit(game.player, true)) return { ok: false, reason: 'cannot_evacuate_player', moved: [] };
    if (Array.isArray(game.disciples)) {
      for (const d of game.disciples) {
        if (d && d.hp > 0 && !d.dead) checkUnit(d, false);
      }
    }
    if (Array.isArray(game.beasts)) {
      for (const b of game.beasts) {
        if (b && b.hp > 0) checkUnit(b, false);
      }
    }
    if (Array.isArray(game.enemies?.surface)) {
      for (const e of game.enemies.surface) {
        if (e && e.hp > 0) checkUnit(e, false);
      }
    }
  }
  return { ok: true, moved };
}

function _applyUnitMoves(moved) {
  for (const m of moved) {
    m.unit.x = m.nextX;
    m.unit.y = m.nextY;
  }
}

/** 查询某格的多格巨构/坠骸占位信息 */
export function getFootprintAt(world, tx, ty) {
  const t = World.getTile(world, Math.floor(Number(tx)), Math.floor(Number(ty)), false);
  return World.hasReservedFootprint(t) ? t.megaFootprint : null;
}

/**
 * 纯只读预检：判断在 (anchorTx, anchorTy) 处是否可完整放下 width×height 的多格巨构或坠骸（支持跨 16×16 区块边界！）。
 */
export function canReserveFootprint(world, anchorTx, anchorTy, width, height, opts = {}) {
  if (!world) return { ok: false, reason: 'no_world' };
  const ax = _intCoord(anchorTx);
  const ay = _intCoord(anchorTy);
  const w = _clampInt(width, 1, 9, 0);
  const h = _clampInt(height, 1, 9, 0);
  if (ax === null || ay === null || w <= 0 || h <= 0) {
    return { ok: false, reason: 'invalid_footprint_bounds' };
  }

  const cells = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const gx = ax + dx;
      const gy = ay + dy;
      if (!world.isInfinite && (gx < 0 || gy < 0 || gx >= world.width || gy >= world.height)) {
        return { ok: false, reason: 'out_of_bounds', failedTile: { tx: gx, ty: gy } };
      }
      const t = World.getTile(world, gx, gy, true);
      if (!t) {
        return { ok: false, reason: 'tile_unavailable', failedTile: { tx: gx, ty: gy } };
      }
      if (isProtectedTile(world, gx, gy, {
        palaceSafeRadius: opts.palaceSafeRadius ?? PALACE_SAFE_RADIUS,
        ignoreFootprintId: opts.ignoreFootprintId,
        allowCourtyard: opts.allowCourtyard,
        allowLandmark: opts.allowLandmark,
        allowDestroyBuildings: opts.allowDestroyBuildings,
        protectPassCorridors: opts.allowPassCorridors ? false : true,
      })) {
        return { ok: false, reason: 'protected_zone', failedTile: { tx: gx, ty: gy } };
      }
      if (World.hasReservedFootprint(t) && t.megaFootprint.id !== opts.ignoreFootprintId) {
        return { ok: false, reason: 'footprint_conflict', failedTile: { tx: gx, ty: gy } };
      }
      if (t.building && !opts.allowDestroyBuildings) {
        return { ok: false, reason: 'tile_has_building', failedTile: { tx: gx, ty: gy } };
      }
      if (t.ruin && !opts.allowClearRuin) {
        return { ok: false, reason: 'tile_has_ruin', failedTile: { tx: gx, ty: gy } };
      }
      if (t.crop && !opts.allowClearCrop) {
        return { ok: false, reason: 'tile_has_crop', failedTile: { tx: gx, ty: gy } };
      }
      if (BLOCKED_FOOTPRINT_GROUNDS.has(t.ground) && !opts.allowWater) {
        return { ok: false, reason: 'blocked_ground', failedTile: { tx: gx, ty: gy } };
      }
      if (World.hasMountainRock(t) && !opts.clearRock) {
        return { ok: false, reason: 'mountain_rock_blocking', failedTile: { tx: gx, ty: gy } };
      }
      if (t.resource && !t.resource.isMountainRock && !opts.clearResources) {
        return { ok: false, reason: 'resource_blocking', failedTile: { tx: gx, ty: gy } };
      }
      cells.push({ tx: gx, ty: gy, dx, dy, tile: t });
    }
  }
  return { ok: true, anchorTx: ax, anchorTy: ay, width: w, height: h, cells };
}

/**
 * 事务性多格占位预留（全有或全无！任何单格校验失败或切断四关走廊即 100% 原子回滚）。
 */
export function reserveFootprint(world, id, anchorTx, anchorTy, width, height, opts = {}) {
  if (!world || typeof id !== 'string' || !id) {
    return { ok: false, reason: 'invalid_args' };
  }
  const pre = canReserveFootprint(world, anchorTx, anchorTy, width, height, {
    ...opts,
    ignoreFootprintId: id,
  });
  if (!pre.ok) return pre;

  const game = opts.game || null;
  const playerTileBefore = (game?.player && Number.isFinite(game.player.x) && Number.isFinite(game.player.y))
    ? { tx: Math.floor(game.player.x / TILE_SIZE), ty: Math.floor(game.player.y / TILE_SIZE) }
    : null;
  const baseline = opts.skipReachabilityCheck ? null : verifyFourPassReachability(world, null, playerTileBefore);

  const snaps = [];
  const affectedKeys = new Set();
  const solid = opts.solid !== false;
  const kind = typeof opts.kind === 'string' && opts.kind ? opts.kind : 'megastructure';

  for (const c of pre.cells) {
    const t = c.tile;
    snaps.push(_snapshotTile(world, t));
    affectedKeys.add(`${c.tx},${c.ty}`);

    if (opts.clearRock && World.hasMountainRock(t)) {
      World.clearMountainRock(t);
    }
    if (opts.clearResources && t.resource) {
      t.resource = null;
    }
    if (opts.ground && World.VALID_TERRAINS.has(opts.ground)) {
      t.ground = opts.ground;
      t.terraformed = true;
    }
    t.overheadMountain = false;
    t.megaFootprint = {
      id,
      kind,
      anchorTx: pre.anchorTx,
      anchorTy: pre.anchorTy,
      width: pre.width,
      height: pre.height,
      dx: c.dx,
      dy: c.dy,
      isAnchor: c.dx === 0 && c.dy === 0,
      solid,
    };
    World.normalizeTerrainTile(t);
    World.markTileDirty(world, t);
    World.syncBuildingIndexForTile(world, t);
  }

  // 检查是否会把掌门卡进新占格内并尝试安全外移
  let evac = { ok: true, moved: [] };
  if (solid && game) {
    evac = _evacuateUnitsOffBlockedTiles(game, world, affectedKeys);
    if (!evac.ok) {
      _restoreSnapshots(world, snaps);
      return { ok: false, reason: 'traps_player' };
    }
  }

  // 若启用四关连通性校验，验证多格占位后四关及掌门仍全部可达；否则完整原子回滚！
  if (!opts.skipReachabilityCheck && baseline) {
    const playerMove = evac.moved.find((m) => m.unit === game?.player);
    const playerAfterTile = playerMove
      ? { tx: Math.floor(playerMove.nextX / TILE_SIZE), ty: Math.floor(playerMove.nextY / TILE_SIZE) }
      : playerTileBefore;
    const post = verifyFourPassReachability(
      world,
      baseline.reachedKeys,
      baseline.extraReached ? playerAfterTile : null
    );
    if (!post.ok) {
      _restoreSnapshots(world, snaps);
      return {
        ok: false,
        reason: post.blockedPasses.length > 0 ? 'blocks_pass_corridor' : 'traps_player',
        blockedPasses: post.blockedPasses,
      };
    }
  }

  if (evac.moved.length > 0) _applyUnitMoves(evac.moved);

  if (game) {
    for (const c of pre.cells) {
      _notifyTileMutation(game, c.tx, c.ty, c.tile);
    }
  }

  return {
    ok: true,
    id,
    kind,
    anchorTx: pre.anchorTx,
    anchorTy: pre.anchorTy,
    width: pre.width,
    height: pre.height,
    tiles: pre.cells.map((c) => ({ tx: c.tx, ty: c.ty, dx: c.dx, dy: c.dy })),
  };
}

/** 原子释放指定 ID 的全部多格占位 */
export function releaseFootprint(world, id, anchorTx, anchorTy, width = 3, height = 3, opts = {}) {
  if (!world || typeof id !== 'string' || !id) return { ok: false, released: 0 };
  const game = opts?.game || null;
  const ax = _intCoord(anchorTx);
  const ay = _intCoord(anchorTy);
  const w = _clampInt(width, 1, 9, 3);
  const h = _clampInt(height, 1, 9, 3);
  let released = 0;

  if (ax !== null && ay !== null) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const gx = ax + dx;
        const gy = ay + dy;
        const t = World.getTile(world, gx, gy, false);
        if (t && t.megaFootprint?.id === id) {
          t.megaFootprint = null;
          World.normalizeTerrainTile(t);
          World.markTileDirty(world, t);
          _notifyTileMutation(game, gx, gy, t);
          released++;
        }
      }
    }
  } else {
    World.forEachLoadedTile(world, (t) => {
      if (t && t.megaFootprint?.id === id) {
        t.megaFootprint = null;
        World.normalizeTerrainTile(t);
        World.markTileDirty(world, t);
        _notifyTileMutation(game, t.x, t.y, t);
        released++;
      }
    });
  }
  return { ok: true, id, released };
}

/** 在期望坐标周边螺旋搜索可安全放置 width×height 巨构或坠骸的合法落点 */
export function findSafeFootprintSite(world, prefTx, prefTy, width, height, opts = {}) {
  if (!world) return null;
  const cx = _intCoord(prefTx) ?? (_intCoord(world.spawnX) ?? 44);
  const cy = _intCoord(prefTy) ?? (_intCoord(world.spawnY) ?? 44);
  const maxRad = _clampInt(opts.searchRadius ?? 12, 0, 28, 12);

  for (let r = 0; r <= maxRad; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (r > 0 && Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const ax = cx + dx;
        const ay = cy + dy;
        const check = canReserveFootprint(world, ax, ay, width, height, opts);
        if (check.ok) {
          return { anchorTx: ax, anchorTy: ay, width, height };
        }
      }
    }
  }
  return null;
}

/**
 * 移山碎岳：以天基光矛或地脉重塑天枢永久夷平圆形区域内的山脉与阻挡岩块，
 * 化作可步行通行的焦熔晶坑 (glassed_crater) 与地脉灵隙 (spirit_rift)，并永久写入 modifiedTiles！
 */
export function shatterMountain(gameOrWorld, tx, ty, radius = 3, opts = {}) {
  const game = _isGameObj(gameOrWorld) ? gameOrWorld : null;
  const world = _getSurfaceWorld(gameOrWorld);
  if (!world) return { ok: false, reason: 'no_surface_world', changedCount: 0 };

  const cx = _intCoord(Number(tx));
  const cy = _intCoord(Number(ty));
  if (cx === null || cy === null) return { ok: false, reason: 'invalid_coords', changedCount: 0 };
  const rad = _clampInt(radius, 1, 7, 3);
  const r2 = (rad + 0.35) * (rad + 0.35);

  const changedTiles = [];
  let shatteredRocks = 0;
  let riftCount = 0;

  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (!world.isInfinite && (gx < 1 || gy < 1 || gx >= world.width - 1 || gy >= world.height - 1)) continue;
      if (isTileProtectedFromDestruction(world, gx, gy, {
        palaceSafeRadius: opts.palaceSafeRadius ?? PALACE_SAFE_RADIUS,
        protectPassCorridors: opts.protectPassCorridors !== false,
        protectBridges: opts.protectBridges !== false,
        allowDestroyFarms: Boolean(opts.allowDestroyFarms),
      })) continue;

      const t = World.getTile(world, gx, gy, true);
      if (!t || t.building || t.ruin || t.landmark || World.hasReservedFootprint(t)) continue;
      if ((t.isBridge && opts.protectBridges !== false) || (t.isMountainPass && opts.protectPassCorridors !== false)) continue;
      if ((t.crop || t.tilled) && !opts.allowDestroyFarms) continue;
      if (t.ground === 'water' || t.ground === 'lava_moat' || t.ground === 'poison_moat' || t.ground === 'void_space') continue;

      const hadRock = World.hasMountainRock(t);
      const wasCrystalSeam = hadRock && t.rock?.type === 'crystal_seam';
      const hadNonVeinObstacle = Boolean(t.resource && !t.resource.vein && !t.resource.isMountainRock);
      const isCore = d2 <= 1.5;

      // 仅改写山体、阻挡杂物、或位于冲击核心的地面
      if (!hadRock && !hadNonVeinObstacle && !isCore && !opts.scorchOpenGround) continue;

      if (hadRock) {
        World.clearMountainRock(t);
        shatteredRocks++;
      }
      if (hadNonVeinObstacle) {
        t.resource = null;
      }
      t.overheadMountain = false;
      if (opts.allowDestroyFarms) {
        t.tilled = false;
        t.crop = null;
      }
      if (wasCrystalSeam || isCore) {
        t.ground = 'spirit_rift';
        riftCount++;
      } else {
        t.ground = 'glassed_crater';
      }
      t.terraformed = true;
      World.normalizeTerrainTile(t);
      World.markTileDirty(world, t);
      World.syncCropIndexForTile(world, t);
      _notifyTileMutation(game, gx, gy, t);
      changedTiles.push({ tx: gx, ty: gy, ground: t.ground, hadRock });
    }
  }

  if (changedTiles.length === 0) {
    return { ok: false, reason: 'no_eligible_tiles', changedCount: 0, shatteredRocks: 0, riftCount: 0, tx: cx, ty: cy, radius: rad };
  }

  if (game) {
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.mountainsShattered = (Number(game.stats.mountainsShattered) || 0) + 1;
    game.stats.tilesTerraformed = (Number(game.stats.tilesTerraformed) || 0) + changedTiles.length;
    game.stats.mountainRocksDug = (Number(game.stats.mountainRocksDug) || 0) + shatteredRocks;
    _unlockKeySafe(game, 'terraforming_edicts');
    _unlockKeySafe(game, 'mountain_engineering');

    try {
      Ecology.recordEcologicalEvent?.(game, {
        kind: 'mine_mountain',
        tx: cx,
        ty: cy,
        amount: Math.max(1, Math.min(8, Math.ceil(shatteredRocks / 4))),
        suppressAwaken: Boolean(opts.suppressAwaken),
      });
    } catch (_) {}

    if (game.activeLayer === 'surface' && !opts.silent) {
      const px = cx * TILE_SIZE + 16;
      const py = cy * TILE_SIZE + 16;
      game.addScreenShake?.(opts.shake ?? 9.5);
      game.audio?.play?.('terraforming_quake');
      game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: (rad + 1.5) * TILE_SIZE, life: 0.85, maxLife: 0.85, color: '#fb923c' });
      game.spawnParticles?.(px, py, '#38f9d7', 28);
      game.spawnFloat?.(px, py - 24, `⛰️ 移山碎岳 · 夷平 ${shatteredRocks || changedTiles.length} 格！`, '#fde68a');
    }
  }

  return {
    ok: true,
    op: 'shatterMountain',
    tx: cx,
    ty: cy,
    radius: rad,
    changedCount: changedTiles.length,
    shatteredRocks,
    riftCount,
    changedTiles,
  };
}

/**
 * 拔地起山：在指定圆形区域升起永久花岗山脊（标 artificialRock 防刷罕见晶脉），
 * 严格校验主殿保护区、四关连通性与掌门逃生路径，若切断任意关隘或困死掌门即 100% 原子回滚！
 */
export function raiseMountain(gameOrWorld, tx, ty, radius = 2, opts = {}) {
  const game = _isGameObj(gameOrWorld) ? gameOrWorld : null;
  const world = _getSurfaceWorld(gameOrWorld);
  if (!world) return { ok: false, reason: 'no_surface_world', changedCount: 0 };

  const cx = _intCoord(Number(tx));
  const cy = _intCoord(Number(ty));
  if (cx === null || cy === null) return { ok: false, reason: 'invalid_coords', changedCount: 0 };
  const rad = _clampInt(radius, 1, 5, 2);
  const r2 = (rad + 0.35) * (rad + 0.35);

  const playerTileBefore = (game?.player && Number.isFinite(game.player.x) && Number.isFinite(game.player.y))
    ? { tx: Math.floor(game.player.x / TILE_SIZE), ty: Math.floor(game.player.y / TILE_SIZE) }
    : null;
  const baseline = verifyFourPassReachability(world, null, playerTileBefore);

  const snaps = [];
  const affectedKeys = new Set();
  const changedTiles = [];

  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (!world.isInfinite && (gx < 1 || gy < 1 || gx >= world.width - 1 || gy >= world.height - 1)) continue;
      if (isProtectedTile(world, gx, gy, {
        palaceSafeRadius: opts.palaceSafeRadius ?? PALACE_SAFE_RADIUS,
        allowDestroyBuildings: false,
        protectPassCorridors: opts.allowPassCorridors ? false : true,
      })) continue;

      const t = World.getTile(world, gx, gy, true);
      if (!t || t.building || t.ruin || t.landmark || t.isBridge || t.isCourtyard || t.crop || t.tilled || World.hasReservedFootprint(t)) continue;
      if (World.hasMountainRock(t)) continue;
      if (t.ground === 'water' || t.ground === 'lava_moat' || t.ground === 'poison_moat' || t.ground === 'void_space' || t.ground === 'ruin_wall' || t.ground === 'ruin_floor') continue;
      if (t.resource?.vein) continue; // 不覆盖天然高价值矿脉

      snaps.push(_snapshotTile(world, t));
      affectedKeys.add(`${gx},${gy}`);

      t.ground = 'mountain';
      t.overheadMountain = false;
      t.rock = { type: 'granite', hp: 140, maxHp: 140, reserves: 2, artificial: true };
      t.artificialRock = true;
      t.terraformed = true;
      t.resource = null;
      World.normalizeTerrainTile(t);
      World.markTileDirty(world, t);
      changedTiles.push({ tx: gx, ty: gy, ground: 'mountain' });
    }
  }

  if (changedTiles.length === 0) {
    return { ok: false, reason: 'no_eligible_tiles', changedCount: 0, raisedCount: 0, tx: cx, ty: cy, radius: rad };
  }

  // 安全疏散站位单位并验证四关走廊与掌门回宗连通性；一旦阻断即全量原子回滚！
  const evac = game ? _evacuateUnitsOffBlockedTiles(game, world, affectedKeys) : { ok: true, moved: [] };
  if (!evac.ok) {
    _restoreSnapshots(world, snaps);
    return { ok: false, reason: 'traps_player', changedCount: 0, rolledBack: true };
  }

  const playerMove = evac.moved.find((m) => m.unit === game?.player);
  const playerAfterTile = playerMove
    ? { tx: Math.floor(playerMove.nextX / TILE_SIZE), ty: Math.floor(playerMove.nextY / TILE_SIZE) }
    : playerTileBefore;
  const post = verifyFourPassReachability(
    world,
    baseline.reachedKeys,
    baseline.extraReached ? playerAfterTile : null
  );
  if (!post.ok) {
    _restoreSnapshots(world, snaps);
    return {
      ok: false,
      reason: post.blockedPasses.length > 0 ? 'blocks_pass_corridor' : 'traps_player',
      blockedPasses: post.blockedPasses,
      changedCount: 0,
      rolledBack: true,
    };
  }

  if (evac.moved.length > 0) _applyUnitMoves(evac.moved);

  if (game) {
    for (const c of changedTiles) {
      const mt = World.getTile(world, c.tx, c.ty, false);
      if (mt) _notifyTileMutation(game, c.tx, c.ty, mt);
    }
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.mountainsRaised = (Number(game.stats.mountainsRaised) || 0) + 1;
    game.stats.tilesTerraformed = (Number(game.stats.tilesTerraformed) || 0) + changedTiles.length;
    _unlockKeySafe(game, 'terraforming_edicts');

    try {
      Ecology.recordEcologicalEvent?.(game, {
        kind: 'ascension_ceremony',
        tx: cx,
        ty: cy,
        amount: 0.5,
        suppressAwaken: true,
      });
    } catch (_) {}

    if (game.activeLayer === 'surface' && !opts.silent) {
      const px = cx * TILE_SIZE + 16;
      const py = cy * TILE_SIZE + 16;
      game.addScreenShake?.(7.0);
      game.audio?.play?.('terraforming_quake');
      game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: (rad + 1) * TILE_SIZE, life: 0.75, maxLife: 0.75, color: '#94a3b8' });
      game.spawnParticles?.(px, py, '#cbd5e1', 22);
      game.spawnFloat?.(px, py - 24, `🏔️ 拔地起岳 · 隆起 ${changedTiles.length} 格山脊！`, '#e2e8f0');
    }
  }

  return {
    ok: true,
    op: 'raiseMountain',
    tx: cx,
    ty: cy,
    radius: rad,
    changedCount: changedTiles.length,
    raisedCount: changedTiles.length,
    changedTiles,
  };
}

/**
 * 填海造陆 / 蒸海轨炮：将圆形区域内的水域永久转化为可步行、可耕作、可建造的填海灵土 (reclaimed_land)！
 */
export function reclaimWater(gameOrWorld, tx, ty, radius = 3, opts = {}) {
  const game = _isGameObj(gameOrWorld) ? gameOrWorld : null;
  const world = _getSurfaceWorld(gameOrWorld);
  if (!world) return { ok: false, reason: 'no_surface_world', changedCount: 0 };

  const cx = _intCoord(Number(tx));
  const cy = _intCoord(Number(ty));
  if (cx === null || cy === null) return { ok: false, reason: 'invalid_coords', changedCount: 0 };
  const rad = _clampInt(radius, 1, 7, 3);
  const r2 = (rad + 0.35) * (rad + 0.35);

  const changedTiles = [];
  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (!world.isInfinite && (gx < 1 || gy < 1 || gx >= world.width - 1 || gy >= world.height - 1)) continue;

      if (isTileProtectedFromDestruction(world, gx, gy, {
        palaceSafeRadius: opts.palaceSafeRadius ?? PALACE_SAFE_RADIUS,
        protectPassCorridors: opts.protectPassCorridors !== false,
        protectBridges: opts.protectBridges !== false,
        allowDestroyFarms: false,
      })) continue;

      const t = World.getTile(world, gx, gy, true);
      if (!t || t.building || t.ruin || t.landmark || World.hasReservedFootprint(t)) continue;
      if ((t.isBridge && opts.protectBridges !== false) || (t.isMountainPass && opts.protectPassCorridors !== false)) continue;
      if (t.ground !== 'water') continue;

      World.clearMountainRock(t);
      t.ground = 'reclaimed_land';
      t.isBridge = false;
      t.subterraneanSpring = false;
      t.watered = false;
      t.terraformed = true;
      World.normalizeTerrainTile(t);
      World.markTileDirty(world, t);
      _notifyTileMutation(game, gx, gy, t);
      changedTiles.push({ tx: gx, ty: gy, ground: 'reclaimed_land' });
    }
  }

  if (changedTiles.length === 0) {
    return { ok: false, reason: 'no_water_tiles', changedCount: 0, reclaimedCount: 0, tx: cx, ty: cy, radius: rad };
  }

  if (game) {
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.watersReclaimed = (Number(game.stats.watersReclaimed) || 0) + 1;
    game.stats.tilesTerraformed = (Number(game.stats.tilesTerraformed) || 0) + changedTiles.length;
    _unlockKeySafe(game, 'terraforming_edicts');

    try {
      Ecology.recordEcologicalEvent?.(game, {
        kind: 'custom_terraform',
        tx: cx,
        ty: cy,
        waterDelta: -Math.min(18, Math.ceil(changedTiles.length * 0.7)),
        disturbanceDelta: Math.min(14, Math.ceil(changedTiles.length * 0.5)),
        suppressAwaken: Boolean(opts.suppressAwaken),
      });
    } catch (_) {}

    if (game.activeLayer === 'surface' && !opts.silent) {
      const px = cx * TILE_SIZE + 16;
      const py = cy * TILE_SIZE + 16;
      game.addScreenShake?.(6.5);
      game.audio?.play?.('terraforming_quake');
      game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: (rad + 1.2) * TILE_SIZE, life: 0.8, maxLife: 0.8, color: '#38bdf8' });
      game.spawnParticles?.(px, py, '#7dd3fc', 24);
      game.spawnFloat?.(px, py - 24, `🌊 填海造陆 · 成陆 ${changedTiles.length} 格！`, '#38f9d7');
    }
  }

  return {
    ok: true,
    op: 'reclaimWater',
    tx: cx,
    ty: cy,
    radius: rad,
    changedCount: changedTiles.length,
    reclaimedCount: changedTiles.length,
    changedTiles,
  };
}

/**
 * 引脉开河：在指定区域引地脉暗泉开凿永久灵河水域（涵养流域水脉与灵气），
 * 严格校验主殿保护区、四关走廊连通性与掌门安全，切断通行时 100% 原子回滚！
 */
export function carveSpiritRiver(gameOrWorld, tx, ty, radius = 2, opts = {}) {
  const game = _isGameObj(gameOrWorld) ? gameOrWorld : null;
  const world = _getSurfaceWorld(gameOrWorld);
  if (!world) return { ok: false, reason: 'no_surface_world', changedCount: 0 };

  const cx = _intCoord(Number(tx));
  const cy = _intCoord(Number(ty));
  if (cx === null || cy === null) return { ok: false, reason: 'invalid_coords', changedCount: 0 };
  const rad = _clampInt(radius, 1, 5, 2);
  const r2 = (rad + 0.35) * (rad + 0.35);

  const playerTileBefore = (game?.player && Number.isFinite(game.player.x) && Number.isFinite(game.player.y))
    ? { tx: Math.floor(game.player.x / TILE_SIZE), ty: Math.floor(game.player.y / TILE_SIZE) }
    : null;
  const baseline = verifyFourPassReachability(world, null, playerTileBefore);

  const snaps = [];
  const affectedKeys = new Set();
  const changedTiles = [];

  for (let dy = -rad; dy <= rad; dy++) {
    for (let dx = -rad; dx <= rad; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (!world.isInfinite && (gx < 1 || gy < 1 || gx >= world.width - 1 || gy >= world.height - 1)) continue;
      if (isProtectedTile(world, gx, gy, {
        palaceSafeRadius: opts.palaceSafeRadius ?? PALACE_SAFE_RADIUS,
        allowDestroyBuildings: false,
        protectPassCorridors: opts.allowPassCorridors ? false : true,
      })) continue;

      const t = World.getTile(world, gx, gy, true);
      if (!t || t.building || t.ruin || t.landmark || t.isBridge || t.isCourtyard || t.crop || World.hasReservedFootprint(t)) continue;
      if (t.ground === 'water' || t.ground === 'lava_moat' || t.ground === 'poison_moat' || t.ground === 'void_space' || t.ground === 'ruin_wall') continue;

      snaps.push(_snapshotTile(world, t));
      affectedKeys.add(`${gx},${gy}`);

      World.clearMountainRock(t);
      if (t.resource && !t.resource.vein) t.resource = null;
      t.ground = 'water';
      t.overheadMountain = false;
      t.subterraneanSpring = true;
      t.tilled = false;
      t.crop = null;
      t.terraformed = true;
      World.normalizeTerrainTile(t);
      World.markTileDirty(world, t);
      World.syncCropIndexForTile(world, t);
      changedTiles.push({ tx: gx, ty: gy, ground: 'water' });
    }
  }

  if (changedTiles.length === 0) {
    return { ok: false, reason: 'no_eligible_tiles', changedCount: 0, carvedCount: 0, tx: cx, ty: cy, radius: rad };
  }

  const evac = game ? _evacuateUnitsOffBlockedTiles(game, world, affectedKeys) : { ok: true, moved: [] };
  if (!evac.ok) {
    _restoreSnapshots(world, snaps);
    return { ok: false, reason: 'traps_player', changedCount: 0, rolledBack: true };
  }

  const playerMove = evac.moved.find((m) => m.unit === game?.player);
  const playerAfterTile = playerMove
    ? { tx: Math.floor(playerMove.nextX / TILE_SIZE), ty: Math.floor(playerMove.nextY / TILE_SIZE) }
    : playerTileBefore;
  const post = verifyFourPassReachability(
    world,
    baseline.reachedKeys,
    baseline.extraReached ? playerAfterTile : null
  );
  if (!post.ok) {
    _restoreSnapshots(world, snaps);
    return {
      ok: false,
      reason: post.blockedPasses.length > 0 ? 'blocks_pass_corridor' : 'traps_player',
      blockedPasses: post.blockedPasses,
      changedCount: 0,
      rolledBack: true,
    };
  }

  if (evac.moved.length > 0) _applyUnitMoves(evac.moved);

  if (game) {
    for (const c of changedTiles) {
      const mt = World.getTile(world, c.tx, c.ty, false);
      if (mt) _notifyTileMutation(game, c.tx, c.ty, mt);
    }
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.riversCarved = (Number(game.stats.riversCarved) || 0) + 1;
    game.stats.tilesTerraformed = (Number(game.stats.tilesTerraformed) || 0) + changedTiles.length;
    _unlockKeySafe(game, 'terraforming_edicts');

    try {
      Ecology.recordEcologicalEvent?.(game, {
        kind: 'custom_terraform',
        tx: cx,
        ty: cy,
        waterDelta: Math.min(20, Math.ceil(changedTiles.length * 1.1)),
        spiritDelta: Math.min(12, Math.ceil(changedTiles.length * 0.6)),
        disturbanceDelta: -4,
        suppressAwaken: true,
      });
    } catch (_) {}

    if (game.activeLayer === 'surface' && !opts.silent) {
      const px = cx * TILE_SIZE + 16;
      const py = cy * TILE_SIZE + 16;
      game.addScreenShake?.(6.0);
      game.audio?.play?.('terraforming_quake');
      game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: (rad + 1) * TILE_SIZE, life: 0.75, maxLife: 0.75, color: '#22d3ee' });
      game.spawnParticles?.(px, py, '#38bdf8', 24);
      game.spawnFloat?.(px, py - 24, `💧 引脉开河 · 凿成 ${changedTiles.length} 格灵河！`, '#7dd3fc');
    }
  }

  return {
    ok: true,
    op: 'carveSpiritRiver',
    tx: cx,
    ty: cy,
    radius: rad,
    changedCount: changedTiles.length,
    carvedCount: changedTiles.length,
    changedTiles,
  };
}

/**
 * 砸落 3×3 燃烧星舰坠骸：优先落在期望坐标附近的安全 3×3 区域（避开主殿/奇观/既有巨构且不截断四关），
 * 原子预留 3×3 `crash_wreck` 占位并将坠落坑及外圈 1 格烧灼为永久 `glassed_crater`！
 */
export function stampCrashWreck(gameOrWorld, tx, ty, opts = {}) {
  const game = _isGameObj(gameOrWorld) ? gameOrWorld : null;
  const world = _getSurfaceWorld(gameOrWorld);
  if (!world) return { ok: false, reason: 'no_surface_world' };

  const prefTx = _intCoord(Number(tx)) ?? ((_intCoord(world.spawnX) ?? 44) + 12);
  const prefTy = _intCoord(Number(ty)) ?? ((_intCoord(world.spawnY) ?? 44) - 10);
  const wreckId = (typeof opts.wreckId === 'string' && opts.wreckId)
    ? opts.wreckId
    : `wreck_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;

  const searchOpts = {
    clearRock: true,
    clearResources: true,
    allowWater: false,
    allowDestroyBuildings: false,
    palaceSafeRadius: opts.palaceSafeRadius ?? Math.max(PALACE_SAFE_RADIUS + 2, 7),
    searchRadius: opts.searchRadius ?? 14,
  };

  // 先尝试以 (prefTx-1, prefTy-1) 为锚点（令坠骸中心对齐目标格），不可用则螺旋寻优安全落点
  let res = reserveFootprint(world, wreckId, prefTx - 1, prefTy - 1, 3, 3, {
    ...searchOpts,
    game,
    kind: 'crash_wreck',
    ground: 'glassed_crater',
    solid: true,
  });

  if (!res.ok) {
    const maxR = searchOpts.searchRadius;
    outer: for (let r = 1; r <= maxR; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const attempt = reserveFootprint(world, wreckId, prefTx - 1 + dx, prefTy - 1 + dy, 3, 3, {
            ...searchOpts,
            game,
            kind: 'crash_wreck',
            ground: 'glassed_crater',
            solid: true,
          });
          if (attempt.ok) {
            res = attempt;
            break outer;
          }
        }
      }
    }
  }

  if (!res.ok) {
    return { ok: false, reason: res.reason || 'no_safe_wreck_site' };
  }

  // 外圈 1 格冲击灼痕（不毁建筑/主殿/水域/巨构/桥梁/关隘/农田）
  let scorchedCount = 0;
  for (let dy = -1; dy <= 3; dy++) {
    for (let dx = -1; dx <= 3; dx++) {
      if (dx >= 0 && dx < 3 && dy >= 0 && dy < 3) continue;
      const gx = res.anchorTx + dx;
      const gy = res.anchorTy + dy;
      if (isTileProtectedFromDestruction(world, gx, gy, { palaceSafeRadius: PALACE_SAFE_RADIUS })) continue;
      const t = World.getTile(world, gx, gy, true);
      if (!t || t.building || t.ruin || t.landmark || t.isBridge || t.isMountainPass || t.crop || t.tilled || World.hasReservedFootprint(t)) continue;
      if (t.ground === 'water' || t.ground === 'lava_moat' || t.ground === 'poison_moat' || t.ground === 'void_space') continue;
      if (World.hasMountainRock(t)) World.clearMountainRock(t);
      if (t.resource && !t.resource.vein) t.resource = null;
      t.ground = 'glassed_crater';
      t.terraformed = true;
      World.normalizeTerrainTile(t);
      World.markTileDirty(world, t);
      _notifyTileMutation(game, gx, gy, t);
      scorchedCount++;
    }
  }

  if (game && game.activeLayer === 'surface' && !opts.silent) {
    const px = (res.anchorTx + 1.5) * TILE_SIZE;
    const py = (res.anchorTy + 1.5) * TILE_SIZE;
    game.addScreenShake?.(12.0);
    game.audio?.play?.('drop_pod_boom');
    game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: 5 * TILE_SIZE, life: 1.0, maxLife: 1.0, color: '#f97316' });
    game.spawnParticles?.(px, py, '#fb923c', 36);
    game.spawnFloat?.(px, py - 32, '☄️ 敌舰坠毁 · 3×3 星舰坠骸砸落大陆！', '#fb923c');
  }

  return {
    ok: true,
    op: 'stampCrashWreck',
    wreckId,
    anchorTx: res.anchorTx,
    anchorTy: res.anchorTy,
    width: 3,
    height: 3,
    tiles: res.tiles,
    scorchedCount,
  };
}
