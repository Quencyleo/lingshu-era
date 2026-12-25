// 灵枢纪元：万象宗门 — v4.0 六页签可扩展全阶段开发者工作台 (js/devconsole.js)
// 职责：
//   1. 严格零明文密钥、零 pictographic 图标、零外部商业作品/引擎/工具名
//   2. 声明式注册 12 个规范阶段跳关预设 (S0..S11) 与 5 个画布诊断覆层至 CoreRegistry
//   3. 支持标题页直跳任意阶段、联机房主权威同步、Bot Peer 多人压测、外观/动作实景预览与 Bug 复现包导入导出
//   4. 零 DOM 强耦合：纯 Node ESM 环境下可完整导入、注册、执行阶段预设与快照诊断

import {
  ITEMS, BUILDINGS, EQUIPMENT, TECHS, ERAS, REALMS, DAO_SKILLS,
  ARMY_UNITS, SKILL_SCROLLS, TUTORIAL_CHAPTERS, WEATHERS, TILE_SIZE,
  CROPS, BEAST_SPECIES, ENEMY_TYPES, REFORGE_RARITIES, EQUIP_AFFIXES,
  GEODE_LOOT_TABLES, rollEquipmentAffix,
} from './config.js';
import * as CoreRegistry from './coreRegistry.js';
import { emitGameEvent, STANDARD_GAME_EVENTS } from './eventBus.js';
import * as DevBotPeer from './devBotPeer.js';
import * as NetAuthority from './netAuthority.js';
import * as Multiplayer from './multiplayer.js';
import * as CharAppearance from './characterAppearance.js';
import * as CombatAnim from './combatAnim.js';
import * as ColonySim from './colonySim.js';
import * as ColonyZones from './colonyZones.js';
import * as Farming from './farming.js';
import * as Ranching from './ranching.js';
import * as ArtisanMachines from './artisanMachines.js';
import * as SandboxFusion from './sandboxFusion.js';
import * as FortressMod from './dwarfFortress.js';
import * as LivingWorld from './livingWorld.js';
import * as ArsenalCatalog from './arsenalCatalog.js';
import * as Achievements from './achievements.js';
import * as RealmMod from './realm.js';
import * as SpaceMod from './spacebattle.js';
import * as FactionsMod from './factions.js';
import * as KinshipMod from './kinship.js';
import * as BondsMod from './bonds.js';
import * as Blueprints from './blueprints.js';
import * as Factory from './factory.js';
import * as StrategyMod from './strategy.js';
import * as CosmosMod from './cosmos.js';
import * as FormationMod from './formation.js';
import * as EntitiesMod from './entities.js';
import * as WorldMod from './world.js';
import * as EcologyMod from './ecology.js';
import * as ResonanceMod from './resonance.js';
import * as PassSiegeMod from './passSiege.js';
import * as TraditionsMod from './traditions.js';
import * as TerrainOpsMod from './terrainOps.js';
import * as MegastructuresMod from './megastructures.js';
import * as OrbitalDescentMod from './orbitalDescent.js';
import * as RaidDirectorMod from './raidDirector.js';
import * as AnatomyMod from './anatomy.js';
import * as ScavengeModMod from './scavengeMod.js';
import * as VehiclesMod from './vehicles.js';
import * as ExpeditionsMod from './expeditions.js';
import * as RealmPowersMod from './realmPowers.js';
import * as EnemyAIMod from './enemyAI.js';

// =========================================================================
// 常量、会话鉴权与安全哈希校验（严格零明文密钥）
// =========================================================================
const SESSION_UNLOCK_KEY = 'lingshu_dev_unlocked';
const SESSION_FORCE_LOCK_KEY = 'lingshu_dev_force_lock';
const SESSION_TOKEN_KEY = 'lingshu_dev_token';
const OFFLINE_KEY_SALT = 'lingshu-dev-v4:';
const OFFLINE_KEY_SHA256 = '16314dcab5d15a3238a2328523f9bdae38e7d663741c8e4bdd0ead1bea84dde5';
const FULL_SIX_FLOOR_REALM_SEED = 100002;

const WORKBENCH_TABS = Object.freeze([
  { id: 'presets', label: '阶段跳关' },
  { id: 'spawn', label: '刷取神笔' },
  { id: 'coop', label: '联机自测' },
  { id: 'visual', label: '外观叠层' },
  { id: 'systems', label: '系统专项' },
  { id: 'diag', label: '快照诊断' },
]);

const TIME_GEAR_PRESETS = Object.freeze([0, 0.2, 0.5, 1, 3, 8, 15]);

const BOT_MODE_LABELS = Object.freeze({
  orbit_spar: '绕圈切磋',
  follow_idle: '跟随待命',
  downed_sos: '倒地求救',
  vehicle_gunner: '副驾炮手',
  gift_and_treasury: '赠礼入库',
  endgame_companion: '秘境星战伴随',
});

const DIR_LABELS = Object.freeze({
  south: '南',
  east: '东',
  north: '北',
  west: '西',
});

const REALM_ROOM_LABELS = Object.freeze({
  combat: '试炼战室',
  elite: '精英强敌',
  puzzle: '五行机关',
  altar: '太古祭坛',
  treasure: '秘宝库',
  rest: '灵泉休整',
  boss: '第6层Boss殿',
});

let styleInjected = false;
let authModalEl = null;
let panelEl = null;
let godTimer = null;
let statusRefreshTimer = null;
let openingPromise = null;
let dragListenersBound = false;
let dragState = null;

const uiState = {
  activeTab: 'presets',
  collapsed: false,
  presetSearch: '',
  presetCategory: 'all',
  realmTheme: 'sword_ruin',
  itemSearch: '',
  equipSearch: '',
  reforgeRarity: 'primordial',
  reforgeAffix: Object.keys(EQUIP_AFFIXES || {})[0] || '',
  brushKind: 'building',
  brushBuildingId: 'spirit_pillar',
  brushDir: 1,
  brushTerrain: 'grass',
  brushRock: 'iron_seam',
  spawnCategory: 'enemy',
  spawnId: 'raider',
  spawnCount: 1,
  spawnLineageIdx: 1,
  selectedIncidentId: '',
  selectedBuffId: '',
  selectedRaidTactic: 'pass_assault',
  coopJoinCode: '',
  lastMigrationResult: null,
  appearanceTarget: 'player',
  previewDir: 'south',
  strikeProfileId: 'slash_combo',
  hurtProfileId: 'standard_flinch',
  slowMoLoop: false,
  achSearch: '',
  reproText: '',
};

let previewRafId = null;
let previewLastTs = 0;
let previewAutoTimer = 0;
let previewWalkAcc = 0;
let previewRigEntity = null;

function getGame(explicitGame = null) {
  if (explicitGame && typeof explicitGame === 'object') return explicitGame;
  if (typeof window !== 'undefined') return window.game || window.__game || null;
  return null;
}

function readSession(key) {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
  } catch (_) {
    return null;
  }
}

function writeSession(key, value) {
  try {
    if (typeof sessionStorage === 'undefined') return;
    if (value === null || value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, String(value));
  } catch (_) {}
}

function isForceLocked() {
  return readSession(SESSION_FORCE_LOCK_KEY) === '1';
}

function isUnlocked() {
  return readSession(SESSION_UNLOCK_KEY) === '1' && !isForceLocked();
}

function setUnlocked(flag, token = null) {
  if (flag) {
    writeSession(SESSION_FORCE_LOCK_KEY, null);
    writeSession(SESSION_UNLOCK_KEY, '1');
    if (typeof token === 'string' && token) writeSession(SESSION_TOKEN_KEY, token);
  } else {
    writeSession(SESSION_UNLOCK_KEY, null);
    writeSession(SESSION_TOKEN_KEY, null);
  }
}

function isLocalHostname() {
  if (typeof location === 'undefined') return false;
  const proto = String(location.protocol || '').toLowerCase();
  const host = String(location.hostname || '').toLowerCase();
  return proto === 'file:' || host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]';
}

function constantTimeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

// 纯 JS SHA-256 兜底（当 file: 或非安全上下文缺少 crypto.subtle 时仍可离线校验哈希）
function sha256FallbackHex(inputStr) {
  const bytes = new TextEncoder().encode(inputStr);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 9 + 63) >> 6) << 6);
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0;

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
      const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0; let b = h1; let c = h2; let d = h3;
    let e = h4; let f = h5; let g = h6; let h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map((v) => v.toString(16).padStart(8, '0')).join('');
}

async function computeSaltedKeyDigest(val) {
  const payload = OFFLINE_KEY_SALT + String(val ?? '');
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      const encoded = new TextEncoder().encode(payload);
      const buf = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (_) {}
  return sha256FallbackHex(payload);
}

async function probeLocalAutoUnlock() {
  if (isForceLocked()) return false;
  if (typeof fetch === 'function' && typeof location !== 'undefined' && location.protocol !== 'file:') {
    try {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 1800) : null;
      const res = await fetch('/api/dev/status', {
        cache: 'no-store',
        ...(ctrl ? { signal: ctrl.signal } : {}),
      });
      if (timer) clearTimeout(timer);
      if (res && res.ok) {
        const data = await res.json();
        return Boolean(data && data.ok && data.localAutoUnlock === true && !isForceLocked());
      }
      // 后端正常应答但明确要求鉴权时，绝不越过后端策略
      return false;
    } catch (_) {
      // 离线或无后端时回退至本地回环/file: 判定
      return isLocalHostname() && !isForceLocked();
    }
  }
  return isLocalHostname() && !isForceLocked();
}

async function authenticateDevKey(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key) return { ok: false, status: 400, error: '请输入开发者权限口令。' };

  if (typeof fetch === 'function' && typeof location !== 'undefined' && location.protocol !== 'file:') {
    try {
      const res = await fetch('/api/dev/auth', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      if (res.status === 200) {
        let data = {};
        try { data = await res.json(); } catch (_) {}
        if (data && data.ok) {
          return { ok: true, status: 200, token: data.token || '' };
        }
        return { ok: false, status: 403, error: '密钥校验失败，请重新输入！' };
      }
      if (res.status === 403) {
        return { ok: false, status: 403, error: '密钥校验失败，请重新输入！' };
      }
      if (res.status === 429) {
        return { ok: false, status: 429, error: '尝试过于频繁（429 限流），请 60 秒后再试！' };
      }
      // 静态站点无 /api/dev/auth 路由 (404/405/501) 时，走离线加盐 SHA-256 校验
      if (res.status !== 404 && res.status !== 405 && res.status !== 501) {
        return { ok: false, status: res.status, error: `鉴权接口返回异常 (${res.status})` };
      }
    } catch (_) {
      // 网络断开或本地静态离线环境，回退至离线加盐 SHA-256 校验
    }
  }

  const digest = await computeSaltedKeyDigest(key);
  if (constantTimeHexEqual(digest, OFFLINE_KEY_SHA256)) {
    return { ok: true, status: 200, offline: true, token: `offline_${digest.slice(0, 16)}` };
  }
  return { ok: false, status: 403, offline: true, error: '离线口令校验失败，请重新输入！' };
}

// =========================================================================
// 核心运行时辅助：标题页直跳、联机房主同步、无敌/覆层/放置工具
// =========================================================================
function hideTitleAndWizardOverlays() {
  if (typeof document === 'undefined') return;
  for (const id of ['titleOverlay', 'colonyWizardOverlay', 'modalBackdrop']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.classList.add('hidden');
    if (id === 'colonyWizardOverlay') {
      el.style.display = 'none';
    }
  }
}

export function ensureGameStartedForPreset(game = null, opts = {}) {
  const g = getGame(game);
  if (!g) return null;
  if (!g.running || !g.player || opts.forceRestart) {
    if (typeof g.startNewGame === 'function') {
      g.startNewGame({
        sectName: opts.sectName || '天机演武宗',
        playerName: opts.playerName || '太初掌门',
        origin: opts.origin || 'cultivator',
        guided: Boolean(opts.guided),
        skipPrologue: true,
        playerAppearance: opts.playerAppearance || g.ui?._cwState?.playerHero?.appearance || undefined,
      });
    } else {
      g.running = true;
      if (!g.player) {
        g.player = { name: opts.playerName || '太初掌门', x: 1424, y: 1424, hp: 120, maxHp: 120, qi: 100, maxQi: 100, realm: 0, cult: 0 };
      }
    }
    hideTitleAndWizardOverlays();
    try { g.ui?.showGameHud?.(); } catch (_) {}
  } else {
    hideTitleAndWizardOverlays();
  }
  return g;
}

export function syncCoopAfterDevMutation(game = null) {
  const g = getGame(game);
  if (!g || !g.multiplayer?.connected || !g.multiplayer.isHost) return false;
  try { NetAuthority.broadcastHostSnapshot?.(g, { force: true }); } catch (_) {}
  try { NetAuthority.flushDirtySyncChannels?.(g, { force: true }); } catch (_) {}
  try { NetAuthority.broadcastEnemySync?.(g, { force: true }); } catch (_) {}
  try {
    Multiplayer.broadcastAction?.(g, 'world_sync', {
      day: Number(g.day || 1),
      seasonIdx: Number(g.seasonIdx || 0),
      timeOfDay: Number(g.timeOfDay ?? 8),
      weatherId: g.weather?.id || 'clear',
      era: Number(g.era || 0),
      worldSeed: g.multiplayer.worldSeed,
      worldId: g.multiplayer.worldId,
    });
  } catch (_) {}
  return true;
}

function exitExclusiveModes(g) {
  if (!g) return;
  try {
    if (SpaceMod.isSpaceBattleActive?.(g)) SpaceMod.endSpaceBattle?.(g, false, { silent: true });
  } catch (_) {}
  try {
    if (RealmMod.isSecretRealmActive?.(g)) RealmMod.extractSecretRealm?.(g, false, { safeExtract: true, silent: true });
  } catch (_) {}
  if (typeof document !== 'undefined') {
    try { document.body.classList.remove('secret-realm-active'); } catch (_) {}
  }
  try { g.ui?.closeModal?.(); } catch (_) {}
  g.activeEvent = null;
  g.npcDialogueOpen = false;
}

function syncGameUi(g) {
  if (!g) return;
  try { g.syncBackpack?.(); } catch (_) {}
  try { g.ui?.renderHotbar?.(); } catch (_) {}
  try { g.ui?.updateHud?.(); } catch (_) {}
  try {
    if (g.ui?.currentModal) g.ui.renderModal?.();
  } catch (_) {}
  if (panelEl) updateTelemetryBar();
}

function startGodLoop() {
  if (godTimer) return;
  godTimer = setInterval(() => {
    const g = getGame();
    if (!g || !g._devGodMode) {
      clearInterval(godTimer);
      godTimer = null;
      return;
    }
    if (g.running && g.player) {
      g.player.hp = g.player.maxHp || 120;
      g.player.hunger = 100;
      g.player.sanity = 100;
      g.player.qi = g.player.maxQi || 100;
      g.player.bleeding = 0;
      g.player.infected = 0;
      g.player.downed = false;
      g.player.downedTimer = 0;
    }
  }, 200);
}

function setGodMode(g, enabled) {
  if (!g) return false;
  g._devGodMode = Boolean(enabled);
  if (g._devGodMode) {
    startGodLoop();
    if (g.player) {
      g.player.hp = g.player.maxHp || 120;
      g.player.hunger = 100;
      g.player.sanity = 100;
      g.player.qi = g.player.maxQi || 100;
      g.player.bleeding = 0;
      g.player.infected = 0;
      g.player.downed = false;
      g.player.downedTimer = 0;
    }
  }
  return g._devGodMode;
}

function setOverlayActive(g, overlayId, enabled) {
  if (!g || !overlayId) return false;
  if (!g._devOverlays || typeof g._devOverlays !== 'object') {
    g._devOverlays = Object.create(null);
  }
  const next = Boolean(enabled);
  const prev = Boolean(g._devOverlays[overlayId]);
  g._devOverlays[overlayId] = next;
  if (overlayId === 'night_emissive') {
    if (next && !prev) {
      if (!Number.isFinite(g._devSavedTimeOfDay)) {
        g._devSavedTimeOfDay = Number.isFinite(Number(g.timeOfDay)) ? Number(g.timeOfDay) : 8.0;
      }
      g.timeOfDay = 23.0;
    } else if (!next && prev) {
      if (Number.isFinite(g._devSavedTimeOfDay)) {
        g.timeOfDay = g._devSavedTimeOfDay;
      }
      delete g._devSavedTimeOfDay;
    }
  }
  return next;
}

function getTileSafe(g, world, tx, ty) {
  if (!world) return null;
  if (typeof g?._getTile === 'function') return g._getTile(world, tx, ty, true);
  if (typeof WorldMod.getTile === 'function') return WorldMod.getTile(world, tx, ty, true);
  return world.tiles?.[ty]?.[tx] || null;
}

function markTileDirtySafe(g, world, tile, tx, ty) {
  if (!world || !tile) return;
  try { g?._markDirty?.(world, tile); } catch (_) {}
  try { world.markTileDirty?.(tx, ty); } catch (_) {}
  try { WorldMod.syncBuildingIndexForTile?.(world, tile); } catch (_) {}
  try { WorldMod.syncCropIndexForTile?.(world, tile); } catch (_) {}
  if (g?.multiplayer?.connected && g.multiplayer.isHost) {
    try { Multiplayer.broadcastTileMutation?.(g, tx, ty, tile); } catch (_) {}
  }
}

function placeBuildingForce(g, world, tx, ty, bId, dir = 1, extra = null) {
  const def = BUILDINGS[bId];
  if (!world || !def) return null;
  const tile = getTileSafe(g, world, tx, ty);
  if (!tile) return null;
  if (tile.ground === 'water' || tile.ground === 'deep_water' || tile.ground === 'void_space') {
    tile.ground = 'grass';
  }
  if (WorldMod.hasMountainRock?.(tile)) {
    WorldMod.clearMountainRock?.(tile);
  }
  tile.resource = null;
  tile.crop = null;
  tile.ruin = null;

  const size = WorldMod.getBuildingSize ? WorldMod.getBuildingSize(bId) : { w: 1, h: 1 };
  const bObj = {
    id: bId,
    dir,
    hp: def.hp || 300,
    maxHp: def.hp || 300,
    buildProgress: 100,
    ...(extra && typeof extra === 'object' ? extra : {}),
  };
  if ((size.w > 1 || size.h > 1) && typeof WorldMod.placeMultiTileBuilding === 'function') {
    for (let dy = 0; dy < size.h; dy++) {
      for (let dx = 0; dx < size.w; dx++) {
        const sub = getTileSafe(g, world, tx + dx, ty + dy);
        if (!sub) continue;
        if (WorldMod.hasMountainRock?.(sub)) WorldMod.clearMountainRock?.(sub);
        if (sub.ground === 'water' || sub.ground === 'deep_water') sub.ground = 'grass';
        sub.resource = null;
        sub.crop = null;
        sub.building = null;
        sub.buildingPartOf = null;
      }
    }
    WorldMod.placeMultiTileBuilding(world, tx, ty, bObj, size.w, size.h);
  } else {
    tile.building = bObj;
    tile.buildingPartOf = null;
    world._buildingCoords?.add?.(`${tx},${ty}`);
  }
  world._powerGridDirty = true;
  markTileDirtySafe(g, world, tile, tx, ty);
  return tile;
}

function removeBuildingAt(g, world, tx, ty) {
  const tile = getTileSafe(g, world, tx, ty);
  if (!tile) return false;
  const anchor = WorldMod.getBuildingAnchorTile?.(world, tx, ty) || tile;
  if (anchor?.building && typeof WorldMod.removeMultiTileBuilding === 'function' && ((anchor.bWidth || 1) > 1 || (anchor.bHeight || 1) > 1)) {
    WorldMod.removeMultiTileBuilding(world, anchor.x, anchor.y);
  } else if (tile.building) {
    tile.building = null;
    tile.buildingPartOf = null;
    world._buildingCoords?.delete?.(`${tx},${ty}`);
  }
  tile.resource = null;
  tile.crop = null;
  if (WorldMod.hasMountainRock?.(tile)) WorldMod.clearMountainRock?.(tile);
  world._powerGridDirty = true;
  markTileDirtySafe(g, world, tile, tx, ty);
  return true;
}

function ensureItemStock(g, spec) {
  if (!g || !spec) return;
  g.inv = g.inv || {};
  for (const [id, minQty] of Object.entries(spec)) {
    if (!ITEMS[id] && id !== 'credits' && id !== 'science') continue;
    const cur = Number(g.inv[id]) || 0;
    if (cur < minQty) {
      if (typeof g.addItem === 'function') g.addItem(id, minQty - cur);
      else g.inv[id] = minQty;
    }
  }
}

function ensureUnlockedKeys(g, keys) {
  g.unlockedSystems = Array.from(new Set([...(g.unlockedSystems || []), ...keys]));
}

function ensureTechs(g, techIds) {
  if (!Array.isArray(g.unlockedTechs)) g.unlockedTechs = [];
  for (const tid of techIds) {
    if (!g.unlockedTechs.includes(tid)) g.unlockedTechs.push(tid);
  }
}

function setPlayerRealm(g, realmIdx) {
  const p = g.player;
  if (!p) return;
  const idx = Math.max(0, Math.min(REALMS.length - 1, Math.floor(Number(realmIdx) || 0)));
  const rDef = REALMS[idx] || REALMS[0];
  p.realm = idx;
  delete p.realmIdx;
  p.maxHp = Math.max(Number(p.maxHp) || 110, rDef.maxHp || 120);
  p.maxQi = Math.max(Number(p.maxQi) || 100, rDef.maxQi || 100);
  p.hp = p.maxHp;
  p.qi = p.maxQi;
  p.hunger = 100;
  p.sanity = 100;
  p.bleeding = 0;
  p.infected = 0;
  p.downed = false;
  p.downedTimer = 0;
  p.cult = Math.max(Number(p.cult) || 0, Number(rDef.reqCult) || 0);
}

function unlockAllWeaponsAndArsenal(g) {
  const allEquip = [
    ...Object.keys(EQUIPMENT.weapons || {}),
    ...Object.keys(ArsenalCatalog.ARSENAL_WEAPONS || {}),
    ...Object.keys(EQUIPMENT.armors || {}),
    ...Object.keys(EQUIPMENT.relics || {}),
  ];
  g.ownedEquip = Array.from(new Set([...(g.ownedEquip || []), ...allEquip]));
  if (Array.isArray(g.ownedWeapons)) {
    g.ownedWeapons = Array.from(new Set([
      ...g.ownedWeapons,
      ...Object.keys(EQUIPMENT.weapons || {}),
      ...Object.keys(ArsenalCatalog.ARSENAL_WEAPONS || {}),
    ]));
  }
  return allEquip.length;
}

function ensureSectPalaceBuilt(g) {
  const world = g.worlds?.surface;
  if (!world) return null;
  const sx = world.spawnX || 44;
  const sy = world.spawnY || 44;
  if (world.tiles) {
    for (const row of world.tiles) {
      if (!Array.isArray(row)) continue;
      for (const t of row) {
        if (t?.building?.id === 'sect_palace') {
          delete t.building.blueprint;
          t.building.buildProgress = 100;
          t.building.hp = t.building.maxHp || 900;
          return t;
        }
      }
    }
  }
  return placeBuildingForce(g, world, sx, sy - 5, 'sect_palace', 2, { hp: 900, maxHp: 900 });
}

function spawnUnitSafe(x, y, unitClass) {
  if (typeof EntitiesMod.createSiegeUnit === 'function') {
    return EntitiesMod.createSiegeUnit(x, y, unitClass);
  }
  const def = ARMY_UNITS[unitClass] || ARMY_UNITS.vanguard;
  const d = EntitiesMod.createDisciple(x, y, 'soldier');
  d.unitClass = def.id;
  d.bg = def.name;
  d.hp = def.hp;
  d.maxHp = def.hp;
  d.dmg = def.dmg;
  d.speed = def.speed;
  d.range = def.range;
  d.ranged = !!def.ranged;
  d.siegeMult = def.siegeMult || 1.2;
  d.focusBuilding = null;
  d.drafted = true;
  return d;
}

function findOrPlaceSurfaceCenter(g) {
  const world = g.worlds?.surface;
  const sx = Number.isFinite(world?.spawnX) ? world.spawnX : 44;
  const sy = Number.isFinite(world?.spawnY) ? world.spawnY : 44;
  return { world, sx, sy };
}

function movePlayerToTile(g, world, tx, ty) {
  if (!g?.player) return;
  const px = tx * TILE_SIZE + 16;
  const py = ty * TILE_SIZE + 16;
  g.player.x = px;
  g.player.y = py;
  if (g.camera) {
    g.camera.x = px;
    g.camera.y = py;
  }
  if (world && typeof g.panCameraToTile === 'function') {
    try { g.panCameraToTile(tx, ty); } catch (_) {}
  }
}

