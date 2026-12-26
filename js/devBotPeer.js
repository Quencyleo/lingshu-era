// ============================================================================
//  《灵枢纪元》v3.5.0 — 开发者独立 WebSocket 联机仿真仙友引擎 (js/devBotPeer.js)
//  - 建立独立 WebSocket 客机连接（兼容 server.py 与 Cloudflare Durable Objects）
//  - 离线 / file: 协议无房服时自动回退至 handleIncomingCoopMessage 本地仿真注入
//  - 支持最多 7 位异裔仙友同房，完整遵循 Protocol v3.5.0（紧凑 ap、四向 facingDir、
//    20Hz 状态帧、倒地求救与权威 revive_ack、双人战车副驾炮手、共享金库 RPC、
//    原子地面赠礼、6 层上古秘境协同、360 度深空星战僚舰、房主断线自动迁移演练）
//  - 严格零 pictographic 图标、零定时器/连接泄漏、零外部商业作品或引擎名
// ============================================================================

import * as Multiplayer from './multiplayer.js';
import * as CharAppearance from './characterAppearance.js';
import * as CombatAnim from './combatAnim.js';
import * as NetAuthority from './netAuthority.js';
import * as VehiclesMod from './vehicles.js';

export const MAX_DEV_BOTS = 7;
export const DEV_BOT_TICK_MS = 50; // 20Hz
export const DEV_BOT_MODES = Object.freeze([
  'orbit_spar',
  'follow_idle',
  'downed_sos',
  'vehicle_gunner',
  'gift_and_treasury',
  'endgame_companion',
]);

const VALID_MODES = new Set(DEV_BOT_MODES);
const VALID_DIRS = new Set(['south', 'east', 'north', 'west']);
const DIR_ALIASES = Object.freeze({
  south: 'south',
  down: 'south',
  s: 'south',
  east: 'east',
  right: 'east',
  e: 'east',
  north: 'north',
  up: 'north',
  n: 'north',
  west: 'west',
  left: 'west',
  w: 'west',
});
const DIR_TO_ANGLE = Object.freeze({
  east: 0,
  south: Math.PI * 0.5,
  west: Math.PI,
  north: -Math.PI * 0.5,
});

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{3,12}$/;
const WUXING_KEYS = Object.freeze(['metal', 'water', 'wood', 'fire', 'earth']);

const BOT_PALETTE = Object.freeze([
  '#fde047',
  '#f472b6',
  '#60a5fa',
  '#fb923c',
  '#a78bfa',
  '#4ade80',
  '#fb7185',
]);

const LINEAGE_WEAPONS = Object.freeze({
  fox_yaoxiu: 'twin_daggers',
  tiger_yaoxiu: 'flame_blade',
  dragon_born: 'flying_sword',
  lingyu: 'horn_longbow',
  xuanjia: 'bamboo_spear',
  juxiong: 'mountain_hammer',
  jiou: 'rune_pistol',
  human: 'iron_sword',
});

const MIN_STATE_GAP_MS = 40; // server enforces 35ms minimum between state frames
const KEEPALIVE_PING_MS = 10_000;
const REALM_MIN_X = 120;
const REALM_MAX_X = 800;
const REALM_MIN_Y = 120;
const REALM_MAX_Y = 440;
const SPACE_ARENA_W = 3400;
const SPACE_ARENA_H = 2200;

const _activeGames = new Set();
let _beforeUnloadBound = false;
let _globalBotSeq = 1;
let _globalRpcSeq = 1;
let _globalDropSeq = 1;

// ============================================================================
//  基础工具函数
// ============================================================================
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(predicate, timeoutMs = 2500, pollMs = 50) {
  const deadline = Date.now() + Math.max(0, Number(timeoutMs) || 0);
  while (true) {
    try {
      if (predicate()) return true;
    } catch (_) {}
    if (Date.now() >= deadline) return false;
    await sleep(pollMs);
  }
}

function normalizeDir(raw, fallback = null) {
  if (typeof raw !== 'string') return fallback;
  const key = raw.trim().toLowerCase();
  return DIR_ALIASES[key] || fallback;
}

function sanitizeNick(raw, fallback = '试剑仙友') {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
  return cleaned || fallback;
}

function generateFreshRoomCode(prefix = 'MIG') {
  const cleanPrefix = String(prefix || 'DEV')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
  const need = Math.max(3, 7 - cleanPrefix.length);
  let out = cleanPrefix;
  for (let i = 0; i < need; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return out.slice(0, 10);
}

function resolveWsCtor(game, opts = {}) {
  if (typeof opts?.WebSocketCtor === 'function') return opts.WebSocketCtor;
  if (typeof game?._WebSocketCtor === 'function') return game._WebSocketCtor;
  if (typeof globalThis.WebSocket === 'function') return globalThis.WebSocket;
  return null;
}

function resolveWsBaseUrl(game, opts = {}) {
  if (typeof opts?.wsBase === 'string' && opts.wsBase.trim()) {
    return opts.wsBase.trim().replace(/\/+$/, '');
  }
  if (typeof game?.multiplayer?._wsBase === 'string' && game.multiplayer._wsBase.trim()) {
    return game.multiplayer._wsBase.trim().replace(/\/+$/, '');
  }
  return Multiplayer.resolveCoopWsBase();
}

function getWorldSeed(game) {
  const s = Number(game?.multiplayer?.worldSeed ?? game?.worlds?.surface?.seed ?? 2026);
  return Number.isFinite(s) ? Math.round(s) : 2026;
}

function getSpawnTileCoords(game) {
  const sx = Math.round(Number(game?.worlds?.surface?.spawnX ?? 44));
  const sy = Math.round(Number(game?.worlds?.surface?.spawnY ?? 44));
  return { sx, sy };
}

function getPlayerPos(game) {
  const p = game?.player;
  if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) {
    return { x: Number(p.x), y: Number(p.y) };
  }
  const { sx, sy } = getSpawnTileCoords(game);
  return { x: sx * 32 + 16, y: sy * 32 + 16 };
}

function getLocalVehicles(game) {
  if (Array.isArray(game?.vehicles?.vehicles)) return game.vehicles.vehicles;
  if (Array.isArray(game?.vehicles?.list)) return game.vehicles.list;
  return [];
}

function ensureBotStore(game) {
  if (!Array.isArray(game._devBotPeers)) {
    game._devBotPeers = [];
  }
  if (!game._devBotManager || typeof game._devBotManager !== 'object') {
    game._devBotManager = {
      loopTimer: null,
      lineageCursor: 0,
      tempSockets: new Set(),
    };
  }
  if (!(game._devBotManager.tempSockets instanceof Set)) {
    game._devBotManager.tempSockets = new Set();
  }
  return { bots: game._devBotPeers, mgr: game._devBotManager };
}

function bindGlobalBeforeUnloadOnce() {
  if (_beforeUnloadBound) return;
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  _beforeUnloadBound = true;
  window.addEventListener('beforeunload', () => {
    for (const g of Array.from(_activeGames)) {
      try {
        removeAllDevBots(g);
      } catch (_) {}
    }
    _activeGames.clear();
  });
}

function pickDistinctNonHumanLineage(game, opts = {}) {
  const total = CharAppearance.LINEAGES.length;
  const nonHumanCount = Math.max(1, total - 1);

  if (Number.isInteger(opts?.lineageIdx) && opts.lineageIdx >= 1 && opts.lineageIdx < total) {
    return opts.lineageIdx;
  }
  if (typeof opts?.lineage === 'string' && opts.lineage) {
    const found = CharAppearance.LINEAGES.findIndex((l) => l.id === opts.lineage);
    if (found >= 1) return found;
  }

  const { bots, mgr } = ensureBotStore(game);
  const used = new Set(bots.map((b) => b.lineageIdx));
  for (let step = 0; step < nonHumanCount; step++) {
    const candidate = 1 + ((mgr.lineageCursor + step) % nonHumanCount);
    if (!used.has(candidate)) {
      mgr.lineageCursor = (candidate) % nonHumanCount;
      return candidate;
    }
  }
  const idx = 1 + (mgr.lineageCursor % nonHumanCount);
  mgr.lineageCursor = (mgr.lineageCursor + 1) % nonHumanCount;
  return idx;
}

function buildBotAppearance(lineageIdx, seq, opts = {}) {
  const seed = Number.isFinite(Number(opts?.seed))
    ? (Math.floor(Number(opts.seed)) >>> 0) || 2026
    : (((Date.now() ^ Math.imul(seq + 17, 2654435761) ^ Math.imul(lineageIdx + 3, 2246822519)) >>> 0) || 2026);
  const raw = CharAppearance.generateAppearanceFromSeed(seed, {
    freeRandom: true,
    lineageIdx,
    ...(opts?.gender ? { gender: opts.gender } : {}),
  });
  const appearance = CharAppearance.normalizeAppearance(raw);
  const ap = Multiplayer.packAppearance(appearance);
  const lineageDef = CharAppearance.LINEAGES[appearance.lineageIdx] || CharAppearance.LINEAGES[1] || CharAppearance.LINEAGES[0];
  return { seed, appearance, ap, lineageDef };
}

function closeSocketSilently(ws, code = 1000, reason = 'dev_bot_closed') {
  if (!ws) return;
  try {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    if (ws.readyState === 0 || ws.readyState === 1) {
      ws.close(code, reason);
    }
  } catch (_) {}
}

function ensureOfflineMultiplayerReady(game, roomCode = 'DEVBOT') {
  const mp = Multiplayer.initMultiplayer(game);
  // If a real socket failed/timed out during auto-create, cancel its reconnect churn cleanly
  if (mp._ws && !mp.connected) {
    mp._manualLeave = true;
    closeSocketSilently(mp._ws, 1000, 'offline_fallback');
    mp._ws = null;
    mp.connecting = false;
    mp.reconnecting = false;
    if (mp._reconnectTimer) {
      clearTimeout(mp._reconnectTimer);
      mp._reconnectTimer = null;
    }
  }
  const seed = getWorldSeed(game);
  if (!mp.roomCode) mp.roomCode = roomCode;
  if (!mp.playerId) mp.playerId = 'local_dev_host';
  if (!mp.hostId) mp.hostId = mp.playerId;
  if (mp.isHost === false && mp.hostId === mp.playerId) mp.isHost = true;
  if (!mp.worldSeed) mp.worldSeed = seed;
  if (!mp.worldId) mp.worldId = `${mp.roomCode}:${mp.worldSeed}`;
  if (!mp.active) mp.active = true;
  return mp;
}

// ============================================================================
//  帧封装与双通道发送器（Real WebSocket + Synthetic Offline Fallback）
// ============================================================================
function buildBotStatePayload(bot, { includeAp = false } = {}) {
  const frame = {
    type: 'state',
    x: Math.round(bot.x),
    y: Math.round(bot.y),
    vx: Math.round(bot.vx),
    vy: Math.round(bot.vy),
    facing: Number(Number(bot.facing || 0).toFixed(3)),
    facingDir: VALID_DIRS.has(bot.facingDir) ? bot.facingDir : 'south',
    anim: bot.anim || 'idle',
    layer: bot.layer || 'surface',
    hp: Math.round(bot.hp),
    maxHp: Math.max(1, Math.round(bot.maxHp)),
    realm: Math.max(0, Math.round(bot.realm || 3)),
    weapon: bot.weapon || 'flying_sword',
    armor: bot.armor || null,
    relic: bot.relic || null,
    swordFlight: Boolean(bot.swordFlight),
    sneaking: false,
    dashing: Boolean(bot.dashing),
    downed: Boolean(bot.downed),
    downedTimer: bot.downed ? Number(clamp(bot.downedTimer, 0, 60).toFixed(2)) : 0,
    comboCount: Math.max(0, Math.round(bot.comboCount || 0)),
    strikeSeq: Math.max(0, Math.round(bot.strikeSeq || 0)),
    strikeProfile: String(bot.strikeProfile || ''),
    hurtSeq: Math.max(0, Math.round(bot.hurtSeq || 0)),
    gunnerVehicleId: bot.gunnerConfirmed ? (bot.gunnerVehicleId || null) : null,
    gunnerOwnerId: bot.gunnerConfirmed ? (bot.gunnerOwnerId || null) : null,
    nickname: bot.nickname,
    vehicle: null,
  };
  if (bot.layer === 'realm' && bot.realmState?.runId) {
    frame.realmRunId = bot.realmState.runId;
    frame.realmNodeId = bot.realmState.nodeId || '';
  }
  if (bot.layer === 'space' && bot.spaceState?.battleId) {
    frame.spaceBattleId = bot.spaceState.battleId;
    frame.spaceRole = bot.spaceState.role || 'wingman';
  }
  if (includeAp && bot.ap) {
    frame.ap = bot.ap;
  }
  return frame;
}

