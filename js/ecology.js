// 《灵枢纪元》第四境·山河有忆 — 支柱 II：山灵苏醒（四大流域生态 + 四尊太古守护山灵）
// ---------------------------------------------------------------------------------
// · 四大流域：北·听雪谷 (north) / 西·铸岳岭 (west) / 东·归墟道 (east) / 南·渡云泽 (south)
// · 每流域五维实时状态（0..100）：waterBalance / forestHealth / spiritualEnergy / disturbance / temperature
// · 四尊太古守护山灵：霜角天鹿 / 吞炉玄犀 / 百目遗傀 / 负泉巨螈·洄岫
// · 每尊山灵 4 种持久结局抉择：'slay'（镇杀）/ 'pact'（缔约）/ 'appease'（安抚）/ 'guide'（迁引）
// · Schema v4 完全向下兼容：旧档无 ecology 字段时安全初始化；跨槽切换干净重置
// ---------------------------------------------------------------------------------

import { ITEMS, SEASONS, TILE_SIZE } from './config.js';
import * as World from './world.js';
import * as Kinship from './kinship.js';

// 可选延迟协同模块（避免与并行开发模块产生循环依赖或加载竞态）
let _traditionsMod = null;
import('./traditions.js').then((m) => { _traditionsMod = m; }).catch(() => null);
let _entitiesMod = null;
import('./entities.js').then((m) => { _entitiesMod = m; }).catch(() => null);

export const BASIN_IDS = Object.freeze(['north', 'west', 'east', 'south']);
export const VALID_GUARDIAN_RESOLUTIONS = Object.freeze(['slay', 'pact', 'appease', 'guide']);

export const BASIN_DEFS = Object.freeze({
  north: Object.freeze({
    id: 'north',
    name: '听雪谷',
    passId: 'north',
    passName: '北关·听雪关',
    guardianId: 'guardian_frost_stag',
    icon: '❄️',
    color: '#7dd3fc',
    baseWater: 66,
    baseForest: 58,
    baseSpirit: 62,
    baseTemp: 28,
    desc: '北麓寒雪与冰泉汇流之谷，霜角天鹿栖息其间，护佑雪原灵脉。',
  }),
  west: Object.freeze({
    id: 'west',
    name: '铸岳岭',
    passId: 'west',
    passName: '西关·铸岳关',
    guardianId: 'guardian_furnace_rhino',
    icon: '🌋',
    color: '#fb923c',
    baseWater: 46,
    baseForest: 52,
    baseSpirit: 60,
    baseTemp: 62,
    desc: '西麓地火玄铁矿脉纵横，吞炉玄犀沉眠于炽热熔岩岩层之中。',
  }),
  east: Object.freeze({
    id: 'east',
    name: '归墟道',
    passId: 'east',
    passName: '东关·归墟关',
    guardianId: 'guardian_hundred_eye',
    icon: '👁️',
    color: '#a78bfa',
    baseWater: 52,
    baseForest: 44,
    baseSpirit: 64,
    baseTemp: 50,
    desc: '东麓旧世天工遗骸与幽林交织，百目遗傀于古道深处静察兴衰。',
  }),
  south: Object.freeze({
    id: 'south',
    name: '渡云泽',
    passId: 'south',
    passName: '南关·渡云关',
    guardianId: 'guardian_spring_salamander',
    icon: '🌊',
    color: '#38f9d7',
    baseWater: 74,
    baseForest: 72,
    baseSpirit: 68,
    baseTemp: 56,
    desc: '南麓灵田暗泉密布、水泽丰沛，负泉巨螈·洄岫千年来静守地下暗河。',
  }),
});

export const GUARDIAN_DEFS = Object.freeze({
  guardian_frost_stag: Object.freeze({
    id: 'guardian_frost_stag',
    basinId: 'north',
    name: '霜角天鹿',
    title: '北麓听雪谷 · 太古冰泉山灵',
    icon: '🦌',
    color: '#7dd3fc',
    maxHp: 1650,
    dmg: 38,
    awakeningThreshold: 68,
    blurb: '鹿角凝结万年寒玉，一息可令雪谷冰封，亦能润泽百里灵田。',
    resolutions: Object.freeze({
      slay: Object.freeze({
        id: 'slay', label: '镇杀取魄', icon: '⚔️',
        desc: '斩灭霜角天鹿强夺太古精魄，采矿产率提升 +18%，但听雪谷灵气永久衰退。',
        rewards: Object.freeze({ guardian_essence: 2, spirit_stone: 14, icelotus: 4 }),
        bonus: Object.freeze({ miningYieldMult: 1.18, spiritRegenDelta: -0.15 }),
        basinShift: Object.freeze({ spiritualEnergy: -22, disturbance: -20 }),
      }),
      pact: Object.freeze({
        id: 'pact', label: '结契共守', icon: '🤝',
        desc: '以【山灵安魂符】缔结太古山盟：灵田增产 +15%、北关防线 +18、流域扰动 -15%。',
        reqItem: 'mountain_charm', reqQty: 1,
        rewards: Object.freeze({ guardian_essence: 1, spirit_stone: 8 }),
        bonus: Object.freeze({ cropMult: 1.15, passDefenseBonus: 18, disturbanceMult: 0.85 }),
        basinShift: Object.freeze({ spiritualEnergy: 18, waterBalance: 10, disturbance: -45 }),
      }),
      appease: Object.freeze({
        id: 'appease', label: '安魂息怒', icon: '🔔',
        desc: '停斧息噪、焚香礼敬，令天鹿重归冰谷沉眠，大幅平复北麓扰动。',
        rewards: Object.freeze({ spirit_stone: 6, icelotus: 2 }),
        bonus: Object.freeze({ disturbanceMult: 0.78, recoveryMult: 1.25 }),
        basinShift: Object.freeze({ spiritualEnergy: 10, disturbance: -52 }),
      }),
      guide: Object.freeze({
        id: 'guide', label: '引灵迁脉', icon: '🧭',
        desc: '顺地势引导天鹿移居高寒灵泉，腾出矿区并温和提升采矿效率 +10%。',
        rewards: Object.freeze({ spirit_stone: 8, science: 25 }),
        bonus: Object.freeze({ miningYieldMult: 1.10, disturbanceMult: 0.90 }),
        basinShift: Object.freeze({ spiritualEnergy: 6, forestHealth: 6, disturbance: -40 }),
      }),
    }),
  }),
  guardian_furnace_rhino: Object.freeze({
    id: 'guardian_furnace_rhino',
    basinId: 'west',
    name: '吞炉玄犀',
    title: '西麓铸岳岭 · 太古地火铁灵',
    icon: '🦏',
    color: '#fb923c',
    maxHp: 2100,
    dmg: 46,
    awakeningThreshold: 70,
    blurb: '身披玄铁熔岩甲，吞吐地脉赤火，深恶无节制的蛮荒超频轰鸣。',
    resolutions: Object.freeze({
      slay: Object.freeze({
        id: 'slay', label: '镇杀取魄', icon: '⚔️',
        desc: '击碎熔岩甲壳夺取精魄与海量玄铁，矿产 +22%，但西岭地火燥热扰动攀升。',
        rewards: Object.freeze({ guardian_essence: 2, iron: 24, spirit_stone: 10 }),
        bonus: Object.freeze({ miningYieldMult: 1.22, disturbanceMult: 1.12 }),
        basinShift: Object.freeze({ spiritualEnergy: -18, temperature: 12, disturbance: -18 }),
      }),
      pact: Object.freeze({
        id: 'pact', label: '结契共守', icon: '🤝',
        desc: '以【山灵安魂符】共鸣地火：工业产线提速 +18%、西关防线 +20、扰动 -20%。',
        reqItem: 'mountain_charm', reqQty: 1,
        rewards: Object.freeze({ guardian_essence: 1, iron: 12, resonance_core: 1 }),
        bonus: Object.freeze({ factorySpeedMult: 1.18, passDefenseBonus: 20, disturbanceMult: 0.80 }),
        basinShift: Object.freeze({ spiritualEnergy: 16, disturbance: -48 }),
      }),
      appease: Object.freeze({
        id: 'appease', label: '安魂息怒', icon: '🔔',
        desc: '暂降炉温、鸣钟安抚，玄犀吐赠精铁并沉入深火岩层。',
        rewards: Object.freeze({ iron: 14, spirit_stone: 5 }),
        bonus: Object.freeze({ disturbanceMult: 0.80, factorySpeedMult: 1.06 }),
        basinShift: Object.freeze({ spiritualEnergy: 8, temperature: -8, disturbance: -54 }),
      }),
      guide: Object.freeze({
        id: 'guide', label: '引灵迁脉', icon: '🧭',
        desc: '引其归入深层赤火脉络，令冶炼提速 +10%、采矿 +10%。',
        rewards: Object.freeze({ iron: 10, copper: 10, science: 25 }),
        bonus: Object.freeze({ factorySpeedMult: 1.10, miningYieldMult: 1.10, disturbanceMult: 0.90 }),
        basinShift: Object.freeze({ spiritualEnergy: 8, disturbance: -42 }),
      }),
    }),
  }),
  guardian_hundred_eye: Object.freeze({
    id: 'guardian_hundred_eye',
    basinId: 'east',
    name: '百目遗傀',
    title: '东麓归墟道 · 旧世天工守秘灵',
    icon: '👁️',
    color: '#a78bfa',
    maxHp: 1900,
    dmg: 44,
    awakeningThreshold: 68,
    blurb: '旧世遗阵千年孕育的灵智巨傀，百目映照前朝旧忆，唯敬重守序之天工匠人。',
    resolutions: Object.freeze({
      slay: Object.freeze({
        id: 'slay', label: '镇杀取魄', icon: '⚔️',
        desc: '拆解古傀核心获稀世芯片与共鸣阵芯，但归墟道灵能陷入紊乱。',
        rewards: Object.freeze({ guardian_essence: 2, chip: 8, resonance_core: 2 }),
        bonus: Object.freeze({ sciMult: 1.14, spiritRegenDelta: -0.12 }),
        basinShift: Object.freeze({ spiritualEnergy: -20, disturbance: -18 }),
      }),
      pact: Object.freeze({
        id: 'pact', label: '结契共守', icon: '🤝',
        desc: '以【山灵安魂符】承接旧世天工契约：科研 +18%、产线 +12%、东关防线 +20。',
        reqItem: 'mountain_charm', reqQty: 1,
        rewards: Object.freeze({ guardian_essence: 1, resonance_core: 1, science: 40 }),
        bonus: Object.freeze({ sciMult: 1.18, factorySpeedMult: 1.12, passDefenseBonus: 20, disturbanceMult: 0.85 }),
        basinShift: Object.freeze({ spiritualEnergy: 18, disturbance: -46 }),
      }),
      appease: Object.freeze({
        id: 'appease', label: '安魂息怒', icon: '🔔',
        desc: '整肃工坊规制、以古符安抚遗傀百目，重归静默守望。',
        rewards: Object.freeze({ chip: 4, science: 35 }),
        bonus: Object.freeze({ disturbanceMult: 0.78, sciMult: 1.08 }),
        basinShift: Object.freeze({ spiritualEnergy: 12, disturbance: -52 }),
      }),
      guide: Object.freeze({
        id: 'guide', label: '引灵迁脉', icon: '🧭',
        desc: '导引遗傀归位旧世观测塔，助力天工科研 +12% 并赠共鸣阵芯。',
        rewards: Object.freeze({ science: 45, resonance_core: 1 }),
        bonus: Object.freeze({ sciMult: 1.12, disturbanceMult: 0.88 }),
        basinShift: Object.freeze({ spiritualEnergy: 10, disturbance: -42 }),
      }),
    }),
  }),
  guardian_spring_salamander: Object.freeze({
    id: 'guardian_spring_salamander',
    basinId: 'south',
    name: '负泉巨螈·洄岫',
    title: '南麓渡云泽 · 太古暗泉护泽灵',
    icon: '🦎',
    color: '#38f9d7',
    maxHp: 1850,
    dmg: 42,
    awakeningThreshold: 62,
    blurb: '背负九眼冷泉的太古灵螈，潜伏南山暗河千年；山腹工坊一旦凿穿暗泉，必引其破水而醒！',
    resolutions: Object.freeze({
      slay: Object.freeze({
        id: 'slay', label: '镇杀取魄', icon: '⚔️',
        desc: '强斩洄岫夺取精魄与灵石，精材效率 +16%，但渡云泽暗泉水位永久回落。',
        rewards: Object.freeze({ guardian_essence: 2, spirit_stone: 16 }),
        bonus: Object.freeze({ factorySpeedMult: 1.16, cropMult: 0.92 }),
        basinShift: Object.freeze({ waterBalance: -26, spiritualEnergy: -18, disturbance: -20 }),
      }),
      pact: Object.freeze({
        id: 'pact', label: '结契共守', icon: '🤝',
        desc: '以【山灵安魂符】与洄岫结契：农耕 +18%、洞府共鸣 +15%、南关防线 +22！',
        reqItem: 'mountain_charm', reqQty: 1,
        rewards: Object.freeze({ guardian_essence: 1, spirit_stone: 10, resonance_core: 1 }),
        bonus: Object.freeze({ cropMult: 1.18, resonanceBonus: 15, passDefenseBonus: 22, disturbanceMult: 0.82 }),
        basinShift: Object.freeze({ waterBalance: 20, spiritualEnergy: 20, disturbance: -50 }),
      }),
      appease: Object.freeze({
        id: 'appease', label: '安魂息怒', icon: '🔔',
        desc: '鸣钟敬山、疏通南山暗泉，洄岫平息怒涛并润泽渡云泽良田。',
        rewards: Object.freeze({ spirit_stone: 8, rice: 12 }),
        bonus: Object.freeze({ cropMult: 1.10, disturbanceMult: 0.76, resonanceBonus: 8 }),
        basinShift: Object.freeze({ waterBalance: 16, spiritualEnergy: 14, disturbance: -56 }),
      }),
      guide: Object.freeze({
        id: 'guide', label: '引灵迁脉', icon: '🧭',
        desc: '顺暗河引洄岫归入山腹灵池，洞府共鸣 +12%、灵田生长 +10%。',
        rewards: Object.freeze({ spirit_stone: 10, resonance_core: 1 }),
        bonus: Object.freeze({ resonanceBonus: 12, cropMult: 1.10, disturbanceMult: 0.88 }),
        basinShift: Object.freeze({ waterBalance: 10, spiritualEnergy: 12, disturbance: -44 }),
      }),
    }),
  }),
});

