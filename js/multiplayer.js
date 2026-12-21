// ============================================================================
//  《灵枢纪元》v3.2.0 — 零依赖实时联机客户端引擎 (js/multiplayer.js)
//  - 连接免费 Cloudflare Workers + Durable Objects 联机房间服（wss://coop.liuqinci.com）
//  - 支持一键建房 / 输入房码加入 / 邀请链接 ?room=XXXX 自动入房 / 最多 8 人同游
//  - 20Hz 状态上报 + 60FPS 客户端平滑位置插值 + 远程队友挥剑/弹道/残影/连斩/倒地求救/副驾炮位渲染态
//  - 深度好友共修：濒死倒地救援 + 双人战车副驾 360° 炮手 + 共享上古肉鸽秘境邀约/波次/独立宝箱
//  - 严格会话代次绑定（_sessionGen）+ 暂停即丢弃破坏性战斗伤害 + 读档/标题页零污染隔离
//  - 跨房唯一世界标识（roomCode:worldSeed）+ humbleStart 对齐 + 确定性 netId 同层精准同步
//  - 单人离线时 O(1) 静默早退，0 报错、0 额外开销、0 外部参考游戏名
// ============================================================================

import * as WorldMod from './world.js';

export const COOP_WS_BASE = (typeof window !== 'undefined' && typeof window.LINGSHU_COOP_WS === 'string' && window.LINGSHU_COOP_WS.trim())
  ? window.LINGSHU_COOP_WS.trim().replace(/\/+$/, '')
  : 'wss://coop.liuqinci.com';

const INVITE_ORIGIN = 'https://lingshu.liuqinci.com';
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_RE = /^[A-Z0-9]{3,12}$/;
const STATE_SEND_INTERVAL = 0.05;   // 20Hz
const IDLE_HEARTBEAT_INTERVAL = 0.45;
const PING_INTERVAL = 10.0;
const CHAT_BUBBLE_DURATION = 4.2;
const MAX_RECONNECT_ATTEMPTS = 8;
const RECONNECT_BASE_MS = 1000;
const RECONNECT_MAX_MS = 16000;
const RECONNECT_JITTER_MIN = 0.85;
const RECONNECT_JITTER_MAX = 1.15;
const STABLE_CONNECTION_MS = 5000;
const MAX_DEFERRED_ACTIONS = 64;
const MAX_PLAYERS = 8;

const ALLOWED_WORLD_LAYERS = new Set(['surface', 'cavern', 'siege', 'realm', 'rift']);
const ALLOWED_COMBAT_LAYERS = new Set(['surface', 'cavern', 'siege', 'realm', 'rift']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON', 'hasOwnProperty']);

let _globalMpSessionGen = 0;

export const QUICK_CHAT_PRESETS = Object.freeze([
  '快来帮我打 Boss！',
  '这边发现大箱子！',
  '跟我走，冲关！',
  '小心脚下红圈！',
  '漂亮！真爽！',
  '我来修防御！',
]);

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp(t, 0, 1);
}

function sanitizeText(raw, fallback = '', maxLen = 16) {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

function normalizeRoomCode(raw) {
  if (typeof raw !== 'string') return null;
  const up = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  return ROOM_CODE_RE.test(up) ? up : null;
}

function generateRoomCode(len = 6) {
  let out = '';
  for (let i = 0; i < len; i++) {
    out += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
  }
  return out;
}

function angleToDir4(rad) {
  const a = Math.atan2(Math.sin(rad), Math.cos(rad));
  if (a >= -Math.PI * 0.25 && a <= Math.PI * 0.25) return 'right';
  if (a > Math.PI * 0.25 && a < Math.PI * 0.75) return 'down';
  if (a < -Math.PI * 0.25 && a > -Math.PI * 0.75) return 'up';
  return 'left';
}

function isSafePeerKey(id) {
  return typeof id === 'string' && id.length > 0 && id.length <= 64 && !DANGEROUS_KEYS.has(id);
}

function isLocalRuntimeHost() {
  if (typeof window === 'undefined' || !window.location) return true;
  const proto = String(window.location.protocol || '').toLowerCase();
  const host = String(window.location.hostname || '').toLowerCase();
  return proto === 'file:' || host === '' || host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function isApprovedCoopEndpoint(rawUrl, allowLocalOverride = false) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();
    if (proto === 'wss:') {
      if (allowLocalOverride || isLocalRuntimeHost()) return true;
      return host === 'coop.liuqinci.com' || host.endsWith('.liuqinci.com');
    }
    if (proto === 'ws:') {
      if (!isLocalRuntimeHost()) return false;
      return host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
    }
    return false;
  } catch (_) {
    return false;
  }
}

export function resolveCoopWsBase() {
  if (typeof window !== 'undefined') {
    if (typeof window.LINGSHU_COOP_WS === 'string' && window.LINGSHU_COOP_WS.trim()) {
      const candidate = window.LINGSHU_COOP_WS.trim().replace(/\/+$/, '');
      if (isApprovedCoopEndpoint(candidate, true)) return candidate;
    }
    try {
      const qs = new URLSearchParams(window.location?.search || '');
      const override = qs.get('coopWs');
      if (override && isApprovedCoopEndpoint(override.trim(), false)) {
        return override.trim().replace(/\/+$/, '');
      }
    } catch (_) {}
  }
  return COOP_WS_BASE;
}

function getWebSocketCtor(game) {
  if (typeof game?._WebSocketCtor === 'function') return game._WebSocketCtor;
  if (typeof WebSocket === 'function') return WebSocket;
  return null;
}

function playCoopSfx(game, preferred, fallback = 'coin') {
  const audio = game?.audio;
  if (!audio || typeof audio.play !== 'function') return;
  const key = (typeof audio[`_s_${preferred}`] === 'function') ? preferred : fallback;
  try { audio.play(key); } catch (_) {}
}

function getSavedNickname(game) {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage?.getItem('lingshu_coop_nick');
      if (saved) return sanitizeText(saved, '太初掌门', 16);
    } catch (_) {}
  }
  return sanitizeText(game?.player?.name || game?.sectName || '太初掌门', '太初掌门', 16);
}

function saveNickname(nick) {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage?.setItem('lingshu_coop_nick', nick);
    } catch (_) {}
  }
}

function getWorldForLayer(game, layer) {
  if (!game || !game.worlds || typeof game.worlds !== 'object') return null;
  const key = (typeof layer === 'string' && ALLOWED_WORLD_LAYERS.has(layer)) ? layer : 'surface';
  return game.worlds[key] || null;
}

function getEnemyListForLayer(game, layer) {
  if (!game || typeof layer !== 'string' || !ALLOWED_COMBAT_LAYERS.has(layer)) return [];
  if (game.enemies && typeof game.enemies === 'object' && Array.isArray(game.enemies[layer])) {
    return game.enemies[layer];
  }
  return [];
}

function getWorldMutationBlockReason(game) {
  if (!game || typeof game !== 'object') return 'no_game';
  if (game.running === false || game._inTitleScreen === true || game._titleScreenVisible === true) {
    return 'title_or_stopped';
  }
  if (game._loadingSave === true || game._isLoadingSave === true) {
    return 'loading';
  }
  if (game.paused === true || game.speed === 0) {
    return 'paused';
  }
  return null;
}

function isGameSessionInvalidated(game, mp) {
  if (!game || !mp) return false;
  if (mp._boundGameSessionGen !== null && Number.isFinite(game._sessionGen) && game._sessionGen !== mp._boundGameSessionGen) {
    return true;
  }
  if (mp._boundLoadRequestSeq !== null && Number.isFinite(game._loadRequestSeq) && game._loadRequestSeq !== mp._boundLoadRequestSeq) {
    return true;
  }
  return false;
}

function captureGameSessionBindings(game, mp) {
  mp._boundGameSessionGen = Number.isFinite(game?._sessionGen) ? game._sessionGen : null;
  mp._boundLoadRequestSeq = Number.isFinite(game?._loadRequestSeq) ? game._loadRequestSeq : null;
}

function clearReconnectTimer(mp) {
  if (mp && mp._reconnectTimer) {
    clearTimeout(mp._reconnectTimer);
    mp._reconnectTimer = null;
  }
}

function clearStableTimer(mp) {
  if (mp && mp._stableTimer) {
    clearTimeout(mp._stableTimer);
    mp._stableTimer = null;
  }
}

function clearDeferredQueues(mp) {
  if (!mp) return;
  mp._deferredWorldSync = null;
  if (Array.isArray(mp._deferredActions)) mp._deferredActions.length = 0;
  else mp._deferredActions = [];
}

function bumpSessionGen(game, mp) {
  _globalMpSessionGen += 1;
  mp._sessionGen = _globalMpSessionGen;
  if (game && typeof game === 'object') {
    game._mpSessionGen = mp._sessionGen;
  }
  clearReconnectTimer(mp);
  clearStableTimer(mp);
  clearDeferredQueues(mp);
  return mp._sessionGen;
}

function resetRemotePlayers(mp) {
  if (mp._remoteMap instanceof Map) mp._remoteMap.clear();
  else mp._remoteMap = new Map();
  mp.remotePlayersById = Object.create(null);
  mp.remotePlayers = [];
}

function createEmptyMultiplayerState(game) {
  return {
    initialized: true,
    active: false,
    connected: false,
    connecting: false,
    reconnecting: false,
    roomCode: '',
    playerId: '',
    nickname: getSavedNickname(game),
    color: '#38f9d7',
    isHost: false,
    hostId: '',
    worldMeta: null,
    worldSeed: null,
    worldId: '',
    // 供 renderer.js 直接遍历绘制的远程队友数组（兼容 Array.isArray / for..of）
    remotePlayers: [],
    remotePlayersById: Object.create(null),
    _remoteMap: new Map(),
    // 本机玩家头顶快捷聊天气泡（供 renderer.js 绘制）
    localChatBubble: null,
    chatHistory: [],
    // v3.2.0 深度共修状态（副驾炮位 / 秘境邀约与波次同步 / 救援节流）
    gunnerVehicleId: null,
    gunnerOwnerId: null,
    pendingRiftInvite: null,
    activeRiftSync: null,
    rttMs: 0,
    lastError: '',
    // 内部会话代次、连接、健康计时与延迟队列控制
    _sessionGen: _globalMpSessionGen,
    _boundGameSessionGen: null,
    _boundLoadRequestSeq: null,
    _ws: null,
    _wsBase: resolveCoopWsBase(),
    _welcomed: false,
    _sendAcc: 0,
    _idleAcc: 0,
    _pingAcc: 0,
    _worldSyncAcc: 0,
    _lastReviveProgAt: 0,
    _lastSentSig: '',
    _reconnectAttempts: 0,
    _reconnectTimer: null,
    _stableTimer: null,
    _manualLeave: false,
    _applyingRemote: false,
    _deferredWorldSync: null,
    _deferredActions: [],
    _openedCrates: new Set(),
    _settledRiftLoot: new Set(),
    _stashedSoloState: null,
  };
}

function syncRemoteArray(mp) {
  mp.remotePlayers = (mp._remoteMap instanceof Map)
    ? Array.from(mp._remoteMap.values())
    : Object.values(mp.remotePlayersById);
}

