// ============================================================================
//  《灵枢纪元》v3.2.3 — 境界质变神通引擎 (js/realmPowers.js)
//  核心理念：严格对齐 config.js REALMS 原始下标，每一大境界突破带来真实物理质变！
//    · 筑基真修 (player.realm >= 3) · 裂岩剑气：一剑劈碎山体岩石与废墟墙，按概率表掉矿
//    · 金丹大道 (player.realm >= 4) · 御剑凌波 + 震地成渊：踏水无阻无减速 + 半径2格焦裂地渊震晕群怪
//    · 元婴化灵 (player.realm >= 5) · 一剑断江 · 开山裂谷：斩江蒸水截流成干床；斩山劈开3×3贯通裂谷
//    · 化神天尊 (player.realm >= 6) · 缩地成寸 · 大能威压：安全空间瞬步 + 弱怪惊恐畏退 + 重击移山裂谷
//  铁律守护：
//    - 严守 TerrainOps 权威保护谓词：主殿核心区、建筑、遗迹/奇观、巨构占地、桥梁、四大关隘与已耕农田/作物全保护
//    - 全部对敌伤害严格经由 Entities.damageEnemy() 权威结算（护盾/掉落/修为/连斩/死亡全链路 0 绕过）
//    - 缩地成寸严格调用 World.isTileBlocked(world, tx, ty, false, false)，绝不卡进实心树/山岩/建筑
//    - 全部地形改写回调 game.notifyTileMutation?.(tx, ty, tile) 供联机同步，支持逐槽位冷却存档隔离
//    - 0 外部参考游戏名！
// ============================================================================

import {
  TILE_SIZE,
  REALMS,
  MOUNTAIN_ROCK_VEIN_DEFS,
  resolveMountainRockOutput,
} from './config.js';
import * as World from './world.js';
import * as TerrainOps from './terrainOps.js';
import {
  damageEnemy as entitiesDamageEnemy,
  spawnLootBurst as entitiesSpawnLootBurst,
} from './entities.js';

