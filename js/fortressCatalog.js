// 灵枢纪元 v3.9.0 · 地心要塞 · 奇思传世 · 机关防线

export const FORTRESS_ITEMS = {
  cavern_fungus_wood: {
    name: '蘑菇木', icon: '菌', uiIcon: 'wood', cat: 'mat', price: 8,
    desc: '巨型蘑菇枯死后，粗壮的菌柄会变硬。刨去松软的外皮，就能得到结实的木料。',
  },
  plump_shroom: {
    name: '肥蘑菇', icon: '菇', uiIcon: 'food', cat: 'crop', price: 36,
    desc: '菌盖厚实，背面泛着微光。两朵够酿一坛麦芽烈酒，也可以切片煮饭。',
  },
  fortress_ale: {
    name: '麦芽烈酒', icon: '酿', uiIcon: 'food', cat: 'food', price: 64,
    hunger: 12, sanity: 38, qi: 45,
    desc: '用肥蘑菇酿成的琥珀色烈酒，带有烘烤麦芽的香气。矿工常在收工后喝上一杯，恢复饱食、道心和灵气。',
  },
  adamantine_ore: {
    name: '精金原矿', icon: '矿', uiIcon: 'ore', cat: 'mat', price: 64,
    desc: '岩层中露出金色晶棱的矿石。熔去外层岩壳，便能浇铸成精金锭。',
  },
  adamantine_bar: {
    name: '精金锭', icon: '锭', uiIcon: 'ore', cat: 'mat', price: 120,
    desc: '锻打后仍看得见细密星纹。可与精铁叠锻成军备，也可搭配赤铜线组装火炮套件。',
  },
  mechanism_gear: {
    name: '机械连杆', icon: '轴', uiIcon: 'factory', cat: 'tech', price: 22,
    desc: '两端装有石制轴瓦的铁杆，可带动吊桥、拉紧笼门，也能驱动连弩和锯刃。',
  },
  trapped_cage: {
    name: '铁兽笼', icon: '笼', uiIcon: 'beast', cat: 'relic', price: 78,
    desc: '锁扣已合紧，铁栅后传来低低的吼声。笼里关着一只刚捕获的野兽。',
  },
  artifact_shard: {
    name: '传世器魂晶', icon: '魂', uiIcon: 'star_gold', cat: 'relic', price: 360,
    desc: '传世之作落下最后一锤时，余音凝成的紫晶。深渊遗忘巨兽胸中也藏着一枚。',
  },
};

export const FORTRESS_ITEM_CATEGORY_MAP = Object.freeze({
  cavern_fungus_wood: 'ore_material',
  plump_shroom: 'seed_crop',
  fortress_ale: 'consumable',
  adamantine_ore: 'ore_material',
  adamantine_bar: 'ore_material',
  mechanism_gear: 'industry_war',
  trapped_cage: 'relic_special',
  artifact_shard: 'relic_special',
});

