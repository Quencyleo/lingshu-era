// =====================================================================
// 《灵枢纪元》生态战术怪物 AI 引擎 (js/enemyAI.js)
// - 彻底告别呆板直线追击，赋予妖魔与劫修鲜明的战术行为树与生态求生欲：
//   1. flanker（尸傀/狼群包抄扑杀）：同伴左右分流侧翼包抄 + 95px 内 0.45s 红闪扑杀前摇 + 锁定方向突进扑咬
//   2. skirmisher（旧世枪手/劫修/祭司风筝拉扯）：150~240px 最佳射距 + 贴脸后撤侧步 + 掩体后 1.2s 红圈爆裂符逼位
//   3. charger（重甲凿岩魔/狂暴巨兽冲锋破障）：0.8s 紫红冲锋双轨 + 撞碎树木/木墙/受损山岩 + 撞硬花岗岩自眩 1.6s
//   4. pack_morale（生态求生欲与境界威压）：低血掠夺者 (<28% HP) 撤退并吹响警报号角唤醒 420px 友军合围；
//      化神期高境主角靠近低阶弱怪触发真实大能威压惊恐退避
// - 零循环依赖：仅依赖 world.js 与 config.js，所有移动严格经 World.isTileBlocked 校验，零穿墙零卡死零 NaN
// =====================================================================
import * as World from './world.js';
import * as CFG from './config.js';

const TILE_SIZE = World.TILE_SIZE || 32;

export const ENEMY_ARCHETYPES = Object.freeze({
  FLANKER: 'flanker',
  SKIRMISHER: 'skirmisher',
  CHARGER: 'charger',
  PACK_MORALE: 'pack_morale',
});

const VALID_ARCHETYPES = new Set([
  ENEMY_ARCHETYPES.FLANKER,
  ENEMY_ARCHETYPES.SKIRMISHER,
  ENEMY_ARCHETYPES.CHARGER,
]);

const BREAKABLE_RESOURCES = new Set([
  'tree', 'pine', 'oak', 'bamboo', 'spirit_tree', 'dead_tree',
  'bush', 'berry_bush', 'wood', 'shrub', 'herb_bush',
]);

const WOOD_WALL_BUILDINGS = new Set([
  'wood_wall', 'fence', 'palisade', 'wood_gate', 'bamboo_wall',
  'barricade', 'spike_trap', 'wooden_wall', 'crate', 'barrel',
]);

const HARD_WALL_BUILDINGS = new Set([
  'stone_wall', 'brick_wall', 'steel_wall', 'alloy_wall', 'fortress_wall',
  'sect_palace', 'pass_gatehouse', 'fortress_gate', 'iron_gate', 'auto_door',
  'auto_gate', 'turret_wall', 'spirit_pillar', 'warning_bell', 'memorial_stele',
  'arrow_turret', 'tesla_turret', 'enemy_barracks',
]);

// ---------------------------------------------------------------------
// 一、基础数学与安全移动工具
// ---------------------------------------------------------------------
function _num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function _clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function _hashSign(en) {
  const seedStr = String(en?.id ?? en?.netId ?? en?.typeId ?? 'e');
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  if (Number.isFinite(en?.x)) h ^= Math.floor(en.x);
  return (h & 1) === 0 ? 1 : -1;
}

function _getWorld(game, ctx) {
  if (ctx?.world) return ctx.world;
  if (typeof game?.getCurrentWorld === 'function') {
    const w = game.getCurrentWorld();
    if (w) return w;
  }
  const layer = game?.activeLayer || 'surface';
  return game?.worlds?.[layer] || game?.worlds?.surface || null;
}

function _getEnemiesList(game, ctx) {
  if (Array.isArray(ctx?.enemies)) return ctx.enemies;
  if (typeof game?.getCurrentEnemies === 'function') {
    const list = game.getCurrentEnemies();
    if (Array.isArray(list)) return list;
  }
  const layer = game?.activeLayer || 'surface';
  return Array.isArray(game?.enemies?.[layer]) ? game.enemies[layer] : [];
}

function _isBlockedForEnemy(world, tx, ty) {
  if (!world) return false;
  if (!world.isInfinite && (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height)) {
    return true;
  }
  return World.isTileBlocked(world, tx, ty, false, true);
}

function _isTileBlockingSight(world, tx, ty) {
  if (!world) return false;
  if (!world.isInfinite && (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height)) {
    return true;
  }
  const tile = World.getTile(world, tx, ty, false);
  if (!tile) return true;
  if (World.hasMountainRock(tile)) return true;
  if (tile.ground === 'ruin_wall' || tile.ground === 'void' || tile.ground === 'mountain') return true;
  const b = tile.building;
  if (b && !b.blueprint && !b.hostile && World.isTileBlocked(world, tx, ty, false, true)) {
    return true;
  }
  return false;
}

/** 射线检测两点之间是否存在视线阻挡（墙体/山岩/建筑均阻挡，水面不阻挡弹道） */
export function hasLineOfSight(world, x0, y0, x1, y1) {
  if (!world) return true;
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) {
    return false;
  }
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist <= TILE_SIZE * 0.6) return true;
  const steps = Math.max(2, Math.ceil(dist / 12));
  const startTx = Math.floor(x0 / TILE_SIZE);
  const startTy = Math.floor(y0 / TILE_SIZE);
  const endTx = Math.floor(x1 / TILE_SIZE);
  const endTy = Math.floor(y1 / TILE_SIZE);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = x0 + (x1 - x0) * t;
    const sy = y0 + (y1 - y0) * t;
    const tx = Math.floor(sx / TILE_SIZE);
    const ty = Math.floor(sy / TILE_SIZE);
    if ((tx === startTx && ty === startTy) || (tx === endTx && ty === endTy)) continue;
    if (_isTileBlockingSight(world, tx, ty)) return false;
  }
  return true;
}

