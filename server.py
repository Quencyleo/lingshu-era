"""
灵枢纪元：万象宗门 (LingShu Era: Myriad Sect)
Production-Ready Multi-User Playtest Server (Zero External Dependencies)
- Strict static file allowlist (no source / saves / feedback / deploy leakage)
- Per-player isolated saves via X-Player-Id header (atomic write + 5MB cap)
- Reverse-proxy / Cloudflare Tunnel aware /api/llm lockdown (blocks public SSRF/CLI)
- Built-in Gzip compression + ETag revalidation (no-cache for instant hot updates)
- Built-in friend playtest feedback API (/api/feedback POST + admin GET/CSV)
"""
import argparse
import csv
import gzip
import hashlib
import hmac
import http.server
import io
import json
import math
import mimetypes
import os
import re
import secrets
import shutil
import socket
import socketserver
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
SAVES_DIR = ROOT_DIR / "saves"
PLAYER_SAVES_DIR = SAVES_DIR / "players"
FEEDBACK_DIR = ROOT_DIR / "feedback"
FEEDBACK_FILE = FEEDBACK_DIR / "feedback.jsonl"

SAVES_DIR.mkdir(parents=True, exist_ok=True)
PLAYER_SAVES_DIR.mkdir(parents=True, exist_ok=True)
FEEDBACK_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_PORT = int(os.environ.get("LINGSHU_PORT", "8765"))
DEFAULT_HOST = os.environ.get("LINGSHU_HOST", "0.0.0.0")
ADMIN_KEY = os.environ.get("LINGSHU_ADMIN_KEY", "070710")
ALLOW_PUBLIC_LLM = os.environ.get("LINGSHU_ALLOW_PUBLIC_LLM", "0").strip().lower() in ("1", "true", "yes", "on")

MAX_SAVE_BYTES = 5 * 1024 * 1024        # 5 MB per save slot
MAX_SLOTS_PER_PLAYER = 20               # Prevent disk exhaustion per player
MAX_FEEDBACK_BYTES = 32 * 1024          # 32 KB per feedback payload
MAX_LLM_BYTES = 512 * 1024              # 512 KB LLM request cap
FEEDBACK_MIN_INTERVAL_SEC = 5.0         # Cooldown between submissions per IP
FEEDBACK_WINDOW_SEC = 600.0             # 10-minute sliding rate-limit window
FEEDBACK_MAX_PER_WINDOW = 10            # Max 10 feedback posts per 10 min per IP

ALLOWED_ROOT_FILES = {"index.html", "feedback.html", "favicon.ico"}
ALLOWED_STATIC_DIRS = {"css", "js", "assets"}
CORE_JS_MODULES = (
    "achievements.js", "anatomy.js", "armory.js", "arsenalCatalog.js", "artisanMachines.js", "audio.js", "blueprints.js", "bonds.js", "bossPatterns.js",
    "characterAppearance.js", "colonyHud.js", "colonySim.js", "colonyZones.js", "combatAnim.js", "config.js", "coreOverhaul.js", "coreRegistry.js", "cosmos.js",
    "devconsole.js", "dwarfFortress.js", "ecology.js", "enemyAI.js", "entities.js", "eventBus.js", "expeditions.js", "factions.js", "factory.js",
    "farmEconomy.js", "farming.js", "feedback.js", "formation.js", "fortressCatalog.js", "fortressSprites.js", "game.js", "gpuRenderer.js", "hdSprites.js",
    "intro.js", "kinship.js", "landmarks.js", "livingWorld.js", "livingWorldSprites.js", "llm.js", "logisticsOverlay.js", "megastructures.js", "multiplayer.js",
    "orbitalDescent.js", "passSiege.js", "pastoralCatalog.js", "pastoralSprites.js", "pixelKernel.js", "planetGlobe.js", "portraits.js", "raidDirector.js", "ranchCatalog.js",
    "ranchSprites.js", "ranching.js", "realm.js", "realmPowers.js", "renderer.js", "resonance.js", "sandboxFusion.js", "saveMigrator.js", "scavengeMod.js",
    "siegeOrders.js", "spacebattle.js", "sprites.js", "starportIndustry.js", "strategy.js", "tacticalBar.js", "terrainOps.js", "traditions.js", "ui.js",
    "uiIcons.js", "vehicles.js", "visualUiCodex.js", "world.js",
)
VENDOR_JS_MODULES = (
    "vendor/pixi.min.mjs",
)
ALLOWED_FEEDBACK_CATEGORIES = {"bug", "gameplay", "balance", "art_ui", "praise"}
COMPRESSIBLE_EXTS = {".html", ".css", ".js", ".mjs", ".json", ".svg", ".csv", ".txt", ".xml"}
EXTRA_MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
    ".woff": "font/woff",
    ".ttf": "font/ttf",
    ".ogg": "audio/ogg",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
}

def _unlink_with_retry(target: Path, retries: int = 5, delay: float = 0.03) -> bool:
    """Windows 友好删档：应对杀软/系统索引瞬时占用触发的 WinError 32 (PermissionError)，不存在时返回 False"""
    for attempt in range(retries):
        try:
            target.unlink()
            return True
        except FileNotFoundError:
            return False
        except PermissionError:
            if attempt + 1 >= retries:
                raise
            time.sleep(delay)
    return False


def _replace_with_retry(src: Path, dst: Path, retries: int = 5, delay: float = 0.03) -> None:
    """Windows 友好原子替换：应对瞬时文件占用触发的 WinError 32/5，失败时清理临时文件"""
    for attempt in range(retries):
        try:
            os.replace(src, dst)
            return
        except PermissionError:
            if attempt + 1 >= retries:
                try:
                    src.unlink()
                except OSError:
                    pass
                raise
            time.sleep(delay)


_SAVE_LOCK = threading.Lock()
_FEEDBACK_LOCK = threading.Lock()
_RATE_LOCK = threading.Lock()
_CACHE_LOCK = threading.Lock()

_FEEDBACK_HITS = defaultdict(deque)     # ip -> deque[float timestamps]
_STATIC_GZIP_CACHE = {}                 # (rel_path, mtime_ns, size) -> bytes
_MAX_GZIP_CACHE_ITEMS = 96

_SAFE_ID_RE = re.compile(r"[^A-Za-z0-9_-]")

SAVE_ARRAY_FIELDS = (
    "disciples", "beasts", "settlements", "merchants",
    "unlockedTechs", "activePolicies", "completedQuests", "claimedQuests",
    "unlockedAreas", "bondedCompanions", "relics", "achievements",
    "unlockedSystems", "ownedEquip", "backpackSlots",
    "customBlueprints", "logisticsDrones", "sectChronicle", "sectMasterworks",
    "favoriteRecipes", "loadoutPresets",
)


def _is_finite_number(val) -> bool:
    if isinstance(val, bool) or val is None:
        return False
    try:
        num = float(val)
    except (TypeError, ValueError):
        return False
    return num == num and num not in (float("inf"), float("-inf"))


_COORD_KEY_RE = re.compile(r"\A-?[0-9]+,-?[0-9]+\Z", re.ASCII)
_CELL_KEY_RE = re.compile(r"\A([0-9]+),([0-9]+)\Z", re.ASCII)
_MAX_SAFE_INT = 9007199254740991
_MAX_SCHEMA_VERSION = 5
_MAX_VALID_DATE_MS = 253370764800000  # Date.UTC(9999, 0, 1) — 与浏览器/Electron 100% 统一上限（保留单调余量）
_EPOCH_UTC = datetime(1970, 1, 1, tzinfo=timezone.utc)
_FORBIDDEN_JSON_KEYS = frozenset(("__proto__", "prototype", "constructor", "toString", "valueOf", "toJSON"))
_VALID_TERRAINS = frozenset((
    "grass", "bamboo", "sand", "snow", "tundra", "mountain", "water", "dirt",
    "stone", "stone_floor", "siege_stone", "cave_stone", "cavern", "cursed",
    "ruins_plain", "ruin_floor", "ruin_wall", "courtyard", "lava_moat",
    "poison_moat", "void_space", "space_deck",
    "glassed_crater", "reclaimed_land", "spirit_rift",
    "rich_loam", "jungle_moss", "swamp_mud", "savanna", "desert_sand",
    "red_sandstone", "taiga_floor", "glacier_ice", "volcanic_ash", "beach_sand",
    "meadow", "forest_floor", "deep_water", "red_canyon", "fungus_floor",
    "lava", "basalt", "magma_tile", "stone_path", "path", "ruins",
))
_VALID_ROCK_TYPES = frozenset((
    "granite", "slate", "marble",
    "iron_seam", "copper_seam", "coal_seam", "crystal_seam",
))
_VALID_GUARDIAN_STATES = frozenset(("dormant", "awakened", "resolved"))
_VALID_GUARDIAN_RESOLUTIONS = frozenset(("slay", "pact", "appease", "guide"))
_VALID_PASS_IDS = frozenset(("north", "south", "east", "west"))
_VALID_SIEGE_PHASES = frozenset(("scout", "warning", "muster", "assault", "retreat", "breach", "rebuild"))
_VALID_SLICE_STATUSES = frozenset(("idle", "awaiting_choice", "combat", "resolved"))
_VALID_SLICE_CHOICES = frozenset(("hold_open", "seal_gate", "pacify_spring"))
_VALID_SLICE_OUTCOMES = frozenset(("victory", "breach", "sealed", "pacified"))
_VALID_ANATOMY_PARTS = frozenset(("head", "torso", "arms", "legs", "dantian"))
_VALID_ANATOMY_CONDITIONS = frozenset(("bleeding", "infection", "fracture", "frostbite", "qi_burn"))
_VALID_BIONIC_IDS = frozenset((
    "night_vision_eye", "bionic_night_eye", "bionic_night_vision", "bionic_night_vision_eye", "cyber_night_vision",
    "exo_tendon", "bionic_exo_tendon", "cyber_exo_tendon",
    "em_deflector", "bionic_em_shield", "bionic_em_deflector", "cyber_em_deflector",
    "stealth_muffler", "bionic_stealth_dampener", "bionic_stealth_muffler", "cyber_stealth_muffler",
    "neural_overclock", "bionic_neural_overclock", "cyber_neural_overclock",
    "dantian_microcell", "bionic_dantian_cell", "bionic_dantian_microcell", "cyber_dantian_cell",
    "nano_hemostat", "bionic_nano_hemostat", "cyber_nano_hemostat",
    "portable_furnace", "bionic_portable_furnace", "cyber_portable_furnace",
))
_MUTATION_BRANCH_MAP = {
    "xuanwu_carapace": "physique",
    "thunder_hawk_wings": "physique",
    "night_owl_sight": "sense",
    "spirit_fox_scent": "sense",
    "fire_qilin_warmth": "thermal",
    "hundred_poison_body": "thermal",
    "iron_arm_might": "meridian",
    "taixu_meridian": "meridian",
}
_WEAPON_MOD_SLOT_MAP = {
    "mod_silencer": "muzzle",
    "weapon_mod_silencer": "muzzle",
    "silencer": "muzzle",
    "mod_ext_mag": "magazine",
    "mod_extended_mag": "magazine",
    "weapon_mod_ext_mag": "magazine",
    "extended_mag": "magazine",
    "mod_qi_barrel": "barrel",
    "mod_accel_barrel": "barrel",
    "weapon_mod_qi_barrel": "barrel",
    "qi_barrel": "barrel",
    "mod_rune_sight": "optic",
    "mod_rune_scope": "optic",
    "weapon_mod_rune_sight": "optic",
    "rune_sight": "optic",
    "mod_spirit_tassel": "charm",
    "mod_qi_tassel": "charm",
    "weapon_mod_spirit_tassel": "charm",
    "spirit_tassel": "charm",
}
_VALID_VEHICLE_PARTS = frozenset((
    "chassis", "wheel", "tread", "hover_array", "spirit_engine", "silent_drive",
    "battery_pack", "armor_plate", "driver_seat", "auto_turret", "cargo_box",
    "mobile_workshop", "headlight",
))
_VALID_ROOF_PARTS = frozenset(("auto_turret", "headlight"))
_VALID_ORBITAL_MODULES = frozenset((
    "hull_keel", "command_bridge", "warp_drive", "fusion_reactor", "shield_gen",
    "eco_farm_bay", "cultivation_chamber", "bow_orbital_lance", "drop_pod_bay",
))
_VALID_ROCKET_PAYLOAD_KEYS = frozenset((
    "hull_keel", "command_bridge", "warp_drive", "fusion_reactor", "shield_gen",
    "eco_farm_bay", "cultivation_chamber", "bow_orbital_lance", "drop_pod_bay",
    "rocket_module", "ship_hull", "ship_bridge", "warp_engine", "fusion_core",
    "shield_emitter", "orbital_lance", "bio_dome", "cult_chamber", "drop_bay",
))
_VALID_MEGASTRUCTURE_KINDS = frozenset((
    "terraforming_nexus", "orbital_railcannon", "planetary_dome", "rocket_starport",
))
_MEGASTRUCTURE_DEFAULT_DIMS = {
    "terraforming_nexus": (3, 3),
    "orbital_railcannon": (3, 3),
    "planetary_dome": (3, 3),
    "rocket_starport": (5, 3),
}
_VEHICLE_INT_STAT_KEYS = frozenset((
    "vehiclesBuilt", "ramKills", "ramHits", "turretKills", "gunnerShots", "orbitalStrikes", "dropPodsSent",
))
_VALID_ORBITAL_PHASES = frozenset(("idle", "approach", "engagement", "climax", "aftermath"))
_VALID_RAID_TACTICS = frozenset(("pass_assault", "sapper_breach", "drop_pod", "artillery_siege", "noise_horde"))
_VALID_OFFWORLD_ACTS = frozenset(("act1_alien_probe", "act2_orbital_scout", "act3_starsea_vanguard"))
_VALID_RAID_STATUSES = frozenset(("active", "resolved"))
_VALID_OFFWORLD_STATUSES = frozenset(("active", "completed"))
_VALID_EXPEDITION_PHASES = frozenset(("idle", "combat", "choosing_blessing", "victory"))
_VALID_EXPEDITION_ORIGIN_LAYERS = frozenset(("surface", "cavern", "siege"))
_VALID_RIFT_BLESSINGS = frozenset((
    "chain_lightning", "triple_blade", "crit_nova", "vampiric_shield",
    "dash_mine", "frost_ring", "gale_fury", "treasure_magnet",
))

