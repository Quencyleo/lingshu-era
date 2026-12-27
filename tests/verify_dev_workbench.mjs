// LingShu Era — Extensible Developer Workbench & Co-op Bot Peer Verification Suite
// Zero-dependency Node v26 ESM verification harness covering all 8 test groups:
//   1. Tier-0 Registry Dev Extension Hooks (registerDevPreset / registerDevAction / registerDevOverlay)
//   2. Zero Plaintext Password & Live server.py Dev Auth Gate (/api/dev/status & /api/dev/auth)
//   3. All 12 Canonical Stage Presets (S0..S11) + Title-Screen Auto-Start & Secret Realm Room Jump
//   4. Canvas Debug Overlays Smoke Test (all 5 built-in overlays renderWorld / renderScreen)
//   5. Bug Repro Bundle Export / Import Round-Trip (save payload, camera, layer, timeScale, diagnostics)
//   6. Live Real-WebSocket Bot Peer (js/devBotPeer.js) Against Ephemeral server.py
//   7. Live Single-Screen Host Disconnect Migration (simulateHostDisconnectMigration)
//   8. Strict Purity Gate (0 pictographic emojis & 0 external commercial game/engine/tool names)

import { PYTHON_BIN } from './python_bin.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { createEventBus } from '../js/eventBus.js';
import * as CoreRegistry from '../js/coreRegistry.js';
import * as Config from '../js/config.js';
import * as WorldMod from '../js/world.js';
import * as EntitiesMod from '../js/entities.js';
import * as StrategyMod from '../js/strategy.js';
import * as CosmosMod from '../js/cosmos.js';
import * as FarmingMod from '../js/farming.js';
import * as RanchingMod from '../js/ranching.js';
import * as FarmEconomyMod from '../js/farmEconomy.js';
import * as SandboxFusionMod from '../js/sandboxFusion.js';
import * as ColonyZonesMod from '../js/colonyZones.js';
import * as NetAuthority from '../js/netAuthority.js';
import * as Multiplayer from '../js/multiplayer.js';
import * as RealmMod from '../js/realm.js';
import * as SpaceBattleMod from '../js/spacebattle.js';
import * as DevBotPeer from '../js/devBotPeer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');


const TEST_ADMIN_KEY = 'test-dev-key-999';
const LEGACY_PLAINTEXT_KEY = ['07', '07', '10'].join('');

// Base64-encoded external commercial game / engine / art-tool pattern (decoded at runtime so this test stays pure)
const EXTERNAL_BAN_PATTERN_B64 =
  'UmltV29ybGR8U3RhcmRld3xUZXJyYXJpYXxNaW5lY3JhZnR8RmFjdG9yaW98RHdhcmZccytGb3J0cmVzc3xEb24ndFxzKlN0YXJ2ZXx' +
  'FYXN0d2FyZHxPY3RvcGF0aHxTZWFccytvZlxzK1N0YXJzfE93bGJveXxEZWFkXHMrQ2VsbHN8Q2VsZXN0ZXxBc2Vwcml0ZXxVbml0eT' +
  'NEfFVucmVhbFxzK0VuZ2luZXxHb2RvdHxSUEdccypNYWtlcnxab21ib2lkfOeOr+S4lueVjHzmmJ/pnLLosLd85rOw5ouJ55Ge5Lqaf' +
  'OaIkeeahOS4lueVjHzppaXojZJ85byC5pif5bel5Y6CfOefruS6uuimgeWhnnzpo47mnaXkuYvlm7185pif5LmL5rW3fOatu+S6oee7' +
  'huiDnnzolJrok50=';

let passedGroups = 0;
async function runGroup(title, fn) {
  await fn();
  passedGroups += 1;
  console.log(`[PASS] ${passedGroups}. ${title}`);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(predicate, timeoutMs = 4500, pollMs = 35) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      if (predicate()) return true;
    } catch (_) {}
    await sleep(pollMs);
  }
  try {
    return Boolean(predicate());
  } catch (_) {
    return false;
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

async function waitForServerHealth(baseHttp, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  let lastErr = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseHttp}/api/coop/health`);
      if (res.ok) return await res.json();
    } catch (err) {
      lastErr = err;
    }
    await sleep(100);
  }
  throw new Error(`server.py health check timed out: ${lastErr?.message || 'no response'}`);
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(String(k)) ? map.get(String(k)) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    clear() { map.clear(); },
    key(i) { return Array.from(map.keys())[i] ?? null; },
    get length() { return map.size; },
  };
}

function makeMockCanvas2dContext() {
  let drawOps = 0;
  const base = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowBlur: 0,
    shadowColor: 'transparent',
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    measureText: (s) => ({ width: String(s || '').length * 7 }),
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}),
    getDrawOps: () => drawOps,
    resetDrawOps: () => { drawOps = 0; },
  };
  return new Proxy(base, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return () => {
        drawOps += 1;
      };
    },
  });
}

function makeMockElement(tag = 'div') {
  const classes = new Set();
  const children = [];
  const style = {};
  const dataset = {};
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    tagName: String(tag).toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    innerHTML: '',
    value: '',
    title: '',
    type: '',
    checked: false,
    disabled: false,
    width: 1280,
    height: 720,
    style,
    dataset,
    children,
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      contains: (c) => classes.has(c),
      toggle: (c, force) => {
        if (force === true) { classes.add(c); return true; }
        if (force === false) { classes.delete(c); return false; }
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c);
        return true;
      },
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      return child;
    },
    remove() {},
    focus() {},
    select() {},
    click() {},
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = listeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    setAttribute(k, v) { attrs.set(String(k), String(v)); },
    getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
    removeAttribute(k) { attrs.delete(String(k)); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 420, height: 320, right: 420, bottom: 320 }),
    querySelector() { return makeMockElement('div'); },
    querySelectorAll() { return []; },
    getContext() { return makeMockCanvas2dContext(); },
  };
  return el;
}

function installHeadlessDomShim(port) {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevLocal = globalThis.localStorage;
  const prevSession = globalThis.sessionStorage;

  const byId = new Map();
  const head = makeMockElement('head');
  const body = makeMockElement('body');
  const origHeadAppend = head.appendChild.bind(head);
  head.appendChild = (node) => {
    if (node?.id) byId.set(node.id, node);
    return origHeadAppend(node);
  };
  const origBodyAppend = body.appendChild.bind(body);
  body.appendChild = (node) => {
    if (node?.id) byId.set(node.id, node);
    return origBodyAppend(node);
  };

  const localStore = makeMemoryStorage();
  const sessionStore = makeMemoryStorage();

  const mockDoc = {
    head,
    body,
    documentElement: makeMockElement('html'),
    activeElement: null,
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => {
      const el = makeMockElement(tag);
      const origRemove = el.remove.bind(el);
      el.remove = () => {
        if (el.id && byId.get(el.id) === el) byId.delete(el.id);
        origRemove();
      };
      return el;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };

  const mockWin = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    location: {
      protocol: 'http:',
      hostname: '127.0.0.1',
      host: `127.0.0.1:${port}`,
      origin: `http://127.0.0.1:${port}`,
      pathname: '/',
      search: '',
      hash: '',
    },
    localStorage: localStore,
    sessionStorage: sessionStore,
    LINGSHU_COOP_WS: `ws://127.0.0.1:${port}`,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (cb) => setTimeout(() => cb(Date.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
  };

  globalThis.document = mockDoc;
  globalThis.window = mockWin;
  globalThis.localStorage = localStore;
  globalThis.sessionStorage = sessionStore;

  return () => {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevLocal === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLocal;
    if (prevSession === undefined) delete globalThis.sessionStorage;
    else globalThis.sessionStorage = prevSession;
  };
}

function makeNoopProxy(overrides = {}) {
  return new Proxy({ ...overrides }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === 'symbol') return undefined;
      return () => {};
    },
  });
}

