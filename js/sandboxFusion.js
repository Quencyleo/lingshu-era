import { registerNetCommand, hasSimulationAuthority } from './coreRegistry.js';
import { receiveToPocket, storedUnits, isPlayerNearStorage, getPocketUsage, settleFieldSpend,
  canPocketAccept, reconcilePocketAndStorage, warehouseCounts } from './coreOverhaul.js';
import { exchangeTreasuryStock } from './coopProduction.js';
import { recordDiscipleFirst } from './sectLives.js';
import { shadowEssence } from './combatRewards.js';
// ============================================================================
// 《灵枢纪元：万象宗门》v3.6.0 —— 五象合一深度沙盒核心引擎 (js/sandboxFusion.js)
// ----------------------------------------------------------------------------
// 1. 宗门原子任务预定锁 (TaskReservationManager) & 储藏区优先级梯度 (1~4)
// 2. 宗门工坊智能工单 (Work Bills: 维持库存至 X / 限量排产，严格单账本守恒)
// 3. 灵器工具淬炼阶梯 (青铜 1×1 → 玄铁 1×3 → 紫金 3×3 范围挥击) & 三大灵纹附魔
// 4. 万象供奉册 · 六殿复兴 (广度收集牵引清单 + 永久宗门增益)
// 5. 天工百味丹鼎 (四格自由投料标签求值引擎 + 图谱收集)
// 6. 灵粮保鲜与堆肥还田 (低温/仓储减衰 + 过期自动沤肥) & 斩魔淬魂心魔反哺
// 7. 法宝工坊熔合 (多法宝复合圣器) & 动态环境砖块灵脉共鸣 & 灵脉锚点传送网
// 8. 一键扫掠归仓 (Quick Stack) + 天工问材逆向合成查表 + 原型初炼顿悟奖励
// ----------------------------------------------------------------------------
// 100% 原创国风仙侠 × 天工设定 · Schema v5 严校验 · 旧档零痛兼容 · 严格单账本
// ============================================================================

import {
  TILE_SIZE,
  ITEMS,
  CROPS,
  RECIPES,
  BUILDINGS,
  EQUIPMENT,
  SEASONS,
  TOOLS, resolveMineableVeinOutput, FELLABLE_TREE_TYPES,
} from './config.js';
import * as WorldMod from './world.js';
import * as FarmEconomy from './farmEconomy.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isPlainObject(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function hasForbiddenKeyDeep(obj, depth = 0) {
  if (depth > 8 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (hasForbiddenKeyDeep(obj[i], depth + 1)) return true;
    }
    return false;
  }
  for (const k of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasForbiddenKeyDeep(obj[k], depth + 1)) return true;
  }
  return false;
}

function isHostAuthority(game) {
  return Boolean(
    game
    && game.isHost !== false
    && !game._isCoopIsolatedWorld
    && !game._inCoopIsolatedWorld
    && (!game.multiplayer?.connected || game.multiplayer.isHost === true)
  );
}

// ============================================================================
// 0. 静态设计表（工具阶梯、灵纹附魔、供奉六殿、丹鼎标签与配方、法宝熔合、环境共鸣）
// ============================================================================

export const STOCKPILE_PRIORITY_LABELS = Object.freeze({
  1: '低',
  2: '普通',
  3: '优先',
  4: '紧急',
});

export const UPGRADEABLE_TOOLS = Object.freeze(['tool_hoe', 'tool_pick', 'tool_axe']);

export const TOOL_TIER_DEFS = Object.freeze({
  1: Object.freeze({
    tier: 1,
    prefix: '青铜',
    shapeLabel: '单格 (1×1)',
    powerMult: 1.0,
    cost: null,
    desc: '基础单格精准作业。',
  }),
  2: Object.freeze({
    tier: 2,
    prefix: '玄铁',
    shapeLabel: '三连 (1×3)',
    powerMult: 1.35,
    cost: Object.freeze({ iron: 6, stone: 4, credits: 100 }),
    desc: '蓄势横扫面向前方 1×3 三连地块，效率与威力跃升！',
  }),
  3: Object.freeze({
    tier: 3,
    prefix: '紫金灵器',
    shapeLabel: '九宫 (3×3)',
    powerMult: 1.8,
    cost: Object.freeze({ iron: 16, copper: 10, spirit_stone: 10, credits: 320 }),
    desc: '一击覆盖 3×3 九宫格！翻田灌溉、凿矿伐木如风卷残云。',
  }),
});

export const TOOL_RUNE_DEFS = Object.freeze({
  fortune: Object.freeze({
    id: 'fortune',
    name: '时运灵纹',
    shortName: '时运',
    color: '#fbbf24',
    cost: Object.freeze({ spirit_stone: 6, lingzhi: 2, credits: 140 }),
    extraDropChance: 0.35,
    desc: '采矿、伐木与灵田收获时有 35% 概率额外触发【灵脉丰收 +1】！',
  }),
  efficiency: Object.freeze({
    id: 'efficiency',
    name: '神速灵纹',
    shortName: '神速',
    color: '#38bdf8',
    cost: Object.freeze({ copper: 8, spirit_stone: 5, credits: 140 }),
    powerMult: 1.45,
    desc: '工具开凿山岩与砍伐古木的威力提升 +45%，破岩如切豆腐！',
  }),
  mending: Object.freeze({
    id: 'mending',
    name: '聚灵回元纹',
    shortName: '回元',
    color: '#34d399',
    cost: Object.freeze({ spirit_stone: 5, icelotus: 1, credits: 140 }),
    qiRestore: 3,
    sanityRestore: 0.8,
    desc: '每次有效翻田、采矿或伐木自动回复 +3 灵气并微幅滋养道心！',
  }),
});

export const OFFERING_BUNDLES = Object.freeze([
  Object.freeze({
    id: 'pastoral',
    name: '百谷灵田殿',
    color: '#4ade80',
    rewardTitle: '四季灵韵 (+25% 灵植生长 · 减缓反季衰减)',
    desc: '献上耕植与精酿成果，复苏宗门百谷地脉。',
    slots: Object.freeze([
      Object.freeze({ itemId: 'rice', qty: 6 }),
      Object.freeze({ itemId: 'lingzhi', qty: 4 }),
      Object.freeze({ itemId: 'spirit_wine', qty: 2 }),
      Object.freeze({ itemId: 'dried_lingzhi', qty: 2 }),
    ]),
  }),
  Object.freeze({
    id: 'river',
    name: '灵泉渔获殿',
    color: '#38bdf8',
    rewardTitle: '晨露润田 (每晨自动润泽宗门周边灵田)',
    desc: '汇集灵泉鲜鱼、寒莲与深水灵珍，唤醒护山灵泉。',
    slots: Object.freeze([
      Object.freeze({ itemId: 'fish', qty: 4 }),
      Object.freeze({ itemId: 'icelotus', qty: 3 }),
      Object.freeze({ itemId: 'void_pearl', qty: 1 }),
      Object.freeze({ itemId: 'dragon_koi', qty: 1 }),
    ]),
  }),
  Object.freeze({
    id: 'artisan',
    name: '百工冶炼殿',
    color: '#f59e0b',
    rewardTitle: '天工双成 (合成与工单 20% 概率双倍暴击产出)',
    desc: '献上精炼金属与灵石建材，点亮古法天工神火。',
    slots: Object.freeze([
      Object.freeze({ itemId: 'iron', qty: 12 }),
      Object.freeze({ itemId: 'copper', qty: 10 }),
      Object.freeze({ itemId: 'spirit_stone', qty: 8 }),
      Object.freeze({ itemId: 'alloy_plate', qty: 2 }),
    ]),
  }),
  Object.freeze({
    id: 'alchemy',
    name: '丹灶百草殿',
    color: '#a78bfa',
    rewardTitle: '百草常鲜 (丹膳疗效 +20% · 灵粮保鲜衰减 -40%)',
    desc: '奉献宗门仙膳与养生丹香，滋养丹鼎长生灵气。',
    slots: Object.freeze([
      Object.freeze({ itemId: 'spirit_meal', qty: 4 }),
      Object.freeze({ itemId: 'spirit_jerky', qty: 3 }),
      Object.freeze({ itemId: 'pill_qi', qty: 3 }),
      Object.freeze({ itemId: 'jade_incense', qty: 2 }),
    ]),
  }),
  Object.freeze({
    id: 'tech',
    name: '旧世天工殿',
    color: '#2dd4bf',
    rewardTitle: '灵网瞬跃 (锚点传送零冷却 · 电网效率 +15%)',
    desc: '整合旧世零件与灵能芯片，重铸万象宗门灵脉阵列。',
    slots: Object.freeze([
      Object.freeze({ itemId: 'scrap', qty: 10 }),
      Object.freeze({ itemId: 'circuit_board', qty: 3 }),
      Object.freeze({ itemId: 'battery', qty: 3 }),
      Object.freeze({ itemId: 'chip', qty: 3 }),
    ]),
  }),
  Object.freeze({
    id: 'combat',
    name: '镇煞武备殿',
    color: '#fb7185',
    rewardTitle: '护宗战魂 (掌门攻防 +12% · 暴击 +8%)',
    desc: '呈上军备与斩魔信物，铸就不灭护山战魂。',
    slots: Object.freeze([
      Object.freeze({ itemId: 'war_gear', qty: 3 }),
      Object.freeze({ itemId: 'boss_talisman', qty: 1 }),
      Object.freeze({ itemId: 'realm_core', qty: 1 }),
      Object.freeze({ itemId: 'dragon_scale', qty: 1 }),
    ]),
  }),
]);

const OFFERING_BUNDLE_MAP = new Map(OFFERING_BUNDLES.map(b => [b.id, b]));

export const FUSED_RELIC_DEFS = Object.freeze({
  azure_gale_pendant: Object.freeze({
    id: 'azure_gale_pendant',
    name: '青风聚灵佩',
    requires: Object.freeze(['jade_pendant', 'wind_wheels']),
    cost: Object.freeze({ spirit_stone: 8, copper: 6, credits: 180 }),
    effects: Object.freeze({ qiRegen: 4.5, cultMult: 1.42, speedMult: 1.38 }),
    desc: '将【聚灵玉佩】与【风火加速轮】合炼为一：常驻回灵 +4.5/s、修为 +42%、移速 +38%（不占法宝槽）！',
  }),
  pure_bagua_seal: Object.freeze({
    id: 'pure_bagua_seal',
    name: '净煞八卦玉',
    requires: Object.freeze(['gas_mask', 'drone_shield']),
    cost: Object.freeze({ spirit_stone: 10, chip: 4, credits: 260 }),
    effects: Object.freeze({ infectResist: 0.95, sanityRegen: 2.2, defBonus: 18, autoZap: true }),
    desc: '将【防尸毒面罩】与【八卦护盾机】融铸合一：抗尸毒 95%、回道心 +2.2/s、护甲 +18 并常驻浮空雷击！',
  }),
  myriad_armillary: Object.freeze({
    id: 'myriad_armillary',
    name: '万象浑天仪',
    requires: Object.freeze(['jade_pendant', 'wind_wheels', 'gas_mask', 'drone_shield']),
    cost: Object.freeze({ spirit_stone: 18, alloy_plate: 4, credits: 520 }),
    effects: Object.freeze({
      qiRegen: 6.0, cultMult: 1.55, speedMult: 1.44,
      infectResist: 1.0, sanityRegen: 3.0, defBonus: 24, autoZap: true, critBonus: 0.08,
    }),
    desc: '四象法宝归一大成！同时享受全部四大法宝极致效果并额外暴击 +8%！',
  }),
});

