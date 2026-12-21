// 《灵枢纪元》工业物流与战术指令 Canvas2D 图层引擎 (js/logisticsOverlay.js)
// -----------------------------------------------------------------------------
// · 零全图额外扫描：图层关闭时 O(1) 立即返回；开启时仅遍历可见视口内已有建筑坐标集，不触发新区块生成
// · 零系统图标字符、零径向渐变、零像素回读，纯硬朗矢量像素绘制，稳保 120 FPS
// · 权威分路供电连线：实时读取 game.power.industryRatio / defenseRatio / formationRatio，彻底杜绝过期连线缓存
// · 传送带真实流向青玉箭头：严依 game.power.poweredIndustry（断电/低于 25% 门槛时彻底静止并示警）
// · 地图实态瓶颈徽标：优先读取 Factory.getMachineDiagnostics，兼容实时设备状态（缺电 / 堵料 / 缺料 / 缺矿）
// · 无人机物流航线锁点、宗门军械库脉冲供货线、征召/攻城五令战术线（集结 / 破门 / 集火 / 冲锋 / 撤退）
// -----------------------------------------------------------------------------

import { BUILDINGS, TILE_SIZE } from './config.js';
import { getTile, getBuildingSize } from './world.js';
import * as Factory from './factory.js';

const DIR_DX = [0, 1, 0, -1]; // 0:N, 1:E, 2:S, 3:W
const DIR_DY = [-1, 0, 1, 0];

const FORMATION_BUILDING_IDS = new Set([
  'spirit_pillar',
  'pass_gatehouse',
]);

const DEFENSE_POWER_BUILDING_IDS = new Set([
  'tesla_turret',
  'arrow_turret',
  'railcannon',
  'orbital_defense',
]);

const INDUSTRY_POWER_BUILDING_IDS = new Set([
  'drill',
  'furnace',
  'resonance_furnace',
  'assembler',
  'drone_hub',
  'belt',
  'splitter',
  'collector',
  'grand_warehouse',
  'warehouse_grand',
  'armory',
]);

const POWER_GEN_BUILDING_IDS = new Set([
  'wind_gen',
  'solar_bagua',
  'spirit_reactor',
  'wonder_taiji',
]);

const MACHINE_OUTPUT_BUILDING_IDS = new Set([
  'drill',
  'furnace',
  'resonance_furnace',
  'assembler',
]);

const ARMORY_MILITARY_ITEMS = new Set([
  'army_armor',
  'army_rifle',
  'siege_ram_crate',
  'siege_cannon_crate',
  'war_gear',
  'siege_kit',
  'ammo',
  'chip',
]);

const FACTORY_INSPECT_BUILDING_IDS = new Set([
  'drill',
  'furnace',
  'resonance_furnace',
  'assembler',
  'belt',
  'splitter',
  'collector',
  'grand_warehouse',
  'warehouse_grand',
  'drone_hub',
  'armory',
  'wind_gen',
  'solar_bagua',
  'spirit_reactor',
  'spirit_pillar',
  'pass_gatehouse',
  'tesla_turret',
]);

export const LOGISTICS_PALETTE = Object.freeze({
  plateBg: 'rgba(17, 22, 29, 0.90)',
  plateInner: '#0c1016',
  jade: '#38f9d7',
  jadeSoft: 'rgba(56, 249, 215, 0.72)',
  jadeDim: 'rgba(56, 249, 215, 0.28)',
  gold: '#e9c46a',
  copper: '#d4a652',
  goldSoft: 'rgba(233, 196, 106, 0.78)',
  crimson: '#ef4444',
  crimsonBright: '#ff4d6d',
  crimsonSoft: 'rgba(239, 68, 68, 0.82)',
  amber: '#f59e0b',
  amberSoft: 'rgba(245, 158, 11, 0.86)',
  violet: '#a78bfa',
  violetSoft: 'rgba(167, 139, 250, 0.86)',
  slate: '#94a3b8',
  slateSoft: 'rgba(148, 163, 184, 0.86)',
  frost: '#60a5fa',
  frostSoft: 'rgba(96, 165, 250, 0.85)',
  white: '#f8fafc',
});

const BOTTLENECK_META = Object.freeze({
  no_power: { label: '缺电', color: LOGISTICS_PALETTE.crimson, icon: 'bolt' },
  blocked:  { label: '堵料', color: LOGISTICS_PALETTE.amber,   icon: 'block' },
  no_vein:  { label: '缺矿', color: LOGISTICS_PALETTE.violet,  icon: 'vein' },
  no_input: { label: '缺料', color: LOGISTICS_PALETTE.slate,   icon: 'empty' },
});

function _normDir(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return 1;
  return ((Math.trunc(n) % 4) + 4) % 4;
}

function _isCompletedFriendlyBuilding(b) {
  if (!b || typeof b !== 'object') return false;
  if (b.blueprint || b.isBlueprint || b.hostile) return false;
  if (b.hp !== undefined && (!Number.isFinite(Number(b.hp)) || Number(b.hp) <= 0)) return false;
  return typeof b.id === 'string' && b.id.length > 0;
}

function _getFootprintCenterPx(tile) {
  const b = tile?.building;
  const defSize = b?.id ? getBuildingSize(b.id) : { w: 1, h: 1 };
  const bw = Number.isInteger(b?.bWidth ?? tile?.bWidth) && (b?.bWidth ?? tile?.bWidth) > 0
    ? (b?.bWidth ?? tile?.bWidth)
    : defSize.w;
  const bh = Number.isInteger(b?.bHeight ?? tile?.bHeight) && (b?.bHeight ?? tile?.bHeight) > 0
    ? (b?.bHeight ?? tile?.bHeight)
    : defSize.h;
  return {
    cx: (tile.x + bw * 0.5) * TILE_SIZE,
    cy: (tile.y + bh * 0.5) * TILE_SIZE,
    bw,
    bh,
  };
}

function _normalizeViewBounds(world, viewBounds) {
  let minTx = -64, maxTx = 128, minTy = -64, maxTy = 128;
  if (viewBounds && typeof viewBounds === 'object') {
    if (Number.isFinite(viewBounds.minTx) && Number.isFinite(viewBounds.maxTx) &&
        Number.isFinite(viewBounds.minTy) && Number.isFinite(viewBounds.maxTy)) {
      minTx = Math.floor(viewBounds.minTx);
      maxTx = Math.ceil(viewBounds.maxTx);
      minTy = Math.floor(viewBounds.minTy);
      maxTy = Math.ceil(viewBounds.maxTy);
    } else if (Number.isFinite(viewBounds.minX) && Number.isFinite(viewBounds.maxX) &&
               Number.isFinite(viewBounds.minY) && Number.isFinite(viewBounds.maxY)) {
      minTx = Math.floor(viewBounds.minX / TILE_SIZE);
      maxTx = Math.ceil(viewBounds.maxX / TILE_SIZE);
      minTy = Math.floor(viewBounds.minY / TILE_SIZE);
      maxTy = Math.ceil(viewBounds.maxY / TILE_SIZE);
    } else if (Number.isFinite(viewBounds.x) && Number.isFinite(viewBounds.y) &&
               Number.isFinite(viewBounds.width) && Number.isFinite(viewBounds.height)) {
      minTx = Math.floor(viewBounds.x / TILE_SIZE);
      maxTx = Math.ceil((viewBounds.x + viewBounds.width) / TILE_SIZE);
      minTy = Math.floor(viewBounds.y / TILE_SIZE);
      maxTy = Math.ceil((viewBounds.y + viewBounds.height) / TILE_SIZE);
    } else if (Number.isFinite(viewBounds.left) && Number.isFinite(viewBounds.right) &&
               Number.isFinite(viewBounds.top) && Number.isFinite(viewBounds.bottom)) {
      minTx = Math.floor(viewBounds.left / TILE_SIZE);
      maxTx = Math.ceil(viewBounds.right / TILE_SIZE);
      minTy = Math.floor(viewBounds.top / TILE_SIZE);
      maxTy = Math.ceil(viewBounds.bottom / TILE_SIZE);
    }
  } else if (world && !world.isInfinite) {
    minTx = 0;
    minTy = 0;
    maxTx = Math.max(0, (world.width || 44) - 1);
    maxTy = Math.max(0, (world.height || 30) - 1);
  }

  if (world && !world.isInfinite) {
    const w = Math.max(1, world.width || 1);
    const h = Math.max(1, world.height || 1);
    minTx = Math.max(0, minTx);
    minTy = Math.max(0, minTy);
    maxTx = Math.min(w - 1, maxTx);
    maxTy = Math.min(h - 1, maxTy);
  }

  return {
    minTx,
    maxTx,
    minTy,
    maxTy,
    minPx: minTx * TILE_SIZE,
    maxPx: (maxTx + 1) * TILE_SIZE,
    minPy: minTy * TILE_SIZE,
    maxPy: (maxTy + 1) * TILE_SIZE,
  };
}

