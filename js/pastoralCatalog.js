// 山海田园物产大全（v3.7.0）— 139 项原创田园物产、24 种四季复收作物、10 台田园神器与工坊/晶簇/垂钓/采集/仙膳增益目录
// 100% 原创国风仙侠×田园命名，零系统 Emoji，严格满足反套利定价与 8 大物品分类契约。

// ============================================================================
// 1. 24 种四季作物（PASTORAL_CROPS）
// ============================================================================
export const PASTORAL_CROPS = {
  // === 春季作物 (6) ===
  turnip_jade: {
    id: 'turnip_jade', name: '灵玉萝卜', seedId: 'seed_turnip_jade',
    seasons: ['spring'], growTime: 26, yieldItem: 'turnip_jade', yieldMin: 2, yieldMax: 3,
    color: '#c7f0d2', cropGroup: 'veg',
  },
  green_bean: {
    id: 'green_bean', name: '青云架豆', seedId: 'seed_green_bean',
    seasons: ['spring'], growTime: 38, regrowTime: 18, yieldItem: 'green_bean', yieldMin: 2, yieldMax: 4,
    color: '#4ea854', cropGroup: 'veg',
  },
  cauliflower_jade: {
    id: 'cauliflower_jade', name: '碧玉花椰菜', seedId: 'seed_cauliflower_jade',
    seasons: ['spring'], growTime: 56, yieldItem: 'cauliflower_jade', yieldMin: 1, yieldMax: 2,
    color: '#e6f5dc', cropGroup: 'veg',
  },
  spring_berry: {
    id: 'spring_berry', name: '朱露草莓', seedId: 'seed_spring_berry',
    seasons: ['spring'], growTime: 44, regrowTime: 22, yieldItem: 'spring_berry', yieldMin: 2, yieldMax: 3,
    color: '#e64965', cropGroup: 'fruit',
  },
  spring_potato: {
    id: 'spring_potato', name: '玉兰春薯', seedId: 'seed_spring_potato',
    seasons: ['spring'], growTime: 34, yieldItem: 'spring_potato', yieldMin: 2, yieldMax: 4,
    color: '#cfa36e', cropGroup: 'veg',
  },
  jade_garlic: {
    id: 'jade_garlic', name: '青灵香蒜', seedId: 'seed_jade_garlic',
    seasons: ['spring'], growTime: 28, yieldItem: 'jade_garlic', yieldMin: 2, yieldMax: 3,
    color: '#efe7d6', cropGroup: 'veg',
  },

  // === 夏季作物 (6) ===
  sun_melon: {
    id: 'sun_melon', name: '玄阳甜瓜', seedId: 'seed_sun_melon',
    seasons: ['summer'], growTime: 58, yieldItem: 'sun_melon', yieldMin: 1, yieldMax: 2,
    color: '#f79c84', cropGroup: 'fruit',
  },
  flame_pepper: {
    id: 'flame_pepper', name: '赤焰灵椒', seedId: 'seed_flame_pepper',
    seasons: ['summer'], growTime: 36, regrowTime: 18, yieldItem: 'flame_pepper', yieldMin: 2, yieldMax: 4,
    color: '#e8453c', cropGroup: 'veg',
  },
  star_blueberry: {
    id: 'star_blueberry', name: '星露蓝莓', seedId: 'seed_star_blueberry',
    seasons: ['summer'], growTime: 50, regrowTime: 20, yieldItem: 'star_blueberry', yieldMin: 3, yieldMax: 5,
    color: '#5b82e8', cropGroup: 'fruit',
  },
  golden_corn: {
    id: 'golden_corn', name: '金穗灵玉蜀黍', seedId: 'seed_golden_corn',
    seasons: ['summer', 'autumn'], growTime: 52, regrowTime: 22, yieldItem: 'golden_corn', yieldMin: 2, yieldMax: 4,
    color: '#f2c94c', cropGroup: 'grain',
  },
  crimson_tomato: {
    id: 'crimson_tomato', name: '赤炎番茄', seedId: 'seed_crimson_tomato',
    seasons: ['summer'], growTime: 42, regrowTime: 18, yieldItem: 'crimson_tomato', yieldMin: 2, yieldMax: 4,
    color: '#e03e3e', cropGroup: 'veg',
  },
  sun_flower: {
    id: 'sun_flower', name: '金阳灵葵', seedId: 'seed_sun_flower',
    seasons: ['summer', 'autumn'], growTime: 40, yieldItem: 'sun_flower', yieldMin: 1, yieldMax: 2,
    color: '#f5b82e', cropGroup: 'flower',
  },

  // === 秋季作物 (6) ===
  jade_pumpkin: {
    id: 'jade_pumpkin', name: '碧玉金瓜', seedId: 'seed_jade_pumpkin',
    seasons: ['autumn'], growTime: 60, yieldItem: 'jade_pumpkin', yieldMin: 1, yieldMax: 2,
    color: '#e67e22', cropGroup: 'veg',
  },
  purple_eggplant: {
    id: 'purple_eggplant', name: '玉露紫茄', seedId: 'seed_purple_eggplant',
    seasons: ['autumn'], growTime: 36, regrowTime: 20, yieldItem: 'purple_eggplant', yieldMin: 2, yieldMax: 3,
    color: '#8854c0', cropGroup: 'veg',
  },
  frost_cranberry: {
    id: 'frost_cranberry', name: '霜红蔓越莓', seedId: 'seed_frost_cranberry',
    seasons: ['autumn'], growTime: 46, regrowTime: 20, yieldItem: 'frost_cranberry', yieldMin: 3, yieldMax: 5,
    color: '#c92a49', cropGroup: 'fruit',
  },
  violet_grape: {
    id: 'violet_grape', name: '紫藤仙葡萄', seedId: 'seed_violet_grape',
    seasons: ['autumn'], growTime: 44, regrowTime: 18, yieldItem: 'violet_grape', yieldMin: 2, yieldMax: 4,
    color: '#9b59b6', cropGroup: 'fruit',
  },
  honey_yam: {
    id: 'honey_yam', name: '金桂蜜薯', seedId: 'seed_honey_yam',
    seasons: ['autumn'], growTime: 44, yieldItem: 'honey_yam', yieldMin: 2, yieldMax: 3,
    color: '#c47451', cropGroup: 'veg',
  },
  autumn_bokchoy: {
    id: 'autumn_bokchoy', name: '翠玉灵菘', seedId: 'seed_autumn_bokchoy',
    seasons: ['autumn'], growTime: 26, yieldItem: 'autumn_bokchoy', yieldMin: 2, yieldMax: 4,
    color: '#6ec47e', cropGroup: 'veg',
  },

  // === 冬季与奇珍作物 (6) ===
  winter_root: {
    id: 'winter_root', name: '冰晶冬根', seedId: 'seed_winter_root',
    seasons: ['winter'], growTime: 36, yieldItem: 'winter_root', yieldMin: 2, yieldMax: 3,
    color: '#8ecae6', cropGroup: 'veg',
  },
  frost_plum: {
    id: 'frost_plum', name: '霜雪灵梅', seedId: 'seed_frost_plum',
    seasons: ['winter', 'spring'], growTime: 48, regrowTime: 24, yieldItem: 'frost_plum', yieldMin: 2, yieldMax: 3,
    color: '#f284b6', cropGroup: 'fruit',
  },
  ancient_immortal_fruit: {
    id: 'ancient_immortal_fruit', name: '太古仙果', seedId: 'seed_ancient_immortal_fruit',
    seasons: ['spring', 'summer', 'autumn'], growTime: 96, regrowTime: 36, yieldItem: 'ancient_immortal_fruit', yieldMin: 1, yieldMax: 2,
    color: '#5ec8e5', cropGroup: 'fruit',
  },
  void_starfruit: {
    id: 'void_starfruit', name: '虚空星果', seedId: 'seed_void_starfruit',
    seasons: ['summer', 'autumn'], growTime: 78, yieldItem: 'void_starfruit', yieldMin: 1, yieldMax: 2,
    color: '#f9d65c', cropGroup: 'fruit',
  },
  spirit_tea_leaf: {
    id: 'spirit_tea_leaf', name: '云雾灵茶', seedId: 'seed_spirit_tea_leaf',
    seasons: ['spring', 'summer', 'autumn'], growTime: 46, regrowTime: 16, yieldItem: 'spirit_tea_leaf', yieldMin: 2, yieldMax: 4,
    color: '#52b788', cropGroup: 'tea',
  },
  sweet_gem_berry: {
    id: 'sweet_gem_berry', name: '七彩灵晶果', seedId: 'seed_sweet_gem_berry',
    seasons: ['autumn'], growTime: 92, yieldItem: 'sweet_gem_berry', yieldMin: 1, yieldMax: 1,
    color: '#e76f9a', cropGroup: 'fruit',
  },
};

