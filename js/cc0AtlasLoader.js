// CC0 1.0 专业像素美术图集异步加载与切片装配器（Kenney + NinjaAdventure 公共领域素材）
// 浏览器端加载 assets/cc0/*.png（总计 ~133KB），以像素级最近邻清晰切片覆盖地皮、树木、农田、机器、建筑、动物与物品图标；
// Node 自动化测试环境自动静默跳过，保持程序化精灵兜底 100% 兼容。

const ATLAS_SOURCES = Object.freeze({
  tiny_town: 'assets/cc0/atlas_tiny_town.png',
  tiny_farm: 'assets/cc0/atlas_tiny_farm.png',
  tiny_dungeon: 'assets/cc0/atlas_tiny_dungeon.png',
  industrial: 'assets/cc0/atlas_industrial.png',
  food: 'assets/cc0/atlas_food.png',
  scifi_struct: 'assets/cc0/atlas_scifi_struct.png',
  ninja_floor: 'assets/cc0/ninja_floor.png',
  ninja_village: 'assets/cc0/ninja_village.png',
  ninja_interior: 'assets/cc0/ninja_interior.png',
  ninja_pig: 'assets/cc0/ninja_pig.png',
});

function loadImage(src) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') return resolve(null);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function sliceRect(img, sx, sy, sw, sh, dw = sw, dh = sh) {
  const c = document.createElement('canvas');
  c.width = dw;
  c.height = dh;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
  return c;
}

function sliceGrid(img, idx, tileW, tileH, cols, outW = tileW * 2, outH = tileH * 2) {
  const row = Math.floor(idx / cols);
  const col = idx % cols;
  return sliceRect(img, col * tileW, row * tileH, tileW, tileH, outW, outH);
}

// 组合多块 16x16 图块为高清完整建筑（2× 像素缩放，边缘清晰锐利）
function composeGrid(img, indices2D, tileW, tileH, cols, scale = 2) {
  const rows = indices2D.length;
  const wCols = indices2D[0].length;
  const c = document.createElement('canvas');
  c.width = wCols * tileW * scale;
  c.height = rows * tileH * scale;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < wCols; k++) {
      const idx = indices2D[r][k];
      if (idx == null || idx < 0) continue;
      const sr = Math.floor(idx / cols);
      const sc = idx % cols;
      ctx.drawImage(img, sc * tileW, sr * tileH, tileW, tileH, k * tileW * scale, r * tileH * scale, tileW * scale, tileH * scale);
    }
  }
  return c;
}

// 给草地叠加柔和有机质感微变体，消除大片重复网格感
function makeGrassVariant(baseImg, sx, sy, sw, sh, tintAlpha = 0, tintColor = '#000', overlayImg = null, ox = 0, oy = 0) {
  const c = sliceRect(baseImg, sx, sy, sw, sh, 32, 32);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  if (tintAlpha > 0) {
    ctx.fillStyle = tintColor;
    ctx.globalAlpha = tintAlpha;
    ctx.fillRect(0, 0, 32, 32);
    ctx.globalAlpha = 1;
  }
  if (overlayImg) {
    ctx.drawImage(overlayImg, ox, oy, sw, sh, 0, 0, 32, 32);
  }
  return c;
}

