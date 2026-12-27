'use strict';

/**
 * 灵枢纪元：万象宗门 (LingShu Era: Myriad Sect) v5.0.0
 * Electron Main Process + Embedded Local HTTP/Save/LLM Server + Dynamic Steamworks Bridge
 *
 * 核心特性：
 * - 100% 兼容全部 59 个前端 ES Module、2 份样式表（css/style.css + css/colony_hud.css）与本地离线 PixiJS v8 WebGL2 运行时（js/vendor/pixi.min.mjs），无需 Python 运行时。
 * - 动态安全加载 steamworks.js（优先读环境变量 STEAM_APP_ID / steam_appid.txt / Steam 客户端注入）；
 *   装有 SDK 且 Steam 在线时激活 Overlay/成就/云存档；未安装或离线时零报错优雅降级本地模式。
 * - 发售级存档可靠性：严格完整性校验 + fsync 刷盘 + 临时文件原子替换 + 自动滚动 .bak 备份 + 损坏/换机云档自动恢复。
 * - 标准存档目录: app.getPath('userData')/saves (Windows: %APPDATA%\LingShuEra\saves)
 */

const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const { app, BrowserWindow, Menu, ipcMain, screen, shell } = require('electron');

const PREFERRED_PORT = Number(process.env.LINGSHU_PORT) || 18765;
const MAX_BODY_BYTES = 32 * 1024 * 1024; // 32 MB，支持多周目与大世界存档
const LLM_TIMEOUT_MS = 20000;
const DEVTOOLS_REQUESTED = process.argv.includes('--devtools');

const ALLOWED_ROOT_FILES = new Set(['index.html', 'favicon.ico']);
const ALLOWED_STATIC_DIRS = new Set(['css', 'js', 'assets']);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

let mainWindow = null;
let localServer = null;
let activePort = 0;

// ============================================================================
// 动态安全加载 Steamworks SDK (steamworks.js)
// - 优先级: 环境变量 STEAM_APP_ID -> Steam 启动器注入 SteamAppId -> steam_appid.txt
// - 若未安装 steamworks.js 或 Steam 客户端离线，绝不抛错崩溃，平滑降级至本地存档
// ============================================================================
let steamClient = null;
const steamStatus = {
  enabled: false,
  sdkInstalled: false,
  overlayEnabled: false,
  cloudEnabled: false,
  appId: null,
  playerName: null,
  reason: 'not-initialized',
};

function parsePositiveInt(raw) {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number(trimmed);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function resolveSteamAppId() {
  const fromEnv =
    parsePositiveInt(process.env.STEAM_APP_ID) ||
    parsePositiveInt(process.env.SteamAppId) ||
    parsePositiveInt(process.env.SteamGameId);
  if (fromEnv) return { appId: fromEnv, source: 'env' };

  const searchDirs = [
    path.dirname(process.execPath),
    process.resourcesPath || '',
    __dirname,
    process.cwd(),
  ].filter(Boolean);

  for (const dir of searchDirs) {
    const candidate = path.join(dir, 'steam_appid.txt');
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const text = fs.readFileSync(candidate, 'utf8');
        const parsed = parsePositiveInt(text);
        if (parsed) return { appId: parsed, source: candidate };
      }
    } catch (_) {
      // 忽略单个路径读取失败，继续检查下一个候选目录
    }
  }
  return { appId: null, source: 'none' };
}

function initSteamworksSafe() {
  let steamworks = null;
  try {
    steamworks = require('steamworks.js');
    steamStatus.sdkInstalled = true;
  } catch (err) {
    steamStatus.sdkInstalled = false;
    steamStatus.enabled = false;
    steamStatus.reason = 'steamworks.js 未安装（已自动启用纯本地桌面模式）';
    return;
  }

  const { appId, source } = resolveSteamAppId();
  steamStatus.appId = appId;

  try {
    // 若存在明确 AppID（环境变量或 steam_appid.txt）则显式传入；否则尝试由 Steam 启动器上下文初始化
    steamClient = appId ? steamworks.init(appId) : steamworks.init();
    steamStatus.enabled = Boolean(steamClient);
    steamStatus.playerName = steamClient?.localplayer?.getName?.() || null;
    steamStatus.cloudEnabled = Boolean(steamClient?.cloud);

    if (typeof steamworks.electronEnableSteamOverlay === 'function') {
      try {
        steamworks.electronEnableSteamOverlay();
        steamStatus.overlayEnabled = true;
      } catch (overlayErr) {
        steamStatus.overlayEnabled = false;
        console.warn('[Steamworks] 叠加层启用失败（不影响游戏本体）:', overlayErr.message);
      }
    }

    steamStatus.reason = `connected (${source})`;
    console.log(
      `[Steamworks] 初始化成功 | AppID=${appId || 'launcher'} | 玩家=${steamStatus.playerName || 'Unknown'} | Overlay=${steamStatus.overlayEnabled}`
    );
  } catch (err) {
    steamClient = null;
    steamStatus.enabled = false;
    steamStatus.cloudEnabled = false;
    steamStatus.playerName = null;
    steamStatus.reason = `Steam 未在线或初始化失败，已降级本地模式: ${err.message}`;
    console.warn('[Steamworks]', steamStatus.reason);
  }
}

// 在 app.whenReady 前尽早安全初始化（确保 electronEnableSteamOverlay 在窗口创建前挂载）
initSteamworksSafe();

// ============================================================================
// 游戏资源目录与存档可靠性（原子刷盘 + .bak 自动滚动备份 + 损坏自动恢复）
// ============================================================================

/**
 * 解析游戏前端静态资源目录：
 * - 打包后 (Steam / 安装版 / 便携版): <App>/resources/game
 * - 开发模式 (desktop/ 下 npm start): 上级项目根目录 (../)
 */
function resolveGameRoot() {
  const candidates = app.isPackaged
    ? [
        path.join(process.resourcesPath, 'game'),
        path.join(__dirname, 'game'),
        path.resolve(__dirname, '..'),
      ]
    : [
        path.resolve(__dirname, '..'),
        path.join(__dirname, 'game'),
      ];

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0];
}

/**
 * 获取并确保存档目录存在: <userData>/saves
 */
function ensureSavesDir() {
  const savesDir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(savesDir, { recursive: true });
  return savesDir;
}

/**
 * 清洗存档槽位名称，防止路径穿越
 */
function sanitizeSlot(rawSlot) {
  const cleaned = String(rawSlot || 'autosave').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'autosave';
}

const SAVE_ARRAY_FIELDS = [
  'disciples', 'beasts', 'settlements', 'merchants',
  'unlockedTechs', 'activePolicies', 'completedQuests', 'claimedQuests',
  'unlockedAreas', 'bondedCompanions', 'relics', 'achievements',
  'unlockedSystems', 'ownedEquip', 'backpackSlots',
  'customBlueprints', 'logisticsDrones', 'sectChronicle', 'sectMasterworks',
  'favoriteRecipes', 'loadoutPresets',
];

function isPlainObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

const COORD_KEY_RE = /^-?\d+,-?\d+$/;

function isValidModifiedTileCoordKey(key) {
  if (typeof key !== 'string' || !COORD_KEY_RE.test(key)) return false;
  const idx = key.indexOf(',');
  const x = Number(key.slice(0, idx));
  const y = Number(key.slice(idx + 1));
  return Number.isSafeInteger(x) && Number.isSafeInteger(y);
}

const MAX_SCHEMA_VERSION = 5;
const CORE_JS_MODULE_COUNT = 184;
const VENDOR_JS_MODULES = ['vendor/pixi.min.mjs'];
const MAX_SAFE_INT = Number.MAX_SAFE_INTEGER; // 9007199254740991
const MAX_VALID_DATE_MS = Date.UTC(9999, 0, 1); // 253370764800000 — 与浏览器/Python 100% 统一上限（保留单调余量）
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'prototype', 'constructor', 'toString', 'valueOf', 'toJSON']);
const VALID_TERRAINS = new Set([
  'grass', 'bamboo', 'sand', 'snow', 'tundra', 'mountain', 'water', 'dirt',
  'stone', 'stone_floor', 'siege_stone', 'cave_stone', 'cavern', 'cursed',
  'ruins_plain', 'ruin_floor', 'ruin_wall', 'courtyard', 'lava_moat',
  'poison_moat', 'void_space', 'space_deck',
  'glassed_crater', 'reclaimed_land', 'spirit_rift',
  'rich_loam', 'jungle_moss', 'swamp_mud', 'savanna', 'desert_sand',
  'red_sandstone', 'taiga_floor', 'glacier_ice', 'volcanic_ash', 'beach_sand',
  'meadow', 'forest_floor', 'deep_water', 'red_canyon', 'fungus_floor',
  'lava', 'basalt', 'magma_tile', 'stone_path', 'path', 'ruins',
]);
const VALID_ROCK_TYPES = new Set([
  'granite', 'slate', 'marble',
  'iron_seam', 'copper_seam', 'coal_seam', 'crystal_seam',
]);
const VALID_GUARDIAN_STATES = new Set(['dormant', 'awakened', 'resolved']);
const VALID_GUARDIAN_RESOLUTIONS = new Set(['slay', 'pact', 'appease', 'guide']);
const VALID_PASS_IDS = new Set(['north', 'south', 'east', 'west']);
const VALID_SIEGE_PHASES = new Set(['scout', 'warning', 'muster', 'assault', 'retreat', 'breach', 'rebuild']);
const VALID_SLICE_STATUSES = new Set(['idle', 'awaiting_choice', 'combat', 'resolved']);
const VALID_SLICE_CHOICES = new Set(['hold_open', 'seal_gate', 'pacify_spring']);
const VALID_SLICE_OUTCOMES = new Set(['victory', 'breach', 'sealed', 'pacified']);
const VALID_ANATOMY_PARTS = new Set(['head', 'torso', 'arms', 'legs', 'dantian']);
const VALID_ANATOMY_CONDITIONS = new Set(['bleeding', 'infection', 'fracture', 'frostbite', 'qi_burn']);
const VALID_BIONIC_IDS = new Set([
  'night_vision_eye', 'bionic_night_eye', 'bionic_night_vision', 'bionic_night_vision_eye', 'cyber_night_vision',
  'exo_tendon', 'bionic_exo_tendon', 'cyber_exo_tendon',
  'em_deflector', 'bionic_em_shield', 'bionic_em_deflector', 'cyber_em_deflector',
  'stealth_muffler', 'bionic_stealth_dampener', 'bionic_stealth_muffler', 'cyber_stealth_muffler',
  'neural_overclock', 'bionic_neural_overclock', 'cyber_neural_overclock',
  'dantian_microcell', 'bionic_dantian_cell', 'bionic_dantian_microcell', 'cyber_dantian_cell',
  'nano_hemostat', 'bionic_nano_hemostat', 'cyber_nano_hemostat',
  'portable_furnace', 'bionic_portable_furnace', 'cyber_portable_furnace',
]);
const MUTATION_BRANCH_MAP = Object.freeze({
  xuanwu_carapace: 'physique',
  thunder_hawk_wings: 'physique',
  night_owl_sight: 'sense',
  spirit_fox_scent: 'sense',
  fire_qilin_warmth: 'thermal',
  hundred_poison_body: 'thermal',
  iron_arm_might: 'meridian',
  taixu_meridian: 'meridian',
});
const WEAPON_MOD_SLOT_MAP = Object.freeze({
  mod_silencer: 'muzzle',
  weapon_mod_silencer: 'muzzle',
  silencer: 'muzzle',
  mod_ext_mag: 'magazine',
  mod_extended_mag: 'magazine',
  weapon_mod_ext_mag: 'magazine',
  extended_mag: 'magazine',
  mod_qi_barrel: 'barrel',
  mod_accel_barrel: 'barrel',
  weapon_mod_qi_barrel: 'barrel',
  qi_barrel: 'barrel',
  mod_rune_sight: 'optic',
  mod_rune_scope: 'optic',
  weapon_mod_rune_sight: 'optic',
  rune_sight: 'optic',
  mod_spirit_tassel: 'charm',
  mod_qi_tassel: 'charm',
  weapon_mod_spirit_tassel: 'charm',
  spirit_tassel: 'charm',
});
const VALID_VEHICLE_PARTS = new Set([
  'chassis', 'wheel', 'tread', 'hover_array', 'spirit_engine', 'silent_drive',
  'battery_pack', 'armor_plate', 'driver_seat', 'auto_turret', 'cargo_box',
  'mobile_workshop', 'headlight',
]);
const VALID_ROOF_PARTS = new Set(['auto_turret', 'headlight']);
const VALID_ORBITAL_MODULES = new Set([
  'hull_keel', 'command_bridge', 'warp_drive', 'fusion_reactor', 'shield_gen',
  'eco_farm_bay', 'cultivation_chamber', 'bow_orbital_lance', 'drop_pod_bay',
]);
const VALID_ROCKET_PAYLOAD_KEYS = new Set([
  'hull_keel', 'command_bridge', 'warp_drive', 'fusion_reactor', 'shield_gen',
  'eco_farm_bay', 'cultivation_chamber', 'bow_orbital_lance', 'drop_pod_bay',
  'rocket_module', 'ship_hull', 'ship_bridge', 'warp_engine', 'fusion_core',
  'shield_emitter', 'orbital_lance', 'bio_dome', 'cult_chamber', 'drop_bay',
]);
const VALID_MEGASTRUCTURE_KINDS = new Set([
  'terraforming_nexus', 'orbital_railcannon', 'planetary_dome', 'rocket_starport',
]);
const MEGASTRUCTURE_DEFAULT_DIMS = Object.freeze({
  terraforming_nexus: Object.freeze([3, 3]),
  orbital_railcannon: Object.freeze([3, 3]),
  planetary_dome: Object.freeze([3, 3]),
  rocket_starport: Object.freeze([5, 3]),
});
const VEHICLE_INT_STAT_KEYS = new Set([
  'vehiclesBuilt', 'ramKills', 'ramHits', 'turretKills', 'gunnerShots', 'orbitalStrikes', 'dropPodsSent',
]);
const VALID_ORBITAL_PHASES = new Set(['idle', 'approach', 'engagement', 'climax', 'aftermath']);
const VALID_RAID_TACTICS = new Set(['pass_assault', 'sapper_breach', 'drop_pod', 'artillery_siege', 'noise_horde']);
const VALID_OFFWORLD_ACTS = new Set(['act1_alien_probe', 'act2_orbital_scout', 'act3_starsea_vanguard']);
const VALID_RAID_STATUSES = new Set(['active', 'resolved']);
const VALID_OFFWORLD_STATUSES = new Set(['active', 'completed']);
const VALID_EXPEDITION_PHASES = new Set(['idle', 'combat', 'choosing_blessing', 'victory']);
const VALID_EXPEDITION_ORIGIN_LAYERS = new Set(['surface', 'cavern', 'siege']);
const VALID_RIFT_BLESSINGS = new Set([
  'chain_lightning', 'triple_blade', 'crit_nova', 'vampiric_shield',
  'dash_mine', 'frost_ring', 'gale_fury', 'treasure_magnet',
]);
const CELL_KEY_RE = /^(\d+),(\d+)$/;

