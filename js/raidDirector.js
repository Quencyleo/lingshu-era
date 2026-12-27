// 《灵枢纪元：万象宗门》v3.0 支柱 —— 天机叙事导演（动态 5 战术基地袭击 × 三幕天外事件升维链）
// 随宗门财富、电力、多格巨构与修为动态演算威胁分（开局 Day 1-3 温和零突袭，中后期多战术层层递进），
// 严格遵循 World.findReachableSpawn（0 刷入山岩）、非地表暂停、不孤儿化四关攻防与 Schema v5 原子水合回滚。

import { TILE_SIZE, BUILDINGS, ITEMS, ENEMY_TYPES, SEASONS } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { recoverResearchNotes } from './researchSystem.js';
import { getNgPlusModifiers } from './cosmos.js';
import * as WorldMod from './world.js';
import { createEnemy } from './entities.js';
import * as PassSiegeMod from './passSiege.js';
import * as FormationMod from './formation.js';
import * as Kinship from './kinship.js';
import * as MegastructuresMod from './megastructures.js';

// 运行时可选模块绑定（避免与同波次新建模块形成循环/提前静态导入依赖）
const _bound = {
  orbitalDescent: null,
  megastructures: null,
  terrainOps: null,
  scavengeMod: null,
  anatomy: null,
};

export function bindRaidDirectorModules({
  orbitalDescent = null,
  megastructures = null,
  terrainOps = null,
  scavengeMod = null,
  anatomy = null,
} = {}) {
  if (orbitalDescent) _bound.orbitalDescent = orbitalDescent;
  if (megastructures) _bound.megastructures = megastructures;
  if (terrainOps) _bound.terrainOps = terrainOps;
  if (scavengeMod) _bound.scavengeMod = scavengeMod;
  if (anatomy) _bound.anatomy = anatomy;
}

function getOrbitalDescentMod(game) {
  return game?._orbitalDescentMod || _bound.orbitalDescent || null;
}

function getMegastructuresMod(game) {
  return game?._megastructuresMod || _bound.megastructures || MegastructuresMod;
}

function getRailcannonAuthMod(game) {
  if (typeof game?._megastructuresMod?.fireOrbitalRailcannon === 'function') return game._megastructuresMod;
  if (typeof _bound.megastructures?.fireOrbitalRailcannon === 'function') return _bound.megastructures;
  return MegastructuresMod;
}

function isDefenseGridPowered(game) {
  if (!game?.power || typeof game.power !== 'object') return false;
  const gen = Number(game.power.gen) || 0;
  if (gen <= 0) return false;
  const defRatio = Number(game.power.defenseRatio ?? game.power.formationRatio ?? game.power.ratio);
  return Number.isFinite(defRatio) ? defRatio >= 0.25 : true;
}

function getTerrainOpsMod(game) {
  return game?._terrainOpsMod || _bound.terrainOps || null;
}

export const RAID_TACTIC_IDS = Object.freeze([
  'pass_assault',
  'sapper_breach',
  'drop_pod',
  'artillery_siege',
  'noise_horde',
]);

export const RAID_TACTICS = Object.freeze({
  pass_assault: Object.freeze({
    id: 'pass_assault',
    name: '四关正面强攻',
    shortName: '正面强攻',
    icon: '城',
    color: '#fb923c',
    minThreat: 150,
    desc: '敌军集结于北/西/东/南山隘外口，经侦察、示警、列阵向宗门关楼发起正面攻坚。',
  }),
  sapper_breach: Object.freeze({
    id: 'sapper_breach',
    name: '工兵凿岩掘进',
    shortName: '工兵凿岩',
    icon: '矿',
    color: '#facc15',
    minThreat: 320,
    desc: '重甲破岩工兵避开正门关隘，携震山钻锤强行凿穿外围山脉岩壁与青砖城墙突入山谷。',
  }),
  drop_pod: Object.freeze({
    id: 'drop_pod',
    name: '天穹空降突袭',
    shortName: '空降腹地',
    icon: '陨',
    color: '#f43f5e',
    minThreat: 340,
    desc: '敌方突击精锐乘飞剑/轨道空降舱直插宗门腹地（4 秒地面红圈预警），直扑核心工坊与丹房！',
  }),
  artillery_siege: Object.freeze({
    id: 'artillery_siege',
    name: '外围灵炮阵地',
    shortName: '重炮围城',
    icon: '爆',
    color: '#ef4444',
    minThreat: 540,
    desc: '敌军在谷外高地架设远程灵能重炮阵地并周期炮击城防，逼迫掌门率军或驾战车出城强拆！',
  }),
  noise_horde: Object.freeze({
    id: 'noise_horde',
    name: '声波引潮围猎',
    shortName: '声波引潮',
    icon: '声',
    color: '#a855f7',
    minThreat: 140,
    desc: '剧烈枪声、爆破或超频机台声浪惊动废墟游荡尸潮与劫修，从四面循声直扑震源！',
  }),
});

export const OFFWORLD_ACT_IDS = Object.freeze([
  'act1_alien_probe',
  'act2_orbital_scout',
  'act3_starsea_vanguard',
]);

export const OFFWORLD_ACTS = Object.freeze({
  act1_alien_probe: Object.freeze({
    id: 'act1_alien_probe',
    actNumber: 1,
    name: '第一幕 · 天外侦察器坠落',
    shortName: '天外侦察器',
    icon: '星',
    color: '#38bdf8',
    minDay: 7,
    minThreat: 260,
    desc: '一枚来自深空的异星灵能侦察器划破苍穹坠落外围山脊，击溃护卫哨兵可回收首枚【赛博灵枢义体】与星图残片！',
  }),
  act2_orbital_scout: Object.freeze({
    id: 'act2_orbital_scout',
    actNumber: 2,
    name: '第二幕 · 高轨侦察阵列掠空',
    shortName: '高轨侦察阵',
    icon: '塔',
    color: '#c084fc',
    minDay: 12,
    minThreat: 480,
    desc: '高轨异星侦察阵列展开天穹扫描并空降地面中继哨兵！启动【九霄乾坤拒止巨炮】轰落阵列或摧毁中继，回收星系研究资料。',
  }),
  act3_starsea_vanguard: Object.freeze({
    id: 'act3_starsea_vanguard',
    actNumber: 3,
    name: '第三幕 · 星海先遣舰队临凡',
    shortName: '星海先遣舰',
    icon: '舰',
    color: '#fb7185',
    minDay: 18,
    minThreat: 760,
    desc: '遮天星海先遣母舰降临九州大气层，携移山填海天基光矛决战大陆！击落巨舰即可解锁轨道【巡天母舰】逐格拼装！',
  }),
});

export const THREAT_TIERS = Object.freeze([
  { id: 'peaceful',       min: 0,   label: '山门初兴 · 温和', color: '#86efac' },
  { id: 'skirmish',       min: 150, label: '外寇窥伺 · 试探', color: '#fde047' },
  { id: 'escalating',     min: 320, label: '多路合围 · 强攻', color: '#fb923c' },
  { id: 'siege_war',      min: 550, label: '重炮临城 · 决战', color: '#f87171' },
  { id: 'starsea_crisis', min: 850, label: '天外临凡 · 升维', color: '#c084fc' },
]);

const VALID_RAID_TACTIC_SET = new Set(RAID_TACTIC_IDS);
const VALID_OFFWORLD_ACT_SET = new Set(OFFWORLD_ACT_IDS);
const VALID_RAID_STATUSES = new Set(['active', 'resolved']);
const VALID_OFFWORLD_STATUSES = new Set(['active', 'completed']);
const PASS_IDS = ['north', 'west', 'east', 'south'];

let _raidSeq = 1;
let _chronSeq = 1;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.toString.call(v) === '[object Object]';
}

function unlockKeySafe(game, key) {
  if (!game || typeof key !== 'string' || !key) return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes(key)) game.unlockedSystems.push(key);
}

function appendDirectorChronicle(game, text, tag = 'battle', meta = null) {
  if (!game || !text) return null;
  const season = SEASONS[game.seasonIdx || 0]?.name || '春·清明';
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const entry = {
    id: meta?.id || `ch_rd_${tag}_${day}_${Date.now().toString(36)}_${_chronSeq++}`,
    year: Math.max(1, Math.floor(Number(game.year) || 1)),
    day,
    season,
    category: meta?.category || (tag === 'offworld' ? 'milestone' : 'battle'),
    tag,
    icon: meta?.icon || '靶',
    title: meta?.title || '天机军情',
    text,
    actors: Array.isArray(meta?.actors) ? meta.actors : [],
    cause: meta?.cause || '天机推演',
    outcome: meta?.outcome || '',
  };
  if (typeof Kinship.appendSectChronicle === 'function') {
    return Kinship.appendSectChronicle(game, entry);
  }
  if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
  game.sectChronicle.unshift(entry);
  if (game.sectChronicle.length > 80) game.sectChronicle.length = 80;
  return entry;
}

function getSectCenterPx(game) {
  const w = game?.worlds?.surface;
  const sx = Number.isFinite(w?.spawnX) ? Math.floor(w.spawnX) : 44;
  const sy = Number.isFinite(w?.spawnY) ? Math.floor(w.spawnY) : 44;
  return { tx: sx, ty: sy, x: sx * TILE_SIZE + 16, y: sy * TILE_SIZE + 16 };
}

function isSurfaceSimulationActive(game) {
  if (!game) return false;
  if (game.activeLayer && game.activeLayer !== 'surface') return false;
  if (game.paused || game.spaceBattle?.active || game.secretRealm?.active) return false;
  return true;
}

function createDefaultRaidDirectorState() {
  return {
    version: 1,
    threatScore: 0,
    threatTier: 'peaceful',
    activeRaid: null,
    activeOffworld: null,
    completedActs: [],
    lastRaidDay: null,
    lastRaidTactic: null,
    lastOffworldResolveDay: null,
    nextRaidDay: 5,
    totalRaidsTriggered: 0,
    totalRaidsDefeated: 0,
    noiseHeat: 0,
    lastNoiseOrigin: null,
    lastNoiseAt: 0,
    artilleryShells: [],
    railcannonBeams: [],
    _evalAccum: 0,
    _lastEvaluatedDay: 0,
    _seenSoundWaveIds: [],
  };
}

/** 净零复位天机叙事导演状态（切槽/新局/读档前防跨槽污染） */
export function resetRaidDirectorState(game) {
  if (!game || typeof game !== 'object') return null;
  game.raidDirector = createDefaultRaidDirectorState();
  return game.raidDirector;
}

export function ensureRaidDirectorState(game) {
  if (!game || typeof game !== 'object') return createDefaultRaidDirectorState();
  if (!isPlainObject(game.raidDirector)) {
    return resetRaidDirectorState(game);
  }
  const st = game.raidDirector;
  if (!Array.isArray(st.completedActs)) st.completedActs = [];
  if (!Array.isArray(st.artilleryShells)) st.artilleryShells = [];
  if (!Array.isArray(st.railcannonBeams)) st.railcannonBeams = [];
  if (!Number.isFinite(st.threatScore)) st.threatScore = 0;
  if (!Number.isFinite(st.totalRaidsTriggered)) st.totalRaidsTriggered = 0;
  if (!Number.isFinite(st.totalRaidsDefeated)) st.totalRaidsDefeated = 0;
  if (!Number.isFinite(st.noiseHeat) || st.noiseHeat < 0) st.noiseHeat = 0;
  if (!Number.isFinite(st.nextRaidDay) || st.nextRaidDay < 1) st.nextRaidDay = 5;
  if (!Number.isFinite(st._evalAccum)) st._evalAccum = 0;
  if (!Number.isFinite(st._lastEvaluatedDay)) st._lastEvaluatedDay = 0;
  return st;
}

// ============================================================================
// 1. 动态威胁分演算引擎（财富 × 电力 × 多格巨构 × 修为 × 门人 × 噪声，开局 Day 1-3 温和保护）
// ============================================================================

function isMegastructureAlive(s) {
  if (!s || typeof s !== 'object' || s.destroyed === true) return false;
  if (s.hp !== undefined && !(typeof s.hp === 'number' && Number.isFinite(s.hp) && s.hp > 0)) return false;
  return true;
}

/**
 * 严格判定多格巨构是否已正式竣工启阵（P1-08 / P1-10）：
 * - 对规范 js/megastructures.js 实体（具 boolean commissioned），仅当 commissioned === true 且 hp > 0 为已竣工；
 *   严禁将尚在 Stage 3 施工中的 { stage: 3, commissioned: false } 误判为已竣工！
 * - 对无 commissioned 字段的旧版兼容测试夹具，仅接受 completed === true 或 active/completed/operational 状态。
 */
function isMegastructureCommissioned(s) {
  if (!isMegastructureAlive(s)) return false;
  if (typeof s.commissioned === 'boolean') return s.commissioned === true;
  return s.completed === true
    || s.status === 'active'
    || s.status === 'completed'
    || s.status === 'operational'
    || s.state === 'active'
    || s.state === 'completed';
}

/** 解析规范 megastructures.js 中心瓦片坐标（优先读取 anchorTx/anchorTy/width/height） */
function resolveMegastructureCenter(s) {
  const w = Number.isFinite(s.width) ? s.width : (Number.isFinite(s.w) ? s.w : 3);
  const h = Number.isFinite(s.height) ? s.height : (Number.isFinite(s.h) ? s.h : 3);
  const cx = Number.isFinite(s.anchorTx)
    ? s.anchorTx + Math.floor(w / 2)
    : (Number.isFinite(s.centerTx)
      ? s.centerTx
      : (Number.isFinite(s.tx)
        ? s.tx + Math.floor(w / 2)
        : (Number.isFinite(s.originTx)
          ? s.originTx + Math.floor(w / 2)
          : (Number.isFinite(s.x) ? s.x : null))));
  const cy = Number.isFinite(s.anchorTy)
    ? s.anchorTy + Math.floor(h / 2)
    : (Number.isFinite(s.centerTy)
      ? s.centerTy
      : (Number.isFinite(s.ty)
        ? s.ty + Math.floor(h / 2)
        : (Number.isFinite(s.originTy)
          ? s.originTy + Math.floor(h / 2)
          : (Number.isFinite(s.y) ? s.y : null))));
  if (cx === null || cy === null) return null;
  return { tx: Math.floor(cx), ty: Math.floor(cy) };
}