export const FORTRESS_BUILDINGS = {
  spiral_stair: {
    id: 'spiral_stair', name: '旋转楼梯', cat: 'survival', icon: '阶', uiIcon: 'cavern',
    sizeW: 1, sizeH: 1, solid: false, hp: 320, cost: { stone: 16, wood: 6 },
    desc: '石阶沿竖井盘旋而下，边沿嵌着引路灯，供门人往返地面和地下。',
  },
  // factory 仅限地表。地热工坊与炼丹灶同列基础营造，才能在地下选取和放置。
  magma_smelter: {
    id: 'magma_smelter', name: '地热熔炼炉', cat: 'colony', icon: '窑', uiIcon: 'factory',
    sizeW: 1, sizeH: 1, solid: true, isWorkshopStation: true, light: 135,
    hp: 350, cost: { stone: 18, iron: 5 },
    desc: '建在熔岩两格以内，利用地热熔炼精铁、赤铜和精金，省去燃料。',
  },
  magma_forge: {
    id: 'magma_forge', name: '地热锻造厂', cat: 'colony', icon: '锻', uiIcon: 'factory',
    sizeW: 2, sizeH: 2, solid: true, isWorkshopStation: true, light: 210,
    hp: 580, cost: { stone: 32, iron: 10, mechanism_gear: 2 },
    desc: '建在熔岩两格以内，利用地热锻造机械连杆。有了灵感的工匠也会来这里打造传世之作。',
  },
  mech_lever: {
    id: 'mech_lever', name: '机械拉杆', cat: 'defense', icon: '柄', uiIcon: 'build',
    sizeW: 1, sizeH: 1, solid: true, hp: 180, cost: { stone: 4, mechanism_gear: 1 },
    desc: '扳动红色手柄，通过连杆控制相连的升降吊桥。',
  },
  drawbridge: {
    id: 'drawbridge', name: '升降吊桥', cat: 'defense', icon: '桥', uiIcon: 'fortress',
    sizeW: 2, sizeH: 1, solid: false, hp: 520, cost: { wood: 10, iron: 6, mechanism_gear: 2 },
    desc: '用机械拉杆升起桥面，竖成一道铁闸。放下桥面即可通行，还能压伤桥下的敌人。',
  },
  cage_trap: {
    id: 'cage_trap', name: '捕兽铁笼', cat: 'defense', icon: '捕', uiIcon: 'beast',
    sizeW: 1, sizeH: 1, solid: false, hp: 200, cost: { iron: 4, mechanism_gear: 1 },
    desc: '铁栅平时藏在地下。猎物踩中踏板，笼门立刻合拢，可收取装有猎物的铁兽笼。',
  },
  weapon_trap: {
    id: 'weapon_trap', name: '连弩锯刃陷阱', cat: 'defense', icon: '锯', uiIcon: 'sword',
    sizeW: 1, sizeH: 1, solid: false, hp: 240, cost: { iron: 6, wood: 4, mechanism_gear: 2 },
    desc: '在狭道布置连弩与双排锯刃。敌人踩上踏板就会触发，门人可安全通过。',
  },
  tavern_counter: {
    id: 'tavern_counter', name: '酒馆柜台', cat: 'colony', icon: '肆', uiIcon: 'food',
    sizeW: 2, sizeH: 1, solid: true, light: 95, hp: 260, cost: { wood: 16, stone: 4, copper: 2 },
    desc: '柜台上备有温酒炉和粗陶杯。门人收工后可以在这里歇脚，喝杯麦芽烈酒。',
  },
};

export const FORTRESS_ENEMIES = {
  cavern_spider: {
    id: 'cavern_spider', name: '幽暗岩蛛', hp: 145, dmg: 19, speed: 126, cult: 34, color: '#70dec8',
    loot: [['meat', 1], ['beast_leather', 1], ['plump_shroom', 2]],
  },
  magma_crab: {
    id: 'magma_crab', name: '熔岩玄蟹', hp: 325, dmg: 32, speed: 64, def: 12, cult: 72, color: '#ff793e',
    loot: [['iron', 2], ['coal', 3], ['adamantine_ore', 1]],
  },
  forgotten_beast: {
    id: 'forgotten_beast', name: '深渊遗忘巨兽', isBoss: true, hp: 2600, dmg: 58, speed: 82,
    def: 14, cult: 660, color: '#b78aff',
    loot: [['adamantine_bar', 2], ['artifact_shard', 1], ['boss_core_dragon', 1], ['credits', 800]],
  },
};

// 图鉴与实战共用名号和掉落顺序。
function bestiaryEntry({ id, name, loot }, lore) {
  return { id, name, loot: loot.map(([itemId]) => itemId), ...lore };
}

export const FORTRESS_BESTIARY_LORE = {
  cavern_spider: bestiaryEntry(FORTRESS_ENEMIES.cavern_spider, {
    title: '悬灯织客', habitat: '地底菌林・石阶背阴处', danger: 3,
    lore: '岩蛛将肥蘑菇的菌丝织入腹甲，倒悬如一盏青灯。采菇人若见灯影逆风而行，便知头顶有蛛。',
    weakness: '脚程快，身甲薄。退到窄口，让它逐只踏入机关，切忌在菌林中背身逃跑。',
    lootDesc: '鲜肉、兽皮、肥蘑菇',
  }),
  magma_crab: bestiaryEntry(FORTRESS_ENEMIES.magma_crab, {
    title: '负炉铁甲', habitat: '地心熔河・精金矿脉', danger: 4,
    lore: '玄蟹每逢蜕壳便滚过一遍铁砂。新甲冷却时，嵌在甲缝里的精金会映出熔河的火色。',
    weakness: '重甲双螯不利快行。留出退路，用远程兵器拉开距离，避开熔河边的死角。',
    lootDesc: '精铁锭、灵炭、精金原矿',
  }),
  forgotten_beast: bestiaryEntry(FORTRESS_ENEMIES.forgotten_beast, {
    title: '失名镇渊君', habitat: '地脉尽头・无名深渊', danger: 5,
    lore: '古匠曾将镇渊兽的真名刻在角上。万年过去，字迹尽蚀，唯有胸中器魂还记得最后一声锤响。',
    weakness: '正面硬接巨爪极险。清空阶口，借吊桥隔开随行妖兽，留足灵气侧向冲刺。',
    lootDesc: '精金锭、传世器魂晶、玄晶古龙逆鳞核、灵石币',
  }),
};