// v3.8.0 Schema v5：farming / farmEconomy / colony 三端同源白名单常量（32 作物 / 262 非货币物品 / 121 配方产出）
const FARM_STEP = 0.5;
const FARM_WET_THRESHOLD = 0.45;
const FARM_LINGZHI_ESTABLISH = 12;
const FARM_SPRINKLER_INTERVAL_SEC = 6;
const VALID_FARM_GRADES = new Set(['normal', 'silver', 'gold']);
const VALID_FARM_FERT_TYPES = new Set(['basic', 'speed', 'quality', 'retain']);
const FARM_CROP_GROW_TIME = Object.freeze({
  ancient_immortal_fruit: 96,
  autumn_bokchoy: 26,
  bloodginseng: 64,
  cauliflower_jade: 56,
  crimson_tomato: 42,
  cyberwheat: 42,
  flame_pepper: 36,
  frost_cranberry: 46,
  frost_plum: 48,
  golden_corn: 52,
  green_bean: 38,
  honey_yam: 44,
  icelotus: 52,
  jade_garlic: 28,
  jade_pumpkin: 60,
  lingzhi: 24,
  peach_fruit: 68,
  purple_eggplant: 36,
  quantum_shroom: 62,
  rice: 24,
  spirit_tea_leaf: 46,
  spring_berry: 44,
  spring_potato: 34,
  star_blueberry: 50,
  star_flower: 74,
  sun_flower: 40,
  sun_melon: 58,
  sweet_gem_berry: 92,
  turnip_jade: 26,
  violet_grape: 44,
  void_starfruit: 78,
  winter_root: 36,
});
const FARM_REGROW_CROPS = new Set([
  'ancient_immortal_fruit', 'crimson_tomato', 'flame_pepper', 'frost_cranberry',
  'frost_plum', 'golden_corn', 'green_bean', 'purple_eggplant',
  'spirit_tea_leaf', 'spring_berry', 'star_blueberry', 'violet_grape',
]);
const FARM_OBJECT_PROTO_KEYS = new Set(Object.getOwnPropertyNames(Object.prototype));
const FARM_ECO_PREMIUM = Object.freeze({ normal: 100, silver: 135, gold: 175 });
const VALID_FARM_ECO_SOURCES = new Set(['farm', 'crafted', 'market', 'legacy']);
const VALID_FARM_ECO_OFFER_STATUSES = new Set(['open', 'accepted', 'declined', 'expired', 'settled']);
const VALID_NON_CURRENCY_ITEMS = new Set([
  'adamantine_bar', 'adamantine_ore', 'alloy_plate', 'ammo', 'ancient_immortal_fruit', 'antibiotic',
  'antiseptic_elixir', 'army_armor', 'army_rifle', 'artifact_shard', 'artisan_aged_wine', 'artisan_caviar',
  'artisan_cheese', 'artisan_cloth', 'artisan_coffee', 'artisan_dried_fruit', 'artisan_duck_mayo', 'artisan_flower_honey',
  'artisan_fruit_wine', 'artisan_goat_cheese', 'artisan_green_tea', 'artisan_jam', 'artisan_juice', 'artisan_mayo',
  'artisan_pickles', 'artisan_truffle_oil', 'autumn_bokchoy', 'bandage', 'battery', 'beast_bone',
  'beast_leather', 'bio_dome', 'bionic_dantian_cell', 'bionic_em_shield', 'bionic_exo_tendon', 'bionic_nano_hemostat',
  'bionic_neural_overclock', 'bionic_night_eye', 'bionic_portable_furnace', 'bionic_stealth_dampener', 'bloodginseng', 'bone_splint',
  'boss_core_bronze', 'boss_core_dragon', 'boss_core_frost', 'boss_summon_bronze', 'boss_summon_dragon', 'boss_summon_frost',
  'boss_talisman', 'carcass_large', 'carcass_medium', 'carcass_small', 'cauliflower_jade', 'cavern_fungus_wood',
  'chip', 'cicada_shell', 'circuit_board', 'coal', 'copper', 'copper_ore',
  'copper_wire', 'crimson_tomato', 'crystal_winter_berry', 'cyber_noodles', 'cyberwheat', 'dish_berry_cake',
  'dish_cheese_potato', 'dish_fried_egg', 'dish_fruit_pie', 'dish_ginger_tea', 'dish_glazed_yam', 'dish_lavish_feast',
  'dish_pumpkin_stew', 'dish_seafood_platter', 'dish_steamed_fish', 'dish_truffle_risotto', 'dish_veggie_soup', 'dragon_koi',
  'dragon_pill', 'dragon_scale', 'dried_lingzhi', 'duck_egg', 'duck_feather', 'fert_quality',
  'fert_retain', 'fert_speed', 'fertilizer', 'festival_cake', 'fish', 'fish_bass',
  'fish_carp', 'fish_catfish', 'fish_clam', 'fish_crab', 'fish_crucian', 'fish_eel',
  'fish_legend_dragon', 'fish_lobster', 'fish_puffer', 'fish_roe', 'fish_salmon', 'fish_sea_cucumber',
  'fish_shrimp', 'fish_sturgeon', 'fish_swordfish', 'fish_tuna', 'flame_pepper', 'formation_patch_box',
  'fortress_ale', 'frost_cranberry', 'frost_plum', 'gem_amethyst', 'gem_aquamarine', 'gem_diamond',
  'gem_emerald', 'gem_ruby', 'gem_topaz', 'geode_earth', 'geode_frozen', 'geode_magma',
  'geode_omni', 'goat_milk', 'gold_spirit_egg', 'golden_corn', 'green_bean', 'guardian_essence',
  'hay_bundle', 'hemostatic_bandage', 'honey_yam', 'iced_americano_qi', 'icelotus', 'iron',
  'iron_ore', 'jade_garlic', 'jade_incense', 'jade_pumpkin', 'large_spirit_milk', 'lingzhi',
  'maple_syrup', 'meat', 'mech_core', 'mech_repair_kit', 'mechanism_gear', 'meridian_salve',
  'mod_accel_barrel', 'mod_ext_mag', 'mod_qi_tassel', 'mod_rune_scope', 'mod_silencer', 'mountain_charm',
  'oak_resin', 'orbital_lance', 'peach_elixir', 'peach_fruit', 'pill_foundation', 'pill_nine_turn',
  'pill_qi', 'pill_sanity', 'pine_tar', 'plump_shroom', 'power_cell', 'purple_eggplant',
  'quantum_shroom', 'quantum_stew', 'rabbit_foot', 'ration', 'realm_core', 'relic_ancient_bone',
  'relic_ancient_seed_fossil', 'relic_bronze_mirror', 'relic_dynasty_coin', 'relic_gold_seal', 'relic_jade_pendant', 'relic_scroll_shard',
  'relic_star_compass', 'resonance_core', 'rice', 'rocket_module', 'scrap', 'scroll_fireball',
  'scroll_heal_array', 'scroll_lightning', 'scroll_meteor', 'scroll_star_domain', 'scroll_sword_rain', 'seed_ancient_immortal_fruit',
  'seed_autumn_bokchoy', 'seed_bloodginseng', 'seed_cauliflower_jade', 'seed_crimson_tomato', 'seed_cyberwheat', 'seed_flame_pepper',
  'seed_frost_cranberry', 'seed_frost_plum', 'seed_golden_corn', 'seed_green_bean', 'seed_honey_yam', 'seed_icelotus',
  'seed_jade_garlic', 'seed_jade_pumpkin', 'seed_lingzhi', 'seed_peach', 'seed_purple_eggplant', 'seed_quantumshroom',
  'seed_rice', 'seed_spirit_tea_leaf', 'seed_spring_berry', 'seed_spring_potato', 'seed_star_blueberry', 'seed_starflower',
  'seed_sun_flower', 'seed_sun_melon', 'seed_sweet_gem_berry', 'seed_turnip_jade', 'seed_violet_grape', 'seed_void_starfruit',
  'seed_winter_root', 'servo_motor', 'shield_core', 'ship_hull', 'siege_cannon_crate', 'siege_kit',
  'siege_ram_crate', 'sky_lantern', 'snow_yam', 'spirit_egg', 'spirit_jerky', 'spirit_meal',
  'spirit_milk', 'spirit_ore', 'spirit_stone', 'spirit_tea_leaf', 'spirit_wine', 'spirit_wool',
  'spring_berry', 'spring_potato', 'star_blueberry', 'star_cake', 'star_flower', 'star_tea',
  'steel_bearing', 'stone', 'summer_lotus_seed', 'sun_flower', 'sun_melon', 'sweet_gem_berry',
  'tranq_dart', 'trapped_cage', 'tree_sap', 'turnip_jade', 'veh_armor', 'veh_cargo',
  'veh_chassis', 'veh_engine', 'veh_turret', 'vein_microchip', 'violet_grape', 'void_crystal',
  'void_pearl', 'void_starfruit', 'void_tonic', 'war_gear', 'warp_engine', 'wild_bamboo_shoot',
  'wild_chanterelle', 'wild_hazelnut', 'wild_honey', 'wild_leek', 'wild_morel', 'wild_plum_berry',
  'wild_truffle', 'winter_root', 'wood',
]);
const VALID_RECIPE_OUTPUT_ITEMS = new Set([
  'adamantine_bar', 'alloy_plate', 'ammo', 'antibiotic', 'antiseptic_elixir', 'army_armor',
  'army_rifle', 'artisan_aged_wine', 'artisan_caviar', 'artisan_cheese', 'artisan_cloth', 'artisan_coffee',
  'artisan_dried_fruit', 'artisan_duck_mayo', 'artisan_flower_honey', 'artisan_fruit_wine', 'artisan_goat_cheese', 'artisan_green_tea',
  'artisan_jam', 'artisan_juice', 'artisan_mayo', 'artisan_pickles', 'artisan_truffle_oil', 'bandage',
  'battery', 'beast_bone', 'beast_leather', 'bio_dome', 'bionic_dantian_cell', 'bionic_em_shield',
  'bionic_exo_tendon', 'bionic_nano_hemostat', 'bionic_neural_overclock', 'bionic_night_eye', 'bionic_portable_furnace', 'bionic_stealth_dampener',
  'bone_splint', 'boss_summon_bronze', 'boss_summon_dragon', 'boss_summon_frost', 'boss_talisman', 'chip',
  'circuit_board', 'copper', 'copper_wire', 'cyber_noodles', 'dish_berry_cake', 'dish_cheese_potato',
  'dish_fried_egg', 'dish_fruit_pie', 'dish_ginger_tea', 'dish_glazed_yam', 'dish_lavish_feast', 'dish_pumpkin_stew',
  'dish_seafood_platter', 'dish_steamed_fish', 'dish_truffle_risotto', 'dish_veggie_soup', 'dragon_pill', 'dried_lingzhi',
  'duck_feather', 'fert_quality', 'fert_retain', 'fert_speed', 'fertilizer', 'formation_patch_box',
  'fortress_ale', 'hay_bundle', 'hemostatic_bandage', 'iced_americano_qi', 'iron', 'jade_incense',
  'meat', 'mech_core', 'mech_repair_kit', 'mechanism_gear', 'meridian_salve', 'mod_accel_barrel',
  'mod_ext_mag', 'mod_qi_tassel', 'mod_rune_scope', 'mod_silencer', 'mountain_charm', 'orbital_lance',
  'peach_elixir', 'pill_foundation', 'pill_nine_turn', 'pill_qi', 'pill_sanity', 'power_cell',
  'quantum_stew', 'resonance_core', 'rocket_module', 'scroll_fireball', 'scroll_heal_array', 'scroll_lightning',
  'scroll_meteor', 'scroll_star_domain', 'scroll_sword_rain', 'seed_ancient_immortal_fruit', 'seed_peach', 'seed_quantumshroom',
  'seed_starflower', 'servo_motor', 'shield_core', 'ship_hull', 'siege_cannon_crate', 'siege_kit',
  'siege_ram_crate', 'spirit_jerky', 'spirit_meal', 'spirit_stone', 'spirit_wine', 'star_cake',
  'star_tea', 'steel_bearing', 'tranq_dart', 'veh_armor', 'veh_cargo', 'veh_chassis',
  'veh_engine', 'veh_turret', 'vein_microchip', 'void_crystal', 'void_tonic', 'war_gear',
  'warp_engine', 'wood',
]);
const FARM_ECO_ORDERS = Object.freeze({
  cook: Object.freeze({ title: '食堂·鲜灵稻', itemId: 'rice', quantity: 4, payout: 120 }),
  alchemy: Object.freeze({ title: '丹房·上品九叶芝', itemId: 'lingzhi', quantity: 3, payout: 210, minQuality: 'silver' }),
  kitchen: Object.freeze({ title: '行商·灵米仙膳', itemId: 'spirit_meal', quantity: 4, payout: 240, recipeId: 'cook_meal' }),
  bakery: Object.freeze({ title: '茶楼·仙桃桂花糕', itemId: 'star_cake', quantity: 2, payout: 280, recipeId: 'cook_star_cake' }),
  brewery: Object.freeze({ title: '酒坊·青云灵酒', itemId: 'spirit_wine', quantity: 2, payout: 240, recipeId: 'brew_spirit_wine' }),
  drying: Object.freeze({ title: '药铺·金纹干芝', itemId: 'dried_lingzhi', quantity: 2, payout: 320, recipeId: 'craft_dried_lingzhi' }),
  canteen: Object.freeze({ title: '驿站·灵能泡面', itemId: 'cyber_noodles', quantity: 4, payout: 280, recipeId: 'cook_cyber_noodles' }),
});
const VALID_COLONY_ZONE_KINDS = new Set(['growing', 'stockpile', 'home', 'harvest_mine']);
const VALID_COLONY_WORK_JOBS = new Set(['guard', 'doctor', 'farm', 'build', 'mine', 'chop', 'craft', 'haul']);
const VALID_COLONY_ITEM_CATEGORIES = new Set([
  'weapon_tool', 'seed_crop', 'consumable', 'ore_material',
  'industry_war', 'scroll_talisman', 'bionic_vehicle', 'relic_special',
]);
const VALID_COLONY_INSPIRATIONS = new Set(['craft_inspiration', 'combat_inspiration']);
const VALID_COLONY_MENTAL_STATES = new Set(['irritable_wander']);
const COLONY_NEED_KEYS = Object.freeze(['hunger', 'rest', 'recreation', 'comfort']);
const COLONY_DRAFT_ORDER_TYPES = new Set(['hold', 'move', 'attack']);
const COLONY_TILE_KEY_RE = /^(-?\d+),(-?\d+)$/;

function isSafeJsonSubtree(val, depth = 0) {
  if (depth > 16) return false;
  if (val === null || val === undefined || typeof val === 'boolean' || typeof val === 'string') return true;
  if (typeof val === 'number') return Number.isFinite(val);
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      if (!isSafeJsonSubtree(val[i], depth + 1)) return false;
    }
    return true;
  }
  if (isPlainObject(val)) {
    for (const [k, v] of Object.entries(val)) {
      if (FORBIDDEN_JSON_KEYS.has(k)) return false;
      if (!isSafeJsonSubtree(v, depth + 1)) return false;
    }
    return true;
  }
  return false;
}

