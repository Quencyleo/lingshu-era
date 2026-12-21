// =====================================================================
// 《灵枢纪元：万象宗门》v3.0 核心引擎 —— 陆行灵能战车 × 巡天仙舰 (js/vehicles.js)
// 1. 陆行灵能战车（3×3 / 4×4 / 5×5 模块化网格）：
//    - 逐格安装/拆卸车架、轮毂、履带、悬浮阵、灵石引擎、静音电机、蓄电池、装甲、驾驶座、自动炮塔、货箱、车载工坊、探照灯
//    - 真实惯性转向驾驶、旋转多格碰撞校验（防车尾穿岩）、质量×速度冲撞伤害、自动炮塔索敌与大容量实体货箱
// 2. 近地轨道巡天母舰「巡天仙舰」（5×5 可扩至 7×5 轨道甲板网格）：
//    - 接收地面【破穹运载火箭发射井】送上轨的舰船模块并逐格拼装
//    - 指派活体永久门人登舰驻守修炼/务农、跨星域整舰跃迁、对大陆悬停护航与船首轨道光矛打击
// 3. 完整 Schema v5 生命周期接口：init / tick / serialize / validate / hydrate / reset
//    严格纯对象与有限数值校验，零原型污染，100% 向下兼容 v2.8/v2.9 Schema v4 旧档
// =====================================================================
import * as CFG from './config.js';
import * as World from './world.js';

const TILE_SIZE = CFG.TILE_SIZE || 32;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

const MAX_GROUND_VEHICLES = 8;
const MIN_GRID_SIZE = 3;
const MAX_GRID_SIZE = 5;
const ORBITAL_MIN_W = 5;
const ORBITAL_MAX_W = 7;
const ORBITAL_H = 5;
const MAX_CARGO_ITEMS = 64;

// ---------------------------------------------------------------------
// 一、陆行战车组件目录（13 种原创模块）
// ---------------------------------------------------------------------
export const GROUND_PART_DEFS = Object.freeze({
  chassis: Object.freeze({
    id: 'chassis', name: '玄铁车架', icon: '🧱', cat: 'frame',
    massKg: 45, hp: 140, cost: Object.freeze({ iron: 4, wood: 2 }),
    desc: '稳固的玄铁底盘骨架，支撑战车各模块拼接与受力传导。',
  }),
  wheel: Object.freeze({
    id: 'wheel', name: '灵钢轮毂', icon: '🛞', cat: 'mobility',
    massKg: 28, hp: 105, traction: 1.0, turnBonus: 0.25,
    cost: Object.freeze({ iron: 3, scrap: 2 }),
    desc: '轻便高速的灵钢车轮，适合快速穿越平原公路与关隘。',
  }),
  tread: Object.freeze({
    id: 'tread', name: '重甲履带', icon: '⛓️', cat: 'mobility',
    massKg: 58, hp: 190, traction: 1.65, pivotTurn: true, ramBonus: 0.15,
    cost: Object.freeze({ iron: 6, alloy_plate: 1 }),
    desc: '重型全地形履带，支持原地转向并提升冲撞稳固度。',
  }),
  hover_array: Object.freeze({
    id: 'hover_array', name: '八卦悬浮阵', icon: '🌀', cat: 'mobility',
    massKg: 42, hp: 150, traction: 1.4, pivotTurn: true, hover: true, powerUse: 7,
    cost: Object.freeze({ spirit_stone: 6, copper: 6, chip: 2 }),
    desc: '消耗车载灵能托举车体离地悬行，无视水域、坑洼与焦熔晶坑！',
  }),
  spirit_engine: Object.freeze({
    id: 'spirit_engine', name: '灵石引擎', icon: '🔥', cat: 'power',
    massKg: 82, hp: 165, thrust: 250, powerGen: 16, noise: 220,
    cost: Object.freeze({ iron: 8, copper: 6, spirit_stone: 4 }),
    desc: '澎湃的灵石内燃动力炉，提供强劲推力与车载灵能发电（行驶噪音较大）。',
  }),
  silent_drive: Object.freeze({
    id: 'silent_drive', name: '幽影静音电机', icon: '⚡', cat: 'power',
    massKg: 64, hp: 150, thrust: 195, powerGen: 14, noise: 72,
    cost: Object.freeze({ copper: 8, chip: 2, battery: 1 }),
    desc: '低噪潜行磁驱电机，大幅压低引擎声波半径，适合夜袭废都与静默撤离。',
  }),
  battery_pack: Object.freeze({
    id: 'battery_pack', name: '车载聚灵蓄电池', icon: '🔋', cat: 'power',
    massKg: 46, hp: 125, energyCap: 120,
    cost: Object.freeze({ battery: 2, copper: 4 }),
    desc: '扩充车载储能上限 +120，支撑悬浮阵、炮塔与探照灯长时间运转。',
  }),
  armor_plate: Object.freeze({
    id: 'armor_plate', name: '玄铁装甲板', icon: '🛡️', cat: 'defense',
    massKg: 76, hp: 300, ramBonus: 0.3,
    cost: Object.freeze({ iron: 8, alloy_plate: 1 }),
    desc: '厚重前甲与护舷，大幅提升耐久与冲撞碾压威力。',
  }),
  driver_seat: Object.freeze({
    id: 'driver_seat', name: '驾驶灵座', icon: '💺', cat: 'control',
    massKg: 24, hp: 120, isSeat: true,
    cost: Object.freeze({ wood: 4, iron: 3, spirit_stone: 1 }),
    desc: '掌门登车操控中枢（每车至少需要 1 座才可驾驶）。',
  }),
  auto_turret: Object.freeze({
    id: 'auto_turret', name: '车载自动炮塔', icon: '🔫', cat: 'weapon',
    massKg: 62, hp: 160, isTurret: true, dmg: 34, range: 265, fireCd: 0.62, noise: 185, powerUse: 4,
    cost: Object.freeze({ iron: 6, copper: 4, chip: 1, ammo: 10 }),
    desc: '行进间自动锁定并扫射射程内敌寇（优先耗弹药，无弹时消耗车载灵能）。',
  }),
  cargo_box: Object.freeze({
    id: 'cargo_box', name: '大容量货箱', icon: '📦', cat: 'utility',
    massKg: 36, hp: 135, cargoCap: 60,
    cost: Object.freeze({ wood: 8, iron: 4 }),
    desc: '提供 60 载重格位，用于远征搬运大型拆解设备与批量战利品。',
  }),
  mobile_workshop: Object.freeze({
    id: 'mobile_workshop', name: '车载天工坊', icon: '⚒️', cat: 'utility',
    massKg: 72, hp: 175, workshop: true, repairRate: 3.5, powerUse: 3,
    cost: Object.freeze({ iron: 8, copper: 6, scrap: 4 }),
    desc: '移动洞府维修台：停稳时自动缓慢修复受损车体模块并支持野外应急整备。',
  }),
  headlight: Object.freeze({
    id: 'headlight', name: '聚灵探照灯', icon: '🔦', cat: 'utility',
    massKg: 14, hp: 85, lightRange: 270, lightArc: 0.72, powerUse: 2,
    cost: Object.freeze({ iron: 2, spirit_stone: 2 }),
    desc: '向前方投射明亮灵光锥，黑夜巡航驱散暗影与心魔。',
  }),
});

export const VEHICLE_PART_DEFS = GROUND_PART_DEFS;

// ---------------------------------------------------------------------
// 二、近地轨道「巡天仙舰」甲板模块目录（9 种原创模块）
// ---------------------------------------------------------------------
export const ORBITAL_MODULE_DEFS = Object.freeze({
  hull_keel: Object.freeze({
    id: 'hull_keel', name: '舰体龙骨', icon: '🛸', cat: 'hull',
    hp: 260, mass: 30, combatPower: 18, hullBonus: 0.04,
    cost: Object.freeze({ alloy_plate: 4, iron: 12 }),
    desc: '星辰合金锻造的母舰主龙骨，扩充甲板承载与舰体结构耐久。',
  }),
  command_bridge: Object.freeze({
    id: 'command_bridge', name: '巡天舰桥', icon: '🧭', cat: 'core',
    hp: 320, mass: 40, combatPower: 90, crewSlots: 2, isBridge: true, powerUse: 15,
    cost: Object.freeze({ chip: 6, alloy_plate: 4, spirit_stone: 12 }),
    desc: '母舰中枢舰桥：启用巡天仙舰、编组驻舰门人与下达悬停敕令之核心。',
  }),
  warp_drive: Object.freeze({
    id: 'warp_drive', name: '曲率跃迁引擎', icon: '🚀', cat: 'propulsion',
    hp: 240, mass: 45, combatPower: 65, warpPower: 1, speedBonus: 0.16, powerUse: 25,
    cost: Object.freeze({ mech_core: 1, void_crystal: 2, chip: 4 }),
    desc: '折叠虚空的星海跃迁驱动，支持整舰跨星域跃迁与深空战加速。',
  }),
  fusion_reactor: Object.freeze({
    id: 'fusion_reactor', name: '聚灵聚变堆', icon: '⚛️', cat: 'power',
    hp: 280, mass: 50, combatPower: 75, powerGen: 220, fireRateBonus: 0.1,
    cost: Object.freeze({ mech_core: 1, spirit_stone: 16, copper: 12 }),
    desc: '为巡天仙舰提供 220 单位轨道电力，并加速舰载炮火充能。',
  }),
  shield_gen: Object.freeze({
    id: 'shield_gen', name: '周天护盾发生器', icon: '🛡️', cat: 'defense',
    hp: 240, mass: 38, combatPower: 70, shieldCap: 450, shieldBonus: 0.22, powerUse: 30,
    cost: Object.freeze({ shield_core: 1, chip: 4, alloy_plate: 4 }),
    desc: '展开星舰级周天灵能护盾（+450 舰盾），深空决战与悬停护航主力屏障。',
  }),
  eco_farm_bay: Object.freeze({
    id: 'eco_farm_bay', name: '生态灵田舱', icon: '🌾', cat: 'habitat',
    hp: 200, mass: 32, combatPower: 20, powerUse: 15, dailyRice: 6, dailyLingzhi: 2,
    cost: Object.freeze({ wood: 16, spirit_stone: 8, alloy_plate: 2 }),
    desc: '轨道恒温生态循环灵田，每日自动为宗门补给灵稻与九叶灵芝。',
  }),
  cultivation_chamber: Object.freeze({
    id: 'cultivation_chamber', name: '弟子修炼舱', icon: '🧘', cat: 'habitat',
    hp: 220, mass: 34, combatPower: 35, powerUse: 20, crewSlots: 2, dailyCultXp: 40,
    cost: Object.freeze({ spirit_stone: 16, resonance_core: 2, alloy_plate: 2 }),
    desc: '接引星辰清气的轨顶静室，扩充 2 席驻舰名额并每日增进驻舰门人修为。',
  }),
  bow_orbital_lance: Object.freeze({
    id: 'bow_orbital_lance', name: '船首轨道光矛', icon: '☄️', cat: 'weapon',
    hp: 260, mass: 55, combatPower: 140, powerUse: 45, isLance: true, lanceDmg: 420, cannonBonus: 0.25,
    cost: Object.freeze({ mech_core: 1, void_crystal: 2, alloy_plate: 6 }),
    desc: '母舰旗舰级天基光矛！既可在深空战重创泰坦，也能向大陆发动定点轨道清剿与移山打击。',
  }),
  drop_pod_bay: Object.freeze({
    id: 'drop_pod_bay', name: '空投登陆舱', icon: '🪂', cat: 'tactical',
    hp: 220, mass: 36, combatPower: 55, powerUse: 20, isDropPod: true, crewSlots: 2,
    cost: Object.freeze({ alloy_plate: 6, war_gear: 4, chip: 2 }),
    desc: '向大陆前线空投应急补给与精锐机动舱，实现轨道到地面的即时投送。',
  }),
});

