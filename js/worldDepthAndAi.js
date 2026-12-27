import { frontierLocations } from './frontierSites.js';
import * as SiegeView from './siegeView.js';
import { renderAtlas, placeFacilities, orbitRoutes } from './fieldAtlas.js';
import { renderOrbit, inspectProject, inspectHull } from './orbitAtlas.js';
import { getLandmarkSprite } from './landmarks.js';
import { runningWorks, waterLanding, workAt, WORKS } from './wonderWorkshop.js';
import { readout } from './wonderScene.js';
// 《灵枢纪元：万象宗门》深度世界生态 · 七大三阶圣境奇观 · 天地轨深空浑天星枢仪
// 严格遵循 Tier-0 叶子模块单向依赖契约：仅导入 config / world / coreRegistry / saveMigrator / starportIndustry
// 零 Unicode 绘文字 · 零外部作品名 · 100% 确定性防越界防 NaN · 支持单机与联机权威命令及存档无损往返

import {
  TILE_SIZE,
  ITEMS,
  BUILDINGS,
  REALMS,
  BEAST_SPECIES,
  ENEMY_TYPES,
  INITIAL_SETTLEMENTS,
  FACTIONS,
} from './config.js';
import * as World from './world.js';
import * as CoreRegistry from './coreRegistry.js';
import * as SaveMigrator from './saveMigrator.js';
import * as StarportIndustry from './starportIndustry.js';

// ============================================================================
// 0. 确定性哈希、几何与地形通行安全工具
// ============================================================================

const SAFE_RADIUS_DEFAULT_TILES = 24;
const ROMAN_TIERS = Object.freeze(['0', 'I', 'II', 'III']);

function clamp(v, lo, hi) {
  if (!Number.isFinite(v)) return lo;
  return v < lo ? lo : (v > hi ? hi : v);
}

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => (
    ch === '&' ? '&amp;'
      : ch === '<' ? '&lt;'
        : ch === '>' ? '&gt;'
          : ch === '"' ? '&quot;' : '&#39;'
  ));
}

