// 《灵枢纪元》第四境·山河有忆 — 支柱 III：灵工合道（山腹洞府共鸣工坊 + 洞府破境大典）
// ---------------------------------------------------------------------------------
// · getRoomState(world, tx, ty)：依据山顶覆岩 (overheadMountain)、四周山体隔音保温、
//   邻近晶脉 (crystal_seam)/水源/地脉共鸣炉 (resonance_furnace) 实时计算洞府共鸣度与增益
// · toggleFurnaceMode(game, tx, ty)：静默降扰动 ↔ 超频提速 +45%（升流域扰动）双态切换
// · startMountainAscension(game, discipleId)：门人于亲手凿出的山腹洞府开启破境大典，
//   结合洞府共鸣度大幅提升突破品质并永久赐予「山魂铭器」光环！
// ---------------------------------------------------------------------------------

import { ITEMS, TILE_SIZE } from './config.js';
import * as World from './world.js';
import * as Kinship from './kinship.js';
import * as Ecology from './ecology.js';

let _traditionsMod = null;
import('./traditions.js').then((m) => { _traditionsMod = m; }).catch(() => null);

export const FURNACE_MODES = Object.freeze({
  quiet: Object.freeze({
    id: 'quiet',
    name: '静默调和态',
    icon: '🕯️',
    speedMult: 1.0,
    disturbancePerSec: -0.45,
    desc: '低鸣稳炼，温和安抚所属流域山灵并缓慢涵养地脉灵气。',
  }),
  overclock: Object.freeze({
    id: 'overclock',
    name: '地脉超频态',
    icon: '🔥',
    speedMult: 1.45,
    disturbancePerSec: 1.8,
    desc: '强抽地脉灵压令冶炼提速 +45%（高共鸣洞府更有双倍精材暴击），但会显著升高所属流域扰动！',
  }),
});

const ENCLOSURE_BUILDING_IDS = new Set(['brick_wall', 'auto_door', 'pass_gatehouse']);
const CRYSTAL_RESOURCE_TYPES = new Set(['spirit_ore', 'crystal_vein', 'spirit_crystal']);

function _isCompletedFriendly(b, id = null) {
  if (!b || typeof b !== 'object') return false;
  if (id && b.id !== id) return false;
  if (b.blueprint || b.isBlueprint || b.hostile) return false;
  if (b.hp !== undefined && (!Number.isFinite(Number(b.hp)) || Number(b.hp) <= 0)) return false;
  return true;
}

function _isRock(tile) {
  if (!tile) return false;
  if (typeof World.hasMountainRock === 'function') return !!World.hasMountainRock(tile);
  return !!(tile.rock || tile.resource?.isMountainRock);
}

function _unlockKeySafe(game, key) {
  if (!game || !key) return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes(key)) game.unlockedSystems.push(key);
}

/**
 * 实时计算指定坐标的山腹洞府共鸣评分与物理/灵能增益（O(1) 9×9 有界邻域扫描，可高频安全调用）：
 * 依据：
 * 1. 山顶覆岩 (overheadMountain / cave_stone) 确定洞厅基底；
 * 2. 周围山体/石墙包围度提供隔音降扰 (acousticShield) 与恒温庇护 (thermalStable)；
 * 3. 邻近晶脉 (crystal_seam / spirit_ore)、暗泉/水域、地脉共鸣炉、功德碑/警世灵钟共同汇聚洞府共鸣评分 (0..100)。
 */