export const VEHICLE_PRESETS = Object.freeze({
  starter_rig: Object.freeze({
    name: '太初开拓战车',
    gridSize: 3,
    parts: Object.freeze([
      [0, 0, 'wheel'], [1, 0, 'armor_plate', 'headlight'], [2, 0, 'wheel'],
      [0, 1, 'spirit_engine'], [1, 1, 'driver_seat', 'auto_turret'], [2, 1, 'battery_pack'],
      [0, 2, 'wheel'], [1, 2, 'cargo_box'], [2, 2, 'wheel'],
    ]),
  }),
  siege_tank: Object.freeze({
    name: '玄武重甲攻城车',
    gridSize: 4,
    parts: Object.freeze([
      [0, 0, 'armor_plate'], [1, 0, 'armor_plate', 'headlight'], [2, 0, 'armor_plate', 'headlight'], [3, 0, 'armor_plate'],
      [0, 1, 'tread'], [1, 1, 'driver_seat', 'auto_turret'], [2, 1, 'spirit_engine'], [3, 1, 'tread'],
      [0, 2, 'tread'], [1, 2, 'battery_pack', 'auto_turret'], [2, 2, 'mobile_workshop'], [3, 2, 'tread'],
      [0, 3, 'chassis'], [1, 3, 'cargo_box'], [2, 3, 'cargo_box'], [3, 3, 'chassis'],
    ]),
  }),
  hover_skiff: Object.freeze({
    name: '八卦悬浮灵舟',
    gridSize: 3,
    parts: Object.freeze([
      [0, 0, 'hover_array'], [1, 0, 'armor_plate', 'headlight'], [2, 0, 'hover_array'],
      [0, 1, 'silent_drive'], [1, 1, 'driver_seat', 'auto_turret'], [2, 1, 'battery_pack'],
      [0, 2, 'hover_array'], [1, 2, 'cargo_box'], [2, 2, 'hover_array'],
    ]),
  }),
  empty: Object.freeze({
    name: '新建模块化车架',
    gridSize: 3,
    parts: Object.freeze([
      [1, 1, 'driver_seat'],
    ]),
  }),
});

export const ORBITAL_PRESET_STARTER = Object.freeze([
  [2, 0, 'bow_orbital_lance'],
  [1, 1, 'shield_gen'], [2, 1, 'command_bridge'], [3, 1, 'eco_farm_bay'],
  [1, 2, 'hull_keel'], [2, 2, 'fusion_reactor'], [3, 2, 'cultivation_chamber'],
  [1, 3, 'warp_drive'], [2, 3, 'drop_pod_bay'], [3, 3, 'warp_drive'],
]);

// ---------------------------------------------------------------------
// 三、内部通用校验与工具
// ---------------------------------------------------------------------
function _isPlainObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function _isStrictNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function _clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function _cellKey(gx, gy) {
  return `${gx},${gy}`;
}

function _parseCellKey(key) {
  if (typeof key !== 'string' || FORBIDDEN_KEYS.has(key)) return null;
  const m = /^(\d+),(\d+)$/.exec(key);
  if (!m) return null;
  return { gx: Number(m[1]), gy: Number(m[2]) };
}

function _isValidGroundPart(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(GROUND_PART_DEFS, id);
}

function _isValidRoofPart(id) {
  return id === 'auto_turret' || id === 'headlight';
}

function _isValidOrbitalModule(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(ORBITAL_MODULE_DEFS, id);
}

function _itemWeight(itemId) {
  const def = CFG.ITEMS?.[itemId];
  if (def && _isStrictNum(def.weight) && def.weight > 0) return def.weight;
  if (itemId === 'servo_unit' || itemId === 'servo_motor' || itemId === 'mech_core') return 10;
  if (itemId === 'lab_cabinet' || itemId === 'sealed_cabinet') return 24;
  return 1;
}

function _canConsumeCost(game, cost) {
  if (!cost || typeof cost !== 'object') return true;
  if (game?._devGodMode) return true;
  const inv = game?.inv || {};
  for (const [k, qty] of Object.entries(cost)) {
    if ((Number(inv[k]) || 0) < qty) return false;
  }
  return true;
}

function _consumeCost(game, cost) {
  if (!cost || typeof cost !== 'object') return true;
  if (game?._devGodMode) return true;
  if (!_canConsumeCost(game, cost)) return false;
  if (typeof game.consumeCost === 'function') return game.consumeCost(cost);
  for (const [k, qty] of Object.entries(cost)) {
    game.inv[k] = Math.max(0, (Number(game.inv[k]) || 0) - qty);
  }
  return true;
}

function _refundHalfCost(game, cost) {
  if (!game || !cost || typeof cost !== 'object') return;
  if (!game.inv) game.inv = {};
  for (const [k, qty] of Object.entries(cost)) {
    const back = Math.max(1, Math.floor(qty * 0.6));
    if (typeof game.addItem === 'function') game.addItem(k, back);
    else game.inv[k] = (Number(game.inv[k]) || 0) + back;
  }
}

function _isLivingPermanentDisciple(d) {
  if (!d || typeof d !== 'object') return false;
  if (d.dead || !(Number(d.hp) > 0)) return false;
  if (d._isAllyReinforcement || d.isAllyReinforcement || d._temporaryAlly) return false;
  return true;
}

function _createEmptyOrbitalShip() {
  return {
    unlocked: false,
    name: '太初·巡天仙舰',
    gridW: ORBITAL_MIN_W,
    gridH: ORBITAL_H,
    modules: {},         // "gx,gy" -> { gx, gy, moduleId, hp, maxHp }
    orbitStock: {},      // moduleId -> qty launched via rocket_starport
    crewIds: [],         // assigned disciple IDs
    scaleIndex: 0,       // 0 = hovering above home continent, >=1 cosmic scales
    nodeId: 'capital',
    hoveringContinent: false,
    launchesReceived: 0,
    warps: 0,
    lanceCd: 0,
    dropPodCd: 0,
    lastDailyTickDay: 0,
    stats: null,
  };
}

function _createFreshState() {
  const ship = _createEmptyOrbitalShip();
  recomputeOrbitalShipStats(ship);
  return {
    v: 1,
    activeVehicleId: null,
    nextVehicleSeq: 1,
    vehicles: [],
    cargoRegistry: {},
    orbitalShip: ship,
    stats: {
      vehiclesBuilt: 0,
      totalDrivenSec: 0,
      ramKills: 0,
      ramHits: 0,
      turretKills: 0,
      orbitalStrikes: 0,
      dropPodsSent: 0,
    },
  };
}

// ---------------------------------------------------------------------
// 四、状态初始化与统计重算
// ---------------------------------------------------------------------
export function ensureVehiclesState(game) {
  if (!game || typeof game !== 'object') return _createFreshState();
  if (!_isPlainObj(game.vehicles) || !Array.isArray(game.vehicles.vehicles)) {
    game.vehicles = _createFreshState();
    return game.vehicles;
  }
  const st = game.vehicles;
  if (!Number.isInteger(st.v) || st.v < 1) st.v = 1;
  if (!Number.isInteger(st.nextVehicleSeq) || st.nextVehicleSeq < 1) st.nextVehicleSeq = st.vehicles.length + 1;
  if (!_isPlainObj(st.cargoRegistry)) st.cargoRegistry = {};
  if (!_isPlainObj(st.orbitalShip)) st.orbitalShip = _createEmptyOrbitalShip();
  if (!_isPlainObj(st.orbitalShip.modules)) st.orbitalShip.modules = {};
  if (!_isPlainObj(st.orbitalShip.orbitStock)) st.orbitalShip.orbitStock = {};
  if (!Array.isArray(st.orbitalShip.crewIds)) st.orbitalShip.crewIds = [];
  if (!_isPlainObj(st.stats)) {
    st.stats = { vehiclesBuilt: 0, totalDrivenSec: 0, ramKills: 0, ramHits: 0, turretKills: 0, orbitalStrikes: 0, dropPodsSent: 0 };
  }
  if (!st.orbitalShip.stats) recomputeOrbitalShipStats(st.orbitalShip);
  for (const v of st.vehicles) {
    if (v && !v.stats) recomputeVehicleStats(v);
  }
  return st;
}

export function recomputeVehicleStats(v) {
  if (!v || typeof v !== 'object') return null;
  if (!_isPlainObj(v.parts)) v.parts = {};
  if (!_isPlainObj(v.cargo)) v.cargo = {};
  const gridSize = _clamp(Math.floor(Number(v.gridSize) || 3), MIN_GRID_SIZE, MAX_GRID_SIZE);
  v.gridSize = gridSize;

  let massKg = 0;
  let hp = 0;
  let maxHp = 0;
  let thrust = 0;
  let traction = 0;
  let turnBonus = 0;
  let powerGen = 0;
  let powerUse = 0;
  let energyCap = 80;
  let cargoCap = 0;
  let ramBonus = 0;
  let noise = 0;
  let hasSeat = false;
  let hasEngine = false;
  let hasHover = false;
  let pivotTurn = false;
  let turretCount = 0;
  let workshopCount = 0;
  let repairRate = 0;
  let headlightCount = 0;
  let lightRange = 0;
  let lightArc = 0.65;
  let partCount = 0;
  let maxCellDist = 0.6;
  const cx = (gridSize - 1) * 0.5;
  const cy = (gridSize - 1) * 0.5;

  const applyDef = (def, cellHp) => {
    if (!def) return;
    massKg += def.massKg || 20;
    const alive = cellHp > 0;
    if (!alive) return;
    if (def.thrust) { thrust += def.thrust; hasEngine = true; }
    if (def.traction) traction += def.traction;
    if (def.turnBonus) turnBonus += def.turnBonus;
    if (def.powerGen) powerGen += def.powerGen;
    if (def.powerUse) powerUse += def.powerUse;
    if (def.energyCap) energyCap += def.energyCap;
    if (def.cargoCap) cargoCap += def.cargoCap;
    if (def.ramBonus) ramBonus += def.ramBonus;
    if (def.noise) noise = Math.max(noise, def.noise);
    if (def.isSeat) hasSeat = true;
    if (def.hover) hasHover = true;
    if (def.pivotTurn) pivotTurn = true;
    if (def.isTurret) turretCount++;
    if (def.workshop) { workshopCount++; repairRate += def.repairRate || 2.5; }
    if (def.lightRange) {
      headlightCount++;
      lightRange = Math.max(lightRange, def.lightRange);
      lightArc = Math.max(lightArc, def.lightArc || 0.7);
    }
  };

  for (const [k, cell] of Object.entries(v.parts)) {
    if (FORBIDDEN_KEYS.has(k) || !cell || !_isValidGroundPart(cell.partId)) continue;
    const def = GROUND_PART_DEFS[cell.partId];
    partCount++;
    const cMax = def.hp || 100;
    const cHp = _clamp(_isStrictNum(cell.hp) ? cell.hp : cMax, 0, cMax);
    cell.hp = cHp;
    cell.maxHp = cMax;
    hp += cHp;
    maxHp += cMax;
    applyDef(def, cHp);
    if (cell.roofPartId && _isValidRoofPart(cell.roofPartId)) {
      applyDef(GROUND_PART_DEFS[cell.roofPartId], cHp);
    }
    const d = Math.hypot((cell.gx ?? 0) - cx, (cell.gy ?? 0) - cy);
    if (d > maxCellDist) maxCellDist = d;
  }

  let cargoWeight = 0;
  for (const [itemId, qty] of Object.entries(v.cargo)) {
    if (FORBIDDEN_KEYS.has(itemId)) continue;
    const n = Math.max(0, Math.floor(Number(qty) || 0));
    if (n > 0) cargoWeight += n * _itemWeight(itemId);
  }
  const totalMassKg = Math.max(80, Math.round(massKg + cargoWeight * 6));
  const hasMobility = traction > 0;
  const powerRatio = powerUse > 0 ? Math.min(1, (powerGen + ((v.energy || 0) > 1 ? powerUse : 0)) / powerUse) : 1;
  const canHover = hasHover && (powerGen > 0 || (v.energy || 0) > 2);
  const effectiveThrust = hasEngine && hasMobility ? thrust * Math.min(1.35, 0.55 + traction * 0.25) : 0;
  const maxSpeed = effectiveThrust > 0
    ? _clamp(Math.round((effectiveThrust / Math.pow(totalMassKg / 260, 0.52)) * 0.85), 95, 330)
    : 0;
  const accel = effectiveThrust > 0 ? _clamp(Math.round(maxSpeed * 1.65), 120, 480) : 0;
  const brakeRate = _clamp(Math.round(240 + traction * 55 - cargoWeight * 0.8), 150, 520);
  const turnRate = _clamp(1.65 + turnBonus * 0.45 - Math.min(0.65, totalMassKg / 2400), 1.0, 3.2);

  v.hp = Math.round(hp);
  v.maxHp = Math.max(1, Math.round(maxHp));
  v.maxEnergy = Math.round(energyCap);
  if (!_isStrictNum(v.energy)) v.energy = v.maxEnergy;
  v.energy = _clamp(v.energy, 0, v.maxEnergy);

  v.stats = {
    partCount,
    massKg: totalMassKg,
    cargoWeight,
    cargoCap,
    thrust,
    traction: Number(traction.toFixed(2)),
    maxSpeed,
    accel,
    brakeRate,
    turnRate: Number(turnRate.toFixed(2)),
    powerGen,
    powerUse,
    powerRatio: Number(powerRatio.toFixed(2)),
    hasSeat,
    hasEngine,
    hasMobility,
    canDrive: hasSeat && hasEngine && hasMobility && v.hp > 0,
    canHover,
    pivotTurn,
    ramMult: Number((1 + ramBonus).toFixed(2)),
    noiseRadius: Math.round(noise),
    turretCount,
    workshopCount,
    repairRate,
    headlightCount,
    lightRange,
    lightArc,
    footprintRadius: Math.round((maxCellDist + 0.55) * TILE_SIZE * 0.72),
  };
  return v.stats;
}

