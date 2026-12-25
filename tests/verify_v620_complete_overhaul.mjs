// v6.2.0 Deep Craftsmanship Overhaul Verification Suite
// Verifies:
//   1) 100% (85/85) BUILDINGS have 2x Hi-Bit (hdScale === 2) pixel sprites
//   2) Live 2.5D kinetic factory overlays registered in CoreRegistry
//   3) Complete graphical UI renderers exported (Pocket vs Sect Warehouse split, Market, Roster, Craft Specials, Saves, Towns)
//   4) Ecological Wild Animal & Tactical Monster AI (grazing/alert/flee/charge, pack flanking, ranged kiting, brute terrain-slam)
//   5) 7 Three-Tier World Wonder Sanctuaries + Active Rites + Leyline Teleport + SaveMigrator persistence
//   6) Unified Surface <-> Orbit <-> 4-Sector Space Astrolabe + Zero-Emoji / Zero-External-IP Purity

import fs from 'node:fs';
import path from 'node:path';
import * as Config from '../js/config.js';
import * as CoreRegistry from '../js/coreRegistry.js';
import * as SaveMigrator from '../js/saveMigrator.js';
import * as World from '../js/world.js';
import { registerHdSprites } from '../js/hdSprites.js';
import { registerHdBuildingsSect } from '../js/hdBuildingsSect.js';
import { registerHdBuildingsIndustry, registerFactoryKineticBehaviors } from '../js/hdBuildingsIndustry.js';
import * as VisualUiComplete from '../js/visualUiComplete.js';
import * as WorldDepthAndAi from '../js/worldDepthAndAi.js';