export async function loadCc0SpritesIntoBank(bank, onReady = null) {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return { ok: false, reason: 'headless' };
  const entries = await Promise.all(
    Object.entries(ATLAS_SOURCES).map(async ([k, url]) => [k, await loadImage(url)])
  );
  const imgs = Object.fromEntries(entries);
  const loadedCount = Object.values(imgs).filter(Boolean).length;
  if (loadedCount === 0) return { ok: false, reason: 'none_loaded' };

  const town = imgs.tiny_town;
  const farm = imgs.tiny_farm;
  const dung = imgs.tiny_dungeon;
  const ind = imgs.industrial;
  const food = imgs.food;
  const scifi = imgs.scifi_struct;
  const nFloor = imgs.ninja_floor;
  const nVillage = imgs.ninja_village;
  const nInterior = imgs.ninja_interior;
  const nPig = imgs.ninja_pig;

  // =========================================================================
  // 1. 地皮与环境材质（星露谷级温暖明快色调 + 丰富生态细节变体）
  // =========================================================================
  if (town) {
    // 6 套青草地皮变体（以柔和平静的纯草与轻草丛为主，仅 1/6 点缀精致野花，告别杂乱斑点）
    const gPlain = sliceGrid(town, 0, 16, 16, 12, 32, 32);
    const gTuft = sliceGrid(town, 1, 16, 16, 12, 32, 32);
    const gFlower = sliceGrid(town, 2, 16, 16, 12, 32, 32);
    const gPlainWarm = makeGrassVariant(town, 0, 0, 16, 16, 0.05, '#fef08a');
    const gPlainCool = makeGrassVariant(town, 0, 0, 16, 16, 0.05, '#1e3a5f');
    bank.tiles.grass = gPlain;
    bank.tiles.grass_0 = gPlain;
    bank.tiles.grass_1 = gPlainWarm;
    bank.tiles.grass_2 = gPlainCool;
    bank.tiles.grass_3 = gTuft;
    bank.tiles.grass_4 = gPlain;
    bank.tiles.grass_5 = gFlower;

    // 柔和土路与乡间小径
    const dirt = sliceGrid(town, 25, 16, 16, 12, 32, 32);
    const dirtEdge = sliceGrid(town, 13, 16, 16, 12, 32, 32);
    bank.tiles.road = dirt;
    bank.tiles.dirt = dirt;
    bank.tiles.ruins_plain = dirtEdge;
    for (let i = 0; i < 6; i++) bank.tiles[`ruins_plain_${i}`] = i % 2 === 0 ? dirt : dirtEdge;
  }

  if (farm) {
    // 星露谷风湿润/干燥深耕农田
    const dryIds = [0, 12, 24, 36, 0, 24];
    const wetIds = [1, 13, 25, 37, 1, 25];
    bank.tiles.tilled_dry = sliceGrid(farm, 0, 16, 16, 12, 32, 32);
    bank.tiles.tilled_wet = sliceGrid(farm, 1, 16, 16, 12, 32, 32);
    for (let i = 0; i < 6; i++) {
      bank.tiles[`tilled_dry_${i}`] = sliceGrid(farm, dryIds[i], 16, 16, 12, 32, 32);
      bank.tiles[`tilled_wet_${i}`] = sliceGrid(farm, wetIds[i], 16, 16, 12, 32, 32);
    }
  }

  if (nInterior) {
    // 精致青石庭院 & 殿堂石板 & 深邃地穴石砖
    const stoneFloor = sliceRect(nInterior, 192, 16, 16, 16, 32, 32);
    const stoneFloor2 = sliceRect(nInterior, 208, 16, 16, 16, 32, 32);
    const templeFloor = sliceRect(nInterior, 192, 112, 16, 16, 32, 32);
    const templeFloor2 = sliceRect(nInterior, 208, 112, 16, 16, 32, 32);
    const darkCobble = sliceRect(nInterior, 192, 208, 16, 16, 32, 32);
    const darkCobble2 = sliceRect(nInterior, 208, 208, 16, 16, 32, 32);
    bank.tiles.courtyard = stoneFloor;
    bank.tiles.stone_floor = templeFloor;
    bank.tiles.cave_stone = darkCobble;
    bank.tiles.basalt = darkCobble2;
    bank.tiles.cavern = darkCobble;
    for (let i = 0; i < 6; i++) {
      bank.tiles[`courtyard_${i}`] = i % 2 === 0 ? stoneFloor : stoneFloor2;
      bank.tiles[`stone_floor_${i}`] = i % 2 === 0 ? templeFloor : templeFloor2;
      bank.tiles[`cave_stone_${i}`] = i % 2 === 0 ? darkCobble : darkCobble2;
      bank.tiles[`cavern_${i}`] = i % 2 === 0 ? darkCobble : darkCobble2;
    }
  }

  if (dung) {
    const siegeStone = sliceGrid(dung, 40, 16, 16, 12, 32, 32);
    const dungeonBrick = sliceGrid(dung, 36, 16, 16, 12, 32, 32);
    bank.tiles.siege_stone = siegeStone;
    bank.tiles.ruin_floor = dungeonBrick;
    for (let i = 0; i < 6; i++) {
      bank.tiles[`siege_stone_${i}`] = i % 2 === 0 ? siegeStone : dungeonBrick;
    }
    for (let i = 0; i < 4; i++) {
      bank.tiles[`ruin_floor_${i}`] = i % 2 === 0 ? dungeonBrick : siegeStone;
    }
  }

  if (nFloor) {
    // 寒霜雪原 / 冻土
    const snowA = sliceRect(nFloor, 16, 240, 16, 16, 32, 32);
    const snowB = sliceRect(nFloor, 16, 288, 16, 16, 32, 32);
    bank.tiles.tundra = snowA;
    bank.tiles.snow = snowA;
    for (let i = 0; i < 6; i++) {
      bank.tiles[`tundra_${i}`] = i % 3 === 0 ? snowB : snowA;
    }
  }

  // =========================================================================
  // 2. 茂密立体树木、灌木、蘑菇、花卉与自然生态装饰（彻底替代简陋三角树！）
  // =========================================================================
  if (nVillage) {
    // 64×48 丰满多层圆冠大树（NinjaAdventure CC0 精品）
    const lushTree = sliceRect(nVillage, 0, 96, 64, 48, 64, 52);
    const roundTree = sliceRect(nVillage, 64, 96, 32, 32, 44, 48);
    bank.props.tree = lushTree;
    bank.props.pine = roundTree;
    bank.props.spirit_tree = lushTree;
  }
  if (town) {
    if (!bank.props.pine) bank.props.pine = sliceGrid(town, 16, 16, 16, 12, 40, 48);
    bank.props.bush = sliceGrid(town, 5, 16, 16, 12, 32, 32);
    bank.props.wild_shroom = sliceGrid(town, 29, 16, 16, 12, 28, 28);
  }
  if (farm) {
    bank.props.berry = sliceGrid(farm, 77, 16, 16, 12, 32, 32);
    bank.props.berry_bush = bank.props.berry;
    bank.props.wild_herb = sliceGrid(farm, 79, 16, 16, 12, 32, 32);
    bank.props.herb = bank.props.wild_herb;
    bank.props.stone = sliceGrid(farm, 88, 16, 16, 12, 32, 32);
    bank.props.bamboo = sliceGrid(farm, 15, 16, 16, 12, 38, 52);
  }

  // =========================================================================
  // 3. 多阶段精品农作物贴图（种子→幼苗→成长→丰收成熟）
  // =========================================================================
  if (farm) {
    const mapCrop4 = (cropId, [s0, s1, s2, s3]) => {
      bank.crops[`${cropId}_0`] = sliceGrid(farm, s0, 16, 16, 12, 32, 32);
      bank.crops[`${cropId}_1`] = sliceGrid(farm, s1, 16, 16, 12, 32, 32);
      bank.crops[`${cropId}_2`] = sliceGrid(farm, s2, 16, 16, 12, 32, 32);
      bank.crops[`${cropId}_3`] = sliceGrid(farm, s3, 16, 16, 12, 32, 32);
      bank.crops[cropId] = bank.crops[`${cropId}_3`];
    };
    mapCrop4('rice', [63, 64, 65, 65]);
    mapCrop4('cyberwheat', [63, 64, 65, 65]);
    mapCrop4('turnip_jade', [16, 17, 18, 18]);
    mapCrop4('spring_potato', [4, 5, 6, 6]);
    mapCrop4('honey_yam', [4, 5, 6, 6]);
    mapCrop4('golden_corn', [28, 29, 30, 30]);
    mapCrop4('crimson_tomato', [40, 41, 42, 42]);
    mapCrop4('spring_berry', [40, 41, 42, 77]);
    mapCrop4('autumn_bokchoy', [51, 52, 53, 53]);
    mapCrop4('cauliflower_jade', [51, 52, 53, 53]);
    mapCrop4('sun_flower', [80, 79, 82, 82]);
    mapCrop4('green_bean', [28, 29, 30, 30]);
    mapCrop4('jade_pumpkin', [51, 52, 53, 55]);
  }

  // =========================================================================
  // 4. 高品质建筑、工坊设备与科技工业设施（64×64 高清 RTS 科技建筑 + 田园屋舍）
  // =========================================================================
  if (town) {
    // 经典红瓦木屋（民居 / 客栈）
    bank.buildings.house = composeGrid(town, [
      [52, 53, 54],
      [72, 85, 75],
    ], 16, 16, 12, 1); // 48x32 -> scaled smoothly to footprint
    bank.buildings.sect_palace = composeGrid(town, [
      [48, 49, 50],
      [60, 63, 62],
      [76, 89, 79],
    ], 16, 16, 12, 2); // 96x96 3x3 宏伟青瓦大殿
    bank.buildings.bee_house = sliceGrid(town, 94, 16, 16, 12, 32, 32);
    bank.buildings.preserves_jar = sliceGrid(town, 107, 16, 16, 12, 32, 32);
    bank.buildings.pen_marker = sliceGrid(town, 83, 16, 16, 12, 32, 32);
    bank.buildings.ranch_fence = sliceGrid(town, 45, 16, 16, 12, 32, 32);
    bank.buildings.wood_wall = sliceGrid(town, 81, 16, 16, 12, 32, 32);
    bank.buildings.brick_wall = sliceGrid(town, 126, 16, 16, 12, 32, 32);
    bank.buildings.well = sliceGrid(town, 104, 16, 16, 12, 32, 32);
    bank.buildings.spirit_well = bank.buildings.well;
  }

  if (farm) {
    bank.buildings.shipping_bin = sliceGrid(farm, 75, 16, 16, 12, 32, 32);
    bank.buildings.keg_brewer = sliceGrid(farm, 84, 16, 16, 12, 32, 32);
    bank.buildings.ferment_barrel = bank.buildings.keg_brewer;
    bank.buildings.ferment_barrel_0 = bank.buildings.keg_brewer;
    bank.buildings.ferment_barrel_1 = bank.buildings.keg_brewer;
    bank.buildings.feed_trough = composeGrid(farm, [[111, 112]], 16, 16, 12, 1); // 32x16 -> Crisp trough
  }

  if (dung) {
    bank.buildings.chest = sliceGrid(dung, 89, 16, 16, 12, 32, 32);
    bank.buildings.storage_hub = sliceGrid(dung, 90, 16, 16, 12, 36, 36);
    bank.buildings.magma_smelter = sliceGrid(dung, 29, 16, 16, 12, 34, 34);
    bank.buildings.cage_trap = sliceGrid(dung, 41, 16, 16, 12, 32, 32);
    bank.buildings.spiral_stair = sliceGrid(dung, 56, 16, 16, 12, 32, 32);
    bank.buildings.anvil = sliceGrid(dung, 74, 16, 16, 12, 32, 32);
    // 2x1 屠宰台（清晰厚实木案 + 砧板质感）
    bank.buildings.butcher_table = composeGrid(dung, [[72, 72]], 16, 16, 12, 2);
  }

  // 64×64 真正高清科技工业设施（Kenney RTS Sci-Fi CC0，画质瞬间跃升星际工业级！）
  if (scifi) {
    const s64 = (idx, outSize = 48) => sliceGrid(scifi, idx, 64, 64, 8, outSize, outSize);
    bank.buildings.assembler = s64(2, 44);
    bank.buildings.assembler_0 = s64(2, 44);
    bank.buildings.assembler_1 = s64(2, 44);
    bank.buildings.furnace = s64(4, 42);
    bank.buildings.furnace_0 = s64(4, 42);
    bank.buildings.furnace_1 = s64(4, 42);
    bank.buildings.warehouse_grand = s64(3, 64);
    bank.buildings.academy = s64(5, 48);
    bank.buildings.spirit_reactor = s64(6, 54);
    for (let i = 0; i < 4; i++) bank.buildings[`spirit_reactor_${i}`] = bank.buildings.spirit_reactor;
    bank.buildings.solar_bagua = s64(7, 42);
    bank.buildings.drone_hub = s64(0, 48);
    bank.buildings.drone_hub_0 = bank.buildings.drone_hub;
    bank.buildings.drone_hub_1 = bank.buildings.drone_hub;
    bank.buildings.armory = s64(1, 56);
    bank.buildings.tesla_turret = s64(13, 40);
    bank.buildings.tesla_turret_0 = s64(13, 40);
    bank.buildings.tesla_turret_1 = s64(12, 40);
    bank.buildings.auto_turret = s64(15, 38);
    bank.buildings.turret = s64(14, 38);
  }

  if (ind) {
    bank.buildings.mech_lever = sliceGrid(ind, 74, 18, 18, 12, 32, 32);
    bank.buildings.mech_lever_on = sliceGrid(ind, 73, 18, 18, 12, 32, 32);
    bank.buildings.oil_press = sliceGrid(ind, 60, 18, 18, 12, 32, 32);
    bank.buildings.cheese_press = sliceGrid(ind, 61, 18, 18, 12, 32, 32);
    bank.buildings.lightning_rod = sliceGrid(ind, 65, 18, 18, 12, 32, 36);
  }

  // =========================================================================
  // 5. 牧场牲畜、地穴怪物与门人精绘贴图
  // =========================================================================
  if (farm) {
    const cow = sliceGrid(farm, 120, 16, 16, 12, 34, 34);
    const sheep = sliceGrid(farm, 119, 16, 16, 12, 30, 30);
    const chicken = sliceGrid(farm, 121, 16, 16, 12, 24, 24);
    bank.beasts.spirit_cow = bank.units.spirit_cow = cow;
    bank.beasts.spirit_sheep = bank.units.spirit_sheep = sheep;
    bank.beasts.spirit_chicken = bank.units.spirit_chicken = chicken;
    bank.units.disciple = sliceGrid(farm, 108, 16, 16, 12, 28, 32);
  }
  if (nPig) {
    const boar = sliceRect(nPig, 0, 0, 16, 16, 30, 30);
    bank.beasts.wild_boar = bank.units.wild_boar = boar;
  }
  if (dung) {
    bank.units.soldier = sliceGrid(dung, 96, 16, 16, 12, 28, 32);
    bank.units.vanguard = sliceGrid(dung, 97, 16, 16, 12, 28, 32);
    bank.units.disciple_female = sliceGrid(dung, 99, 16, 16, 12, 28, 32);
    bank.units.cavern_spider = bank.enemies.cavern_spider = sliceGrid(dung, 122, 16, 16, 12, 34, 34);
    bank.units.magma_crab = bank.enemies.magma_crab = sliceGrid(dung, 110, 16, 16, 12, 36, 36);
    bank.units.slime = bank.enemies.slime = sliceGrid(dung, 108, 16, 16, 12, 28, 28);
    bank.units.zombie = bank.enemies.zombie = sliceGrid(dung, 109, 16, 16, 12, 30, 32);
    bank.units.dark_mage = bank.enemies.dark_mage = sliceGrid(dung, 111, 16, 16, 12, 30, 32);
  }

  // =========================================================================
  // 6. 32×32 高清精致物品图标（工具 / 武器 / 作物 / 种子 / 农牧副产 / 饮品菜肴 / 丹药）
  // =========================================================================
  if (town) {
    bank.items.tool_pick = sliceGrid(town, 115, 16, 16, 12, 32, 32);
    bank.items.tool_axe = sliceGrid(town, 127, 16, 16, 12, 32, 32);
    bank.items.tool_hoe = sliceGrid(town, 128, 16, 16, 12, 32, 32);
    bank.items.wood = sliceGrid(town, 106, 16, 16, 12, 32, 32);
    bank.items.bee_house = sliceGrid(town, 94, 16, 16, 12, 32, 32);
    bank.items.preserves_jar = sliceGrid(town, 107, 16, 16, 12, 32, 32);
  }
  if (farm) {
    bank.items.rice = sliceGrid(farm, 67, 16, 16, 12, 32, 32);
    bank.items.seed_rice = sliceGrid(farm, 68, 16, 16, 12, 32, 32);
    bank.items.turnip_jade = sliceGrid(farm, 20, 16, 16, 12, 32, 32);
    bank.items.seed_turnip_jade = sliceGrid(farm, 21, 16, 16, 12, 32, 32);
    bank.items.golden_corn = sliceGrid(farm, 32, 16, 16, 12, 32, 32);
    bank.items.seed_golden_corn = sliceGrid(farm, 33, 16, 16, 12, 32, 32);
    bank.items.crimson_tomato = sliceGrid(farm, 46, 16, 16, 12, 32, 32);
    bank.items.seed_crimson_tomato = sliceGrid(farm, 44, 16, 16, 12, 32, 32);
    bank.items.spring_potato = sliceGrid(farm, 8, 16, 16, 12, 32, 32);
    bank.items.seed_spring_potato = sliceGrid(farm, 9, 16, 16, 12, 32, 32);
    bank.items.autumn_bokchoy = sliceGrid(farm, 55, 16, 16, 12, 32, 32);
    bank.items.seed_autumn_bokchoy = sliceGrid(farm, 56, 16, 16, 12, 32, 32);
    bank.items.sun_flower = sliceGrid(farm, 82, 16, 16, 12, 32, 32);
    bank.items.spirit_egg = sliceGrid(farm, 124, 16, 16, 12, 32, 32);
    bank.items.gold_spirit_egg = sliceGrid(farm, 124, 16, 16, 12, 32, 32);
    bank.items.spirit_milk = sliceGrid(farm, 122, 16, 16, 12, 32, 32);
    bank.items.large_spirit_milk = sliceGrid(farm, 122, 16, 16, 12, 32, 32);
    bank.items.goat_milk = sliceGrid(farm, 122, 16, 16, 12, 32, 32);
    bank.items.hay_bundle = sliceGrid(farm, 96, 16, 16, 12, 32, 32);
    bank.items.stone = sliceGrid(farm, 88, 16, 16, 12, 32, 32);
    bank.items.keg_brewer = sliceGrid(farm, 84, 16, 16, 12, 32, 32);
  }
  if (dung) {
    bank.items.wood_sword = sliceGrid(dung, 103, 16, 16, 12, 32, 32);
    bank.items.steel_sword = sliceGrid(dung, 106, 16, 16, 12, 32, 32);
    bank.items.flame_blade = sliceGrid(dung, 107, 16, 16, 12, 32, 32);
    bank.items.pill_qi = sliceGrid(dung, 116, 16, 16, 12, 32, 32);
    bank.items.pill_foundation = sliceGrid(dung, 115, 16, 16, 12, 32, 32);
    bank.items.antibiotic = sliceGrid(dung, 114, 16, 16, 12, 32, 32);
    bank.items.pill_sanity = sliceGrid(dung, 128, 16, 16, 12, 32, 32);
    bank.items.butcher_table = sliceGrid(dung, 72, 16, 16, 12, 32, 32);
  }
  if (food) {
    bank.items.fortress_ale = sliceGrid(food, 89, 18, 18, 12, 32, 32);
    bank.items.spirit_wine = sliceGrid(food, 85, 18, 18, 12, 32, 32);
    bank.items.artisan_fruit_wine = sliceGrid(food, 85, 18, 18, 12, 32, 32);
    bank.items.artisan_aged_wine = sliceGrid(food, 86, 18, 18, 12, 32, 32);
    bank.items.artisan_green_tea = sliceGrid(food, 82, 18, 18, 12, 32, 32);
    bank.items.dish_lavish_feast = sliceGrid(food, 92, 18, 18, 12, 32, 32);
    bank.items.dish_seafood_platter = sliceGrid(food, 87, 18, 18, 12, 32, 32);
    bank.items.dish_steamed_fish = sliceGrid(food, 104, 18, 18, 12, 32, 32);
    bank.items.dish_berry_cake = sliceGrid(food, 14, 18, 18, 12, 32, 32);
    bank.items.artisan_cheese = sliceGrid(food, 105, 18, 18, 12, 32, 32);
    bank.items.dish_fruit_pie = sliceGrid(food, 106, 18, 18, 12, 32, 32);
    bank.items.spirit_meal = sliceGrid(food, 90, 18, 18, 12, 32, 32);
  }
  if (ind) {
    bank.items.mechanism_gear = sliceGrid(ind, 99, 18, 18, 12, 32, 32);
    bank.items.steel_bearing = sliceGrid(ind, 83, 18, 18, 12, 32, 32);
  }

  // 清空 DataURL 缓存，让背包 / 快捷栏 / 灵市 / 图鉴自动刷出新 32×32 高清图标！
  bank._itemDataUrls = {};
  bank._unitDataUrls = {};
  bank.ships = await loadCc0Starships();
  bank.cc0Loaded = true;
  if (typeof onReady === 'function') {
    try { onReady(bank); } catch (_) {}
  }
  return { ok: true, loadedCount };
}