export function recomputeOrbitalShipStats(ship) {
  if (!ship || typeof ship !== 'object') return null;
  if (!_isPlainObj(ship.modules)) ship.modules = {};
  const gridW = _clamp(Math.floor(Number(ship.gridW) || ORBITAL_MIN_W), ORBITAL_MIN_W, ORBITAL_MAX_W);
  const gridH = ORBITAL_H;
  ship.gridW = gridW;
  ship.gridH = gridH;

  let moduleCount = 0;
  let hp = 0;
  let maxHp = 0;
  let mass = 0;
  let powerGen = 0;
  let powerUse = 0;
  let shieldCap = 0;
  let crewCap = 0;
  let combatPower = 0;
  let hasBridge = false;
  let warpCount = 0;
  let lanceCount = 0;
  let lanceDmg = 0;
  let dropPodCount = 0;
  let dailyRice = 0;
  let dailyLingzhi = 0;
  let dailyCultXp = 0;
  let hullBonus = 0;
  let shieldBonus = 0;
  let fireRateBonus = 0;
  let cannonBonus = 0;
  let speedBonus = 0;

  for (const [k, cell] of Object.entries(ship.modules)) {
    if (FORBIDDEN_KEYS.has(k) || !cell || !_isValidOrbitalModule(cell.moduleId)) continue;
    const def = ORBITAL_MODULE_DEFS[cell.moduleId];
    moduleCount++;
    const cMax = def.hp || 200;
    const cHp = _clamp(_isStrictNum(cell.hp) ? cell.hp : cMax, 0, cMax);
    cell.hp = cHp;
    cell.maxHp = cMax;
    hp += cHp;
    maxHp += cMax;
    mass += def.mass || 25;
    if (cHp <= 0) continue;
    powerGen += def.powerGen || 0;
    powerUse += def.powerUse || 0;
    shieldCap += def.shieldCap || 0;
    crewCap += def.crewSlots || 0;
    combatPower += def.combatPower || 0;
    if (def.isBridge) hasBridge = true;
    if (def.warpPower) warpCount += def.warpPower;
    if (def.isLance) { lanceCount++; lanceDmg += def.lanceDmg || 360; }
    if (def.isDropPod) dropPodCount++;
    dailyRice += def.dailyRice || 0;
    dailyLingzhi += def.dailyLingzhi || 0;
    dailyCultXp += def.dailyCultXp || 0;
    hullBonus += def.hullBonus || 0;
    shieldBonus += def.shieldBonus || 0;
    fireRateBonus += def.fireRateBonus || 0;
    cannonBonus += def.cannonBonus || 0;
    speedBonus += def.speedBonus || 0;
  }

  const powerRatio = powerUse > 0 ? Math.min(1, powerGen / powerUse) : (powerGen > 0 ? 1 : 0);
  const powered = powerGen > 0 && powerGen >= powerUse;
  const crewCount = Array.isArray(ship.crewIds) ? ship.crewIds.length : 0;
  const crewMult = 1 + Math.min(0.45, crewCount * 0.08);
  const totalCombatPower = Math.round(combatPower * (powered ? 1 : 0.65) * crewMult);
  const isOperational = hasBridge && moduleCount >= 4 && powerGen > 0;

  ship.stats = {
    moduleCount,
    hp: Math.round(hp),
    maxHp: Math.max(1, Math.round(maxHp)),
    mass,
    powerGen,
    powerUse,
    powerRatio: Number(powerRatio.toFixed(2)),
    powered,
    shieldCap: Math.round(shieldCap * (powered ? 1 : 0.5)),
    crewCap,
    crewCount,
    hasBridge,
    hasWarp: hasBridge && warpCount > 0 && powered,
    warpCount,
    hasLance: hasBridge && lanceCount > 0 && powered,
    lanceCount,
    lanceDmg: Math.round(lanceDmg * crewMult),
    hasDropPod: hasBridge && dropPodCount > 0 && powered,
    dropPodCount,
    dailyRice,
    dailyLingzhi,
    dailyCultXp,
    combatPower: totalCombatPower,
    isOperational,
    spaceBattleBonuses: {
      hullMult: Number((1 + Math.min(1.2, hullBonus)).toFixed(2)),
      shieldMult: Number((1 + Math.min(1.5, shieldBonus)).toFixed(2)),
      fireRateMult: Number((1 + Math.min(0.8, fireRateBonus)).toFixed(2)),
      cannonMult: Number((1 + Math.min(1.4, cannonBonus) * crewMult).toFixed(2)),
      speedMult: Number((1 + Math.min(0.65, speedBonus)).toFixed(2)),
    },
  };
  return ship.stats;
}

// ---------------------------------------------------------------------
// 五、陆行战车建造、逐格拼装、登车与物理驾驶
// ---------------------------------------------------------------------
export function createVehicle(game, opts = {}) {
  const st = ensureVehiclesState(game);
  if (st.vehicles.length >= MAX_GROUND_VEHICLES) {
    game?.toast?.(`宗门车库已达上限（最多 ${MAX_GROUND_VEHICLES} 辆陆行战车）！`, 'warn');
    return null;
  }
  const presetKey = typeof opts.preset === 'string' && Object.prototype.hasOwnProperty.call(VEHICLE_PRESETS, opts.preset)
    ? opts.preset : 'empty';
  const preset = VEHICLE_PRESETS[presetKey];
  const gridSize = _clamp(Math.floor(Number(opts.gridSize) || preset.gridSize || 3), MIN_GRID_SIZE, MAX_GRID_SIZE);

  // 自动选择安全落车点
  let x = _isStrictNum(opts.x) ? opts.x : (game?.player?.x ?? 44 * TILE_SIZE + 16);
  let y = _isStrictNum(opts.y) ? opts.y : (game?.player?.y ?? 44 * TILE_SIZE + 16);
  if (!_isStrictNum(opts.x) || !_isStrictNum(opts.y)) {
    const world = game?.worlds?.surface;
    if (world && typeof World.findReachableSpawn === 'function') {
      const sp = World.findReachableSpawn(world, {
        anchorTx: Math.floor(x / TILE_SIZE),
        anchorTy: Math.floor(y / TILE_SIZE),
        minDist: 2,
        maxDist: 7,
      });
      if (sp) {
        x = sp.tx * TILE_SIZE + 16;
        y = sp.ty * TILE_SIZE + 16;
      }
    }
  }

  const id = `veh_${st.nextVehicleSeq++}`;
  const parts = {};
  for (const entry of preset.parts) {
    const [gx, gy, partId, roofPartId] = entry;
    if (gx >= gridSize || gy >= gridSize || !_isValidGroundPart(partId)) continue;
    const def = GROUND_PART_DEFS[partId];
    parts[_cellKey(gx, gy)] = {
      gx, gy, partId,
      hp: def.hp,
      maxHp: def.hp,
      ...(roofPartId && _isValidRoofPart(roofPartId) ? { roofPartId } : {}),
    };
  }

  const veh = {
    id,
    name: typeof opts.name === 'string' && opts.name.trim() ? opts.name.trim().slice(0, 20) : preset.name,
    gridSize,
    x,
    y,
    vx: 0,
    vy: 0,
    speed: 0,
    angle: _isStrictNum(opts.angle) ? opts.angle : 0,
    steer: 0,
    energy: 160,
    maxEnergy: 160,
    lightsOn: true,
    turretsOn: true,
    parts,
    cargo: {},
    turretCds: {},
    ramCds: {},
    soundTimer: 0,
    stats: null,
  };
  recomputeVehicleStats(veh);
  veh.energy = veh.maxEnergy;
  st.vehicles.push(veh);
  st.cargoRegistry[veh.id] = veh.cargo;
  st.stats.vehiclesBuilt += 1;
  if (game && game.stats) game.stats.vehiclesBuilt = (Number(game.stats.vehiclesBuilt) || 0) + 1;
  game?.addLog?.(`🚗 天工车库：已装配【${veh.name}】（${gridSize}×${gridSize} 网格，${veh.stats.partCount} 件模块）！`, 'gold');
  return veh;
}

export function getVehicleById(game, vehicleId) {
  const st = ensureVehiclesState(game);
  return st.vehicles.find((v) => v && v.id === vehicleId) || null;
}

export function getActiveVehicle(game) {
  const st = ensureVehiclesState(game);
  if (!st.activeVehicleId) return null;
  return getVehicleById(game, st.activeVehicleId);
}

export function expandVehicleGrid(game, vehicleId, targetSize) {
  const v = getVehicleById(game, vehicleId);
  if (!v) return { ok: false, reason: 'not_found' };
  const next = _clamp(Math.floor(Number(targetSize) || v.gridSize + 1), MIN_GRID_SIZE, MAX_GRID_SIZE);
  if (next <= v.gridSize) return { ok: false, reason: 'already_size' };
  const cost = next >= 5 ? { alloy_plate: 6, iron: 16, chip: 2 } : { iron: 12, copper: 6 };
  if (!_consumeCost(game, cost)) {
    game?.toast?.(`扩容至 ${next}×${next} 底盘材料不足！`, 'warn');
    return { ok: false, reason: 'missing_materials', cost };
  }
  v.gridSize = next;
  recomputeVehicleStats(v);
  game?.audio?.play?.('build');
  game?.toast?.(`🔧 【${v.name}】底盘已扩容至 ${next}×${next} 网格！`, 'good');
  return { ok: true, gridSize: next };
}

