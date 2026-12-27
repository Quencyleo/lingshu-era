// 《灵枢纪元》多阶段生态 Boss 战与地面预警招式引擎
// 纯净无循环依赖架构（仅依赖 config.js 与 world.js），100% 原创国风招式、0 外部游戏原名、0 系统 Emoji。
// 支持 5 位世界与地宫 Boss 的双阶段招式轮转、4 类高辨识度可走位躲避预警（震地红圈/扇形吐息/猛冲破防/缝隙弹幕）、
// 撞岩或空冲 2.5s 破防眩晕（1.5× 增伤窗口）以及野区/矿洞主动召唤与安全区温和拦截。

import { TILE_SIZE, ENEMY_TYPES } from './config.js';
import * as World from './world.js';

export const BOSS_STAGGER_DAMAGE_MULT = 1.5;
export const BOSS_STAGGER_DURATION = 2.5;
export const BOSS_PATTERN_KINDS = Object.freeze([
  'slam_circle',
  'cone_breath',
  'line_charge',
  'ring_barrage',
]);

// 主动召唤物 -> 目标 Boss 与必掉魂核映射（与 ranchCatalog.js 冻结契约 100% 对齐）
export const BOSS_SUMMON_MAP = Object.freeze({
  boss_summon_bronze: Object.freeze({
    itemId: 'boss_summon_bronze',
    itemName: '青铜煞铃',
    bossTypeId: 'boss_bronze',
    coreId: 'boss_core_bronze',
    allowedLayers: Object.freeze(['surface', 'cavern']),
    announceText: '青铜煞铃震响荒野，青铜古煞王破土现身！',
  }),
  boss_summon_frost: Object.freeze({
    itemId: 'boss_summon_frost',
    itemName: '玄冰祭角',
    bossTypeId: 'boss_deerclops',
    coreId: 'boss_core_frost',
    allowedLayers: Object.freeze(['surface', 'cavern']),
    announceText: '玄冰祭角呼啸苍穹，昆仑独眼妖王踏霜降临！',
  }),
  boss_summon_dragon: Object.freeze({
    itemId: 'boss_summon_dragon',
    itemName: '地脉龙引香',
    bossTypeId: 'boss_crystal_dragon',
    coreId: 'boss_core_dragon',
    allowedLayers: Object.freeze(['surface', 'cavern']),
    announceText: '地脉龙引香青烟直冲云霄，地脉玄晶古龙王苏醒现世！',
  }),
  boss_talisman: Object.freeze({
    itemId: 'boss_talisman',
    itemName: '血煞召魔符',
    bossTypeId: 'boss_bronze',
    coreId: 'boss_core_bronze',
    allowedLayers: Object.freeze(['surface', 'cavern']),
    announceText: '血煞召魔符燃尽，青铜古煞王携煞气现身！',
  }),
});

// 全部 5 位生态/地宫/城主/星穹 Boss 的双阶段招式配置（Phase 1: 100%..55%，Phase 2: <55% 狂暴）
export const BOSS_PATTERN_CONFIGS = Object.freeze({
  boss_bronze: Object.freeze({
    id: 'boss_bronze',
    name: '青铜古煞王',
    element: 'fire',
    color: '#d4a652',
    accentColor: '#f59e0b',
    phase2Threshold: 0.55,
    phase2InvulnSec: 0.55,
    phase2SpeedMult: 1.16,
    phase2DmgMult: 1.15,
    phase2Roar: '古煞真身觉醒·煞印狂怒！',
    initialIdleCd: 1.15,
    phase1Cooldown: 1.65,
    phase2Cooldown: 1.15,
    phase1Pool: Object.freeze(['slam_circle', 'line_charge', 'ring_barrage']),
    phase2Pool: Object.freeze(['slam_circle', 'line_charge', 'cone_breath', 'ring_barrage']),
    moves: Object.freeze({
      slam_circle:  { windup: 1.10, p2Windup: 0.94, radius: 98,  dmgMult: 1.25, followDelay: 0.34, p2Echo: true,  label: '古铜震地' },
      cone_breath:  { windup: 0.95, p2Windup: 0.82, range: 185,  halfAngle: 0.56, dmgMult: 1.15, status: 'burn', label: '熔煞吐息' },
      line_charge:  { windup: 0.85, p2Windup: 0.74, length: 265, width: 46, speed: 600, dmgMult: 1.30, label: '青铜破阵冲撞' },
      ring_barrage: { windup: 0.58, p2Windup: 0.48, radius: 92,  count: 10, p2Waves: 2, gapCount: 2, gapAngle: 0.74, projSpeed: 185, dmgMult: 0.80, label: '古煞镇魂环' },
    }),
  }),

  boss_deerclops: Object.freeze({
    id: 'boss_deerclops',
    name: '昆仑独眼妖王',
    element: 'ice',
    color: '#7dd3fc',
    accentColor: '#38bdf8',
    phase2Threshold: 0.55,
    phase2InvulnSec: 0.55,
    phase2SpeedMult: 1.15,
    phase2DmgMult: 1.16,
    phase2Roar: '寒渊暴雪觉醒·冰封千里！',
    initialIdleCd: 1.10,
    phase1Cooldown: 1.60,
    phase2Cooldown: 1.12,
    phase1Pool: Object.freeze(['cone_breath', 'slam_circle', 'line_charge']),
    phase2Pool: Object.freeze(['cone_breath', 'line_charge', 'slam_circle', 'ring_barrage']),
    moves: Object.freeze({
      slam_circle:  { windup: 1.10, p2Windup: 0.95, radius: 108, dmgMult: 1.30, status: 'frost', p2Echo: true, label: '寒冰裂地砸' },
      cone_breath:  { windup: 0.95, p2Windup: 0.80, range: 210,  halfAngle: 0.62, dmgMult: 1.20, status: 'frost', label: '玄冰冻气吐息' },
      line_charge:  { windup: 0.85, p2Windup: 0.72, length: 280, width: 48, speed: 620, dmgMult: 1.35, label: '雪原狂奔撞击' },
      ring_barrage: { windup: 0.58, p2Windup: 0.48, radius: 96,  count: 10, p2Waves: 2, gapCount: 2, gapAngle: 0.76, projSpeed: 195, dmgMult: 0.82, label: '冰棱旋舞阵' },
    }),
  }),

  boss_lord: Object.freeze({
    id: 'boss_lord',
    name: '宗门镇守大将',
    element: 'fire',
    color: '#e0a038',
    accentColor: '#f97316',
    phase2Threshold: 0.55,
    phase2InvulnSec: 0.50,
    phase2SpeedMult: 1.18,
    phase2DmgMult: 1.14,
    phase2Roar: '镇城战意全开·万剑破军！',
    initialIdleCd: 1.00,
    phase1Cooldown: 1.50,
    phase2Cooldown: 1.05,
    phase1Pool: Object.freeze(['cone_breath', 'line_charge', 'slam_circle']),
    phase2Pool: Object.freeze(['line_charge', 'cone_breath', 'ring_barrage', 'slam_circle']),
    moves: Object.freeze({
      slam_circle:  { windup: 1.10, p2Windup: 0.92, radius: 92,  dmgMult: 1.20, p2Echo: false, label: '战将震岳踏' },
      cone_breath:  { windup: 0.95, p2Windup: 0.80, range: 190,  halfAngle: 0.58, dmgMult: 1.22, status: 'burn', label: '裂阵弧光剑气' },
      line_charge:  { windup: 0.85, p2Windup: 0.72, length: 270, width: 42, speed: 640, dmgMult: 1.28, label: '铁骑破军突进' },
      ring_barrage: { windup: 0.56, p2Windup: 0.46, radius: 88,  count: 10, p2Waves: 2, gapCount: 2, gapAngle: 0.72, projSpeed: 205, dmgMult: 0.78, label: '八方剑影轮' },
    }),
  }),

  boss_crystal_dragon: Object.freeze({
    id: 'boss_crystal_dragon',
    name: '地脉玄晶古龙王',
    element: 'ice',
    color: '#38bdf8',
    accentColor: '#7dd3fc',
    phase2Threshold: 0.55,
    phase2InvulnSec: 0.65,
    phase2SpeedMult: 1.16,
    phase2DmgMult: 1.18,
    phase2Roar: '地脉玄晶崩鸣·古龙真威觉醒！',
    initialIdleCd: 1.10,
    phase1Cooldown: 1.55,
    phase2Cooldown: 1.05,
    phase1Pool: Object.freeze(['cone_breath', 'ring_barrage', 'slam_circle', 'line_charge']),
    phase2Pool: Object.freeze(['cone_breath', 'ring_barrage', 'line_charge', 'slam_circle']),
    moves: Object.freeze({
      slam_circle:  { windup: 1.10, p2Windup: 0.94, radius: 112, dmgMult: 1.32, status: 'frost', p2Echo: true, label: '古龙震地裂晶' },
      cone_breath:  { windup: 0.95, p2Windup: 0.82, range: 225,  halfAngle: 0.60, dmgMult: 1.28, status: 'frost', label: '玄晶龙息横扫' },
      line_charge:  { windup: 0.85, p2Windup: 0.74, length: 300, width: 50, speed: 650, dmgMult: 1.38, label: '古龙裂空俯冲' },
      ring_barrage: { windup: 0.58, p2Windup: 0.48, radius: 102, count: 12, p2Waves: 2, gapCount: 2, gapAngle: 0.70, projSpeed: 205, dmgMult: 0.84, label: '星晶螺旋龙弹' },
    }),
  }),

  boss_cosmic_deity: Object.freeze({
    id: 'boss_cosmic_deity',
    name: '虚空星穹帝君',
    element: 'lightning',
    color: '#c084fc',
    accentColor: '#e879f9',
    phase2Threshold: 0.55,
    phase2InvulnSec: 0.65,
    phase2SpeedMult: 1.18,
    phase2DmgMult: 1.20,
    phase2Roar: '星穹法则颠覆·虚空裁决！',
    initialIdleCd: 1.05,
    phase1Cooldown: 1.45,
    phase2Cooldown: 0.98,
    phase1Pool: Object.freeze(['ring_barrage', 'slam_circle', 'cone_breath', 'line_charge']),
    phase2Pool: Object.freeze(['ring_barrage', 'cone_breath', 'line_charge', 'slam_circle']),
    moves: Object.freeze({
      slam_circle:  { windup: 1.10, p2Windup: 0.90, radius: 116, dmgMult: 1.35, status: 'burn', p2Echo: true, label: '星陨重力坍缩' },
      cone_breath:  { windup: 0.95, p2Windup: 0.80, range: 230,  halfAngle: 0.62, dmgMult: 1.30, status: 'burn', label: '虚空裂界光扇' },
      line_charge:  { windup: 0.85, p2Windup: 0.72, length: 310, width: 48, speed: 670, dmgMult: 1.40, label: '星穹瞬影穿刺' },
      ring_barrage: { windup: 0.56, p2Windup: 0.46, radius: 104, count: 12, p2Waves: 2, gapCount: 2, gapAngle: 0.68, projSpeed: 215, dmgMult: 0.86, label: '诸天星轮弹幕' },
    }),
  }),
});