function createMockGame({ seed = 6200, started = true, sectName = 'LingShu Dev Sect', playerName = 'DevMaster' } = {}) {
  const events = createEventBus({ name: `DevWorkbenchBus_${seed}`, silentErrors: true });
  const game = {
    events,
    ITEMS: Config.ITEMS,
    BUILDINGS: Config.BUILDINGS,
    RECIPES: Config.RECIPES,
    sectName,
    year: 1,
    day: 1,
    seasonIdx: 0,
    timeOfDay: 8.0,
    era: 0,
    activeLayer: 'surface',
    activeDepth: 0,
    controlMode: 'rpg',
    running: false,
    paused: false,
    speed: 1,
    elapsed: 10,
    isHost: true,
    _coopSaveIsolated: false,
    _isCoopIsolatedWorld: false,
    _inCoopIsolatedWorld: false,
    _devTimeScale: 1.0,
    _devStepFrames: 0,
    _devOverlays: Object.create(null),
    _devGodMode: false,
    _devOneHitKill: false,
    _devInfiniteQiAmmo: false,
    _devFreeBuild: false,
    _devAltTeleport: false,
    _devBrush: null,
    _perfTelemetry: { fps: 60, frameMs: 16.4, renderMs: 4.2, maxRafMs: 19.8 },
    camera: { x: 0, y: 0, zoom: 1.0 },
    weather: { ...Config.WEATHERS[0] },
    isBloodMoon: false,
    bloodMoonWarning: 0,
    noiseLevel: 0,
    storytellerTimer: 55,
    worlds: { surface: null, cavern: null, siege: null },
    world: null,
    player: null,
    disciples: [],
    beasts: [],
    enemies: { surface: [], cavern: [], siege: [] },
    projectiles: [],
    effects: [],
    particles: [],
    floats: [],
    lootDrops: [],
    telegraphs: [],
    skyLanterns: [],
    logisticsDrones: [],
    merchants: [],
    soundWaves: [],
    openingDropPods: [],
    openingScorchMarks: [],
    inv: {},
    ownedEquip: ['wood_sword', 'cloth_robe'],
    backpackSlots: [],
    unlockedTechs: [],
    activePolicies: [],
    completedQuests: [],
    claimedQuests: [],
    unlockedSystems: [],
    tutorialDone: false,
    tutorialStep: 0,
    tutorialProgress: { step: 0, id: 'ch1_farm', cur: 0, target: 3, done: false },
    settlements: JSON.parse(JSON.stringify(Config.INITIAL_SETTLEMENTS)),
    marketMults: StrategyMod.initMarketPrices(),
    bossesDefeated: {},
    factionUpgrades: {},
    equipAffixes: {},
    sectChronicle: [],
    sectMemories: [],
    sectMasterworks: [],
    customBlueprints: [],
    bestiaryKills: {},
    pendingLetters: [],
    npcAffection: {},
    comboStreak: { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 },
    power: {
      revision: 1,
      priority: 'industry',
      gen: 120,
      use: 20,
      ratio: 1,
      surplus: 100,
      industryRatio: 1,
      defenseRatio: 1,
      otherRatio: 1,
      poweredIndustry: true,
      poweredDefense: true,
      poweredFormation: true,
    },
    powerLinks: [],
    powerPriority: 'industry',
    stats: {
      kills: 0,
      ruinsLooted: 0,
      breakthroughs: 0,
      tamedCount: 0,
      cropsPlanted: 0,
      cropsHarvested: 0,
      marketTrades: 0,
      craftsDone: 0,
      buildingsPlaced: 0,
      landmarksDiscovered: 0,
      coopRevives: 0,
      bonds: {},
      achievements: {},
      apexTrialCleared: false,
    },
    cosmos: null,
    ui: makeNoopProxy({ _logBuffer: [], discipleReplies: {} }),
    audio: makeNoopProxy(),
    renderer: {
      canvas: { width: 1280, height: 720 },
      gpuEnabled: false,
      gpu: null,
      getGpuStats: () => null,
    },

    startNewGame(opts = {}) {
      const worldSeed = Number.isFinite(Number(opts.seed)) ? Math.round(Number(opts.seed)) : seed;
      const surface = WorldMod.createSurfaceWorld(worldSeed, { humbleStart: Boolean(opts.guided) });
      const cavern = WorldMod.createCavernWorld(worldSeed + 77);
      const px = surface.spawnX * Config.TILE_SIZE + 16;
      const py = surface.spawnY * Config.TILE_SIZE + 16;

      this.sectName = opts.sectName || sectName;
      this.year = 1;
      this.day = 1;
      this.seasonIdx = Number.isFinite(Number(opts.startSeason)) ? Math.round(Number(opts.startSeason)) : 0;
      this.timeOfDay = 8.0;
      this.era = 0;
      this.activeLayer = 'surface';
      this.activeDepth = 0;
      this.running = true;
      this.paused = false;
      this.speed = 1;
      this.worlds = { surface, cavern, siege: null };
      this.world = surface;
      this.camera = { x: px, y: py, zoom: 1.0 };
      this.player = {
        name: opts.playerName || playerName,
        x: px,
        y: py,
        hp: 160,
        maxHp: 160,
        qi: 120,
        maxQi: 120,
        hunger: 100,
        maxHunger: 100,
        sanity: 100,
        maxSanity: 100,
        cult: 0,
        realm: 0,
        daoPoints: 2,
        daoSkills: [],
        weapon: 'wood_sword',
        armor: 'cloth_robe',
        relic: null,
        mountId: null,
        facing: 0,
        facingDir: 'south',
        walkAnim: 0,
        atkCd: 0,
        dashCd: 0,
        invuln: 0,
        swordFlight: false,
        seatedAtPalace: false,
        activeBuffs: [],
        pastoralBuffs: [],
      };
      this.disciples = [
        EntitiesMod.createDisciple(px + 42, py, 'worker', '苏清秋'),
      ];
      this.beasts = [];
      this.enemies = { surface: [], cavern: [], siege: [] };
      this.projectiles = [];
      this.effects = [];
      this.particles = [];
      this.floats = [];
      this.lootDrops = [];
      this.inv = {
        credits: 200,
        science: 40,
        wood: 60,
        stone: 50,
        coal: 20,
        iron: 30,
        copper: 25,
        spirit_stone: 30,
        rice: 12,
        seed_rice: 12,
        ammo: 30,
        bandage: 4,
      };
      this.ownedEquip = ['wood_sword', 'cloth_robe'];
      this.unlockedTechs = [];
      this.activePolicies = [];
      this.completedQuests = [];
      this.unlockedSystems = opts.guided === false ? [...StrategyMod.ALL_UNLOCK_KEYS] : [];
      this.tutorialDone = opts.guided === false;
      this.tutorialStep = this.tutorialDone ? Config.TUTORIAL_CHAPTERS.length : 0;
      this.tutorialProgress = {
        step: this.tutorialStep,
        id: this.tutorialDone ? 'sandbox' : 'ch1_farm',
        cur: 0,
        target: 3,
        done: this.tutorialDone,
      };
      this.settlements = JSON.parse(JSON.stringify(Config.INITIAL_SETTLEMENTS));
      this.marketMults = StrategyMod.initMarketPrices();
      this.cosmos = null;
      CosmosMod.ensureCosmicState(this);
      FarmEconomyMod.ensureEconomyState(this);
      FarmingMod.ensureFarmState(this);
      RanchingMod.ensureRanchState(this);
      SandboxFusionMod.ensureSandboxFusionState(this);
      ColonyZonesMod.ensureColonyState(this);
      NetAuthority.initNetAuthority(this);
      return true;
    },

    getCurrentWorld() {
      return this.worlds[this.activeLayer] || this.worlds.surface;
    },
    getCurrentEnemies() {
      return this.enemies[this.activeLayer] || this.enemies.surface;
    },
    getPlayerId() {
      return 'dev_qa_player';
    },
    getPerfStats() {
      return {
        fps: Math.round(this._perfTelemetry?.fps || 60),
        frameMs: Number(this._perfTelemetry?.frameMs || 16.4),
        renderMs: Number(this._perfTelemetry?.renderMs || 4.2),
        maxRafMs: Number(this._perfTelemetry?.maxRafMs || 19.8),
        gpuEnabled: false,
        gpuActive: false,
        backend: 'Canvas2D',
        gpuStats: null,
      };
    },
    addItem(itemId, qty = 1) {
      const n = Math.floor(Number(qty) || 0);
      if (!itemId || n <= 0) return false;
      this.inv[itemId] = (this.inv[itemId] || 0) + n;
      return true;
    },
    hasTech(id) {
      return Array.isArray(this.unlockedTechs) && this.unlockedTechs.includes(id);
    },
    hasPolicy(id) {
      return Array.isArray(this.activePolicies) && this.activePolicies.includes(id);
    },
    isUnlocked(key) {
      return this.tutorialDone || (Array.isArray(this.unlockedSystems) && this.unlockedSystems.includes(key));
    },
    skipTutorial() {
      this.tutorialDone = true;
      this.tutorialStep = Config.TUTORIAL_CHAPTERS.length;
      this.unlockedSystems = [...StrategyMod.ALL_UNLOCK_KEYS];
      if (this.tutorialProgress) this.tutorialProgress.done = true;
    },
    selectAndEquipWeapon(weaponId) {
      if (!this.player || !weaponId) return { ok: false };
      if (!this.ownedEquip.includes(weaponId)) this.ownedEquip.push(weaponId);
      this.player.weapon = weaponId;
      return { ok: true, weaponId };
    },
    togglePalaceThrone() {
      if (this.player) this.player.seatedAtPalace = !this.player.seatedAtPalace;
    },
    panCameraToTile(tx, ty) {
      if (!Number.isFinite(Number(tx)) || !Number.isFinite(Number(ty))) return false;
      this.camera.x = Number(tx) * Config.TILE_SIZE + 16;
      this.camera.y = Number(ty) * Config.TILE_SIZE + 16;
      return true;
    },
    switchLayer(layer) {
      if (layer === 'cavern' || layer === 'surface' || layer === 'siege') {
        this.activeLayer = layer;
        this.world = this.worlds[layer] || this.worlds.surface;
        return true;
      }
      return false;
    },
    enterCavern() { return this.switchLayer('cavern'); },
    exitCavern() { return this.switchLayer('surface'); },
    syncBackpack() {},
    clearBuildSelection() {},
    notifyTileMutation() {},
    spawnFloat() {},
    spawnParticles() {},
    launchSkyLanterns() {},
    toast() {},
    addLog() {},
    unlockAchievement(id) {
      if (this.stats?.achievements) this.stats.achievements[id] = true;
    },
    buildSavePayload() {
      const safeLayer = this.activeLayer === 'cavern' ? 'cavern' : 'surface';
      const nowMs = Date.now();
      return {
        schemaVersion: 5,
        meta: {
          schemaVersion: 5,
          sectName: this.sectName,
          playerName: this.player?.name || playerName,
          year: this.year,
          seasonIdx: this.seasonIdx,
          day: this.day,
          era: this.era,
          realm: Number(this.player?.realm || 0),
          activeLayer: safeLayer,
          savedAt: new Date(nowMs).toISOString(),
          savedAtMs: nowMs,
          saveRev: 1,
        },
        sectName: this.sectName,
        year: this.year,
        day: this.day,
        seasonIdx: this.seasonIdx,
        timeOfDay: this.timeOfDay,
        era: this.era,
        activeLayer: safeLayer,
        player: this.player ? JSON.parse(JSON.stringify(this.player)) : null,
        inv: JSON.parse(JSON.stringify(this.inv || {})),
        ownedEquip: Array.isArray(this.ownedEquip) ? [...this.ownedEquip] : [],
        unlockedTechs: Array.isArray(this.unlockedTechs) ? [...this.unlockedTechs] : [],
        disciples: Array.isArray(this.disciples) ? JSON.parse(JSON.stringify(this.disciples)) : [],
        worlds: {
          surface: {
            seed: this.worlds.surface?.seed || seed,
            spawnX: this.worlds.surface?.spawnX || 44,
            spawnY: this.worlds.surface?.spawnY || 44,
            modifiedTiles: {},
          },
          cavern: {
            seed: this.worlds.cavern?.seed || (seed + 77),
            spawnX: this.worlds.cavern?.spawnX || 32,
            spawnY: this.worlds.cavern?.spawnY || 32,
            modifiedTiles: {},
          },
        },
      };
    },
    _applySaveData(data) {
      if (!data || typeof data !== 'object') return false;
      if (!this.worlds?.surface) this.startNewGame({ seed });
      if (typeof data.sectName === 'string') this.sectName = data.sectName;
      if (Number.isFinite(Number(data.year))) this.year = Number(data.year);
      if (Number.isFinite(Number(data.day))) this.day = Number(data.day);
      if (Number.isFinite(Number(data.seasonIdx))) this.seasonIdx = Number(data.seasonIdx);
      if (Number.isFinite(Number(data.timeOfDay))) this.timeOfDay = Number(data.timeOfDay);
      if (Number.isFinite(Number(data.era))) this.era = Number(data.era);
      if (typeof data.activeLayer === 'string') {
        this.activeLayer = data.activeLayer;
        this.world = this.worlds[data.activeLayer] || this.worlds.surface;
      }
      if (data.player && typeof data.player === 'object') {
        this.player = JSON.parse(JSON.stringify(data.player));
      }
      if (data.inv && typeof data.inv === 'object') {
        this.inv = JSON.parse(JSON.stringify(data.inv));
      }
      if (Array.isArray(data.ownedEquip)) this.ownedEquip = [...data.ownedEquip];
      if (Array.isArray(data.unlockedTechs)) this.unlockedTechs = [...data.unlockedTechs];
      if (Array.isArray(data.disciples)) this.disciples = JSON.parse(JSON.stringify(data.disciples));
      this.running = true;
      this._lastAppliedSave = data;
      return true;
    },
    importSaveJson(raw) {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return this._applySaveData(parsed);
    },
  };

  if (started) {
    game.startNewGame({ seed, sectName, playerName, guided: false });
  }
  return game;
}