export function installVehiclePart(game, vehicleId, gx, gy, partId, opts = {}) {
  const v = getVehicleById(game, vehicleId);
  if (!v) return { ok: false, reason: 'vehicle_not_found' };
  if (!_isValidGroundPart(partId)) return { ok: false, reason: 'invalid_part' };
  const x = Math.floor(Number(gx));
  const y = Math.floor(Number(gy));
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= v.gridSize || y >= v.gridSize) {
    return { ok: false, reason: 'out_of_bounds' };
  }
  const def = GROUND_PART_DEFS[partId];
  const key = _cellKey(x, y);
  const existing = v.parts[key];

  // 允许将炮塔或探照灯叠加安装到已有底座（驾驶座/装甲/车架/蓄电池）的车顶位
  const asRoof = existing && _isValidRoofPart(partId) && existing.partId !== partId && !existing.roofPartId;
  if (existing && !asRoof && !opts.replace) {
    return { ok: false, reason: 'cell_occupied' };
  }

  // 优先消耗同名成品部件，否则消耗基础材料配方
  if (!opts.free && !game?._devGodMode) {
    const preCraftedKey = `vpart_${partId}`;
    if ((Number(game?.inv?.[preCraftedKey]) || 0) >= 1) {
      game.inv[preCraftedKey] -= 1;
    } else if (!_consumeCost(game, def.cost)) {
      game?.toast?.(`安装【${def.name}】材料不足！`, 'warn');
      return { ok: false, reason: 'missing_materials', cost: def.cost };
    }
  }

  if (asRoof) {
    existing.roofPartId = partId;
  } else {
    if (existing && opts.replace) _refundHalfCost(game, GROUND_PART_DEFS[existing.partId]?.cost);
    v.parts[key] = { gx: x, gy: y, partId, hp: def.hp, maxHp: def.hp };
  }

  recomputeVehicleStats(v);
  game?.audio?.play?.('build');
  game?.ui?.updateHud?.();
  return { ok: true, vehicle: v, stats: v.stats, installedAsRoof: !!asRoof };
}

export function removeVehiclePart(game, vehicleId, gx, gy, opts = {}) {
  const v = getVehicleById(game, vehicleId);
  if (!v) return { ok: false, reason: 'vehicle_not_found' };
  const key = _cellKey(Math.floor(Number(gx)), Math.floor(Number(gy)));
  const cell = v.parts[key];
  if (!cell) return { ok: false, reason: 'empty_cell' };

  if (cell.roofPartId && !opts.removeBase) {
    const rDef = GROUND_PART_DEFS[cell.roofPartId];
    delete cell.roofPartId;
    if (!opts.noRefund) _refundHalfCost(game, rDef?.cost);
  } else {
    const def = GROUND_PART_DEFS[cell.partId];
    const rDef = cell.roofPartId ? GROUND_PART_DEFS[cell.roofPartId] : null;
    delete v.parts[key];
    if (!opts.noRefund) {
      _refundHalfCost(game, def?.cost);
      if (rDef) _refundHalfCost(game, rDef.cost);
    }
  }

  recomputeVehicleStats(v);
  // 若正在驾驶且拆除了唯一驾驶座，自动安全下车
  const st = ensureVehiclesState(game);
  if (st.activeVehicleId === v.id && !v.stats.hasSeat) {
    toggleBoardVehicle(game, v.id);
  }
  game?.audio?.play?.('disassemble_clink') || game?.audio?.play?.('click');
  game?.ui?.updateHud?.();
  return { ok: true, vehicle: v, stats: v.stats };
}

export function repairVehicle(game, vehicleId, opts = {}) {
  const v = getVehicleById(game, vehicleId);
  if (!v) return { ok: false, reason: 'vehicle_not_found' };
  const missing = Math.max(0, v.maxHp - v.hp);
  if (missing <= 0) return { ok: true, repaired: 0 };
  const ironCost = Math.max(1, Math.ceil(missing / 120));
  if (!opts.free && !_consumeCost(game, { iron: ironCost })) {
    game?.toast?.(`整修【${v.name}】需精铁锭 ×${ironCost}！`, 'warn');
    return { ok: false, reason: 'missing_materials' };
  }
  for (const cell of Object.values(v.parts)) {
    if (cell && _isStrictNum(cell.maxHp)) cell.hp = cell.maxHp;
  }
  recomputeVehicleStats(v);
  v.energy = v.maxEnergy;
  game?.audio?.play?.('build');
  game?.toast?.(`🔧 【${v.name}】已全面修复并充满灵能！`, 'good');
  return { ok: true, repaired: missing };
}

export function loadVehicleCargo(game, vehicleId, itemId, qty = 1) {
  const v = getVehicleById(game, vehicleId);
  if (!v || !itemId || FORBIDDEN_KEYS.has(itemId)) return { ok: false, reason: 'invalid' };
  const n = Math.max(1, Math.floor(Number(qty) || 1));
  const have = Math.floor(Number(game?.inv?.[itemId]) || 0);
  if (have < n) return { ok: false, reason: 'insufficient_inv' };
  recomputeVehicleStats(v);
  const addW = n * _itemWeight(itemId);
  if (v.stats.cargoWeight + addW > v.stats.cargoCap) {
    game?.toast?.(`【${v.name}】货箱载重不足（${v.stats.cargoWeight}/${v.stats.cargoCap}）！`, 'warn');
    return { ok: false, reason: 'cargo_full' };
  }
  game.inv[itemId] = have - n;
  v.cargo[itemId] = (Number(v.cargo[itemId]) || 0) + n;
  recomputeVehicleStats(v);
  game?.ui?.updateHud?.();
  return { ok: true, cargo: v.cargo, stats: v.stats };
}

export function unloadVehicleCargo(game, vehicleId, itemId, qty = 1) {
  const v = getVehicleById(game, vehicleId);
  if (!v || !itemId || FORBIDDEN_KEYS.has(itemId)) return { ok: false, reason: 'invalid' };
  const have = Math.floor(Number(v.cargo?.[itemId]) || 0);
  if (have <= 0) return { ok: false, reason: 'empty' };
  const n = Math.min(have, Math.max(1, Math.floor(Number(qty) || 1)));
  v.cargo[itemId] = have - n;
  if (v.cargo[itemId] <= 0) delete v.cargo[itemId];
  if (typeof game.addItem === 'function') game.addItem(itemId, n);
  else {
    if (!game.inv) game.inv = {};
    game.inv[itemId] = (Number(game.inv[itemId]) || 0) + n;
  }
  recomputeVehicleStats(v);
  game?.ui?.updateHud?.();
  return { ok: true, moved: n, cargo: v.cargo, stats: v.stats };
}

export function findNearestVehicle(game, x, y, maxRange = 128) {
  const st = ensureVehiclesState(game);
  let best = null;
  let bestD = maxRange;
  for (const v of st.vehicles) {
    if (!v) continue;
    const d = Math.hypot((v.x || 0) - x, (v.y || 0) - y);
    if (d <= bestD) { best = v; bestD = d; }
  }
  return best;
}

export function toggleBoardVehicle(game, vehicleId = null) {
  if (!game || !game.player) return { ok: false, reason: 'no_player' };
  if (game.activeLayer && game.activeLayer !== 'surface') {
    game.toast?.('仅可在九州地表登乘陆行灵能战车！', 'warn');
    return { ok: false, reason: 'wrong_layer' };
  }
  const st = ensureVehiclesState(game);
  const p = game.player;

  // 已在车内：安全下车
  if (st.activeVehicleId) {
    const cur = getVehicleById(game, st.activeVehicleId);
    st.activeVehicleId = null;
    p.inVehicleId = null;
    if (cur) {
      cur.speed *= 0.2;
      cur.vx *= 0.2;
      cur.vy *= 0.2;
      const world = game.worlds?.surface;
      const baseTx = Math.floor(cur.x / TILE_SIZE);
      const baseTy = Math.floor(cur.y / TILE_SIZE);
      let placed = false;
      if (world && typeof World.findReachableSpawn === 'function') {
        const sp = World.findReachableSpawn(world, { anchorTx: baseTx, anchorTy: baseTy, minDist: 1, maxDist: 4 });
        if (sp) {
          p.x = sp.tx * TILE_SIZE + 16;
          p.y = sp.ty * TILE_SIZE + 16;
          placed = true;
        }
      }
      if (!placed && world) {
        const dirs = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
        for (const [dx, dy] of dirs) {
          if (!World.isTileBlocked(world, baseTx + dx, baseTy + dy, false, false)) {
            p.x = (baseTx + dx) * TILE_SIZE + 16;
            p.y = (baseTy + dy) * TILE_SIZE + 16;
            placed = true;
            break;
          }
        }
      }
      if (!placed) { p.x = cur.x; p.y = cur.y; }
      game.toast?.(`🚪 已安全离开【${cur.name}】`, 'good');
      game.audio?.play?.('click');
    }
    return { ok: true, boarded: false };
  }

  // 步行状态：登车
  const target = vehicleId
    ? getVehicleById(game, vehicleId)
    : findNearestVehicle(game, p.x, p.y, 132);
  if (!target) {
    return { ok: false, reason: 'no_vehicle_nearby' };
  }
  recomputeVehicleStats(target);
  if (!target.stats.hasSeat) {
    game.toast?.(`【${target.name}】缺少【驾驶灵座】，请先在车库装配！`, 'warn');
    return { ok: false, reason: 'no_seat' };
  }
  if (target.hp <= 0) {
    game.toast?.(`【${target.name}】已损毁，请先整修车体！`, 'warn');
    return { ok: false, reason: 'destroyed' };
  }
  if (p.mountId) p.mountId = null;
  if (p.seatedAtPalace) p.seatedAtPalace = false;
  st.activeVehicleId = target.id;
  p.inVehicleId = target.id;
  p.x = target.x;
  p.y = target.y;
  game.audio?.play?.('vehicle_engine') || game.audio?.play?.('gong');
  game.toast?.(`🚗 已登乘【${target.name}】（W/S 加减速 · A/D 转向 · F/V 下车）`, 'good');
  return { ok: true, boarded: true, vehicle: target };
}

// 计算旋转后每个已装车格的世界坐标，用于精确矩形碰撞与冲撞判定
export function getVehicleWorldCells(v) {
  const out = [];
  if (!v || !_isPlainObj(v.parts)) return out;
  const half = (v.gridSize - 1) * 0.5;
  const cellStep = TILE_SIZE * 0.68; // 紧凑车格，3×3 车宽约 2.04 格，可通过 4 格关隘！
  const cos = Math.cos(v.angle || 0);
  const sin = Math.sin(v.angle || 0);
  for (const cell of Object.values(v.parts)) {
    if (!cell || !_isValidGroundPart(cell.partId)) continue;
    // 车头朝向 +X（gy=0 为车头前排，gx 为左右侧）
    const localForward = (half - cell.gy) * cellStep;
    const localRight = (cell.gx - half) * cellStep;
    const wx = v.x + localForward * cos - localRight * sin;
    const wy = v.y + localForward * sin + localRight * cos;
    out.push({ cell, wx, wy, tx: Math.floor(wx / TILE_SIZE), ty: Math.floor(wy / TILE_SIZE) });
  }
  return out;
}

function _canOccupyPose(world, v, nx, ny, nAngle) {
  if (!world) return true;
  const probe = { x: nx, y: ny, angle: nAngle, gridSize: v.gridSize, parts: v.parts };
  const cells = getVehicleWorldCells(probe);
  const flying = !!v.stats?.canHover;
  for (const pt of cells) {
    if (World.isTileBlocked(world, pt.tx, pt.ty, flying, false)) return false;
  }
  return true;
}

function _damageVehicleHull(v, dmg) {
  if (!v || dmg <= 0) return;
  const cells = Object.values(v.parts || {}).filter((c) => c && c.hp > 0);
  if (!cells.length) return;
  // 优先消耗前排装甲或随机前部单元
  cells.sort((a, b) => (a.gy - b.gy) || ((b.partId === 'armor_plate' ? 1 : 0) - (a.partId === 'armor_plate' ? 1 : 0)));
  const target = cells[0];
  target.hp = Math.max(0, target.hp - dmg);
  recomputeVehicleStats(v);
}