function isStrictFiniteNumber(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function isStrictNonNegNumber(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

function isStrictNonNegInt(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

function isValidSaveRev(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v < MAX_SAFE_INT;
}

function isValidSavedAtMs(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0 && v <= MAX_VALID_DATE_MS;
}

function isValidOptionalId(v) {
  return v === undefined || v === null || typeof v === 'string' || isStrictFiniteNumber(v);
}

function isValidModifiedTilePatch(patch) {
  if (!isPlainObject(patch)) return false;

  // MT-01 / P1-05 / v3.2.3 山体补丁与 browser world.js 100% 同源校验：
  // rock 仅允许 null 或含 VALID_ROCK_TYPES（含 coal_seam）白名单 type + 有限非负 hp + 有限正数 maxHp (> 0) + 可选正整数 drillReserves 的纯对象
  if ('rock' in patch && patch.rock !== undefined) {
    if (patch.rock !== null) {
      if (!isPlainObject(patch.rock)) return false;
      if (typeof patch.rock.type !== 'string' || !VALID_ROCK_TYPES.has(patch.rock.type)) return false;
      if (!isStrictNonNegNumber(patch.rock.hp)) return false;
      if (!isStrictFiniteNumber(patch.rock.maxHp) || patch.rock.maxHp <= 0) return false;
      // #18 钻机山岩储量强校验：若存在必须为正有限安全整数（严拒 null/0/负数/小数/字符串/布尔）
      if (Object.prototype.hasOwnProperty.call(patch.rock, 'drillReserves') && patch.rock.drillReserves !== undefined) {
        if (typeof patch.rock.drillReserves !== 'number' || !Number.isSafeInteger(patch.rock.drillReserves) || patch.rock.drillReserves <= 0) {
          return false;
        }
      }
    }
  }

  // #15 已采掘矿脉类型校验：若存在且非 null 必须属于 VALID_ROCK_TYPES（与 world.js 100% 同源）
  if (Object.prototype.hasOwnProperty.call(patch, 'minedRockType') && patch.minedRockType !== undefined && patch.minedRockType !== null) {
    if (typeof patch.minedRockType !== 'string' || !VALID_ROCK_TYPES.has(patch.minedRockType)) return false;
  }

  // #18 顶层可选 drillReserves 同步按正有限安全整数校验（与 world.js 100% 同源）
  if (Object.prototype.hasOwnProperty.call(patch, 'drillReserves') && patch.drillReserves !== undefined && patch.drillReserves !== null) {
    if (typeof patch.drillReserves !== 'number' || !Number.isSafeInteger(patch.drillReserves) || patch.drillReserves <= 0) return false;
  }

  // v3.0 地形字段校验（完整涵盖 3 种永久改造地形：glassed_crater / reclaimed_land / spirit_rift）
  if ('ground' in patch && patch.ground !== undefined) {
    if (typeof patch.ground !== 'string' || !VALID_TERRAINS.has(patch.ground)) return false;
  }

  // P1-05 & v3.0 布尔字段严格校验（严拒 0/1/"no" 等隐式真值）
  for (const bf of ['overheadMountain', 'isMountainPass', 'subterraneanSpring', 'artificialRock', 'terraformed']) {
    if (bf in patch && patch[bf] !== undefined && typeof patch[bf] !== 'boolean') {
      return false;
    }
  }

  // v3.0 多格巨构/坠骸占位校验（与 world.js / game.js 100% 同源）
  if ('megaFootprint' in patch && patch.megaFootprint !== undefined && patch.megaFootprint !== null) {
    const fp = patch.megaFootprint;
    if (!isPlainObject(fp)) return false;
    if (typeof fp.id !== 'string' || !fp.id.trim() || fp.id.length > 120) return false;
    if (typeof fp.anchorTx !== 'number' || !Number.isSafeInteger(fp.anchorTx)) return false;
    if (typeof fp.anchorTy !== 'number' || !Number.isSafeInteger(fp.anchorTy)) return false;
    if (fp.solid !== undefined && typeof fp.solid !== 'boolean') return false;
  }

  // v3.3.1 真多格建筑占位校验（与 #454 js/world.js 100% 同源）
  if (Object.prototype.hasOwnProperty.call(patch, 'bWidth') && patch.bWidth !== undefined && patch.bWidth !== null) {
    if (typeof patch.bWidth !== 'number' || !Number.isSafeInteger(patch.bWidth) || patch.bWidth < 1 || patch.bWidth > 8) return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'bHeight') && patch.bHeight !== undefined && patch.bHeight !== null) {
    if (typeof patch.bHeight !== 'number' || !Number.isSafeInteger(patch.bHeight) || patch.bHeight < 1 || patch.bHeight > 8) return false;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'buildingPartOf') && patch.buildingPartOf !== undefined && patch.buildingPartOf !== null) {
    const bp = patch.buildingPartOf;
    if (!isPlainObject(bp)) return false;
    for (const k of Object.keys(bp)) {
      if (FORBIDDEN_JSON_KEYS.has(k)) return false;
    }
    if (typeof bp.ox !== 'number' || !Number.isSafeInteger(bp.ox)) return false;
    if (typeof bp.oy !== 'number' || !Number.isSafeInteger(bp.oy)) return false;
    if (typeof bp.id !== 'string' || bp.id.length === 0 || bp.id.length > 80) return false;
  }

  // v3.1.1 补给箱地表挂载校验（与 world.js 100% 同源）
  if ('supplyCrate' in patch && patch.supplyCrate !== undefined && patch.supplyCrate !== null) {
    if (!isPlainObject(patch.supplyCrate)) return false;
  }

  return true;
}

function isValidOptionalStr(v) {
  return v === undefined || v === null || typeof v === 'string';
}

function isValidOptionalFiniteNum(v) {
  return v === undefined || v === null || isStrictFiniteNumber(v);
}

/**
 * P0-01 深层校验 ecology 段（严拒 { toString: 0 }、NaN、字符串数值等畸形嵌套字段）
 */
function isValidEcologySection(eco) {
  if (eco === undefined || eco === null) return true;
  if (!isPlainObject(eco)) return false;
  if (eco.version !== undefined && (!isStrictNonNegInt(eco.version) || eco.version < 1 || eco.version > MAX_SCHEMA_VERSION)) return false;
  if (eco.totalMineEvents !== undefined && (!isStrictNonNegInt(eco.totalMineEvents) || eco.totalMineEvents > 1e8)) return false;
  if (eco.totalOverclockSec !== undefined && (!isStrictNonNegNumber(eco.totalOverclockSec) || eco.totalOverclockSec > 1e9)) return false;
  if (eco.springDisturbed !== undefined && typeof eco.springDisturbed !== 'boolean') return false;

  if (eco.history !== undefined) {
    if (!Array.isArray(eco.history) || eco.history.length > 200) return false;
    for (const item of eco.history) {
      if (!isPlainObject(item)) return false;
      if (item.day !== undefined && (!isStrictNonNegNumber(item.day) || item.day > 1e7)) return false;
      if (item.delta !== undefined && item.delta !== null && !isStrictFiniteNumber(item.delta)) return false;
      if (item.kind !== undefined && (typeof item.kind !== 'string' || item.kind.length > 120)) return false;
      for (const sk of ['basinId', 'guardianId', 'source', 'encounterId', 'reason']) {
        if (item[sk] !== undefined && item[sk] !== null && (typeof item[sk] !== 'string' || item[sk].length > 120)) {
          return false;
        }
      }
      if (item.resolution !== undefined && item.resolution !== null && (typeof item.resolution !== 'string' || !VALID_GUARDIAN_RESOLUTIONS.has(item.resolution))) {
        return false;
      }
    }
  }

  if (eco.activeEncounter !== undefined && eco.activeEncounter !== null) {
    const enc = eco.activeEncounter;
    if (!isPlainObject(enc)) return false;
    if (enc.source !== undefined && (typeof enc.source !== 'string' || enc.source.length > 80)) return false;
    for (const sk of ['basinId', 'guardianId', 'encounterId']) {
      if (enc[sk] !== undefined && enc[sk] !== null && (typeof enc[sk] !== 'string' || enc[sk].length > 120)) {
        return false;
      }
    }
    if (!isValidOptionalId(enc.entityId)) return false;
    if (enc.startedDay !== undefined && (!isStrictNonNegInt(enc.startedDay) || enc.startedDay < 1 || enc.startedDay > 1e7)) return false;
    if (enc.tremorTimer !== undefined && (!isStrictNonNegNumber(enc.tremorTimer) || enc.tremorTimer > 120)) return false;
    if (!isValidOptionalFiniteNum(enc.tx) || !isValidOptionalFiniteNum(enc.ty)) return false;
  }

  if (eco.basins !== undefined) {
    if (!isPlainObject(eco.basins)) return false;
    for (const b of Object.values(eco.basins)) {
      if (!isPlainObject(b)) return false;
      for (const nf of ['waterBalance', 'forestHealth', 'spiritualEnergy', 'disturbance', 'temperature']) {
        if (b[nf] !== undefined && (!isStrictFiniteNumber(b[nf]) || b[nf] < -100 || b[nf] > 200)) return false;
      }
      if (b.eventCount !== undefined && (!isStrictNonNegInt(b.eventCount) || b.eventCount > 1e7)) return false;
      for (const df of ['resolvedDay', 'lastAwakenedDay']) {
        if (b[df] !== undefined && b[df] !== null && (!isStrictNonNegInt(b[df]) || b[df] < 1 || b[df] > 1e7)) return false;
      }
      if (b.guardianState !== undefined && (typeof b.guardianState !== 'string' || !VALID_GUARDIAN_STATES.has(b.guardianState))) return false;
      if (b.guardianResolution !== undefined && b.guardianResolution !== null && (typeof b.guardianResolution !== 'string' || !VALID_GUARDIAN_RESOLUTIONS.has(b.guardianResolution))) return false;
      for (const sf of ['id', 'guardianId', 'activeEncounterId', 'resolvedEncounterId']) {
        if (b[sf] !== undefined && b[sf] !== null && (typeof b[sf] !== 'string' || b[sf].length > 120)) return false;
      }
    }
  }

  return true;
}

/**
 * P0-01 深层校验 passSiege 段（严拒嵌套数值对象隐式转换与非法数组/类型）
 */
function isValidPassSiegeSection(ps) {
  if (ps === undefined || ps === null) return true;
  if (!isPlainObject(ps)) return false;
  if (ps.totalSiegesWon !== undefined && !isStrictNonNegInt(ps.totalSiegesWon)) return false;
  if (ps.totalSiegesTriggered !== undefined && !isStrictNonNegInt(ps.totalSiegesTriggered)) return false;
  if (!isValidOptionalFiniteNum(ps.lastAutoSiegeDay) || !isValidOptionalFiniteNum(ps.lastTollDay)) return false;

  if (ps.passes !== undefined && ps.passes !== null) {
    if (!isPlainObject(ps.passes)) return false;
    for (const p of Object.values(ps.passes)) {
      if (p === null) continue;
      if (!isPlainObject(p)) return false;
      for (const nf of ['victories', 'breaches', 'morale', 'rebuildingUntilDay']) {
        if (p[nf] !== undefined && !isStrictNonNegNumber(p[nf])) return false;
      }
      if (!isValidOptionalFiniteNum(p.lastSiegeDay) || !isValidOptionalFiniteNum(p.lastTollDay)) return false;
      if (!isValidOptionalId(p.commanderId)) return false;
      for (const sf of ['id', 'baseName', 'customName', 'namedFor', 'commanderLifeId', 'commanderName']) {
        if (!isValidOptionalStr(p[sf])) return false;
      }
    }
  }

  if (ps.southPassSlice !== undefined && ps.southPassSlice !== null) {
    const sp = ps.southPassSlice;
    if (!isPlainObject(sp)) return false;
    if (sp.status !== undefined && sp.status !== null && (typeof sp.status !== 'string' || !VALID_SLICE_STATUSES.has(sp.status))) return false;
    if (sp.choice !== undefined && sp.choice !== null && (typeof sp.choice !== 'string' || !VALID_SLICE_CHOICES.has(sp.choice))) return false;
    if (sp.outcome !== undefined && sp.outcome !== null && (typeof sp.outcome !== 'string' || !VALID_SLICE_OUTCOMES.has(sp.outcome))) return false;
    if (sp.refugeesSaved !== undefined && !isStrictNonNegNumber(sp.refugeesSaved)) return false;
    if (!isValidOptionalFiniteNum(sp.triggeredDay) || !isValidOptionalFiniteNum(sp.resolvedDay)) return false;
    if (sp.chronicleLogged !== undefined && typeof sp.chronicleLogged !== 'boolean') return false;
    if (sp.guardianOwned !== undefined && typeof sp.guardianOwned !== 'boolean') return false;
    if (!isValidOptionalId(sp.commanderId)) return false;
    for (const sf of ['commanderName', 'waveTag', 'namedPass', 'pendingNamedPass', 'guardianEncounterId']) {
      if (!isValidOptionalStr(sp[sf])) return false;
    }
  }

  if (ps.activeSiege !== undefined && ps.activeSiege !== null) {
    const as = ps.activeSiege;
    if (!isPlainObject(as)) return false;
    if (typeof as.passId !== 'string' || !VALID_PASS_IDS.has(as.passId)) return false;
    if (typeof as.phase !== 'string' || !VALID_SIEGE_PHASES.has(as.phase)) return false;
    if (as.outcome !== undefined && as.outcome !== null && as.outcome !== 'victory' && as.outcome !== 'breach') return false;
    for (const nf of ['desiredCount', 'spawnedCount', 'remaining', 'kills', 'wave', 'maxWaves', 'startedDay', 'day', 'enemyCount', 'killedCount']) {
      if (as[nf] !== undefined && !isStrictNonNegInt(as[nf])) return false;
    }
    for (const nf of ['timer', 'duration', 'remainingSec', 'elapsed', 'phaseTimer', 'assaultElapsed']) {
      if (as[nf] !== undefined && as[nf] !== null && !isStrictNonNegNumber(as[nf])) return false;
    }
    for (const bf of ['hasWarningBell', 'isSouthPassSlice', 'waveEnemiesSpawned']) {
      if (as[bf] !== undefined && typeof as[bf] !== 'boolean') return false;
    }
    for (const sf of ['tag', 'passName', 'commanderName', 'status', 'siegeId', 'waveTag']) {
      if (!isValidOptionalStr(as[sf])) return false;
    }
  }

  return true;
}

/**
 * P0-01 深层校验 traditions 段（严拒计数器/记忆/元数据嵌套数值污染）
 */
function isValidTraditionsSection(tr) {
  if (tr === undefined || tr === null) return true;
  if (!isPlainObject(tr)) return false;
  if (tr.version !== undefined && !isStrictFiniteNumber(tr.version)) return false;
  if (tr._nextMemSeq !== undefined && (!isStrictFiniteNumber(tr._nextMemSeq) || tr._nextMemSeq < 1)) return false;

  for (const arrField of ['candidates', 'active', 'settledEncounterIds']) {
    if (tr[arrField] !== undefined) {
      if (!Array.isArray(tr[arrField])) return false;
      for (const v of tr[arrField]) {
        if (typeof v !== 'string') return false;
      }
    }
  }

  if (tr.memories !== undefined) {
    if (!Array.isArray(tr.memories)) return false;
    for (const m of tr.memories) {
      if (!isPlainObject(m)) return false;
      if (typeof m.label !== 'string' || !m.label.trim()) return false;
      for (const sf of ['id', 'kind', 'subjectName', 'passId', 'encounterId']) {
        if (!isValidOptionalStr(m[sf])) return false;
      }
      if (!isValidOptionalId(m.subjectId)) return false;
      if (m.witnessIds !== undefined) {
        if (!Array.isArray(m.witnessIds)) return false;
        for (const w of m.witnessIds) {
          if (typeof w !== 'string' && !isStrictFiniteNumber(w)) return false;
        }
      }
      if (m.location !== undefined) {
        if (!isPlainObject(m.location)) return false;
        if (m.location.tx !== undefined && !isStrictFiniteNumber(m.location.tx)) return false;
        if (m.location.ty !== undefined && !isStrictFiniteNumber(m.location.ty)) return false;
      }
      for (const nf of ['tx', 'ty', 'x', 'y', 'day', 'year', 'seq', 'intensity']) {
        if (m[nf] !== undefined && !isStrictFiniteNumber(m[nf])) return false;
      }
    }
  }

  if (tr.counters !== undefined) {
    if (!isPlainObject(tr.counters)) return false;
    for (const val of Object.values(tr.counters)) {
      if (!isStrictNonNegNumber(val)) return false;
    }
  }

  if (tr.adoptedMeta !== undefined) {
    if (!isPlainObject(tr.adoptedMeta)) return false;
    for (const m of Object.values(tr.adoptedMeta)) {
      if (!isPlainObject(m)) return false;
      for (const nf of ['adoptedDay', 'adoptedYear', 'violations']) {
        if (m[nf] !== undefined && !isStrictFiniteNumber(m[nf])) return false;
      }
    }
  }

  return true;
}

/**
 * v3.0 Schema v5 深层校验 anatomy 段（与 js/anatomy.js validateAnatomyPayload 100% 对齐）
 */
function isValidAnatomySection(an) {
  if (an === undefined || an === null) return true;
  if (!isPlainObject(an) || !isSafeJsonSubtree(an)) return false;
  if (an.v !== undefined && (!isStrictNonNegInt(an.v) || an.v < 1 || an.v > MAX_SCHEMA_VERSION)) return false;

  if (an.parts !== undefined) {
    if (!isPlainObject(an.parts)) return false;
    for (const k of VALID_ANATOMY_PARTS) {
      if (an.parts[k] !== undefined && (!isStrictFiniteNumber(an.parts[k]) || an.parts[k] < 0 || an.parts[k] > 100)) {
        return false;
      }
    }
  }

  if (an.conditions !== undefined) {
    if (!Array.isArray(an.conditions)) return false;
    for (const c of an.conditions) {
      if (!isPlainObject(c)) return false;
      if (typeof c.id !== 'string' || !VALID_ANATOMY_CONDITIONS.has(c.id)) return false;
      if (c.part !== undefined && (typeof c.part !== 'string' || !VALID_ANATOMY_PARTS.has(c.part))) return false;
      if (c.severity !== undefined && (!isStrictFiniteNumber(c.severity) || c.severity < 0 || c.severity > 100)) return false;
      if (c.timer !== undefined && !isStrictNonNegNumber(c.timer)) return false;
    }
  }

  if (an.implants !== undefined) {
    if (!Array.isArray(an.implants)) return false;
    for (const item of an.implants) {
      if (typeof item === 'string') {
        if (!VALID_BIONIC_IDS.has(item)) return false;
      } else if (isPlainObject(item)) {
        if (typeof item.id !== 'string' || !VALID_BIONIC_IDS.has(item.id)) return false;
        if (item.active !== undefined && typeof item.active !== 'boolean') return false;
        if (item.cooldown !== undefined && !isStrictNonNegNumber(item.cooldown)) return false;
      } else {
        return false;
      }
    }
  }

  if (an.mutations !== undefined) {
    if (!Array.isArray(an.mutations)) return false;
    const usedBranches = new Set();
    for (const mid of an.mutations) {
      if (typeof mid !== 'string' || !Object.prototype.hasOwnProperty.call(MUTATION_BRANCH_MAP, mid)) return false;
      const br = MUTATION_BRANCH_MAP[mid];
      if (usedBranches.has(br)) return false;
      usedBranches.add(br);
    }
  }

  if (an.heat !== undefined && (!isStrictFiniteNumber(an.heat) || an.heat < 0 || an.heat > 100)) return false;
  if (an.energy !== undefined && (!isStrictFiniteNumber(an.energy) || an.energy < 0 || an.energy > 200)) return false;
  return true;
}

/**
 * v3.0 Schema v5 深层校验 scavengeMod 段（与 js/scavengeMod.js validateScavengeModPayload 100% 对齐）
 */
function isValidScavengeModSection(sm) {
  if (sm === undefined || sm === null) return true;
  if (!isPlainObject(sm) || !isSafeJsonSubtree(sm)) return false;
  if (sm.v !== undefined && (!isStrictNonNegInt(sm.v) || sm.v < 1 || sm.v > MAX_SCHEMA_VERSION)) return false;

  if (sm.modsByEquip !== undefined) {
    if (!isPlainObject(sm.modsByEquip)) return false;
    for (const list of Object.values(sm.modsByEquip)) {
      if (!Array.isArray(list)) return false;
      const usedSlots = new Set();
      for (const mid of list) {
        if (typeof mid !== 'string' || !Object.prototype.hasOwnProperty.call(WEAPON_MOD_SLOT_MAP, mid)) return false;
        const slot = WEAPON_MOD_SLOT_MAP[mid];
        if (usedSlots.has(slot)) return false;
        usedSlots.add(slot);
      }
    }
  }

  if (sm.magazines !== undefined) {
    if (!isPlainObject(sm.magazines)) return false;
    for (const cnt of Object.values(sm.magazines)) {
      if (!isStrictNonNegInt(cnt) || cnt > 200) return false;
    }
  }

  if (sm.completedSources !== undefined) {
    if (!Array.isArray(sm.completedSources)) return false;
    for (const s of sm.completedSources) {
      if (typeof s !== 'string' || s.length === 0 || s.length > 80) return false;
    }
  }

  if (sm.investigations !== undefined) {
    if (!Array.isArray(sm.investigations)) return false;
    for (const iv of sm.investigations) {
      if (!isPlainObject(iv) || !isStrictFiniteNumber(iv.x) || !isStrictFiniteNumber(iv.y)) return false;
      if (iv.source !== undefined && typeof iv.source !== 'string') return false;
      if (iv.count !== undefined && !isStrictNonNegNumber(iv.count)) return false;
      if (iv.ttl !== undefined && !isStrictNonNegNumber(iv.ttl)) return false;
    }
  }

  if (sm.pendingSounds !== undefined) {
    if (!Array.isArray(sm.pendingSounds)) return false;
    for (const ps of sm.pendingSounds) {
      if (!isPlainObject(ps) || !isStrictFiniteNumber(ps.x) || !isStrictFiniteNumber(ps.y)) return false;
    }
  }

  return true;
}

/**
 * v3.0 Schema v5 深层校验 vehicles 段（与 js/vehicles.js validate 100% 对齐）
 */
function isValidVehiclesSection(vh) {
  if (vh === undefined || vh === null) return true;
  if (!isPlainObject(vh) || !isSafeJsonSubtree(vh)) return false;
  if (vh.v !== undefined && (!isStrictNonNegInt(vh.v) || vh.v < 1 || vh.v > 10)) return false;
  if (vh.activeVehicleId !== undefined && vh.activeVehicleId !== null && typeof vh.activeVehicleId !== 'string') return false;
  if (vh.nextVehicleSeq !== undefined && (!isStrictNonNegInt(vh.nextVehicleSeq) || vh.nextVehicleSeq < 1)) return false;

  if (vh.vehicles !== undefined) {
    if (!Array.isArray(vh.vehicles) || vh.vehicles.length > 8) return false;
    const idSet = new Set();
    for (const v of vh.vehicles) {
      if (!isPlainObject(v) || typeof v.id !== 'string' || !v.id || v.id.length > 48 || FORBIDDEN_JSON_KEYS.has(v.id)) return false;
      if (idSet.has(v.id)) return false;
      idSet.add(v.id);
      if (!isStrictNonNegInt(v.gridSize) || v.gridSize < 3 || v.gridSize > 5) return false;
      if (!isStrictFiniteNumber(v.x) || !isStrictFiniteNumber(v.y) || !isStrictFiniteNumber(v.angle)) return false;
      if (v.energy !== undefined && !isStrictNonNegNumber(v.energy)) return false;
      if (v.lightsOn !== undefined && typeof v.lightsOn !== 'boolean') return false;
      if (v.turretsOn !== undefined && typeof v.turretsOn !== 'boolean') return false;
      if (v.gunnerPeerId !== undefined && v.gunnerPeerId !== null && (typeof v.gunnerPeerId !== 'string' || v.gunnerPeerId.length > 48 || FORBIDDEN_JSON_KEYS.has(v.gunnerPeerId))) return false;
      if (v.gunnerName !== undefined && v.gunnerName !== null && (typeof v.gunnerName !== 'string' || v.gunnerName.length > 32)) return false;
      if (v.gunnerAimAngle !== undefined && !isStrictFiniteNumber(v.gunnerAimAngle)) return false;
      if (!isPlainObject(v.parts)) return false;
      for (const [k, cell] of Object.entries(v.parts)) {
        const m = CELL_KEY_RE.exec(k);
        if (!m) return false;
        const gx = Number(m[1]), gy = Number(m[2]);
        if (gx >= v.gridSize || gy >= v.gridSize) return false;
        if (!isPlainObject(cell) || typeof cell.partId !== 'string' || !VALID_VEHICLE_PARTS.has(cell.partId)) return false;
        if (cell.hp !== undefined && !isStrictNonNegNumber(cell.hp)) return false;
        if (cell.roofPartId !== undefined && (typeof cell.roofPartId !== 'string' || !VALID_ROOF_PARTS.has(cell.roofPartId))) return false;
        if (cell.paidFree !== undefined && typeof cell.paidFree !== 'boolean') return false;
        if (cell.roofPaidFree !== undefined && typeof cell.roofPaidFree !== 'boolean') return false;
        if (cell.paidItem !== undefined && (typeof cell.paidItem !== 'string' || !cell.paidItem || cell.paidItem.length > 48 || FORBIDDEN_JSON_KEYS.has(cell.paidItem))) return false;
        if (cell.roofPaidItem !== undefined && (typeof cell.roofPaidItem !== 'string' || !cell.roofPaidItem || cell.roofPaidItem.length > 48 || FORBIDDEN_JSON_KEYS.has(cell.roofPaidItem))) return false;
      }
      if (v.cargo !== undefined) {
        if (!isPlainObject(v.cargo)) return false;
        const cKeys = Object.keys(v.cargo);
        if (cKeys.length > 64) return false;
        for (const ik of cKeys) {
          if (FORBIDDEN_JSON_KEYS.has(ik) || ik.length > 48) return false;
          const q = v.cargo[ik];
          if (!isStrictNonNegInt(q) || q > 999999) return false;
        }
      }
    }
  }

  if (vh.orbitalShip !== undefined && vh.orbitalShip !== null) {
    const os = vh.orbitalShip;
    if (!isPlainObject(os)) return false;
    if (os.unlocked !== undefined && typeof os.unlocked !== 'boolean') return false;
    if (os.hoveringContinent !== undefined && typeof os.hoveringContinent !== 'boolean') return false;
    if (os.starterBundleGranted !== undefined && typeof os.starterBundleGranted !== 'boolean') return false;
    const gridW = os.gridW === undefined ? 5 : os.gridW;
    const gridH = os.gridH === undefined ? 5 : os.gridH;
    if (!isStrictNonNegInt(gridW) || gridW < 5 || gridW > 7 || gridH !== 5) return false;
    for (const nk of ['scaleIndex', 'launchesReceived', 'warps', 'lastDailyTickDay']) {
      if (os[nk] !== undefined && !isStrictNonNegInt(os[nk])) return false;
    }
    for (const fk of ['lanceCd', 'dropPodCd']) {
      if (os[fk] !== undefined && !isStrictNonNegNumber(os[fk])) return false;
    }
    if (os.modules !== undefined) {
      if (!isPlainObject(os.modules)) return false;
      for (const [k, cell] of Object.entries(os.modules)) {
        const m = CELL_KEY_RE.exec(k);
        if (!m) return false;
        const gx = Number(m[1]), gy = Number(m[2]);
        if (gx >= gridW || gy >= gridH) return false;
        if (!isPlainObject(cell) || typeof cell.moduleId !== 'string' || !VALID_ORBITAL_MODULES.has(cell.moduleId)) return false;
        if (cell.hp !== undefined && !isStrictNonNegNumber(cell.hp)) return false;
      }
    }
    if (os.orbitStock !== undefined) {
      if (!isPlainObject(os.orbitStock)) return false;
      for (const [mid, q] of Object.entries(os.orbitStock)) {
        if (!VALID_ORBITAL_MODULES.has(mid) || !isStrictNonNegInt(q) || q > 9999) return false;
      }
    }
    if (os.crewIds !== undefined && !Array.isArray(os.crewIds)) return false;
  }

  if (vh.stats !== undefined && vh.stats !== null) {
    if (!isPlainObject(vh.stats)) return false;
    for (const k of ['vehiclesBuilt', 'totalDrivenSec', 'ramKills', 'ramHits', 'turretKills', 'gunnerShots', 'orbitalStrikes', 'dropPodsSent']) {
      if (vh.stats[k] !== undefined) {
        if (VEHICLE_INT_STAT_KEYS.has(k)) {
          if (!isStrictNonNegInt(vh.stats[k])) return false;
        } else if (!isStrictNonNegNumber(vh.stats[k])) {
          return false;
        }
      }
    }
  }

  return true;
}

function rectsOverlap(ax1, ay1, w1, h1, ax2, ay2, w2, h2) {
  return ax1 < ax2 + w2 && ax1 + w1 > ax2 && ay1 < ay2 + h2 && ay1 + h1 > ay2;
}

/**
 * v3.0/v3.1.1 Schema v5 深层校验 megastructures 段（与 js/megastructures.js validateMegastructuresPayload 100% 对齐）
 */
function isValidMegastructuresSection(ms) {
  if (ms === undefined || ms === null) return true;
  if (!isPlainObject(ms) || !isSafeJsonSubtree(ms)) return false;
  if (ms.version !== undefined && (!isStrictNonNegInt(ms.version) || ms.version < 1 || ms.version > MAX_SCHEMA_VERSION)) return false;
  if (ms.nextSeq !== undefined && (!isStrictNonNegInt(ms.nextSeq) || ms.nextSeq < 1 || ms.nextSeq > 1e7)) return false;
  for (const ck of ['totalLaunches', 'totalShotsFired', 'totalIntercepts', 'totalWrecksSalvaged']) {
    if (ms[ck] !== undefined && (!isStrictNonNegInt(ms[ck]) || ms[ck] > 1e7)) return false;
  }
  if (ms.commissionedHistory !== undefined) {
    if (!isPlainObject(ms.commissionedHistory)) return false;
    for (const [k, v] of Object.entries(ms.commissionedHistory)) {
      if (VALID_MEGASTRUCTURE_KINDS.has(k) && typeof v !== 'boolean') return false;
    }
  }
  const occupiedRects = [];
  const structIds = new Set();
  if (ms.structures !== undefined) {
    if (!Array.isArray(ms.structures) || ms.structures.length > 64) return false;
    for (const m of ms.structures) {
      if (!isPlainObject(m)) return false;
      if (typeof m.id !== 'string' || m.id.length === 0 || m.id.length > 120 || structIds.has(m.id)) return false;
      structIds.add(m.id);
      if (typeof m.kind !== 'string' || !VALID_MEGASTRUCTURE_KINDS.has(m.kind)) return false;
      if (typeof m.anchorTx !== 'number' || !Number.isSafeInteger(m.anchorTx)) return false;
      if (typeof m.anchorTy !== 'number' || !Number.isSafeInteger(m.anchorTy)) return false;
      const [defW, defH] = MEGASTRUCTURE_DEFAULT_DIMS[m.kind] || [3, 3];
      const wVal = m.width !== undefined ? m.width : defW;
      const hVal = m.height !== undefined ? m.height : defH;
      if (!isStrictNonNegInt(wVal) || wVal < 1 || wVal > 9) return false;
      if (!isStrictNonNegInt(hVal) || hVal < 1 || hVal > 9) return false;
      if (!isStrictNonNegInt(m.stage) || m.stage < 1 || m.stage > 3) return false;
      if (m.stageWorkDone !== undefined && (!isStrictNonNegNumber(m.stageWorkDone) || m.stageWorkDone > 1e5)) return false;
      if (m.stageProgress !== undefined && (!isStrictNonNegNumber(m.stageProgress) || m.stageProgress > 1.01)) return false;
      if (typeof m.commissioned !== 'boolean') return false;
      if (m.commissioned === true && m.stage < 3) return false;
      if (!isStrictNonNegNumber(m.hp) || m.hp > 1e7) return false;
      if (!isStrictFiniteNumber(m.maxHp) || m.maxHp <= 0 || m.maxHp > 1e7) return false;
      if (m.charge !== undefined && (!isStrictNonNegNumber(m.charge) || m.charge > 1e5)) return false;
      if (m.shieldCharge !== undefined && (!isStrictNonNegNumber(m.shieldCharge) || m.shieldCharge > 1e6)) return false;
      if (m.launchesCount !== undefined && (!isStrictNonNegInt(m.launchesCount) || m.launchesCount > 1e6)) return false;
      if (m.createdDay !== undefined && (!isStrictNonNegInt(m.createdDay) || m.createdDay < 1 || m.createdDay > 1e7)) return false;
      if (m.commissionedDay !== undefined && m.commissionedDay !== null && (!isStrictNonNegInt(m.commissionedDay) || m.commissionedDay < 1 || m.commissionedDay > 1e7)) return false;
      if (m.rocketPayload !== undefined && m.rocketPayload !== null) {
        if (!isPlainObject(m.rocketPayload)) return false;
        for (const [pk, pv] of Object.entries(m.rocketPayload)) {
          if (typeof pk !== 'string' || pk.length === 0 || !isStrictNonNegInt(pv) || pv > 1e5) return false;
        }
      }
      if (m.hp > 0) {
        for (const r of occupiedRects) {
          if (rectsOverlap(m.anchorTx, m.anchorTy, wVal, hVal, r.ax, r.ay, r.w, r.h)) return false;
        }
        occupiedRects.push({ ax: m.anchorTx, ay: m.anchorTy, w: wVal, h: hVal });
      }
    }
  }
  const wreckIds = new Set();
  if (ms.wrecks !== undefined) {
    if (!Array.isArray(ms.wrecks) || ms.wrecks.length > 64) return false;
    for (const w of ms.wrecks) {
      if (!isPlainObject(w)) return false;
      if (typeof w.id !== 'string' || w.id.length === 0 || w.id.length > 120 || wreckIds.has(w.id) || structIds.has(w.id)) return false;
      wreckIds.add(w.id);
      if (w.name !== undefined && (typeof w.name !== 'string' || w.name.length > 80)) return false;
      if (typeof w.anchorTx !== 'number' || !Number.isSafeInteger(w.anchorTx)) return false;
      if (typeof w.anchorTy !== 'number' || !Number.isSafeInteger(w.anchorTy)) return false;
      if (w.width !== undefined && (!isStrictNonNegInt(w.width) || w.width < 1 || w.width > 9)) return false;
      if (w.height !== undefined && (!isStrictNonNegInt(w.height) || w.height < 1 || w.height > 9)) return false;
      if (!isStrictNonNegInt(w.stagesRemaining) || w.stagesRemaining > 10) return false;
      if (w.burnTimer !== undefined && (!isStrictNonNegNumber(w.burnTimer) || w.burnTimer > 1e5)) return false;
      if (typeof w.salvaged !== 'boolean') return false;
      if (!w.salvaged) {
        const ww = w.width !== undefined ? w.width : 3;
        const wh = w.height !== undefined ? w.height : 3;
        for (const r of occupiedRects) {
          if (rectsOverlap(w.anchorTx, w.anchorTy, ww, wh, r.ax, r.ay, r.w, r.h)) return false;
        }
        occupiedRects.push({ ax: w.anchorTx, ay: w.anchorTy, w: ww, h: wh });
      }
    }
  }
  if (ms.pendingLaunches !== undefined) {
    if (!Array.isArray(ms.pendingLaunches) || ms.pendingLaunches.length > 64) return false;
    const launchIds = new Set();
    for (const pl of ms.pendingLaunches) {
      if (!isPlainObject(pl)) return false;
      if (typeof pl.launchId !== 'string' || pl.launchId.length === 0 || pl.launchId.length > 120 || launchIds.has(pl.launchId)) return false;
      launchIds.add(pl.launchId);
      if (typeof pl.starportId !== 'string' || pl.starportId.length === 0 || pl.starportId.length > 120) return false;
      if (!isPlainObject(pl.payload)) return false;
      for (const [pk, pv] of Object.entries(pl.payload)) {
        if (!VALID_ROCKET_PAYLOAD_KEYS.has(pk) || !isStrictNonNegInt(pv) || pv > 1e5) return false;
      }
      if (!isStrictNonNegNumber(pl.remainingTime) || pl.remainingTime > 600) return false;
      if (pl.duration !== undefined && (!isStrictFiniteNumber(pl.duration) || pl.duration <= 0 || pl.duration > 600)) return false;
      if (typeof pl.delivered !== 'boolean') return false;
    }
  }
  if (ms.deliveredLaunchIds !== undefined) {
    if (!Array.isArray(ms.deliveredLaunchIds) || ms.deliveredLaunchIds.length > 200) return false;
    for (const lid of ms.deliveredLaunchIds) {
      if (typeof lid !== 'string' || lid.length === 0 || lid.length > 120) return false;
    }
  }
  if (ms.orbitalPayloadInbox !== undefined) {
    if (!Array.isArray(ms.orbitalPayloadInbox) || ms.orbitalPayloadInbox.length > 100) return false;
    for (const row of ms.orbitalPayloadInbox) {
      if (!isPlainObject(row) || !isPlainObject(row.payload)) return false;
      for (const pv of Object.values(row.payload)) {
        if (!isStrictNonNegInt(pv) || pv > 1e5) return false;
      }
    }
  }
  return true;
}

/**
 * v3.0 Schema v5 深层校验 orbitalDescent 段（与 js/orbitalDescent.js validateOrbitalDescent 100% 对齐）
 */
function isValidOrbitalDescentSection(od) {
  if (od === undefined || od === null) return true;
  if (!isPlainObject(od) || !isSafeJsonSubtree(od)) return false;
  if (od.schemaVersion !== undefined && (!isStrictNonNegInt(od.schemaVersion) || od.schemaVersion < 1 || od.schemaVersion > 10)) return false;
  if (od.active !== undefined && typeof od.active !== 'boolean') return false;
  if (od.encounterId !== undefined && od.encounterId !== null && typeof od.encounterId !== 'string') return false;
  if (od.phase !== undefined && (typeof od.phase !== 'string' || !VALID_ORBITAL_PHASES.has(od.phase))) return false;
  if (od.outcome !== undefined && od.outcome !== null && od.outcome !== 'victory' && od.outcome !== 'retreat') return false;
  if (od.vanguardDefeated !== undefined && typeof od.vanguardDefeated !== 'boolean') return false;
  if (od.elapsed !== undefined && (!isStrictNonNegNumber(od.elapsed) || od.elapsed > 1e7)) return false;
  if (od.severity !== undefined && (!isStrictNonNegInt(od.severity) || od.severity < 1 || od.severity > 3)) return false;
  if (od.auroraIntensity !== undefined && (!isStrictNonNegNumber(od.auroraIntensity) || od.auroraIntensity > 1)) return false;
  if (od.eclipseAlpha !== undefined && (!isStrictNonNegNumber(od.eclipseAlpha) || od.eclipseAlpha > 1)) return false;
  if (od.skyTint !== undefined && typeof od.skyTint !== 'string') return false;
  if (od._prevAudioMood !== undefined && od._prevAudioMood !== null && typeof od._prevAudioMood !== 'string') return false;
  for (const listKey of ['ships', 'strikes', 'counterBeams', 'dropPods', 'fallingWrecks']) {
    if (od[listKey] !== undefined) {
      if (!Array.isArray(od[listKey])) return false;
      for (const item of od[listKey]) {
        if (!isPlainObject(item)) return false;
      }
    }
  }
  if (od.edictCooldowns !== undefined) {
    if (!isPlainObject(od.edictCooldowns)) return false;
    for (const v of Object.values(od.edictCooldowns)) {
      if (!isStrictNonNegNumber(v) || v > 3600) return false;
    }
  }
  if (od.stats !== undefined) {
    if (!isPlainObject(od.stats)) return false;
    for (const v of Object.values(od.stats)) {
      if (!isStrictNonNegInt(v) || v > 1e7) return false;
    }
  }
  for (const cdKey of ['_nextStrikeCd', '_nextDropPodCd', '_nextRailcannonCd', '_nextAllySupportCd']) {
    if (od[cdKey] !== undefined && !isStrictNonNegNumber(od[cdKey])) return false;
  }
  if (od._nextId !== undefined && (!isStrictNonNegInt(od._nextId) || od._nextId < 1)) return false;
  return true;
}

/**
 * v3.0 Schema v5 深层校验 raidDirector 段（与 js/raidDirector.js validateRaidDirectorPayload 100% 对齐）
 */
function isValidRaidDirectorSection(rd) {
  if (rd === undefined || rd === null) return true;
  if (!isPlainObject(rd) || !isSafeJsonSubtree(rd)) return false;
  if (rd.version !== undefined && rd.version !== null && (!isStrictNonNegInt(rd.version) || rd.version < 1 || rd.version > MAX_SCHEMA_VERSION)) return false;
  if (rd.threatScore !== undefined && rd.threatScore !== null && (!isStrictNonNegNumber(rd.threatScore) || rd.threatScore > 1e6)) return false;
  if (rd.lastRaidDay !== undefined && rd.lastRaidDay !== null && (!isStrictNonNegInt(rd.lastRaidDay) || rd.lastRaidDay < 1 || rd.lastRaidDay > 1e6)) return false;
  if (rd.lastOffworldResolveDay !== undefined && rd.lastOffworldResolveDay !== null && (!isStrictNonNegInt(rd.lastOffworldResolveDay) || rd.lastOffworldResolveDay < 1 || rd.lastOffworldResolveDay > 1e6)) return false;
  if (rd.nextRaidDay !== undefined && rd.nextRaidDay !== null && (!isStrictNonNegInt(rd.nextRaidDay) || rd.nextRaidDay < 1 || rd.nextRaidDay > 1e6)) return false;
  if (rd.totalRaidsTriggered !== undefined && rd.totalRaidsTriggered !== null && (!isStrictNonNegInt(rd.totalRaidsTriggered) || rd.totalRaidsTriggered > 1e6)) return false;
  if (rd.totalRaidsDefeated !== undefined && rd.totalRaidsDefeated !== null && (!isStrictNonNegInt(rd.totalRaidsDefeated) || rd.totalRaidsDefeated > 1e6)) return false;
  if (rd.noiseHeat !== undefined && rd.noiseHeat !== null && (!isStrictNonNegNumber(rd.noiseHeat) || rd.noiseHeat > 200)) return false;
  if (rd.lastRaidTactic !== undefined && rd.lastRaidTactic !== null && (typeof rd.lastRaidTactic !== 'string' || !VALID_RAID_TACTICS.has(rd.lastRaidTactic))) return false;

  if (rd.completedActs !== undefined && rd.completedActs !== null) {
    if (!Array.isArray(rd.completedActs) || rd.completedActs.length > 16) return false;
    for (const a of rd.completedActs) {
      if (typeof a !== 'string' || !VALID_OFFWORLD_ACTS.has(a)) return false;
    }
  }

  if (rd.activeRaid !== undefined && rd.activeRaid !== null) {
    const r = rd.activeRaid;
    if (!isPlainObject(r)) return false;
    if (typeof r.tactic !== 'string' || !VALID_RAID_TACTICS.has(r.tactic)) return false;
    if (r.status !== undefined && r.status !== null && (typeof r.status !== 'string' || !VALID_RAID_STATUSES.has(r.status))) return false;
    if (r.passId !== undefined && r.passId !== null && (typeof r.passId !== 'string' || !VALID_PASS_IDS.has(r.passId))) return false;
    for (const sf of ['id', 'name', 'delegatedPassSiegeTag']) {
      if (!isValidOptionalStr(r[sf])) return false;
    }
    if (r.day !== undefined && r.day !== null && (!isStrictNonNegInt(r.day) || r.day < 1 || r.day > 1e6)) return false;
    if (r.elapsed !== undefined && r.elapsed !== null && (!isStrictNonNegNumber(r.elapsed) || r.elapsed > 36000)) return false;
    if (r.spawnedCount !== undefined && r.spawnedCount !== null && (!isStrictNonNegInt(r.spawnedCount) || r.spawnedCount > 100)) return false;
    if (r.remaining !== undefined && r.remaining !== null && (!isStrictNonNegInt(r.remaining) || r.remaining > 100)) return false;
    if (r.kills !== undefined && r.kills !== null && (!isStrictNonNegInt(r.kills) || r.kills > 999)) return false;
    if (r.artilleryTimer !== undefined && r.artilleryTimer !== null && (!isStrictNonNegNumber(r.artilleryTimer) || r.artilleryTimer > 60)) return false;
    if (r.sapperDigTimer !== undefined && r.sapperDigTimer !== null && (!isStrictNonNegNumber(r.sapperDigTimer) || r.sapperDigTimer > 60)) return false;
    if (r.artilleryIds !== undefined && r.artilleryIds !== null) {
      if (!Array.isArray(r.artilleryIds) || r.artilleryIds.length > 32) return false;
      for (const aid of r.artilleryIds) {
        if (typeof aid === 'string') {
          if (!aid.trim()) return false;
        } else if (!isStrictNonNegInt(aid)) {
          return false;
        }
      }
    }
    if (r.dropPods !== undefined && r.dropPods !== null) {
      if (!Array.isArray(r.dropPods) || r.dropPods.length > 32) return false;
      for (const p of r.dropPods) {
        if (!isPlainObject(p)) return false;
        if (!isValidOptionalStr(p.id)) return false;
        for (const nf of ['x', 'y']) {
          if (p[nf] !== undefined && p[nf] !== null && (!isStrictFiniteNumber(p[nf]) || Math.abs(p[nf]) > 1e6)) return false;
        }
        for (const tf of ['tx', 'ty']) {
          if (p[tf] !== undefined && p[tf] !== null && (typeof p[tf] !== 'number' || !Number.isSafeInteger(p[tf]) || Math.abs(p[tf]) > 1e5)) return false;
        }
        if (p.radius !== undefined && p.radius !== null && (!isStrictFiniteNumber(p.radius) || p.radius < 8 || p.radius > 300)) return false;
        if (p.timer !== undefined && p.timer !== null && (!isStrictNonNegNumber(p.timer) || p.timer > 60)) return false;
        if (p.maxTimer !== undefined && p.maxTimer !== null && (!isStrictFiniteNumber(p.maxTimer) || p.maxTimer < 0.1 || p.maxTimer > 60)) return false;
        if (p.scale !== undefined && p.scale !== null && (!isStrictFiniteNumber(p.scale) || p.scale < 0.5 || p.scale > 10)) return false;
        if (p.landed !== undefined && p.landed !== null && typeof p.landed !== 'boolean') return false;
        if (p.intercepted !== undefined && p.intercepted !== null && typeof p.intercepted !== 'boolean') return false;
        if (p.enemyKinds !== undefined) {
          if (!Array.isArray(p.enemyKinds) || p.enemyKinds.length > 16) return false;
          for (const ek of p.enemyKinds) {
            if (typeof ek !== 'string' || !ek) return false;
          }
        }
      }
    }
  }

  if (rd.activeOffworld !== undefined && rd.activeOffworld !== null) {
    const o = rd.activeOffworld;
    if (!isPlainObject(o)) return false;
    if (typeof o.actId !== 'string' || !VALID_OFFWORLD_ACTS.has(o.actId)) return false;
    if (o.status !== undefined && o.status !== null && (typeof o.status !== 'string' || !VALID_OFFWORLD_STATUSES.has(o.status))) return false;
    if (!isValidOptionalStr(o.tag) || !isValidOptionalStr(o.name)) return false;
    if (o.day !== undefined && o.day !== null && (!isStrictNonNegInt(o.day) || o.day < 1 || o.day > 1e6)) return false;
    if (o.elapsed !== undefined && o.elapsed !== null && (!isStrictNonNegNumber(o.elapsed) || o.elapsed > 36000)) return false;
    if (o.spawnedCount !== undefined && o.spawnedCount !== null && (!isStrictNonNegInt(o.spawnedCount) || o.spawnedCount > 100)) return false;
    if (o.remaining !== undefined && o.remaining !== null && (!isStrictNonNegInt(o.remaining) || o.remaining > 100)) return false;
    if (o.linkedOrbitalDescent !== undefined && o.linkedOrbitalDescent !== null && typeof o.linkedOrbitalDescent !== 'boolean') return false;
    if (o.probeSite !== undefined && o.probeSite !== null) {
      if (!isPlainObject(o.probeSite)) return false;
      for (const tf of ['tx', 'ty']) {
        if (o.probeSite[tf] !== undefined && o.probeSite[tf] !== null && (typeof o.probeSite[tf] !== 'number' || !Number.isSafeInteger(o.probeSite[tf]) || Math.abs(o.probeSite[tf]) > 1e5)) return false;
      }
      for (const nf of ['x', 'y']) {
        if (o.probeSite[nf] !== undefined && o.probeSite[nf] !== null && (!isStrictFiniteNumber(o.probeSite[nf]) || Math.abs(o.probeSite[nf]) > 1e6)) return false;
      }
    }
    if (o.orbitalScout !== undefined && o.orbitalScout !== null) {
      if (!isPlainObject(o.orbitalScout)) return false;
      for (const nf of ['hp', 'shield', 'maxShield']) {
        if (o.orbitalScout[nf] !== undefined && o.orbitalScout[nf] !== null && (!isStrictNonNegNumber(o.orbitalScout[nf]) || o.orbitalScout[nf] > 1e5)) return false;
      }
      if (o.orbitalScout.maxHp !== undefined && o.orbitalScout.maxHp !== null && (!isStrictFiniteNumber(o.orbitalScout.maxHp) || o.orbitalScout.maxHp < 1 || o.orbitalScout.maxHp > 1e5)) return false;
      for (const nf of ['orbitAngle', 'orbitX', 'orbitY']) {
        if (o.orbitalScout[nf] !== undefined && o.orbitalScout[nf] !== null && (!isStrictFiniteNumber(o.orbitalScout[nf]) || Math.abs(o.orbitalScout[nf]) > 1e6)) return false;
      }
      if (o.orbitalScout.scanProgress !== undefined && o.orbitalScout.scanProgress !== null && (!isStrictNonNegNumber(o.orbitalScout.scanProgress) || o.orbitalScout.scanProgress > 100)) return false;
      if (o.orbitalScout.railcannonCharge !== undefined && o.orbitalScout.railcannonCharge !== null && (!isStrictNonNegNumber(o.orbitalScout.railcannonCharge) || o.orbitalScout.railcannonCharge > 60)) return false;
      if (o.orbitalScout.relayDisrupted !== undefined && o.orbitalScout.relayDisrupted !== null && typeof o.orbitalScout.relayDisrupted !== 'boolean') return false;
    }
    if (o.vanguardFlagship !== undefined && o.vanguardFlagship !== null) {
      if (!isPlainObject(o.vanguardFlagship)) return false;
      for (const nf of ['hp', 'shield', 'maxShield']) {
        if (o.vanguardFlagship[nf] !== undefined && o.vanguardFlagship[nf] !== null && (!isStrictNonNegNumber(o.vanguardFlagship[nf]) || o.vanguardFlagship[nf] > 1e6)) return false;
      }
      if (o.vanguardFlagship.maxHp !== undefined && o.vanguardFlagship.maxHp !== null && (!isStrictFiniteNumber(o.vanguardFlagship.maxHp) || o.vanguardFlagship.maxHp < 1 || o.vanguardFlagship.maxHp > 1e6)) return false;
      if (o.vanguardFlagship.railcannonCharge !== undefined && o.vanguardFlagship.railcannonCharge !== null && (!isStrictNonNegNumber(o.vanguardFlagship.railcannonCharge) || o.vanguardFlagship.railcannonCharge > 60)) return false;
      if (o.vanguardFlagship.destroyed !== undefined && o.vanguardFlagship.destroyed !== null && typeof o.vanguardFlagship.destroyed !== 'boolean') return false;
    }
  }

  return true;
}

/**
 * v3.1.1 P1-02 校验可选 starterCrates 段（与 js/entities.js validateStarterCratesPayload 100% 对齐）
 */
function isValidStarterCratesSection(crates) {
  if (crates === undefined || crates === null) return true;
  if (!Array.isArray(crates) || !isSafeJsonSubtree(crates)) return false;
  const seenIds = new Set();
  for (const c of crates) {
    if (!isPlainObject(c)) return false;
    if (typeof c.id !== 'string' || !c.id.trim() || c.id.length > 64 || seenIds.has(c.id)) return false;
    seenIds.add(c.id);
    if (typeof c.tx !== 'number' || !Number.isSafeInteger(c.tx)) return false;
    if (typeof c.ty !== 'number' || !Number.isSafeInteger(c.ty)) return false;
    if (c.x !== undefined && !isStrictFiniteNumber(c.x)) return false;
    if (c.y !== undefined && !isStrictFiniteNumber(c.y)) return false;
    if (c.opened !== undefined && typeof c.opened !== 'boolean') return false;
    if (c.hp !== undefined && !isStrictNonNegNumber(c.hp)) return false;
    if (c.maxHp !== undefined && (!isStrictFiniteNumber(c.maxHp) || c.maxHp < 1)) return false;
    if (c.name !== undefined && typeof c.name !== 'string') return false;
    if (c.glowColor !== undefined && typeof c.glowColor !== 'string') return false;
    if (seenIds.size >= 16) break;
  }
  return true;
}

/**
 * v3.2.0 Schema v5 深层校验 expeditions 肉鸽秘境段（与 js/expeditions.js validateExpedition 100% 对齐）
 */
function isValidExpeditionsSection(exp) {
  if (exp === undefined || exp === null) return true;
  if (!isPlainObject(exp) || !isSafeJsonSubtree(exp)) return false;
  if ('v' in exp && exp.v !== undefined && (!isStrictNonNegInt(exp.v) || exp.v < 1 || exp.v > 5)) return false;
  if ('active' in exp && exp.active !== undefined && typeof exp.active !== 'boolean') return false;
  if ('runId' in exp && exp.runId !== undefined && (typeof exp.runId !== 'string' || exp.runId.length > 64)) return false;
  if ('tier' in exp && exp.tier !== undefined && (!isStrictNonNegInt(exp.tier) || exp.tier < 1 || exp.tier > 10)) return false;
  let maxWaves = 4;
  if ('maxWaves' in exp && exp.maxWaves !== undefined) {
    if (!isStrictNonNegInt(exp.maxWaves) || exp.maxWaves < 1 || exp.maxWaves > 10) return false;
    maxWaves = exp.maxWaves;
  }
  if ('wave' in exp && exp.wave !== undefined && (!isStrictNonNegInt(exp.wave) || exp.wave > maxWaves)) return false;
  if ('phase' in exp && exp.phase !== undefined && (typeof exp.phase !== 'string' || !VALID_EXPEDITION_PHASES.has(exp.phase))) return false;
  if ('elapsed' in exp && exp.elapsed !== undefined && (!isStrictNonNegNumber(exp.elapsed) || exp.elapsed > 86400)) return false;
  if ('blessings' in exp && exp.blessings !== undefined) {
    if (!Array.isArray(exp.blessings) || exp.blessings.length > 32) return false;
    for (const bid of exp.blessings) {
      if (typeof bid !== 'string' || !VALID_RIFT_BLESSINGS.has(bid)) return false;
    }
  }
  if ('pendingChoices' in exp && exp.pendingChoices !== undefined) {
    if (!Array.isArray(exp.pendingChoices) || exp.pendingChoices.length > 6) return false;
    for (const bid of exp.pendingChoices) {
      if (typeof bid !== 'string' || !VALID_RIFT_BLESSINGS.has(bid)) return false;
    }
  }
  if ('origin' in exp && exp.origin !== undefined && exp.origin !== null) {
    if (!isPlainObject(exp.origin) || !isStrictFiniteNumber(exp.origin.x) || !isStrictFiniteNumber(exp.origin.y)) return false;
    if ('layer' in exp.origin && exp.origin.layer !== undefined) {
      if (typeof exp.origin.layer !== 'string' || !VALID_EXPEDITION_ORIGIN_LAYERS.has(exp.origin.layer)) return false;
    }
  }
  if ('arenaCenter' in exp && exp.arenaCenter !== undefined && exp.arenaCenter !== null) {
    if (!isPlainObject(exp.arenaCenter) || !isStrictFiniteNumber(exp.arenaCenter.x) || !isStrictFiniteNumber(exp.arenaCenter.y)) return false;
  }
  for (const [k, maxVal] of [
    ['killsThisRun', 1e9],
    ['riftsCleared', 1e9],
    ['highestTier', 10],
    ['totalRiftKills', 1e9],
    ['totalBlessingsPicked', 1e9],
  ]) {
    if (k in exp && exp[k] !== undefined && (!isStrictNonNegInt(exp[k]) || exp[k] > maxVal)) return false;
  }
  if ('bestClearSec' in exp && exp.bestClearSec !== undefined && exp.bestClearSec !== null) {
    if (!isStrictNonNegNumber(exp.bestClearSec) || exp.bestClearSec > 86400) return false;
  }
  if ('settledRunIds' in exp && exp.settledRunIds !== undefined) {
    if (!Array.isArray(exp.settledRunIds) || exp.settledRunIds.length > 64) return false;
    for (const s of exp.settledRunIds) {
      if (typeof s !== 'string' || s.length === 0 || s.length > 64) return false;
    }
  }
  return true;
}

function isStrictPosInt(v) {
  return typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
}

function isValidFarmRow(r) {
  return (typeof r === 'number' && Number.isSafeInteger(r)) || (typeof r === 'string' && r.length > 0 && r.length <= 80);
}

function isValidFarmPlot(p) {
  if (
    !isPlainObject(p) ||
    p.tilled !== true ||
    !isValidFarmRow(p.rowId) ||
    !isStrictPosInt(p.cycleId) ||
    !isStrictNonNegNumber(p.moisture) ||
    p.moisture > 1 ||
    p.watered !== (p.moisture >= FARM_WET_THRESHOLD) ||
    typeof p.draining !== 'boolean' ||
    typeof p.soilQuality !== 'string' ||
    !VALID_FARM_GRADES.has(p.soilQuality) ||
    (p.fertType !== undefined && (typeof p.fertType !== 'string' || !VALID_FARM_FERT_TYPES.has(p.fertType))) ||
    (p.fertilized !== undefined && p.fertilized !== Boolean(p.fertType)) ||
    (p.indoors !== undefined && typeof p.indoors !== 'boolean') ||
    (p.allSeason !== undefined && typeof p.allSeason !== 'boolean') ||
    (p.plotRemainder !== undefined && (!isStrictNonNegNumber(p.plotRemainder) || p.plotRemainder >= FARM_STEP)) ||
    (p.overheadMountain !== undefined && typeof p.overheadMountain !== 'boolean') ||
    (p.spiritInfused !== undefined && typeof p.spiritInfused !== 'boolean') ||
    (p.x !== undefined && (typeof p.x !== 'number' || !Number.isSafeInteger(p.x))) ||
    (p.y !== undefined && (typeof p.y !== 'number' || !Number.isSafeInteger(p.y)))
  ) {
    return false;
  }
  const c = p.crop;
  if (c === null) return true;
  if (!isPlainObject(c) || typeof c.id !== 'string' || !Object.prototype.hasOwnProperty.call(FARM_CROP_GROW_TIME, c.id)) {
    return false;
  }
  const expectedMax = FARM_CROP_GROW_TIME[c.id];
  if (
    c.cycleId !== p.cycleId ||
    c.maxGrowth !== expectedMax ||
    !isStrictNonNegNumber(c.growth) ||
    c.growth > c.maxGrowth ||
    (c.regrowing !== undefined && !(c.regrowing === true && FARM_REGROW_CROPS.has(c.id) && c.growth < c.maxGrowth)) ||
    !isStrictNonNegNumber(c.excessWet) ||
    !isStrictNonNegNumber(c.dryStress) ||
    typeof c.quality !== 'string' ||
    !VALID_FARM_GRADES.has(c.quality)
  ) {
    return false;
  }
  const expectedStage = c.growth >= c.maxGrowth
    ? 'ripe'
    : (c.id !== 'lingzhi' ? 'growing' : (c.growth >= FARM_LINGZHI_ESTABLISH ? 'drying' : 'establishing'));
  if (c.stage !== expectedStage) return false;
  return c.excessWet === 0 || (c.id === 'lingzhi' && c.growth >= FARM_LINGZHI_ESTABLISH);
}

/**
 * v3.7.0 Schema v5 深层校验 farming 灵泉耕作段（与 js/farming.js validateFarmState 100% 对齐）
 */
function isValidFarmingSection(farm) {
  if (farm === undefined || farm === null) return true;
  if (!isPlainObject(farm) || !isSafeJsonSubtree(farm)) return false;
  if (
    farm.version !== 1 ||
    !isPlainObject(farm.plots) ||
    !isStrictNonNegNumber(farm.accumulator) ||
    farm.accumulator >= FARM_STEP ||
    !isStrictNonNegInt(farm.ticks) ||
    (farm.sprinklerElapsed !== undefined && (!isStrictNonNegNumber(farm.sprinklerElapsed) || farm.sprinklerElapsed >= FARM_SPRINKLER_INTERVAL_SEC)) ||
    typeof farm.tutorialPlanted !== 'boolean'
  ) {
    return false;
  }
  const { sluiceTarget, drainedRows, pendingSwitch: timer, weather } = farm;
  if (
    (sluiceTarget !== null && !isValidFarmRow(sluiceTarget)) ||
    !Array.isArray(drainedRows) ||
    !drainedRows.every(isValidFarmRow) ||
    drainedRows.includes(sluiceTarget) ||
    typeof farm.autoDrain !== 'boolean' ||
    typeof farm.timerUnlocked !== 'boolean' ||
    (timer !== null && (
      !farm.timerUnlocked ||
      !isPlainObject(timer) ||
      !isStrictPosInt(timer.ticks) ||
      typeof timer.drain !== 'boolean' ||
      (timer.rowId === null ? timer.drain : !isValidFarmRow(timer.rowId))
    ))
  ) {
    return false;
  }
  if (
    !isPlainObject(weather) ||
    typeof weather.id !== 'string' ||
    !weather.id.length ||
    (weather.rain != null && (!isStrictNonNegNumber(weather.rain) || weather.rain > 1)) ||
    !Object.values(weather).every(v => typeof v === 'string' || typeof v === 'boolean' || isStrictFiniteNumber(v)) ||
    (farm.weatherTimer !== null && !isStrictNonNegNumber(farm.weatherTimer))
  ) {
    return false;
  }
  for (const [key, p] of Object.entries(farm.plots)) {
    if (!key || key.length > 120 || FARM_OBJECT_PROTO_KEYS.has(key) || !isValidFarmPlot(p)) {
      return false;
    }
  }
  return true;
}

function isValidEcoId(v) {
  return typeof v === 'string' && v.length > 0 && v.length <= 160;
}

function isValidEcoDay(n) {
  return isStrictPosInt(n) && n <= 1000000;
}

function isValidEcoItem(v) {
  return isValidEcoId(v) && VALID_NON_CURRENCY_ITEMS.has(v);
}

function isValidEcoGrade(v) {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(FARM_ECO_PREMIUM, v);
}

function isValidEcoBatch(b) {
  if (
    !isPlainObject(b) ||
    !isValidEcoItem(b.itemId) ||
    !isStrictPosInt(b.quantity) ||
    !isValidEcoId(b.batchId) ||
    !isValidEcoGrade(b.quality) ||
    typeof b.source !== 'string' ||
    !VALID_FARM_ECO_SOURCES.has(b.source)
  ) {
    return false;
  }
  if (b.source === 'farm' && !Object.prototype.hasOwnProperty.call(FARM_CROP_GROW_TIME, b.itemId)) return false;
  if (b.source === 'crafted' && !VALID_RECIPE_OUTPUT_ITEMS.has(b.itemId)) return false;
  return b.source === 'legacy'
    ? (b.harvestedDay === 0 && b.quality === 'normal')
    : isValidEcoDay(b.harvestedDay);
}

function isValidEcoSelection(line) {
  return (
    isPlainObject(line) &&
    isValidEcoItem(line.itemId) &&
    isStrictPosInt(line.quantity) &&
    (line.quality == null || isValidEcoGrade(line.quality)) &&
    (line.batchId == null || isValidEcoId(line.batchId))
  );
}

function isValidEcoOffer(o, day) {
  if (!isPlainObject(o) || !isValidEcoId(o.key) || !Object.prototype.hasOwnProperty.call(FARM_ECO_ORDERS, o.key)) {
    return false;
  }
  const spec = FARM_ECO_ORDERS[o.key];
  if (
    o.day !== day ||
    o.id !== 'qingyun:' + day + ':' + o.key ||
    o.itemId !== spec.itemId ||
    o.quantity !== spec.quantity ||
    o.payout !== spec.payout ||
    o.title !== spec.title ||
    o.source !== (spec.recipeId ? 'crafted' : 'farm') ||
    o.recipeId !== spec.recipeId ||
    o.minQuality !== (spec.minQuality ?? 'normal') ||
    !isStrictNonNegInt(o.seedCost) ||
    !isStrictNonNegInt(o.otherCost) ||
    o.netProfit !== o.payout - o.seedCost - o.otherCost ||
    !isStrictNonNegInt(o.retainedFood) ||
    typeof o.status !== 'string' ||
    !VALID_FARM_ECO_OFFER_STATUSES.has(o.status) ||
    typeof o.tutorial !== 'boolean' ||
    (o.tutorial && (o.day !== 1 || o.key !== 'cook'))
  ) {
    return false;
  }
  if (o.deadline === null) {
    return o.tutorial && o.deadlineDay === null && o.deadlineHour === null;
  }
  return (
    isStrictFiniteNumber(o.deadline) &&
    isValidEcoDay(o.deadlineDay) &&
    o.deadlineDay === Math.floor(o.deadline / 24) + 1 &&
    o.deadlineHour === o.deadline % 24 &&
    (o.tutorial ? o.deadline >= 18 : o.deadline === (day - 1) * 24 + 18)
  );
}

function isValidEcoShipment(s, day) {
  if (!day) return s === null;
  if (!isPlainObject(s) || s.day !== day || !Array.isArray(s.items)) return false;
  let base = 0;
  let bonus = 0;
  for (const line of s.items) {
    if (
      !isValidEcoSelection(line) ||
      !isValidEcoGrade(line.quality) ||
      !isStrictPosInt(line.unitPrice) ||
      line.baseCredits !== line.unitPrice * line.quantity ||
      line.total !== Math.floor((line.baseCredits * FARM_ECO_PREMIUM[line.quality] + 50) / 100) ||
      line.qualityBonus !== line.total - line.baseCredits
    ) {
      return false;
    }
    base += line.baseCredits;
    bonus += line.qualityBonus;
  }
  return isStrictNonNegInt(s.total) && s.baseCredits === base && s.qualityBonus === bonus && s.total === base + bonus;
}

/**
 * v3.4.0 Schema v5 深层校验 farmEconomy 青云农产商贸段（与 js/farmEconomy.js validateEconomyState 100% 对齐）
 */
function isValidFarmEconomySection(eco) {
  if (eco === undefined || eco === null) return true;
  if (!isPlainObject(eco) || !isSafeJsonSubtree(eco)) return false;
  if (
    eco.version !== 1 ||
    !isStrictPosInt(eco.nextBatch) ||
    !Array.isArray(eco.ledger) ||
    !Array.isArray(eco.offers) ||
    !Array.isArray(eco.shippingBin)
  ) {
    return false;
  }
  const ids = new Set();
  const totals = new Map();
  for (const b of eco.ledger) {
    if (!isValidEcoBatch(b) || ids.has(b.batchId)) return false;
    ids.add(b.batchId);
    const n = (totals.get(b.itemId) ?? 0) + b.quantity;
    if (!isStrictPosInt(n)) return false;
    totals.set(b.itemId, n);
  }
  const { offers, offerDay, acceptedId, lastShippingDay } = eco;
  if (
    !(offerDay === 0 || isValidEcoDay(offerDay)) ||
    offers.length !== (offerDay ? 2 : 0) ||
    !offers.every(o => isValidEcoOffer(o, offerDay)) ||
    new Set(offers.map(o => o.id)).size !== offers.length ||
    (acceptedId !== null && !offers.some(o => o.id === acceptedId)) ||
    offers.some(o => (
      acceptedId === null
        ? (o.status !== 'open' && o.status !== 'expired')
        : (o.id === acceptedId
          ? (o.status !== 'accepted' && o.status !== 'settled' && o.status !== 'expired')
          : o.status !== 'declined')
    ))
  ) {
    return false;
  }
  if (
    !(lastShippingDay === 0 || isValidEcoDay(lastShippingDay)) ||
    !eco.shippingBin.every(isValidEcoSelection) ||
    !isValidEcoShipment(eco.lastShipment, lastShippingDay)
  ) {
    return false;
  }
  return true;
}

/**
 * v3.4.0 Schema v5 深层校验 colony 宗门划区/工种优先级/心境征召段（与 js/colonyZones.js validateColonyState 100% 对齐）
 */
function isValidColonySection(raw) {
  if (raw === undefined || raw === null) return true;
  if (!isPlainObject(raw) || !isSafeJsonSubtree(raw)) return false;

  let src = raw;
  if (raw.colony !== undefined) {
    if (!isPlainObject(raw.colony)) return false;
    src = raw.colony;
  }

  if (src.v !== undefined && (!isStrictPosInt(src.v) || src.v > 5)) return false;
  if (src.nextZoneSeq !== undefined && (!isStrictPosInt(src.nextZoneSeq) || src.nextZoneSeq > 1e7)) return false;

  if (src.zones !== undefined) {
    if (!Array.isArray(src.zones) || src.zones.length > 64) return false;
    const seenZoneIds = new Set();
    let totalTiles = 0;
    for (const z of src.zones) {
      if (!isPlainObject(z)) return false;
      if (typeof z.id !== 'string' || !z.id.trim() || z.id.length > 64 || seenZoneIds.has(z.id)) return false;
      seenZoneIds.add(z.id);
      if (typeof z.kind !== 'string' || !VALID_COLONY_ZONE_KINDS.has(z.kind)) return false;
      if (z.name !== undefined && (typeof z.name !== 'string' || z.name.length > 64)) return false;
      if (z.createdDay !== undefined && (!isStrictPosInt(z.createdDay) || z.createdDay > 1e6)) return false;
      if (!Array.isArray(z.tiles) || z.tiles.length > 1024) return false;
      const localSeen = new Set();
      for (const tk of z.tiles) {
        if (typeof tk !== 'string') return false;
        const m = COLONY_TILE_KEY_RE.exec(tk);
        if (!m) return false;
        const tx = Number(m[1]);
        const ty = Number(m[2]);
        if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty) || Math.abs(tx) > 100000 || Math.abs(ty) > 100000) {
          return false;
        }
        localSeen.add(`${tx},${ty}`);
      }
      totalTiles += localSeen.size;
      if (totalTiles > 4096) return false;
      if (z.kind === 'growing') {
        if (z.cropId !== undefined && (typeof z.cropId !== 'string' || !Object.prototype.hasOwnProperty.call(FARM_CROP_GROW_TIME, z.cropId))) {
          return false;
        }
      } else if (z.kind === 'stockpile') {
        if (z.allowedCategories !== undefined) {
          if (!Array.isArray(z.allowedCategories) || z.allowedCategories.length > VALID_COLONY_ITEM_CATEGORIES.size) {
            return false;
          }
          for (const c of z.allowedCategories) {
            if (typeof c !== 'string' || !VALID_COLONY_ITEM_CATEGORIES.has(c)) return false;
          }
        }
      }
    }
  }

  if (src.disciples !== undefined) {
    if (!isPlainObject(src.disciples)) return false;
    const dKeys = Object.keys(src.disciples);
    if (dKeys.length > 128) return false;
    for (const did of dKeys) {
      if (!did || did.length > 64 || FORBIDDEN_JSON_KEYS.has(did)) return false;
      const entry = src.disciples[did];
      if (!isPlainObject(entry)) return false;

      if (entry.workPriorities !== undefined && entry.workPriorities !== null) {
        if (!isPlainObject(entry.workPriorities)) return false;
        for (const [jk, lv] of Object.entries(entry.workPriorities)) {
          if (!VALID_COLONY_WORK_JOBS.has(jk) || !isStrictNonNegInt(lv) || lv > 4) return false;
        }
      }

      if (entry.needs !== undefined && entry.needs !== null) {
        if (!isPlainObject(entry.needs)) return false;
        for (const nk of COLONY_NEED_KEYS) {
          if (entry.needs[nk] !== undefined) {
            const nv = entry.needs[nk];
            if (!isStrictFiniteNumber(nv) || nv < 0 || nv > 100) return false;
          }
        }
      }

      if (entry.mood !== undefined && (!isStrictFiniteNumber(entry.mood) || entry.mood < 0 || entry.mood > 100)) return false;
      if (entry.drafted !== undefined && typeof entry.drafted !== 'boolean') return false;

      if (entry.draftOrder !== undefined && entry.draftOrder !== null) {
        const ord = entry.draftOrder;
        if (!isPlainObject(ord) || typeof ord.type !== 'string' || !COLONY_DRAFT_ORDER_TYPES.has(ord.type)) return false;
        if (!isStrictFiniteNumber(ord.x) || !isStrictFiniteNumber(ord.y)) return false;
        if (ord.type === 'attack' && ord.targetId !== undefined && ord.targetId !== null) {
          if (typeof ord.targetId !== 'string' && !isStrictNonNegInt(ord.targetId)) return false;
        }
      }

      if (entry.inspiration !== undefined && entry.inspiration !== null) {
        const ins = entry.inspiration;
        if (
          !isPlainObject(ins) ||
          typeof ins.active !== 'boolean' ||
          typeof ins.id !== 'string' ||
          !VALID_COLONY_INSPIRATIONS.has(ins.id) ||
          !isStrictFiniteNumber(ins.timer) ||
          ins.timer < 0 ||
          ins.timer > 600
        ) {
          return false;
        }
      }

      if (entry.mentalState !== undefined && entry.mentalState !== null) {
        const ms = entry.mentalState;
        if (
          !isPlainObject(ms) ||
          typeof ms.active !== 'boolean' ||
          typeof ms.id !== 'string' ||
          !VALID_COLONY_MENTAL_STATES.has(ms.id) ||
          !isStrictFiniteNumber(ms.timer) ||
          ms.timer < 0 ||
          ms.timer > 300
        ) {
          return false;
        }
      }

      for (const cdKey of ['inspirationCd', 'mentalBreakCd', 'catharsisTimer']) {
        if (entry[cdKey] !== undefined && (!isStrictFiniteNumber(entry[cdKey]) || entry[cdKey] < 0 || entry[cdKey] > 3600)) {
          return false;
        }
      }

      if (entry.thoughts !== undefined) {
        if (!Array.isArray(entry.thoughts) || entry.thoughts.length > 24) return false;
        for (const th of entry.thoughts) {
          if (!isPlainObject(th) || typeof th.label !== 'string' || !isStrictFiniteNumber(th.delta)) return false;
        }
      }
    }
  }

  return true;
}

