// 山海狩猎 · 围栏畜牧 · 四境生态 Boss 战核心目录（v3.8.0）
// 100% 原创国风命名、零系统 Emoji、零外部参考名，严格通过反套利定价与 8 大品类契约。

// ============================================================================
// 1. 狩猎、畜牧、Boss 魂核与召唤物（RANCH_ITEMS）
// ============================================================================
export const RANCH_ITEMS = {
  // --- 狩猎 / 畜牧基础 ---
  beast_leather: {
    name: '兽皮', icon: '皮', uiIcon: 'ore', cat: 'mat', price: 16,
    desc: '在屠宰台剥下的整张兽皮。可缝制护甲内衬、行军干粮囊，也能用来做踏云疾风履。',
  },
  beast_bone: {
    name: '兽骨', icon: '骨', uiIcon: 'ore', cat: 'mat', price: 14,
    desc: '分解中型或大型兽尸得到的硬骨。磨成骨粉可配制肥料，完整的兽骨可用来雕刻玄冰祭角。',
  },
  hay_bundle: {
    name: '干草束', icon: '草', uiIcon: 'crop', cat: 'crop', price: 10, isFeed: true, nutritionValue: 1.5,
    desc: '晒干扎紧的草料。冬天或牧场缺草时，放进【草料槽】给牲畜补食。',
  },
  carcass_small: {
    name: '小型兽尸', icon: '小', uiIcon: 'beast', cat: 'mat', price: 110,
    desc: '家鸡、绿头鸭、山兔等小型猎物的尸体，需带回【屠宰台】分解为鲜肉、羽毛或兽皮。',
  },
  carcass_medium: {
    name: '中型兽尸', icon: '中', uiIcon: 'beast', cat: 'mat', price: 125,
    desc: '野猪、绵羊、山羊、鹿等中型猎物的尸体，带回【屠宰台】分解为大量鲜肉、兽皮与兽骨。',
  },
  carcass_large: {
    name: '大型兽尸', icon: '大', uiIcon: 'beast', cat: 'mat', price: 210,
    desc: '奶牛、蛮牛、白虎、巨兽等大型猎物的尸体，带回【屠宰台】分解为丰厚鲜肉、厚兽皮与坚骨。',
  },

  // --- Boss 魂核 (3) ---
  boss_core_bronze: {
    name: '青铜古煞魂核', icon: '核', uiIcon: 'gem', cat: 'relic', price: 260,
    isBossCore: true, bossId: 'boss_bronze',
    desc: '击败【青铜古煞王】必掉的青铜煞气晶核，是锻造动作饰品【踏云疾风履】的核心秘宝！',
  },
  boss_core_frost: {
    name: '昆仑寒渊妖核', icon: '核', uiIcon: 'gem', cat: 'relic', price: 320,
    isBossCore: true, bossId: 'boss_deerclops',
    desc: '击败【昆仑独眼妖王】必掉的极寒冰魄妖核，是锻造动作饰品【缩地归宗镜】的核心秘宝！',
  },
  boss_core_dragon: {
    name: '玄晶古龙逆鳞核', icon: '核', uiIcon: 'gem', cat: 'relic', price: 420,
    isBossCore: true, bossId: 'boss_crystal_dragon',
    desc: '击败【地脉玄晶古龙王】必掉的古龙逆鳞魂核，是锻造动作饰品【玄铁飞爪索】的核心秘宝！',
  },

  // --- Boss 主动召唤物 (3) ---
  boss_summon_bronze: {
    name: '青铜煞铃', icon: '铃', uiIcon: 'warning', cat: 'boss', price: 120,
    isBossSummon: true, summonsBoss: 'boss_bronze',
    desc: '在荒野野区或地脉矿洞摇响青铜煞铃，可主动引出【青铜古煞王】展开决战（安全区内不可使用）。',
  },
  boss_summon_frost: {
    name: '玄冰祭角', icon: '角', uiIcon: 'warning', cat: 'boss', price: 180,
    isBossSummon: true, summonsBoss: 'boss_deerclops',
    desc: '在荒野野区或寒原吹响玄冰祭角，可主动唤来【昆仑独眼妖王】一决高下（安全区内不可使用）。',
  },
  boss_summon_dragon: {
    name: '地脉龙引香', icon: '香', uiIcon: 'warning', cat: 'boss', price: 260,
    isBossSummon: true, summonsBoss: 'boss_crystal_dragon',
    desc: '在荒野野区或地脉深窟点燃龙引香，可主动唤醒【地脉玄晶古龙王】挑战（安全区内不可使用）。',
  },
};

