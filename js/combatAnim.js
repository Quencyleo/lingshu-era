/**
 * ============================================================================
 * 灵枢纪元：万象宗门 — 通用战斗动作骨架与刀光受击特效引擎 (js/combatAnim.js)
 * ============================================================================
 *
 * 【双人并行扩展指南 / Co-Developer Extensibility Guide】
 * 本模块采用“零侵入 WeakMap 骨架 + 数据驱动注册表”设计：
 *   - 瞬态动画状态全部寄存在模块内部 WeakMap，绝不污染实体存档 JSON / Schema v5；
 *   - 世界主画布 (renderer.js) 与捏脸预览画布 (ui.js) 共用同一套 stepAndSampleRig + drawRigVfxOverlay；
 *   - 两位协作者可以完全并行扩展新动作、受击反应与刀光/受击特效，**无需修改 renderer.js**：
 *
 *   1) 协作者 A — 新增打击动作档案 (Strike Profile)：
 *      调用 `registerStrikeProfile('whirl_slash', { duration: 0.34, defaultVfx: 'whirl_arc', ... })`
 *      在 `sample(p, state)` 中仅需返回局部形变 `{ offsetX, offsetY, scaleX, scaleY, rotation, flashColor?, flashAlpha? }`。
 *      若有多段连招，可配置 `comboSteps: 3` 与 `comboWindow: 0.95`，并按 `state.comboStep` 切换动作与 `defaultVfx(state)`。
 *
 *   2) 协作者 A/B — 新增受击反馈档案 (Hurt Profile)：
 *      调用 `registerHurtProfile('frost_shatter', { duration: 0.28, defaultVfx: 'frost_burst', sample(p, state) { ... } })`
 *      `state.angle` 始终指向“远离攻击者的击退方向”，可自由组合击退、颤动、挤压与多段闪白着色。
 *
 *   3) 协作者 B — 新增刀光 / 弹口 / 符印 / 受击火花绘制器 (VFX Drawer)：
 *      调用 `registerSlashVfx('whirl_arc', (ctx, x, centerY, vfx, progress, scale) => { ... })`
 *      绘制器会在外层自动包裹 `ctx.save()/restore()`，无需担心污染画布状态；
 *      使用 `vfx.seed` 做确定性散射，避免每帧随机闪烁，即可同时在世界战局与角色工坊实时生效。
 *
 *   4) 触发方式：
 *      - `triggerStrike(entity, { profileId?, angle?, dir?, weaponType?, color?, isHeavy?, scale? })`
 *      - `triggerHurt(entity, { profileId?, fromX?, fromY?, angle?, isCrit?, isHeavy?, isShielded?, color?, scale? })`
 *      - 每帧调用 `const pose = stepAndSampleRig(entity, dt, frameToken)`（同一非空 frameToken 下幂等）
 *      - 绘制叠加层 `drawRigVfxOverlay(ctx, x, centerY, pose, scale)`
 * ============================================================================
 */

import * as CoreRegistry from './coreRegistry.js';

export const CARDINAL_DIRS = Object.freeze(['south', 'east', 'north', 'west']);

const VALID_DIRS = new Set(CARDINAL_DIRS);
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const DIR_HYSTERESIS = 1.15;
const MAX_VFX_PER_RIG = 12;

const _RIG_MAP = new WeakMap();
const _SLASH_VFX = Object.create(null);

export const STRIKE_PROFILES = {};
export const HURT_PROFILES = {};

const LINEAGE_IDS = Object.freeze([
  'human',
  'fox_yaoxiu',
  'tiger_yaoxiu',
  'dragon_born',
  'lingyu',
  'xuanjia',
  'juxiong',
  'jiou',
]);

const BEAST_MELEE_LINEAGES = new Set(['fox_yaoxiu', 'tiger_yaoxiu']);
const HEAVY_SLAM_LINEAGES = new Set(['juxiong']);
const ARMORED_POISE_LINEAGES = new Set(['xuanjia', 'juxiong']);
const MECH_GLITCH_LINEAGES = new Set(['jiou']);

const RANGED_WEAPON_IDS = new Set([
  'rune_pistol', 'spirit_rifle', 'heavy_cannon', 'railgun', 'orbital_beacon', 'army_rifle',
  'horn_longbow', 'chukonu_crossbow',
  'fire_lance', 'matchlock_musket', 'flintlock_duals', 'hand_mortar', 'fire_dragon_nest', 'hand_crank_gatling',
  'tactical_smg', 'pump_shotgun', 'assault_carbine', 'anti_materiel_sniper',
  'combat_flamethrower', 'grenade_launcher', 'rpg_launcher', 'rotary_minigun',
  'plasma_carbine', 'cryo_emitter', 'tesla_arc_cannon', 'swarm_missile_pod', 'singularity_cannon',
]);
const THRUST_WEAPON_IDS = new Set(['bamboo_spear', 'iron_halberd']);
const SLAM_WEAPON_IDS = new Set(['mountain_hammer', 'riot_shield_baton']);
const SPELL_WEAPON_IDS = new Set(['flying_sword', 'sword_box_nine', 'void_dimension_blade']);
const SLASH_WEAPON_IDS = new Set(['twin_daggers', 'meteor_whip', 'quantum_saber']);

const RANGED_ENEMY_TYPES = new Set(['rifleman', 'siege_cannon', 'flame_gunner']);
const THRUST_ENEMY_TYPES = new Set(['vanguard', 'iron_halberdier']);
const FERAL_ENEMY_TYPES = new Set([
  'shadow_fiend', 'shadow_splitter', 'runner_zombie', 'burrow_scorpion', 'void_stalker',
]);
const ARMORED_ENEMY_TYPES = new Set(['shield_sentinel', 'cave_golem', 'iron_halberdier']);
const SLAM_ENEMY_TYPES = new Set(['cave_golem', 'volatile_golem', 'boss_bronze', 'boss_deerclops']);
const SPELL_ENEMY_TYPES = new Set(['qi_leech_priest', 'boss_cosmic_deity', 'frost_wraith']);

const WEAPON_STRIKE_COLORS = Object.freeze({
  flame_blade: '#fb923c',
  fire_lance: '#fb923c',
  combat_flamethrower: '#fb923c',
  fire_dragon_nest: '#fb923c',
  hand_mortar: '#f59e0b',
  grenade_launcher: '#f59e0b',
  rpg_launcher: '#f59e0b',
  mountain_hammer: '#fbbf24',
  riot_shield_baton: '#60a5fa',
  cryo_emitter: '#7dd3fc',
  plasma_carbine: '#38bdf8',
  tesla_arc_cannon: '#67e8f9',
  singularity_cannon: '#c084fc',
  void_dimension_blade: '#c084fc',
  sword_box_nine: '#38f9d7',
  quantum_saber: '#38f9d7',
  flying_sword: '#38f9d7',
});

const LINEAGE_STRIKE_COLORS = Object.freeze({
  fox_yaoxiu: '#f9a8d4',
  tiger_yaoxiu: '#fde047',
  dragon_born: '#38bdf8',
  lingyu: '#a78bfa',
  xuanjia: '#fbbf24',
  juxiong: '#f59e0b',
  jiou: '#22d3ee',
});

// ============================================================================
// 基础数学与安全辅助
// ============================================================================

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

function easeInQuad(t) {
  const u = clamp(t, 0, 1);
  return u * u;
}

function easeOutQuad(t) {
  const u = clamp(t, 0, 1);
  return 1 - (1 - u) * (1 - u);
}

