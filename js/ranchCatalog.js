// 山海狩猎 · 围栏畜牧 · 四境生态 Boss 战核心目录（v3.8.0）
// 100% 原创国风命名、零系统 Emoji、零外部参考名，严格通过反套利定价与 8 大品类契约。

// ============================================================================
// 1. 9 项新增狩猎 / 畜牧 / Boss 魂核与主动召唤物（RANCH_ITEMS）
// ============================================================================
export const RANCH_ITEMS = {
  // --- 狩猎 / 畜牧基础 (3) ---
  beast_leather: {
    name: '灵兽皮革', icon: '皮', uiIcon: 'ore', cat: 'mat', price: 16,
    desc: '狩猎或牧场屠宰所得柔韧兽皮，用于缝制制式玄铁军备、行军干粮囊与踏云疾风履等动作饰品。',
  },
  beast_bone: {
    name: '灵兽坚骨', icon: '骨', uiIcon: 'ore', cat: 'mat', price: 14,
    desc: '富含灵钙的野生灵兽硬骨，可研磨为速生/蕴灵田园灵肥，亦为炼制 Boss 召唤祭器之主材。',
  },
  hay_bundle: {
    name: '干牧草束', icon: '草', uiIcon: 'crop', cat: 'crop', price: 10, isFeed: true, nutritionValue: 1.5,
    desc: '捆扎晾干的香甜灵牧草，投入【木制草料槽】可在寒冬或高密度围栏内稳定维持牲畜饱腹与繁殖。',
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
// 2. 9 项新增物品 1:1 归类表（RANCH_ITEM_CATEGORY_MAP）
// ============================================================================
export const RANCH_ITEM_CATEGORY_MAP = Object.freeze({
  beast_leather: 'ore_material',
  beast_bone: 'ore_material',
  hay_bundle: 'seed_crop',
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
export const RANCH_SPECIES = {
  spirit_chicken: {
    id: 'spirit_chicken', name: '青云灵鸡', icon: '鸡',
    hp: 45, dmg: 4, speed: 88, rideSpeed: 0, rideable: false,
    food: 'rice', favFood: 'rice', premiumFood: 'golden_corn',
    tameMode: 'peaceful', maxTorpor: 60, skittishRadius: 95, tameReq: 40,
    role: '牧场产蛋灵禽', color: '#f5efe6',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.25,
    productId: 'spirit_egg', rareProductId: 'gold_spirit_egg', productCycleSec: 95,
    breedCycleDays: 3, offspringMax: 2,
    huntLoot: [['meat', 1], ['duck_feather', 1]],
    slaughterYield: [['meat', 1], ['duck_feather', 1]],
  },
  spirit_duck: {
    id: 'spirit_duck', name: '碧波青鸭', icon: '鸭',
    hp: 55, dmg: 5, speed: 92, rideSpeed: 0, rideable: false,
    food: 'rice', favFood: 'rice', premiumFood: 'fish_shrimp',
    tameMode: 'peaceful', maxTorpor: 65, skittishRadius: 95, tameReq: 45,
    role: '水畔产蛋灵鸭', color: '#48a999',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.3,
    productId: 'duck_egg', rareProductId: 'duck_feather', productCycleSec: 105,
    breedCycleDays: 3, offspringMax: 2,
    huntLoot: [['meat', 1], ['duck_feather', 2]],
    slaughterYield: [['meat', 1], ['duck_feather', 2]],
  },
  wild_rabbit: {
    id: 'wild_rabbit', name: '山林玉兔', icon: '兔',
    hp: 40, dmg: 4, speed: 138, rideSpeed: 0, rideable: false,
    food: 'turnip_jade', favFood: 'turnip_jade', premiumFood: 'spring_berry',
    tameMode: 'peaceful', maxTorpor: 55, skittishRadius: 150, tameReq: 55,
    role: '敏捷祥瑞玉兔', color: '#f2f4f8',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.25,
    productId: 'rabbit_foot', rareProductId: 'rabbit_foot', productCycleSec: 150,
    breedCycleDays: 3, offspringMax: 2,
    huntLoot: [['meat', 1], ['beast_leather', 1], ['rabbit_foot', 1]],
    slaughterYield: [['meat', 1], ['beast_leather', 1], ['rabbit_foot', 1]],
  },
  wild_boar: {
    id: 'wild_boar', name: '黑鬃玄猪', icon: '猪',
    hp: 135, dmg: 18, speed: 112, rideSpeed: 0, rideable: false,
    food: 'spring_potato', favFood: 'spring_potato', premiumFood: 'honey_yam',
    tameMode: 'knockout', maxTorpor: 110, skittishRadius: 0, tameReq: 90,
    role: '松露寻宝玄猪', color: '#4a4340',
    diet: 'omnivore', penAnimal: true, revengeChance: 0.45, nutritionNeed: 0.6,
    productId: 'wild_truffle', rareProductId: 'wild_truffle', productCycleSec: 145,
    breedCycleDays: 4, offspringMax: 2,
    huntLoot: [['meat', 3], ['beast_leather', 2], ['beast_bone', 1]],
    slaughterYield: [['meat', 3], ['beast_leather', 2], ['beast_bone', 1]],
  },
  spirit_sheep: {
    id: 'spirit_sheep', name: '雪绒灵羊', icon: '羊',
    hp: 95, dmg: 8, speed: 86, rideSpeed: 0, rideable: false,
    food: 'hay_bundle', favFood: 'hay_bundle', premiumFood: 'rice',
    tameMode: 'peaceful', maxTorpor: 85, skittishRadius: 105, tameReq: 65,
    role: '产绒剪毛灵羊', color: '#eef2f5',
    diet: 'herbivore', penAnimal: true, revengeChance: 0, nutritionNeed: 0.5,
    productId: 'spirit_wool', rareProductId: 'spirit_wool', productCycleSec: 120, shearable: true,
    breedCycleDays: 4, offspringMax: 1,
    huntLoot: [['meat', 2], ['beast_leather', 1], ['spirit_wool', 2]],
    slaughterYield: [['meat', 2], ['beast_leather', 1], ['spirit_wool', 2]],
  },
  spirit_cow: {
    id: 'spirit_cow', name: '青崖灵牛', icon: '牛',
    hp: 165, dmg: 14, speed: 78, rideSpeed: 0, rideable: false,
    food: 'hay_bundle', favFood: 'hay_bundle', premiumFood: 'golden_corn',
    tameMode: 'peaceful', maxTorpor: 115, skittishRadius: 85, tameReq: 85,
    role: '产乳重型灵牛', color: '#b89678',
    diet: 'herbivore', penAnimal: true, revengeChance: 0.15, nutritionNeed: 0.85,
    productId: 'spirit_milk', rareProductId: 'large_spirit_milk', productCycleSec: 115, milkable: true,
    breedCycleDays: 5, offspringMax: 1,
    huntLoot: [['meat', 4], ['beast_leather', 3], ['beast_bone', 2]],
    slaughterYield: [['meat', 4], ['beast_leather', 3], ['beast_bone', 2]],
  },
  spirit_goat: {
    id: 'spirit_goat', name: '仙山白羊', icon: '羊',
    hp: 115, dmg: 12, speed: 98, rideSpeed: 0, rideable: false,
    food: 'hay_bundle', favFood: 'hay_bundle', premiumFood: 'autumn_bokchoy',
    tameMode: 'peaceful', maxTorpor: 95, skittishRadius: 100, tameReq: 75,
    role: '产仙乳白山羊', color: '#e8e4dc',
    diet: 'herbivore', penAnimal: true, revengeChance: 0.10, nutritionNeed: 0.55,
    productId: 'goat_milk', rareProductId: 'goat_milk', productCycleSec: 125, milkable: true,
    breedCycleDays: 4, offspringMax: 1,
    huntLoot: [['meat', 3], ['beast_leather', 2], ['beast_bone', 1]],
    slaughterYield: [['meat', 3], ['beast_leather', 2], ['beast_bone', 1]],
  },
};

export const LEGACY_BEAST_RANCH_EXT = Object.freeze({
  spirit_stag: Object.freeze({
    huntLoot: [['meat', 2], ['beast_leather', 2], ['beast_bone', 1]],
    revengeChance: 0.05, penAnimal: false, nutritionNeed: 0.65, productId: 'goat_milk',
  }),
  armored_ox: Object.freeze({
    huntLoot: [['meat', 4], ['beast_leather', 3], ['beast_bone', 2]],
    revengeChance: 0.65, penAnimal: false, nutritionNeed: 0.95, productId: 'spirit_milk',
  }),
  thunder_tiger: Object.freeze({
    huntLoot: [['meat', 3], ['beast_leather', 3], ['beast_bone', 2]],
    revengeChance: 0.90, penAnimal: false, nutritionNeed: 0.90, productId: 'spirit_wool',
  }),
  azure_phoenix: Object.freeze({
    huntLoot: [['meat', 2], ['duck_feather', 3], ['spirit_stone', 1]],
    revengeChance: 0.55, penAnimal: false, nutritionNeed: 0.70, productId: 'spirit_egg',
  }),
  xuanwu: Object.freeze({
    huntLoot: [['meat', 3], ['beast_bone', 3], ['stone', 4]],
    revengeChance: 0.40, penAnimal: false, nutritionNeed: 0.85, productId: 'duck_egg',
  }),
  mecha_qilin: Object.freeze({
    huntLoot: [['iron', 4], ['spirit_stone', 3], ['beast_bone', 2]],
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
    desc: '青铜古煞魂核配灵兽皮革锻造的身法灵履：移速 +32%，灵气冲刺冷却缩减 25%！',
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
// 5. 3 座围栏畜牧建筑（RANCH_BUILDINGS，均为 1×1，归入 cat: 'farming'）
// ============================================================================
export const RANCH_BUILDINGS = {
  ranch_fence: {
    id: 'ranch_fence', name: '木制牧栏', cat: 'farming', icon: '栏', uiIcon: 'build',
    solid: false, blocksAnimals: true, isFence: true, isRanchFence: true,
    sizeW: 1, sizeH: 1, hp: 140, cost: { wood: 2 },
    desc: '1×1 轻便原木牧栏：阻挡围栏内放养牲畜越界出逃，掌门与门人可自由跨栏进出照料！',
  },
  pen_marker: {
    id: 'pen_marker', name: '宗门畜牧牌', cat: 'farming', icon: '牌', uiIcon: 'beast',
    solid: true, isPenMarker: true, isPastureStation: true,
    sizeW: 1, sizeH: 1, hp: 160, cost: { wood: 6, stone: 2 },
    desc: '1×1 围栏畜牧核心标牌：立于闭合牧栏内自动识别牧场面积、草料承载力、放养物种与自动屠宰上限！',
  },
  feed_trough: {
    id: 'feed_trough', name: '木制草料槽', cat: 'farming', icon: '槽', uiIcon: 'crop',
    solid: false, isFeedTrough: true, isTrough: true, isPastureStation: true, feedCapacity: 24,
    sizeW: 1, sizeH: 1, hp: 140, cost: { wood: 8, iron: 1 },
    desc: '1×1 围栏自动草料槽：自动储存干牧草束与灵稻，在寒冬无草或高密度放养时持续维持围栏牲畜饱腹！',
  },
};

// ============================================================================
// 6. 狩猎畜牧与 Boss 召唤配方（RANCH_RECIPES，全部严格满足 outVal < inVal）
// ============================================================================
export const RANCH_RECIPES = [
  {
    id: 'craft_hay_bundle', name: '捆扎·干牧草束', cat: 'seed',
    out: { hay_bundle: 2 }, in: { rice: 1, wood: 1 },
    desc: '以灵稻秸秆与灵木绳捆扎 2 份干牧草束，投入木制草料槽可供牧场牲畜越冬果腹。',
  },
  {
    id: 'craft_bone_speed_fert', name: '研磨·骨粉速生肥', cat: 'seed',
    out: { fert_speed: 1 }, in: { beast_bone: 2, wood: 2 },
    desc: '将狩猎所得灵兽坚骨磨成骨粉配木灰，制得 1 份速生催芽肥，令灵田作物生长加快 25%。',
  },
  {
    id: 'craft_bone_quality_fert', name: '精配·骨髓蕴灵肥', cat: 'seed',
    out: { fert_quality: 1 }, in: { beast_bone: 2, tree_sap: 1 },
    desc: '以灵兽坚骨髓配灵木树液调和 1 份上品蕴灵肥，抵消一档缺水降级并提升银/金星收获率。',
  },
  {
    id: 'craft_leather_armor_gear', name: '缝制·兽皮精制军备', cat: 'combat',
    out: { war_gear: 1 }, in: { beast_leather: 2, iron: 1 },
    desc: '以柔韧灵兽皮革为衬、精铁为甲片缝制制式玄铁军备，变猎获为宗门战备！',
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