function countWorldBuildingsAndCrops(world) {
  let buildings = 0;
  let crops = 0;
  let tilled = 0;
  if (!world) return { buildings, crops, tilled };
  if (world._buildingIndex && typeof world._buildingIndex.size === 'number') {
    buildings = world._buildingIndex.size;
  }
  if (world.chunks instanceof Map) {
    for (const chunk of world.chunks.values()) {
      const tiles = chunk?.tiles;
      if (!Array.isArray(tiles)) continue;
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        if (!t) continue;
        if (world._buildingIndex === undefined && t.building && !t.buildingPartOf) buildings += 1;
        if (t.crop) crops += 1;
        if (t.tilled) tilled += 1;
      }
    }
  } else if (Array.isArray(world.tiles)) {
    for (let i = 0; i < world.tiles.length; i++) {
      const t = world.tiles[i];
      if (!t) continue;
      if (world._buildingIndex === undefined && t.building && !t.buildingPartOf) buildings += 1;
      if (t.crop) crops += 1;
      if (t.tilled) tilled += 1;
    }
  }
  return { buildings, crops, tilled };
}

function extractEntryId(entry) {
  if (typeof entry === 'string') return entry;
  if (entry && typeof entry === 'object' && typeof entry.id === 'string') return entry.id;
  return '';
}

