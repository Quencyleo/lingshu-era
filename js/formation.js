// 宗门物理护山大阵引擎 v3.0（护山八卦大阵 · 四关镇山关楼护盾联防 · 3×3 周天护界星穹塔轨道光矛拦截 · 电网单源配电 · 署名杰作护盾加成）
// 100% 离线确定性物理拓扑 + Schema v5 精确可持久化（100% 兼容 Schema v4 旧档）

import { globalCover } from './shieldGrid.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { BUILDINGS, TILE_SIZE } from './config.js';
import { getTile, markTileDirty, getPass } from './world.js';
import { getMasterworkPassiveBonuses } from './kinship.js';

export const SECTOR_NAMES = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'];
export const CANONICAL_PASS_ORDER = Object.freeze(['north', 'east', 'south', 'west']);
const VALID_PASS_IDS = new Set(CANONICAL_PASS_ORDER);
const PASS_SECTOR_INDEX = Object.freeze({ east: 0, south: 2, west: 4, north: 6 });

export const MAX_PILLAR_LINK_TILES = 14;
export const MAX_FORMATION_SCAN_TILES = 28;
const ANGLE_MERGE_EPS = 0.05; // 0.05 rad ≈ 2.86° 共线归并容差
const TWO_PI = Math.PI * 2;
const BLOCKED_GROUNDS = new Set(['water', 'lava_moat', 'poison_moat', 'ruin_wall', 'void_space']);

// 三大护山大阵阵型（初始默认「雷击反制」，消耗 1 枚秘境阵芯可解锁并自由切换其余阵型）
export const FORMATION_DOCTRINES = {
  thunder_counter: {
    id: 'thunder_counter',
    name: '雷击反制阵',
    shortName: '雷击反制',
    icon: '雷',
    color: '#a855f7',
    lineColor: '#c084fc',
    domeColor: 'rgba(168, 85, 247, 0.16)',
    desc: '阵盾拦截敌袭时反噬落雷（38 点雷伤 + 3s 破甲易伤），专克血月尸潮与远程劫修！',
    effects: { counterDmg: 38, counterRadius: 280, shredDur: 3.0 },
  },
  spring_heal: {
    id: 'spring_heal',
    name: '春风疗愈阵',
    shortName: '春风疗愈',
    icon: '草',
    color: '#34d399',
    lineColor: '#6ee7b7',
    domeColor: 'rgba(52, 211, 153, 0.16)',
    desc: '护阵运转时为阵内掌门与全体门人持续回复气血与道心，并降低 15% 阵盾损耗！',
    effects: { healPerSec: 8, sanityPerSec: 2.5, shieldEfficiency: 1.15, blockHeal: 10 },
  },
  void_stasis: {
    id: 'void_stasis',
    name: '空间迟滞阵',
    shortName: '空间迟滞',
    icon: '涡',
    color: '#38bdf8',
    lineColor: '#7dd3fc',
    domeColor: 'rgba(56, 189, 248, 0.16)',
    desc: '时空力场令闯阵与攻阵敌军移速迟滞 50% 持续 2.8s，且大阵护盾上限额外 +25%！',
    effects: { slowFrac: 0.50, slowDur: 2.8, shieldCapMult: 1.25 },
  },
};

function clamp01(v) {
  return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
}

function normalizeAngle0To2Pi(rad) {
  if (!Number.isFinite(rad)) return 0;
  let a = rad % TWO_PI;
  if (a < 0) a += TWO_PI;
  if (Math.abs(TWO_PI - a) < 1e-10) return 0;
  return a;
}

// 严格返回 [0, 2π) 内的前向角差；相等角恒返回 0（严禁翻成 2π）
function forwardAngleDelta(a, b) {
  const na = normalizeAngle0To2Pi(a);
  const nb = normalizeAngle0To2Pi(b);
  let d = nb - na;
  if (d < 0) d += TWO_PI;
  if (d < 1e-9 || Math.abs(TWO_PI - d) < 1e-9) return 0;
  return d;
}

function minAngularDistance(a, b) {
  const d = forwardAngleDelta(a, b);
  return Math.min(d, TWO_PI - d);
}

// 检验角度 theta 是否严格落入逆时针开区间 (a1, a2)（不含两端点，绝不误伤存活端点扇区）
function isAngleStrictlyInOpenArc(theta, a1, a2, eps = 1e-4) {
  const span = forwardAngleDelta(a1, a2);
  if (span <= eps * 2) return false;
  const offset = forwardAngleDelta(a1, theta);
  return offset > eps && offset < span - eps;
}

function angleToSector(rad) {
  const deg = (normalizeAngle0To2Pi(rad) * 180) / Math.PI;
  return Math.floor(((deg + 22.5) % 360) / 45) % 8;
}

function sectorCenterAngle(sectorIdx) {
  return ((sectorIdx % 8) + 8) % 8 * (Math.PI / 4);
}

// P0-01 权威统一判定：仅真正竣工、友方且血量大于 0 的建筑方为有效建筑
export function isCompletedFriendlyBuilding(b, id = null) {
  return !!b
    && (!id || b.id === id)
    && !b.blueprint
    && !b.isBlueprint
    && !b.hostile
    && Number.isFinite(b.hp)
    && b.hp > 0;
}

// P0-02 权威统一判定：某方位扇区当前是否处于护山大阵有效护佑之下（战斗拦截与光罩渲染 1:1 复用）
export function isFormationSectorActive(game, angle) {
  const sf = game?.sectFormation;
  if (!sf || !sf.active || !(sf.shield > 0) || !(sf.radius > 0)) return false;
  if (!Number.isFinite(angle)) return false;
  const sector = angleToSector(angle);
  return !Array.isArray(sf.breachedSectors) || !sf.breachedSectors.includes(sector);
}

function getWorldTileSafe(world, tx, ty, create = false) {
  if (!world) return null;
  if (world.isInfinite || typeof world.chunks?.get === 'function') {
    return getTile(world, tx, ty, create);
  }
  if (typeof world.getTile === 'function') return world.getTile(tx, ty, create);
  return world.tiles?.[ty]?.[tx] || null;
}

function isTileBlockedForPillar(tile) {
  if (!tile) return true;
  const g = tile.ground || tile.terrain;
  if (typeof g === 'string' && BLOCKED_GROUNDS.has(g)) return true;
  if (tile.building) return true;
  if (tile.crop) return true;
  if (tile.resource) return true;
  return false;
}

function getFortifiedPillarMaxHp(game) {
  const baseHp = BUILDINGS.spirit_pillar?.hp || 460;
  const hasFort = typeof game?.hasTech === 'function'
    ? game.hasTech('fortification')
    : (Array.isArray(game?.unlockedTechs) && game.unlockedTechs.includes('fortification'));
  return Math.round(baseHp * (hasFort ? 1.5 : 1.0));
}

function _createDefaultPlanetaryDome() {
  return {
    active: false,
    domeCount: 0,
    domes: [],
    shield: 0,
    maxShield: 0,
    powerReq: 0,
    powerRatio: 0,
    powered: false,
    rechargeRate: 0,
    linkedFormation: false,
    linkedGatehouseCount: 0,
    coverageRadiusTiles: 42,
    coverageRadiusPx: 42 * TILE_SIZE,
    hitCooldown: 0,
    totalOrbitalIntercepted: 0,
    totalOrbitalDamageBlocked: 0,
    commissionedOnce: false,
    lastInterceptAt: -999,
    interceptBeams: [],
    status: 'inactive',
  };
}

export function ensureSectFormation(game) {
  const fallback = {
    active: false,
    hasPalace: false,
    tier: 0,
    tierName: '未成阵',
    status: 'inactive',
    doctrine: 'thunder_counter',
    unlockedDoctrines: ['thunder_counter'],
    commissionedOnce: false,
    centerTx: 44,
    centerTy: 44,
    centerX: 44 * TILE_SIZE + 16,
    centerY: 44 * TILE_SIZE + 16,
    radius: 0,
    radiusTiles: 0,
    pillars: [],
    ringNodes: [],
    pillarCount: 0,
    bearingCount: 0,
    links: [],
    breachedSectors: [],
    lostPillars: [],
    shield: 0,
    maxShield: 0,
    powerReq: 0,
    powerRatio: 0,
    powered: false,
    rechargeRate: 0,
    hitCooldown: 0,
    hitRipples: [],
    totalBlocked: 0,
    pulsePhase: 0,
    gatehouses: {},
    planetaryDome: _createDefaultPlanetaryDome(),
    _lastEvalAt: -999,
    _lastAudioHitAt: -999,
    _knownPillarKeys: [],
    _demolishedKeys: [],
    _wasActive: false,
  };
  if (!game || typeof game !== 'object') return fallback;

  if (!game.sectFormation || typeof game.sectFormation !== 'object') {
    game.sectFormation = { ...fallback, planetaryDome: _createDefaultPlanetaryDome() };
  } else {
    const sf = game.sectFormation;
    if (typeof sf.doctrine !== 'string' || !Object.hasOwn(FORMATION_DOCTRINES, sf.doctrine)) {
      sf.doctrine = 'thunder_counter';
    }
    if (!Array.isArray(sf.unlockedDoctrines) || sf.unlockedDoctrines.length === 0) {
      sf.unlockedDoctrines = ['thunder_counter'];
    } else {
      sf.unlockedDoctrines = Array.from(new Set(
        sf.unlockedDoctrines.filter(id => typeof id === 'string' && Object.hasOwn(FORMATION_DOCTRINES, id))
      ));
      if (!sf.unlockedDoctrines.includes('thunder_counter')) sf.unlockedDoctrines.unshift('thunder_counter');
      if (!sf.unlockedDoctrines.includes(sf.doctrine)) sf.unlockedDoctrines.push(sf.doctrine);
    }
    sf.commissionedOnce = !!sf.commissionedOnce;
    if (!Array.isArray(sf.pillars)) sf.pillars = [];
    if (!Array.isArray(sf.ringNodes)) sf.ringNodes = [];
    if (!Array.isArray(sf.links)) sf.links = [];
    if (!Array.isArray(sf.breachedSectors)) sf.breachedSectors = [];
    if (!Array.isArray(sf.lostPillars)) sf.lostPillars = [];
    if (!Array.isArray(sf.hitRipples)) sf.hitRipples = [];
    if (!Array.isArray(sf._knownPillarKeys)) sf._knownPillarKeys = [];
    if (!Array.isArray(sf._demolishedKeys)) sf._demolishedKeys = [];
    if (!Number.isFinite(sf.shield) || sf.shield < 0) sf.shield = 0;
    if (!Number.isFinite(sf.maxShield) || sf.maxShield < 0) sf.maxShield = 0;
    if (!Number.isFinite(sf.totalBlocked) || sf.totalBlocked < 0) sf.totalBlocked = 0;
    if (!Number.isFinite(sf.hitCooldown) || sf.hitCooldown < 0) sf.hitCooldown = 0;
    if (!Number.isFinite(sf.pulsePhase)) sf.pulsePhase = 0;
    if (!sf.gatehouses || typeof sf.gatehouses !== 'object' || Array.isArray(sf.gatehouses)) {
      sf.gatehouses = {};
    }
    if (!sf.planetaryDome || typeof sf.planetaryDome !== 'object' || Array.isArray(sf.planetaryDome)) {
      sf.planetaryDome = _createDefaultPlanetaryDome();
    } else {
      const pd = sf.planetaryDome;
      if (!Number.isFinite(pd.shield) || pd.shield < 0) pd.shield = 0;
      if (!Number.isFinite(pd.maxShield) || pd.maxShield < 0) pd.maxShield = 0;
      if (!Number.isFinite(pd.hitCooldown) || pd.hitCooldown < 0) pd.hitCooldown = 0;
      if (!Number.isFinite(pd.totalOrbitalIntercepted) || pd.totalOrbitalIntercepted < 0) pd.totalOrbitalIntercepted = 0;
      if (!Number.isFinite(pd.totalOrbitalDamageBlocked) || pd.totalOrbitalDamageBlocked < 0) pd.totalOrbitalDamageBlocked = 0;
      if (!Array.isArray(pd.domes)) pd.domes = [];
      if (!Array.isArray(pd.interceptBeams)) pd.interceptBeams = [];
      pd.commissionedOnce = !!pd.commissionedOnce;
    }
    if (!Number.isFinite(sf._lastEvalAt)) sf._lastEvalAt = -999;
    if (!Number.isFinite(sf._lastAudioHitAt)) sf._lastAudioHitAt = -999;
  }

  if (game.powerPriority !== 'industry' && game.powerPriority !== 'formation') {
    game.powerPriority = 'industry';
  }
  return game.sectFormation;
}

export function setPowerPriority(game, priority) {
  if (!game) return 'industry';
  const next = priority === 'formation' ? 'formation' : 'industry';
  game.powerPriority = next;
  const label = next === 'formation'
    ? '护山优先（电网优先保障护山大阵与防御炮塔）'
    : '工业优先（电网优先保障钻机/熔炉/装配机）';
  game.audio?.play?.('click');
  game.toast?.(`配电策略已切换：${label}`, 'good');
  return next;
}