export function hashEntityId(rawId, salt = 0) {
  const str = `${String(rawId ?? '0')}#${salt | 0}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function hashUnitFloat(rawId, salt = 0) {
  return (hashEntityId(rawId, salt) % 100000) / 100000;
}

function formatCostText(cost, itemsCatalog = ITEMS) {
  const entries = Object.entries(cost || {});
  if (!entries.length) return '无消耗';
  return entries
    .map(([k, v]) => `${itemsCatalog?.[k]?.name || ITEMS?.[k]?.name || k}x${v}`)
    .join(' · ');
}

function canAffordCost(inv, cost) {
  if (!cost) return true;
  for (const [k, need] of Object.entries(cost)) {
    const req = Math.max(0, Math.floor(Number(need) || 0));
    if (req <= 0) continue;
    const have = Math.floor(Number(inv?.[k]) || 0);
    if (have < req) return false;
  }
  return true;
}

function deductCost(inv, cost) {
  if (!inv || !cost) return;
  for (const [k, need] of Object.entries(cost)) {
    const req = Math.max(0, Math.floor(Number(need) || 0));
    if (req <= 0) continue;
    inv[k] = Math.max(0, Math.floor(Number(inv[k]) || 0) - req);
  }
}

function grantItemSafe(game, itemId, qty) {
  const n = Math.floor(Number(qty) || 0);
  if (!game || !itemId || n <= 0) return;
  if (typeof game.addItem === 'function') {
    game.addItem(itemId, n);
  } else {
    if (!game.inv || typeof game.inv !== 'object') game.inv = {};
    game.inv[itemId] = Math.max(0, Math.floor(Number(game.inv[itemId]) || 0) + n);
  }
}

function isWorldTileBlocked(world, tx, ty, flying = false, isHostile = false) {
  if (!world || !Number.isFinite(tx) || !Number.isFinite(ty)) return true;
  const ix = Math.floor(tx);
  const iy = Math.floor(ty);
  if (!world.isInfinite) {
    const w = Number(world.width) || 0;
    const h = Number(world.height) || 0;
    if (w > 0 && (ix < 1 || ix >= w - 1)) return true;
    if (h > 0 && (iy < 1 || iy >= h - 1)) return true;
  }
  const tile = typeof World.getTile === 'function'
    ? World.getTile(world, ix, iy, false)
    : world.tiles?.[iy]?.[ix];
  if (!isHostile && !flying && tile?.building?.blocksAnimals) {
    return true;
  }
  if (typeof World.isTileBlockedNoGen === 'function') {
    return World.isTileBlockedNoGen(world, ix, iy, flying, isHostile);
  }
  if (typeof World.isTileBlocked === 'function') {
    return World.isTileBlocked(world, ix, iy, flying, isHostile, false);
  }
  if (!tile) return true;
  if (!flying && tile.ground === 'water' && !tile.isBridge) return true;
  if (tile.rock || tile.resource?.solid) return true;
  if (tile.building?.solid && !tile.building.blueprint) return true;
  return false;
}

function isWorldPosPassable(world, wx, wy, flying = false, isHostile = false) {
  if (!world || !Number.isFinite(wx) || !Number.isFinite(wy)) return false;
  const pad = 7;
  const pts = [
    [wx, wy],
    [wx - pad, wy - pad],
    [wx + pad, wy - pad],
    [wx - pad, wy + pad],
    [wx + pad, wy + pad],
  ];
  for (const [px, py] of pts) {
    const tx = Math.floor(px / TILE_SIZE);
    const ty = Math.floor(py / TILE_SIZE);
    if (isWorldTileBlocked(world, tx, ty, flying, isHostile)) return false;
  }
  return true;
}

const STEER_OFFSETS = Object.freeze([
  0, 0.34, -0.34, 0.68, -0.68, 1.05, -1.05, 1.48, -1.48, 1.98, -1.98, 2.55, -2.55, Math.PI,
]);

function steerOpenDirection(world, wx, wy, desiredAngle, probeDist = 28, flying = false, isHostile = false, parity = 1) {
  const baseAng = Number.isFinite(desiredAngle) ? desiredAngle : 0;
  if (!world) return { angle: baseAng, clear: true };
  const sign = parity < 0 ? -1 : 1;
  for (let i = 0; i < STEER_OFFSETS.length; i++) {
    const cand = baseAng + STEER_OFFSETS[i] * sign;
    const midX = wx + Math.cos(cand) * (probeDist * 0.55);
    const midY = wy + Math.sin(cand) * (probeDist * 0.55);
    const tipX = wx + Math.cos(cand) * probeDist;
    const tipY = wy + Math.sin(cand) * probeDist;
    if (
      isWorldPosPassable(world, midX, midY, flying, isHostile)
      && isWorldPosPassable(world, tipX, tipY, flying, isHostile)
    ) {
      return { angle: cand, clear: true };
    }
  }
  return { angle: baseAng, clear: false };
}

function stepEntitySafe(world, ent, vx, vy, dt, flying = false, isHostile = false, moveInPlace = true) {
  const safeVx = Number.isFinite(vx) ? vx : 0;
  const safeVy = Number.isFinite(vy) ? vy : 0;
  const safeDt = clamp(Number(dt) || 0, 0, 0.25);
  ent.vx = safeVx;
  ent.vy = safeVy;
  if (Math.hypot(safeVx, safeVy) > 0.5) {
    ent.facing = Math.atan2(safeVy, safeVx);
  }
  if (!moveInPlace || !world || safeDt <= 0) {
    return { moved: false, blocked: false, dx: 0, dy: 0 };
  }
  const startX = Number.isFinite(ent.x) ? ent.x : 0;
  const startY = Number.isFinite(ent.y) ? ent.y : 0;
  const stepX = clamp(safeVx * safeDt, -TILE_SIZE * 0.75, TILE_SIZE * 0.75);
  const stepY = clamp(safeVy * safeDt, -TILE_SIZE * 0.75, TILE_SIZE * 0.75);
  let nextX = startX;
  let nextY = startY;
  let blocked = false;

  if (Math.abs(stepX) > 1e-4) {
    if (isWorldPosPassable(world, startX + stepX, startY, flying, isHostile)) {
      nextX = startX + stepX;
    } else {
      blocked = true;
      ent.vx = 0;
    }
  }
  if (Math.abs(stepY) > 1e-4) {
    if (isWorldPosPassable(world, nextX, startY + stepY, flying, isHostile)) {
      nextY = startY + stepY;
    } else {
      blocked = true;
      ent.vy = 0;
    }
  }

  if (!world.isInfinite) {
    const maxPxW = Math.max(TILE_SIZE * 2, ((Number(world.width) || 88) - 1.2) * TILE_SIZE);
    const maxPxH = Math.max(TILE_SIZE * 2, ((Number(world.height) || 88) - 1.2) * TILE_SIZE);
    nextX = clamp(nextX, TILE_SIZE * 1.2, maxPxW);
    nextY = clamp(nextY, TILE_SIZE * 1.2, maxPxH);
  }

  ent.x = nextX;
  ent.y = nextY;
  const dx = nextX - startX;
  const dy = nextY - startY;
  return { moved: Math.hypot(dx, dy) > 0.05, blocked, dx, dy };
}

function getCompass16Text(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || Math.hypot(dx, dy) < TILE_SIZE * 2.5) {
    return '近在咫尺';
  }
  const dirs = [
    '正东', '东南偏东', '东南', '东南偏南',
    '正南', '西南偏南', '西南', '西南偏西',
    '正西', '西北偏西', '西北', '西北偏北',
    '正北', '东北偏北', '东北', '东北偏东',
  ];
  const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  const idx = Math.floor(((deg + 11.25) % 360) / 22.5) % 16;
  const distTiles = Math.max(1, Math.round(Math.hypot(dx, dy) / TILE_SIZE));
  return `${dirs[idx]} · 约 ${distTiles} 格`;
}

// ============================================================================
// 1. 七大三阶奇观圣境定义表（严格对齐 landmarks.js 全部 7 个 ID）
// ============================================================================

export const WONDER_SANCTUARIES = Object.freeze({
  peach_tree: Object.freeze({
    id: 'peach_tree',
    name: '千年灵桃古树',
    sanctuaryTitle: '蟠桃灵根圣境',
    biomeLabel: '灵竹青原',
    pref: Object.freeze([-9, -9]),
    color: '#f9a8d4',
    accent: '#fde68a',
    tiers: Object.freeze([
      Object.freeze({
        tier: 1,
        title: '初阶·灵木培元阵',
        cost: Object.freeze({ wood: 24, spirit_stone: 6, rice: 8 }),
        passiveDesc: '全宗灵田生长 +15% · 门人心情 +4 · 激活灵脉传送阵枢',
      }),
      Object.freeze({
        tier: 2,
        title: '二阶·瑶池引泉阵',
        cost: Object.freeze({ wood: 45, spirit_stone: 16, lingzhi: 8 }),
        passiveDesc: '全宗灵田生长 +25% · 门人心情 +7 · 灵脉传送零损耗',
      }),
      Object.freeze({
        tier: 3,
        title: '三阶·蟠桃造化圣境',
        cost: Object.freeze({ wood: 70, spirit_stone: 32, peach_fruit: 4 }),
        passiveDesc: '全宗灵田生长 +35% · 门人心情 +10 · 蟠桃盛会赐双份仙果',
      }),
    ]),
    passive: Object.freeze({
      cropGrowthBonus: Object.freeze([0, 0.15, 0.25, 0.35]),
      colonistMoodBonus: Object.freeze([0, 4, 7, 10]),
    }),
    rite: Object.freeze({
      id: 'peach_feast',
      name: '蟠桃盛会',
      cooldownSec: 180,
      durationSec: 240,
      desc: '凝结【蟠桃延寿露】并瞬间治愈全宗门人伤势与道心，开启 240 秒全宗修炼灵韵 +45% 光环！',
    }),
  }),

  sword_tomb: Object.freeze({
    id: 'sword_tomb',
    name: '上古青铜剑冢',
    sanctuaryTitle: '万剑归宗古坛',
    biomeLabel: '西岭玄山',
    pref: Object.freeze([-16, 8]),
    color: '#67e8f9',
    accent: '#facc15',
    tiers: Object.freeze([
      Object.freeze({
        tier: 1,
        title: '初阶·拭剑鸣锋坛',
        cost: Object.freeze({ iron: 16, spirit_stone: 8, copper: 10 }),
        passiveDesc: '掌门与全宗兵刃威力 +10% · 激活灵脉传送阵枢',
      }),
      Object.freeze({
        tier: 2,
        title: '二阶·青铜剑意阵',
        cost: Object.freeze({ iron: 32, spirit_stone: 18, copper: 20 }),
        passiveDesc: '掌门与全宗兵刃威力 +18% · 剑魄上限解锁至 +2 层',
      }),
      Object.freeze({
        tier: 3,
        title: '三阶·万剑归宗圣坛',
        cost: Object.freeze({ iron: 54, spirit_stone: 34, alloy_plate: 6 }),
        passiveDesc: '掌门与全宗兵刃威力 +28% · 剑魄上限解锁至 +3 层',
      }),
    ]),
    passive: Object.freeze({
      weaponDamageBonus: Object.freeze([0, 0.10, 0.18, 0.28]),
    }),
    rite: Object.freeze({
      id: 'sword_soul_temper',
      name: '剑魄淬锋',
      cooldownSec: 180,
      durationSec: 0,
      desc: '永久淬炼当前主武器（剑魄铭刻 +1 层，最高 +3 层，每层增伤 +12% 与暴击 +5%），并在古坛周遭凝结剑意灵晶！',
    }),
  }),

  jade_pavilion: Object.freeze({
    id: 'jade_pavilion',
    name: '碧玉灵泉仙亭',
    sanctuaryTitle: '沧溟引泉水枢',
    biomeLabel: '灵泉河畔',
    pref: Object.freeze([8, 9]),
    color: '#5eead4',
    accent: '#bae6fd',
    tiers: Object.freeze([
      Object.freeze({
        tier: 1,
        title: '初阶·碧水聚灵渠',
        cost: Object.freeze({ stone: 26, spirit_stone: 8, wood: 16 }),
        passiveDesc: '灵气上限 +20% · 回灵 +1.5/秒 · 激活灵脉传送阵枢',
      }),
      Object.freeze({
        tier: 2,
        title: '二阶·重檐玉露台',
        cost: Object.freeze({ stone: 48, spirit_stone: 18, icelotus: 4 }),
        passiveDesc: '灵气上限 +35% · 回灵 +3.0/秒 · 灵泉甘霖滋养农田',
      }),
      Object.freeze({
        tier: 3,
        title: '三阶·沧溟灵泉仙枢',
        cost: Object.freeze({ stone: 72, spirit_stone: 34, icelotus: 8 }),
        passiveDesc: '灵气上限 +50% · 回灵 +4.5/秒 · 甘霖秘仪额外馈赠悟道科研',
      }),
    ]),
    passive: Object.freeze({
      maxQiBonus: Object.freeze([0, 0.20, 0.35, 0.50]),
      qiRegenBonus: Object.freeze([0, 1.5, 3.0, 4.5]),
    }),
    rite: Object.freeze({
      id: 'spirit_rain',
      name: '甘霖普降',
      cooldownSec: 180,
      durationSec: 180,
      desc: '唤来灵泉甘霖瞬间浇灌全宗所有灵田，并开启 180 秒全宗悟道科研速度 +40% 加持！',
    }),
  }),

  rail_overpass: Object.freeze({
    id: 'rail_overpass',
    name: '旧世高铁残桥',
    sanctuaryTitle: '旧世磁浮天工站',
    biomeLabel: '旧世废墟',
    pref: Object.freeze([19, -9]),
    color: '#38f9d7',
    accent: '#38bdf8',
    tiers: Object.freeze([
      Object.freeze({
        tier: 1,
        title: '初阶·接触网复电段',
        cost: Object.freeze({ scrap: 18, copper: 14, iron: 12 }),
        passiveDesc: '宗门电网 +25 kW 清洁电力 · 天工产线速度 +12% · 激活灵脉传送阵枢',
      }),
      Object.freeze({
        tier: 2,
        title: '二阶·磁浮导轨站台',
        cost: Object.freeze({ scrap: 32, copper: 26, chip: 6 }),
        passiveDesc: '宗门电网 +52 kW 清洁电力 · 天工产线速度 +20%',
      }),
      Object.freeze({
        tier: 3,
        title: '三阶·超导天工枢纽',
        cost: Object.freeze({ scrap: 48, copper: 38, chip: 14, battery: 6 }),
        passiveDesc: '宗门电网 +85 kW 清洁电力 · 天工产线速度 +30%',
      }),
    ]),
    passive: Object.freeze({
      cleanPowerKw: Object.freeze([0, 25, 52, 85]),
      machineSpeedBonus: Object.freeze([0, 0.12, 0.20, 0.30]),
    }),
    rite: Object.freeze({
      id: 'maglev_supply_train',
      name: '超导列车补给',
      cooldownSec: 180,
      durationSec: 0,
      desc: '调度无人磁浮货运专列进站卸货，直接交付【符篆芯片】、【聚灵电池】与【星辰合金板】战略物资！',
    }),
  }),

  frost_monolith: Object.freeze({
    id: 'frost_monolith',
    name: '昆仑寒玉冰晶柱',
    sanctuaryTitle: '玄冥镇煞冰枢',
    biomeLabel: '北境冻原',
    pref: Object.freeze([-6, -21]),
    color: '#a5f3fc',
    accent: '#38bdf8',
    tiers: Object.freeze([
      Object.freeze({
        tier: 1,
        title: '初阶·太阴凝霜盘',
        cost: Object.freeze({ stone: 24, spirit_stone: 8, iron: 10 }),
        passiveDesc: '宗门城防建筑耐久与阵盾 +18% · 全宗盛夏酷暑免疫 · 激活灵脉传送阵枢',
      }),
      Object.freeze({
        tier: 2,
        title: '二阶·寒玉护城棱',
        cost: Object.freeze({ stone: 46, spirit_stone: 18, icelotus: 5 }),
        passiveDesc: '宗门城防建筑耐久与阵盾 +30% · 全宗盛夏酷暑免疫',
      }),
      Object.freeze({
        tier: 3,
        title: '三阶·玄冥镇煞圣柱',
        cost: Object.freeze({ stone: 68, spirit_stone: 36, icelotus: 10, alloy_plate: 4 }),
        passiveDesc: '宗门城防建筑耐久与阵盾 +45% · 全宗盛夏酷暑免疫',
      }),
    ]),
    passive: Object.freeze({
      defenseHpShieldBonus: Object.freeze([0, 0.18, 0.30, 0.45]),
      heatwaveProtectTier: 1,
    }),
    rite: Object.freeze({
      id: 'frost_aegis_domain',
      name: '玄冥冰封界',
      cooldownSec: 180,
      durationSec: 120,
      desc: '赋予 120 秒【寒玉护体】减伤冰障并修补护山大阵阵盾，同时凝结珍稀【寒冰莲】与纯化灵石！',
    }),
  }),

  volcano_forge: Object.freeze({
    id: 'volcano_forge',
    name: '赤炎太极炼炉遗迹',
    sanctuaryTitle: '地火神兵母炉',
    biomeLabel: '西岭玄山',
    pref: Object.freeze([-22, -4]),
    color: '#fb923c',
    accent: '#fde047',
    tiers: Object.freeze([
      Object.freeze({
        tier: 1,
        title: '初阶·引火鼓风道',
        cost: Object.freeze({ stone: 24, iron: 14, coal: 12 }),
        passiveDesc: '冶炼与锻造效率 +20% · 全宗寒冬严寒暖意庇护 · 激活灵脉传送阵枢',
      }),
      Object.freeze({
        tier: 2,
        title: '二阶·太极分金鼎',
        cost: Object.freeze({ stone: 44, iron: 28, copper: 18, spirit_stone: 12 }),
        passiveDesc: '冶炼与锻造效率 +35% · 全宗寒冬严寒冻伤免疫',
      }),
      Object.freeze({
        tier: 3,
        title: '三阶·地火神兵母炉',
        cost: Object.freeze({ iron: 48, alloy_plate: 8, spirit_stone: 28, chip: 6 }),
        passiveDesc: '冶炼与锻造效率 +50% · 地火开炉可晋升仙品或洪荒神兵词条',
      }),
    ]),
    passive: Object.freeze({
      smeltForgeSpeedBonus: Object.freeze([0, 0.20, 0.35, 0.50]),
      winterWarmthTier: 1,
    }),
    rite: Object.freeze({
      id: 'earthfire_batch_smelt',
      name: '地火开炉',
      cooldownSec: 180,
      durationSec: 0,
      desc: '瞬时将行囊原矿批量提纯为高纯度精铁/赤铜/纯灵石，并必得一枚【灵品/仙品神兵重铸令】（自动强化主武器词条）！',
    }),
  }),

  abyss_stele: Object.freeze({
    id: 'abyss_stele',
    name: '幽冥古神石碑',
    sanctuaryTitle: '太虚镇魔星碑',
    biomeLabel: '幽冥咒土',
    pref: Object.freeze([6, 22]),
    color: '#c084fc',
    accent: '#f43f5e',
    tiers: Object.freeze([
      Object.freeze({
        tier: 1,
        title: '初阶·镇魂封魔锁',
        cost: Object.freeze({ stone: 28, spirit_stone: 10, iron: 12 }),
        passiveDesc: '实战杀敌修为获取 +15% · 首领战利品品质 +10% · 激活灵脉传送阵枢',
      }),
      Object.freeze({
        tier: 2,
        title: '二阶·太虚观星篆',
        cost: Object.freeze({ stone: 50, spirit_stone: 22, copper: 18 }),
        passiveDesc: '实战杀敌修为获取 +26% · 首领战利品品质 +22%',
      }),
      Object.freeze({
        tier: 3,
        title: '三阶·诸天镇魔星碑',
        cost: Object.freeze({ alloy_plate: 8, spirit_stone: 40, realm_core: 1 }),
        passiveDesc: '实战杀敌修为获取 +38% · 首领战利品品质 +35%',
      }),
    ]),
    passive: Object.freeze({
      combatCultBonus: Object.freeze([0, 0.15, 0.26, 0.38]),
      bossDropQualityBonus: Object.freeze([0, 0.10, 0.22, 0.35]),
    }),
    rite: Object.freeze({
      id: 'ancient_god_trial',
      name: '古神试炼',
      cooldownSec: 180,
      durationSec: 0,
      desc: '于安全距离召唤精英【太虚镇碑古神战灵】问剑试炼，将其击败必掉【秘境阵芯】、【首领魂核】与丰厚实战修为！',
    }),
  }),
});

export const WONDER_ORDER = Object.freeze([
  'peach_tree',
  'sword_tomb',
  'jade_pavilion',
  'rail_overpass',
  'frost_monolith',
  'volcano_forge',
  'abyss_stele',
]);

// ============================================================================
// 2. 状态初始化与被动增益汇总
// ============================================================================

export function ensureWorldDepthState(game) {
  if (!game || typeof game !== 'object') return null;
  if (!game.worldDepth || typeof game.worldDepth !== 'object') {
    game.worldDepth = {
      v: 1,
      tiers: {},
      riteCooldowns: {},
      activeRites: {},
      weaponSwordSouls: {},
      reforgeTokens: 0,
      totalRitesCast: 0,
      activeTrials: [],
      recentSlamCraters: [],
      compassTarget: null,
      _cropTickAcc: 0,
      _trialSeq: 1,
    };
  }
  const st = game.worldDepth;
  if (!st.tiers || typeof st.tiers !== 'object') st.tiers = {};
  if (!st.riteCooldowns || typeof st.riteCooldowns !== 'object') st.riteCooldowns = {};
  if (!st.activeRites || typeof st.activeRites !== 'object') st.activeRites = {};
  if (!st.weaponSwordSouls || typeof st.weaponSwordSouls !== 'object') st.weaponSwordSouls = {};
  if (!Array.isArray(st.activeTrials)) st.activeTrials = [];
  if (!Array.isArray(st.recentSlamCraters)) st.recentSlamCraters = [];
  if (!Number.isFinite(st.reforgeTokens) || st.reforgeTokens < 0) st.reforgeTokens = 0;
  if (!Number.isFinite(st.totalRitesCast) || st.totalRitesCast < 0) st.totalRitesCast = 0;
  if (!Number.isFinite(st._cropTickAcc)) st._cropTickAcc = 0;
  if (!Number.isFinite(st._trialSeq) || st._trialSeq < 1) st._trialSeq = 1;

  for (const id of WONDER_ORDER) {
    const rawTier = Math.floor(Number(st.tiers[id]) || 0);
    st.tiers[id] = clamp(rawTier, 0, 3);
    const cd = Number(st.riteCooldowns[id]) || 0;
    st.riteCooldowns[id] = cd > 0 ? cd : 0;
    const act = Number(st.activeRites[id]) || 0;
    st.activeRites[id] = act > 0 ? act : 0;
  }
  return st;
}

export function getWonderPassiveModifiers(game) {
  const st = ensureWorldDepthState(game);
  if (!st) {
    return {
      restoredCount: 0,
      cropGrowthBonus: 0,
      cropGrowthMult: 1,
      colonistMoodBonus: 0,
      weaponDamageBonus: 0,
      weaponDamageMult: 1,
      swordSoulStacks: 0,
      swordSoulCritBonus: 0,
      maxQiBonus: 0,
      maxQiMult: 1,
      qiRegenBonus: 0,
      cleanPowerKw: 0,
      machineSpeedBonus: 0,
      machineSpeedMult: 1,
      defenseHpShieldBonus: 0,
      defenseHpShieldMult: 1,
      summerHeatwaveProtected: false,
      smeltForgeSpeedBonus: 0,
      smeltForgeSpeedMult: 1,
      winterColdSnapProtected: false,
      combatCultBonus: 0,
      combatCultMult: 1,
      bossDropQualityBonus: 0,
      cultAuraBonus: 0,
      researchSpeedBonus: 0,
      frostBarrierReduction: 0,
    };
  }

  const tPeach = st.tiers.peach_tree || 0;
  const tSword = st.tiers.sword_tomb || 0;
  const tJade = st.tiers.jade_pavilion || 0;
  const tRail = st.tiers.rail_overpass || 0;
  const tFrost = st.tiers.frost_monolith || 0;
  const tForge = st.tiers.volcano_forge || 0;
  const tAbyss = st.tiers.abyss_stele || 0;

  let restoredCount = 0;
  for (const id of WONDER_ORDER) {
    if ((st.tiers[id] || 0) >= 1) restoredCount += 1;
  }

  const wid = game?.player?.weapon || 'default_weapon';
  const swordSoulStacks = clamp(Math.floor(Number(st.weaponSwordSouls?.[wid]) || 0), 0, 3);
  const works = runningWorks(game);
  const swordBaseBonus = (WONDER_SANCTUARIES.sword_tomb.passive.weaponDamageBonus[tSword] || 0) + works.damage;
  const weaponDamageBonus = Number((swordBaseBonus + swordSoulStacks * 0.12).toFixed(4));
  const swordSoulCritBonus = Number((swordSoulStacks * 0.05).toFixed(4));

  const cropGrowthBonus = (WONDER_SANCTUARIES.peach_tree.passive.cropGrowthBonus[tPeach] || 0) + works.crops;
  const colonistMoodBonus = (WONDER_SANCTUARIES.peach_tree.passive.colonistMoodBonus[tPeach] || 0) + works.mood;
  const maxQiBonus = (WONDER_SANCTUARIES.jade_pavilion.passive.maxQiBonus[tJade] || 0) + works.capacity;
  const qiRegenBonus = (WONDER_SANCTUARIES.jade_pavilion.passive.qiRegenBonus[tJade] || 0) + works.qi;
  const cleanPowerKw = (WONDER_SANCTUARIES.rail_overpass.passive.cleanPowerKw[tRail] || 0) + works.power;
  const machineSpeedBonus = (WONDER_SANCTUARIES.rail_overpass.passive.machineSpeedBonus[tRail] || 0) + works.machine;
  const defenseHpShieldBonus = WONDER_SANCTUARIES.frost_monolith.passive.defenseHpShieldBonus[tFrost] || 0;
  const smeltForgeSpeedBonus = (WONDER_SANCTUARIES.volcano_forge.passive.smeltForgeSpeedBonus[tForge] || 0) + works.smelt;
  const combatCultBonus = WONDER_SANCTUARIES.abyss_stele.passive.combatCultBonus[tAbyss] || 0;
  const bossDropQualityBonus = WONDER_SANCTUARIES.abyss_stele.passive.bossDropQualityBonus[tAbyss] || 0;

  const cultAuraBonus = (st.activeRites.peach_tree || 0) > 0 ? 0.45 : 0;
  const researchSpeedBonus = (st.activeRites.jade_pavilion || 0) > 0 ? 0.40 : 0;
  const frostBarrierReduction = (st.activeRites.frost_monolith || 0) > 0 ? 0.28 : 0;

  return {
    restoredCount,
    cropGrowthBonus,
    cropGrowthMult: 1 + cropGrowthBonus,
    colonistMoodBonus,
    weaponDamageBonus,
    weaponDamageMult: 1 + weaponDamageBonus,
    swordSoulStacks,
    swordSoulCritBonus,
    maxQiBonus,
    maxQiMult: 1 + maxQiBonus,
    qiRegenBonus,
    cleanPowerKw,
    machineSpeedBonus,
    machineSpeedMult: 1 + machineSpeedBonus,
    defenseHpShieldBonus,
    defenseHpShieldMult: 1 + defenseHpShieldBonus,
    summerHeatwaveProtected: tFrost >= 1,
    smeltForgeSpeedBonus,
    smeltForgeSpeedMult: 1 + smeltForgeSpeedBonus,
    winterColdSnapProtected: tForge >= 1,
    combatCultBonus,
    combatCultMult: 1 + combatCultBonus,
    bossDropQualityBonus,
    cultAuraBonus,
    researchSpeedBonus,
    frostBarrierReduction,
  };
}

// ============================================================================
// 3. 生态化野生灵兽 AI & 战术野区妖魔 AI + 像素级地面预警渲染
// ============================================================================

export const HERD_GRAZING_SPECIES = Object.freeze([
  'spirit_stag',
  'spirit_sheep',
  'spirit_chicken',
  'spirit_cow',
  'spirit_goat',
  'spirit_duck',
  'wild_rabbit',
]);
const HERD_GRAZING_SET = new Set(HERD_GRAZING_SPECIES);

export const TERRITORIAL_CHARGE_SPECIES = Object.freeze([
  'wild_boar',
  'armored_ox',
  'thunder_tiger',
  'xuanwu',
]);
const TERRITORIAL_CHARGE_SET = new Set(TERRITORIAL_CHARGE_SPECIES);

function findBeastThreatsAndMates(game, beast) {
  const player = game?.player || null;
  const beasts = Array.isArray(game?.beasts) ? game.beasts : [];
  const enemies = typeof game?.getCurrentEnemies === 'function'
    ? (game.getCurrentEnemies() || [])
    : (Array.isArray(game?.enemies?.[game?.activeLayer || 'surface'])
      ? game.enemies[game.activeLayer || 'surface']
      : []);

  let nearestMate = null;
  let nearestMateDist = Infinity;
  let herdSumX = 0;
  let herdSumY = 0;
  let herdCount = 0;
  let mateAttackedThreat = null;

  for (let i = 0; i < beasts.length; i++) {
    const other = beasts[i];
    if (!other || other === beast || other.dead || other.hp <= 0 || other.tamed) continue;
    const d = Math.hypot((other.x || 0) - beast.x, (other.y || 0) - beast.y);
    if (d <= 220 && other.speciesId === beast.speciesId) {
      herdSumX += other.x;
      herdSumY += other.y;
      herdCount += 1;
      if (d < nearestMateDist) {
        nearestMateDist = d;
        nearestMate = other;
      }
    }
    if (d <= 210 && (other.speciesId === beast.speciesId || other.isJuvenile || other.ageStage === 'juvenile')) {
      const hurtRecently = (other.hitFlash || 0) > 0 || (other.enragedTimer || 0) > 0 || Boolean(other.hostileRevenge);
      if (hurtRecently && player && Number.isFinite(player.x) && Number.isFinite(player.y)) {
        if (Math.hypot(player.x - other.x, player.y - other.y) <= 280) {
          mateAttackedThreat = player;
        }
      }
    }
  }

  let nearestThreat = null;
  let nearestThreatDist = Infinity;
  if (player && (player.hp ?? 1) > 0 && Number.isFinite(player.x) && Number.isFinite(player.y)) {
    const dp = Math.hypot(player.x - beast.x, player.y - beast.y);
    const stealthMult = player.stealth ? 0.44 : 1.0;
    if (dp <= 230 * stealthMult) {
      nearestThreat = player;
      nearestThreatDist = dp;
    }
  }

  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (!en || en.hp <= 0 || !Number.isFinite(en.x) || !Number.isFinite(en.y)) continue;
    const de = Math.hypot(en.x - beast.x, en.y - beast.y);
    if (de < nearestThreatDist && de <= 210) {
      nearestThreat = en;
      nearestThreatDist = de;
    }
  }

  // 食肉猛兽靠近食草兽群时同样构成生态捕食惊吓源
  if (!TERRITORIAL_CHARGE_SET.has(beast.speciesId)) {
    for (let i = 0; i < beasts.length; i++) {
      const pred = beasts[i];
      if (!pred || pred === beast || pred.dead || pred.hp <= 0 || pred.tamed) continue;
      if (pred.speciesId !== 'thunder_tiger') continue;
      const dp = Math.hypot(pred.x - beast.x, pred.y - beast.y);
      if (dp < nearestThreatDist && dp <= 190) {
        nearestThreat = pred;
        nearestThreatDist = dp;
      }
    }
  }

  return {
    nearestMate,
    nearestMateDist,
    herdCentroid: herdCount > 0 ? { x: herdSumX / herdCount, y: herdSumY / herdCount, count: herdCount } : null,
    mateAttackedThreat,
    nearestThreat,
    nearestThreatDist,
  };
}

/**
 * 野生灵兽生态行为更新（表世界 / 矿洞层未驯服灵兽）
 * · 群居食草兽（灵鹿/绵羊/家鸡/奶牛等）：自然低头啃草停顿 + 向 220px 内同族柔聚，告别机械折返平移
 * · 警觉定身与绕障奔逃：玩家或掠食者踏入 170px 先触发 0.45s [警] 凝视定身，再以 1.42x 极速沿可通行开阔地形奔逃
 * · 领地与护犊蛮角冲撞（野猪/蛮牛/白虎/玄武）：踏入 125px 或攻击附近同族/幼崽触发 0.65s 刨地红线预警 + 0.55s 直线蛮冲
 */
export function updateWildBeastEcology(game, beast, dt, opts = {}) {
  const idleOut = { handledMove: false, vx: 0, vy: 0, state: 'none', stateLabel: '', badge: '', telegraph: null };
  if (!game || !beast || beast.tamed || beast.dead || (beast.hp ?? 1) <= 0) {
    if (beast) beast._ecoBadge = '';
    return idleOut;
  }
  const layer = game.activeLayer || 'surface';
  if (layer !== 'surface' && layer !== 'cavern') {
    beast._ecoBadge = '';
    return idleOut;
  }
  if (beast.knockedOut || (beast.eatTimer || 0) > 0) {
    beast._ecoState = beast.knockedOut ? 'ko' : 'eating';
    beast._ecoBadge = '';
    beast._chargeTarget = null;
    return idleOut;
  }

  const safeDt = clamp(Number(dt) || 0, 0, 0.25);
  const world = opts.world || game.getCurrentWorld?.() || game.worlds?.[layer] || null;
  const moveInPlace = opts.moveInPlace !== false;
  const sp = BEAST_SPECIES?.[beast.speciesId] || {};
  const flying = Boolean(sp.flying);
  const baseSpeed = Math.max(42, Number(beast.speed) || Number(sp.speed) || 90);
  const parity = (hashEntityId(beast.id || beast.speciesId, 11) & 1) === 0 ? 1 : -1;

  if (!Number.isFinite(beast.x)) beast.x = (world?.spawnX || 44) * TILE_SIZE + 16;
  if (!Number.isFinite(beast.y)) beast.y = (world?.spawnY || 44) * TILE_SIZE + 16;
  if (!Number.isFinite(beast.homeX)) beast.homeX = beast.x;
  if (!Number.isFinite(beast.homeY)) beast.homeY = beast.y;

  beast._chargeCd = Math.max(0, (Number(beast._chargeCd) || 0) - safeDt);
  beast._alertRearmCd = Math.max(0, (Number(beast._alertRearmCd) || 0) - safeDt);

  const isTerritorial = TERRITORIAL_CHARGE_SET.has(beast.speciesId);
  const isHerdGrazer = HERD_GRAZING_SET.has(beast.speciesId) || beast.tameMode === 'peaceful' || !isTerritorial;
  const ctx = findBeastThreatsAndMates(game, beast);

  // -------------------------------------------------------------------------
  // A. 领地猛兽 & 护犊冲撞（0.65s 刨地预警 -> 0.55s 高速决死冲撞）
  // -------------------------------------------------------------------------
  if (isTerritorial) {
    if (beast._ecoState === 'charge_windup') {
      beast._ecoWindupTimer = Math.max(0, (Number(beast._ecoWindupTimer) || 0) - safeDt);
      beast._ecoBadge = '怒';
      beast._ecoBobOffset = Math.sin((beast._ecoWindupTimer || 0) * 32) * 1.6;
      const tgt = beast._chargeTarget || { x: beast.x + 80, y: beast.y };
      if ((beast._ecoWindupTimer || 0) > 0.42 && ctx.nearestThreat) {
        beast._chargeTarget = { x: ctx.nearestThreat.x, y: ctx.nearestThreat.y };
      }
      const ang = Math.atan2(tgt.y - beast.y, tgt.x - beast.x);
      beast.facing = Number.isFinite(ang) ? ang : 0;
      beast.vx = 0;
      beast.vy = 0;
      if (safeDt > 0 && ((hashEntityId(beast.id, Math.floor((beast._ecoWindupTimer || 0) * 20)) % 3) === 0)) {
        game.spawnParticles?.(beast.x, beast.y + 8, '#d6d3d1', 1);
      }
      const tg = {
        kind: 'charge_line',
        x1: beast.x,
        y1: beast.y,
        x2: beast.x + Math.cos(beast.facing) * 145,
        y2: beast.y + Math.sin(beast.facing) * 145,
        timer: beast._ecoWindupTimer,
        maxTimer: 0.65,
        color: '#ef4444',
        label: '猛兽冲撞',
      };
      if (beast._ecoWindupTimer <= 0) {
        beast._ecoState = 'charging';
        beast._ecoChargeTimer = 0.55;
        beast._chargeDirX = Math.cos(beast.facing);
        beast._chargeDirY = Math.sin(beast.facing);
        beast._chargeHitSettled = false;
        beast._chargeCd = 4.5;
        game.spawnFloat?.(beast.x, beast.y - 20, '蛮角冲撞!', '#ef4444');
      }
      return {
        handledMove: true,
        vx: 0,
        vy: 0,
        state: 'charge_windup',
        stateLabel: '刨地蓄势',
        badge: '怒',
        telegraph: tg,
      };
    }

    if (beast._ecoState === 'charging') {
      beast._ecoChargeTimer = Math.max(0, (Number(beast._ecoChargeTimer) || 0) - safeDt);
      beast._ecoBadge = '怒';
      beast._ecoBobOffset = 0;
      const chargeSpeed = Math.max(178, baseSpeed * 2.35);
      const dirX = Number.isFinite(beast._chargeDirX) ? beast._chargeDirX : 1;
      const dirY = Number.isFinite(beast._chargeDirY) ? beast._chargeDirY : 0;
      const vx = dirX * chargeSpeed;
      const vy = dirY * chargeSpeed;
      const stepRes = stepEntitySafe(world, beast, vx, vy, safeDt, flying, false, moveInPlace);

      // 命中玩家或威胁目标判定
      const p = game.player;
      if (!beast._chargeHitSettled && p && (p.hp ?? 0) > 0 && Number.isFinite(p.x) && Number.isFinite(p.y)) {
        const dp = Math.hypot(p.x - beast.x, p.y - beast.y);
        if (dp <= 30 && (p.invuln || 0) <= 0) {
          beast._chargeHitSettled = true;
          const rawDmg = Math.max(10, Math.round((Number(beast.dmg) || Number(sp.dmg) || 20) * 0.95));
          p.hp = Math.max(1, p.hp - rawDmg);
          p.invuln = Math.max(p.invuln || 0, 0.45);
          game.addScreenShake?.(4.5);
          game.spawnParticles?.(p.x, p.y, '#ef4444', 8);
          game.spawnFloat?.(p.x, p.y - 22, `冲撞 -${rawDmg}`, '#ef4444');
        }
      }

      if (stepRes.blocked || beast._ecoChargeTimer <= 0) {
        beast._ecoState = 'graze';
        beast._ecoGrazeTimer = 1.25;
        beast._ecoBadge = '';
        beast._chargeTarget = null;
        if (stepRes.blocked) {
          game.spawnParticles?.(beast.x, beast.y, '#a8a29e', 5);
        }
      }
      return {
        handledMove: true,
        vx: beast.vx,
        vy: beast.vy,
        state: 'charging',
        stateLabel: '直线蛮冲',
        badge: beast._ecoBadge,
        telegraph: null,
      };
    }

    // 检查是否触发领地侵犯（125px 内）或护犊/同族受击反击
    const selfProvoked = (beast.hitFlash || 0) > 0 || (beast.enragedTimer || 0) > 0;
    const guardThreat = ctx.mateAttackedThreat
      || (selfProvoked && game.player ? game.player : null)
      || (!beast.inPasture && ctx.nearestThreat && ctx.nearestThreatDist <= 125 ? ctx.nearestThreat : null);

    if (guardThreat && beast._chargeCd <= 0 && (beast.torpor || 0) < (beast.maxTorpor || 100) * 0.72) {
      const ang = Math.atan2(guardThreat.y - beast.y, guardThreat.x - beast.x);
      beast._ecoState = 'charge_windup';
      beast._ecoWindupTimer = 0.65;
      beast._ecoBadge = '怒';
      beast.facing = Number.isFinite(ang) ? ang : 0;
      beast._chargeTarget = {
        x: beast.x + Math.cos(beast.facing) * 145,
        y: beast.y + Math.sin(beast.facing) * 145,
      };
      beast.vx = 0;
      beast.vy = 0;
      game.spawnFloat?.(beast.x, beast.y - 20, ctx.mateAttackedThreat ? '护群震怒!' : '领地警戒!', '#f97316');
      return {
        handledMove: true,
        vx: 0,
        vy: 0,
        state: 'charge_windup',
        stateLabel: '刨地蓄势',
        badge: '怒',
        telegraph: {
          kind: 'charge_line',
          x1: beast.x,
          y1: beast.y,
          x2: beast._chargeTarget.x,
          y2: beast._chargeTarget.y,
          timer: 0.65,
          maxTimer: 0.65,
          color: '#ef4444',
          label: '猛兽冲撞',
        },
      };
    }
  }

  // -------------------------------------------------------------------------
  // B. 受惊机敏警觉 (0.45s [警] 凝滞) -> 1.42x 极速沿无阻挡开阔地形奔逃
  // -------------------------------------------------------------------------
  const alertRadius = beast.inPasture ? 76 : 170;
  if (!isTerritorial && beast._ecoState === 'alert') {
    beast._ecoAlertTimer = Math.max(0, (Number(beast._ecoAlertTimer) || 0) - safeDt);
    beast._ecoBadge = '警';
    beast._ecoBobOffset = -2;
    beast.vx = 0;
    beast.vy = 0;
    if (ctx.nearestThreat) {
      beast._ecoThreatX = ctx.nearestThreat.x;
      beast._ecoThreatY = ctx.nearestThreat.y;
      beast.facing = Math.atan2(ctx.nearestThreat.y - beast.y, ctx.nearestThreat.x - beast.x);
    }
    if (beast._ecoAlertTimer <= 0 || (ctx.nearestThreatDist <= 68)) {
      beast._ecoState = 'flee';
      beast._ecoFleeTimer = 2.35;
      beast._ecoBadge = '惊';
      beast.fleeTimer = Math.max(beast.fleeTimer || 0, 2.35);
      beast._fleeFromX = Number.isFinite(beast._ecoThreatX) ? beast._ecoThreatX : (game.player?.x ?? beast.x);
      beast._fleeFromY = Number.isFinite(beast._ecoThreatY) ? beast._ecoThreatY : (game.player?.y ?? beast.y);
    }
    return {
      handledMove: true,
      vx: 0,
      vy: 0,
      state: 'alert',
      stateLabel: '竖耳警觉',
      badge: '警',
      telegraph: null,
    };
  }

  if (beast._ecoState === 'flee' || (!isTerritorial && (beast.fleeTimer || 0) > 0)) {
    beast._ecoState = 'flee';
    beast._ecoFleeTimer = Math.max(0, Math.max(Number(beast._ecoFleeTimer) || 0, Number(beast.fleeTimer) || 0) - safeDt);
    beast.fleeTimer = beast._ecoFleeTimer;
    beast._ecoBadge = beast._ecoFleeTimer > 1.4 ? '惊' : '';
    beast._ecoBobOffset = Math.sin(beast._ecoFleeTimer * 24) * 1.4;
    const srcX = ctx.nearestThreat ? ctx.nearestThreat.x : (Number.isFinite(beast._fleeFromX) ? beast._fleeFromX : beast.x - 32);
    const srcY = ctx.nearestThreat ? ctx.nearestThreat.y : (Number.isFinite(beast._fleeFromY) ? beast._fleeFromY : beast.y);
    let awayAng = Math.atan2(beast.y - srcY, beast.x - srcX);
    if (!Number.isFinite(awayAng)) awayAng = hashUnitFloat(beast.id, 3) * Math.PI * 2;
    const steered = steerOpenDirection(world, beast.x, beast.y, awayAng, 36, flying, false, parity);
    const fleeSpd = baseSpeed * 1.42;
    const vx = Math.cos(steered.angle) * fleeSpd;
    const vy = Math.sin(steered.angle) * fleeSpd;
    beast.panicked = true;
    stepEntitySafe(world, beast, vx, vy, safeDt, flying, false, moveInPlace);

    if (beast._ecoFleeTimer <= 0) {
      beast._ecoState = 'graze';
      beast._ecoGrazeTimer = 1.6 + hashUnitFloat(beast.id, 17) * 1.4;
      beast._ecoBadge = '';
      beast.panicked = false;
      beast._alertRearmCd = 1.8;
    }
    return {
      handledMove: true,
      vx: beast.vx,
      vy: beast.vy,
      state: 'flee',
      stateLabel: '受惊奔逃',
      badge: beast._ecoBadge,
      telegraph: null,
    };
  }

  if (!isTerritorial && ctx.nearestThreat && ctx.nearestThreatDist <= alertRadius && beast._alertRearmCd <= 0) {
    // 牧场内温顺牲畜仅在玩家疾跑/产生较大噪音或极近距离时惊动
    const p = game.player;
    const calmInPasture = beast.inPasture && ctx.nearestThreat === p
      && (p.dashTimer || 0) <= 0 && (game.noiseLevel || 0) < 35 && ctx.nearestThreatDist > 54;
    if (!calmInPasture) {
      beast._ecoState = 'alert';
      beast._ecoAlertTimer = 0.45;
      beast._ecoBadge = '警';
      beast._ecoThreatX = ctx.nearestThreat.x;
      beast._ecoThreatY = ctx.nearestThreat.y;
      beast.vx = 0;
      beast.vy = 0;
      beast.facing = Math.atan2(ctx.nearestThreat.y - beast.y, ctx.nearestThreat.x - beast.x);
      return {
        handledMove: true,
        vx: 0,
        vy: 0,
        state: 'alert',
        stateLabel: '竖耳警觉',
        badge: '警',
        telegraph: null,
      };
    }
  }

  // -------------------------------------------------------------------------
  // C. 自然低头食草停顿 (Graze Pause) <-> 同族群落凝聚漫游 (Herd Cohesion Drift)
  // -------------------------------------------------------------------------
  if (isHerdGrazer || isTerritorial) {
    beast._ecoBadge = '';
    beast.panicked = false;
    if (!Number.isFinite(beast._ecoCycleIdx)) beast._ecoCycleIdx = 0;
    if (beast._ecoState !== 'graze' && beast._ecoState !== 'herd_drift') {
      beast._ecoState = (hashEntityId(beast.id, 5) % 2 === 0) ? 'graze' : 'herd_drift';
      beast._ecoGrazeTimer = 1.9 + hashUnitFloat(beast.id, 7) * 1.8;
      beast._ecoDriftTimer = 1.7 + hashUnitFloat(beast.id, 9) * 1.4;
    }

    if (beast._ecoState === 'graze') {
      beast._ecoGrazeTimer = Math.max(0, (Number(beast._ecoGrazeTimer) || 0) - safeDt);
      const elapsed = Number(game.elapsed) || 0;
      // 自然低头啃食草叶微幅点头动画偏移
      beast._ecoBobOffset = Math.round(Math.sin(elapsed * 7.2 + (hashEntityId(beast.id, 2) % 17)) * 1.5);
      beast.vx = 0;
      beast.vy = 0;
      if (beast._ecoGrazeTimer <= 0) {
        beast._ecoCycleIdx += 1;
        beast._ecoState = 'herd_drift';
        beast._ecoDriftTimer = 1.6 + hashUnitFloat(beast.id, 100 + beast._ecoCycleIdx) * 1.6;
        // 选定群落凝聚 + 自然偏航方向
        let dirX = 0;
        let dirY = 0;
        const randAng = hashUnitFloat(beast.id, 300 + beast._ecoCycleIdx) * Math.PI * 2;
        dirX += Math.cos(randAng) * 0.55;
        dirY += Math.sin(randAng) * 0.55;

        if (ctx.herdCentroid && ctx.nearestMate) {
          if (ctx.nearestMateDist < 34) {
            // 贴太近时轻柔散开半步，保持自然兽群间距
            const sepAng = Math.atan2(beast.y - ctx.nearestMate.y, beast.x - ctx.nearestMate.x);
            dirX += Math.cos(sepAng) * 0.95;
            dirY += Math.sin(sepAng) * 0.95;
          } else if (ctx.nearestMateDist > 52) {
            // 向 220px 内同族中心温和靠拢
            const cohAng = Math.atan2(ctx.herdCentroid.y - beast.y, ctx.herdCentroid.x - beast.x);
            dirX += Math.cos(cohAng) * 1.15;
            dirY += Math.sin(cohAng) * 1.15;
          }
        }

        const homeDist = Math.hypot(beast.homeX - beast.x, beast.homeY - beast.y);
        if (!beast.inPasture && homeDist > 210) {
          const homeAng = Math.atan2(beast.homeY - beast.y, beast.homeX - beast.x);
          dirX += Math.cos(homeAng) * 1.35;
          dirY += Math.sin(homeAng) * 1.35;
        }

        const rawAng = Math.hypot(dirX, dirY) > 1e-3 ? Math.atan2(dirY, dirX) : randAng;
        const steered = steerOpenDirection(world, beast.x, beast.y, rawAng, 30, flying, false, parity);
        beast._ecoDriftAngle = steered.angle;
      }
      return {
        handledMove: true,
        vx: 0,
        vy: 0,
        state: 'graze',
        stateLabel: '低头啃草',
        badge: '',
        telegraph: null,
      };
    }

    // herd_drift：轻柔漫步靠拢同族
    beast._ecoDriftTimer = Math.max(0, (Number(beast._ecoDriftTimer) || 0) - safeDt);
    beast._ecoBobOffset = 0;
    const driftMult = beast.inPasture ? 0.28 : 0.38;
    const rawAng = Number.isFinite(beast._ecoDriftAngle) ? beast._ecoDriftAngle : 0;
    const steered = steerOpenDirection(world, beast.x, beast.y, rawAng, 26, flying, false, parity);
    beast._ecoDriftAngle = steered.angle;
    const vx = Math.cos(steered.angle) * baseSpeed * driftMult;
    const vy = Math.sin(steered.angle) * baseSpeed * driftMult;
    const stepRes = stepEntitySafe(world, beast, vx, vy, safeDt, flying, false, moveInPlace);

    if (beast._ecoDriftTimer <= 0 || stepRes.blocked) {
      beast._ecoCycleIdx += 1;
      beast._ecoState = 'graze';
      beast._ecoGrazeTimer = 2.0 + hashUnitFloat(beast.id, 500 + beast._ecoCycleIdx) * 1.9;
      beast.vx = 0;
      beast.vy = 0;
    }
    return {
      handledMove: true,
      vx: beast.vx,
      vy: beast.vy,
      state: 'herd_drift',
      stateLabel: '随群漫步',
      badge: '',
      telegraph: null,
    };
  }

  return idleOut;
}

// ============================================================================
// 战术野区妖魔 AI（群狼弧线包抄 / 远程掩体拉扯 / 重装巨怪裂地破墙碎岩）
// ============================================================================

const PACK_FLANKER_RE = /^(wolf|shadow_fiend|zombie|runner_zombie|bandit|void_stalker|shadow_splitter)/i;
const RANGED_KITER_RE = /^(cultist|qi_leech_priest|raider|flame_gunner|crossbow)/i;
const HEAVY_BRUTE_RE = /^(golem|cave_golem|brute|shield_sentinel|iron_halberdier)/i;

const PROTECTED_STRUCTURE_IDS = new Set([
  'sect_palace',
  'surface_shipyard',
  'orbital_elevator_base',
  'planetary_dyson_relay',
  'town_gatehouse',
  'town_well',
  'tavern_counter',
  'market_stall',
]);

function isBreakablePlayerBarrier(building) {
  if (!building || building.hostile) return false;
  const bid = String(building.id || '');
  if (PROTECTED_STRUCTURE_IDS.has(bid)) return false;
  return Boolean(
    building.isFence
    || building.isWall
    || /wall|fence|gate|barricade|palisade/i.test(bid)
  );
}

function isProtectedTerrainTile(world, tile) {
  if (!world || !tile) return true;
  if (tile.landmark || tile.isTownTile || tile.townId) return true;
  if (typeof World.isInSafeZone === 'function') {
    // 保护宗门核心内圈天然山体房间，仅在外围防线/野区/地脉矿洞允许巨怪碎岩破墙
    const ctr = typeof World.getSafeZoneCenter === 'function'
      ? World.getSafeZoneCenter(world)
      : { tx: world.spawnX || 44, ty: world.spawnY || 44 };
    if (Math.hypot(tile.x - ctr.tx, tile.y - ctr.ty) <= SAFE_RADIUS_DEFAULT_TILES - 2) {
      return true;
    }
  }
  return false;
}

function isShatterableRockTile(world, tile) {
  if (!tile || isProtectedTerrainTile(world, tile)) return false;
  if (typeof World.hasMountainRock === 'function' && World.hasMountainRock(tile)) return true;
  if (tile.rock) return true;
  if (tile.resource && (tile.resource.isMountainRock || /rock|stone|ore|boulder/i.test(String(tile.resource.type || tile.resource.id || '')))) {
    return true;
  }
  return false;
}

function executeHeavyBruteGroundSlam(game, world, enemy, slamInfo, opts = {}) {
  const sx = Number.isFinite(slamInfo?.x) ? slamInfo.x : enemy.x;
  const sy = Number.isFinite(slamInfo?.y) ? slamInfo.y : enemy.y;
  const radius = Number.isFinite(slamInfo?.r) ? slamInfo.r : 54;
  const structDmg = Math.max(48, Math.round((Number(enemy.dmg) || 26) * 2.15));

  const st = ensureWorldDepthState(game);
  if (st) {
    st.recentSlamCraters.push({ x: sx, y: sy, r: radius * 0.72, timer: 8.0, maxTimer: 8.0 });
    if (st.recentSlamCraters.length > 18) st.recentSlamCraters.shift();
  }

  game.addScreenShake?.(5.2);
  game.effects?.push?.({
    type: 'shockwave',
    x: sx,
    y: sy,
    radius,
    life: 0.45,
    maxLife: 0.45,
    color: '#f97316',
  });
  game.spawnParticles?.(sx, sy, '#fb923c', 12);
  game.spawnParticles?.(sx, sy, '#a8a29e', 8);

  let shatteredRocks = 0;
  let damagedWalls = 0;

  if (world) {
    const ctxTx = Math.floor(sx / TILE_SIZE);
    const ctxTy = Math.floor(sy / TILE_SIZE);
    const tileRad = Math.ceil(radius / TILE_SIZE) + 1;
    const visitedAnchors = new Set();

    for (let dy = -tileRad; dy <= tileRad; dy++) {
      for (let dx = -tileRad; dx <= tileRad; dx++) {
        const tx = ctxTx + dx;
        const ty = ctxTy + dy;
        const wx = tx * TILE_SIZE + 16;
        const wy = ty * TILE_SIZE + 16;
        if (Math.hypot(wx - sx, wy - sy) > radius + 14) continue;
        const tile = typeof World.getTile === 'function' ? World.getTile(world, tx, ty, false) : world.tiles?.[ty]?.[tx];
        if (!tile) continue;

        // 1) 破坏玩家外围防线墙体 / 栅栏
        const anchor = typeof World.getBuildingAnchorTile === 'function'
          ? (World.getBuildingAnchorTile(world, tile) || tile)
          : tile;
        if (anchor?.building && !visitedAnchors.has(anchor) && isBreakablePlayerBarrier(anchor.building)) {
          visitedAnchors.add(anchor);
          if (typeof opts.onSmashBuilding === 'function') {
            opts.onSmashBuilding(anchor.x, anchor.y, structDmg);
            damagedWalls += 1;
          } else {
            anchor.building.hp = (Number(anchor.building.hp) || 120) - structDmg;
            damagedWalls += 1;
            if (anchor.building.hp <= 0) {
              if (typeof World.removeMultiTileBuilding === 'function') {
                World.removeMultiTileBuilding(world, anchor.x, anchor.y, { skipRecompute: false });
              } else {
                anchor.building = null;
              }
              game.spawnFloat?.(wx, wy - 14, '防线崩碎!', '#ef4444');
            }
            World.markTileDirty?.(world, anchor);
            World.syncBuildingIndexForTile?.(world, anchor);
            game.notifyTileMutation?.(anchor.x, anchor.y, anchor);
          }
        }

        // 2) 震裂并粉碎阻路山岩 / 碎岩块，留下焦裂地表痕迹
        if (isShatterableRockTile(world, tile)) {
          tile._bruteRockHp = (Number.isFinite(tile._bruteRockHp) ? tile._bruteRockHp : 85) - structDmg;
          tile.cracked = true;
          if (tile._bruteRockHp <= 0) {
            if (typeof World.clearMountainRock === 'function') {
              World.clearMountainRock(tile);
            } else {
              tile.rock = null;
            }
            if (tile.resource) tile.resource = null;
            tile._bruteRockHp = 0;
            tile.scorchedMark = 1;
            shatteredRocks += 1;
            game.spawnParticles?.(wx, wy, '#78716c', 6);
          }
          World.markTileDirty?.(world, tile);
          game.notifyTileMutation?.(tile.x, tile.y, tile);
        }
      }
    }
  }

  // 3) 对处于 54px 震波圈内的主角结算冲击伤害
  const p = game?.player;
  if (p && (p.hp ?? 0) > 0 && Number.isFinite(p.x) && Number.isFinite(p.y)) {
    if (Math.hypot(p.x - sx, p.y - sy) <= radius) {
      const hitDmg = Math.max(8, Math.round((Number(enemy.dmg) || 22) * 1.12));
      if (typeof opts.onHitTarget === 'function') {
        opts.onHitTarget(enemy, p, hitDmg);
      } else if ((p.invuln || 0) <= 0) {
        p.hp = Math.max(1, p.hp - hitDmg);
        p.invuln = Math.max(p.invuln || 0, 0.4);
        game.spawnFloat?.(p.x, p.y - 22, `震地 -${hitDmg}`, '#fb923c');
      }
    }
  }

  if (shatteredRocks > 0 || damagedWalls > 0) {
    game.spawnFloat?.(sx, sy - 24, shatteredRocks > 0 ? '崩山碎岩!' : '重锤破障!', '#fb923c');
  }
  return { shatteredRocks, damagedWalls };
}

// 只缓存战术走位参考。射线、碰撞与新建墙体仍逐次判定。
const coverChoices=new WeakMap();
function nearbyCover(enemy,world,target,dt) {
  let entry=coverChoices.get(enemy);
  if (entry && entry.world===world && (entry.ttl-=dt)>0 &&
      Math.abs(enemy.x-entry.x)+Math.abs(enemy.y-entry.y)<28 &&
      Math.abs(target.x-entry.tx)+Math.abs(target.y-entry.ty)<48) return entry.point;
  if (!entry) coverChoices.set(enemy,entry={});
  entry.x=enemy.x;entry.y=enemy.y;entry.world=world;
  entry.tx=target.x;entry.ty=target.y;entry.ttl=0.20;
  entry.point=findAdjacentCoverBias(world,enemy.x,enemy.y,target.x,target.y);
  return entry.point;
}

function findAdjacentCoverBias(world, ex, ey, targetX, targetY) {
  if (!world) return null;
  const etx = Math.floor(ex / TILE_SIZE);
  const ety = Math.floor(ey / TILE_SIZE);
  let bestTile = null;
  let bestScore = -Infinity;

  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (dx === 0 && dy === 0) continue;
      const tx = etx + dx;
      const ty = ety + dy;
      if (isWorldTileBlocked(world, tx, ty, false, true)) continue;
      // 检查此可站立格四周是否紧贴山岩/废墟作掩体
      let hasAdjacentCover = false;
      for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nt = typeof World.getTile === 'function'
          ? World.getTile(world, tx + ox, ty + oy, false)
          : world.tiles?.[ty + oy]?.[tx + ox];
        if (nt && (nt.rock || nt.ruin || nt.resource?.solid || (typeof World.hasMountainRock === 'function' && World.hasMountainRock(nt)))) {
          hasAdjacentCover = true;
          break;
        }
      }
      if (!hasAdjacentCover) continue;
      const wx = tx * TILE_SIZE + 16;
      const wy = ty * TILE_SIZE + 16;
      const distT = Math.hypot(targetX - wx, targetY - wy);
      // 偏好处于 150..225px 理想射击距离的掩体位
      const bandScore = -Math.abs(distT - 188) * 0.25 - Math.hypot(wx - ex, wy - ey) * 0.12;
      if (bandScore > bestScore) {
        bestScore = bandScore;
        bestTile = { x: wx, y: wy };
      }
    }
  }
  return bestTile;
}

/**
 * 战术野区妖魔生态 AI（不干扰 Boss 阶段机与自爆怪倒计时，100% 确定性无 NaN）
 * · 群猎弧线包抄（wolf / shadow_fiend / zombie / bandit）：2+ 同伴在 260px 内追击时，在 75..220px 区间按 ID 哈希展开 ±42°..72° 左右翼钳形合围
 * · 远程掩体风筝（cultist / qi_leech_priest / ranged）：维持 145..230px 射程带，<130px 后撤侧移并主动贴靠邻近岩石废墟掩体
 * · 重装破障巨怪（golem / brute / shield_sentinel / tier>=2）：阻路遇墙/碎岩或每 5.5s 触发 0.65s 裂地重击预警，震碎低耐久岩块与栅栏并留焦裂弹坑
 */
export function updateTacticalEnemyEcology(game, enemy, dt, opts = {}) {
  const noop = { handledMove: false, vx: 0, vy: 0, role: 'none', stateLabel: '', canFire: true, telegraph: null };
  if (!game || !enemy || (enemy.hp ?? 0) <= 0) return noop;
  if (
    enemy.isBoss
    || enemy.isColossalTitan
    || enemy.isGuardian
    || enemy.primed
    || (enemy.stunTimer || 0) > 0
    || (enemy.dropPodTimer || 0) > 0
    || (enemy.moraleFleeTimer || 0) > 0
    || enemy.feared
    || enemy.fearedByRealm
  ) {
    enemy._slamTelegraph = null;
    return noop;
  }

  const layer = game.activeLayer || 'surface';
  if (layer !== 'surface' && layer !== 'cavern') return noop;
  if (!enemy.aggro && !opts.forceAggro) {
    enemy._slamTelegraph = null;
    return noop;
  }

  const safeDt = clamp(Number(dt) || 0, 0, 0.25);
  const world = opts.world || game.getCurrentWorld?.() || game.worlds?.[layer] || null;
  const target = opts.target || game.player;
  if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) return noop;
  if (!Number.isFinite(enemy.x) || !Number.isFinite(enemy.y)) return noop;

  const moveInPlace = opts.moveInPlace !== false;
  const enemies = opts.enemies
    || (typeof game.getCurrentEnemies === 'function' ? game.getCurrentEnemies() : game.enemies?.[layer])
    || [];
  const baseSpeed = Math.max(36, Number(opts.speed) || Number(enemy.speed) || 72);
  const tid = String(enemy.typeId || '');
  const tier = Math.max(Number(enemy.tier) || 0, Number(enemy.wildernessTier) || 0, Number(enemy.eliteTier) || 0);
  const parity = (hashEntityId(enemy.id || tid, 19) & 1) === 0 ? 1 : -1;

  const dxT = target.x - enemy.x;
  const dyT = target.y - enemy.y;
  const distT = Math.hypot(dxT, dyT);
  const angToTarget = distT > 1e-4 ? Math.atan2(dyT, dxT) : 0;

  // 角色判定（重装巨怪 / 远程掩体射手 / 群猎包抄手）
  const isHeavyBrute = tid !== 'volatile_golem' && (HEAVY_BRUTE_RE.test(tid) || (!enemy.ranged && tier >= 2));
  const isRangedKiter = !isHeavyBrute && (Boolean(enemy.ranged) || RANGED_KITER_RE.test(tid));
  const isPackFlanker = !isHeavyBrute && !isRangedKiter && (PACK_FLANKER_RE.test(tid) || !enemy.ranged);

  // -------------------------------------------------------------------------
  // 1. 重装破障巨怪：5.5s 周期或阻路破墙碎岩 -> 0.65s 橙红震波圈预警
  // -------------------------------------------------------------------------
  if (isHeavyBrute) {
    enemy._slamCd = Math.max(0, (Number(enemy._slamCd) || 0) - safeDt);

    if (enemy._slamTelegraph && typeof enemy._slamTelegraph === 'object') {
      enemy._slamTelegraph.timer = Math.max(0, (Number(enemy._slamTelegraph.timer) || 0) - safeDt);
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.facing = angToTarget;
      const activeTg = { ...enemy._slamTelegraph };
      if (enemy._slamTelegraph.timer <= 0) {
        const finished = enemy._slamTelegraph;
        enemy._slamTelegraph = null;
        enemy._slamCd = 5.5;
        executeHeavyBruteGroundSlam(game, world, enemy, finished, opts);
      }
      return {
        handledMove: true,
        vx: 0,
        vy: 0,
        role: 'heavy_brute',
        stateLabel: '裂地蓄力',
        canFire: false,
        telegraph: activeTg,
      };
    }

    // 探测正前方 1 格是否被玩家防线墙/栅栏或可粉碎山岩阻挡
    let blockedByDestructible = false;
    let aheadWx = enemy.x + Math.cos(angToTarget) * 28;
    let aheadWy = enemy.y + Math.sin(angToTarget) * 28;
    if (world) {
      const ftx = Math.floor(aheadWx / TILE_SIZE);
      const fty = Math.floor(aheadWy / TILE_SIZE);
      const frontTile = typeof World.getTile === 'function'
        ? World.getTile(world, ftx, fty, false)
        : world.tiles?.[fty]?.[ftx];
      const anchor = frontTile && typeof World.getBuildingAnchorTile === 'function'
        ? (World.getBuildingAnchorTile(world, frontTile) || frontTile)
        : frontTile;
      if (
        (anchor?.building && isBreakablePlayerBarrier(anchor.building))
        || isShatterableRockTile(world, frontTile)
      ) {
        blockedByDestructible = true;
      }
    }

    if (enemy._slamCd <= 0 && (blockedByDestructible || (!opts.nativeMove && distT <= 78))) {
      const slamX = blockedByDestructible ? aheadWx : (enemy.x + Math.cos(angToTarget) * Math.min(24, distT * 0.45));
      const slamY = blockedByDestructible ? aheadWy : (enemy.y + Math.sin(angToTarget) * Math.min(24, distT * 0.45));
      enemy._slamTelegraph = {
        x: slamX,
        y: slamY,
        r: 54,
        timer: 0.65,
        maxTimer: 0.65,
      };
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.facing = angToTarget;
      game.spawnFloat?.(enemy.x, enemy.y - 22, blockedByDestructible ? '破障蓄击!' : '裂地重击!', '#fb923c');
      return {
        handledMove: true,
        vx: 0,
        vy: 0,
        role: 'heavy_brute',
        stateLabel: '裂地蓄力',
        canFire: false,
        telegraph: { ...enemy._slamTelegraph },
      };
    }

    // 常规推进（重步压迫）
    if (distT > 25) {
      const steered = steerOpenDirection(world, enemy.x, enemy.y, angToTarget, 28, false, true, parity);
      const vx = Math.cos(steered.angle) * baseSpeed;
      const vy = Math.sin(steered.angle) * baseSpeed;
      stepEntitySafe(world, enemy, vx, vy, safeDt, false, true, moveInPlace);
    } else {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.facing = angToTarget;
    }
    return {
      handledMove: true,
      vx: enemy.vx,
      vy: enemy.vy,
      role: 'heavy_brute',
      stateLabel: '重装压进',
      canFire: true,
      telegraph: null,
    };
  }

  // -------------------------------------------------------------------------
  // 2. 远程掩体风筝：维持 145..230px 射程带，<130px 退避侧滑并贴靠岩石废墟掩体
  // -------------------------------------------------------------------------
  if (isRangedKiter) {
    const strafeSign = parity;
    const preparingFan=opts.nativeMove?.retreat && (enemy._techCooldown || 0)<0.7;
    const coverPos=preparingFan && distT>opts.nativeMove.range ? null : nearbyCover(enemy,world,target,safeDt);
    let moveX = 0;
    let moveY = 0;
    let spdScale = 0.85;
    let label = '射程游走';

    if (distT < 130) {
      // 被突脸：向后拉扯并切线横移
      const awayA = angToTarget + Math.PI;
      const tangA = angToTarget + strafeSign * (Math.PI * 0.5);
      moveX = Math.cos(awayA) * 0.82 + Math.cos(tangA) * 0.58;
      moveY = Math.sin(awayA) * 0.82 + Math.sin(tangA) * 0.58;
      spdScale = 0.98;
      label = '后撤拉扯';
    } else if (distT > (preparingFan ? opts.nativeMove.range-4 : 230)) {
      // 距离过远：稳步压进至 210px 射击位
      moveX = Math.cos(angToTarget);
      moveY = Math.sin(angToTarget);
      spdScale = 0.92;
      label = '推进架射';
    } else {
      // 处于 145..230px 黄金射程带：横向游走并优先贴靠邻近岩石/废墟掩体
      const tangA = angToTarget + strafeSign * (Math.PI * 0.5);
      moveX = Math.cos(tangA) * 0.55;
      moveY = Math.sin(tangA) * 0.55;
      if (distT < 145) {
        moveX -= Math.cos(angToTarget) * 0.45;
        moveY -= Math.sin(angToTarget) * 0.45;
      }
      spdScale = 0.52;
      label = coverPos ? '依托掩体' : '中距风筝';
    }

    if (coverPos) {
      const cdx = coverPos.x - enemy.x;
      const cdy = coverPos.y - enemy.y;
      const cDist = Math.hypot(cdx, cdy);
      if (cDist > 10) {
        moveX += (cdx / cDist) * 0.65;
        moveY += (cdy / cDist) * 0.65;
      }
    }

    const mag = Math.hypot(moveX, moveY);
    const desiredAng = mag > 1e-4 ? Math.atan2(moveY, moveX) : (angToTarget + Math.PI);
    const steered = steerOpenDirection(world, enemy.x, enemy.y, desiredAng, 28, false, true, strafeSign);
    const vx = Math.cos(steered.angle) * baseSpeed * spdScale;
    const vy = Math.sin(steered.angle) * baseSpeed * spdScale;
    stepEntitySafe(world, enemy, vx, vy, safeDt, false, true, moveInPlace);
    // 保持面朝目标以便发射弹道
    enemy.facing = angToTarget;
    return {
      handledMove: true,
      vx: enemy.vx,
      vy: enemy.vy,
      role: 'ranged_kiter',
      stateLabel: label,
      canFire: true,
      telegraph: null,
    };
  }

  // -------------------------------------------------------------------------
  // 3. 群猎弧线钳形包抄：2+ 同伴在 260px 内追击时，在 75..220px 展开 ±42°..72° 包围网
  // -------------------------------------------------------------------------
  if (isPackFlanker) {
    let chasingAllies = 0;
    let sepX = 0;
    let sepY = 0;
    for (let i = 0; i < enemies.length; i++) {
      const ally = enemies[i];
      if (!ally || ally === enemy || (ally.hp ?? 0) <= 0) continue;
      const ax=enemy.x-ally.x,ay=enemy.y-ally.y;
      const d2=ax*ax+ay*ay;
      if (chasingAllies<2 && d2<=260*260 && (ally.aggro ||
          (ally.x-target.x)**2+(ally.y-target.y)**2<=280*280)) chasingAllies++;
      if (d2>0.25 && d2<28*28) {
        const d=Math.sqrt(d2);
        sepX+=ax/d;
        sepY+=ay/d;
      }
    }

    let desiredAng = angToTarget;
    let stateLabel = '追猎突进';
    let speedBoost = 1.0;

    if (chasingAllies >= 2 && distT >= 75 && distT <= 220) {
      const degOffset = 42 + hashUnitFloat(enemy.id || tid, 41) * 30; // 42°..72°
      const radOffset = (degOffset * Math.PI) / 180;
      // 距离从 220px 收窄至 75px 时平滑收敛包抄角，最终合拢扑击
      const taper = clamp((distT - 68) / 132, 0.18, 1.0);
      desiredAng = angToTarget + parity * radOffset * taper;
      speedBoost = 1.08;
      stateLabel = parity > 0 ? '左翼包抄' : '右翼包抄';
    } else if (chasingAllies >= 2 && distT < 75) {
      stateLabel = '合围扑击';
      speedBoost = 1.12;
    }

    let dirX = Math.cos(desiredAng) + sepX * 0.42;
    let dirY = Math.sin(desiredAng) + sepY * 0.42;
    const normAng = Math.hypot(dirX, dirY) > 1e-4 ? Math.atan2(dirY, dirX) : desiredAng;

    if (distT > 24) {
      const steered = steerOpenDirection(world, enemy.x, enemy.y, normAng, 28, false, true, parity);
      const vx = Math.cos(steered.angle) * baseSpeed * speedBoost;
      const vy = Math.sin(steered.angle) * baseSpeed * speedBoost;
      stepEntitySafe(world, enemy, vx, vy, safeDt, false, true, moveInPlace);
    } else {
      enemy.vx = 0;
      enemy.vy = 0;
      enemy.facing = angToTarget;
    }

    return {
      handledMove: true,
      vx: enemy.vx,
      vy: enemy.vy,
      role: 'pack_flanker',
      stateLabel,
      canFire: true,
      telegraph: null,
    };
  }

  return noop;
}

function drawPixelPlaque(ctx, cx, topY, text, borderHex, textHex) {
  const x = Math.round(cx);
  const y = Math.round(topY);
  const w = Math.max(22, text.length * 10 + 10);
  const h = 13;
  const left = Math.round(x - w / 2);
  ctx.fillStyle = 'rgba(10, 15, 26, 0.88)';
  ctx.fillRect(left, y, w, h);
  ctx.fillStyle = borderHex;
  ctx.fillRect(left, y, w, 1);
  ctx.fillRect(left, y + h - 1, w, 1);
  ctx.fillRect(left, y, 1, h);
  ctx.fillRect(left + w - 1, y, 1, h);
  // 底部像素小尖角
  ctx.fillRect(x - 1, y + h, 3, 1);
  ctx.fillRect(x, y + h + 1, 1, 1);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 9px "Microsoft YaHei", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + Math.floor(h / 2) + 0.5);
}

/**
 * 世界空间像素级生态与战术预警绘制：
 * · 野生灵兽警觉/领地愤怒头顶像素铭牌 [警] / [怒] / [惊]
 * · 领地猛兽刨地冲撞虚线红光走廊与箭头
 * · 重装巨怪裂地重击 54px 橙金符文震波环与四向碎岩刻度
 */
export function renderEcologyTelegraphs(ctx, game) {
  if (!ctx || !game) return;
  const layer = game.activeLayer || 'surface';
  if (layer !== 'surface' && layer !== 'cavern') return;

  const st = game.worldDepth;
  const elapsed = Number(game.elapsed) || 0;

  ctx.save();

  // 1) 近期重装巨怪裂地留下的焦裂地面微痕
  if (Array.isArray(st?.recentSlamCraters) && layer === 'surface') {
    for (let i = 0; i < st.recentSlamCraters.length; i++) {
      const cr = st.recentSlamCraters[i];
      if (!cr || cr.timer <= 0) continue;
      const alpha = clamp((cr.timer / (cr.maxTimer || 8)) * 0.42, 0, 0.42);
      const cx = Math.round(cr.x);
      const cy = Math.round(cr.y);
      const r = Math.max(12, Math.round(cr.r || 36));
      ctx.strokeStyle = `rgba(120, 53, 15, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5);
        ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
        ctx.stroke();
      }
    }
  }

  // 2) 野生灵兽头顶像素标识与蛮角冲撞虚线走廊
  const beasts = Array.isArray(game.beasts) ? game.beasts : [];
  for (let i = 0; i < beasts.length; i++) {
    const b = beasts[i];
    if (!b || b.tamed || b.dead || (b.hp ?? 0) <= 0) continue;
    if (!Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;

    if (b._ecoState === 'charge_windup' && b._chargeTarget) {
      const prog = clamp(1 - (Number(b._ecoWindupTimer) || 0) / 0.65, 0, 1);
      const tx = b._chargeTarget.x;
      const ty = b._chargeTarget.y;
      const ang = Math.atan2(ty - b.y, tx - b.x);
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${(0.55 + prog * 0.4).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -Math.round(elapsed * 28);
      ctx.beginPath();
      ctx.moveTo(Math.round(b.x), Math.round(b.y));
      ctx.lineTo(Math.round(tx), Math.round(ty));
      ctx.stroke();
      ctx.setLineDash([]);
      // 像素箭头尖端
      const headLen = 8;
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath();
      ctx.moveTo(Math.round(tx), Math.round(ty));
      ctx.lineTo(Math.round(tx - Math.cos(ang - 0.45) * headLen), Math.round(ty - Math.sin(ang - 0.45) * headLen));
      ctx.lineTo(Math.round(tx - Math.cos(ang + 0.45) * headLen), Math.round(ty - Math.sin(ang + 0.45) * headLen));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (b._ecoBadge === '警') {
      drawPixelPlaque(ctx, b.x, b.y - 36, '[警]', '#facc15', '#fef08a');
    } else if (b._ecoBadge === '怒') {
      drawPixelPlaque(ctx, b.x, b.y - 38, '[怒]', '#ef4444', '#fecaca');
    } else if (b._ecoBadge === '惊') {
      drawPixelPlaque(ctx, b.x, b.y - 36, '[惊]', '#38bdf8', '#bae6fd');
    }
  }

  // 3) 重装巨怪裂地重击发光橙色震波环预警
  const enemies = typeof game.getCurrentEnemies === 'function'
    ? (game.getCurrentEnemies() || [])
    : (game.enemies?.[layer] || []);
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    const tg = en?._slamTelegraph;
    if (!tg || !Number.isFinite(tg.x) || !Number.isFinite(tg.y)) continue;
    const maxT = Math.max(0.1, Number(tg.maxTimer) || 0.65);
    const rem = clamp(Number(tg.timer) || 0, 0, maxT);
    const prog = clamp(1 - rem / maxT, 0, 1);
    const r = Math.max(20, Number(tg.r) || 54);
    const cx = Math.round(tg.x);
    const cy = Math.round(tg.y);

    // 渐变扩散蓄能圆面
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.12 + prog * 0.22).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, r * prog), 0, Math.PI * 2);
    ctx.fill();

    // 外圈发光橙金符文分段环
    ctx.strokeStyle = rem < 0.2 ? '#fde047' : '#fb923c';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 4]);
    ctx.lineDashOffset = Math.round(elapsed * 22);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 十字地裂碎岩警示刻度
    ctx.strokeStyle = '#fed7aa';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.PI * 0.25;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
      ctx.lineTo(cx + Math.cos(a) * (r + 5), cy + Math.sin(a) * (r + 5));
      ctx.stroke();
    }
    drawPixelPlaque(ctx, cx, cy - r - 15, '[破岩震击]', '#fb923c', '#ffedd5');
  }

  ctx.restore();
}