function isValidModifiedTiles(mt) {
  if (Array.isArray(mt)) {
    for (let i = 0; i < mt.length; i++) {
      const row = mt[i];
      if (
        !Array.isArray(row) ||
        row.length < 3 ||
        !Number.isSafeInteger(row[0]) ||
        !Number.isSafeInteger(row[1]) ||
        !isValidModifiedTilePatch(row[2])
      ) {
        return false;
      }
    }
    return true;
  }
  if (isPlainObject(mt)) {
    for (const [key, val] of Object.entries(mt)) {
      if (!isValidModifiedTileCoordKey(key)) return false;
      if (!isValidModifiedTilePatch(val)) return false;
    }
    return true;
  }
  return false;
}

function isValidWorldShape(w) {
  if (!isPlainObject(w)) return false;

  // 1. 只要存在 tiles 字段（即使与 isInfinite / chunks 共存），一律必须为非空数组（严拒 tiles: []）
  if ('tiles' in w && w.tiles !== undefined) {
    if (!Array.isArray(w.tiles) || w.tiles.length === 0) {
      return false;
    }
  }
  // 2. 只要存在 modifiedTiles 字段，严拒 null 并逐项校验 [int x, int y, plainObject patch] 或 { k: plainObject }
  if ('modifiedTiles' in w && w.modifiedTiles !== undefined) {
    if (!isValidModifiedTiles(w.modifiedTiles)) {
      return false;
    }
  }
  // 3. 只要存在 chunks 字段，必须为纯字典对象
  if ('chunks' in w && w.chunks !== undefined && !isPlainObject(w.chunks)) {
    return false;
  }

  return Boolean(
    isPlainObject(w.chunks) ||
    (Array.isArray(w.tiles) && w.tiles.length > 0) ||
    (w.isInfinite === true && (
      Array.isArray(w.modifiedTiles) ||
      isPlainObject(w.modifiedTiles) ||
      (typeof w.seed === 'number' && Number.isFinite(w.seed))
    ))
  );
}