function easeInOutQuad(t) {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

function isValidDir(dir) {
  return typeof dir === 'string' && VALID_DIRS.has(dir);
}

function isObjectLike(val) {
  return val !== null && (typeof val === 'object' || typeof val === 'function');
}

function vfxHash(seed, idx) {
  let n = Math.imul((seed | 0) + 17, 374761393) + Math.imul((idx | 0) + 31, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function getEntityLineage(entity) {
  if (!entity || typeof entity !== 'object') return '';
  const ap = entity.appearance && typeof entity.appearance === 'object' ? entity.appearance : null;
  let rawStr = String(ap?.lineage || entity.lineage || '').trim().toLowerCase();
  if (rawStr === 'terran_cultivator') rawStr = 'human';
  const rawIdx = ap?.lineageIdx !== undefined ? ap.lineageIdx : entity.lineageIdx;
  const idx = Number(rawIdx);
  const idxStr = (Number.isInteger(idx) && idx >= 0 && idx < LINEAGE_IDS.length) ? LINEAGE_IDS[idx] : '';
  if (rawStr && rawStr !== 'human') return rawStr;
  if (idxStr) return idxStr;
  return rawStr;
}

function getEntityTypeTag(entity) {
  if (!entity || typeof entity !== 'object') return '';
  return String(entity.unitClass || entity.typeId || entity.species || entity.id || '').trim().toLowerCase();
}

function isBossEntity(entity) {
  if (!entity || typeof entity !== 'object') return false;
  if (entity.isBoss || entity.isColossalTitan || entity.isRiftBoss) return true;
  const tag = getEntityTypeTag(entity);
  return tag.startsWith('boss_') || tag.startsWith('titan_');
}

function isMechEntity(entity) {
  if (!entity || typeof entity !== 'object') return false;
  if (MECH_GLITCH_LINEAGES.has(getEntityLineage(entity))) return true;
  if (entity.isMech || entity.unitClass === 'mecha_guard') return true;
  const tag = getEntityTypeTag(entity);
  return tag === 'mecha_guard' || tag.includes('mecha') || tag.includes('automaton');
}

// ============================================================================
// 四向朝向工具（含约 1.15x 斜向防抖迟滞）
// ============================================================================

export function cardinalDirToAngle(dir = 'south') {
  switch (dir) {
    case 'east':  return 0;
    case 'north': return -Math.PI / 2;
    case 'west':  return Math.PI;
    case 'south':
    default:      return Math.PI / 2;
  }
}

export function angleToCardinalDir(angleRad, prevDir = 'south') {
  const fallback = isValidDir(prevDir) ? prevDir : 'south';
  if (typeof angleRad !== 'number' || !Number.isFinite(angleRad)) {
    return fallback;
  }
  const ax = Math.cos(angleRad);
  const ay = Math.sin(angleRad);
  const absX = Math.abs(ax);
  const absY = Math.abs(ay);

  if (isValidDir(prevDir)) {
    if (prevDir === 'east'  && ax > 0 && ax * DIR_HYSTERESIS >= absY) return 'east';
    if (prevDir === 'west'  && ax < 0 && (-ax) * DIR_HYSTERESIS >= absY) return 'west';
    if (prevDir === 'south' && ay > 0 && ay * DIR_HYSTERESIS >= absX) return 'south';
    if (prevDir === 'north' && ay < 0 && (-ay) * DIR_HYSTERESIS >= absX) return 'north';
  }

  if (absX > absY) {
    return ax >= 0 ? 'east' : 'west';
  }
  return ay >= 0 ? 'south' : 'north';
}

export function resolveCardinalDir(dx, dy, prevDir = 'south') {
  const fallback = isValidDir(prevDir) ? prevDir : 'south';
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return fallback;
  if (Math.hypot(dx, dy) < 1e-4) return fallback;
  return angleToCardinalDir(Math.atan2(dy, dx), fallback);
}

// ============================================================================
// 注册表 API：打击动作 / 受击反馈 / 刀光与受击特效
// ============================================================================

export function registerStrikeProfile(id, spec) {
  if (typeof id !== 'string' || !id.trim() || FORBIDDEN_KEYS.has(id)) {
    throw new Error(`Invalid strike profile id: ${String(id)}`);
  }
  if (!spec || typeof spec !== 'object') {
    throw new Error(`Invalid strike profile spec for "${id}"`);
  }
  const duration = Number.isFinite(Number(spec.duration)) && Number(spec.duration) > 0
    ? Number(spec.duration)
    : 0.26;
  const comboSteps = Number.isInteger(spec.comboSteps) && spec.comboSteps > 0 ? spec.comboSteps : 1;
  const comboWindow = Number.isFinite(Number(spec.comboWindow)) && Number(spec.comboWindow) > 0
    ? Number(spec.comboWindow)
    : 0.95;
  const profile = {
    id,
    label: (typeof spec.label === 'string' && spec.label.trim())
      ? spec.label.trim()
      : ((typeof spec.name === 'string' && spec.name.trim()) ? spec.name.trim() : id),
    duration,
    vfxDuration: Number.isFinite(Number(spec.vfxDuration)) && Number(spec.vfxDuration) > 0
      ? Number(spec.vfxDuration)
      : duration * 0.96,
    comboSteps,
    comboWindow,
    defaultVfx: spec.defaultVfx || 'slash_forehand',
    defaultColor: spec.defaultColor || '#e2f4ff',
    sample: typeof spec.sample === 'function'
      ? spec.sample
      : () => ({ offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, rotation: 0 }),
  };
  STRIKE_PROFILES[id] = profile;
  return profile;
}

export function registerHurtProfile(id, spec) {
  if (typeof id !== 'string' || !id.trim() || FORBIDDEN_KEYS.has(id)) {
    throw new Error(`Invalid hurt profile id: ${String(id)}`);
  }
  if (!spec || typeof spec !== 'object') {
    throw new Error(`Invalid hurt profile spec for "${id}"`);
  }
  const duration = Number.isFinite(Number(spec.duration)) && Number(spec.duration) > 0
    ? Number(spec.duration)
    : 0.24;
  const profile = {
    id,
    label: (typeof spec.label === 'string' && spec.label.trim())
      ? spec.label.trim()
      : ((typeof spec.name === 'string' && spec.name.trim()) ? spec.name.trim() : id),
    duration,
    vfxDuration: Number.isFinite(Number(spec.vfxDuration)) && Number(spec.vfxDuration) > 0
      ? Number(spec.vfxDuration)
      : duration * 0.92,
    defaultVfx: spec.defaultVfx || 'hit_spark',
    defaultColor: spec.defaultColor || '#ffffff',
    sample: typeof spec.sample === 'function'
      ? spec.sample
      : () => ({ offsetX: 0, offsetY: 0, scaleX: 1, scaleY: 1, rotation: 0, flashColor: null, flashAlpha: 0 }),
  };
  HURT_PROFILES[id] = profile;
  return profile;
}

export function registerSlashVfx(id, drawFn) {
  if (typeof id !== 'string' || !id.trim() || FORBIDDEN_KEYS.has(id)) {
    throw new Error(`Invalid VFX id: ${String(id)}`);
  }
  if (typeof drawFn !== 'function') {
    throw new Error(`VFX drawer for "${id}" must be a function`);
  }
  _SLASH_VFX[id] = drawFn;
  return drawFn;
}

// ============================================================================
// 内置 6 套打击动作档案 (STRIKE_PROFILES)
// ============================================================================

// 1) 三段连招斩击：正手月弧 -> 反手回斩 -> 蓄力重劈
registerStrikeProfile('slash_combo', {
  label: '三段连斩',
  duration: 0.26,
  vfxDuration: 0.24,
  comboSteps: 3,
  comboWindow: 0.95,
  defaultColor: '#e0f2fe',
  defaultVfx(state) {
    if (state.comboStep === 1) return 'slash_backhand';
    if (state.comboStep === 2) return 'slash_overhead';
    return 'slash_forehand';
  },
  sample(p, st) {
    const step = st.comboStep % 3;
    const isOverhead = step === 2;
    const side = st.cos >= -0.05 ? 1 : -1;
    const swingDir = step === 1 ? -side : side;
    const amp = st.scale * (isOverhead ? 1.24 : 1.0);
    const windEnd = isOverhead ? 0.28 : 0.22;
    const lungeEnd = isOverhead ? 0.60 : 0.54;

    if (p < windEnd) {
      const t = easeInQuad(p / windEnd);
      const back = lerp(0, -3.8 * amp, t);
      const hop = isOverhead ? -4.8 * amp * t : -0.8 * t;
      return {
        offsetX: st.cos * back,
        offsetY: st.sin * back + hop,
        scaleX: lerp(1, isOverhead ? 0.88 : 0.92, t),
        scaleY: lerp(1, isOverhead ? 1.15 : 1.09, t),
        rotation: lerp(0, -0.24 * swingDir, t),
      };
    }
    if (p < lungeEnd) {
      const t = easeOutCubic((p - windEnd) / (lungeEnd - windEnd));
      const fwd = lerp(-3.8 * amp, (isOverhead ? 10.2 : 8.2) * amp, t);
      const hop = isOverhead ? lerp(-4.8 * amp, 1.6 * amp, t) : lerp(-0.8, 0.5, t);
      return {
        offsetX: st.cos * fwd,
        offsetY: st.sin * fwd + hop,
        scaleX: lerp(0.92, isOverhead ? 1.22 : 1.16, t),
        scaleY: lerp(1.09, isOverhead ? 0.82 : 0.88, t),
        rotation: lerp(-0.24 * swingDir, (isOverhead ? 0.36 : 0.28) * swingDir, t),
        flashColor: isOverhead ? (st.color || '#fef08a') : null,
        flashAlpha: isOverhead ? (1 - t) * 0.22 : 0,
      };
    }
    const t = easeInOutQuad((p - lungeEnd) / (1 - lungeEnd));
    const fwd = lerp((isOverhead ? 10.2 : 8.2) * amp, 0, t);
    const hop = isOverhead ? lerp(1.6 * amp, 0, t) : lerp(0.5, 0, t);
    return {
      offsetX: st.cos * fwd,
      offsetY: st.sin * fwd + hop,
      scaleX: lerp(isOverhead ? 1.22 : 1.16, 1, t),
      scaleY: lerp(isOverhead ? 0.82 : 0.88, 1, t),
      rotation: lerp((isOverhead ? 0.36 : 0.28) * swingDir, 0, t),
    };
  },
});

// 2) 蓄势直刺：后撤压缩 -> 迅猛直线突刺与方向拉伸 -> 干脆收枪
registerStrikeProfile('thrust_pierce', {
  label: '长兵直刺',
  duration: 0.24,
  vfxDuration: 0.22,
  defaultColor: '#7dd3fc',
  defaultVfx: 'lance_streak',
  sample(p, st) {
    const side = st.cos >= -0.05 ? 1 : -1;
    const horiz = Math.abs(st.cos);
    const vert = Math.abs(st.sin);
    const amp = st.scale;

    if (p < 0.25) {
      const t = easeInQuad(p / 0.25);
      const back = lerp(0, -5.2 * amp, t);
      return {
        offsetX: st.cos * back,
        offsetY: st.sin * back,
        scaleX: lerp(1, 0.88, t),
        scaleY: lerp(1, 1.12, t),
        rotation: lerp(0, -0.14 * side, t),
      };
    }
    if (p < 0.52) {
      const t = easeOutCubic((p - 0.25) / 0.27);
      const fwd = lerp(-5.2 * amp, 11.4 * amp, t);
      const sxTarget = 1 + 0.27 * horiz - 0.14 * vert;
      const syTarget = 1 + 0.24 * vert - 0.17 * horiz;
      return {
        offsetX: st.cos * fwd,
        offsetY: st.sin * fwd,
        scaleX: lerp(0.88, sxTarget, t),
        scaleY: lerp(1.12, syTarget, t),
        rotation: lerp(-0.14 * side, 0.16 * side, t),
        flashColor: st.color || '#bae6fd',
        flashAlpha: (1 - t) * 0.18,
      };
    }
    const t = easeOutQuad((p - 0.52) / 0.48);
    const fwd = lerp(11.4 * amp, 0, t);
    const sxPeak = 1 + 0.27 * horiz - 0.14 * vert;
    const syPeak = 1 + 0.24 * vert - 0.17 * horiz;
    return {
      offsetX: st.cos * fwd,
      offsetY: st.sin * fwd,
      scaleX: lerp(sxPeak, 1, t),
      scaleY: lerp(syPeak, 1, t),
      rotation: lerp(0.16 * side, 0, t),
    };
  },
});

// 3) 裂地重砸：高跃拉长蓄势 -> 沉重下砸剧烈压扁 + 地面震波环
registerStrikeProfile('heavy_slam', {
  label: '裂地重砸',
  duration: 0.38,
  vfxDuration: 0.36,
  defaultColor: '#fbbf24',
  defaultVfx: 'cleave_shock',
  sample(p, st) {
    const side = st.cos >= -0.05 ? 1 : -1;
    const amp = st.scale;

    if (p < 0.36) {
      const t = easeOutQuad(p / 0.36);
      const back = lerp(0, -3.2 * amp, t);
      const hop = -9.6 * amp * Math.sin(t * Math.PI * 0.5);
      return {
        offsetX: st.cos * back,
        offsetY: st.sin * back + hop,
        scaleX: lerp(1, 0.85, t),
        scaleY: lerp(1, 1.22, t),
        rotation: lerp(0, -0.26 * side, t),
      };
    }
    if (p < 0.58) {
      const t = easeInQuad((p - 0.36) / 0.22);
      const fwd = lerp(-3.2 * amp, 8.6 * amp, t);
      const hop = lerp(-9.6 * amp, 2.6 * amp, t);
      return {
        offsetX: st.cos * fwd,
        offsetY: st.sin * fwd + hop,
        scaleX: lerp(0.85, 1.30, t),
        scaleY: lerp(1.22, 0.72, t),
        rotation: lerp(-0.26 * side, 0.32 * side, t),
        flashColor: st.color || '#fef08a',
        flashAlpha: t > 0.65 ? (t - 0.65) * 0.85 : 0,
      };
    }
    const t = easeOutCubic((p - 0.58) / 0.42);
    const bounce = Math.sin(t * Math.PI) * 0.06;
    return {
      offsetX: st.cos * lerp(8.6 * amp, 0, t),
      offsetY: st.sin * lerp(8.6 * amp, 0, t) + lerp(2.6 * amp, 0, t),
      scaleX: lerp(1.30, 1, t) - bounce,
      scaleY: lerp(0.72, 1, t) + bounce,
      rotation: lerp(0.32 * side, 0, t),
      flashColor: st.color || '#fbbf24',
      flashAlpha: Math.max(0, (1 - t * 2.2) * 0.28),
    };
  },
});

// 4) 灵兽扑爪：压低伏身 -> 腾跃扑击双爪撕裂（青丘狐裔 / 白虎战裔近战自动选用）
registerStrikeProfile('claw_pounce', {
  label: '灵兽扑爪',
  duration: 0.28,
  vfxDuration: 0.26,
  defaultColor: '#fb923c',
  defaultVfx: 'twin_claws',
  sample(p, st) {
    const side = st.cos >= -0.05 ? 1 : -1;
    const amp = st.scale;

    if (p < 0.24) {
      const t = easeInQuad(p / 0.24);
      const back = lerp(0, -4.6 * amp, t);
      return {
        offsetX: st.cos * back,
        offsetY: st.sin * back + lerp(0, 2.4 * amp, t),
        scaleX: lerp(1, 1.16, t),
        scaleY: lerp(1, 0.80, t),
        rotation: lerp(0, -0.18 * side, t),
      };
    }
    if (p < 0.58) {
      const u = (p - 0.24) / 0.34;
      const t = easeOutCubic(u);
      const fwd = lerp(-4.6 * amp, 11.8 * amp, t);
      const arc = -6.8 * amp * Math.sin(u * Math.PI);
      return {
        offsetX: st.cos * fwd,
        offsetY: st.sin * fwd + arc,
        scaleX: lerp(1.16, 1.22, t),
        scaleY: lerp(0.80, 0.86, t),
        rotation: lerp(-0.18 * side, 0.30 * side, t),
        flashColor: st.color || '#fed7aa',
        flashAlpha: (1 - u) * 0.16,
      };
    }
    const t = easeOutQuad((p - 0.58) / 0.42);
    return {
      offsetX: st.cos * lerp(11.8 * amp, 0, t),
      offsetY: st.sin * lerp(11.8 * amp, 0, t),
      scaleX: lerp(1.22, 1, t),
      scaleY: lerp(0.86, 1, t),
      rotation: lerp(0.30 * side, 0, t),
    };
  },
});

// 5) 远程后坐力：瞬时利落后坐踢回 + 枪口/灵炮爆闪
registerStrikeProfile('ranged_recoil', {
  label: '远程后坐',
  duration: 0.22,
  vfxDuration: 0.19,
  defaultColor: '#fef08a',
  defaultVfx: 'muzzle_flash',
  sample(p, st) {
    const side = st.cos >= -0.05 ? 1 : -1;
    const amp = st.scale;

    if (p < 0.28) {
      const t = easeOutCubic(p / 0.28);
      const kick = lerp(0, -6.4 * amp, t);
      return {
        offsetX: st.cos * kick,
        offsetY: st.sin * kick - 0.8 * t,
        scaleX: lerp(1, 0.90, t),
        scaleY: lerp(1, 1.10, t),
        rotation: lerp(0, -0.18 * side, t),
        flashColor: st.color || '#fef08a',
        flashAlpha: (1 - t) * 0.24,
      };
    }
    const t = easeOutQuad((p - 0.28) / 0.72);
    const kick = lerp(-6.4 * amp, 0, t);
    return {
      offsetX: st.cos * kick,
      offsetY: st.sin * kick - lerp(0.8, 0, t),
      scaleX: lerp(0.90, 1, t),
      scaleY: lerp(1.10, 1, t),
      rotation: lerp(-0.18 * side, 0, t),
    };
  },
});

// 6) 灵掌施法：轻盈浮起蓄灵 -> 推掌灵波脉冲 + 符纹扩散环
registerStrikeProfile('spell_palm', {
  label: '灵掌施法',
  duration: 0.30,
  vfxDuration: 0.30,
  defaultColor: '#38f9d7',
  defaultVfx: 'rune_palm',
  sample(p, st) {
    const side = st.cos >= -0.05 ? 1 : -1;
    const amp = st.scale;

    if (p < 0.30) {
      const t = easeOutQuad(p / 0.30);
      const back = lerp(0, -2.2 * amp, t);
      return {
        offsetX: st.cos * back,
        offsetY: st.sin * back - 4.2 * amp * t,
        scaleX: lerp(1, 0.95, t),
        scaleY: lerp(1, 1.07, t),
        rotation: lerp(0, -0.09 * side, t),
        flashColor: st.color || '#38f9d7',
        flashAlpha: t * 0.14,
      };
    }
    if (p < 0.62) {
      const t = easeOutCubic((p - 0.30) / 0.32);
      const fwd = lerp(-2.2 * amp, 6.2 * amp, t);
      return {
        offsetX: st.cos * fwd,
        offsetY: st.sin * fwd + lerp(-4.2 * amp, -2.0 * amp, t),
        scaleX: lerp(0.95, 1.13, t),
        scaleY: lerp(1.07, 0.93, t),
        rotation: lerp(-0.09 * side, 0.14 * side, t),
        flashColor: st.color || '#38f9d7',
        flashAlpha: lerp(0.24, 0.05, t),
      };
    }
    const t = easeInOutQuad((p - 0.62) / 0.38);
    return {
      offsetX: st.cos * lerp(6.2 * amp, 0, t),
      offsetY: st.sin * lerp(6.2 * amp, 0, t) + lerp(-2.0 * amp, 0, t),
      scaleX: lerp(1.13, 1, t),
      scaleY: lerp(0.93, 1, t),
      rotation: lerp(0.14 * side, 0, t),
    };
  },
});

// ============================================================================
// 内置 5 套受击反馈档案 (HURT_PROFILES)
// ============================================================================

// 1) 标准受击硬直：背离攻击者击退 + 后仰倾斜 + 挤压形变 + 闪白->绯红两段受击光
registerHurtProfile('standard_flinch', {
  label: '受击硬直',
  duration: 0.24,
  vfxDuration: 0.22,
  defaultColor: '#ef4444',
  defaultVfx: 'hit_spark',
  sample(p, st) {
    const pushSign = st.cos >= 0 ? 1 : -1;
    const amp = st.scale;
    const recoilEnv = p < 0.28
      ? easeOutCubic(p / 0.28)
      : (1 - easeInOutQuad((p - 0.28) / 0.72));
    const push = 7.2 * amp * recoilEnv;
    const flashColor = p < 0.34 ? '#ffffff' : (st.color || '#ef4444');
    const flashAlpha = p < 0.34
      ? lerp(0.86, 0.56, p / 0.34)
      : Math.max(0, lerp(0.56, 0, (p - 0.34) / 0.56));

    return {
      offsetX: st.cos * push,
      offsetY: st.sin * push - 1.2 * recoilEnv,
      scaleX: 1 + 0.15 * recoilEnv,
      scaleY: 1 - 0.14 * recoilEnv,
      rotation: 0.22 * pushSign * recoilEnv,
      flashColor,
      flashAlpha,
    };
  },
});

// 2) 重击击退：更深定向击退 + 高频微震颤 + 夸张挤压回弹 + 暴击爆裂火花
registerHurtProfile('heavy_knockback', {
  label: '暴击震退',
  duration: 0.36,
  vfxDuration: 0.32,
  defaultColor: '#f43f5e',
  defaultVfx: 'crit_burst',
  sample(p, st) {
    const pushSign = st.cos >= 0 ? 1 : -1;
    const amp = st.scale * (st.isCrit ? 1.12 : 1.0);
    const recoilEnv = p < 0.24
      ? easeOutCubic(p / 0.24)
      : (1 - easeOutQuad((p - 0.24) / 0.76));
    const push = 11.4 * amp * recoilEnv;

    const joltEnv = p < 0.58 ? (1 - p / 0.58) : 0;
    const jolt = Math.sin(p * 64) * 2.4 * amp * joltEnv;
    const perpX = -st.sin;
    const perpY = st.cos;

    const rebound = p > 0.45 ? Math.sin(((p - 0.45) / 0.55) * Math.PI) * 0.08 : 0;
    const flashColor = p < 0.30 ? '#ffffff' : (st.color || '#f43f5e');
    const flashAlpha = p < 0.30
      ? lerp(0.95, 0.68, p / 0.30)
      : Math.max(0, lerp(0.68, 0, (p - 0.30) / 0.62));

    return {
      offsetX: st.cos * push + perpX * jolt,
      offsetY: st.sin * push + perpY * jolt - 2.6 * recoilEnv,
      scaleX: 1 + 0.26 * recoilEnv - rebound,
      scaleY: 1 - 0.23 * recoilEnv + rebound,
      rotation: 0.32 * pushSign * recoilEnv + Math.sin(p * 52) * 0.06 * joltEnv,
      flashColor,
      flashAlpha,
    };
  },
});

// 3) 霸体卸力：极小位移 + 金属鎏金格挡闪芒 + 金属碎屑（玄面游侠 / 昆仑巨灵 / Boss 自动选用）
registerHurtProfile('armored_poise', {
  label: '玄甲格挡',
  duration: 0.22,
  vfxDuration: 0.24,
  defaultColor: '#fbbf24',
  defaultVfx: 'armor_spark',
  sample(p, st) {
    const pushSign = st.cos >= 0 ? 1 : -1;
    const amp = st.scale * (st.isCrit ? 1.18 : 1.0);
    const env = p < 0.24
      ? easeOutCubic(p / 0.24)
      : (1 - easeOutCubic((p - 0.24) / 0.76));
    const push = 2.6 * amp * env;
    const flashColor = p < 0.30 ? '#fef9c3' : (st.color || '#f59e0b');
    const flashAlpha = p < 0.30
      ? lerp(0.80, 0.55, p / 0.30)
      : Math.max(0, lerp(0.55, 0, (p - 0.30) / 0.62));

    return {
      offsetX: st.cos * push,
      offsetY: st.sin * push,
      scaleX: 1 + 0.08 * env,
      scaleY: 1 - 0.06 * env,
      rotation: 0.08 * pushSign * env,
      flashColor,
      flashAlpha,
    };
  },
});

// 4) 偃甲电弧错位：刚性水平高频抖动 + 青/琥珀交替电弧闪光（天工偃甲 / mecha_guard 自动选用）
registerHurtProfile('mech_glitch', {
  label: '机偶电弧',
  duration: 0.26,
  vfxDuration: 0.26,
  defaultColor: '#22d3ee',
  defaultVfx: 'mech_spark',
  sample(p, st) {
    const amp = st.scale * (st.isCrit ? 1.15 : 1.0);
    const env = 1 - p;
    const phaseStep = Math.floor(p * 18);
    const jitterSign = (phaseStep % 2 === 0) ? 1 : -1;
    const jitterX = jitterSign * (4.0 * amp * env * env);
    const push = 2.8 * amp * (p < 0.25 ? p / 0.25 : (1 - (p - 0.25) / 0.75));
    const isCyanPhase = (phaseStep % 2 === 0);
    const flashColor = isCyanPhase ? '#22d3ee' : '#f59e0b';
    const flashAlpha = Math.max(0, 0.78 * env);

    return {
      offsetX: st.cos * push + jitterX,
      offsetY: st.sin * push + (phaseStep % 3 === 0 ? -0.9 * env : 0.6 * env),
      scaleX: 1 + jitterSign * 0.07 * env,
      scaleY: 1 - jitterSign * 0.05 * env,
      rotation: jitterSign * 0.045 * env,
      flashColor,
      flashAlpha,
    };
  },
});

// 5) 护盾吸收：躯体零硬直 + 翡翠/星紫六边形波纹护罩
registerHurtProfile('shield_absorb', {
  label: '护盾吸收',
  duration: 0.26,
  vfxDuration: 0.28,
  defaultColor: '#38f9d7',
  defaultVfx: 'shield_ripple',
  sample(p, st) {
    const flashAlpha = Math.max(0, Math.sin(clamp(p, 0, 1) * Math.PI) * 0.30);
    return {
      offsetX: 0,
      offsetY: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flashColor: st.color || '#38f9d7',
      flashAlpha,
    };
  },
});

// ============================================================================
// 内置 Canvas2D 刀光 / 弹口 / 符印 / 受击火花绘制器
// ============================================================================

function drawCrescentArc(ctx, x, y, angle, radius, sweepRad, dirSign, progress, color, thickness, scale) {
  const alpha = progress < 0.16
    ? progress / 0.16
    : Math.max(0, 1 - Math.pow((progress - 0.16) / 0.84, 1.35));
  if (alpha <= 0.01) return;

  const head = angle + dirSign * lerp(-sweepRad * 0.55, sweepRad * 0.62, easeOutCubic(progress));
  const tail = angle + dirSign * lerp(-sweepRad * 0.65, sweepRad * 0.22, easeInQuad(progress));
  const startA = dirSign > 0 ? tail : head;
  const endA = dirSign > 0 ? head : tail;
  const r = radius * scale;
  const lw = Math.max(1.2, thickness * scale * (1 - progress * 0.45));

  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';

  // 外层气劲光晕弧
  ctx.globalAlpha = alpha * 0.48;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw * 2.25;
  ctx.beginPath();
  ctx.arc(0, 0, r, startA, endA);
  ctx.stroke();

  // 主刀光弧
  ctx.globalAlpha = alpha * 0.92;
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.arc(0, 0, r, startA, endA);
  ctx.stroke();

  // 锐利白炽刃锋线
  ctx.globalAlpha = alpha * 0.96;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.9, lw * 0.42);
  ctx.beginPath();
  ctx.arc(0, 0, r + lw * 0.18, startA + (endA - startA) * 0.2, endA);
  ctx.stroke();

  // 刃尖闪星
  const tipX = Math.cos(head) * r;
  const tipY = Math.sin(head) * r;
  const starR = (2.6 + 2.2 * (1 - progress)) * scale;
  ctx.globalAlpha = alpha * 0.9;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(tipX - starR, tipY);
  ctx.lineTo(tipX, tipY - starR * 0.42);
  ctx.lineTo(tipX + starR, tipY);
  ctx.lineTo(tipX, tipY + starR * 0.42);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

registerSlashVfx('slash_forehand', (ctx, x, centerY, vfx, progress, scale) => {
  const ox = x + Math.cos(vfx.angle) * 4 * scale;
  const oy = centerY + Math.sin(vfx.angle) * 4 * scale;
  drawCrescentArc(ctx, ox, oy, vfx.angle, 16.5, 2.05, 1, progress, vfx.color || '#e0f2fe', 3.4, scale);
});

registerSlashVfx('slash_backhand', (ctx, x, centerY, vfx, progress, scale) => {
  const ox = x + Math.cos(vfx.angle) * 4 * scale;
  const oy = centerY + Math.sin(vfx.angle) * 4 * scale;
  drawCrescentArc(ctx, ox, oy, vfx.angle, 15.8, 2.15, -1, progress, vfx.color || '#bae6fd', 3.3, scale);
});

registerSlashVfx('slash_overhead', (ctx, x, centerY, vfx, progress, scale) => {
  const ox = x + Math.cos(vfx.angle) * 5 * scale;
  const oy = centerY + Math.sin(vfx.angle) * 5 * scale;
  drawCrescentArc(ctx, ox, oy, vfx.angle, 19.2, 2.45, 1, progress, vfx.color || '#fde68a', 4.6, scale);
  // 重劈额外气浪前弧
  const waveAlpha = Math.max(0, 1 - progress * 1.15);
  if (waveAlpha > 0.02) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = waveAlpha * 0.65;
    ctx.lineWidth = Math.max(1, 1.8 * scale);
    ctx.beginPath();
    ctx.arc(0, 0, (19 + progress * 7) * scale, vfx.angle - 0.72, vfx.angle + 0.72);
    ctx.stroke();
    ctx.restore();
  }
});

registerSlashVfx('lance_streak', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = progress < 0.14 ? progress / 0.14 : Math.max(0, 1 - Math.pow((progress - 0.14) / 0.86, 1.25));
  if (alpha <= 0.01) return;
  const ext = easeOutCubic(Math.min(1, progress * 1.55));
  const len = (10 + 21 * ext) * scale;
  const startDist = (3 + 6 * progress) * scale;
  const halfW = Math.max(1.2, (4.2 * (1 - progress * 0.55)) * scale);

  ctx.save();
  ctx.translate(x, centerY);
  ctx.rotate(vfx.angle);

  // 枪芒锥体光晕
  ctx.globalAlpha = alpha * 0.55;
  ctx.fillStyle = vfx.color || '#7dd3fc';
  ctx.beginPath();
  ctx.moveTo(startDist, -halfW * 1.35);
  ctx.lineTo(startDist + len + 4 * scale, 0);
  ctx.lineTo(startDist, halfW * 1.35);
  ctx.closePath();
  ctx.fill();

  // 核心白炽穿刺枪尖
  ctx.globalAlpha = alpha * 0.96;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(startDist + 2 * scale, -halfW * 0.55);
  ctx.lineTo(startDist + len + 5 * scale, 0);
  ctx.lineTo(startDist + 2 * scale, halfW * 0.55);
  ctx.closePath();
  ctx.fill();

  // 破空圆环（2 道）
  for (let i = 0; i < 2; i++) {
    const ringX = startDist + len * (0.28 + i * 0.34);
    const ry = (3.8 + progress * 5.2 + i * 1.5) * scale;
    const rx = Math.max(1, ry * 0.34);
    ctx.globalAlpha = alpha * (0.68 - i * 0.2);
    ctx.strokeStyle = i === 0 ? '#ffffff' : (vfx.color || '#7dd3fc');
    ctx.lineWidth = Math.max(1, 1.5 * scale);
    ctx.beginPath();
    ctx.ellipse(ringX, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
});

registerSlashVfx('cleave_shock', (ctx, x, centerY, vfx, progress, scale) => {
  const impactX = x + Math.cos(vfx.angle) * 11 * scale;
  const impactY = centerY + Math.sin(vfx.angle) * 8 * scale + 6 * scale;
  const color = vfx.color || '#fbbf24';

  // 前半段重劈弧光
  if (progress < 0.65) {
    drawCrescentArc(ctx, x + Math.cos(vfx.angle) * 4 * scale, centerY, vfx.angle, 18.5, 2.25, 1, progress / 0.65, color, 4.4, scale);
  }

  // 落地扩张震波环（从 0.24 开始引爆）
  const ringP = clamp((progress - 0.22) / 0.78, 0, 1);
  if (ringP <= 0) return;
  const ringAlpha = Math.max(0, 1 - Math.pow(ringP, 1.3));
  const rx = (5 + 21 * easeOutCubic(ringP)) * scale;
  const ry = rx * 0.48;

  ctx.save();
  ctx.translate(impactX, impactY);

  // 外圈金光冲击环
  ctx.globalAlpha = ringAlpha * 0.88;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, (3.4 * (1 - ringP * 0.65)) * scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 内圈高光环
  ctx.globalAlpha = ringAlpha * 0.72;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.9, 1.3 * scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.68, ry * 0.68, 0, 0, Math.PI * 2);
  ctx.stroke();

  // 飞溅碎岩/气浪微片
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + vfxHash(vfx.seed, i) * 0.5;
    const dist = rx * (0.65 + 0.42 * ringP);
    const sx = Math.cos(a) * dist;
    const sy = Math.sin(a) * dist * 0.52 - Math.sin(ringP * Math.PI) * 5 * scale;
    const sz = Math.max(1.1, (2.3 * (1 - ringP)) * scale);
    ctx.globalAlpha = ringAlpha * 0.9;
    ctx.fillStyle = i % 2 === 0 ? '#fef3c7' : color;
    ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
  }
  ctx.restore();
});

registerSlashVfx('twin_claws', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = progress < 0.14 ? progress / 0.14 : Math.max(0, 1 - Math.pow((progress - 0.14) / 0.86, 1.3));
  if (alpha <= 0.01) return;
  const color = vfx.color || '#fb923c';
  const ext = easeOutCubic(Math.min(1, progress * 1.45));

  ctx.save();
  ctx.translate(x + Math.cos(vfx.angle) * 8 * scale, centerY + Math.sin(vfx.angle) * 8 * scale);
  ctx.rotate(vfx.angle);
  ctx.lineCap = 'round';

  // 三道交错弧形利爪抓痕（上下双主爪 + 中央锐爪）
  const offsets = [-6.2, 0, 6.2];
  const lens = [16.5, 20.5, 16.5];
  for (let i = 0; i < 3; i++) {
    const oy = offsets[i] * scale;
    const l = lens[i] * scale * ext;
    const x0 = (-7 + progress * 4) * scale;
    const x1 = x0 + l;
    const bend = (i - 1) * 2.2 * scale + 3.2 * scale;
    const lw = (i === 1 ? 3.2 : 2.5) * scale * (1 - progress * 0.45);

    ctx.globalAlpha = alpha * 0.52;
    ctx.strokeStyle = color;
    ctx.lineWidth = lw * 2.0;
    ctx.beginPath();
    ctx.moveTo(x0, oy - bend * 0.35);
    ctx.quadraticCurveTo((x0 + x1) * 0.52, oy + bend, x1, oy - bend * 0.25);
    ctx.stroke();

    ctx.globalAlpha = alpha * 0.95;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(0.9, lw * 0.52);
    ctx.beginPath();
    ctx.moveTo(x0 + 1.5 * scale, oy - bend * 0.3);
    ctx.quadraticCurveTo((x0 + x1) * 0.54, oy + bend, x1, oy - bend * 0.25);
    ctx.stroke();
  }
  ctx.restore();
});