// =========================================================================
// 7. Kenney CC0 高清星际战舰与轨道母舰图集（彻底替换太空战与天穹临凡的多边形！）
// =========================================================================
const SHIP_SOURCES = Object.freeze({
  // 友方星舰（原图舰首朝上 -Y，rotateDeg = +90 转为朝右 +X）
  ally_interceptor: { src: 'assets/cc0/ships/ally_fighter_blue.png', rot: 90, w: 40, h: 48 },
  ally_frigate:     { src: 'assets/cc0/ships/ally_frigate_blue.png', rot: 90, w: 50, h: 60 },
  ally_cruiser:     { src: 'assets/cc0/ships/ally_cruiser_orange.png', rot: 90, w: 62, h: 72 },
  ally_qilin:       { src: 'assets/cc0/ships/ally_flagship_green.png', rot: 90, w: 56, h: 66 },
  // 友方巡天巨型母舰（station_21 原图竖直，rotateDeg = +90 转为横向宏伟蓝翼母舰）
  ally_flagship:    { src: 'assets/cc0/ships/station_21.png', rot: 90, w: 120, h: 78 },
  ally_orbital:     { src: 'assets/cc0/ships/station_21.png', rot: 90, w: 260, h: 160 },
  // 敌方星舰（原图舰首朝下 +Y，rotateDeg = -90 转为朝右 +X，spacebattle 渲染按角度自动旋转）
  enemy_fighter_r:  { src: 'assets/cc0/ships/enemy_red_1.png', rot: -90, w: 36, h: 40 },
  enemy_corvette_r: { src: 'assets/cc0/ships/enemy_red_2.png', rot: -90, w: 46, h: 52 },
  enemy_cruiser_r:  { src: 'assets/cc0/ships/ship_07.png', rot: -90, w: 72, h: 80 },
  enemy_fighter_b:  { src: 'assets/cc0/ships/enemy_black_1.png', rot: -90, w: 36, h: 40 },
  enemy_corvette_b: { src: 'assets/cc0/ships/enemy_black_2.png', rot: -90, w: 46, h: 52 },
  enemy_cruiser_b:  { src: 'assets/cc0/ships/ship_04.png', rot: -90, w: 66, h: 74 },
  enemy_cruiser_c:  { src: 'assets/cc0/ships/enemy_blue_3.png', rot: -90, w: 58, h: 64 },
  enemy_carrier:    { src: 'assets/cc0/ships/ship_06.png', rot: -90, w: 112, h: 76 },
  enemy_battleship: { src: 'assets/cc0/ships/ship_07.png', rot: -90, w: 150, h: 168 },
  enemy_dreadnought:{ src: 'assets/cc0/ships/station_20.png', rot: 90, w: 260, h: 110 },
  enemy_fortress:   { src: 'assets/cc0/ships/station_24.png', rot: 90, w: 240, h: 170 },
});