# v3.8.0 Schema v5：farming / farmEconomy / colony 三端同源白名单常量（32 作物 / 262 非货币物品 / 121 配方产出）
_FARM_STEP = 0.5
_FARM_WET_THRESHOLD = 0.45
_FARM_LINGZHI_ESTABLISH = 12
_FARM_SPRINKLER_INTERVAL_SEC = 6
_VALID_FARM_GRADES = frozenset(("normal", "silver", "gold"))
_VALID_FARM_FERT_TYPES = frozenset(("basic", "speed", "quality", "retain"))
_FARM_CROP_GROW_TIME = {
    "ancient_immortal_fruit": 96,
    "autumn_bokchoy": 26,
    "bloodginseng": 64,
    "cauliflower_jade": 56,
    "crimson_tomato": 42,
    "cyberwheat": 42,
    "flame_pepper": 36,
    "frost_cranberry": 46,
    "frost_plum": 48,
    "golden_corn": 52,
    "green_bean": 38,
    "honey_yam": 44,
    "icelotus": 52,
    "jade_garlic": 28,
    "jade_pumpkin": 60,
    "lingzhi": 24,
    "peach_fruit": 68,
    "purple_eggplant": 36,
    "quantum_shroom": 62,
    "rice": 24,
    "spirit_tea_leaf": 46,
    "spring_berry": 44,
    "spring_potato": 34,
    "star_blueberry": 50,
    "star_flower": 74,
    "sun_flower": 40,
    "sun_melon": 58,
    "sweet_gem_berry": 92,
    "turnip_jade": 26,
    "violet_grape": 44,
    "void_starfruit": 78,
    "winter_root": 36,
}
_FARM_REGROW_CROPS = frozenset((
    "ancient_immortal_fruit", "crimson_tomato", "flame_pepper", "frost_cranberry",
    "frost_plum", "golden_corn", "green_bean", "purple_eggplant",
    "spirit_tea_leaf", "spring_berry", "star_blueberry", "violet_grape",
))
_FARM_OBJECT_PROTO_KEYS = frozenset((
    "constructor", "__defineGetter__", "__defineSetter__", "hasOwnProperty",
    "__lookupGetter__", "__lookupSetter__", "isPrototypeOf", "propertyIsEnumerable",
    "toString", "valueOf", "__proto__", "toLocaleString",
))
_FARM_ECO_PREMIUM = {"normal": 100, "silver": 135, "gold": 175}
_VALID_FARM_ECO_SOURCES = frozenset(("farm", "crafted", "market", "legacy"))
_VALID_FARM_ECO_OFFER_STATUSES = frozenset(("open", "accepted", "declined", "expired", "settled"))
_VALID_NON_CURRENCY_ITEMS = frozenset((
    "adamantine_bar", "adamantine_ore", "alloy_plate", "ammo", "ancient_immortal_fruit", "antibiotic",
    "antiseptic_elixir", "army_armor", "army_rifle", "artifact_shard", "artisan_aged_wine", "artisan_caviar",
    "artisan_cheese", "artisan_cloth", "artisan_coffee", "artisan_dried_fruit", "artisan_duck_mayo", "artisan_flower_honey",
    "artisan_fruit_wine", "artisan_goat_cheese", "artisan_green_tea", "artisan_jam", "artisan_juice", "artisan_mayo",
    "artisan_pickles", "artisan_truffle_oil", "autumn_bokchoy", "bandage", "battery", "beast_bone",
    "beast_leather", "bio_dome", "bionic_dantian_cell", "bionic_em_shield", "bionic_exo_tendon", "bionic_nano_hemostat",
    "bionic_neural_overclock", "bionic_night_eye", "bionic_portable_furnace", "bionic_stealth_dampener", "bloodginseng", "bone_splint",
    "boss_core_bronze", "boss_core_dragon", "boss_core_frost", "boss_summon_bronze", "boss_summon_dragon", "boss_summon_frost",
    "boss_talisman", "carcass_large", "carcass_medium", "carcass_small", "cauliflower_jade", "cavern_fungus_wood",
    "chip", "cicada_shell", "circuit_board", "coal", "copper", "copper_ore",
    "copper_wire", "crimson_tomato", "crystal_winter_berry", "cyber_noodles", "cyberwheat", "dish_berry_cake",
    "dish_cheese_potato", "dish_fried_egg", "dish_fruit_pie", "dish_ginger_tea", "dish_glazed_yam", "dish_lavish_feast",
    "dish_pumpkin_stew", "dish_seafood_platter", "dish_steamed_fish", "dish_truffle_risotto", "dish_veggie_soup", "dragon_koi",
    "dragon_pill", "dragon_scale", "dried_lingzhi", "duck_egg", "duck_feather", "fert_quality",
    "fert_retain", "fert_speed", "fertilizer", "festival_cake", "fish", "fish_bass",
    "fish_carp", "fish_catfish", "fish_clam", "fish_crab", "fish_crucian", "fish_eel",
    "fish_legend_dragon", "fish_lobster", "fish_puffer", "fish_roe", "fish_salmon", "fish_sea_cucumber",
    "fish_shrimp", "fish_sturgeon", "fish_swordfish", "fish_tuna", "flame_pepper", "formation_patch_box",
    "fortress_ale", "frost_cranberry", "frost_plum", "gem_amethyst", "gem_aquamarine", "gem_diamond",
    "gem_emerald", "gem_ruby", "gem_topaz", "geode_earth", "geode_frozen", "geode_magma",
    "geode_omni", "goat_milk", "gold_spirit_egg", "golden_corn", "green_bean", "guardian_essence",
    "hay_bundle", "hemostatic_bandage", "honey_yam", "iced_americano_qi", "icelotus", "iron",
    "iron_ore", "jade_garlic", "jade_incense", "jade_pumpkin", "large_spirit_milk", "lingzhi",
    "maple_syrup", "meat", "mech_core", "mech_repair_kit", "mechanism_gear", "meridian_salve",
    "mod_accel_barrel", "mod_ext_mag", "mod_qi_tassel", "mod_rune_scope", "mod_silencer", "mountain_charm",
    "oak_resin", "orbital_lance", "peach_elixir", "peach_fruit", "pill_foundation", "pill_nine_turn",
    "pill_qi", "pill_sanity", "pine_tar", "plump_shroom", "power_cell", "purple_eggplant",
    "quantum_shroom", "quantum_stew", "rabbit_foot", "ration", "realm_core", "relic_ancient_bone",
    "relic_ancient_seed_fossil", "relic_bronze_mirror", "relic_dynasty_coin", "relic_gold_seal", "relic_jade_pendant", "relic_scroll_shard",
    "relic_star_compass", "resonance_core", "rice", "rocket_module", "scrap", "scroll_fireball",
    "scroll_heal_array", "scroll_lightning", "scroll_meteor", "scroll_star_domain", "scroll_sword_rain", "seed_ancient_immortal_fruit",
    "seed_autumn_bokchoy", "seed_bloodginseng", "seed_cauliflower_jade", "seed_crimson_tomato", "seed_cyberwheat", "seed_flame_pepper",
    "seed_frost_cranberry", "seed_frost_plum", "seed_golden_corn", "seed_green_bean", "seed_honey_yam", "seed_icelotus",
    "seed_jade_garlic", "seed_jade_pumpkin", "seed_lingzhi", "seed_peach", "seed_purple_eggplant", "seed_quantumshroom",
    "seed_rice", "seed_spirit_tea_leaf", "seed_spring_berry", "seed_spring_potato", "seed_star_blueberry", "seed_starflower",
    "seed_sun_flower", "seed_sun_melon", "seed_sweet_gem_berry", "seed_turnip_jade", "seed_violet_grape", "seed_void_starfruit",
    "seed_winter_root", "servo_motor", "shield_core", "ship_hull", "siege_cannon_crate", "siege_kit",
    "siege_ram_crate", "sky_lantern", "snow_yam", "spirit_egg", "spirit_jerky", "spirit_meal",
    "spirit_milk", "spirit_ore", "spirit_stone", "spirit_tea_leaf", "spirit_wine", "spirit_wool",
    "spring_berry", "spring_potato", "star_blueberry", "star_cake", "star_flower", "star_tea",
    "steel_bearing", "stone", "summer_lotus_seed", "sun_flower", "sun_melon", "sweet_gem_berry",
    "tranq_dart", "trapped_cage", "tree_sap", "turnip_jade", "veh_armor", "veh_cargo",
    "veh_chassis", "veh_engine", "veh_turret", "vein_microchip", "violet_grape", "void_crystal",
    "void_pearl", "void_starfruit", "void_tonic", "war_gear", "warp_engine", "wild_bamboo_shoot",
    "wild_chanterelle", "wild_hazelnut", "wild_honey", "wild_leek", "wild_morel", "wild_plum_berry",
    "wild_truffle", "winter_root", "wood",
))
_VALID_RECIPE_OUTPUT_ITEMS = frozenset((
    "adamantine_bar", "alloy_plate", "ammo", "antibiotic", "antiseptic_elixir", "army_armor",
    "army_rifle", "artisan_aged_wine", "artisan_caviar", "artisan_cheese", "artisan_cloth", "artisan_coffee",
    "artisan_dried_fruit", "artisan_duck_mayo", "artisan_flower_honey", "artisan_fruit_wine", "artisan_goat_cheese", "artisan_green_tea",
    "artisan_jam", "artisan_juice", "artisan_mayo", "artisan_pickles", "artisan_truffle_oil", "bandage",
    "battery", "beast_bone", "beast_leather", "bio_dome", "bionic_dantian_cell", "bionic_em_shield",
    "bionic_exo_tendon", "bionic_nano_hemostat", "bionic_neural_overclock", "bionic_night_eye", "bionic_portable_furnace", "bionic_stealth_dampener",
    "bone_splint", "boss_summon_bronze", "boss_summon_dragon", "boss_summon_frost", "boss_talisman", "chip",
    "circuit_board", "copper", "copper_wire", "cyber_noodles", "dish_berry_cake", "dish_cheese_potato",
    "dish_fried_egg", "dish_fruit_pie", "dish_ginger_tea", "dish_glazed_yam", "dish_lavish_feast", "dish_pumpkin_stew",
    "dish_seafood_platter", "dish_steamed_fish", "dish_truffle_risotto", "dish_veggie_soup", "dragon_pill", "dried_lingzhi",
    "duck_feather", "fert_quality", "fert_retain", "fert_speed", "fertilizer", "formation_patch_box",
    "fortress_ale", "hay_bundle", "hemostatic_bandage", "iced_americano_qi", "iron", "jade_incense",
    "meat", "mech_core", "mech_repair_kit", "mechanism_gear", "meridian_salve", "mod_accel_barrel",
    "mod_ext_mag", "mod_qi_tassel", "mod_rune_scope", "mod_silencer", "mountain_charm", "orbital_lance",
    "peach_elixir", "pill_foundation", "pill_nine_turn", "pill_qi", "pill_sanity", "power_cell",
    "quantum_stew", "resonance_core", "rocket_module", "scroll_fireball", "scroll_heal_array", "scroll_lightning",
    "scroll_meteor", "scroll_star_domain", "scroll_sword_rain", "seed_ancient_immortal_fruit", "seed_peach", "seed_quantumshroom",
    "seed_starflower", "servo_motor", "shield_core", "ship_hull", "siege_cannon_crate", "siege_kit",
    "siege_ram_crate", "spirit_jerky", "spirit_meal", "spirit_stone", "spirit_wine", "star_cake",
    "star_tea", "steel_bearing", "tranq_dart", "veh_armor", "veh_cargo", "veh_chassis",
    "veh_engine", "veh_turret", "vein_microchip", "void_crystal", "void_tonic", "war_gear",
    "warp_engine", "wood",
))
_FARM_ECO_ORDERS = {
    "cook": {"title": "食堂·鲜灵稻", "itemId": "rice", "quantity": 4, "payout": 120, "recipeId": None, "minQuality": "normal"},
    "alchemy": {"title": "丹房·上品九叶芝", "itemId": "lingzhi", "quantity": 3, "payout": 210, "recipeId": None, "minQuality": "silver"},
    "kitchen": {"title": "行商·灵米仙膳", "itemId": "spirit_meal", "quantity": 4, "payout": 240, "recipeId": "cook_meal", "minQuality": "normal"},
    "bakery": {"title": "茶楼·仙桃桂花糕", "itemId": "star_cake", "quantity": 2, "payout": 280, "recipeId": "cook_star_cake", "minQuality": "normal"},
    "brewery": {"title": "酒坊·青云灵酒", "itemId": "spirit_wine", "quantity": 2, "payout": 240, "recipeId": "brew_spirit_wine", "minQuality": "normal"},
    "drying": {"title": "药铺·金纹干芝", "itemId": "dried_lingzhi", "quantity": 2, "payout": 320, "recipeId": "craft_dried_lingzhi", "minQuality": "normal"},
    "canteen": {"title": "驿站·灵能泡面", "itemId": "cyber_noodles", "quantity": 4, "payout": 280, "recipeId": "cook_cyber_noodles", "minQuality": "normal"},
}
_VALID_COLONY_ZONE_KINDS = frozenset(("growing", "stockpile", "home", "harvest_mine"))
_VALID_COLONY_WORK_JOBS = frozenset(("guard", "doctor", "farm", "build", "mine", "chop", "craft", "haul"))
_VALID_COLONY_ITEM_CATEGORIES = frozenset((
    "weapon_tool", "seed_crop", "consumable", "ore_material",
    "industry_war", "scroll_talisman", "bionic_vehicle", "relic_special",
))
_VALID_COLONY_INSPIRATIONS = frozenset(("craft_inspiration", "combat_inspiration"))
_VALID_COLONY_MENTAL_STATES = frozenset(("irritable_wander",))
_COLONY_NEED_KEYS = ("hunger", "rest", "recreation", "comfort")
_COLONY_DRAFT_ORDER_TYPES = frozenset(("hold", "move", "attack"))
_COLONY_TILE_KEY_RE = re.compile(r"\A(-?[0-9]+),(-?[0-9]+)\Z", re.ASCII)


def _is_safe_json_subtree(val, depth: int = 0) -> bool:
    if depth > 16:
        return False
    if val is None or isinstance(val, (bool, str)):
        return True
    if isinstance(val, (int, float)):
        return math.isfinite(val)
    if isinstance(val, list):
        return all(_is_safe_json_subtree(item, depth + 1) for item in val)
    if isinstance(val, dict):
        for k, v in val.items():
            if not isinstance(k, str) or k in _FORBIDDEN_JSON_KEYS:
                return False
            if not _is_safe_json_subtree(v, depth + 1):
                return False
        return True
    return False


def _is_strict_finite_num(val) -> bool:
    return (not isinstance(val, bool)) and isinstance(val, (int, float)) and math.isfinite(val)


def _is_strict_nonneg_num(val) -> bool:
    return _is_strict_finite_num(val) and val >= 0


def _is_optional_str(val) -> bool:
    return val is None or isinstance(val, str)


def _is_optional_finite_num(val) -> bool:
    return val is None or _is_strict_finite_num(val)


def _is_optional_id(val) -> bool:
    return val is None or isinstance(val, str) or _is_strict_finite_num(val)


def _is_json_int(val) -> bool:
    """与 JS Number.isSafeInteger 100% 等价：接受精确整值（含 JSON 1.0），严拒 bool/1.5/NaN/Inf/字符串"""
    if isinstance(val, bool):
        return False
    if isinstance(val, int):
        return -_MAX_SAFE_INT <= val <= _MAX_SAFE_INT
    if isinstance(val, float):
        return math.isfinite(val) and val.is_integer() and -_MAX_SAFE_INT <= val <= _MAX_SAFE_INT
    return False


def _is_strict_nonneg_int(val) -> bool:
    return _is_json_int(val) and int(val) >= 0


def _is_valid_save_rev(val) -> bool:
    return _is_json_int(val) and 0 <= int(val) < _MAX_SAFE_INT


def _is_valid_saved_at_ms(val) -> bool:
    return _is_json_int(val) and 0 < int(val) <= _MAX_VALID_DATE_MS


def _is_valid_modified_tile_coord_key(key) -> bool:
    if not isinstance(key, str) or not _COORD_KEY_RE.match(key):
        return False
    x_str, y_str = key.split(",", 1)
    try:
        x, y = int(x_str), int(y_str)
    except ValueError:
        return False
    return -_MAX_SAFE_INT <= x <= _MAX_SAFE_INT and -_MAX_SAFE_INT <= y <= _MAX_SAFE_INT


def _is_valid_modified_tile_patch(patch) -> bool:
    if not isinstance(patch, dict):
        return False

    # MT-01 / P1-05 / v3.2.3 山体补丁与 browser world.js 100% 同源校验：
    # rock 仅允许 None 或含 _VALID_ROCK_TYPES（含 coal_seam）白名单 type + 有限非负 hp + 有限正数 maxHp (> 0) + 可选正整数 drillReserves 的纯字典
    if "rock" in patch:
        rock = patch["rock"]
        if rock is not None:
            if not isinstance(rock, dict):
                return False
            rtype = rock.get("type")
            if not isinstance(rtype, str) or rtype not in _VALID_ROCK_TYPES:
                return False
            rhp = rock.get("hp")
            rmax = rock.get("maxHp")
            if not _is_strict_nonneg_num(rhp):
                return False
            if not _is_strict_finite_num(rmax) or rmax <= 0:
                return False
            # #18 钻机山岩储量强校验：若存在必须为正有限安全整数（严拒 None/0/负数/小数/字符串/布尔）
            if "drillReserves" in rock:
                dr = rock["drillReserves"]
                if not _is_json_int(dr) or int(dr) <= 0:
                    return False

    # #15 已采掘矿脉类型校验：若存在且非 None 必须属于 _VALID_ROCK_TYPES（与 world.js 100% 同源）
    if "minedRockType" in patch and patch["minedRockType"] is not None:
        mrt = patch["minedRockType"]
        if not isinstance(mrt, str) or mrt not in _VALID_ROCK_TYPES:
            return False

    # #18 顶层可选 drillReserves 同步按正有限安全整数校验（与 world.js 100% 同源）
    if "drillReserves" in patch and patch["drillReserves"] is not None:
        pdr = patch["drillReserves"]
        if not _is_json_int(pdr) or int(pdr) <= 0:
            return False

    # v3.0 地形字段校验（完整涵盖 3 种永久改造地形：glassed_crater / reclaimed_land / spirit_rift）
    if "ground" in patch:
        if not isinstance(patch["ground"], str) or patch["ground"] not in _VALID_TERRAINS:
            return False

    # P1-05 & v3.0 布尔字段严格校验（严拒 0/1/"no" 等隐式真值）
    for bf in ("overheadMountain", "isMountainPass", "subterraneanSpring", "artificialRock", "terraformed"):
        if bf in patch and not isinstance(patch[bf], bool):
            return False

    # v3.0 多格巨构/坠骸占位校验（与 world.js / game.js 100% 同源）
    if "megaFootprint" in patch and patch["megaFootprint"] is not None:
        fp = patch["megaFootprint"]
        if not isinstance(fp, dict):
            return False
        fid = fp.get("id")
        if not isinstance(fid, str) or not fid.strip() or len(fid) > 120:
            return False
        if not _is_json_int(fp.get("anchorTx")) or not _is_json_int(fp.get("anchorTy")):
            return False
        if "solid" in fp and not isinstance(fp["solid"], bool):
            return False

    # v3.3.1 真多格建筑占位校验（与 #454 js/world.js 100% 同源）
    for dim_key in ("bWidth", "bHeight"):
        if dim_key in patch and patch[dim_key] is not None:
            dv = patch[dim_key]
            if not _is_json_int(dv) or int(dv) < 1 or int(dv) > 8:
                return False

    if "buildingPartOf" in patch and patch["buildingPartOf"] is not None:
        bp = patch["buildingPartOf"]
        if not isinstance(bp, dict):
            return False
        if any(k in _FORBIDDEN_JSON_KEYS for k in bp):
            return False
        if not _is_json_int(bp.get("ox")) or not _is_json_int(bp.get("oy")):
            return False
        bid = bp.get("id")
        if not isinstance(bid, str) or len(bid) == 0 or len(bid) > 80:
            return False

    # v3.1.1 补给箱地表挂载校验（与 world.js 100% 同源）
    if "supplyCrate" in patch and patch["supplyCrate"] is not None:
        if not isinstance(patch["supplyCrate"], dict):
            return False

    return True


def _is_valid_ecology_section(eco) -> bool:
    if eco is None:
        return True
    if not isinstance(eco, dict):
        return False
    if "version" in eco and (not _is_strict_nonneg_int(eco["version"]) or int(eco["version"]) < 1 or int(eco["version"]) > _MAX_SCHEMA_VERSION):
        return False
    if "totalMineEvents" in eco and (not _is_strict_nonneg_int(eco["totalMineEvents"]) or int(eco["totalMineEvents"]) > 100_000_000):
        return False
    if "totalOverclockSec" in eco and (not _is_strict_nonneg_num(eco["totalOverclockSec"]) or eco["totalOverclockSec"] > 1_000_000_000):
        return False
    if "springDisturbed" in eco and not isinstance(eco["springDisturbed"], bool):
        return False

    if "history" in eco:
        if not isinstance(eco["history"], list) or len(eco["history"]) > 200:
            return False
        for item in eco["history"]:
            if not isinstance(item, dict):
                return False
            if "day" in item and (not _is_strict_nonneg_num(item["day"]) or item["day"] > 10_000_000):
                return False
            if "delta" in item and not _is_optional_finite_num(item["delta"]):
                return False
            if "kind" in item and (not isinstance(item["kind"], str) or len(item["kind"]) > 120):
                return False
            for sk in ("basinId", "guardianId", "source", "encounterId", "reason"):
                if sk in item and item[sk] is not None and (not isinstance(item[sk], str) or len(item[sk]) > 120):
                    return False
            if "resolution" in item and item["resolution"] is not None:
                if not isinstance(item["resolution"], str) or item["resolution"] not in _VALID_GUARDIAN_RESOLUTIONS:
                    return False

    if "activeEncounter" in eco and eco["activeEncounter"] is not None:
        enc = eco["activeEncounter"]
        if not isinstance(enc, dict):
            return False
        if "source" in enc and (not isinstance(enc["source"], str) or len(enc["source"]) > 80):
            return False
        for sf in ("basinId", "guardianId", "encounterId"):
            if sf in enc and enc[sf] is not None and (not isinstance(enc[sf], str) or len(enc[sf]) > 120):
                return False
        if "entityId" in enc and not _is_optional_id(enc["entityId"]):
            return False
        if "startedDay" in enc and (not _is_strict_nonneg_int(enc["startedDay"]) or int(enc["startedDay"]) < 1 or int(enc["startedDay"]) > 10_000_000):
            return False
        if "tremorTimer" in enc and (not _is_strict_nonneg_num(enc["tremorTimer"]) or enc["tremorTimer"] > 120):
            return False
        for nf in ("tx", "ty"):
            if nf in enc and not _is_optional_finite_num(enc[nf]):
                return False

    if "basins" in eco:
        if not isinstance(eco["basins"], dict):
            return False
        for b in eco["basins"].values():
            if not isinstance(b, dict):
                return False
            for nf in ("waterBalance", "forestHealth", "spiritualEnergy", "disturbance", "temperature"):
                if nf in b and (not _is_strict_finite_num(b[nf]) or b[nf] < -100 or b[nf] > 200):
                    return False
            if "eventCount" in b and (not _is_strict_nonneg_int(b["eventCount"]) or int(b["eventCount"]) > 10_000_000):
                return False
            for onf in ("resolvedDay", "lastAwakenedDay"):
                if onf in b and b[onf] is not None and (not _is_strict_nonneg_int(b[onf]) or int(b[onf]) < 1 or int(b[onf]) > 10_000_000):
                    return False
            if "guardianState" in b and (not isinstance(b["guardianState"], str) or b["guardianState"] not in _VALID_GUARDIAN_STATES):
                return False
            if "guardianResolution" in b and b["guardianResolution"] is not None:
                if not isinstance(b["guardianResolution"], str) or b["guardianResolution"] not in _VALID_GUARDIAN_RESOLUTIONS:
                    return False
            for osf in ("id", "guardianId", "activeEncounterId", "resolvedEncounterId"):
                if osf in b and b[osf] is not None and (not isinstance(b[osf], str) or len(b[osf]) > 120):
                    return False

    return True


