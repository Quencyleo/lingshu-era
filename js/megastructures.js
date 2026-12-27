// 《灵枢纪元》第五境 · 巨构移山 — 真多格分阶段巨构 × 运载火箭升空 × 3×3 星舰坠骸采掘系统
// ---------------------------------------------------------------------------------
// · 四座实体多格巨构（3×3 / 5×3，真实跨区块多格占位、共享血量、三阶段建造、耗电联动）：
//   1. terraforming_nexus (地脉重塑天枢 3×3) — 竣工解锁移山填海大陆重塑权柄
//   2. orbital_railcannon (九霄乾坤拒止巨炮 3×3) — 蓄能发射天穹拒止光柱击毁高轨敌母舰
//   3. planetary_dome     (周天护界星穹塔 3×3) — 联动八卦护山大阵与四关关楼拦截天基光矛
//   4. rocket_starport    (破穹运载发射井·巡天母港 5×3) — 装填模块点火升空送往轨道巡天母舰船坞
// · 三阶段建造演进：Stage 1 地基奠基 (12s) → Stage 2 灵枢龙骨 (24s) → Stage 3 竣工启阵 (12s)
// · 3×3 燃烧星舰坠骸：经 TerrainOps.stampCrashWreck 落盘、三段式精密拆解，拆尽后自动释格
// · Schema v5 严格深校验（validate / serialize / hydrate / reset），100% 兼容 v2.8/v2.9 旧档
// ---------------------------------------------------------------------------------

import { ITEMS, TILE_SIZE } from './config.js';
import * as World from './world.js';
import * as Kinship from './kinship.js';
import * as TerrainOps from './terrainOps.js';
import { hasSimulationAuthority, registerSyncChannel } from './coreRegistry.js';

let _vehiclesMod = null;
let _orbitalMod = null;
let _traditionsMod = null;
import('./vehicles.js').then((m) => { _vehiclesMod = m; }).catch(() => null);
import('./orbitalDescent.js').then((m) => { _orbitalMod = m; }).catch(() => null);
import('./traditions.js').then((m) => { _traditionsMod = m; }).catch(() => null);

export const MEGA_STAGES = Object.freeze([
  Object.freeze({ stage: 1, name: '地基奠基', workSec: 12, desc: '勘测灵脉锚点，浇筑多格玄石基座与承重阵纹。' }),
  Object.freeze({ stage: 2, name: '灵枢龙骨', workSec: 24, desc: '搭设天工脚手架，吊装灵枢龙骨与高能导管。' }),
  Object.freeze({ stage: 3, name: '竣工启阵', workSec: 12, desc: '撤去脚手架，汇流灵能试车并举行启阵大典！' }),
]);

export const MEGASTRUCTURE_IDS = Object.freeze([
  'terraforming_nexus',
  'orbital_railcannon',
  'planetary_dome',
  'rocket_starport',
]);

export const MEGASTRUCTURE_DEFS = Object.freeze({
  terraforming_nexus: Object.freeze({
    id: 'terraforming_nexus',
    name: '地脉重塑天枢',
    shortName: '地脉天枢',
    icon: '山',
    width: 3,
    height: 3,
    maxHp: 3200,
    powerUse: 60,
    minEra: 2,
    unlockKey: 'megastructures',
    commissionUnlocks: Object.freeze(['terraforming_edicts', 'megastructures']),
    cost: Object.freeze({ stone: 80, iron: 60, spirit_stone: 24, chip: 8, resonance_core: 2 }),
    stageWork: Object.freeze([12, 24, 12]),
    desc: '3×3 巨型地脉调谐阵枢。竣工后解锁移山碎岳、拔地起岭、填海造陆与引脉开河等大陆级重塑伟力！',
  }),
  orbital_railcannon: Object.freeze({
    id: 'orbital_railcannon',
    name: '九霄乾坤拒止巨炮',
    shortName: '拒止巨炮',
    icon: '雷',
    width: 3,
    height: 3,
    maxHp: 3600,
    powerUse: 95,
    minEra: 3,
    unlockKey: 'megastructures',
    commissionUnlocks: Object.freeze(['offworld_events', 'megastructures']),
    cost: Object.freeze({ iron: 90, copper: 60, spirit_stone: 30, chip: 14, battery: 8 }),
    stageWork: Object.freeze([12, 24, 12]),
    maxCharge: 100,
    chargePerSec: 12.5,
    shotDamage: 1850,
    desc: '3×3 对天轨道电磁灵能炮台。满电蓄能后可向高轨敌方母舰发射青金反制光柱，击毁敌舰并令其坠落大陆化为可采掘的 3×3 星舰坠骸！',
  }),
  planetary_dome: Object.freeze({
    id: 'planetary_dome',
    name: '周天护界星穹塔',
    shortName: '护界星穹塔',
    icon: '盾',
    width: 3,
    height: 3,
    maxHp: 4000,
    powerUse: 80,
    minEra: 3,
    unlockKey: 'megastructures',
    commissionUnlocks: Object.freeze(['offworld_events', 'megastructures']),
    cost: Object.freeze({ stone: 70, iron: 70, spirit_stone: 36, chip: 12, resonance_core: 3 }),
    stageWork: Object.freeze([12, 24, 12]),
    maxShieldCharge: 1000,
    shieldRegenPerSec: 36,
    desc: '3×3 护界穹顶主塔。联动八卦护山大阵与四关镇山关楼，在高空半路拦截碎岳天基光矛与蒸海轨炮！',
  }),
  rocket_starport: Object.freeze({
    id: 'rocket_starport',
    name: '破穹运载发射井 · 巡天母港',
    shortName: '巡天母港',
    icon: '舰',
    width: 5,
    height: 3,
    maxHp: 4800,
    powerUse: 110,
    minEra: 3,
    unlockKey: 'megastructures',
    commissionUnlocks: Object.freeze(['orbital_ship', 'megastructures']),
    cost: Object.freeze({ iron: 120, copper: 80, spirit_stone: 40, chip: 20, battery: 12, mech_core: 2 }),
    stageWork: Object.freeze([12, 24, 12]),
    launchFuelCost: Object.freeze({ spirit_stone: 12, battery: 4 }),
    launchDuration: 5.5,
    desc: '5×3 跨区块破穹运载发射井。装填工业产线制造的舰体/引擎/光矛模块后点火升空，送往近地轨道船坞逐格拼装【巡天仙舰】！',
  }),
});

export const CANONICAL_ORBITAL_MODULES = Object.freeze([
  'hull_keel', 'command_bridge', 'warp_drive', 'fusion_reactor', 'shield_gen',
  'eco_farm_bay', 'cultivation_chamber', 'bow_orbital_lance', 'drop_pod_bay',
]);

export const ROCKET_MODULE_ALLOWLIST = Object.freeze([
  'hull_keel', 'command_bridge', 'warp_drive', 'fusion_reactor', 'shield_gen',
  'eco_farm_bay', 'cultivation_chamber', 'bow_orbital_lance', 'drop_pod_bay',
  'rocket_module', 'ship_hull', 'ship_bridge', 'warp_engine', 'fusion_core',
  'shield_emitter', 'orbital_lance', 'bio_dome', 'cult_chamber', 'drop_bay',
]);

const ORBITAL_PAYLOAD_ALIASES = Object.freeze({
  rocket_module: 'hull_keel',
  ship_hull: 'hull_keel',
  ship_bridge: 'command_bridge',
  warp_engine: 'warp_drive',
  fusion_core: 'fusion_reactor',
  shield_emitter: 'shield_gen',
  bio_dome: 'eco_farm_bay',
  cult_chamber: 'cultivation_chamber',
  orbital_lance: 'bow_orbital_lance',
  drop_bay: 'drop_pod_bay',
});

function _mapOrbitalPayloadKey(rawKey) {
  if (typeof rawKey !== 'string' || !rawKey) return null;
  if (CANONICAL_ORBITAL_MODULES.includes(rawKey)) return rawKey;
  if (Object.prototype.hasOwnProperty.call(ORBITAL_PAYLOAD_ALIASES, rawKey)) {
    return ORBITAL_PAYLOAD_ALIASES[rawKey];
  }
  return null;
}

function _normalizeOrbitalPayloadMap(rawMap) {
  const mapped = {};
  if (!_isPlainObject(rawMap)) return mapped;
  for (const [k, v] of Object.entries(rawMap)) {
    const n = _isStrictInt(v) ? v : Math.floor(Number(v) || 0);
    if (n <= 0) continue;
    if (k === 'rocket_module') {
      // 与 vehicles.js receiveRocketPayload 保持 1:1 语义一致：每枚工业运载火箭模块提供 1 舰体龙骨 + 1 聚灵聚变堆
      mapped.hull_keel = (mapped.hull_keel || 0) + n;
      mapped.fusion_reactor = (mapped.fusion_reactor || 0) + n;
      continue;
    }
    const target = _mapOrbitalPayloadKey(k);
    if (!target) continue;
    mapped[target] = (mapped[target] || 0) + n;
  }
  return mapped;
}

/** 单一权威竣工判定：严格要求 commissioned === true 且 hp > 0（绝不把未竣工的 Stage 3 当作已竣工！） */
export function isMegastructureOperational(mega) {
  return Boolean(
    mega && typeof mega === 'object' &&
    mega.commissioned === true &&
    _isStrictFiniteNumber(mega.hp) && mega.hp > 0
  );
}

function _isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function _isStrictFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function _isStrictInt(v) {
  return typeof v === 'number' && Number.isInteger(v) && Number.isSafeInteger(v);
}

function _safeClamp(v, lo, hi, fallback = lo) {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.max(lo, Math.min(hi, v));
  return fallback;
}

function _unlockKeySafe(game, key) {
  if (!game || !key) return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes(key)) game.unlockedSystems.push(key);
}

function _isMegastructureUnlocked(game, def) {
  if (!game || !def) return false;
  if (game._devGodMode || game._devUnlocked) return true;
  if (typeof game.isUnlocked === 'function') {
    return Boolean(game.isUnlocked(def.unlockKey || 'megastructures'));
  }
  if (Array.isArray(game.unlockedSystems)) {
    return game.unlockedSystems.includes(def.unlockKey || 'megastructures');
  }
  return false;
}

function _grantSafeItem(game, itemId, qty) {
  if (!game || typeof itemId !== 'string' || qty <= 0) return false;
  if (typeof game.addItem === 'function') {
    game.addItem(itemId, qty);
    return true;
  }
  if (!game.inv || typeof game.inv !== 'object') game.inv = {};
  game.inv[itemId] = (Number(game.inv[itemId]) || 0) + qty;
  return true;
}

function _createFreshState() {
  return {
    version: 1,
    nextSeq: 1,
    structures: [],
    wrecks: [],
    commissionedHistory: {
      terraforming_nexus: false,
      orbital_railcannon: false,
      planetary_dome: false,
      rocket_starport: false,
    },
    pendingLaunches: [],
    deliveredLaunchIds: [],
    orbitalPayloadInbox: [],
    totalLaunches: 0,
    totalShotsFired: 0,
    totalIntercepts: 0,
    totalWrecksSalvaged: 0,
  };
}