function _applyDamageToEnemy(game, enemy, dmg, srcX, srcY, color, ctx) {
  if (!enemy || enemy.hp <= 0 || dmg <= 0) return false;
  if (typeof ctx?.damageEnemy === 'function') {
    ctx.damageEnemy(game, enemy, dmg, color, srcX, srcY);
    return enemy.hp <= 0;
  }
  if (typeof game?.damageEnemy === 'function') {
    game.damageEnemy(enemy, dmg, color, srcX, srcY);
    return enemy.hp <= 0;
  }
  enemy.hp -= dmg;
  enemy.aggro = true;
  enemy.hitFlash = 0.16;
  const ang = Math.atan2(enemy.y - srcY, enemy.x - srcX);
  enemy.kbVx = (enemy.kbVx || 0) + Math.cos(ang) * 180;
  enemy.kbVy = (enemy.kbVy || 0) + Math.sin(ang) * 180;
  game?.spawnFloat?.(enemy.x, enemy.y - 16, `-${dmg}`, color);
  game?.spawnParticles?.(enemy.x, enemy.y, color, 8);
  if (enemy.hp <= 0 && game?.stats) {
    game.stats.kills = (Number(game.stats.kills) || 0) + 1;
  }
  return enemy.hp <= 0;
}

export function updateVehicles(game, dt, inputOrCtx = {}) {
  if (!game || !game.running || dt <= 0) return;
  const st = ensureVehiclesState(game);
  const clampedDt = Math.min(0.05, dt);

  // 1) 更新近地轨道「巡天仙舰」冷却与每日产出
  _updateOrbitalShip(game, st, clampedDt);

  // 仅在地表更新陆行战车物理与炮塔
  if (game.activeLayer && game.activeLayer !== 'surface') return;
  const world = game.worlds?.surface;
  const enemies = Array.isArray(game.enemies?.surface) ? game.enemies.surface : [];
  const activeId = st.activeVehicleId;
  const keys = inputOrCtx.keys || game.keys || {};
  const emitSound = inputOrCtx.emitSoundWave || game.emitSoundWave || null;

  for (const v of st.vehicles) {
    if (!v) continue;
    if (!v.stats) recomputeVehicleStats(v);
    const vs = v.stats;

    // 能量充放与车载工坊自动维修
    const isActive = v.id === activeId;
    const netPower = vs.powerGen - (isActive ? vs.powerUse : vs.powerUse * 0.15);
    v.energy = _clamp(v.energy + netPower * clampedDt * 0.45, 0, v.maxEnergy);
    if (vs.workshopCount > 0 && Math.abs(v.speed) < 12 && v.hp < v.maxHp && v.energy > 5) {
      for (const cell of Object.values(v.parts)) {
        if (cell && cell.hp < cell.maxHp) {
          cell.hp = Math.min(cell.maxHp, cell.hp + vs.repairRate * clampedDt);
        }
      }
      recomputeVehicleStats(v);
    }

    // 衰减冲撞冷却
    if (v.ramCds) {
      for (const ek of Object.keys(v.ramCds)) {
        v.ramCds[ek] -= clampedDt;
        if (v.ramCds[ek] <= 0) delete v.ramCds[ek];
      }
    }

    // 物理驾驶（当掌门在车内时）
    if (isActive && vs.canDrive && game.controlMode !== 'colony' && !game.activeEvent && !game.npcDialogueOpen) {
      const throttle = (inputOrCtx.throttle ?? ((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0)));
      const steerIn = (inputOrCtx.steer ?? ((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0)));

      if (throttle > 0) {
        v.speed = Math.min(vs.maxSpeed, v.speed + vs.accel * clampedDt);
      } else if (throttle < 0) {
        if (v.speed > 10) {
          v.speed = Math.max(0, v.speed - vs.brakeRate * clampedDt);
        } else {
          v.speed = Math.max(-vs.maxSpeed * 0.48, v.speed - vs.accel * 0.65 * clampedDt);
        }
      } else {
        // 松开动力保留真实惯性滑行
        const drag = (vs.canHover ? 95 : 135) * clampedDt;
        if (Math.abs(v.speed) <= drag) v.speed = 0;
        else v.speed -= Math.sign(v.speed) * drag;
      }

      // 转向控制：履带/悬浮支持原地微转，轮式需有速度（倒车反向）
      const steerFactor = vs.pivotTurn
        ? 0.72 + 0.28 * Math.min(1, Math.abs(v.speed) / 90)
        : Math.min(1, Math.abs(v.speed) / 65);
      const steerDir = v.speed < -5 ? -1 : 1;
      const nextAngle = v.angle + steerIn * vs.turnRate * steerFactor * steerDir * clampedDt;
      if (Math.abs(steerIn) > 0.01 && _canOccupyPose(world, v, v.x, v.y, nextAngle)) {
        v.angle = nextAngle;
      }
      v.steer = steerIn;

      const dx = Math.cos(v.angle) * v.speed * clampedDt;
      const dy = Math.sin(v.angle) * v.speed * clampedDt;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        if (_canOccupyPose(world, v, v.x + dx, v.y + dy, v.angle)) {
          v.x += dx;
          v.y += dy;
        } else if (_canOccupyPose(world, v, v.x + dx, v.y, v.angle)) {
          v.x += dx;
          v.speed *= 0.65;
        } else if (_canOccupyPose(world, v, v.x, v.y + dy, v.angle)) {
          v.y += dy;
          v.speed *= 0.65;
        } else {
          v.speed *= -0.18;
          game.addScreenShake?.(2.5);
        }
      }
      v.vx = Math.cos(v.angle) * v.speed;
      v.vy = Math.sin(v.angle) * v.speed;

      // 同步掌门坐标与面向
      if (game.player) {
        game.player.x = v.x;
        game.player.y = v.y;
        game.player.facing = v.angle;
        game.player.inVehicleId = v.id;
      }

      if (Math.abs(v.speed) > 15) {
        st.stats.totalDrivenSec += clampedDt;
        v.soundTimer = (v.soundTimer || 0) - clampedDt;
        if (v.soundTimer <= 0) {
          v.soundTimer = 0.75;
          if (typeof emitSound === 'function' && vs.noiseRadius > 0) {
            emitSound(game, v.x, v.y, vs.noiseRadius, 'vehicle_engine');
          }
          game.spawnParticles?.(
            v.x - Math.cos(v.angle) * (vs.footprintRadius * 0.7),
            v.y - Math.sin(v.angle) * (vs.footprintRadius * 0.7),
            vs.canHover ? '#38f9d7' : '#a8a29e',
            2
          );
        }
      }
    } else if (Math.abs(v.speed) > 0.5) {
      // 无人驾驶时自然减速滑停
      const drag = 220 * clampedDt;
      v.speed = Math.abs(v.speed) <= drag ? 0 : v.speed - Math.sign(v.speed) * drag;
      const dx = Math.cos(v.angle) * v.speed * clampedDt;
      const dy = Math.sin(v.angle) * v.speed * clampedDt;
      if (_canOccupyPose(world, v, v.x + dx, v.y + dy, v.angle)) {
        v.x += dx;
        v.y += dy;
      } else {
        v.speed = 0;
      }
      v.vx = Math.cos(v.angle) * v.speed;
      v.vy = Math.sin(v.angle) * v.speed;
    }

    // 质量 × 速度冲撞碾压敌人（公式：Math.min(240, Math.round(0.025 * massKg * speedTilesPerSec * ramMult))）
    const speedAbs = Math.abs(v.speed);
    if (speedAbs >= 68 && enemies.length > 0) {
      const hitRad = Math.max(24, vs.footprintRadius + 10);
      const speedTiles = speedAbs / TILE_SIZE;
      const ramDmg = Math.min(240, Math.max(12, Math.round(0.025 * vs.massKg * speedTiles * vs.ramMult)));
      for (const en of enemies) {
        if (!en || en.hp <= 0) continue;
        const ek = String(en.id ?? `${Math.round(en.x)}_${Math.round(en.y)}`);
        if (v.ramCds[ek] > 0) continue;
        if (Math.hypot(en.x - v.x, en.y - v.y) <= hitRad + (en.isBoss ? 14 : 6)) {
          v.ramCds[ek] = 0.45;
          const killed = _applyDamageToEnemy(game, en, ramDmg, v.x, v.y, '#fb923c', inputOrCtx);
          st.stats.ramHits += 1;
          if (killed) st.stats.ramKills += 1;
          // 冲撞回震与车体轻微损耗
          const recoilDmg = Math.max(2, Math.round((en.isBoss ? 18 : 6) / Math.max(1, vs.ramMult)));
          _damageVehicleHull(v, recoilDmg);
          v.speed *= en.isBoss ? 0.42 : 0.86;
          game.addScreenShake?.(en.isBoss ? 7 : 3.5);
          game.audio?.play?.('vehicle_ram') || game.audio?.play?.('hit');
          if (typeof emitSound === 'function') emitSound(game, v.x, v.y, 210, 'vehicle_ram');
        }
      }
    }

    // 车载自动炮塔独立索敌开火
    if (v.turretsOn && vs.turretCount > 0 && enemies.length > 0 && v.hp > 0) {
      const worldCells = getVehicleWorldCells(v);
      for (const pt of worldCells) {
        const isBaseT = pt.cell.partId === 'auto_turret';
        const isRoofT = pt.cell.roofPartId === 'auto_turret';
        if (!isBaseT && !isRoofT) continue;
        if (pt.cell.hp <= 0) continue;
        const tKey = `${pt.cell.gx},${pt.cell.gy}`;
        v.turretCds[tKey] = Math.max(0, (v.turretCds[tKey] || 0) - clampedDt);
        if (v.turretCds[tKey] > 0) continue;

        const tDef = GROUND_PART_DEFS.auto_turret;
        let target = null;
        let bestD = tDef.range;
        for (const en of enemies) {
          if (!en || en.hp <= 0) continue;
          const d = Math.hypot(en.x - pt.wx, en.y - pt.wy);
          if (d <= bestD) { bestD = d; target = en; }
        }
        if (!target) continue;

        const hasAmmo = (Number(game.inv?.ammo) || 0) >= 1;
        if (hasAmmo) {
          game.inv.ammo -= 1;
        } else if (v.energy >= 4) {
          v.energy -= 4;
        } else {
          continue;
        }

        v.turretCds[tKey] = tDef.fireCd;
        const ang = Math.atan2(target.y - pt.wy, target.x - pt.wx);
        const spd = 560;
        if (Array.isArray(game.projectiles)) {
          game.projectiles.push({
            x: pt.wx,
            y: pt.wy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            dmg: tDef.dmg,
            fromPlayer: true,
            life: tDef.range / spd + 0.08,
            color: hasAmmo ? '#facc15' : '#38f9d7',
            kind: 'bullet',
            source: 'vehicle_turret',
          });
        } else {
          const killed = _applyDamageToEnemy(game, target, tDef.dmg, pt.wx, pt.wy, '#facc15', inputOrCtx);
          if (killed) st.stats.turretKills += 1;
        }
        game.audio?.play?.('gun');
        if (typeof emitSound === 'function') emitSound(game, pt.wx, pt.wy, tDef.noise, 'vehicle_turret');
      }
    }
  }
}