// ============================================================================
// 4. 七大奇观圣境修复、主动秘仪、灵脉传送阵枢与世界叠加层渲染
// ============================================================================

function findLandmarkRecord(game, landmarkId) {
  const def = WONDER_SANCTUARIES[landmarkId];
  if (!def) return null;
  const world = game?.worlds?.surface || null;
  const spawnX = Number.isFinite(world?.spawnX) ? world.spawnX : 44;
  const spawnY = Number.isFinite(world?.spawnY) ? world.spawnY : 44;
  const list = Array.isArray(world?.landmarks) ? world.landmarks : [];
  let lm = list.find((item) => item && item.id === landmarkId) || null;
  if (!lm) {
    const tx = spawnX + def.pref[0];
    const ty = spawnY + def.pref[1];
    lm = {
      id: def.id,
      name: def.name,
      tx,
      ty,
      x: tx * TILE_SIZE + 16,
      y: ty * TILE_SIZE + 16,
      discovered: false,
    };
  }
  const tx = Number.isFinite(lm.tx) ? lm.tx : Math.floor((Number(lm.x) || 0) / TILE_SIZE);
  const ty = Number.isFinite(lm.ty) ? lm.ty : Math.floor((Number(lm.y) || 0) / TILE_SIZE);
  const x = Number.isFinite(lm.x) ? lm.x : tx * TILE_SIZE + 16;
  const y = Number.isFinite(lm.y) ? lm.y : ty * TILE_SIZE + 16;
  return { lm, def, tx, ty, x, y };
}