/** 跨槽切换 / 开新局时彻底清零巨构与坠骸状态 */
export function resetMegastructuresState(game) {
  if (!game || typeof game !== 'object') return null;
  game.megastructures = _createFreshState();
  return game.megastructures;
}

/** 确保 game.megastructures 存在且结构规范（兼容旧版 Schema v4 存档） */
export function ensureMegastructuresState(game) {
  if (!game || typeof game !== 'object') return _createFreshState();
  if (!_isPlainObject(game.megastructures)) {
    game.megastructures = _createFreshState();
    return game.megastructures;
  }
  const st = game.megastructures;
  st.version = 1;
  st.nextSeq = _isStrictInt(st.nextSeq) && st.nextSeq >= 1 ? st.nextSeq : 1;
  if (!Array.isArray(st.structures)) st.structures = [];
  if (!Array.isArray(st.wrecks)) st.wrecks = [];
  if (!_isPlainObject(st.commissionedHistory)) st.commissionedHistory = {};
  for (const id of MEGASTRUCTURE_IDS) {
    st.commissionedHistory[id] = Boolean(st.commissionedHistory[id]);
  }
  if (!Array.isArray(st.pendingLaunches)) st.pendingLaunches = [];
  if (!Array.isArray(st.deliveredLaunchIds)) st.deliveredLaunchIds = [];
  if (!Array.isArray(st.orbitalPayloadInbox)) st.orbitalPayloadInbox = [];
  st.totalLaunches = _isStrictInt(st.totalLaunches) && st.totalLaunches >= 0 ? st.totalLaunches : 0;
  st.totalShotsFired = _isStrictInt(st.totalShotsFired) && st.totalShotsFired >= 0 ? st.totalShotsFired : 0;
  st.totalIntercepts = _isStrictInt(st.totalIntercepts) && st.totalIntercepts >= 0 ? st.totalIntercepts : 0;
  st.totalWrecksSalvaged = _isStrictInt(st.totalWrecksSalvaged) && st.totalWrecksSalvaged >= 0 ? st.totalWrecksSalvaged : 0;
  return st;
}

/** 查询指定坐标是否属于某座巨构 */
export function getMegastructureAt(game, tx, ty) {
  const st = ensureMegastructuresState(game);
  const x = Math.floor(Number(tx));
  const y = Math.floor(Number(ty));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const m of st.structures) {
    if (!m) continue;
    if (x >= m.anchorTx && x < m.anchorTx + m.width && y >= m.anchorTy && y < m.anchorTy + m.height) {
      return m;
    }
  }
  return null;
}

/** 查询指定坐标是否属于某座 3×3 星舰坠骸 */
export function getWreckAt(game, tx, ty) {
  const st = ensureMegastructuresState(game);
  const x = Math.floor(Number(tx));
  const y = Math.floor(Number(ty));
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const w of st.wrecks) {
    if (!w || w.salvaged) continue;
    if (x >= w.anchorTx && x < w.anchorTx + w.width && y >= w.anchorTy && y < w.anchorTy + w.height) {
      return w;
    }
  }
  return null;
}

/** 查询宗门是否已拥有至少一座竣工启阵的指定巨构（严格 commissioned === true && hp > 0） */
export function hasCommissionedMegastructure(game, kind) {
  const st = ensureMegastructuresState(game);
  return st.structures.some((m) => isMegastructureOperational(m) && m.kind === kind);
}

/** 返回全部在建与竣工巨构合计耗电功率（供 factory.js 权威电网与面板单源复用） */
export function getTotalMegastructurePowerUse(game) {
  const st = ensureMegastructuresState(game);
  let total = 0;
  for (const m of st.structures) {
    if (!m || !_isStrictFiniteNumber(m.hp) || m.hp <= 0) continue;
    const def = MEGASTRUCTURE_DEFS[m.kind];
    if (!def) continue;
    total += m.commissioned === true ? def.powerUse : Math.round(def.powerUse * 0.25);
  }
  return total;
}

/** 按电网优先回路拆分巨构耗电负荷（护山防御回路：星穹塔/拒止炮；工业回路：地脉天枢/发射井） */
export function getMegastructurePowerBreakdown(game) {
  const st = ensureMegastructuresState(game);
  let defenseUse = 0;
  let industryUse = 0;
  const consumers = [];
  for (const m of st.structures) {
    if (!m || !_isStrictFiniteNumber(m.hp) || m.hp <= 0) continue;
    const def = MEGASTRUCTURE_DEFS[m.kind];
    if (!def) continue;
    const use = m.commissioned === true ? def.powerUse : Math.round(def.powerUse * 0.25);
    if (use <= 0) continue;
    if (m.kind === 'planetary_dome' || m.kind === 'orbital_railcannon') {
      defenseUse += use;
    } else {
      industryUse += use;
    }
    const cxTile = m.anchorTx + Math.floor((m.width || def.width || 3) / 2);
    const cyTile = m.anchorTy + Math.floor((m.height || def.height || 3) / 2);
    consumers.push({
      id: m.kind,
      megaId: m.id,
      x: cxTile,
      y: cyTile,
      cx: (m.anchorTx + (m.width || def.width || 3) / 2) * TILE_SIZE,
      cy: (m.anchorTy + (m.height || def.height || 3) / 2) * TILE_SIZE,
      powerUse: use,
    });
  }
  return { defenseUse, industryUse, totalUse: defenseUse + industryUse, consumers };
}

/** 纯预检：检查是否可在 (anchorTx, anchorTy) 奠基指定巨构 */
export function canStartMegastructure(game, kind, anchorTx, anchorTy, opts = {}) {
  if (!game || !game.worlds?.surface) return { ok: false, reason: 'no_world' };
  if (game.activeLayer && game.activeLayer !== 'surface') return { ok: false, reason: 'surface_only' };
  const def = (typeof kind === 'string' && Object.hasOwn(MEGASTRUCTURE_DEFS, kind)) ? MEGASTRUCTURE_DEFS[kind] : null;
  if (!def) return { ok: false, reason: 'invalid_megastructure' };

  if (!opts.bypassUnlock && !_isMegastructureUnlocked(game, def)) {
    return { ok: false, reason: 'locked', message: `尚未解锁巨构工程（${def.name}）！` };
  }

  // 资源预检（free / _devGodMode 除外）
  const missing = [];
  if (!opts.free && !game._devGodMode) {
    for (const [itemId, qty] of Object.entries(def.cost)) {
      const have = Math.floor(Number(game.inv?.[itemId]) || 0);
      if (have < qty) missing.push({ itemId, need: qty, have });
    }
    if (missing.length > 0) {
      return { ok: false, reason: 'missing_materials', missing, message: `建造【${def.name}】灵材不足！` };
    }
  }

  const fpCheck = TerrainOps.canReserveFootprint(game.worlds.surface, anchorTx, anchorTy, def.width, def.height, {
    clearRock: Boolean(opts.clearRock),
    clearResources: Boolean(opts.clearResources),
  });
  if (!fpCheck.ok) {
    return { ok: false, reason: fpCheck.reason, failedTile: fpCheck.failedTile, message: `【${def.name}】${def.width}×${def.height} 选址受阻（${fpCheck.reason}）！` };
  }

  return { ok: true, def, anchorTx: fpCheck.anchorTx, anchorTy: fpCheck.anchorTy, width: def.width, height: def.height };
}

/**
 * 奠基开工一座真实多格巨构（Stage 1 地基奠基）：
 * 先通过 TerrainOps.reserveFootprint 原子锁定 3×3 / 5×3 多格占位（含跨区块与四关连通校验），
 * 仅在占格全部成功后原子扣除灵材，任何单格失败零扣材、零残留！
 */
export function startMegastructure(game, kind, anchorTx, anchorTy, opts = {}) {
  const pre = canStartMegastructure(game, kind, anchorTx, anchorTy, opts);
  if (!pre.ok) {
    if (pre.message && !opts.silent) game?.toast?.(pre.message, 'warn');
    return pre;
  }

  const st = ensureMegastructuresState(game);
  const def = pre.def;
  const world = game.worlds.surface;
  const id = `mega_${kind}_${st.nextSeq++}`;

  // 事务性多格占格（含四关连通验证，失败立即回滚！）
  const fpRes = TerrainOps.reserveFootprint(world, id, pre.anchorTx, pre.anchorTy, def.width, def.height, {
    game,
    kind,
    solid: true,
    clearRock: Boolean(opts.clearRock),
    clearResources: Boolean(opts.clearResources),
  });
  if (!fpRes.ok) {
    const msg = fpRes.reason === 'blocks_pass_corridor'
      ? `【${def.name}】不可截断四关战略走廊，请换址奠基！`
      : `【${def.name}】多格奠基失败（${fpRes.reason}）！`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return { ok: false, reason: fpRes.reason, blockedPasses: fpRes.blockedPasses, message: msg };
  }

  // 仅在多格占格事务成功后扣料
  if (!opts.free && !game._devGodMode) {
    for (const [itemId, qty] of Object.entries(def.cost)) {
      game.inv[itemId] = Math.max(0, Math.floor(Number(game.inv?.[itemId]) || 0) - qty);
    }
  }

  const mega = {
    id,
    kind,
    name: def.name,
    shortName: def.shortName,
    icon: def.icon,
    anchorTx: fpRes.anchorTx,
    anchorTy: fpRes.anchorTy,
    width: def.width,
    height: def.height,
    stage: 1, // 1: 地基奠基, 2: 灵枢龙骨, 3: 竣工启阵
    stageWorkDone: 0,
    stageWorkTotal: def.stageWork[0],
    stageProgress: 0,
    commissioned: false,
    hp: Math.round(def.maxHp * 0.35),
    maxHp: def.maxHp,
    powerUse: def.powerUse,
    charge: 0,
    maxCharge: def.maxCharge || 0,
    shieldCharge: 0,
    maxShieldCharge: def.maxShieldCharge || 0,
    beamAnim: null,
    rocketPayload: {},
    rocketAnim: null,
    launchesCount: 0,
    createdDay: Math.max(1, Math.floor(Number(game.day) || 1)),
    commissionedDay: null,
  };
  st.structures.push(mega);
  world._powerGridDirty = true;

  if (opts.instant) {
    completeMegastructureInstant(game, mega.id, { silent: opts.silent });
  } else if (!opts.silent) {
    game.audio?.play?.('build');
    game.toast?.(`${def.icon} 【${def.name}】(${def.width}×${def.height}) 已开始第一阶段【地基奠基】！`, 'good');
    game.addLog?.(`${def.icon} 巨构开工：【${def.name}】落址 (${mega.anchorTx},${mega.anchorTy})，进入「地基奠基」阶段。`, 'gold');
  }

  return { ok: true, mega, footprint: fpRes };
}