function _isSegmentInBounds(x1, y1, x2, y2, bounds, padPx = 64) {
  const loX = bounds.minPx - padPx;
  const hiX = bounds.maxPx + padPx;
  const loY = bounds.minPy - padPx;
  const hiY = bounds.maxPy + padPx;
  if (Math.max(x1, x2) < loX || Math.min(x1, x2) > hiX) return false;
  if (Math.max(y1, y2) < loY || Math.min(y1, y2) > hiY) return false;
  return true;
}

function _isPointInBounds(x, y, bounds, padPx = 64) {
  return (
    x >= bounds.minPx - padPx &&
    x <= bounds.maxPx + padPx &&
    y >= bounds.minPy - padPx &&
    y <= bounds.maxPy + padPx
  );
}

/**
 * 判定工业物流图层是否处于开启状态（[F3] 开关或左下工厂检视卡激活时开启，关闭时 0 扫描）。
 */
export function isLogisticsOverlayActive(game) {
  if (!game || typeof game !== 'object') return false;
  if (game.logisticsOverlay === true || game.showLogisticsOverlay === true) return true;
  const hud = game.colonyHud || game.ui?.colonyHud || null;
  const hudState = hud?.state || hud?.getState?.() || game.hudState || null;
  if (hudState) {
    if (hudState.logisticsOverlay === true || hudState.showLogisticsOverlay === true) return true;
    const sel = hudState.selection || hudState.inspected || null;
    if (sel && (sel.kind === 'building' || sel.kind === 'machine' || sel.buildingId)) {
      const bId = sel.buildingId || sel.id || sel.tile?.building?.id || '';
      if (FACTORY_INSPECT_BUILDING_IDS.has(bId)) return true;
    }
  }
  return false;
}

/**
 * 权威读取分路供电状态：严格对齐 v3.5.0 单一 PowerSnapshot 门槛
 * - 工业分路 / 防御分路 / 杂项分路：gen > 0 && ratio >= 0.25
 * - 护山大阵 / 关楼护盾分路：gen > 0 && formationRatio >= 0.50
 */
export function getPowerBranchState(game, buildingId = '', buildingObj = null) {
  const p = game?.power && typeof game.power === 'object' ? game.power : {};
  const gen = Number(p.gen) || 0;
  const baseRatio = Number.isFinite(Number(p.ratio)) ? Number(p.ratio) : 0;
  const industryRatio = Number.isFinite(Number(p.industryRatio)) ? Number(p.industryRatio) : baseRatio;
  const defenseRatio = Number.isFinite(Number(p.defenseRatio)) ? Number(p.defenseRatio) : baseRatio;
  const formationRatio = Number.isFinite(Number(p.formationRatio)) ? Number(p.formationRatio) : defenseRatio;
  const otherRatio = Number.isFinite(Number(p.otherRatio)) ? Number(p.otherRatio) : baseRatio;

  const poweredIndustry = typeof p.poweredIndustry === 'boolean'
    ? p.poweredIndustry
    : (typeof Factory.canIndustrialRun === 'function'
      ? Boolean(Factory.canIndustrialRun(game))
      : (gen > 0 && industryRatio >= 0.25));

  const poweredDefense = typeof p.poweredDefense === 'boolean'
    ? p.poweredDefense
    : (gen > 0 && defenseRatio >= 0.25);

  const poweredFormation = typeof p.poweredFormation === 'boolean'
    ? p.poweredFormation
    : (gen > 0 && formationRatio >= 0.50);

  const poweredOther = typeof p.poweredOther === 'boolean'
    ? p.poweredOther
    : (gen > 0 && otherRatio >= 0.25);

  const bId = typeof buildingId === 'string' && buildingId
    ? buildingId
    : (typeof buildingObj?.id === 'string' ? buildingObj.id : '');
  const def = bId && Object.hasOwn(BUILDINGS, bId) ? BUILDINGS[bId] : null;

  let branch = 'industry';
  if (FORMATION_BUILDING_IDS.has(bId)) {
    branch = 'formation';
  } else if (DEFENSE_POWER_BUILDING_IDS.has(bId) || def?.cat === 'defense') {
    branch = 'defense';
  } else if (INDUSTRY_POWER_BUILDING_IDS.has(bId) || def?.isMachine || def?.cat === 'factory') {
    branch = 'industry';
  } else {
    branch = 'other';
  }

  let ratio = industryRatio;
  let threshold = 0.25;
  let powered = poweredIndustry;
  if (branch === 'formation') {
    ratio = formationRatio;
    threshold = 0.50;
    powered = poweredFormation;
  } else if (branch === 'defense') {
    ratio = defenseRatio;
    threshold = 0.25;
    powered = poweredDefense;
  } else if (branch === 'other') {
    ratio = otherRatio;
    threshold = 0.25;
    powered = poweredOther;
  }

  return {
    branch,
    ratio,
    threshold,
    powered: Boolean(powered),
    gen,
    poweredIndustry: Boolean(poweredIndustry),
    poweredDefense: Boolean(poweredDefense),
    poweredFormation: Boolean(poweredFormation),
    poweredOther: Boolean(poweredOther),
    industryRatio,
    defenseRatio,
    formationRatio,
    otherRatio,
  };
}

function _mapDiagCodeToBottleneck(rawCode) {
  if (typeof rawCode !== 'string' || !rawCode) return null;
  const code = rawCode.toLowerCase();
  if (code === 'no_power' || code === 'unpowered' || code === 'low_power' || code === 'brownout') {
    return 'no_power';
  }
  if (code === 'blocked' || code === 'jammed' || code === 'output_blocked' || code === 'full') {
    return 'blocked';
  }
  if (code === 'no_vein' || code === 'no_ore' || code === 'depleted') {
    return 'no_vein';
  }
  if (code === 'no_input' || code === 'starved' || code === 'waiting_input' || code === 'missing_input') {
    return 'no_input';
  }
  return null;
}

/**
 * 权威解析单台设备的实态瓶颈徽标（优先走 Factory.getMachineDiagnostics，自动回退实态字段）。
 * 返回 null（正常运作）或 'no_power' | 'blocked' | 'no_vein' | 'no_input'。
 */