/**
 * 严格校验《灵枢纪元》存档对象完整性（与浏览器端 _validateAndSanitizeSaveData 及 server.py 100% 对齐）：
 * - 严拒空对象 {}、非法 worlds.surface（拒 [] / {} / 空 tiles / 畸形 modifiedTiles / 非对象 chunks）
 * - 严拒畸形集合（disciples/beasts/enemies/settlements/unlockedTechs 等）
 * - 严拒非纯对象 inv / player.inv / player.inventory，确保畸形主档绝不通过校验、绝不覆盖有效 .bak
 */
const EXT_NAMESPACE_RE = /^[a-z0-9_]+(?:\.[a-z0-9_]+)*$/;

function isValidExtSection(raw) {
  if (raw === undefined || raw === null) return true;
  if (!isPlainObject(raw)) return false;
  const nsKeys = Object.getOwnPropertyNames(raw);
  if (nsKeys.length > 64) return false;
  const walk = (node, depth) => {
    if (depth > 12) return false;
    if (node === null || typeof node === 'boolean' || typeof node === 'string') return true;
    if (typeof node === 'number') return Number.isFinite(node);
    if (Array.isArray(node)) return node.every((el) => walk(el, depth + 1));
    if (isPlainObject(node)) {
      for (const k of Object.getOwnPropertyNames(node)) {
        if (FORBIDDEN_JSON_KEYS.has(k) || !walk(node[k], depth + 1)) return false;
      }
      return true;
    }
    return false;
  };
  for (const ns of nsKeys) {
    if (ns.length < 1 || ns.length > 48 || FORBIDDEN_JSON_KEYS.has(ns) || !EXT_NAMESPACE_RE.test(ns)) return false;
    if (ns.split('.').some((part) => FORBIDDEN_JSON_KEYS.has(part))) return false;
    if (!walk(raw[ns], 1)) return false;
  }
  try {
    if (Buffer.byteLength(JSON.stringify(raw), 'utf8') > 512 * 1024) return false;
  } catch (_) {
    return false;
  }
  return true;
}