// 四格百味丹鼎：食材/药材多维标签表（标签求值引擎）
export const ALCHEMY_INGREDIENT_TAGS = Object.freeze({
  rice:           Object.freeze({ grain: 1.0, food: 1.0 }),
  cyberwheat:     Object.freeze({ grain: 1.0, spirit: 0.6, food: 1.0 }),
  meat:           Object.freeze({ meat: 1.0, food: 1.0 }),
  ration:         Object.freeze({ meat: 0.5, grain: 0.5, food: 1.0 }),
  fish:           Object.freeze({ fish: 1.0, meat: 0.5, food: 1.0 }),
  dragon_koi:     Object.freeze({ fish: 2.0, rare: 1.5, spirit: 1.0, food: 1.0 }),
  lingzhi:        Object.freeze({ herb: 1.0, spirit: 0.5 }),
  icelotus:       Object.freeze({ herb: 1.0, cold: 1.0, spirit: 0.8 }),
  bloodginseng:   Object.freeze({ herb: 1.5, rare: 1.0, spirit: 1.0 }),
  peach_fruit:    Object.freeze({ sweet: 1.5, herb: 0.5, rare: 0.8, food: 1.0 }),
  star_flower:    Object.freeze({ herb: 1.0, spirit: 1.5, rare: 1.0 }),
  quantum_shroom: Object.freeze({ herb: 1.0, spirit: 1.5, rare: 1.2, food: 0.8 }),
  spirit_stone:   Object.freeze({ spirit: 1.5 }),
  void_crystal:   Object.freeze({ spirit: 2.0, rare: 2.0 }),
  dragon_scale:   Object.freeze({ rare: 2.5, spirit: 1.5 }),
  wood:           Object.freeze({ inedible: 1.0 }),
  coal:           Object.freeze({ inedible: 1.0, fuel: 1.0 }),
  stone:          Object.freeze({ inedible: 1.0 }),
  scrap:          Object.freeze({ inedible: 1.0 }),
});

// 优先级排序的标签求值丹鼎配方（按优先级从高到低匹配）
export const ALCHEMY_POT_FORMULAS = Object.freeze([
  Object.freeze({
    id: 'pot_dragon_pill',
    name: '鼎炼·玄晶化龙丹',
    priority: 100,
    outItem: 'dragon_pill',
    outQty: 1,
    hint: '稀世 ≥ 3.5 且 灵韵 ≥ 2.5 且 草药 ≥ 1.5（无不可食杂物）',
    match: (t) => t.inedible === 0 && t.rare >= 3.5 && t.spirit >= 2.5 && t.herb >= 1.5,
  }),
  Object.freeze({
    id: 'pot_quantum_stew',
    name: '鼎炖·量子灵菌仙羹',
    priority: 92,
    outItem: 'quantum_stew',
    outQty: 2,
    hint: '鱼鲜 ≥ 1.0 且 灵韵 ≥ 2.0 且 稀世 ≥ 1.0（无杂物）',
    match: (t) => t.inedible === 0 && t.fish >= 1.0 && t.spirit >= 2.0 && t.rare >= 1.0,
  }),
  Object.freeze({
    id: 'pot_peach_elixir',
    name: '鼎酿·蟠桃延寿露',
    priority: 88,
    outItem: 'peach_elixir',
    outQty: 1,
    hint: '甜果 ≥ 1.5 且 草药 ≥ 1.5 且 灵韵 ≥ 1.5（无杂物）',
    match: (t) => t.inedible === 0 && t.sweet >= 1.5 && t.herb >= 1.5 && t.spirit >= 1.5,
  }),
  Object.freeze({
    id: 'pot_star_tea',
    name: '鼎烹·星辉悟道茶',
    priority: 84,
    outItem: 'star_tea',
    outQty: 2,
    hint: '寒冰 ≥ 1.0 且 灵韵 ≥ 2.5 且 草药 ≥ 1.5（无杂物）',
    match: (t) => t.inedible === 0 && t.cold >= 1.0 && t.spirit >= 2.5 && t.herb >= 1.5,
  }),
  Object.freeze({
    id: 'pot_pill_foundation',
    name: '鼎炼·筑基灵丹',
    priority: 78,
    outItem: 'pill_foundation',
    outQty: 1,
    hint: '草药 ≥ 2.0 且 稀世 ≥ 1.0 且 灵韵 ≥ 2.0（无杂物）',
    match: (t) => t.inedible === 0 && t.herb >= 2.0 && t.rare >= 1.0 && t.spirit >= 2.0,
  }),
  Object.freeze({
    id: 'pot_star_cake',
    name: '鼎焙·仙桃桂花糕',
    priority: 72,
    outItem: 'star_cake',
    outQty: 2,
    hint: '甜果 ≥ 1.5 且 谷物 ≥ 1.5（无肉/无杂物）',
    match: (t) => t.inedible === 0 && t.meat === 0 && t.sweet >= 1.5 && t.grain >= 1.5,
  }),
  Object.freeze({
    id: 'pot_spirit_wine',
    name: '鼎酿·青云灵酒',
    priority: 66,
    outItem: 'spirit_wine',
    outQty: 2,
    hint: '谷物 ≥ 1.0 且 灵韵 ≥ 1.0 且 (草药 ≥ 1.0 或 甜果 ≥ 1.0)（无肉/无杂物）',
    match: (t) => t.inedible === 0 && t.meat === 0 && t.grain >= 1.0 && t.spirit >= 1.0 && (t.herb >= 1.0 || t.sweet >= 1.0),
  }),
  Object.freeze({
    id: 'pot_pill_qi',
    name: '鼎炼·聚气丹',
    priority: 60,
    outItem: 'pill_qi',
    outQty: 2,
    hint: '草药 ≥ 1.5 且 灵韵 ≥ 1.5（无杂物）',
    match: (t) => t.inedible === 0 && t.herb >= 1.5 && t.spirit >= 1.5,
  }),
  Object.freeze({
    id: 'pot_spirit_jerky',
    name: '鼎熏·秘制灵炭肉干',
    priority: 55,
    outItem: 'spirit_jerky',
    outQty: 3,
    hint: '兽肉 ≥ 2.0 且 炭火 ≥ 1.0',
    match: (t) => t.meat >= 2.0 && t.fuel >= 1.0,
  }),
  Object.freeze({
    id: 'pot_pill_sanity',
    name: '鼎泡·安神清心茶',
    priority: 50,
    outItem: 'pill_sanity',
    outQty: 2,
    hint: '草药 ≥ 1.0 且 (寒冰 ≥ 1.0 或 谷物 ≥ 1.0)（无肉/无杂物）',
    match: (t) => t.inedible === 0 && t.meat === 0 && t.herb >= 1.0 && (t.cold >= 1.0 || t.grain >= 1.0),
  }),
  Object.freeze({
    id: 'pot_spirit_meal',
    name: '鼎烹·灵米仙膳',
    priority: 40,
    outItem: 'spirit_meal',
    outQty: 2,
    hint: '谷物 ≥ 1.0 且 (兽肉 ≥ 0.5 或 鱼鲜 ≥ 1.0)（无杂物）',
    match: (t) => t.inedible === 0 && t.grain >= 1.0 && (t.meat >= 0.5 || t.fish >= 1.0),
  }),
  Object.freeze({
    id: 'pot_compost_fertilizer',
    name: '鼎沤·聚灵草木灰肥',
    priority: 10,
    outItem: 'fertilizer',
    outQty: 3,
    hint: '含木石废料或任意杂料兜底转肥，绝不浪费！',
    match: () => true,
  }),
]);

// 可腐败/保鲜管理的灵粮列表
export const PERISHABLE_ITEMS = Object.freeze([
  'meat',
  'fish',
  'rice',
  'peach_fruit',
  'spirit_meal',
  'star_cake',
  'cyber_noodles',
]);

// 动态砖块环境灵脉共鸣表（按玩家周边 11×11 格实时砖块计数判定）
export const TILE_RESONANCE_DEFS = Object.freeze({
  farm_bloom: Object.freeze({
    id: 'farm_bloom',
    name: '灵田生机共鸣',
    color: '#4ade80',
    qiRegenBonus: 2.2,
    sanityRegenBonus: 1.0,
    desc: '身处繁茂灵田之间：灵气回复 +2.2/s，道心舒畅。',
  }),
  bamboo_breeze: Object.freeze({
    id: 'bamboo_breeze',
    name: '幽林清风共鸣',
    color: '#34d399',
    speedMult: 1.08,
    sanityRegenBonus: 1.8,
    desc: '竹影松风环绕：身法轻盈移速 +8%，道心 +1.8/s。',
  }),
  forge_hearth: Object.freeze({
    id: 'forge_hearth',
    name: '天工炉火共鸣',
    color: '#f59e0b',
    dmgMult: 1.06,
    warmth: true,
    desc: '周身天工设施林立：炉火暖身抗寒，器韵增威 +6%。',
  }),
  vein_bastion: Object.freeze({
    id: 'vein_bastion',
    name: '地脉金石共鸣',
    color: '#94a3b8',
    defBonus: 6,
    minePowerMult: 1.15,
    desc: '山岩矿脉厚重护体：护甲 +6，开凿矿脉效率 +15%。',
  }),
  spring_mirror: Object.freeze({
    id: 'spring_mirror',
    name: '灵泉碧波共鸣',
    color: '#38bdf8',
    qiRegenBonus: 3.0,
    sanityRegenBonus: 1.2,
    desc: '临水悟道：灵气回复 +3.0/s，神思澄明。',
  }),
});

const WAYSTONE_BUILDING_IDS = new Set([
  'sect_palace',
  'watchtower',
  'mine_shaft',
  'academy',
  'grand_warehouse', 'warehouse_grand',
  'spirit_reactor',
  'resonance_furnace',
  'wonder_taiji',
  'wonder_dyson',
  'wonder_ascension',
]);

// ============================================================================
// 1. 状态创建、Schema v5 校验、序列化与水合
// ============================================================================

export function createSandboxFusionState() {
  const freshness = {};
  for (const id of PERISHABLE_ITEMS) freshness[id] = 100;
  return {
    version: 1,
    toolTiers: { tool_hoe: 1, tool_pick: 1, tool_axe: 1 },
    toolRunes: { tool_hoe: null, tool_pick: null, tool_axe: null },
    stockpilePriorities: {},
    bills: [],
    bundles: {},
    bundleCelebrated: false,
    fusedRelics: [],
    discoveredPotFormulas: [],
    prototypedRecipes: [],
    prototypedBuildings: [],
    freshness,
    lastFreshnessDay: 1,
    waystoneCd: 0,
    stats: {
      potCrafts: 0,
      billsFulfilled: 0,
      compostProduced: 0,
      shadowEssenceClaims: 0,
      waystoneTeleports: 0,
      quickStacks: 0,
    },
  };
}

export function ensureSandboxFusionState(game) {
  if (!game || typeof game !== 'object') return createSandboxFusionState();
  if (!isPlainObject(game.sandboxFusion)) {
    game.sandboxFusion = createSandboxFusionState();
  }
  const st = game.sandboxFusion;
  st.version = 1;
  if (!isPlainObject(st.toolTiers)) st.toolTiers = { tool_hoe: 1, tool_pick: 1, tool_axe: 1 };
  if (!isPlainObject(st.toolRunes)) st.toolRunes = { tool_hoe: null, tool_pick: null, tool_axe: null };
  for (const tid of UPGRADEABLE_TOOLS) {
    const t = Math.floor(Number(st.toolTiers[tid]) || 1);
    st.toolTiers[tid] = clamp(t, 1, 3);
    const r = st.toolRunes[tid];
    st.toolRunes[tid] = (typeof r === 'string' && Object.prototype.hasOwnProperty.call(TOOL_RUNE_DEFS, r)) ? r : null;
  }
  if (!isPlainObject(st.stockpilePriorities)) st.stockpilePriorities = {};
  if (!Array.isArray(st.bills)) st.bills = [];
  if (!isPlainObject(st.bundles)) st.bundles = {};
  st.bundleCelebrated = Boolean(st.bundleCelebrated);
  if (!Array.isArray(st.fusedRelics)) st.fusedRelics = [];
  if (!Array.isArray(st.discoveredPotFormulas)) st.discoveredPotFormulas = [];
  if (!Array.isArray(st.prototypedRecipes)) st.prototypedRecipes = [];
  if (!Array.isArray(st.prototypedBuildings)) st.prototypedBuildings = [];
  if (!isPlainObject(st.freshness)) st.freshness = {};
  for (const pid of PERISHABLE_ITEMS) {
    const fv = Number(st.freshness[pid]);
    st.freshness[pid] = Number.isFinite(fv) ? clamp(Math.round(fv), 0, 100) : 100;
  }
  if (!Number.isSafeInteger(st.lastFreshnessDay) || st.lastFreshnessDay < 1) {
    st.lastFreshnessDay = Math.max(1, Math.floor(Number(game.day) || 1));
  }
  if (!Number.isFinite(st.waystoneCd) || st.waystoneCd < 0) st.waystoneCd = 0;
  if (!isPlainObject(st.stats)) {
    st.stats = {
      potCrafts: 0, billsFulfilled: 0, compostProduced: 0,
      shadowEssenceClaims: 0, waystoneTeleports: 0, quickStacks: 0,
    };
  }
  return st;
}