function countMegastructures(game) {
  let completed = 0;
  let inProgress = 0;
  const seen = new Set();

  const megaRoot = game?.megastructures;
  const list = Array.isArray(megaRoot)
    ? megaRoot
    : (Array.isArray(megaRoot?.structures)
      ? megaRoot.structures
      : (Array.isArray(megaRoot?.list)
        ? megaRoot.list
        : (Array.isArray(megaRoot?.items) ? megaRoot.items : [])));

  for (const s of list) {
    if (!isMegastructureAlive(s)) continue;
    const kind = s.kind || s.type || s.defId || s.buildingId || 'mega';
    const rawId = (typeof s.id === 'string' && s.id && s.id !== kind) ? s.id : null;
    const key = rawId || s.uid || s.instanceId || s.structureId || `${kind}_${s.anchorTx ?? s.tx ?? 0}_${s.anchorTy ?? s.ty ?? 0}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (isMegastructureCommissioned(s)) {
      completed++;
    } else {
      inProgress++;
    }
  }
  return { completed, inProgress };
}

function findCompletedRailcannons(game) {
  const cannons = [];
  const seen = new Set();

  // P1-08：严拒无主结构记录的孤儿 orbital_railcannon 地块（structure 必须为规范 megastructures.js 活态结构对象！）
  const pushCannon = (id, tx, ty, structure) => {
    if (!structure || typeof structure !== 'object') return;
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return;
    const ix = Math.floor(tx);
    const iy = Math.floor(ty);
    const key = id ? `id:${id}` : `pos:${Math.round(ix / 3)},${Math.round(iy / 3)}`;
    if (seen.has(key)) return;
    seen.add(key);
    cannons.push({
      id: id || `railcannon_${ix}_${iy}`,
      tx: ix,
      ty: iy,
      x: ix * TILE_SIZE + 16,
      y: iy * TILE_SIZE + 16,
      structure,
    });
  };

  const megaRoot = game?.megastructures;
  const list = Array.isArray(megaRoot)
    ? megaRoot
    : (Array.isArray(megaRoot?.structures)
      ? megaRoot.structures
      : (Array.isArray(megaRoot?.list)
        ? megaRoot.list
        : (Array.isArray(megaRoot?.items) ? megaRoot.items : [])));

  for (const s of list) {
    if (!isMegastructureAlive(s)) continue;
    if (s.kind !== 'orbital_railcannon') continue;
    if (s.commissioned !== true) continue;
    const center = resolveMegastructureCenter(s);
    if (!center) continue;
    const uniqueId = (typeof s.id === 'string' && s.id && s.id !== 'orbital_railcannon')
      ? s.id
      : (s.uid || s.instanceId || s.structureId || null);
    pushCannon(uniqueId, center.tx, center.ty, s);
  }
  return cannons;
}

function getTierForThreat(score) {
  let chosen = THREAT_TIERS[0];
  for (const t of THREAT_TIERS) {
    if (score >= t.min) chosen = t;
  }
  return chosen;
}

function isNewcomerGraceActive(game) {
  if (!game) return true;
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const customGrace = Number(game.openingConfig?.graceDays);
  const graceDays = Number.isFinite(customGrace) && customGrace >= 0 ? customGrace : 3;
  if (day <= graceDays) return true;
  if (game.tutorialDone === false && (Number(game.tutorialStep) || 0) < 2) return true;
  return false;
}

/** 计算当前宗门威胁分、解锁袭击战术、活跃袭击/天外事件与天机总览 */
export function getThreatSummary(game) {
  const st = ensureRaidDirectorState(game);
  if (!game) {
    return {
      score: 0,
      tier: 'peaceful',
      tierLabel: THREAT_TIERS[0].label,
      tierColor: THREAT_TIERS[0].color,
      graceActive: true,
      breakdown: { wealth: 0, power: 0, megastructures: 0, cultivation: 0, days: 0, noise: 0 },
      unlockedTactics: [],
      nextRaidDay: 5,
      nextRaidEtaDays: 4,
      activeRaid: null,
      activeOffworldEvent: null,
      completedActs: [],
      nextOffworldAct: OFFWORLD_ACT_IDS[0],
      totalRaidsTriggered: 0,
      totalRaidsDefeated: 0,
      noiseHeat: 0,
    };
  }

  const inv = game.inv || {};
  const credits = Math.max(0, Number(inv.credits) || 0);
  const highMats = (Math.max(0, Number(inv.iron) || 0) * 1.2)
    + (Math.max(0, Number(inv.spirit_stone) || 0) * 3.5)
    + (Math.max(0, Number(inv.chip) || 0) * 6)
    + (Math.max(0, Number(inv.mech_core) || 0) * 28)
    + (Math.max(0, Number(inv.void_crystal) || 0) * 32)
    + (Math.max(0, Number(inv.resonance_core) || 0) * 18);
  const wealth = Math.round(Math.min(340, credits * 0.09 + highMats * 0.35));

  const powerGen = Math.max(0, Number(game.power?.gen) || 0);
  const buildingCount = game.worlds?.surface?._buildingCoords?.size || 0;
  const power = Math.round(Math.min(280, powerGen * 0.85 + buildingCount * 2.2));

  const mega = countMegastructures(game);
  const megastructures = Math.round(Math.min(480, mega.completed * 140 + mega.inProgress * 40));

  const realm = Math.max(0, Math.floor(Number(game.player?.realm) || 0));
  const era = Math.max(0, Math.floor(Number(game.era) || 0));
  const livingDisciples = (game.disciples || []).filter(
    (d) => d && !d.dead && !d._isAllyReinforcement && !d.isAllyReinforcement && Number(d.hp) > 0
  );
  const avgLvl = livingDisciples.length > 0
    ? livingDisciples.reduce((a, d) => a + Math.max(1, Number(d.level) || 1), 0) / livingDisciples.length
    : 1;
  const hasVehicle = !!(game.vehicles?.groundRig?.parts?.length > 0 || game.vehicles?.ground?.parts?.length > 0);
  const hasOrbitalShip = !!(game.vehicles?.orbitalShip?.modules?.length > 0 || game.vehicles?.orbitalShip?.parts?.length > 0);
  const cultivation = Math.round(Math.min(420, realm * 28 + era * 42 + livingDisciples.length * 14 + avgLvl * 6 + (hasVehicle ? 35 : 0) + (hasOrbitalShip ? 95 : 0)));

  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const days = Math.round(Math.min(200, Math.max(0, day - 1) * 7.5));
  const noise = Math.round(Math.min(120, Math.max(Number(game.noiseLevel) || 0, st.noiseHeat || 0) * 0.8));

  const stMult = Number(game.openingConfig?.threatMult);
  const effectiveThreatMult = (Number.isFinite(stMult) && stMult > 0) ? stMult : 1.0;
  const rawScore = Math.round((wealth + power + megastructures + cultivation + days + noise) * effectiveThreatMult);
  const graceActive = isNewcomerGraceActive(game);
  const score = Math.round(graceActive ? Math.min(120, rawScore * 0.25) : rawScore);
  const tierDef = getTierForThreat(score);

  st.threatScore = score;
  st.threatTier = tierDef.id;

  const unlockedTactics = graceActive
    ? []
    : RAID_TACTIC_IDS.filter((id) => score >= RAID_TACTICS[id].minThreat);

  const nextOffworldAct = OFFWORLD_ACT_IDS.find((a) => !st.completedActs.includes(a)) || null;
  const nextRaidEtaDays = Math.max(0, (st.nextRaidDay || day + 2) - day);

  return {
    score,
    rawScore,
    tier: tierDef.id,
    tierLabel: tierDef.label,
    tierColor: tierDef.color,
    graceActive,
    breakdown: { wealth, power, megastructures, cultivation, days, noise },
    unlockedTactics,
    nextRaidDay: st.nextRaidDay,
    nextRaidEtaDays,
    activeRaid: st.activeRaid,
    activeOffworldEvent: st.activeOffworld,
    completedActs: [...st.completedActs],
    nextOffworldAct,
    totalRaidsTriggered: st.totalRaidsTriggered,
    totalRaidsDefeated: st.totalRaidsDefeated,
    noiseHeat: Number((st.noiseHeat || 0).toFixed(1)),
  };
}

// ============================================================================
// 2. 五种动态基地袭击战术引擎
// ============================================================================

function findSafeHostileSpawn(world, originPx, targetPx, reachPx, minDistance = 240, maxDistance = 680) {
  if (!world || typeof WorldMod.findReachableSpawn !== 'function') return null;
  const pt = WorldMod.findReachableSpawn(world, {
    origin: originPx,
    target: targetPx,
    reachTarget: reachPx,
    unit: 'px',
    minDistance,
    maxDistance,
    clearanceRadius: 0,
    avoidRock: true,
    isHostile: true,
  });
  return (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) ? pt : null;
}

function pickEnemyPoolForTactic(tactic, era) {
  const candidates = {
    pass_assault: ['raider', 'shield_sentinel', 'runner_zombie', 'zombie'],
    sapper_breach: ['cave_golem', 'shield_sentinel', 'raider', 'volatile_golem'],
    drop_pod: ['shadow_splitter', 'raider', 'runner_zombie', 'qi_leech_priest'],
    artillery_siege: ['raider', 'shield_sentinel', 'cave_golem'],
    noise_horde: ['runner_zombie', 'zombie', 'shadow_splitter', 'raider'],
  }[tactic] || ['raider', 'zombie'];
  const valid = candidates.filter((k) => !!ENEMY_TYPES[k]);
  if (era >= 3 && ENEMY_TYPES.void_walker && (tactic === 'drop_pod' || tactic === 'artillery_siege')) {
    valid.push('void_walker');
  }
  return valid.length > 0 ? valid : ['raider', 'zombie'];
}

function despawnRaidEnemies(game, tag) {
  if (!tag || !Array.isArray(game?.enemies?.surface)) return 0;
  const before = game.enemies.surface.length;
  game.enemies.surface = game.enemies.surface.filter(
    (e) => !(e && (e.waveTag === tag || e._raidTag === tag || e.raidId === tag))
  );
  return before - game.enemies.surface.length;
}

function isEnemyOfRaid(e, raid) {
  if (!e || !raid || !raid.id) return false;
  return e.raidId === raid.id || e._raidTag === raid.id || e.waveTag === raid.id;
}

function chooseAutoRaidTactic(game, summary) {
  const st = ensureRaidDirectorState(game);
  const pool = summary.unlockedTactics.length > 0 ? [...summary.unlockedTactics] : ['pass_assault'];
  // 若近期声波热浪极高，优先触发声波引潮
  if ((st.noiseHeat || 0) >= 85 && pool.includes('noise_horde')) return 'noise_horde';
  // 避免连续两次完全同战术，提供丰富战术变化
  const filtered = pool.length > 1 ? pool.filter((t) => t !== st.lastRaidTactic) : pool;
  return filtered[Math.floor(Math.random() * filtered.length)] || pool[0];
}

/**
 * 触发 5 种动态基地袭击战术之一：
 * 'pass_assault' | 'sapper_breach' | 'drop_pod' | 'artillery_siege' | 'noise_horde' | 'auto'
 */
export function triggerRaid(game, tactic = 'auto', opts = {}) {
  if (!game) return { ok: false, reason: 'invalid_game' };
  const st = ensureRaidDirectorState(game);
  const world = game.worlds?.surface;
  if (!world || !Array.isArray(game.enemies?.surface)) {
    return { ok: false, reason: 'no_surface_world' };
  }
  if (st.activeRaid && st.activeRaid.status === 'active' && !opts.force) {
    return { ok: false, reason: 'raid_already_active', raid: st.activeRaid };
  }
  if (!opts.force && game.passSiege?.activeSiege) return { ok: false, reason: 'pass_siege_active' };
  if (!opts.force && st.activeOffworld) return { ok: false, reason: 'offworld_event_active' };
  if (!opts.force && isRegrouping(game)) return { ok: false, reason: 'regrouping' };
  if (!opts.force && (game.isBloodMoon || game.bloodMoonWave?.active || game.bloodMoonWarning > 0)) {
    return { ok: false, reason: 'blood_moon_active' };
  }

  const summary = getThreatSummary(game);
  if (!opts.force && summary.graceActive) {
    return { ok: false, reason: 'newcomer_grace_active' };
  }

  const chosenTactic = (typeof tactic === 'string' && VALID_RAID_TACTIC_SET.has(tactic))
    ? tactic
    : chooseAutoRaidTactic(game, summary);
  const tDef = RAID_TACTICS[chosenTactic];
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const era = Math.max(0, Math.floor(Number(game.era) || 0));
  const threatMult = clamp(1 + (summary.score - 150) / 900, 0.9, 2.2);
  const scale = Number((1 + era * 0.14 + (threatMult - 1) * 0.35).toFixed(2));
  const sectCenter = getSectCenterPx(game);
  const raidId = `raid_${chosenTactic}_d${day}_${_raidSeq++}`;

  // 若强启覆盖旧袭击，先清退旧袭击残留敌军防孤儿化
  if (st.activeRaid && opts.force) {
    despawnRaidEnemies(game, st.activeRaid.id);
    st.activeRaid = null;
  }

  unlockKeySafe(game, 'raid_director');

  // ── 战术 1：pass_assault（四关正面强攻）──
  if (chosenTactic === 'pass_assault') {
    const passId = (typeof opts.passId === 'string' && PASS_IDS.includes(opts.passId))
      ? opts.passId
      : PASS_IDS[Math.floor(Math.random() * PASS_IDS.length)];

    // 若当前无活跃关隘攻防，直接委托 PassSiege 启动完整四阶段（侦察→示警→列阵→攻关）！
    if (!opts.standalone && !game.passSiege?.activeSiege && typeof PassSiegeMod.triggerPassSiege === 'function') {
      const psRes = PassSiegeMod.triggerPassSiege(game, passId, {
        immediateAssault: false,
        enemyCount: clamp(opts.enemyCount || Math.round(5 + era * 1.3), 4, 12),
      });
      if (psRes?.ok && psRes.siege) {
        st.lastRaidDay = day;
        st.lastRaidTactic = chosenTactic;
        st.nextRaidDay = day + clamp(4 - Math.floor(era / 2), 2, 4);
        st.totalRaidsTriggered++;
        const raid = {
          id: raidId,
          tactic: chosenTactic,
          name: tDef.name,
          status: 'active',
          day,
          elapsed: 0,
          delegatedPassSiegeTag: psRes.siege.tag,
          passId,
          spawnedCount: psRes.siege.desiredCount,
          remaining: psRes.siege.desiredCount,
          kills: 0,
          dropPods: [],
          artilleryIds: [],
          artilleryTimer: 0,
          sapperDigTimer: 0,
        };
        st.activeRaid = raid;
        return { ok: true, tactic: chosenTactic, raid, passSiege: psRes.siege };
      }
    }

    // 兜底：若关隘已有战事/修缮中，则在可达外围发起侧翼强攻波
    const desired = clamp(opts.enemyCount || Math.round(5 + era * 1.2), 3, 10);
    const pool = pickEnemyPoolForTactic(chosenTactic, era);
    let spawned = 0;
    const baseAng = Math.random() * Math.PI * 2;
    for (let i = 0; i < desired; i++) {
      const ang = baseAng + (i - desired / 2) * 0.22;
      const pref = { x: sectCenter.x + Math.cos(ang) * 480, y: sectCenter.y + Math.sin(ang) * 480 };
      const pt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 260, 680);
      if (!pt) continue;
      const en = createEnemy(pool[i % pool.length], pt.x, pt.y, scale);
      en.aggro = true;
      en.raidId = raidId;
      en._raidTag = raidId;
      en.waveTag = raidId;
      en.aiRole = 'assault';
      game.enemies.surface.push(en);
      spawned++;
    }
    if (spawned === 0) return { ok: false, reason: 'no_reachable_spawn' };
    const raid = {
      id: raidId, tactic: chosenTactic, name: tDef.name, status: 'active', day, elapsed: 0,
      delegatedPassSiegeTag: null, passId, spawnedCount: spawned, remaining: spawned, kills: 0,
      dropPods: [], artilleryIds: [], artilleryTimer: 0, sapperDigTimer: 0,
    };
    st.activeRaid = raid;
    st.lastRaidDay = day;
    st.lastRaidTactic = chosenTactic;
    st.nextRaidDay = day + clamp(4 - Math.floor(era / 2), 2, 4);
    st.totalRaidsTriggered++;
    game.audio?.play?.('warn');
    game.toast?.(`【天机预警】${tDef.name}！${spawned} 名精锐敌军直扑山门！`, 'warn');
    game.addLog?.(`天机军情：${tDef.name}爆发，${spawned} 名敌军自外围强攻宗门！`, 'warn');
    return { ok: true, tactic: chosenTactic, raid };
  }

  // ── 战术 2：sapper_breach（工兵凿岩掘进）──
  if (chosenTactic === 'sapper_breach') {
    const desired = clamp(opts.enemyCount || Math.round(4 + era * 1.1), 3, 9);
    const pool = pickEnemyPoolForTactic(chosenTactic, era);
    const baseAng = Math.random() * Math.PI * 2;
    let spawned = 0;
    for (let i = 0; i < desired; i++) {
      const ang = baseAng + (i - desired / 2) * 0.16;
      const pref = { x: sectCenter.x + Math.cos(ang) * 440, y: sectCenter.y + Math.sin(ang) * 440 };
      const pt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 220, 640);
      if (!pt) continue;
      const en = createEnemy(pool[i % pool.length], pt.x, pt.y, scale * 1.08);
      en.aggro = true;
      en.raidId = raidId;
      en._raidTag = raidId;
      en.waveTag = raidId;
      en.aiRole = 'sapper';
      en.sapperCanDig = true;
      en.wallDmgMult = 2.4;
      if (i < 2) en.name = `破岩工兵·${en.name || '先锋'}`;
      game.enemies.surface.push(en);
      spawned++;
    }
    if (spawned === 0) return { ok: false, reason: 'no_reachable_spawn' };
    const raid = {
      id: raidId, tactic: chosenTactic, name: tDef.name, status: 'active', day, elapsed: 0,
      delegatedPassSiegeTag: null, spawnedCount: spawned, remaining: spawned, kills: 0,
      dropPods: [], artilleryIds: [], artilleryTimer: 0, sapperDigTimer: 0,
    };
    st.activeRaid = raid;
    st.lastRaidDay = day;
    st.lastRaidTactic = chosenTactic;
    st.nextRaidDay = day + clamp(4 - Math.floor(era / 2), 2, 4);
    st.totalRaidsTriggered++;
    game.audio?.play?.('warn');
    game.toast?.(`【天机预警】敌方【工兵凿岩掘进】！${spawned} 名破岩工兵正绕开山隘凿山攻城！`, 'warn');
    game.addLog?.(`天机军情：${spawned} 名敌军破岩工兵携震山钻锤袭来，能强行凿穿山脉岩壁与城墙，请速派兵截杀！`, 'warn');
    return { ok: true, tactic: chosenTactic, raid };
  }

  // ── 战术 3：drop_pod（空降/御剑腹地突袭，带 4s 地面预警圈！）──
  if (chosenTactic === 'drop_pod') {
    const podCount = clamp(opts.podCount || (2 + Math.floor(era / 2)), 2, 4);
    const pool = pickEnemyPoolForTactic(chosenTactic, era);
    const dropPods = [];
    for (let i = 0; i < podCount; i++) {
      const ang = (i / podCount) * Math.PI * 2 + Math.random() * 0.7;
      const dist = 128 + Math.random() * 140;
      const pref = { x: sectCenter.x + Math.cos(ang) * dist, y: sectCenter.y + Math.sin(ang) * dist };
      const pt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 96, 320);
      if (!pt) continue;
      const tx = Math.floor(pt.x / TILE_SIZE);
      const ty = Math.floor(pt.y / TILE_SIZE);
      const enemiesPerPod = 2;
      const enemyKinds = [];
      for (let k = 0; k < enemiesPerPod; k++) {
        enemyKinds.push(pool[(i + k) % pool.length]);
      }
      const pod = {
        id: `${raidId}_pod_${i + 1}`,
        x: pt.x,
        y: pt.y,
        tx,
        ty,
        radius: 52,
        timer: 4.0,
        maxTimer: 4.0,
        landed: false,
        intercepted: false,
        enemyKinds,
        scale,
      };
      dropPods.push(pod);
      if (Array.isArray(game.telegraphs)) {
        game.telegraphs.push({
          type: 'circle',
          x: pt.x,
          y: pt.y,
          radius: 52,
          timer: 4.0,
          maxTimer: 4.0,
          color: '#f43f5e',
          label: '空降突袭',
          _raidPodId: pod.id,
        });
      }
    }
    if (dropPods.length === 0) return { ok: false, reason: 'no_reachable_spawn' };
    const totalExpected = dropPods.reduce((acc, p) => acc + p.enemyKinds.length, 0);
    const raid = {
      id: raidId, tactic: chosenTactic, name: tDef.name, status: 'active', day, elapsed: 0,
      delegatedPassSiegeTag: null, spawnedCount: 0, expectedCount: totalExpected, remaining: totalExpected, kills: 0,
      dropPods, artilleryIds: [], artilleryTimer: 0, sapperDigTimer: 0,
    };
    st.activeRaid = raid;
    st.lastRaidDay = day;
    st.lastRaidTactic = chosenTactic;
    st.nextRaidDay = day + clamp(4 - Math.floor(era / 2), 2, 4);
    st.totalRaidsTriggered++;
    game.audio?.play?.('warn');
    game.toast?.(`【天机警报】${dropPods.length} 枚敌军空降突袭舱锁定宗门腹地（4 秒后坠落，速撤离红圈）！`, 'warn');
    game.addLog?.(`天机军情：敌军发动【天穹空降突袭】，${dropPods.length} 处腹地出现 4 秒空降预警圈！`, 'warn');
    return { ok: true, tactic: chosenTactic, raid };
  }

  // ── 战术 4：artillery_siege（外围灵炮阵地，周期炮击逼迫出城强拆！）──
  if (chosenTactic === 'artillery_siege') {
    const batteryCount = clamp(opts.batteryCount || (era >= 4 ? 2 : 1), 1, 2);
    const guardPool = pickEnemyPoolForTactic(chosenTactic, era);
    const baseAng = Math.random() * Math.PI * 2;
    const artilleryIds = [];
    let spawned = 0;

    for (let bIdx = 0; bIdx < batteryCount; bIdx++) {
      const ang = baseAng + bIdx * 0.65;
      const pref = { x: sectCenter.x + Math.cos(ang) * 520, y: sectCenter.y + Math.sin(ang) * 520 };
      const pt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 340, 700);
      if (!pt) continue;
      const artKind = ENEMY_TYPES.cave_golem ? 'cave_golem' : (guardPool[0] || 'raider');
      const art = createEnemy(artKind, pt.x, pt.y, scale * 1.35);
      art.name = batteryCount > 1 ? `敌军灵炮阵地 #${bIdx + 1}` : '敌军灵能重炮阵地';
      art.maxHp = Math.max(art.maxHp || 320, Math.round(420 * scale));
      art.hp = art.maxHp;
      art.speed = Math.min(art.speed || 20, 12);
      art.aggro = true;
      art.raidId = raidId;
      art._raidTag = raidId;
      art.waveTag = raidId;
      art.aiRole = 'artillery';
      art.isArtillery = true;
      art.artilleryRange = 980;
      game.enemies.surface.push(art);
      artilleryIds.push(art.id);
      spawned++;

      // 每座灵炮阵地配 2 名护炮精锐
      for (let gIdx = 0; gIdx < 2; gIdx++) {
        const gPref = { x: pt.x + (gIdx === 0 ? -42 : 42), y: pt.y + 24 };
        const gpt = findSafeHostileSpawn(world, pt, gPref, sectCenter, 0, 128);
        if (!gpt) continue;
        const guard = createEnemy(guardPool[(bIdx + gIdx) % guardPool.length], gpt.x, gpt.y, scale);
        guard.aggro = true;
        guard.raidId = raidId;
        guard._raidTag = raidId;
        guard.waveTag = raidId;
        guard.aiRole = 'artillery_guard';
        game.enemies.surface.push(guard);
        spawned++;
      }
    }

    if (artilleryIds.length === 0) return { ok: false, reason: 'no_reachable_spawn' };
    const raid = {
      id: raidId, tactic: chosenTactic, name: tDef.name, status: 'active', day, elapsed: 0,
      delegatedPassSiegeTag: null, spawnedCount: spawned, remaining: spawned, kills: 0,
      dropPods: [], artilleryIds, artilleryTimer: 4.5, sapperDigTimer: 0,
    };
    st.activeRaid = raid;
    st.lastRaidDay = day;
    st.lastRaidTactic = chosenTactic;
    st.nextRaidDay = day + clamp(4 - Math.floor(era / 2), 2, 4);
    st.totalRaidsTriggered++;
    game.audio?.play?.('warn');
    game.toast?.(`【天机警报】敌军在谷外架设 ${artilleryIds.length} 座【外围灵炮阵地】！请速率军或驾战车出城强拆！`, 'warn');
    game.addLog?.(`天机军情：敌军【外围灵炮阵地】已展开炮击校准，每 7.5 秒轰击城防设施，须主动出击摧毁炮阵！`, 'warn');
    return { ok: true, tactic: chosenTactic, raid };
  }

  // ── 战术 5：noise_horde（声波引潮围猎）──
  const origin = (Number.isFinite(opts.originX) && Number.isFinite(opts.originY))
    ? { x: opts.originX, y: opts.originY }
    : (st.lastNoiseOrigin && Number.isFinite(st.lastNoiseOrigin.x) && Number.isFinite(st.lastNoiseOrigin.y)
      ? st.lastNoiseOrigin
      : sectCenter);
  const desired = clamp(opts.enemyCount || Math.round(6 + era * 1.4), 4, 12);
  const pool = pickEnemyPoolForTactic('noise_horde', era);
  let spawned = 0;
  for (let i = 0; i < desired; i++) {
    const ang = (i / desired) * Math.PI * 2 + Math.random() * 0.4;
    const pref = { x: origin.x + Math.cos(ang) * 440, y: origin.y + Math.sin(ang) * 440 };
    const pt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 220, 660);
    if (!pt) continue;
    const en = createEnemy(pool[i % pool.length], pt.x, pt.y, scale * 0.96);
    en.aggro = true;
    en.raidId = raidId;
    en._raidTag = raidId;
    en.waveTag = raidId;
    en.aiRole = 'noise_hunter';
    en.noiseTargetX = origin.x;
    en.noiseTargetY = origin.y;
    game.enemies.surface.push(en);
    spawned++;
  }
  if (spawned === 0) return { ok: false, reason: 'no_reachable_spawn' };
  const raid = {
    id: raidId, tactic: 'noise_horde', name: tDef.name, status: 'active', day, elapsed: 0,
    delegatedPassSiegeTag: null, spawnedCount: spawned, remaining: spawned, kills: 0,
    dropPods: [], artilleryIds: [], artilleryTimer: 0, sapperDigTimer: 0,
    noiseOrigin: { x: Math.round(origin.x), y: Math.round(origin.y) },
  };
  st.activeRaid = raid;
  st.noiseHeat = Math.max(0, (st.noiseHeat || 0) - 65);
  st.lastRaidDay = day;
  st.lastRaidTactic = 'noise_horde';
  st.nextRaidDay = day + clamp(4 - Math.floor(era / 2), 2, 4);
  st.totalRaidsTriggered++;
  game.audio?.play?.('warn');
  game.toast?.(`【声波引潮】巨响惊动四方尸群与劫修，${spawned} 名敌人正循声扑来！`, 'warn');
  game.addLog?.(`天机军情：剧烈声波触发【声波引潮围猎】，${spawned} 名敌军从四面直扑震源！`, 'warn');
  return { ok: true, tactic: 'noise_horde', raid };
}