function _finalizeCommission(game, mega, opts = {}) {
  if (!mega || mega.commissioned) return false;
  const st = ensureMegastructuresState(game);
  const def = MEGASTRUCTURE_DEFS[mega.kind];
  mega.stage = 3;
  mega.stageWorkTotal = def?.stageWork?.[2] || 12;
  mega.stageWorkDone = mega.stageWorkTotal;
  mega.stageProgress = 1;
  mega.commissioned = true;
  mega.hp = mega.maxHp;
  mega.commissionedDay = Math.max(1, Math.floor(Number(game.day) || 1));
  if (mega.maxCharge > 0) mega.charge = mega.maxCharge;
  if (mega.maxShieldCharge > 0) mega.shieldCharge = mega.maxShieldCharge;
  if (game.worlds?.surface) game.worlds.surface._powerGridDirty = true;

  st.commissionedHistory[mega.kind] = true;
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.megastructuresCommissioned = (Number(game.stats.megastructuresCommissioned) || 0) + 1;

  for (const key of (def?.commissionUnlocks || [])) {
    _unlockKeySafe(game, key);
  }

  const centerTx = mega.anchorTx + Math.floor(mega.width / 2);
  const centerTy = mega.anchorTy + Math.floor(mega.height / 2);
  try {
    _traditionsMod?.recordSpatialMemory?.(game, {
      kind: 'megastructure_commissioned',
      encounterId: `mega_comm_${mega.id}`,
      subjectId: mega.kind,
      subjectName: mega.name,
      location: { tx: centerTx, ty: centerTy },
      intensity: 96,
      label: `擎天巨构【${mega.name}】于 (${mega.anchorTx},${mega.anchorTy}) 竣工启阵`,
    });
  } catch (_) {}

  try {
    Kinship.appendSectChronicle?.(game, {
      category: 'megastructure',
      icon: mega.icon,
      title: `巨构竣工·${mega.name}`,
      text: `历经地基奠基、灵枢龙骨、竣工启阵三阶伟业，${mega.width}×${mega.height} 巨构【${mega.name}】正式启阵！`,
    });
  } catch (_) {}

  if (!opts.silent) {
    game.audio?.play?.('gong');
    game.toast?.(`擎天巨构【${mega.name}】竣工启阵！宗门威能迈入新纪元！`, 'good');
    game.addLog?.(`巨构竣工：【${mega.name}】(${mega.width}×${mega.height}) 启阵成功！`, 'gold');
    if (game.activeLayer === 'surface') {
      const px = (mega.anchorTx + mega.width / 2) * TILE_SIZE;
      const py = (mega.anchorTy + mega.height / 2) * TILE_SIZE;
      game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: 220, life: 0.9, maxLife: 0.9, color: '#38f9d7' });
      game.spawnParticles?.(px, py, '#fde68a', 32);
      game.spawnFloat?.(px, py - 24, `${mega.name} 竣工启阵！`, '#fde68a');
    }
  }
  return true;
}

/** 向指定在建巨构推进工时（秒），自动跨阶段推进 Stage 1 → Stage 2 → Stage 3 竣工启阵 */
export function contributeConstructionWork(game, megaId, workSec = 1, opts = {}) {
  const st = ensureMegastructuresState(game);
  const mega = st.structures.find((m) => m && m.id === megaId);
  if (!mega || mega.hp <= 0) return { ok: false, reason: 'not_found' };
  if (mega.commissioned) return { ok: true, commissioned: true, stage: 3, stageProgress: 1, mega };

  const def = MEGASTRUCTURE_DEFS[mega.kind];
  if (!def) return { ok: false, reason: 'invalid_kind' };

  let rem = Math.max(0, Number(workSec) || 0);
  while (rem > 0 && !mega.commissioned) {
    const stageIdx = Math.max(0, Math.min(2, mega.stage - 1));
    const needTotal = def.stageWork[stageIdx] || 12;
    mega.stageWorkTotal = needTotal;
    const left = Math.max(0, needTotal - mega.stageWorkDone);
    if (rem >= left) {
      rem -= left;
      if (mega.stage < 3) {
        mega.stage += 1;
        mega.stageWorkDone = 0;
        mega.stageWorkTotal = def.stageWork[mega.stage - 1] || 12;
        mega.stageProgress = 0;
        mega.commissioned = false;
        mega.hp = Math.min(mega.maxHp, Math.round(mega.maxHp * (mega.stage === 2 ? 0.65 : 0.90)));
        if (!opts.silent) {
          const stName = MEGA_STAGES[mega.stage - 1]?.name || `第${mega.stage}阶段`;
          game.toast?.(`【${mega.name}】进入第 ${mega.stage} 阶段【${stName}】！`, 'good');
        }
      } else {
        _finalizeCommission(game, mega, opts);
      }
    } else {
      mega.stageWorkDone += rem;
      mega.stageProgress = Math.max(0, Math.min(1, mega.stageWorkDone / needTotal));
      rem = 0;
    }
  }
  return { ok: true, commissioned: mega.commissioned, stage: mega.stage, stageProgress: mega.stageProgress, mega };
}

/** 立即完成巨构三阶段竣工（供调试演示或无敌模式使用） */
export function completeMegastructureInstant(game, megaId, opts = {}) {
  const st = ensureMegastructuresState(game);
  const mega = st.structures.find((m) => m && m.id === megaId);
  if (!mega) return { ok: false, reason: 'not_found' };
  _finalizeCommission(game, mega, opts);
  return { ok: true, mega };
}

function _isDefenseGridPowered(game) {
  if (!game?.power || typeof game.power !== 'object') return false;
  const gen = Number(game.power.gen) || 0;
  if (gen <= 0) return false;
  const defRatio = Number(game.power.defenseRatio ?? game.power.formationRatio ?? game.power.ratio);
  return Number.isFinite(defRatio) ? defRatio >= 0.25 : true;
}

/**
 * 九霄乾坤拒止巨炮唯一权威开火事务（供 UI、orbitalDescent、raidDirector 统一复用）：
 * 严格校验 commissioned === true && hp > 0、防御电网供电 ≥ 25%、且蓄能 charge >= 100，
 * 原子扣清 charge = 0 并计次 +1，彻底杜绝 0 蓄能偷射或连射不扣蓄能！
 */
export function fireOrbitalRailcannon(game, targetShipId = null, opts = {}) {
  const st = ensureMegastructuresState(game);
  const operational = st.structures.filter((m) => isMegastructureOperational(m) && m.kind === 'orbital_railcannon');
  if (operational.length === 0) {
    const message = '尚未竣工【九霄乾坤拒止巨炮】！';
    if (!opts.silent) game?.toast?.(message, 'warn');
    return { ok: false, reason: 'no_railcannon', message };
  }

  if (!opts.force && !_isDefenseGridPowered(game)) {
    const message = '灵能电网供电不足（防御回路需 ≥ 25% 供电），九霄乾坤拒止巨炮无法开火！';
    if (!opts.silent) game?.toast?.(message, 'warn');
    return { ok: false, reason: 'no_power', message };
  }

  const ready = operational.find((m) => opts.force || (Number(m.charge) || 0) >= (m.maxCharge || 100) - 0.01);
  if (!ready) {
    const maxFound = operational.reduce((best, m) => Math.max(best, Number(m.charge) || 0), 0);
    const message = `九霄乾坤拒止巨炮尚在蓄能中（当前 ${Math.floor(maxFound)}/100），请稍候！`;
    if (!opts.silent) game?.toast?.(message, 'warn');
    return { ok: false, reason: 'charging', charge: maxFound, maxCharge: 100, message };
  }

  const def = MEGASTRUCTURE_DEFS.orbital_railcannon;
  const dmg = (typeof opts.damage === 'number' && Number.isFinite(opts.damage) && opts.damage > 0)
    ? opts.damage
    : def.shotDamage;
  ready.charge = 0;
  st.totalShotsFired += 1;

  const px = (ready.anchorTx + ready.width / 2) * TILE_SIZE;
  const py = (ready.anchorTy + ready.height / 2) * TILE_SIZE;
  ready.beamAnim = {
    x: px,
    y: py,
    timer: 1.6,
    maxTimer: 1.6,
    color: '#38f9d7',
    targetShipId: targetShipId || null,
  };

  let hitResult = null;
  if (!opts.skipOrbitalApply && typeof _orbitalMod?.applyRailcannonHit === 'function') {
    try {
      hitResult = _orbitalMod.applyRailcannonHit(game, {
        megaId: ready.id,
        fromTx: ready.anchorTx + 1,
        fromTy: ready.anchorTy + 1,
        damage: dmg,
        targetShipId,
      });
    } catch (_) {}
  }

  if (!opts.silent) {
    game.audio?.play?.('railcannon_fire');
    game.addScreenShake?.(8.5);
    if (game.activeLayer === 'surface') {
      game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: 190, life: 0.75, maxLife: 0.75, color: '#38f9d7' });
      game.spawnParticles?.(px, py - 24, '#7dd3fc', 30);
      game.spawnFloat?.(px, py - 42, `九霄拒止炮发射！（${dmg} 轨道伤害）`, '#38f9d7');
    }
    game.toast?.(`【九霄乾坤拒止巨炮】向高轨轰出青金光柱（${dmg} 威能）！`, 'good');
  }

  return {
    ok: true,
    megaId: ready.id,
    fromTx: ready.anchorTx + 1,
    fromTy: ready.anchorTy + 1,
    damage: dmg,
    totalShotsFired: st.totalShotsFired,
    beamAnim: ready.beamAnim,
    hitResult,
  };
}

/**
 * 周天护界星穹塔拦截高空天基光矛（供 formation.js 与 orbitalDescent.js 调用）：
 * 优先消耗星穹塔护盾储量，半空拦截碎岳光矛与蒸海轨炮，保护大陆山川！
 */
export function tryInterceptWithDome(game, tx, ty, dmg = 450) {
  const st = ensureMegastructuresState(game);
  const need = Math.max(120, Math.round(Number(dmg) || 450));
  const dome = st.structures.find((m) =>
    isMegastructureOperational(m) && m.kind === 'planetary_dome' && m.shieldCharge >= need * 0.55
  );
  if (!dome) return { intercepted: false, reason: 'no_charged_dome' };

  const consumed = Math.min(dome.shieldCharge, need);
  dome.shieldCharge = Math.max(0, dome.shieldCharge - consumed);
  st.totalIntercepts += 1;
  dome.beamAnim = {
    x: (dome.anchorTx + dome.width / 2) * TILE_SIZE,
    y: (dome.anchorTy + dome.height / 2) * TILE_SIZE,
    targetX: (Number(tx) + 0.5) * TILE_SIZE,
    targetY: (Number(ty) + 0.5) * TILE_SIZE,
    timer: 1.4,
    maxTimer: 1.4,
    color: '#60a5fa',
  };

  if (game.activeLayer === 'surface') {
    const px = (Number(tx) + 0.5) * TILE_SIZE;
    const py = (Number(ty) + 0.5) * TILE_SIZE;
    game.audio?.play?.('achievement');
    game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: 180, life: 0.85, maxLife: 0.85, color: '#60a5fa' });
    game.spawnFloat?.(px, py - 28, '周天星穹塔半空拦截天基光矛！', '#93c5fd');
  }
  game.toast?.(`【周天护界星穹塔】张开护界光幕，半空截断高轨光矛（耗盾 ${Math.round(consumed)}）！`, 'good');

  return {
    intercepted: true,
    megaId: dome.id,
    consumed,
    remainingShield: Math.round(dome.shieldCharge),
  };
}