const GUARDIAN_BY_BASIN = Object.freeze({
  north: 'guardian_frost_stag',
  west: 'guardian_furnace_rhino',
  east: 'guardian_hundred_eye',
  south: 'guardian_spring_salamander',
});

function _isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function _isStrictFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function _clamp(v, lo, hi, fallback = lo) {
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return fallback;
    return Math.max(lo, Math.min(hi, v));
  }
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return Math.max(lo, Math.min(hi, n));
  }
  return fallback;
}

function _finiteCoord(v) {
  if (typeof v === 'number') {
    return Number.isFinite(v) ? Math.floor(v) : null;
  }
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? Math.floor(n) : null;
  }
  return null;
}

function _safeNonNegInt(v, fallback = 0) {
  const n = _finiteCoord(v);
  return (n !== null && n >= 0) ? n : fallback;
}

function _safeNonNegNum(v, fallback = 0) {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return fallback;
}

function _makeEncounterId(basinId, guardianId, day = 1, seq = 0) {
  const d = Math.max(1, _finiteCoord(day) ?? 1);
  return `eco_${basinId}_${guardianId}_d${d}${seq > 0 ? `_${seq}` : ''}`;
}

/** 兼容 World.getPass() 返回的 { x, y } 与 { tx, ty } 瓦片坐标结构 */
function _extractTileCoords(pt, fallbackTx = 44, fallbackTy = 44) {
  const fx = _finiteCoord(fallbackTx) ?? 44;
  const fy = _finiteCoord(fallbackTy) ?? 44;
  if (!_isPlainObject(pt)) return { tx: fx, ty: fy };
  const tx = _finiteCoord(pt.tx) ?? _finiteCoord(pt.x) ?? fx;
  const ty = _finiteCoord(pt.ty) ?? _finiteCoord(pt.y) ?? fy;
  return { tx, ty };
}

function _makeInitialBasin(basinId) {
  const def = BASIN_DEFS[basinId] || BASIN_DEFS.south;
  return {
    id: def.id,
    waterBalance: def.baseWater,
    forestHealth: def.baseForest,
    spiritualEnergy: def.baseSpirit,
    disturbance: 6,
    temperature: def.baseTemp,
    guardianId: def.guardianId,
    guardianState: 'dormant', // 'dormant' | 'stirring' | 'awakened' | 'resolved'
    guardianResolution: null, // 'slay' | 'pact' | 'appease' | 'guide' | null
    resolvedDay: null,
    lastAwakenedDay: null,
    activeEncounterId: null,
    resolvedEncounterId: null,
    eventCount: 0,
  };
}

function _createFreshEcologyState() {
  const basins = {};
  for (const id of BASIN_IDS) basins[id] = _makeInitialBasin(id);
  return {
    version: 1,
    basins,
    activeEncounter: null,
    history: [],
    totalMineEvents: 0,
    totalOverclockSec: 0,
    springDisturbed: false,
  };
}

/** 跨槽切换 / 开新局时彻底清零生态与山灵状态 */
export function resetEcologyState(game) {
  if (!game || typeof game !== 'object') return null;
  game.ecology = _createFreshEcologyState();
  return game.ecology;
}