export function resolveMachineBottleneck(game, world, tile) {
  const b = tile?.building;
  if (!_isCompletedFriendlyBuilding(b)) return null;
  const bId = b.id;
  // 传送带 / 分流器已通过红停箭头+阻停横杠直显断电，不叠文字徽标防长带刷屏
  if (bId === 'belt' || bId === 'splitter') return null;
  const def = Object.hasOwn(BUILDINGS, bId) ? BUILDINGS[bId] : null;
  if (!def) return null;

  // 1) 优先读取 Factory.getMachineDiagnostics（由 factory.js 权威输出）
  if (typeof Factory.getMachineDiagnostics === 'function') {
    try {
      const diag = Factory.getMachineDiagnostics(game, world, tile);
      if (diag && typeof diag === 'object') {
        const mapped = _mapDiagCodeToBottleneck(
          diag.bottleneck || diag.status || diag.code || diag.state || diag.opStatus
        );
        if (mapped) return mapped;
        if (diag.status === 'running' || diag.status === 'ok' || diag.ok === true) {
          return null;
        }
      }
    } catch (_) {
      // 回退至下方实态直读，绝不抛错打断渲染帧
    }
  }

  // 2) 实态直读：先核分路供电门槛
  const needsPower = Number(def.powerUse) > 0 ||
    bId === 'drill' || bId === 'furnace' || bId === 'resonance_furnace' ||
    bId === 'assembler' || bId === 'drone_hub';
  if (needsPower) {
    const pState = getPowerBranchState(game, bId, b);
    if (!pState.powered) return 'no_power';
  }

  const fromOp = _mapDiagCodeToBottleneck(b.opStatus);
  if (fromOp) return fromOp;

  // 3) 批次生产队列堵料与缺料实态
  const prod = b.production && typeof b.production === 'object' ? b.production : null;
  if (prod) {
    const blockedSec = Number(prod.blockedSeconds) || 0;
    if (blockedSec >= 1.0 && (prod.readyOutput || b.readyOutput)) {
      return 'blocked';
    }
    const hasQueue = Array.isArray(prod.queue) && prod.queue.length > 0;
    if (hasQueue && !prod.activeJob && !prod.readyOutput && !b.readyOutput) {
      return 'no_input';
    }
  }

  if (bId === 'drill' && typeof Factory.isValidDrillVein === 'function') {
    if (!Factory.isValidDrillVein(tile, world)) return 'no_vein';
  }

  return null;
}

// 遍历可见视口内建筑（优先走 world._buildingCoords 稀疏索引，零全图空草地扫描、零新区块生成！）
function _collectVisibleBuildings(world, bounds, padTiles = 2) {
  const list = [];
  if (!world) return list;

  const minX = bounds.minTx - padTiles;
  const maxX = bounds.maxTx + padTiles;
  const minY = bounds.minTy - padTiles;
  const maxY = bounds.maxTy + padTiles;
  const viewArea = Math.max(1, (maxX - minX + 1) * (maxY - minY + 1));

  if (world._buildingCoords instanceof Set && world._buildingCoords.size <= viewArea * 2) {
    for (const key of world._buildingCoords) {
      const comma = key.indexOf(',');
      if (comma <= 0) continue;
      const tx = Number(key.slice(0, comma));
      const ty = Number(key.slice(comma + 1));
      if (tx < minX || tx > maxX || ty < minY || ty > maxY) continue;
      const tile = getTile(world, tx, ty, false);
      if (tile?.building && _isCompletedFriendlyBuilding(tile.building)) {
        list.push(tile);
      }
    }
    return list;
  }

  // 兜底：严格限定在可见矩形内读取已加载格（create = false 绝不生块）
  const sMinX = world.isInfinite ? minX : Math.max(0, minX);
  const sMaxX = world.isInfinite ? maxX : Math.min((world.width || 1) - 1, maxX);
  const sMinY = world.isInfinite ? minY : Math.max(0, minY);
  const sMaxY = world.isInfinite ? maxY : Math.min((world.height || 1) - 1, maxY);

  for (let ty = sMinY; ty <= sMaxY; ty++) {
    for (let tx = sMinX; tx <= sMaxX; tx++) {
      const tile = getTile(world, tx, ty, false);
      if (tile?.building && _isCompletedFriendlyBuilding(tile.building)) {
        list.push(tile);
      }
    }
  }
  return list;
}

// =============================================================================
// 子图层 1：分路供电连线（严格实时读取分路比例，绝不复用过时 powered 布尔）
// =============================================================================
function _drawPowerBranchLines(ctx, game, world, bounds, elapsed, visibleBuildings) {
  const pSummary = getPowerBranchState(game);
  const rawLinks = [];

  if (Array.isArray(game?.powerLinks) && game.powerLinks.length > 0) {
    for (let i = 0; i < game.powerLinks.length; i++) {
      const lk = game.powerLinks[i];
      if (!lk) continue;
      const isTileCoord = !!lk.isTileCoord;
      const x1 = isTileCoord ? lk.x1 * TILE_SIZE + 16 : Number(lk.x1);
      const y1 = isTileCoord ? lk.y1 * TILE_SIZE + 16 : Number(lk.y1);
      const x2 = isTileCoord ? lk.x2 * TILE_SIZE + 16 : Number(lk.x2);
      const y2 = isTileCoord ? lk.y2 * TILE_SIZE + 16 : Number(lk.y2);
      if (!Number.isFinite(x1) || !Number.isFinite(y1) || !Number.isFinite(x2) || !Number.isFinite(y2)) continue;
      if (!_isSegmentInBounds(x1, y1, x2, y2, bounds, 96)) continue;

      let branch = typeof lk.circuit === 'string' && lk.circuit
        ? lk.circuit
        : (typeof lk.branch === 'string' && lk.branch ? lk.branch : null);
      let targetId = typeof lk.targetId === 'string' ? lk.targetId : '';
      if (!branch) {
        if (!targetId) {
          const ttx = Number.isFinite(lk.targetTx) ? Math.floor(lk.targetTx) : Math.floor(x2 / TILE_SIZE);
          const tty = Number.isFinite(lk.targetTy) ? Math.floor(lk.targetTy) : Math.floor(y2 / TILE_SIZE);
          const targetTile = getTile(world, ttx, tty, false);
          targetId = targetTile?.building?.id || targetTile?.buildingPartOf?.id || '';
        }
        branch = lk.isBackbone ? 'backbone' : getPowerBranchState(game, targetId).branch;
      }
      rawLinks.push({ x1, y1, x2, y2, branch, isBackbone: !!lk.isBackbone || branch === 'backbone' });
    }
  } else if (visibleBuildings.length > 0) {
    // 无缓存拓扑时，仅基于当前视口内 (+8 格边缘) 的发电机与用电建筑即时连线，零全图扫描
    const padded = _collectVisibleBuildings(world, bounds, 8);
    const gens = [];
    const users = [];
    for (let i = 0; i < padded.length; i++) {
      const tile = padded[i];
      const b = tile.building;
      const def = Object.hasOwn(BUILDINGS, b.id) ? BUILDINGS[b.id] : null;
      if (!def) continue;
      const { cx, cy } = _getFootprintCenterPx(tile);
      if (POWER_GEN_BUILDING_IDS.has(b.id) || Number(def.powerGen) > 0) {
        gens.push({ x: cx, y: cy, id: b.id });
      }
      if (Number(def.powerUse) > 0) {
        users.push({ x: cx, y: cy, id: b.id, branch: getPowerBranchState(game, b.id, b).branch });
      }
    }
    const maxDistSq = (15 * TILE_SIZE) * (15 * TILE_SIZE);
    for (let i = 0; i < users.length; i++) {
      const u = users[i];
      let best = null;
      let bestD = maxDistSq;
      for (let j = 0; j < gens.length; j++) {
        const g = gens[j];
        const d = (g.x - u.x) ** 2 + (g.y - u.y) ** 2;
        if (d > 1 && d < bestD) { bestD = d; best = g; }
      }
      if (best && _isSegmentInBounds(best.x, best.y, u.x, u.y, bounds, 96)) {
        rawLinks.push({ x1: best.x, y1: best.y, x2: u.x, y2: u.y, branch: u.branch, isBackbone: false });
      }
    }
    const backboneSq = (11 * TILE_SIZE) * (11 * TILE_SIZE);
    for (let i = 0; i < gens.length; i++) {
      for (let j = i + 1; j < gens.length; j++) {
        const d = (gens[i].x - gens[j].x) ** 2 + (gens[i].y - gens[j].y) ** 2;
        if (d < backboneSq && _isSegmentInBounds(gens[i].x, gens[i].y, gens[j].x, gens[j].y, bounds, 96)) {
          rawLinks.push({ x1: gens[i].x, y1: gens[i].y, x2: gens[j].x, y2: gens[j].y, branch: 'backbone', isBackbone: true });
        }
      }
    }
  }

  if (rawLinks.length === 0) return 0;

  ctx.save();
  ctx.lineCap = 'square';
  for (let i = 0; i < rawLinks.length; i++) {
    const lk = rawLinks[i];
    let powered = pSummary.gen > 0;
    let ratio = 1;
    if (lk.branch === 'industry') {
      powered = pSummary.poweredIndustry;
      ratio = pSummary.industryRatio;
    } else if (lk.branch === 'defense') {
      powered = pSummary.poweredDefense;
      ratio = pSummary.defenseRatio;
    } else if (lk.branch === 'formation') {
      powered = pSummary.poweredFormation;
      ratio = pSummary.formationRatio;
    } else if (lk.branch === 'other') {
      powered = pSummary.poweredOther;
      ratio = pSummary.otherRatio;
    }

    const mx = (lk.x1 + lk.x2) * 0.5;
    const my = (lk.y1 + lk.y2) * 0.5 + 6;

    if (!powered) {
      // 欠电/停电分路：红色断线虚线 + 中点断裂叉号，彻底静止不发假脉冲
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = 0;
      ctx.strokeStyle = LOGISTICS_PALETTE.crimsonSoft;
      ctx.lineWidth = lk.isBackbone ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(lk.x1, lk.y1);
      ctx.quadraticCurveTo(mx, my, lk.x2, lk.y2);
      ctx.stroke();

      // 中点断电「×」矢量记号
      const bx = Math.floor(0.25 * lk.x1 + 0.5 * mx + 0.25 * lk.x2);
      const by = Math.floor(0.25 * lk.y1 + 0.5 * my + 0.25 * lk.y2);
      ctx.setLineDash([]);
      ctx.fillStyle = LOGISTICS_PALETTE.plateBg;
      ctx.fillRect(bx - 4, by - 4, 8, 8);
      ctx.strokeStyle = LOGISTICS_PALETTE.crimson;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx - 2, by - 2);
      ctx.lineTo(bx + 2, by + 2);
      ctx.moveTo(bx + 2, by - 2);
      ctx.lineTo(bx - 2, by + 2);
      ctx.stroke();
    } else {
      // 通电分路：工业青玉、护山/防御/主干暖铜金 + 实速脉冲光珠
      const isWarm = lk.isBackbone || lk.branch === 'defense' || lk.branch === 'formation';
      const strokeCol = isWarm ? LOGISTICS_PALETTE.goldSoft : LOGISTICS_PALETTE.jadeSoft;
      const beadCol = isWarm ? LOGISTICS_PALETTE.gold : LOGISTICS_PALETTE.jade;

      ctx.setLineDash([]);
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lk.isBackbone ? 2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(lk.x1, lk.y1);
      ctx.quadraticCurveTo(mx, my, lk.x2, lk.y2);
      ctx.stroke();

      const speed = Math.max(0.30, Math.min(1.0, ratio)) * 0.85;
      const t = (elapsed * speed + i * 0.23) % 1;
      const inv = 1 - t;
      const px = Math.floor(inv * inv * lk.x1 + 2 * inv * t * mx + t * t * lk.x2);
      const py = Math.floor(inv * inv * lk.y1 + 2 * inv * t * my + t * t * lk.y2);
      ctx.fillStyle = LOGISTICS_PALETTE.white;
      ctx.fillRect(px - 1, py - 1, 3, 3);
      ctx.fillStyle = beadCol;
      ctx.fillRect(px - 2, py, 5, 1);
    }
  }
  ctx.restore();
  return rawLinks.length;
}