// =========================================================================
// S10 秘境直跳房间与机关解谜 + S11 星战瞬满操控
// =========================================================================
export function jumpSecretRealmRoom(game, roomTarget = 'boss', opts = {}) {
  const g = getGame(game);
  if (!g) return { ok: false, reason: 'no_game' };
  ensureGameStartedForPreset(g);

  if (!RealmMod.isSecretRealmActive?.(g)) {
    const themeId = opts.themeId || uiState.realmTheme || 'sword_ruin';
    RealmMod.enterSecretRealm(g, themeId, {
      force: true,
      dev: true,
      seed: opts.seed || FULL_SIX_FLOOR_REALM_SEED,
    });
  }
  const run = g.secretRealm;
  if (!run || !Array.isArray(run.rooms) || run.rooms.length === 0) {
    return { ok: false, reason: 'realm_not_active' };
  }

  let targetRoom = null;
  if (typeof roomTarget === 'number' && Number.isFinite(roomTarget)) {
    const idx = Math.max(0, Math.min(run.rooms.length - 1, Math.floor(roomTarget)));
    targetRoom = run.rooms[idx];
  } else if (typeof roomTarget === 'string') {
    const key = roomTarget.trim().toLowerCase();
    targetRoom = run.rooms.find((r) => r && r.id === roomTarget)
      || run.rooms.find((r) => r && r.type === key && r.id !== run.currentRoomId)
      || run.rooms.find((r) => r && r.type === key);
    if (!targetRoom && /^floor_?(\d+)$/.test(key)) {
      const fl = Math.max(1, Number(key.replace(/\D+/g, '')) || 1) - 1;
      targetRoom = run.rooms.find((r) => r && r.depth === fl);
    }
  }
  // 若当前随机种子未包含所选房型，自动切至保证包含全 7 种房型的 6 层种子再跳转
  if (!targetRoom && typeof roomTarget === 'string') {
    RealmMod.enterSecretRealm(g, run.themeId || 'sword_ruin', {
      force: true,
      dev: true,
      seed: FULL_SIX_FLOOR_REALM_SEED,
    });
    const refreshed = g.secretRealm;
    targetRoom = refreshed?.rooms?.find((r) => r && r.type === roomTarget.trim().toLowerCase()) || refreshed?.rooms?.[0] || null;
  }
  if (!targetRoom) return { ok: false, reason: 'room_not_found' };

  const snap = RealmMod.getSecretRealmSnapshot(g);
  if (!snap) return { ok: false, reason: 'snapshot_unavailable' };
  snap.currentRoomId = targetRoom.id;
  delete snap.enemies;
  delete snap.px;
  delete snap.py;
  snap.puzzleStep = 0;
  for (const sr of snap.rooms || []) {
    if (sr.id === targetRoom.id) {
      sr.cleared = false;
      sr.visited = true;
      sr.puzzleSolved = false;
      sr.chestOpened = false;
      sr.altarUsed = false;
      sr.restUsed = false;
    }
  }
  const restored = RealmMod.restoreSecretRealm(g, snap);
  const activeRoom = restored?.currentRoom || targetRoom;
  g.toast?.(`[DEV] 已直跳秘境第 ${(activeRoom.depth || 0) + 1} 层【${activeRoom.name || activeRoom.type}】`, 'good');
  syncGameUi(g);
  return {
    ok: Boolean(restored),
    roomId: activeRoom.id,
    roomType: activeRoom.type,
    floor: (activeRoom.depth || 0) + 1,
    totalLayers: restored?.totalLayers || run.totalLayers,
  };
}

function solveActiveSecretRealmPuzzle(game) {
  const g = getGame(game);
  if (!g || !RealmMod.isSecretRealmActive?.(g)) return { ok: false, reason: 'realm_not_active' };
  const run = g.secretRealm;
  if (run.currentRoom?.type !== 'puzzle') {
    jumpSecretRealmRoom(g, 'puzzle');
  }
  const ok = RealmMod.smiteSecretRealmRoom(g);
  if (ok) g.toast?.('[DEV] 五行符柱机关已一键解开，秘宝现世！', 'good');
  syncGameUi(g);
  return { ok: Boolean(ok) };
}

function refillSpaceFlagship(game) {
  const g = getGame(game);
  if (!g || !SpaceMod.isSpaceBattleActive?.(g)) return { ok: false, reason: 'space_not_active' };
  const sb = g.spaceBattle;
  const f = sb?.flagship;
  if (!f) return { ok: false, reason: 'no_flagship' };
  f.hp = f.maxHp;
  f.shield = f.maxShield;
  f.shieldRegenDelay = 0;
  f.dashCd = 0;
  f.qCd = 0;
  f.eCd = 0;
  f.fCd = 0;
  f.rCd = 0;
  f.gCd = 0;
  f.fireCd = 0;
  if (f.starBeam && typeof f.starBeam === 'object') {
    f.starBeam.cd = 0;
    f.starBeam.cooldown = 0;
    f.starBeam.charge = f.starBeam.maxCharge || 100;
  }
  g.toast?.('[DEV] 旗舰护盾、装甲与全技能/歼星主炮冷却已瞬满！', 'good');
  syncGameUi(g);
  return { ok: true, hp: f.hp, shield: f.shield };
}

// =========================================================================
// 12 个规范阶段跳关预设 (BUILTIN_DEV_PRESETS)
// =========================================================================
function finalizePreset(g, presetId, stageCode, title, summary, extra = {}) {
  emitGameEvent(g, STANDARD_GAME_EVENTS.DEV_PRESET_APPLIED, {
    presetId,
    stageCode,
    title,
    summary,
    day: g.day || 1,
    layer: g.activeLayer || 'surface',
    realm: g.player?.realm || 0,
  });
  syncCoopAfterDevMutation(g);
  syncGameUi(g);
  g.toast?.(`[DEV ${stageCode}] ${title} 就绪：${summary}`, 'good');
  g.addLog?.(`【开发者跳关 ${stageCode}】${title} — ${summary}`, 'gold');
  return { ok: true, presetId, stageCode, summary, ...extra };
}

export const BUILTIN_DEV_PRESETS = Object.freeze([
  {
    id: 'S0_opening',
    stageCode: 'S0',
    title: 'S0 · 启程开荒',
    category: 'early',
    order: 10,
    tags: ['opening', 'guided', 'hud'],
    summary: '第1日凡胎引导开局、初始补给箱与渐进 HUD 初始态',
    allowFromTitle: true,
    apply(game, opts = {}) {
      const g = ensureGameStartedForPreset(game, {
        guided: true,
        forceRestart: opts.forceRestart !== false && typeof game?.startNewGame === 'function',
        sectName: opts.sectName || '青云初宗',
        playerName: opts.playerName || '太初掌门',
      });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = false;
      g.activeLayer = 'surface';
      g.day = 1;
      g.year = 1;
      g.seasonIdx = 0;
      g.timeOfDay = 8.0;
      g.era = 0;
      g.tutorialDone = false;
      g.tutorialStep = 0;
      setPlayerRealm(g, 0);
      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      if (world && (!Array.isArray(world.starterCrates) || world.starterCrates.length === 0)) {
        const crateTile = getTileSafe(g, world, sx + 2, sy);
        if (crateTile && !crateTile.building) {
          crateTile.starterCrate = { id: 'dev_starter_crate_0', hp: 40, maxHp: 40, opened: false };
          world.starterCrates = [crateTile.starterCrate];
          markTileDirtySafe(g, world, crateTile, sx + 2, sy);
        }
      }
      movePlayerToTile(g, world, sx, sy);
      return finalizePreset(g, 'S0_opening', 'S0', 'S0 · 启程开荒', '第1日凡胎引导态，初始补给箱与渐进 HUD 就绪');
    },
  },
  {
    id: 'S1_colony_sim',
    stageCode: 'S1',
    title: 'S1 · 宗门立基与门人分工',
    category: 'early',
    order: 20,
    tags: ['colony', 'zones', 'lineage'],
    summary: '第5日炼气宗门大殿、房舍灶台、规划区与 6 名异裔门人背景',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 5;
      g.timeOfDay = 9.0;
      g.era = 0;
      g.tutorialDone = true;
      g.tutorialStep = TUTORIAL_CHAPTERS.length;
      setPlayerRealm(g, 1);
      ensureUnlockedKeys(g, ['craft', 'build', 'colony', 'farm', 'tech']);
      ensureItemStock(g, {
        credits: 600, wood: 160, stone: 140, iron: 60, spirit_stone: 30,
        rice: 40, spirit_meal: 20, seed_rice: 24, seed_lingzhi: 16,
      });

      ColonySim.ensureColonySimState(g);
      ColonyZones.ensureColonyState(g);
      KinshipMod.ensureKinshipState(g);

      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      ensureSectPalaceBuilt(g);
      placeBuildingForce(g, world, sx + 4, sy - 4, 'bed_house', 2);
      placeBuildingForce(g, world, sx + 6, sy - 4, 'bed_house', 2);
      placeBuildingForce(g, world, sx - 4, sy - 3, 'alchemy_stove', 2);
      placeBuildingForce(g, world, sx - 2, sy - 3, 'dining_table', 1);
      placeBuildingForce(g, world, sx + 4, sy - 1, 'storage_chest', 1);
      placeBuildingForce(g, world, sx - 5, sy - 1, 'med_bed', 1);

      const growRes = ColonyZones.addZoneRect(g, 'growing', sx - 7, sy + 2, sx - 3, sy + 5);
      if (growRes?.zone?.id) {
        ColonyZones.setGrowingZoneCrop(g, growRes.zone.id, 'rice');
      }
      ColonyZones.addZoneRect(g, 'stockpile', sx + 2, sy + 2, sx + 6, sy + 4);

      if (!Array.isArray(g.disciples)) g.disciples = [];
      const nonHumanCount = Math.max(1, CharAppearance.LINEAGES.length - 1);
      const roles = ['worker', 'worker', 'worker', 'soldier', 'soldier', 'worker'];
      const names = ['白素璃', '虎啸天', '敖苍微', '羽清岚', '玄墨影', '昆仑岳'];
      for (let i = 0; i < 6; i++) {
        const lineageIdx = 1 + (i % nonHumanCount);
        const dx = (sx - 4 + i * 1.6) * TILE_SIZE + 16;
        const dy = (sy + 1) * TILE_SIZE + 16;
        let d = g.disciples[i];
        if (!d || d.hp <= 0) {
          d = EntitiesMod.createDisciple(dx, dy, roles[i], names[i]);
          g.disciples.push(d);
        }
        CharAppearance.ensureEntityAppearance(d);
        CharAppearance.setEntityAppearanceField(d, 'lineageIdx', lineageIdx);
        ColonySim.ensureDiscipleProfile(d, i + 1);
        ColonySim.ensureColonistBackstoryFields(d, 20260 + i * 37);
        ColonyZones.ensureDisciplePriorities(d);
        ColonyZones.ensureDiscipleNeeds(d);
      }
      movePlayerToTile(g, world, sx, sy);
      return finalizePreset(g, 'S1_colony_sim', 'S1', 'S1 · 宗门立基与门人分工', '宗门大殿/房舍/农耕与库区 + 6名异裔门人已就位');
    },
  },
  {
    id: 'S2_pastoral_alchemy',
    stageCode: 'S2',
    title: 'S2 · 田园灵渠 · 牧场狩猎 · 百工丹鼎',
    category: 'mid',
    order: 30,
    tags: ['farming', 'ranching', 'artisan', 'alchemy'],
    summary: '第12日浇灌灵田、围栏牧场灵兽、百工工坊、炼丹锅材、晶洞与供奉包',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 12;
      g.timeOfDay = 9.5;
      g.era = 1;
      g.tutorialDone = true;
      setPlayerRealm(g, 2);
      ensureUnlockedKeys(g, ['craft', 'build', 'colony', 'farm', 'ranch', 'tech']);

      Farming.ensureFarmState(g);
      Ranching.ensureRanchState(g);
      SandboxFusion.ensureSandboxFusionState(g);

      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      ensureSectPalaceBuilt(g);

      // 灵田、水闸、自动洒水器与稻草人
      const cropCycle = ['rice', 'lingzhi', 'turnip_jade', 'sun_melon', 'peach_fruit', 'star_flower'];
      let cIdx = 0;
      for (let dy = 2; dy <= 4; dy++) {
        for (let dx = -7; dx <= -4; dx++) {
          const tx = sx + dx;
          const ty = sy + dy;
          const t = getTileSafe(g, world, tx, ty);
          if (!t) continue;
          if (WorldMod.hasMountainRock?.(t)) WorldMod.clearMountainRock?.(t);
          t.ground = 'rich_loam';
          t.resource = null;
          t.building = null;
          t.tilled = true;
          t.watered = true;
          t.moisture = 100;
          const cid = CROPS[cropCycle[cIdx % cropCycle.length]] ? cropCycle[cIdx % cropCycle.length] : 'rice';
          t.crop = { id: cid, stage: 2, progress: 0.75, growth: 0.75, watered: true };
          cIdx++;
          markTileDirtySafe(g, world, t, tx, ty);
        }
      }
      placeBuildingForce(g, world, sx - 8, sy + 3, 'spirit_sluice', 1);
      placeBuildingForce(g, world, sx - 5, sy + 1, 'sprinkler_quality', 1);
      placeBuildingForce(g, world, sx - 3, sy + 3, 'scarecrow_ward', 1);
      try { Farming.setSluiceTarget?.(g.farm || Farming.ensureFarmState(g), `row_${sy + 3}`, { targetMoisture: 90, open: true }); } catch (_) {}

      // 围栏牧场与驯化灵兽
      const penX1 = sx + 3; const penY1 = sy + 1;
      const penX2 = sx + 8; const penY2 = sy + 6;
      for (let py = penY1; py <= penY2; py++) {
        for (let px = penX1; px <= penX2; px++) {
          const border = px === penX1 || px === penX2 || py === penY1 || py === penY2;
          if (border && !(px === penX1 + 2 && py === penY1)) {
            placeBuildingForce(g, world, px, py, 'ranch_fence', 1);
          } else if (!border) {
            const inner = getTileSafe(g, world, px, py);
            if (inner) {
              if (WorldMod.hasMountainRock?.(inner)) WorldMod.clearMountainRock?.(inner);
              inner.ground = 'grass';
              inner.resource = null;
              inner.building = null;
              markTileDirtySafe(g, world, inner, px, py);
            }
          }
        }
      }
      placeBuildingForce(g, world, penX1 + 1, penY1 + 1, 'pen_marker', 1);
      placeBuildingForce(g, world, penX1 + 3, penY1 + 1, 'feed_trough', 1);
      placeBuildingForce(g, world, penX2 + 1, penY1 + 2, 'butcher_table', 1);

      if (!Array.isArray(g.beasts)) g.beasts = [];
      const penSpecies = ['spirit_chicken', 'spirit_sheep', 'spirit_cow', 'spirit_goat'];
      penSpecies.forEach((spId, idx) => {
        if (!BEAST_SPECIES[spId]) return;
        const bx = (penX1 + 2 + (idx % 3)) * TILE_SIZE + 16;
        const by = (penY1 + 3 + Math.floor(idx / 3)) * TILE_SIZE + 16;
        const b = EntitiesMod.createBeast(spId, bx, by, true);
        Ranching.initBeastRanchFields?.(b, { tamed: true });
        g.beasts.push(b);
      });
      try { Ranching.computePenEnclosures(g, world); } catch (_) {}

      // 百工工坊与丹灶
      const artisanPlacements = [
        [sx - 4, sy - 4, 'artisan_keg'],
        [sx - 2, sy - 4, 'artisan_press'],
        [sx + 2, sy - 4, 'artisan_jar'],
        [sx + 4, sy - 4, 'bee_house'],
        [sx + 6, sy - 4, 'seed_extractor'],
        [sx - 6, sy - 4, 'alchemy_stove'],
        [sx + 6, sy - 2, 'shipping_bin'],
      ];
      for (const [ax, ay, aid] of artisanPlacements) {
        if (BUILDINGS[aid]) placeBuildingForce(g, world, ax, ay, aid, 2);
      }

      // 注入炼丹锅材、全晶洞与供奉包物资
      const stock = {
        credits: 1800, wood: 240, stone: 200, iron: 120, copper: 100, spirit_stone: 80,
        rice: 30, lingzhi: 20, fish: 16, dragon_koi: 8, icelotus: 16, bloodginseng: 16,
        peach_fruit: 12, star_flower: 12, quantum_shroom: 12, milk: 12, wool: 12,
        spirit_wine: 8, dried_lingzhi: 8, void_pearl: 6, alloy_plate: 8,
        spirit_meal: 12, spirit_jerky: 10, pill_qi: 10, jade_incense: 8,
        scrap: 24, circuit_board: 8, battery: 12, chip: 10,
        war_gear: 8, boss_talisman: 4, realm_core: 4, dragon_scale: 4,
      };
      for (const geodeId of Object.keys(GEODE_LOOT_TABLES || {})) stock[geodeId] = 6;
      ensureItemStock(g, stock);

      movePlayerToTile(g, world, sx, sy);
      return finalizePreset(g, 'S2_pastoral_alchemy', 'S2', 'S2 · 田园灵渠 · 牧场狩猎 · 百工丹鼎', '灵田水闸、围栏牧场、百工机器、晶洞与供奉炼丹材齐全');
    },
  },
  {
    id: 'S3_factory_automation',
    stageCode: 'S3',
    title: 'S3 · 天工自动化产线与蓝图',
    category: 'mid',
    order: 40,
    tags: ['factory', 'automation', 'blueprint', 'power'],
    summary: '第20日满电自动钻机→传送带→熔炉→汇流储物闭环 + 预置自定义产线蓝图',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 20;
      g.timeOfDay = 10.0;
      g.era = 2;
      g.tutorialDone = true;
      setPlayerRealm(g, 3);
      ensureUnlockedKeys(g, [...(StrategyMod.ALL_UNLOCK_KEYS || []), 'build', 'tech', 'factory']);
      ensureTechs(g, ['steam_runes', 'alchemy_array', 'electric_qi']);
      ensureItemStock(g, {
        credits: 3000, wood: 300, stone: 300, iron: 260, copper: 240,
        spirit_stone: 140, chip: 60, battery: 40, science: 600,
      });

      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      ensureSectPalaceBuilt(g);

      // 布置稳定矿脉 + 完整供电自动采矿冶炼闭环：钻机 → 传送带 → 熔炉 → 传送带 → 汇流收集器 → 储物箱 + 装配机
      const lineX = sx - 4;
      const lineY = sy + 3;
      const drillTile = getTileSafe(g, world, lineX, lineY);
      if (drillTile) {
        if (WorldMod.hasMountainRock?.(drillTile)) WorldMod.clearMountainRock?.(drillTile);
        drillTile.ground = 'stone';
        drillTile.drillReserves = 1200;
        drillTile.minedRockType = 'iron_seam';
      }
      placeBuildingForce(g, world, lineX, lineY - 2, 'spirit_reactor', 1);
      placeBuildingForce(g, world, lineX + 1, lineY - 2, 'wind_gen', 1);
      placeBuildingForce(g, world, lineX, lineY, 'drill', 1);
      if (drillTile) {
        drillTile.resource = { type: 'iron_ore', hp: 999, maxHp: 999 };
        drillTile.minedRockType = 'iron_seam';
      }
      placeBuildingForce(g, world, lineX + 1, lineY, 'belt', 1);
      placeBuildingForce(g, world, lineX + 2, lineY, 'belt', 1);
      placeBuildingForce(g, world, lineX + 3, lineY, 'furnace', 1);
      placeBuildingForce(g, world, lineX + 4, lineY, 'belt', 1);
      placeBuildingForce(g, world, lineX + 5, lineY, 'collector', 1);
      placeBuildingForce(g, world, lineX + 6, lineY, 'storage_chest', 1);
      placeBuildingForce(g, world, lineX + 3, lineY + 2, 'assembler', 1, { recipeIdx: 0 });
      placeBuildingForce(g, world, lineX + 5, lineY + 2, 'drone_hub', 1);

      world._powerGridDirty = true;
      try { Factory.updatePowerGrid?.(g, 0); } catch (_) {}

      // 捕获并保存预置自定义产线蓝图
      try {
        const bp = Blueprints.captureBlueprintRect?.(world, lineX, lineY - 2, lineX + 6, lineY + 2, '天工自动冶炼示范线');
        if (bp) {
          Blueprints.saveCustomBlueprint?.(g, bp);
          g.activeBlueprint = bp;
        }
      } catch (_) {}

      movePlayerToTile(g, world, sx, sy + 1);
      return finalizePreset(g, 'S3_factory_automation', 'S3', 'S3 · 天工自动化产线与蓝图', '满电采矿→传送带→熔炉→汇流箱闭环与预置自定义蓝图已就位');
    },
  },
  {
    id: 'S4_living_world',
    stageCode: 'S4',
    title: 'S4 · 活体九州 · 元婴破地形 · 古镇巨兽',
    category: 'mid',
    order: 50,
    tags: ['living_world', 'realm_powers', 'titans', 'towns', 'caravan'],
    summary: '第28日元婴化灵 [R] 破地形冷却清零、行商车队、古镇生态与智能战术敌群',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 28;
      g.timeOfDay = 10.5;
      g.era = 2;
      g.tutorialDone = true;
      setPlayerRealm(g, 5);
      ensureUnlockedKeys(g, [...(StrategyMod.ALL_UNLOCK_KEYS || [])]);
      ensureItemStock(g, { credits: 3600, spirit_stone: 160, ammo: 180, battery: 30, pill_foundation: 8 });

      if (typeof RealmPowersMod.resetState === 'function') {
        RealmPowersMod.resetState(g);
      } else {
        const st = RealmPowersMod.ensureRealmPowerState?.(g);
        if (st && st.cooldowns) st.cooldowns = {};
      }

      if (EQUIPMENT.weapons?.flying_sword) {
        g.ownedEquip = Array.from(new Set([...(g.ownedEquip || []), 'flying_sword']));
        if (typeof g.selectAndEquipWeapon === 'function') g.selectAndEquipWeapon('flying_sword');
        else g.player.weapon = 'flying_sword';
      }

      try { LivingWorld.stampTownsAndEcology?.(g); } catch (_) {}
      try { LivingWorld.ensureColossalTitans?.(g); } catch (_) {}
      try { StrategyMod.spawnVisitingCaravan?.(g, true); } catch (_) {}

      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      movePlayerToTile(g, world, sx, sy);

      g.enemies = g.enemies || { surface: [], cavern: [], siege: [] };
      if (!Array.isArray(g.enemies.surface)) g.enemies.surface = [];
      const squad = [
        { typeId: 'zombie', dx: 155, dy: -46, arch: 'flanker' },
        { typeId: 'raider', dx: 205, dy: -16, arch: 'skirmisher' },
        { typeId: 'cave_golem', dx: 215, dy: 40, arch: 'charger' },
        { typeId: 'shield_sentinel', dx: 175, dy: 58, arch: 'tank' },
      ];
      for (const sp of squad) {
        const en = EntitiesMod.createEnemy?.(sp.typeId, g.player.x + sp.dx, g.player.y + sp.dy, 1.0);
        if (en) {
          en.aggro = true;
          EnemyAIMod.assignEnemyArchetype?.(en);
          if (!en.aiArchetype) en.aiArchetype = sp.arch;
          g.enemies.surface.push(en);
        }
      }
      return finalizePreset(g, 'S4_living_world', 'S4', 'S4 · 活体九州 · 元婴破地形 · 古镇巨兽', '元婴期 [R] 破地形就绪、九州古镇/巨兽/商队与智能敌群已生成');
    },
  },
  {
    id: 'S5_dwarf_fortress',
    stageCode: 'S5',
    title: 'S5 · 地脉多层要塞与玄晶古龙王',
    category: 'mid',
    order: 60,
    tags: ['fortress', 'cavern', 'depth', 'dragon'],
    summary: '第32日解锁 Z-1..Z-3 地脉多层、岩浆工坊/拉杆/雕琢材料与玄晶古龙王巢穴',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.day = 32;
      g.timeOfDay = 14.0;
      g.era = 2;
      g.tutorialDone = true;
      setPlayerRealm(g, 4);
      ensureUnlockedKeys(g, [...(StrategyMod.ALL_UNLOCK_KEYS || []), 'cavern', 'fortress']);
      ensureItemStock(g, {
        credits: 4000, stone: 300, iron: 260, copper: 200, spirit_stone: 180,
        alloy_plate: 36, dragon_scale: 12, void_crystal: 14, shield_core: 8,
        dragon_pill: 4, void_tonic: 4, peach_elixir: 6, star_tea: 6,
      });

      FortressMod.ensureFortressState(g);
      if (g.activeLayer === 'surface' && g.player) {
        g.surfacePos = { x: g.player.x, y: g.player.y };
      }
      const swRes = FortressMod.switchCavernDepth?.(g, -1, { bypassStair: true });
      if (!swRes?.ok) {
        if (!g.worlds.cavern && typeof WorldMod.createCavernWorld === 'function') {
          g.worlds.cavern = WorldMod.createCavernWorld(8088);
        }
        g.activeLayer = 'cavern';
      }

      const cw = g.worlds?.cavern;
      if (cw) {
        const cx = cw.spawnX || 24;
        const cy = cw.spawnY || 24;
        placeBuildingForce(g, cw, cx - 2, cy - 2, 'spiral_stair', 1);
        placeBuildingForce(g, cw, cx + 2, cy - 2, 'magma_smelter', 1);
        placeBuildingForce(g, cw, cx + 4, cy - 2, 'magma_forge', 1);
        placeBuildingForce(g, cw, cx + 2, cy + 1, 'mech_lever', 1);
        placeBuildingForce(g, cw, cx + 4, cy + 1, 'cage_trap', 1);
        placeBuildingForce(g, cw, cx - 3, cy + 1, 'tavern_counter', 1);
        placeBuildingForce(g, cw, cx + 1, cy, 'campfire', 1);
        try { FortressMod.engraveTile?.(g, cw, cx, cy - 1); } catch (_) {}

        g.enemies = g.enemies || { surface: [], cavern: [], siege: [] };
        if (!Array.isArray(g.enemies.cavern)) g.enemies.cavern = [];
        let dragon = g.enemies.cavern.find((e) => e && e.typeId === 'boss_crystal_dragon' && e.hp > 0);
        if (!dragon) {
          const ds = cw.dragonSpawn || { tx: cx, ty: Math.max(8, cy - 16) };
          const dx = Number.isFinite(ds.x) ? ds.x : (ds.tx ?? cx) * TILE_SIZE + 16;
          const dy = Number.isFinite(ds.y) ? ds.y : (ds.ty ?? Math.max(8, cy - 16)) * TILE_SIZE + 16;
          dragon = EntitiesMod.createEnemy?.('boss_crystal_dragon', dx, dy);
          if (dragon) g.enemies.cavern.push(dragon);
        }
        movePlayerToTile(g, cw, cx, cy);
      }
      return finalizePreset(g, 'S5_dwarf_fortress', 'S5', 'S5 · 地脉多层要塞与玄晶古龙王', '已切入地宫 Z-1 要塞工坊区，支持直切 Z-1/Z-2/Z-3 与直面古龙王');
    },
  },
  {
    id: 'S6_siege_diplomacy',
    stageCode: 'S6',
    title: 'S6 · 八卦大阵 · 南关攻城 · 九州外交',
    category: 'late',
    order: 70,
    tags: ['formation', 'pass_siege', 'diplomacy', 'army'],
    summary: '第36日八柱八卦护山大阵、洞府共鸣传统、南关关楼警钟、列国宣战与 8 人军团+机甲麒麟',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 36;
      g.timeOfDay = 15.0;
      g.era = 3;
      g.tutorialDone = true;
      setPlayerRealm(g, 6);
      ensureUnlockedKeys(g, [
        ...(StrategyMod.ALL_UNLOCK_KEYS || []),
        ...(StrategyMod.CYCLE5_UNLOCK_KEYS || []),
      ]);
      ensureTechs(g, ['steam_runes', 'alchemy_array', 'electric_qi']);
      ensureItemStock(g, {
        credits: 6000, wood: 320, stone: 320, iron: 260, copper: 240,
        spirit_stone: 200, battery: 36, resonance_core: 10, mountain_charm: 4,
        realm_core: 6, formation_patch_box: 4, war_gear: 20, siege_kit: 12,
      });

      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      const palaceTile = ensureSectPalaceBuilt(g);
      const cx = Number.isFinite(palaceTile?.x) ? palaceTile.x : sx;
      const cy = Number.isFinite(palaceTile?.y) ? palaceTile.y : sy;

      // 八方灵柱 + 聚灵炉
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const px = Math.round(cx + Math.cos(ang) * 7);
        const py = Math.round(cy + Math.sin(ang) * 7);
        placeBuildingForce(g, world, px, py, 'spirit_pillar', 0);
      }
      placeBuildingForce(g, world, cx + 2, cy - 2, 'spirit_reactor', 0);
      placeBuildingForce(g, world, cx - 2, cy - 2, 'resonance_furnace', 1, { furnaceMode: 'quiet' });
      placeBuildingForce(g, world, cx - 3, cy - 2, 'memorial_stele', 1);

      g.power = { ...(g.power || {}), gen: Math.max(240, g.power?.gen || 0), use: Math.max(40, g.power?.use || 0), ratio: 1 };
      const sf = FormationMod.evaluateSectFormation(g, true);
      if (sf) {
        sf.lostPillars = [];
        sf.breachedSectors = [];
        sf.powered = true;
        sf.powerRatio = 1;
        sf.shield = sf.maxShield;
        sf.status = 'active';
      }

      // 宗门传统与空间记忆
      TraditionsMod.ensureTraditionsState?.(g);
      TraditionsMod.unlockTraditionCandidate?.(g, 'gui_deng_shi', '护民守关');
      TraditionsMod.unlockTraditionCandidate?.(g, 'tong_xue_meng', '凿山开洞府');
      TraditionsMod.adoptTradition?.(g, 'tong_xue_meng');

      // 南关镇山关楼 + 警世灵钟
      PassSiegeMod.ensurePassSiegeState?.(g);
      PassSiegeMod.bindPassSiegeModules?.({ ecology: EcologyMod, traditions: TraditionsMod });
      const southPass = WorldMod.getPass?.(world, 'south') || null;
      const anchor = southPass?.innerAnchor || southPass?.outerAnchor || { tx: sx, ty: sy + 16 };
      const atx = Number.isFinite(anchor?.tx) ? Math.round(anchor.tx) : (Number.isFinite(anchor?.x) ? Math.round(anchor.x) : sx);
      const aty = Number.isFinite(anchor?.ty) ? Math.round(anchor.ty) : (Number.isFinite(anchor?.y) ? Math.round(anchor.y) : sy + 16);
      placeBuildingForce(g, world, atx, aty, 'pass_gatehouse', 2);
      placeBuildingForce(g, world, atx + 2, aty, 'warning_bell', 2);

      // 九州外交与列国宣战推演
      FactionsMod.initFactionDiplomacy?.(g);
      FactionsMod.simulateDailyFactionWorld?.(g, { forceWar: true, forceEnvoy: true });

      // 8 人天工军团 + 机甲麒麟
      movePlayerToTile(g, world, cx, cy + 2);
      if (!Array.isArray(g.disciples)) g.disciples = [];
      const classes = ['vanguard', 'vanguard', 'rifleman', 'rifleman', 'siege_ram', 'siege_ram', 'mecha_guard', 'mecha_guard'];
      classes.forEach((cls, idx) => {
        const ang = (idx / classes.length) * Math.PI * 2;
        const unit = spawnUnitSafe(g.player.x + Math.cos(ang) * 58, g.player.y + Math.sin(ang) * 58, cls);
        g.disciples.push(unit);
      });
      const aliveCommander = g.disciples.find((d) => d && d.hp > 0);
      if (aliveCommander) PassSiegeMod.assignPassCommander?.(g, 'south', aliveCommander.id);

      if (!Array.isArray(g.beasts)) g.beasts = [];
      if (!g.beasts.some((b) => b && b.species === 'mecha_qilin' && b.tamed && b.hp > 0)) {
        g.beasts.push(EntitiesMod.createBeast('mecha_qilin', g.player.x + 40, g.player.y - 26, true));
      }
      return finalizePreset(g, 'S6_siege_diplomacy', 'S6', 'S6 · 八卦大阵 · 南关攻城 · 九州外交', '八柱大阵满盾、南关关楼、九州列国宣战与 8 人天工军团+机甲麒麟已就位');
    },
  },
  {
    id: 'S7_bionics_arsenal_vehicle',
    stageCode: 'S7',
    title: 'S7 · 赛博义体 · 34神兵改装 · 武装战车',
    category: 'late',
    order: 80,
    tags: ['bionics', 'arsenal', 'vehicle', 'mods'],
    summary: '第45日植入4项赛博义体、解锁全武器与34神兵并改装灵能步枪、身旁生成 4x4 武装战车',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 45;
      g.timeOfDay = 11.0;
      g.era = 3;
      g.tutorialDone = true;
      setPlayerRealm(g, 6);
      ensureUnlockedKeys(g, [
        ...(StrategyMod.ALL_UNLOCK_KEYS || []),
        'anatomy_med', 'scavenge_mod', 'ground_vehicle',
      ]);
      ensureItemStock(g, {
        credits: 8000, iron: 240, copper: 180, alloy_plate: 48, chip: 40,
        ammo: 240, battery: 40, power_cell: 20, scrap: 60,
        hemostatic_bandage: 8, antiseptic_elixir: 8, bone_splint: 6, meridian_salve: 6,
        mod_silencer: 2, mod_ext_mag: 2, mod_accel_barrel: 2, mod_rune_scope: 2, mod_qi_tassel: 2,
      });

      AnatomyMod.ensureAnatomyState?.(g);
      ScavengeModMod.ensureScavengeModState?.(g);
      VehiclesMod.ensureVehiclesState?.(g);

      const equipCount = unlockAllWeaponsAndArsenal(g);
      if (EQUIPMENT.weapons?.spirit_rifle) {
        if (typeof g.selectAndEquipWeapon === 'function') g.selectAndEquipWeapon('spirit_rifle');
        else g.player.weapon = 'spirit_rifle';
      }
      ScavengeModMod.installWeaponMod?.(g, g.player.weapon, 'mod_silencer');
      ScavengeModMod.installWeaponMod?.(g, g.player.weapon, 'mod_ext_mag');
      ScavengeModMod.installWeaponMod?.(g, g.player.weapon, 'mod_rune_sight');
      ScavengeModMod.reloadWeapon?.(g, g.player.weapon);

      for (const bid of ['dantian_microcell', 'night_vision_eye', 'exo_tendon', 'em_deflector']) {
        AnatomyMod.installBionic?.(g, bid, { free: true });
        if (bid !== 'dantian_microcell') AnatomyMod.toggleBionic?.(g, bid, true);
      }
      AnatomyMod.rechargeBionicEnergy?.(g, 4);

      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      movePlayerToTile(g, world, sx, sy);
      const veh = VehiclesMod.createVehicle?.(g, {
        preset: 'siege_tank',
        free: true,
        x: g.player.x + 76,
        y: g.player.y + 18,
      });
      if (veh && g.ui) g.ui.selectedVehicleId = veh.id;

      return finalizePreset(
        g,
        'S7_bionics_arsenal_vehicle',
        'S7',
        'S7 · 赛博义体 · 34神兵改装 · 武装战车',
        `已植入4项义体、解锁 ${equipCount} 件神兵装备并在身旁生成 4x4 武装战车`
      );
    },
  },
  {
    id: 'S8_megastructures_orbital',
    stageCode: 'S8',
    title: 'S8 · 四大巨构 · 母舰临凡 · 轨道船坞',
    category: 'late',
    order: 90,
    tags: ['megastructures', 'orbital', 'rocket', 'descent'],
    summary: '第55日竣工四大巨构、发射运载火箭、拼装巡天母舰并触发星海母舰临凡',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 55;
      g.timeOfDay = 13.0;
      g.era = ERAS.length - 1;
      g.tutorialDone = true;
      setPlayerRealm(g, REALMS.length - 1);
      ensureUnlockedKeys(g, [
        ...(StrategyMod.ALL_UNLOCK_KEYS || []),
        ...(StrategyMod.V30_UNLOCK_KEYS || []),
        'god_mode',
      ]);
      ensureTechs(g, TECHS.map((t) => t.id));
      ensureItemStock(g, {
        credits: 12000, science: 5000, stone: 500, iron: 500, copper: 400,
        spirit_stone: 300, chip: 120, battery: 80, mech_core: 16,
        resonance_core: 16, alloy_plate: 80, void_crystal: 24, shield_core: 8,
      });

      MegastructuresMod.ensureMegastructuresState?.(g);
      OrbitalDescentMod.ensureOrbitalDescentState?.(g);
      VehiclesMod.ensureVehiclesState?.(g);
      CosmosMod.ensureCosmicState?.(g);

      const { world, sx, sy } = findOrPlaceSurfaceCenter(g);
      const offsets = [
        ['terraforming_nexus', -9, -7],
        ['orbital_railcannon', 7, -7],
        ['planetary_dome', -9, 6],
        ['rocket_starport', 6, 6],
      ];
      let builtCount = 0;
      let starport = null;
      if (world) {
        for (const [kind, ox, oy] of offsets) {
          const existing = (g.megastructures?.structures || []).find((m) => m && m.kind === kind && m.commissioned && m.hp > 0);
          if (existing) {
            builtCount++;
            if (kind === 'rocket_starport') starport = existing;
            continue;
          }
          const def = MegastructuresMod.MEGASTRUCTURE_DEFS?.[kind];
          if (!def) continue;
          const site = TerrainOpsMod.findSafeFootprintSite?.(world, sx + ox, sy + oy, def.width, def.height, {
            searchRadius: 20,
            clearResources: true,
          });
          if (site) {
            const res = MegastructuresMod.startMegastructure?.(g, kind, site.anchorTx, site.anchorTy, {
              free: true,
              instant: true,
              clearResources: true,
              bypassUnlock: true,
              silent: true,
            });
            if (res?.ok && res.mega) {
              builtCount++;
              if (kind === 'rocket_starport') starport = res.mega;
            }
          }
        }
        world._powerGridDirty = true;
      }

      if (starport) {
        MegastructuresMod.loadRocketPayload?.(g, starport.id, 'hull_keel', 2, { free: true });
        MegastructuresMod.loadRocketPayload?.(g, starport.id, 'bow_orbital_lance', 1, { free: true });
        MegastructuresMod.launchRocket?.(g, starport.id, { free: true });
      }
      VehiclesMod.receiveRocketPayload?.(g, {
        hull_keel: 4, command_bridge: 1, fusion_reactor: 2, warp_drive: 1,
        shield_gen: 2, eco_farm_bay: 1, cultivation_chamber: 1, bow_orbital_lance: 1, drop_pod_bay: 1,
      });
      const vSt = VehiclesMod.ensureVehiclesState?.(g);
      if (vSt?.orbitalShip && Object.keys(vSt.orbitalShip.modules || {}).length < 4) {
        VehiclesMod.assembleStarterOrbitalShip?.(g, { free: true });
      }
      OrbitalDescentMod.startOrbitalDescent?.(g, { severity: 2, force: true });
      movePlayerToTile(g, world, sx, sy);

      return finalizePreset(
        g,
        'S8_megastructures_orbital',
        'S8',
        'S8 · 四大巨构 · 母舰临凡 · 轨道船坞',
        `已竣工 ${builtCount}/4 座巨构、发射运载火箭、装配轨道巡天舰并触发母舰临凡`
      );
    },
  },
  {
    id: 'S9_rift_bonds_festival',
    stageCode: 'S9',
    title: 'S9 · 裂隙波次 · 剑舞终章 · 佳节孔明灯',
    category: 'endgame',
    order: 100,
    tags: ['rift', 'blessings', 'bonds', 'festival'],
    summary: '启动 4 波裂隙试炼（12连斩+3选1赐福），同步备齐苏清秋终章与佳节孔明灯条件',
    allowFromTitle: true,
    apply(game) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      exitExclusiveModes(g);
      g._devUnlocked = true;
      g.activeLayer = 'surface';
      g.day = 49;
      g.timeOfDay = 20.5;
      g.era = 3;
      g.tutorialDone = true;
      setPlayerRealm(g, 6);
      ensureUnlockedKeys(g, [...(StrategyMod.ALL_UNLOCK_KEYS || [])]);
      ensureItemStock(g, { credits: 6000, ammo: 200, sky_lantern: 12, festival_cake: 6, spirit_stone: 120 });

      if (EQUIPMENT.weapons?.rune_rifle) {
        g.ownedEquip = Array.from(new Set([...(g.ownedEquip || []), 'rune_rifle']));
        if (typeof g.selectAndEquipWeapon === 'function') g.selectAndEquipWeapon('rune_rifle');
        else g.player.weapon = 'rune_rifle';
      }
      g.comboStreak = {
        count: 12,
        timer: 5.5,
        maxTimer: 5.5,
        best: Math.max(12, Number(g.comboStreak?.best) || 0),
        tier: 2,
      };
      g.npcAffection = g.npcAffection || {};
      g.npcAffection.su_qingqiu = 100;

      ExpeditionsMod.ensureExpeditionState?.(g);
      ExpeditionsMod.startRiftExpedition?.(g, 1, { force: true });
      const exp = ExpeditionsMod.ensureExpeditionState?.(g);
      if (exp && (!Array.isArray(exp.pendingChoices) || exp.pendingChoices.length === 0)) {
        const allIds = Object.keys(ExpeditionsMod.RIFT_BLESSING_DEFS || {});
        if (allIds.length >= 3) exp.pendingChoices = allIds.slice(0, 3);
      }
      return finalizePreset(g, 'S9_rift_bonds_festival', 'S9', 'S9 · 裂隙波次 · 剑舞终章 · 佳节孔明灯', '裂隙波次+12连斩+3选1赐福已启动，苏清秋羁绊与佳节物资已备齐');
    },
  },
  {
    id: 'S10_secret_realm_6f',
    stageCode: 'S10',
    title: 'S10 · 6层上古肉鸽秘境',
    category: 'endgame',
    order: 110,
    tags: ['realm', 'roguelike', 'boss', 'puzzle'],
    summary: '直入 6 层全房型覆盖程序化秘境，支持一键直跳战室/精英/五行机关/祭坛/灵泉/Boss殿',
    allowFromTitle: true,
    apply(game, opts = {}) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      try {
        if (SpaceMod.isSpaceBattleActive?.(g)) SpaceMod.endSpaceBattle?.(g, false, { silent: true });
      } catch (_) {}
      g._devUnlocked = true;
      g.tutorialDone = true;
      if ((g.player?.realm || 0) < 3) setPlayerRealm(g, 3);
      ensureItemStock(g, { realm_core: 6, credits: 3000, spirit_stone: 100 });
      const themeId = opts.themeId || uiState.realmTheme || 'sword_ruin';
      const seed = Number.isFinite(Number(opts.seed)) ? Number(opts.seed) : FULL_SIX_FLOOR_REALM_SEED;
      const run = RealmMod.enterSecretRealm(g, themeId, { force: true, dev: true, seed });
      const layers = run?.totalLayers || 6;
      return finalizePreset(
        g,
        'S10_secret_realm_6f',
        'S10',
        'S10 · 6层上古肉鸽秘境',
        `已进入【${RealmMod.REALM_THEMES[themeId]?.name || themeId}】（${layers}层全房型），可用下方按钮直跳任意房型`,
        { themeId, totalLayers: layers }
      );
    },
  },
  {
    id: 'S11_space_armada_apex',
    stageCode: 'S11',
    title: 'S11 · 360度深空星舰战 & 归源试炼',
    category: 'endgame',
    order: 120,
    tags: ['space', 'armada', 'apex', 'cosmos'],
    summary: '直启 360 度深空星舰决战或三阶归源试炼，支持流派切换、主炮护盾瞬满、僚舰角色切换与秒杀泰坦',
    allowFromTitle: true,
    apply(game, opts = {}) {
      const g = ensureGameStartedForPreset(game, { guided: false });
      if (!g) return { ok: false, reason: 'no_game' };
      try {
        if (RealmMod.isSecretRealmActive?.(g)) RealmMod.extractSecretRealm?.(g, false, { safeExtract: true, silent: true });
      } catch (_) {}
      g._devUnlocked = true;
      g.tutorialDone = true;
      g.era = ERAS.length - 1;
      setPlayerRealm(g, REALMS.length - 1);
      ensureUnlockedKeys(g, [...(StrategyMod.ALL_UNLOCK_KEYS || []), 'worldmap']);
      ensureItemStock(g, { credits: 15000, battery: 60, mech_core: 16, void_crystal: 24 });

      const cosmos = CosmosMod.ensureCosmicState(g);
      if (cosmos.maxScale < 3) {
        cosmos.maxScale = 3;
        cosmos.viewingScale = 3;
      }
      const vSt = VehiclesMod.ensureVehiclesState?.(g);
      if (vSt?.orbitalShip && Object.keys(vSt.orbitalShip.modules || {}).length < 4) {
        VehiclesMod.assembleStarterOrbitalShip?.(g, { free: true });
      }

      if (opts.apex && typeof SpaceMod.startApexTrial === 'function') {
        if (typeof document !== 'undefined') {
          SpaceMod.startApexTrial(g);
        } else {
          g.spaceBattle = {
            active: true,
            doctrine: 'carrier_swarm',
            scaleIndex: Math.max(3, cosmos.maxScale || 3),
            apex: { stage: 1, crystalsBroken: false, crystals: [] },
            flagship: { hp: 2400, maxHp: 2400, shield: 1500, maxShield: 1500, dashCd: 0, qCd: 0, eCd: 0, fCd: 0, rCd: 0, gCd: 0, fireCd: 0 },
          };
        }
        return finalizePreset(g, 'S11_space_armada_apex', 'S11', 'S11 · 三阶万界归源试炼', '已启动三阶归源终极星战，可用星战控制栏切换流派或满载主炮', { mode: 'apex' });
      }

      const scale = Math.max(2, cosmos.maxScale || 3);
      const nodes = CosmosMod.getCosmicNodes?.(g, scale) || [];
      let target = nodes.find((n) => n && n.faction !== 'player' && !n.isHome);
      if (!target) {
        const meta = CosmosMod.getScaleMeta(scale);
        target = {
          id: `dev_titan_s${scale}`,
          name: `${meta.shortName}·太乙量子星堡`,
          faction: `cosmic_dev_${scale}`,
          factionName: '太乙量子神朝',
          cosmicScale: scale,
          scaleIndex: scale,
          garrison: 600,
          tax: 900,
          sciTax: 260,
          spiritTax: 90,
          relation: -80,
          color: '#c084fc',
          megastructures: [],
        };
      }
      if (typeof document !== 'undefined') {
        SpaceMod.startSpaceBattle(g, target, scale);
      } else {
        g.spaceBattle = {
          active: true,
          doctrine: 'carrier_swarm',
          scaleIndex: scale,
          targetNode: target,
          flagship: { hp: 2000, maxHp: 2000, shield: 1200, maxShield: 1200, dashCd: 0, qCd: 0, eCd: 0, fCd: 0, rCd: 0, gCd: 0, fireCd: 0 },
        };
      }
      return finalizePreset(g, 'S11_space_armada_apex', 'S11', 'S11 · 360度深空星舰战', `已进入【${target.name}】360度深空决战`, { mode: 'armada', scale });
    },
  },
]);