/** 严格经由 World.isTileBlocked 分轴步进移动，零穿墙零 NaN */
export function safeMoveEnemy(world, en, dx, dy) {
  if (!en || !Number.isFinite(en.x) || !Number.isFinite(en.y)) {
    return { movedDist: 0, blockedX: true, blockedY: true, blocked: true };
  }
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return { movedDist: 0, blockedX: false, blockedY: false, blocked: false };
  }
  const totalDist = Math.hypot(dx, dy);
  if (totalDist <= 1e-6) {
    return { movedDist: 0, blockedX: false, blockedY: false, blocked: false };
  }
  if (!world) {
    en.x += dx;
    en.y += dy;
    return { movedDist: totalDist, blockedX: false, blockedY: false, blocked: false };
  }

  const startX = en.x;
  const startY = en.y;
  const steps = Math.max(1, Math.ceil(totalDist / 6));
  let stepX = dx / steps;
  let stepY = dy / steps;
  const maxX = world.isInfinite ? Infinity : (world.width - 1) * TILE_SIZE - 1;
  const maxY = world.isInfinite ? Infinity : (world.height - 1) * TILE_SIZE - 1;
  let blockedX = false;
  let blockedY = false;

  for (let s = 0; s < steps; s++) {
    if (stepX !== 0) {
      const nx = world.isInfinite ? (en.x + stepX) : _clamp(en.x + stepX, 16, maxX);
      const ntx = Math.floor(nx / TILE_SIZE);
      const cty = Math.floor(en.y / TILE_SIZE);
      if (!_isBlockedForEnemy(world, ntx, cty)) {
        en.x = nx;
      } else {
        stepX = 0;
        blockedX = true;
      }
    }
    if (stepY !== 0) {
      const ny = world.isInfinite ? (en.y + stepY) : _clamp(en.y + stepY, 16, maxY);
      const ctx2 = Math.floor(en.x / TILE_SIZE);
      const nty = Math.floor(ny / TILE_SIZE);
      if (!_isBlockedForEnemy(world, ctx2, nty)) {
        en.y = ny;
      } else {
        stepY = 0;
        blockedY = true;
      }
    }
    if (stepX === 0 && stepY === 0) break;
  }

  const movedDist = Math.hypot(en.x - startX, en.y - startY);
  return { movedDist, blockedX, blockedY, blocked: blockedX && blockedY };
}

/** 带轻量障碍探测翼的平滑导航移动，避免怪物顶墙原地踏步 */
function _moveWithSteer(world, en, desiredAngle, distStep, preferSign = 1) {
  if (!Number.isFinite(desiredAngle) || !(distStep > 0)) {
    return { movedDist: 0, blocked: false, angle: desiredAngle || 0 };
  }
  const direct = safeMoveEnemy(world, en, Math.cos(desiredAngle) * distStep, Math.sin(desiredAngle) * distStep);
  if (direct.movedDist >= distStep * 0.45 || !world) {
    return { movedDist: direct.movedDist, blocked: direct.blocked, angle: desiredAngle };
  }
  // 主方向遇障时按偏好侧尝试绕行偏转角
  const remain = Math.max(0.5, distStep - direct.movedDist);
  const s = preferSign >= 0 ? 1 : -1;
  const offsets = [s * 0.65, -s * 0.65, s * 1.18, -s * 1.18];
  for (const off of offsets) {
    const altAng = desiredAngle + off;
    const probeX = en.x + Math.cos(altAng) * Math.max(14, remain);
    const probeY = en.y + Math.sin(altAng) * Math.max(14, remain);
    if (!_isBlockedForEnemy(world, Math.floor(probeX / TILE_SIZE), Math.floor(probeY / TILE_SIZE))) {
      const mv = safeMoveEnemy(world, en, Math.cos(altAng) * remain, Math.sin(altAng) * remain);
      if (mv.movedDist > 0.25) {
        return { movedDist: direct.movedDist + mv.movedDist, blocked: false, angle: altAng };
      }
    }
  }
  return { movedDist: direct.movedDist, blocked: true, angle: desiredAngle };
}

// ---------------------------------------------------------------------
// 二、高境界威压与怪物原型分配 (assignEnemyArchetype)
// ---------------------------------------------------------------------

/** 判断主角是否达到化神期及以上大能威压门槛（兼容 player.realm >= 6 与 player.realmIdx >= 4） */
export function isHighRealmAweActive(game) {
  const p = game?.player;
  if (!p) return false;
  const rIdx = Number(p.realmIdx);
  if (Number.isFinite(rIdx) && rIdx >= 4) return true;
  const r = Number(p.realm);
  if (Number.isFinite(r) && r >= 6) return true;
  const realmObj = Array.isArray(CFG.REALMS) ? CFG.REALMS[Math.floor(r)] : null;
  if (realmObj && typeof realmObj.name === 'string' && (realmObj.name.includes('化神') || realmObj.name.includes('飞升'))) {
    return true;
  }
  return false;
}

function _isLowTierWeakEnemy(en) {
  if (!en || en.isBoss || en.isRiftBoss || en.isGuardian) return false;
  if (en.immuneToAwe === true) return false;
  const maxHp = _num(en.maxHp, _num(en.hp, 60));
  if (maxHp > 180) return false;
  const tid = String(en.typeId || en.type || '').toLowerCase();
  if (tid.startsWith('boss_')) return false;
  return true;
}

function _shouldHavePackMorale(en, archetype) {
  if (!en || en.isBoss || en.isRiftBoss || en.isGuardian) return false;
  if (en.hasPackMorale === true) return true;
  if (en.hasPackMorale === false) return false;
  if (archetype === ENEMY_ARCHETYPES.SKIRMISHER) return true;
  const tid = String(en.typeId || en.type || '').toLowerCase();
  const nm = String(en.name || '');
  return /raider|bandit|gunner|archer|cultist|priest|soldier|mercenary|scout|skirmisher/.test(tid)
    || /劫修|掠夺|枪手|弓|弩|散修|妖祭|斥候|佣兵/.test(nm)
    || en.faction === 'raider';
}

/**
 * 为敌人分配并初始化确定性战术原型：flanker / skirmisher / charger（附带 pack_morale 标记）
 * 幂等：已有合法 aiArchetype 时保留原设定并补齐运行态字段。
 */