// ============================================================================
// 2. 物品归类表（RANCH_ITEM_CATEGORY_MAP）
// ============================================================================
export const RANCH_ITEM_CATEGORY_MAP = Object.freeze({
  beast_leather: 'ore_material',
  beast_bone: 'ore_material',
  hay_bundle: 'seed_crop',
  carcass_small: 'ore_material',
  carcass_medium: 'ore_material',
  carcass_large: 'ore_material',
  boss_core_bronze: 'relic_special',
  boss_core_frost: 'relic_special',
  boss_core_dragon: 'relic_special',
  boss_summon_bronze: 'scroll_talisman',
  boss_summon_frost: 'scroll_talisman',
  boss_summon_dragon: 'scroll_talisman',
});

// ============================================================================
// 3. 7 种新增野生 / 畜牧动物（RANCH_SPECIES）+ 原有 6 种神兽狩猎/畜牧扩展字段
// ============================================================================
// 屠宰台和配方共用同一份产量表。狩猎与牧场只产出整具兽尸。
export const CARCASS_BUTCHER_YIELDS = Object.freeze({
  carcass_small: Object.freeze({ meat: 2, beast_leather: 1, duck_feather: 1 }),
  carcass_medium: Object.freeze({ meat: 4, beast_leather: 2, beast_bone: 1 }),
  carcass_large: Object.freeze({ meat: 6, beast_leather: 4, beast_bone: 2 }),
});

function carcassDrops(carcassType) {
  return { carcassType, huntLoot: [[carcassType, 1]], slaughterYield: [[carcassType, 1]] };
}

export const RANCH_SPECIES = {
  spirit_chicken: {
    id: 'spirit_chicken', name: '家鸡', icon: '鸡',
    hp: 45, dmg: 4, speed: 88, rideSpeed: 0, rideable: false,
    food: 'rice', favFood: 'rice', premiumFood: 'golden_corn',
    tameMode: 'peaceful', maxTorpor: 60, skittishRadius: 95, tameReq: 40,
    role: '牧场产蛋灵禽', color: '#f5efe6',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.25,
    productId: 'spirit_egg', rareProductId: 'gold_spirit_egg', productCycleSec: 95,
    breedCycleDays: 3, offspringMax: 2,
    ...carcassDrops('carcass_small'),
  },
  spirit_duck: {
    id: 'spirit_duck', name: '绿头鸭', icon: '鸭',
    hp: 55, dmg: 5, speed: 92, rideSpeed: 0, rideable: false,
    food: 'rice', favFood: 'rice', premiumFood: 'fish_shrimp',
    tameMode: 'peaceful', maxTorpor: 65, skittishRadius: 95, tameReq: 45,
    role: '水畔产蛋灵鸭', color: '#48a999',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.3,
    productId: 'duck_egg', rareProductId: 'duck_feather', productCycleSec: 105,
    breedCycleDays: 3, offspringMax: 2,
    ...carcassDrops('carcass_small'),
  },
  wild_rabbit: {
    id: 'wild_rabbit', name: '山兔', icon: '兔',
    hp: 40, dmg: 4, speed: 138, rideSpeed: 0, rideable: false,
    food: 'turnip_jade', favFood: 'turnip_jade', premiumFood: 'spring_berry',
    tameMode: 'peaceful', maxTorpor: 55, skittishRadius: 150, tameReq: 55,
    role: '敏捷祥瑞玉兔', color: '#f2f4f8',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.25,
    productId: 'rabbit_foot', rareProductId: 'rabbit_foot', productCycleSec: 150,
    breedCycleDays: 3, offspringMax: 2,
    ...carcassDrops('carcass_small'),
  },
  wild_boar: {
    id: 'wild_boar', name: '黑毛野猪', icon: '猪',
    hp: 135, dmg: 18, speed: 112, rideSpeed: 0, rideable: false,
    food: 'spring_potato', favFood: 'spring_potato', premiumFood: 'honey_yam',
    tameMode: 'knockout', maxTorpor: 110, skittishRadius: 0, tameReq: 90,
    role: '松露寻宝玄猪', color: '#4a4340',
    diet: 'omnivore', penAnimal: true, revengeChance: 0.45, nutritionNeed: 0.6,
    productId: 'wild_truffle', rareProductId: 'wild_truffle', productCycleSec: 145,
    breedCycleDays: 4, offspringMax: 2,
    ...carcassDrops('carcass_medium'),
  },
  spirit_sheep: {
    id: 'spirit_sheep', name: '绵羊', icon: '羊',
    hp: 95, dmg: 8, speed: 86, rideSpeed: 0, rideable: false,
    food: 'hay_bundle', favFood: 'hay_bundle', premiumFood: 'rice',
    tameMode: 'peaceful', maxTorpor: 85, skittishRadius: 105, tameReq: 65,
    role: '产绒剪毛灵羊', color: '#eef2f5',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.5,
    productId: 'spirit_wool', rareProductId: 'spirit_wool', productCycleSec: 120, shearable: true,
    breedCycleDays: 4, offspringMax: 1,
    ...carcassDrops('carcass_medium'),
  },
  spirit_cow: {
    id: 'spirit_cow', name: '奶牛', icon: '牛',
    hp: 165, dmg: 14, speed: 78, rideSpeed: 0, rideable: false,
    food: 'hay_bundle', favFood: 'hay_bundle', premiumFood: 'golden_corn',
    tameMode: 'peaceful', maxTorpor: 115, skittishRadius: 85, tameReq: 85,
    role: '产乳重型灵牛', color: '#b89678',
    diet: 'herbivore', penAnimal: true, revengeChance: 0.15, nutritionNeed: 0.85,
    productId: 'spirit_milk', rareProductId: 'large_spirit_milk', productCycleSec: 115, milkable: true,
    breedCycleDays: 5, offspringMax: 1,
    ...carcassDrops('carcass_large'),
  },
  spirit_goat: {
    id: 'spirit_goat', name: '山羊', icon: '羊',
    hp: 115, dmg: 12, speed: 98, rideSpeed: 0, rideable: false,
    food: 'hay_bundle', favFood: 'hay_bundle', premiumFood: 'autumn_bokchoy',
    tameMode: 'peaceful', maxTorpor: 95, skittishRadius: 100, tameReq: 75,
    role: '产仙乳白山羊', color: '#e8e4dc',
    diet: 'herbivore', penAnimal: true, revengeChance: 0.10, nutritionNeed: 0.55,
    productId: 'goat_milk', rareProductId: 'goat_milk', productCycleSec: 125, milkable: true,
    breedCycleDays: 4, offspringMax: 1,
    ...carcassDrops('carcass_medium'),
  },
};

