// ============================================================================
//  《灵枢纪元》v3.1.0 — Cloudflare Workers + Durable Objects 实时联机房间服
//  架构：Durable Object `CoopRoom` + WebSocket Hibernation API（免费额度友好）
//  路由：
//    - GET /health           → JSON 200 健康检查（含 CORS）
//    - GET /room/:code       → WebSocket 升级进入联机房间（最多 8 人）
//    - GET /room/:code/info  → JSON 200 房间当前人数与房主信息（含 CORS）
//  能力：
//    - 最多 8 人同房、唯一仙袍配色分配、房主选举与断线自动移交
//    - 20Hz 状态转发（坐标/速度/朝向/动作/血量/武器/载具/图层/昵称）
//    - 实时事件广播（attack / shoot / enemy_hit / build / mine / loot / chat_bubble / world_sync）
//    - 原生 Hibernation 心跳保活（ping/pong）与空房自动销毁存储清理
// ============================================================================

const SERVICE_VERSION = '3.1.0';
const MAX_PLAYERS = 8;
const MAX_MESSAGE_BYTES = 8192;
const STATE_MIN_INTERVAL_MS = 35; // 允许客户端 20Hz(50ms) 发送并容忍网络抖动，防洪泛
const EMPTY_ROOM_CLEANUP_MS = 60_000;

const ROOM_CODE_RE = /^[A-Z0-9]{3,12}$/;
const ALLOWED_ACTION_KINDS = new Set([
  'attack',
  'shoot',
  'enemy_hit',
  'build',
  'mine',
  'loot',
  'chat_bubble',
  'world_sync',
]);
const ALLOWED_LAYERS = new Set(['surface', 'cavern', 'siege', 'realm', 'space']);
const ALLOWED_ANIMS = new Set(['idle', 'walk', 'attack', 'dash', 'drive', 'sneak', 'cast']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON']);

const PLAYER_COLORS = [
  '#38f9d7', // 青冥灵玉
  '#fde047', // 太初流金
  '#f472b6', // 灵桃霞粉
  '#60a5fa', // 天枢苍蓝
  '#fb923c', // 炽阳丹橙
  '#a78bfa', // 紫微星辉
  '#4ade80', // 灵竹翠影
  '#fb7185', // 朱雀绯红
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Upgrade, Authorization',
  'Access-Control-Max-Age': '86400',
};

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
    },
  });
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function safeNum(v, fallback = 0, lo = -1e7, hi = 1e7) {
  const n = Number(v);
  return Number.isFinite(n) ? clamp(n, lo, hi) : fallback;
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
  const up = raw.trim().toUpperCase();
  return ROOM_CODE_RE.test(up) ? up : null;
}

function hasDangerousKeys(obj) {
  if (!obj || typeof obj !== 'object') return false;
  for (const k of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(k)) return true;
  }
  return false;
}

function genPlayerId() {
  const rnd = Math.floor(Math.random() * 0xffffff).toString(36).padStart(4, '0');
  const t = (Date.now() & 0xfffff).toString(36);
  return `p_${t}_${rnd}`;
}

