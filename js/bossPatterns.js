import { titanWarnings } from './titanTerritory.js';
// 《灵枢纪元》多阶段生态 Boss 战与地面预警招式引擎
// 纯净无循环依赖架构（仅依赖 config.js 与 world.js），100% 原创国风招式、0 外部游戏原名、0 系统 Emoji。
// 支持 5 位世界与地宫 Boss 的双阶段招式轮转、4 类高辨识度可走位躲避预警（震地红圈/扇形吐息/猛冲破防/缝隙弹幕）、
// 撞岩或空冲 2.5s 破防眩晕（1.5× 增伤窗口）以及野区/矿洞主动召唤与安全区温和拦截。

import { TILE_SIZE, ENEMY_TYPES } from './config.js';
import * as World from './world.js';
import { registerBuff, applyEntityBuff, hasSimulationAuthority } from './coreRegistry.js';
import { withinStrike } from './duel.js';
import { invitationRank, INVITATIONS, nearTown } from './duelTrials.js';

registerBuff('duel_frost', {
  name:'凝霜', category:'debuff', defaultDuration:2.4, maxStacks:1,
  modifiers:{ speedMult:0.78 }, source:'bossPatterns',
});
registerBuff('duel_scorch', {
  name:'灼息', category:'debuff', defaultDuration:2.6, maxStacks:1,
  modifiers:{ qiRegenBonus:-3 }, source:'bossPatterns',
});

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

// 二阶段追招由前一招、相对位置和朝向决定。先给出新预警，再结算一次，不递归。
const LINKS = Object.freeze({
  boss_bronze: {
    from:'cone_breath', to:'line_charge', far:105, wind:0.76, label:'逐火冲',
    hint:'二阶段吐息后，远离它会引出冲锋。沿侧面贴近，或让它撞向岩壁。',
  },
  boss_deerclops: {
    from:'cone_breath', to:'cone_breath', turn:Math.PI, wind:0.66, label:'回首凝霜',
    hint:'二阶段朝正后方再吐一次冰雾。绕向两侧，别停在它背后。',
  },
  boss_lord: {
    from:'slam_circle', to:'cone_breath', near:142, arc:1.18, reach:156, wind:0.68, label:'近身回刀',
    hint:'二阶段震地后会回刀横扫近身敌人。远离一步，或绕到刀锋背后。',
  },
  boss_crystal_dragon: {
    from:'cone_breath', to:'ring_barrage', wind:0.64, label:'碎晶散射',
    hint:'二阶段吐息后散射碎晶。沿青色箭头远离龙首，穿过弹幕缺口。',
  },
  boss_cosmic_deity: {
    from:'cone_breath', to:'slam_circle', radius:76, wind:0.78, label:'追星坠',
    hint:'二阶段光扇收束时锁定新落点。绕开扇面后继续走，不要折返。',
  },
  guardian_frost_stag: {
    from:'cone_breath', to:'line_charge', near:180, wind:0.72, label:'近角反挑',
    hint:'二阶段贴近吐息会引来长距离反冲。横移避开窄道，等它力竭。',
  },
  guardian_furnace_rhino: {
    from:'slam_circle', to:'line_charge', wind:0.88, label:'踏火猛进',
    hint:'二阶段踏地后接宽角冲撞。先步行脱圈，再留一段冲刺横穿角锋。',
  },
  guardian_hundred_eye: {
    from:'cone_breath', to:'cone_breath', wind:0.56, arc:0.19, reach:348, label:'锁瞳追光',
    hint:'二阶段凝视结束时会重新瞄准，第二束更窄更远。连续横移甩开照射。',
  },
  guardian_spring_salamander: {
    from:'cone_breath', to:'slam_circle', self:true, near:122, radius:104, wind:0.80, label:'护身涌泉',
    hint:'二阶段喷涌后，近身会激起以它为中心的泉圈。向外走，圈外可安全追射。',
  },
  forgotten_beast: {
    from:'slam_circle', to:'slam_circle', self:true, radius:128, wind:0.92, label:'回声护巢',
    hint:'二阶段落锤后余震会回到巨兽脚下。向外撤出两圈交叠处。',
  },
  titan_mountain_ape: {
    from:'slam_circle', to:'ring_barrage', wind:0.74, label:'飞石震散',
    hint:'二阶段坠拳后石块向外迸射。避开拳印，在青色箭头一侧接近。',
  },
  titan_sea_leviathan: {
    from:'cone_breath', to:'cone_breath', turn:1.1, wind:0.68, arc:0.55, reach:292, label:'回卷潮',
    hint:'二阶段寒流会顺时针卷过相邻扇区。逆时针移动就能连续避开。',
  },
  titan_magma_colossus: {
    from:'cone_breath', to:'slam_circle', oldAim:true, radius:82, wind:0.78, label:'余烬喷发',
    hint:'二阶段横扫后，最初瞄准的位置还会喷火。保持移动，不要冲回原点。',
  },
});