/** 确保 game.ecology 存在且四流域字段完整规范（兼容旧版 Schema v4 无 ecology 存档） */
export function ensureEcologyState(game) {
  if (!game || typeof game !== 'object') return _createFreshEcologyState();
  if (!game.ecology || typeof game.ecology !== 'object' || Array.isArray(game.ecology)) {
    game.ecology = _createFreshEcologyState();
    return game.ecology;
  }
  const eco = game.ecology;
  if (!eco.basins || typeof eco.basins !== 'object' || Array.isArray(eco.basins)) {
    eco.basins = {};
  }
  for (const id of BASIN_IDS) {
    const raw = Object.hasOwn(eco.basins, id) ? eco.basins[id] : null;
    const base = _makeInitialBasin(id);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      eco.basins[id] = base;
    } else {
      // 原地规范化（零 GC 分配，确保调用方持有的 basin 引用永不脱节！）
      const validState = ['dormant', 'stirring', 'awakened', 'resolved'].includes(raw.guardianState)
        ? raw.guardianState : 'dormant';
      const validRes = VALID_GUARDIAN_RESOLUTIONS.includes(raw.guardianResolution)
        ? raw.guardianResolution : null;
      raw.id = id;
      raw.waterBalance = _clamp(raw.waterBalance, 0, 100, base.waterBalance);
      raw.forestHealth = _clamp(raw.forestHealth, 0, 100, base.forestHealth);
      raw.spiritualEnergy = _clamp(raw.spiritualEnergy, 0, 100, base.spiritualEnergy);
      raw.disturbance = _clamp(raw.disturbance, 0, 100, base.disturbance);
      raw.temperature = _clamp(raw.temperature, 0, 100, base.temperature);
      raw.guardianId = base.guardianId;
      raw.guardianState = validRes ? 'resolved' : validState;
      raw.guardianResolution = validRes;
      raw.resolvedDay = _finiteCoord(raw.resolvedDay);
      raw.lastAwakenedDay = _finiteCoord(raw.lastAwakenedDay);
      raw.activeEncounterId = (typeof raw.activeEncounterId === 'string' && raw.activeEncounterId) ? raw.activeEncounterId : null;
      raw.resolvedEncounterId = (typeof raw.resolvedEncounterId === 'string' && raw.resolvedEncounterId) ? raw.resolvedEncounterId : null;
      raw.eventCount = _safeNonNegInt(raw.eventCount, 0);
    }
  }
  if (!Array.isArray(eco.history)) eco.history = [];
  eco.totalMineEvents = _safeNonNegInt(eco.totalMineEvents, 0);
  eco.totalOverclockSec = _safeNonNegNum(eco.totalOverclockSec, 0);
  eco.springDisturbed = !!eco.springDisturbed;
  if (_isPlainObject(eco.activeEncounter)) {
    const bid = _resolveBasinId(eco.activeEncounter.basinId || eco.activeEncounter.guardianId);
    if (!bid || eco.basins[bid].guardianState === 'resolved') {
      eco.activeEncounter = null;
    } else {
      const gId = BASIN_DEFS[bid].guardianId;
      const startedDay = Math.max(1, _finiteCoord(eco.activeEncounter.startedDay) ?? (eco.basins[bid].lastAwakenedDay || 1));
      const encId = (typeof eco.activeEncounter.encounterId === 'string' && eco.activeEncounter.encounterId)
        ? eco.activeEncounter.encounterId
        : (eco.basins[bid].activeEncounterId || _makeEncounterId(bid, gId, startedDay));
      eco.activeEncounter.basinId = bid;
      eco.activeEncounter.guardianId = gId;
      eco.activeEncounter.encounterId = encId;
      eco.activeEncounter.startedDay = startedDay;
      eco.activeEncounter.entityId = (typeof eco.activeEncounter.entityId === 'string' || _isStrictFiniteNumber(eco.activeEncounter.entityId))
        ? eco.activeEncounter.entityId : null;
      eco.activeEncounter.source = typeof eco.activeEncounter.source === 'string' ? eco.activeEncounter.source : 'manual';
      eco.activeEncounter.tremorTimer = _clamp(eco.activeEncounter.tremorTimer, 0, 60, 0);
      eco.basins[bid].activeEncounterId = encId;
    }
  } else {
    eco.activeEncounter = null;
  }
  return eco;
}

/** 将世界格坐标 (tx, ty) 映射至对应流域 ID（north / west / east / south） */
export function getBasinIdForCoords(world, tx, ty) {
  const cx = Number.isFinite(Number(world?.spawnX)) ? Number(world.spawnX) : 44;
  const cy = Number.isFinite(Number(world?.spawnY)) ? Number(world.spawnY) : 44;
  const x = Number.isFinite(Number(tx)) ? Number(tx) : cx;
  const y = Number.isFinite(Number(ty)) ? Number(ty) : cy;
  const dx = x - cx;
  const dy = y - cy;
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy < 0 ? 'north' : 'south';
  }
  return dx < 0 ? 'west' : 'east';
}

function _resolveBasinId(basinOrGuardianId) {
  if (typeof basinOrGuardianId !== 'string' || !basinOrGuardianId) return null;
  if (Object.hasOwn(BASIN_DEFS, basinOrGuardianId)) return basinOrGuardianId;
  if (Object.hasOwn(GUARDIAN_DEFS, basinOrGuardianId)) return GUARDIAN_DEFS[basinOrGuardianId].basinId;
  return null;
}

function _unlockKeySafe(game, key) {
  if (!game || !key) return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes(key)) game.unlockedSystems.push(key);
}

function _getTraditionDisturbanceMult(game) {
  try {
    const mods = _traditionsMod?.getTraditionModifiers?.(game);
    const m = Number(mods?.basinDisturbanceMult ?? mods?.disturbanceMult);
    if (Number.isFinite(m) && m > 0) return m;
  } catch (_) {}
  return 1.0;
}

function _grantRewardItem(game, itemId, qty) {
  if (!game || typeof itemId !== 'string' || qty <= 0) return;
  if (typeof game.addItem === 'function') {
    game.addItem(itemId, qty);
  } else {
    if (!game.inv || typeof game.inv !== 'object') game.inv = {};
    game.inv[itemId] = (Number(game.inv[itemId]) || 0) + qty;
  }
}

/**
 * 查询流域生态快照：
 * - getBasinState(game, 'south') → 返回南麓渡云泽完整状态（附定义与山灵信息）
 * - getBasinState(game, tx, ty) → 按地块坐标自动定位所属流域
 * - getBasinState(game) → 返回四流域汇总数组与活跃遭遇
 */
export function getBasinState(game, basinOrTx = null, maybeTy = undefined) {
  const eco = ensureEcologyState(game);
  if (basinOrTx === null || basinOrTx === undefined) {
    const list = BASIN_IDS.map((id) => getBasinState(game, id));
    return {
      basins: list,
      byId: Object.fromEntries(list.map((b) => [b.id, b])),
      activeEncounter: eco.activeEncounter,
      springDisturbed: eco.springDisturbed,
    };
  }
  let basinId = null;
  if (typeof basinOrTx === 'number' && Number.isFinite(basinOrTx)) {
    const ty = Number.isFinite(Number(maybeTy)) ? Number(maybeTy) : (game?.worlds?.surface?.spawnY ?? 44);
    basinId = getBasinIdForCoords(game?.worlds?.surface, basinOrTx, ty);
  } else {
    basinId = _resolveBasinId(String(basinOrTx));
  }
  if (!basinId) return null;
  const st = eco.basins[basinId];
  const def = BASIN_DEFS[basinId];
  const guardian = GUARDIAN_DEFS[def.guardianId];
  return {
    ...st,
    name: def.name,
    passId: def.passId,
    passName: def.passName,
    icon: def.icon,
    color: def.color,
    desc: def.desc,
    guardian,
    awakeningThreshold: guardian.awakeningThreshold,
    resolutionDef: st.guardianResolution ? guardian.resolutions[st.guardianResolution] : null,
  };
}

/** 汇总全部已化解太古山灵与当前流域灵韵所赋予的宗门持久增益 */
export function getEcologyModifiers(game) {
  const eco = ensureEcologyState(game);
  const out = {
    cropMult: 1.0,
    factorySpeedMult: 1.0,
    miningYieldMult: 1.0,
    sciMult: 1.0,
    disturbanceMult: 1.0,
    recoveryMult: 1.0,
    resonanceBonus: 0,
    passDefenseBonusByPass: { north: 0, west: 0, east: 0, south: 0 },
    resolvedCount: 0,
    pactCount: 0,
  };
  for (const id of BASIN_IDS) {
    const b = eco.basins[id];
    if (!b || !b.guardianResolution) continue;
    const gDef = GUARDIAN_DEFS[b.guardianId];
    const rDef = gDef?.resolutions?.[b.guardianResolution];
    const bonus = rDef?.bonus;
    if (!bonus) continue;
    out.resolvedCount += 1;
    if (b.guardianResolution === 'pact') out.pactCount += 1;
    if (bonus.cropMult) out.cropMult *= bonus.cropMult;
    if (bonus.factorySpeedMult) out.factorySpeedMult *= bonus.factorySpeedMult;
    if (bonus.miningYieldMult) out.miningYieldMult *= bonus.miningYieldMult;
    if (bonus.sciMult) out.sciMult *= bonus.sciMult;
    if (bonus.disturbanceMult) out.disturbanceMult *= bonus.disturbanceMult;
    if (bonus.recoveryMult) out.recoveryMult *= bonus.recoveryMult;
    if (bonus.resonanceBonus) out.resonanceBonus += bonus.resonanceBonus;
    if (bonus.passDefenseBonus) out.passDefenseBonusByPass[id] += bonus.passDefenseBonus;
  }
  return out;
}

/**
 * 记录一次影响流域生态的世界事件（挖山/伐木/共鸣炉静默或超频/鸣钟/穿暗泉/破境大典等）：
 * 兼容 recordEcologicalEvent(game, { kind, tx, ty, basinId, amount, rockType })
 * 与   recordEcologicalEvent(game, kind, opts) 两种调用姿势。
 */