function buildSyntheticPublicPlayer(bot) {
  return {
    playerId: bot.playerId,
    nickname: bot.nickname,
    color: bot.color,
    isHost: Boolean(bot.isHost),
    x: Math.round(bot.x),
    y: Math.round(bot.y),
    vx: Math.round(bot.vx),
    vy: Math.round(bot.vy),
    facing: Number(Number(bot.facing || 0).toFixed(3)),
    facingDir: VALID_DIRS.has(bot.facingDir) ? bot.facingDir : 'south',
    anim: bot.anim || 'idle',
    layer: bot.layer || 'surface',
    hp: Math.round(bot.hp),
    maxHp: Math.max(1, Math.round(bot.maxHp)),
    realm: Math.max(0, Math.round(bot.realm || 3)),
    weapon: bot.weapon || 'flying_sword',
    downed: Boolean(bot.downed),
    downedTimer: bot.downed ? Number(clamp(bot.downedTimer, 0, 60).toFixed(2)) : 0,
    strikeSeq: Math.max(0, Math.round(bot.strikeSeq || 0)),
    strikeProfile: String(bot.strikeProfile || ''),
    hurtSeq: Math.max(0, Math.round(bot.hurtSeq || 0)),
    ap: bot.ap || null,
  };
}

function sendBotRaw(bot, obj) {
  if (!bot || bot.disposed) return false;
  if (bot.transport === 'ws') {
    const ws = bot.ws;
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }
  return false;
}

function sendBotState(bot, { includeAp = false, force = false } = {}) {
  if (!bot || bot.disposed || !bot.connected) return false;
  const now = Date.now();
  if (bot.transport === 'ws' && !force && now - bot._lastStateSentAt < MIN_STATE_GAP_MS) {
    bot._pendingStateFlush = true;
    if (includeAp) bot._pendingApFlush = true;
    return false;
  }
  const wantAp = includeAp || bot._pendingApFlush;
  const frame = buildBotStatePayload(bot, { includeAp: wantAp });
  bot._lastStateSentAt = now;
  bot._pendingStateFlush = false;
  bot._pendingApFlush = false;

  if (bot.transport === 'ws') {
    return sendBotRaw(bot, frame);
  }
  // Synthetic local peer injection via Multiplayer.handleIncomingCoopMessage
  Multiplayer.handleIncomingCoopMessage(bot.game, {
    ...frame,
    playerId: bot.playerId,
    color: bot.color,
    isHost: Boolean(bot.isHost),
    ts: now,
  });
  return true;
}

function sendBotAction(bot, kind, payload = {}) {
  if (!bot || bot.disposed || !bot.connected || typeof kind !== 'string' || !kind) return false;
  const enriched = {
    ...(payload && typeof payload === 'object' ? payload : {}),
  };
  if (enriched.layer === undefined) enriched.layer = bot.layer || 'surface';
  if (enriched.worldSeed === undefined && Number.isFinite(bot.worldSeed)) {
    enriched.worldSeed = bot.worldSeed;
  }
  if (!enriched.worldId && bot.worldId) {
    enriched.worldId = bot.worldId;
  }

  if (bot.transport === 'ws') {
    return sendBotRaw(bot, {
      type: 'action',
      kind,
      layer: enriched.layer,
      payload: enriched,
    });
  }

  // Synthetic local injection: align sender identity for Host-only trusted paths where needed
  const mp = bot.game?.multiplayer;
  const senderId = kind === 'coop_drop_spawn'
    ? (mp?.hostId || mp?.playerId || bot.playerId)
    : bot.playerId;
  if (kind === 'coop_drop_spawn' && !enriched.dropId) {
    enriched.dropId = `devdrop_${Date.now().toString(36)}_${(_globalDropSeq++).toString(36)}`;
    enriched.fromPlayerId = bot.playerId;
    enriched.fromName = bot.nickname;
  }
  if (kind === 'coop_rpc_req') {
    enriched.fromPlayerId = bot.playerId;
    enriched.fromNickname = bot.nickname;
  }

  Multiplayer.handleIncomingCoopMessage(bot.game, {
    type: 'action',
    kind,
    layer: enriched.layer,
    playerId: senderId,
    nickname: bot.nickname,
    color: bot.color,
    payload: enriched,
    ts: Date.now(),
  });
  return true;
}

function makeBotReqId(bot, tag = 'rpc') {
  const shortId = String(bot.playerId || bot.botId || 'bot').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  return `dev_${tag}_${shortId}_${Date.now().toString(36)}_${(_globalRpcSeq++).toString(36)}`.slice(0, 64);
}

// ============================================================================
//  动作与终局辅助：近战/射箭/敌怪命中/副驾/赠礼/秘境/星战
// ============================================================================
function findNearestLiveEnemy(game, layer, x, y, maxDist = 180) {
  const list = Array.isArray(game?.enemies?.[layer]) ? game.enemies[layer] : [];
  let best = null;
  let bestD = maxDist;
  for (let i = 0; i < list.length; i++) {
    const en = list[i];
    if (!en || !(Number(en.hp) > 0) || en._deathSettled) continue;
    const d = Math.hypot((Number(en.x) || 0) - x, (Number(en.y) || 0) - y);
    if (d <= bestD) {
      bestD = d;
      best = en;
    }
  }
  return best;
}

function performOrbitSparStrike(bot) {
  const game = bot.game;
  const layer = bot.layer || 'surface';
  const target = findNearestLiveEnemy(game, layer, bot.x, bot.y, 180);
  const angle = target
    ? Math.atan2((Number(target.y) || 0) - bot.y, (Number(target.x) || 0) - bot.x)
    : bot.facing;

  bot.facing = angle;
  bot.facingDir = CombatAnim.angleToCardinalDir(angle, bot.facingDir || 'south');
  bot.strikeSeq += 1;
  bot.strikeProfile = 'slash_combo';
  bot.comboCount = ((bot.comboCount || 0) % 5) + 1;
  bot.anim = 'attack';
  bot._attackAnimTimer = 0.24;

  const roundedX = Math.round(bot.x);
  const roundedY = Math.round(bot.y);
  const fixedAngle = Number(angle.toFixed(3));

  sendBotAction(bot, 'attack', {
    x: roundedX,
    y: roundedY,
    angle: fixedAngle,
    weapon: bot.weapon,
    combo: bot.comboCount,
    strikeProfile: bot.strikeProfile,
    layer,
  });

  sendBotAction(bot, 'shoot', {
    x: roundedX,
    y: roundedY,
    vx: Math.round(Math.cos(angle) * 560),
    vy: Math.round(Math.sin(angle) * 560),
    angle: fixedAngle,
    col: bot.color,
    weapon: bot.weapon,
    strikeProfile: bot.strikeProfile,
    layer,
  });

  let hitEnemyId = '';
  if (target) {
    const nid = (typeof target.netId === 'string' && target.netId) ? target.netId : String(target.id || '');
    if (nid) {
      const dmg = 22;
      const isCrit = (bot.strikeSeq % 4) === 0;
      const dealt = isCrit ? Math.round(dmg * 1.5) : dmg;
      hitEnemyId = nid;
      sendBotAction(bot, 'enemy_hit', {
        enemyId: nid,
        netId: nid,
        typeId: String(target.typeId || target.kind || ''),
        x: Math.round(Number(target.x) || 0),
        y: Math.round(Number(target.y) || 0),
        dmg: dealt,
        isCrit,
        killed: Number(target.hp) <= dealt,
        layer,
      });
    }
  }

  sendBotState(bot);
  return { strikeSeq: bot.strikeSeq, hitEnemyId };
}

function findPlayerVehicle(game) {
  const list = getLocalVehicles(game);
  if (list.length === 0) return null;
  const activeId = game?.vehicles?.activeVehicleId;
  if (activeId) {
    const active = (typeof VehiclesMod.getVehicleById === 'function'
      ? VehiclesMod.getVehicleById(game, activeId)
      : list.find((v) => v && v.id === activeId)) || null;
    if (active && (Number(active.hp) || 0) > 0) return active;
  }
  const { x: px, y: py } = getPlayerPos(game);
  let best = null;
  let bestScore = Infinity;
  for (const v of list) {
    if (!v || (Number(v.hp) || 0) <= 0) continue;
    const d = Math.hypot((Number(v.x) || 0) - px, (Number(v.y) || 0) - py);
    const hasTurret = (v.stats?.turretCount || 0) > 0;
    const score = hasTurret ? d : d + 100_000;
    if (score < bestScore) {
      bestScore = score;
      best = v;
    }
  }
  return best;
}

function resolveVehicleDriverId(game, veh) {
  if (veh?.ownerPeerId && veh.ownerPeerId !== 'local') return String(veh.ownerPeerId);
  return String(game?.multiplayer?.playerId || '');
}

function requestBotVehicleGunnerJoin(bot, veh) {
  if (!veh || !veh.id) return false;
  const driverId = resolveVehicleDriverId(bot.game, veh);
  bot.x = Number(veh.x) || bot.x;
  bot.y = Number(veh.y) || bot.y;
  bot._lastGunnerJoinAt = Date.now();

  const sent = sendBotAction(bot, 'vehicle_gunner_join', {
    vehicleId: veh.id,
    driverPlayerId: driverId,
    gunnerName: bot.nickname,
    layer: 'surface',
  });

  // In synthetic offline mode, handleIncomingCoopMessage updates local vehicle immediately
  if (bot.transport === 'synthetic' && veh.gunnerPeerId === bot.playerId) {
    bot.gunnerVehicleId = veh.id;
    bot.gunnerOwnerId = driverId;
    bot.gunnerConfirmed = true;
    sendBotState(bot);
  }
  return sent;
}

function leaveBotVehicleGunner(bot) {
  if (!bot.gunnerVehicleId && !bot.gunnerConfirmed) return false;
  const vehId = bot.gunnerVehicleId || '';
  const driverId = bot.gunnerOwnerId || '';
  bot.gunnerVehicleId = null;
  bot.gunnerOwnerId = null;
  bot.gunnerConfirmed = false;
  if (vehId) {
    sendBotAction(bot, 'vehicle_gunner_leave', {
      vehicleId: vehId,
      driverPlayerId: driverId,
      gunnerPlayerId: bot.playerId,
      layer: 'surface',
    });
  }
  return true;
}

function fireBotVehicleGunnerBurst(bot, veh = null) {
  const vehId = bot.gunnerVehicleId || veh?.id || '';
  if (!vehId) return false;
  const driverId = bot.gunnerOwnerId || resolveVehicleDriverId(bot.game, veh);
  const ang = bot.gunnerAngle;
  bot.facing = ang;
  bot.facingDir = CombatAnim.angleToCardinalDir(ang, bot.facingDir || 'south');
  bot.anim = 'attack';
  bot._attackAnimTimer = 0.18;

  return sendBotAction(bot, 'vehicle_gunner_fire', {
    vehicleId: vehId,
    driverPlayerId: driverId,
    x: Math.round(bot.x),
    y: Math.round(bot.y),
    vx: Math.round(Math.cos(ang) * 640),
    vy: Math.round(Math.sin(ang) * 640),
    angle: Number(ang.toFixed(3)),
    dmg: 28,
    col: '#fde047',
    layer: 'surface',
  });
}