function syncLegacyWonderFlags(game) {
  if (!game || typeof game !== 'object') return;
  const st = ensureWorldDepthState(game);
  if (!game.wonderBuffs || typeof game.wonderBuffs !== 'object') {
    game.wonderBuffs = {};
  }
  if ((st.tiers.jade_pavilion || 0) >= 1) game.wonderBuffs.springCanopy = true;
  if ((st.tiers.sword_tomb || 0) >= 1) game.wonderBuffs.swordArray = true;
  if ((st.tiers.rail_overpass || 0) >= 1) game.wonderBuffs.railFreight = true;
  if ((st.tiers.volcano_forge || 0) >= 1) game.wonderBuffs.volcanoPower = true;
  game.wonderBuffs.sanctuaryModifiers = getWonderPassiveModifiers(game);
}

export function getWonderSanctuarySummary(game, landmarkId = null) {
  const st = ensureWorldDepthState(game);
  const mods = getWonderPassiveModifiers(game);

  const buildSingle = (id) => {
    const rec = findLandmarkRecord(game, id);
    if (!rec) return null;
    const { lm, def, tx, ty, x, y } = rec;
    const tier = st ? (st.tiers[id] || 0) : 0;
    const nextTierDef = tier < 3 ? def.tiers[tier] : null;
    const curTierDef = tier >= 1 ? def.tiers[tier - 1] : null;
    const cd = st ? Math.max(0, Number(st.riteCooldowns[id]) || 0) : 0;
    const activeTimer = st ? Math.max(0, Number(st.activeRites[id]) || 0) : 0;
    const p = game?.player;
    const refX = Number.isFinite(p?.x) ? p.x : ((game?.worlds?.surface?.spawnX || 44) * TILE_SIZE + 16);
    const refY = Number.isFinite(p?.y) ? p.y : ((game?.worlds?.surface?.spawnY || 44) * TILE_SIZE + 16);
    const wid = p?.weapon || 'default_weapon';
    const swordSoulStacks = id === 'sword_tomb'
      ? clamp(Math.floor(Number(st?.weaponSwordSouls?.[wid]) || 0), 0, 3)
      : 0;

    return {
      id: def.id,
      name: def.name,
      sanctuaryTitle: def.sanctuaryTitle,
      biomeLabel: def.biomeLabel,
      color: def.color,
      accent: def.accent,
      tier,
      tierRoman: ROMAN_TIERS[tier] || '0',
      maxTier: 3,
      discovered: Boolean(lm.discovered || tier >= 1),
      tx,
      ty,
      x,
      y,
      compassText: getCompass16Text(x - refX, y - refY),
      currentTierTitle: curTierDef ? curTierDef.title : '未修缮荒古遗迹',
      passiveSummary: curTierDef ? curTierDef.passiveDesc : def.tiers[0].passiveDesc,
      nextTier: nextTierDef ? nextTierDef.tier : null,
      nextTierTitle: nextTierDef ? nextTierDef.title : '已臻三阶圆满圣境',
      nextUpgradeCost: nextTierDef ? { ...nextTierDef.cost } : null,
      nextUpgradeCostText: nextTierDef ? formatCostText(nextTierDef.cost, game?.ITEMS || ITEMS) : '已满阶',
      canAffordUpgrade: nextTierDef ? Boolean(game?._devGodMode || canAffordCost(game?.inv, nextTierDef.cost)) : false,
      riteId: def.rite.id,
      riteName: def.rite.name,
      riteDesc: def.rite.desc,
      riteCooldown: cd,
      riteCooldownMax: def.rite.cooldownSec,
      riteReady: tier >= 1 && cd <= 0.05,
      riteActiveTimer: activeTimer,
      canTeleport: tier >= 1,
      swordSoulStacks,
    };
  };

  if (typeof landmarkId === 'string' && landmarkId.length > 0) {
    return buildSingle(landmarkId);
  }

  const list = WONDER_ORDER.map((id) => buildSingle(id)).filter(Boolean);
  const byId = Object.fromEntries(list.map((item) => [item.id, item]));
  return {
    list,
    byId,
    restoredCount: mods.restoredCount,
    maxTierCount: list.filter((it) => it.tier >= 3).length,
    modifiers: mods,
  };
}