/** 接收来自 scavengeMod / entities 的真实声波扩散事件，积累 noiseHeat 并在过载时自动触发声波引潮 */
export function notifySoundWave(game, x, y, radius = 160, source = 'gunshot') {
  if (!game || !Number.isFinite(radius) || radius <= 0) return { triggered: false, noiseHeat: 0 };
  const st = ensureRaidDirectorState(game);
  const heatGain = clamp(radius * 0.14, 2, 42);
  st.noiseHeat = clamp((st.noiseHeat || 0) + heatGain, 0, 140);
  if (Number.isFinite(x) && Number.isFinite(y)) {
    st.lastNoiseOrigin = { x: Math.round(x), y: Math.round(y), source: String(source || 'sound').slice(0, 24) };
  }
  st.lastNoiseAt = Number(game.elapsed || 0);

  if (
    st.noiseHeat >= 100
    && !st.activeRaid
    && !isNewcomerGraceActive(game)
    && isSurfaceSimulationActive(game)
    && !game.isBloodMoon
    && !game.bloodMoonWave?.active
  ) {
    const res = triggerRaid(game, 'noise_horde', { originX: x, originY: y });
    return { triggered: !!res.ok, noiseHeat: st.noiseHeat, raid: res.raid || null };
  }
  return { triggered: false, noiseHeat: st.noiseHeat };
}

