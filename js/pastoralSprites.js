// =========================================================================
// LINGSHU ERA v3.7.0 - Pastoral Encyclopedia Procedural HD Pixel Sprites
// 100% original procedural offscreen Canvas pixel art (zero external images):
//   - 24 seasonal/rare crops x 5 growth stages (120 sprites @ 32x32)
//   - 10 pastoral workshop & farming artifact buildings (32x32 + 16x16 icons)
//   - 139 pastoral items (24 produce + 24 seed bags + 3 fertilizers +
//     16 foraging/sap + 10 ranch + 16 artisan + 16 fish/seafood +
//     6 gems + 4 geodes + 8 relics + 12 dishes @ 16x16)
// =========================================================================

export const PASTORAL_CROP_IDS = Object.freeze([
  'turnip_jade', 'green_bean', 'cauliflower_jade', 'spring_berry', 'spring_potato', 'jade_garlic',
  'sun_melon', 'flame_pepper', 'star_blueberry', 'golden_corn', 'crimson_tomato', 'sun_flower',
  'jade_pumpkin', 'purple_eggplant', 'frost_cranberry', 'violet_grape', 'honey_yam', 'autumn_bokchoy',
  'winter_root', 'frost_plum', 'ancient_immortal_fruit', 'void_starfruit', 'spirit_tea_leaf', 'sweet_gem_berry',
]);

export const PASTORAL_BUILDING_IDS = Object.freeze([
  'sprinkler_basic', 'sprinkler_quality', 'sprinkler_jade', 'scarecrow_ward',
  'artisan_keg', 'artisan_jar', 'artisan_press', 'bee_house',
  'lightning_collector', 'seed_extractor',
]);

export const PASTORAL_ITEM_IDS = Object.freeze([
  // 24 harvested produce
  ...PASTORAL_CROP_IDS,
  // 24 seed bags
  ...PASTORAL_CROP_IDS.map((id) => `seed_${id}`),
  // 3 advanced fertilizers
  'fert_speed', 'fert_quality', 'fert_retain',
  // 16 seasonal foraging & tree sap/syrup
  'wild_bamboo_shoot', 'wild_leek', 'wild_plum_berry', 'summer_lotus_seed',
  'cicada_shell', 'wild_hazelnut', 'wild_chanterelle', 'wild_morel',
  'wild_truffle', 'snow_yam', 'crystal_winter_berry', 'tree_sap',
  'oak_resin', 'pine_tar', 'maple_syrup', 'wild_honey',
  // 10 ranch products
  'spirit_egg', 'gold_spirit_egg', 'duck_egg', 'duck_feather',
  'spirit_milk', 'large_spirit_milk', 'goat_milk', 'spirit_wool',
  'rabbit_foot', 'fish_roe',
  // 16 artisan workshop goods
  'artisan_fruit_wine', 'artisan_juice', 'artisan_jam', 'artisan_pickles',
  'artisan_cheese', 'artisan_goat_cheese', 'artisan_mayo', 'artisan_duck_mayo',
  'artisan_cloth', 'artisan_truffle_oil', 'artisan_caviar', 'artisan_flower_honey',
  'artisan_green_tea', 'artisan_coffee', 'artisan_aged_wine', 'artisan_dried_fruit',
  // 16 four-season fish & seafood
  'fish_crucian', 'fish_bass', 'fish_carp', 'fish_eel',
  'fish_sturgeon', 'fish_salmon', 'fish_catfish', 'fish_puffer',
  'fish_tuna', 'fish_swordfish', 'fish_crab', 'fish_shrimp',
  'fish_clam', 'fish_lobster', 'fish_sea_cucumber', 'fish_legend_dragon',
  // 6 gems + 4 geodes + 8 relics
  'gem_amethyst', 'gem_emerald', 'gem_ruby', 'gem_aquamarine', 'gem_topaz', 'gem_diamond',
  'geode_earth', 'geode_frozen', 'geode_magma', 'geode_omni',
  'relic_ancient_bone', 'relic_jade_pendant', 'relic_bronze_mirror', 'relic_star_compass',
  'relic_dynasty_coin', 'relic_gold_seal', 'relic_scroll_shard', 'relic_ancient_seed_fossil',
  // 12 dishes
  'dish_fried_egg', 'dish_cheese_potato', 'dish_berry_cake', 'dish_veggie_soup',
  'dish_pumpkin_stew', 'dish_glazed_yam', 'dish_steamed_fish', 'dish_truffle_risotto',
  'dish_fruit_pie', 'dish_ginger_tea', 'dish_seafood_platter', 'dish_lavish_feast',
]);

// Crop visual blueprints for 5-stage 32x32 botanical growth + matching seed bag emblem
const CROP_SPECS = Object.freeze({
  turnip_jade:            { arch: 'root',      season: 'spring', outline: '#142616', leaf: '#3fa34d', leafHi: '#7ee081', main: '#d8f3dc', shade: '#95d5b2', hi: '#ffffff', accent: '#52b788', seed: '#d4a373' },
  green_bean:             { arch: 'trellis',   season: 'spring', outline: '#122412', leaf: '#2d8a3e', leafHi: '#68d36c', main: '#4ade80', shade: '#15803d', hi: '#bbf7d0', accent: '#fef08a', seed: '#86efac' },
  cauliflower_jade:       { arch: 'head',      season: 'spring', outline: '#142416', leaf: '#2f855a', leafHi: '#68d391', main: '#eef7ed', shade: '#bfd8bd', hi: '#ffffff', accent: '#9ae6b4', seed: '#e2e8f0' },
  spring_berry:           { arch: 'bush',      season: 'spring', outline: '#220e12', leaf: '#2f8a3e', leafHi: '#66cc66', main: '#ef4444', shade: '#b91c1c', hi: '#fca5a5', accent: '#fef08a', seed: '#f87171' },
  spring_potato:          { arch: 'root',      season: 'spring', outline: '#24180c', leaf: '#3c8c38', leafHi: '#74c960', main: '#d4a36a', shade: '#9c6b36', hi: '#f2d3a2', accent: '#7c5328', seed: '#c89658' },
  jade_garlic:            { arch: 'garlic',    season: 'spring', outline: '#18241b', leaf: '#34a853', leafHi: '#7ee38e', main: '#f1f5ec', shade: '#b7cbb8', hi: '#ffffff', accent: '#86efac', seed: '#e6edd8' },

  sun_melon:              { arch: 'gourd',     season: 'summer', outline: '#260e16', leaf: '#3a8f3e', leafHi: '#74cf66', main: '#fb7185', shade: '#be123c', hi: '#fde68a', accent: '#facc15', seed: '#fda4af' },
  flame_pepper:           { arch: 'pepper',    season: 'summer', outline: '#260e0a', leaf: '#2e853c', leafHi: '#68cc64', main: '#f97316', shade: '#b91c1c', hi: '#fef08a', accent: '#ef4444', seed: '#fb923c' },
  star_blueberry:         { arch: 'bush',      season: 'summer', outline: '#0e1629', leaf: '#2b7a52', leafHi: '#5ac489', main: '#3b82f6', shade: '#1d4ed8', hi: '#bfdbfe', accent: '#38f9d7', seed: '#60a5fa' },
  golden_corn:            { arch: 'corn',      season: 'summer', outline: '#1e1b0a', leaf: '#3c8f3b', leafHi: '#76cf62', main: '#facc15', shade: '#ca8a04', hi: '#fef9c3', accent: '#f97316', seed: '#eab308' },
  crimson_tomato:         { arch: 'tomato',    season: 'summer', outline: '#240c0c', leaf: '#2d823b', leafHi: '#66c964', main: '#dc2626', shade: '#991b1b', hi: '#fca5a5', accent: '#4ade80', seed: '#ef4444' },
  sun_flower:             { arch: 'sunflower', season: 'summer', outline: '#241908', leaf: '#388e3c', leafHi: '#72cf68', main: '#facc15', shade: '#d97706', hi: '#fef08a', accent: '#5c3310', seed: '#a16207' },

  jade_pumpkin:           { arch: 'gourd',     season: 'autumn', outline: '#241408', leaf: '#4b7f36', leafHi: '#82b858', main: '#ea580c', shade: '#9a3412', hi: '#fdba74', accent: '#22c55e', seed: '#fb923c' },
  purple_eggplant:        { arch: 'eggplant',  season: 'autumn', outline: '#1a0c24', leaf: '#377d42', leafHi: '#6abf69', main: '#7e22ce', shade: '#4c1d95', hi: '#d8b4fe', accent: '#4ade80', seed: '#a855f7' },
  frost_cranberry:        { arch: 'bush',      season: 'autumn', outline: '#240b14', leaf: '#7c4a2d', leafHi: '#b4693e', main: '#e11d48', shade: '#881337', hi: '#fda4af', accent: '#e0f2fe', seed: '#fb7185' },
  violet_grape:           { arch: 'trellis',   season: 'autumn', outline: '#1c0c26', leaf: '#3d7d3f', leafHi: '#72b862', main: '#9333ea', shade: '#581c87', hi: '#e9d5ff', accent: '#c084fc', seed: '#a855f7' },
  honey_yam:              { arch: 'root',      season: 'autumn', outline: '#24120a', leaf: '#4d823b', leafHi: '#8ac464', main: '#d97706', shade: '#92400e', hi: '#fde68a', accent: '#f59e0b', seed: '#d97706' },
  autumn_bokchoy:         { arch: 'bokchoy',   season: 'autumn', outline: '#102418', leaf: '#16a34a', leafHi: '#4ade80', main: '#ecfdf5', shade: '#a7f3d0', hi: '#ffffff', accent: '#22c55e', seed: '#6ee7b7' },

  winter_root:            { arch: 'winterroot', season: 'winter', outline: '#101d2b', leaf: '#5c8aa8', leafHi: '#bae6fd', main: '#c4a484', shade: '#7c5d41', hi: '#e0f2fe', accent: '#7dd3fc', seed: '#93c5fd' },
  frost_plum:             { arch: 'plum',       season: 'winter', outline: '#1d1024', leaf: '#4e6e82', leafHi: '#cbd5e1', main: '#ec4899', shade: '#9d174d', hi: '#fbcfe8', accent: '#f8fafc', seed: '#f472b6' },
  ancient_immortal_fruit: { arch: 'ancient',    season: 'rare',   outline: '#091a26', leaf: '#0d9488', leafHi: '#5eead4', main: '#06b6d4', shade: '#0e7490', hi: '#cffafe', accent: '#facc15', seed: '#38f9d7' },
  void_starfruit:         { arch: 'starfruit',  season: 'rare',   outline: '#160c26', leaf: '#4338ca', leafHi: '#818cf8', main: '#facc15', shade: '#d97706', hi: '#fef9c3', accent: '#c084fc', seed: '#fde047' },
  spirit_tea_leaf:        { arch: 'tea',        season: 'rare',   outline: '#0c2016', leaf: '#15803d', leafHi: '#4ade80', main: '#86efac', shade: '#166534', hi: '#ecfdf5', accent: '#38f9d7', seed: '#4ade80' },
  sweet_gem_berry:        { arch: 'gemberry',   season: 'rare',   outline: '#240818', leaf: '#14532d', leafHi: '#22c55e', main: '#e11d48', shade: '#881337', hi: '#fda4af', accent: '#c084fc', seed: '#f43f5e' },
});

const SEASON_POUCH = Object.freeze({
  spring: { bg: '#907046', hi: '#d9c090', seal: '#52b788' },
  summer: { bg: '#9c6838', hi: '#e6c288', seal: '#e0a038' },
  autumn: { bg: '#8a5236', hi: '#d6a47c', seal: '#d97706' },
  winter: { bg: '#486682', hi: '#94b8d6', seal: '#7dd3fc' },
  rare:   { bg: '#433566', hi: '#8d7cb8', seal: '#d4a652' },
});