let _summonBossSeq = 1;
let _telegraphSeq = 1;

function _clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function _normAngleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

// 守境山灵、深渊与巨神各有起手与二阶段轮次。共享状态机、碰墙破绽与预警契约。
function lineage(id, name, base, order, roar, tuning) {
  const parent = BOSS_PATTERN_CONFIGS[base];
  const moves = {};
  for (const [kind, move] of Object.entries(parent.moves)) {
    moves[kind] = Object.freeze({ ...move, ...(tuning[kind] || {}) });
  }
  const kinds = ['slam_circle','cone_breath','line_charge','ring_barrage'];
  const pool = digits => Object.freeze([...digits].map(n=>kinds[Number(n)]));
  return Object.freeze({ ...parent, id, name, phase2Roar:roar, moves:Object.freeze(moves),
    phase1Pool:pool(order[0]),phase2Pool:pool(order[1]) });
}
const HERITAGE = Object.freeze({
  guardian_frost_stag: lineage('guardian_frost_stag','霜角天鹿','boss_deerclops',['232','2313'],'霜角开花，冰棱回旋！',{
    line_charge:{label:'角锋穿雪',width:38,length:320}, ring_barrage:{label:'琼枝飞雪',count:14,gapCount:3,gapAngle:0.9} }),
  guardian_furnace_rhino: lineage('guardian_furnace_rhino','吞炉玄犀','boss_bronze',['220','2021'],'炉心沸腾，岩甲赤裂！',{
    line_charge:{label:'犀角破炉',width:70,length:310,windup:1.08},slam_circle:{label:'怒焰踏地',radius:125} }),
  guardian_hundred_eye: lineage('guardian_hundred_eye','百目遗傀','boss_cosmic_deity',['313','3310'],'百瞳齐开，光网合拢！',{
    ring_barrage:{label:'百瞳光网',count:20,gapCount:4,gapAngle:0.68,projSpeed:160},cone_breath:{label:'凝视',halfAngle:0.29,range:320} }),
  guardian_spring_salamander: lineage('guardian_spring_salamander','负泉巨螈','boss_deerclops',['130','0313'],'山泉倒涌，踏浪回潮！',{
    cone_breath:{label:'冷泉喷涌',halfAngle:0.9,range:152},slam_circle:{label:'泉眼涌潮',followDelay:0.58,radius:84} }),
  forgotten_beast: lineage('forgotten_beast','深渊遗忘巨兽','boss_crystal_dragon',['020','0120'],'深渊回响，余震将至！',{
    slam_circle:{label:'地心回响',radius:124,p2Echo:true,followDelay:0.55},line_charge:{label:'裂岩扑击',width:50,length:172} }),
  titan_mountain_ape: lineage('titan_mountain_ape','移山巨猿','boss_bronze',['020','0203'],'镇岳撼地，碎峰如雨！',{
    slam_circle:{label:'镇岳坠拳',radius:156,windup:1.25,p2Windup:1.04},ring_barrage:{label:'碎峰石雨',count:9,projSpeed:220} }),
  titan_sea_leviathan: lineage('titan_sea_leviathan','跨海沧龙','boss_deerclops',['321','1231'],'海潮反卷，寒流封岸！',{
    cone_breath:{label:'沧海寒流',range:276,halfAngle:0.49},line_charge:{label:'踏浪行舟',width:84,length:330,windup:1.1} }),
  titan_magma_colossus: lineage('titan_magma_colossus','焚天熔岩巨像','boss_bronze',['010','1013'],'地火喷薄，熔岩落雨！',{
    cone_breath:{label:'熔流横扫',range:228,halfAngle:0.8},slam_circle:{label:'炽热裂谷',radius:140},ring_barrage:{label:'迸裂火山',count:16,gapCount:3} }),
});