function upsertRemotePlayer(mp, p) {
  if (!p || !isSafePeerKey(p.playerId) || p.playerId === mp.playerId) return null;
  if (!(mp._remoteMap instanceof Map)) mp._remoteMap = new Map();
  let rp = mp._remoteMap.get(p.playerId);
  const px = Number.isFinite(Number(p.x)) ? Number(p.x) : (rp?.x ?? 1424);
  const py = Number.isFinite(Number(p.y)) ? Number(p.y) : (rp?.y ?? 1424);
  const facing = Number.isFinite(Number(p.facing)) ? Number(p.facing) : (rp?.facing ?? 0);

  if (!rp) {
    rp = {
      id: p.playerId,
      playerId: p.playerId,
      name: sanitizeText(String(p.nickname || '仙友'), '仙友', 16),
      nickname: sanitizeText(String(p.nickname || '仙友'), '仙友', 16),
      color: typeof p.color === 'string' ? p.color : '#38f9d7',
      isHost: !!p.isHost,
      layer: typeof p.layer === 'string' ? p.layer : 'surface',
      x: px,
      y: py,
      targetX: px,
      targetY: py,
      vx: Number(p.vx || 0),
      vy: Number(p.vy || 0),
      facing,
      dir: angleToDir4(facing),
      anim: typeof p.anim === 'string' ? p.anim : 'idle',
      walkPhase: 0,
      hp: Number.isFinite(Number(p.hp)) ? Number(p.hp) : 100,
      maxHp: Math.max(1, Number.isFinite(Number(p.maxHp)) ? Number(p.maxHp) : 100),
      realm: Number(p.realm || 0),
      weapon: typeof p.weapon === 'string' ? p.weapon : 'sword',
      vehicle: p.vehicle || null,
      sneaking: !!p.sneaking,
      dashing: !!p.dashing,
      downed: !!p.downed,
      downedTimer: Number.isFinite(Number(p.downedTimer)) ? Math.max(0, Number(p.downedTimer)) : 0,
      reviveProgress: 0,
      comboCount: Math.max(0, Math.round(Number(p.comboCount || 0))),
      gunnerVehicleId: (typeof p.gunnerVehicleId === 'string' && p.gunnerVehicleId) ? p.gunnerVehicleId : null,
      gunnerOwnerId: (typeof p.gunnerOwnerId === 'string' && p.gunnerOwnerId) ? p.gunnerOwnerId : null,
      hitFlash: 0,
      swingTimer: 0,
      swingMaxTimer: 0.24,
      swingAngle: facing,
      swingWeapon: typeof p.weapon === 'string' ? p.weapon : 'sword',
      dashTrail: [],
      shots: [],
      chatBubble: null,
      chatText: '',
      chatTimer: 0,
      lastSeen: Date.now(),
    };
    mp._remoteMap.set(p.playerId, rp);
    mp.remotePlayersById[p.playerId] = rp;
    syncRemoteArray(mp);
  } else {
    if (p.nickname) {
      const clean = sanitizeText(String(p.nickname), rp.nickname, 16);
      rp.name = clean;
      rp.nickname = clean;
    }
    if (typeof p.color === 'string' && p.color) rp.color = p.color;
    if (p.isHost !== undefined) rp.isHost = !!p.isHost;
    if (typeof p.layer === 'string') rp.layer = p.layer;
    const dist = Math.hypot(px - rp.x, py - rp.y);
    if (dist > 360) {
      // 跨传送门/图层大幅瞬移直接对齐，不拉长橡皮筋
      rp.x = px;
      rp.y = py;
    }
    rp.targetX = px;
    rp.targetY = py;
    rp.vx = Number.isFinite(Number(p.vx)) ? Number(p.vx) : 0;
    rp.vy = Number.isFinite(Number(p.vy)) ? Number(p.vy) : 0;
    rp.facing = facing;
    rp.dir = angleToDir4(facing);
    if (typeof p.anim === 'string') rp.anim = p.anim;
    if (Number.isFinite(Number(p.maxHp))) rp.maxHp = Math.max(1, Number(p.maxHp));
    if (Number.isFinite(Number(p.hp))) {
      if (Number(p.hp) < rp.hp) rp.hitFlash = 0.18;
      rp.hp = Number(p.hp);
    }
    if (Number.isFinite(Number(p.realm))) rp.realm = Number(p.realm);
    if (typeof p.weapon === 'string') rp.weapon = p.weapon;
    rp.vehicle = p.vehicle || null;
    rp.sneaking = !!p.sneaking;
    if (p.downed !== undefined) {
      rp.downed = !!p.downed;
      if (!rp.downed) {
        rp.downedTimer = 0;
        rp.reviveProgress = 0;
      }
    }
    if (Number.isFinite(Number(p.downedTimer))) {
      rp.downedTimer = rp.downed ? Math.max(0, Number(p.downedTimer)) : 0;
    }
    if (Number.isFinite(Number(p.comboCount))) {
      rp.comboCount = Math.max(0, Math.round(Number(p.comboCount)));
    }
    if (p.gunnerVehicleId !== undefined) {
      rp.gunnerVehicleId = (typeof p.gunnerVehicleId === 'string' && p.gunnerVehicleId) ? p.gunnerVehicleId : null;
    }
    if (p.gunnerOwnerId !== undefined) {
      rp.gunnerOwnerId = (typeof p.gunnerOwnerId === 'string' && p.gunnerOwnerId) ? p.gunnerOwnerId : null;
    }
    const wasDashing = rp.dashing;
    rp.dashing = !!p.dashing;
    if (rp.dashing && !wasDashing) {
      rp.dashTrail.push({ x: rp.x, y: rp.y, alpha: 0.72 });
      if (rp.dashTrail.length > 6) rp.dashTrail.shift();
    }
    rp.lastSeen = Date.now();
  }
  return rp;
}

function removeRemotePlayer(mp, playerId) {
  if (!isSafePeerKey(playerId) || !(mp._remoteMap instanceof Map) || !mp._remoteMap.has(playerId)) return null;
  const old = mp._remoteMap.get(playerId);
  mp._remoteMap.delete(playerId);
  delete mp.remotePlayersById[playerId];
  syncRemoteArray(mp);
  return old;
}

function sendWsJson(mp, obj) {
  const ws = mp?._ws;
  if (!ws || ws.readyState !== 1) return false;
  try {
    ws.send(JSON.stringify(obj));
    return true;
  } catch (_) {
    return false;
  }
}

function scheduleReconnect(game, mp) {
  if (!mp || mp._manualLeave || !mp.roomCode) return;
  if (isGameSessionInvalidated(game, mp) || getWorldMutationBlockReason(game) === 'title_or_stopped') {
    leaveRoom(game, { silent: true, skipRestore: true });
    return;
  }
  if (mp._reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    clearReconnectTimer(mp);
    clearStableTimer(mp);
    mp.reconnecting = false;
    mp.active = false;
    mp.lastError = '联机房间重连超时，已安全切回单人游玩';
    game?.toast?.('📡 联机重连超时，已自动切回单人模式（存档不受影响）', 'warn');
    return;
  }
  // 严格保证同一会话最多仅有一个在途重连定时器
  clearReconnectTimer(mp);
  const baseDelay = Math.min(RECONNECT_MAX_MS, RECONNECT_BASE_MS * Math.pow(2, mp._reconnectAttempts));
  const jitter = RECONNECT_JITTER_MIN + Math.random() * (RECONNECT_JITTER_MAX - RECONNECT_JITTER_MIN);
  const delayMs = Math.max(250, Math.round(baseDelay * jitter));
  mp._reconnectAttempts++;
  mp.reconnecting = true;
  const scheduledGen = mp._sessionGen;
  mp._reconnectTimer = setTimeout(() => {
    mp._reconnectTimer = null;
    if (mp._sessionGen !== scheduledGen || mp._manualLeave || !mp.roomCode) return;
    if (isGameSessionInvalidated(game, mp) || getWorldMutationBlockReason(game) === 'title_or_stopped') {
      leaveRoom(game, { silent: true, skipRestore: true });
      return;
    }
    openRoomSocket(game, mp, mp.roomCode, mp.nickname);
  }, delayMs);
}

function resolveGameHumbleStart(game) {
  if (typeof game?.humbleStart === 'boolean') return game.humbleStart;
  if (typeof game?.worlds?.surface?.humbleStart === 'boolean') return game.worlds.surface.humbleStart;
  if (typeof game?.guided === 'boolean') return game.guided;
  return true;
}

function openRoomSocket(game, mp, roomCode, nickname) {
  const WS = getWebSocketCtor(game);
  if (!WS) {
    mp.lastError = '当前环境不支持 WebSocket';
    return { ok: false, reason: mp.lastError };
  }

  // 先干净关闭旧连接并推进会话代次（彻底阻断任何过期回调与旧定时器复活）
  if (mp._ws) {
    try {
      mp._ws.onopen = null;
      mp._ws.onmessage = null;
      mp._ws.onclose = null;
      mp._ws.onerror = null;
      mp._ws.close(1000, 'rebind');
    } catch (_) {}
    mp._ws = null;
  }

  const myGen = bumpSessionGen(game, mp);
  captureGameSessionBindings(game, mp);

  const wsBase = resolveCoopWsBase();
  mp._wsBase = wsBase;
  const seed = Number(game?.worlds?.surface?.seed ?? 2026);
  const sx = Math.round(Number(game?.worlds?.surface?.spawnX ?? 44));
  const sy = Math.round(Number(game?.worlds?.surface?.spawnY ?? 44));
  const humble = resolveGameHumbleStart(game) ? '1' : '0';
  const sect = sanitizeText(String(game?.sectName || '太初天工宗'), '太初天工宗', 20);
  const params = new URLSearchParams({
    nick: nickname,
    seed: String(Math.round(seed)),
    sx: String(sx),
    sy: String(sy),
    humble,
    sect,
  });
  const url = `${wsBase}/room/${encodeURIComponent(roomCode)}?${params.toString()}`;

  mp.active = true;
  mp.connecting = true;
  mp.connected = false;
  mp._welcomed = false;
  mp.roomCode = roomCode;
  mp.nickname = nickname;
  mp.lastError = '';
  mp._manualLeave = false;

  let ws;
  try {
    ws = new WS(url);
  } catch (err) {
    mp.connecting = false;
    mp.lastError = err?.message || '联机连接创建失败';
    scheduleReconnect(game, mp);
    return { ok: false, reason: mp.lastError };
  }

  mp._ws = ws;

  ws.onopen = () => {
    if (mp._sessionGen !== myGen || mp._ws !== ws) return;
    if (isGameSessionInvalidated(game, mp)) {
      leaveRoom(game, { silent: true, skipRestore: true });
      return;
    }
    mp.connecting = false;
    mp.connected = true;
    mp.reconnecting = false;
    // P1-20：严禁在 onopen 立即清零重连计数！必须等到 welcome + 5 秒稳定存活后才重置预算
    mp._sendAcc = STATE_SEND_INTERVAL;
    mp._pingAcc = 0;
    mp._lastSentSig = '';
    sendWsJson(mp, { type: 'ping', ts: Date.now() });
  };

  ws.onmessage = (evt) => {
    if (mp._sessionGen !== myGen || mp._ws !== ws) return;
    if (isGameSessionInvalidated(game, mp)) {
      leaveRoom(game, { silent: true, skipRestore: true });
      return;
    }
    const raw = evt?.data;
    if (raw === 'pong') return;
    if (typeof raw !== 'string') return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return;
    }
    handleIncomingCoopMessage(game, msg, myGen);
  };

  ws.onerror = () => {
    if (mp._sessionGen !== myGen || mp._ws !== ws) return;
    mp.lastError = '联机网络波动';
  };

  ws.onclose = (evt) => {
    if (mp._sessionGen !== myGen || mp._ws !== ws) return;
    clearStableTimer(mp);
    mp._ws = null;
    mp.connected = false;
    mp.connecting = false;
    mp._welcomed = false;
    const code = evt?.code || 1000;
    if (mp._manualLeave || code === 1008 || isGameSessionInvalidated(game, mp)) {
      mp.active = false;
      mp.reconnecting = false;
      if (code === 1008) {
        mp.lastError = '房间已满或被拒绝加入';
        mp.roomCode = '';
      }
      return;
    }
    scheduleReconnect(game, mp);
  };

  return { ok: true, url };
}