registerSlashVfx('muzzle_flash', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = Math.max(0, 1 - Math.pow(progress, 1.15));
  if (alpha <= 0.01) return;
  const color = vfx.color || '#fef08a';
  const dist = (11 + 3 * progress) * scale;

  ctx.save();
  ctx.translate(x + Math.cos(vfx.angle) * dist, centerY + Math.sin(vfx.angle) * dist);
  ctx.rotate(vfx.angle);

  // 枪口爆裂星芒
  const rayL = (9.5 + 7.5 * easeOutCubic(progress)) * scale;
  const rayW = (5.2 * (1 - progress * 0.5)) * scale;
  ctx.globalAlpha = alpha * 0.82;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-2 * scale, 0);
  ctx.lineTo(2 * scale, -rayW);
  ctx.lineTo(rayL, 0);
  ctx.lineTo(2 * scale, rayW);
  ctx.closePath();
  ctx.fill();

  // 上下侧翼火舌
  ctx.beginPath();
  ctx.moveTo(0, -rayW * 1.45);
  ctx.lineTo(2.4 * scale, 0);
  ctx.lineTo(0, rayW * 1.45);
  ctx.lineTo(-2.0 * scale, 0);
  ctx.closePath();
  ctx.fill();

  // 白炽核心
  ctx.globalAlpha = alpha * 0.96;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(1.5 * scale, 0, Math.max(1.2, 3.2 * (1 - progress * 0.5) * scale), 0, Math.PI * 2);
  ctx.fill();

  // 扩张气环 + 弹道微光
  ctx.globalAlpha = alpha * 0.65;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.beginPath();
  ctx.ellipse(4 * scale, 0, (1.8 + progress * 2.2) * scale, (4.5 + progress * 6.5) * scale, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = alpha * 0.72;
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(rayL * 0.65, 0);
  ctx.lineTo(rayL * 1.45, 0);
  ctx.stroke();

  ctx.restore();
});