export function encounterPattern(id) {
  return Object.hasOwn(HERITAGE,id) ? HERITAGE[id]
    : Object.hasOwn(BOSS_PATTERN_CONFIGS,id) ? BOSS_PATTERN_CONFIGS[id] : null;
}

function _getConfigForBoss(boss) {
  return encounterPattern(boss?.typeId || boss?.id || '') || BOSS_PATTERN_CONFIGS.boss_bronze;
}

function _getActiveWorld(game, layer = null) {
  if (!game) return null;
  const targetLayer = layer || game.activeLayer || 'surface';
  if (game.worlds && game.worlds[targetLayer]) return game.worlds[targetLayer];
  if (typeof game.getCurrentWorld === 'function') return game.getCurrentWorld();
  return game.worlds?.surface || null;
}

function _getActiveEnemies(game, layer = null) {
  if (!game) return [];
  if (layer && Array.isArray(game.enemies?.[layer])) return game.enemies[layer];
  if (typeof game.getCurrentEnemies === 'function') {
    const arr = game.getCurrentEnemies();
    if (Array.isArray(arr)) return arr;
  }
  const activeLayer = layer || game.activeLayer || 'surface';
  if (Array.isArray(game.enemies?.[activeLayer])) return game.enemies[activeLayer];
  if (Array.isArray(game.enemies)) return game.enemies;
  return [];
}

function _isSolidChargeBlocker(world, tx, ty) {
  if (!world) return false;
  if (!world.isInfinite && (tx < 0 || ty < 0 || tx >= (world.width || 0) || ty >= (world.height || 0))) {
    return true;
  }
  const tile = World.getTile(world, tx, ty, false);
  if (!tile) return true;
  if (World.hasMountainRock(tile)) return true;
  if (tile.ground === 'ruin_wall' || tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat' || tile.ground === 'void_space') {
    return true;
  }
  if (tile.building && Number(tile.building.hp ?? 1) > 0) {
    const id = tile.building.id;
    if (id === 'brick_wall' || id === 'wood_wall' || id === 'stone_wall' || id === 'jade_wall' || id === 'iron_wall' || id === 'fortress_gate' || id === 'pass_gatehouse' || id === 'sect_palace') {
      return true;
    }
  }
  return false;
}

function _applyDamageToTarget(game, boss, target, rawDmg, status = null, knockback = 180) {
  if (!target || Number(target.hp ?? 0) <= 0) return 0;
  if (target === game?.player && game?._devGodMode) return 0;

  const dmg = Math.max(1, Math.round(Number(rawDmg) || 10));
  if (target === game?.player && typeof game?.damagePlayer === 'function') {
    game.damagePlayer(dmg, { source: boss, element: status || 'boss' });
  } else {
    target.hp = Math.max(0, Number(target.hp || 0) - dmg);
    target.hitFlash = 0.22;
  }

  // 击退与元素异常（冰缓 / 灼烧）
  if (knockback > 0 && Number.isFinite(target.x) && Number.isFinite(boss?.x)) {
    const dx = target.x - boss.x;
    const dy = target.y - boss.y;
    const len = Math.hypot(dx, dy) || 1;
    target.kbVx = (Number(target.kbVx) || 0) + (dx / len) * knockback;
    target.kbVy = (Number(target.kbVy) || 0) + (dy / len) * knockback;
  }
  if (status === 'frost') {
    target.frostSlowTimer = Math.max(Number(target.frostSlowTimer) || 0, 2.4);
  } else if (status === 'burn') {
    target.burnTimer = Math.max(Number(target.burnTimer) || 0, 2.6);
  }
  return dmg;
}

/**
 * 为 Boss 初始化多阶段生态招式状态机（幂等安全，可直接挂于 boss.bossPattern）。
 */
export function initBossPatternState(boss) {
  if (!boss || typeof boss !== 'object') return null;
  const cfg = _getConfigForBoss(boss);
  const existing = boss.bossPattern;
  if (existing && existing.configId === cfg.id && existing.initialized) {
    return existing;
  }

  const st = {
    initialized: true,
    configId: cfg.id,
    phase: Number(boss.phase) >= 2 ? 2 : 1,
    state: 'idle', // 'idle' | 'phase_transition' | 'windup' | 'active' | 'recover' | 'staggered'
    cooldown: cfg.initialIdleCd,
    moveIndex: 0,
    lastPattern: null,
    activeMove: null, // { kind, timer, maxTimer, ... }
    staggerTimer: Math.max(0, Number(boss.staggerTimer) || 0),
    invulnTimer: Math.max(0, Number(boss.phaseInvulnTimer) || 0),
    telegraph: null,
    echoSlam: null,
    barrageWavesLeft: 0,
    barrageWaveCd: 0,
    barrageAngleOffset: 0,
    totalPatternsExecuted: 0,
    staggersTriggered: 0,
  };
  boss.bossPattern = st;
  boss.isBoss = true;
  if (!Number.isFinite(Number(boss.phase))) boss.phase = st.phase;
  if (!Number.isFinite(Number(boss.staggerTimer))) boss.staggerTimer = st.staggerTimer;
  return st;
}

/**
 * 判定 Boss 当前是否处于破防眩晕状态（受伤害 1.5×）。
 */
export function isBossStaggered(boss) {
  if (!boss || typeof boss !== 'object') return false;
  return (Number(boss.staggerTimer) || 0) > 0 || (Number(boss.bossPattern?.staggerTimer) || 0) > 0;
}

/**
 * 判定 Boss 当前是否处于二阶段转换瞬间无敌微顿。
 */
export function isBossInvulnerable(boss) {
  if (!boss || typeof boss !== 'object') return false;
  return (Number(boss.phaseInvulnTimer) || 0) > 0 || (Number(boss.bossPattern?.invulnTimer) || 0) > 0;
}

/**
 * 获取 Boss 当前承伤倍率（二阶段转场微顿 0×，破防眩晕 1.5×，常态 1.0×）。
 */
export function getBossDamageMultiplier(boss) {
  if (isBossInvulnerable(boss)) return 0;
  if (isBossStaggered(boss)) return BOSS_STAGGER_DAMAGE_MULT;
  return 1.0;
}

