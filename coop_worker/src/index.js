// ============================================================================
//  《灵枢纪元》v3.3.0 — Cloudflare Workers + Durable Objects 实时联机房间服
//  架构：Durable Object `CoopRoom` + WebSocket Hibernation API（免费额度友好）
//  路由：
//    - GET /health           → JSON 200 健康检查（含 CORS）
//    - GET /room/:code       → WebSocket 升级进入联机房间（最多 8 人）
//    - GET /room/:code/info  → JSON 200 房间当前人数与房主信息（含 CORS）
//  能力：
//    - 最多 8 人同房、唯一仙袍配色分配、房主选举与断线自动移交
//    - 20Hz 状态转发（坐标/速度/朝向/动作/血量/武器/载具/倒地救援/连斩/副驾炮位/图层/昵称）
//    - 实时事件广播（战斗/建造/采集/地块变更/补给箱/倒地救援确认/副驾炮手授权/共享秘境参与者结算/世界同步）
//    - UTF-8 真实字节上限 + 每客户端/全房滑动窗口限流 + 补给箱/秘境参与者防重结算/近期地块变更重连回放
//    - 原生 Hibernation 心跳保活（ping/pong）与空房自动销毁存储清理
// ============================================================================

const SERVICE_VERSION = '3.3.0';
const MAX_PLAYERS = 8;
const MAX_MESSAGE_BYTES = 8192;
const MAX_TILE_MUTATE_MESSAGE_BYTES = 32768; // 支持 ≤64 格批量 tile_mutate，其他消息仍严守 8192 字节上限
const STATE_MIN_INTERVAL_MS = 35; // 允许客户端 20Hz(50ms) 发送并容忍网络抖动，防洪泛
const PING_WINDOW_MS = 10_000;
const PING_MAX_PER_WINDOW = 6;
const ACTION_WINDOW_MS = 2_000;
const ACTION_MAX_PER_CLIENT_WINDOW = 30;
const ACTION_MAX_ROOM_WINDOW = 160;
const CHAT_MIN_INTERVAL_MS = 400;
const MAX_OPENED_CRATES = 64;
const MAX_CLEARED_RIFTS = 64;
const MAX_RIFT_RUNS = 32;
const MAX_TILE_PATCHES = 512;
const MAX_TILE_PATCHES_PER_LAYER = 256;
const MAX_TILE_MUTATE_BATCH = 64;
const EMPTY_ROOM_CLEANUP_MS = 60_000;

const TEXT_ENCODER = new TextEncoder();

const ROOM_CODE_RE = /^[A-Z0-9]{3,12}$/;
const ALLOWED_ACTION_KINDS = new Set([
  'attack',
  'shoot',
  'enemy_hit',
  'build',
  'mine',
  'tile_mutate',
  'crate_open',
  'loot',
  'chat_bubble',
  'world_sync',
  // v3.2.0~v3.2.3 联机深度共修：倒地救援（含确认回执）+ 副驾炮手（含落座授权）+ 共享秘境（含参与者鉴权）
  'player_downed',
  'revive_progress',
  'revive_complete',
  'revive_ack',
  'vehicle_gunner_join',
  'vehicle_gunner_leave',
  'vehicle_gunner_fire',
  'gunner_seat_ack',
  'rift_invite',
  'rift_join',
  'rift_leave',
  'rift_wave_sync',
  'rift_boss_loot',
]);
const ALLOWED_LAYERS = new Set(['surface', 'cavern', 'siege', 'realm', 'space', 'rift']);
const ALLOWED_COMBAT_LAYERS = new Set(['surface', 'cavern', 'siege', 'realm', 'rift']);
const ALLOWED_TILE_MUTATE_LAYERS = new Set(['surface', 'cavern']);
const ALLOWED_ANIMS = new Set(['idle', 'walk', 'attack', 'dash', 'drive', 'sneak', 'cast', 'downed']);
const VALID_TERRAINS = new Set([
  'grass', 'bamboo', 'sand', 'snow', 'tundra', 'mountain', 'water', 'dirt',
  'stone', 'stone_floor', 'siege_stone', 'cave_stone', 'cavern', 'cursed',
  'ruins_plain', 'ruin_floor', 'ruin_wall', 'courtyard', 'lava_moat',
  'poison_moat', 'void_space', 'space_deck',
  'glassed_crater', 'reclaimed_land', 'spirit_rift',
]);
const VALID_ROCK_TYPES = new Set([
  'granite', 'slate', 'marble',
  'iron_seam', 'copper_seam', 'coal_seam', 'crystal_seam',
]);
const TILE_MUTATE_BOOL_FIELDS = [
  'overhead', 'overheadMountain', 'isMountainPass', 'subterraneanSpring', 'artificialRock',
  'terraformed', 'isBridge', 'isCourtyard', 'tilled', 'watered', 'spiritInfused',
];
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON', 'hasOwnProperty']);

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

function getUtf8ByteLength(str) {
  if (typeof str !== 'string') return Infinity;
  return TEXT_ENCODER.encode(str).byteLength;
}