export function getRoomState(world, tx, ty) {
  const empty = {
    tx: Math.floor(Number(tx) || 0),
    ty: Math.floor(Number(ty) || 0),
    isCaveRoom: false,
    overheadMountain: false,
    caveFloorCount: 0,
    enclosureRatio: 0,
    crystalCount: 0,
    waterCount: 0,
    furnaceCount: 0,
    overclockFurnaces: 0,
    quietFurnaces: 0,
    serenityCount: 0,
    score: 0,
    tier: 'surface',
    tierName: '露天旷野',
    tierColor: '#94a3b8',
    thermalStable: false,
    ambientTemp: null,
    acousticShield: 0,
    factorySpeedMult: 1.0,
    cultivationMult: 1.0,
    ascensionQualityBonus: 0,
    basinId: 'south',
    summary: '露天平地，无山腹洞府共鸣加成。',
  };
  if (!world) return empty;
  const cx = Math.floor(Number(tx));
  const cy = Math.floor(Number(ty));
  if (!Number.isFinite(cx) || !Number.isFinite(cy)) return empty;

  const center = World.getTile(world, cx, cy, false);
  if (!center) return empty;

  const isOverhead = Boolean(center.overheadMountain || center.ground === 'cave_stone');
  const radius = 4;
  let caveFloorCount = 0;
  let enclosureWalls = 0;
  let ringSampleCount = 0;
  let crystalCount = 0;
  let waterCount = 0;
  let furnaceCount = 0;
  let overclockFurnaces = 0;
  let quietFurnaces = 0;
  let serenityCount = 0;

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const nt = World.getTile(world, cx + dx, cy + dy, false);
      if (!nt) continue;
      const cheb = Math.max(Math.abs(dx), Math.abs(dy));
      const rock = _isRock(nt);

      if (!rock && (nt.overheadMountain || nt.ground === 'cave_stone')) {
        caveFloorCount += 1;
      }

      // 外圈 (cheb 2..4) 与相邻山壁共同决定隔音保温包围度
      if (cheb >= 1 && cheb <= 3) {
        ringSampleCount += 1;
        if (rock || (nt.building && ENCLOSURE_BUILDING_IDS.has(nt.building.id) && !nt.building.blueprint)) {
          enclosureWalls += 1;
        }
      }

      // 晶脉共鸣源：山岩内嵌 crystal_seam 或显露灵晶矿脉
      if (
        (rock && nt.rock?.type === 'crystal_seam') ||
        (nt.resource && CRYSTAL_RESOURCE_TYPES.has(nt.resource.type))
      ) {
        crystalCount += 1;
      }

      // 暗泉 / 水脉冷却与灵气循环（原生兼容 entities.js 挖出的 subterraneanSpring！）
      if (
        nt.ground === 'water' ||
        nt.subterraneanSpring ||
        nt.caveSpring ||
        (_isCompletedFriendly(nt.building, 'sprinkler'))
      ) {
        waterCount += 1;
      }

      // 共鸣工坊炉群与静心设施
      if (_isCompletedFriendly(nt.building, 'resonance_furnace')) {
        furnaceCount += 1;
        if (nt.building.furnaceMode === 'overclock') overclockFurnaces += 1;
        else quietFurnaces += 1;
      } else if (_isCompletedFriendly(nt.building, 'memorial_stele') || _isCompletedFriendly(nt.building, 'warning_bell')) {
        serenityCount += 1;
      }
    }
  }

  const enclosureRatio = ringSampleCount > 0 ? Math.min(1, enclosureWalls / ringSampleCount) : 0;

  // 共鸣评分公式 (0..100)
  const baseCoverScore = isOverhead ? 28 : (caveFloorCount >= 3 ? 10 : 0);
  const enclosureScore = Math.round(Math.min(1, enclosureRatio * 1.55) * 24);
  const crystalScore = Math.min(24, crystalCount * 8);
  const waterScore = Math.min(12, waterCount * 4);
  const furnaceScore = Math.min(12, furnaceCount * 6);
  const serenityScore = Math.min(8, serenityCount * 4);
  const score = Math.max(0, Math.min(100, baseCoverScore + enclosureScore + crystalScore + waterScore + furnaceScore + serenityScore));

  const isCaveRoom = Boolean(isOverhead && score >= 25);
  let tier = 'surface';
  let tierName = '露天旷野';
  let tierColor = '#94a3b8';
  if (isOverhead && score >= 78) {
    tier = 'grotto_heaven';
    tierName = '太古洞天福地';
    tierColor = '#38f9d7';
  } else if (isOverhead && score >= 52) {
    tier = 'resonance_hall';
    tierName = '山腹共鸣洞府';
    tierColor = '#7dd3fc';
  } else if (isOverhead && score >= 25) {
    tier = 'carved_cavern';
    tierName = '初辟山腹洞厅';
    tierColor = '#fde68a';
  }

  const thermalStable = Boolean(isOverhead && enclosureRatio >= 0.18);
  const acousticShield = Number((isOverhead ? Math.min(0.65, 0.18 + enclosureRatio * 0.48) : 0).toFixed(2));
  const factorySpeedMult = Number((1 + (isOverhead ? (score / 100) * 0.35 : (crystalCount > 0 ? 0.05 : 0))).toFixed(3));
  const cultivationMult = Number((1 + (isOverhead ? (score / 100) * 0.50 : 0)).toFixed(3));
  const ascensionQualityBonus = Math.round(score * 0.6);
  const basinId = Ecology.getBasinIdForCoords(world, cx, cy);

  const summary = isCaveRoom
    ? `${tierName}（共鸣 ${score}/100）：产线 +${Math.round((factorySpeedMult - 1) * 100)}% · 修炼 +${Math.round((cultivationMult - 1) * 100)}% · 隔音降扰 ${Math.round(acousticShield * 100)}%${thermalStable ? ' · 恒温20℃' : ''}`
    : (crystalCount > 0
      ? `临近晶脉（共鸣 ${score}/100），若掏山成洞厅可激活完整洞府共鸣！`
      : '露天平地：掏穿山岩辟出洞厅后，可获恒温、隔音与洞府共鸣加速！');

  return {
    tx: cx,
    ty: cy,
    isCaveRoom,
    overheadMountain: isOverhead,
    caveFloorCount,
    enclosureRatio: Number(enclosureRatio.toFixed(2)),
    crystalCount,
    waterCount,
    furnaceCount,
    overclockFurnaces,
    quietFurnaces,
    serenityCount,
    score,
    tier,
    tierName,
    tierColor,
    thermalStable,
    ambientTemp: thermalStable ? 20 : null,
    acousticShield,
    factorySpeedMult,
    cultivationMult,
    ascensionQualityBonus,
    basinId,
    summary,
  };
}

