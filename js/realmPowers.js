// ============================================================================
//  《灵枢纪元》v3.2.2 — 境界质变神通引擎 (js/realmPowers.js)
//  核心理念：每一大境界突破都带来真实的物理世界交互质变，彻底告别“只加数值”！
//    · 筑基期 (realmIdx >= 1) · 裂岩剑气：一剑劈碎山体岩石与废墟墙，碎岩掉矿
//    · 金丹期 (realmIdx >= 2) · 御剑凌波 + 震地成渊：踏水无阻无减速 + 半径2格焦裂地渊震晕群怪
//    · 元婴期 (realmIdx >= 3) · 一剑断江 · 开山裂谷：斩江蒸水截流成干床；斩山劈开3×3贯通裂谷
//    · 化神期+ (realmIdx >= 4) · 缩地成寸 · 大能威压：空间瞬步 + 弱怪靠近惊恐畏退 + 重击移山裂谷
//  铁律守护：严守 TerrainOps 主殿安全半径、建筑/奇观/巨构占位保护与四关连通性铁律；
//  仅在表世界（surface）改写永久地形并标脏存档，地宫/秘境不跨层误伤表世界；0 外部参考游戏名！
// ============================================================================

import {
  TILE_SIZE,
  REALMS,
  MOUNTAIN_ROCK_VEIN_DEFS,
  resolveMountainRockOutput,
} from './config.js';
import * as World from './world.js';
import * as TerrainOps from './terrainOps.js';

const ACTIVE_COMBAT_LAYERS = new Set(['surface', 'cavern', 'siege', 'realm', 'rift']);

export const REALM_POWERS = Object.freeze({
  cleave_mountain: Object.freeze({
    id: 'cleave_mountain',
    reqRealmIdx: 1,
    realmLabel: '筑基期',
    name: '裂岩剑气',
    shortDesc: '一剑劈碎山岩与废墟墙，碎岩掉矿',
    kind: 'active_and_passive',
    qiCost: 14,
    cooldown: 1.6,
    range: 240,
    radius: 1,
    baseDamage: 46,
    sfx: 'realm_cleave_mountain',
    fallbackSfx: 'terraforming_quake',
    color: '#38f9d7',
  }),
  water_walk: Object.freeze({
    id: 'water_walk',
    reqRealmIdx: 2,
    realmLabel: '金丹期',
    name: '御剑凌波',
    shortDesc: '被动：踏水凌波横渡江河无减速',
    kind: 'passive',
    qiCost: 0,
    cooldown: 0,
    range: 0,
    radius: 0,
    baseDamage: 0,
    sfx: '',
    fallbackSfx: '',
    color: '#38bdf8',
  }),
  shatter_ground: Object.freeze({
    id: 'shatter_ground',
    reqRealmIdx: 2,
    realmLabel: '金丹期',
    name: '震地成渊',
    shortDesc: '震裂半径2格为焦裂地渊，震飞眩晕群怪',
    kind: 'active',
    qiCost: 26,
    cooldown: 4.5,
    range: 280,
    radius: 2,
    baseDamage: 72,
    stunDuration: 1.8,
    sfx: 'realm_shatter_ground',
    fallbackSfx: 'terraforming_quake',
    color: '#fb923c',
  }),
  sever_river: Object.freeze({
    id: 'sever_river',
    reqRealmIdx: 3,
    realmLabel: '元婴期',
    name: '一剑断江',
    shortDesc: '斩江截流蒸发河床；斩山劈开3×3裂谷',
    kind: 'active',
    qiCost: 38,
    cooldown: 6.5,
    range: 340,
    radius: 2,
    baseDamage: 108,
    stunDuration: 1.4,
    sfx: 'realm_sever_river',
    fallbackSfx: 'terraforming_quake',
    color: '#60a5fa',
  }),
  spatial_blink: Object.freeze({
    id: 'spatial_blink',
    reqRealmIdx: 4,
    realmLabel: '化神期',
    name: '缩地成寸',
    shortDesc: '空间瞬步落点震地移山并散发大能威压',
    kind: 'active',
    qiCost: 30,
    cooldown: 3.5,
    range: 360,
    radius: 2,
    baseDamage: 88,
    stunDuration: 1.3,
    sfx: 'realm_shatter_ground',
    fallbackSfx: 'dash',
    color: '#c084fc',
  }),
  sovereign_aura: Object.freeze({
    id: 'sovereign_aura',
    reqRealmIdx: 4,
    realmLabel: '化神期',
    name: '大能威压',
    shortDesc: '被动：弱小妖魔靠近自动惊恐畏退',
    kind: 'passive',
    qiCost: 0,
    cooldown: 0,
    range: 210,
    radius: 0,
    baseDamage: 0,
    sfx: '',
    fallbackSfx: '',
    color: '#facc15',
  }),
});

export const REALM_POWER_LIST = Object.freeze([
  REALM_POWERS.cleave_mountain,
  REALM_POWERS.water_walk,
  REALM_POWERS.shatter_ground,
  REALM_POWERS.sever_river,
  REALM_POWERS.spatial_blink,
  REALM_POWERS.sovereign_aura,
]);

// ============================================================================
//  内部安全工具
// ============================================================================
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function playRealmSfx(game, preferred, fallback = 'terraforming_quake') {
  const audio = game?.audio;
  if (!audio || typeof audio.play !== 'function') return;
  const key = (preferred && typeof audio[`_s_${preferred}`] === 'function')
    ? preferred
    : (preferred || fallback);
  try {
    audio.play(key);
  } catch (_) {
    if (fallback && fallback !== key) {
      try { audio.play(fallback); } catch (_2) {}
    }
  }
}