// ============================================================================
//  公开 API：初始化 / 建房 / 加房 / 退房 / 会话失效 / 邀请链接 / 自动入房
// ============================================================================
export function initMultiplayer(game, opts = {}) {
  if (!game || typeof game !== 'object') return createEmptyMultiplayerState(null);
  if (!game.multiplayer || typeof game.multiplayer !== 'object' || !game.multiplayer.initialized) {
    game.multiplayer = createEmptyMultiplayerState(game);
  }
  const mp = game.multiplayer;
  if (!(mp._remoteMap instanceof Map)) {
    mp._remoteMap = new Map();
    if (mp.remotePlayersById && typeof mp.remotePlayersById === 'object') {
      for (const [k, v] of Object.entries(mp.remotePlayersById)) {
        if (isSafePeerKey(k) && v) mp._remoteMap.set(k, v);
      }
    }
    const cleanDict = Object.create(null);
    for (const [k, v] of mp._remoteMap.entries()) cleanDict[k] = v;
    mp.remotePlayersById = cleanDict;
    syncRemoteArray(mp);
  }
  if (!(mp._openedCrates instanceof Set)) mp._openedCrates = new Set();
  if (!(mp._settledRiftLoot instanceof Set)) mp._settledRiftLoot = new Set();
  if (!Array.isArray(mp._deferredActions)) mp._deferredActions = [];

  if (typeof opts?.wsBase === 'string' && opts.wsBase.trim()) {
    const candidate = opts.wsBase.trim().replace(/\/+$/, '');
    if (isApprovedCoopEndpoint(candidate, true)) {
      mp._wsBase = candidate;
    }
  }
  if (typeof opts?.nickname === 'string' && opts.nickname.trim()) {
    mp.nickname = sanitizeText(opts.nickname, mp.nickname, 16);
  }

  // P1-18：若宿主游戏尚未自定义 _onEnemyDamagedForCoop，则自动挂接权威扣血同步回调（覆盖远程弹道/卷轴/炮塔）
  if (typeof game._onEnemyDamagedForCoop !== 'function') {
    game._onEnemyDamagedForCoop = (enemy, dealt, hitLayer, meta = {}) => {
      const st = game.multiplayer;
      if (!st || !st.connected || st._applyingRemote || !enemy) return;
      if (getWorldMutationBlockReason(game) !== null) return;
      const nid = (typeof enemy.netId === 'string' && enemy.netId) ? enemy.netId : String(enemy.id || '');
      if (!nid) return;
      const layer = (typeof hitLayer === 'string' && ALLOWED_COMBAT_LAYERS.has(hitLayer))
        ? hitLayer
        : (game.activeLayer || 'surface');
      broadcastAction(game, 'enemy_hit', {
        enemyId: nid,
        netId: nid,
        typeId: String(enemy.typeId || enemy.kind || ''),
        x: Math.round(Number(enemy.x || 0)),
        y: Math.round(Number(enemy.y || 0)),
        dmg: Math.max(1, Math.round(Number(dealt || 0))),
        isCrit: !!meta?.isCrit,
        killed: !!meta?.killed || Number(enemy.hp) <= 0,
        layer,
      });
    };
  }

  return mp;
}

export function getInviteUrl(roomCode, opts = {}) {
  const code = normalizeRoomCode(String(roomCode || ''));
  if (!code) return INVITE_ORIGIN;
  const origin = (typeof opts?.origin === 'string' && opts.origin.trim())
    ? opts.origin.trim().replace(/\/+$/, '')
    : INVITE_ORIGIN;
  return `${origin}/?room=${encodeURIComponent(code)}`;
}

export function createRoom(game, nickname = '') {
  const mp = initMultiplayer(game);
  if (mp.active || mp._ws) {
    leaveRoom(game, { silent: true });
  }
  const nick = sanitizeText(nickname || mp.nickname || getSavedNickname(game), '太初掌门', 16);
  saveNickname(nick);
  const roomCode = generateRoomCode(6);
  mp._reconnectAttempts = 0;
  mp._openedCrates.clear();
  resetRemotePlayers(mp);

  const openRes = openRoomSocket(game, mp, roomCode, nick);
  const inviteUrl = getInviteUrl(roomCode);
  if (openRes.ok) {
    game?.toast?.(`🌐 已创建联机房间【${roomCode}】，分享链接即可邀好友同游！`, 'good');
  }
  return {
    ok: openRes.ok,
    roomCode,
    nickname: nick,
    inviteUrl,
    reason: openRes.reason || '',
  };
}

export function joinRoom(game, roomCode, nickname = '') {
  const mp = initMultiplayer(game);
  const code = normalizeRoomCode(String(roomCode || ''));
  if (!code) {
    const reason = '房间码无效（需为 3~12 位字母或数字）';
    mp.lastError = reason;
    game?.toast?.(`⚠️ ${reason}`, 'warn');
    return { ok: false, reason };
  }
  if (mp.active || mp._ws) {
    leaveRoom(game, { silent: true });
  }
  const nick = sanitizeText(nickname || mp.nickname || getSavedNickname(game), '御剑仙友', 16);
  saveNickname(nick);
  mp._reconnectAttempts = 0;
  mp._openedCrates.clear();
  resetRemotePlayers(mp);

  const openRes = openRoomSocket(game, mp, code, nick);
  const inviteUrl = getInviteUrl(code);
  if (openRes.ok) {
    game?.toast?.(`🌐 正在跃迁加入联机房间【${code}】...`, 'info');
  }
  return {
    ok: openRes.ok,
    roomCode: code,
    nickname: nick,
    inviteUrl,
    reason: openRes.reason || '',
  };
}

export function leaveRoom(game, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp) return { ok: true };
  const wasInvalidated = isGameSessionInvalidated(game, mp);
  mp._manualLeave = true;
  // P0-01：立即推进会话代次并清理一切重连/稳定计时器与挂起队列，使旧连接彻底作废
  bumpSessionGen(game, mp);
  if (mp._ws) {
    try {
      mp._ws.onopen = null;
      mp._ws.onmessage = null;
      mp._ws.onclose = null;
      mp._ws.onerror = null;
      mp._ws.close(1000, 'leave');
    } catch (_) {}
    mp._ws = null;
  }

  const prevCode = mp.roomCode;
  const stashed = mp._stashedSoloState;
  mp._stashedSoloState = null;

  mp.active = false;
  mp.connected = false;
  mp.connecting = false;
  mp.reconnecting = false;
  mp._welcomed = false;
  mp.roomCode = '';
  mp.playerId = '';
  mp.isHost = false;
  mp.hostId = '';
  mp.rttMs = 0;
  mp.worldMeta = null;
  mp.worldSeed = null;
  mp.worldId = '';
  mp._boundGameSessionGen = null;
  mp._boundLoadRequestSeq = null;
  mp.gunnerVehicleId = null;
  mp.gunnerOwnerId = null;
  mp.pendingRiftInvite = null;
  mp.activeRiftSync = null;
  mp._openedCrates?.clear?.();
  mp._settledRiftLoot?.clear?.();
  if (Array.isArray(game?.vehicles?.list)) {
    for (const v of game.vehicles.list) {
      if (v && v.gunnerPeerId) {
        v.gunnerPeerId = null;
        v.gunnerName = '';
      }
    }
  }
  resetRemotePlayers(mp);
  mp.localChatBubble = null;

  const canRestoreSolo = !opts?.skipRestore
    && !wasInvalidated
    && game
    && game.running !== false
    && !game._loadingSave
    && !game._inTitleScreen;

  if (canRestoreSolo) {
    if (typeof game.exitCoopWorld === 'function') {
      try { game.exitCoopWorld(mp, opts); } catch (_) {}
    } else if (stashed && stashed.worlds) {
      game.worlds = stashed.worlds;
      if (Number.isFinite(stashed.day)) game.day = stashed.day;
      if (Number.isFinite(stashed.seasonIdx)) game.seasonIdx = stashed.seasonIdx;
      if (Number.isFinite(stashed.timeOfDay)) game.timeOfDay = stashed.timeOfDay;
      if (Number.isFinite(stashed.era)) game.era = stashed.era;
      if (typeof stashed.sectName === 'string') game.sectName = stashed.sectName;
      if (typeof stashed.activeLayer === 'string') game.activeLayer = stashed.activeLayer;
      if (stashed.enemies) game.enemies = stashed.enemies;
      if (Array.isArray(stashed.starterCrates)) game.starterCrates = stashed.starterCrates;
      if (game.player && stashed.playerPos) {
        game.player.x = stashed.playerPos.x;
        game.player.y = stashed.playerPos.y;
      }
    }
  }
  if (game && typeof game === 'object') {
    game._inCoopIsolatedWorld = false;
    game._isCoopIsolatedWorld = false;
    game._coopWorldId = '';
    game._coopRoomCode = null;
    game._coopMpSessionGen = null;
    game._coopHumbleStart = undefined;
  }

  if (prevCode && !opts?.silent) {
    game?.toast?.(`👋 已离开联机房间【${prevCode}】，继续畅玩单人修仙！`, 'info');
  }
  return { ok: true, leftRoom: prevCode };
}

export function invalidateMultiplayerSession(game, opts = {}) {
  return leaveRoom(game, { silent: true, skipRestore: true, ...opts });
}

export function checkUrlAutoJoin(game, opts = {}) {
  const search = typeof opts?.search === 'string'
    ? opts.search
    : (typeof window !== 'undefined' ? (window.location?.search || '') : '');
  if (!search) return { matched: false };
  try {
    const qs = new URLSearchParams(search);
    const rawCode = qs.get('room');
    const code = normalizeRoomCode(rawCode || '');
    if (!code) return { matched: false };
    const nick = sanitizeText(qs.get('nick') || opts?.nickname || getSavedNickname(game), '御剑仙友', 16);
    const res = joinRoom(game, code, nick);
    return { matched: true, roomCode: code, ...res };
  } catch (_) {
    return { matched: false };
  }
}

// ============================================================================
//  实时动作、聊天气泡广播与入站事件同步
// ============================================================================
export function sendChatBubble(game, text) {
  const mp = initMultiplayer(game);
  const clean = sanitizeText(String(text || ''), '', 48);
  if (!clean) return { ok: false, reason: '消息不能为空' };

  mp.localChatBubble = {
    text: clean,
    timer: CHAT_BUBBLE_DURATION,
    maxTimer: CHAT_BUBBLE_DURATION,
  };
  mp.chatHistory.push({
    playerId: mp.playerId || 'local',
    nickname: mp.nickname,
    color: mp.color,
    text: clean,
    ts: Date.now(),
  });
  if (mp.chatHistory.length > 20) mp.chatHistory.shift();

  const sent = broadcastAction(game, 'chat_bubble', { text: clean });
  return { ok: true, text: clean, sent };
}

export function broadcastAction(game, kind, payload = {}) {
  const mp = game?.multiplayer;
  // 单人离线、正在回放远端事件、或处于暂停/读档/标题页时静默返回 false（绝不报错、绝不回声！）
  if (!mp || !mp.connected || mp._applyingRemote) return false;
  if (isGameSessionInvalidated(game, mp)) {
    leaveRoom(game, { silent: true, skipRestore: true });
    return false;
  }
  if (kind !== 'chat_bubble' && getWorldMutationBlockReason(game) !== null) return false;
  if (typeof kind !== 'string' || !kind) return false;

  const base = (payload && typeof payload === 'object') ? { ...payload } : {};
  const layer = (typeof base.layer === 'string' && base.layer) ? base.layer : (game?.activeLayer || 'surface');
  base.layer = layer;

  const activeSeed = Number.isFinite(mp.worldSeed)
    ? mp.worldSeed
    : (Number.isFinite(Number(game?.worlds?.surface?.seed)) ? Math.round(Number(game.worlds.surface.seed)) : null);
  if (activeSeed !== null && base.worldSeed === undefined) base.worldSeed = activeSeed;
  if (mp.worldId && !base.worldId) base.worldId = mp.worldId;

  // P1-19：统一归一化出站契约，保证新旧调用方字段全对齐
  if (kind === 'build') {
    const bId = sanitizeText(String(base.buildingId || base.bId || base.id || ''), '', 40);
    base.buildingId = bId;
    base.bId = bId;
    base.asBlueprint = base.asBlueprint === true || base.blueprint === true;
  } else if (kind === 'mine') {
    if (base.cleared === undefined) base.cleared = true;
  } else if (kind === 'enemy_hit') {
    const nid = sanitizeText(String(base.netId || base.enemyId || ''), '', 64);
    const eid = sanitizeText(String(base.enemyId || base.netId || ''), '', 64);
    base.enemyId = eid;
    base.netId = nid;
  }

  return sendWsJson(mp, {
    type: 'action',
    kind,
    payload: base,
  });
}