// =============================================================================
// 子图层 2：传送带真实流向青玉箭头 & 机器出口矢量指示
// =============================================================================
function _drawChevron(ctx, cx, cy, dir, size, color, lineWidth = 1.5) {
  const dx = DIR_DX[dir];
  const dy = DIR_DY[dir];
  const px = -dy;
  const py = dx;
  const tipX = cx + dx * size;
  const tipY = cy + dy * size;
  const backX = cx - dx * (size * 0.65);
  const backY = cy - dy * (size * 0.65);

  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(backX + px * size, backY + py * size);
  ctx.lineTo(tipX, tipY);
  ctx.lineTo(backX - px * size, backY - py * size);
  ctx.stroke();
}

function _drawBeltAndPortArrows(ctx, game, world, bounds, elapsed, visibleBuildings) {
  const { poweredIndustry, industryRatio } = getPowerBranchState(game, 'belt');
  // 断电时彻底静止（phase 冻结在 0.5），通电时按实际工业供电比流畅推进
  const speed = poweredIndustry ? Math.max(0.55, Math.min(1.0, industryRatio)) * 1.9 : 0;
  const phase = poweredIndustry ? ((elapsed * speed) % 1) : 0.5;
  let drawnCount = 0;

  ctx.save();
  ctx.lineCap = 'square';
  ctx.lineJoin = 'miter';

  for (let i = 0; i < visibleBuildings.length; i++) {
    const tile = visibleBuildings[i];
    const b = tile.building;
    const bId = b.id;

    if (bId === 'belt' || bId === 'splitter') {
      const dir = _normDir(b.dir);
      const dx = DIR_DX[dir];
      const dy = DIR_DY[dir];
      const cx = tile.x * TILE_SIZE + 16;
      const cy = tile.y * TILE_SIZE + 16;
      const hasItem = Boolean(tile.beltItem);

      if (poweredIndustry) {
        const shift = (phase - 0.5) * 10;
        const col = hasItem ? LOGISTICS_PALETTE.jade : LOGISTICS_PALETTE.jadeSoft;
        _drawChevron(ctx, cx + dx * shift, cy + dy * shift, dir, 4.5, col, hasItem ? 2 : 1.5);
        // 双级副箭头增强流向可读性
        const subShift = (((phase + 0.5) % 1) - 0.5) * 10;
        _drawChevron(ctx, cx + dx * subShift, cy + dy * subShift, dir, 3, LOGISTICS_PALETTE.jadeDim, 1.2);
      } else {
        // 断电静止态：哑红静态箭头 + 垂直停滞横杠
        _drawChevron(ctx, cx, cy, dir, 4, 'rgba(239, 68, 68, 0.72)', 1.5);
        const px = -dy;
        const py = dx;
        ctx.strokeStyle = LOGISTICS_PALETTE.crimson;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx + dx * 6 + px * 4, cy + dy * 6 + py * 4);
        ctx.lineTo(cx + dx * 6 - px * 4, cy + dy * 6 - py * 4);
        ctx.stroke();
      }

      if (bId === 'splitter') {
        const leftDir = (dir + 3) % 4;
        const rightDir = (dir + 1) % 4;
        const sideCol = poweredIndustry ? LOGISTICS_PALETTE.goldSoft : 'rgba(239, 68, 68, 0.52)';
        _drawChevron(ctx, cx + DIR_DX[leftDir] * 8, cy + DIR_DY[leftDir] * 8, leftDir, 2.8, sideCol, 1.2);
        _drawChevron(ctx, cx + DIR_DX[rightDir] * 8, cy + DIR_DY[rightDir] * 8, rightDir, 2.8, sideCol, 1.2);
      }
      drawnCount += 1;
      continue;
    }

    if (MACHINE_OUTPUT_BUILDING_IDS.has(bId)) {
      const dir = _normDir(b.dir);
      const dx = DIR_DX[dir];
      const dy = DIR_DY[dir];
      const { cx, cy, bw, bh } = _getFootprintCenterPx(tile);
      const edgeX = cx + dx * (bw * TILE_SIZE * 0.5 - 2);
      const edgeY = cy + dy * (bh * TILE_SIZE * 0.5 - 2);
      const px = -dy;
      const py = dx;

      // 机器出口三角端口标（直观辨识输出口朝向）
      ctx.fillStyle = poweredIndustry ? LOGISTICS_PALETTE.gold : LOGISTICS_PALETTE.crimson;
      ctx.beginPath();
      ctx.moveTo(edgeX + dx * 5, edgeY + dy * 5);
      ctx.lineTo(edgeX + px * 4, edgeY + py * 4);
      ctx.lineTo(edgeX - px * 4, edgeY - py * 4);
      ctx.closePath();
      ctx.fill();
      drawnCount += 1;
    }
  }

  ctx.restore();
  return drawnCount;
}