export function assignEnemyArchetype(en) {
  if (!en || typeof en !== 'object') return ENEMY_ARCHETYPES.FLANKER;

  let archetype = en.aiArchetype;
  if (!VALID_ARCHETYPES.has(archetype)) {
    const tid = String(en.typeId || en.type || '').toLowerCase();
    const nm = String(en.name || '');
    const beh = String(en.behavior || '').toLowerCase();
    const role = String(en.aiRole || '').toLowerCase();

    if (
      tid === 'cave_golem' || tid === 'shield_sentinel' || tid === 'volatile_golem'
      || tid === 'boss_deerclops' || tid === 'boss_bronze'
      || role === 'sapper' || en.isSapper === true
      || /golem|charger|juggernaut|rhino|boar|bull|brute|bruiser|heavy|crusher|rammer|beast/.test(tid)
      || /凿岩|巨兽|重甲|傀儡|狂暴|盾卫|蛮牛|铁甲/.test(nm)
    ) {
      archetype = ENEMY_ARCHETYPES.CHARGER;
    } else if (
      tid === 'raider' || tid === 'qi_leech_priest'
      || (en.ranged === true && !en.isBoss)
      || role === 'artillery' || role === 'skirmisher' || role === 'sniper'
      || beh === 'qi_leech'
      || /raider|gunner|archer|crossbow|sniper|shooter|bandit|cultist|priest|mage|skirmisher/.test(tid)
      || /劫修|枪手|弓|弩|祭司|散修|掠夺|炮手|火枪/.test(nm)
    ) {
      archetype = ENEMY_ARCHETYPES.SKIRMISHER;
    } else {
      archetype = ENEMY_ARCHETYPES.FLANKER;
    }
    en.aiArchetype = archetype;
  }

  if (typeof en.hasPackMorale !== 'boolean') {
    en.hasPackMorale = _shouldHavePackMorale(en, archetype);
  }
  if (en.flankSign !== 1 && en.flankSign !== -1) en.flankSign = _hashSign(en);
  if (en.strafeSign !== 1 && en.strafeSign !== -1) en.strafeSign = _hashSign(en);
  if (typeof en.aiState !== 'string') en.aiState = 'idle';
  if (typeof en.moraleState !== 'string') en.moraleState = 'steady';
  if (!Number.isFinite(en.lungeCd)) en.lungeCd = 0;
  if (!Number.isFinite(en.lungeTelegraph)) en.lungeTelegraph = 0;
  if (!Number.isFinite(en.lungeBurstTimer)) en.lungeBurstTimer = 0;
  if (!Number.isFinite(en.grenadeCd)) en.grenadeCd = 0;
  if (!Number.isFinite(en.chargeCd)) en.chargeCd = 0;
  if (!Number.isFinite(en.chargeTelegraph)) en.chargeTelegraph = 0;
  if (!Number.isFinite(en.chargeBurstTimer)) en.chargeBurstTimer = 0;
  if (!Number.isFinite(en.strafeFlipTimer)) en.strafeFlipTimer = 2.2;
  if (!Number.isFinite(en.flankFlipCd)) en.flankFlipCd = 0;
  if (!Number.isFinite(en.aweBubbleCd)) en.aweBubbleCd = 0;
  return archetype;
}

export function getEnemyArchetype(en) {
  return assignEnemyArchetype(en);
}

// ---------------------------------------------------------------------
// 三、四大战术行为实现
// ---------------------------------------------------------------------

function _pushTelegraphSafe(game, tg, maxActive = 14) {
  if (!game) return null;
  const layer = game.activeLayer || 'surface';
  if (!Array.isArray(game.telegraphs)) game.telegraphs = [];
  if (game._telegraphLayer !== layer) {
    game._telegraphLayer = layer;
  }
  if (game.telegraphs.length >= maxActive) return null;
  game.telegraphs.push(tg);
  return tg;
}

/** 行为 4A：高境界大能威压惊恐退避 */
function _stepRealmAweFlee(game, world, en, p, dt, spd) {
  en.lungeTelegraph = 0;
  en.lungeBurstTimer = 0;
  en.lungeFlash = false;
  en.chargeTelegraph = 0;
  en.chargeBurstTimer = 0;
  en.moraleState = 'terrified';
  en.aiState = 'awe_flee';
  en.aweFleeTimer = 1.2;

  const fleeAng = Math.atan2(en.y - p.y, en.x - p.x);
  const fleeSpd = Math.max(spd * 1.15, 76);
  const mv = _moveWithSteer(world, en, fleeAng, fleeSpd * dt, en.flankSign);
  en.facing = mv.angle;
  en.vx = Math.cos(mv.angle) * fleeSpd;
  en.vy = Math.sin(mv.angle) * fleeSpd;

  if ((en.aweBubbleCd || 0) <= 0) {
    en.aweBubbleCd = 2.8;
    game.spawnFloat?.(en.x, en.y - 24, '😰 威压震慑！', '#fde047');
    game.spawnParticles?.(en.x, en.y - 8, '#fef08a', 4);
  }
  return {
    handled: true,
    archetype: en.aiArchetype,
    action: 'awe_flee',
    moraleState: 'terrified',
    wantsFire: false,
    moved: mv.movedDist,
  };
}