/** 向 5×3 破穹运载发射井装填合法轨道母舰模块（严格拦截生铁等非轨道原生原料，杜绝白嫖入轨启动包！） */
export function loadRocketPayload(game, megaId, itemId, qty = 1, opts = {}) {
  const st = ensureMegastructuresState(game);
  const port = megaId
    ? st.structures.find((m) => m && m.id === megaId && m.kind === 'rocket_starport')
    : st.structures.find((m) => isMegastructureOperational(m) && m.kind === 'rocket_starport');
  if (!isMegastructureOperational(port)) {
    return { ok: false, reason: 'no_commissioned_starport', message: '请先竣工 5×3【破穹运载发射井】！' };
  }
  const hasInFlight = st.pendingLaunches.some((l) => l && !l.delivered && l.starportId === port.id);
  if (port.rocketAnim?.active || hasInFlight) {
    return { ok: false, reason: 'launch_in_progress', message: '运载火箭正在发射升空中！' };
  }
  const canonicalId = _mapOrbitalPayloadKey(itemId);
  if (!canonicalId || !ROCKET_MODULE_ALLOWLIST.includes(itemId)) {
    return { ok: false, reason: 'invalid_payload_item', message: '运载火箭仅可装填合法的轨道母舰组件！' };
  }
  const n = Math.max(1, Math.min(50, Math.floor(Number(qty) || 1)));
  if (!opts.free && !game._devGodMode) {
    const have = Math.floor(Number(game.inv?.[itemId]) || 0);
    if (have < n) {
      return { ok: false, reason: 'insufficient_item', itemId, need: n, have, message: `库存【${ITEMS[itemId]?.name || itemId}】不足（需 ${n}，现有 ${have}）！` };
    }
    game.inv[itemId] = Math.max(0, have - n);
  }
  if (!_isPlainObject(port.rocketPayload)) port.rocketPayload = {};
  if (itemId === 'rocket_module') {
    port.rocketPayload.hull_keel = (Number(port.rocketPayload.hull_keel) || 0) + n;
    port.rocketPayload.fusion_reactor = (Number(port.rocketPayload.fusion_reactor) || 0) + n;
  } else {
    port.rocketPayload[canonicalId] = (Number(port.rocketPayload[canonicalId]) || 0) + n;
  }
  return { ok: true, megaId: port.id, itemId, canonicalId, added: n, payload: { ...port.rocketPayload } };
}

/** 点火发射破穹运载火箭：写入持久化 pendingLaunches[]，飞行中存读档 100% 保货并幂等送达轨道船坞！ */
export function launchRocket(game, megaId = null, opts = {}) {
  const st = ensureMegastructuresState(game);
  const port = megaId
    ? st.structures.find((m) => m && m.id === megaId && m.kind === 'rocket_starport')
    : st.structures.find((m) => isMegastructureOperational(m) && m.kind === 'rocket_starport');
  if (!isMegastructureOperational(port)) {
    return { ok: false, reason: 'no_commissioned_starport', message: '尚未竣工【破穹运载发射井】！' };
  }
  const hasInFlight = st.pendingLaunches.some((l) => l && !l.delivered && l.starportId === port.id);
  if (port.rocketAnim?.active || hasInFlight) {
    return { ok: false, reason: 'launch_in_progress', message: '发射井已有运载火箭正在升空！' };
  }

  const def = MEGASTRUCTURE_DEFS.rocket_starport;
  const rawPayload = _isPlainObject(port.rocketPayload) ? port.rocketPayload : {};
  let mappedPayload = _normalizeOrbitalPayloadMap(rawPayload);
  if (Object.keys(mappedPayload).length === 0) {
    if (opts.autoPayload) {
      mappedPayload = {
        hull_keel: 2,
        command_bridge: 1,
        warp_drive: 1,
        fusion_reactor: 1,
        bow_orbital_lance: 1,
      };
    } else {
      return { ok: false, reason: 'empty_payload', message: '请先向运载火箭装填至少 1 枚合法轨道母舰组件！' };
    }
  }

  // 燃料消耗检验
  if (!opts.free && !game._devGodMode) {
    for (const [fId, fQty] of Object.entries(def.launchFuelCost)) {
      const have = Math.floor(Number(game.inv?.[fId]) || 0);
      if (have < fQty) {
        return { ok: false, reason: 'missing_fuel', need: fId, qty: fQty, have, message: `火箭点火燃料不足（需【${ITEMS[fId]?.name || fId}】×${fQty}）！` };
      }
    }
    for (const [fId, fQty] of Object.entries(def.launchFuelCost)) {
      game.inv[fId] = Math.max(0, Math.floor(Number(game.inv?.[fId]) || 0) - fQty);
    }
  }

  port.rocketPayload = {};
  port.launchesCount = (port.launchesCount || 0) + 1;
  st.totalLaunches += 1;
  const launchId = `launch_${st.totalLaunches}_${st.nextSeq++}`;
  const duration = opts.instant ? 0.01 : def.launchDuration;

  const pendingEntry = {
    launchId,
    starportId: port.id,
    payload: { ...mappedPayload },
    remainingTime: duration,
    duration,
    delivered: false,
  };
  st.pendingLaunches.push(pendingEntry);

  port.rocketAnim = {
    active: true,
    launchId,
    phase: 'ignition',
    timer: 0,
    duration,
    payload: { ...mappedPayload },
    delivered: false,
  };

  _unlockKeySafe(game, 'orbital_ship');
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.rocketsLaunched = (Number(game.stats.rocketsLaunched) || 0) + 1;

  if (!opts.silent) {
    game.audio?.play?.('rocket_launch');
    game.addScreenShake?.(9.0);
    if (game.activeLayer === 'surface') {
      const px = (port.anchorTx + port.width / 2) * TILE_SIZE;
      const py = (port.anchorTy + port.height / 2) * TILE_SIZE;
      game.effects?.push?.({ type: 'shockwave', x: px, y: py, radius: 210, life: 0.9, maxLife: 0.9, color: '#fb923c' });
      game.spawnParticles?.(px, py, '#fde68a', 40);
      game.spawnFloat?.(px, py - 48, '破穹火箭点火升空！直抵轨道船坞！', '#fde68a');
    }
    game.toast?.('破穹运载火箭点火升空！正在将模块运往近地轨道【巡天母舰】船坞！', 'good');
  }

  if (opts.instant) {
    _deliverPendingLaunch(game, pendingEntry, port);
  }

  return { ok: true, launchId, megaId: port.id, payload: { ...mappedPayload }, rocketAnim: port.rocketAnim };
}

function _deliverPendingLaunch(game, pendingEntry, portOverride = null) {
  if (!pendingEntry || pendingEntry.delivered) return false;
  const st = ensureMegastructuresState(game);
  if (st.deliveredLaunchIds.includes(pendingEntry.launchId)) {
    pendingEntry.delivered = true;
    return false;
  }

  const mappedPayload = _normalizeOrbitalPayloadMap(pendingEntry.payload);
  pendingEntry.delivered = true;
  pendingEntry.remainingTime = 0;
  st.deliveredLaunchIds.push(pendingEntry.launchId);
  if (st.deliveredLaunchIds.length > 100) st.deliveredLaunchIds.shift();

  const port = portOverride || st.structures.find((m) => m && m.id === pendingEntry.starportId) || null;
  if (port?.rocketAnim && (!port.rocketAnim.launchId || port.rocketAnim.launchId === pendingEntry.launchId)) {
    port.rocketAnim.delivered = true;
    port.rocketAnim.active = false;
    port.rocketAnim.phase = 'orbit_delivered';
  }

  let deliveredToVehicles = false;
  if (Object.keys(mappedPayload).length > 0) {
    if (typeof _vehiclesMod?.receiveRocketPayload === 'function') {
      try {
        _vehiclesMod.receiveRocketPayload(game, mappedPayload, {
          defaultBundle: false,
          grantStarterBundle: false,
          launchId: pendingEntry.launchId,
        });
        deliveredToVehicles = true;
      } catch (_) {}
    } else if (typeof _vehiclesMod?.receiveOrbitalPayload === 'function') {
      try {
        _vehiclesMod.receiveOrbitalPayload(game, mappedPayload, {
          defaultBundle: false,
          grantStarterBundle: false,
          launchId: pendingEntry.launchId,
        });
        deliveredToVehicles = true;
      } catch (_) {}
    }
    if (!deliveredToVehicles) {
      st.orbitalPayloadInbox.push({
        id: pendingEntry.launchId,
        day: Math.max(1, Math.floor(Number(game.day) || 1)),
        payload: { ...mappedPayload },
      });
      if (st.orbitalPayloadInbox.length > 40) st.orbitalPayloadInbox.shift();
    }
  }
  _unlockKeySafe(game, 'orbital_ship');
  game.addLog?.('运载火箭顺利入轨！全部模块已送达近地轨道【巡天仙舰】船坞。', 'gold');
  return true;
}

function _rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

/** 砸落并登记一座 3×3 燃烧星舰坠骸（原子创建占位与可拆解台账，严拒重复 ID 与重叠坠骸） */
export function spawnCrashWreck(game, tx, ty, opts = {}) {
  if (!game || !game.worlds?.surface) return { ok: false, reason: 'no_world' };
  const st = ensureMegastructuresState(game);
  const wreckId = (typeof opts.wreckId === 'string' && opts.wreckId)
    ? opts.wreckId
    : `wreck_${st.nextSeq++}`;

  if (st.wrecks.some((w) => w && w.id === wreckId)) {
    return { ok: false, reason: 'duplicate_wreck_id', wreckId };
  }

  const stamp = TerrainOps.stampCrashWreck(game, tx, ty, { ...opts, wreckId });
  if (!stamp.ok) return stamp;

  // 若已有活跃坠骸与落点重叠则释放刚占格并拒绝重复登记
  const overlapsExisting = st.wrecks.some((w) =>
    w && !w.salvaged && _rectsOverlap(stamp.anchorTx, stamp.anchorTy, 3, 3, w.anchorTx, w.anchorTy, w.width || 3, w.height || 3)
  );
  if (overlapsExisting) {
    TerrainOps.releaseFootprint(game.worlds.surface, wreckId, stamp.anchorTx, stamp.anchorTy, 3, 3);
    return { ok: false, reason: 'overlapping_wreck' };
  }

  const wreck = {
    id: wreckId,
    name: typeof opts.name === 'string' && opts.name ? opts.name : '星海无畏舰坠骸',
    anchorTx: stamp.anchorTx,
    anchorTy: stamp.anchorTy,
    width: 3,
    height: 3,
    stagesRemaining: 3,
    maxStages: 3,
    burnTimer: Number.isFinite(Number(opts.burnTimer)) ? Math.max(0, Number(opts.burnTimer)) : 45,
    lootTier: Math.max(1, Math.min(3, Math.floor(Number(opts.lootTier) || 1))),
    salvaged: false,
    createdDay: Math.max(1, Math.floor(Number(game.day) || 1)),
  };
  st.wrecks.push(wreck);
  _unlockKeySafe(game, 'scavenge_mod');
  _unlockKeySafe(game, 'offworld_events');

  try {
    Kinship.appendSectChronicle?.(game, {
      category: 'offworld',
      icon: '陨',
      title: `星舰坠落·${wreck.name}`,
      text: `高轨敌舰在大陆 (${wreck.anchorTx},${wreck.anchorTy}) 处坠毁化为 3×3 燃烧残骸，蕴藏珍稀星海零件与义体核心！`,
    });
  } catch (_) {}

  return { ok: true, wreck, stamp };
}