/** 扫描表世界全部已竣工的地脉共鸣炉（供 [B] 工坊面板与调试工具一键展示和切换模式） */
export function findResonanceFurnaces(world) {
  const list = [];
  if (!world || typeof World.forEachBuildingTile !== 'function') return list;
  World.forEachBuildingTile(world, (tile) => {
    const b = tile?.building;
    if (!_isCompletedFriendly(b, 'resonance_furnace')) return;
    const mode = b.furnaceMode === 'overclock' ? 'overclock' : 'quiet';
    const room = getRoomState(world, tile.x, tile.y);
    list.push({
      tx: tile.x,
      ty: tile.y,
      mode,
      modeDef: FURNACE_MODES[mode],
      opStatus: b.opStatus || 'idle',
      room,
    });
  });
  list.sort((a, b) => (b.room.score - a.room.score) || (a.tx - b.tx));
  return list;
}

/** 查询指定坐标的山腹洞府修炼倍率（可供门人打坐、突破与实战修为结算直接消费，非洞府返回 1.0） */
export function getCaveCultivationMult(world, xOrTx, yOrTy, isPixel = true) {
  if (!world) return 1.0;
  const rawX = Number(xOrTx);
  const rawY = Number(yOrTy);
  if (!Number.isFinite(rawX) || !Number.isFinite(rawY)) return 1.0;
  const tx = isPixel ? Math.floor(rawX / TILE_SIZE) : Math.floor(rawX);
  const ty = isPixel ? Math.floor(rawY / TILE_SIZE) : Math.floor(rawY);
  const room = getRoomState(world, tx, ty);
  if (!room.isCaveRoom) return 1.0;
  return (Number.isFinite(room.cultivationMult) && room.cultivationMult > 0) ? room.cultivationMult : 1.0;
}

function _isTileWalkableFloor(world, tx, ty) {
  const t = World.getTile(world, tx, ty, false);
  if (!t || _isRock(t)) return false;
  if (typeof World.isTileBlocked === 'function' && World.isTileBlocked(world, tx, ty, false, false)) return false;
  return true;
}

function _hasNearbyWalkableFloor(world, tx, ty, radius = 2) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (_isTileWalkableFloor(world, tx + dx, ty + dy)) return true;
    }
  }
  return false;
}