/** 行为 4B：低血掠夺者撤退 + 吹号求援唤醒 420px 友军 */
function _stepMoraleRetreatAndHorn(game, world, enemies, en, target, dt, spd) {
  en.lungeTelegraph = 0;
  en.lungeBurstTimer = 0;
  en.lungeFlash = false;
  en.chargeTelegraph = 0;
  en.chargeBurstTimer = 0;
  en.moraleState = 'retreating';
  en.aiState = 'morale_retreat';

  let hornBlown = false;
  let ralliedCount = 0;
  if (!en._hornBlown) {
    en._hornBlown = true;
    en.hornAlertTimer = 1.4;
    hornBlown = true;
    game.audio?.play?.('raider_horn') || game.audio?.play?.('boss_telegraph');
    game.spawnFloat?.(en.x, en.y - 26, '📣 吹号求援！', '#f59e0b');
    if (Array.isArray(game.effects)) {
      game.effects.push({
        type: 'shockwave',
        x: en.x,
        y: en.y,
        radius: 190,
        life: 0.65,
        maxLife: 0.65,
        color: '#f59e0b',
      });
    }
    game.spawnParticles?.(en.x, en.y - 10, '#fbbf24', 10);

    // 唤醒周围 420px 游荡/休眠敌兵合围
    for (const ally of enemies) {
      if (!ally || ally === en || (ally.hp || 0) <= 0) continue;
      const ad = Math.hypot((ally.x || 0) - en.x, (ally.y || 0) - en.y);
      if (ad <= 420) {
        ally.aggro = true;
        ally.alerted = true;
        ally.rallyTarget = { x: target.x, y: target.y, timer: 10.0 };
        ally.investigateTarget = { x: target.x, y: target.y, timer: 10.0 };
        ralliedCount += 1;
      }
    }
  }

  // 寻找附近较健康的同伴作为掩护撤退方向
  let bestAlly = null;
  let bestAllyDist = 420;
  const selfToTarget = Math.hypot(target.x - en.x, target.y - en.y);
  for (const ally of enemies) {
    if (!ally || ally === en || (ally.hp || 0) <= 0) continue;
    const allyMax = _num(ally.maxHp, _num(ally.hp, 100));
    if (ally.hp < allyMax * 0.35) continue;
    const d = Math.hypot(ally.x - en.x, ally.y - en.y);
    if (d < bestAllyDist) {
      const allyToTarget = Math.hypot(target.x - ally.x, target.y - ally.y);
      if (allyToTarget >= selfToTarget - 48) {
        bestAllyDist = d;
        bestAlly = ally;
      }
    }
  }

  const awayAng = Math.atan2(en.y - target.y, en.x - target.x);
  let retreatAng = awayAng;
  if (bestAlly && bestAllyDist > 40) {
    const allyAng = Math.atan2(bestAlly.y - en.y, bestAlly.x - en.x);
    const rx = Math.cos(awayAng) * 0.65 + Math.cos(allyAng) * 0.35;
    const ry = Math.sin(awayAng) * 0.65 + Math.sin(allyAng) * 0.35;
    if (Math.hypot(rx, ry) > 1e-4) retreatAng = Math.atan2(ry, rx);
  }

  const retreatSpd = Math.max(spd * 1.08, 74);
  const mv = _moveWithSteer(world, en, retreatAng, retreatSpd * dt, en.strafeSign);
  en.facing = mv.angle;
  en.vx = Math.cos(mv.angle) * retreatSpd;
  en.vy = Math.sin(mv.angle) * retreatSpd;

  return {
    handled: true,
    archetype: en.aiArchetype,
    action: 'morale_retreat',
    moraleState: 'retreating',
    hornBlown,
    ralliedCount,
    wantsFire: false,
    moved: mv.movedDist,
  };
}

/** 行为 1：flanker（尸傀 / 狼群左右侧翼包抄 + 0.45s 红闪扑杀前摇 + 锁定方向突进扑咬） */
function _stepFlanker(game, world, enemies, en, target, dist, angleToTarget, dt, spd, ctx) {
  // 1) 正在扑杀突进阶段（锁定 lungeDir 不再自瞄，玩家可精准 Space 翻滚反杀）
  if ((en.lungeBurstTimer || 0) > 0) {
    en.lungeBurstTimer = Math.max(0, en.lungeBurstTimer - dt);
    en.lungeFlash = false;
    en.aiState = 'lunge_burst';
    const dir = Number.isFinite(en.lungeDir) ? en.lungeDir : angleToTarget;
    const burstSpd = Math.max(spd * 2.55, 250);
    const mv = safeMoveEnemy(world, en, Math.cos(dir) * burstSpd * dt, Math.sin(dir) * burstSpd * dt);
    en.facing = dir;
    en.vx = Math.cos(dir) * burstSpd;
    en.vy = Math.sin(dir) * burstSpd;
    if (Math.random() < dt * 22) {
      game.spawnParticles?.(en.x, en.y - 4, '#ef4444', 1);
    }

    let lungeHit = false;
    const postDist = Math.hypot(target.x - en.x, target.y - en.y);
    if (postDist <= 30 && !en.lungeHitDone) {
      en.lungeHitDone = true;
      lungeHit = true;
      if (typeof ctx?.onMeleeHit === 'function') {
        try { ctx.onMeleeHit(en, target, 1.25); } catch (_) {}
      }
    }
    if (mv.blocked || en.lungeBurstTimer <= 0) {
      en.lungeBurstTimer = 0;
      en.lungeCd = 2.8;
      en.aiState = 'flanking';
    }
    return {
      handled: true,
      archetype: ENEMY_ARCHETYPES.FLANKER,
      action: 'lunge_burst',
      lungeHit,
      wantsFire: false,
      moved: mv.movedDist,
    };
  }

  // 2) 正在 0.45s 红闪扑杀前摇（原地俯身蓄力预警）
  if ((en.lungeTelegraph || 0) > 0) {
    en.lungeTelegraph = Math.max(0, en.lungeTelegraph - dt);
    en.lungeFlash = true;
    en.aiState = 'lunge_telegraph';
    en.vx = 0;
    en.vy = 0;
    en.facing = Number.isFinite(en.lungeDir) ? en.lungeDir : angleToTarget;

    if (en.lungeTelegraph <= 0) {
      en.lungeFlash = false;
      en.lungeBurstTimer = 0.28;
      en.lungeHitDone = false;
      en.aiState = 'lunge_burst';
      game.audio?.play?.('monster_lunge') || game.audio?.play?.('dash');
      game.spawnParticles?.(en.x, en.y - 4, '#ef4444', 7);
      return {
        handled: true,
        archetype: ENEMY_ARCHETYPES.FLANKER,
        action: 'lunge_launch',
        lungeDir: en.lungeDir,
        wantsFire: false,
        moved: 0,
      };
    }
    return {
      handled: true,
      archetype: ENEMY_ARCHETYPES.FLANKER,
      action: 'lunge_telegraph',
      remaining: en.lungeTelegraph,
      wantsFire: false,
      moved: 0,
    };
  }

  // 3) 进入 95px 内触发 0.45s 红闪扑杀前摇
  if (dist <= 95 && dist >= 26 && (en.lungeCd || 0) <= 0 && hasLineOfSight(world, en.x, en.y, target.x, target.y)) {
    en.lungeTelegraph = 0.45;
    en.lungeTelegraphMax = 0.45;
    en.lungeDir = angleToTarget;
    en.lungeFlash = true;
    en.aiState = 'lunge_telegraph';
    en.vx = 0;
    en.vy = 0;
    en.facing = angleToTarget;

    const lungeLen = Math.min(112, Math.max(68, dist + 24));
    _pushTelegraphSafe(game, {
      kind: 'line',
      type: 'line',
      shape: 'line',
      x: en.x,
      y: en.y,
      x2: en.x + Math.cos(angleToTarget) * lungeLen,
      y2: en.y + Math.sin(angleToTarget) * lungeLen,
      angle: angleToTarget,
      length: lungeLen,
      width: 24,
      timer: 0.45,
      maxTimer: 0.45,
      dmg: 0,
      visualOnly: true,
      sourceId: en.id,
      sourceEnemy: en,
      color: '#ef4444',
      effectType: 'slash',
      label: '扑杀',
      layer: game.activeLayer || 'surface',
    }, 12);
    game.audio?.play?.('monster_lunge');
    game.spawnParticles?.(en.x, en.y - 6, '#ef4444', 6);
    return {
      handled: true,
      archetype: ENEMY_ARCHETYPES.FLANKER,
      action: 'lunge_telegraph_start',
      telegraph: 0.45,
      lungeDir: angleToTarget,
      wantsFire: false,
      moved: 0,
    };
  }

  // 4) 同伴分流左右侧翼包抄 + 群体分离（拒绝单列排队傻走）
  let leftCount = 0;
  let rightCount = 0;
  let sepX = 0;
  let sepY = 0;
  const fwdX = Math.cos(angleToTarget);
  const fwdY = Math.sin(angleToTarget);

  for (const ally of enemies) {
    if (!ally || ally === en || (ally.hp || 0) <= 0) continue;
    const dx = en.x - ally.x;
    const dy = en.y - ally.y;
    const d = Math.hypot(dx, dy);
    if (d > 150 || d < 1e-4) continue;

    // 防叠罗汉分离斥力
    if (d < 42) {
      const push = (42 - d) / 42;
      sepX += (dx / d) * push;
      sepY += (dy / d) * push;
    }

    // 统计左右侧翼人数以动态均衡包抄
    const ax = ally.x - target.x;
    const ay = ally.y - target.y;
    const cross = fwdX * ay - fwdY * ax;
    if (cross >= 0) rightCount++;
    else leftCount++;
  }

  if ((en.flankFlipCd || 0) <= 0) {
    if (en.flankSign > 0 && rightCount >= leftCount + 2) {
      en.flankSign = -1;
      en.flankFlipCd = 2.4;
    } else if (en.flankSign < 0 && leftCount >= rightCount + 2) {
      en.flankSign = 1;
      en.flankFlipCd = 2.4;
    }
  }

  // 依据距离动态弧线切入侧翼：中距大幅绕侧，近距收口合围
  const flankArc = dist > 95 && dist < 310
    ? en.flankSign * _clamp(0.38 + (dist - 95) / 360, 0.38, 0.86)
    : en.flankSign * 0.22;
  const baseAng = angleToTarget + flankArc;

  let moveX = Math.cos(baseAng);
  let moveY = Math.sin(baseAng);
  if (Math.hypot(sepX, sepY) > 0.05) {
    moveX += sepX * 0.65;
    moveY += sepY * 0.65;
  }
  const desiredAng = Math.atan2(moveY, moveX);
  const moveSpd = spd * (dist > 110 ? 1.04 : 0.96);

  en.aiState = 'flanking';
  let moved = 0;
  if (dist > 26) {
    const mv = _moveWithSteer(world, en, desiredAng, moveSpd * dt, en.flankSign);
    moved = mv.movedDist;
    en.facing = angleToTarget;
    en.vx = Math.cos(mv.angle) * moveSpd;
    en.vy = Math.sin(mv.angle) * moveSpd;
  } else {
    en.facing = angleToTarget;
    en.vx = 0;
    en.vy = 0;
  }

  return {
    handled: true,
    archetype: ENEMY_ARCHETYPES.FLANKER,
    action: 'flank_approach',
    flankSign: en.flankSign,
    flankArc,
    wantsFire: false,
    moved,
  };
}