/**
 * 扫描表世界已加载地块中的孤儿 3×3 `crash_wreck` 占位（无对应 wrecks[] 台账者）并自动补登为可拆解坠骸！
 * 确保存读档或旧存档中任何坠骸占地 100% 可通过 [F]/拆解清除，绝不留死块。
 */
export function reconcileOrphanWreckFootprints(game) {
  const world = game?.worlds?.surface;
  if (!world) return { reconciled: 0 };
  const st = ensureMegastructuresState(game);
  const knownIds = new Set(st.wrecks.filter((w) => w && !w.salvaged).map((w) => w.id));
  const structIds = new Set(st.structures.filter((m) => m && m.hp > 0).map((m) => m.id));
  const orphans = new Map();

  World.forEachLoadedTile(world, (t) => {
    if (!World.hasReservedFootprint(t)) return;
    const fp = t.megaFootprint;
    if (fp.kind !== 'crash_wreck') return;
    if (knownIds.has(fp.id) || structIds.has(fp.id)) return;
    if (!orphans.has(fp.id)) {
      orphans.set(fp.id, {
        id: fp.id,
        anchorTx: Number.isSafeInteger(fp.anchorTx) ? fp.anchorTx : t.x,
        anchorTy: Number.isSafeInteger(fp.anchorTy) ? fp.anchorTy : t.y,
        width: Number.isSafeInteger(fp.width) && fp.width > 0 ? fp.width : 3,
        height: Number.isSafeInteger(fp.height) && fp.height > 0 ? fp.height : 3,
      });
    }
  });

  let reconciled = 0;
  for (const o of orphans.values()) {
    const overlaps = st.wrecks.some((w) =>
      w && !w.salvaged && _rectsOverlap(o.anchorTx, o.anchorTy, o.width, o.height, w.anchorTx, w.anchorTy, w.width || 3, w.height || 3)
    );
    if (overlaps) continue;
    st.wrecks.push({
      id: o.id,
      name: '星海残骸遗迹',
      anchorTx: o.anchorTx,
      anchorTy: o.anchorTy,
      width: o.width,
      height: o.height,
      stagesRemaining: 3,
      maxStages: 3,
      burnTimer: 0,
      lootTier: 1,
      salvaged: false,
      createdDay: Math.max(1, Math.floor(Number(game.day) || 1)),
    });
    reconciled++;
  }
  return { reconciled };
}

/** 三段式采掘拆解 3×3 星舰坠骸；拆解前严格核验地表活态占位归属，拆尽第 3 段后原子释格 */
export function salvageCrashWreck(game, wreckIdOrCoords, opts = {}) {
  if (!game || !game.worlds?.surface) return { ok: false, reason: 'no_world' };
  const world = game.worlds.surface;
  const st = ensureMegastructuresState(game);
  let wreck = null;
  if (typeof wreckIdOrCoords === 'string') {
    wreck = st.wrecks.find((w) => w && w.id === wreckIdOrCoords && !w.salvaged) || null;
  } else if (_isPlainObject(wreckIdOrCoords)) {
    wreck = getWreckAt(game, wreckIdOrCoords.tx ?? wreckIdOrCoords.x, wreckIdOrCoords.ty ?? wreckIdOrCoords.y);
  }
  if (!wreck || wreck.salvaged || wreck.stagesRemaining <= 0) return { ok: false, reason: 'wreck_not_found' };

  // 补遗 A 铁律：发放任何拆解收益前，必须核验地表实存且归属本 wreck.id 的 crash_wreck 占位！
  const wWidth = wreck.width || 3;
  const wHeight = wreck.height || 3;
  let ownedTiles = 0;
  for (let dy = 0; dy < wHeight; dy++) {
    for (let dx = 0; dx < wWidth; dx++) {
      const t = World.getTile(world, wreck.anchorTx + dx, wreck.anchorTy + dy, false);
      if (t && World.hasReservedFootprint(t) && t.megaFootprint.id === wreck.id && t.megaFootprint.kind === 'crash_wreck') {
        ownedTiles++;
      }
    }
  }
  if (ownedTiles === 0) {
    wreck.salvaged = true;
    wreck.stagesRemaining = 0;
    return { ok: false, reason: 'footprint_mismatch' };
  }

  const tier = wreck.lootTier || 1;
  const stageNum = (wreck.maxStages || 3) - wreck.stagesRemaining + 1;
  const gained = {};

  const give = (id, qty) => {
    if (!qty || qty <= 0) return;
    if (Object.hasOwn(ITEMS, id) || id === 'scrap' || id === 'chip' || id === 'battery' || id === 'spirit_stone' || id === 'resonance_core') {
      _grantSafeItem(game, id, qty);
      gained[id] = (gained[id] || 0) + qty;
    }
  };

  if (stageNum === 1) {
    give('scrap', 10 * tier);
    give('iron', 8 * tier);
    if (Object.hasOwn(ITEMS, 'copper_wire')) give('copper_wire', 4 * tier);
    if (Object.hasOwn(ITEMS, 'bearing')) give('bearing', 3 * tier);
  } else if (stageNum === 2) {
    give('chip', 4 * tier);
    give('battery', 4 * tier);
    if (Object.hasOwn(ITEMS, 'circuit_board')) give('circuit_board', 4 * tier);
    if (Object.hasOwn(ITEMS, 'servo_motor')) give('servo_motor', 3 * tier);
  } else {
    give('spirit_stone', 12 * tier);
    give('resonance_core', 1 * tier);
    give('mech_core', 1);
    if (Object.hasOwn(ITEMS, 'spirit_chip')) give('spirit_chip', 2 * tier);
  }

  wreck.stagesRemaining = Math.max(0, wreck.stagesRemaining - 1);
  let fullyCleared = false;
  if (wreck.stagesRemaining <= 0) {
    wreck.salvaged = true;
    fullyCleared = true;
    st.totalWrecksSalvaged += 1;
    TerrainOps.releaseFootprint(game.worlds.surface, wreck.id, wreck.anchorTx, wreck.anchorTy, wreck.width, wreck.height);
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.wrecksSalvaged = (Number(game.stats.wrecksSalvaged) || 0) + 1;
  }

  _unlockKeySafe(game, 'scavenge_mod');
  _unlockKeySafe(game, 'anatomy_med');
  if (fullyCleared) _unlockKeySafe(game, 'orbital_ship');

  if (!opts.silent) {
    game.audio?.play?.('disassemble_clink');
    const summaryStr = Object.entries(gained).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join('、');
    game.toast?.(
      fullyCleared
        ? `已彻底拆解【${wreck.name}】并腾出 3×3 焦熔晶坑！获得：${summaryStr}`
        : `已拆解【${wreck.name}】第 ${stageNum}/${wreck.maxStages} 段！获得：${summaryStr}`,
      'good'
    );
  }

  return { ok: true, wreckId: wreck.id, stageNum, remaining: wreck.stagesRemaining, fullyCleared, gained };
}

/** 巨构共享血量承伤；归零坍塌时释放占位但永久保留 commissionedHistory */
export function damageMegastructure(game, megaIdOrCoords, dmg) {
  const st = ensureMegastructuresState(game);
  const amount = Math.max(0, Number(dmg) || 0);
  if (amount <= 0) return { ok: false, reason: 'no_damage' };
  const mega = typeof megaIdOrCoords === 'string'
    ? st.structures.find((m) => m && m.id === megaIdOrCoords)
    : (_isPlainObject(megaIdOrCoords) ? getMegastructureAt(game, megaIdOrCoords.tx, megaIdOrCoords.ty) : null);
  if (!mega) return { ok: false, reason: 'not_found' };

  mega.hp = Math.max(0, mega.hp - amount);
  let destroyed = false;
  if (mega.hp <= 0) {
    destroyed = true;
    TerrainOps.releaseFootprint(game.worlds?.surface, mega.id, mega.anchorTx, mega.anchorTy, mega.width, mega.height);
    st.structures = st.structures.filter((m) => m && m.id !== mega.id);
    if (game.worlds?.surface) game.worlds.surface._powerGridDirty = true;
    game.toast?.(`巨构【${mega.name}】在猛攻中坍塌，3×3/5×3 占位已释放！`, 'warn');
  }
  return { ok: true, megaId: mega.id, hp: mega.hp, destroyed };
}

/** 主动拆除指定巨构并返还部分建材（永久保留 commissionedHistory） */
export function demolishMegastructure(game, megaId, refundRatio = 0.5) {
  const st = ensureMegastructuresState(game);
  const mega = st.structures.find((m) => m && m.id === megaId);
  if (!mega) return { ok: false, reason: 'not_found' };

  const def = MEGASTRUCTURE_DEFS[mega.kind];
  const ratio = _safeClamp(refundRatio, 0, 1, 0.5);
  const refunded = {};
  if (def && ratio > 0) {
    for (const [itemId, qty] of Object.entries(def.cost)) {
      const back = Math.floor(qty * ratio);
      if (back > 0) {
        _grantSafeItem(game, itemId, back);
        refunded[itemId] = back;
      }
    }
  }
  TerrainOps.releaseFootprint(game.worlds?.surface, mega.id, mega.anchorTx, mega.anchorTy, mega.width, mega.height);
  st.structures = st.structures.filter((m) => m && m.id !== mega.id);
  if (game.worlds?.surface) game.worlds.surface._powerGridDirty = true;
  return { ok: true, megaId, refunded };
}

// 供施工现场、星图和充能循环共用。开火另按防御电网核算，停电不会抹去既有蓄能。
// Only the host owns construction and deliveries. A guest sees a compact read-only
// projection of the room's works, never another copy of inventory or live launches.
const worksByRoom = new WeakMap();
const noWorks = Object.freeze({ structures: Object.freeze([]), powerRatio: 0 });
export function visibleMegastructures(game) {
  if (!game || hasSimulationAuthority(game)) return game?.megastructures;
  const snapshot = worksByRoom.get(game);
  return snapshot && snapshot.world === game.worlds?.surface && snapshot.room === game.multiplayer?.roomId
    ? snapshot.view : noWorks;
}