// ============================================================================
// 2. 139 项山海田园新物品（PASTORAL_ITEMS）
//    24 种子 + 24 作物 + 3 灵肥 + 16 采集树蜜 + 10 牧场物产
//  + 16 工坊精加工 + 16 水产灵鱼 + 18 宝石晶簇古物 + 12 仙膳料理 = 139 项
// ============================================================================
export const PASTORAL_ITEMS = {
  // --- 24 项四季新种子 ---
  seed_turnip_jade: {
    name: '灵玉萝卜种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'turnip_jade', seasons: ['spring'], price: 6,
    desc: '春季快熟灵蔬种子（约26秒成熟），收获2~3份【灵玉萝卜】，开春周转灵币与煲汤首选。',
  },
  seed_green_bean: {
    name: '青云架豆种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'green_bean', seasons: ['spring'], price: 14,
    desc: '春季藤架复收种子（初熟38秒，每18秒复收），一次播种可持续收获【青云架豆】。',
  },
  seed_cauliflower_jade: {
    name: '碧玉花椰菜种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'cauliflower_jade', seasons: ['spring'], price: 24,
    desc: '春季高价大颗灵蔬种子（约56秒成熟），收获【碧玉花椰菜】，腌制或出货收益极高。',
  },
  seed_spring_berry: {
    name: '朱露草莓种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'spring_berry', seasons: ['spring'], price: 26,
    desc: '春季珍果复收种子（初熟44秒，每22秒复收），所产【朱露草莓】极宜酿果酒与制果酱。',
  },
  seed_spring_potato: {
    name: '玉兰春薯种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'spring_potato', seasons: ['spring'], price: 12,
    desc: '春季高产根茎种子（约34秒成熟），单株可挖出2~4枚【玉兰春薯】，焗薯大餐必备主料。',
  },
  seed_jade_garlic: {
    name: '青灵香蒜种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'jade_garlic', seasons: ['spring'], price: 10,
    desc: '春季辛香灵植种子（约28秒成熟），收获【青灵香蒜】，烹饪提鲜与酿清灵汁皆宜。',
  },
  seed_sun_melon: {
    name: '玄阳甜瓜种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'sun_melon', seasons: ['summer'], price: 28,
    desc: '夏季盛果种子（约58秒成熟），结出饱满甘甜的【玄阳甜瓜】，酿制陈酿灵果酒价值惊人。',
  },
  seed_flame_pepper: {
    name: '赤焰灵椒种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'flame_pepper', seasons: ['summer'], price: 14,
    desc: '夏季复收辛辣种子（初熟36秒，每18秒复收），收获【赤焰灵椒】，可腌菜或入膳提速。',
  },
  seed_star_blueberry: {
    name: '星露蓝莓种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'star_blueberry', seasons: ['summer'], price: 24,
    desc: '夏季高产复收浆果种（初熟50秒，每20秒复收3~5枚），【星露蓝莓】是盛夏稳健摇钱树。',
  },
  seed_golden_corn: {
    name: '金穗灵玉蜀黍种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'golden_corn', seasons: ['summer', 'autumn'], price: 26,
    desc: '跨夏秋两季复收灵谷种（初熟52秒，每22秒复收），省种省心，可持续收获【金穗灵玉蜀黍】。',
  },
  seed_crimson_tomato: {
    name: '赤炎番茄种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'crimson_tomato', seasons: ['summer'], price: 16,
    desc: '夏季复收果蔬种（初熟42秒，每18秒复收），【赤炎番茄】可制清灵汁、腌菜与鲜汤。',
  },
  seed_sun_flower: {
    name: '金阳灵葵种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'sun_flower', seasons: ['summer', 'autumn'], price: 18,
    desc: '跨夏秋灵花种子（约40秒绽放），种在【灵花蜂箱】旁可大幅提升花蜜品质并产【金阳灵葵】。',
  },
  seed_jade_pumpkin: {
    name: '碧玉金瓜种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'jade_pumpkin', seasons: ['autumn'], price: 32,
    desc: '秋季重磅灵瓜种子（约60秒成熟），收获【碧玉金瓜】，炖金瓜浓汤或出货皆可赚大钱。',
  },
  seed_purple_eggplant: {
    name: '玉露紫茄种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'purple_eggplant', seasons: ['autumn'], price: 12,
    desc: '秋季复收灵蔬种子（初熟36秒，每20秒复收），连茬产出【玉露紫茄】，适合腌坛加工。',
  },
  seed_frost_cranberry: {
    name: '霜红蔓越莓种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'frost_cranberry', seasons: ['autumn'], price: 30,
    desc: '秋季高产复收浆果种（初熟46秒，每20秒复收3~5枚），【霜红蔓越莓】极宜制果干与果酱。',
  },
  seed_violet_grape: {
    name: '紫藤仙葡萄种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'violet_grape', seasons: ['autumn'], price: 20,
    desc: '秋季架藤复收灵果种（初熟44秒，每18秒复收），【紫藤仙葡萄】是酿造灵果酒的绝配。',
  },
  seed_honey_yam: {
    name: '金桂蜜薯种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'honey_yam', seasons: ['autumn'], price: 16,
    desc: '秋季甘甜块根种子（约44秒成熟），收获【金桂蜜薯】，是烹制蜜汁金桂薯的核心食材。',
  },
  seed_autumn_bokchoy: {
    name: '翠玉灵菘种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'autumn_bokchoy', seasons: ['autumn'], price: 10,
    desc: '秋季速生嫩蔬种子（约26秒成熟），短周期收获2~4株【翠玉灵菘】，最宜秋末抢收。',
  },
  seed_winter_root: {
    name: '冰晶冬根种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'winter_root', seasons: ['winter'], price: 14,
    desc: '耐寒冬季灵根种子（约36秒成熟），寒冬照常生长产出【冰晶冬根】，可煮暖冬灵姜茶。',
  },
  seed_frost_plum: {
    name: '霜雪灵梅种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'frost_plum', seasons: ['winter', 'spring'], price: 26,
    desc: '冬春两季傲雪复收灵果种（初熟48秒，每24秒复收），收获清香【霜雪灵梅】并可护蜂箱酿蜜。',
  },
  seed_ancient_immortal_fruit: {
    name: '太古仙果种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'ancient_immortal_fruit', seasons: ['spring', 'summer', 'autumn'], price: 140,
    desc: '由太古灵种化石复原的传世仙种（初熟96秒，每36秒复收），春夏秋连结稀世【太古仙果】！',
  },
  seed_void_starfruit: {
    name: '虚空星果种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'void_starfruit', seasons: ['summer', 'autumn'], price: 96,
    desc: '夏秋稀世灵果种子（约78秒成熟），结出璀璨【虚空星果】，酿酒与九珍琼宴无上主材。',
  },
  seed_spirit_tea_leaf: {
    name: '云雾灵茶种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'spirit_tea_leaf', seasons: ['spring', 'summer', 'autumn'], price: 22,
    desc: '三季常青茶树种（初熟46秒，每16秒复收嫩芽），【云雾灵茶】投入酿酒桶可制青云玉露茶。',
  },
  seed_sweet_gem_berry: {
    name: '七彩灵晶果种', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'sweet_gem_berry', seasons: ['autumn'], price: 120,
    desc: '秋季传说奇珍种子（约92秒成熟），孕育价值连城的【七彩灵晶果】，出货或供奉皆宜。',
  },

  // --- 24 项四季新收获作物 ---
  turnip_jade: {
    name: '灵玉萝卜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 16, hunger: 18, hp: 6,
    desc: '春季脆嫩灵蔬，生食清爽回饱食，可入百味蜜饯坛腌制或烹制碧玉时蔬汤。',
  },
  green_bean: {
    name: '青云架豆', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 18, hunger: 16, sanity: 5,
    desc: '春藤多茬收获的清甜嫩豆，可批量榨百草清灵汁、腌菜或作日常灵粮。',
  },
  cauliflower_jade: {
    name: '碧玉花椰菜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 62, hunger: 34, hp: 18,
    desc: '春季硕大饱满的碧玉灵蔬，单颗价值颇高，放入蜜饯坛或酒桶可进一步增值。',
  },
  spring_berry: {
    name: '朱露草莓', icon: '果', uiIcon: 'crop', cat: 'crop', price: 36, hunger: 22, sanity: 14, qi: 12,
    desc: '春露滋养的香甜浆果，可烤制朱莓松饼、熬琥珀鲜果酱或酿造陈酿灵果酒。',
  },
  spring_potato: {
    name: '玉兰春薯', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 22, hunger: 26, hp: 8,
    desc: '粉糯香甜的春季块茎，与玉露奶酪同焗可制成高回复的【玉露芝士焗薯】。',
  },
  jade_garlic: {
    name: '青灵香蒜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 20, hunger: 12, hp: 10, sanity: 6,
    desc: '气味清烈的灵田香蒜，能去寒提味，用于烹制松露御膳饭、时蔬汤或腌制脆菜。',
  },
  sun_melon: {
    name: '玄阳甜瓜', icon: '果', uiIcon: 'crop', cat: 'crop', price: 78, hunger: 42, hp: 28, qi: 22,
    desc: '盛夏聚阳而熟的硕大灵瓜，汁水丰盈，是酿造陈酿灵果酒与蜜汁仙果派的上品主果。',
  },
  flame_pepper: {
    name: '赤焰灵椒', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 20, hunger: 14, qi: 16,
    desc: '火灵充沛的鲜红灵椒，食用生热提气，可用于酿汁、腌渍或制作驱寒暖冬茶。',
  },
  star_blueberry: {
    name: '星露蓝莓', icon: '果', uiIcon: 'crop', cat: 'crop', price: 22, hunger: 16, sanity: 12, qi: 10,
    desc: '成串晶莹的星辉浆果，单株多收，最适合成批制果干、果酱与陈酿灵果酒。',
  },
  golden_corn: {
    name: '金穗灵玉蜀黍', icon: '谷', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 24, hp: 8,
    desc: '夏秋连产的金黄灵谷，既可果腹喂畜，也可送入酒桶或榨油坊精加工。',
  },
  crimson_tomato: {
    name: '赤炎番茄', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 22, hunger: 18, hp: 12,
    desc: '酸甜多汁的夏季灵蔬，适宜熬制碧玉时蔬汤、鲜蔬清灵汁与腌菜。',
  },
  sun_flower: {
    name: '金阳灵葵', icon: '花', uiIcon: 'crop', cat: 'crop', price: 42, sanity: 22, qi: 18,
    desc: '向日吐灵的金黄花卉，栽于【灵花蜂箱】附近可催生高价【百花仙露蜜】，亦是赠礼佳品。',
  },
  jade_pumpkin: {
    name: '碧玉金瓜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 88, hunger: 46, hp: 26, sanity: 14,
    desc: '深秋沉甸甸的金玉大瓜，可炖制增益满满的【金瓜浓汤】，投入蜜饯坛更能赚取高额灵币。',
  },
  purple_eggplant: {
    name: '玉露紫茄', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 20, hunger: 18, hp: 10,
    desc: '光泽紫润的秋季复收灵蔬，清润降火，宜用于腌制脆玉灵腌菜与时蔬汤。',
  },
  frost_cranberry: {
    name: '霜红蔓越莓', icon: '果', uiIcon: 'crop', cat: 'crop', price: 26, hunger: 16, sanity: 14,
    desc: '秋霜凝红的高产浆果，酸甜开胃，极宜烘干成【蜜渍灵果干】或制果酱。',
  },
  violet_grape: {
    name: '紫藤仙葡萄', icon: '果', uiIcon: 'crop', cat: 'crop', price: 28, hunger: 20, sanity: 16, qi: 14,
    desc: '紫霞萦绕的串串仙葡，放入【聚灵酿酒桶】可酿醇香【陈酿灵果酒】，亦可晒果干。',
  },
  honey_yam: {
    name: '金桂蜜薯', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 44, hunger: 32, hp: 14, sanity: 12,
    desc: '自带桂花甜香的秋季灵薯，配灵蜜焙制【蜜汁金桂薯】可获强力耕作祝福。',
  },
  autumn_bokchoy: {
    name: '翠玉灵菘', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 20, hp: 12, sanity: 8,
    desc: '叶片如玉的秋日脆蔬，生长迅捷，适合烹制时蔬汤或腌渍成脆玉灵腌菜。',
  },
  winter_root: {
    name: '冰晶冬根', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 36, hunger: 24, hp: 14, qi: 20,
    desc: '蕴含玄冰灵气的耐寒冬根，可煮【暖冬灵姜茶】御寒回灵，或制清灵汁。',
  },
  frost_plum: {
    name: '霜雪灵梅', icon: '果', uiIcon: 'crop', cat: 'crop', price: 42, hunger: 22, sanity: 24, qi: 24,
    desc: '傲雪绽放的幽香灵梅，冬春皆可复收，酿酒、制蜜饯或搭配仙果派俱为佳品。',
  },
  ancient_immortal_fruit: {
    name: '太古仙果', icon: '果', uiIcon: 'crop', cat: 'crop', price: 220, hunger: 48, hp: 80, qi: 95, sanity: 50, cult: 120,
    desc: '自太古化石复育的无上仙果，连季复收！投入酿酒桶与窖藏可成价值连城的传世仙酿。',
  },
  void_starfruit: {
    name: '虚空星果', icon: '果', uiIcon: 'crop', cat: 'crop', price: 260, hunger: 52, hp: 90, qi: 120, sanity: 55, cult: 140,
    desc: '星芒流转的五棱奇果，单果售价冠绝盛夏，更是【九珍玉液琼宴】与陈酿灵酒的极品主材。',
  },
  spirit_tea_leaf: {
    name: '云雾灵茶', icon: '茶', uiIcon: 'crop', cat: 'crop', price: 24, sanity: 18, qi: 22,
    desc: '云雾山谷采摘的鲜嫩茶青，放入【聚灵酿酒桶】可快速焙泡成高价【青云玉露茶】。',
  },
  sweet_gem_berry: {
    name: '七彩灵晶果', icon: '果', uiIcon: 'crop', cat: 'crop', price: 340, hunger: 40, hp: 100, qi: 140, sanity: 80, cult: 180,
    desc: '如宝石般流光溢彩的秋日奇珍，是全宗门售价最高的单颗神果，出货或直服破境皆妙！',
  },

  // --- 3 种高阶田园灵肥 ---
  fert_speed: {
    name: '速生催芽肥', icon: '肥', uiIcon: 'fertilizer', cat: 'seed', isFertilizer: true, fertType: 'speed', speedBonus: 0.25, price: 22,
    desc: '以苍松凝脂与草木灰精配的催芽灵肥：撒入灵田可令作物生长速度提升 25%，加快抢季轮作！',
  },
  fert_quality: {
    name: '上品蕴灵肥', icon: '肥', uiIcon: 'fertilizer', cat: 'seed', isFertilizer: true, fertType: 'quality', qualityBonus: 0.55, price: 26,
    desc: '以灵鱼珍籽与树液秘酿的上品灵肥：撒入灵田可抵消一档缺水降级并大幅提高银/金星极品农产收获率！',
  },
  fert_retain: {
    name: '锁水玉壤肥', icon: '肥', uiIcon: 'fertilizer', cat: 'seed', isFertilizer: true, fertType: 'retain', evapMult: 0.5, price: 20,
    desc: '以青石玉粉与古橡灵脂调制的保墒灵肥：撒入灵田后水分蒸发减半（保水时间翻倍），显著减少浇水频次！',
  },

  // --- 16 种四季采集与割胶树蜜 ---
  wild_bamboo_shoot: {
    name: '春山灵笋', icon: '采', uiIcon: 'crop', cat: 'crop', price: 18, hunger: 20, hp: 8,
    desc: '春日雨后破土而出的鲜嫩山笋，可烹制碧玉时蔬汤、腌菜或直接充饥。',
  },
  wild_leek: {
    name: '青崖野韭', icon: '采', uiIcon: 'crop', cat: 'crop', price: 16, hunger: 16, hp: 6, sanity: 6,
    desc: '春风吹生的清香野韭，煎制【葱香灵煎蛋】的提香妙料，亦可用于清心小炒。',
  },
  wild_plum_berry: {
    name: '山野朱莓', icon: '采', uiIcon: 'crop', cat: 'crop', price: 18, hunger: 18, sanity: 10,
    desc: '春林枝头饱满的野生朱莓，酸甜解渴，可熬制果酱、酿果酒或晒成果干。',
  },
  summer_lotus_seed: {
    name: '碧潭莲子', icon: '采', uiIcon: 'crop', cat: 'crop', price: 26, hunger: 20, sanity: 18, qi: 16,
    desc: '夏日清潭采得的甘醇莲子，清心降燥，适合入膳炖汤或泡制提神灵饮。',
  },
  cicada_shell: {
    name: '金蝉灵蜕', icon: '采', uiIcon: 'ore', cat: 'mat', price: 24,
    desc: '盛夏古树干上拾得的澄澈蝉蜕，为灵肥调配与古法炼丹的天然药引。',
  },
  wild_hazelnut: {
    name: '秋林灵榛', icon: '采', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 22, qi: 12,
    desc: '秋日林间拾得的油润坚果，焙炒后可冲泡【提神灵焙豆浆】或制作秋日佳肴。',
  },
  wild_chanterelle: {
    name: '金伞灵菇', icon: '采', uiIcon: 'crop', cat: 'crop', price: 38, hunger: 24, hp: 16, qi: 18,
    desc: '秋林湿润苔地上罕见的金黄色香菇，香气馥郁，可炖汤或置于烘干架风干增值。',
  },
  wild_morel: {
    name: '紫盖羊肚菌', icon: '采', uiIcon: 'crop', cat: 'crop', price: 46, hunger: 26, hp: 20, sanity: 16,
    desc: '春秋林麓偶遇的蜂窝状珍菌，鲜美滋补，极宜烹制高阶御膳或高价出售。',
  },
  wild_truffle: {
    name: '地灵黑松露', icon: '采', uiIcon: 'crop', cat: 'crop', price: 135, hunger: 28, hp: 30, sanity: 28, cult: 35,
    desc: '灵兽拱土或深林奇遇寻得的稀世地珍！经【乳酪榨油坊】压榨可炼成天价【地灵松露油】。',
  },
  snow_yam: {
    name: '寒崖雪薯', icon: '采', uiIcon: 'crop', cat: 'crop', price: 32, hunger: 28, hp: 14,
    desc: '冬雪掩埋下的脆甜野生块根，严冬觅食充饥与熬制暖身炖菜的可靠口粮。',
  },
  crystal_winter_berry: {
    name: '冰晶冬果', icon: '采', uiIcon: 'crop', cat: 'crop', price: 34, hunger: 20, sanity: 18, qi: 22,
    desc: '雪原枝头凝霜而熟的透明浆果，含冰灵清气，可制果酱、暖冬茶或直接回复灵气。',
  },
  tree_sap: {
    name: '灵木树液', icon: '液', uiIcon: 'ore', cat: 'mat', price: 8,
    desc: '伐木或割树所得的基础树液，是配制【速生催芽肥】、【上品蕴灵肥】与黏合剂的核心耗材。',
  },
  oak_resin: {
    name: '古橡灵脂', icon: '脂', uiIcon: 'ore', cat: 'mat', price: 36,
    desc: '古树渗出的琥珀色稠厚灵脂，用于调配【锁水玉壤肥】与高级工坊桶坛封蜡。',
  },
  pine_tar: {
    name: '苍松凝脂', icon: '脂', uiIcon: 'ore', cat: 'mat', price: 30,
    desc: '苍松古干凝结的清香松脂，是调制【速生催芽肥】与耐候灵木涂层的良材。',
  },
  maple_syrup: {
    name: '红枫灵糖浆', icon: '蜜', uiIcon: 'crop', cat: 'crop', price: 48, hunger: 24, sanity: 24, qi: 20,
    desc: '秋枫树髓浓缩而成的金红灵糖浆，甘润醇厚，可用于烘焙【朱莓松饼】与【蜜汁仙果派】。',
  },
  wild_honey: {
    name: '百花灵蜜', icon: '蜜', uiIcon: 'crop', cat: 'crop', price: 42, hunger: 22, hp: 14, sanity: 20,
    desc: '【灵花蜂箱】或野林蜂巢采收的清甜灵蜜，可蜜渍金桂薯、酿制花蜜酒或冲饮稳心。',
  },

  // --- 10 种牧场灵禽灵畜物产 ---
  spirit_egg: {
    name: '灵禽鲜蛋', icon: '蛋', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 20, hp: 10,
    desc: '宗门灵禽日产鲜蛋，可煎制【葱香灵煎蛋】或投入【乳酪榨油坊】制成金丝蛋黄酱。',
  },
  gold_spirit_egg: {
    name: '金羽灵蛋', icon: '蛋', uiIcon: 'crop', cat: 'crop', price: 68, hunger: 32, hp: 28, qi: 24,
    desc: '高亲密度灵禽产下的流金神蛋，营养丰沛，用于加工极品蛋黄酱或九珍琼宴。',
  },
  duck_egg: {
    name: '青羽灵鸭蛋', icon: '蛋', uiIcon: 'crop', cat: 'crop', price: 34, hunger: 24, hp: 14,
    desc: '水畔灵鸭产下的青壳鲜蛋，蛋黄起沙油润，送入榨油坊可制成高价【青羽蛋黄酱】。',
  },
  duck_feather: {
    name: '翠羽灵翎', icon: '羽', uiIcon: 'ore', cat: 'mat', price: 54,
    desc: '青羽灵鸭蜕落的流光彩翎，轻盈聚灵，适合高价出售、门人雅礼或制符饰材。',
  },
  spirit_milk: {
    name: '青崖灵牛乳', icon: '乳', uiIcon: 'crop', cat: 'crop', price: 32, hunger: 24, hp: 18, sanity: 10,
    desc: '牧场灵牛产出的温润鲜乳，饮之滋养气血，投入【乳酪榨油坊】可凝练【玉露奶酪】。',
  },
  large_spirit_milk: {
    name: '上等浓灵乳', icon: '乳', uiIcon: 'crop', cat: 'crop', price: 56, hunger: 36, hp: 30, sanity: 18,
    desc: '高亲密度灵牛产出的双倍浓郁灵乳，加工【玉露奶酪】出成极高，亦为烘焙上品。',
  },
  goat_milk: {
    name: '仙羊玉乳', icon: '乳', uiIcon: 'crop', cat: 'crop', price: 48, hunger: 30, hp: 24, qi: 22,
    desc: '昆仑仙羊产出的醇香羊乳，经【乳酪榨油坊】凝成【仙羊琼酪】后身价倍增。',
  },
  spirit_wool: {
    name: '雪蚕灵绒', icon: '绒', uiIcon: 'ore', cat: 'mat', price: 64,
    desc: '牧场灵羊与雪蚕吐出的洁白灵绒，送入工坊纺成【云锦灵绸】可高价远销九州。',
  },
  rabbit_foot: {
    name: '瑞兔福绒', icon: '福', uiIcon: 'star_gold', cat: 'relic', price: 145,
    desc: '祥瑞灵兔偶落的一撮福运绒球，传闻随身可增气运，更是宗门门人皆爱的稀世吉礼！',
  },
  fish_roe: {
    name: '灵鱼珍籽', icon: '籽', uiIcon: 'crop', cat: 'crop', price: 46, hunger: 18, qi: 20,
    desc: '珍稀灵鱼产出的晶莹鱼籽，投入【百味蜜饯坛】腌渍熟成即为天价【玉盏鱼籽酱】！',
  },

  // --- 16 种精加工工坊成品 ---
  artisan_fruit_wine: {
    name: '陈酿灵果酒', icon: '酒', uiIcon: 'food', cat: 'food', artisan: true, price: 98, hunger: 22, sanity: 65, qi: 72, cult: 45,
    desc: '【聚灵酿酒桶】以鲜果慢酿而成的醇香果酒，饮之怡神增灵，再入桶陈化可得百岁窖藏仙酿！',
  },
  artisan_juice: {
    name: '百草清灵汁', icon: '汁', uiIcon: 'food', cat: 'food', artisan: true, price: 64, hunger: 34, hp: 32, qi: 45,
    desc: '【聚灵酿酒桶】萃取时蔬精华而成的清甜灵汁，迅速回复气血灵气，投入出货箱享工坊溢价。',
  },
  artisan_jam: {
    name: '琥珀鲜果酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 76, hunger: 38, sanity: 34, hp: 24,
    desc: '【百味蜜饯坛】文火熬制的晶莹果酱，甘甜耐放，适合佐餐烘焙或出货换取可观灵石币。',
  },
  artisan_pickles: {
    name: '脆玉灵腌菜', icon: '腌', uiIcon: 'food', cat: 'food', artisan: true, price: 58, hunger: 36, hp: 22, sanity: 18,
    desc: '【百味蜜饯坛】古法坛封的爽脆腌蔬，将平价时蔬大幅增值，出货与远征佐餐皆宜。',
  },
  artisan_cheese: {
    name: '玉露奶酪', icon: '酪', uiIcon: 'food', cat: 'food', artisan: true, price: 78, hunger: 48, hp: 46, sanity: 20,
    desc: '【乳酪榨油坊】以鲜灵乳压制的浓香奶酪，极佳战地回血口粮，亦是【玉露芝士焗薯】核心原料。',
  },
  artisan_goat_cheese: {
    name: '仙羊琼酪', icon: '酪', uiIcon: 'food', cat: 'food', artisan: true, price: 112, hunger: 54, hp: 58, qi: 46, sanity: 30,
    desc: '【乳酪榨油坊】以仙羊玉乳凝炼的珍稀琼酪，醇厚滋补，在青云灵市与出货箱皆备受追捧。',
  },
  artisan_mayo: {
    name: '金丝蛋黄酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 62, hunger: 36, hp: 26,
    desc: '【乳酪榨油坊】将灵禽鲜蛋打发成金黄绵密的蛋黄酱，是牧场每日稳定创收的招牌工坊货。',
  },
  artisan_duck_mayo: {
    name: '青羽蛋黄酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 86, hunger: 42, hp: 34, sanity: 16,
    desc: '【乳酪榨油坊】以青羽灵鸭蛋精制的浓郁蛋黄酱，色泽金润，售价远超普通蛋黄酱。',
  },
  artisan_cloth: {
    name: '云锦灵绸', icon: '绸', uiIcon: 'ore', cat: 'mat', artisan: true, price: 138,
    desc: '【乳酪榨油坊】将雪蚕灵绒精纺而成的流光绸缎，质地轻柔坚韧，九州豪商高价收购的抢手货。',
  },
  artisan_truffle_oil: {
    name: '地灵松露油', icon: '油', uiIcon: 'food', cat: 'food', artisan: true, price: 245, hunger: 26, hp: 48, qi: 65, sanity: 42,
    desc: '【乳酪榨油坊】冷榨地灵黑松露所得的顶级琼油，香气贯堂，既可烹制【松露御膳饭】亦可天价出货！',
  },
  artisan_caviar: {
    name: '玉盏鱼籽酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 168, hunger: 40, hp: 48, sanity: 45, cult: 40,
    desc: '【百味蜜饯坛】将灵鱼珍籽低温盐渍熟成的珍馐鱼籽酱，尊贵典雅，出货箱与宴席均价值不菲。',
  },
  artisan_flower_honey: {
    name: '百花仙露蜜', icon: '蜜', uiIcon: 'food', cat: 'food', artisan: true, price: 108, hunger: 36, hp: 32, sanity: 54, qi: 56,
    desc: '【灵花蜂箱】采撷灵葵/星花百芳酿就的仙露花蜜，比普通野蜜更香醇，大幅滋润道心与灵气。',
  },
  artisan_green_tea: {
    name: '青云玉露茶', icon: '茶', uiIcon: 'food', cat: 'food', artisan: true, price: 56, sanity: 52, qi: 68, hunger: 12,
    desc: '【聚灵酿酒桶】以云雾灵茶鲜叶精泡的清茗，一口提神醒脑、瞬回灵气并稳固道心。',
  },
  artisan_coffee: {
    name: '提神灵焙豆浆', icon: '饮', uiIcon: 'food', cat: 'food', artisan: true, price: 66, sanity: 38, qi: 55, hunger: 24, buffId: 'artisan_coffee',
    desc: '【聚灵酿酒桶】焙炒灵谷与秋榛精磨的浓香热饮，饮后短时显著提升奔行移速，跑图赶工利器！',
  },
  artisan_aged_wine: {
    name: '百岁窖藏仙酿', icon: '酿', uiIcon: 'food', cat: 'food', artisan: true, price: 240, hunger: 30, hp: 60, sanity: 95, qi: 130, cult: 135,
    desc: '将灵果酒再入【聚灵酿酒桶】二次窖藏陈化的传世琼浆，一口修为大涨，更是宗门顶级创收极品！',
  },
  artisan_dried_fruit: {
    name: '蜜渍灵果干', icon: '干', uiIcon: 'food', cat: 'food', artisan: true, price: 82, hunger: 44, hp: 30, sanity: 28,
    desc: '【灵植烘干架】风干鲜果制成的甘韧果干，便携耐存且保留果香，出货箱结算稳定增值。',
  },

  // --- 16 种四季全水域灵鱼与蟹笼水产 ---
  fish_crucian: {
    name: '青溪灵鲫', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 22, hunger: 22, hp: 10,
    desc: '四季灵泉河常见游鱼，肉质清鲜，可直接清蒸入膳或作基础渔获出售。',
  },
  fish_bass: {
    name: '碧波灵鲈', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 38, hunger: 28, hp: 16, sanity: 10,
    desc: '春夏深潭活跃的青鳞灵鲈，鱼肉蒜瓣紧实，极宜烹制【清蒸星河鱼】。',
  },
  fish_carp: {
    name: '金纹灵鲤', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 28, hunger: 24, hp: 12, sanity: 12,
    desc: '鳞带淡金纹的温顺河鲤，四季易钓，喂养灵兽或日常煲汤皆为好料。',
  },
  fish_eel: {
    name: '赤炎雷鳗', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 68, hunger: 32, hp: 20, qi: 34,
    desc: '春秋雨夜出没的带电灵鳗，游速迅猛，蕴含雷火灵元，入膳可强身提速。',
  },
  fish_sturgeon: {
    name: '寒潭冰鲟', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 86, hunger: 38, hp: 28, qi: 38,
    desc: '夏冬寒潭深处潜游的大型古鲟，可产出稀世【灵鱼珍籽】以制玉盏鱼籽酱！',
  },
  fish_salmon: {
    name: '秋汛红鲑', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 48, hunger: 34, hp: 22, sanity: 14,
    desc: '深秋溯流洄游的红肉灵鲑，油脂丰腴，清蒸与海味烩皆香嫩爽口。',
  },
  fish_catfish: {
    name: '深渊灵鲶', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 74, hunger: 40, hp: 26, qi: 26,
    desc: '春秋灵雨时浮现河底的巨须灵鲶，拉力沉重，售价不俗且极富饱腹感。',
  },
  fish_puffer: {
    name: '碧毒河豚', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 92, hunger: 16, qi: 45, cult: 30,
    desc: '盛夏晴日偶现的奇异灵豚，经高手去毒后灵气充盈，备受丹坊与灵市青睐。',
  },
  fish_tuna: {
    name: '沧溟金枪鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 64, hunger: 42, hp: 30,
    desc: '夏冬深水巡游的健硕海鱼，肉厚鲜美，是烹制【海味灵鲜烩】的主打海产。',
  },
  fish_swordfish: {
    name: '寒霜剑鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 98, hunger: 44, hp: 36, qi: 42,
    desc: '冬雪深潭中疾驰如剑的稀有灵鱼，锋锐蕴灵，既可高价出售亦宜做顶级鱼宴。',
  },
  fish_crab: {
    name: '玄甲灵蟹', icon: '蟹', uiIcon: 'fish', cat: 'crop', price: 44, hunger: 26, hp: 18,
    desc: '河岸蟹笼与浅滩常捕的铁壳灵蟹，膏满黄肥，是【海味灵鲜烩】的鲜香配料。',
  },
  fish_shrimp: {
    name: '琥珀河虾', icon: '虾', uiIcon: 'fish', cat: 'crop', price: 30, hunger: 20, hp: 12,
    desc: '晶莹如琥珀的灵泉鲜虾，四季浅水可捕，提鲜吊汤与烹制海鲜烩皆佳。',
  },
  fish_clam: {
    name: '珍珠灵蚌', icon: '蚌', uiIcon: 'fish', cat: 'crop', price: 36, hunger: 18, sanity: 14,
    desc: '栖于河沙灵脉间的老蚌，鲜美清甜，偶伴晶润珠光，可用于配制上品蕴灵肥或入膳。',
  },
  fish_lobster: {
    name: '赤甲龙虾', icon: '虾', uiIcon: 'fish', cat: 'crop', price: 78, hunger: 38, hp: 28, sanity: 20,
    desc: '深水蟹笼捕获的赤红巨虾，肉质弹牙鲜甜，高价宴席与灵市硬通货。',
  },
  fish_sea_cucumber: {
    name: '紫玉灵参鱼', icon: '参', uiIcon: 'fish', cat: 'crop', price: 72, hunger: 28, hp: 34, qi: 36,
    desc: '秋冬深水栖息的紫玉灵参，大补元气与灵脉，食之回血回蓝效果极佳。',
  },
  fish_legend_dragon: {
    name: '太古云龙鱼', icon: '龙', uiIcon: 'fish', cat: 'crop', price: 420, hunger: 80, hp: 140, qi: 180, sanity: 95, cult: 240,
    desc: '仅现于灵雨奇缘的传说鱼王！龙须跃霞，无论高价出货、宗门镇馆或直服悟道皆属绝品！',
  },

  // --- 18 种地脉宝石、晶簇与上古古物 ---
  gem_amethyst: {
    name: '紫晶灵石', icon: '晶', uiIcon: 'gem', cat: 'relic', price: 72,
    desc: '地脉矿洞与晶簇中剖出的紫韵灵晶，备受修士喜爱，可用于赠礼、高价出售或阵法饰材。',
  },
  gem_emerald: {
    name: '祖母绿灵玉', icon: '玉', uiIcon: 'gem', cat: 'relic', price: 125,
    desc: '翠色欲滴的木灵宝玉，蕴含盎然生机，在青云灵市与宗门外交赠礼中颇具分量。',
  },
  gem_ruby: {
    name: '赤炎红宝', icon: '宝', uiIcon: 'gem', cat: 'relic', price: 135,
    desc: '赤焰凝结的炽热红宝石，火灵炽盛，用于高阶交易、法器镶嵌或结交武道名宿。',
  },
  gem_aquamarine: {
    name: '沧海蓝宝', icon: '宝', uiIcon: 'gem', cat: 'relic', price: 110,
    desc: '清澈如沧溟的蓝宝石，水灵充盈，可稳固灵泉阵纹或高价售予商队。',
  },
  gem_topaz: {
    name: '玄黄灵晶', icon: '晶', uiIcon: 'gem', cat: 'relic', price: 66,
    desc: '暖金透亮的土灵晶石，深矿采掘常伴而出，是稳定的挖矿副产财富来源。',
  },
  gem_diamond: {
    name: '太初玄钻', icon: '钻', uiIcon: 'gem', cat: 'relic', price: 285,
    desc: '地脉极深处亿万年高压凝成的无瑕玄钻，璀璨夺目，价值连城且人人倾心！',
  },
  geode_earth: {
    name: '地脉晶簇', icon: '簇', uiIcon: 'ore', cat: 'ore', price: 32, isGeode: true, geodeKind: 'earth',
    desc: '采掘表层与浅矿山岩偶得的原生石簇：敲开解析可随机开出玄铁、宝石或上古古物！',
  },
  geode_frozen: {
    name: '寒冰晶簇', icon: '簇', uiIcon: 'ore', cat: 'ore', price: 54, isGeode: true, geodeKind: 'frozen',
    desc: '寒晶雪原与深寒矿脉凝结的冰核晶簇：敲开解析高概率获得蓝宝、紫晶与上古玉器！',
  },
  geode_magma: {
    name: '熔岩晶簇', icon: '簇', uiIcon: 'ore', cat: 'ore', price: 78, isGeode: true, geodeKind: 'magma',
    desc: '赤炎矿脉炽热熔核冷却而成的火晶簇：敲开解析可获红宝、纯化灵石与稀有古印！',
  },
  geode_omni: {
    name: '万象秘簇', icon: '簇', uiIcon: 'ore', cat: 'ore', price: 115, isGeode: true, geodeKind: 'omni',
    desc: '蕴藏天地万象灵矿的奇异彩簇：敲开解析有概率开出太初玄钻、虚空结晶与太古灵种化石！',
  },
  relic_ancient_bone: {
    name: '太古灵兽骨', icon: '古', uiIcon: 'relic', cat: 'relic', price: 68, isArtifact: true,
    desc: '掘土与开簇寻得的太古异兽遗骨，可上交宗门典藏换取科研悟道，或售予古玩行商。',
  },
  relic_jade_pendant: {
    name: '先秦古玉珏', icon: '古', uiIcon: 'relic', cat: 'relic', price: 105, isArtifact: true,
    desc: '雕有云雷古纹的先秦灵玉珏，灵韵尚存，收藏鉴赏与出售皆收益可观。',
  },
  relic_bronze_mirror: {
    name: '八卦青铜古镜', icon: '古', uiIcon: 'relic', cat: 'relic', price: 118, isArtifact: true,
    desc: '背面铸有先天八卦铭文的青铜古镜，蕴含上古阵法残意，堪称宗门藏经珍品。',
  },
  relic_star_compass: {
    name: '观星罗盘残片', icon: '古', uiIcon: 'relic', cat: 'relic', price: 132, isArtifact: true,
    desc: '上古星官遗留的鎏金星盘残件，磁针仍指天枢，参悟收藏或高价交易皆宜。',
  },
  relic_dynasty_coin: {
    name: '仙朝通宝古币', icon: '古', uiIcon: 'relic', cat: 'relic', price: 88, isArtifact: true,
    desc: '失落仙朝铸造的方孔灵金通宝，品相完好，九州钱庄与游商皆愿高价回收。',
  },
  relic_gold_seal: {
    name: '赤金宗门古印', icon: '古', uiIcon: 'relic', cat: 'relic', price: 165, isArtifact: true,
    desc: '昔日大宗掌教所执赤金印玺，篆文清晰，乃稀世上古礼器与厚重外交珍礼。',
  },
  relic_scroll_shard: {
    name: '残破天书玉简', icon: '古', uiIcon: 'relic', cat: 'relic', price: 148, isArtifact: true,
    desc: '刻满隐晦道文的残破玉简，参悟研究可启发仙道科研，亦为极珍贵的古物藏品。',
  },
  relic_ancient_seed_fossil: {
    name: '太古灵种化石', icon: '古', uiIcon: 'relic', cat: 'relic', price: 180, isArtifact: true,
    desc: '封存于琥珀石层中的远古神种化石！在工作台以灵石复育即可唤醒【太古仙果种】！',
  },

  // --- 12 道田园仙膳增益料理 ---
  dish_fried_egg: {
    name: '葱香灵煎蛋', icon: '膳', uiIcon: 'food', cat: 'food', price: 34, hunger: 42, hp: 22, sanity: 12, buffId: 'dish_fried_egg',
    desc: '灵禽鲜蛋佐青崖野韭现煎而成的家常美味：回饱回血，并附带【晨起精力】小幅加速增益。',
  },
  dish_cheese_potato: {
    name: '玉露芝士焗薯', icon: '膳', uiIcon: 'food', cat: 'food', price: 86, hunger: 68, hp: 52, sanity: 28, buffId: 'dish_cheese_potato',
    desc: '玉兰春薯覆满拉丝玉露奶酪慢火焗烤：饱腹感极强，并附带【厚土护体】护甲与采矿效率加成！',
  },
  dish_berry_cake: {
    name: '朱莓松饼', icon: '膳', uiIcon: 'food', cat: 'food', price: 78, hunger: 58, hp: 36, sanity: 50, qi: 32, buffId: 'dish_berry_cake',
    desc: '朱露草莓淋上红枫灵糖浆焙成的香甜松饼：大幅安抚道心，并赋予【轻盈步履】移速增益！',
  },
  dish_veggie_soup: {
    name: '碧玉时蔬汤', icon: '膳', uiIcon: 'food', cat: 'food', price: 54, hunger: 54, hp: 40, sanity: 30, qi: 28, buffId: 'dish_veggie_soup',
    desc: '四季嫩蔬慢火熬煮的清润浓汤：回复气血与灵气，并附带【青木润泽】农耕收益提升！',
  },
  dish_pumpkin_stew: {
    name: '金瓜浓汤', icon: '膳', uiIcon: 'food', cat: 'food', price: 108, hunger: 76, hp: 62, sanity: 40, qi: 45, buffId: 'dish_pumpkin_stew',
    desc: '碧玉金瓜配青崖灵牛乳熬成的金黄浓羹：暖胃补气，赋予【磐石战意】防御与气血上限增益！',
  },
  dish_glazed_yam: {
    name: '蜜汁金桂薯', icon: '膳', uiIcon: 'food', cat: 'food', price: 74, hunger: 62, hp: 38, sanity: 44, buffId: 'dish_glazed_yam',
    desc: '金桂蜜薯裹上百花灵蜜焦糖炙烤：甜香四溢，赋予【丰年瑞气】耕作与采摘效率加成！',
  },
  dish_steamed_fish: {
    name: '清蒸星河鱼', icon: '膳', uiIcon: 'food', cat: 'food', price: 62, hunger: 58, hp: 42, sanity: 36, qi: 40, buffId: 'dish_steamed_fish',
    desc: '碧波灵鲈配青灵香蒜文火清蒸：鲜嫩不腻，赋予【垂纶得道】垂钓品质与灵气恢复增益！',
  },
  dish_truffle_risotto: {
    name: '松露御膳饭', icon: '膳', uiIcon: 'food', cat: 'food', price: 235, hunger: 92, hp: 95, sanity: 72, qi: 90, cult: 75, buffId: 'dish_truffle_risotto',
    desc: '地灵松露油拌香蒜灵稻慢焖的皇家御膳：全维大补，并赋予【紫气东来】高额气运与战力加成！',
  },
  dish_fruit_pie: {
    name: '蜜汁仙果派', icon: '膳', uiIcon: 'food', cat: 'food', price: 112, hunger: 74, hp: 56, sanity: 65, qi: 62, buffId: 'dish_fruit_pie',
    desc: '玄阳甜瓜与霜红蔓越莓佐枫糖烘烤的金酥派：大幅稳心回灵，赋予【灵台清明】修为与气运加成！',
  },
  dish_ginger_tea: {
    name: '暖冬灵姜茶', icon: '膳', uiIcon: 'food', cat: 'food', price: 66, hunger: 26, hp: 34, sanity: 58, qi: 76, buffId: 'dish_ginger_tea',
    desc: '冰晶冬根配赤焰灵椒与灵蜜煮就的驱寒热茶：瞬回灵气道心，赋予【阳脉护寒】抗冻与回灵增益！',
  },
  dish_seafood_platter: {
    name: '海味灵鲜烩', icon: '膳', uiIcon: 'food', cat: 'food', price: 158, hunger: 88, hp: 82, sanity: 58, qi: 78, buffId: 'dish_seafood_platter',
    desc: '沧溟金枪鱼、玄甲灵蟹与赤甲龙虾烩成一鼎鲜肴：大幅补血回灵，赋予【沧海渔神】垂钓与攻防加成！',
  },
  dish_lavish_feast: {
    name: '九珍玉液琼宴', icon: '膳', uiIcon: 'food', cat: 'food', price: 360, hunger: 100, hp: 180, sanity: 100, qi: 180, cult: 160, buffId: 'dish_lavish_feast',
    desc: '集虚空星果、金羽灵蛋、仙羊琼酪与寒潭冰鲟于一席的宗门国宴：状态全满并获全能仙膳长效祝福！',
  },
};

