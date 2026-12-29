import { KITCHEN_ITEMS, KITCHEN_CATEGORIES } from './kitchenCatalog.js';
// 灵枢纪元：万象宗门 — 核心配置数据表 (灵脉耕植 · 旧世遗珍 · 天工灵网 · 山海契约 · 诸天飞升)
import {
  PASTORAL_ITEMS,
  PASTORAL_CROPS,
  PASTORAL_BUILDINGS,
  PASTORAL_RECIPES,
  PASTORAL_ITEM_CATEGORY_MAP,
  ARTISAN_MACHINE_RULES,
  GEODE_LOOT_TABLES,
  SEASONAL_FISH_POOL,
  SEASONAL_FORAGE_POOL,
  PASTORAL_DISH_BUFFS,
} from './pastoralCatalog.js';
import {
  RANCH_ITEMS,
  RANCH_ITEM_CATEGORY_MAP,
  RANCH_SPECIES,
  LEGACY_BEAST_RANCH_EXT,
  CARCASS_BUTCHER_YIELDS,
  RANCH_RELICS,
  RANCH_BUILDINGS,
  RANCH_RECIPES,
  BOSS_SUMMON_SPECS,
} from './ranchCatalog.js';
import {
  FORTRESS_ITEMS,
  FORTRESS_ITEM_CATEGORY_MAP,
  FORTRESS_BUILDINGS,
  FORTRESS_ENEMIES,
  FORTRESS_BESTIARY_LORE,
  FORTRESS_RECIPES,
} from './fortressCatalog.js';

export {
  PASTORAL_ITEMS,
  PASTORAL_CROPS,
  PASTORAL_BUILDINGS,
  PASTORAL_RECIPES,
  PASTORAL_ITEM_CATEGORY_MAP,
  ARTISAN_MACHINE_RULES,
  GEODE_LOOT_TABLES,
  SEASONAL_FISH_POOL,
  SEASONAL_FORAGE_POOL,
  PASTORAL_DISH_BUFFS,
  RANCH_ITEMS,
  RANCH_ITEM_CATEGORY_MAP,
  RANCH_SPECIES,
  LEGACY_BEAST_RANCH_EXT,
  CARCASS_BUTCHER_YIELDS,
  RANCH_RELICS,
  RANCH_BUILDINGS,
  RANCH_RECIPES,
  BOSS_SUMMON_SPECS,
  FORTRESS_ITEMS,
  FORTRESS_ITEM_CATEGORY_MAP,
  FORTRESS_BUILDINGS,
  FORTRESS_ENEMIES,
  FORTRESS_BESTIARY_LORE,
  FORTRESS_RECIPES,
};
export { NOBLE_ROLES, STRANGE_MOOD_DEMAND_POOL, ARTIFACT_PREFIXES, ARTIFACT_FORMS } from './fortressCatalog.js';
import { ARSENAL_WEAPONS, ARSENAL_ENEMY_TYPES } from './arsenalCatalog.js';

export const TILE_SIZE = 32; // 世界物理逻辑坐标单格单位（32 逻辑单位）
export const TILE_DISPLAY_PX = 64; // 像素风标准单格屏幕显示像素（1格 = 64×64 CSS px，高清宋韵像素基准）
export const HD_TEXEL_SCALE = 2; // 1 世界逻辑单位 = 2 高密像素纹素（1格 = 64×64 原生高密纹素）
export const DEFAULT_CAMERA_ZOOM = TILE_DISPLAY_PX / TILE_SIZE; // 2.0：hdScale=2 高密精灵 1:1 整数像素直出，零抽行丢点
export const MAP_W = 88;
export const MAP_H = 88;

export const SEASONS = [
  { id: 'spring', name: '春·清明', icon: '春', tempBase: 19, cropMult: 1.25, tint: 'rgba(120,220,160,0.04)' },
  { id: 'summer', name: '夏·芒种', icon: '夏', tempBase: 32, cropMult: 1.35, tint: 'rgba(255,180,70,0.06)' },
  { id: 'autumn', name: '秋·白露', icon: '秋', tempBase: 15, cropMult: 1.0,  tint: 'rgba(220,130,60,0.06)' },
  { id: 'winter', name: '冬·大雪', icon: '冬', tempBase: -4, cropMult: 0.45, tint: 'rgba(130,190,255,0.10)' },
];

export const WEATHERS = [
  { id: 'clear', name: '晴朗', rain: 0, snow: 0, tempDelta: 2, solarMult: 1.0 },
  { id: 'rain',  name: '灵雨', rain: 1, snow: 0, tempDelta: -3, solarMult: 0.65 },
  { id: 'fog',   name: '幽雾', rain: 0, snow: 0, tempDelta: -2, solarMult: 0.75 },
  { id: 'snow',  name: '瑞雪', rain: 0, snow: 1, tempDelta: -8, solarMult: 0.55 },
  { id: 'blood', name: '血月魔雾', rain: 0, snow: 0, tempDelta: -5, solarMult: 0.5 },
];

export const BIOMES = {
  bamboo:   { id: 'bamboo',   name: '灵竹青原', color: '#4d7c55' },
  ruins:    { id: 'ruins',    name: '现代废墟街区', color: '#5f6772' },
  mountain: { id: 'mountain', name: '赤炎玄铁山', color: '#7a5d4f' },
  cursed:   { id: 'cursed',   name: '幽冥尸骨荒原', color: '#473e57' },
  tundra:   { id: 'tundra',   name: '昆仑寒晶雪原', color: '#8ca9bd' },
  cavern:   { id: 'cavern',   name: '地脉幽邃矿洞', color: '#2b2a3c' },
};

export const ITEMS = {
  credits:         { name: '灵石币', icon: '币', cat: 'currency', price: 1, desc: '九州通用商贸货币，用于青云灵市采购、招募门人与外交赠礼。' },
  science:         { name: '悟道科研', icon: '研', cat: 'currency', price: 0, desc: '天工书院与废墟解析所得道悟，用于解锁科技树与晋升纪元。' },
  wood:            { name: '灵木', icon: '木', cat: 'mat', price: 4, desc: '伐灵竹与古松所得，用于建造篝火、弟子居、城防箭塔与基础工具。' },
  stone:           { name: '青石', icon: '石', cat: 'mat', price: 5, desc: '开凿山岩与矿脉所得，用于修筑青砖阵法墙、熔炉、书院与矿井入口。' },
  coal:            { name: '灵炭', icon: '炭', cat: 'mat', price: 7, minUnlock: 'build', desc: '凿采山体【灵炭矿脉】所得高能燃料，用于冶炼玄铁/赤铜矿与压制灵能弹药。' },
  iron_ore:        { name: '玄铁原矿', icon: '矿', cat: 'ore', price: 8, minUnlock: 'build', desc: '凿采山体【玄铁岩脉】或地宫所得粗铁矿，可送入熔炉或合成台锻打为【精铁锭】。' },
  iron:            { name: '精铁锭', icon: '铁', cat: 'mat', price: 16, minUnlock: 'build', desc: '核心工业建材，用于建造传送带、钻机、炮塔与锻造玄铁武器。' },
  copper_ore:      { name: '赤铜原矿', icon: '铜', cat: 'ore', price: 8, minUnlock: 'build', desc: '凿采山体【赤铜岩脉】所得导电原矿，冶炼后可得【赤铜线】。' },
  copper:          { name: '赤铜线', icon: '线', cat: 'mat', price: 16, minUnlock: 'build', desc: '导电灵线，用于建造发电桩、光伏八卦阵、刻蚀芯片与制弹。' },
  spirit_ore:      { name: '原灵矿', icon: '晶', cat: 'ore', price: 14, minUnlock: 'build', desc: '富含天地灵气的矿晶，提纯后可得【纯化灵石】。' },
  spirit_stone:    { name: '纯化灵石', icon: '灵', cat: 'mat', price: 28, minUnlock: 'build', desc: '修仙与天工通用能源，用于炼丹、建奇观、造灵灯与锻造神兵。' },
  scrap:           { name: '现代废料', icon: '机', cat: 'mat', price: 12, minUnlock: 'colony', desc: '搜刮旧世废墟所得精密零件，用于刻蚀符篆芯片、造枪械与装配机。' },
  leather:         { name: '精选兽皮', icon: '皮', uiIcon: 'ore', cat: 'mat', price: 16, desc: '揉制坚韧的整张兽皮，用于扩容随身储物袋、缝制护甲内衬与枪械握把。' },
  chip:            { name: '符篆芯片', icon: '芯', cat: 'tech', price: 48, minUnlock: 'tech', desc: '微电子与阵法融合核心，用于九霄雷电塔、光伏阵、灵能步枪与奇观。' },
  battery:         { name: '聚灵电池', icon: '电', cat: 'tech', price: 36, minUnlock: 'tech', desc: '高密度储能单元，用于组装天工机甲核、修理包与八卦无人机。' },
  ammo:            { name: '灵能弹药', icon: '弹', cat: 'combat', price: 6, minUnlock: 'colony', desc: '符篆左轮枪与灵能突击步枪的通用弹药，可用装配机量产。' },
  war_gear:        { name: '制式玄铁军备', icon: '甲', cat: 'combat', price: 32, minUnlock: 'build', desc: '工坊与装配机量产的制式甲胄兵器，用于武装剑修先锋与火枪营。' },
  siege_kit:       { name: '破城火炮套件', icon: '炮', cat: 'combat', price: 65, minUnlock: 'tech', desc: '天工产线制造的破城撞锤与火药模块，用于组装专拆城门兵营的破城冲车与火炮。' },
  army_armor:      { name: '制式玄铁甲', icon: '甲', uiIcon: 'armor', cat: 'combat', price: 30, minUnlock: 'build', isArmoryItem: true, armorDamageReduction: 0.20, desc: '由天工装配机消耗制式军备铸造的军团制式玄铁甲：送入宗门军械库供人形参战单位领用，承伤降低 20%。' },
  army_rifle:      { name: '灵能步枪', icon: '枪', uiIcon: 'rifle', cat: 'combat', price: 76, minUnlock: 'tech', isArmoryItem: true, unitRange: 225, ammoPerShot: 1, desc: '由天工装配机消耗制式军备与符篆芯片组装的军团灵能步枪：送入军械库领用后赋予 225 射程远程火力，每发射击消耗 1 发灵能弹药。' },
  siege_ram_crate: { name: '破城冲车箱', icon: '车', uiIcon: 'ram', cat: 'combat', price: 150, minUnlock: 'tech', isArmoryItem: true, isSiegeCrate: true, engineKind: 'ram', desc: '由天工装配机用破城火炮套件与精铁封装的攻城冲车箱：经军械库可部署一台 380 气血、3.5 倍破城伤害的重装破城冲车。' },
  siege_cannon_crate:{ name: '破城火炮箱', icon: '炮', uiIcon: 'cannon', cat: 'combat', price: 395, minUnlock: 'tech', isArmoryItem: true, isSiegeCrate: true, engineKind: 'cannon', desc: '由天工装配机用破城火炮套件、精铁与赤铜封装的重炮箱：经军械库可部署一门独立重炮组，具备 3 倍建筑伤害与远程轰门火力。' },
  mech_core:       { name: '天工机甲核', icon: '核', cat: 'tech', price: 160, minUnlock: 'tech', desc: '巅峰动力核心，用于锻造机甲麒麟、赛博仙尊机甲、核聚变炉与飞升星门。' },

  seed_rice:       { name: '灵稻种子', icon: '稻', cat: 'seed', crop: 'rice', price: 8, desc: '宜春夏秋播种（约34秒熟），收获2~4份灵稻，用于果腹、烹膳与喂九色灵鹿。' },
  seed_lingzhi:    { name: '九叶芝种', icon: '芝', cat: 'seed', crop: 'lingzhi', price: 16, desc: '宜春秋播种（约48秒熟），收获九叶灵芝，用于炼聚气丹、绷带与喂青鸾。' },
  seed_cyberwheat: { name: '光伏灵麦种', icon: '麦', cat: 'seed', crop: 'cyberwheat', price: 24, minUnlock: 'tech', desc: '四季皆宜（约42秒熟），收获光伏灵麦，可冲泡赛博泡面或经产线炼电池。' },
  seed_icelotus:   { name: '寒冰莲种', icon: '莲', cat: 'seed', crop: 'icelotus', price: 32, minUnlock: 'tech', desc: '宜秋冬春播种（约52秒熟），收获高价寒冰莲，用于筑基灵丹、抗生素与灵酿。' },
  seed_bloodginseng:{ name: '血参种子', icon: '血', cat: 'seed', crop: 'bloodginseng', price: 40, minUnlock: 'tech', desc: '宜夏秋播种（约64秒熟），收获极品赤血灵参，炼筑基丹/九转金丹与召魔符必备。' },
  seed_peach:      { name: '蟠桃仙种', icon: '桃', cat: 'seed', crop: 'peach_fruit', price: 56, minUnlock: 'build', desc: '宜春夏播种（约68秒熟），收获珍稀【仙桃果】，大补气血道心并可酿蟠桃延寿露！' },
  seed_starflower: { name: '星辰花种', icon: '花', cat: 'seed', crop: 'star_flower', price: 72, minUnlock: 'tech', desc: '宜夏秋冬播种（约74秒熟），收获【星辰灵花】，可泡星辉悟道茶大幅增进修为！' },
  seed_quantumshroom:{ name: '量子菌孢', icon: '菌', cat: 'seed', crop: 'quantum_shroom', price: 88, minUnlock: 'tech', desc: '四季皆宜（约62秒熟），收获高能【量子灵菌】，用于烹量子灵菌羹、造离子护盾核与虚空结晶！' },
  fertilizer:      { name: '聚灵草木灰肥', icon: '肥', cat: 'seed', isFertilizer: true, qualityBonus: 0.35, price: 12, desc: '聚灵草木灰与灵土精配肥料！撒在已垦灵田上可大幅提升作物收获银星/金星上品的概率。' },

  rice:            { name: '灵稻', icon: '稻', cat: 'crop', price: 22, hunger: 22, sanity: 4, desc: '基础灵粮，可直接食用回饱食，也是烹制仙膳、清心茶与驯服灵鹿/蛮牛的口粮。' },
  lingzhi:         { name: '九叶灵芝', icon: '芝', cat: 'crop', price: 44, hp: 18, cult: 24, desc: '灵山珍药，服用回血增修为；可炼聚气丹、绷带、抗生素，或喂食青鸾灵鹤。' },
  cyberwheat:      { name: '光伏灵麦', icon: '麦', cat: 'crop', price: 58, hunger: 32, qi: 30, desc: '高产灵能作物，食用回饱食与灵气，高价出售或用于制泡面、冰美式与聚灵电池。' },
  icelotus:        { name: '寒冰莲', icon: '莲', cat: 'crop', price: 78, sanity: 35, cult: 40, desc: '太阴灵植，大幅稳固道心并增进修为，高阶炼丹与调配抗生素的核心药引。' },
  bloodginseng:    { name: '赤血灵参', icon: '参', cat: 'crop', price: 110, hp: 50, cult: 75, desc: '回血 50，行功可得 75 修为。亦是炼制筑基灵丹与九转金丹的主药。' },
  peach_fruit:     { name: '仙桃果', icon: '桃', cat: 'crop', price: 135, hp: 65, hunger: 36, sanity: 30, cult: 80, desc: '千年灵桃灵根所育仙果，直接食用大幅回血增修为，更是酿制【蟠桃延寿露】与仙桃糕主材！' },
  star_flower:     { name: '星辰灵花', icon: '花', cat: 'crop', price: 175, qi: 110, sanity: 48, cult: 120, desc: '汲取星辉绽放的高阶灵花，可烹制【星辉悟道茶】辅助行功，也是极佳门人赠礼！' },
  quantum_shroom:  { name: '量子灵菌', icon: '菌', cat: 'crop', price: 210, qi: 145, hp: 45, cult: 150, desc: '微电子与灵脉交汇处繁衍的荧光奇菌，用于炖量子仙羹、炼离子护盾核与虚空结晶！' },

  alloy_plate:     { name: '星辰合金板', icon: '板', cat: 'tech', price: 82, minUnlock: 'tech', desc: '玄铁与赤铜经灵脉锻压的航天装甲板，建造无人机港、自动灵阵门与戴森聚灵环必备！' },
  dragon_scale:    { name: '玄晶龙鳞', icon: '龙', cat: 'mat', price: 240, minUnlock: 'tech', desc: '地脉玄晶古龙王掉落的稀世护鳞，可炼制逆天【玄晶化龙丹】与星际巨构！' },
  void_crystal:    { name: '虚空结晶', icon: '晶', cat: 'tech', price: 280, minUnlock: 'tech', desc: '上古地宫金箱与诸天战场凝聚的高维晶石，建造【降维律令炮】与萃取虚空灵液核心！' },
  shield_core:     { name: '离子护盾核', icon: '盾', cat: 'tech', price: 195, hp: 180, qi: 180, sanity: 40, cureBleed: true, cureInfect: true, minUnlock: 'tech', desc: '高能灵能护盾核心，急用可瞬间大幅回血回蓝并清除异常状态，亦为高端天工组件！' },
  realm_core:          { name: '秘境阵芯', icon: '芯', cat: 'tech', price: 320, minUnlock: 'tech', desc: '程序化秘境与三波血月守城产出的高维阵法奇珍！可用于升级护山大阵阵型、量产超频电池、凝炼九霄神雷诀或高阶法宝淬炼！' },
  formation_patch_box: { name: '续阵匣',   icon: '匣', cat: 'tool', price: 120, noSell: true, minUnlock: 'tech', desc: '同门巧匠研制的传奇护阵奇器（宗门秘藏非卖品）！使用可瞬时修补受损或断裂的护山阵基灵柱，并立即回复 45% 护山大阵阵盾！' },
  resonance_core:      { name: '共鸣阵芯', icon: '芯', cat: 'tech', price: 150, minUnlock: 'resonance_industry', desc: '精铁锭、赤铜线与纯化灵石凝炼的山腹共鸣核心！建造【地脉共鸣炉】与强化关隘联防守阵的必备灵工组件。' },
  mountain_charm:      { name: '山灵安魂符', icon: '符', cat: 'tool', price: 110, minUnlock: 'ecology_survey', desc: '以灵木、九叶灵芝与纯化灵石绘制的敬山古符！在太古守护山灵苏醒时用于【安抚】或【缔约】山灵、平息流域扰动！' },
  guardian_essence:    { name: '太古山灵精魄', icon: '魄', cat: 'mat', price: 280, noSell: false, minUnlock: 'guardian_encounter', desc: '太古守护山灵馈赠或陨落凝结的稀世灵魄！可高价出售，或用以凝炼双倍【共鸣阵芯】与高阶山腹洞府破境！' },

  ration:          { name: '末世罐头', icon: '罐', cat: 'food', price: 15, hunger: 36, hp: 6, desc: '旧世便利店封存口粮，即开即食大幅回饱食，也可与光伏灵麦冲泡赛博泡面。' },
  meat:            { name: '鲜肉', icon: '肉', cat: 'food', price: 18, hunger: 30, hp: 8, desc: '在屠宰台分解兽尸可得鲜肉。可与灵稻烹制【灵米仙膳】，也是雷霆白虎爱吃的食物。' },
  fish:            { name: '灵泉锦鲤', icon: '鱼', cat: 'food', price: 32, hunger: 28, sanity: 15, cult: 15, desc: '灵泉河垂钓所得，食之稳道心增修为；可蒸锦鲤宴或喂食驯服【玄武岩龟】。' },
  spirit_meal:     { name: '灵米仙膳', icon: '膳', cat: 'food', price: 42, hunger: 65, hp: 25, sanity: 22, qi: 30, desc: '宗门招牌大餐！一次大幅回复饱食、气血、道心与灵气，门人也爱吃。' },
  spirit_jerky:    { name: '秘制灵炭肉干', icon: '干', cat: 'food', price: 46, hunger: 55, hp: 35, qi: 25, desc: '鲜肉经灵炭低温秘熏而成，行军攻城与地宫探险最耐放的高能干粮！' },
  star_cake:       { name: '仙桃桂花糕', icon: '糕', cat: 'food', price: 96, hunger: 68, hp: 55, sanity: 60, cult: 75, desc: '仙桃果配灵稻精制的国风宫廷点心，饱腹护心，亦是赠予门人快速升好感的雅礼！' },
  quantum_stew:    { name: '量子灵菌仙羹', icon: '羹', cat: 'food', price: 165, hunger: 95, hp: 120, qi: 160, sanity: 65, cult: 140, minUnlock: 'tech', desc: '量子灵菌与灵泉锦鲤慢火炖制的宗门国宴，全属性巨幅回复，门人最爱的顶级佳肴！' },
  cyber_noodles:   { name: '赛博灵能泡面', icon: '面', cat: 'food', price: 48, hunger: 58, hp: 18, sanity: 32, qi: 45, desc: '通宵修炼与巡夜必备快餐，高额恢复饱食、道心与灵气。' },
  spirit_wine:     { name: '青云灵酒', icon: '酒', cat: 'food', price: 72, artisan: true, hunger: 24, sanity: 75, qi: 80, cult: 55, desc: '灵稻入酿酒桶制成的米酒。可交酒坊，也可再入桶陈化为百岁窖藏仙酿，出战前饮用能抵一次致命战击。' },
  dried_lingzhi:   { name: '金纹干芝', icon: '芝', cat: 'pill', price: 110, artisan: true, hp: 42, sanity: 28, qi: 45, cult: 68, desc: '烘干架风干精制的上品干芝！既可直接服用大补气血修为或作炼丹原料，投入【宗门出货箱】更能高价售出！' },
  iced_americano_qi:{ name: '续命灵能冰美式', icon: '饮', cat: 'food', price: 36, hunger: 18, sanity: 48, qi: 60, desc: '灵植萃取提神饮品，瞬间回蓝稳道心，夜战与赶工神器。' },
  bandage:         { name: '战术绷带', icon: '绷', cat: 'med', price: 18, hp: 35, cureBleed: true, desc: '战地止血急救包，立即回复 35 气血并清除【流血】负面状态。' },
  antibiotic:      { name: '清毒抗生素', icon: '药', cat: 'med', price: 45, hp: 25, cureInfect: true, minUnlock: 'colony', desc: '古今融合解毒剂，立即根治魔尸抓咬造成的【尸毒感染】并回血。' },
  mech_repair_kit: { name: '机甲修理包', icon: '修', cat: 'med', price: 115, hp: 165, qi: 65, cureBleed: true, cureInfect: true, minUnlock: 'tech', desc: '纳米急救+灵能修复，瞬间大额回血回蓝并同步清除流血与尸毒！' },
  pill_qi:         { name: '聚气丹', icon: '气', cat: 'pill', price: 55, qi: 70, cult: 65, minUnlock: 'build', desc: '回气 70，行功合计可得 65 修为。收割、建造、退敌、探路或进炼丹房化药。' },
  pill_foundation: { name: '筑基灵丹', icon: '丹', cat: 'pill', price: 150, hp: 80, qi: 100, cult: 180, minUnlock: 'tech', desc: '回血 80、回气 100，行功合计可得 180 修为。破境也会用到，请预留。' },
  pill_nine_turn:  { name: '九转金丹', icon: '丹', cat: 'pill', price: 380, hp: 220, qi: 260, sanity: 85, cult: 440, cureBleed: true, cureInfect: true, minUnlock: 'tech', desc: '回血 220、回气 260，治伤解毒。行功合计可得 440 修为，强药可顶替弱药。' },
  peach_elixir:    { name: '蟠桃延寿露', icon: '露', cat: 'pill', price: 290, hp: 260, hunger: 60, sanity: 90, qi: 220, cult: 320, cureBleed: true, cureInfect: true, minUnlock: 'tech', desc: '千年仙桃与九叶灵芝酿就，回血 260、回气 220，解毒止血。行功合计可得 320 修为。' },
  star_tea:        { name: '星辉悟道茶', icon: '茶', cat: 'pill', price: 220, qi: 240, sanity: 100, cult: 260, hunger: 20, minUnlock: 'tech', desc: '星辰灵花与寒冰莲烹制，回气 240、道心回满。行功合计可得 260 修为。' },
  dragon_pill:     { name: '玄晶化龙丹', icon: '丹', cat: 'pill', price: 520, hp: 380, qi: 420, sanity: 100, cult: 680, cureBleed: true, cureInfect: true, minUnlock: 'tech', desc: '以玄晶龙鳞炼就，回血 380、回气 420，解毒止血。行功合计可得 680 修为。' },
  void_tonic:      { name: '星海虚空灵液', icon: '液', cat: 'pill', price: 440, hp: 240, qi: 650, sanity: 100, cult: 520, minUnlock: 'tech', desc: '虚空结晶与量子灵菌萃取，回气 650。行功合计可得 520 修为。' },
  jade_incense:    { name: '凝神檀香', icon: '香', cat: 'pill', price: 62, sanity: 85, qi: 65, cult: 45, desc: '灵木配灵芝精制的宗门熏香，大幅稳固道心并增进修为，亦适合赠予门人！' },
  pill_sanity:     { name: '安神清心茶', icon: '茶', cat: 'pill', price: 30, sanity: 60, hunger: 10, desc: '清香灵茶，瞬间回复 +60 道心，黑夜与矿洞抗影魔心魔必备。' },
  tranq_dart:      { name: '镇魂麻醉镖', icon: '镖', cat: 'tool', price: 24, minUnlock: 'colony', desc: '放入快捷栏远射野生山海灵兽可安全积累驯服度，轻松收服猛兽坐骑！' },
  boss_talisman:   { name: '血煞召魔符', icon: '符', cat: 'boss', price: 120, minUnlock: 'tech', desc: '在背包中使用可立即在附近召唤上古强敌【青铜古煞王】，击杀爆稀有灵石与道果点！' },
  dragon_koi:      { name: '锦鲤灵龙', icon: '龙', cat: 'food', price: 240, hunger: 65, hp: 90, sanity: 55, qi: 80, cult: 110, desc: '钓鱼罕见灵珍，通体流金跃龙纹！可高价出售、食用后行功增修为，或炼制顶级极品仙膳！' },
  void_pearl:      { name: '沧海灵珠', icon: '珠', cat: 'mat', price: 195, desc: '深水垂钓偶获的秘宝灵珠，蕴含沧海灵韵，可用于法宝淬炼祈运、高价出售或参悟兑换海量科研！' },
  sky_lantern:     { name: '祈福孔明灯', icon: '灯', cat: 'pill', price: 36, sanity: 35, qi: 25, moodAll: 12, desc: '仙侠佳节祈福灵灯！使用即可向夜空放飞孔明灯祈福，提升全宗门心情与当日气运！' },
  festival_cake:   { name: '灵桂月饼', icon: '饼', cat: 'food', price: 88, hunger: 78, hp: 65, sanity: 80, qi: 100, cult: 65, desc: '佳节珍馐灵桂金饼，食用大幅回复饱食、道心与灵气，亦是与门人共庆佳节的上好雅礼！' },
  scroll_fireball:   { name: '烈焰火球诀', icon: '火', cat: 'scroll', price: 95,  qiCost: 28,  reqRealm: 0, cd: 1.4, minUnlock: 'craft', desc: '可重复施放的修仙功法卷轴：耗 28 灵气轰出爆燃范围火球（58伤+灼烧），放入快捷栏左键施法！' },
  scroll_sword_rain: { name: '青冥剑雨诀', icon: '剑', cat: 'scroll', price: 165, qiCost: 60,  reqRealm: 1, cd: 2.2, minUnlock: 'build', desc: '炼气初期可御：耗 60 灵气挥洒 8 道穿透青冥剑雨（42×8伤），清潮神技！' },
  scroll_heal_array: { name: '回春太极阵', icon: '愈', cat: 'scroll', price: 210, qiCost: 75,  reqRealm: 2, cd: 4.5, minUnlock: 'colony', desc: '炼气圆满可御：耗 75 灵气展开回春太极阵，群体回复全员气血道心并止血！' },
  scroll_lightning:  { name: '九霄神雷诀', icon: '雷', cat: 'scroll', price: 320, qiCost: 115, reqRealm: 3, cd: 3.0, minUnlock: 'tech', desc: '筑基期可御：耗 115 灵气召 5 道九霄连锁神雷（110×5伤），轰杀强敌与敌方箭塔！' },
  scroll_meteor:     { name: '天外陨星大阵', icon: '陨', cat: 'scroll', price: 480, qiCost: 220, reqRealm: 4, cd: 5.5, minUnlock: 'tech', desc: '金丹期可御：耗 220 灵气召唤天外巨型陨星（240大范围伤），专砸封闭城门与镇界妖王！' },
  scroll_star_domain:{ name: '诛仙破界剑域', icon: '星', cat: 'scroll', price: 720, qiCost: 380, reqRealm: 5, cd: 7.5, minUnlock: 'tech', desc: '元婴期可御：耗 380 灵气展开 16 道全屏破界剑阵（180×16伤），横扫诸天战场！' },

  // === v3.0 医道创伤专药（对症治疗五部位流血/感染/骨折/冻伤/灵脉灼伤，与 anatomy.js 1:1 主键对齐） ===
  hemostatic_bandage:{ name: '止血灵绷',     icon: '绷', cat: 'med',    price: 24, hp: 30, cureBleed: true, treats: 'bleeding', minUnlock: 'anatomy_med', desc: '灵草浸润的高密止血绷带！瞬止躯体各部位撕裂流血并稳固气血。' },
  antiseptic_elixir: { name: '消毒解毒丹',   icon: '药', cat: 'med',    price: 48, hp: 25, cureInfect: true, treats: 'infection', minUnlock: 'anatomy_med', desc: '古法清创消毒解毒丹！快速清除创口化脓与废墟尸毒感染。' },
  bone_splint:       { name: '接骨夹板',     icon: '骨', cat: 'med',    price: 36, hp: 15, cureFracture: true, treats: 'fracture', minUnlock: 'anatomy_med', desc: '玄木加固正骨夹板！迅速固定骨折肢体，恢复疾行移速与兵刃挥击精度。' },
  meridian_salve:    { name: '温脉灵膏',     icon: '膏', cat: 'med',    price: 44, hp: 22, qi: 40, cureFrostbite: true, cureQiBurn: true, treats: 'frostbite', treatsAlt: 'qi_burn', minUnlock: 'anatomy_med', desc: '温阳护脉外敷灵膏！驱散寒冬冻伤并舒缓超频过载导致的丹田灵脉灼伤。' },

  // === v3.0 颗粒拆解零件（废墟搜刮/星舰坠骸拆解/天工精炼所得，与 scavengeMod.js 1:1 主键对齐） ===
  copper_wire:       { name: '精密铜线',     icon: '线', cat: 'part',   price: 12, minUnlock: 'scavenge_mod', desc: '从旧世电器与机械拆出的高纯导电铜线，用于组装电路板、消音器与义体线路。' },
  circuit_board:     { name: '旧世电路板',   icon: '板', cat: 'part',   price: 28, minUnlock: 'scavenge_mod', desc: '刻有微缩焊点的旧世控制主板，是武器灵能改装、炮塔火控与灵脉芯片核心基板。' },
  steel_bearing:     { name: '玄铁轴承',     icon: '轴', cat: 'part',   price: 18, minUnlock: 'scavenge_mod', desc: '高耐磨精密滚珠轴承，组装伺服电机、扩容弹匣与陆行战车轮毂车架的必备件。' },
  servo_motor:       { name: '伺服灵驱电机', icon: '机', cat: 'part',   price: 46, minUnlock: 'scavenge_mod', desc: '精密电动伺服作动器，用于驱动外骨骼肌腱、战车引擎炮塔与运载火箭舵机。' },
  power_cell:        { name: '高容蓄电池',   icon: '电', cat: 'part',   price: 42, minUnlock: 'scavenge_mod', desc: '可反复充放的高密度工业蓄电池，为赛博义体、战车动力与高轨母舰供能。' },
  vein_microchip:    { name: '灵脉微晶芯片', icon: '芯', cat: 'part',   price: 78, minUnlock: 'scavenge_mod', desc: '将旧世硅晶与上古灵纹蚀刻合一的高阶微芯，铸造赛博义体与星舰龙骨中枢必备。' },

  // === v3.0 赛博灵枢义体芯片（8 项可自由开关植入体，与 anatomy.js BIONIC_DEFS 1:1 主键对齐） ===
  bionic_night_eye:       { name: '夜视灵瞳芯片',   icon: '瞳', cat: 'bionic', price: 160, minUnlock: 'anatomy_med', desc: '【头部义体】开启后激活翠绿夜视灵瞳，黑夜、矿洞与迷雾中视野全明并洞察弱点。' },
  bionic_exo_tendon:      { name: '外骨骼肌腱芯片', icon: '骨', cat: 'bionic', price: 175, minUnlock: 'anatomy_med', desc: '【下肢义体】开启后强化爆发与承重，移速与近战显著增强，长途奔袭如风。' },
  bionic_em_shield:       { name: '电磁偏转盾芯片', icon: '盾', cat: 'bionic', price: 210, minUnlock: 'anatomy_med', desc: '【躯干义体】开启后生成微缩偏转力场，受远程弹幕/光束击中时自动偏折 60% 伤害。' },
  bionic_stealth_dampener:{ name: '潜行消音器芯片', icon: '静', cat: 'bionic', price: 165, minUnlock: 'anatomy_med', desc: '【下肢义体】开启后主动吸收足音与震动，行动声波半径大幅衰减，废墟潜行神装。' },
  bionic_neural_overclock:{ name: '神经超频芯片',   icon: '雷', cat: 'bionic', price: 235, minUnlock: 'anatomy_med', desc: '【头部义体】开启后识海灵枢极速演算，攻速 +25%、暴击 +10%，持续消耗灵能电力。' },
  bionic_dantian_cell:    { name: '丹田微型核电池', icon: '核', cat: 'bionic', price: 255, minUnlock: 'anatomy_med', desc: '【丹田义体】嵌入丹田的微核灵能电池，常驻 +60 独立灵枢储能池并持续蓄能供能全套义体！' },
  bionic_nano_hemostat:   { name: '纳米止血腺芯片', icon: '血', cat: 'bionic', price: 190, minUnlock: 'anatomy_med', desc: '【躯干义体】开启后遇创自动释放纳米凝血微粒，瞬止流血并修复躯干完好度。' },
  bionic_portable_furnace:{ name: '便携灵能熔炉芯片',icon: '火', cat: 'bionic', price: 205, minUnlock: 'anatomy_med', desc: '【双臂义体】开启后周身恒温免疫寒冬冻伤，并可随身缓慢冶炼背包原矿！' },

  // === v3.0 武器与法宝多槽改装配件（5 种，与 scavengeMod.js WEAPON_MOD_DEFS 1:1 主键对齐） ===
  mod_silencer:      { name: '符文消音器',   icon: '静', cat: 'mod',    price: 92,  minUnlock: 'scavenge_mod', desc: '【枪口改装】开火声波半径锐减 75%，夜袭废墟不再惊动整片尸潮！' },
  mod_ext_mag:       { name: '扩容灵能弹匣', icon: '匣', cat: 'mod',    price: 88,  minUnlock: 'scavenge_mod', desc: '【弹匣改装】武器弹匣容量 +60%，减少交火换弹频次，持久压制必备。' },
  mod_accel_barrel:  { name: '灵能加速管',   icon: '管', cat: 'mod',    price: 120, minUnlock: 'scavenge_mod', desc: '【膛管/剑脊改装】符文加速线圈令弹道速度 +30%、威力 +8%！' },
  mod_rune_scope:    { name: '符文灵目瞄具', icon: '靶', cat: 'mod',    price: 115, minUnlock: 'scavenge_mod', desc: '【瞄具改装】精准锁敌灵脉死穴，武器暴击率直接 +18%！' },
  mod_qi_tassel:     { name: '聚灵剑穗',     icon: '穗', cat: 'mod',    price: 105, minUnlock: 'scavenge_mod', desc: '【挂饰改装】武器与飞剑每次有效命中自动回复 +4 点灵气！' },

  // === v3.0 陆行战车 / 运载火箭 / 巡天母舰网格组件（10 种，与 megastructures.js & vehicles.js 对齐） ===
  veh_chassis:       { name: '战车玄铁车架',     icon: '架', cat: 'vehicle', price: 85,  minUnlock: 'ground_vehicle', desc: '陆行灵能战车基础车架与轮毂/驾驶座套件，用于拓展 3×3~5×5 战车网格与承重结构。' },
  veh_engine:        { name: '灵石驱动引擎',     icon: '驱', cat: 'vehicle', price: 140, minUnlock: 'ground_vehicle', desc: '陆行战车高扭矩灵石引擎（兼容悬浮阵改装），大幅提升行驶极速与惯性碾压威力！' },
  veh_armor:         { name: '重装灵能装甲板',   icon: '甲', cat: 'vehicle', price: 105, minUnlock: 'ground_vehicle', desc: '复合玄铁战车护甲与前装撞角探照灯套件，巨幅提高车体护甲与夜间视野。' },
  veh_turret:        { name: '车载自动灵炮塔',   icon: '炮', cat: 'vehicle', price: 165, minUnlock: 'ground_vehicle', desc: '战车网格全向自动火控炮塔，驰骋荒野与攻关途中自动锁定并扫射周边敌军！' },
  veh_cargo:         { name: '大容量储物工坊舱', icon: '仓', cat: 'vehicle', price: 115, minUnlock: 'ground_vehicle', desc: '战车随行货箱与便携工坊模块，大幅扩容远征物资载量并支持野外原地修车。' },
  rocket_module:     { name: '破穹运载火箭模块', icon: '箭', cat: 'orbital', price: 260, minUnlock: 'megastructures', desc: '工业产线总装的重型运载火箭推进与载荷段！装填至【破穹运载发射井】点火升空，向近地轨道船坞输送母舰建材！' },
  ship_hull:         { name: '母舰龙骨舰桥舱',   icon: '舰', cat: 'orbital', price: 340, minUnlock: 'orbital_ship',   desc: '【巡天母舰组件】可装填运载火箭入轨的承力龙骨与星枢舰桥组件，奠定 5×5~7×5 轨道旗舰骨架！' },
  warp_engine:       { name: '曲率引擎聚变堆',   icon: '核', cat: 'orbital', price: 420, minUnlock: 'orbital_ship',   desc: '【巡天母舰组件】可装填运载火箭入轨的曲率跃迁引擎与聚变能源堆，驱动母舰跨星域跃迁！' },
  orbital_lance:     { name: '轨道光矛护盾舱',   icon: '盾', cat: 'orbital', price: 460, minUnlock: 'orbital_ship',   desc: '【巡天母舰组件】可装填运载火箭入轨的船首轨道光矛与星穹护盾舱，威慑深空并悬停支援大陆！' },
  bio_dome:          { name: '生态修炼空投舱',   icon: '舱', cat: 'orbital', price: 310, minUnlock: 'orbital_ship',   desc: '【巡天母舰组件】可装填运载火箭入轨的生态灵田、弟子修炼与空投登陆舱，支持门人驻舰修行与空降支援！' },
  // === v3.7.0 《山海田园物产大全》139 项原创田园物产（来自 js/pastoralCatalog.js） ===
  ...PASTORAL_ITEMS,
  ...KITCHEN_ITEMS,
  // === v3.8.0 狩猎、畜牧与首领掉落物（来自 js/ranchCatalog.js） ===
  ...RANCH_ITEMS,
  // === v3.9.0 地心要塞物产、机关与器魂 ===
  ...FORTRESS_ITEMS,
};