export function recordEcologicalEvent(game, eventOrKind, maybeOpts = null) {
  if (!game) return null;
  const eco = ensureEcologyState(game);
  const ev = (typeof eventOrKind === 'string')
    ? { kind: eventOrKind, ...(maybeOpts && typeof maybeOpts === 'object' ? maybeOpts : {}) }
    : (eventOrKind && typeof eventOrKind === 'object' ? eventOrKind : null);
  if (!ev || typeof ev.kind !== 'string') return null;

  const world = game.worlds?.surface || null;
  const basinId = _resolveBasinId(ev.basinId)
    || (Number.isFinite(Number(ev.tx)) && Number.isFinite(Number(ev.ty))
      ? getBasinIdForCoords(world, Number(ev.tx), Number(ev.ty))
      : 'south');
  const ecoMods = getEcologyModifiers(game);
  const b = eco.basins[basinId];
  const gDef = GUARDIAN_DEFS[b.guardianId];
  const distMult = _getTraditionDisturbanceMult(game) * (ecoMods.disturbanceMult || 1.0);
  const amt = Number.isFinite(Number(ev.amount)) ? Math.max(0, Number(ev.amount)) : 1;

  switch (ev.kind) {
    case 'mine_rock':
    case 'mine_mountain':
    case 'carve_cave': {
      const rockType = String(ev.rockType || '');
      const baseDist = rockType === 'crystal_seam' ? 4.5 : (rockType === 'marble' ? 3.2 : 2.6);
      b.disturbance = _clamp(b.disturbance + baseDist * amt * distMult, 0, 100, b.disturbance);
      b.spiritualEnergy = _clamp(b.spiritualEnergy - (rockType === 'crystal_seam' ? 1.2 : 0.4) * amt, 0, 100, b.spiritualEnergy);
      eco.totalMineEvents += 1;
      if (basinId === 'south' && (ev.kind === 'carve_cave' || ev.piercedSpring || eco.totalMineEvents >= 6)) {
        b.waterBalance = _clamp(b.waterBalance - 3.5 * amt, 0, 100, b.waterBalance);
        if (ev.piercedSpring) {
          eco.springDisturbed = true;
          b.disturbance = _clamp(b.disturbance + 12 * distMult, 0, 100, b.disturbance);
        }
      }
      break;
    }
    case 'chop_tree':
    case 'fell_tree': {
      b.forestHealth = _clamp(b.forestHealth - 2.6 * amt, 0, 100, b.forestHealth);
      b.disturbance = _clamp(b.disturbance + 1.5 * amt * distMult, 0, 100, b.disturbance);
      break;
    }
    case 'plant_tree':
    case 'farm_harvest': {
      b.forestHealth = _clamp(b.forestHealth + 1.4 * amt, 0, 100, b.forestHealth);
      b.spiritualEnergy = _clamp(b.spiritualEnergy + 0.8 * amt, 0, 100, b.spiritualEnergy);
      b.disturbance = _clamp(b.disturbance - 0.6 * amt, 0, 100, b.disturbance);
      break;
    }
    case 'furnace_overclock': {
      b.disturbance = _clamp(b.disturbance + 1.6 * amt * distMult, 0, 100, b.disturbance);
      b.temperature = _clamp(b.temperature + 0.55 * amt, 0, 100, b.temperature);
      b.spiritualEnergy = _clamp(b.spiritualEnergy - 0.25 * amt, 0, 100, b.spiritualEnergy);
      eco.totalOverclockSec += amt;
      break;
    }
    case 'furnace_quiet': {
      b.disturbance = _clamp(b.disturbance - 0.45 * amt, 0, 100, b.disturbance);
      b.spiritualEnergy = _clamp(b.spiritualEnergy + 0.30 * amt, 0, 100, b.spiritualEnergy);
      break;
    }
    case 'warning_bell':
    case 'bell_chime': {
      b.disturbance = _clamp(b.disturbance - 9 * amt, 0, 100, b.disturbance);
      b.spiritualEnergy = _clamp(b.spiritualEnergy + 4 * amt, 0, 100, b.spiritualEnergy);
      break;
    }
    case 'spring_pierced':
    case 'spring_breach':
    case 'south_spring': {
      const targetBasin = ev.kind === 'south_spring' ? eco.basins.south : b;
      targetBasin.waterBalance = _clamp(targetBasin.waterBalance - 8 * amt, 0, 100, targetBasin.waterBalance);
      const delta = Number.isFinite(Number(ev.disturbanceDelta)) ? Number(ev.disturbanceDelta) : (18 * amt * distMult);
      targetBasin.disturbance = _clamp(targetBasin.disturbance + delta, 0, 100, targetBasin.disturbance);
      if (targetBasin.id === 'south') eco.springDisturbed = true;
      break;
    }
    case 'ascension_ceremony': {
      b.spiritualEnergy = _clamp(b.spiritualEnergy + 12 * amt, 0, 100, b.spiritualEnergy);
      b.disturbance = _clamp(b.disturbance - 4 * amt, 0, 100, b.disturbance);
      break;
    }
    default: {
      if (Number.isFinite(Number(ev.disturbanceDelta))) {
        const d = Number(ev.disturbanceDelta);
        b.disturbance = _clamp(b.disturbance + (d > 0 ? d * distMult : d), 0, 100, b.disturbance);
      }
      if (Number.isFinite(Number(ev.waterDelta))) b.waterBalance = _clamp(b.waterBalance + Number(ev.waterDelta), 0, 100, b.waterBalance);
      if (Number.isFinite(Number(ev.forestDelta))) b.forestHealth = _clamp(b.forestHealth + Number(ev.forestDelta), 0, 100, b.forestHealth);
      if (Number.isFinite(Number(ev.spiritDelta))) b.spiritualEnergy = _clamp(b.spiritualEnergy + Number(ev.spiritDelta), 0, 100, b.spiritualEnergy);
      break;
    }
  }

  b.eventCount += 1;

  // 渐进解锁：开始凿山或产生明显扰动后自动浮现流域生态勘测
  if (eco.totalMineEvents >= 3 || b.disturbance >= 24) {
    _unlockKeySafe(game, 'ecology_survey');
  }
  if (b.guardianState === 'dormant' && b.disturbance >= 45) {
    b.guardianState = 'stirring';
  }
  if (
    (b.guardianState === 'dormant' || b.guardianState === 'stirring') &&
    b.disturbance >= gDef.awakeningThreshold &&
    !eco.activeEncounter &&
    ev.suppressAwaken !== true
  ) {
    triggerGuardianEncounter(game, basinId, { source: ev.kind });
  }

  return getBasinState(game, basinId);
}

/** 每帧演进四大流域生态（响应四季温度、灵雨润泽、警世灵钟平抚与自然灵气恢复） */
export function updateBasinEcology(game, dt) {
  if (!game || !Number.isFinite(dt) || dt <= 0) return null;
  const eco = ensureEcologyState(game);
  const season = SEASONS[game.seasonIdx ?? 0] || SEASONS[0];
  const isRain = (game.weather?.rain || 0) > 0;
  const isSnow = (game.weather?.snow || 0) > 0;
  const seasonTempTarget = season.id === 'summer' ? 72 : (season.id === 'winter' ? 22 : (season.id === 'autumn' ? 46 : 52));
  const ecoMods = getEcologyModifiers(game);
  const tradDistMult = _getTraditionDisturbanceMult(game);
  const recoveryBoost = (ecoMods.recoveryMult || 1.0) * (tradDistMult < 1 ? (1 / tradDistMult) : 1.0);

  // 统计各流域内的警世灵钟数量（O(buildings) 增量索引，零全图扫描）
  const bellsByBasin = { north: 0, west: 0, east: 0, south: 0 };
  const world = game.worlds?.surface;
  if (world && typeof World.forEachBuildingTile === 'function') {
    World.forEachBuildingTile(world, (tile) => {
      const b = tile?.building;
      if (b && b.id === 'warning_bell' && !b.blueprint && !b.isBlueprint && !b.hostile && (b.hp === undefined || b.hp > 0)) {
        const bid = getBasinIdForCoords(world, tile.x, tile.y);
        bellsByBasin[bid] += 1;
      }
    });
  }

  for (const id of BASIN_IDS) {
    const b = eco.basins[id];
    const def = BASIN_DEFS[id];
    const gDef = GUARDIAN_DEFS[b.guardianId];
    const targetTemp = _clamp(def.baseTemp * 0.55 + seasonTempTarget * 0.45, 5, 95, def.baseTemp);
    b.temperature = _clamp(b.temperature + (targetTemp - b.temperature) * Math.min(1, dt * 0.04), 0, 100, def.baseTemp);

    // 降雨/降雪滋养水脉与山林
    if (isRain) {
      b.waterBalance = _clamp(b.waterBalance + dt * 1.4, 0, 100, b.waterBalance);
      b.forestHealth = _clamp(b.forestHealth + dt * 0.35, 0, 100, b.forestHealth);
    } else if (isSnow) {
      b.waterBalance = _clamp(b.waterBalance + dt * 0.45, 0, 100, b.waterBalance);
    } else {
      // 向流域基准水位缓慢平衡
      const targetWater = b.guardianResolution === 'slay' && id === 'south' ? def.baseWater - 20 : def.baseWater;
      b.waterBalance = _clamp(b.waterBalance + (targetWater - b.waterBalance) * Math.min(1, dt * 0.012), 0, 100, b.waterBalance);
    }

    // 自然扰动平复（警世灵钟与敬山礼显著加速平复）
    const bellCalm = Math.min(3, bellsByBasin[id]) * 0.25;
    const decayRate = (0.24 + bellCalm) * recoveryBoost;
    b.disturbance = _clamp(b.disturbance - dt * decayRate, 0, 100, b.disturbance);

    // 灵气与山林联动：低扰动高生态回升灵气，高扰动侵蚀灵气
    const spiritRate = (b.disturbance > 55 ? -0.35 : 0.14)
      + (b.forestHealth >= 60 && b.waterBalance >= 50 ? 0.10 : 0)
      + (b.guardianResolution === 'slay' ? -0.10 : (b.guardianResolution === 'pact' ? 0.16 : 0));
    b.spiritualEnergy = _clamp(b.spiritualEnergy + dt * spiritRate, 0, 100, b.spiritualEnergy);
    if (b.disturbance > 65) {
      b.forestHealth = _clamp(b.forestHealth - dt * 0.18, 0, 100, b.forestHealth);
    }

    // 守护山灵状态演进
    if (b.guardianState !== 'resolved') {
      if (b.disturbance >= gDef.awakeningThreshold && b.guardianState !== 'awakened' && !eco.activeEncounter) {
        triggerGuardianEncounter(game, id, { source: 'basin_threshold' });
      } else if (b.guardianState === 'dormant' && b.disturbance >= 45) {
        b.guardianState = 'stirring';
      } else if (b.guardianState === 'stirring' && b.disturbance < 30) {
        b.guardianState = 'dormant';
      }
    }
  }

  if (eco.activeEncounter && eco.activeEncounter.tremorTimer > 0) {
    eco.activeEncounter.tremorTimer = Math.max(0, eco.activeEncounter.tremorTimer - dt);
  }
  if (Array.isArray(game.enemies?.surface) && game.enemies.surface.length > 0) {
    reconcileGuardianEncounters(game);
  }
  return eco;
}