function hasDangerousKeys(obj, depth = 0) {
  if (!obj || typeof obj !== 'object') return false;
  if (depth > 6) return true;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (hasDangerousKeys(obj[i], depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (DANGEROUS_KEYS.has(k)) return true;
    const v = obj[k];
    if (v && typeof v === 'object' && hasDangerousKeys(v, depth + 1)) return true;
  }
  return false;
}

function genPlayerId() {
  const rnd = Math.floor(Math.random() * 0xffffff).toString(36).padStart(4, '0');
  const t = (Date.now() & 0xfffff).toString(36);
  return `p_${t}_${rnd}`;
}

function optFiniteInt(raw, lo = -50000, hi = 50000) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(clamp(n, lo, hi)) : null;
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function sanitizeRockPatch(rawRock) {
  if (rawRock === null) return { ok: true, value: null };
  if (!isPlainObject(rawRock) || hasDangerousKeys(rawRock)) return { ok: false, value: null };
  if (typeof rawRock.type !== 'string' || !VALID_ROCK_TYPES.has(rawRock.type)) {
    return { ok: false, value: null };
  }
  const hp = Number(rawRock.hp);
  const maxHp = Number(rawRock.maxHp);
  if (!Number.isFinite(hp) || hp < 0 || !Number.isFinite(maxHp) || maxHp <= 0) {
    return { ok: false, value: null };
  }
  const rockOut = {
    type: rawRock.type,
    hp: Math.round(clamp(hp, 0, 1e7)),
    maxHp: Math.round(clamp(maxHp, 1, 1e7)),
  };
  if (Object.prototype.hasOwnProperty.call(rawRock, 'drillReserves') && rawRock.drillReserves !== undefined) {
    if (typeof rawRock.drillReserves !== 'number' || !Number.isSafeInteger(rawRock.drillReserves) || rawRock.drillReserves <= 0) {
      return { ok: false, value: null };
    }
    rockOut.drillReserves = Math.min(rawRock.drillReserves, 1_000_000);
  }
  if (Object.prototype.hasOwnProperty.call(rawRock, 'reserves') && rawRock.reserves !== undefined) {
    const res = Number(rawRock.reserves);
    if (!Number.isFinite(res) || res <= 0) return { ok: false, value: null };
    rockOut.reserves = Math.round(clamp(res, 1, 1_000_000));
  }
  return { ok: true, value: rockOut };
}

function sanitizeResourcePatch(rawRes) {
  if (rawRes === null) return { ok: true, value: null };
  if (!isPlainObject(rawRes) || hasDangerousKeys(rawRes)) return { ok: false, value: null };
  const resOut = {};
  if (rawRes.type !== undefined) {
    const t = sanitizeText(String(rawRes.type || ''), '', 32);
    if (!t) return { ok: false, value: null };
    resOut.type = t;
  }
  if (rawRes.id !== undefined) {
    const rid = sanitizeText(String(rawRes.id || ''), '', 32);
    if (rid) resOut.id = rid;
  }
  if (rawRes.hp !== undefined) {
    const hp = Number(rawRes.hp);
    if (!Number.isFinite(hp) || hp < 0) return { ok: false, value: null };
    resOut.hp = Math.round(clamp(hp, 0, 1e7));
  }
  if (rawRes.maxHp !== undefined) {
    const mhp = Number(rawRes.maxHp);
    if (!Number.isFinite(mhp) || mhp <= 0) return { ok: false, value: null };
    resOut.maxHp = Math.round(clamp(mhp, 1, 1e7));
  }
  if (rawRes.reserves !== undefined) {
    if (typeof rawRes.reserves !== 'number' || !Number.isSafeInteger(rawRes.reserves) || rawRes.reserves <= 0) {
      return { ok: false, value: null };
    }
    resOut.reserves = Math.min(rawRes.reserves, 1_000_000);
  }
  if (rawRes.amount !== undefined) {
    const amt = Number(rawRes.amount);
    if (!Number.isFinite(amt) || amt < 0) return { ok: false, value: null };
    resOut.amount = Math.round(clamp(amt, 0, 1_000_000));
  }
  if (rawRes.isMountainRock !== undefined) {
    resOut.isMountainRock = !!rawRes.isMountainRock;
  }
  return Object.keys(resOut).length > 0 ? { ok: true, value: resOut } : { ok: false, value: null };
}

function sanitizeTileMutationFields(src) {
  if (!isPlainObject(src) || hasDangerousKeys(src)) return null;
  const out = {};
  if (Object.prototype.hasOwnProperty.call(src, 'ground') && src.ground !== undefined) {
    if (typeof src.ground !== 'string' || !VALID_TERRAINS.has(src.ground)) return null;
    out.ground = src.ground;
  }
  if (Object.prototype.hasOwnProperty.call(src, 'rock') && src.rock !== undefined) {
    const r = sanitizeRockPatch(src.rock);
    if (!r.ok) return null;
    out.rock = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(src, 'resource') && src.resource !== undefined) {
    const r = sanitizeResourcePatch(src.resource);
    if (!r.ok) return null;
    out.resource = r.value;
  }
  if (Object.prototype.hasOwnProperty.call(src, 'minedRockType') && src.minedRockType !== undefined) {
    if (src.minedRockType === null) {
      out.minedRockType = null;
    } else if (typeof src.minedRockType === 'string' && VALID_ROCK_TYPES.has(src.minedRockType)) {
      out.minedRockType = src.minedRockType;
    } else {
      return null;
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'drillReserves') && src.drillReserves !== undefined) {
    if (src.drillReserves === null) {
      out.drillReserves = null;
    } else if (typeof src.drillReserves === 'number' && Number.isSafeInteger(src.drillReserves) && src.drillReserves > 0) {
      out.drillReserves = Math.min(src.drillReserves, 1_000_000);
    } else {
      return null;
    }
  }
  for (const bf of TILE_MUTATE_BOOL_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(src, bf) && src[bf] !== undefined) {
      if (typeof src[bf] !== 'boolean') return null;
      out[bf] = src[bf];
    }
  }
  if (out.overhead !== undefined && out.overheadMountain === undefined) {
    out.overheadMountain = out.overhead;
  } else if (out.overheadMountain !== undefined && out.overhead === undefined) {
    out.overhead = out.overheadMountain;
  }
  if (Object.prototype.hasOwnProperty.call(src, 'crop') && src.crop !== undefined) {
    if (src.crop === null) {
      out.crop = null;
    } else if (isPlainObject(src.crop) && !hasDangerousKeys(src.crop)) {
      const c = {};
      if (src.crop.id !== undefined) c.id = sanitizeText(String(src.crop.id || ''), '', 40);
      if (src.crop.stage !== undefined) c.stage = Math.round(safeNum(src.crop.stage, 0, 0, 20));
      if (src.crop.maxStage !== undefined) c.maxStage = Math.round(safeNum(src.crop.maxStage, 3, 1, 20));
      if (src.crop.days !== undefined) c.days = Number(safeNum(src.crop.days, 0, 0, 1000).toFixed(2));
      if (src.crop.growTimer !== undefined) c.growTimer = Number(safeNum(src.crop.growTimer, 0, 0, 1e5).toFixed(2));
      if (src.crop.watered !== undefined) c.watered = !!src.crop.watered;
      if (c.id) out.crop = c;
    } else {
      return null;
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'building') && src.building !== undefined) {
    if (src.building === null) {
      out.building = null;
    } else if (isPlainObject(src.building) && !hasDangerousKeys(src.building)) {
      const b = {};
      if (src.building.id !== undefined) b.id = sanitizeText(String(src.building.id || ''), '', 40);
      if (src.building.hp !== undefined) b.hp = Math.round(safeNum(src.building.hp, 100, 0, 1e7));
      if (src.building.maxHp !== undefined) b.maxHp = Math.round(safeNum(src.building.maxHp, 100, 1, 1e7));
      if (src.building.dir !== undefined) b.dir = Math.round(safeNum(src.building.dir, 0, 0, 3));
      if (src.building.recipeIdx !== undefined) b.recipeIdx = Math.round(safeNum(src.building.recipeIdx, 0, 0, 100));
      if (src.building.blueprint !== undefined) b.blueprint = !!src.building.blueprint;
      if (src.building.buildProgress !== undefined) b.buildProgress = Math.round(safeNum(src.building.buildProgress, 0, 0, 100));
      if (b.id) out.building = b;
    } else {
      return null;
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'ruin') && src.ruin === null) {
    out.ruin = null;
  }
  return out;
}

function resolveStrictTileMutateLayer(rawLayer, fallbackLayer = 'surface') {
  if (rawLayer === undefined || rawLayer === null || rawLayer === '') {
    return ALLOWED_TILE_MUTATE_LAYERS.has(fallbackLayer) ? fallbackLayer : null;
  }
  if (typeof rawLayer !== 'string') return null;
  const trimmed = rawLayer.trim();
  return ALLOWED_TILE_MUTATE_LAYERS.has(trimmed) ? trimmed : null;
}

function sanitizeTileMutateEntry(raw, defaultLayer = 'surface') {
  if (!isPlainObject(raw) || hasDangerousKeys(raw)) return null;
  const tx = optFiniteInt(raw.tx ?? raw.x, -50000, 50000);
  const ty = optFiniteInt(raw.ty ?? raw.y, -50000, 50000);
  if (tx === null || ty === null) return null;
  const layer = resolveStrictTileMutateLayer(raw.layer, defaultLayer);
  if (!layer) return null;

  let mergedFields = sanitizeTileMutationFields(raw);
  if (!mergedFields) return null;
  if (Object.prototype.hasOwnProperty.call(raw, 'patch') && raw.patch !== undefined) {
    if (isPlainObject(raw.patch) && raw.patch.layer !== undefined) {
      const patchLayer = resolveStrictTileMutateLayer(raw.patch.layer, layer);
      if (!patchLayer || patchLayer !== layer) return null;
    }
    const nested = sanitizeTileMutationFields(raw.patch);
    if (!nested) return null;
    mergedFields = { ...mergedFields, ...nested };
  }
  if (Object.keys(mergedFields).length === 0) return null;

  const entry = {
    tx,
    ty,
    layer,
    ...mergedFields,
    patch: { ...mergedFields },
  };
  const reason = sanitizeText(String(raw.reason || raw.source || ''), '', 32);
  if (reason) entry.reason = reason;
  return entry;
}