// =========================================================================
// 5 个内置画布诊断覆层 (BUILTIN_DEV_OVERLAYS)
// =========================================================================
function getVisibleTileBounds(cam, zoom, W, H, pad = 2) {
  const halfW = (W / Math.max(0.25, zoom)) * 0.5;
  const halfH = (H / Math.max(0.25, zoom)) * 0.5;
  return {
    minTx: Math.floor((cam.x - halfW) / TILE_SIZE) - pad,
    maxTx: Math.ceil((cam.x + halfW) / TILE_SIZE) + pad,
    minTy: Math.floor((cam.y - halfH) / TILE_SIZE) - pad,
    maxTy: Math.ceil((cam.y + halfH) / TILE_SIZE) + pad,
  };
}

export const BUILTIN_DEV_OVERLAYS = Object.freeze([
  {
    id: 'tile_grid',
    label: '地格网格与探针',
    desc: '绘制视野瓦片网格、每4格坐标及悬停瓦片属性探针框',
    defaultOn: false,
    order: 10,
    renderWorld(ctx, game, view) {
      const { cam, zoom, W, H } = view;
      const { minTx, maxTx, minTy, maxTy } = getVisibleTileBounds(cam, zoom, W, H, 1);
      ctx.strokeStyle = 'rgba(72, 201, 176, 0.22)';
      ctx.lineWidth = Math.max(0.6, 1 / Math.max(0.5, zoom));
      ctx.beginPath();
      for (let tx = minTx; tx <= maxTx + 1; tx++) {
        const wx = tx * TILE_SIZE;
        ctx.moveTo(wx, minTy * TILE_SIZE);
        ctx.lineTo(wx, (maxTy + 1) * TILE_SIZE);
      }
      for (let ty = minTy; ty <= maxTy + 1; ty++) {
        const wy = ty * TILE_SIZE;
        ctx.moveTo(minTx * TILE_SIZE, wy);
        ctx.lineTo((maxTx + 1) * TILE_SIZE, wy);
      }
      ctx.stroke();

      ctx.font = '10px monospace';
      ctx.fillStyle = 'rgba(226, 188, 107, 0.78)';
      for (let ty = minTy; ty <= maxTy; ty++) {
        if (ty % 4 !== 0) continue;
        for (let tx = minTx; tx <= maxTx; tx++) {
          if (tx % 4 !== 0) continue;
          ctx.fillText(`${tx},${ty}`, tx * TILE_SIZE + 2, ty * TILE_SIZE + 10);
        }
      }

      if (game.hoverTile && Number.isFinite(game.hoverTile.tx) && Number.isFinite(game.hoverTile.ty)) {
        ctx.strokeStyle = '#e2bc6b';
        ctx.lineWidth = Math.max(1.5, 2 / Math.max(0.5, zoom));
        ctx.strokeRect(game.hoverTile.tx * TILE_SIZE, game.hoverTile.ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);
      }
    },
    renderScreen(ctx, game, view) {
      const ht = game.hoverTile;
      const world = view.world;
      if (!ht || !world) return;
      const t = WorldMod.getTile?.(world, ht.tx, ht.ty, false) || world.tiles?.[ht.ty]?.[ht.tx];
      const boxW = 304;
      const boxH = 92;
      const x = 14;
      const y = Math.max(14, view.H - boxH - 18);
      ctx.fillStyle = 'rgba(12, 20, 18, 0.88)';
      ctx.fillRect(x, y, boxW, boxH);
      ctx.strokeStyle = '#b89146';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, boxW, boxH);
      ctx.font = '11px monospace';
      ctx.fillStyle = '#e2bc6b';
      ctx.fillText(`TILE (${ht.tx}, ${ht.ty}) · layer=${game.activeLayer || 'surface'}`, x + 8, y + 16);
      ctx.fillStyle = '#d4e6de';
      if (t) {
        const resName = t.resource?.type || t.resource || '-';
        const bName = t.building?.id || (t.buildingPartOf ? `part:${t.buildingPartOf.tx},${t.buildingPartOf.ty}` : '-');
        const cropName = t.crop?.id ? `${t.crop.id}(s${t.crop.stage ?? 0})` : '-';
        ctx.fillText(`ground=${t.ground || '-'}  rock=${t.rock || '-'}`, x + 8, y + 34);
        ctx.fillText(`res=${resName}  bldg=${bName}`, x + 8, y + 52);
        ctx.fillText(`crop=${cropName}  roof=${t.overheadMountain ? 'Y' : 'N'}`, x + 8, y + 70);
        ctx.fillText(`moist=${Math.round(Number(t.moisture) || 0)}  tilled=${t.tilled ? 'Y' : 'N'}  watered=${t.watered ? 'Y' : 'N'}`, x + 8, y + 86);
      } else {
        ctx.fillText('tile=unloaded', x + 8, y + 36);
      }
    },
  },
  {
    id: 'hitbox_ai',
    label: '碰撞框与敌怪AI线',
    desc: '绘制主角/门人/灵兽/队友碰撞圈、武器射程圈、敌怪仇恨目标线与 netId/HP',
    defaultOn: false,
    order: 20,
    renderWorld(ctx, game, view) {
      const p = game.player;
      const zoom = Math.max(0.5, view.zoom || 1);
      ctx.lineWidth = Math.max(1, 1.2 / zoom);

      if (p) {
        ctx.strokeStyle = '#48c9b0';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r || 13, 0, Math.PI * 2);
        ctx.stroke();

        const wId = p.weapon || 'wood_sword';
        const wDef = EQUIPMENT.weapons?.[wId] || ArsenalCatalog.ARSENAL_WEAPONS?.[wId];
        const wRange = Number(wDef?.range) || 56;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(226, 188, 107, 0.55)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, wRange, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      for (const d of game.disciples || []) {
        if (!d || !(d.hp > 0)) continue;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r || 12, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const b of game.beasts || []) {
        if (!b || !(b.hp > 0)) continue;
        ctx.strokeStyle = b.tamed ? 'rgba(250, 204, 21, 0.8)' : 'rgba(251, 146, 60, 0.7)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r || 14, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (const rp of game.multiplayer?.remotePlayers || []) {
        if (!rp || rp.layer !== (game.activeLayer || 'surface')) continue;
        ctx.strokeStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.font = '10px monospace';
        ctx.fillStyle = '#34d399';
        ctx.fillText(`${rp.nickname || rp.playerId}[${rp.facingDir || 'south'}]`, rp.x - 24, rp.y - 18);
      }

      ctx.font = '10px monospace';
      for (const en of view.currentEnemies || []) {
        if (!en || !(en.hp > 0)) continue;
        ctx.strokeStyle = en.isBoss ? '#f43f5e' : '#f87171';
        ctx.beginPath();
        ctx.arc(en.x, en.y, en.r || 14, 0, Math.PI * 2);
        ctx.stroke();

        const tgt = en.target || (en.aggro ? p : null) || en.rallyTarget || en.investigateTarget;
        if (tgt && Number.isFinite(tgt.x) && Number.isFinite(tgt.y)) {
          ctx.strokeStyle = en.aggro ? 'rgba(248, 113, 113, 0.65)' : 'rgba(250, 204, 21, 0.45)';
          ctx.beginPath();
          ctx.moveTo(en.x, en.y);
          ctx.lineTo(tgt.x, tgt.y);
          ctx.stroke();
        }
        const nid = en.netId || en.id || en.typeId || 'en';
        const arch = en.aiArchetype ? `·${en.aiArchetype}` : '';
        ctx.fillStyle = '#fecaca';
        ctx.fillText(`${nid} ${Math.round(en.hp)}/${Math.round(en.maxHp || en.hp)}${arch}`, en.x - 28, en.y - (en.r || 14) - 5);
      }
    },
  },
  {
    id: 'mountain_room',
    label: '山体顶岩与洞府共鸣',
    desc: '高亮山体岩石(#f59e0b33)、山顶穹顶(#38bdf833)及悬停洞府共鸣/美观度',
    defaultOn: false,
    order: 30,
    renderWorld(ctx, game, view) {
      const world = view.world;
      if (!world) return;
      const { minTx, maxTx, minTy, maxTy } = getVisibleTileBounds(view.cam, view.zoom, view.W, view.H, 1);
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          const t = WorldMod.getTile?.(world, tx, ty, false) || world.tiles?.[ty]?.[tx];
          if (!t) continue;
          if (WorldMod.hasMountainRock?.(t)) {
            ctx.fillStyle = '#f59e0b33';
            ctx.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);
          }
          if (t.overheadMountain) {
            ctx.fillStyle = '#38bdf833';
            ctx.fillRect(tx * TILE_SIZE, ty * TILE_SIZE, TILE_SIZE, TILE_SIZE);
          }
        }
      }
    },
    renderScreen(ctx, game, view) {
      const ht = game.hoverTile;
      const world = view.world;
      if (!ht || !world) return;
      const room = ResonanceMod.getRoomState?.(world, ht.tx, ht.ty) || null;
      const t = WorldMod.getTile?.(world, ht.tx, ht.ty, false) || world.tiles?.[ht.ty]?.[ht.tx];
      const boxW = 286;
      const boxH = 56;
      const x = 14;
      const y = Math.max(14, view.H - 184);
      ctx.fillStyle = 'rgba(12, 20, 18, 0.88)';
      ctx.fillRect(x, y, boxW, boxH);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, boxW, boxH);
      ctx.font = '11px monospace';
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(`山体洞府探针 (${ht.tx}, ${ht.ty})`, x + 8, y + 17);
      ctx.fillStyle = '#e2e8f0';
      const score = room ? `${room.tierName || '洞室'} · 共鸣=${room.score ?? 0}` : '非封闭洞室';
      const beauty = Number(t?.beauty || 0);
      ctx.fillText(`${score} · 美观=${beauty} · 雕琢=${t?.engraving ? 'Y' : 'N'}`, x + 8, y + 38);
    },
  },
  {
    id: 'power_logistics',
    label: '电网物流与传送带流向',
    desc: '高亮发电/用电建筑状态、传送带流向箭头、堵塞输出与电网汇总',
    defaultOn: false,
    order: 40,
    renderWorld(ctx, game, view) {
      const world = view.world;
      if (!world) return;
      const { minTx, maxTx, minTy, maxTy } = getVisibleTileBounds(view.cam, view.zoom, view.W, view.H, 1);
      const ratio = Number(game.power?.ratio ?? 1);
      const dxMap = Factory.DIR_DX || [0, 1, 0, -1];
      const dyMap = Factory.DIR_DY || [-1, 0, 1, 0];

      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          const t = WorldMod.getTile?.(world, tx, ty, false) || world.tiles?.[ty]?.[tx];
          const b = t?.building;
          if (!b) continue;
          const def = BUILDINGS[b.id];
          const wx = tx * TILE_SIZE;
          const wy = ty * TILE_SIZE;
          const gen = Number(def?.powerGen || 0);
          const use = Number(def?.powerUse || 0);
          if (gen > 0) {
            ctx.fillStyle = 'rgba(234, 179, 8, 0.24)';
            ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
          } else if (use > 0) {
            ctx.fillStyle = ratio >= 0.95 ? 'rgba(72, 201, 176, 0.22)' : 'rgba(239, 68, 68, 0.30)';
            ctx.fillRect(wx, wy, TILE_SIZE, TILE_SIZE);
          }

          if (['belt', 'splitter', 'drill', 'furnace', 'assembler', 'collector'].includes(b.id)) {
            const d = ((Number(b.dir) || 0) % 4 + 4) % 4;
            const ddx = dxMap[d] || 0;
            const ddy = dyMap[d] || 0;
            const cx = wx + TILE_SIZE * 0.5;
            const cy = wy + TILE_SIZE * 0.5;
            const stalled = Boolean(b.stalled || b.blocked || (Array.isArray(b.buffer) && b.buffer.length >= 4));
            ctx.strokeStyle = stalled ? '#f97316' : '#38f9d7';
            ctx.lineWidth = stalled ? 2.2 : 1.5;
            ctx.beginPath();
            ctx.moveTo(cx - ddx * 8, cy - ddy * 8);
            ctx.lineTo(cx + ddx * 9, cy + ddy * 9);
            ctx.stroke();
            ctx.fillStyle = stalled ? '#f97316' : '#fde047';
            ctx.fillRect(cx + ddx * 7 - 2, cy + ddy * 7 - 2, 4, 4);
          }
        }
      }
    },
    renderScreen(ctx, game, view) {
      const p = game.power || { gen: 0, use: 0, ratio: 1 };
      const boxW = 286;
      const boxH = 38;
      const x = 14;
      const y = Math.max(14, view.H - 232);
      ctx.fillStyle = 'rgba(12, 20, 18, 0.88)';
      ctx.fillRect(x, y, boxW, boxH);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, boxW, boxH);
      ctx.font = '11px monospace';
      ctx.fillStyle = '#fde68a';
      const pct = Math.round((Number(p.ratio) || 0) * 100);
      ctx.fillText(`电网: 发电 ${Math.round(p.gen || 0)}kW / 用电 ${Math.round(p.use || 0)}kW (${pct}%)`, x + 8, y + 23);
    },
  },
  {
    id: 'night_emissive',
    label: '黑夜自发光透视预览',
    desc: '开启期间锁定 23:00 深夜光照以检视自发光与灯带层，关闭后自动复原时辰',
    defaultOn: false,
    order: 50,
    renderScreen(ctx, game, view) {
      if (game && Number(game.timeOfDay) !== 23.0) {
        if (!Number.isFinite(game._devSavedTimeOfDay)) {
          game._devSavedTimeOfDay = Number.isFinite(Number(game.timeOfDay)) ? Number(game.timeOfDay) : 8.0;
        }
        game.timeOfDay = 23.0;
      }
      const label = '◆ DEV 夜光透视预览 · 23:00 · 自发光层检测中';
      ctx.font = 'bold 12px "Microsoft YaHei", monospace';
      const tw = Math.ceil(ctx.measureText(label).width) + 24;
      const x = Math.round((view.W - tw) * 0.5);
      const y = 14;
      ctx.fillStyle = 'rgba(10, 18, 24, 0.88)';
      ctx.fillRect(x, y, tw, 26);
      ctx.strokeStyle = '#48c9b0';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, tw, 26);
      ctx.fillStyle = '#7de8d2';
      ctx.fillText(label, x + 12, y + 17);
    },
  },
]);