// 权威可采掘矿脉注册表（将允许自动钻机采掘的真实矿脉/山体矿脉/晶脉类型严格映射到 ITEMS 已注册物品 ID）
export const FELLABLE_TREE_TYPES = new Set(['bamboo', 'pine', 'tree', 'oak', 'spirit_tree', 'blossom_tree', 'frost_pine', 'palm_tree']);

export const MINEABLE_VEIN_OUTPUTS = Object.freeze({
  iron_ore:       'iron_ore',
  copper_ore:     'copper_ore',
  spirit_ore:     'spirit_ore',
  coal:           'coal',
  coal_ore:       'coal',
  crystal_vein:   'spirit_stone',
  adamantine_vein: 'adamantine_ore',
  spirit_crystal: 'spirit_stone',
  stone_vein:     'stone',
  // v3.2.2 埋藏于山体内部与山崖边缘的四大原生矿脉（供自动钻机邻脉采掘与统一校验）
  obsidian_spire: 'iron_ore',
  iron_seam:      'iron_ore',
  copper_seam:    'copper_ore',
  coal_seam:      'coal',
  crystal_seam:   'spirit_stone',
});

// v3.2.2 完整 7 类山体岩质与矿脉权威目录（花岗/青玄/苍白玉岩 + 玄铁/赤铜/灵炭/灵晶矿脉）
export const MOUNTAIN_ROCK_TYPES = Object.freeze([
  'granite',
  'slate',
  'marble',
  'iron_seam',
  'copper_seam',
  'coal_seam',
  'crystal_seam',
]);

export const MOUNTAIN_ROCK_VEIN_DEFS = Object.freeze({
  granite: Object.freeze({
    id: 'granite', name: '花岗山岩', hp: 140, reserves: 5, isOreVein: false,
    primary: 'stone', primaryQty: 5, secondary: null, secondaryQty: 0, secondaryChance: 0,
    chipCol: '#94a3b8', sparkCol: '#cbd5e1', sfx: 'mine_granite',
    hitstop: 0.018, shake: 2.0, breakShake: 4.8, disturb: 3,
    desc: '坚硬厚重的花岗山岩，凿穿可采得大量【青石】并辟出山腹洞府空间。',
  }),
  slate: Object.freeze({
    id: 'slate', name: '青玄山岩', hp: 120, reserves: 4, isOreVein: false,
    primary: 'stone', primaryQty: 4, secondary: null, secondaryQty: 0, secondaryChance: 0,
    chipCol: '#64748b', sparkCol: '#93c5fd', sfx: 'mine_slate',
    hitstop: 0.014, shake: 1.7, breakShake: 4.2, disturb: 3,
    desc: '层理分明的青灰页岩山体，易于快速开凿获取【青石】。',
  }),
  marble: Object.freeze({
    id: 'marble', name: '苍白玉岩', hp: 155, reserves: 5, isOreVein: false,
    primary: 'stone', primaryQty: 5, secondary: 'spirit_stone', secondaryQty: 1, secondaryChance: 0.45,
    chipCol: '#f1f5f9', sparkCol: '#fde68a', sfx: 'mine_granite',
    hitstop: 0.020, shake: 2.1, breakShake: 5.0, disturb: 4,
    desc: '温润凝灵的白玉岩壁，凿采获【青石】并有概率伴生【纯化灵石】。',
  }),
  iron_seam: Object.freeze({
    id: 'iron_seam', name: '玄铁岩脉', hp: 175, reserves: 5, isOreVein: true,
    primary: 'iron_ore', primaryQty: 4, secondary: 'stone', secondaryQty: 2, secondaryChance: 1,
    chipCol: '#d99058', sparkCol: '#fbbf24', sfx: 'mine_copper',
    hitstop: 0.024, shake: 2.4, breakShake: 5.4, disturb: 4,
    desc: '嵌于山崖与山腹的致密赤褐铁矿脉，开凿稳定产出【玄铁原矿】与【青石】。',
  }),
  copper_seam: Object.freeze({
    id: 'copper_seam', name: '赤铜岩脉', hp: 165, reserves: 5, isOreVein: true,
    primary: 'copper_ore', primaryQty: 4, secondary: 'stone', secondaryQty: 2, secondaryChance: 1,
    chipCol: '#f59e0b', sparkCol: '#fde047', sfx: 'mine_copper',
    hitstop: 0.022, shake: 2.2, breakShake: 5.2, disturb: 4,
    desc: '闪耀暖金铜纹的山体赤铜矿脉，开凿稳定产出【赤铜原矿】与【青石】。',
  }),
  coal_seam: Object.freeze({
    id: 'coal_seam', name: '灵炭矿脉', hp: 150, reserves: 5, isOreVein: true,
    primary: 'coal', primaryQty: 4, secondary: 'stone', secondaryQty: 2, secondaryChance: 1,
    chipCol: '#334155', sparkCol: '#f97316', sfx: 'mine_slate',
    hitstop: 0.020, shake: 2.1, breakShake: 5.0, disturb: 4,
    desc: '深埋山体与崖壁的乌黑高能灵炭矿脉，开凿稳定产出【灵炭】与【青石】，亦可邻脉架设自动钻机持续开采。',
  }),
  crystal_seam: Object.freeze({
    id: 'crystal_seam', name: '灵晶岩脉', hp: 200, reserves: 4, isOreVein: true,
    primary: 'spirit_stone', primaryQty: 3, secondary: 'stone', secondaryQty: 2, secondaryChance: 1,
    chipCol: '#38f9d7', sparkCol: '#c084fc', sfx: 'mine_crystal',
    hitstop: 0.028, shake: 2.6, breakShake: 5.8, disturb: 6,
    desc: '灵气结晶凝结于山腹深处的稀世晶脉，开凿产出【纯化灵石】与【青石】。',
  }),
});

// 模块启动自检：断言所有矿脉与山岩产出 ID 必然注册于 ITEMS，杜绝未登记道具导致产线与无人机吞货
for (const [veinType, outItemId] of Object.entries(MINEABLE_VEIN_OUTPUTS)) {
  if (!Object.prototype.hasOwnProperty.call(ITEMS, outItemId)) {
    throw new Error(`[config] MINEABLE_VEIN_OUTPUTS["${veinType}"] maps to unregistered item "${outItemId}"`);
  }
}
for (const [rockType, def] of Object.entries(MOUNTAIN_ROCK_VEIN_DEFS)) {
  if (!Object.prototype.hasOwnProperty.call(ITEMS, def.primary)) {
    throw new Error(`[config] MOUNTAIN_ROCK_VEIN_DEFS["${rockType}"].primary maps to unregistered item "${def.primary}"`);
  }
  if (def.secondary && !Object.prototype.hasOwnProperty.call(ITEMS, def.secondary)) {
    throw new Error(`[config] MOUNTAIN_ROCK_VEIN_DEFS["${rockType}"].secondary maps to unregistered item "${def.secondary}"`);
  }
}

// 权威山体矿脉产出解析函数（接受 tile.rock 对象或岩质字符串，严格校验注册表与有效储量/血量）
export function resolveMountainRockOutput(rock) {
  if (!rock) return null;
  let rockType = null;
  if (typeof rock === 'string') {
    rockType = rock;
  } else if (typeof rock === 'object') {
    if (typeof rock.type !== 'string') return null;
    if (rock.hp !== undefined && (typeof rock.hp !== 'number' || !Number.isFinite(rock.hp) || rock.hp <= 0)) {
      return null;
    }
    if (rock.reserves !== undefined && (typeof rock.reserves !== 'number' || !Number.isFinite(rock.reserves) || rock.reserves <= 0)) {
      return null;
    }
    rockType = rock.type;
  } else {
    return null;
  }
  if (!Object.prototype.hasOwnProperty.call(MOUNTAIN_ROCK_VEIN_DEFS, rockType)) return null;
  const def = MOUNTAIN_ROCK_VEIN_DEFS[rockType];
  return {
    rockType,
    name: def.name,
    isOreVein: def.isOreVein,
    primary: def.primary,
    primaryQty: def.primaryQty,
    secondary: def.secondary,
    secondaryQty: def.secondaryQty,
    secondaryChance: def.secondaryChance,
  };
}

// P0-06 权威矿脉储量解析函数：严格要求数值型有限正数 reserves（严拒字符串 "1"/null/NaN/布尔等），
// 仅当 reserves === undefined（兼容旧档）时按数值型有限正数 hp 兜底
export function getMineableVeinReserves(resource) {
  if (!resource || typeof resource !== 'object') return 0;
  if (typeof resource.type !== 'string') return 0;
  if (!Object.prototype.hasOwnProperty.call(MINEABLE_VEIN_OUTPUTS, resource.type)) return 0;
  // 晶柱的耐久是单轮开采进度，不能用耐久补齐遗失或无效的矿藏。
  if (resource.type==='obsidian_spire' && (!Number.isSafeInteger(resource.reserves) || resource.reserves>25)) return 0;

  if (resource.reserves !== undefined) {
    if (typeof resource.reserves !== 'number' || !Number.isFinite(resource.reserves) || resource.reserves <= 0) {
      return 0;
    }
    return resource.reserves;
  }

  if (resource.hp !== undefined) {
    if (typeof resource.hp !== 'number' || !Number.isFinite(resource.hp) || resource.hp <= 0) {
      return 0;
    }
    return Math.max(1, Math.floor(resource.hp));
  }

  return 0;
}

// P0-06 & P0-07 权威矿脉解析函数：严格仅凭注册表与 getMineableVeinReserves 判定，彻底无视伪装/畸形的 resource.vein 布尔标记
export function resolveMineableVeinOutput(resource) {
  if (getMineableVeinReserves(resource) <= 0) return null;
  const outItemId = MINEABLE_VEIN_OUTPUTS[resource.type];
  return Object.prototype.hasOwnProperty.call(ITEMS, outItemId) ? outItemId : null;
}

// 修仙功法卷轴表（装备至快捷栏后可消耗灵气重复施放，绝不消耗卷轴本体）
export const SKILL_SCROLLS = {
  scroll_fireball: {
    id: 'scroll_fireball', name: '烈焰火球诀', icon: '火', reqRealm: 0, qiCost: 28, cd: 1.4,
    dmg: 58, splash: 64, color: '#f97316',
    desc: '消耗 28 灵气轰出爆燃火球，造成 58 点范围烈焰伤害并灼烧敌人。',
  },
  scroll_sword_rain: {
    id: 'scroll_sword_rain', name: '青冥剑雨诀', icon: '剑', reqRealm: 1, qiCost: 60, cd: 2.2,
    dmg: 42, count: 8, color: '#38f9d7',
    desc: '消耗 60 灵气释放 8 道穿透青冥剑雨，每道造成 42 点剑气伤害。',
  },
  scroll_heal_array: {
    id: 'scroll_heal_array', name: '回春太极阵', icon: '愈', reqRealm: 2, qiCost: 75, cd: 4.5,
    heal: 85, sanity: 35, radius: 180, color: '#69db7c',
    desc: '消耗 75 灵气展开太极回春大阵，群体回复气血道心并立即止血。',
  },
  scroll_lightning: {
    id: 'scroll_lightning', name: '九霄神雷诀', icon: '雷', reqRealm: 3, qiCost: 115, cd: 3.0,
    dmg: 110, count: 5, siegeMult: 2.0, color: '#38bdf8',
    desc: '消耗 115 灵气引落 5 道连锁天雷轰击敌寇与城防箭塔（110×5伤）。',
  },
  scroll_meteor: {
    id: 'scroll_meteor', name: '天外陨星大阵', icon: '陨', reqRealm: 4, qiCost: 220, cd: 5.5,
    dmg: 240, splash: 110, siegeMult: 3.0, color: '#fb7185',
    desc: '消耗 220 灵气坠落巨型天外陨星，240 大范围伤害并对城门与Boss具毁灭打击！',
  },
  scroll_star_domain: {
    id: 'scroll_star_domain', name: '诛仙破界剑域', icon: '星', reqRealm: 5, qiCost: 380, cd: 7.5,
    dmg: 180, count: 16, siegeMult: 2.5, color: '#c084fc',
    desc: '消耗 380 灵气开启 16 道全屏破界剑域（180×16伤），一念破万阵！',
  },
};

export const CROPS = {
  rice:         { id: 'rice',         name: '灵稻',     growTime: 34, yieldItem: 'rice',         yieldMin: 2, yieldMax: 4, seasons: ['spring','summer','autumn'], color: '#d8c254' },
  lingzhi:      { id: 'lingzhi',      name: '九叶灵芝', growTime: 48, yieldItem: 'lingzhi',      yieldMin: 2, yieldMax: 3, seasons: ['spring','autumn'], color: '#d9534f' },
  cyberwheat:   { id: 'cyberwheat',   name: '光伏灵麦', growTime: 42, yieldItem: 'cyberwheat',   yieldMin: 2, yieldMax: 4, seasons: ['spring','summer','autumn','winter'], color: '#38f9d7' },
  icelotus:      { id: 'icelotus',      name: '寒冰莲',   growTime: 52, yieldItem: 'icelotus',       yieldMin: 1, yieldMax: 3, seasons: ['autumn','winter','spring'], color: '#7ad7f0' },
  bloodginseng:  { id: 'bloodginseng',  name: '赤血灵参', growTime: 64, yieldItem: 'bloodginseng',   yieldMin: 1, yieldMax: 3, seasons: ['summer','autumn'], color: '#ff4d6d' },
  peach_fruit:   { id: 'peach_fruit',   name: '仙桃果',   growTime: 68, yieldItem: 'peach_fruit',    yieldMin: 2, yieldMax: 3, seasons: ['spring','summer'], color: '#fb7185' },
  star_flower:   { id: 'star_flower',   name: '星辰灵花', growTime: 74, yieldItem: 'star_flower',    yieldMin: 1, yieldMax: 3, seasons: ['summer','autumn','winter'], color: '#c084fc' },
  quantum_shroom:{ id: 'quantum_shroom',name: '量子灵菌', growTime: 62, yieldItem: 'quantum_shroom', yieldMin: 2, yieldMax: 3, seasons: ['spring','summer','autumn','winter'], color: '#38f9d7' },
  // === v3.7.0 24 种四季复收田园新作物（来自 js/pastoralCatalog.js） ===
  ...PASTORAL_CROPS,
};

// 专精采集工具表（严格工具专精：矿镐专采山岩矿脉、伐木斧专砍古松翠竹、灵锄专垦灵田、钓竿专司垂钓）
export const TOOLS = Object.freeze({
  tool_pick: Object.freeze({
    id: 'tool_pick',
    name: '青铜矿镐',
    shortName: '矿镐',
    icon: '镐',
    specialty: 'mine',
    traits: Object.freeze(['mine_rock']),
    canMine: true,
    canChop: false,
    canTill: false,
    canFish: false,
    desc: '专精采矿工具：仅用于开凿山岩、矿脉与拆除石构设施（伐木请切【青铜伐木斧】）。',
  }),
  tool_axe: Object.freeze({
    id: 'tool_axe',
    name: '青铜伐木斧',
    shortName: '伐木斧',
    icon: '斧',
    specialty: 'chop',
    traits: Object.freeze(['chop_wood']),
    canMine: false,
    canChop: true,
    canTill: false,
    canFish: false,
    desc: '专精伐木工具：仅用于砍伐古松、翠竹与拆除木构设施（采矿请切【青铜矿镐】）。',
  }),
  tool_hoe: Object.freeze({
    id: 'tool_hoe',
    name: '开垦灵锄',
    shortName: '灵锄',
    icon: '稻',
    specialty: 'till',
    traits: Object.freeze(['till_soil']),
    canMine: false,
    canChop: false,
    canTill: true,
    canFish: false,
    desc: '专精耕作工具：仅用于开垦草地为良田，或为已翻耕田垄浇灌灵水。',
  }),
  tool_fish: Object.freeze({
    id: 'tool_fish',
    name: '灵泉钓竿',
    shortName: '灵钓竿',
    icon: '竿',
    specialty: 'fish',
    traits: Object.freeze(['fish_water']),
    canMine: false,
    canChop: false,
    canTill: false,
    canFish: true,
    desc: '专精垂钓工具：仅用于在灵泉河畔向水面抛竿垂钓灵鱼与旧世沉箱。',
  }),
});

