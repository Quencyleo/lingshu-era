// ============================================================================
//  《灵枢纪元》v3.5.0 — Cloudflare Workers + Durable Objects 实时联机房间服
//  架构：Durable Object `CoopRoom` + WebSocket Hibernation API（免费额度友好）
//  路由：
//    - GET /health, /coop/health, /api/coop/health → JSON 200 健康检查（含 CORS）
//    - GET /room/:code, /ws/:code                  → WebSocket 升级进入联机房间（最多 8 人）
//    - GET /room/:code/info, /ws/:code/info        → JSON 200 房间当前人数与房主信息（含 CORS）
//  能力（Protocol v3.5.0）：
//    - 原子入房与唯一房主选举（杜绝并发双房主脑裂）+ 内存缓存 roomMeta + 断线自动移交
//    - 分角色 UTF-8 字节上限（客机 <=32KB / 房主 <=128KB）+ 深度 16 / 25000 节点安全扫描
//    - 分桶滑动窗口限流（STATE / CLIENT_ACTION / HOST_SYNC / HOST_RPC_ACK / HOST_SNAPSHOT）
//    - 20Hz 状态同步含紧凑外观 `ap`、四向 `facingDir` 及战斗动作序列 `strikeSeq`/`hurtSeq`
//    - 房主权威 `host_snapshot` + 单调 `patchSeq` + 4096 格扩展地块补丁历史
//    - 服务端仲裁 `coop_rpc_req` / `coop_rpc_ack`、`coop_state_sync`、`enemy_sync`、`raid_announce`
//    - 原子单胜者掉落拾取 `coop_drop_spawn` / `coop_drop_claim` -> `coop_drop_claim_ack`
//    - 6 层古秘境 `realm_*` 与 360 度深空会战 `space_*` 参与者隔离防重结算
// ============================================================================

const SERVICE_VERSION = '3.5.0';
const MAX_PLAYERS = 8;
const MAX_MESSAGE_BYTES = 8192;
const MAX_TILE_MUTATE_MESSAGE_BYTES = 32768;
const MAX_HOST_SYNC_BYTES = 65536;
const MAX_SNAPSHOT_BYTES = 131072;
const MAX_JSON_DEPTH = 16;
const MAX_JSON_NODES = 25000;

const STATE_MIN_INTERVAL_MS = 35;
const PING_WINDOW_MS = 10_000;
const PING_MAX_PER_WINDOW = 6;
const ACTION_WINDOW_MS = 2_000;
const ACTION_MAX_PER_CLIENT_WINDOW = 35;
const ACTION_MAX_ROOM_WINDOW = 220;
const HOST_SYNC_WINDOW_MS = 2_000;
const HOST_SYNC_MAX = 40;
const HOST_RPC_ACK_WINDOW_MS = 2_000;
const HOST_RPC_ACK_MAX = 120;
const HOST_SNAPSHOT_WINDOW_MS = 10_000;
const HOST_SNAPSHOT_MAX = 4;
const CHAT_MIN_INTERVAL_MS = 400;

const MAX_OPENED_CRATES = 64;
const MAX_CLEARED_RIFTS = 64;
const MAX_RIFT_RUNS = 32;
const MAX_CLEARED_REALMS = 64;
const MAX_REALM_RUNS = 32;
const MAX_CLEARED_SPACE_BATTLES = 64;
const MAX_SPACE_BATTLES = 32;
const MAX_ACTIVE_DROPS = 64;
const MAX_CLAIMED_DROPS = 512;
const MAX_TILE_PATCHES = 4096;
const MAX_TILE_PATCHES_PER_LAYER = 2048;
const MAX_TILE_MUTATE_BATCH = 64;
const MAX_SYNC_CHANNELS = 32;
const EMPTY_ROOM_CLEANUP_MS = 60_000;

const TEXT_ENCODER = new TextEncoder();

const ROOM_CODE_RE = /^[A-Z0-9]{3,12}$/;
const CMD_ID_RE = /^[a-zA-Z0-9_.:-]{1,64}$/;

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
  // 倒地救援 + 副驾炮手 + 上古肉鸽秘境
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
  // Protocol v3.5 权威快照 / RPC / 状态通道 / 动态敌怪 / 袭击广播 / 原子掉落
  'host_snapshot',
  'coop_rpc_req',
  'coop_rpc_ack',
  'coop_state_sync',
  'enemy_sync',
  'raid_announce',
  'coop_drop_spawn',
  'coop_drop_claim',
  // Protocol v3.5 6 层联机古秘境 + 360 度深空会战
  'realm_invite',
  'realm_join',
  'realm_leave',
  'realm_sync',
  'realm_puzzle',
  'realm_loot',
  'space_invite',
  'space_join',
  'space_leave',
  'space_sync',
  'space_fire',
  'space_victory',
]);

const HOST_ONLY_ACTION_KINDS = new Set([
  'world_sync',
  'coop_drop_spawn',
  'host_snapshot',
  'coop_rpc_ack',
  'coop_state_sync',
  'enemy_sync',
  'raid_announce',
]);

const HOST_SYNC_BUCKET_KINDS = new Set([
  'enemy_sync',
  'coop_state_sync',
  'raid_announce',
]);

const HOST_LARGE_SYNC_KINDS = new Set([
  'enemy_sync',
  'coop_state_sync',
  'realm_sync',
  'space_sync',
]);

const LAYER_ALIASES = Object.freeze({
  secret_realm: 'realm',
  space_battle: 'space',
});

const ALLOWED_LAYERS = new Set(['surface', 'cavern', 'cavern_z2', 'cavern_z3', 'siege', 'realm', 'space', 'rift']);
const ALLOWED_COMBAT_LAYERS = new Set(['surface', 'cavern', 'cavern_z2', 'cavern_z3', 'siege', 'realm', 'space', 'rift']);
const ALLOWED_TILE_MUTATE_LAYERS = new Set(['surface', 'cavern', 'cavern_z2', 'cavern_z3']);
const ALLOWED_ANIMS = new Set(['idle', 'walk', 'attack', 'dash', 'drive', 'sneak', 'cast', 'downed']);
const ALLOWED_FACING_DIRS = new Set(['south', 'east', 'north', 'west']);
const ALLOWED_SPACE_ROLES = new Set(['flagship', 'wingman', 'flagship_gunner']);
const VALID_FARM_GRADES = new Set(['normal', 'silver', 'gold']);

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

const TILE_MUTATE_BOOL_FIELDS = [
  'overhead', 'overheadMountain', 'isMountainPass', 'subterraneanSpring', 'artificialRock',
  'terraformed', 'isBridge', 'isCourtyard', 'tilled', 'watered', 'spiritInfused', 'draining',
];

const DANGEROUS_KEYS = new Set([
  '__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON', 'hasOwnProperty',
]);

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

function normalizeLayer(raw, fallback = 'surface', allowedSet = ALLOWED_LAYERS) {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  const mapped = Object.prototype.hasOwnProperty.call(LAYER_ALIASES, trimmed)
    ? LAYER_ALIASES[trimmed]
    : trimmed;
  return allowedSet.has(mapped) ? mapped : fallback;
}

function getUtf8ByteLength(str) {
  if (typeof str !== 'string') return Infinity;
  return TEXT_ENCODER.encode(str).byteLength;
}

function hasDangerousKeys(obj, depth = 0, state = { nodes: 0 }) {
  if (!obj || typeof obj !== 'object') return false;
  if (depth > MAX_JSON_DEPTH) return true;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      state.nodes += 1;
      if (state.nodes > MAX_JSON_NODES) return true;
      const v = obj[i];
      if (v && typeof v === 'object' && hasDangerousKeys(v, depth + 1, state)) return true;
    }
    return false;
  }
  const keys = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (DANGEROUS_KEYS.has(k)) return true;
    state.nodes += 1;
    if (state.nodes > MAX_JSON_NODES) return true;
    const v = obj[k];
    if (v && typeof v === 'object' && hasDangerousKeys(v, depth + 1, state)) return true;
  }
  return false;
}

function genPlayerId() {
  const rnd = Math.floor(Math.random() * 0xffffff).toString(36).padStart(4, '0');
  const t = (Date.now() & 0xfffff).toString(36);
  return `p_${t}_${rnd}`;
}

function genDropId() {
  const rnd = Math.floor(Math.random() * 0xffffff).toString(36).padStart(4, '0');
  const t = (Date.now() & 0xfffffff).toString(36);
  return `drop_${t}_${rnd}`;
}

function optFiniteInt(raw, lo = -50000, hi = 50000) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.round(clamp(n, lo, hi)) : null;
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function sanitizeAppearance(raw) {
  if (!isPlainObject(raw) || hasDangerousKeys(raw)) return null;
  const rawSeed = raw.s !== undefined ? raw.s : raw.seed;
  const seedNum = Number(rawSeed);
  const s = Number.isFinite(seedNum) ? (Math.floor(clamp(seedNum, 0, 0xFFFFFFFF)) >>> 0) : 2026;
  const gRaw = String(raw.g !== undefined ? raw.g : (raw.gender || '')).trim().toUpperCase();
  const g = (gRaw === 'F' || gRaw === 'FEMALE') ? 'F' : 'M';
  const idx = (compactKey, fullKey, def = 0) => {
    const v = raw[compactKey] !== undefined ? raw[compactKey] : raw[fullKey];
    return Math.round(safeNum(v, def, 0, 64));
  };
  return {
    s,
    g,
    l: idx('l', 'lineageIdx', 0),
    b: idx('b', 'bodyIdx', 1),
    f: idx('f', 'faceIdx', 0),
    sk: idx('sk', 'skinIdx', 1),
    h: idx('h', 'hairIdx', 0),
    hc: idx('hc', 'hairColIdx', 0),
    br: idx('br', 'browIdx', 0),
    e: idx('e', 'eyeIdx', 0),
    ec: idx('ec', 'eyeColIdx', 0),
    ft: idx('ft', 'featIdx', 0),
    o: idx('o', 'outfitIdx', 0),
  };
}

function sanitizeBuildingPartOf(raw) {
  if (raw === null) return { ok: true, value: null };
  if (!isPlainObject(raw) || hasDangerousKeys(raw)) return { ok: false, value: null };
  const ox = optFiniteInt(raw.ox, -50000, 50000);
  const oy = optFiniteInt(raw.oy, -50000, 50000);
  const id = sanitizeText(String(raw.id || ''), '', 80);
  if (ox === null || oy === null || !id) return { ok: false, value: null };
  return { ok: true, value: { ox, oy, id } };
}

function sanitizeArtisanJob(raw) {
  if (raw === null) return { ok: true, value: null };
  if (!isPlainObject(raw) || hasDangerousKeys(raw)) return { ok: false, value: null };
  const out = {};
  if (raw.inputId !== undefined) {
    out.inputId = raw.inputId === null ? null : sanitizeText(String(raw.inputId || ''), '', 48);
  }
  if (raw.outputId !== undefined) {
    out.outputId = raw.outputId === null ? null : sanitizeText(String(raw.outputId || ''), '', 48);
  }
  if (raw.outputCount !== undefined) {
    out.outputCount = Math.round(safeNum(raw.outputCount, 1, 1, 1000));
  }
  if (raw.progress !== undefined) {
    out.progress = Number(safeNum(raw.progress, 0, 0, 1e6).toFixed(2));
  }
  if (raw.duration !== undefined) {
    out.duration = Number(safeNum(raw.duration, 1, 0.1, 1e6).toFixed(2));
  }
  if (raw.ready !== undefined) {
    out.ready = !!raw.ready;
  }
  if (raw.quality !== undefined) {
    const q = sanitizeText(String(raw.quality || 'normal'), 'normal', 16);
    out.quality = VALID_FARM_GRADES.has(q) ? q : 'normal';
  }
  if (raw.inputSource !== undefined) {
    out.inputSource = sanitizeText(String(raw.inputSource || ''), '', 24);
  }
  return { ok: true, value: out };
}

