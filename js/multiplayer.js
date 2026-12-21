// ============================================================================
//  《灵枢纪元》v3.1.0 — 零依赖实时联机客户端引擎 (js/multiplayer.js)
//  - 连接免费 Cloudflare Workers + Durable Objects 联机房间服（wss://coop.liuqinci.com）
//  - 支持一键建房 / 输入房码加入 / 邀请链接 ?room=XXXX 自动入房 / 最多 8 人同游
//  - 20Hz 状态上报 + 60FPS 客户端平滑位置插值 + 远程队友挥剑/弹道/残影/头顶聊天气泡渲染态
//  - 同房敌害命中 / 建造 / 采集 / 战利品 / 世界元数据同步 + 断线指数退避重连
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
const MAX_PLAYERS = 8;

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

export function resolveCoopWsBase() {
  if (typeof window !== 'undefined') {
    if (typeof window.LINGSHU_COOP_WS === 'string' && window.LINGSHU_COOP_WS.trim()) {
      return window.LINGSHU_COOP_WS.trim().replace(/\/+$/, '');
    }
    try {
      const qs = new URLSearchParams(window.location?.search || '');
      const override = qs.get('coopWs');
      if (override && /^wss?:\/\//i.test(override.trim())) {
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

function getSurfaceEnemyList(game) {
  if (!game) return [];
  if (Array.isArray(game.enemies?.surface)) return game.enemies.surface;
  if (Array.isArray(game.enemies)) return game.enemies;
  return [];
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
    // 供 renderer.js 直接遍历绘制的远程队友数组（兼容 Array.isArray / for..of / Object.values）
    remotePlayers: [],
    remotePlayersById: {},
    // 本机玩家头顶快捷聊天气泡（供 renderer.js 绘制）
    localChatBubble: null,
    chatHistory: [],
    rttMs: 0,
    lastError: '',
    // 内部连接与节流控制
    _ws: null,
    _wsBase: resolveCoopWsBase(),
    _sendAcc: 0,
    _idleAcc: 0,
    _pingAcc: 0,
    _worldSyncAcc: 0,
    _lastSentSig: '',
    _reconnectAttempts: 0,
    _reconnectTimer: null,
    _manualLeave: false,
    _applyingRemote: false,
  };
}

function syncRemoteArray(mp) {
  mp.remotePlayers = Object.values(mp.remotePlayersById);
}

function upsertRemotePlayer(mp, p) {
  if (!p || !p.playerId || p.playerId === mp.playerId) return null;
  let rp = mp.remotePlayersById[p.playerId];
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
  if (!playerId || !mp.remotePlayersById[playerId]) return null;
  const old = mp.remotePlayersById[playerId];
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

function clearReconnectTimer(mp) {
  if (mp && mp._reconnectTimer) {
    clearTimeout(mp._reconnectTimer);
    mp._reconnectTimer = null;
  }
}

function scheduleReconnect(game, mp) {
  if (!mp || mp._manualLeave || !mp.roomCode) return;
  if (mp._reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
    mp.reconnecting = false;
    mp.active = false;
    mp.lastError = '联机房间重连超时，已安全切回单人游玩';
    game?.toast?.('📡 联机重连超时，已自动切回单人模式（存档不受影响）', 'warn');
    return;
  }
  clearReconnectTimer(mp);
  const delayMs = Math.min(16000, 1000 * Math.pow(2, mp._reconnectAttempts));
  mp._reconnectAttempts++;
  mp.reconnecting = true;
  mp._reconnectTimer = setTimeout(() => {
    mp._reconnectTimer = null;
    if (!mp._manualLeave && mp.roomCode) {
      openRoomSocket(game, mp, mp.roomCode, mp.nickname);
    }
  }, delayMs);
}

function openRoomSocket(game, mp, roomCode, nickname) {
  const WS = getWebSocketCtor(game);
  if (!WS) {
    mp.lastError = '当前环境不支持 WebSocket';
    return { ok: false, reason: mp.lastError };
  }

  // 先干净关闭旧连接（防止重连双开）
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

  const wsBase = resolveCoopWsBase();
  mp._wsBase = wsBase;
  const seed = Number(game?.worlds?.surface?.seed ?? 2026);
  const sx = Math.round(Number(game?.worlds?.surface?.spawnX ?? 44));
  const sy = Math.round(Number(game?.worlds?.surface?.spawnY ?? 44));
  const sect = sanitizeText(String(game?.sectName || '太初天工宗'), '太初天工宗', 20);
  const params = new URLSearchParams({
    nick: nickname,
    seed: String(Math.round(seed)),
    sx: String(sx),
    sy: String(sy),
    sect,
  });
  const url = `${wsBase}/room/${encodeURIComponent(roomCode)}?${params.toString()}`;

  mp.active = true;
  mp.connecting = true;
  mp.connected = false;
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
    if (mp._ws !== ws) return;
    mp.connecting = false;
    mp.connected = true;
    mp.reconnecting = false;
    mp._reconnectAttempts = 0;
    mp._sendAcc = STATE_SEND_INTERVAL;
    mp._pingAcc = 0;
    mp._lastSentSig = '';
    sendWsJson(mp, { type: 'ping', ts: Date.now() });
  };

  ws.onmessage = (evt) => {
    if (mp._ws !== ws) return;
    const raw = evt?.data;
    if (raw === 'pong') return;
    if (typeof raw !== 'string') return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return;
    }
    handleIncomingCoopMessage(game, msg);
  };

  ws.onerror = () => {
    if (mp._ws !== ws) return;
    mp.lastError = '联机网络波动';
  };

  ws.onclose = (evt) => {
    if (mp._ws !== ws) return;
    mp._ws = null;
    mp.connected = false;
    mp.connecting = false;
    const code = evt?.code || 1000;
    if (mp._manualLeave || code === 1008) {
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
//  公开 API：初始化 / 建房 / 加房 / 退房 / 邀请链接 / 自动入房
// ============================================================================
export function initMultiplayer(game, opts = {}) {
  if (!game || typeof game !== 'object') return createEmptyMultiplayerState(null);
  if (!game.multiplayer || typeof game.multiplayer !== 'object' || !game.multiplayer.initialized) {
    game.multiplayer = createEmptyMultiplayerState(game);
  }
  if (typeof opts?.wsBase === 'string' && opts.wsBase.trim()) {
    game.multiplayer._wsBase = opts.wsBase.trim().replace(/\/+$/, '');
  }
  if (typeof opts?.nickname === 'string' && opts.nickname.trim()) {
    game.multiplayer.nickname = sanitizeText(opts.nickname, game.multiplayer.nickname, 16);
  }
  return game.multiplayer;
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
  const nick = sanitizeText(nickname || mp.nickname || getSavedNickname(game), '太初掌门', 16);
  saveNickname(nick);
  const roomCode = generateRoomCode(6);
  mp.remotePlayersById = {};
  syncRemoteArray(mp);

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
  const nick = sanitizeText(nickname || mp.nickname || getSavedNickname(game), '御剑仙友', 16);
  saveNickname(nick);
  mp.remotePlayersById = {};
  syncRemoteArray(mp);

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
  mp._manualLeave = true;
  clearReconnectTimer(mp);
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
  mp.active = false;
  mp.connected = false;
  mp.connecting = false;
  mp.reconnecting = false;
  mp.roomCode = '';
  mp.playerId = '';
  mp.isHost = false;
  mp.hostId = '';
  mp.rttMs = 0;
  mp.worldMeta = null;
  mp.remotePlayersById = {};
  syncRemoteArray(mp);
  mp.localChatBubble = null;
  if (prevCode && !opts?.silent) {
    game?.toast?.(`👋 已离开联机房间【${prevCode}】，继续畅玩单人修仙！`, 'info');
  }
  return { ok: true, leftRoom: prevCode };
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
  // 单人离线或正在回放远端事件时静默返回 false（绝不报错、绝不死循环回声！）
  if (!mp || !mp.connected || mp._applyingRemote) return false;
  if (typeof kind !== 'string' || !kind) return false;
  const layer = game?.activeLayer || 'surface';
  return sendWsJson(mp, {
    type: 'action',
    kind,
    payload: { layer, ...(payload && typeof payload === 'object' ? payload : {}) },
  });
}

function applyRemoteAction(game, mp, msg) {
  const kind = String(msg.kind || '');
  const payload = (msg.payload && typeof msg.payload === 'object') ? msg.payload : {};
  const rp = mp.remotePlayersById[msg.playerId] || null;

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
      const dmg = Math.max(0, Math.round(Number(payload.dmg || 0)));
      if (dmg <= 0) return;
      const enemies = getSurfaceEnemyList(game);
      let target = payload.enemyId ? enemies.find((e) => e && e.id === payload.enemyId && e.hp > 0) : null;
      if (!target && Number.isFinite(Number(payload.x)) && Number.isFinite(Number(payload.y))) {
        let bestD = 56;
        for (const e of enemies) {
          if (!e || e.hp <= 0) continue;
          const d = Math.hypot(e.x - Number(payload.x), e.y - Number(payload.y));
          if (d < bestD) { bestD = d; target = e; }
        }
      }
      if (target) {
        target.hp = payload.killed ? 0 : Math.max(0, target.hp - dmg);
        target.hitFlashTimer = 0.14;
        target.hitFlash = 0.14;
        game?.spawnFloat?.(target.x, target.y - 18, `${payload.isCrit ? '💥' : ''}-${dmg}`, rp?.color || '#38f9d7');
      }
      return;
    }

    if (kind === 'build') {
      const w = game?.worlds?.surface;
      const tx = Math.round(Number(payload.tx));
      const ty = Math.round(Number(payload.ty));
      if (!w || !Number.isFinite(tx) || !Number.isFinite(ty)) return;
      const tile = WorldMod.getTile?.(w, tx, ty, true);
      if (!tile) return;
      if (payload.removed) {
        tile.building = null;
        w._buildingCoords?.delete?.(`${tx},${ty}`);
      } else if (payload.buildingId && !tile.building) {
        tile.building = {
          id: payload.buildingId,
          hp: 160,
          maxHp: 160,
          dir: Math.round(Number(payload.dir || 0)) & 3,
          builtByCoop: msg.playerId,
        };
        w._buildingCoords?.add?.(`${tx},${ty}`);
      }
      WorldMod.markTileDirty?.(w, tile);
      return;
    }

    if (kind === 'mine') {
      const w = game?.worlds?.surface;
      const tx = Math.round(Number(payload.tx));
      const ty = Math.round(Number(payload.ty));
      if (!w || !Number.isFinite(tx) || !Number.isFinite(ty)) return;
      const tile = WorldMod.getTile?.(w, tx, ty, false);
      if (!tile) return;
      if (payload.cleared) {
        if (payload.kind === 'rock') WorldMod.clearMountainRock?.(tile);
        else tile.resource = null;
        WorldMod.markTileDirty?.(w, tile);
      }
      return;
    }

    if (kind === 'loot') {
      if (Number.isFinite(Number(payload.x)) && Number.isFinite(Number(payload.y))) {
        game?.spawnParticles?.(Number(payload.x), Number(payload.y), rp?.color || '#fde047', 6);
      }
      return;
    }

    if (kind === 'world_sync') {
      mp.worldMeta = { ...(mp.worldMeta || {}), ...payload };
      if (!mp.isHost && game) {
        if (Number.isFinite(Number(payload.day)) && Number(payload.day) > Number(game.day || 1)) {
          game.day = Number(payload.day);
        }
        if (Number.isFinite(Number(payload.timeOfDay))) {
          game.timeOfDay = Number(payload.timeOfDay);
        }
      }
      return;
    }
  } finally {
    mp._applyingRemote = false;
  }
}

export function handleIncomingCoopMessage(game, msg) {
  const mp = initMultiplayer(game);
  if (!msg || typeof msg !== 'object') return;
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
    mp.roomCode = String(msg.roomCode || mp.roomCode);
    mp.playerId = String(msg.playerId || '');
    mp.nickname = sanitizeText(String(msg.nickname || mp.nickname), mp.nickname, 16);
    mp.color = typeof msg.color === 'string' ? msg.color : '#38f9d7';
    mp.isHost = !!msg.isHost;
    mp.hostId = String(msg.hostId || '');
    mp.worldMeta = msg.worldMeta || null;
    mp.remotePlayersById = {};
    if (Array.isArray(msg.players)) {
      for (const peer of msg.players) upsertRemotePlayer(mp, peer);
    }
    syncRemoteArray(mp);
    playCoopSfx(game, 'coop_join', 'coin');
    const roleTag = mp.isHost ? '房主' : '仙友';
    game?.toast?.(`🤝 已进入联机房间【${mp.roomCode}】（${roleTag} · 当前 ${mp.remotePlayers.length + 1}/${MAX_PLAYERS} 人）`, 'good');
    if (mp.isHost) {
      broadcastAction(game, 'world_sync', {
        worldSeed: Number(game?.worlds?.surface?.seed ?? 2026),
        day: Number(game?.day || 1),
        seasonIdx: Number(game?.seasonIdx || 0),
        timeOfDay: Number(game?.timeOfDay || 8),
        weather: String(game?.weather?.id || game?.weather || 'clear'),
        era: Number(game?.era || 0),
        sectName: String(game?.sectName || '太初天工宗'),
        spawnX: Number(game?.worlds?.surface?.spawnX ?? 44),
        spawnY: Number(game?.worlds?.surface?.spawnY ?? 44),
      });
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
    return;
  }

  if (type === 'player_left') {
    const gone = removeRemotePlayer(mp, msg.playerId);
    if (msg.hostId) {
      mp.hostId = String(msg.hostId);
      mp.isHost = mp.hostId === mp.playerId;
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
    applyRemoteAction(game, mp, msg);
    return;
  }

  if (type === 'error') {
    mp.lastError = sanitizeText(String(msg.message || msg.code || '联机异常'), '联机异常', 64);
    if (msg.code === 'ROOM_FULL' || msg.code === 'INVALID_ROOM') {
      mp._manualLeave = true;
      clearReconnectTimer(mp);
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
//  主循环更新：20Hz 状态上报 + 60FPS 远程队友平滑插值与视觉特效衰减
// ============================================================================
export function updateMultiplayer(game, rawDt = 0.016) {
  const mp = game?.multiplayer;
  // 离线单人模式 O(1) 立即早退，0 额外开销
  if (!mp) return;
  if (!mp.connected && !mp.connecting && mp.remotePlayers.length === 0 && !mp.localChatBubble) {
    return;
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
    const anim = activeVeh ? 'drive'
      : dashing ? 'dash'
      : Number(p.swingTimer || 0) > 0 ? 'attack'
      : Math.hypot(vx, vy) > 10 ? 'walk'
      : sneaking ? 'sneak' : 'idle';

    const sig = `${x},${y},${facing},${anim},${layer},${hp},${weapon},${dashing ? 1 : 0},${activeVeh?.id || ''}`;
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
      broadcastAction(game, 'world_sync', {
        worldSeed: Number(game?.worlds?.surface?.seed ?? 2026),
        day: Number(game?.day || 1),
        seasonIdx: Number(game?.seasonIdx || 0),
        timeOfDay: Number(game?.timeOfDay || 8),
        weather: String(game?.weather?.id || game?.weather || 'clear'),
        era: Number(game?.era || 0),
        sectName: String(game?.sectName || '太初天工宗'),
        spawnX: Number(game?.worlds?.surface?.spawnX ?? 44),
        spawnY: Number(game?.worlds?.surface?.spawnY ?? 44),
      });
    }
  }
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
    })),
  };
}