function getActiveWorld(game) {
  if (!game || !game.worlds || typeof game.worlds !== 'object') return null;
  const layer = game.activeLayer || 'surface';
  return game.worlds[layer] || (layer === 'surface' ? game.worlds.surface : null);
}

function getActiveEnemies(game) {
  if (!game) return [];
  const layer = game.activeLayer || 'surface';
  if (!ACTIVE_COMBAT_LAYERS.has(layer)) return [];
  if (game.enemies && typeof game.enemies === 'object' && Array.isArray(game.enemies[layer])) {
    return game.enemies[layer];
  }
  return Array.isArray(game.enemies) ? game.enemies : [];
}

function addResourceDrop(dropsMap, itemId, qty) {
  if (!itemId || !(qty > 0)) return;
  dropsMap[itemId] = (dropsMap[itemId] || 0) + Math.max(1, Math.round(qty));
}

function settleDropsToGame(game, dropsMap, worldX, worldY) {
  const entries = Object.entries(dropsMap).filter(([, q]) => q > 0);
  if (entries.length === 0) return [];
  const granted = [];
  for (const [id, qty] of entries) {
    if (typeof game?.addItem === 'function') {
      game.addItem(id, qty);
    } else if (game?.inv && typeof game.inv === 'object') {
      game.inv[id] = (Number(game.inv[id]) || 0) + qty;
    }
    granted.push([id, qty]);
  }
  if (Number.isFinite(worldX) && Number.isFinite(worldY)) {
    game?.spawnParticles?.(worldX, worldY, '#fde047', Math.min(20, 6 + granted.length * 4));
  }
  return granted;
}

function collectMountainRockDropsInDisc(world, cx, cy, radius, dropsMap) {
  if (!world) return 0;
  const r2 = (radius + 0.35) * (radius + 0.35);
  let rockCount = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (TerrainOps.isProtectedTile(world, gx, gy, { allowDestroyBuildings: false, protectPassCorridors: false })) continue;
      const t = World.getTile(world, gx, gy, false);
      if (!t || t.building || t.ruin || t.landmark || World.hasReservedFootprint(t)) continue;
      if (World.hasMountainRock(t)) {
        rockCount++;
        const rockType = String(t.rock?.type || 'granite');
        const resolved = typeof resolveMountainRockOutput === 'function'
          ? resolveMountainRockOutput(t.rock)
          : null;
        const veinDef = MOUNTAIN_ROCK_VEIN_DEFS?.[rockType] || null;
        if (resolved?.primary) {
          addResourceDrop(dropsMap, resolved.primary, resolved.primaryQty || 2);
          if (resolved.secondary && resolved.secondaryQty > 0) {
            addResourceDrop(dropsMap, resolved.secondary, resolved.secondaryQty);
          }
        } else if (veinDef) {
          addResourceDrop(dropsMap, veinDef.primary || 'stone', veinDef.primaryQty || 2);
          if (veinDef.secondary && veinDef.secondaryQty > 0) {
            addResourceDrop(dropsMap, veinDef.secondary, veinDef.secondaryQty);
          }
        } else {
          addResourceDrop(dropsMap, 'stone', 2);
        }
      } else if (t.resource && !t.resource.vein && !t.resource.isMountainRock) {
        const rk = String(t.resource.type || t.resource.kind || '');
        if (rk === 'pine' || rk === 'tree' || rk === 'bamboo' || rk === 'oak') {
          addResourceDrop(dropsMap, 'wood', 2);
        }
      }
    }
  }
  return rockCount;
}

function breakRuinWallsInDisc(world, cx, cy, radius, dropsMap) {
  if (!world) return 0;
  const r2 = (radius + 0.35) * (radius + 0.35);
  let broken = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (!world.isInfinite && (gx < 1 || gy < 1 || gx >= world.width - 1 || gy >= world.height - 1)) continue;
      if (TerrainOps.isProtectedTile(world, gx, gy, { allowDestroyBuildings: false, protectPassCorridors: false })) continue;
      const t = World.getTile(world, gx, gy, false);
      if (!t || t.building || t.ruin || t.landmark || World.hasReservedFootprint(t)) continue;
      if (t.ground !== 'ruin_wall') continue;

      World.clearMountainRock(t);
      t.ground = 'glassed_crater';
      t.terraformed = true;
      World.normalizeTerrainTile(t);
      World.markTileDirty(world, t);
      addResourceDrop(dropsMap, 'stone', 2);
      addResourceDrop(dropsMap, 'scrap', 1);
      broken++;
    }
  }
  return broken;
}

function hasWaterInDisc(world, cx, cy, radius) {
  if (!world) return false;
  const r2 = (radius + 0.35) * (radius + 0.35);
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const t = World.getTile(world, cx + dx, cy + dy, false);
      if (t && t.ground === 'water' && !t.building && !t.ruin && !t.landmark && !World.hasReservedFootprint(t)) {
        return true;
      }
    }
  }
  return false;
}

function hasBreakableRockOrWallInDisc(world, cx, cy, radius) {
  if (!world) return false;
  const r2 = (radius + 0.35) * (radius + 0.35);
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (TerrainOps.isProtectedTile(world, gx, gy, { allowDestroyBuildings: false, protectPassCorridors: false })) continue;
      const t = World.getTile(world, gx, gy, false);
      if (!t || t.building || t.ruin || t.landmark || World.hasReservedFootprint(t)) continue;
      if (World.hasMountainRock(t) || t.ground === 'ruin_wall') return true;
    }
  }
  return false;
}