registerSlashVfx('rune_palm', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = progress < 0.15 ? progress / 0.15 : Math.max(0, 1 - Math.pow((progress - 0.15) / 0.85, 1.35));
  if (alpha <= 0.01) return;
  const color = vfx.color || '#38f9d7';
  const ext = easeOutCubic(progress);
  const cx = x + Math.cos(vfx.angle) * (6 + 11 * ext) * scale;
  const cy = centerY + Math.sin(vfx.angle) * (6 + 11 * ext) * scale;
  const r = (5.5 + 14.5 * ext) * scale;

  ctx.save();
  ctx.translate(cx, cy);

  // 外扩张灵气环
  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.1, 2.6 * (1 - progress * 0.5) * scale);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  // 旋转内符菱阵
  ctx.save();
  ctx.rotate(vfx.angle + progress * 1.4);
  const inner = r * 0.62;
  ctx.globalAlpha = alpha * 0.78;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(0.9, 1.3 * scale);
  ctx.beginPath();
  ctx.moveTo(0, -inner);
  ctx.lineTo(inner, 0);
  ctx.lineTo(0, inner);
  ctx.lineTo(-inner, 0);
  ctx.closePath();
  ctx.stroke();

  // 四向符点
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) {
    const a = i * (Math.PI / 2) + Math.PI / 4;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86, Math.max(1, 1.6 * scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 掌风前推月弧
  ctx.globalAlpha = alpha * 0.72;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, 2.0 * scale);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, vfx.angle - 0.85, vfx.angle + 0.85);
  ctx.stroke();

  ctx.restore();
});