// =========================================================================
// 声明式注册入口（模块加载时幂等自动执行，零重复告警）
// =========================================================================
export function ensureBuiltInDevRegistrations() {
  let presetsRegistered = 0;
  let overlaysRegistered = 0;
  for (const preset of BUILTIN_DEV_PRESETS) {
    if (!CoreRegistry.getDevPreset(preset.id)) {
      const res = CoreRegistry.registerDevPreset(preset.id, preset, { source: 'devconsole' });
      if (res?.ok) presetsRegistered++;
    }
  }
  for (const ov of BUILTIN_DEV_OVERLAYS) {
    if (!CoreRegistry.getDevOverlay(ov.id)) {
      const res = CoreRegistry.registerDevOverlay(ov.id, ov, { source: 'devconsole' });
      if (res?.ok) overlaysRegistered++;
    }
  }
  return {
    presetsRegistered,
    overlaysRegistered,
    totalPresets: CoreRegistry.listDevPresets().length,
    totalOverlays: CoreRegistry.listDevOverlays().length,
  };
}

// 模块加载即刻注册全部 12 阶段预设与 5 画布覆层
ensureBuiltInDevRegistrations();

// =========================================================================
// 对外编程接口：跳关、快照、Bug 复现包导出/导入
// =========================================================================
export function applyDevStagePreset(gameOrPresetId, maybePresetId = null, opts = {}) {
  let g = null;
  let presetId = '';
  let options = opts;
  if (typeof gameOrPresetId === 'string') {
    presetId = gameOrPresetId;
    g = getGame();
    options = (maybePresetId && typeof maybePresetId === 'object') ? maybePresetId : {};
  } else {
    g = getGame(gameOrPresetId);
    presetId = String(maybePresetId || '');
    options = (opts && typeof opts === 'object') ? opts : {};
  }

  ensureBuiltInDevRegistrations();
  const preset = CoreRegistry.getDevPreset(presetId);
  if (!preset) {
    return { ok: false, reason: 'unknown_preset', presetId };
  }
  if (!g) {
    return { ok: false, reason: 'no_game', presetId };
  }
  if (!preset.allowFromTitle && (!g.running || !g.player)) {
    return { ok: false, reason: 'game_not_running', presetId };
  }
  try {
    return preset.apply(g, { ...options, preset });
  } catch (err) {
    console.error(`[DevWorkbench] Preset "${presetId}" failed:`, err);
    return { ok: false, reason: 'preset_error', presetId, error: err?.message || String(err) };
  }
}

export function getDevWorkbenchSnapshot(game = null) {
  const g = getGame(game);
  const perf = g?.getPerfStats?.() || {
    fps: Math.round(Number(g?._perfTelemetry?.fps) || 0),
    frameMs: Number((g?._perfTelemetry?.frameMs || 0).toFixed(2)),
  };
  const tx = g?.player ? Math.floor((Number(g.player.x) || 0) / TILE_SIZE) : 0;
  const ty = g?.player ? Math.floor((Number(g.player.y) || 0) / TILE_SIZE) : 0;
  const mp = g?.multiplayer || null;
  const na = g?._netAuthority || null;
  const channelHashes = {};
  if (na?.channelHashes instanceof Map) {
    for (const [k, v] of na.channelHashes.entries()) channelHashes[k] = v;
  }
  let snapshotKb = 0;
  if (g && g.running && mp?.connected && mp.isHost && typeof NetAuthority.buildHostFullSnapshot === 'function') {
    try {
      const snap = NetAuthority.buildHostFullSnapshot(g);
      snapshotKb = Number((JSON.stringify(snap).length / 1024).toFixed(2));
    } catch (_) {}
  }
  const activeOverlays = [];
  if (g?._devOverlays && typeof g._devOverlays === 'object') {
    for (const [k, v] of Object.entries(g._devOverlays)) {
      if (v) activeOverlays.push(k);
    }
  }
  const bots = g ? DevBotPeer.listDevBots(g) : [];
  const inRealm = Boolean(g && RealmMod.isSecretRealmActive?.(g));
  const inSpace = Boolean(g && SpaceMod.isSpaceBattleActive?.(g));

  return {
    version: '4.0',
    running: Boolean(g?.running),
    layer: inSpace ? 'space' : (inRealm ? 'realm' : (g?.activeLayer || 'surface')),
    day: Number(g?.day || 1),
    timeOfDay: Number(g?.timeOfDay ?? 8),
    era: Number(g?.era || 0),
    realm: Number(g?.player?.realm || 0),
    playerTile: { tx, ty },
    perf: { fps: Number(perf.fps || 0), frameMs: Number(perf.frameMs || 0) },
    devFlags: {
      godMode: Boolean(g?._devGodMode),
      freeBuild: Boolean(g?._devFreeBuild),
      oneHitKill: Boolean(g?._devOneHitKill),
      infiniteQiAmmo: Boolean(g?._devInfiniteQiAmmo),
      altTeleport: Boolean(g?._devAltTeleport),
      timeScale: Number(g?._devTimeScale) || 1,
      stepFrames: Number(g?._devStepFrames) || 0,
      brushActive: Boolean(g?._devBrush?.active),
      brushMode: g?._devBrush?.mode || null,
      activeOverlays,
    },
    coop: {
      connected: Boolean(mp?.connected),
      isHost: Boolean(mp?.isHost),
      roomCode: mp?.roomCode || '',
      rttMs: Number(mp?.rttMs || 0),
      wsBase: mp?._wsBase || Multiplayer.resolveCoopWsBase?.() || '',
      remoteCount: Array.isArray(mp?.remotePlayers) ? mp.remotePlayers.length : 0,
      botCount: bots.length,
      patchSeq: Number(mp?._lastPatchSeq || mp?._appliedPatchSeq || 0),
      snapshotKb,
      channelHashes,
      pendingEscrowCount: na?.escrow instanceof Map ? na.escrow.size : 0,
      activeDropsCount: na?.activeDrops instanceof Map ? na.activeDrops.size : 0,
    },
    secretRealm: inRealm
      ? {
          active: true,
          themeId: g.secretRealm?.themeId || '',
          floor: (g.secretRealm?.currentRoom?.depth || 0) + 1,
          totalLayers: g.secretRealm?.totalLayers || 0,
          roomType: g.secretRealm?.currentRoom?.type || '',
          roomId: g.secretRealm?.currentRoomId || '',
        }
      : { active: false },
    spaceBattle: inSpace
      ? {
          active: true,
          doctrine: g.spaceBattle?.doctrine || '',
          scaleIndex: g.spaceBattle?.scaleIndex || 2,
          isApex: Boolean(g.spaceBattle?.apex),
          role: g.spaceBattle?.coop?.role || 'flagship',
        }
      : { active: false },
    registry: CoreRegistry.getRegistrySnapshot(),
    presetsCount: CoreRegistry.listDevPresets().length,
    actionsCount: CoreRegistry.listDevActions().length,
    overlaysCount: CoreRegistry.listDevOverlays().length,
  };
}

export function exportDevReproBundle(game = null) {
  const g = getGame(game);
  let savePayload = null;
  if (g?.running) {
    if (typeof g.buildSavePayload === 'function') {
      savePayload = g.buildSavePayload();
    } else if (typeof g.exportSaveJson === 'function') {
      try {
        const raw = g.exportSaveJson();
        savePayload = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch (_) {
        savePayload = null;
      }
    }
  }
  const workbench = getDevWorkbenchSnapshot(g);
  const registry = CoreRegistry.getRegistrySnapshot();
  const warnings = CoreRegistry.getRegistryWarnings();
  const eventErrors = typeof g?.events?.getErrors === 'function' ? g.events.getErrors() : [];
  const viewport = {
    activeLayer: g?.activeLayer || 'surface',
    camera: g?.camera ? {
      x: Number(g.camera.x) || 0,
      y: Number(g.camera.y) || 0,
      zoom: Number(g.camera.zoom) || 1,
    } : null,
  };
  const bundle = {
    format: 'lingshu_dev_repro_v4',
    exportedAt: new Date().toISOString(),
    workbench,
    registry,
    warnings,
    eventErrors,
    viewport,
    diagnostics: {
      workbench,
      registry,
      warnings,
      eventErrors,
      perf: g?._perfTelemetry ? { ...g._perfTelemetry } : null,
      viewport,
    },
    devFlags: {
      godMode: Boolean(g?._devGodMode),
      freeBuild: Boolean(g?._devFreeBuild),
      oneHitKill: Boolean(g?._devOneHitKill),
      infiniteQiAmmo: Boolean(g?._devInfiniteQiAmmo),
      altTeleport: Boolean(g?._devAltTeleport),
      timeScale: Number(g?._devTimeScale) || 1,
      overlays: { ...(g?._devOverlays || {}) },
    },
    savePayload,
  };
  return {
    ok: true,
    bundle,
    json: JSON.stringify(bundle, null, 2),
  };
}

export function importDevReproBundle(game, rawJson) {
  const g = getGame(game);
  if (!g) return { ok: false, reason: 'no_game' };
  let parsed = null;
  try {
    parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  } catch (err) {
    return { ok: false, reason: 'invalid_json', error: err?.message || String(err) };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, reason: 'invalid_bundle' };
  }

  let restoredSave = false;
  const saveCandidate = parsed.savePayload || parsed.save || (parsed.schemaVersion && parsed.worlds ? parsed : null);
  if (saveCandidate && typeof g.importSaveJson === 'function') {
    restoredSave = Boolean(g.importSaveJson(JSON.stringify(saveCandidate)));
  }

  const vp = parsed.viewport || parsed.diagnostics?.viewport || null;
  if (vp && typeof vp === 'object') {
    if (typeof vp.activeLayer === 'string' && vp.activeLayer) {
      g.activeLayer = vp.activeLayer;
      if (g.worlds && g.worlds[vp.activeLayer]) {
        g.world = g.worlds[vp.activeLayer];
      }
    }
    if (vp.camera && typeof vp.camera === 'object') {
      if (!g.camera || typeof g.camera !== 'object') g.camera = { x: 0, y: 0, zoom: 1 };
      if (Number.isFinite(Number(vp.camera.x))) g.camera.x = Number(vp.camera.x);
      if (Number.isFinite(Number(vp.camera.y))) g.camera.y = Number(vp.camera.y);
      if (Number.isFinite(Number(vp.camera.zoom))) g.camera.zoom = Number(vp.camera.zoom);
    }
  }

  let restoredFlags = false;
  if (parsed.devFlags && typeof parsed.devFlags === 'object') {
    setGodMode(g, Boolean(parsed.devFlags.godMode));
    g._devFreeBuild = Boolean(parsed.devFlags.freeBuild);
    g._devOneHitKill = Boolean(parsed.devFlags.oneHitKill);
    g._devInfiniteQiAmmo = Boolean(parsed.devFlags.infiniteQiAmmo);
    g._devAltTeleport = Boolean(parsed.devFlags.altTeleport);
    if (Number.isFinite(Number(parsed.devFlags.timeScale))) {
      g._devTimeScale = Math.max(0.05, Math.min(20, Number(parsed.devFlags.timeScale)));
    }
    if (parsed.devFlags.overlays && typeof parsed.devFlags.overlays === 'object') {
      for (const [oid, on] of Object.entries(parsed.devFlags.overlays)) {
        setOverlayActive(g, oid, Boolean(on));
      }
    }
    restoredFlags = true;
  }
  syncCoopAfterDevMutation(g);
  syncGameUi(g);
  return { ok: true, restoredSave, restoredFlags };
}

// =========================================================================
// 画布神笔 (Canvas God Brush) 挂载器
// =========================================================================
function activateDevBrush(g, kind) {
  if (!g) return;
  if (!kind || kind === 'off') {
    g._devBrush = null;
    g._devBrushDragging = false;
    g._devBrushLastTileKey = null;
    g.toast?.('[DEV] 画布神笔已关闭', 'info');
    return;
  }
  ensureGameStartedForPreset(g);
  g._devUnlocked = true;
  g._devBrush = {
    active: true,
    allowDrag: true,
    mode: kind,
    onPaint(gameRef, pt) {
      const world = gameRef.getCurrentWorld?.() || gameRef.worlds?.[gameRef.activeLayer || 'surface'];
      if (!world || !Number.isFinite(pt?.tx) || !Number.isFinite(pt?.ty)) return;
      const tx = pt.tx;
      const ty = pt.ty;
      if (kind === 'building') {
        placeBuildingForce(gameRef, world, tx, ty, uiState.brushBuildingId, uiState.brushDir);
      } else if (kind === 'terrain') {
        const t = getTileSafe(gameRef, world, tx, ty);
        if (!t) return;
        t.ground = uiState.brushTerrain;
        if (uiState.brushTerrain === 'water' || uiState.brushTerrain === 'deep_water') {
          t.building = null;
          t.crop = null;
        }
        markTileDirtySafe(gameRef, world, t, tx, ty);
      } else if (kind === 'rock') {
        const t = getTileSafe(gameRef, world, tx, ty);
        if (!t) return;
        if (uiState.brushRock === 'clear_rock') {
          WorldMod.clearMountainRock?.(t);
        } else {
          t.rock = uiState.brushRock;
          t.rockHp = 120;
          t.rockMaxHp = 120;
          t.building = null;
          t.crop = null;
        }
        markTileDirtySafe(gameRef, world, t, tx, ty);
      } else if (kind === 'demolish') {
        removeBuildingAt(gameRef, world, tx, ty);
      }
      gameRef.audio?.play?.('click');
    },
  };
  g.toast?.(`[DEV] 画布神笔已激活（${kind}），在地图上左键点击或拖拽绘制！`, 'good');
}