/** 行为 2：skirmisher（150~240px 最佳射距风筝拉扯 + 贴脸后撤侧步 + 掩体 1.2s 红圈爆裂符逼位） */
function _stepSkirmisher(game, world, en, target, dist, angleToTarget, dt, spd) {
  const los = hasLineOfSight(world, en.x, en.y, target.x, target.y);

  // 1) 主角躲在墙体/山岩掩体后：投掷带 1.2s 红圈预警的爆裂手雷/燃烧符逼出掩体！
  if (!los && dist >= 60 && dist <= 310 && (en.grenadeCd || 0) <= 0) {
    en.grenadeCd = 5.2;
    en.aiState = 'lob_grenade';
    en.facing = angleToTarget;
    en.vx = 0;
    en.vy = 0;

    const grenDmg = Math.max(18, Math.round(_num(en.dmg, 20) * 1.25));
    const tg = _pushTelegraphSafe(game, {
      kind: 'circle',
      type: 'circle',
      shape: 'circle',
      x: target.x,
      y: target.y,
      radius: 66,
      originX: en.x,
      originY: en.y,
      timer: 1.2,
      maxTimer: 1.2,
      dmg: grenDmg,
      visualOnly: false,
      sourceId: en.id,
      sourceEnemy: en,
      color: '#ef4444',
      effectType: 'fire',
      label: '爆裂燃烧符',
      layer: game.activeLayer || 'surface',
      isGrenade: true,
    }, 14);

    if (Array.isArray(game.effects)) {
      game.effects.push({
        type: 'shockwave',
        x: en.x,
        y: en.y,
        radius: 36,
        life: 0.28,
        maxLife: 0.28,
        color: '#f97316',
      });
    }
    game.spawnFloat?.(en.x, en.y - 24, '💣 投掷燃烧符！', '#f97316');
    game.audio?.play?.('throw') || game.audio?.play?.('boss_telegraph');

    return {
      handled: true,
      archetype: ENEMY_ARCHETYPES.SKIRMISHER,
      action: 'lob_grenade',
      los: false,
      telegraph: tg,
      wantsFire: false,
      moved: 0,
    };
  }

  // 2) 定期变换侧步方向，防止运动轨迹僵硬
  en.strafeFlipTimer = (en.strafeFlipTimer ?? 2.2) - dt;
  if (en.strafeFlipTimer <= 0) {
    en.strafeSign = en.strafeSign >= 0 ? -1 : 1;
    en.strafeFlipTimer = 2.0 + ((Math.abs(_num(en.x) + _num(en.y)) % 120) / 100);
  }

  const strafeAng = angleToTarget + en.strafeSign * (Math.PI * 0.5);
  let moveAng = strafeAng;
  let moveSpd = spd * 0.85;
  let action = 'strafe_hold';

  if (dist < 150) {
    // 主角贴脸：边退边侧步拉扯风筝
    const backAng = angleToTarget + Math.PI;
    const mx = Math.cos(backAng) * 0.72 + Math.cos(strafeAng) * 0.55;
    const my = Math.sin(backAng) * 0.72 + Math.sin(strafeAng) * 0.55;
    moveAng = Math.atan2(my, mx);
    moveSpd = spd * 1.02;
    action = 'kite_retreat';
  } else if (dist > 240 || !los) {
    // 过远或无视线：斜向包抄切角进入 150~240px 最佳射距
    const advAng = angleToTarget + en.strafeSign * (los ? 0.30 : 0.62);
    moveAng = advAng;
    moveSpd = spd * 0.96;
    action = los ? 'advance_range' : 'seek_los';
  } else {
    // 150~240px 黄金射距：轻微修正至 195px 并持续侧步走位
    const radialCorr = _clamp((dist - 195) / 120, -0.35, 0.35);
    const mx = Math.cos(strafeAng) + Math.cos(angleToTarget) * radialCorr;
    const my = Math.sin(strafeAng) + Math.sin(angleToTarget) * radialCorr;
    moveAng = Math.atan2(my, mx);
    moveSpd = spd * 0.82;
    action = 'strafe_hold';
  }

  const mv = _moveWithSteer(world, en, moveAng, moveSpd * dt, en.strafeSign);
  if (mv.blocked) {
    en.strafeSign = en.strafeSign >= 0 ? -1 : 1;
    en.strafeFlipTimer = 1.6;
  }

  en.aiState = action;
  en.facing = angleToTarget;
  en.vx = Math.cos(mv.angle) * moveSpd;
  en.vy = Math.sin(mv.angle) * moveSpd;

  return {
    handled: true,
    archetype: ENEMY_ARCHETYPES.SKIRMISHER,
    action,
    los,
    wantsFire: los && dist <= 265 && dist >= 65,
    strafeSign: en.strafeSign,
    moved: mv.movedDist,
  };
}