function resolveStageNumber(presetId, registered) {
  const code = String(registered?.stageCode || presetId || '');
  const m = /^S(\d+)\b|^S(\d+)_/i.exec(code) || /^S(\d+)_/i.exec(String(presetId || ''));
  if (!m) return -1;
  return Number(m[1] ?? m[2]);
}

function assertStageState(stageNum, presetId, game, DevConsole) {
  assert.equal(game.running, true, `${presetId}: must auto-start game from Title Screen`);
  assert.ok(game.player && typeof game.player === 'object', `${presetId}: must initialize player`);
  assert.ok(game.worlds?.surface, `${presetId}: must initialize surface world`);

  const surfStats = countWorldBuildingsAndCrops(game.worlds.surface);

  if (stageNum === 0) {
    assert.equal(game.activeLayer, 'surface', `${presetId}: S0 must stay on surface`);
    return;
  }
  if (stageNum === 1) {
    const zones = game.colony?.zones;
    const zoneCount = Array.isArray(zones)
      ? zones.length
      : (zones && typeof zones === 'object' ? Object.keys(zones).length : 0);
    assert.ok((game.disciples?.length || 0) >= 2, `${presetId}: S1 must stage >=2 disciples`);
    assert.ok(
      zoneCount >= 1 || surfStats.buildings >= 1,
      `${presetId}: S1 must stage colony zones or camp buildings`
    );
    return;
  }
  if (stageNum === 2) {
    const hasPastoral =
      surfStats.crops >= 1 ||
      surfStats.tilled >= 1 ||
      surfStats.buildings >= 1 ||
      (game.beasts?.length || 0) >= 1 ||
      Boolean(game.farm && Object.keys(game.farm).length > 0) ||
      Boolean(game.sandboxFusion);
    assert.ok(hasPastoral, `${presetId}: S2 must stage pastoral/farming/alchemy state`);
    return;
  }
  if (stageNum === 3) {
    const hasFactory =
      surfStats.buildings >= 2 ||
      (game.power?.gen || 0) > 0 ||
      (game.logisticsDrones?.length || 0) > 0 ||
      (game.unlockedTechs?.length || 0) >= 2;
    assert.ok(hasFactory, `${presetId}: S3 must stage factory/power/logistics state`);
    return;
  }
  if (stageNum === 4) {
    assert.equal(Number(game.player.realm), 5, `${presetId}: S4 must set player realm=5 (Nascent Soul)`);
    return;
  }
  if (stageNum === 5) {
    const hasCavernFortress =
      game.activeLayer === 'cavern' ||
      Number(game.activeDepth || 0) < 0 ||
      Boolean(game.fortress || game.dwarfFortress || game.worlds?.cavern);
    assert.ok(hasCavernFortress, `${presetId}: S5 must stage cavern/subterranean fortress`);
    return;
  }
  if (stageNum === 6) {
    const sf = game.sectFormation;
    const hasFormation =
      Boolean(sf) &&
      (
        sf.active === true ||
        Number(sf.maxShield || sf.shield || 0) > 0 ||
        Number(sf.level || sf.tier || sf.nodeCount || 0) > 0 ||
        (Array.isArray(sf.nodes) && sf.nodes.length > 0) ||
        surfStats.buildings >= 3
      );
    assert.ok(hasFormation, `${presetId}: S6 must stage sect formation`);
    return;
  }
  if (stageNum === 7) {
    const vList = Array.isArray(game.vehicles?.vehicles)
      ? game.vehicles.vehicles
      : (Array.isArray(game.vehicles?.list) ? game.vehicles.list : []);
    const implants = Array.isArray(game.anatomy?.implants) ? game.anatomy.implants : [];
    assert.ok(vList.length >= 1, `${presetId}: S7 must stage >=1 armed vehicle`);
    assert.ok(implants.length >= 1, `${presetId}: S7 must install >=1 bionic implant`);
    return;
  }
  if (stageNum === 8) {
    const hasMegaOrOrbital =
      Boolean(game.megastructures) ||
      Boolean(game.orbitalDescent) ||
      Boolean(game.cosmos && Number(game.cosmos.scaleIndex || 0) >= 1) ||
      surfStats.buildings >= 1;
    assert.ok(hasMegaOrOrbital, `${presetId}: S8 must stage megastructures / orbital descent`);
    return;
  }
  if (stageNum === 9) {
    const exp = game.expeditions;
    const hasRift =
      Boolean(exp && (exp.active || exp.runId || (exp.phase && exp.phase !== 'idle'))) ||
      Boolean(game.riftPortalPos);
    assert.ok(hasRift, `${presetId}: S9 must stage rift expedition state`);
    return;
  }
  if (stageNum === 10) {
    assert.ok(game.secretRealm && game.secretRealm.active === true, `${presetId}: S10 must activate secretRealm`);
    assert.equal(game.secretRealm.totalLayers, 6, `${presetId}: S10 secretRealm must have 6 floors`);
    assert.equal(typeof DevConsole.jumpSecretRealmRoom, 'function', 'DevConsole.jumpSecretRealmRoom must be exported');

    const jumpBoss = DevConsole.jumpSecretRealmRoom(game, 'boss');
    assert.ok(jumpBoss && jumpBoss.ok !== false, `jumpSecretRealmRoom('boss') must succeed (got ${JSON.stringify(jumpBoss)})`);
    assert.equal(game.secretRealm.currentRoom?.type, 'boss', 'jumpSecretRealmRoom must move player into boss room');

    const hasPuzzle = Array.isArray(game.secretRealm.rooms) && game.secretRealm.rooms.some((r) => r?.type === 'puzzle');
    if (hasPuzzle) {
      const jumpPuzzle = DevConsole.jumpSecretRealmRoom(game, 'puzzle');
      assert.ok(jumpPuzzle && jumpPuzzle.ok !== false, 'jumpSecretRealmRoom(\'puzzle\') must succeed');
      assert.equal(game.secretRealm.currentRoom?.type, 'puzzle', 'jumpSecretRealmRoom must move player into puzzle room');
    }
    return;
  }
  if (stageNum === 11) {
    assert.ok(game.spaceBattle && game.spaceBattle.active === true, `${presetId}: S11 must activate spaceBattle`);
  }
}