function _isGuardianEnemyFor(e, guardianId, basinId) {
  if (!e || typeof e !== 'object') return false;
  if (e.guardianId && e.guardianId === guardianId) return true;
  if (e.typeId && e.typeId === guardianId) return true;
  if (e.type && e.type === guardianId) return true;
  if (e.isGuardian && basinId && e.basinId === basinId) return true;
  return false;
}

function _findLiveGuardianBoss(game, guardianId, basinId) {
  const list = game?.enemies?.surface;
  if (!Array.isArray(list)) return null;
  for (const e of list) {
    if (e && e.hp > 0 && !e._deathSettled && _isGuardianEnemyFor(e, guardianId, basinId)) {
      return e;
    }
  }
  return null;
}

function _removeLiveGuardianBosses(game, guardianId, basinId) {
  const list = game?.enemies?.surface;
  let removed = null;
  if (!Array.isArray(list)) return null;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (_isGuardianEnemyFor(e, guardianId, basinId)) {
      if (!removed) removed = e;
      e._deathSettled = true;
      e.hp = 0;
      list.splice(i, 1);
    }
  }
  return removed;
}

/**
 * 读档 / 帧间对账：将地表存活的太古守护山灵实战 Boss 与 game.ecology 流域/活跃遭遇重新绑定，
 * 补齐实体身份标签并清除已裁决流域的残留山灵实体，确保击杀后必结清流域状态。
 */
export function reconcileGuardianEncounters(game) {
  if (!game || typeof game !== 'object') return null;
  const eco = ensureEcologyState(game);
  const list = game.enemies?.surface;
  if (!Array.isArray(list)) return eco;

  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i];
    if (!e || typeof e !== 'object') continue;
    const rawId = e.guardianId || e.typeId || e.type;
    const isKnownGuardian = typeof rawId === 'string' && Object.hasOwn(GUARDIAN_DEFS, rawId);
    if (!e.isGuardian && !isKnownGuardian) continue;

    const basinId = _resolveBasinId(e.basinId || rawId);
    if (!basinId) continue;
    const b = eco.basins[basinId];
    const gId = BASIN_DEFS[basinId].guardianId;

    // 读档后确保山灵实体保留完整权威标识，便于击杀时回告结算
    e.isGuardian = true;
    e.isBoss = true;
    e.guardianId = gId;
    e.basinId = basinId;

    if (b.guardianState === 'resolved') {
      // 该流域山灵已裁决，清除孤儿活体 Boss 防止读档后重复击杀刷宝
      e._deathSettled = true;
      e.hp = 0;
      list.splice(i, 1);
      continue;
    }

    if (e.hp > 0 && !e._deathSettled) {
      b.guardianState = 'awakened';
      const startedDay = Math.max(1, b.lastAwakenedDay || _finiteCoord(game.day) || 1);
      b.lastAwakenedDay = startedDay;
      const encId = e.encounterId
        || b.activeEncounterId
        || (eco.activeEncounter?.basinId === basinId ? eco.activeEncounter.encounterId : null)
        || _makeEncounterId(basinId, gId, startedDay);
      b.activeEncounterId = encId;
      e.encounterId = encId;
      if (!eco.activeEncounter || eco.activeEncounter.basinId === basinId) {
        eco.activeEncounter = {
          basinId,
          guardianId: gId,
          encounterId: encId,
          startedDay: eco.activeEncounter?.startedDay || startedDay,
          entityId: e.id ?? eco.activeEncounter?.entityId ?? null,
          source: eco.activeEncounter?.source || 'reconciled',
          tremorTimer: eco.activeEncounter?.tremorTimer || 0,
        };
      }
    }
  }
  return eco;
}

/**
 * 触发指定流域的太古守护山灵苏醒遭遇（支持传流域 ID 如 'south' 或山灵 ID 如 'guardian_spring_salamander'）。
 * 严禁静默覆盖另一流域正在进行的活跃山灵遭遇（除非显式传 opts.forceReplace = true）。
 */
export function triggerGuardianEncounter(game, basinOrGuardianId, opts = {}) {
  if (!game) return { ok: false, reason: 'no_game' };
  const eco = ensureEcologyState(game);
  const basinId = _resolveBasinId(basinOrGuardianId);
  if (!basinId) return { ok: false, reason: 'invalid_basin' };

  const b = eco.basins[basinId];
  const gDef = GUARDIAN_DEFS[b.guardianId];
  if (b.guardianState === 'resolved' && !opts.force) {
    return { ok: false, reason: 'already_resolved', basinId, guardianId: gDef.id, basin: getBasinState(game, basinId) };
  }

  // 防覆盖守卫：若另一流域已有活跃苏醒中的山灵遭遇，严禁静默覆盖！
  const existingEnc = eco.activeEncounter;
  if (
    existingEnc &&
    existingEnc.basinId &&
    existingEnc.basinId !== basinId &&
    eco.basins[existingEnc.basinId]?.guardianState === 'awakened' &&
    !opts.forceReplace
  ) {
    return {
      ok: false,
      reason: 'another_encounter_active',
      activeBasinId: existingEnc.basinId,
      activeGuardianId: existingEnc.guardianId,
      basinId,
      guardianId: gDef.id,
      basin: getBasinState(game, basinId),
    };
  }

  // 同流域已处于苏醒态时幂等复用原遭遇与活体 Boss，避免重复刷怪或覆盖 encounterId
  const alreadyAwakened = (b.guardianState === 'awakened') && !opts.force;
  const today = Math.max(1, _finiteCoord(game.day) ?? 1);
  if (!alreadyAwakened || !b.lastAwakenedDay) {
    b.lastAwakenedDay = today;
  }
  const encounterId = b.activeEncounterId
    || (existingEnc?.basinId === basinId ? existingEnc.encounterId : null)
    || _makeEncounterId(basinId, gDef.id, b.lastAwakenedDay, (b.eventCount || 0));

  b.guardianState = 'awakened';
  b.activeEncounterId = encounterId;
  b.disturbance = Math.max(b.disturbance, gDef.awakeningThreshold);
  _unlockKeySafe(game, 'ecology_survey');
  _unlockKeySafe(game, 'guardian_encounter');

  // 若表世界存在且允许实体化，则通过 World.findReachableSpawn 安全生成（或复用现有）太古守护山灵实战 Boss
  let spawnedEntity = _findLiveGuardianBoss(game, gDef.id, basinId);
  const world = game.worlds?.surface;
  if (!spawnedEntity && opts.spawnBoss !== false && world && typeof _entitiesMod?.spawnGuardianBoss === 'function') {
    try {
      const passObj = typeof World.getPass === 'function' ? World.getPass(world, basinId) : null;
      const spawnTx = _finiteCoord(world.spawnX) ?? 44;
      const spawnTy = _finiteCoord(world.spawnY) ?? 44;
      const anchor = _extractTileCoords(passObj?.outerAnchor || passObj?.innerAnchor, spawnTx, spawnTy);
      const safePos = typeof World.findReachableSpawn === 'function'
        ? World.findReachableSpawn(world, {
            origin: { x: anchor.tx * TILE_SIZE + 16, y: anchor.ty * TILE_SIZE + 16 },
            target: { x: spawnTx * TILE_SIZE + 16, y: spawnTy * TILE_SIZE + 16 },
            minDistance: 96,
            maxDistance: 420,
            clearanceRadius: 1,
            avoidRock: true,
          })
        : null;
      if (safePos) {
        spawnedEntity = _entitiesMod.spawnGuardianBoss(game, gDef.id, {
          x: safePos.x,
          y: safePos.y,
          target: { tx: safePos.tx, ty: safePos.ty },
          maxTiles: 40,
          basinId,
          encounterId,
        });
      }
    } catch (_) {}
  }
  if (spawnedEntity) {
    spawnedEntity.isGuardian = true;
    spawnedEntity.guardianId = gDef.id;
    spawnedEntity.basinId = basinId;
    spawnedEntity.encounterId = encounterId;
  }

  eco.activeEncounter = {
    basinId,
    guardianId: gDef.id,
    encounterId,
    startedDay: b.lastAwakenedDay,
    entityId: spawnedEntity?.id || existingEnc?.entityId || null,
    source: alreadyAwakened && existingEnc?.basinId === basinId ? existingEnc.source : String(opts.source || 'manual'),
    tremorTimer: alreadyAwakened ? (existingEnc?.tremorTimer || 0) : 4.5,
  };

  if (!alreadyAwakened) {
    eco.history.unshift({
      kind: 'awaken',
      basinId,
      guardianId: gDef.id,
      encounterId,
      day: b.lastAwakenedDay,
      source: eco.activeEncounter.source,
    });
    if (eco.history.length > 40) eco.history.length = 40;

    if (!opts.silent) {
      game.audio?.play?.('guardian_roar');
      game.toast?.(`🏔️ ${BASIN_DEFS[basinId].name}地脉震鸣！太古山灵【${gDef.name}】苏醒了（可前往[M]舆图抉择镇杀/缔约/安抚/迁引）！`, 'warn');
      game.addLog?.(`🏔️ 山灵苏醒：${BASIN_DEFS[basinId].name}的【${gDef.name}】因山河异动破眠而出！`, 'gold');
    }
    try {
      Kinship.appendSectChronicle?.(game, {
        category: 'ecology',
        icon: gDef.icon,
        title: `${gDef.name}苏醒`,
        text: `${BASIN_DEFS[basinId].name}灵脉震荡，太古守护山灵【${gDef.name}】自山腹暗脉苏醒，宗门面临山河抉择。`,
      });
    } catch (_) {}
  }

  return {
    ok: true,
    basinId,
    guardianId: gDef.id,
    encounterId,
    guardian: gDef,
    basin: getBasinState(game, basinId),
    entity: spawnedEntity,
    alreadyAwakened,
  };
}