const ACTIVE_COMBAT_LAYERS = new Set(['surface', 'cavern', 'siege', 'realm', 'rift']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON']);
// 大范围神通轰碎山岩相较手挖/精钻有 75% 散逸折损，保留手挖与自动化钻机经济差异
const REALM_BLAST_YIELD_MULT = 0.75;

let _customCombatDamageResolver = null;

export const REALM_POWERS = Object.freeze({
  cleave_mountain: Object.freeze({
    id: 'cleave_mountain',
    reqRealm: 3,
    reqRealmIdx: 3,
    realmLabel: '筑基真修',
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
    reqRealm: 4,
    reqRealmIdx: 4,
    realmLabel: '金丹大道',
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
    reqRealm: 4,
    reqRealmIdx: 4,
    realmLabel: '金丹大道',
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
    reqRealm: 5,
    reqRealmIdx: 5,
    realmLabel: '元婴化灵',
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
    reqRealm: 6,
    reqRealmIdx: 6,
    realmLabel: '化神天尊',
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
    reqRealm: 6,
    reqRealmIdx: 6,
    realmLabel: '化神天尊',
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

export const MIN_REALM_FOR_ANY_POWER = REALM_POWERS.cleave_mountain.reqRealm;

// ============================================================================
//  内部安全工具
// ============================================================================
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function isPlainObject(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function hasPoisonKeys(obj, depth = 0) {
  if (!obj || typeof obj !== 'object' || depth > 5) return depth > 5;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (hasPoisonKeys(obj[i], depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < keys.length; i++) {
    if (DANGEROUS_KEYS.has(keys[i])) return true;
    if (hasPoisonKeys(obj[keys[i]], depth + 1)) return true;
  }
  return false;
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

function isTileProtected(world, tx, ty) {
  if (!world) return true;
  if (typeof TerrainOps.isTileProtectedFromDestruction === 'function') {
    return TerrainOps.isTileProtectedFromDestruction(world, tx, ty, {
      palaceSafeRadius: TerrainOps.PALACE_SAFE_RADIUS,
      allowDestroyFarms: false,
      protectPassCorridors: true,
      protectBridges: true,
    });
  }
  return TerrainOps.isProtectedTile(world, tx, ty, {
    allowDestroyBuildings: false,
    protectPassCorridors: true,
    protectBridges: true,
    protectFarms: true,
  });
}

function addResourceDrop(dropsMap, itemId, qty) {
  if (!itemId || !(qty > 0)) return;
  dropsMap[itemId] = (dropsMap[itemId] || 0) + Math.max(1, Math.round(qty));
}

function spawnDriedRiverbedFish(game, changedTiles, rng = Math.random) {
  if (!game || !Array.isArray(changedTiles) || changedTiles.length === 0) return 0;
  let fishSpawned = 0;
  let firstPos = null;
  const popFishAt = (pt) => {
    const wx = pt.tx * TILE_SIZE + 16;
    const wy = pt.ty * TILE_SIZE + 16;
    if (!firstPos) firstPos = { x: wx, y: wy };
    if (typeof entitiesSpawnLootBurst === 'function') {
      entitiesSpawnLootBurst(game, wx, wy, [['fish', 1]], { maxOrbsPerEntry: 1 });
    } else if (Array.isArray(game.lootDrops)) {
      game.lootDrops.push({
        id: `fish_${pt.tx}_${pt.ty}_${Date.now()}`,
        itemId: 'fish',
        name: '灵泉锦鲤',
        qty: 1,
        x: wx,
        y: wy,
        z: 8,
        vz: 185,
        vx: (rng() - 0.5) * 90,
        vy: (rng() - 0.5) * 90,
        bounces: 0,
        rarity: 'uncommon',
        color: '#38bdf8',
        age: 0,
        maxAge: 45,
        pickupDelay: 0.18,
        layer: game.activeLayer || 'surface',
      });
    }
    game.spawnParticles?.(wx, wy, '#bae6fd', 6, { gravity: 190, vyBias: -120 });
    fishSpawned += 1;
  };

  for (const pt of changedTiles) {
    if (!pt || !Number.isFinite(pt.tx) || !Number.isFinite(pt.ty)) continue;
    if (rng() < 0.25) {
      popFishAt(pt);
    }
  }
  // 若一次断江蒸干 >= 4 格河床但纯随机未出鱼，保底跃出 1 尾活鲤增强生态反馈
  if (fishSpawned === 0 && changedTiles.length >= 4) {
    const pick = changedTiles[Math.floor(clamp(rng(), 0, 0.9999) * changedTiles.length)];
    if (pick) popFishAt(pick);
  }
  if (fishSpawned > 0 && firstPos) {
    game.spawnFloat?.(firstPos.x, firstPos.y - 22, `跃出灵泉锦鲤 ×${fishSpawned}`, '#7dd3fc');
  }
  return fishSpawned;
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

/**
 * 共享山岩掉落产出计算：
 * - 严格使用与地形破坏一致的保护谓词，杜绝受保护格白嫖矿产
 * - 严格遵守 config.js MOUNTAIN_ROCK_VEIN_DEFS.secondaryChance（如苍白玉岩 45% 伴生灵石，不再 100% 白嫖！）
 * - 施加 0.75× 爆破散逸系数，保持手挖 / 钻机与大范围神通开山的经济区分
 */
function collectMountainRockDropsInDisc(world, cx, cy, radius, dropsMap, rng = Math.random) {
  if (!world) return 0;
  const r2 = (radius + 0.35) * (radius + 0.35);
  let rockCount = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (isTileProtected(world, gx, gy)) continue;
      const t = World.getTile(world, gx, gy, false);
      if (!t || t.building || t.ruin || t.landmark || t.isBridge || t.isMountainPass || t.crop || t.tilled || World.hasReservedFootprint(t)) {
        continue;
      }
      if (World.hasMountainRock(t)) {
        rockCount++;
        const rockType = String(t.rock?.type || 'granite');
        const resolved = typeof resolveMountainRockOutput === 'function'
          ? resolveMountainRockOutput(t.rock)
          : null;
        const veinDef = MOUNTAIN_ROCK_VEIN_DEFS?.[rockType] || null;

        const primaryId = resolved?.primary || veinDef?.primary || 'stone';
        const rawPrimaryQty = Number(resolved?.primaryQty ?? veinDef?.primaryQty ?? 2);
        const primaryQty = Math.max(1, Math.round(rawPrimaryQty * REALM_BLAST_YIELD_MULT));
        addResourceDrop(dropsMap, primaryId, primaryQty);

        const secondaryId = resolved?.secondary ?? veinDef?.secondary ?? null;
        const rawSecondaryQty = Number(resolved?.secondaryQty ?? veinDef?.secondaryQty ?? 0);
        const secChanceRaw = veinDef?.secondaryChance ?? resolved?.secondaryChance;
        const secChance = (secChanceRaw !== undefined && Number.isFinite(Number(secChanceRaw)))
          ? clamp(Number(secChanceRaw), 0, 1)
          : (secondaryId && rawSecondaryQty > 0 ? 1 : 0);

        if (secondaryId && rawSecondaryQty > 0 && secChance > 0) {
          if (secChance >= 1 || rng() < secChance) {
            const secQty = Math.max(1, Math.round(rawSecondaryQty * REALM_BLAST_YIELD_MULT));
            addResourceDrop(dropsMap, secondaryId, secQty);
          }
        }
      } else if (t.resource && !t.resource.vein && !t.resource.isMountainRock) {
        const rk = String(t.resource.type || t.resource.kind || '');
        if (rk === 'pine' || rk === 'tree' || rk === 'bamboo' || rk === 'oak') {
          addResourceDrop(dropsMap, 'wood', 1);
        }
      }
    }
  }
  return rockCount;
}

function breakRuinWallsInDisc(game, world, cx, cy, radius, dropsMap) {
  if (!world) return 0;
  const r2 = (radius + 0.35) * (radius + 0.35);
  let broken = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > r2) continue;
      const gx = cx + dx;
      const gy = cy + dy;
      if (!world.isInfinite && (gx < 1 || gy < 1 || gx >= world.width - 1 || gy >= world.height - 1)) continue;
      if (isTileProtected(world, gx, gy)) continue;
      const t = World.getTile(world, gx, gy, false);
      if (!t || t.building || t.ruin || t.landmark || t.isBridge || t.isMountainPass || t.crop || t.tilled || World.hasReservedFootprint(t)) {
        continue;
      }
      if (t.ground !== 'ruin_wall') continue;

      World.clearMountainRock(t);
      t.ground = 'glassed_crater';
      t.terraformed = true;
      World.normalizeTerrainTile(t);
      World.markTileDirty(world, t);
      try { game?.notifyTileMutation?.(gx, gy, t); } catch (_) {}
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
      const gx = cx + dx;
      const gy = cy + dy;
      if (isTileProtected(world, gx, gy)) continue;
      const t = World.getTile(world, gx, gy, false);
      if (t && t.ground === 'water' && !t.building && !t.ruin && !t.landmark && !t.isBridge && !t.isMountainPass && !World.hasReservedFootprint(t)) {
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
      if (isTileProtected(world, gx, gy)) continue;
      const t = World.getTile(world, gx, gy, false);
      if (!t || t.building || t.ruin || t.landmark || t.isBridge || t.isMountainPass || t.crop || t.tilled || World.hasReservedFootprint(t)) {
        continue;
      }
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

/**
 * 权威战斗伤害路由：全部境界神通对敌伤害统一经由 Entities.damageEnemy() 结算，
 * 严禁直接改写 enemy.hp 或手工设置 _deathSettled（确保护盾/掉落/修为/连斩/联机全链路完整执行）！
 */
function applyRealmAoECombat(game, cx, cy, pixelRadius, dmg, opts = {}) {
  const enemies = getActiveEnemies(game);
  if (!enemies || enemies.length === 0) return { hits: 0, kills: 0 };
  const knockback = Number(opts.knockback ?? 260);
  const stunSec = Math.max(0, Number(opts.stunSec ?? 0));
  const fearSec = Math.max(0, Number(opts.fearSec ?? 0));
  const color = opts.color || '#fde047';
  const layer = game?.activeLayer || 'surface';
  const resolver = typeof _customCombatDamageResolver === 'function'
    ? _customCombatDamageResolver
    : entitiesDamageEnemy;

  let hits = 0;
  let kills = 0;
  const snapshot = enemies.slice();

  for (const en of snapshot) {
    if (!en || !(en.hp > 0)) continue;
    const dx = Number(en.x) - cx;
    const dy = Number(en.y) - cy;
    const d = Math.hypot(dx, dy);
    if (d > pixelRadius) continue;

    hits++;
    if (stunSec > 0) {
      const appliedStun = en.isBoss ? stunSec * 0.35 : stunSec;
      en.stunTimer = Math.max(Number(en.stunTimer || 0), appliedStun);
    }
    if (fearSec > 0 && !en.isBoss) {
      en.fearedByRealm = true;
      en.feared = true;
      en.fearTimer = Math.max(Number(en.fearTimer || 0), fearSec);
      en.aweFearTimer = Math.max(Number(en.aweFearTimer || 0), fearSec);
      en.moraleState = 'terrified';
      en.fearSrcX = cx;
      en.fearSrcY = cy;
    }

    const deal = Math.max(1, Math.round(dmg));
    if (typeof resolver === 'function') {
      resolver(game, en, deal, color, cx, cy, {
        fromPlayer: true,
        isHeavy: true,
        isRealmPower: true,
        layer,
      });
    }

    if (en.hp > 0) {
      const kbAng = d > 1e-3 ? Math.atan2(dy, dx) : 0;
      const kbScale = en.isBoss ? 0.3 : 0.75;
      en.kbVx = (Number(en.kbVx) || 0) + Math.cos(kbAng) * knockback * kbScale;
      en.kbVy = (Number(en.kbVy) || 0) + Math.sin(kbAng) * knockback * kbScale;
    } else {
      kills++;
    }
  }
  return { hits, kills };
}

/**
 * 缩地成寸安全落点扫描：
 * 严格以布尔参数 World.isTileBlocked(world, tx, ty, false, false) 校验（严禁把对象传入 boolean flying！），
 * 显式放行金丹期+合法纯水面，并严格拒绝实心树木/资源/矿岩/墙体/建筑/巨构占地。
 */
function findSafeBlinkDestination(world, startX, startY, targetX, targetY, ignoreWater) {
  if (!world) return { ok: false, reason: 'no_world' };
  const dx = targetX - startX;
  const dy = targetY - startY;
  const totalDist = Math.hypot(dx, dy);
  if (totalDist < 12) return { ok: false, reason: 'too_close' };
  const startTx = Math.floor(startX / TILE_SIZE);
  const startTy = Math.floor(startY / TILE_SIZE);
  const steps = Math.max(4, Math.ceil(totalDist / 16));

  for (let i = steps; i >= 1; i--) {
    const t = i / steps;
    const cx = startX + dx * t;
    const cy = startY + dy * t;
    const tx = Math.floor(cx / TILE_SIZE);
    const ty = Math.floor(cy / TILE_SIZE);
    if (tx === startTx && ty === startTy && i < steps) continue;
    if (!world.isInfinite && (tx < 1 || ty < 1 || tx >= world.width - 1 || ty >= world.height - 1)) continue;

    const tile = World.getTile(world, tx, ty, false);
    if (!tile) continue;
    if (World.hasMountainRock(tile)) continue;
    if (tile.ground === 'ruin_wall' || tile.ground === 'void_space' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat') continue;
    if (tile.building && tile.building.id !== 'road' && tile.building.id !== 'bridge') continue;
    if (World.hasReservedFootprint(tile)) continue;

    // 显式放行金丹期+合法纯水面（无岩/无建/无实心资源/无占位）
    if (tile.ground === 'water') {
      if (!ignoreWater || tile.resource) continue;
      return { ok: true, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16, tx, ty };
    }

    // 严格以布尔参数 (false, false) 调用权威碰撞检测，彻底杜绝卡入实心松树/矿岩/建筑！
    const blocked = typeof World.isTileBlocked === 'function'
      ? World.isTileBlocked(world, tx, ty, false, false)
      : false;
    if (blocked) continue;
    return { ok: true, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16, tx, ty };
  }
  return { ok: false, reason: 'no_safe_landing' };
}

function makePowerResult(def, fields = {}) {
  const remainingCd = Number.isFinite(Number(fields.remainingCd)) ? Math.max(0, Number(fields.remainingCd)) : 0;
  const qiCost = Number.isFinite(Number(fields.qiCost)) ? Math.max(0, Number(fields.qiCost)) : (def ? def.qiCost : 0);
  return {
    ok: false,
    reason: '',
    remainingCd,
    remaining: remainingCd,
    qiCost,
    need: qiCost,
    powerId: def?.id || fields.powerId || '',
    powerName: def?.name || fields.powerName || '',
    ...fields,
  };
}

// ============================================================================
//  公开查询、境界阈值与存档状态隔离 API
// ============================================================================
export function registerCombatDamageResolver(fn) {
  _customCombatDamageResolver = typeof fn === 'function' ? fn : null;
}

export function getMinRealmForPower(powerId) {
  const def = REALM_POWERS[powerId];
  return def ? def.reqRealm : null;
}

/**
 * 读取主角在 config.js REALMS 中的原始境界下标（0=凡胎初醒, 1=炼气初期, 2=炼气圆满,
 * 3=筑基真修, 4=金丹大道, 5=元婴化灵, 6=化神天尊, 7=赛博飞升）。
 */
export function getPlayerRealmIdx(game) {
  const p = game?.player;
  if (!p || typeof p !== 'object') return 0;
  if (typeof p.realm === 'number' && Number.isFinite(p.realm)) {
    return Math.max(0, Math.floor(p.realm));
  }
  if (typeof p.realmIdx === 'number' && Number.isFinite(p.realmIdx)) {
    return Math.max(0, Math.floor(p.realmIdx));
  }
  return 0;
}

export function isAnyPowerUnlocked(game) {
  return getPlayerRealmIdx(game) >= MIN_REALM_FOR_ANY_POWER;
}

function createFreshRealmPowerState() {
  return {
    schemaVersion: 1,
    cooldowns: Object.create(null),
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

export function ensureRealmPowerState(game) {
  if (!game || typeof game !== 'object') {
    return createFreshRealmPowerState();
  }
  if (!game.realmPowers || typeof game.realmPowers !== 'object') {
    game.realmPowers = createFreshRealmPowerState();
  }
  if (!game.realmPowers.cooldowns || typeof game.realmPowers.cooldowns !== 'object') {
    game.realmPowers.cooldowns = Object.create(null);
  }
  return game.realmPowers;
}

export function resetState(game) {
  const fresh = createFreshRealmPowerState();
  if (game && typeof game === 'object') {
    game.realmPowers = fresh;
  }
  return fresh;
}

export const resetRealmPowers = resetState;

export function validateState(data) {
  if (data === null || data === undefined) return { ok: true, data: null };
  if (!isPlainObject(data) || hasPoisonKeys(data)) {
    return { ok: false, error: '[realmPowers] invalid payload or forbidden keys' };
  }
  const cleanCooldowns = Object.create(null);
  if (data.cooldowns !== undefined && data.cooldowns !== null) {
    if (!isPlainObject(data.cooldowns) || hasPoisonKeys(data.cooldowns)) {
      return { ok: false, error: '[realmPowers] cooldowns must be a plain object' };
    }
    for (const [k, rawVal] of Object.entries(data.cooldowns)) {
      const def = REALM_POWERS[k];
      if (!def) continue;
      if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal < 0 || rawVal > Math.max(60, def.cooldown * 4)) {
        return { ok: false, error: `[realmPowers] invalid cooldown for ${k}` };
      }
      if (rawVal > 0) cleanCooldowns[k] = Number(rawVal.toFixed(3));
    }
  }
  const checkNonNegNum = (v, hi = 60) => (v === undefined ? 0 : (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= hi ? v : null));
  const checkNonNegInt = (v) => (v === undefined ? 0 : (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 1e7 ? v : null));

  const attackBreakCd = checkNonNegNum(data.attackBreakCd, 10);
  const totalCasts = checkNonNegInt(data.totalCasts);
  const rocksCleaved = checkNonNegInt(data.rocksCleaved);
  const ruinWallsBroken = checkNonNegInt(data.ruinWallsBroken);
  const groundsShattered = checkNonNegInt(data.groundsShattered);
  const riversSevered = checkNonNegInt(data.riversSevered);
  const blinksCast = checkNonNegInt(data.blinksCast);

  if ([attackBreakCd, totalCasts, rocksCleaved, ruinWallsBroken, groundsShattered, riversSevered, blinksCast].some((x) => x === null)) {
    return { ok: false, error: '[realmPowers] invalid numeric stat or timer' };
  }

  return {
    ok: true,
    data: {
      schemaVersion: 1,
      cooldowns: cleanCooldowns,
      attackBreakCd: Number(attackBreakCd.toFixed(3)),
      totalCasts,
      rocksCleaved,
      ruinWallsBroken,
      groundsShattered,
      riversSevered,
      blinksCast,
    },
  };
}

export function serializeState(game) {
  const st = game?.realmPowers;
  if (!st || typeof st !== 'object') {
    return {
      schemaVersion: 1,
      cooldowns: {},
      attackBreakCd: 0,
      totalCasts: 0,
      rocksCleaved: 0,
      ruinWallsBroken: 0,
      groundsShattered: 0,
      riversSevered: 0,
      blinksCast: 0,
    };
  }
  const cooldowns = {};
  if (st.cooldowns && typeof st.cooldowns === 'object') {
    for (const def of REALM_POWER_LIST) {
      if (def.kind === 'passive') continue;
      const v = Number(st.cooldowns[def.id] || 0);
      if (Number.isFinite(v) && v > 0.001) {
        cooldowns[def.id] = Number(clamp(v, 0, Math.max(60, def.cooldown * 2)).toFixed(3));
      }
    }
  }
  return {
    schemaVersion: 1,
    cooldowns,
    attackBreakCd: Number(clamp(Number(st.attackBreakCd || 0), 0, 10).toFixed(3)),
    totalCasts: Math.max(0, Math.floor(Number(st.totalCasts || 0))),
    rocksCleaved: Math.max(0, Math.floor(Number(st.rocksCleaved || 0))),
    ruinWallsBroken: Math.max(0, Math.floor(Number(st.ruinWallsBroken || 0))),
    groundsShattered: Math.max(0, Math.floor(Number(st.groundsShattered || 0))),
    riversSevered: Math.max(0, Math.floor(Number(st.riversSevered || 0))),
    blinksCast: Math.max(0, Math.floor(Number(st.blinksCast || 0))),
  };
}

export const serializeRealmPowers = serializeState;

export function restoreState(game, data) {
  // 切换槽位读档时必须先彻底清空旧状态，防止上一存档冷却串号！
  const fresh = resetState(game);
  if (data === null || data === undefined) return { ok: true, state: fresh };
  const check = validateState(data);
  if (!check.ok || !check.data) return { ok: false, error: check.error, state: fresh };
  for (const [k, v] of Object.entries(check.data.cooldowns)) {
    fresh.cooldowns[k] = v;
  }
  fresh.attackBreakCd = check.data.attackBreakCd;
  fresh.totalCasts = check.data.totalCasts;
  fresh.rocksCleaved = check.data.rocksCleaved;
  fresh.ruinWallsBroken = check.data.ruinWallsBroken;
  fresh.groundsShattered = check.data.groundsShattered;
  fresh.riversSevered = check.data.riversSevered;
  fresh.blinksCast = check.data.blinksCast;
  return { ok: true, state: fresh };
}

export const hydrateRealmPowers = restoreState;

export function getUnlockedRealmPowers(game) {
  const realmIdx = getPlayerRealmIdx(game);
  if (realmIdx < MIN_REALM_FOR_ANY_POWER) return [];
  const st = ensureRealmPowerState(game);
  const curQi = Number(game?.player?.qi ?? 0);
  const out = [];
  for (const def of REALM_POWER_LIST) {
    if (realmIdx >= def.reqRealm) {
      const cd = Math.max(0, Number(st.cooldowns[def.id] || 0));
      out.push({
        ...def,
        unlocked: true,
        cd,
        remainingCd: Number(cd.toFixed(2)),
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
 * 金丹大道 (player.realm >= 4) 被动质变【御剑凌波】：
 * 真正踏水凌波横渡江河无阻无减速！
 */
export function canPlayerWalkOnWater(game) {
  const p = game?.player;
  if (!p || p.downed || (typeof p.hp === 'number' && p.hp <= 0)) return false;
  return getPlayerRealmIdx(game) >= REALM_POWERS.water_walk.reqRealm;
}

export function canWalkOnWater(game) {
  return canPlayerWalkOnWater(game);
}

export function getWaterWalkMoveSpeedMult(game) {
  return canPlayerWalkOnWater(game) ? 1.0 : 0.6;
}

/**
 * 化神天尊及以上 (player.realm >= 6) 被动质变【大能威压】：
 * 供 enemyAI.js 与 renderer.js 零耦合读取的威压参数。
 */
export function getSovereignAuraState(game) {
  const realmIdx = getPlayerRealmIdx(game);
  const p = game?.player;
  const active = Boolean(p && !p.downed && (p.hp ?? 1) > 0 && realmIdx >= REALM_POWERS.sovereign_aura.reqRealm);
  const extraTier = Math.max(0, realmIdx - REALM_POWERS.sovereign_aura.reqRealm);
  return {
    active,
    realmIdx,
    realmName: REALMS?.[Math.min(REALMS.length - 1, realmIdx)]?.name || '化神天尊',
    radius: active ? (195 + extraTier * 40) : 0,
    maxFearedEnemyHp: active ? (160 + extraTier * 95) : 0,
    fearDuration: active ? (2.0 + extraTier * 0.45) : 0,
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
  if ((game.swordDrawFlash || 0) > 0) {
    const simStamp = typeof game.simElapsed === 'number' ? game.simElapsed : null;
    if (simStamp === null || game._lastSwordDrawStamp !== simStamp) {
      game.swordDrawFlash = Math.max(0, Number(game.swordDrawFlash) - dt);
      if (simStamp !== null) game._lastSwordDrawStamp = simStamp;
    }
  }
  for (const k of Object.keys(st.cooldowns)) {
    if (st.cooldowns[k] > 0) {
      st.cooldowns[k] = Math.max(0, st.cooldowns[k] - dt);
    }
  }

  // #03 共享威压恐惧计时器：每帧递减并自动清除已离场敌怪的残留恐惧标记！
  const enemies = getActiveEnemies(game);
  for (const en of enemies) {
    if (!en || !(en.hp > 0)) continue;
    if ((en.fearTimer || 0) > 0) {
      en.fearTimer = Math.max(0, Number(en.fearTimer) - dt);
    }
    if ((en.aweFearTimer || 0) > 0) {
      en.aweFearTimer = Math.max(0, Number(en.aweFearTimer) - dt);
    }
    if (!(en.fearTimer > 0) && !(en.aweFearTimer > 0)) {
      en.fearedByRealm = false;
      en.feared = false;
      if (en.moraleState === 'terrified') en.moraleState = 'normal';
    }
  }

  // 化神期+被动大能威压：震慑靠近的弱小妖魔，使其惊恐畏退不敢近身！
  const aura = getSovereignAuraState(game);
  if (!aura.active) return;

  const p = game.player;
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
      en.feared = true;
      en.fearTimer = Math.max(Number(en.fearTimer || 0), aura.fearDuration);
      en.aweFearTimer = Math.max(Number(en.aweFearTimer || 0), aura.fearDuration);
      en.moraleState = 'terrified';
      en.fearSrcX = Number(p.x);
      en.fearSrcY = Number(p.y);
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
//  手感 #3：智能施法落点实时预览（供 renderer.js 绘制虚线范围与拟施放招式标）
// ============================================================================
export function previewSmartCast(game, wx = null, wy = null) {
  if (!game || !game.player || game.player.downed || !isAnyPowerUnlocked(game)) return null;
  const activePowers = getActiveRealmPowers(game);
  if (activePowers.length === 0) return null;

  const p = game.player;
  const byId = new Map(activePowers.map((pw) => [pw.id, pw]));
  const rawX = Number.isFinite(Number(wx)) ? Number(wx) : (Number.isFinite(Number(game.mouse?.worldX)) ? Number(game.mouse.worldX) : p.x + Math.cos(p.facing || 0) * 140);
  const rawY = Number.isFinite(Number(wy)) ? Number(wy) : (Number.isFinite(Number(game.mouse?.worldY)) ? Number(game.mouse.worldY) : p.y + Math.sin(p.facing || 0) * 140);
  const world = getActiveWorld(game);
  const isSurface = (game.activeLayer || 'surface') === 'surface';
  const gtx = Math.floor(rawX / TILE_SIZE);
  const gty = Math.floor(rawY / TILE_SIZE);
  const nearWater = isSurface && hasWaterInDisc(world, gtx, gty, 1);
  const nearRock = isSurface && hasBreakableRockOrWallInDisc(world, gtx, gty, 1);
  const dist = Math.hypot(rawX - p.x, rawY - p.y);

  const order = [];
  if (nearWater && byId.has('sever_river')) {
    order.push('sever_river', 'shatter_ground', 'cleave_mountain', 'spatial_blink');
  } else if (nearRock) {
    if (byId.has('sever_river')) order.push('sever_river');
    order.push('cleave_mountain', 'shatter_ground', 'spatial_blink');
  } else {
    if (byId.has('spatial_blink') && dist >= 160) order.push('spatial_blink');
    order.push('shatter_ground', 'cleave_mountain', 'sever_river', 'spatial_blink');
  }
  const candidates = [...new Set(order)].filter((id) => byId.has(id));
  const pickedId = candidates.find((id) => byId.get(id)?.ready) || candidates[0];
  const power = byId.get(pickedId);
  if (!power) return null;

  const realmIdx = getPlayerRealmIdx(game);
  const aim = resolveTargetWorldPos(game, rawX, rawY, power.range);
  const rad = pickedId === 'cleave_mountain'
    ? (realmIdx >= 6 ? 2 : 1)
    : pickedId === 'shatter_ground'
      ? (realmIdx >= 7 ? 3 : 2)
      : pickedId === 'sever_river'
        ? (realmIdx >= 7 ? 3 : 2)
        : 1;

  const affectedTiles = [];
  let blinkLanding = null;
  if (pickedId === 'spatial_blink') {
    const land = findSafeBlinkDestination(world, aim.px, aim.py, aim.x, aim.y, canPlayerWalkOnWater(game));
    if (land.ok) {
      blinkLanding = { tx: land.tx, ty: land.ty, x: land.x, y: land.y };
      affectedTiles.push({ tx: land.tx, ty: land.ty, kind: 'blink' });
    }
  } else if (isSurface && world) {
    const r2 = (rad + 0.35) * (rad + 0.35);
    const wantWater = pickedId === 'sever_river' && hasWaterInDisc(world, aim.tx, aim.ty, rad);
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const gx = aim.tx + dx;
        const gy = aim.ty + dy;
        if (isTileProtected(world, gx, gy)) continue;
        const t = World.getTile(world, gx, gy, false);
        if (!t) continue;
        if (wantWater) {
          if (t.ground === 'water') affectedTiles.push({ tx: gx, ty: gy, kind: 'water' });
        } else if (World.hasMountainRock(t) || t.ground === 'ruin_wall') {
          affectedTiles.push({ tx: gx, ty: gy, kind: 'rock' });
        } else if (pickedId === 'shatter_ground' && t.ground !== 'water' && t.ground !== 'lava_moat' && t.ground !== 'poison_moat' && t.ground !== 'void_space') {
          affectedTiles.push({ tx: gx, ty: gy, kind: 'crater' });
        }
      }
    }
  }

  let blockedReason = '';
  if (power.cd > 0.001) blockedReason = 'cooldown';
  else if (!power.canAfford) blockedReason = 'low_qi';
  else if (pickedId === 'spatial_blink' && !blinkLanding) blockedReason = 'no_safe_landing';

  return {
    ok: !blockedReason,
    powerId: power.id,
    powerName: power.name,
    color: power.color,
    tx: blinkLanding ? blinkLanding.tx : aim.tx,
    ty: blinkLanding ? blinkLanding.ty : aim.ty,
    worldX: blinkLanding ? blinkLanding.x : aim.x,
    worldY: blinkLanding ? blinkLanding.y : aim.y,
    radius: rad,
    pixelRadius: (rad + 0.65) * TILE_SIZE,
    ready: power.ready,
    remainingCd: power.remainingCd,
    qiCost: power.qiCost,
    canAfford: power.canAfford,
    blockedReason,
    affectedTiles,
    blinkLanding,
  };
}

// ============================================================================
//  主动境界神通施放：裂岩剑气 / 震地成渊 / 一剑断江 / 缩地成寸
// ============================================================================
export function castRealmWorldPower(game, powerId, targetX = null, targetY = null, opts = {}) {
  const def = REALM_POWERS[powerId] || null;
  if (!game || !game.player) return makePowerResult(def, { reason: 'no_player', powerId });
  if (!def) return makePowerResult(null, { reason: 'unknown_power', powerId });
  if (def.kind === 'passive') return makePowerResult(def, { reason: 'passive_power' });

  const p = game.player;
  if (p.downed || (typeof p.hp === 'number' && p.hp <= 0)) {
    return makePowerResult(def, { reason: 'player_downed' });
  }

  const realmIdx = getPlayerRealmIdx(game);
  if (realmIdx < def.reqRealm && !opts.bypassRealmCheck) {
    const msg = `需突破至【${def.realmLabel}】方可施展【${def.name}】`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return makePowerResult(def, {
      reason: 'realm_locked',
      requiredRealmIdx: def.reqRealm,
      requiredRealm: def.reqRealm,
      realmIdx,
      message: msg,
    });
  }

  const st = ensureRealmPowerState(game);
  const curCd = Number(st.cooldowns[powerId] || 0);
  if (curCd > 0.001 && !opts.ignoreCooldown) {
    return makePowerResult(def, {
      reason: 'cooldown',
      remainingCd: Number(curCd.toFixed(2)),
    });
  }

  const qiCost = opts.free ? 0 : def.qiCost;
  if (qiCost > 0 && Number(p.qi ?? 0) < qiCost) {
    const msg = `灵力不足（需 ${qiCost} 灵力）`;
    if (!opts.silent) game.toast?.(msg, 'warn');
    return makePowerResult(def, {
      reason: 'low_qi',
      qiCost,
      currentQi: Number(p.qi ?? 0),
      message: msg,
    });
  }

  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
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
  let fishSpawned = 0;
  let enemiesHit = 0;
  let enemiesKilled = 0;
  let blinkPos = null;
  let sfxKey = def.sfx;

  // ---- 1) 筑基真修 (realm >= 3)：裂岩剑气 ----
  if (powerId === 'cleave_mountain') {
    const rad = realmIdx >= 6 ? 2 : 1;
    if (isSurface && surfaceWorld) {
      collectMountainRockDropsInDisc(surfaceWorld, aim.tx, aim.ty, rad, dropsMap, rng);
      ruinWallsBroken += breakRuinWallsInDisc(game, surfaceWorld, aim.tx, aim.ty, rad, dropsMap);
      if (ruinWallsBroken > 0) terrainChanged = true;
      const shatterRes = TerrainOps.shatterMountain(game, aim.tx, aim.ty, rad, {
        silent: true,
        scorchOpenGround: false,
        protectPassCorridors: true,
        protectBridges: true,
        allowDestroyFarms: false,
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
      def.baseDamage + Math.max(0, realmIdx - 2) * 18,
      { knockback: 260, stunSec: 0.45, color: def.color },
    );
    enemiesHit = combat.hits;
    enemiesKilled = combat.kills;

    if (!terrainChanged && enemiesHit === 0 && !opts.allowDryCast) {
      return makePowerResult(def, { reason: 'no_valid_target', tx: aim.tx, ty: aim.ty });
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

  // ---- 2) 金丹大道 (realm >= 4)：震地成渊 ----
  else if (powerId === 'shatter_ground') {
    const rad = realmIdx >= 7 ? 3 : 2;
    if (isSurface && surfaceWorld) {
      collectMountainRockDropsInDisc(surfaceWorld, aim.tx, aim.ty, rad, dropsMap, rng);
      ruinWallsBroken += breakRuinWallsInDisc(game, surfaceWorld, aim.tx, aim.ty, rad, dropsMap);
      if (ruinWallsBroken > 0) terrainChanged = true;
      const shatterRes = TerrainOps.shatterMountain(game, aim.tx, aim.ty, rad, {
        silent: true,
        scorchOpenGround: true,
        protectPassCorridors: true,
        protectBridges: true,
        allowDestroyFarms: false,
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
      def.baseDamage + Math.max(0, realmIdx - 3) * 24,
      { knockback: 380, stunSec: def.stunDuration, color: def.color },
    );
    enemiesHit = combat.hits;
    enemiesKilled = combat.kills;

    if (!terrainChanged && enemiesHit === 0 && !opts.allowDryCast) {
      return makePowerResult(def, { reason: 'protected_or_empty', tx: aim.tx, ty: aim.ty });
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

  // ---- 3) 元婴化灵 (realm >= 5)：一剑断江 · 开山裂谷 ----
  else if (powerId === 'sever_river') {
    const waterRad = realmIdx >= 7 ? 3 : 2;
    const valleyRad = realmIdx >= 7 ? 3 : 2;
    const reclaimedTiles = [];
    if (isSurface && surfaceWorld) {
      const targetHasWater = hasWaterInDisc(surfaceWorld, aim.tx, aim.ty, waterRad);
      if (targetHasWater) {
        const wRes1 = TerrainOps.reclaimWater(game, aim.tx, aim.ty, waterRad, {
          silent: true,
          protectPassCorridors: true,
          protectBridges: true,
        });
        if (wRes1?.ok) {
          terrainChanged = true;
          watersReclaimed += Number(wRes1.reclaimedCount || wRes1.changedCount || 0);
          if (Array.isArray(wRes1.changedTiles)) reclaimedTiles.push(...wRes1.changedTiles);
        }
        const ftx = Math.round(aim.tx + Math.cos(aim.angle) * 2);
        const fty = Math.round(aim.ty + Math.sin(aim.angle) * 2);
        if (hasWaterInDisc(surfaceWorld, ftx, fty, 1)) {
          const wRes2 = TerrainOps.reclaimWater(game, ftx, fty, 1, {
            silent: true,
            protectPassCorridors: true,
            protectBridges: true,
          });
          if (wRes2?.ok) {
            terrainChanged = true;
            watersReclaimed += Number(wRes2.reclaimedCount || wRes2.changedCount || 0);
            if (Array.isArray(wRes2.changedTiles)) reclaimedTiles.push(...wRes2.changedTiles);
          }
        }
      }

      if (!targetHasWater || hasBreakableRockOrWallInDisc(surfaceWorld, aim.tx, aim.ty, valleyRad)) {
        collectMountainRockDropsInDisc(surfaceWorld, aim.tx, aim.ty, valleyRad, dropsMap, rng);
        ruinWallsBroken += breakRuinWallsInDisc(game, surfaceWorld, aim.tx, aim.ty, valleyRad, dropsMap);
        if (ruinWallsBroken > 0) terrainChanged = true;
        const mRes = TerrainOps.shatterMountain(game, aim.tx, aim.ty, valleyRad, {
          silent: true,
          scorchOpenGround: !targetHasWater,
          protectPassCorridors: true,
          protectBridges: true,
          allowDestroyFarms: false,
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
      def.baseDamage + Math.max(0, realmIdx - 4) * 30,
      { knockback: 420, stunSec: def.stunDuration, color: watersReclaimed > 0 ? '#38bdf8' : '#38f9d7' },
    );
    enemiesHit = combat.hits;
    enemiesKilled = combat.kills;

    if (!terrainChanged && enemiesHit === 0 && !opts.allowDryCast) {
      return makePowerResult(def, { reason: 'no_valid_target', tx: aim.tx, ty: aim.ty });
    }

    // v3.3.0 元婴拔剑蓄势银青闪光 + 剑鸣 + 干涸河床 25% 跃出活蹦乱跳灵泉锦鲤！
    game.swordDrawFlash = Math.max(Number(game.swordDrawFlash) || 0, 0.16);
    if (!opts.silent) {
      playRealmSfx(game, 'sword_unsheath', 'sword');
    }
    if (reclaimedTiles.length > 0) {
      fishSpawned += spawnDriedRiverbedFish(game, reclaimedTiles, rng);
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

  // ---- 4) 化神天尊 (realm >= 6)：缩地成寸 ----
  else if (powerId === 'spatial_blink') {
    const landing = findSafeBlinkDestination(activeWorld, aim.px, aim.py, aim.x, aim.y, canPlayerWalkOnWater(game));
    if (!landing.ok) {
      if (!opts.silent) game.toast?.('落点受阻，无法施展缩地成寸', 'warn');
      return makePowerResult(def, { reason: landing.reason || 'blocked_landing' });
    }

    game.spawnParticles?.(p.x, p.y, '#c084fc', 18);
    p.x = landing.x;
    p.y = landing.y;
    p.invuln = Math.max(Number(p.invuln || 0), 0.65);
    blinkPos = { x: landing.x, y: landing.y, tx: landing.tx, ty: landing.ty };

    if (isSurface && surfaceWorld && hasBreakableRockOrWallInDisc(surfaceWorld, landing.tx, landing.ty, 1)) {
      collectMountainRockDropsInDisc(surfaceWorld, landing.tx, landing.ty, 1, dropsMap, rng);
      ruinWallsBroken += breakRuinWallsInDisc(game, surfaceWorld, landing.tx, landing.ty, 1, dropsMap);
      if (ruinWallsBroken > 0) terrainChanged = true;
      const mRes = TerrainOps.shatterMountain(game, landing.tx, landing.ty, 1, {
        silent: true,
        scorchOpenGround: false,
        protectPassCorridors: true,
        protectBridges: true,
        allowDestroyFarms: false,
      });
      if (mRes?.ok) {
        terrainChanged = true;
        rocksCleaved += Number(mRes.shatteredRocks || 0);
        cratersCreated += Number(mRes.changedCount || 0);
      }
    }

    const combat = applyRealmAoECombat(
      game,
      landing.x,
      landing.y,
      132,
      def.baseDamage + Math.max(0, realmIdx - 5) * 28,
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

  return makePowerResult(def, {
    ok: true,
    reason: 'ok',
    remainingCd: def.cooldown,
    qiCost,
    realmIdx,
    tx: blinkPos ? blinkPos.tx : aim.tx,
    ty: blinkPos ? blinkPos.ty : aim.ty,
    terrainChanged,
    rocksCleaved,
    ruinWallsBroken,
    cratersCreated,
    watersReclaimed,
    fishSpawned,
    swordDrawFlash: Number(game.swordDrawFlash || 0),
    enemiesHit,
    enemiesKilled,
    drops,
    blinkPos,
  });
}

// ============================================================================
//  战斗攻击联动：高境界重斩/大招自动触发劈岩、裂地、断水（严守农田/桥梁/关隘/主殿保护！）
// ============================================================================
export function onPlayerAttackWorldBreak(game, x, y, angle = 0, dmg = 0, isHeavy = false, opts = {}) {
  if (!game || !game.player) return { triggered: false, reason: 'no_player' };
  const realmIdx = getPlayerRealmIdx(game);
  if (realmIdx < MIN_REALM_FOR_ANY_POWER) return { triggered: false, reason: 'realm_too_low' };
  if ((game.activeLayer || 'surface') !== 'surface') return { triggered: false, reason: 'not_surface' };

  const world = game.worlds?.surface;
  if (!world) return { triggered: false, reason: 'no_surface_world' };

  const st = ensureRealmPowerState(game);
  if (!isHeavy && st.attackBreakCd > 0) {
    return { triggered: false, reason: 'throttled' };
  }

  const rng = typeof opts?.rng === 'function' ? opts.rng : Math.random;
  const px = Number.isFinite(Number(x)) ? Number(x) : Number(game.player.x || 0);
  const py = Number.isFinite(Number(y)) ? Number(y) : Number(game.player.y || 0);
  const ang = Number.isFinite(Number(angle)) ? Number(angle) : Number(game.player.facing || 0);

  const primaryTx = Math.floor(px / TILE_SIZE);
  const primaryTy = Math.floor(py / TILE_SIZE);
  const forwardTx = Math.floor((px + Math.cos(ang) * 28) / TILE_SIZE);
  const forwardTy = Math.floor((py + Math.sin(ang) * 28) / TILE_SIZE);

  const dropsMap = Object.create(null);
  let rocksCleaved = 0;
  let ruinWallsBroken = 0;
  let cratersCreated = 0;
  let watersReclaimed = 0;
  let fishSpawned = 0;
  let sfxKey = null;

  // 1) 元婴化灵+ (realm >= 5) 重斩触水：一剑断江！（严守桥梁与关隘保护 + 0.16s 拔剑蓄势 + 干涸河床跃出灵泉锦鲤！）
  if (realmIdx >= REALM_POWERS.sever_river.reqRealm && (isHeavy || dmg >= 85)) {
    const waterCenter = hasWaterInDisc(world, primaryTx, primaryTy, 1)
      ? { tx: primaryTx, ty: primaryTy }
      : (hasWaterInDisc(world, forwardTx, forwardTy, 1) ? { tx: forwardTx, ty: forwardTy } : null);
    if (waterCenter) {
      const wRad = isHeavy ? 2 : 1;
      const wRes = TerrainOps.reclaimWater(game, waterCenter.tx, waterCenter.ty, wRad, {
        silent: true,
        protectPassCorridors: true,
        protectBridges: true,
      });
      if (wRes?.ok) {
        watersReclaimed += Number(wRes.reclaimedCount || wRes.changedCount || 0);
        st.riversSevered += 1;
        game.swordDrawFlash = Math.max(Number(game.swordDrawFlash) || 0, 0.16);
        playRealmSfx(game, 'sword_unsheath', 'sword');
        if (Array.isArray(wRes.changedTiles) && wRes.changedTiles.length > 0) {
          fishSpawned += spawnDriedRiverbedFish(game, wRes.changedTiles, rng);
        }
        sfxKey = 'realm_sever_river';
      }
    }
  }

  // 2) 筑基+ (realm >= 3) 劈碎山岩与废墟墙；金丹+ (realm >= 4) 重斩震裂地面；化神+ (realm >= 6) 扩至半径2
  const hitRockOrWall = hasBreakableRockOrWallInDisc(world, primaryTx, primaryTy, 1)
    || hasBreakableRockOrWallInDisc(world, forwardTx, forwardTy, 1);
  const shouldScorchGround = watersReclaimed === 0
    && realmIdx >= REALM_POWERS.shatter_ground.reqRealm
    && (isHeavy || dmg >= 95);

  if (hitRockOrWall || shouldScorchGround) {
    const centerTx = hasBreakableRockOrWallInDisc(world, primaryTx, primaryTy, 1) ? primaryTx : forwardTx;
    const centerTy = hasBreakableRockOrWallInDisc(world, primaryTx, primaryTy, 1) ? primaryTy : forwardTy;
    const breakRad = (realmIdx >= REALM_POWERS.spatial_blink.reqRealm && isHeavy)
      ? 2
      : (realmIdx >= REALM_POWERS.shatter_ground.reqRealm && isHeavy && shouldScorchGround ? 2 : 1);

    collectMountainRockDropsInDisc(world, centerTx, centerTy, breakRad, dropsMap, rng);
    ruinWallsBroken += breakRuinWallsInDisc(game, world, centerTx, centerTy, breakRad, dropsMap);
    if (ruinWallsBroken > 0 && !sfxKey) sfxKey = 'realm_cleave_mountain';
    const sRes = TerrainOps.shatterMountain(game, centerTx, centerTy, breakRad, {
      silent: true,
      scorchOpenGround: shouldScorchGround,
      protectPassCorridors: true,
      protectBridges: true,
      allowDestroyFarms: false,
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

  // 化神天尊+ (realm >= 6) 重击附带威压震慑脉波（经权威 damageEnemy 结算）
  if (realmIdx >= REALM_POWERS.sovereign_aura.reqRealm && isHeavy) {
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
    fishSpawned,
    drops,
  };
}