/** 手动或自动结算当前活跃天机袭击（'victory' | 'timeout' | 'cancelled'） */
export function resolveActiveRaid(game, outcome = 'victory') {
  const st = ensureRaidDirectorState(game);
  const raid = st.activeRaid;
  if (!raid || raid.status !== 'active') return { ok: false, reason: 'no_active_raid' };

  raid.status = 'resolved';
  raid.outcome = outcome;

  if (outcome === 'victory') {
    st.totalRaidsDefeated = (st.totalRaidsDefeated || 0) + 1;
    const era = Math.max(0, Math.floor(Number(game.era) || 0));
    const bonusMult = raid.tactic === 'artillery_siege' ? 1.45 : (raid.tactic === 'drop_pod' ? 1.3 : 1.1);
    const credits = Math.round((85 + era * 32) * bonusMult);
    const sci = Math.round((30 + era * 14) * bonusMult);
    game.addItem?.('credits', credits);
    game.addItem?.('science', sci);
    if (raid.tactic === 'artillery_siege' || raid.tactic === 'drop_pod') {
      game.addItem?.('scrap', 6 + era * 2, {campDelivery:true});
      game.addItem?.('chip', 1 + Math.floor(era / 2), {campDelivery:true});
    }
    if (!game.stats) game.stats = {};
    game.stats.raidsDefeated = (game.stats.raidsDefeated || 0) + 1;
    appendDirectorChronicle(game, `全宗迎战【${raid.name}】并成功击退来敌，缴获 +${credits} 灵币、+${sci} 科研！`, 'battle', {
      icon: RAID_TACTICS[raid.tactic]?.icon || '战',
      title: `破敌 · ${raid.name}`,
      outcome: `+${credits}灵币`,
    });
    game.audio?.play?.('gong');
    game.toast?.(`【${raid.name}】来敌已溃！缴获 +${credits} 灵币、+${sci} 科研！`, 'good');
    game.addLog?.(`天机捷报：成功化解【${raid.name}】，缴获 +${credits} 灵币、+${sci} 科研！`, 'gold');
  } else {
    // 超时或取消：直接清除未战死的袭击敌军，绝不置 hp=0 掉战利品！
    despawnRaidEnemies(game, raid.id);
    if (outcome === 'timeout') {
      game.addLog?.(`敌军【${raid.name}】攻势耗尽，残部自行撤离战区。`, 'good');
    }
  }

  st.activeRaid = null;
  return { ok: true, outcome, tactic: raid.tactic };
}

// ============================================================================
// 3. 三幕「天外事件升维链」（异星侦察器 → 高轨侦察阵 → 星海先遣舰临凡）
// ============================================================================

function findFirstBionicItemId() {
  const preferred = [
    'bionic_night_vision_eye',
    'bionic_night_vision',
    'night_vision_eye',
    'bionic_exo_tendon',
    'exo_tendon',
    'bionic_em_deflector',
    'bionic_shield',
    'bionic_stealth_muffler',
    'bionic_neural_overclock',
    'bionic_dantian_microcell',
    'bionic_nano_hemostat',
    'bionic_portable_furnace',
  ];
  for (const id of preferred) {
    if (ITEMS && Object.prototype.hasOwnProperty.call(ITEMS, id)) return id;
  }
  for (const key of Object.keys(ITEMS || {})) {
    if (/^(bionic_|implant_|cyber_implant_)/.test(key)) return key;
  }
  return null;
}

function findFirstOrbitalModuleItemId() {
  const preferred = [
    'ship_hull_module',
    'orbital_hull_module',
    'rocket_payload_module',
    'ship_bridge_module',
    'ship_reactor_module',
  ];
  for (const id of preferred) {
    if (ITEMS && Object.prototype.hasOwnProperty.call(ITEMS, id)) return id;
  }
  for (const key of Object.keys(ITEMS || {})) {
    if (/^(ship_|orbital_module_|rocket_)/.test(key)) return key;
  }
  return null;
}

/** 触发三幕「天外事件升维链」（传 'next' 按序推进，或传具体幕 ID） */
export function triggerOffworldEvent(game, actId = 'next', opts = {}) {
  if (game && !hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  if (!game) return { ok: false, reason: 'invalid_game' };
  const st = ensureRaidDirectorState(game);
  const world = game.worlds?.surface;
  if (!world || !Array.isArray(game.enemies?.surface)) {
    return { ok: false, reason: 'no_surface_world' };
  }

  let targetAct = actId;
  if (actId === 'next' || !actId) {
    targetAct = OFFWORLD_ACT_IDS.find((id) => !st.completedActs.includes(id)) || null;
    if (!targetAct) return { ok: false, reason: 'all_acts_completed', completedActs: [...st.completedActs] };
  }
  if (!VALID_OFFWORLD_ACT_SET.has(targetAct)) {
    return { ok: false, reason: 'invalid_act_id' };
  }
  if (st.completedActs.includes(targetAct) && !opts.force) {
    return { ok: false, alreadyCompleted: true, actId: targetAct };
  }
  if (st.activeOffworld && st.activeOffworld.status === 'active' && !opts.force) {
    return { ok: false, reason: 'offworld_event_active', activeOffworld: st.activeOffworld };
  }
  // 顺序依赖校验（非 force 模式下需先完成前序幕）
  const actIdx = OFFWORLD_ACT_IDS.indexOf(targetAct);
  if (!opts.force && actIdx > 0) {
    const prevAct = OFFWORLD_ACT_IDS[actIdx - 1];
    if (!st.completedActs.includes(prevAct)) {
      return { ok: false, reason: 'prerequisite_act_incomplete', requiredAct: prevAct };
    }
  }

  // 若强制开启新幕，先清理旧幕残留实体
  if (st.activeOffworld && opts.force) {
    despawnRaidEnemies(game, st.activeOffworld.tag);
    st.activeOffworld = null;
  }

  unlockKeySafe(game, 'offworld_events');
  unlockKeySafe(game, 'raid_director');

  const actDef = OFFWORLD_ACTS[targetAct];
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const era = Math.max(0, Math.floor(Number(game.era) || 0));
  const sectCenter = getSectCenterPx(game);
  const tag = `offworld_${targetAct}_d${day}_${_raidSeq++}`;

  // ── 第一幕：天外异星侦察器坠落山脉 ──
  if (targetAct === 'act1_alien_probe') {
    const ang = Math.random() * Math.PI * 2;
    const pref = { x: sectCenter.x + Math.cos(ang) * 704, y: sectCenter.y + Math.sin(ang) * 704 };
    const sitePt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 18 * TILE_SIZE, 27 * TILE_SIZE);
    if (!sitePt) return { ok: false, reason: 'no_reachable_spawn' };

    const sentinelKinds = ['shield_sentinel', 'cave_golem', 'shadow_splitter', 'raider'].filter((k) => !!ENEMY_TYPES[k]);
    const scale = 1.15 + era * 0.14;
    let spawned = 0;
    for (let i = 0; i < 4; i++) {
      const spPref = {
        x: sitePt.x + Math.cos((i / 4) * Math.PI * 2) * 56,
        y: sitePt.y + Math.sin((i / 4) * Math.PI * 2) * 56,
      };
      const pt = findSafeHostileSpawn(world, sitePt, spPref, sectCenter, 0, 140) || sitePt;
      const en = createEnemy(sentinelKinds[i % sentinelKinds.length] || 'raider', pt.x, pt.y, scale);
      en.name = `天外侦察哨兵 #${i + 1}`;
      en.aggro = false;
      en.waveTag = tag;
      en._raidTag = tag;
      en._offworldAct = targetAct;
      en.isOffworldSentinel = true;
      game.enemies.surface.push(en);
      spawned++;
    }

    const ev = {
      actId: targetAct,
      tag,
      name: actDef.name,
      status: 'active',
      day,
      elapsed: 0,
      probeSite: {
        tx: Math.floor(sitePt.x / TILE_SIZE),
        ty: Math.floor(sitePt.y / TILE_SIZE),
        x: Math.round(sitePt.x),
        y: Math.round(sitePt.y),
      },
      spawnedCount: spawned,
      remaining: spawned,
      orbitalScout: null,
      vanguardFlagship: null,
      linkedOrbitalDescent: false,
    };
    st.activeOffworld = ev;
    game.audio?.play?.('drop_pod_boom');
    game.audio?.play?.('warn');
    game.toast?.(`【${actDef.name}】异星侦察器坠落外围山脊 (${ev.probeSite.tx},${ev.probeSite.ty})！击溃 4 名哨兵夺取首枚赛博义体！`, 'warn');
    game.addLog?.(`天外异象：${actDef.desc}（坠落坐标 ${ev.probeSite.tx},${ev.probeSite.ty}）`, 'gold');
    return { ok: true, actId: targetAct, event: ev };
  }

  // ── 第二幕：高轨侦察阵列掠空扫描 ──
  if (targetAct === 'act2_orbital_scout') {
    const ang = Math.random() * Math.PI * 2;
    const pref = { x: sectCenter.x + Math.cos(ang) * 380, y: sectCenter.y + Math.sin(ang) * 380 };
    const relayPt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 200, 620);
    const scale = 1.25 + era * 0.16;
    const relayKinds = ['shadow_splitter', 'shield_sentinel', 'qi_leech_priest', 'raider'].filter((k) => !!ENEMY_TYPES[k]);
    let spawned = 0;
    if (relayPt) {
      for (let i = 0; i < 3; i++) {
        const sp = findSafeHostileSpawn(world, relayPt, { x: relayPt.x + (i - 1) * 44, y: relayPt.y + 32 }, sectCenter, 0, 140) || relayPt;
        const en = createEnemy(relayKinds[i % relayKinds.length] || 'raider', sp.x, sp.y, scale);
        en.name = `高轨中继机兵 #${i + 1}`;
        en.aggro = true;
        en.waveTag = tag;
        en._raidTag = tag;
        en._offworldAct = targetAct;
        en.isOffworldSentinel = true;
        game.enemies.surface.push(en);
        spawned++;
      }
    }

    const ev = {
      actId: targetAct,
      tag,
      name: actDef.name,
      status: 'active',
      day,
      elapsed: 0,
      probeSite: relayPt ? { tx: Math.floor(relayPt.x / TILE_SIZE), ty: Math.floor(relayPt.y / TILE_SIZE), x: Math.round(relayPt.x), y: Math.round(relayPt.y) } : null,
      spawnedCount: spawned,
      remaining: spawned,
      orbitalScout: {
        hp: 600,
        maxHp: 600,
        shield: 200,
        maxShield: 200,
        orbitAngle: 0,
        orbitX: sectCenter.x,
        orbitY: sectCenter.y - 240,
        scanProgress: 0,
        railcannonCharge: 0,
        relayDisrupted: false,
      },
      vanguardFlagship: null,
      linkedOrbitalDescent: false,
    };
    st.activeOffworld = ev;
    unlockKeySafe(game, 'megastructures');
    game.audio?.play?.('orbital_charge');
    game.audio?.play?.('warn');
    game.toast?.(`【${actDef.name}】高轨异星侦察阵列掠空扫描！启动【九霄乾坤拒止巨炮】击落或摧毁地面中继机兵！`, 'warn');
    game.addLog?.(`天外异象：${actDef.desc}`, 'gold');
    return { ok: true, actId: targetAct, event: ev };
  }

  // ── 第三幕：星海先遣舰队临凡（触发 OrbitalDescent 移山填海决战！）──
  let linkedOrbitalDescent = false;
  const od = getOrbitalDescentMod(game);
  if (od) {
    const startFn = od.startOrbitalDescent || od.triggerOrbitalDescent || od.startDescent || od.triggerCosmicDescent || null;
    if (typeof startFn === 'function') {
      try {
        const odRes = startFn(game, {
          source: 'act3_starsea_vanguard',
          encounterTag: tag,
          tier: 'starsea_vanguard',
          force: !!opts.force,
        });
        if (odRes?.ok !== false) linkedOrbitalDescent = true;
      } catch (_) {}
    }
  }

  // 同时投放先遣地面突击群（严格经 findReachableSpawn 落位）
  const vanguardPool = ['void_walker', 'shadow_splitter', 'shield_sentinel', 'cave_golem', 'raider'].filter((k) => !!ENEMY_TYPES[k]);
  const scale = 1.4 + era * 0.18;
  let spawned = 0;
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const pref = { x: sectCenter.x + Math.cos(ang) * 420, y: sectCenter.y + Math.sin(ang) * 420 };
    const pt = findSafeHostileSpawn(world, sectCenter, pref, sectCenter, 220, 640);
    if (!pt) continue;
    const en = createEnemy(vanguardPool[i % vanguardPool.length] || 'raider', pt.x, pt.y, scale);
    en.name = `星海先遣突击体 #${i + 1}`;
    en.aggro = true;
    en.waveTag = tag;
    en._raidTag = tag;
    en._offworldAct = targetAct;
    en.isOffworldSentinel = true;
    game.enemies.surface.push(en);
    spawned++;
  }

  const ev = {
    actId: targetAct,
    tag,
    name: actDef.name,
    status: 'active',
    day,
    elapsed: 0,
    probeSite: null,
    spawnedCount: spawned,
    remaining: spawned,
    orbitalScout: null,
    vanguardFlagship: {
      hp: 1600,
      maxHp: 1600,
      shield: 600,
      maxShield: 600,
      railcannonCharge: 0,
      destroyed: false,
    },
    linkedOrbitalDescent,
  };
  st.activeOffworld = ev;
  unlockKeySafe(game, 'megastructures');
  unlockKeySafe(game, 'terraforming_edicts');
  try { game.audio?.setMood?.('cosmic_descent'); } catch (_) {}
  game.audio?.play?.('orbital_charge');
  game.toast?.(`【${actDef.name}】遮天星海先遣舰队临凡九州！击毁巨舰解锁【巡天母舰】轨道船坞！`, 'warn');
  game.addLog?.(`史诗天变：${actDef.desc}`, 'gold');
  return { ok: true, actId: targetAct, event: ev, linkedOrbitalDescent };
}

/**
 * 启动已竣工【九霄乾坤拒止巨炮】对高轨侦察阵列（第二幕）或星海先遣母舰（第三幕）开火（P1-08）：
 * 严格经唯一权威 Megastructures.fireOrbitalRailcannon 校验防御供电（gen > 0 且 >= 25%）与蓄能 charge >= 100，
 * 原子清零 charge = 0 并单次计入 totalShotsFired，彻底杜绝 0 电/0 充能连点白杀高轨目标！
 */