function resolveTargetWorldPos(game, targetX, targetY, maxRange) {
  const p = game?.player;
  const px = Number.isFinite(Number(p?.x)) ? Number(p.x) : 0;
  const py = Number.isFinite(Number(p?.y)) ? Number(p.y) : 0;
  const facing = Number.isFinite(Number(p?.facing)) ? Number(p.facing) : 0;

  let txPos = Number.isFinite(Number(targetX)) ? Number(targetX) : (px + Math.cos(facing) * Math.min(128, maxRange * 0.5));
  let tyPos = Number.isFinite(Number(targetY)) ? Number(targetY) : (py + Math.sin(facing) * Math.min(128, maxRange * 0.5));

  const dx = txPos - px;
  const dy = tyPos - py;
  const dist = Math.hypot(dx, dy);
  const ang = dist > 1e-3 ? Math.atan2(dy, dx) : facing;
  if (maxRange > 0 && dist > maxRange) {
    txPos = px + Math.cos(ang) * maxRange;
    tyPos = py + Math.sin(ang) * maxRange;
  }
  return {
    px,
    py,
    x: txPos,
    y: tyPos,
    tx: Math.floor(txPos / TILE_SIZE),
    ty: Math.floor(tyPos / TILE_SIZE),
    angle: ang,
    dist: Math.min(dist, maxRange > 0 ? maxRange : dist),
  };
}

function applyRealmAoECombat(game, cx, cy, pixelRadius, dmg, opts = {}) {
  const enemies = getActiveEnemies(game);
  if (!enemies || enemies.length === 0) return { hits: 0, kills: 0 };
  const knockback = Number(opts.knockback ?? 280);
  const stunSec = Math.max(0, Number(opts.stunSec ?? 0));
  const fearSec = Math.max(0, Number(opts.fearSec ?? 0));
  const color = opts.color || '#fde047';
  const layer = game?.activeLayer || 'surface';
  let hits = 0;
  let kills = 0;

  for (const en of enemies) {
    if (!en || !(en.hp > 0)) continue;
    const dx = Number(en.x) - cx;
    const dy = Number(en.y) - cy;
    const d = Math.hypot(dx, dy);
    if (d > pixelRadius) continue;

    hits++;
    const hpBefore = en.hp;
    const deal = Math.max(1, Math.round(dmg));
    en.hp = Math.max(0, en.hp - deal);
    en.aggro = true;
    en.hitFlash = 0.16;
    en.hitFlashTimer = 0.16;
    if (stunSec > 0 && !en.isBoss) {
      en.stunTimer = Math.max(Number(en.stunTimer || 0), stunSec);
    } else if (stunSec > 0 && en.isBoss) {
      en.stunTimer = Math.max(Number(en.stunTimer || 0), stunSec * 0.35);
    }
    if (fearSec > 0 && !en.isBoss) {
      en.fearedByRealm = true;
      en.fearTimer = Math.max(Number(en.fearTimer || 0), fearSec);
      en.fearSrcX = cx;
      en.fearSrcY = cy;
    }

    const kbAng = d > 1e-3 ? Math.atan2(dy, dx) : 0;
    const kbScale = en.isBoss ? 0.35 : 1.0;
    en.kbVx = (Number(en.kbVx) || 0) + Math.cos(kbAng) * knockback * kbScale;
    en.kbVy = (Number(en.kbVy) || 0) + Math.sin(kbAng) * knockback * kbScale;

    if (typeof game?._onEnemyDamagedForCoop === 'function') {
      try {
        game._onEnemyDamagedForCoop(en, Math.min(hpBefore, deal), layer, {
          fromPlayer: true,
          isCrit: true,
          killed: en.hp <= 0,
        });
      } catch (_) {}
    }

    game?.spawnFloat?.(en.x, en.y - 20, `-${deal}`, color);
    if (en.hp <= 0) {
      kills++;
      if (!en._deathSettled) {
        en._deathSettled = true;
        if (game?.stats && typeof game.stats === 'object') {
          game.stats.kills = (Number(game.stats.kills) || 0) + 1;
        }
      }
    }
  }
  return { hits, kills };
}