// ============================================================================
// 3. 10 台田园工坊神器建筑（PASTORAL_BUILDINGS）
//    均归入现有 'farming' 营造页签，确保在非阻塞营造抽屉与旧版面板中无缝展示
// ============================================================================
export const PASTORAL_BUILDINGS = {
  sprinkler_basic: {
    id: 'sprinkler_basic', name: '青铜灵泉洒水器', cat: 'farming', icon: '洒', uiIcon: 'water',
    solid: false, isSprinkler: true, sprinklerPattern: 'cross4', waterRadius: 1,
    sizeW: 1, sizeH: 1, hp: 120, cost: { iron: 2, copper: 2 },
    desc: '1×1 入门自动灌溉器！每日清晨自动为上下左右 4 格灵田浇灌灵泉，免去手动提水辛劳。',
  },
  sprinkler_quality: {
    id: 'sprinkler_quality', name: '玄铁八方洒水器', cat: 'farming', icon: '洒', uiIcon: 'water',
    solid: false, isSprinkler: true, sprinklerPattern: 'square3x3', waterRadius: 1,
    sizeW: 1, sizeH: 1, hp: 160, reqTech: 'agriculture', cost: { iron: 4, copper: 3, spirit_stone: 1 },
    desc: '1×1 进阶八方洒水器！每日清晨自动润泽周围 3×3（8 格）灵田，轻松铺设整齐大片良田！',
  },
  sprinkler_jade: {
    id: 'sprinkler_jade', name: '紫金九宫灵喷阵', cat: 'farming', icon: '阵', uiIcon: 'water',
    solid: false, isSprinkler: true, sprinklerPattern: 'square5x5', waterRadius: 2,
    sizeW: 1, sizeH: 1, hp: 220, reqTech: 'alchemy_array', cost: { iron: 8, copper: 6, spirit_stone: 6 },
    desc: '1×1 巅峰大范围灵喷阵！每日清晨自动灌溉周围 5×5（24 格）灵田并蕴养土力，大规模种田神器！',
  },
  scarecrow_ward: {
    id: 'scarecrow_ward', name: '镇田灵偶', cat: 'farming', icon: '偶', uiIcon: 'shield',
    solid: true, isScarecrow: true, wardRadius: 8,
    sizeW: 1, sizeH: 1, hp: 150, cost: { wood: 12, coal: 1, rice: 2 },
    desc: '1×1 守田稻草灵偶！镇护半径 8 格灵田，彻底驱散偷啄幼苗的野鸦与田鼠，保护珍稀灵种不损！',
  },
  artisan_keg: {
    id: 'artisan_keg', name: '聚灵酿酒桶', cat: 'farming', icon: '桶', uiIcon: 'craft',
    solid: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'keg',
    sizeW: 1, sizeH: 1, hp: 190, cost: { wood: 18, iron: 3, copper: 2 },
    desc: '1×1 田园精酿神器！投入鲜果酿造【陈酿灵果酒】、时蔬制【百草清灵汁】、茶叶泡【青云玉露茶】，亦可二次窖藏仙酿！',
  },
  artisan_jar: {
    id: 'artisan_jar', name: '百味蜜饯坛', cat: 'farming', icon: '坛', uiIcon: 'craft',
    solid: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'jar',
    sizeW: 1, sizeH: 1, hp: 180, cost: { wood: 14, stone: 12, coal: 4 },
    desc: '1×1 古法蜜饯腌坛！将鲜果熬制【琥珀鲜果酱】、时蔬腌作【脆玉灵腌菜】、灵鱼珍籽熟成【玉盏鱼籽酱】！',
  },
  artisan_press: {
    id: 'artisan_press', name: '乳酪榨油坊', cat: 'farming', icon: '榨', uiIcon: 'craft',
    solid: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'press',
    sizeW: 1, sizeH: 1, hp: 200, cost: { wood: 16, stone: 10, iron: 4, copper: 2 },
    desc: '1×1 牧场精加工压榨台！将鲜乳压成【玉露/仙羊奶酪】、禽蛋制【蛋黄酱】、灵绒纺【云锦灵绸】、松露冷榨【松露油】！',
  },
  bee_house: {
    id: 'bee_house', name: '灵花蜂箱', cat: 'farming', icon: '蜂', uiIcon: 'crop',
    solid: true, isBeeHouse: true, isArtisanStation: true, flowerRadius: 5,
    sizeW: 1, sizeH: 1, hp: 160, cost: { wood: 16, coal: 3, iron: 2 },
    desc: '1×1 自动化养蜂木箱！春夏秋定期采收【百花灵蜜】；若半径 5 格内有盛开灵花，自动升级产出高价【百花仙露蜜】！',
  },
  lightning_collector: {
    id: 'lightning_collector', name: '引雷集灵柱', cat: 'farming', icon: '雷', uiIcon: 'power',
    solid: true, isLightningCollector: true, powerGen: 8,
    sizeW: 1, sizeH: 1, hp: 240, reqTech: 'steam_runes', cost: { iron: 6, copper: 6, spirit_stone: 3 },
    desc: '1×1 避雷聚能铜柱！平时提供 +8 kW 稳定电网电力，灵雨雷暴天气更能引截天雷凝成【聚灵电池】并护田免遭雷劈！',
  },
  seed_extractor: {
    id: 'seed_extractor', name: '灵种提纯机', cat: 'farming', icon: '提', uiIcon: 'seed',
    solid: true, isSeedExtractor: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'seed_extractor',
    sizeW: 1, sizeH: 1, hp: 200, reqTech: 'agriculture', cost: { wood: 12, iron: 6, copper: 4, spirit_stone: 2 },
    desc: '1×1 作物育种神器！投入任意收获作物提纯出 1~3 份对应种子，更有小概率变异析出传世【太古仙果种】！',
  },
};