const PROFILES = Object.freeze(Object.fromEntries(
  Object.entries({ ...BOSS_PATTERN_CONFIGS, ...HERITAGE }).map(([id,profile]) => [
    id, Object.freeze({ ...profile, hint:LINKS[id]?.hint, link:Object.freeze(LINKS[id] || {}) }),
  ]),
));

export function encounterPattern(id) {
  return Object.hasOwn(PROFILES,id) ? PROFILES[id] : null;
}

function followUp(game,boss,target,st,cfg,prior) {
  const link = cfg.link;
  if (st.phase < 2 || prior.followUp || link?.from !== prior.kind || !(target?.hp > 0) || target.downed) return false;
  const dist = Math.hypot(target.x-boss.x,target.y-boss.y);
  if (dist > 460 || dist < (link.far || 0) || dist > (link.near || Infinity)) return false;
  let aim = target;
  if (link.self) aim = boss;
  else if (link.oldAim) aim = { x:prior.aimX ?? target.x, y:prior.aimY ?? target.y };
  else if (link.turn) {
    const angle = prior.angle + link.turn;
    aim = { x:boss.x+Math.cos(angle)*120, y:boss.y+Math.sin(angle)*120 };
  }
  _startPattern(game,boss,aim,st,cfg,link.to,link);
  return true;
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

function _applyDamageToTarget(game,boss,target,rawDmg,status,knockback,opts) {
  if (!target || !(target.hp > 0) || target.downed) return 0;
  if (target === game.player && (game._devGodMode || target.invuln > 0 || target.dashInvuln > 0)) return 0;
  const before = target.hp;
  const dmg = Math.max(1, Math.round(Number(rawDmg) || 10));
  if (opts.hit) {
    opts.hit(target,dmg,boss);
  } else if (target === game.player && typeof game.damagePlayer === 'function') {
    game.damagePlayer(dmg,{source:boss, element:status || 'boss'});
  } else {
    target.hp = Math.max(0,before-dmg);
    target.hitFlash = 0.22;
  }
  // 阵盾或护体完全吸收时，击退、异常和冲锋命中都不成立。
  const lost = before - target.hp;
  if (!(lost > 0)) return 0;
  if (target.hp <= 0 || target.downed) return lost;
  if (knockback > 0 && Number.isFinite(target.x) && Number.isFinite(boss.x)) {
    const dx = target.x - boss.x, dy = target.y - boss.y;
    const len = Math.hypot(dx,dy) || 1;
    target.kbVx = (dx/len)*knockback;
    target.kbVy = (dy/len)*knockback;
  }
  if (target === game.player && (status === 'frost' || status === 'burn')) {
    const frost = status === 'frost';
    applyEntityBuff(game,target,frost ? 'duel_frost' : 'duel_scorch');
    game.spawnFloat?.(target.x,target.y-34,frost ? '凝霜 · 步速降低' : '灼息 · 回气减缓',frost ? '#a7e5fa' : '#ffb87c');
  }
  return lost;
}

function hitArea(game,boss,target,part,dmg,status,push,opts) {
  let dealt = 0;
  for (const victim of opts.victims?.(target) || [target]) {
    if (withinStrike(part,victim)) dealt += _applyDamageToTarget(game,boss,victim,dmg,status,push,opts);
  }
  return dealt;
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
  const dur = reason === 'interrupt' ? 1.15 : BOSS_STAGGER_DURATION;
  st.state = 'staggered';
  st.staggerTimer = dur;
  st.activeMove = null;
  st.telegraph = null;
  st.staggersTriggered += 1;

  boss.staggerTimer = dur;
  boss.vulnerableTimer = Math.max(Number(boss.vulnerableTimer) || 0, dur);
  boss.stunTimer = Math.max(Number(boss.stunTimer) || 0, dur);
  boss.state = '破防眩晕';

  const msg = reason === 'interrupt' ? '截招破防' : reason === 'wall_impact' ? '撞岩破防 1.5×' : '力竭破防 1.5×';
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

// 每次成功截招后，首领下一招稳住架势，避免连续锁死。引它撞墙仍享受长破防。
export function interruptBossCast(game,boss) {
  const st = boss?.bossPattern;
  if (!hasSimulationAuthority(game) || st?.state !== 'windup' || !st.activeMove) return false;
  st.bracedUntil = st.totalPatternsExecuted + 2;
  st.barrageWavesLeft = 0;
  st.echoSlam = null;
  _enterBossStagger(game,boss,st,'interrupt');
  return true;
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

// 邀战每一拍都用标准地面预警。青铜逐击记落点，独眼锁定朝向，古龙保留中线。
// 同一组共用一次出招计数；破招或转阶段清空 activeMove，未落地的追击随之取消。
function startInvitation(game,boss,target,st,cfg,prior=null) {
  const spec=INVITATIONS[boss.typeId], hard=boss.duelRank===2;
  const initial=Math.atan2(target.y-boss.y,target.x-boss.x);
  const seq=prior?.invitation || {base:initial,marks:[],step:0};
  const i=seq.step++, bronze=boss.typeId==='boss_bronze', winter=boss.typeId==='boss_deerclops';
  const steps=bronze?(hard?5:3):winter?(hard?3:2):(hard?4:3);
  if (!prior) {
    st.totalPatternsExecuted++;
    st.invitationPhase=st.phase;
    st.ordinaryLeft=st.phase===1?2:1;
    game.spawnFloat?.(boss.x,boss.y-44,spec.move,cfg.color);
    game.audio?.play?.('boss_telegraph');
  }
  let shape,kind,angle=seq.base,x=boss.x,y=boss.y,wind,dimensions;
  if (bronze) {
    shape='circle'; kind='slam_circle';
    if (i<3) {
      const range=Math.min(460,Math.hypot(target.x-boss.x,target.y-boss.y));
      x+=Math.cos(initial)*range;
      y+=Math.sin(initial)*range;
      seq.marks.push({x,y});
    } else ({x,y}=seq.marks[4-i]);
    wind=i===0?.82:i<3?.62:.48;
    dimensions={radius:i===2?76:60};
  } else if (winter && i<2) {
    shape='cone'; kind='cone_breath';
    angle=i?seq.base+Math.PI:seq.base;
    wind=i?.78:1.06;
    dimensions={halfAngle:1.18,spread:2.36,range:260,radius:260};
  } else if (winter) {
    shape='circle'; kind='slam_circle'; wind=.62;
    dimensions={radius:64};
  } else {
    shape='rail'; kind='mirror_rail';
    angle=i===3?initial:seq.base+[0,-.37,.37][i];
    wind=i===0?.83:i===3?.58:.51;
    const length=448;
    dimensions={length,width:i===3?74:56,x1:x,y1:y,x2:x+Math.cos(angle)*length,y2:y+Math.sin(angle)*length};
  }
  const timer=wind-(st.phase===2?.05:0);
  const label=spec.move+' '+(i+1)+'/'+steps;
  boss.facing=angle;
  st.lastPattern=kind;
  st.state='windup';
  st.telegraph={
    id:'bpat_'+_telegraphSeq++,kind,patternId:kind,shape,type:shape,x,y,angle,...dimensions,
    timer,maxTimer:timer,element:cfg.element,color:cfg.color,label,bossId:boss.id,
    bossName:boss.name||cfg.name,layer:boss.layer||game.activeLayer||'surface',
    visualOnly:true,isWarningOnly:true,suppressDisplacement:true,managedByBossPatterns:true,
  };
  st.activeMove={
    kind,x,y,angle,...dimensions,timer,maxTimer:timer,followUp:true,
    spec:{label,dmgMult:i===steps-1?1.16:.89,status:winter?'frost':null},
    invitation:seq,more:i+1<steps,
  };
}

function _startPattern(game, boss, target, st, cfg, kind, link = null) {
  const isP2 = st.phase >= 2;
  const base = cfg.moves[kind] || cfg.moves.slam_circle;
  const spec = link ? {
    ...base, p2Echo:false, p2Waves:1, p2Windup:link.wind, label:link.label,
    radius:link.radius || base.radius, range:link.reach || base.range, halfAngle:link.arc || base.halfAngle,
    dmgMult:(base.dmgMult || 1)*0.78,
  } : base;
  const windup = isP2 ? (spec.p2Windup || spec.windup * 0.86) : spec.windup;
  const ang = Math.atan2((target.y || 0) - (boss.y || 0), (target.x || 0) - (boss.x || 0));
  const layer = boss.layer || game?.activeLayer || 'surface';
  const tgId = `bpat_${_telegraphSeq++}`;

  boss.facing = ang;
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
    st.activeMove = { kind, x: sx, y: sy, angle:ang, radius: r, timer: windup, maxTimer: windup, spec };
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
      x: boss.x, y: boss.y,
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
      angle:ang, halfAngle:(spec.gapAngle || 0.72)/2, gapCount:spec.gapCount || 2,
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

  if (link) st.activeMove.followUp = true;
  if (cfg.link?.oldAim && !link) {
    st.activeMove.aimX = target.x;
    st.activeMove.aimY = target.y;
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
  if (!hasSimulationAuthority(game)) {
    return { handled:true, state:'remote', phase:boss?.phase || 1, staggered:false, invulnerable:false, damageDealt:0, event:null };
  }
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
      damageDealt += hitArea(game,boss,target,es.telegraph,es.dmg,es.status,170,opts);
      game?.effects?.push?.({ type: 'shockwave', x: es.x, y: es.y, radius: es.radius, life: 0.42, maxLife: 0.42, color: cfg.color });
      game?.addScreenShake?.(6.5);
    }
  }

  if (st.barrageWavesLeft > 0) {
    st.barrageWaveCd -= safeDt;
    if (st.telegraph) st.telegraph.timer = Math.max(0,st.barrageWaveCd);
    if (st.barrageWaveCd <= 0) {
      st.barrageWavesLeft -= 1;
      st.barrageAngleOffset += 0.34;
      _emitRingBarrageWave(game, boss, cfg, cfg.moves.ring_barrage, st.barrageAngleOffset, st.phase >= 2);
      st.barrageWaveCd = 0.36;
      if (st.telegraph && st.barrageWavesLeft > 0) {
        st.telegraph.timer = st.barrageWaveCd;
        st.telegraph.angle = st.barrageAngleOffset+0.34;
      } else st.telegraph = null;
    }
  }
  // 余震与连环弹有独立预警，期间不追人或穿插无预兆的贴身普攻。
  if (st.barrageWavesLeft > 0 || st.echoSlam) {
    return {handled:true,state:'recover',phase:st.phase,staggered:false,invulnerable:false,damageDealt,event:null};
  }

  // 5) 蓄力预警阶段 (windup)
  if (st.state === 'windup' && st.activeMove) {
    const mv = st.activeMove;
    mv.timer = Math.max(0, mv.timer - safeDt);
    if (st.telegraph) st.telegraph.timer = mv.timer;

    if (mv.timer <= 0) {
      const hitZone = st.telegraph;
      st.telegraph = null;
      opts.strike?.(boss,mv.angle ?? mv.baseAngle ?? boss.facing ?? 0);
      boss.atkCd = Math.max(0.56,boss.atkCd || 0);
      if (mv.kind === 'slam_circle') {
        const dmg = Math.round((Number(boss.dmg) || 36) * (mv.spec.dmgMult || 1.25));
        damageDealt += hitArea(game,boss,target,hitZone,dmg,mv.spec.status,220,opts);
        game?.effects?.push?.({ type: 'shockwave', x: mv.x, y: mv.y, radius: mv.radius, life: 0.48, maxLife: 0.48, color: cfg.color });
        game?.spawnParticles?.(mv.x, mv.y, cfg.color, 20);
        game?.addScreenShake?.(8.5);
        game?.audio?.play?.('boss_slam');

        // Phase 2 追加一处可躲避的偏移余震圈
        if (st.phase >= 2 && mv.spec.p2Echo && target && cfg.link?.from !== mv.kind) {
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
        damageDealt += hitArea(game,boss,target,hitZone,dmg,mv.spec.status,190,opts);
        game?.effects?.push?.({
          type: 'cone_blast',
          x: mv.x,
          y: mv.y,
          angle: mv.angle,
          halfAngle: mv.halfAngle,
          range: mv.range,
          life: 0.34,
          maxLife: 0.34,
          color: cfg.color,
        });
        game?.spawnParticles?.(
          mv.x + Math.cos(mv.angle) * (mv.range * 0.45),
          mv.y + Math.sin(mv.angle) * (mv.range * 0.45),
          cfg.color,
          20,
        );
        game?.addScreenShake?.(6.0);
        game?.audio?.play?.('boss_breath');

        st.activeMove = null;
        st.state = 'idle';
        st.cooldown = st.phase >= 2 ? cfg.phase2Cooldown : cfg.phase1Cooldown;
        event = 'cone_detonated';
      } else if (mv.kind === 'mirror_rail') {
        damageDealt+=hitArea(game,boss,target,hitZone,Math.round(boss.dmg*mv.spec.dmgMult),null,90,opts);
        game.effects?.push?.({type:'lightning',x1:mv.x,y1:mv.y,x2:mv.x2,y2:mv.y2,life:.19,color:cfg.color});
        game.spawnParticles?.(mv.x,mv.y,cfg.color,9);
        game.audio?.play?.('magic');
        st.activeMove=null;
        st.state='idle';
        st.cooldown=st.phase>=2 ? cfg.phase2Cooldown : cfg.phase1Cooldown;
        event='mirror_beam';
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
          st.telegraph = {
            ...hitZone, id:'bpat_' + _telegraphSeq++, angle:mv.baseAngle+0.34, label:'回旋',
            timer:st.barrageWaveCd, maxTimer:st.barrageWaveCd,
          };
        }
        st.activeMove = null;
        st.state = 'idle';
        st.cooldown = st.phase >= 2 ? cfg.phase2Cooldown : cfg.phase1Cooldown;
        event = 'barrage_fired';
      }
      if (st.state==='idle' && mv.more && mv.invitation && target?.hp>0 && !target.downed) {
        startInvitation(game,boss,target,st,cfg,mv);
        event='invitation_next';
      } else if (st.state === 'idle' && followUp(game,boss,target,st,cfg,mv)) event = 'follow_up';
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
    const victims = !mv.hitTarget ? (opts.victims?.(target) || [target]) : [];
    // 老档中的冲锋仅保存了已行距离。
    const originX = mv.x ?? boss.x - mv.traveled * mv.cos;
    const originY = mv.y ?? boss.y - mv.traveled * mv.sin;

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

      // 扫过的线段严格裁在预警矩形内，端点无隐形外延。穿过无敌角色继续前冲。
      for (const victim of victims) {
        if (mv.hitTarget || !victim) continue;
        const dx = victim.x - originX, dy = victim.y - originY;
        const ahead = dx * mv.cos + dy * mv.sin;
        if (ahead < mv.traveled - subDist - 1e-7 || ahead > mv.traveled + 1e-7
          || Math.abs(dx * mv.sin - dy * mv.cos) > mv.width*0.5) continue;
        const dmg = Math.round((Number(boss.dmg) || 36) * (mv.spec.dmgMult || 1.32));
        const lost = _applyDamageToTarget(game,boss,victim,dmg,mv.spec.status,280,opts);
        if (lost > 0) {
          damageDealt += lost;
          mv.hitTarget = true;
          break;
        }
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

    if (mv.traveled >= mv.length - 1e-7) {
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
    if (!opts.forcePattern && invitationRank(boss)) {
      const inReach=distToTarget<=(boss.typeId==='boss_deerclops'?260:448);
      if (inReach && (st.invitationPhase!==st.phase || !st.ordinaryLeft)) {
        startInvitation(game,boss,target,st,cfg);
        return {handled:true,state:st.state,phase:st.phase,staggered:false,invulnerable:false,
          damageDealt:0,event:'started_invitation',patternKind:st.activeMove.kind};
      }
      if (st.ordinaryLeft>0) st.ordinaryLeft--;
    }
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
    if (en.isColossalTitan && !(game.multiplayer?.connected && !game.multiplayer.isHost)) {
      out.push(...titanWarnings(en));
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

  const target = { x: px + 7 * TILE_SIZE * Math.cos(baseAngle), y: py + 7 * TILE_SIZE * Math.sin(baseAngle) };
  if (!world) return { ...target, tx: ptx + 7, ty: pty };
  // 确认能从玩家身边走到落点，不能把首领关进岩层或刷进山门。
  for (const clearanceRadius of [1, 0]) {
    const spot = World.findReachableSpawn(world, {
      unit: 'px', origin: { x: px, y: py }, target,
      minTiles: 5, maxTiles: 11, clearanceRadius, isHostile: true, avoidRock: true,
    });
    if (spot && (activeLayer !== 'surface' || !World.isInSafeZone(world, spot.tx, spot.ty, true))) return spot;
  }
  return null;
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
  if (!hasSimulationAuthority(game)) return { ok: false, reason: 'host_only', consumed: false, boss: null };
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
  if (activeLayer==='surface' && (nearTown(world,player) || (spot && nearTown(world,spot,1)))) {
    const message = '城镇附近不可召唤。请到镇外十二格或地脉矿洞，祭器已保留。';
    if (!opts.silent) game.toast?.(message,'warn');
    return {ok:false,reason:'near_town',message,consumed:false,boss:null};
  }
  if (!spot) {
    const message = `附近没有可通行的落点。请移至开阔地，【${spec.itemName}】已保留。`;
    if (!opts.silent) game.toast?.(message, 'warn');
    return { ok: false, reason: 'no_space', message, consumed: false, boss: null };
  }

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