// P0-01：玩家主动拆除灵柱（绝不记入敌毁断阵或允许续阵匣白嫖复刻）
export function markPillarDemolished(game, tx, ty) {
  if (!game || !Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const sf = ensureSectFormation(game);
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  const key = `${ix},${iy}`;
  sf._knownPillarKeys = sf._knownPillarKeys.filter(k => k !== key);
  sf.lostPillars = sf.lostPillars.filter(lp => !(lp.tx === ix && lp.ty === iy));
  if (!sf._demolishedKeys.includes(key)) sf._demolishedKeys.push(key);
  if (sf._demolishedKeys.length > 32) sf._demolishedKeys = sf._demolishedKeys.slice(-32);
  if (game.worlds?.surface) {
    game.worlds.surface._formationDirty = true;
    game.worlds.surface._powerGridDirty = true;
  }
  return evaluateSectFormation(game, true);
}

// P0-01：敌军摧毁灵柱（精准记入 lostPillars 与缺口扇区，并触发破阵音效）
export function recordPillarDestroyed(game, tx, ty) {
  if (!game || !Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const sf = ensureSectFormation(game);
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  const key = `${ix},${iy}`;
  sf._demolishedKeys = sf._demolishedKeys.filter(k => k !== key);
  sf._knownPillarKeys = sf._knownPillarKeys.filter(k => k !== key);

  const ang = normalizeAngle0To2Pi(Math.atan2(iy - sf.centerTy, ix - sf.centerTx));
  const sec = angleToSector(ang);
  if (!sf.lostPillars.some(lp => lp.tx === ix && lp.ty === iy)) {
    sf.lostPillars.push({
      tx: ix,
      ty: iy,
      x: ix * TILE_SIZE + 16,
      y: iy * TILE_SIZE + 16,
      angle: ang,
      sector: sec,
    });
    if (sf.lostPillars.length > 8) sf.lostPillars = sf.lostPillars.slice(-8);
    game.audio?.play?.('formation_break');
    game.toast?.(`护山阵基受损！【${SECTOR_NAMES[sec]}】方位灵柱被敌摧毁，该扇区阵盾失守！`, 'warn');
    game.addLog?.(`护山大阵告急：【${SECTOR_NAMES[sec]}】方位灵柱被敌毁损，阵盾出现缺口！可用【续阵匣】瞬修。`, 'warn');
  }
  if (game.worlds?.surface) {
    game.worlds.surface._formationDirty = true;
    game.worlds.surface._powerGridDirty = true;
  }
  return evaluateSectFormation(game, true);
}

function _scanPalaceAndPillars(world) {
  let centerTx = Number.isFinite(world?.spawnX) ? world.spawnX : 44;
  let centerTy = Number.isFinite(world?.spawnY) ? world.spawnY : 44;
  let foundPalace = false;
  const rawPillars = [];

  const coords = world?._buildingCoords;
  if (coords && typeof coords[Symbol.iterator] === 'function' && coords.size > 0) {
    for (const key of coords) {
      if (typeof key !== 'string') continue;
      const parts = key.split(',');
      if (parts.length !== 2) continue;
      const tx = Number(parts[0]);
      const ty = Number(parts[1]);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      const tile = getWorldTileSafe(world, tx, ty, false);
      const b = tile?.building;
      if (!b) continue;
      if (!foundPalace && isCompletedFriendlyBuilding(b, 'sect_palace')) {
        centerTx = tx;
        centerTy = ty;
        foundPalace = true;
      } else if (isCompletedFriendlyBuilding(b, 'spirit_pillar')) {
        rawPillars.push({ tx, ty, tile });
      }
    }
  } else {
    // 兜底窗口扫描（无空间索引时的单测或旧存档）
    const r = MAX_FORMATION_SCAN_TILES;
    const scanX = centerTx;
    const scanY = centerTy;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const tx = scanX + dx;
        const ty = scanY + dy;
        const tile = getWorldTileSafe(world, tx, ty, false);
        const b = tile?.building;
        if (!b) continue;
        if (!foundPalace && isCompletedFriendlyBuilding(b, 'sect_palace')) {
          centerTx = tx;
          centerTy = ty;
          foundPalace = true;
        } else if (isCompletedFriendlyBuilding(b, 'spirit_pillar')) {
          rawPillars.push({ tx, ty, tile });
        }
      }
    }
  }

  // P0-01：必须存在已竣工的【太初宗门大殿】方可成阵（绝不回退到出生点）
  if (!foundPalace) {
    return { centerTx, centerTy, foundPalace: false, pillars: [] };
  }

  const pillars = [];
  for (const item of rawPillars) {
    const dist = Math.hypot(item.tx - centerTx, item.ty - centerTy);
    if (dist < 1.5 || dist > MAX_FORMATION_SCAN_TILES) continue;
    const angle = normalizeAngle0To2Pi(Math.atan2(item.ty - centerTy, item.tx - centerTx));
    const b = item.tile.building;
    pillars.push({
      tx: item.tx,
      ty: item.ty,
      x: item.tx * TILE_SIZE + 16,
      y: item.ty * TILE_SIZE + 16,
      distTiles: dist,
      angle,
      sector: angleToSector(angle),
      hp: b.hp,
      maxHp: Number.isFinite(b.maxHp) && b.maxHp > 0 ? b.maxHp : (BUILDINGS.spirit_pillar?.hp || 460),
    });
  }
  pillars.sort((a, b) => a.angle - b.angle || a.distTiles - b.distTiles);
  return { centerTx, centerTy, foundPalace: true, pillars };
}

// P0-03：按角度容差 (0.05 rad) 将共线灵柱归并为独立方位顶点（每组取最外围主柱构建环路）
function _mergeCollinearPillars(sortedPillars) {
  if (sortedPillars.length === 0) return [];
  const clusters = [];
  for (const p of sortedPillars) {
    const prev = clusters[clusters.length - 1];
    if (prev && minAngularDistance(prev.rep.angle, p.angle) <= ANGLE_MERGE_EPS) {
      prev.members.push(p);
      if (p.distTiles > prev.rep.distTiles || (p.distTiles === prev.rep.distTiles && p.hp > prev.rep.hp)) {
        prev.rep = p;
      }
    } else {
      clusters.push({ rep: p, members: [p] });
    }
  }
  // 检查首尾跨 0/2π 边界是否共线
  if (clusters.length >= 2) {
    const first = clusters[0];
    const last = clusters[clusters.length - 1];
    if (minAngularDistance(last.rep.angle, first.rep.angle) <= ANGLE_MERGE_EPS) {
      for (const m of last.members) {
        first.members.push(m);
        if (m.distTiles > first.rep.distTiles || (m.distTiles === first.rep.distTiles && m.hp > first.rep.hp)) {
          first.rep = m;
        }
      }
      clusters.pop();
    }
  }
  return clusters.map(c => ({ ...c.rep, clusterCount: c.members.length }));
}

export function evaluateSectFormation(game, force = false) {
  const sf = ensureSectFormation(game);
  const world = game?.worlds?.surface;
  if (!world) {
    sf.hasPalace = false;
    sf.active = false;
    sf.tier = 0;
    sf.tierName = '未成阵';
    sf.status = 'inactive';
    return sf;
  }

  const now = Number(game.elapsed || 0);
  const mwCount = Array.isArray(game.sectMasterworks) ? game.sectMasterworks.length : 0;
  const dirty = !!(world._formationDirty || world._powerGridDirty || mwCount !== sf._lastMwCount);
  if (!force && !dirty && now - sf._lastEvalAt < 0.75) {
    return sf;
  }
  sf._lastEvalAt = now;
  sf._lastMwCount = mwCount;
  if (world._formationDirty) {
    world._formationDirty = false;
    world._passStructureCacheDirty = true;
  }

  const prevActive = !!sf._wasActive;
  const prevTier = sf.tier || 0;
  const prevKnown = Array.isArray(sf._knownPillarKeys) ? sf._knownPillarKeys : [];
  const demolishedSet = new Set(Array.isArray(sf._demolishedKeys) ? sf._demolishedKeys : []);

  const { centerTx, centerTy, foundPalace, pillars } = _scanPalaceAndPillars(world);
  sf.hasPalace = foundPalace;
  sf.centerTx = centerTx;
  sf.centerTy = centerTy;
  sf.centerX = centerTx * TILE_SIZE + 16;
  sf.centerY = centerTy * TILE_SIZE + 16;
  sf.pillars = pillars;
  sf.pillarCount = pillars.length;

  // 若无已竣工的【太初宗门大殿】，严禁激活护山大阵
  if (!foundPalace) {
    sf.ringNodes = [];
    sf.bearingCount = 0;
    sf.links = [];
    sf.breachedSectors = [];
    sf.tier = 0;
    sf.active = false;
    sf.tierName = '未建主殿';
    sf.status = 'inactive';
    sf.radius = 0;
    sf.radiusTiles = 0;
    sf.maxShield = 0;
    sf.shield = 0;
    sf.powerReq = 0;
    sf.powered = false;
    sf.powerRatio = 0;
    sf.rechargeRate = 0;
    if (prevActive) {
      game.audio?.play?.('formation_break');
      game.toast?.('【太初宗门大殿】阵眼失守，护山大阵已溃散！', 'warn');
      game.addLog?.('太初宗门大殿毁损，护山大阵失去阵眼暂时溃散。', 'warn');
    }
    sf._wasActive = false;
    return sf;
  }

  const currentKeys = new Set(pillars.map(p => `${p.tx},${p.ty}`));
  const currentSectors = new Set(pillars.map(p => p.sector));

  // 检测在已成阵状态下非主动拆除而消失的灵柱（兼容外部直接清零血量/建筑的敌毁路径）
  if (prevActive && prevKnown.length >= 4) {
    const newlyBrokenSectors = [];
    for (const k of prevKnown) {
      if (!currentKeys.has(k) && !demolishedSet.has(k)) {
        const [lx, ly] = k.split(',').map(Number);
        if (Number.isFinite(lx) && Number.isFinite(ly)) {
          const ang = normalizeAngle0To2Pi(Math.atan2(ly - centerTy, lx - centerTx));
          const sec = angleToSector(ang);
          if (!sf.lostPillars.some(lp => lp.tx === lx && lp.ty === ly)) {
            sf.lostPillars.push({
              tx: lx,
              ty: ly,
              x: lx * TILE_SIZE + 16,
              y: ly * TILE_SIZE + 16,
              angle: ang,
              sector: sec,
            });
            newlyBrokenSectors.push(sec);
          }
        }
      }
    }
    if (sf.lostPillars.length > 8) sf.lostPillars = sf.lostPillars.slice(-8);
    if (newlyBrokenSectors.length > 0) {
      const secNames = Array.from(new Set(newlyBrokenSectors)).map(s => SECTOR_NAMES[s]).join('、');
      game.audio?.play?.('formation_break');
      game.toast?.(`护山阵基受损！【${secNames}】方位灵柱崩毁，该方位扇区阵盾失守！`, 'warn');
      game.addLog?.(`护山大阵告急：【${secNames}】方位灵柱被毁，阵盾出现缺口！可用【续阵匣】瞬修。`, 'warn');
    }
  }
  sf._demolishedKeys = [];

  // 若玩家在受损方位重新补建竣工了灵柱，自动清除该处的断阵记录
  if (sf.lostPillars.length > 0) {
    sf.lostPillars = sf.lostPillars.filter(lp => {
      if (currentKeys.has(`${lp.tx},${lp.ty}`)) return false;
      const replaced = pillars.some(p => p.sector === lp.sector && Math.hypot(p.tx - lp.tx, p.ty - lp.ty) <= 4);
      return !replaced;
    });
  }

  // P0-03：先按 0.05 rad 容差合并共线灵柱为独立方位顶点，再算环链与阵阶
  const ringNodes = _mergeCollinearPillars(pillars);
  sf.ringNodes = ringNodes;
  sf.bearingCount = ringNodes.length;

  const links = [];
  const breachedSet = new Set();

  // 先显式纳入所有真实被敌毁且尚未修补的 lostPillars 扇区
  const activeLostSectors = new Set();
  for (const lp of sf.lostPillars) {
    const lpAng = Number.isFinite(lp.angle)
      ? normalizeAngle0To2Pi(lp.angle)
      : normalizeAngle0To2Pi(Math.atan2(lp.ty - centerTy, lp.tx - centerTx));
    const sec = Number.isInteger(lp.sector) ? lp.sector : angleToSector(lpAng);
    lp.angle = lpAng;
    lp.sector = sec;
    if (!currentSectors.has(sec)) {
      breachedSet.add(sec);
      activeLostSectors.add(sec);
    }
  }

  let connectedCount = 0;
  let maxAngGap = TWO_PI;

  if (ringNodes.length >= 2) {
    maxAngGap = 0;
    for (let i = 0; i < ringNodes.length; i++) {
      const a = ringNodes[i];
      const b = ringNodes[(i + 1) % ringNodes.length];
      const distTiles = Math.hypot(b.tx - a.tx, b.ty - a.ty);
      const angGap = forwardAngleDelta(a.angle, b.angle);
      if (angGap > maxAngGap) maxAngGap = angGap;

      // 判定该弧段是否物理连通：距离 ≤ 14 格、跨越角 < 175°、且开区间内无未修补的敌毁断柱
      let hasLostInArc = false;
      for (const lp of sf.lostPillars) {
        if (activeLostSectors.has(lp.sector) && isAngleStrictlyInOpenArc(lp.angle, a.angle, b.angle)) {
          hasLostInArc = true;
          break;
        }
      }
      const geomConnected = distTiles <= MAX_PILLAR_LINK_TILES + 0.25 && angGap < Math.PI * 0.96;
      const connected = geomConnected && !hasLostInArc;
      const midAng = normalizeAngle0To2Pi(a.angle + angGap * 0.5);
      const midSector = angleToSector(midAng);

      if (connected) {
        connectedCount++;
      } else if (!geomConnected) {
        // P0-03：仅将扇区中心角严格落入断链开区间 (a.angle, b.angle) 的扇区标为缺口，绝不误伤存活端点扇区！
        let markedAny = false;
        for (let s = 0; s < 8; s++) {
          if (isAngleStrictlyInOpenArc(sectorCenterAngle(s), a.angle, b.angle)) {
            breachedSet.add(s);
            markedAny = true;
          }
        }
        // 若断链跨越极小却超距（无任何扇区中心落入开区间），回退标记中点扇区（前提该扇区无存活灵柱）
        if (!markedAny && !currentSectors.has(midSector)) {
          breachedSet.add(midSector);
        }
      }

      links.push({
        a: { tx: a.tx, ty: a.ty, x: a.x, y: a.y },
        b: { tx: b.tx, ty: b.ty, x: b.x, y: b.y },
        distTiles: Number(distTiles.toFixed(2)),
        connected,
        breached: !connected,
        sector: midSector,
      });
    }
  }
  sf.links = links;

  // 按独立方位数 (bearingCount = ringNodes.length) 判定阵阶（严格要求 ≥ 4 独立方位围护大殿）：
  // - 八方八卦护山大阵 (tier=2): >= 8 独立方位闭合环路且无缺口
  // - 四正护山小阵 (tier=1): >= 4 独立方位闭合环路，或 >= 4 方位环绕且仅局部破损（≤2 断链）
  const nBearings = ringNodes.length;
  const enclosesCenter = nBearings >= 4 && maxAngGap < Math.PI * 0.96;
  const fullyClosed = enclosesCenter && connectedCount === nBearings;
  const partialBreached = nBearings >= 4 && enclosesCenter && connectedCount >= Math.max(3, nBearings - 2);

  let tier = 0;
  if (nBearings >= 8 && fullyClosed && breachedSet.size === 0) {
    tier = 2;
  } else if (nBearings >= 4 && fullyClosed) {
    tier = 1;
  } else if (partialBreached) {
    tier = 1;
  }

  sf.tier = tier;
  sf.active = tier >= 1;
  sf.tierName = tier >= 2 ? '八方八卦护山大阵' : (tier === 1 ? '四正护山小阵' : '未成阵');
  sf.breachedSectors = sf.active ? Array.from(breachedSet).sort((x, y) => x - y) : [];
  sf.powerReq = tier >= 2 ? 32 : (tier === 1 ? 16 : 0);

  if (sf.active) {
    const avgDistPx = ringNodes.reduce((s, p) => s + p.distTiles * TILE_SIZE, 0) / Math.max(1, nBearings);
    sf.radius = Math.round(Math.max(120, Math.min(MAX_FORMATION_SCAN_TILES * TILE_SIZE, avgDistPx + 22)));
    sf.radiusTiles = Number((sf.radius / TILE_SIZE).toFixed(1));

    const docDef = FORMATION_DOCTRINES[sf.doctrine] || FORMATION_DOCTRINES.thunder_counter;
    const capMult = docDef.effects?.shieldCapMult || 1.0;
    const mwBonus = getMasterworkPassiveBonuses(game);
    const mwCapMult = Number.isFinite(mwBonus?.formationCapMult)
      ? Math.max(1, mwBonus.formationCapMult)
      : (Number.isFinite(mwBonus?.formationShieldMult) ? Math.max(1, mwBonus.formationShieldMult) : 1.0);
    sf.masterworkShieldMult = Number(mwCapMult.toFixed(3));
    const rawCap = tier >= 2
      ? Math.min(1200, 960 + Math.max(0, nBearings - 8) * 60)
      : Math.min(820, 450 + Math.max(0, nBearings - 4) * 90);
    const breachPenalty = Math.max(0.45, 1 - sf.breachedSectors.length * 0.10);
    sf.maxShield = Math.round(rawCap * capMult * breachPenalty * mwCapMult);
    sf.shield = Math.min(sf.maxShield, sf.shield);

    sf._knownPillarKeys = Array.from(new Set([
      ...pillars.map(p => `${p.tx},${p.ty}`),
      ...sf.lostPillars.map(lp => `${lp.tx},${lp.ty}`),
    ]));

    // P0-01：仅历史首次启阵（!commissionedOnce）赠予一次初启 65% 阵盾，后续反复拆建严禁白送护盾
    if (!sf.commissionedOnce) {
      sf.commissionedOnce = true;
      if (sf.shield < sf.maxShield * 0.65) {
        sf.shield = Math.round(sf.maxShield * 0.65);
      }
    }
    if (!prevActive || tier > prevTier) {
      game.audio?.play?.('formation_hum');
      game.toast?.(`【${sf.tierName}】启阵成功！护盾上限 ${sf.maxShield}（基础耗电 ${sf.powerReq}kW）！`, 'good');
      game.addLog?.(
        `护山大阵：${nBearings} 方位灵柱环绕太初宗门大殿结成【${sf.tierName}】（阵型：${docDef.name}），护盾上限 ${sf.maxShield}！`,
        'gold'
      );
    }
  } else {
    sf.radius = 0;
    sf.radiusTiles = 0;
    sf.maxShield = 0;
    sf.shield = 0;
    sf.powered = false;
    sf.powerRatio = 0;
    sf.rechargeRate = 0;
    sf.status = 'inactive';
    if (prevActive) {
      game.audio?.play?.('formation_break');
      game.toast?.('护山灵柱不足以维持闭合环路，护山大阵已溃散！', 'warn');
      game.addLog?.('护山大阵灵柱毁损过多，阵法光穹暂时溃散。', 'warn');
    }
    if (pillars.length === 0) {
      sf._knownPillarKeys = [];
    }
  }

  sf._wasActive = sf.active;
  return sf;
}