// =============================================================================
// 子图层 3：地图实态瓶颈徽标（缺电 / 堵料 / 缺料 / 缺矿，纯 Canvas 矢量零 Emoji）
// =============================================================================
function _drawBottleneckVectorIcon(ctx, iconType, x, y, color) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.3;
  if (iconType === 'bolt') {
    // 缺电：锐利闪电折线
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 1);
    ctx.lineTo(x + 2, y + 5);
    ctx.lineTo(x + 4.5, y + 5);
    ctx.lineTo(x + 3, y + 9);
    ctx.lineTo(x + 7, y + 4.5);
    ctx.lineTo(x + 4.5, y + 4.5);
    ctx.closePath();
    ctx.fill();
  } else if (iconType === 'block') {
    // 堵料：竖向挡板 + 撞停三角
    ctx.fillRect(x + 6, y + 1, 2, 8);
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 2);
    ctx.lineTo(x + 5, y + 5);
    ctx.lineTo(x + 1, y + 8);
    ctx.closePath();
    ctx.fill();
  } else if (iconType === 'vein') {
    // 缺矿：空心矿晶菱形 + 斜杠
    ctx.beginPath();
    ctx.moveTo(x + 4.5, y + 1);
    ctx.lineTo(x + 8, y + 5);
    ctx.lineTo(x + 4.5, y + 9);
    ctx.lineTo(x + 1, y + 5);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 9);
    ctx.lineTo(x + 8, y + 1);
    ctx.stroke();
  } else {
    // 缺料：虚空料框
    ctx.strokeRect(x + 1.5, y + 1.5, 6, 7);
    ctx.fillRect(x + 4, y + 3, 1.2, 3);
    ctx.fillRect(x + 4, y + 7, 1.2, 1.2);
  }
}

function _drawBottleneckBadges(ctx, game, world, bounds, elapsed, visibleBuildings) {
  let badgeCount = 0;
  const reducedFlash = Boolean(game?.a11y?.reducedFlash);
  const pulse = reducedFlash ? 0.92 : (0.78 + 0.22 * Math.sin(elapsed * 6.5));

  ctx.save();
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  for (let i = 0; i < visibleBuildings.length; i++) {
    const tile = visibleBuildings[i];
    const kind = resolveMachineBottleneck(game, world, tile);
    if (!kind) continue;
    const meta = BOTTLENECK_META[kind];
    if (!meta) continue;

    const { cx, cy, bh } = _getFootprintCenterPx(tile);
    const badgeW = 38;
    const badgeH = 14;
    const bx = Math.floor(cx - badgeW * 0.5);
    const by = Math.floor(cy - bh * TILE_SIZE * 0.5 - 12);

    ctx.globalAlpha = kind === 'no_power' || kind === 'blocked' ? pulse : 0.92;
    // 哑光玄石底板 + 1px 硬边金属框（0 圆角）
    ctx.fillStyle = LOGISTICS_PALETTE.plateBg;
    ctx.fillRect(bx, by, badgeW, badgeH);
    ctx.strokeStyle = meta.color;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, badgeW - 1, badgeH - 1);

    _drawBottleneckVectorIcon(ctx, meta.icon, bx + 3, by + 2, meta.color);
    ctx.fillStyle = meta.color;
    ctx.fillText(meta.label, bx + 14, by + 7.5);
    badgeCount += 1;
  }

  ctx.restore();
  return badgeCount;
}

// =============================================================================
// 子图层 4：无人机物流航线虚线与锁点
// =============================================================================
function _parseHubKey(hubKey) {
  if (typeof hubKey !== 'string') return null;
  const comma = hubKey.indexOf(',');
  if (comma <= 0) return null;
  const tx = Number(hubKey.slice(0, comma));
  const ty = Number(hubKey.slice(comma + 1));
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  return { tx, ty };
}

function _drawCornerLock(ctx, cx, cy, halfSize, color) {
  const x0 = Math.floor(cx - halfSize);
  const y0 = Math.floor(cy - halfSize);
  const x1 = Math.floor(cx + halfSize);
  const y1 = Math.floor(cy + halfSize);
  const arm = Math.max(3, Math.floor(halfSize * 0.45));

  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // 左上
  ctx.moveTo(x0, y0 + arm); ctx.lineTo(x0, y0); ctx.lineTo(x0 + arm, y0);
  // 右上
  ctx.moveTo(x1 - arm, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + arm);
  // 右下
  ctx.moveTo(x1, y1 - arm); ctx.lineTo(x1, y1); ctx.lineTo(x1 - arm, y1);
  // 左下
  ctx.moveTo(x0 + arm, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - arm);
  ctx.stroke();
}

function _drawDroneRoutes(ctx, game, bounds, elapsed) {
  if (game?.activeLayer && game.activeLayer !== 'surface') return 0;
  const drones = game?.logisticsDrones;
  if (!Array.isArray(drones) || drones.length === 0) return 0;

  const { poweredIndustry } = getPowerBranchState(game, 'drone_hub');
  let routeCount = 0;

  ctx.save();
  ctx.lineCap = 'square';

  for (let i = 0; i < drones.length; i++) {
    const dr = drones[i];
    if (!dr || !Number.isFinite(dr.x) || !Number.isFinite(dr.y)) continue;
    const dx = dr.x;
    const dy = dr.y;

    if (!poweredIndustry) {
      if (_isPointInBounds(dx, dy, bounds, 48)) {
        ctx.setLineDash([2, 2]);
        ctx.strokeStyle = LOGISTICS_PALETTE.crimson;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(Math.floor(dx - 8), Math.floor(dy - 8), 16, 16);
        routeCount += 1;
      }
      continue;
    }

    let targetX = null;
    let targetY = null;
    let isPickup = false;

    if (dr.state === 'to_pickup' && dr.targetTile && Number.isFinite(dr.targetTile.tx) && Number.isFinite(dr.targetTile.ty)) {
      targetX = dr.targetTile.tx * TILE_SIZE + 16;
      targetY = dr.targetTile.ty * TILE_SIZE + 16;
      isPickup = true;
    } else if (dr.state === 'to_dropoff' || dr.state === 'returning' || dr.state === 'delivering') {
      const dest = dr.dropoffTile || dr.destTile || dr.hubTile || _parseHubKey(dr.hubKey);
      if (dest && Number.isFinite(dest.tx) && Number.isFinite(dest.ty)) {
        targetX = dest.tx * TILE_SIZE + 16;
        targetY = dest.ty * TILE_SIZE + 16;
      } else if (Number.isFinite(dr.targetX) && Number.isFinite(dr.targetY)) {
        targetX = dr.targetX;
        targetY = dr.targetY;
      }
    }

    if (targetX === null || targetY === null) continue;
    if (!_isSegmentInBounds(dx, dy, targetX, targetY, bounds, 80)) continue;

    const isArmoryCargo = ARMORY_MILITARY_ITEMS.has(dr.carryItem);
    const lineCol = isPickup
      ? LOGISTICS_PALETTE.jadeSoft
      : (isArmoryCargo ? LOGISTICS_PALETTE.copper : LOGISTICS_PALETTE.goldSoft);

    ctx.setLineDash([4, 4]);
    ctx.lineDashOffset = -elapsed * 24;
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(dx, dy);
    ctx.lineTo(targetX, targetY);
    ctx.stroke();

    ctx.setLineDash([]);
    _drawCornerLock(ctx, targetX, targetY, isPickup ? 9 : 11, isPickup ? LOGISTICS_PALETTE.jade : LOGISTICS_PALETTE.gold);
    // 锁点中心像素十字
    ctx.fillStyle = isPickup ? LOGISTICS_PALETTE.jade : LOGISTICS_PALETTE.gold;
    ctx.fillRect(Math.floor(targetX - 1), Math.floor(targetY - 1), 3, 3);
    routeCount += 1;
  }

  ctx.restore();
  return routeCount;
}