/**
 * 显式退散指定流域的未裁决山灵遭遇（用于《南关一夜》封关退灵等剧情收口）：
 * 原子清除对应活体 Boss（不触发死亡掉宝）、回退流域至蛰伏态并压低扰动，
 * 杜绝事后在 [M] 地图白嫖镇杀已退散山灵，且绝不影响其他流域正在进行的山灵遭遇！
 */
export function dismissGuardianEncounter(game, basinOrGuardianId, opts = {}) {
  if (!game) return { ok: false, reason: 'no_game' };
  const eco = ensureEcologyState(game);
  const basinId = _resolveBasinId(basinOrGuardianId);
  if (!basinId) return { ok: false, reason: 'invalid_basin' };

  const b = eco.basins[basinId];
  const gDef = GUARDIAN_DEFS[b.guardianId];
  if (b.guardianState === 'resolved' && !opts.force) {
    return { ok: false, reason: 'already_resolved', basinId, guardianId: gDef.id, basin: getBasinState(game, basinId) };
  }

  const removedBoss = _removeLiveGuardianBosses(game, gDef.id, basinId);
  const wasAwakened = b.guardianState === 'awakened';
  b.guardianState = 'dormant';
  b.activeEncounterId = null;
  b.disturbance = Math.min(b.disturbance, Math.max(0, gDef.awakeningThreshold - 18));
  if (eco.activeEncounter && eco.activeEncounter.basinId === basinId) {
    eco.activeEncounter = null;
  }

  if (wasAwakened || removedBoss) {
    eco.history.unshift({
      kind: 'dismiss',
      basinId,
      guardianId: gDef.id,
      reason: String(opts.reason || 'dismissed'),
      day: Math.max(1, _finiteCoord(game.day) ?? 1),
    });
    if (eco.history.length > 40) eco.history.length = 40;
  }

  return {
    ok: true,
    basinId,
    guardianId: gDef.id,
    wasAwakened,
    removedBoss: Boolean(removedBoss),
    basin: getBasinState(game, basinId),
  };
}

/**
 * 裁决太古守护山灵遭遇：支持 4 种结局抉择
 * - 'slay'    镇杀取魄（唯一权威结算：非实战直接裁决必原子清除活体 Boss；实战击杀回告跳过重复奖品！）
 * - 'pact'    结契共守（需消耗 1 张 mountain_charm，除非 opts.free / _devGodMode）
 * - 'appease' 安魂息怒
 * - 'guide'   引灵迁脉
 * 严格幂等防刷：已裁决山灵重复调用返回 { ok: false, reason: 'already_resolved' }，绝不重复发奖！
 */
export function resolveGuardianEncounter(game, basinOrGuardianId, resolution, opts = {}) {
  if (!game) return { ok: false, reason: 'no_game' };
  const eco = ensureEcologyState(game);
  const basinId = _resolveBasinId(basinOrGuardianId);
  if (!basinId) return { ok: false, reason: 'invalid_basin' };
  if (!VALID_GUARDIAN_RESOLUTIONS.includes(resolution)) {
    return { ok: false, reason: 'invalid_resolution' };
  }

  const b = eco.basins[basinId];
  const bDef = BASIN_DEFS[basinId];
  const gDef = GUARDIAN_DEFS[b.guardianId];
  const rDef = gDef.resolutions[resolution];

  if (b.guardianState === 'resolved' && !opts.force) {
    return { ok: false, reason: 'already_resolved', basinId, guardianId: gDef.id, existing: b.guardianResolution };
  }

  // 未苏醒（或已退散）的山灵禁止从地图/对话凭空「镇杀」白嫖精魄！
  if (resolution === 'slay' && b.guardianState !== 'awakened' && !opts.fromCombat && !opts.force) {
    return { ok: false, reason: 'not_awakened', basinId, guardianId: gDef.id, state: b.guardianState };
  }

  // 结契共守需校验并扣除【山灵安魂符】（无敌/免耗模式除外，缺符绝不扣料）
  if (rDef.reqItem && !opts.free && !game._devGodMode) {
    const reqQty = Math.max(1, _finiteCoord(rDef.reqQty) ?? 1);
    const have = Math.max(0, _finiteCoord(game.inv?.[rDef.reqItem]) ?? 0);
    if (have < reqQty) {
      const itemName = ITEMS[rDef.reqItem]?.name || '山灵安魂符';
      const msg = `与【${gDef.name}】缔结山盟需要【${itemName}】×${reqQty}（当前持有 ${have}）！`;
      game.toast?.(msg, 'warn');
      return { ok: false, reason: 'missing_item', need: rDef.reqItem, reqQty, have, message: msg };
    }
    game.inv[rDef.reqItem] = Math.max(0, have - reqQty);
  }

  const resolvedDay = Math.max(1, _finiteCoord(game.day) ?? 1);
  const encounterId = (typeof opts.encounterId === 'string' && opts.encounterId)
    ? opts.encounterId
    : (b.activeEncounterId
      || (eco.activeEncounter?.basinId === basinId ? eco.activeEncounter.encounterId : null)
      || _makeEncounterId(basinId, gDef.id, b.lastAwakenedDay || resolvedDay));

  // 写入持久化裁决与流域生态变化
  b.guardianState = 'resolved';
  b.guardianResolution = resolution;
  b.resolvedDay = resolvedDay;
  b.resolvedEncounterId = encounterId;
  b.activeEncounterId = null;

  const shift = rDef.basinShift || {};
  if (shift.waterBalance) b.waterBalance = _clamp(b.waterBalance + shift.waterBalance, 0, 100, b.waterBalance);
  if (shift.forestHealth) b.forestHealth = _clamp(b.forestHealth + shift.forestHealth, 0, 100, b.forestHealth);
  if (shift.spiritualEnergy) b.spiritualEnergy = _clamp(b.spiritualEnergy + shift.spiritualEnergy, 0, 100, b.spiritualEnergy);
  if (shift.temperature) b.temperature = _clamp(b.temperature + shift.temperature, 0, 100, b.temperature);
  if (shift.disturbance) b.disturbance = _clamp(b.disturbance + shift.disturbance, 0, 100, b.disturbance);

  if (eco.activeEncounter && eco.activeEncounter.basinId === basinId) {
    eco.activeEncounter = null;
  }

  // 空间记忆按 encounterId 单源落盘（先写权威关隘内锚记忆，再清场活体 Boss 避免双记与双加 guardiansPacified）
  if (resolution === 'pact' || resolution === 'appease' || resolution === 'guide') {
    try { _traditionsMod?.unlockTraditionCandidate?.(game, 'jing_shan_li'); } catch (_) {}
  }
  const surfaceWorld = game.worlds?.surface;
  const passObj = typeof World.getPass === 'function' ? World.getPass(surfaceWorld, basinId) : null;
  const spawnTx = _finiteCoord(surfaceWorld?.spawnX) ?? 44;
  const spawnTy = _finiteCoord(surfaceWorld?.spawnY) ?? 44;
  const loc = _extractTileCoords(passObj?.innerAnchor || passObj?.outerAnchor, spawnTx, spawnTy);
  try {
    _traditionsMod?.recordSpatialMemory?.(game, {
      kind: `guardian_${resolution}`,
      encounterId,
      subjectId: gDef.id,
      subjectName: gDef.name,
      passId: basinId,
      location: { tx: loc.tx, ty: loc.ty },
      intensity: resolution === 'pact' ? 95 : 80,
      label: `于${bDef.name}${rDef.label}【${gDef.name}】`,
    });
  } catch (_) {}

  // 单源清理活体山灵 Boss：
  // · 非实战直接镇杀 (!opts.fromCombat)：原子移除对应活体 Boss（标记 _deathSettled = true），彻底杜绝「点地图镇杀后再进战再拿一份精魄」！
  // · 和平化解 (pact/appease/guide)：仅当战场确有活体 Boss 时触发优雅退场动画，并传 skipMemory/encounterId 杜绝重复记账与掉宝。
  if (resolution === 'slay') {
    if (!opts.fromCombat) {
      const removed = _removeLiveGuardianBosses(game, gDef.id, basinId);
      if (removed && game.activeLayer === 'surface') {
        game.effects?.push?.({ type: 'shockwave', x: removed.x, y: removed.y, radius: 170, life: 0.6, maxLife: 0.6, color: gDef.color });
        game.spawnParticles?.(removed.x, removed.y, gDef.color, 20);
      }
    }
  } else {
    if (typeof _entitiesMod?.pacifyGuardianBoss === 'function') {
      try {
        _entitiesMod.pacifyGuardianBoss(game, gDef.id, resolution, {
          encounterId,
          skipMemory: true,
          location: { tx: loc.tx, ty: loc.ty },
        });
      } catch (_) {}
    }
    _removeLiveGuardianBosses(game, gDef.id, basinId);
  }

  // 权威单源发奖：若由实战击杀回告 (opts.fromCombat) 或调用方指定 opts.skipRewards，跳过 rDef.rewards（实战战利品已由 finalizeEnemyDeath 单次发放，严禁双发！）
  const rewardsGranted = {};
  if (!opts.fromCombat && !opts.skipRewards) {
    for (const [itemId, qty] of Object.entries(rDef.rewards || {})) {
      const n = Math.max(0, _finiteCoord(qty) ?? 0);
      if (n > 0) {
        _grantRewardItem(game, itemId, n);
        rewardsGranted[itemId] = n;
      }
    }
  }

  // 统计与成就计数
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.guardiansResolved = _safeNonNegInt(game.stats.guardiansResolved, 0) + 1;
  if (resolution === 'pact') game.stats.guardianPacts = _safeNonNegInt(game.stats.guardianPacts, 0) + 1;
  if (resolution === 'slay') game.stats.guardiansSlain = _safeNonNegInt(game.stats.guardiansSlain, 0) + 1;

  eco.history.unshift({
    kind: 'resolve',
    basinId,
    guardianId: gDef.id,
    encounterId,
    resolution,
    day: b.resolvedDay,
  });
  if (eco.history.length > 40) eco.history.length = 40;

  try {
    Kinship.appendSectChronicle?.(game, {
      category: 'ecology',
      icon: rDef.icon,
      title: `${gDef.name}·${rDef.label}`,
      text: `宗门于${bDef.name}抉择【${rDef.label}】太古山灵【${gDef.name}】：${rDef.desc}`,
    });
  } catch (_) {}

  game.audio?.play?.(resolution === 'slay' ? 'gong' : 'achievement');
  game.toast?.(`${rDef.icon} 【${gDef.name}】已达成结局「${rDef.label}」！流域持久加成生效！`, 'good');
  game.addLog?.(`${rDef.icon} 山河抉择：${bDef.name}【${gDef.name}】—— ${rDef.label}。`, 'gold');

  return {
    ok: true,
    basinId,
    guardianId: gDef.id,
    encounterId,
    resolution,
    rewards: rewardsGranted,
    bonus: rDef.bonus,
    basin: getBasinState(game, basinId),
  };
}