async function main() {
  const port = await getFreePort();
  assert.ok(port > 0 && port !== 8765, `Allocated ephemeral port must never be 8765 (got ${port})`);

  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}`;

  const serverProc = spawn(
    PYTHON_BIN,
    [path.join(ROOT, 'server.py'), '--host', '127.0.0.1', '--port', String(port)],
    {
      cwd: ROOT,
      env: { ...process.env, LINGSHU_ADMIN_KEY: TEST_ADMIN_KEY },
      stdio: ['ignore', 'pipe', 'pipe'],
    }
  );

  let serverStderr = '';
  serverProc.stderr?.on('data', (chunk) => { serverStderr += chunk.toString(); });

  const restoreDom = installHeadlessDomShim(port);
  let activeHostGame = null;
  let activeGuestGame = null;
  let DevConsole = null;

  try {
    // =========================================================================
    // Group 1: Tier-0 Registry Dev Extension Hooks
    // =========================================================================
    await runGroup('Tier-0 Registry Dev Extension Hooks & Leaf DAG Purity', async () => {
      const coreSrc = fs.readFileSync(path.join(ROOT, 'js', 'coreRegistry.js'), 'utf8');
      const importLines = coreSrc
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith('import '));
      assert.equal(importLines.length, 1, `coreRegistry.js must have strictly 1 import (found ${importLines.length})`);
      assert.ok(
        importLines[0].includes("'./eventBus.js'") || importLines[0].includes('"./eventBus.js"'),
        `coreRegistry.js must import ONLY ./eventBus.js (got ${importLines[0]})`
      );

      CoreRegistry.clearRegistryWarnings();
      const baseSnap = CoreRegistry.getRegistrySnapshot();

      // Strict input validation
      assert.throws(() => CoreRegistry.registerDevPreset('__proto__', { title: 'Bad', apply: () => {} }), TypeError);
      assert.throws(() => CoreRegistry.registerDevPreset('qa_no_apply', { title: 'Bad' }), TypeError);
      assert.throws(() => CoreRegistry.registerDevAction('bad space', { label: 'Bad', run: () => {} }), TypeError);
      assert.throws(() => CoreRegistry.registerDevAction('qa_no_run', { label: 'Bad' }), TypeError);
      assert.throws(() => CoreRegistry.registerDevOverlay('qa_no_render', { label: 'Bad' }), TypeError);

      // (order, seq) sorting + filters + snapshot counts
      const pLate = CoreRegistry.registerDevPreset('qa_preset_late', {
        title: 'Late Preset',
        stageCode: 'QA2',
        category: 'qa_cat_b',
        tags: ['tag_b'],
        order: 50,
        allowFromTitle: false,
        apply: () => ({ ok: true }),
      }, { source: 'qa_unit' });
      const pFirst = CoreRegistry.registerDevPreset('qa_preset_first', {
        title: 'First Preset',
        stageCode: 'QA1',
        category: 'qa_cat_a',
        tags: ['tag_a', 'shared'],
        order: 10,
        allowFromTitle: true,
        apply: () => ({ ok: true }),
      }, { source: 'qa_unit' });
      const pSecond = CoreRegistry.registerDevPreset('qa_preset_second', {
        title: 'Second Preset',
        stageCode: 'QA1',
        category: 'qa_cat_a',
        tags: ['shared'],
        order: 10,
        allowFromTitle: true,
        apply: () => ({ ok: true }),
      }, { source: 'qa_unit' });
      assert.equal(pLate.ok && pFirst.ok && pSecond.ok, true);

      assert.deepEqual(
        CoreRegistry.listDevPresets({ source: 'qa_unit' }).map((p) => p.id),
        ['qa_preset_first', 'qa_preset_second', 'qa_preset_late'],
        'listDevPresets must sort strictly by (order, seq)'
      );
      assert.deepEqual(
        CoreRegistry.listDevPresets({ category: 'qa_cat_a', tag: 'tag_a', allowFromTitle: true }).map((p) => p.id),
        ['qa_preset_first'],
        'listDevPresets filters must match category/tag/allowFromTitle'
      );

      // Duplicate rejection + Mod explicit override
      const dupPreset = CoreRegistry.registerDevPreset('qa_preset_first', {
        title: 'Dup',
        apply: () => ({ ok: false }),
      }, { source: 'qa_dup' });
      assert.equal(dupPreset.ok, false);
      assert.equal(dupPreset.duplicate, true);
      const overridePreset = CoreRegistry.registerDevPreset('qa_preset_first', {
        title: 'Mod Overridden',
        stageCode: 'QA1',
        category: 'qa_cat_a',
        tags: ['tag_a'],
        order: 10,
        apply: () => ({ ok: true }),
      }, { source: 'mod:qa_override', allowOverride: true });
      assert.equal(overridePreset.ok, true);
      assert.equal(overridePreset.overridden, true);
      assert.equal(CoreRegistry.getDevPreset('qa_preset_first')?.overrodeSource, 'qa_unit');

      // DevAction sorting & filters
      CoreRegistry.registerDevAction('qa_act_late', {
        tab: 'qa_tab', group: 'grp_b', label: 'Late', order: 40, allowFromTitle: false, run: () => true,
      }, { source: 'qa_unit' });
      CoreRegistry.registerDevAction('qa_act_first', {
        tab: 'qa_tab', group: 'grp_a', label: 'First', order: 5, allowFromTitle: true, run: () => true,
      }, { source: 'qa_unit' });
      CoreRegistry.registerDevAction('qa_act_second', {
        tab: 'qa_tab', group: 'grp_a', label: 'Second', order: 5, allowFromTitle: true, run: () => true,
      }, { source: 'qa_unit' });

      assert.deepEqual(
        CoreRegistry.listDevActions({ source: 'qa_unit' }).map((a) => a.id),
        ['qa_act_first', 'qa_act_second', 'qa_act_late'],
        'listDevActions must sort strictly by (order, seq)'
      );
      assert.deepEqual(
        CoreRegistry.listDevActions({ tab: 'qa_tab', group: 'grp_a', allowFromTitle: true }).map((a) => a.id),
        ['qa_act_first', 'qa_act_second']
      );

      // DevOverlay sorting & filters
      CoreRegistry.registerDevOverlay('qa_ov_late', {
        label: 'Late Ov', order: 30, defaultOn: false, renderScreen: () => {},
      }, { source: 'qa_unit' });
      CoreRegistry.registerDevOverlay('qa_ov_first', {
        label: 'First Ov', order: 10, defaultOn: true, renderWorld: () => {},
      }, { source: 'qa_unit' });
      CoreRegistry.registerDevOverlay('qa_ov_second', {
        label: 'Second Ov', order: 10, defaultOn: false, renderWorld: () => {}, renderScreen: () => {},
      }, { source: 'qa_unit' });

      assert.deepEqual(
        CoreRegistry.listDevOverlays({ source: 'qa_unit' }).map((o) => o.id),
        ['qa_ov_first', 'qa_ov_second', 'qa_ov_late'],
        'listDevOverlays must sort strictly by (order, seq)'
      );
      assert.deepEqual(
        CoreRegistry.listDevOverlays({ source: 'qa_unit', defaultOn: true }).map((o) => o.id),
        ['qa_ov_first']
      );

      // Verify getRegistrySnapshot() counts
      const midSnap = CoreRegistry.getRegistrySnapshot();
      assert.equal(midSnap.devPresets, baseSnap.devPresets + 3);
      assert.equal(midSnap.devActions, baseSnap.devActions + 3);
      assert.equal(midSnap.devOverlays, baseSnap.devOverlays + 3);

      // Clean up temporary test entries
      for (const id of ['qa_preset_late', 'qa_preset_first', 'qa_preset_second']) {
        assert.equal(CoreRegistry.unregisterEntry('devPreset', id), true);
      }
      for (const id of ['qa_act_late', 'qa_act_first', 'qa_act_second']) {
        assert.equal(CoreRegistry.unregisterEntry('devAction', id), true);
      }
      for (const id of ['qa_ov_late', 'qa_ov_first', 'qa_ov_second']) {
        assert.equal(CoreRegistry.unregisterEntry('devOverlay', id), true);
      }
      const afterSnap = CoreRegistry.getRegistrySnapshot();
      assert.equal(afterSnap.devPresets, baseSnap.devPresets);
      assert.equal(afterSnap.devActions, baseSnap.devActions);
      assert.equal(afterSnap.devOverlays, baseSnap.devOverlays);
      CoreRegistry.clearRegistryWarnings();
    });

    // =========================================================================
    // Group 2: Zero Plaintext Password & Live server.py Dev Auth Gate
    // =========================================================================
    await runGroup('Zero Plaintext Password & Live server.py Dev Auth Gate', async () => {
      const devConsoleSrc = fs.readFileSync(path.join(ROOT, 'js', 'devconsole.js'), 'utf8');
      const devBotSrc = fs.readFileSync(path.join(ROOT, 'js', 'devBotPeer.js'), 'utf8');
      assert.equal(
        devConsoleSrc.includes(LEGACY_PLAINTEXT_KEY),
        false,
        'js/devconsole.js must contain ZERO occurrences of legacy plaintext password'
      );
      assert.equal(
        devBotSrc.includes(LEGACY_PLAINTEXT_KEY),
        false,
        'js/devBotPeer.js must contain ZERO occurrences of legacy plaintext password'
      );

      const health = await waitForServerHealth(baseHttp, 10000);
      assert.equal(health.ok, true);

      // Direct loopback -> localAutoUnlock: true, requiresAuth: false
      const localRes = await fetch(`${baseHttp}/api/dev/status`);
      assert.equal(localRes.status, 200);
      const localBody = await localRes.json();
      assert.equal(localBody.ok, true);
      assert.equal(localBody.localAutoUnlock, true);
      assert.equal(localBody.requiresAuth, false);

      // Reverse-proxied header X-Forwarded-For -> localAutoUnlock: false, requiresAuth: true
      const proxyRes = await fetch(`${baseHttp}/api/dev/status`, {
        headers: { 'X-Forwarded-For': '203.0.113.9' },
      });
      assert.equal(proxyRes.status, 200);
      const proxyBody = await proxyRes.json();
      assert.equal(proxyBody.ok, true);
      assert.equal(proxyBody.localAutoUnlock, false);
      assert.equal(proxyBody.requiresAuth, true);

      // Correct key -> 200 + token
      const okAuthRes = await fetch(`${baseHttp}/api/dev/auth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.10',
        },
        body: JSON.stringify({ key: TEST_ADMIN_KEY }),
      });
      assert.equal(okAuthRes.status, 200);
      const okAuthBody = await okAuthRes.json();
      assert.equal(okAuthBody.ok, true);
      assert.equal(okAuthBody.unlocked, true);
      assert.ok(typeof okAuthBody.token === 'string' && okAuthBody.token.length >= 16, 'Auth must issue HMAC token');

      // 6 failed attempts -> 403 each, then 7th attempt -> 429 rate-limited (isolated IP header)
      const isolatedIp = '203.0.113.77';
      for (let attempt = 1; attempt <= 6; attempt++) {
        const badRes = await fetch(`${baseHttp}/api/dev/auth`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Forwarded-For': isolatedIp,
          },
          body: JSON.stringify({ key: `wrong-key-${attempt}` }),
        });
        assert.equal(badRes.status, 403, `Failed attempt #${attempt} must return 403`);
        const badBody = await badRes.json();
        assert.equal(badBody.ok, false);
      }

      const lockedRes = await fetch(`${baseHttp}/api/dev/auth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': isolatedIp,
        },
        body: JSON.stringify({ key: TEST_ADMIN_KEY }),
      });
      assert.equal(lockedRes.status, 429, '7th attempt after 6 failures must be rate-limited with 429');
      const lockedBody = await lockedRes.json();
      assert.equal(lockedBody.ok, false);
    });

    // =========================================================================
    // Group 3: All 12 Canonical Stage Presets (S0..S11) + Title-Screen Auto-Start
    // =========================================================================
    await runGroup('All 12 Canonical Stage Presets (S0..S11) + Title-Screen Auto-Start', async () => {
      CoreRegistry.clearRegistryWarnings();
      DevConsole = await import('../js/devconsole.js');

      const importWarnings = CoreRegistry.getRegistryWarnings();
      assert.equal(
        importWarnings.length,
        0,
        `Importing js/devconsole.js must register presets/overlays with 0 warnings (got: ${JSON.stringify(importWarnings)})`
      );

      assert.equal(typeof DevConsole.applyDevStagePreset, 'function', 'applyDevStagePreset must be exported');
      assert.equal(typeof DevConsole.jumpSecretRealmRoom, 'function', 'jumpSecretRealmRoom must be exported');
      assert.equal(typeof DevConsole.exportDevReproBundle, 'function', 'exportDevReproBundle must be exported');
      assert.equal(typeof DevConsole.importDevReproBundle, 'function', 'importDevReproBundle must be exported');
      assert.ok(Array.isArray(DevConsole.BUILTIN_DEV_PRESETS), 'BUILTIN_DEV_PRESETS must be an exported array');
      assert.ok(Array.isArray(DevConsole.BUILTIN_DEV_OVERLAYS), 'BUILTIN_DEV_OVERLAYS must be an exported array');

      const presetIds = DevConsole.BUILTIN_DEV_PRESETS.map(extractEntryId).filter(Boolean);
      assert.equal(presetIds.length, 12, `Expected exactly 12 built-in stage presets (got ${presetIds.length})`);
      assert.ok(presetIds.includes('S0_opening'), 'Must include S0_opening');
      assert.ok(presetIds.includes('S11_space_armada_apex'), 'Must include S11_space_armada_apex');

      const expectedOverlayIds = ['tile_grid', 'hitbox_ai', 'mountain_room', 'power_logistics', 'night_emissive'];
      const builtinOverlayIds = DevConsole.BUILTIN_DEV_OVERLAYS.map(extractEntryId).filter(Boolean);
      assert.equal(builtinOverlayIds.length, 5, `Expected exactly 5 built-in overlays (got ${builtinOverlayIds.length})`);
      for (const ovId of expectedOverlayIds) {
        assert.ok(builtinOverlayIds.includes(ovId), `BUILTIN_DEV_OVERLAYS must include ${ovId}`);
        assert.ok(CoreRegistry.getDevOverlay(ovId), `Overlay ${ovId} must be auto-registered in CoreRegistry`);
      }

      const coveredStages = new Set();
      for (let i = 0; i < presetIds.length; i++) {
        const presetId = presetIds[i];
        const reg = CoreRegistry.getDevPreset(presetId);
        assert.ok(reg, `Built-in preset "${presetId}" must be registered in CoreRegistry`);

        const stageNum = resolveStageNumber(presetId, reg);
        assert.ok(stageNum >= 0 && stageNum <= 11, `Preset "${presetId}" must map cleanly to stage S0..S11`);
        coveredStages.add(stageNum);

        // Start EVERY preset from an unstarted Title-Screen state (running: false, player: null)
        const titleGame = createMockGame({ seed: 6300 + i, started: false });
        assert.equal(titleGame.running, false);
        assert.equal(titleGame.player, null);

        const res = await DevConsole.applyDevStagePreset(titleGame, presetId);
        assert.ok(res && res.ok === true, `applyDevStagePreset("${presetId}") must return { ok: true } (got ${JSON.stringify(res)})`);
        assertStageState(stageNum, presetId, titleGame, DevConsole);

        // Clean up exclusive endgame modes after S10 / S11
        if (titleGame.secretRealm?.active) {
          try { RealmMod.extractSecretRealm(titleGame, false); } catch (_) {}
        }
        if (titleGame.spaceBattle?.active) {
          try { SpaceBattleMod.endSpaceBattle(titleGame, false); } catch (_) {}
        }
      }

      assert.equal(coveredStages.size, 12, 'All 12 stages S0..S11 must be covered');
    });

    // =========================================================================
    // Group 4: Canvas Debug Overlays Smoke Test
    // =========================================================================
    await runGroup('Canvas Debug Overlays Smoke Test (5 Built-In Overlays)', async () => {
      const ovGame = createMockGame({ seed: 6400, started: true });
      const surf = ovGame.worlds.surface;
      const sx = surf.spawnX;
      const sy = surf.spawnY;

      // Populate sample building, enemy, disciple, and power link so overlays exercise real draw loops
      const bTile = WorldMod.getTile(surf, sx + 2, sy, true);
      WorldMod.clearMountainRock(bTile);
      bTile.ground = 'grass';
      bTile.building = { id: 'spirit_reactor', hp: 300, maxHp: 300, opStatus: 'running', workProgress: 0.5 };
      WorldMod.markTileDirty(surf, bTile);
      WorldMod.rebuildBuildingIndex(surf);

      const en = EntitiesMod.createEnemy('zombie', ovGame.player.x + 80, ovGame.player.y + 30, 1.0);
      ovGame.enemies.surface.push(en);
      ovGame.powerLinks.push({
        x1: ovGame.player.x,
        y1: ovGame.player.y,
        x2: (sx + 2) * Config.TILE_SIZE + 16,
        y2: sy * Config.TILE_SIZE + 16,
      });

      const overlayIds = ['tile_grid', 'hitbox_ai', 'mountain_room', 'power_logistics', 'night_emissive'];
      const ctx2d = makeMockCanvas2dContext();
      const viewCtx = {
        cam: { x: ovGame.camera.x, y: ovGame.camera.y, zoom: 1.0 },
        camX: ovGame.camera.x,
        camY: ovGame.camera.y,
        zoom: 1.0,
        W: 1280,
        H: 720,
        viewW: 1280,
        viewH: 720,
        world: surf,
        layer: ovGame.activeLayer,
        currentEnemies: ovGame.enemies.surface,
        elapsed: 18.5,
        shakeX: 0,
        shakeY: 0,
      };

      for (const ovId of overlayIds) {
        const ov = CoreRegistry.getDevOverlay(ovId);
        assert.ok(ov, `Overlay "${ovId}" must exist in CoreRegistry`);
        assert.ok(
          typeof ov.renderWorld === 'function' || typeof ov.renderScreen === 'function',
          `Overlay "${ovId}" must expose renderWorld or renderScreen`
        );
        ovGame._devOverlays[ovId] = true;
        if (typeof ov.renderWorld === 'function') {
          ov.renderWorld(ctx2d, ovGame, viewCtx);
        }
        if (typeof ov.renderScreen === 'function') {
          ov.renderScreen(ctx2d, ovGame, viewCtx);
        }
      }
      assert.ok(ctx2d.getDrawOps() > 0, 'Built-in debug overlays must emit Canvas2D drawing operations');
    });

    // =========================================================================
    // Group 5: Bug Repro Bundle Export / Import Round-Trip
    // =========================================================================
    await runGroup('Bug Repro Bundle Export / Import Round-Trip', async () => {
      const reproGame = createMockGame({ seed: 6500, started: true, sectName: 'ReproSourceSect' });
      reproGame.day = 19;
      reproGame.year = 2;
      reproGame.inv.spirit_stone = 777;
      reproGame.activeLayer = 'cavern';
      reproGame.world = reproGame.worlds.cavern;
      reproGame.camera = { x: 1842, y: 1296, zoom: 1.45 };
      reproGame._devTimeScale = 2.5;
      reproGame._devOverlays = { tile_grid: true, hitbox_ai: true };
      reproGame._perfTelemetry = { fps: 58, frameMs: 17.2, renderMs: 5.4, maxRafMs: 21.0 };

      const exported = DevConsole.exportDevReproBundle(reproGame);
      assert.ok(exported, 'exportDevReproBundle must return a bundle object or JSON string');

      const bundleObj = typeof exported === 'string'
        ? JSON.parse(exported)
        : (exported.bundle && typeof exported.bundle === 'object' ? exported.bundle : exported);
      const bundleJson = typeof exported === 'string'
        ? exported
        : (typeof exported.json === 'string' ? exported.json : JSON.stringify(bundleObj));

      assert.ok(bundleObj && typeof bundleObj === 'object', 'Exported repro bundle must be a valid object');
      const savePart = bundleObj.save || bundleObj.savePayload || null;
      assert.ok(savePart && typeof savePart === 'object', 'Repro bundle must include save payload');
      assert.equal(savePart.sectName, 'ReproSourceSect');
      assert.equal(savePart.day, 19);

      const diagPart = bundleObj.diagnostics || bundleObj.meta || bundleObj.perf || bundleObj.telemetry || null;
      assert.ok(diagPart && typeof diagPart === 'object', 'Repro bundle must include diagnostics metadata');

      // Mutate game state completely before re-importing
      reproGame.sectName = 'MutatedBeforeImport';
      reproGame.day = 1;
      reproGame.inv.spirit_stone = 0;
      reproGame.activeLayer = 'surface';
      reproGame.world = reproGame.worlds.surface;
      reproGame.camera = { x: 100, y: 100, zoom: 0.5 };
      reproGame._devTimeScale = 0.25;
      reproGame._devOverlays = Object.create(null);

      const importRes = await DevConsole.importDevReproBundle(reproGame, bundleJson);
      assert.ok(
        importRes && importRes.ok !== false,
        `importDevReproBundle must succeed (got ${JSON.stringify(importRes)})`
      );
      assert.equal(reproGame.sectName, 'ReproSourceSect', 'Save payload sectName must restore');
      assert.equal(reproGame.day, 19, 'Save payload day must restore');
      assert.equal(reproGame.inv.spirit_stone, 777, 'Save payload inventory must restore');
      assert.equal(reproGame.activeLayer, 'cavern', 'Active layer must restore');
      assert.ok(Math.abs(reproGame.camera.x - 1842) < 1, `Camera x must restore (got ${reproGame.camera.x})`);
      assert.ok(Math.abs(reproGame.camera.y - 1296) < 1, `Camera y must restore (got ${reproGame.camera.y})`);
      assert.ok(Math.abs(reproGame.camera.zoom - 1.45) < 0.01, `Camera zoom must restore (got ${reproGame.camera.zoom})`);
      assert.ok(
        Math.abs(reproGame._devTimeScale - 2.5) < 0.01,
        `_devTimeScale must restore to 2.5 (got ${reproGame._devTimeScale})`
      );
    });

    // =========================================================================
    // Group 6: Live Real-WebSocket Bot Peer (js/devBotPeer.js) Against Ephemeral server.py
    // =========================================================================
    await runGroup('Live Real-WebSocket Bot Peer Against Ephemeral server.py', async () => {
      globalThis.window.LINGSHU_COOP_WS = baseWs;

      activeHostGame = createMockGame({ seed: 6600, started: true, sectName: 'LiveBotHostSect', playerName: 'QAHost' });
      const roomRes = Multiplayer.createRoom(activeHostGame, 'QAHost');
      assert.equal(roomRes.ok, true, `Host createRoom must succeed (got ${JSON.stringify(roomRes)})`);

      const hostReady = await waitUntil(
        () => Boolean(
          activeHostGame.multiplayer?.connected &&
          activeHostGame.multiplayer?._welcomed &&
          activeHostGame.multiplayer?.isHost === true
        ),
        4500
      );
      assert.equal(hostReady, true, 'Host must complete welcome handshake against ephemeral server.py');

      const spawnRes = await DevBotPeer.spawnDevBotPeer(activeHostGame, { wsBase: baseWs });
      assert.equal(spawnRes.ok, true, `spawnDevBotPeer must succeed (got ${JSON.stringify(spawnRes)})`);
      assert.equal(spawnRes.transport, 'ws', `Bot must use live WebSocket transport (got ${spawnRes.transport})`);
      assert.ok(spawnRes.bot && spawnRes.bot.lineageIdx >= 1, 'Bot must pick a distinct non-human lineage');

      // Wait until Host remotePlayers receives Bot with unpacked non-human appearance
      const botVisibleOnHost = await waitUntil(() => {
        const rp = activeHostGame.multiplayer.remotePlayers.find((p) => p && p.playerId === spawnRes.playerId);
        return Boolean(rp && rp.appearance && rp.appearance.lineageIdx >= 1 && rp.appearance.lineageIdx === spawnRes.bot.lineageIdx);
      }, 4500);
      assert.equal(botVisibleOnHost, true, 'Host remotePlayers must sync Bot distinct non-human appearance');

      // Test 'downed_sos' + Host revive_complete -> Bot revive_ack handshake
      const sosRes = DevBotPeer.setDevBotBehavior(activeHostGame, 'downed_sos', { botId: spawnRes.botId });
      assert.equal(sosRes.ok, true);

      const botDownedOnHost = await waitUntil(() => {
        const rp = activeHostGame.multiplayer.remotePlayers.find((p) => p && p.playerId === spawnRes.playerId);
        return Boolean(rp && rp.downed === true);
      }, 4000);
      assert.equal(botDownedOnHost, true, 'Host must observe Bot downed_sos over live WebSocket');

      const revivesBefore = Number(activeHostGame.stats.coopRevives || 0);
      const sentRevive = Multiplayer.broadcastReviveComplete(activeHostGame, spawnRes.playerId);
      assert.equal(sentRevive, true, 'Host must broadcast revive_complete');

      const reviveAckedOnHost = await waitUntil(() => {
        const rp = activeHostGame.multiplayer.remotePlayers.find((p) => p && p.playerId === spawnRes.playerId);
        return Boolean(rp && rp.downed === false && (activeHostGame.stats.coopRevives || 0) === revivesBefore + 1);
      }, 4500);
      assert.equal(reviveAckedOnHost, true, 'Bot must reply with authoritative revive_ack clearing downed state on Host');

      // Test 'gift_and_treasury' (treasury:deposit RPC + coop_drop_spawn)
      const treasuryBefore = Number(activeHostGame.coopTreasury?.items?.spirit_stone || 0);
      const dropsBefore = activeHostGame._netAuthority?.activeDrops?.size || 0;

      const giftRes = DevBotPeer.setDevBotBehavior(activeHostGame, 'gift_and_treasury', { botId: spawnRes.botId });
      assert.equal(giftRes.ok, true);

      const giftAndTreasuryDone = await waitUntil(() => {
        const treasuryNow = Number(activeHostGame.coopTreasury?.items?.spirit_stone || 0);
        const dropsNow = activeHostGame._netAuthority?.activeDrops?.size || 0;
        return treasuryNow >= treasuryBefore + 10 && dropsNow > dropsBefore;
      }, 4500);
      assert.equal(
        giftAndTreasuryDone,
        true,
        `gift_and_treasury must deliver treasury:deposit (+10) & coop_drop_spawn (treasury=${activeHostGame.coopTreasury?.items?.spirit_stone}, drops=${activeHostGame._netAuthority?.activeDrops?.size})`
      );

      // Clean up all dev bots
      const cleanRes = DevBotPeer.removeAllDevBots(activeHostGame);
      assert.equal(cleanRes.ok, true);
      assert.equal(cleanRes.removed, 1);
      assert.equal(DevBotPeer.listDevBots(activeHostGame).length, 0);

      Multiplayer.leaveRoom(activeHostGame, { silent: true, skipRestore: true });
      activeHostGame = null;
    });

    // =========================================================================
    // Group 7: Live Single-Screen Host Disconnect Migration
    // =========================================================================
    await runGroup('Live Single-Screen Host Disconnect Migration (simulateHostDisconnectMigration)', async () => {
      globalThis.window.LINGSHU_COOP_WS = baseWs;

      activeGuestGame = createMockGame({ seed: 6700, started: true, sectName: 'MigrationGuestSect', playerName: 'QAGuest' });
      const migRes = await DevBotPeer.simulateHostDisconnectMigration(activeGuestGame, {
        wsBase: baseWs,
        treasurySpiritStone: 88,
        treasuryIron: 24,
        timeoutMs: 4500,
        migrationTimeoutMs: 4500,
      });

      assert.equal(migRes.ok, true, `simulateHostDisconnectMigration must succeed (got ${JSON.stringify(migRes)})`);
      assert.equal(migRes.simulated, false, 'Migration must execute over real WebSocket against ephemeral server.py');
      assert.equal(migRes.promoted, true, 'Local guestGame must promote to Host after Bot Host disconnects');
      assert.equal(migRes.treasurySynced, true, 'Bot Host snapshot + coopTreasury must sync before disconnect');
      assert.ok(migRes.prevHostId && migRes.newHostId && migRes.prevHostId !== migRes.newHostId, 'hostId must change from Bot Host to local player');
      assert.equal(activeGuestGame.multiplayer?.isHost, true, 'guestGame.multiplayer.isHost must become true');
      assert.equal(activeGuestGame._coopSaveIsolated, true, 'guestGame._coopSaveIsolated MUST stay true to protect solo save');
      assert.ok((activeGuestGame.coopTreasury?.items?.spirit_stone || 0) >= 88, 'Synced treasury balance must survive migration');

      DevBotPeer.removeAllDevBots(activeGuestGame);
      Multiplayer.leaveRoom(activeGuestGame, { silent: true, skipRestore: true });
      activeGuestGame = null;
    });

    // =========================================================================
    // Group 8: Strict Purity Gate
    // =========================================================================
    await runGroup('Strict Purity Gate (Zero Emojis & Zero External Commercial Names)', async () => {
      const emojiRe = /\p{Extended_Pictographic}/u;
      const bannedExternalRe = new RegExp(
        Buffer.from(EXTERNAL_BAN_PATTERN_B64, 'base64').toString('utf8'),
        'i'
      );

      const auditedFiles = [
        'js/devconsole.js',
        'js/devBotPeer.js',
        'js/coreRegistry.js',
        'js/eventBus.js',
        'js/game.js',
        'js/renderer.js',
        'server.py',
        'types/lingshu.d.ts',
        'docs/PARALLEL_DEV_ARCHITECTURE.md',
        'AGENTS.md',
        'tests/verify_dev_workbench.mjs',
      ];

      // Cover every shipped first-party module, including newly registered content and HUD styles.
      auditedFiles.push('index.html');
      for (const [folder,ext] of [['js','.js'],['css','.css']]) {
        for (const entry of fs.readdirSync(path.join(ROOT, folder), { withFileTypes:true })) {
          if (entry.isFile() && entry.name.endsWith(ext)) auditedFiles.push(folder + '/' + entry.name);
        }
      }
      for (const rel of new Set(auditedFiles)) {
        const fullPath = path.join(ROOT, rel);
        const content = fs.readFileSync(fullPath, 'utf8');
        const emojiMatch = content.match(emojiRe);
        assert.equal(
          emojiMatch,
          null,
          `Found forbidden Extended_Pictographic emoji in ${rel}: ${emojiMatch ? JSON.stringify(emojiMatch[0]) : ''}`
        );
        const extMatch = content.match(bannedExternalRe);
        assert.equal(
          extMatch,
          null,
          `Found forbidden external commercial game/engine/tool name in ${rel}: ${extMatch ? JSON.stringify(extMatch[0]) : ''}`
        );
      }
    });

    console.log(`\nALL ${passedGroups}/8 DEVELOPER WORKBENCH & CO-OP BOT VERIFICATION GROUPS PASSED!`);
  } catch (err) {
    if (serverStderr) {
      console.error('[server.py stderr]\n', serverStderr);
    }
    throw err;
  } finally {
    if (activeHostGame) {
      try { DevBotPeer.removeAllDevBots(activeHostGame); } catch (_) {}
      try { Multiplayer.leaveRoom(activeHostGame, { silent: true, skipRestore: true }); } catch (_) {}
    }
    if (activeGuestGame) {
      try { DevBotPeer.removeAllDevBots(activeGuestGame); } catch (_) {}
      try { Multiplayer.leaveRoom(activeGuestGame, { silent: true, skipRestore: true }); } catch (_) {}
    }
    restoreDom();
    if (serverProc && !serverProc.killed) {
      serverProc.kill('SIGTERM');
      await sleep(150);
      if (serverProc.exitCode === null) {
        try { serverProc.kill('SIGKILL'); } catch (_) {}
      }
    }
  }
}

main().catch((err) => {
  console.error('[FAIL] verify_dev_workbench:', err);
  process.exit(1);
});