function buildHostWorldSyncPayload(game, mp) {
  const seed = Math.round(Number(game?.worlds?.surface?.seed ?? 2026));
  const roomCode = normalizeRoomCode(String(mp?.roomCode || '')) || String(mp?.roomCode || '');
  const worldId = roomCode ? `${roomCode}:${seed}` : (mp?.worldId || `local:${seed}`);
  return {
    roomCode,
    worldSeed: seed,
    worldId,
    humbleStart: resolveGameHumbleStart(game),
    day: Math.max(1, Math.round(Number(game?.day || 1))),
    seasonIdx: Math.round(Number(game?.seasonIdx || 0)),
    timeOfDay: Number(game?.timeOfDay ?? 8),
    weather: String(game?.weather?.id || game?.weather || 'clear'),
    era: Math.round(Number(game?.era || 0)),
    sectName: String(game?.sectName || '太初天工宗'),
    spawnX: Math.round(Number(game?.worlds?.surface?.spawnX ?? 44)),
    spawnY: Math.round(Number(game?.worlds?.surface?.spawnY ?? 44)),
  };
}

function verifyActionWorldIdentity(game, mp, payload) {
  if (!game || !mp) return false;
  if (mp.worldId && typeof payload?.worldId === 'string' && payload.worldId && payload.worldId !== mp.worldId) {
    return false;
  }
  if (game._coopWorldId && mp.worldId && game._coopWorldId !== mp.worldId) {
    return false;
  }
  const localSeed = Number(game.worlds?.surface?.seed);
  if (Number.isFinite(localSeed)) {
    const localSeedInt = Math.round(localSeed);
    if (payload?.worldSeed !== undefined && payload?.worldSeed !== null && Number.isFinite(Number(payload.worldSeed))) {
      if (Math.round(Number(payload.worldSeed)) !== localSeedInt) return false;
    }
    if (mp.worldSeed !== null && Number.isFinite(Number(mp.worldSeed))) {
      if (Math.round(Number(mp.worldSeed)) !== localSeedInt) return false;
    }
  }
  return true;
}

function applyRemoteCrateOpen(game, mp, payload, rp = null) {
  if (!game || !mp || !payload) return false;
  const crateId = sanitizeText(String(payload.crateId || payload.id || ''), '', 48);
  const hasTx = payload.tx !== undefined && payload.tx !== null && Number.isFinite(Number(payload.tx));
  const hasTy = payload.ty !== undefined && payload.ty !== null && Number.isFinite(Number(payload.ty));
  const tx = hasTx ? Math.round(Number(payload.tx)) : NaN;
  const ty = hasTy ? Math.round(Number(payload.ty)) : NaN;
  const keys = [];
  if (crateId) keys.push(`id:${crateId}`);
  if (Number.isFinite(tx) && Number.isFinite(ty)) keys.push(`xy:${tx},${ty}`);
  if (keys.length === 0) return false;

  const alreadySeen = keys.some((k) => mp._openedCrates.has(k));
  for (const k of keys) mp._openedCrates.add(k);

  const w = getWorldForLayer(game, payload.layer || 'surface');
  let matchedCrate = null;
  if (Array.isArray(game.starterCrates)) {
    matchedCrate = game.starterCrates.find((c) => {
      if (!c) return false;
      if (crateId && c.id === crateId) return true;
      if (Number.isFinite(tx) && Number.isFinite(ty) && c.tx === tx && c.ty === ty) return true;
      return false;
    }) || null;
  }

  let changed = false;
  if (matchedCrate && !matchedCrate.opened) {
    matchedCrate.opened = true;
    matchedCrate.hp = 0;
    changed = true;
  }

  const clearTx = Number.isFinite(matchedCrate?.tx) ? matchedCrate.tx : tx;
  const clearTy = Number.isFinite(matchedCrate?.ty) ? matchedCrate.ty : ty;
  if (w && Number.isFinite(clearTx) && Number.isFinite(clearTy)) {
    const tile = WorldMod.getTile?.(w, clearTx, clearTy, false);
    if (tile?.supplyCrate) {
      tile.supplyCrate = null;
      WorldMod.markTileDirty?.(w, tile);
      changed = true;
    }
  }

  if (!alreadySeen && changed) {
    const px = Number.isFinite(matchedCrate?.x) ? matchedCrate.x : (Number.isFinite(clearTx) ? clearTx * 32 + 16 : Number(payload.x));
    const py = Number.isFinite(matchedCrate?.y) ? matchedCrate.y : (Number.isFinite(clearTy) ? clearTy * 32 + 16 : Number(payload.y));
    if (Number.isFinite(px) && Number.isFinite(py)) {
      game.spawnParticles?.(px, py, rp?.color || '#fbbf24', 12);
    }
  }
  return changed;
}

function applyTileBuildPatch(game, payload, actorId = '') {
  const w = getWorldForLayer(game, payload.layer || 'surface');
  const tx = Math.round(Number(payload.tx));
  const ty = Math.round(Number(payload.ty));
  if (!w || !Number.isFinite(tx) || !Number.isFinite(ty)) return false;
  const tile = WorldMod.getTile?.(w, tx, ty, true);
  if (!tile) return false;
  const bId = sanitizeText(String(payload.buildingId || payload.bId || payload.id || ''), '', 40);
  const isBlueprint = payload.asBlueprint === true || payload.blueprint === true;
  if (payload.removed) {
    tile.building = null;
    WorldMod.syncBuildingIndexForTile?.(w, tile);
    w._buildingCoords?.delete?.(`${tx},${ty}`);
  } else if (bId && !tile.building) {
    tile.building = {
      id: bId,
      hp: 160,
      maxHp: 160,
      dir: Math.round(Number(payload.dir || 0)) & 3,
      recipeIdx: 0,
      builtByCoop: actorId,
      ...(isBlueprint ? { blueprint: true, buildProgress: 0 } : {}),
    };
    WorldMod.syncBuildingIndexForTile?.(w, tile);
    w._buildingCoords?.add?.(`${tx},${ty}`);
  } else if (bId && tile.building && tile.building.id === bId && tile.building.blueprint === true && !isBlueprint) {
    // 远端蓝图正式竣工同步：仅在明确非蓝图时完结
    tile.building.blueprint = false;
    tile.building.buildProgress = 100;
  }
  WorldMod.markTileDirty?.(w, tile);
  return true;
}

function applyTileMinePatch(game, payload) {
  const w = getWorldForLayer(game, payload.layer || 'surface');
  const tx = Math.round(Number(payload.tx));
  const ty = Math.round(Number(payload.ty));
  if (!w || !Number.isFinite(tx) || !Number.isFinite(ty)) return false;
  const tile = WorldMod.getTile?.(w, tx, ty, false);
  if (!tile) return false;
  const cleared = payload.cleared !== false;
  if (cleared) {
    if (payload.kind === 'rock') {
      WorldMod.clearMountainRock?.(tile);
    } else if (tile.resource) {
      tile.resource = null;
    } else if (tile.rock) {
      WorldMod.clearMountainRock?.(tile);
    }
    WorldMod.markTileDirty?.(w, tile);
    return true;
  }
  return false;
}

function reconcileRoomPersistentWorldState(game, mp, worldMeta) {
  if (!game || !mp || !worldMeta || typeof worldMeta !== 'object') return;
  if (Array.isArray(worldMeta.openedCrates)) {
    for (const key of worldMeta.openedCrates) {
      if (typeof key !== 'string' || !key) continue;
      if (key.startsWith('id:')) {
        applyRemoteCrateOpen(game, mp, { crateId: key.slice(3), layer: 'surface' }, null);
      } else if (key.startsWith('xy:')) {
        const parts = key.slice(3).split(',');
        if (parts.length === 2) {
          const tx = Number(parts[0]);
          const ty = Number(parts[1]);
          if (Number.isFinite(tx) && Number.isFinite(ty)) {
            applyRemoteCrateOpen(game, mp, { tx, ty, layer: 'surface' }, null);
          }
        }
      } else {
        applyRemoteCrateOpen(game, mp, { crateId: key, layer: 'surface' }, null);
      }
    }
  }
  if (Array.isArray(worldMeta.tilePatches)) {
    for (const rec of worldMeta.tilePatches) {
      if (!rec || !rec.payload) continue;
      if (rec.kind === 'build') applyTileBuildPatch(game, rec.payload, 'room_sync');
      else if (rec.kind === 'mine') applyTileMinePatch(game, rec.payload);
    }
  }
}