export function fireRailcannonAtScout(game, opts = {}) {
  if (!game) return { ok: false, reason: 'invalid_game' };
  const st = ensureRaidDirectorState(game);
  const ev = st.activeOffworld;
  if (!ev || ev.status !== 'active') return { ok: false, reason: 'no_active_offworld_event' };

  const target = ev.orbitalScout || ev.vanguardFlagship;
  if (!target) return { ok: false, reason: 'no_orbital_target' };

  const cannons = findCompletedRailcannons(game).filter((c) => c && c.structure && typeof c.structure === 'object');
  if (cannons.length === 0 && !opts.force) {
    const message = '尚未竣工【九霄乾坤拒止巨炮】！';
    if (!opts.silent) game.toast?.(message, 'warn');
    return { ok: false, reason: 'no_orbital_railcannon', message };
  }

  const rawDmg = Math.max(120, Math.round((opts.dmg || 280) * Math.max(1, cannons.length * 0.85)));
  const authMod = getRailcannonAuthMod(game);
  let firedMegaId = null;
  let firedViaAuth = false;

  if (!opts.force || cannons.length > 0) {
    // P1-08 唯一权威事务：强制经 Megastructures.fireOrbitalRailcannon 校验防御供电（gen > 0 且 >= 25%）与蓄能 >= 100，
    // 原子清零 charge = 0 并计次 +1，彻底杜绝孤儿炮格 / 0 电 / 0 充能绕过！
    if (typeof authMod?.fireOrbitalRailcannon !== 'function') {
      return { ok: false, reason: 'railcannon_auth_unavailable' };
    }
    const fireRes = authMod.fireOrbitalRailcannon(game, ev.actId, {
      damage: rawDmg,
      skipOrbitalApply: true,
      force: !!opts.force,
      silent: !!opts.silent,
    });
    if (!fireRes?.ok) {
      return {
        ok: false,
        reason: fireRes?.reason === 'no_railcannon' ? 'no_orbital_railcannon' : (fireRes?.reason || 'railcannon_not_ready'),
        charge: fireRes?.charge,
        maxCharge: fireRes?.maxCharge,
        message: fireRes?.message,
      };
    }
    firedMegaId = fireRes.megaId || null;
    firedViaAuth = true;
  }

  const shooter = (firedMegaId && cannons.find((c) => c.id === firedMegaId || c.structure?.id === firedMegaId))
    || cannons[0]
    || getSectCenterPx(game);

  let rem = rawDmg;
  if (target.shield > 0) {
    const abs = Math.min(target.shield, rem);
    target.shield = Math.max(0, target.shield - abs);
    rem -= abs;
  }
  if (rem > 0) {
    target.hp = Math.max(0, target.hp - rem);
  }

  st.railcannonBeams.push({
    x1: shooter.x,
    y1: shooter.y - 24,
    x2: shooter.x + (Math.random() - 0.5) * 40,
    y2: shooter.y - 420,
    life: 0.9,
    maxLife: 0.9,
    color: '#38f9d7',
  });
  if (st.railcannonBeams.length > 8) st.railcannonBeams.shift();

  if (!firedViaAuth) {
    if (shooter.structure && typeof shooter.structure === 'object') {
      shooter.structure.beamAnim = {
        x: shooter.x,
        y: shooter.y,
        timer: 1.4,
        maxTimer: 1.4,
        color: '#38f9d7',
        targetShipId: ev.actId,
      };
      if (game.megastructures && typeof game.megastructures.totalShotsFired === 'number') {
        game.megastructures.totalShotsFired += 1;
      }
    }
    if (!opts.silent) {
      game.audio?.play?.('railcannon_fire');
      game.spawnParticles?.(shooter.x, shooter.y - 36, '#38f9d7', 16);
    }
  }

  if (target.hp <= 0) {
    if (ev.vanguardFlagship) ev.vanguardFlagship.destroyed = true;
    const res = resolveOffworldAct(game, ev.actId);
    return { ok: true, destroyed: true, dmg: rawDmg, megaId: firedMegaId || shooter.id || null, resolved: res };
  }
  return { ok: true, destroyed: false, dmg: rawDmg, megaId: firedMegaId || shooter.id || null, hp: target.hp, shield: target.shield };
}