const VALID_GUARDIAN_STATES = new Set(['dormant', 'stirring', 'awakened', 'resolved']);
const BASIN_NUMERIC_KEYS = ['waterBalance', 'forestHealth', 'spiritualEnergy', 'disturbance', 'temperature'];

/**
 * 严格校验 Schema v4 的 ecology 存档载荷（供 hydrateEcology 与外部导入校验复用）：
 * 拒绝任何嵌套对象隐式转换（如 `{ toString: 0 }`）、非有限数、非法枚举或越界结构，绝不触发 ToPrimitive 异常。
 */
export function validateEcologyPayload(data) {
  if (data === null || data === undefined) {
    return { ok: true, isLegacy: true };
  }
  if (!_isPlainObject(data)) {
    return { ok: false, reason: 'ecology_not_object' };
  }
  if (data.version !== undefined) {
    if (!_isStrictFiniteNumber(data.version) || !Number.isInteger(data.version) || data.version < 1 || data.version > 4) {
      return { ok: false, reason: 'ecology_invalid_version' };
    }
  }
  if (data.basins !== undefined) {
    if (!_isPlainObject(data.basins)) {
      return { ok: false, reason: 'ecology_basins_not_object' };
    }
    for (const [key, raw] of Object.entries(data.basins)) {
      if (!Object.hasOwn(BASIN_DEFS, key)) continue;
      if (!_isPlainObject(raw)) {
        return { ok: false, reason: `ecology_basin_${key}_not_object` };
      }
      if (raw.id !== undefined && raw.id !== key) {
        return { ok: false, reason: `ecology_basin_${key}_id_mismatch` };
      }
      for (const nk of BASIN_NUMERIC_KEYS) {
        if (raw[nk] !== undefined) {
          if (!_isStrictFiniteNumber(raw[nk]) || raw[nk] < -100 || raw[nk] > 200) {
            return { ok: false, reason: `ecology_basin_${key}_invalid_${nk}` };
          }
        }
      }
      if (raw.guardianState !== undefined && (typeof raw.guardianState !== 'string' || !VALID_GUARDIAN_STATES.has(raw.guardianState))) {
        return { ok: false, reason: `ecology_basin_${key}_invalid_guardianState` };
      }
      if (raw.guardianResolution !== undefined && raw.guardianResolution !== null) {
        if (typeof raw.guardianResolution !== 'string' || !VALID_GUARDIAN_RESOLUTIONS.includes(raw.guardianResolution)) {
          return { ok: false, reason: `ecology_basin_${key}_invalid_guardianResolution` };
        }
      }
      if (raw.guardianId !== undefined && raw.guardianId !== BASIN_DEFS[key].guardianId) {
        return { ok: false, reason: `ecology_basin_${key}_invalid_guardianId` };
      }
      if (raw.resolvedDay !== undefined && raw.resolvedDay !== null) {
        if (!_isStrictFiniteNumber(raw.resolvedDay) || !Number.isInteger(raw.resolvedDay) || raw.resolvedDay < 1 || raw.resolvedDay > 1e7) {
          return { ok: false, reason: `ecology_basin_${key}_invalid_resolvedDay` };
        }
      }
      if (raw.lastAwakenedDay !== undefined && raw.lastAwakenedDay !== null) {
        if (!_isStrictFiniteNumber(raw.lastAwakenedDay) || !Number.isInteger(raw.lastAwakenedDay) || raw.lastAwakenedDay < 1 || raw.lastAwakenedDay > 1e7) {
          return { ok: false, reason: `ecology_basin_${key}_invalid_lastAwakenedDay` };
        }
      }
      if (raw.eventCount !== undefined) {
        if (!_isStrictFiniteNumber(raw.eventCount) || !Number.isInteger(raw.eventCount) || raw.eventCount < 0 || raw.eventCount > 1e7) {
          return { ok: false, reason: `ecology_basin_${key}_invalid_eventCount` };
        }
      }
      if (raw.activeEncounterId !== undefined && raw.activeEncounterId !== null && (typeof raw.activeEncounterId !== 'string' || raw.activeEncounterId.length > 120)) {
        return { ok: false, reason: `ecology_basin_${key}_invalid_activeEncounterId` };
      }
      if (raw.resolvedEncounterId !== undefined && raw.resolvedEncounterId !== null && (typeof raw.resolvedEncounterId !== 'string' || raw.resolvedEncounterId.length > 120)) {
        return { ok: false, reason: `ecology_basin_${key}_invalid_resolvedEncounterId` };
      }
    }
  }
  if (data.activeEncounter !== undefined && data.activeEncounter !== null) {
    const enc = data.activeEncounter;
    if (!_isPlainObject(enc)) {
      return { ok: false, reason: 'ecology_activeEncounter_not_object' };
    }
    const bid = _resolveBasinId(enc.basinId || enc.guardianId);
    if (!bid) {
      return { ok: false, reason: 'ecology_activeEncounter_invalid_basin' };
    }
    if (enc.guardianId !== undefined && (typeof enc.guardianId !== 'string' || !Object.hasOwn(GUARDIAN_DEFS, enc.guardianId))) {
      return { ok: false, reason: 'ecology_activeEncounter_invalid_guardianId' };
    }
    if (enc.startedDay !== undefined && (!_isStrictFiniteNumber(enc.startedDay) || !Number.isInteger(enc.startedDay) || enc.startedDay < 1 || enc.startedDay > 1e7)) {
      return { ok: false, reason: 'ecology_activeEncounter_invalid_startedDay' };
    }
    if (enc.source !== undefined && (typeof enc.source !== 'string' || enc.source.length > 80)) {
      return { ok: false, reason: 'ecology_activeEncounter_invalid_source' };
    }
    if (enc.encounterId !== undefined && enc.encounterId !== null && (typeof enc.encounterId !== 'string' || enc.encounterId.length > 120)) {
      return { ok: false, reason: 'ecology_activeEncounter_invalid_encounterId' };
    }
    if (enc.entityId !== undefined && enc.entityId !== null && typeof enc.entityId !== 'string' && !_isStrictFiniteNumber(enc.entityId)) {
      return { ok: false, reason: 'ecology_activeEncounter_invalid_entityId' };
    }
    if (enc.tremorTimer !== undefined && (!_isStrictFiniteNumber(enc.tremorTimer) || enc.tremorTimer < 0 || enc.tremorTimer > 120)) {
      return { ok: false, reason: 'ecology_activeEncounter_invalid_tremorTimer' };
    }
  }
  if (data.history !== undefined) {
    if (!Array.isArray(data.history) || data.history.length > 200) {
      return { ok: false, reason: 'ecology_invalid_history' };
    }
    for (let i = 0; i < data.history.length; i++) {
      const item = data.history[i];
      if (!_isPlainObject(item)) {
        return { ok: false, reason: `ecology_history_${i}_not_object` };
      }
      if (item.day !== undefined && (!_isStrictFiniteNumber(item.day) || item.day < 0 || item.day > 1e7)) {
        return { ok: false, reason: `ecology_history_${i}_invalid_day` };
      }
      for (const sk of ['kind', 'basinId', 'guardianId', 'source', 'encounterId', 'reason']) {
        if (item[sk] !== undefined && item[sk] !== null && (typeof item[sk] !== 'string' || item[sk].length > 120)) {
          return { ok: false, reason: `ecology_history_${i}_invalid_${sk}` };
        }
      }
      if (item.resolution !== undefined && item.resolution !== null && (typeof item.resolution !== 'string' || !VALID_GUARDIAN_RESOLUTIONS.includes(item.resolution))) {
        return { ok: false, reason: `ecology_history_${i}_invalid_resolution` };
      }
    }
  }
  if (data.totalMineEvents !== undefined && (!_isStrictFiniteNumber(data.totalMineEvents) || !Number.isInteger(data.totalMineEvents) || data.totalMineEvents < 0 || data.totalMineEvents > 1e8)) {
    return { ok: false, reason: 'ecology_invalid_totalMineEvents' };
  }
  if (data.totalOverclockSec !== undefined && (!_isStrictFiniteNumber(data.totalOverclockSec) || data.totalOverclockSec < 0 || data.totalOverclockSec > 1e9)) {
    return { ok: false, reason: 'ecology_invalid_totalOverclockSec' };
  }
  if (data.springDisturbed !== undefined && typeof data.springDisturbed !== 'boolean') {
    return { ok: false, reason: 'ecology_invalid_springDisturbed' };
  }
  return { ok: true, isLegacy: false };
}