function emitBotGiftDrop(bot, opts = {}) {
  const { x: px, y: py } = getPlayerPos(bot.game);
  const itemId = typeof opts?.itemId === 'string' && opts.itemId ? opts.itemId : 'spirit_stone';
  const qty = Math.max(1, Math.floor(Number(opts?.qty ?? 15)));
  const dropX = Math.round(Number.isFinite(Number(opts?.x)) ? Number(opts.x) : (px + 42));
  const dropY = Math.round(Number.isFinite(Number(opts?.y)) ? Number(opts.y) : (py + (bot.index % 3) * 10));
  const layer = bot.game?.activeLayer || bot.layer || 'surface';
  return sendBotAction(bot, 'coop_drop_spawn', {
    itemId,
    qty,
    x: dropX,
    y: dropY,
    layer,
    meta: { quality: 'normal', source: 'legacy' },
  });
}

function emitBotTreasuryDeposit(bot, opts = {}) {
  const cmdId = typeof opts?.cmdId === 'string' && opts.cmdId ? opts.cmdId : 'treasury:deposit';
  const args = (opts?.args && typeof opts.args === 'object')
    ? { ...opts.args }
    : {
        itemId: typeof opts?.itemId === 'string' && opts.itemId ? opts.itemId : 'spirit_stone',
        qty: Math.max(1, Math.floor(Number(opts?.qty ?? 10))),
        fromBot: true,
      };
  if (cmdId === 'treasury:deposit') {
    args._escrowSummary = [{ itemId: args.itemId, quantity: args.qty, quality: 'normal', source: 'legacy', harvestedDay: 0 }];
  }
  const reqId = makeBotReqId(bot, 'treasury');
  return sendBotAction(bot, 'coop_rpc_req', {
    reqId,
    cmdId,
    args,
    layer: bot.layer || 'surface',
  });
}

function enterBotDownedSos(bot, opts = {}) {
  const { x: px, y: py } = getPlayerPos(bot.game);
  bot.layer = bot.game?.activeLayer || 'surface';
  bot.x = px + 58 + bot.index * 22;
  bot.y = py + ((bot.index % 2) === 0 ? 6 : -14);
  bot.vx = 0;
  bot.vy = 0;
  bot.downed = true;
  bot.downedTimer = clamp(Number(opts?.downedTimer ?? 28), 1, 60);
  bot.hp = 1;
  bot.anim = 'downed';

  sendBotAction(bot, 'player_downed', {
    downed: true,
    downedTimer: bot.downedTimer,
    x: Math.round(bot.x),
    y: Math.round(bot.y),
    layer: bot.layer,
  });
  sendBotState(bot, { force: false });
}

function clearBotDownedState(bot) {
  if (!bot.downed) return;
  bot.downed = false;
  bot.downedTimer = 0;
  bot.hp = Math.max(120, Math.round(bot.maxHp * 0.6));
  bot.anim = 'idle';
  sendBotAction(bot, 'player_downed', {
    downed: false,
    downedTimer: 0,
    x: Math.round(bot.x),
    y: Math.round(bot.y),
    layer: bot.layer || 'surface',
  });
}

function joinBotSecretRealm(bot, info = {}) {
  const runId = String(info.runId || bot.game?.secretRealm?.runId || '');
  if (!runId) return false;
  const themeId = String(info.themeId || bot.game?.secretRealm?.themeId || 'sword_ruin');
  const seed = Number.isFinite(Number(info.seed))
    ? Math.round(Number(info.seed))
    : Math.round(Number(bot.game?.secretRealm?.seed ?? 2026));
  const nodeId = String(info.nodeId || bot.game?.secretRealm?.currentNodeId || 'r_0_0_0');

  bot.realmState = {
    runId,
    themeId,
    seed,
    nodeId,
    floor: Math.max(1, Math.round(Number(info.floor || 1))),
    enemies: Array.isArray(bot.realmState?.enemies) ? bot.realmState.enemies : [],
    puzzleStep: Number(bot.realmState?.puzzleStep || 0),
    puzzleSolved: Boolean(bot.realmState?.puzzleSolved),
    cleared: Boolean(bot.realmState?.cleared),
    joined: true,
  };
  bot.layer = 'realm';
  const angle = bot.orbitPhase || (bot.index * 1.1);
  bot.x = clamp(460 + Math.cos(angle) * 110, REALM_MIN_X, REALM_MAX_X);
  bot.y = clamp(280 + Math.sin(angle) * 85, REALM_MIN_Y, REALM_MAX_Y);
  bot.vx = 0;
  bot.vy = 0;

  sendBotAction(bot, 'realm_join', {
    runId,
    themeId,
    seed,
    nodeId,
    layer: 'realm',
  });
  sendBotState(bot);
  return true;
}

function leaveBotSecretRealm(bot, reason = 'dev_switch') {
  if (!bot.realmState?.runId) return false;
  const runId = bot.realmState.runId;
  bot.realmState = null;
  if (bot.layer === 'realm') {
    bot.layer = bot.game?.activeLayer || 'surface';
  }
  sendBotAction(bot, 'realm_leave', {
    runId,
    reason,
    layer: 'surface',
  });
  return true;
}

function joinBotSpaceBattle(bot, info = {}) {
  const battleId = String(info.battleId || bot.game?.spaceBattle?.coop?.battleId || '');
  if (!battleId) return false;
  const scaleIndex = Math.max(2, Math.floor(Number(info.scaleIndex ?? bot.game?.spaceBattle?.scaleIndex ?? 2)));
  const role = info.role === 'flagship_gunner' ? 'flagship_gunner' : 'wingman';

  const hostFlag = bot.game?.spaceBattle?.flagship || null;
  const fx = Number.isFinite(Number(hostFlag?.x)) ? Number(hostFlag.x) : SPACE_ARENA_W * 0.34;
  const fy = Number.isFinite(Number(hostFlag?.y)) ? Number(hostFlag.y) : SPACE_ARENA_H * 0.5;

  bot.spaceState = {
    battleId,
    scaleIndex,
    role,
    flagship: { x: fx, y: fy },
    boss: bot.game?.spaceBattle?.boss
      ? { x: bot.game.spaceBattle.boss.x, y: bot.game.spaceBattle.boss.y, hp: bot.game.spaceBattle.boss.hp }
      : { x: SPACE_ARENA_W * 0.72, y: SPACE_ARENA_H * 0.5, hp: 5000 },
    enemies: [],
    joined: true,
  };
  bot.layer = 'space';
  bot.x = clamp(fx - 72 + bot.index * 24, 120, SPACE_ARENA_W - 120);
  bot.y = clamp(fy + 88, 120, SPACE_ARENA_H - 120);
  bot.vx = 0;
  bot.vy = 0;

  sendBotAction(bot, 'space_join', {
    battleId,
    role,
    scaleIndex,
    layer: 'space',
  });
  sendBotState(bot);
  return true;
}

function leaveBotSpaceBattle(bot, reason = 'dev_switch') {
  if (!bot.spaceState?.battleId) return false;
  const battleId = bot.spaceState.battleId;
  const role = bot.spaceState.role || 'wingman';
  bot.spaceState = null;
  if (bot.layer === 'space') {
    bot.layer = bot.game?.activeLayer || 'surface';
  }
  sendBotAction(bot, 'space_leave', {
    battleId,
    role,
    reason,
    layer: 'surface',
  });
  return true;
}

function stepBotRealmCombat(bot, dt) {
  const game = bot.game;
  const run = game?.secretRealm?.active ? game.secretRealm : null;
  const rs = bot.realmState;
  if (!rs || !rs.runId) return;

  if (run && run.runId === rs.runId) {
    rs.nodeId = run.currentNodeId || rs.nodeId;
    if (Number.isFinite(Number(run.puzzleStep))) rs.puzzleStep = Number(run.puzzleStep);
    if (run.currentRoom) {
      rs.puzzleSolved = Boolean(run.currentRoom.puzzleSolved);
      rs.cleared = Boolean(run.currentRoom.cleared);
    }
  }

  bot.layer = 'realm';
  bot.orbitPhase = (bot.orbitPhase + dt * 1.35) % (Math.PI * 2);

  // Pick live enemy from host run or synced realm_sync tuple list
  let targetEnemy = null;
  if (run && Array.isArray(run.enemies)) {
    targetEnemy = run.enemies.find((e) => e && Number(e.hp) > 0 && !e._dead) || null;
  }
  if (!targetEnemy && Array.isArray(rs.enemies) && rs.enemies.length > 0) {
    const row = rs.enemies.find((r) => Array.isArray(r) && Number(r[4]) > 0);
    if (row) {
      targetEnemy = { id: String(row[0]), x: Number(row[2]) || 460, y: Number(row[3]) || 280, hp: Number(row[4]) };
    }
  }

  const centerX = targetEnemy
    ? clamp(Number(targetEnemy.x), REALM_MIN_X + 60, REALM_MAX_X - 60)
    : clamp(Number(run?.px ?? 460), REALM_MIN_X + 60, REALM_MAX_X - 60);
  const centerY = targetEnemy
    ? clamp(Number(targetEnemy.y), REALM_MIN_Y + 50, REALM_MAX_Y - 50)
    : clamp(Number(run?.py ?? 280), REALM_MIN_Y + 50, REALM_MAX_Y - 50);

  const radius = 84 + (bot.index % 3) * 14;
  const nextX = clamp(centerX + Math.cos(bot.orbitPhase) * radius, REALM_MIN_X, REALM_MAX_X);
  const nextY = clamp(centerY + Math.sin(bot.orbitPhase) * (radius * 0.78), REALM_MIN_Y, REALM_MAX_Y);
  bot.vx = (nextX - bot.x) / dt;
  bot.vy = (nextY - bot.y) / dt;
  bot.x = nextX;
  bot.y = nextY;

  const moveAngle = targetEnemy
    ? Math.atan2((Number(targetEnemy.y) || 280) - bot.y, (Number(targetEnemy.x) || 460) - bot.x)
    : Math.atan2(bot.vy, bot.vx);
  bot.facing = moveAngle;
  bot.facingDir = CombatAnim.angleToCardinalDir(moveAngle, bot.facingDir || 'south');
  bot.anim = bot._attackAnimTimer > 0 ? 'attack' : 'walk';

  bot._realmActionAcc += dt;
  if (bot._realmActionAcc >= 1.15) {
    bot._realmActionAcc = 0;

    if (targetEnemy && targetEnemy.id) {
      bot.strikeSeq += 1;
      bot.strikeProfile = 'slash_combo';
      bot.anim = 'attack';
      bot._attackAnimTimer = 0.24;
      sendBotAction(bot, 'attack', {
        x: Math.round(bot.x),
        y: Math.round(bot.y),
        angle: Number(moveAngle.toFixed(3)),
        weapon: bot.weapon,
        combo: (bot.strikeSeq % 3) + 1,
        layer: 'realm',
      });
      sendBotAction(bot, 'enemy_hit', {
        enemyId: String(targetEnemy.id),
        netId: String(targetEnemy.id),
        x: Math.round(Number(targetEnemy.x) || 460),
        y: Math.round(Number(targetEnemy.y) || 280),
        dmg: 32,
        isCrit: (bot.strikeSeq % 4) === 0,
        killed: Number(targetEnemy.hp) <= 32,
        layer: 'realm',
      });
    } else if (!rs.puzzleSolved && run?.currentRoom?.type === 'puzzle' && Array.isArray(run.puzzlePillars) && run.puzzlePillars.length > 0) {
      const step = clamp(Math.floor(Number(run.puzzleStep || rs.puzzleStep || 0)), 0, WUXING_KEYS.length - 1);
      const pillar = run.puzzlePillars.find((pl) => pl && pl.order === step) || run.puzzlePillars[step];
      if (pillar && !pillar.lit) {
        const key = String(pillar.key || WUXING_KEYS[step] || 'metal');
        sendBotAction(bot, 'realm_puzzle', {
          runId: rs.runId,
          nodeId: rs.nodeId,
          pillarOrder: step,
          pillarIdx: step,
          pillarKey: key,
          element: key,
          puzzleStep: step + 1,
          progress: step + 1,
          layer: 'realm',
        });
        rs.puzzleStep = step + 1;
      }
    }
  }
}