function reconcileGuestCoopWorld(game, mp, worldMeta, myGen) {
  if (!game || !mp || mp.isHost || !worldMeta || typeof worldMeta !== 'object') return false;
  if (getWorldMutationBlockReason(game) !== null) return false;
  const rawSeed = worldMeta.worldSeed ?? worldMeta.seed;
  if (rawSeed === undefined || rawSeed === null || !Number.isFinite(Number(rawSeed))) return false;

  const targetSeed = Math.round(Number(rawSeed));
  // P1-17：世界身份严格以 roomCode:worldSeed 为准，彻底杜绝同种跨房 A→B 复用旧房残余世界与建筑！
  const roomCode = normalizeRoomCode(String(worldMeta.roomCode || mp.roomCode || '')) || String(mp.roomCode || 'ROOM');
  const targetWorldId = `${roomCode}:${targetSeed}`;
  const resolvedHumble = (worldMeta.humbleStart !== undefined)
    ? !!worldMeta.humbleStart
    : resolveGameHumbleStart(game);

  mp.worldSeed = targetSeed;
  mp.worldId = targetWorldId;

  const curSeed = Number(game.worlds?.surface?.seed);
  const seedDiffers = !Number.isFinite(curSeed) || Math.round(curSeed) !== targetSeed;
  const curWorldId = String(game._coopWorldId || '');
  const prevWorldId = String(game._lastCoopWorldId || '');
  const worldIdDiffers = curWorldId !== targetWorldId;
  const crossRoomSwitch = prevWorldId !== '' && prevWorldId !== targetWorldId;
  const curHumble = typeof game._coopHumbleStart === 'boolean'
    ? game._coopHumbleStart
    : (typeof game.worlds?.surface?.humbleStart === 'boolean' ? game.worlds.surface.humbleStart : null);
  const humbleDiffers = (worldMeta.humbleStart !== undefined) && curHumble !== null && curHumble !== resolvedHumble;

  const enrichedMeta = {
    ...worldMeta,
    roomCode,
    worldSeed: targetSeed,
    worldId: targetWorldId,
    humbleStart: resolvedHumble,
  };

  const hasCustomHook = typeof game.initCoopWorldFromHost === 'function'
    || typeof game.syncCoopWorldSeed === 'function'
    || typeof game.applyCoopHostWorldSnapshot === 'function';

  const needHostInitHook = hasCustomHook && (
    seedDiffers || worldIdDiffers || humbleDiffers || (!game._isCoopIsolatedWorld && !game._inCoopIsolatedWorld)
  );

  let worldRebuilt = false;

  if (needHostInitHook) {
    // 优先委托给 game.js 提供的独立联机世界初始化钩子（携带 roomCode + worldId + humbleStart）
    if (typeof game.initCoopWorldFromHost === 'function') {
      try { game.initCoopWorldFromHost(enrichedMeta, mp); } catch (_) {}
    } else if (typeof game.syncCoopWorldSeed === 'function') {
      try { game.syncCoopWorldSeed(enrichedMeta, mp); } catch (_) {}
    } else if (typeof game.applyCoopHostWorldSnapshot === 'function') {
      try { game.applyCoopHostWorldSnapshot(enrichedMeta, mp); } catch (_) {}
    }
    worldRebuilt = true;

    // 若自定义钩子内部合法刷新了 game._sessionGen / _loadRequestSeq，仅在同一联机会话代次下重绑定
    if (mp._sessionGen === myGen && !mp._manualLeave) {
      captureGameSessionBindings(game, mp);
    }
  }

  const afterHookSeed = Number(game.worlds?.surface?.seed);
  const afterHookHumble = typeof game.worlds?.surface?.humbleStart === 'boolean' ? game.worlds.surface.humbleStart : null;
  const needFallbackRebuild = !hasCustomHook
    ? (seedDiffers || crossRoomSwitch || (worldMeta.humbleStart !== undefined && afterHookHumble !== null && afterHookHumble !== resolvedHumble))
    : Boolean(game.worlds?.surface && Math.round(afterHookSeed) !== targetSeed);

  if (needFallbackRebuild && game.worlds?.surface) {
    // 兜底：在内存中按 roomCode:worldSeed 与 humbleStart 创建全新独立联机世界并妥善暂存单人原世界（不碰本地存档槽）
    if (!mp._stashedSoloState) {
      mp._stashedSoloState = {
        worlds: game.worlds,
        day: game.day,
        seasonIdx: game.seasonIdx,
        timeOfDay: game.timeOfDay,
        era: game.era,
        sectName: game.sectName,
        activeLayer: game.activeLayer,
        enemies: game.enemies,
        starterCrates: Array.isArray(game.starterCrates) ? game.starterCrates : null,
        playerPos: game.player ? { x: game.player.x, y: game.player.y } : null,
      };
    }
    game._inCoopIsolatedWorld = true;
    game._isCoopIsolatedWorld = true;
    const newSurface = WorldMod.createSurfaceWorld(targetSeed, { humbleStart: resolvedHumble });
    const newCavern = typeof WorldMod.createCavernWorld === 'function'
      ? WorldMod.createCavernWorld(targetSeed + 77)
      : (game.worlds.cavern || null);
    game.worlds = { ...game.worlds, surface: newSurface, cavern: newCavern, siege: null };
    game.activeLayer = 'surface';
    if (game.enemies && typeof game.enemies === 'object' && !Array.isArray(game.enemies)) {
      game.enemies = { surface: [], cavern: [], siege: [] };
    }

    const spawnX = Number.isFinite(Number(worldMeta.spawnX)) ? Math.round(Number(worldMeta.spawnX)) : newSurface.spawnX;
    const spawnY = Number.isFinite(Number(worldMeta.spawnY)) ? Math.round(Number(worldMeta.spawnY)) : newSurface.spawnY;
    const cx = spawnX * 32 + 16;
    const cy = spawnY * 32 + 16;
    if (game.player) {
      game.player.x = cx;
      game.player.y = cy;
    }

    // 确定性重建与房主同坐标的开局军火补给箱（后续与 openedCrates 对齐）
    if (Array.isArray(game.starterCrates)) {
      game.starterCrates = [];
      const crateSpot = typeof WorldMod.findReachableSpawn === 'function'
        ? WorldMod.findReachableSpawn(newSurface, {
            origin: { x: newSurface.spawnX * 32 + 16, y: newSurface.spawnY * 32 + 16 },
            target: { tx: newSurface.spawnX + 8, ty: newSurface.spawnY + 3 },
            minDistance: 210,
            maxDistance: 360,
            clearanceRadius: 1,
            avoidRock: true,
            isHostile: false,
          })
        : null;
      if (crateSpot) {
        const crate = {
          id: 'starter_armory_crate',
          name: '旧世军火补给箱',
          hp: 36,
          maxHp: 36,
          hitFlash: 0,
          opened: false,
          tx: crateSpot.tx,
          ty: crateSpot.ty,
          x: crateSpot.x,
          y: crateSpot.y,
          glowColor: '#fbbf24',
        };
        game.starterCrates.push(crate);
        const ct = WorldMod.getTile?.(newSurface, crateSpot.tx, crateSpot.ty, false);
        if (ct) {
          ct.supplyCrate = crate;
          WorldMod.markTileDirty?.(newSurface, ct);
        }
      }
    }

    if (Number.isFinite(Number(worldMeta.day))) game.day = Math.max(1, Math.round(Number(worldMeta.day)));
    if (Number.isFinite(Number(worldMeta.seasonIdx))) game.seasonIdx = Math.round(Number(worldMeta.seasonIdx));
    if (Number.isFinite(Number(worldMeta.timeOfDay))) game.timeOfDay = Number(worldMeta.timeOfDay);
    if (Number.isFinite(Number(worldMeta.era))) game.era = Math.round(Number(worldMeta.era));
    if (typeof worldMeta.sectName === 'string' && worldMeta.sectName) game.sectName = worldMeta.sectName;
    worldRebuilt = true;
  }

  game._coopWorldId = targetWorldId;
  game._lastCoopWorldId = targetWorldId;
  game._coopRoomCode = roomCode;
  game._coopHumbleStart = resolvedHumble;

  if (worldRebuilt && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
    try {
      window.dispatchEvent(new CustomEvent('lingshu:coop-world-sync', {
        detail: { worldMeta: enrichedMeta, roomCode, worldSeed: targetSeed, worldId: targetWorldId },
      }));
    } catch (_) {}
  }

  reconcileRoomPersistentWorldState(game, mp, worldMeta);
  return true;
}