/** 序列化流域生态与守护山灵状态供 Schema v4 存盘 */
export function serializeEcology(game) {
  const eco = ensureEcologyState(game);
  const basins = {};
  for (const id of BASIN_IDS) {
    const b = eco.basins[id];
    const base = _makeInitialBasin(id);
    basins[id] = {
      id,
      waterBalance: Number(_clamp(b.waterBalance, 0, 100, base.waterBalance).toFixed(2)),
      forestHealth: Number(_clamp(b.forestHealth, 0, 100, base.forestHealth).toFixed(2)),
      spiritualEnergy: Number(_clamp(b.spiritualEnergy, 0, 100, base.spiritualEnergy).toFixed(2)),
      disturbance: Number(_clamp(b.disturbance, 0, 100, base.disturbance).toFixed(2)),
      temperature: Number(_clamp(b.temperature, 0, 100, base.temperature).toFixed(2)),
      guardianState: b.guardianState,
      guardianResolution: b.guardianResolution,
      resolvedDay: b.resolvedDay,
      lastAwakenedDay: b.lastAwakenedDay,
      activeEncounterId: b.activeEncounterId || null,
      resolvedEncounterId: b.resolvedEncounterId || null,
      eventCount: _safeNonNegInt(b.eventCount, 0),
    };
  }
  return {
    version: 1,
    basins,
    activeEncounter: eco.activeEncounter ? {
      basinId: eco.activeEncounter.basinId,
      guardianId: eco.activeEncounter.guardianId,
      encounterId: eco.activeEncounter.encounterId || _makeEncounterId(eco.activeEncounter.basinId, eco.activeEncounter.guardianId, eco.activeEncounter.startedDay),
      startedDay: Math.max(1, _finiteCoord(eco.activeEncounter.startedDay) ?? 1),
      entityId: eco.activeEncounter.entityId ?? null,
      source: typeof eco.activeEncounter.source === 'string' ? eco.activeEncounter.source : 'manual',
      tremorTimer: Number(_clamp(eco.activeEncounter.tremorTimer, 0, 60, 0).toFixed(2)),
    } : null,
    history: eco.history.slice(0, 40).map((h) => ({ ...h })),
    totalMineEvents: _safeNonNegInt(eco.totalMineEvents, 0),
    totalOverclockSec: Number(_safeNonNegNum(eco.totalOverclockSec, 0).toFixed(2)),
    springDisturbed: Boolean(eco.springDisturbed),
  };
}

/**
 * 读档恢复流域生态状态（原子候选态构造 + 严格深检）：
 * - 旧档缺失 ecology（null/undefined）安全初始化全新生态；
 * - 任何畸形嵌套字段（如 { toString: 0 } / NaN / 非法枚举）严格抛出 Error 触发外层读档回滚，绝不污染原 game.ecology！
 * - 合法载荷独立构造候选态后原子落盘，并立即与已加载的活体山灵 Boss 对账绑定。
 */
export function hydrateEcology(game, data) {
  if (!game || typeof game !== 'object') {
    throw new Error('[LingShu Ecology] hydrateEcology requires a valid game instance');
  }
  const check = validateEcologyPayload(data);
  if (!check.ok) {
    throw new Error(`[LingShu Ecology] Invalid ecology save payload (${check.reason})`);
  }
  if (check.isLegacy) {
    const fresh = _createFreshEcologyState();
    game.ecology = fresh;
    return reconcileGuardianEncounters(game);
  }

  // 独立构造候选态（不复用 data 内任何子对象引用，未通过前绝不碰原 game.ecology）
  const candidate = _createFreshEcologyState();
  const rawBasins = data.basins || {};
  for (const id of BASIN_IDS) {
    if (!Object.hasOwn(rawBasins, id)) continue;
    const raw = rawBasins[id];
    const base = candidate.basins[id];
    const validRes = (typeof raw.guardianResolution === 'string' && VALID_GUARDIAN_RESOLUTIONS.includes(raw.guardianResolution))
      ? raw.guardianResolution : null;
    const validState = (typeof raw.guardianState === 'string' && VALID_GUARDIAN_STATES.has(raw.guardianState))
      ? raw.guardianState : 'dormant';
    candidate.basins[id] = {
      id,
      waterBalance: raw.waterBalance !== undefined ? _clamp(raw.waterBalance, 0, 100, base.waterBalance) : base.waterBalance,
      forestHealth: raw.forestHealth !== undefined ? _clamp(raw.forestHealth, 0, 100, base.forestHealth) : base.forestHealth,
      spiritualEnergy: raw.spiritualEnergy !== undefined ? _clamp(raw.spiritualEnergy, 0, 100, base.spiritualEnergy) : base.spiritualEnergy,
      disturbance: raw.disturbance !== undefined ? _clamp(raw.disturbance, 0, 100, base.disturbance) : base.disturbance,
      temperature: raw.temperature !== undefined ? _clamp(raw.temperature, 0, 100, base.temperature) : base.temperature,
      guardianId: base.guardianId,
      guardianState: validRes ? 'resolved' : validState,
      guardianResolution: validRes,
      resolvedDay: raw.resolvedDay ?? null,
      lastAwakenedDay: raw.lastAwakenedDay ?? null,
      activeEncounterId: raw.activeEncounterId ?? null,
      resolvedEncounterId: raw.resolvedEncounterId ?? null,
      eventCount: raw.eventCount !== undefined ? raw.eventCount : 0,
    };
  }

  if (data.activeEncounter) {
    const enc = data.activeEncounter;
    const bid = _resolveBasinId(enc.basinId || enc.guardianId);
    if (bid && candidate.basins[bid].guardianState !== 'resolved') {
      const gId = BASIN_DEFS[bid].guardianId;
      const startedDay = enc.startedDay ?? candidate.basins[bid].lastAwakenedDay ?? 1;
      const encId = enc.encounterId || candidate.basins[bid].activeEncounterId || _makeEncounterId(bid, gId, startedDay);
      candidate.activeEncounter = {
        basinId: bid,
        guardianId: gId,
        encounterId: encId,
        startedDay,
        entityId: enc.entityId ?? null,
        source: enc.source || 'manual',
        tremorTimer: enc.tremorTimer !== undefined ? _clamp(enc.tremorTimer, 0, 60, 0) : 0,
      };
      candidate.basins[bid].activeEncounterId = encId;
    }
  }

  candidate.history = Array.isArray(data.history) ? data.history.slice(0, 40).map((h) => ({ ...h })) : [];
  candidate.totalMineEvents = data.totalMineEvents !== undefined ? data.totalMineEvents : 0;
  candidate.totalOverclockSec = data.totalOverclockSec !== undefined ? data.totalOverclockSec : 0;
  candidate.springDisturbed = data.springDisturbed !== undefined ? data.springDisturbed : false;

  // 全部构造与校验通过后原子安装候选态，并与已恢复的山灵活体实体对账绑定
  game.ecology = candidate;
  ensureEcologyState(game);
  return reconcileGuardianEncounters(game);
}