function worksPreview(game) {
  const st = game.megastructures;
  const rows = [];
  const units = payload=>Math.min(1000000, Object.values(payload || {}).reduce((n,v)=>n+(_isStrictInt(v)&&v>0?v:0),0));
  for (const m of st?.structures || []) {
    if (!m || m.destroyed || !(m.hp > 0) || !_isStrictInt(m.anchorTx) || !_isStrictInt(m.anchorTy)) continue;
    const kind = MEGASTRUCTURE_IDS.indexOf(m.kind);
    if (kind < 0) continue;
    const def = MEGASTRUCTURE_DEFS[m.kind];
    const stage = _safeClamp(Math.floor(m.stage),1,3);
    const progress = Number.isFinite(m.stageWorkDone) ? m.stageWorkDone / def.stageWork[stage-1] : m.stageProgress;
    const flight = m.kind === 'rocket_starport' && st.pendingLaunches?.find(l=>l && !l.delivered && l.starportId===m.id);
    rows.push([kind, m.anchorTx, m.anchorTy, m.commissioned===true ? 4 : stage,
      Math.round(_safeClamp(progress,0,1)*1000), Math.ceil(_safeClamp(m.hp,1,def.maxHp)),
      Math.floor(_safeClamp(m.charge,0,def.maxCharge || 0)), Math.floor(_safeClamp(m.shieldCharge,0,def.maxShieldCharge || 0)),
      Math.floor(_safeClamp(m.launchesCount,0,1000000)), units(m.rocketPayload),
      flight ? Math.ceil(100*_safeClamp(flight.remainingTime,0,60)) : 0,
      flight ? Math.ceil(100*_safeClamp(flight.duration,0,60)) : 0,
      flight ? units(flight.payload) : 0]);
    if (rows.length===64) break;
  }
  return {live: rows.length && megastructurePowerRatio(game)>0 ? 1 : 0, rows};
}

function receiveWorksPreview(game, data) {
  if (!game || hasSimulationAuthority(game) || !data || ![0,1].includes(data.live) ||
      !Array.isArray(data.rows) || data.rows.length>64) return false;
  const structures = [], seen = new Set();
  for (const row of data.rows) {
    if (!Array.isArray(row) || row.length!==13 || !row.every(_isStrictInt)) return false;
    const [code,x,y,phase,permille,hp,charge,shieldCharge,launchesCount,loaded,remaining,duration,quantity] = row;
    const kind = MEGASTRUCTURE_IDS[code], def = MEGASTRUCTURE_DEFS[kind];
    if (!def || Math.abs(x)>1000000 || Math.abs(y)>1000000 || phase<1 || phase>4 ||
        permille<0 || permille>1000 || hp<1 || hp>def.maxHp || charge<0 || charge>(def.maxCharge || 0) ||
        shieldCharge<0 || shieldCharge>(def.maxShieldCharge || 0) || remaining<0 || remaining>duration ||
        duration>6000 || [launchesCount,loaded,quantity].some(n=>n<0||n>1000000) ||
        (kind!=='rocket_starport' && (launchesCount || loaded || duration || quantity))) return false;
    const id = kind+'_'+x+'_'+y;
    if (seen.has(id)) return false;
    seen.add(id);
    const flight = remaining>0 ? Object.freeze({remaining:remaining/100,quantity,progress:Math.round(100*(1-remaining/duration))}) : null;
    structures.push(Object.freeze({
      id,kind,anchorTx:x,anchorTy:y,width:def.width,height:def.height,stage:Math.min(phase,3),
      commissioned:phase===4,stageProgress:permille/1000,hp,maxHp:def.maxHp,
      charge,maxCharge:def.maxCharge,shieldCharge,maxShieldCharge:def.maxShieldCharge,
      launchesCount,loaded,hasRocket:loaded>0,flight,
      rocketAnim:flight ? Object.freeze({active:true,timer:(duration-remaining)/100,duration:duration/100}) : null,
    }));
  }
  const view = Object.freeze({structures:Object.freeze(structures),powerRatio:data.live});
  worksByRoom.set(game, {world:game.worlds?.surface,room:game.multiplayer?.roomId,view});
  return true;
}

registerSyncChannel('planet_works', {
  scope:'world', intervalSec:.75, serializeHost:worksPreview, hydrateGuest:receiveWorksPreview,
  onHostMigrate:game=>{worksByRoom.delete(game);},
}, {source:'megastructures'});

export function megastructurePowerRatio(game) {
  const power = game?.power;
  if (!(Number(power?.gen) > 0)) return 0;
  const ratio = Number.isFinite(Number(power.ratio)) ? Number(power.ratio) : 1;
  return ratio >= 0.25 ? Math.min(1, ratio) : 0;
}

/** 每帧更新所有在建与竣工巨构（推进施工、蓄能巨炮、充能护界穹顶、推进火箭升空、冷却坠骸余火） */
export function updateMegastructures(game, dt) {
  if (!game || !Number.isFinite(dt) || dt <= 0) return null;
  const st = ensureMegastructuresState(game);
  const powerRatio = megastructurePowerRatio(game);
  const hasPower = powerRatio > 0;
  const disciples = Array.isArray(game.disciples) ? game.disciples : [];

  for (const mega of st.structures) {
    if (!mega || mega.hp <= 0) continue;
    const def = MEGASTRUCTURE_DEFS[mega.kind];
    if (!def) continue;

    // 1. 三阶段建造自动推进（基础工效 1.0×，附近门人协助每人 +0.45×，上限 3.2×）
    if (!mega.commissioned) {
      const cxPx = (mega.anchorTx + mega.width / 2) * TILE_SIZE;
      const cyPx = (mega.anchorTy + mega.height / 2) * TILE_SIZE;
      let nearbyBuilders = 0;
      for (const d of disciples) {
        if (d && d.hp > 0 && !d.dead && Math.hypot((d.x || 0) - cxPx, (d.y || 0) - cyPx) <= 260) {
          nearbyBuilders++;
        }
      }
      const buildMult = Math.min(3.2, 1.0 + nearbyBuilders * 0.45);
      contributeConstructionWork(game, mega.id, dt * buildMult);
      continue;
    }

    // 2. 竣工巨构运行逻辑
    if (mega.kind === 'orbital_railcannon' && hasPower) {
      const maxC = mega.maxCharge || def.maxCharge || 100;
      mega.charge = Math.min(maxC, (mega.charge || 0) + dt * (def.chargePerSec || 12.5) * powerRatio);
    } else if (mega.kind === 'planetary_dome' && hasPower) {
      const maxS = mega.maxShieldCharge || def.maxShieldCharge || 1000;
      const formBoost = game.sectFormation?.active ? 1.35 : 1.0;
      mega.shieldCharge = Math.min(maxS, (mega.shieldCharge || 0) + dt * (def.shieldRegenPerSec || 36) * powerRatio * formBoost);
    }

    // 3. 光柱视觉倒计时
    if (mega.beamAnim) {
      mega.beamAnim.timer = Math.max(0, (mega.beamAnim.timer || 0) - dt);
      if (mega.beamAnim.timer <= 0) mega.beamAnim = null;
    }
  }

  // 4. 权威在途火箭发射队列推进与入轨幂等交付（跨存读档永不丢货！）
  if (st.pendingLaunches.length > 0) {
    for (const launch of st.pendingLaunches) {
      if (!launch || launch.delivered) continue;
      launch.remainingTime = Math.max(0, (Number(launch.remainingTime) || 0) - dt);
      const dur = Math.max(0.1, Number(launch.duration) || MEGASTRUCTURE_DEFS.rocket_starport.launchDuration || 5.5);
      const elapsed = Math.max(0, dur - launch.remainingTime);
      const frac = elapsed / dur;
      const port = st.structures.find((m) => m && m.id === launch.starportId) || null;
      if (port) {
        port.rocketAnim = {
          active: launch.remainingTime > 0,
          launchId: launch.launchId,
          phase: frac < 0.25 ? 'ignition' : (frac < 0.85 ? 'ascent' : 'orbit_insertion'),
          timer: elapsed,
          duration: dur,
          payload: { ...(launch.payload || {}) },
          delivered: false,
        };
      }
      if (launch.remainingTime <= 0) {
        _deliverPendingLaunch(game, launch, port);
      }
    }
    st.pendingLaunches = st.pendingLaunches.filter((l) => l && !l.delivered);
  }

  // 5. 坠骸余火冷却
  for (const w of st.wrecks) {
    if (w && !w.salvaged && w.burnTimer > 0) {
      w.burnTimer = Math.max(0, w.burnTimer - dt);
    }
  }

  return st;
}

/** 汇总巨构工程面板快照（供 UI 与渲染器直接读取） */
export function getMegastructuresSummary(game) {
  const st = ensureMegastructuresState(game);
  return {
    structures: st.structures.map((m) => ({
      ...m,
      stageName: MEGA_STAGES[Math.max(0, Math.min(2, (m.stage || 1) - 1))]?.name || '地基奠基',
    })),
    wrecks: st.wrecks.filter((w) => w && !w.salvaged),
    pendingLaunches: st.pendingLaunches.filter((l) => l && !l.delivered).map((l) => ({ ...l, payload: { ...(l.payload || {}) } })),
    commissionedHistory: { ...st.commissionedHistory },
    commissionedCount: st.structures.filter((m) => isMegastructureOperational(m)).length,
    totalPowerUse: getTotalMegastructurePowerUse(game),
    totalLaunches: st.totalLaunches,
    totalShotsFired: st.totalShotsFired,
    totalIntercepts: st.totalIntercepts,
    totalWrecksSalvaged: st.totalWrecksSalvaged,
    hasTerraformingNexus: hasCommissionedMegastructure(game, 'terraforming_nexus'),
    hasOrbitalRailcannon: hasCommissionedMegastructure(game, 'orbital_railcannon'),
    hasPlanetaryDome: hasCommissionedMegastructure(game, 'planetary_dome'),
    hasRocketStarport: hasCommissionedMegastructure(game, 'rocket_starport'),
  };
}

/**
 * Schema v5 严格深校验（拒 { toString: 0 } / NaN / 字符串布尔 / 重复 ID / 重叠占位 / 非法在途发射，绝不触发 ToPrimitive）
 */