def _is_valid_pass_siege_section(ps) -> bool:
    if ps is None:
        return True
    if not isinstance(ps, dict):
        return False
    if "totalSiegesWon" in ps and not _is_strict_nonneg_int(ps["totalSiegesWon"]):
        return False
    if "totalSiegesTriggered" in ps and not _is_strict_nonneg_int(ps["totalSiegesTriggered"]):
        return False
    for onf in ("lastAutoSiegeDay", "lastTollDay"):
        if onf in ps and not _is_optional_finite_num(ps[onf]):
            return False

    if "passes" in ps and ps["passes"] is not None:
        if not isinstance(ps["passes"], dict):
            return False
        for p in ps["passes"].values():
            if p is None:
                continue
            if not isinstance(p, dict):
                return False
            for nf in ("victories", "breaches", "morale", "rebuildingUntilDay"):
                if nf in p and not _is_strict_nonneg_num(p[nf]):
                    return False
            for onf in ("lastSiegeDay", "lastTollDay"):
                if onf in p and not _is_optional_finite_num(p[onf]):
                    return False
            if "commanderId" in p and not _is_optional_id(p["commanderId"]):
                return False
            for osf in ("id", "baseName", "customName", "namedFor", "commanderLifeId", "commanderName"):
                if osf in p and not _is_optional_str(p[osf]):
                    return False

    if "southPassSlice" in ps and ps["southPassSlice"] is not None:
        sp = ps["southPassSlice"]
        if not isinstance(sp, dict):
            return False
        if "status" in sp and sp["status"] is not None and (not isinstance(sp["status"], str) or sp["status"] not in _VALID_SLICE_STATUSES):
            return False
        if "choice" in sp and sp["choice"] is not None and (not isinstance(sp["choice"], str) or sp["choice"] not in _VALID_SLICE_CHOICES):
            return False
        if "outcome" in sp and sp["outcome"] is not None and (not isinstance(sp["outcome"], str) or sp["outcome"] not in _VALID_SLICE_OUTCOMES):
            return False
        if "refugeesSaved" in sp and not _is_strict_nonneg_num(sp["refugeesSaved"]):
            return False
        for onf in ("triggeredDay", "resolvedDay"):
            if onf in sp and not _is_optional_finite_num(sp[onf]):
                return False
        if "chronicleLogged" in sp and not isinstance(sp["chronicleLogged"], bool):
            return False
        if "guardianOwned" in sp and not isinstance(sp["guardianOwned"], bool):
            return False
        if "commanderId" in sp and not _is_optional_id(sp["commanderId"]):
            return False
        for osf in ("commanderName", "waveTag", "namedPass", "pendingNamedPass", "guardianEncounterId"):
            if osf in sp and not _is_optional_str(sp[osf]):
                return False

    if "activeSiege" in ps and ps["activeSiege"] is not None:
        ase = ps["activeSiege"]
        if not isinstance(ase, dict):
            return False
        if not isinstance(ase.get("passId"), str) or ase["passId"] not in _VALID_PASS_IDS:
            return False
        if not isinstance(ase.get("phase"), str) or ase["phase"] not in _VALID_SIEGE_PHASES:
            return False
        if "outcome" in ase and ase["outcome"] is not None and ase["outcome"] not in ("victory", "breach"):
            return False
        for nf in ("desiredCount", "spawnedCount", "remaining", "kills", "wave", "maxWaves", "startedDay", "day", "enemyCount", "killedCount"):
            if nf in ase and not _is_strict_nonneg_int(ase[nf]):
                return False
        for nf in ("timer", "duration", "remainingSec", "elapsed", "phaseTimer", "assaultElapsed"):
            if nf in ase and ase[nf] is not None and not _is_strict_nonneg_num(ase[nf]):
                return False
        for bf in ("hasWarningBell", "isSouthPassSlice", "waveEnemiesSpawned"):
            if bf in ase and not isinstance(ase[bf], bool):
                return False
        for sf in ("tag", "passName", "commanderName", "status", "siegeId", "waveTag"):
            if sf in ase and not _is_optional_str(ase[sf]):
                return False

    return True


def _is_valid_traditions_section(tr) -> bool:
    if tr is None:
        return True
    if not isinstance(tr, dict):
        return False
    if "version" in tr and not _is_strict_finite_num(tr["version"]):
        return False
    if "_nextMemSeq" in tr and (not _is_strict_finite_num(tr["_nextMemSeq"]) or tr["_nextMemSeq"] < 1):
        return False

    for af in ("candidates", "active", "settledEncounterIds"):
        if af in tr:
            if not isinstance(tr[af], list):
                return False
            for v in tr[af]:
                if not isinstance(v, str):
                    return False

    if "memories" in tr:
        if not isinstance(tr["memories"], list):
            return False
        for m in tr["memories"]:
            if not isinstance(m, dict):
                return False
            if not isinstance(m.get("label"), str) or not m["label"].strip():
                return False
            for sf in ("id", "kind", "subjectName", "passId", "encounterId"):
                if sf in m and not _is_optional_str(m[sf]):
                    return False
            if "subjectId" in m and not _is_optional_id(m["subjectId"]):
                return False
            if "witnessIds" in m:
                if not isinstance(m["witnessIds"], list):
                    return False
                for w in m["witnessIds"]:
                    if not (isinstance(w, str) or _is_strict_finite_num(w)):
                        return False
            if "location" in m:
                loc = m["location"]
                if not isinstance(loc, dict):
                    return False
                if "tx" in loc and not _is_strict_finite_num(loc["tx"]):
                    return False
                if "ty" in loc and not _is_strict_finite_num(loc["ty"]):
                    return False
            for nf in ("tx", "ty", "x", "y", "day", "year", "seq", "intensity"):
                if nf in m and not _is_strict_finite_num(m[nf]):
                    return False

    if "counters" in tr:
        if not isinstance(tr["counters"], dict):
            return False
        for val in tr["counters"].values():
            if not _is_strict_nonneg_num(val):
                return False

    if "adoptedMeta" in tr:
        if not isinstance(tr["adoptedMeta"], dict):
            return False
        for m in tr["adoptedMeta"].values():
            if not isinstance(m, dict):
                return False
            for nf in ("adoptedDay", "adoptedYear", "violations"):
                if nf in m and not _is_strict_finite_num(m[nf]):
                    return False

    return True


def _is_valid_anatomy_section(an) -> bool:
    if an is None:
        return True
    if not isinstance(an, dict) or not _is_safe_json_subtree(an):
        return False
    if "v" in an and (not _is_strict_nonneg_int(an["v"]) or int(an["v"]) < 1 or int(an["v"]) > _MAX_SCHEMA_VERSION):
        return False

    if "parts" in an:
        if not isinstance(an["parts"], dict):
            return False
        for k in _VALID_ANATOMY_PARTS:
            if k in an["parts"] and (not _is_strict_finite_num(an["parts"][k]) or an["parts"][k] < 0 or an["parts"][k] > 100):
                return False

    if "conditions" in an:
        if not isinstance(an["conditions"], list):
            return False
        for c in an["conditions"]:
            if not isinstance(c, dict):
                return False
            if not isinstance(c.get("id"), str) or c["id"] not in _VALID_ANATOMY_CONDITIONS:
                return False
            if "part" in c and (not isinstance(c["part"], str) or c["part"] not in _VALID_ANATOMY_PARTS):
                return False
            if "severity" in c and (not _is_strict_finite_num(c["severity"]) or c["severity"] < 0 or c["severity"] > 100):
                return False
            if "timer" in c and not _is_strict_nonneg_num(c["timer"]):
                return False

    if "implants" in an:
        if not isinstance(an["implants"], list):
            return False
        for item in an["implants"]:
            if isinstance(item, str):
                if item not in _VALID_BIONIC_IDS:
                    return False
            elif isinstance(item, dict):
                if not isinstance(item.get("id"), str) or item["id"] not in _VALID_BIONIC_IDS:
                    return False
                if "active" in item and not isinstance(item["active"], bool):
                    return False
                if "cooldown" in item and not _is_strict_nonneg_num(item["cooldown"]):
                    return False
            else:
                return False

    if "mutations" in an:
        if not isinstance(an["mutations"], list):
            return False
        used_branches = set()
        for mid in an["mutations"]:
            if not isinstance(mid, str) or mid not in _MUTATION_BRANCH_MAP:
                return False
            br = _MUTATION_BRANCH_MAP[mid]
            if br in used_branches:
                return False
            used_branches.add(br)

    if "heat" in an and (not _is_strict_finite_num(an["heat"]) or an["heat"] < 0 or an["heat"] > 100):
        return False
    if "energy" in an and (not _is_strict_finite_num(an["energy"]) or an["energy"] < 0 or an["energy"] > 200):
        return False
    return True


def _is_valid_scavenge_mod_section(sm) -> bool:
    if sm is None:
        return True
    if not isinstance(sm, dict) or not _is_safe_json_subtree(sm):
        return False
    if "v" in sm and (not _is_strict_nonneg_int(sm["v"]) or int(sm["v"]) < 1 or int(sm["v"]) > _MAX_SCHEMA_VERSION):
        return False

    if "modsByEquip" in sm:
        if not isinstance(sm["modsByEquip"], dict):
            return False
        for mlist in sm["modsByEquip"].values():
            if not isinstance(mlist, list):
                return False
            used_slots = set()
            for mid in mlist:
                if not isinstance(mid, str) or mid not in _WEAPON_MOD_SLOT_MAP:
                    return False
                slot = _WEAPON_MOD_SLOT_MAP[mid]
                if slot in used_slots:
                    return False
                used_slots.add(slot)

    if "magazines" in sm:
        if not isinstance(sm["magazines"], dict):
            return False
        for cnt in sm["magazines"].values():
            if not _is_strict_nonneg_int(cnt) or int(cnt) > 200:
                return False

    if "completedSources" in sm:
        if not isinstance(sm["completedSources"], list):
            return False
        for s in sm["completedSources"]:
            if not isinstance(s, str) or len(s) == 0 or len(s) > 80:
                return False

    if "investigations" in sm:
        if not isinstance(sm["investigations"], list):
            return False
        for iv in sm["investigations"]:
            if not isinstance(iv, dict) or not _is_strict_finite_num(iv.get("x")) or not _is_strict_finite_num(iv.get("y")):
                return False
            if "source" in iv and not isinstance(iv["source"], str):
                return False
            if "count" in iv and not _is_strict_nonneg_num(iv["count"]):
                return False
            if "ttl" in iv and not _is_strict_nonneg_num(iv["ttl"]):
                return False

    if "pendingSounds" in sm:
        if not isinstance(sm["pendingSounds"], list):
            return False
        for ps in sm["pendingSounds"]:
            if not isinstance(ps, dict) or not _is_strict_finite_num(ps.get("x")) or not _is_strict_finite_num(ps.get("y")):
                return False

    return True


def _is_valid_vehicles_section(vh) -> bool:
    if vh is None:
        return True
    if not isinstance(vh, dict) or not _is_safe_json_subtree(vh):
        return False
    if "v" in vh and (not _is_strict_nonneg_int(vh["v"]) or int(vh["v"]) < 1 or int(vh["v"]) > 10):
        return False
    if "activeVehicleId" in vh and vh["activeVehicleId"] is not None and not isinstance(vh["activeVehicleId"], str):
        return False
    if "nextVehicleSeq" in vh and (not _is_strict_nonneg_int(vh["nextVehicleSeq"]) or int(vh["nextVehicleSeq"]) < 1):
        return False

    if "vehicles" in vh:
        if not isinstance(vh["vehicles"], list) or len(vh["vehicles"]) > 8:
            return False
        id_set = set()
        for v in vh["vehicles"]:
            if not isinstance(v, dict):
                return False
            vid = v.get("id")
            if not isinstance(vid, str) or not vid or len(vid) > 48 or vid in _FORBIDDEN_JSON_KEYS or vid in id_set:
                return False
            id_set.add(vid)
            gsize = v.get("gridSize")
            if not _is_strict_nonneg_int(gsize) or int(gsize) < 3 or int(gsize) > 5:
                return False
            gsize_i = int(gsize)
            if not (_is_strict_finite_num(v.get("x")) and _is_strict_finite_num(v.get("y")) and _is_strict_finite_num(v.get("angle"))):
                return False
            if "energy" in v and not _is_strict_nonneg_num(v["energy"]):
                return False
            if "lightsOn" in v and not isinstance(v["lightsOn"], bool):
                return False
            if "turretsOn" in v and not isinstance(v["turretsOn"], bool):
                return False
            if "gunnerPeerId" in v and v["gunnerPeerId"] is not None:
                gp = v["gunnerPeerId"]
                if not isinstance(gp, str) or len(gp) > 48 or gp in _FORBIDDEN_JSON_KEYS:
                    return False
            if "gunnerName" in v and v["gunnerName"] is not None:
                if not isinstance(v["gunnerName"], str) or len(v["gunnerName"]) > 32:
                    return False
            if "gunnerAimAngle" in v and not _is_strict_finite_num(v["gunnerAimAngle"]):
                return False
            parts = v.get("parts")
            if not isinstance(parts, dict):
                return False
            for k, cell in parts.items():
                m = _CELL_KEY_RE.match(k) if isinstance(k, str) else None
                if not m:
                    return False
                gx_i, gy_i = int(m.group(1)), int(m.group(2))
                if gx_i >= gsize_i or gy_i >= gsize_i:
                    return False
                if not isinstance(cell, dict) or not isinstance(cell.get("partId"), str) or cell["partId"] not in _VALID_VEHICLE_PARTS:
                    return False
                if "hp" in cell and not _is_strict_nonneg_num(cell["hp"]):
                    return False
                if "roofPartId" in cell and (not isinstance(cell["roofPartId"], str) or cell["roofPartId"] not in _VALID_ROOF_PARTS):
                    return False
                if "paidFree" in cell and not isinstance(cell["paidFree"], bool):
                    return False
                if "roofPaidFree" in cell and not isinstance(cell["roofPaidFree"], bool):
                    return False
                if "paidItem" in cell and (not isinstance(cell["paidItem"], str) or not cell["paidItem"] or len(cell["paidItem"]) > 48 or cell["paidItem"] in _FORBIDDEN_JSON_KEYS):
                    return False
                if "roofPaidItem" in cell and (not isinstance(cell["roofPaidItem"], str) or not cell["roofPaidItem"] or len(cell["roofPaidItem"]) > 48 or cell["roofPaidItem"] in _FORBIDDEN_JSON_KEYS):
                    return False
            if "cargo" in v:
                cargo = v["cargo"]
                if not isinstance(cargo, dict) or len(cargo) > 64:
                    return False
                for ik, q in cargo.items():
                    if not isinstance(ik, str) or ik in _FORBIDDEN_JSON_KEYS or len(ik) > 48:
                        return False
                    if not _is_strict_nonneg_int(q) or int(q) > 999999:
                        return False

    if "orbitalShip" in vh and vh["orbitalShip"] is not None:
        os_obj = vh["orbitalShip"]
        if not isinstance(os_obj, dict):
            return False
        if "unlocked" in os_obj and not isinstance(os_obj["unlocked"], bool):
            return False
        if "hoveringContinent" in os_obj and not isinstance(os_obj["hoveringContinent"], bool):
            return False
        if "starterBundleGranted" in os_obj and not isinstance(os_obj["starterBundleGranted"], bool):
            return False
        grid_w = os_obj.get("gridW", 5)
        grid_h = os_obj.get("gridH", 5)
        if not _is_strict_nonneg_int(grid_w) or int(grid_w) < 5 or int(grid_w) > 7 or not _is_strict_nonneg_int(grid_h) or int(grid_h) != 5:
            return False
        gw_i, gh_i = int(grid_w), int(grid_h)
        for nk in ("scaleIndex", "launchesReceived", "warps", "lastDailyTickDay"):
            if nk in os_obj and not _is_strict_nonneg_int(os_obj[nk]):
                return False
        for fk in ("lanceCd", "dropPodCd"):
            if fk in os_obj and not _is_strict_nonneg_num(os_obj[fk]):
                return False
        if "modules" in os_obj:
            if not isinstance(os_obj["modules"], dict):
                return False
            for k, cell in os_obj["modules"].items():
                m = _CELL_KEY_RE.match(k) if isinstance(k, str) else None
                if not m:
                    return False
                gx_i, gy_i = int(m.group(1)), int(m.group(2))
                if gx_i >= gw_i or gy_i >= gh_i:
                    return False
                if not isinstance(cell, dict) or not isinstance(cell.get("moduleId"), str) or cell["moduleId"] not in _VALID_ORBITAL_MODULES:
                    return False
                if "hp" in cell and not _is_strict_nonneg_num(cell["hp"]):
                    return False
        if "orbitStock" in os_obj:
            if not isinstance(os_obj["orbitStock"], dict):
                return False
            for mid, q in os_obj["orbitStock"].items():
                if mid not in _VALID_ORBITAL_MODULES or not _is_strict_nonneg_int(q) or int(q) > 9999:
                    return False
        if "crewIds" in os_obj and not isinstance(os_obj["crewIds"], list):
            return False

    if "stats" in vh and vh["stats"] is not None:
        if not isinstance(vh["stats"], dict):
            return False
        for sk in ("vehiclesBuilt", "totalDrivenSec", "ramKills", "ramHits", "turretKills", "gunnerShots", "orbitalStrikes", "dropPodsSent"):
            if sk in vh["stats"]:
                if sk in _VEHICLE_INT_STAT_KEYS:
                    if not _is_strict_nonneg_int(vh["stats"][sk]):
                        return False
                elif not _is_strict_nonneg_num(vh["stats"][sk]):
                    return False

    return True


def _rects_overlap(ax1: int, ay1: int, w1: int, h1: int, ax2: int, ay2: int, w2: int, h2: int) -> bool:
    return ax1 < ax2 + w2 and ax1 + w1 > ax2 and ay1 < ay2 + h2 and ay1 + h1 > ay2