function sanitizeLinkedTargets(raw) {
  if (!Array.isArray(raw) || raw.length > 32) return { ok: false, value: null };
  const out = [];
  for (const item of raw) {
    if (!isPlainObject(item) || hasDangerousKeys(item)) return { ok: false, value: null };
    const tx = optFiniteInt(item.tx, -50000, 50000);
    const ty = optFiniteInt(item.ty, -50000, 50000);
    if (tx === null || ty === null) return { ok: false, value: null };
    const entry = { tx, ty };
    if (item.layer !== undefined) {
      entry.layer = sanitizeText(String(item.layer || 'surface'), 'surface', 24);
    }
    out.push(entry);
  }
  return { ok: true, value: out };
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

  // Extended multi-tile building & farming tile-level fields
  for (const dimKey of ['bWidth', 'bHeight']) {
    if (Object.prototype.hasOwnProperty.call(src, dimKey) && src[dimKey] !== undefined) {
      if (src[dimKey] === null) {
        out[dimKey] = null;
      } else {
        const dv = optFiniteInt(src[dimKey], 1, 8);
        if (dv === null) return null;
        out[dimKey] = dv;
      }
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'buildingPartOf') && src.buildingPartOf !== undefined) {
    const bp = sanitizeBuildingPartOf(src.buildingPartOf);
    if (!bp.ok) return null;
    out.buildingPartOf = bp.value;
  }
  if (Object.prototype.hasOwnProperty.call(src, 'moisture') && src.moisture !== undefined) {
    if (src.moisture === null) {
      out.moisture = null;
    } else {
      const m = Number(src.moisture);
      if (!Number.isFinite(m) || m < 0 || m > 10) return null;
      out.moisture = Number(m.toFixed(3));
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'soilQuality') && src.soilQuality !== undefined) {
    if (src.soilQuality === null) {
      out.soilQuality = null;
    } else if (typeof src.soilQuality === 'string') {
      const sq = sanitizeText(src.soilQuality, '', 16);
      if (!VALID_FARM_GRADES.has(sq)) return null;
      out.soilQuality = sq;
    } else if (typeof src.soilQuality === 'number' && Number.isFinite(src.soilQuality)) {
      out.soilQuality = Number(clamp(src.soilQuality, 0, 10).toFixed(3));
    } else {
      return null;
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'fertType') && src.fertType !== undefined) {
    if (src.fertType === null) {
      out.fertType = null;
    } else if (typeof src.fertType === 'string') {
      out.fertType = sanitizeText(src.fertType, '', 24) || null;
    } else {
      return null;
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'cycleId') && src.cycleId !== undefined) {
    if (src.cycleId === null) {
      out.cycleId = null;
    } else {
      const cid = optFiniteInt(src.cycleId, 1, 1e9);
      if (cid === null) return null;
      out.cycleId = cid;
    }
  }

  if (Object.prototype.hasOwnProperty.call(src, 'crop') && src.crop !== undefined) {
    if (src.crop === null) {
      out.crop = null;
    } else if (isPlainObject(src.crop) && !hasDangerousKeys(src.crop)) {
      const c = {};
      if (src.crop.id !== undefined) c.id = sanitizeText(String(src.crop.id || ''), '', 40);
      if (src.crop.stage !== undefined) {
        if (typeof src.crop.stage === 'string') {
          c.stage = sanitizeText(src.crop.stage, '', 24);
        } else {
          c.stage = Math.round(safeNum(src.crop.stage, 0, 0, 20));
        }
      }
      if (src.crop.maxStage !== undefined) c.maxStage = Math.round(safeNum(src.crop.maxStage, 3, 1, 20));
      if (src.crop.days !== undefined) c.days = Number(safeNum(src.crop.days, 0, 0, 1000).toFixed(2));
      if (src.crop.growTimer !== undefined) c.growTimer = Number(safeNum(src.crop.growTimer, 0, 0, 1e5).toFixed(2));
      if (src.crop.watered !== undefined) c.watered = !!src.crop.watered;
      if (src.crop.cycleId !== undefined) c.cycleId = Math.round(safeNum(src.crop.cycleId, 1, 1, 1e9));
      if (src.crop.growth !== undefined) c.growth = Number(safeNum(src.crop.growth, 0, 0, 1e6).toFixed(2));
      if (src.crop.maxGrowth !== undefined) c.maxGrowth = Number(safeNum(src.crop.maxGrowth, 24, 1, 1e6).toFixed(2));
      if (src.crop.quality !== undefined) {
        const cq = sanitizeText(String(src.crop.quality || 'normal'), 'normal', 16);
        c.quality = VALID_FARM_GRADES.has(cq) ? cq : 'normal';
      }
      if (src.crop.dryStress !== undefined) c.dryStress = Number(safeNum(src.crop.dryStress, 0, 0, 1e5).toFixed(2));
      if (src.crop.excessWet !== undefined) c.excessWet = Number(safeNum(src.crop.excessWet, 0, 0, 1e5).toFixed(2));
      if (src.crop.regrowing !== undefined) c.regrowing = !!src.crop.regrowing;
      if (src.crop.withered !== undefined) c.withered = !!src.crop.withered;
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
      if (src.building.bWidth !== undefined && src.building.bWidth !== null) {
        b.bWidth = Math.round(safeNum(src.building.bWidth, 1, 1, 8));
      }
      if (src.building.bHeight !== undefined && src.building.bHeight !== null) {
        b.bHeight = Math.round(safeNum(src.building.bHeight, 1, 1, 8));
      }
      if (Object.prototype.hasOwnProperty.call(src.building, 'buildingPartOf') && src.building.buildingPartOf !== undefined) {
        const bpo = sanitizeBuildingPartOf(src.building.buildingPartOf);
        if (!bpo.ok) return null;
        b.buildingPartOf = bpo.value;
      }
      if (Object.prototype.hasOwnProperty.call(src.building, 'artisan') && src.building.artisan !== undefined) {
        const aj = sanitizeArtisanJob(src.building.artisan);
        if (!aj.ok) return null;
        b.artisan = aj.value;
      }
      if (src.building.feedBuffer !== undefined) {
        b.feedBuffer = Number(safeNum(src.building.feedBuffer, 0, 0, 10000).toFixed(2));
      }
      if (src.building.allowedSpecies !== undefined) {
        if (!Array.isArray(src.building.allowedSpecies) || src.building.allowedSpecies.length > 32) return null;
        b.allowedSpecies = src.building.allowedSpecies
          .map((sp) => sanitizeText(String(sp || ''), '', 40))
          .filter(Boolean);
      }
      if (src.building.sluiceOpen !== undefined) b.sluiceOpen = !!src.building.sluiceOpen;
      if (src.building.pulled !== undefined) b.pulled = !!src.building.pulled;
      if (src.building.linkedTargets !== undefined) {
        const lt = sanitizeLinkedTargets(src.building.linkedTargets);
        if (!lt.ok) return null;
        b.linkedTargets = lt.value;
      }
      if (b.id) out.building = b;
    } else {
      return null;
    }
  }

  if (Object.prototype.hasOwnProperty.call(src, 'ruin') && src.ruin !== undefined) {
    if (src.ruin === null) {
      out.ruin = null;
    } else if (isPlainObject(src.ruin) && !hasDangerousKeys(src.ruin)) {
      const rn = {};
      if (src.ruin.id !== undefined) rn.id = sanitizeText(String(src.ruin.id || ''), '', 40);
      if (src.ruin.looted !== undefined) rn.looted = !!src.ruin.looted;
      if (src.ruin.cleared !== undefined) rn.cleared = !!src.ruin.cleared;
      if (Object.keys(rn).length > 0) out.ruin = rn;
    } else {
      return null;
    }
  }
  if (Object.prototype.hasOwnProperty.call(src, 'engraving') && src.engraving !== undefined) {
    out.engraving = src.engraving === null ? null : sanitizeText(String(src.engraving || ''), '', 64);
  }
  if (Object.prototype.hasOwnProperty.call(src, 'smoothed') && src.smoothed !== undefined) {
    out.smoothed = !!src.smoothed;
  }
  if (Object.prototype.hasOwnProperty.call(src, 'beauty') && src.beauty !== undefined) {
    out.beauty = Math.round(safeNum(src.beauty, 0, -100, 1000));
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
    };
  }
  if (kind === 'enemy_hit') {
    const layer = normalizeLayer(raw.layer, null, ALLOWED_COMBAT_LAYERS);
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
    if ((raw.scrollFire === 1 || raw.scrollFire === 2) && !out.killed) out.scrollFire = raw.scrollFire;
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
      layer: normalizeLayer(raw.layer, 'surface'),
    };
    if (raw.bWidth !== undefined && raw.bWidth !== null) out.bWidth = Math.round(safeNum(raw.bWidth, 1, 1, 8));
    if (raw.bHeight !== undefined && raw.bHeight !== null) out.bHeight = Math.round(safeNum(raw.bHeight, 1, 1, 8));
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
  if (kind === 'host_snapshot') {
    const out = {};
    if (raw.rev !== undefined) out.rev = Math.round(safeNum(raw.rev, 1, 0, 1e9));
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    if (raw.tilesSurface !== undefined) {
      if (!isPlainObject(raw.tilesSurface) && !Array.isArray(raw.tilesSurface)) return null;
      out.tilesSurface = raw.tilesSurface;
    }
    if (raw.tilesCavern !== undefined) {
      if (!isPlainObject(raw.tilesCavern) && !Array.isArray(raw.tilesCavern)) return null;
      out.tilesCavern = raw.tilesCavern;
    }
    if (raw.coopTreasury !== undefined) {
      if (!isPlainObject(raw.coopTreasury)) return null;
      out.coopTreasury = raw.coopTreasury;
    }
    if (raw.channels !== undefined) {
      if (!isPlainObject(raw.channels)) return null;
      const chKeys = Object.keys(raw.channels);
      if (chKeys.length > MAX_SYNC_CHANNELS) return null;
      out.channels = raw.channels;
    }
    if (raw.day !== undefined) out.day = Math.round(safeNum(raw.day, 1, 1, 1e6));
    if (raw.seasonIdx !== undefined) out.seasonIdx = Math.round(safeNum(raw.seasonIdx, 0, 0, 3));
    if (raw.timeOfDay !== undefined) out.timeOfDay = Number(safeNum(raw.timeOfDay, 8, 0, 24).toFixed(2));
    if (raw.weather !== undefined) out.weather = sanitizeText(String(raw.weather || 'clear'), 'clear', 24);
    if (raw.era !== undefined) out.era = Math.round(safeNum(raw.era, 0, 0, 10));
    if (raw.sectName !== undefined) out.sectName = sanitizeText(String(raw.sectName || ''), '', 24);
    if (raw.humbleStart !== undefined) out.humbleStart = !!raw.humbleStart;
    return out;
  }
  if (kind === 'coop_rpc_req') {
    const reqId = sanitizeText(String(raw.reqId || ''), '', 64);
    const cmdRaw = String(raw.cmdId || raw.cmd || raw.commandId || '').trim();
    if (!reqId || DANGEROUS_KEYS.has(reqId) || !CMD_ID_RE.test(cmdRaw)) return null;
    const rawArgs = raw.args !== undefined ? raw.args : (raw.payload !== undefined ? raw.payload : {});
    if (!isPlainObject(rawArgs) || hasDangerousKeys(rawArgs)) return null;
    const cleanArgs = {};
    for (const k of Object.keys(rawArgs)) {
      if (k === 'isHost' || k === 'authoritative' || DANGEROUS_KEYS.has(k)) continue;
      cleanArgs[k] = rawArgs[k];
    }
    const out = {
      reqId,
      cmdId: cmdRaw,
      args: cleanArgs,
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'coop_rpc_ack') {
    const reqId = sanitizeText(String(raw.reqId || ''), '', 64);
    if (!reqId || DANGEROUS_KEYS.has(reqId)) return null;
    const targetPlayerId = sanitizeText(String(raw.toPlayerId || raw.targetPlayerId || ''), '', 64);
    const broadcast = !!raw.broadcast;
    if (!broadcast && !targetPlayerId) return null;
    const cmdRaw = String(raw.cmdId || raw.cmd || raw.commandId || '').trim();
    const ok = raw.ok !== undefined ? !!raw.ok : (raw.accepted !== undefined ? !!raw.accepted : true);
    const out = {
      reqId,
      toPlayerId: targetPlayerId,
      targetPlayerId,
      ok,
      accepted: ok,
      broadcast,
    };
    if (cmdRaw && CMD_ID_RE.test(cmdRaw)) out.cmdId = cmdRaw;
    const reason = sanitizeText(String(raw.reason || ''), '', 64);
    if (reason) out.reason = reason;
    for (const passthroughKey of ['result', 'grantedBatches', 'grantItems', 'data', 'patch', 'treasury', 'meta']) {
      if (raw[passthroughKey] !== undefined) out[passthroughKey] = raw[passthroughKey];
    }
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'coop_state_sync') {
    const out = {};
    if (raw.rev !== undefined) out.rev = Math.round(safeNum(raw.rev, 0, 0, 1e9));
    if (raw.channel !== undefined) {
      const ch = sanitizeText(String(raw.channel || ''), '', 48);
      if (!ch || DANGEROUS_KEYS.has(ch)) return null;
      out.channel = ch;
      if (raw.data !== undefined) out.data = raw.data;
    }
    if (raw.channels !== undefined) {
      if (!isPlainObject(raw.channels)) return null;
      const keys = Object.keys(raw.channels);
      if (keys.length > MAX_SYNC_CHANNELS) return null;
      const cleanChannels = {};
      for (const k of keys) {
        const ck = sanitizeText(k, '', 48);
        if (ck && !DANGEROUS_KEYS.has(ck)) cleanChannels[ck] = raw.channels[k];
      }
      out.channels = cleanChannels;
    }
    if (raw.coopTreasury !== undefined) {
      if (!isPlainObject(raw.coopTreasury)) return null;
      out.coopTreasury = raw.coopTreasury;
    }
    if (!out.channel && !out.channels && !out.coopTreasury) return null;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'enemy_sync') {
    const out = {};
    if (raw.seq !== undefined) out.seq = Math.round(safeNum(raw.seq, 0, 0, 1e9));
    if (raw.rev !== undefined) out.rev = Math.round(safeNum(raw.rev, 0, 0, 1e9));
    if (raw.layer !== undefined) {
      const lyr = normalizeLayer(raw.layer, null, ALLOWED_LAYERS);
      if (!lyr) return null;
      out.layer = lyr;
    }
    if (Array.isArray(raw.enemies)) {
      if (raw.enemies.length > 160) return null;
      out.enemies = raw.enemies;
    }
    if (isPlainObject(raw.layers)) {
      const cleanLayers = {};
      for (const [k, v] of Object.entries(raw.layers)) {
        const lyr = normalizeLayer(k, null, ALLOWED_LAYERS);
        if (!lyr || !Array.isArray(v) || v.length > 160) return null;
        cleanLayers[lyr] = v;
      }
      out.layers = cleanLayers;
    }
    if (!out.enemies && !out.layers) return null;
    if (!out.layer && out.enemies) out.layer = 'surface';
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'raid_announce') {
    const out = {
      raidId: sanitizeText(String(raw.raidId || raw.id || ''), '', 64),
      tactic: sanitizeText(String(raw.tactic || raw.kind || 'raid'), 'raid', 32),
      title: sanitizeText(String(raw.title || ''), '', 64),
      message: sanitizeText(String(raw.message || ''), '', 160),
      phase: sanitizeText(String(raw.phase || 'active'), 'active', 24),
      wave: Math.round(safeNum(raw.wave, 1, 0, 100)),
      maxWaves: Math.round(safeNum(raw.maxWaves, 1, 1, 100)),
      x: Math.round(safeNum(raw.x ?? raw.targetX, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y ?? raw.targetY, 0, -2e6, 2e6)),
      layer: normalizeLayer(raw.layer, 'surface'),
    };
    if (raw.severity !== undefined) out.severity = sanitizeText(String(raw.severity || ''), '', 24);
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'coop_drop_spawn') {
    const itemId = sanitizeText(String(raw.itemId || ''), '', 64);
    const qtyNum = Number(raw.qty);
    if (!itemId || !Number.isFinite(qtyNum) || !Number.isSafeInteger(qtyNum) || qtyNum <= 0 || qtyNum > 9999) {
      return null;
    }
    const out = {
      itemId,
      qty: qtyNum,
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      layer: normalizeLayer(raw.layer, 'surface'),
    };
    const proposedId = sanitizeText(String(raw.dropId || ''), '', 64);
    if (proposedId && !DANGEROUS_KEYS.has(proposedId)) out.dropId = proposedId;
    if (raw.meta !== undefined && raw.meta !== null) {
      if (!isPlainObject(raw.meta) || hasDangerousKeys(raw.meta)) return null;
      out.meta = raw.meta;
    } else {
      out.meta = null;
    }
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'coop_drop_claim') {
    const dropId = sanitizeText(String(raw.dropId || ''), '', 64);
    if (!dropId || DANGEROUS_KEYS.has(dropId)) return null;
    const out = { dropId };
    if (raw.layer !== undefined) {
      const lyr = normalizeLayer(raw.layer, null, ALLOWED_LAYERS);
      if (lyr) out.layer = lyr;
    }
    if (worldSeed !== null) out.worldSeed = worldSeed;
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'vehicle_gunner_leave') {
    const out = {
      vehicleId: sanitizeText(String(raw.vehicleId || ''), '', 64),
      driverPlayerId: sanitizeText(String(raw.driverPlayerId || raw.ownerPlayerId || raw.ownerPeerId || ''), '', 64),
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'rift'),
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
      layer: normalizeLayer(raw.layer, 'surface'),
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
      layer: normalizeLayer(raw.layer, 'rift'),
    };
    if (raw.joinLocked !== undefined) out.joinLocked = !!raw.joinLocked;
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
      layer: normalizeLayer(raw.layer, 'rift'),
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  // v3.5 6-Floor Procedural Secret Realm
  if (kind === 'realm_invite') {
    const runId = sanitizeText(String(raw.runId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      themeId: sanitizeText(String(raw.themeId || 'sword_tomb'), 'sword_tomb', 40),
      seed: Math.round(safeNum(raw.seed, 2026, -2e9, 2e9)),
      nodeId: sanitizeText(String(raw.nodeId || 'n0'), 'n0', 64),
      floor: Math.round(safeNum(raw.floor, 1, 1, 10)),
      maxFloors: Math.round(safeNum(raw.maxFloors, 6, 1, 10)),
      hardMode: !!raw.hardMode,
      hostName: sanitizeText(String(raw.hostName || ''), '', 16),
      layer: normalizeLayer(raw.layer, 'realm'),
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'realm_join') {
    const runId = sanitizeText(String(raw.runId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      layer: normalizeLayer(raw.layer, 'realm'),
    };
    if (raw.themeId !== undefined) out.themeId = sanitizeText(String(raw.themeId || ''), '', 40);
    if (raw.seed !== undefined) out.seed = Math.round(safeNum(raw.seed, 2026, -2e9, 2e9));
    if (raw.nodeId !== undefined) out.nodeId = sanitizeText(String(raw.nodeId || ''), '', 64);
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'realm_leave') {
    const runId = sanitizeText(String(raw.runId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      layer: normalizeLayer(raw.layer, 'surface'),
    };
    const reason = sanitizeText(String(raw.reason || ''), '', 32);
    if (reason) out.reason = reason;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'realm_sync') {
    const runId = sanitizeText(String(raw.runId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      nodeId: sanitizeText(String(raw.nodeId || ''), '', 64),
      floor: Math.round(safeNum(raw.floor, 1, 1, 10)),
      cleared: !!raw.cleared,
      state: sanitizeText(String(raw.state || 'active'), 'active', 24),
      layer: normalizeLayer(raw.layer, 'realm'),
    };
    if (raw.joinLocked !== undefined) out.joinLocked = !!raw.joinLocked;
    if (raw.puzzleStep !== undefined) out.puzzleStep = Math.round(safeNum(raw.puzzleStep, 0, 0, 16));
    if (raw.puzzleSolved !== undefined) out.puzzleSolved = !!raw.puzzleSolved;
    if (raw.chestOpened !== undefined) out.chestOpened = !!raw.chestOpened;
    if (raw.bossDefeated !== undefined) out.bossDefeated = !!raw.bossDefeated;
    if (Array.isArray(raw.enemies)) {
      if (raw.enemies.length > 96) return null;
      out.enemies = raw.enemies;
    }
    if (isPlainObject(raw.puzzle)) out.puzzle = raw.puzzle;
    if (raw.bossHp !== undefined) out.bossHp = Math.round(safeNum(raw.bossHp, 0, 0, 1e7));
    if (raw.bossMaxHp !== undefined) out.bossMaxHp = Math.round(safeNum(raw.bossMaxHp, 0, 0, 1e7));
    if (raw.themeId !== undefined) out.themeId = sanitizeText(String(raw.themeId || ''), '', 40);
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'realm_puzzle') {
    const runId = sanitizeText(String(raw.runId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const out = {
      runId,
      nodeId: sanitizeText(String(raw.nodeId || ''), '', 64),
      pillarIdx: Math.round(safeNum(raw.pillarIdx ?? raw.stepIdx ?? raw.pillarOrder, 0, 0, 16)),
      element: sanitizeText(String(raw.element || raw.pillarKey || ''), '', 24),
      progress: Math.round(safeNum(raw.progress ?? raw.puzzleStep, 0, 0, 16)),
      solved: !!raw.solved,
      layer: normalizeLayer(raw.layer, 'realm'),
    };
    if (raw.pillarOrder !== undefined) out.pillarOrder = Math.round(safeNum(raw.pillarOrder, 0, 0, 16));
    if (raw.pillarKey !== undefined) out.pillarKey = sanitizeText(String(raw.pillarKey || ''), '', 24);
    if (raw.puzzleStep !== undefined) out.puzzleStep = Math.round(safeNum(raw.puzzleStep, 0, 0, 16));
    if (raw.reset !== undefined) out.reset = !!raw.reset;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'realm_loot') {
    const runId = sanitizeText(String(raw.runId || ''), '', 64);
    if (!runId || DANGEROUS_KEYS.has(runId)) return null;
    const stepId = sanitizeText(String(raw.stepId || ''), '', 48);
    if (stepId && DANGEROUS_KEYS.has(stepId)) return null;
    const isFinal = raw.isFinal !== undefined
      ? !!raw.isFinal
      : (raw.isBossClear !== undefined ? !!raw.isBossClear : !stepId);
    const out = {
      runId,
      stepId,
      floor: Math.round(safeNum(raw.floor, 1, 1, 10)),
      nodeId: sanitizeText(String(raw.nodeId || ''), '', 64),
      isFinal,
      isBossClear: raw.isBossClear !== undefined ? !!raw.isBossClear : isFinal,
      roomType: sanitizeText(String(raw.roomType || ''), '', 24),
      bossName: sanitizeText(String(raw.bossName || ''), '', 32),
      themeId: sanitizeText(String(raw.themeId || ''), '', 40),
      layer: normalizeLayer(raw.layer, 'realm'),
    };
    if (raw.rewards !== undefined) out.rewards = raw.rewards;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  // v3.5 360-Deg Deep Space Armada Battle
  if (kind === 'space_invite') {
    const battleId = sanitizeText(String(raw.battleId || raw.runId || ''), '', 64);
    if (!battleId || DANGEROUS_KEYS.has(battleId)) return null;
    const out = {
      battleId,
      runId: battleId,
      scaleIndex: Math.round(safeNum(raw.scaleIndex, 0, 0, 10)),
      targetName: sanitizeText(String(raw.targetName || '星域战场'), '星域战场', 40),
      seed: Math.round(safeNum(raw.seed, 2026, -2e9, 2e9)),
      doctrineId: sanitizeText(String(raw.doctrineId || ''), '', 40),
      isApex: !!raw.isApex,
      hostName: sanitizeText(String(raw.hostName || ''), '', 16),
      layer: normalizeLayer(raw.layer, 'space'),
    };
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'space_join') {
    const battleId = sanitizeText(String(raw.battleId || raw.runId || ''), '', 64);
    if (!battleId || DANGEROUS_KEYS.has(battleId)) return null;
    const roleRaw = sanitizeText(String(raw.role || 'wingman'), 'wingman', 24);
    const out = {
      battleId,
      runId: battleId,
      role: ALLOWED_SPACE_ROLES.has(roleRaw) ? roleRaw : 'wingman',
      layer: normalizeLayer(raw.layer, 'space'),
    };
    if (raw.scaleIndex !== undefined) out.scaleIndex = Math.round(safeNum(raw.scaleIndex, 0, 0, 10));
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'space_leave') {
    const battleId = sanitizeText(String(raw.battleId || raw.runId || ''), '', 64);
    if (!battleId || DANGEROUS_KEYS.has(battleId)) return null;
    const out = {
      battleId,
      runId: battleId,
      layer: normalizeLayer(raw.layer, 'surface'),
    };
    if (raw.role !== undefined) {
      const r = sanitizeText(String(raw.role || ''), '', 24);
      if (ALLOWED_SPACE_ROLES.has(r)) out.role = r;
    }
    const reason = sanitizeText(String(raw.reason || ''), '', 32);
    if (reason) out.reason = reason;
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'space_sync') {
    const battleId = sanitizeText(String(raw.battleId || raw.runId || ''), '', 64);
    if (!battleId || DANGEROUS_KEYS.has(battleId)) return null;
    const out = {
      battleId,
      runId: battleId,
      state: sanitizeText(String(raw.state || 'active'), 'active', 24),
      layer: normalizeLayer(raw.layer, 'space'),
    };
    if (raw.joinLocked !== undefined) out.joinLocked = !!raw.joinLocked;
    if (raw.doctrineId !== undefined) out.doctrineId = sanitizeText(String(raw.doctrineId || ''), '', 40);
    if (raw.scaleIndex !== undefined) out.scaleIndex = Math.round(safeNum(raw.scaleIndex, 0, 0, 10));
    for (const k of ['flagship', 'boss', 'subTitan', 'apex', 'fleet', 'enemies', 'ships', 'peers']) {
      if (raw[k] !== undefined) out[k] = raw[k];
    }
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'space_fire') {
    const battleId = sanitizeText(String(raw.battleId || raw.runId || ''), '', 64);
    if (!battleId || DANGEROUS_KEYS.has(battleId)) return null;
    const roleRaw = sanitizeText(String(raw.role || 'wingman'), 'wingman', 24);
    const colVal = sanitizeText(String(raw.color || raw.col || '#38f9d7'), '#38f9d7', 20);
    const out = {
      battleId,
      runId: battleId,
      fireKind: sanitizeText(String(raw.fireKind || 'volley'), 'volley', 32),
      weapon: sanitizeText(String(raw.weapon || 'plasma'), 'plasma', 32),
      role: ALLOWED_SPACE_ROLES.has(roleRaw) ? roleRaw : 'wingman',
      x: Math.round(safeNum(raw.x, 0, -2e6, 2e6)),
      y: Math.round(safeNum(raw.y, 0, -2e6, 2e6)),
      vx: Math.round(safeNum(raw.vx, 0, -6000, 6000)),
      vy: Math.round(safeNum(raw.vy, 0, -6000, 6000)),
      angle: Number(safeNum(raw.angle, 0, -100, 100).toFixed(3)),
      dmg: Math.round(safeNum(raw.dmg, 0, 0, 1e6)),
      targetId: sanitizeText(String(raw.targetId || ''), '', 64),
      col: colVal,
      color: colVal,
      layer: normalizeLayer(raw.layer, 'space'),
    };
    if (raw.tx !== undefined) out.tx = Math.round(safeNum(raw.tx, 0, -2e6, 2e6));
    if (raw.ty !== undefined) out.ty = Math.round(safeNum(raw.ty, 0, -2e6, 2e6));
    if (raw.targetKind !== undefined) out.targetKind = sanitizeText(String(raw.targetKind || 'boss'), 'boss', 24);
    if (raw.pct !== undefined) out.pct = Number(safeNum(raw.pct, 0, 0, 10).toFixed(3));
    if (raw.shieldBoost !== undefined) out.shieldBoost = Math.round(safeNum(raw.shieldBoost, 0, 0, 1e5));
    if (worldSeed !== null) out.worldSeed = worldSeed;
    if (worldId) out.worldId = worldId;
    return out;
  }
  if (kind === 'space_victory') {
    const battleId = sanitizeText(String(raw.battleId || raw.runId || ''), '', 64);
    if (!battleId || DANGEROUS_KEYS.has(battleId)) return null;
    const out = {
      battleId,
      runId: battleId,
      targetName: sanitizeText(String(raw.targetName || ''), '', 40),
      scaleIndex: Math.round(safeNum(raw.scaleIndex, 0, 0, 10)),
      isApex: !!raw.isApex,
      victory: raw.victory !== false,
      layer: normalizeLayer(raw.layer, 'space'),
    };
    if (raw.lootMult !== undefined) out.lootMult = Number(safeNum(raw.lootMult, 1, 0, 1000).toFixed(3));
    if (raw.twinRewardMult !== undefined) out.twinRewardMult = Number(safeNum(raw.twinRewardMult, 1, 0, 1000).toFixed(3));
    if (raw.rewardMult !== undefined) out.rewardMult = Number(safeNum(raw.rewardMult, 1, 0, 1000).toFixed(3));
    if (raw.tax !== undefined) out.tax = Math.round(safeNum(raw.tax, 0, 0, 1e7));
    if (raw.spiritTax !== undefined) out.spiritTax = Math.round(safeNum(raw.spiritTax, 0, 0, 1e7));
    if (raw.sciTax !== undefined) out.sciTax = Math.round(safeNum(raw.sciTax, 0, 0, 1e7));
    if (raw.rewards !== undefined) out.rewards = raw.rewards;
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

    if (path === '/' || path === '/health' || path === '/coop/health' || path === '/api/coop/health') {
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
//  Durable Object: CoopRoom（WebSocket Hibernation API · Protocol v3.5.0）
// ============================================================================
export class CoopRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this._meta = null;
    this._lastChannelsDigest = '';
    this._lastStateAt = new Map();
    this._pingWindows = new Map();
    this._actionWindows = new Map();
    this._hostSyncWindows = new Map();
    this._hostRpcAckWindows = new Map();
    this._hostSnapshotWindows = new Map();
    this._lastChatAt = new Map();
    this._roomActionTimestamps = [];
    this._metaLock = Promise.resolve();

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
    this._hostSyncWindows.delete(playerId);
    this._hostRpcAckWindows.delete(playerId);
    this._hostSnapshotWindows.delete(playerId);
    this._lastChatAt.delete(playerId);
  }

  _clearAllRateLimits() {
    this._lastStateAt.clear();
    this._pingWindows.clear();
    this._actionWindows.clear();
    this._hostSyncWindows.clear();
    this._hostRpcAckWindows.clear();
    this._hostSnapshotWindows.clear();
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

  _findSocketByPlayerId(playerId, sockets = null) {
    if (!playerId) return null;
    const list = sockets || this.ctx.getWebSockets();
    for (const sock of list) {
      const a = this._getAttachment(sock);
      if (a && a.playerId === playerId) return sock;
    }
    return null;
  }

  _hasLiveSocketFor(playerId, sockets = null) {
    return Boolean(this._findSocketByPlayerId(playerId, sockets));
  }

  _publicPlayer(att, authoritativeHostId = null) {
    if (!att) return null;
    const hostId = authoritativeHostId || this._meta?.hostId || null;
    return {
      playerId: att.playerId,
      nickname: att.nickname,
      color: att.color,
      isHost: hostId ? att.playerId === hostId : !!att.isHost,
      joinedAt: att.joinedAt,
      x: att.x,
      y: att.y,
      vx: att.vx,
      vy: att.vy,
      facing: att.facing,
      facingDir: ALLOWED_FACING_DIRS.has(att.facingDir) ? att.facingDir : 'south',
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
      swordFlight: att.swordFlight === true && att.realm >= 4 && !att.downed,
      downedTimer: Number(safeNum(att.downedTimer, 0, 0, 60).toFixed(2)),
      comboCount: Math.max(0, Math.round(safeNum(att.comboCount, 0, 0, 9999))),
      gunnerVehicleId: att.gunnerVehicleId || null,
      gunnerOwnerId: att.gunnerOwnerId || null,
      ap: att.ap || null,
      strikeSeq: Math.max(0, Math.round(safeNum(att.strikeSeq, 0, 0, 1e9))),
      strikeProfile: sanitizeText(String(att.strikeProfile || ''), '', 40),
      hurtSeq: Math.max(0, Math.round(safeNum(att.hurtSeq, 0, 0, 1e9))),
    };
  }

  _listPeers(excludeWs = null, authoritativeHostId = null) {
    const sockets = this.ctx.getWebSockets();
    const out = [];
    for (const sock of sockets) {
      if (excludeWs && sock === excludeWs) continue;
      const att = this._getAttachment(sock);
      if (att && att.playerId) out.push(this._publicPlayer(att, authoritativeHostId));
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

  _sendToParticipants(participantIds, obj, excludeWs = null) {
    if (!Array.isArray(participantIds) || participantIds.length === 0) return;
    const targetSet = new Set(participantIds);
    const raw = typeof obj === 'string' ? obj : JSON.stringify(obj);
    const sockets = this.ctx.getWebSockets();
    for (const sock of sockets) {
      if (excludeWs && sock === excludeWs) continue;
      const peerAtt = this._getAttachment(sock);
      if (peerAtt && targetSet.has(peerAtt.playerId)) {
        try {
          sock.send(raw);
        } catch (_) {}
      }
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

  _normalizeRoomMeta(stored, roomCode = '') {
    const meta = (stored && typeof stored === 'object') ? stored : {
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
      },
      createdAt: Date.now(),
    };
    if (!meta.roomCode && roomCode) meta.roomCode = roomCode;
    if (!meta.worldMeta || typeof meta.worldMeta !== 'object') meta.worldMeta = {};
    const wm = meta.worldMeta;
    if (!Number.isFinite(Number(wm.worldSeed))) wm.worldSeed = 2026;
    if (!wm.worldId) {
      const rc = meta.roomCode || roomCode || 'ROOM';
      wm.worldId = `${rc}:${Math.round(Number(wm.worldSeed))}`;
    }
    if (!Number.isSafeInteger(wm.patchSeq) || wm.patchSeq < 0) wm.patchSeq = 0;
    if (!Array.isArray(wm.openedCrates)) wm.openedCrates = [];
    if (!Array.isArray(wm.tilePatches)) wm.tilePatches = [];
    if (!isPlainObject(wm.tilePatchesByLayer)) {
      wm.tilePatchesByLayer = { surface: [], cavern: [] };
      for (const rec of wm.tilePatches) {
        const lyr = resolveStrictTileMutateLayer(rec?.layer ?? rec?.payload?.layer, 'surface');
        if (lyr) wm.tilePatchesByLayer[lyr].push(rec);
      }
    } else {
      for (const lyr of ALLOWED_TILE_MUTATE_LAYERS) {
        if (!Array.isArray(wm.tilePatchesByLayer[lyr])) wm.tilePatchesByLayer[lyr] = [];
      }
    }
    if (!Array.isArray(wm.clearedRifts)) wm.clearedRifts = [];
    if (!isPlainObject(wm.riftRuns)) wm.riftRuns = {};
    if (!Array.isArray(wm.clearedRealms)) wm.clearedRealms = [];
    if (!isPlainObject(wm.realmRuns)) wm.realmRuns = {};
    if (!Array.isArray(wm.clearedSpaceBattles)) wm.clearedSpaceBattles = [];
    if (!isPlainObject(wm.spaceBattles)) wm.spaceBattles = {};
    if (!isPlainObject(wm.activeDrops)) wm.activeDrops = {};
    if (!Array.isArray(wm.claimedDrops)) wm.claimedDrops = [];
    if (!isPlainObject(wm.channels)) wm.channels = {};
    if (!isPlainObject(wm.coopTreasury)) wm.coopTreasury = { items: {}, logs: [], rev: 0 };
    if (wm.latestSnapshot === undefined) wm.latestSnapshot = null;
    return meta;
  }

  async _getRoomMeta(roomCode = '') {
    if (this._meta) {
      return this._normalizeRoomMeta(this._meta, roomCode);
    }
    let stored = null;
    let storedSnap = null;
    try {
      stored = (await this.ctx.storage?.get('roomMeta')) || null;
      storedSnap = (await this.ctx.storage?.get('roomSnapshot')) || null;
    } catch (_) {}
    const meta = this._normalizeRoomMeta(stored, roomCode);
    if (storedSnap && isPlainObject(storedSnap)) {
      meta.worldMeta.latestSnapshot = storedSnap;
    }
    this._meta = meta;
    return meta;
  }

  async _saveRoomMeta(meta) {
    this._meta = meta;
    try {
      const { latestSnapshot, ...wmWithoutSnap } = meta.worldMeta || {};
      const storable = { ...meta, worldMeta: wmWithoutSnap };
      await this.ctx.storage?.put('roomMeta', storable);
    } catch (_) {}
  }

  async _saveLatestSnapshot(snapshot) {
    try {
      if (snapshot) {
        await this.ctx.storage?.put('roomSnapshot', snapshot);
      } else {
        await this.ctx.storage?.delete?.('roomSnapshot');
      }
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

  _upsertTilePatchIntoList(list, record, maxLen) {
    if (!Array.isArray(list) || !record || !record.key) return;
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
    if (!meta?.worldMeta || !record || !record.key) return 0;
    const nextSeq = (Number.isSafeInteger(meta.worldMeta.patchSeq) ? meta.worldMeta.patchSeq : 0) + 1;
    meta.worldMeta.patchSeq = nextSeq;
    const rawLayer = record.layer || record.payload?.layer || 'surface';
    const enriched = { ...record, layer: rawLayer, seq: nextSeq };
    if (!isPlainObject(meta.worldMeta.tilePatchesByLayer)) {
      meta.worldMeta.tilePatchesByLayer = { surface: [], cavern: [] };
    }
    if (ALLOWED_TILE_MUTATE_LAYERS.has(rawLayer)) {
      if (!Array.isArray(meta.worldMeta.tilePatchesByLayer[rawLayer])) {
        meta.worldMeta.tilePatchesByLayer[rawLayer] = [];
      }
      this._upsertTilePatchIntoList(meta.worldMeta.tilePatchesByLayer[rawLayer], enriched, MAX_TILE_PATCHES_PER_LAYER);
    }
    const merged = [];
    for (const lyr of ALLOWED_TILE_MUTATE_LAYERS) {
      const bucket = meta.worldMeta.tilePatchesByLayer[lyr];
      if (Array.isArray(bucket)) merged.push(...bucket);
    }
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
    merged.sort((a, b) => ((Number(a?.seq) || 0) - (Number(b?.seq) || 0)) || ((Number(a?.ts) || 0) - (Number(b?.ts) || 0)));
    while (merged.length > MAX_TILE_PATCHES) merged.shift();
    meta.worldMeta.tilePatches = merged;
    return nextSeq;
  }

  _evictBoundedMap(mapObj, maxLen) {
    const keys = Object.keys(mapObj);
    if (keys.length < maxLen) return;
    keys.sort((a, b) => {
      const ra = mapObj[a] || {};
      const rb = mapObj[b] || {};
      if (!!ra.settled !== !!rb.settled) return ra.settled ? -1 : 1;
      return (ra.updatedAt || ra.createdAt || 0) - (rb.updatedAt || rb.createdAt || 0);
    });
    while (Object.keys(mapObj).length >= maxLen && keys.length > 0) {
      delete mapObj[keys.shift()];
    }
  }

  _ensureRiftRun(meta, runId, defaults = {}) {
    if (!isPlainObject(meta.worldMeta.riftRuns)) meta.worldMeta.riftRuns = {};
    const runs = meta.worldMeta.riftRuns;
    let run = Object.prototype.hasOwnProperty.call(runs, runId) ? runs[runId] : null;
    const now = Date.now();
    if (!run || !isPlainObject(run)) {
      this._evictBoundedMap(runs, MAX_RIFT_RUNS);
      run = {
        runId,
        hostId: defaults.hostId || '',
        hostName: defaults.hostName || '',
        tier: defaults.tier || 1,
        wave: defaults.wave ?? 1,
        maxWaves: defaults.maxWaves || 4,
        seed: defaults.seed ?? meta.worldMeta.worldSeed ?? 2026,
        state: defaults.state || 'active',
        joinLocked: false,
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

    // 房主离线：按入房先后将房主移交下一位在场仙友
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
      const players = this._listPeers(null, meta.hostId);
      return jsonResponse({
        ok: true,
        roomCode,
        playerCount: players.length,
        maxPlayers: MAX_PLAYERS,
        full: players.length >= MAX_PLAYERS,
        hostId: meta.hostId,
        worldMeta: meta.worldMeta,
        players: players.map((p) => ({
          playerId: p.playerId,
          nickname: p.nickname,
          color: p.color,
          isHost: p.isHost,
        })),
      });
    }

    // WebSocket 升级握手
    const upgradeHeader = (request.headers.get('Upgrade') || '').toLowerCase();
    if (upgradeHeader !== 'websocket') {
      return jsonResponse({ ok: false, code: 'UPGRADE_REQUIRED', error: '请使用 WebSocket 连接进入联机房间' }, 426);
    }

    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    const playerId = genPlayerId();
    const reqSeed = safeNum(url.searchParams.get('seed'), NaN, -2e9, 2e9);
    const reqSect = sanitizeText(url.searchParams.get('sect') || '', '', 24);
    const reqHumble = url.searchParams.get('humble');
    let reqAp = null;
    const rawApParam = url.searchParams.get('ap');
    if (rawApParam && rawApParam.length <= 512) {
      try {
        const parsedAp = JSON.parse(rawApParam);
        reqAp = sanitizeAppearance(parsedAp);
      } catch (_) {}
    }

    // 原子化入房临界区：在 _withRoomMeta 内完成容量校验、房主判定、acceptWebSocket 与 _setAttachment，杜绝双房主脑裂！
    const joinRes = await this._withRoomMeta(roomCode, async (m) => {
      const liveSockets = this.ctx.getWebSockets();
      if (liveSockets.length >= MAX_PLAYERS) {
        return { full: true };
      }

      try { await this.ctx.storage?.deleteAlarm?.(); } catch (_) {}

      m.roomCode = roomCode;
      const hostAlive = Boolean(m.hostId && this._hasLiveSocketFor(m.hostId, liveSockets));
      const isFirst = !m.hostId || !hostAlive;
      const nickname = sanitizeText(url.searchParams.get('nick') || '', `仙友${liveSockets.length + 1}`, 16);
      const color = this._pickColor(liveSockets);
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
      }

      const attachment = {
        roomCode,
        playerId,
        nickname,
        color,
        isHost: m.hostId === playerId,
        joinedAt: Date.now(),
        x: sx * 32 + 16,
        y: sy * 32 + 16,
        vx: 0,
        vy: 0,
        facing: 0,
        facingDir: 'south',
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
        swordFlight: false,
        downedTimer: 0,
        comboCount: 0,
        gunnerVehicleId: null,
        gunnerOwnerId: null,
        ap: reqAp,
        strikeSeq: 0,
        strikeProfile: '',
        hurtSeq: 0,
      };

      // 同步挂载 WebSocket 与附件后再等待落盘，确保并发入房者立即看到最新套接字与房主
      this.ctx.acceptWebSocket(server, [playerId]);
      this._setAttachment(server, attachment);

      if (isFirst) {
        await this._saveRoomMeta(m);
      }

      const existingPeers = this._listPeers(server, m.hostId);
      return { full: false, meta: m, attachment, existingPeers };
    });

    if (joinRes.full) {
      this.ctx.acceptWebSocket(server);
      this._safeSend(server, {
        type: 'error',
        code: 'ROOM_FULL',
        message: `房间【${roomCode}】已满（最多 ${MAX_PLAYERS} 人同游）`,
      });
      try { server.close(1008, 'room_full'); } catch (_) {}
      return new Response(null, { status: 101, webSocket: client });
    }

    const { meta, attachment, existingPeers } = joinRes;
    const isAuthoritativeHost = meta.hostId === attachment.playerId;

    this._safeSend(server, {
      type: 'welcome',
      roomCode,
      playerId: attachment.playerId,
      nickname: attachment.nickname,
      color: attachment.color,
      isHost: isAuthoritativeHost,
      hostId: meta.hostId,
      maxPlayers: MAX_PLAYERS,
      worldMeta: meta.worldMeta,
      players: existingPeers,
      serverTime: Date.now(),
    });

    this._broadcast({
      type: 'player_joined',
      player: this._publicPlayer(attachment, meta.hostId),
      hostId: meta.hostId,
      playerCount: existingPeers.length + 1,
      serverTime: Date.now(),
    }, server);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== 'string') return;

    const att = this._getAttachment(ws);
    if (!att || !att.playerId) return;

    // 唤醒后一次加载并缓存 meta；此后高频消息零 storage 读取！
    const cachedMeta = this._meta || await this._getRoomMeta(att.roomCode || 'ROOM');
    const isCurrentHost = cachedMeta.hostId === att.playerId;

    // 按权威角色前置 UTF-8 字节上限（客机 <=32KB，房主 <=128KB）
    const utf8Bytes = getUtf8ByteLength(message);
    const preParseCap = isCurrentHost ? MAX_SNAPSHOT_BYTES : MAX_TILE_MUTATE_MESSAGE_BYTES;
    if (utf8Bytes > preParseCap) return;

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
    const actionKind = type === 'action' ? String(msg.kind || '') : type;
    const isTileMutateMsg = actionKind === 'tile_mutate';

    // 后解析精细字节上限校验
    if (actionKind === 'host_snapshot') {
      if (!isCurrentHost || utf8Bytes > MAX_SNAPSHOT_BYTES) return;
    } else if (isCurrentHost && HOST_LARGE_SYNC_KINDS.has(actionKind)) {
      if (utf8Bytes > MAX_HOST_SYNC_BYTES) return;
    } else if (isTileMutateMsg || (isCurrentHost && actionKind === 'coop_rpc_ack')) {
      if (utf8Bytes > MAX_TILE_MUTATE_MESSAGE_BYTES) return;
    } else if (utf8Bytes > MAX_MESSAGE_BYTES) {
      return;
    }

    // 1) 心跳延迟测量（每客户端 10 秒最多 6 次）
    if (type === 'ping') {
      if (!this._consumeSlidingWindow(this._pingWindows, att.playerId, now, PING_WINDOW_MS, PING_MAX_PER_WINDOW)) {
        return;
      }
      this._safeSend(ws, { type: 'pong', ts: safeNum(msg.ts, now, 0, 1e15), serverTime: now });
      return;
    }

    // 2) 20Hz 玩家实时状态同步（含外观 ap / 四向 facingDir / 攻击受击动画序列）
    if (type === 'state') {
      const last = this._lastStateAt.get(att.playerId) || 0;
      if (now - last < STATE_MIN_INTERVAL_MS) return;
      this._lastStateAt.set(att.playerId, now);

      att.x = Math.round(safeNum(msg.x, att.x, -2e6, 2e6));
      att.y = Math.round(safeNum(msg.y, att.y, -2e6, 2e6));
      att.vx = Math.round(safeNum(msg.vx, 0, -2400, 2400));
      att.vy = Math.round(safeNum(msg.vy, 0, -2400, 2400));
      att.facing = Number(safeNum(msg.facing, att.facing, -100, 100).toFixed(3));
      if (typeof msg.facingDir === 'string' && ALLOWED_FACING_DIRS.has(msg.facingDir)) {
        att.facingDir = msg.facingDir;
      }
      att.anim = ALLOWED_ANIMS.has(msg.anim) ? msg.anim : 'idle';
      att.layer = normalizeLayer(msg.layer, 'surface');
      att.maxHp = Math.round(safeNum(msg.maxHp, att.maxHp || 100, 1, 1e7));
      att.hp = Math.round(safeNum(msg.hp, att.hp, 0, att.maxHp));
      att.realm = Math.round(safeNum(msg.realm, att.realm || 0, 0, 30));
      att.weapon = sanitizeText(String(msg.weapon || att.weapon || 'fist'), att.weapon || 'fist', 32);
      att.sneaking = !!msg.sneaking;
      att.dashing = !!msg.dashing;
      att.downed = !!msg.downed;
      att.swordFlight = msg.swordFlight === true && att.realm >= 4 && !att.downed;
      att.downedTimer = att.downed ? Number(safeNum(msg.downedTimer, att.downedTimer || 25, 0, 60).toFixed(2)) : 0;
      att.comboCount = Math.max(0, Math.round(safeNum(msg.comboCount, 0, 0, 9999)));

      if (msg.ap !== undefined && msg.ap !== null) {
        const cleanAp = sanitizeAppearance(msg.ap);
        if (cleanAp) att.ap = cleanAp;
      }
      if (msg.strikeSeq !== undefined) {
        att.strikeSeq = Math.max(0, Math.round(safeNum(msg.strikeSeq, att.strikeSeq || 0, 0, 1e9)));
      }
      if (msg.strikeProfile !== undefined) {
        att.strikeProfile = sanitizeText(String(msg.strikeProfile || ''), '', 40);
      }
      if (msg.hurtSeq !== undefined) {
        att.hurtSeq = Math.max(0, Math.round(safeNum(msg.hurtSeq, att.hurtSeq || 0, 0, 1e9)));
      }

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
      att.isHost = cachedMeta.hostId === att.playerId;
      this._setAttachment(ws, att);

      this._broadcast({
        type: 'state',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        isHost: cachedMeta.hostId === att.playerId,
        x: att.x,
        y: att.y,
        vx: att.vx,
        vy: att.vy,
        facing: att.facing,
        facingDir: att.facingDir || 'south',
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
        swordFlight: att.swordFlight,
        downedTimer: att.downedTimer,
        comboCount: att.comboCount,
        gunnerVehicleId: att.gunnerVehicleId,
        gunnerOwnerId: att.gunnerOwnerId,
        ap: att.ap || null,
        strikeSeq: att.strikeSeq || 0,
        strikeProfile: att.strikeProfile || '',
        hurtSeq: att.hurtSeq || 0,
        ts: now,
      }, ws);
      return;
    }

    // 3) 实时动作 / 权威同步 / RPC / 原子掉落 / 秘境与深空会战
    if (!ALLOWED_ACTION_KINDS.has(actionKind)) return;

    // 房主专属消息前置校验（始终以 cachedMeta.hostId 为准，永不信任 att.isHost）
    if (HOST_ONLY_ACTION_KINDS.has(actionKind) && !isCurrentHost) return;

    // 分桶滑动窗口限流
    if (actionKind === 'host_snapshot') {
      if (!this._consumeSlidingWindow(this._hostSnapshotWindows, att.playerId, now, HOST_SNAPSHOT_WINDOW_MS, HOST_SNAPSHOT_MAX)) {
        return;
      }
    } else if (actionKind === 'coop_rpc_ack') {
      if (!this._consumeSlidingWindow(this._hostRpcAckWindows, att.playerId, now, HOST_RPC_ACK_WINDOW_MS, HOST_RPC_ACK_MAX)) {
        return;
      }
    } else if (
      HOST_SYNC_BUCKET_KINDS.has(actionKind)
      || (isCurrentHost && (actionKind === 'coop_drop_spawn' || actionKind === 'realm_sync' || actionKind === 'space_sync'))
    ) {
      if (!this._consumeSlidingWindow(this._hostSyncWindows, att.playerId, now, HOST_SYNC_WINDOW_MS, HOST_SYNC_MAX)) {
        return;
      }
    } else {
      if (!this._consumeSlidingWindow(this._actionWindows, att.playerId, now, ACTION_WINDOW_MS, ACTION_MAX_PER_CLIENT_WINDOW)) {
        return;
      }
      if (!this._consumeRoomActionBudget(now)) {
        return;
      }
    }

    if (actionKind === 'chat_bubble') {
      const lastChat = this._lastChatAt.get(att.playerId) || 0;
      if (now - lastChat < CHAT_MIN_INTERVAL_MS) return;
      this._lastChatAt.set(att.playerId, now);
    }

    const payload = sanitizeActionPayload(actionKind, type === 'action' ? msg.payload : msg);
    if (!payload) return;

    // --- Protocol v3.5: 房主高频率无持久化广播（零 storage.put）---
    if (actionKind === 'enemy_hit' && payload.scrollFire &&
        (att.downed || !(att.hp > 0) || att.layer !== payload.layer ||
        (payload.scrollFire === 2 && !(att.realm >= 4)) ||
        (att.x - payload.x) ** 2 + (att.y - payload.y) ** 2 > 768 ** 2)) {
      delete payload.scrollFire;
    }

    if (actionKind === 'enemy_sync' || actionKind === 'raid_announce') {
      if (cachedMeta.hostId !== att.playerId) return;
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

    // --- Protocol v3.5: 房主共享状态通道同步（保留 coopTreasury / channels 以支撑房主移交与后加入）---
    if (actionKind === 'coop_state_sync') {
      const allowed = await this._withRoomMeta(att.roomCode, async (meta) => {
        if (meta.hostId !== att.playerId) return false;
        if (!isPlainObject(meta.worldMeta.channels)) meta.worldMeta.channels = {};
        if (isPlainObject(payload.coopTreasury)) {
          meta.worldMeta.coopTreasury = payload.coopTreasury;
        }
        if (isPlainObject(payload.channels)) {
          for (const [ck, cv] of Object.entries(payload.channels)) {
            if (Object.keys(meta.worldMeta.channels).length >= MAX_SYNC_CHANNELS
              && !Object.prototype.hasOwnProperty.call(meta.worldMeta.channels, ck)) {
              continue;
            }
            meta.worldMeta.channels[ck] = cv;
            if (ck === 'coop_treasury' && isPlainObject(cv)) {
              meta.worldMeta.coopTreasury = cv;
            }
          }
        }
        if (payload.channel && payload.data !== undefined) {
          if (Object.keys(meta.worldMeta.channels).length < MAX_SYNC_CHANNELS
            || Object.prototype.hasOwnProperty.call(meta.worldMeta.channels, payload.channel)) {
            meta.worldMeta.channels[payload.channel] = payload.data;
          }
          if (payload.channel === 'coop_treasury' && isPlainObject(payload.data)) {
            meta.worldMeta.coopTreasury = payload.data;
          }
        }
        try {
          const digest = JSON.stringify({
            t: meta.worldMeta.coopTreasury,
            c: meta.worldMeta.channels,
          });
          if (digest !== this._lastChannelsDigest) {
            this._lastChannelsDigest = digest;
            await this._saveRoomMeta(meta);
          }
        } catch (_) {}
        return true;
      });
      if (!allowed) return;
      this._broadcast({
        type: 'action',
        kind: 'coop_state_sync',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    }

    // --- Protocol v3.5: 房主全量增量快照 host_snapshot（裁剪 seq <= patchSeq 的旧补丁）---
    if (actionKind === 'host_snapshot') {
      const snapshot = await this._withRoomMeta(att.roomCode, async (meta) => {
        if (meta.hostId !== att.playerId) return null;
        const snapSeq = Number.isSafeInteger(meta.worldMeta.patchSeq) ? meta.worldMeta.patchSeq : 0;
        const prevRev = Number(meta.worldMeta.latestSnapshot?.rev) || 0;
        const rev = payload.rev !== undefined ? Math.max(payload.rev, prevRev + 1) : (prevRev + 1);
        const worldSeed = payload.worldSeed !== undefined ? payload.worldSeed : meta.worldMeta.worldSeed;
        const worldId = payload.worldId || meta.worldMeta.worldId || `${att.roomCode}:${worldSeed}`;
        const built = {
          ts: now,
          rev,
          patchSeq: snapSeq,
          snapshotPatchSeq: snapSeq,
          worldId,
          worldSeed,
          tilesSurface: payload.tilesSurface !== undefined ? payload.tilesSurface : {},
          tilesCavern: payload.tilesCavern !== undefined ? payload.tilesCavern : {},
          coopTreasury: payload.coopTreasury !== undefined ? payload.coopTreasury : meta.worldMeta.coopTreasury,
          channels: payload.channels !== undefined ? payload.channels : meta.worldMeta.channels,
        };
        if (payload.day !== undefined) { built.day = payload.day; meta.worldMeta.day = payload.day; }
        if (payload.seasonIdx !== undefined) { built.seasonIdx = payload.seasonIdx; meta.worldMeta.seasonIdx = payload.seasonIdx; }
        if (payload.timeOfDay !== undefined) { built.timeOfDay = payload.timeOfDay; meta.worldMeta.timeOfDay = payload.timeOfDay; }
        if (payload.weather !== undefined) { built.weather = payload.weather; meta.worldMeta.weather = payload.weather; }
        if (payload.era !== undefined) { built.era = payload.era; meta.worldMeta.era = payload.era; }
        if (payload.sectName) { built.sectName = payload.sectName; meta.worldMeta.sectName = payload.sectName; }
        if (payload.humbleStart !== undefined) { built.humbleStart = payload.humbleStart; meta.worldMeta.humbleStart = payload.humbleStart; }
        if (isPlainObject(payload.coopTreasury)) meta.worldMeta.coopTreasury = payload.coopTreasury;
        if (isPlainObject(payload.channels)) meta.worldMeta.channels = { ...meta.worldMeta.channels, ...payload.channels };

        // 裁剪已被快照覆盖的历史补丁（seq <= snapSeq）
        if (isPlainObject(meta.worldMeta.tilePatchesByLayer)) {
          for (const lyr of ALLOWED_TILE_MUTATE_LAYERS) {
            if (Array.isArray(meta.worldMeta.tilePatchesByLayer[lyr])) {
              meta.worldMeta.tilePatchesByLayer[lyr] = meta.worldMeta.tilePatchesByLayer[lyr]
                .filter((p) => (Number(p?.seq) || 0) > snapSeq);
            }
          }
        }
        if (Array.isArray(meta.worldMeta.tilePatches)) {
          meta.worldMeta.tilePatches = meta.worldMeta.tilePatches
            .filter((p) => (Number(p?.seq) || 0) > snapSeq);
        }

        meta.worldMeta.latestSnapshot = built;
        await this._saveLatestSnapshot(built);
        await this._saveRoomMeta(meta);
        return built;
      });
      if (!snapshot) return;
      this._broadcast({
        type: 'action',
        kind: 'host_snapshot',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload: snapshot,
        ts: now,
      }, ws);
      return;
    }

    // --- Protocol v3.5: 服务端仲裁 RPC 请求（强制覆盖来源身份并严格单播至房主，零 storage.put）---
    if (actionKind === 'coop_rpc_req') {
      const rpcPayload = {
        reqId: payload.reqId,
        cmdId: payload.cmdId,
        args: payload.args,
        fromPlayerId: att.playerId,
        fromNickname: att.nickname,
      };
      if (payload.worldSeed !== undefined) rpcPayload.worldSeed = payload.worldSeed;
      if (payload.worldId) rpcPayload.worldId = payload.worldId;

      const hostWs = this._findSocketByPlayerId(cachedMeta.hostId);
      if (!hostWs) {
        this._safeSend(ws, {
          type: 'action',
          kind: 'coop_rpc_ack',
          playerId: 'server',
          nickname: '系统',
          color: '#fde047',
          payload: {
            reqId: payload.reqId,
            toPlayerId: att.playerId,
            targetPlayerId: att.playerId,
            cmdId: payload.cmdId,
            ok: false,
            accepted: false,
            reason: 'host_unavailable',
          },
          ts: now,
        });
        return;
      }

      this._safeSend(hostWs, {
        type: 'action',
        kind: 'coop_rpc_req',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload: rpcPayload,
        ts: now,
      });
      return;
    }

    // --- Protocol v3.5: 房主 RPC 回执（严格房主权限 + 单播目标客机或显式广播，零 storage.put）---
    if (actionKind === 'coop_rpc_ack') {
      if (cachedMeta.hostId !== att.playerId) return;
      const ackMsg = {
        type: 'action',
        kind: 'coop_rpc_ack',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      };
      if (payload.broadcast === true) {
        this._broadcast(ackMsg, ws);
      } else {
        const targetWs = this._findSocketByPlayerId(payload.toPlayerId);
        if (targetWs) {
          this._safeSend(targetWs, ackMsg);
        }
      }
      return;
    }

    // --- Protocol v3.5: 联机掉落生成 coop_drop_spawn（服务端分配权威 dropId 并广播全员含发送者）---
    if (actionKind === 'coop_drop_spawn') {
      const drop = await this._withRoomMeta(att.roomCode, async (meta) => {
        if (!isPlainObject(meta.worldMeta.activeDrops)) meta.worldMeta.activeDrops = {};
        if (!Array.isArray(meta.worldMeta.claimedDrops)) meta.worldMeta.claimedDrops = [];
        const isHostCaller = meta.hostId === att.playerId;
        let dropId = '';
        if (
          isHostCaller
          && payload.dropId
          && !Object.prototype.hasOwnProperty.call(meta.worldMeta.activeDrops, payload.dropId)
          && !meta.worldMeta.claimedDrops.includes(payload.dropId)
        ) {
          dropId = payload.dropId;
        } else {
          do {
            dropId = genDropId();
          } while (
            Object.prototype.hasOwnProperty.call(meta.worldMeta.activeDrops, dropId)
            || meta.worldMeta.claimedDrops.includes(dropId)
          );
        }

        const keys = Object.keys(meta.worldMeta.activeDrops);
        while (keys.length >= MAX_ACTIVE_DROPS) {
          const oldestKey = keys.shift();
          delete meta.worldMeta.activeDrops[oldestKey];
        }

        const record = {
          dropId,
          itemId: payload.itemId,
          qty: payload.qty,
          meta: payload.meta || null,
          x: payload.x,
          y: payload.y,
          layer: payload.layer,
          fromPlayerId: att.playerId,
          fromName: att.nickname,
          worldId: payload.worldId || meta.worldMeta.worldId,
          createdAt: now,
        };
        meta.worldMeta.activeDrops[dropId] = record;
        await this._saveRoomMeta(meta);
        return record;
      });
      if (!drop) return;
      this._broadcast({
        type: 'action',
        kind: 'coop_drop_spawn',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload: drop,
        ts: now,
      }, null);
      return;
    }

    // --- Protocol v3.5: 原子单胜者拾取 coop_drop_claim -> coop_drop_claim_ack（全员含胜者）---
    if (actionKind === 'coop_drop_claim') {
      const claimRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        if (!isPlainObject(meta.worldMeta.activeDrops)) meta.worldMeta.activeDrops = {};
        if (!Array.isArray(meta.worldMeta.claimedDrops)) meta.worldMeta.claimedDrops = [];
        const dropId = payload.dropId;
        if (meta.worldMeta.claimedDrops.includes(dropId)) {
          return { accepted: false, reason: 'already_claimed', drop: null };
        }
        const drop = Object.prototype.hasOwnProperty.call(meta.worldMeta.activeDrops, dropId)
          ? meta.worldMeta.activeDrops[dropId]
          : null;
        if (!drop) {
          return { accepted: false, reason: 'already_claimed', drop: null };
        }
        if (payload.layer && drop.layer && payload.layer !== drop.layer) {
          return { accepted: false, reason: 'layer_mismatch', drop: null };
        }
        delete meta.worldMeta.activeDrops[dropId];
        meta.worldMeta.claimedDrops.push(dropId);
        while (meta.worldMeta.claimedDrops.length > MAX_CLAIMED_DROPS) {
          meta.worldMeta.claimedDrops.shift();
        }
        await this._saveRoomMeta(meta);
        return { accepted: true, reason: '', drop };
      });

      if (!claimRes.accepted) {
        this._safeSend(ws, {
          type: 'action',
          kind: 'coop_drop_claim_ack',
          playerId: 'server',
          nickname: '系统',
          color: '#fde047',
          payload: {
            dropId: payload.dropId,
            winnerPlayerId: null,
            claimerId: att.playerId,
            claimerName: att.nickname,
            accepted: false,
            ok: false,
            reason: claimRes.reason || 'already_claimed',
          },
          ts: now,
        });
        return;
      }

      const drop = claimRes.drop;
      this._broadcast({
        type: 'action',
        kind: 'coop_drop_claim_ack',
        playerId: 'server',
        nickname: '系统',
        color: '#38f9d7',
        payload: {
          dropId: drop.dropId,
          winnerPlayerId: att.playerId,
          claimerId: att.playerId,
          claimerName: att.nickname,
          accepted: true,
          ok: true,
          drop,
          itemId: drop.itemId,
          qty: drop.qty,
          layer: drop.layer,
        },
        ts: now,
      }, null);
      return;
    }

    // 仅允许房主更新权威世界元数据（world_sync）
    if (actionKind === 'world_sync') {
      const allowed = await this._withRoomMeta(att.roomCode, async (meta) => {
        if (meta.hostId !== att.playerId) return false;
        const wm = meta.worldMeta;
        const nextWorldId = payload.worldId || `${att.roomCode}:${payload.worldSeed}`;
        meta.worldMeta = {
          ...wm,
          ...payload,
          worldId: nextWorldId,
          patchSeq: wm.patchSeq,
          openedCrates: wm.openedCrates,
          tilePatches: wm.tilePatches,
          tilePatchesByLayer: wm.tilePatchesByLayer,
          clearedRifts: wm.clearedRifts,
          riftRuns: wm.riftRuns,
          clearedRealms: wm.clearedRealms,
          realmRuns: wm.realmRuns,
          clearedSpaceBattles: wm.clearedSpaceBattles,
          spaceBattles: wm.spaceBattles,
          activeDrops: wm.activeDrops,
          claimedDrops: wm.claimedDrops,
          channels: wm.channels,
          coopTreasury: wm.coopTreasury,
          latestSnapshot: wm.latestSnapshot,
        };
        payload.worldId = nextWorldId;
        await this._saveRoomMeta(meta);
        return true;
      });
      if (!allowed) return;
    }

    // 权威单次结算补给箱开启
    if (actionKind === 'crate_open' || (actionKind === 'loot' && (payload.kind === 'starter_crate' || payload.crateId))) {
      const accepted = await this._withRoomMeta(att.roomCode, async (meta) => {
        const opened = Array.isArray(meta.worldMeta.openedCrates) ? meta.worldMeta.openedCrates : [];
        const keys = [];
        if (payload.crateId) keys.push(`id:${payload.crateId}`);
        if ((actionKind === 'crate_open' && payload.hasCoords) || (Number.isFinite(payload.tx) && Number.isFinite(payload.ty))) {
          keys.push(`xy:${payload.tx},${payload.ty}`);
        }
        if (keys.length > 0 && keys.some((k) => opened.includes(k))) {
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

    // 持久化房间建造 / 采集 / 地形权威变更补丁（单调 patchSeq + 分层独立 2048 容量）
    if (actionKind === 'build' || actionKind === 'mine') {
      await this._withRoomMeta(att.roomCode, async (meta) => {
        const patchKey = `${actionKind}:${payload.layer}:${payload.tx},${payload.ty}`;
        const seq = this._recordTilePatch(meta, { key: patchKey, kind: actionKind, layer: payload.layer, payload, ts: now, byHost: meta.hostId === att.playerId });
        payload.patchSeq = seq;
        await this._saveRoomMeta(meta);
      });
    } else if (actionKind === 'tile_mutate') {
      await this._withRoomMeta(att.roomCode, async (meta) => {
        const entries = Array.isArray(payload.tiles) ? payload.tiles : [payload];
        let lastSeq = meta.worldMeta.patchSeq || 0;
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const patchKey = `tile_mutate:${entry.layer}:${entry.tx},${entry.ty}`;
          lastSeq = this._recordTilePatch(meta, {
            key: patchKey,
            kind: 'tile_mutate',
            byHost: meta.hostId === att.playerId,
            layer: entry.layer,
            payload: entry,
            ts: now + i * 0.001,
          });
          entry.patchSeq = lastSeq;
        }
        payload.patchSeq = lastSeq;
        await this._saveRoomMeta(meta);
      });
    }

    // 联机倒地与救援权威回执同步
    if (actionKind === 'player_downed') {
      att.downed = payload.downed;
      att.downedTimer = payload.downed ? payload.downedTimer : 0;
      if (att.downed) {
        att.anim = 'downed';
        att.swordFlight = false;
      }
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
      if (driverId !== att.playerId && cachedMeta.hostId !== att.playerId) return;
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
        const existing = isPlainObject(meta.worldMeta.riftRuns)
          && Object.prototype.hasOwnProperty.call(meta.worldMeta.riftRuns, payload.runId)
          ? meta.worldMeta.riftRuns[payload.runId]
          : null;
        if (!existing && meta.hostId !== att.playerId) return null;
        if (existing && existing.hostId && existing.hostId !== att.playerId && meta.hostId !== att.playerId) return null;
        if (existing?.settled || (Array.isArray(meta.worldMeta.clearedRifts) && meta.worldMeta.clearedRifts.includes(payload.runId))) {
          return null;
        }
        const run = this._ensureRiftRun(meta, payload.runId, {
          hostId: att.playerId,
          hostName: payload.hostName,
          tier: payload.tier,
          wave: payload.wave,
          maxWaves: payload.maxWaves,
          seed: payload.seed,
        });
        run.hostId = run.hostId || att.playerId;
        run.hostName = payload.hostName || run.hostName || att.nickname;
        run.tier = payload.tier;
        run.wave = existing ? Math.max(Number(run.wave) || 1, payload.wave) : payload.wave;
        run.maxWaves = payload.maxWaves;
        run.seed = payload.seed;
        if (!run.participants.includes(att.playerId)) {
          run.participants.push(att.playerId);
        }
        await this._saveRoomMeta(meta);
        return { wave: run.wave, participants: [...run.participants] };
      });
      if (!inviteSnap) return;
      payload.wave = inviteSnap.wave;
      payload.participants = inviteSnap.participants;
    } else if (actionKind === 'rift_join') {
      const joinRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedRifts) ? meta.worldMeta.clearedRifts : [];
        if (cleared.includes(payload.runId)) return { ok: false };
        const run = isPlainObject(meta.worldMeta.riftRuns) && Object.prototype.hasOwnProperty.call(meta.worldMeta.riftRuns, payload.runId)
          ? meta.worldMeta.riftRuns[payload.runId]
          : null;
        if (!run || run.settled || run.joinLocked) return { ok: false };
        if (!Array.isArray(run.participants)) run.participants = [];
        if (!run.participants.includes(att.playerId)) {
          run.participants.push(att.playerId);
          run.updatedAt = now;
          await this._saveRoomMeta(meta);
        }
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
        const run = isPlainObject(meta.worldMeta.riftRuns) && Object.prototype.hasOwnProperty.call(meta.worldMeta.riftRuns, payload.runId)
          ? meta.worldMeta.riftRuns[payload.runId]
          : null;
        if (!run || run.settled) return null;
        const isRunAuthority = run.hostId === att.playerId || meta.hostId === att.playerId;
        if (!isRunAuthority) return null;
        run.wave = payload.wave;
        run.tier = payload.tier;
        run.maxWaves = payload.maxWaves;
        run.state = payload.state;
        run.remaining = payload.remaining;
        run.bossHp = payload.bossHp;
        run.bossMaxHp = payload.bossMaxHp;
        if (payload.joinLocked !== undefined) run.joinLocked = payload.joinLocked;
        if (payload.elapsedSec !== undefined) run.elapsedSec = payload.elapsedSec;
        if (payload.parSec !== undefined) run.parSec = payload.parSec;
        if (payload.waveProgressPct !== undefined) run.waveProgressPct = payload.waveProgressPct;
        if (payload.speedBonusEligible !== undefined) run.speedBonusEligible = payload.speedBonusEligible;
        run.updatedAt = now;
        if (!run.participants.includes(att.playerId)) {
          run.participants.push(att.playerId);
        }
        return { wave: run.wave, seed: run.seed, participants: [...run.participants] };
      });
      if (!syncSnap) return;
      payload.wave = syncSnap.wave;
      if (payload.seed === undefined && Number.isFinite(syncSnap.seed)) payload.seed = syncSnap.seed;
      payload.participants = syncSnap.participants;
    } else if (actionKind === 'rift_boss_loot') {
      const settleRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedRifts) ? meta.worldMeta.clearedRifts : [];
        if (cleared.includes(payload.runId)) return { accepted: false, participants: [] };
        const runs = isPlainObject(meta.worldMeta.riftRuns) ? meta.worldMeta.riftRuns : {};
        const existing = Object.prototype.hasOwnProperty.call(runs, payload.runId) ? runs[payload.runId] : null;
        if (!existing || !isPlainObject(existing) || existing.settled) {
          return { accepted: false, participants: [] };
        }
        const isRunAuthority = existing.hostId === att.playerId || meta.hostId === att.playerId;
        const list = Array.isArray(existing.participants) ? existing.participants : [];
        if (!isRunAuthority || !list.includes(att.playerId)) {
          return { accepted: false, participants: [] };
        }
        const participants = Array.from(new Set(list));
        existing.settled = true;
        existing.settledAt = now;
        existing.settledBy = att.playerId;
        existing.updatedAt = now;
        cleared.push(payload.runId);
        if (cleared.length > MAX_CLEARED_RIFTS) cleared.shift();
        meta.worldMeta.clearedRifts = cleared;
        await this._saveRoomMeta(meta);
        return { accepted: true, participants };
      });
      if (!settleRes.accepted) return;
      payload.participants = settleRes.participants;
      this._sendToParticipants(settleRes.participants, {
        type: 'action',
        kind: 'rift_boss_loot',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    } else if (actionKind === 'realm_invite') {
      // --- Protocol v3.5: 6 层联机古秘境 ---
      if (!payload.hostName) payload.hostName = att.nickname;
      const inviteSnap = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedRealms) ? meta.worldMeta.clearedRealms : [];
        if (cleared.includes(payload.runId)) return null;
        if (!isPlainObject(meta.worldMeta.realmRuns)) meta.worldMeta.realmRuns = {};
        const runs = meta.worldMeta.realmRuns;
        let run = Object.prototype.hasOwnProperty.call(runs, payload.runId) ? runs[payload.runId] : null;
        if (!run) {
          if (meta.hostId !== att.playerId) return null;
          this._evictBoundedMap(runs, MAX_REALM_RUNS);
          run = {
            runId: payload.runId,
            hostId: att.playerId,
            hostName: payload.hostName,
            themeId: payload.themeId,
            seed: payload.seed,
            nodeId: payload.nodeId,
            floor: payload.floor,
            maxFloors: payload.maxFloors,
            hardMode: payload.hardMode,
            state: 'active',
            joinLocked: false,
            participants: [att.playerId],
            settledSteps: [],
            settled: false,
            createdAt: now,
            updatedAt: now,
          };
          runs[payload.runId] = run;
        } else {
          if (run.settled) return null;
          if (run.hostId !== att.playerId && meta.hostId !== att.playerId) return null;
          run.themeId = payload.themeId;
          run.nodeId = payload.nodeId;
          run.floor = Math.max(Number(run.floor) || 1, payload.floor);
          run.updatedAt = now;
          if (!run.participants.includes(att.playerId)) run.participants.push(att.playerId);
        }
        await this._saveRoomMeta(meta);
        return { participants: [...run.participants], floor: run.floor, nodeId: run.nodeId };
      });
      if (!inviteSnap) return;
      payload.participants = inviteSnap.participants;
      payload.floor = inviteSnap.floor;
      payload.nodeId = inviteSnap.nodeId;
    } else if (actionKind === 'realm_join') {
      const joinRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedRealms) ? meta.worldMeta.clearedRealms : [];
        if (cleared.includes(payload.runId)) return { ok: false };
        const runs = isPlainObject(meta.worldMeta.realmRuns) ? meta.worldMeta.realmRuns : {};
        const run = Object.prototype.hasOwnProperty.call(runs, payload.runId) ? runs[payload.runId] : null;
        if (!run || run.settled || run.joinLocked) return { ok: false };
        if (!Array.isArray(run.participants)) run.participants = [];
        if (!run.participants.includes(att.playerId)) {
          run.participants.push(att.playerId);
          run.updatedAt = now;
          await this._saveRoomMeta(meta);
        }
        return {
          ok: true,
          themeId: run.themeId,
          seed: run.seed,
          nodeId: run.nodeId,
          floor: run.floor,
          maxFloors: run.maxFloors,
          hardMode: !!run.hardMode,
          state: run.state || 'active',
          participants: [...run.participants],
        };
      });
      if (!joinRes.ok) return;
      payload.themeId = joinRes.themeId;
      payload.seed = joinRes.seed;
      payload.nodeId = joinRes.nodeId;
      payload.floor = joinRes.floor;
      payload.maxFloors = joinRes.maxFloors;
      payload.hardMode = joinRes.hardMode;
      payload.state = joinRes.state;
      payload.playerName = att.nickname;
      payload.participants = joinRes.participants;
      this._safeSend(ws, {
        type: 'action',
        kind: 'realm_join',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload: { ...payload, authoritative: true },
        ts: now,
      });
    } else if (actionKind === 'realm_leave') {
      const participants = await this._withRoomMeta(att.roomCode, async (meta) => {
        const run = isPlainObject(meta.worldMeta.realmRuns) ? meta.worldMeta.realmRuns[payload.runId] : null;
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
    } else if (actionKind === 'realm_sync') {
      const runs = isPlainObject(cachedMeta.worldMeta.realmRuns) ? cachedMeta.worldMeta.realmRuns : {};
      const run = Object.prototype.hasOwnProperty.call(runs, payload.runId) ? runs[payload.runId] : null;
      if (!run || run.settled) return;
      if (run.hostId !== att.playerId && cachedMeta.hostId !== att.playerId) return;
      if (payload.nodeId) run.nodeId = payload.nodeId;
      run.floor = payload.floor;
      run.state = payload.state;
      if (payload.joinLocked !== undefined) run.joinLocked = payload.joinLocked;
      run.updatedAt = now;
      payload.participants = [...run.participants];
      this._sendToParticipants(run.participants, {
        type: 'action',
        kind: 'realm_sync',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    } else if (actionKind === 'realm_puzzle') {
      const runs = isPlainObject(cachedMeta.worldMeta.realmRuns) ? cachedMeta.worldMeta.realmRuns : {};
      const run = Object.prototype.hasOwnProperty.call(runs, payload.runId) ? runs[payload.runId] : null;
      if (!run || run.settled || !Array.isArray(run.participants) || !run.participants.includes(att.playerId)) return;
      payload.participants = [...run.participants];
      this._sendToParticipants(run.participants, {
        type: 'action',
        kind: 'realm_puzzle',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    } else if (actionKind === 'realm_loot') {
      const settleRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedRealms) ? meta.worldMeta.clearedRealms : [];
        const runs = isPlainObject(meta.worldMeta.realmRuns) ? meta.worldMeta.realmRuns : {};
        const run = Object.prototype.hasOwnProperty.call(runs, payload.runId) ? runs[payload.runId] : null;
        if (!run || run.settled) return { accepted: false, participants: [] };
        const isRunAuthority = run.hostId === att.playerId || meta.hostId === att.playerId;
        const list = Array.isArray(run.participants) ? run.participants : [];
        if (!isRunAuthority || !list.includes(att.playerId)) return { accepted: false, participants: [] };

        const stepKey = payload.stepId ? `${payload.runId}:${payload.stepId}` : payload.runId;
        if (!Array.isArray(run.settledSteps)) run.settledSteps = [];
        if (run.settledSteps.includes(stepKey) || cleared.includes(stepKey)) {
          return { accepted: false, participants: [] };
        }
        if (payload.isFinal && cleared.includes(payload.runId)) {
          return { accepted: false, participants: [] };
        }

        run.settledSteps.push(stepKey);
        while (run.settledSteps.length > 32) run.settledSteps.shift();
        cleared.push(stepKey);
        if (payload.isFinal) {
          run.settled = true;
          run.settledAt = now;
          run.settledBy = att.playerId;
          if (stepKey !== payload.runId && !cleared.includes(payload.runId)) {
            cleared.push(payload.runId);
          }
        }
        while (cleared.length > MAX_CLEARED_REALMS) cleared.shift();
        run.updatedAt = now;
        meta.worldMeta.clearedRealms = cleared;
        await this._saveRoomMeta(meta);
        return { accepted: true, participants: Array.from(new Set(list)), settlementKey: stepKey };
      });
      if (!settleRes.accepted) return;
      payload.participants = settleRes.participants;
      payload.settlementKey = settleRes.settlementKey;
      this._sendToParticipants(settleRes.participants, {
        type: 'action',
        kind: 'realm_loot',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    } else if (actionKind === 'space_invite') {
      // --- Protocol v3.5: 360 度深空会战 ---
      if (!payload.hostName) payload.hostName = att.nickname;
      const inviteSnap = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedSpaceBattles) ? meta.worldMeta.clearedSpaceBattles : [];
        if (cleared.includes(payload.battleId)) return null;
        if (!isPlainObject(meta.worldMeta.spaceBattles)) meta.worldMeta.spaceBattles = {};
        const battles = meta.worldMeta.spaceBattles;
        let battle = Object.prototype.hasOwnProperty.call(battles, payload.battleId) ? battles[payload.battleId] : null;
        if (!battle) {
          if (meta.hostId !== att.playerId) return null;
          this._evictBoundedMap(battles, MAX_SPACE_BATTLES);
          battle = {
            battleId: payload.battleId,
            hostId: att.playerId,
            hostName: payload.hostName,
            scaleIndex: payload.scaleIndex,
            targetName: payload.targetName,
            seed: payload.seed,
            doctrineId: payload.doctrineId,
            isApex: payload.isApex,
            state: 'active',
            joinLocked: false,
            participants: [att.playerId],
            roles: { [att.playerId]: 'flagship' },
            settled: false,
            createdAt: now,
            updatedAt: now,
          };
          battles[payload.battleId] = battle;
        } else {
          if (battle.settled) return null;
          if (battle.hostId !== att.playerId && meta.hostId !== att.playerId) return null;
          battle.doctrineId = payload.doctrineId || battle.doctrineId;
          battle.updatedAt = now;
          if (!battle.participants.includes(att.playerId)) battle.participants.push(att.playerId);
        }
        await this._saveRoomMeta(meta);
        return { participants: [...battle.participants], roles: { ...battle.roles } };
      });
      if (!inviteSnap) return;
      payload.participants = inviteSnap.participants;
      payload.roles = inviteSnap.roles;
    } else if (actionKind === 'space_join') {
      const joinRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedSpaceBattles) ? meta.worldMeta.clearedSpaceBattles : [];
        if (cleared.includes(payload.battleId)) return { ok: false };
        const battles = isPlainObject(meta.worldMeta.spaceBattles) ? meta.worldMeta.spaceBattles : {};
        const battle = Object.prototype.hasOwnProperty.call(battles, payload.battleId) ? battles[payload.battleId] : null;
        if (!battle || battle.settled || battle.joinLocked) return { ok: false };
        if (!Array.isArray(battle.participants)) battle.participants = [];
        if (!isPlainObject(battle.roles)) battle.roles = {};
        if (!battle.participants.includes(att.playerId)) {
          battle.participants.push(att.playerId);
        }
        battle.roles[att.playerId] = payload.role;
        battle.updatedAt = now;
        await this._saveRoomMeta(meta);
        return {
          ok: true,
          scaleIndex: battle.scaleIndex,
          targetName: battle.targetName,
          seed: battle.seed,
          doctrineId: battle.doctrineId,
          isApex: !!battle.isApex,
          state: battle.state || 'active',
          participants: [...battle.participants],
          roles: { ...battle.roles },
        };
      });
      if (!joinRes.ok) return;
      payload.scaleIndex = joinRes.scaleIndex;
      payload.targetName = joinRes.targetName;
      payload.seed = joinRes.seed;
      payload.doctrineId = joinRes.doctrineId;
      payload.isApex = joinRes.isApex;
      payload.state = joinRes.state;
      payload.playerName = att.nickname;
      payload.participants = joinRes.participants;
      payload.roles = joinRes.roles;
      this._safeSend(ws, {
        type: 'action',
        kind: 'space_join',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload: { ...payload, authoritative: true },
        ts: now,
      });
    } else if (actionKind === 'space_leave') {
      const leaveRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        const battle = isPlainObject(meta.worldMeta.spaceBattles) ? meta.worldMeta.spaceBattles[payload.battleId] : null;
        if (!battle || battle.settled || !Array.isArray(battle.participants)) return null;
        const idx = battle.participants.indexOf(att.playerId);
        if (idx >= 0) battle.participants.splice(idx, 1);
        if (isPlainObject(battle.roles)) delete battle.roles[att.playerId];
        battle.updatedAt = now;
        await this._saveRoomMeta(meta);
        return [...battle.participants];
      });
      if (leaveRes !== null) payload.participants = leaveRes;
    } else if (actionKind === 'space_sync') {
      const battles = isPlainObject(cachedMeta.worldMeta.spaceBattles) ? cachedMeta.worldMeta.spaceBattles : {};
      const battle = Object.prototype.hasOwnProperty.call(battles, payload.battleId) ? battles[payload.battleId] : null;
      if (!battle || battle.settled) return;
      if (battle.hostId !== att.playerId && cachedMeta.hostId !== att.playerId) return;
      battle.state = payload.state;
      if (payload.joinLocked !== undefined) battle.joinLocked = payload.joinLocked;
      if (payload.doctrineId) battle.doctrineId = payload.doctrineId;
      battle.updatedAt = now;
      payload.participants = [...battle.participants];
      this._sendToParticipants(battle.participants, {
        type: 'action',
        kind: 'space_sync',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    } else if (actionKind === 'space_fire') {
      const battles = isPlainObject(cachedMeta.worldMeta.spaceBattles) ? cachedMeta.worldMeta.spaceBattles : {};
      const battle = Object.prototype.hasOwnProperty.call(battles, payload.battleId) ? battles[payload.battleId] : null;
      if (!battle || battle.settled || !Array.isArray(battle.participants) || !battle.participants.includes(att.playerId)) {
        return;
      }
      payload.participants = [...battle.participants];
      this._sendToParticipants(battle.participants, {
        type: 'action',
        kind: 'space_fire',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
      return;
    } else if (actionKind === 'space_victory') {
      const settleRes = await this._withRoomMeta(att.roomCode, async (meta) => {
        const cleared = Array.isArray(meta.worldMeta.clearedSpaceBattles) ? meta.worldMeta.clearedSpaceBattles : [];
        if (cleared.includes(payload.battleId)) return { accepted: false, participants: [] };
        const battles = isPlainObject(meta.worldMeta.spaceBattles) ? meta.worldMeta.spaceBattles : {};
        const battle = Object.prototype.hasOwnProperty.call(battles, payload.battleId) ? battles[payload.battleId] : null;
        if (!battle || battle.settled) return { accepted: false, participants: [] };
        const isRunAuthority = battle.hostId === att.playerId || meta.hostId === att.playerId;
        const list = Array.isArray(battle.participants) ? battle.participants : [];
        if (!isRunAuthority || !list.includes(att.playerId)) return { accepted: false, participants: [] };
        battle.settled = true;
        battle.settledAt = now;
        battle.settledBy = att.playerId;
        battle.updatedAt = now;
        cleared.push(payload.battleId);
        while (cleared.length > MAX_CLEARED_SPACE_BATTLES) cleared.shift();
        meta.worldMeta.clearedSpaceBattles = cleared;
        await this._saveRoomMeta(meta);
        return { accepted: true, participants: Array.from(new Set(list)) };
      });
      if (!settleRes.accepted) return;
      payload.participants = settleRes.participants;
      this._sendToParticipants(settleRes.participants, {
        type: 'action',
        kind: 'space_victory',
        playerId: att.playerId,
        nickname: att.nickname,
        color: att.color,
        payload,
        ts: now,
      }, ws);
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
  }

  async _handleDisconnect(ws) {
    if (!ws || ws._disconnectHandled) return;
    ws._disconnectHandled = true;
    const att = this._getAttachment(ws);
    if (att?.playerId) {
      this._clearClientRateLimits(att.playerId);
    }
    const roomCode = att?.roomCode || 'ROOM';
    const election = await this._withRoomMeta(roomCode, async (meta) => {
      const elec = await this._electHostIfNeeded(meta, ws);
      let runsDirty = false;
      const leavingId = att?.playerId || '';
      const runCollections = [meta.worldMeta?.riftRuns, meta.worldMeta?.realmRuns, meta.worldMeta?.spaceBattles];
      for (const coll of runCollections) {
        if (!isPlainObject(coll)) continue;
        for (const run of Object.values(coll)) {
          if (!isPlainObject(run) || run.settled) continue;
          if (leavingId && Array.isArray(run.participants)) {
            const idx = run.participants.indexOf(leavingId);
            if (idx >= 0) {
              run.participants.splice(idx, 1);
              runsDirty = true;
            }
          }
          if (leavingId && isPlainObject(run.roles) && Object.prototype.hasOwnProperty.call(run.roles, leavingId)) {
            delete run.roles[leavingId];
            runsDirty = true;
          }
          if (run.hostId === leavingId || (elec.changed && !run.hostId)) {
            const parts = Array.isArray(run.participants) ? run.participants : [];
            if (elec.hostId && parts.includes(elec.hostId)) {
              run.hostId = elec.hostId;
              if (elec.hostName) run.hostName = elec.hostName;
            } else if (parts.length > 0) {
              run.hostId = parts[0];
              const nextSock = this._findSocketByPlayerId(parts[0]);
              const nextAtt = nextSock ? this._getAttachment(nextSock) : null;
              if (nextAtt?.nickname) run.hostName = nextAtt.nickname;
            } else {
              run.hostId = elec.hostId || '';
              if (elec.hostName) run.hostName = elec.hostName;
            }
            runsDirty = true;
          }
        }
      }
      if (runsDirty) {
        await this._saveRoomMeta(meta);
      }
      return elec;
    });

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
      // 若断线者是载具驾驶者，自动清退该车副驾炮手，杜绝残留幽灵炮位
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
      this._meta = null;
      this._lastChannelsDigest = '';
      this._clearAllRateLimits();
      try {
        await this.ctx.storage?.deleteAll?.();
      } catch (_) {}
    }
  }
}