export function getRestoredWonderWaypoints(game) {
  const all = getWonderSanctuarySummary(game);
  const surface = game?.worlds?.surface;
  const ctr = surface && typeof World.getSafeZoneCenter === 'function'
    ? World.getSafeZoneCenter(surface)
    : { tx: surface?.spawnX || 44, ty: surface?.spawnY || 44 };
  const out = [];
  if (all.restoredCount > 0) {
    out.push({
      id: 'sect_home',
      name: '太初本宗核心',
      sanctuaryTitle: '护山灵脉总枢',
      tier: 3,
      tx: ctr.tx,
      ty: ctr.ty,
      x: ctr.tx * TILE_SIZE + 16,
      y: ctr.ty * TILE_SIZE + 16,
      isHome: true,
    });
  }
  for (const item of all.list) {
    if (item.tier >= 1) {
      out.push({
        id: item.id,
        name: item.name,
        sanctuaryTitle: item.sanctuaryTitle,
        tier: item.tier,
        tx: item.tx,
        ty: item.ty,
        x: item.x,
        y: item.y,
        isHome: false,
      });
    }
  }
  return out;
}

function executeUpgradeWonderSanctuaryHost(game, landmarkId, payment = null) {
  const def = WONDER_SANCTUARIES[landmarkId];
  if (!game || !def) return { ok: false, reason: 'invalid_landmark' };
  const st = ensureWorldDepthState(game);
  const curTier = st.tiers[landmarkId] || 0;
  if (curTier >= 3) {
    game.toast?.(`【${def.sanctuaryTitle}】已修缮至最高三阶圆满圣境！`, 'info');
    return { ok: false, reason: 'max_tier', tier: 3 };
  }
  const tierSpec = def.tiers[curTier];
  if (payment && (payment.tier !== curTier || !CoreRegistry.matchesGuestEscrow(payment, tierSpec.cost))) {
    return { ok: false, reason: 'stale_upgrade' };
  }
  if (!payment && !game._devGodMode && !canAffordCost(game.inv, tierSpec.cost)) {
    const needTxt = formatCostText(tierSpec.cost, game.ITEMS || ITEMS);
    game.toast?.(`修缮【${def.sanctuaryTitle}】（${tierSpec.title}）材料不足，需：${needTxt}`, 'warn');
    return { ok: false, reason: 'insufficient_materials', cost: tierSpec.cost };
  }
  if (!payment && !game._devGodMode) {
    if (game.consumeCost) {
      if (!game.consumeCost(tierSpec.cost)) return { ok: false, reason: 'insufficient_materials' };
    } else deductCost(game.inv, tierSpec.cost);
  }
  const nextTier = curTier + 1;
  st.tiers[landmarkId] = nextTier;

  const rec = findLandmarkRecord(game, landmarkId);
  if (rec?.lm) {
    if (!rec.lm.discovered) {
      rec.lm.discovered = true;
      if (game.stats && typeof game.stats === 'object') {
        game.stats.landmarksDiscovered = Math.max(
          Number(game.stats.landmarksDiscovered) || 0,
          (game.worlds?.surface?.landmarks || []).filter((l) => l?.discovered).length
        );
      }
    }
    rec.lm.sanctuaryTier = nextTier;
  }

  syncLegacyWonderFlags(game);
  game.audio?.play?.('gong');
  if (rec) {
    game.spawnParticles?.(rec.x, rec.y, def.color, 16);
    game.effects?.push?.({
      type: 'shockwave',
      x: rec.x,
      y: rec.y,
      radius: 84,
      life: 0.55,
      maxLife: 0.55,
      color: def.accent,
    });
  }
  game.toast?.(
    `奇观圣境晋升！【${def.name}】已修缮为 ${ROMAN_TIERS[nextTier]} 阶【${tierSpec.title}】（灵脉传送阵枢已贯通）！`,
    'good'
  );
  game.addLog?.(
    `圣境修缮：【${def.sanctuaryTitle}】晋升至 ${ROMAN_TIERS[nextTier]} 阶（${tierSpec.passiveDesc}）`,
    'gold'
  );
  return {
    ok: true,
    landmarkId,
    tier: nextTier,
    title: tierSpec.title,
    passiveDesc: tierSpec.passiveDesc,
  };
}

export function upgradeWonderSanctuary(game, landmarkId, opts = {}) {
  if (!game || !WONDER_SANCTUARIES[landmarkId]) {
    return { ok: false, reason: 'invalid_landmark' };
  }
  if (opts?._directHost && CoreRegistry.hasSimulationAuthority(game)) {
    return executeUpgradeWonderSanctuaryHost(game, landmarkId);
  }
  return CoreRegistry.dispatchNetCommand(game, 'wonder:upgrade_sanctuary', { landmarkId });
}

function findSafePassableNear(world, centerTx, centerTy, minRad = 1, maxRad = 5) {
  if (!world) return { tx: centerTx, ty: centerTy, x: centerTx * TILE_SIZE + 16, y: centerTy * TILE_SIZE + 16 };
  for (let rad = minRad; rad <= maxRad; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
        const tx = centerTx + dx;
        const ty = centerTy + dy;
        const wx = tx * TILE_SIZE + 16;
        const wy = ty * TILE_SIZE + 16;
        if (isWorldPosPassable(world, wx, wy, false, false)) {
          return { tx, ty, x: wx, y: wy };
        }
      }
    }
  }
  return { tx: centerTx, ty: centerTy + 2, x: centerTx * TILE_SIZE + 16, y: (centerTy + 2) * TILE_SIZE + 16 };
}

function spawnAncientGuardianChallenger(game, rec, tier, actorId) {
  const world = game.worlds?.surface || game.getCurrentWorld?.();
  const p = actorId ? game.multiplayer?.remotePlayers?.find(r => r.playerId === actorId) : game.player;
  const anchorTx = (game.activeLayer === 'surface' && p && Number.isFinite(p.x))
    ? Math.floor(p.x / TILE_SIZE)
    : rec.tx;
  const anchorTy = (game.activeLayer === 'surface' && p && Number.isFinite(p.y))
    ? Math.floor(p.y / TILE_SIZE)
    : rec.ty;

  // 在距离掌门或石碑 5..7 格的安全净空位置唤醒试炼古神战灵，且避开宗门安全区内圈
  let spawnSpot = findSafePassableNear(world, anchorTx, anchorTy, 5, 8);
  if (world && typeof World.isInSafeZone === 'function' && World.isInSafeZone(world, spawnSpot.tx, spawnSpot.ty, true)) {
    spawnSpot = findSafePassableNear(world, rec.tx, rec.ty, 4, 7);
  }

  const st = ensureWorldDepthState(game);
  const seq = st._trialSeq++;
  const corePool = ['boss_core_bronze', 'boss_core_frost', 'boss_core_dragon'];
  const coreId = corePool[clamp(tier - 1, 0, 2)];
  const baseDef = ENEMY_TYPES?.cave_golem || { hp: 210, dmg: 28, speed: 72 };
  const hp = Math.round((baseDef.hp || 210) * (2.2 + tier * 0.75));
  const dmg = Math.round((baseDef.dmg || 28) * (1.25 + tier * 0.28));
  const cultReward = 260 + tier * 140;

  const guardian = {
    id: `wonder_trial_guardian_${seq}`,
    netId: `wonder_trial_guardian_${seq}`,
    typeId: 'cave_golem',
    name: `【古神试炼】太虚镇碑战灵·${ROMAN_TIERS[tier]}阶`,
    x: spawnSpot.x,
    y: spawnSpot.y,
    hp,
    maxHp: hp,
    dmg,
    def: 8 + tier * 4,
    speed: 82 + tier * 4,
    tier: 2 + tier,
    isBoss: false,
    isElite: true,
    isGuardian: false,
    ranged: false,
    phase: 1,
    enraged: false,
    facing: 0,
    vx: 0,
    vy: 0,
    shieldUp: false,
    shieldCycle: 0,
    shieldReflectTimer: 0,
    shieldHp: 60 * tier,
    enemyShield: 60 * tier,
    shredTimer: 0,
    leechCd: 0,
    primed: false,
    detonateTimer: 0,
    explodeTimer: 0,
    fuseTimer: 0,
    isSplitChild: false,
    barrageSpin: 0,
    atkCd: 0.6,
    specialCd: 3.5,
    aggro: true,
    burnTimer: 0,
    slowTimer: 0,
    frostSlowTimer: 0,
    stunTimer: 0,
    hitFlash: 0,
    kbVx: 0,
    kbVy: 0,
    cult: cultReward,
    loot: [
      ['realm_core', 1],
      [coreId, 1],
      ['spirit_stone', 8 + tier * 4],
    ],
    _isWonderTrialGuardian: true,
    _wonderTrialCoreId: coreId,
    _wonderTrialCult: cultReward,
    _wonderTrialTier: tier,
  };

  if (!game.enemies || typeof game.enemies !== 'object') {
    game.enemies = { surface: [], cavern: [], siege: [] };
  }
  if (!Array.isArray(game.enemies.surface)) game.enemies.surface = [];
  game.enemies.surface.push(guardian);

  st.activeTrials.push({
    enemyId: guardian.id,
    actorId: actorId || (game.multiplayer?.connected ? game.multiplayer.playerId : null),
    coreId,
    cult: cultReward,
    tier,
    settled: false,
  });
  return guardian;
}

const ORE_PRODUCTS = { iron_ore: 'iron', copper_ore: 'copper', spirit_ore: 'spirit_stone' };

function forgeInputs(inv, tier) {
  const ores = {};
  for (const id of Object.keys(ORE_PRODUCTS)) {
    const n = Math.min(8 + tier * 6, Math.floor(Number(inv?.[id]) || 0));
    if (n > 0) ores[id] = n;
  }
  return ores;
}

function wonderRewards(id, tier, ores) {
  switch (id) {
    case 'peach_tree': return { peach_elixir: 1, ...(tier >= 2 ? { peach_fruit: tier - 1 } : {}) };
    case 'sword_tomb': return { spirit_stone: 3 + tier * 2, alloy_plate: tier };
    case 'jade_pavilion': return tier >= 2 ? { science: tier * 18 } : {};
    case 'rail_overpass': return { chip: 3 + tier * 2, battery: 2 + tier * 2, alloy_plate: 2 + tier * 2 };
    case 'frost_monolith': return { icelotus: 2 + tier, spirit_stone: 3 + tier * 2 };
    case 'volcano_forge': {
      const rewards = { iron: 4 + tier * 2, spirit_stone: 2 + tier };
      for (const [ore, n] of Object.entries(ores)) {
        const ingot = ORE_PRODUCTS[ore];
        rewards[ingot] = (rewards[ingot] || 0) + n;
      }
      return rewards;
    }
    default: return {};
  }
}

// The initiating peer owns health, buffs and equipment. Never copy these via a world snapshot.
function applyPersonalRite(game, landmarkId, tier, cast, details, weapon) {
  const p = game.player;
  const st = ensureWorldDepthState(game);
  const def = WONDER_SANCTUARIES[landmarkId];
  if (landmarkId === 'peach_tree') {
    if (p) {
      p.hp = Math.max(p.hp || 100, p.maxHp || 120);
      p.sanity = Math.max(p.sanity || 100, 100);
      p.bleeding = false;
      p.infected = false;
      CoreRegistry.applyEntityBuff(game, p, 'wonder_peach_feast', { duration: def.rite.durationSec });
    }
    details.granted = '蟠桃延寿露x1';
  } else if (landmarkId === 'sword_tomb') {
    const wid = weapon || 'wood_sword';
    const prevStacks = clamp(Math.floor(Number(st.weaponSwordSouls[wid]) || 0), 0, 3);
    const maxAllowed = tier; // I阶+1, II阶+2, III阶+3
    const nextStacks = Math.min(3, Math.max(prevStacks, Math.min(maxAllowed, prevStacks + 1)));
    st.weaponSwordSouls[wid] = nextStacks;
    // 在古坛旁凝结剑意灵晶战利品并保底入袋纯化灵石
    syncLegacyWonderFlags(game);
    details.weaponId = wid;
    details.swordSoulStacks = nextStacks;
  } else if (landmarkId === 'jade_pavilion' && p) {
    p.qi = Math.max(p.qi || 0, p.maxQi || 100);
    CoreRegistry.applyEntityBuff(game, p, 'wonder_spirit_rain', { duration: def.rite.durationSec });
  } else if (landmarkId === 'frost_monolith' && p) {
    CoreRegistry.applyEntityBuff(game, p, 'wonder_frost_aegis', { duration: def.rite.durationSec });
  } else if (landmarkId === 'volcano_forge') {
    st.reforgeTokens = (st.reforgeTokens || 0) + 1;

    const wid = weapon;
    if (wid) {
      if (!game.equipAffixes || typeof game.equipAffixes !== 'object') game.equipAffixes = {};
      const curAffix = game.equipAffixes[wid];
      const promotePrimordial = tier >= 3;
      const targetRarity = promotePrimordial ? 'primordial' : (tier >= 2 ? 'immortal' : 'spirit');
      const targetMult = promotePrimordial ? 1.65 : (tier >= 2 ? 1.38 : 1.22);
      if (!curAffix || (Number(curAffix.bonusMult) || 1) < targetMult) {
        const affixPool = ['thunder_chain', 'vampiric', 'armor_pierce', 'crit_fury', 'swift_wind'];
        const pickIdx = hashEntityId(wid, cast) % affixPool.length;
        game.equipAffixes[wid] = {
          rarity: targetRarity,
          affixId: affixPool[pickIdx],
          bonusMult: targetMult,
          rolls: (curAffix?.rolls || 0) + 1,
        };
      }
    }
    details.reforgeTokens = st.reforgeTokens;
  }
  game.toast?.('已发动【' + def.rite.name + '】', 'good');
}

function executeTriggerWonderRiteHost(game, landmarkId, actorId = null, payment = null) {
  const def = WONDER_SANCTUARIES[landmarkId];
  if (!game || !def) return { ok: false, reason: 'invalid_landmark' };
  const st = ensureWorldDepthState(game);
  const tier = st.tiers[landmarkId] || 0;
  if (tier < 1) {
    game.toast?.(`请先修缮【${def.sanctuaryTitle}】至初阶以上，方可发动奇观秘仪！`, 'warn');
    return { ok: false, reason: 'not_restored' };
  }
  const cdLeft = Number(st.riteCooldowns[landmarkId]) || 0;
  if (cdLeft > 0.05 && (actorId || !game._devGodMode)) {
    const secs = Math.ceil(cdLeft);
    game.toast?.(`秘仪【${def.rite.name}】灵脉回充中（剩余 ${secs} 秒）！`, 'warn');
    return { ok: false, reason: 'cooldown', secondsLeft: secs };
  }

  const ores = landmarkId === 'volcano_forge' ? forgeInputs(actorId ? payment?.ores : game.inv, tier) : {};
  if (actorId && (payment?.tier !== tier || !CoreRegistry.matchesGuestEscrow(payment, ores))) {
    return { ok: false, reason: 'stale_rite' };
  }
  st.riteCooldowns[landmarkId] = def.rite.cooldownSec;
  st.totalRitesCast = (st.totalRitesCast || 0) + 1;
  const rec = findLandmarkRecord(game, landmarkId);
  const details = {};
  if (def.rite.durationSec > 0) st.activeRites[landmarkId] = def.rite.durationSec;
  if (landmarkId === 'peach_tree') {
    for (const d of (game.disciples || [])) {
      if (!d || d.dead) continue;
      if (Number.isFinite(d.maxHp)) d.hp = d.maxHp;
      d.mood = clamp((Number(d.mood) || 75) + 18, 0, 100);
    }
  } else if (landmarkId === 'jade_pavilion') {
    details.wateredTiles = waterLanding(game);
  } else if (landmarkId === 'frost_monolith') {
    if (game.sectFormation && typeof game.sectFormation === 'object' && Number.isFinite(game.sectFormation.maxShield)) {
      game.sectFormation.shield = Math.min(
        game.sectFormation.maxShield,
        (Number(game.sectFormation.shield) || 0) + Math.round(game.sectFormation.maxShield * 0.35)
      );
    }
  } else if (landmarkId === 'abyss_stele') {
    const guardian = spawnAncientGuardianChallenger(game, rec || { tx: 50, ty: 66 }, tier, actorId);
    details.guardianId = guardian.id;
    details.guardianName = guardian.name;
  }
  const rewards = wonderRewards(landmarkId, tier, ores);
  if (!actorId) {
    if (game.consumeCost && Object.keys(ores).length) game.consumeCost(ores);
    else deductCost(game.inv, ores);
    for (const [id, qty] of Object.entries(rewards)) {
      if (landmarkId === 'sword_tomb' && id === 'alloy_plate' && Array.isArray(game.lootDrops) && rec) {
        game.lootDrops.push({ id: 'sword_intent_' + Date.now(), itemId: id, qty, x: rec.x + 26, y: rec.y + 14, layer: 'surface' });
      } else grantItemSafe(game, id, qty);
    }
    applyPersonalRite(game, landmarkId, tier, st.totalRitesCast, details, game.player?.weapon);
  }

  game.audio?.play?.('gong');
  if (rec) {
    game.spawnParticles?.(rec.x, rec.y, def.accent, 20);
    game.effects?.push?.({
      type: 'shockwave',
      x: rec.x,
      y: rec.y,
      radius: 96,
      life: 0.6,
      maxLife: 0.6,
      color: def.color,
    });
  }
  game.addLog?.(`奇观秘仪：发动【${def.sanctuaryTitle}·${def.rite.name}】！`, 'gold');

  return {
    ok: true,
    landmarkId,
    tier,
    cast: st.totalRitesCast,
    ...(actorId ? { grantedBatches: Object.entries(rewards).map(([itemId, quantity]) =>
      ({ itemId, quantity, quality: 'normal', source: 'legacy' })) } : {}),
    riteId: def.rite.id,
    riteName: def.rite.name,
    cooldown: def.rite.cooldownSec,
    details,
  };
}

export function triggerWonderRite(game, landmarkId, opts = {}) {
  if (!game || !WONDER_SANCTUARIES[landmarkId]) {
    return { ok: false, reason: 'invalid_landmark' };
  }
  if (opts?._directHost && CoreRegistry.hasSimulationAuthority(game)) {
    return executeTriggerWonderRiteHost(game, landmarkId);
  }
  return CoreRegistry.dispatchNetCommand(game, 'wonder:trigger_rite', { landmarkId });
}