def _is_valid_megastructures_section(ms) -> bool:
    if ms is None:
        return True
    if not isinstance(ms, dict) or not _is_safe_json_subtree(ms):
        return False
    if "version" in ms and (not _is_strict_nonneg_int(ms["version"]) or int(ms["version"]) < 1 or int(ms["version"]) > _MAX_SCHEMA_VERSION):
        return False
    if "nextSeq" in ms and (not _is_strict_nonneg_int(ms["nextSeq"]) or int(ms["nextSeq"]) < 1 or int(ms["nextSeq"]) > 10_000_000):
        return False
    for ck in ("totalLaunches", "totalShotsFired", "totalIntercepts", "totalWrecksSalvaged"):
        if ck in ms and (not _is_strict_nonneg_int(ms[ck]) or int(ms[ck]) > 10_000_000):
            return False
    if "commissionedHistory" in ms:
        if not isinstance(ms["commissionedHistory"], dict):
            return False
        for k, v in ms["commissionedHistory"].items():
            if k in _VALID_MEGASTRUCTURE_KINDS and not isinstance(v, bool):
                return False
    occupied_rects = []
    struct_ids = set()
    if "structures" in ms:
        if not isinstance(ms["structures"], list) or len(ms["structures"]) > 64:
            return False
        for m in ms["structures"]:
            if not isinstance(m, dict):
                return False
            mid = m.get("id")
            if not isinstance(mid, str) or len(mid) == 0 or len(mid) > 120 or mid in struct_ids:
                return False
            struct_ids.add(mid)
            if not isinstance(m.get("kind"), str) or m["kind"] not in _VALID_MEGASTRUCTURE_KINDS:
                return False
            if not _is_json_int(m.get("anchorTx")) or not _is_json_int(m.get("anchorTy")):
                return False
            def_w, def_h = _MEGASTRUCTURE_DEFAULT_DIMS.get(m["kind"], (3, 3))
            w_val = m["width"] if "width" in m else def_w
            h_val = m["height"] if "height" in m else def_h
            if not _is_strict_nonneg_int(w_val) or int(w_val) < 1 or int(w_val) > 9:
                return False
            if not _is_strict_nonneg_int(h_val) or int(h_val) < 1 or int(h_val) > 9:
                return False
            if not _is_strict_nonneg_int(m.get("stage")) or int(m["stage"]) < 1 or int(m["stage"]) > 3:
                return False
            if "stageWorkDone" in m and (not _is_strict_nonneg_num(m["stageWorkDone"]) or m["stageWorkDone"] > 100_000):
                return False
            if "stageProgress" in m and (not _is_strict_nonneg_num(m["stageProgress"]) or m["stageProgress"] > 1.01):
                return False
            if not isinstance(m.get("commissioned"), bool):
                return False
            if m["commissioned"] is True and int(m["stage"]) < 3:
                return False
            if not _is_strict_nonneg_num(m.get("hp")) or m["hp"] > 10_000_000:
                return False
            if not _is_strict_finite_num(m.get("maxHp")) or m["maxHp"] <= 0 or m["maxHp"] > 10_000_000:
                return False
            if "charge" in m and (not _is_strict_nonneg_num(m["charge"]) or m["charge"] > 100_000):
                return False
            if "shieldCharge" in m and (not _is_strict_nonneg_num(m["shieldCharge"]) or m["shieldCharge"] > 1_000_000):
                return False
            if "launchesCount" in m and (not _is_strict_nonneg_int(m["launchesCount"]) or int(m["launchesCount"]) > 1_000_000):
                return False
            if "createdDay" in m and (not _is_strict_nonneg_int(m["createdDay"]) or int(m["createdDay"]) < 1 or int(m["createdDay"]) > 10_000_000):
                return False
            if "commissionedDay" in m and m["commissionedDay"] is not None:
                if not _is_strict_nonneg_int(m["commissionedDay"]) or int(m["commissionedDay"]) < 1 or int(m["commissionedDay"]) > 10_000_000:
                    return False
            if "rocketPayload" in m and m["rocketPayload"] is not None:
                if not isinstance(m["rocketPayload"], dict):
                    return False
                for pk, pv in m["rocketPayload"].items():
                    if not isinstance(pk, str) or len(pk) == 0 or not _is_strict_nonneg_int(pv) or int(pv) > 100_000:
                        return False
            if m["hp"] > 0:
                ax_i, ay_i, w_i, h_i = int(m["anchorTx"]), int(m["anchorTy"]), int(w_val), int(h_val)
                for r_ax, r_ay, r_w, r_h in occupied_rects:
                    if _rects_overlap(ax_i, ay_i, w_i, h_i, r_ax, r_ay, r_w, r_h):
                        return False
                occupied_rects.append((ax_i, ay_i, w_i, h_i))
    wreck_ids = set()
    if "wrecks" in ms:
        if not isinstance(ms["wrecks"], list) or len(ms["wrecks"]) > 64:
            return False
        for w in ms["wrecks"]:
            if not isinstance(w, dict):
                return False
            wid = w.get("id")
            if not isinstance(wid, str) or len(wid) == 0 or len(wid) > 120 or wid in wreck_ids or wid in struct_ids:
                return False
            wreck_ids.add(wid)
            if "name" in w and (not isinstance(w["name"], str) or len(w["name"]) > 80):
                return False
            if not _is_json_int(w.get("anchorTx")) or not _is_json_int(w.get("anchorTy")):
                return False
            if "width" in w and (not _is_strict_nonneg_int(w["width"]) or int(w["width"]) < 1 or int(w["width"]) > 9):
                return False
            if "height" in w and (not _is_strict_nonneg_int(w["height"]) or int(w["height"]) < 1 or int(w["height"]) > 9):
                return False
            if not _is_strict_nonneg_int(w.get("stagesRemaining")) or int(w["stagesRemaining"]) > 10:
                return False
            if "burnTimer" in w and (not _is_strict_nonneg_num(w["burnTimer"]) or w["burnTimer"] > 100_000):
                return False
            if not isinstance(w.get("salvaged"), bool):
                return False
            if not w["salvaged"]:
                ax_i, ay_i = int(w["anchorTx"]), int(w["anchorTy"])
                ww_i = int(w["width"]) if "width" in w else 3
                wh_i = int(w["height"]) if "height" in w else 3
                for r_ax, r_ay, r_w, r_h in occupied_rects:
                    if _rects_overlap(ax_i, ay_i, ww_i, wh_i, r_ax, r_ay, r_w, r_h):
                        return False
                occupied_rects.append((ax_i, ay_i, ww_i, wh_i))
    if "pendingLaunches" in ms:
        if not isinstance(ms["pendingLaunches"], list) or len(ms["pendingLaunches"]) > 64:
            return False
        launch_ids = set()
        for pl in ms["pendingLaunches"]:
            if not isinstance(pl, dict):
                return False
            lid = pl.get("launchId")
            if not isinstance(lid, str) or len(lid) == 0 or len(lid) > 120 or lid in launch_ids:
                return False
            launch_ids.add(lid)
            sid = pl.get("starportId")
            if not isinstance(sid, str) or len(sid) == 0 or len(sid) > 120:
                return False
            if not isinstance(pl.get("payload"), dict):
                return False
            for pk, pv in pl["payload"].items():
                if not isinstance(pk, str) or pk not in _VALID_ROCKET_PAYLOAD_KEYS or not _is_strict_nonneg_int(pv) or int(pv) > 100_000:
                    return False
            if not _is_strict_nonneg_num(pl.get("remainingTime")) or pl["remainingTime"] > 600:
                return False
            if "duration" in pl and (not _is_strict_finite_num(pl["duration"]) or pl["duration"] <= 0 or pl["duration"] > 600):
                return False
            if not isinstance(pl.get("delivered"), bool):
                return False
    if "deliveredLaunchIds" in ms:
        if not isinstance(ms["deliveredLaunchIds"], list) or len(ms["deliveredLaunchIds"]) > 200:
            return False
        for lid in ms["deliveredLaunchIds"]:
            if not isinstance(lid, str) or len(lid) == 0 or len(lid) > 120:
                return False
    if "orbitalPayloadInbox" in ms:
        if not isinstance(ms["orbitalPayloadInbox"], list) or len(ms["orbitalPayloadInbox"]) > 100:
            return False
        for row in ms["orbitalPayloadInbox"]:
            if not isinstance(row, dict) or not isinstance(row.get("payload"), dict):
                return False
            for pv in row["payload"].values():
                if not _is_strict_nonneg_int(pv) or int(pv) > 100_000:
                    return False
    return True


def _is_valid_orbital_descent_section(od) -> bool:
    if od is None:
        return True
    if not isinstance(od, dict) or not _is_safe_json_subtree(od):
        return False
    if "schemaVersion" in od and (not _is_strict_nonneg_int(od["schemaVersion"]) or int(od["schemaVersion"]) < 1 or int(od["schemaVersion"]) > 10):
        return False
    if "active" in od and not isinstance(od["active"], bool):
        return False
    if "encounterId" in od and od["encounterId"] is not None and not isinstance(od["encounterId"], str):
        return False
    if "phase" in od and (not isinstance(od["phase"], str) or od["phase"] not in _VALID_ORBITAL_PHASES):
        return False
    if "outcome" in od and od["outcome"] is not None and od["outcome"] not in ("victory", "retreat"):
        return False
    if "vanguardDefeated" in od and not isinstance(od["vanguardDefeated"], bool):
        return False
    if "elapsed" in od and (not _is_strict_nonneg_num(od["elapsed"]) or od["elapsed"] > 10_000_000):
        return False
    if "severity" in od and (not _is_strict_nonneg_int(od["severity"]) or int(od["severity"]) < 1 or int(od["severity"]) > 3):
        return False
    if "auroraIntensity" in od and (not _is_strict_nonneg_num(od["auroraIntensity"]) or od["auroraIntensity"] > 1):
        return False
    if "eclipseAlpha" in od and (not _is_strict_nonneg_num(od["eclipseAlpha"]) or od["eclipseAlpha"] > 1):
        return False
    if "skyTint" in od and not isinstance(od["skyTint"], str):
        return False
    if "_prevAudioMood" in od and od["_prevAudioMood"] is not None and not isinstance(od["_prevAudioMood"], str):
        return False
    for list_key in ("ships", "strikes", "counterBeams", "dropPods", "fallingWrecks"):
        if list_key in od:
            if not isinstance(od[list_key], list):
                return False
            for item in od[list_key]:
                if not isinstance(item, dict):
                    return False
    if "edictCooldowns" in od:
        if not isinstance(od["edictCooldowns"], dict):
            return False
        for v in od["edictCooldowns"].values():
            if not _is_strict_nonneg_num(v) or v > 3600:
                return False
    if "stats" in od:
        if not isinstance(od["stats"], dict):
            return False
        for v in od["stats"].values():
            if not _is_strict_nonneg_int(v) or int(v) > 10_000_000:
                return False
    for cd_key in ("_nextStrikeCd", "_nextDropPodCd", "_nextRailcannonCd", "_nextAllySupportCd"):
        if cd_key in od and not _is_strict_nonneg_num(od[cd_key]):
            return False
    if "_nextId" in od and (not _is_strict_nonneg_int(od["_nextId"]) or int(od["_nextId"]) < 1):
        return False
    return True


def _is_valid_raid_director_section(rd) -> bool:
    if rd is None:
        return True
    if not isinstance(rd, dict) or not _is_safe_json_subtree(rd):
        return False
    if "version" in rd and rd["version"] is not None and (not _is_strict_nonneg_int(rd["version"]) or int(rd["version"]) < 1 or int(rd["version"]) > _MAX_SCHEMA_VERSION):
        return False
    if "threatScore" in rd and rd["threatScore"] is not None and (not _is_strict_nonneg_num(rd["threatScore"]) or rd["threatScore"] > 1_000_000):
        return False
    if "lastRaidDay" in rd and rd["lastRaidDay"] is not None and (not _is_strict_nonneg_int(rd["lastRaidDay"]) or int(rd["lastRaidDay"]) < 1 or int(rd["lastRaidDay"]) > 1_000_000):
        return False
    if "lastOffworldResolveDay" in rd and rd["lastOffworldResolveDay"] is not None and (not _is_strict_nonneg_int(rd["lastOffworldResolveDay"]) or int(rd["lastOffworldResolveDay"]) < 1 or int(rd["lastOffworldResolveDay"]) > 1_000_000):
        return False
    if "nextRaidDay" in rd and rd["nextRaidDay"] is not None and (not _is_strict_nonneg_int(rd["nextRaidDay"]) or int(rd["nextRaidDay"]) < 1 or int(rd["nextRaidDay"]) > 1_000_000):
        return False
    if "totalRaidsTriggered" in rd and rd["totalRaidsTriggered"] is not None and (not _is_strict_nonneg_int(rd["totalRaidsTriggered"]) or int(rd["totalRaidsTriggered"]) > 1_000_000):
        return False
    if "totalRaidsDefeated" in rd and rd["totalRaidsDefeated"] is not None and (not _is_strict_nonneg_int(rd["totalRaidsDefeated"]) or int(rd["totalRaidsDefeated"]) > 1_000_000):
        return False
    if "noiseHeat" in rd and rd["noiseHeat"] is not None and (not _is_strict_nonneg_num(rd["noiseHeat"]) or rd["noiseHeat"] > 200):
        return False
    if "lastRaidTactic" in rd and rd["lastRaidTactic"] is not None and (not isinstance(rd["lastRaidTactic"], str) or rd["lastRaidTactic"] not in _VALID_RAID_TACTICS):
        return False

    if "completedActs" in rd and rd["completedActs"] is not None:
        if not isinstance(rd["completedActs"], list) or len(rd["completedActs"]) > 16:
            return False
        for a in rd["completedActs"]:
            if not isinstance(a, str) or a not in _VALID_OFFWORLD_ACTS:
                return False

    if "activeRaid" in rd and rd["activeRaid"] is not None:
        r = rd["activeRaid"]
        if not isinstance(r, dict):
            return False
        if not isinstance(r.get("tactic"), str) or r["tactic"] not in _VALID_RAID_TACTICS:
            return False
        if "status" in r and r["status"] is not None and (not isinstance(r["status"], str) or r["status"] not in _VALID_RAID_STATUSES):
            return False
        if "passId" in r and r["passId"] is not None and (not isinstance(r["passId"], str) or r["passId"] not in _VALID_PASS_IDS):
            return False
        for sf in ("id", "name", "delegatedPassSiegeTag"):
            if sf in r and not _is_optional_str(r[sf]):
                return False
        if "day" in r and r["day"] is not None and (not _is_strict_nonneg_int(r["day"]) or int(r["day"]) < 1 or int(r["day"]) > 1_000_000):
            return False
        if "elapsed" in r and r["elapsed"] is not None and (not _is_strict_nonneg_num(r["elapsed"]) or r["elapsed"] > 36000):
            return False
        if "spawnedCount" in r and r["spawnedCount"] is not None and (not _is_strict_nonneg_int(r["spawnedCount"]) or int(r["spawnedCount"]) > 100):
            return False
        if "remaining" in r and r["remaining"] is not None and (not _is_strict_nonneg_int(r["remaining"]) or int(r["remaining"]) > 100):
            return False
        if "kills" in r and r["kills"] is not None and (not _is_strict_nonneg_int(r["kills"]) or int(r["kills"]) > 999):
            return False
        if "artilleryTimer" in r and r["artilleryTimer"] is not None and (not _is_strict_nonneg_num(r["artilleryTimer"]) or r["artilleryTimer"] > 60):
            return False
        if "sapperDigTimer" in r and r["sapperDigTimer"] is not None and (not _is_strict_nonneg_num(r["sapperDigTimer"]) or r["sapperDigTimer"] > 60):
            return False
        if "artilleryIds" in r and r["artilleryIds"] is not None:
            if not isinstance(r["artilleryIds"], list) or len(r["artilleryIds"]) > 32:
                return False
            for aid in r["artilleryIds"]:
                if isinstance(aid, str):
                    if not aid.strip():
                        return False
                elif not _is_strict_nonneg_int(aid):
                    return False
        if "dropPods" in r and r["dropPods"] is not None:
            if not isinstance(r["dropPods"], list) or len(r["dropPods"]) > 32:
                return False
            for p in r["dropPods"]:
                if not isinstance(p, dict):
                    return False
                if "id" in p and not _is_optional_str(p["id"]):
                    return False
                for nf in ("x", "y"):
                    if nf in p and p[nf] is not None and (not _is_strict_finite_num(p[nf]) or abs(p[nf]) > 1_000_000):
                        return False
                for tf in ("tx", "ty"):
                    if tf in p and p[tf] is not None and (not _is_json_int(p[tf]) or abs(int(p[tf])) > 100_000):
                        return False
                if "radius" in p and p["radius"] is not None and (not _is_strict_finite_num(p["radius"]) or p["radius"] < 8 or p["radius"] > 300):
                    return False
                if "timer" in p and p["timer"] is not None and (not _is_strict_nonneg_num(p["timer"]) or p["timer"] > 60):
                    return False
                if "maxTimer" in p and p["maxTimer"] is not None and (not _is_strict_finite_num(p["maxTimer"]) or p["maxTimer"] < 0.1 or p["maxTimer"] > 60):
                    return False
                if "scale" in p and p["scale"] is not None and (not _is_strict_finite_num(p["scale"]) or p["scale"] < 0.5 or p["scale"] > 10):
                    return False
                if "landed" in p and p["landed"] is not None and not isinstance(p["landed"], bool):
                    return False
                if "intercepted" in p and p["intercepted"] is not None and not isinstance(p["intercepted"], bool):
                    return False
                if "enemyKinds" in p:
                    if not isinstance(p["enemyKinds"], list) or len(p["enemyKinds"]) > 16:
                        return False
                    for ek in p["enemyKinds"]:
                        if not isinstance(ek, str) or not ek:
                            return False

    if "activeOffworld" in rd and rd["activeOffworld"] is not None:
        o = rd["activeOffworld"]
        if not isinstance(o, dict):
            return False
        if not isinstance(o.get("actId"), str) or o["actId"] not in _VALID_OFFWORLD_ACTS:
            return False
        if "status" in o and o["status"] is not None and (not isinstance(o["status"], str) or o["status"] not in _VALID_OFFWORLD_STATUSES):
            return False
        if "tag" in o and not _is_optional_str(o["tag"]):
            return False
        if "name" in o and not _is_optional_str(o["name"]):
            return False
        if "day" in o and o["day"] is not None and (not _is_strict_nonneg_int(o["day"]) or int(o["day"]) < 1 or int(o["day"]) > 1_000_000):
            return False
        if "elapsed" in o and o["elapsed"] is not None and (not _is_strict_nonneg_num(o["elapsed"]) or o["elapsed"] > 36000):
            return False
        if "spawnedCount" in o and o["spawnedCount"] is not None and (not _is_strict_nonneg_int(o["spawnedCount"]) or int(o["spawnedCount"]) > 100):
            return False
        if "remaining" in o and o["remaining"] is not None and (not _is_strict_nonneg_int(o["remaining"]) or int(o["remaining"]) > 100):
            return False
        if "linkedOrbitalDescent" in o and o["linkedOrbitalDescent"] is not None and not isinstance(o["linkedOrbitalDescent"], bool):
            return False
        if "probeSite" in o and o["probeSite"] is not None:
            ps = o["probeSite"]
            if not isinstance(ps, dict):
                return False
            for tf in ("tx", "ty"):
                if tf in ps and ps[tf] is not None and (not _is_json_int(ps[tf]) or abs(int(ps[tf])) > 100_000):
                    return False
            for nf in ("x", "y"):
                if nf in ps and ps[nf] is not None and (not _is_strict_finite_num(ps[nf]) or abs(ps[nf]) > 1_000_000):
                    return False
        if "orbitalScout" in o and o["orbitalScout"] is not None:
            sc = o["orbitalScout"]
            if not isinstance(sc, dict):
                return False
            for nf in ("hp", "shield", "maxShield"):
                if nf in sc and sc[nf] is not None and (not _is_strict_nonneg_num(sc[nf]) or sc[nf] > 100_000):
                    return False
            if "maxHp" in sc and sc["maxHp"] is not None and (not _is_strict_finite_num(sc["maxHp"]) or sc["maxHp"] < 1 or sc["maxHp"] > 100_000):
                return False
            for nf in ("orbitAngle", "orbitX", "orbitY"):
                if nf in sc and sc[nf] is not None and (not _is_strict_finite_num(sc[nf]) or abs(sc[nf]) > 1_000_000):
                    return False
            if "scanProgress" in sc and sc["scanProgress"] is not None and (not _is_strict_nonneg_num(sc["scanProgress"]) or sc["scanProgress"] > 100):
                return False
            if "railcannonCharge" in sc and sc["railcannonCharge"] is not None and (not _is_strict_nonneg_num(sc["railcannonCharge"]) or sc["railcannonCharge"] > 60):
                return False
            if "relayDisrupted" in sc and sc["relayDisrupted"] is not None and not isinstance(sc["relayDisrupted"], bool):
                return False
        if "vanguardFlagship" in o and o["vanguardFlagship"] is not None:
            vf = o["vanguardFlagship"]
            if not isinstance(vf, dict):
                return False
            for nf in ("hp", "shield", "maxShield"):
                if nf in vf and vf[nf] is not None and (not _is_strict_nonneg_num(vf[nf]) or vf[nf] > 1_000_000):
                    return False
            if "maxHp" in vf and vf["maxHp"] is not None and (not _is_strict_finite_num(vf["maxHp"]) or vf["maxHp"] < 1 or vf["maxHp"] > 1_000_000):
                return False
            if "railcannonCharge" in vf and vf["railcannonCharge"] is not None and (not _is_strict_nonneg_num(vf["railcannonCharge"]) or vf["railcannonCharge"] > 60):
                return False
            if "destroyed" in vf and vf["destroyed"] is not None and not isinstance(vf["destroyed"], bool):
                return False

    return True