// 装备阶梯 (玄铁锻造 · 现代军工 · 仙侠神兵；普通武器 traits 为空，严禁越权挖矿/砍树)
export const EQUIPMENT = {
  weapons: {
    wood_sword:    { id: 'wood_sword',    name: '桃木灵剑',     icon: '剑', type: 'melee',  dmg: 18, range: 64,  cd: 0.36, qiCost: 0,  traits: [], cost: { wood: 10 }, desc: '第三剑收招后，护弧在前方挡一发普通飞弹，持续 0.35 秒。爆弹和反弹不受阻。' },
    steel_sword:   { id: 'steel_sword',   name: '青钢玄铁剑',   icon: '剑', type: 'melee',  dmg: 34, range: 74,  cd: 0.32, qiCost: 0,  traits: [], cost: { iron: 10, wood: 6 }, reqTech: 'metallurgy', desc: '第三剑放出七格剑气，贯穿近战范围以外的三名敌人。已经斩中的敌人不重复受伤。' },
    flame_blade:   { id: 'flame_blade',   name: '赤炎斩煞剑',   icon: '火', type: 'melee',  dmg: 56, range: 86,  cd: 0.30, qiCost: 4,  traits: [], cost: { iron: 18, spirit_stone: 10 }, reqTech: 'alchemy_array', desc: '每击点燃敌人。第三剑斩中燃烧的敌人时，在最近一名脚下留下火种，四分之一秒后爆燃。' },
    rune_pistol:   { id: 'rune_pistol',   name: '符篆左轮枪',   icon: '枪', type: 'ranged', dmg: 28, range: 300, cd: 0.30, ammo: 1,   noise: 28, traits: [], cost: { iron: 8, scrap: 6 }, reqTech: 'steam_runes', desc: '命中烙下符印。2.4 秒内绕到侧面再击同一目标，错开 22.5 度即可破印，追加 1.55 倍伤害。' },
    spirit_rifle:  { id: 'spirit_rifle',  name: '灵能突击步枪', icon: '枪', type: 'ranged', dmg: 48, range: 380, cd: 0.16, ammo: 1,   noise: 38, traits: [], cost: { iron: 16, copper: 10, chip: 4 }, reqTech: 'electric_qi', desc: '1.6 秒内换目标射击，电索自新目标折向六格内的上一名敌人，伤及连线上的敌人。' },
    flying_sword:  { id: 'flying_sword',  name: '青冥御剑阵',   icon: '剑', type: 'magic',  dmg: 72, range: 360, cd: 0.28, qiCost: 7, noise: 6,  traits: [], cost: { spirit_stone: 24, iron: 20, chip: 6 }, reqTech: 'cyber_xianxia', desc: '三剑齐发。两翼向外分开，在准星处与中剑交汇，随后分向两侧。瞄准敌群后排让剑阵穿行。' },
    quantum_saber: { id: 'quantum_saber', name: '量子诛仙剑',   icon: '星', type: 'magic',  dmg: 125,range: 420, cd: 0.22, qiCost: 10,noise: 12, traits: ['cleave_wood'], cost: { mech_core: 2, spirit_stone: 40, chip: 12 }, reqTech: 'star_ascension', desc: '剑锋命中或飞至准星时留下短线，0.22 秒后向两侧横斩。预判走位，截断整列追兵。' },
    heavy_cannon:  { id: 'heavy_cannon',  name: '天工单兵破城炮', icon: '炮', type: 'ranged', dmg: 95,  range: 380, cd: 0.9,  ammo: 4,        noise: 55, splash: 68,  siegeMult: 3.0, traits: [], reqTech: 'steam_runes',   cost: { siege_kit: 1, iron: 14, copper: 8 }, desc: '纯工业重火力单兵火炮（零灵气消耗），耗 4 弹药轰出范围爆破，破城 3 倍伤！' },
    railgun:       { id: 'railgun',       name: '电磁轨道贯穿炮', icon: '炮', type: 'ranged', dmg: 148, range: 480, cd: 0.75, batteryCost: 1, noise: 32, pierce: 6,   beam: true,     traits: [], reqTech: 'electric_qi',   cost: { chip: 6, battery: 4, iron: 18 }, desc: '天工电磁轨道炮（零灵气消耗），耗 1 聚灵电池瞬发贯穿高能电磁束，连穿 6 敌！' },
    orbital_beacon:{ id: 'orbital_beacon',name: '天基轨道离子信标',icon: '标',type: 'ranged', dmg: 280, range: 500, cd: 2.6,  batteryCost: 2, noise: 48, splash: 110, siegeMult: 3.5, orbital: true, traits: [], reqTech: 'cyber_xianxia', cost: { mech_core: 2, chip: 10, spirit_stone: 20 }, desc: '终极工业天基武器（零灵气消耗），耗 2 聚灵电池召唤苍穹离子光柱，3.5 倍毁城！' },
    ...ARSENAL_WEAPONS,
  },
  armors: {
    cloth_robe:     { id: 'cloth_robe',     name: '粗布道袍',     icon: '袍', def: 4,  hpBonus: 20,  cost: { wood: 8 }, desc: '朴素宗门布袍，略有保暖。' },
    tac_robe:       { id: 'tac_robe',       name: '战术防弹道服', icon: '甲', def: 14, hpBonus: 65,  cost: { iron: 12, scrap: 10 }, reqTech: 'steam_runes', desc: '凯夫拉内衬搭配护身符篆，抗咬抗弹。' },
    xuan_armor:     { id: 'xuan_armor',     name: '玄铁镇魔战甲', icon: '盾', def: 26, hpBonus: 130, cost: { iron: 24, spirit_stone: 14 }, reqTech: 'electric_qi', desc: '重装玄铁甲，气血浑厚。' },
    cyber_immortal: { id: 'cyber_immortal', name: '赛博仙尊机甲', icon: '甲', def: 48, hpBonus: 260, cost: { mech_core: 2, chip: 10, spirit_stone: 30 }, reqTech: 'cyber_xianxia', desc: '外骨骼与金丹护盾一体，刀枪不入。' },
  },
  relics: {
    jade_pendant: { id: 'jade_pendant', name: '聚灵玉佩',     icon: '佩', qiRegen: 3.5, cultMult: 1.35, cost: { spirit_stone: 8 }, desc: '灵气回复加快，修为获取+35%。' },
    wind_wheels:  { id: 'wind_wheels',  name: '风火加速轮',   icon: '火', speedMult: 1.35, cost: { copper: 10, spirit_stone: 10 }, reqTech: 'steam_runes', desc: '移速大幅提升，踏风而行。' },
    gas_mask:     { id: 'gas_mask',     name: '防尸毒面罩',   icon: '罩', infectResist: 0.9, sanityRegen: 1.5, cost: { scrap: 12, coal: 6 }, desc: '免疫90%尸毒感染，稳定道心。' },
    drone_shield: { id: 'drone_shield', name: '八卦护盾机',   icon: '盾', defBonus: 15, autoZap: true, cost: { chip: 8, battery: 6, spirit_stone: 16 }, reqTech: 'cyber_xianxia', desc: '浮空八卦无人机自动雷击近身敌寇！' },
    // === v3.8.0 3 件 Boss 魂核锻造动作饰品（来自 js/ranchCatalog.js） ===
    ...RANCH_RELICS,
  }
};

// 合成配方 (古法冶炼 · 灵膳烹饪 · 丹鼎炼药 · 天工军工)
export const RECIPES = [
  { id: 'smelt_iron',    name: '锻打精铁锭',   cat: 'mat',    out: { iron: 2 },          in: { iron_ore: 2, coal: 1 }, desc: '将玄铁原矿冶炼为精铁锭。' },
  { id: 'smelt_copper',  name: '拉制赤铜线',   cat: 'mat',    out: { copper: 2 },        in: { copper_ore: 2, coal: 1 }, desc: '将赤铜矿炼成导电赤铜线。' },
  { id: 'refine_spirit', name: '提纯灵石',     cat: 'mat',    out: { spirit_stone: 2 },  in: { spirit_ore: 2 }, desc: '去除杂质，凝练高纯度灵石。' },
  { id: 'craft_ammo',        name: '压制灵能弹药',     cat: 'combat', out: { ammo: 20 },             in: { iron: 2, copper: 2, coal: 1 }, desc: '一次制造20发符篆弹药。' },
  { id: 'craft_war_gear',    name: '锻造制式玄铁军备', cat: 'combat', out: { war_gear: 1 },          in: { iron: 3, wood: 2 }, desc: '成批锻造制式甲胄与兵器，武装剑修先锋与火枪营必备。' },
  { id: 'craft_siege_kit',   name: '组装破城火炮套件', cat: 'combat', out: { siege_kit: 1 },         in: { iron: 4, copper: 3, coal: 2 }, desc: '将精铁撞角与符篆火药封装成套，用于组装天工破城冲车与破城火炮。' },
  { id: 'craft_army_armor',  name: '压铸制式玄铁甲',   cat: 'combat', out: { army_armor: 1 },        in: { war_gear: 1 }, desc: '装配军团制式玄铁甲，送入军械库领用后可令参战人形单位承伤降低 20%。' },
  { id: 'craft_army_rifle',  name: '组装军团灵能步枪', cat: 'combat', out: { army_rifle: 1 },        in: { war_gear: 1, chip: 1 }, reqTech: 'electric_qi', desc: '组装制式军团灵能步枪，领用后获得 225 射程远程齐射火力，每发消耗 1 发灵能弹药。' },
  { id: 'craft_siege_ram_crate',   name: '封装破城冲车箱', cat: 'combat', out: { siege_ram_crate: 1 },    in: { siege_kit: 1, iron: 6 }, reqTech: 'steam_runes', desc: '将破城火炮套件与 6 份精铁封装为破城冲车箱，经军械库可直接部署 380 气血、3.5 倍破城伤害的破城冲车。' },
  { id: 'craft_siege_cannon_crate',name: '封装破城火炮箱', cat: 'combat', out: { siege_cannon_crate: 1 }, in: { siege_kit: 1, iron: 14, copper: 8 }, reqTech: 'electric_qi', desc: '将破城火炮套件、14 份精铁与 8 份赤铜封装为破城火炮箱，经军械库可部署远射轰门的独立破城火炮组。' },
  { id: 'craft_tranq',       name: '制作镇魂麻醉镖',   cat: 'combat', out: { tranq_dart: 4 },        in: { wood: 3, lingzhi: 1, iron: 1 }, desc: '用于安全击晕并驯服山海灵兽。' },
  { id: 'craft_chip',    name: '刻蚀符篆芯片', cat: 'tech',   out: { chip: 2 },          in: { copper: 4, spirit_stone: 2, scrap: 2 }, reqTech: 'electric_qi', desc: '现代微电子与古老阵法结合。' },
  { id: 'craft_battery', name: '封装聚灵电池', cat: 'tech',   out: { battery: 2 },       in: { copper: 2, spirit_stone: 3, iron: 2 }, reqTech: 'electric_qi', desc: '高密度灵能储能单元。' },
  { id: 'craft_mechcore',name: '组装天工机甲核',cat:'tech',   out: { mech_core: 1 },     in: { chip: 6, battery: 4, spirit_stone: 12, iron: 10 }, reqTech: 'cyber_xianxia', desc: '驱动赛博仙甲与机甲麒麟的核心。' },
  { id: 'cook_meal',         name: '烹制灵米仙膳',     cat: 'food',   out: { spirit_meal: 2 },       in: { rice: 2, meat: 1 }, desc: '大幅恢复饱食、气血、道心与灵气。' },
  { id: 'cook_fish_feast',   name: '清蒸灵泉锦鲤宴',   cat: 'food',   out: { spirit_meal: 3 },       in: { fish: 2, rice: 1 }, desc: '以灵泉鲜鱼入膳，一次烹出3份灵米仙膳。' },
  { id: 'cook_cyber_noodles',name: '冲泡赛博灵能泡面', cat: 'food',   out: { cyber_noodles: 2 },     in: { cyberwheat: 1, ration: 1, spirit_stone: 1 }, desc: '末世加班与通宵渡劫神物！饱腹又回灵气与道心。' },
  { id: 'brew_qi_coffee',    name: '萃取续命灵能冰美式',cat:'food',   out: { iced_americano_qi: 2 }, in: { cyberwheat: 1, lingzhi: 1 }, desc: '现代打工魂与灵植融合，瞬间提神回蓝稳道心！' },
  { id: 'brew_spirit_wine',  name: '酿造青云灵酒',     cat: 'food',   out: { spirit_wine: 2 },       in: { rice: 2, lingzhi: 1, icelotus: 1 }, desc: '用灵芝与冰莲制酒两份。若不赶时间，可用酿酒桶只消耗灵稻。' },
  { id: 'craft_fertilizer',  name: '配制聚灵草木灰肥', cat: 'seed',   out: { fertilizer: 2 },        in: { wood: 4, stone: 2 }, desc: '以灵木草木灰与细碎灵石粉配制 2 份肥料，撒于灵田大幅提高银星/金星上品产出率！' },
  { id: 'craft_dried_lingzhi',name:'焙制金纹干芝',     cat: 'pill',   out: { dried_lingzhi: 1 },     in: { lingzhi: 2, coal: 3, wood: 2 }, desc: '炭火焙干制得上品金纹干芝（使用【烘干架】自然风干仅需 1 份鲜灵芝即可增值 2.5 倍！）。' },
  { id: 'cook_tea',          name: '冲泡安神清心茶',   cat: 'food',   out: { pill_sanity: 2 },       in: { rice: 1, lingzhi: 1 }, desc: '黑夜抗心魔神器，恢复大量道心。' },
  { id: 'craft_bandage',     name: '裁制战术绷带',     cat: 'med',    out: { bandage: 2 },           in: { wood: 2, lingzhi: 1 }, desc: '立刻止血并回复气血。' },
  { id: 'craft_anti',        name: '调配清毒抗生素',   cat: 'med',    out: { antibiotic: 2 },        in: { lingzhi: 2, icelotus: 1, scrap: 1 }, desc: '根治尸毒感染的现代炼丹神药。' },
  { id: 'craft_mech_repair', name: '组装机甲修理包',   cat: 'med',    out: { mech_repair_kit: 2 },   in: { iron: 3, scrap: 3, battery: 1, bandage: 1 }, reqTech: 'electric_qi', desc: '纳米焊封+灵能急救，巨额回血并清除流血与尸毒！' },
  { id: 'brew_qi',           name: '炼制聚气丹',       cat: 'pill',   out: { pill_qi: 2 },           in: { lingzhi: 2, spirit_stone: 2 }, desc: '快速增进修为，回复灵气。' },
  { id: 'brew_found',        name: '炼制筑基灵丹',     cat: 'pill',   out: { pill_foundation: 1 },   in: { bloodginseng: 1, icelotus: 1, spirit_stone: 6 }, reqTech: 'alchemy_array', desc: '突破高阶境界必备灵丹。' },
  { id: 'brew_nine_turn',    name: '炼制九转金丹',     cat: 'pill',   out: { pill_nine_turn: 1 },    in: { bloodginseng: 2, icelotus: 2, spirit_stone: 10, pill_foundation: 1 }, reqTech: 'cyber_xianxia', desc: '治伤解毒，回血 220、回气 260。行功合计可得 440 修为。' },
  { id: 'craft_boss_tal',        name: '绘制血煞召魔符',   cat: 'boss',   out: { boss_talisman: 1 },     in: { spirit_stone: 10, bloodginseng: 1, coal: 4 }, desc: '使用后在当前位置召唤【青铜古煞王】Boss！' },
  { id: 'craft_scroll_fireball', name: '拓印·烈焰火球诀', cat: 'scroll', out: { scroll_fireball: 1 },   in: { wood: 4, coal: 3, spirit_stone: 2 }, desc: '拓印可重复施放的火系法诀卷轴，放入快捷栏消耗灵气施法。' },
  { id: 'craft_scroll_sword_rain',name:'拓印·青冥剑雨诀', cat: 'scroll', out: { scroll_sword_rain: 1 }, in: { iron: 4, spirit_stone: 5, lingzhi: 2 }, desc: '拓印 8 道穿透剑雨卷轴（需炼气初期），群战清场极爽。' },
  { id: 'craft_scroll_heal_array',name:'拓印·回春太极阵', cat: 'scroll', out: { scroll_heal_array: 1 }, in: { lingzhi: 4, icelotus: 2, spirit_stone: 6 }, reqTech: 'alchemy_array', desc: '拓印群体回血止血太极阵卷轴（需炼气圆满）。' },
  { id: 'craft_scroll_lightning',name: '拓印·九霄神雷诀', cat: 'scroll', out: { scroll_lightning: 1 },  in: { copper: 8, spirit_stone: 10, chip: 2 }, reqTech: 'electric_qi', desc: '拓印 5 道连锁天雷卷轴（需筑基期），兼可轰毁敌方炮塔。' },
  { id: 'craft_scroll_meteor',   name: '拓印·天外陨星大阵',cat:'scroll', out: { scroll_meteor: 1 },     in: { spirit_stone: 18, bloodginseng: 2, iron: 10 }, reqTech: 'electric_qi', desc: '拓印金丹期天外陨星卷轴，专砸封闭要塞城门与妖王！' },
  { id: 'craft_scroll_star_domain',name:'拓印·诛仙破界剑域',cat:'scroll',out: { scroll_star_domain: 1 },in: { spirit_stone: 28, mech_core: 1, icelotus: 3 }, reqTech: 'cyber_xianxia', desc: '拓印元婴期终极全屏 16 道剑域卷轴，一念横扫诸天！' },
  { id: 'craft_alloy_plate',       name: '压铸星辰合金板',   cat: 'tech',  out: { alloy_plate: 2 },       in: { iron: 4, copper: 3, spirit_stone: 2 }, reqTech: 'electric_qi', desc: '高温锻压航天级灵能装甲板，建无人机港与戴森环必备。' },
  { id: 'craft_shield_core',       name: '组装离子护盾核',   cat: 'tech',  out: { shield_core: 1 },       in: { alloy_plate: 2, battery: 2, chip: 2, quantum_shroom: 1 }, reqTech: 'cyber_xianxia', desc: '打造高能护盾核心，既可急救全状态回满，亦为巅峰天工组件。' },
  { id: 'craft_void_crystal',      name: '凝练虚空结晶',     cat: 'tech',  out: { void_crystal: 1 },      in: { spirit_stone: 8, quantum_shroom: 2, chip: 2 }, reqTech: 'cyber_xianxia', desc: '将灵石与量子灵菌压缩为高维晶石，构建降维律令炮必备。' },
  { id: 'craft_war_gear_batch',    name: '合金批量军备线',   cat: 'combat',out: { war_gear: 3 },          in: { alloy_plate: 2, iron: 2 }, reqTech: 'electric_qi', desc: '以星辰合金批量压制 3 套精良制式军备，快速扩军！' },
  { id: 'cook_spirit_jerky',       name: '熏制秘制灵炭肉干', cat: 'food',  out: { spirit_jerky: 3 },      in: { meat: 2, coal: 1 }, desc: '耐放高能行军干粮，一次产出 3 份，远征地宫必备。' },
  { id: 'cook_star_cake',          name: '烘焙仙桃桂花糕',   cat: 'food',  out: { star_cake: 2 },         in: { peach_fruit: 1, rice: 2 }, desc: '香甜宫廷灵点，赠予门人可大幅提升亲密度！' },
  { id: 'cook_quantum_stew',       name: '慢炖量子灵菌仙羹', cat: 'food',  out: { quantum_stew: 2 },      in: { quantum_shroom: 2, fish: 1, rice: 2 }, reqTech: 'electric_qi', desc: '宗门顶级国宴，回复极高饱食、气血、灵气与修为！' },
  { id: 'craft_jade_incense',      name: '揉制凝神檀香',     cat: 'pill',  out: { jade_incense: 2 },      in: { wood: 4, lingzhi: 1, coal: 1 }, desc: '幽香稳心，大幅恢复道心并适合作为门人雅礼。' },
  { id: 'brew_peach_elixir',       name: '酿制蟠桃延寿露',   cat: 'pill',  out: { peach_elixir: 1 },      in: { peach_fruit: 2, lingzhi: 2, spirit_stone: 4 }, reqTech: 'alchemy_array', desc: '仙桃灵芝精酿延寿灵露，+320 修为并根治百伤！' },
  { id: 'brew_star_tea',           name: '烹制星辉悟道茶',   cat: 'pill',  out: { star_tea: 2 },          in: { star_flower: 2, icelotus: 1, spirit_stone: 3 }, reqTech: 'alchemy_array', desc: '星辉灵花烹茶，瞬回 240 灵气、道心全满并 +260 修为！' },
  { id: 'brew_dragon_pill',        name: '炼制玄晶化龙丹',   cat: 'pill',  out: { dragon_pill: 1 },       in: { dragon_scale: 1, bloodginseng: 2, peach_fruit: 1, spirit_stone: 8 }, reqTech: 'cyber_xianxia', desc: '以地宫玄晶龙鳞炼就逆天古丹，狂增 +680 修为！' },
  { id: 'brew_void_tonic',         name: '萃取星海虚空灵液', cat: 'pill',  out: { void_tonic: 1 },        in: { void_crystal: 1, quantum_shroom: 2, star_flower: 1 }, reqTech: 'cyber_xianxia', desc: '高维灵能灵液，一口暴回 650 灵气并 +520 修为！' },
  { id: 'craft_seed_peach',        name: '育种·蟠桃仙种',   cat: 'seed',  out: { seed_peach: 3 },        in: { peach_fruit: 1, spirit_stone: 1 }, desc: '从仙桃果中提取灵核培育 3 颗蟠桃仙种。' },
  { id: 'craft_seed_starflower',   name: '育种·星辰花种',   cat: 'seed',  out: { seed_starflower: 3 },   in: { star_flower: 1, spirit_stone: 2 }, desc: '留取星辰灵花灵籽，培育 3 份星辰花种。' },
  { id: 'craft_seed_quantumshroom',name: '育种·量子菌孢',   cat: 'seed',  out: { seed_quantumshroom: 3 },in: { quantum_shroom: 1, battery: 1 }, desc: '灵能催发 3 份高能量子菌孢，实现无限扩种！' },
  { id: 'cook_dragon_koi_feast',   name: '御膳·锦鲤跃龙羹',   cat: 'food',   out: { quantum_stew: 2 },             in: { dragon_koi: 1, rice: 2 }, desc: '以钓鱼罕见灵珍【锦鲤灵龙】文火秘烹，直接成菜 2 份顶级国宴【量子灵菌仙羹】！' },
  { id: 'study_void_pearl',        name: '参悟沧海灵珠',       cat: 'tech',   out: { science: 120, spirit_stone: 6 }, in: { void_pearl: 1 }, desc: '灵识解析深水秘宝【沧海灵珠】，顿悟 +120 悟道科研并凝出 6 块纯化灵石！' },
  { id: 'craft_overclock_battery', name: '阵芯量产·超频电池组', cat: 'tech',   out: { battery: 8, chip: 2 },         in: { realm_core: 1, copper: 4, spirit_stone: 2 }, desc: '拆解 1 枚【秘境阵芯】瞬产 8 颗聚灵电池与 2 枚符篆芯片，为【天工超频】与雷电塔源源供能！' },
  { id: 'craft_realm_scroll',      name: '阵芯凝炼·九霄神雷诀', cat: 'scroll', out: { scroll_lightning: 1, spirit_stone: 6 }, in: { realm_core: 1, iron: 4, copper: 4 }, desc: '以【秘境阵芯】凝炼高阶卷轴【九霄神雷诀】并溢散灵石，搭配灼烧极易触发雷火爆燃连招！' },
  { id: 'craft_formation_patch',   name: '装配·护山续阵匣',     cat: 'tech',   out: { formation_patch_box: 1 },      in: { iron: 4, chip: 2, spirit_stone: 4, battery: 1 }, reqTech: 'electric_qi', desc: '仿制同门巧匠的护山救急奇器：血月破阵危急时瞬修断裂灵柱并回复 45% 大阵护盾！' },
  { id: 'craft_resonance_core',    name: '凝炼·地脉共鸣阵芯',   cat: 'tech',   out: { resonance_core: 1 },           in: { iron: 4, copper: 4, spirit_stone: 3 }, reqTech: 'steam_runes', minUnlock: 'resonance_industry', desc: '将精铁锭、赤铜线与纯化灵石熔合为【共鸣阵芯】，用于筑造山腹洞府【地脉共鸣炉】！' },
  { id: 'craft_mountain_charm',    name: '绘制·山灵安魂符',     cat: 'pill',   out: { mountain_charm: 1 },           in: { wood: 4, lingzhi: 2, spirit_stone: 2 }, minUnlock: 'ecology_survey', desc: '绘制古法敬山灵符，于太古山灵苏醒或南关暗泉异动时施展【安抚/缔约】平息山河！' },
  { id: 'craft_guardian_core',     name: '灵魄化芯·双联共鸣芯', cat: 'tech',   out: { resonance_core: 2 },           in: { guardian_essence: 1, iron: 4, copper: 4 }, reqTech: 'steam_runes', minUnlock: 'guardian_encounter', desc: '以【太古山灵精魄】为引一次凝成 2 枚【共鸣阵芯】，大幅加速山腹灵工洞府扩建！' },

  // === v3.0 医道创伤专药配方 ===
  { id: 'craft_hemostatic_bandage',name: '编织·止血灵绷',       cat: 'med',    out: { hemostatic_bandage: 2 },       in: { wood: 2, lingzhi: 1 }, minUnlock: 'anatomy_med', desc: '以灵木纤维浸渍九叶灵芝汁液，一次制得 2 份止血灵绷，专治流血创伤。' },
  { id: 'craft_antiseptic_elixir', name: '炼制·消毒解毒丹',     cat: 'med',    out: { antiseptic_elixir: 2 },        in: { lingzhi: 1, icelotus: 1, spirit_stone: 1 }, minUnlock: 'anatomy_med', desc: '炼制 2 枚消毒解毒丹，根除废墟尸毒与伤口化脓感染。' },
  { id: 'craft_bone_splint',       name: '打造·接骨夹板',       cat: 'med',    out: { bone_splint: 2 },              in: { wood: 6, iron: 2, scrap: 2 }, minUnlock: 'anatomy_med', desc: '以坚木与精铁扣打造 2 副接骨夹板，迅速正骨治愈肢体骨折。' },
  { id: 'craft_meridian_salve',    name: '熬制·温脉灵膏',       cat: 'med',    out: { meridian_salve: 2 },           in: { lingzhi: 1, coal: 2, spirit_stone: 2 }, minUnlock: 'anatomy_med', desc: '文火熬制 2 罐温脉灵膏，兼治寒冬冻伤与丹田灵脉灼伤！' },

  // === v3.0 零件精密加工配方（也可直接拆解废墟与坠骸获取） ===
  { id: 'craft_copper_wire',       name: '拉丝·精密铜线',       cat: 'tech',   out: { copper_wire: 2 },              in: { copper: 2 }, minUnlock: 'scavenge_mod', desc: '将赤铜线进一步拉丝绝缘为 2 卷精密铜线。' },
  { id: 'craft_steel_bearing',     name: '车削·玄铁轴承',       cat: 'tech',   out: { steel_bearing: 2 },            in: { iron: 2, scrap: 1 }, minUnlock: 'scavenge_mod', desc: '精车玄铁滚珠，产出 2 套玄铁轴承。' },
  { id: 'craft_circuit_board',     name: '蚀刻·旧世电路板',     cat: 'tech',   out: { circuit_board: 2 },            in: { copper_wire: 2, scrap: 2, spirit_stone: 1 }, minUnlock: 'scavenge_mod', desc: '以精密铜线与废墟基板复刻 2 块控制电路板。' },
  { id: 'craft_servo_motor',       name: '装配·伺服灵驱电机',   cat: 'tech',   out: { servo_motor: 1 },              in: { steel_bearing: 2, copper_wire: 2, iron: 1 }, reqTech: 'steam_runes', minUnlock: 'scavenge_mod', desc: '装配高扭矩伺服灵驱电机，供义体与战车使用。' },
  { id: 'craft_power_cell',        name: '灌装·高容蓄电池',     cat: 'tech',   out: { power_cell: 1 },               in: { copper_wire: 2, spirit_stone: 1, scrap: 1 }, reqTech: 'steam_runes', minUnlock: 'scavenge_mod', desc: '灌装灵能电解质制成高容蓄电池。' },
  { id: 'craft_vein_microchip',    name: '光刻·灵脉微晶芯片',   cat: 'tech',   out: { vein_microchip: 1 },           in: { circuit_board: 2, spirit_stone: 2, copper_wire: 1 }, reqTech: 'electric_qi', minUnlock: 'scavenge_mod', desc: '在电路板上光刻灵脉阵纹，制得高阶灵脉微晶芯片。' },

  // === v3.0 8 项赛博灵枢义体芯片配方 ===
  { id: 'craft_bionic_night_eye',       name: '制芯·夜视灵瞳芯片',   cat: 'tech', out: { bionic_night_eye: 1 },       in: { vein_microchip: 1, circuit_board: 2, spirit_stone: 2 }, reqTech: 'electric_qi', minUnlock: 'anatomy_med', desc: '锻制头部夜视灵瞳义体芯片，点亮黑夜与地宫全视野。' },
  { id: 'craft_bionic_exo_tendon',      name: '制芯·外骨骼肌腱芯片', cat: 'tech', out: { bionic_exo_tendon: 1 },      in: { servo_motor: 2, steel_bearing: 2, alloy_plate: 1 }, reqTech: 'electric_qi', minUnlock: 'anatomy_med', desc: '锻制下肢外骨骼肌腱芯片，极速奔袭与承重双增。' },
  { id: 'craft_bionic_em_shield',       name: '制芯·电磁偏转盾芯片', cat: 'tech', out: { bionic_em_shield: 1 },       in: { vein_microchip: 1, power_cell: 2, alloy_plate: 1 }, reqTech: 'electric_qi', minUnlock: 'anatomy_med', desc: '锻制躯干电磁偏转盾芯片，开启力场偏折远程箭弹。' },
  { id: 'craft_bionic_stealth_dampener',name: '制芯·潜行消音器芯片', cat: 'tech', out: { bionic_stealth_dampener: 1 },in: { circuit_board: 2, servo_motor: 1, vein_microchip: 1, copper_wire: 2 }, reqTech: 'electric_qi', minUnlock: 'anatomy_med', desc: '锻制下肢潜行消音芯片，令潜行声波半径大幅衰减。' },
  { id: 'craft_bionic_neural_overclock',name: '制芯·神经超频芯片',   cat: 'tech', out: { bionic_neural_overclock: 1 },in: { vein_microchip: 2, power_cell: 2, spirit_stone: 2 }, reqTech: 'electric_qi', minUnlock: 'anatomy_med', desc: '锻制头部神经超频芯片，开启后攻速 +25%、暴击 +10%。' },
  { id: 'craft_bionic_dantian_cell',    name: '制芯·丹田微型核电池', cat: 'tech', out: { bionic_dantian_cell: 1 },    in: { power_cell: 3, vein_microchip: 1, resonance_core: 1 }, reqTech: 'cyber_xianxia', minUnlock: 'anatomy_med', desc: '锻制丹田微型核电池，源源供能所有义体并持续回灵！' },
  { id: 'craft_bionic_nano_hemostat',   name: '制芯·纳米止血腺芯片', cat: 'tech', out: { bionic_nano_hemostat: 1 },   in: { vein_microchip: 1, hemostatic_bandage: 2, antiseptic_elixir: 2 }, reqTech: 'electric_qi', minUnlock: 'anatomy_med', desc: '锻制躯干纳米止血腺芯片，自动止血并修复躯干完好度。' },
  { id: 'craft_bionic_portable_furnace',name: '制芯·便携灵能熔炉芯片',cat:'tech', out: { bionic_portable_furnace: 1 },in: { resonance_core: 1, servo_motor: 1, power_cell: 1 }, reqTech: 'electric_qi', minUnlock: 'anatomy_med', desc: '锻制双臂便携灵能熔炉芯片，恒温抗冻伤兼助随身炼矿。' },

  // === v3.0 5 种武器与法宝改装配件配方 ===
  { id: 'craft_mod_silencer',      name: '改装件·符文消音器',   cat: 'combat', out: { mod_silencer: 1 },             in: { iron: 4, scrap: 3, copper_wire: 2 }, reqTech: 'steam_runes', minUnlock: 'scavenge_mod', desc: '组装符文消音器，大幅压低枪械声波半径。' },
  { id: 'craft_mod_ext_mag',       name: '改装件·扩容灵能弹匣', cat: 'combat', out: { mod_ext_mag: 1 },              in: { iron: 4, steel_bearing: 2, scrap: 2 }, reqTech: 'steam_runes', minUnlock: 'scavenge_mod', desc: '打造扩容弹匣，显著提升远程武备连射续航。' },
  { id: 'craft_mod_accel_barrel',  name: '改装件·灵能加速管',   cat: 'combat', out: { mod_accel_barrel: 1 },         in: { copper: 4, circuit_board: 2, spirit_stone: 2 }, reqTech: 'electric_qi', minUnlock: 'scavenge_mod', desc: '绕制符文加速线圈，令弹速 +30%、威力 +8%。' },
  { id: 'craft_mod_rune_scope',    name: '改装件·符文灵目瞄具', cat: 'combat', out: { mod_rune_scope: 1 },           in: { circuit_board: 2, vein_microchip: 1, spirit_stone: 1 }, reqTech: 'electric_qi', minUnlock: 'scavenge_mod', desc: '校准符文瞄准镜，暴击率直接 +18%。' },
  { id: 'craft_mod_qi_tassel',     name: '改装件·聚灵剑穗',     cat: 'combat', out: { mod_qi_tassel: 1 },            in: { spirit_stone: 3, lingzhi: 1, copper_wire: 2 }, reqTech: 'steam_runes', minUnlock: 'scavenge_mod', desc: '编结聚灵法穗，武器与飞剑命中自动回灵 +4！' },

  // === v3.0 10 种陆行战车 / 运载火箭 / 巡天母舰组件配方 ===
  { id: 'craft_veh_chassis',       name: '铸造·战车玄铁车架',     cat: 'tech', out: { veh_chassis: 1 },              in: { iron: 5, steel_bearing: 2, wood: 4 }, reqTech: 'steam_runes', minUnlock: 'ground_vehicle', desc: '焊接战车承重格架与轮毂组件，扩建陆行灵能战车。' },
  { id: 'craft_veh_engine',        name: '总装·灵石驱动引擎',     cat: 'tech', out: { veh_engine: 1 },               in: { servo_motor: 2, power_cell: 1, iron: 4 }, reqTech: 'steam_runes', minUnlock: 'ground_vehicle', desc: '总装高扭矩灵石引擎，赋予战车疾驰与碾压动能。' },
  { id: 'craft_veh_armor',         name: '锻压·重装灵能装甲板',   cat: 'tech', out: { veh_armor: 1 },                in: { iron: 6, alloy_plate: 1 }, reqTech: 'steam_runes', minUnlock: 'ground_vehicle', desc: '锻压复合装甲与前撞角探照灯套件，巩固战车防线。' },
  { id: 'craft_veh_turret',        name: '组装·车载自动灵炮塔',   cat: 'tech', out: { veh_turret: 1 },               in: { servo_motor: 2, circuit_board: 2, war_gear: 2, iron: 3 }, reqTech: 'electric_qi', minUnlock: 'ground_vehicle', desc: '组装全向自动火控车载灵炮塔，边开边打横扫荒野！' },
  { id: 'craft_veh_cargo',         name: '打造·大容量储物工坊舱', cat: 'tech', out: { veh_cargo: 1 },                in: { iron: 5, wood: 8, steel_bearing: 2, scrap: 2 }, reqTech: 'steam_runes', minUnlock: 'ground_vehicle', desc: '打造移动货箱与随车维修工坊，远征采矿零负担。' },
  { id: 'craft_rocket_module',     name: '总装·破穹运载火箭模块', cat: 'tech', out: { rocket_module: 1 },            in: { alloy_plate: 3, power_cell: 2, servo_motor: 2, spirit_stone: 4 }, reqTech: 'electric_qi', minUnlock: 'megastructures', desc: '总装重型运载火箭推进与载荷段，装填火箭发射井送建材入轨！' },
  { id: 'craft_ship_hull',         name: '铸舰·母舰龙骨舰桥舱',   cat: 'tech', out: { ship_hull: 1 },                in: { alloy_plate: 4, vein_microchip: 2, mech_core: 1 }, reqTech: 'cyber_xianxia', minUnlock: 'orbital_ship', desc: '铸造巡天母舰主龙骨与指挥舰桥舱，装填火箭送入轨道船坞！' },
  { id: 'craft_warp_engine',       name: '铸舰·曲率引擎聚变堆',   cat: 'tech', out: { warp_engine: 1 },              in: { mech_core: 2, void_crystal: 1, power_cell: 3 }, reqTech: 'cyber_xianxia', minUnlock: 'orbital_ship', desc: '制造曲率跃迁引擎与聚变堆，赋予母舰跨星域跃迁伟力！' },
  { id: 'craft_orbital_lance',     name: '铸舰·轨道光矛护盾舱',   cat: 'tech', out: { orbital_lance: 1 },            in: { shield_core: 2, void_crystal: 1, vein_microchip: 2 }, reqTech: 'cyber_xianxia', minUnlock: 'orbital_ship', desc: '制造船首轨道光矛与星穹护盾舱，威慑诸天并悬停支援大陆！' },
  { id: 'craft_bio_dome',          name: '铸舰·生态修炼空投舱',   cat: 'tech', out: { bio_dome: 1 },                 in: { alloy_plate: 3, resonance_core: 1, spirit_stone: 6 }, reqTech: 'cyber_xianxia', minUnlock: 'orbital_ship', desc: '制造母舰生态灵田、弟子修炼与空投登陆舱，让活体门人随舰征战星海！' },
  // === v3.7.0 山海田园灵肥、太古化石复育、12 道仙膳与工坊手工配方 ===
  ...PASTORAL_RECIPES,
  // === v3.8.0 屠宰、牧草、骨粉与首领召唤配方 ===
  ...RANCH_RECIPES,
  ...FORTRESS_RECIPES,
];