export function validateMegastructuresPayload(data) {
  if (data === null || data === undefined) {
    return { ok: true, isLegacy: true };
  }
  if (!_isPlainObject(data)) {
    return { ok: false, reason: 'megastructures_not_object' };
  }
  if (data.version !== undefined && (!_isStrictInt(data.version) || data.version < 1 || data.version > 5)) {
    return { ok: false, reason: 'megastructures_invalid_version' };
  }
  if (data.nextSeq !== undefined && (!_isStrictInt(data.nextSeq) || data.nextSeq < 1 || data.nextSeq > 1e7)) {
    return { ok: false, reason: 'megastructures_invalid_nextSeq' };
  }
  for (const ck of ['totalLaunches', 'totalShotsFired', 'totalIntercepts', 'totalWrecksSalvaged']) {
    if (data[ck] !== undefined && (!_isStrictInt(data[ck]) || data[ck] < 0 || data[ck] > 1e7)) {
      return { ok: false, reason: `megastructures_invalid_${ck}` };
    }
  }
  if (data.commissionedHistory !== undefined) {
    if (!_isPlainObject(data.commissionedHistory)) {
      return { ok: false, reason: 'megastructures_invalid_commissionedHistory' };
    }
    for (const [k, v] of Object.entries(data.commissionedHistory)) {
      if (!Object.hasOwn(MEGASTRUCTURE_DEFS, k)) continue;
      if (typeof v !== 'boolean') {
        return { ok: false, reason: `megastructures_commissionedHistory_${k}_not_bool` };
      }
    }
  }
  const occupiedRects = [];
  const seenStructIds = new Set();
  if (data.structures !== undefined) {
    if (!Array.isArray(data.structures) || data.structures.length > 64) {
      return { ok: false, reason: 'megastructures_invalid_structures' };
    }
    for (let i = 0; i < data.structures.length; i++) {
      const m = data.structures[i];
      if (!_isPlainObject(m)) return { ok: false, reason: `megastructures_struct_${i}_not_object` };
      if (typeof m.id !== 'string' || m.id.length === 0 || m.id.length > 120) return { ok: false, reason: `megastructures_struct_${i}_invalid_id` };
      if (seenStructIds.has(m.id)) return { ok: false, reason: `megastructures_struct_${i}_duplicate_id` };
      seenStructIds.add(m.id);
      if (typeof m.kind !== 'string' || !Object.hasOwn(MEGASTRUCTURE_DEFS, m.kind)) return { ok: false, reason: `megastructures_struct_${i}_invalid_kind` };
      if (!_isStrictInt(m.anchorTx) || !_isStrictInt(m.anchorTy)) return { ok: false, reason: `megastructures_struct_${i}_invalid_anchor` };
      const def = MEGASTRUCTURE_DEFS[m.kind];
      const wVal = m.width !== undefined ? m.width : def.width;
      const hVal = m.height !== undefined ? m.height : def.height;
      if (!_isStrictInt(wVal) || wVal < 1 || wVal > 9) return { ok: false, reason: `megastructures_struct_${i}_invalid_width` };
      if (!_isStrictInt(hVal) || hVal < 1 || hVal > 9) return { ok: false, reason: `megastructures_struct_${i}_invalid_height` };
      if (!_isStrictInt(m.stage) || m.stage < 1 || m.stage > 3) return { ok: false, reason: `megastructures_struct_${i}_invalid_stage` };
      if (m.stageWorkDone !== undefined && (!_isStrictFiniteNumber(m.stageWorkDone) || m.stageWorkDone < 0 || m.stageWorkDone > 1e5)) return { ok: false, reason: `megastructures_struct_${i}_invalid_stageWorkDone` };
      if (m.stageProgress !== undefined && (!_isStrictFiniteNumber(m.stageProgress) || m.stageProgress < 0 || m.stageProgress > 1.01)) return { ok: false, reason: `megastructures_struct_${i}_invalid_stageProgress` };
      if (typeof m.commissioned !== 'boolean') return { ok: false, reason: `megastructures_struct_${i}_invalid_commissioned` };
      if (m.commissioned === true && m.stage < 3) return { ok: false, reason: `megastructures_struct_${i}_commissioned_stage_mismatch` };
      if (!_isStrictFiniteNumber(m.hp) || m.hp < 0 || m.hp > 1e7) return { ok: false, reason: `megastructures_struct_${i}_invalid_hp` };
      if (!_isStrictFiniteNumber(m.maxHp) || m.maxHp <= 0 || m.maxHp > 1e7) return { ok: false, reason: `megastructures_struct_${i}_invalid_maxHp` };
      if (m.charge !== undefined && (!_isStrictFiniteNumber(m.charge) || m.charge < 0 || m.charge > 1e5)) return { ok: false, reason: `megastructures_struct_${i}_invalid_charge` };
      if (m.shieldCharge !== undefined && (!_isStrictFiniteNumber(m.shieldCharge) || m.shieldCharge < 0 || m.shieldCharge > 1e6)) return { ok: false, reason: `megastructures_struct_${i}_invalid_shieldCharge` };
      if (m.launchesCount !== undefined && (!_isStrictInt(m.launchesCount) || m.launchesCount < 0 || m.launchesCount > 1e6)) return { ok: false, reason: `megastructures_struct_${i}_invalid_launchesCount` };
      if (m.createdDay !== undefined && (!_isStrictInt(m.createdDay) || m.createdDay < 1 || m.createdDay > 1e7)) return { ok: false, reason: `megastructures_struct_${i}_invalid_createdDay` };
      if (m.commissionedDay !== undefined && m.commissionedDay !== null && (!_isStrictInt(m.commissionedDay) || m.commissionedDay < 1 || m.commissionedDay > 1e7)) return { ok: false, reason: `megastructures_struct_${i}_invalid_commissionedDay` };
      if (m.rocketPayload !== undefined && m.rocketPayload !== null) {
        if (!_isPlainObject(m.rocketPayload)) return { ok: false, reason: `megastructures_struct_${i}_invalid_rocketPayload` };
        for (const [pk, pv] of Object.entries(m.rocketPayload)) {
          if (typeof pk !== 'string' || pk.length === 0 || !_isStrictInt(pv) || pv < 0 || pv > 1e5) {
            return { ok: false, reason: `megastructures_struct_${i}_invalid_rocketPayload_${pk}` };
          }
        }
      }
      if (m.hp > 0) {
        for (const r of occupiedRects) {
          if (_rectsOverlap(m.anchorTx, m.anchorTy, wVal, hVal, r.ax, r.ay, r.w, r.h)) {
            return { ok: false, reason: `megastructures_struct_${i}_overlapping_footprint` };
          }
        }
        occupiedRects.push({ id: m.id, ax: m.anchorTx, ay: m.anchorTy, w: wVal, h: hVal });
      }
    }
  }
  const seenWreckIds = new Set();
  if (data.wrecks !== undefined) {
    if (!Array.isArray(data.wrecks) || data.wrecks.length > 64) {
      return { ok: false, reason: 'megastructures_invalid_wrecks' };
    }
    for (let i = 0; i < data.wrecks.length; i++) {
      const w = data.wrecks[i];
      if (!_isPlainObject(w)) return { ok: false, reason: `megastructures_wreck_${i}_not_object` };
      if (typeof w.id !== 'string' || w.id.length === 0 || w.id.length > 120) return { ok: false, reason: `megastructures_wreck_${i}_invalid_id` };
      if (seenWreckIds.has(w.id) || seenStructIds.has(w.id)) return { ok: false, reason: `megastructures_wreck_${i}_duplicate_id` };
      seenWreckIds.add(w.id);
      if (w.name !== undefined && (typeof w.name !== 'string' || w.name.length > 80)) return { ok: false, reason: `megastructures_wreck_${i}_invalid_name` };
      if (!_isStrictInt(w.anchorTx) || !_isStrictInt(w.anchorTy)) return { ok: false, reason: `megastructures_wreck_${i}_invalid_anchor` };
      if (w.width !== undefined && (!_isStrictInt(w.width) || w.width < 1 || w.width > 9)) return { ok: false, reason: `megastructures_wreck_${i}_invalid_width` };
      if (w.height !== undefined && (!_isStrictInt(w.height) || w.height < 1 || w.height > 9)) return { ok: false, reason: `megastructures_wreck_${i}_invalid_height` };
      if (!_isStrictInt(w.stagesRemaining) || w.stagesRemaining < 0 || w.stagesRemaining > 10) return { ok: false, reason: `megastructures_wreck_${i}_invalid_stagesRemaining` };
      if (w.burnTimer !== undefined && (!_isStrictFiniteNumber(w.burnTimer) || w.burnTimer < 0 || w.burnTimer > 1e5)) return { ok: false, reason: `megastructures_wreck_${i}_invalid_burnTimer` };
      if (typeof w.salvaged !== 'boolean') return { ok: false, reason: `megastructures_wreck_${i}_invalid_salvaged` };
      if (!w.salvaged) {
        const ww = w.width ?? 3;
        const wh = w.height ?? 3;
        for (const r of occupiedRects) {
          if (_rectsOverlap(w.anchorTx, w.anchorTy, ww, wh, r.ax, r.ay, r.w, r.h)) {
            return { ok: false, reason: `megastructures_wreck_${i}_overlapping_footprint` };
          }
        }
        occupiedRects.push({ id: w.id, ax: w.anchorTx, ay: w.anchorTy, w: ww, h: wh });
      }
    }
  }
  if (data.pendingLaunches !== undefined) {
    if (!Array.isArray(data.pendingLaunches) || data.pendingLaunches.length > 64) {
      return { ok: false, reason: 'megastructures_invalid_pendingLaunches' };
    }
    const seenLaunchIds = new Set();
    for (let i = 0; i < data.pendingLaunches.length; i++) {
      const l = data.pendingLaunches[i];
      if (!_isPlainObject(l)) return { ok: false, reason: `megastructures_pendingLaunch_${i}_not_object` };
      if (typeof l.launchId !== 'string' || l.launchId.length === 0 || l.launchId.length > 120) return { ok: false, reason: `megastructures_pendingLaunch_${i}_invalid_launchId` };
      if (seenLaunchIds.has(l.launchId)) return { ok: false, reason: `megastructures_pendingLaunch_${i}_duplicate_launchId` };
      seenLaunchIds.add(l.launchId);
      if (typeof l.starportId !== 'string' || l.starportId.length === 0 || l.starportId.length > 120) return { ok: false, reason: `megastructures_pendingLaunch_${i}_invalid_starportId` };
      if (!_isPlainObject(l.payload)) return { ok: false, reason: `megastructures_pendingLaunch_${i}_invalid_payload` };
      for (const [pk, pv] of Object.entries(l.payload)) {
        if (!_mapOrbitalPayloadKey(pk) || !_isStrictInt(pv) || pv < 0 || pv > 1e5) {
          return { ok: false, reason: `megastructures_pendingLaunch_${i}_payload_${pk}` };
        }
      }
      if (!_isStrictFiniteNumber(l.remainingTime) || l.remainingTime < 0 || l.remainingTime > 600) return { ok: false, reason: `megastructures_pendingLaunch_${i}_invalid_remainingTime` };
      if (l.duration !== undefined && (!_isStrictFiniteNumber(l.duration) || l.duration <= 0 || l.duration > 600)) return { ok: false, reason: `megastructures_pendingLaunch_${i}_invalid_duration` };
      if (typeof l.delivered !== 'boolean') return { ok: false, reason: `megastructures_pendingLaunch_${i}_invalid_delivered` };
    }
  }
  if (data.deliveredLaunchIds !== undefined) {
    if (!Array.isArray(data.deliveredLaunchIds) || data.deliveredLaunchIds.length > 200) {
      return { ok: false, reason: 'megastructures_invalid_deliveredLaunchIds' };
    }
    for (let i = 0; i < data.deliveredLaunchIds.length; i++) {
      const lid = data.deliveredLaunchIds[i];
      if (typeof lid !== 'string' || lid.length === 0 || lid.length > 120) {
        return { ok: false, reason: `megastructures_deliveredLaunchIds_${i}_invalid` };
      }
    }
  }
  if (data.orbitalPayloadInbox !== undefined) {
    if (!Array.isArray(data.orbitalPayloadInbox) || data.orbitalPayloadInbox.length > 100) {
      return { ok: false, reason: 'megastructures_invalid_orbitalPayloadInbox' };
    }
    for (let i = 0; i < data.orbitalPayloadInbox.length; i++) {
      const row = data.orbitalPayloadInbox[i];
      if (!_isPlainObject(row) || !_isPlainObject(row.payload)) {
        return { ok: false, reason: `megastructures_inbox_${i}_invalid` };
      }
      for (const [pk, pv] of Object.entries(row.payload)) {
        if (!_isStrictInt(pv) || pv < 0 || pv > 1e5) return { ok: false, reason: `megastructures_inbox_${i}_payload_${pk}` };
      }
    }
  }
  return { ok: true, isLegacy: false };
}