export function updateSectFormation(game, dt) {
  if (!game || !Number.isFinite(dt) || dt <= 0) return null;
  const sf = evaluateSectFormation(game, false);

  // 更新脉动相位与受击波纹衰减
  sf.pulsePhase = (sf.pulsePhase + dt * 2.4) % (Math.PI * 200);
  if (sf.hitRipples.length > 0) {
    for (let i = sf.hitRipples.length - 1; i >= 0; i--) {
      const rp = sf.hitRipples[i];
      rp.life -= dt;
      const frac = 1 - Math.max(0, rp.life / (rp.maxLife || 0.55));
      rp.radius = 12 + (rp.maxRadius - 12) * frac;
      if (rp.life <= 0) sf.hitRipples.splice(i, 1);
    }
  }

  if (!sf.active) {
    // 即使主护山大阵尚未成阵，四大关隘已联网的【镇山关楼】与 3×3【周天护界星穹塔】仍可独立充能与维持天穹拦截网
    _updatePassGatehouses(game, dt);
    _updatePlanetaryDome(game, dt);
    return sf;
  }

  if (sf.hitCooldown > 0) {
    sf.hitCooldown = Math.max(0, sf.hitCooldown - dt);
  }

  // P0-02：唯一消费 factory.js updatePowerGrid 权威计算出的 game.power.formationRatio 与 game.power.surplus
  const ratio = clamp01(game.power?.formationRatio ?? 0);
  const surplus = Number.isFinite(game.power?.surplus) ? Math.max(0, game.power.surplus) : 0;

  sf.powerRatio = Number(ratio.toFixed(3));
  sf.powered = ratio >= 0.5;
  sf.rechargeRate = sf.powered
    ? Number(Math.min(80, (10 + surplus * 0.45) * ratio).toFixed(2))
    : 0;

  // 充能 / 断电自然耗散
  if (sf.powered) {
    if (sf.hitCooldown <= 0 && sf.shield < sf.maxShield) {
      sf.shield = Math.min(sf.maxShield, sf.shield + sf.rechargeRate * dt);
    }
  } else if (sf.shield > 0) {
    sf.shield = Math.max(0, sf.shield - 8 * dt);
  }

  // 更新展示状态
  if (sf.shield <= 0) sf.status = sf.powered ? 'depleted' : 'no_power';
  else if (!sf.powered) sf.status = 'no_power';
  else if (sf.breachedSectors.length > 0) sf.status = 'breached';
  else sf.status = 'active';

  // 在主阵最新供电与护盾状态更新后，同步推进四大关隘【镇山关楼】护盾充能与 3×3【周天护界星穹塔】天穹护盾
  _updatePassGatehouses(game, dt);
  _updatePlanetaryDome(game, dt);

  // 表世界激活护山大阵主动光环效应
  if (game.activeLayer === 'surface' && sf.shield > 0) {
    const docDef = FORMATION_DOCTRINES[sf.doctrine] || FORMATION_DOCTRINES.thunder_counter;
    const r = sf.radius;

    if (sf.doctrine === 'spring_heal' && sf.powered) {
      const healAmt = (docDef.effects.healPerSec || 8) * dt;
      const sanAmt = (docDef.effects.sanityPerSec || 2.5) * dt;
      const p = game.player;
      if (p && p.hp > 0 && Math.hypot(p.x - sf.centerX, p.y - sf.centerY) <= r) {
        p.hp = Math.min(p.maxHp || 110, p.hp + healAmt);
        p.sanity = Math.min(100, (p.sanity || 0) + sanAmt);
      }
      for (const d of (game.disciples || [])) {
        if (!d || d.hp <= 0 || d.dead || d._isAllyReinforcement) continue;
        if (Math.hypot(d.x - sf.centerX, d.y - sf.centerY) <= r) {
          d.hp = Math.min(d.maxHp || 100, d.hp + healAmt * 0.9);
        }
      }
    } else if (sf.doctrine === 'void_stasis') {
      const enemies = game.enemies?.surface || [];
      for (const en of enemies) {
        if (!en || en.hp <= 0) continue;
        const dist = Math.hypot(en.x - sf.centerX, en.y - sf.centerY);
        if (dist <= r + 18) {
          const enAng = Math.atan2(en.y - sf.centerY, en.x - sf.centerX);
          if (isFormationSectorActive(game, enAng)) {
            en.slowTimer = Math.max(en.slowTimer || 0, 0.9);
          }
        }
      }
    }
  }

  return sf;
}