export function resetSandboxFusionState(game) {
  if (!game || typeof game !== 'object') return createSandboxFusionState();
  game.sandboxFusion = createSandboxFusionState();
  _reservationsByGame.delete(game);
  _resonanceCacheByGame.delete(game);
  _tickStateByGame.delete(game);
  return game.sandboxFusion;
}

export function validateSandboxFusionPayload(raw) {
  if (raw === undefined || raw === null) return { ok: true, isLegacy: true };
  if (!isPlainObject(raw) || hasForbiddenKeyDeep(raw)) return { ok: false, reason: 'invalid_object' };
  if (raw.version !== 1) return { ok: false, reason: 'invalid_version' };
  if (!isPlainObject(raw.toolTiers) || !isPlainObject(raw.toolRunes)) return { ok: false, reason: 'invalid_tools' };
  for (const tid of UPGRADEABLE_TOOLS) {
    const t = raw.toolTiers[tid];
    if (!Number.isSafeInteger(t) || t < 1 || t > 3) return { ok: false, reason: 'invalid_tool_tier' };
    const r = raw.toolRunes[tid];
    if (r !== null && (typeof r !== 'string' || !Object.prototype.hasOwnProperty.call(TOOL_RUNE_DEFS, r))) {
      return { ok: false, reason: 'invalid_tool_rune' };
    }
  }
  if (!isPlainObject(raw.stockpilePriorities)) return { ok: false, reason: 'invalid_stockpile_priorities' };
  for (const [zid, pr] of Object.entries(raw.stockpilePriorities)) {
    if (typeof zid !== 'string' || zid.length === 0 || zid.length > 64) return { ok: false, reason: 'invalid_zone_id' };
    if (!Number.isSafeInteger(pr) || pr < 1 || pr > 4) return { ok: false, reason: 'invalid_stockpile_priority' };
  }
  if (!Array.isArray(raw.bills) || raw.bills.length > 24) return { ok: false, reason: 'invalid_bills' };
  for (const b of raw.bills) {
    if (!isPlainObject(b) || typeof b.id !== 'string' || typeof b.recipeId !== 'string') return { ok: false, reason: 'invalid_bill_entry' };
    if (b.mode !== 'until' && b.mode !== 'count') return { ok: false, reason: 'invalid_bill_mode' };
    if (!Number.isSafeInteger(b.target) || b.target < 1 || b.target > 9999) return { ok: false, reason: 'invalid_bill_target' };
    if (!Number.isSafeInteger(b.remaining) || b.remaining < 0 || b.remaining > 9999) return { ok: false, reason: 'invalid_bill_remaining' };
    if (typeof b.enabled !== 'boolean') return { ok: false, reason: 'invalid_bill_enabled' };
    if (b.work != null && (!Number.isFinite(b.work) || b.work<0 || b.work>=5)) {
      return { ok:false, reason:'invalid_bill_work' };
    }
  }
  if (!isPlainObject(raw.bundles)) return { ok: false, reason: 'invalid_bundles' };
  for (const [bid, arr] of Object.entries(raw.bundles)) {
    if (!OFFERING_BUNDLE_MAP.has(bid) || !Array.isArray(arr) || arr.length > 8) return { ok: false, reason: 'invalid_bundle_entry' };
    if (!arr.every(s => typeof s === 'string' && s.length > 0 && s.length <= 64)) return { ok: false, reason: 'invalid_bundle_slot' };
  }
  if (!Array.isArray(raw.fusedRelics) || raw.fusedRelics.length > 8) return { ok: false, reason: 'invalid_fused_relics' };
  for (const fr of raw.fusedRelics) {
    if (typeof fr !== 'string' || !Object.prototype.hasOwnProperty.call(FUSED_RELIC_DEFS, fr)) {
      return { ok: false, reason: 'unknown_fused_relic' };
    }
  }
  const strListOk = (arr, maxLen) => Array.isArray(arr) && arr.length <= maxLen && arr.every(s => typeof s === 'string' && s.length > 0 && s.length <= 80);
  if (!strListOk(raw.discoveredPotFormulas, 64)) return { ok: false, reason: 'invalid_pot_formulas' };
  if (!strListOk(raw.prototypedRecipes, 256)) return { ok: false, reason: 'invalid_prototyped_recipes' };
  if (!strListOk(raw.prototypedBuildings, 256)) return { ok: false, reason: 'invalid_prototyped_buildings' };
  if (!isPlainObject(raw.freshness)) return { ok: false, reason: 'invalid_freshness' };
  for (const [k, v] of Object.entries(raw.freshness)) {
    if (!PERISHABLE_ITEMS.includes(k) || !Number.isFinite(v) || v < 0 || v > 100) {
      return { ok: false, reason: 'invalid_freshness_entry' };
    }
  }
  if (!Number.isSafeInteger(raw.lastFreshnessDay) || raw.lastFreshnessDay < 1 || raw.lastFreshnessDay > 1000000) {
    return { ok: false, reason: 'invalid_freshness_day' };
  }
  if (!Number.isFinite(raw.waystoneCd) || raw.waystoneCd < 0 || raw.waystoneCd > 600) {
    return { ok: false, reason: 'invalid_waystone_cd' };
  }
  return { ok: true };
}

export function serializeSandboxFusion(game) {
  const st = ensureSandboxFusionState(game);
  return JSON.parse(JSON.stringify({
    version: 1,
    toolTiers: { ...st.toolTiers },
    toolRunes: { ...st.toolRunes },
    stockpilePriorities: { ...st.stockpilePriorities },
    bills: st.bills.slice(0, 24).map(b => ({
      id: String(b.id),
      recipeId: String(b.recipeId),
      mode: b.mode === 'count' ? 'count' : 'until',
      target: clamp(Math.floor(Number(b.target) || 1), 1, 9999),
      remaining: clamp(Math.floor(Number(b.remaining) || 0), 0, 9999),
      enabled: Boolean(b.enabled),
      ...(b.work>0 && b.work<5 ? {work:b.work} : {}),
      ...(b.shared ? { shared: true } : {}),
    })),
    bundles: Object.fromEntries(
      Object.entries(st.bundles)
        .filter(([bid]) => OFFERING_BUNDLE_MAP.has(bid))
        .map(([bid, arr]) => [bid, [...new Set(Array.isArray(arr) ? arr : [])]])
    ),
    bundleCelebrated: Boolean(st.bundleCelebrated),
    fusedRelics: [...new Set(st.fusedRelics.filter(id => Object.prototype.hasOwnProperty.call(FUSED_RELIC_DEFS, id)))],
    discoveredPotFormulas: [...new Set(st.discoveredPotFormulas)].slice(0, 64),
    prototypedRecipes: [...new Set(st.prototypedRecipes)].slice(0, 256),
    prototypedBuildings: [...new Set(st.prototypedBuildings)].slice(0, 256),
    freshness: Object.fromEntries(PERISHABLE_ITEMS.map(k => [k, clamp(Math.round(Number(st.freshness[k] ?? 100)), 0, 100)])),
    lastFreshnessDay: Math.max(1, Math.floor(Number(st.lastFreshnessDay) || 1)),
    waystoneCd: Math.max(0, Number((Number(st.waystoneCd) || 0).toFixed(2))),
    stats: {
      potCrafts: Math.max(0, Math.floor(Number(st.stats?.potCrafts) || 0)),
      billsFulfilled: Math.max(0, Math.floor(Number(st.stats?.billsFulfilled) || 0)),
      compostProduced: Math.max(0, Math.floor(Number(st.stats?.compostProduced) || 0)),
      shadowEssenceClaims: Math.max(0, Math.floor(Number(st.stats?.shadowEssenceClaims) || 0)),
      waystoneTeleports: Math.max(0, Math.floor(Number(st.stats?.waystoneTeleports) || 0)),
      quickStacks: Math.max(0, Math.floor(Number(st.stats?.quickStacks) || 0)),
    },
  }));
}

export function hydrateSandboxFusion(game, raw) {
  const check = validateSandboxFusionPayload(raw);
  if (!check.ok) throw new Error('Invalid sandboxFusion save: ' + check.reason);
  if (check.isLegacy) {
    game.sandboxFusion = createSandboxFusionState();
    game.sandboxFusion.lastFreshnessDay = Math.max(1, Math.floor(Number(game.day) || 1));
  } else {
    game.sandboxFusion = JSON.parse(JSON.stringify(raw));
  }
  _reservationsByGame.delete(game);
  _resonanceCacheByGame.delete(game);
  _tickStateByGame.delete(game);
  return ensureSandboxFusionState(game);
}

// ============================================================================
// 2. 宗门原子任务预定锁 (TaskReservationManager — 杜绝多名门人争抢同一地块/掉落)
// ============================================================================

const _reservationsByGame = new WeakMap();

function getReservationMap(game) {
  if (!game || typeof game !== 'object') return null;
  let map = _reservationsByGame.get(game);
  if (!map) {
    map = new Map();
    _reservationsByGame.set(game, map);
  }
  return map;
}

function nowClock(game) {
  return Number.isFinite(game?.elapsed) ? game.elapsed : (Date.now() / 1000);
}

export function makeTaskTargetKey(kind, tx, ty, extra = '') {
  if (extra) return `${kind}:${extra}`;
  return `${kind}:${Math.floor(tx)},${Math.floor(ty)}`;
}

export function pruneTaskReservations(game) {
  const map = getReservationMap(game);
  if (!map || map.size === 0) return;
  const now = nowClock(game);
  const livingIds = new Set();
  if (Array.isArray(game.disciples)) {
    for (const d of game.disciples) {
      if (d && !d.dead && Number(d.hp) > 0 && d.id != null) livingIds.add(String(d.id));
    }
  }
  for (const [k, rec] of map.entries()) {
    if (!rec || rec.expiresAt <= now || (livingIds.size > 0 && !livingIds.has(rec.ownerId))) {
      map.delete(k);
    }
  }
}

export function isTargetReservedByOther(game, ownerId, targetKey) {
  const map = getReservationMap(game);
  if (!map || !targetKey) return false;
  const rec = map.get(targetKey);
  if (!rec) return false;
  if (rec.expiresAt <= nowClock(game)) {
    map.delete(targetKey);
    return false;
  }
  return rec.ownerId !== String(ownerId);
}

export function reserveTaskTarget(game, ownerId, targetKey, ttlSec = 10) {
  const map = getReservationMap(game);
  if (!map || !ownerId || !targetKey) return false;
  const oid = String(ownerId);
  const now = nowClock(game);
  const existing = map.get(targetKey);
  if (existing && existing.expiresAt > now && existing.ownerId !== oid) {
    return false;
  }
  // 同一门人一次仅锁定当前任务目标，切换任务前自动释放旧锁
  for (const [k, rec] of map.entries()) {
    if (rec.ownerId === oid && k !== targetKey) map.delete(k);
  }
  map.set(targetKey, { ownerId: oid, expiresAt: now + Math.max(2, Number(ttlSec) || 10) });
  return true;
}

export function releaseOwnerReservations(game, ownerId) {
  const map = getReservationMap(game);
  if (!map || !ownerId) return;
  const oid = String(ownerId);
  for (const [k, rec] of map.entries()) {
    if (rec.ownerId === oid) map.delete(k);
  }
}

export function getActiveReservationCount(game) {
  const map = getReservationMap(game);
  if (!map) return 0;
  pruneTaskReservations(game);
  return map.size;
}