/** 序列化巨构、在途运载火箭队列与星舰坠骸状态供 Schema v5 存盘 */
export function serializeMegastructures(game) {
  const st = ensureMegastructuresState(game);
  return {
    version: 1,
    nextSeq: st.nextSeq,
    structures: st.structures.map((m) => ({
      id: m.id,
      kind: m.kind,
      anchorTx: m.anchorTx,
      anchorTy: m.anchorTy,
      width: m.width,
      height: m.height,
      stage: m.stage,
      stageWorkDone: Number((Number(m.stageWorkDone) || 0).toFixed(2)),
      stageProgress: Number(_safeClamp(m.stageProgress, 0, 1, 0).toFixed(4)),
      commissioned: Boolean(m.commissioned),
      hp: Math.round(Number(m.hp) || 0),
      maxHp: Math.round(Number(m.maxHp) || 1000),
      charge: Number(_safeClamp(m.charge, 0, 1e5, 0).toFixed(2)),
      shieldCharge: Number(_safeClamp(m.shieldCharge, 0, 1e6, 0).toFixed(2)),
      rocketPayload: _isPlainObject(m.rocketPayload) ? { ...m.rocketPayload } : {},
      launchesCount: Math.max(0, Math.floor(Number(m.launchesCount) || 0)),
      createdDay: Math.max(1, Math.floor(Number(m.createdDay) || 1)),
      commissionedDay: m.commissionedDay ?? null,
    })),
    wrecks: st.wrecks.filter((w) => w && !w.salvaged).map((w) => ({
      id: w.id,
      name: w.name,
      anchorTx: w.anchorTx,
      anchorTy: w.anchorTy,
      width: w.width || 3,
      height: w.height || 3,
      stagesRemaining: w.stagesRemaining,
      maxStages: w.maxStages || 3,
      burnTimer: Number(_safeClamp(w.burnTimer, 0, 1e5, 0).toFixed(2)),
      lootTier: w.lootTier || 1,
      salvaged: false,
      createdDay: Math.max(1, Math.floor(Number(w.createdDay) || 1)),
    })),
    commissionedHistory: {
      terraforming_nexus: Boolean(st.commissionedHistory.terraforming_nexus),
      orbital_railcannon: Boolean(st.commissionedHistory.orbital_railcannon),
      planetary_dome: Boolean(st.commissionedHistory.planetary_dome),
      rocket_starport: Boolean(st.commissionedHistory.rocket_starport),
    },
    pendingLaunches: st.pendingLaunches.filter((l) => l && !l.delivered).map((l) => ({
      launchId: l.launchId,
      starportId: l.starportId,
      payload: _normalizeOrbitalPayloadMap(l.payload),
      remainingTime: Number(_safeClamp(l.remainingTime, 0, 600, 0).toFixed(3)),
      duration: Number(_safeClamp(l.duration, 0.1, 600, MEGASTRUCTURE_DEFS.rocket_starport.launchDuration).toFixed(3)),
      delivered: false,
    })),
    deliveredLaunchIds: st.deliveredLaunchIds.slice(-100),
    orbitalPayloadInbox: st.orbitalPayloadInbox.slice(0, 40).map((r) => ({
      id: String(r.id || ''),
      day: Math.max(1, Math.floor(Number(r.day) || 1)),
      payload: { ...(r.payload || {}) },
    })),
    totalLaunches: st.totalLaunches,
    totalShotsFired: st.totalShotsFired,
    totalIntercepts: st.totalIntercepts,
    totalWrecksSalvaged: st.totalWrecksSalvaged,
  };
}

function _reconcileFootprintsOnWorld(game) {
  const world = game?.worlds?.surface;
  if (!world) return;
  const st = ensureMegastructuresState(game);
  const stampGrid = (id, kind, anchorTx, anchorTy, width, height) => {
    for (let dy = 0; dy < height; dy++) {
      for (let dx = 0; dx < width; dx++) {
        const t = World.getTile(world, anchorTx + dx, anchorTy + dy, true);
        if (!t) continue;
        World.clearMountainRock(t);
        t.megaFootprint = {
          id,
          kind,
          anchorTx,
          anchorTy,
          width,
          height,
          dx,
          dy,
          isAnchor: dx === 0 && dy === 0,
          solid: true,
        };
        World.normalizeTerrainTile(t);
        World.markTileDirty(world, t);
      }
    }
  };
  for (const m of st.structures) {
    if (m && m.hp > 0) stampGrid(m.id, m.kind, m.anchorTx, m.anchorTy, m.width, m.height);
  }
  for (const w of st.wrecks) {
    if (w && !w.salvaged) stampGrid(w.id, 'crash_wreck', w.anchorTx, w.anchorTy, w.width || 3, w.height || 3);
  }
  // 同时巡检孤儿 3×3 坠骸占位并自动补登为可拆解坠骸台账（P1-05）
  reconcileOrphanWreckFootprints(game);
}

/**
 * 原子水合巨构、在途发射队列与坠骸状态（先严检、独立构造候选态，失败抛出 Error 绝不污染原状态；旧档 null/undefined 净零初始化）
 */
export function hydrateMegastructures(game, data) {
  if (!game || typeof game !== 'object') {
    throw new Error('[LingShu Megastructures] hydrateMegastructures requires a valid game instance');
  }
  const check = validateMegastructuresPayload(data);
  if (!check.ok) {
    throw new Error(`[LingShu Megastructures] Invalid megastructures save payload (${check.reason})`);
  }
  if (check.isLegacy) {
    game.megastructures = _createFreshState();
    reconcileOrphanWreckFootprints(game);
    return game.megastructures;
  }

  const candidate = _createFreshState();
  candidate.nextSeq = data.nextSeq ?? 1;
  candidate.totalLaunches = data.totalLaunches ?? 0;
  candidate.totalShotsFired = data.totalShotsFired ?? 0;
  candidate.totalIntercepts = data.totalIntercepts ?? 0;
  candidate.totalWrecksSalvaged = data.totalWrecksSalvaged ?? 0;

  if (data.commissionedHistory) {
    for (const id of MEGASTRUCTURE_IDS) {
      candidate.commissionedHistory[id] = Boolean(data.commissionedHistory[id]);
    }
  }

  if (Array.isArray(data.structures)) {
    for (const raw of data.structures) {
      const def = MEGASTRUCTURE_DEFS[raw.kind];
      const stageIdx = Math.max(0, Math.min(2, raw.stage - 1));
      const isCommissioned = raw.commissioned === true && raw.stage === 3;
      candidate.structures.push({
        id: raw.id,
        kind: raw.kind,
        name: def.name,
        shortName: def.shortName,
        icon: def.icon,
        anchorTx: raw.anchorTx,
        anchorTy: raw.anchorTy,
        width: def.width,
        height: def.height,
        stage: raw.stage,
        stageWorkDone: raw.stageWorkDone ?? 0,
        stageWorkTotal: def.stageWork[stageIdx],
        stageProgress: isCommissioned ? 1 : _safeClamp(raw.stageProgress, 0, 1, 0),
        commissioned: isCommissioned,
        hp: Math.min(def.maxHp, raw.hp),
        maxHp: def.maxHp,
        powerUse: def.powerUse,
        charge: Math.min(def.maxCharge || 0, raw.charge ?? 0),
        maxCharge: def.maxCharge || 0,
        shieldCharge: Math.min(def.maxShieldCharge || 0, raw.shieldCharge ?? 0),
        maxShieldCharge: def.maxShieldCharge || 0,
        beamAnim: null,
        rocketPayload: _isPlainObject(raw.rocketPayload) ? _normalizeOrbitalPayloadMap(raw.rocketPayload) : {},
        rocketAnim: null,
        launchesCount: raw.launchesCount ?? 0,
        createdDay: raw.createdDay ?? 1,
        commissionedDay: raw.commissionedDay ?? null,
      });
      if (isCommissioned) candidate.commissionedHistory[raw.kind] = true;
    }
  }

  if (Array.isArray(data.wrecks)) {
    for (const raw of data.wrecks) {
      if (raw.salvaged) continue;
      candidate.wrecks.push({
        id: raw.id,
        name: raw.name || '星海无畏舰坠骸',
        anchorTx: raw.anchorTx,
        anchorTy: raw.anchorTy,
        width: raw.width ?? 3,
        height: raw.height ?? 3,
        stagesRemaining: raw.stagesRemaining,
        maxStages: raw.maxStages ?? 3,
        burnTimer: raw.burnTimer ?? 0,
        lootTier: raw.lootTier ?? 1,
        salvaged: false,
        createdDay: raw.createdDay ?? 1,
      });
    }
  }

  if (Array.isArray(data.deliveredLaunchIds)) {
    candidate.deliveredLaunchIds = data.deliveredLaunchIds.slice(-100);
  }
  const deliveredSet = new Set(candidate.deliveredLaunchIds);

  if (Array.isArray(data.pendingLaunches)) {
    for (const l of data.pendingLaunches) {
      if (l.delivered || deliveredSet.has(l.launchId)) continue;
      const dur = l.duration ?? MEGASTRUCTURE_DEFS.rocket_starport.launchDuration;
      const rem = _safeClamp(l.remainingTime, 0, 600, 0);
      const entry = {
        launchId: l.launchId,
        starportId: l.starportId,
        payload: _normalizeOrbitalPayloadMap(l.payload),
        remainingTime: rem,
        duration: dur,
        delivered: false,
      };
      candidate.pendingLaunches.push(entry);
      const port = candidate.structures.find((m) => m && m.id === entry.starportId);
      if (port) {
        const elapsed = Math.max(0, dur - rem);
        const frac = elapsed / Math.max(0.1, dur);
        port.rocketAnim = {
          active: true,
          launchId: entry.launchId,
          phase: frac < 0.25 ? 'ignition' : (frac < 0.85 ? 'ascent' : 'orbit_insertion'),
          timer: elapsed,
          duration: dur,
          payload: { ...entry.payload },
          delivered: false,
        };
      }
    }
  }

  if (Array.isArray(data.orbitalPayloadInbox)) {
    candidate.orbitalPayloadInbox = data.orbitalPayloadInbox.slice(0, 40).map((r) => ({
      id: String(r.id || ''),
      day: Math.max(1, Math.floor(Number(r.day) || 1)),
      payload: { ...(r.payload || {}) },
    }));
  }

  // 全部通过后原子安装候选态，在表世界同步恢复全部多格占位并补登孤儿坠骸占位
  game.megastructures = candidate;
  _reconcileFootprintsOnWorld(game);
  if (game.worlds?.surface) game.worlds.surface._powerGridDirty = true;
  return game.megastructures;
}

// 统一 Schema v5 简写别名（兼容 game.js / ui.js 统一模块契约）
export const init = ensureMegastructuresState;
export const tick = updateMegastructures;
export const serialize = serializeMegastructures;
export const validate = validateMegastructuresPayload;
export const hydrate = hydrateMegastructures;
export const reset = resetMegastructuresState;