// 同一清单用于批次来源校验与存档服务。屠宰产出属于 RANCH_RECIPES，伙房专菜另列。
export const ECONOMY_CRAFTED_ITEMS = Object.freeze([...new Set([
  ...RECIPES.flatMap(recipe => Object.keys(recipe.out || {})),
  ...Object.keys(KITCHEN_ITEMS),
])].filter(id => Object.hasOwn(ITEMS, id) && ITEMS[id].cat !== 'currency').sort());

// 建造与天工自动化设施目录
// 设施元数据与其余建筑在同层加载。星港逻辑只负责注册行为与交易。
export const SURFACE_AEROSPACE_BUILDINGS = Object.freeze({
  surface_shipyard: {
    id: 'surface_shipyard',
    name: '星舰建造干船坞',
    cat: 'factory',
    icon: '坞',
    solid: true,
    isMachine: true,
    sizeW: 3,
    sizeH: 3,
    hp: 960,
    light: 180,
    powerUse: 24,
    reqTech: 'steam_runes',
    cost: { iron: 28, copper: 18, stone: 30, wood: 20 },
    desc: '【3×3 地表航天船坞】带龙门吊架的巨型露天星舰船坞！将基地冶炼的精铁、芯片与电池直接组装成实体星际战舰，地图上实时可见船坞内停泊的星舰舰体（按 [F] 打开星舰总装与星港航行台）。',
  },
  orbital_elevator_base: {
    id: 'orbital_elevator_base',
    name: '天梯星港基座',
    cat: 'factory',
    icon: '梯',
    solid: true,
    isMachine: true,
    sizeW: 3,
    sizeH: 3,
    hp: 1250,
    light: 240,
    powerUse: 35,
    reqTech: 'electric_qi',
    cost: { iron: 42, copper: 26, chip: 8, spirit_stone: 24 },
    desc: '【3×3 天地贯通巨构】天梯为轨道施工运送物资，建港及扩建所需材料与灵币减免约 25%。轨道船台另有节材配方。',
  },
  planetary_dyson_relay: {
    id: 'planetary_dyson_relay',
    name: '行星戴森受能巨阵',
    cat: 'wonder',
    icon: '冕',
    solid: true,
    sizeW: 3,
    sizeH: 3,
    hp: 1600,
    light: 320,
    powerGen: 165,
    reqTech: 'cyber_xianxia',
    cost: { iron: 55, copper: 32, chip: 14, spirit_stone: 36, battery: 6 },
    desc: '【3×3 行星级地表巨构】在地表直观可见的行星级天穹聚能接收环！直供 +165kW 清洁电力，并与太空戴森环产生天地可视光柱共鸣，为全宗与旗舰附加行星级护盾增幅！',
  },
});

export const BUILDINGS = {
  // === 生存与宗门建筑 ===
  campfire: {
    id: 'campfire', name: '聚灵篝火', cat: 'survival', icon: '火', solid: false, light: 230, isBedroomFurn: true,
    hp: 100, cost: { wood: 8, stone: 4 }, desc: '黑夜驱散影魔与心魔、提供温暖并缓慢回复气血。',
  },
  spirit_lamp: {
    id: 'spirit_lamp', name: '霓虹聚灵灯', cat: 'survival', icon: '灯', solid: false, light: 320, powerUse: 4, isBedroomFurn: true,
    hp: 120, cost: { iron: 4, spirit_stone: 2 }, reqTech: 'steam_runes', desc: '大范围明亮照明，接入电网后永不熄灭，置于围墙室内可构筑【弟子厢房】。',
  },
  bed_house: {
    id: 'bed_house', name: '青瓦弟子居', cat: 'colony', icon: '居', solid: true, light: 90, isBedroomFurn: true,
    hp: 260, cost: { wood: 16, stone: 12 }, popCap: 3, desc: '提供3名门人居所，大幅提升殖民地心情与恢复。',
  },
  sect_palace: {
    id: 'sect_palace', name: '太初宗门大殿', cat: 'colony', icon: '殿', solid: true, unique: true, light: 240,
    sizeW: 3, sizeH: 3, hp: 900, popCap: 4, cost: { wood: 28, stone: 24, iron: 8 },
    desc: '3×3 宗门核心主殿！亲手建成后靠近殿前宝座按 F 登座，即可开启【宗门统筹规划模式】，划定蓝图令门人自动施工！',
  },
  alchemy_stove: {
    id: 'alchemy_stove', name: '太极炼丹灶', cat: 'colony', icon: '丹', solid: true, light: 110, isWorkshopStation: true,
    hp: 220, cost: { stone: 14, iron: 6, spirit_stone: 2 }, desc: '可手动炼丹或下达宗门工单。门人每炉取仓中九叶灵芝、纯化灵石各 2 份，炼成 2 颗聚气丹。置于室内可构成丹室。',
  },
  alchemy_hall: {
    id: 'alchemy_hall', name: '天工丹坊', cat: 'colony', icon: '丹', solid: true, light: 165, isWorkshopStation: true,
    sizeW: 2, sizeH: 2, hp: 480, cost: { stone: 24, iron: 14, spirit_stone: 6, wood: 16 },
    desc: '2×2 多格宗门大丹坊！聚炉炼丹与产药效率大幅提升，并可作为封闭【天工工坊/丹室】核心设施。',
  },
  beast_pen: {
    id: 'beast_pen', name: '灵兽牧棚', cat: 'colony', icon: '牧', solid: true, light: 110, isPastureStation: true,
    sizeW: 3, sizeH: 2, hp: 440, cost: { wood: 28, stone: 14, rice: 6 },
    desc: '3×2 多格灵兽牧棚！庇护已驯灵兽避雨回血并安抚周边灵兽，配合围栏与食槽大幅加快驯兽进度。',
  },
  spirit_arena: {
    id: 'spirit_arena', name: '演武聚灵坛', cat: 'colony', icon: '阵', solid: false, light: 220,
    sizeW: 3, sizeH: 3, hp: 680, cost: { stone: 36, iron: 18, spirit_stone: 12, wood: 16 },
    desc: '3×3 多格演武聚灵坛！掌门与战兵步入坛上打坐修炼与演武切磋，大幅加速修为与实战历练。',
  },
  array_pillar: {
    id: 'array_pillar', name: '聚灵阵柱', cat: 'colony', icon: '柱', solid: true, light: 150, isArrayPillar: true,
    sizeW: 1, sizeH: 1, hp: 220, cost: { stone: 10, spirit_stone: 3, wood: 6 },
    desc: '1×1 自由结阵阵柱！在任意 3×3~5×5 正方形四个顶点立起 4 根，即可自动激活【四角聚灵大阵】（阵内打坐修炼速度 2×）！',
  },
  wood_fence: {
    id: 'wood_fence', name: '灵木围栏', cat: 'farming', icon: '栏', solid: true, isFence: true,
    sizeW: 1, sizeH: 1, hp: 160, cost: { wood: 3 },
    desc: '1×1 灵木围栏！自由围合圈地并与【灵兽食槽】组合，即可自动建成【灵兽牧场】（驯兽效率 +50%）！',
  },
  feeding_trough: {
    id: 'feeding_trough', name: '灵兽食槽', cat: 'farming', icon: '槽', solid: false, isTrough: true, isPastureStation: true,
    sizeW: 1, sizeH: 1, hp: 140, cost: { wood: 8, stone: 4 },
    desc: '1×1 牧场核心件！置于灵木围栏或墙体围成的封闭区域内，自动激活【灵兽牧场】（驯兽效率 +50%，灵兽安心栖息）！',
  },
  research_bench: {
    id: 'research_bench', name: '太初研习台', cat: 'colony', icon: '研', solid: true, isResearchBench: true, researchTier: 1,
    sizeW: 1, sizeH: 1, hp: 200, cost: { wood: 16, stone: 10 },
    desc: '一阶基础研究台（免通电）！在【演化树 K】选定第一至二纪课题后，可由门人入驻或掌门按 [F] 亲自潜心研习解锁科技！',
  },
  academy: {
    id: 'academy', name: '天工悟道书院', cat: 'colony', icon: '书', solid: true, light: 120, powerUse: 5, isResearchBench: true, researchTier: 2,
    hp: 280, cost: { wood: 20, stone: 16, spirit_stone: 4 }, scienceRate: 2.2,
    desc: '二阶进阶书院研究台！支持研习第一至四纪（含天工蒸汽与灵能电气）科技，通电后门人及掌门研习效率提升至 1.55 倍！',
  },
  hi_tech_research_bench: {
    id: 'hi_tech_research_bench', name: '星枢精密研究台', cat: 'factory', icon: '枢', solid: true, light: 140, powerUse: 18, isResearchBench: true, researchTier: 3,
    sizeW: 1, sizeH: 1, hp: 340, reqTech: 'electric_qi', cost: { iron: 16, copper: 12, chip: 4, spirit_stone: 8 },
    desc: '三阶灵电精密研究台！接入电网后可研习全部六纪（含赛博修仙与星海量子大道）终极科技，研习速率高达 2.25 倍！',
  },
  sprinkler: {
    id: 'sprinkler', name: '青玉洒水器', cat: 'farming', icon: '水', solid: false, isSprinkler: true, waterRadius: 1,
    sizeW: 1, sizeH: 1, hp: 140, cost: { iron: 6, copper: 4, spirit_stone: 2 }, reqTech: 'agriculture',
    desc: '1×1 自动灌溉设施！每晨自动润泽周围 3×3 灵田免去手浇；接入灵能电网后更可扩大范围并注入聚灵滋养！',
  },
  shipping_bin: {
    id: 'shipping_bin', name: '宗门出货箱', cat: 'farming', icon: '箱', solid: true, isShippingBin: true,
    sizeW: 1, sizeH: 1, hp: 220, cost: { wood: 14, iron: 4 },
    desc: '1×1 宗门出货箱！投入自产灵稻、灵芝、青云灵酒与金纹干芝，每日午夜自动结算灵石币并按银/金星品质享溢价！',
  },
  spirit_sluice: {
    id: 'spirit_sluice', name: '灵泉水闸', cat: 'farming', icon: '闸', solid: true, isSluice: true,
    sizeW: 1, sizeH: 1, hp: 200, cost: { wood: 10, stone: 8, iron: 4 },
    desc: '1×1 灵泉水闸！按 F 手动拨闸引流灌溉整行灵田，或关闸排干水分培育金星上品九叶灵芝！',
  },
  ferment_barrel: {
    id: 'ferment_barrel', name: '旧式仙酿木桶', legacyOnly: true, cat: 'farming', icon: '桶', solid: true, isArtisanStation: true, isWorkshopStation: true,
    sizeW: 1, sizeH: 1, hp: 180, cost: { wood: 16, iron: 4, stone: 4 },
    desc: '旧产线保留。接仓后自动消耗两份灵稻或一份仙桃果，不接受手投。新建请用酿酒桶。',
  },
  drying_rack: {
    id: 'drying_rack', name: '烘干架', cat: 'farming', icon: '架', solid: true, isArtisanStation: true, isWorkshopStation: true,
    sizeW: 1, sizeH: 1, hp: 160, cost: { wood: 14, stone: 4 },
    desc: '1×1 灵植风干架！将鲜九叶灵芝或灵草自然风干为高价【金纹干芝】，产值提升 2.5 倍！',
  },
  mine_shaft: {
    id: 'mine_shaft', name: '地脉矿井入口', cat: 'survival', icon: '井', solid: false,
    hp: 320, cost: { wood: 18, stone: 18, iron: 6 }, desc: '按 F 可潜入地下矿洞层开采稀有灵矿与探索古墓地宫！',
  },
  stone_floor: {
    id: 'stone_floor', name: '青石神行砖', cat: 'survival', icon: '砖', solid: false, speedMult: 1.22,
    hp: 120, cost: { stone: 2 }, desc: '平整古风神行地砖，铺设于宗门通道后行走其上移动速度 +22%！',
  },
  tomb_chest: {
    id: 'tomb_chest', name: '上古地宫金箱', cat: 'survival', icon: '箱', solid: false, hostileOnly: true,
    hp: 400, cost: {}, desc: '封印于地下古墓密室中的稀世宝箱，开启可获功法卷轴、玄晶龙鳞与虚空结晶！',
  },
  med_bed: {
    id: 'med_bed', name: '灵疗玉床', cat: 'colony', icon: '床', solid: false, light: 70, isBedroomFurn: true,
    hp: 200, cost: { wood: 10, stone: 8, lingzhi: 2, spirit_stone: 2 }, desc: '自动消耗仓中一卷绷带，接回 24 格内重伤门人。一床一人，静养 9 秒。轻伤者可来调息祛毒。',
  },
  training_dummy: {
    id: 'training_dummy', name: '玄铁演武桩', cat: 'colony', icon: '桩', solid: true,
    hp: 260, cost: { wood: 12, iron: 6 }, desc: '空闲战兵会自动前来演武切磋，持续积累经验提升实战等级与攻防！',
  },
  memorial_stele: {
    id: 'memorial_stele', name: '英烈功德碑', cat: 'colony', icon: '石', solid: true, light: 150,
    hp: 420, cost: { stone: 20, spirit_stone: 4, wood: 8 }, minUnlock: 'sect_traditions',
    desc: '铭刻守关功勋与故人遗愿的古韵石碑！常燃暖灯祭火安抚全宗道心，并加速凝聚宗门传世传统！',
  },
  // === 城防与抗尸工事 ===
  wood_wall: {
    id: 'wood_wall', name: '松梁木墙', cat: 'basic', icon: '墙', solid: true, isWall: true,
    hp: 115, cost: { wood: 2 }, desc: '木柱夹板，围出至少两格见方的内室。留一扇通向屋外的门，再安置床、酒桶或炉灶。',
  },
  wood_door: {
    id: 'wood_door', name: '格栅木门', cat: 'basic', icon: '门', solid: false, isDoor: true, blocksHostileOnly: true,
    hp: 90, cost: { wood: 4, iron: 1 }, desc: '门人可穿行，敌人会撞门。门内外各留一格通道，房间才会封顶。',
  },
  brick_wall: {
    id: 'brick_wall', name: '青砖阵法墙', cat: 'defense', icon: '墙', solid: true, isWall: true,
    hp: 340, cost: { stone: 5 }, desc: '坚固城墙，阻挡魔尸与敌军冲锋；与自动灵阵门围合室内空间可自由成房（厢房/工坊/大库）！',
  },
  auto_door: {
    id: 'auto_door', name: '自动灵阵门', cat: 'defense', icon: '门', solid: false, blocksHostileOnly: true, isDoor: true,
    hp: 360, cost: { iron: 6, spirit_stone: 2, stone: 4 }, desc: '认主灵阵城门：掌门、门人与灵兽自由穿行，魔尸与敌军将被牢牢阻挡，可作为围墙房间出入口！',
  },
  spike_trap: {
    id: 'spike_trap', name: '八卦铁刺阵', cat: 'defense', icon: '刺', solid: false,
    hp: 160, cost: { wood: 4, iron: 3 }, desc: '踩踏的魔尸与敌军会持续受创并减速。',
  },
  arrow_turret: {
    id: 'arrow_turret', name: '连弩符篆塔', cat: 'defense', icon: '弩', solid: true, light: 90,
    hp: 260, range: 240, dmg: 22, fireRate: 0.9, cost: { wood: 14, iron: 8, spirit_stone: 2 }, desc: '自动发射木矢。按 F 装入最多 12 发灵能弹药，或用符带接装配机。灼矢贯穿两敌，点燃后可引连锁雷击。',
  },
  tesla_turret: {
    id: 'tesla_turret', name: '九霄雷电炮塔', cat: 'defense', icon: '雷', solid: true, light: 160, powerUse: 18,
    hp: 380, range: 320, dmg: 52, fireRate: 0.75, cost: { iron: 16, copper: 12, chip: 4, spirit_stone: 6 }, reqTech: 'electric_qi', desc: '释放连锁落雷。建在聚变炉四格内可接通工业力场，每处需电网富余24kW。',
  },
  spirit_pillar: {
    id: 'spirit_pillar', name: '护山阵基灵柱', cat: 'defense', icon: '阵', solid: true, light: 180, powerUse: 4,
    hp: 460, cost: { stone: 16, iron: 8, spirit_stone: 4, chip: 2 }, reqTech: 'electric_qi',
    desc: '围绕【太初宗门大殿】布设闭合环路（相邻灵柱间距≤14格）：4根起「四正护山小阵」，8根成「八方八卦护山大阵」，联动电网张开实体护盾穹顶！',
  },
  pass_gatehouse: {
    id: 'pass_gatehouse', name: '镇山关楼', cat: 'defense', icon: '楼', solid: true, light: 220, powerUse: 8,
    hp: 780, range: 280, dmg: 30, fireRate: 0.85,
    cost: { stone: 22, wood: 14, iron: 10, spirit_stone: 2 }, minUnlock: 'pass_gatehouse',
    desc: '依托四大关隘修筑的重型镇关楼台！可任命关将驻守，接入电网后张开关口局部能量护盾，并与护山大阵共鸣联防！',
  },
  warning_bell: {
    id: 'warning_bell', name: '警世灵钟', cat: 'defense', icon: '钟', solid: true, light: 140,
    hp: 340,
    cost: { copper: 10, wood: 12, stone: 8, spirit_stone: 2 }, minUnlock: 'pass_gatehouse',
    desc: '悬于关隘与山门的青铜灵钟亭！敌军临关前提前鸣钟预警并提振守军士气，亦可鸣钟安抚太古守护山灵！',
  },
  fortress_gate: {
    id: 'fortress_gate', name: '朱漆包铁城门', cat: 'defense', icon: '门', solid: true,
    hp: 520, hostileOnly: true, desc: '封闭要塞重门，必须击破方可入城。',
  },
  enemy_barracks: {
    id: 'enemy_barracks', name: '敌方军营', cat: 'defense', icon: '营', solid: true,
    hp: 380, hostileOnly: true, desc: '持续向战场派遣敌军增援，须优先摧毁！',
  },
  // === 天工自动化产线 ===
  belt: {
    id: 'belt', name: '符能传送带', cat: 'factory', icon: '带', solid: false, isBelt: true,
    hp: 80, cost: { iron: 1, wood: 1 }, desc: '按 T 旋转方向！实体物品会在传送带上实时流动运输。',
  },
  splitter: {
    id: 'splitter', name: '双向灵能分流器', cat: 'factory', icon: '分', solid: false, isMachine: true,
    hp: 140, cost: { iron: 4, copper: 2, wood: 2 }, reqTech: 'steam_runes', desc: '按 T 调主方向！自动将送入的物资交替分流至左右与前方多条传送带产线！',
  },
  drone_hub: {
    id: 'drone_hub', name: '灵能物流无人机港', cat: 'factory', icon: '机', solid: true, isMachine: true, powerUse: 22, light: 120,
    hp: 320, cost: { alloy_plate: 3, chip: 4, battery: 3 }, reqTech: 'electric_qi', desc: '派出两架灵机运送产线成品和田间收成。回收 15 格内落地 5 秒的物资，每趟至多 18 件，停电停航。',
  },
  drill: {
    id: 'drill', name: '自动灵脉钻机', cat: 'factory', icon: '钻', solid: true, isMachine: true, powerUse: 10, noise: 12,
    hp: 220, cost: { iron: 8, copper: 4, stone: 6 }, reqTech: 'steam_runes', desc: '架设于山腹岩地、紧贴山体矿脉旁或地宫矿脉上！自动开采邻脉【玄铁/赤铜/灵炭/原灵】并输出至前方传送带（按T调出口）。',
  },
  furnace: {
    id: 'furnace', name: '自动符篆熔炉', cat: 'factory', icon: '炉', solid: true, isMachine: true, isWorkshopStation: true, powerUse: 12, light: 120, noise: 8,
    hp: 240, cost: { stone: 12, iron: 8 }, reqTech: 'steam_runes', desc: '自动接收传送带原矿，冶炼为精铁/赤铜/纯灵石并输出；置于封闭工坊内生产提速 +30%！',
  },
  resonance_furnace: {
    id: 'resonance_furnace', name: '地脉共鸣炉', cat: 'factory', icon: '炉', solid: true, isMachine: true, isWorkshopStation: true, powerUse: 16, light: 190, noise: 6,
    hp: 340, cost: { stone: 18, iron: 12, copper: 8, resonance_core: 1 }, reqTech: 'steam_runes', minUnlock: 'resonance_industry',
    desc: '山腹洞府专属高阶工业炉！借山顶覆岩与晶脉共鸣高速冶炼精材并产出灵能，支持【静默降扰 / 超频 +45%】双态切换！',
  },
  assembler: {
    id: 'assembler', name: '天工自动装配机', cat: 'factory', icon: '厂', solid: true, isMachine: true, isWorkshopStation: true, powerUse: 20, noise: 14,
    hp: 280, cost: { iron: 14, copper: 10, scrap: 6 }, reqTech: 'electric_qi', desc: '自动将原料/精炼材料加工为【弹药/符篆芯片/聚灵电池】；置于封闭工坊内生产提速 +30%！',
  },
  storage_chest: {
    id: 'storage_chest', name: '原木储物箱', cat: 'basic', icon: '箱', solid: true, isStorageHall: true,
    hp: 160, cost: { wood: 10, stone: 4 },
    desc: '开局即可建造的坚固杉木储物箱，提供 +340 件宗门仓储容量！支持一键归仓与门人搬运入库。',
  },
  collector: {
    id: 'collector', name: '吸灵储物枢纽', cat: 'factory', icon: '箱', solid: true, isMachine: true, isStorageHall: true,
    hp: 220, cost: { wood: 10, iron: 6 }, desc: '将传送带送达的任意物资自动收入宗门仓库（+500 仓储容量）！',
  },
  grand_warehouse: {
    id: 'grand_warehouse', name: '宗门巨仓', cat: 'factory', icon: '仓', solid: true, isMachine: true, isStorageHall: true, light: 110,
    sizeW: 2, sizeH: 2, hp: 520, cost: { wood: 28, stone: 20, iron: 14 },
    desc: '2×2 多格宗门巨仓！可承接四向传送带自动入库物资，置于封闭围墙室内自动组成【宗门大库】！',
  },
  armory: {
    id: 'armory', name: '宗门军械库', cat: 'defense', icon: '库', uiIcon: 'armory', solid: true, isMachine: true, isArmory: true, isStorageHall: true, light: 120,
    sizeW: 2, sizeH: 2, hp: 560, reqTech: 'steam_runes', cost: { wood: 24, stone: 28, iron: 18, copper: 8 },
    acceptsItems: ['army_armor', 'army_rifle', 'siege_ram_crate', 'siege_cannon_crate', 'ammo', 'war_gear', 'siege_kit'],
    desc: '2×2 多格宗门军械库！自动承接传送带、物流无人机与相邻装配机送来的制式玄铁甲、灵能步枪、弹药与破城器械箱，供军团统一领用装备与部署攻城冲车和火炮。',
  },
  wind_gen: {
    id: 'wind_gen', name: '风雷符车电桩', cat: 'factory', icon: '旋', solid: true, powerGen: 28,
    hp: 180, cost: { wood: 12, iron: 6, copper: 6 }, reqTech: 'steam_runes', desc: '利用山风与符篆发电 (+28kW)，零燃料消耗。',
  },
  solar_bagua: {
    id: 'solar_bagua', name: '光伏八卦灵阵', cat: 'factory', icon: '光', solid: false, powerGen: 55,
    hp: 200, cost: { iron: 10, copper: 10, spirit_stone: 6, chip: 2 }, reqTech: 'electric_qi', desc: '白天产出充沛灵能电力 (+55kW)，无噪音不引尸潮！',
  },
  spirit_reactor: {
    id: 'spirit_reactor', name: '聚灵核聚变炉', cat: 'factory', icon: '核', solid: true, powerGen: 180, light: 220,
    hp: 450, cost: { iron: 30, chip: 10, spirit_stone: 20, mech_core: 1 }, reqTech: 'cyber_xianxia', desc: '发电180kW。四格内有雷电炮塔且防御满供，每富余24kW可张开一处五格力场，拦下从外射入、威力不超过40的非爆炸弹。',
  },
  // === 宗门传世奇观 ===
  wonder_taiji: {
    id: 'wonder_taiji', name: '奇观·太极聚灵塔', cat: 'wonder', icon: '塔', solid: true, light: 340, powerGen: 80, scienceRate: 6,
    hp: 1200, cost: { stone: 80, iron: 50, spirit_stone: 40, chip: 8 }, reqTech: 'electric_qi', unique: true,
    desc: '【世界奇观】全宗门修为+50%、电力+80kW、科研+6/s，全员道心永固！',
  },
  wonder_stargate: {
    id: 'wonder_stargate', name: '奇观·飞升星门', cat: 'wonder', icon: '门', solid: true, light: 420, powerUse: 60,
    hp: 2000, cost: { iron: 100, spirit_stone: 80, chip: 25, mech_core: 4 }, reqTech: 'star_ascension', unique: true,
    desc: '【终极奇观】建成后开启赛博修仙星海纪元，达成文明飞升胜利！',
  },
  // === v3.7.0 10 台田园工坊神器建筑（来自 js/pastoralCatalog.js） ===
  ...PASTORAL_BUILDINGS,
  // === v3.8.0 牧场与屠宰设施（来自 js/ranchCatalog.js） ===
  ...RANCH_BUILDINGS,
  ...FORTRESS_BUILDINGS,
  market_stall: { id: 'market_stall', name: '集市货摊', cat: 'colony', sizeW: 2, sizeH: 1, hp: 180, solid: true, cost: { wood: 14, stone: 4 }, desc: '聚落商贩摆设瓜果药剂与粮袋的遮阳货摊。' },
  town_gatehouse: { id: 'town_gatehouse', name: '城门楼', cat: 'defense', sizeW: 2, sizeH: 1, hp: 650, solid: false, cost: { stone: 24, wood: 10 }, desc: '聚落城池的宏阔拱门与灯笼箭楼。' },
  harbor_boat: { id: 'harbor_boat', name: '港湾帆船', cat: 'colony', sizeW: 2, sizeH: 1, hp: 220, solid: true, cost: { wood: 24 }, desc: '停泊于商港栈桥旁的远航木帆船。' },
  town_well: { id: 'town_well', name: '聚落古井', cat: 'survival', hp: 200, solid: true, cost: { stone: 10, wood: 4 }, desc: '城镇广场中心的清冽石砌古井。' },
  town_banner: { id: 'town_banner', name: '城池旌旗', cat: 'colony', hp: 100, solid: false, cost: { wood: 4 }, desc: '迎风猎猎的聚落旗帜。' },
  heater: { id: 'heater', name: '电暖器', cat: 'colony', hp: 120, solid: true, powerNeed: 10, cost: { iron: 6, copper_wire: 2 }, desc: '通电将封闭室内恒温加热至 21°C，严冬寒潮防冻必备。' },
  cooler: { id: 'cooler', name: '制冷空调', cat: 'colony', hp: 140, solid: true, powerNeed: 12, cost: { iron: 8, copper_wire: 3 }, desc: '通电强力制冷（-22°C），封闭仓库降温至 0°C 以下即成永不腐烂冷库。' },
  dining_table: { id: 'dining_table', name: '宗门餐桌', cat: 'colony', sizeW: 2, sizeH: 1, hp: 140, solid: true, cost: { wood: 14 }, desc: '置于室内即成食堂，消除「没有餐桌吃饭 -3」并加 +5 就餐心情。' },
  prison_bed: { id: 'prison_bed', name: '监牢木床', cat: 'colony', hp: 130, solid: false, cost: { wood: 10, iron: 2 }, desc: '置于封闭房间即成监牢房，用于关押俘虏并由门人监护劝降入宗。' },
  ...SURFACE_AEROSPACE_BUILDINGS,
};