export const LEGACY_BEAST_RANCH_EXT = Object.freeze({
  spirit_stag: Object.freeze({
    ...carcassDrops('carcass_medium'),
    revengeChance: 0.05, penAnimal: false, nutritionNeed: 0.65, productId: 'goat_milk',
  }),
  armored_ox: Object.freeze({
    ...carcassDrops('carcass_large'),
    revengeChance: 0.65, penAnimal: false, nutritionNeed: 0.95, productId: 'spirit_milk',
  }),
  thunder_tiger: Object.freeze({
    ...carcassDrops('carcass_large'),
    revengeChance: 0.90, penAnimal: false, nutritionNeed: 0.90, productId: 'spirit_wool',
  }),
  azure_phoenix: Object.freeze({
    ...carcassDrops('carcass_large'),
    revengeChance: 0.55, penAnimal: false, nutritionNeed: 0.70, productId: 'spirit_egg',
  }),
  xuanwu: Object.freeze({
    ...carcassDrops('carcass_large'),
    revengeChance: 0.40, penAnimal: false, nutritionNeed: 0.85, productId: 'duck_egg',
  }),
  mecha_qilin: Object.freeze({
    ...carcassDrops('carcass_large'),
    revengeChance: 0.95, penAnimal: false, nutritionNeed: 1.0, productId: 'wild_truffle',
  }),
});