// =============================================================================
// 子图层 5：宗门军械库供货脉冲线（军械装配机 / 仓库 / 传送带 → 军械库）
// =============================================================================
function _isMilitaryAssembler(b) {
  if (!b || b.id !== 'assembler') return false;
  if (b.production && Array.isArray(b.production.queue)) {
    for (let i = 0; i < b.production.queue.length; i++) {
      const rid = b.production.queue[i]?.recipeId;
      if (ARMORY_MILITARY_ITEMS.has(rid)) return true;
    }
  }
  if (b.production?.activeJob && ARMORY_MILITARY_ITEMS.has(b.production.activeJob.recipeId)) {
    return true;
  }
  if (typeof Factory.getAssemblerRecipe === 'function') {
    const rec = Factory.getAssemblerRecipe(b.recipeIdx || 0);
    if (rec && (ARMORY_MILITARY_ITEMS.has(rec.id) || ARMORY_MILITARY_ITEMS.has(rec.outItem))) {
      return true;
    }
  }
  return false;
}

function _drawArmorySupplyPulses(ctx, game, world, bounds, elapsed, visibleBuildings) {
  const armories = [];
  const suppliers = [];

  for (let i = 0; i < visibleBuildings.length; i++) {
    const tile = visibleBuildings[i];
    const b = tile.building;
    if (b.id === 'armory') {
      armories.push(tile);
    } else if (_isMilitaryAssembler(b) || b.id === 'drone_hub' || b.id === 'grand_warehouse' || b.id === 'warehouse_grand') {
      suppliers.push(tile);
    }
  }
  if (armories.length === 0) return 0;

  const { poweredIndustry } = getPowerBranchState(game, 'armory');
  const maxLinkDistSq = (18 * TILE_SIZE) * (18 * TILE_SIZE);
  let pulseCount = 0;

  ctx.save();
  ctx.lineCap = 'square';

  for (let i = 0; i < armories.length; i++) {
    const armTile = armories[i];
    const { cx: ax, cy: ay, bw, bh } = _getFootprintCenterPx(armTile);
    const x0 = armTile.x * TILE_SIZE;
    const y0 = armTile.y * TILE_SIZE;
    const wPx = bw * TILE_SIZE;
    const hPx = bh * TILE_SIZE;

    // 军械库占地四边硬朗铜金标框
    ctx.setLineDash([]);
    ctx.strokeStyle = LOGISTICS_PALETTE.copper;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0 + 1.5, y0 + 1.5, wPx - 3, hPx - 3);

    // 标记指向军械库八邻入口的传送带汇入点
    for (let dx = -1; dx <= bw; dx++) {
      for (let dy = -1; dy <= bh; dy++) {
        const inside = dx >= 0 && dx < bw && dy >= 0 && dy < bh;
        const corner = (dx < 0 || dx >= bw) && (dy < 0 || dy >= bh);
        if (inside || corner) continue;
        const nb = getTile(world, armTile.x + dx, armTile.y + dy, false);
        if (!nb?.building || nb.building.id !== 'belt' || nb.building.blueprint) continue;
        const bDir = _normDir(nb.building.dir);
        const destX = nb.x + DIR_DX[bDir];
        const destY = nb.y + DIR_DY[bDir];
        if (destX >= armTile.x && destX < armTile.x + bw && destY >= armTile.y && destY < armTile.y + bh) {
          const ex = (nb.x + 0.5 + DIR_DX[bDir] * 0.5) * TILE_SIZE;
          const ey = (nb.y + 0.5 + DIR_DY[bDir] * 0.5) * TILE_SIZE;
          ctx.fillStyle = poweredIndustry ? LOGISTICS_PALETTE.gold : LOGISTICS_PALETTE.crimson;
          ctx.fillRect(Math.floor(ex - 2), Math.floor(ey - 2), 5, 5);
        }
      }
    }

    // 军械装配机 / 物流港 → 军械库脉冲供货虚线
    for (let j = 0; j < suppliers.length; j++) {
      const supTile = suppliers[j];
      const { cx: sx, cy: sy } = _getFootprintCenterPx(supTile);
      const distSq = (sx - ax) ** 2 + (sy - ay) ** 2;
      if (distSq <= 1 || distSq > maxLinkDistSq) continue;
      if (!_isSegmentInBounds(sx, sy, ax, ay, bounds, 96)) continue;

      const mx = (sx + ax) * 0.5;
      const my = (sy + ay) * 0.5 - 10;

      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = poweredIndustry ? (-elapsed * 20) : 0;
      ctx.strokeStyle = poweredIndustry ? LOGISTICS_PALETTE.goldSoft : 'rgba(239, 68, 68, 0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(mx, my, ax, ay);
      ctx.stroke();

      if (poweredIndustry) {
        const t = (elapsed * 0.72 + j * 0.31) % 1;
        const inv = 1 - t;
        const px = Math.floor(inv * inv * sx + 2 * inv * t * mx + t * t * ax);
        const py = Math.floor(inv * inv * sy + 2 * inv * t * my + t * t * ay);
        ctx.setLineDash([]);
        ctx.fillStyle = LOGISTICS_PALETTE.gold;
        ctx.fillRect(px - 2, py - 2, 4, 4);
      }
      pulseCount += 1;
    }
  }

  ctx.restore();
  return pulseCount;
}

/**
 * 渲染工业物流与分路供电图层（在世界坐标系内调用，关闭时 O(1) 零开销跳过）。
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} game
 * @param {object} world
 * @param {object} viewBounds  支持 { minTx, maxTx, minTy, maxTy } 或像素边界，及可选 { force: true }
 * @param {number} elapsed     累计秒数
 * @returns {{ active: boolean, powerLinks: number, beltArrows: number, bottlenecks: number, droneRoutes: number, armoryPulses: number }}
 */
export function renderLogisticsOverlay(ctx, game, world, viewBounds, elapsed = 0) {
  if (!ctx || !game || !world) {
    return { active: false, powerLinks: 0, beltArrows: 0, bottlenecks: 0, droneRoutes: 0, armoryPulses: 0 };
  }
  const forced = Boolean(viewBounds && viewBounds.force === true);
  if (!forced && !isLogisticsOverlayActive(game)) {
    return { active: false, powerLinks: 0, beltArrows: 0, bottlenecks: 0, droneRoutes: 0, armoryPulses: 0 };
  }

  const safeElapsed = Number.isFinite(Number(elapsed)) ? Number(elapsed) : 0;
  const bounds = _normalizeViewBounds(world, viewBounds);
  const visibleBuildings = _collectVisibleBuildings(world, bounds, 2);

  const powerLinks = _drawPowerBranchLines(ctx, game, world, bounds, safeElapsed, visibleBuildings);
  const beltArrows = _drawBeltAndPortArrows(ctx, game, world, bounds, safeElapsed, visibleBuildings);
  const droneRoutes = _drawDroneRoutes(ctx, game, bounds, safeElapsed);
  const armoryPulses = _drawArmorySupplyPulses(ctx, game, world, bounds, safeElapsed, visibleBuildings);
  const bottlenecks = _drawBottleneckBadges(ctx, game, world, bounds, safeElapsed, visibleBuildings);

  return {
    active: true,
    powerLinks,
    beltArrows,
    bottlenecks,
    droneRoutes,
    armoryPulses,
  };
}

// =============================================================================
// 战术指令连线与目标框渲染（集结目标圈 / 破门目标红框 / 集火连线 / 冲锋 / 撤退）
// =============================================================================
function _collectActiveTacticalUnits(game) {
  const units = [];
  const seen = new Set();
  const activeLayer = game?.activeLayer || 'surface';
  const pushList = (arr, requireTamed = false) => {
    if (!Array.isArray(arr)) return;
    for (let i = 0; i < arr.length; i++) {
      const u = arr[i];
      if (!u || seen.has(u)) continue;
      if (Number(u.hp) <= 0 || !Number.isFinite(u.x) || !Number.isFinite(u.y)) continue;
      if (requireTamed && !u.tamed) continue;
      if (u.layer && u.layer !== activeLayer) continue;
      // 围城层仅绘制实际参战或带围城指令的单位；非围城层跳过被派往其他图层的单位
      if (activeLayer === 'siege' && u.inSiege === false) continue;
      seen.add(u);
      units.push(u);
    }
  };
  pushList(game?.disciples, false);
  pushList(game?.siegeUnits, false);
  pushList(game?.siegeEngines, false);
  pushList(game?.tamedBeasts, false);
  pushList(game?.beasts, true);
  return units;
}