/** 搜寻宗门当前共鸣度最高的山腹洞府坐标（用于洞府破境大典自动选址，优先选有可达可走落脚格的洞厅） */
export function findBestCaveSanctuary(world) {
  if (!world) return null;
  let best = null;
  let bestHasFloor = false;
  let bestSelfWalkable = false;
  const checkTile = (t) => {
    if (!t || _isRock(t)) return;
    if (!t.overheadMountain && t.ground !== 'cave_stone') return;
    const room = getRoomState(world, t.x, t.y);
    if (!room.isCaveRoom) return;
    const hasFloor = _hasNearbyWalkableFloor(world, t.x, t.y, 2);
    const selfWalkable = _isTileWalkableFloor(world, t.x, t.y);
    if (
      !best ||
      (hasFloor && !bestHasFloor) ||
      (hasFloor === bestHasFloor && room.score > best.score) ||
      (hasFloor === bestHasFloor && room.score === best.score && selfWalkable && !bestSelfWalkable)
    ) {
      best = room;
      bestHasFloor = hasFloor;
      bestSelfWalkable = selfWalkable;
    }
  };
  // 优先检查已建共鸣炉、灵疗玉床、功德碑等洞府建筑所在格
  if (typeof World.forEachBuildingTile === 'function') {
    World.forEachBuildingTile(world, checkTile);
  }
  if (best && bestHasFloor && best.score >= 52) return best;
  if (typeof World.forEachLoadedTile === 'function') {
    World.forEachLoadedTile(world, checkTile);
  }
  return best;
}

/**
 * 切换指定坐标【地脉共鸣炉】的运行模式：
 * - 'quiet'（静默调和态）：1.0× 基础速度，温和安抚流域山灵；
 * - 'overclock'（地脉超频态）：+45% 提速（1.45×）且高共鸣洞府持续超频产双倍精材，但升高流域扰动！
 * 切换时立即按原模式结算该炉已累积的运行生态账，杜绝反复切换白嫖降扰或逃避超频扰动。
 */
export function toggleFurnaceMode(game, tx, ty, forceMode = null) {
  if (!game || !game.worlds?.surface) {
    return { ok: false, reason: 'no_world' };
  }
  const world = game.worlds.surface;
  const ix = Math.floor(Number(tx));
  const iy = Math.floor(Number(ty));
  if (!Number.isFinite(ix) || !Number.isFinite(iy)) {
    return { ok: false, reason: 'invalid_coords' };
  }
  const tile = World.getTile(world, ix, iy, false);
  if (!tile || !_isCompletedFriendly(tile.building, 'resonance_furnace')) {
    return { ok: false, reason: 'not_resonance_furnace' };
  }

  const b = tile.building;
  const cur = b.furnaceMode === 'overclock' ? 'overclock' : 'quiet';
  const next = (forceMode === 'quiet' || forceMode === 'overclock')
    ? forceMode
    : (cur === 'overclock' ? 'quiet' : 'overclock');

  const room = getRoomState(world, ix, iy);
  // 切态前先按真实运行累计量结清上一模式残留的亚秒级生态账（绝不因空闲切态凭空发免费安抚，也绝不吞掉已跑的超频扰动！）
  if (cur !== next) {
    if (cur === 'overclock' && Number.isFinite(b._ecoOverclockAccum) && b._ecoOverclockAccum > 0.01) {
      const span = b._ecoOverclockAccum;
      b._ecoOverclockAccum = 0;
      Ecology.recordEcologicalEvent(game, {
        kind: 'furnace_overclock',
        tx: ix,
        ty: iy,
        amount: Math.max(0.05, span * (1 - (room.acousticShield || 0))),
      });
    } else if (cur === 'quiet' && Number.isFinite(b._ecoQuietAccum) && b._ecoQuietAccum > 0.01) {
      const span = b._ecoQuietAccum;
      b._ecoQuietAccum = 0;
      Ecology.recordEcologicalEvent(game, {
        kind: 'furnace_quiet',
        tx: ix,
        ty: iy,
        amount: span,
      });
    }
  }

  b.furnaceMode = next;
  World.markTileDirty(world, tile);
  _unlockKeySafe(game, 'resonance_industry');

  const modeDef = FURNACE_MODES[next];
  game.audio?.play?.('click');
  game.toast?.(
    `${modeDef.icon} 地脉共鸣炉(${ix},${iy})切换为【${modeDef.name}】（速率 ${Math.round(modeDef.speedMult * 100)}% · 洞府共鸣 ${room.score}）`,
    next === 'overclock' ? 'warn' : 'good'
  );
  if (game.activeLayer === 'surface') {
    game.spawnFloat?.(ix * TILE_SIZE + 16, iy * TILE_SIZE - 8, `${modeDef.icon} ${modeDef.name}`, next === 'overclock' ? '#fb923c' : '#38f9d7');
  }

  return {
    ok: true,
    tx: ix,
    ty: iy,
    mode: next,
    changed: cur !== next,
    modeDef,
    speedMult: modeDef.speedMult,
    disturbancePerSec: modeDef.disturbancePerSec,
    room,
  };
}