// 宗门演进：六大纪元（附时代专属加成与里程碑赠礼）
export const ERAS = [
  {
    id: 0, name: '第一纪 · 太初蛮荒', reqTechs: 0, color: '#9eb0c2',
    bonus: '太初薪火：开荒庇护，灵田耕作与废墟拾荒稳步奠基',
    desc: '灵气复苏与现代废墟交织的黎明年代。执锄垦田、点燃篝火、搜刮便利店，于末世立下第一块宗门山碑。',
    cropBonus: 0, sellBonus: 0, taxBonus: 0,
    eraReward: {},
  },
  {
    id: 1, name: '第二纪 · 宗门农耕', reqTechs: 2, color: '#69db7c',
    bonus: '五谷丰登：全宗灵植生长 +8%，跨入时代获赠灵币与灵麦种',
    desc: '灵田连陌、丹灶生烟、山海异兽初通人性。宗门摆脱温饱之忧，开始在青云商路崭露头角。',
    cropBonus: 0.08, sellBonus: 0, taxBonus: 0,
    eraReward: { credits: 120, seed_cyberwheat: 3, spirit_stone: 4 },
  },
  {
    id: 2, name: '第三纪 · 天工蒸汽', reqTechs: 4, color: '#e9c46a',
    bonus: '机关初兴：九州税收 +10%，跨入时代获赠精铁、赤铜与弹药',
    desc: '蒸汽符文与玄铁冶炼碰撞出第一条自动化传送带。符篆火枪鸣响，墨家城防耸立，工业革命席卷仙途！',
    cropBonus: 0.08, sellBonus: 0.04, taxBonus: 0.10,
    eraReward: { credits: 240, iron: 12, copper: 10, ammo: 30 },
  },
  {
    id: 3, name: '第四纪 · 灵能电气', reqTechs: 7, color: '#38bdf8',
    bonus: '万灯通明：灵市售价 +8%、九州税收 +15%，获赠符篆芯片与电池',
    desc: '八卦光伏接引日光，九霄雷塔撕裂血月，微电子芯片刻录上古道纹。赛博灵能电网照亮九州长夜。',
    cropBonus: 0.10, sellBonus: 0.08, taxBonus: 0.15,
    eraReward: { credits: 360, chip: 6, battery: 6, spirit_stone: 10 },
  },
  {
    id: 4, name: '第五纪 · 赛博修仙', reqTechs: 10, color: '#c084fc',
    bonus: '天人合一：灵植 +12%、售价 +12%、税收 +25%，获赠天工机甲核',
    desc: '聚灵核聚变炉轰鸣不息，金丹护盾与外骨骼机甲融为一体，机械麒麟踏云而行。九州诸侯莫敢不从！',
    cropBonus: 0.12, sellBonus: 0.12, taxBonus: 0.25,
    eraReward: { credits: 480, mech_core: 1, spirit_stone: 16, pill_foundation: 1 },
  },
  {
    id: 5, name: '第六纪 · 飞升星海', reqTechs: 12, color: '#38f9d7',
    bonus: '星海大道：全宗终极繁荣（农耕+18%·商贸+18%·税收+40%），获赠九转金丹',
    desc: '量子诛仙剑破开虚空，飞升星门贯通星海。古华夏道统与未来星际文明在此刻合而为一，万古永存！',
    cropBonus: 0.18, sellBonus: 0.18, taxBonus: 0.40,
    eraReward: { credits: 600, mech_core: 2, pill_nine_turn: 1, spirit_stone: 30 },
  },
];

// 宗门天工科技树 (含 row 0..2 供可视化 SVG 节点图无交叉排布)
export const TECHS = [
  { id: 'agriculture',   name: '灵田水利术',   icon: '水', era: 0, row: 0, cost: 25,  reqs: [], desc: '解锁【青玉洒水器】与光伏灵麦，作物生长+15%。' },
  { id: 'metallurgy',    name: '玄铁锻造术',   icon: '锻', era: 0, row: 2, cost: 35,  reqs: [], desc: '解锁【青钢玄铁剑】与高效率采矿，门人挖矿+25%。' },
  { id: 'beast_taming',  name: '山海驭兽经',   icon: '龙', era: 1, row: 0, cost: 55,  reqs: ['agriculture'], desc: '驯服成功率+40%，灵兽战斗力与骑乘速度+25%。' },
  { id: 'alchemy_array', name: '丹鼎筑基法',   icon: '丹', era: 1, row: 1, cost: 60,  reqs: ['agriculture'], desc: '解锁【筑基灵丹】与【赤炎斩煞剑】，修为获取+20%。' },
  { id: 'steam_runes',   name: '天工蒸汽符学', icon: '机', era: 2, row: 1, cost: 90,  reqs: ['metallurgy'], desc: '解锁【自动灵脉钻机、熔炉、风雷电桩、霓虹灯、符篆枪、战术道服】。' },
  { id: 'fortification', name: '墨家守城术',   icon: '城', era: 2, row: 2, cost: 85,  reqs: ['metallurgy'], desc: '全体城墙与炮塔耐久+50%，解锁精锐城防兵种。' },
  { id: 'modern_med',    name: '赛博本草医学', icon: '药', era: 3, row: 0, cost: 130, reqs: ['alchemy_array'], desc: '尸毒抗性大幅提高，门人与主角自然回血翻倍。' },
  { id: 'electric_qi',   name: '灵能微电子学', icon: '雷', era: 3, row: 1, cost: 150, reqs: ['steam_runes', 'alchemy_array'], desc: '解锁【护山阵基灵柱、天工装配机、光伏八卦阵、九霄雷电塔、符篆芯片、灵能步枪、太极奇观】。' },
  { id: 'war_logistics', name: '九州征伐兵法', icon: '旗', era: 3, row: 2, cost: 140, reqs: ['fortification'], desc: '大地图行军速度+35%，攻城战全军伤害+30%，领地税收+30%。' },
  { id: 'mecha_beasts',  name: '机械山海工程', icon: '甲', era: 4, row: 0, cost: 220, reqs: ['electric_qi', 'beast_taming'], desc: '允许锻造并召唤传说坐骑【机甲麒麟】！' },
  { id: 'cyber_xianxia', name: '赛博修仙飞升论',icon: '星', era: 4, row: 2, cost: 240, reqs: ['electric_qi', 'war_logistics'], desc: '解锁【天工机甲核、聚灵核聚变炉、赛博仙尊机甲、御剑阵、八卦无人机】。' },
  { id: 'star_ascension',name: '星海量子大道', icon: '星', era: 5, row: 1, cost: 360, reqs: ['cyber_xianxia', 'mecha_beasts'], desc: '解锁【量子诛仙剑】与终极奇观【飞升星门】！' },
];

// 修仙大道技能树（三大修为分支 × 三阶共 9 个核心悟道节点，每节点消耗 1 点道果）
export const DAO_BRANCHES = [
  { id: 'sword',   name: '剑道体修', icon: '剑', color: '#f97316', desc: '近战爆发 · 极速身法 · 万剑归宗' },
  { id: 'alchemy', name: '丹道长生', icon: '丹', color: '#69db7c', desc: '灵气绵长 · 丹膳增效 · 长生仙体' },
  { id: 'cyber',   name: '天工赛博', icon: '工', color: '#38f9d7', desc: '远程锁敌 · 科研电网 · 天人合一' },
];

export const DAO_SKILLS = [
  // 剑道体修分支
  { id: 'sword_intent',   branch: 'sword',   branchName: '剑道体修', branchIcon: '剑', tier: 0, req: null,          cost: 1, icon: '剑', name: '剑意初成', desc: '近战武器与剑气伤害 +18%。' },
  { id: 'wind_step',      branch: 'sword',   branchName: '剑道体修', branchIcon: '剑', tier: 1, req: 'sword_intent',cost: 1, icon: '风', name: '踏风御影', desc: '主角移动速度 +18%，游走追击更加灵动。' },
  { id: 'myriad_swords',  branch: 'sword',   branchName: '剑道体修', branchIcon: '剑', tier: 2, req: 'wind_step',   cost: 1, icon: '星', name: '万剑归宗', desc: '右键灵气冲刺额外释放 2 道穿透剑气（共 5 道）！' },
  // 丹道长生分支
  { id: 'qi_breath',      branch: 'alchemy', branchName: '丹道长生', branchIcon: '丹', tier: 0, req: null,          cost: 1, icon: '旋', name: '吐纳聚灵', desc: '灵气自然回复速度 +40%。' },
  { id: 'herb_master',    branch: 'alchemy', branchName: '丹道长生', branchIcon: '丹', tier: 1, req: 'qi_breath',   cost: 1, icon: '草', name: '百草丹心', desc: '服用食物、灵茶与丹药的回复效果 +35%。' },
  { id: 'longevity_body', branch: 'alchemy', branchName: '丹道长生', branchIcon: '丹', tier: 2, req: 'herb_master', cost: 1, icon: '愈', name: '长生仙体', desc: '气血上限 +25%，且永久免疫流血状态！' },
  // 天工赛博分支
  { id: 'spirit_aim',     branch: 'cyber',   branchName: '天工赛博', branchIcon: '工', tier: 0, req: null,          cost: 1, icon: '瞳', name: '灵瞳锁敌', desc: '远程枪械与法术飞剑伤害 +22%。' },
  { id: 'cyber_root',     branch: 'cyber',   branchName: '天工赛博', branchIcon: '工', tier: 1, req: 'spirit_aim',  cost: 1, icon: '芯', name: '赛博灵根', desc: '宗门科研产出 +25%，灵能电网总发电效率 +15%。' },
  { id: 'unity_heaven',   branch: 'cyber',   branchName: '天工赛博', branchIcon: '工', tier: 2, req: 'cyber_root',  cost: 1, icon: '阵', name: '天人合一', desc: '修为获取 +40%，且黑夜与激战中道心常稳！' },
];

// 宗门国策槽 (最多装备3张)
export const POLICIES = [
  { id: 'farming_first',  name: '农本灵耕',   icon: '稻', desc: '全宗门作物生长速度 +35%，灵市农产品售价 +20%。' },
  { id: 'industrial_rush',name: '天工狂潮',   icon: '机', desc: '所有自动化钻机/熔炉/装配机生产速度 +45%。' },
  { id: 'martial_dao',    name: '全民尚武',   icon: '武', desc: '主角、门人与灵兽攻击力 +25%，攻城战气血 +20%。' },
  { id: 'dao_resonance',  name: '灵脉共鸣',   icon: '晶', desc: '修为获取 +45%，书院科研速度 +35%。' },
  { id: 'mercantile',     name: '万商云集',   icon: '商', desc: '青云灵市卖出溢价 +30%，附属城池税收 +40%。' },
  { id: 'iron_bastion',   name: '坚壁清野',   icon: '盾', desc: '所有炮塔伤害 +35%，机器与武器噪音减少 40%。' },
];

// 修仙境界阶梯 (v6.0.0 十小时长线指数成长曲线：须靠灵膳倍增、炼丹破境、斩杀高阶妖首与宗门阵法共同推进！)
export const REALMS = [
  { name: '凡胎初醒', reqCult: 480,    maxHp: 110,  maxQi: 100,  dmgBonus: 0,   speedBonus: 0 },
  { name: '炼气初期', reqCult: 1600,   maxHp: 145,  maxQi: 180,  dmgBonus: 8,   speedBonus: 10 },
  { name: '炼气圆满', reqCult: 4800,   maxHp: 185,  maxQi: 300,  dmgBonus: 16,  speedBonus: 18 },
  { name: '筑基真修', reqCult: 14500,  maxHp: 250,  maxQi: 500,  dmgBonus: 28,  speedBonus: 28 },
  { name: '金丹大道', reqCult: 42000,  maxHp: 350,  maxQi: 800,  dmgBonus: 46,  speedBonus: 38 },
  { name: '元婴化灵', reqCult: 120000, maxHp: 500,  maxQi: 1200, dmgBonus: 72,  speedBonus: 50 },
  { name: '化神天尊', reqCult: 340000, maxHp: 720,  maxQi: 1800, dmgBonus: 110, speedBonus: 62 },
  { name: '赛博飞升', reqCult: 999999, maxHp: 1100, maxQi: 2800, dmgBonus: 175, speedBonus: 80 },
];

// 山海灵兽图鉴（v3.3.1 双轨生态驯兽 + v3.8.0 7 种围栏畜牧动物与狩猎掉落扩展）
export const BEAST_SPECIES = {
  spirit_stag:   { id: 'spirit_stag',   name: '九色灵鹿',   icon: '鹿', hp: 110, dmg: 12, speed: 145, rideSpeed: 235, food: 'rice',         favFood: 'rice',         premiumFood: 'lingzhi',         tameMode: 'peaceful', maxTorpor: 100, skittishRadius: 155, tameReq: 100, role: '采集与高速坐骑', color: '#7ee8fa', ...LEGACY_BEAST_RANCH_EXT.spirit_stag },
  armored_ox:    { id: 'armored_ox',    name: '玄铁蛮牛',   icon: '牛', hp: 220, dmg: 24, speed: 95,  rideSpeed: 185, food: 'rice',         favFood: 'rice',         premiumFood: 'spirit_meal',     tameMode: 'knockout', maxTorpor: 140, skittishRadius: 0,   tameReq: 140, role: '自动采矿与重装坦克', color: '#9ea7b8', ...LEGACY_BEAST_RANCH_EXT.armored_ox },
  thunder_tiger: { id: 'thunder_tiger', name: '雷霆白虎',   icon: '虎', hp: 260, dmg: 42, speed: 138, rideSpeed: 245, food: 'meat',         favFood: 'meat',         premiumFood: 'spirit_jerky',    tameMode: 'knockout', maxTorpor: 155, skittishRadius: 0,   tameReq: 180, role: '迅猛战宠与护卫', color: '#f8e5b0', ...LEGACY_BEAST_RANCH_EXT.thunder_tiger },
  azure_phoenix: { id: 'azure_phoenix', name: '青鸾灵鹤',   icon: '鹤', hp: 180, dmg: 30, speed: 155, rideSpeed: 285, food: 'lingzhi',      favFood: 'lingzhi',      premiumFood: 'pill_foundation', tameMode: 'knockout', maxTorpor: 165, skittishRadius: 0,   tameReq: 200, role: '御空飞行(无视水域)', color: '#38f9d7', flying: true, ...LEGACY_BEAST_RANCH_EXT.azure_phoenix },
  xuanwu:        { id: 'xuanwu',        name: '玄武岩龟',   icon: '龟', hp: 460, dmg: 32, speed: 75,  rideSpeed: 155, food: 'fish',         favFood: 'fish',         premiumFood: 'lingzhi',         tameMode: 'peaceful', maxTorpor: 150, skittishRadius: 110, tameReq: 220, role: '移动堡垒与攻城撞锤', color: '#5fa886', ...LEGACY_BEAST_RANCH_EXT.xuanwu },
  mecha_qilin:   { id: 'mecha_qilin',   name: '机甲麒麟',   icon: '麟', hp: 650, dmg: 78, speed: 155, rideSpeed: 310, food: 'spirit_stone', favFood: 'spirit_stone', premiumFood: 'pill_foundation', tameMode: 'knockout', maxTorpor: 180, skittishRadius: 0,   tameReq: 100, role: '赛博传说神兽', color: '#e9c46a', flying: true, ...LEGACY_BEAST_RANCH_EXT.mecha_qilin },
  ...RANCH_SPECIES,
};