// ============================================================================
// 4. 8 大品类精确映射表（PASTORAL_ITEM_CATEGORY_MAP，139 项 1:1 覆盖）
// ============================================================================
export const PASTORAL_ITEM_CATEGORY_MAP = Object.freeze({
  // 24 种子 -> seed_crop
  seed_turnip_jade: 'seed_crop',
  seed_green_bean: 'seed_crop',
  seed_cauliflower_jade: 'seed_crop',
  seed_spring_berry: 'seed_crop',
  seed_spring_potato: 'seed_crop',
  seed_jade_garlic: 'seed_crop',
  seed_sun_melon: 'seed_crop',
  seed_flame_pepper: 'seed_crop',
  seed_star_blueberry: 'seed_crop',
  seed_golden_corn: 'seed_crop',
  seed_crimson_tomato: 'seed_crop',
  seed_sun_flower: 'seed_crop',
  seed_jade_pumpkin: 'seed_crop',
  seed_purple_eggplant: 'seed_crop',
  seed_frost_cranberry: 'seed_crop',
  seed_violet_grape: 'seed_crop',
  seed_honey_yam: 'seed_crop',
  seed_autumn_bokchoy: 'seed_crop',
  seed_winter_root: 'seed_crop',
  seed_frost_plum: 'seed_crop',
  seed_ancient_immortal_fruit: 'seed_crop',
  seed_void_starfruit: 'seed_crop',
  seed_spirit_tea_leaf: 'seed_crop',
  seed_sweet_gem_berry: 'seed_crop',

  // 24 收获作物 -> seed_crop
  turnip_jade: 'seed_crop',
  green_bean: 'seed_crop',
  cauliflower_jade: 'seed_crop',
  spring_berry: 'seed_crop',
  spring_potato: 'seed_crop',
  jade_garlic: 'seed_crop',
  sun_melon: 'seed_crop',
  flame_pepper: 'seed_crop',
  star_blueberry: 'seed_crop',
  golden_corn: 'seed_crop',
  crimson_tomato: 'seed_crop',
  sun_flower: 'seed_crop',
  jade_pumpkin: 'seed_crop',
  purple_eggplant: 'seed_crop',
  frost_cranberry: 'seed_crop',
  violet_grape: 'seed_crop',
  honey_yam: 'seed_crop',
  autumn_bokchoy: 'seed_crop',
  winter_root: 'seed_crop',
  frost_plum: 'seed_crop',
  ancient_immortal_fruit: 'seed_crop',
  void_starfruit: 'seed_crop',
  spirit_tea_leaf: 'seed_crop',
  sweet_gem_berry: 'seed_crop',

  // 3 高阶灵肥 -> seed_crop
  fert_speed: 'seed_crop',
  fert_quality: 'seed_crop',
  fert_retain: 'seed_crop',

  // 16 四季采集与割胶树蜜
  wild_bamboo_shoot: 'seed_crop',
  wild_leek: 'seed_crop',
  wild_plum_berry: 'seed_crop',
  summer_lotus_seed: 'seed_crop',
  cicada_shell: 'ore_material',
  wild_hazelnut: 'seed_crop',
  wild_chanterelle: 'seed_crop',
  wild_morel: 'seed_crop',
  wild_truffle: 'seed_crop',
  snow_yam: 'seed_crop',
  crystal_winter_berry: 'seed_crop',
  tree_sap: 'ore_material',
  oak_resin: 'ore_material',
  pine_tar: 'ore_material',
  maple_syrup: 'seed_crop',
  wild_honey: 'seed_crop',

  // 10 牧场灵禽灵畜物产
  spirit_egg: 'seed_crop',
  gold_spirit_egg: 'seed_crop',
  duck_egg: 'seed_crop',
  duck_feather: 'ore_material',
  spirit_milk: 'seed_crop',
  large_spirit_milk: 'seed_crop',
  goat_milk: 'seed_crop',
  spirit_wool: 'ore_material',
  rabbit_foot: 'relic_special',
  fish_roe: 'seed_crop',

  // 16 精加工工坊成品
  artisan_fruit_wine: 'consumable',
  artisan_juice: 'consumable',
  artisan_jam: 'consumable',
  artisan_pickles: 'consumable',
  artisan_cheese: 'consumable',
  artisan_goat_cheese: 'consumable',
  artisan_mayo: 'consumable',
  artisan_duck_mayo: 'consumable',
  artisan_cloth: 'ore_material',
  artisan_truffle_oil: 'consumable',
  artisan_caviar: 'consumable',
  artisan_flower_honey: 'consumable',
  artisan_green_tea: 'consumable',
  artisan_coffee: 'consumable',
  artisan_aged_wine: 'consumable',
  artisan_dried_fruit: 'consumable',

  // 16 水产灵鱼 -> seed_crop
  fish_crucian: 'seed_crop',
  fish_bass: 'seed_crop',
  fish_carp: 'seed_crop',
  fish_eel: 'seed_crop',
  fish_sturgeon: 'seed_crop',
  fish_salmon: 'seed_crop',
  fish_catfish: 'seed_crop',
  fish_puffer: 'seed_crop',
  fish_tuna: 'seed_crop',
  fish_swordfish: 'seed_crop',
  fish_crab: 'seed_crop',
  fish_shrimp: 'seed_crop',
  fish_clam: 'seed_crop',
  fish_lobster: 'seed_crop',
  fish_sea_cucumber: 'seed_crop',
  fish_legend_dragon: 'seed_crop',

  // 6 宝石 -> relic_special
  gem_amethyst: 'relic_special',
  gem_emerald: 'relic_special',
  gem_ruby: 'relic_special',
  gem_aquamarine: 'relic_special',
  gem_topaz: 'relic_special',
  gem_diamond: 'relic_special',

  // 4 晶簇 -> ore_material
  geode_earth: 'ore_material',
  geode_frozen: 'ore_material',
  geode_magma: 'ore_material',
  geode_omni: 'ore_material',

  // 8 上古古物 -> relic_special
  relic_ancient_bone: 'relic_special',
  relic_jade_pendant: 'relic_special',
  relic_bronze_mirror: 'relic_special',
  relic_star_compass: 'relic_special',
  relic_dynasty_coin: 'relic_special',
  relic_gold_seal: 'relic_special',
  relic_scroll_shard: 'relic_special',
  relic_ancient_seed_fossil: 'relic_special',

  // 12 道田园仙膳 -> consumable
  dish_fried_egg: 'consumable',
  dish_cheese_potato: 'consumable',
  dish_berry_cake: 'consumable',
  dish_veggie_soup: 'consumable',
  dish_pumpkin_stew: 'consumable',
  dish_glazed_yam: 'consumable',
  dish_steamed_fish: 'consumable',
  dish_truffle_risotto: 'consumable',
  dish_fruit_pie: 'consumable',
  dish_ginger_tea: 'consumable',
  dish_seafood_platter: 'consumable',
  dish_lavish_feast: 'consumable',
});