registerSlashVfx('hit_spark', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = Math.max(0, 1 - Math.pow(progress, 1.25));
  if (alpha <= 0.01) return;
  const color = vfx.color || '#ef4444';
  const hitX = x - Math.cos(vfx.angle) * 5 * scale;
  const hitY = centerY - Math.sin(vfx.angle) * 4 * scale;
  const ext = easeOutCubic(progress);

  ctx.save();
  ctx.translate(hitX, hitY);

  // 中心白炽十字受击星
  const starR = (5.2 + 5.0 * (1 - progress)) * scale;
  ctx.globalAlpha = alpha * 0.95;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.1, 2.2 * (1 - progress * 0.5) * scale);
  ctx.beginPath();
  ctx.moveTo(-starR, 0); ctx.lineTo(starR, 0);
  ctx.moveTo(0, -starR); ctx.lineTo(0, starR);
  ctx.stroke();

  // 定向飞溅受击火花（沿击退方向扇面喷出）
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, 1.8 * scale);
  for (let i = 0; i < 5; i++) {
    const spread = (vfxHash(vfx.seed, i) - 0.5) * 1.9;
    const a = vfx.angle + spread;
    const d0 = (3 + 8 * ext) * scale;
    const d1 = d0 + (5 + 6 * (1 - progress)) * scale;
    ctx.globalAlpha = alpha * 0.9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * d0, Math.sin(a) * d0);
    ctx.lineTo(Math.cos(a) * d1, Math.sin(a) * d1);
    ctx.stroke();
  }
  ctx.restore();
});