function _enterBossStagger(game, boss, st, reason = 'charge_stagger') {
  const dur = BOSS_STAGGER_DURATION;
  st.state = 'staggered';
  st.staggerTimer = dur;
  st.activeMove = null;
  st.telegraph = null;
  st.staggersTriggered += 1;

  boss.staggerTimer = dur;
  boss.vulnerableTimer = Math.max(Number(boss.vulnerableTimer) || 0, dur);
  boss.stunTimer = Math.max(Number(boss.stunTimer) || 0, dur);
  boss.state = '破防眩晕';

  const msg = reason === 'wall_impact' ? '撞岩破防 1.5×' : '力竭破防 1.5×';
  game?.addScreenShake?.(reason === 'wall_impact' ? 9.0 : 5.5);
  game?.effects?.push?.({
    type: 'shockwave',
    x: boss.x,
    y: boss.y,
    radius: 112,
    life: 0.45,
    maxLife: 0.45,
    color: '#e0a038',
  });
  game?.spawnParticles?.(boss.x, boss.y, '#e0a038', 18);
  game?.spawnFloat?.(boss.x, boss.y - 36, msg, '#fde68a');
  game?.audio?.play?.('crit_crunch');
}

function _triggerPhase2Transition(game, boss, st, cfg) {
  st.phase = 2;
  st.state = 'phase_transition';
  st.invulnTimer = cfg.phase2InvulnSec;
  st.activeMove = null;
  st.telegraph = null;
  st.echoSlam = null;
  st.barrageWavesLeft = 0;
  st.cooldown = 0.55;

  boss.phase = 2;
  boss.enraged = true;
  boss.phaseInvulnTimer = cfg.phase2InvulnSec;
  boss.staggerTimer = 0;
  st.staggerTimer = 0;
  if (!boss._bossPatternP2Scaled) {
    boss._bossPatternP2Scaled = true;
    boss.speed = Math.round((Number(boss.speed) || 88) * cfg.phase2SpeedMult);
    boss.dmg = Math.round((Number(boss.dmg) || 38) * cfg.phase2DmgMult);
  }

  game?.effects?.push?.({
    type: 'shockwave',
    x: boss.x,
    y: boss.y,
    radius: 215,
    life: 0.65,
    maxLife: 0.65,
    color: cfg.color,
  });
  game?.effects?.push?.({
    type: 'shockwave',
    x: boss.x,
    y: boss.y,
    radius: 135,
    life: 0.46,
    maxLife: 0.46,
    color: cfg.accentColor,
  });
  game?.spawnParticles?.(boss.x, boss.y, cfg.color, 26);
  game?.addScreenShake?.(9.5);
  game?.spawnFloat?.(boss.x, boss.y - 44, cfg.phase2Roar, cfg.color);
  game?.audio?.play?.('boss_phase2');
  game?.toast?.(`【二阶段狂暴】${boss.name || cfg.name} 血量跌破 55%，招式提速，注意地面预警与冲锋破防时机！`, 'warn');
  game?.addLog?.(`【二阶段】${boss.name || cfg.name} 进入狂暴形态，请走位躲避预警招式。`, 'warn');
}

function _pickNextPattern(st, cfg, distToTarget, forcedPattern = null) {
  if (forcedPattern && BOSS_PATTERN_KINDS.includes(forcedPattern)) {
    return forcedPattern;
  }
  const pool = st.phase >= 2 ? cfg.phase2Pool : cfg.phase1Pool;
  // 确定性轮转为主，同时按距离智能规避远距离空挥近身扇击
  const len = pool.length;
  for (let offset = 0; offset < len; offset++) {
    const idx = (st.moveIndex + offset) % len;
    const cand = pool[idx];
    if (len > 1 && cand === st.lastPattern && offset === 0) continue;
    if (cand === 'cone_breath' && distToTarget > 270 && offset < len - 1) continue;
    st.moveIndex = (idx + 1) % len;
    return cand;
  }
  const picked = pool[st.moveIndex % len];
  st.moveIndex = (st.moveIndex + 1) % len;
  return picked;
}

function _emitRingBarrageWave(game, boss, cfg, spec, baseAngle, isPhase2) {
  if (!game) return 0;
  if (!Array.isArray(game.projectiles)) game.projectiles = [];
  const count = Math.max(6, spec.count || 10);
  const gapCount = Math.max(1, spec.gapCount || 2);
  const halfGap = (spec.gapAngle || 0.72) * 0.5;
  const spd = (spec.projSpeed || 195) * (isPhase2 ? 1.12 : 1.0);
  const dmg = Math.round((Number(boss.dmg) || 36) * (spec.dmgMult || 0.8));

  // 生成带清晰安全通道角的环状弹幕（每个安全扇区内不发射弹丸，保证纯步行可躲！）
  const gapCenters = [];
  for (let g = 0; g < gapCount; g++) {
    gapCenters.push(baseAngle + (g / gapCount) * Math.PI * 2);
  }

  let emitted = 0;
  for (let i = 0; i < count; i++) {
    const ang = baseAngle + (i / count) * Math.PI * 2;
    let inSafeGap = false;
    for (let g = 0; g < gapCenters.length; g++) {
      if (_normAngleDiff(ang, gapCenters[g]) < halfGap) {
        inSafeGap = true;
        break;
      }
    }
    if (inSafeGap) continue;

    game.projectiles.push({
      from: 'enemy',
      x: boss.x,
      y: boss.y,
      sourceEnemy: boss,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      dmg,
      life: 2.2,
      color: cfg.color,
      kind: cfg.element === 'ice' ? 'ice_shard' : 'orb',
      fromBossPattern: 'ring_barrage',
    });
    emitted++;
  }
  game.audio?.play?.('boss_cast');
  return emitted;
}