function executeTeleportToWonderHost(game, landmarkId, actorId = null) {
  if (!game || !game.player) return { ok: false, reason: 'no_player' };
  const actor = actorId && game.multiplayer?.remotePlayers?.find(r => r.playerId === actorId);
  const activeLayer = (actorId ? actor?.layer : game.activeLayer) || 'surface';
  if (['siege', 'realm', 'space'].includes(activeLayer) || (!actorId && game.spaceBattle?.active)) {
    game.toast?.('当前正处于激战或秘境空间，无法引导灵脉传送阵枢！', 'warn');
    return { ok: false, reason: 'in_battle' };
  }

  const st = ensureWorldDepthState(game);
  const surface = game.worlds?.surface;
  if (!surface) return { ok: false, reason: 'no_surface_world' };

  let destSpot = null;
  let destTitle = '';
  let destColor = '#38f9d7';

  if (landmarkId === 'sect_home' || landmarkId === 'capital') {
    const mods = getWonderPassiveModifiers(game);
    if (mods.restoredCount <= 0 && (actorId || !game._devGodMode)) {
      game.toast?.('需至少将 1 座奇观修缮至初阶以上，方可贯通宗门灵脉传送网！', 'warn');
      return { ok: false, reason: 'no_restored_wonder' };
    }
    const ctr = typeof World.getSafeZoneCenter === 'function'
      ? World.getSafeZoneCenter(surface)
      : { tx: surface.spawnX || 44, ty: surface.spawnY || 44 };
    destSpot = findSafePassableNear(surface, ctr.tx, ctr.ty, 0, 4);
    destTitle = '太初本宗核心';
  } else {
    const def = WONDER_SANCTUARIES[landmarkId];
    if (!def) return { ok: false, reason: 'invalid_landmark' };
    const tier = st.tiers[landmarkId] || 0;
    if (tier < 1 && (actorId || !game._devGodMode)) {
      game.toast?.(`【${def.name}】尚未修缮灵脉阵基（需达初阶以上方可传送）！`, 'warn');
      return { ok: false, reason: 'not_restored' };
    }
    const rec = findLandmarkRecord(game, landmarkId);
    destSpot = findSafePassableNear(surface, rec.tx, rec.ty, 1, 4);
    destTitle = `${def.name}（${def.sanctuaryTitle}）`;
    destColor = def.color;
  }

  const result = { ok: true, targetId: landmarkId, ...destSpot, destTitle, destColor };
  if (!actorId) applyTeleport(game, result);
  return result;
}

function applyTeleport(game, destSpot) {
  const { destTitle, destColor } = destSpot;
  if (!game.player || !Number.isFinite(destSpot.x) || !Number.isFinite(destSpot.y)) return;
  game.player.researchingBench = null;
  if (game.activeLayer !== 'surface') {
    game.activeLayer = 'surface';
  }
  game.player.x = destSpot.x;
  game.player.y = destSpot.y;
  game.player.vx = 0;
  game.player.vy = 0;
  if (game.surfacePos && typeof game.surfacePos === 'object') {
    game.surfacePos.x = destSpot.x;
    game.surfacePos.y = destSpot.y;
  }
  if (game.camera && typeof game.camera === 'object') {
    game.camera.x = destSpot.x;
    game.camera.y = destSpot.y;
  }

  game.audio?.play?.('gong');
  game.spawnParticles?.(destSpot.x, destSpot.y, destColor, 18);
  game.effects?.push?.({
    type: 'shockwave',
    x: destSpot.x,
    y: destSpot.y,
    radius: 72,
    life: 0.48,
    maxLife: 0.48,
    color: destColor,
  });
  game.toast?.(`灵脉缩地成寸！已传送抵达【${destTitle}】！`, 'good');
}

export function teleportToWonder(game, landmarkId, opts = {}) {
  if (!game || !landmarkId) return { ok: false, reason: 'invalid_landmark' };
  if (opts?._directHost && CoreRegistry.hasSimulationAuthority(game)) {
    return executeTeleportToWonderHost(game, landmarkId);
  }
  return CoreRegistry.dispatchNetCommand(game, 'wonder:teleport', { landmarkId });
}

function finishTrialReward(game, cult) {
  if (Number.isFinite(game.player?.cult)) {
    game.player.cult += Math.round(cult * getWonderPassiveModifiers(game).combatCultMult);
  }
  game.toast?.('【古神试炼大捷】已斩灭太虚镇碑战灵，获赐【秘境阵芯】与【首领魂核】！', 'good');
}

function claimDefeatedTrial(game, st, dt) {
  st._claimDelay = Math.max(0, (st._claimDelay || 0) - dt);
  if (st._claimDelay > 0 || st._claimInFlight) return;
  const tr = st.activeTrials.find(t => t.defeated && t.actorId && t.actorId === game.multiplayer?.playerId);
  if (!tr) return;
  st._claimDelay = 1;
  const req = CoreRegistry.dispatchNetCommand(game, 'wonder:claim_trial', { enemyId: tr.enemyId }, {
    onAck() { st._claimInFlight = false; },
  });
  st._claimInFlight = Boolean(req.pending);
}

export function updateWonderSanctuaries(game, dt) {
  if (!game || typeof game !== 'object') return null;
  const safeDt = clamp(Number(dt) || 0, 0, 0.5);
  const st = ensureWorldDepthState(game);
  if (!st) return null;

  for (const id of WONDER_ORDER) {
    if (st.riteCooldowns[id] > 0) {
      st.riteCooldowns[id] = Math.max(0, st.riteCooldowns[id] - safeDt);
    }
    if (st.activeRites[id] > 0) {
      st.activeRites[id] = Math.max(0, st.activeRites[id] - safeDt);
    }
  }

  // 衰减重装巨怪裂地焦痕计时
  if (st.recentSlamCraters.length > 0 && safeDt > 0) {
    for (let i = st.recentSlamCraters.length - 1; i >= 0; i--) {
      st.recentSlamCraters[i].timer -= safeDt;
      if (st.recentSlamCraters[i].timer <= 0) {
        st.recentSlamCraters.splice(i, 1);
      }
    }
  }

  const mods = getWonderPassiveModifiers(game);
  syncLegacyWonderFlags(game);

  // 发电与用电比由工厂电网统一重算，独立增减会在同一帧重复计入。
  const p = game.player;
  if (p && safeDt > 0) {
    if (mods.qiRegenBonus > 0 && Number.isFinite(p.qi)) {
      const effMaxQi = Math.round((Number(p.maxQi) || 100) * mods.maxQiMult);
      if (p.qi < effMaxQi) {
        p.qi = Math.min(effMaxQi, p.qi + mods.qiRegenBonus * safeDt);
      }
    }
    if (mods.cultAuraBonus > 0 && Number.isFinite(p.cult)) {
      p.cult += safeDt * (1.8 + (Number(p.realm) || 0) * 0.9) * (1 + mods.cultAuraBonus);
    }
    if (mods.summerHeatwaveProtected) {
      if ((p.heatTimer || 0) > 0) p.heatTimer = 0;
      if ((p.overheatTimer || 0) > 0) p.overheatTimer = 0;
    }
    if (mods.winterColdSnapProtected) {
      if ((p.coldTimer || 0) > 0) p.coldTimer = 0;
      if ((p.frostbiteTimer || 0) > 0) p.frostbiteTimer = 0;
    }
  }

  // 3) 蟠桃灵根圣境：门人心情温养 + 0.5s 节流灵田生长加速
  if (!CoreRegistry.hasSimulationAuthority(game)) {
    if (st.activeTrials.length) claimDefeatedTrial(game, st, safeDt);
    return mods;
  }
  if (safeDt > 0 && mods.colonistMoodBonus > 0 && Array.isArray(game.disciples)) {
    for (let i = 0; i < game.disciples.length; i++) {
      const d = game.disciples[i];
      if (!d || d.dead) continue;
      const targetFloor = Math.min(98, 65 + mods.colonistMoodBonus * 3);
      if ((Number(d.mood) || 60) < targetFloor) {
        d.mood = Math.min(targetFloor, (Number(d.mood) || 60) + safeDt * 0.45 * mods.colonistMoodBonus);
      }
    }
  }

  if (safeDt > 0 && mods.cropGrowthBonus > 0) {
    st._cropTickAcc += safeDt;
    if (st._cropTickAcc >= 0.5) {
      const pulseDt = st._cropTickAcc;
      st._cropTickAcc = 0;
      const sw = game.worlds?.surface;
      if (sw && typeof World.forEachCropTile === 'function') {
        World.forEachCropTile(sw, (tile) => {
          const c = tile?.crop;
          if (!c || !Number.isFinite(c.growth) || !Number.isFinite(c.maxGrowth)) return;
          if (tile.watered && c.growth < c.maxGrowth) {
            c.growth = Math.min(c.maxGrowth, c.growth + pulseDt * mods.cropGrowthBonus);
          }
        });
      }
    }
  }

  // 4) 幽冥古神石碑【古神试炼】击败监护：确保玩家击败试炼战灵后 100% 稳拿秘境阵芯 + 首领魂核 + 高额修为
  if (st.activeTrials.length > 0) {
    const surfaceEnemies = Array.isArray(game.enemies?.surface) ? game.enemies.surface : [];
    for (let i = st.activeTrials.length - 1; i >= 0; i--) {
      const tr = st.activeTrials[i];
      if (!tr || tr.settled) {
        st.activeTrials.splice(i, 1);
        continue;
      }
      const found = surfaceEnemies.find(e => e && (e.id === tr.enemyId || e.netId === tr.enemyId));
      // A missing enemy may be outside the last sync radius during host migration.
      if (found?.hp <= 0) tr.defeated = true;
      if (!tr.defeated || (tr.actorId && tr.actorId !== game.multiplayer?.playerId)) continue;
      tr.settled = true;
      st.activeTrials.splice(i, 1);
      grantItemSafe(game, 'realm_core', 1);
      grantItemSafe(game, tr.coreId, 1);
      finishTrialReward(game, tr.cult);
    }
  }

  return mods;
}

// 设备与阵枢铭牌随实景建筑绘制，此层只给近处玩家留下当前作业或秘仪状态。
export function renderWonderSanctuaryOverlay(ctx,game,camera=null) {
  if (!ctx || !game || (game.activeLayer && game.activeLayer!=='surface')) return;
  ctx.save();
  for (const lm of game.worlds?.surface?.landmarks||[]) {
    if (lm && WONDER_ORDER.includes(lm.id)) readout(ctx,game,lm,WONDER_SANCTUARIES[lm.id],camera);
  }
  ctx.restore();
}

// ============================================================================
// 5. 地表 <-> 近地轨道 <-> 四大实景深空航区 一体化浑天星枢仪 UI (消除多层空盒割裂)
// ============================================================================

export const ASTROLABE_TOWN_FALLBACKS = Object.freeze([
  Object.freeze({
    id: 'qingyun_town',
    name: '青云镇',
    subtitle: '田园集市与古井商镇',
    dx: 36,
    dy: -8,
    npcName: '镇长·林伯',
    services: ['四季商摊', '招募农工', '古井歇脚'],
  }),
  Object.freeze({
    id: 'ironforge_city',
    name: '铁炉堡',
    subtitle: '重工城防与百炼钢城',
    dx: -44,
    dy: -16,
    npcName: '铸造总管·铁山',
    services: ['军备矿材', '招募铁甲精兵', '巨兽悬赏情报'],
  }),
  Object.freeze({
    id: 'herb_valley',
    name: '百草药谷',
    subtitle: '天然温泉与丹药圣谷',
    dx: -28,
    dy: 36,
    npcName: '药谷长老·白芷',
    services: ['免费沐泉疗伤', '丹草秘药', '招募丹谷药师'],
  }),
  Object.freeze({
    id: 'frost_citadel',
    name: '北境雪城',
    subtitle: '极北冰原边防要塞',
    dx: 8,
    dy: -56,
    npcName: '镇北都尉·萧寒',
    services: ['太古巨兽悬赏', '招募北境锐士', '边关军械'],
  }),
  Object.freeze({
    id: 'ember_port',
    name: '赤炎港城',
    subtitle: '沧澜远航水陆商港',
    dx: 52,
    dy: 42,
    npcName: '港城掌柜·海万金',
    services: ['远洋大宗商贸', '招募港城水手', '沧海巨兽线索'],
  }),
]);

export const ASTROLABE_STRONGHOLD_THEMES = Object.freeze({
  xuantian: Object.freeze({
    archName: '万剑峰玉石剑城',
    dx: 54,
    dy: -46,
    lootPills: ['纯化灵石', '剑修精锐军备', '朝贡分舵灵税'],
  }),
  mojia: Object.freeze({
    archName: '青铜齿轮机关城',
    dx: 68,
    dy: 10,
    lootPills: ['符篆芯片', '青铜机关核', '雷电城防图纸'],
  }),
  chiyan: Object.freeze({
    archName: '火山焦土钢铁堡',
    dx: -56,
    dy: 44,
    lootPills: ['精铁锭', '灵能弹药箱', '重炮攻坚模块'],
  }),
  baigu: Object.freeze({
    archName: '血月骨塔尸坛',
    dx: 24,
    dy: 62,
    lootPills: ['原灵矿', '高额实战修为', '净除尸潮策源'],
  }),
  cybertianting: Object.freeze({
    archName: '霓虹浮空天门',
    dx: 76,
    dy: 58,
    lootPills: ['天工机甲核', '星辰合金板', '飞升星核贡品'],
  }),
  qingyun: Object.freeze({
    archName: '鎏金石砌商堡',
    dx: -38,
    dy: -38,
    lootPills: ['灵石币车队', '灵稻商路', '商盟特产朝贡'],
  }),
});

const SPACE_SECTOR_MECHANICS = Object.freeze({
  asteroid_belt: Object.freeze({
    orbitRx: 132,
    orbitRy: 62,
    angleDeg: -34,
    pills: ['碎岩激光开矿', '牵引光束吸舱', '玄武采矿船产量翻倍', '碎星海盗伏击'],
    loot: '玄铁原矿 · 赤铜原矿 · 纯化灵石 · 虚空结晶',
  }),
  derelict_graveyard: Object.freeze({
    orbitRx: 162,
    orbitRy: 84,
    angleDeg: 26,
    pills: ['古舰黑匣读条打捞', '回收芯片与机甲核', '拖回无主古护卫舰'],
    loot: '符篆芯片 · 天工机甲核 · 失落古仙舟舰体',
  }),
  trade_starport: Object.freeze({
    orbitRx: 112,
    orbitRy: 50,
    angleDeg: -142,
    pills: ['旋转八角和平星环港', '灵石币直购现成主力舰', '战地修船与溢价卖矿'],
    loot: '六型现成星际战舰 · 矿石高价变现',
  }),
  blockade_fleet: Object.freeze({
    orbitRx: 186,
    orbitRy: 98,
    angleDeg: 146,
    pills: ['全员护航编队实名参战', '迎战高轨封锁主力母舰', '破除母星轨道封锁'],
    loot: '虚空结晶 · 星辰合金板 · 海量灵币与修为',
  }),
});

function ensureAstrolabeStyle() {
  if (typeof document === 'undefined' || document.getElementById('ls-unified-astrolabe-style')) return;
  const st = document.createElement('style');
  st.id = 'ls-unified-astrolabe-style';
  st.textContent = `
.ls-astrolabe-root{display:flex;flex-direction:column;gap:10px;color:#e6dec8;font-family:"Microsoft YaHei","PingFang SC",sans-serif}
.ls-astro-topbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:linear-gradient(90deg,rgba(8,19,28,.96),rgba(13,26,38,.96));border:1px solid rgba(200,155,60,.48);border-radius:6px}
.ls-astro-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:4px;font-size:11.5px;background:rgba(15,28,42,.88);border:1px solid rgba(148,163,184,.3);color:#cbd5e1;white-space:nowrap}
.ls-astro-pill.ok{border-color:rgba(56,249,215,.55);color:#7de8d2;background:rgba(13,42,44,.72)}
.ls-astro-pill.gold{border-color:rgba(250,204,21,.6);color:#fef08a;background:rgba(48,36,12,.72)}
.ls-astro-pill.warn{border-color:rgba(251,146,60,.45);color:#fdba74}
.ls-astro-stage{display:grid;grid-template-columns:minmax(320px,1.06fr) minmax(340px,1fr);gap:10px;align-items:stretch}
@media (max-width:960px){.ls-astro-stage{grid-template-columns:1fr}}
.ls-astro-pane{display:flex;flex-direction:column;gap:8px;padding:10px 12px;background:radial-gradient(circle at 50% 42%,rgba(16,38,52,.92),rgba(7,15,24,.97));border:1px solid rgba(87,196,173,.38);border-radius:6px;position:relative;overflow:hidden}
.ls-astro-pane-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
.ls-astro-pane-title{font-size:13.5px;font-weight:700;color:#f6d98e;letter-spacing:.4px}
.ls-astro-legend{display:flex;flex-wrap:wrap;gap:8px;font-size:10.5px;color:#94a3b8}
.ls-astro-radar-svg{width:100%;height:auto;max-height:332px;display:block;background:radial-gradient(circle at 50% 50%,rgba(18,48,58,.45),rgba(6,13,20,.92));border:1px solid rgba(56,249,215,.22);border-radius:5px;user-select:none}
.ls-astro-node{cursor:pointer;transition:filter .15s ease}
.ls-astro-node:hover{filter:brightness(1.28) drop-shadow(0 0 5px rgba(250,204,21,.65))}
.ls-astro-orbit-svg{width:100%;height:auto;max-height:142px;display:block;background:radial-gradient(circle at 18% 50%,rgba(22,56,68,.5),rgba(5,10,18,.95));border:1px solid rgba(56,189,248,.26);border-radius:5px;user-select:none}
.ls-astro-hangar-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;max-height:186px;overflow-y:auto;padding-right:2px}
@media (max-width:560px){.ls-astro-hangar-grid{grid-template-columns:1fr}}
.ls-astro-ship-card{padding:6px 8px;background:rgba(11,20,33,.92);border:1px solid rgba(148,163,184,.26);border-radius:5px;display:flex;flex-direction:column;gap:4px}
.ls-astro-ship-btns{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}
.ls-astro-ship-btns button{font-size:10px;padding:2px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ls-astro-dock{padding:10px 14px;background:linear-gradient(180deg,rgba(18,24,34,.96),rgba(10,14,22,.98));border:1.5px solid rgba(212,166,82,.58);border-radius:6px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
.ls-astro-dock-info{flex:1;min-width:260px;display:flex;flex-direction:column;gap:5px}
.ls-astro-dock-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ow-mode{display:flex;align-items:center;gap:8px}
.ow-mode button{padding:2px 1px;font-size:13px;font-family:inherit;font-weight:700;color:#94b6c4;border:none;border-bottom:2px solid transparent;background:none;cursor:pointer}
.ow-mode button:hover,.ow-mode button:focus-visible{color:#eafffb}
.ow-mode button[aria-pressed="true"]{border-color:#efce80;color:#ffe19a}
.ow-readout{display:flex;align-items:center;gap:4px 6px;flex-wrap:wrap}
.ow-readout b{font-size:14px}
.ow-material{display:inline-flex;align-items:center;gap:2px;font-size:11.5px;color:#9aebce;font-variant-numeric:tabular-nums}
.ow-material img,.ls-orbit-world image{image-rendering:pixelated}
.ow-short{color:#f7af82}
.ow-purpose{font-size:12px;color:#d6e7eb}
.ls-orbit-flow{animation:ls-orbit-haul 1s linear infinite}
@keyframes ls-orbit-haul{to{stroke-dashoffset:-26}}
@media(prefers-reduced-motion:reduce){.ls-orbit-flow{animation:none}}
@media(max-width:1120px){.ow-mode button{font-size:12px}.ow-readout .ls-astro-pill{font-size:11px;padding:1px 3px}}
.ow-hull-head{display:flex;align-items:center;gap:6px;width:100%;border:0;background:none;padding:0;font:inherit;cursor:pointer;text-align:left}
.ow-hull-head:hover,.ow-hull-head:focus-visible{filter:brightness(1.25)}
.ls-astro-ship-card:has(.ow-hull-head[aria-pressed="true"]){border-color:#edcc80;box-shadow:inset 0 0 10px #b27c362c}
.ls-astro-ship-card .ow-ready{color:#91efcf;border-color:#4d8978}
.ow-stat{font-size:11px;color:#baccdc}
.ow-formula{display:flex;align-items:center;gap:5px;font-size:11px;flex-wrap:wrap}
.ow-saving{color:#9be4bf}
.ow-formula img{width:17px;height:17px}
#modalBody .ls-astro-dock-info.ow-hull-info{gap:2px}
#modalBody .ls-astro-dock:has(.ow-hull-info) .ls-astro-dock-actions{max-width:34%}
@media(max-width:1110px){.ow-formula{gap:2px}.ow-formula .ow-material{font-size:10.5px}}
.ow-hull-head img{width:56px;height:28px;image-rendering:pixelated;background:#060b14;border:1px solid #27495c;border-radius:3px}
.ow-hull-title{display:flex;align-items:center;justify-content:space-between;gap:3px;font-size:11.5px;line-height:15px;color:#f9e794;white-space:nowrap}
.ow-hull-title span{font-size:11px;color:#9beade}
.ow-hull-role{white-space:nowrap;line-height:13px;font-size:10.5px;color:#9edfe6}
.ow-hull-role small{font-size:inherit}
#modalBody .ls-astro-hangar-grid{max-height:244px;scroll-snap-type:y proximity}
#modalBody .ls-astro-ship-card{min-width:0;scroll-snap-align:start}
@media(min-width:961px) and (max-height:820px){
  #modalBody .ls-astro-ship-card{padding:4px 6px;gap:3px}
  #modalBody .ls-astro-hangar-grid{gap:4px}
}
@media(min-width:961px) and (max-height:680px){
  #modalBody .ls-astro-ship-card{padding:2px 5px;gap:2px}
  #modalBody .ls-astro-hangar-grid{gap:3px}
  #modalBody .ls-astro-ship-btns button{line-height:14px}
}
@media(max-width:1110px){
  .ow-hull-role small{display:none}
  .ow-hull-title{font-size:11px}
  .ow-hull-head img{width:48px;height:25px}
}
.ls-astro-tag{display:inline-block;padding:1px 7px;border-radius:3px;font-size:10.5px;background:rgba(56,189,248,.14);border:1px solid rgba(56,189,248,.4);color:#bae6fd}
`;
  document.head.appendChild(st);
}