function sanitizeActionPayload(kind, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || hasDangerousKeys(raw)) return null;
  const worldSeed = optFiniteInt(raw.worldSeed ?? raw.seed, -2e9, 2e9);
  const worldId = sanitizeText(String(raw.worldId || ''), '', 48);

  if (kind === 'chat_bubble') {
    const text = sanitizeText(String(raw.text || ''), '', 48);
    if (!text) return null;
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
    const layer = ALLOWED_COMBAT_LAYERS.has(raw.layer) ? raw.layer : null;
    const enemyId = sanitizeText(String(raw.enemyId || raw.netId || ''), '', 64);
    const netId = sanitizeText(String(raw.netId || raw.enemyId || ''), '', 64);
    const dmg = Math.round(safeNum(raw.dmg, 0, 0, 1e6));
    if (!layer || (!enemyId && !netId) || dmg <= 0) return null;
    const out = {
      enemyId,
      netId,
      typeId: sanitizeText(String(raw.typeId || ''), '', 32),
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      dmg,
      isCrit: !!raw.isCrit,
      killed: !!raw.killed,
      layer,
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'build') {
    const tx = optFiniteInt(raw.tx, -50000, 50000);
    const ty = optFiniteInt(raw.ty, -50000, 50000);
    const bId = sanitizeText(String(raw.buildingId || raw.bId || raw.id || ''), '', 40);
    const removed = !!raw.removed;
    if (tx === null || ty === null || (!removed && !bId)) return null;
    const out = {
      tx,
      ty,
      buildingId: bId,
      bId,
      dir: Math.round(safeNum(raw.dir, 0, 0, 3)),
      removed,
      asBlueprint: !!raw.asBlueprint,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'mine') {
    const tx = optFiniteInt(raw.tx, -50000, 50000);
    const ty = optFiniteInt(raw.ty, -50000, 50000);
    if (tx === null || ty === null) return null;
    const out = {
      tx,
      ty,
      kind: sanitizeText(String(raw.kind || 'resource'), 'resource', 32),
      cleared: raw.cleared !== false,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    const extraFields = sanitizeTileMutationFields(raw);
    if (!extraFields) return null;
    Object.assign(out, extraFields);
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'tile_mutate') {
    const layer = resolveStrictTileMutateLayer(raw.layer, 'surface');
    if (!layer) return null;
    const reason = sanitizeText(String(raw.reason || raw.source || ''), '', 32);
    if (Array.isArray(raw.tiles)) {
      if (raw.tiles.length === 0 || raw.tiles.length > MAX_TILE_MUTATE_BATCH) return null;
      const sanitizedTiles = [];
      for (const item of raw.tiles) {
        const entry = sanitizeTileMutateEntry(item, layer);
        if (!entry) return null;
        if (reason && !entry.reason) entry.reason = reason;
        sanitizedTiles.push(entry);
      }
      const out = { layer, tiles: sanitizedTiles };
      if (reason) out.reason = reason;
      if (worldSeed !== null) out.worldSeed = worldSeed;
      if (worldId) out.worldId = worldId;
      return out;
    }
    const entry = sanitizeTileMutateEntry(raw, layer);
    if (!entry) return null;
    if (worldSeed !== null) entry.worldSeed = worldSeed;
    if (worldId) entry.worldId = worldId;
    return entry;
  }
  if (kind === 'crate_open') {
    const tx = optFiniteInt(raw.tx, -50000, 50000);
    const ty = optFiniteInt(raw.ty, -50000, 50000);
    const crateId = sanitizeText(String(raw.crateId || raw.id || ''), '', 48);
    if (!crateId && (tx === null || ty === null)) return null;
    const out = {
      tx: tx ?? 0,
      ty: ty ?? 0,
      hasCoords: tx !== null && ty !== null,
      crateId,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'loot') {
    const tx = optFiniteInt(raw.tx, -50000, 50000);
    const ty = optFiniteInt(raw.ty, -50000, 50000);
    const crateId = sanitizeText(String(raw.crateId || ''), '', 48);
    const lootKind = sanitizeText(String(raw.kind || ''), '', 32);
    const out = {
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      itemId: sanitizeText(String(raw.itemId || ''), '', 40),
      qty: Math.round(safeNum(raw.qty, 1, 1, 9999)),
      kind: lootKind,
      crateId,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (tx !== null && ty !== null) {
      out.tx = tx;
      out.ty = ty;
    }
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'world_sync') {
    const resolvedSeed = Math.round(safeNum(raw.worldSeed ?? raw.seed, 2026, -2e9, 2e9));
    const out = {
      worldSeed: resolvedSeed,
      day: Math.round(safeNum(raw.day, 1, 1, 1e6)),
      seasonIdx: Math.round(safeNum(raw.seasonIdx, 0, 0, 3)),
      timeOfDay: Number(safeNum(raw.timeOfDay, 8, 0, 24).toFixed(2)),
      weather: sanitizeText(String(raw.weather || 'clear'), 'clear', 24),
      era: Math.round(safeNum(raw.era, 0, 0, 10)),
      sectName: sanitizeText(String(raw.sectName || '太初天工宗'), '太初天工宗', 24),
      spawnX: Math.round(safeNum(raw.spawnX, 44, -50000, 50000)),
      spawnY: Math.round(safeNum(raw.spawnY, 44, -50000, 50000)),
    };
    if (raw.humbleStart !== undefined) out.humbleStart = !!raw.humbleStart;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'player_downed') {
    const downed = raw.downed !== false;
    const out = {
      downed,
      downedTimer: downed ? Number(safeNum(raw.downedTimer, 25, 0, 60).toFixed(2)) : 0,
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'revive_progress') {
    const targetPlayerId = sanitizeText(String(raw.targetPlayerId || raw.targetId || ''), '', 64);
    if (!targetPlayerId) return null;
    const out = {
      targetPlayerId,
      progress: Number(safeNum(raw.progress, 0, 0, 1).toFixed(3)),
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'revive_complete') {
    const targetPlayerId = sanitizeText(String(raw.targetPlayerId || raw.targetId || ''), '', 64);
    if (!targetPlayerId) return null;
    const out = {
      targetPlayerId,
      rescuerName: sanitizeText(String(raw.rescuerName || ''), '', 16),
      hpRatio: Number(safeNum(raw.hpRatio, 0.5, 0.1, 1.0).toFixed(2)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    const reviveId = sanitizeText(String(raw.reviveId || raw.requestId || ''), '', 64);
    if (reviveId) out.reviveId = reviveId;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'revive_ack') {
    const rescuerPlayerId = sanitizeText(
      String(raw.rescuerPlayerId || raw.rescuerId || raw.targetPlayerId || raw.toPlayerId || ''),
      '',
      64
    );
    const accepted = raw.accepted !== undefined
      ? !!raw.accepted
      : (raw.ok !== undefined ? !!raw.ok : true);
    const out = {
      rescuerPlayerId,
      rescuerId: rescuerPlayerId,
      revivedPlayerId: sanitizeText(String(raw.revivedPlayerId || ''), '', 64),
      revivedName: sanitizeText(String(raw.revivedName || ''), '', 16),
      accepted,
      ok: accepted,
      hpRatio: Number(safeNum(raw.hpRatio, 0.5, 0.1, 1.0).toFixed(2)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    const reviveId = sanitizeText(String(raw.reviveId || raw.requestId || ''), '', 64);
    if (reviveId) out.reviveId = reviveId;
    const reason = sanitizeText(String(raw.reason || ''), '', 32);
    if (reason) out.reason = reason;
    if (raw.hp !== undefined) out.hp = Math.round(safeNum(raw.hp, 1, 0, 1e7));
    if (raw.maxHp !== undefined) out.maxHp = Math.round(safeNum(raw.maxHp, 100, 1, 1e7));
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'vehicle_gunner_join') {
    const vehicleId = sanitizeText(String(raw.vehicleId || ''), '', 64);
    if (!vehicleId) return null;
    const out = {
      vehicleId,
      driverPlayerId: sanitizeText(String(raw.driverPlayerId || raw.ownerPlayerId || raw.ownerPeerId || ''), '', 64),
      gunnerName: sanitizeText(String(raw.gunnerName || ''), '', 16),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'vehicle_gunner_leave') {
    const out = {
      vehicleId: sanitizeText(String(raw.vehicleId || ''), '', 64),
      driverPlayerId: sanitizeText(String(raw.driverPlayerId || raw.ownerPlayerId || raw.ownerPeerId || ''), '', 64),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'vehicle_gunner_fire') {
    const vehicleId = sanitizeText(String(raw.vehicleId || ''), '', 64);
    if (!vehicleId) return null;
    const out = {
      vehicleId,
      driverPlayerId: sanitizeText(String(raw.driverPlayerId || raw.ownerPlayerId || raw.ownerPeerId || ''), '', 64),
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      vx: Math.round(safeNum(raw.vx, 0, -4000, 4000)),
      vy: Math.round(safeNum(raw.vy, 0, -4000, 4000)),
      angle: Number(safeNum(raw.angle, 0, -100, 100).toFixed(3)),
      dmg: Math.round(safeNum(raw.dmg, 24, 1, 1e5)),
      col: sanitizeText(String(raw.col || '#fde047'), '#fde047', 20),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'gunner_seat_ack') {
    const vehicleId = sanitizeText(String(raw.vehicleId || ''), '', 64);
    const gunnerPlayerId = sanitizeText(
      String(raw.gunnerPlayerId || raw.gunnerPeerId || raw.targetPlayerId || ''),
      '',
      64
    );
    if (!vehicleId || !gunnerPlayerId) return null;
    const accepted = raw.accepted !== undefined
      ? !!raw.accepted
      : (raw.ok !== undefined ? !!raw.ok : true);
    const out = {
      vehicleId,
      gunnerPlayerId,
      gunnerPeerId: gunnerPlayerId,
      driverPlayerId: sanitizeText(String(raw.driverPlayerId || raw.ownerPlayerId || raw.ownerPeerId || ''), '', 64),
      gunnerName: sanitizeText(String(raw.gunnerName || ''), '', 16),
      accepted,
      ok: accepted,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    const reason = sanitizeText(String(raw.reason || ''), '', 32);
    if (reason) out.reason = reason;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'rift_invite') {
    const runId = sanitizeText(String(raw.runId || raw.riftId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      riftId: runId,
      tier: Math.round(safeNum(raw.tier, 1, 1, 10)),
      wave: Math.round(safeNum(raw.wave, 1, 0, 10)),
      maxWaves: Math.round(safeNum(raw.maxWaves, 4, 1, 10)),
      seed: Math.round(safeNum(raw.seed, 2026, -2e9, 2e9)),
      hostName: sanitizeText(String(raw.hostName || ''), '', 16),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'rift_join') {
    const runId = sanitizeText(String(raw.runId || raw.riftId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      riftId: runId,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'rift',
    };
    if (raw.tier !== undefined) out.tier = Math.round(safeNum(raw.tier, 1, 1, 10));
    if (raw.wave !== undefined) out.wave = Math.round(safeNum(raw.wave, 1, 0, 10));
    if (raw.seed !== undefined) out.seed = Math.round(safeNum(raw.seed, 2026, -2e9, 2e9));
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'rift_leave') {
    const runId = sanitizeText(String(raw.runId || raw.riftId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      riftId: runId,
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    const reason = sanitizeText(String(raw.reason || ''), '', 32);
    if (reason) out.reason = reason;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'rift_wave_sync') {
    const runId = sanitizeText(String(raw.runId || raw.riftId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      riftId: runId,
      tier: Math.round(safeNum(raw.tier, 1, 1, 10)),
      wave: Math.round(safeNum(raw.wave, 1, 0, 10)),
      maxWaves: Math.round(safeNum(raw.maxWaves, 4, 1, 10)),
      remaining: Math.round(safeNum(raw.remaining, 0, 0, 500)),
      state: sanitizeText(String(raw.state || 'active'), 'active', 24),
      bossHp: Math.round(safeNum(raw.bossHp, 0, 0, 1e7)),
      bossMaxHp: Math.round(safeNum(raw.bossMaxHp, 0, 0, 1e7)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (raw.elapsedSec !== undefined) out.elapsedSec = Number(safeNum(raw.elapsedSec, 0, 0, 86400).toFixed(2));
    if (raw.parSec !== undefined) out.parSec = Math.round(safeNum(raw.parSec, 180, 1, 3600));
    if (raw.waveProgressPct !== undefined) out.waveProgressPct = Math.round(safeNum(raw.waveProgressPct, 0, 0, 100));
    if (raw.speedBonusEligible !== undefined) out.speedBonusEligible = !!raw.speedBonusEligible;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'rift_boss_loot') {
    const runId = sanitizeText(String(raw.runId || raw.riftId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      riftId: runId,
      tier: Math.round(safeNum(raw.tier, 1, 1, 10)),
      bossName: sanitizeText(String(raw.bossName || '秘境魔将'), '秘境魔将', 24),
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      layer: ALLOWED_LAYERS.has(raw.layer) ? raw.layer : 'surface',
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  return null;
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
    this._lastStateAt = new Map(); // 每客户端 20Hz 状态节流
    this._pingWindows = new Map(); // 每客户端 Ping 滑动窗口限流
    this._actionWindows = new Map(); // 每客户端 Action 滑动窗口限流
    this._lastChatAt = new Map(); // 每客户端聊天气泡冷却
    this._roomActionTimestamps = []; // 全房 Action 滑动窗口限流
    this._metaLock = Promise.resolve(); // 串行化 roomMeta 读写，杜绝并发动作覆盖丢失

    // 启用 Cloudflare 原生 Hibernation 零计费文本心跳自动应答
    try {
      if (typeof this.ctx?.setWebSocketAutoResponse === 'function' && typeof WebSocketRequestResponsePair === 'function') {
        this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
      }
    } catch (_) {}
  }

  _consumeSlidingWindow(map, key, now, windowMs, limit) {
    if (!key) return false;
    let bucket = map.get(key);
    if (!bucket) {
      bucket = [];
      map.set(key, bucket);
    }
    const cutoff = now - windowMs;
    while (bucket.length > 0 && bucket[0] <= cutoff) {
      bucket.shift();
    }
    if (bucket.length >= limit) return false;
    bucket.push(now);
    return true;
  }

  _consumeRoomActionBudget(now) {
    const cutoff = now - ACTION_WINDOW_MS;
    const arr = this._roomActionTimestamps;
    while (arr.length > 0 && arr[0] <= cutoff) {
      arr.shift();
    }
    if (arr.length >= ACTION_MAX_ROOM_WINDOW) return false;
    arr.push(now);
    return true;
  }

  _clearClientRateLimits(playerId) {
    if (!playerId) return;
    this._lastStateAt.delete(playerId);
    this._pingWindows.delete(playerId);
    this._actionWindows.delete(playerId);
    this._lastChatAt.delete(playerId);
  }

  _clearAllRateLimits() {
    this._lastStateAt.clear();
    this._pingWindows.clear();
    this._actionWindows.clear();
    this._lastChatAt.clear();
    this._roomActionTimestamps = [];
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
      downed: !!att.downed,
      downedTimer: Number(safeNum(att.downedTimer, 0, 0, 60).toFixed(2)),
      comboCount: Math.max(0, Math.round(safeNum(att.comboCount, 0, 0, 9999))),
      gunnerVehicleId: att.gunnerVehicleId || null,
      gunnerOwnerId: att.gunnerOwnerId || null,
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
    if (stored && typeof stored === 'object') {
      if (!stored.worldMeta || typeof stored.worldMeta !== 'object') {
        stored.worldMeta = {};
      }
      if (!Array.isArray(stored.worldMeta.openedCrates)) stored.worldMeta.openedCrates = [];
      if (!Array.isArray(stored.worldMeta.tilePatches)) stored.worldMeta.tilePatches = [];
      if (!isPlainObject(stored.worldMeta.tilePatchesByLayer)) {
        stored.worldMeta.tilePatchesByLayer = { surface: [], cavern: [] };
        for (const rec of stored.worldMeta.tilePatches) {
          const lyr = resolveStrictTileMutateLayer(rec?.layer ?? rec?.payload?.layer, 'surface');
          if (lyr) stored.worldMeta.tilePatchesByLayer[lyr].push(rec);
        }
      } else {
        for (const lyr of ALLOWED_TILE_MUTATE_LAYERS) {
          if (!Array.isArray(stored.worldMeta.tilePatchesByLayer[lyr])) {
            stored.worldMeta.tilePatchesByLayer[lyr] = [];
          }
        }
      }
      if (!Array.isArray(stored.worldMeta.clearedRifts)) stored.worldMeta.clearedRifts = [];
      if (!isPlainObject(stored.worldMeta.riftRuns)) stored.worldMeta.riftRuns = {};
      if (!stored.worldMeta.worldId) {
        const rc = stored.roomCode || roomCode || 'ROOM';
        const ws = Number.isFinite(Number(stored.worldMeta.worldSeed)) ? Math.round(Number(stored.worldMeta.worldSeed)) : 2026;
        stored.worldMeta.worldId = `${rc}:${ws}`;
      }
      return stored;
    }
    return {
      roomCode,
      hostId: null,
      worldMeta: {
        worldSeed: 2026,
        worldId: `${roomCode || 'ROOM'}:2026`,
        humbleStart: true,
        day: 1,
        seasonIdx: 0,
        timeOfDay: 8,
        weather: 'clear',
        era: 0,
        sectName: '太初天工宗',
        spawnX: 44,
        spawnY: 44,
        openedCrates: [],
        tilePatches: [],
        tilePatchesByLayer: { surface: [], cavern: [] },
        clearedRifts: [],
        riftRuns: {},
      },
      createdAt: Date.now(),
    };
  }

  _upsertTilePatchIntoList(list, record, maxLen) {
    if (!Array.isArray(list) || !record || !record.key) return;
    // 若为完整 tile_mutate，仅移除同图层同坐标旧 mine 补丁，杜绝跨层覆盖并确保重连回放严格收敛
    if (record.kind === 'tile_mutate' && record.payload) {
      const staleMineKey = `mine:${record.payload.layer}:${record.payload.tx},${record.payload.ty}`;
      const mineIdx = list.findIndex((p) => p && p.key === staleMineKey);
      if (mineIdx >= 0) list.splice(mineIdx, 1);
    }
    const existingIdx = list.findIndex((p) => p && p.key === record.key);
    if (existingIdx >= 0) {
      list.splice(existingIdx, 1);
    }
    list.push(record);
    while (list.length > maxLen) {
      list.shift();
    }
  }

  _recordTilePatch(meta, record) {
    if (!meta?.worldMeta || !record || !record.key) return;
    const rawLayer = record.layer || record.payload?.layer || 'surface';
    const enriched = { ...record, layer: rawLayer };
    if (!isPlainObject(meta.worldMeta.tilePatchesByLayer)) {
      meta.worldMeta.tilePatchesByLayer = { surface: [], cavern: [] };
    }
    if (ALLOWED_TILE_MUTATE_LAYERS.has(rawLayer)) {
      if (!Array.isArray(meta.worldMeta.tilePatchesByLayer[rawLayer])) {
        meta.worldMeta.tilePatchesByLayer[rawLayer] = [];
      }
      this._upsertTilePatchIntoList(meta.worldMeta.tilePatchesByLayer[rawLayer], enriched, MAX_TILE_PATCHES_PER_LAYER);
    }
    // 维护全局按时间序合并的 tilePatches（同时保证 surface/cavern 独立容量互不驱逐！）
    const merged = [];
    for (const lyr of ALLOWED_TILE_MUTATE_LAYERS) {
      const bucket = meta.worldMeta.tilePatchesByLayer[lyr];
      if (Array.isArray(bucket)) merged.push(...bucket);
    }
    // 保留非 surface/cavern 的历史 build/mine 记录（如有）
    if (Array.isArray(meta.worldMeta.tilePatches)) {
      for (const oldRec of meta.worldMeta.tilePatches) {
        const oldLyr = oldRec?.layer || oldRec?.payload?.layer || 'surface';
        if (!ALLOWED_TILE_MUTATE_LAYERS.has(oldLyr)) {
          merged.push(oldRec);
        }
      }
    }
    if (!ALLOWED_TILE_MUTATE_LAYERS.has(rawLayer)) {
      this._upsertTilePatchIntoList(merged, enriched, MAX_TILE_PATCHES);
    }
    merged.sort((a, b) => (Number(a?.ts) || 0) - (Number(b?.ts) || 0));
    while (merged.length > MAX_TILE_PATCHES) merged.shift();
    meta.worldMeta.tilePatches = merged;
  }

  _ensureRiftRun(meta, runId, defaults = {}) {
    if (!isPlainObject(meta.worldMeta.riftRuns)) meta.worldMeta.riftRuns = {};
    const runs = meta.worldMeta.riftRuns;
    let run = Object.prototype.hasOwnProperty.call(runs, runId) ? runs[runId] : null;
    const now = Date.now();
    if (!run || !isPlainObject(run)) {
      // 优先淘汰最旧已结算秘境，确保存储体积严格有界
      const keys = Object.keys(runs);
      if (keys.length >= MAX_RIFT_RUNS) {
        keys.sort((a, b) => {
          const ra = runs[a] || {};
          const rb = runs[b] || {};
          if (!!ra.settled !== !!rb.settled) return ra.settled ? -1 : 1;
          return (ra.updatedAt || ra.createdAt || 0) - (rb.updatedAt || rb.createdAt || 0);
        });
        while (Object.keys(runs).length >= MAX_RIFT_RUNS && keys.length > 0) {
          delete runs[keys.shift()];
        }
      }
      run = {
        runId,
        hostId: defaults.hostId || '',
        hostName: defaults.hostName || '',
        tier: defaults.tier || 1,
        wave: defaults.wave ?? 1,
        maxWaves: defaults.maxWaves || 4,
        seed: defaults.seed ?? meta.worldMeta.worldSeed ?? 2026,
        state: defaults.state || 'active',
        remaining: defaults.remaining ?? 0,
        bossHp: defaults.bossHp ?? 0,
        bossMaxHp: defaults.bossMaxHp ?? 0,
        participants: [],
        settled: false,
        createdAt: now,
        updatedAt: now,
      };
      runs[runId] = run;
    } else {
      if (!Array.isArray(run.participants)) run.participants = [];
      run.updatedAt = now;
    }
    return run;
  }

  async _saveRoomMeta(meta) {
    try {
      await this.ctx.storage?.put('roomMeta', meta);
    } catch (_) {}
  }

  _withRoomMeta(roomCode, fn) {
    const run = this._metaLock.then(async () => {
      const meta = await this._getRoomMeta(roomCode);
      return fn(meta);
    });
    this._metaLock = run.catch(() => {});
    return run;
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

    const playerId = genPlayerId();
    const nickname = sanitizeText(url.searchParams.get('nick') || '', `仙友${sockets.length + 1}`, 16);
    const color = this._pickColor(sockets);
    const reqSeed = safeNum(url.searchParams.get('seed'), NaN, -2e9, 2e9);
    const reqSect = sanitizeText(url.searchParams.get('sect') || '', '', 24);
    const reqHumble = url.searchParams.get('humble');

    const { meta, spawnX, spawnY } = await this._withRoomMeta(roomCode, async (m) => {
      m.roomCode = roomCode;
      const isFirst = this.ctx.getWebSockets().length === 0 || !m.hostId;
      const sx = Math.round(safeNum(url.searchParams.get('sx'), m.worldMeta?.spawnX ?? 44, -50000, 50000));
      const sy = Math.round(safeNum(url.searchParams.get('sy'), m.worldMeta?.spawnY ?? 44, -50000, 50000));
      if (isFirst) {
        m.hostId = playerId;
        if (Number.isFinite(reqSeed)) m.worldMeta.worldSeed = Math.round(reqSeed);
        m.worldMeta.worldId = `${roomCode}:${m.worldMeta.worldSeed}`;
        if (reqHumble === '0' || reqHumble === 'false') m.worldMeta.humbleStart = false;
        else if (reqHumble === '1' || reqHumble === 'true') m.worldMeta.humbleStart = true;
        if (reqSect) m.worldMeta.sectName = reqSect;
        m.worldMeta.spawnX = sx;
        m.worldMeta.spawnY = sy;
        await this._saveRoomMeta(m);
      }
      return { meta: m, spawnX: sx, spawnY: sy };
    });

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
      downed: false,
      downedTimer: 0,
      comboCount: 0,
      gunnerVehicleId: null,
      gunnerOwnerId: null,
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
    // 以真实 UTF-8 编码字节数执行上限校验（tile_mutate 放宽至 32KB 支持 ≤64 格批量，其余消息仍严守 8KB）
    const utf8Bytes = getUtf8ByteLength(message);
    if (utf8Bytes > MAX_TILE_MUTATE_MESSAGE_BYTES) return;

    const att = this._getAttachment(ws);
    if (!att || !att.playerId) return;
    const now = Date.now();

    if (message === 'ping') {
      if (!this._consumeSlidingWindow(this._pingWindows, att.playerId, now, PING_WINDOW_MS, PING_MAX_PER_WINDOW)) {
        return;
      }
      this._safeSend(ws, 'pong');
      return;
    }

    let msg;
    try {
      msg = JSON.parse(message);
    } catch (_) {
      return;
    }
    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || hasDangerousKeys(msg)) return;

    const type = String(msg.type || '');
    const isTileMutateMsg = type === 'tile_mutate' || (type === 'action' && String(msg.kind || '') === 'tile_mutate');
    if (!isTileMutateMsg && utf8Bytes > MAX_MESSAGE_BYTES) return;

    // 1) 心跳延迟测量（每客户端 10 秒最多 6 次）
    if (type === 'ping') {
      if (!this._consumeSlidingWindow(this._pingWindows, att.playerId, now, PING_WINDOW_MS, PING_MAX_PER_WINDOW)) {
        return;
      }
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
      att.downed = !!msg.downed;
      att.downedTimer = att.downed ? Number(safeNum(msg.downedTimer, att.downedTimer || 25, 0, 60).toFixed(2)) : 0;
      att.comboCount = Math.max(0, Math.round(safeNum(msg.comboCount, 0, 0, 9999)));
      const reqGunnerVeh = (typeof msg.gunnerVehicleId === 'string' && msg.gunnerVehicleId.trim())
        ? sanitizeText(msg.gunnerVehicleId, '', 64) || null
        : null;
      const reqGunnerOwner = (typeof msg.gunnerOwnerId === 'string' && msg.gunnerOwnerId.trim())
        ? sanitizeText(msg.gunnerOwnerId, '', 64) || null
        : null;
      if (reqGunnerVeh) {
        let conflict = false;
        for (const sock of this.ctx.getWebSockets()) {
          if (sock === ws) continue;
          const other = this._getAttachment(sock);
          if (!other || !other.gunnerVehicleId) continue;
          const sameVeh = other.gunnerVehicleId === reqGunnerVeh;
          const sameDriver = !reqGunnerOwner || !other.gunnerOwnerId || other.gunnerOwnerId === reqGunnerOwner;
          if (sameVeh && sameDriver) {
            conflict = true;
            break;
          }
        }
        att.gunnerVehicleId = conflict ? null : reqGunnerVeh;
        att.gunnerOwnerId = conflict ? null : reqGunnerOwner;
      } else {
        att.gunnerVehicleId = null;
        att.gunnerOwnerId = null;
      }
      if (msg.nickname) att.nickname = sanitizeText(String(msg.nickname), att.nickname, 16);
      if (msg.vehicle && typeof msg.vehicle === 'object' && !Array.isArray(msg.vehicle) && !hasDangerousKeys(msg.vehicle)) {
        att.vehicle = {
          id: sanitizeText(String(msg.vehicle.id || ''), '', 64),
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
        downed: att.downed,
        downedTimer: att.downedTimer,
        comboCount: att.comboCount,
        gunnerVehicleId: att.gunnerVehicleId,
        gunnerOwnerId: att.gunnerOwnerId,
        ts: now,
      }, ws);
      return;
    }

    // 3) 实时动作 / 战斗 / 建造 / 采集 / 补给箱 / 战利品 / 聊天气泡 / 世界同步广播
    const actionKind = type === 'action' ? String(msg.kind || '') : type;
    if (ALLOWED_ACTION_KINDS.has(actionKind)) {
      // 每客户端 + 全房双层滑动窗口动作预算校验
      if (!this._consumeSlidingWindow(this._actionWindows, att.playerId, now, ACTION_WINDOW_MS, ACTION_MAX_PER_CLIENT_WINDOW)) {
        return;
      }
      if (!this._consumeRoomActionBudget(now)) {
        return;
      }
      if (actionKind === 'chat_bubble') {
        const lastChat = this._lastChatAt.get(att.playerId) || 0;
        if (now - lastChat < CHAT_MIN_INTERVAL_MS) return;
        this._lastChatAt.set(att.playerId, now);
      }

      const payload = sanitizeActionPayload(actionKind, type === 'action' ? msg.payload : msg);
      if (!payload) return;

      // 仅允许房主更新权威世界元数据（world_sync），保留服务端持久化的 openedCrates / tilePatches / clearedRifts / riftRuns
      if (actionKind === 'world_sync') {
        const allowed = await this._withRoomMeta(att.roomCode, async (meta) => {
          if (meta.hostId !== att.playerId) return false;
          const preservedCrates = Array.isArray(meta.worldMeta.openedCrates) ? meta.worldMeta.openedCrates : [];
          const preservedPatches = Array.isArray(meta.worldMeta.tilePatches) ? meta.worldMeta.tilePatches : [];
          const preservedPatchesByLayer = isPlainObject(meta.worldMeta.tilePatchesByLayer)
            ? meta.worldMeta.tilePatchesByLayer
            : { surface: [], cavern: [] };
          const preservedRifts = Array.isArray(meta.worldMeta.clearedRifts) ? meta.worldMeta.clearedRifts : [];
          const preservedRiftRuns = isPlainObject(meta.worldMeta.riftRuns) ? meta.worldMeta.riftRuns : {};
          const nextWorldId = payload.worldId || `${att.roomCode}:${payload.worldSeed}`;
          meta.worldMeta = {
            ...meta.worldMeta,
            ...payload,
            worldId: nextWorldId,
            openedCrates: preservedCrates,
            tilePatches: preservedPatches,
            tilePatchesByLayer: preservedPatchesByLayer,
            clearedRifts: preservedRifts,
            riftRuns: preservedRiftRuns,
          };
          payload.worldId = nextWorldId;
          await this._saveRoomMeta(meta);
          return true;
        });
        if (!allowed) return;
      }

      // 权威单次结算补给箱开启（支持 crate_open 与 legacy loot[kind=starter_crate]）
      if (actionKind === 'crate_open' || (actionKind === 'loot' && (payload.kind === 'starter_crate' || payload.crateId))) {
        const accepted = await this._withRoomMeta(att.roomCode, async (meta) => {
          const opened = Array.isArray(meta.worldMeta.openedCrates) ? meta.worldMeta.openedCrates : [];
          const keys = [];
          if (payload.crateId) keys.push(`id:${payload.crateId}`);
          if ((actionKind === 'crate_open' && payload.hasCoords) || (Number.isFinite(payload.tx) && Number.isFinite(payload.ty))) {
            keys.push(`xy:${payload.tx},${payload.ty}`);
          }
          if (keys.length > 0 && keys.some((k) => opened.includes(k))) {
            // 已被同房队友开启，阻止二次结算广播
            return false;
          }
          for (const k of keys) {
            if (!opened.includes(k)) {
              opened.push(k);
              if (opened.length > MAX_OPENED_CRATES) opened.shift();
            }
          }
          meta.worldMeta.openedCrates = opened;
          await this._saveRoomMeta(meta);
          return true;
        });
        if (!accepted) return;
      }

      // 持久化房间建造 / 采集 / 地形权威变更补丁（按 layer 独立缓存防跨层覆盖与互相驱逐，供重连回放收敛）
      if (actionKind === 'build' || actionKind === 'mine') {
        await this._withRoomMeta(att.roomCode, async (meta) => {
          const patchKey = `${actionKind}:${payload.layer}:${payload.tx},${payload.ty}`;
          this._recordTilePatch(meta, { key: patchKey, kind: actionKind, layer: payload.layer, payload, ts: now });
          await this._saveRoomMeta(meta);
        });
      } else if (actionKind === 'tile_mutate') {
        await this._withRoomMeta(att.roomCode, async (meta) => {
          const entries = Array.isArray(payload.tiles) ? payload.tiles : [payload];
          for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            const patchKey = `tile_mutate:${entry.layer}:${entry.tx},${entry.ty}`;
            this._recordTilePatch(meta, {
              key: patchKey,
              kind: 'tile_mutate',
              layer: entry.layer,
              payload: entry,
              ts: now + i * 0.001,
            });
          }
          await this._saveRoomMeta(meta);
        });
      }

      // v3.2.3 联机倒地与救援权威回执同步（Audit #26）
      if (actionKind === 'player_downed') {
        att.downed = payload.downed;
        att.downedTimer = payload.downed ? payload.downedTimer : 0;
        if (att.downed) att.anim = 'downed';
        this._setAttachment(ws, att);
      } else if (actionKind === 'revive_complete') {
        if (!payload.rescuerName) payload.rescuerName = att.nickname;
      } else if (actionKind === 'revive_ack') {
        payload.revivedPlayerId = att.playerId;
        if (!payload.revivedName) payload.revivedName = att.nickname;
        if (payload.accepted) {
          att.downed = false;
          att.downedTimer = 0;
          if (att.anim === 'downed') att.anim = 'idle';
          this._setAttachment(ws, att);
        }
      } else if (actionKind === 'vehicle_gunner_join') {
        // v3.2.3 Audit #27：严控副驾炮位冲突并要求房主/驾驶者权威回执 gunner_seat_ack
        const sockets = this.ctx.getWebSockets();
        let driverOnline = !payload.driverPlayerId;
        for (const sock of sockets) {
          if (sock === ws) continue;
          const other = this._getAttachment(sock);
          if (!other) continue;
          if (payload.driverPlayerId && other.playerId === payload.driverPlayerId) {
            driverOnline = true;
          }
          if (!other.gunnerVehicleId) continue;
          const sameVeh = other.gunnerVehicleId === payload.vehicleId;
          const sameDriver = !payload.driverPlayerId || !other.gunnerOwnerId || other.gunnerOwnerId === payload.driverPlayerId;
          if (sameVeh && sameDriver) {
            this._safeSend(ws, {
              type: 'action',
              kind: 'gunner_seat_ack',
              playerId: payload.driverPlayerId || other.gunnerOwnerId || 'server',
              nickname: '系统',
              color: '#fde047',
              payload: {
                vehicleId: payload.vehicleId,
                driverPlayerId: payload.driverPlayerId || other.gunnerOwnerId || '',
                gunnerPlayerId: att.playerId,
                gunnerPeerId: att.playerId,
                gunnerName: payload.gunnerName || att.nickname,
                accepted: false,
                ok: false,
                reason: 'seat_occupied',
                occupiedBy: other.playerId,
                layer: payload.layer,
              },
              ts: now,
            });
            return;
          }
        }
        if (!driverOnline) {
          this._safeSend(ws, {
            type: 'action',
            kind: 'gunner_seat_ack',
            playerId: payload.driverPlayerId,
            nickname: '系统',
            color: '#fde047',
            payload: {
              vehicleId: payload.vehicleId,
              driverPlayerId: payload.driverPlayerId,
              gunnerPlayerId: att.playerId,
              gunnerPeerId: att.playerId,
              gunnerName: payload.gunnerName || att.nickname,
              accepted: false,
              ok: false,
              reason: 'driver_offline',
              layer: payload.layer,
            },
            ts: now,
          });
          return;
        }
        if (!payload.gunnerName) payload.gunnerName = att.nickname;
      } else if (actionKind === 'gunner_seat_ack') {
        const driverId = payload.driverPlayerId || att.playerId;
        if (driverId !== att.playerId && !att.isHost) return;
        payload.driverPlayerId = driverId;
        const sockets = this.ctx.getWebSockets();
        let targetSock = null;
        let targetAtt = null;
        for (const sock of sockets) {
          const other = this._getAttachment(sock);
          if (!other) continue;
          if (other.playerId === payload.gunnerPlayerId) {
            targetSock = sock;
            targetAtt = other;
          } else if (
            payload.accepted &&
            other.gunnerVehicleId === payload.vehicleId &&
            (!other.gunnerOwnerId || other.gunnerOwnerId === driverId)
          ) {
            other.gunnerVehicleId = null;
            other.gunnerOwnerId = null;
            this._setAttachment(sock, other);
          }
        }
        if (targetSock && targetAtt) {
          if (payload.accepted) {
            targetAtt.gunnerVehicleId = payload.vehicleId;
            targetAtt.gunnerOwnerId = driverId;
            if (!payload.gunnerName) payload.gunnerName = targetAtt.nickname;
          } else if (
            targetAtt.gunnerVehicleId === payload.vehicleId &&
            (!targetAtt.gunnerOwnerId || targetAtt.gunnerOwnerId === driverId)
          ) {
            targetAtt.gunnerVehicleId = null;
            targetAtt.gunnerOwnerId = null;
          }
          this._setAttachment(targetSock, targetAtt);
        }
      } else if (actionKind === 'vehicle_gunner_leave') {
        if (!payload.vehicleId && att.gunnerVehicleId) payload.vehicleId = att.gunnerVehicleId;
        if (!payload.driverPlayerId && att.gunnerOwnerId) payload.driverPlayerId = att.gunnerOwnerId;
        att.gunnerVehicleId = null;
        att.gunnerOwnerId = null;
        this._setAttachment(ws, att);
      } else if (actionKind === 'rift_invite') {
        if (!payload.hostName) payload.hostName = att.nickname;
        const inviteSnap = await this._withRoomMeta(att.roomCode, async (meta) => {
          const existed = isPlainObject(meta.worldMeta.riftRuns)
            && Object.prototype.hasOwnProperty.call(meta.worldMeta.riftRuns, payload.runId);
          const run = this._ensureRiftRun(meta, payload.runId, {
            hostId: att.playerId,
            hostName: payload.hostName,
            tier: payload.tier,
            wave: payload.wave,
            maxWaves: payload.maxWaves,
            seed: payload.seed,
          });
          if (!run.settled) {
            run.hostId = run.hostId || att.playerId;
            run.hostName = payload.hostName || run.hostName || att.nickname;
            run.tier = payload.tier;
            run.wave = existed ? Math.max(Number(run.wave) || 1, payload.wave) : payload.wave;
            run.maxWaves = payload.maxWaves;
            run.seed = payload.seed;
            if (!run.participants.includes(att.playerId)) {
              run.participants.push(att.playerId);
            }
          }
          await this._saveRoomMeta(meta);
          return { wave: run.wave, participants: [...run.participants] };
        });
        payload.wave = inviteSnap.wave;
        payload.participants = inviteSnap.participants;
      } else if (actionKind === 'rift_join') {
        // v3.3.0 #23：后加入客机对齐房间权威 riftRuns[runId].wave，并立即定向回传权威最新波次给加入者！
        const joinRes = await this._withRoomMeta(att.roomCode, async (meta) => {
          const cleared = Array.isArray(meta.worldMeta.clearedRifts) ? meta.worldMeta.clearedRifts : [];
          if (cleared.includes(payload.runId)) return { ok: false };
          const existing = isPlainObject(meta.worldMeta.riftRuns) && Object.prototype.hasOwnProperty.call(meta.worldMeta.riftRuns, payload.runId)
            ? meta.worldMeta.riftRuns[payload.runId]
            : null;
          if (existing?.settled) return { ok: false };
          const run = this._ensureRiftRun(meta, payload.runId, {
            hostId: existing?.hostId || meta.hostId || att.playerId,
            hostName: existing?.hostName || '',
            tier: existing?.tier ?? payload.tier ?? 1,
            wave: existing?.wave ?? payload.wave ?? 1,
            maxWaves: existing?.maxWaves ?? 4,
            seed: existing?.seed ?? payload.seed ?? meta.worldMeta.worldSeed ?? 2026,
          });
          if (!run.participants.includes(att.playerId)) {
            run.participants.push(att.playerId);
          }
          await this._saveRoomMeta(meta);
          return {
            ok: true,
            hostId: run.hostId || meta.hostId || 'server',
            hostName: run.hostName || '',
            tier: run.tier,
            wave: run.wave,
            maxWaves: run.maxWaves || 4,
            seed: run.seed,
            state: run.state || 'active',
            remaining: run.remaining ?? 0,
            bossHp: run.bossHp ?? 0,
            bossMaxHp: run.bossMaxHp ?? 0,
            elapsedSec: run.elapsedSec,
            parSec: run.parSec,
            waveProgressPct: run.waveProgressPct,
            speedBonusEligible: run.speedBonusEligible,
            worldSeed: meta.worldMeta.worldSeed,
            worldId: meta.worldMeta.worldId,
            participants: [...run.participants],
          };
        });
        if (!joinRes.ok) return;
        payload.tier = joinRes.tier;
        payload.wave = joinRes.wave;
        payload.maxWaves = joinRes.maxWaves;
        payload.seed = joinRes.seed;
        payload.state = joinRes.state;
        payload.remaining = joinRes.remaining;
        payload.playerName = att.nickname;
        payload.participants = joinRes.participants;
        if (payload.worldSeed === undefined && Number.isFinite(joinRes.worldSeed)) payload.worldSeed = joinRes.worldSeed;
        if (!payload.worldId && joinRes.worldId) payload.worldId = joinRes.worldId;

        // 立即向刚加入的客机 ws 单播权威波次同步包与入场确认（彻底消除后加入客机停留在旧 wave=1 的分歧！）
        const authSyncPayload = {
          runId: payload.runId,
          riftId: payload.runId,
          tier: joinRes.tier,
          wave: joinRes.wave,
          maxWaves: joinRes.maxWaves,
          seed: joinRes.seed,
          remaining: joinRes.remaining,
          state: joinRes.state,
          bossHp: joinRes.bossHp,
          bossMaxHp: joinRes.bossMaxHp,
          participants: joinRes.participants,
          authoritative: true,
          layer: payload.layer || 'rift',
          ...(joinRes.elapsedSec !== undefined ? { elapsedSec: joinRes.elapsedSec } : {}),
          ...(joinRes.parSec !== undefined ? { parSec: joinRes.parSec } : {}),
          ...(joinRes.waveProgressPct !== undefined ? { waveProgressPct: joinRes.waveProgressPct } : {}),
          ...(joinRes.speedBonusEligible !== undefined ? { speedBonusEligible: joinRes.speedBonusEligible } : {}),
          ...(Number.isFinite(joinRes.worldSeed) ? { worldSeed: joinRes.worldSeed } : {}),
          ...(joinRes.worldId ? { worldId: joinRes.worldId } : {}),
        };
        this._safeSend(ws, {
          type: 'action',
          kind: 'rift_join',
          playerId: att.playerId,
          nickname: att.nickname,
          color: att.color,
          payload: { ...payload, authoritative: true },
          ts: now,
        });
        this._safeSend(ws, {
          type: 'action',
          kind: 'rift_wave_sync',
          playerId: joinRes.hostId,
          nickname: joinRes.hostName || '秘境房主',
          color: '#38f9d7',
          payload: authSyncPayload,
          ts: now,
        });
      } else if (actionKind === 'rift_leave') {
        const participants = await this._withRoomMeta(att.roomCode, async (meta) => {
          const run = isPlainObject(meta.worldMeta.riftRuns) ? meta.worldMeta.riftRuns[payload.runId] : null;
          if (!run || run.settled || !Array.isArray(run.participants)) return null;
          const idx = run.participants.indexOf(att.playerId);
          if (idx >= 0) {
            run.participants.splice(idx, 1);
            run.updatedAt = now;
            await this._saveRoomMeta(meta);
          }
          return [...run.participants];
        });
        if (participants !== null) payload.participants = participants;
      } else if (actionKind === 'rift_wave_sync') {
        const syncSnap = await this._withRoomMeta(att.roomCode, async (meta) => {
          const run = this._ensureRiftRun(meta, payload.runId, {
            hostId: att.playerId,
            hostName: att.nickname,
            tier: payload.tier,
            wave: payload.wave,
            maxWaves: payload.maxWaves,
          });
          if (!run.settled) {
            const isRunAuthority = !run.hostId || run.hostId === att.playerId || att.isHost;
            if (isRunAuthority || payload.wave >= (Number(run.wave) || 0)) {
              run.wave = payload.wave;
              run.tier = payload.tier;
              run.maxWaves = payload.maxWaves;
              run.state = payload.state;
              run.remaining = payload.remaining;
              run.bossHp = payload.bossHp;
              run.bossMaxHp = payload.bossMaxHp;
              if (payload.elapsedSec !== undefined) run.elapsedSec = payload.elapsedSec;
              if (payload.parSec !== undefined) run.parSec = payload.parSec;
              if (payload.waveProgressPct !== undefined) run.waveProgressPct = payload.waveProgressPct;
              if (payload.speedBonusEligible !== undefined) run.speedBonusEligible = payload.speedBonusEligible;
            }
            if (!run.participants.includes(att.playerId)) {
              run.participants.push(att.playerId);
            }
            await this._saveRoomMeta(meta);
          }
          return { wave: run.wave, seed: run.seed, participants: [...run.participants] };
        });
        payload.wave = syncSnap.wave;
        if (payload.seed === undefined && Number.isFinite(syncSnap.seed)) payload.seed = syncSnap.seed;
        payload.participants = syncSnap.participants;
      } else if (actionKind === 'rift_boss_loot') {
        // v3.2.3 Audit #24：权威按 runId 校验 participants，仅向实际参战成员结算严格一次奖励（同房旁观者绝不领奖！）
        const settleRes = await this._withRoomMeta(att.roomCode, async (meta) => {
          const cleared = Array.isArray(meta.worldMeta.clearedRifts) ? meta.worldMeta.clearedRifts : [];
          if (cleared.includes(payload.runId)) return { accepted: false, participants: [] };
          const runs = isPlainObject(meta.worldMeta.riftRuns) ? meta.worldMeta.riftRuns : {};
          const existing = Object.prototype.hasOwnProperty.call(runs, payload.runId) ? runs[payload.runId] : null;
          let participants;
          if (existing && isPlainObject(existing)) {
            if (existing.settled) return { accepted: false, participants: [] };
            const list = Array.isArray(existing.participants) ? existing.participants : [];
            if (!list.includes(att.playerId)) {
              // 非该场秘境参战成员严禁触发或冒领 Boss 结算
              return { accepted: false, participants: [] };
            }
            participants = Array.from(new Set(list));
            existing.settled = true;
            existing.settledAt = now;
            existing.settledBy = att.playerId;
            existing.updatedAt = now;
          } else {
            // 未注册邀请/参战记录的孤立结算，仅承认发起者本人，严禁向同房旁观者广播奖励
            const soloRun = this._ensureRiftRun(meta, payload.runId, {
              hostId: att.playerId,
              tier: payload.tier,
              state: 'victory',
            });
            soloRun.participants = [att.playerId];
            soloRun.settled = true;
            soloRun.settledAt = now;
            soloRun.settledBy = att.playerId;
            participants = [att.playerId];
          }
          cleared.push(payload.runId);
          if (cleared.length > MAX_CLEARED_RIFTS) cleared.shift();
          meta.worldMeta.clearedRifts = cleared;
          await this._saveRoomMeta(meta);
          return { accepted: true, participants };
        });
        if (!settleRes.accepted) return;
        payload.participants = settleRes.participants;
        const participantSet = new Set(settleRes.participants);
        const lootMsg = {
          type: 'action',
          kind: 'rift_boss_loot',
          playerId: att.playerId,
          nickname: att.nickname,
          color: att.color,
          payload,
          ts: now,
        };
        for (const sock of this.ctx.getWebSockets()) {
          if (sock === ws) continue;
          const peerAtt = this._getAttachment(sock);
          if (peerAtt && participantSet.has(peerAtt.playerId)) {
            this._safeSend(sock, lootMsg);
          }
        }
        return;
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
      this._clearClientRateLimits(att.playerId);
    }
    const roomCode = att?.roomCode || 'ROOM';
    const election = await this._withRoomMeta(roomCode, async (meta) => this._electHostIfNeeded(meta, ws));

    if (att?.playerId) {
      if (att.gunnerVehicleId) {
        this._broadcast({
          type: 'action',
          kind: 'vehicle_gunner_leave',
          playerId: att.playerId,
          nickname: att.nickname,
          color: att.color,
          payload: {
            vehicleId: att.gunnerVehicleId,
            driverPlayerId: att.gunnerOwnerId || '',
            layer: att.layer || 'surface',
          },
          ts: Date.now(),
        }, ws);
      }
      // v3.2.3 Audit #27：若断线者是载具驾驶者，自动清退该车副驾炮手，杜绝残留幽灵炮位
      for (const sock of this.ctx.getWebSockets()) {
        if (sock === ws) continue;
        const other = this._getAttachment(sock);
        if (other && other.gunnerOwnerId === att.playerId && other.gunnerVehicleId) {
          const staleVehId = other.gunnerVehicleId;
          other.gunnerVehicleId = null;
          other.gunnerOwnerId = null;
          this._setAttachment(sock, other);
          this._safeSend(sock, {
            type: 'action',
            kind: 'gunner_seat_ack',
            playerId: att.playerId,
            nickname: att.nickname,
            color: att.color,
            payload: {
              vehicleId: staleVehId,
              driverPlayerId: att.playerId,
              gunnerPlayerId: other.playerId,
              gunnerPeerId: other.playerId,
              gunnerName: other.nickname,
              accepted: false,
              ok: false,
              reason: 'driver_disconnected',
              layer: other.layer || 'surface',
            },
            ts: Date.now(),
          });
          this._broadcast({
            type: 'action',
            kind: 'vehicle_gunner_leave',
            playerId: other.playerId,
            nickname: other.nickname,
            color: other.color,
            payload: {
              vehicleId: staleVehId,
              driverPlayerId: att.playerId,
              layer: other.layer || 'surface',
            },
            ts: Date.now(),
          }, ws);
        }
      }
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
    // 房间无人超过 60 秒时彻底清理持久化存储与限流表，实现零残留房间销毁
    const sockets = this.ctx.getWebSockets();
    if (!sockets || sockets.length === 0) {
      this._clearAllRateLimits();
      try {
        await this.ctx.storage?.deleteAll?.();
      } catch (_) {}
    }
  }
}