/** 唯一权威结算三幕天外事件（严格幂等，绝不重复发奖！） */
export function resolveOffworldAct(game, actId = null) {
  if (game && !hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  if (!game) return { ok: false, reason: 'invalid_game' };
  const st = ensureRaidDirectorState(game);
  const ev = st.activeOffworld;
  const targetAct = actId || ev?.actId || null;
  if (!targetAct || !VALID_OFFWORLD_ACT_SET.has(targetAct)) {
    return { ok: false, reason: 'invalid_act_id' };
  }
  if (st.completedActs.includes(targetAct)) {
    return { ok: false, alreadyCompleted: true, actId: targetAct };
  }

  const actDef = OFFWORLD_ACTS[targetAct];
  st.completedActs.push(targetAct);
  st.lastOffworldResolveDay = Math.max(1, Math.floor(Number(game.day) || 1));
  if (ev && ev.actId === targetAct) {
    ev.status = 'completed';
    despawnRaidEnemies(game, ev.tag);
    st.activeOffworld = null;
  }

  if (!game.stats) game.stats = {};
  const rewards = {};
  let summaryMsg = '';
  let crashWreck = null;

  if (targetAct === 'act1_alien_probe') {
    const bionicId = findFirstBionicItemId();
    if (bionicId) {
      game.addItem?.(bionicId, 1, {campDelivery:true});
      rewards[bionicId] = 1;
    } else {
      game.addItem?.('mech_core', 1, {campDelivery:true});
      game.addItem?.('chip', 4, {campDelivery:true});
      rewards.mech_core = 1;
      rewards.chip = 4;
    }
    game.addItem?.('science', 120);
    game.addItem?.('credits', 240);
    game.addItem?.('spirit_stone', 16, {campDelivery:true});
    rewards.science = 120;
    rewards.credits = 240;
    rewards.spirit_stone = 16;

    unlockKeySafe(game, 'anatomy_med');
    unlockKeySafe(game, 'scavenge_mod');
    unlockKeySafe(game, 'offworld_events');
    unlockKeySafe(game, 'raid_director');
    game.stats.offworldAct1Cleared = true;

    const itemLabel = bionicId ? (ITEMS[bionicId]?.name || bionicId) : '天工机甲核×1 与符篆芯片×4';
    summaryMsg = `成功回收异星侦察器核心！获首枚赛博灵枢珍品【${itemLabel}】、+120 科研、+240 灵币，解锁高阶义体与拆解改装！`;
  } else if (targetAct === 'act2_orbital_scout') {
    game.addItem?.('science', 260);
    game.addItem?.('mech_core', 2, {campDelivery:true});
    game.addItem?.('void_crystal', 3, {campDelivery:true});
    rewards.science = 260;
    rewards.mech_core = 2;
    rewards.void_crystal = 3;

    rewards.researchWork = recoverResearchNotes(game, 'cyber_xianxia');
    unlockKeySafe(game, 'megastructures');
    unlockKeySafe(game, 'terraforming_edicts');
    game.stats.offworldAct2Cleared = true;

    // P1-05：严格经 Megastructures.spawnCrashWreck 原子砸落并登记可采掘 3×3 星舰坠骸（严禁裸调 TerrainOps.stampCrashWreck 造成永久死锁地块！）
    const megaMod = getMegastructuresMod(game);
    if (ev?.probeSite && typeof megaMod?.spawnCrashWreck === 'function') {
      const candidates = [
        [ev.probeSite.tx, ev.probeSite.ty],
        [ev.probeSite.tx + 3, ev.probeSite.ty],
        [ev.probeSite.tx - 3, ev.probeSite.ty],
        [ev.probeSite.tx, ev.probeSite.ty + 3],
        [ev.probeSite.tx, ev.probeSite.ty - 3],
      ];
      for (const [wtx, wty] of candidates) {
        try {
          const wRes = megaMod.spawnCrashWreck(game, wtx, wty, {
            name: '高轨侦察阵列坠骸',
            lootTier: 2,
          });
          if (wRes?.ok) {
            crashWreck = wRes.wreck || null;
            break;
          }
        } catch (_) {}
      }
    }

    summaryMsg = '击落高轨异星侦察阵列！破译星系星图得 +260 科研、天工机甲核×2、虚空结晶×3，取得赛博修仙研习资料，开放巨构与移山填海。';
  } else {
    game.addItem?.('science', 450);
    game.addItem?.('credits', 500);
    game.addItem?.('mech_core', 3, {campDelivery:true});
    game.addItem?.('void_crystal', 4, {campDelivery:true});
    rewards.science = 450;
    rewards.credits = 500;
    rewards.mech_core = 3;
    rewards.void_crystal = 4;

    const shipModId = findFirstOrbitalModuleItemId();
    if (shipModId) {
      game.addItem?.(shipModId, 2, {campDelivery:true});
      rewards[shipModId] = 2;
    }

    rewards.researchWork = recoverResearchNotes(game, 'star_ascension');
    unlockKeySafe(game, 'orbital_ship');
    unlockKeySafe(game, 'terraforming_edicts');
    unlockKeySafe(game, 'megastructures');
    game.stats.offworldAct3Cleared = true;
    game.stats.offworldChainCompleted = true;

    summaryMsg = '击溃星海先遣舰队！正式解锁近地轨道【巡天母舰】逐格拼装船坞与移山填海终极敕令，获星海量子研习资料、450 科研、500 灵币与稀世星舰模块。';
  }

  appendDirectorChronicle(game, `【${actDef.name}】凯旋：${summaryMsg}`, 'offworld', {
    id: `ch_offworld_${targetAct}`,
    category: 'milestone',
    icon: actDef.icon,
    title: `${actDef.shortName} · 凯旋`,
    cause: '天外升维事件',
    outcome: actDef.shortName,
  });

  game.audio?.play?.('achievement');
  game.toast?.(`${actDef.icon} ${summaryMsg}`, 'good');
  game.addLog?.(`${actDef.icon} 天外升维捷报：${summaryMsg}`, 'gold');
  return { ok: true, actId: targetAct, rewards, msg: summaryMsg, wreck: crashWreck };
}

// ============================================================================
// 4. 每帧推进主循环（空降倒计时 / 工兵凿岩 / 灵炮炮击 / 拒止巨炮自动反制 / 自动调度）
// ============================================================================

function stepSapperRockDigging(game, raid, aliveList, dt) {
  raid.sapperDigTimer = (raid.sapperDigTimer || 0) + dt;
  if (raid.sapperDigTimer < 1.2) return;
  raid.sapperDigTimer = 0;

  const world = game.worlds?.surface;
  if (!world) return;
  const sect = getSectCenterPx(game);
  let sappers = aliveList.filter((e) => e.aiRole === 'sapper' || e.sapperCanDig);
  if (sappers.length === 0 && raid.tactic === 'sapper_breach' && aliveList.length > 0) {
    for (const e of aliveList) {
      e.aiRole = 'sapper';
      e.sapperCanDig = true;
      e.wallDmgMult = Math.max(2.4, Number(e.wallDmgMult) || 2.4);
    }
    sappers = aliveList;
  }
  for (const s of sappers) {
    const tx = Math.floor((s.x || 0) / TILE_SIZE);
    const ty = Math.floor((s.y || 0) / TILE_SIZE);
    const dx = Math.sign(sect.tx - tx);
    const dy = Math.sign(sect.ty - ty);
    const probes = [[dx, 0], [0, dy], [dx, dy]].filter(([ox, oy]) => ox !== 0 || oy !== 0);
    for (const [ox, oy] of probes) {
      const ntx = tx + ox;
      const nty = ty + oy;
      // 严守主殿 6 格安全半径，工兵绝不破坏核心主殿周边
      if (Math.hypot(ntx - sect.tx, nty - sect.ty) <= 6) continue;
      const tile = typeof WorldMod.getTile === 'function' ? WorldMod.getTile(world, ntx, nty, false) : world.tiles?.[nty]?.[ntx];
      if (!tile) continue;
      if (typeof WorldMod.hasMountainRock === 'function' && WorldMod.hasMountainRock(tile) && tile.rock) {
        tile.rock.hp = Math.max(0, (tile.rock.hp || 120) - 55);
        game.spawnParticles?.(ntx * TILE_SIZE + 16, nty * TILE_SIZE + 16, '#a8a29e', 6);
        if (tile.rock.hp <= 0 && typeof WorldMod.clearMountainRock === 'function') {
          WorldMod.clearMountainRock(world, tile, { caveFloor: false });
          WorldMod.markTileDirty?.(world, tile);
        }
        break;
      }
    }
  }
}

function stepDropPods(game, raid, dt) {
  if (!Array.isArray(raid.dropPods) || raid.dropPods.length === 0) return;
  const world = game.worlds?.surface;
  const sect = getSectCenterPx(game);
  for (const pod of raid.dropPods) {
    if (pod.landed) continue;
    pod.timer -= dt;
    if (pod.timer > 0) continue;
    pod.landed = true;

    // 尝试经周天护界星穹塔 / 护山大阵半空拦截空降舱
    let spawnCount = pod.enemyKinds.length;
    if (typeof FormationMod.tryInterceptOrbitalStrike === 'function') {
      try {
        const ic = FormationMod.tryInterceptOrbitalStrike(game, pod.tx, pod.ty, 140, { silent: true });
        if (ic?.intercepted) {
          pod.intercepted = true;
          spawnCount = 0;
          game.toast?.('天穹护罩凌空击毁一枚敌军空降舱！', 'good');
        } else if (ic?.partial) {
          spawnCount = Math.max(1, spawnCount - 1);
        }
      } catch (_) {}
    }

    game.audio?.play?.('drop_pod_boom');
    game.spawnParticles?.(pod.x, pod.y, pod.intercepted ? '#38f9d7' : '#f43f5e', 18);

    if (!pod.intercepted && world && Array.isArray(game.enemies?.surface)) {
      for (let i = 0; i < spawnCount; i++) {
        const kind = pod.enemyKinds[i] || 'raider';
        const pt = findSafeHostileSpawn(world, { x: pod.x, y: pod.y }, { x: pod.x + (i - 0.5) * 28, y: pod.y + 12 }, sect, 0, 96);
        if (!pt) continue;
        const en = createEnemy(kind, pt.x, pt.y, pod.scale || 1.15);
        en.aggro = true;
        en.raidId = raid.id;
        en._raidTag = raid.id;
        en.waveTag = raid.id;
        en.aiRole = 'drop_trooper';
        game.enemies.surface.push(en);
        raid.spawnedCount = (raid.spawnedCount || 0) + 1;
      }
    }
  }
}

function stepArtillerySiege(game, st, raid, aliveList, dt) {
  // 1. 先推进已在空中的既有炮弹并结算落地（经过护山大阵拦截后再扣余伤），避免新发射炮弹在当帧被立即扣完倒计时
  for (let i = st.artilleryShells.length - 1; i >= 0; i--) {
    const sh = st.artilleryShells[i];
    sh.timer -= dt;
    if (sh.timer > 0) continue;
    st.artilleryShells.splice(i, 1);

    let dmg = sh.dmg || 55;
    if (typeof FormationMod.absorbFormationDamage === 'function') {
      try {
        const abs = FormationMod.absorbFormationDamage(game, sh.x, sh.y, dmg, { originX: sh.fromX, originY: sh.fromY });
        dmg = abs?.remainingDmg ?? dmg;
      } catch (_) {}
    }
    game.audio?.play?.('explode');
    game.spawnParticles?.(sh.x, sh.y, dmg <= 0.5 ? '#38bdf8' : '#f97316', 16);

    if (dmg > 0.5) {
      // 对落点附近建筑与主角造成真实余波
      const world = game.worlds?.surface;
      if (world) {
        const tile = typeof WorldMod.getTile === 'function' ? WorldMod.getTile(world, sh.tx, sh.ty, false) : world.tiles?.[sh.ty]?.[sh.tx];
        if (tile?.building && !tile.building.hostile && tile.building.id !== 'sect_palace' && tile.building.hp > 0) {
          tile.building.hp = Math.max(1, tile.building.hp - Math.round(dmg));
        }
      }
      if (game.player && game.player.hp > 0 && Math.hypot(game.player.x - sh.x, game.player.y - sh.y) <= sh.radius) {
        game.player.hp = Math.max(1, game.player.hp - Math.round(dmg * 0.45));
      }
    }
  }

  // 2. 若外围灵炮阵地尚存，按 7.5s 周期发射带 2.5s 地面预警圈的新一轮炮击
  let livingBatteries = aliveList.filter((e) => e.isArtillery || e.aiRole === 'artillery');
  if (livingBatteries.length === 0 && raid.tactic === 'artillery_siege' && aliveList.length > 0 && Array.isArray(raid.artilleryIds) && raid.artilleryIds.length > 0) {
    const idSet = new Set(raid.artilleryIds.map((id) => String(id)));
    for (const e of aliveList) {
      if (e.id !== undefined && e.id !== null && idSet.has(String(e.id))) {
        e.aiRole = 'artillery';
        e.isArtillery = true;
        e.artilleryRange = Math.max(980, Number(e.artilleryRange) || 980);
        e.speed = Math.min(Number(e.speed) || 12, 12);
      }
    }
    livingBatteries = aliveList.filter((e) => e.isArtillery || e.aiRole === 'artillery');
  }
  if (livingBatteries.length > 0) {
    raid.artilleryTimer = (raid.artilleryTimer ?? 6.5) - dt;
    if (raid.artilleryTimer <= 0) {
      raid.artilleryTimer = 7.5;
      const sect = getSectCenterPx(game);
      const ang = Math.random() * Math.PI * 2;
      const dist = 48 + Math.random() * 160;
      const targetX = sect.x + Math.cos(ang) * dist;
      const targetY = sect.y + Math.sin(ang) * dist;
      const shooter = livingBatteries[0];
      const shell = {
        id: `${raid.id}_sh_${Date.now().toString(36)}_${Math.floor(Math.random() * 999)}`,
        fromX: shooter.x,
        fromY: shooter.y,
        x: Math.round(targetX),
        y: Math.round(targetY),
        tx: Math.floor(targetX / TILE_SIZE),
        ty: Math.floor(targetY / TILE_SIZE),
        radius: 56,
        dmg: 52 + (game.era || 0) * 14,
        timer: 2.5,
        maxTimer: 2.5,
      };
      st.artilleryShells.push(shell);
      if (st.artilleryShells.length > 12) st.artilleryShells.shift();
      if (Array.isArray(game.telegraphs)) {
        game.telegraphs.push({
          type: 'circle',
          x: shell.x,
          y: shell.y,
          radius: shell.radius,
          timer: shell.timer,
          maxTimer: shell.maxTimer,
          color: '#ef4444',
          label: '灵炮轰击',
        });
      }
      game.audio?.play?.('warn');
    }
  }
}

// 试探山门未被击破则撤走本队；保留第一幕，下次再战。不走死亡掉落和胜利结算。
function withdrawProbe(game, st) {
  despawnRaidEnemies(game, st.activeOffworld.tag);
  st.activeOffworld = null;
  st.lastOffworldResolveDay = game.day;
  game.addLog?.('天外斥候已撤离，未能截获探器。整顿山防，来日再战。', 'warn');
}

export function withdrawInvadingProbeOnRescue(game) {
  const st = game.raidDirector, probe = st?.activeOffworld;
  if (game.activeLayer !== 'surface' || game.day > 10 || !probe?.tag ||
      probe.actId !== 'act1_alien_probe' || probe.status !== 'active') return false;
  const home = getSectCenterPx(game);
  const inside = game.enemies?.surface?.some(e => e?.hp > 0 &&
    (e.waveTag === probe.tag || e._raidTag === probe.tag) &&
    Math.hypot(e.x - home.x, e.y - home.y) <= 8 * TILE_SIZE);
  if (!inside) return false;
  withdrawProbe(game, st);
  return true;
}

// 落点守备只接受近处挑战，不将任务目标变成直扑出生点的第二波袭击。
export function guardProbeSite(game, en, dt, move) {
  const ev = game?.raidDirector?.activeOffworld, site = ev?.probeSite;
  if (!site || ev.actId !== 'act1_alien_probe' || ev.status !== 'active' ||
      !ev.tag || (en.waveTag !== ev.tag && en._raidTag !== ev.tag)) return false;
  const dist = e => Math.hypot(e.x - site.x, e.y - site.y);
  const triggered = (game.player?.hp > 0 && !game.player.downed && dist(game.player) < 7 * TILE_SIZE)
    || game.disciples?.some(d => d?.drafted && d.hp > 0 && !d.away && !d.onExpedition && dist(d) <= 6 * TILE_SIZE)
    || (en.hitFlash > 0 && game.player?.hp > 0 && dist(game.player) < 11 * TILE_SIZE);
  if (triggered && dist(en) <= 7 * TILE_SIZE) {
    en.aggro = true;
    return false;
  }
  en.aggro = false;
  en.investigateTarget = en.targetBeastId = en.rallyTarget = null;
  const key = String(en.id ?? en.typeId);
  const seed = [...key].reduce((a,c) => (a * 31 + c.charCodeAt(0)) & 255, 0);
  const a = (ev.elapsed || 0) * .37 + seed * 1.61;
  const dx = site.x + 67 * Math.cos(a) - en.x, dy = site.y + 67 * Math.sin(a) - en.y;
  const len = Math.hypot(dx, dy);
  const v = Math.min((en.speed || 80) * (len > 100 ? 1 : .44), len * 3) / Math.max(1, len);
  en.vx = dx * v;
  en.vy = dy * v;
  en.facing = Math.atan2(dy, dx);
  move(game.worlds.surface, en, en.vx * dt, en.vy * dt, false, true);
  return true;
}

function stepActiveOffworld(game, st, dt) {
  const ev = st.activeOffworld;
  if (!ev || ev.status !== 'active') return;
  ev.elapsed = (ev.elapsed || 0) + dt;

  const surfaceEnemies = Array.isArray(game.enemies?.surface) ? game.enemies.surface : [];
  const alive = surfaceEnemies.filter((e) => e && e.hp > 0 && (e.waveTag === ev.tag || e._raidTag === ev.tag));
  ev.remaining = alive.length;

  if (ev.actId === 'act1_alien_probe') {
    if (ev.spawnedCount > 0 && alive.length === 0) {
      resolveOffworldAct(game, 'act1_alien_probe');
    } else if (ev.elapsed >= 36 && ev.tag) {
      withdrawProbe(game, st);
    }
    return;
  }

  if (ev.actId === 'act2_orbital_scout' && ev.orbitalScout) {
    const sc = ev.orbitalScout;
    sc.orbitAngle = (sc.orbitAngle || 0) + dt * 0.42;
    const sect = getSectCenterPx(game);
    sc.orbitX = Math.round(sect.x + Math.cos(sc.orbitAngle) * 280);
    sc.orbitY = Math.round(sect.y + Math.sin(sc.orbitAngle) * 180 - 140);
    sc.scanProgress = clamp((sc.scanProgress || 0) + dt * 1.4, 0, 100);

    // 若已建成【九霄乾坤拒止巨炮】且防御电网供电达标、规范巨构蓄满 100%，自动齐射轰击高轨侦察阵列（严拒孤儿炮格！）
    const cannons = findCompletedRailcannons(game);
    if (cannons.length > 0 && isDefenseGridPowered(game)) {
      sc.railcannonCharge = Math.min(4.0, (sc.railcannonCharge || 0) + dt);
      const readyCannon = cannons.find(
        (c) => c && c.structure && typeof c.structure === 'object'
          && (Number(c.structure.charge) || 0) >= (c.structure.maxCharge || 100) - 0.01
      );
      if (readyCannon && sc.railcannonCharge >= 4.0) {
        sc.railcannonCharge = 0;
        fireRailcannonAtScout(game);
        return;
      }
    }

    // 若玩家击毁全部地面中继机兵，强力反噬干扰高轨阵列，无巨炮时亦可破局推进
    if (ev.spawnedCount > 0 && alive.length === 0 && !sc.relayDisrupted) {
      sc.relayDisrupted = true;
      sc.shield = 0;
      sc.hp = Math.max(0, sc.hp - 600);
      if (sc.hp <= 0) {
        resolveOffworldAct(game, 'act2_orbital_scout');
      }
    }
    return;
  }

  if (ev.actId === 'act3_starsea_vanguard') {
    // 若联动了 OrbitalDescent，检查敌方母舰是否已被击毁或临凡战凯旋
    const odState = game.orbitalDescent;
    if (ev.linkedOrbitalDescent && odState && typeof odState === 'object') {
      const enemyShipsAlive = Array.isArray(odState.ships)
        ? odState.ships.some((sh) => sh && (sh.hostile !== false && sh.side !== 'player' && sh.side !== 'ally') && Number(sh.hp) > 0)
        : false;
      if (odState.outcome === 'victory' || odState.vanguardDefeated === true || (ev.elapsed > 4 && !enemyShipsAlive && alive.length === 0)) {
        resolveOffworldAct(game, 'act3_starsea_vanguard');
        return;
      }
    }

    // 若有拒止巨炮在线且供电满蓄，同步持续支援轰击星海先遣母舰（未联动 OrbitalDescent 时避免争抢充能；严拒孤儿炮格！）
    const vf = ev.vanguardFlagship;
    if (vf && !vf.destroyed && !ev.linkedOrbitalDescent) {
      const cannons = findCompletedRailcannons(game);
      if (cannons.length > 0 && isDefenseGridPowered(game)) {
        vf.railcannonCharge = Math.min(4.5, (vf.railcannonCharge || 0) + dt);
        const readyCannon = cannons.find(
          (c) => c && c.structure && typeof c.structure === 'object'
            && (Number(c.structure.charge) || 0) >= (c.structure.maxCharge || 100) - 0.01
        );
        if (readyCannon && vf.railcannonCharge >= 4.5) {
          vf.railcannonCharge = 0;
          fireRailcannonAtScout(game, { dmg: 320 });
          return;
        }
      }
      if (ev.spawnedCount > 0 && alive.length === 0 && vf.hp <= 0) {
        resolveOffworldAct(game, 'act3_starsea_vanguard');
      }
    }
  }
}

// 六时退潮，午时再开战事；普通存读直接由原波次日推算，不写额外计时字段。
// 滞留数日的旧档在解围当刻另留六个游戏小时，按模拟时钟而非墙钟计时。
const lateReliefUntil = new WeakMap();
export function markLateRelief(game) {
  if (game.bloodMoonWave) lateReliefUntil.set(game.bloodMoonWave, game.day * 24 + game.timeOfDay + 6);
}

export function bloodMoonDue(day, pace) {
  return day > 1 && day % (pace >= 1.3 ? 3 : 4) === 0;
}

export function isRegrouping(game) {
  // 前十日共用已有的战报日期：一个自动战事之后至少空出次日，不让四个调度器各自排队压营。
  if (game?.day <= 10) {
    const rd = game.raidDirector;
    const latest = Math.max(game._lastRaidDay || 0, rd?.lastRaidDay || 0,
      game.passSiege?.lastAutoSiegeDay || 0, rd?.lastOffworldResolveDay || 0);
    if (latest > 0 && game.day - latest < 2) return true;
    const mods = getNgPlusModifiers(game);
    if (bloodMoonDue(game.day, mods?.bloodMoonPaceMult ?? mods?.wormholeRateMult ?? 1)) return true;
  }
  const bm = game?.bloodMoonWave;
  if (!bm || bm.active || (bm.phase !== 'cancelled' && bm.phase !== 'victory')) return false;
  if (bm.regroupThrough === bm.day + 1 && game.day <= bm.regroupThrough) return true;
  const now = game.day * 24 + game.timeOfDay;
  const age = now - Number(bm.day) * 24;
  return (age >= 0 && age < 36) || now < (lateReliefUntil.get(bm) || 0);
}

/** 每帧推进天机叙事导演（声波衰减 / 活跃袭击 / 天外三幕链 / 每日自动威胁调度） */
export function updateRaidDirector(game, dt) {
  if (!hasSimulationAuthority(game)) return;
  if (!game || !Number.isFinite(dt) || dt <= 0) return null;
  const st = ensureRaidDirectorState(game);

  // 非地表/暂停/秘境/深空战时暂停全部倒计时与袭击推进
  if (!isSurfaceSimulationActive(game)) {
    return st;
  }

  // 自动吸纳 scavengeMod.js 写入的 game.soundWaves 声波（按 id 去重，消音射击降噪，高声浪自动积累引潮热值）
  if (Array.isArray(game.soundWaves) && game.soundWaves.length > 0) {
    if (!Array.isArray(st._seenSoundWaveIds)) st._seenSoundWaveIds = [];
    for (const sw of game.soundWaves) {
      if (!sw || sw.layer && sw.layer !== 'surface') continue;
      const wid = sw.id ?? `${Math.round(sw.x || 0)}_${Math.round(sw.y || 0)}_${Math.round(sw.maxRadius || sw.radius || 0)}`;
      if (st._seenSoundWaveIds.includes(wid)) continue;
      st._seenSoundWaveIds.push(wid);
      if (st._seenSoundWaveIds.length > 64) st._seenSoundWaveIds.shift();
      const rad = Number(sw.maxRadius || sw.radius || 0);
      if (rad > 0) {
        notifySoundWave(game, sw.x, sw.y, sw.silenced ? rad * 0.25 : rad, sw.source || 'sound_wave');
      }
    }
  }

  // 衰减声波热浪与拒止巨炮光柱残影
  if (st.noiseHeat > 0) {
    st.noiseHeat = Math.max(0, st.noiseHeat - dt * 2.8);
  }
  for (let i = st.railcannonBeams.length - 1; i >= 0; i--) {
    st.railcannonBeams[i].life -= dt;
    if (st.railcannonBeams[i].life <= 0) st.railcannonBeams.splice(i, 1);
  }

  // 1) 推进活跃天机袭击
  const raid = st.activeRaid;
  if (raid && raid.status === 'active') {
    raid.elapsed = (raid.elapsed || 0) + dt;

    if (raid.delegatedPassSiegeTag) {
      const ps = game.passSiege?.activeSiege;
      // 只认本场战报，不能把此关往年的大捷当作今天失守后的胜绩。
      if (!ps || ps.tag !== raid.delegatedPassSiegeTag || ps.phase === 'rebuild') {
        if (ps?.tag === raid.delegatedPassSiegeTag && ps.outcome === 'victory') st.totalRaidsDefeated++;
        raid.status = 'resolved';
        st.activeRaid = null;
      }
    } else {
      if (raid.tactic === 'drop_pod') {
        stepDropPods(game, raid, dt);
      }

      const aliveList = (game.enemies?.surface || []).filter((e) => e && e.hp > 0 && isEnemyOfRaid(e, raid));
      if (raid.tactic === 'sapper_breach') {
        stepSapperRockDigging(game, raid, aliveList, dt);
      }
      if (raid.tactic === 'artillery_siege' || st.artilleryShells.length > 0) {
        stepArtillerySiege(game, st, raid, aliveList, dt);
      }

      const pendingPods = Array.isArray(raid.dropPods) && raid.dropPods.some((p) => !p.landed);
      const alive = aliveList.length;
      if (!pendingPods) {
        if (alive < (raid.remaining || 0)) {
          raid.kills = (raid.kills || 0) + ((raid.remaining || 0) - alive);
          raid.remaining = alive;
        }
        if (alive === 0) {
          resolveActiveRaid(game, 'victory');
        } else if (raid.elapsed >= ((raid.day || game.day) <= 10 ? 36 : 120)) {
          resolveActiveRaid(game, 'timeout');
        }
      }
    }
  } else if (st.artilleryShells.length > 0) {
    stepArtillerySiege(game, st, { id: 'cleanup', artilleryTimer: 99 }, [], dt);
  }

  // 2) 推进活跃三幕天外事件
  stepActiveOffworld(game, st, dt);

  // 3) 周期威胁评估与自动袭击/天外事件调度（每 2 秒检查一次，严守新手保护期与非重叠守卫）
  st._evalAccum = (st._evalAccum || 0) + dt;
  if (st._evalAccum >= 2.0) {
    st._evalAccum = 0;
    const summary = getThreatSummary(game);
    const day = Math.max(1, Math.floor(Number(game.day) || 1));

    if (!summary.graceActive && !game.isBloodMoon && !game.bloodMoonWave?.active
        && !(game.bloodMoonWarning > 0) && !isRegrouping(game)) {
      // 自动推进三幕天外升维链（不与活跃袭击重叠，且相邻两幕自动触发至少间隔 1 日让玩家从容消化战果）
      const offworldCooldownOk = !Number.isInteger(st.lastOffworldResolveDay) || day > st.lastOffworldResolveDay;
      if (offworldCooldownOk && !st.activeOffworld && !st.activeRaid && !game.passSiege?.activeSiege && summary.nextOffworldAct) {
        const nextDef = OFFWORLD_ACTS[summary.nextOffworldAct];
        if (nextDef && day >= nextDef.minDay && summary.score >= nextDef.minThreat) {
          triggerOffworldEvent(game, nextDef.id);
        }
      }

      // 到达预定袭击日且威胁分达到试探阶时自动发动多战术袭击
      const sliceBusy = game.passSiege?.southPassSlice?.status === 'awaiting_choice' || game.passSiege?.southPassSlice?.status === 'combat';
      if (
        !st.activeRaid
        && !st.activeOffworld && offworldCooldownOk
        && !game.passSiege?.activeSiege
        && !sliceBusy
        && summary.unlockedTactics.length > 0
        && day >= (st.nextRaidDay || 5)
        && st._lastEvaluatedDay !== day
      ) {
        st._lastEvaluatedDay = day;
        triggerRaid(game, 'auto');
      }
    }
  }

  return st;
}

// ============================================================================
// 5. Schema v5 严格校验、序列化、原子水合与向后兼容（100% 兼容 v2.8/v2.9 旧档）
// ============================================================================

function strictOptNum(v, name, { min = 0, max = 1e9, integer = false, fallback = 0 } = {}) {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new TypeError(`[RaidDirector] Invalid numeric field "${name}"`);
  }
  if (integer && !Number.isSafeInteger(v)) {
    throw new TypeError(`[RaidDirector] Field "${name}" must be a safe integer`);
  }
  if (v < min || v > max) {
    throw new RangeError(`[RaidDirector] Field "${name}" out of range [${min}, ${max}]`);
  }
  return v;
}