export function registerPastoralSprites(sprites, helpers) {
  const { makeOutlinedSprite, px, pxLine, pxEllipse, pxRing } = helpers;
  const mk16 = (outline, fn) => makeOutlinedSprite(16, 16, outline, fn);
  const mk32 = (outline, fn) => makeOutlinedSprite(32, 32, outline, fn);

  // =========================================================================
  // 1) 24 SEASONAL & RARE CROPS x 5 GROWTH STAGES (120 sprites @ 32x32)
  // =========================================================================
  function drawSeedsStage(ctx, sp) {
    for (const [x, y] of [[9, 23], [16, 20], [23, 24], [13, 15]]) {
      pxEllipse(ctx, x, y + 1, 2.3, 1.5, '#6b4724');
      pxEllipse(ctx, x, y, 2.0, 1.4, sp.seed);
      px(ctx, x - 1, y - 1, 1, 1, '#ffffff');
    }
  }

  function drawSproutStage(ctx, sp) {
    for (const [x, y] of [[10, 25], [16, 22], [22, 26]]) {
      px(ctx, x, y - 4, 2, 5, sp.leaf);
      pxEllipse(ctx, x - 2, y - 5, 2.4, 1.5, sp.leafHi);
      pxEllipse(ctx, x + 3, y - 5, 2.4, 1.5, sp.leaf);
      px(ctx, x - 2, y - 6, 2, 1, '#dcfce7');
    }
  }

  function drawTrellisFrame(ctx) {
    // Sturdy bamboo cross-trellis frame planted in soil
    px(ctx, 8, 5, 2, 24, '#7c4b23');
    px(ctx, 8, 5, 1, 23, '#b87c45');
    px(ctx, 22, 5, 2, 24, '#7c4b23');
    px(ctx, 22, 5, 1, 23, '#b87c45');
    px(ctx, 7, 9, 18, 2, '#9a6130');
    px(ctx, 7, 17, 18, 2, '#9a6130');
    px(ctx, 8, 9, 16, 1, '#cf9458');
    px(ctx, 8, 17, 16, 1, '#cf9458');
  }

  for (const cropId of PASTORAL_CROP_IDS) {
    const sp = CROP_SPECS[cropId];
    for (let s = 0; s < 5; s++) {
      sprites.crops[`${cropId}_${s}`] = mk32(sp.outline, (ctx) => {
        if (sp.arch === 'trellis') {
          drawTrellisFrame(ctx);
          if (s === 0) {
            for (const x of [11, 16, 20]) {
              pxEllipse(ctx, x, 26, 2, 1.4, sp.seed);
              px(ctx, x - 1, 25, 1, 1, '#ffffff');
            }
          } else if (s === 1) {
            pxLine(ctx, 10, 27, 15, 19, sp.leaf, 2);
            pxLine(ctx, 21, 27, 17, 20, sp.leaf, 2);
            pxEllipse(ctx, 13, 21, 2.5, 1.6, sp.leafHi);
            pxEllipse(ctx, 19, 22, 2.5, 1.6, sp.leafHi);
          } else if (s === 2) {
            for (const [vx, vy] of [[10, 14], [16, 12], [21, 15], [13, 21], [19, 20]]) {
              pxEllipse(ctx, vx, vy, 3.6, 2.6, sp.leaf);
              pxEllipse(ctx, vx - 1, vy - 1, 2.2, 1.5, sp.leafHi);
            }
            pxLine(ctx, 11, 26, 12, 10, sp.leaf, 2);
            pxLine(ctx, 20, 26, 19, 10, sp.leaf, 2);
          } else if (s === 3) {
            for (const [vx, vy] of [[9, 11], [16, 9], [22, 11], [11, 17], [17, 16], [22, 18], [14, 22]]) {
              pxEllipse(ctx, vx, vy, 4.0, 3.0, sp.leaf);
              pxEllipse(ctx, vx - 1, vy - 1, 2.4, 1.6, sp.leafHi);
            }
            // Young pods / budding grapes
            for (const [fx, fy] of [[12, 13], [19, 14], [15, 20]]) {
              pxEllipse(ctx, fx, fy, 1.8, 2.4, sp.shade);
              px(ctx, fx, fy - 1, 1, 1, sp.hi);
            }
          } else {
            // Stage 4: Lush vine heavy with hanging bean pods OR grape clusters
            for (const [vx, vy] of [[9, 10], [16, 8], [23, 10], [10, 16], [16, 15], [22, 16], [13, 22], [19, 22]]) {
              pxEllipse(ctx, vx, vy, 4.2, 3.2, sp.leaf);
              pxEllipse(ctx, vx - 1, vy - 1, 2.4, 1.6, sp.leafHi);
            }
            if (cropId === 'green_bean') {
              for (const [bx, by] of [[10, 12], [14, 15], [19, 12], [22, 17], [12, 20]]) {
                px(ctx, bx, by, 2, 7, sp.shade);
                px(ctx, bx, by, 1, 6, sp.main);
                px(ctx, bx, by + 1, 1, 2, sp.hi);
                px(ctx, bx + 1, by + 5, 2, 2, sp.main);
              }
              px(ctx, 16, 7, 2, 2, sp.accent);
            } else {
              // Heavy triangular clusters of lustrous violet grapes
              for (const [gx, gy] of [[11, 13], [19, 13], [15, 19]]) {
                for (const [dx, dy] of [[-2, 0], [0, 0], [2, 0], [-1, 2], [1, 2], [0, 4]]) {
                  pxEllipse(ctx, gx + dx, gy + dy, 1.7, 1.7, sp.shade);
                  px(ctx, gx + dx - 1, gy + dy - 1, 2, 2, sp.main);
                  px(ctx, gx + dx - 1, gy + dy - 1, 1, 1, sp.hi);
                }
              }
            }
          }
          return;
        }

        // Stages 0 & 1 shared clean foundation for ground crops
        if (s === 0) {
          drawSeedsStage(ctx, sp);
          return;
        }
        if (s === 1) {
          drawSproutStage(ctx, sp);
          return;
        }

        if (sp.arch === 'root' || sp.arch === 'garlic' || sp.arch === 'winterroot') {
          if (s === 2) {
            pxEllipse(ctx, 16, 25, 6, 2.2, '#6b4724');
            for (const [lx, ly] of [[12, 19], [16, 16], [20, 19]]) {
              pxLine(ctx, 16, 24, lx, ly, sp.leaf, 2);
              pxEllipse(ctx, lx, ly - 1, 3.2, 2.2, sp.leafHi);
            }
          } else if (s === 3) {
            pxEllipse(ctx, 16, 26, 7, 2.5, '#6b4724');
            pxEllipse(ctx, 16, 23, 5.2, 4.0, sp.shade);
            pxEllipse(ctx, 16, 22, 4.2, 3.0, sp.main);
            for (const [lx, ly] of [[10, 15], [16, 12], [22, 15], [13, 18], [19, 18]]) {
              pxLine(ctx, 16, 20, lx, ly, sp.leaf, 2);
              pxEllipse(ctx, lx, ly - 1, 3.5, 2.4, sp.leafHi);
            }
          } else {
            // Stage 4: Plump ripe root/tuber/garlic bulb peeking strongly above warm soil
            pxEllipse(ctx, 16, 27, 8, 2.4, '#5c3c1e');
            // Lush crown leaves behind/above
            for (const [lx, ly] of [[9, 13], [13, 9], [16, 8], [19, 9], [23, 13]]) {
              pxLine(ctx, 16, 18, lx, ly, sp.leaf, 2);
              pxEllipse(ctx, lx, ly - 1, 3.5, 2.3, sp.leafHi);
            }
            if (sp.arch === 'garlic') {
              // Ribbed multi-clove jade garlic bulb
              pxEllipse(ctx, 16, 22, 7.0, 5.4, sp.shade);
              pxEllipse(ctx, 12, 22, 3.0, 4.6, sp.main);
              pxEllipse(ctx, 20, 22, 3.0, 4.6, sp.main);
              pxEllipse(ctx, 16, 21, 3.6, 5.2, sp.hi);
              px(ctx, 15, 16, 2, 2, sp.accent);
            } else if (sp.arch === 'winterroot') {
              // Gnarled winter root with gleaming ice crystals
              pxEllipse(ctx, 16, 22, 6.2, 5.2, sp.shade);
              pxEllipse(ctx, 15, 21, 5.0, 4.4, sp.main);
              pxLine(ctx, 12, 25, 10, 28, sp.shade, 2);
              pxLine(ctx, 20, 25, 22, 28, sp.shade, 2);
              px(ctx, 13, 18, 2, 3, sp.accent);
              px(ctx, 18, 20, 2, 3, sp.hi);
              px(ctx, 15, 14, 2, 2, '#ffffff');
            } else {
              // Turnip / Potato / Honey Yam
              pxEllipse(ctx, 16, 22, 7.2, 5.8, sp.shade);
              pxEllipse(ctx, 15, 21, 6.0, 4.8, sp.main);
              pxEllipse(ctx, 13, 19, 2.8, 2.0, sp.hi);
              if (cropId === 'turnip_jade') {
                px(ctx, 11, 17, 10, 2, sp.accent);
                px(ctx, 15, 27, 2, 2, sp.main);
              } else if (cropId === 'spring_potato') {
                pxEllipse(ctx, 22, 25, 3.6, 2.6, sp.shade);
                pxEllipse(ctx, 22, 24, 2.8, 2.0, sp.main);
                px(ctx, 14, 22, 1, 1, sp.accent);
                px(ctx, 18, 20, 1, 1, sp.accent);
              } else {
                // Honey yam twin tapered sweet potatoes
                pxEllipse(ctx, 11, 24, 3.6, 2.6, sp.accent);
                px(ctx, 13, 19, 3, 2, sp.hi);
              }
            }
          }
        } else if (sp.arch === 'head' || sp.arch === 'bokchoy') {
          if (s === 2) {
            pxEllipse(ctx, 16, 22, 7.5, 4.8, sp.leaf);
            pxEllipse(ctx, 16, 20, 5.5, 3.4, sp.leafHi);
          } else if (s === 3) {
            pxEllipse(ctx, 16, 21, 9.5, 6.4, sp.leaf);
            pxEllipse(ctx, 16, 19, 7.5, 4.8, sp.leafHi);
            pxEllipse(ctx, 16, 19, 4.4, 3.6, sp.shade);
            pxEllipse(ctx, 16, 18, 3.2, 2.6, sp.main);
          } else {
            // Stage 4: Grand cauliflower dome OR crisp bokchoy rosette
            pxEllipse(ctx, 16, 21, 11.5, 7.5, sp.leaf);
            for (const [lx, ly] of [[7, 20], [25, 20], [10, 14], [22, 14], [16, 26]]) {
              pxEllipse(ctx, lx, ly, 4.0, 3.0, sp.leafHi);
            }
            if (sp.arch === 'head') {
              pxEllipse(ctx, 16, 18, 7.5, 6.2, sp.shade);
              for (const [cx, cy] of [[13, 16], [19, 16], [16, 14], [14, 20], [18, 20]]) {
                pxEllipse(ctx, cx, cy, 3.2, 2.6, sp.main);
                px(ctx, cx - 1, cy - 1, 2, 1, sp.hi);
              }
            } else {
              // Bok choy radiating crisp white stalks & ruffled emerald crown
              for (const [bx, by] of [[11, 12], [16, 10], [21, 12], [8, 17], [24, 17]]) {
                pxEllipse(ctx, bx, by, 4.2, 3.4, sp.leaf);
                pxEllipse(ctx, bx, by - 1, 2.8, 2.2, sp.leafHi);
                pxLine(ctx, 16, 25, bx, by + 3, sp.main, 2);
              }
              pxEllipse(ctx, 16, 23, 5.2, 3.8, sp.main);
              px(ctx, 14, 21, 4, 3, sp.hi);
            }
          }
        } else if (sp.arch === 'gourd') {
          if (s === 2) {
            pxLine(ctx, 8, 24, 24, 22, sp.leaf, 2);
            for (const [lx, ly] of [[10, 21], [17, 19], [23, 21]]) {
              pxEllipse(ctx, lx, ly, 4.0, 2.8, sp.leafHi);
            }
            px(ctx, 16, 17, 3, 2, '#facc15'); // Squash blossom
          } else if (s === 3) {
            for (const [lx, ly] of [[8, 23], [24, 23], [11, 16], [21, 16]]) {
              pxEllipse(ctx, lx, ly, 4.5, 3.0, sp.leaf);
              px(ctx, lx - 1, ly - 1, 2, 1, sp.leafHi);
            }
            pxEllipse(ctx, 16, 20, 6.2, 5.0, sp.shade);
            pxEllipse(ctx, 16, 19, 5.0, 4.0, sp.main);
          } else {
            // Stage 4: Massive ribbed golden sun melon OR grand autumn pumpkin
            for (const [lx, ly] of [[6, 23], [26, 23], [9, 13], [23, 13]]) {
              pxEllipse(ctx, lx, ly, 4.5, 3.0, sp.leaf);
              pxEllipse(ctx, lx, ly - 1, 2.8, 1.8, sp.leafHi);
            }
            pxEllipse(ctx, 16, 20, 10.0, 8.2, sp.shade);
            pxEllipse(ctx, 16, 19, 8.8, 7.2, sp.main);
            // Vertical gourd ribs
            px(ctx, 11, 13, 1, 13, sp.shade);
            px(ctx, 16, 12, 1, 15, sp.shade);
            px(ctx, 21, 13, 1, 13, sp.shade);
            pxEllipse(ctx, 13, 16, 2.4, 3.2, sp.hi);
            px(ctx, 13, 14, 2, 2, '#ffffff');
            // Curled jade stem at top
            px(ctx, 15, 9, 3, 4, sp.leaf);
            px(ctx, 17, 8, 3, 2, sp.accent);
          }
        } else if (sp.arch === 'corn') {
          if (s === 2) {
            px(ctx, 14, 13, 4, 16, sp.leaf);
            px(ctx, 15, 13, 2, 15, sp.leafHi);
            pxLine(ctx, 14, 22, 7, 17, sp.leaf, 2);
            pxLine(ctx, 17, 20, 24, 15, sp.leafHi, 2);
          } else if (s === 3) {
            px(ctx, 14, 7, 4, 22, sp.leaf);
            px(ctx, 15, 7, 2, 21, sp.leafHi);
            pxLine(ctx, 14, 21, 6, 15, sp.leaf, 2);
            pxLine(ctx, 17, 18, 25, 13, sp.leafHi, 2);
            pxLine(ctx, 15, 7, 12, 4, sp.shade, 1);
            pxLine(ctx, 16, 7, 19, 4, sp.main, 1);
            pxEllipse(ctx, 12, 17, 2.5, 4.0, sp.leafHi);
          } else {
            // Stage 4: Majestic tall cornstalk with twin golden corn cobs & tassel
            px(ctx, 14, 6, 4, 23, sp.leaf);
            px(ctx, 15, 6, 2, 22, sp.leafHi);
            pxLine(ctx, 14, 23, 5, 18, sp.leaf, 2);
            pxLine(ctx, 17, 21, 26, 16, sp.leafHi, 2);
            pxLine(ctx, 14, 14, 7, 10, sp.leafHi, 2);
            // Golden pollen tassel crown
            pxLine(ctx, 16, 6, 12, 3, sp.shade, 1);
            pxLine(ctx, 16, 6, 16, 2, sp.main, 2);
            pxLine(ctx, 16, 6, 20, 3, sp.hi, 1);
            // Twin golden husked corn cobs
            for (const [cx, cy] of [[11, 16], [21, 14]]) {
              pxEllipse(ctx, cx, cy, 3.2, 4.8, sp.shade);
              pxEllipse(ctx, cx, cy, 2.5, 4.2, sp.main);
              px(ctx, cx - 1, cy - 3, 1, 5, sp.hi);
              px(ctx, cx, cy - 5, 2, 2, sp.accent); // Corn silk
              px(ctx, cx - 2, cy + 2, 5, 3, sp.leafHi); // Husk wrap
            }
          }
        } else if (sp.arch === 'sunflower') {
          if (s === 2) {
            px(ctx, 15, 14, 3, 15, sp.leaf);
            pxEllipse(ctx, 11, 20, 4.0, 2.4, sp.leafHi);
            pxEllipse(ctx, 21, 19, 4.0, 2.4, sp.leafHi);
            pxEllipse(ctx, 16, 13, 3.2, 2.8, sp.leaf);
          } else if (s === 3) {
            px(ctx, 15, 11, 3, 18, sp.leaf);
            pxEllipse(ctx, 10, 22, 4.5, 2.8, sp.leaf);
            pxEllipse(ctx, 22, 20, 4.5, 2.8, sp.leafHi);
            pxEllipse(ctx, 16, 10, 5.0, 4.5, sp.leaf);
            pxEllipse(ctx, 16, 9, 3.5, 3.0, sp.main);
          } else {
            // Stage 4: Grand radiant sunflower head
            px(ctx, 15, 15, 3, 14, sp.leaf);
            px(ctx, 16, 15, 1, 13, sp.leafHi);
            pxEllipse(ctx, 10, 24, 4.8, 2.8, sp.leaf);
            pxEllipse(ctx, 22, 22, 4.8, 2.8, sp.leafHi);
            // Layered bright yellow-gold petal halo
            pxEllipse(ctx, 16, 11, 9.5, 8.8, sp.shade);
            pxEllipse(ctx, 16, 11, 8.4, 7.8, sp.main);
            for (const [px0, py0] of [[16, 3], [23, 6], [25, 11], [22, 17], [16, 19], [10, 17], [7, 11], [9, 6]]) {
              pxEllipse(ctx, px0, py0, 2.2, 2.0, sp.hi);
            }
            // Rich chocolate-brown seed center with warm gold dots
            pxEllipse(ctx, 16, 11, 4.8, 4.4, sp.accent);
            pxEllipse(ctx, 15, 10, 3.4, 3.0, '#78350f');
            px(ctx, 14, 9, 1, 1, sp.main);
            px(ctx, 17, 11, 1, 1, sp.main);
            px(ctx, 15, 12, 1, 1, sp.shade);
          }
        } else if (sp.arch === 'bush' || sp.arch === 'pepper' || sp.arch === 'tomato' || sp.arch === 'eggplant') {
          if (s === 2) {
            pxEllipse(ctx, 16, 21, 7.5, 6.0, sp.leaf);
            pxEllipse(ctx, 14, 18, 5.0, 4.0, sp.leafHi);
            pxEllipse(ctx, 19, 19, 4.4, 3.4, sp.leafHi);
            if (sp.arch === 'tomato') px(ctx, 15, 9, 2, 19, '#9a6130');
            px(ctx, 12, 17, 2, 2, '#fef9c3');
            px(ctx, 19, 18, 2, 2, '#fef9c3');
          } else if (s === 3) {
            if (sp.arch === 'tomato') px(ctx, 15, 7, 2, 21, '#9a6130');
            pxEllipse(ctx, 16, 19, 9.5, 7.6, sp.leaf);
            pxEllipse(ctx, 13, 16, 6.0, 5.0, sp.leafHi);
            pxEllipse(ctx, 20, 17, 5.5, 4.5, sp.leafHi);
            for (const [fx, fy] of [[11, 18], [18, 15], [20, 21]]) {
              pxEllipse(ctx, fx, fy, 2.0, 2.0, '#86efac');
            }
          } else {
            // Stage 4: Plump vibrant fruits studded across lush bush
            if (sp.arch === 'tomato') {
              px(ctx, 15, 6, 2, 23, '#875329');
              px(ctx, 15, 6, 1, 22, '#c4864b');
            }
            pxEllipse(ctx, 16, 19, 10.5, 8.2, sp.leaf);
            pxEllipse(ctx, 12, 15, 6.2, 5.0, sp.leafHi);
            pxEllipse(ctx, 20, 16, 6.0, 4.8, sp.leafHi);
            pxEllipse(ctx, 16, 13, 5.5, 4.2, sp.leafHi);
            if (sp.arch === 'pepper') {
              for (const [fx, fy] of [[9, 17], [16, 14], [21, 18], [13, 21]]) {
                px(ctx, fx, fy, 3, 5, sp.shade);
                px(ctx, fx, fy, 2, 4, sp.main);
                px(ctx, fx + 1, fy + 4, 2, 2, sp.accent);
                px(ctx, fx, fy, 1, 2, sp.hi);
              }
            } else if (sp.arch === 'eggplant') {
              for (const [fx, fy] of [[10, 17], [17, 15], [21, 20]]) {
                pxEllipse(ctx, fx, fy + 2, 3.0, 4.2, sp.shade);
                pxEllipse(ctx, fx, fy + 2, 2.2, 3.5, sp.main);
                px(ctx, fx - 1, fy, 1, 3, sp.hi);
                px(ctx, fx - 2, fy - 2, 4, 2, sp.accent);
              }
            } else if (sp.arch === 'tomato') {
              for (const [fx, fy] of [[10, 16], [19, 14], [13, 22], [21, 21]]) {
                pxEllipse(ctx, fx, fy, 3.2, 3.0, sp.shade);
                pxEllipse(ctx, fx, fy, 2.6, 2.4, sp.main);
                px(ctx, fx - 1, fy - 1, 1, 1, sp.hi);
                px(ctx, fx - 1, fy - 3, 3, 1, sp.accent);
              }
            } else {
              // Strawberries / Blueberries / Cranberries
              for (const [fx, fy] of [[9, 16], [15, 13], [21, 15], [12, 21], [19, 21], [16, 18]]) {
                pxEllipse(ctx, fx, fy, 2.6, 2.8, sp.shade);
                pxEllipse(ctx, fx, fy, 2.0, 2.2, sp.main);
                px(ctx, fx - 1, fy - 1, 1, 1, sp.hi);
                if (cropId === 'spring_berry') px(ctx, fx + 1, fy, 1, 1, sp.accent);
                if (cropId === 'star_blueberry') px(ctx, fx, fy - 1, 1, 1, sp.accent);
              }
            }
          }
        } else if (sp.arch === 'tea' || sp.arch === 'plum') {
          if (s === 2) {
            px(ctx, 15, 20, 3, 9, '#6e4323');
            pxEllipse(ctx, 16, 18, 7.5, 5.5, sp.leaf);
            pxEllipse(ctx, 14, 16, 5.0, 3.6, sp.leafHi);
          } else if (s === 3) {
            px(ctx, 14, 19, 4, 10, '#6e4323');
            pxEllipse(ctx, 16, 16, 9.5, 7.0, sp.leaf);
            pxEllipse(ctx, 13, 14, 6.2, 4.6, sp.leafHi);
            pxEllipse(ctx, 20, 15, 5.5, 4.2, sp.leafHi);
            if (sp.arch === 'plum') {
              for (const [bx, by] of [[11, 13], [19, 12], [15, 17]]) px(ctx, bx, by, 2, 2, '#f8fafc');
            }
          } else {
            // Stage 4: Sculpted tea shrub with glowing silver tips OR frost plum with rosy fruits
            px(ctx, 14, 19, 4, 10, '#5c361a');
            px(ctx, 15, 19, 1, 9, '#8c5a32');
            pxEllipse(ctx, 16, 16, 10.8, 7.6, sp.leaf);
            pxEllipse(ctx, 12, 13, 6.5, 4.8, sp.leafHi);
            pxEllipse(ctx, 20, 14, 6.2, 4.6, sp.leafHi);
            if (sp.arch === 'tea') {
              for (const [tx, ty] of [[9, 12], [14, 10], [20, 11], [12, 16], [18, 16], [23, 15]]) {
                px(ctx, tx, ty, 3, 2, sp.main);
                px(ctx, tx, ty - 1, 2, 1, sp.hi);
              }
              px(ctx, 15, 7, 2, 1, sp.accent);
            } else {
              for (const [fx, fy] of [[10, 13], [16, 10], [21, 14], [13, 18], [19, 18]]) {
                pxEllipse(ctx, fx, fy, 2.6, 2.6, sp.shade);
                pxEllipse(ctx, fx, fy, 2.0, 2.0, sp.main);
                px(ctx, fx - 1, fy - 1, 1, 1, sp.hi);
              }
              px(ctx, 13, 12, 2, 2, sp.accent);
              px(ctx, 20, 10, 2, 2, sp.accent);
            }
          }
        } else {
          // Legendary Rare Plants: ancient_immortal_fruit / void_starfruit / sweet_gem_berry
          if (s === 2) {
            px(ctx, 15, 16, 3, 13, sp.leaf);
            pxEllipse(ctx, 11, 20, 4.2, 2.6, sp.leafHi);
            pxEllipse(ctx, 21, 19, 4.2, 2.6, sp.leafHi);
            px(ctx, 15, 14, 3, 3, sp.accent);
          } else if (s === 3) {
            px(ctx, 14, 13, 4, 16, sp.leaf);
            pxEllipse(ctx, 10, 21, 5.2, 3.2, sp.leafHi);
            pxEllipse(ctx, 22, 20, 5.2, 3.2, sp.leafHi);
            pxEllipse(ctx, 16, 13, 4.6, 4.6, sp.shade);
            pxEllipse(ctx, 16, 12, 3.4, 3.4, sp.main);
            px(ctx, 15, 10, 2, 2, sp.hi);
          } else {
            // Stage 4: Iconic radiant legendary fruit!
            px(ctx, 14, 15, 4, 14, sp.leaf);
            px(ctx, 15, 15, 2, 13, sp.leafHi);
            pxEllipse(ctx, 9, 23, 5.5, 3.2, sp.leaf);
            pxEllipse(ctx, 23, 23, 5.5, 3.2, sp.leaf);
            pxEllipse(ctx, 10, 22, 4.0, 2.2, sp.leafHi);
            pxEllipse(ctx, 22, 22, 4.0, 2.2, sp.leafHi);
            if (sp.arch === 'ancient') {
              // Luminous ribbed azure-cyan celestial fruit with golden spiral crown
              pxEllipse(ctx, 16, 13, 7.6, 7.6, sp.shade);
              pxEllipse(ctx, 16, 12, 6.4, 6.4, sp.main);
              px(ctx, 13, 7, 1, 11, sp.shade);
              px(ctx, 19, 7, 1, 11, sp.shade);
              pxEllipse(ctx, 14, 10, 2.6, 2.6, sp.hi);
              px(ctx, 13, 9, 2, 2, '#ffffff');
              px(ctx, 14, 4, 4, 3, sp.accent);
              px(ctx, 15, 3, 2, 2, '#fef9c3');
              px(ctx, 7, 9, 2, 2, sp.accent);
              px(ctx, 24, 10, 2, 2, sp.hi);
            } else if (sp.arch === 'starfruit') {
              // Radiant 5-pointed celestial golden-amethyst starfruit
              pxEllipse(ctx, 16, 13, 5.5, 5.5, sp.shade);
              px(ctx, 14, 4, 4, 18, sp.main);
              px(ctx, 7, 10, 18, 4, sp.main);
              pxLine(ctx, 10, 19, 22, 7, sp.shade, 3);
              pxLine(ctx, 10, 7, 22, 19, sp.shade, 3);
              pxEllipse(ctx, 16, 12, 4.6, 4.6, sp.main);
              px(ctx, 15, 5, 2, 4, sp.hi);
              px(ctx, 9, 11, 14, 2, sp.hi);
              pxEllipse(ctx, 16, 12, 2.2, 2.2, '#ffffff');
              px(ctx, 8, 6, 2, 2, sp.accent);
              px(ctx, 23, 6, 2, 2, sp.accent);
            } else {
              // Faceted ruby-violet crystal sweet gem berry
              px(ctx, 12, 6, 8, 12, sp.shade);
              px(ctx, 10, 9, 12, 7, sp.shade);
              px(ctx, 11, 8, 10, 7, sp.main);
              px(ctx, 13, 6, 6, 10, sp.main);
              px(ctx, 12, 7, 4, 4, sp.hi);
              px(ctx, 13, 7, 2, 2, '#ffffff');
              px(ctx, 17, 11, 3, 3, sp.accent);
              px(ctx, 14, 4, 4, 2, sp.leafHi);
            }
          }
        }
      });
    }
  }

  // =========================================================================
  // 2) 10 PASTORAL WORKSHOP & FARMING ARTIFACT BUILDINGS (32x32 + 16x16 icons)
  // =========================================================================

  // 1) 青铜灵泉洒水器 (sprinkler_basic)
  sprites.buildings.sprinkler_basic = mk32('#1a140c', (ctx) => {
    pxEllipse(ctx, 16, 23, 9, 5, '#475569');
    pxEllipse(ctx, 16, 22, 8, 4, '#64748b');
    px(ctx, 13, 14, 6, 9, '#855828');
    px(ctx, 14, 14, 4, 8, '#c68b44');
    px(ctx, 7, 15, 18, 3, '#9a6830');
    px(ctx, 14, 8, 4, 16, '#9a6830');
    px(ctx, 8, 15, 16, 1, '#e9c46a');
    px(ctx, 15, 9, 2, 14, '#e9c46a');
    pxEllipse(ctx, 16, 16, 3.8, 3.4, '#38bdf8');
    px(ctx, 15, 14, 2, 2, '#e0f2fe');
    // 4 cardinal turquoise water nozzles
    for (const [nx, ny] of [[6, 16], [25, 16], [16, 7], [16, 25]]) {
      px(ctx, nx - 1, ny - 1, 3, 3, '#0284c7');
      px(ctx, nx, ny, 1, 1, '#bae6fd');
    }
  });
  sprites.items.sprinkler_basic = mk16('#1a140c', (ctx) => {
    pxEllipse(ctx, 8, 10, 5, 3, '#64748b');
    px(ctx, 3, 7, 10, 2, '#b47832');
    px(ctx, 7, 3, 2, 10, '#b47832');
    px(ctx, 4, 7, 8, 1, '#e9c46a');
    px(ctx, 7, 4, 1, 8, '#e9c46a');
    px(ctx, 7, 7, 2, 2, '#38bdf8');
    px(ctx, 2, 7, 1, 2, '#7dd3fc');
    px(ctx, 13, 7, 1, 2, '#7dd3fc');
    px(ctx, 7, 2, 2, 1, '#7dd3fc');
  });

  // 2) 玄铁八方洒水器 (sprinkler_quality)
  sprites.buildings.sprinkler_quality = mk32('#0f1622', (ctx) => {
    pxEllipse(ctx, 16, 23, 10, 5.5, '#1e293b');
    pxEllipse(ctx, 16, 21, 9, 4.5, '#475569');
    pxEllipse(ctx, 16, 20, 7, 3.5, '#64748b');
    // 8-way gunmetal radial pipes
    px(ctx, 5, 15, 22, 3, '#334155');
    px(ctx, 14, 6, 4, 20, '#334155');
    pxLine(ctx, 8, 9, 24, 23, '#475569', 2);
    pxLine(ctx, 24, 9, 8, 23, '#475569', 2);
    px(ctx, 6, 15, 20, 1, '#94a3b8');
    // Gold collar + luminous jade spirit water crystal
    pxEllipse(ctx, 16, 16, 5.4, 5.0, '#b45309');
    pxEllipse(ctx, 16, 15, 4.4, 4.0, '#e9c46a');
    pxEllipse(ctx, 16, 15, 2.8, 2.6, '#14b8a6');
    px(ctx, 15, 13, 2, 2, '#99f6e4');
    for (const [nx, ny] of [[5, 16], [26, 16], [16, 6], [16, 25], [8, 9], [23, 9], [8, 23], [23, 23]]) {
      px(ctx, nx, ny, 2, 2, '#38f9d7');
    }
  });
  sprites.items.sprinkler_quality = mk16('#0f1622', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.5, 5.5, '#334155');
    px(ctx, 2, 7, 12, 2, '#64748b');
    px(ctx, 7, 2, 2, 12, '#64748b');
    pxLine(ctx, 4, 4, 12, 12, '#94a3b8', 1);
    pxLine(ctx, 12, 4, 4, 12, '#94a3b8', 1);
    pxEllipse(ctx, 8, 8, 3.2, 3.2, '#e9c46a');
    px(ctx, 7, 7, 2, 2, '#38f9d7');
  });

  // 3) 紫金九宫灵喷阵 (sprinkler_jade)
  sprites.buildings.sprinkler_jade = mk32('#190d28', (ctx) => {
    // Tiered purple-gold lotus dais
    pxEllipse(ctx, 16, 24, 11, 5.5, '#3b1d5e');
    pxEllipse(ctx, 16, 22, 10, 4.6, '#6d28d9');
    pxRing(ctx, 16, 22, 9.5, 4.4, 7.5, 3.2, '#e9c46a');
    // 4-sided lotus petals
    for (const [lx, ly] of [[7, 18], [25, 18], [16, 13], [16, 25]]) {
      pxEllipse(ctx, lx, ly, 3.4, 2.2, '#a855f7');
      px(ctx, lx - 1, ly - 1, 2, 1, '#f3e8ff');
    }
    // Central purple-gold spire + floating celadon-jade crystal core
    px(ctx, 13, 12, 6, 10, '#4c1d95');
    px(ctx, 14, 11, 4, 10, '#d4a652');
    px(ctx, 14, 5, 4, 7, '#0d9488');
    px(ctx, 15, 4, 2, 7, '#38f9d7');
    px(ctx, 15, 5, 1, 3, '#ffffff');
    // Orbiting spirit-water dew pearls
    for (const [ox, oy] of [[7, 11], [24, 11], [6, 22], [25, 22], [11, 7], [20, 7]]) {
      px(ctx, ox, oy, 2, 2, '#38f9d7');
      px(ctx, ox, oy, 1, 1, '#ffffff');
    }
  });
  sprites.items.sprinkler_jade = mk16('#190d28', (ctx) => {
    pxEllipse(ctx, 8, 11, 6, 3, '#6d28d9');
    px(ctx, 4, 10, 8, 1, '#e9c46a');
    px(ctx, 6, 5, 4, 6, '#9333ea');
    px(ctx, 7, 3, 2, 6, '#38f9d7');
    px(ctx, 7, 3, 1, 2, '#ffffff');
    px(ctx, 3, 6, 2, 2, '#7be3c7');
    px(ctx, 11, 6, 2, 2, '#7be3c7');
  });

  // 4) 镇田灵偶 (scarecrow_ward)
  sprites.buildings.scarecrow_ward = mk32('#1c130a', (ctx) => {
    // Grounded wooden stake
    px(ctx, 15, 14, 3, 16, '#6e4020');
    px(ctx, 15, 14, 1, 15, '#a86c39');
    // Outstretched bamboo crossbar arms + fluttering straw cuffs
    px(ctx, 5, 15, 22, 3, '#7c4b23');
    px(ctx, 6, 15, 20, 1, '#cf9458');
    px(ctx, 3, 15, 3, 4, '#eab308');
    px(ctx, 26, 15, 3, 4, '#eab308');
    // Pastoral celadon-blue scholar coat + bronze sash
    px(ctx, 10, 14, 12, 11, '#2a5a78');
    px(ctx, 11, 15, 10, 9, '#3b7ea1');
    px(ctx, 10, 20, 12, 2, '#b45309');
    px(ctx, 14, 20, 4, 2, '#facc15');
    // Fluttering golden ward talisman hanging from left arm
    px(ctx, 6, 18, 3, 6, '#fef08a');
    px(ctx, 7, 19, 1, 4, '#dc2626');
    // Painted gourd/straw head
    pxEllipse(ctx, 16, 11, 4.0, 3.6, '#e5c085');
    px(ctx, 14, 10, 1, 2, '#1e293b');
    px(ctx, 17, 10, 1, 2, '#1e293b');
    px(ctx, 15, 13, 2, 1, '#9a3412');
    // Wide conical Chinese woven bamboo coolie hat (斗笠)
    px(ctx, 7, 7, 18, 3, '#a16207');
    px(ctx, 10, 5, 12, 3, '#ca8a04');
    px(ctx, 13, 3, 6, 3, '#eab308');
    px(ctx, 8, 8, 16, 1, '#fde047');
    px(ctx, 15, 2, 2, 2, '#dc2626'); // Red hat knot
  });
  sprites.items.scarecrow_ward = mk16('#1c130a', (ctx) => {
    px(ctx, 7, 7, 2, 8, '#7c4b23');
    px(ctx, 2, 7, 12, 2, '#a86c39');
    px(ctx, 5, 7, 6, 5, '#3b7ea1');
    px(ctx, 5, 10, 6, 1, '#facc15');
    px(ctx, 6, 5, 4, 3, '#e5c085');
    px(ctx, 3, 3, 10, 2, '#ca8a04');
    px(ctx, 5, 2, 6, 2, '#facc15');
    px(ctx, 3, 9, 2, 3, '#fef08a');
  });

  // 5) 聚灵酿酒桶 (artisan_keg)
  sprites.buildings.artisan_keg = mk32('#1e1208', (ctx) => {
    // Wooden cradle legs
    px(ctx, 8, 25, 4, 5, '#5c3310');
    px(ctx, 20, 25, 4, 5, '#5c3310');
    // Plump oak-stave keg body
    pxEllipse(ctx, 16, 17, 10.5, 10.5, '#6e3d19');
    pxEllipse(ctx, 16, 17, 9.2, 9.6, '#a66230');
    px(ctx, 9, 10, 14, 14, '#b8713b');
    for (const sx of [11, 15, 19, 22]) px(ctx, sx, 8, 1, 18, '#6e3d19');
    px(ctx, 10, 10, 2, 13, '#d6975c'); // Highlight stave
    // Twin thick antique-bronze barrel hoops
    px(ctx, 6, 11, 20, 3, '#856228');
    px(ctx, 7, 11, 18, 1, '#f0cf82');
    px(ctx, 6, 20, 20, 3, '#856228');
    px(ctx, 7, 20, 18, 1, '#f0cf82');
    // Top jade spirit-fermentation seal + lower brass tap spigot
    pxEllipse(ctx, 16, 7, 4.5, 2.0, '#5c3310');
    px(ctx, 14, 6, 4, 2, '#38f9d7');
    px(ctx, 14, 22, 4, 4, '#b45309');
    px(ctx, 15, 23, 2, 3, '#facc15');
  });
  sprites.items.artisan_keg = mk16('#1e1208', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.5, 6.0, '#7c441c');
    px(ctx, 4, 4, 8, 8, '#b8713b');
    px(ctx, 3, 5, 10, 2, '#d4a652');
    px(ctx, 3, 10, 10, 2, '#d4a652');
    px(ctx, 7, 2, 2, 2, '#38f9d7');
    px(ctx, 7, 12, 2, 2, '#facc15');
  });

  // 6) 百味蜜饯坛 (artisan_jar)
  sprites.buildings.artisan_jar = mk32('#121822', (ctx) => {
    // Classic bulbous Chinese celadon earthenware crock
    pxEllipse(ctx, 16, 26, 8, 3, '#1e3a4c');
    pxEllipse(ctx, 16, 19, 10.0, 9.2, '#1f566e');
    pxEllipse(ctx, 15, 18, 8.6, 8.2, '#347d96');
    pxEllipse(ctx, 12, 16, 3.2, 4.4, '#67b7cc');
    px(ctx, 11, 14, 2, 2, '#e0f2fe');
    // Ornamental bronze ceramic band + label
    px(ctx, 8, 18, 16, 3, '#d4a652');
    px(ctx, 12, 16, 8, 7, '#f5ebd6');
    px(ctx, 14, 18, 4, 3, '#dc2626'); // Red pickled/jam emblem
    // Narrow neck & pleated vermilion cloth seal tied with gold cord
    px(ctx, 10, 9, 12, 4, '#27667d');
    px(ctx, 8, 5, 16, 5, '#b91c1c');
    px(ctx, 9, 4, 14, 4, '#ef4444');
    px(ctx, 11, 4, 10, 2, '#fca5a5');
    px(ctx, 9, 9, 14, 2, '#facc15'); // Gold tie ribbon
    px(ctx, 21, 10, 3, 3, '#eab308');
  });
  sprites.items.artisan_jar = mk16('#121822', (ctx) => {
    pxEllipse(ctx, 8, 10, 5.2, 4.8, '#2b6c85');
    pxEllipse(ctx, 7, 9, 4.0, 3.8, '#4a9bb5');
    px(ctx, 6, 8, 4, 4, '#f5ebd6');
    px(ctx, 7, 9, 2, 2, '#dc2626');
    px(ctx, 4, 3, 8, 3, '#ef4444');
    px(ctx, 5, 5, 6, 1, '#facc15');
  });

  // 7) 乳酪榨油坊 (artisan_press)
  sprites.buildings.artisan_press = mk32('#1e140a', (ctx) => {
    // Timber base bench & catchment basin
    px(ctx, 4, 24, 24, 6, '#694326');
    px(ctx, 5, 24, 22, 2, '#a66f41');
    // Twin vertical honey-timber press uprights + heavy top crossbeam
    px(ctx, 6, 8, 4, 18, '#7c4b23');
    px(ctx, 22, 8, 4, 18, '#7c4b23');
    px(ctx, 7, 9, 1, 16, '#cf9458');
    px(ctx, 23, 9, 1, 16, '#cf9458');
    px(ctx, 5, 6, 22, 4, '#8c5527');
    px(ctx, 6, 6, 20, 1, '#d69b5e');
    // Iron screw spindle & horizontal T-handle at top
    px(ctx, 10, 3, 12, 2, '#475569');
    px(ctx, 11, 3, 10, 1, '#cbd5e1');
    px(ctx, 15, 4, 2, 13, '#64748b');
    px(ctx, 15, 11, 2, 1, '#e2e8f0');
    px(ctx, 15, 14, 2, 1, '#e2e8f0');
    // Wooden press platen + slotted press drum + golden oil/cheese stream
    px(ctx, 11, 15, 10, 3, '#b45309');
    px(ctx, 11, 18, 10, 6, '#d4a652');
    for (const sx of [13, 16, 19]) px(ctx, sx, 18, 1, 6, '#78350f');
    px(ctx, 15, 23, 2, 4, '#facc15'); // Dripping golden oil
    px(ctx, 12, 26, 8, 3, '#334155'); // Iron catch pan
    px(ctx, 13, 26, 6, 1, '#fef08a');
  });
  sprites.items.artisan_press = mk16('#1e140a', (ctx) => {
    px(ctx, 3, 4, 2, 10, '#8c5527');
    px(ctx, 11, 4, 2, 10, '#8c5527');
    px(ctx, 2, 3, 12, 2, '#b8753d');
    px(ctx, 5, 1, 6, 2, '#94a3b8');
    px(ctx, 7, 2, 2, 6, '#64748b');
    px(ctx, 5, 8, 6, 4, '#d4a652');
    px(ctx, 7, 12, 2, 2, '#facc15');
    px(ctx, 2, 12, 12, 2, '#694326');
  });

  // 8) 灵花蜂箱 (bee_house)
  sprites.buildings.bee_house = mk32('#1f1508', (ctx) => {
    // Timber legs
    px(ctx, 8, 25, 3, 5, '#694326');
    px(ctx, 21, 25, 3, 5, '#694326');
    // Warm honey-cedar apiary box
    px(ctx, 6, 13, 20, 13, '#9a6128');
    px(ctx, 7, 14, 18, 11, '#cf9450');
    for (const sy of [16, 19, 22]) px(ctx, 7, sy, 18, 1, '#8c5420');
    // Golden arched bee entrance & dripping wild honey
    px(ctx, 12, 17, 8, 6, '#451a03');
    px(ctx, 13, 16, 6, 2, '#f59e0b');
    px(ctx, 14, 21, 4, 3, '#facc15');
    px(ctx, 15, 23, 2, 2, '#fef08a');
    // Pitched shingle roof + decorative spring blossom
    px(ctx, 4, 10, 24, 4, '#7c3f18');
    px(ctx, 7, 7, 18, 4, '#a65c29');
    px(ctx, 11, 5, 10, 3, '#c87a3d');
    px(ctx, 12, 5, 8, 1, '#e9c46a');
    // Miniature pink-gold flower on corner + 2 hovering pixel bees!
    px(ctx, 8, 13, 3, 3, '#f472b6');
    px(ctx, 9, 14, 1, 1, '#fef08a');
    for (const [bx, by] of [[5, 6], [25, 8]]) {
      px(ctx, bx, by, 3, 2, '#facc15');
      px(ctx, bx + 1, by, 1, 2, '#1e293b');
      px(ctx, bx + 1, by - 1, 2, 1, '#e0f2fe');
    }
  });
  sprites.items.bee_house = mk16('#1f1508', (ctx) => {
    px(ctx, 2, 5, 12, 3, '#8c4c1e');
    px(ctx, 4, 3, 8, 3, '#b87035');
    px(ctx, 3, 8, 10, 6, '#cf9450');
    px(ctx, 6, 9, 4, 4, '#451a03');
    px(ctx, 7, 11, 2, 2, '#facc15');
    px(ctx, 12, 3, 2, 2, '#facc15');
  });

  // 9) 引雷集灵柱 (lightning_collector)
  sprites.buildings.lightning_collector = mk32('#0d1422', (ctx) => {
    // Grounded slate tripod base
    px(ctx, 7, 25, 18, 5, '#334155');
    px(ctx, 9, 23, 14, 3, '#64748b');
    px(ctx, 10, 23, 12, 1, '#cbd5e1');
    // Tapered bronze-copper mast
    px(ctx, 13, 13, 6, 11, '#855828');
    px(ctx, 14, 12, 4, 12, '#c88b42');
    px(ctx, 15, 4, 2, 10, '#e9c46a');
    px(ctx, 15, 2, 2, 3, '#fef08a'); // Lightning tip
    // Twin glowing cyan-gold capacitor collector coils
    px(ctx, 10, 14, 12, 3, '#0284c7');
    px(ctx, 11, 14, 10, 1, '#7dd3fc');
    px(ctx, 9, 19, 14, 3, '#0d9488');
    px(ctx, 10, 19, 12, 1, '#38f9d7');
    // Electric spark arcs near pinnacle
    px(ctx, 11, 5, 2, 2, '#38f9d7');
    px(ctx, 19, 6, 2, 2, '#fef08a');
    px(ctx, 12, 8, 1, 1, '#ffffff');
    px(ctx, 19, 9, 1, 1, '#38f9d7');
  });
  sprites.items.lightning_collector = mk16('#0d1422', (ctx) => {
    px(ctx, 4, 12, 8, 3, '#475569');
    px(ctx, 6, 6, 4, 6, '#b87d38');
    px(ctx, 7, 2, 2, 5, '#f0cf82');
    px(ctx, 5, 7, 6, 2, '#38f9d7');
    px(ctx, 5, 10, 6, 2, '#38bdf8');
    px(ctx, 11, 3, 2, 2, '#fef08a');
  });

  // 10) 灵种提纯机 (seed_extractor)
  sprites.buildings.seed_extractor = mk32('#121c14', (ctx) => {
    // Timber cabinet + output seed tray
    px(ctx, 6, 18, 20, 11, '#6e4320');
    px(ctx, 7, 19, 18, 9, '#a66b3a');
    px(ctx, 10, 23, 12, 5, '#3b2412');
    px(ctx, 12, 24, 8, 3, '#d9ba86'); // Filled seed bag in tray
    px(ctx, 15, 24, 2, 2, '#4ade80');
    // Central glass-windowed jade spinning drum
    px(ctx, 9, 12, 14, 8, '#334155');
    px(ctx, 11, 13, 10, 6, '#0f766e');
    px(ctx, 12, 14, 8, 4, '#38f9d7');
    px(ctx, 14, 15, 4, 2, '#fef08a'); // Spinning seed essence
    // Brass side hand-crank
    px(ctx, 23, 15, 4, 2, '#d4a652');
    px(ctx, 26, 12, 2, 6, '#e9c46a');
    // Wide brass & wood top input funnel hopper
    px(ctx, 8, 5, 16, 4, '#b87b35');
    px(ctx, 10, 9, 12, 3, '#8f5d24');
    px(ctx, 9, 5, 14, 1, '#f0cf82');
    px(ctx, 12, 6, 8, 2, '#4ade80'); // Fresh crop input
  });
  sprites.items.seed_extractor = mk16('#121c14', (ctx) => {
    px(ctx, 3, 2, 10, 3, '#c68b44');
    px(ctx, 5, 5, 6, 2, '#8f5d24');
    px(ctx, 3, 7, 10, 7, '#9a6130');
    px(ctx, 5, 7, 6, 4, '#38f9d7');
    px(ctx, 7, 8, 2, 2, '#fef08a');
    px(ctx, 6, 12, 4, 2, '#d9ba86');
  });

  // =========================================================================
  // 3) 24 SEED BAGS (seed_<id> @ 16x16)
  // =========================================================================
  for (const cropId of PASTORAL_CROP_IDS) {
    const sp = CROP_SPECS[cropId];
    const pouch = SEASON_POUCH[sp.season] || SEASON_POUCH.spring;
    sprites.items[`seed_${cropId}`] = mk16('#17120c', (ctx) => {
      // Folded scalloped top & twine tie (matches existing seed_rice language)
      px(ctx, 4, 2, 8, 2, pouch.seal);
      px(ctx, 5, 2, 6, 1, pouch.hi);
      px(ctx, 4, 4, 8, 1, '#5c4024');
      // Plump seed pouch body
      px(ctx, 3, 5, 10, 9, pouch.bg);
      px(ctx, 4, 5, 8, 8, pouch.hi);
      px(ctx, 3, 12, 10, 2, pouch.bg);
      px(ctx, 4, 5, 1, 7, '#f5ece0');
      // Top-right green sprout badge
      px(ctx, 11, 2, 2, 2, '#22c55e');
      px(ctx, 12, 1, 2, 1, '#86efac');
      // Unique miniature crop emblem on pouch face
      if (sp.arch === 'starfruit') {
        px(ctx, 7, 6, 2, 6, sp.main);
        px(ctx, 5, 8, 6, 2, sp.main);
        px(ctx, 7, 8, 2, 2, '#ffffff');
      } else if (sp.arch === 'sunflower') {
        px(ctx, 6, 6, 4, 4, sp.main);
        px(ctx, 7, 7, 2, 2, sp.accent);
        px(ctx, 7, 10, 2, 2, sp.leaf);
      } else if (sp.arch === 'trellis') {
        px(ctx, 6, 6, 1, 6, '#7c4b23');
        px(ctx, 9, 6, 1, 6, '#7c4b23');
        px(ctx, 6, 7, 4, 4, sp.main);
        px(ctx, 7, 7, 2, 2, sp.hi);
      } else if (sp.arch === 'corn') {
        px(ctx, 6, 10, 4, 2, sp.leaf);
        px(ctx, 7, 6, 2, 5, sp.main);
        px(ctx, 7, 6, 1, 2, sp.hi);
      } else if (sp.arch === 'gourd') {
        px(ctx, 7, 6, 2, 1, sp.leaf);
        px(ctx, 5, 7, 6, 4, sp.main);
        px(ctx, 7, 7, 1, 4, sp.shade);
        px(ctx, 6, 7, 1, 2, sp.hi);
      } else if (sp.arch === 'gemberry' || sp.arch === 'ancient') {
        px(ctx, 6, 6, 4, 5, sp.main);
        px(ctx, 5, 7, 6, 3, sp.main);
        px(ctx, 7, 7, 2, 2, sp.hi);
        px(ctx, 7, 5, 2, 1, sp.accent);
      } else {
        px(ctx, 6, 6, 4, 2, sp.leafHi);
        px(ctx, 5, 8, 6, 3, sp.shade);
        px(ctx, 6, 7, 4, 4, sp.main);
        px(ctx, 7, 7, 1, 2, sp.hi);
      }
    });
  }

  // =========================================================================
  // 4) 24 HARVESTED PRODUCE ICONS (16x16)
  // =========================================================================
  sprites.items.turnip_jade = mk16('#122416', (ctx) => {
    px(ctx, 5, 2, 6, 4, '#22c55e');
    px(ctx, 6, 2, 4, 2, '#86efac');
    pxEllipse(ctx, 8, 9, 4.6, 4.2, '#95d5b2');
    pxEllipse(ctx, 8, 9, 3.8, 3.4, '#e6f9ec');
    px(ctx, 6, 7, 2, 2, '#ffffff');
    px(ctx, 7, 13, 2, 2, '#d8f3dc');
  });
  sprites.items.green_bean = mk16('#0f2412', (ctx) => {
    pxLine(ctx, 4, 4, 11, 11, '#15803d', 3);
    pxLine(ctx, 4, 4, 10, 10, '#4ade80', 2);
    pxLine(ctx, 6, 3, 12, 9, '#22c55e', 2);
    px(ctx, 5, 4, 1, 1, '#dcfce7');
    px(ctx, 8, 7, 1, 1, '#dcfce7');
    px(ctx, 10, 9, 1, 1, '#dcfce7');
  });
  sprites.items.cauliflower_jade = mk16('#122414', (ctx) => {
    pxEllipse(ctx, 8, 10, 6.0, 4.2, '#2f855a');
    pxEllipse(ctx, 8, 7, 4.8, 4.2, '#bfd8bd');
    pxEllipse(ctx, 6, 6, 2.4, 2.4, '#f0fdf4');
    pxEllipse(ctx, 10, 6, 2.4, 2.4, '#f0fdf4');
    pxEllipse(ctx, 8, 8, 2.6, 2.2, '#ffffff');
  });
  sprites.items.spring_berry = mk16('#240a0e', (ctx) => {
    px(ctx, 5, 2, 6, 3, '#22c55e');
    px(ctx, 6, 2, 4, 1, '#86efac');
    pxEllipse(ctx, 8, 8, 4.6, 4.4, '#dc2626');
    pxEllipse(ctx, 8, 10, 3.4, 3.2, '#ef4444');
    px(ctx, 6, 6, 2, 2, '#fca5a5');
    px(ctx, 6, 9, 1, 1, '#fef08a');
    px(ctx, 9, 8, 1, 1, '#fef08a');
    px(ctx, 8, 11, 1, 1, '#fef08a');
  });
  sprites.items.spring_potato = mk16('#24160a', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.6, 4.4, '#9c6b36');
    pxEllipse(ctx, 7, 8, 4.6, 3.6, '#d4a36a');
    pxEllipse(ctx, 6, 6, 2.2, 1.5, '#f2d3a2');
    px(ctx, 6, 9, 1, 1, '#6e451e');
    px(ctx, 10, 7, 1, 1, '#6e451e');
    px(ctx, 9, 10, 1, 1, '#6e451e');
  });
  sprites.items.jade_garlic = mk16('#162418', (ctx) => {
    px(ctx, 7, 2, 2, 4, '#4ade80');
    pxEllipse(ctx, 8, 10, 5.0, 4.2, '#b7cbb8');
    pxEllipse(ctx, 6, 10, 2.2, 3.5, '#e8f5e9');
    pxEllipse(ctx, 10, 10, 2.2, 3.5, '#e8f5e9');
    pxEllipse(ctx, 8, 9, 2.5, 4.0, '#ffffff');
  });
  sprites.items.sun_melon = mk16('#260e16', (ctx) => {
    px(ctx, 7, 2, 2, 2, '#22c55e');
    pxEllipse(ctx, 8, 9, 5.5, 4.8, '#be123c');
    pxEllipse(ctx, 8, 9, 4.6, 4.0, '#fb7185');
    px(ctx, 6, 5, 1, 8, '#e11d48');
    px(ctx, 10, 5, 1, 8, '#e11d48');
    px(ctx, 6, 7, 3, 2, '#fde68a');
    px(ctx, 7, 6, 1, 1, '#ffffff');
  });
  sprites.items.flame_pepper = mk16('#260c08', (ctx) => {
    px(ctx, 10, 2, 3, 2, '#22c55e');
    pxLine(ctx, 10, 4, 6, 10, '#dc2626', 4);
    pxLine(ctx, 9, 5, 5, 11, '#f97316', 2);
    px(ctx, 3, 12, 3, 2, '#ef4444');
    px(ctx, 8, 5, 2, 2, '#fef08a');
  });
  sprites.items.star_blueberry = mk16('#0c1428', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#22c55e');
    for (const [bx, by] of [[6, 7], [10, 7], [8, 10], [5, 11], [11, 11]]) {
      pxEllipse(ctx, bx, by, 2.4, 2.4, '#1d4ed8');
      px(ctx, bx - 1, by - 1, 2, 2, '#3b82f6');
      px(ctx, bx - 1, by - 1, 1, 1, '#bfdbfe');
    }
    px(ctx, 8, 9, 1, 1, '#38f9d7');
  });
  sprites.items.golden_corn = mk16('#1e1a08', (ctx) => {
    pxLine(ctx, 5, 12, 11, 3, '#ca8a04', 4);
    pxLine(ctx, 6, 11, 11, 4, '#facc15', 3);
    px(ctx, 9, 4, 2, 2, '#fef9c3');
    px(ctx, 11, 2, 2, 2, '#f97316'); // Silk
    px(ctx, 3, 9, 4, 5, '#22c55e');
    px(ctx, 6, 11, 5, 3, '#4ade80');
  });
  sprites.items.crimson_tomato = mk16('#240a0a', (ctx) => {
    px(ctx, 5, 3, 6, 2, '#22c55e');
    px(ctx, 7, 2, 2, 2, '#4ade80');
    pxEllipse(ctx, 8, 9, 5.2, 4.6, '#991b1b');
    pxEllipse(ctx, 8, 9, 4.4, 3.8, '#dc2626');
    px(ctx, 6, 7, 2, 2, '#fca5a5');
    px(ctx, 6, 7, 1, 1, '#ffffff');
  });
  sprites.items.sun_flower = mk16('#241808', (ctx) => {
    px(ctx, 7, 10, 2, 5, '#22c55e');
    pxEllipse(ctx, 8, 6, 5.2, 4.8, '#d97706');
    pxEllipse(ctx, 8, 6, 4.4, 4.0, '#facc15');
    px(ctx, 7, 2, 2, 1, '#fef08a');
    px(ctx, 3, 6, 1, 2, '#fef08a');
    px(ctx, 12, 6, 1, 2, '#fef08a');
    pxEllipse(ctx, 8, 6, 2.4, 2.2, '#5c3310');
    px(ctx, 7, 5, 1, 1, '#f59e0b');
  });
  sprites.items.jade_pumpkin = mk16('#241208', (ctx) => {
    px(ctx, 7, 2, 3, 3, '#22c55e');
    pxEllipse(ctx, 8, 9, 5.8, 4.6, '#9a3412');
    pxEllipse(ctx, 8, 9, 5.0, 4.0, '#ea580c');
    px(ctx, 6, 5, 1, 8, '#9a3412');
    px(ctx, 10, 5, 1, 8, '#9a3412');
    px(ctx, 7, 6, 2, 2, '#fdba74');
  });
  sprites.items.purple_eggplant = mk16('#1a0a24', (ctx) => {
    px(ctx, 9, 2, 4, 3, '#22c55e');
    pxLine(ctx, 10, 5, 5, 11, '#4c1d95', 5);
    pxLine(ctx, 9, 6, 5, 11, '#7e22ce', 3);
    px(ctx, 6, 7, 2, 3, '#d8b4fe');
  });
  sprites.items.frost_cranberry = mk16('#240a14', (ctx) => {
    px(ctx, 5, 3, 6, 2, '#4ade80');
    for (const [cx, cy] of [[5, 8], [10, 7], [8, 11], [11, 11]]) {
      pxEllipse(ctx, cx, cy, 2.4, 2.4, '#881337');
      px(ctx, cx - 1, cy - 1, 2, 2, '#e11d48');
      px(ctx, cx - 1, cy - 1, 1, 1, '#e0f2fe');
    }
  });
  sprites.items.violet_grape = mk16('#1c0a26', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#22c55e');
    for (const [gx, gy] of [[5, 5], [8, 5], [11, 5], [6, 8], [9, 8], [7, 11], [9, 11], [8, 13]]) {
      pxEllipse(ctx, gx, gy, 1.8, 1.8, '#581c87');
      px(ctx, gx - 1, gy - 1, 2, 2, '#9333ea');
      px(ctx, gx - 1, gy - 1, 1, 1, '#e9d5ff');
    }
  });
  sprites.items.honey_yam = mk16('#241208', (ctx) => {
    pxLine(ctx, 3, 11, 12, 4, '#92400e', 4);
    pxLine(ctx, 4, 10, 11, 5, '#d97706', 3);
    pxLine(ctx, 5, 9, 10, 5, '#fde68a', 1);
  });
  sprites.items.autumn_bokchoy = mk16('#102418', (ctx) => {
    pxEllipse(ctx, 8, 6, 5.2, 4.0, '#16a34a');
    pxEllipse(ctx, 6, 5, 2.6, 2.2, '#4ade80');
    pxEllipse(ctx, 10, 5, 2.6, 2.2, '#4ade80');
    px(ctx, 5, 8, 6, 5, '#d1fae5');
    px(ctx, 6, 9, 4, 4, '#ffffff');
  });
  sprites.items.winter_root = mk16('#101d2b', (ctx) => {
    px(ctx, 6, 2, 4, 3, '#7dd3fc');
    pxEllipse(ctx, 8, 8, 4.2, 4.0, '#7c5d41');
    pxEllipse(ctx, 8, 8, 3.2, 3.2, '#c4a484');
    pxLine(ctx, 6, 11, 4, 14, '#7c5d41', 2);
    pxLine(ctx, 10, 11, 12, 14, '#7c5d41', 2);
    px(ctx, 7, 6, 2, 2, '#e0f2fe');
  });
  sprites.items.frost_plum = mk16('#1d1024', (ctx) => {
    px(ctx, 7, 2, 3, 2, '#94a3b8');
    pxEllipse(ctx, 8, 9, 4.8, 4.6, '#9d174d');
    pxEllipse(ctx, 8, 9, 4.0, 3.8, '#ec4899');
    px(ctx, 6, 7, 2, 2, '#fbcfe8');
    px(ctx, 10, 10, 2, 1, '#e0f2fe');
  });
  sprites.items.ancient_immortal_fruit = mk16('#091a26', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#facc15');
    pxEllipse(ctx, 8, 9, 5.2, 4.8, '#0e7490');
    pxEllipse(ctx, 8, 9, 4.2, 4.0, '#06b6d4');
    px(ctx, 6, 7, 2, 2, '#cffafe');
    px(ctx, 7, 7, 1, 1, '#ffffff');
    px(ctx, 9, 10, 2, 1, '#fef08a');
  });
  sprites.items.void_starfruit = mk16('#160c26', (ctx) => {
    px(ctx, 7, 2, 2, 12, '#d97706');
    px(ctx, 2, 7, 12, 2, '#d97706');
    pxLine(ctx, 4, 4, 12, 12, '#facc15', 2);
    pxLine(ctx, 12, 4, 4, 12, '#facc15', 2);
    pxEllipse(ctx, 8, 8, 3.2, 3.2, '#fef08a');
    px(ctx, 7, 7, 2, 2, '#ffffff');
    px(ctx, 3, 3, 1, 1, '#c084fc');
    px(ctx, 12, 12, 1, 1, '#c084fc');
  });
  sprites.items.spirit_tea_leaf = mk16('#0c2016', (ctx) => {
    pxEllipse(ctx, 7, 9, 4.2, 3.0, '#166534');
    pxEllipse(ctx, 9, 7, 4.2, 2.8, '#22c55e');
    px(ctx, 8, 6, 3, 2, '#86efac');
    px(ctx, 4, 11, 2, 2, '#15803d');
    px(ctx, 10, 5, 1, 1, '#ecfdf5');
  });
  sprites.items.sweet_gem_berry = mk16('#240818', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#22c55e');
    px(ctx, 5, 4, 6, 9, '#881337');
    px(ctx, 4, 6, 8, 5, '#e11d48');
    px(ctx, 6, 5, 4, 6, '#f43f5e');
    px(ctx, 6, 5, 2, 2, '#fda4af');
    px(ctx, 9, 8, 2, 2, '#c084fc');
  });

  // =========================================================================
  // 5) 3 ADVANCED FERTILIZERS (16x16)
  // =========================================================================
  const makeFertBag = (outline, bagDark, bagMid, bagHi, tieCol, drawMark) => mk16(outline, (ctx) => {
    px(ctx, 5, 2, 6, 2, bagHi);
    px(ctx, 5, 4, 6, 1, tieCol);
    px(ctx, 3, 5, 10, 9, bagDark);
    px(ctx, 4, 5, 8, 8, bagMid);
    px(ctx, 4, 5, 2, 7, bagHi);
    drawMark(ctx);
  });
  sprites.items.fert_speed = makeFertBag('#260e0a', '#9a3412', '#ea580c', '#fdba74', '#fef08a', (ctx) => {
    px(ctx, 6, 8, 4, 3, '#fef08a');
    px(ctx, 7, 6, 2, 6, '#facc15');
    px(ctx, 7, 7, 1, 2, '#ffffff');
  });
  sprites.items.fert_quality = makeFertBag('#221808', '#856228', '#d4a652', '#f0cf82', '#38f9d7', (ctx) => {
    px(ctx, 7, 6, 2, 6, '#fef9c3');
    px(ctx, 5, 8, 6, 2, '#fef9c3');
    px(ctx, 7, 8, 2, 2, '#ffffff');
  });
  sprites.items.fert_retain = makeFertBag('#0c1b29', '#1e4e79', '#3b82f6', '#93c5fd', '#e0f2fe', (ctx) => {
    px(ctx, 7, 6, 2, 2, '#e0f2fe');
    px(ctx, 6, 8, 4, 3, '#38f9d7');
    px(ctx, 7, 8, 1, 2, '#ffffff');
  });

  // =========================================================================
  // 6) 16 SEASONAL FORAGING & TREE SAP/SYRUP/HONEY (16x16)
  // =========================================================================
  sprites.items.wild_bamboo_shoot = mk16('#1c160c', (ctx) => {
    px(ctx, 5, 8, 6, 6, '#7c4d25');
    px(ctx, 6, 5, 4, 8, '#b5844c');
    px(ctx, 7, 3, 2, 5, '#e6d5a3');
    px(ctx, 6, 9, 4, 1, '#5c3618');
    px(ctx, 7, 6, 2, 1, '#5c3618');
  });
  sprites.items.wild_leek = mk16('#102414', (ctx) => {
    pxLine(ctx, 4, 13, 8, 9, '#f1f5f9', 3);
    pxLine(ctx, 7, 9, 12, 3, '#16a34a', 3);
    pxLine(ctx, 8, 8, 12, 3, '#4ade80', 1);
    pxLine(ctx, 8, 9, 13, 6, '#22c55e', 2);
  });
  sprites.items.wild_plum_berry = mk16('#240a12', (ctx) => {
    px(ctx, 6, 3, 4, 2, '#22c55e');
    pxEllipse(ctx, 6, 9, 3.2, 3.2, '#be123c');
    pxEllipse(ctx, 10, 10, 3.2, 3.2, '#e11d48');
    px(ctx, 5, 8, 1, 1, '#fda4af');
    px(ctx, 9, 9, 1, 1, '#fda4af');
  });
  sprites.items.summer_lotus_seed = mk16('#0e2416', (ctx) => {
    px(ctx, 7, 11, 2, 3, '#15803d');
    pxEllipse(ctx, 8, 7, 5.5, 4.2, '#16a34a');
    pxEllipse(ctx, 8, 6, 4.5, 3.2, '#4ade80');
    for (const [lx, ly] of [[6, 5], [9, 5], [7, 7], [10, 7], [5, 7]]) {
      px(ctx, lx, ly, 2, 2, '#fef9c3');
    }
  });
  sprites.items.cicada_shell = mk16('#241608', (ctx) => {
    pxEllipse(ctx, 8, 8, 3.8, 5.2, '#92400e');
    pxEllipse(ctx, 8, 8, 2.8, 4.2, '#d97706');
    px(ctx, 7, 5, 2, 4, '#fde68a');
    px(ctx, 3, 6, 2, 2, '#b45309');
    px(ctx, 11, 6, 2, 2, '#b45309');
    px(ctx, 4, 10, 2, 2, '#b45309');
    px(ctx, 10, 10, 2, 2, '#b45309');
  });
  sprites.items.wild_hazelnut = mk16('#22140a', (ctx) => {
    pxEllipse(ctx, 8, 9, 4.6, 4.4, '#78350f');
    pxEllipse(ctx, 8, 9, 3.6, 3.4, '#b45309');
    px(ctx, 6, 7, 2, 2, '#f2c98a');
    px(ctx, 4, 4, 8, 3, '#c89b60'); // Cupule cap
    px(ctx, 7, 2, 2, 2, '#78350f');
  });
  sprites.items.wild_chanterelle = mk16('#261508', (ctx) => {
    px(ctx, 6, 8, 4, 6, '#d97706');
    px(ctx, 7, 8, 2, 5, '#fbbf24');
    pxEllipse(ctx, 8, 6, 5.8, 3.2, '#f59e0b');
    pxEllipse(ctx, 8, 5, 4.4, 2.0, '#fef08a');
  });
  sprites.items.wild_morel = mk16('#1a1024', (ctx) => {
    px(ctx, 6, 10, 4, 4, '#e7e5e4');
    pxEllipse(ctx, 8, 6, 4.2, 4.6, '#4c1d95');
    pxEllipse(ctx, 8, 6, 3.4, 3.8, '#6d28d9');
    for (const [mx, my] of [[6, 5], [9, 5], [7, 7], [9, 8], [7, 4]]) {
      px(ctx, mx, my, 1, 1, '#c4b5fd');
    }
  });
  sprites.items.wild_truffle = mk16('#141010', (ctx) => {
    pxEllipse(ctx, 8, 9, 5.2, 4.6, '#4a3d35');
    pxEllipse(ctx, 6, 8, 3.4, 3.0, '#6e5c50');
    pxEllipse(ctx, 10, 9, 3.0, 2.8, '#5c4d43');
    px(ctx, 5, 6, 2, 2, '#a89688');
    px(ctx, 9, 7, 2, 1, '#948274');
    px(ctx, 7, 10, 2, 1, '#7c6a5d');
  });
  sprites.items.snow_yam = mk16('#162030', (ctx) => {
    pxLine(ctx, 3, 11, 12, 4, '#94a3b8', 4);
    pxLine(ctx, 4, 10, 11, 5, '#e2e8f0', 3);
    px(ctx, 6, 7, 3, 2, '#bae6fd');
  });
  sprites.items.crystal_winter_berry = mk16('#0c1c2e', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#94a3b8');
    for (const [bx, by] of [[6, 7], [10, 7], [8, 10], [6, 11], [10, 11]]) {
      pxEllipse(ctx, bx, by, 2.2, 2.2, '#0284c7');
      px(ctx, bx - 1, by - 1, 2, 2, '#7dd3fc');
      px(ctx, bx - 1, by - 1, 1, 1, '#ffffff');
    }
  });
  sprites.items.tree_sap = mk16('#241606', (ctx) => {
    px(ctx, 7, 3, 2, 3, '#f59e0b');
    pxEllipse(ctx, 8, 10, 4.6, 4.4, '#b45309');
    pxEllipse(ctx, 8, 9, 3.6, 3.4, '#f59e0b');
    px(ctx, 6, 8, 2, 2, '#fef08a');
  });
  sprites.items.oak_resin = mk16('#221408', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#78350f');
    px(ctx, 5, 4, 6, 2, '#d4a652');
    pxEllipse(ctx, 8, 10, 4.8, 4.4, '#92400e');
    pxEllipse(ctx, 8, 10, 3.8, 3.4, '#f59e0b');
    px(ctx, 6, 8, 2, 2, '#fef08a');
  });
  sprites.items.pine_tar = mk16('#0e1c18', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#78350f');
    px(ctx, 5, 4, 6, 2, '#334155');
    px(ctx, 4, 6, 8, 8, '#1e293b');
    px(ctx, 5, 7, 6, 6, '#134e4a');
    px(ctx, 6, 8, 4, 3, '#2dd4bf');
    px(ctx, 6, 8, 1, 2, '#ccfbf1');
  });
  sprites.items.maple_syrup = mk16('#240d0a', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#a16207');
    px(ctx, 10, 4, 3, 4, '#9a3412'); // Jug handle
    px(ctx, 10, 5, 1, 2, '#240d0a');
    px(ctx, 4, 4, 7, 10, '#9a3412');
    px(ctx, 5, 5, 5, 8, '#ea580c');
    px(ctx, 6, 7, 3, 4, '#facc15'); // Maple label
    px(ctx, 7, 8, 1, 2, '#dc2626');
  });
  sprites.items.wild_honey = mk16('#241606', (ctx) => {
    px(ctx, 5, 2, 6, 2, '#92400e');
    px(ctx, 4, 4, 8, 2, '#fef08a');
    px(ctx, 4, 6, 8, 8, '#d97706');
    px(ctx, 5, 7, 6, 6, '#facc15');
    px(ctx, 6, 7, 2, 4, '#fef9c3');
  });

  // =========================================================================
  // 7) 10 RANCH POULTRY & LIVESTOCK PRODUCTS (16x16)
  // =========================================================================
  const makeEgg = (outline, dark, mid, hi) => mk16(outline, (ctx) => {
    pxEllipse(ctx, 8, 9, 4.4, 5.2, dark);
    pxEllipse(ctx, 8, 8, 3.6, 4.4, mid);
    px(ctx, 6, 6, 2, 2, hi);
  });
  sprites.items.spirit_egg = makeEgg('#241e18', '#d6ccc2', '#f5f0e6', '#ffffff');
  sprites.items.gold_spirit_egg = makeEgg('#241806', '#b45309', '#facc15', '#ffffff');
  sprites.items.duck_egg = makeEgg('#102420', '#5eead4', '#ccfbf1', '#ffffff');

  sprites.items.duck_feather = mk16('#0c201c', (ctx) => {
    pxLine(ctx, 3, 13, 12, 3, '#0f766e', 3);
    pxLine(ctx, 5, 11, 12, 3, '#14b8a6', 2);
    pxLine(ctx, 8, 8, 13, 3, '#38f9d7', 2);
    px(ctx, 11, 3, 2, 2, '#facc15');
    pxLine(ctx, 2, 13, 6, 9, '#f1f5f9', 1);
  });
  sprites.items.spirit_milk = mk16('#16202b', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#c89b60');
    px(ctx, 6, 4, 4, 2, '#60a5fa');
    px(ctx, 4, 6, 8, 8, '#cbd5e1');
    px(ctx, 5, 7, 6, 6, '#ffffff');
    px(ctx, 5, 9, 6, 2, '#3b82f6');
  });
  sprites.items.large_spirit_milk = mk16('#1a1812', (ctx) => {
    px(ctx, 5, 2, 6, 2, '#d4a652');
    px(ctx, 11, 5, 2, 5, '#d4a652'); // Handle
    px(ctx, 3, 4, 9, 10, '#cbd5e1');
    px(ctx, 4, 5, 7, 8, '#ffffff');
    px(ctx, 4, 8, 7, 3, '#facc15');
    px(ctx, 6, 9, 3, 1, '#ffffff');
  });
  sprites.items.goat_milk = mk16('#1a1426', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#a855f7');
    px(ctx, 5, 4, 6, 10, '#e2e8f0');
    px(ctx, 6, 5, 4, 8, '#ffffff');
    px(ctx, 5, 8, 6, 3, '#c084fc');
  });
  sprites.items.spirit_wool = mk16('#1e222b', (ctx) => {
    pxEllipse(ctx, 6, 8, 3.6, 3.6, '#cbd5e1');
    pxEllipse(ctx, 10, 8, 3.6, 3.6, '#cbd5e1');
    pxEllipse(ctx, 8, 6, 3.8, 3.2, '#f8fafc');
    pxEllipse(ctx, 8, 10, 4.0, 3.0, '#f1f5f9');
    px(ctx, 7, 5, 2, 6, '#d4a652'); // Bronze tie band
  });
  sprites.items.rabbit_foot = mk16('#241418', (ctx) => {
    px(ctx, 7, 2, 2, 3, '#facc15'); // Gold charm ring
    pxEllipse(ctx, 8, 9, 4.4, 4.6, '#e2e8f0');
    pxEllipse(ctx, 8, 8, 3.6, 3.6, '#ffffff');
    px(ctx, 6, 11, 4, 2, '#f472b6'); // Rosy silk tassel
    px(ctx, 7, 13, 2, 1, '#facc15');
  });
  sprites.items.fish_roe = mk16('#24120a', (ctx) => {
    px(ctx, 5, 3, 6, 2, '#cbd5e1');
    px(ctx, 4, 5, 8, 9, '#9a3412');
    px(ctx, 5, 6, 6, 7, '#f97316');
    for (const [rx, ry] of [[6, 7], [9, 7], [7, 9], [9, 10], [6, 11]]) {
      px(ctx, rx, ry, 2, 2, '#fb923c');
      px(ctx, rx, ry, 1, 1, '#fef08a');
    }
  });

  // =========================================================================
  // 8) 16 ARTISAN WORKSHOP PRODUCTS (16x16)
  // =========================================================================
  sprites.items.artisan_fruit_wine = mk16('#1c0c18', (ctx) => {
    px(ctx, 7, 1, 2, 4, '#d4a652');
    px(ctx, 6, 5, 4, 2, '#7e22ce');
    px(ctx, 5, 7, 6, 7, '#581c87');
    px(ctx, 6, 7, 4, 6, '#a855f7');
    px(ctx, 6, 9, 4, 3, '#fef3c7');
    px(ctx, 7, 10, 2, 1, '#dc2626');
  });
  sprites.items.artisan_juice = mk16('#0e2214', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#c89b60');
    px(ctx, 5, 4, 6, 2, '#bbf7d0');
    px(ctx, 4, 6, 8, 8, '#15803d');
    px(ctx, 5, 7, 6, 6, '#4ade80');
    px(ctx, 6, 7, 2, 4, '#dcfce7');
  });
  sprites.items.artisan_jam = mk16('#240a10', (ctx) => {
    px(ctx, 4, 3, 8, 3, '#ef4444');
    px(ctx, 5, 5, 6, 1, '#facc15');
    px(ctx, 4, 6, 8, 8, '#9f1239');
    px(ctx, 5, 7, 6, 6, '#e11d48');
    px(ctx, 6, 8, 4, 3, '#fef3c7');
    px(ctx, 7, 9, 2, 1, '#fb7185');
  });
  sprites.items.artisan_pickles = mk16('#102414', (ctx) => {
    px(ctx, 5, 3, 6, 2, '#94a3b8');
    px(ctx, 4, 5, 8, 9, '#14532d');
    px(ctx, 5, 6, 6, 7, '#22c55e');
    px(ctx, 6, 7, 2, 5, '#86efac');
    px(ctx, 9, 8, 2, 4, '#bbf7d0');
  });
  sprites.items.artisan_cheese = mk16('#241806', (ctx) => {
    px(ctx, 3, 8, 10, 5, '#d97706');
    px(ctx, 4, 6, 9, 6, '#facc15');
    px(ctx, 6, 4, 6, 4, '#fef08a');
    px(ctx, 5, 9, 2, 2, '#b45309');
    px(ctx, 9, 8, 2, 2, '#b45309');
    px(ctx, 8, 5, 1, 1, '#d97706');
  });
  sprites.items.artisan_goat_cheese = mk16('#182224', (ctx) => {
    pxEllipse(ctx, 8, 9, 5.5, 4.2, '#cbd5e1');
    pxEllipse(ctx, 8, 7, 5.2, 3.2, '#f8fafc');
    px(ctx, 8, 7, 5, 4, '#a7f3d0');
    px(ctx, 6, 6, 3, 1, '#ffffff');
  });
  sprites.items.artisan_mayo = mk16('#221c10', (ctx) => {
    px(ctx, 5, 3, 6, 2, '#dc2626');
    px(ctx, 4, 5, 8, 9, '#d4c39a');
    px(ctx, 5, 6, 6, 7, '#fef9c3');
    px(ctx, 6, 8, 4, 3, '#facc15');
  });
  sprites.items.artisan_duck_mayo = mk16('#0e2220', (ctx) => {
    px(ctx, 5, 3, 6, 2, '#0d9488');
    px(ctx, 4, 5, 8, 9, '#99f6e4');
    px(ctx, 5, 6, 6, 7, '#f0fdfa');
    px(ctx, 6, 8, 4, 3, '#14b8a6');
  });
  sprites.items.artisan_cloth = mk16('#102028', (ctx) => {
    px(ctx, 3, 4, 10, 9, '#0f766e');
    px(ctx, 4, 4, 8, 8, '#38bdf8');
    px(ctx, 4, 5, 8, 2, '#7be3c7');
    px(ctx, 3, 8, 10, 2, '#e9c46a');
    px(ctx, 6, 4, 2, 9, '#fef08a');
  });
  sprites.items.artisan_truffle_oil = mk16('#1c160c', (ctx) => {
    px(ctx, 7, 2, 2, 3, '#c89b60');
    px(ctx, 6, 5, 4, 2, '#44403c');
    pxEllipse(ctx, 8, 10, 4.6, 4.2, '#292524');
    pxEllipse(ctx, 8, 10, 3.6, 3.2, '#eab308');
    px(ctx, 6, 9, 2, 2, '#fef08a');
    px(ctx, 8, 10, 2, 2, '#292524');
  });
  sprites.items.artisan_caviar = mk16('#141218', (ctx) => {
    pxEllipse(ctx, 8, 10, 5.5, 3.6, '#b45309');
    pxEllipse(ctx, 8, 9, 5.2, 3.0, '#1e293b');
    pxRing(ctx, 8, 9, 5.2, 3.0, 4.0, 2.0, '#e9c46a');
    for (const [cx, cy] of [[6, 8], [8, 7], [10, 8], [7, 9], [9, 9]]) {
      px(ctx, cx, cy, 2, 2, '#334155');
      px(ctx, cx, cy, 1, 1, '#94a3b8');
    }
  });
  sprites.items.artisan_flower_honey = mk16('#241608', (ctx) => {
    px(ctx, 5, 3, 6, 2, '#f472b6'); // Blossom cap
    px(ctx, 7, 2, 2, 2, '#fef08a');
    px(ctx, 4, 5, 8, 9, '#d97706');
    px(ctx, 5, 6, 6, 7, '#facc15');
    px(ctx, 6, 7, 2, 4, '#fef9c3');
  });
  sprites.items.artisan_green_tea = mk16('#0e2018', (ctx) => {
    px(ctx, 6, 2, 1, 3, '#e0f2fe');
    px(ctx, 9, 3, 1, 2, '#e0f2fe');
    px(ctx, 3, 6, 10, 7, '#347d96');
    px(ctx, 4, 7, 8, 5, '#67b7cc');
    px(ctx, 4, 6, 8, 2, '#22c55e');
    px(ctx, 5, 6, 6, 1, '#86efac');
    px(ctx, 5, 13, 6, 1, '#1e3a4c');
  });
  sprites.items.artisan_coffee = mk16('#1e120a', (ctx) => {
    px(ctx, 6, 2, 1, 3, '#e2e8f0');
    px(ctx, 9, 2, 1, 3, '#e2e8f0');
    px(ctx, 11, 7, 3, 4, '#64748b'); // Handle
    px(ctx, 11, 8, 2, 2, '#1e120a');
    px(ctx, 3, 6, 9, 8, '#475569');
    px(ctx, 4, 7, 7, 6, '#78350f');
    px(ctx, 4, 6, 7, 2, '#b45309');
  });
  sprites.items.artisan_aged_wine = mk16('#1e0c24', (ctx) => {
    px(ctx, 6, 2, 4, 2, '#facc15');
    px(ctx, 10, 4, 2, 3, '#ef4444'); // Red silk tassel
    pxEllipse(ctx, 8, 10, 5.2, 4.8, '#4c1d95');
    pxEllipse(ctx, 8, 10, 4.2, 3.8, '#7c3aed');
    px(ctx, 5, 8, 6, 3, '#d4a652');
    px(ctx, 7, 9, 2, 1, '#38f9d7');
  });
  sprites.items.artisan_dried_fruit = mk16('#22120a', (ctx) => {
    px(ctx, 2, 6, 12, 7, '#9a6130');
    px(ctx, 3, 7, 10, 5, '#f5ebd6');
    pxEllipse(ctx, 6, 9, 2.2, 2.0, '#ea580c');
    pxEllipse(ctx, 10, 9, 2.2, 2.0, '#dc2626');
    px(ctx, 7, 8, 2, 2, '#facc15');
  });

  // =========================================================================
  // 9) 16 FOUR-SEASON FISH & CRAB-POT SEAFOOD (16x16)
  // =========================================================================
  const makeFish = (outline, dark, mid, belly, fin, stripe = null) => mk16(outline, (ctx) => {
    // Tail fin (left)
    px(ctx, 2, 5, 3, 6, fin);
    px(ctx, 1, 4, 2, 2, fin);
    px(ctx, 1, 10, 2, 2, fin);
    // Fish body (facing right)
    pxEllipse(ctx, 9, 8, 5.2, 3.6, dark);
    pxEllipse(ctx, 9, 8, 4.4, 2.8, mid);
    px(ctx, 6, 9, 6, 2, belly);
    // Dorsal fin
    px(ctx, 7, 3, 4, 2, fin);
    if (stripe) {
      px(ctx, 7, 6, 1, 4, stripe);
      px(ctx, 10, 6, 1, 4, stripe);
    }
    // Eye
    px(ctx, 12, 7, 1, 1, '#0c0f14');
    px(ctx, 11, 6, 1, 1, '#ffffff');
  });
  sprites.items.fish_crucian = makeFish('#0c1c20', '#475569', '#94a3b8', '#e2e8f0', '#38bdf8');
  sprites.items.fish_bass = makeFish('#0e2014', '#166534', '#22c55e', '#dcfce7', '#4ade80', '#14532d');
  sprites.items.fish_carp = makeFish('#241208', '#c2410c', '#f97316', '#fef3c7', '#facc15', '#ffffff');
  sprites.items.fish_eel = mk16('#240c0a', (ctx) => {
    pxLine(ctx, 2, 11, 6, 6, '#b91c1c', 3);
    pxLine(ctx, 6, 6, 10, 10, '#ef4444', 3);
    pxLine(ctx, 10, 10, 14, 5, '#f97316', 3);
    px(ctx, 6, 5, 2, 1, '#fef08a');
    px(ctx, 12, 5, 1, 1, '#0c0f14');
  });
  sprites.items.fish_sturgeon = makeFish('#0c1828', '#1e3a5f', '#4b7aa6', '#bae6fd', '#94a3b8', '#e0f2fe');
  sprites.items.fish_salmon = makeFish('#241010', '#9f1239', '#fb7185', '#e2e8f0', '#f43f5e', '#94a3b8');
  sprites.items.fish_catfish = mk16('#0c1420', (ctx) => {
    px(ctx, 2, 6, 3, 4, '#64748b');
    pxEllipse(ctx, 9, 8, 5.2, 3.6, '#475569');
    pxEllipse(ctx, 9, 8, 4.2, 2.8, '#7c8ea6');
    px(ctx, 6, 9, 6, 2, '#cbd5e1');
    px(ctx, 7, 6, 4, 1, '#94a3b8');
    px(ctx, 12, 7, 1, 1, '#fef08a');
    // Prominent twin catfish whiskers
    pxLine(ctx, 13, 8, 15, 11, '#e2e8f0', 1);
    pxLine(ctx, 13, 9, 14, 13, '#e2e8f0', 1);
  });
  sprites.items.fish_puffer = mk16('#1e200a', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.2, 4.8, '#ca8a04');
    pxEllipse(ctx, 8, 8, 4.2, 3.8, '#facc15');
    px(ctx, 5, 9, 6, 3, '#fef9c3');
    for (const [sx, sy] of [[8, 2], [4, 4], [12, 4], [2, 8], [14, 8], [4, 12], [12, 12]]) {
      px(ctx, sx, sy, 1, 1, '#4ade80');
    }
    px(ctx, 10, 7, 1, 1, '#0c0f14');
  });
  sprites.items.fish_tuna = makeFish('#081428', '#1e3a8a', '#3b82f6', '#e2e8f0', '#60a5fa', '#1d4ed8');
  sprites.items.fish_swordfish = mk16('#0a1828', (ctx) => {
    px(ctx, 1, 6, 3, 5, '#3b82f6');
    pxEllipse(ctx, 7, 8, 4.5, 2.6, '#1e40af');
    pxEllipse(ctx, 7, 8, 3.8, 1.8, '#60a5fa');
    px(ctx, 5, 3, 4, 3, '#2563eb'); // Tall dorsal sail
    px(ctx, 10, 7, 5, 2, '#e2e8f0'); // Gleaming long sword bill
    px(ctx, 11, 7, 4, 1, '#ffffff');
    px(ctx, 9, 7, 1, 1, '#0c0f14');
  });
  sprites.items.fish_crab = mk16('#240a0a', (ctx) => {
    // Raised pincers
    px(ctx, 2, 3, 3, 3, '#ef4444');
    px(ctx, 11, 3, 3, 3, '#ef4444');
    px(ctx, 3, 6, 2, 2, '#b91c1c');
    px(ctx, 11, 6, 2, 2, '#b91c1c');
    // Armored shell & 6 legs
    pxEllipse(ctx, 8, 9, 4.8, 3.4, '#b91c1c');
    pxEllipse(ctx, 8, 9, 3.8, 2.4, '#ef4444');
    px(ctx, 6, 7, 1, 1, '#0c0f14');
    px(ctx, 9, 7, 1, 1, '#0c0f14');
    for (const ly of [9, 11, 13]) {
      px(ctx, 2, ly, 2, 1, '#991b1b');
      px(ctx, 12, ly, 2, 1, '#991b1b');
    }
  });
  sprites.items.fish_shrimp = mk16('#24100a', (ctx) => {
    pxEllipse(ctx, 8, 7, 4.4, 3.2, '#ea580c');
    pxEllipse(ctx, 8, 7, 3.4, 2.2, '#fb923c');
    px(ctx, 5, 9, 3, 4, '#f97316');
    px(ctx, 3, 11, 3, 2, '#fdba74'); // Tail fan
    pxLine(ctx, 11, 6, 14, 3, '#fde68a', 1); // Long antennae
    pxLine(ctx, 11, 7, 14, 6, '#fde68a', 1);
    px(ctx, 10, 6, 1, 1, '#0c0f14');
  });
  sprites.items.fish_clam = mk16('#161428', (ctx) => {
    pxEllipse(ctx, 8, 9, 5.8, 4.8, '#4c1d95');
    pxEllipse(ctx, 8, 8, 4.8, 3.8, '#8b5cf6');
    px(ctx, 4, 8, 8, 3, '#1e1b4b');
    pxEllipse(ctx, 8, 9, 2.2, 2.0, '#f8fafc'); // Glowing pearl!
    px(ctx, 7, 8, 1, 1, '#ffffff');
  });
  sprites.items.fish_lobster = mk16('#240808', (ctx) => {
    px(ctx, 3, 2, 3, 4, '#dc2626');
    px(ctx, 10, 2, 3, 4, '#dc2626');
    px(ctx, 6, 5, 4, 7, '#b91c1c');
    px(ctx, 7, 6, 2, 5, '#ef4444');
    px(ctx, 4, 12, 8, 2, '#dc2626'); // Tail fan
    px(ctx, 6, 6, 1, 1, '#0c0f14');
    px(ctx, 9, 6, 1, 1, '#0c0f14');
  });
  sprites.items.fish_sea_cucumber = mk16('#1a0a24', (ctx) => {
    pxLine(ctx, 3, 10, 8, 6, '#581c87', 4);
    pxLine(ctx, 7, 7, 12, 10, '#7e22ce', 4);
    for (const [gx, gy] of [[4, 9], [7, 6], [10, 8], [12, 9]]) {
      px(ctx, gx, gy, 1, 1, '#facc15');
    }
  });
  sprites.items.fish_legend_dragon = mk16('#091c1a', (ctx) => {
    // Mythic sinuous jade-gold celestial dragonfish
    pxLine(ctx, 2, 11, 6, 6, '#0f766e', 3);
    pxLine(ctx, 6, 6, 10, 9, '#14b8a6', 3);
    pxLine(ctx, 10, 9, 13, 5, '#38f9d7', 3);
    px(ctx, 5, 4, 4, 2, '#ef4444'); // Crimson dragon crest
    px(ctx, 11, 3, 3, 2, '#facc15');
    pxLine(ctx, 13, 6, 15, 9, '#fef08a', 1); // Golden whiskers
    px(ctx, 12, 5, 1, 1, '#dc2626');
  });

  // =========================================================================
  // 10) 6 GEMS + 4 GEODES + 8 RELICS (18 items @ 16x16)
  // =========================================================================
  sprites.items.gem_amethyst = mk16('#180a26', (ctx) => {
    px(ctx, 5, 2, 6, 12, '#6d28d9');
    px(ctx, 3, 5, 10, 6, '#7c3aed');
    px(ctx, 5, 4, 6, 8, '#a855f7');
    px(ctx, 5, 4, 3, 4, '#e9d5ff');
    px(ctx, 6, 4, 1, 2, '#ffffff');
  });
  sprites.items.gem_emerald = mk16('#082012', (ctx) => {
    px(ctx, 4, 2, 8, 12, '#15803d');
    px(ctx, 5, 3, 6, 10, '#22c55e');
    px(ctx, 6, 4, 4, 8, '#4ade80');
    px(ctx, 6, 4, 2, 3, '#dcfce7');
  });
  sprites.items.gem_ruby = mk16('#24080c', (ctx) => {
    px(ctx, 5, 2, 6, 12, '#991b1b');
    px(ctx, 3, 4, 10, 8, '#dc2626');
    px(ctx, 5, 4, 6, 8, '#ef4444');
    px(ctx, 5, 4, 3, 3, '#fca5a5');
    px(ctx, 6, 5, 1, 1, '#ffffff');
  });
  sprites.items.gem_aquamarine = mk16('#0a1c28', (ctx) => {
    px(ctx, 7, 2, 2, 3, '#7dd3fc');
    pxEllipse(ctx, 8, 9, 4.6, 4.6, '#0284c7');
    pxEllipse(ctx, 8, 9, 3.4, 3.4, '#38bdf8');
    px(ctx, 6, 7, 2, 2, '#e0f2fe');
    px(ctx, 6, 7, 1, 1, '#ffffff');
  });
  sprites.items.gem_topaz = mk16('#241606', (ctx) => {
    px(ctx, 7, 2, 2, 12, '#b45309');
    px(ctx, 5, 4, 6, 8, '#d97706');
    px(ctx, 3, 6, 10, 4, '#f59e0b');
    px(ctx, 6, 5, 4, 6, '#facc15');
    px(ctx, 6, 5, 2, 2, '#fef9c3');
  });
  sprites.items.gem_diamond = mk16('#0c1c2c', (ctx) => {
    px(ctx, 4, 3, 8, 3, '#bae6fd');
    px(ctx, 2, 5, 12, 3, '#38bdf8');
    px(ctx, 4, 8, 8, 3, '#7dd3fc');
    px(ctx, 6, 11, 4, 3, '#0284c7');
    px(ctx, 5, 4, 6, 3, '#ffffff');
    px(ctx, 7, 7, 2, 3, '#e0f2fe');
  });

  const makeGeode = (outline, rockDark, rockMid, c1, c2, c3) => mk16(outline, (ctx) => {
    pxEllipse(ctx, 8, 8, 5.8, 5.4, rockDark);
    pxEllipse(ctx, 8, 8, 4.8, 4.4, rockMid);
    // Split open crystalline cavity
    pxEllipse(ctx, 8, 8, 3.2, 3.0, '#0f172a');
    px(ctx, 6, 6, 2, 3, c1);
    px(ctx, 8, 7, 2, 3, c2);
    px(ctx, 7, 6, 2, 2, c3);
    px(ctx, 7, 7, 1, 1, '#ffffff');
  });
  sprites.items.geode_earth = makeGeode('#1e1610', '#57534e', '#8c7a6b', '#d97706', '#facc15', '#fef08a');
  sprites.items.geode_frozen = makeGeode('#0c1828', '#334155', '#64748b', '#0284c7', '#7dd3fc', '#e0f2fe');
  sprites.items.geode_magma = makeGeode('#220c08', '#1c1917', '#44403c', '#dc2626', '#f97316', '#fef08a');
  sprites.items.geode_omni = makeGeode('#161024', '#334155', '#525e73', '#a855f7', '#38f9d7', '#facc15');

  // 8 Ancient Relics
  sprites.items.relic_ancient_bone = mk16('#1e1a14', (ctx) => {
    pxLine(ctx, 4, 12, 12, 4, '#d6cfc2', 3);
    pxLine(ctx, 5, 11, 11, 5, '#f5f0e6', 1);
    px(ctx, 2, 10, 3, 3, '#e7e2d8');
    px(ctx, 4, 12, 3, 3, '#e7e2d8');
    px(ctx, 9, 2, 3, 3, '#f5f0e6');
    px(ctx, 11, 4, 3, 3, '#e7e2d8');
  });
  sprites.items.relic_jade_pendant = mk16('#0c2018', (ctx) => {
    pxRing(ctx, 8, 8, 5.8, 5.8, 2.6, 2.6, '#14b8a6');
    pxRing(ctx, 8, 8, 4.8, 4.8, 3.2, 3.2, '#7be3c7');
    px(ctx, 7, 11, 2, 4, '#0c2018'); // Traditional slit of ancient jade jue
    px(ctx, 6, 4, 2, 1, '#ffffff');
  });
  sprites.items.relic_bronze_mirror = mk16('#0e1c1a', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.8, 5.8, '#2d6a5e');
    pxEllipse(ctx, 8, 8, 4.8, 4.8, '#856228');
    pxEllipse(ctx, 8, 8, 3.6, 3.6, '#d4a652');
    px(ctx, 7, 7, 2, 2, '#f0cf82');
    px(ctx, 4, 7, 2, 2, '#3eb89a');
    px(ctx, 10, 7, 2, 2, '#3eb89a');
  });
  sprites.items.relic_star_compass = mk16('#161420', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.6, 5.6, '#475569');
    pxRing(ctx, 8, 8, 5.6, 5.6, 4.2, 4.2, '#d4a652');
    pxLine(ctx, 5, 11, 11, 5, '#38f9d7', 2);
    px(ctx, 7, 7, 2, 2, '#fef08a');
  });
  sprites.items.relic_dynasty_coin = mk16('#121c18', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.6, 5.6, '#2f6e5c');
    pxEllipse(ctx, 8, 8, 4.6, 4.6, '#b88b42');
    px(ctx, 6, 6, 4, 4, '#121c18');
    px(ctx, 6, 4, 4, 1, '#f0cf82');
  });
  sprites.items.relic_gold_seal = mk16('#241406', (ctx) => {
    px(ctx, 3, 8, 10, 6, '#b45309');
    px(ctx, 4, 9, 8, 4, '#facc15');
    px(ctx, 3, 12, 10, 2, '#dc2626'); // Red seal ink bottom
    px(ctx, 5, 4, 6, 4, '#d97706'); // Dragon handle knob
    px(ctx, 6, 4, 4, 2, '#fef08a');
  });
  sprites.items.relic_scroll_shard = mk16('#0e1c1a', (ctx) => {
    px(ctx, 4, 2, 8, 12, '#0f766e');
    px(ctx, 5, 3, 6, 10, '#3eb89a');
    px(ctx, 6, 4, 4, 1, '#fef08a');
    px(ctx, 6, 7, 3, 1, '#fef08a');
    px(ctx, 6, 10, 4, 1, '#fef08a');
    px(ctx, 10, 2, 2, 3, '#0e1c1a'); // Cracked shard corner
  });
  sprites.items.relic_ancient_seed_fossil = mk16('#141a22', (ctx) => {
    pxEllipse(ctx, 8, 8, 5.8, 5.4, '#475569');
    pxEllipse(ctx, 8, 8, 4.8, 4.4, '#64748b');
    pxEllipse(ctx, 8, 8, 3.0, 3.0, '#0e7490');
    px(ctx, 7, 6, 2, 4, '#38f9d7');
    px(ctx, 6, 7, 4, 2, '#facc15');
  });

  // =========================================================================
  // 11) 12 PASTORAL IMMORTAL DISHES (16x16)
  // =========================================================================
  const makePlate = (ctx, rim = '#cbd5e1', fill = '#f8fafc') => {
    pxEllipse(ctx, 8, 10, 6.2, 4.2, rim);
    pxEllipse(ctx, 8, 10, 5.0, 3.2, fill);
  };
  sprites.items.dish_fried_egg = mk16('#161a22', (ctx) => {
    makePlate(ctx, '#334155', '#475569');
    pxEllipse(ctx, 8, 9, 4.4, 3.0, '#ffffff');
    pxEllipse(ctx, 8, 9, 2.2, 1.8, '#facc15');
    px(ctx, 7, 8, 1, 1, '#fef9c3');
    px(ctx, 5, 10, 1, 1, '#22c55e');
    px(ctx, 10, 8, 1, 1, '#22c55e');
  });
  sprites.items.dish_cheese_potato = mk16('#22160a', (ctx) => {
    makePlate(ctx, '#94a3b8', '#e2e8f0');
    pxEllipse(ctx, 8, 9, 4.8, 3.4, '#92400e');
    pxEllipse(ctx, 8, 8, 3.8, 2.4, '#facc15');
    px(ctx, 6, 7, 4, 2, '#fef08a');
    px(ctx, 7, 8, 1, 1, '#22c55e');
    px(ctx, 9, 7, 1, 1, '#22c55e');
  });
  sprites.items.dish_berry_cake = mk16('#24120c', (ctx) => {
    makePlate(ctx);
    px(ctx, 4, 9, 8, 3, '#d97706');
    px(ctx, 4, 6, 8, 3, '#f59e0b');
    px(ctx, 5, 5, 6, 2, '#fef3c7');
    px(ctx, 5, 4, 2, 2, '#ef4444');
    px(ctx, 9, 4, 2, 2, '#e11d48');
    px(ctx, 7, 3, 2, 2, '#dc2626');
  });
  sprites.items.dish_veggie_soup = mk16('#0e2018', (ctx) => {
    pxEllipse(ctx, 8, 10, 5.8, 4.2, '#2b6c85');
    pxEllipse(ctx, 8, 8, 5.4, 3.2, '#67b7cc');
    pxEllipse(ctx, 8, 8, 4.4, 2.4, '#22c55e');
    px(ctx, 6, 7, 2, 2, '#f97316');
    px(ctx, 9, 8, 2, 1, '#fef08a');
    px(ctx, 7, 3, 1, 2, '#e0f2fe');
  });
  sprites.items.dish_pumpkin_stew = mk16('#241208', (ctx) => {
    pxEllipse(ctx, 8, 10, 5.8, 4.4, '#c2410c');
    pxEllipse(ctx, 8, 9, 5.0, 3.6, '#ea580c');
    pxEllipse(ctx, 8, 7, 4.0, 2.2, '#facc15');
    px(ctx, 7, 6, 2, 1, '#fef9c3');
    px(ctx, 9, 7, 1, 1, '#22c55e');
  });
  sprites.items.dish_glazed_yam = mk16('#22140a', (ctx) => {
    makePlate(ctx);
    pxEllipse(ctx, 6, 9, 2.6, 2.0, '#b45309');
    pxEllipse(ctx, 10, 9, 2.6, 2.0, '#d97706');
    pxEllipse(ctx, 8, 7, 2.8, 2.0, '#f59e0b');
    px(ctx, 7, 6, 2, 1, '#fef08a');
    px(ctx, 10, 8, 1, 1, '#fef08a');
  });
  sprites.items.dish_steamed_fish = mk16('#101e24', (ctx) => {
    makePlate(ctx, '#347d96', '#e0f2fe');
    pxEllipse(ctx, 8, 9, 4.6, 2.2, '#94a3b8');
    px(ctx, 5, 8, 6, 2, '#f1f5f9');
    px(ctx, 3, 8, 2, 3, '#64748b');
    px(ctx, 6, 7, 4, 1, '#22c55e');
    px(ctx, 8, 8, 2, 1, '#f97316');
  });
  sprites.items.dish_truffle_risotto = mk16('#1e1812', (ctx) => {
    pxEllipse(ctx, 8, 10, 5.8, 4.2, '#856228');
    pxEllipse(ctx, 8, 8, 4.8, 3.0, '#fef9c3');
    px(ctx, 6, 7, 2, 2, '#292524');
    px(ctx, 9, 7, 2, 2, '#44403c');
    px(ctx, 7, 6, 2, 1, '#facc15');
  });
  sprites.items.dish_fruit_pie = mk16('#24120a', (ctx) => {
    pxEllipse(ctx, 8, 10, 5.8, 4.2, '#b45309');
    pxEllipse(ctx, 8, 8, 5.2, 3.4, '#d97706');
    pxEllipse(ctx, 8, 8, 4.0, 2.4, '#be123c');
    px(ctx, 5, 7, 6, 1, '#f5cc74');
    px(ctx, 7, 6, 1, 4, '#f5cc74');
    px(ctx, 9, 6, 1, 4, '#f5cc74');
  });
  sprites.items.dish_ginger_tea = mk16('#22120a', (ctx) => {
    px(ctx, 6, 2, 1, 3, '#fef3c7');
    px(ctx, 9, 2, 1, 2, '#fef3c7');
    px(ctx, 4, 6, 8, 7, '#9a3412');
    px(ctx, 5, 7, 6, 5, '#c2410c');
    px(ctx, 5, 6, 6, 2, '#facc15');
    px(ctx, 6, 6, 4, 1, '#fef08a');
  });
  sprites.items.dish_seafood_platter = mk16('#161a26', (ctx) => {
    makePlate(ctx, '#475569', '#e2e8f0');
    pxEllipse(ctx, 6, 9, 2.4, 2.0, '#f97316'); // Shrimp
    pxEllipse(ctx, 10, 9, 2.4, 2.0, '#ef4444'); // Crab
    pxEllipse(ctx, 8, 7, 2.4, 1.8, '#8b5cf6'); // Clam
    px(ctx, 8, 7, 1, 1, '#ffffff');
    px(ctx, 5, 7, 2, 1, '#22c55e');
  });
  sprites.items.dish_lavish_feast = mk16('#241008', (ctx) => {
    // Imperial gold-rimmed banquet tray with delicacies & jade chalice
    px(ctx, 2, 7, 12, 7, '#7f1d1d');
    px(ctx, 3, 8, 10, 5, '#991b1b');
    px(ctx, 2, 7, 12, 1, '#facc15');
    px(ctx, 2, 13, 12, 1, '#facc15');
    pxEllipse(ctx, 6, 10, 2.6, 2.0, '#ea580c'); // Golden roast
    px(ctx, 5, 9, 2, 1, '#fef08a');
    px(ctx, 10, 5, 2, 5, '#38f9d7'); // Jade wine chalice
    px(ctx, 9, 4, 4, 2, '#facc15');
    px(ctx, 4, 6, 2, 2, '#ef4444');
    px(ctx, 7, 6, 2, 2, '#a855f7');
  });
}