// P0-04：统一护山伤害吸收入口——显式 opts.targetType + 持久攻击上下文一次性结算
export function absorbFormationDamage(game, x, y, dmg, attackerOrCtx = null, opts = null) {
  const safeDmg = Number(dmg);
  if (!game || !Number.isFinite(safeDmg) || safeDmg <= 0) {
    return { absorbed: 0, remainingDmg: Math.max(0, safeDmg || 0), blocked: false, sector: -1, breached: false, counterTriggered: false };
  }
  if (game.activeLayer && game.activeLayer !== 'surface') {
    return { absorbed: 0, remainingDmg: safeDmg, blocked: false, sector: -1, breached: false, counterTriggered: false };
  }

  const isCtx = !!(
    attackerOrCtx && typeof attackerOrCtx === 'object' && (
      'originX' in attackerOrCtx
      || 'incomingSector' in attackerOrCtx
      || 'formationResolved' in attackerOrCtx
      || 'attacker' in attackerOrCtx
      || '_realEnemy' in attackerOrCtx
    )
  );
  const ctx = isCtx ? attackerOrCtx : null;
  const attacker = isCtx ? (ctx._realEnemy || ctx.attacker || null) : attackerOrCtx;

  // P0-04：若同一弹道/爆炸/预警上下文已结算过护山判定，直接返回缓存结果且 0 额外扣盾
  if (ctx && ctx.formationResolved === true) {
    const sec = Number.isInteger(ctx.incomingSector) ? ctx.incomingSector : -1;
    if (ctx.breached) {
      return { absorbed: 0, remainingDmg: safeDmg, blocked: false, sector: sec, breached: true, counterTriggered: false, alreadyResolved: true };
    }
    const rem = Number.isFinite(ctx.remainingDamage)
      ? Math.min(safeDmg, Math.max(0, ctx.remainingDamage))
      : (ctx.blocked ? 0 : safeDmg);
    const abs = Math.max(0, safeDmg - rem);
    return { absorbed: Number(abs.toFixed(2)), remainingDmg: Number(rem.toFixed(2)), blocked: rem <= 0.01, sector: sec, breached: false, counterTriggered: false, alreadyResolved: true };
  }

  const sf = ensureSectFormation(game);
  if (!sf.active || sf.shield <= 0 || sf.radius <= 0) {
    return { absorbed: 0, remainingDmg: safeDmg, blocked: false, sector: -1, breached: false, counterTriggered: false };
  }

  // 支持 opts.impactX / opts.impactY，确保阵外 Boss 锥形吐息/光束命中阵内目标时按落点精准受护
  const targetX = Number.isFinite(opts?.impactX) ? opts.impactX : x;
  const targetY = Number.isFinite(opts?.impactY) ? opts.impactY : y;
  const distTarget = Math.hypot(targetX - sf.centerX, targetY - sf.centerY);
  if (distTarget > sf.radius + 20) {
    return { absorbed: 0, remainingDmg: safeDmg, blocked: false, sector: -1, breached: false, counterTriggered: false };
  }

  // 计算权威攻击来向角与方位扇区（优先持久上下文 originX/originY 或 incomingSector）
  let atkAngle;
  let sector;
  const hasOrigin = ctx && Number.isFinite(ctx.originX) && Number.isFinite(ctx.originY);
  const hasAttackerPos = attacker && Number.isFinite(attacker.x) && Number.isFinite(attacker.y);
  if (ctx && Number.isInteger(ctx.incomingSector) && ctx.incomingSector >= 0 && ctx.incomingSector <= 7) {
    sector = ctx.incomingSector;
    atkAngle = hasOrigin
      ? normalizeAngle0To2Pi(Math.atan2(ctx.originY - sf.centerY, ctx.originX - sf.centerX))
      : sectorCenterAngle(sector);
  } else if (hasOrigin) {
    atkAngle = normalizeAngle0To2Pi(Math.atan2(ctx.originY - sf.centerY, ctx.originX - sf.centerX));
    sector = angleToSector(atkAngle);
  } else if (hasAttackerPos) {
    atkAngle = normalizeAngle0To2Pi(Math.atan2(attacker.y - sf.centerY, attacker.x - sf.centerX));
    sector = angleToSector(atkAngle);
  } else {
    atkAngle = normalizeAngle0To2Pi(Math.atan2(targetY - sf.centerY, targetX - sf.centerX));
    sector = angleToSector(atkAngle);
  }

  // 复用权威判定 isFormationSectorActive：若该扇区失守，攻击直接穿透并锁定上下文
  if (!isFormationSectorActive(game, sectorCenterAngle(sector))) {
    if (ctx) {
      ctx.incomingSector = sector;
      ctx.breached = true;
      ctx.blocked = false;
      ctx.formationResolved = true;
      ctx.remainingDamage = safeDmg;
    }
    return { absorbed: 0, remainingDmg: safeDmg, blocked: false, sector, breached: true, counterTriggered: false };
  }

  // P0-04：彻底取消 18px 邻近误判，仅凭显式 opts.targetType === 'pillar'（或 opts.isPillar）判定灵柱受击分担
  const isPillarTarget = !!(opts && (opts.targetType === 'pillar' || opts.isPillar === true));
  const maxIntercept = isPillarTarget ? safeDmg * 0.35 : safeDmg;

  const docDef = FORMATION_DOCTRINES[sf.doctrine] || FORMATION_DOCTRINES.thunder_counter;
  const eff = docDef.effects?.shieldEfficiency || 1.0;
  const shieldCost = maxIntercept / eff;
  const spent = Math.min(sf.shield, shieldCost);
  const absorbed = Math.min(maxIntercept, spent * eff);
  const remainingDmg = Math.max(0, safeDmg - absorbed);

  sf.shield = Math.max(0, sf.shield - spent);
  sf.hitCooldown = 1.6;
  sf.totalBlocked = (sf.totalBlocked || 0) + Math.round(absorbed);

  if (ctx) {
    ctx.incomingSector = sector;
    ctx.breached = false;
    ctx.blocked = remainingDmg <= 0.01;
    ctx.formationResolved = true;
    ctx.remainingDamage = remainingDmg;
  }

  // 在护罩弧面边缘记录受击局部光纹与裂纹点（供 renderer.js 绘制）
  const rimDist = Math.min(sf.radius, Math.max(sf.radius * 0.88, distTarget));
  const rx = sf.centerX + Math.cos(atkAngle) * rimDist;
  const ry = sf.centerY + Math.sin(atkAngle) * rimDist;
  sf.hitRipples.push({
    x: rx,
    y: ry,
    angle: atkAngle,
    radius: 12,
    maxRadius: absorbed >= 28 ? 58 : 42,
    life: 0.55,
    maxLife: 0.55,
    color: docDef.color,
    heavy: absorbed >= 28,
  });
  if (sf.hitRipples.length > 16) sf.hitRipples.shift();

  // 节流音效反馈
  const now = Number(game.elapsed || 0);
  if (sf.shield <= 0) {
    sf.status = 'depleted';
    game.audio?.play?.('formation_break');
    game.toast?.('护山大阵阵盾已耗尽！可用电池紧急充能或祭出【续阵匣】！', 'warn');
  } else if (now - sf._lastAudioHitAt >= 0.14) {
    sf._lastAudioHitAt = now;
    game.audio?.play?.('formation_hit');
  }

  // 三大阵型受击反制特效
  let counterTriggered = false;
  if (sf.doctrine === 'thunder_counter' && attacker && Number.isFinite(attacker.hp) && attacker.hp > 0) {
    const counterDmg = docDef.effects.counterDmg || 38;
    const distAtk = hasAttackerPos ? Math.hypot(attacker.x - sf.centerX, attacker.y - sf.centerY) : 0;
    if (distAtk <= sf.radius + (docDef.effects.counterRadius || 280)) {
      attacker.hp = Math.max(0, attacker.hp - counterDmg);
      attacker.shredTimer = Math.max(attacker.shredTimer || 0, docDef.effects.shredDur || 3.0);
      attacker.hitFlash = 0.24;
      counterTriggered = true;
      game.effects?.push?.({
        type: 'lightning',
        x1: rx, y1: ry,
        x2: attacker.x, y2: attacker.y,
        color: '#c084fc',
        life: 0.22,
        maxLife: 0.22,
      });
      game.spawnParticles?.(attacker.x, attacker.y, '#c084fc', 8);
    }
  } else if (sf.doctrine === 'void_stasis' && attacker && Number.isFinite(attacker.hp) && attacker.hp > 0) {
    attacker.slowTimer = Math.max(attacker.slowTimer || 0, docDef.effects.slowDur || 2.8);
    counterTriggered = true;
    game.spawnParticles?.(attacker.x, attacker.y, '#38bdf8', 6);
  } else if (sf.doctrine === 'spring_heal' && game.player && game.player.hp > 0) {
    const heal = docDef.effects.blockHeal || 10;
    game.player.hp = Math.min(game.player.maxHp || 110, game.player.hp + heal);
    counterTriggered = true;
  }

  return {
    absorbed: Number(absorbed.toFixed(2)),
    remainingDmg: Number(remainingDmg.toFixed(2)),
    blocked: remainingDmg <= 0.01,
    sector,
    breached: false,
    counterTriggered,
  };
}

function readStrictPositiveIntInv(inv, key) {
  if (!inv || typeof inv !== 'object') return 0;
  if (!Object.prototype.hasOwnProperty.call(inv, key)) return 0;
  const raw = inv[key];
  return (typeof raw === 'number' && Number.isInteger(raw) && raw > 0) ? raw : 0;
}

export function upgradeFormationDoctrine(game, doctrineId) {
  if (!game || typeof doctrineId !== 'string' || !Object.hasOwn(FORMATION_DOCTRINES, doctrineId)) {
    return { ok: false, reason: 'invalid_doctrine' };
  }
  const sf = ensureSectFormation(game);
  const docDef = FORMATION_DOCTRINES[doctrineId];

  if (sf.doctrine === doctrineId) {
    game.toast?.(`护山大阵当前已是【${docDef.icon} ${docDef.name}】！`, 'info');
    return { ok: true, alreadyActive: true, doctrine: doctrineId };
  }

  const alreadyUnlocked = sf.unlockedDoctrines.includes(doctrineId);
  const bypassCost = alreadyUnlocked || !!game._devGodMode;

  if (!bypassCost) {
    const have = readStrictPositiveIntInv(game.inv, 'realm_core');
    if (have < 1) {
      game.toast?.(`升级切换【${docDef.name}】需要 1 枚【秘境阵芯】（当前 ${have}/1）！`, 'warn');
      return { ok: false, reason: 'insufficient_realm_core', need: { realm_core: 1 } };
    }
    game.inv.realm_core = Math.max(0, have - 1);
    sf.unlockedDoctrines.push(doctrineId);
  }

  sf.doctrine = doctrineId;
  evaluateSectFormation(game, true);
  game.audio?.play?.('formation_hum');
  game.toast?.(
    `护山大阵已切换为【${docDef.icon} ${docDef.name}】！${docDef.desc}`,
    'good'
  );
  game.addLog?.(`护山阵法演化：宗门大阵切换至【${docDef.icon} ${docDef.name}】——${docDef.desc}`, 'gold');
  return { ok: true, doctrine: doctrineId, spentCore: !bypassCost };
}

// P1-01：严格校验有限非负整数库存，按实际护盾缺口精确按需耗电（每颗 +220 盾，无 2 颗硬上限）
export function emergencyBatteryCharge(game) {
  if (!game) return { ok: false, reason: 'invalid_game' };
  const sf = evaluateSectFormation(game, true);
  if (!sf.active || sf.maxShield <= 0) {
    game.toast?.('尚未筑成护山大阵（需主殿 + ≥4 根闭合灵柱），无法紧急充能！', 'warn');
    return { ok: false, reason: 'inactive' };
  }
  const deficit = Math.max(0, sf.maxShield - sf.shield);
  if (deficit <= 0.5) {
    game.toast?.('护山大阵阵盾已达满值，无需消耗聚灵电池！', 'info');
    return { ok: false, reason: 'already_full' };
  }

  const available = readStrictPositiveIntInv(game.inv, 'battery');
  const needed = Math.max(1, Math.ceil(deficit / 220));
  const useCount = game._devGodMode ? needed : Math.min(available, needed);
  if (useCount < 1) {
    game.toast?.('紧急充能需要至少 1 颗【聚灵电池】！', 'warn');
    return { ok: false, reason: 'insufficient_battery', gained: 0 };
  }

  if (!game._devGodMode) {
    game.inv.battery = Math.max(0, available - useCount);
  }
  const chargeAmt = useCount * 220;
  const before = sf.shield;
  sf.shield = Math.min(sf.maxShield, sf.shield + chargeAmt);
  const gained = Number((sf.shield - before).toFixed(2));
  sf.hitCooldown = 0;
  if (sf.status === 'depleted' && sf.shield > 0) {
    sf.status = sf.breachedSectors.length > 0 ? 'breached' : (sf.powered ? 'active' : 'no_power');
  }

  const docDef = FORMATION_DOCTRINES[sf.doctrine] || FORMATION_DOCTRINES.thunder_counter;
  sf.hitRipples.push({
    x: sf.centerX,
    y: sf.centerY,
    angle: 0,
    radius: 20,
    maxRadius: Math.max(80, sf.radius * 0.55),
    life: 0.65,
    maxLife: 0.65,
    color: docDef.lineColor || '#38f9d7',
    heavy: true,
  });

  game.audio?.play?.('overclock_on');
  game.audio?.play?.('formation_hum');
  game.toast?.(`紧急燃烧 ${useCount} 颗聚灵电池（每颗 +220 盾）！护山阵盾瞬充 +${Math.round(gained)}（${Math.round(sf.shield)}/${sf.maxShield}）！`, 'good');
  game.addLog?.(`护山应急：按需燃耗 ${useCount} 颗聚灵电池为【${sf.tierName}】急充 +${Math.round(gained)} 阵盾（${Math.round(sf.shield)}/${sf.maxShield}）！`, 'good');
  return { ok: true, reason: 'charged', usedBattery: useCount, gained, shield: sf.shield, maxShield: sf.maxShield };
}