// 妖魔敌寇与镇守大将
export const ENEMY_TYPES = {
  zombie:       { id: 'zombie',       name: '腐化魔尸',   hp: 65,   dmg: 11, speed: 62,  cult: 14, infectChance: 0.22, loot: [['scrap', 1], ['credits', 6]], color: '#6b8e5e' },
  runner_zombie:{ id: 'runner_zombie',name: '血月疾行尸', hp: 85,   dmg: 16, speed: 112, cult: 24, infectChance: 0.30, loot: [['scrap', 2], ['credits', 12], ['spirit_ore', 1]], color: '#a83c3c' },
  shadow_fiend: { id: 'shadow_fiend', name: '虚空影魔',   hp: 90,   dmg: 22, speed: 122, cult: 30, infectChance: 0,    loot: [['spirit_stone', 2]], color: '#1b102c' },
  raider:       { id: 'raider',       name: '魔宗劫修',   hp: 120,  dmg: 20, speed: 95,  cult: 32, ranged: true,       loot: [['credits', 22], ['iron', 2], ['ammo', 6]], color: '#c44536' },
  cave_golem:      { id: 'cave_golem',      name: '地脉玄晶傀儡', hp: 210, dmg: 28, speed: 72,  cult: 48, loot: [['spirit_stone', 4], ['iron_ore', 4]], color: '#5390d9' },
  // v2.6 四大行为型战术新敌人
  shield_sentinel: { id: 'shield_sentinel', name: '玄铜盾卫',     hp: 230, dmg: 22, speed: 70,  def: 12, cult: 44, behavior: 'shield_reflect', loot: [['iron', 3], ['spirit_stone', 2], ['credits', 28]], color: '#c89b3c' },
  qi_leech_priest: { id: 'qi_leech_priest', name: '噬灵妖祭',     hp: 145, dmg: 18, speed: 84,  cult: 46, ranged: true, behavior: 'qi_leech', loot: [['spirit_stone', 3], ['lingzhi', 1], ['credits', 32]], color: '#8b5cf6' },
  volatile_golem:  { id: 'volatile_golem',  name: '赤煞爆傀',     hp: 155, dmg: 30, speed: 96,  cult: 42, behavior: 'volatile_explode', explodeDmg: 68, explodeRadius: 96, loot: [['coal', 3], ['iron_ore', 3], ['credits', 26]], color: '#f97316' },
  shadow_splitter: { id: 'shadow_splitter', name: '裂影魔魅',     hp: 135, dmg: 24, speed: 118, cult: 48, behavior: 'shadow_split', splitCount: 2, loot: [['spirit_stone', 3], ['credits', 34], ['scrap', 2]], color: '#a855f7' },
  // 季节/召唤 Boss
  boss_bronze:  { id: 'boss_bronze',  name: '【Boss】青铜古煞王', hp: 1100, dmg: 38, speed: 84, cult: 260, isBoss: true, ranged: true, loot: [['boss_core_bronze', 1], ['spirit_stone', 24], ['credits', 320], ['chip', 4], ['pill_foundation', 1]], color: '#2ec4b6' },
  boss_deerclops:{id: 'boss_deerclops',name:'【Boss】昆仑独眼妖王',hp: 1500, dmg: 46, speed: 90, cult: 360, isBoss: true, ranged: true, loot: [['boss_core_frost', 1], ['spirit_stone', 32], ['credits', 450], ['icelotus', 6], ['mech_core', 1]], color: '#90e0ef' },
  boss_lord:           { id: 'boss_lord',           name: '【城主】宗门镇守大将',   hp: 680,  dmg: 34, speed: 96, cult: 200, isBoss: true, ranged: true, loot: [['credits', 260], ['spirit_stone', 15], ['iron', 12]], color: '#e9c46a' },
  boss_crystal_dragon: { id: 'boss_crystal_dragon', name: '【地宫古主】地脉玄晶古龙王', hp: 2200, dmg: 52, speed: 88, cult: 520, isBoss: true, ranged: true, loot: [['boss_core_dragon', 1], ['dragon_scale', 3], ['scroll_meteor', 1], ['spirit_stone', 45], ['credits', 680], ['void_crystal', 1]], color: '#38bdf8' },
  boss_cosmic_deity:   { id: 'boss_cosmic_deity',   name: '【诸天主宰】虚空星穹帝君',   hp: 2800, dmg: 64, speed: 94, cult: 750, isBoss: true, ranged: true, loot: [['void_crystal', 3], ['dragon_scale', 2], ['mech_core', 2], ['spirit_stone', 65], ['credits', 950]], color: '#c084fc' },
  ...FORTRESS_ENEMIES,
  ...ARSENAL_ENEMY_TYPES,
  titan_mountain_ape: {
    id: 'titan_mountain_ape', name: '移山巨猿·镇岳霸王', isBoss: true, isColossalTitan: true,
    hp: 9500, dmg: 68, speed: 78, range: 58, cult: 650,
    loot: [['boss_core_bronze', 2], ['iron', 25], ['spirit_stone', 20], ['credits', 1600]],
  },
  titan_sea_leviathan: {
    id: 'titan_sea_leviathan', name: '跨海沧龙·镇海玄鲸', isBoss: true, isColossalTitan: true,
    hp: 11000, dmg: 76, speed: 92, range: 64, cult: 780,
    loot: [['boss_core_frost', 2], ['dragon_scale', 6], ['spirit_stone', 25], ['credits', 2000]],
  },
  titan_magma_colossus: {
    id: 'titan_magma_colossus', name: '焚天熔岩巨像·地火泰坦', isBoss: true, isColossalTitan: true,
    hp: 13500, dmg: 88, speed: 68, range: 62, cult: 950,
    loot: [['boss_core_dragon', 2], ['adamantine_ore', 8], ['void_crystal', 6], ['credits', 2600]],
  },
};

// 万象录 · 妖魔敌寇图鉴（背景志异・弱点攻略・掉落清单・危险评级 1~5 星）
export const BESTIARY_LORE = {
  zombie: {
    id: 'zombie', name: '腐化魔尸', title: '旧世遗祸', habitat: '现代废墟・黑夜荒野', danger: 1,
    lore: '灵气复苏与旧世生化灾变交织产生的行尸，常游荡于便利店与医院废墟，对声响极为敏感。',
    weakness: '移速较慢且惧怕烈焰灼烧；搜刮废墟时按 Shift 潜行可完全避免惊动，不慎被抓需速服清毒抗生素。',
    loot: ['scrap', 'credits'], lootDesc: '现代废料、灵石币',
  },
  runner_zombie: {
    id: 'runner_zombie', name: '血月疾行尸', title: '赤月狂煞', habitat: '血月尸潮・幽冥荒原', danger: 2,
    lore: '沐浴赤月煞气变异的狂化魔尸，四肢筋骨扭曲暴走，常作为血月三波攻城的急先锋扑向阵墙。',
    weakness: '高移速低韧性，易被寒霜领域减速与八卦铁刺阵迟滞；连弩塔与青冥剑雨诀清场极佳。',
    loot: ['scrap', 'credits', 'spirit_ore'], lootDesc: '现代废料、灵石币、原灵矿',
  },
  shadow_fiend: {
    id: 'shadow_fiend', name: '虚空影魔', title: '夜幕心魇', habitat: '极暗深夜・地脉深处', danger: 2,
    lore: '在无光之地与修士道心低谷时从虚空裂隙渗出的漆黑影魅，无视常规铁甲直噬心神。',
    weakness: '极度畏惧光明：靠近聚灵篝火或霓虹聚灵灯可令其气焰大减，饮用安神清心茶稳住道心即可化解。',
    loot: ['spirit_stone'], lootDesc: '纯化灵石',
  },
  raider: {
    id: 'raider', name: '魔宗劫修', title: '黑道散煞', habitat: '赤炎山麓・敌对势力袭扰', danger: 2,
    lore: '流窜九州的魔门散修与佣兵，既御符枪又懂阵术，常在敌对势力关系恶化后成群犯境掠夺。',
    weakness: '远程火力猛但近身薄弱，利用冲刺切入或依托箭塔反制可迅速瓦解其阵线。',
    loot: ['credits', 'iron', 'ammo'], lootDesc: '灵石币、精铁锭、灵能弹药',
  },
  cave_golem: {
    id: 'cave_golem', name: '地脉玄晶傀儡', title: '矿脉石灵', habitat: '地脉幽邃矿洞・古墓密室', danger: 3,
    lore: '千年灵矿吸收地脉煞气自然成精的石晶巨人，常镇守地宫富矿与上古金箱，一拳可裂磐石。',
    weakness: '转身与步伐迟缓，极怕破甲穿云词条及雷火爆燃破甲连招；拉扯风筝即可无伤击破。',
    loot: ['spirit_stone', 'iron_ore'], lootDesc: '纯化灵石、玄铁原矿',
  },
  shield_sentinel: {
    id: 'shield_sentinel', name: '玄铜盾卫', title: '重甲反震', habitat: '血月尸潮・攻城要塞・秘境试炼', danger: 3,
    lore: '古代机关军团遗留的玄铜重甲卫士，周身铭刻反震阵纹，每隔数息便举起金光重盾弹反一切正面箭矢弹幕。',
    weakness: '举盾发金光时切忌正面射击（子弹会被弹反伤己！），应抓举盾间隙输出、贴身绕背或用雷火爆燃强行破甲！',
    loot: ['iron', 'spirit_stone', 'credits'], lootDesc: '精铁锭、纯化灵石、灵石币',
  },
  qi_leech_priest: {
    id: 'qi_leech_priest', name: '噬灵妖祭', title: '汲灵布盾', habitat: '血月高波・秘境试炼・妖城阵列', danger: 3,
    lore: '手持暗紫浮空香炉的邪修祭司，能远距抽取修士灵气化为己用，并为周围妖魔源源施加护体邪盾。',
    weakness: '本体脆如纸片，务必开战第一时间冲刺集火秒杀，切断其群体套盾与吸灵压制！',
    loot: ['spirit_stone', 'lingzhi', 'credits'], lootDesc: '纯化灵石、九叶灵芝、灵石币',
  },
  volatile_golem: {
    id: 'volatile_golem', name: '赤煞爆傀', title: '熔核自爆', habitat: '地脉矿洞・血月高波・天工地库', danger: 3,
    lore: '胸口镶嵌不稳定赤煞熔核的失控炼金傀儡，一旦贴近目标或濒死便红闪过载，轰然引爆焚毁周遭。',
    weakness: '发现其周身红闪与地面红圈预警时立刻右键冲刺拉开距离！巧用其自爆余波甚至可反炸敌群。',
    loot: ['coal', 'iron_ore', 'credits'], lootDesc: '灵炭、玄铁原矿、灵石币',
  },
  shadow_splitter: {
    id: 'shadow_splitter', name: '裂影魔魅', title: '一化双影', habitat: '血月深夜・虚空裂隙秘境', danger: 3,
    lore: '挥舞双幽影利刃的高速魔魅，陨落刹那会将残留魔气一分为二，裂变出两只迅捷影魅子体继续扑杀。',
    weakness: '预留范围技能（烈焰火球诀 / 青冥剑雨诀 / 雷霆连锁）在其分裂瞬间一网打尽，避免被双子体围殴！',
    loot: ['spirit_stone', 'credits', 'scrap'], lootDesc: '纯化灵石、灵石币、现代废料',
  },
  boss_bronze: {
    id: 'boss_bronze', name: '【Boss】青铜古煞王', title: '上古祭鼎凶灵', habitat: '血煞召魔符・高阶袭击', danger: 4,
    lore: '沉睡于殷商青铜巨鼎中的上古煞王，重掌青铜戟与符文雷阵，所过之处煞气冲霄。',
    weakness: '半血后进入狂暴阶段并释放大范围预警技；建议开启天工超频配合破甲武器快速斩杀。',
    loot: ['spirit_stone', 'credits', 'chip', 'pill_foundation'], lootDesc: '纯化灵石、灵石币、符篆芯片、筑基灵丹、珍稀淬炼素材',
  },
  boss_deerclops: {
    id: 'boss_deerclops', name: '【Boss】昆仑独眼妖王', title: '凛冬极寒巨兽', habitat: '昆仑雪原・寒冬兽潮', danger: 4,
    lore: '盘踞昆仑绝巅的独眼霜巨兽，怒吼即可冰封百丈大地，令无数北境宗门闻风丧胆。',
    weakness: '弱烈焰与雷火爆燃连招！备足热膳稳道心，走位躲开地面寒冰预警圆环。',
    loot: ['spirit_stone', 'credits', 'icelotus', 'mech_core'], lootDesc: '纯化灵石、灵石币、寒冰莲、天工机甲核',
  },
  boss_lord: {
    id: 'boss_lord', name: '【城主】宗门镇守大将', title: '九州雄主', habitat: '六大势力封闭要塞攻城战', danger: 4,
    lore: '九州各方雄主麾下的镇城大将，依势力流派各怀绝技（剑雨、雷柱、熔岩重炮或尸毒法阵）。',
    weakness: '先遣破城冲车摧毁敌方城门与兵营切断增援，触发敌军士气崩塌后再率战团围歼城主！',
    loot: ['credits', 'spirit_stone', 'iron'], lootDesc: '大量灵石币、纯化灵石、精铁锭与城池永久归属权',
  },
  boss_crystal_dragon: {
    id: 'boss_crystal_dragon', name: '【地宫古主】地脉玄晶古龙王', title: '万载晶渊真龙', habitat: '地脉矿洞最深处龙巢', danger: 5,
    lore: '沉眠于九州灵脉之心的太古玄晶真龙，鳞甲坚逾星辰合金，一息可吐碎星寒晶吐息。',
    weakness: '严格躲避寒晶扇形吐息与三连落晶红圈；50%血量触发二阶段「古龙怒啸」双层冰晶弹幕，击杀解锁秘境困难模式！',
    loot: ['dragon_scale', 'scroll_meteor', 'spirit_stone', 'credits', 'void_crystal'], lootDesc: '玄晶龙鳞、天外陨星大阵卷轴、虚空结晶、纯化灵石与海量灵币',
  },
  boss_cosmic_deity: {
    id: 'boss_cosmic_deity', name: '【诸天主宰】虚空星穹帝君', title: '高维降临神王', habitat: '星域高维征伐・虚空裂隙终局', danger: 5,
    lore: '凌驾于多重宇宙法则之上的赛博神明投影，手握星穹射线与高维律令，审判一切企图飞升的文明。',
    weakness: '需集满洪荒词条神兵、元素连招与天工超频方有一战之力；善用冲刺无敌帧穿过星穹射线！',
    loot: ['void_crystal', 'dragon_scale', 'mech_core', 'spirit_stone', 'credits'], lootDesc: '虚空结晶、玄晶龙鳞、天工机甲核、海量灵石与灵币',
  },
  ...FORTRESS_BESTIARY_LORE,
};

// 宗门长老册封官职（每职位可册封 1 名门人，赋予全宗帝国级增益）
export const ELDER_TITLES = {
  grand_elder: {
    id: 'grand_elder', name: '宗门大长老', icon: '长', color: '#e9c46a',
    moodBonus: 15, sciMult: 1.15,
    desc: '总揽宗门内政：全宗门人心情 +15%，天工书院悟道科研产出 +15%。',
  },
  alchemy_elder: {
    id: 'alchemy_elder', name: '丹堂长老', icon: '丹', color: '#69db7c',
    farmMult: 1.25, alchemyMult: 1.25,
    desc: '掌管灵田与丹灶：全宗灵植生长速度与丹药产出 +25%。',
  },
  tiangong_elder: {
    id: 'tiangong_elder', name: '天工堂主', icon: '工', color: '#38bdf8',
    machineMult: 1.25,
    desc: '统筹天工产线：钻机、熔炉、装配机与物流无人机运转效率 +25%。',
  },
  war_elder: {
    id: 'war_elder', name: '护法神将', icon: '武', color: '#f97316',
    combatMult: 1.2, defBonus: 20,
    desc: '统帅宗门战团：全军战兵、灵兽与诸天远征攻防战力 +20%。',
  },
};

// 宗门天工武装战团兵种（需由自家工坊/产线量产军备武装）
export const ARMY_UNITS = {
  vanguard: {
    id: 'vanguard', name: '玄铁剑修先锋', icon: '剑', role: 'soldier',
    hp: 220, dmg: 28, speed: 118, range: 44, siegeMult: 1.6,
    cost: { war_gear: 1, spirit_meal: 1, credits: 30 },
    desc: '重甲近战先锋，顶盾冲锋、破门抗线。',
  },
  rifleman: {
    id: 'rifleman', name: '灵能火枪营', icon: '枪', role: 'soldier',
    hp: 145, dmg: 34, speed: 108, range: 225, ranged: true, siegeMult: 1.2,
    cost: { war_gear: 1, ammo: 15, credits: 40 },
    desc: '中远程灵能齐射阵列，压制箭楼与敌方守将。',
  },
  siege_ram: {
    id: 'siege_ram', name: '天工破城冲车', icon: '车', uiIcon: 'ram', role: 'soldier',
    hp: 380, dmg: 46, speed: 86, range: 52, siegeMult: 3.5, isSiegeEngine: true, engineKind: 'ram',
    cost: { siege_kit: 1, iron: 6, credits: 60 },
    desc: '重装攻城器械，对城门、城墙、箭楼与敌方兵营造成 3.5 倍破城伤害！',
  },
  siege_cannon: {
    id: 'siege_cannon', name: '天工破城火炮组', icon: '炮', uiIcon: 'cannon', role: 'soldier',
    hp: 260, dmg: 68, speed: 68, range: 295, ranged: true, ammoPerShot: 2, reloadSec: 1.65, siegeMult: 3.0, isSiegeEngine: true, engineKind: 'cannon',
    cost: { siege_cannon_crate: 1 },
    desc: '独立重型破城火炮组，远程轰击城门与敌方要塞防御，对建筑造成 3 倍破坏伤害！',
  },
  mecha_guard: {
    id: 'mecha_guard', name: '赛博机甲卫', icon: '甲', role: 'soldier',
    hp: 520, dmg: 62, speed: 122, range: 210, ranged: true, siegeMult: 2.2,
    reqTech: 'cyber_xianxia',
    cost: { mech_core: 1, battery: 2, chip: 2 },
    desc: '穿甲激光重装仙甲，横扫要塞与诸天位面守军。',
  },
};

// 宗门门人随机名字、出身、特质
export const DISCIPLE_NAMES = [
  '苏清秋','陈墨白','林七夜','顾长风','沈星河','白芷柔','陆沉舟','叶轻眉',
  '秦九霄','唐小棠','魏无忌','花满楼','周元初','程灵素','韩立言','谢云流',
  '江晚吟','萧明月','楚辞安','慕容雪','宁缺一','温如玉','裴青衣','洛云裳',
  '方寒渊','宋知微','段誉风','姜太虚','贺兰舟','柳如烟','徐凤年','燕赤霞',
  '纪宁川','孟星魂','云澈溪','黎九歌','司徒南','夏侯霜','南宫瑾','独孤羽'
];
export const DISCIPLE_BACKGROUNDS = [
  '外卖剑修','退役特种兵','前芯片工程师','丹房小药童','山野散修',
  '生态农学硕士','老牌钳工','急救科护士','古玩鉴赏师',
  '赛博道士','熬夜程序员','非遗木雕传人','国企电工班长','古法酿酒师',
  '高校炼丹系教授','退役舰载机地勤','夜市烧烤宗师','前大厂架构师',
  '御兽园饲养员','风水测绘员','国风独立乐手','废土拾荒老手'
];
export const DISCIPLE_TRAITS = [
  { id: 'diligent',    name: '勤劳务实', workMult: 1.35, desc: '干活速度 +35%' },
  { id: 'sword_nut',   name: '剑痴武疯', combatMult: 1.4, desc: '战斗伤害 +40%' },
  { id: 'genius',      name: '天工奇才', sciMult: 1.5, desc: '科研与制造 +50%' },
  { id: 'iron_will',   name: '道心如铁', sanityMult: 0.4, desc: '几乎不受黑暗与压力影响' },
  { id: 'green_thumb', name: '灵植圣手', farmMult: 1.5, desc: '种田收割 +50%' },
  { id: 'glutton',     name: '干饭先锋', hungerMult: 1.3, workMult: 1.15, desc: '吃得多干得也快' },
  { id: 'night_owl',   name: '修仙夜猫', sanityMult: 0.5, sciMult: 1.25, workMult: 1.15, desc: '越晚越精神，科研+25%、抗压极强' },
  { id: 'craftsman',   name: '鲁班传人', workMult: 1.25, sciMult: 1.25, desc: '天工巧匠，干活与科研各+25%' },
  { id: 'lucky_star',  name: '气运锦鲤', farmMult: 1.3, combatMult: 1.2, workMult: 1.15, desc: '逢凶化吉，农耕+30%、战斗+20%' },
];

// 九州大地图势力与城池
export const INITIAL_SETTLEMENTS = [
  { id: 'capital',   name: '太初本宗',   faction: 'player',   x: 260, y: 280, pop: 120, garrison: 12, tax: 0,   specialty: '龙脉核心', relation: 100, color: '#38f9d7' },
  { id: 'qingyun',   name: '青云商镇',   faction: 'merchant', x: 145, y: 170, pop: 240, garrison: 10, tax: 45,  specialty: '灵稻与商路', relation: 45,  color: '#e9c46a' },
  { id: 'xuantian',  name: '玄天剑城',   faction: 'sword',    x: 420, y: 140, pop: 360, garrison: 22, tax: 75,  specialty: '剑修精锐', relation: 10,  color: '#60a5fa' },
  { id: 'mojia',     name: '墨家天工城', faction: 'mojia',    x: 465, y: 310, pop: 420, garrison: 26, tax: 95,  specialty: '芯片与机关', relation: 25,  color: '#a78bfa' },
  { id: 'chiyan',    name: '赤炎重工堡', faction: 'corp',     x: 130, y: 410, pop: 310, garrison: 18, tax: 70,  specialty: '玄铁与枪械', relation: -15, color: '#f97316' },
  { id: 'baigu',     name: '白骨尸煞坛', faction: 'undead',   x: 350, y: 455, pop: 280, garrison: 24, tax: 85,  specialty: '魔尸源头', relation: -85, color: '#ef4444' },
  { id: 'cybertianting',name:'赛博南天门',faction:'tianting', x: 510, y: 455, pop: 600, garrison: 38, tax: 160, specialty: '飞升星核', relation: -40, color: '#f43f5e' },
];

export const FACTIONS = {
  player:   { name: '我方宗门', color: '#38f9d7' },
  merchant: { name: '青云商会', color: '#e9c46a' },
  sword:    { name: '玄天剑宗', color: '#60a5fa' },
  mojia:    { name: '墨家机关盟', color: '#a78bfa' },
  corp:     { name: '赤炎能源财团', color: '#f97316' },
  undead:   { name: '白骨魔尸教', color: '#ef4444' },
  tianting: { name: '赛博天庭残部', color: '#f43f5e' },
};

// 诸天高维宇宙法则词条（scale >= 2 每重宇宙随机生成 1~2 条，显著改变深空与星域玩法）
export const COSMIC_LAYER_LAWS = {
  shield_null: {
    id: 'shield_null', name: '灵盾衰弱', icon: '盾', color: '#f97316', tag: '破盾极速',
    desc: '本维时空排斥护盾：敌我护盾上限 -45%，但双方舰体装甲与机动速度 +25%！',
    effects: { shieldMult: 0.55, hullMult: 1.25, speedMult: 1.25 },
  },
  twin_titans: {
    id: 'twin_titans', name: '双子泰坦', icon: '魔', color: '#ef4444', tag: '双王压境',
    desc: '敌方深空母舰旁额外跃迁 1 艘护卫副泰坦；击破后额外获得 1.8 倍虚空结晶与科研！',
    effects: { twinTitans: true, rewardMult: 1.8 },
  },
  wormhole_ambush: {
    id: 'wormhole_ambush', name: '虫洞伏击', icon: '旋', color: '#c084fc', tag: '高频增援',
    desc: '亚空间裂缝极度活跃：敌方虫洞增援提速 +45%，但我方 [G] 曲率紧急增援消耗减半！',
    effects: { wormholeRateMult: 1.45, reinforceDiscount: 0.5 },
  },
  nebula_overcharge: {
    id: 'nebula_overcharge', name: '高能星云', icon: '雷', color: '#38f9d7', tag: '火力狂飙',
    desc: '高能灵子星云充盈战场：深空主炮与降维剑域冷却 -25%，舰队全武器伤害 +30%！',
    effects: { cdMult: 0.75, dmgMult: 1.30 },
  },
  gravity_well: {
    id: 'gravity_well', name: '黑洞引力井', icon: '井', color: '#60a5fa', tag: '重炮增威',
    desc: '强引力畸变降低战机机动 -15%，但重炮、鱼雷与歼星主炮对泰坦伤害 +35%！',
    effects: { speedMult: 0.85, heavyDmgMult: 1.35 },
  },
  golden_ether: {
    id: 'golden_ether', name: '鸿蒙灵潮', icon: '星', color: '#fde047', tag: '天降厚赐',
    desc: '星海灵气充沛：本维度每日朝贡与战利品 +60%，旗舰护盾回复速度 +40%！',
    effects: { tributeMult: 1.6, shieldRegenMult: 1.4 },
  },
};

// 6 种永久诸天宇宙遗物（突破新宇宙维度或击破高维母舰触发 3 选 1，联动地面与深空永久生效）
export const COSMIC_RELICS = {
  taichu_star_core: {
    id: 'taichu_star_core', name: '太初星核', icon: '丹', color: '#fde047',
    desc: '凝聚宇宙初开星火：地面电网永久 +150kW，深空旗舰与战舰全武器伤害 +25%，综合战力 +18%！',
    effects: { powerBonus: 150, spaceDmgMult: 1.25, warPowerMult: 0.18 },
  },
  tiangong_overclock: {
    id: 'tiangong_overclock', name: '天工超频矩阵', icon: '机', color: '#38bdf8',
    desc: '高维微电子律令：地面产线运转速度 +35%，书院科研产出 +30%，深空主炮冷却 -15%！',
    effects: { factoryMult: 1.35, sciMult: 1.30, spaceCdMult: 0.85, warPowerMult: 0.15 },
  },
  qingming_sword_box: {
    id: 'qingming_sword_box', name: '青冥剑匣', icon: '剑', color: '#38f9d7',
    desc: '九霄剑尊遗宝：掌门修为获取 +35%、近战与飞剑伤害 +25%，太空降维剑域额外 +8 剑！',
    effects: { cultMult: 1.35, playerDmgMult: 1.25, bonusStarSwords: 8, warPowerMult: 0.20 },
  },
  leyline_bounty_seal: {
    id: 'leyline_bounty_seal', name: '灵脉丰饶印', icon: '稻', color: '#69db7c',
    desc: '山海造化神印：全宗灵田生长 +45%、每次收获产量 +1，诸天每日朝贡收益 +35%！',
    effects: { cropMult: 1.45, cropExtraYield: 1, tributeMult: 1.35, warPowerMult: 0.12 },
  },
  warp_stargate_edict: {
    id: 'warp_stargate_edict', name: '跃迁星门令', icon: '旋', color: '#c084fc',
    desc: '诸天曲率通行诏：太空出征额外 +4 艘护航舰、旗舰护盾上限 +35%，自动征伐补给消耗 -25%！',
    effects: { bonusFleet: 4, spaceShieldMult: 1.35, supplyDiscount: 0.25, warPowerMult: 0.18 },
  },
  myriad_sovereign_crown: {
    id: 'myriad_sovereign_crown', name: '万界统御冠', icon: '冠', color: '#f43f5e',
    desc: '多元宇宙至尊权冕：全宇宙综合战力 +35%，全宗门人心情恒 +12，攻城与太空战利品 +40%！',
    effects: { warPowerMult: 0.35, moodBonus: 12, lootMult: 1.40 },
  },
};

// 终极试炼 · 万界归源之战（三阶段史诗最终战，严禁自动结算；独立于和平加冕）
export const APEX_TRIAL_CONFIG = {
  id: 'apex_trial',
  title: '万界归源 · 三阶终极试炼',
  subtitle: '以天工铸舰、以道法破律、以宗门残火归宗——此战不可自动代打，唯掌门亲征！',
  bossName: '【太初归源星主】',
  reqScale: 2,
  reqOwnedHighNodes: 3,
  reqPower: 420,
  noAutoResolve: true,
  phases: [
    {
      id: 'tiangong',
      name: '第一阶段 · 天工',
      hpRange: '100% → 66%',
      desc: '自由调配战略装载限额：聚灵电池护盾模组 vs 天工机甲核主炮增援，以全盘工业底蕴破敌初阵。',
    },
    {
      id: 'daofa',
      name: '第二阶段 · 道法',
      hpRange: '66% → 33%',
      desc: '归源星主逆转宇宙法则开启虚空汲能回充，御使流派绝技 [Q]/[E]/[F] 击碎 3 枚逆转法则晶核破阵！',
    },
    {
      id: 'guizong',
      name: '第三阶段 · 归宗',
      hpRange: '33% → 0%',
      desc: '深空星幕映现最初的宗门残火与草庐，已缔结誓约的同心伙伴乘星舰驰援合击，共斩星主！',
    },
  ],
  rewards: { credits: 3000, science: 800, spirit_stone: 160, realm_core: 4, void_crystal: 4 },
};