// =========================================================================
// 宋韵玄玉烫金六页签工作台样式
// =========================================================================
function escapeHtml(raw) {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function injectStyles() {
  if (styleInjected || typeof document === 'undefined') return;
  styleInjected = true;
  const style = document.createElement('style');
  style.id = 'lingshu-devconsole-styles';
  style.textContent = `
    .ls-dev-backdrop {
      position: fixed;
      inset: 0;
      z-index: 99995;
      background: rgba(7, 11, 10, 0.76);
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
    }
    .ls-dev-auth-card {
      width: 356px;
      background: linear-gradient(180deg, #131d1a 0%, #0d1412 100%);
      border: 2px solid #9c793e;
      box-shadow: 0 0 0 1px rgba(226, 188, 107, 0.45) inset, 0 20px 48px rgba(0, 0, 0, 0.8);
      border-radius: 3px;
      padding: 18px 20px;
      color: #eee4cf;
    }
    .ls-dev-auth-card.shake {
      animation: lsDevShake 0.28s linear;
    }
    @keyframes lsDevShake {
      0%, 100% { transform: translateX(0); }
      25% { transform: translateX(-7px); }
      50% { transform: translateX(7px); }
      75% { transform: translateX(-5px); }
    }
    .ls-dev-panel {
      position: fixed;
      top: 44px;
      right: 18px;
      width: 536px;
      max-width: calc(100vw - 24px);
      max-height: calc(100vh - 64px);
      display: flex;
      flex-direction: column;
      z-index: 99990;
      background: rgba(13, 21, 19, 0.96);
      border: 2px solid #9c793e;
      box-shadow: 0 0 0 1px rgba(226, 188, 107, 0.38) inset, 0 18px 50px rgba(0, 0, 0, 0.82);
      border-radius: 3px;
      color: #ede4d2;
      font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
      font-size: 12px;
      pointer-events: auto;
    }
    .ls-dev-panel.collapsed {
      width: 440px;
    }
    .ls-dev-panel-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 11px;
      background: linear-gradient(180deg, #1b2a25 0%, #111b18 100%);
      border-bottom: 1px solid rgba(226, 188, 107, 0.35);
      cursor: move;
      user-select: none;
      flex-shrink: 0;
    }
    .ls-dev-title {
      font-size: 13px;
      font-weight: 700;
      color: #e6c274;
      letter-spacing: 0.4px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ls-dev-seal {
      font-size: 10px;
      background: #143832;
      color: #7de8d2;
      border: 1px solid #48c9b0;
      padding: 1px 5px;
      border-radius: 2px;
      font-weight: 700;
    }
    .ls-dev-bar-actions {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    .ls-dev-telemetry {
      padding: 7px 11px;
      background: #0b1210;
      border-bottom: 1px solid rgba(226, 188, 107, 0.22);
      font-family: Consolas, "Courier New", monospace;
      font-size: 11px;
      line-height: 1.5;
      color: #c8d8d2;
      flex-shrink: 0;
    }
    .ls-dev-telemetry b {
      color: #56d4ba;
      font-weight: 700;
    }
    .ls-dev-telemetry .gold {
      color: #e6c274;
    }
    .ls-dev-quickbar {
      padding: 6px 11px;
      background: #101917;
      border-bottom: 1px solid rgba(226, 188, 107, 0.2);
      display: flex;
      flex-direction: column;
      gap: 5px;
      flex-shrink: 0;
    }
    .ls-dev-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
    }
    .ls-dev-tabs {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      background: #0c1412;
      border-bottom: 1px solid rgba(226, 188, 107, 0.3);
      flex-shrink: 0;
    }
    .ls-dev-tab {
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      color: #9bb3ab;
      padding: 7px 4px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: color 0.12s, background 0.12s, border-color 0.12s;
    }
    .ls-dev-tab:hover {
      color: #f3e8d2;
      background: rgba(72, 201, 176, 0.08);
    }
    .ls-dev-tab.active {
      color: #f3d285;
      border-bottom-color: #e2bc6b;
      background: rgba(226, 188, 107, 0.1);
    }
    .ls-dev-content {
      padding: 10px 11px;
      overflow-y: auto;
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      gap: 9px;
      scrollbar-width: thin;
      scrollbar-color: #6d552d #0b1210;
    }
    .ls-dev-section {
      background: rgba(19, 30, 27, 0.85);
      border: 1px solid rgba(156, 121, 62, 0.35);
      border-radius: 3px;
      padding: 8px 9px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .ls-dev-sec-title {
      font-size: 11px;
      font-weight: 700;
      color: #e2bc6b;
      letter-spacing: 0.3px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    .ls-dev-muted {
      font-size: 11px;
      color: #93aba3;
      line-height: 1.45;
    }
    .ls-dev-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 5px;
    }
    .ls-dev-grid.cols-3 {
      grid-template-columns: repeat(3, 1fr);
    }
    .ls-dev-grid.cols-4 {
      grid-template-columns: repeat(4, 1fr);
    }
    .ls-dev-btn {
      background: linear-gradient(180deg, #1f302b 0%, #14211e 100%);
      color: #ede4d2;
      border: 1px solid #6b542e;
      border-radius: 2px;
      padding: 5px 8px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      text-align: center;
      transition: border-color 0.12s, background 0.12s;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .ls-dev-btn:hover {
      border-color: #e2bc6b;
      background: linear-gradient(180deg, #2a403a 0%, #1c2d29 100%);
    }
    .ls-dev-btn.sm {
      padding: 3px 6px;
      font-size: 10.5px;
    }
    .ls-dev-btn.gold {
      border-color: #c99d4a;
      color: #fde68a;
      background: linear-gradient(180deg, #3c2f18 0%, #261e0f 100%);
    }
    .ls-dev-btn.jade {
      border-color: #3f9c89;
      color: #a7f3d0;
      background: linear-gradient(180deg, #153a34 0%, #0e2723 100%);
    }
    .ls-dev-btn.danger {
      border-color: #b0453c;
      color: #fecaca;
      background: linear-gradient(180deg, #421d1a 0%, #2b1311 100%);
    }
    .ls-dev-btn.active-on {
      border-color: #48c9b0;
      color: #56f0d2;
      background: linear-gradient(180deg, #16443b 0%, #0e2d28 100%);
      box-shadow: 0 0 6px rgba(72, 201, 176, 0.35);
    }
    .ls-dev-input, .ls-dev-select, .ls-dev-textarea {
      background: #0a110f;
      border: 1px solid #6b542e;
      border-radius: 2px;
      color: #ede4d2;
      padding: 5px 7px;
      font-size: 11.5px;
      outline: none;
      box-sizing: border-box;
    }
    .ls-dev-input:focus, .ls-dev-select:focus, .ls-dev-textarea:focus {
      border-color: #e2bc6b;
    }
    .ls-dev-auth-input {
      width: 100%;
      font-size: 15px;
      letter-spacing: 3px;
      text-align: center;
      padding: 8px 10px;
    }
    .ls-dev-err {
      min-height: 16px;
      font-size: 11px;
      color: #f87171;
      margin: 6px 0 8px;
      text-align: center;
    }
    .ls-dev-preset-card {
      background: linear-gradient(180deg, #182723 0%, #111b18 100%);
      border: 1px solid #68522d;
      border-radius: 3px;
      padding: 7px 8px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 3px;
      text-align: left;
      transition: border-color 0.12s, background 0.12s;
    }
    .ls-dev-preset-card:hover {
      border-color: #e2bc6b;
      background: linear-gradient(180deg, #213630 0%, #162420 100%);
    }
    .ls-dev-preset-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 5px;
      font-size: 11.5px;
      font-weight: 700;
      color: #f3d285;
    }
    .ls-dev-preset-desc {
      font-size: 10.5px;
      color: #aac0b8;
      line-height: 1.35;
    }
    .ls-dev-list {
      max-height: 150px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding-right: 2px;
    }
    .ls-dev-item-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      background: #0d1614;
      border: 1px solid rgba(107, 84, 46, 0.35);
      border-radius: 2px;
      padding: 4px 6px;
      font-size: 11px;
    }
    .ls-dev-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      font-family: Consolas, "Courier New", monospace;
    }
    .ls-dev-table td, .ls-dev-table th {
      border: 1px solid rgba(156, 121, 62, 0.25);
      padding: 3px 6px;
      text-align: left;
    }
    .ls-dev-table th {
      color: #e2bc6b;
      background: #0c1412;
    }
    .ls-dev-preview-wrap {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #09100e;
      border: 1px solid rgba(156, 121, 62, 0.35);
      border-radius: 3px;
      padding: 8px;
    }
    .ls-dev-preview-canvas {
      image-rendering: pixelated;
      border: 1px solid #48635b;
      background: #0f1816;
    }
    .ls-dev-overlay-item {
      display: flex;
      align-items: flex-start;
      gap: 7px;
      padding: 5px 6px;
      background: #0d1614;
      border: 1px solid rgba(107, 84, 46, 0.35);
      border-radius: 2px;
      cursor: pointer;
    }
    .ls-dev-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 7px 11px;
      background: #0b1210;
      border-top: 1px solid rgba(226, 188, 107, 0.28);
      font-size: 10.5px;
      color: #8ea59d;
      flex-shrink: 0;
    }
    .ls-dev-panel.collapsed .ls-dev-quickbar,
    .ls-dev-panel.collapsed .ls-dev-tabs,
    .ls-dev-panel.collapsed .ls-dev-content,
    .ls-dev-panel.collapsed .ls-dev-foot {
      display: none;
    }
  `;
  document.head.appendChild(style);
}

// =========================================================================
// 鉴权弹窗 (服务端 /api/dev/auth + 离线加盐 SHA-256)
// =========================================================================
function openAuthModal() {
  if (typeof document === 'undefined') return;
  injectStyles();
  if (authModalEl) {
    authModalEl.querySelector('input')?.focus();
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'ls-dev-backdrop';
  wrap.innerHTML = `
    <div class="ls-dev-auth-card" id="lsDevAuthCard">
      <div class="ls-dev-panel-bar" style="cursor:default;margin:-18px -20px 12px;border-radius:2px 2px 0 0;">
        <div class="ls-dev-title">◆ 灵枢天机开发者鉴权 <span class="ls-dev-seal">DEV v4</span></div>
        <button class="ls-dev-btn sm" id="lsDevAuthClose" title="关闭">X</button>
      </div>
      <div class="ls-dev-muted" style="margin-bottom:10px;">
        请输入开发者口令以开启全权限工作台（优先经服务端安全校验，离线时执行加盐哈希校验）：
      </div>
      <input id="lsDevPassInput" class="ls-dev-input ls-dev-auth-input" type="password" inputmode="numeric" maxlength="32" placeholder="输入开发者密钥..." autocomplete="off" />
      <div id="lsDevAuthErr" class="ls-dev-err"></div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn gold" id="lsDevAuthSubmit">验证解锁</button>
        <button class="ls-dev-btn" id="lsDevAuthCancel">取消</button>
      </div>
    </div>
  `;

  const closeAuth = () => {
    wrap.remove();
    authModalEl = null;
  };

  let busy = false;
  const trySubmit = async () => {
    if (busy) return;
    const inp = wrap.querySelector('#lsDevPassInput');
    const err = wrap.querySelector('#lsDevAuthErr');
    const card = wrap.querySelector('#lsDevAuthCard');
    const val = (inp?.value || '').trim();
    busy = true;
    if (err) err.textContent = '校验中...';
    const res = await authenticateDevKey(val);
    busy = false;
    if (!authModalEl) return;
    if (res.ok) {
      setUnlocked(true, res.token || null);
      const g = getGame();
      if (g) g._devUnlocked = true;
      closeAuth();
      g?.audio?.play?.('gong');
      openPanel();
    } else {
      if (err) err.textContent = res.error || '密钥校验失败，请重新输入！';
      if (card) {
        card.classList.remove('shake');
        void card.offsetWidth;
        card.classList.add('shake');
      }
      if (inp) {
        inp.value = '';
        inp.focus();
      }
    }
  };

  wrap.querySelector('#lsDevAuthClose')?.addEventListener('click', closeAuth);
  wrap.querySelector('#lsDevAuthCancel')?.addEventListener('click', closeAuth);
  wrap.querySelector('#lsDevAuthSubmit')?.addEventListener('click', trySubmit);
  wrap.querySelector('#lsDevPassInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); trySubmit(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeAuth(); }
  });
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap) closeAuth();
  });

  document.body.appendChild(wrap);
  authModalEl = wrap;
  setTimeout(() => wrap.querySelector('#lsDevPassInput')?.focus(), 20);
}

// =========================================================================
// 拖拽、遥测刷新与预览动画循环（无泄漏管理）
// =========================================================================
function bindDragOnce() {
  if (dragListenersBound || typeof window === 'undefined') return;
  dragListenersBound = true;
  window.addEventListener('mousemove', (e) => {
    if (!dragState || !dragState.el) return;
    const el = dragState.el;
    const maxL = Math.max(8, window.innerWidth - el.offsetWidth - 8);
    const maxT = Math.max(8, window.innerHeight - el.offsetHeight - 8);
    el.style.left = `${Math.max(8, Math.min(maxL, e.clientX - dragState.offsetX))}px`;
    el.style.top = `${Math.max(8, Math.min(maxT, e.clientY - dragState.offsetY))}px`;
  });
  window.addEventListener('mouseup', () => {
    dragState = null;
  });
}

function attachDragHandle(el, handle) {
  bindDragOnce();
  handle.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    const rect = el.getBoundingClientRect();
    el.style.right = 'auto';
    el.style.left = `${rect.left}px`;
    el.style.top = `${rect.top}px`;
    dragState = { el, offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top };
    e.preventDefault();
  });
}

function stopVisualPreviewLoop() {
  if (previewRafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(previewRafId);
  }
  previewRafId = null;
}

function getAppearanceTargetEntity(g) {
  if (!g) return null;
  if (uiState.appearanceTarget === 'player') return g.player || null;
  const found = (g.disciples || []).find((d) => d && String(d.id) === String(uiState.appearanceTarget));
  return found || g.player || null;
}

function drawVisualPreviewFrame(dt = 0.016) {
  if (!panelEl || uiState.activeTab !== 'visual' || uiState.collapsed) return;
  const g = getGame();
  const target = getAppearanceTargetEntity(g) || previewRigEntity || (previewRigEntity = { name: '预览修士', weapon: 'flying_sword', facingDir: 'south' });
  CharAppearance.ensureEntityAppearance(target);

  const portraitCanvas = panelEl.querySelector('#lsDevPortraitCanvas');
  const chibiCanvas = panelEl.querySelector('#lsDevChibiCanvas');
  const dir = uiState.previewDir || 'south';

  if (portraitCanvas) {
    const pctx = portraitCanvas.getContext('2d');
    const src = CharAppearance.getCharacterPortraitCanvas(target, { dir });
    pctx.imageSmoothingEnabled = false;
    pctx.clearRect(0, 0, portraitCanvas.width, portraitCanvas.height);
    if (src) pctx.drawImage(src, 0, 0, portraitCanvas.width, portraitCanvas.height);
  }

  if (chibiCanvas) {
    const cctx = chibiCanvas.getContext('2d');
    cctx.imageSmoothingEnabled = false;
    cctx.clearRect(0, 0, chibiCanvas.width, chibiCanvas.height);
    const stepDt = uiState.slowMoLoop ? dt * 0.35 : dt;
    previewWalkAcc += stepDt * 4;
    const walkFrame = Math.floor(previewWalkAcc) & 3;
    const pose = CombatAnim.stepAndSampleRig(target, stepDt);
    const sprite = CharAppearance.getCharacterMapSprite(target, walkFrame, { dir });
    cctx.save();
    const ox = (pose?.offsetX || 0) * 1.4;
    const oy = (pose?.offsetY || 0) * 1.4;
    const scaleX = pose?.scaleX || 1;
    const scaleY = pose?.scaleY || 1;
    cctx.translate(chibiCanvas.width * 0.5 + ox, chibiCanvas.height * 0.56 + oy);
    if (pose?.tiltRad) cctx.rotate(pose.tiltRad);
    cctx.scale(scaleX, scaleY);
    if (sprite) {
      cctx.drawImage(sprite, -sprite.width * 0.5, -sprite.height * 0.5);
    }
    cctx.restore();
    if (pose) {
      CombatAnim.drawRigVfxOverlay(cctx, chibiCanvas.width * 0.5, chibiCanvas.height * 0.52, pose, 1.0);
    }
  }

  // 四向缩略核验条
  for (const dKey of CharAppearance.CHAR_DIRS) {
    const mini = panelEl.querySelector(`canvas[data-mini-dir="${dKey}"]`);
    if (!mini) continue;
    const mctx = mini.getContext('2d');
    const spr = CharAppearance.getCharacterMapSprite(target, 0, { dir: dKey });
    mctx.imageSmoothingEnabled = false;
    mctx.clearRect(0, 0, mini.width, mini.height);
    if (spr) mctx.drawImage(spr, 0, 0, mini.width, mini.height);
  }
}

function startVisualPreviewLoop() {
  stopVisualPreviewLoop();
  if (typeof requestAnimationFrame !== 'function') return;
  previewLastTs = performance.now();
  previewAutoTimer = 0;
  const tick = (now) => {
    if (!panelEl || uiState.activeTab !== 'visual' || uiState.collapsed) {
      previewRafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - previewLastTs) / 1000));
    previewLastTs = now;
    if (uiState.slowMoLoop) {
      previewAutoTimer += dt;
      if (previewAutoTimer >= 1.25) {
        previewAutoTimer = 0;
        const g = getGame();
        const target = getAppearanceTargetEntity(g) || previewRigEntity;
        if (target) {
          CombatAnim.triggerStrike(target, {
            profileId: uiState.strikeProfileId,
            dir: uiState.previewDir,
            angle: CombatAnim.cardinalDirToAngle(uiState.previewDir),
          });
        }
      }
    }
    drawVisualPreviewFrame(dt);
    previewRafId = requestAnimationFrame(tick);
  };
  previewRafId = requestAnimationFrame(tick);
}

function updateTelemetryBar() {
  if (!panelEl) return;
  const g = getGame();
  const snap = getDevWorkbenchSnapshot(g);
  const tel = panelEl.querySelector('#lsDevTelemetry');
  if (tel) {
    const realmName = REALMS[snap.realm]?.name || '凡胎';
    const hh = String(Math.floor(snap.timeOfDay)).padStart(2, '0');
    const mm = String(Math.floor((snap.timeOfDay % 1) * 60)).padStart(2, '0');
    const coopStr = snap.coop.connected
      ? `${snap.coop.isHost ? '房主' : '客机'}·${snap.coop.roomCode}·${snap.coop.rttMs}ms·友${snap.coop.remoteCount}`
      : (snap.coop.botCount > 0 ? `本地Bot×${snap.coop.botCount}` : '单人离线');
    const stateStr = snap.running
      ? `第<b>${snap.day}</b>日 ${hh}:${mm} · <b>${realmName}</b> · 层:<b>${snap.layer}</b> · 格:(<b>${snap.playerTile.tx},${snap.playerTile.ty}</b>)`
      : '<span class="gold">标题页待命（点击任意阶段预设将直接启局跳转）</span>';
    tel.innerHTML = [
      `FPS:<b>${snap.perf.fps}</b> (${snap.perf.frameMs}ms) · 联机:<b>${escapeHtml(coopStr)}</b> · 预设:${snap.presetsCount} 覆层:${snap.overlaysCount}`,
      stateStr,
    ].join('<br/>');
  }

  // 同步顶部快捷开关与倍速高亮
  const toggleMap = {
    god: snap.devFlags.godMode,
    free: snap.devFlags.freeBuild,
    onehit: snap.devFlags.oneHitKill,
    inf: snap.devFlags.infiniteQiAmmo,
    alttp: snap.devFlags.altTeleport,
  };
  for (const [key, on] of Object.entries(toggleMap)) {
    const btn = panelEl.querySelector(`button[data-dev-toggle="${key}"]`);
    if (btn) btn.classList.toggle('active-on', Boolean(on));
  }
  const curSpd = g?.speed === 0 ? 0 : (Number(g?._devTimeScale) || 1);
  panelEl.querySelectorAll('button[data-time-gear]').forEach((btn) => {
    const v = Number(btn.dataset.timeGear);
    btn.classList.toggle('active-on', Math.abs(v - curSpd) < 0.01);
  });

  // 联机页签实时刷新遥测框（不打断输入框焦点）
  if (uiState.activeTab === 'coop' && !uiState.collapsed) {
    const coopBox = panelEl.querySelector('#lsDevCoopLiveBox');
    if (coopBox) coopBox.innerHTML = renderCoopTelemetryHtml(snap);
  }
}

function renderCoopTelemetryHtml(snap) {
  const c = snap.coop;
  const chLines = Object.entries(c.channelHashes || {});
  const chHtml = chLines.length > 0
    ? chLines.map(([k, v]) => `${escapeHtml(k)}=${escapeHtml(String(v).slice(0, 10))}`).join(' · ')
    : '暂无通道哈希';
  return `
    <div>节点: <b>${escapeHtml(c.wsBase || '-')}</b> · 房码: <b>${escapeHtml(c.roomCode || '未连接')}</b> · 身份: <b>${c.connected ? (c.isHost ? '房主' : '客机') : '离线'}</b></div>
    <div>RTT: <b>${c.rttMs}ms</b> · 远程仙友: <b>${c.remoteCount}</b> · Bot: <b>${c.botCount}</b> · patchSeq: <b>${c.patchSeq}</b> · 快照: <b>${c.snapshotKb}KB</b></div>
    <div>待结算托管 Escrow: <b>${c.pendingEscrowCount}</b> · 地面赠礼包: <b>${c.activeDropsCount}</b></div>
    <div class="ls-dev-muted">通道哈希: ${chHtml}</div>
  `;
}

// =========================================================================
// 6 个页签渲染与事件绑定
// =========================================================================
function renderTabPresets(container) {
  const g = getGame();
  const presets = CoreRegistry.listDevPresets();
  const q = uiState.presetSearch.trim().toLowerCase();
  const cat = uiState.presetCategory;
  const filtered = presets.filter((p) => {
    if (cat !== 'all') {
      if (cat === 'custom') {
        if (p.source === 'devconsole') return false;
      } else if (p.category !== cat) {
        return false;
      }
    }
    if (!q) return true;
    const hay = `${p.id} ${p.stageCode} ${p.title} ${p.summary} ${(p.tags || []).join(' ')}`.toLowerCase();
    return hay.includes(q);
  });

  const inRealm = Boolean(g && RealmMod.isSecretRealmActive?.(g));
  const inSpace = Boolean(g && SpaceMod.isSpaceBattleActive?.(g));

  container.innerHTML = `
    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 全阶段跳关预设 (${filtered.length}/${presets.length})</span>
        <span class="ls-dev-muted">支持标题页直接跳关</span>
      </div>
      <div class="ls-dev-row">
        <input class="ls-dev-input" id="lsDevPresetSearch" style="flex:1;" placeholder="检索阶段 S0..S11 / 关键词 / 标签..." value="${escapeHtml(uiState.presetSearch)}" />
      </div>
      <div class="ls-dev-row">
        ${[
          ['all', '全部'], ['early', '前期'], ['mid', '中期'], ['late', '后期'], ['endgame', '终局'], ['custom', '扩展'],
        ].map(([id, lbl]) => `<button class="ls-dev-btn sm ${uiState.presetCategory === id ? 'active-on' : ''}" data-preset-cat="${id}">${lbl}</button>`).join('')}
      </div>
      <div class="ls-dev-grid">
        ${filtered.map((p) => `
          <button class="ls-dev-preset-card" data-run-preset="${escapeHtml(p.id)}">
            <div class="ls-dev-preset-head">
              <span>${escapeHtml(p.title)}</span>
              ${p.source && p.source !== 'devconsole' ? `<span class="ls-dev-seal">${escapeHtml(p.source)}</span>` : ''}
            </div>
            <div class="ls-dev-preset-desc">${escapeHtml(p.summary)}</div>
          </button>
        `).join('') || '<div class="ls-dev-muted">无匹配预设</div>'}
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ S10 六层肉鸽秘境直跳控台</span>
        <span class="ls-dev-muted">${inRealm ? `第 ${(g.secretRealm?.currentRoom?.depth || 0) + 1} 层 · ${g.secretRealm?.currentRoom?.name || ''}` : '未在秘境'}</span>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevRealmTheme" style="flex:1;">
          ${Object.entries(RealmMod.REALM_THEMES).map(([tid, th]) => `<option value="${tid}" ${uiState.realmTheme === tid ? 'selected' : ''}>${escapeHtml(th.name)} (${tid})</option>`).join('')}
        </select>
        <button class="ls-dev-btn gold sm" id="lsDevLaunchRealm">直入6层秘境</button>
      </div>
      <div class="ls-dev-grid cols-4">
        ${['combat', 'elite', 'puzzle', 'altar', 'treasure', 'rest', 'boss'].map((rt) =>
          `<button class="ls-dev-btn sm ${rt === 'boss' ? 'danger' : ''}" data-realm-room="${rt}">${escapeHtml(REALM_ROOM_LABELS[rt] || rt)}</button>`
        ).join('')}
        <button class="ls-dev-btn jade sm" id="lsDevRealmSolve">一键解开机关</button>
      </div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn danger sm" id="lsDevRealmSmite">秒清本房 (smite)</button>
        <button class="ls-dev-btn sm" id="lsDevRealmExtract">安全撤离回宗</button>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ S11 深空星舰战 & 归源试炼控台</span>
        <span class="ls-dev-muted">${inSpace ? `流派: ${SpaceMod.FLEET_DOCTRINES[g.spaceBattle?.doctrine]?.name || g.spaceBattle?.doctrine || '-'}` : '未在深空战'}</span>
      </div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn jade sm" id="lsDevSpaceLaunch">启 360度星舰战</button>
        <button class="ls-dev-btn danger sm" id="lsDevApexLaunch">启三阶归源试炼</button>
      </div>
      <div class="ls-dev-grid cols-3">
        ${Object.values(SpaceMod.FLEET_DOCTRINES).map((doc) =>
          `<button class="ls-dev-btn sm ${g?.spaceBattle?.doctrine === doc.id ? 'active-on' : ''}" data-space-doc="${doc.id}">${escapeHtml(doc.name)}</button>`
        ).join('')}
      </div>
      <div class="ls-dev-grid cols-3">
        <button class="ls-dev-btn gold sm" id="lsDevSpaceRefill">主炮/护盾瞬满</button>
        <button class="ls-dev-btn sm" id="lsDevSpaceRole">切换僚舰/副炮官</button>
        <button class="ls-dev-btn danger sm" id="lsDevSpaceSmite">天威秒杀泰坦</button>
      </div>
    </div>
  `;

  container.querySelector('#lsDevPresetSearch')?.addEventListener('input', (e) => {
    uiState.presetSearch = e.target.value;
    renderCurrentTab();
    const inp = panelEl?.querySelector('#lsDevPresetSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  container.querySelectorAll('button[data-preset-cat]').forEach((b) => {
    b.addEventListener('click', () => {
      uiState.presetCategory = b.dataset.presetCat;
      renderCurrentTab();
    });
  });
  container.querySelectorAll('button[data-run-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      applyDevStagePreset(getGame(), b.dataset.runPreset, { themeId: uiState.realmTheme });
      renderCurrentTab();
    });
  });
  container.querySelector('#lsDevRealmTheme')?.addEventListener('change', (e) => {
    uiState.realmTheme = e.target.value;
  });
  container.querySelector('#lsDevLaunchRealm')?.addEventListener('click', () => {
    applyDevStagePreset(getGame(), 'S10_secret_realm_6f', { themeId: uiState.realmTheme });
    renderCurrentTab();
  });
  container.querySelectorAll('button[data-realm-room]').forEach((b) => {
    b.addEventListener('click', () => {
      jumpSecretRealmRoom(getGame(), b.dataset.realmRoom, { themeId: uiState.realmTheme });
      renderCurrentTab();
    });
  });
  container.querySelector('#lsDevRealmSolve')?.addEventListener('click', () => {
    solveActiveSecretRealmPuzzle(getGame());
    renderCurrentTab();
  });
  container.querySelector('#lsDevRealmSmite')?.addEventListener('click', () => {
    const gg = getGame();
    if (gg && RealmMod.smiteSecretRealmRoom(gg)) gg.toast?.('[DEV] 已秒清本秘境房间！', 'good');
    syncGameUi(gg);
    renderCurrentTab();
  });
  container.querySelector('#lsDevRealmExtract')?.addEventListener('click', () => {
    const gg = getGame();
    if (gg && RealmMod.isSecretRealmActive(gg)) RealmMod.extractSecretRealm(gg, false, { safeExtract: true });
    syncGameUi(gg);
    renderCurrentTab();
  });
  container.querySelector('#lsDevSpaceLaunch')?.addEventListener('click', () => {
    applyDevStagePreset(getGame(), 'S11_space_armada_apex', { apex: false });
    renderCurrentTab();
  });
  container.querySelector('#lsDevApexLaunch')?.addEventListener('click', () => {
    applyDevStagePreset(getGame(), 'S11_space_armada_apex', { apex: true });
    renderCurrentTab();
  });
  container.querySelectorAll('button[data-space-doc]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = getGame();
      if (gg && SpaceMod.isSpaceBattleActive(gg)) {
        SpaceMod.setSpaceBattleDoctrine(gg, b.dataset.spaceDoc);
        syncGameUi(gg);
        renderCurrentTab();
      } else {
        gg?.toast?.('[DEV] 请先启动深空星舰战再切换流派', 'warn');
      }
    });
  });
  container.querySelector('#lsDevSpaceRefill')?.addEventListener('click', () => refillSpaceFlagship(getGame()));
  container.querySelector('#lsDevSpaceRole')?.addEventListener('click', () => {
    const gg = getGame();
    const res = gg ? SpaceMod.toggleCoopSpaceRole(gg) : { ok: false, reason: 'no_game' };
    if (!res?.ok) gg?.toast?.(`[DEV] 切换僚舰/副炮官未生效（${res?.reason || '需客机联机星战'}）`, 'warn');
    syncGameUi(gg);
    renderCurrentTab();
  });
  container.querySelector('#lsDevSpaceSmite')?.addEventListener('click', () => {
    const gg = getGame();
    if (gg && SpaceMod.smiteSpaceBattle(gg)) gg.toast?.('[DEV] 天威已秒杀深空泰坦！', 'good');
    syncGameUi(gg);
    renderCurrentTab();
  });
}