// P1-02：保住强化灵柱真实 maxHp、用 tile.ground 严查水域/作物/已占格并调 markTileDirty、保留未修复 lostPillars、无有效操作不扣道具
export function useFormationPatchBox(game) {
  if (!game) return { ok: false, reason: 'invalid_game' };
  const sf = evaluateSectFormation(game, true);
  const have = readStrictPositiveIntInv(game.inv, 'formation_patch_box');
  if (have < 1 && !game._devGodMode) {
    game.toast?.('背包中没有【续阵匣】（可由同门巧匠杰作获得或在工坊装配）！', 'warn');
    return { ok: false, reason: 'insufficient_patch_box', restoredShield: 0 };
  }

  const world = game.worlds?.surface;
  if (!world) return { ok: false, reason: 'no_world' };

  const fortPillarHp = getFortifiedPillarMaxHp(game);
  const ptx = Number.isFinite(game.player?.x) ? Math.floor(game.player.x / TILE_SIZE) : null;
  const pty = Number.isFinite(game.player?.y) ? Math.floor(game.player.y / TILE_SIZE) : null;

  // 第一阶段预检：识别可修复的受损现存灵柱 + 可安全重构的 lostPillars（保留被阻挡项）
  const repairable = [];
  for (const p of sf.pillars) {
    const tile = getWorldTileSafe(world, p.tx, p.ty, false);
    const b = tile?.building;
    if (isCompletedFriendlyBuilding(b, 'spirit_pillar')) {
      const targetMaxHp = Math.max(
        Number.isFinite(b.maxHp) && b.maxHp > 0 ? b.maxHp : fortPillarHp,
        fortPillarHp
      );
      if (b.hp < targetMaxHp - 0.5) {
        repairable.push({ p, tile, b, targetMaxHp });
      }
    }
  }

  const rebuildable = [];
  const remainingLost = [];
  for (const lp of sf.lostPillars) {
    const tile = getWorldTileSafe(world, lp.tx, lp.ty, true);
    const standingHere = ptx !== null && pty !== null && lp.tx === ptx && lp.ty === pty;
    if (!standingHere && !isTileBlockedForPillar(tile)) {
      rebuildable.push({ lp, tile });
    } else {
      remainingLost.push(lp);
    }
  }

  const needsShield = sf.active && sf.maxShield > 0 && sf.shield < sf.maxShield - 0.5;
  if (repairable.length === 0 && rebuildable.length === 0 && !needsShield) {
    const reason = remainingLost.length > 0 ? 'rebuild_tiles_blocked' : 'nothing_to_repair';
    const msg = remainingLost.length > 0
      ? '断柱原址当前被水域、作物、建筑或角色占据，暂无法使用【续阵匣】重构！'
      : '护山大阵完好无损且阵盾全满，无需消耗【续阵匣】！';
    game.toast?.(msg, 'info');
    return { ok: false, reason, blockedLostCount: remainingLost.length };
  }

  // 第二阶段提交：确定有真实收益后扣 1 份续阵匣并落盘修复
  if (!game._devGodMode) {
    game.inv.formation_patch_box = Math.max(0, have - 1);
  }

  let repairedCount = 0;
  for (const { p, tile, b, targetMaxHp } of repairable) {
    b.maxHp = targetMaxHp;
    b.hp = targetMaxHp;
    markTileDirty(world, tile);
    repairedCount++;
    game.spawnParticles?.(p.x, p.y, '#38f9d7', 8);
  }

  let rebuiltCount = 0;
  for (const { lp, tile } of rebuildable) {
    tile.building = { id: 'spirit_pillar', dir: 0, hp: fortPillarHp, maxHp: fortPillarHp };
    markTileDirty(world, tile);
    world._powerGridDirty = true;
    world._formationDirty = true;
    rebuiltCount++;
    game.spawnParticles?.(lp.x, lp.y, '#fde047', 14);
  }

  sf.lostPillars = remainingLost;
  evaluateSectFormation(game, true);

  let restoredShield = 0;
  if (sf.active && sf.maxShield > 0) {
    const add = sf.maxShield * 0.45;
    const before = sf.shield;
    sf.shield = Math.min(sf.maxShield, sf.shield + add);
    restoredShield = Number((sf.shield - before).toFixed(2));
    sf.hitCooldown = 0;
  }

  game.audio?.play?.('formation_hum');
  const remHint = remainingLost.length > 0 ? `（另有 ${remainingLost.length} 处断柱原址受阻待清理）` : '';
  game.toast?.(
    `【续阵匣】显威！重筑 ${rebuiltCount} 根断柱、修补 ${repairedCount} 根灵柱，回复 +${Math.round(restoredShield)} 阵盾${remHint}！`,
    'good'
  );
  game.addLog?.(
    `续阵救急：祭出同门奇器【续阵匣】，重筑 ${rebuiltCount} 柱、修补 ${repairedCount} 柱并回复 45% 阵盾（+${Math.round(restoredShield)}）${remHint}！`,
    'gold'
  );
  return {
    ok: true,
    reason: 'patched',
    rebuiltCount,
    repairedCount,
    remainingLostCount: remainingLost.length,
    restoredShield,
    shield: sf.shield,
    maxShield: sf.maxShield,
  };
}

// ============================================================================
// v2.9 四大关隘【镇山关楼】电网局部能量护盾 & 护山大阵共鸣联防
// ============================================================================

function _ensurePassGatehouseRecord(sf, passId) {
  if (!sf.gatehouses || typeof sf.gatehouses !== 'object' || Array.isArray(sf.gatehouses)) {
    sf.gatehouses = {};
  }
  if (!Object.prototype.hasOwnProperty.call(sf.gatehouses, passId) || !sf.gatehouses[passId] || typeof sf.gatehouses[passId] !== 'object') {
    sf.gatehouses[passId] = { shield: 0, hitCooldown: 0, totalBlocked: 0, commissionedOnce: false };
  }
  const gh = sf.gatehouses[passId];
  if (!Number.isFinite(gh.shield) || gh.shield < 0) gh.shield = 0;
  if (!Number.isFinite(gh.hitCooldown) || gh.hitCooldown < 0) gh.hitCooldown = 0;
  if (!Number.isFinite(gh.totalBlocked) || gh.totalBlocked < 0) gh.totalBlocked = 0;
  gh.commissionedOnce = !!gh.commissionedOnce;
  return gh;
}

const _PASS_DEFAULT_OFFSETS = Object.freeze({
  north: { dx: 0, dy: -22 },
  east: { dx: 22, dy: 0 },
  south: { dx: 0, dy: 22 },
  west: { dx: -22, dy: 0 },
});

function _getCanonicalPassSamplePoints(world, passId) {
  const pts = [];
  const pass = world ? getPass(world, passId) : null;
  if (pass) {
    if (Array.isArray(pass.gateSockets)) {
      for (const s of pass.gateSockets) {
        const sx = s?.tx ?? s?.x;
        const sy = s?.ty ?? s?.y;
        if (Number.isFinite(sx) && Number.isFinite(sy)) pts.push({ x: sx, y: sy });
      }
    }
    if (Array.isArray(pass.centerline)) {
      for (const c of pass.centerline) {
        const cx = c?.tx ?? c?.x;
        const cy = c?.ty ?? c?.y;
        if (Number.isFinite(cx) && Number.isFinite(cy)) pts.push({ x: cx, y: cy });
      }
    }
    for (const anc of [pass.innerAnchor, pass.outerAnchor]) {
      const ax = anc?.tx ?? anc?.x;
      const ay = anc?.ty ?? anc?.y;
      if (Number.isFinite(ax) && Number.isFinite(ay)) pts.push({ x: ax, y: ay });
    }
  }
  if (pts.length === 0) {
    const sx = Number.isFinite(world?.spawnX) ? world.spawnX : 44;
    const sy = Number.isFinite(world?.spawnY) ? world.spawnY : 44;
    const off = _PASS_DEFAULT_OFFSETS[passId] || _PASS_DEFAULT_OFFSETS.south;
    pts.push({ x: sx + off.dx, y: sy + off.dy });
  }
  return pts;
}

function _minDistSqToPassPoints(tx, ty, pts) {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const dx = tx - pts[i].x;
    const dy = ty - pts[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) best = d2;
  }
  return best;
}

/**
 * v3.5.0 权威统一四关归属纯函数（供 formation.js / passSiege.js / entities.js 唯一共享）：
 * - 基于欧氏平方距离并按 1e-6 量化去浮点抖动；
 * - 等距点严格按确定性顺序 CANONICAL_PASS_ORDER（north → east → south → west）裁决，彻底杜绝跨关双重归属！
 */
export function resolveCanonicalPassId(world, tx, ty, opts = null) {
  if (!Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const maxDistTiles = Number.isFinite(opts?.maxDistTiles)
    ? Math.max(0, opts.maxDistTiles)
    : (opts?.maxDistTiles === Infinity ? Infinity : 8);
  const maxDistSq = maxDistTiles === Infinity ? Infinity : (maxDistTiles * maxDistTiles);

  let bestPassId = null;
  let bestQuantD2 = Infinity;
  for (let i = 0; i < CANONICAL_PASS_ORDER.length; i++) {
    const pid = CANONICAL_PASS_ORDER[i];
    const pts = _getCanonicalPassSamplePoints(world, pid);
    const d2 = _minDistSqToPassPoints(tx, ty, pts);
    if (d2 > maxDistSq + 1e-9) continue;
    const q = Math.round(d2 * 1e6);
    if (q < bestQuantD2) {
      bestQuantD2 = q;
      bestPassId = pid;
    }
  }
  return bestPassId;
}

/** 手动失效四关城防建筑扫描缓存 */
export function invalidatePassStructureCache(world) {
  if (world && typeof world === 'object') {
    world._passStructureCacheDirty = true;
    world._passStructureCache = null;
  }
}

function _computePassSocketDigest(world) {
  if (!world) return '';
  let sig = '';
  for (let i = 0; i < CANONICAL_PASS_ORDER.length; i++) {
    const pass = getPass(world, CANONICAL_PASS_ORDER[i]);
    if (!pass || !Array.isArray(pass.gateSockets)) continue;
    for (let j = 0; j < pass.gateSockets.length; j++) {
      const pt = pass.gateSockets[j];
      if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
      const b = getWorldTileSafe(world, pt.x, pt.y, false)?.building;
      sig += b ? `${pt.x},${pt.y}:${b.id}:${b.blueprint ? 1 : 0}:${b.hostile ? 1 : 0}:${b.hp > 0 ? 1 : 0};` : `${pt.x},${pt.y}:0;`;
    }
  }
  return sig;
}

function _scanAllPassGatehousesCached(world) {
  const empty = {
    byPass: {
      north: { pass: null, gatehouses: [], bells: [] },
      east: { pass: null, gatehouses: [], bells: [] },
      south: { pass: null, gatehouses: [], bells: [] },
      west: { pass: null, gatehouses: [], bells: [] },
    },
  };
  if (!world) return empty;

  const bVer = Number.isFinite(world._buildingVersion) ? world._buildingVersion : 0;
  const coordsSize = world._buildingCoords?.size ?? 0;
  const socketDigest = _computePassSocketDigest(world);
  const cache = world._passStructureCache;
  const cacheValid = Boolean(
    cache
    && !world._passStructureCacheDirty
    && !world._formationDirty
    && cache.bVer === bVer
    && cache.coordsSize === coordsSize
    && cache.socketDigest === socketDigest
  );

  if (cacheValid) {
    world._passScanCacheHits = (world._passScanCacheHits || 0) + 1;
    // O(关楼数) 轻量同步最新气血，避免为读 HP 而重扫全图建筑集合
    for (const pid of CANONICAL_PASS_ORDER) {
      const bucket = cache.byPass[pid];
      for (const rec of bucket.gatehouses) {
        const b = getWorldTileSafe(world, rec.tx, rec.ty, false)?.building;
        if (b && isCompletedFriendlyBuilding(b, 'pass_gatehouse')) {
          rec.hp = b.hp;
        }
      }
      for (const rec of bucket.bells) {
        const b = getWorldTileSafe(world, rec.tx, rec.ty, false)?.building;
        if (b && isCompletedFriendlyBuilding(b, 'warning_bell')) {
          rec.hp = b.hp;
        }
      }
    }
    return cache;
  }

  world._passScanCacheRebuilds = (world._passScanCacheRebuilds || 0) + 1;
  world._passStructureCacheDirty = false;

  const byPass = {};
  for (const pid of CANONICAL_PASS_ORDER) {
    byPass[pid] = { pass: getPass(world, pid), gatehouses: [], bells: [] };
  }
  const visited = new Set();

  const inspectTile = (tx, ty) => {
    const key = `${tx},${ty}`;
    if (visited.has(key)) return;
    visited.add(key);
    const tile = getWorldTileSafe(world, tx, ty, false);
    const b = tile?.building;
    if (!b) return;
    const isGh = isCompletedFriendlyBuilding(b, 'pass_gatehouse');
    const isBell = !isGh && isCompletedFriendlyBuilding(b, 'warning_bell');
    if (!isGh && !isBell) return;

    const ownerPassId = resolveCanonicalPassId(world, tx, ty, { maxDistTiles: 8 });
    if (!ownerPassId || !byPass[ownerPassId]) return;

    const rec = {
      tx,
      ty,
      x: tx * TILE_SIZE + 16,
      y: ty * TILE_SIZE + 16,
      hp: b.hp,
      maxHp: Number.isFinite(b.maxHp) && b.maxHp > 0 ? b.maxHp : (BUILDINGS[b.id]?.hp || 400),
    };
    if (isGh) byPass[ownerPassId].gatehouses.push(rec);
    else byPass[ownerPassId].bells.push(rec);
  };

  const coords = world._buildingCoords;
  if (coords && typeof coords[Symbol.iterator] === 'function' && coords.size > 0) {
    for (const key of coords) {
      if (typeof key !== 'string') continue;
      const comma = key.indexOf(',');
      if (comma < 0) continue;
      const tx = Number(key.slice(0, comma));
      const ty = Number(key.slice(comma + 1));
      if (Number.isFinite(tx) && Number.isFinite(ty)) inspectTile(tx, ty);
    }
    for (const pid of CANONICAL_PASS_ORDER) {
      const pass = byPass[pid].pass;
      for (const pt of (pass?.gateSockets || [])) {
        if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) inspectTile(pt.x, pt.y);
      }
    }
  } else {
    for (const pid of CANONICAL_PASS_ORDER) {
      const pass = byPass[pid].pass;
      if (!pass) continue;
      const seeds = [...(pass.gateSockets || []), ...(pass.centerline || [])];
      for (const pt of seeds) {
        if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
        for (let dy = -6; dy <= 6; dy++) {
          for (let dx = -6; dx <= 6; dx++) {
            inspectTile(pt.x + dx, pt.y + dy);
          }
        }
      }
    }
  }

  const nextCache = { bVer, coordsSize, socketDigest, byPass };
  world._passStructureCache = nextCache;
  return nextCache;
}