/**
 * 在亲手凿出的山腹洞府中为门人开启【洞府破境大典】：
 * 结合洞府共鸣度、流域灵气与破境阵芯，大幅提升突破品质并赐予永久「山魂铭器」光环！
 * 严格经 World.findReachableSpawn 落位炉旁可走空地（绝不将门人传送入实体共鸣炉或封闭山岩；无解则零损耗中止！）。
 */
export function startMountainAscension(game, discipleId = null, opts = null) {
  if (!game || !game.worlds?.surface) {
    return { ok: false, reason: 'no_world', message: '表世界未就绪。' };
  }
  const world = game.worlds.surface;
  const disciples = Array.isArray(game.disciples) ? game.disciples : [];
  const livingPermanent = disciples.filter((d) => d && d.hp > 0 && !d.dead && !d._isAllyReinforcement);
  if (livingPermanent.length === 0) {
    const message = '宗门暂无可参与洞府破境大典的常驻门人！';
    game.toast?.(message, 'warn');
    return { ok: false, reason: 'no_disciple', message };
  }

  let disciple = null;
  if (discipleId !== null && discipleId !== undefined) {
    disciple = livingPermanent.find((d) => String(d.id) === String(discipleId) || d.name === discipleId) || null;
  } else {
    disciple = [...livingPermanent].sort((a, b) => (b.level || 1) - (a.level || 1))[0];
  }
  if (!disciple) {
    const message = '未找到指定的存活常驻门人（临时援军或已阵亡门人不可破境）！';
    game.toast?.(message, 'warn');
    return { ok: false, reason: 'disciple_not_found', message };
  }

  const today = Math.max(1, Math.floor(Number(game.day) || 1));
  if (disciple._lastAscensionDay === today && !opts?.force) {
    const message = `【${disciple.name}】今日已历山腹破境，须调息至明日方可再度悟道！`;
    game.toast?.(message, 'warn');
    return { ok: false, reason: 'daily_cooldown', message };
  }

  // 选址优先级：显式坐标 → 门人当前所处山腹洞厅 → 全宗最高共鸣度山腹洞府
  let room = null;
  if (Number.isFinite(Number(opts?.tx)) && Number.isFinite(Number(opts?.ty))) {
    const explicit = getRoomState(world, Number(opts.tx), Number(opts.ty));
    if (explicit.isCaveRoom) room = explicit;
  }
  if (!room && Number.isFinite(Number(disciple.x)) && Number.isFinite(Number(disciple.y))) {
    const curRoom = getRoomState(world, Math.floor(disciple.x / TILE_SIZE), Math.floor(disciple.y / TILE_SIZE));
    if (curRoom.isCaveRoom) room = curRoom;
  }
  if (!room) {
    room = findBestCaveSanctuary(world);
  }
  if (!room || !room.isCaveRoom) {
    const message = '尚未凿出有效的山腹洞府！请先采掘山岩开辟带山顶覆岩的洞厅，再行破境大典！';
    game.toast?.(message, 'warn');
    return { ok: false, reason: 'no_cave_sanctuary', message };
  }

  // 扣材与授环之前，先用 World.findReachableSpawn 严格求解炉旁可达可走落脚格（绝不把门人传进实体炉中，无可达格直接零损中止！）
  const spawnTx = Number.isFinite(Number(world.spawnX)) ? Math.floor(Number(world.spawnX)) : 44;
  const spawnTy = Number.isFinite(Number(world.spawnY)) ? Math.floor(Number(world.spawnY)) : 44;
  const dTx = Number.isFinite(Number(disciple.x)) ? Math.floor(Number(disciple.x) / TILE_SIZE) : spawnTx;
  const dTy = Number.isFinite(Number(disciple.y)) ? Math.floor(Number(disciple.y) / TILE_SIZE) : spawnTy;
  const reachOrigin = Math.hypot(room.tx - dTx, room.ty - dTy) <= 40
    ? { tx: dTx, ty: dTy }
    : { tx: spawnTx, ty: spawnTy };

  let standSpot = null;
  if (typeof World.findReachableSpawn === 'function') {
    standSpot = World.findReachableSpawn(world, {
      origin: { tx: room.tx, ty: room.ty },
      reachTarget: reachOrigin,
      target: { tx: room.tx, ty: room.ty },
      minTiles: 0,
      maxTiles: 4,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: false,
      maxSearchNodes: 8192,
    });
  }
  if (!standSpot || !_isTileWalkableFloor(world, standSpot.tx, standSpot.ty)) {
    const message = '洞府共鸣炉旁无可达落脚空地（请打通洞府通道并保留炉周至少 1 格空地）！';
    game.toast?.(message, 'warn');
    return { ok: false, reason: 'no_reachable_stand_tile', message, room };
  }

  // 消耗破境催化灵材（优先消耗 1 枚 resonance_core 获得极品加持，否则消耗 1 颗 spirit_stone；无敌/免耗除外）
  let usedCatalyst = 'none';
  if (!opts?.free && !game._devGodMode) {
    const hasCore = Math.floor(Number(game.inv?.resonance_core) || 0) >= 1;
    const hasStone = Math.floor(Number(game.inv?.spirit_stone) || 0) >= 1;
    if (hasCore) {
      game.inv.resonance_core -= 1;
      usedCatalyst = 'resonance_core';
    } else if (hasStone) {
      game.inv.spirit_stone -= 1;
      usedCatalyst = 'spirit_stone';
    } else {
      const coreName = ITEMS.resonance_core?.name || '共鸣阵芯';
      const stoneName = ITEMS.spirit_stone?.name || '纯化灵石';
      const message = `开启洞府破境大典需消耗【${coreName}】×1 或【${stoneName}】×1！`;
      game.toast?.(message, 'warn');
      return { ok: false, reason: 'missing_catalyst', message };
    }
  } else {
    usedCatalyst = 'resonance_core';
  }

  // 综合计算破境品质（洞府共鸣 + 流域灵气 + 生态共鸣加成 + 催化阵芯）
  const basin = Ecology.getBasinState(game, room.basinId);
  const ecoMods = Ecology.getEcologyModifiers(game);
  const catalystBonus = usedCatalyst === 'resonance_core' ? 18 : 6;
  const spiritBonus = Math.round(((basin?.spiritualEnergy ?? 50) - 40) * 0.25);
  const quality = Math.max(20, Math.min(100, Math.round(room.score * 0.72 + catalystBonus + spiritBonus + (ecoMods.resonanceBonus || 0))));

  let tier = 'standard';
  let title = '山魂铭器·初凝';
  let atkMult = 1.12;
  let maxHpBonus = 28;
  let baseXpGain = 95;
  if (quality >= 80) {
    tier = 'supreme';
    title = '山魂铭器·太古天成';
    atkMult = 1.25;
    maxHpBonus = 65;
    baseXpGain = 210;
  } else if (quality >= 55) {
    tier = 'high';
    title = '山魂铭器·地脉凝华';
    atkMult = 1.18;
    maxHpBonus = 44;
    baseXpGain = 145;
  }
  const cultMult = (Number.isFinite(room.cultivationMult) && room.cultivationMult > 0) ? room.cultivationMult : 1.0;
  const xpGain = Math.round(baseXpGain * cultMult);

  // 幂等升级「山魂铭器」光环（仅补齐与旧档的差值，杜绝反复破境无限叠属性！）
  const prevBonusHp = Math.max(0, Number(disciple.mountainSoulAura?.maxHpBonus) || 0);
  const prevAtkMult = Math.max(1, Number(disciple.mountainSoulAura?.atkMult) || 1);
  const bestHpBonus = Math.max(prevBonusHp, maxHpBonus);
  const bestAtkMult = Math.max(prevAtkMult, atkMult);
  const deltaHp = bestHpBonus - prevBonusHp;
  if (deltaHp > 0) {
    disciple.maxHp = (Number(disciple.maxHp) || 100) + deltaHp;
    disciple.hp = Math.min(disciple.maxHp, (Number(disciple.hp) || disciple.maxHp) + deltaHp);
  }
  if (bestAtkMult > prevAtkMult && Number.isFinite(Number(disciple.dmg)) && disciple.dmg > 0) {
    disciple.dmg = Math.max(disciple.dmg, Math.round((disciple.dmg / prevAtkMult) * bestAtkMult));
  }

  disciple.mountainSoulAura = {
    tier: bestHpBonus > maxHpBonus ? disciple.mountainSoulAura.tier : tier,
    title: bestHpBonus > maxHpBonus ? disciple.mountainSoulAura.title : title,
    atkMult: bestAtkMult,
    maxHpBonus: bestHpBonus,
    roomScore: Math.max(room.score, Number(disciple.mountainSoulAura?.roomScore) || 0),
    basinId: room.basinId,
    location: { tx: standSpot.tx, ty: standSpot.ty },
    day: today,
  };
  disciple._lastAscensionDay = today;

  // 统一经权威成长曲线发放修为经验（含洞府修炼倍率加成）
  try {
    Kinship.grantDiscipleXp?.(disciple, xpGain, game);
  } catch (_) {}

  // 将门人引导至经 World.findReachableSpawn 验证的炉旁可走落脚格
  if (game.activeLayer === 'surface') {
    disciple.x = standSpot.x;
    disciple.y = standSpot.y;
    game.spawnParticles?.(disciple.x, disciple.y, '#38f9d7', 20);
    game.spawnFloat?.(disciple.x, disciple.y - 16, `✨ ${title}！`, '#fde68a');
  }

  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.mountainAscensions = (Number(game.stats.mountainAscensions) || 0) + 1;
  game.stats.caveAscensions = (Number(game.stats.caveAscensions) || 0) + 1;
  _unlockKeySafe(game, 'mountain_ascension');
  _unlockKeySafe(game, 'mountain_engineering');

  Ecology.recordEcologicalEvent(game, {
    kind: 'ascension_ceremony',
    tx: standSpot.tx,
    ty: standSpot.ty,
    basinId: room.basinId,
    amount: 1,
    suppressAwaken: true,
  });

  try {
    _traditionsMod?.unlockTraditionCandidate?.(game, 'tong_xue_meng');
    _traditionsMod?.recordSpatialMemory?.(game, {
      kind: 'mountain_ascension',
      encounterId: `asc_${disciple.id}_d${today}_${standSpot.tx}_${standSpot.ty}`,
      subjectId: disciple.id,
      passId: room.basinId,
      location: { tx: standSpot.tx, ty: standSpot.ty },
      intensity: quality,
      label: `${disciple.name}于${room.tierName}破境成【${title}】`,
    });
  } catch (_) {}

  try {
    Kinship.appendSectChronicle?.(game, {
      category: 'cultivation',
      icon: '🏔️',
      title: `洞府破境·${disciple.name}`,
      text: `${disciple.name}于亲手凿就的【${room.tierName}】（共鸣 ${room.score}）中破境功成，品质 ${quality}，得赐永久光环「${title}」！`,
    });
  } catch (_) {}

  game.audio?.play?.('gong');
  game.toast?.(`🏔️ 【${disciple.name}】在${room.tierName}破境大成（品质 ${quality}），获赐永久光环「${title}」！`, 'good');
  game.addLog?.(`🏔️ 洞府破境：${disciple.name}借${room.tierName}(共鸣${room.score})灵脉破境，得【${title}】！`, 'gold');

  return {
    ok: true,
    discipleId: disciple.id,
    discipleName: disciple.name,
    tier,
    title,
    quality,
    xpGain,
    cultivationMult: cultMult,
    usedCatalyst,
    aura: disciple.mountainSoulAura,
    room,
    location: { tx: standSpot.tx, ty: standSpot.ty },
    roomLocation: { tx: room.tx, ty: room.ty },
  };
}