function _resolveUnitTacticalOrder(game, world, u) {
  const activeLayer = game?.activeLayer || 'surface';
  // 1) 优先读取 v3.5.0 统一战术指令对象（siegeOrders.js 写入 u.tacticalOrder / u.siegeOrder / u.order）
  const ord = (u.tacticalOrder && typeof u.tacticalOrder === 'object')
    ? u.tacticalOrder
    : ((u.siegeOrder && typeof u.siegeOrder === 'object')
      ? u.siegeOrder
      : ((u.order && typeof u.order === 'object' && typeof u.order.kind === 'string') ? u.order : null));

  if (ord && typeof ord.kind === 'string') {
    const tgt = ord.target && typeof ord.target === 'object' ? ord.target : ord;
    if (tgt.layer && tgt.layer !== activeLayer) return null;

    if (ord.kind === 'attackBuilding' || ord.kind === 'breach') {
      const tx = Number.isFinite(tgt.tx) ? Math.floor(tgt.tx) : (Number.isFinite(tgt.x) ? Math.floor(tgt.x / TILE_SIZE) : null);
      const ty = Number.isFinite(tgt.ty) ? Math.floor(tgt.ty) : (Number.isFinite(tgt.y) ? Math.floor(tgt.y / TILE_SIZE) : null);
      if (tx === null || ty === null) return null;
      const tile = world ? getTile(world, tx, ty, false) : null;
      if (world && tile && !tile.building && !tile.buildingPartOf) return null;
      const bw = tile?.building?.bWidth ?? tile?.bWidth ?? 1;
      const bh = tile?.building?.bHeight ?? tile?.bHeight ?? 1;
      return {
        kind: 'breach',
        x: (tx + bw * 0.5) * TILE_SIZE,
        y: (ty + bh * 0.5) * TILE_SIZE,
        tx,
        ty,
        bw,
        bh,
        attackSpot: (ord.attackSpot && Number.isFinite(ord.attackSpot.x) && Number.isFinite(ord.attackSpot.y))
          ? ord.attackSpot : null,
      };
    }

    if (ord.kind === 'focus') {
      const ref = tgt.entity || tgt.enemy || u._focusEnemyRef || u._draftTargetRef || null;
      if (ref && Number(ref.hp) > 0 && Number.isFinite(ref.x) && Number.isFinite(ref.y)) {
        return { kind: 'focus', x: ref.x, y: ref.y, targetId: ref.id || `${Math.round(ref.x)},${Math.round(ref.y)}` };
      }
      if (Number.isFinite(tgt.tx) && Number.isFinite(tgt.ty)) {
        const tx = Math.floor(tgt.tx);
        const ty = Math.floor(tgt.ty);
        const tile = world ? getTile(world, tx, ty, false) : null;
        if (world && tile && !tile.building && !tile.buildingPartOf) return null;
        return { kind: 'focus', x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16, tx, ty, targetId: `b:${tx},${ty}` };
      }
      if (Number.isFinite(tgt.x) && Number.isFinite(tgt.y)) {
        return { kind: 'focus', x: tgt.x, y: tgt.y, targetId: `p:${Math.round(tgt.x)},${Math.round(tgt.y)}` };
      }
      return null;
    }

    if (ord.kind === 'rally' || ord.kind === 'charge' || ord.kind === 'retreat') {
      const x = Number.isFinite(tgt.x) ? tgt.x : (Number.isFinite(tgt.tx) ? tgt.tx * TILE_SIZE + 16 : null);
      const y = Number.isFinite(tgt.y) ? tgt.y : (Number.isFinite(tgt.ty) ? tgt.ty * TILE_SIZE + 16 : null);
      if (x === null || y === null) return null;
      return { kind: ord.kind, x, y };
    }
  }

  // 2) 兼容现有字段：u.focusBuilding / u.draftOrder / u.moveTarget
  if (u.focusBuilding && typeof u.focusBuilding === 'object') {
    const fb = u.focusBuilding;
    let tx = null;
    let ty = null;
    if (Number.isFinite(fb.tx) && Number.isFinite(fb.ty)) {
      tx = Math.floor(fb.tx);
      ty = Math.floor(fb.ty);
    } else if (Number.isFinite(fb.x) && Number.isFinite(fb.y)) {
      const isTileCoord = world && !world.isInfinite && Math.max(fb.x, fb.y) <= Math.max(world.width, world.height);
      tx = isTileCoord ? Math.floor(fb.x) : Math.floor(fb.x / TILE_SIZE);
      ty = isTileCoord ? Math.floor(fb.y) : Math.floor(fb.y / TILE_SIZE);
    }
    if (tx !== null && ty !== null) {
      const tile = world ? getTile(world, tx, ty, false) : null;
      if (!world || !tile || tile.building || tile.buildingPartOf) {
        return { kind: 'breach', x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16, tx, ty, bw: 1, bh: 1 };
      }
    }
  }

  if (u.draftOrder && typeof u.draftOrder === 'object') {
    const dOrd = u.draftOrder;
    if (dOrd.type === 'attack') {
      const tgt = u._draftTargetRef;
      if (tgt && Number(tgt.hp) > 0 && Number.isFinite(tgt.x) && Number.isFinite(tgt.y)) {
        return { kind: 'focus', x: tgt.x, y: tgt.y, targetId: tgt.id || `${Math.round(tgt.x)},${Math.round(tgt.y)}` };
      }
      if (Number.isFinite(dOrd.x) && Number.isFinite(dOrd.y)) {
        return { kind: 'focus', x: dOrd.x, y: dOrd.y, targetId: `d:${Math.round(dOrd.x)},${Math.round(dOrd.y)}` };
      }
    } else if (Number.isFinite(dOrd.x) && Number.isFinite(dOrd.y)) {
      return { kind: 'rally', x: dOrd.x, y: dOrd.y };
    }
  }

  if (u.moveTarget && Number.isFinite(u.moveTarget.x) && Number.isFinite(u.moveTarget.y)) {
    if (u.selected || u.drafted || activeLayer === 'siege') {
      return { kind: 'rally', x: u.moveTarget.x, y: u.moveTarget.y };
    }
  }

  return null;
}

function _drawCompactTag(ctx, cx, cy, label, color) {
  const w = Math.max(26, label.length * 10 + 8);
  const h = 13;
  const x = Math.floor(cx - w * 0.5);
  const y = Math.floor(cy - h * 0.5);
  ctx.fillStyle = LOGISTICS_PALETTE.plateBg;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, Math.floor(cx), y + 7);
}

/**
 * 绘制征召门人、攻城冲车、破城火炮与参战灵兽的战术指令线与目标标记：
 * - 集结（rally）：青玉虚线 + 同心集结目标圈
 * - 破门（breach / attackBuilding）：猩红虚线 + 破门目标红框与金准星 + 攻击站位点
 * - 集火（focus）：炽红/橙红连线 + 四角锁定框
 * - 冲锋（charge）：暖铜金推进虚线 + 箭头
 * - 撤退（retreat）：霜蓝撤退虚线 + 安全集结圈
 */