// ============================================================================
// 4. 3 件 Boss 魂核锻造动作饰品（RANCH_RELICS -> EQUIPMENT.relics）
// ============================================================================
export const RANCH_RELICS = {
  cloud_boots: {
    id: 'cloud_boots', name: '踏云疾风履', icon: '履', uiIcon: 'speed',
    speedMult: 1.32, dashCdMult: 0.75,
    cost: { boss_core_bronze: 1, beast_leather: 6, spirit_stone: 6 },
    desc: '将青铜古煞魂核嵌入兽皮制成的灵履。移速 +32%，灵气冲刺冷却缩减 25%。',
  },
  return_mirror: {
    id: 'return_mirror', name: '缩地归宗镜', icon: '镜', uiIcon: 'relic',
    qiRegen: 2.2, recallEnabled: true,
    cost: { boss_core_frost: 1, spirit_stone: 8, copper: 6 },
    desc: '昆仑寒渊妖核淬炼的缩地古镜：灵气回复 +2.2/s，并允许在野外随时催动灵镜瞬返宗门核心！',
  },
  grappling_hook: {
    id: 'grappling_hook', name: '玄铁飞爪索', icon: '爪', uiIcon: 'tool',
    defBonus: 8, speedMult: 1.15, mineBonus: 0.25,
    cost: { boss_core_dragon: 1, iron: 10, beast_leather: 4 },
    desc: '玄晶古龙逆鳞核与精铁锁链铸就的机动飞爪：防御 +8、移速 +15%、采矿效率 +25%！',
  },
};

// ============================================================================
// 5. 牧场与屠宰设施（RANCH_BUILDINGS）
// ============================================================================
export const RANCH_BUILDINGS = {
  ranch_fence: {
    id: 'ranch_fence', name: '木制牧栏', cat: 'farming', icon: '栏', uiIcon: 'build',
    solid: false, blocksAnimals: true, isFence: true, isRanchFence: true,
    sizeW: 1, sizeH: 1, hp: 140, cost: { wood: 2 },
    desc: '用木栏围出牧场。牲畜无法越栏，掌门和门人可以自由出入。',
  },
  pen_marker: {
    id: 'pen_marker', name: '牧场标志牌', cat: 'farming', icon: '牌', uiIcon: 'beast',
    solid: true, isPenMarker: true, isPastureStation: true,
    sizeW: 1, sizeH: 1, hp: 160, cost: { wood: 6, stone: 2 },
    desc: '立在围好的牧场内，查看面积和草料供应，选择放养种类并设置自动屠宰上限。',
  },
  feed_trough: {
    id: 'feed_trough', name: '草料槽', cat: 'farming', icon: '槽', uiIcon: 'crop',
    solid: false, isFeedTrough: true, isTrough: true, isPastureStation: true, feedCapacity: 24,
    sizeW: 1, sizeH: 1, hp: 140, cost: { wood: 8, iron: 1 },
    desc: '可存放干草束和稻谷。牧草不够时，牲畜会来槽边进食。',
  },
  butcher_table: {
    id: 'butcher_table', name: '屠宰台', cat: 'farming', icon: '屠', uiIcon: 'craft',
    solid: true, isButcherTable: true, sizeW: 2, sizeH: 1, hp: 220,
    cost: { wood: 10, iron: 4, stone: 4 },
    desc: '专业屠宰分解工作台：将狩猎或牧场得到的兽尸分解为鲜肉、兽皮、兽骨与羽绒，空闲工匠门人也会自动处理积压兽尸。',
  },
};