function renderTabSpawn(container) {
  const g = getGame();
  const iq = uiState.itemSearch.trim().toLowerCase();
  const itemEntries = Object.entries(ITEMS).filter(([id, def]) => {
    if (!iq) return true;
    return id.toLowerCase().includes(iq) || String(def?.name || '').toLowerCase().includes(iq);
  }).slice(0, 36);

  const eq = uiState.equipSearch.trim().toLowerCase();
  const allEquipList = [
    ...Object.entries(EQUIPMENT.weapons || {}).map(([id, d]) => ({ id, kind: 'weapon', name: d.name || id, tag: '神兵' })),
    ...Object.entries(ArsenalCatalog.ARSENAL_WEAPONS || {})
      .filter(([id]) => !EQUIPMENT.weapons?.[id])
      .map(([id, d]) => ({ id, kind: 'weapon', name: d.name || id, tag: '34神兵' })),
    ...Object.entries(EQUIPMENT.armors || {}).map(([id, d]) => ({ id, kind: 'armor', name: d.name || id, tag: '道袍' })),
    ...Object.entries(EQUIPMENT.relics || {}).map(([id, d]) => ({ id, kind: 'relic', name: d.name || id, tag: '法宝' })),
  ].filter((e) => !eq || e.id.toLowerCase().includes(eq) || e.name.toLowerCase().includes(eq)).slice(0, 32);

  const incidents = CoreRegistry.listIncidents();
  const buffs = CoreRegistry.listBuffs();
  const spawnOptions = getSpawnOptionsByCategory(uiState.spawnCategory);
  if (!spawnOptions.some((o) => o.id === uiState.spawnId) && spawnOptions[0]) {
    uiState.spawnId = spawnOptions[0].id;
  }
  const brushMode = g?._devBrush?.active ? g._devBrush.mode : 'off';

  container.innerHTML = `
    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 物品刷取与库存控制</span>
        <div class="ls-dev-row">
          <button class="ls-dev-btn jade sm" id="lsDevBulkRes">全物资+200</button>
          <button class="ls-dev-btn gold sm" id="lsDevBulkCoin">+9999币/+5000科</button>
          <button class="ls-dev-btn danger sm" id="lsDevClearInv">清空背包</button>
        </div>
      </div>
      <input class="ls-dev-input" id="lsDevItemSearch" placeholder="按名称或 ID 搜物品 (展示前36条)..." value="${escapeHtml(uiState.itemSearch)}" />
      <div class="ls-dev-list">
        ${itemEntries.map(([id, def]) => `
          <div class="ls-dev-item-row">
            <span><b>${escapeHtml(def.name || id)}</b> <span class="ls-dev-muted">(${escapeHtml(id)} · 现:${g?.inv?.[id] || 0})</span></span>
            <div class="ls-dev-row">
              <button class="ls-dev-btn sm" data-give-item="${escapeHtml(id)}" data-qty="1">+1</button>
              <button class="ls-dev-btn sm" data-give-item="${escapeHtml(id)}" data-qty="10">+10</button>
              <button class="ls-dev-btn jade sm" data-give-item="${escapeHtml(id)}" data-qty="100">+100</button>
            </div>
          </div>
        `).join('')}
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 神兵法宝 (含34神兵) 与定向淬炼</span>
        <button class="ls-dev-btn gold sm" id="lsDevUnlockAllEquip">一键解锁全神兵</button>
      </div>
      <input class="ls-dev-input" id="lsDevEquipSearch" placeholder="搜索武器 / 道袍 / 法宝..." value="${escapeHtml(uiState.equipSearch)}" />
      <div class="ls-dev-list" style="max-height:110px;">
        ${allEquipList.map((e) => `
          <div class="ls-dev-item-row">
            <span>[${e.tag}] <b>${escapeHtml(e.name)}</b> <span class="ls-dev-muted">${escapeHtml(e.id)}</span></span>
            <button class="ls-dev-btn jade sm" data-equip-id="${escapeHtml(e.id)}" data-equip-kind="${e.kind}">解锁并装备</button>
          </div>
        `).join('')}
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevReforgeRarity" style="flex:1;">
          ${Object.entries(REFORGE_RARITIES || {}).map(([rid, r]) => `<option value="${rid}" ${uiState.reforgeRarity === rid ? 'selected' : ''}>${escapeHtml(r.name || rid)}</option>`).join('')}
        </select>
        <select class="ls-dev-select" id="lsDevReforgeAffix" style="flex:1;">
          <option value="">随机词条</option>
          ${Object.entries(EQUIP_AFFIXES || {}).map(([aid, a]) => `<option value="${aid}" ${uiState.reforgeAffix === aid ? 'selected' : ''}>${escapeHtml(a.name || aid)}</option>`).join('')}
        </select>
        <button class="ls-dev-btn gold sm" id="lsDevApplyReforge">淬炼当前神兵</button>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 画布神笔 (Canvas God Brush)</span>
        <span class="ls-dev-muted">当前: ${escapeHtml(brushMode)}</span>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevBrushBldg" style="flex:1;">
          ${Object.entries(BUILDINGS).map(([bid, bd]) => `<option value="${bid}" ${uiState.brushBuildingId === bid ? 'selected' : ''}>${escapeHtml(bd.name || bid)} (${bid})</option>`).join('')}
        </select>
        <select class="ls-dev-select" id="lsDevBrushDir" style="width:66px;">
          ${[0, 1, 2, 3].map((d) => `<option value="${d}" ${uiState.brushDir === d ? 'selected' : ''}>向${d}</option>`).join('')}
        </select>
        <button class="ls-dev-btn sm ${brushMode === 'building' ? 'active-on' : 'jade'}" id="lsDevBrushBldgOn">建筑刷</button>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevBrushTerrain" style="flex:1;">
          ${Array.from(WorldMod.VALID_TERRAINS || ['grass', 'water', 'rich_loam', 'stone', 'snow', 'lava']).map((tr) => `<option value="${tr}" ${uiState.brushTerrain === tr ? 'selected' : ''}>地形:${tr}</option>`).join('')}
        </select>
        <button class="ls-dev-btn sm ${brushMode === 'terrain' ? 'active-on' : ''}" id="lsDevBrushTerrainOn">地形刷</button>
        <select class="ls-dev-select" id="lsDevBrushRock" style="flex:1;">
          <option value="clear_rock" ${uiState.brushRock === 'clear_rock' ? 'selected' : ''}>清除山岩</option>
          ${Array.from(WorldMod.VALID_ROCK_TYPES || ['granite', 'iron_seam', 'copper_seam', 'crystal_seam']).map((rk) => `<option value="${rk}" ${uiState.brushRock === rk ? 'selected' : ''}>岩脉:${rk}</option>`).join('')}
        </select>
        <button class="ls-dev-btn sm ${brushMode === 'rock' ? 'active-on' : ''}" id="lsDevBrushRockOn">岩脉刷</button>
      </div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn sm ${brushMode === 'demolish' ? 'active-on' : 'danger'}" id="lsDevBrushDemolish">拆除橡皮擦</button>
        <button class="ls-dev-btn sm" id="lsDevBrushOff">关闭画布神笔</button>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 实体召唤器与清场</span>
        <button class="ls-dev-btn danger sm" id="lsDevSmiteEnemies">天威清场</button>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevSpawnCat" style="width:118px;">
          <option value="enemy" ${uiState.spawnCategory === 'enemy' ? 'selected' : ''}>常规敌怪</option>
          <option value="boss" ${uiState.spawnCategory === 'boss' ? 'selected' : ''}>Boss 首领</option>
          <option value="titan" ${uiState.spawnCategory === 'titan' ? 'selected' : ''}>九州巨兽</option>
          <option value="beast" ${uiState.spawnCategory === 'beast' ? 'selected' : ''}>驯化灵兽</option>
          <option value="disciple" ${uiState.spawnCategory === 'disciple' ? 'selected' : ''}>异裔门人</option>
        </select>
        <select class="ls-dev-select" id="lsDevSpawnId" style="flex:1;">
          ${spawnOptions.map((o) => `<option value="${escapeHtml(o.id)}" ${uiState.spawnId === o.id ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
        </select>
        <select class="ls-dev-select" id="lsDevSpawnCnt" style="width:58px;">
          ${[1, 3, 5].map((n) => `<option value="${n}" ${uiState.spawnCount === n ? 'selected' : ''}>×${n}</option>`).join('')}
        </select>
        <button class="ls-dev-btn gold sm" id="lsDevDoSpawn">召唤</button>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title"><span>◆ 奇遇 · Buff · 袭扰 · 天气与时辰</span></div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevIncSel" style="flex:1;">
          <option value="">随机天道奇遇</option>
          ${incidents.map((inc) => `<option value="${escapeHtml(inc.id)}" ${uiState.selectedIncidentId === inc.id ? 'selected' : ''}>${escapeHtml(inc.name)} (${inc.id})</option>`).join('')}
        </select>
        <button class="ls-dev-btn sm" id="lsDevFireIncident">触发奇遇</button>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevBuffSel" style="flex:1;">
          ${buffs.map((bf) => `<option value="${escapeHtml(bf.id)}" ${uiState.selectedBuffId === bf.id ? 'selected' : ''}>${escapeHtml(bf.name)} (${bf.id})</option>`).join('') || '<option value="">无已注册 Buff</option>'}
        </select>
        <button class="ls-dev-btn jade sm" id="lsDevApplyBuff">施加Buff</button>
        <button class="ls-dev-btn sm" id="lsDevClearBuffs">清空Buff</button>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevRaidSel" style="flex:1;">
          ${(RaidDirectorMod.RAID_TACTIC_IDS || ['pass_assault']).map((rid) => `<option value="${rid}" ${uiState.selectedRaidTactic === rid ? 'selected' : ''}>袭扰战术:${rid}</option>`).join('')}
        </select>
        <button class="ls-dev-btn danger sm" id="lsDevTriggerRaid">触发袭扰</button>
        <button class="ls-dev-btn danger sm" id="lsDevTriggerBloodMoon">血月尸潮</button>
      </div>
      <div class="ls-dev-row">
        ${(WEATHERS || []).map((w) => `<button class="ls-dev-btn sm ${g?.weather?.id === w.id ? 'active-on' : ''}" data-set-weather="${w.id}">${escapeHtml(w.name)}</button>`).join('')}
      </div>
      <div class="ls-dev-grid cols-4">
        <button class="ls-dev-btn sm" data-set-hour="8">清晨 08:00</button>
        <button class="ls-dev-btn sm" data-set-hour="12">正午 12:00</button>
        <button class="ls-dev-btn sm" data-set-hour="18">黄昏 18:00</button>
        <button class="ls-dev-btn sm" data-set-hour="22">深夜 22:00</button>
      </div>
    </div>
  `;

  container.querySelector('#lsDevItemSearch')?.addEventListener('input', (e) => {
    uiState.itemSearch = e.target.value;
    renderCurrentTab();
    const inp = panelEl?.querySelector('#lsDevItemSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  container.querySelector('#lsDevBulkRes')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    for (const [id, def] of Object.entries(ITEMS)) {
      if (def.cat === 'currency') continue;
      gg.addItem?.(id, 200);
    }
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.('[DEV] 已注入全部物资各 +200', 'good');
    renderCurrentTab();
  });
  container.querySelector('#lsDevBulkCoin')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg.addItem?.('credits', 9999);
    gg.addItem?.('science', 5000);
    if (gg.player) gg.player.daoPoints = (gg.player.daoPoints || 0) + 10;
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.('[DEV] 已注入 +9999灵币 / +5000科研 / +10道果点', 'good');
  });
  container.querySelector('#lsDevClearInv')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg.inv = { credits: 0, science: 0 };
    syncGameUi(gg);
    gg.toast?.('[DEV] 已清空当前背包库存', 'warn');
    renderCurrentTab();
  });
  container.querySelectorAll('button[data-give-item]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      gg.addItem?.(b.dataset.giveItem, Number(b.dataset.qty) || 1);
      syncGameUi(gg);
      renderCurrentTab();
    });
  });

  container.querySelector('#lsDevEquipSearch')?.addEventListener('input', (e) => {
    uiState.equipSearch = e.target.value;
    renderCurrentTab();
    const inp = panelEl?.querySelector('#lsDevEquipSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  container.querySelector('#lsDevUnlockAllEquip')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    const cnt = unlockAllWeaponsAndArsenal(gg);
    syncGameUi(gg);
    gg.toast?.(`[DEV] 已解锁全套神兵法宝（共 ${cnt} 件）`, 'good');
  });
  container.querySelectorAll('button[data-equip-id]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      const eid = b.dataset.equipId;
      const kind = b.dataset.equipKind;
      gg.ownedEquip = Array.from(new Set([...(gg.ownedEquip || []), eid]));
      if (kind === 'weapon') {
        if (Array.isArray(gg.ownedWeapons) && !gg.ownedWeapons.includes(eid)) gg.ownedWeapons.push(eid);
        if (typeof gg.selectAndEquipWeapon === 'function' && EQUIPMENT.weapons?.[eid]) gg.selectAndEquipWeapon(eid);
        else gg.player.weapon = eid;
      } else if (kind === 'armor') {
        gg.player.armor = eid;
      } else if (kind === 'relic') {
        gg.player.relic = eid;
      }
      syncCoopAfterDevMutation(gg);
      syncGameUi(gg);
      gg.toast?.(`[DEV] 已装备 ${eid}`, 'good');
    });
  });
  container.querySelector('#lsDevReforgeRarity')?.addEventListener('change', (e) => { uiState.reforgeRarity = e.target.value; });
  container.querySelector('#lsDevReforgeAffix')?.addEventListener('change', (e) => { uiState.reforgeAffix = e.target.value; });
  container.querySelector('#lsDevApplyReforge')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    const wid = gg.player?.weapon || 'wood_sword';
    gg.ownedEquip = Array.from(new Set([...(gg.ownedEquip || []), wid]));
    ensureItemStock(gg, { iron: 20, credits: 300, void_pearl: 2 });
    const res = rollEquipmentAffix(gg, wid, uiState.reforgeRarity);
    if (uiState.reforgeAffix && EQUIP_AFFIXES[uiState.reforgeAffix]) {
      gg.equipAffixes = gg.equipAffixes || {};
      gg.equipAffixes[wid] = { ...(gg.equipAffixes[wid] || {}), rarity: uiState.reforgeRarity, affixId: uiState.reforgeAffix };
    }
    syncGameUi(gg);
    gg.toast?.(`[DEV] 已淬炼 ${wid}（${res?.ok ? '完成' : '已强制赋词条'}）`, 'good');
  });

  container.querySelector('#lsDevBrushBldg')?.addEventListener('change', (e) => { uiState.brushBuildingId = e.target.value; });
  container.querySelector('#lsDevBrushDir')?.addEventListener('change', (e) => { uiState.brushDir = Number(e.target.value) || 0; });
  container.querySelector('#lsDevBrushTerrain')?.addEventListener('change', (e) => { uiState.brushTerrain = e.target.value; });
  container.querySelector('#lsDevBrushRock')?.addEventListener('change', (e) => { uiState.brushRock = e.target.value; });
  container.querySelector('#lsDevBrushBldgOn')?.addEventListener('click', () => { activateDevBrush(getGame(), 'building'); renderCurrentTab(); });
  container.querySelector('#lsDevBrushTerrainOn')?.addEventListener('click', () => { activateDevBrush(getGame(), 'terrain'); renderCurrentTab(); });
  container.querySelector('#lsDevBrushRockOn')?.addEventListener('click', () => { activateDevBrush(getGame(), 'rock'); renderCurrentTab(); });
  container.querySelector('#lsDevBrushDemolish')?.addEventListener('click', () => { activateDevBrush(getGame(), 'demolish'); renderCurrentTab(); });
  container.querySelector('#lsDevBrushOff')?.addEventListener('click', () => { activateDevBrush(getGame(), 'off'); renderCurrentTab(); });

  container.querySelector('#lsDevSpawnCat')?.addEventListener('change', (e) => {
    uiState.spawnCategory = e.target.value;
    renderCurrentTab();
  });
  container.querySelector('#lsDevSpawnId')?.addEventListener('change', (e) => { uiState.spawnId = e.target.value; });
  container.querySelector('#lsDevSpawnCnt')?.addEventListener('change', (e) => { uiState.spawnCount = Number(e.target.value) || 1; });
  container.querySelector('#lsDevDoSpawn')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    const count = Math.max(1, Math.min(10, uiState.spawnCount || 1));
    const px = gg.player?.x || 1424;
    const py = gg.player?.y || 1424;
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2;
      const sx = px + Math.cos(ang) * 140;
      const sy = py + Math.sin(ang) * 140;
      if (uiState.spawnCategory === 'beast') {
        const b = EntitiesMod.createBeast(uiState.spawnId, sx, sy, true);
        if (b) gg.beasts.push(b);
      } else if (uiState.spawnCategory === 'disciple') {
        const lIdx = Math.max(0, Math.min(CharAppearance.LINEAGES.length - 1, Number(uiState.spawnId) || 0));
        const d = EntitiesMod.createDisciple(sx, sy, 'worker');
        CharAppearance.ensureEntityAppearance(d);
        CharAppearance.setEntityAppearanceField(d, 'lineageIdx', lIdx);
        ColonySim.ensureDiscipleProfile(d, Date.now() & 255);
        ColonySim.ensureColonistBackstoryFields(d, (Date.now() + i * 97) >>> 0);
        gg.disciples.push(d);
      } else {
        const en = EntitiesMod.createEnemy(uiState.spawnId, sx, sy, 1.0);
        if (en) {
          en.aggro = true;
          EnemyAIMod.assignEnemyArchetype?.(en);
          gg.getCurrentEnemies?.().push(en);
        }
      }
    }
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.(`[DEV] 已召唤 ${uiState.spawnId} ×${count}`, 'good');
  });
  container.querySelector('#lsDevSmiteEnemies')?.addEventListener('click', () => {
    const gg = getGame();
    if (!gg) return;
    if (SpaceMod.isSpaceBattleActive?.(gg)) {
      SpaceMod.smiteSpaceBattle(gg);
    } else if (RealmMod.isSecretRealmActive?.(gg)) {
      RealmMod.smiteSecretRealmRoom(gg);
    } else {
      const enemies = gg.getCurrentEnemies?.() || [];
      let killed = 0;
      for (const en of enemies) {
        if (en && en.hp > 0) {
          if (typeof EntitiesMod.damageEnemy === 'function') EntitiesMod.damageEnemy(gg, en, en.hp + 9999, '#e2bc6b');
          else en.hp = 0;
          killed++;
        }
      }
      gg.toast?.(`[DEV] 天威清场，清除 ${killed} 名敌寇`, 'good');
    }
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
  });

  container.querySelector('#lsDevIncSel')?.addEventListener('change', (e) => { uiState.selectedIncidentId = e.target.value; });
  container.querySelector('#lsDevFireIncident')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    if (uiState.selectedIncidentId) {
      const res = CoreRegistry.executeRegisteredIncident(gg, uiState.selectedIncidentId);
      gg.toast?.(res?.text || `[DEV] 奇遇执行: ${uiState.selectedIncidentId}`, res?.ok ? 'good' : 'warn');
    } else {
      StrategyMod.triggerStorytellerEvent?.(gg);
    }
    syncGameUi(gg);
  });
  container.querySelector('#lsDevBuffSel')?.addEventListener('change', (e) => { uiState.selectedBuffId = e.target.value; });
  container.querySelector('#lsDevApplyBuff')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg || !gg.player) return;
    const bid = uiState.selectedBuffId || buffs[0]?.id;
    if (!bid) return;
    const res = CoreRegistry.applyEntityBuff(gg, gg.player, bid, { duration: 45 });
    gg.toast?.(`[DEV] 施加 Buff ${bid}: ${res.ok ? '成功' : res.reason}`, res.ok ? 'good' : 'warn');
    syncGameUi(gg);
  });
  container.querySelector('#lsDevClearBuffs')?.addEventListener('click', () => {
    const gg = getGame();
    if (gg?.player) gg.player.activeBuffs = [];
    syncGameUi(gg);
    gg?.toast?.('[DEV] 已清除掌门全部 Buff', 'info');
  });
  container.querySelector('#lsDevRaidSel')?.addEventListener('change', (e) => { uiState.selectedRaidTactic = e.target.value; });
  container.querySelector('#lsDevTriggerRaid')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    RaidDirectorMod.ensureRaidDirectorState?.(gg);
    RaidDirectorMod.triggerRaid?.(gg, { tactic: uiState.selectedRaidTactic, force: true });
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.(`[DEV] 已触发袭扰：${uiState.selectedRaidTactic}`, 'warn');
  });
  container.querySelector('#lsDevTriggerBloodMoon')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg.activeLayer = 'surface';
    gg.timeOfDay = 21.0;
    gg.isBloodMoon = true;
    gg.weather = WEATHERS.find((w) => w.id === 'blood') || gg.weather;
    if (typeof StrategyMod.startBloodMoonWaves === 'function') StrategyMod.startBloodMoonWaves(gg);
    else StrategyMod.spawnBloodMoonHorde?.(gg);
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.('[DEV] 已拉响血月尸潮预警！', 'warn');
  });
  container.querySelectorAll('button[data-set-weather]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      const w = WEATHERS.find((x) => x.id === b.dataset.setWeather);
      if (w) gg.weather = { ...w };
      gg.isBloodMoon = w?.id === 'blood';
      syncCoopAfterDevMutation(gg);
      syncGameUi(gg);
      renderCurrentTab();
    });
  });
  container.querySelectorAll('button[data-set-hour]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      const hr = Number(b.dataset.setHour);
      gg.timeOfDay = hr;
      if (hr >= 6 && hr < 18) gg.isBloodMoon = false;
      syncCoopAfterDevMutation(gg);
      syncGameUi(gg);
    });
  });
}

function getSpawnOptionsByCategory(cat) {
  if (cat === 'boss') {
    return Object.entries(ENEMY_TYPES)
      .filter(([id]) => id.startsWith('boss_') || id === 'forgotten_beast')
      .map(([id, d]) => ({ id, label: `${d.name || id} (${id})` }));
  }
  if (cat === 'titan') {
    return (LivingWorld.COLOSSAL_TITAN_DEFS || []).map((t) => ({ id: t.id, label: `${t.name} (${t.id})` }));
  }
  if (cat === 'beast') {
    return Object.entries(BEAST_SPECIES).map(([id, d]) => ({ id, label: `${d.name || id} (${id})` }));
  }
  if (cat === 'disciple') {
    return CharAppearance.LINEAGES.map((l, idx) => ({ id: String(idx), label: `${l.name} (${l.id})` }));
  }
  return Object.entries(ENEMY_TYPES)
    .filter(([id]) => !id.startsWith('boss_') && !id.startsWith('titan_'))
    .map(([id, d]) => ({ id, label: `${d.name || id} (${id})` }));
}

function renderTabCoop(container) {
  const g = getGame();
  const snap = getDevWorkbenchSnapshot(g);
  const bots = g ? DevBotPeer.listDevBots(g) : [];
  const mig = uiState.lastMigrationResult;

  container.innerHTML = `
    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 联机与权威同步实时遥测</span>
        <button class="ls-dev-btn sm" id="lsDevCoopRefresh">刷新</button>
      </div>
      <div id="lsDevCoopLiveBox" class="ls-dev-telemetry" style="border:1px solid rgba(107,84,46,0.35);border-radius:2px;">
        ${renderCoopTelemetryHtml(snap)}
      </div>
      <div class="ls-dev-grid cols-4">
        <button class="ls-dev-btn gold sm" id="lsDevCoopCreate">一键建房</button>
        <button class="ls-dev-btn jade sm" id="lsDevCoopCopyInv">复制邀请链</button>
        <button class="ls-dev-btn sm" id="lsDevCoopForceSnap">强推全快照</button>
        <button class="ls-dev-btn sm" id="lsDevCoopSeedTreas">注共享金库</button>
      </div>
      <div class="ls-dev-row">
        <input class="ls-dev-input" id="lsDevCoopJoinInput" style="flex:1;" placeholder="输入房码加入房间..." value="${escapeHtml(uiState.coopJoinCode)}" />
        <button class="ls-dev-btn sm" id="lsDevCoopJoinBtn">加入房间</button>
        <button class="ls-dev-btn danger sm" id="lsDevCoopLeaveBtn">断开房间</button>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 联机仿真仙友压测控制台 (Bot Peer · ${bots.length}/${DevBotPeer.MAX_DEV_BOTS})</span>
      </div>
      <div class="ls-dev-grid cols-3">
        <button class="ls-dev-btn gold sm" id="lsDevBotAdd1">+1 模拟仙友</button>
        <button class="ls-dev-btn jade sm" id="lsDevBotAdd3">+3 满编压测</button>
        <button class="ls-dev-btn danger sm" id="lsDevBotClearAll">移除全部</button>
      </div>
      <div class="ls-dev-muted">批量行为模式切换 (作用于全部活跃仙友)：</div>
      <div class="ls-dev-grid cols-3">
        ${DevBotPeer.DEV_BOT_MODES.map((m) => `<button class="ls-dev-btn sm" data-bot-mode="${m}">${escapeHtml(BOT_MODE_LABELS[m] || m)}</button>`).join('')}
      </div>
      <div class="ls-dev-row">
        <span class="ls-dev-muted">四向朝向核验:</span>
        ${['south', 'east', 'north', 'west'].map((d) => `<button class="ls-dev-btn sm" data-bot-dir="${d}">${DIR_LABELS[d]} (${d})</button>`).join('')}
      </div>
      <div class="ls-dev-row">
        <span class="ls-dev-muted">单次指令:</span>
        <button class="ls-dev-btn sm" data-bot-oneshot="chat">气泡喊话</button>
        <button class="ls-dev-btn sm" data-bot-oneshot="attack">出剑切磋</button>
        <button class="ls-dev-btn sm" data-bot-oneshot="downed">倒地求救</button>
        <button class="ls-dev-btn sm" data-bot-oneshot="revive_ack">救援确认</button>
        <button class="ls-dev-btn sm" data-bot-oneshot="reroll_appearance">换装同步</button>
      </div>
      <div class="ls-dev-list" style="max-height:110px;">
        ${bots.map((b) => `
          <div class="ls-dev-item-row">
            <span><b>${escapeHtml(b.nickname)}</b> [${escapeHtml(b.lineageName)}] · ${escapeHtml(BOT_MODE_LABELS[b.mode] || b.mode)} · ${DIR_LABELS[b.facingDir] || b.facingDir} · ${b.transport}</span>
            <button class="ls-dev-btn danger sm" data-bot-remove="${escapeHtml(b.botId)}">移除</button>
          </div>
        `).join('') || '<div class="ls-dev-muted">当前无活跃模拟仙友，点击上方 [+1 模拟仙友] 即可自动开房或本地注入</div>'}
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title"><span>◆ 房主掉线权威迁移自动演练</span></div>
      <button class="ls-dev-btn danger" id="lsDevRunMigration">一键演练房主掉线迁移 (simulateHostDisconnectMigration)</button>
      ${mig ? `
        <div class="ls-dev-telemetry" style="border:1px solid rgba(107,84,46,0.35);">
          结果: <b>${mig.ok ? 'PASS' : 'FAIL'}</b> · 房码: <b>${escapeHtml(mig.roomCode || '-')}</b> · 晋升房主: <b>${mig.promoted ? 'YES' : 'NO'}</b> · 存档隔离保持: <b>${mig.coopSaveIsolated ? 'YES' : 'NO'}</b> · 金库同步: <b>${mig.treasurySynced ? 'YES' : 'NO'}</b> ${mig.simulated ? '(本地仿真)' : '(实网WS)'}
        </div>
      ` : '<div class="ls-dev-muted">将创建临时 Bot 房主、本机客机入房接收金库快照、断开 Bot 房主并验证本机平滑晋升且单人存档隔离不破。</div>'}
    </div>
  `;

  container.querySelector('#lsDevCoopRefresh')?.addEventListener('click', () => renderCurrentTab());
  container.querySelector('#lsDevCoopCreate')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    Multiplayer.createRoom(gg, gg.player?.name || '太初掌门');
    setTimeout(() => renderCurrentTab(), 300);
  });
  container.querySelector('#lsDevCoopCopyInv')?.addEventListener('click', async () => {
    const gg = getGame();
    const code = gg?.multiplayer?.roomCode;
    if (!code) { gg?.toast?.('[DEV] 尚未连接联机房间', 'warn'); return; }
    const url = Multiplayer.getInviteUrl(code, { wsBase: gg.multiplayer._wsBase });
    try { await navigator.clipboard?.writeText?.(url); } catch (_) {}
    gg?.toast?.(`[DEV] 邀请链接已复制: ${url}`, 'good');
  });
  container.querySelector('#lsDevCoopForceSnap')?.addEventListener('click', () => {
    const gg = getGame();
    const ok = syncCoopAfterDevMutation(gg);
    gg?.toast?.(ok ? '[DEV] 已强制广播房主全量快照 + 脏同步通道 + 敌怪状态' : '[DEV] 当前并非联机房主，未广播', ok ? 'good' : 'warn');
    renderCurrentTab();
  });
  container.querySelector('#lsDevCoopSeedTreas')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    const tr = NetAuthority.ensureCoopTreasury(gg);
    tr.items.spirit_stone = (tr.items.spirit_stone || 0) + 120;
    tr.items.iron = (tr.items.iron || 0) + 80;
    tr.items.alloy_plate = (tr.items.alloy_plate || 0) + 20;
    tr.rev = (tr.rev || 0) + 1;
    NetAuthority.markSyncChannelDirty(gg, 'coop_treasury');
    syncCoopAfterDevMutation(gg);
    gg.toast?.('[DEV] 已向共享金库注入测试灵石/精铁/合金并同步通道', 'good');
    renderCurrentTab();
  });
  container.querySelector('#lsDevCoopJoinInput')?.addEventListener('input', (e) => { uiState.coopJoinCode = e.target.value; });
  container.querySelector('#lsDevCoopJoinBtn')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg || !uiState.coopJoinCode.trim()) return;
    Multiplayer.joinRoom(gg, uiState.coopJoinCode.trim(), gg.player?.name || '太初掌门');
    setTimeout(() => renderCurrentTab(), 300);
  });
  container.querySelector('#lsDevCoopLeaveBtn')?.addEventListener('click', () => {
    const gg = getGame();
    if (gg) Multiplayer.leaveRoom(gg);
    renderCurrentTab();
  });

  container.querySelector('#lsDevBotAdd1')?.addEventListener('click', async () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    const res = await DevBotPeer.spawnDevBotPeer(gg);
    gg.toast?.(res.ok ? `[DEV] 已接入模拟仙友【${res.nickname}】(${res.transport})` : `[DEV] 接入失败: ${res.reason}`, res.ok ? 'good' : 'warn');
    renderCurrentTab();
  });
  container.querySelector('#lsDevBotAdd3')?.addEventListener('click', async () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    let added = 0;
    for (let i = 0; i < 3; i++) {
      const res = await DevBotPeer.spawnDevBotPeer(gg);
      if (res.ok) added++;
    }
    gg.toast?.(`[DEV] 满编压测：已新增 ${added} 名异裔模拟仙友`, added > 0 ? 'good' : 'warn');
    renderCurrentTab();
  });
  container.querySelector('#lsDevBotClearAll')?.addEventListener('click', () => {
    const gg = getGame();
    if (!gg) return;
    const n = DevBotPeer.removeAllDevBots(gg);
    gg.toast?.(`[DEV] 已移除全部模拟仙友 (${n})`, 'info');
    renderCurrentTab();
  });
  container.querySelectorAll('button[data-bot-mode]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = getGame();
      if (!gg) return;
      const res = DevBotPeer.setDevBotBehavior(gg, b.dataset.botMode, { all: true });
      gg.toast?.(res.ok ? `[DEV] 已切换全部仙友模式 -> ${BOT_MODE_LABELS[b.dataset.botMode] || b.dataset.botMode}` : `[DEV] 切换失败: ${res.reason}`, res.ok ? 'good' : 'warn');
      renderCurrentTab();
    });
  });
  container.querySelectorAll('button[data-bot-dir]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = getGame();
      if (!gg) return;
      DevBotPeer.setDevBotFacing(gg, b.dataset.botDir, { all: true });
      renderCurrentTab();
    });
  });
  container.querySelectorAll('button[data-bot-oneshot]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = getGame();
      if (!gg) return;
      const res = DevBotPeer.triggerDevBotOneShot(gg, b.dataset.botOneshot, { all: true });
      gg.toast?.(res.ok ? `[DEV] 已触发模拟仙友指令: ${b.dataset.botOneshot}` : `[DEV] 指令失败: ${res.reason}`, res.ok ? 'good' : 'warn');
      renderCurrentTab();
    });
  });
  container.querySelectorAll('button[data-bot-remove]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = getGame();
      if (gg) DevBotPeer.removeDevBotPeer(gg, b.dataset.botRemove);
      renderCurrentTab();
    });
  });
  container.querySelector('#lsDevRunMigration')?.addEventListener('click', async () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg.toast?.('[DEV] 正在演练房主掉线权威迁移...', 'info');
    const res = await DevBotPeer.simulateHostDisconnectMigration(gg);
    uiState.lastMigrationResult = res;
    gg.toast?.(res.ok ? `[DEV] 房主迁移演练 PASS（房码 ${res.roomCode}）` : `[DEV] 房主迁移演练未通过: ${res.reason || 'check_details'}`, res.ok ? 'good' : 'warn');
    renderCurrentTab();
  });
}

function renderTabVisual(container) {
  const g = getGame();
  const target = getAppearanceTargetEntity(g) || previewRigEntity || (previewRigEntity = { name: '预览修士', weapon: 'flying_sword', facingDir: 'south' });
  const ap = CharAppearance.ensureEntityAppearance(target);
  const disciples = (g?.disciples || []).filter((d) => d && d.hp > 0);
  const overlays = CoreRegistry.listDevOverlays();

  container.innerHTML = `
    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 实时捏脸与千人千面联机同步</span>
        <div class="ls-dev-row">
          <button class="ls-dev-btn gold sm" id="lsDevApReroll">随机换装</button>
          <button class="ls-dev-btn jade sm" id="lsDevApSync">同步联机</button>
        </div>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevApTarget" style="flex:1;">
          <option value="player" ${uiState.appearanceTarget === 'player' ? 'selected' : ''}>掌门主角 (${escapeHtml(g?.player?.name || '未进游戏')})</option>
          ${disciples.map((d) => `<option value="${escapeHtml(d.id)}" ${String(uiState.appearanceTarget) === String(d.id) ? 'selected' : ''}>门人: ${escapeHtml(d.name || d.id)}</option>`).join('')}
        </select>
        <div class="ls-dev-row">
          ${CharAppearance.CHAR_DIRS.map((d) => `<button class="ls-dev-btn sm ${uiState.previewDir === d ? 'active-on' : ''}" data-prev-dir="${d}">${DIR_LABELS[d]}</button>`).join('')}
        </div>
      </div>

      <div class="ls-dev-preview-wrap">
        <canvas id="lsDevPortraitCanvas" class="ls-dev-preview-canvas" width="128" height="128" style="width:104px;height:104px;"></canvas>
        <canvas id="lsDevChibiCanvas" class="ls-dev-preview-canvas" width="64" height="80" style="width:80px;height:100px;"></canvas>
        <div style="flex:1;display:flex;flex-direction:column;gap:4px;">
          <div class="ls-dev-muted">${escapeHtml(CharAppearance.describeCharacterAppearance(target) || '')}</div>
          <div class="ls-dev-row">
            ${CharAppearance.CHAR_DIRS.map((d) => `
              <div style="display:flex;flex-direction:column;align-items:center;gap:2px;">
                <canvas class="ls-dev-preview-canvas" data-mini-dir="${d}" width="32" height="40" style="width:32px;height:40px;"></canvas>
                <span class="ls-dev-muted" style="font-size:9.5px;">${DIR_LABELS[d]}</span>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="ls-dev-grid">
        <label class="ls-dev-muted">灵裔谱系
          <select class="ls-dev-select" style="width:100%;margin-top:2px;" data-ap-field="lineageIdx">
            ${CharAppearance.LINEAGES.map((l, i) => `<option value="${i}" ${ap.lineageIdx === i ? 'selected' : ''}>${i}: ${escapeHtml(l.name)}</option>`).join('')}
          </select>
        </label>
        <label class="ls-dev-muted">性别体态
          <select class="ls-dev-select" style="width:100%;margin-top:2px;" data-ap-field="gender">
            <option value="M" ${ap.gender === 'M' ? 'selected' : ''}>男修 (M)</option>
            <option value="F" ${ap.gender === 'F' ? 'selected' : ''}>女修 (F)</option>
          </select>
        </label>
        <label class="ls-dev-muted">身形骨架
          <select class="ls-dev-select" style="width:100%;margin-top:2px;" data-ap-field="bodyIdx">
            ${CharAppearance.BODY_TYPES.map((b, i) => `<option value="${i}" ${ap.bodyIdx === i ? 'selected' : ''}>${escapeHtml(b.name || b.id)}</option>`).join('')}
          </select>
        </label>
        <label class="ls-dev-muted">发型 (${CharAppearance.HAIR_STYLES.length}款)
          <select class="ls-dev-select" style="width:100%;margin-top:2px;" data-ap-field="hairIdx">
            ${CharAppearance.HAIR_STYLES.map((h, i) => `<option value="${i}" ${ap.hairIdx === i ? 'selected' : ''}>${i}: ${escapeHtml(h.name || h.id)}</option>`).join('')}
          </select>
        </label>
        <label class="ls-dev-muted">发色
          <select class="ls-dev-select" style="width:100%;margin-top:2px;" data-ap-field="hairColIdx">
            ${CharAppearance.HAIR_COLORS.map((c, i) => `<option value="${i}" ${ap.hairColIdx === i ? 'selected' : ''}>${i}: ${escapeHtml(c.name || c.id)}</option>`).join('')}
          </select>
        </label>
        <label class="ls-dev-muted">服饰 (${CharAppearance.OUTFIT_STYLES.length}款)
          <select class="ls-dev-select" style="width:100%;margin-top:2px;" data-ap-field="outfitIdx">
            ${CharAppearance.OUTFIT_STYLES.map((o, i) => `<option value="${i}" ${ap.outfitIdx === i ? 'selected' : ''}>${i}: ${escapeHtml(o.name || o.id)}</option>`).join('')}
          </select>
        </label>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ CombatAnim 打击/受击四向演武</span>
        <button class="ls-dev-btn sm ${uiState.slowMoLoop ? 'active-on' : ''}" id="lsDevSlowMoToggle">慢放循环演示</button>
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevStrikeSel" style="flex:1;">
          ${Object.keys(CombatAnim.STRIKE_PROFILES).map((k) => `<option value="${k}" ${uiState.strikeProfileId === k ? 'selected' : ''}>挥击:${k}</option>`).join('')}
        </select>
        ${CharAppearance.CHAR_DIRS.map((d) => `<button class="ls-dev-btn gold sm" data-trig-strike="${d}">打·${DIR_LABELS[d]}</button>`).join('')}
      </div>
      <div class="ls-dev-row">
        <select class="ls-dev-select" id="lsDevHurtSel" style="flex:1;">
          ${Object.keys(CombatAnim.HURT_PROFILES).map((k) => `<option value="${k}" ${uiState.hurtProfileId === k ? 'selected' : ''}>受击:${k}</option>`).join('')}
        </select>
        ${CharAppearance.CHAR_DIRS.map((d) => `<button class="ls-dev-btn danger sm" data-trig-hurt="${d}">伤·${DIR_LABELS[d]}</button>`).join('')}
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 画布诊断覆层开关 (${overlays.length} 项)</span>
        <button class="ls-dev-btn sm" id="lsDevOverlaysAllOff">全部关闭</button>
      </div>
      ${overlays.map((ov) => {
        const checked = Boolean(g?._devOverlays?.[ov.id]);
        return `
          <label class="ls-dev-overlay-item">
            <input type="checkbox" data-overlay-id="${escapeHtml(ov.id)}" ${checked ? 'checked' : ''} />
            <div>
              <div><b>${escapeHtml(ov.label)}</b> <span class="ls-dev-muted">(${escapeHtml(ov.id)})</span></div>
              <div class="ls-dev-muted">${escapeHtml(ov.desc || '')}</div>
            </div>
          </label>
        `;
      }).join('')}
    </div>
  `;

  const pushAppearanceSync = () => {
    const gg = getGame();
    if (gg?.multiplayer) {
      gg.multiplayer._lastApSig = '';
      gg.multiplayer._lastSentSig = '';
    }
    syncCoopAfterDevMutation(gg);
    drawVisualPreviewFrame(0.016);
  };

  container.querySelector('#lsDevApTarget')?.addEventListener('change', (e) => {
    uiState.appearanceTarget = e.target.value;
    renderCurrentTab();
  });
  container.querySelectorAll('button[data-prev-dir]').forEach((b) => {
    b.addEventListener('click', () => {
      uiState.previewDir = b.dataset.prevDir;
      const t = getAppearanceTargetEntity(getGame());
      if (t) t.facingDir = uiState.previewDir;
      renderCurrentTab();
    });
  });
  container.querySelectorAll('select[data-ap-field]').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      const t = getAppearanceTargetEntity(getGame()) || previewRigEntity;
      if (!t) return;
      const field = sel.dataset.apField;
      const val = field === 'gender' ? e.target.value : Number(e.target.value);
      CharAppearance.setEntityAppearanceField(t, field, val);
      pushAppearanceSync();
      renderCurrentTab();
    });
  });
  container.querySelector('#lsDevApReroll')?.addEventListener('click', () => {
    const t = getAppearanceTargetEntity(getGame()) || previewRigEntity;
    if (!t) return;
    CharAppearance.rerollEntityAppearance(t, Date.now());
    pushAppearanceSync();
    renderCurrentTab();
  });
  container.querySelector('#lsDevApSync')?.addEventListener('click', () => {
    pushAppearanceSync();
    getGame()?.toast?.('[DEV] 外观已触发实时同步', 'good');
  });

  container.querySelector('#lsDevStrikeSel')?.addEventListener('change', (e) => { uiState.strikeProfileId = e.target.value; });
  container.querySelector('#lsDevHurtSel')?.addEventListener('change', (e) => { uiState.hurtProfileId = e.target.value; });
  container.querySelector('#lsDevSlowMoToggle')?.addEventListener('click', () => {
    uiState.slowMoLoop = !uiState.slowMoLoop;
    renderCurrentTab();
  });
  container.querySelectorAll('button[data-trig-strike]').forEach((b) => {
    b.addEventListener('click', () => {
      const dir = b.dataset.trigStrike;
      uiState.previewDir = dir;
      const t = getAppearanceTargetEntity(getGame()) || previewRigEntity;
      if (t) {
        CombatAnim.triggerStrike(t, {
          profileId: uiState.strikeProfileId,
          dir,
          angle: CombatAnim.cardinalDirToAngle(dir),
        });
      }
    });
  });
  container.querySelectorAll('button[data-trig-hurt]').forEach((b) => {
    b.addEventListener('click', () => {
      const dir = b.dataset.trigHurt;
      uiState.previewDir = dir;
      const t = getAppearanceTargetEntity(getGame()) || previewRigEntity;
      if (t) {
        CombatAnim.triggerHurt(t, {
          profileId: uiState.hurtProfileId,
          dir,
        });
      }
    });
  });

  container.querySelectorAll('input[data-overlay-id]').forEach((cb) => {
    cb.addEventListener('change', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (gg) setOverlayActive(gg, cb.dataset.overlayId, cb.checked);
    });
  });
  container.querySelector('#lsDevOverlaysAllOff')?.addEventListener('click', () => {
    const gg = getGame();
    if (gg) {
      for (const ov of CoreRegistry.listDevOverlays()) setOverlayActive(gg, ov.id, false);
    }
    renderCurrentTab();
  });

  drawVisualPreviewFrame(0.016);
  startVisualPreviewLoop();
}