// ============================================================================
// 3. 储藏区优先级梯度 (1=低, 2=普通, 3=优先, 4=紧急)
// ============================================================================

export function getStockpilePriority(game, zoneId) {
  const st = ensureSandboxFusionState(game);
  const pr = Math.floor(Number(st.stockpilePriorities?.[zoneId]) || 2);
  return clamp(pr, 1, 4);
}

export function setStockpilePriority(game, zoneId, priority) {
  if (!zoneId) return { ok: false, reason: 'invalid_zone' };
  const st = ensureSandboxFusionState(game);
  const next = clamp(Math.floor(Number(priority) || 2), 1, 4);
  st.stockpilePriorities[zoneId] = next;
  return { ok: true, zoneId, priority: next, label: STOCKPILE_PRIORITY_LABELS[next] };
}

export function cycleStockpilePriority(game, zoneId) {
  const cur = getStockpilePriority(game, zoneId);
  const next = cur >= 4 ? 1 : cur + 1;
  return setStockpilePriority(game, zoneId, next);
}

// ============================================================================
// 4. 宗门工坊智能工单 (Work Bills: "维持库存至 X" 自动排产)
// ============================================================================

export function addWorkBill(game, recipeId, { mode = 'until', target = 10, shared = false } = {}) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  const recipe = RECIPES.find(r => r.id === recipeId);
  if (!recipe) return { ok: false, reason: 'unknown_recipe' };
  if (recipe.reqTech && !game.hasTech?.(recipe.reqTech) && !game._devGodMode) {
    return { ok: false, reason: 'tech_locked' };
  }
  const st = ensureSandboxFusionState(game);
  if (st.bills.length >= 16) return { ok: false, reason: 'too_many_bills' };
  const safeTarget = clamp(Math.floor(Number(target) || 10), 1, 999);
  const bill = {
    id: `bill_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    recipeId,
    mode: mode === 'count' ? 'count' : 'until',
    target: safeTarget,
    remaining: safeTarget,
    ...(shared ? { shared: true } : {}),
    enabled: true,
  };
  st.bills.push(bill);
  return { ok: true, bill };
}

export function updateWorkBill(game, billId, patch = {}) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  const st = ensureSandboxFusionState(game);
  const bill = st.bills.find(b => b.id === billId);
  if (!bill) return { ok: false, reason: 'not_found' };
  if (typeof patch.enabled === 'boolean') bill.enabled = patch.enabled;
  if (patch.mode === 'until' || patch.mode === 'count') bill.mode = patch.mode;
  if (Number.isFinite(Number(patch.target))) {
    bill.target = clamp(Math.floor(Number(patch.target)), 1, 999);
    if (bill.mode === 'count') bill.remaining = bill.target;
  }
  return { ok: true, bill };
}

export function removeWorkBill(game, billId) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  const st = ensureSandboxFusionState(game);
  const idx = st.bills.findIndex(b => b.id === billId);
  if (idx < 0) return { ok: false, reason: 'not_found' };
  st.bills.splice(idx, 1);
  return { ok: true };
}

// 只对本次入世授权。水合换掉 sandboxFusion 对象时，自动撤回托管，绝不改写旧档优先级。
const stewarded = new WeakSet();
export function isStewarding(game) {
  return isHostAuthority(game) && stewarded.has(game.sandboxFusion);
}

export function setStewardship(game, enabled) {
  if (!isHostAuthority(game)) return false;
  const state = ensureSandboxFusionState(game);
  if (enabled) stewarded.add(state);
  else stewarded.delete(state);
  game.addLog?.(enabled ? '已托付内务 · 留种、备膳、轮值，读档后收回。' : '已收回内务 · 原有工单照常执行。', 'note');
  return true;
}

export const RICE_FLOOR = 6;
// 自动退养只适用于未领军令的常驻工匠；不改生命、军械或受击结算。
export function shouldRegroupWorker(game, d) {
  return d?.role === 'worker' && d.hp > 0 && d.hp < d.maxHp * 0.65
    && !d.drafted && !d.activeOrder && !d.moveTarget && !d.holdPosition
    && !d._isAllyReinforcement && !d.isAllyReinforcement && !d._temporaryAlly
    && !d.away && !d.onExpedition && !d._haulCarrying
    && game.activeLayer === 'surface' && isStewarding(game);
}

function availableResident(d) {
  return d && !d.dead && d.hp > 0 && !d.drafted && !d._isAllyReinforcement && !d.isAllyReinforcement
    && !d._temporaryAlly && !d.away && !d.onExpedition && (!d.layer || d.layer === 'surface')
    && !d.mentalState?.active && !d.activeOrder && !d.moveTarget && !d.holdPosition
    && !d._haulCarrying && !d.downed && !(d.infected > 0) && !(d.hp < d.maxHp * 0.65);
}

// 日落和子夜各换一次岗。按常驻次序轮值，不征召、不写军令，受伤/离队时自动换人。
export function getNightWatch(game) {
  if (!isStewarding(game) || game.activeLayer !== 'surface') return null;
  const h = game.timeOfDay;
  if (!(h >= 18 || h < 6)) return null;
  const eligible = (game.disciples || []).filter(d => availableResident(d)
    && (d.workPriorities?.guard ?? (d.jobs?.guard ? 1 : 0)) > 0
    && !(d.role === 'soldier' && game.squadOrder === 'follow'));
  if (!eligible.length) return null;
  const shift = (game.day - 1) * 2 + (h < 6 ? 0 : 1);
  return eligible[shift % eligible.length];
}

const pillProducts = new Set(['pill_qi','pill_foundation','pill_nine_turn','peach_elixir','dragon_pill','void_tonic']);
const billRecipes = new Map(RECIPES.map(r=>[r.id,r]));
const stations = new Set(['alchemy_stove','alchemy_hall','sect_palace','furnace','assembler','academy','ferment_barrel','artisan_keg','drying_rack']);

function hasActiveWorkshopAndCrafter(game) {
  const workers=[];
  const watch=getNightWatch(game);
  for (const d of game.disciples || []) {
    if (!availableResident(d) || d===watch || d._podLanding || d.state?.startsWith?.('激战')) continue;
    if (Number(d.workPriorities?.craft ?? (d.jobs?.craft===false?0:3))>0) workers.push(d);
    if (workers.length===2) break;
  }
  const sw=game.worlds?.surface;
  const stoves=[];
  let hasStation=false;
  if (workers.length && sw?._buildingCoords) {
    for (const key of sw._buildingCoords) {
      const [x,y]=key.split(',').map(Number);
      const t=WorldMod.getTile(sw,x,y,false), b=t?.building;
      if (!b || b.blueprint || b.isBlueprint || b.hostile || b.dormant || b.isPart || !(b.hp>0) || !stations.has(b.id)) continue;
      hasStation=true;
      if (b.id==='alchemy_stove' || b.id==='alchemy_hall') {
        const room=WorldMod.getRoomAtTile(sw,x,y);
        stoves.push({x,y,bonus:room?.specialty==='alchemy' ? room.prodBonus : 0});
      }
    }
  }
  stoves.sort((a,b)=>b.bonus-a.bonus || a.y-b.y || a.x-b.x);
  return { workers, crafters:workers.length, hasStation, stoves };
}

// Select no more than two actual workers, and no more than one batch on a
// given stove. An unavailable earlier order leaves its slot to the next one.
function allocateBills(game, workshop, rows) {
  const active=[];
  let nextStove=0;
  if (!workshop.hasStation) return active;
  for (const bill of rows) {
    if (active.length>=workshop.workers.length) break;
    const recipe=bill?.enabled && billRecipes.get(bill.recipeId);
    if (!recipe || (recipe.reqTech && !game.hasTech?.(recipe.reqTech) && !game._devGodMode)) continue;
    const output=Object.keys(recipe.out)[0];
    const stock=bill.shared ? game.coopTreasury?.items : game.inv;
    if (!output || (bill.mode==='count' ? bill.remaining<=0 : (stock?.[output]||0)>=bill.target)) continue;
    const pill=pillProducts.has(output);
    if (pill && nextStove>=workshop.stoves.length) continue;
    if (Object.entries(recipe.in).some(([id,n])=>(bill.shared ? stock?.[id]||0 : billStock(game,id))<n)) continue;
    if (!bill.shared && recipeSupply(game,true).plan(recipe,1).reason==='warehouse_full') continue;
    const stove=pill ? workshop.stoves[nextStove++] : null;
    active.push({bill, recipe, output, stove, worker:workshop.workers[active.length]});
  }
  return active;
}

export function getWorkBillStatus(game, bill) {
  if (!bill) return { state: 'invalid', text: '工单无效', color: '#94a3b8' };
  if (!bill.enabled) return { state: 'paused', text: '已暂停', color: '#94a3b8' };
  const recipe = RECIPES.find(r => r.id === bill.recipeId);
  if (!recipe) return { state: 'invalid', text: '配方不存在', color: '#fb7185' };
  if (recipe.reqTech && !game?.hasTech?.(recipe.reqTech) && !game?._devGodMode) {
    return { state: 'locked', text: '停滞：需先研发前置科技', color: '#fbbf24' };
  }
  const primaryOut = Object.keys(recipe.out || {})[0];
  const stock = bill.shared ? game?.coopTreasury?.items : game?.inv;
  const curStock = Math.floor(Number(stock?.[primaryOut]) || 0);
  if (bill.mode === 'until' && curStock >= bill.target) {
    return { state: 'satisfied', text: `已达标 (${curStock}/${bill.target})`, color: '#4ade80' };
  }
  if (bill.mode === 'count' && bill.remaining <= 0) {
    return { state: 'done', text: '已完成全部次数', color: '#4ade80' };
  }
  const workshop = hasActiveWorkshopAndCrafter(game);
  if (workshop.crafters <= 0) {
    return { state: 'no_crafter', text: '停滞：无空闲「炼造」门人（请检查征召/优先级）', color: '#fbbf24' };
  }
  if (!workshop.hasStation) {
    return { state: 'no_station', text: '停滞：缺少炼丹灶/熔炉/装配机或宗门大殿', color: '#fbbf24' };
  }
  const missing = [];
  for (const [k, v] of Object.entries(recipe.in || {})) {
    const have = bill.shared ? Math.floor(Number(stock?.[k]) || 0) : billStock(game,k);
    if (have < v) missing.push(`${ITEMS[k]?.name || k}缺${v - have}`);
  }
  if (missing.length > 0) {
    return { state: 'no_input', text: `${bill.shared ? '公库' : '仓库'}待料：${missing.slice(0, 3).join('、')}`, color: '#fbbf24' };
  }
  if (!bill.shared && recipeSupply(game,true).plan(recipe,1).reason === 'warehouse_full') {
    return { state:'warehouse_full', text:'仓容不足，请先腾出成品空间', color:'#fbbf24' };
  }
  if (pillProducts.has(primaryOut) && !workshop.stoves.length) {
    return {state:'no_station',text:'炼丹需要可用的炼丹灶或丹坊',color:'#fbbf24'};
  }
  const slot=allocateBills(game,workshop,game.sandboxFusion?.bills || [bill]).find(row=>row.bill===bill || row.bill.id===bill.id);
  const progress=(bill.work||0)/5;
  if (!slot) return {state:'queued',text:'等待门人或空炉',color:'#d5b881',progress};
  const rate=1+(slot.stove?.bonus||0);
  const time=((5-(bill.work||0))/rate).toFixed(1);
  const who=slot.worker.name||'门人';
  const text=who+(rate>1?' · 炼丹房 +30%':'')+' · 余 '+time+' 秒';
  return {state:'running',text,color:'#38f9d7',progress,station:slot.stove,output:primaryOut};
}

export function blendFreshnessOnGain(game, itemId, addedQty = 1) {
  if (!game || !PERISHABLE_ITEMS.includes(itemId) || !(addedQty > 0)) return;
  const st = ensureSandboxFusionState(game);
  const total = Math.max(addedQty, Math.floor(Number(game.inv?.[itemId]) || 0));
  const prevQty = Math.max(0, total - addedQty);
  const curF = Number.isFinite(st.freshness[itemId]) ? st.freshness[itemId] : 100;
  const blended = Math.round((curF * prevQty + 100 * addedQty) / Math.max(1, total));
  st.freshness[itemId] = clamp(blended, 0, 100);
}

export const ALCHEMY_TAG_LABELS = Object.freeze({
  grain: '谷物',
  herb: '草药',
  meat: '兽肉',
  fish: '鱼鲜',
  spirit: '灵韵',
  sweet: '甜果',
  cold: '寒冰',
  rare: '稀世',
  food: '食材',
  fuel: '炭火',
  inedible: '杂物',
});

// 批量制作按消耗后的格数与净负重预检。工单始终取仓，野外手作始终取行囊。
const physical = id => ITEMS[id]?.cat !== 'currency';
const scaleRecipe = (dict, n) => Object.fromEntries(Object.entries(dict).map(([k, v]) => [k, v * n]));
function recipeSupply(game, bill) {
  const usage = game.coreOverhaul ? getPocketUsage(game) : null;
  const field = !!usage && !bill && !isPlayerNearStorage(game).ok;
  const pack = game.coreOverhaul?.pocket || {};
  const store = usage && !field ? warehouseCounts(game) : null;
  const available = id => !physical(id) ? game.inv?.[id] || 0 :
    field ? pack[id] || 0 : bill ? storedUnits(game,id) : game.inv?.[id] || 0;
  function plan(recipe, qty) {
    if (!recipe || !Number.isSafeInteger(qty) || qty < 1) return { ok:false, reason:'invalid_recipe' };
    const inputs = scaleRecipe(recipe.in, qty);
    let released = 0, slots = 0, added = 0;
    for (const [id,n] of Object.entries(inputs)) {
      if (!Number.isSafeInteger(n) || n < 1 || available(id) < n) return { ok:false, reason:'insufficient_stock', missing:id };
      if (!physical(id)) continue;
      released += field ? n : Math.min(n, storedUnits(game,id));
      if (field && pack[id] === n) slots--;
    }
    for (const [id,n] of Object.entries(recipe.out)) {
      if (!Number.isSafeInteger(n*qty)) return { ok:false, reason:'invalid_quantity' };
      if (!physical(id)) continue;
      added += n*qty;
      if (field && (pack[id] || 0) <= (inputs[id] || 0)) slots++;
    }
    if (field && usage.usedSlots + slots > usage.maxSlots) return { ok:false, reason:'slots_full' };
    const room = field ? usage.maxUnits - usage.usedUnits : store ? Math.max(0,store.maxUnits-store.usedUnits) : Infinity;
    if (added > room + released) return { ok:false, reason:field ? 'weight_full' : 'warehouse_full' };
    return { ok:true, field, inputs, doubleFits:added*2 <= room + released };
  }
  return { plan, available, field };
}

export function planRecipe(game, recipeId, qty = 1) {
  return recipeSupply(game,false).plan(RECIPES.find(r => r.id === recipeId),qty);
}

// 一次打开配方页只扫描一次仓点。整批用完某种原料可以腾出格位，单次反而可能放不下。
export function recipePreview(game) {
  const supply = recipeSupply(game,false);
  const maxBatch = recipe => {
    let n = 999;
    for (const [id,cost] of Object.entries(recipe.in)) n = Math.min(n, Math.floor(supply.available(id)/cost));
    while (n > 0 && !supply.plan(recipe,n).ok) n--;
    return n;
  };
  return { ...supply, maxBatch };
}

// 此时产物已经计入总账与批次，不能再次 addItem。
export function placeRecipeYield(game, gains, field) {
  if (!game.coreOverhaul) return;
  const pack = game.coreOverhaul.pocket;
  if (field) for (const [id,n] of Object.entries(gains)) {
    if (physical(id)) pack[id] = (pack[id] || 0) + n;
  }
  reconcilePocketAndStorage(game);
}

export function craftRecipe(game, recipeId, qty = 1, allowDouble = true) {
  return makeRecipe(game, recipeId, qty, false, allowDouble);
}

function makeRecipe(game, recipeId, qty = 1, bill = false, allowDouble = true) {
  const recipe = RECIPES.find(r => r.id === recipeId);
  if (!recipe || !Number.isSafeInteger(qty) || qty < 1) return { ok: false, reason: 'invalid_recipe' };
  if (!hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  if (recipe.reqTech && !game.hasTech?.(recipe.reqTech) && !game._devGodMode) return { ok: false, reason: 'locked' };
  const plan = recipeSupply(game,bill).plan(recipe,qty);
  if (!plan.ok) return plan;
  const chance = getFusionStatModifiers(game).craftCritChance;
  const critDouble = allowDouble && plan.doubleFits && chance > 0 && Math.random() < chance;
  const outMult = critDouble ? 2 : 1;
  const gains = scaleRecipe(recipe.out, qty * outMult);
  const wallet = { inv:game.inv, farmEconomy:FarmEconomy.ensureEconomyState(game), day:game.day };
  const result = FarmEconomy.exchangeStock(wallet, plan.inputs, gains);
  if (!result.ok) return result;
  if (plan.field) for (const [id,n] of Object.entries(plan.inputs)) {
    if (physical(id)) game.coreOverhaul.pocket[id] -= n;
  }
  placeRecipeYield(game, gains, plan.field);
  game.syncBackpack?.();
  for (const [id, n] of Object.entries(gains)) blendFreshnessOnGain(game, id, n);
  game.stats ??= {};
  game.stats.craftsDone = (game.stats.craftsDone || 0) + qty;
  const protoRes = recordPrototypeDiscovery(game, 'recipe', recipe.id, recipe.name);
  return { ok: true, critDouble, outMult, protoRes };
}

// 玩家手开的膳食工单（包括暂停中的）优先，不另起隐形工单。只用剩余工位。
function mealOrder(game, st) {
  if (game.kitchen?.orders?.length) return null;
  if (!isStewarding(game) || game.activeLayer !== 'surface' || (game.inv?.spirit_meal || 0) >= 4) return null;
  if (st.bills.some(b => (b.recipeId === 'cook_meal' || b.recipeId === 'cook_fish_feast')
      && (b.mode === 'until' || b.remaining > 0))) return null;
  for (const recipeId of ['cook_meal', 'cook_fish_feast']) {
    const recipe = RECIPES.find(r => r.id === recipeId);
    if (recipe && Object.entries(recipe.in).every(([k, n]) =>
      billStock(game,k,RICE_FLOOR) >= n)) return recipeId;
  }
  return null;
}

// 仅私仓自动工单遵守伙房留稻。手作和公库使用各自的实存。
function billStock(game,id,foodFloor=0) {
  const hold=id==='rice' ? Math.max(foodFloor,game.kitchen?.reserve||0) : 0;
  return Math.max(0,storedUnits(game,id)-hold);
}

// Work belongs to the order. Moving a stove, pausing the order, a wall
// breach or changing staff can affect future work only. Inputs and output
// settle once in the same transaction as a manual batch.
function tickWorkBills(game, st, ts, dt) {
  if (!isHostAuthority(game)) return;
  const workshop=hasActiveWorkshopAndCrafter(game);
  if (!workshop.hasStation) return;
  const active=allocateBills(game,workshop,st.bills);
  for (const {bill,recipe,output,stove,worker} of active) {
    const work=(bill.work || 0)+dt*(1+(stove?.bonus || 0));
    if (work<5-1e-8) { bill.work=work; continue; }
    const result=bill.shared ? exchangeTreasuryStock(game,recipe.in,recipe.out) :
      makeRecipe(game,recipe.id,1,true);
    if (!result.ok) continue;
    bill.work=Math.max(0,work-5)%5;
    st.stats.billsFulfilled=(st.stats.billsFulfilled||0)+1;
    if (bill.mode==='count' && --bill.remaining<=0) {
      bill.enabled=false;
      bill.work=0;
    }
    const qty=recipe.out[output]*(result.outMult||1);
    if (!bill.shared) recordDiscipleFirst(game,worker,stove?'pill':'craft',output,qty,stove);
    game.addLog?.(`[宗门工单] ${worker.name||'门人'}制成 ${ITEMS[output]?.name||output}×${qty}${result.critDouble?'（百工双成）':''}`,'note');
  }
  if (active.length>=workshop.workers.length) return;
  const recipeId=mealOrder(game,st);
  if (!recipeId) { ts.mealWork=0; return; }
  ts.mealWork=(ts.mealWork||0)+dt;
  if(ts.mealWork<5-1e-8) return;
  ts.mealWork=Math.max(0,ts.mealWork-5)%5;
  const res=makeRecipe(game,recipeId,1,true);
  if(res.ok) {
    const n=billRecipes.get(recipeId).out.spirit_meal*res.outMult;
    game.addLog?.('内务 · 灶房补制灵米仙膳 ×'+n,'note');
  }
}

// ============================================================================
// 5. 灵器工具淬炼阶梯 (1×1 → 1×3 → 3×3) 与三大灵纹附魔
// ============================================================================

export function getToolTier(game, toolId) {
  return clamp(Math.floor(Number(game?.sandboxFusion?.toolTiers?.[toolId]) || 1), 1, 3);
}

export function getToolRune(game, toolId) {
  const r = game?.sandboxFusion?.toolRunes?.[toolId];
  return (r && Object.prototype.hasOwnProperty.call(TOOL_RUNE_DEFS, r)) ? TOOL_RUNE_DEFS[r] : null;
}

export function getToolDisplayName(game, toolId) {
  const base = TOOLS[toolId]?.name || toolId;
  const tier = getToolTier(game, toolId);
  const rune = getToolRune(game, toolId);
  const tierPrefix = TOOL_TIER_DEFS[tier]?.prefix || '青铜';
  const renamed = base.replace(/^青铜/, tierPrefix).replace(/^开垦/, tier > 1 ? `${tierPrefix}` : '开垦');
  return rune ? `${renamed}·${rune.shortName}` : renamed;
}

export function upgradeToolTier(game, toolId) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  if (!UPGRADEABLE_TOOLS.includes(toolId)) return { ok: false, reason: 'invalid_tool' };
  const st = ensureSandboxFusionState(game);
  const cur = getToolTier(game, toolId);
  if (cur >= 3) return { ok: false, reason: 'max_tier' };
  const nextDef = TOOL_TIER_DEFS[cur + 1];
  if (!nextDef?.cost) return { ok: false, reason: 'invalid_tier' };
  if (!FarmEconomy.exchangeStock(game, nextDef.cost).ok) return { ok: false, reason: 'insufficient_cost' };
  st.toolTiers[toolId] = cur + 1;
  game.audio?.play?.('harvest');
  game.syncBackpack?.();
  game.toast?.(`工具淬炼成功！【${getToolDisplayName(game, toolId)}】解锁 ${nextDef.shapeLabel} 作业！`, 'good');
  return { ok: true, tier: cur + 1, toolId };
}

export function engraveToolRune(game, toolId, runeId) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  if (!UPGRADEABLE_TOOLS.includes(toolId)) return { ok: false, reason: 'invalid_tool' };
  const rune = TOOL_RUNE_DEFS[runeId];
  if (!rune) return { ok: false, reason: 'invalid_rune' };
  const st = ensureSandboxFusionState(game);
  if (st.toolRunes[toolId] === runeId) return { ok: false, reason: 'already_engraved' };
  if (!FarmEconomy.exchangeStock(game, rune.cost).ok) return { ok: false, reason: 'insufficient_cost' };
  st.toolRunes[toolId] = runeId;
  game.audio?.play?.('harvest');
  game.toast?.(`铭刻成功！【${getToolDisplayName(game, toolId)}】已获得【${rune.name}】！`, 'good');
  return { ok: true, toolId, runeId };
}

// 仅探测已加载的九格；预览与落锤共用同一坐标、距离和矿脉储量判定。
export const TOOL_REACH = 118;
export function canHarvestTile(tile, tool) {
  if (!tile || tile.building || tile.buildingPartOf || tile.ruin || tile.crop) return false;
  if (tile.rock) return tool === 'tool_pick' && WorldMod.hasMountainRock(tile);
  const r = tile.resource;
  if (!r || r.forage || r.isMountainRock || !Number.isFinite(r.hp) || r.hp <= 0) return false;
  if (tool === 'tool_axe') return FELLABLE_TREE_TYPES.has(r.type);
  return tool === 'tool_pick' && (r.type === 'stone' || !!resolveMineableVeinOutput(r));
}

export function resolveHarvestTarget(world, player, tool, tx, ty, mouse = {}) {
  const center = WorldMod.getTile(world, tx, ty, false);
  if (!center || center.building || center.buildingPartOf || center.ruin || center.crop) return null;
  const half = TILE_SIZE / 2;
  const mx = Number.isFinite(mouse.worldX) ? mouse.worldX : tx * TILE_SIZE + half;
  const my = Number.isFinite(mouse.worldY) ? mouse.worldY : ty * TILE_SIZE + half;
  let best = null, distance = Infinity;
  for (let y = ty - 1; y <= ty + 1; y++) {
    for (let x = tx - 1; x <= tx + 1; x++) {
      const t = WorldMod.getTile(world, x, y, false);
      if (!canHarvestTile(t, tool)) continue;
      const cx = x * TILE_SIZE + half, cy = y * TILE_SIZE + half;
      if ((cx - player.x) ** 2 + (cy - player.y) ** 2 > TOOL_REACH ** 2) continue;
      if (t === center) return t;
      const d = (cx - mx) ** 2 + (cy - my) ** 2;
      if (d < distance) { best = t; distance = d; }
    }
  }
  return best;
}

/**
 * 返回工具淬炼阶梯对应的地块偏移阵列：
 * T1: 1×1；T2: 沿主角面向垂直展开 1×3；T3: 3×3 九宫格
 */
export function getToolSweepOffsets(game, toolId, playerX, playerY, targetTx, targetTy) {
  const tier = getToolTier(game, toolId);
  if (tier <= 1) return [[0, 0]];
  if (tier === 2) {
    const dx = (targetTx * TILE_SIZE + 16) - (playerX || 0);
    const dy = (targetTy * TILE_SIZE + 16) - (playerY || 0);
    if (Math.abs(dx) >= Math.abs(dy)) {
      return [[0, 0], [0, -1], [0, 1]];
    }
    return [[0, 0], [-1, 0], [1, 0]];
  }
  const out = [];
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      out.push([ox, oy]);
    }
  }
  return out;
}

export function getToolPowerMultiplier(game, toolId) {
  const tier = getToolTier(game, toolId);
  const tierMult = TOOL_TIER_DEFS[tier]?.powerMult || 1.0;
  const rune = getToolRune(game, toolId);
  const runeMult = rune?.powerMult || 1.0;
  const resMods = getFusionStatModifiers(game);
  const veinMult = (toolId === 'tool_pick' && resMods.minePowerMult > 1) ? resMods.minePowerMult : 1.0;
  return tierMult * runeMult * veinMult;
}

export function onToolActionSuccess(game, toolId, bonusItemId = null, fxX = null, fxY = null, dropBonus = null) {
  const rune = getToolRune(game, toolId);
  if (!rune || !game?.player) return { extraDropped: false };
  let extraDropped = false;
  if (rune.id === 'mending') {
    const p = game.player;
    p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + rune.qiRestore);
    p.sanity = Math.min(100, (p.sanity || 0) + rune.sanityRestore);
  }
  if (rune.id === 'fortune' && bonusItemId && Object.prototype.hasOwnProperty.call(ITEMS, bonusItemId)) {
    if (Math.random() < rune.extraDropChance) {
      if (dropBonus) dropBonus(bonusItemId);
      else game.addItem?.(bonusItemId, 1);
      extraDropped = true;
      if (Number.isFinite(fxX) && Number.isFinite(fxY)) {
        game.spawnFloat?.(fxX, fxY - 18, `时运 +1 ${ITEMS[bonusItemId]?.name || bonusItemId}`, '#fbbf24');
      }
    }
  }
  return { extraDropped };
}

// ============================================================================
// 6. 万象宗门供奉册 · 六殿复兴 (广度收集清单)
// ============================================================================

export function isBundleComplete(game, bundleId) {
  const def = OFFERING_BUNDLE_MAP.get(bundleId);
  if (!def) return false;
  const done = game?.sandboxFusion?.bundles?.[bundleId];
  return Array.isArray(done) && def.slots.every(s => done.includes(s.itemId));
}

export function getCompletedBundleIds(game) {
  const res = [];
  for (const b of OFFERING_BUNDLES) {
    if (isBundleComplete(game, b.id)) res.push(b.id);
  }
  return res;
}

export function submitOfferingSlot(game, bundleId, itemId) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  const def = OFFERING_BUNDLE_MAP.get(bundleId);
  if (!def) return { ok: false, reason: 'unknown_bundle' };
  const slot = def.slots.find(s => s.itemId === itemId);
  if (!slot) return { ok: false, reason: 'unknown_slot' };
  const st = ensureSandboxFusionState(game);
  const done = Array.isArray(st.bundles[bundleId]) ? st.bundles[bundleId] : [];
  if (done.includes(itemId)) return { ok: false, reason: 'already_submitted' };
  if ((game.inv?.[itemId] || 0) < slot.qty) return { ok: false, reason: 'insufficient_stock' };

  const consumed = FarmEconomy.consumeLedgerStock(game, itemId, slot.qty);
  if (!consumed.ok) return consumed;
  done.push(itemId);
  st.bundles[bundleId] = done;
  game.addItem?.('science', 18);
  game.audio?.play?.('harvest');

  const hallCompleted = def.slots.every(s => done.includes(s.itemId));
  let allCompleted = false;
  if (hallCompleted) {
    game.addItem?.('credits', 220);
    game.addItem?.('science', 60);
    game.toast?.(`万象殿堂复兴！【${def.name}】供奉圆满，永久激活：${def.rewardTitle}`, 'good');
    game.addLog?.(`【万象供奉册】${def.name} 圆满复苏！获得永久加成：${def.rewardTitle}`, 'gold');
    if (!st.bundleCelebrated && getCompletedBundleIds(game).length === OFFERING_BUNDLES.length) {
      st.bundleCelebrated = true;
      allCompleted = true;
      game.addItem?.('credits', 1000);
      game.addItem?.('science', 300);
      game.toast?.('万象宗门六殿全兴！全属性永久 +8%，赏灵石币 +1000、悟道科研 +300！', 'good');
    }
  } else {
    game.toast?.(`已向【${def.name}】献上 ${ITEMS[itemId]?.name || itemId}×${slot.qty}（悟道 +18）`, 'good');
  }
  game.syncBackpack?.();
  return { ok: true, hallCompleted, allCompleted };
}

// ============================================================================
// 7. 天工百味丹鼎 (四格自由投料标签求值引擎)
// ============================================================================

export function evaluateAlchemyPot(slotItemIds) {
  const tags = {
    grain: 0, herb: 0, meat: 0, fish: 0, spirit: 0,
    sweet: 0, cold: 0, rare: 0, food: 0, fuel: 0, inedible: 0,
  };
  if (!Array.isArray(slotItemIds) || slotItemIds.length !== 4) {
    return { ok: false, reason: 'need_4_slots', tags, formula: null };
  }
  for (const id of slotItemIds) {
    if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(ALCHEMY_INGREDIENT_TAGS, id)) {
      return { ok: false, reason: 'invalid_ingredient', tags, formula: null };
    }
    const spec = ALCHEMY_INGREDIENT_TAGS[id];
    for (const [tk, tv] of Object.entries(spec)) {
      tags[tk] = Number(((tags[tk] || 0) + tv).toFixed(2));
    }
  }
  const sorted = [...ALCHEMY_POT_FORMULAS].sort((a, b) => b.priority - a.priority);
  const formula = sorted.find(f => f.match(tags)) || sorted[sorted.length - 1];
  return { ok: true, tags, formula };
}

// 丹鼎在野外只认掌门随身的四份实物。配伍预览、主机扣账与客机托管共享同一套预检。
export function planAlchemyPot(game, slotItemIds) {
  const check = evaluateAlchemyPot(slotItemIds);
  if (!check.ok || !check.formula) return check;
  const field = !!game?.coreOverhaul && !isPlayerNearStorage(game).ok;
  const needMap = {};
  for (const id of slotItemIds) needMap[id] = (needMap[id] || 0) + 1;
  const usage = field ? getPocketUsage(game) : null;
  const pack = game?.coreOverhaul?.pocket || {};
  let freed = 0;
  for (const [id, n] of Object.entries(needMap)) {
    if (!(game?.inv?.[id] >= n) || (field && !(pack[id] >= n))) {
      return { ...check, ok: false, reason: 'insufficient_stock', field, missing: id };
    }
    if (field && pack[id] === n) freed++;
  }
  if (field && !pack[check.formula.outItem] && usage.usedSlots - freed >= usage.maxSlots) {
    return { ...check, ok: false, reason: 'slots_full', field };
  }
  return { ...check, needMap, field };
}

// 此时产物已记入总账和批次表，只分配位置。回执延迟或偶得双成时可能需要寄存余量。
export function placeAlchemyYield(game, id, n, field) {
  if (!game?.coreOverhaul || !ITEMS[id] || !Number.isSafeInteger(n) || n < 1) return;
  if (field) {
    const accepted = canPocketAccept(game, id, n).acceptedQty;
    const pack = game.coreOverhaul.pocket;
    if (accepted > 0) pack[id] = (pack[id] || 0) + accepted;
    if (accepted < n) game.toast?.('行囊已满，余下成品已转仓', 'warn');
  }
  reconcilePocketAndStorage(game);
}

export function brewAlchemyPot(game, slotItemIds) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  const plan = planAlchemyPot(game, slotItemIds);
  if (!plan.ok) return plan;
  const { formula: f, needMap, field } = plan;
  const before = field ? Object.keys(needMap).map(id => [id, game.inv[id], game.coreOverhaul.pocket[id]]) : [];
  const mods = getFusionStatModifiers(game);
  const critDouble = mods.craftCritChance > 0 && Math.random() < mods.craftCritChance;
  const outQty = f.outQty * (critDouble ? 2 : 1);
  const prod = FarmEconomy.exchangeStock(game, needMap, { [f.outItem]: outQty }, {
    quality: critDouble ? 'silver' : 'normal',
  });
  if (!prod.ok) return prod;
  for (const [id, total, carried] of before) settleFieldSpend(game, id, total, carried);
  placeAlchemyYield(game, f.outItem, outQty, field);

  const st = ensureSandboxFusionState(game);
  st.stats.potCrafts = (st.stats.potCrafts || 0) + 1;
  let newlyDiscovered = false;
  if (!st.discoveredPotFormulas.includes(f.id)) {
    st.discoveredPotFormulas.push(f.id);
    newlyDiscovered = true;
    game.addItem?.('science', 15);
    if (game.player) game.player.sanity = Math.min(100, (game.player.sanity || 0) + 12);
  }
  blendFreshnessOnGain(game, f.outItem, outQty);
  game.stats = game.stats || {};
  game.stats.craftsDone = (game.stats.craftsDone || 0) + 1;
  game.audio?.play?.('harvest');
  game.syncBackpack?.();
  const outName = ITEMS[f.outItem]?.name || f.outItem;
  game.toast?.(
    `百味丹鼎成丹：${outName}×${outQty}${critDouble ? '（百工双成！）' : ''}${newlyDiscovered ? ' · 新图谱顿悟 +15科研/+12道心！' : ''}`,
    'good'
  );
  return { ok: true, formula: f, outItem: f.outItem, outQty, critDouble, newlyDiscovered };
}

// ============================================================================
// 8. 灵粮保鲜、腐败沤肥循环 & 斩魔淬魂心魔反哺
// ============================================================================

export function hasColdPreservationFacility(game) {
  const sw = game?.worlds?.surface;
  if (!sw?._buildingCoords) return false;
  const coldIds = new Set(['grand_warehouse', 'warehouse_grand', 'ferment_barrel', 'artisan_keg', 'drying_rack', 'alchemy_hall']);
  for (const key of sw._buildingCoords) {
    const [tx, ty] = key.split(',').map(Number);
    const b = WorldMod.getTile?.(sw, tx, ty, false)?.building;
    if (b && !b.blueprint && !b.hostile && Number(b.hp) > 0 && coldIds.has(b.id)) {
      return true;
    }
  }
  return false;
}

export function compostPerishableItem(game, itemId, qty = 1) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  if (!PERISHABLE_ITEMS.includes(itemId)) return { ok: false, reason: 'not_perishable' };
  const amount = Math.max(1, Math.floor(Number(qty) || 1));
  if ((game.inv?.[itemId] || 0) < amount) return { ok: false, reason: 'insufficient_stock' };

  const fertGain = amount * 2;
  const spent = FarmEconomy.exchangeStock(game, { [itemId]: amount }, { fertilizer: fertGain });
  if (!spent.ok) return spent;
  const st = ensureSandboxFusionState(game);
  st.freshness[itemId] = Math.min(100, (st.freshness[itemId] ?? 100) + 25);
  st.stats.compostProduced = (st.stats.compostProduced || 0) + fertGain;
  game.audio?.play?.('plant');
  game.syncBackpack?.();
  game.toast?.(`已将 ${ITEMS[itemId]?.name || itemId}×${amount} 沤制为【聚灵草木灰肥 ×${fertGain}】，余粮鲜度回升！`, 'good');
  return { ok: true, fertGain };
}

export function onNewDayFusion(game) {
  if (!isHostAuthority(game)) return;
  const st = ensureSandboxFusionState(game);
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  if (day <= st.lastFreshnessDay) return;
  const elapsedDays = Math.min(5, day - st.lastFreshnessDay);
  st.lastFreshnessDay = day;

  const seasonId = SEASONS[game.seasonIdx || 0]?.id || 'spring';
  const seasonMult = seasonId === 'winter' ? 0.5 : (seasonId === 'summer' ? 1.25 : 1.0);
  const coldMult = hasColdPreservationFacility(game) ? 0.40 : 1.0;
  const bundleMult = isBundleComplete(game, 'alchemy') ? 0.60 : 1.0;
  const dailyDecay = Math.max(4, Math.round(14 * seasonMult * coldMult * bundleMult)) * elapsedDays;

  let totalComposted = 0;
  for (const id of PERISHABLE_ITEMS) {
    const stock = Math.floor(Number(game.inv?.[id]) || 0);
    if (stock <= 0) {
      st.freshness[id] = 100;
      continue;
    }
    const nextF = clamp((st.freshness[id] ?? 100) - dailyDecay, 0, 100);
    st.freshness[id] = nextF;
    // 克制温和：仅当鲜度跌破 25 且存粮 > 3 时，转化 1~2 份为草木灰肥并把余粮鲜度拨回 68%
    if (nextF < 25 && stock > 3) {
      const spoilQty = Math.min(2, stock - 2, storedUnits(game,id));
      if (spoilQty < 1) continue;
      const fert = spoilQty;
      const spent = FarmEconomy.exchangeStock(game, { [id]: spoilQty }, { fertilizer: fert });
      if (!spent.ok) continue;
      totalComposted += fert;
      st.freshness[id] = 68;
      st.stats.compostProduced = (st.stats.compostProduced || 0) + fert;
    }
  }
  if (totalComposted > 0) {
    game.addLog?.(`[灵粮保鲜] ${totalComposted} 份陈旧余粮自动沤制为【聚灵草木灰肥 ×${totalComposted}】，建造酿酒桶、灵植烘干架或宗门巨仓可大幅保鲜！`, 'gold');
  }

  // 灵泉渔获殿圆满奖励：每晨自动润泽宗门核心周边 12 格内所有已垦灵田！
  if (isBundleComplete(game, 'river')) {
    const sw = game.worlds?.surface;
    if (sw && sw._tilledCoords) {
      const cx = Number.isFinite(sw.spawnX) ? sw.spawnX : 44;
      const cy = Number.isFinite(sw.spawnY) ? sw.spawnY : 44;
      let watered = 0;
      for (const key of sw._tilledCoords) {
        const [tx, ty] = key.split(',').map(Number);
        if (Math.hypot(tx - cx, ty - cy) <= 14) {
          const t = WorldMod.getTile?.(sw, tx, ty, false);
          if (t && t.tilled && !t.draining) {
            t.moisture = Math.max(Number(t.moisture) || 0, 0.85);
            t.lastMoisture = t.moisture;
            t.watered = true;
            WorldMod.markTileDirty?.(sw, t);
            watered++;
          }
        }
      }
      if (watered > 0) {
        game.addLog?.(`[灵泉渔获殿] 晨露灵气润泽了 ${watered} 块宗门灵田！`, 'good');
      }
    }
  }
}

/**
 * 斩魔淬魂（低道心风险反哺）：
 * 当掌门击杀虚空影魔，或在道心 < 45 的心魔试炼态下斩杀强敌/妖王时，
 * 掉落稀世灵粹（纯化灵石 + 概率虚空结晶/秘境阵芯）并瞬回道心与修为！
 */
export function onEnemyKilledInFusion(game, enemy, opts = {}) {
  if (!game?.player || !enemy || enemy._essenceSettled || !isHostAuthority(game)) return null;
  const offer = shadowEssence(enemy);
  const sanity = Number(game.player.sanity ?? 100);
  if (!offer || (!offer.shadow && !(sanity < offer.threshold))) return null;
  enemy._essenceSettled = true;
  const st = ensureSandboxFusionState(game);
  const { stoneBonus, cultBonus, rareId } = offer;
  const rareDrop = sanity < offer.threshold && Math.random()*100 < offer.chancePct && ITEMS[rareId]
    ? rareId : null;

  // 兼容旧模块单独调用。战斗统一经地面战利品结算，修为只走战斗衰减与上限。
  if (!opts.toGround) {
    game.addItem?.('spirit_stone', stoneBonus);
    if (rareDrop) game.addItem?.(rareDrop, 1);
  }
  game.player.sanity = Math.min(100, sanity + offer.sanityGain);
  st.stats.shadowEssenceClaims = (st.stats.shadowEssenceClaims || 0) + 1;
  const extraLbl = rareDrop ? ` · ${ITEMS[rareDrop].name}×1` : '';
  game.spawnFloat?.(enemy.x, enemy.y - 28, '斩魔淬魂', '#c084fc');
  game.spawnParticles?.(enemy.x, enemy.y, '#c084fc', 12);
  game.addLog?.(`【斩魔淬魂】斩杀${enemy.name || '心魔'}，道心回稳。额外${opts.toGround ? '掉落' : '获得'}灵石×${stoneBonus}${extraLbl}。`, 'gold');
  return { stoneBonus, rareDrop, cultBonus, shadow: offer.shadow };
}

// ============================================================================
// 9. 法宝工坊熔合 (多法宝融合圣器) & 原型初炼顿悟
// ============================================================================

export function fuseRelic(game, fusedId) {
  if (!isHostAuthority(game)) return { ok: false, reason: 'host_only' };
  const def = FUSED_RELIC_DEFS[fusedId];
  if (!def) return { ok: false, reason: 'unknown_fused_relic' };
  const st = ensureSandboxFusionState(game);
  if (st.fusedRelics.includes(fusedId)) return { ok: false, reason: 'already_fused' };
  const owned = new Set(Array.isArray(game.ownedEquip) ? game.ownedEquip : []);
  if (game.player?.relic) owned.add(game.player.relic);
  const missing = def.requires.filter(r => !owned.has(r));
  if (missing.length > 0) return { ok: false, reason: 'missing_relics', missing };

  if (typeof game.consumeCost === 'function') {
    if (!game.consumeCost(def.cost)) return { ok: false, reason: 'insufficient_cost' };
  } else {
    for (const [k, v] of Object.entries(def.cost)) {
      if ((game.inv?.[k] || 0) < v) return { ok: false, reason: 'insufficient_cost' };
    }
    for (const [k, v] of Object.entries(def.cost)) game.inv[k] -= v;
  }
  st.fusedRelics.push(fusedId);
  game.audio?.play?.('harvest');
  game.toast?.(`法宝合炼大成！【${def.name}】永久常驻生效！`, 'good');
  game.addLog?.(`【天工熔合】成功合炼复合圣器【${def.name}】！`, 'gold');
  return { ok: true, fusedId };
}

export function recordPrototypeDiscovery(game, kind, key, displayName = '') {
  if (!game || !key) return { discovered: false };
  const st = ensureSandboxFusionState(game);
  const list = kind === 'building' ? st.prototypedBuildings : st.prototypedRecipes;
  if (list.includes(key)) return { discovered: false };
  list.push(key);
  const sciGain = kind === 'building' ? 14 : 10;
  game.addItem?.('science', sciGain);
  if (game.player) {
    game.player.sanity = Math.min(100, (game.player.sanity || 0) + 12);
  }
  const label = displayName || key;
  game.addLog?.(`[原型初炼顿悟] 首次研成【${label}】，顿悟 +${sciGain} 科研、道心 +12！`, 'good');
  return { discovered: true, sciGain, sanityGain: 12 };
}

// ============================================================================
// 10. 动态砖块微群系共鸣 + 统一属性聚合导出 (供 getPlayerStats 无残留叠加)
// ============================================================================

const _resonanceCacheByGame = new WeakMap();

export function getActiveTileResonance(game, forceRefresh = false) {
  if (!game?.player) return null;
  const now = nowClock(game);
  const cached = _resonanceCacheByGame.get(game);
  if (!forceRefresh && cached && (now - cached.at) < 0.9) {
    return cached.value;
  }
  const world = game.getCurrentWorld?.();
  if (!world) return null;
  const ptx = Math.floor(game.player.x / TILE_SIZE);
  const pty = Math.floor(game.player.y / TILE_SIZE);

  let crops = 0, trees = 0, industry = 0, rocks = 0, water = 0;
  const r = 5;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const t = WorldMod.getTile?.(world, ptx + dx, pty + dy, false);
      if (!t) continue;
      if (t.tilled || t.crop) crops++;
      if (t.ground === 'water') water++;
      if (t.rock && Number(t.rock.hp) > 0) rocks++;
      const rt = t.resource?.type;
      if (rt === 'pine' || rt === 'oak' || rt === 'bamboo') trees++;
      else if (rt === 'stone' || rt === 'iron_ore' || rt === 'copper_ore' || rt === 'spirit_ore' || rt === 'coal') rocks++;
      const bid = t.building && !t.building.blueprint && !t.building.hostile ? t.building.id : null;
      if (bid && (BUILDINGS[bid]?.cat === 'factory' || bid === 'furnace' || bid === 'alchemy_stove' || bid === 'alchemy_hall')) {
        industry++;
      }
    }
  }

  let active = null;
  const picks = [
    [industry >= 5 ? industry * 2 : 0, 'forge_hearth'],
    [crops >= 10 ? crops : 0, 'farm_bloom'],
    [trees >= 9 ? trees : 0, 'bamboo_breeze'],
    [water >= 7 ? water * 1.2 : 0, 'spring_mirror'],
    [rocks >= 6 ? rocks * 1.2 : 0, 'vein_bastion'],
  ];
  picks.sort((a, b) => b[0] - a[0]);
  if (picks[0][0] > 0) active = TILE_RESONANCE_DEFS[picks[0][1]];

  _resonanceCacheByGame.set(game, { at: now, value: active });
  return active;
}

export function getFusionStatModifiers(game) {
  const st = game?.sandboxFusion;
  let dmgMult = 1.0;
  let defBonus = 0;
  let defMult = 1.0;
  let speedMult = 1.0;
  let critBonus = 0;
  let critMultBonus = 0;
  let qiRegenBonus = 0;
  let sanityRegenBonus = 0;
  let cultMult = 1.0;
  let autoZap = false;
  let infectResist = 0;
  let cropGrowthMult = 1.0;
  let craftCritChance = 0;
  let consumableMult = 1.0;
  let powerBonus = 1.0;
  let minePowerMult = 1.0;
  let zeroTeleportCd = false;

  // 1) 六殿供奉册加成
  const completed = getCompletedBundleIds(game);
  if (completed.includes('pastoral')) cropGrowthMult *= 1.25;
  if (completed.includes('artisan')) craftCritChance += 0.20;
  if (completed.includes('alchemy')) consumableMult *= 1.20;
  if (completed.includes('tech')) {
    zeroTeleportCd = true;
    powerBonus *= 1.15;
  }
  if (completed.includes('combat')) {
    dmgMult *= 1.12;
    defMult *= 1.12;
    critBonus += 0.08;
  }
  if (completed.length === OFFERING_BUNDLES.length) {
    dmgMult *= 1.08;
    defMult *= 1.08;
    speedMult *= 1.08;
  }

  // 2) 法宝合炼圣器（每帧干净重算，零残留）
  for (const fid of st?.fusedRelics || []) {
    const eff = FUSED_RELIC_DEFS[fid]?.effects;
    if (!eff) continue;
    if (eff.qiRegen) qiRegenBonus = Math.max(qiRegenBonus, eff.qiRegen);
    if (eff.cultMult) cultMult = Math.max(cultMult, eff.cultMult);
    if (eff.speedMult) speedMult = Math.max(speedMult, eff.speedMult);
    if (eff.defBonus) defBonus = Math.max(defBonus, eff.defBonus);
    if (eff.sanityRegen) sanityRegenBonus = Math.max(sanityRegenBonus, eff.sanityRegen);
    if (eff.infectResist) infectResist = Math.max(infectResist, eff.infectResist);
    if (eff.autoZap) autoZap = true;
    if (eff.critBonus) critBonus += eff.critBonus;
  }

  // 3) 动态环境砖块灵脉共鸣
  const resonance = getActiveTileResonance(game);
  if (resonance) {
    if (resonance.qiRegenBonus) qiRegenBonus += resonance.qiRegenBonus;
    if (resonance.sanityRegenBonus) sanityRegenBonus += resonance.sanityRegenBonus;
    if (resonance.speedMult) speedMult *= resonance.speedMult;
    if (resonance.dmgMult) dmgMult *= resonance.dmgMult;
    if (resonance.defBonus) defBonus += resonance.defBonus;
    if (resonance.minePowerMult) minePowerMult *= resonance.minePowerMult;
  }

  // 4) 心魔淬锋（低道心 < 45 高危增伤反哺）
  const lowSanityEdge = Number(game?.player?.sanity ?? 100) < 45;
  if (lowSanityEdge) {
    critBonus += 0.08;
    critMultBonus += 0.25;
  }

  return {
    dmgMult,
    defBonus,
    defMult,
    speedMult,
    critBonus,
    critMultBonus,
    qiRegenBonus,
    sanityRegenBonus,
    cultMult,
    autoZap,
    infectResist,
    cropGrowthMult,
    craftCritChance,
    consumableMult,
    powerBonus,
    minePowerMult,
    zeroTeleportCd,
    lowSanityEdge,
    resonance,
    completedBundles: completed,
  };
}

// ============================================================================
// 11. 灵脉锚点传送网 (Waystone Fast Travel)
// ============================================================================

export function getSpiritWaystones(game) {
  const sw = game?.worlds?.surface;
  if (!sw) return [];
  const list = [];
  const seen = new Set();
  const spawnX = Number.isFinite(sw.spawnX) ? Math.floor(sw.spawnX) : 44;
  const spawnY = Number.isFinite(sw.spawnY) ? Math.floor(sw.spawnY) : 44;
  list.push({
    id: `spawn:${spawnX},${spawnY}`,
    name: '宗门残火营地（起点锚点）',
    buildingId: 'campfire',
    tx: spawnX,
    ty: spawnY,
    biome: WorldMod.getBiomeName?.(sw, spawnX, spawnY) || '宗门灵域',
  });
  seen.add(`${spawnX},${spawnY}`);

  if (sw._buildingCoords) {
    for (const key of sw._buildingCoords) {
      const [tx, ty] = key.split(',').map(Number);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      const t = WorldMod.getTile?.(sw, tx, ty, false);
      const b = t?.building;
      if (!b || b.blueprint || b.hostile || !(Number(b.hp) > 0) || !WAYSTONE_BUILDING_IDS.has(b.id)) continue;
      // 过近的同类节点去重合并（至少相距 10 格才成独立传送点）
      let tooClose = false;
      for (const ex of list) {
        if (Math.hypot(ex.tx - tx, ex.ty - ty) < 10) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const bName = BUILDINGS[b.id]?.name || b.id;
      const biome = WorldMod.getBiomeName?.(sw, tx, ty) || '灵域';
      list.push({
        id: `ws:${b.id}:${tx},${ty}`,
        name: `${bName} · ${biome}`,
        buildingId: b.id,
        tx,
        ty,
        biome,
      });
      if (list.length >= 16) break;
    }
  }
  return list;
}

export function teleportToWaystone(game, waystoneId) {
  if (!game?.player) return { ok: false, reason: 'no_player' };
  if (game.activeLayer === 'siege' || game.expeditions?.active) {
    return { ok: false, reason: 'combat_locked' };
  }
  const st = ensureSandboxFusionState(game);
  const mods = getFusionStatModifiers(game);
  if (!mods.zeroTeleportCd && st.waystoneCd > 0) {
    return { ok: false, reason: 'cooldown', secondsLeft: Math.ceil(st.waystoneCd) };
  }
  const list = getSpiritWaystones(game);
  const target = list.find(w => w.id === waystoneId);
  if (!target) return { ok: false, reason: 'not_found' };

  const sw = game.worlds?.surface;
  if (!sw) return { ok: false, reason: 'no_surface' };
  game.activeLayer = 'surface';
  // 寻找锚点周围 2 格内不卡墙的落地格
  let landTx = target.tx;
  let landTy = target.ty;
  const offsets = [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 2], [2, 0]];
  for (const [ox, oy] of offsets) {
    if (!WorldMod.isTileBlocked?.(sw, target.tx + ox, target.ty + oy, false, false, false)) {
      landTx = target.tx + ox;
      landTy = target.ty + oy;
      break;
    }
  }
  game.player.x = landTx * TILE_SIZE + 16;
  game.player.y = landTy * TILE_SIZE + 16;
  st.waystoneCd = mods.zeroTeleportCd ? 0 : 18;
  st.stats.waystoneTeleports = (st.stats.waystoneTeleports || 0) + 1;
  game.effects?.push?.({ type: 'shockwave', x: game.player.x, y: game.player.y, radius: 96, life: 0.45, maxLife: 0.45, color: '#38f9d7' });
  game.spawnParticles?.(game.player.x, game.player.y, '#38f9d7', 18);
  game.audio?.play?.('harvest');
  game.toast?.(`灵脉缩地成寸！已传送至【${target.name}】`, 'good');
  return { ok: true, target };
}

// ============================================================================
// 12. 一键扫掠归仓 (Quick Stack) + 天工问材逆向反查 (Reverse Recipe Guide)
// ============================================================================

registerNetCommand('pouch:sweep', { actorLocal: true, executeHost: quickStackNearbyLoot });

export function quickStackNearbyLoot(game) {
  if (!game) return { ok: false, collectedTypes: 0, collectedQty: 0 };
  const layer = game.activeLayer || 'surface';
  let collectedTypes = 0;
  let collectedQty = 0;
  const gained = {};
  if (Array.isArray(game.lootDrops)) {
    for (const drop of game.lootDrops) {
      if (!drop || drop.collected || drop.settled || drop.visualOnly || !drop.itemId || !game.player) continue;
      if (drop.layer && drop.layer !== layer) continue;
      if (!Object.hasOwn(ITEMS, drop.itemId) || !Number.isSafeInteger(drop.qty) || drop.qty <= 0) continue;
      if ((drop.age || 0) < (drop.pickupDelay || 0) || !(Math.hypot(drop.x - game.player.x, drop.y - game.player.y) <= 5 * TILE_SIZE)) continue;
      const qty = receiveToPocket(game, drop.itemId, drop.qty, drop).acceptedQty;
      if (!qty) continue;
      drop.qty -= qty;
      if (!drop.qty) drop.collected = true;
      gained[drop.itemId] = (gained[drop.itemId] || 0) + qty;
      collectedQty += qty;
    }
    game.lootDrops = game.lootDrops.filter(d => d && !d.collected);
  }
  collectedTypes = Object.keys(gained).length;
  game.sortBackpackStorage?.();
  const st = ensureSandboxFusionState(game);
  st.stats.quickStacks = (st.stats.quickStacks || 0) + 1;
  game.audio?.play?.('click');
  if (collectedQty > 0) {
    game.toast?.(`已将附近 ${collectedTypes} 种物资共 ${collectedQty} 件收入行囊。`, 'good');
  } else {
    game.toast?.('5 格内没有能装进行囊的物资，已整理物品。', 'good');
  }
  return { ok: true, collectedTypes, collectedQty };
}

/**
 * 天工问材（逆向合成查表）：查询任意物品能用于哪些配方、建筑、装备锻造与万象供奉
 */
export function lookupItemUsages(itemId) {
  if (!itemId || typeof itemId !== 'string') {
    return { recipes: [], buildings: [], equipment: [], bundles: [], potTags: null };
  }
  const recipes = RECIPES.filter(r => r?.in && Object.prototype.hasOwnProperty.call(r.in, itemId)).slice(0, 10);
  const buildings = Object.values(BUILDINGS)
    .filter(b => !b.legacyOnly && b?.cost && Object.prototype.hasOwnProperty.call(b.cost, itemId))
    .slice(0, 8);
  const equipment = [];
  for (const group of ['weapons', 'armors', 'relics']) {
    for (const eq of Object.values(EQUIPMENT[group] || {})) {
      if (eq?.cost && Object.prototype.hasOwnProperty.call(eq.cost, itemId)) {
        equipment.push({ ...eq, equipGroup: group });
      }
    }
  }
  const bundles = [];
  for (const b of OFFERING_BUNDLES) {
    const slot = b.slots.find(s => s.itemId === itemId);
    if (slot) bundles.push({ bundleId: b.id, bundleName: b.name, qty: slot.qty });
  }
  const potTags = ALCHEMY_INGREDIENT_TAGS[itemId] || null;
  return { recipes, buildings, equipment: equipment.slice(0, 6), bundles, potTags };
}

// ============================================================================
// 13. 主帧更新入口 (节流低开销，0 帧率负担)
// ============================================================================

const _tickStateByGame = new WeakMap();

export function updateSandboxFusion(game, dt) {
  if (!game || !Number.isFinite(dt) || dt <= 0) return;
  const st = ensureSandboxFusionState(game);
  if (st.waystoneCd > 0) {
    st.waystoneCd = Math.max(0, st.waystoneCd - dt);
  }
  let ts = _tickStateByGame.get(game);
  if (!ts) {
    ts = { billAccum: 0, pruneAccum: 0 };
    _tickStateByGame.set(game, ts);
  }
  ts.pruneAccum += dt;
  if (ts.pruneAccum >= 2.0) {
    ts.pruneAccum = 0;
    pruneTaskReservations(game);
  }
  if (st.bills.length || isStewarding(game)) {
    ts.billAccum += dt;
    if (ts.billAccum>=.05-1e-8) {
      const workTime=ts.billAccum;
      ts.billAccum=0;
      tickWorkBills(game,st,ts,workTime);
    }
  } else ts.billAccum=0;
  // 玩家处于动态环境灵脉共鸣时缓慢滋养道心/灵气
  const res = getActiveTileResonance(game);
  if (res && game.player && !game.player.downed) {
    if (res.qiRegenBonus > 0) {
      game.player.qi = Math.min(game.player.maxQi || 100, (game.player.qi || 0) + res.qiRegenBonus * dt);
    }
    if (res.sanityRegenBonus > 0 && !game.player.inDarkness) {
      game.player.sanity = Math.min(100, (game.player.sanity || 0) + res.sanityRegenBonus * dt * 0.45);
    }
  }
}