function stepBotSpaceCombat(bot, dt) {
  const game = bot.game;
  const sb = game?.spaceBattle?.active ? game.spaceBattle : null;
  const ss = bot.spaceState;
  if (!ss || !ss.battleId) return;

  if (sb?.flagship) {
    ss.flagship = { x: Number(sb.flagship.x) || ss.flagship?.x || 1150, y: Number(sb.flagship.y) || ss.flagship?.y || 1100 };
  }
  if (sb?.boss && !sb.boss.hiddenByZone && Number(sb.boss.hp) > 0) {
    ss.boss = { x: Number(sb.boss.x) || 2400, y: Number(sb.boss.y) || 1100, hp: Number(sb.boss.hp) };
  }

  bot.layer = 'space';
  bot.orbitPhase = (bot.orbitPhase + dt * 1.25) % (Math.PI * 2);

  const anchorX = Number(ss.flagship?.x ?? SPACE_ARENA_W * 0.34);
  const anchorY = Number(ss.flagship?.y ?? SPACE_ARENA_H * 0.5);
  const orbitR = 118 + (bot.index % 3) * 20;
  const nextX = clamp(anchorX + Math.cos(bot.orbitPhase) * orbitR, 120, SPACE_ARENA_W - 120);
  const nextY = clamp(anchorY + Math.sin(bot.orbitPhase) * orbitR, 120, SPACE_ARENA_H - 120);
  bot.vx = (nextX - bot.x) / dt;
  bot.vy = (nextY - bot.y) / dt;
  bot.x = nextX;
  bot.y = nextY;

  const targetX = Number(ss.boss?.x ?? SPACE_ARENA_W * 0.72);
  const targetY = Number(ss.boss?.y ?? SPACE_ARENA_H * 0.5);
  const aimAngle = Math.atan2(targetY - bot.y, targetX - bot.x);
  bot.facing = aimAngle;
  bot.facingDir = CombatAnim.angleToCardinalDir(aimAngle, bot.facingDir || 'east');
  bot.anim = 'walk';

  bot._spaceFireAcc += dt;
  bot._spaceShieldAcc += dt;

  if (bot._spaceFireAcc >= 0.95) {
    bot._spaceFireAcc = 0;
    sendBotAction(bot, 'space_fire', {
      battleId: ss.battleId,
      role: ss.role || 'wingman',
      fireKind: (bot.strikeSeq % 3 === 0) ? 'gunner_turret' : 'salvo',
      x: Math.round(bot.x),
      y: Math.round(bot.y),
      tx: Math.round(targetX),
      ty: Math.round(targetY),
      angle: Number(aimAngle.toFixed(3)),
      dmg: 105,
      targetKind: 'boss',
      color: bot.color,
      col: bot.color,
      layer: 'space',
    });
    bot.strikeSeq += 1;
  }

  if (bot._spaceShieldAcc >= 4.5) {
    bot._spaceShieldAcc = 0;
    sendBotAction(bot, 'space_fire', {
      battleId: ss.battleId,
      role: ss.role || 'wingman',
      fireKind: 'shield_overdrive',
      x: Math.round(anchorX),
      y: Math.round(anchorY),
      angle: Number(aimAngle.toFixed(3)),
      dmg: 0,
      pct: 0.18,
      color: bot.color,
      col: bot.color,
      layer: 'space',
    });
  }
}

// ============================================================================
//  单 Bot 入站 WebSocket 消息处理
// ============================================================================
function handleBotIncomingMessage(bot, raw) {
  if (!bot || bot.disposed) return;

  if (raw === 'ping') {
    sendBotRaw(bot, 'pong');
    return;
  }
  if (raw === 'pong') {
    bot.lastPongAt = Date.now();
    return;
  }
  if (typeof raw !== 'string') return;

  let msg;
  try {
    msg = JSON.parse(raw);
  } catch (_) {
    return;
  }
  if (!msg || typeof msg !== 'object') return;

  const type = String(msg.type || '');

  if (type === 'ping') {
    sendBotRaw(bot, { type: 'pong', ts: Number(msg.ts) || Date.now() });
    return;
  }

  if (type === 'pong') {
    bot.lastPongAt = Date.now();
    if (Number(msg.ts) > 0) {
      bot.rttMs = Math.max(1, Date.now() - Number(msg.ts));
    }
    return;
  }

  if (type === 'welcome') {
    bot.playerId = String(msg.playerId || bot.playerId || '');
    bot.hostId = String(msg.hostId || '');
    bot.isHost = Boolean(msg.isHost);
    bot.roomCode = String(msg.roomCode || bot.roomCode || '');
    if (typeof msg.color === 'string' && msg.color) bot.color = msg.color;
    bot.worldMeta = (msg.worldMeta && typeof msg.worldMeta === 'object') ? { ...msg.worldMeta } : null;
    if (bot.worldMeta && Number.isFinite(Number(bot.worldMeta.worldSeed))) {
      bot.worldSeed = Math.round(Number(bot.worldMeta.worldSeed));
    }
    bot.worldId = String(bot.worldMeta?.worldId || `${bot.roomCode}:${bot.worldSeed}`);
    bot.connected = true;
    bot.welcomed = true;

    // Immediately broadcast initial state carrying compact ap + facingDir
    sendBotState(bot, { includeAp: true, force: true });

    if (typeof bot._onWelcome === 'function') {
      const fn = bot._onWelcome;
      bot._onWelcome = null;
      fn(msg);
    }
    return;
  }

  if (type === 'host_changed') {
    bot.hostId = String(msg.hostId || '');
    bot.isHost = Boolean(bot.playerId && bot.hostId === bot.playerId);
    return;
  }

  if (type === 'player_left') {
    if (msg.hostId) {
      bot.hostId = String(msg.hostId);
      bot.isHost = Boolean(bot.playerId && bot.hostId === bot.playerId);
    }
    if (msg.playerId && msg.playerId === bot.gunnerOwnerId) {
      bot.gunnerVehicleId = null;
      bot.gunnerOwnerId = null;
      bot.gunnerConfirmed = false;
    }
    return;
  }

  if (type !== 'action') return;
  const kind = String(msg.kind || '');
  const payload = (msg.payload && typeof msg.payload === 'object') ? msg.payload : {};

  // 1) Revive handshake: immediately acknowledge rescue with authoritative revive_ack
  if (kind === 'revive_complete') {
    const targetId = String(payload.targetPlayerId || payload.targetId || '');
    if (targetId && targetId === bot.playerId) {
      bot.downed = false;
      bot.downedTimer = 0;
      bot.hp = 120;
      bot.maxHp = 200;
      bot.anim = 'idle';
      const rescuerId = String(msg.playerId || payload.rescuerPlayerId || '');
      sendBotAction(bot, 'revive_ack', {
        rescuerPlayerId: rescuerId,
        rescuerId,
        revivedPlayerId: bot.playerId,
        revivedName: bot.nickname,
        accepted: true,
        ok: true,
        hpRatio: 0.6,
        hp: 120,
        maxHp: 200,
        ...(payload.reviveId ? { reviveId: String(payload.reviveId) } : {}),
      });
      sendBotState(bot);
    }
    return;
  }

  // 2) Vehicle gunner seat confirmation
  if (kind === 'gunner_seat_ack') {
    const targetGunner = String(payload.gunnerPlayerId || payload.gunnerPeerId || '');
    if (targetGunner === bot.playerId) {
      const accepted = payload.accepted !== undefined ? Boolean(payload.accepted) : Boolean(payload.ok);
      if (accepted) {
        bot.gunnerVehicleId = String(payload.vehicleId || '');
        bot.gunnerOwnerId = String(payload.driverPlayerId || msg.playerId || '');
        bot.gunnerConfirmed = Boolean(bot.gunnerVehicleId);
      } else {
        bot.gunnerVehicleId = null;
        bot.gunnerOwnerId = null;
        bot.gunnerConfirmed = false;
      }
      sendBotState(bot);
    }
    return;
  }

  if (kind === 'vehicle_gunner_leave') {
    const vehId = String(payload.vehicleId || '');
    if (bot.gunnerVehicleId && (!vehId || vehId === bot.gunnerVehicleId)) {
      if (msg.playerId === bot.gunnerOwnerId || payload.gunnerPlayerId === bot.playerId) {
        bot.gunnerVehicleId = null;
        bot.gunnerOwnerId = null;
        bot.gunnerConfirmed = false;
      }
    }
    return;
  }

  // 3) Server-confirmed coop_drop_spawn mirror for Host testing:
  //    multiplayer.js gates inbound coop_drop_spawn to hostId, so when local player is Host,
  //    mirror our server-assigned dropId into local activeDrops so [F] claims it atomically via WS!
  if (kind === 'coop_drop_spawn') {
    const dropId = String(payload.dropId || '');
    if (
      dropId
      && payload.fromPlayerId === bot.playerId
      && bot.game?.multiplayer?.isHost
      && !bot.game?._netAuthority?.activeDrops?.has(dropId)
    ) {
      try {
        NetAuthority.handleCoopDropSpawn(bot.game, msg);
      } catch (_) {}
    }
    return;
  }

  // 4) 6-Floor Procedural Secret Realm invite & state sync
  if (kind === 'realm_invite') {
    if (!payload.runId) return;
    if (bot.behavior === 'endgame_companion' || bot.autoJoinEndgame !== false) {
      joinBotSecretRealm(bot, payload);
    }
    return;
  }

  if (kind === 'realm_sync') {
    if (bot.realmState && (!payload.runId || payload.runId === bot.realmState.runId)) {
      if (payload.nodeId) bot.realmState.nodeId = String(payload.nodeId);
      if (Number.isFinite(Number(payload.floor))) bot.realmState.floor = Math.round(Number(payload.floor));
      if (Array.isArray(payload.enemies)) bot.realmState.enemies = payload.enemies;
      if (Number.isFinite(Number(payload.puzzleStep))) bot.realmState.puzzleStep = Math.round(Number(payload.puzzleStep));
      if (payload.puzzleSolved !== undefined) bot.realmState.puzzleSolved = Boolean(payload.puzzleSolved);
      if (payload.cleared !== undefined) bot.realmState.cleared = Boolean(payload.cleared);
    }
    return;
  }

  if (kind === 'realm_leave' || (kind === 'realm_loot' && (payload.isFinal || payload.isBossClear))) {
    if (bot.realmState && (!payload.runId || payload.runId === bot.realmState.runId)) {
      if (kind === 'realm_loot' || msg.playerId === bot.hostId) {
        bot.realmState = null;
        if (bot.layer === 'realm') {
          bot.layer = bot.game?.activeLayer || 'surface';
          sendBotState(bot);
        }
      }
    }
    return;
  }

  // 5) 360-Deg Deep Space Battle invite & state sync
  if (kind === 'space_invite') {
    if (!payload.battleId) return;
    if (bot.behavior === 'endgame_companion' || bot.autoJoinEndgame !== false) {
      joinBotSpaceBattle(bot, { ...payload, role: 'wingman' });
    }
    return;
  }

  if (kind === 'space_sync') {
    if (bot.spaceState && (!payload.battleId || payload.battleId === bot.spaceState.battleId)) {
      if (payload.flagship && typeof payload.flagship === 'object') {
        bot.spaceState.flagship = {
          x: Number(payload.flagship.x ?? bot.spaceState.flagship?.x ?? 1150),
          y: Number(payload.flagship.y ?? bot.spaceState.flagship?.y ?? 1100),
        };
      }
      if (payload.boss && typeof payload.boss === 'object') {
        bot.spaceState.boss = {
          x: Number(payload.boss.x ?? bot.spaceState.boss?.x ?? 2400),
          y: Number(payload.boss.y ?? bot.spaceState.boss?.y ?? 1100),
          hp: Number(payload.boss.hp ?? 0),
        };
      }
      if (Array.isArray(payload.enemies)) {
        bot.spaceState.enemies = payload.enemies;
      }
    }
    return;
  }

  if (kind === 'space_victory' || kind === 'space_leave') {
    if (bot.spaceState && (!payload.battleId || payload.battleId === bot.spaceState.battleId)) {
      if (kind === 'space_victory' || msg.playerId === bot.hostId) {
        bot.spaceState = null;
        if (bot.layer === 'space') {
          bot.layer = bot.game?.activeLayer || 'surface';
          sendBotState(bot);
        }
      }
    }
  }
}