/** 判定冲锋撞击障碍：可撞碎（树/木墙/受损山岩）vs 坚硬阻挡（完整花岗岩/石钢墙触发 1.6s 自眩） */
function _resolveChargerObstacle(game, world, en, tx, ty, ctx) {
  if (!world) return { kind: 'clear' };
  if (!world.isInfinite && (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height)) {
    return { kind: 'hard_wall', reason: 'world_edge' };
  }
  const tile = World.getTile(world, tx, ty, false);
  if (!tile) return { kind: 'hard_wall', reason: 'void' };

  const wx = tx * TILE_SIZE + 16;
  const wy = ty * TILE_SIZE + 16;

  // 0) 巨构地基永不可被怪物冲锋破坏，视作坚硬阻挡触发眩晕
  if ((typeof World.hasReservedFootprint === 'function' && World.hasReservedFootprint(tile)) || tile.megaFootprint) {
    return { kind: 'hard_wall', reason: 'megastructure', tx, ty };
  }

  // 1) 山体岩石判定：受损山岩可直接撞碎，完整坚硬花岗岩触发撞岩眩晕 1.6s！
  if (World.hasMountainRock(tile)) {
    const rk = tile.rock;
    const maxHp = Math.max(1, _num(rk.maxHp, 160));
    const curHp = _num(rk.hp, maxHp);
    const isDamaged = curHp < maxHp * 0.85 || rk.damaged === true;
    const isHardGranite = String(rk.type || 'granite') === 'granite' && !isDamaged;

    if (isDamaged) {
      tile.rock = null;
      tile.ground = 'cave_stone';
      tile.overheadMountain = false;
      tile.resource = null;
      game.addScreenShake?.(5.2);
      game.audio?.play?.('mine_rock') || game.audio?.play?.('cannon');
      game.spawnParticles?.(wx, wy, '#94a3b8', 12);
      game.spawnFloat?.(wx, wy - 20, '💥 冲锋破岩！', '#f59e0b');
      return { kind: 'smashed', smashedType: 'damaged_rock', tx, ty };
    }
    return { kind: 'hard_wall', reason: isHardGranite ? 'granite' : `intact_${rk.type || 'rock'}`, tx, ty };
  }

  // 2) 木墙 / 栅栏 / 轻质工事：冲锋直接撞碎！
  if (tile.building && !tile.building.blueprint) {
    const bid = String(tile.building.id || '');
    const bHp = _num(tile.building.hp, 120);
    if (WOOD_WALL_BUILDINGS.has(bid) || (!HARD_WALL_BUILDINGS.has(bid) && bHp <= 180)) {
      if (typeof ctx?.onSmashBuilding === 'function') {
        try { ctx.onSmashBuilding(tx, ty, tile.building, en); } catch (_) {}
      } else {
        tile.building = null;
        if (world._buildingCoords instanceof Map) world._buildingCoords.delete(`${tx},${ty}`);
      }
      game.addScreenShake?.(4.2);
      game.audio?.play?.('chop') || game.audio?.play?.('hit');
      game.spawnParticles?.(wx, wy, '#d97706', 10);
      game.spawnFloat?.(wx, wy - 18, '💥 撞碎木障！', '#fbbf24');
      return { kind: 'smashed', smashedType: bid || 'wood_wall', tx, ty };
    }
    if (World.isTileBlocked(world, tx, ty, false, true)) {
      return { kind: 'hard_wall', reason: bid || 'building', tx, ty };
    }
  }

  // 3) 树木 / 竹林 / 灌木：直接撞碎清道！
  if (tile.resource && BREAKABLE_RESOURCES.has(String(tile.resource.type || ''))) {
    const rType = tile.resource.type;
    tile.resource = null;
    game.addScreenShake?.(3.0);
    game.audio?.play?.('chop') || game.audio?.play?.('hit');
    game.spawnParticles?.(wx, wy, '#a16207', 9);
    return { kind: 'smashed', smashedType: rType, tx, ty };
  }

  // 4) 废墟实墙等硬阻挡
  if (tile.ground === 'ruin_wall' || tile.ground === 'mountain') {
    return { kind: 'hard_wall', reason: tile.ground, tx, ty };
  }
  if (World.isTileBlocked(world, tx, ty, false, true)) {
    return { kind: 'hard_wall', reason: tile.ground || 'blocked', tx, ty };
  }
  return { kind: 'clear' };
}

