// 山海田园物产大全（v3.7.0）— 139 项原创田园物产、24 种四季复收作物、10 台田园神器与工坊/晶簇/垂钓/采集/仙膳增益目录
// 100% 原创国风仙侠×田园命名，零系统 Emoji，严格满足反套利定价与 8 大物品分类契约。

// ============================================================================
// 1. 24 种四季作物（PASTORAL_CROPS）
// ============================================================================
export const PASTORAL_CROPS = {
  // === 春季作物 (6) ===
  turnip_jade: {
    id: 'turnip_jade', name: '白萝卜', seedId: 'seed_turnip_jade',
    seasons: ['spring'], growTime: 26, yieldItem: 'turnip_jade', yieldMin: 2, yieldMax: 3,
    color: '#c7f0d2', cropGroup: 'veg',
  },
  green_bean: {
    id: 'green_bean', name: '四季豆', seedId: 'seed_green_bean',
    seasons: ['spring'], growTime: 38, regrowTime: 18, yieldItem: 'green_bean', yieldMin: 2, yieldMax: 4,
    color: '#4ea854', cropGroup: 'veg',
  },
  cauliflower_jade: {
    id: 'cauliflower_jade', name: '花椰菜', seedId: 'seed_cauliflower_jade',
    seasons: ['spring'], growTime: 56, yieldItem: 'cauliflower_jade', yieldMin: 1, yieldMax: 2,
    color: '#e6f5dc', cropGroup: 'veg',
  },
  spring_berry: {
    id: 'spring_berry', name: '草莓', seedId: 'seed_spring_berry',
    seasons: ['spring'], growTime: 44, regrowTime: 22, yieldItem: 'spring_berry', yieldMin: 2, yieldMax: 3,
    color: '#e64965', cropGroup: 'fruit',
  },
  spring_potato: {
    id: 'spring_potato', name: '土豆', seedId: 'seed_spring_potato',
    seasons: ['spring'], growTime: 34, yieldItem: 'spring_potato', yieldMin: 2, yieldMax: 4,
    color: '#cfa36e', cropGroup: 'veg',
  },
  jade_garlic: {
    id: 'jade_garlic', name: '大蒜', seedId: 'seed_jade_garlic',
    seasons: ['spring'], growTime: 28, yieldItem: 'jade_garlic', yieldMin: 2, yieldMax: 3,
    color: '#efe7d6', cropGroup: 'veg',
  },

  // === 夏季作物 (6) ===
  sun_melon: {
    id: 'sun_melon', name: '甜瓜', seedId: 'seed_sun_melon',
    seasons: ['summer'], growTime: 58, yieldItem: 'sun_melon', yieldMin: 1, yieldMax: 2,
    color: '#f79c84', cropGroup: 'fruit',
  },
  flame_pepper: {
    id: 'flame_pepper', name: '红辣椒', seedId: 'seed_flame_pepper',
    seasons: ['summer'], growTime: 36, regrowTime: 18, yieldItem: 'flame_pepper', yieldMin: 2, yieldMax: 4,
    color: '#e8453c', cropGroup: 'veg',
  },
  star_blueberry: {
    id: 'star_blueberry', name: '蓝莓', seedId: 'seed_star_blueberry',
    seasons: ['summer'], growTime: 50, regrowTime: 20, yieldItem: 'star_blueberry', yieldMin: 3, yieldMax: 5,
    color: '#5b82e8', cropGroup: 'fruit',
  },
  golden_corn: {
    id: 'golden_corn', name: '玉米', seedId: 'seed_golden_corn',
    seasons: ['summer', 'autumn'], growTime: 52, regrowTime: 22, yieldItem: 'golden_corn', yieldMin: 2, yieldMax: 4,
    color: '#f2c94c', cropGroup: 'grain',
  },
  crimson_tomato: {
    id: 'crimson_tomato', name: '番茄', seedId: 'seed_crimson_tomato',
    seasons: ['summer'], growTime: 42, regrowTime: 18, yieldItem: 'crimson_tomato', yieldMin: 2, yieldMax: 4,
    color: '#e03e3e', cropGroup: 'veg',
  },
  sun_flower: {
    id: 'sun_flower', name: '向日葵', seedId: 'seed_sun_flower',
    seasons: ['summer', 'autumn'], growTime: 40, yieldItem: 'sun_flower', yieldMin: 1, yieldMax: 2,
    color: '#f5b82e', cropGroup: 'flower',
  },

  // === 秋季作物 (6) ===
  jade_pumpkin: {
    id: 'jade_pumpkin', name: '南瓜', seedId: 'seed_jade_pumpkin',
    seasons: ['autumn'], growTime: 60, yieldItem: 'jade_pumpkin', yieldMin: 1, yieldMax: 2,
    color: '#e67e22', cropGroup: 'veg',
  },
  purple_eggplant: {
    id: 'purple_eggplant', name: '紫茄', seedId: 'seed_purple_eggplant',
    seasons: ['autumn'], growTime: 36, regrowTime: 20, yieldItem: 'purple_eggplant', yieldMin: 2, yieldMax: 3,
    color: '#8854c0', cropGroup: 'veg',
  },
  frost_cranberry: {
    id: 'frost_cranberry', name: '蔓越莓', seedId: 'seed_frost_cranberry',
    seasons: ['autumn'], growTime: 46, regrowTime: 20, yieldItem: 'frost_cranberry', yieldMin: 3, yieldMax: 5,
    color: '#c92a49', cropGroup: 'fruit',
  },
  violet_grape: {
    id: 'violet_grape', name: '葡萄', seedId: 'seed_violet_grape',
    seasons: ['autumn'], growTime: 44, regrowTime: 18, yieldItem: 'violet_grape', yieldMin: 2, yieldMax: 4,
    color: '#9b59b6', cropGroup: 'fruit',
  },
  honey_yam: {
    id: 'honey_yam', name: '红薯', seedId: 'seed_honey_yam',
    seasons: ['autumn'], growTime: 44, yieldItem: 'honey_yam', yieldMin: 2, yieldMax: 3,
    color: '#c47451', cropGroup: 'veg',
  },
  autumn_bokchoy: {
    id: 'autumn_bokchoy', name: '小白菜', seedId: 'seed_autumn_bokchoy',
    seasons: ['autumn'], growTime: 26, yieldItem: 'autumn_bokchoy', yieldMin: 2, yieldMax: 4,
    color: '#6ec47e', cropGroup: 'veg',
  },

  // === 冬季与奇珍作物 (6) ===
  winter_root: {
    id: 'winter_root', name: '冬根', seedId: 'seed_winter_root',
    seasons: ['winter'], growTime: 36, yieldItem: 'winter_root', yieldMin: 2, yieldMax: 3,
    color: '#8ecae6', cropGroup: 'veg',
  },
  frost_plum: {
    id: 'frost_plum', name: '冬梅', seedId: 'seed_frost_plum',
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
    id: 'spirit_tea_leaf', name: '山茶嫩叶', seedId: 'seed_spirit_tea_leaf',
    seasons: ['spring', 'summer', 'autumn'], growTime: 46, regrowTime: 16, yieldItem: 'spirit_tea_leaf', yieldMin: 2, yieldMax: 4,
    color: '#52b788', cropGroup: 'tea',
  },
  sweet_gem_berry: {
    id: 'sweet_gem_berry', name: '七彩晶果', seedId: 'seed_sweet_gem_berry',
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
    name: '白萝卜种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'turnip_jade', seasons: ['spring'], price: 6,
    desc: '春季播种，26 秒成熟，每株可收 2～3 根白萝卜。适合开春先种一茬。',
  },
  seed_green_bean: {
    name: '四季豆种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'green_bean', seasons: ['spring'], price: 14,
    desc: '春季播种，38 秒后可摘第一批四季豆，之后每 18 秒收一茬。',
  },
  seed_cauliflower_jade: {
    name: '花椰菜种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'cauliflower_jade', seasons: ['spring'], price: 24,
    desc: '春季播种，56 秒成熟。每株能收 1～2 颗花椰菜，可直接出售或腌制。',
  },
  seed_spring_berry: {
    name: '草莓种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'spring_berry', seasons: ['spring'], price: 26,
    desc: '春季播种，44 秒后采第一批果，之后每 22 秒可再摘一批草莓。',
  },
  seed_spring_potato: {
    name: '土豆种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'spring_potato', seasons: ['spring'], price: 12,
    desc: '春季播种，约 34 秒后就能挖出土豆，每株可收 2～4 个。',
  },
  seed_jade_garlic: {
    name: '大蒜种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'jade_garlic', seasons: ['spring'], price: 10,
    desc: '春季播种，28 秒成熟，每株可收 2～3 头大蒜。',
  },
  seed_sun_melon: {
    name: '甜瓜种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'sun_melon', seasons: ['summer'], price: 28,
    desc: '夏季播种，58 秒成熟，每株可收 1～2 个甜瓜。留几个烤水果派，剩下的可以酿酒。',
  },
  seed_flame_pepper: {
    name: '红辣椒种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'flame_pepper', seasons: ['summer'], price: 14,
    desc: '夏季播种，36 秒后开始结果，之后每 18 秒可摘一批红辣椒。',
  },
  seed_star_blueberry: {
    name: '蓝莓种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'star_blueberry', seasons: ['summer'], price: 24,
    desc: '夏季播种，50 秒后开始结果，之后每 20 秒可收 3～5 颗蓝莓。',
  },
  seed_golden_corn: {
    name: '玉米种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'golden_corn', seasons: ['summer', 'autumn'], price: 26,
    desc: '夏秋两季都能种。52 秒后可收第一批玉米，之后每 22 秒收一茬，换季也能继续长。',
  },
  seed_crimson_tomato: {
    name: '番茄种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'crimson_tomato', seasons: ['summer'], price: 16,
    desc: '夏季播种，42 秒后可摘第一批番茄，之后每 18 秒收一茬。',
  },
  seed_sun_flower: {
    name: '向日葵种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'sun_flower', seasons: ['summer', 'autumn'], price: 18,
    desc: '夏秋两季播种，40 秒开花。种在养蜂箱周围 5 格内，花开时蜜蜂能酿出百花蜜。',
  },
  seed_jade_pumpkin: {
    name: '南瓜种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'jade_pumpkin', seasons: ['autumn'], price: 32,
    desc: '秋季播种，60 秒成熟，每株可收 1～2 个南瓜。入冬前记得留足生长时间。',
  },
  seed_purple_eggplant: {
    name: '紫茄种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'purple_eggplant', seasons: ['autumn'], price: 12,
    desc: '秋季播种，36 秒后可摘第一批紫茄，之后每 20 秒收一茬。',
  },
  seed_frost_cranberry: {
    name: '蔓越莓种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'frost_cranberry', seasons: ['autumn'], price: 30,
    desc: '秋季播种，46 秒后开始结果，之后每 20 秒可收 3～5 颗蔓越莓。',
  },
  seed_violet_grape: {
    name: '葡萄种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'violet_grape', seasons: ['autumn'], price: 20,
    desc: '秋季播种，44 秒后结出第一串葡萄，之后每 18 秒可再摘一批。',
  },
  seed_honey_yam: {
    name: '红薯种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'honey_yam', seasons: ['autumn'], price: 16,
    desc: '秋季播种，44 秒成熟，每株可挖出 2～3 个红薯。',
  },
  seed_autumn_bokchoy: {
    name: '小白菜种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'autumn_bokchoy', seasons: ['autumn'], price: 10,
    desc: '秋季播种，26 秒成熟，每株可收 2～4 棵小白菜。秋末还来得及再种一茬。',
  },
  seed_winter_root: {
    name: '冬根种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'winter_root', seasons: ['winter'], price: 14,
    desc: '冬季播种，36 秒成熟。即使地面结霜，每株也能长出 2～3 根冬根。',
  },
  seed_frost_plum: {
    name: '冬梅种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'frost_plum', seasons: ['winter', 'spring'], price: 26,
    desc: '冬春两季都能种。48 秒后收第一批冬梅，之后每 24 秒可再收一次。',
  },
  seed_ancient_immortal_fruit: {
    name: '太古仙果种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'ancient_immortal_fruit', seasons: ['spring', 'summer', 'autumn'], price: 140,
    desc: '由太古灵种化石复育的仙种。春、夏、秋三季生长，96 秒初熟，之后每 36 秒可采一批太古仙果。',
  },
  seed_void_starfruit: {
    name: '虚空星果种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'void_starfruit', seasons: ['summer', 'autumn'], price: 96,
    desc: '夏秋两季播种，78 秒成熟。结出的虚空星果是九珍琼宴的主料。',
  },
  seed_spirit_tea_leaf: {
    name: '山茶嫩叶种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'spirit_tea_leaf', seasons: ['spring', 'summer', 'autumn'], price: 22,
    desc: '春、夏、秋三季生长。46 秒后可采第一批山茶嫩叶，之后每 16 秒就能再采新芽。',
  },
  seed_sweet_gem_berry: {
    name: '七彩晶果种子', icon: '种', uiIcon: 'seed', cat: 'seed', crop: 'sweet_gem_berry', seasons: ['autumn'], price: 120,
    desc: '秋季播种，92 秒成熟。一株只结一枚七彩晶果，宜在入秋时早些种下。',
  },

  // --- 24 项四季新收获作物 ---
  turnip_jade: {
    name: '白萝卜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 16, hunger: 18, hp: 6,
    desc: '皮薄肉脆，切片可腌成脆腌菜，也可搭配番茄和小白菜煮时蔬汤。',
  },
  green_bean: {
    name: '四季豆', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 18, hunger: 16, sanity: 5,
    desc: '嫩荚沿藤成串长出。摘下后藤蔓还能继续结豆，适合分批腌制。',
  },
  cauliflower_jade: {
    name: '花椰菜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 62, hunger: 34, hp: 18,
    desc: '紧实的白色花球藏在绿叶里。整颗出售很值钱，掰成小朵也适合腌制。',
  },
  spring_berry: {
    name: '草莓', icon: '果', uiIcon: 'crop', cat: 'crop', price: 36, hunger: 22, sanity: 14, qi: 12,
    desc: '果肉柔软，酸甜多汁。配枫糖浆烤成草莓松饼，多余的可以熬酱或酿酒。',
  },
  spring_potato: {
    name: '土豆', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 22, hunger: 26, hp: 8,
    desc: '煮熟后粉糯松软，铺上奶酪就能做奶酪焗土豆。黑毛野猪也爱吃。',
  },
  jade_garlic: {
    name: '大蒜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 20, hunger: 12, hp: 10, sanity: 6,
    desc: '剥开就能闻到辛香。切片蒸鲈鱼，或切碎拌入松露烩饭。',
  },
  sun_melon: {
    name: '甜瓜', icon: '果', uiIcon: 'crop', cat: 'crop', price: 78, hunger: 42, hp: 28, qi: 22,
    desc: '成熟时果皮透出一股甜香。切开就能吃，配上蔓越莓还能烤水果派。',
  },
  flame_pepper: {
    name: '红辣椒', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 20, hunger: 14, qi: 16,
    desc: '一小段就够提辣。可以腌制，也可以和冬根、野花蜂蜜一起煮暖身茶。',
  },
  star_blueberry: {
    name: '蓝莓', icon: '果', uiIcon: 'crop', cat: 'crop', price: 22, hunger: 16, sanity: 12, qi: 10,
    desc: '表皮覆着一层薄薄的白霜。一次能摘好几颗，攒起来熬酱、酿酒或晒成果干。',
  },
  golden_corn: {
    name: '玉米', icon: '谷', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 24, hp: 8,
    desc: '金黄饱满的谷粒。家鸡和奶牛都爱吃，也可以和榛子一起烘焙研磨。',
  },
  crimson_tomato: {
    name: '番茄', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 22, hunger: 18, hp: 12,
    desc: '皮薄汁多，酸味清爽。可用来榨汁、腌菜，或给时蔬汤添一抹红。',
  },
  sun_flower: {
    name: '向日葵', icon: '花', uiIcon: 'crop', cat: 'crop', price: 42, sanity: 22, qi: 18,
    desc: '花盘金黄，蜜蜂很爱来。可在养蜂箱旁种植，也可以搭配野花蜂蜜制作百花蜜。',
  },
  jade_pumpkin: {
    name: '南瓜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 88, hunger: 46, hp: 26, sanity: 14,
    desc: '瓜肉厚实，蒸软后带着栗子香。加牛奶慢炖，可做成南瓜浓汤。',
  },
  purple_eggplant: {
    name: '紫茄', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 20, hunger: 18, hp: 10,
    desc: '深紫色的茄皮油亮，果肉细嫩。切条放进腌制坛，能做成脆腌菜。',
  },
  frost_cranberry: {
    name: '蔓越莓', icon: '果', uiIcon: 'crop', cat: 'crop', price: 26, hunger: 16, sanity: 14,
    desc: '小巧的红果，酸味鲜明。烘成果干方便携带，做水果派时能衬出甜瓜的香气。',
  },
  violet_grape: {
    name: '葡萄', icon: '果', uiIcon: 'crop', cat: 'crop', price: 28, hunger: 20, sanity: 16, qi: 14,
    desc: '熟透的紫葡萄挂满藤架。放进酿酒桶能酿成果酒，放上烘干架则能做成果干。',
  },
  honey_yam: {
    name: '红薯', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 44, hunger: 32, hp: 14, sanity: 12,
    desc: '烤熟后薯肉绵软，表皮渗出糖汁。刷上野花蜂蜜，可做成蜜烤红薯。',
  },
  autumn_bokchoy: {
    name: '小白菜', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 20, hp: 12, sanity: 8,
    desc: '叶嫩梗脆，煮汤、腌菜都合适。也是山羊爱吃的青饲料。',
  },
  winter_root: {
    name: '冬根', icon: '蔬', uiIcon: 'crop', cat: 'crop', price: 36, hunger: 24, hp: 14, qi: 20,
    desc: '冻土里挖出的块根，有淡淡的辛香。配红辣椒和野花蜂蜜，可煮成暖身茶。',
  },
  frost_plum: {
    name: '冬梅', icon: '果', uiIcon: 'crop', cat: 'crop', price: 42, hunger: 22, sanity: 24, qi: 24,
    desc: '雪中开花，果实带着清酸的梅香。可以酿酒，入春后开花的梅树还能为蜂箱提供花蜜。',
  },
  ancient_immortal_fruit: {
    name: '太古仙果', icon: '果', uiIcon: 'crop', cat: 'crop', price: 220, hunger: 48, hp: 80, qi: 95, sanity: 50, cult: 120,
    desc: '从远古灵种中重生的仙果，能连结三季。先酿成果酒，再入桶陈化，可得百岁窖藏仙酿。',
  },
  void_starfruit: {
    name: '虚空星果', icon: '果', uiIcon: 'crop', cat: 'crop', price: 260, hunger: 52, hp: 90, qi: 120, sanity: 55, cult: 140,
    desc: '五道果棱间浮动着细碎的星光。可用来酿酒，也可入馔，做成九珍琼宴。',
  },
  spirit_tea_leaf: {
    name: '山茶嫩叶', icon: '茶', uiIcon: 'crop', cat: 'crop', price: 24, sanity: 18, qi: 22,
    desc: '刚采下的茶芽带着清新的草木香。放入酿酒桶，可制成回味清甘的绿茶。',
  },
  sweet_gem_berry: {
    name: '七彩晶果', icon: '果', uiIcon: 'crop', cat: 'crop', price: 340, hunger: 40, hp: 100, qi: 140, sanity: 80, cult: 180,
    desc: '果实剔透如晶，转动时七色光华依次流过。秋天才有的珍品，每株只结一枚。',
  },

  // --- 3 种高阶田园灵肥 ---
  fert_speed: {
    name: '速生肥料', icon: '肥', uiIcon: 'fertilizer', cat: 'seed', isFertilizer: true, fertType: 'speed', speedBonus: 0.25, price: 22,
    desc: '作物生长速度提高 25%。换季前想多收一茬时尤其有用。',
  },
  fert_quality: {
    name: '优质肥料', icon: '肥', uiIcon: 'fertilizer', cat: 'seed', isFertilizer: true, fertType: 'quality', qualityBonus: 0.55, price: 26,
    desc: '提高收获银星和金星作物的机会，还能抵消一档因缺水造成的品质下降。',
  },
  fert_retain: {
    name: '保湿肥料', icon: '肥', uiIcon: 'fertilizer', cat: 'seed', isFertilizer: true, fertType: 'retain', evapMult: 0.5, price: 20,
    desc: '土壤水分蒸发减半，一次浇水可令保水时间翻倍。',
  },

  // --- 16 种四季采集与割胶树蜜 ---
  wild_bamboo_shoot: {
    name: '春笋', icon: '采', uiIcon: 'crop', cat: 'crop', price: 18, hunger: 20, hp: 8,
    desc: '雨过后从竹林里冒出的嫩笋。切片和大蒜一起铺在鲈鱼下，清蒸时能吸足鱼汁。',
  },
  wild_leek: {
    name: '野韭菜', icon: '采', uiIcon: 'crop', cat: 'crop', price: 16, hunger: 16, hp: 6, sanity: 6,
    desc: '春天长在山坡上的野菜，香味比家种的更浓。切碎拌入鸡蛋，可做韭菜煎蛋。',
  },
  wild_plum_berry: {
    name: '野莓', icon: '采', uiIcon: 'crop', cat: 'crop', price: 18, hunger: 18, sanity: 10,
    desc: '春天在林间采到的红色浆果。可以直接吃，也适合熬酱、酿酒或做果干。',
  },
  summer_lotus_seed: {
    name: '莲子', icon: '采', uiIcon: 'crop', cat: 'crop', price: 26, hunger: 20, sanity: 18, qi: 16,
    desc: '夏天从莲蓬里剥出的新鲜莲子，清甜中带一点苦味。',
  },
  cicada_shell: {
    name: '蝉蜕', icon: '采', uiIcon: 'ore', cat: 'mat', price: 24,
    desc: '夏日留在树干上的空壳，薄而完整，捏在手里几乎没有分量。',
  },
  wild_hazelnut: {
    name: '榛子', icon: '采', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 22, qi: 12,
    desc: '秋天在林下捡到的坚果。烘烤后香气更浓，可用来制作现磨咖啡。',
  },
  wild_chanterelle: {
    name: '鸡油菌', icon: '采', uiIcon: 'crop', cat: 'crop', price: 38, hunger: 24, hp: 16, qi: 18,
    desc: '秋天长在湿苔上的金黄野菌，菌盖像一把小漏斗。可腌制，也可烘干。',
  },
  wild_morel: {
    name: '羊肚菌', icon: '采', uiIcon: 'crop', cat: 'crop', price: 46, hunger: 26, hp: 20, sanity: 16,
    desc: '春秋两季偶尔能在林边找到，菌盖布满蜂窝状凹坑。烘干后香味更浓。',
  },
  wild_truffle: {
    name: '黑松露', icon: '采', uiIcon: 'crop', cat: 'crop', price: 135, hunger: 28, hp: 30, sanity: 28, cult: 35,
    desc: '埋在树根附近的珍贵菌类，黑毛野猪擅长把它拱出来。放进乳酪榨油机可制成松露油。',
  },
  snow_yam: {
    name: '雪薯', icon: '采', uiIcon: 'crop', cat: 'crop', price: 32, hunger: 28, hp: 14,
    desc: '藏在积雪下的野生块根，掰开后脆生生的。冬天可用来充饥或腌菜。',
  },
  crystal_winter_berry: {
    name: '冰晶冬果', icon: '采', uiIcon: 'crop', cat: 'crop', price: 34, hunger: 20, sanity: 18, qi: 22,
    desc: '雪原上结出的半透明浆果，入口有一丝冰凉的灵气。可酿酒、熬酱或烘干。',
  },
  tree_sap: {
    name: '树液', icon: '液', uiIcon: 'ore', cat: 'mat', price: 8,
    desc: '从树干渗出的黏稠汁液。配制速生肥料、优质肥料和保湿肥料都用得上。',
  },
  oak_resin: {
    name: '橡树脂', icon: '脂', uiIcon: 'ore', cat: 'mat', price: 36,
    desc: '橡树流出的琥珀色树脂，和碎石、树液拌在一起可做保湿肥料。',
  },
  pine_tar: {
    name: '松脂', icon: '脂', uiIcon: 'ore', cat: 'mat', price: 30,
    desc: '松树上凝结的树脂，带着清冽的松木香，是配制速生肥料的原料。',
  },
  maple_syrup: {
    name: '枫糖浆', icon: '蜜', uiIcon: 'crop', cat: 'crop', price: 48, hunger: 24, sanity: 24, qi: 20,
    desc: '枫树汁熬成的金红色糖浆。烤草莓松饼或水果派时淋上一勺，甜香更足。',
  },
  wild_honey: {
    name: '野花蜂蜜', icon: '蜜', uiIcon: 'crop', cat: 'crop', price: 42, hunger: 22, hp: 14, sanity: 20,
    desc: '采自林间蜂巢或养蜂箱的蜂蜜，带一点野花香。可用来烤红薯、熬果酱或煮暖身茶。',
  },

  // --- 10 种牧场灵禽灵畜物产 ---
  spirit_egg: {
    name: '鸡蛋', icon: '蛋', uiIcon: 'crop', cat: 'crop', price: 24, hunger: 20, hp: 10,
    desc: '家鸡产下的鲜蛋。配野韭菜煎着吃，或放入乳酪榨油机制成蛋黄酱。',
  },
  gold_spirit_egg: {
    name: '金壳鸡蛋', icon: '蛋', uiIcon: 'crop', cat: 'crop', price: 68, hunger: 32, hp: 28, qi: 24,
    desc: '家鸡偶尔产下的金壳蛋。可做九珍琼宴，用乳酪榨油机加工还能得到金星蛋黄酱。',
  },
  duck_egg: {
    name: '鸭蛋', icon: '蛋', uiIcon: 'crop', cat: 'crop', price: 34, hunger: 24, hp: 14,
    desc: '绿头鸭产下的青壳蛋，蛋黄饱满油润。放入乳酪榨油机可做鸭蛋酱。',
  },
  duck_feather: {
    name: '鸭羽', icon: '羽', uiIcon: 'ore', cat: 'mat', price: 54,
    desc: '绿头鸭换下的羽毛，轻巧而有光泽。分解小型兽尸也能得到，可出售或赠人。',
  },
  spirit_milk: {
    name: '牛奶', icon: '乳', uiIcon: 'crop', cat: 'crop', price: 32, hunger: 24, hp: 18, sanity: 10,
    desc: '牧场挤出的鲜牛奶。可以直接喝、炖南瓜浓汤，或用乳酪榨油机压成奶酪。',
  },
  large_spirit_milk: {
    name: '浓牛奶', icon: '乳', uiIcon: 'crop', cat: 'crop', price: 56, hunger: 36, hp: 30, sanity: 18,
    desc: '奶牛偶尔产出的浓厚牛奶。用乳酪榨油机加工，可得到金星奶酪。',
  },
  goat_milk: {
    name: '羊奶', icon: '乳', uiIcon: 'crop', cat: 'crop', price: 48, hunger: 30, hp: 24, qi: 22,
    desc: '山羊产的鲜奶，味道略带咸香。用乳酪榨油机压成羊奶酪后，风味更浓。',
  },
  spirit_wool: {
    name: '羊毛', icon: '绒', uiIcon: 'ore', cat: 'mat', price: 64,
    desc: '从绵羊身上剪下的卷毛。洗净梳顺后，可手工纺织或送到乳酪榨油机加工成精织毛布。',
  },
  rabbit_foot: {
    name: '兔绒', icon: '福', uiIcon: 'star_gold', cat: 'relic', price: 145,
    desc: '从山兔身上梳下的细绒。轻软蓬松，攒成一小团就能卖个好价钱。',
  },
  fish_roe: {
    name: '鱼籽', icon: '籽', uiIcon: 'crop', cat: 'crop', price: 46, hunger: 18, qi: 20,
    desc: '一粒粒透亮的鱼籽。放入腌制坛可做鱼籽酱，也能搭配树液调制优质肥料。',
  },

  // --- 16 种精加工工坊成品 ---
  artisan_fruit_wine: {
    name: '果酒', icon: '酒', uiIcon: 'food', cat: 'food', artisan: true, price: 98, hunger: 22, sanity: 65, qi: 72, cult: 45,
    desc: '鲜果在酿酒桶里慢慢发酵，开封时还闻得到果香。再入桶陈化，可酿成百岁窖藏仙酿。',
  },
  artisan_juice: {
    name: '鲜榨果汁', icon: '汁', uiIcon: 'food', cat: 'food', artisan: true, price: 64, hunger: 34, hp: 32, qi: 45,
    desc: '在酿酒桶里用新鲜果蔬榨出的饮品，清甜解渴，能恢复气血和灵气。',
  },
  artisan_jam: {
    name: '鲜果酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 76, hunger: 38, sanity: 34, hp: 24,
    desc: '把鲜果放进腌制坛做成的果酱，酸甜浓稠，抹在松饼上正合适。',
  },
  artisan_pickles: {
    name: '脆腌菜', icon: '腌', uiIcon: 'food', cat: 'food', artisan: true, price: 58, hunger: 36, hp: 22, sanity: 18,
    desc: '时蔬在腌制坛里慢慢入味，咬下去还带着脆响。耐放，适合出门时带上。',
  },
  artisan_cheese: {
    name: '奶酪', icon: '酪', uiIcon: 'food', cat: 'food', artisan: true, price: 78, hunger: 48, hp: 46, sanity: 20,
    desc: '牛奶凝结后压去乳清，留下细腻的奶酪。切片铺在土豆上就能做奶酪焗土豆。',
  },
  artisan_goat_cheese: {
    name: '羊奶酪', icon: '酪', uiIcon: 'food', cat: 'food', artisan: true, price: 112, hunger: 54, hp: 58, qi: 46, sanity: 30,
    desc: '用羊奶压制的奶酪，质地柔软，回味微酸。是九珍琼宴的一味主料。',
  },
  artisan_mayo: {
    name: '蛋黄酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 62, hunger: 36, hp: 26,
    desc: '用鸡蛋打出的金黄色酱汁，细腻绵密。用金壳鸡蛋在乳酪榨油机里加工，品质更高。',
  },
  artisan_duck_mayo: {
    name: '鸭蛋酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 86, hunger: 42, hp: 34, sanity: 16,
    desc: '鸭蛋打成的浓稠酱汁，颜色更深，蛋香也比普通蛋黄酱浓。',
  },
  artisan_cloth: {
    name: '精织毛布', icon: '绸', uiIcon: 'ore', cat: 'mat', artisan: true, price: 138,
    desc: '把梳好的羊毛纺成细线，再织成厚实平整的布匹。柔软保暖，适合整批出货。',
  },
  artisan_truffle_oil: {
    name: '松露油', icon: '油', uiIcon: 'food', cat: 'food', artisan: true, price: 245, hunger: 26, hp: 48, qi: 65, sanity: 42,
    desc: '黑松露压榨出的香油。趁米饭还热时拌入少许，就能做出香气浓郁的松露烩饭。',
  },
  artisan_caviar: {
    name: '鱼籽酱', icon: '酱', uiIcon: 'food', cat: 'food', artisan: true, price: 168, hunger: 40, hp: 48, sanity: 45, cult: 40,
    desc: '鱼籽在腌制坛里盐渍熟成，颗粒饱满，入口带着淡淡的鲜咸味。',
  },
  artisan_flower_honey: {
    name: '百花蜜', icon: '蜜', uiIcon: 'food', cat: 'food', artisan: true, price: 108, hunger: 36, hp: 32, sanity: 54, qi: 56,
    desc: '花期里从养蜂箱收来的蜂蜜，色泽金亮。花香比野花蜂蜜更浓，也能用来酿酒。',
  },
  artisan_green_tea: {
    name: '绿茶', icon: '茶', uiIcon: 'food', cat: 'food', artisan: true, price: 56, sanity: 52, qi: 68, hunger: 12,
    desc: '用山茶嫩叶泡出的清茶，入口微涩，回味甘甜。喝下后能恢复灵气，安定道心。',
  },
  artisan_coffee: {
    name: '现磨咖啡', icon: '饮', uiIcon: 'food', cat: 'food', artisan: true, price: 66, sanity: 38, qi: 55, hunger: 24, buffId: 'artisan_coffee',
    desc: '烘香的玉米和榛子磨成的谷物咖啡。喝下后移速提高 22%，攻速提高 8%，持续 150 秒。',
  },
  artisan_aged_wine: {
    name: '百岁窖藏仙酿', icon: '酿', uiIcon: 'food', cat: 'food', artisan: true, price: 240, hunger: 30, hp: 60, sanity: 95, qi: 130, cult: 135,
    desc: '果酒或青云灵酒再入桶陈化。饮后90秒内抵挡一次致命战击，回到25%气血并护身2秒。触发后120秒内不能再饮。',
  },
  artisan_dried_fruit: {
    name: '果干', icon: '干', uiIcon: 'food', cat: 'food', artisan: true, price: 82, hunger: 44, hp: 30, sanity: 28,
    desc: '把鲜果摊在烘干架上，慢慢收干水分。果香浓，嚼起来有韧劲，适合远行。',
  },

  // --- 16 种四季全水域灵鱼与蟹笼水产 ---
  fish_crucian: {
    name: '鲫鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 22, hunger: 22, hp: 10,
    desc: '一年四季都能钓到的小鱼，细刺多，熬出的鱼汤格外鲜。',
  },
  fish_bass: {
    name: '鲈鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 38, hunger: 28, hp: 16, sanity: 10,
    desc: '春夏两季常见，肉质紧实，蒸熟后能分成蒜瓣状。配上大蒜和春笋可做清蒸鲈鱼。',
  },
  fish_carp: {
    name: '鲤鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 28, hunger: 24, hp: 12, sanity: 12,
    desc: '带浅金色鳞片的河鱼，四季都能钓到，适合刚学钓鱼时练手。',
  },
  fish_eel: {
    name: '电鳗', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 68, hunger: 32, hp: 20, qi: 34,
    desc: '春秋雨天出没，细长的身子能放电。上钩时会突然窜出去一截。',
  },
  fish_sturgeon: {
    name: '冰鲟', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 86, hunger: 38, hp: 28, qi: 38,
    desc: '夏冬两季在深水里活动的大鱼，背上有一列坚硬的骨板。是九珍琼宴的主料之一。',
  },
  fish_salmon: {
    name: '红鲑', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 48, hunger: 34, hp: 22, sanity: 14,
    desc: '秋天成群溯流而上。鱼肉橙红，油脂丰厚。',
  },
  fish_catfish: {
    name: '鲶鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 74, hunger: 40, hp: 26, qi: 26,
    desc: '嘴边有长须，常在水底活动。春秋两季下雨时容易碰到，上钩后拉力很大。',
  },
  fish_puffer: {
    name: '河豚', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 92, hunger: 16, qi: 45, cult: 30,
    desc: '夏日晴天偶尔可见。受惊时会鼓成圆球，带有剧毒。',
  },
  fish_tuna: {
    name: '金枪鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 64, hunger: 42, hp: 30,
    desc: '夏冬两季出没的深水鱼，游得快，鱼肉厚实。可与河蟹、龙虾一起做海鲜烩。',
  },
  fish_swordfish: {
    name: '剑鱼', icon: '鱼', uiIcon: 'fish', cat: 'crop', price: 98, hunger: 44, hp: 36, qi: 42,
    desc: '冬季出没，长吻像一把剑。中钩后常会猛冲，很考验收线的时机。',
  },
  fish_crab: {
    name: '河蟹', icon: '蟹', uiIcon: 'fish', cat: 'crop', price: 44, hunger: 26, hp: 18,
    desc: '夏季能钓到，也能用蟹笼捕获。蟹黄鲜香，适合做海鲜烩。',
  },
  fish_shrimp: {
    name: '河虾', icon: '虾', uiIcon: 'fish', cat: 'crop', price: 30, hunger: 20, hp: 12,
    desc: '浅水里的小虾，外壳薄得能透光。春天可以钓到，也会钻进蟹笼。',
  },
  fish_clam: {
    name: '河蚌', icon: '蚌', uiIcon: 'fish', cat: 'crop', price: 36, hunger: 18, sanity: 14,
    desc: '藏在泥沙里的贝类，壳内泛着珠光。夏季可以钓到，也可用蟹笼捕获。',
  },
  fish_lobster: {
    name: '龙虾', icon: '虾', uiIcon: 'fish', cat: 'crop', price: 78, hunger: 38, hp: 28, sanity: 20,
    desc: '一对大螯很显眼，尾肉紧实有弹性。秋冬可钓，也能用蟹笼捕获，是海鲜烩的配料。',
  },
  fish_sea_cucumber: {
    name: '海参', icon: '参', uiIcon: 'fish', cat: 'crop', price: 72, hunger: 28, hp: 34, qi: 36,
    desc: '在水底缓慢爬行，表面布满软刺。秋冬可钓，也会落入蟹笼。',
  },
  fish_legend_dragon: {
    name: '太古云龙鱼', icon: '龙', uiIcon: 'fish', cat: 'crop', price: 420, hunger: 80, hp: 140, qi: 180, sanity: 95, cult: 240,
    desc: '传说中的鱼王，长须如龙，鳞间有云霞流转。春夏秋逢雨、冬日落雪时才有机会遇见。',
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
    desc: '封在琥珀里的远古种子。用纯化灵石唤醒它，就能复育出太古仙果种子。',
  },

  // --- 12 道田园仙膳增益料理 ---
  dish_fried_egg: {
    name: '韭菜煎蛋', icon: '膳', uiIcon: 'food', cat: 'food', price: 34, hunger: 42, hp: 22, sanity: 12, buffId: 'dish_fried_egg',
    desc: '野韭菜切碎拌入鸡蛋，煎到边缘微焦。【晨起精力】提高移速和耕作速度。',
  },
  dish_cheese_potato: {
    name: '奶酪焗土豆', icon: '膳', uiIcon: 'food', cat: 'food', price: 86, hunger: 68, hp: 52, sanity: 28, buffId: 'dish_cheese_potato',
    desc: '热土豆上铺满烤得金黄的奶酪。【厚土护体】提高防御和采矿速度。',
  },
  dish_berry_cake: {
    name: '草莓松饼', icon: '膳', uiIcon: 'food', cat: 'food', price: 78, hunger: 58, hp: 36, sanity: 50, qi: 32, buffId: 'dish_berry_cake',
    desc: '松饼夹着酸甜的草莓，趁热淋上枫糖浆。【轻盈步履】提高移速和气运。',
  },
  dish_veggie_soup: {
    name: '时蔬汤', icon: '膳', uiIcon: 'food', cat: 'food', price: 54, hunger: 54, hp: 40, sanity: 30, qi: 28, buffId: 'dish_veggie_soup',
    desc: '番茄打底，白萝卜煮透后再下小白菜。【青木润泽】提高作物产量，加快灵气回复。',
  },
  dish_pumpkin_stew: {
    name: '南瓜浓汤', icon: '膳', uiIcon: 'food', cat: 'food', price: 108, hunger: 76, hp: 62, sanity: 40, qi: 45, buffId: 'dish_pumpkin_stew',
    desc: '南瓜加牛奶。恢复62气血、提高防御。气血不高于30%时，至少回复上限的35%并护身2秒（与琼宴共用45秒间隔）。',
  },
  dish_glazed_yam: {
    name: '蜜烤红薯', icon: '膳', uiIcon: 'food', cat: 'food', price: 74, hunger: 62, hp: 38, sanity: 44, buffId: 'dish_glazed_yam',
    desc: '红薯刷上野花蜂蜜，烤出一层焦糖脆壳。【丰年瑞气】提高耕作和采集收获量。',
  },
  dish_steamed_fish: {
    name: '清蒸鲈鱼', icon: '膳', uiIcon: 'food', cat: 'food', price: 62, hunger: 58, hp: 42, sanity: 36, qi: 40, buffId: 'dish_steamed_fish',
    desc: '春笋垫底，鲈鱼铺上蒜片蒸熟，鱼肉嫩得一夹就散。【垂纶得道】提升垂钓表现，加快灵气回复。',
  },
  dish_truffle_risotto: {
    name: '松露烩饭', icon: '膳', uiIcon: 'food', cat: 'food', price: 235, hunger: 92, hp: 95, sanity: 72, qi: 90, cult: 75, buffId: 'dish_truffle_risotto',
    desc: '大蒜煸香后下米慢煮，出锅前拌入松露油。【紫气东来】提高气运、战斗伤害和作物产量。',
  },
  dish_fruit_pie: {
    name: '水果派', icon: '膳', uiIcon: 'food', cat: 'food', price: 112, hunger: 74, hp: 56, sanity: 65, qi: 62, buffId: 'dish_fruit_pie',
    desc: '金黄酥皮里裹着甜瓜、蔓越莓和枫糖浆。【灵台清明】提高修炼速度和气运。',
  },
  dish_ginger_tea: {
    name: '暖身茶', icon: '膳', uiIcon: 'food', cat: 'food', price: 66, hunger: 26, hp: 34, sanity: 58, qi: 76, buffId: 'dish_ginger_tea',
    desc: '冬根和红辣椒煮出辛香，再加一勺野花蜂蜜。【阳脉护寒】抵御寒冷，加快灵气回复。',
  },
  dish_seafood_platter: {
    name: '海鲜烩', icon: '膳', uiIcon: 'food', cat: 'food', price: 158, hunger: 88, hp: 82, sanity: 58, qi: 78, buffId: 'dish_seafood_platter',
    desc: '金枪鱼、河蟹和龙虾同锅烩煮，汤汁鲜浓。【沧海渔神】提升垂钓表现、战斗伤害和防御。',
  },
  dish_lavish_feast: {
    name: '九珍琼宴', icon: '膳', uiIcon: 'food', cat: 'food', price: 360, hunger: 100, hp: 180, sanity: 100, qi: 180, cult: 160, buffId: 'dish_lavish_feast',
    desc: '星果、羊奶酪、冰鲟、金壳鸡蛋同席。恢复180气血。气血不高于30%时，至少回复上限的60%并护身2秒（与南瓜浓汤共用45秒间隔）。',
  },
};