export function renderTacticalOrderLines(ctx, game, viewBounds, elapsed = 0) {
  if (!ctx || !game) {
    return { lines: 0, rallyMarkers: 0, breachMarkers: 0, focusMarkers: 0, retreatMarkers: 0 };
  }

  const world = game.getCurrentWorld?.() || game.worlds?.[game.activeLayer || 'surface'] || null;
  const units = _collectActiveTacticalUnits(game);
  if (units.length === 0) {
    return { lines: 0, rallyMarkers: 0, breachMarkers: 0, focusMarkers: 0, retreatMarkers: 0 };
  }

  const safeElapsed = Number.isFinite(Number(elapsed)) ? Number(elapsed) : 0;
  const bounds = _normalizeViewBounds(world, viewBounds);
  const reducedFlash = Boolean(game?.a11y?.reducedFlash);
  const pulse = reducedFlash ? 0.86 : (0.62 + 0.38 * Math.sin(safeElapsed * 7.5));

  const rallyTargets = new Map();
  const breachTargets = new Map();
  const focusTargets = new Map();
  const retreatTargets = new Map();
  let linesDrawn = 0;

  ctx.save();
  ctx.lineCap = 'square';
  ctx.font = 'bold 9px "Microsoft YaHei", "PingFang SC", sans-serif';

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const order = _resolveUnitTacticalOrder(game, world, u);
    if (!order) continue;

    const emphasized = Boolean(u.selected || u.drafted || u.isSiegeEngine || u.role === 'siege_ram' || u.role === 'siege_cannon');
    const ux = u.x;
    const uy = u.y + 4;
    if (!_isSegmentInBounds(ux, uy, order.x, order.y, bounds, 96)) continue;

    if (order.kind === 'breach') {
      ctx.strokeStyle = emphasized ? 'rgba(255, 77, 109, 0.88)' : 'rgba(239, 68, 68, 0.50)';
      ctx.lineWidth = emphasized ? 1.8 : 1.1;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -safeElapsed * 28;
      ctx.beginPath();
      ctx.moveTo(ux, uy);
      ctx.lineTo(order.x, order.y);
      ctx.stroke();

      if (order.attackSpot) {
        ctx.setLineDash([]);
        ctx.fillStyle = LOGISTICS_PALETTE.amber;
        ctx.fillRect(Math.floor(order.attackSpot.x - 2), Math.floor(order.attackSpot.y - 2), 4, 4);
      }

      const bKey = `${order.tx},${order.ty}`;
      if (!breachTargets.has(bKey)) breachTargets.set(bKey, order);
      linesDrawn += 1;
    } else if (order.kind === 'focus') {
      ctx.strokeStyle = emphasized ? 'rgba(251, 113, 133, 0.90)' : 'rgba(249, 115, 22, 0.52)';
      ctx.lineWidth = emphasized ? 1.6 : 1.1;
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -safeElapsed * 30;
      ctx.beginPath();
      ctx.moveTo(ux, uy);
      ctx.lineTo(order.x, order.y);
      ctx.stroke();

      const fKey = String(order.targetId || `${Math.round(order.x / 16)},${Math.round(order.y / 16)}`);
      if (!focusTargets.has(fKey)) focusTargets.set(fKey, order);
      linesDrawn += 1;
    } else if (order.kind === 'charge') {
      ctx.strokeStyle = emphasized ? LOGISTICS_PALETTE.gold : LOGISTICS_PALETTE.goldSoft;
      ctx.lineWidth = emphasized ? 1.6 : 1.1;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -safeElapsed * 32;
      ctx.beginPath();
      ctx.moveTo(ux, uy);
      ctx.lineTo(order.x, order.y);
      ctx.stroke();

      const cKey = `${Math.round(order.x / 24)},${Math.round(order.y / 24)}`;
      if (!rallyTargets.has(cKey)) rallyTargets.set(cKey, { ...order, label: '冲锋', color: LOGISTICS_PALETTE.gold });
      linesDrawn += 1;
    } else if (order.kind === 'retreat') {
      ctx.strokeStyle = emphasized ? LOGISTICS_PALETTE.frost : LOGISTICS_PALETTE.frostSoft;
      ctx.lineWidth = emphasized ? 1.5 : 1.0;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -safeElapsed * 20;
      ctx.beginPath();
      ctx.moveTo(ux, uy);
      ctx.lineTo(order.x, order.y);
      ctx.stroke();

      const rKey = `${Math.round(order.x / 24)},${Math.round(order.y / 24)}`;
      if (!retreatTargets.has(rKey)) retreatTargets.set(rKey, order);
      linesDrawn += 1;
    } else {
      // rally 集结
      ctx.strokeStyle = emphasized ? 'rgba(56, 249, 215, 0.84)' : 'rgba(56, 249, 215, 0.42)';
      ctx.lineWidth = emphasized ? 1.5 : 1.0;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -safeElapsed * 22;
      ctx.beginPath();
      ctx.moveTo(ux, uy);
      ctx.lineTo(order.x, order.y);
      ctx.stroke();

      const rKey = `${Math.round(order.x / 24)},${Math.round(order.y / 24)}`;
      if (!rallyTargets.has(rKey)) rallyTargets.set(rKey, { ...order, label: '集结', color: LOGISTICS_PALETTE.jade });
      linesDrawn += 1;
    }
  }

  // 绘制去重后的目标几何标（确保 20 人集结或合击同一城门只画 1 个锐利目标标！）
  ctx.setLineDash([]);

  // 1) 集结 / 冲锋目标圈
  for (const rt of rallyTargets.values()) {
    const col = rt.color || LOGISTICS_PALETTE.jade;
    const rad = 11 + (reducedFlash ? 0 : Math.sin(safeElapsed * 5) * 1.2);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rt.x, rt.y, rad, 0, Math.PI * 2);
    ctx.stroke();
    // 四向刻度
    ctx.fillStyle = col;
    ctx.fillRect(Math.floor(rt.x - 1), Math.floor(rt.y - rad - 3), 2, 4);
    ctx.fillRect(Math.floor(rt.x - 1), Math.floor(rt.y + rad - 1), 2, 4);
    ctx.fillRect(Math.floor(rt.x - rad - 3), Math.floor(rt.y - 1), 4, 2);
    ctx.fillRect(Math.floor(rt.x + rad - 1), Math.floor(rt.y - 1), 4, 2);
    ctx.fillRect(Math.floor(rt.x - 1), Math.floor(rt.y - 1), 3, 3);
    _drawCompactTag(ctx, rt.x, rt.y - rad - 10, rt.label || '集结', col);
  }

  // 2) 破门目标红框（猩红脉动外框 + 四角加粗角标 + 金色准星）
  for (const bt of breachTargets.values()) {
    const wPx = (bt.bw || 1) * TILE_SIZE;
    const hPx = (bt.bh || 1) * TILE_SIZE;
    const x0 = Math.floor(bt.x - wPx * 0.5);
    const y0 = Math.floor(bt.y - hPx * 0.5);

    ctx.strokeStyle = `rgba(255, 77, 109, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 1, y0 + 1, wPx - 2, hPx - 2);
    _drawCornerLock(ctx, bt.x, bt.y, Math.max(wPx, hPx) * 0.5 + 3, LOGISTICS_PALETTE.crimsonBright);
    ctx.fillStyle = LOGISTICS_PALETTE.gold;
    ctx.fillRect(Math.floor(bt.x - 2), Math.floor(bt.y - 2), 4, 4);
    _drawCompactTag(ctx, bt.x, y0 - 9, '破门', LOGISTICS_PALETTE.crimsonBright);
  }

  // 3) 集火目标锁定框
  for (const ft of focusTargets.values()) {
    _drawCornerLock(ctx, ft.x, ft.y, 12, LOGISTICS_PALETTE.crimsonBright);
    ctx.fillStyle = LOGISTICS_PALETTE.amber;
    ctx.fillRect(Math.floor(ft.x - 1), Math.floor(ft.y - 1), 3, 3);
    _drawCompactTag(ctx, ft.x, ft.y - 19, '集火', LOGISTICS_PALETTE.amber);
  }

  // 4) 撤退安全集结圈
  for (const ret of retreatTargets.values()) {
    ctx.strokeStyle = LOGISTICS_PALETTE.frost;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ret.x, ret.y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ret.x, ret.y, 6, 0, Math.PI * 2);
    ctx.stroke();
    _drawCompactTag(ctx, ret.x, ret.y - 20, '撤退', LOGISTICS_PALETTE.frost);
  }

  ctx.restore();
  return {
    lines: linesDrawn,
    rallyMarkers: rallyTargets.size,
    breachMarkers: breachTargets.size,
    focusMarkers: focusTargets.size,
    retreatMarkers: retreatTargets.size,
  };
}