registerSlashVfx('crit_burst', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = Math.max(0, 1 - Math.pow(progress, 1.2));
  if (alpha <= 0.01) return;
  const color = vfx.color || '#f43f5e';
  const ext = easeOutCubic(progress);
  const hitX = x - Math.cos(vfx.angle) * 4 * scale;
  const hitY = centerY - Math.sin(vfx.angle) * 4 * scale;

  ctx.save();
  ctx.translate(hitX, hitY);

  // 暴击冲击环
  const ringR = (4.5 + 17 * ext) * scale;
  ctx.globalAlpha = alpha * 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.2, 3.0 * (1 - progress * 0.6) * scale);
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();

  // 八向暴击星芒
  const inner = (3.5 + 3.0 * (1 - progress)) * scale;
  const outer = (9.5 + 10.5 * ext) * scale;
  ctx.globalAlpha = alpha * 0.94;
  ctx.fillStyle = progress < 0.35 ? '#ffffff' : '#fef08a';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2;
    const r = i % 2 === 0 ? outer * 0.72 : inner * 0.65;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // 飞散暴击碎片
  for (let i = 0; i < 7; i++) {
    const spread = (vfxHash(vfx.seed, i + 10) - 0.5) * 2.5;
    const a = vfx.angle + spread;
    const d0 = (4 + 12 * ext) * scale;
    const d1 = d0 + (6 + 7 * (1 - progress)) * scale;
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = i % 2 === 0 ? '#fef08a' : color;
    ctx.lineWidth = Math.max(1.1, 2.2 * (1 - progress * 0.5) * scale);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * d0, Math.sin(a) * d0);
    ctx.lineTo(Math.cos(a) * d1, Math.sin(a) * d1);
    ctx.stroke();
  }
  ctx.restore();
});

registerSlashVfx('armor_spark', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = Math.max(0, 1 - Math.pow(progress, 1.3));
  if (alpha <= 0.01) return;
  const color = vfx.color || '#fbbf24';
  const ext = easeOutCubic(progress);
  const hitX = x - Math.cos(vfx.angle) * 6 * scale;
  const hitY = centerY - Math.sin(vfx.angle) * 5 * scale;
  const faceAngle = vfx.angle + Math.PI;

  ctx.save();
  ctx.translate(hitX, hitY);

  // 玄甲格挡弧光
  ctx.globalAlpha = alpha * 0.9;
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = Math.max(1.2, 2.8 * (1 - progress * 0.5) * scale);
  ctx.beginPath();
  ctx.arc(0, 0, (7 + 6 * ext) * scale, faceAngle - 0.95, faceAngle + 0.95);
  ctx.stroke();

  // 弹飞的鎏金金属火花
  for (let i = 0; i < 6; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const a = faceAngle + sign * (0.45 + vfxHash(vfx.seed, i) * 0.95);
    const d0 = (3 + 11 * ext) * scale;
    const d1 = d0 + (4.5 + 5 * (1 - progress)) * scale;
    ctx.globalAlpha = alpha * 0.94;
    ctx.strokeStyle = i % 3 === 0 ? '#ffffff' : color;
    ctx.lineWidth = Math.max(1, 1.9 * scale);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * d0, Math.sin(a) * d0);
    ctx.lineTo(Math.cos(a) * d1, Math.sin(a) * d1);
    ctx.stroke();
  }
  ctx.restore();
});

registerSlashVfx('mech_spark', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = Math.max(0, 1 - Math.pow(progress, 1.25));
  if (alpha <= 0.01) return;
  const ext = easeOutCubic(progress);

  ctx.save();
  ctx.translate(x, centerY);

  // 3 条青/琥珀水平数码错位条纹
  for (let i = 0; i < 3; i++) {
    const gy = (-8 + i * 7 + (vfxHash(vfx.seed, i) - 0.5) * 3) * scale;
    const gx = ((vfxHash(vfx.seed, i + 9) - 0.5) * 14 + (i % 2 === 0 ? 4 : -4) * ext) * scale;
    const gw = (9 + vfxHash(vfx.seed, i + 17) * 9) * (1 - progress * 0.35) * scale;
    const gh = Math.max(1.2, 2.0 * scale);
    ctx.globalAlpha = alpha * 0.78;
    ctx.fillStyle = i % 2 === 0 ? '#22d3ee' : '#f59e0b';
    ctx.fillRect(gx - gw * 0.5, gy, gw, gh);
  }

  // 2 道锯齿折线电弧
  for (let b = 0; b < 2; b++) {
    const baseA = vfx.angle + (b === 0 ? -0.9 : 0.9) + Math.PI;
    ctx.globalAlpha = alpha * 0.94;
    ctx.strokeStyle = b === 0 ? '#67e8f9' : '#fbbf24';
    ctx.lineWidth = Math.max(1, 1.7 * scale);
    ctx.beginPath();
    let px = 0;
    let py = 0;
    ctx.moveTo(px, py);
    for (let s = 1; s <= 4; s++) {
      const seg = (4.2 + 3.2 * ext) * scale;
      const jitter = (vfxHash(vfx.seed, b * 10 + s) - 0.5) * 1.4;
      px += Math.cos(baseA + jitter) * seg;
      py += Math.sin(baseA + jitter) * seg;
      ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.restore();
});

registerSlashVfx('shield_ripple', (ctx, x, centerY, vfx, progress, scale) => {
  const alpha = progress < 0.15 ? progress / 0.15 : Math.max(0, 1 - Math.pow((progress - 0.15) / 0.85, 1.3));
  if (alpha <= 0.01) return;
  const color = vfx.color || '#38f9d7';
  const ext = easeOutCubic(progress);
  const r = (12 + 9 * ext) * scale;

  ctx.save();
  ctx.translate(x, centerY);

  // 外扩张能量波纹环
  ctx.globalAlpha = alpha * 0.75;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.1, 2.4 * (1 - progress * 0.55) * scale);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
  ctx.stroke();

  // 六边形灵能护罩晶面
  ctx.globalAlpha = alpha * 0.22;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 - Math.PI / 6;
    const hx = Math.cos(a) * r;
    const hy = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(hx, hy);
    else ctx.lineTo(hx, hy);
  }
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = alpha * 0.92;
  ctx.strokeStyle = '#c4b5fd';
  ctx.lineWidth = Math.max(1, 1.6 * scale);
  ctx.stroke();

  // 迎击侧高亮弧光
  const faceAngle = vfx.angle + Math.PI;
  ctx.globalAlpha = alpha * 0.95;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.2, 2.3 * (1 - progress * 0.45) * scale);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.02, faceAngle - 0.85, faceAngle + 0.85);
  ctx.stroke();

  ctx.restore();
});

// ============================================================================
// 智能动作档案自动匹配
// ============================================================================

export function resolveDefaultStrikeProfileId(entity, opts = {}) {
  if (opts?.profileId && STRIKE_PROFILES[opts.profileId]) {
    return opts.profileId;
  }

  const weaponType = String(opts?.weaponType || '').trim().toLowerCase();
  const weaponId = String(opts?.weaponId || entity?.weapon || entity?.equippedWeapon || '').trim().toLowerCase();
  const lineage = getEntityLineage(entity);
  const typeTag = getEntityTypeTag(entity);

  // 1) 精确武器 ID 映射（覆盖四纪元全部 34+ 武器库，优先于宽泛 weaponType）
  if (weaponId) {
    if (RANGED_WEAPON_IDS.has(weaponId)) return 'ranged_recoil';
    if (THRUST_WEAPON_IDS.has(weaponId)) return 'thrust_pierce';
    if (SLAM_WEAPON_IDS.has(weaponId)) return 'heavy_slam';
    if (SPELL_WEAPON_IDS.has(weaponId) || weaponId.startsWith('scroll_')) return 'spell_palm';
    if (SLASH_WEAPON_IDS.has(weaponId)) return 'slash_combo';
  }

  // 2) 通用武器类型 / 兵种与敌怪战术映射
  if (
    opts?.isRanged ||
    weaponType === 'ranged' || weaponType === 'gun' || weaponType === 'rifle' ||
    weaponType === 'bow' || weaponType === 'cannon' ||
    RANGED_ENEMY_TYPES.has(typeTag)
  ) {
    return 'ranged_recoil';
  }

  if (
    opts?.isSpell ||
    weaponType === 'magic' || weaponType === 'spell' || weaponType === 'palm' || weaponType === 'scroll' ||
    SPELL_ENEMY_TYPES.has(typeTag)
  ) {
    return 'spell_palm';
  }

  if (
    opts?.isHeavy ||
    weaponType === 'slam' || weaponType === 'heavy' || weaponType === 'hammer' ||
    HEAVY_SLAM_LINEAGES.has(lineage) ||
    entity?.isColossalTitan || typeTag === 'siege_ram' || SLAM_ENEMY_TYPES.has(typeTag)
  ) {
    return 'heavy_slam';
  }

  if (
    weaponType === 'thrust' || weaponType === 'pierce' || weaponType === 'spear' || weaponType === 'lance' ||
    THRUST_ENEMY_TYPES.has(typeTag)
  ) {
    return 'thrust_pierce';
  }

  if (
    weaponType === 'claw' || weaponType === 'pounce' ||
    BEAST_MELEE_LINEAGES.has(lineage) ||
    FERAL_ENEMY_TYPES.has(typeTag)
  ) {
    return 'claw_pounce';
  }

  if (!weaponType && !weaponId) {
    if (entity?.ranged) return 'ranged_recoil';
    if (lineage === 'jiou' || isMechEntity(entity)) return 'ranged_recoil';
    if (lineage === 'lingyu') return 'spell_palm';
    if (lineage === 'dragon_born') return 'thrust_pierce';
  }

  return 'slash_combo';
}

export function resolveDefaultHurtProfileId(entity, opts = {}) {
  if (opts?.profileId && HURT_PROFILES[opts.profileId]) {
    return opts.profileId;
  }
  if (opts?.isShielded) {
    return 'shield_absorb';
  }
  if (isMechEntity(entity)) {
    return 'mech_glitch';
  }
  const lineage = getEntityLineage(entity);
  const typeTag = getEntityTypeTag(entity);
  if (ARMORED_POISE_LINEAGES.has(lineage) || isBossEntity(entity) || ARMORED_ENEMY_TYPES.has(typeTag)) {
    return 'armored_poise';
  }
  if (opts?.isCrit || opts?.isHeavy) {
    return 'heavy_knockback';
  }
  return 'standard_flinch';
}