def _is_valid_starter_crates_section(crates) -> bool:
    if crates is None:
        return True
    if not isinstance(crates, list) or not _is_safe_json_subtree(crates):
        return False
    seen_ids = set()
    for c in crates:
        if not isinstance(c, dict):
            return False
        cid = c.get("id")
        if not isinstance(cid, str) or not cid.strip() or len(cid) > 64 or cid in seen_ids:
            return False
        seen_ids.add(cid)
        if not _is_json_int(c.get("tx")) or not _is_json_int(c.get("ty")):
            return False
        if "x" in c and not _is_strict_finite_num(c["x"]):
            return False
        if "y" in c and not _is_strict_finite_num(c["y"]):
            return False
        if "opened" in c and not isinstance(c["opened"], bool):
            return False
        if "hp" in c and not _is_strict_nonneg_num(c["hp"]):
            return False
        if "maxHp" in c and (not _is_strict_finite_num(c["maxHp"]) or c["maxHp"] < 1):
            return False
        if "name" in c and not isinstance(c["name"], str):
            return False
        if "glowColor" in c and not isinstance(c["glowColor"], str):
            return False
        if len(seen_ids) >= 16:
            break
    return True


def _is_valid_expeditions_section(exp) -> bool:
    if exp is None:
        return True
    if not isinstance(exp, dict) or not _is_safe_json_subtree(exp):
        return False
    if "v" in exp and (not _is_strict_nonneg_int(exp["v"]) or int(exp["v"]) < 1 or int(exp["v"]) > 5):
        return False
    if "active" in exp and not isinstance(exp["active"], bool):
        return False
    if "runId" in exp and (not isinstance(exp["runId"], str) or len(exp["runId"]) > 64):
        return False
    if "tier" in exp and (not _is_strict_nonneg_int(exp["tier"]) or int(exp["tier"]) < 1 or int(exp["tier"]) > 10):
        return False
    max_waves = 4
    if "maxWaves" in exp:
        if not _is_strict_nonneg_int(exp["maxWaves"]) or int(exp["maxWaves"]) < 1 or int(exp["maxWaves"]) > 10:
            return False
        max_waves = int(exp["maxWaves"])
    if "wave" in exp and (not _is_strict_nonneg_int(exp["wave"]) or int(exp["wave"]) > max_waves):
        return False
    if "phase" in exp and (not isinstance(exp["phase"], str) or exp["phase"] not in _VALID_EXPEDITION_PHASES):
        return False
    if "elapsed" in exp and (not _is_strict_nonneg_num(exp["elapsed"]) or exp["elapsed"] > 86400):
        return False
    if "blessings" in exp:
        if not isinstance(exp["blessings"], list) or len(exp["blessings"]) > 32:
            return False
        for bid in exp["blessings"]:
            if not isinstance(bid, str) or bid not in _VALID_RIFT_BLESSINGS:
                return False
    if "pendingChoices" in exp:
        if not isinstance(exp["pendingChoices"], list) or len(exp["pendingChoices"]) > 6:
            return False
        for bid in exp["pendingChoices"]:
            if not isinstance(bid, str) or bid not in _VALID_RIFT_BLESSINGS:
                return False
    if "origin" in exp and exp["origin"] is not None:
        orig = exp["origin"]
        if not isinstance(orig, dict) or not _is_strict_finite_num(orig.get("x")) or not _is_strict_finite_num(orig.get("y")):
            return False
        if "layer" in orig and (not isinstance(orig["layer"], str) or orig["layer"] not in _VALID_EXPEDITION_ORIGIN_LAYERS):
            return False
    if "arenaCenter" in exp and exp["arenaCenter"] is not None:
        ac = exp["arenaCenter"]
        if not isinstance(ac, dict) or not _is_strict_finite_num(ac.get("x")) or not _is_strict_finite_num(ac.get("y")):
            return False
    for k, max_val in (
        ("killsThisRun", 1_000_000_000),
        ("riftsCleared", 1_000_000_000),
        ("highestTier", 10),
        ("totalRiftKills", 1_000_000_000),
        ("totalBlessingsPicked", 1_000_000_000),
    ):
        if k in exp and (not _is_strict_nonneg_int(exp[k]) or int(exp[k]) > max_val):
            return False
    if "bestClearSec" in exp and exp["bestClearSec"] is not None:
        if not _is_strict_nonneg_num(exp["bestClearSec"]) or exp["bestClearSec"] > 86400:
            return False
    if "settledRunIds" in exp:
        if not isinstance(exp["settledRunIds"], list) or len(exp["settledRunIds"]) > 64:
            return False
        for s in exp["settledRunIds"]:
            if not isinstance(s, str) or len(s) == 0 or len(s) > 64:
                return False
    return True


def _is_strict_pos_int(val) -> bool:
    return _is_json_int(val) and int(val) > 0


def _is_valid_farm_row(r) -> bool:
    return _is_json_int(r) or (isinstance(r, str) and 0 < len(r) <= 80)


def _is_valid_farm_plot(p) -> bool:
    if not isinstance(p, dict) or p.get("tilled") is not True:
        return False
    if not _is_valid_farm_row(p.get("rowId")) or not _is_strict_pos_int(p.get("cycleId")):
        return False
    moisture = p.get("moisture")
    if not _is_strict_nonneg_num(moisture) or moisture > 1:
        return False
    watered = p.get("watered")
    if not isinstance(watered, bool) or watered != (moisture >= _FARM_WET_THRESHOLD):
        return False
    if not isinstance(p.get("draining"), bool):
        return False
    sq = p.get("soilQuality")
    if not isinstance(sq, str) or sq not in _VALID_FARM_GRADES:
        return False
    if "fertType" in p and (not isinstance(p["fertType"], str) or p["fertType"] not in _VALID_FARM_FERT_TYPES):
        return False
    if "fertilized" in p:
        expected_fert = "fertType" in p
        if not isinstance(p["fertilized"], bool) or p["fertilized"] != expected_fert:
            return False
    if "indoors" in p and not isinstance(p["indoors"], bool):
        return False
    if "allSeason" in p and not isinstance(p["allSeason"], bool):
        return False
    if "plotRemainder" in p and (not _is_strict_nonneg_num(p["plotRemainder"]) or p["plotRemainder"] >= _FARM_STEP):
        return False
    if "overheadMountain" in p and not isinstance(p["overheadMountain"], bool):
        return False
    if "spiritInfused" in p and not isinstance(p["spiritInfused"], bool):
        return False
    if "x" in p and not _is_json_int(p["x"]):
        return False
    if "y" in p and not _is_json_int(p["y"]):
        return False
    if "crop" not in p:
        return False
    c = p["crop"]
    if c is None:
        return True
    if not isinstance(c, dict):
        return False
    cid = c.get("id")
    if not isinstance(cid, str) or cid not in _FARM_CROP_GROW_TIME:
        return False
    if not _is_json_int(c.get("cycleId")) or int(c["cycleId"]) != int(p["cycleId"]):
        return False
    expected_max = _FARM_CROP_GROW_TIME[cid]
    if not _is_json_int(c.get("maxGrowth")) or int(c["maxGrowth"]) != expected_max:
        return False
    growth = c.get("growth")
    if not _is_strict_nonneg_num(growth) or growth > expected_max:
        return False
    if "regrowing" in c:
        if c["regrowing"] is not True or cid not in _FARM_REGROW_CROPS or not (growth < expected_max):
            return False
    excess_wet = c.get("excessWet")
    if not _is_strict_nonneg_num(excess_wet) or not _is_strict_nonneg_num(c.get("dryStress")):
        return False
    cq = c.get("quality")
    if not isinstance(cq, str) or cq not in _VALID_FARM_GRADES:
        return False
    expected_stage = (
        "ripe" if growth >= expected_max
        else ("growing" if cid != "lingzhi" else ("drying" if growth >= _FARM_LINGZHI_ESTABLISH else "establishing"))
    )
    if c.get("stage") != expected_stage:
        return False
    return excess_wet == 0 or (cid == "lingzhi" and growth >= _FARM_LINGZHI_ESTABLISH)


def _is_valid_farming_section(farm) -> bool:
    """v3.7.0 Schema v5 深层校验 farming 灵泉耕作段（与 js/farming.js validateFarmState 100% 对齐）"""
    if farm is None:
        return True
    if not isinstance(farm, dict) or not _is_safe_json_subtree(farm):
        return False
    if not _is_json_int(farm.get("version")) or int(farm["version"]) != 1:
        return False
    plots = farm.get("plots")
    if not isinstance(plots, dict):
        return False
    acc = farm.get("accumulator")
    if not _is_strict_nonneg_num(acc) or acc >= _FARM_STEP:
        return False
    if not _is_strict_nonneg_int(farm.get("ticks")):
        return False
    if "sprinklerElapsed" in farm and (not _is_strict_nonneg_num(farm["sprinklerElapsed"]) or farm["sprinklerElapsed"] >= _FARM_SPRINKLER_INTERVAL_SEC):
        return False
    if not isinstance(farm.get("tutorialPlanted"), bool):
        return False
    if "sluiceTarget" not in farm:
        return False
    sluice_target = farm["sluiceTarget"]
    if sluice_target is not None and not _is_valid_farm_row(sluice_target):
        return False
    drained_rows = farm.get("drainedRows")
    if not isinstance(drained_rows, list):
        return False
    for r in drained_rows:
        if not _is_valid_farm_row(r):
            return False
        if sluice_target is not None and (isinstance(r, str) == isinstance(sluice_target, str)) and r == sluice_target:
            return False
    if not isinstance(farm.get("autoDrain"), bool) or not isinstance(farm.get("timerUnlocked"), bool):
        return False
    if "pendingSwitch" not in farm:
        return False
    timer = farm["pendingSwitch"]
    if timer is not None:
        if not farm["timerUnlocked"] or not isinstance(timer, dict):
            return False
        if not _is_strict_pos_int(timer.get("ticks")) or not isinstance(timer.get("drain"), bool):
            return False
        if "rowId" not in timer:
            return False
        if timer["rowId"] is None:
            if timer["drain"]:
                return False
        elif not _is_valid_farm_row(timer["rowId"]):
            return False
    weather = farm.get("weather")
    if not isinstance(weather, dict):
        return False
    wid = weather.get("id")
    if not isinstance(wid, str) or len(wid) == 0:
        return False
    if "rain" in weather and weather["rain"] is not None:
        if not _is_strict_nonneg_num(weather["rain"]) or weather["rain"] > 1:
            return False
    for wv in weather.values():
        if not (isinstance(wv, (str, bool)) or _is_strict_finite_num(wv)):
            return False
    if "weatherTimer" not in farm:
        return False
    if farm["weatherTimer"] is not None and not _is_strict_nonneg_num(farm["weatherTimer"]):
        return False
    for key, p in plots.items():
        if not isinstance(key, str) or len(key) == 0 or len(key) > 120 or key in _FARM_OBJECT_PROTO_KEYS:
            return False
        if not _is_valid_farm_plot(p):
            return False
    return True


def _is_valid_eco_id(v) -> bool:
    return isinstance(v, str) and 0 < len(v) <= 160


def _is_valid_eco_day(n) -> bool:
    return _is_strict_pos_int(n) and int(n) <= 1_000_000


def _is_valid_eco_item(v) -> bool:
    return _is_valid_eco_id(v) and v in _VALID_NON_CURRENCY_ITEMS


def _is_valid_eco_grade(v) -> bool:
    return isinstance(v, str) and v in _FARM_ECO_PREMIUM


def _is_valid_eco_batch(b) -> bool:
    if not isinstance(b, dict):
        return False
    if (
        not _is_valid_eco_item(b.get("itemId"))
        or not _is_strict_pos_int(b.get("quantity"))
        or not _is_valid_eco_id(b.get("batchId"))
        or not _is_valid_eco_grade(b.get("quality"))
    ):
        return False
    src = b.get("source")
    if not isinstance(src, str) or src not in _VALID_FARM_ECO_SOURCES:
        return False
    if src == "farm" and b["itemId"] not in _FARM_CROP_GROW_TIME:
        return False
    if src == "crafted" and b["itemId"] not in _VALID_RECIPE_OUTPUT_ITEMS:
        return False
    hd = b.get("harvestedDay")
    if src == "legacy":
        return _is_json_int(hd) and int(hd) == 0 and b["quality"] == "normal"
    return _is_valid_eco_day(hd)


def _is_valid_eco_selection(line) -> bool:
    if not isinstance(line, dict):
        return False
    if not _is_valid_eco_item(line.get("itemId")) or not _is_strict_pos_int(line.get("quantity")):
        return False
    if line.get("quality") is not None and not _is_valid_eco_grade(line["quality"]):
        return False
    if line.get("batchId") is not None and not _is_valid_eco_id(line["batchId"]):
        return False
    return True


def _is_valid_eco_offer(o, day: int) -> bool:
    if not isinstance(o, dict):
        return False
    okey = o.get("key")
    if not _is_valid_eco_id(okey) or okey not in _FARM_ECO_ORDERS:
        return False
    spec = _FARM_ECO_ORDERS[okey]
    if not _is_json_int(o.get("day")) or int(o["day"]) != day:
        return False
    if o.get("id") != f"qingyun:{day}:{okey}":
        return False
    if o.get("itemId") != spec["itemId"]:
        return False
    if not _is_json_int(o.get("quantity")) or int(o["quantity"]) != spec["quantity"]:
        return False
    if not _is_json_int(o.get("payout")) or int(o["payout"]) != spec["payout"]:
        return False
    if o.get("title") != spec["title"]:
        return False
    expected_source = "crafted" if spec["recipeId"] is not None else "farm"
    if o.get("source") != expected_source:
        return False
    if spec["recipeId"] is None:
        if "recipeId" in o:
            return False
    elif o.get("recipeId") != spec["recipeId"]:
        return False
    if o.get("minQuality") != spec["minQuality"]:
        return False
    if (
        not _is_strict_nonneg_int(o.get("seedCost"))
        or not _is_strict_nonneg_int(o.get("otherCost"))
        or not _is_strict_nonneg_int(o.get("retainedFood"))
    ):
        return False
    if not _is_json_int(o.get("netProfit")) or int(o["netProfit"]) != spec["payout"] - int(o["seedCost"]) - int(o["otherCost"]):
        return False
    status = o.get("status")
    if not isinstance(status, str) or status not in _VALID_FARM_ECO_OFFER_STATUSES:
        return False
    tut = o.get("tutorial")
    if not isinstance(tut, bool):
        return False
    if tut and (day != 1 or okey != "cook"):
        return False
    if "deadline" not in o:
        return False
    dl = o["deadline"]
    if dl is None:
        return tut and ("deadlineDay" in o and o["deadlineDay"] is None) and ("deadlineHour" in o and o["deadlineHour"] is None)
    if not _is_strict_finite_num(dl):
        return False
    d_day = o.get("deadlineDay")
    d_hour = o.get("deadlineHour")
    if not _is_valid_eco_day(d_day) or not _is_strict_finite_num(d_hour):
        return False
    if int(d_day) != math.floor(dl / 24) + 1:
        return False
    if d_hour != (dl % 24):
        return False
    if tut:
        return dl >= 18
    return dl == (day - 1) * 24 + 18