// ---------------------------------------------------------------------
// 六、近地轨道「巡天仙舰」拼装、门人驻舰、星域跃迁与大陆支援
// ---------------------------------------------------------------------
function _updateOrbitalShip(game, st, dt) {
  const ship = st.orbitalShip;
  if (!ship) return;
  if (ship.lanceCd > 0) ship.lanceCd = Math.max(0, ship.lanceCd - dt);
  if (ship.dropPodCd > 0) ship.dropPodCd = Math.max(0, ship.dropPodCd - dt);

  // 自动清理已故或已离宗门人
  if (Array.isArray(ship.crewIds) && ship.crewIds.length > 0 && Array.isArray(game.disciples)) {
    const aliveSet = new Set(game.disciples.filter(_isLivingPermanentDisciple).map((d) => String(d.id)));
    const before = ship.crewIds.length;
    ship.crewIds = ship.crewIds.filter((id) => aliveSet.has(String(id)));
    if (ship.crewIds.length !== before) recomputeOrbitalShipStats(ship);
  }

  // 每日轨道生态灵田与修炼舱收益
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const year = Math.max(1, Math.floor(Number(game.year) || 1));
  const dayKey = year * 1000 + day;
  if (ship.unlocked && ship.stats?.isOperational && ship.lastDailyTickDay !== dayKey) {
    ship.lastDailyTickDay = dayKey;
    const ss = ship.stats;
    if (ss.dailyRice > 0) {
      if (typeof game.addItem === 'function') game.addItem('rice', ss.dailyRice);
      else game.inv.rice = (Number(game.inv?.rice) || 0) + ss.dailyRice;
    }
    if (ss.dailyLingzhi > 0) {
      if (typeof game.addItem === 'function') game.addItem('lingzhi', ss.dailyLingzhi);
      else game.inv.lingzhi = (Number(game.inv?.lingzhi) || 0) + ss.dailyLingzhi;
    }
    if (ss.dailyCultXp > 0 && ship.crewIds.length > 0 && Array.isArray(game.disciples)) {
      const crewSet = new Set(ship.crewIds.map(String));
      for (const d of game.disciples) {
        if (d && crewSet.has(String(d.id)) && _isLivingPermanentDisciple(d)) {
          d.xp = (Number(d.xp) || 0) + ss.dailyCultXp;
          d.mood = Math.min(100, (Number(d.mood) || 70) + 6);
        }
      }
    }
  }
}

export function receiveRocketPayload(game, payloadMap = {}, opts = {}) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  ship.unlocked = true;
  ship.launchesReceived += 1;
  const added = {};

  if (Array.isArray(payloadMap)) {
    for (const mid of payloadMap) {
      if (!_isValidOrbitalModule(mid)) continue;
      ship.orbitStock[mid] = (Number(ship.orbitStock[mid]) || 0) + 1;
      added[mid] = (added[mid] || 0) + 1;
    }
  } else if (_isPlainObj(payloadMap)) {
    for (const [mid, qty] of Object.entries(payloadMap)) {
      if (!_isValidOrbitalModule(mid)) continue;
      const n = Math.max(0, Math.floor(Number(qty) || 0));
      if (n <= 0) continue;
      ship.orbitStock[mid] = (Number(ship.orbitStock[mid]) || 0) + n;
      added[mid] = (added[mid] || 0) + n;
    }
  }

  // 若首次入轨且未指定载荷，默认赠基础入门组件包
  if (Object.keys(added).length === 0 && opts.defaultBundle !== false) {
    const bundle = { hull_keel: 2, command_bridge: 1, fusion_reactor: 1, shield_gen: 1, warp_drive: 1 };
    for (const [mid, qty] of Object.entries(bundle)) {
      ship.orbitStock[mid] = (Number(ship.orbitStock[mid]) || 0) + qty;
      added[mid] = qty;
    }
  }

  if (Array.isArray(game?.unlockedSystems) && !game.unlockedSystems.includes('orbital_ship')) {
    game.unlockedSystems.push('orbital_ship');
  }
  recomputeOrbitalShipStats(ship);
  game?.audio?.play?.('rocket_launch') || game?.audio?.play?.('gong');
  const summary = Object.entries(added).map(([k, q]) => `${ORBITAL_MODULE_DEFS[k].name}×${q}`).join('、');
  game?.addLog?.(`🚀 近地轨道船坞：运载火箭成功对接！入轨模块：${summary || '常规补给'}。`, 'gold');
  return { ok: true, added, orbitStock: { ...ship.orbitStock }, launchesReceived: ship.launchesReceived };
}

export function expandOrbitalDeck(game, opts = {}) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  if (ship.gridW >= ORBITAL_MAX_W) return { ok: false, reason: 'already_max' };
  const cost = { alloy_plate: 10, mech_core: 1, chip: 6 };
  if (!opts.free && !_consumeCost(game, cost)) {
    game?.toast?.('扩建 7×5 巡天甲板材料不足！', 'warn');
    return { ok: false, reason: 'missing_materials', cost };
  }
  ship.gridW = ORBITAL_MAX_W;
  recomputeOrbitalShipStats(ship);
  game?.audio?.play?.('build');
  game?.toast?.(`🛸 【${ship.name}】轨道甲板已扩建至 ${ship.gridW}×${ship.gridH}！`, 'good');
  return { ok: true, gridW: ship.gridW, gridH: ship.gridH };
}

export function installOrbitalModule(game, gx, gy, moduleId, opts = {}) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  if (!_isValidOrbitalModule(moduleId)) return { ok: false, reason: 'invalid_module' };
  const x = Math.floor(Number(gx));
  const y = Math.floor(Number(gy));
  if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= ship.gridW || y >= ship.gridH) {
    return { ok: false, reason: 'out_of_bounds' };
  }
  const key = _cellKey(x, y);
  if (ship.modules[key] && !opts.replace) return { ok: false, reason: 'cell_occupied' };

  const def = ORBITAL_MODULE_DEFS[moduleId];
  if (!opts.free && !game?._devGodMode) {
    if ((Number(ship.orbitStock[moduleId]) || 0) >= 1) {
      ship.orbitStock[moduleId] -= 1;
      if (ship.orbitStock[moduleId] <= 0) delete ship.orbitStock[moduleId];
    } else if (opts.useGroundInv && _consumeCost(game, def.cost)) {
      // 允许直接从地面总仓快速组装（例如调试或后期星门传送）
    } else {
      game?.toast?.(`轨道库存缺少【${def.name}】，请先由【破穹运载火箭发射井】发射升空！`, 'warn');
      return { ok: false, reason: 'no_orbit_stock' };
    }
  }

  if (ship.modules[key] && opts.replace) {
    const oldId = ship.modules[key].moduleId;
    ship.orbitStock[oldId] = (Number(ship.orbitStock[oldId]) || 0) + 1;
  }

  ship.unlocked = true;
  ship.modules[key] = { gx: x, gy: y, moduleId, hp: def.hp, maxHp: def.hp };
  recomputeOrbitalShipStats(ship);
  if (ship.stats.isOperational && game?.stats) {
    game.stats.orbitalShipCommissioned = true;
  }
  game?.audio?.play?.('build');
  game?.ui?.updateHud?.();
  return { ok: true, ship, stats: ship.stats };
}

export function removeOrbitalModule(game, gx, gy, opts = {}) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  const key = _cellKey(Math.floor(Number(gx)), Math.floor(Number(gy)));
  const cell = ship.modules[key];
  if (!cell) return { ok: false, reason: 'empty_cell' };
  delete ship.modules[key];
  if (!opts.noRefund) {
    ship.orbitStock[cell.moduleId] = (Number(ship.orbitStock[cell.moduleId]) || 0) + 1;
  }
  recomputeOrbitalShipStats(ship);
  // 若船员名额缩减，自动遣返超出名额的门人
  while (ship.crewIds.length > ship.stats.crewCap) {
    const removedId = ship.crewIds.pop();
    const d = (game?.disciples || []).find((x) => x && String(x.id) === String(removedId));
    if (d) d.onOrbitalShip = false;
  }
  recomputeOrbitalShipStats(ship);
  game?.audio?.play?.('disassemble_clink') || game?.audio?.play?.('click');
  game?.ui?.updateHud?.();
  return { ok: true, ship, stats: ship.stats };
}

export function assembleStarterOrbitalShip(game, opts = {}) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  ship.unlocked = true;
  ship.launchesReceived = Math.max(1, ship.launchesReceived);
  for (const [gx, gy, mid] of ORBITAL_PRESET_STARTER) {
    installOrbitalModule(game, gx, gy, mid, { free: !!opts.free, replace: true, useGroundInv: !!opts.useGroundInv });
  }
  recomputeOrbitalShipStats(ship);
  return ship;
}

export function assignOrbitalCrew(game, discipleId) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  recomputeOrbitalShipStats(ship);
  const d = (game?.disciples || []).find((x) => x && String(x.id) === String(discipleId));
  if (!_isLivingPermanentDisciple(d)) return { ok: false, reason: 'invalid_disciple' };
  const sid = String(d.id);
  if (ship.crewIds.map(String).includes(sid)) return { ok: true, alreadyAssigned: true, crewIds: [...ship.crewIds] };
  if (ship.crewIds.length >= ship.stats.crewCap) {
    game?.toast?.(`巡天仙舰驻舰舱位已满（${ship.crewIds.length}/${ship.stats.crewCap}），请加装舰桥或弟子修炼舱！`, 'warn');
    return { ok: false, reason: 'crew_full' };
  }
  ship.crewIds.push(d.id);
  d.onOrbitalShip = true;
  recomputeOrbitalShipStats(ship);
  game?.audio?.play?.('gong');
  game?.addLog?.(`🛸 门人【${d.name}】已登临【${ship.name}】执勤驻守，全舰战力升至 ${ship.stats.combatPower}！`, 'gold');
  return { ok: true, crewIds: [...ship.crewIds], stats: ship.stats };
}

export function unassignOrbitalCrew(game, discipleId) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  const sid = String(discipleId);
  const idx = ship.crewIds.findIndex((id) => String(id) === sid);
  if (idx === -1) return { ok: false, reason: 'not_assigned' };
  ship.crewIds.splice(idx, 1);
  const d = (game?.disciples || []).find((x) => x && String(x.id) === sid);
  if (d) d.onOrbitalShip = false;
  recomputeOrbitalShipStats(ship);
  game?.audio?.play?.('click');
  return { ok: true, crewIds: [...ship.crewIds], stats: ship.stats };
}

export function warpOrbitalShip(game, scaleIndex = 0, targetNodeId = 'capital') {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  recomputeOrbitalShipStats(ship);
  const targetScale = Math.max(0, Math.floor(Number(scaleIndex) || 0));
  const maxScale = Math.max(0, Math.floor(Number(game?.cosmos?.maxScale) || 0));
  if (!ship.stats.isOperational) {
    game?.toast?.('【巡天仙舰】尚未完工启航（至少需舰桥 + 聚变堆 + 4 座模块）！', 'warn');
    return { ok: false, reason: 'not_operational' };
  }
  if (targetScale > 0 && !ship.stats.hasWarp) {
    game?.toast?.('跨星域跃迁需加装【曲率跃迁引擎】并确保电力充足！', 'warn');
    return { ok: false, reason: 'no_warp_drive' };
  }
  if (targetScale > maxScale) {
    game?.toast?.('目标维度尚未破界解锁！', 'warn');
    return { ok: false, reason: 'scale_locked' };
  }
  ship.scaleIndex = targetScale;
  ship.nodeId = typeof targetNodeId === 'string' && targetNodeId ? targetNodeId.slice(0, 64) : 'capital';
  ship.hoveringContinent = targetScale === 0;
  ship.warps += 1;
  game?.audio?.play?.('warp_jump') || game?.audio?.play?.('gong');
  game?.addLog?.(`🛸 【${ship.name}】跃迁至第 ${targetScale} 重疆域节点【${ship.nodeId}】！`, 'gold');
  return { ok: true, scaleIndex: ship.scaleIndex, nodeId: ship.nodeId, hoveringContinent: ship.hoveringContinent };
}