function isValidLingShuSave(obj) {
  if (!isPlainObject(obj)) return false;

  // P0-01 拒绝不受支持的高版本或非法 schemaVersion（仅允许 1..5 整数）
  if (obj.schemaVersion !== undefined && obj.schemaVersion !== null) {
    if (typeof obj.schemaVersion !== 'number' || !Number.isInteger(obj.schemaVersion) || obj.schemaVersion < 1 || obj.schemaVersion > MAX_SCHEMA_VERSION) {
      return false;
    }
  }
  if (obj.meta !== undefined && obj.meta !== null) {
    if (!isPlainObject(obj.meta)) return false;
    if (obj.meta.schemaVersion !== undefined && obj.meta.schemaVersion !== null) {
      if (typeof obj.meta.schemaVersion !== 'number' || !Number.isInteger(obj.meta.schemaVersion) || obj.meta.schemaVersion < 1 || obj.meta.schemaVersion > MAX_SCHEMA_VERSION) {
        return false;
      }
    }
    // P0-02 & P1-01：只要存在 meta.savedAt（含空字符串 ""）即必须严格合法（严禁绕道回退 savedAtMs）
    if (obj.meta.savedAt !== undefined && obj.meta.savedAt !== null) {
      if (parseValidTimestampMs(obj.meta.savedAt) === null) return false;
    }
    // P0-02 / P1-05：savedAtMs 严禁小数与越界；saveRev 严禁小数、负数及 >= MAX_SAFE_INT
    if (obj.meta.savedAtMs !== undefined && obj.meta.savedAtMs !== null) {
      if (!isValidSavedAtMs(obj.meta.savedAtMs)) return false;
    }
    if (obj.meta.saveRev !== undefined && obj.meta.saveRev !== null) {
      if (!isValidSaveRev(obj.meta.saveRev)) return false;
    }
  }
  if (obj.savedAtMs !== undefined && obj.savedAtMs !== null) {
    if (!isValidSavedAtMs(obj.savedAtMs)) return false;
  }

  if (!isPlainObject(obj.player)) return false;
  if (!isPlainObject(obj.worlds)) return false;
  if (!isValidWorldShape(obj.worlds.surface)) return false;
  if (obj.worlds.cavern !== undefined && obj.worlds.cavern !== null) {
    if (!isValidWorldShape(obj.worlds.cavern)) return false;
  }

  for (const field of SAVE_ARRAY_FIELDS) {
    if (obj[field] !== undefined && !Array.isArray(obj[field])) {
      return false;
    }
  }

  if (obj.enemies !== undefined && obj.enemies !== null) {
    if (!isPlainObject(obj.enemies)) return false;
    if (obj.enemies.surface !== undefined && !Array.isArray(obj.enemies.surface)) return false;
    if (obj.enemies.cavern !== undefined && !Array.isArray(obj.enemies.cavern)) return false;
  }

  if (obj.inv !== undefined && !isPlainObject(obj.inv)) return false;
  if (obj.player.inv !== undefined && !isPlainObject(obj.player.inv)) return false;
  if (obj.player.inventory !== undefined && !isPlainObject(obj.player.inventory)) return false;
  if (obj.stats !== undefined && obj.stats !== null && !isPlainObject(obj.stats)) return false;
  if (!isValidEcologySection(obj.ecology)) return false;
  if (!isValidPassSiegeSection(obj.passSiege)) return false;
  if (!isValidTraditionsSection(obj.traditions)) return false;
  if (!isValidTraditionsSection(obj.sectTraditions)) return false;
  if (!isValidAnatomySection(obj.anatomy)) return false;
  if (!isValidScavengeModSection(obj.scavengeMod)) return false;
  if (!isValidVehiclesSection(obj.vehicles)) return false;
  if (!isValidMegastructuresSection(obj.megastructures)) return false;
  if (!isValidOrbitalDescentSection(obj.orbitalDescent)) return false;
  if (!isValidRaidDirectorSection(obj.raidDirector)) return false;
  if (!isValidStarterCratesSection(obj.starterCrates)) return false;
  if (!isValidExpeditionsSection(obj.expeditions)) return false;
  if (!isValidFarmingSection(obj.farming)) return false;
  if (!isValidFarmEconomySection(obj.farmEconomy)) return false;
function isValidSandboxFusionSection(raw) {
  if (raw === undefined || raw === null) return true;
  if (!isPlainObject(raw)) return false;
  if (raw.version !== 1) return false;
  if (!isPlainObject(raw.toolTiers) || !isPlainObject(raw.toolRunes)) return false;
  for (const tid of ['tool_hoe', 'tool_pick', 'tool_axe']) {
    const tv = raw.toolTiers[tid];
    if (!Number.isSafeInteger(tv) || tv < 1 || tv > 3) return false;
    const rv = raw.toolRunes[tid];
    if (rv !== null && !['fortune', 'efficiency', 'mending'].includes(rv)) return false;
  }
  if (!isPlainObject(raw.stockpilePriorities)) return false;
  for (const [zid, pr] of Object.entries(raw.stockpilePriorities)) {
    if (typeof zid !== 'string' || !zid.length || zid.length > 64 || !Number.isSafeInteger(pr) || pr < 1 || pr > 4) return false;
  }
  if (!Array.isArray(raw.bills) || raw.bills.length > 24) return false;
  for (const b of raw.bills) {
    if (!isPlainObject(b) || typeof b.id !== 'string' || typeof b.recipeId !== 'string') return false;
    if (b.mode !== 'until' && b.mode !== 'count') return false;
    if (!Number.isSafeInteger(b.target) || b.target < 1 || b.target > 9999) return false;
    if (!Number.isSafeInteger(b.remaining) || b.remaining < 0 || b.remaining > 9999) return false;
    if (typeof b.enabled !== 'boolean') return false;
  }
  if (!isPlainObject(raw.bundles)) return false;
  for (const [bid, arr] of Object.entries(raw.bundles)) {
    if (!['pastoral', 'river', 'artisan', 'alchemy', 'tech', 'combat'].includes(bid)) return false;
    if (!Array.isArray(arr) || arr.length > 8 || !arr.every(s => typeof s === 'string' && s.length > 0 && s.length <= 64)) return false;
  }
  if (!Array.isArray(raw.fusedRelics) || raw.fusedRelics.length > 8) return false;
  if (!raw.fusedRelics.every(id => ['azure_gale_pendant', 'pure_bagua_seal', 'myriad_armillary'].includes(id))) return false;
  for (const [k, lim] of [['discoveredPotFormulas', 64], ['prototypedRecipes', 256], ['prototypedBuildings', 256]]) {
    const arr = raw[k];
    if (!Array.isArray(arr) || arr.length > lim || !arr.every(s => typeof s === 'string' && s.length > 0 && s.length <= 80)) return false;
  }
  if (!isPlainObject(raw.freshness)) return false;
  const validPerish = new Set(['meat', 'fish', 'rice', 'peach_fruit', 'spirit_meal', 'star_cake', 'cyber_noodles']);
  for (const [fk, fv] of Object.entries(raw.freshness)) {
    if (!validPerish.has(fk) || typeof fv !== 'number' || !Number.isFinite(fv) || fv < 0 || fv > 100) return false;
  }
  if (!Number.isSafeInteger(raw.lastFreshnessDay) || raw.lastFreshnessDay < 1 || raw.lastFreshnessDay > 1000000) return false;
  if (typeof raw.waystoneCd !== 'number' || !Number.isFinite(raw.waystoneCd) || raw.waystoneCd < 0 || raw.waystoneCd > 600) return false;
  return true;
}

  if (!isValidColonySection(obj.colony)) return false;
  if (!isValidSandboxFusionSection(obj.sandboxFusion)) return false;
  if (!isValidExtSection(obj.ext)) return false;

  return true;
}

/**
 * 校验存档 JSON 文本结构合法性（必须解析为通过 isValidLingShuSave 的完整存档）
 */
function parseValidSaveText(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;
  try {
    const parsed = JSON.parse(rawText);
    return isValidLingShuSave(parsed) ? parsed : null;
  } catch (_) {
    return null;
  }
}

/**
 * 同步刷盘 + 原子替换写入（最大程度防止蓝屏/断电导致半截坏档）
 */
function atomicWriteTextFile(targetPath, textContent) {
  const dir = path.dirname(targetPath);
  const base = path.basename(targetPath);
  const tmpPath = path.join(dir, `.${base}.${process.pid}.${Date.now()}.tmp`);
  const buf = Buffer.from(textContent, 'utf8');

  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o644);
    fs.writeSync(fd, buf, 0, buf.length, 0);
    try {
      fs.fsyncSync(fd);
    } catch (_) {
      // 某些虚拟文件系统不支持 fsync，忽略即可
    }
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch (_) {}
    }
  }

  try {
    fs.renameSync(tmpPath, targetPath);
  } catch (renameErr) {
    // Windows 杀毒软件短暂锁文件导致 EPERM/EBUSY 时安全回退覆盖写入并清理临时文件
    fs.writeFileSync(targetPath, buf);
    try {
      fs.unlinkSync(tmpPath);
    } catch (_) {}
  }
}

/**
 * 统一规范 Steam Cloud 存档文件名：lingshu_<slot>.json
 * 兼容传入 "autosave"、"autosave.json" 或 "lingshu_autosave.json"
 */
function normalizeCloudSaveFilename(slotOrFilename) {
  const base = path.basename(String(slotOrFilename || 'autosave')).trim();
  const withoutExt = base.toLowerCase().endsWith('.json') ? base.slice(0, -5) : base;
  const withoutPrefix = withoutExt.toLowerCase().startsWith('lingshu_')
    ? withoutExt.slice('lingshu_'.length)
    : withoutExt;
  const slot = sanitizeSlot(withoutPrefix);
  return {
    slot,
    canonical: `lingshu_${slot}.json`,
    legacy: `${slot}.json`,
  };
}

/**
 * 规范化 JSON 键序用于同戳幂等/异体冲突精确判定
 */
function canonicalizeJsonValue(val) {
  if (Array.isArray(val)) return val.map(canonicalizeJsonValue);
  if (isPlainObject(val)) {
    const sorted = {};
    for (const k of Object.keys(val).sort()) {
      if (val[k] !== undefined) sorted[k] = canonicalizeJsonValue(val[k]);
    }
    return sorted;
  }
  return val;
}

function areSavesCanonicallyEqual(aObj, bObj) {
  try {
    return JSON.stringify(canonicalizeJsonValue(aObj)) === JSON.stringify(canonicalizeJsonValue(bObj));
  } catch (_) {
    return false;
  }
}

const STRICT_ISO_SAVED_AT_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:[Zz]|([+-])(\d{2}):?(\d{2}))?)?$/;

/**
 * 解析合法毫秒时间戳（v3.1.2 P1-01：meta.savedAt 必须为真实公历日期的 ISO-8601 字符串，
 * 严拒纯数字 1/10000000000/1700000000000、纯数字串及 JS 静默滚月假日期如 2026-02-30T00:00:00Z，
 * 且严格限制在 (0, Date.UTC(9999,0,1)] 区间内）
 */
function parseValidTimestampMs(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const m = STRICT_ISO_SAVED_AT_RE.exec(trimmed);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const hasTime = m[4] !== undefined;
  const hour = hasTime ? Number(m[4]) : 0;
  const minute = hasTime ? Number(m[5]) : 0;
  const second = m[6] !== undefined ? Number(m[6]) : 0;
  const msFrac = m[7] !== undefined ? Number(m[7].slice(0, 3).padEnd(3, '0')) : 0;
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  // 回校验真实公历年月日（彻底拒绝 2026-02-30 / 2026-02-29 / 2026-04-31 等假公历日期）
  const calCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calCheck.getUTCFullYear() !== year ||
    calCheck.getUTCMonth() !== month - 1 ||
    calCheck.getUTCDate() !== day
  ) {
    return null;
  }
  let tzOffsetMs = 0;
  if (m[8] !== undefined) {
    const tzSign = m[8] === '-' ? -1 : 1;
    const tzH = Number(m[9]);
    const tzM = Number(m[10]);
    if (tzH > 23 || tzM > 59) return null;
    tzOffsetMs = tzSign * (tzH * 60 + tzM) * 60000;
  }
  const ms = Date.UTC(year, month - 1, day, hour, minute, second, msFrac) - tzOffsetMs;
  return Number.isSafeInteger(ms) && ms > 0 && ms <= MAX_VALID_DATE_MS ? ms : null;
}