// ============================================================================
// 5. 工坊加工映射表（ARTISAN_MACHINE_RULES）
// ============================================================================
export const ARTISAN_MACHINE_RULES = Object.freeze({
  artisan_keg: Object.freeze({
    id: 'artisan_keg',
    name: '聚灵酿酒桶',
    exact: Object.freeze({
      spirit_tea_leaf: { out: 'artisan_green_tea', qty: 1, timeSec: 32 },
      golden_corn: { out: 'artisan_coffee', qty: 1, timeSec: 38 },
      wild_hazelnut: { out: 'artisan_coffee', qty: 1, timeSec: 36 },
      rice: { out: 'spirit_wine', qty: 1, timeSec: 48 },
      cyberwheat: { out: 'spirit_wine', qty: 1, timeSec: 46 },
      wild_honey: { out: 'artisan_fruit_wine', qty: 1, timeSec: 50 },
      artisan_flower_honey: { out: 'artisan_fruit_wine', qty: 1, timeSec: 48 },
      wild_plum_berry: { out: 'artisan_fruit_wine', qty: 1, timeSec: 52 },
      crystal_winter_berry: { out: 'artisan_fruit_wine', qty: 1, timeSec: 52 },
      peach_fruit: { out: 'artisan_fruit_wine', qty: 1, timeSec: 56 },
      artisan_fruit_wine: { out: 'artisan_aged_wine', qty: 1, timeSec: 110, preserveQualityBoost: true },
      spirit_wine: { out: 'artisan_aged_wine', qty: 1, timeSec: 110, preserveQualityBoost: true },
    }),
    byCropGroup: Object.freeze({
      fruit: { out: 'artisan_fruit_wine', qty: 1, timeSec: 55 },
      veg: { out: 'artisan_juice', qty: 1, timeSec: 45 },
      tea: { out: 'artisan_green_tea', qty: 1, timeSec: 32 },
      grain: { out: 'artisan_coffee', qty: 1, timeSec: 40 },
    }),
  }),

  artisan_jar: Object.freeze({
    id: 'artisan_jar',
    name: '百味蜜饯坛',
    exact: Object.freeze({
      fish_roe: { out: 'artisan_caviar', qty: 1, timeSec: 60 },
      wild_plum_berry: { out: 'artisan_jam', qty: 1, timeSec: 38 },
      crystal_winter_berry: { out: 'artisan_jam', qty: 1, timeSec: 40 },
      peach_fruit: { out: 'artisan_jam', qty: 1, timeSec: 42 },
      wild_bamboo_shoot: { out: 'artisan_pickles', qty: 1, timeSec: 34 },
      wild_leek: { out: 'artisan_pickles', qty: 1, timeSec: 34 },
      wild_chanterelle: { out: 'artisan_pickles', qty: 1, timeSec: 38 },
      wild_morel: { out: 'artisan_pickles', qty: 1, timeSec: 40 },
      snow_yam: { out: 'artisan_pickles', qty: 1, timeSec: 36 },
    }),
    byCropGroup: Object.freeze({
      fruit: { out: 'artisan_jam', qty: 1, timeSec: 40 },
      veg: { out: 'artisan_pickles', qty: 1, timeSec: 36 },
    }),
  }),

  artisan_press: Object.freeze({
    id: 'artisan_press',
    name: '乳酪榨油坊',
    exact: Object.freeze({
      spirit_milk: { out: 'artisan_cheese', qty: 1, timeSec: 36 },
      large_spirit_milk: { out: 'artisan_cheese', qty: 1, timeSec: 36, minQuality: 'gold' },
      goat_milk: { out: 'artisan_goat_cheese', qty: 1, timeSec: 42 },
      spirit_egg: { out: 'artisan_mayo', qty: 1, timeSec: 30 },
      gold_spirit_egg: { out: 'artisan_mayo', qty: 1, timeSec: 30, minQuality: 'gold' },
      duck_egg: { out: 'artisan_duck_mayo', qty: 1, timeSec: 35 },
      spirit_wool: { out: 'artisan_cloth', qty: 1, timeSec: 45 },
      wild_truffle: { out: 'artisan_truffle_oil', qty: 1, timeSec: 55 },
    }),
    byCropGroup: Object.freeze({}),
  }),

  drying_rack: Object.freeze({
    id: 'drying_rack',
    name: '灵植烘干架',
    exact: Object.freeze({
      lingzhi: { out: 'dried_lingzhi', qty: 1, timeSec: 42 },
      wild_chanterelle: { out: 'dried_lingzhi', qty: 1, timeSec: 42 },
      wild_morel: { out: 'dried_lingzhi', qty: 1, timeSec: 44 },
      wild_plum_berry: { out: 'artisan_dried_fruit', qty: 1, timeSec: 40 },
      crystal_winter_berry: { out: 'artisan_dried_fruit', qty: 1, timeSec: 40 },
      peach_fruit: { out: 'artisan_dried_fruit', qty: 1, timeSec: 44 },
    }),
    byCropGroup: Object.freeze({
      fruit: { out: 'artisan_dried_fruit', qty: 1, timeSec: 42 },
    }),
  }),

  bee_house: Object.freeze({
    id: 'bee_house',
    name: '灵花蜂箱',
    passive: true,
    activeSeasons: Object.freeze(['spring', 'summer', 'autumn']),
    cycleSec: 65,
    flowerRadius: 5,
    defaultOut: 'wild_honey',
    flowerOut: 'artisan_flower_honey',
    flowerCropIds: Object.freeze(['sun_flower', 'star_flower', 'icelotus', 'frost_plum']),
  }),

  lightning_collector: Object.freeze({
    id: 'lightning_collector',
    name: '引雷集灵柱',
    passive: true,
    weatherTriggers: Object.freeze(['rain', 'storm', 'thunder']),
    cycleSec: 90,
    out: 'battery',
    qty: 1,
  }),

  seed_extractor: Object.freeze({
    id: 'seed_extractor',
    name: '灵种提纯机',
    cycleSec: 30,
    minSeeds: 1,
    maxSeeds: 3,
    ancientMutationChance: 0.02,
    ancientSeedId: 'seed_ancient_immortal_fruit',
  }),
});