export const FORTRESS_RECIPES = [
  {
    id: 'brew_fortress_ale', name: '酿制·麦芽烈酒', cat: 'food',
    in: { plump_shroom: 2 }, out: { fortress_ale: 1 },
    desc: '把两朵肥蘑菇揉碎，取汁封坛，酿成带麦芽香的烈酒。',
  },
  {
    id: 'craft_mechanism_gear', name: '装配·机械连杆', cat: 'tech',
    in: { iron: 1, stone: 2 }, out: { mechanism_gear: 1 },
    desc: '锻出铁杆，两端各嵌一枚磨圆的青石轴瓦。',
  },
  {
    id: 'smelt_adamantine_bar', name: '熔炼·精金锭', cat: 'mat',
    in: { adamantine_ore: 2, coal: 2 }, out: { adamantine_bar: 1 },
    desc: '用炭火熔炼两块精金原矿，撇去浮渣，合铸一枚精金锭。',
  },
  {
    id: 'plane_cavern_fungus_wood', name: '刨制·蘑菇木', cat: 'mat',
    in: { cavern_fungus_wood: 2 }, out: { wood: 2 },
    desc: '顺着纹理刨去外皮，把两截蘑菇木修成两份木料。',
  },
  {
    id: 'forge_adamantine_war_gear', name: '叠锻·精金军备', cat: 'combat',
    in: { adamantine_bar: 1, iron: 2 }, out: { war_gear: 2 },
    desc: '将精金打成薄片夹入精铁，叠锻出两套制式玄铁军备。',
  },
  {
    id: 'forge_adamantine_siege_kit', name: '铸造·精金破城套件', cat: 'combat',
    in: { adamantine_bar: 1, copper: 2 }, out: { siege_kit: 2 },
    desc: '将精金分铸成炮箍，再绕上赤铜线，装成两套破城火炮套件。',
  },
  {
    id: 'cook_plump_shroom_stew', name: '慢炖·蘑菇饭', cat: 'food',
    in: { plump_shroom: 2, rice: 1 }, out: { spirit_meal: 2 },
    desc: '肥蘑菇切片，小火煨出鲜汤，再下米焖熟，可做两碗灵米仙膳。',
  },
  {
    id: 'refine_cage_mechanism', name: '拆解·连杆制弹', cat: 'combat',
    in: { mechanism_gear: 1, iron: 2 }, out: { ammo: 8 },
    desc: '拆下机械连杆的轴芯，配精铁压制八发灵能弹药。',
  },
];

// 地宫职司与奇思锻造
export const NOBLE_ROLES = Object.freeze({
  bookkeeper: Object.freeze({ id: 'bookkeeper', name: '大管家', desc: '清点各库实存，交易收入增加 5%' }),
  manager: Object.freeze({ id: 'manager', name: '督造长老', desc: '自动工单进度加快 30%' }),
  militia_commander: Object.freeze({ id: 'militia_commander', name: '护山统领', desc: '门人攻防提高 15%' }),
});

export const STRANGE_MOOD_DEMAND_POOL = Object.freeze([
  'cavern_fungus_wood', 'beast_leather', 'iron', 'copper', 'spirit_stone',
  'mechanism_gear', 'gem_amethyst', 'gem_ruby', 'adamantine_bar',
]);

export const ARTIFACT_PREFIXES = Object.freeze([
  '听泉', '照骨', '悬河', '沉星', '渡烬', '鸣璧', '枕岳', '问渊',
]);

export const ARTIFACT_FORMS = Object.freeze([
  '镇脉印', '分岩尺', '流火盏', '回风弩', '引魂铃', '藏锋匣', '盘云鼎', '窥天镜',
]);