function collectPlanetaryEntities(game) {
  const surface = game?.worlds?.surface || null;
  const ctr = surface && typeof World.getSafeZoneCenter === 'function'
    ? World.getSafeZoneCenter(surface)
    : { tx: surface?.spawnX || 44, ty: surface?.spawnY || 44 };

  // 1) 5 座地表实体城镇
  const rawTowns = Array.isArray(surface?.towns) && surface.towns.length > 0
    ? surface.towns
    : ASTROLABE_TOWN_FALLBACKS.map((t) => ({
      ...t,
      cx: ctr.tx + t.dx,
      cy: ctr.ty + t.dy,
      worldX: (ctr.tx + t.dx + 0.5) * TILE_SIZE,
      worldY: (ctr.ty + t.dy + 0.5) * TILE_SIZE,
    }));
  const towns = rawTowns.slice(0, 5).map((tw, idx) => {
    const fb = ASTROLABE_TOWN_FALLBACKS.find((f) => f.id === tw.id) || ASTROLABE_TOWN_FALLBACKS[idx] || ASTROLABE_TOWN_FALLBACKS[0];
    const tx = Number.isFinite(tw.cx) ? tw.cx : (ctr.tx + fb.dx);
    const ty = Number.isFinite(tw.cy) ? tw.cy : (ctr.ty + fb.dy);
    return {
      id: tw.id || fb.id,
      name: tw.name || fb.name,
      subtitle: tw.subtitle || fb.subtitle,
      npcName: tw.npcName || fb.npcName,
      services: fb.services,
      tx,
      ty,
      dx: tx - ctr.tx,
      dy: ty - ctr.ty,
      x: tx * TILE_SIZE + 16,
      y: ty * TILE_SIZE + 16,
    };
  });

  // 2) 7 座三阶圣境奇观
  const wonders = getWonderSanctuarySummary(game).list.map((w) => ({
    ...w,
    dx: w.tx - ctr.tx,
    dy: w.ty - ctr.ty,
  }));

  // 再访依赖原始城池引用，优先使用可持久化的九州城籍。
  const layer0 = game?.settlements?.length ? game.settlements : game?.cosmos?.layers?.[0]?.length
    ? game.cosmos.layers[0] : INITIAL_SETTLEMENTS;
  const nonPlayer = layer0.filter((s) => s && s.id !== 'capital' && !s.isHome);
  const preferredOrder = ['xuantian', 'mojia', 'chiyan', 'baigu', 'cybertianting', 'qingyun'];
  const picked = [];
  for (const pid of preferredOrder) {
    const hit = nonPlayer.find((s) => s.id === pid);
    if (hit) picked.push(hit);
  }
  for (const s of nonPlayer) {
    if (picked.length >= preferredOrder.length) break;
    if (!picked.includes(s)) picked.push(s);
  }
  const strongholds = picked.slice(0, preferredOrder.length).map((st) => {
    const theme = ASTROLABE_STRONGHOLD_THEMES[st.id] || {
      archName: '重甲护城要塞',
      dx: ((Number(st.x) || 300) - 260) * 0.28,
      dy: ((Number(st.y) || 300) - 280) * 0.28,
      lootPills: ['城防物资', '每日朝贡税收'],
    };
    const conquered = st.faction === 'player' || Boolean(st._capturedByPlayer);
    const isTributeBranch = conquered && st.outpostMode === 'tribute_branch';
    return {
      id: st.id,
      rawSettlement: st,
      name: st.name,
      faction: st.faction,
      factionName: FACTIONS?.[st.faction]?.name || st.faction,
      archName: theme.archName,
      garrison: Number(st.garrison) || 20,
      tax: Number(st.tax ?? 75),
      specialty: st.specialty || '军备灵材',
      relation: Number(st.relation) || 0,
      color: st.color || '#ef4444',
      conquered,
      isTributeBranch,
      lootPills: theme.lootPills,
      dx: theme.dx,
      dy: theme.dy,
    };
  });

  // Installed facilities, construction sites and shared planetary works use real surface positions.
  const fac = StarportIndustry.scanSurfaceAerospaceFacilities(game);
  const megas = placeFacilities(game, null, fac, ctr, true);
  return { ctr, fac, towns, wonders, strongholds, frontier: frontierLocations(game,ctr), megas };
}

function resolveSpaceBattleLauncher(ui, game, explicitFn) {
  if (typeof explicitFn === 'function') return explicitFn;
  if (typeof ui?._startSpaceBattleFn === 'function') return ui._startSpaceBattleFn;
  if (typeof game?.startSpaceBattle === 'function') return game.startSpaceBattle.bind(game);
  if (typeof game?.startSiege === 'function') {
    return (g, pseudoNode, scaleIndex) => g.startSiege(pseudoNode, scaleIndex);
  }
  return null;
}

/**
 * 渲染【地表疆域 <-> 近地轨道星港 <-> 四大实景深空航区】一体化浑天星枢仪
 * 彻底消除多层空洞宇宙盒叠套与地表航天巨构不可见的割裂感
 */
export function renderUnifiedSpaceAstrolabe(ui, bodyEl, startSpaceBattleFn = null) {
  if (!bodyEl || typeof document === 'undefined') return null;
  ensureAstrolabeStyle();

  const g = ui?.game || (typeof window !== 'undefined' ? window.game : null);
  if (!g) return null;
  if (typeof startSpaceBattleFn === 'function' && ui) {
    ui._startSpaceBattleFn = startSpaceBattleFn;
  }

  const st = ensureWorldDepthState(g);
  const starportState = StarportIndustry.ensureStarportState(g);
  const fleetSummary = StarportIndustry.getFleetSummary(g);
  const planetary = collectPlanetaryEntities(g);
  const activeCount = planetary.megas.filter(m=>m.powered).length;
  const buildingCount = planetary.megas.filter(m=>m.building).length;
  const outageCount = planetary.megas.length - buildingCount - activeCount;

  const realmIdx = Math.max(0, Math.floor(Number(g.player?.realm) || 0));
  const realmName = REALMS?.[realmIdx]?.name || `第${realmIdx + 1}境`;
  const canBodyCrossSpace = realmIdx >= 6 || Boolean(g._devGodMode);
  const pTx = Math.floor((Number(g.player?.x) || planetary.ctr.tx * TILE_SIZE) / TILE_SIZE);
  const pTy = Math.floor((Number(g.player?.y) || planetary.ctr.ty * TILE_SIZE) / TILE_SIZE);
  const layerLabel = g.activeLayer === 'cavern' ? '地脉深窟' : g.activeLayer === 'siege' ? '要塞前线' : '九州地表';

  if (!ui._astrolabeSelection || !ui._astrolabeSelection.id) {
    ui._astrolabeOrbit = false;
    const firstRestored = planetary.wonders.find((w) => w.tier >= 1) || planetary.wonders[0];
    ui._astrolabeSelection = firstRestored
      ? { kind: 'wonder', id: firstRestored.id }
      : { kind: 'space_zone', id: 'asteroid_belt' };
  }
  if (ui._astrolabeSelection.kind === 'megastructure' &&
      !planetary.megas.some(m => m.id === ui._astrolabeSelection.id)) {
    ui._astrolabeSelection = {kind: 'sect_base', id: 'sect_home'};
  }
  if (ui._astrolabeSelection.kind === 'works_plan') {
    const done = planetary.megas.find(m=>m.kind === ui._astrolabeSelection.id);
    if (done) ui._astrolabeSelection = {kind:'megastructure',id:done.id};
  }
  const sel = ui._astrolabeSelection;
  const orbital = !!ui._astrolabeOrbit;
  const scrollTop = bodyEl.querySelector('#lsAstroHangarGrid')?.scrollTop || 0;

  const existing = bodyEl.querySelector('.ls-astrolabe-root');
  const root = existing || document.createElement('div');
  root.className = 'ls-astrolabe-root';
  root.innerHTML = '';

  const rerender = () => {
    renderUnifiedSpaceAstrolabe(ui, bodyEl, startSpaceBattleFn);
  };
  const pick = (kind, id) => {
    ui._astrolabeSelection = {kind, id};
    g.audio?.play?.('click');
    rerender();
  };
  const switchMap = (next) => {
    if (orbital === next) return;
    ui._astrolabeOrbit = next;
    if (next && sel.kind !== 'megastructure' && sel.kind !== 'space_zone') {
      const site = planetary.megas.find(m=>m.flight) || planetary.megas.find(m=>m.building) || planetary.megas[0];
      if (site) return pick('megastructure',site.id);
      return pick('orbital_port','orbital_port');
    }
    if (!next && (sel.kind === 'orbital_port' || sel.kind === 'works_plan')) return pick('sect_base','sect_home');
    pick(sel.kind,sel.id);
  };

  // =========================================================================
  // 1) 顶部浑天星枢状态总栏（坐标 · 三大地表航天巨构 [已建/未建] · 舰队数 · 化神渡虚特权）
  // =========================================================================
  const topBar = document.createElement('div');
  topBar.className = 'ls-astro-topbar';
  const portTitles = ['未建锚站', 'Lv.1 近地锚站', 'Lv.2 零重力船港', 'Lv.3 武装星环母港'];
  topBar.innerHTML = `
    <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
      <span class="ls-astro-pill gold">沧澜母星·${escHtml(layerLabel)} (${pTx}, ${pTy})</span>
      <span class="ls-astro-pill ${activeCount?'ok':''}">工程运转 ${activeCount}</span>
      ${buildingCount?'<span class="ls-astro-pill gold">在建 '+buildingCount+'</span>':''}
      ${outageCount?'<span class="ls-astro-pill warn">待供电 '+outageCount+'</span>':''}
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
      <span class="ls-astro-pill ok">${portTitles[starportState.orbitalStarportLevel]} · <b>${fleetSummary.totalShips} 艘</b></span>
      <span class="ls-astro-pill ${canBodyCrossSpace ? 'gold' : 'warn'}">${canBodyCrossSpace ? '化神期 · 肉身渡虚' : `${escHtml(realmName)} · ${fleetSummary.totalShips ? '乘舰入轨' : '商港接驳免费'}`}</span>
    </div>
  `;
  if (st.compassTarget) {
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'btn-secondary btn-sm';
    cancel.textContent = '取消追踪';
    cancel.addEventListener('click', () => {
      st.compassTarget = null;
      g.astrolabeCompassTarget = null;
      rerender();
    });
    topBar.firstElementChild?.append?.(cancel);
  }
  root.appendChild(topBar);

  // =========================================================================
  // 2) 主体左右贯通天体仪舞台（零空盒叠套：左内圈九州地表雷达 <-> 天梯光轨 <-> 右外圈轨道星港与四大深空航区）
  // =========================================================================
  const stage = document.createElement('div');
  stage.className = 'ls-astro-stage';

  // ---------------- 左舞台：九州地表疆域与七大圣境 SVG 雷达盘 ----------------
  const leftPane = document.createElement('div');
  leftPane.className = 'ls-astro-pane';

  leftPane.innerHTML = `
    <div class="ls-astro-pane-head">
      <div class="ow-mode">
        <button type="button" data-planet-mode="terrain" aria-pressed="${!orbital}">地表舆图</button>
        <button type="button" data-planet-mode="orbit" aria-pressed="${orbital}">母星轨道</button>
      </div>
      <div class="ls-astro-legend">
        <span style="color:#90e9d3">巨构 ${planetary.megas.length}</span>
        ${orbital?'<span style="color:#c6d2db">虚线为图纸</span>':`
        <span style="color:#ffdda6">圣境 ${planetary.wonders.filter(w=>w.tier).length}/7</span>
        <span style="color:#ffb69d">收复 ${planetary.strongholds.filter(c=>c.conquered).length}/${planetary.strongholds.length}</span>`}
      </div>
    </div>
    ${orbital ? renderOrbit(g,planetary,sel,fleetSummary) : renderAtlas(g,planetary,sel,getLandmarkSprite,SiegeView.siegeEmblem)}
  `;

  leftPane.querySelectorAll('[data-planet-mode]').forEach(button=>
    button.addEventListener('click',()=>switchMap(button.dataset.planetMode==='orbit')));

  // ---------------- 右舞台：近地轨道星港 & 四大非换皮实景深空航区 ----------------
  const rightPane = document.createElement('div');
  rightPane.className = 'ls-astro-pane';

  const upCost = StarportIndustry.getOrbitalStarportUpgradeCost(starportState.orbitalStarportLevel, fleetSummary.facilities);
  const upCostTxt = upCost ? formatCostText(upCost, g.ITEMS || ITEMS) : '已满级';

  rightPane.innerHTML = `
    <div class="ls-astro-pane-head">
      <span class="ls-astro-pane-title">近地航线</span>
      <div style="display:flex;gap:6px;align-items:center;">
        ${upCost ? `<button type="button" class="btn-primary btn-sm" id="lsAstroUpOrbitalPortBtn" title="耗材：${escHtml(upCostTxt)}">扩建轨道星港 (Lv.${starportState.orbitalStarportLevel + 1})</button>` : '<span class="ls-astro-tag">三级武装母港已满级</span>'}
      </div>
    </div>

    ${orbitRoutes(g,StarportIndustry.SPACE_ZONES,sel,planetary.megas)}

    <!-- 轨道机库船台：六型设计星舰像素缩略徽章 + 三途径造舰/直购 -->
    <div style="font-size:11.5px;color:#cbd5e1;display:flex;justify-content:space-between;align-items:center;">
      <span title="护盾加成 +${fleetSummary.totalShieldBonus} · 舰体加成 +${fleetSummary.totalHullBonus}"><b>星港机库</b>
        ${fleetSummary.fleet.length ? `<button type="button" id="lsFleetDesk" class="fleet-open">${fleetSummary.damaged.length?'检修 '+fleetSummary.damaged.length+' 艘 · ':''}挂帅与装配</button>
          <span class="fleet-current">${fleetSummary.command?escHtml(fleetSummary.command.name):'原旗舰'}</span>` : ' · 造舰后可挂帅'}</span>
      <span style="color:#fde68a;">灵石币：${Math.floor(Number(g.inv?.credits) || 0)}</span>
    </div>
    <div class="ls-astro-hangar-grid" id="lsAstroHangarGrid"></div>
  `;

  rightPane.querySelector('#lsAstroUpOrbitalPortBtn')?.addEventListener('click', () => {
    StarportIndustry.orderStarship(g, 'upgrade');
    rerender();
  });

  for (const pane of [leftPane,rightPane]) pane.querySelectorAll('.ls-astro-node').forEach((nodeEl) => {
    nodeEl.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        nodeEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      }
    });
    nodeEl.addEventListener('click', () => pick(nodeEl.dataset.kind,nodeEl.dataset.id));
  });

  const hangarGrid = rightPane.querySelector('#lsAstroHangarGrid');
  if (sel.kind==='space_zone') ui._fleetRoute=sel.id;
  rightPane.querySelector('#lsFleetDesk')?.addEventListener('click',()=>{
    const ship=fleetSummary.damaged[0] || fleetSummary.command || fleetSummary.fleet[0];
    if (ship) pick('fleet_refit',ship.uid);
  });
  for (const bp of Object.values(StarportIndustry.STARSHIP_BLUEPRINTS)) {
    const owned = fleetSummary.registered[bp.id] || 0;
    const quote = StarportIndustry.getShipQuote(g,bp.id,fleetSummary.facilities);
    const shipCanvas = StarportIndustry.drawStarshipBlueprintCanvas(bp.id, 72, 36);
    const dataUrl = shipCanvas && typeof shipCanvas.toDataURL === 'function' ? shipCanvas.toDataURL() : '';
    const card = document.createElement('div');
    card.className = 'ls-astro-ship-card';
    const role = bp.role.split('·');
    card.innerHTML = `
      <button type="button" class="ow-hull-head" aria-pressed="${sel.kind==='ship_plan' && sel.id===bp.id}" title="对照配方 · ${escHtml(bp.name+' · '+bp.role)}">
        ${dataUrl ? `<img src="${dataUrl}" alt=""/>` : ''}
        <div style="flex:1;min-width:0">
          <div class="ow-hull-title"><b>${escHtml(bp.name)}</b>${owned?'<span>×'+owned+'</span>':''}</div>
          <div class="ow-hull-role">${role.length>1?'<small>'+escHtml(role[0])+' · </small>':''}${escHtml(role.at(-1).trim())}</div>
        </div>
      </button>
      <div class="ls-astro-ship-btns">
        <button type="button" class="btn-secondary btn-sm ${quote.canSurface?'ow-ready':''}" data-build="surface" title="${escHtml(quote.surfaceHint)}">船坞造</button>
        <button type="button" class="btn-secondary btn-sm ${quote.canOrbital?'ow-ready':''}" data-build="orbital" title="${escHtml(quote.orbitalHint)}">轨道造</button>
        <button type="button" class="${quote.canBuy ? 'btn-primary' : 'btn-secondary'} btn-sm" data-build="buy" title="${escHtml(quote.buyHint)}">${quote.full ? "已满" : quote.canBuy ? "购 "+quote.price : "差 "+quote.shortfall}</button>
      </div>
    `;
    const selectHull = () => pick('ship_plan',bp.id);
    card.querySelector('.ow-hull-head').addEventListener('click',selectHull);
    for (const route of ['surface','orbital','buy']) {
      card.querySelector('[data-build="'+route+'"]').addEventListener('click',()=>{
        const res=StarportIndustry.orderStarship(g,route,bp.id);
        if (!res?.ok) selectHull();
        else if (res.ship?.uid) pick('fleet_refit',res.ship.uid);
        else rerender();
      });
    }
    hangarGrid.appendChild(card);
  }

  stage.append(leftPane, rightPane);
  root.appendChild(stage);
  if (scrollTop) hangarGrid.scrollTop = scrollTop;

  // =========================================================================
  // 3) 底部天枢详勘与一键指令船坞栏 (Bottom Celestial Inspector Dock)
  // =========================================================================
  const dock = document.createElement('div');
  dock.className = 'ls-astro-dock';
  const infoBox = document.createElement('div');
  infoBox.className = 'ls-astro-dock-info';
  const actBox = document.createElement('div');
  actBox.className = 'ls-astro-dock-actions';

  const mkBtn = (label, cls, onClick, opts = {}) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `${cls} btn-sm`;
    b.textContent = label;
    if (opts.title) b.title = opts.title;
    if (opts.disabled) b.disabled = true;
    b.addEventListener('click', onClick);
    return b;
  };

  const trackCompassTo = (targetMeta) => {
    targetMeta.x = (targetMeta.tx + .5) * TILE_SIZE;
    targetMeta.y = (targetMeta.ty + .5) * TILE_SIZE;
    g._trailBearing = null;
    st.compassTarget = targetMeta;
    g.astrolabeCompassTarget = targetMeta;
    ui._trackedSpecies = null;
    const pRefX = Number(g.player?.x) || (planetary.ctr.tx * TILE_SIZE + 16);
    const pRefY = Number(g.player?.y) || (planetary.ctr.ty * TILE_SIZE + 16);
    const comp = getCompass16Text(targetMeta.x - pRefX, targetMeta.y - pRefY);
    ui?.closeModal?.();
    g.toast?.(`罗盘已锁定【${targetMeta.name}】（${comp}）！`, 'good');
  };

  if (sel.kind==='fleet_refit' && fleetSummary.fleet.length) {
    dock.classList.add('fleet-refit');
    StarportIndustry.mountFleetDesk(g,fleetSummary,sel.id,{info:infoBox,act:actBox,pick,zone:ui._fleetRoute});
  } else if (sel.kind === 'ship_plan' && Object.hasOwn(StarportIndustry.STARSHIP_BLUEPRINTS,sel.id)) {
    const quote=StarportIndustry.getShipQuote(g,sel.id,fleetSummary.facilities);
    infoBox.classList.add('ow-hull-info');
    const owned=fleetSummary.fleet.find(v=>v.blueprintId===sel.id);
    if (owned) actBox.appendChild(mkBtn('挂帅与装配','btn-primary',()=>pick('fleet_refit',owned.uid)));
    inspectHull(ui,planetary,StarportIndustry.STARSHIP_BLUEPRINTS[sel.id],quote,{
      info:infoBox,act:actBox,btn:mkBtn,pick:(kind,id)=>{
        if (kind!=='space_zone') ui._astrolabeOrbit=true;
        pick(kind,id);
      },
    });
  } else if (sel.kind === 'frontier') {
    const s=planetary.frontier.find(f=>f.id===sel.id);
    if (!s) {
      ui._astrolabeSelection={kind:'sect_base',id:'sect_home'};
      rerender();
      return;
    }
    const items = Object.entries(s.cost).map(([id,n]) =>
      '<span class="ls-astro-pill">'+(ui._pxIconHtml?.(id,16)||'')+' '+escHtml(ITEMS[id]?.name||id)+' ×'+n+'</span>').join('');
    infoBox.innerHTML='<div class="ls-field-station"><b>'+escHtml(s.name)+'</b>'+
      '<span class="ls-astro-tag">'+(s.done?'已复建':'遗址')+' · '+s.tx+', '+s.ty+'</span>'+
      (s.done?'':'<small>装入行囊</small>'+items)+'</div><div>'+escHtml(s.benefit)+'</div>';
    actBox.appendChild(mkBtn(s.done?'追踪据点':'追踪遗址 · 到场按 F 复建','btn-primary',()=>{
      trackCompassTo({kind:'frontier',id:s.id,name:s.name,tx:s.tx,ty:s.ty});
    }));
  } else if (sel.kind === 'wonder') {
    const w = getWonderSanctuarySummary(g, sel.id) || planetary.wonders[0];
    if (w) {
      const shop = workAt(g,w.id);
      const progress = shop.board ? '第'+shop.board.rank+'段校准中，已走'+shop.board.moves+'步'
        : shop.grade ? shop.line.name+' · '+shop.line.perk+' · 产能 '+shop.stock+'/'+shop.grade+' 批'
        : '到石阶按 F 开工，初修免料';
      infoBox.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <b style="font-size:14px;color:${w.color};">${escHtml(w.name)} · ${escHtml(w.sanctuaryTitle)}</b>
          <span class="ls-astro-tag">${w.tier >= 1 ? `${w.tierRoman}阶圣境 (${escHtml(w.currentTierTitle)})` : '0阶荒古遗迹 (待修缮)'}</span>
          <span style="font-size:11.5px;color:#94a3b8;">${escHtml(w.biomeLabel)} · ${escHtml(w.compassText)}</span>
        </div>
        <div style="font-size:12px;color:#e2e8f0;">${w.tier ? '常驻灵脉增益' : '初阶可得'} <span style="color:#7de8d2;">${escHtml(w.passiveSummary)}</span></div>
        <div style="font-size:12px;color:#ffdfa8;">${escHtml(WORKS[w.id].name)} · ${escHtml(progress)}</div>
        <div style="font-size:11.5px;color:#cbd5e1;">主动奇观秘仪【<b style="color:#fde68a;">${escHtml(w.riteName)}</b>】（180秒冷却）：${escHtml(w.riteDesc)}</div>
      `;

      actBox.appendChild(mkBtn(
        w.canTeleport ? '灵脉传送' : '灵脉传送 (需初阶)',
        w.canTeleport ? 'btn-primary' : 'btn-secondary',
        () => {
          const res = teleportToWonder(g, w.id);
          if (res?.ok) ui?.closeModal?.();
        },
        { disabled: !w.canTeleport, title: '直接通过灵脉传送阵枢瞬移抵达该奇观圣境' }
      ));

      if (w.nextTier) {
        actBox.appendChild(mkBtn(
          `修缮奇观阵枢 (晋升${ROMAN_TIERS[w.nextTier]}阶)`,
          w.canAffordUpgrade ? 'btn-primary' : 'btn-secondary',
          () => {
            upgradeWonderSanctuary(g, w.id);
            rerender();
          },
          { title: `修缮所需灵材：${w.nextUpgradeCostText}` }
        ));
      }

      const riteBtnLabel = w.tier < 1
        ? `发动奇观秘仪 · ${w.riteName} (未修缮)`
        : w.riteReady
          ? `发动奇观秘仪 · ${w.riteName}`
          : `秘仪回充 (${Math.ceil(w.riteCooldown)}s)`;
      actBox.appendChild(mkBtn(
        riteBtnLabel,
        w.riteReady ? 'btn-primary' : 'btn-secondary',
        () => {
          triggerWonderRite(g, w.id);
          rerender();
        },
        { disabled: !w.riteReady, title: w.riteDesc }
      ));

      actBox.appendChild(mkBtn('罗盘锁定方位', 'btn-secondary', () => {
        trackCompassTo({ kind: 'wonder', id: w.id, name: w.name, tx: w.tx, ty: w.ty, x: w.x, y: w.y });
      }));
    }
  } else if (sel.kind === 'stronghold') {
    const sh = planetary.strongholds.find((s) => s.id === sel.id) || planetary.strongholds[0];
    if (sh) SiegeView.drawCityCard(g, sh, infoBox, actBox, mkBtn, rerender);
  } else if (sel.kind === 'town') {
    const tw = planetary.towns.find((t) => t.id === sel.id) || planetary.towns[0];
    if (tw) {
      const pRefX = Number(g.player?.x) || (planetary.ctr.tx * TILE_SIZE + 16);
      const pRefY = Number(g.player?.y) || (planetary.ctr.ty * TILE_SIZE + 16);
      const comp = getCompass16Text(tw.x - pRefX, tw.y - pRefY);
      infoBox.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <b style="font-size:14px;color:#fde68a;">${escHtml(tw.name)}</b>
          <span class="ls-astro-tag">${escHtml(tw.subtitle)}</span>
          <span style="font-size:11.5px;color:#94a3b8;">主事：${escHtml(tw.npcName)} · ${escHtml(comp)}</span>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${tw.services.map((sv) => `<span class="ls-astro-pill ok">${escHtml(sv)}</span>`).join('')}
        </div>
      `;
      actBox.appendChild(mkBtn('罗盘锁定聚落方位', 'btn-primary', () => {
        trackCompassTo({ kind: 'town', id: tw.id, name: tw.name, tx: tw.tx, ty: tw.ty, x: tw.x, y: tw.y });
      }));
    }
  } else if (['megastructure','works_plan','orbital_port'].includes(sel.kind)) {
    inspectProject(ui, planetary, sel, {
      info:infoBox, act:actBox, btn:mkBtn, track:trackCompassTo, pick, upCost,
      upgrade:()=>{ StarportIndustry.orderStarship(g, 'upgrade'); rerender(); },
      switchMap:()=>switchMap(!orbital),
    });
  } else if (sel.kind === 'sect_base') {
    const mods = getWonderPassiveModifiers(g);
    infoBox.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <b style="font-size:14px;color:#38f9d7;">${escHtml(g.sectName || '太初本宗')} · 护山灵脉总枢</b>
        <span class="ls-astro-tag">已贯通奇观圣境 ${mods.restoredCount} / 7 座</span>
      </div>
      <div style="font-size:12px;color:#e2e8f0;">在任意已修缮奇观圣境与本宗核心之间，可随时启动【灵脉传送】瞬间往返。</div>
    `;
    actBox.appendChild(mkBtn(
      mods.restoredCount > 0 ? '灵脉传送回本宗' : '需修缮1座奇观激活传送',
      mods.restoredCount > 0 ? 'btn-primary' : 'btn-secondary',
      () => {
        const res = teleportToWonder(g, 'sect_home');
        if (res?.ok) ui?.closeModal?.();
      },
      { disabled: mods.restoredCount <= 0 }
    ));
  } else {
    // space_zone：四大非换皮深空航区
    const zn = StarportIndustry.SPACE_ZONES[sel.id] || StarportIndustry.SPACE_ZONES.asteroid_belt;
    const trade = zn.id === 'trade_starport' && StarportIndustry.getStarportOreQuote(g,fleetSummary.cargoCapacity);
    const mech = SPACE_SECTOR_MECHANICS[zn.id] || SPACE_SECTOR_MECHANICS.asteroid_belt;
    const launcher = resolveSpaceBattleLauncher(ui, g, startSpaceBattleFn);
    const hasShipAccess = StarportIndustry.hasSpaceTransport(g, zn.id);
    const isFront=zn.id==='blockade_fleet';
    if (isFront) dock.classList.add('ls-space-front');
    else infoBox.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <b style="font-size:14px;color:${zn.color};">${escHtml(zn.name)}</b>
        <span class="ls-astro-tag">${escHtml(zn.badge)} · 危险度 ${zn.danger} 阶</span>
        <span style="font-size:11.5px;color:#fde68a;">${fleetSummary.command?escHtml(fleetSummary.command.name)+' 挂帅':(fleetSummary.totalShips?'原旗舰':fleetSummary.fleet.length?'应急旗舰':'接驳')} · ${fleetSummary.totalShips} 艘 · 货舱 ${fleetSummary.cargoCapacity} 件${trade ? " · 本趟原矿 "+trade.units+" 件可售 "+trade.earned+" 币" : ""}</span>
      </div>
      <div style="font-size:12px;color:#e2e8f0;">${escHtml(zn.desc)}</div>
      <div style="display:flex;flex-wrap:wrap;gap:5px;">
        ${mech.pills.map((pTxt) => `<span class="ls-astro-pill ok">${escHtml(pTxt)}</span>`).join('')}
        <span class="ls-astro-pill gold">产出：${escHtml(mech.loot)}</span>
      </div>
    `;

    StarportIndustry.mountFlightWorkshop?.(g, infoBox, zn.id);
    actBox.appendChild(mkBtn(
      isFront ? (hasShipAccess?'舰队出航':'需造舰或购舰') :
        hasShipAccess ? (zn.id === 'trade_starport' && !fleetSummary.totalShips ? '搭乘商盟接驳船' : '率领编队出征深空') : '需造舰或购入一艘星舰',
      hasShipAccess ? 'btn-primary' : 'btn-secondary',
      () => {
        if (!hasShipAccess) {
          g.toast?.('请先在右侧星港船台制造、轨道组装或用灵石币直购 1 艘星舰，亦可前往【太虚中立自由贸易星港】！', 'warn');
          return;
        }
        if (!launcher) {
          g.toast?.('深空航行引擎正在就绪，请稍候重试。', 'warn');
          return;
        }
        ui?.closeModal?.();
        StarportIndustry.launchSpaceZone(g, zn.id, launcher);
      },
      { title: '驾驶旗舰并率领机库内全部现役护航战舰驶入该深空航区' }
    ));

    actBox.appendChild(mkBtn(
      isFront ? (canBodyCrossSpace?'肉身御剑':'御剑需化神') : canBodyCrossSpace ? '化神肉身横渡直入' : '化神肉身横渡直入 (需化神境)',
      canBodyCrossSpace ? 'btn-primary' : 'btn-secondary',
      () => {
        if (!canBodyCrossSpace) {
          g.toast?.('修为需突破至【化神天尊】方可不借仙舟、肉身横渡太虚深空！', 'warn');
          return;
        }
        if (!launcher) return;
        ui?.closeModal?.();
        StarportIndustry.launchSpaceZone(g, zn.id, launcher, 'body_transcend');
      },
      { disabled: !canBodyCrossSpace, title: '化神天尊专属特权：无需星舰亦可肉身横渡太虚直入四大深空航区' }
    ));
  }

  dock.append(infoBox, actBox);
  root.appendChild(dock);

  if (!existing) {
    bodyEl.appendChild(root);
  }
  return root;
}