// ============================================================================
//  20Hz 行为驱动主循环
// ============================================================================
function tickSingleBot(bot, dt) {
  if (!bot || bot.disposed || !bot.connected || !bot.welcomed) return;
  const game = bot.game;
  if (!game) return;

  if (bot._attackAnimTimer > 0) {
    bot._attackAnimTimer = Math.max(0, bot._attackAnimTimer - dt);
  }

  // If a realm or space session ended locally while bot is on that layer, return smoothly to surface
  if (bot.layer === 'realm' && !game.secretRealm?.active && !bot.realmState?.runId) {
    bot.layer = game.activeLayer || 'surface';
  }
  if (bot.layer === 'space' && !game.spaceBattle?.active && !bot.spaceState?.battleId) {
    bot.layer = game.activeLayer || 'surface';
  }

  // If bot auto-joined realm or space (via invite or endgame_companion), run endgame AI
  if (bot.layer === 'realm' && (bot.realmState?.runId || game.secretRealm?.active)) {
    if (!bot.realmState?.joined && game.secretRealm?.active) {
      joinBotSecretRealm(bot, { runId: game.secretRealm.runId });
    }
    stepBotRealmCombat(bot, dt);
    sendBotState(bot);
    return;
  }

  if (bot.layer === 'space' && (bot.spaceState?.battleId || game.spaceBattle?.active)) {
    if (!bot.spaceState?.joined && game.spaceBattle?.active && game.spaceBattle.coop?.battleId) {
      joinBotSpaceBattle(bot, { battleId: game.spaceBattle.coop.battleId, role: 'wingman' });
    }
    stepBotSpaceCombat(bot, dt);
    sendBotState(bot);
    return;
  }

  const { x: px, y: py } = getPlayerPos(game);
  const mode = bot.behavior || 'orbit_spar';

  if (mode === 'orbit_spar') {
    bot.layer = game.activeLayer || 'surface';
    const radius = 76 + ((bot.index % 4) * 12); // 76, 88, 100, 112px
    bot.orbitPhase = (bot.orbitPhase + dt * 1.15) % (Math.PI * 2);
    const nextX = px + Math.cos(bot.orbitPhase) * radius;
    const nextY = py + Math.sin(bot.orbitPhase) * radius;
    bot.vx = (nextX - bot.x) / dt;
    bot.vy = (nextY - bot.y) / dt;
    bot.x = nextX;
    bot.y = nextY;
    if (bot._attackAnimTimer <= 0) {
      bot.facing = Math.atan2(bot.vy, bot.vx);
      bot.facingDir = CombatAnim.angleToCardinalDir(bot.facing, bot.facingDir || 'south');
      bot.anim = 'walk';
    }

    bot._sparAcc += dt;
    if (bot._sparAcc >= 1.4) {
      bot._sparAcc = 0;
      performOrbitSparStrike(bot);
      return;
    }
    sendBotState(bot);
    return;
  }

  if (mode === 'follow_idle') {
    bot.layer = game.activeLayer || 'surface';
    const standX = px + 60 + bot.index * 34;
    const standY = py + ((bot.index % 2) === 0 ? 0 : 28);
    const dx = standX - bot.x;
    const dy = standY - bot.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 6) {
      const step = Math.min(dist, 190 * dt);
      bot.vx = (dx / dist) * (step / dt);
      bot.vy = (dy / dist) * (step / dt);
      bot.x += (dx / dist) * step;
      bot.y += (dy / dist) * step;
      bot.anim = 'walk';
    } else {
      bot.x = standX;
      bot.y = standY;
      bot.vx = 0;
      bot.vy = 0;
      bot.anim = 'idle';
    }
    const dir = VALID_DIRS.has(bot.forcedFacingDir) ? bot.forcedFacingDir : 'east';
    bot.facingDir = dir;
    bot.facing = DIR_TO_ANGLE[dir];
    sendBotState(bot);
    return;
  }

  if (mode === 'downed_sos') {
    bot.layer = game.activeLayer || 'surface';
    if (bot.downed) {
      bot.downedTimer = Math.max(1, bot.downedTimer - dt);
      bot.vx = 0;
      bot.vy = 0;
      bot.anim = 'downed';
    } else {
      // Recently revived by local player: stand ready beside player
      bot.vx = 0;
      bot.vy = 0;
      bot.anim = 'idle';
    }
    sendBotState(bot);
    return;
  }

  if (mode === 'vehicle_gunner') {
    bot.layer = 'surface';
    const veh = findPlayerVehicle(game);
    if (!veh) {
      // No vehicle present yet: wait cleanly near player
      bot.x = px + 64 + bot.index * 28;
      bot.y = py;
      bot.vx = 0;
      bot.vy = 0;
      bot.anim = 'idle';
      sendBotState(bot);
      return;
    }

    if (!bot.gunnerConfirmed || bot.gunnerVehicleId !== veh.id) {
      const now = Date.now();
      if (now - bot._lastGunnerJoinAt >= 1800) {
        requestBotVehicleGunnerJoin(bot, veh);
      }
      bot.x = Number(veh.x) || bot.x;
      bot.y = Number(veh.y) || bot.y;
      bot.vx = 0;
      bot.vy = 0;
      bot.anim = 'idle';
      sendBotState(bot);
      return;
    }

    // Confirmed in gunner seat: ride vehicle & sweep 360 degrees firing bursts every 0.6s
    bot.x = Number(veh.x) || bot.x;
    bot.y = Number(veh.y) || bot.y;
    bot.vx = 0;
    bot.vy = 0;
    bot.gunnerAngle = (bot.gunnerAngle + dt * 2.1) % (Math.PI * 2);
    bot.facing = bot.gunnerAngle;
    bot.facingDir = CombatAnim.angleToCardinalDir(bot.gunnerAngle, bot.facingDir || 'east');
    bot.anim = bot._attackAnimTimer > 0 ? 'attack' : 'drive';

    bot._gunnerFireAcc += dt;
    if (bot._gunnerFireAcc >= 0.6) {
      bot._gunnerFireAcc = 0;
      fireBotVehicleGunnerBurst(bot, veh);
    }
    sendBotState(bot);
    return;
  }

  if (mode === 'gift_and_treasury') {
    bot.layer = game.activeLayer || 'surface';
    bot.x = px + 52 + bot.index * 26;
    bot.y = py - 8;
    bot.vx = 0;
    bot.vy = 0;
    bot.facingDir = 'west';
    bot.facing = DIR_TO_ANGLE.west;
    bot.anim = 'idle';

    if (bot._giftPending) {
      bot._giftPending = false;
      emitBotGiftDrop(bot, { itemId: 'spirit_stone', qty: 15 });
      emitBotTreasuryDeposit(bot, {
        cmdId: 'treasury:deposit',
        args: { itemId: 'spirit_stone', qty: 10, fromBot: true },
      });
    }
    sendBotState(bot);
    return;
  }

  if (mode === 'endgame_companion') {
    if (game.secretRealm?.active && game.secretRealm.runId) {
      joinBotSecretRealm(bot, {
        runId: game.secretRealm.runId,
        themeId: game.secretRealm.themeId,
        seed: game.secretRealm.seed,
        nodeId: game.secretRealm.currentNodeId,
      });
      stepBotRealmCombat(bot, dt);
      sendBotState(bot);
      return;
    }
    if (game.spaceBattle?.active && game.spaceBattle.coop?.battleId) {
      joinBotSpaceBattle(bot, {
        battleId: game.spaceBattle.coop.battleId,
        scaleIndex: game.spaceBattle.scaleIndex,
        role: 'wingman',
      });
      stepBotSpaceCombat(bot, dt);
      sendBotState(bot);
      return;
    }

    // Idle escort until player enters Secret Realm or Space Battle
    bot.layer = game.activeLayer || 'surface';
    const radius = 86 + (bot.index % 3) * 14;
    bot.orbitPhase = (bot.orbitPhase + dt * 0.9) % (Math.PI * 2);
    const nextX = px + Math.cos(bot.orbitPhase) * radius;
    const nextY = py + Math.sin(bot.orbitPhase) * radius;
    bot.vx = (nextX - bot.x) / dt;
    bot.vy = (nextY - bot.y) / dt;
    bot.x = nextX;
    bot.y = nextY;
    bot.facing = Math.atan2(bot.vy, bot.vx);
    bot.facingDir = CombatAnim.angleToCardinalDir(bot.facing, bot.facingDir || 'south');
    bot.anim = 'walk';
    sendBotState(bot);
  }
}

function ensureBehaviorLoopRunning(game) {
  const { bots, mgr } = ensureBotStore(game);
  if (bots.length === 0) {
    if (mgr.loopTimer) {
      clearInterval(mgr.loopTimer);
      mgr.loopTimer = null;
    }
    _activeGames.delete(game);
    return;
  }
  _activeGames.add(game);
  bindGlobalBeforeUnloadOnce();
  if (mgr.loopTimer) return;

  const dt = DEV_BOT_TICK_MS / 1000;
  mgr.loopTimer = setInterval(() => {
    const active = game._devBotPeers;
    if (!Array.isArray(active) || active.length === 0) {
      clearInterval(mgr.loopTimer);
      mgr.loopTimer = null;
      _activeGames.delete(game);
      return;
    }
    for (let i = 0; i < active.length; i++) {
      try {
        tickSingleBot(active[i], dt);
      } catch (_) {}
    }
  }, DEV_BOT_TICK_MS);
}

function summarizeBot(bot) {
  return {
    botId: bot.botId,
    playerId: bot.playerId,
    nickname: bot.nickname,
    color: bot.color,
    lineageId: bot.lineageId,
    lineageName: bot.lineageName,
    lineageIdx: bot.lineageIdx,
    behavior: bot.behavior,
    transport: bot.transport,
    connected: Boolean(bot.connected),
    welcomed: Boolean(bot.welcomed),
    isHost: Boolean(bot.isHost),
    roomCode: bot.roomCode,
    layer: bot.layer,
    x: Math.round(bot.x),
    y: Math.round(bot.y),
    facingDir: bot.facingDir,
    forcedFacingDir: bot.forcedFacingDir,
    anim: bot.anim,
    hp: Math.round(bot.hp),
    maxHp: Math.round(bot.maxHp),
    downed: Boolean(bot.downed),
    downedTimer: Number(Number(bot.downedTimer || 0).toFixed(1)),
    strikeSeq: bot.strikeSeq,
    gunnerVehicleId: bot.gunnerVehicleId,
    gunnerOwnerId: bot.gunnerOwnerId,
    realmRunId: bot.realmState?.runId || '',
    spaceBattleId: bot.spaceState?.battleId || '',
    ap: bot.ap,
  };
}