function strictOptDay(v, name) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1 || v > 1e6) {
    throw new TypeError(`[RaidDirector] Invalid day field "${name}"`);
  }
  return v;
}

function strictOptStr(v, name, maxLen = 64) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') {
    throw new TypeError(`[RaidDirector] Invalid string field "${name}"`);
  }
  const s = v.trim().slice(0, maxLen);
  return s.length > 0 ? s : null;
}

function strictOptBool(v, name, fallback = false) {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'boolean') {
    throw new TypeError(`[RaidDirector] Invalid boolean field "${name}"`);
  }
  return v;
}

/** Schema v5 深度校验：严拒 {toString:0}、浮点整数、unsafe int、NaN、非纯对象、非法枚举与越界值，返回 { ok, error, normalized } */
export function validateRaidDirectorPayload(data) {
  if (data === null || data === undefined) {
    return { ok: true, isLegacyEmpty: true, normalized: createDefaultRaidDirectorState() };
  }
  try {
    if (!isPlainObject(data)) {
      throw new TypeError('[RaidDirector] Payload must be a plain object or null');
    }
    const src = (data.raidDirector !== undefined)
      ? (isPlainObject(data.raidDirector) ? data.raidDirector : (() => { throw new TypeError('[RaidDirector] Invalid nested raidDirector'); })())
      : data;

    const version = strictOptNum(src.version, 'version', { min: 1, max: 5, integer: true, fallback: 1 });
    const threatScore = strictOptNum(src.threatScore, 'threatScore', { min: 0, max: 1e6, integer: false, fallback: 0 });
    const lastRaidDay = strictOptDay(src.lastRaidDay, 'lastRaidDay');
    const lastOffworldResolveDay = strictOptDay(src.lastOffworldResolveDay, 'lastOffworldResolveDay');
    const nextRaidDay = strictOptNum(src.nextRaidDay, 'nextRaidDay', { min: 1, max: 1e6, integer: true, fallback: 5 });
    const totalRaidsTriggered = strictOptNum(src.totalRaidsTriggered, 'totalRaidsTriggered', { min: 0, max: 1e6, integer: true, fallback: 0 });
    const totalRaidsDefeated = strictOptNum(src.totalRaidsDefeated, 'totalRaidsDefeated', { min: 0, max: 1e6, integer: true, fallback: 0 });
    const noiseHeat = strictOptNum(src.noiseHeat, 'noiseHeat', { min: 0, max: 200, integer: false, fallback: 0 });

    let lastRaidTactic = null;
    if (src.lastRaidTactic !== undefined && src.lastRaidTactic !== null) {
      if (typeof src.lastRaidTactic !== 'string' || !VALID_RAID_TACTIC_SET.has(src.lastRaidTactic)) {
        throw new TypeError('[RaidDirector] Invalid lastRaidTactic');
      }
      lastRaidTactic = src.lastRaidTactic;
    }

    const completedActs = [];
    if (src.completedActs !== undefined && src.completedActs !== null) {
      if (!Array.isArray(src.completedActs) || src.completedActs.length > 16) {
        throw new TypeError('[RaidDirector] completedActs must be an array (max 16)');
      }
      for (let i = 0; i < src.completedActs.length; i++) {
        const a = src.completedActs[i];
        if (typeof a !== 'string' || !VALID_OFFWORLD_ACT_SET.has(a)) {
          throw new TypeError(`[RaidDirector] Invalid completedActs[${i}]`);
        }
        if (!completedActs.includes(a)) completedActs.push(a);
      }
    }

    let activeRaid = null;
    if (src.activeRaid !== undefined && src.activeRaid !== null) {
      if (!isPlainObject(src.activeRaid)) throw new TypeError('[RaidDirector] activeRaid must be a plain object');
      const r = src.activeRaid;
      if (typeof r.tactic !== 'string' || !VALID_RAID_TACTIC_SET.has(r.tactic)) {
        throw new TypeError('[RaidDirector] Invalid activeRaid.tactic');
      }
      const status = r.status ?? 'active';
      if (typeof status !== 'string' || !VALID_RAID_STATUSES.has(status)) {
        throw new TypeError('[RaidDirector] Invalid activeRaid.status');
      }
      const dropPods = [];
      if (r.dropPods !== undefined && r.dropPods !== null) {
        if (!Array.isArray(r.dropPods) || r.dropPods.length > 32) {
          throw new TypeError('[RaidDirector] activeRaid.dropPods must be an array (max 32)');
        }
        for (let i = 0; i < r.dropPods.length; i++) {
          const p = r.dropPods[i];
          if (!isPlainObject(p)) throw new TypeError(`[RaidDirector] Invalid dropPods[${i}]`);
          const kinds = [];
          if (p.enemyKinds !== undefined) {
            if (!Array.isArray(p.enemyKinds) || p.enemyKinds.length > 16) {
              throw new TypeError(`[RaidDirector] dropPods[${i}].enemyKinds must be an array (max 16)`);
            }
            for (const k of p.enemyKinds) {
              if (typeof k !== 'string' || !k) throw new TypeError(`[RaidDirector] Invalid enemyKind in dropPods[${i}]`);
              kinds.push(k.slice(0, 32));
            }
          }
          dropPods.push({
            id: strictOptStr(p.id, `dropPods[${i}].id`, 64) || `pod_${i}`,
            x: strictOptNum(p.x, `dropPods[${i}].x`, { min: -1e6, max: 1e6 }),
            y: strictOptNum(p.y, `dropPods[${i}].y`, { min: -1e6, max: 1e6 }),
            tx: strictOptNum(p.tx, `dropPods[${i}].tx`, { min: -1e5, max: 1e5, integer: true }),
            ty: strictOptNum(p.ty, `dropPods[${i}].ty`, { min: -1e5, max: 1e5, integer: true }),
            radius: strictOptNum(p.radius, `dropPods[${i}].radius`, { min: 8, max: 300, fallback: 52 }),
            timer: strictOptNum(p.timer, `dropPods[${i}].timer`, { min: 0, max: 60, fallback: 0 }),
            maxTimer: strictOptNum(p.maxTimer, `dropPods[${i}].maxTimer`, { min: 0.1, max: 60, fallback: 4.0 }),
            landed: strictOptBool(p.landed, `dropPods[${i}].landed`, false),
            intercepted: strictOptBool(p.intercepted, `dropPods[${i}].intercepted`, false),
            enemyKinds: kinds,
            scale: strictOptNum(p.scale, `dropPods[${i}].scale`, { min: 0.5, max: 10, fallback: 1.15 }),
          });
        }
      }
      const artilleryIds = [];
      if (r.artilleryIds !== undefined && r.artilleryIds !== null) {
        if (!Array.isArray(r.artilleryIds) || r.artilleryIds.length > 32) {
          throw new TypeError('[RaidDirector] activeRaid.artilleryIds must be an array (max 32)');
        }
        for (let i = 0; i < r.artilleryIds.length; i++) {
          const aid = r.artilleryIds[i];
          if (typeof aid === 'string') {
            const trimmed = aid.trim().slice(0, 64);
            if (!trimmed) throw new TypeError(`[RaidDirector] Invalid activeRaid.artilleryIds[${i}]`);
            artilleryIds.push(trimmed);
          } else if (typeof aid === 'number' && Number.isSafeInteger(aid) && aid >= 0) {
            artilleryIds.push(aid);
          } else {
            throw new TypeError(`[RaidDirector] Invalid activeRaid.artilleryIds[${i}]`);
          }
        }
      }
      activeRaid = {
        id: strictOptStr(r.id, 'activeRaid.id', 64) || `raid_${r.tactic}_restored`,
        tactic: r.tactic,
        name: strictOptStr(r.name, 'activeRaid.name', 48) || RAID_TACTICS[r.tactic].name,
        status,
        day: strictOptDay(r.day, 'activeRaid.day') || 1,
        elapsed: strictOptNum(r.elapsed, 'activeRaid.elapsed', { min: 0, max: 36000, fallback: 0 }),
        delegatedPassSiegeTag: strictOptStr(r.delegatedPassSiegeTag, 'activeRaid.delegatedPassSiegeTag', 64),
        passId: (r.passId === undefined || r.passId === null) ? null : (PASS_IDS.includes(r.passId) ? r.passId : (() => { throw new TypeError('[RaidDirector] Invalid activeRaid.passId'); })()),
        spawnedCount: strictOptNum(r.spawnedCount, 'activeRaid.spawnedCount', { min: 0, max: 100, integer: true, fallback: 0 }),
        remaining: strictOptNum(r.remaining, 'activeRaid.remaining', { min: 0, max: 100, integer: true, fallback: 0 }),
        kills: strictOptNum(r.kills, 'activeRaid.kills', { min: 0, max: 999, integer: true, fallback: 0 }),
        dropPods,
        artilleryIds,
        artilleryTimer: strictOptNum(r.artilleryTimer, 'activeRaid.artilleryTimer', { min: 0, max: 60, fallback: 5 }),
        sapperDigTimer: strictOptNum(r.sapperDigTimer, 'activeRaid.sapperDigTimer', { min: 0, max: 60, fallback: 0 }),
      };
    }

    let activeOffworld = null;
    if (src.activeOffworld !== undefined && src.activeOffworld !== null) {
      if (!isPlainObject(src.activeOffworld)) throw new TypeError('[RaidDirector] activeOffworld must be a plain object');
      const o = src.activeOffworld;
      if (typeof o.actId !== 'string' || !VALID_OFFWORLD_ACT_SET.has(o.actId)) {
        throw new TypeError('[RaidDirector] Invalid activeOffworld.actId');
      }
      const status = o.status ?? 'active';
      if (typeof status !== 'string' || !VALID_OFFWORLD_STATUSES.has(status)) {
        throw new TypeError('[RaidDirector] Invalid activeOffworld.status');
      }
      let probeSite = null;
      if (o.probeSite !== undefined && o.probeSite !== null) {
        if (!isPlainObject(o.probeSite)) throw new TypeError('[RaidDirector] Invalid activeOffworld.probeSite');
        probeSite = {
          tx: strictOptNum(o.probeSite.tx, 'probeSite.tx', { min: -1e5, max: 1e5, integer: true }),
          ty: strictOptNum(o.probeSite.ty, 'probeSite.ty', { min: -1e5, max: 1e5, integer: true }),
          x: strictOptNum(o.probeSite.x, 'probeSite.x', { min: -1e6, max: 1e6 }),
          y: strictOptNum(o.probeSite.y, 'probeSite.y', { min: -1e6, max: 1e6 }),
        };
      }
      let orbitalScout = null;
      if (o.orbitalScout !== undefined && o.orbitalScout !== null) {
        if (!isPlainObject(o.orbitalScout)) throw new TypeError('[RaidDirector] Invalid activeOffworld.orbitalScout');
        const sc = o.orbitalScout;
        orbitalScout = {
          hp: strictOptNum(sc.hp, 'orbitalScout.hp', { min: 0, max: 1e5, fallback: 600 }),
          maxHp: strictOptNum(sc.maxHp, 'orbitalScout.maxHp', { min: 1, max: 1e5, fallback: 600 }),
          shield: strictOptNum(sc.shield, 'orbitalScout.shield', { min: 0, max: 1e5, fallback: 200 }),
          maxShield: strictOptNum(sc.maxShield, 'orbitalScout.maxShield', { min: 0, max: 1e5, fallback: 200 }),
          orbitAngle: strictOptNum(sc.orbitAngle, 'orbitalScout.orbitAngle', { min: -1e6, max: 1e6, fallback: 0 }),
          orbitX: strictOptNum(sc.orbitX, 'orbitalScout.orbitX', { min: -1e6, max: 1e6, fallback: 0 }),
          orbitY: strictOptNum(sc.orbitY, 'orbitalScout.orbitY', { min: -1e6, max: 1e6, fallback: 0 }),
          scanProgress: strictOptNum(sc.scanProgress, 'orbitalScout.scanProgress', { min: 0, max: 100, fallback: 0 }),
          railcannonCharge: strictOptNum(sc.railcannonCharge, 'orbitalScout.railcannonCharge', { min: 0, max: 60, fallback: 0 }),
          relayDisrupted: strictOptBool(sc.relayDisrupted, 'orbitalScout.relayDisrupted', false),
        };
      }
      let vanguardFlagship = null;
      if (o.vanguardFlagship !== undefined && o.vanguardFlagship !== null) {
        if (!isPlainObject(o.vanguardFlagship)) throw new TypeError('[RaidDirector] Invalid activeOffworld.vanguardFlagship');
        const vf = o.vanguardFlagship;
        vanguardFlagship = {
          hp: strictOptNum(vf.hp, 'vanguardFlagship.hp', { min: 0, max: 1e6, fallback: 1600 }),
          maxHp: strictOptNum(vf.maxHp, 'vanguardFlagship.maxHp', { min: 1, max: 1e6, fallback: 1600 }),
          shield: strictOptNum(vf.shield, 'vanguardFlagship.shield', { min: 0, max: 1e6, fallback: 600 }),
          maxShield: strictOptNum(vf.maxShield, 'vanguardFlagship.maxShield', { min: 0, max: 1e6, fallback: 600 }),
          railcannonCharge: strictOptNum(vf.railcannonCharge, 'vanguardFlagship.railcannonCharge', { min: 0, max: 60, fallback: 0 }),
          destroyed: strictOptBool(vf.destroyed, 'vanguardFlagship.destroyed', false),
        };
      }
      activeOffworld = {
        actId: o.actId,
        tag: strictOptStr(o.tag, 'activeOffworld.tag', 64) || `offworld_${o.actId}_restored`,
        name: strictOptStr(o.name, 'activeOffworld.name', 48) || OFFWORLD_ACTS[o.actId].name,
        status,
        day: strictOptDay(o.day, 'activeOffworld.day') || 1,
        elapsed: strictOptNum(o.elapsed, 'activeOffworld.elapsed', { min: 0, max: 36000, fallback: 0 }),
        probeSite,
        spawnedCount: strictOptNum(o.spawnedCount, 'activeOffworld.spawnedCount', { min: 0, max: 100, integer: true, fallback: 0 }),
        remaining: strictOptNum(o.remaining, 'activeOffworld.remaining', { min: 0, max: 100, integer: true, fallback: 0 }),
        orbitalScout,
        vanguardFlagship,
        linkedOrbitalDescent: strictOptBool(o.linkedOrbitalDescent, 'activeOffworld.linkedOrbitalDescent', false),
      };
    }

    const normalized = {
      ...createDefaultRaidDirectorState(),
      version,
      threatScore,
      threatTier: getTierForThreat(threatScore).id,
      activeRaid,
      activeOffworld,
      completedActs,
      lastRaidDay,
      lastRaidTactic,
      lastOffworldResolveDay,
      nextRaidDay,
      totalRaidsTriggered,
      totalRaidsDefeated,
      noiseHeat,
    };
    return { ok: true, normalized };
  } catch (err) {
    return { ok: false, error: err?.message || 'invalid_raid_director_payload' };
  }
}