// ============================================================================
// 6. 地脉晶簇开簇掉落表（GEODE_LOOT_TABLES）
// ============================================================================
export const GEODE_LOOT_TABLES = Object.freeze({
  geode_earth: Object.freeze([
    { itemId: 'stone', qty: 4, weight: 22 },
    { itemId: 'coal', qty: 3, weight: 18 },
    { itemId: 'iron_ore', qty: 3, weight: 18 },
    { itemId: 'copper_ore', qty: 3, weight: 16 },
    { itemId: 'gem_topaz', qty: 1, weight: 10 },
    { itemId: 'gem_amethyst', qty: 1, weight: 7 },
    { itemId: 'relic_ancient_bone', qty: 1, weight: 5 },
    { itemId: 'relic_dynasty_coin', qty: 1, weight: 3 },
    { itemId: 'relic_ancient_seed_fossil', qty: 1, weight: 1 },
  ]),
  geode_frozen: Object.freeze([
    { itemId: 'iron_ore', qty: 4, weight: 18 },
    { itemId: 'spirit_ore', qty: 2, weight: 16 },
    { itemId: 'gem_aquamarine', qty: 1, weight: 16 },
    { itemId: 'gem_amethyst', qty: 1, weight: 14 },
    { itemId: 'gem_emerald', qty: 1, weight: 10 },
    { itemId: 'relic_jade_pendant', qty: 1, weight: 10 },
    { itemId: 'relic_bronze_mirror', qty: 1, weight: 8 },
    { itemId: 'relic_star_compass', qty: 1, weight: 5 },
    { itemId: 'relic_ancient_seed_fossil', qty: 1, weight: 3 },
  ]),
  geode_magma: Object.freeze([
    { itemId: 'coal', qty: 5, weight: 16 },
    { itemId: 'spirit_stone', qty: 2, weight: 16 },
    { itemId: 'gem_ruby', qty: 1, weight: 16 },
    { itemId: 'gem_topaz', qty: 1, weight: 12 },
    { itemId: 'gem_emerald', qty: 1, weight: 10 },
    { itemId: 'gem_diamond', qty: 1, weight: 6 },
    { itemId: 'relic_gold_seal', qty: 1, weight: 10 },
    { itemId: 'relic_scroll_shard', qty: 1, weight: 9 },
    { itemId: 'relic_ancient_seed_fossil', qty: 1, weight: 5 },
  ]),
  geode_omni: Object.freeze([
    { itemId: 'spirit_stone', qty: 3, weight: 14 },
    { itemId: 'gem_amethyst', qty: 1, weight: 10 },
    { itemId: 'gem_emerald', qty: 1, weight: 10 },
    { itemId: 'gem_ruby', qty: 1, weight: 10 },
    { itemId: 'gem_aquamarine', qty: 1, weight: 10 },
    { itemId: 'gem_diamond', qty: 1, weight: 9 },
    { itemId: 'relic_jade_pendant', qty: 1, weight: 7 },
    { itemId: 'relic_bronze_mirror', qty: 1, weight: 7 },
    { itemId: 'relic_star_compass', qty: 1, weight: 6 },
    { itemId: 'relic_gold_seal', qty: 1, weight: 6 },
    { itemId: 'relic_scroll_shard', qty: 1, weight: 6 },
    { itemId: 'relic_ancient_seed_fossil', qty: 1, weight: 5 },
  ]),
});