// ============================================================================
//  公开 API 1：spawnDevBotPeer(game, opts = {})
// ============================================================================
export async function spawnDevBotPeer(game, opts = {}) {
  if (!game || typeof game !== 'object') {
    return { ok: false, reason: 'invalid_game' };
  }
  const { bots } = ensureBotStore(game);
  if (bots.length >= MAX_DEV_BOTS) {
    return { ok: false, reason: 'max_bots_reached', maxBots: MAX_DEV_BOTS, count: bots.length };
  }
  if (game.multiplayer?.connected && (game.multiplayer.remotePlayers?.length || 0) + 1 >= 8) {
    return { ok: false, reason: 'room_full', maxPlayers: 8 };
  }

  let useSynthetic = Boolean(opts?.offlineOnly);
  const WS = resolveWsCtor(game, opts);
  if (!WS) useSynthetic = true;

  // Auto-create room if local player is not yet connected
  if (!useSynthetic && !game.multiplayer?.connected) {
    const createRes = Multiplayer.createRoom(game, opts?.hostNickname || game.player?.name || '太初掌门');
    if (!createRes?.ok) {
      useSynthetic = true;
    } else {
      const joinedOk = await waitUntil(
        () => Boolean(game.multiplayer?.connected && game.multiplayer?._welcomed),
        opts?.connectTimeoutMs ?? 2500,
        50
      );
      if (!joinedOk) {
        useSynthetic = true;
      }
    }
  }

  if (!useSynthetic && (!game.multiplayer?.connected || !game.multiplayer?.roomCode)) {
    useSynthetic = true;
  }

  const seq = _globalBotSeq++;
  const botIndex = bots.length;
  const lineageIdx = pickDistinctNonHumanLineage(game, opts);
  const { appearance, ap, lineageDef } = buildBotAppearance(lineageIdx, seq, opts);
  const defaultNick = `${lineageDef.name.slice(0, 4)}·试剑${seq}`;
  const botNick = sanitizeNick(opts?.nickname || defaultNick, defaultNick);
  const { x: px, y: py } = getPlayerPos(game);
  const initialPhase = (botIndex * Math.PI * 2) / Math.max(1, MAX_DEV_BOTS);
  const initialRadius = 76 + ((botIndex % 4) * 12);
  const initialBehavior = (typeof opts?.behavior === 'string' && VALID_MODES.has(opts.behavior))
    ? opts.behavior
    : 'orbit_spar';
  const initialFacingDir = normalizeDir(opts?.facingDir, 'east') || 'east';
  const worldSeed = getWorldSeed(game);
  const roomCode = (game.multiplayer?.roomCode && ROOM_CODE_RE.test(game.multiplayer.roomCode))
    ? game.multiplayer.roomCode
    : 'DEVBOT';

  const bot = {
    botId: `devbot_${seq}_${Date.now().toString(36)}`,
    index: botIndex,
    game,
    transport: useSynthetic ? 'synthetic' : 'ws',
    ws: null,
    pingTimer: null,
    disposed: false,
    connected: false,
    welcomed: false,
    playerId: '',
    hostId: String(game.multiplayer?.hostId || ''),
    isHost: false,
    roomCode,
    worldSeed,
    worldId: String(game.multiplayer?.worldId || `${roomCode}:${worldSeed}`),
    worldMeta: null,
    nickname: botNick,
    color: typeof opts?.color === 'string' ? opts.color : BOT_PALETTE[botIndex % BOT_PALETTE.length],
    lineageIdx: appearance.lineageIdx,
    lineageId: lineageDef.id,
    lineageName: lineageDef.name,
    appearance,
    ap,
    weapon: typeof opts?.weapon === 'string' && opts.weapon
      ? opts.weapon
      : (LINEAGE_WEAPONS[lineageDef.id] || 'flying_sword'),
    armor: null,
    relic: null,
    swordFlight: false,
    realm: Math.max(1, Math.min(8, Number(game.player?.realm || 2) + 1)),
    layer: game.activeLayer || 'surface',
    x: px + Math.cos(initialPhase) * initialRadius,
    y: py + Math.sin(initialPhase) * initialRadius,
    vx: 0,
    vy: 0,
    facing: DIR_TO_ANGLE[initialFacingDir],
    facingDir: initialFacingDir,
    forcedFacingDir: initialFacingDir,
    anim: 'idle',
    hp: 200,
    maxHp: 200,
    downed: false,
    downedTimer: 0,
    comboCount: 0,
    strikeSeq: 0,
    strikeProfile: '',
    hurtSeq: 0,
    dashing: false,
    gunnerVehicleId: null,
    gunnerOwnerId: null,
    gunnerConfirmed: false,
    gunnerAngle: 0,
    behavior: initialBehavior,
    autoJoinEndgame: opts?.autoJoinEndgame !== false,
    orbitPhase: initialPhase,
    realmState: null,
    spaceState: null,
    rttMs: 0,
    lastPongAt: 0,
    _sparAcc: 0,
    _gunnerFireAcc: 0,
    _lastGunnerJoinAt: 0,
    _realmActionAcc: 0,
    _spaceFireAcc: 0,
    _spaceShieldAcc: 0,
    _attackAnimTimer: 0,
    _giftPending: initialBehavior === 'gift_and_treasury',
    _lastStateSentAt: 0,
    _pendingStateFlush: false,
    _pendingApFlush: false,
    _onWelcome: null,
  };

  // Attempt real independent WebSocket connection first (unless offlineOnly)
  if (!useSynthetic && WS) {
    const wsBase = resolveWsBaseUrl(game, opts);
    const { sx, sy } = getSpawnTileCoords(game);
    const params = new URLSearchParams({
      nick: botNick,
      seed: String(worldSeed),
      sx: String(sx),
      sy: String(sy),
      ap: JSON.stringify(ap),
    });
    const wsUrl = `${wsBase}/room/${encodeURIComponent(roomCode)}?${params.toString()}`;

    const connectedViaWs = await new Promise((resolve) => {
      let settled = false;
      let timer = null;
      const finish = (ok) => {
        if (settled) return;
        settled = true;
        if (timer) {
          clearTimeout(timer);
          timer = null;
        }
        bot._onWelcome = null;
        resolve(ok);
      };

      let ws;
      try {
        ws = new WS(wsUrl);
      } catch (_) {
        finish(false);
        return;
      }
      bot.ws = ws;
      bot._onWelcome = () => finish(true);

      timer = setTimeout(() => {
        closeSocketSilently(ws, 1000, 'handshake_timeout');
        bot.ws = null;
        finish(false);
      }, opts?.handshakeTimeoutMs ?? 2500);

      ws.onmessage = (evt) => {
        handleBotIncomingMessage(bot, evt?.data);
      };
      ws.onerror = () => {
        if (!settled) {
          closeSocketSilently(ws, 1000, 'handshake_error');
          bot.ws = null;
          finish(false);
        }
      };
      ws.onclose = () => {
        if (!settled) {
          bot.ws = null;
          finish(false);
          return;
        }
        bot.connected = false;
        bot.welcomed = false;
        if (bot.pingTimer) {
          clearInterval(bot.pingTimer);
          bot.pingTimer = null;
        }
      };
    });

    if (connectedViaWs) {
      bot.transport = 'ws';
      bot.pingTimer = setInterval(() => {
        if (bot.disposed || !bot.connected || !bot.ws || bot.ws.readyState !== 1) return;
        sendBotRaw(bot, { type: 'ping', ts: Date.now() });
      }, KEEPALIVE_PING_MS);
    } else {
      useSynthetic = true;
    }
  }

  // Offline / file: fallback via synthetic local peer injection
  if (useSynthetic) {
    const mp = ensureOfflineMultiplayerReady(game, roomCode);
    bot.transport = 'synthetic';
    bot.ws = null;
    bot.roomCode = mp.roomCode || roomCode;
    bot.worldSeed = mp.worldSeed ?? worldSeed;
    bot.worldId = mp.worldId || `${bot.roomCode}:${bot.worldSeed}`;
    bot.hostId = mp.hostId || mp.playerId || 'local_dev_host';
    bot.isHost = false;
    bot.playerId = `devbot_peer_${seq}_${Date.now().toString(36)}`;
    bot.connected = true;
    bot.welcomed = true;

    Multiplayer.handleIncomingCoopMessage(game, {
      type: 'player_joined',
      player: buildSyntheticPublicPlayer(bot),
      hostId: bot.hostId,
      serverTime: Date.now(),
    });
    sendBotState(bot, { includeAp: true, force: true });
  }

  bots.push(bot);
  ensureBehaviorLoopRunning(game);

  // Run entry action for special initial behaviors
  if (initialBehavior === 'downed_sos') {
    enterBotDownedSos(bot, opts);
  } else if (initialBehavior === 'gift_and_treasury') {
    bot._giftPending = false;
    emitBotGiftDrop(bot, { itemId: 'spirit_stone', qty: 15 });
    emitBotTreasuryDeposit(bot, {
      cmdId: 'treasury:deposit',
      args: { itemId: 'spirit_stone', qty: 10, fromBot: true },
    });
  } else if (initialBehavior === 'endgame_companion') {
    if (game.secretRealm?.active && game.secretRealm.runId) {
      joinBotSecretRealm(bot, { runId: game.secretRealm.runId });
    } else if (game.spaceBattle?.active && game.spaceBattle.coop?.battleId) {
      joinBotSpaceBattle(bot, { battleId: game.spaceBattle.coop.battleId, role: 'wingman' });
    }
  }

  return {
    ok: true,
    botId: bot.botId,
    playerId: bot.playerId,
    roomCode: bot.roomCode,
    transport: bot.transport,
    lineage: bot.lineageName,
    lineageId: bot.lineageId,
    count: bots.length,
    bot: summarizeBot(bot),
  };
}

// ============================================================================
//  公开 API 2 & 3 & 4：removeDevBotPeer / removeAllDevBots / listDevBots
// ============================================================================
function disposeBotInstance(bot) {
  if (!bot || bot.disposed) return;

  // Release seated/endgame presence cleanly before closing socket
  if (bot.connected) {
    try { leaveBotVehicleGunner(bot); } catch (_) {}
    try { leaveBotSecretRealm(bot, 'dev_bot_removed'); } catch (_) {}
    try { leaveBotSpaceBattle(bot, 'dev_bot_removed'); } catch (_) {}
  }

  bot.disposed = true;
  bot.connected = false;
  bot.welcomed = false;

  if (bot.pingTimer) {
    clearInterval(bot.pingTimer);
    bot.pingTimer = null;
  }
  if (bot.ws) {
    closeSocketSilently(bot.ws, 1000, 'dev_bot_removed');
    bot.ws = null;
  }

  if (bot.transport === 'synthetic' && bot.game && bot.playerId) {
    try {
      Multiplayer.handleIncomingCoopMessage(bot.game, {
        type: 'player_left',
        playerId: bot.playerId,
        nickname: bot.nickname,
        hostId: bot.game.multiplayer?.hostId || '',
        serverTime: Date.now(),
      });
    } catch (_) {}
  }
}

export function removeDevBotPeer(game, botId) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  const { bots, mgr } = ensureBotStore(game);
  const idx = bots.findIndex((b) => b && (b.botId === botId || b.playerId === botId));
  if (idx < 0) {
    return { ok: false, reason: 'bot_not_found' };
  }
  const [bot] = bots.splice(idx, 1);
  disposeBotInstance(bot);

  // Re-index remaining bots so orbit spacing stays even
  for (let i = 0; i < bots.length; i++) {
    bots[i].index = i;
  }
  if (bots.length === 0) {
    if (mgr.loopTimer) {
      clearInterval(mgr.loopTimer);
      mgr.loopTimer = null;
    }
    _activeGames.delete(game);
  }
  return {
    ok: true,
    botId: bot.botId,
    playerId: bot.playerId,
    remaining: bots.length,
  };
}

export function removeAllDevBots(game) {
  if (!game || typeof game !== 'object') return { ok: false, removed: 0 };
  const { bots, mgr } = ensureBotStore(game);
  const snapshot = bots.splice(0, bots.length);
  for (let i = 0; i < snapshot.length; i++) {
    disposeBotInstance(snapshot[i]);
  }
  if (mgr.loopTimer) {
    clearInterval(mgr.loopTimer);
    mgr.loopTimer = null;
  }
  for (const tempWs of Array.from(mgr.tempSockets)) {
    closeSocketSilently(tempWs, 1000, 'dev_cleanup');
  }
  mgr.tempSockets.clear();
  _activeGames.delete(game);
  return { ok: true, removed: snapshot.length };
}

export function listDevBots(game) {
  if (!game || !Array.isArray(game._devBotPeers)) return [];
  return game._devBotPeers.filter((b) => b && !b.disposed).map(summarizeBot);
}

// ============================================================================
//  公开 API 5 & 6 & 7：setDevBotBehavior / setDevBotFacing / triggerDevBotOneShot
// ============================================================================
function selectTargetBots(game, opts = {}) {
  if (!game || !Array.isArray(game._devBotPeers)) return [];
  const alive = game._devBotPeers.filter((b) => b && !b.disposed);
  if (opts?.botId) {
    return alive.filter((b) => b.botId === opts.botId || b.playerId === opts.botId);
  }
  return alive;
}