// ============================================================================
// 实体瞬态骨架状态 (WeakMap，零存档侵入)
// ============================================================================

export function getAnimRig(entity) {
  if (!isObjectLike(entity)) return null;
  let rig = _RIG_MAP.get(entity);
  if (!rig) {
    rig = {
      facingDir: isValidDir(entity.facingDir) ? entity.facingDir : 'south',
      comboStep: 0,
      comboTimer: 0,
      lastComboProfile: null,
      strike: null,
      hurt: null,
      vfxList: [],
      vfxSeq: 0,
      lastFrameToken: null,
      lastPose: null,
      dirtyPose: true,
    };
    _RIG_MAP.set(entity, rig);
  }
  return rig;
}

function pushRigVfx(rig, item) {
  if (rig.vfxList.length >= MAX_VFX_PER_RIG) {
    rig.vfxList.shift();
  }
  rig.vfxList.push(item);
}

function resolveStrikeColor(entity, profile, opts) {
  if (typeof opts?.color === 'string' && opts.color.trim()) return opts.color.trim();
  const weaponId = String(opts?.weaponId || entity?.weapon || entity?.equippedWeapon || '').toLowerCase();
  if (weaponId && WEAPON_STRIKE_COLORS[weaponId]) return WEAPON_STRIKE_COLORS[weaponId];
  const lineage = getEntityLineage(entity);
  if (lineage && LINEAGE_STRIKE_COLORS[lineage]) return LINEAGE_STRIKE_COLORS[lineage];
  return profile.defaultColor || '#e0f2fe';
}

export function triggerStrike(entity, opts = {}) {
  const rig = getAnimRig(entity);
  if (!rig) return null;

  let angle;
  let dir;
  if (opts?.angle !== undefined && opts?.angle !== null && Number.isFinite(Number(opts.angle))) {
    angle = Number(opts.angle);
    dir = isValidDir(opts?.dir) ? opts.dir : angleToCardinalDir(angle, rig.facingDir);
  } else if (isValidDir(opts?.dir)) {
    dir = opts.dir;
    angle = cardinalDirToAngle(dir);
  } else {
    dir = isValidDir(entity.facingDir) ? entity.facingDir : rig.facingDir;
    angle = cardinalDirToAngle(dir);
  }

  rig.facingDir = dir;
  if (!Object.isFrozen(entity)) {
    try {
      entity.facingDir = dir;
    } catch (_) {
      // 忽略只读属性代理对象
    }
  }

  const profileId = resolveDefaultStrikeProfileId(entity, opts);
  const profile = STRIKE_PROFILES[profileId] || STRIKE_PROFILES.slash_combo;

  let step = 0;
  if (profile.comboSteps > 1) {
    if (rig.comboTimer > 0 && rig.lastComboProfile === profile.id) {
      step = (rig.comboStep + 1) % profile.comboSteps;
    } else {
      step = 0;
    }
    rig.comboStep = step;
    rig.comboTimer = profile.comboWindow;
    rig.lastComboProfile = profile.id;
  } else {
    rig.comboStep = 0;
    rig.comboTimer = 0;
    rig.lastComboProfile = null;
  }

  const explicitDur = Number(opts?.duration);
  let duration = (Number.isFinite(explicitDur) && explicitDur > 0)
    ? clamp(explicitDur, 0.06, 2.0)
    : profile.duration;
  if (!(Number.isFinite(explicitDur) && explicitDur > 0) && profile.id === 'slash_combo' && step === 2) {
    duration *= 1.18;
  }

  const scale = clamp(Number.isFinite(Number(opts?.scale)) && Number(opts.scale) > 0 ? Number(opts.scale) : 1, 0.4, 3.0);
  const color = resolveStrikeColor(entity, profile, opts);
  const isHeavy = Boolean(opts?.isHeavy || (profile.id === 'slash_combo' && step === 2));

  const strikeState = {
    profileId: profile.id,
    elapsed: 0,
    duration,
    angle,
    dir,
    comboStep: step,
    color,
    scale,
    isHeavy,
  };
  rig.strike = strikeState;

  const vfxId = (typeof opts?.vfxId === 'string' && _SLASH_VFX[opts.vfxId])
    ? opts.vfxId
    : (typeof profile.defaultVfx === 'function' ? profile.defaultVfx(strikeState) : profile.defaultVfx);

  if (vfxId && _SLASH_VFX[vfxId]) {
    const vfxDur = (Number.isFinite(explicitDur) && explicitDur > 0)
      ? duration * 0.95
      : (profile.id === 'slash_combo' && step === 2 ? profile.vfxDuration * 1.15 : profile.vfxDuration);
    pushRigVfx(rig, {
      id: vfxId,
      kind: 'strike',
      elapsed: 0,
      duration: clamp(vfxDur, 0.06, 2.0),
      angle,
      dir,
      color,
      scale,
      comboStep: step,
      seed: (rig.vfxSeq = (rig.vfxSeq + 1) | 0),
    });
  }

  rig.dirtyPose = true;
  return { ...strikeState };
}

export function triggerHurt(entity, opts = {}) {
  const rig = getAnimRig(entity);
  if (!rig) return null;

  let recoilAngle;
  const hasFrom =
    opts?.fromX !== undefined && opts?.fromX !== null && Number.isFinite(Number(opts.fromX)) &&
    opts?.fromY !== undefined && opts?.fromY !== null && Number.isFinite(Number(opts.fromY)) &&
    Number.isFinite(Number(entity.x)) && Number.isFinite(Number(entity.y));

  if (hasFrom) {
    const dx = Number(entity.x) - Number(opts.fromX);
    const dy = Number(entity.y) - Number(opts.fromY);
    if (Math.hypot(dx, dy) > 1e-4) {
      recoilAngle = Math.atan2(dy, dx);
    } else if (opts?.angle !== undefined && opts?.angle !== null && Number.isFinite(Number(opts.angle))) {
      recoilAngle = Number(opts.angle);
    } else {
      recoilAngle = cardinalDirToAngle(rig.facingDir) + Math.PI;
    }
  } else if (opts?.angle !== undefined && opts?.angle !== null && Number.isFinite(Number(opts.angle))) {
    recoilAngle = Number(opts.angle);
  } else {
    recoilAngle = cardinalDirToAngle(rig.facingDir) + Math.PI;
  }

  const profileId = resolveDefaultHurtProfileId(entity, opts);
  const profile = HURT_PROFILES[profileId] || HURT_PROFILES.standard_flinch;

  const explicitDur = Number(opts?.duration);
  const duration = (Number.isFinite(explicitDur) && explicitDur > 0)
    ? clamp(explicitDur, 0.06, 2.0)
    : profile.duration;

  const baseScale = Number.isFinite(Number(opts?.scale)) && Number(opts.scale) > 0 ? Number(opts.scale) : 1;
  const scale = clamp(baseScale, 0.4, 3.0);
  const color = (typeof opts?.color === 'string' && opts.color.trim())
    ? opts.color.trim()
    : profile.defaultColor;

  const hurtState = {
    profileId: profile.id,
    elapsed: 0,
    duration,
    angle: recoilAngle,
    color,
    scale,
    isCrit: Boolean(opts?.isCrit),
    isHeavy: Boolean(opts?.isHeavy),
    isShielded: Boolean(opts?.isShielded),
  };
  rig.hurt = hurtState;

  const vfxId = (typeof opts?.vfxId === 'string' && _SLASH_VFX[opts.vfxId])
    ? opts.vfxId
    : (typeof profile.defaultVfx === 'function' ? profile.defaultVfx(hurtState) : profile.defaultVfx);

  if (vfxId && _SLASH_VFX[vfxId]) {
    const vfxDur = (Number.isFinite(explicitDur) && explicitDur > 0) ? duration * 0.92 : profile.vfxDuration;
    pushRigVfx(rig, {
      id: vfxId,
      kind: 'hurt',
      elapsed: 0,
      duration: clamp(vfxDur, 0.06, 2.0),
      angle: recoilAngle,
      dir: rig.facingDir,
      color,
      scale: hurtState.isCrit ? Math.min(3.0, scale * 1.12) : scale,
      comboStep: 0,
      isCrit: hurtState.isCrit,
      isHeavy: hurtState.isHeavy,
      seed: (rig.vfxSeq = (rig.vfxSeq + 1) | 0),
    });
  }

  rig.dirtyPose = true;
  return { ...hurtState };
}

// ============================================================================
// 帧步进采样（同一非空 frameToken 下幂等）与 Canvas2D 特效叠加渲染
// ============================================================================

function makeIdlePose(facingDir = 'south') {
  return {
    active: false,
    offsetX: 0,
    offsetY: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    flashColor: null,
    flashAlpha: 0,
    facingDir,
    strike: null,
    hurt: null,
    vfxList: [],
  };
}