// ============================================================================
// 6. CoreRegistry 权威联机命令 / 状态 Buff & SaveMigrator 扩展存档持久化注册
// ============================================================================

function registerWorldDepthModuleHooks() {
  CoreRegistry.registerBuff('wonder_peach_feast', {
    name: '蟠桃盛会灵韵',
    category: 'wonder',
    maxStacks: 1,
    defaultDuration: 240,
    modifiers: {
      qiRegenBonus: 3.2,
      speedMult: 1.08,
    },
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerBuff('wonder_spirit_rain', {
    name: '沧溟甘霖悟道',
    category: 'wonder',
    maxStacks: 1,
    defaultDuration: 180,
    modifiers: {
      qiRegenBonus: 4.0,
    },
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerBuff('wonder_frost_aegis', {
    name: '玄冥寒玉护体',
    category: 'wonder',
    maxStacks: 1,
    defaultDuration: 120,
    modifiers: {
      defBonus: 18,
    },
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerBuff('wonder_void_body_aegis', {
    name: '化神太虚真罡',
    category: 'wonder',
    maxStacks: 1,
    defaultDuration: 120,
    modifiers: {
      defBonus: 24,
      speedMult: 1.18,
      qiRegenBonus: 5.0,
    },
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerNetCommand('wonder:upgrade_sanctuary', {
    domain: 'wonder',
    allowGuest: true,
    rateLimitMs: 120,
    validate: (_game, payload) => Boolean(payload && WONDER_ORDER.includes(payload.landmarkId)),
    syncChannel: 'world_depth',
    prepareGuestEscrow(game, { landmarkId }) {
      const tier = ensureWorldDepthState(game).tiers[landmarkId];
      const spec = WONDER_SANCTUARIES[landmarkId].tiers[tier];
      return spec ? { items: spec.cost, patchPayload: { tier } } : { ok: false, reason: 'max_tier' };
    },
    executeHost: (game, payload, ctx) => executeUpgradeWonderSanctuaryHost(
      game, payload.landmarkId, ctx.isRemoteGuest ? payload : null),
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerNetCommand('wonder:trigger_rite', {
    domain: 'wonder',
    allowGuest: true,
    rateLimitMs: 150,
    validate: (_game, payload) => Boolean(payload && WONDER_ORDER.includes(payload.landmarkId)),
    syncChannel: 'world_depth',
    prepareGuestEscrow(game, { landmarkId }) {
      const tier = ensureWorldDepthState(game).tiers[landmarkId];
      const ores = landmarkId === 'volcano_forge' ? forgeInputs(game.inv, tier) : {};
      return { items: ores, patchPayload: { tier, ores, weapon: game.player?.weapon } };
    },
    executeHost: (game, payload, ctx) => executeTriggerWonderRiteHost(
      game, payload.landmarkId, ctx.isRemoteGuest ? ctx.actorId : null, payload),
    applyAck(game, result, payload) {
      applyPersonalRite(game, payload.landmarkId, result.tier, result.cast, result.details || {}, payload.weapon);
    },
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerNetCommand('wonder:claim_trial', {
    domain: 'wonder',
    syncChannel: 'world_depth',
    executeHost(game, payload, ctx) {
      const trials = ensureWorldDepthState(game).activeTrials;
      const i = trials.findIndex(t => t.defeated && !t.settled && t.actorId === ctx.actorId && t.enemyId === payload.enemyId);
      if (!ctx.isRemoteGuest || i < 0) return { ok: false, reason: 'no_trial_reward' };
      const [tr] = trials.splice(i, 1);
      return { ok: true, cult: tr.cult, grantedBatches: [
        { itemId: 'realm_core', quantity: 1 }, { itemId: tr.coreId, quantity: 1 },
      ] };
    },
    applyAck(game, result) { finishTrialReward(game, result.cult); },
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerNetCommand('wonder:teleport', {
    domain: 'wonder',
    allowGuest: true,
    rateLimitMs: 150,
    validate: (_game, payload) => Boolean(
      payload && (payload.landmarkId === 'sect_home' || payload.landmarkId === 'capital' || WONDER_ORDER.includes(payload.landmarkId))
    ),
    validateGuest: game => !['siege', 'realm', 'space'].includes(game.activeLayer) && !game.spaceBattle?.active,
    executeHost: (game, payload, ctx) => executeTeleportToWonderHost(game, payload.landmarkId,
      ctx.isRemoteGuest ? ctx.actorId : null),
    applyAck: applyTeleport,
  }, { source: 'worldDepthAndAi', allowOverride: true });

  CoreRegistry.registerSyncChannel('world_depth', {
    intervalSec: 1,
    serializeHost(game) {
      const st = ensureWorldDepthState(game);
      return {
        tiers: { ...st.tiers }, totalRitesCast: st.totalRitesCast,
        trialSeq: st._trialSeq, trials: st.activeTrials.slice(-64).map(t => ({ ...t })),
        shield: game.sectFormation?.shield,
        timers: WONDER_ORDER.map(id => [Math.ceil(st.riteCooldowns[id] * 10), Math.ceil(st.activeRites[id] * 10)]),
      };
    },
    hydrateGuest(game, data) {
      if (!data?.tiers || !Array.isArray(data.timers)) return;
      const st = ensureWorldDepthState(game);
      st.totalRitesCast = Math.max(0, Math.floor(data.totalRitesCast || 0));
      if (Number.isSafeInteger(data.trialSeq)) st._trialSeq = data.trialSeq;
      if (Array.isArray(data.trials)) st.activeTrials = data.trials.slice(-64).map(t => ({ ...t }));
      if (game.sectFormation && Number.isFinite(data.shield)) game.sectFormation.shield = data.shield;
      WONDER_ORDER.forEach((id, index) => {
        const tier = st.tiers[id] = clamp(Math.floor(data.tiers[id] || 0), 0, 3);
        st.riteCooldowns[id] = Math.max(0, data.timers[index]?.[0] || 0) / 10;
        st.activeRites[id] = Math.max(0, data.timers[index]?.[1] || 0) / 10;
        const lm = game.worlds?.surface?.landmarks?.find(l => l.id === id);
        if (lm) {
          lm.sanctuaryTier = tier;
          if (tier) lm.discovered = true;
        }
      });
      syncLegacyWonderFlags(game);
    },
  });

  SaveMigrator.registerModuleState('world_depth', {
    version: 1,
    defaultState: () => ({
      tiers: {},
      riteCooldowns: {},
      activeRites: {},
      weaponSwordSouls: {},
      reforgeTokens: 0,
      totalRitesCast: 0,
    }),
    serialize: (game) => {
      const st = ensureWorldDepthState(game);
      const tiers = {};
      const riteCooldowns = {};
      const activeRites = {};
      for (const id of WONDER_ORDER) {
        tiers[id] = clamp(Math.floor(Number(st?.tiers?.[id]) || 0), 0, 3);
        riteCooldowns[id] = Math.max(0, Math.round((Number(st?.riteCooldowns?.[id]) || 0) * 10) / 10);
        activeRites[id] = Math.max(0, Math.round((Number(st?.activeRites?.[id]) || 0) * 10) / 10);
      }
      const weaponSwordSouls = {};
      for (const [wid, stacks] of Object.entries(st?.weaponSwordSouls || {})) {
        if (typeof wid === 'string' && wid.length <= 64) {
          weaponSwordSouls[wid] = clamp(Math.floor(Number(stacks) || 0), 0, 3);
        }
      }
      return {
        tiers,
        riteCooldowns,
        activeRites,
        weaponSwordSouls,
        reforgeTokens: Math.max(0, Math.floor(Number(st?.reforgeTokens) || 0)),
        totalRitesCast: Math.max(0, Math.floor(Number(st?.totalRitesCast) || 0)),
      };
    },
    hydrate: (game, data) => {
      const st = ensureWorldDepthState(game);
      if (!st || !data || typeof data !== 'object') return;
      for (const id of WONDER_ORDER) {
        if (data.tiers && Number.isFinite(Number(data.tiers[id]))) {
          st.tiers[id] = clamp(Math.floor(Number(data.tiers[id])), 0, 3);
        }
        if (data.riteCooldowns && Number.isFinite(Number(data.riteCooldowns[id]))) {
          st.riteCooldowns[id] = Math.max(0, Number(data.riteCooldowns[id]));
        }
        if (data.activeRites && Number.isFinite(Number(data.activeRites[id]))) {
          st.activeRites[id] = Math.max(0, Number(data.activeRites[id]));
        }
      }
      if (data.weaponSwordSouls && typeof data.weaponSwordSouls === 'object') {
        st.weaponSwordSouls = {};
        for (const [wid, stacks] of Object.entries(data.weaponSwordSouls)) {
          st.weaponSwordSouls[wid] = clamp(Math.floor(Number(stacks) || 0), 0, 3);
        }
      }
      if (Number.isFinite(Number(data.reforgeTokens))) {
        st.reforgeTokens = Math.max(0, Math.floor(Number(data.reforgeTokens)));
      }
      if (Number.isFinite(Number(data.totalRitesCast))) {
        st.totalRitesCast = Math.max(0, Math.floor(Number(data.totalRitesCast)));
      }
      syncLegacyWonderFlags(game);
    },
  }, { source: 'worldDepthAndAi', allowOverride: true });
}

registerWorldDepthModuleHooks();