function _startPattern(game, boss, target, st, cfg, kind) {
  const isP2 = st.phase >= 2;
  const spec = cfg.moves[kind] || cfg.moves.slam_circle;
  const windup = isP2 ? (spec.p2Windup || spec.windup * 0.86) : spec.windup;
  const ang = Math.atan2((target.y || 0) - (boss.y || 0), (target.x || 0) - (boss.x || 0));
  const layer = boss.layer || game?.activeLayer || 'surface';
  const tgId = `bpat_${_telegraphSeq++}`;

  st.lastPattern = kind;
  st.state = 'windup';
  st.totalPatternsExecuted += 1;

  if (kind === 'slam_circle') {
    const r = spec.radius || 98;
    const dist = Math.hypot((target.x || 0) - (boss.x || 0), (target.y || 0) - (boss.y || 0));
    const clampDist = Math.min(dist, 220);
    const sx = boss.x + Math.cos(ang) * clampDist;
    const sy = boss.y + Math.sin(ang) * clampDist;
    const tg = {
      id: tgId,
      kind: 'slam_circle',
      patternId: 'slam_circle',
      shape: 'circle',
      type: 'circle',
      x: sx,
      y: sy,
      radius: r,
      timer: windup,
      maxTimer: windup,
      element: cfg.element,
      color: cfg.color,
      label: spec.label,
      bossId: boss.id,
      bossName: boss.name || cfg.name,
      layer,
      visualOnly: true,
      isWarningOnly: true,
      suppressDisplacement: true,
      managedByBossPatterns: true,
    };
    st.activeMove = { kind, x: sx, y: sy, radius: r, timer: windup, maxTimer: windup, spec };
    st.telegraph = tg;
  } else if (kind === 'cone_breath') {
    const range = spec.range || 195;
    const halfAngle = spec.halfAngle || 0.58;
    const tg = {
      id: tgId,
      kind: 'cone_breath',
      patternId: 'cone_breath',
      shape: 'cone',
      type: 'cone',
      x: boss.x,
      y: boss.y,
      angle: ang,
      halfAngle,
      spread: halfAngle * 2,
      range,
      radius: range,
      timer: windup,
      maxTimer: windup,
      element: cfg.element,
      color: cfg.color,
      label: spec.label,
      bossId: boss.id,
      bossName: boss.name || cfg.name,
      layer,
      visualOnly: true,
      isWarningOnly: true,
      suppressDisplacement: true,
      managedByBossPatterns: true,
    };
    st.activeMove = { kind, x: boss.x, y: boss.y, angle: ang, halfAngle, range, timer: windup, maxTimer: windup, spec };
    st.telegraph = tg;
  } else if (kind === 'line_charge') {
    const len = spec.length || 270;
    const width = spec.width || 46;
    const x2 = boss.x + Math.cos(ang) * len;
    const y2 = boss.y + Math.sin(ang) * len;
    const tg = {
      id: tgId,
      kind: 'line_charge',
      patternId: 'line_charge',
      shape: 'rail',
      type: 'rail',
      x: boss.x,
      y: boss.y,
      x1: boss.x,
      y1: boss.y,
      x2,
      y2,
      angle: ang,
      length: len,
      width,
      timer: windup,
      maxTimer: windup,
      element: cfg.element,
      color: cfg.color,
      label: spec.label,
      bossId: boss.id,
      bossName: boss.name || cfg.name,
      layer,
      visualOnly: true,
      isWarningOnly: true,
      suppressDisplacement: true,
      managedByBossPatterns: true,
    };
    st.activeMove = {
      kind,
      angle: ang,
      cos: Math.cos(ang),
      sin: Math.sin(ang),
      length: len,
      width,
      speed: (spec.speed || 620) * (isP2 ? 1.12 : 1.0),
      traveled: 0,
      hitTarget: false,
      timer: windup,
      maxTimer: windup,
      spec,
    };
    st.telegraph = tg;
  } else {
    // ring_barrage
    const r = spec.radius || 94;
    const tg = {
      id: tgId,
      kind: 'ring_barrage',
      patternId: 'ring_barrage',
      shape: 'ring',
      type: 'ring',
      x: boss.x,
      y: boss.y,
      radius: r,
      innerRadius: 34,
      timer: windup,
      maxTimer: windup,
      element: cfg.element,
      color: cfg.color,
      label: spec.label,
      bossId: boss.id,
      bossName: boss.name || cfg.name,
      layer,
      visualOnly: true,
      isWarningOnly: true,
      suppressDisplacement: true,
      managedByBossPatterns: true,
    };
    st.activeMove = { kind: 'ring_barrage', baseAngle: ang, timer: windup, maxTimer: windup, spec };
    st.telegraph = tg;
  }

  boss.state = spec.label || '蓄力大招';
  game?.spawnFloat?.(boss.x, boss.y - 34, spec.label || '蓄力预警', cfg.accentColor);
}

/**
 * 每帧推进 Boss 双阶段生态招式状态机：
 * - 跌破 55% 气血触发 Phase 2 转场无敌微顿 + 怒吼冲击波；
 * - 推进 4 类地面预警招式（slam_circle / cone_breath / line_charge / ring_barrage）；
 * - `line_charge` 撞岩/撞墙或空冲结束进入 2.5s 破防眩晕（受伤害 1.5×）。
 * 返回结构化帧事件，便于 entities.js 决定是否跳过常规追踪位移。
 */