/** 行为 3：charger（0.8s 紫红冲锋双轨 + 高速破障冲锋 + 撞硬岩自眩 1.6s） */
function _stepCharger(game, world, en, target, dist, angleToTarget, dt, spd, ctx) {
  // 1) 高速冲锋阶段
  if ((en.chargeBurstTimer || 0) > 0) {
    en.chargeBurstTimer = Math.max(0, en.chargeBurstTimer - dt);
    en.aiState = 'charge_burst';
    const dir = Number.isFinite(en.chargeDir) ? en.chargeDir : angleToTarget;
    const burstSpd = Math.max(spd * 2.85, 245);
    const totalStep = burstSpd * dt;
    const steps = Math.max(1, Math.ceil(totalStep / 8));
    const stepLen = totalStep / steps;
    const cos = Math.cos(dir);
    const sin = Math.sin(dir);

    let movedDist = 0;
    let chargeHit = false;
    const smashedObstacles = [];

    for (let s = 0; s < steps; s++) {
      const nx = en.x + cos * stepLen;
      const ny = en.y + sin * stepLen;
      const ntx = Math.floor(nx / TILE_SIZE);
      const nty = Math.floor(ny / TILE_SIZE);

      // 仅在跨入新格或前方格可能含可撞碎资源/阻挡时校验
      const obs = _resolveChargerObstacle(game, world, en, ntx, nty, ctx);
      if (obs.kind === 'smashed') {
        smashedObstacles.push(obs.smashedType);
      } else if (obs.kind === 'hard_wall') {
        // 撞上完整花岗岩 / 坚硬墙体 -> 自我眩晕 1.6s 露出破绽！
        en.chargeBurstTimer = 0;
        en.chargeCd = 4.6;
        en.stunTimer = Math.max(_num(en.stunTimer, 0), 1.6);
        en.vulnerableTimer = Math.max(_num(en.vulnerableTimer, 0), 1.6);
        en.aiState = 'wall_stunned';
        en.vx = 0;
        en.vy = 0;
        game.addScreenShake?.(7.5);
        game.audio?.play?.('cannon') || game.audio?.play?.('hit');
        game.spawnParticles?.(en.x, en.y - 8, '#facc15', 14);
        game.spawnFloat?.(en.x, en.y - 26, '💫 撞岩眩晕！', '#facc15');
        return {
          handled: true,
          archetype: ENEMY_ARCHETYPES.CHARGER,
          action: 'wall_slam_stun',
          stunTimer: en.stunTimer,
          hitObstacle: obs.reason,
          smashedObstacles,
          chargeHit,
          wantsFire: false,
          moved: movedDist,
        };
      }

      // 再次经 World.isTileBlocked 双保险落位
      if (!_isBlockedForEnemy(world, ntx, nty)) {
        en.x = nx;
        en.y = ny;
        movedDist += stepLen;
      } else {
        break;
      }

      // 撞击目标判定
      if (!en.chargeHitDone && Math.hypot(target.x - en.x, target.y - en.y) <= 34) {
        en.chargeHitDone = true;
        chargeHit = true;
        if (typeof ctx?.onMeleeHit === 'function') {
          try { ctx.onMeleeHit(en, target, 1.5); } catch (_) {}
        }
      }
    }

    en.facing = dir;
    en.vx = cos * burstSpd;
    en.vy = sin * burstSpd;
    if (Math.random() < dt * 24) {
      game.spawnParticles?.(en.x, en.y - 4, '#d946ef', 2);
    }

    if (en.chargeBurstTimer <= 0) {
      en.chargeCd = 4.2;
      en.aiState = 'heavy_advance';
    }
    return {
      handled: true,
      archetype: ENEMY_ARCHETYPES.CHARGER,
      action: 'charge_burst',
      smashedObstacles,
      chargeHit,
      wantsFire: false,
      moved: movedDist,
    };
  }

  // 2) 0.8s 紫红冲锋双轨前摇蓄力
  if ((en.chargeTelegraph || 0) > 0) {
    en.chargeTelegraph = Math.max(0, en.chargeTelegraph - dt);
    en.aiState = 'charge_telegraph';
    en.vx = 0;
    en.vy = 0;
    en.facing = Number.isFinite(en.chargeDir) ? en.chargeDir : angleToTarget;

    if (en.chargeTelegraph <= 0) {
      en.chargeBurstTimer = 0.85;
      en.chargeHitDone = false;
      en.aiState = 'charge_burst';
      game.audio?.play?.('monster_lunge') || game.audio?.play?.('dash');
      game.spawnParticles?.(en.x, en.y - 6, '#d946ef', 10);
      return {
        handled: true,
        archetype: ENEMY_ARCHETYPES.CHARGER,
        action: 'charge_launch',
        chargeDir: en.chargeDir,
        wantsFire: false,
        moved: 0,
      };
    }
    return {
      handled: true,
      archetype: ENEMY_ARCHETYPES.CHARGER,
      action: 'charge_telegraph',
      remaining: en.chargeTelegraph,
      wantsFire: false,
      moved: 0,
    };
  }

  // 3) 进入 80~340px 发动 0.8s 紫红冲锋双轨预警
  if (dist >= 80 && dist <= 340 && (en.chargeCd || 0) <= 0) {
    en.chargeTelegraph = 0.8;
    en.chargeTelegraphMax = 0.8;
    en.chargeDir = angleToTarget;
    en.aiState = 'charge_telegraph';
    en.vx = 0;
    en.vy = 0;
    en.facing = angleToTarget;

    const railLen = Math.min(300, Math.max(170, dist + 80));
    const railTg = _pushTelegraphSafe(game, {
      kind: 'rail',
      type: 'rail',
      shape: 'rail',
      x: en.x,
      y: en.y,
      x2: en.x + Math.cos(angleToTarget) * railLen,
      y2: en.y + Math.sin(angleToTarget) * railLen,
      angle: angleToTarget,
      length: railLen,
      width: 42,
      railGap: 18,
      timer: 0.8,
      maxTimer: 0.8,
      dmg: 0,
      visualOnly: true,
      sourceId: en.id,
      sourceEnemy: en,
      color: '#d946ef',
      effectType: 'charge',
      label: '狂暴冲锋',
      layer: game.activeLayer || 'surface',
    }, 12);
    game.audio?.play?.('boss_telegraph');
    game.spawnFloat?.(en.x, en.y - 24, '⚡ 蓄力冲锋！', '#d946ef');
    return {
      handled: true,
      archetype: ENEMY_ARCHETYPES.CHARGER,
      action: 'charge_telegraph_start',
      telegraph: railTg,
      chargeDir: angleToTarget,
      wantsFire: false,
      moved: 0,
    };
  }

  // 4) 冷却期间沉稳压近
  en.aiState = 'heavy_advance';
  let moved = 0;
  if (dist > 28) {
    const mv = _moveWithSteer(world, en, angleToTarget, spd * dt, en.flankSign);
    moved = mv.movedDist;
    en.facing = angleToTarget;
    en.vx = Math.cos(mv.angle) * spd;
    en.vy = Math.sin(mv.angle) * spd;
  } else {
    en.facing = angleToTarget;
    en.vx = 0;
    en.vy = 0;
  }
  return {
    handled: true,
    archetype: ENEMY_ARCHETYPES.CHARGER,
    action: 'heavy_advance',
    wantsFire: false,
    moved,
  };
}