export function setDevBotBehavior(game, mode, opts = {}) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  if (typeof mode !== 'string' || !VALID_MODES.has(mode)) {
    return { ok: false, reason: 'invalid_mode', validModes: DEV_BOT_MODES };
  }
  const targets = selectTargetBots(game, opts);
  const optDir = normalizeDir(opts?.facingDir, null);

  for (const bot of targets) {
    const prevMode = bot.behavior;

    // Clean exit from previous mode
    if (prevMode === 'downed_sos' && mode !== 'downed_sos') {
      clearBotDownedState(bot);
    }
    if (prevMode === 'vehicle_gunner' && mode !== 'vehicle_gunner') {
      leaveBotVehicleGunner(bot);
    }
    if (prevMode === 'endgame_companion' && mode !== 'endgame_companion') {
      leaveBotSecretRealm(bot, 'mode_switch');
      leaveBotSpaceBattle(bot, 'mode_switch');
    }

    bot.behavior = mode;
    if (optDir) {
      bot.forcedFacingDir = optDir;
    }

    // Immediate entry actions
    if (mode === 'follow_idle') {
      const dir = VALID_DIRS.has(bot.forcedFacingDir) ? bot.forcedFacingDir : 'east';
      bot.forcedFacingDir = dir;
      bot.facingDir = dir;
      bot.facing = DIR_TO_ANGLE[dir];
      bot.anim = 'idle';
      sendBotState(bot);
    } else if (mode === 'downed_sos') {
      enterBotDownedSos(bot, opts);
    } else if (mode === 'vehicle_gunner') {
      bot._lastGunnerJoinAt = 0;
      bot._gunnerFireAcc = 0;
      const veh = findPlayerVehicle(game);
      if (veh) requestBotVehicleGunnerJoin(bot, veh);
    } else if (mode === 'gift_and_treasury') {
      bot._giftPending = false;
      emitBotGiftDrop(bot, {
        itemId: opts?.dropItemId || 'spirit_stone',
        qty: opts?.dropQty ?? 15,
      });
      emitBotTreasuryDeposit(bot, {
        cmdId: 'treasury:deposit',
        args: {
          itemId: opts?.treasuryItemId || 'spirit_stone',
          qty: opts?.treasuryQty ?? 10,
          fromBot: true,
        },
      });
    } else if (mode === 'endgame_companion') {
      if (game.secretRealm?.active && game.secretRealm.runId) {
        joinBotSecretRealm(bot, {
          runId: game.secretRealm.runId,
          themeId: game.secretRealm.themeId,
          seed: game.secretRealm.seed,
          nodeId: game.secretRealm.currentNodeId,
        });
      } else if (game.spaceBattle?.active && game.spaceBattle.coop?.battleId) {
        joinBotSpaceBattle(bot, {
          battleId: game.spaceBattle.coop.battleId,
          scaleIndex: game.spaceBattle.scaleIndex,
          role: opts?.spaceRole || 'wingman',
        });
      }
    } else if (mode === 'orbit_spar') {
      bot._sparAcc = 0;
      sendBotState(bot);
    }
  }

  return {
    ok: true,
    mode,
    updated: targets.length,
    botIds: targets.map((b) => b.botId),
  };
}

export function setDevBotFacing(game, dir, opts = {}) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  const canon = normalizeDir(dir, null);
  if (!canon) {
    return { ok: false, reason: 'invalid_facing', validDirs: ['south', 'east', 'north', 'west'] };
  }
  const targets = selectTargetBots(game, opts);
  for (const bot of targets) {
    bot.forcedFacingDir = canon;
    bot.facingDir = canon;
    bot.facing = DIR_TO_ANGLE[canon];
    sendBotState(bot);
  }
  return {
    ok: true,
    dir: canon,
    updated: targets.length,
    botIds: targets.map((b) => b.botId),
  };
}

function executeOneShotOnBot(bot, actionKind, opts = {}) {
  const kind = String(actionKind || '').trim();
  const game = bot.game;

  if (kind === 'chat' || kind === 'chat_bubble') {
    const text = String(opts?.text || '道友久仰，联机试剑正是时候！').slice(0, 48);
    const sent = sendBotAction(bot, 'chat_bubble', { text });
    return { ok: sent, text };
  }

  if (kind === 'attack' || kind === 'spar' || kind === 'strike') {
    const res = performOrbitSparStrike(bot);
    return { ok: true, ...res };
  }

  if (kind === 'downed' || kind === 'downed_sos' || kind === 'player_downed') {
    enterBotDownedSos(bot, opts);
    return { ok: true, downed: true, downedTimer: bot.downedTimer };
  }

  if (kind === 'revive_ack') {
    bot.downed = false;
    bot.downedTimer = 0;
    bot.hp = 120;
    bot.maxHp = 200;
    bot.anim = 'idle';
    const rescuerId = String(opts?.rescuerPlayerId || game.multiplayer?.playerId || '');
    const sent = sendBotAction(bot, 'revive_ack', {
      rescuerPlayerId: rescuerId,
      rescuerId,
      revivedPlayerId: bot.playerId,
      revivedName: bot.nickname,
      accepted: true,
      ok: true,
      hpRatio: 0.6,
      hp: 120,
      maxHp: 200,
      ...(opts?.reviveId ? { reviveId: String(opts.reviveId) } : {}),
    });
    sendBotState(bot);
    return { ok: sent };
  }

  if (kind === 'gunner_join' || kind === 'vehicle_gunner_join') {
    const veh = (opts?.vehicleId && typeof VehiclesMod.getVehicleById === 'function')
      ? VehiclesMod.getVehicleById(game, opts.vehicleId)
      : findPlayerVehicle(game);
    if (!veh) return { ok: false, reason: 'no_vehicle' };
    const sent = requestBotVehicleGunnerJoin(bot, veh);
    return { ok: sent, vehicleId: veh.id };
  }

  if (kind === 'gunner_fire' || kind === 'vehicle_gunner_fire') {
    const veh = findPlayerVehicle(game);
    if (Number.isFinite(Number(opts?.angle))) bot.gunnerAngle = Number(opts.angle);
    const sent = fireBotVehicleGunnerBurst(bot, veh);
    return { ok: sent, vehicleId: bot.gunnerVehicleId || veh?.id || '' };
  }

  if (kind === 'gunner_leave' || kind === 'vehicle_gunner_leave') {
    return { ok: leaveBotVehicleGunner(bot) };
  }

  if (kind === 'gift' || kind === 'coop_drop_spawn' || kind === 'drop_gift') {
    const sent = emitBotGiftDrop(bot, opts);
    return { ok: sent };
  }

  if (kind === 'treasury_deposit' || kind === 'treasury' || kind === 'coop_rpc_req') {
    const sent = emitBotTreasuryDeposit(bot, opts);
    return { ok: sent };
  }

  if (kind === 'gift_and_treasury') {
    const dropOk = emitBotGiftDrop(bot, { itemId: opts?.dropItemId || 'spirit_stone', qty: opts?.dropQty ?? 15 });
    const rpcOk = emitBotTreasuryDeposit(bot, {
      cmdId: 'treasury:deposit',
      args: { itemId: opts?.treasuryItemId || 'spirit_stone', qty: opts?.treasuryQty ?? 10, fromBot: true },
    });
    return { ok: Boolean(dropOk && rpcOk), dropOk, rpcOk };
  }

  if (kind === 'realm_join') {
    const ok = joinBotSecretRealm(bot, opts);
    return { ok, runId: bot.realmState?.runId || '' };
  }

  if (kind === 'realm_puzzle') {
    const runId = String(opts?.runId || bot.realmState?.runId || game.secretRealm?.runId || '');
    if (!runId) return { ok: false, reason: 'no_active_realm' };
    const step = Number.isInteger(opts?.pillarOrder)
      ? opts.pillarOrder
      : clamp(Math.floor(Number(game.secretRealm?.puzzleStep ?? bot.realmState?.puzzleStep ?? 0)), 0, WUXING_KEYS.length - 1);
    const key = String(opts?.pillarKey || WUXING_KEYS[step] || 'metal');
    const nodeId = String(opts?.nodeId || bot.realmState?.nodeId || game.secretRealm?.currentNodeId || 'r_0_0_0');
    const sent = sendBotAction(bot, 'realm_puzzle', {
      runId,
      nodeId,
      pillarOrder: step,
      pillarIdx: step,
      pillarKey: key,
      element: key,
      puzzleStep: step + 1,
      progress: step + 1,
      layer: 'realm',
    });
    return { ok: sent, pillarOrder: step, pillarKey: key };
  }

  if (kind === 'space_join') {
    const ok = joinBotSpaceBattle(bot, opts);
    return { ok, battleId: bot.spaceState?.battleId || '' };
  }

  if (kind === 'space_fire') {
    const battleId = String(opts?.battleId || bot.spaceState?.battleId || game.spaceBattle?.coop?.battleId || '');
    if (!battleId) return { ok: false, reason: 'no_active_space_battle' };
    const tx = Math.round(Number(opts?.tx ?? bot.spaceState?.boss?.x ?? game.spaceBattle?.boss?.x ?? 2400));
    const ty = Math.round(Number(opts?.ty ?? bot.spaceState?.boss?.y ?? game.spaceBattle?.boss?.y ?? 1100));
    const ang = Number.isFinite(Number(opts?.angle)) ? Number(opts.angle) : Math.atan2(ty - bot.y, tx - bot.x);
    const sent = sendBotAction(bot, 'space_fire', {
      battleId,
      role: String(opts?.role || bot.spaceState?.role || 'wingman'),
      fireKind: String(opts?.fireKind || 'salvo'),
      x: Math.round(bot.x),
      y: Math.round(bot.y),
      tx,
      ty,
      angle: Number(ang.toFixed(3)),
      dmg: Math.max(0, Math.round(Number(opts?.dmg ?? 110))),
      targetKind: String(opts?.targetKind || 'boss'),
      color: bot.color,
      col: bot.color,
      layer: 'space',
    });
    return { ok: sent, battleId };
  }

  if (kind === 'shield_overdrive') {
    const battleId = String(opts?.battleId || bot.spaceState?.battleId || game.spaceBattle?.coop?.battleId || '');
    if (!battleId) return { ok: false, reason: 'no_active_space_battle' };
    const fx = Math.round(Number(bot.spaceState?.flagship?.x ?? game.spaceBattle?.flagship?.x ?? bot.x));
    const fy = Math.round(Number(bot.spaceState?.flagship?.y ?? game.spaceBattle?.flagship?.y ?? bot.y));
    const sent = sendBotAction(bot, 'space_fire', {
      battleId,
      role: String(opts?.role || bot.spaceState?.role || 'wingman'),
      fireKind: 'shield_overdrive',
      x: fx,
      y: fy,
      angle: Number(bot.facing.toFixed(3)),
      dmg: 0,
      pct: clamp(Number(opts?.pct ?? 0.18), 0.05, 0.25),
      color: bot.color,
      col: bot.color,
      layer: 'space',
    });
    return { ok: sent, battleId };
  }

  if (kind === 'dash') {
    bot.dashing = true;
    bot.anim = 'dash';
    bot.x += Math.cos(bot.facing) * 32;
    bot.y += Math.sin(bot.facing) * 32;
    sendBotState(bot);
    bot.dashing = false;
    return { ok: true };
  }

  if (kind === 'reroll_appearance') {
    const nextLin = 1 + ((bot.lineageIdx) % Math.max(1, CharAppearance.LINEAGES.length - 1));
    const { appearance, ap, lineageDef } = buildBotAppearance(nextLin, _globalBotSeq++, opts);
    bot.lineageIdx = appearance.lineageIdx;
    bot.lineageId = lineageDef.id;
    bot.lineageName = lineageDef.name;
    bot.appearance = appearance;
    bot.ap = ap;
    sendBotState(bot, { includeAp: true });
    return { ok: true, lineageIdx: bot.lineageIdx, lineageName: bot.lineageName, ap };
  }

  // Generic pass-through for any explicit Protocol v3.5.0 action payload
  if (kind && opts?.payload && typeof opts.payload === 'object') {
    const sent = sendBotAction(bot, kind, opts.payload);
    return { ok: sent, kind };
  }

  return { ok: false, reason: 'unknown_action_kind' };
}