// ✦ 携带法则轮回飞升 (NG+)：通关终极试炼后择一宇宙法则开启新轮回，兼具逆天神威与高难代价
export const NG_PLUS_LAWS = {
  shield_null: {
    id: 'shield_null',
    name: '破盾极道 · 逆鳞轮回',
    title: '无盾剑尊',
    icon: '盾',
    color: '#f97316',
    boon: '掌门移速 +22%，舰体与气血上限 +25%，攻击破甲增伤 +20%。',
    curse: '敌我护盾上限 -45%，野外妖魔与敌军移速 +15%、气血 +25%。',
    effects: {
      playerSpeedMult: 1.22, hullMult: 1.25, hpMult: 1.25, dmgMult: 1.20,
      shieldMult: 0.55, enemySpeedMult: 1.15, enemyHpMult: 1.25, enemyDmgMult: 1.12,
      warPowerMult: 0.16,
    },
  },
  twin_titans: {
    id: 'twin_titans',
    name: '双王镇界 · 宿敌轮回',
    title: '双尊屠神者',
    icon: '魔',
    color: '#ef4444',
    boon: '全战场战利品 ×1.75，科研产出 +40%，轮回伊始额外获赐 1 枚秘境阵芯。',
    curse: '全部 Boss 气血 +45%，常规敌怪气血 +30%，深空战场常驻双子泰坦压境！',
    effects: {
      lootMult: 1.75, sciMult: 1.40, twinTitans: true, starterRealmCores: 1,
      bossHpMult: 1.45, enemyHpMult: 1.30, enemyDmgMult: 1.15,
      warPowerMult: 0.22,
    },
  },
  wormhole_ambush: {
    id: 'wormhole_ambush',
    name: '裂隙狂潮 · 孤星轮回',
    title: '虫洞守望者',
    icon: '旋',
    color: '#c084fc',
    boon: '[G] 曲率紧急增援消耗减半，修为获取 +35%，全局暴击率 +12%。',
    curse: '血月尸潮与敌方增援速度 +40%，敌军攻击力 +20%、气血 +20%。',
    effects: {
      reinforceDiscount: 0.5, cultMult: 1.35, critBonus: 0.12,
      wormholeRateMult: 1.40, enemyDmgMult: 1.20, enemyHpMult: 1.20,
      warPowerMult: 0.18,
    },
  },
  nebula_overcharge: {
    id: 'nebula_overcharge',
    name: '超频星云 · 狂雷轮回',
    title: '九霄雷帝',
    icon: '雷',
    color: '#38f9d7',
    boon: '全技能与深空主炮冷却 -25%，武器与元素连招伤害 +30%，产线效率 +25%。',
    curse: '敌方攻击伤害 +30%，自身所受伤害 +18%（高风险极速爆发流！）。',
    effects: {
      cdMult: 0.75, dmgMult: 1.30, factoryMult: 1.25,
      enemyDmgMult: 1.30, incomingDmgMult: 1.18, enemyHpMult: 1.25,
      warPowerMult: 0.20,
    },
  },
  gravity_well: {
    id: 'gravity_well',
    name: '引力奇点 · 巨构轮回',
    title: '星渊铸世主',
    icon: '井',
    color: '#60a5fa',
    boon: '重炮与攻城破阵伤害 +40%，地面产线与灵能电网发电量 +35%。',
    curse: '掌门移速 -12%，冲刺冷却 +20%，所有敌军护甲增厚（气血 +35%）。',
    effects: {
      heavyDmgMult: 1.40, factoryMult: 1.35, powerMult: 1.35,
      speedMult: 0.88, dashCdMult: 1.20, enemyHpMult: 1.35, enemyDmgMult: 1.15,
      warPowerMult: 0.22,
    },
  },
  golden_ether: {
    id: 'golden_ether',
    name: '鸿蒙金潮 · 永夜轮回',
    title: '太初燃灯人',
    icon: '星',
    color: '#fde047',
    boon: '灵田生长 +45%，诸天朝贡与商贸收益 +50%，神兵灵火淬炼高品福运 +40%。',
    curse: '黑夜与血月心魔压迫加剧（道心消耗 +35%），魔尸与影魔气血 +30%、伤害 +15%。',
    effects: {
      cropMult: 1.45, tributeMult: 1.50, reforgeLuck: 1.40,
      sanityDrainMult: 1.35, enemyHpMult: 1.30, enemyDmgMult: 1.15,
      warPowerMult: 0.16,
    },
  },
};

// 法宝/神兵灵火淬炼品质（4 阶：凡品 → 灵品 → 仙品 → 洪荒）
export const REFORGE_RARITIES = {
  common:     { id: 'common',     tier: 0, name: '凡品', badge: '凡', color: '#cbd5e1', bg: 'rgba(203,213,225,0.12)', mult: 1.00, bonusMult: 1.00, weight: 42 },
  spirit:     { id: 'spirit',     tier: 1, name: '灵品', badge: '灵', color: '#38bdf8', bg: 'rgba(56,189,248,0.16)',  mult: 1.18, bonusMult: 1.18, weight: 34 },
  immortal:   { id: 'immortal',   tier: 2, name: '仙品', badge: '仙', color: '#c084fc', bg: 'rgba(192,132,252,0.18)', mult: 1.38, bonusMult: 1.38, weight: 17 },
  primordial: { id: 'primordial', tier: 3, name: '洪荒', badge: '荒', color: '#f59e0b', bg: 'rgba(245,158,11,0.22)',  mult: 1.65, bonusMult: 1.65, weight: 7  },
};

// 8 种真实机制神兵/法宝词条（地面实战与攻城全面生效）
export const EQUIP_AFFIXES = {
  thunder_chain: {
    id: 'thunder_chain', name: '雷霆连锁', icon: '雷', color: '#38bdf8', slot: 'weapon',
    desc: '攻击 35% 概率引雷链弹射 2 名附近敌人，造成 45% 雷伤！',
    effects: { procChance: 0.35, chainTargets: 2, chainDmgMult: 0.45 },
  },
  vampiric: {
    id: 'vampiric', name: '嗜血汲魂', icon: '血', color: '#f43f5e', slot: 'weapon',
    desc: '每次命中回复造成伤害 14% 气血，血战续航无双！',
    effects: { lifesteal: 0.14 },
  },
  frost_nova: {
    id: 'frost_nova', name: '寒霜领域', icon: '冰', color: '#7dd3fc', slot: 'both',
    desc: '命中触发冰环减速周围敌人 45% 持续 2.2 秒！',
    effects: { slowFrac: 0.45, slowDuration: 2.2, novaRadius: 86 },
  },
  armor_pierce: {
    id: 'armor_pierce', name: '破甲穿云', icon: '剑', color: '#fb923c', slot: 'weapon',
    desc: '攻击无视防御，并对 Boss 与封闭城门伤害额外 +35%！',
    effects: { ignoreDef: true, bossSiegeMult: 1.35 },
  },
  qi_siphon: {
    id: 'qi_siphon', name: '灵泉回流', icon: '水', color: '#38f9d7', slot: 'both',
    desc: '每次攻击额外回复 12 点天地灵气，御剑施法连绵不绝！',
    effects: { qiOnHit: 12 },
  },
  crit_fury: {
    id: 'crit_fury', name: '绝命暴击', icon: '暴', color: '#facc15', slot: 'weapon',
    desc: '暴击率 +22%，暴击倍率跃升至 2.2 倍！',
    effects: { critChance: 0.22, critMult: 2.2 },
  },
  swift_wind: {
    id: 'swift_wind', name: '疾风连斩', icon: '风', color: '#69db7c', slot: 'both',
    desc: '攻速 +28%，击杀后移速爆发 +35% 持续 2 秒！',
    effects: { atkSpeedBonus: 0.28, killSpeedMult: 1.35, killSpeedDur: 2.0 },
  },
  star_blessing: {
    id: 'star_blessing', name: '星辰庇佑', icon: '星', color: '#c084fc', slot: 'armor',
    desc: '受击减伤 18%，并周期自动凝结护体星盾抵御重击！',
    effects: { dmgReduction: 0.18, shieldInterval: 10, shieldAmount: 45 },
  },
};

function _findEquipmentMeta(equipId) {
  if (typeof equipId !== 'string' || !equipId) return null;
  if (EQUIPMENT.weapons && Object.hasOwn(EQUIPMENT.weapons, equipId)) return { slot: 'weapon', def: EQUIPMENT.weapons[equipId] };
  if (EQUIPMENT.armors && Object.hasOwn(EQUIPMENT.armors, equipId)) return { slot: 'armor', def: EQUIPMENT.armors[equipId] };
  if (EQUIPMENT.relics && Object.hasOwn(EQUIPMENT.relics, equipId)) return { slot: 'relic', def: EQUIPMENT.relics[equipId] };
  return null;
}

export function getReforgeCost(game, equipId) {
  const entry = (typeof equipId === 'string' && game?.equipAffixes && Object.hasOwn(game.equipAffixes, equipId))
    ? game.equipAffixes[equipId]
    : null;
  const prevRolls = Math.max(0, Number(entry?.rolls || 0));
  return {
    iron: Math.min(8, 3 + Math.floor(prevRolls / 3)),
    credits: Math.min(140, 45 + Math.min(6, prevRolls) * 12),
  };
}

export function getEquipAffixInfo(game, equipId) {
  if (typeof equipId !== 'string' || !game?.equipAffixes || !Object.hasOwn(game.equipAffixes, equipId)) {
    return null;
  }
  const entry = game.equipAffixes[equipId];
  if (!entry || typeof entry !== 'object') return null;
  const rarityDef = (typeof entry.rarity === 'string' && Object.hasOwn(REFORGE_RARITIES, entry.rarity))
    ? REFORGE_RARITIES[entry.rarity]
    : REFORGE_RARITIES.common;
  const affixDef = (typeof entry.affixId === 'string' && Object.hasOwn(EQUIP_AFFIXES, entry.affixId))
    ? EQUIP_AFFIXES[entry.affixId]
    : null;
  const bonusMult = (Number.isFinite(entry.bonusMult) && entry.bonusMult > 0) ? entry.bonusMult : rarityDef.mult;
  return {
    ...entry,
    rarity: rarityDef.id,
    affixId: affixDef ? affixDef.id : null,
    bonusMult,
    rolls: Math.max(0, Number(entry.rolls || 0)),
    rarityDef,
    affixDef,
  };
}

export function rollEquipmentAffix(game, equipId, forceTier = null, options = null) {
  if (!game || typeof equipId !== 'string' || !equipId) return { ok: false, reason: 'invalid_args' };
  const meta = _findEquipmentMeta(equipId);
  if (!meta) return { ok: false, reason: 'unknown_equip' };

  const canDevBypass = !!(game._devUnlocked || game._devGodMode);
  const isOwned = (Array.isArray(game.ownedEquip) && game.ownedEquip.includes(equipId))
    || game.player?.weapon === equipId
    || game.player?.armor === equipId
    || game.player?.relic === equipId;
  if (!isOwned && !canDevBypass) {
    game.toast?.(`尚未持有【${meta.def.name}】，请先炼制后再行灵火淬炼！`, 'warn');
    return { ok: false, reason: 'not_owned' };
  }

  if (!game.equipAffixes || typeof game.equipAffixes !== 'object') {
    game.equipAffixes = {};
  }
  const prev = Object.hasOwn(game.equipAffixes, equipId) ? game.equipAffixes[equipId] : null;
  const prevRolls = Math.max(0, Number(prev?.rolls || 0));
  const cost = getReforgeCost(game, equipId);
  const useVoidPearl = !!(options && typeof options === 'object' && options.useVoidPearl);
  const useRealmCore = !!(options && typeof options === 'object' && options.useRealmCore);
  const guaranteedHigh = useVoidPearl || useRealmCore;
  const allowForceTier = canDevBypass && typeof forceTier === 'string' && Object.hasOwn(REFORGE_RARITIES, forceTier);
  const bypassCost = allowForceTier || !!game._devGodMode;

  if (!bypassCost) {
    const inv = game.inv || {};
    const lack = [];
    if ((inv.iron || 0) < cost.iron) lack.push(`精铁锭 ${Math.floor(inv.iron || 0)}/${cost.iron}`);
    if ((inv.credits || 0) < cost.credits) lack.push(`灵石币 ${Math.floor(inv.credits || 0)}/${cost.credits}`);
    if (useVoidPearl && (inv.void_pearl || 0) < 1) lack.push('沧海灵珠 0/1');
    if (useRealmCore && (inv.realm_core || 0) < 1) lack.push('秘境阵芯 0/1');
    if (lack.length > 0) {
      game.toast?.(`灵火淬炼【${meta.def.name}】材料不足：${lack.join(' · ')}！`, 'warn');
      return { ok: false, reason: 'insufficient_resources', cost };
    }
    inv.iron = Math.max(0, (inv.iron || 0) - cost.iron);
    inv.credits = Math.max(0, (inv.credits || 0) - cost.credits);
    if (useVoidPearl) {
      inv.void_pearl = Math.max(0, (inv.void_pearl || 0) - 1);
    }
    if (useRealmCore) {
      inv.realm_core = Math.max(0, (inv.realm_core || 0) - 1);
    }
  }

  // 品质抽取：佳节福运 / 沧海灵珠 / 秘境阵芯 / 连续淬炼保底平滑提升高品概率
  let rarityDef;
  if (allowForceTier) {
    rarityDef = REFORGE_RARITIES[forceTier];
  } else {
    const rawFestLuck = Number(game.festivalBuff?.reforgeLuck || 0);
    const festLuckMult = rawFestLuck > 1 ? rawFestLuck : (rawFestLuck > 0 ? 1 + rawFestLuck : 1.0);
    const ngLawId = game.ngPlus?.carriedLawId;
    const ngReforgeLuck = (typeof ngLawId === 'string' && Object.hasOwn(NG_PLUS_LAWS, ngLawId) && NG_PLUS_LAWS[ngLawId].effects?.reforgeLuck)
      ? NG_PLUS_LAWS[ngLawId].effects.reforgeLuck : 1.0;
    const luckyFestival = !!(game.festivalActive || game.festivalWish === 'reforge' || (game.reforgeLuckBonus || 0) > 0 || rawFestLuck > 0);
    const festMult = Math.max(luckyFestival ? 1.55 : 1.0, festLuckMult) * ngReforgeLuck;
    const luckBoost = festMult * (useRealmCore ? 3.0 : useVoidPearl ? 2.4 : 1.0);
    const pityBonus = Math.min(18, prevRolls * 2.5);
    const tiers = [
      { def: REFORGE_RARITIES.common,     w: guaranteedHigh ? 0 : Math.max(12, REFORGE_RARITIES.common.weight - pityBonus) },
      { def: REFORGE_RARITIES.spirit,     w: guaranteedHigh ? 0 : REFORGE_RARITIES.spirit.weight },
      { def: REFORGE_RARITIES.immortal,   w: (REFORGE_RARITIES.immortal.weight + pityBonus * 0.65) * luckBoost },
      { def: REFORGE_RARITIES.primordial, w: (REFORGE_RARITIES.primordial.weight + pityBonus * 0.35) * luckBoost * (useRealmCore ? 1.4 : 1.0) },
    ];
    const totalW = tiers.reduce((s, t) => s + t.w, 0);
    let r = Math.random() * totalW;
    rarityDef = REFORGE_RARITIES.spirit;
    for (const t of tiers) {
      r -= t.w;
      if (r <= 0) { rarityDef = t.def; break; }
    }
  }

  // 词条抽取：按装备部位自然加权，且优先避开与上次完全重复的词条
  const forceAffixId = options && typeof options === 'object' ? options.forceAffixId : null;
  const allowForceAffix = canDevBypass && typeof forceAffixId === 'string' && Object.hasOwn(EQUIP_AFFIXES, forceAffixId);
  let affixDef;
  if (allowForceAffix) {
    affixDef = EQUIP_AFFIXES[forceAffixId];
  } else {
    const allAffixes = Object.values(EQUIP_AFFIXES);
    const candidates = allAffixes.filter(a => a.id !== prev?.affixId);
    const pool = candidates.length > 0 ? candidates : allAffixes;
    const weighted = pool.map(a => {
      let w = 10;
      if (meta.slot === 'armor') {
        if (a.id === 'star_blessing') w = 32;
        else if (a.slot === 'both') w = 14;
        else w = 6;
      } else {
        if (a.slot === 'weapon') w = 16;
        else if (a.slot === 'both') w = 13;
        else w = 5;
      }
      return { def: a, w };
    });
    const sumW = weighted.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * sumW;
    affixDef = weighted[0].def;
    for (const item of weighted) {
      r -= item.w;
      if (r <= 0) { affixDef = item.def; break; }
    }
  }

  const entry = {
    rarity: rarityDef.id,
    affixId: affixDef.id,
    bonusMult: rarityDef.mult,
    rolls: prevRolls + 1,
  };
  game.equipAffixes[equipId] = entry;

  const isLegend = rarityDef.id === 'primordial' || rarityDef.id === 'immortal';
  if (typeof game.audio?.play === 'function') {
    game.audio.play(isLegend ? 'reforge_legend' : 'reforge_anvil');
  }
  game.toast?.(
    `灵火淬炼！【${meta.def.name}】化为〔${rarityDef.name} ${rarityDef.mult.toFixed(2)}×〕·【${affixDef.icon} ${affixDef.name}】！`,
    isLegend ? 'good' : 'info'
  );
  game.addLog?.(
    `神兵淬炼：【${meta.def.name}】第 ${entry.rolls} 次淬火，晋阶〔${rarityDef.name}〕并铭刻词条【${affixDef.icon} ${affixDef.name}】——${affixDef.desc}`,
    isLegend ? 'gold' : 'good'
  );

  return {
    ok: true,
    equipId,
    ...entry,
    rarityDef,
    affixDef,
    cost: bypassCost ? { iron: 0, credits: 0 } : cost,
  };
}

// 渐进式新手引导章节（把教程融入宗门主线，逐章解锁核心系统，全完成后进入完全自由沙盒模式）
export const TUTORIAL_CHAPTERS = [
  {
    id: 'ch1_farm',
    step: 1,
    title: '第一章 · 初入灵域：开垦灵田',
    shortTitle: '开垦灵田',
    goalText: '在发光湿润灵田种下 3 块灵稻或灵植',
    hint: '按 [5] 选灵稻种子，点东南灵田播种三格；按 [4] 持锄润田。',
    target: 3,
    unlocks: ['market', 'craft'],
    unlockNames: ['青云灵市 [V]', '装备炼丹 [I]'],
    reward: { credits: 80, seed_rice: 4, spirit_meal: 2 },
  },
  {
    id: 'ch2_survive',
    step: 2,
    title: '第二章 · 星火商道：初试买卖与炼丹',
    shortTitle: '商道炼丹',
    goalText: '在青云灵市完成交易/悬赏，或合成 1 件道具',
    hint: '按 [I] 用灵木与青石炼制草木灰肥，或按 [V] 交易。灵稻缺水时持锄再浇。',
    target: 1,
    unlocks: ['build', 'tool_fish'],
    unlockNames: ['营造天工 [B]', '灵泉垂钓（灵钓竿）'],
    reward: { wood: 24, stone: 18, iron: 10 },
  },
  {
    id: 'ch3_ruins',
    step: 3,
    title: '第三章 · 末世余烬：搜刮旧世废墟',
    shortTitle: '搜刮废墟',
    goalText: '沿金色指引前往东侧废墟搜刮 1 处室内货架',
    hint: '沿东侧大路进入便利店/药房室内，按 Shift 潜行并按 F 静默搜刮零件；完成后首位散修【苏清秋】将拜入山门，助力建成【太初宗门大殿】！',
    target: 1,
    unlocks: ['colony', 'tool_tranq'],
    unlockNames: ['首位门人·苏清秋拜师', '门人灵兽 [P]', '镇魂麻醉镖', '可造【太初宗门大殿】登座统筹'],
    reward: { antibiotic: 2, bandage: 2, ammo: 20, tranq_dart: 4 },
  },
  {
    id: 'ch4_beast_realm',
    step: 4,
    title: '第四章 · 驭兽破境：驯服灵兽或渡劫突破',
    shortTitle: '驭兽突破',
    goalText: '驯服 1 只山海灵兽，或完成 1 次渡劫突破',
    hint: '按 [B] 建大殿，近殿按 [F] 登座修炼，修为满后点右下角「渡劫突破」；也可喂食驯服灵兽。',
    target: 1,
    unlocks: ['tech', 'cavern', 'tool_belt'],
    unlockNames: ['演化三大树 [K]', '地脉矿洞地宫', '符能传送带'],
    reward: { science: 50, iron: 14, copper: 12 },
  },
  {
    id: 'ch5_industry',
    step: 5,
    title: '第五章 · 天工兴邦：大殿统筹与自动产线',
    shortTitle: '天工产线',
    goalText: '建宗门大殿/钻机与传送带，实现首件成品入库',
    hint: '建大殿，按 [K] 研习玄铁锻造术、天工蒸汽符学。西侧矿脉建钻机，顺箭头接传送带与储物枢纽，建风雷符车供电。',
    target: 4,
    unlocks: ['worldmap', 'oracle', 'sandbox'],
    unlockNames: ['诸天星图 [M]', '天道智脑 [G]', '完全自由沙盒模式'],
    reward: { credits: 220, spirit_stone: 16, science: 40, war_gear: 2 },
  },
];

// 宗门纪元长期目标链
export const QUESTS = [
  { id: 'q_farm',     title: '初辟灵田', desc: '用灵锄垦地并种下至少 4 块灵稻或灵植', target: 4,  reward: { credits: 80, seed_lingzhi: 4 } },
  { id: 'q_light',    title: '薪火驱暗', desc: '在天黑前建造 1 座【聚灵篝火】或【霓虹聚灵灯】', target: 1, reward: { wood: 15, spirit_meal: 2 } },
  { id: 'q_scavenge', title: '探秘废都', desc: '前往东侧旧世废墟按 F 搜刮 2 处建筑遗珍', target: 2, reward: { bandage: 3, antibiotic: 2, ammo: 20 } },
  { id: 'q_realm',    title: '破境渡劫', desc: '积攒修为并成功渡劫突破 1 次修仙境界', target: 1, reward: { spirit_stone: 10, pill_qi: 2 } },
  { id: 'q_tame',     title: '契约山海', desc: '使用麻醉镖或靠近野生灵兽按 F 喂食并驯服 1 只', target: 1, reward: { meat: 4, credits: 120 } },
  { id: 'q_factory',  title: '天工自转', desc: '铺设传送带或建造至少 3 台天工机器/发电桩', target: 3, reward: { iron: 16, copper: 12, science: 40 } },
  { id: 'q_tech',     title: '纪元演进', desc: '在天工科技树中研究至少 3 项核心科技', target: 3, reward: { credits: 200, chip: 4 } },
  { id: 'q_conquer',  title: '统御九州', desc: '打开九州星图 [M] 攻克或招降至少 1 座外部城池', target: 1, reward: { spirit_stone: 30, mech_core: 1, credits: 400 } },
];

// ============================================================================
// v3.0《第五境 · 深度生存模拟 × 巨构移山 · 巡天母舰》权威扩展目录（供全模块共享）
// ============================================================================

export const V30_BIONIC_IMPLANT_DEFS = Object.freeze({
  bionic_night_eye: Object.freeze({
    id: 'night_vision_eye', itemId: 'bionic_night_eye', name: '夜视灵瞳', icon: '瞳', slot: 'head',
    energyUse: 1.8, energyGen: 0, effects: { nightVision: true, nightVisionBonus: 5 },
    desc: '开启翠绿夜视灵瞳滤镜，驱散黑夜与矿洞暗影（视距 +5 格）并抵消黑暗恐惧。',
  }),
  bionic_exo_tendon: Object.freeze({
    id: 'exo_tendon', itemId: 'bionic_exo_tendon', name: '外骨骼肌腱', icon: '骨', slot: 'legs',
    energyUse: 1.5, energyGen: 0, effects: { speedMult: 1.15, meleeDmgMult: 1.14 },
    desc: '灵能伺服肌腱强化双腿爆发与近战发力，移速 +15%、近战 +14%。',
  }),
  bionic_em_shield: Object.freeze({
    id: 'em_deflector', itemId: 'bionic_em_shield', name: '电磁偏转盾', icon: '盾', slot: 'torso',
    energyUse: 0.4, energyGen: 0, effects: { rangedDeflect: 0.60 },
    desc: '待机态受远程弹幕/光束击中时自动偏转 60% 伤害。',
  }),
  bionic_stealth_dampener: Object.freeze({
    id: 'stealth_muffler', itemId: 'bionic_stealth_dampener', name: '潜行消音器', icon: '静', slot: 'legs',
    energyUse: 2.2, energyGen: 0, effects: { noiseMult: 0.45 },
    desc: '开启声波反向抵消场，脚步、近战与手工拆解声波半径降低 55%。',
  }),
  bionic_neural_overclock: Object.freeze({
    id: 'neural_overclock', itemId: 'bionic_neural_overclock', name: '神经超频', icon: '雷', slot: 'head',
    energyUse: 3.4, energyGen: 0, effects: { attackSpeedMult: 1.25, critChance: 0.10 },
    desc: '识海灵枢超频共振，攻速 +25%、暴击率 +10%、换弹与拆解耗时 -35%。',
  }),
  bionic_dantian_cell: Object.freeze({
    id: 'dantian_microcell', itemId: 'bionic_dantian_cell', name: '丹田微型核电池', icon: '核', slot: 'dantian',
    energyUse: 0, energyGen: 1.4, effects: { maxEnergyBonus: 60, regenPerSec: 1.4 },
    desc: '丹田内置 +60 点独立灵枢储能池并持续微幅蓄能，优先为全套赛博义体供能。',
  }),
  bionic_nano_hemostat: Object.freeze({
    id: 'nano_hemostat', itemId: 'bionic_nano_hemostat', name: '纳米止血腺', icon: '血', slot: 'torso',
    energyUse: 0.2, energyGen: 0, effects: { autoCureBleed: true, cooldown: 16 },
    desc: '监测到外伤流血时自动释放纳米凝血微粒瞬间止血并修复躯干完好度。',
  }),
  bionic_portable_furnace: Object.freeze({
    id: 'portable_furnace', itemId: 'bionic_portable_furnace', name: '便携灵能熔炉', icon: '火', slot: 'arms',
    energyUse: 2.0, energyGen: 0, effects: { frostbiteImmune: true, autoSmeltSec: 12 },
    desc: '随身小型灵脉热炉，寒冬恒温免疫冻伤并周期自动冶炼背包原矿。',
  }),
});

export const V30_WEAPON_MOD_DEFS = Object.freeze({
  mod_silencer: Object.freeze({
    id: 'mod_silencer', itemId: 'mod_silencer', name: '符文消音器', icon: '静', slot: 'muzzle',
    effects: { noiseMult: 0.25 },
    desc: '开火声波半径 -75%，潜行袭杀不引尸潮。',
  }),
  mod_ext_mag: Object.freeze({
    id: 'mod_ext_mag', itemId: 'mod_ext_mag', name: '扩容灵能弹匣', icon: '匣', slot: 'magazine',
    effects: { magMult: 1.60 },
    desc: '弹匣容量 +60%，减少交火换弹频次。',
  }),
  mod_accel_barrel: Object.freeze({
    id: 'mod_qi_barrel', itemId: 'mod_accel_barrel', name: '灵能加速管', icon: '管', slot: 'barrel',
    effects: { projSpeedMult: 1.30, dmgMult: 1.08 },
    desc: '电磁符文加速管，弹道速度 +30%、威力 +8%。',
  }),
  mod_rune_scope: Object.freeze({
    id: 'mod_rune_sight', itemId: 'mod_rune_scope', name: '符文灵目瞄具', icon: '靶', slot: 'optic',
    effects: { critBonus: 0.18 },
    desc: '锁定灵脉弱点，武器暴击率 +18%。',
  }),
  mod_qi_tassel: Object.freeze({
    id: 'mod_spirit_tassel', itemId: 'mod_qi_tassel', name: '聚灵剑穗', icon: '穗', slot: 'charm',
    effects: { qiOnHit: 4 },
    desc: '每次有效命中自动回复 +4 点灵气。',
  }),
});