export function updateBossPattern(game, boss, target, dt = 0.016, opts = {}) {
  if (!boss || Number(boss.hp ?? 0) <= 0) {
    return { handled: false, state: 'dead', phase: 1, staggered: false, invulnerable: false, damageDealt: 0, event: null };
  }

  const st = initBossPatternState(boss);
  const cfg = _getConfigForBoss(boss);
  const safeDt = _clamp(Number(dt) || 0.016, 0.001, 0.12);
  let damageDealt = 0;
  let event = null;

  // 1) 检查 Phase 2 狂暴转换（< 55% HP）
  const hpRatio = boss.maxHp > 0 ? (boss.hp / boss.maxHp) : 1;
  if (st.phase === 1 && hpRatio < cfg.phase2Threshold) {
    _triggerPhase2Transition(game, boss, st, cfg);
    return {
      handled: true,
      state: st.state,
      phase: st.phase,
      staggered: false,
      invulnerable: true,
      damageDealt: 0,
      event: 'phase2_triggered',
    };
  }

  // 2) 二阶段转换无敌微顿计时
  if (st.invulnTimer > 0) {
    st.invulnTimer = Math.max(0, st.invulnTimer - safeDt);
    boss.phaseInvulnTimer = st.invulnTimer;
    if (st.invulnTimer <= 0 && st.state === 'phase_transition') {
      st.state = 'idle';
    }
    return {
      handled: true,
      state: st.state,
      phase: st.phase,
      staggered: false,
      invulnerable: st.invulnTimer > 0,
      damageDealt: 0,
      event: st.invulnTimer > 0 ? 'phase_transition' : 'phase_transition_end',
    };
  }

  // 3) 破防眩晕（2.5s，受伤害 1.5×）
  if (st.staggerTimer > 0) {
    st.staggerTimer = Math.max(0, st.staggerTimer - safeDt);
    boss.staggerTimer = st.staggerTimer;
    if (st.staggerTimer <= 0) {
      st.state = 'idle';
      st.cooldown = st.phase >= 2 ? cfg.phase2Cooldown * 0.75 : cfg.phase1Cooldown * 0.8;
      boss.state = '警戒中';
      event = 'stagger_ended';
    }
    return {
      handled: true,
      state: st.state,
      phase: st.phase,
      staggered: st.staggerTimer > 0,
      invulnerable: false,
      damageDealt: 0,
      event,
    };
  }

  // 4) 处理 Phase 2 延迟余震圈或二波螺旋弹幕
  if (st.echoSlam) {
    st.echoSlam.timer -= safeDt;
    if (st.echoSlam.telegraph) st.echoSlam.telegraph.timer = Math.max(0, st.echoSlam.timer);
    if (st.echoSlam.timer <= 0) {
      const es = st.echoSlam;
      st.echoSlam = null;
      if (target && Math.hypot((target.x || 0) - es.x, (target.y || 0) - es.y) <= es.radius + 14) {
        damageDealt += _applyDamageToTarget(game, boss, target, es.dmg, es.status, 170);
      }
      game?.effects?.push?.({ type: 'shockwave', x: es.x, y: es.y, radius: es.radius, life: 0.42, maxLife: 0.42, color: cfg.color });
      game?.addScreenShake?.(6.5);
    }
  }

  if (st.barrageWavesLeft > 0) {
    st.barrageWaveCd -= safeDt;
    if (st.barrageWaveCd <= 0) {
      st.barrageWavesLeft -= 1;
      st.barrageAngleOffset += 0.34;
      _emitRingBarrageWave(game, boss, cfg, cfg.moves.ring_barrage, st.barrageAngleOffset, st.phase >= 2);
      st.barrageWaveCd = 0.36;
    }
  }

  // 5) 蓄力预警阶段 (windup)
  if (st.state === 'windup' && st.activeMove) {
    const mv = st.activeMove;
    mv.timer = Math.max(0, mv.timer - safeDt);
    if (st.telegraph) {
      st.telegraph.timer = mv.timer;
      if (mv.kind === 'cone_breath' || mv.kind === 'ring_barrage') {
        st.telegraph.x = boss.x;
        st.telegraph.y = boss.y;
      }
    }

    if (mv.timer <= 0) {
      st.telegraph = null;
      if (mv.kind === 'slam_circle') {
        const dmg = Math.round((Number(boss.dmg) || 36) * (mv.spec.dmgMult || 1.25));
        if (target && Math.hypot((target.x || 0) - mv.x, (target.y || 0) - mv.y) <= mv.radius + 14) {
          damageDealt += _applyDamageToTarget(game, boss, target, dmg, mv.spec.status || null, 220);
        }
        game?.effects?.push?.({ type: 'shockwave', x: mv.x, y: mv.y, radius: mv.radius, life: 0.48, maxLife: 0.48, color: cfg.color });
        game?.spawnParticles?.(mv.x, mv.y, cfg.color, 20);
        game?.addScreenShake?.(8.5);
        game?.audio?.play?.('boss_slam');

        // Phase 2 追加一处可躲避的偏移余震圈
        if (st.phase >= 2 && mv.spec.p2Echo && target) {
          const ex = Number.isFinite(target.x) ? target.x : mv.x + 64;
          const ey = Number.isFinite(target.y) ? target.y : mv.y;
          const eWind = 0.72;
          const eRad = Math.round(mv.radius * 0.84);
          st.echoSlam = {
            x: ex,
            y: ey,
            radius: eRad,
            dmg: Math.round(dmg * 0.85),
            status: mv.spec.status || null,
            timer: eWind,
            telegraph: {
              id: `bpat_${_telegraphSeq++}`,
              kind: 'slam_circle',
              patternId: 'slam_circle',
              shape: 'circle',
              type: 'circle',
              x: ex,
              y: ey,
              radius: eRad,
              timer: eWind,
              maxTimer: eWind,
              element: cfg.element,
              color: cfg.accentColor,
              label: '余震裂地',
              bossId: boss.id,
              bossName: boss.name || cfg.name,
              layer: boss.layer || game?.activeLayer || 'surface',
              visualOnly: true,
              isWarningOnly: true,
              suppressDisplacement: true,
              managedByBossPatterns: true,
            },
          };
        }

        st.activeMove = null;
        st.state = 'idle';
        st.cooldown = st.phase >= 2 ? cfg.phase2Cooldown : cfg.phase1Cooldown;
        event = 'slam_detonated';
      } else if (mv.kind === 'cone_breath') {
        const dmg = Math.round((Number(boss.dmg) || 36) * (mv.spec.dmgMult || 1.2));
        if (target) {
          const dx = (target.x || 0) - boss.x;
          const dy = (target.y || 0) - boss.y;
          const dist = Math.hypot(dx, dy);
          const angToT = Math.atan2(dy, dx);
          if (dist <= mv.range + 12 && _normAngleDiff(angToT, mv.angle) <= mv.halfAngle + 0.06) {
            damageDealt += _applyDamageToTarget(game, boss, target, dmg, mv.spec.status || null, 190);
          }
        }
        game?.effects?.push?.({
          type: 'cone_blast',
          x: boss.x,
          y: boss.y,
          angle: mv.angle,
          halfAngle: mv.halfAngle,
          range: mv.range,
          life: 0.34,
          maxLife: 0.34,
          color: cfg.color,
        });
        game?.spawnParticles?.(
          boss.x + Math.cos(mv.angle) * (mv.range * 0.45),
          boss.y + Math.sin(mv.angle) * (mv.range * 0.45),
          cfg.color,
          20,
        );
        game?.addScreenShake?.(6.0);
        game?.audio?.play?.('boss_breath');

        st.activeMove = null;
        st.state = 'idle';
        st.cooldown = st.phase >= 2 ? cfg.phase2Cooldown : cfg.phase1Cooldown;
        event = 'cone_detonated';
      } else if (mv.kind === 'line_charge') {
        // 预警结束进入高速突进阶段（绝不在 windup 提前瞬移！）
        st.state = 'active';
        boss.state = '猛冲突进';
        game?.audio?.play?.('boss_charge');
        event = 'charge_started';
      } else if (mv.kind === 'ring_barrage') {
        _emitRingBarrageWave(game, boss, cfg, mv.spec, mv.baseAngle, st.phase >= 2);
        if (st.phase >= 2 && (mv.spec.p2Waves || 1) > 1) {
          st.barrageWavesLeft = (mv.spec.p2Waves || 2) - 1;
          st.barrageWaveCd = 0.36;
          st.barrageAngleOffset = mv.baseAngle;
        }
        st.activeMove = null;
        st.state = 'idle';
        st.cooldown = st.phase >= 2 ? cfg.phase2Cooldown : cfg.phase1Cooldown;
        event = 'barrage_fired';
      }
    }

    return {
      handled: true,
      state: st.state,
      phase: st.phase,
      staggered: false,
      invulnerable: false,
      damageDealt,
      event,
    };
  }

  // 6) 高速冲锋执行阶段 (active line_charge)
  if (st.state === 'active' && st.activeMove?.kind === 'line_charge') {
    const mv = st.activeMove;
    const world = _getActiveWorld(game, boss.layer || game?.activeLayer);
    const totalStep = Math.min(mv.length - mv.traveled, mv.speed * safeDt);
    const substeps = Math.max(1, Math.min(12, Math.ceil(totalStep / 12)));
    const subDist = totalStep / substeps;

    let hitWall = false;
    for (let s = 0; s < substeps; s++) {
      const nx = boss.x + mv.cos * subDist;
      const ny = boss.y + mv.sin * subDist;
      const ntx = Math.floor(nx / TILE_SIZE);
      const nty = Math.floor(ny / TILE_SIZE);
      if (world && _isSolidChargeBlocker(world, ntx, nty)) {
        hitWall = true;
        break;
      }
      boss.x = nx;
      boss.y = ny;
      mv.traveled += subDist;

      if (!mv.hitTarget && target && Math.hypot((target.x || 0) - boss.x, (target.y || 0) - boss.y) <= (mv.width * 0.5 + 14)) {
        mv.hitTarget = true;
        const dmg = Math.round((Number(boss.dmg) || 36) * (mv.spec.dmgMult || 1.32));
        damageDealt += _applyDamageToTarget(game, boss, target, dmg, mv.spec.status || null, 280);
      }
    }

    if (hitWall) {
      _enterBossStagger(game, boss, st, 'wall_impact');
      return {
        handled: true,
        state: st.state,
        phase: st.phase,
        staggered: true,
        invulnerable: false,
        damageDealt,
        event: 'charge_wall_stagger',
      };
    }

    if (mv.traveled >= mv.length - 1) {
      if (!mv.hitTarget) {
        // 玩家成功走位闪避空冲：Boss 收势不及进入 2.5s 破防眩晕窗口！
        _enterBossStagger(game, boss, st, 'missed_charge');
        event = 'charge_miss_stagger';
      } else {
        st.activeMove = null;
        st.state = 'idle';
        st.cooldown = st.phase >= 2 ? cfg.phase2Cooldown : cfg.phase1Cooldown;
        boss.state = '警戒中';
        event = 'charge_hit_complete';
      }
    }

    return {
      handled: true,
      state: st.state,
      phase: st.phase,
      staggered: isBossStaggered(boss),
      invulnerable: false,
      damageDealt,
      event,
    };
  }

  // 7) 冷却待机阶段：就绪且目标在战圈内时开启下一记预警大招
  if (!target || Number(target.hp ?? 0) <= 0) {
    return { handled: false, state: 'idle', phase: st.phase, staggered: false, invulnerable: false, damageDealt: 0, event: null };
  }

  st.cooldown = Math.max(0, st.cooldown - safeDt);
  const distToTarget = Math.hypot((target.x || 0) - (boss.x || 0), (target.y || 0) - (boss.y || 0));
  if (st.cooldown <= 0 && (distToTarget <= 460 || opts.forcePattern)) {
    const nextKind = _pickNextPattern(st, cfg, distToTarget, opts.forcePattern || null);
    _startPattern(game, boss, target, st, cfg, nextKind);
    return {
      handled: true,
      state: st.state,
      phase: st.phase,
      staggered: false,
      invulnerable: false,
      damageDealt: 0,
      event: `started_${nextKind}`,
      patternKind: nextKind,
    };
  }

  return {
    handled: false,
    state: 'idle',
    phase: st.phase,
    staggered: false,
    invulnerable: false,
    damageDealt,
    event: null,
  };
}