export function triggerDevBotOneShot(game, actionKind, opts = {}) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  const allTargets = selectTargetBots(game, opts);
  if (allTargets.length === 0) {
    return { ok: false, reason: 'no_active_bots' };
  }
  const chosen = (opts?.all === true || opts?.botId) ? allTargets : [allTargets[0]];
  const results = chosen.map((bot) => ({
    botId: bot.botId,
    playerId: bot.playerId,
    ...executeOneShotOnBot(bot, actionKind, opts),
  }));
  return {
    ok: results.every((r) => r.ok),
    actionKind: String(actionKind || ''),
    count: results.length,
    results,
  };
}

// ============================================================================
//  公开 API 8：simulateHostDisconnectMigration(game, opts = {})
//  - 创建全新房间 -> 临时 Bot 房主先连入并拿到 isHost: true
//  - 本地 game 以客机身份 joinRoom 加入
//  - Bot 房主推送测试 host_snapshot + coopTreasury 物资并等待客机同步
//  - Bot 房主主动断开 WS(1000, 'dev_host_migration') 触发真实 host_changed
//  - 本地玩家晋升 isHost: true 且严格保持 _coopSaveIsolated === true
// ============================================================================
export async function simulateHostDisconnectMigration(game, opts = {}) {
  if (!game || typeof game !== 'object') {
    return { ok: false, reason: 'invalid_game', roomCode: '', promoted: false, prevHostId: '', newHostId: '' };
  }

  const { mgr } = ensureBotStore(game);
  const rawCode = typeof opts?.roomCode === 'string' ? opts.roomCode.trim().toUpperCase() : '';
  const roomCode = ROOM_CODE_RE.test(rawCode) ? rawCode : generateFreshRoomCode('MIG');
  const worldSeed = Math.round(Number(opts?.worldSeed ?? game.worlds?.surface?.seed ?? 2026));
  const { sx, sy } = getSpawnTileCoords(game);
  const treasurySpiritStone = Math.max(1, Math.floor(Number(opts?.treasurySpiritStone ?? 88)));
  const treasuryIron = Math.max(0, Math.floor(Number(opts?.treasuryIron ?? 24)));
  const botHostNick = sanitizeNick(opts?.botHostNickname || '苍龙房主·迁演', '苍龙房主·迁演');
  const WS = resolveWsCtor(game, opts);
  const useOffline = Boolean(opts?.offlineOnly) || !WS;

  // Helper for offline / file: synthetic host migration simulation
  const runSyntheticMigration = () => {
    const mp = ensureOfflineMultiplayerReady(game, roomCode);
    const prevHostId = `dev_bothost_${Date.now().toString(36)}`;
    const localPlayerId = mp.playerId || `dev_guest_${Date.now().toString(36)}`;
    const worldId = `${roomCode}:${worldSeed}`;
    const testTreasury = {
      rev: 1,
      items: {
        spirit_stone: treasurySpiritStone,
        ...(treasuryIron > 0 ? { iron: treasuryIron } : {}),
      },
      logs: [
        {
          ts: Date.now(),
          type: 'deposit',
          actorId: prevHostId,
          actorName: botHostNick,
          itemId: 'spirit_stone',
          qty: treasurySpiritStone,
        },
      ],
    };

    // 1) Local game welcomes as Guest under Bot Host
    Multiplayer.handleIncomingCoopMessage(game, {
      type: 'welcome',
      roomCode,
      playerId: localPlayerId,
      nickname: game.player?.name || mp.nickname || '太初掌门',
      color: '#38f9d7',
      isHost: false,
      hostId: prevHostId,
      worldMeta: {
        roomCode,
        worldSeed,
        worldId,
        day: Math.max(1, Math.round(Number(game.day || 1))),
        seasonIdx: Math.round(Number(game.seasonIdx || 0)),
        timeOfDay: Number(game.timeOfDay ?? 8),
        spawnX: sx,
        spawnY: sy,
      },
      players: [
        {
          playerId: prevHostId,
          nickname: botHostNick,
          color: '#fde047',
          isHost: true,
          x: sx * 32 + 16,
          y: sy * 32 + 16,
          facingDir: 'south',
          layer: 'surface',
        },
      ],
      serverTime: Date.now(),
    });
    game._coopSaveIsolated = true;

    // 2) Bot Host pushes test host_snapshot + coopTreasury
    Multiplayer.handleIncomingCoopMessage(game, {
      type: 'action',
      kind: 'host_snapshot',
      playerId: prevHostId,
      nickname: botHostNick,
      payload: {
        rev: 1,
        patchSeq: 0,
        worldSeed,
        worldId,
        tilesSurface: [],
        tilesCavern: [],
        coopTreasury: testTreasury,
        channels: { coop_treasury: testTreasury },
      },
      ts: Date.now(),
    });

    // 3) Bot Host disconnects -> player_left + host_changed promotes local player
    Multiplayer.handleIncomingCoopMessage(game, {
      type: 'player_left',
      playerId: prevHostId,
      nickname: botHostNick,
      hostId: localPlayerId,
      playerCount: 1,
      serverTime: Date.now(),
    });
    Multiplayer.handleIncomingCoopMessage(game, {
      type: 'host_changed',
      hostId: localPlayerId,
      hostName: mp.nickname,
      serverTime: Date.now(),
    });

    const promoted = Boolean(game.multiplayer?.isHost === true && game.multiplayer?.hostId === localPlayerId);
    return {
      ok: promoted && Boolean(game._coopSaveIsolated),
      roomCode,
      promoted,
      prevHostId,
      newHostId: String(game.multiplayer?.hostId || ''),
      coopSaveIsolated: Boolean(game._coopSaveIsolated),
      treasurySynced: (Number(game.coopTreasury?.items?.spirit_stone) || 0) >= treasurySpiritStone,
      simulated: true,
    };
  };

  if (useOffline) {
    return runSyntheticMigration();
  }

  // Real live WebSocket host migration flow
  const wsBase = resolveWsBaseUrl(game, opts);
  const { ap } = buildBotAppearance(3, _globalBotSeq++);
  const params = new URLSearchParams({
    nick: botHostNick,
    seed: String(worldSeed),
    sx: String(sx),
    sy: String(sy),
    ap: JSON.stringify(ap),
  });
  const hostWsUrl = `${wsBase}/room/${encodeURIComponent(roomCode)}?${params.toString()}`;

  let botHostWs = null;
  let prevHostId = '';

  try {
    // Step 1: Connect temporary Bot Host FIRST and await welcome (isHost: true)
    let guestJoinedOnHost = false;
    let expectedGuestId = '';

    const hostWelcome = await new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(t);
        resolve(val);
      };
      const t = setTimeout(() => done(null), opts?.timeoutMs ?? 3000);

      try {
        botHostWs = new WS(hostWsUrl);
      } catch (_) {
        done(null);
        return;
      }
      mgr.tempSockets.add(botHostWs);

      botHostWs.onmessage = (evt) => {
        const raw = evt?.data;
        if (raw === 'ping') {
          try { botHostWs.send('pong'); } catch (_) {}
          return;
        }
        if (typeof raw !== 'string') return;
        let msg;
        try { msg = JSON.parse(raw); } catch (_) { return; }
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'ping') {
          try { botHostWs.send(JSON.stringify({ type: 'pong', ts: msg.ts || Date.now() })); } catch (_) {}
          return;
        }
        if (msg.type === 'welcome' && !settled) {
          done(msg);
          return;
        }
        if (msg.type === 'player_joined') {
          const joinedPid = String(msg.player?.playerId || '');
          if (!expectedGuestId || joinedPid === expectedGuestId) {
            guestJoinedOnHost = true;
          }
        }
      };
      botHostWs.onerror = () => done(null);
      botHostWs.onclose = () => done(null);
    });

    if (!hostWelcome || !hostWelcome.playerId) {
      if (botHostWs) {
        mgr.tempSockets.delete(botHostWs);
        closeSocketSilently(botHostWs, 1000, 'migration_fallback');
        botHostWs = null;
      }
      return runSyntheticMigration();
    }

    prevHostId = String(hostWelcome.playerId);
    const roomWorldId = String(hostWelcome.worldMeta?.worldId || `${roomCode}:${worldSeed}`);

    // Step 2: Local game joins the fresh room as Guest
    const joinRes = Multiplayer.joinRoom(game, roomCode, opts?.guestNickname || game.player?.name || '太初掌门');
    if (!joinRes?.ok) {
      return {
        ok: false,
        reason: joinRes?.reason || 'guest_join_failed',
        roomCode,
        promoted: false,
        prevHostId,
        newHostId: '',
      };
    }

    const guestWelcomed = await waitUntil(
      () => Boolean(
        game.multiplayer?.connected
        && game.multiplayer?._welcomed
        && game.multiplayer?.roomCode === roomCode
        && game.multiplayer?.playerId
      ),
      opts?.timeoutMs ?? 3000,
      40
    );
    if (!guestWelcomed) {
      return {
        ok: false,
        reason: 'guest_welcome_timeout',
        roomCode,
        promoted: false,
        prevHostId,
        newHostId: '',
      };
    }

    expectedGuestId = String(game.multiplayer.playerId);
    // Guarantee save isolation marker is latched while local player is Guest (even if paused)
    if (!game.multiplayer.isHost) {
      game._coopSaveIsolated = true;
    }

    await waitUntil(() => guestJoinedOnHost, 800, 30);

    // Step 3: Bot Host pushes test host_snapshot + coopTreasury item
    const testTreasury = {
      rev: 1,
      items: {
        spirit_stone: treasurySpiritStone,
        ...(treasuryIron > 0 ? { iron: treasuryIron } : {}),
      },
      logs: [
        {
          ts: Date.now(),
          type: 'deposit',
          actorId: prevHostId,
          actorName: botHostNick,
          itemId: 'spirit_stone',
          qty: treasurySpiritStone,
        },
      ],
    };

    if (botHostWs && botHostWs.readyState === 1) {
      botHostWs.send(JSON.stringify({
        type: 'action',
        kind: 'host_snapshot',
        layer: 'surface',
        payload: {
          rev: 1,
          worldSeed,
          worldId: roomWorldId,
          day: Math.max(1, Math.round(Number(game.day || 1))),
          seasonIdx: Math.round(Number(game.seasonIdx || 0)),
          timeOfDay: Number(game.timeOfDay ?? 8),
          tilesSurface: [],
          tilesCavern: [],
          coopTreasury: testTreasury,
          channels: {
            coop_treasury: testTreasury,
          },
        },
      }));
    }

    const treasurySynced = await waitUntil(
      () => (Number(game.coopTreasury?.items?.spirit_stone) || 0) >= treasurySpiritStone,
      1500,
      40
    );

    // Brief settle pause before severing Host connection
    await sleep(60);

    // Step 4: Close Bot Host WebSocket with (1000, 'dev_host_migration')
    if (botHostWs) {
      mgr.tempSockets.delete(botHostWs);
      try {
        botHostWs.onopen = null;
        botHostWs.onmessage = null;
        botHostWs.onerror = null;
        botHostWs.onclose = null;
        botHostWs.close(1000, 'dev_host_migration');
      } catch (_) {}
      botHostWs = null;
    }

    // Step 5: Await real host_changed promotion on local game
    const promoted = await waitUntil(
      () => Boolean(
        game.multiplayer?.connected
        && game.multiplayer?.isHost === true
        && game.multiplayer?.hostId === expectedGuestId
      ),
      opts?.migrationTimeoutMs ?? 2500,
      40
    );

    const newHostId = String(game.multiplayer?.hostId || '');
    const coopSaveIsolated = Boolean(game._coopSaveIsolated);

    return {
      ok: Boolean(promoted && coopSaveIsolated),
      roomCode,
      promoted: Boolean(promoted),
      prevHostId,
      newHostId,
      coopSaveIsolated,
      treasurySynced: Boolean(treasurySynced),
      simulated: false,
    };
  } finally {
    if (botHostWs) {
      mgr.tempSockets.delete(botHostWs);
      closeSocketSilently(botHostWs, 1000, 'dev_host_migration_cleanup');
      botHostWs = null;
    }
  }
}