export function stepAndSampleRig(entity, dt = 0.016, frameToken = null) {
  if (!isObjectLike(entity)) return makeIdlePose('south');
  const rig = getAnimRig(entity);

  if (!rig.strike && isValidDir(entity.facingDir)) {
    rig.facingDir = entity.facingDir;
  }

  const hasToken = frameToken !== null && frameToken !== undefined;
  const sameFrame = hasToken && rig.lastFrameToken === frameToken;

  if (sameFrame && !rig.dirtyPose && rig.lastPose) {
    return rig.lastPose;
  }

  if (!sameFrame) {
    const stepDt = clamp(Number.isFinite(Number(dt)) ? Number(dt) : 0.016, 0, 0.12);

    if (rig.strike) {
      rig.strike.elapsed += stepDt;
      if (rig.strike.elapsed >= rig.strike.duration) {
        rig.strike = null;
      }
    }

    if (rig.hurt) {
      rig.hurt.elapsed += stepDt;
      if (rig.hurt.elapsed >= rig.hurt.duration) {
        rig.hurt = null;
      }
    }

    if (rig.comboTimer > 0) {
      rig.comboTimer = Math.max(0, rig.comboTimer - stepDt);
      if (rig.comboTimer <= 0) {
        rig.comboStep = 0;
        rig.lastComboProfile = null;
      }
    }

    if (rig.vfxList.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < rig.vfxList.length; i++) {
        const v = rig.vfxList[i];
        v.elapsed += stepDt;
        if (v.elapsed < v.duration) {
          rig.vfxList[writeIdx++] = v;
        }
      }
      rig.vfxList.length = writeIdx;
    }

    rig.lastFrameToken = hasToken ? frameToken : null;
  }

  let offsetX = 0;
  let offsetY = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rotation = 0;
  let flashColor = null;
  let flashAlpha = 0;

  let strikeSnapshot = null;
  if (rig.strike) {
    const st = rig.strike;
    const profile = STRIKE_PROFILES[st.profileId] || STRIKE_PROFILES.slash_combo;
    const progress = clamp(st.elapsed / Math.max(0.001, st.duration), 0, 1);
    const delta = profile.sample(progress, {
      ...st,
      cos: Math.cos(st.angle),
      sin: Math.sin(st.angle),
    });
    if (delta) {
      offsetX += Number(delta.offsetX) || 0;
      offsetY += Number(delta.offsetY) || 0;
      scaleX *= Number.isFinite(Number(delta.scaleX)) ? Number(delta.scaleX) : 1;
      scaleY *= Number.isFinite(Number(delta.scaleY)) ? Number(delta.scaleY) : 1;
      rotation += Number(delta.rotation) || 0;
      const fa = clamp(Number(delta.flashAlpha) || 0, 0, 1);
      if (fa > flashAlpha && delta.flashColor) {
        flashAlpha = fa;
        flashColor = delta.flashColor;
      }
    }
    strikeSnapshot = {
      profileId: st.profileId,
      progress,
      elapsed: st.elapsed,
      duration: st.duration,
      angle: st.angle,
      dir: st.dir,
      comboStep: st.comboStep,
      color: st.color,
      scale: st.scale,
      isHeavy: st.isHeavy,
    };
  }

  let hurtSnapshot = null;
  if (rig.hurt) {
    const ht = rig.hurt;
    const profile = HURT_PROFILES[ht.profileId] || HURT_PROFILES.standard_flinch;
    const progress = clamp(ht.elapsed / Math.max(0.001, ht.duration), 0, 1);
    const delta = profile.sample(progress, {
      ...ht,
      cos: Math.cos(ht.angle),
      sin: Math.sin(ht.angle),
    });
    if (delta) {
      offsetX += Number(delta.offsetX) || 0;
      offsetY += Number(delta.offsetY) || 0;
      scaleX *= Number.isFinite(Number(delta.scaleX)) ? Number(delta.scaleX) : 1;
      scaleY *= Number.isFinite(Number(delta.scaleY)) ? Number(delta.scaleY) : 1;
      rotation += Number(delta.rotation) || 0;
      const fa = clamp(Number(delta.flashAlpha) || 0, 0, 1);
      if (fa >= flashAlpha && delta.flashColor) {
        flashAlpha = fa;
        flashColor = delta.flashColor;
      }
    }
    hurtSnapshot = {
      profileId: ht.profileId,
      progress,
      elapsed: ht.elapsed,
      duration: ht.duration,
      angle: ht.angle,
      color: ht.color,
      scale: ht.scale,
      isCrit: ht.isCrit,
      isHeavy: ht.isHeavy,
      isShielded: ht.isShielded,
    };
  }

  const vfxList = rig.vfxList.map((v) => ({
    id: v.id,
    kind: v.kind,
    progress: clamp(v.elapsed / Math.max(0.001, v.duration), 0, 1),
    elapsed: v.elapsed,
    duration: v.duration,
    angle: v.angle,
    dir: v.dir,
    color: v.color,
    scale: v.scale,
    comboStep: v.comboStep || 0,
    isCrit: Boolean(v.isCrit),
    isHeavy: Boolean(v.isHeavy),
    seed: v.seed || 1,
  }));

  const pose = {
    active: Boolean(strikeSnapshot || hurtSnapshot || vfxList.length > 0),
    offsetX,
    offsetY,
    scaleX: clamp(scaleX, 0.60, 1.55),
    scaleY: clamp(scaleY, 0.60, 1.55),
    rotation: clamp(rotation, -0.85, 0.85),
    flashColor: flashAlpha > 0.005 ? flashColor : null,
    flashAlpha: flashAlpha > 0.005 ? clamp(flashAlpha, 0, 1) : 0,
    facingDir: rig.facingDir,
    strike: strikeSnapshot,
    hurt: hurtSnapshot,
    vfxList,
  };

  rig.lastPose = pose;
  rig.dirtyPose = false;
  return pose;
}

export function drawRigVfxOverlay(ctx, x, centerY, pose, scale = 1) {
  if (!ctx || !pose || !Array.isArray(pose.vfxList) || pose.vfxList.length === 0) return;
  if (!Number.isFinite(x) || !Number.isFinite(centerY)) return;
  const baseScale = Number.isFinite(Number(scale)) && Number(scale) > 0 ? Number(scale) : 1;

  for (let i = 0; i < pose.vfxList.length; i++) {
    const vfx = pose.vfxList[i];
    if (!vfx || typeof vfx.id !== 'string') continue;
    const drawFn = _SLASH_VFX[vfx.id];
    if (typeof drawFn !== 'function') continue;

    const progress = Number.isFinite(vfx.progress)
      ? clamp(vfx.progress, 0, 1)
      : clamp((Number(vfx.elapsed) || 0) / Math.max(0.001, Number(vfx.duration) || 0.22), 0, 1);
    if (progress >= 1) continue;

    const vfxScale = Math.max(0.25, baseScale * (Number.isFinite(Number(vfx.scale)) && Number(vfx.scale) > 0 ? Number(vfx.scale) : 1));
    ctx.save();
    try {
      drawFn(ctx, x, centerY, vfx, progress, vfxScale);
    } finally {
      ctx.restore();
    }
  }
}

// ============================================================================
// CoreRegistry 统一桥接层（零重复 ID 告警，绝不覆盖 arsenalCatalog 的 weapon:* 条目）
// ============================================================================

const STRIKE_CORE_META = Object.freeze({
  slash_combo:   { hitstop: 0.02,  shake: 2.0 },
  thrust_pierce: { hitstop: 0.02,  shake: 1.8 },
  heavy_slam:    { hitstop: 0.045, shake: 4.4 },
  claw_pounce:   { hitstop: 0.025, shake: 2.2 },
  ranged_recoil: { hitstop: 0.01,  shake: 1.4 },
  spell_palm:    { hitstop: 0.015, shake: 1.6 },
});

const HURT_CORE_META = Object.freeze({
  standard_flinch: { hitstop: 0.015, shake: 1.6 },
  heavy_knockback: { hitstop: 0.04,  shake: 3.8 },
  armored_poise:   { hitstop: 0.02,  shake: 1.5 },
  mech_glitch:     { hitstop: 0.02,  shake: 1.8 },
  shield_absorb:   { hitstop: 0.01,  shake: 1.0 },
});

function buildCombatAnimRegistryMap() {
  const specs = {};
  for (const [id, profile] of Object.entries(STRIKE_PROFILES)) {
    const meta = STRIKE_CORE_META[id] || { hitstop: 0.02, shake: 1.8 };
    specs[`strike:${id}`] = Object.freeze({
      kind: 'strike',
      pattern: id,
      duration: profile.duration,
      hitstop: meta.hitstop,
      shake: meta.shake,
      color: profile.defaultColor || '#e2f4ff',
      source: 'combatAnim',
      onTrigger: (entity, opts = {}) => triggerStrike(entity, { ...opts, profileId: id }),
      render: (ctx, x, centerY, pose, scale = 1) => drawRigVfxOverlay(ctx, x, centerY, pose, scale),
    });
  }
  for (const [id, profile] of Object.entries(HURT_PROFILES)) {
    const meta = HURT_CORE_META[id] || { hitstop: 0.015, shake: 1.6 };
    specs[`hurt:${id}`] = Object.freeze({
      kind: 'hurt',
      pattern: id,
      duration: profile.duration,
      hitstop: meta.hitstop,
      shake: meta.shake,
      color: profile.defaultColor || '#ffffff',
      source: 'combatAnim',
      onTrigger: (entity, opts = {}) => triggerHurt(entity, { ...opts, profileId: id }),
      render: (ctx, x, centerY, pose, scale = 1) => drawRigVfxOverlay(ctx, x, centerY, pose, scale),
    });
  }
  return Object.freeze(specs);
}

export const COMBAT_ANIMS = buildCombatAnimRegistryMap();

export function registerIntoCoreRegistry({ registerCombatAnim, getCombatAnim } = {}) {
  const regFn = typeof registerCombatAnim === 'function' ? registerCombatAnim : CoreRegistry.registerCombatAnim;
  const checkFn = typeof getCombatAnim === 'function'
    ? getCombatAnim
    : (regFn === CoreRegistry.registerCombatAnim ? CoreRegistry.getCombatAnim : null);
  if (typeof regFn !== 'function') return 0;
  let count = 0;
  for (const [id, spec] of Object.entries(COMBAT_ANIMS)) {
    if (checkFn && checkFn(id)) continue;
    const res = regFn(id, spec, { source: 'combatAnim' });
    if (res?.ok !== false) count += 1;
  }
  return count;
}

const _pendingCombatAnims = {};
for (const [id, spec] of Object.entries(COMBAT_ANIMS)) {
  if (!CoreRegistry.getCombatAnim(id)) {
    _pendingCombatAnims[id] = spec;
  }
}
CoreRegistry.bindCombatAnimModule(
  { COMBAT_ANIMS: _pendingCombatAnims, registerIntoCoreRegistry },
  { source: 'combatAnim' }
);