function applyRemoteAction(game, mp, msg, fromDeferred = false) {
  const kind = String(msg?.kind || '');
  const payload = (msg?.payload && typeof msg.payload === 'object') ? msg.payload : {};
  const rp = (isSafePeerKey(msg?.playerId) && mp._remoteMap instanceof Map)
    ? (mp._remoteMap.get(msg.playerId) || null)
    : null;

  const blockReason = getWorldMutationBlockReason(game);
  // P0-01：标题页 / 停止态 / 正在读档时严禁任何远端动作改动或跨会话排队
  if (blockReason === 'title_or_stopped' || blockReason === 'loading') {
    return;
  }

  if (blockReason === 'paused') {
    // P0-01：暂停态下直接丢弃 enemy_hit 等破坏性战斗与世界即时事件，绝不在取消暂停后回溯扣血！
    if (kind === 'world_sync') {
      if (!fromDeferred) {
        mp._deferredWorldSync = { gen: mp._sessionGen, msg };
      }
      return;
    }
    if (kind !== 'chat_bubble') {
      return;
    }
  }

  mp._applyingRemote = true;
  try {
    if (kind === 'chat_bubble') {
      const txt = sanitizeText(String(payload.text || ''), '', 48);
      if (!txt) return;
      if (rp) {
        rp.chatBubble = { text: txt, timer: CHAT_BUBBLE_DURATION, maxTimer: CHAT_BUBBLE_DURATION };
        rp.chatText = txt;
        rp.chatTimer = CHAT_BUBBLE_DURATION;
      }
      mp.chatHistory.push({
        playerId: msg.playerId,
        nickname: msg.nickname || rp?.nickname || '仙友',
        color: msg.color || rp?.color || '#38f9d7',
        text: txt,
        ts: msg.ts || Date.now(),
      });
      if (mp.chatHistory.length > 20) mp.chatHistory.shift();
      return;
    }

    if (kind === 'attack') {
      if (rp) {
        rp.anim = 'attack';
        rp.swingTimer = 0.24;
        rp.swingMaxTimer = 0.24;
        rp.swingAngle = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : rp.facing;
        rp.swingWeapon = payload.weapon || rp.weapon || 'sword';
        rp.facing = rp.swingAngle;
        rp.dir = angleToDir4(rp.facing);
      }
      return;
    }

    if (kind === 'shoot') {
      if (rp) {
        rp.anim = 'attack';
        const ang = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : rp.facing;
        rp.facing = ang;
        rp.dir = angleToDir4(ang);
        rp.shots.push({
          x: Number.isFinite(Number(payload.x)) ? Number(payload.x) : rp.x,
          y: Number.isFinite(Number(payload.y)) ? Number(payload.y) : rp.y,
          vx: Number.isFinite(Number(payload.vx)) ? Number(payload.vx) : Math.cos(ang) * 560,
          vy: Number.isFinite(Number(payload.vy)) ? Number(payload.vy) : Math.sin(ang) * 560,
          col: typeof payload.col === 'string' ? payload.col : (rp.color || '#38f9d7'),
          life: 0.45,
          maxLife: 0.45,
        });
        if (rp.shots.length > 16) rp.shots.shift();
      }
      return;
    }

    if (kind === 'enemy_hit') {
      // P1-18：严验世界身份、目标图层与精确 id/netId，彻底移除近距离坐标替代！
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const targetLayer = (typeof payload.layer === 'string' && ALLOWED_COMBAT_LAYERS.has(payload.layer))
        ? payload.layer
        : null;
      if (!targetLayer) return;
      const dmg = Math.max(0, Math.round(Number(payload.dmg || 0)));
      const eid = sanitizeText(String(payload.enemyId || payload.netId || ''), '', 64);
      const nid = sanitizeText(String(payload.netId || payload.enemyId || ''), '', 64);
      if (dmg <= 0 || (!eid && !nid)) return;

      const enemies = getEnemyListForLayer(game, targetLayer);
      // P1-18：优先按确定性 netId 精准匹配，仅在未命中时回退至精确 enemyId，严禁坐标近邻替代！
      let target = null;
      if (nid) {
        target = enemies.find((e) => e && e.hp > 0 && (e.netId === nid || e.id === nid)) || null;
      }
      if (!target && eid && eid !== nid) {
        target = enemies.find((e) => e && e.hp > 0 && (e.id === eid || e.netId === eid)) || null;
      }
      if (target) {
        target.hp = payload.killed ? 0 : Math.max(0, target.hp - dmg);
        target.hitFlashTimer = 0.14;
        target.hitFlash = 0.14;
        if ((game.activeLayer || 'surface') === targetLayer) {
          game?.spawnFloat?.(target.x, target.y - 18, `${payload.isCrit ? '💥' : ''}-${dmg}`, rp?.color || '#38f9d7');
        }
      }
      return;
    }

    if (kind === 'build') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      applyTileBuildPatch(game, payload, msg.playerId || '');
      return;
    }

    if (kind === 'mine') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      applyTileMinePatch(game, payload);
      return;
    }

    if (kind === 'crate_open') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      applyRemoteCrateOpen(game, mp, payload, rp);
      return;
    }

    if (kind === 'loot') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      if (payload.kind === 'starter_crate' || payload.crateId) {
        applyRemoteCrateOpen(game, mp, payload, rp);
      }
      if (Number.isFinite(Number(payload.x)) && Number.isFinite(Number(payload.y))) {
        game?.spawnParticles?.(Number(payload.x), Number(payload.y), rp?.color || '#fde047', 6);
      }
      return;
    }

    if (kind === 'world_sync') {
      mp.worldMeta = { ...(mp.worldMeta || {}), ...payload };
      if (!mp.isHost && game) {
        reconcileGuestCoopWorld(game, mp, mp.worldMeta, mp._sessionGen);
        if (verifyActionWorldIdentity(game, mp, mp.worldMeta)) {
          if (Number.isFinite(Number(payload.day)) && Number(payload.day) > Number(game.day || 1)) {
            game.day = Math.round(Number(payload.day));
          }
          if (Number.isFinite(Number(payload.seasonIdx))) {
            game.seasonIdx = Math.round(Number(payload.seasonIdx));
          }
          if (Number.isFinite(Number(payload.timeOfDay))) {
            game.timeOfDay = Number(payload.timeOfDay);
          }
        }
      }
      return;
    }

    // ---- v3.2.0 联机深度共修：濒死倒地与救援同步 ----
    if (kind === 'player_downed') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      if (rp) {
        rp.downed = payload.downed !== false;
        rp.downedTimer = rp.downed ? Math.max(0, Number(payload.downedTimer ?? 25)) : 0;
        rp.reviveProgress = 0;
        if (rp.downed) rp.anim = 'downed';
        if (Number.isFinite(Number(payload.x))) { rp.x = Number(payload.x); rp.targetX = rp.x; }
        if (Number.isFinite(Number(payload.y))) { rp.y = Number(payload.y); rp.targetY = rp.y; }
        if (rp.downed) {
          playCoopSfx(game, 'coop_join', 'warn');
          game?.toast?.(`🆘 仙友【${rp.nickname}】濒死倒地！快靠近按 [F] 救援（${Math.round(rp.downedTimer)}s）！`, 'warn');
        }
      }
      return;
    }

    if (kind === 'revive_progress') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const targetId = sanitizeText(String(payload.targetPlayerId || ''), '', 64);
      const prog = clamp(Number(payload.progress || 0), 0, 1);
      if (!targetId) return;
      if (targetId === mp.playerId) {
        if (game?.player) game.player.reviveProgress = prog;
      } else {
        const targetRp = mp._remoteMap?.get?.(targetId) || null;
        if (targetRp) targetRp.reviveProgress = prog;
      }
      return;
    }

    if (kind === 'revive_complete') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const targetId = sanitizeText(String(payload.targetPlayerId || ''), '', 64);
      const rescuerName = sanitizeText(String(payload.rescuerName || msg.nickname || rp?.nickname || '仙友'), '仙友', 16);
      const hpRatio = clamp(Number(payload.hpRatio || 0.5), 0.1, 1.0);
      if (!targetId) return;
      if (targetId === mp.playerId) {
        if (typeof game?.onCoopRevived === 'function') {
          try { game.onCoopRevived(rescuerName, payload); } catch (_) {}
        } else if (typeof game?.revivePlayer === 'function') {
          try { game.revivePlayer(rescuerName); } catch (_) {}
        } else if (game?.player) {
          game.player.downed = false;
          game.player.downedTimer = 0;
          game.player.reviveProgress = 0;
          game.player.hp = Math.max(1, Math.round((Number(game.player.maxHp) || 100) * hpRatio));
          game.player.invuln = Math.max(Number(game.player.invuln || 0), 2.0);
        }
        playCoopSfx(game, 'revive_chime', 'heal');
        game?.toast?.(`💖 仙友【${rescuerName}】将你成功救起！恢复 ${Math.round(hpRatio * 100)}% 气血！`, 'good');
        game?.unlockAchievement?.('ACH_COOP_REVIVE');
      } else {
        const targetRp = mp._remoteMap?.get?.(targetId) || null;
        if (targetRp) {
          targetRp.downed = false;
          targetRp.downedTimer = 0;
          targetRp.reviveProgress = 0;
          if (targetRp.anim === 'downed') targetRp.anim = 'idle';
        }
        playCoopSfx(game, 'revive_chime', 'coin');
      }
      return;
    }

    // ---- v3.2.0 联机双人战车副驾炮手实时同步 ----
    if (kind === 'vehicle_gunner_join') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const vehId = sanitizeText(String(payload.vehicleId || ''), '', 48);
      const driverId = sanitizeText(String(payload.driverPlayerId || ''), '', 64);
      const gunnerName = sanitizeText(String(payload.gunnerName || msg.nickname || rp?.nickname || '仙友'), '仙友', 16);
      if (!vehId) return;
      if (rp) {
        rp.gunnerVehicleId = vehId;
        rp.gunnerOwnerId = driverId || null;
      }
      if (!driverId || driverId === mp.playerId) {
        if (typeof game?.onCoopVehicleGunnerJoin === 'function') {
          try { game.onCoopVehicleGunnerJoin(vehId, msg.playerId, gunnerName); } catch (_) {}
        } else if (Array.isArray(game?.vehicles?.list)) {
          const veh = game.vehicles.list.find((v) => v && v.id === vehId);
          if (veh) {
            veh.gunnerPeerId = msg.playerId;
            veh.gunnerName = gunnerName;
          }
        }
        playCoopSfx(game, 'coop_join', 'coin');
        game?.toast?.(`🔫 仙友【${gunnerName}】已登乘你的战车副驾炮塔位！`, 'good');
      }
      return;
    }

    if (kind === 'vehicle_gunner_leave') {
      const vehId = sanitizeText(String(payload.vehicleId || ''), '', 48);
      if (rp) {
        rp.gunnerVehicleId = null;
        rp.gunnerOwnerId = null;
      }
      if (typeof game?.onCoopVehicleGunnerLeave === 'function') {
        try { game.onCoopVehicleGunnerLeave(vehId, msg.playerId); } catch (_) {}
      } else if (Array.isArray(game?.vehicles?.list)) {
        for (const veh of game.vehicles.list) {
          if (veh && (veh.gunnerPeerId === msg.playerId || (vehId && veh.id === vehId && veh.gunnerPeerId === msg.playerId))) {
            veh.gunnerPeerId = null;
            veh.gunnerName = '';
          }
        }
      }
      return;
    }

    if (kind === 'vehicle_gunner_fire') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const vehId = sanitizeText(String(payload.vehicleId || ''), '', 48);
      const driverId = sanitizeText(String(payload.driverPlayerId || ''), '', 64);
      const ang = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : (rp?.facing ?? 0);
      if (!vehId) return;
      if (rp) {
        rp.facing = ang;
        rp.dir = angleToDir4(ang);
        rp.shots.push({
          x: Number.isFinite(Number(payload.x)) ? Number(payload.x) : rp.x,
          y: Number.isFinite(Number(payload.y)) ? Number(payload.y) : rp.y,
          vx: Number.isFinite(Number(payload.vx)) ? Number(payload.vx) : Math.cos(ang) * 640,
          vy: Number.isFinite(Number(payload.vy)) ? Number(payload.vy) : Math.sin(ang) * 640,
          col: typeof payload.col === 'string' ? payload.col : '#fde047',
          life: 0.42,
          maxLife: 0.42,
        });
        if (rp.shots.length > 16) rp.shots.shift();
      }
      if (!driverId || driverId === mp.playerId) {
        if (Array.isArray(game?.vehicles?.list)) {
          const veh = game.vehicles.list.find((v) => v && v.id === vehId);
          if (veh) veh.turretAngle = ang;
        }
        if (typeof game?.onCoopVehicleGunnerFire === 'function') {
          try { game.onCoopVehicleGunnerFire(vehId, ang, msg.playerId, payload); } catch (_) {}
        }
      }
      return;
    }

    // ---- v3.2.0 联机共享肉鸽秘境（邀约 / 波次同步 / 全员独立宝箱） ----
    if (kind === 'rift_invite') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const riftId = sanitizeText(String(payload.riftId || ''), '', 48);
      if (!riftId) return;
      const invite = {
        riftId,
        tier: Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1)))),
        seed: Math.round(Number(payload.seed ?? mp.worldSeed ?? 2026)),
        hostName: sanitizeText(String(payload.hostName || msg.nickname || rp?.nickname || '仙友'), '仙友', 16),
        fromPlayerId: msg.playerId || '',
        receivedAt: Date.now(),
      };
      mp.pendingRiftInvite = invite;
      playCoopSfx(game, 'rift_portal', 'gong');
      game?.toast?.(`🌀 仙友【${invite.hostName}】邀你共闯第 ${invite.tier} 阶上古肉鸽秘境！`, 'good');
      if (typeof game?.onCoopRiftInvite === 'function') {
        try { game.onCoopRiftInvite(invite, mp); } catch (_) {}
      }
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        try { window.dispatchEvent(new CustomEvent('lingshu:coop-rift-invite', { detail: invite })); } catch (_) {}
      }
      return;
    }

    if (kind === 'rift_wave_sync') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const riftId = sanitizeText(String(payload.riftId || ''), '', 48);
      if (!riftId) return;
      const syncObj = {
        riftId,
        tier: Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1)))),
        wave: Math.max(0, Math.round(Number(payload.wave || 1))),
        maxWaves: Math.max(1, Math.round(Number(payload.maxWaves || 4))),
        remaining: Math.max(0, Math.round(Number(payload.remaining || 0))),
        state: sanitizeText(String(payload.state || 'active'), 'active', 24),
        bossHp: Math.max(0, Math.round(Number(payload.bossHp || 0))),
        bossMaxHp: Math.max(0, Math.round(Number(payload.bossMaxHp || 0))),
        fromPlayerId: msg.playerId || '',
        updatedAt: Date.now(),
      };
      mp.activeRiftSync = syncObj;
      if (typeof game?.onCoopRiftWaveSync === 'function') {
        try { game.onCoopRiftWaveSync(syncObj, mp); } catch (_) {}
      }
      return;
    }

    if (kind === 'rift_boss_loot') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const riftId = sanitizeText(String(payload.riftId || ''), '', 48);
      if (!riftId) return;
      if (!(mp._settledRiftLoot instanceof Set)) mp._settledRiftLoot = new Set();
      if (mp._settledRiftLoot.has(riftId)) return;
      mp._settledRiftLoot.add(riftId);

      const tier = Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1))));
      const bossName = sanitizeText(String(payload.bossName || '秘境魔将'), '秘境魔将', 24);
      if (typeof game?.onCoopRiftBossLoot === 'function') {
        try { game.onCoopRiftBossLoot({ ...payload, riftId, tier, bossName }, mp); } catch (_) {}
      } else {
        if (typeof game?.addItem === 'function') {
          game.addItem('credits', 180 * tier);
          game.addItem('spirit_stone', 12 * tier);
        }
        const px = Number.isFinite(Number(payload.x)) ? Number(payload.x) : (game?.player?.x ?? 0);
        const py = Number.isFinite(Number(payload.y)) ? Number(payload.y) : (game?.player?.y ?? 0);
        game?.spawnParticles?.(px, py, '#fbbf24', 24);
      }
      playCoopSfx(game, 'blessing_pick', 'gong');
      game?.toast?.(`💎 联机共破【${bossName}】！专属秘境宝箱已为你爆落！`, 'good');
      game?.unlockAchievement?.('ACH_RIFT_CONQUEROR');
      game?.unlockAchievement?.('ACH_COOP_REVIVE');
      return;
    }
  } finally {
    mp._applyingRemote = false;
  }
}