/**
 * 收集当前活跃图层全部存活 Boss 的规范地面预警描述列表（直接喂给 renderer.js `_renderTelegraphs` 或独立渲染）。
 */
export function getActiveBossTelegraphs(game) {
  if (!game) return [];
  const activeLayer = game.activeLayer || 'surface';
  const enemies = _getActiveEnemies(game, activeLayer);
  const out = [];

  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (!en || Number(en.hp ?? 0) <= 0) continue;
    if (game.multiplayer?.connected && !game.multiplayer.isHost && Array.isArray(en._netHints?.parts)) {
      for (const part of en._netHints.parts) {
        if (!(part.timer>0) || part.layer!==activeLayer) continue;
        // 客机仍有本地玩家的旧首领预警时，只合并重合的图形。
        const local=en.bossPattern?.telegraph;
        if (local?.shape===part.shape && local.timer>0 && Math.abs(local.timer-part.timer)<0.2 &&
            Math.hypot(local.x-part.x,local.y-part.y)<8 && Math.abs((local.angle||0)-part.angle)<0.06) continue;
        out.push({...part, progress:_clamp(1-part.timer/part.maxTimer,0,1)});
      }
    }
    if (en._tell?.timer > 0 && !(en.stunTimer > 0) && en.aggro && Array.isArray(en._tell.parts)) {
      for (const part of en._tell.parts) {
        if (part.layer !== activeLayer) continue;
        out.push({ ...part, timer:en._tell.timer, progress:_clamp(1-en._tell.timer/part.maxTimer,0,1) });
      }
    }
    const st = en.bossPattern;
    if (!st) continue;

    if (st.telegraph && Number(st.telegraph.timer) > 0) {
      const tg = st.telegraph;
      const total = Math.max(0.1, Number(tg.maxTimer) || 1);
      out.push({
        ...tg,
        progress: _clamp(1 - tg.timer / total, 0, 1),
      });
    }
    if (st.echoSlam?.telegraph && Number(st.echoSlam.timer) > 0) {
      const tg = st.echoSlam.telegraph;
      const total = Math.max(0.1, Number(tg.maxTimer) || 1);
      out.push({
        ...tg,
        timer: st.echoSlam.timer,
        progress: _clamp(1 - st.echoSlam.timer / total, 0, 1),
      });
    }
  }
  return out;
}

function _findBossSummonSpot(world, px, py, activeLayer) {
  const ptx = Math.floor(px / TILE_SIZE);
  const pty = Math.floor(py / TILE_SIZE);
  const safeCtr = activeLayer === 'surface' && typeof World.getSafeZoneCenter === 'function'
    ? World.getSafeZoneCenter(world)
    : null;
  const baseAngle = safeCtr
    ? Math.atan2(py - safeCtr.y, px - safeCtr.x)
    : 0;

  for (let rad = 6; rad <= 11; rad++) {
    for (let k = 0; k < 16; k++) {
      const ang = baseAngle + (k / 16) * Math.PI * 2;
      const tx = Math.round(ptx + Math.cos(ang) * rad);
      const ty = Math.round(pty + Math.sin(ang) * rad);
      if (!world) {
        return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
      }
      if (!world.isInfinite && (tx < 1 || ty < 1 || tx >= (world.width || 0) - 1 || ty >= (world.height || 0) - 1)) {
        continue;
      }
      if (activeLayer === 'surface' && World.isInSafeZone(world, tx, ty, true)) {
        continue;
      }
      if (!World.isTileBlocked(world, tx, ty, false, true, true)) {
        return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
      }
    }
  }
  return {
    tx: ptx + 6,
    ty: pty,
    x: (ptx + 6) * TILE_SIZE + 16,
    y: pty * TILE_SIZE + 16,
  };
}

function _createCanonicalBoss(bossTypeId, x, y, layer, spec) {
  const def = ENEMY_TYPES?.[bossTypeId] || {
    id: bossTypeId,
    name: BOSS_PATTERN_CONFIGS[bossTypeId]?.name || '荒野妖王',
    hp: 1100,
    dmg: 38,
    speed: 86,
    cult: 260,
    isBoss: true,
    ranged: true,
    color: BOSS_PATTERN_CONFIGS[bossTypeId]?.color || '#d4a652',
    loot: [],
  };

  const boss = {
    id: `boss_sum_${bossTypeId}_${_summonBossSeq++}`,
    typeId: bossTypeId,
    name: def.name,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    dmg: def.dmg,
    speed: def.speed,
    cult: def.cult || 260,
    isBoss: true,
    isWorldBoss: true,
    ranged: Boolean(def.ranged),
    color: def.color || '#d4a652',
    layer,
    aggro: true,
    fromEvent: true,
    summonedByItem: spec.itemId,
    guaranteedCoreDrop: spec.coreId,
    phase: 1,
    staggerTimer: 0,
    vulnerableTimer: 0,
    phaseInvulnTimer: 0,
    atkCd: 0.6,
    hitFlash: 0,
  };
  initBossPatternState(boss);
  return boss;
}