export function callOrbitalShipSupport(game, action, tx = null, ty = null, opts = {}) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  recomputeOrbitalShipStats(ship);
  if (!ship.stats.isOperational) {
    game?.toast?.('【巡天仙舰】尚未完工启航，无法提供轨道支援！', 'warn');
    return { ok: false, reason: 'not_operational' };
  }

  const world = game?.worlds?.surface;
  const targetTx = Number.isFinite(Number(tx)) ? Math.floor(Number(tx)) : Math.floor((game?.player?.x ?? 44 * TILE_SIZE) / TILE_SIZE);
  const targetTy = Number.isFinite(Number(ty)) ? Math.floor(Number(ty)) : Math.floor((game?.player?.y ?? 44 * TILE_SIZE) / TILE_SIZE);
  const wx = targetTx * TILE_SIZE + 16;
  const wy = targetTy * TILE_SIZE + 16;

  if (action === 'hover_support') {
    ship.scaleIndex = 0;
    ship.hoveringContinent = true;
    game?.audio?.play?.('orbital_charge') || game?.audio?.play?.('gong');
    game?.toast?.(`🛸 【${ship.name}】已切入九州低轨悬停护航！全宗士气与星舰战力增幅激活！`, 'good');
    return { ok: true, action: 'hover_support', hoveringContinent: true };
  }

  if (action === 'orbital_lance') {
    if (!ship.stats.hasLance) {
      game?.toast?.('需先为【巡天仙舰】装配【船首轨道光矛】并供足电力！', 'warn');
      return { ok: false, reason: 'no_lance' };
    }
    if (ship.lanceCd > 0 && !opts.free) {
      game?.toast?.(`船首轨道光矛充能中（剩余 ${Math.ceil(ship.lanceCd)} 秒）！`, 'warn');
      return { ok: false, reason: 'cooldown', remaining: ship.lanceCd };
    }
    ship.lanceCd = 28;
    ship.hoveringContinent = true;
    st.stats.orbitalStrikes += 1;

    let hitCount = 0;
    const dmg = ship.stats.lanceDmg || 420;
    const enemies = Array.isArray(game?.enemies?.surface) ? game.enemies.surface : [];
    for (const en of enemies) {
      if (!en || en.hp <= 0) continue;
      if (Math.hypot(en.x - wx, en.y - wy) <= 135) {
        _applyDamageToEnemy(game, en, dmg, wx, wy, '#38f9d7', opts);
        hitCount++;
      }
    }
    if (Array.isArray(game?.effects)) {
      game.effects.push({ type: 'orbital_beam', x: wx, y: wy, life: 1.1, maxLife: 1.1, color: '#38f9d7' });
    }
    game?.addScreenShake?.(10);
    game?.audio?.play?.('orbital_lance_impact') || game?.audio?.play?.('meteor');
    game?.addLog?.(`☄️ 【${ship.name}】向 (${targetTx},${targetTy}) 降下船首轨道光矛，命中 ${hitCount} 处敌军目标！`, 'gold');
    return { ok: true, action: 'orbital_lance', tx: targetTx, ty: targetTy, dmg, hitCount };
  }

  if (action === 'drop_pod') {
    if (!ship.stats.hasDropPod) {
      game?.toast?.('需先为【巡天仙舰】装配【空投登陆舱】！', 'warn');
      return { ok: false, reason: 'no_drop_pod' };
    }
    if (ship.dropPodCd > 0 && !opts.free) {
      game?.toast?.(`空投登陆舱整备中（剩余 ${Math.ceil(ship.dropPodCd)} 秒）！`, 'warn');
      return { ok: false, reason: 'cooldown', remaining: ship.dropPodCd };
    }
    let landTx = targetTx;
    let landTy = targetTy;
    if (world && typeof World.findReachableSpawn === 'function') {
      const sp = World.findReachableSpawn(world, { anchorTx: targetTx, anchorTy: targetTy, minDist: 0, maxDist: 5 });
      if (sp) { landTx = sp.tx; landTy = sp.ty; }
    }
    ship.dropPodCd = 35;
    st.stats.dropPodsSent += 1;
    // 投放轨道应急战备物资包
    const supply = { ammo: 30, bandage: 2, spirit_meal: 2, battery: 1 };
    for (const [k, qty] of Object.entries(supply)) {
      if (typeof game.addItem === 'function') game.addItem(k, qty);
      else game.inv[k] = (Number(game.inv?.[k]) || 0) + qty;
    }
    game?.addScreenShake?.(6);
    game?.audio?.play?.('drop_pod_boom') || game?.audio?.play?.('build');
    game?.spawnParticles?.(landTx * TILE_SIZE + 16, landTy * TILE_SIZE + 16, '#fbbf24', 18);
    game?.addLog?.(`🪂 【${ship.name}】空投战备舱落抵 (${landTx},${landTy})：补给弹药×30、绷带×2、灵米仙膳×2、聚灵电池×1！`, 'gold');
    return { ok: true, action: 'drop_pod', tx: landTx, ty: landTy, supply };
  }

  return { ok: false, reason: 'unknown_action' };
}

/** 供 cosmos.js 与 spacebattle.js 读取的巡天母舰战力与加成汇总 */
export function getOrbitalShipCombatSummary(game) {
  const st = ensureVehiclesState(game);
  const ship = st.orbitalShip;
  const ss = ship.stats || recomputeOrbitalShipStats(ship);
  return {
    unlocked: !!ship.unlocked,
    name: ship.name,
    isOperational: !!ss.isOperational,
    moduleCount: ss.moduleCount,
    combatPower: ss.isOperational ? ss.combatPower : 0,
    scaleIndex: ship.scaleIndex,
    nodeId: ship.nodeId,
    hoveringContinent: !!ship.hoveringContinent,
    crewCount: ss.crewCount,
    crewCap: ss.crewCap,
    spaceBattleBonuses: ss.isOperational
      ? { ...ss.spaceBattleBonuses }
      : { hullMult: 1, shieldMult: 1, fireRateMult: 1, cannonMult: 1, speedMult: 1 },
  };
}

// ---------------------------------------------------------------------
// 七、Schema v5 生命周期接口：init / tick / serialize / validate / hydrate / reset
// ---------------------------------------------------------------------
export function init(game) {
  return ensureVehiclesState(game);
}

export function tick(game, dt, context = {}) {
  return updateVehicles(game, dt, context);
}

export function reset(game) {
  if (!game || typeof game !== 'object') return _createFreshState();
  game.vehicles = _createFreshState();
  if (game.player) game.player.inVehicleId = null;
  if (Array.isArray(game.disciples)) {
    for (const d of game.disciples) {
      if (d && d.onOrbitalShip) d.onOrbitalShip = false;
    }
  }
  return game.vehicles;
}

export function serialize(game) {
  const st = ensureVehiclesState(game);
  const vehicles = st.vehicles.slice(0, MAX_GROUND_VEHICLES).map((v) => {
    const cleanParts = {};
    for (const [k, cell] of Object.entries(v.parts || {})) {
      if (FORBIDDEN_KEYS.has(k) || !cell || !_isValidGroundPart(cell.partId)) continue;
      cleanParts[k] = {
        gx: cell.gx,
        gy: cell.gy,
        partId: cell.partId,
        hp: Math.round(Number(cell.hp) || 0),
        maxHp: Math.round(Number(cell.maxHp) || GROUND_PART_DEFS[cell.partId].hp),
        ...(cell.roofPartId && _isValidRoofPart(cell.roofPartId) ? { roofPartId: cell.roofPartId } : {}),
      };
    }
    const cleanCargo = {};
    let cCount = 0;
    for (const [ik, q] of Object.entries(v.cargo || {})) {
      if (FORBIDDEN_KEYS.has(ik) || cCount >= MAX_CARGO_ITEMS) continue;
      const n = Math.floor(Number(q) || 0);
      if (n > 0) { cleanCargo[ik] = n; cCount++; }
    }
    return {
      id: String(v.id),
      name: String(v.name || '太初战车').slice(0, 24),
      gridSize: _clamp(Math.floor(Number(v.gridSize) || 3), MIN_GRID_SIZE, MAX_GRID_SIZE),
      x: Number((Number(v.x) || 0).toFixed(2)),
      y: Number((Number(v.y) || 0).toFixed(2)),
      angle: Number((Number(v.angle) || 0).toFixed(4)),
      energy: Number((Number(v.energy) || 0).toFixed(2)),
      lightsOn: v.lightsOn !== false,
      turretsOn: v.turretsOn !== false,
      parts: cleanParts,
      cargo: cleanCargo,
    };
  });

  const cargoRegistry = {};
  for (const v of vehicles) cargoRegistry[v.id] = { ...v.cargo };

  const os = st.orbitalShip || _createEmptyOrbitalShip();
  const cleanModules = {};
  for (const [k, cell] of Object.entries(os.modules || {})) {
    if (FORBIDDEN_KEYS.has(k) || !cell || !_isValidOrbitalModule(cell.moduleId)) continue;
    cleanModules[k] = {
      gx: cell.gx,
      gy: cell.gy,
      moduleId: cell.moduleId,
      hp: Math.round(Number(cell.hp) || 0),
      maxHp: Math.round(Number(cell.maxHp) || ORBITAL_MODULE_DEFS[cell.moduleId].hp),
    };
  }
  const cleanStock = {};
  for (const [mid, q] of Object.entries(os.orbitStock || {})) {
    if (!_isValidOrbitalModule(mid)) continue;
    const n = Math.floor(Number(q) || 0);
    if (n > 0) cleanStock[mid] = n;
  }

  return {
    v: 1,
    activeVehicleId: st.activeVehicleId ? String(st.activeVehicleId) : null,
    nextVehicleSeq: Math.max(1, Math.floor(Number(st.nextVehicleSeq) || 1)),
    vehicles,
    cargoRegistry,
    orbitalShip: {
      unlocked: !!os.unlocked,
      name: String(os.name || '太初·巡天仙舰').slice(0, 28),
      gridW: _clamp(Math.floor(Number(os.gridW) || ORBITAL_MIN_W), ORBITAL_MIN_W, ORBITAL_MAX_W),
      gridH: ORBITAL_H,
      modules: cleanModules,
      orbitStock: cleanStock,
      crewIds: Array.isArray(os.crewIds) ? os.crewIds.slice(0, 24) : [],
      scaleIndex: Math.max(0, Math.floor(Number(os.scaleIndex) || 0)),
      nodeId: String(os.nodeId || 'capital').slice(0, 64),
      hoveringContinent: !!os.hoveringContinent,
      launchesReceived: Math.max(0, Math.floor(Number(os.launchesReceived) || 0)),
      warps: Math.max(0, Math.floor(Number(os.warps) || 0)),
      lanceCd: Number(Math.max(0, Number(os.lanceCd) || 0).toFixed(2)),
      dropPodCd: Number(Math.max(0, Number(os.dropPodCd) || 0).toFixed(2)),
      lastDailyTickDay: Math.max(0, Math.floor(Number(os.lastDailyTickDay) || 0)),
    },
    stats: {
      vehiclesBuilt: Math.max(0, Math.floor(Number(st.stats?.vehiclesBuilt) || 0)),
      totalDrivenSec: Number(Math.max(0, Number(st.stats?.totalDrivenSec) || 0).toFixed(2)),
      ramKills: Math.max(0, Math.floor(Number(st.stats?.ramKills) || 0)),
      ramHits: Math.max(0, Math.floor(Number(st.stats?.ramHits) || 0)),
      turretKills: Math.max(0, Math.floor(Number(st.stats?.turretKills) || 0)),
      orbitalStrikes: Math.max(0, Math.floor(Number(st.stats?.orbitalStrikes) || 0)),
      dropPodsSent: Math.max(0, Math.floor(Number(st.stats?.dropPodsSent) || 0)),
    },
  };
}