export function handleIncomingCoopMessage(game, msg, expectedGen = null) {
  const mp = initMultiplayer(game);
  if (!msg || typeof msg !== 'object') return;
  if (expectedGen !== null && mp._sessionGen !== expectedGen) return;
  if (mp.active && isGameSessionInvalidated(game, mp)) {
    leaveRoom(game, { silent: true, skipRestore: true });
    return;
  }
  const type = String(msg.type || '');

  if (type === 'pong') {
    const sentTs = Number(msg.ts || 0);
    if (sentTs > 0) mp.rttMs = Math.max(1, Math.min(9999, Date.now() - sentTs));
    return;
  }

  if (type === 'welcome') {
    mp.connected = true;
    mp.connecting = false;
    mp.reconnecting = false;
    mp._welcomed = true;
    mp.roomCode = normalizeRoomCode(String(msg.roomCode || mp.roomCode || '')) || String(msg.roomCode || mp.roomCode || '');
    mp.playerId = String(msg.playerId || '');
    mp.nickname = sanitizeText(String(msg.nickname || mp.nickname), mp.nickname, 16);
    mp.color = typeof msg.color === 'string' ? msg.color : '#38f9d7';
    mp.isHost = !!msg.isHost;
    mp.hostId = String(msg.hostId || '');
    mp.worldMeta = (msg.worldMeta && typeof msg.worldMeta === 'object') ? { ...msg.worldMeta } : null;
    if (mp.worldMeta && Number.isFinite(Number(mp.worldMeta.worldSeed))) {
      mp.worldSeed = Math.round(Number(mp.worldMeta.worldSeed));
      mp.worldId = `${mp.roomCode}:${mp.worldSeed}`;
      mp.worldMeta.roomCode = mp.roomCode;
      mp.worldMeta.worldId = mp.worldId;
    }
    resetRemotePlayers(mp);
    if (Array.isArray(msg.players)) {
      for (const peer of msg.players) upsertRemotePlayer(mp, peer);
    }
    syncRemoteArray(mp);

    // P1-20：仅在收到 welcome 且稳定存活满 5 秒后才重置重连重试预算
    clearStableTimer(mp);
    const stableGen = mp._sessionGen;
    mp._stableTimer = setTimeout(() => {
      mp._stableTimer = null;
      if (mp._sessionGen === stableGen && mp.connected && mp._welcomed && !mp._manualLeave) {
        mp._reconnectAttempts = 0;
      }
    }, STABLE_CONNECTION_MS);

    playCoopSfx(game, 'coop_join', 'coin');
    const roleTag = mp.isHost ? '房主' : '仙友';
    game?.toast?.(`🤝 已进入联机房间【${mp.roomCode}】（${roleTag} · 当前 ${mp.remotePlayers.length + 1}/${MAX_PLAYERS} 人）`, 'good');

    const blockReason = getWorldMutationBlockReason(game);
    if (mp.isHost) {
      const hostSeed = Math.round(Number(game?.worlds?.surface?.seed ?? 2026));
      mp.worldSeed = hostSeed;
      mp.worldId = `${mp.roomCode}:${hostSeed}`;
      if (blockReason === null) {
        broadcastAction(game, 'world_sync', buildHostWorldSyncPayload(game, mp));
      }
    } else if (mp.worldMeta) {
      if (blockReason === null) {
        reconcileGuestCoopWorld(game, mp, mp.worldMeta, mp._sessionGen);
      } else if (blockReason === 'paused') {
        mp._deferredWorldSync = { gen: mp._sessionGen, msg: { kind: 'world_sync', payload: mp.worldMeta } };
      }
    }
    return;
  }

  if (type === 'player_joined') {
    const rp = upsertRemotePlayer(mp, msg.player);
    if (msg.hostId) mp.hostId = String(msg.hostId);
    playCoopSfx(game, 'coop_join', 'coin');
    if (rp) {
      game?.toast?.(`🤝 仙友【${rp.nickname}】御剑加入房间【${mp.roomCode}】！`, 'good');
    }
    if (mp.isHost && getWorldMutationBlockReason(game) === null) {
      broadcastAction(game, 'world_sync', buildHostWorldSyncPayload(game, mp));
    }
    return;
  }

  if (type === 'player_left') {
    const gone = removeRemotePlayer(mp, msg.playerId);
    if (msg.hostId) {
      mp.hostId = String(msg.hostId);
      mp.isHost = mp.hostId === mp.playerId;
    }
    if (msg.playerId) {
      if (typeof game?.onCoopVehicleGunnerLeave === 'function' && gone?.gunnerVehicleId) {
        try { game.onCoopVehicleGunnerLeave(gone.gunnerVehicleId, msg.playerId); } catch (_) {}
      } else if (Array.isArray(game?.vehicles?.list)) {
        for (const veh of game.vehicles.list) {
          if (veh && veh.gunnerPeerId === msg.playerId) {
            veh.gunnerPeerId = null;
            veh.gunnerName = '';
          }
        }
      }
    }
    if (gone) {
      game?.toast?.(`👋 仙友【${gone.nickname}】已离开联机房间`, 'info');
    }
    return;
  }

  if (type === 'host_changed') {
    mp.hostId = String(msg.hostId || '');
    mp.isHost = mp.hostId === mp.playerId;
    for (const rp of mp.remotePlayers) {
      rp.isHost = rp.playerId === mp.hostId;
    }
    const label = mp.isHost ? '你已成为新房主！' : `房主已移交至【${sanitizeText(String(msg.hostName || '仙友'), '仙友', 16)}】`;
    game?.toast?.(`👑 ${label}`, 'info');
    return;
  }

  if (type === 'state') {
    upsertRemotePlayer(mp, msg);
    return;
  }

  if (type === 'action') {
    applyRemoteAction(game, mp, msg, false);
    return;
  }

  if (type === 'error') {
    mp.lastError = sanitizeText(String(msg.message || msg.code || '联机异常'), '联机异常', 64);
    if (msg.code === 'ROOM_FULL' || msg.code === 'INVALID_ROOM') {
      mp._manualLeave = true;
      clearReconnectTimer(mp);
      clearStableTimer(mp);
      mp.active = false;
      mp.connected = false;
      mp.connecting = false;
      mp.reconnecting = false;
      mp.roomCode = '';
    }
    game?.toast?.(`⚠️ ${mp.lastError}`, 'warn');
  }
}

// ============================================================================
//  主循环更新：会话代次巡检 + 延迟队列回放 + 20Hz 状态上报 + 60FPS 平滑插值
// ============================================================================
export function updateMultiplayer(game, rawDt = 0.016) {
  const mp = game?.multiplayer;
  // 离线单人模式 O(1) 立即早退，0 额外开销
  if (!mp) return;
  if (mp.active && isGameSessionInvalidated(game, mp)) {
    leaveRoom(game, { silent: true, skipRestore: true });
    return;
  }
  if (!mp.connected && !mp.connecting && mp.remotePlayers.length === 0 && !mp.localChatBubble) {
    return;
  }

  // P0-01：暂停 / 读档 / 标题页停止期间禁止回放世界改动与上报状态
  const blockReason = getWorldMutationBlockReason(game);
  if (blockReason !== null) {
    if (blockReason === 'title_or_stopped' || blockReason === 'loading') {
      clearDeferredQueues(mp);
    }
    return;
  }

  // 恢复运行后，仅回放同会话代次的暂挂同步与世界动作
  if (mp._deferredWorldSync) {
    const item = mp._deferredWorldSync;
    mp._deferredWorldSync = null;
    if (item && item.gen === mp._sessionGen && item.msg) {
      applyRemoteAction(game, mp, item.msg, true);
    }
  }
  if (Array.isArray(mp._deferredActions) && mp._deferredActions.length > 0) {
    const queue = mp._deferredActions.splice(0, mp._deferredActions.length);
    for (const item of queue) {
      if (item && item.gen === mp._sessionGen && item.msg) {
        applyRemoteAction(game, mp, item.msg, true);
      }
    }
  }

  const dt = clamp(Number(rawDt) || 0.016, 0.001, 0.1);

  // 1) 本机头顶聊天气泡倒计时
  if (mp.localChatBubble) {
    mp.localChatBubble.timer -= dt;
    if (mp.localChatBubble.timer <= 0) mp.localChatBubble = null;
  }

  // 2) 远程队友平滑位置插值与挥剑/弹道/残影/气泡更新
  const smoothAlpha = 1 - Math.exp(-15 * dt);
  for (const rp of mp.remotePlayers) {
    const prevX = rp.x;
    const prevY = rp.y;
    rp.x = lerp(rp.x, rp.targetX, smoothAlpha);
    rp.y = lerp(rp.y, rp.targetY, smoothAlpha);
    const stepDist = Math.hypot(rp.x - prevX, rp.y - prevY);
    if (stepDist > 0.35 || rp.anim === 'walk') {
      rp.walkPhase = (rp.walkPhase + dt * 9.5) % (Math.PI * 2);
    }
    if (rp.hitFlash > 0) rp.hitFlash = Math.max(0, rp.hitFlash - dt);
    if (rp.swingTimer > 0) rp.swingTimer = Math.max(0, rp.swingTimer - dt);
    if (rp.downed && rp.downedTimer > 0) rp.downedTimer = Math.max(0, rp.downedTimer - dt);

    if (rp.chatBubble) {
      rp.chatBubble.timer -= dt;
      rp.chatTimer = Math.max(0, rp.chatBubble.timer);
      if (rp.chatBubble.timer <= 0) {
        rp.chatBubble = null;
        rp.chatText = '';
        rp.chatTimer = 0;
      }
    }

    for (let i = rp.dashTrail.length - 1; i >= 0; i--) {
      rp.dashTrail[i].alpha -= dt * 2.4;
      if (rp.dashTrail[i].alpha <= 0) rp.dashTrail.splice(i, 1);
    }

    for (let i = rp.shots.length - 1; i >= 0; i--) {
      const sh = rp.shots[i];
      sh.life -= dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      if (sh.life <= 0) rp.shots.splice(i, 1);
    }
  }

  // 3) 20Hz 上报本机状态 + 10s 心跳 Ping + 房主周期世界同步
  if (!mp.connected) return;

  mp._sendAcc += dt;
  mp._idleAcc += dt;
  if (mp._sendAcc >= STATE_SEND_INTERVAL) {
    mp._sendAcc = 0;
    const p = game?.player || {};
    const activeVeh = game?.vehicles?.activeVehicleId
      ? (game.vehicles.list || []).find((v) => v && v.id === game.vehicles.activeVehicleId)
      : null;
    const x = Math.round(Number(p.x || 0));
    const y = Math.round(Number(p.y || 0));
    const vx = Math.round(Number(p.vx || 0));
    const vy = Math.round(Number(p.vy || 0));
    const facing = Number((Number(p.facing || 0)).toFixed(2));
    const layer = game?.activeLayer || 'surface';
    const hp = Math.round(Number(p.hp ?? 100));
    const maxHp = Math.max(1, Math.round(Number(p.maxHp ?? 100)));
    const weapon = String(p.weapon || 'fist');
    const dashing = Number(p.dashTimer || 0) > 0;
    const sneaking = !!p.sneaking;
    const downed = !!p.downed;
    const downedTimer = downed ? Number(clamp(Number(p.downedTimer || 0), 0, 60).toFixed(2)) : 0;
    const comboCount = Math.max(0, Math.round(Number(game?.comboStreak?.count || 0)));
    const gunnerVehicleId = mp.gunnerVehicleId || game?.vehicles?.gunnerVehicleId || null;
    const gunnerOwnerId = mp.gunnerOwnerId || null;
    const anim = downed ? 'downed'
      : activeVeh ? 'drive'
      : dashing ? 'dash'
      : Number(p.swingTimer || 0) > 0 ? 'attack'
      : Math.hypot(vx, vy) > 10 ? 'walk'
      : sneaking ? 'sneak' : 'idle';

    const sig = `${x},${y},${facing},${anim},${layer},${hp},${weapon},${dashing ? 1 : 0},${downed ? 1 : 0},${comboCount},${activeVeh?.id || ''},${gunnerVehicleId || ''}`;
    if (sig !== mp._lastSentSig || mp._idleAcc >= IDLE_HEARTBEAT_INTERVAL) {
      mp._lastSentSig = sig;
      mp._idleAcc = 0;
      sendWsJson(mp, {
        type: 'state',
        x,
        y,
        vx,
        vy,
        facing,
        anim,
        layer,
        hp,
        maxHp,
        realm: Number(p.realm || 0),
        weapon,
        sneaking,
        dashing,
        downed,
        downedTimer,
        comboCount,
        gunnerVehicleId,
        gunnerOwnerId,
        nickname: mp.nickname,
        vehicle: activeVeh ? { id: activeVeh.id, angle: Number(activeVeh.angle || 0), speed: Number(activeVeh.speed || 0) } : null,
      });
    }
  }

  mp._pingAcc += dt;
  if (mp._pingAcc >= PING_INTERVAL) {
    mp._pingAcc = 0;
    sendWsJson(mp, { type: 'ping', ts: Date.now() });
  }

  if (mp.isHost) {
    mp._worldSyncAcc += dt;
    if (mp._worldSyncAcc >= 12.0) {
      mp._worldSyncAcc = 0;
      broadcastAction(game, 'world_sync', buildHostWorldSyncPayload(game, mp));
    }
  }
}