/**
 * 提取存档单调版本戳 (tsMs, rev)：
 * - 若存在非空 meta.savedAt 则严守其解析结果（非法时绝不绕道回退 savedAtMs）；
 * - 否则按 meta.savedAtMs -> 顶层 savedAtMs 严格取安全整数；
 * - meta.saveRev 严格要求 0 <= rev < MAX_SAFE_INT 非负安全整数。
 */
function extractSaveOrderStamp(saveObj) {
  const meta = isPlainObject(saveObj?.meta) ? saveObj.meta : null;
  let tsMs = null;
  let rev = null;
  if (meta) {
    if (meta.savedAt !== undefined && meta.savedAt !== null) {
      tsMs = parseValidTimestampMs(meta.savedAt);
    } else if (meta.savedAtMs !== undefined && meta.savedAtMs !== null) {
      tsMs = isValidSavedAtMs(meta.savedAtMs) ? meta.savedAtMs : null;
    } else if (isPlainObject(saveObj) && saveObj.savedAtMs !== undefined && saveObj.savedAtMs !== null) {
      tsMs = isValidSavedAtMs(saveObj.savedAtMs) ? saveObj.savedAtMs : null;
    }
    if (isValidSaveRev(meta.saveRev)) {
      rev = meta.saveRev;
    }
  } else if (isPlainObject(saveObj) && saveObj.savedAtMs !== undefined && saveObj.savedAtMs !== null) {
    tsMs = isValidSavedAtMs(saveObj.savedAtMs) ? saveObj.savedAtMs : null;
  }
  return { tsMs, rev };
}

/**
 * 比较两份有效存档的新旧：>0 表示 a 更新，<0 表示 b 更新，0 表示同戳或不可比
 */
function compareSaveOrder(aObj, bObj) {
  const a = extractSaveOrderStamp(aObj);
  const b = extractSaveOrderStamp(bObj);
  const aHasTs = a.tsMs !== null && a.tsMs > 0;
  const bHasTs = b.tsMs !== null && b.tsMs > 0;
  if (aHasTs && bHasTs) {
    if (a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
    return (a.rev ?? 0) - (b.rev ?? 0);
  }
  if (aHasTs !== bHasTs) return aHasTs ? 1 : -1;
  if (a.rev !== null && b.rev !== null) return a.rev - b.rev;
  if (a.rev !== null || b.rev !== null) return a.rev !== null ? 1 : -1;
  return 0;
}

/**
 * 统一判定写入顺序策略（accept | idempotent | reject）：
 * - 当现有已提交版本带有效戳 (ts > 0) 或带有效修订号 (rev !== null，含 0) 时：
 *   1. 新载荷缺顺序元数据 -> reject ('missing_order_metadata')
 *   2. 严格更旧 -> reject ('stale_save_rejected')
 *   3. 同戳同 rev（含 rev === 0）：规范内容一致 -> idempotent；内容分叉 -> reject ('equal_stamp_conflict')
 *   4. 严格更新 -> accept
 */
function evaluateSaveOrderDecision(existingObj, incomingObj) {
  const cur = extractSaveOrderStamp(existingObj);
  const inc = extractSaveOrderStamp(incomingObj);
  const curHasTs = cur.tsMs !== null && cur.tsMs > 0;
  const incHasTs = inc.tsMs !== null && inc.tsMs > 0;

  if (curHasTs) {
    if (!incHasTs) {
      return { status: 'reject', code: 409, error: 'missing_order_metadata' };
    }
    if (inc.tsMs < cur.tsMs) {
      return { status: 'reject', code: 409, error: 'stale_save_rejected' };
    }
    if (inc.tsMs > cur.tsMs) {
      return { status: 'accept' };
    }
    const curRev = cur.rev ?? 0;
    const incRev = inc.rev ?? 0;
    if (incRev < curRev) {
      return { status: 'reject', code: 409, error: 'stale_save_rejected' };
    }
    if (incRev > curRev) {
      return { status: 'accept' };
    }
    if (areSavesCanonicallyEqual(existingObj, incomingObj)) {
      return { status: 'idempotent' };
    }
    return { status: 'reject', code: 409, error: 'equal_stamp_conflict' };
  }

  if (incHasTs) {
    return { status: 'accept' };
  }
  if (cur.rev !== null) {
    if (inc.rev === null) {
      return { status: 'reject', code: 409, error: 'missing_order_metadata' };
    }
    if (inc.rev < cur.rev) return { status: 'reject', code: 409, error: 'stale_save_rejected' };
    if (inc.rev > cur.rev) return { status: 'accept' };
    return areSavesCanonicallyEqual(existingObj, incomingObj)
      ? { status: 'idempotent' }
      : { status: 'reject', code: 409, error: 'equal_stamp_conflict' };
  }
  return { status: 'accept' };
}

function isStaleSave(existingObj, incomingObj) {
  return evaluateSaveOrderDecision(existingObj, incomingObj).status === 'reject';
}

/**
 * 可选：同步写入 Steam Cloud（统一写入 lingshu_<slot>.json；支持同戳幂等跳过二次写云与防旧档/异体覆写）
 */
function syncSaveToSteamCloud(slotOrFilename, jsonText) {
  if (!steamClient?.cloud) return false;
  const text = String(jsonText ?? '');
  const incomingParsed = parseValidSaveText(text);
  if (!incomingParsed) return false;
  try {
    const { slot, canonical } = normalizeCloudSaveFilename(slotOrFilename);
    const existingCloudRaw = readSaveFromSteamCloudStrict(slot);
    if (existingCloudRaw !== null) {
      const existingCloudParsed = parseValidSaveText(existingCloudRaw);
      if (existingCloudParsed) {
        const decision = evaluateSaveOrderDecision(existingCloudParsed, incomingParsed);
        if (decision.status === 'reject') return false;
        if (decision.status === 'idempotent') return true; // 云端已含同一版本，零二次写云
      }
    }
    return Boolean(steamClient.cloud.writeFile(canonical, text));
  } catch (err) {
    console.warn('[SteamCloud] 写入失败:', err.message);
    return false;
  }
}

/**
 * D3: 返回四态 Steam 云能力状态（steamClient === null 时严格返回 unavailable，绝不与云端空槽混淆）
 */
function getSteamCloudCapability() {
  if (!steamClient || !steamClient.cloud) {
    return {
      status: 'unavailable',
      available: false,
      sdkInstalled: Boolean(steamStatus.sdkInstalled),
      steamEnabled: Boolean(steamStatus.enabled),
      reason: steamStatus.reason || 'steam_cloud_unavailable',
    };
  }
  return {
    status: 'ok',
    available: true,
    sdkInstalled: true,
    steamEnabled: true,
    reason: 'connected',
  };
}

/**
 * D3: 四态读取 Steam Cloud 存档：{ status: 'ok' | 'missing' | 'unavailable' | 'error', raw?, filename?, error? }
 */
function readSaveFromSteamCloudStatus(slotOrFilename) {
  if (!steamClient || !steamClient.cloud) {
    return { status: 'unavailable' };
  }
  const { canonical, legacy } = normalizeCloudSaveFilename(slotOrFilename);
  const candidates = canonical === legacy ? [canonical] : [canonical, legacy];
  try {
    for (const filename of candidates) {
      if (steamClient.cloud.fileExists(filename)) {
        const content = steamClient.cloud.readFile(filename);
        const raw = Buffer.isBuffer(content) ? content.toString('utf8') : String(content);
        return { status: 'ok', raw, filename };
      }
    }
    return { status: 'missing', filename: canonical };
  } catch (err) {
    console.warn('[SteamCloud] 读取失败:', err.message);
    return { status: 'error', error: err.message, filename: canonical };
  }
}

/**
 * D2: 同戳异体冲突保全 — 将被拒绝的异体副本原子保存至 <slot>.conflict.json 供人工/玩家恢复，绝不改动主档与 .bak
 */
function preserveConflictSave(savesDir, slot, jsonText) {
  try {
    fs.mkdirSync(savesDir, { recursive: true });
    const conflictName = `${slot}.conflict.json`;
    const conflictPath = path.join(savesDir, conflictName);
    atomicWriteTextFile(conflictPath, jsonText);
    return { conflictSaved: true, conflictFile: conflictName };
  } catch (err) {
    console.warn('[SaveConflict] 保全冲突副本失败:', err.message);
    return { conflictSaved: false, conflictFile: null };
  }
}

/**
 * 严格读取 Steam Cloud 存档（读取 I/O 异常向上抛出供调用方按 fail-closed 中止）
 */
function readSaveFromSteamCloudStrict(slotOrFilename) {
  if (!steamClient?.cloud) return null;
  const { canonical, legacy } = normalizeCloudSaveFilename(slotOrFilename);
  const candidates = canonical === legacy ? [canonical] : [canonical, legacy];
  for (const filename of candidates) {
    if (steamClient.cloud.fileExists(filename)) {
      const content = steamClient.cloud.readFile(filename);
      return Buffer.isBuffer(content) ? content.toString('utf8') : String(content);
    }
  }
  return null;
}

/**
 * 可选：尝试从 Steam Cloud 拉取存档（优先读 lingshu_<slot>.json，兼容旧版 <slot>.json）
 */
function readSaveFromSteamCloud(slotOrFilename) {
  const res = readSaveFromSteamCloudStatus(slotOrFilename);
  return res.status === 'ok' ? res.raw : null;
}

/**
 * 读取磁盘主存档并严格区分 3 种状态：
 * (1) ENOENT 不存在 -> { exists: false, raw: null, parsed: null }
 * (2) 文件存在且读出字节 -> { exists: true, raw, parsed: 合法对象或 null(损坏) }
 * (3) 非 ENOENT 操作型 I/O 异常 (EACCES/EPERM/EBUSY/EIO 等) -> 抛出 PRIMARY_READ_ERROR (HTTP 500)
 */
function readPrimarySaveStrict(savePath) {
  try {
    const rawBuf = fs.readFileSync(savePath);
    const raw = Buffer.isBuffer(rawBuf) ? rawBuf.toString('utf8') : String(rawBuf);
    const parsed = parseValidSaveText(raw);
    return { exists: true, raw, parsed };
  } catch (readErr) {
    if (readErr && readErr.code === 'ENOENT') {
      return { exists: false, raw: null, parsed: null };
    }
    const ioErr = new Error('primary_read_error');
    ioErr.code = 'PRIMARY_READ_ERROR';
    ioErr.statusCode = 500;
    ioErr.cause = readErr;
    throw ioErr;
  }
}

/**
 * P0-C: Steam IPC cloudWrite 统一守护入口（验真 + 同时比对磁盘主档与现有 Steam 云档：支持幂等零重写、拒无戳、拒同戳异体与旧档）
 */
function writeSteamCloudGuarded(savesDir, filename, content) {
  if (!steamClient?.cloud || !filename || typeof content !== 'string') return false;
  const incomingParsed = parseValidSaveText(content);
  if (!incomingParsed) return false;

  const { slot, canonical } = normalizeCloudSaveFilename(filename);

  // 1. 比对磁盘主档（若发生非 ENOENT 操作型 I/O 错误直接 fail-closed 拒绝写云）
  try {
    const diskState = readPrimarySaveStrict(path.join(savesDir, `${slot}.json`));
    if (diskState.parsed) {
      const diskDecision = evaluateSaveOrderDecision(diskState.parsed, incomingParsed);
      if (diskDecision.status === 'reject') {
        if (diskDecision.error === 'equal_stamp_conflict') {
          preserveConflictSave(savesDir, slot, content);
        }
        return false;
      }
    }
  } catch (err) {
    console.warn('[SteamCloud] 磁盘主档读取异常，已中止云同步:', err.message);
    return false;
  }

  // 2. 比对现有 Steam 云档（幂等直接返回 true 零二次写云；无戳/旧档/异体冲突一律返回 false，异体冲突保全 conflict.json）
  try {
    const existingCloudRaw = readSaveFromSteamCloudStrict(slot);
    if (existingCloudRaw !== null) {
      const existingCloudParsed = parseValidSaveText(existingCloudRaw);
      if (existingCloudParsed) {
        const cloudDecision = evaluateSaveOrderDecision(existingCloudParsed, incomingParsed);
        if (cloudDecision.status === 'reject') {
          if (cloudDecision.error === 'equal_stamp_conflict') {
            preserveConflictSave(savesDir, slot, content);
          }
          return false;
        }
        if (cloudDecision.status === 'idempotent') return true;
      }
    }
    return Boolean(steamClient.cloud.writeFile(canonical, content));
  } catch (err) {
    console.warn('[SteamCloud] 云存档写入失败:', err.message);
    return false;
  }
}

/**
 * 原子写入存档并在覆盖前校验单调顺序锁 + 幂等去重 + 把上一份有效主存档滚动备份为 <slot>.json.bak
 */
function writeSaveWithBackup(savesDir, slot, dataObj) {
  if (!isValidLingShuSave(dataObj)) {
    const err = new Error('Invalid LingShu save payload: missing required player or worlds.surface');
    err.statusCode = 400;
    throw err;
  }

  fs.mkdirSync(savesDir, { recursive: true });
  const jsonText = JSON.stringify(dataObj);
  if (Buffer.byteLength(jsonText, 'utf8') > MAX_BODY_BYTES) {
    const err = new Error('Save payload exceeds maximum allowed size');
    err.statusCode = 413;
    throw err;
  }

  const savePath = path.join(savesDir, `${slot}.json`);
  const bakPath = path.join(savesDir, `${slot}.json.bak`);
  const { canonical: cloudFilename } = normalizeCloudSaveFilename(slot);

  // P0-B 严格区分 ENOENT / 字节损坏 / 操作型 I/O 异常；读盘 I/O 异常直接抛出 500 中止，绝不改动主档、.bak 或 Steam 云
  const primary = readPrimarySaveStrict(savePath);
  const existingRaw = primary.raw;
  const existingParsed = primary.parsed;

  // P0-C / D2 接收端单调顺序锁 + 幂等同戳判定 + 无戳拒写 + 同戳异体拒写并保全 <slot>.conflict.json
  if (existingParsed) {
    const decision = evaluateSaveOrderDecision(existingParsed, dataObj);
    if (decision.status === 'reject') {
      let conflictInfo = { conflictSaved: false, conflictFile: null };
      if (decision.error === 'equal_stamp_conflict') {
        conflictInfo = preserveConflictSave(savesDir, slot, jsonText);
      }
      return {
        ok: false,
        stale: true,
        slot,
        localSaved: false,
        backedUp: false,
        steamSynced: false,
        error: decision.error,
        ...conflictInfo,
      };
    }
    if (decision.status === 'idempotent') {
      // 同戳同体幂等重试：不再二次写盘、不再轮转 .bak；若 Steam 云已含同一版本亦不二次写云
      const steamSynced = Boolean(syncSaveToSteamCloud(slot, jsonText));
      return {
        ok: true,
        idempotent: true,
        stale: false,
        slot,
        localSaved: true,
        backedUp: false,
        steamSynced,
        cloudFilename,
      };
    }
  }

  let backedUp = false;
  // 仅当现有主存档严格通过 isValidLingShuSave 时才覆盖 .bak，绝不用 {} 或坏档污染有效备份
  if (existingParsed && existingRaw !== null) {
    try {
      atomicWriteTextFile(bakPath, existingRaw);
      backedUp = true;
    } catch (err) {
      console.warn('[SaveBackup] 生成 .bak 备份跳过:', err.message);
    }
  }

  atomicWriteTextFile(savePath, jsonText);
  const steamSynced = Boolean(syncSaveToSteamCloud(slot, jsonText));
  return { ok: true, idempotent: false, stale: false, slot, localSaved: true, backedUp, steamSynced, cloudFilename };
}

/**
 * 读取存档（复用 readPrimarySaveStrict 防 I/O 错降级 + 主档/备份与 Steam Cloud 严格择新恢复）
 */
function loadSaveWithRecovery(savesDir, slot) {
  fs.mkdirSync(savesDir, { recursive: true });
  const savePath = path.join(savesDir, `${slot}.json`);
  const bakPath = path.join(savesDir, `${slot}.json.bak`);

  // 1. P0-B 复用 readPrimarySaveStrict：操作型 I/O 异常立即返回 500 primary_read_error，绝不移走主档/恢复旧 .bak/改动云端
  let primary;
  try {
    primary = readPrimarySaveStrict(savePath);
  } catch (ioErr) {
    return { ok: false, status: 500, error: 'primary_read_error' };
  }

  let primaryCorrupted = false;
  let localCandidate = null;

  if (primary.exists && primary.parsed) {
    localCandidate = { data: primary.parsed, raw: primary.raw, source: 'main' };
  } else {
    if (primary.exists && !primary.parsed) {
      primaryCorrupted = true;
      const corruptPath = path.join(savesDir, `${slot}.json.corrupt.${Date.now()}`);
      try {
        fs.renameSync(savePath, corruptPath);
      } catch (_) {}
      console.warn(`[SaveRecovery] 主存档 ${slot}.json 损坏，已隔离至 ${path.basename(corruptPath)}，尝试从 .bak / Steam Cloud 恢复...`);
    }

    // 仅当主档缺失(ENOENT)或内容损坏时才读取 .bak 滚动备份
    if (fs.existsSync(bakPath)) {
      try {
        const bakRaw = fs.readFileSync(bakPath, 'utf8');
        const bakParsed = parseValidSaveText(bakRaw);
        if (bakParsed) {
          localCandidate = { data: bakParsed, raw: bakRaw, source: 'backup' };
        }
      } catch (err) {
        console.warn('[SaveRecovery] .bak 读取跳过:', err.message);
      }
    }
  }

  // 2. P0-D 即使本地主档有效，亦同步读取有效 Steam Cloud 副本并按 (savedAt, saveRev) 择新
  let cloudCandidate = null;
  const cloudRaw = readSaveFromSteamCloud(slot);
  if (cloudRaw) {
    const cloudParsed = parseValidSaveText(cloudRaw);
    if (cloudParsed) {
      cloudCandidate = { data: cloudParsed, raw: cloudRaw, source: 'steam-cloud' };
    }
  }

  // 3. 择新返回（若 Steam Cloud 严格更新，直接返回 Steam Cloud 并同步落地磁盘）
  if (cloudCandidate && (!localCandidate || compareSaveOrder(cloudCandidate.data, localCandidate.data) > 0)) {
    if (localCandidate && localCandidate.source === 'main' && localCandidate.raw) {
      try {
        atomicWriteTextFile(bakPath, localCandidate.raw);
      } catch (_) {}
    }
    atomicWriteTextFile(savePath, cloudCandidate.raw);
    console.log(`[SaveRecovery] 已选中更新的 Steam Cloud 存档 ${slot}.json！`);
    return { ok: true, data: cloudCandidate.data, recoveredFrom: 'steam-cloud' };
  }

  if (localCandidate) {
    if (localCandidate.source === 'backup') {
      atomicWriteTextFile(savePath, localCandidate.raw);
      console.log(`[SaveRecovery] 已成功从 ${slot}.json.bak 自动恢复存档！`);
      return { ok: true, data: localCandidate.data, recoveredFrom: 'backup' };
    }
    return { ok: true, data: localCandidate.data, recoveredFrom: null };
  }

  if (primaryCorrupted) {
    return { ok: false, status: 500, error: 'Save file corrupted and no valid .bak or cloud backup found' };
  }
  return { ok: false, status: 404, error: 'Save slot not found' };
}

/**
 * 扫描所有可用存档槽（主存档损坏/缺失时回退 .bak；换机本地无档时自动探测 Steam Cloud autosave.json）
 */
function listSavesWithBackupFallback(savesDir) {
  fs.mkdirSync(savesDir, { recursive: true });
  const entries = fs.readdirSync(savesDir, { withFileTypes: true });
  const slotNames = new Set();

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (entry.name.startsWith('.')) continue;
    if (entry.name.endsWith('.conflict.json')) continue;
    if (entry.name.endsWith('.json')) {
      slotNames.add(entry.name.slice(0, -5));
    } else if (entry.name.endsWith('.json.bak')) {
      slotNames.add(entry.name.slice(0, -9));
    }
  }

  const slots = [];
  const foundSlots = new Set();
  for (const slot of Array.from(slotNames).sort()) {
    const mainPath = path.join(savesDir, `${slot}.json`);
    const bakPath = path.join(savesDir, `${slot}.json.bak`);
    let parsed = null;
    let source = 'main';

    if (fs.existsSync(mainPath)) {
      try {
        parsed = parseValidSaveText(fs.readFileSync(mainPath, 'utf8'));
      } catch (_) {}
    }
    if (!parsed && fs.existsSync(bakPath)) {
      try {
        parsed = parseValidSaveText(fs.readFileSync(bakPath, 'utf8'));
        source = 'backup';
      } catch (_) {}
    }
    if (parsed) {
      foundSlots.add(slot);
      slots.push({
        slot,
        meta: parsed.meta || {},
        hasBackup: fs.existsSync(bakPath),
        source,
      });
    }
  }

  // 换机首次启动 / 本地无有效 autosave 时，探测 Steam Cloud 中的 autosave.json 以便首页正常展示「继续游戏」
  if (!foundSlots.has('autosave')) {
    const cloudRaw = readSaveFromSteamCloud('autosave');
    const cloudParsed = cloudRaw ? parseValidSaveText(cloudRaw) : null;
    if (cloudParsed) {
      slots.unshift({
        slot: 'autosave',
        meta: cloudParsed.meta || {},
        hasBackup: false,
        source: 'steam-cloud',
      });
    }
  }

  return slots;
}