// ============================================================================
// 6. 狩猎畜牧与 Boss 召唤配方（RANCH_RECIPES，全部严格满足 outVal < inVal）
// ============================================================================
export const RANCH_RECIPES = [
  {
    id: 'butcher_small', name: '分解·小型兽尸', cat: 'food', station: 'butcher_table',
    in: { carcass_small: 1 }, out: CARCASS_BUTCHER_YIELDS.carcass_small,
    desc: '在【屠宰台】解开猎物包，分出鲜肉、兽皮和鸭羽。',
  },
  {
    id: 'butcher_medium', name: '分解·中型兽尸', cat: 'food', station: 'butcher_table',
    in: { carcass_medium: 1 }, out: CARCASS_BUTCHER_YIELDS.carcass_medium,
    desc: '在【屠宰台】剥下兽皮，分切鲜肉，留下可磨成骨粉的兽骨。',
  },
  {
    id: 'butcher_large', name: '分解·大型兽尸', cat: 'food', station: 'butcher_table',
    in: { carcass_large: 1 }, out: CARCASS_BUTCHER_YIELDS.carcass_large,
    desc: '在【屠宰台】分割大型猎物，收取大批鲜肉、兽皮和兽骨。',
  },
  {
    id: 'craft_hay_bundle', name: '捆扎·干草束', cat: 'seed',
    out: { hay_bundle: 2 }, in: { rice: 1, wood: 1 },
    desc: '用树皮绳把晒干的稻秆扎成 2 束，存进草料槽给牲畜过冬。',
  },
  {
    id: 'craft_bone_speed_fert', name: '骨粉配肥·速生肥料', cat: 'seed',
    out: { fert_speed: 1 }, in: { beast_bone: 2, wood: 2 },
    desc: '把兽骨磨成粉，拌入木灰制成 1 份速生肥料。作物生长速度提高 25%。',
  },
  {
    id: 'craft_bone_quality_fert', name: '骨粉配肥·优质肥料', cat: 'seed',
    out: { fert_quality: 1 }, in: { beast_bone: 2, tree_sap: 1 },
    desc: '用树液调和骨粉，制成 1 份优质肥料。可抵消一档缺水降级，提高银星和金星收获率。',
  },
  {
    id: 'craft_leather_armor_gear', name: '缝制·兽皮精制军备', cat: 'combat',
    out: { war_gear: 1 }, in: { beast_leather: 2, iron: 1 },
    desc: '将精铁甲片缝在柔韧的兽皮衬里上，制成一套制式玄铁军备。',
  },
  {
    id: 'craft_leather_ration_pack', name: '备制·兽皮行军肉干囊', cat: 'food',
    out: { spirit_jerky: 1 }, in: { beast_leather: 1, meat: 2 },
    desc: '以兽皮密封腌制异兽鲜肉，制得便携耐放的秘制灵炭肉干，适合荒野狩猎与地宫探险。',
  },
  {
    id: 'craft_boss_summon_bronze', name: '铸造·青铜煞铃', cat: 'boss',
    out: { boss_summon_bronze: 1 }, in: { copper: 4, iron: 3, beast_bone: 2 },
    desc: '铸造青铜古煞招魂铃：在野区或矿洞使用主动召唤【青铜古煞王】，击杀必掉【青铜古煞魂核】！',
  },
  {
    id: 'craft_boss_summon_frost', name: '雕琢·玄冰祭角', cat: 'boss',
    out: { boss_summon_frost: 1 }, in: { icelotus: 1, beast_bone: 4, spirit_stone: 3 },
    desc: '雕琢极寒祭祀号角：在野区或寒原吹响主动召唤【昆仑独眼妖王】，击杀必掉【昆仑寒渊妖核】！',
  },
  {
    id: 'craft_boss_summon_dragon', name: '合香·地脉龙引香', cat: 'boss',
    out: { boss_summon_dragon: 1 }, in: { spirit_stone: 6, beast_leather: 4, bloodginseng: 1 },
    desc: '合炼古龙引魂奇香：在野区或地脉深窟点燃主动唤醒【地脉玄晶古龙王】，击杀必掉【玄晶古龙逆鳞核】！',
  },
];

// ============================================================================
// 7. Boss 主动召唤映射表（BOSS_SUMMON_SPECS）
// ============================================================================
export const BOSS_SUMMON_SPECS = Object.freeze({
  boss_summon_bronze: Object.freeze({
    itemId: 'boss_summon_bronze',
    name: '青铜煞铃',
    bossId: 'boss_bronze',
    bossName: '青铜古煞王',
    coreItemId: 'boss_core_bronze',
    allowedLayers: Object.freeze(['surface', 'cavern']),
    requireWildernessOnSurface: true,
    recommendedEra: 1,
    desc: '在野区或地脉矿洞摇响青铜煞铃，即可引出【青铜古煞王】，击杀必掉【青铜古煞魂核】。',
  }),
  boss_summon_frost: Object.freeze({
    itemId: 'boss_summon_frost',
    name: '玄冰祭角',
    bossId: 'boss_deerclops',
    bossName: '昆仑独眼妖王',
    coreItemId: 'boss_core_frost',
    allowedLayers: Object.freeze(['surface', 'cavern']),
    requireWildernessOnSurface: true,
    recommendedEra: 2,
    desc: '在野区或寒原吹响玄冰祭角，即可唤来【昆仑独眼妖王】，击杀必掉【昆仑寒渊妖核】。',
  }),
  boss_summon_dragon: Object.freeze({
    itemId: 'boss_summon_dragon',
    name: '地脉龙引香',
    bossId: 'boss_crystal_dragon',
    bossName: '地脉玄晶古龙王',
    coreItemId: 'boss_core_dragon',
    allowedLayers: Object.freeze(['surface', 'cavern']),
    requireWildernessOnSurface: true,
    recommendedEra: 3,
    desc: '在荒野或地脉深窟点燃地脉龙引香，可唤醒【地脉玄晶古龙王】，击杀必掉【玄晶古龙逆鳞核】。',
  }),
});