// ============================================================================
// 3. 10 台田园工坊神器建筑（PASTORAL_BUILDINGS）
//    均归入现有 'farming' 营造页签，确保在非阻塞营造抽屉与旧版面板中无缝展示
// ============================================================================
export const PASTORAL_BUILDINGS = {
  sprinkler_basic: {
    id: 'sprinkler_basic', name: '基础洒水器', cat: 'farming', icon: '洒', uiIcon: 'water',
    solid: false, isSprinkler: true, sprinklerPattern: 'cross4', waterRadius: 1,
    sizeW: 1, sizeH: 1, hp: 120, cost: { iron: 2, copper: 2 },
    desc: '每 6 秒给上、下、左、右 4 格农田浇水，天亮时再浇一次。',
  },
  sprinkler_quality: {
    id: 'sprinkler_quality', name: '八方洒水器', cat: 'farming', icon: '洒', uiIcon: 'water',
    solid: false, isSprinkler: true, sprinklerPattern: 'square3x3', waterRadius: 1,
    sizeW: 1, sizeH: 1, hp: 160, reqTech: 'agriculture', cost: { iron: 4, copper: 3, spirit_stone: 1 },
    desc: '每 6 秒浇灌周围 3×3 范围内的 8 格农田，包括四个对角，天亮时再浇一次。',
  },
  sprinkler_jade: {
    id: 'sprinkler_jade', name: '高级广域洒水器', cat: 'farming', icon: '阵', uiIcon: 'water',
    solid: false, isSprinkler: true, sprinklerPattern: 'square5x5', waterRadius: 2,
    sizeW: 1, sizeH: 1, hp: 220, reqTech: 'alchemy_array', cost: { iron: 8, copper: 6, spirit_stone: 6 },
    desc: '每 6 秒浇灌周围 5×5 范围内的 24 格农田，天亮时再浇一次。适合成片种植。',
  },
  scarecrow_ward: {
    id: 'scarecrow_ward', name: '农田稻草人', cat: 'farming', icon: '偶', uiIcon: 'shield',
    solid: true, isScarecrow: true, wardRadius: 8,
    sizeW: 1, sizeH: 1, hp: 150, cost: { wood: 12, coal: 1, rice: 2 },
    desc: '守护半径 8 格内的农田，赶走啄食幼苗的乌鸦和田鼠。',
  },
  artisan_keg: {
    id: 'artisan_keg', name: '酿酒桶', cat: 'farming', icon: '桶', uiIcon: 'craft',
    solid: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'keg',
    sizeW: 1, sizeH: 1, hp: 190, cost: { wood: 18, iron: 3, copper: 2 },
    desc: '灵稻酿米酒，鲜果酿果酒。成酒再入桶，可以慢慢陈化。',
  },
  artisan_jar: {
    id: 'artisan_jar', name: '腌制坛', cat: 'farming', icon: '坛', uiIcon: 'craft',
    solid: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'jar',
    sizeW: 1, sizeH: 1, hp: 180, cost: { wood: 14, stone: 12, coal: 4 },
    desc: '放入鲜果做鲜果酱，放入蔬菜做脆腌菜。鱼籽在坛中盐渍 60 秒，可制成鱼籽酱。',
  },
  artisan_press: {
    id: 'artisan_press', name: '乳酪榨油机', cat: 'farming', icon: '榨', uiIcon: 'craft',
    solid: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'press',
    sizeW: 1, sizeH: 1, hp: 200, cost: { wood: 16, stone: 10, iron: 4, copper: 2 },
    desc: '可制奶酪、榨油、拌蛋酱、织布。蓝莓胶保水，紫茄粕催芽，冬梅渣做优质肥。',
  },
  bee_house: {
    id: 'bee_house', name: '养蜂箱', cat: 'farming', icon: '蜂', uiIcon: 'crop',
    solid: true, isBeeHouse: true, isArtisanStation: true, flowerRadius: 5,
    sizeW: 1, sizeH: 1, hp: 160, cost: { wood: 16, coal: 3, iron: 2 },
    desc: '每 65 秒采一次蜜。周围五格内有开花植株可酿百花蜜，多种花同开会提质。冬日需冬梅开花。',
  },
  lightning_collector: {
    id: 'lightning_collector', name: '避雷集电柱', cat: 'farming', icon: '雷', uiIcon: 'power',
    solid: true, isLightningCollector: true, powerGen: 8,
    sizeW: 1, sizeH: 1, hp: 240, reqTech: 'steam_runes', cost: { iron: 6, copper: 6, spirit_stone: 3 },
    desc: '平时为电网提供 8 kW 电力。下雨或雷暴时还能收集电能，制成聚灵电池。',
  },
  seed_extractor: {
    id: 'seed_extractor', name: '种子提取机', cat: 'farming', icon: '提', uiIcon: 'seed',
    solid: true, isSeedExtractor: true, isArtisanStation: true, isWorkshopStation: true, artisanKind: 'seed_extractor',
    sizeW: 1, sizeH: 1, hp: 200, reqTech: 'agriculture', cost: { wood: 12, iron: 6, copper: 4, spirit_stone: 2 },
    desc: '投入作物，30 秒留种两份。太古仙果、虚空星果和七彩晶果可借近旁花粉杂交育种。',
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
    name: '酿酒桶',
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
    name: '腌制坛',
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
    name: '乳酪榨油机',
    exact: Object.freeze({
      spirit_milk: { out: 'artisan_cheese', qty: 1, timeSec: 36 },
      large_spirit_milk: { out: 'artisan_cheese', qty: 1, timeSec: 36, minQuality: 'gold' },
      goat_milk: { out: 'artisan_goat_cheese', qty: 1, timeSec: 42 },
      spirit_egg: { out: 'artisan_mayo', qty: 1, timeSec: 30 },
      gold_spirit_egg: { out: 'artisan_mayo', qty: 1, timeSec: 30, minQuality: 'gold' },
      duck_egg: { out: 'artisan_duck_mayo', qty: 1, timeSec: 35 },
      spirit_wool: { out: 'artisan_cloth', qty: 1, timeSec: 45 },
      wild_truffle: { out: 'artisan_truffle_oil', qty: 1, timeSec: 55 },
      star_blueberry: { out: 'fert_retain', qty: 1, timeSec: 34 },
      purple_eggplant: { out: 'fert_speed', qty: 1, timeSec: 38 },
      frost_plum: { out: 'fert_quality', qty: 1, timeSec: 44 },
    }),
    byCropGroup: Object.freeze({}),
  }),

  drying_rack: Object.freeze({
    id: 'drying_rack',
    name: '烘干架',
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
    name: '养蜂箱',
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
    name: '避雷集电柱',
    passive: true,
    weatherTriggers: Object.freeze(['rain', 'storm', 'thunder']),
    cycleSec: 90,
    out: 'battery',
    qty: 1,
  }),

  seed_extractor: Object.freeze({
    id: 'seed_extractor',
    name: '种子提取机',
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
  artisan_aged_wine: {
    id: 'artisan_aged_wine', name: '窖藏续命·一次', durationSec: 90,
  },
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
    defBonus: 14, maxHpBonus: 35, rescueHeal: 0.35,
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
    speedMult: 1.18, combatDmgMult: 1.20, defBonus: 18, luckBonus: 0.35, rescueHeal: 0.60,
    farmYieldMult: 1.25, qiRegenBonus: 3.5, cultMult: 1.25,
  },
  artisan_coffee: {
    id: 'artisan_coffee', name: '咖啡提神', durationSec: 150,
    speedMult: 1.22, atkSpeedMult: 1.08,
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
    desc: '手工调酿陈酿灵果酒（使用【酿酒桶】仅需 1 份鲜果即可高倍增值）。',
  },
  {
    id: 'craft_artisan_juice', name: '手榨·百草清灵汁', cat: 'food',
    out: { artisan_juice: 1 }, in: { cauliflower_jade: 1, turnip_jade: 1 },
    desc: '手工榨取百草清灵汁（使用【酿酒桶】单株时蔬即可自动产出）。',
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
    desc: '手工焙泡青云玉露茶（投入【酿酒桶】仅需 1 份云雾灵茶即可泡成）。',
  },
  {
    id: 'craft_artisan_coffee', name: '手焙·现磨咖啡', cat: 'food',
    out: { artisan_coffee: 1 }, in: { golden_corn: 2, wild_hazelnut: 1 },
    desc: '用烘香的玉米和榛子磨制谷物咖啡。喝下后走得更快。',
  },
  {
    id: 'craft_artisan_aged_wine', name: '手窖·百岁窖藏仙酿', cat: 'food',
    out: { artisan_aged_wine: 1 }, in: { artisan_fruit_wine: 2, spirit_stone: 2 },
    desc: '以灵石封坛催熟百岁窖藏仙酿（使用【酿酒桶】慢陈化仅需 1 坛果酒）。',
  },
  {
    id: 'craft_artisan_dried_fruit', name: '手焙·蜜渍灵果干', cat: 'food',
    out: { artisan_dried_fruit: 1 }, in: { frost_cranberry: 3, coal: 2 },
    desc: '炭火手焙蜜渍灵果干（使用【灵植烘干架】自然风干仅需 1 份鲜果）。',
  },
];