function renderTabSystems(container) {
  const g = getGame();
  const achProg = g ? Achievements.getAchievementProgress(g) : { unlocked: 0, total: Achievements.ACHIEVEMENTS.length };
  const unlockedSet = new Set(g?.stats?.ach?.unlocked || []);
  const aq = uiState.achSearch.trim().toLowerCase();
  const achList = Achievements.ACHIEVEMENTS.filter((a) => {
    if (!aq) return true;
    return a.id.toLowerCase().includes(aq) || a.name.toLowerCase().includes(aq) || String(a.desc || '').toLowerCase().includes(aq);
  }).slice(0, 34);
  const customActions = CoreRegistry.listDevActions();

  container.innerHTML = `
    <div class="ls-dev-section">
      <div class="ls-dev-sec-title"><span>◆ 宗门门人 · 情绪 · 奇思妙想 · 终章与佳节</span></div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn jade sm" id="lsDevColonyFull">全门人状态/心情全满</button>
        <button class="ls-dev-btn gold sm" id="lsDevColonySkills">全门人 12 技能满级(20)</button>
        <button class="ls-dev-btn sm" id="lsDevStrangeMood">触发奇思妙想 (StrangeMood)</button>
        <button class="ls-dev-btn gold sm" id="lsDevMasterwork">诞生同门署名杰作</button>
        <button class="ls-dev-btn gold sm" id="lsDevBondClimax">苏清秋城头剑舞终章</button>
        <button class="ls-dev-btn jade sm" id="lsDevFestival">开启本季佳节与孔明灯</button>
        <button class="ls-dev-btn sm" id="lsDevSouthPass">触发南关一夜事件</button>
        <button class="ls-dev-btn sm" id="lsDevReplayIntro">重播电影感开场序章</button>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title"><span>◆ 图层 · 地脉 Z-Depth · 古镇与奇观瞬移</span></div>
      <div class="ls-dev-grid cols-4">
        <button class="ls-dev-btn sm" data-zdepth="0">Z0 表世界</button>
        <button class="ls-dev-btn sm" data-zdepth="-1">Z-1 地宫</button>
        <button class="ls-dev-btn sm" data-zdepth="-2">Z-2 菌窟</button>
        <button class="ls-dev-btn sm" data-zdepth="-3">Z-3 熔渊</button>
      </div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn danger sm" id="lsDevWarpDragon">直面地宫玄晶古龙王</button>
        <button class="ls-dev-btn jade sm" id="lsDevWarpLandmark">循环瞬移风景奇观</button>
      </div>
      <div class="ls-dev-row">
        ${(LivingWorld.TOWN_DEFS || []).map((t) => `<button class="ls-dev-btn sm" data-warp-town="${t.id}">镇:${escapeHtml(t.name)}</button>`).join('')}
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title"><span>◆ 境界 · 科技 · 诸天尺度 · 遗物与外交</span></div>
      <div class="ls-dev-grid">
        <button class="ls-dev-btn gold sm" id="lsDevUnlockAllSys">全系统+全科技+最高纪元</button>
        <button class="ls-dev-btn sm" id="lsDevNextRealm">突破下一境界</button>
        <button class="ls-dev-btn gold sm" id="lsDevMaxAscend">赛博飞升 + 9大道功法</button>
        <button class="ls-dev-btn jade sm" id="lsDevAscendCosmos">破界升维至下一宇宙尺度</button>
        <button class="ls-dev-btn gold sm" id="lsDevRollRelics">触发诸天遗物三选一</button>
        <button class="ls-dev-btn sm" id="lsDevDiploSim">推演九州列国宣战与使者</button>
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 成就 QA 检视器 (${achProg.unlocked}/${achProg.total})</span>
        <div class="ls-dev-row">
          <button class="ls-dev-btn gold sm" id="lsDevAchAll">全部解锁</button>
          <button class="ls-dev-btn danger sm" id="lsDevAchReset">重置成就</button>
        </div>
      </div>
      <input class="ls-dev-input" id="lsDevAchSearch" placeholder="按名称/ID/描述检索成就..." value="${escapeHtml(uiState.achSearch)}" />
      <div class="ls-dev-list" style="max-height:130px;">
        ${achList.map((a) => {
          const done = unlockedSet.has(a.id);
          return `
            <div class="ls-dev-item-row">
              <span>${done ? '◆' : '◇'} <b>${escapeHtml(a.name)}</b> <span class="ls-dev-muted">${escapeHtml(a.id)}</span></span>
              <div class="ls-dev-row">
                <button class="ls-dev-btn sm ${done ? 'active-on' : 'jade'}" data-ach-unlock="${escapeHtml(a.id)}">${done ? '已达成' : '解锁'}</button>
                <button class="ls-dev-btn sm" data-ach-toast="${escapeHtml(a.id)}">预览弹窗</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    ${customActions.length > 0 ? `
      <div class="ls-dev-section">
        <div class="ls-dev-sec-title"><span>◆ 已注册扩展指令 (CoreRegistry.listDevActions · ${customActions.length})</span></div>
        <div class="ls-dev-grid">
          ${customActions.map((act) => `
            <button class="ls-dev-btn ${escapeHtml(act.tone || '')} sm" data-custom-action="${escapeHtml(act.id)}" title="${escapeHtml(act.desc || act.id)}">
              ${escapeHtml(act.label)}
            </button>
          `).join('')}
        </div>
      </div>
    ` : ''}
  `;

  container.querySelector('#lsDevColonyFull')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    for (const d of gg.disciples || []) {
      if (!d) continue;
      d.hp = d.maxHp || 120;
      d.mood = 100;
      d.hunger = 100;
      d.rest = 100;
      const needs = ColonyZones.ensureDiscipleNeeds(d);
      for (const k of Object.keys(needs || {})) needs[k] = 100;
    }
    ColonyZones.stepColonyNeedsAndMood?.(gg, 0.1);
    syncGameUi(gg);
    gg.toast?.('[DEV] 全部门人气血/饱食/精力/心境已拉满', 'good');
  });
  container.querySelector('#lsDevColonySkills')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    for (const d of gg.disciples || []) {
      if (!d) continue;
      const prof = ColonySim.ensureDiscipleProfile(d);
      if (prof?.skills) {
        for (const sk of ColonySim.SKILL_DEFS) {
          prof.skills[sk.id] = { level: 20, xp: 0, passion: 2 };
        }
      }
    }
    syncGameUi(gg);
    gg.toast?.('[DEV] 全部门人 12 项专精已升至 20 级双火热忱', 'good');
  });
  container.querySelector('#lsDevStrangeMood')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    FortressMod.ensureFortressState(gg);
    const res = FortressMod.triggerStrangeMood(gg);
    gg.toast?.(res?.ok ? '[DEV] 已触发门人奇思妙想！' : `[DEV] 触发结果: ${res?.reason || '需健在门人'}`, res?.ok ? 'good' : 'warn');
    syncGameUi(gg);
  });
  container.querySelector('#lsDevMasterwork')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    KinshipMod.ensureKinshipState(gg);
    const mw = KinshipMod.triggerMasterworkCreation(gg, true);
    gg.toast?.(mw ? `[DEV] 诞生署名杰作【${mw.name || mw.title || '神品'}】` : '[DEV] 请先至少拥有 2 名健在门人', mw ? 'good' : 'warn');
    syncGameUi(gg);
  });
  container.querySelector('#lsDevBondClimax')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg.npcAffection = gg.npcAffection || {};
    gg.npcAffection.su_qingqiu = 100;
    closeDevConsole();
    BondsMod.openBondClimax?.(gg, 'su_qingqiu', { force: true, dev: true });
    syncGameUi(gg);
  });
  container.querySelector('#lsDevFestival')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg.day = 7;
    gg._forcedFestival = true;
    StrategyMod.syncFestivalState?.(gg, 0);
    StrategyMod.launchSkyLanterns?.(gg, 12, 5);
    ensureItemStock(gg, { sky_lantern: 8, festival_cake: 4 });
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.('[DEV] 已开启第 7 日仙侠佳节并放飞 12 盏孔明灯！', 'good');
  });
  container.querySelector('#lsDevSouthPass')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    PassSiegeMod.bindPassSiegeModules?.({ ecology: EcologyMod, traditions: TraditionsMod });
    PassSiegeMod.triggerNightOfSouthPass?.(gg, { force: true });
    closeDevConsole();
    syncGameUi(gg);
  });
  container.querySelector('#lsDevReplayIntro')?.addEventListener('click', async () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    closeDevConsole();
    try {
      const IntroMod = await import('./intro.js');
      const fn = IntroMod.openPrologueReplay || IntroMod.playOpeningPrologue;
      fn?.(gg, () => syncGameUi(gg));
    } catch (_) {
      gg.toast?.('[DEV] 开场序章模块未就绪', 'warn');
    }
  });

  container.querySelectorAll('button[data-zdepth]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      exitExclusiveModes(gg);
      const z = Number(b.dataset.zdepth);
      FortressMod.ensureFortressState(gg);
      const res = FortressMod.switchCavernDepth(gg, z, { bypassStair: true });
      if (!res?.ok && z === 0) gg.activeLayer = 'surface';
      syncCoopAfterDevMutation(gg);
      syncGameUi(gg);
      gg.toast?.(`[DEV] 已切换至 Z=${z} (${gg.activeLayer})`, 'good');
    });
  });
  container.querySelector('#lsDevWarpDragon')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    exitExclusiveModes(gg);
    FortressMod.ensureFortressState(gg);
    FortressMod.switchCavernDepth(gg, -1, { bypassStair: true });
    const cw = gg.worlds?.cavern;
    if (cw) {
      gg.enemies = gg.enemies || { surface: [], cavern: [], siege: [] };
      if (!Array.isArray(gg.enemies.cavern)) gg.enemies.cavern = [];
      let dragon = gg.enemies.cavern.find((e) => e && e.typeId === 'boss_crystal_dragon' && e.hp > 0);
      if (!dragon) {
        const ds = cw.dragonSpawn || { tx: cw.spawnX || 24, ty: Math.max(8, (cw.spawnY || 24) - 16) };
        const dx = Number.isFinite(ds.x) ? ds.x : (ds.tx ?? 24) * TILE_SIZE + 16;
        const dy = Number.isFinite(ds.y) ? ds.y : (ds.ty ?? 8) * TILE_SIZE + 16;
        dragon = EntitiesMod.createEnemy('boss_crystal_dragon', dx, dy);
        gg.enemies.cavern.push(dragon);
      }
      dragon.aggro = true;
      gg.player.x = dragon.x;
      gg.player.y = dragon.y + 132;
      if (gg.camera) { gg.camera.x = gg.player.x; gg.camera.y = gg.player.y; }
    }
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.('[DEV] 已传送直面地宫【玄晶古龙王】！', 'warn');
  });
  container.querySelector('#lsDevWarpLandmark')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    exitExclusiveModes(gg);
    gg.activeLayer = 'surface';
    const lms = gg.worlds?.surface?.landmarks || [];
    if (lms.length === 0) { gg.toast?.('[DEV] 当前地图无风景奇观', 'warn'); return; }
    gg._devLmIdx = ((gg._devLmIdx ?? -1) + 1) % lms.length;
    const lm = lms[gg._devLmIdx];
    const tx = Number.isFinite(lm.tx) ? lm.tx : Math.floor((lm.x || 1400) / TILE_SIZE);
    const ty = Number.isFinite(lm.ty) ? lm.ty + 1 : Math.floor((lm.y || 1400) / TILE_SIZE);
    movePlayerToTile(gg, gg.worlds.surface, tx, ty);
    syncGameUi(gg);
    gg.toast?.(`[DEV] 已瞬移奇观【${lm.name || lm.id}】(${gg._devLmIdx + 1}/${lms.length})`, 'good');
  });
  container.querySelectorAll('button[data-warp-town]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      exitExclusiveModes(gg);
      gg.activeLayer = 'surface';
      LivingWorld.stampTownsAndEcology?.(gg);
      const towns = LivingWorld.getTownCoords?.(gg.worlds?.surface) || gg.worlds?.surface?.towns || [];
      const found = towns.find((t) => t && t.id === b.dataset.warpTown);
      if (found) {
        movePlayerToTile(gg, gg.worlds.surface, found.tx ?? found.x ?? 44, (found.ty ?? found.y ?? 44) + 2);
        syncGameUi(gg);
        gg.toast?.(`[DEV] 已瞬移至古镇【${found.name || found.id}】`, 'good');
      }
    });
  });

  container.querySelector('#lsDevUnlockAllSys')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg._devUnlocked = true;
    gg.tutorialDone = true;
    gg.tutorialStep = TUTORIAL_CHAPTERS.length;
    ensureUnlockedKeys(gg, [...(StrategyMod.ALL_UNLOCK_KEYS || []), ...(StrategyMod.V30_UNLOCK_KEYS || []), 'god_mode']);
    ensureTechs(gg, TECHS.map((t) => t.id));
    gg.era = ERAS.length - 1;
    unlockAllWeaponsAndArsenal(gg);
    ensureSectPalaceBuilt(gg);
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.('[DEV] 已解锁全系统、全科技、最高纪元与全装备！', 'good');
  });
  container.querySelector('#lsDevNextRealm')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg || !gg.player) return;
    const nextIdx = Math.min(REALMS.length - 1, (gg.player.realm || 0) + 1);
    setPlayerRealm(gg, nextIdx);
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.(`[DEV] 已突破至【${REALMS[nextIdx]?.name}】`, 'good');
  });
  container.querySelector('#lsDevMaxAscend')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg || !gg.player) return;
    setPlayerRealm(gg, REALMS.length - 1);
    gg.player.daoPoints = (gg.player.daoPoints || 0) + 10;
    gg.player.daoSkills = DAO_SKILLS.map((s) => s.id);
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.('[DEV] 已赛博飞升并点亮全部 9 项大道功法！', 'good');
  });
  container.querySelector('#lsDevAscendCosmos')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    CosmosMod.ensureCosmicState(gg);
    CosmosMod.ascendToNextScale(gg, true);
    syncGameUi(gg);
  });
  container.querySelector('#lsDevRollRelics')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    CosmosMod.ensureCosmicState(gg);
    gg.cosmos.pendingRelicChoices = [];
    const picked = CosmosMod.rollCosmicRelicChoices(gg, '开发者天机试炼');
    if (picked.length > 0) gg.ui?.showCosmicRelicModal?.();
    syncGameUi(gg);
  });
  container.querySelector('#lsDevDiploSim')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    FactionsMod.initFactionDiplomacy?.(gg);
    FactionsMod.simulateDailyFactionWorld?.(gg, { forceWar: true, forceEnvoy: true });
    syncGameUi(gg);
    gg.toast?.('[DEV] 已完成九州列国宣战与外交使者推演', 'good');
  });

  container.querySelector('#lsDevAchSearch')?.addEventListener('input', (e) => {
    uiState.achSearch = e.target.value;
    renderCurrentTab();
    const inp = panelEl?.querySelector('#lsDevAchSearch');
    if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  });
  container.querySelector('#lsDevAchAll')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    for (const a of Achievements.ACHIEVEMENTS) Achievements.unlockAchievement(gg, a.id, { silent: true });
    syncGameUi(gg);
    gg.toast?.(`[DEV] 已解锁全部 ${Achievements.ACHIEVEMENTS.length} 项成就`, 'good');
    renderCurrentTab();
  });
  container.querySelector('#lsDevAchReset')?.addEventListener('click', () => {
    const gg = getGame();
    if (gg?.stats?.ach) {
      gg.stats.ach.unlocked = [];
      gg.stats.ach.meta = {};
    }
    syncGameUi(gg);
    gg?.toast?.('[DEV] 已重置成就记录', 'warn');
    renderCurrentTab();
  });
  container.querySelectorAll('button[data-ach-unlock]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      Achievements.unlockAchievement(gg, b.dataset.achUnlock);
      syncGameUi(gg);
      renderCurrentTab();
    });
  });
  container.querySelectorAll('button[data-ach-toast]').forEach((b) => {
    b.addEventListener('click', () => {
      const gg = getGame();
      Achievements.showAchievementToast(b.dataset.achToast, gg);
    });
  });
  container.querySelectorAll('button[data-custom-action]').forEach((b) => {
    b.addEventListener('click', () => {
      const act = CoreRegistry.getDevAction(b.dataset.customAction);
      if (!act) return;
      const gg = act.allowFromTitle ? getGame() : ensureGameStartedForPreset(getGame());
      if (!gg) return;
      try {
        const out = act.run(gg, {}, { action: act });
        emitGameEvent(gg, STANDARD_GAME_EVENTS.DEV_ACTION_EXECUTED, { actionId: act.id, result: out });
        if (act.coopHostSync) syncCoopAfterDevMutation(gg);
        syncGameUi(gg);
      } catch (err) {
        console.error(`[DevWorkbench] Action "${act.id}" failed:`, err);
      }
      renderCurrentTab();
    });
  });
}

function renderTabDiag(container) {
  const g = getGame();
  const snap = CoreRegistry.getRegistrySnapshot();
  const warnings = CoreRegistry.getRegistryWarnings();
  const evErrors = typeof g?.events?.getErrors === 'function' ? g.events.getErrors() : [];

  const rows = [
    ['buildingBehaviors', snap.buildingBehaviors],
    ['itemEffects', snap.itemEffects],
    ['buffs', snap.buffs],
    ['incidents', snap.incidents],
    ['combatAnims', snap.combatAnims],
    ['xenotypes', snap.xenotypes],
    ['netCommands', snap.netCommands],
    ['syncChannels', snap.syncChannels],
    ['devPresets', snap.devPresets],
    ['devActions', snap.devActions],
    ['devOverlays', snap.devOverlays],
    ['warningsCount', snap.warningsCount],
  ];

  container.innerHTML = `
    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ CoreRegistry 全域注册表快照</span>
        <button class="ls-dev-btn sm" id="lsDevDiagRefresh">刷新快照</button>
      </div>
      <table class="ls-dev-table">
        <tr><th>注册域</th><th>数量</th><th>注册域</th><th>数量</th></tr>
        ${Array.from({ length: Math.ceil(rows.length / 2) }, (_, i) => {
          const a = rows[i * 2];
          const b = rows[i * 2 + 1];
          return `<tr><td>${a[0]}</td><td><b>${a[1]}</b></td><td>${b ? b[0] : ''}</td><td>${b ? `<b>${b[1]}</b>` : ''}</td></tr>`;
        }).join('')}
      </table>
      <div class="ls-dev-muted">
        外观组合估算: ${Number(snap.appearance?.estimatedCombinations || 0).toLocaleString()} 种
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title">
        <span>◆ 注册表告警 (${warnings.length}) 与事件总线错误 (${evErrors.length})</span>
        <button class="ls-dev-btn danger sm" id="lsDevDiagClearWarn">清空记录</button>
      </div>
      <div class="ls-dev-list" style="max-height:110px;">
        ${warnings.map((w) => `<div class="ls-dev-item-row"><span>[WARN:${escapeHtml(w.domain)}] ${escapeHtml(w.message)}</span></div>`).join('')}
        ${evErrors.map((e) => `<div class="ls-dev-item-row" style="border-color:#b0453c;"><span>[ERR:${escapeHtml(e.event)}] ${escapeHtml(e.message)}</span></div>`).join('')}
        ${warnings.length === 0 && evErrors.length === 0 ? '<div class="ls-dev-muted">零告警、零事件总线异常</div>' : ''}
      </div>
    </div>

    <div class="ls-dev-section">
      <div class="ls-dev-sec-title"><span>◆ Bug 复现包 JSON 一键导出 / 导入还原</span></div>
      <div class="ls-dev-grid cols-3">
        <button class="ls-dev-btn gold sm" id="lsDevExportCopy">生成并复制 JSON</button>
        <button class="ls-dev-btn jade sm" id="lsDevExportDownload">下载 .json 文件</button>
        <button class="ls-dev-btn danger sm" id="lsDevImportRepro">导入并还原现场</button>
      </div>
      <textarea class="ls-dev-textarea" id="lsDevReproBox" rows="6" placeholder="点击上方生成复现包，或在此粘贴 lingshu_dev_repro_v4 JSON 后点击导入...">${escapeHtml(uiState.reproText)}</textarea>
    </div>
  `;

  container.querySelector('#lsDevDiagRefresh')?.addEventListener('click', () => renderCurrentTab());
  container.querySelector('#lsDevDiagClearWarn')?.addEventListener('click', () => {
    CoreRegistry.clearRegistryWarnings();
    g?.events?.clearErrors?.();
    renderCurrentTab();
  });
  container.querySelector('#lsDevReproBox')?.addEventListener('input', (e) => {
    uiState.reproText = e.target.value;
  });
  container.querySelector('#lsDevExportCopy')?.addEventListener('click', async () => {
    const gg = getGame();
    const out = exportDevReproBundle(gg);
    uiState.reproText = out.json;
    const box = panelEl?.querySelector('#lsDevReproBox');
    if (box) box.value = out.json;
    try { await navigator.clipboard?.writeText?.(out.json); } catch (_) {}
    gg?.toast?.(`[DEV] Bug 复现包已生成并复制 (${(out.json.length / 1024).toFixed(1)} KB)`, 'good');
  });
  container.querySelector('#lsDevExportDownload')?.addEventListener('click', () => {
    const gg = getGame();
    const out = exportDevReproBundle(gg);
    uiState.reproText = out.json;
    const blob = new Blob([out.json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lingshu-repro-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    gg?.toast?.('[DEV] 已下载 Bug 复现包 JSON 文件', 'good');
  });
  container.querySelector('#lsDevImportRepro')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    const raw = panelEl?.querySelector('#lsDevReproBox')?.value || uiState.reproText;
    const res = importDevReproBundle(gg, raw);
    gg.toast?.(
      res.ok ? `[DEV] 复现包导入成功 (存档:${res.restoredSave ? '已还原' : '无'} · 调试开关:${res.restoredFlags ? '已还原' : '无'})` : `[DEV] 导入失败: ${res.reason}`,
      res.ok ? 'good' : 'warn'
    );
    renderCurrentTab();
  });
}

function renderCurrentTab() {
  if (!panelEl) return;
  stopVisualPreviewLoop();
  panelEl.querySelectorAll('button[data-tab-id]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tabId === uiState.activeTab);
  });
  const container = panelEl.querySelector('#lsDevTabContent');
  if (!container) return;
  if (uiState.collapsed) return;

  if (uiState.activeTab === 'presets') renderTabPresets(container);
  else if (uiState.activeTab === 'spawn') renderTabSpawn(container);
  else if (uiState.activeTab === 'coop') renderTabCoop(container);
  else if (uiState.activeTab === 'visual') renderTabVisual(container);
  else if (uiState.activeTab === 'systems') renderTabSystems(container);
  else if (uiState.activeTab === 'diag') renderTabDiag(container);
  updateTelemetryBar();
}

// =========================================================================
// 主工作台面板挂载与销毁
// =========================================================================
function openPanel() {
  if (typeof document === 'undefined') return;
  injectStyles();
  ensureBuiltInDevRegistrations();
  if (panelEl) {
    updateTelemetryBar();
    renderCurrentTab();
    return;
  }

  const el = document.createElement('div');
  el.className = `ls-dev-panel${uiState.collapsed ? ' collapsed' : ''}`;
  el.id = 'lingshuDevPanel';
  el.innerHTML = `
    <div class="ls-dev-panel-bar" id="lsDevDragHandle">
      <div class="ls-dev-title">◆ 灵枢天机开发者工作台 <span class="ls-dev-seal">v4.0</span></div>
      <div class="ls-dev-bar-actions">
        <button class="ls-dev-btn sm" id="lsDevCollapseBtn" title="折叠/展开">${uiState.collapsed ? '[+]' : '[_]'}</button>
        <button class="ls-dev-btn sm" id="lsDevCloseBtn" title="关闭 [F9]">X</button>
      </div>
    </div>

    <div class="ls-dev-telemetry" id="lsDevTelemetry">初始化遥测中...</div>

    <div class="ls-dev-quickbar">
      <div class="ls-dev-row">
        <button class="ls-dev-btn sm" data-dev-toggle="god">[无敌]</button>
        <button class="ls-dev-btn sm" data-dev-toggle="free">[免材]</button>
        <button class="ls-dev-btn sm" data-dev-toggle="onehit">[秒杀]</button>
        <button class="ls-dev-btn sm" data-dev-toggle="inf">[无限灵/弹]</button>
        <button class="ls-dev-btn sm" data-dev-toggle="alttp">[Alt瞬移]</button>
      </div>
      <div class="ls-dev-row">
        <span class="ls-dev-muted">时速:</span>
        ${TIME_GEAR_PRESETS.map((v) => `<button class="ls-dev-btn sm" data-time-gear="${v}">${v}x</button>`).join('')}
        <button class="ls-dev-btn jade sm" id="lsDevStepFrame">[+1帧]</button>
        <button class="ls-dev-btn gold sm" id="lsDevNextDay">[+1天]</button>
      </div>
    </div>

    <div class="ls-dev-tabs">
      ${WORKBENCH_TABS.map((t) => `<button class="ls-dev-tab ${uiState.activeTab === t.id ? 'active' : ''}" data-tab-id="${t.id}">${t.label}</button>`).join('')}
    </div>

    <div class="ls-dev-content" id="lsDevTabContent"></div>

    <div class="ls-dev-foot">
      <span>快捷键: F9 / Ctrl+Shift+D · 声明式扩展热生效</span>
      <button class="ls-dev-btn danger sm" id="lsDevForceLockBtn" title="强制锁定并验证鉴权弹窗">锁定测试鉴权</button>
    </div>
  `;

  el.querySelector('#lsDevCloseBtn')?.addEventListener('click', closeDevConsole);
  el.querySelector('#lsDevCollapseBtn')?.addEventListener('click', () => {
    uiState.collapsed = !uiState.collapsed;
    el.classList.toggle('collapsed', uiState.collapsed);
    const btn = el.querySelector('#lsDevCollapseBtn');
    if (btn) btn.textContent = uiState.collapsed ? '[+]' : '[_]';
    if (uiState.collapsed) stopVisualPreviewLoop();
    else renderCurrentTab();
  });

  el.querySelectorAll('button[data-dev-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gg = ensureGameStartedForPreset(getGame());
      if (!gg) return;
      const k = btn.dataset.devToggle;
      if (k === 'god') setGodMode(gg, !gg._devGodMode);
      else if (k === 'free') gg._devFreeBuild = !gg._devFreeBuild;
      else if (k === 'onehit') gg._devOneHitKill = !gg._devOneHitKill;
      else if (k === 'inf') {
        gg._devInfiniteQiAmmo = !gg._devInfiniteQiAmmo;
        if (gg._devInfiniteQiAmmo) gg._syncDevInfiniteQiAmmo?.(true);
      } else if (k === 'alttp') gg._devAltTeleport = !gg._devAltTeleport;
      updateTelemetryBar();
    });
  });

  el.querySelectorAll('button[data-time-gear]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const gg = getGame();
      if (!gg) return;
      const val = Number(btn.dataset.timeGear);
      if (val <= 0) {
        if (typeof gg.setSpeed === 'function') gg.setSpeed(0);
        else gg.speed = 0;
      } else {
        gg._devTimeScale = val;
        if (typeof gg.setSpeed === 'function') gg.setSpeed(1);
        else gg.speed = 1;
      }
      updateTelemetryBar();
    });
  });

  el.querySelector('#lsDevStepFrame')?.addEventListener('click', () => {
    const gg = getGame();
    if (!gg) return;
    if (typeof gg.stepDevFrame === 'function') gg.stepDevFrame(1);
    else { gg.speed = 0; gg._devStepFrames = 1; }
    updateTelemetryBar();
  });

  el.querySelector('#lsDevNextDay')?.addEventListener('click', () => {
    const gg = ensureGameStartedForPreset(getGame());
    if (!gg) return;
    gg.day = Math.max(1, Math.floor(Number(gg.day) || 1)) + 1;
    gg.timeOfDay = 8.0;
    gg.isBloodMoon = false;
    emitGameEvent(gg, STANDARD_GAME_EVENTS.DAY_STARTED, { day: gg.day, year: gg.year || 1 });
    try { StrategyMod.refreshDailyCommissions?.(gg, true); } catch (_) {}
    try { SandboxFusion.onNewDayFusion?.(gg); } catch (_) {}
    syncCoopAfterDevMutation(gg);
    syncGameUi(gg);
    gg.toast?.(`[DEV] 时序已推进至第 ${gg.day} 日 08:00`, 'good');
  });

  el.querySelectorAll('button[data-tab-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.activeTab = btn.dataset.tabId;
      renderCurrentTab();
    });
  });

  el.querySelector('#lsDevForceLockBtn')?.addEventListener('click', () => {
    setUnlocked(false);
    writeSession(SESSION_FORCE_LOCK_KEY, '1');
    const gg = getGame();
    if (gg) gg._devUnlocked = false;
    closeDevConsole();
    gg?.toast?.('[DEV] 已进入强制锁定态，下次按 F9 将弹出密钥鉴权窗', 'info');
  });

  attachDragHandle(el, el.querySelector('#lsDevDragHandle'));
  document.body.appendChild(el);
  panelEl = el;
  renderCurrentTab();

  if (statusRefreshTimer) clearInterval(statusRefreshTimer);
  statusRefreshTimer = setInterval(() => {
    if (!panelEl) {
      clearInterval(statusRefreshTimer);
      statusRefreshTimer = null;
      return;
    }
    updateTelemetryBar();
  }, 360);
}

// =========================================================================
// 公开生命周期入口：openDevConsole / closeDevConsole / toggleDevConsole
// =========================================================================
export function openDevConsole() {
  if (typeof document === 'undefined') return Promise.resolve(false);
  if (panelEl) {
    updateTelemetryBar();
    return Promise.resolve(true);
  }
  if (isUnlocked()) {
    openPanel();
    return Promise.resolve(true);
  }
  if (openingPromise) return openingPromise;
  openingPromise = (async () => {
    try {
      const autoOk = await probeLocalAutoUnlock();
      if (panelEl) return true;
      if (autoOk) {
        setUnlocked(true);
        const g = getGame();
        if (g) g._devUnlocked = true;
        openPanel();
        return true;
      }
      openAuthModal();
      return false;
    } finally {
      openingPromise = null;
    }
  })();
  return openingPromise;
}

export function closeDevConsole() {
  stopVisualPreviewLoop();
  if (statusRefreshTimer) {
    clearInterval(statusRefreshTimer);
    statusRefreshTimer = null;
  }
  if (authModalEl) {
    authModalEl.remove();
    authModalEl = null;
  }
  if (panelEl) {
    panelEl.remove();
    panelEl = null;
  }
}

export function toggleDevConsole() {
  if (panelEl || authModalEl) {
    closeDevConsole();
    return Promise.resolve(false);
  }
  return openDevConsole();
}

// =========================================================================
// 浏览器全局入口与快捷键绑定 (F9 / Ctrl+Shift+D / Escape)
// =========================================================================
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  window.openDevConsole = openDevConsole;
  window.closeDevConsole = closeDevConsole;
  window.toggleDevConsole = toggleDevConsole;
  window.applyDevStagePreset = applyDevStagePreset;
  window.getDevWorkbenchSnapshot = getDevWorkbenchSnapshot;
  window.exportDevReproBundle = exportDevReproBundle;
  window.importDevReproBundle = importDevReproBundle;
  window.jumpSecretRealmRoom = jumpSecretRealmRoom;

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F9' || (e.ctrlKey && e.shiftKey && e.code === 'KeyD')) {
      e.preventDefault();
      e.stopPropagation();
      toggleDevConsole();
      return;
    }
    if (e.code === 'Escape' && (authModalEl || panelEl)) {
      e.preventDefault();
      e.stopPropagation();
      closeDevConsole();
    }
  }, true);
}