/**
 * 删除指定存档槽（同步清理主档、.bak 滚动备份、.conflict.json 冲突副本与 Steam 云端副本，杜绝旧备复活）
 */
function deleteSaveSlotWithBackup(savesDir, rawSlot) {
  const slot = sanitizeSlot(rawSlot);
  fs.mkdirSync(savesDir, { recursive: true });
  const removedFiles = [];
  for (const name of [`${slot}.json`, `${slot}.json.bak`, `${slot}.conflict.json`]) {
    const p = path.join(savesDir, name);
    try {
      if (fs.existsSync(p)) {
        fs.unlinkSync(p);
        removedFiles.push(name);
      }
    } catch (err) {
      if (!err || err.code !== 'ENOENT') {
        throw err;
      }
    }
  }

  let steamDeleted = false;
  if (steamClient?.cloud && typeof steamClient.cloud.deleteFile === 'function') {
    const { canonical, legacy } = normalizeCloudSaveFilename(slot);
    const candidates = canonical === legacy ? [canonical] : [canonical, legacy];
    for (const filename of candidates) {
      try {
        if (steamClient.cloud.fileExists(filename)) {
          if (steamClient.cloud.deleteFile(filename)) steamDeleted = true;
        }
      } catch (err) {
        console.warn('[SteamCloud] 删除云存档失败:', filename, err.message);
      }
    }
  }

  return {
    ok: true,
    slot,
    deleted: removedFiles.length > 0 || steamDeleted,
    removedFiles,
    steamDeleted,
  };
}

function setCommonHeaders(res) {
  res.setHeader('Cache-Control', 'no-store, must-revalidate');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, HEAD, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Player-Id');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

function sendJson(res, statusCode, payload, extraHeaders = null) {
  const buf = Buffer.from(JSON.stringify(payload), 'utf8');
  setCommonHeaders(res);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': buf.length,
    ...(extraHeaders || {}),
  };
  res.writeHead(statusCode, headers);
  res.end(buf);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        const err = new Error('Request body too large');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = chunks.length ? Buffer.concat(chunks).toString('utf8') : '{}';
        resolve(JSON.parse(raw));
      } catch (err) {
        const parseErr = new Error(`Invalid JSON body: ${err.message}`);
        parseErr.statusCode = 400;
        reject(parseErr);
      }
    });
    req.on('error', reject);
  });
}

/**
 * 静态资源严格白名单校验（仅放行 index.html, favicon.ico, css/*, js/*, assets/*）
 */
function resolveAllowedStaticFile(normalizedRoot, pathname) {
  if (pathname.includes('\0') || pathname.includes('\\')) {
    return { status: 403, file: null };
  }
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const parts = rel.split('/').filter(Boolean);
  if (parts.length === 0) parts.push('index.html');

  for (const seg of parts) {
    if (seg === '.' || seg === '..' || seg.startsWith('.')) {
      return { status: 403, file: null };
    }
  }

  if (parts.length === 1) {
    if (!ALLOWED_ROOT_FILES.has(parts[0])) {
      return { status: 403, file: null };
    }
  } else if (!ALLOWED_STATIC_DIRS.has(parts[0])) {
    return { status: 403, file: null };
  }

  const fullPath = path.resolve(normalizedRoot, ...parts);
  if (fullPath !== normalizedRoot && !fullPath.startsWith(normalizedRoot + path.sep)) {
    return { status: 403, file: null };
  }
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return { status: 404, file: null };
  }
  return { status: 200, file: fullPath };
}

/**
 * 转发本地 GPT / Ollama / LM Studio / OpenAI 兼容接口（Node 原生 http/https）
 */
function proxyLlmRequest(endpoint, bodyObj, apiKey) {
  return new Promise((resolve, reject) => {
    let targetUrl;
    try {
      targetUrl = new URL(endpoint);
    } catch (_) {
      const err = new Error('Invalid endpoint URL');
      err.code = 'INVALID_URL';
      reject(err);
      return;
    }

    const isHttps = targetUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const payload = Buffer.from(JSON.stringify(bodyObj), 'utf8');

    const headers = {
      'Content-Type': 'application/json',
      'Content-Length': payload.length,
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const req = transport.request(
      {
        protocol: targetUrl.protocol,
        hostname: targetUrl.hostname,
        port: targetUrl.port || (isHttps ? 443 : 80),
        path: `${targetUrl.pathname}${targetUrl.search}`,
        method: 'POST',
        headers,
        timeout: LLM_TIMEOUT_MS,
      },
      (upstreamRes) => {
        const chunks = [];
        upstreamRes.on('data', (chunk) => chunks.push(chunk));
        upstreamRes.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          const status = upstreamRes.statusCode || 500;
          if (status < 200 || status >= 300) {
            const err = new Error(`HTTP ${status}: ${text.slice(0, 200)}`);
            err.code = 'UPSTREAM_HTTP';
            reject(err);
            return;
          }
          try {
            resolve(JSON.parse(text));
          } catch (parseErr) {
            const err = new Error(`模型返回非 JSON 数据: ${parseErr.message}`);
            err.code = 'UPSTREAM_PARSE';
            reject(err);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('请求本地模型超时 (20s)'));
    });
    req.on('error', (err) => {
      err.code = err.code || 'UPSTREAM_NET';
      reject(err);
    });

    req.write(payload);
    req.end();
  });
}

/**
 * 启动内置本地 HTTP 服务器（静态游戏资源白名单 + 原子容灾存档 + 本地 GPT 代理）
 */
function startEmbeddedServer(gameRoot, savesDir) {
  const normalizedRoot = path.resolve(gameRoot);

  const server = http.createServer(async (req, res) => {
    try {
      const method = (req.method || 'GET').toUpperCase();
      const parsedUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let pathname;
      try {
        pathname = decodeURIComponent(parsedUrl.pathname);
      } catch (_) {
        sendJson(res, 400, { error: 'Malformed URL path' });
        return;
      }

      if (method === 'OPTIONS') {
        setCommonHeaders(res);
        res.writeHead(204);
        res.end();
        return;
      }

      // ---- API: 健康检查 ----
      if (method === 'GET' && pathname === '/api/dev/status') {
        const localAutoUnlock = req.socket.remoteAddress === '127.0.0.1'
          && !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-real-ip'];
        sendJson(res, 200, { ok: true, localAutoUnlock });
        return;
      }

      if (method === 'GET' && pathname === '/api/health') {
        sendJson(res, 200, {
          ok: true,
          game: 'LingShu Era',
          version: app.getVersion(),
          coreJsCount: CORE_JS_MODULE_COUNT,
          vendorJsCount: VENDOR_JS_MODULES.length,
          schemaVersion: MAX_SCHEMA_VERSION,
          runtime: 'electron',
          steam: { ...steamStatus },
          saveRecovery: true,
        });
        return;
      }

      // ---- API: 列出存档槽位 ----
      if (method === 'GET' && pathname === '/api/saves') {
        const slots = listSavesWithBackupFallback(savesDir);
        sendJson(res, 200, { slots });
        return;
      }

      // ---- API: 读取存档 (/api/load/:slot) — 严格 I/O 保护 + .bak / Steam Cloud 择新恢复 ----
      if (method === 'GET' && pathname.startsWith('/api/load/')) {
        const rawSlot = pathname.slice('/api/load/'.length);
        const slot = sanitizeSlot(rawSlot);
        const result = loadSaveWithRecovery(savesDir, slot);

        if (!result.ok) {
          sendJson(res, result.status || 404, { ok: false, error: result.error });
          return;
        }

        const extraHdrs = result.recoveredFrom
          ? { 'X-LingShu-Save-Recovered': result.recoveredFrom }
          : null;
        sendJson(res, 200, result.data, extraHdrs);
        return;
      }

      // ---- API: 删除存档槽 (DELETE/POST /api/delete/:slot 或 DELETE /api/saves/:slot) ----
      if (
        ((method === 'DELETE' || method === 'POST') && pathname.startsWith('/api/delete/')) ||
        (method === 'DELETE' && pathname.startsWith('/api/saves/'))
      ) {
        try {
          const prefix = pathname.startsWith('/api/delete/') ? '/api/delete/' : '/api/saves/';
          const rawSlot = pathname.slice(prefix.length);
          const cleaned = String(rawSlot || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
          if (!cleaned) {
            sendJson(res, 400, { ok: false, error: 'Invalid save slot' });
            return;
          }
          const result = deleteSaveSlotWithBackup(savesDir, cleaned);
          sendJson(res, 200, result);
        } catch (err) {
          sendJson(res, 500, { ok: false, error: err.message });
        }
        return;
      }

      // ---- API: 写入存档 (/api/save) — 严格校验 + 单调顺序锁 + 幂等去重 + fsync 原子写 + 自动滚动 .bak 备份 ----
      if (method === 'POST' && pathname === '/api/save') {
        try {
          const body = await readJsonBody(req);
          const slot = sanitizeSlot(body.slot);
          const outcome = writeSaveWithBackup(savesDir, slot, body.data);
          if (outcome.stale) {
            sendJson(res, 409, {
              ok: false,
              stale: true,
              localSaved: false,
              steamSynced: false,
              slot: outcome.slot,
              error: outcome.error || 'stale_save_rejected',
              ...(outcome.conflictSaved ? { conflictSaved: true, conflictFile: outcome.conflictFile } : {}),
            });
            return;
          }
          sendJson(res, 200, {
            ok: true,
            idempotent: Boolean(outcome.idempotent),
            localSaved: true,
            steamSynced: Boolean(outcome.steamSynced),
            slot: outcome.slot,
            backedUp: Boolean(outcome.backedUp),
            cloudFilename: outcome.cloudFilename,
          });
        } catch (err) {
          sendJson(res, err.statusCode || 500, { ok: false, localSaved: false, steamSynced: false, error: err.message });
        }
        return;
      }

      // ---- API: 本地 GPT / Ollama / OpenAI 兼容代理 (/api/llm) ----
      if (method === 'POST' && pathname === '/api/llm') {
        try {
          const body = await readJsonBody(req);
          const endpoint = String(
            body.endpoint || 'http://127.0.0.1:11434/v1/chat/completions'
          ).trim();

          if (
            !(
              endpoint.startsWith('http://127.0.0.1') ||
              endpoint.startsWith('http://localhost') ||
              endpoint.startsWith('https://')
            )
          ) {
            sendJson(res, 400, { ok: false, error: 'Invalid endpoint URL' });
            return;
          }

          const model = String(body.model || 'qwen2.5:7b');
          const messages = Array.isArray(body.messages) ? body.messages : [];
          const apiKey = String(body.apiKey || '').trim();
          const temperature = Number.isFinite(Number(body.temperature))
            ? Number(body.temperature)
            : 0.8;
          const maxTokens = Number.isFinite(Number(body.max_tokens))
            ? Math.trunc(Number(body.max_tokens))
            : 320;

          const resData = await proxyLlmRequest(
            endpoint,
            {
              model,
              messages,
              temperature,
              max_tokens: maxTokens,
            },
            apiKey
          );

          let content = '';
          if (Array.isArray(resData.choices) && resData.choices.length > 0) {
            content = resData.choices[0]?.message?.content || '';
          } else if (resData.message && typeof resData.message.content === 'string') {
            content = resData.message.content;
          }
          sendJson(res, 200, { ok: true, content });
        } catch (err) {
          const isNetErr =
            err.code === 'UPSTREAM_NET' ||
            err.code === 'ECONNREFUSED' ||
            err.code === 'ENOTFOUND' ||
            err.code === 'ETIMEDOUT' ||
            err.code === 'UPSTREAM_HTTP';
          sendJson(res, isNetErr ? 502 : 500, {
            ok: false,
            error: isNetErr
              ? `无法连接本地模型服务: ${err.message}`
              : err.message,
          });
        }
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Unknown API route' });
        return;
      }

      // ---- 静态资源服务（严格白名单） ----
      if (method !== 'GET' && method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method Not Allowed');
        return;
      }

      const resolved = resolveAllowedStaticFile(normalizedRoot, pathname);
      if (!resolved.file) {
        res.writeHead(resolved.status);
        res.end(resolved.status === 403 ? 'Forbidden' : 'Not Found');
        return;
      }

      const targetFile = resolved.file;
      const ext = path.extname(targetFile).toLowerCase();
      const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
      const stat = fs.statSync(targetFile);

      setCommonHeaders(res);
      res.writeHead(200, {
        'Content-Type': mimeType,
        'Content-Length': stat.size,
      });

      if (method === 'HEAD') {
        res.end();
        return;
      }

      const stream = fs.createReadStream(targetFile);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.writeHead(500);
        }
        res.end();
      });
      stream.pipe(res);
    } catch (err) {
      if (!res.headersSent) {
        sendJson(res, 500, { error: err.message });
      }
    }
  });

  // 优先绑定固定本地端口以保持 localStorage 跨启动持久化；冲突时自动降级为随机端口
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      if (err.code === 'EADDRINUSE' && PREFERRED_PORT !== 0) {
        server.removeListener('error', onError);
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          const addr = server.address();
          resolve({ server, port: addr.port });
        });
      } else {
        reject(err);
      }
    };

    server.once('error', onError);
    server.listen(PREFERRED_PORT, '127.0.0.1', () => {
      server.removeListener('error', onError);
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function createMainWindow(port) {
  const primaryWorkArea = screen.getPrimaryDisplay().workAreaSize;
  const winWidth = Math.min(Math.max(1280, Math.round(primaryWorkArea.width * 0.88)), primaryWorkArea.width);
  const winHeight = Math.min(Math.max(720, Math.round(primaryWorkArea.height * 0.88)), primaryWorkArea.height);

  const win = new BrowserWindow({
    width: winWidth,
    height: winHeight,
    minWidth: 1024,
    minHeight: 640,
    title: '灵枢纪元：万象宗门 — LingShu Era',
    backgroundColor: '#120e0b',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
    },
  });

  Menu.setApplicationMenu(null);

  // F11 / Alt+Enter 全屏切换；开发模式允许 F12 调试，正式版阻止误触刷新
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;

    const key = (input.key || '').toLowerCase();
    if (key === 'f11' || (input.alt && key === 'enter')) {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
      return;
    }

    if (!app.isPackaged || DEVTOOLS_REQUESTED) {
      if (key === 'f12' || (input.control && input.shift && key === 'i')) {
        event.preventDefault();
        win.webContents.toggleDevTools();
      }
    } else {
      // Steam 正式包禁止误触 F5 / Ctrl+R 导致未存档丢失
      if (key === 'f5' || (input.control && key === 'r')) {
        event.preventDefault();
      }
    }
  });

  win.on('enter-full-screen', () => {
    win.webContents.send('desktop:fullscreen-changed', true);
  });
  win.on('leave-full-screen', () => {
    win.webContents.send('desktop:fullscreen-changed', false);
  });

  // 外部链接使用系统默认浏览器打开
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.once('ready-to-show', () => {
    win.show();
    if (DEVTOOLS_REQUESTED) {
      win.webContents.openDevTools({ mode: 'detach' });
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  win.loadURL(`http://127.0.0.1:${port}/`);
  return win;
}

function registerIpcHandlers(savesDir) {
  ipcMain.handle('desktop:get-info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    isPackaged: app.isPackaged,
    savesDir,
    port: activePort,
    isFullscreen: mainWindow ? mainWindow.isFullScreen() : false,
    steamEnabled: steamStatus.enabled,
    steamName: steamStatus.playerName,
    steam: { ...steamStatus },
  }));

  ipcMain.handle('desktop:get-save-health', () => {
    const slots = listSavesWithBackupFallback(savesDir);
    return {
      savesDir,
      slotCount: slots.length,
      backupCount: slots.filter((s) => s.hasBackup).length,
      steamCloudActive: Boolean(steamClient?.cloud),
      slots,
    };
  });

  ipcMain.handle('desktop:toggle-fullscreen', () => {
    if (!mainWindow) return false;
    const next = !mainWindow.isFullScreen();
    mainWindow.setFullScreen(next);
    return next;
  });

  ipcMain.handle('desktop:set-fullscreen', (_event, flag) => {
    if (!mainWindow) return false;
    mainWindow.setFullScreen(Boolean(flag));
    return mainWindow.isFullScreen();
  });

  ipcMain.handle('desktop:open-saves-dir', async () => {
    await shell.openPath(savesDir);
    return savesDir;
  });

  ipcMain.handle('desktop:quit', () => {
    app.quit();
  });

  // ---- 6 槽存读档中心：删除槽位 IPC（同步清主档/.bak/.conflict/Steam云） ----
  ipcMain.handle('save:delete', (_event, slot) => {
    const cleaned = String(slot || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
    if (!cleaned) return { ok: false, error: 'Invalid save slot' };
    try {
      return deleteSaveSlotWithBackup(savesDir, cleaned);
    } catch (err) {
      return { ok: false, error: err.message };
    }
  });

  // ---- Steamworks IPC 桥接（未安装 SDK 或 Steam 离线时零报错降级并明确区分 unavailable） ----
  ipcMain.handle('steam:get-status', () => ({ ...steamStatus }));

  ipcMain.handle('steam:get-cloud-capability', () => getSteamCloudCapability());

  ipcMain.handle('steam:get-player-name', () => {
    return steamClient?.localplayer?.getName?.() || null;
  });

  ipcMain.handle('steam:unlock-achievement', (_event, achievementId) => {
    if (!steamClient?.achievement || !achievementId) return false;
    try {
      return Boolean(steamClient.achievement.activate(String(achievementId)));
    } catch (err) {
      console.warn('[Steamworks] 解锁成就失败:', achievementId, err.message);
      return false;
    }
  });

  ipcMain.handle('steam:is-achievement-unlocked', (_event, achievementId) => {
    if (!steamClient?.achievement || !achievementId) return false;
    try {
      return Boolean(steamClient.achievement.isActivated(String(achievementId)));
    } catch (_) {
      return false;
    }
  });

  ipcMain.handle('steam:cloud-write', (_event, filename, content) => {
    if (!steamClient?.cloud || !filename) return false;
    return writeSteamCloudGuarded(savesDir, filename, String(content ?? ''));
  });

  ipcMain.handle('steam:cloud-read', (_event, filename) => {
    if (!steamClient?.cloud || !filename) return null;
    return readSaveFromSteamCloud(filename);
  });

  ipcMain.handle('steam:cloud-read-status', (_event, filename) => {
    if (!filename) return { status: 'error', error: 'missing_filename' };
    return readSaveFromSteamCloudStatus(filename);
  });
}

// ============================================================================
// 应用生命周期 & 单实例锁（防止 Steam 重复启动产生冲突）
// ============================================================================
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const gameRoot = resolveGameRoot();
    const savesDir = ensureSavesDir();

    try {
      const started = await startEmbeddedServer(gameRoot, savesDir);
      localServer = started.server;
      activePort = started.port;
      registerIpcHandlers(savesDir);
      mainWindow = createMainWindow(activePort);
    } catch (err) {
      console.error('[LingShuEra] 启动内置本地服务失败:', err);
      app.quit();
    }

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0 && activePort) {
        mainWindow = createMainWindow(activePort);
      }
    });
  });

  app.on('before-quit', () => {
    if (localServer) {
      try {
        localServer.close();
      } catch (_) {}
      localServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