function _scanPassGatehouses(world, passId) {
  if (!world || !VALID_PASS_IDS.has(passId)) return { pass: null, gatehouses: [], bells: [] };
  const cached = _scanAllPassGatehousesCached(world);
  return cached.byPass[passId] || { pass: getPass(world, passId), gatehouses: [], bells: [] };
}

function _updatePassGatehouses(game, dt) {
  const world = game?.worlds?.surface;
  if (!world) return;
  const sf = ensureSectFormation(game);
  for (const passId of CANONICAL_PASS_ORDER) {
    const st = getGatehouseDefenseState(game, passId);
    const gh = _ensurePassGatehouseRecord(sf, passId);
    if (!st.active) {
      gh.shield = 0;
      gh.hitCooldown = 0;
      continue;
    }
    // 首次通电启动 65% 初始护盾严格仅在模拟 update 中执行，绝不混入纯状态查询函数！
    if (!gh.commissionedOnce && st.powered) {
      gh.commissionedOnce = true;
      if (gh.shield < st.maxShield * 0.65) {
        gh.shield = Math.round(st.maxShield * 0.65);
      }
    }
    if (gh.hitCooldown > 0) {
      gh.hitCooldown = Math.max(0, gh.hitCooldown - dt);
    }
    if (st.powered) {
      if (gh.hitCooldown <= 0 && gh.shield < st.maxShield) {
        gh.shield = Math.min(st.maxShield, gh.shield + st.rechargeRate * dt);
      }
    } else if (gh.shield > 0) {
      gh.shield = Math.max(0, gh.shield - 6 * dt);
    }
    gh.shield = Math.min(st.maxShield, Math.max(0, gh.shield));
  }
}

/** v3.5.0 纯函数读取关楼防御状态（零状态变更、绝不暗中补盾至 65%！） */
export function getGatehouseDefenseState(game, passId) {
  if (!game || typeof passId !== 'string' || !VALID_PASS_IDS.has(passId)) {
    return {
      passId: typeof passId === 'string' ? passId : '',
      passName: '',
      active: false,
      gatehouseCount: 0,
      gatehouses: [],
      bellCount: 0,
      hasWarningBell: false,
      shield: 0,
      maxShield: 0,
      powerReq: 0,
      powerRatio: 0,
      powered: false,
      rechargeRate: 0,
      linkedToFormation: false,
      doctrine: null,
      hitCooldown: 0,
      totalBlocked: 0,
      status: 'inactive',
    };
  }

  const sf = game.sectFormation || null;
  const world = game.worlds?.surface;
  const { pass, gatehouses, bells } = _scanPassGatehouses(world, passId);
  const rawGh = (sf?.gatehouses && Object.prototype.hasOwnProperty.call(sf.gatehouses, passId))
    ? sf.gatehouses[passId]
    : null;
  const gatehouseCount = gatehouses.length;
  const bellCount = bells.length;
  const active = gatehouseCount > 0;

  // 唯一消费权威电网 game.power.formationRatio 与 game.power.surplus
  const ratio = clamp01(game.power?.formationRatio ?? 0);
  const surplus = Number.isFinite(game.power?.surplus) ? Math.max(0, game.power.surplus) : 0;
  const powered = active && ratio >= 0.5;

  const sectorIdx = PASS_SECTOR_INDEX[passId];
  const sfActive = Boolean(sf?.active);
  const sfPowered = sfActive && ratio >= 0.5;
  const linkedToFormation = !!(
    active
    && sfActive
    && sfPowered
    && (Number(sf?.shield) || 0) > 0
    && isFormationSectorActive(game, sectorCenterAngle(sectorIdx))
  );

  const mwBonus = getMasterworkPassiveBonuses(game);
  const mwCapMult = Number.isFinite(mwBonus?.formationCapMult)
    ? Math.max(1, mwBonus.formationCapMult)
    : (Number.isFinite(mwBonus?.formationShieldMult) ? Math.max(1, mwBonus.formationShieldMult) : 1.0);

  let maxShield = 0;
  if (active) {
    const baseCap = Math.min(860, 320 + Math.max(0, gatehouseCount - 1) * 180);
    const linkMult = linkedToFormation ? 1.35 : 1.0;
    maxShield = Math.round(baseCap * linkMult * mwCapMult);
  }
  const curShield = active
    ? Math.min(maxShield, Math.max(0, Number(rawGh?.shield) || 0))
    : 0;
  const curHitCd = Math.max(0, Number(rawGh?.hitCooldown) || 0);
  const curTotalBlocked = Math.max(0, Number(rawGh?.totalBlocked) || 0);

  const rechargeRate = powered
    ? Number(Math.min(48, (8 + surplus * 0.25) * ratio * (linkedToFormation ? 1.4 : 1.0)).toFixed(2))
    : 0;
  const powerReq = gatehouseCount * (BUILDINGS.pass_gatehouse?.powerUse || 8);

  let status = 'inactive';
  if (active) {
    if (curShield <= 0) status = powered ? 'depleted' : 'no_power';
    else if (!powered) status = 'no_power';
    else if (linkedToFormation) status = 'linked';
    else status = 'active';
  }

  return {
    passId,
    passName: pass?.name || passId,
    active,
    gatehouseCount,
    gatehouses,
    bellCount,
    hasWarningBell: bellCount > 0,
    shield: Number(curShield.toFixed(2)),
    maxShield,
    powerReq,
    powerRatio: Number(ratio.toFixed(3)),
    powered,
    rechargeRate,
    linkedToFormation,
    doctrine: linkedToFormation ? (sf?.doctrine || null) : null,
    hitCooldown: curHitCd,
    totalBlocked: Math.round(curTotalBlocked),
    status,
  };
}

/** 纯查询别名（兼容外部调用 getPassDefenseStatus） */
export const getPassDefenseStatus = getGatehouseDefenseState;

export function absorbGatehouseDamage(game, passId, dmg, attacker = null) {
  const safeDmg = Number(dmg);
  if (!game || typeof passId !== 'string' || !VALID_PASS_IDS.has(passId) || !Number.isFinite(safeDmg) || safeDmg <= 0) {
    return {
      absorbed: 0,
      remainingDmg: Math.max(0, Number.isFinite(safeDmg) ? safeDmg : 0),
      blocked: false,
      passId: typeof passId === 'string' ? passId : '',
      linkedToFormation: false,
      shield: 0,
      maxShield: 0,
      counterTriggered: false,
    };
  }

  const sf = ensureSectFormation(game);
  const state = getGatehouseDefenseState(game, passId);
  const gh = _ensurePassGatehouseRecord(sf, passId);

  if (!state.active || gh.shield <= 0) {
    return {
      absorbed: 0,
      remainingDmg: safeDmg,
      blocked: false,
      passId,
      linkedToFormation: state.linkedToFormation,
      shield: 0,
      maxShield: state.maxShield,
      counterTriggered: false,
    };
  }

  const docDef = state.linkedToFormation
    ? (FORMATION_DOCTRINES[sf.doctrine] || FORMATION_DOCTRINES.thunder_counter)
    : null;
  const eff = (docDef && sf.doctrine === 'spring_heal') ? (docDef.effects?.shieldEfficiency || 1.15) : 1.0;
  const shieldCost = safeDmg / eff;
  const spent = Math.min(gh.shield, shieldCost);
  const absorbed = Math.min(safeDmg, spent * eff);
  const remainingDmg = Math.max(0, safeDmg - absorbed);

  gh.shield = Math.max(0, gh.shield - spent);
  gh.hitCooldown = 1.6;
  gh.totalBlocked = (gh.totalBlocked || 0) + Math.round(absorbed);

  // 记录关口护盾受击波纹供 renderer 绘制
  const anchor = state.gatehouses[0];
  if (anchor) {
    sf.hitRipples.push({
      x: anchor.x,
      y: anchor.y,
      angle: sectorCenterAngle(PASS_SECTOR_INDEX[passId]),
      radius: 12,
      maxRadius: absorbed >= 28 ? 52 : 38,
      life: 0.5,
      maxLife: 0.5,
      color: docDef?.color || '#38bdf8',
      heavy: absorbed >= 28,
    });
    if (sf.hitRipples.length > 16) sf.hitRipples.shift();
  }

  const now = Number(game.elapsed || 0);
  if (gh.shield <= 0) {
    game.audio?.play?.('formation_break');
    game.toast?.(`【${state.passName}】镇山关楼护盾告破！`, 'warn');
  } else if (now - sf._lastAudioHitAt >= 0.14) {
    sf._lastAudioHitAt = now;
    game.audio?.play?.('formation_hit');
  }

  // 与护山大阵共鸣联防时，关楼同步继承大阵阵型反制效果
  const onSurface = !game.activeLayer || game.activeLayer === 'surface';
  let counterTriggered = false;
  if (state.linkedToFormation && docDef) {
    if (sf.doctrine === 'thunder_counter' && attacker && Number.isFinite(attacker.hp) && attacker.hp > 0) {
      attacker.hp = Math.max(0, attacker.hp - 28);
      attacker.shredTimer = Math.max(attacker.shredTimer || 0, 2.5);
      attacker.hitFlash = 0.22;
      counterTriggered = true;
      if (onSurface && anchor && Number.isFinite(attacker.x) && Number.isFinite(attacker.y)) {
        game.effects?.push?.({
          type: 'lightning',
          x1: anchor.x, y1: anchor.y,
          x2: attacker.x, y2: attacker.y,
          color: '#c084fc',
          life: 0.20,
          maxLife: 0.20,
        });
      }
      if (onSurface) game.spawnParticles?.(attacker.x, attacker.y, '#c084fc', 6);
    } else if (sf.doctrine === 'void_stasis' && attacker && Number.isFinite(attacker.hp) && attacker.hp > 0) {
      attacker.slowTimer = Math.max(attacker.slowTimer || 0, 2.4);
      counterTriggered = true;
      if (onSurface) game.spawnParticles?.(attacker.x, attacker.y, '#38bdf8', 5);
    } else if (sf.doctrine === 'spring_heal' && onSurface && game.player && game.player.hp > 0) {
      game.player.hp = Math.min(game.player.maxHp || 110, game.player.hp + 8);
      counterTriggered = true;
    }
  }

  return {
    absorbed: Number(absorbed.toFixed(2)),
    remainingDmg: Number(remainingDmg.toFixed(2)),
    blocked: remainingDmg <= 0.01,
    passId,
    linkedToFormation: state.linkedToFormation,
    shield: Number(gh.shield.toFixed(2)),
    maxShield: state.maxShield,
    counterTriggered,
  };
}

// ============================================================================
// v3.0 3×3 巨构【周天护界星穹塔】天穹护盾网络 & 轨道光矛半空拦截接口
// ============================================================================

const PLANETARY_DOME_RADIUS_TILES = 42;
const PLANETARY_DOME_BASE_SHIELD = 1200;
const PLANETARY_DOME_EXTRA_SHIELD = 600;
const PLANETARY_DOME_MAX_SHIELD = 2400;
const PLANETARY_DOME_POWER_REQ = 80;