function findSafeBlinkDestination(world, startX, startY, targetX, targetY, ignoreWater) {
  if (!world) return { ok: false, reason: 'no_world' };
  const dx = targetX - startX;
  const dy = targetY - startY;
  const totalDist = Math.hypot(dx, dy);
  if (totalDist < 12) return { ok: false, reason: 'too_close' };
  const steps = Math.max(4, Math.ceil(totalDist / 16));

  for (let i = steps; i >= 1; i--) {
    const t = i / steps;
    const cx = startX + dx * t;
    const cy = startY + dy * t;
    const tx = Math.floor(cx / TILE_SIZE);
    const ty = Math.floor(cy / TILE_SIZE);
    if (!world.isInfinite && (tx < 1 || ty < 1 || tx >= world.width - 1 || ty >= world.height - 1)) continue;
    const tile = World.getTile(world, tx, ty, false);
    if (!tile) continue;
    if (World.hasMountainRock(tile) || tile.ground === 'ruin_wall' || tile.ground === 'void_space') continue;
    if (tile.building && tile.building.id !== 'road' && tile.building.id !== 'bridge') continue;
    if (World.hasReservedFootprint(tile)) continue;
    if (!ignoreWater && (tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat')) continue;
    if (tile.ground === 'lava_moat' || tile.ground === 'poison_moat') continue;
    const blocked = typeof World.isTileBlocked === 'function'
      ? World.isTileBlocked(world, tx, ty, { ignoreWater, flying: false })
      : false;
    if (blocked && !(ignoreWater && tile.ground === 'water')) continue;
    return { ok: true, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16, tx, ty };
  }
  return { ok: false, reason: 'no_safe_landing' };
}

// ============================================================================
//  公开查询与状态管理 API
// ============================================================================
export function getPlayerRealmIdx(game) {
  const p = game?.player;
  if (!p || typeof p !== 'object') return 0;
  if (typeof p.realmIdx === 'number' && Number.isFinite(p.realmIdx)) {
    return Math.max(0, Math.floor(p.realmIdx));
  }
  if (typeof p.realm === 'number' && Number.isFinite(p.realm)) {
    return Math.max(0, Math.floor(p.realm));
  }
  return 0;
}

export function ensureRealmPowerState(game) {
  if (!game || typeof game !== 'object') {
    return {
      cooldowns: {},
      attackBreakCd: 0,
      auraPulseAcc: 0,
      lastCastAt: 0,
      totalCasts: 0,
      rocksCleaved: 0,
      ruinWallsBroken: 0,
      groundsShattered: 0,
      riversSevered: 0,
      blinksCast: 0,
    };
  }
  if (!game.realmPowers || typeof game.realmPowers !== 'object') {
    game.realmPowers = {
      cooldowns: {},
      attackBreakCd: 0,
      auraPulseAcc: 0,
      lastCastAt: 0,
      totalCasts: 0,
      rocksCleaved: 0,
      ruinWallsBroken: 0,
      groundsShattered: 0,
      riversSevered: 0,
      blinksCast: 0,
    };
  }
  if (!game.realmPowers.cooldowns || typeof game.realmPowers.cooldowns !== 'object') {
    game.realmPowers.cooldowns = {};
  }
  return game.realmPowers;
}

export function getUnlockedRealmPowers(game) {
  const realmIdx = getPlayerRealmIdx(game);
  if (realmIdx < 1) return [];
  const st = ensureRealmPowerState(game);
  const curQi = Number(game?.player?.qi ?? 0);
  const out = [];
  for (const def of REALM_POWER_LIST) {
    if (realmIdx >= def.reqRealmIdx) {
      const cd = Math.max(0, Number(st.cooldowns[def.id] || 0));
      out.push({
        ...def,
        unlocked: true,
        cd,
        ready: def.kind === 'passive' ? true : (cd <= 0.001 && curQi >= def.qiCost),
        canAfford: curQi >= def.qiCost,
      });
    }
  }
  return out;
}

export function getActiveRealmPowers(game) {
  return getUnlockedRealmPowers(game).filter((p) => p.kind !== 'passive');
}

/**
 * 金丹期 (realmIdx >= 2) 被动质变【御剑凌波】：
 * 真正踏水凌波横渡江河无阻无减速！
 */
export function canPlayerWalkOnWater(game) {
  const p = game?.player;
  if (!p || p.downed || (typeof p.hp === 'number' && p.hp <= 0)) return false;
  return getPlayerRealmIdx(game) >= REALM_POWERS.water_walk.reqRealmIdx;
}

export function canWalkOnWater(game) {
  return canPlayerWalkOnWater(game);
}

export function getWaterWalkMoveSpeedMult(game) {
  return canPlayerWalkOnWater(game) ? 1.0 : 0.6;
}

/**
 * 化神期及以上 (realmIdx >= 4) 被动质变【大能威压】：
 * 供 enemyAI.js 与 renderer.js 零耦合读取的威压参数。
 */
export function getSovereignAuraState(game) {
  const realmIdx = getPlayerRealmIdx(game);
  const p = game?.player;
  const active = Boolean(p && !p.downed && (p.hp ?? 1) > 0 && realmIdx >= REALM_POWERS.sovereign_aura.reqRealmIdx);
  const extraTier = Math.max(0, realmIdx - REALM_POWERS.sovereign_aura.reqRealmIdx);
  return {
    active,
    realmIdx,
    realmName: REALMS?.[Math.min(REALMS.length - 1, realmIdx)]?.name || '化神期',
    radius: active ? (190 + extraTier * 36) : 0,
    maxFearedEnemyHp: active ? (145 + extraTier * 85) : 0,
    fearDuration: active ? (2.0 + extraTier * 0.4) : 0,
  };
}

export function isEnemyFearedByPlayerRealm(game, enemy) {
  if (!enemy || enemy.isBoss || !(enemy.hp > 0)) return false;
  const aura = getSovereignAuraState(game);
  if (!aura.active) return false;
  const p = game?.player;
  if (!p) return false;
  const maxHp = Math.max(Number(enemy.maxHp || 0), Number(enemy.hp || 0));
  if (maxHp > aura.maxFearedEnemyHp) return false;
  const d = Math.hypot((Number(enemy.x) || 0) - (Number(p.x) || 0), (Number(enemy.y) || 0) - (Number(p.y) || 0));
  return d <= aura.radius;
}

export function updateRealmPowers(game, rawDt = 0.016) {
  if (!game || typeof game !== 'object') return;
  const dt = clamp(Number(rawDt) || 0.016, 0.001, 0.15);
  const st = ensureRealmPowerState(game);

  if (st.attackBreakCd > 0) {
    st.attackBreakCd = Math.max(0, st.attackBreakCd - dt);
  }
  for (const k of Object.keys(st.cooldowns)) {
    if (st.cooldowns[k] > 0) {
      st.cooldowns[k] = Math.max(0, st.cooldowns[k] - dt);
    }
  }

  // 化神期+被动大能威压：震慑靠近的弱小妖魔，使其惊恐畏退不敢近身！
  const aura = getSovereignAuraState(game);
  if (!aura.active) return;

  const p = game.player;
  const enemies = getActiveEnemies(game);
  let fearedCount = 0;
  for (const en of enemies) {
    if (!en || en.isBoss || !(en.hp > 0)) continue;
    const maxHp = Math.max(Number(en.maxHp || 0), Number(en.hp || 0));
    if (maxHp > aura.maxFearedEnemyHp) continue;
    const dx = Number(en.x) - Number(p.x);
    const dy = Number(en.y) - Number(p.y);
    const d = Math.hypot(dx, dy);
    if (d <= aura.radius) {
      fearedCount++;
      en.fearedByRealm = true;
      en.fearTimer = Math.max(Number(en.fearTimer || 0), aura.fearDuration);
      en.fearSrcX = Number(p.x);
      en.fearSrcY = Number(p.y);
      // 温和驱离推力（若未接管 AI 亦可见真实畏退效果）
      if (d > 1e-3 && d < aura.radius * 0.82) {
        const push = 38 * dt;
        en.kbVx = (Number(en.kbVx) || 0) + (dx / d) * push;
        en.kbVy = (Number(en.kbVy) || 0) + (dy / d) * push;
      }
    }
  }

  st.auraPulseAcc = (Number(st.auraPulseAcc) || 0) + dt;
  if (fearedCount > 0 && st.auraPulseAcc >= 1.6) {
    st.auraPulseAcc = 0;
    game.effects?.push?.({
      type: 'shockwave',
      x: p.x,
      y: p.y,
      radius: aura.radius * 0.72,
      life: 0.45,
      maxLife: 0.45,
      color: '#facc15',
    });
  }
}

// ============================================================================
//  主动境界神通施放：裂岩剑气 / 震地成渊 / 一剑断江 / 缩地成寸
// ============================================================================
export function castRealmWorldPower(game, powerId, targetX = null, targetY = null, opts = {}) {
  if (!game || !game.player) return { ok: false, reason: 'no_player' };
  const def = REALM_POWERS[powerId];
  if (!def) return { ok: false, reason: 'unknown_power', powerId };
  if (def.kind === 'passive') return { ok: false, reason: 'passive_power', powerId };

  const p = game.player;
  if (p.downed || (typeof p.hp === 'number' && p.hp <= 0)) {
    return { ok: false, reason: 'player_downed', powerId };
  }

  const realmIdx = getPlayerRealmIdx(game);
  if (realmIdx < def.reqRealmIdx && !opts.bypassRealmCheck) {
    const msg = `需突破至【${def.realmLabel}】方可施展【${def.name}】`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return { ok: false, reason: 'realm_locked', requiredRealmIdx: def.reqRealmIdx, realmIdx, message: msg };
  }

  const st = ensureRealmPowerState(game);
  const curCd = Number(st.cooldowns[powerId] || 0);
  if (curCd > 0.001 && !opts.ignoreCooldown) {
    return { ok: false, reason: 'cooldown', remainingCd: Number(curCd.toFixed(2)), powerId };
  }

  const qiCost = opts.free ? 0 : def.qiCost;
  if (qiCost > 0 && Number(p.qi ?? 0) < qiCost) {
    const msg = `灵力不足（需 ${qiCost} 灵力）`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return { ok: false, reason: 'low_qi', qiCost, currentQi: Number(p.qi ?? 0), message: msg };
  }

  const layer = game.activeLayer || 'surface';
  const isSurface = layer === 'surface';
  const surfaceWorld = isSurface ? (game.worlds?.surface || null) : null;
  const activeWorld = getActiveWorld(game);
  const aim = resolveTargetWorldPos(game, targetX, targetY, def.range);
  p.facing = aim.angle;

  const dropsMap = Object.create(null);
  let terrainChanged = false;
  let rocksCleaved = 0;
  let ruinWallsBroken = 0;
  let cratersCreated = 0;
  let watersReclaimed = 0;
  let enemiesHit = 0;
  let enemiesKilled = 0;
  let blinkPos = null;
  let sfxKey = def.sfx;

  // ---- 1) 筑基期：裂岩剑气（一剑劈碎山岩与废墟墙，碎岩掉矿） ----
  if (powerId === 'cleave_mountain') {
    const rad = realmIdx >= 4 ? 2 : 1;
    if (isSurface && surfaceWorld) {
      collectMountainRockDropsInDisc(surfaceWorld, aim.tx, aim.ty, rad, dropsMap);
      ruinWallsBroken += breakRuinWallsInDisc(surfaceWorld, aim.tx, aim.ty, rad, dropsMap);
      if (ruinWallsBroken > 0) terrainChanged = true;
      const shatterRes = TerrainOps.shatterMountain(game, aim.tx, aim.ty, rad, {
        silent: true,
        scorchOpenGround: false,
      });
      if (shatterRes?.ok) {
        terrainChanged = true;
        rocksCleaved += Number(shatterRes.shatteredRocks || 0);
        cratersCreated += Number(shatterRes.changedCount || 0);
      }
    }

    const combat = applyRealmAoECombat(
      game,
      aim.x,
      aim.y,
      (rad + 1.1) * TILE_SIZE,
      def.baseDamage + realmIdx * 18,
      { knockback: 260, stunSec: 0.45, color: def.color },
    );
    enemiesHit = combat.hits;
    enemiesKilled = combat.kills;

    if (!terrainChanged && enemiesHit === 0 && !opts.allowDryCast) {
      return { ok: false, reason: 'no_valid_target', powerId, tx: aim.tx, ty: aim.ty };
    }

    st.rocksCleaved += rocksCleaved;
    st.ruinWallsBroken += ruinWallsBroken;
    game.addScreenShake?.(rocksCleaved > 0 || ruinWallsBroken > 0 ? 7.5 : 4.0);
    game.effects?.push?.({
      type: 'shockwave',
      x: aim.x,
      y: aim.y,
      radius: (rad + 1.2) * TILE_SIZE,
      life: 0.55,
      maxLife: 0.55,
      color: def.color,
    });
    game.spawnParticles?.(aim.x, aim.y, def.color, 22);
    if (!opts.silent && (rocksCleaved > 0 || ruinWallsBroken > 0)) {
      game.spawnFloat?.(aim.x, aim.y - 24, `裂岩剑气 · 碎岩 ${rocksCleaved + ruinWallsBroken} 格`, '#38f9d7');
    }
  }

  // ---- 2) 金丹期：震地成渊（半径 2 格永久焦裂地渊，震飞眩晕群怪，劈碎树木障碍） ----
  else if (powerId === 'shatter_ground') {
    const rad = realmIdx >= 5 ? 3 : 2;
    if (isSurface && surfaceWorld) {
      collectMountainRockDropsInDisc(surfaceWorld, aim.tx, aim.ty, rad, dropsMap);
      ruinWallsBroken += breakRuinWallsInDisc(surfaceWorld, aim.tx, aim.ty, rad, dropsMap);
      if (ruinWallsBroken > 0) terrainChanged = true;
      const shatterRes = TerrainOps.shatterMountain(game, aim.tx, aim.ty, rad, {
        silent: true,
        scorchOpenGround: true,
      });
      if (shatterRes?.ok) {
        terrainChanged = true;
        rocksCleaved += Number(shatterRes.shatteredRocks || 0);
        cratersCreated += Number(shatterRes.changedCount || 0);
      }
    }

    const combat = applyRealmAoECombat(
      game,
      aim.x,
      aim.y,
      (rad + 1.0) * TILE_SIZE,
      def.baseDamage + realmIdx * 24,
      { knockback: 380, stunSec: def.stunDuration, color: def.color },
    );
    enemiesHit = combat.hits;
    enemiesKilled = combat.kills;

    if (!terrainChanged && enemiesHit === 0 && !opts.allowDryCast) {
      return { ok: false, reason: 'protected_or_empty', powerId, tx: aim.tx, ty: aim.ty };
    }

    st.groundsShattered += 1;
    st.rocksCleaved += rocksCleaved;
    st.ruinWallsBroken += ruinWallsBroken;
    game.addScreenShake?.(10.5);
    game.effects?.push?.({
      type: 'shockwave',
      x: aim.x,
      y: aim.y,
      radius: (rad + 1.4) * TILE_SIZE,
      life: 0.72,
      maxLife: 0.72,
      color: def.color,
    });
    game.spawnParticles?.(aim.x, aim.y, '#fb923c', 30);
    if (!opts.silent) {
      game.spawnFloat?.(aim.x, aim.y - 26, `震地成渊 · 裂地 ${cratersCreated} 格`, '#fb923c');
    }
  }

  // ---- 3) 元婴期：一剑断江 · 开山裂谷（斩江蒸水截流；斩山劈开 3×3 贯通裂谷） ----
  else if (powerId === 'sever_river') {
    const waterRad = realmIdx >= 5 ? 3 : 2;
    const valleyRad = realmIdx >= 5 ? 3 : 2; // radius 2 (r2=5.52) 完整劈穿 3×3 全部 9 格贯通山谷！
    if (isSurface && surfaceWorld) {
      const targetHasWater = hasWaterInDisc(surfaceWorld, aim.tx, aim.ty, waterRad);
      if (targetHasWater) {
        const wRes1 = TerrainOps.reclaimWater(game, aim.tx, aim.ty, waterRad, { silent: true });
        if (wRes1?.ok) {
          terrainChanged = true;
          watersReclaimed += Number(wRes1.reclaimedCount || wRes1.changedCount || 0);
        }
        // 沿剑气方向再前推 2 格截断宽阔江道，实现真正的“一剑断江”
        const ftx = Math.round(aim.tx + Math.cos(aim.angle) * 2);
        const fty = Math.round(aim.ty + Math.sin(aim.angle) * 2);
        if (hasWaterInDisc(surfaceWorld, ftx, fty, 1)) {
          const wRes2 = TerrainOps.reclaimWater(game, ftx, fty, 1, { silent: true });
          if (wRes2?.ok) {
            terrainChanged = true;
            watersReclaimed += Number(wRes2.reclaimedCount || wRes2.changedCount || 0);
          }
        }
      }

      // 斩向山脉或河岸山岩时，一剑劈开 3×3 贯通裂谷！
      if (!targetHasWater || hasBreakableRockOrWallInDisc(surfaceWorld, aim.tx, aim.ty, valleyRad)) {
        collectMountainRockDropsInDisc(surfaceWorld, aim.tx, aim.ty, valleyRad, dropsMap);
        ruinWallsBroken += breakRuinWallsInDisc(surfaceWorld, aim.tx, aim.ty, valleyRad, dropsMap);
        if (ruinWallsBroken > 0) terrainChanged = true;
        const mRes = TerrainOps.shatterMountain(game, aim.tx, aim.ty, valleyRad, {
          silent: true,
          scorchOpenGround: !targetHasWater,
        });
        if (mRes?.ok) {
          terrainChanged = true;
          rocksCleaved += Number(mRes.shatteredRocks || 0);
          cratersCreated += Number(mRes.changedCount || 0);
        }
      }

      if (watersReclaimed === 0 && (rocksCleaved > 0 || ruinWallsBroken > 0)) {
        sfxKey = 'realm_cleave_mountain';
      }
    }

    const combat = applyRealmAoECombat(
      game,
      aim.x,
      aim.y,
      (Math.max(waterRad, valleyRad) + 1.2) * TILE_SIZE,
      def.baseDamage + realmIdx * 30,
      { knockback: 420, stunSec: def.stunDuration, color: watersReclaimed > 0 ? '#38bdf8' : '#38f9d7' },
    );
    enemiesHit = combat.hits;
    enemiesKilled = combat.kills;

    if (!terrainChanged && enemiesHit === 0 && !opts.allowDryCast) {
      return { ok: false, reason: 'no_valid_target', powerId, tx: aim.tx, ty: aim.ty };
    }

    if (watersReclaimed > 0) st.riversSevered += 1;
    st.rocksCleaved += rocksCleaved;
    st.ruinWallsBroken += ruinWallsBroken;
    game.addScreenShake?.(11.5);
    game.effects?.push?.({
      type: 'shockwave',
      x: aim.x,
      y: aim.y,
      radius: 130,
      life: 0.78,
      maxLife: 0.78,
      color: watersReclaimed > 0 ? '#60a5fa' : '#38f9d7',
    });
    game.spawnParticles?.(aim.x, aim.y, watersReclaimed > 0 ? '#e0f2fe' : '#38f9d7', 34);
    if (!opts.silent) {
      const label = watersReclaimed > 0
        ? `一剑断江 · 蒸断水域 ${watersReclaimed} 格`
        : `开山裂谷 · 劈开 ${rocksCleaved || cratersCreated} 格`;
      game.spawnFloat?.(aim.x, aim.y - 28, label, watersReclaimed > 0 ? '#7dd3fc' : '#fde68a');
    }
  }

  // ---- 4) 化神期+：缩地成寸（短距空间瞬步 + 落点震地移山 + 威压震慑） ----
  else if (powerId === 'spatial_blink') {
    const landing = findSafeBlinkDestination(activeWorld, aim.px, aim.py, aim.x, aim.y, canPlayerWalkOnWater(game));
    if (!landing.ok) {
      if (!opts.silent) game.toast?.('落点受阻，无法施展缩地成寸', 'warn');
      return { ok: false, reason: landing.reason || 'blocked_landing', powerId };
    }

    // 离开原地粒子
    game.spawnParticles?.(p.x, p.y, '#c084fc', 18);
    p.x = landing.x;
    p.y = landing.y;
    p.invuln = Math.max(Number(p.invuln || 0), 0.65);
    blinkPos = { x: landing.x, y: landing.y, tx: landing.tx, ty: landing.ty };

    // 落点外环顺势震裂非保护障碍与山岩
    if (isSurface && surfaceWorld && hasBreakableRockOrWallInDisc(surfaceWorld, landing.tx, landing.ty, 1)) {
      collectMountainRockDropsInDisc(surfaceWorld, landing.tx, landing.ty, 1, dropsMap);
      const mRes = TerrainOps.shatterMountain(game, landing.tx, landing.ty, 1, { silent: true, scorchOpenGround: false });
      if (mRes?.ok) {
        terrainChanged = true;
        rocksCleaved += Number(mRes.shatteredRocks || 0);
        cratersCreated += Number(mRes.changedCount || 0);
      }
      ruinWallsBroken += breakRuinWallsInDisc(surfaceWorld, landing.tx, landing.ty, 1, dropsMap);
      if (ruinWallsBroken > 0) terrainChanged = true;
    }

    const combat = applyRealmAoECombat(
      game,
      landing.x,
      landing.y,
      132,
      def.baseDamage + realmIdx * 28,
      { knockback: 340, stunSec: def.stunDuration, fearSec: 2.5, color: def.color },
    );
    enemiesHit = combat.hits;
    enemiesKilled = combat.kills;

    st.blinksCast += 1;
    st.rocksCleaved += rocksCleaved;
    game.addScreenShake?.(8.0);
    game.effects?.push?.({
      type: 'shockwave',
      x: landing.x,
      y: landing.y,
      radius: 132,
      life: 0.6,
      maxLife: 0.6,
      color: '#c084fc',
    });
    game.spawnParticles?.(landing.x, landing.y, '#facc15', 26);
    if (!opts.silent) {
      game.spawnFloat?.(landing.x, landing.y - 26, '缩地成寸', '#e9d5ff');
    }
  }

  // 原子扣除灵力与冷却，并结算掉落矿物
  if (qiCost > 0) {
    p.qi = Math.max(0, Number(p.qi || 0) - qiCost);
  }
  st.cooldowns[powerId] = def.cooldown;
  st.lastCastAt = Date.now();
  st.totalCasts += 1;

  const drops = settleDropsToGame(game, dropsMap, blinkPos ? blinkPos.x : aim.x, blinkPos ? blinkPos.y : aim.y);
  if (!opts.silent) {
    playRealmSfx(game, sfxKey, def.fallbackSfx);
  }

  return {
    ok: true,
    powerId,
    realmIdx,
    tx: blinkPos ? blinkPos.tx : aim.tx,
    ty: blinkPos ? blinkPos.ty : aim.ty,
    terrainChanged,
    rocksCleaved,
    ruinWallsBroken,
    cratersCreated,
    watersReclaimed,
    enemiesHit,
    enemiesKilled,
    drops,
    blinkPos,
  };
}

// ============================================================================
//  战斗攻击联动：高境界普攻/重斩/大招自动触发劈岩、裂地、断水！
// ============================================================================
export function onPlayerAttackWorldBreak(game, x, y, angle = 0, dmg = 0, isHeavy = false) {
  if (!game || !game.player) return { triggered: false, reason: 'no_player' };
  const realmIdx = getPlayerRealmIdx(game);
  if (realmIdx < 1) return { triggered: false, reason: 'realm_too_low' };
  if ((game.activeLayer || 'surface') !== 'surface') return { triggered: false, reason: 'not_surface' };

  const world = game.worlds?.surface;
  if (!world) return { triggered: false, reason: 'no_surface_world' };

  const st = ensureRealmPowerState(game);
  if (!isHeavy && st.attackBreakCd > 0) {
    return { triggered: false, reason: 'throttled' };
  }

  const px = Number.isFinite(Number(x)) ? Number(x) : Number(game.player.x || 0);
  const py = Number.isFinite(Number(y)) ? Number(y) : Number(game.player.y || 0);
  const ang = Number.isFinite(Number(angle)) ? Number(angle) : Number(game.player.facing || 0);

  // 采样攻击落点及剑气前锋 1 格
  const primaryTx = Math.floor(px / TILE_SIZE);
  const primaryTy = Math.floor(py / TILE_SIZE);
  const forwardTx = Math.floor((px + Math.cos(ang) * 28) / TILE_SIZE);
  const forwardTy = Math.floor((py + Math.sin(ang) * 28) / TILE_SIZE);

  const dropsMap = Object.create(null);
  let rocksCleaved = 0;
  let ruinWallsBroken = 0;
  let cratersCreated = 0;
  let watersReclaimed = 0;
  let sfxKey = null;

  // 1) 元婴期+ (realmIdx >= 3) 重斩触水：一剑断江！
  if (realmIdx >= 3 && (isHeavy || dmg >= 85)) {
    const waterCenter = hasWaterInDisc(world, primaryTx, primaryTy, 1)
      ? { tx: primaryTx, ty: primaryTy }
      : (hasWaterInDisc(world, forwardTx, forwardTy, 1) ? { tx: forwardTx, ty: forwardTy } : null);
    if (waterCenter) {
      const wRad = isHeavy ? 2 : 1;
      const wRes = TerrainOps.reclaimWater(game, waterCenter.tx, waterCenter.ty, wRad, { silent: true });
      if (wRes?.ok) {
        watersReclaimed += Number(wRes.reclaimedCount || wRes.changedCount || 0);
        st.riversSevered += 1;
        sfxKey = 'realm_sever_river';
      }
    }
  }

  // 2) 筑基期+ (realmIdx >= 1) 劈碎山岩与废墟墙；金丹期+ 重斩震裂地面；化神期+ 重斩大范围移山裂谷
  const hitRockOrWall = hasBreakableRockOrWallInDisc(world, primaryTx, primaryTy, 1)
    || hasBreakableRockOrWallInDisc(world, forwardTx, forwardTy, 1);
  const shouldScorchGround = watersReclaimed === 0 && realmIdx >= 2 && (isHeavy || dmg >= 95);

  if (hitRockOrWall || shouldScorchGround) {
    const centerTx = hasBreakableRockOrWallInDisc(world, primaryTx, primaryTy, 1) ? primaryTx : forwardTx;
    const centerTy = hasBreakableRockOrWallInDisc(world, primaryTx, primaryTy, 1) ? primaryTy : forwardTy;
    const breakRad = (realmIdx >= 4 && isHeavy) ? 2 : (realmIdx >= 2 && isHeavy && shouldScorchGround ? 2 : 1);

    collectMountainRockDropsInDisc(world, centerTx, centerTy, breakRad, dropsMap);
    ruinWallsBroken += breakRuinWallsInDisc(world, centerTx, centerTy, breakRad, dropsMap);
    if (ruinWallsBroken > 0 && !sfxKey) sfxKey = 'realm_cleave_mountain';
    const sRes = TerrainOps.shatterMountain(game, centerTx, centerTy, breakRad, {
      silent: true,
      scorchOpenGround: shouldScorchGround,
    });
    if (sRes?.ok) {
      rocksCleaved += Number(sRes.shatteredRocks || 0);
      cratersCreated += Number(sRes.changedCount || 0);
      if (!sfxKey) {
        sfxKey = rocksCleaved > 0 ? 'realm_cleave_mountain' : 'realm_shatter_ground';
      }
    }
  }

  const triggered = watersReclaimed > 0 || rocksCleaved > 0 || ruinWallsBroken > 0 || cratersCreated > 0;
  if (!triggered) {
    return { triggered: false, reason: 'nothing_broken' };
  }

  st.attackBreakCd = isHeavy ? 0.18 : 0.38;
  st.rocksCleaved += rocksCleaved;
  st.ruinWallsBroken += ruinWallsBroken;
  if (cratersCreated > 0 && rocksCleaved === 0) st.groundsShattered += 1;

  const drops = settleDropsToGame(game, dropsMap, px, py);
  playRealmSfx(game, sfxKey || 'realm_cleave_mountain', 'terraforming_quake');
  game.addScreenShake?.(isHeavy ? 8.5 : 5.0);
  game.effects?.push?.({
    type: 'shockwave',
    x: px,
    y: py,
    radius: isHeavy ? 96 : 64,
    life: 0.45,
    maxLife: 0.45,
    color: watersReclaimed > 0 ? '#60a5fa' : (rocksCleaved > 0 ? '#38f9d7' : '#fb923c'),
  });

  // 化神期+ 重击附带威压震慑脉波
  if (realmIdx >= 4 && isHeavy) {
    applyRealmAoECombat(game, px, py, 140, Math.max(24, Math.round(dmg * 0.35)), {
      knockback: 260,
      stunSec: 0.8,
      fearSec: 2.2,
      color: '#facc15',
    });
  }

  return {
    triggered: true,
    realmIdx,
    rocksCleaved,
    ruinWallsBroken,
    cratersCreated,
    watersReclaimed,
    drops,
  };
}