export const V30_VEHICLE_MODULE_DEFS = Object.freeze({
  veh_chassis: Object.freeze({
    id: 'veh_chassis', itemId: 'veh_chassis', name: '战车玄铁车架', icon: '架', domain: 'ground',
    partRoles: ['chassis', 'wheel', 'driver_seat'], mass: 120, hp: 140, thrust: 0, cargo: 0, dps: 0,
    desc: '提供车体骨架、轮毂支撑与驾驶座承重底座。',
  }),
  veh_engine: Object.freeze({
    id: 'veh_engine', itemId: 'veh_engine', name: '灵石驱动引擎', icon: '驱', domain: 'ground',
    partRoles: ['spirit_engine', 'silent_drive', 'hover_array', 'battery_pack'], mass: 95, hp: 165, thrust: 250, powerGen: 16, cargo: 0, dps: 0,
    desc: '输出高扭矩灵能推力与车载电力，支持悬浮越障与高速碾压。',
  }),
  veh_armor: Object.freeze({
    id: 'veh_armor', itemId: 'veh_armor', name: '重装灵能装甲板', icon: '甲', domain: 'ground',
    partRoles: ['armor_plate', 'tread', 'headlight'], mass: 150, hp: 300, ramBonus: 0.30, lightRange: 270,
    desc: '强化战车结构耐久、前撞碾压威力与夜间探照光锥。',
  }),
  veh_turret: Object.freeze({
    id: 'veh_turret', itemId: 'veh_turret', name: '车载自动灵炮塔', icon: '炮', domain: 'ground',
    partRoles: ['auto_turret'], mass: 110, hp: 160, powerUse: 4, dmg: 34, range: 265,
    desc: '全向自动锁敌火控炮塔，行驶中自动压制周围敌群。',
  }),
  veh_cargo: Object.freeze({
    id: 'veh_cargo', itemId: 'veh_cargo', name: '大容量储物工坊舱', icon: '仓', domain: 'ground',
    partRoles: ['cargo_box', 'mobile_workshop'], mass: 100, hp: 175, cargoCap: 60, fieldRepair: true,
    desc: '扩展随行货箱载量并提供野外移动工坊自修能力。',
  }),
  rocket_module: Object.freeze({
    id: 'rocket_module', itemId: 'rocket_module', name: '破穹运载火箭模块', icon: '箭', domain: 'rocket',
    partRoles: ['rocket_payload'], mass: 500, payloadUnits: 2,
    desc: '装填至破穹运载发射井点火升空，向轨道船坞输送母舰建材。',
  }),
  ship_hull: Object.freeze({
    id: 'ship_hull', itemId: 'ship_hull', name: '母舰龙骨舰桥舱', icon: '舰', domain: 'orbital',
    partRoles: ['hull_keel', 'command_bridge'], hp: 320, combatPower: 90, crewSlots: 2,
    desc: '构成巡天母舰承力龙骨与星枢舰桥，统领全舰火控。',
  }),
  warp_engine: Object.freeze({
    id: 'warp_engine', itemId: 'warp_engine', name: '曲率引擎聚变堆', icon: '核', domain: 'orbital',
    partRoles: ['warp_drive', 'fusion_reactor'], hp: 280, powerGen: 100, warpPower: 1, combatPower: 75,
    desc: '供应全舰高能聚变电力并开启跨星域曲率跃迁航程。',
  }),
  orbital_lance: Object.freeze({
    id: 'orbital_lance', itemId: 'orbital_lance', name: '轨道光矛护盾舱', icon: '盾', domain: 'orbital',
    partRoles: ['shield_gen', 'bow_orbital_lance'], hp: 260, shieldCap: 450, lanceDmg: 420, combatPower: 140,
    desc: '提供星穹护盾与船首碎岳轨道光矛，主宰深空与大陆悬停支援。',
  }),
  bio_dome: Object.freeze({
    id: 'bio_dome', itemId: 'bio_dome', name: '生态修炼空投舱', icon: '舱', domain: 'orbital',
    partRoles: ['eco_farm_bay', 'cultivation_chamber', 'drop_pod_bay'], hp: 220, crewSlots: 2, dailyRice: 6, combatPower: 55,
    desc: '容纳活体门人驻舰修行、提供生态自持并支援空投登陆作战。',
  }),
});

// ============================================================================
// v3.2.3 全游戏唯一权威 8 大物品分类体系（背包 / 灵市 / 合成 / 工具统一归类）
// ============================================================================

export const ITEM_CATEGORY_ORDER = Object.freeze([
  'weapon_tool',
  'seed_crop',
  'consumable',
  'ore_material',
  'industry_war',
  'scroll_talisman',
  'bionic_vehicle',
  'relic_special',
]);

export const ITEM_CATEGORY_META = Object.freeze({
  weapon_tool: Object.freeze({
    id: 'weapon_tool',
    order: 1,
    label: '武器工具',
    shortTag: '武/具',
    color: '#e06c75',
    desc: '所有近战武器、枪械重炮、矿镐斧、灵锄、钓竿、战甲护具与武器改装件。',
  }),
  seed_crop: Object.freeze({
    id: 'seed_crop',
    order: 2,
    label: '种子农产',
    shortTag: '农',
    color: '#63c782',
    desc: '所有灵田种子、收获作物、鲜肉、灵泉锦鲤等农牧渔获。',
  }),
  consumable: Object.freeze({
    id: 'consumable',
    order: 3,
    label: '丹药医疗',
    shortTag: '丹/医',
    color: '#4ecdc4',
    desc: '仙膳熟食、末世罐头、聚气/筑基等丹药灵茶，以及绷带/止血/夹板/解毒等医疗品。',
  }),
  ore_material: Object.freeze({
    id: 'ore_material',
    order: 4,
    label: '矿石原料',
    shortTag: '矿/料',
    color: '#7aa2f7',
    desc: '灵木、青石、灵炭、玄铁/赤铜/原灵矿、纯化灵石、大理石与现代废料等基础原料。',
  }),
  industry_war: Object.freeze({
    id: 'industry_war',
    order: 5,
    label: '工业军备',
    shortTag: '工/军',
    color: '#e2b458',
    desc: '精铁锭、赤铜线、符篆芯片、聚灵电池、弹药、火炮/机甲/阵芯零件等加工件与军备。',
  }),
  scroll_talisman: Object.freeze({
    id: 'scroll_talisman',
    order: 6,
    label: '功法符箓',
    shortTag: '诀/符',
    color: '#b388ff',
    desc: '修仙法诀卷轴、传送符、召魔符、山灵安魂符与法阵符箓。',
  }),
  bionic_vehicle: Object.freeze({
    id: 'bionic_vehicle',
    order: 7,
    label: '义体载具',
    shortTag: '义/车',
    color: '#38bdf8',
    desc: '赛博灵枢义体模块、模块化陆行战车、破穹运载火箭与巡天母舰组件。',
  }),
  relic_special: Object.freeze({
    id: 'relic_special',
    order: 8,
    label: '奇珍秘宝',
    shortTag: '珍',
    color: '#f59e0b',
    desc: '玄晶龙鳞、虚空结晶、山灵遗物、秘境奇珍、佩饰法宝与宗门通宝信物。',
  }),
});

// 全量 ITEMS 与核心专精 TOOLS 显式 1:1 归类表
export const ITEM_CATEGORY_MAP = Object.freeze({
  // 1) weapon_tool（专精工具、武器改装件与麻醉镖）
  tool_pick: 'weapon_tool',
  tool_axe: 'weapon_tool',
  tool_hoe: 'weapon_tool',
  tool_fish: 'weapon_tool',
  tranq_dart: 'weapon_tool',
  mod_silencer: 'weapon_tool',
  mod_ext_mag: 'weapon_tool',
  mod_accel_barrel: 'weapon_tool',
  mod_rune_scope: 'weapon_tool',
  mod_qi_tassel: 'weapon_tool',

  // 2) seed_crop（种子农产、鲜肉与渔获）
  seed_rice: 'seed_crop',
  seed_lingzhi: 'seed_crop',
  seed_cyberwheat: 'seed_crop',
  seed_icelotus: 'seed_crop',
  seed_bloodginseng: 'seed_crop',
  seed_peach: 'seed_crop',
  seed_starflower: 'seed_crop',
  seed_quantumshroom: 'seed_crop',
  fertilizer: 'seed_crop',
  rice: 'seed_crop',
  lingzhi: 'seed_crop',
  cyberwheat: 'seed_crop',
  icelotus: 'seed_crop',
  bloodginseng: 'seed_crop',
  peach_fruit: 'seed_crop',
  star_flower: 'seed_crop',
  quantum_shroom: 'seed_crop',
  meat: 'seed_crop',
  fish: 'seed_crop',
  dragon_koi: 'seed_crop',

  // 3) consumable（丹药、医疗品、仙膳熟食与罐头）
  ration: 'consumable',
  spirit_meal: 'consumable',
  spirit_jerky: 'consumable',
  star_cake: 'consumable',
  quantum_stew: 'consumable',
  cyber_noodles: 'consumable',
  spirit_wine: 'consumable',
  dried_lingzhi: 'consumable',
  iced_americano_qi: 'consumable',
  festival_cake: 'consumable',
  bandage: 'consumable',
  antibiotic: 'consumable',
  mech_repair_kit: 'consumable',
  hemostatic_bandage: 'consumable',
  antiseptic_elixir: 'consumable',
  bone_splint: 'consumable',
  meridian_salve: 'consumable',
  pill_qi: 'consumable',
  pill_foundation: 'consumable',
  pill_nine_turn: 'consumable',
  peach_elixir: 'consumable',
  star_tea: 'consumable',
  dragon_pill: 'consumable',
  void_tonic: 'consumable',
  jade_incense: 'consumable',
  pill_sanity: 'consumable',
  sky_lantern: 'consumable',

  // 4) ore_material（基础矿石与自然原料）
  wood: 'ore_material',
  stone: 'ore_material',
  coal: 'ore_material',
  iron_ore: 'ore_material',
  copper_ore: 'ore_material',
  spirit_ore: 'ore_material',
  spirit_stone: 'ore_material',
  scrap: 'ore_material',

  // 5) industry_war（冶炼精材、工业加工件、阵芯零件与军备弹药）
  iron: 'industry_war',
  copper: 'industry_war',
  alloy_plate: 'industry_war',
  chip: 'industry_war',
  battery: 'industry_war',
  ammo: 'industry_war',
  war_gear: 'industry_war',
  siege_kit: 'industry_war',
  army_armor: 'industry_war',
  army_rifle: 'industry_war',
  siege_ram_crate: 'industry_war',
  siege_cannon_crate: 'industry_war',
  mech_core: 'industry_war',
  shield_core: 'industry_war',
  formation_patch_box: 'industry_war',
  resonance_core: 'industry_war',
  copper_wire: 'industry_war',
  circuit_board: 'industry_war',
  steel_bearing: 'industry_war',
  servo_motor: 'industry_war',
  power_cell: 'industry_war',
  vein_microchip: 'industry_war',

  // 6) scroll_talisman（功法卷轴与法阵符箓）
  scroll_fireball: 'scroll_talisman',
  scroll_sword_rain: 'scroll_talisman',
  scroll_heal_array: 'scroll_talisman',
  scroll_lightning: 'scroll_talisman',
  scroll_meteor: 'scroll_talisman',
  scroll_star_domain: 'scroll_talisman',
  boss_talisman: 'scroll_talisman',
  mountain_charm: 'scroll_talisman',

  // 7) bionic_vehicle（赛博义体模块、战车/火箭/巡天母舰组件）
  bionic_night_eye: 'bionic_vehicle',
  bionic_exo_tendon: 'bionic_vehicle',
  bionic_em_shield: 'bionic_vehicle',
  bionic_stealth_dampener: 'bionic_vehicle',
  bionic_neural_overclock: 'bionic_vehicle',
  bionic_dantian_cell: 'bionic_vehicle',
  bionic_nano_hemostat: 'bionic_vehicle',
  bionic_portable_furnace: 'bionic_vehicle',
  veh_chassis: 'bionic_vehicle',
  veh_engine: 'bionic_vehicle',
  veh_armor: 'bionic_vehicle',
  veh_turret: 'bionic_vehicle',
  veh_cargo: 'bionic_vehicle',
  rocket_module: 'bionic_vehicle',
  ship_hull: 'bionic_vehicle',
  warp_engine: 'bionic_vehicle',
  orbital_lance: 'bionic_vehicle',
  bio_dome: 'bionic_vehicle',

  // 8) relic_special（玄晶龙鳞、虚空结晶、山灵遗物、秘境奇珍与信物通宝）
  credits: 'relic_special',
  science: 'relic_special',
  dragon_scale: 'relic_special',
  void_crystal: 'relic_special',
  realm_core: 'relic_special',
  guardian_essence: 'relic_special',
  void_pearl: 'relic_special',
  leather: 'ore_material',
  // === v3.7.0 山海田园 139 项新物品 1:1 归类映射 ===
  ...PASTORAL_ITEM_CATEGORY_MAP,
  ...KITCHEN_CATEGORIES,
  // === v3.8.0 狩猎与畜牧物品分类 ===
  ...RANCH_ITEM_CATEGORY_MAP,
  ...FORTRESS_ITEM_CATEGORY_MAP,
});

// 跨模块 ID 快捷索引（涵盖 anatomy 义体 ID、scavengeMod 改装件 ID、vehicles 网格部件角色、核心采集工具）
const _EXTRA_CATEGORY_INDEX = (() => {
  const map = Object.create(null);
  for (const toolId of ['tool_pick', 'tool_hoe', 'tool_fish', 'tool_axe', 'tool_tranq', 'tool_belt']) {
    map[toolId] = 'weapon_tool';
  }
  for (const [k, def] of Object.entries(V30_BIONIC_IMPLANT_DEFS)) {
    map[k] = 'bionic_vehicle';
    if (def?.id) map[def.id] = 'bionic_vehicle';
  }
  for (const [k, def] of Object.entries(V30_WEAPON_MOD_DEFS)) {
    map[k] = 'weapon_tool';
    if (def?.id) map[def.id] = 'weapon_tool';
  }
  for (const [k, def] of Object.entries(V30_VEHICLE_MODULE_DEFS)) {
    map[k] = 'bionic_vehicle';
    if (def?.id) map[def.id] = 'bionic_vehicle';
    if (Array.isArray(def?.partRoles)) {
      for (const role of def.partRoles) map[role] = 'bionic_vehicle';
    }
  }
  for (const rockId of MOUNTAIN_ROCK_TYPES) {
    if (!map[rockId]) map[rockId] = 'ore_material';
  }
  for (const veinId of Object.keys(MINEABLE_VEIN_OUTPUTS)) {
    if (!map[veinId]) map[veinId] = 'ore_material';
  }
  return Object.freeze(map);
})();

const _LEGACY_CAT_TO_V323 = Object.freeze({
  weapon: 'weapon_tool',
  armor: 'weapon_tool',
  tool: 'weapon_tool',
  mod: 'weapon_tool',
  seed: 'seed_crop',
  crop: 'seed_crop',
  food: 'consumable',
  med: 'consumable',
  pill: 'consumable',
  ore: 'ore_material',
  mat: 'ore_material',
  tech: 'industry_war',
  combat: 'industry_war',
  part: 'industry_war',
  scroll: 'scroll_talisman',
  boss: 'scroll_talisman',
  bionic: 'bionic_vehicle',
  vehicle: 'bionic_vehicle',
  orbital: 'bionic_vehicle',
  relic: 'relic_special',
  currency: 'relic_special',
});

const _RECIPE_BY_ID = (() => {
  const map = Object.create(null);
  for (const r of RECIPES) {
    if (r && typeof r.id === 'string') map[r.id] = r;
  }
  return Object.freeze(map);
})();

/**
 * 权威物品分类查询函数：将任意物品 ID、装备 ID、工具 ID、功法卷轴 ID、义体/战车部件 ID 或背包槽位对象
 * 精准映射至 8 大分类之一（ITEM_CATEGORY_ORDER）。
 */
export function getItemCategory(itemId) {
  if (itemId && typeof itemId === 'object') {
    const slotType = typeof itemId.type === 'string' ? itemId.type : '';
    const innerId = typeof itemId.id === 'string'
      ? itemId.id
      : (typeof itemId.itemId === 'string' ? itemId.itemId : '');
    if (slotType === 'tool' || slotType === 'weapon' || slotType === 'armor') return 'weapon_tool';
    if (slotType === 'relic') return 'relic_special';
    if (slotType === 'scroll') return 'scroll_talisman';
    if (slotType === 'build') return 'industry_war';
    if (innerId) return getItemCategory(innerId);
    if (typeof itemId.cat === 'string' && Object.prototype.hasOwnProperty.call(_LEGACY_CAT_TO_V323, itemId.cat)) {
      return _LEGACY_CAT_TO_V323[itemId.cat];
    }
    return 'ore_material';
  }
  if (typeof itemId !== 'string' || !itemId) return 'ore_material';

  if (Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_MAP, itemId)) {
    return ITEM_CATEGORY_MAP[itemId];
  }
  if (EQUIPMENT.weapons && Object.prototype.hasOwnProperty.call(EQUIPMENT.weapons, itemId)) {
    return 'weapon_tool';
  }
  if (EQUIPMENT.armors && Object.prototype.hasOwnProperty.call(EQUIPMENT.armors, itemId)) {
    return 'weapon_tool';
  }
  if (EQUIPMENT.relics && Object.prototype.hasOwnProperty.call(EQUIPMENT.relics, itemId)) {
    return 'relic_special';
  }
  if (Object.prototype.hasOwnProperty.call(SKILL_SCROLLS, itemId)) {
    return 'scroll_talisman';
  }
  if (Object.prototype.hasOwnProperty.call(_EXTRA_CATEGORY_INDEX, itemId)) {
    return _EXTRA_CATEGORY_INDEX[itemId];
  }
  if (Object.prototype.hasOwnProperty.call(CROPS, itemId)) {
    return 'seed_crop';
  }
  if (Object.prototype.hasOwnProperty.call(BUILDINGS, itemId)) {
    return 'industry_war';
  }

  // 前缀兜底（供扩展/动态道具使用）
  if (itemId.startsWith('tool_') || itemId.startsWith('mod_')) return 'weapon_tool';
  if (itemId.startsWith('seed_')) return 'seed_crop';
  if (itemId.startsWith('pill_')) return 'consumable';
  if (itemId.startsWith('scroll_') || itemId.endsWith('_talisman') || itemId.endsWith('_charm')) return 'scroll_talisman';
  if (itemId.startsWith('bionic_') || itemId.startsWith('veh_')) return 'bionic_vehicle';

  return 'relic_special';
}

export function getItemCategoryMeta(itemId) {
  const cat = Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_META, itemId)
    ? itemId
    : getItemCategory(itemId);
  return ITEM_CATEGORY_META[cat] || ITEM_CATEGORY_META.ore_material;
}

/**
 * 权威配方分类查询函数：接受 RECIPES 条目对象或配方 ID 字符串，
 * 优先按主产物 ID 映射至 8 大分类之一，与物品分类体系 100% 一致。
 */
export function getRecipeCategory(recipe) {
  if (!recipe) return 'industry_war';
  if (typeof recipe === 'string') {
    if (Object.prototype.hasOwnProperty.call(_RECIPE_BY_ID, recipe)) {
      return getRecipeCategory(_RECIPE_BY_ID[recipe]);
    }
    return getItemCategory(recipe);
  }
  if (typeof recipe !== 'object') return 'industry_war';

  if (recipe.out && typeof recipe.out === 'object') {
    const outKeys = Object.keys(recipe.out);
    if (outKeys.length > 0) {
      return getItemCategory(outKeys[0]);
    }
  }
  if (typeof recipe.itemId === 'string' && recipe.itemId) {
    return getItemCategory(recipe.itemId);
  }
  if (typeof recipe.cat === 'string' && Object.prototype.hasOwnProperty.call(_LEGACY_CAT_TO_V323, recipe.cat)) {
    return _LEGACY_CAT_TO_V323[recipe.cat];
  }
  return 'industry_war';
}

/**
 * 权威武器特性判定：仅当武器在 EQUIPMENT.weapons 中显式声明 traits 包含对应特性时返回 true
 * （普通近战剑/枪械 traits 均为空数组，绝不越权挖矿或砍树）。
 */
export function weaponHasTrait(weaponId, trait) {
  if (typeof weaponId !== 'string' || typeof trait !== 'string' || !weaponId || !trait) return false;
  if (!EQUIPMENT.weapons || !Object.prototype.hasOwnProperty.call(EQUIPMENT.weapons, weaponId)) return false;
  const traits = EQUIPMENT.weapons[weaponId]?.traits;
  return Array.isArray(traits) && traits.includes(trait);
}

/**
 * 权威多格建筑尺寸查询（默认 1×1，如 sect_palace 3×3 / alchemy_hall 2×2 / beast_pen 3×2 等）
 */
export function getBuildingFootprint(bId) {
  if (typeof bId !== 'string' || !bId || !Object.prototype.hasOwnProperty.call(BUILDINGS, bId)) {
    return { w: 1, h: 1 };
  }
  const def = BUILDINGS[bId];
  const w = Number.isInteger(def?.sizeW) && def.sizeW > 0 ? def.sizeW : 1;
  const h = Number.isInteger(def?.sizeH) && def.sizeH > 0 ? def.sizeH : 1;
  return { w, h };
}

// 模块启动自检：断言全量 ITEMS / TOOLS / EQUIPMENT / BEAST_SPECIES / BUILDINGS / RECIPES 100% 合规且均有中文用途说明
for (const [id, def] of Object.entries(ITEMS)) {
  if (!Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_MAP, id)) {
    throw new Error(`[config] ITEMS["${id}"] missing explicit entry in ITEM_CATEGORY_MAP`);
  }
  const cat = getItemCategory(id);
  if (!Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_META, cat)) {
    throw new Error(`[config] ITEMS["${id}"] resolved to unknown category "${cat}"`);
  }
  if (typeof def?.desc !== 'string' || def.desc.trim().length < 4) {
    throw new Error(`[config] ITEMS["${id}"] missing valid Chinese desc`);
  }
}
for (const [id, def] of Object.entries(TOOLS)) {
  if (ITEM_CATEGORY_MAP[id] !== 'weapon_tool' || getItemCategory(id) !== 'weapon_tool') {
    throw new Error(`[config] TOOLS["${id}"] must map to weapon_tool`);
  }
  if (typeof def?.desc !== 'string' || def.desc.trim().length < 4) {
    throw new Error(`[config] TOOLS["${id}"] missing valid Chinese desc`);
  }
}
for (const [id, mappedCat] of Object.entries(ITEM_CATEGORY_MAP)) {
  if (!Object.prototype.hasOwnProperty.call(ITEMS, id) && !Object.prototype.hasOwnProperty.call(TOOLS, id)) {
    throw new Error(`[config] ITEM_CATEGORY_MAP["${id}"] references unknown item/tool`);
  }
  if (!Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_META, mappedCat)) {
    throw new Error(`[config] ITEM_CATEGORY_MAP["${id}"] maps to unknown category "${mappedCat}"`);
  }
}
for (const group of ['weapons', 'armors', 'relics']) {
  for (const [id, def] of Object.entries(EQUIPMENT[group] || {})) {
    const cat = getItemCategory(id);
    if (!Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_META, cat)) {
      throw new Error(`[config] EQUIPMENT.${group}["${id}"] resolved to unknown category "${cat}"`);
    }
    if (group === 'weapons' && !Array.isArray(def?.traits)) {
      throw new Error(`[config] EQUIPMENT.weapons["${id}"] missing explicit traits array`);
    }
    if (typeof def?.desc !== 'string' || def.desc.trim().length < 4) {
      throw new Error(`[config] EQUIPMENT.${group}["${id}"] missing valid desc`);
    }
  }
}
for (const [spId, sp] of Object.entries(BEAST_SPECIES)) {
  if (!Object.hasOwn(CARCASS_BUTCHER_YIELDS, sp.carcassType) || !Object.hasOwn(ITEMS, sp.carcassType)) {
    throw new Error(`[config] BEAST_SPECIES["${spId}"] invalid carcassType "${sp.carcassType}"`);
  }
  if (sp.tameMode !== 'peaceful' && sp.tameMode !== 'knockout') {
    throw new Error(`[config] BEAST_SPECIES["${spId}"] invalid tameMode "${sp.tameMode}"`);
  }
  if (typeof sp.maxTorpor !== 'number' || !Number.isFinite(sp.maxTorpor) || sp.maxTorpor < 50) {
    throw new Error(`[config] BEAST_SPECIES["${spId}"] invalid maxTorpor`);
  }
  if (!Object.prototype.hasOwnProperty.call(ITEMS, sp.favFood) || !Object.prototype.hasOwnProperty.call(ITEMS, sp.premiumFood)) {
    throw new Error(`[config] BEAST_SPECIES["${spId}"] favFood/premiumFood missing from ITEMS`);
  }
}
for (const [bId, bDef] of Object.entries(BUILDINGS)) {
  if (bDef.sizeW !== undefined && (!Number.isInteger(bDef.sizeW) || bDef.sizeW < 1)) {
    throw new Error(`[config] BUILDINGS["${bId}"] invalid sizeW`);
  }
  if (bDef.sizeH !== undefined && (!Number.isInteger(bDef.sizeH) || bDef.sizeH < 1)) {
    throw new Error(`[config] BUILDINGS["${bId}"] invalid sizeH`);
  }
  for (const costItem of Object.keys(bDef.cost || {})) {
    if (!Object.prototype.hasOwnProperty.call(ITEMS, costItem)) {
      throw new Error(`[config] BUILDINGS["${bId}"].cost["${costItem}"] missing from ITEMS`);
    }
  }
  if (typeof bDef?.desc !== 'string' || bDef.desc.trim().length < 4) {
    throw new Error(`[config] BUILDINGS["${bId}"] missing valid desc`);
  }
}
for (const r of RECIPES) {
  const cat = getRecipeCategory(r);
  if (!Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_META, cat)) {
    throw new Error(`[config] RECIPES["${r?.id}"] resolved to unknown category "${cat}"`);
  }
  if (typeof r?.desc !== 'string' || r.desc.trim().length < 4) {
    throw new Error(`[config] RECIPES["${r?.id}"] missing valid desc`);
  }
}

// 牧场和地宫配方使用合并后的实际单价，调价时也须保持产物总价严格低于原料总价。
function recipeValue(parts) {
  return Object.entries(parts).reduce((sum, [id, qty]) => sum + ITEMS[id]?.price * qty, 0);
}
for (const recipe of [...RANCH_RECIPES, ...FORTRESS_RECIPES]) {
  const input = recipeValue(recipe.in);
  const output = recipeValue(recipe.out);
  if (!Number.isFinite(input) || !Number.isFinite(output) || output >= input) {
    throw new Error(`[config] RECIPES["${recipe.id}"] invalid value: ${output} out, ${input} in`);
  }
}