function _scanPlanetaryDomes(game) {
  const domes = [];
  const seenKeys = new Set();

  const registerDome = (id, cxTx, cyTx, hp, maxHp) => {
    if (!Number.isFinite(cxTx) || !Number.isFinite(cyTx)) return;
    const tx = Math.floor(cxTx);
    const ty = Math.floor(cyTx);
    const dedupeKey = id ? `id:${id}` : `pos:${Math.round(tx / 3)},${Math.round(ty / 3)}`;
    if (seenKeys.has(dedupeKey) || seenKeys.has('at:'+tx+','+ty)) return;
    seenKeys.add(dedupeKey);
    seenKeys.add('at:'+tx+','+ty);
    domes.push({
      id: id || `planetary_dome_${tx}_${ty}`,
      tx,
      ty,
      x: tx * TILE_SIZE + 16,
      y: ty * TILE_SIZE + 16,
      radiusTiles: PLANETARY_DOME_RADIUS_TILES,
      radiusPx: PLANETARY_DOME_RADIUS_TILES * TILE_SIZE,
      hp: Number.isFinite(hp) ? hp : 3000,
      maxHp: Number.isFinite(maxHp) && maxHp > 0 ? maxHp : 3000,
    });
  };

  // 来源 1：js/megastructures.js 托管的多格巨构列表（严格兼容规范 kind/id/anchorTx/anchorTy/width/height/commissioned 字段）
  const megaRoot = game?.megastructures;
  const megaList = Array.isArray(megaRoot)
    ? megaRoot
    : (Array.isArray(megaRoot?.structures)
      ? megaRoot.structures
      : (Array.isArray(megaRoot?.list)
        ? megaRoot.list
        : (Array.isArray(megaRoot?.items) ? megaRoot.items : [])));

  for (const s of megaList) {
    if (!s || typeof s !== 'object' || s.destroyed === true || s.hostile || s.dormant || s.powered === false) continue;
    const kind = s.kind || s.type || s.defId || s.buildingId || s.id;
    if (kind !== 'planetary_dome') continue;
    if (s.hp !== undefined && !(typeof s.hp === 'number' && Number.isFinite(s.hp) && s.hp > 0)) continue;

    // P1-09 / P1-10：规范 megastructures.js 实体必须以 commissioned === true 判定竣工，严禁把未完工的 Stage 3 当成已启阵！
    const completed = typeof s.commissioned === 'boolean'
      ? (s.commissioned === true)
      : (s.completed === true
        || s.status === 'active'
        || s.status === 'completed'
        || s.status === 'operational'
        || s.state === 'active'
        || s.state === 'completed');
    if (!completed) continue;

    const w = Number.isFinite(s.width) ? s.width : (Number.isFinite(s.w) ? s.w : 3);
    const h = Number.isFinite(s.height) ? s.height : (Number.isFinite(s.h) ? s.h : 3);
    const baseTx = Number.isFinite(s.anchorTx)
      ? s.anchorTx + Math.floor(w / 2)
      : (Number.isFinite(s.centerTx)
        ? s.centerTx
        : (Number.isFinite(s.tx)
          ? s.tx + Math.floor(w / 2)
          : (Number.isFinite(s.originTx)
            ? s.originTx + Math.floor(w / 2)
            : (Number.isFinite(s.x) ? s.x : null))));
    const baseTy = Number.isFinite(s.anchorTy)
      ? s.anchorTy + Math.floor(h / 2)
      : (Number.isFinite(s.centerTy)
        ? s.centerTy
        : (Number.isFinite(s.ty)
          ? s.ty + Math.floor(h / 2)
          : (Number.isFinite(s.originTy)
            ? s.originTy + Math.floor(h / 2)
            : (Number.isFinite(s.y) ? s.y : null))));
    if (baseTx === null || baseTy === null) continue;
    const uniqueId = (typeof s.id === 'string' && s.id && s.id !== 'planetary_dome')
      ? s.id
      : (s.uid || s.instanceId || s.structureId || null);
    registerDome(uniqueId, baseTx, baseTy, s.hp, s.maxHp);
  }

  // 来源 2：地表建筑索引/瓦片直接放置的已竣工 planetary_dome（3×3 占位按 megaId/structureId 或主格去重）
  const world = game?.worlds?.surface;
  if (world) {
    const inspectDomeTile = (tx, ty) => {
      const tile = getWorldTileSafe(world, tx, ty, false);
      const b = tile?.building;
      if (!b || !isCompletedFriendlyBuilding(b, 'planetary_dome')) return;
      if (typeof b.commissioned === 'boolean') {
        if (!b.commissioned) return;
      } else if (b.stage !== undefined && Number(b.stage) < 3) {
        return;
      }
      // 若为 3×3 占位的副格，仅以中心/原点或 structureId 记一次
      const sid = b.megaId || b.structureId || b.instanceId || null;
      const w = Number.isFinite(b.width) ? b.width : (Number.isFinite(b.w) ? b.w : 3);
      const h = Number.isFinite(b.height) ? b.height : (Number.isFinite(b.h) ? b.h : 3);
      const cx = Number.isFinite(b.anchorTx)
        ? b.anchorTx + Math.floor(w / 2)
        : (Number.isFinite(b.centerTx) ? b.centerTx : (Number.isFinite(b.originTx) ? b.originTx + 1 : tx));
      const cy = Number.isFinite(b.anchorTy)
        ? b.anchorTy + Math.floor(h / 2)
        : (Number.isFinite(b.centerTy) ? b.centerTy : (Number.isFinite(b.originTy) ? b.originTy + 1 : ty));
      registerDome(sid, cx, cy, b.hp, b.maxHp);
    };

    const coords = world._buildingCoords;
    if (coords && typeof coords[Symbol.iterator] === 'function' && coords.size > 0) {
      for (const key of coords) {
        if (typeof key !== 'string') continue;
        const parts = key.split(',');
        if (parts.length !== 2) continue;
        const tx = Number(parts[0]);
        const ty = Number(parts[1]);
        if (Number.isFinite(tx) && Number.isFinite(ty)) inspectDomeTile(tx, ty);
      }
    } else if (Array.isArray(world.tiles)) {
      for (let ty = 0; ty < world.tiles.length; ty++) {
        const row = world.tiles[ty];
        if (!Array.isArray(row)) continue;
        for (let tx = 0; tx < row.length; tx++) {
          if (row[tx]?.building?.id === 'planetary_dome') inspectDomeTile(tx, ty);
        }
      }
    }
  }

  return domes;
}

/** 评估并刷新 3×3 巨构【周天护界星穹塔】天穹护盾与四关联防拦截网状态 */
export function getPlanetaryDomeState(game) {
  if (!game || typeof game !== 'object') return _createDefaultPlanetaryDome();
  const sf = ensureSectFormation(game);
  const pd = sf.planetaryDome || (sf.planetaryDome = _createDefaultPlanetaryDome());
  const domes = _scanPlanetaryDomes(game);
  const domeCount = domes.length;
  const active = domeCount > 0;

  // 唯一消费权威电网 game.power.formationRatio 与 surplus
  const ratio = clamp01(game.power?.formationRatio ?? (game.power?.gen > 0 ? 1 : 0));
  const surplus = Number.isFinite(game.power?.surplus) ? Math.max(0, game.power.surplus) : 0;
  const powered = active && ratio >= 0.5;
  const linkedFormation = !!(active && sf.active && sf.powered && sf.shield > 0);

  let linkedGatehouseCount = 0;
  if (active) {
    for (const pid of VALID_PASS_IDS) {
      const gs = getGatehouseDefenseState(game, pid);
      if (gs.active && gs.powered && gs.shield > 0) linkedGatehouseCount++;
    }
  }

  const mwBonus = getMasterworkPassiveBonuses(game);
  const mwCapMult = Number.isFinite(mwBonus?.formationCapMult)
    ? Math.max(1, mwBonus.formationCapMult)
    : (Number.isFinite(mwBonus?.formationShieldMult) ? Math.max(1, mwBonus.formationShieldMult) : 1.0);

  let maxShield = 0;
  if (active) {
    const baseCap = Math.min(PLANETARY_DOME_MAX_SHIELD, PLANETARY_DOME_BASE_SHIELD + Math.max(0, domeCount - 1) * PLANETARY_DOME_EXTRA_SHIELD);
    const formationMult = linkedFormation ? 1.3 : 1.0;
    const gatehouseBonus = linkedGatehouseCount * 120;
    maxShield = Math.round((baseCap * formationMult + gatehouseBonus) * mwCapMult);
    if (!pd.commissionedOnce && powered) {
      pd.commissionedOnce = true;
      if (pd.shield < maxShield * 0.7) {
        pd.shield = Math.round(maxShield * 0.7);
      }
    }
    pd.shield = Math.min(maxShield, Math.max(0, Number.isFinite(pd.shield) ? pd.shield : 0));
  } else {
    pd.shield = 0;
  }

  const powerReq = domeCount * (BUILDINGS.planetary_dome?.powerUse || PLANETARY_DOME_POWER_REQ);
  const rechargeRate = powered
    ? Number(Math.min(110, (22 + surplus * 0.65) * ratio * (linkedFormation ? 1.25 : 1.0)).toFixed(2))
    : 0;

  let status = 'inactive';
  if (active) {
    if (pd.shield <= 0) status = powered ? 'depleted' : 'no_power';
    else if (!powered) status = 'no_power';
    else if (linkedFormation) status = 'linked';
    else status = 'active';
  }

  pd.active = active;
  pd.domeCount = domeCount;
  pd.domes = domes;
  pd.maxShield = maxShield;
  pd.powerReq = powerReq;
  pd.powerRatio = Number(ratio.toFixed(3));
  pd.powered = powered;
  pd.rechargeRate = rechargeRate;
  pd.linkedFormation = linkedFormation;
  pd.linkedGatehouseCount = linkedGatehouseCount;
  pd.coverageRadiusTiles = PLANETARY_DOME_RADIUS_TILES;
  pd.coverageRadiusPx = PLANETARY_DOME_RADIUS_TILES * TILE_SIZE;
  pd.status = status;

  return {
    active,
    domeCount,
    domes,
    shield: Number(pd.shield.toFixed(2)),
    maxShield,
    powerReq,
    powerRatio: pd.powerRatio,
    powered,
    rechargeRate,
    linkedFormation,
    linkedGatehouseCount,
    coverageRadiusTiles: pd.coverageRadiusTiles,
    coverageRadiusPx: pd.coverageRadiusPx,
    hitCooldown: pd.hitCooldown,
    totalOrbitalIntercepted: Math.round(pd.totalOrbitalIntercepted || 0),
    totalOrbitalDamageBlocked: Math.round(pd.totalOrbitalDamageBlocked || 0),
    interceptBeams: pd.interceptBeams,
    status,
  };
}

function _updatePlanetaryDome(game, dt) {
  if (!game || !Number.isFinite(dt) || dt <= 0) return;
  const sf = ensureSectFormation(game);
  const pd = sf.planetaryDome || (sf.planetaryDome = _createDefaultPlanetaryDome());

  if (Array.isArray(pd.interceptBeams) && pd.interceptBeams.length > 0) {
    for (let i = pd.interceptBeams.length - 1; i >= 0; i--) {
      pd.interceptBeams[i].life -= dt;
      if (pd.interceptBeams[i].life <= 0) pd.interceptBeams.splice(i, 1);
    }
  }

  const st = getPlanetaryDomeState(game);
  if (!st.active) {
    pd.shield = 0;
    pd.hitCooldown = 0;
    return;
  }
  if (pd.hitCooldown > 0) {
    pd.hitCooldown = Math.max(0, pd.hitCooldown - dt);
  }
  if (st.powered) {
    if (pd.hitCooldown <= 0 && pd.shield < st.maxShield) {
      pd.shield = Math.min(st.maxShield, pd.shield + st.rechargeRate * dt);
    }
  } else if (pd.shield > 0) {
    pd.shield = Math.max(0, pd.shield - 10 * dt);
  }
}

/**
 * v3.0 轨道光矛 / 天基炮击半空拦截权威入口（供 js/orbitalDescent.js 与 js/raidDirector.js 调用）：
 * 三层协同联防：1) 3×3【周天护界星穹塔】天穹护盾 → 2) 邻近关隘【镇山关楼】护盾 → 3) 【护山八卦大阵】阵盾。
 * 返回 { intercepted, partial, absorbed, remainingDmg, damageRatio, source, ... }；
 * intercepted === true 时表示轨道打击被彻底半空截断，调用方必须中止地表移山/蒸海地形改写与毁伤！
 */