// ---------------------------------------------------------------------
// 四、主入口：updateSmartEnemyAI(game, en, dt, ctx)
// ---------------------------------------------------------------------
export function updateSmartEnemyAI(game, en, dt, ctx = {}) {
  if (!game || !en || typeof en !== 'object') return { handled: false, action: 'invalid_args' };
  if (!Number.isFinite(dt) || dt <= 0) return { handled: false, action: 'zero_dt' };
  if ((en.hp || 0) <= 0) return { handled: false, action: 'dead' };
  if (!Number.isFinite(en.x) || !Number.isFinite(en.y)) return { handled: false, action: 'nan_pos' };

  const safeDt = Math.min(0.15, dt);
  const archetype = assignEnemyArchetype(en);
  const world = _getWorld(game, ctx);
  const enemies = _getEnemiesList(game, ctx);

  // 冷却推进
  en.lungeCd = Math.max(0, _num(en.lungeCd, 0) - safeDt);
  en.grenadeCd = Math.max(0, _num(en.grenadeCd, 0) - safeDt);
  en.chargeCd = Math.max(0, _num(en.chargeCd, 0) - safeDt);
  en.flankFlipCd = Math.max(0, _num(en.flankFlipCd, 0) - safeDt);
  en.aweBubbleCd = Math.max(0, _num(en.aweBubbleCd, 0) - safeDt);
  en.vulnerableTimer = Math.max(0, _num(en.vulnerableTimer, 0) - safeDt);
  en.hornAlertTimer = Math.max(0, _num(en.hornAlertTimer, 0) - safeDt);
  en.aweFleeTimer = Math.max(0, _num(en.aweFleeTimer, 0) - safeDt);

  // 眩晕保护（独立调用时也绝不行动或穿墙）
  if (_num(en.stunTimer, 0) > 0) {
    if (ctx?.decrementStun !== false) {
      en.stunTimer = Math.max(0, en.stunTimer - safeDt);
    }
    en.vx = 0;
    en.vy = 0;
    en.aiState = 'stunned';
    return {
      handled: true,
      archetype,
      action: 'stunned',
      stunTimer: en.stunTimer,
      wantsFire: false,
      moved: 0,
    };
  }

  // 若尚未仇恨但收到号角求援（rallyTarget），先向集结点快速集结
  if (!en.aggro && en.rallyTarget && _num(en.rallyTarget.timer, 0) > 0) {
    en.rallyTarget.timer -= safeDt;
    const rx = _num(en.rallyTarget.x, en.x);
    const ry = _num(en.rallyTarget.y, en.y);
    const rDist = Math.hypot(rx - en.x, ry - en.y);
    if (rDist <= 34 || en.rallyTarget.timer <= 0) {
      en.rallyTarget = null;
    } else {
      const rAng = Math.atan2(ry - en.y, rx - en.x);
      const rSpd = _num(ctx?.speed, _num(en.speed, 70)) * 1.05;
      const mv = _moveWithSteer(world, en, rAng, rSpd * safeDt, en.flankSign);
      en.facing = mv.angle;
      en.vx = Math.cos(mv.angle) * rSpd;
      en.vy = Math.sin(mv.angle) * rSpd;
      en.aiState = 'rallying';
      return { handled: true, archetype, action: 'rally_converge', wantsFire: false, moved: mv.movedDist };
    }
  }

  const target = ctx?.target || game.player;
  if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) {
    return { handled: false, action: 'no_target' };
  }

  const baseSpd = _num(ctx?.speed, _num(en.speed, 70) * (_num(en.slowTimer, 0) > 0 ? 0.45 : 1.0));
  const spd = Math.max(24, baseSpd);
  const dx = target.x - en.x;
  const dy = target.y - en.y;
  const dist = Math.hypot(dx, dy);
  const angleToTarget = dist > 1e-5 ? Math.atan2(dy, dx) : _num(en.facing, 0);

  // 优先级 1：化神期大能威压惊恐退避（仅对非 Boss 低阶弱怪生效）
  const player = game.player;
  if (player && Number.isFinite(player.x) && Number.isFinite(player.y) && isHighRealmAweActive(game) && _isLowTierWeakEnemy(en)) {
    const pDist = Math.hypot(player.x - en.x, player.y - en.y);
    if (pDist <= 250) {
      return _stepRealmAweFlee(game, world, en, player, safeDt, spd);
    }
  }

  // 优先级 2：低血掠夺者 (<28% HP) 撤退 + 吹号唤醒 420px 友军合围
  const maxHp = Math.max(1, _num(en.maxHp, _num(en.hp, 100)));
  if (en.hasPackMorale && !en.isBoss && !en.isRiftBoss && (en.hp / maxHp) < 0.28) {
    return _stepMoraleRetreatAndHorn(game, world, enemies, en, target, safeDt, spd);
  }

  en.moraleState = 'steady';

  // 优先级 3：按原型分派战术行为树
  let res;
  if (archetype === ENEMY_ARCHETYPES.SKIRMISHER) {
    res = _stepSkirmisher(game, world, en, target, dist, angleToTarget, safeDt, spd);
  } else if (archetype === ENEMY_ARCHETYPES.CHARGER) {
    res = _stepCharger(game, world, en, target, dist, angleToTarget, safeDt, spd, ctx);
  } else {
    res = _stepFlanker(game, world, enemies, en, target, dist, angleToTarget, safeDt, spd, ctx);
  }
  if (res && typeof res === 'object' && !res.moraleState) {
    res.moraleState = en.moraleState;
  }
  return res;
}