/**
 * 使用 Boss 主动召唤物（青铜煞铃 / 玄冰祭角 / 地脉龙引香 / 血煞召魔符）召唤对应生态 Boss：
 * - 在宗门安全区内使用时温和提示并拦截，绝不扣减召唤物；
 * - 仅允许在荒野（地表安全区外）或地脉矿洞（cavern）召唤；
 * - 召唤成功后消耗 1 枚召唤物，生成并初始化双阶段招式状态机。
 */
export function summonBossByItem(game, itemId, opts = {}) {
  if (!game || typeof game !== 'object') {
    return { ok: false, reason: 'no_game', consumed: false, boss: null };
  }
  const spec = Object.prototype.hasOwnProperty.call(BOSS_SUMMON_MAP, itemId)
    ? BOSS_SUMMON_MAP[itemId]
    : null;
  if (!spec) {
    return { ok: false, reason: 'unknown_summon_item', itemId, consumed: false, boss: null };
  }

  const player = game.player;
  if (!player || !Number.isFinite(Number(player.x)) || !Number.isFinite(Number(player.y))) {
    return { ok: false, reason: 'no_player', itemId, consumed: false, boss: null };
  }

  const activeLayer = opts.layer || game.activeLayer || 'surface';
  if (!spec.allowedLayers.includes(activeLayer)) {
    const msg = `仅可在荒越野区或地脉矿洞使用【${spec.itemName}】召唤首领。`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return { ok: false, reason: 'invalid_layer', layer: activeLayer, message: msg, consumed: false, boss: null };
  }

  const world = opts.world || _getActiveWorld(game, activeLayer);
  // 核心安全区校验：地表安全区内严禁召 Boss，温和提示玩家走出安全区且不扣道具！
  if (activeLayer === 'surface' && world && World.isInSafeZone(world, player.x, player.y, false)) {
    const msg = `当前位于宗门安全区，请先走出安全区进入荒野或地脉矿洞再使用【${spec.itemName}】！`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return { ok: false, reason: 'in_safe_zone', layer: activeLayer, message: msg, consumed: false, boss: null };
  }

  // 防同层重复召唤同一位存活 Boss
  const enemies = _getActiveEnemies(game, activeLayer);
  const existing = enemies.find((e) => e && Number(e.hp ?? 0) > 0 && e.typeId === spec.bossTypeId);
  if (existing && !opts.allowDuplicate) {
    const msg = `【${existing.name || BOSS_PATTERN_CONFIGS[spec.bossTypeId]?.name}】已在当前区域现身，无需重复召唤。`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return { ok: false, reason: 'boss_already_active', boss: existing, message: msg, consumed: false };
  }

  // 单账本库存校验（未扣减前失败均零损耗）
  const free = Boolean(opts.free);
  const invCount = Math.floor(Number(game.inv?.[itemId]) || 0);
  if (!free && invCount < 1) {
    const msg = `背包中缺少【${spec.itemName}】，无法召唤首领。`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return { ok: false, reason: 'insufficient_item', itemId, message: msg, consumed: false, boss: null };
  }

  const spot = _findBossSummonSpot(world, Number(player.x), Number(player.y), activeLayer);

  let consumed = false;
  try {
    if (!free) {
      if (typeof game.removeItem === 'function') {
        const removed = game.removeItem(itemId, 1);
        if (removed === false) {
          return { ok: false, reason: 'insufficient_item', itemId, consumed: false, boss: null };
        }
      } else {
        game.inv[itemId] = invCount - 1;
        if (game.inv[itemId] <= 0) delete game.inv[itemId];
      }
      consumed = true;
    }

    const factory = typeof opts.createEnemy === 'function'
      ? opts.createEnemy
      : (typeof game.createEnemy === 'function' ? game.createEnemy : null);
    let boss = factory
      ? factory(spec.bossTypeId, spot.x, spot.y, opts.scale || 1.0)
      : _createCanonicalBoss(spec.bossTypeId, spot.x, spot.y, activeLayer, spec);
    if (!boss) {
      boss = _createCanonicalBoss(spec.bossTypeId, spot.x, spot.y, activeLayer, spec);
    }

    boss.layer = activeLayer;
    boss.aggro = true;
    boss.fromEvent = true;
    boss.summonedByItem = spec.itemId;
    boss.guaranteedCoreDrop = spec.coreId;
    initBossPatternState(boss);

    if (!game.enemies || typeof game.enemies !== 'object') {
      game.enemies = { surface: [], cavern: [], siege: [] };
    }
    if (Array.isArray(game.enemies)) {
      game.enemies.push(boss);
    } else {
      if (!Array.isArray(game.enemies[activeLayer])) game.enemies[activeLayer] = [];
      game.enemies[activeLayer].push(boss);
    }

    const cfg = _getConfigForBoss(boss);
    game.effects?.push?.({ type: 'shockwave', x: spot.x, y: spot.y, radius: 190, life: 0.65, maxLife: 0.65, color: cfg.color });
    game.spawnParticles?.(spot.x, spot.y, cfg.color, 28);
    game.addScreenShake?.(8.0);
    game.audio?.play?.('boss');
    if (!opts.silent) {
      game.spawnFloat?.(spot.x, spot.y - 44, `${boss.name || cfg.name}降临`, cfg.color);
      game.toast?.(spec.announceText, 'warn');
      game.addLog?.(`【首领降临】${spec.announceText}`, 'warn');
    }

    return {
      ok: true,
      itemId,
      bossTypeId: spec.bossTypeId,
      coreId: spec.coreId,
      layer: activeLayer,
      spot,
      consumed,
      boss,
    };
  } catch (err) {
    // 异常回滚召唤物
    if (consumed) {
      if (typeof game.addItem === 'function') game.addItem(itemId, 1);
      else if (game.inv) game.inv[itemId] = (Number(game.inv[itemId]) || 0) + 1;
    }
    return { ok: false, reason: String(err?.message || 'summon_failed'), rolledBack: consumed, consumed: false, boss: null };
  }
}

export default {
  BOSS_STAGGER_DAMAGE_MULT,
  BOSS_STAGGER_DURATION,
  BOSS_PATTERN_KINDS,
  BOSS_SUMMON_MAP,
  BOSS_PATTERN_CONFIGS,
  initBossPatternState,
  updateBossPattern,
  getActiveBossTelegraphs,
  summonBossByItem,
  isBossStaggered,
  isBossInvulnerable,
  getBossDamageMultiplier,
};