let _cachedShipsPromise = null;
let _cachedShips = null;

function buildRotatedShip(img, rotDeg, outW, outH) {
  const c = document.createElement('canvas');
  c.width = outW;
  c.height = outH;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((rotDeg * Math.PI) / 180);
  const drawW = (Math.abs(rotDeg) === 90) ? outH : outW;
  const drawH = (Math.abs(rotDeg) === 90) ? outW : outH;
  const scale = Math.min(drawW / img.width, drawH / img.height);
  const rw = img.width * scale;
  const rh = img.height * scale;
  ctx.drawImage(img, -rw / 2, -rh / 2, rw, rh);
  return c;
}

export function getCc0StarshipsSync() {
  return _cachedShips;
}

export function loadCc0Starships() {
  if (_cachedShips) return Promise.resolve(_cachedShips);
  if (_cachedShipsPromise) return _cachedShipsPromise;
  if (typeof document === 'undefined' || typeof Image === 'undefined') return Promise.resolve(null);
  _cachedShipsPromise = Promise.all(
    Object.entries(SHIP_SOURCES).map(async ([key, cfg]) => {
      const img = await loadImage(cfg.src);
      if (!img) return [key, null];
      return [key, buildRotatedShip(img, cfg.rot, cfg.w, cfg.h)];
    })
  ).then((pairs) => {
    const map = {};
    for (const [k, v] of pairs) if (v) map[k] = v;
    _cachedShips = Object.keys(map).length > 0 ? map : null;
    return _cachedShips;
  });
  return _cachedShipsPromise;
}