def _is_valid_eco_shipment(s, day: int) -> bool:
    if day == 0:
        return s is None
    if not isinstance(s, dict):
        return False
    if not _is_json_int(s.get("day")) or int(s["day"]) != day:
        return False
    items = s.get("items")
    if not isinstance(items, list):
        return False
    base = 0
    bonus = 0
    for line in items:
        if not _is_valid_eco_selection(line):
            return False
        q = line.get("quality")
        if not _is_valid_eco_grade(q) or not _is_strict_pos_int(line.get("unitPrice")):
            return False
        qty = int(line["quantity"])
        unit_p = int(line["unitPrice"])
        exp_base = unit_p * qty
        if not _is_strict_finite_num(line.get("baseCredits")) or line["baseCredits"] != exp_base:
            return False
        scaled = exp_base * _FARM_ECO_PREMIUM[q] + 50
        exp_total = (scaled // 100) if scaled <= _MAX_SAFE_INT else math.floor((float(exp_base) * _FARM_ECO_PREMIUM[q] + 50.0) / 100.0)
        if not _is_strict_finite_num(line.get("total")) or line["total"] != exp_total:
            return False
        exp_bonus = exp_total - exp_base
        if not _is_strict_finite_num(line.get("qualityBonus")) or line["qualityBonus"] != exp_bonus:
            return False
        base += exp_base
        bonus += exp_bonus
    if not _is_strict_nonneg_int(s.get("total")):
        return False
    if not _is_strict_finite_num(s.get("baseCredits")) or not _is_strict_finite_num(s.get("qualityBonus")):
        return False
    return s["baseCredits"] == base and s["qualityBonus"] == bonus and int(s["total"]) == base + bonus


def _is_valid_farm_economy_section(eco) -> bool:
    """v3.4.0 Schema v5 深层校验 farmEconomy 青云农产商贸段（与 js/farmEconomy.js validateEconomyState 100% 对齐）"""
    if eco is None:
        return True
    if not isinstance(eco, dict) or not _is_safe_json_subtree(eco):
        return False
    if not _is_json_int(eco.get("version")) or int(eco["version"]) != 1:
        return False
    if not _is_strict_pos_int(eco.get("nextBatch")):
        return False
    ledger = eco.get("ledger")
    offers = eco.get("offers")
    shipping_bin = eco.get("shippingBin")
    if not isinstance(ledger, list) or not isinstance(offers, list) or not isinstance(shipping_bin, list):
        return False
    seen_ids = set()
    totals = {}
    for b in ledger:
        if not _is_valid_eco_batch(b) or b["batchId"] in seen_ids:
            return False
        seen_ids.add(b["batchId"])
        n = totals.get(b["itemId"], 0) + int(b["quantity"])
        if n <= 0 or n > _MAX_SAFE_INT:
            return False
        totals[b["itemId"]] = n
    if "offerDay" not in eco or "acceptedId" not in eco or "lastShippingDay" not in eco or "lastShipment" not in eco:
        return False
    raw_offer_day = eco["offerDay"]
    if not ((_is_json_int(raw_offer_day) and int(raw_offer_day) == 0) or _is_valid_eco_day(raw_offer_day)):
        return False
    offer_day = int(raw_offer_day)
    if len(offers) != (2 if offer_day else 0):
        return False
    offer_ids = set()
    for o in offers:
        if not _is_valid_eco_offer(o, offer_day):
            return False
        offer_ids.add(o["id"])
    if len(offer_ids) != len(offers):
        return False
    accepted_id = eco["acceptedId"]
    if accepted_id is not None and (not isinstance(accepted_id, str) or accepted_id not in offer_ids):
        return False
    for o in offers:
        st = o["status"]
        if accepted_id is None:
            if st not in ("open", "expired"):
                return False
        elif o["id"] == accepted_id:
            if st not in ("accepted", "settled", "expired"):
                return False
        elif st != "declined":
            return False
    raw_ship_day = eco["lastShippingDay"]
    if not ((_is_json_int(raw_ship_day) and int(raw_ship_day) == 0) or _is_valid_eco_day(raw_ship_day)):
        return False
    ship_day = int(raw_ship_day)
    for line in shipping_bin:
        if not _is_valid_eco_selection(line):
            return False
    return _is_valid_eco_shipment(eco["lastShipment"], ship_day)


def _is_valid_colony_section(raw) -> bool:
    """v3.4.0 Schema v5 深层校验 colony 宗门划区/工种优先级/心境征召段（与 js/colonyZones.js validateColonyState 100% 对齐）"""
    if raw is None:
        return True
    if not isinstance(raw, dict) or not _is_safe_json_subtree(raw):
        return False
    if "colony" in raw:
        if not isinstance(raw["colony"], dict):
            return False
        src = raw["colony"]
    else:
        src = raw

    if "v" in src and (not _is_strict_pos_int(src["v"]) or int(src["v"]) > 5):
        return False
    if "nextZoneSeq" in src and (not _is_strict_pos_int(src["nextZoneSeq"]) or int(src["nextZoneSeq"]) > 10_000_000):
        return False

    if "zones" in src:
        zones = src["zones"]
        if not isinstance(zones, list) or len(zones) > 64:
            return False
        seen_zone_ids = set()
        total_tiles = 0
        for z in zones:
            if not isinstance(z, dict):
                return False
            zid = z.get("id")
            if not isinstance(zid, str) or not zid.strip() or len(zid) > 64 or zid in seen_zone_ids:
                return False
            seen_zone_ids.add(zid)
            zkind = z.get("kind")
            if not isinstance(zkind, str) or zkind not in _VALID_COLONY_ZONE_KINDS:
                return False
            if "name" in z and (not isinstance(z["name"], str) or len(z["name"]) > 64):
                return False
            if "createdDay" in z and (not _is_strict_pos_int(z["createdDay"]) or int(z["createdDay"]) > 1_000_000):
                return False
            tiles = z.get("tiles")
            if not isinstance(tiles, list) or len(tiles) > 1024:
                return False
            local_seen = set()
            for tk in tiles:
                if not isinstance(tk, str):
                    return False
                m = _COLONY_TILE_KEY_RE.match(tk)
                if not m:
                    return False
                try:
                    tx = int(m.group(1))
                    ty = int(m.group(2))
                except ValueError:
                    return False
                if abs(tx) > 100_000 or abs(ty) > 100_000:
                    return False
                local_seen.add(f"{tx},{ty}")
            total_tiles += len(local_seen)
            if total_tiles > 4096:
                return False
            if zkind == "growing":
                if "cropId" in z and (not isinstance(z["cropId"], str) or z["cropId"] not in _FARM_CROP_GROW_TIME):
                    return False
            elif zkind == "stockpile":
                if "allowedCategories" in z:
                    cats = z["allowedCategories"]
                    if not isinstance(cats, list) or len(cats) > len(_VALID_COLONY_ITEM_CATEGORIES):
                        return False
                    for c in cats:
                        if not isinstance(c, str) or c not in _VALID_COLONY_ITEM_CATEGORIES:
                            return False

    if "disciples" in src:
        disciples = src["disciples"]
        if not isinstance(disciples, dict) or len(disciples) > 128:
            return False
        for did, entry in disciples.items():
            if not isinstance(did, str) or len(did) == 0 or len(did) > 64 or did in _FORBIDDEN_JSON_KEYS:
                return False
            if not isinstance(entry, dict):
                return False

            if "workPriorities" in entry and entry["workPriorities"] is not None:
                wp = entry["workPriorities"]
                if not isinstance(wp, dict):
                    return False
                for jk, lv in wp.items():
                    if jk not in _VALID_COLONY_WORK_JOBS or not _is_strict_nonneg_int(lv) or int(lv) > 4:
                        return False

            if "needs" in entry and entry["needs"] is not None:
                needs = entry["needs"]
                if not isinstance(needs, dict):
                    return False
                for nk in _COLONY_NEED_KEYS:
                    if nk in needs:
                        nv = needs[nk]
                        if not _is_strict_finite_num(nv) or nv < 0 or nv > 100:
                            return False

            if "mood" in entry and (not _is_strict_finite_num(entry["mood"]) or entry["mood"] < 0 or entry["mood"] > 100):
                return False
            if "drafted" in entry and not isinstance(entry["drafted"], bool):
                return False

            if "draftOrder" in entry and entry["draftOrder"] is not None:
                ord_obj = entry["draftOrder"]
                if not isinstance(ord_obj, dict):
                    return False
                ot = ord_obj.get("type")
                if not isinstance(ot, str) or ot not in _COLONY_DRAFT_ORDER_TYPES:
                    return False
                if not _is_strict_finite_num(ord_obj.get("x")) or not _is_strict_finite_num(ord_obj.get("y")):
                    return False
                if ot == "attack" and "targetId" in ord_obj and ord_obj["targetId"] is not None:
                    tid = ord_obj["targetId"]
                    if not isinstance(tid, str) and not _is_strict_nonneg_int(tid):
                        return False

            if "inspiration" in entry and entry["inspiration"] is not None:
                ins = entry["inspiration"]
                if (
                    not isinstance(ins, dict)
                    or not isinstance(ins.get("active"), bool)
                    or not isinstance(ins.get("id"), str)
                    or ins["id"] not in _VALID_COLONY_INSPIRATIONS
                    or not _is_strict_finite_num(ins.get("timer"))
                    or ins["timer"] < 0
                    or ins["timer"] > 600
                ):
                    return False

            if "mentalState" in entry and entry["mentalState"] is not None:
                ms = entry["mentalState"]
                if (
                    not isinstance(ms, dict)
                    or not isinstance(ms.get("active"), bool)
                    or not isinstance(ms.get("id"), str)
                    or ms["id"] not in _VALID_COLONY_MENTAL_STATES
                    or not _is_strict_finite_num(ms.get("timer"))
                    or ms["timer"] < 0
                    or ms["timer"] > 300
                ):
                    return False

            for cd_key in ("inspirationCd", "mentalBreakCd", "catharsisTimer"):
                if cd_key in entry and (not _is_strict_finite_num(entry[cd_key]) or entry[cd_key] < 0 or entry[cd_key] > 3600):
                    return False

            if "thoughts" in entry:
                thoughts = entry["thoughts"]
                if not isinstance(thoughts, list) or len(thoughts) > 24:
                    return False
                for th in thoughts:
                    if not isinstance(th, dict) or not isinstance(th.get("label"), str) or not _is_strict_finite_num(th.get("delta")):
                        return False

    return True


def _is_valid_modified_tiles(mt) -> bool:
    if isinstance(mt, list):
        for row in mt:
            if (
                not isinstance(row, list)
                or len(row) < 3
                or not _is_json_int(row[0])
                or not _is_json_int(row[1])
                or not _is_valid_modified_tile_patch(row[2])
            ):
                return False
        return True
    if isinstance(mt, dict):
        for key, val in mt.items():
            if not _is_valid_modified_tile_coord_key(key):
                return False
            if not _is_valid_modified_tile_patch(val):
                return False
        return True
    return False


def _canonical_save_hash(save_obj) -> str:
    canon = json.dumps(save_obj, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(canon).hexdigest()


_STRICT_ISO_SAVED_AT_RE = re.compile(
    r"\A([0-9]{4})-([0-9]{2})-([0-9]{2})(?:[Tt ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\.([0-9]{1,9}))?)?(?:[Zz]|([+-])([0-9]{2}):?([0-9]{2}))?)?\Z",
    re.ASCII,
)


def _parse_valid_timestamp_ms(raw_ts):
    """v3.1.2 P1-01：meta.savedAt 必须为真实公历日期的 ISO-8601 字符串，严拒纯数字、数字串与假公历日期，严格限制在 (0, Date.UTC(9999,0,1)] 区间内"""
    if not isinstance(raw_ts, str):
        return None
    iso = raw_ts.strip()
    if not iso:
        return None
    m = _STRICT_ISO_SAVED_AT_RE.match(iso)
    if not m:
        return None
    year, month, day = int(m.group(1)), int(m.group(2)), int(m.group(3))
    has_time = m.group(4) is not None
    hour = int(m.group(4)) if has_time else 0
    minute = int(m.group(5)) if has_time else 0
    second = int(m.group(6)) if m.group(6) is not None else 0
    ms_frac = int(m.group(7)[:3].ljust(3, "0")) if m.group(7) is not None else 0
    if hour > 23 or minute > 59 or second > 59:
        return None
    try:
        dt = datetime(year, month, day, hour, minute, second, tzinfo=timezone.utc)
    except ValueError:
        return None
    tz_offset_ms = 0
    if m.group(8) is not None:
        tz_sign = -1 if m.group(8) == "-" else 1
        tz_h, tz_m = int(m.group(9)), int(m.group(10))
        if tz_h > 23 or tz_m > 59:
            return None
        tz_offset_ms = tz_sign * (tz_h * 60 + tz_m) * 60_000
    delta = dt - _EPOCH_UTC
    ms = (delta.days * 86400 + delta.seconds) * 1000 + ms_frac - tz_offset_ms
    return ms if (0 < ms <= _MAX_VALID_DATE_MS) else None


def _extract_save_order_stamp(save_obj):
    """提取存档单调版本戳 (ts_ms, rev)：若存在非空 meta.savedAt 则严守其解析（非法绝不回退 savedAtMs）；saveRev/savedAtMs 严格安全整数"""
    meta = save_obj.get("meta") if isinstance(save_obj, dict) else None
    ts_ms = None
    rev = None
    if isinstance(meta, dict):
        if "savedAt" in meta and meta["savedAt"] is not None:
            ts_ms = _parse_valid_timestamp_ms(meta["savedAt"])
        elif meta.get("savedAtMs") is not None:
            ts_ms = int(meta["savedAtMs"]) if _is_valid_saved_at_ms(meta["savedAtMs"]) else None
        elif isinstance(save_obj, dict) and save_obj.get("savedAtMs") is not None:
            ts_ms = int(save_obj["savedAtMs"]) if _is_valid_saved_at_ms(save_obj["savedAtMs"]) else None
        raw_rev = meta.get("saveRev")
        if _is_valid_save_rev(raw_rev):
            rev = int(raw_rev)
    elif isinstance(save_obj, dict) and save_obj.get("savedAtMs") is not None:
        ts_ms = int(save_obj["savedAtMs"]) if _is_valid_saved_at_ms(save_obj["savedAtMs"]) else None

    return ts_ms, rev


def _evaluate_save_order_decision(existing_obj, incoming_obj):
    """
    统一判定写入顺序策略，返回 (status, error_code):
    - ("accept", "")
    - ("idempotent", "")
    - ("reject", "missing_order_metadata" | "stale_save_rejected" | "equal_stamp_conflict")
    """
    cur_ts, cur_rev = _extract_save_order_stamp(existing_obj)
    inc_ts, inc_rev = _extract_save_order_stamp(incoming_obj)
    cur_has_ts = cur_ts is not None and cur_ts > 0
    inc_has_ts = inc_ts is not None and inc_ts > 0

    if cur_has_ts:
        if not inc_has_ts:
            return "reject", "missing_order_metadata"
        if inc_ts < cur_ts:
            return "reject", "stale_save_rejected"
        if inc_ts > cur_ts:
            return "accept", ""
        c_rev = cur_rev if cur_rev is not None else 0
        i_rev = inc_rev if inc_rev is not None else 0
        if i_rev < c_rev:
            return "reject", "stale_save_rejected"
        if i_rev > c_rev:
            return "accept", ""
        if _canonical_save_hash(existing_obj) == _canonical_save_hash(incoming_obj):
            return "idempotent", ""
        return "reject", "equal_stamp_conflict"

    if inc_has_ts:
        return "accept", ""
    if cur_rev is not None:
        if inc_rev is None:
            return "reject", "missing_order_metadata"
        if inc_rev < cur_rev:
            return "reject", "stale_save_rejected"
        if inc_rev > cur_rev:
            return "accept", ""
        if _canonical_save_hash(existing_obj) == _canonical_save_hash(incoming_obj):
            return "idempotent", ""
        return "reject", "equal_stamp_conflict"
    return "accept", ""


def _is_stale_save(existing_obj, incoming_obj) -> bool:
    status, _ = _evaluate_save_order_decision(existing_obj, incoming_obj)
    return status == "reject"


def _is_valid_world_shape(w) -> bool:
    if not isinstance(w, dict):
        return False

    # 1. 只要存在 tiles 字段（即使与 isInfinite / chunks 共存），必须为非空列表（严拒 tiles: []）
    if "tiles" in w:
        if not isinstance(w["tiles"], list) or len(w["tiles"]) == 0:
            return False
    # 2. 只要存在 modifiedTiles 字段，严拒 None 并逐项校验 [int x, int y, dict patch] 或 { k: dict }
    if "modifiedTiles" in w:
        if not _is_valid_modified_tiles(w["modifiedTiles"]):
            return False
    # 3. 只要存在 chunks 字段，必须为字典对象
    if "chunks" in w and not isinstance(w["chunks"], dict):
        return False

    if isinstance(w.get("chunks"), dict):
        return True
    if isinstance(w.get("tiles"), list) and len(w["tiles"]) > 0:
        return True
    if w.get("isInfinite") is True and (
        isinstance(w.get("modifiedTiles"), (list, dict))
        or (not isinstance(w.get("seed"), bool) and isinstance(w.get("seed"), (int, float)) and _is_finite_number(w.get("seed")))
    ):
        return True
    return False


def _is_valid_sandbox_fusion_section(raw):
    """v3.6.0 Schema v5 深层校验 sandboxFusion 五象融合存档段（与 js/sandboxFusion.js validateSandboxFusionPayload 100% 对齐）"""
    if raw is None:
        return True
    if not isinstance(raw, dict):
        return False
    if raw.get("version") != 1:
        return False
    tiers = raw.get("toolTiers")
    runes = raw.get("toolRunes")
    if not isinstance(tiers, dict) or not isinstance(runes, dict):
        return False
    for tid in ("tool_hoe", "tool_pick", "tool_axe"):
        tv = tiers.get(tid)
        if not _is_json_int(tv) or int(tv) < 1 or int(tv) > 3:
            return False
        rv = runes.get(tid)
        if rv is not None and rv not in ("fortune", "efficiency", "mending"):
            return False
    sp = raw.get("stockpilePriorities")
    if not isinstance(sp, dict):
        return False
    for zid, pr in sp.items():
        if not isinstance(zid, str) or not (1 <= len(zid) <= 64) or not _is_json_int(pr) or not (1 <= int(pr) <= 4):
            return False
    bills = raw.get("bills")
    if not isinstance(bills, list) or len(bills) > 24:
        return False
    for b in bills:
        if not isinstance(b, dict):
            return False
        if not isinstance(b.get("id"), str) or not isinstance(b.get("recipeId"), str):
            return False
        if b.get("mode") not in ("until", "count"):
            return False
        if not _is_json_int(b.get("target")) or not (1 <= int(b["target"]) <= 9999):
            return False
        if not _is_json_int(b.get("remaining")) or not (0 <= int(b["remaining"]) <= 9999):
            return False
        if not isinstance(b.get("enabled"), bool):
            return False
    bundles = raw.get("bundles")
    if not isinstance(bundles, dict):
        return False
    for bid, arr in bundles.items():
        if bid not in ("pastoral", "river", "artisan", "alchemy", "tech", "combat"):
            return False
        if not isinstance(arr, list) or len(arr) > 8 or not all(isinstance(x, str) and 1 <= len(x) <= 64 for x in arr):
            return False
    fused = raw.get("fusedRelics")
    if not isinstance(fused, list) or len(fused) > 8:
        return False
    if not all(x in ("azure_gale_pendant", "pure_bagua_seal", "myriad_armillary") for x in fused):
        return False
    for key, lim in (("discoveredPotFormulas", 64), ("prototypedRecipes", 256), ("prototypedBuildings", 256)):
        arr = raw.get(key)
        if not isinstance(arr, list) or len(arr) > lim or not all(isinstance(x, str) and 1 <= len(x) <= 80 for x in arr):
            return False
    fresh = raw.get("freshness")
    if not isinstance(fresh, dict):
        return False
    valid_perish = {"meat", "fish", "rice", "peach_fruit", "spirit_meal", "star_cake", "cyber_noodles"}
    for fk, fv in fresh.items():
        if fk not in valid_perish or isinstance(fv, bool) or not isinstance(fv, (int, float)) or not (0 <= float(fv) <= 100):
            return False
    lfd = raw.get("lastFreshnessDay")
    if not _is_json_int(lfd) or not (1 <= int(lfd) <= 1000000):
        return False
    wcd = raw.get("waystoneCd")
    if isinstance(wcd, bool) or not isinstance(wcd, (int, float)) or not (0 <= float(wcd) <= 600):
        return False
    return True


_EXT_NAMESPACE_RE = re.compile(r"^[a-z0-9_]+(?:\.[a-z0-9_]+)*$")
_FORBIDDEN_EXT_KEYS = frozenset({"__proto__", "prototype", "constructor", "toString", "valueOf", "toJSON"})


def _is_valid_ext_section(raw) -> bool:
    """校验受控模块与 Mod 存档扩展命名空间 (save.ext)，兼顾 Schema v5 严密安全与并行开发零冲突扩展"""
    if raw is None:
        return True
    if not isinstance(raw, dict) or len(raw) > 64:
        return False

    def _walk(node, depth: int) -> bool:
        if depth > 12:
            return False
        if node is None or isinstance(node, (bool, str)):
            return True
        if isinstance(node, (int, float)):
            return math.isfinite(float(node))
        if isinstance(node, list):
            return all(_walk(el, depth + 1) for el in node)
        if isinstance(node, dict):
            for k, v in node.items():
                if not isinstance(k, str) or k in _FORBIDDEN_EXT_KEYS:
                    return False
                if not _walk(v, depth + 1):
                    return False
            return True
        return False

    for ns, payload in raw.items():
        if not isinstance(ns, str) or len(ns) < 1 or len(ns) > 48:
            return False
        if ns in _FORBIDDEN_EXT_KEYS or not _EXT_NAMESPACE_RE.match(ns):
            return False
        if any(part in _FORBIDDEN_EXT_KEYS for part in ns.split(".")):
            return False
        if not _walk(payload, 1):
            return False
    try:
        encoded = json.dumps(raw, ensure_ascii=False, separators=(",", ":"))
        if len(encoded.encode("utf-8")) > 512 * 1024:
            return False
    except (TypeError, ValueError):
        return False
    return True


def _validate_lingshu_save(obj):
    """
    严格校验《灵枢纪元》存档结构完整性（与浏览器端及 desktop/main.js 100% 对齐），
    防止畸形载荷通过 POST /api/save 覆盖服务器有效存档。
    """
    if not isinstance(obj, dict):
        return False, "存档根结构无效（必须为对象）"

    # P0-01 拒绝不受支持的高版本或非法 schemaVersion（仅允许 1..5 整数）
    if "schemaVersion" in obj and obj["schemaVersion"] is not None:
        sv = obj["schemaVersion"]
        if not _is_json_int(sv) or int(sv) < 1 or int(sv) > _MAX_SCHEMA_VERSION:
            return False, f"不受支持的存档 schemaVersion: {sv}"
    meta = obj.get("meta")
    if "meta" in obj and meta is not None:
        if not isinstance(meta, dict):
            return False, "存档元数据格式无效 (meta)"
        if "schemaVersion" in meta and meta["schemaVersion"] is not None:
            msv = meta["schemaVersion"]
            if not _is_json_int(msv) or int(msv) < 1 or int(msv) > _MAX_SCHEMA_VERSION:
                return False, f"不受支持的元数据 schemaVersion: {msv}"
        # P0-02 & P1-01：只要存在 meta.savedAt（含空字符串 ""）即严格校验（非法直接 400 拒收，严禁回退 savedAtMs）
        if "savedAt" in meta and meta["savedAt"] is not None:
            if _parse_valid_timestamp_ms(meta["savedAt"]) is None:
                return False, f"非法或越界的存档时间戳 (meta.savedAt): {meta['savedAt']}"
        # P0-02 / P1-05：savedAtMs 严禁小数与越界；saveRev 严禁小数、负数及 >= MAX_SAFE_INT
        if "savedAtMs" in meta and meta["savedAtMs"] is not None:
            if not _is_valid_saved_at_ms(meta["savedAtMs"]):
                return False, f"非法或越界的毫秒时间戳 (meta.savedAtMs): {meta['savedAtMs']}"
        if "saveRev" in meta and meta["saveRev"] is not None:
            if not _is_valid_save_rev(meta["saveRev"]):
                return False, f"非法或越界的修订号 (meta.saveRev): {meta['saveRev']}"
    if "savedAtMs" in obj and obj["savedAtMs"] is not None:
        if not _is_valid_saved_at_ms(obj["savedAtMs"]):
            return False, f"非法或越界的顶层毫秒时间戳 (savedAtMs): {obj['savedAtMs']}"

    player = obj.get("player")
    if not isinstance(player, dict):
        return False, "缺少有效主角数据 (player)"
    worlds = obj.get("worlds")
    if not isinstance(worlds, dict):
        return False, "缺少有效世界容器 (worlds)"
    if not _is_valid_world_shape(worlds.get("surface")):
        return False, "表世界地图结构无效 (worlds.surface)"
    cavern = worlds.get("cavern")
    if cavern is not None and not _is_valid_world_shape(cavern):
        return False, "洞穴地图结构无效 (worlds.cavern)"

    for field in SAVE_ARRAY_FIELDS:
        if field in obj and not isinstance(obj[field], list):
            return False, f"存档集合字段格式无效 ({field} 必须为数组)"

    if "enemies" in obj and obj["enemies"] is not None:
        enemies = obj["enemies"]
        if not isinstance(enemies, dict):
            return False, "敌怪容器格式无效 (enemies)"
        if "surface" in enemies and not isinstance(enemies["surface"], list):
            return False, "表世界敌怪列表无效 (enemies.surface)"
        if "cavern" in enemies and not isinstance(enemies["cavern"], list):
            return False, "洞穴敌怪列表无效 (enemies.cavern)"

    if "inv" in obj and not isinstance(obj["inv"], dict):
        return False, "库存对象格式无效 (inv)"
    if "inv" in player and not isinstance(player["inv"], dict):
        return False, "主角库存对象格式无效 (player.inv)"
    if "inventory" in player and not isinstance(player["inventory"], dict):
        return False, "主角行囊对象格式无效 (player.inventory)"
    if "stats" in obj and obj["stats"] is not None and not isinstance(obj["stats"], dict):
        return False, "统计对象格式无效 (stats)"
    if "ecology" in obj and not _is_valid_ecology_section(obj["ecology"]):
        return False, "流域生态存档段结构或数值无效 (ecology)"
    if "passSiege" in obj and not _is_valid_pass_siege_section(obj["passSiege"]):
        return False, "关隘攻防存档段结构或数值无效 (passSiege)"
    if "traditions" in obj and not _is_valid_traditions_section(obj["traditions"]):
        return False, "宗门传统存档段结构或数值无效 (traditions)"
    if "sectTraditions" in obj and not _is_valid_traditions_section(obj["sectTraditions"]):
        return False, "宗门传统存档段结构或数值无效 (sectTraditions)"
    if "anatomy" in obj and not _is_valid_anatomy_section(obj["anatomy"]):
        return False, "五部位伤病与义体存档段结构或数值无效 (anatomy)"
    if "scavengeMod" in obj and not _is_valid_scavenge_mod_section(obj["scavengeMod"]):
        return False, "拆解改装与声波存档段结构或数值无效 (scavengeMod)"
    if "vehicles" in obj and not _is_valid_vehicles_section(obj["vehicles"]):
        return False, "陆行战车与巡天母舰存档段结构或数值无效 (vehicles)"
    if "megastructures" in obj and not _is_valid_megastructures_section(obj["megastructures"]):
        return False, "多阶段实体巨构存档段结构或数值无效 (megastructures)"
    if "orbitalDescent" in obj and not _is_valid_orbital_descent_section(obj["orbitalDescent"]):
        return False, "星海临凡与移山敕令存档段结构或数值无效 (orbitalDescent)"
    if "raidDirector" in obj and not _is_valid_raid_director_section(obj["raidDirector"]):
        return False, "天机导演与天外事件存档段结构或数值无效 (raidDirector)"
    if "starterCrates" in obj and not _is_valid_starter_crates_section(obj["starterCrates"]):
        return False, "开局补给箱存档段结构或数值无效 (starterCrates)"
    if "expeditions" in obj and not _is_valid_expeditions_section(obj["expeditions"]):
        return False, "上古肉鸽秘境存档段结构或数值无效 (expeditions)"
    if "farming" in obj and not _is_valid_farming_section(obj["farming"]):
        return False, "灵泉耕作与水利存档段结构或数值无效 (farming)"
    if "farmEconomy" in obj and not _is_valid_farm_economy_section(obj["farmEconomy"]):
        return False, "青云农产商贸存档段结构或数值无效 (farmEconomy)"
    if "colony" in obj and not _is_valid_colony_section(obj["colony"]):
        return False, "宗门划区与心境征召存档段结构或数值无效 (colony)"
    if "sandboxFusion" in obj and not _is_valid_sandbox_fusion_section(obj["sandboxFusion"]):
        return False, "五象融合系统存档段结构或数值无效 (sandboxFusion)"
    if "ext" in obj and not _is_valid_ext_section(obj["ext"]):
        return False, "模块化扩展与 Mod 存档段结构或命名空间无效 (ext)"

    return True, ""


def _sanitize_token(raw: str, max_len: int, default: str = "") -> str:
    cleaned = _SAFE_ID_RE.sub("", str(raw or ""))[:max_len]
    return cleaned or default


def _mask_ip(ip: str) -> str:
    ip = str(ip or "").strip()
    if not ip:
        return "unknown"
    if ip.startswith("::ffff:"):
        ip = ip[7:]
    if "." in ip and ":" not in ip:
        parts = ip.split(".")
        if len(parts) == 4:
            return f"{parts[0]}.{parts[1]}.*.*"
    if ":" in ip:
        parts = [p for p in ip.split(":") if p]
        if len(parts) >= 2:
            return f"{parts[0]}:{parts[1]}:****:****"
        return "****:****"
    return (ip[:-4] + "****") if len(ip) > 4 else "****"


def _detect_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def _get_cached_gzip(rel_path: str, mtime_ns: int, size: int, raw_bytes: bytes) -> bytes:
    key = (rel_path, mtime_ns, size)
    with _CACHE_LOCK:
        cached = _STATIC_GZIP_CACHE.get(key)
        if cached is not None:
            return cached
    compressed = gzip.compress(raw_bytes, compresslevel=6)
    with _CACHE_LOCK:
        if len(_STATIC_GZIP_CACHE) >= _MAX_GZIP_CACHE_ITEMS:
            _STATIC_GZIP_CACHE.clear()
        _STATIC_GZIP_CACHE[key] = compressed
    return compressed


def _read_feedback_records() -> list:
    if not FEEDBACK_FILE.exists():
        return []
    records = []
    with _FEEDBACK_LOCK:
        try:
            with FEEDBACK_FILE.open("r", encoding="utf-8") as fh:
                for line in fh:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        records.append(json.loads(line))
                    except Exception:
                        pass
        except Exception:
            return []
    records.reverse()  # 最新反馈在前
    return records


def _check_feedback_rate_limit(client_ip: str):
    now = time.monotonic()
    with _RATE_LOCK:
        q = _FEEDBACK_HITS[client_ip]
        while q and (now - q[0]) > FEEDBACK_WINDOW_SEC:
            q.popleft()
        if q and (now - q[-1]) < FEEDBACK_MIN_INTERVAL_SEC:
            wait_sec = int(FEEDBACK_MIN_INTERVAL_SEC - (now - q[-1])) + 1
            return False, f"提交过于频繁，请 {wait_sec} 秒后再试。"
        if len(q) >= FEEDBACK_MAX_PER_WINDOW:
            return False, "十分钟内提交次数已达上限，请稍后再试。"
        q.append(now)
        return True, ""


def _parse_host_without_port(host_header: str) -> str:
    host = str(host_header or "").strip().lower()
    if not host:
        return ""
    if host.startswith("["):
        end = host.find("]")
        return host[1:end] if end != -1 else host
    if ":" in host:
        return host.split(":", 1)[0]
    return host


class LingShuHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def _get_real_client_ip(self) -> str:
        cf_ip = (self.headers.get("CF-Connecting-IP") or "").strip()
        if cf_ip:
            return cf_ip
        xff = (self.headers.get("X-Forwarded-For") or "").strip()
        if xff:
            first = xff.split(",", 1)[0].strip()
            if first:
                return first
        real_ip = (self.headers.get("X-Real-IP") or "").strip()
        if real_ip:
            return real_ip
        return str(self.client_address[0] if self.client_address else "")

    def _is_true_local_request(self) -> bool:
        """
        严格判断是否为纯本机直连请求（防 Cloudflare Tunnel / Nginx 反代穿透到 127.0.0.1）：
        1. TCP peer IP 必须是 127.0.0.1 / ::1
        2. 请求头不能含任何反代转发头（CF-Connecting-IP / X-Forwarded-For / X-Real-IP / Forwarded）
        3. Host 请求头主机名必须是 127.0.0.1 / localhost / ::1
        """
        peer_ip = str(self.client_address[0] if self.client_address else "")
        if peer_ip not in ("127.0.0.1", "::1", "::ffff:127.0.0.1"):
            return False
        for proxy_hdr in ("CF-Connecting-IP", "X-Forwarded-For", "X-Real-IP", "Forwarded"):
            if self.headers.get(proxy_hdr):
                return False
        host_only = _parse_host_without_port(self.headers.get("Host", ""))
        if host_only not in ("127.0.0.1", "localhost", "::1"):
            return False
        return True

    def _accepts_gzip(self) -> bool:
        ae = (self.headers.get("Accept-Encoding") or "").lower()
        return "gzip" in ae

    def _send_cors_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, DELETE, HEAD, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-Player-Id, X-Admin-Key")
        self.send_header("X-Content-Type-Options", "nosniff")

    def _send_bytes(
        self,
        code: int,
        data: bytes,
        content_type: str,
        *,
        cache_control: str = "no-store, must-revalidate",
        etag: str = "",
        extra_headers: dict = None,
        allow_gzip: bool = True,
        head_only: bool = False,
        precompressed_gzip: bytes = None,
    ):
        body = data
        use_gzip = allow_gzip and self._accepts_gzip() and len(data) >= 256
        if use_gzip:
            body = precompressed_gzip if precompressed_gzip is not None else gzip.compress(data, compresslevel=6)

        self.send_response(code)
        self._send_cors_headers()
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", cache_control)
        if allow_gzip:
            self.send_header("Vary", "Accept-Encoding")
        if etag:
            self.send_header("ETag", etag)
        if use_gzip:
            self.send_header("Content-Encoding", "gzip")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if not head_only:
            self.wfile.write(body)

    def _send_json(self, code: int, payload, *, allow_gzip: bool = True):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_bytes(
            code,
            raw,
            "application/json; charset=utf-8",
            cache_control="no-store, must-revalidate",
            allow_gzip=allow_gzip and len(raw) >= 512,
        )

    def _read_json(self, max_bytes: int):
        length_hdr = self.headers.get("Content-Length")
        if length_hdr is None:
            return {}
        try:
            length = int(length_hdr)
        except ValueError:
            raise ValueError("Invalid Content-Length")
        if length < 0:
            raise ValueError("Invalid Content-Length")
        if length > max_bytes:
            raise OverflowError(f"Payload exceeds limit ({max_bytes} bytes)")
        raw = self.rfile.read(length) if length > 0 else b"{}"
        return json.loads(raw.decode("utf-8"))

    def _resolve_player_save_dir(self, *, create: bool = False):
        """
        玩家存档目录隔离：
        - 携带 X-Player-Id：强制写入 saves/players/<player_id>/
        - 未携带 X-Player-Id 且为纯本机请求：兼容旧版 saves/
        - 未携带 X-Player-Id 的公网请求：拒绝读写公共目录，返回 None
        """
        raw_pid = self.headers.get("X-Player-Id", "")
        pid = _sanitize_token(raw_pid, 48, "")
        if pid:
            pdir = PLAYER_SAVES_DIR / pid
            if create:
                pdir.mkdir(parents=True, exist_ok=True)
            return pdir, pid
        if self._is_true_local_request():
            if create:
                SAVES_DIR.mkdir(parents=True, exist_ok=True)
            return SAVES_DIR, ""
        return None, ""

    def _resolve_allowed_static(self, url_path: str):
        """
        严格白名单静态文件校验：
        仅放行 /, /index.html, /feedback.html, /favicon.ico, /css/*, /js/*, /assets/*
        其他一切目录/脚本/存档/反馈/隐藏文件一律拒绝（返回 None + 403）。
        """
        decoded = urllib.parse.unquote(url_path)
        if "\x00" in decoded or "\\" in decoded:
            return None, 403
        rel = "index.html" if decoded in ("", "/") else decoded.lstrip("/")
        parts = [p for p in rel.split("/") if p != ""]
        if not parts:
            parts = ["index.html"]
        # 拦截任何隐藏文件/目录或路径穿越
        for seg in parts:
            if seg in (".", "..") or seg.startswith("."):
                return None, 403

        if len(parts) == 1:
            if parts[0] not in ALLOWED_ROOT_FILES:
                return None, 403
        else:
            if parts[0] not in ALLOWED_STATIC_DIRS:
                return None, 403

        candidate = (ROOT_DIR.joinpath(*parts)).resolve()
        try:
            candidate.relative_to(ROOT_DIR)
        except ValueError:
            return None, 403

        if not candidate.exists() or not candidate.is_file():
            return None, 404
        return candidate, 200

    def _serve_static(self, url_path: str, *, head_only: bool = False):
        target, status = self._resolve_allowed_static(url_path)
        if target is None:
            msg = b"Forbidden" if status == 403 else b"Not Found"
            self._send_bytes(status, msg, "text/plain; charset=utf-8", allow_gzip=False, head_only=head_only)
            return

        st = target.stat()
        etag = f'"{st.st_mtime_ns:x}-{st.st_size:x}"'
        inm = (self.headers.get("If-None-Match") or "").strip()
        if inm:
            inm_clean = inm[2:].strip() if inm.startswith("W/") else inm
            if inm_clean == etag or inm_clean == "*":
                self.send_response(304)
                self._send_cors_headers()
                self.send_header("ETag", etag)
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Vary", "Accept-Encoding")
                self.end_headers()
                return

        ext = target.suffix.lower()
        content_type = EXTRA_MIME_TYPES.get(ext) or mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        raw = target.read_bytes()
        compressible = ext in COMPRESSIBLE_EXTS
        rel_key = str(target.relative_to(ROOT_DIR)).replace("\\", "/")
        pre_gz = None
        if compressible and self._accepts_gzip() and len(raw) >= 256:
            pre_gz = _get_cached_gzip(rel_key, st.st_mtime_ns, st.st_size, raw)

        self._send_bytes(
            200,
            raw,
            content_type,
            cache_control="no-cache",
            etag=etag,
            allow_gzip=compressible,
            head_only=head_only,
            precompressed_gzip=pre_gz,
        )

    def do_OPTIONS(self):
        self.send_response(204)
        self._send_cors_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path.startswith("/api/"):
            self._send_bytes(405, b"", "text/plain; charset=utf-8", allow_gzip=False, head_only=True)
            return
        self._serve_static(parsed.path, head_only=True)

    def _handle_delete_save(self, raw_slot: str):
        save_dir, pid = self._resolve_player_save_dir(create=False)
        if save_dir is None:
            self._send_json(400, {"ok": False, "error": "Missing X-Player-Id header"})
            return
        slot = _sanitize_token(raw_slot, 40, "")
        if not slot:
            self._send_json(400, {"ok": False, "error": "Invalid save slot"})
            return
        removed = []
        try:
            with _SAVE_LOCK:
                if save_dir.exists():
                    for fname in (f"{slot}.json", f"{slot}.json.bak", f"{slot}.conflict.json"):
                        target = save_dir / fname
                        if target.exists() and target.is_file():
                            if _unlink_with_retry(target):
                                removed.append(fname)
            self._send_json(200, {
                "ok": True,
                "slot": slot,
                "deleted": bool(removed),
                "removedFiles": removed,
                "isolated": bool(pid),
            })
        except Exception as exc:
            self._send_json(500, {"ok": False, "error": str(exc)})

    def do_DELETE(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        if path.startswith("/api/delete/"):
            self._handle_delete_save(path.split("/api/delete/", 1)[1])
            return
        if path.startswith("/api/saves/"):
            self._handle_delete_save(path.split("/api/saves/", 1)[1])
            return
        self._send_json(404, {"ok": False, "error": "Unknown API route"})

    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        qs = urllib.parse.parse_qs(parsed.query, keep_blank_values=False)

        if path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "game": "LingShu Era",
                "version": "5.0.0",
                "coreJsCount": len(CORE_JS_MODULES),
                "vendorJsCount": len(VENDOR_JS_MODULES),
                "schemaVersion": _MAX_SCHEMA_VERSION,
                "publicLlm": ALLOW_PUBLIC_LLM,
                "feedbackEnabled": True,
            }, allow_gzip=False)
            return

        if path == "/api/saves":
            save_dir, _ = self._resolve_player_save_dir(create=False)
            if save_dir is None:
                self._send_json(200, {"slots": []})
                return
            raw_entries = []
            with _SAVE_LOCK:
                if save_dir.exists():
                    for f in sorted(save_dir.glob("*.json")):
                        if f.name.endswith(".conflict.json"):
                            continue
                        try:
                            if not f.is_file():
                                continue
                            raw_entries.append((f.stem, f.read_text(encoding="utf-8")))
                        except Exception:
                            pass
            slots = []
            for stem, raw_text in raw_entries:
                try:
                    meta = json.loads(raw_text).get("meta", {})
                    slots.append({"slot": stem, "meta": meta})
                except Exception:
                    pass
            self._send_json(200, {"slots": slots})
            return

        if path.startswith("/api/load/"):
            save_dir, _ = self._resolve_player_save_dir(create=False)
            if save_dir is None:
                self._send_json(404, {"error": "Save slot not found"})
                return
            raw_slot = path.split("/api/load/", 1)[1]
            slot = _sanitize_token(raw_slot, 40, "")
            if not slot:
                self._send_json(400, {"error": "Invalid save slot"})
                return
            save_path = save_dir / f"{slot}.json"
            raw_text = None
            try:
                with _SAVE_LOCK:
                    if save_path.exists() and save_path.is_file():
                        raw_text = save_path.read_text(encoding="utf-8")
            except FileNotFoundError:
                raw_text = None
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
                return
            if raw_text is None:
                self._send_json(404, {"error": "Save slot not found"})
                return
            try:
                data = json.loads(raw_text)
                self._send_json(200, data)
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/feedback":
            supplied_key = (qs.get("key", [""])[0] or self.headers.get("X-Admin-Key") or "").strip()
            if not hmac.compare_digest(supplied_key, ADMIN_KEY):
                self._send_json(401, {"ok": False, "error": "管理口令错误"})
                return
            records = _read_feedback_records()
            cat_filter = (qs.get("category", [""])[0] or "").strip()
            if cat_filter and cat_filter != "all":
                records = [r for r in records if r.get("category") == cat_filter]

            fmt = (qs.get("format", ["json"])[0] or "json").strip().lower()
            if fmt == "csv":
                buf = io.StringIO()
                writer = csv.writer(buf)
                writer.writerow([
                    "ID", "提交时间", "昵称", "分类", "评分", "详细意见",
                    "联系方式", "IP(脱敏)", "纪元", "境界", "尺度", "坐标", "FPS", "报错数", "报错摘要"
                ])
                for r in records:
                    snap = r.get("snapshot") or {}
                    errs = snap.get("recentErrors") or []
                    err_summary = " | ".join(
                        f"{e.get('type', 'err')}: {str(e.get('message', ''))[:100]}" for e in errs
                    )
                    writer.writerow([
                        r.get("id", ""),
                        r.get("createdAtLocal", r.get("createdAt", "")),
                        r.get("nickname", ""),
                        r.get("category", ""),
                        r.get("rating", ""),
                        r.get("content", ""),
                        r.get("contact", ""),
                        r.get("ipMasked", ""),
                        snap.get("eraName", ""),
                        snap.get("realmName", ""),
                        snap.get("cosmosName", ""),
                        snap.get("playerPos", ""),
                        snap.get("fps", ""),
                        len(errs),
                        err_summary,
                    ])
                csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
                self._send_bytes(
                    200,
                    csv_bytes,
                    "text/csv; charset=utf-8",
                    extra_headers={"Content-Disposition": 'attachment; filename="lingshu-feedback.csv"'},
                )
                return

            # 统计汇总
            total = len(records)
            avg_rating = round(sum(int(r.get("rating", 5) or 0) for r in records) / total, 2) if total else 0
            by_cat = defaultdict(int)
            with_errors = 0
            for r in records:
                by_cat[r.get("category", "gameplay")] += 1
                if (r.get("snapshot") or {}).get("recentErrors"):
                    with_errors += 1

            self._send_json(200, {
                "ok": True,
                "total": total,
                "stats": {
                    "avgRating": avg_rating,
                    "byCategory": dict(by_cat),
                    "withErrors": with_errors,
                },
                "items": records,
            })
            return

        if path.startswith("/api/"):
            self._send_json(404, {"error": "Unknown API route"})
            return

        self._serve_static(path, head_only=False)

    def do_POST(self):
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path

        if path.startswith("/api/delete/"):
            self._handle_delete_save(path.split("/api/delete/", 1)[1])
            return

        if path == "/api/delete":
            try:
                body = self._read_json(4096)
                slot = body.get("slot", "") if isinstance(body, dict) else ""
                self._handle_delete_save(slot)
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": f"无效的 JSON 请求体: {exc}"})
            return

        if path == "/api/save":
            try:
                save_dir, pid = self._resolve_player_save_dir(create=True)
                if save_dir is None:
                    self._send_json(400, {"ok": False, "error": "Missing X-Player-Id header"})
                    return
                body = self._read_json(MAX_SAVE_BYTES)
                if not isinstance(body, dict):
                    self._send_json(400, {"ok": False, "error": "Invalid save request body"})
                    return
                save_data = body.get("data")
                valid_ok, valid_err = _validate_lingshu_save(save_data)
                if not valid_ok:
                    self._send_json(400, {"ok": False, "error": f"拒绝写入畸形存档: {valid_err}"})
                    return
                slot = _sanitize_token(body.get("slot", "autosave"), 40, "autosave")
                save_path = save_dir / f"{slot}.json"

                # 阶段 1（锁内纯本地决策与原子落盘，零网络 I/O）：确保断连异常绝不可能从 409/500 滑落写盘
                decision = "commit"
                resp_code = 200
                resp_payload = None

                with _SAVE_LOCK:
                    existing_bytes = None
                    file_exists = False
                    try:
                        existing_bytes = save_path.read_bytes()
                        file_exists = True
                    except FileNotFoundError:
                        file_exists = False
                    except OSError as io_exc:
                        # P0-B：操作型 I/O 读错（PermissionError/EIO/EACCES/EBUSY 等非 ENOENT）严禁降级为“无主档”，立即中止！
                        decision = "read_error"
                        resp_code = 500
                        resp_payload = {"ok": False, "error": "primary_read_error", "detail": str(io_exc)}

                    if decision == "commit":
                        if file_exists:
                            existing_obj = None
                            try:
                                existing_obj = json.loads(existing_bytes.decode("utf-8"))
                            except (UnicodeDecodeError, json.JSONDecodeError, ValueError):
                                existing_obj = None
                            if existing_obj is not None:
                                existing_ok, _ = _validate_lingshu_save(existing_obj)
                                if existing_ok:
                                    order_status, order_err = _evaluate_save_order_decision(existing_obj, save_data)
                                    if order_status == "reject":
                                        decision = "stale"
                                        resp_code = 409
                                        resp_payload = {
                                            "ok": False,
                                            "stale": True,
                                            "error": order_err,
                                        }
                                        if order_err == "equal_stamp_conflict":
                                            try:
                                                conflict_text = json.dumps(save_data, ensure_ascii=False)
                                                if len(conflict_text.encode("utf-8")) <= MAX_SAVE_BYTES:
                                                    conflict_name = f"{slot}.conflict.json"
                                                    conflict_tmp = save_dir / f".{slot}.conflict.{os.getpid()}.{threading.get_ident()}.tmp"
                                                    conflict_tmp.write_text(conflict_text, encoding="utf-8")
                                                    _replace_with_retry(conflict_tmp, save_dir / conflict_name)
                                                    resp_payload["conflictSaved"] = True
                                                    resp_payload["conflictFile"] = conflict_name
                                            except Exception:
                                                pass
                                    elif order_status == "idempotent":
                                        decision = "idempotent"
                                        resp_code = 200
                                        resp_payload = {
                                            "ok": True,
                                            "idempotent": True,
                                            "localSaved": True,
                                            "slot": slot,
                                            "isolated": bool(pid),
                                        }
                        else:
                            existing = [f for f in save_dir.glob("*.json") if f.is_file() and not f.name.endswith(".conflict.json")]
                            if len(existing) >= MAX_SLOTS_PER_PLAYER:
                                decision = "slot_limit"
                                resp_code = 400
                                resp_payload = {"ok": False, "error": "存档槽数量已达上限"}

                    if decision == "commit":
                        payload_text = json.dumps(save_data, ensure_ascii=False)
                        if len(payload_text.encode("utf-8")) > MAX_SAVE_BYTES:
                            decision = "too_large"
                            resp_code = 413
                            resp_payload = {"ok": False, "error": "存档体积超过 5MB 上限"}
                        else:
                            tmp_path = save_dir / f".{slot}.{os.getpid()}.{threading.get_ident()}.tmp"
                            tmp_path.write_text(payload_text, encoding="utf-8")
                            _replace_with_retry(tmp_path, save_path)
                            resp_code = 200
                            resp_payload = {
                                "ok": True,
                                "idempotent": False,
                                "localSaved": True,
                                "slot": slot,
                                "isolated": bool(pid),
                            }

                # 阶段 2（完全脱离锁与写盘逻辑后独立回包；断连异常绝不触发二次 500 或回写）
                try:
                    self._send_json(resp_code, resp_payload)
                except (BrokenPipeError, ConnectionResetError):
                    pass
            except OverflowError:
                self._send_json(413, {"ok": False, "error": "存档体积超过 5MB 上限"})
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": f"无效的 JSON 请求体: {exc}"})
            except (BrokenPipeError, ConnectionResetError):
                pass
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if path == "/api/feedback":
            try:
                client_ip = self._get_real_client_ip()
                allowed, reason = _check_feedback_rate_limit(client_ip)
                if not allowed:
                    self._send_json(429, {"ok": False, "error": reason})
                    return

                body = self._read_json(MAX_FEEDBACK_BYTES)
                content = str(body.get("content", "")).strip()
                if not content:
                    self._send_json(400, {"ok": False, "error": "请先填写具体意见或问题描述。"})
                    return
                if len(content) > 4000:
                    content = content[:4000]

                nickname = str(body.get("nickname", "")).strip()[:32] or "匿名道友"
                category = str(body.get("category", "gameplay")).strip().lower()
                if category not in ALLOWED_FEEDBACK_CATEGORIES:
                    category = "gameplay"
                try:
                    rating = max(1, min(5, int(body.get("rating", 5))))
                except Exception:
                    rating = 5
                contact = str(body.get("contact", "")).strip()[:80]
                raw_snap = body.get("snapshot")
                snapshot = raw_snap if isinstance(raw_snap, dict) else {}
                # 限制报错条数和长度防止撑爆日志
                if isinstance(snapshot.get("recentErrors"), list):
                    snapshot["recentErrors"] = [
                        {
                            "time": str(e.get("time", ""))[:32],
                            "type": str(e.get("type", "error"))[:24],
                            "message": str(e.get("message", ""))[:300],
                            "source": str(e.get("source", ""))[:180],
                            "line": e.get("line", ""),
                        }
                        for e in snapshot["recentErrors"][:5]
                        if isinstance(e, dict)
                    ]

                now_utc = datetime.now(timezone.utc)
                now_local = datetime.now()
                record = {
                    "id": f"fb_{int(time.time() * 1000)}_{secrets.token_hex(3)}",
                    "createdAt": now_utc.isoformat(),
                    "createdAtLocal": now_local.strftime("%Y-%m-%d %H:%M:%S"),
                    "nickname": nickname,
                    "category": category,
                    "rating": rating,
                    "content": content,
                    "contact": contact,
                    "ipMasked": _mask_ip(client_ip),
                    "playerId": _sanitize_token(self.headers.get("X-Player-Id", ""), 48, ""),
                    "userAgent": str(self.headers.get("User-Agent", ""))[:220],
                    "snapshot": snapshot,
                }

                line = json.dumps(record, ensure_ascii=False)
                with _FEEDBACK_LOCK:
                    FEEDBACK_DIR.mkdir(parents=True, exist_ok=True)
                    with FEEDBACK_FILE.open("a", encoding="utf-8") as fh:
                        fh.write(line + "\n")

                self._send_json(200, {
                    "ok": True,
                    "id": record["id"],
                    "message": "感谢道友谏言，已送达开发者后台！",
                })
            except OverflowError:
                self._send_json(413, {"ok": False, "error": "反馈内容超过 32KB 限制，请精简后再提交。"})
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": f"无效的 JSON 请求体: {exc}"})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": f"保存反馈失败: {exc}"})
            return

        if path == "/api/llm":
            # 安全防线：默认仅允许纯本机环回请求（反代/Cloudflare Tunnel 一律视为公网并拒绝）
            if not ALLOW_PUBLIC_LLM and not self._is_true_local_request():
                self._send_json(403, {
                    "ok": False,
                    "public_disabled": True,
                    "error": "公网试玩服已出于安全关闭外部模型代理，已自动为您启用内置【离线天道智脑】，可随时继续问策！",
                })
                return

            try:
                body = self._read_json(MAX_LLM_BYTES)
                endpoint = str(body.get("endpoint", "http://127.0.0.1:11434/v1/chat/completions")).strip()
                model = str(body.get("model", "qwen2.5:7b")).strip()
                messages = body.get("messages", [])

                # 仅纯本机直连允许调用 codex:// CLI（公网即使开 ALLOW_PUBLIC_LLM 也禁止本机命令执行）
                if endpoint.lower().startswith("codex://"):
                    if not self._is_true_local_request():
                        self._send_json(403, {"ok": False, "error": "Codex CLI 仅限本机本地开发使用"})
                        return
                    codex_bin = shutil.which("codex") or shutil.which("codex.cmd")
                    if not codex_bin:
                        local_app = os.environ.get("LOCALAPPDATA", "")
                        if local_app:
                            matches = sorted(Path(local_app, "OpenAI", "Codex", "bin").glob("*/codex.exe"), reverse=True)
                            if matches:
                                codex_bin = str(matches[0])
                    if not codex_bin:
                        self._send_json(502, {
                            "ok": False,
                            "error": "未检测到官方 codex CLI：请先安装 OpenAI Codex 或运行 setup_chatgpt_codex.ps1 并用 ChatGPT Pro 登录！"
                        })
                        return
                    prompt_parts = []
                    for m in messages:
                        role = m.get("role", "user")
                        txt = str(m.get("content", "")).strip()
                        if txt:
                            prompt_parts.append(f"[{role}] {txt}")
                    full_prompt = "\n".join(prompt_parts)
                    cmd = [codex_bin, "exec", "--skip-git-repo-check", "--sandbox", "read-only"]
                    if model and model.lower() not in ("auto", "default"):
                        cmd += ["-m", model]
                    cmd.append(full_prompt)
                    proc = subprocess.run(cmd, stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=45)
                    out = (proc.stdout or "").strip()
                    if proc.returncode != 0 and not out:
                        err_msg = (proc.stderr or f"codex 退出码 {proc.returncode}").strip()[:240]
                        self._send_json(502, {"ok": False, "error": f"Codex CLI 调用失败: {err_msg}"})
                        return
                    self._send_json(200, {"ok": True, "content": out})
                    return

                if not (endpoint.startswith("http://127.0.0.1") or endpoint.startswith("http://localhost") or endpoint.startswith("https://")):
                    self._send_json(400, {"ok": False, "error": "Invalid endpoint URL"})
                    return
                api_key = str(body.get("apiKey", "")).strip()
                payload = json.dumps({
                    "model": model,
                    "messages": messages,
                    "temperature": float(body.get("temperature", 0.8)),
                    "max_tokens": int(body.get("max_tokens", 320)),
                }).encode("utf-8")
                headers = {"Content-Type": "application/json"}
                if api_key:
                    headers["Authorization"] = f"Bearer {api_key}"
                req = urllib.request.Request(endpoint, data=payload, headers=headers, method="POST")
                with urllib.request.urlopen(req, timeout=25) as resp:
                    res_data = json.loads(resp.read().decode("utf-8"))
                content = ""
                if "choices" in res_data and res_data["choices"]:
                    content = res_data["choices"][0].get("message", {}).get("content", "")
                elif "message" in res_data:
                    content = res_data["message"].get("content", "")
                self._send_json(200, {"ok": True, "content": content})
            except OverflowError:
                self._send_json(413, {"ok": False, "error": "请求体积过大"})
            except (json.JSONDecodeError, UnicodeDecodeError, ValueError) as exc:
                self._send_json(400, {"ok": False, "error": f"无效的 JSON 请求体: {exc}"})
            except urllib.error.HTTPError as exc:
                err_body = exc.read().decode("utf-8", errors="replace")[:200]
                self._send_json(exc.code, {"ok": False, "error": f"模型服务返回 HTTP {exc.code}: {err_body}"})
            except urllib.error.URLError as exc:
                self._send_json(502, {"ok": False, "error": f"无法连接模型服务: {exc.reason}"})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"error": "Unknown API route"})

    def log_message(self, format, *args):
        first = str(args[0]) if args else ""
        if "/api/" in first or " 403 " in first or " 500 " in first:
            client_ip = _mask_ip(self._get_real_client_ip())
            sys.stderr.write(f"[{datetime.now().strftime('%H:%M:%S')}] {client_ip} - {format % args}\n")


class ThreadingHTTPServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def _parse_cli_args():
    parser = argparse.ArgumentParser(description="灵枢纪元：万象宗门 — 生产级多用户试玩服务器")
    parser.add_argument("port_pos", nargs="?", type=int, help="可选位置参数：监听端口（兼容旧版启动命令）")
    parser.add_argument("--host", default=None, help=f"监听地址（默认 {DEFAULT_HOST}）")
    parser.add_argument("--port", type=int, default=None, help=f"监听端口（默认 {DEFAULT_PORT}）")
    parser.add_argument("--public", action="store_true", help="显式绑定 0.0.0.0 供局域网/公网试玩")
    args = parser.parse_args()

    host = args.host
    if args.public:
        host = "0.0.0.0"
    elif host is None:
        if os.environ.get("LINGSHU_PUBLIC", "").strip() in ("1", "true", "yes"):
            host = "0.0.0.0"
        else:
            host = DEFAULT_HOST

    port = args.port if args.port is not None else (args.port_pos if args.port_pos is not None else DEFAULT_PORT)
    return host, port


if __name__ == "__main__":
    bind_host, bind_port = _parse_cli_args()
    lan_ip = _detect_lan_ip()
    print("============================================================")
    print("  灵枢纪元：万象宗门 (LingShu Era) — 多用户公网试玩服务器")
    print(f"  监听地址: {bind_host}:{bind_port}")
    print(f"  本机试玩: http://127.0.0.1:{bind_port}/")
    if bind_host in ("0.0.0.0", "::"):
        print(f"  局域网/公网: http://{lan_ip}:{bind_port}/  (请替换为你的公网IP/域名)")
    print(f"  意见看板: http://127.0.0.1:{bind_port}/feedback.html  (口令: LINGSHU_ADMIN_KEY)")
    print(f"  安全策略: 静态白名单已启用 | 玩家存档按 X-Player-Id 隔离 | 公网LLM={'开放' if ALLOW_PUBLIC_LLM else '锁定(仅纯本机)'}")
    print(f"  性能优化: Gzip 压缩 + ETag(no-cache) 实时热更新")
    print("============================================================")
    with ThreadingHTTPServer((bind_host, bind_port), LingShuHandler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n服务器已停止。")