// ============================================================================
// 7. 四季全水域垂钓与蟹笼池（SEASONAL_FISH_POOL）
// ============================================================================
export const SEASONAL_FISH_POOL = Object.freeze({
  spring: Object.freeze([
    { id: 'fish_crucian', weight: 28, weather: 'any', difficulty: 1 },
    { id: 'fish_carp', weight: 24, weather: 'any', difficulty: 1 },
    { id: 'fish_bass', weight: 18, weather: 'any', difficulty: 2 },
    { id: 'fish_shrimp', weight: 14, weather: 'any', difficulty: 1 },
    { id: 'fish_eel', weight: 10, weather: 'rain', difficulty: 3 },
    { id: 'fish_catfish', weight: 10, weather: 'rain', difficulty: 3 },
    { id: 'fish_legend_dragon', weight: 2, weather: 'rain', difficulty: 5 },
  ]),
  summer: Object.freeze([
    { id: 'fish_crucian', weight: 20, weather: 'any', difficulty: 1 },
    { id: 'fish_bass', weight: 20, weather: 'any', difficulty: 2 },
    { id: 'fish_tuna', weight: 18, weather: 'any', difficulty: 3 },
    { id: 'fish_sturgeon', weight: 12, weather: 'any', difficulty: 4 },
    { id: 'fish_puffer', weight: 10, weather: 'clear', difficulty: 4 },
    { id: 'fish_crab', weight: 12, weather: 'any', difficulty: 2 },
    { id: 'fish_clam', weight: 10, weather: 'any', difficulty: 1 },
    { id: 'fish_legend_dragon', weight: 2, weather: 'rain', difficulty: 5 },
  ]),
  autumn: Object.freeze([
    { id: 'fish_crucian', weight: 18, weather: 'any', difficulty: 1 },
    { id: 'fish_carp', weight: 18, weather: 'any', difficulty: 1 },
    { id: 'fish_salmon', weight: 24, weather: 'any', difficulty: 2 },
    { id: 'fish_eel', weight: 12, weather: 'rain', difficulty: 3 },
    { id: 'fish_catfish', weight: 12, weather: 'rain', difficulty: 3 },
    { id: 'fish_sea_cucumber', weight: 10, weather: 'any', difficulty: 3 },
    { id: 'fish_lobster', weight: 8, weather: 'any', difficulty: 3 },
    { id: 'fish_legend_dragon', weight: 2, weather: 'rain', difficulty: 5 },
  ]),
  winter: Object.freeze([
    { id: 'fish_crucian', weight: 16, weather: 'any', difficulty: 1 },
    { id: 'fish_carp', weight: 14, weather: 'any', difficulty: 1 },
    { id: 'fish_tuna', weight: 18, weather: 'any', difficulty: 3 },
    { id: 'fish_sturgeon', weight: 16, weather: 'any', difficulty: 4 },
    { id: 'fish_swordfish', weight: 14, weather: 'any', difficulty: 4 },
    { id: 'fish_sea_cucumber', weight: 12, weather: 'any', difficulty: 3 },
    { id: 'fish_lobster', weight: 8, weather: 'any', difficulty: 3 },
    { id: 'fish_legend_dragon', weight: 2, weather: 'snow', difficulty: 5 },
  ]),
  crab_pot: Object.freeze([
    { id: 'fish_shrimp', weight: 28 },
    { id: 'fish_clam', weight: 26 },
    { id: 'fish_crab', weight: 26 },
    { id: 'fish_lobster', weight: 14 },
    { id: 'fish_sea_cucumber', weight: 6 },
  ]),
});

// ============================================================================
// 8. 四季野生采集与树胶采集池（SEASONAL_FORAGE_POOL）
// ============================================================================
export const SEASONAL_FORAGE_POOL = Object.freeze({
  spring: Object.freeze([
    { id: 'wild_bamboo_shoot', weight: 30 },
    { id: 'wild_leek', weight: 28 },
    { id: 'wild_plum_berry', weight: 24 },
    { id: 'wild_morel', weight: 12 },
    { id: 'wild_truffle', weight: 4 },
    { id: 'wild_honey', weight: 6 },
  ]),
  summer: Object.freeze([
    { id: 'summer_lotus_seed', weight: 32 },
    { id: 'cicada_shell', weight: 28 },
    { id: 'wild_plum_berry', weight: 16 },
    { id: 'wild_honey', weight: 16 },
    { id: 'wild_truffle', weight: 8 },
  ]),
  autumn: Object.freeze([
    { id: 'wild_hazelnut', weight: 30 },
    { id: 'wild_chanterelle', weight: 24 },
    { id: 'wild_morel', weight: 18 },
    { id: 'wild_truffle', weight: 12 },
    { id: 'wild_honey', weight: 10 },
    { id: 'maple_syrup', weight: 6 },
  ]),
  winter: Object.freeze([
    { id: 'snow_yam', weight: 46 },
    { id: 'crystal_winter_berry', weight: 42 },
    { id: 'tree_sap', weight: 12 },
  ]),
  tree_tap: Object.freeze({
    bamboo: { id: 'tree_sap', cycleSec: 50 },
    oak: { id: 'oak_resin', cycleSec: 75 },
    pine: { id: 'pine_tar', cycleSec: 70 },
    tree: { id: 'maple_syrup', cycleSec: 85 },
    spirit_tree: { id: 'maple_syrup', cycleSec: 75 },
  }),
});

// ============================================================================
// 9. 田园仙膳与饮品限时增益表（PASTORAL_DISH_BUFFS）
// ============================================================================
export const PASTORAL_DISH_BUFFS = Object.freeze({
  dish_fried_egg: {
    id: 'dish_fried_egg', name: '晨起精力', durationSec: 120,
    speedMult: 1.08, farmSpeedMult: 1.10,
  },
  dish_cheese_potato: {
    id: 'dish_cheese_potato', name: '厚土护体', durationSec: 180,
    defBonus: 8, mineSpeedMult: 1.20,
  },
  dish_berry_cake: {
    id: 'dish_berry_cake', name: '轻盈步履', durationSec: 180,
    speedMult: 1.16, luckBonus: 0.10,
  },
  dish_veggie_soup: {
    id: 'dish_veggie_soup', name: '青木润泽', durationSec: 180,
    farmYieldMult: 1.15, qiRegenBonus: 1.5,
  },
  dish_pumpkin_stew: {
    id: 'dish_pumpkin_stew', name: '磐石战意', durationSec: 220,
    defBonus: 14, maxHpBonus: 35,
  },
  dish_glazed_yam: {
    id: 'dish_glazed_yam', name: '丰年瑞气', durationSec: 200,
    farmYieldMult: 1.20, forageYieldMult: 1.20,
  },
  dish_steamed_fish: {
    id: 'dish_steamed_fish', name: '垂纶得道', durationSec: 200,
    fishingBonus: 0.25, qiRegenBonus: 2.0,
  },
  dish_truffle_risotto: {
    id: 'dish_truffle_risotto', name: '紫气东来', durationSec: 260,
    luckBonus: 0.30, combatDmgMult: 1.15, farmYieldMult: 1.15,
  },
  dish_fruit_pie: {
    id: 'dish_fruit_pie', name: '灵台清明', durationSec: 240,
    cultMult: 1.22, luckBonus: 0.18,
  },
  dish_ginger_tea: {
    id: 'dish_ginger_tea', name: '阳脉护寒', durationSec: 240,
    warmth: true, qiRegenBonus: 3.0,
  },
  dish_seafood_platter: {
    id: 'dish_seafood_platter', name: '沧海渔神', durationSec: 260,
    fishingBonus: 0.35, combatDmgMult: 1.12, defBonus: 10,
  },
  dish_lavish_feast: {
    id: 'dish_lavish_feast', name: '九珍仙佑', durationSec: 360,
    speedMult: 1.18, combatDmgMult: 1.20, defBonus: 18, luckBonus: 0.35,
    farmYieldMult: 1.25, qiRegenBonus: 3.5, cultMult: 1.25,
  },
  artisan_coffee: {
    id: 'artisan_coffee', name: '灵焙疾风', durationSec: 150,
    speedMult: 1.22,
  },
  artisan_green_tea: {
    id: 'artisan_green_tea', name: '清茗聚灵', durationSec: 150,
    qiRegenBonus: 2.5,
  },
});