export function serializeRaidDirector(game) {
  const st = ensureRaidDirectorState(game);
  return {
    version: 1,
    threatScore: Math.round(Number.isFinite(st.threatScore) ? st.threatScore : 0),
    lastRaidDay: Number.isSafeInteger(st.lastRaidDay) && st.lastRaidDay >= 1 ? st.lastRaidDay : null,
    lastRaidTactic: VALID_RAID_TACTIC_SET.has(st.lastRaidTactic) ? st.lastRaidTactic : null,
    lastOffworldResolveDay: Number.isSafeInteger(st.lastOffworldResolveDay) && st.lastOffworldResolveDay >= 1 ? st.lastOffworldResolveDay : null,
    nextRaidDay: Math.max(1, Math.floor(Number.isFinite(st.nextRaidDay) ? st.nextRaidDay : 5)),
    totalRaidsTriggered: Math.max(0, Math.floor(Number.isFinite(st.totalRaidsTriggered) ? st.totalRaidsTriggered : 0)),
    totalRaidsDefeated: Math.max(0, Math.floor(Number.isFinite(st.totalRaidsDefeated) ? st.totalRaidsDefeated : 0)),
    noiseHeat: Number(clamp(Number.isFinite(st.noiseHeat) ? st.noiseHeat : 0, 0, 200).toFixed(2)),
    completedActs: st.completedActs.filter((a) => VALID_OFFWORLD_ACT_SET.has(a)),
    activeRaid: st.activeRaid && st.activeRaid.status === 'active'
      ? {
          id: st.activeRaid.id,
          tactic: st.activeRaid.tactic,
          name: st.activeRaid.name,
          status: st.activeRaid.status,
          day: Math.max(1, Math.floor(Number(st.activeRaid.day) || 1)),
          elapsed: Number(Math.max(0, Number(st.activeRaid.elapsed) || 0).toFixed(2)),
          delegatedPassSiegeTag: st.activeRaid.delegatedPassSiegeTag || null,
          passId: PASS_IDS.includes(st.activeRaid.passId) ? st.activeRaid.passId : null,
          spawnedCount: Math.max(0, Math.floor(Number(st.activeRaid.spawnedCount) || 0)),
          remaining: Math.max(0, Math.floor(Number(st.activeRaid.remaining) || 0)),
          kills: Math.max(0, Math.floor(Number(st.activeRaid.kills) || 0)),
          dropPods: Array.isArray(st.activeRaid.dropPods)
            ? st.activeRaid.dropPods.map((p) => ({
                id: p.id,
                x: Math.round(p.x),
                y: Math.round(p.y),
                tx: Math.floor(p.tx),
                ty: Math.floor(p.ty),
                radius: Math.round(p.radius || 52),
                timer: Number(Math.max(0, p.timer || 0).toFixed(2)),
                maxTimer: Number(Math.max(0.1, p.maxTimer || 4.0).toFixed(2)),
                landed: !!p.landed,
                intercepted: !!p.intercepted,
                enemyKinds: Array.isArray(p.enemyKinds) ? [...p.enemyKinds] : [],
                scale: Number((p.scale || 1.15).toFixed(2)),
              }))
            : [],
          artilleryIds: Array.isArray(st.activeRaid.artilleryIds)
            ? st.activeRaid.artilleryIds.filter((aid) => (typeof aid === 'string' && aid.trim().length > 0) || (typeof aid === 'number' && Number.isSafeInteger(aid) && aid >= 0))
            : [],
          artilleryTimer: Number(Math.max(0, Number(st.activeRaid.artilleryTimer) || 0).toFixed(2)),
          sapperDigTimer: Number(Math.max(0, Number(st.activeRaid.sapperDigTimer) || 0).toFixed(2)),
        }
      : null,
    activeOffworld: st.activeOffworld && st.activeOffworld.status === 'active'
      ? {
          actId: st.activeOffworld.actId,
          tag: st.activeOffworld.tag,
          name: st.activeOffworld.name,
          status: st.activeOffworld.status,
          day: Math.max(1, Math.floor(Number(st.activeOffworld.day) || 1)),
          elapsed: Number(Math.max(0, Number(st.activeOffworld.elapsed) || 0).toFixed(2)),
          probeSite: st.activeOffworld.probeSite
            ? {
                tx: Math.floor(Number(st.activeOffworld.probeSite.tx) || 0),
                ty: Math.floor(Number(st.activeOffworld.probeSite.ty) || 0),
                x: Math.round(Number(st.activeOffworld.probeSite.x) || 0),
                y: Math.round(Number(st.activeOffworld.probeSite.y) || 0),
              }
            : null,
          spawnedCount: Math.max(0, Math.floor(Number(st.activeOffworld.spawnedCount) || 0)),
          remaining: Math.max(0, Math.floor(Number(st.activeOffworld.remaining) || 0)),
          orbitalScout: st.activeOffworld.orbitalScout ? { ...st.activeOffworld.orbitalScout } : null,
          vanguardFlagship: st.activeOffworld.vanguardFlagship ? { ...st.activeOffworld.vanguardFlagship } : null,
          linkedOrbitalDescent: !!st.activeOffworld.linkedOrbitalDescent,
        }
      : null,
  };
}

function _rehydrateActiveRaidEnemies(surface, active) {
  if (!active || active.delegatedPassSiegeTag) return;
  const matched = [];
  for (const e of surface) {
    if (!e || !(Number(e.hp) > 0)) continue;
    if (e.waveTag === active.id || e._raidTag === active.id || e.raidId === active.id) {
      e.raidId = active.id;
      e._raidTag = active.id;
      e.waveTag = active.id;
      e.aggro = true;
      matched.push(e);
    }
  }
  if (matched.length === 0) return;

  // P1-06：读档后按战术确定性重建敌军专精字段（即使 _compactEnemies 仅保留了 id/name/waveTag）
  if (active.tactic === 'sapper_breach') {
    for (const e of matched) {
      e.aiRole = 'sapper';
      e.sapperCanDig = true;
      e.wallDmgMult = Math.max(2.4, Number(e.wallDmgMult) || 2.4);
    }
    active.sapperDigTimer = Number.isFinite(active.sapperDigTimer) ? Math.max(0, active.sapperDigTimer) : 0;
  } else if (active.tactic === 'artillery_siege') {
    const artIdSet = new Set(
      (Array.isArray(active.artilleryIds) ? active.artilleryIds : []).map((id) => String(id))
    );
    const isBatteryName = (name) => typeof name === 'string' && (name.includes('灵炮阵地') || name.includes('灵能重炮阵地'));
    let batteries = matched.filter(
      (e) => e.isArtillery === true
        || e.aiRole === 'artillery'
        || (e.id !== undefined && e.id !== null && artIdSet.has(String(e.id)))
        || isBatteryName(e.name)
    );
    // 仅在旧档/合成负载未携带 artilleryIds 时兜底推举首个匹配单位，避免将已被击毁炮阵的残余护卫误复生为炮阵
    if (batteries.length === 0 && artIdSet.size === 0) {
      batteries = [matched[0]];
    }
    const batteryRefSet = new Set(batteries);
    const syncedIds = [];
    for (const e of matched) {
      if (batteryRefSet.has(e)) {
        e.aiRole = 'artillery';
        e.isArtillery = true;
        e.artilleryRange = Math.max(980, Number(e.artilleryRange) || 980);
        e.speed = Math.min(Number(e.speed) || 12, 12);
        if ((typeof e.id === 'string' && e.id.trim()) || (typeof e.id === 'number' && Number.isSafeInteger(e.id) && e.id >= 0)) {
          syncedIds.push(e.id);
        }
      } else {
        e.aiRole = e.aiRole || 'artillery_guard';
      }
    }
    if (syncedIds.length > 0) {
      active.artilleryIds = syncedIds;
    }
    active.artilleryTimer = Number.isFinite(active.artilleryTimer) ? Math.max(0, active.artilleryTimer) : 4.5;
  } else if (active.tactic === 'drop_pod') {
    for (const e of matched) e.aiRole = e.aiRole || 'drop_trooper';
  } else if (active.tactic === 'noise_horde') {
    for (const e of matched) e.aiRole = e.aiRole || 'noise_hunter';
  } else if (active.tactic === 'pass_assault') {
    for (const e of matched) e.aiRole = e.aiRole || 'assault';
  }

  active.remaining = matched.length;
  active.spawnedCount = Math.max(active.spawnedCount, matched.length);
}

function _rehydrateActiveOffworldEnemies(surface, ev) {
  if (!ev || ev.status !== 'active' || !ev.tag) return;
  let count = 0;
  for (const e of surface) {
    if (!e || !(Number(e.hp) > 0)) continue;
    if (e.waveTag === ev.tag || e._raidTag === ev.tag || e._offworldAct === ev.actId) {
      e.waveTag = ev.tag;
      e._raidTag = ev.tag;
      e._offworldAct = ev.actId;
      e.isOffworldSentinel = true;
      e.aggro = true;
      count++;
    }
  }
  ev.remaining = count;
  if (count > 0) ev.spawnedCount = Math.max(ev.spawnedCount, count);
}

/** 原子化水合天机叙事导演（失败先抛 TypeError 绝不污染活态，旧档 null 净零复位，并自动恢复袭击敌军专精与天外哨兵标签！） */
export function hydrateRaidDirector(game, data = null) {
  if (!game || typeof game !== 'object') return null;
  if (data === null || data === undefined) {
    return resetRaidDirectorState(game);
  }
  const check = validateRaidDirectorPayload(data);
  if (!check.ok) {
    throw new TypeError(check.error || '[RaidDirector] Invalid raidDirector payload');
  }
  game.raidDirector = check.normalized;

  const surface = Array.isArray(game.enemies?.surface) ? game.enemies.surface : [];
  _rehydrateActiveRaidEnemies(surface, game.raidDirector.activeRaid);
  _rehydrateActiveOffworldEnemies(surface, game.raidDirector.activeOffworld);
  return game.raidDirector;
}

// 简洁别名导出（兼容统一调用约定 serialize/validate/hydrate/reset）
export {
  serializeRaidDirector as serialize,
  validateRaidDirectorPayload as validate,
  hydrateRaidDirector as hydrate,
  resetRaidDirectorState as reset,
};