// ============================================================================
//  v3.2.0 联机深度共修快捷 API（倒地救援 / 双人副驾炮手 / 共享上古秘境）
// ============================================================================
export function broadcastPlayerDowned(game, downed = true, downedTimer = 25) {
  const p = game?.player || {};
  return broadcastAction(game, 'player_downed', {
    downed: downed !== false,
    downedTimer: downed !== false ? clamp(Number(downedTimer || 25), 0, 60) : 0,
    x: Math.round(Number(p.x || 0)),
    y: Math.round(Number(p.y || 0)),
  });
}

export function broadcastReviveProgress(game, targetPlayerId, progress = 0) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected || !targetPlayerId) return false;
  const now = Date.now();
  const prog = clamp(Number(progress || 0), 0, 1);
  if (prog < 1 && now - (mp._lastReviveProgAt || 0) < 120) return false;
  mp._lastReviveProgAt = now;
  const p = game?.player || {};
  return broadcastAction(game, 'revive_progress', {
    targetPlayerId: String(targetPlayerId),
    progress: prog,
    x: Math.round(Number(p.x || 0)),
    y: Math.round(Number(p.y || 0)),
  });
}

export function broadcastReviveComplete(game, targetPlayerId, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected || !targetPlayerId) return false;
  const targetId = String(targetPlayerId);
  const rescuerName = sanitizeText(String(opts?.rescuerName || mp.nickname || game?.player?.name || '仙友'), '仙友', 16);
  const hpRatio = clamp(Number(opts?.hpRatio ?? 0.5), 0.1, 1.0);
  const targetRp = mp._remoteMap?.get?.(targetId) || null;
  if (targetRp) {
    targetRp.downed = false;
    targetRp.downedTimer = 0;
    targetRp.reviveProgress = 0;
    if (targetRp.anim === 'downed') targetRp.anim = 'idle';
  }
  const sent = broadcastAction(game, 'revive_complete', {
    targetPlayerId: targetId,
    rescuerName,
    hpRatio,
  });
  if (sent) {
    playCoopSfx(game, 'revive_chime', 'heal');
    game?.unlockAchievement?.('ACH_COOP_REVIVE');
  }
  return sent;
}

export function getNearestDownedPeer(game, maxDist = 96) {
  const mp = game?.multiplayer;
  const p = game?.player;
  if (!mp || !mp.connected || !p) return null;
  const curLayer = game?.activeLayer || 'surface';
  let best = null;
  let bestD = maxDist;
  for (const rp of mp.remotePlayers) {
    if (!rp || !rp.downed) continue;
    if (rp.layer && rp.layer !== curLayer) continue;
    const d = Math.hypot(rp.x - p.x, rp.y - p.y);
    if (d <= bestD) {
      bestD = d;
      best = rp;
    }
  }
  return best;
}

export function joinRemoteVehicleGunner(game, vehicleId, driverPlayerId = '') {
  const mp = game?.multiplayer;
  const vehId = sanitizeText(String(vehicleId || ''), '', 48);
  if (!mp || !mp.connected || !vehId) return false;
  const driverId = sanitizeText(String(driverPlayerId || ''), '', 64);
  mp.gunnerVehicleId = vehId;
  mp.gunnerOwnerId = driverId || null;
  return broadcastAction(game, 'vehicle_gunner_join', {
    vehicleId: vehId,
    driverPlayerId: driverId,
    gunnerName: mp.nickname,
  });
}

export function leaveRemoteVehicleGunner(game, vehicleId = '') {
  const mp = game?.multiplayer;
  if (!mp) return false;
  const vehId = sanitizeText(String(vehicleId || mp.gunnerVehicleId || ''), '', 48);
  const driverId = sanitizeText(String(mp.gunnerOwnerId || ''), '', 64);
  mp.gunnerVehicleId = null;
  mp.gunnerOwnerId = null;
  if (!mp.connected) return false;
  return broadcastAction(game, 'vehicle_gunner_leave', {
    vehicleId: vehId,
    driverPlayerId: driverId,
  });
}

export function broadcastVehicleGunnerFire(game, payload = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected) return false;
  const vehId = sanitizeText(String(payload.vehicleId || mp.gunnerVehicleId || ''), '', 48);
  if (!vehId) return false;
  const p = game?.player || {};
  const ang = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : Number(p.facing || 0);
  return broadcastAction(game, 'vehicle_gunner_fire', {
    vehicleId: vehId,
    driverPlayerId: sanitizeText(String(payload.driverPlayerId || mp.gunnerOwnerId || ''), '', 64),
    x: Math.round(Number(payload.x ?? p.x ?? 0)),
    y: Math.round(Number(payload.y ?? p.y ?? 0)),
    vx: Math.round(Number(payload.vx ?? Math.cos(ang) * 640)),
    vy: Math.round(Number(payload.vy ?? Math.sin(ang) * 640)),
    angle: ang,
    dmg: Math.max(1, Math.round(Number(payload.dmg ?? 28))),
    col: typeof payload.col === 'string' ? payload.col : '#fde047',
  });
}

export function getNearestPeerVehicle(game, maxDist = 110) {
  const mp = game?.multiplayer;
  const p = game?.player;
  if (!mp || !mp.connected || !p) return null;
  const curLayer = game?.activeLayer || 'surface';
  let best = null;
  let bestD = maxDist;
  for (const rp of mp.remotePlayers) {
    if (!rp || !rp.vehicle || !rp.vehicle.id) continue;
    if (rp.layer && rp.layer !== curLayer) continue;
    const d = Math.hypot(rp.x - p.x, rp.y - p.y);
    if (d <= bestD) {
      bestD = d;
      best = { peer: rp, vehicleId: rp.vehicle.id, driverPlayerId: rp.playerId, dist: d };
    }
  }
  return best;
}

export function broadcastRiftInvite(game, tier = 1, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected) return false;
  const safeTier = Math.max(1, Math.min(10, Math.round(Number(tier || 1))));
  const riftId = sanitizeText(String(opts?.riftId || `rift_${mp.roomCode || 'r'}_${Date.now().toString(36)}`), '', 48);
  const seed = Math.round(Number(opts?.seed ?? mp.worldSeed ?? game?.worlds?.surface?.seed ?? 2026));
  return broadcastAction(game, 'rift_invite', {
    riftId,
    tier: safeTier,
    seed,
    hostName: mp.nickname,
  });
}

export function broadcastRiftWaveSync(game, summary = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected || !summary || typeof summary !== 'object') return false;
  const riftId = sanitizeText(String(summary.riftId || mp.activeRiftSync?.riftId || ''), '', 48);
  if (!riftId) return false;
  return broadcastAction(game, 'rift_wave_sync', {
    riftId,
    tier: Math.max(1, Math.min(10, Math.round(Number(summary.tier || 1)))),
    wave: Math.max(0, Math.round(Number(summary.wave || 1))),
    maxWaves: Math.max(1, Math.round(Number(summary.maxWaves || 4))),
    remaining: Math.max(0, Math.round(Number(summary.remaining || 0))),
    state: sanitizeText(String(summary.state || 'active'), 'active', 24),
    bossHp: Math.max(0, Math.round(Number(summary.bossHp || 0))),
    bossMaxHp: Math.max(0, Math.round(Number(summary.bossMaxHp || 0))),
  });
}

export function broadcastRiftBossLoot(game, payload = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected) return false;
  const riftId = sanitizeText(String(payload.riftId || mp.activeRiftSync?.riftId || ''), '', 48);
  if (!riftId) return false;
  if (!(mp._settledRiftLoot instanceof Set)) mp._settledRiftLoot = new Set();
  mp._settledRiftLoot.add(riftId);
  const p = game?.player || {};
  return broadcastAction(game, 'rift_boss_loot', {
    riftId,
    tier: Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1)))),
    bossName: sanitizeText(String(payload.bossName || '秘境魔将'), '秘境魔将', 24),
    x: Math.round(Number(payload.x ?? p.x ?? 0)),
    y: Math.round(Number(payload.y ?? p.y ?? 0)),
  });
}

export function acceptPendingRiftInvite(game) {
  const mp = game?.multiplayer;
  if (!mp || !mp.pendingRiftInvite) return { ok: false, reason: 'no_invite' };
  const invite = mp.pendingRiftInvite;
  mp.pendingRiftInvite = null;
  if (typeof game?.startCoopRiftFromInvite === 'function') {
    try { game.startCoopRiftFromInvite(invite); } catch (_) {}
  }
  return { ok: true, invite };
}

// ============================================================================
//  状态查询接口（供 renderer.js 与 ui.js 零耦合读取）
// ============================================================================
export function getRemotePlayers(game, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp || !Array.isArray(mp.remotePlayers)) return [];
  if (opts?.includeOtherLayers) return mp.remotePlayers;
  const curLayer = game?.activeLayer || 'surface';
  return mp.remotePlayers.filter((rp) => rp && (!rp.layer || rp.layer === curLayer));
}

export function getMultiplayerStatus(game) {
  const mp = game?.multiplayer;
  if (!mp) {
    return {
      active: false,
      connected: false,
      connecting: false,
      reconnecting: false,
      roomCode: '',
      playerId: '',
      nickname: getSavedNickname(game),
      color: '#38f9d7',
      isHost: false,
      hostId: '',
      playerCount: 1,
      maxPlayers: MAX_PLAYERS,
      inviteUrl: '',
      gunnerVehicleId: null,
      pendingRiftInvite: null,
      activeRiftSync: null,
      rttMs: 0,
      lastError: '',
      peers: [],
    };
  }
  return {
    active: !!mp.active,
    connected: !!mp.connected,
    connecting: !!mp.connecting,
    reconnecting: !!mp.reconnecting,
    roomCode: mp.roomCode || '',
    playerId: mp.playerId || '',
    nickname: mp.nickname || '太初掌门',
    color: mp.color || '#38f9d7',
    isHost: !!mp.isHost,
    hostId: mp.hostId || '',
    playerCount: mp.connected ? (mp.remotePlayers.length + 1) : 1,
    maxPlayers: MAX_PLAYERS,
    inviteUrl: mp.roomCode ? getInviteUrl(mp.roomCode) : '',
    gunnerVehicleId: mp.gunnerVehicleId || null,
    pendingRiftInvite: mp.pendingRiftInvite || null,
    activeRiftSync: mp.activeRiftSync || null,
    rttMs: mp.rttMs || 0,
    lastError: mp.lastError || '',
    peers: mp.remotePlayers.map((rp) => ({
      playerId: rp.playerId,
      nickname: rp.nickname,
      color: rp.color,
      isHost: !!rp.isHost,
      layer: rp.layer,
      hp: rp.hp,
      maxHp: rp.maxHp,
      downed: !!rp.downed,
      downedTimer: Number(rp.downedTimer || 0),
      comboCount: Number(rp.comboCount || 0),
      gunnerVehicleId: rp.gunnerVehicleId || null,
      gunnerOwnerId: rp.gunnerOwnerId || null,
    })),
  };
}