// ============================================================================
// 10. 田园合成与烹饪配方表（PASTORAL_RECIPES）
//     严格反套利守恒：全部手工作坊/烹饪配方均满足 sum(out.price) < sum(in.price)，
//     彻底杜绝“灵市买料→秒合→卖成品”套利；田园慢发酵工坊则保留高倍农产增值！
// ============================================================================
export const PASTORAL_RECIPES = [
  // --- 3 种高阶田园灵肥 ---
  {
    id: 'craft_fert_speed', name: '配制·速生催芽肥', cat: 'seed',
    out: { fert_speed: 2 }, in: { pine_tar: 1, tree_sap: 2, wood: 2 },
    desc: '以苍松凝脂与灵木树液调配 2 份速生催芽肥，令灵田作物生长提速 25%。',
  },
  {
    id: 'craft_fert_quality', name: '配制·上品蕴灵肥', cat: 'seed',
    out: { fert_quality: 2 }, in: { fish_roe: 1, tree_sap: 2, fertilizer: 1 },
    desc: '以灵鱼珍籽、树液与草木灰肥精配 2 份上品蕴灵肥，抵消一档缺水降级并大幅提升银/金星收获率。',
  },
  {
    id: 'craft_fert_retain', name: '配制·锁水玉壤肥', cat: 'seed',
    out: { fert_retain: 2 }, in: { oak_resin: 1, stone: 3, tree_sap: 1 },
    desc: '以古橡灵脂与细碎青石配制 2 份锁水玉壤肥，令灵田水分蒸发减半（保水时间翻倍）。',
  },

  // --- 化石复育太古仙果种 ---
  {
    id: 'restore_ancient_seed', name: '复育·太古仙果种', cat: 'seed',
    out: { seed_ancient_immortal_fruit: 1 }, in: { relic_ancient_seed_fossil: 1, spirit_stone: 1 },
    desc: '以纯化灵石温和唤醒【太古灵种化石】，复育出可春夏秋连收的传世【太古仙果种】！',
  },

  // --- 12 道田园仙膳增益料理 ---
  {
    id: 'cook_dish_fried_egg', name: '烹制·葱香灵煎蛋', cat: 'food',
    out: { dish_fried_egg: 1 }, in: { spirit_egg: 1, wild_leek: 1 },
    desc: '以灵禽鲜蛋与青崖野韭现煎，回饱回血并赋予【晨起精力】移速与耕作小幅增益。',
  },
  {
    id: 'cook_dish_cheese_potato', name: '烹制·玉露芝士焗薯', cat: 'food',
    out: { dish_cheese_potato: 1 }, in: { spring_potato: 1, artisan_cheese: 1 },
    desc: '玉兰春薯覆玉露奶酪慢焗，大额回血回饱并赋予【厚土护体】防御与采矿增益。',
  },
  {
    id: 'cook_dish_berry_cake', name: '烘焙·朱莓松饼', cat: 'food',
    out: { dish_berry_cake: 1 }, in: { spring_berry: 1, maple_syrup: 1 },
    desc: '朱露草莓佐红枫灵糖浆烘烤松饼，大幅稳心并赋予【轻盈步履】移速与气运增益。',
  },
  {
    id: 'cook_dish_veggie_soup', name: '熬制·碧玉时蔬汤', cat: 'food',
    out: { dish_veggie_soup: 1 }, in: { turnip_jade: 1, autumn_bokchoy: 1, crimson_tomato: 1 },
    desc: '三色鲜蔬清炖浓汤，均衡回复状态并赋予【青木润泽】农耕收益提升。',
  },
  {
    id: 'cook_dish_pumpkin_stew', name: '慢炖·金瓜浓汤', cat: 'food',
    out: { dish_pumpkin_stew: 1 }, in: { jade_pumpkin: 1, spirit_milk: 1 },
    desc: '碧玉金瓜与青崖灵牛乳文火熬制，赋予【磐石战意】护甲与气血上限加成。',
  },
  {
    id: 'cook_dish_glazed_yam', name: '焙烤·蜜汁金桂薯', cat: 'food',
    out: { dish_glazed_yam: 1 }, in: { honey_yam: 1, wild_honey: 1 },
    desc: '金桂蜜薯裹百花灵蜜炙烤，赋予【丰年瑞气】耕作与野生采集收益提升。',
  },
  {
    id: 'cook_dish_steamed_fish', name: '清蒸·星河灵鲈', cat: 'food',
    out: { dish_steamed_fish: 1 }, in: { fish_bass: 1, jade_garlic: 1, wild_bamboo_shoot: 1 },
    desc: '碧波灵鲈配香蒜灵笋清蒸，赋予【垂纶得道】垂钓品质与灵气恢复增益。',
  },
  {
    id: 'cook_dish_truffle_risotto', name: '御膳·松露御膳饭', cat: 'food',
    out: { dish_truffle_risotto: 1 }, in: { artisan_truffle_oil: 1, rice: 1, jade_garlic: 1 },
    desc: '地灵松露油焖灵稻与香蒜，全维高回复并赋予【紫气东来】气运与战力加成。',
  },
  {
    id: 'cook_dish_fruit_pie', name: '烘焙·蜜汁仙果派', cat: 'food',
    out: { dish_fruit_pie: 1 }, in: { sun_melon: 1, frost_cranberry: 1, maple_syrup: 1 },
    desc: '玄阳甜瓜配霜红蔓越莓与枫糖烘烤，赋予【灵台清明】修炼速度与气运增益。',
  },
  {
    id: 'cook_dish_ginger_tea', name: '煮茶·暖冬灵姜茶', cat: 'food',
    out: { dish_ginger_tea: 1 }, in: { winter_root: 1, flame_pepper: 1, wild_honey: 1 },
    desc: '冰晶冬根配赤焰灵椒与灵蜜文火煮沸，驱寒护脉并赋予【阳脉护寒】回灵增益。',
  },
  {
    id: 'cook_dish_seafood_platter', name: '合烩·海味灵鲜烩', cat: 'food',
    out: { dish_seafood_platter: 1 }, in: { fish_tuna: 1, fish_crab: 1, fish_lobster: 1 },
    desc: '金枪鱼、灵蟹与龙虾鲜烩一锅，赋予【沧海渔神】垂钓与攻防增益。',
  },
  {
    id: 'cook_dish_lavish_feast', name: '国宴·九珍玉液琼宴', cat: 'food',
    out: { dish_lavish_feast: 1 }, in: { void_starfruit: 1, artisan_goat_cheese: 1, fish_sturgeon: 1, gold_spirit_egg: 1 },
    desc: '集四方山海奇珍烹制的无上国宴，全状态回满并赋予长效全能【九珍仙佑】祝福！',
  },

  // --- 工坊手工加工备用配方（防套利定价：工坊台慢加工消耗更少原料，手工作坊满足 outVal < inVal） ---
  {
    id: 'craft_artisan_fruit_wine', name: '手酿·陈酿灵果酒', cat: 'food',
    out: { artisan_fruit_wine: 1 }, in: { sun_melon: 1, violet_grape: 1, coal: 1 },
    desc: '手工调酿陈酿灵果酒（使用【聚灵酿酒桶】仅需 1 份鲜果即可高倍增值）。',
  },
  {
    id: 'craft_artisan_juice', name: '手榨·百草清灵汁', cat: 'food',
    out: { artisan_juice: 1 }, in: { cauliflower_jade: 1, turnip_jade: 1 },
    desc: '手工榨取百草清灵汁（使用【聚灵酿酒桶】单株时蔬即可自动产出）。',
  },
  {
    id: 'craft_artisan_jam', name: '手熬·琥珀鲜果酱', cat: 'food',
    out: { artisan_jam: 1 }, in: { spring_berry: 2, wild_honey: 1 },
    desc: '炭火手熬琥珀鲜果酱（使用【百味蜜饯坛】仅需 1 份鲜果免耗灵蜜）。',
  },
  {
    id: 'craft_artisan_pickles', name: '手腌·脆玉灵腌菜', cat: 'food',
    out: { artisan_pickles: 1 }, in: { autumn_bokchoy: 2, jade_garlic: 1 },
    desc: '手工坛渍脆玉灵腌菜（使用【百味蜜饯坛】单份时蔬即可静置增值）。',
  },
  {
    id: 'craft_artisan_cheese', name: '手压·玉露奶酪', cat: 'food',
    out: { artisan_cheese: 1 }, in: { spirit_milk: 3 },
    desc: '手工凝乳压制玉露奶酪（使用【乳酪榨油坊】仅需 1 桶灵牛乳即可成酪）。',
  },
  {
    id: 'craft_artisan_goat_cheese', name: '手压·仙羊琼酪', cat: 'food',
    out: { artisan_goat_cheese: 1 }, in: { goat_milk: 3 },
    desc: '手工凝炼仙羊琼酪（使用【乳酪榨油坊】仅需 1 份仙羊玉乳即可高倍增值）。',
  },
  {
    id: 'craft_artisan_mayo', name: '手打·金丝蛋黄酱', cat: 'food',
    out: { artisan_mayo: 1 }, in: { spirit_egg: 3 },
    desc: '手工搅拌金丝蛋黄酱（使用【乳酪榨油坊】仅需 1 枚灵禽鲜蛋即可产出）。',
  },
  {
    id: 'craft_artisan_duck_mayo', name: '手打·青羽蛋黄酱', cat: 'food',
    out: { artisan_duck_mayo: 1 }, in: { duck_egg: 3 },
    desc: '手工调制青羽蛋黄酱（使用【乳酪榨油坊】仅需 1 枚灵鸭蛋即可产出）。',
  },
  {
    id: 'craft_artisan_cloth', name: '手纺·云锦灵绸', cat: 'mat',
    out: { artisan_cloth: 1 }, in: { spirit_wool: 2, wood: 4 },
    desc: '手工纺就云锦灵绸（使用【乳酪榨油坊】仅需 1 束雪蚕灵绒即可精纺）。',
  },
  {
    id: 'craft_artisan_truffle_oil', name: '手榨·地灵松露油', cat: 'food',
    out: { artisan_truffle_oil: 1 }, in: { wild_truffle: 2 },
    desc: '手工压榨地灵松露油（使用【乳酪榨油坊】仅需 1 枚地灵黑松露即可炼成）。',
  },
  {
    id: 'craft_artisan_caviar', name: '手渍·玉盏鱼籽酱', cat: 'food',
    out: { artisan_caviar: 1 }, in: { fish_roe: 4 },
    desc: '手工盐渍玉盏鱼籽酱（使用【百味蜜饯坛】仅需 1 份灵鱼珍籽即可熟成）。',
  },
  {
    id: 'craft_artisan_flower_honey', name: '手滤·百花仙露蜜', cat: 'food',
    out: { artisan_flower_honey: 1 }, in: { wild_honey: 2, sun_flower: 1 },
    desc: '手工浸花滤制百花仙露蜜（将【灵花蜂箱】置于花畔可自动免耗产出）。',
  },
  {
    id: 'craft_artisan_green_tea', name: '手泡·青云玉露茶', cat: 'food',
    out: { artisan_green_tea: 1 }, in: { spirit_tea_leaf: 3 },
    desc: '手工焙泡青云玉露茶（投入【聚灵酿酒桶】仅需 1 份云雾灵茶即可泡成）。',
  },
  {
    id: 'craft_artisan_coffee', name: '手焙·提神灵焙豆浆', cat: 'food',
    out: { artisan_coffee: 1 }, in: { golden_corn: 2, wild_hazelnut: 1 },
    desc: '手工焙磨提神灵焙豆浆，饮之显著提速（投入【聚灵酿酒桶】更省料）。',
  },
  {
    id: 'craft_artisan_aged_wine', name: '手窖·百岁窖藏仙酿', cat: 'food',
    out: { artisan_aged_wine: 1 }, in: { artisan_fruit_wine: 2, spirit_stone: 2 },
    desc: '以灵石封坛催熟百岁窖藏仙酿（使用【聚灵酿酒桶】慢陈化仅需 1 坛果酒）。',
  },
  {
    id: 'craft_artisan_dried_fruit', name: '手焙·蜜渍灵果干', cat: 'food',
    out: { artisan_dried_fruit: 1 }, in: { frost_cranberry: 3, coal: 2 },
    desc: '炭火手焙蜜渍灵果干（使用【灵植烘干架】自然风干仅需 1 份鲜果）。',
  },
];