export function tryInterceptOrbitalStrike(game, tx, ty, dmg = 450, opts = {}) {
  const safeDmg = Number(dmg);
  const unit = opts?.unit === 'px' ? 'px' : 'tile';
  const tileX = Number.isFinite(tx) ? (unit === 'px' ? Math.floor(tx / TILE_SIZE) : Math.floor(tx)) : 44;
  const tileY = Number.isFinite(ty) ? (unit === 'px' ? Math.floor(ty / TILE_SIZE) : Math.floor(ty)) : 44;
  const x = unit === 'px' && Number.isFinite(tx) ? tx : (tileX * TILE_SIZE + 16);
  const y = unit === 'px' && Number.isFinite(ty) ? ty : (tileY * TILE_SIZE + 16);

  if (!game || !hasSimulationAuthority(game) || !Number.isFinite(safeDmg) || safeDmg <= 0) {
    return {
      intercepted: false,
      partial: false,
      absorbed: 0,
      remainingDmg: Math.max(0, Number.isFinite(safeDmg) ? safeDmg : 0),
      damageRatio: 1,
      source: 'none',
      domeAbsorbed: 0,
      gatehouseAbsorbed: 0,
      formationAbsorbed: 0,
      domeShield: 0,
      domeMaxShield: 0,
      formationShield: 0,
      tx: tileX,
      ty: tileY,
      x,
      y,
    };
  }

  if (game.activeLayer && game.activeLayer !== 'surface') {
    return {
      intercepted: false,
      partial: false,
      absorbed: 0,
      remainingDmg: safeDmg,
      damageRatio: 1,
      source: 'none',
      domeAbsorbed: 0,
      gatehouseAbsorbed: 0,
      formationAbsorbed: 0,
      domeShield: 0,
      domeMaxShield: 0,
      formationShield: 0,
      tx: tileX,
      ty: tileY,
      x,
      y,
    };
  }

  const sf = evaluateSectFormation(game, false);
  const domeSt = getPlanetaryDomeState(game);
  const pd = sf.planetaryDome;

  let rem = safeDmg;
  let domeAbsorbed = 0;
  let gatehouseAbsorbed = 0;
  let formationAbsorbed = 0;
  const sources = [];

  // 第一层：3×3【周天护界星穹塔】天穹护盾半空主拦截
  const global = globalCover(game, pd);
  let coveringDome = null;
  if (domeSt.active && pd.shield > 0) {
    let bestDist = Infinity;
    for (const d of domeSt.domes) {
      const dist = Math.hypot(x - d.x, y - d.y);
      if ((global || dist <= d.radiusPx) && dist < bestDist) {
        bestDist = dist;
        coveringDome = d;
      }
    }
    if (coveringDome) {
      const eff = domeSt.linkedFormation ? 1.2 : 1.0;
      const costNeeded = rem / eff;
      const spent = Math.min(pd.shield, costNeeded);
      const abs = Math.min(rem, spent * eff);
      if (abs > 0) {
        pd.shield = Math.max(0, pd.shield - spent);
        pd.hitCooldown = 2.4;
        domeAbsorbed = abs;
        rem = Math.max(0, rem - abs);
        sources.push('planetary_dome');

        pd.interceptBeams.push({
          x1: coveringDome.x,
          y1: coveringDome.y - 28,
          x2: x,
          y2: y - 160,
          targetX: x,
          targetY: y,
          life: 1.15,
          maxLife: 1.15,
          color: domeSt.linkedFormation ? '#38f9d7' : '#38bdf8',
          blocked: rem <= 0.01,
        });
        if (pd.interceptBeams.length > 12) pd.interceptBeams.shift();

        sf.hitRipples.push({
          x,
          y,
          angle: normalizeAngle0To2Pi(Math.atan2(y - coveringDome.y, x - coveringDome.x)),
          radius: 18,
          maxRadius: 96,
          life: 0.75,
          maxLife: 0.75,
          color: '#38f9d7',
          heavy: true,
        });
        if (sf.hitRipples.length > 16) sf.hitRipples.shift();
      }
    }
  }

  // 第二层：若落点紧邻某座已启阵的【镇山关楼】，由关楼护盾协同分担余伤
  const world = game.worlds?.surface;
  if (!opts?.domeOnly && rem > 0.01 && world) {
    const bestPassId = resolveCanonicalPassId(world,tileX,tileY,{maxDistTiles:11});
    if (bestPassId) {
      const ghRes = absorbGatehouseDamage(game, bestPassId, rem, null);
      if (ghRes.absorbed > 0) {
        gatehouseAbsorbed = ghRes.absorbed;
        rem = Math.max(0, ghRes.remainingDmg);
        sources.push('gatehouse');
      }
    }
  }

  // 第三层：若落点在【护山八卦大阵】覆盖圈内（+96px 高空偏折裕度）且该扇区完好，主阵盾兜底拦截余伤
  if (!opts?.domeOnly && rem > 0.01 && sf.active && sf.shield > 0 && sf.radius > 0) {
    const distCenter = Math.hypot(x - sf.centerX, y - sf.centerY);
    if (distCenter <= sf.radius + 96) {
      const ang = normalizeAngle0To2Pi(Math.atan2(y - sf.centerY, x - sf.centerX));
      if (isFormationSectorActive(game, ang)) {
        const docDef = FORMATION_DOCTRINES[sf.doctrine] || FORMATION_DOCTRINES.thunder_counter;
        const eff = docDef.effects?.shieldEfficiency || 1.0;
        const spent = Math.min(sf.shield, rem / eff);
        const abs = Math.min(rem, spent * eff);
        if (abs > 0) {
          sf.shield = Math.max(0, sf.shield - spent);
          sf.hitCooldown = 2.0;
          sf.totalBlocked = (sf.totalBlocked || 0) + Math.round(abs);
          formationAbsorbed = abs;
          rem = Math.max(0, rem - abs);
          sources.push('formation');
          sf.hitRipples.push({
            x,
            y,
            angle: ang,
            radius: 16,
            maxRadius: 84,
            life: 0.65,
            maxLife: 0.65,
            color: docDef.color || '#a855f7',
            heavy: true,
          });
          if (sf.hitRipples.length > 16) sf.hitRipples.shift();
        }
      }
    }
  }

  const totalAbsorbed = domeAbsorbed + gatehouseAbsorbed + formationAbsorbed;
  const intercepted = rem <= 0.01 && totalAbsorbed > 0;
  const partial = !intercepted && totalAbsorbed > 0;
  const source = sources.length === 0 ? 'none' : (sources.length === 1 ? sources[0] : 'combined');

  if (totalAbsorbed > 0) {
    pd.totalOrbitalDamageBlocked = (pd.totalOrbitalDamageBlocked || 0) + Math.round(totalAbsorbed);
    pd.lastInterceptAt = Number(game.elapsed || 0);
    if (intercepted) {
      pd.totalOrbitalIntercepted = (pd.totalOrbitalIntercepted || 0) + 1;
      if (!game.stats) game.stats = {};
      game.stats.orbitalStrikesIntercepted = (game.stats.orbitalStrikesIntercepted || 0) + 1;
    }

    const label = domeAbsorbed > 0 ? (global?'【行星护盾】':'【周天护界星穹塔】') : (formationAbsorbed > 0 ? '【护山八卦大阵】' : '【镇山关楼联防】');
    if (intercepted) {
      game.audio?.play?.('formation_hum');
      game.spawnParticles?.(x, y - 48, '#38f9d7', 22);
      if (!opts?.silent) {
        game.toast?.(`${label}凌空截断天基光矛（拦截 ${Math.round(totalAbsorbed)} 威能），山河安然无恙！`, 'good');
        game.addLog?.(`轨道防空：${label}成功半空拦截落向 (${tileX},${tileY}) 的天基光矛（吸收 ${Math.round(totalAbsorbed)} 威能）！`, 'gold');
      }
    } else {
      game.audio?.play?.(pd.shield <= 0 ? 'formation_break' : 'formation_hit');
      game.spawnParticles?.(x, y - 32, '#fbbf24', 16);
      if (!opts?.silent) {
        game.toast?.(`${label}削弱了天基光矛（拦截 ${Math.round(totalAbsorbed)}，余波 ${Math.round(rem)} 落地）！`, 'warn');
      }
    }
  }

  return {
    intercepted,
    partial,
    absorbed: Number(totalAbsorbed.toFixed(2)),
    remainingDmg: Number(rem.toFixed(2)),
    damageRatio: Number(clamp01(rem / safeDmg).toFixed(4)),
    source,
    global, domeId: coveringDome?.id, domeCost: domeAbsorbed / (domeSt.linkedFormation ? 1.2 : 1),
    domeAbsorbed: Number(domeAbsorbed.toFixed(2)),
    gatehouseAbsorbed: Number(gatehouseAbsorbed.toFixed(2)),
    formationAbsorbed: Number(formationAbsorbed.toFixed(2)),
    domeShield: Number(pd.shield.toFixed(2)),
    domeMaxShield: pd.maxShield,
    formationShield: Number(sf.shield.toFixed(2)),
    tx: tileX,
    ty: tileY,
    x,
    y,
  };
}

// P0-13：保留精确浮点 shield、剩余 hitCooldown、commissionedOnce、四关镇山关楼与 3×3 周天护界星穹塔护盾状态
export function serializeSectFormation(game) {
  const sf = ensureSectFormation(game);
  const gatehouses = {};
  for (const pid of VALID_PASS_IDS) {
    if (sf.gatehouses && Object.prototype.hasOwnProperty.call(sf.gatehouses, pid)) {
      const gh = sf.gatehouses[pid];
      if (gh && typeof gh === 'object') {
        gatehouses[pid] = {
          shield: Number.isFinite(gh.shield) ? Math.max(0, gh.shield) : 0,
          hitCooldown: Number.isFinite(gh.hitCooldown) ? Math.max(0, gh.hitCooldown) : 0,
          totalBlocked: Math.round(gh.totalBlocked || 0),
          commissionedOnce: !!gh.commissionedOnce,
        };
      }
    }
  }
  const pd = sf.planetaryDome || _createDefaultPlanetaryDome();
  return {
    doctrine: sf.doctrine,
    unlockedDoctrines: [...sf.unlockedDoctrines],
    commissionedOnce: !!sf.commissionedOnce,
    shield: Number.isFinite(sf.shield) ? Math.max(0, sf.shield) : 0,
    hitCooldown: Number.isFinite(sf.hitCooldown) ? Math.max(0, sf.hitCooldown) : 0,
    totalBlocked: Math.round(sf.totalBlocked || 0),
    gatehouses,
    planetaryDome: {
      shield: Number.isFinite(pd.shield) ? Math.max(0, pd.shield) : 0,
      hitCooldown: Number.isFinite(pd.hitCooldown) ? Math.max(0, pd.hitCooldown) : 0,
      totalOrbitalIntercepted: Math.round(pd.totalOrbitalIntercepted || 0),
      totalOrbitalDamageBlocked: Math.round(pd.totalOrbitalDamageBlocked || 0),
      commissionedOnce: !!pd.commissionedOnce,
    },
    lostPillars: (sf.lostPillars || []).map(lp => ({
      tx: lp.tx,
      ty: lp.ty,
      x: lp.x,
      y: lp.y,
      angle: Number.isFinite(lp.angle) ? lp.angle : 0,
      sector: lp.sector,
    })),
    _knownPillarKeys: [...(sf._knownPillarKeys || [])],
  };
}

export function hydrateSectFormation(game, saved) {
  const sf = ensureSectFormation(game);
  sf.gatehouses = {};
  sf.planetaryDome = _createDefaultPlanetaryDome();
  if (saved && typeof saved === 'object') {
    if (typeof saved.doctrine === 'string' && Object.hasOwn(FORMATION_DOCTRINES, saved.doctrine)) {
      sf.doctrine = saved.doctrine;
    }
    if (Array.isArray(saved.unlockedDoctrines)) {
      sf.unlockedDoctrines = Array.from(new Set([
        'thunder_counter',
        ...saved.unlockedDoctrines.filter(id => typeof id === 'string' && Object.hasOwn(FORMATION_DOCTRINES, id)),
      ]));
    }
    sf.commissionedOnce = typeof saved.commissionedOnce === 'boolean'
      ? saved.commissionedOnce
      : (Number.isFinite(saved.shield) && saved.shield > 0) || (Array.isArray(saved._knownPillarKeys) && saved._knownPillarKeys.length >= 4);
    if (Number.isFinite(saved.shield) && saved.shield >= 0) {
      sf.shield = saved.shield;
    }
    if (Number.isFinite(saved.hitCooldown) && saved.hitCooldown >= 0) {
      sf.hitCooldown = Math.min(10, saved.hitCooldown);
    }
    if (Number.isFinite(saved.totalBlocked) && saved.totalBlocked >= 0) {
      sf.totalBlocked = saved.totalBlocked;
    }
    if (saved.gatehouses && typeof saved.gatehouses === 'object' && !Array.isArray(saved.gatehouses)) {
      for (const pid of VALID_PASS_IDS) {
        if (!Object.prototype.hasOwnProperty.call(saved.gatehouses, pid)) continue;
        const gh = saved.gatehouses[pid];
        if (!gh || typeof gh !== 'object') continue;
        sf.gatehouses[pid] = {
          shield: Number.isFinite(gh.shield) && gh.shield >= 0 ? gh.shield : 0,
          hitCooldown: Number.isFinite(gh.hitCooldown) && gh.hitCooldown >= 0 ? Math.min(10, gh.hitCooldown) : 0,
          totalBlocked: Number.isFinite(gh.totalBlocked) && gh.totalBlocked >= 0 ? Math.round(gh.totalBlocked) : 0,
          commissionedOnce: !!gh.commissionedOnce,
        };
      }
    }
    if (saved.planetaryDome && typeof saved.planetaryDome === 'object' && !Array.isArray(saved.planetaryDome)) {
      const sp = saved.planetaryDome;
      sf.planetaryDome.shield = (typeof sp.shield === 'number' && Number.isFinite(sp.shield) && sp.shield >= 0) ? sp.shield : 0;
      sf.planetaryDome.hitCooldown = (typeof sp.hitCooldown === 'number' && Number.isFinite(sp.hitCooldown) && sp.hitCooldown >= 0) ? Math.min(15, sp.hitCooldown) : 0;
      sf.planetaryDome.totalOrbitalIntercepted = (typeof sp.totalOrbitalIntercepted === 'number' && Number.isFinite(sp.totalOrbitalIntercepted) && sp.totalOrbitalIntercepted >= 0) ? Math.round(sp.totalOrbitalIntercepted) : 0;
      sf.planetaryDome.totalOrbitalDamageBlocked = (typeof sp.totalOrbitalDamageBlocked === 'number' && Number.isFinite(sp.totalOrbitalDamageBlocked) && sp.totalOrbitalDamageBlocked >= 0) ? Math.round(sp.totalOrbitalDamageBlocked) : 0;
      sf.planetaryDome.commissionedOnce = typeof sp.commissionedOnce === 'boolean' ? sp.commissionedOnce : (sf.planetaryDome.shield > 0);
    }
    if (Array.isArray(saved.lostPillars)) {
      sf.lostPillars = saved.lostPillars
        .filter(lp => lp && Number.isFinite(lp.tx) && Number.isFinite(lp.ty))
        .slice(0, 8)
        .map(lp => ({
          tx: Math.floor(lp.tx),
          ty: Math.floor(lp.ty),
          x: Math.floor(lp.tx) * TILE_SIZE + 16,
          y: Math.floor(lp.ty) * TILE_SIZE + 16,
          angle: Number.isFinite(lp.angle) ? normalizeAngle0To2Pi(lp.angle) : 0,
          sector: Number.isFinite(lp.sector) ? Math.max(0, Math.min(7, Math.floor(lp.sector))) : 0,
        }));
    }
    if (Array.isArray(saved._knownPillarKeys)) {
      sf._knownPillarKeys = saved._knownPillarKeys.filter(k => typeof k === 'string').slice(0, 24);
    }
  }
  sf.hitRipples = [];
  sf._demolishedKeys = [];
  sf._lastEvalAt = -999;
  sf._wasActive = sf._knownPillarKeys.length >= 4;
  const evaluated = evaluateSectFormation(game, true);
  getPlanetaryDomeState(game);
  return evaluated;
}