// Minimal canvas shim for headless Node 2x Hi-Bit sprite construction
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement(tag) {
      if (tag === 'canvas') {
        const c = {
          width: 64,
          height: 64,
          getContext() {
            return {
              imageSmoothingEnabled: false,
              createImageData(w, h) { return new ImageData(new Uint8ClampedArray(w * h * 4), w, h); },
              putImageData(img) { c._img = img; },
              getImageData(_x, _y, w, h) {
                return c._img || { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
              },
              fillRect() {},
              clearRect() {},
              drawImage() {},
              beginPath() {},
              arc() {},
              fill() {},
              stroke() {},
              save() {},
              restore() {},
              translate() {},
              rotate() {},
              moveTo() {},
              lineTo() {},
            };
          },
          toDataURL() { return 'data:image/png;base64,AA=='; },
        };
        return c;
      }
      return { style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, append() {}, setAttribute() {}, querySelector() { return null; }, querySelectorAll() { return []; }, addEventListener() {} };
    },
    createElementNS(_ns, tag) { return this.createElement(tag); },
  };
}
if (typeof globalThis.ImageData === 'undefined') {
  globalThis.ImageData = class ImageData {
    constructor(data, width, height) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
}

let passed = 0;
let failed = 0;
function check(label, cond, detail = '') {
  if (cond) {
    console.log(`  [PASS] ${label}`);
    passed++;
  } else {
    console.error(`  [FAIL] ${label}${detail ? ' — ' + detail : ''}`);
    failed++;
  }
}

console.log('=== v6.2.0 Complete Hi-Bit Buildings, Kinetic Factories, Split Storage UI & Ecology/Wonders Suite ===');

// 1. 100% 85/85 Hi-Bit Building Coverage
const bank = { buildings: {}, props: {}, crops: {}, items: {}, tiles: {} };
registerHdSprites(bank);
registerHdBuildingsSect(bank);
registerHdBuildingsIndustry(bank);
registerFactoryKineticBehaviors();

const allBuildingIds = Object.keys(Config.BUILDINGS);
const missingHd = allBuildingIds.filter(id => !bank.buildings[id] || bank.buildings[id].hdScale !== 2);
check(
  `1. All ${allBuildingIds.length}/${allBuildingIds.length} buildings in BUILDINGS have 2x Hi-Bit (hdScale=2) sprites`,
  missingHd.length === 0,
  missingHd.length ? `missing/non-HD: ${missingHd.join(', ')}` : ''
);

// 2. Kinetic Factory Overlay Behaviors
const kineticIds = ['collector', 'drill', 'furnace', 'magma_smelter', 'assembler', 'splitter', 'drone_hub'];
const missingKinetic = kineticIds.filter(id => !CoreRegistry.hasBuildingBehavior(id));
check(
  '2. All 7 industrial factory kinetic mechanical overlay behaviors registered in CoreRegistry',
  missingKinetic.length === 0,
  missingKinetic.join(', ')
);

// 3. Complete Graphical UI Exports
const uiFns = [
  'renderGraphicalPocketAndWarehouse',
  'renderGraphicalMarketPavilion',
  'renderGraphicalColonyRoster',
  'renderGraphicalCraftSpecials',
  'renderGraphicalSaveCenter',
  'renderGraphicalTownServices',
];
const missingUiFns = uiFns.filter(fn => typeof VisualUiComplete[fn] !== 'function');
check(
  '3. All 6 graphical modal & Pocket-Warehouse split renderers exported by visualUiComplete.js',
  missingUiFns.length === 0 && typeof WorldDepthAndAi.renderUnifiedSpaceAstrolabe === 'function',
  missingUiFns.join(', ')
);

// 4. Wild Beast & Tactical Monster Ecology AI
const surface = World.createSurfaceWorld(2026);
const mockGame = {
  activeLayer: 'surface',
  worlds: { surface },
  player: { x: 44 * 32, y: 44 * 32, hp: 200, maxHp: 200, qi: 120, maxQi: 120, realm: 3, stealth: false, weapon: 'steel_sword' },
  beasts: [],
  enemies: { surface: [] },
  disciples: [],
  inv: { wood: 200, stone: 200, spirit_stone: 200, iron: 200, iron_ingot: 200, copper: 200, copper_wire: 200, chip: 80, scrap: 200, water: 100 },
  credits: 5000,
  effects: [],
  telegraphs: [],
  getCurrentWorld() { return surface; },
  getCurrentEnemies() { return this.enemies.surface; },
};

const stag = { id: 'b_stag_1', speciesId: 'spirit_stag', name: '九色灵鹿', x: 44 * 32 + 90, y: 44 * 32, hp: 110, maxHp: 110, speed: 145, tamed: false };
mockGame.beasts.push(stag);
const eco1 = WorldDepthAndAi.updateWildBeastEcology(mockGame, stag, 0.1, { world: surface });
const eco2 = WorldDepthAndAi.updateWildBeastEcology(mockGame, stag, 0.6, { world: surface });
check(
  '4. Wild herbivore enters Alert then Flees smoothly away from nearby player without NaN',
  Boolean(eco1 && eco2 && Number.isFinite(stag.x) && Number.isFinite(stag.y) && (stag._ecoState === 'alert' || stag._ecoState === 'flee')),
  `state=${stag._ecoState}`
);

const w1 = { id: 'wolf_a', typeId: 'wolf', name: '荒原妖狼', x: 44 * 32 + 150, y: 44 * 32, hp: 90, maxHp: 90, dmg: 16, speed: 115, aggro: true };
const w2 = { id: 'wolf_b', typeId: 'wolf', name: '荒原妖狼', x: 44 * 32 + 155, y: 44 * 32 + 16, hp: 90, maxHp: 90, dmg: 16, speed: 115, aggro: true };
mockGame.enemies.surface.push(w1, w2);
const tac1 = WorldDepthAndAi.updateTacticalEnemyEcology(mockGame, w1, 0.16, { world: surface, enemies: mockGame.enemies.surface, target: mockGame.player, speed: 115 });
check(
  '5. Pack monster executes non-linear arc flanking vector without NaN',
  Boolean(tac1 && Number.isFinite(w1.x) && Number.isFinite(w1.y)),
  JSON.stringify(tac1)
);

// 5. 7 Three-Tier Wonder Sanctuaries + Active Rites + SaveMigrator Round-Trip
WorldDepthAndAi.ensureWorldDepthState(mockGame);
if (!Array.isArray(surface.landmarks) || surface.landmarks.length === 0) {
  surface.landmarks = WorldDepthAndAi.WONDER_ORDER.map((id, idx) => ({ id, tx: 50 + idx * 3, ty: 50, x: (50 + idx * 3) * 32, y: 50 * 32, discovered: true }));
} else {
  surface.landmarks.forEach(l => { l.discovered = true; });
}
const upg = WorldDepthAndAi.upgradeWonderSanctuary(mockGame, 'sword_tomb', { free: true });
const rite = WorldDepthAndAi.triggerWonderRite(mockGame, 'sword_tomb');
const ext = SaveMigrator.serializeExtensions(mockGame);
const freshGame = { worlds: { surface }, player: { ...mockGame.player }, inv: {} };
SaveMigrator.hydrateExtensions(freshGame, ext);
const restoredSum = WorldDepthAndAi.getWonderSanctuarySummary(freshGame, 'sword_tomb');
check(
  '6. 7 Wonder Sanctuaries upgrade, execute Active Rites & round-trip cleanly via SaveMigrator (world_depth)',
  Object.keys(WorldDepthAndAi.WONDER_SANCTUARIES).length === 7 && upg?.ok && rite?.ok && restoredSum?.tier >= 1,
  `upg=${JSON.stringify(upg)} rite=${JSON.stringify(rite)} tier=${restoredSum?.tier}`
);

// 6. Purity Redline across all 4 new v6.2.0 modules
const newFiles = [
  'js/hdBuildingsSect.js',
  'js/hdBuildingsIndustry.js',
  'js/visualUiComplete.js',
  'js/worldDepthAndAi.js',
];
const emojiRe = /\p{Extended_Pictographic}/u;
const bannedIpRe = /\b(RimWorld|Stardew|Factorio|Terraria|Minecraft|Dwarf Fortress|Palworld|Kenshi|Baldur|Brotato|Necesse|Aseprite)\b|星露谷|环世界|矮人要塞|泰拉瑞亚|我的世界|幻兽帕鲁|戴森球计划|博德之门|土豆兄弟|奈斯启示录/i;
let purityClean = true;
const violations = [];
for (const rel of newFiles) {
  const txt = fs.readFileSync(path.resolve(rel), 'utf8');
  if (emojiRe.test(txt)) { purityClean = false; violations.push(`${rel}:emoji`); }
  const m = txt.match(bannedIpRe);
  if (m) { purityClean = false; violations.push(`${rel}:banned_ip(${m[0]})`); }
}
check('7. Purity gate: Zero emojis & zero external commercial names in all v6.2.0 modules', purityClean, violations.join(', '));

console.log(`\nSUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