function sanitizeActionPayload(kind, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasDangerousKeys(raw)) return {};
  if (kind === 'chat_bubble') {
    const text = sanitizeText(String(raw.text || ''), '', 48);
    return { text };
  }
  if (kind === 'attack') {
    return {
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      angle: Number(safeNum(raw.angle, 0, -100, 100).toFixed(3)),
      weapon: sanitizeText(String(raw.weapon || 'sword'), 'sword', 32),
      combo: Math.round(safeNum(raw.combo, 1, 0, 20)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
  }
  if (kind === 'shoot') {
    return {
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      vx: Math.round(safeNum(raw.vx, 0, -4000, 4000)),
      vy: Math.round(safeNum(raw.vy, 0, -4000, 4000)),
      angle: Number(safeNum(raw.angle, 0, -100, 100).toFixed(3)),
      col: sanitizeText(String(raw.col || '#38f9d7'), '#38f9d7', 20),
      weapon: sanitizeText(String(raw.weapon || 'pistol'), 'pistol', 32),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
  }
  if (kind === 'enemy_hit') {
    return {
      enemyId: sanitizeText(String(raw.enemyId || ''), '', 48),
      typeId: sanitizeText(String(raw.typeId || ''), '', 32),
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      dmg: Math.round(safeNum(raw.dmg, 0, 0, 1e6)),
      isCrit: !!raw.isCrit,
      killed: !!raw.killed,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
  }
  if (kind === 'build') {
    return {
      tx: Math.round(safeNum(raw.tx, 0, -50000, 50000)),
      ty: Math.round(safeNum(raw.ty, 0, -50000, 50000)),
      buildingId: sanitizeText(String(raw.buildingId || ''), '', 40),
      dir: Math.round(safeNum(raw.dir, 0, 0, 3)),
      removed: !!raw.removed,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
  }
  if (kind === 'mine') {
    return {
      tx: Math.round(safeNum(raw.tx, 0, -50000, 50000)),
      ty: Math.round(safeNum(raw.ty, 0, -50000, 50000)),
      kind: sanitizeText(String(raw.kind || 'resource'), 'resource', 32),
      cleared: !!raw.cleared,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
  }
  if (kind === 'loot') {
    return {
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      itemId: sanitizeText(String(raw.itemId || ''), '', 40),
      qty: Math.round(safeNum(raw.qty, 1, 1, 9999)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
  }
  if (kind === 'world_sync') {
    return {
      worldSeed: Math.round(safeNum(raw.worldSeed, 2026, -2e9, 2e9)),
      day: Math.round(safeNum(raw.day, 1, 1, 1e6)),
      seasonIdx: Math.round(safeNum(raw.seasonIdx, 0, 0, 3)),
      timeOfDay: Number(safeNum(raw.timeOfDay, 8, 0, 24).toFixed(2)),
      weather: sanitizeText(String(raw.weather || 'clear'), 'clear', 24),
      era: Math.round(safeNum(raw.era, 0, 0, 10)),
      sectName: sanitizeText(String(raw.sectName || '太初天工宗'), '太初天工宗', 24),
      spawnX: Math.round(safeNum(raw.spawnX, 44, -50000, 50000)),
      spawnY: Math.round(safeNum(raw.spawnY, 44, -50000, 50000)),
    };
  }
  return {};
}

// ============================================================================
//  Worker 入口路由（CORS + /health + /room/:code 转发至对应 Durable Object）
// ============================================================================
export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/' || path === '/health') {
      return jsonResponse({
        ok: true,
        service: 'lingshu-coop',
        version: SERVICE_VERSION,
        hibernation: true,
        maxPlayersPerRoom: MAX_PLAYERS,
        tickHz: 20,
        ts: Date.now(),
      });
    }

    // 匹配 /room/:code 或 /room/:code/info（兼容 /ws/:code 别名）
    const roomMatch = path.match(/^\/(?:room|ws)\/([^/]+)(\/info)?$/i);
    if (roomMatch) {
      const roomCode = normalizeRoomCode(roomMatch[1]);
      if (!roomCode) {
        return jsonResponse({ ok: false, code: 'INVALID_ROOM', error: '房间码需为 3~12 位字母或数字' }, 400);
      }
      if (!env?.COOP_ROOMS) {
        return jsonResponse({ ok: false, code: 'NO_BINDING', error: 'COOP_ROOMS Durable Object 未绑定' }, 500);
      }
      const isInfo = !!roomMatch[2];
      const id = env.COOP_ROOMS.idFromName(roomCode);
      const stub = env.COOP_ROOMS.get(id);

      const forwardUrl = new URL(request.url);
      forwardUrl.pathname = isInfo ? '/info' : '/connect';
      forwardUrl.searchParams.set('room', roomCode);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    return jsonResponse({ ok: false, code: 'NOT_FOUND', error: '未找到对应联机路由' }, 404);
  },
};

// ============================================================================
//  Durable Object: CoopRoom（WebSocket Hibernation API · 最多 8 人同房）
// ============================================================================
export class CoopRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this._lastStateAt = new Map(); // 仅内存防洪泛节流（唤醒后自动重计）

    // 启用 Cloudflare 原生 Hibernation 零计费文本心跳自动应答
    try {
      if (typeof this.ctx?.setWebSocketAutoResponse === 'function' && typeof WebSocketRequestResponsePair === 'function') {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
      }
    } catch (_) {}
  }

  _getAttachment(ws) {
    try {
      const att = typeof ws.deserializeAttachment === 'function' ? ws.deserializeAttachment() : ws._attachment;
      return (att && typeof att === 'object') ? att : null;
    } catch (_) {
      return null;
    }
  }

  _setAttachment(ws, att) {
    try {
      if (typeof ws.serializeAttachment === 'function') {
        ws.serializeAttachment(att);
      } else {
        ws._attachment = att;
      }
    } catch (_) {}
  }

  _publicPlayer(att) {
    if (!att) return null;
    return {
      playerId: att.playerId,
      nickname: att.nickname,
      color: att.color,
      isHost: !!att.isHost,
      joinedAt: att.joinedAt,
      x: att.x,
      y: att.y,
      vx: att.vx,
      vy: att.vy,
      facing: att.facing,
      anim: att.anim,
      layer: att.layer,
      hp: att.hp,
      maxHp: att.maxHp,
      realm: att.realm,
      weapon: att.weapon,
      vehicle: att.vehicle || null,
      sneaking: !!att.sneaking,
      dashing: !!att.dashing,
    };
  }

  _listPeers(excludeWs = null) {
    const sockets = this.ctx.getWebSockets();
    const out = [];
    for (const sock of sockets) {
      if (excludeWs && sock === excludeWs) continue;
      const att = this._getAttachment(sock);
      if (att && att.playerId) out.push(this._publicPlayer(att));
    }
    return out;
  }

  _safeSend(ws, obj) {
    try {
      ws.send(typeof obj === 'string' ? obj : JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  _broadcast(obj, excludeWs = null) {
    const raw = typeof obj === 'string' ? obj : JSON.stringify(obj);
    const sockets = this.ctx.getWebSockets();
    for (const sock of sockets) {
      if (excludeWs && sock === excludeWs) continue;
      try {
        sock.send(raw);
      } catch (_) {}
    }
  }

  _pickColor(sockets) {
    const used = new Set();
    for (const s of sockets) {
      const a = this._getAttachment(s);
      if (a?.color) used.add(a.color);
    }
    for (const col of PLAYER_COLORS) {
      if (!used.has(col)) return col;
    }
    return PLAYER_COLORS[sockets.length % PLAYER_COLORS.length];
  }

  async _getRoomMeta(roomCode = '') {
    const stored = (await this.ctx.storage?.get('roomMeta')) || null;
    if (stored && typeof stored === 'object') return stored;
    return {
      roomCode,
      hostId: null,
      worldMeta: {
        worldSeed: 2026,
        day: 1,
        seasonIdx: 0,
        timeOfDay: 8,
        weather: 'clear',
        era: 0,
        sectName: '太初天工宗',
        spawnX: 44,
        spawnY: 44,
      },
      createdAt: Date.now(),
    };
  }

  async _saveRoomMeta(meta) {
    try {
      await this.ctx.storage?.put('roomMeta', meta);
    } catch (_) {}
  }

  async _electHostIfNeeded(meta, excludeWs = null) {
    const sockets = this.ctx.getWebSockets().filter((s) => s !== excludeWs);
    const alive = [];
    for (const s of sockets) {
      const a = this._getAttachment(s);
      if (a && a.playerId) alive.push({ ws: s, att: a });
    }
    if (alive.length === 0) {
      meta.hostId = null;
      await this._saveRoomMeta(meta);
      // 预约 60 秒后空房自动清理存储
      try {
        await this.ctx.storage?.setAlarm?.(Date.now() + EMPTY_ROOM_CLEANUP_MS);
      } catch (_) {}
      return { changed: false, hostId: null, hostName: '' };
    }

    const currentHost = alive.find((x) => x.att.playerId === meta.hostId);
    if (currentHost) {
      if (!currentHost.att.isHost) {
        currentHost.att.isHost = true;
        this._setAttachment(currentHost.ws, currentHost.att);
      }
      return { changed: false, hostId: currentHost.att.playerId, hostName: currentHost.att.nickname };
    }

    // 房主离线：自动按入房先后将房主移交下一位在场仙友
    alive.sort((a, b) => (a.att.joinedAt || 0) - (b.att.joinedAt || 0));
    const nextHost = alive[0];
    meta.hostId = nextHost.att.playerId;
    for (const item of alive) {
      item.att.isHost = item.att.playerId === meta.hostId;
      this._setAttachment(item.ws, item.att);
    }
    await this._saveRoomMeta(meta);
    return { changed: true, hostId: nextHost.att.playerId, hostName: nextHost.att.nickname };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomCode = normalizeRoomCode(url.searchParams.get('room') || '') || 'ROOM';

    // GET /info: 查询房间当前人数与房主
    if (url.pathname === '/info') {
      const meta = await this._getRoomMeta(roomCode);
      const players = this._listPeers();
      return jsonResponse({
        ok: true,
        roomCode,
        playerCount: players.length,
        maxPlayers: MAX_PLAYERS,
        full: players.length >= MAX_PLAYERS,
        hostId: meta.hostId,
        worldMeta: meta.worldMeta,
        players: players.map((p) => ({ playerId: p.playerId, nickname: p.nickname, color: p.color, isHost: p.isHost })),
      });
    }

    // WebSocket 升级握手
    const upgradeHeader = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgradeHeader !== 'websocket') {
      return jsonResponse({ ok: false, code: 'UPGRADE_REQUIRED', error: '请使用 WebSocket 连接进入联机房间' }, 426);
    }

    const sockets = this.ctx.getWebSockets();
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    // 房间人数上限 8 人校验
    if (sockets.length >= MAX_PLAYERS) {
      this.ctx.acceptWebSocket(server);
      this._safeSend(server, {
        type: 'error',
        code: 'ROOM_FULL',
        message: `房间【${roomCode}】已满（最多 ${MAX_PLAYERS} 人同游）`,
      });
      try { server.close(1008, 'room_full'); } catch (_) {}
      return new Response(null, { status: 101, webSocket: client });
    }

    // 取消可能存在的空房清理定时
    try { await this.ctx.storage?.deleteAlarm?.(); } catch (_) {}

    const meta = await this._getRoomMeta(roomCode);
    meta.roomCode = roomCode;
    const isFirst = sockets.length === 0 || !meta.hostId;

    const playerId = genPlayerId();
    const nickname = sanitizeText(url.searchParams.get('nick') || '', `仙友${sockets.length + 1}`, 16);
    const color = this._pickColor(sockets);
    const reqSeed = safeNum(url.searchParams.get('seed'), NaN, -2e9, 2e9);
    const reqSect = sanitizeText(url.searchParams.get('sect') || '', '', 24);
    const spawnX = Math.round(safeNum(url.searchParams.get('sx'), meta.worldMeta?.spawnX ?? 44, -50000, 50000));
    const spawnY = Math.round(safeNum(url.searchParams.get('sy'), meta.worldMeta?.spawnY ?? 44, -50000, 50000));

    if (isFirst) {
      meta.hostId = playerId;
      if (Number.isFinite(reqSeed)) meta.worldMeta.worldSeed = Math.round(reqSeed);
      if (reqSect) meta.worldMeta.sectName = reqSect;
      meta.worldMeta.spawnX = spawnX;
      meta.worldMeta.spawnY = spawnY;
      await this._saveRoomMeta(meta);
    }

    const attachment = {
      roomCode,
      playerId,
      nickname,
      color,
      isHost: meta.hostId === playerId,
      joinedAt: Date.now(),
      x: spawnX * 32 + 16,
      y: spawnY * 32 + 16,
      vx: 0,
      vy: 0,
      facing: 0,
      anim: 'idle',
      layer: 'surface',
      hp: 100,
      maxHp: 100,
      realm: 0,
      weapon: 'fist',
      vehicle: null,
      sneaking: false,
      dashing: false,
    };

    // 使用 WebSocket Hibernation API 接收并挂载持久化附件
    this.ctx.acceptWebSocket(server, [playerId]);
    this._setAttachment(server, attachment);

    const existingPeers = this._listPeers(server);
    this._safeSend(server, {
      type: 'welcome',
      roomCode,
      playerId,
      nickname,
      color,
      isHost: attachment.isHost,
      hostId: meta.hostId,
      maxPlayers: MAX_PLAYERS,
      worldMeta: meta.worldMeta,
      players: existingPeers,
      serverTime: Date.now(),
    });

    this._broadcast({
      type: 'player_joined',
      player: this._publicPlayer(attachment),
      hostId: meta.hostId,
      playerCount: existingPeers.length + 1,
      serverTime: Date.now(),
    }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== 'string') return;
    if (message === 'ping') {
      this._safeSend(ws, 'pong');
      return;
    }
    if (message.length > MAX_MESSAGE_BYTES) return;

    let msg;
    try {
      msg = JSON.parse(message);
    } catch (_) {
      return;
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || hasDangerousKeys(msg)) return;

    const att = this._getAttachment(ws);
    if (!att || !att.playerId) return;

    const now = Date.now();
    const type = String(msg.type || '');

    // 1) 心跳延迟测量
    if (type === 'ping') {
      this._safeSend(ws, { type: 'pong', ts: safeNum(msg.ts, now, 0, 1e15), serverTime: now });
      return;
    }

    // 2) 20Hz 玩家实时状态同步
    if (type === 'state') {
      const last = this._lastStateAt.get(att.playerId) || 0;
      if (now - last < STATE_MIN_INTERVAL_MS) return;
      this._lastStateAt.set(att.playerId, now);

      att.x = Math.round(safeNum(msg.x, att.x, -2e6, 2e6));
      att.y = Math.round(safeNum(msg.y, att.y, -2e6, 2e6));
      att.vx = Math.round(safeNum(msg.vx, 0, -2400, 2400));
      att.vy = Math.round(safeNum(msg.vy, 0, -2400, 2400));
      att.facing = Number(safeNum(msg.facing, att.facing, -100, 100).toFixed(3));
      att.anim = ALLOWED_ANIMS.has(msg.anim) ? msg.anim : 'idle';
      att.layer = ALLOWED_LAYERS.has(msg.layer) ? msg.layer : 'surface';
      att.maxHp = Math.round(safeNum(msg.maxHp, att.maxHp || 100, 1, 1e7));
      att.hp = Math.round(safeNum(msg.hp, att.hp, 0, att.maxHp));
      att.realm = Math.round(safeNum(msg.realm, att.realm || 0, 0, 30));
      att.weapon = sanitizeText(String(msg.weapon || att.weapon || 'fist'), att.weapon || 'fist', 32);
      att.sneaking = !!msg.sneaking;
      att.dashing = !!msg.dashing;
      if (msg.nickname) att.nickname = sanitizeText(String(msg.nickname), att.nickname, 16);
      if (msg.vehicle && typeof msg.vehicle === 'object' && !Array.isArray(msg.vehicle)) {
        att.vehicle = {
          id: sanitizeText(String(msg.vehicle.id || ''), '', 32),
          angle: Number(safeNum(msg.vehicle.angle, 0, -100, 100).toFixed(2)),
          speed: Math.round(safeNum(msg.vehicle.speed, 0, -1000, 1000)),
        };
      } else {
        att.vehicle = null;
      }
      this._setAttachment(ws, att);

      this._broadcast({
        type: 'state',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        isHost: !!att.isHost,
        x: att.x,
        y: att.y,
        vx: att.vx,
        vy: att.vy,
        facing: att.facing,
        anim: att.anim,
        layer: att.layer,
        hp: att.hp,
        maxHp: att.maxHp,
        realm: att.realm,
        weapon: att.weapon,
        vehicle: att.vehicle,
        sneaking: att.sneaking,
        dashing: att.dashing,
        ts: now,
      }, ws);
      return;
    }

    // 3) 实时动作 / 战斗 / 建造 / 采集 / 战利品 / 聊天气泡 / 世界同步广播
    const actionKind = type === 'action' ? String(msg.kind || '') : type;
    if (ALLOWED_ACTION_KINDS.has(actionKind)) {
      const payload = sanitizeActionPayload(actionKind, type === 'action' ? msg.payload : msg);
      if (actionKind === 'chat_bubble' && !payload.text) return;

      // 仅允许房主更新权威世界元数据（world_sync）
      if (actionKind === 'world_sync') {
        const meta = await this._getRoomMeta(att.roomCode);
        if (meta.hostId !== att.playerId) return;
        meta.worldMeta = { ...meta.worldMeta, ...payload };
        await this._saveRoomMeta(meta);
      }

      this._broadcast({
        type: 'action',
        kind: actionKind,
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    }
  }

  async _handleDisconnect(ws) {
    const att = this._getAttachment(ws);
    if (att?.playerId) {
      this._lastStateAt.delete(att.playerId);
    }
    const roomCode = att?.roomCode || 'ROOM';
    const meta = await this._getRoomMeta(roomCode);
    const election = await this._electHostIfNeeded(meta, ws);

    if (att?.playerId) {
      const remainCount = Math.max(0, this.ctx.getWebSockets().filter((s) => s !== ws).length);
      this._broadcast({
        type: 'player_left',
        playerId: att.playerId,
        nickname: att.nickname,
        hostId: election.hostId,
        playerCount: remainCount,
        serverTime: Date.now(),
      }, ws);
    }
    if (election.changed && election.hostId) {
      this._broadcast({
        type: 'host_changed',
        hostId: election.hostId,
        hostName: election.hostName,
        serverTime: Date.now(),
      }, ws);
    }
  }

  async webSocketClose(ws) {
    await this._handleDisconnect(ws);
    try { ws.close(); } catch (_) {}
  }

  async webSocketError(ws) {
    await this._handleDisconnect(ws);
    try { ws.close(1011, 'ws_error'); } catch (_) {}
  }

  async alarm() {
    // 房间无人超过 60 秒时彻底清理持久化存储，实现零残留房间销毁
    const sockets = this.ctx.getWebSockets();
    if (!sockets || sockets.length === 0) {
      this._lastStateAt.clear();
      try {
        await this.ctx.storage?.deleteAll?.();
      } catch (_) {}
    }
  }
}