export function validate(raw) {
  if (raw === null || raw === undefined) return { ok: true, clean: null };
  if (!_isPlainObj(raw)) return { ok: false, error: 'vehicles must be a plain object' };
  if (raw.v !== undefined && (!Number.isInteger(raw.v) || raw.v < 1 || raw.v > 10)) {
    return { ok: false, error: 'vehicles.v invalid' };
  }
  if (raw.activeVehicleId !== undefined && raw.activeVehicleId !== null && typeof raw.activeVehicleId !== 'string') {
    return { ok: false, error: 'vehicles.activeVehicleId invalid' };
  }
  if (raw.nextVehicleSeq !== undefined && (!Number.isInteger(raw.nextVehicleSeq) || raw.nextVehicleSeq < 1)) {
    return { ok: false, error: 'vehicles.nextVehicleSeq invalid' };
  }
  if (raw.vehicles !== undefined && !Array.isArray(raw.vehicles)) {
    return { ok: false, error: 'vehicles.vehicles must be an array' };
  }
  const rawList = Array.isArray(raw.vehicles) ? raw.vehicles : [];
  if (rawList.length > MAX_GROUND_VEHICLES) {
    return { ok: false, error: 'too many ground vehicles' };
  }

  const cleanVehicles = [];
  const idSet = new Set();
  for (const v of rawList) {
    if (!_isPlainObj(v) || typeof v.id !== 'string' || !v.id || v.id.length > 48 || FORBIDDEN_KEYS.has(v.id)) {
      return { ok: false, error: 'vehicle entry invalid id' };
    }
    if (idSet.has(v.id)) return { ok: false, error: 'duplicate vehicle id' };
    idSet.add(v.id);
    if (!Number.isInteger(v.gridSize) || v.gridSize < MIN_GRID_SIZE || v.gridSize > MAX_GRID_SIZE) {
      return { ok: false, error: 'vehicle.gridSize out of range' };
    }
    if (!_isStrictNum(v.x) || !_isStrictNum(v.y) || !_isStrictNum(v.angle)) {
      return { ok: false, error: 'vehicle coordinates/angle must be finite numbers' };
    }
    if (v.energy !== undefined && (!_isStrictNum(v.energy) || v.energy < 0)) {
      return { ok: false, error: 'vehicle.energy invalid' };
    }
    if (v.lightsOn !== undefined && typeof v.lightsOn !== 'boolean') return { ok: false, error: 'vehicle.lightsOn invalid' };
    if (v.turretsOn !== undefined && typeof v.turretsOn !== 'boolean') return { ok: false, error: 'vehicle.turretsOn invalid' };
    if (!_isPlainObj(v.parts)) return { ok: false, error: 'vehicle.parts must be an object' };

    const cleanParts = {};
    for (const [k, cell] of Object.entries(v.parts)) {
      const parsed = _parseCellKey(k);
      if (!parsed || parsed.gx >= v.gridSize || parsed.gy >= v.gridSize) {
        return { ok: false, error: `vehicle part key invalid: ${k}` };
      }
      if (!_isPlainObj(cell) || !_isValidGroundPart(cell.partId)) {
        return { ok: false, error: `vehicle part invalid at ${k}` };
      }
      if (cell.hp !== undefined && (!_isStrictNum(cell.hp) || cell.hp < 0)) {
        return { ok: false, error: `vehicle part hp invalid at ${k}` };
      }
      if (cell.roofPartId !== undefined && !_isValidRoofPart(cell.roofPartId)) {
        return { ok: false, error: `vehicle roofPartId invalid at ${k}` };
      }
      const def = GROUND_PART_DEFS[cell.partId];
      cleanParts[k] = {
        gx: parsed.gx,
        gy: parsed.gy,
        partId: cell.partId,
        hp: _clamp(cell.hp ?? def.hp, 0, def.hp),
        maxHp: def.hp,
        ...(cell.roofPartId ? { roofPartId: cell.roofPartId } : {}),
      };
    }

    const cleanCargo = {};
    if (v.cargo !== undefined) {
      if (!_isPlainObj(v.cargo)) return { ok: false, error: 'vehicle.cargo must be an object' };
      const keys = Object.keys(v.cargo);
      if (keys.length > MAX_CARGO_ITEMS) return { ok: false, error: 'vehicle.cargo too large' };
      for (const ik of keys) {
        if (FORBIDDEN_KEYS.has(ik) || ik.length > 48) return { ok: false, error: 'invalid cargo key' };
        const q = v.cargo[ik];
        if (!Number.isInteger(q) || q < 0 || q > 999999) return { ok: false, error: 'invalid cargo qty' };
        if (q > 0) cleanCargo[ik] = q;
      }
    }

    cleanVehicles.push({
      id: v.id,
      name: typeof v.name === 'string' && v.name.trim() ? v.name.trim().slice(0, 24) : '太初战车',
      gridSize: v.gridSize,
      x: v.x,
      y: v.y,
      angle: v.angle,
      energy: v.energy ?? 80,
      lightsOn: v.lightsOn !== false,
      turretsOn: v.turretsOn !== false,
      parts: cleanParts,
      cargo: cleanCargo,
    });
  }

  let cleanShip = _createEmptyOrbitalShip();
  if (raw.orbitalShip !== undefined && raw.orbitalShip !== null) {
    const os = raw.orbitalShip;
    if (!_isPlainObj(os)) return { ok: false, error: 'vehicles.orbitalShip must be an object' };
    if (os.unlocked !== undefined && typeof os.unlocked !== 'boolean') return { ok: false, error: 'orbitalShip.unlocked invalid' };
    if (os.hoveringContinent !== undefined && typeof os.hoveringContinent !== 'boolean') return { ok: false, error: 'orbitalShip.hoveringContinent invalid' };
    const gridW = os.gridW === undefined ? ORBITAL_MIN_W : os.gridW;
    const gridH = os.gridH === undefined ? ORBITAL_H : os.gridH;
    if (!Number.isInteger(gridW) || gridW < ORBITAL_MIN_W || gridW > ORBITAL_MAX_W || gridH !== ORBITAL_H) {
      return { ok: false, error: 'orbitalShip grid dimensions invalid' };
    }
    for (const nk of ['scaleIndex', 'launchesReceived', 'warps', 'lastDailyTickDay']) {
      if (os[nk] !== undefined && (!Number.isInteger(os[nk]) || os[nk] < 0)) {
        return { ok: false, error: `orbitalShip.${nk} invalid` };
      }
    }
    for (const fk of ['lanceCd', 'dropPodCd']) {
      if (os[fk] !== undefined && (!_isStrictNum(os[fk]) || os[fk] < 0)) {
        return { ok: false, error: `orbitalShip.${fk} invalid` };
      }
    }
    const cleanModules = {};
    if (os.modules !== undefined) {
      if (!_isPlainObj(os.modules)) return { ok: false, error: 'orbitalShip.modules invalid' };
      for (const [k, cell] of Object.entries(os.modules)) {
        const parsed = _parseCellKey(k);
        if (!parsed || parsed.gx >= gridW || parsed.gy >= gridH) {
          return { ok: false, error: `orbitalShip module key invalid: ${k}` };
        }
        if (!_isPlainObj(cell) || !_isValidOrbitalModule(cell.moduleId)) {
          return { ok: false, error: `orbitalShip module invalid at ${k}` };
        }
        if (cell.hp !== undefined && (!_isStrictNum(cell.hp) || cell.hp < 0)) {
          return { ok: false, error: `orbitalShip module hp invalid at ${k}` };
        }
        const def = ORBITAL_MODULE_DEFS[cell.moduleId];
        cleanModules[k] = {
          gx: parsed.gx,
          gy: parsed.gy,
          moduleId: cell.moduleId,
          hp: _clamp(cell.hp ?? def.hp, 0, def.hp),
          maxHp: def.hp,
        };
      }
    }
    const cleanStock = {};
    if (os.orbitStock !== undefined) {
      if (!_isPlainObj(os.orbitStock)) return { ok: false, error: 'orbitalShip.orbitStock invalid' };
      for (const [mid, q] of Object.entries(os.orbitStock)) {
        if (!_isValidOrbitalModule(mid) || !Number.isInteger(q) || q < 0 || q > 9999) {
          return { ok: false, error: `orbitalShip.orbitStock invalid for ${mid}` };
        }
        if (q > 0) cleanStock[mid] = q;
      }
    }
    if (os.crewIds !== undefined && !Array.isArray(os.crewIds)) {
      return { ok: false, error: 'orbitalShip.crewIds must be an array' };
    }
    const crewIds = Array.isArray(os.crewIds)
      ? os.crewIds.filter((x) => typeof x === 'string' || (typeof x === 'number' && Number.isFinite(x))).slice(0, 24)
      : [];

    cleanShip = {
      unlocked: !!os.unlocked,
      name: typeof os.name === 'string' && os.name.trim() ? os.name.trim().slice(0, 28) : '太初·巡天仙舰',
      gridW,
      gridH,
      modules: cleanModules,
      orbitStock: cleanStock,
      crewIds,
      scaleIndex: os.scaleIndex ?? 0,
      nodeId: typeof os.nodeId === 'string' && os.nodeId ? os.nodeId.slice(0, 64) : 'capital',
      hoveringContinent: !!os.hoveringContinent,
      launchesReceived: os.launchesReceived ?? 0,
      warps: os.warps ?? 0,
      lanceCd: os.lanceCd ?? 0,
      dropPodCd: os.dropPodCd ?? 0,
      lastDailyTickDay: os.lastDailyTickDay ?? 0,
      stats: null,
    };
  }

  const cleanStats = { vehiclesBuilt: 0, totalDrivenSec: 0, ramKills: 0, ramHits: 0, turretKills: 0, orbitalStrikes: 0, dropPodsSent: 0 };
  if (raw.stats !== undefined && raw.stats !== null) {
    if (!_isPlainObj(raw.stats)) return { ok: false, error: 'vehicles.stats must be an object' };
    for (const k of Object.keys(cleanStats)) {
      if (raw.stats[k] !== undefined) {
        if (!_isStrictNum(raw.stats[k]) || raw.stats[k] < 0) return { ok: false, error: `vehicles.stats.${k} invalid` };
        cleanStats[k] = raw.stats[k];
      }
    }
  }

  const activeVehicleId = raw.activeVehicleId && idSet.has(raw.activeVehicleId) ? raw.activeVehicleId : null;
  const cargoRegistry = {};
  for (const v of cleanVehicles) cargoRegistry[v.id] = { ...v.cargo };

  return {
    ok: true,
    clean: {
      v: 1,
      activeVehicleId,
      nextVehicleSeq: Math.max(cleanVehicles.length + 1, raw.nextVehicleSeq ?? 1),
      vehicles: cleanVehicles,
      cargoRegistry,
      orbitalShip: cleanShip,
      stats: cleanStats,
    },
  };
}

export function hydrate(game, raw) {
  if (!game || typeof game !== 'object') return null;
  if (raw === null || raw === undefined) {
    return reset(game);
  }
  const check = validate(raw);
  if (!check.ok) {
    throw new Error(`[vehicles] Invalid save data: ${check.error}`);
  }
  const data = check.clean;
  const vehicles = data.vehicles.map((v) => {
    const inst = {
      ...v,
      vx: 0,
      vy: 0,
      speed: 0,
      steer: 0,
      turretCds: {},
      ramCds: {},
      soundTimer: 0,
      stats: null,
    };
    recomputeVehicleStats(inst);
    return inst;
  });
  const cargoRegistry = {};
  for (const v of vehicles) cargoRegistry[v.id] = v.cargo;

  const ship = { ...data.orbitalShip, stats: null };
  recomputeOrbitalShipStats(ship);

  game.vehicles = {
    v: 1,
    activeVehicleId: data.activeVehicleId,
    nextVehicleSeq: data.nextVehicleSeq,
    vehicles,
    cargoRegistry,
    orbitalShip: ship,
    stats: { ...data.stats },
  };

  // 同步主角登车与门人驻舰标记
  if (game.player) {
    const active = data.activeVehicleId ? vehicles.find((v) => v.id === data.activeVehicleId) : null;
    game.player.inVehicleId = active ? active.id : null;
    if (active && (!game.activeLayer || game.activeLayer === 'surface')) {
      game.player.x = active.x;
      game.player.y = active.y;
    }
  }
  if (Array.isArray(game.disciples)) {
    const crewSet = new Set(ship.crewIds.map(String));
    for (const d of game.disciples) {
      if (d) d.onOrbitalShip = crewSet.has(String(d.id)) && _isLivingPermanentDisciple(d);
    }
  }
  return game.vehicles;
}

// 兼容命名别名，方便 game.js / ui.js / devconsole.js 统一调用
export const serializeVehicles = serialize;
export const validateVehicles = validate;
export const hydrateVehicles = hydrate;
export const resetVehicles = reset;
