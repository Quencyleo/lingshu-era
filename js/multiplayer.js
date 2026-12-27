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
import { FELLABLE_TREE_TYPES } from './config.js';
import * as EntitiesMod from './entities.js';
import * as VehiclesMod from './vehicles.js';
import * as ExpeditionsMod from './expeditions.js';
import * as CharAppearance from './characterAppearance.js';
import * as CombatAnim from './combatAnim.js';
import * as NetAuthority from './netAuthority.js';
import * as RealmMod from './realm.js';
import * as SpaceBattleMod from './spacebattle.js';

const MAX_TILE_MUTATE_BATCH = 64;
const MAX_DEFERRED_TILE_MUTATIONS = 256;
const TILE_MUTATE_PATCH_KEYS = Object.freeze([
  'ground', 'rock', 'resource', 'overhead', 'overheadMountain',
  'minedRockType', 'drillReserves', 'artificialRock', 'terraformed',
  'isMountainPass', 'isBridge', 'tilled', 'watered', 'crop', 'building',
  'bWidth', 'bHeight', 'buildingPartOf',
  'moisture', 'soilQuality', 'fertType', 'cycleId', 'draining',
  'engraving', 'smoothed', 'beauty', 'ruin',
]);

function getLocalVehiclesArray(game) {
  if (Array.isArray(game?.vehicles?.vehicles)) return game.vehicles.vehicles;
  if (Array.isArray(game?.vehicles?.list)) return game.vehicles.list;
  return [];
}

function findLocalVehicleById(game, vehicleId) {
  if (!game || !vehicleId) return null;
  if (typeof VehiclesMod.getVehicleById === 'function') {
    const found = VehiclesMod.getVehicleById(game, vehicleId);
    if (found) return found;
  }
  const arr = getLocalVehiclesArray(game);
  return arr.find((v) => v && v.id === vehicleId) || null;
}

function clearLocalGunnerState(mp) {
  if (!mp) return;
  mp.gunnerVehicleId = null;
  mp.gunnerOwnerId = null;
  mp.pendingGunnerSeat = null;
}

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

const ALLOWED_WORLD_LAYERS = new Set(['surface', 'cavern', 'cavern_z2', 'cavern_z3', 'siege', 'realm', 'rift', 'space']);
const ALLOWED_COMBAT_LAYERS = new Set(['surface', 'cavern', 'cavern_z2', 'cavern_z3', 'siege', 'realm', 'rift', 'space']);
const ALLOWED_FACING_DIRS = new Set(['south', 'east', 'north', 'west']);
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'toJSON', 'hasOwnProperty']);
const DEFAULT_PUBLIC_COOP_WS = 'wss://coop.liuqinci.com';

let _globalMpSessionGen = 0;
let _cachedLanOrigin = '';
let _lanProbeStarted = false;

function normalizeCoopLayer(layer, fallback = 'surface') {
  if (typeof layer !== 'string') return fallback;
  const low = layer.trim().toLowerCase();
  if (low === 'secret_realm') return 'realm';
  if (low === 'space_battle') return 'space';
  return ALLOWED_WORLD_LAYERS.has(low) ? low : fallback;
}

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

function isLoopbackHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase();
  return host === '' || host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1';
}

function isRfc1918Host(hostname) {
  const host = String(hostname || '').trim().toLowerCase();
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = Number(m[3]);
  const d = Number(m[4]);
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

function isLocalRuntimeHost() {
  if (typeof window === 'undefined' || !window.location) return true;
  const proto = String(window.location.protocol || '').toLowerCase();
  const host = String(window.location.hostname || '').toLowerCase();
  return proto === 'file:' || isLoopbackHost(host) || isRfc1918Host(host);
}

function isOfficialPublicPage() {
  if (typeof window === 'undefined' || !window.location) return true;
  const proto = String(window.location.protocol || '').toLowerCase();
  const host = String(window.location.hostname || '').toLowerCase();
  if (proto === 'file:' || !host) return true;
  return host === 'lingshu.liuqinci.com' || host.endsWith('.liuqinci.com') || host.endsWith('.pages.dev');
}

function isOfficialCoopWsHost(hostname) {
  const host = String(hostname || '').trim().toLowerCase();
  return host === 'coop.liuqinci.com' || host.endsWith('.liuqinci.com');
}

export function isApprovedCoopEndpoint(rawUrl, opts = false) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  const trustConfig = typeof opts === 'boolean' ? opts : Boolean(opts && opts.trustConfig);
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return false;
    const proto = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();
    if (proto !== 'ws:' && proto !== 'wss:') return false;

    const hasWinLoc = typeof window !== 'undefined' && Boolean(window.location);
    const pageProto = hasWinLoc ? String(window.location.protocol || '').toLowerCase() : '';
    const pageHost = hasWinLoc ? String(window.location.host || '').toLowerCase() : '';

    // HTTPS 页面严禁降级连接 ws://（浏览器 Mixed-Content 强制拦截）
    if (proto === 'ws:' && pageProto === 'https:') return false;

    // 1) 官方公共联机房服始终放行 wss://
    if (proto === 'wss:' && isOfficialCoopWsHost(host)) return true;

    // 2) 同源 WebSocket（匹配当前 http->ws / https->wss）始终放行
    if (pageHost && parsed.host.toLowerCase() === pageHost) {
      if (pageProto === 'https:' && proto === 'wss:') return true;
      if (pageProto === 'http:' && (proto === 'ws:' || proto === 'wss:')) return true;
    }

    // 3) 回环与 RFC1918 局域网仅在页面自身处于 file:/回环/RFC1918 时允许（防公网页面内网探测）
    if (isLoopbackHost(host) || isRfc1918Host(host)) {
      return isLocalRuntimeHost();
    }

    // 4) 任意第三方自托管 wss:// 仅允许受信任配置（window.LINGSHU_COOP_WS / initMultiplayer），绝不允许 ?coopWs=
    if (proto === 'wss:' && trustConfig) return true;

    return false;
  } catch (_) {
    return false;
  }
}

export function resolveCoopWsBase() {
  if (typeof window !== 'undefined') {
    if (typeof window.LINGSHU_COOP_WS === 'string' && window.LINGSHU_COOP_WS.trim()) {
      const candidate = window.LINGSHU_COOP_WS.trim().replace(/\/+$/, '');
      if (isApprovedCoopEndpoint(candidate, { trustConfig: true })) return candidate;
    }
    try {
      const qs = new URLSearchParams(window.location?.search || '');
      const override = qs.get('coopWs');
      if (override && isApprovedCoopEndpoint(override.trim(), { trustConfig: false })) {
        return override.trim().replace(/\/+$/, '');
      }
    } catch (_) {}

    if (window.location) {
      const proto = String(window.location.protocol || '').toLowerCase();
      const host = String(window.location.host || '').trim();
      if (!isOfficialPublicPage() && host && (proto === 'http:' || proto === 'https:')) {
        const wsProto = proto === 'https:' ? 'wss:' : 'ws:';
        const sameOriginWs = `${wsProto}//${host}`.replace(/\/+$/, '');
        if (isApprovedCoopEndpoint(sameOriginWs, { trustConfig: true })) {
          return sameOriginWs;
        }
      }
    }
  }
  return DEFAULT_PUBLIC_COOP_WS;
}

function probeLocalLanOrigin(mp) {
  if (_lanProbeStarted || typeof window === 'undefined' || !window.location || typeof fetch !== 'function') return;
  const proto = String(window.location.protocol || '').toLowerCase();
  const hostname = String(window.location.hostname || '').toLowerCase();
  if ((proto !== 'http:' && proto !== 'https:') || !isLoopbackHost(hostname)) return;
  _lanProbeStarted = true;
  try {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch (_) {} }, 2500) : null;
    fetch('/api/health', { cache: 'no-store', ...(ctrl ? { signal: ctrl.signal } : {}) })
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (timer) clearTimeout(timer);
        const raw = typeof data?.lanOrigin === 'string' ? data.lanOrigin.trim() : '';
        if (!raw) return;
        try {
          const parsed = new URL(raw);
          if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password) {
            const cleanOrigin = `${parsed.protocol}//${parsed.host}`;
            _cachedLanOrigin = cleanOrigin;
            if (mp && typeof mp === 'object') mp._lanOrigin = cleanOrigin;
          }
        } catch (_) {}
      })
      .catch(() => {
        if (timer) clearTimeout(timer);
      });
  } catch (_) {}
}

export function packAppearance(ap) {
  const n = CharAppearance.normalizeAppearance(ap);
  return {
    s: n.seed >>> 0,
    g: n.gender === 'F' ? 'F' : 'M',
    l: n.lineageIdx,
    b: n.bodyIdx,
    f: n.faceIdx,
    sk: n.skinIdx,
    h: n.hairIdx,
    hc: n.hairColIdx,
    br: n.browIdx,
    e: n.eyeIdx,
    ec: n.eyeColIdx,
    ft: n.featIdx,
    o: n.outfitIdx,
  };
}

export function unpackAppearance(compact) {
  if (!compact || typeof compact !== 'object') return null;
  return CharAppearance.normalizeAppearance({
    seed: compact.s !== undefined ? compact.s : compact.seed,
    gender: compact.g !== undefined ? compact.g : compact.gender,
    lineageIdx: compact.l !== undefined ? compact.l : compact.lineageIdx,
    bodyIdx: compact.b !== undefined ? compact.b : compact.bodyIdx,
    faceIdx: compact.f !== undefined ? compact.f : compact.faceIdx,
    skinIdx: compact.sk !== undefined ? compact.sk : compact.skinIdx,
    hairIdx: compact.h !== undefined ? compact.h : compact.hairIdx,
    hairColIdx: compact.hc !== undefined ? compact.hc : compact.hairColIdx,
    browIdx: compact.br !== undefined ? compact.br : compact.browIdx,
    eyeIdx: compact.e !== undefined ? compact.e : compact.eyeIdx,
    eyeColIdx: compact.ec !== undefined ? compact.ec : compact.eyeColIdx,
    featIdx: compact.ft !== undefined ? compact.ft : compact.featIdx,
    outfitIdx: compact.o !== undefined ? compact.o : compact.outfitIdx,
  });
}

function makeAppearanceSig(compact) {
  if (!compact || typeof compact !== 'object') return '';
  return `${compact.s ?? compact.seed ?? ''}|${compact.g ?? compact.gender ?? ''}|${compact.l ?? compact.lineageIdx ?? ''}|${compact.b ?? compact.bodyIdx ?? ''}|${compact.f ?? compact.faceIdx ?? ''}|${compact.sk ?? compact.skinIdx ?? ''}|${compact.h ?? compact.hairIdx ?? ''}|${compact.hc ?? compact.hairColIdx ?? ''}|${compact.br ?? compact.browIdx ?? ''}|${compact.e ?? compact.eyeIdx ?? ''}|${compact.ec ?? compact.eyeColIdx ?? ''}|${compact.ft ?? compact.featIdx ?? ''}|${compact.o ?? compact.outfitIdx ?? ''}`;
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
  const key = normalizeCoopLayer(layer, 'surface');
  return game.worlds[key] || null;
}

function getEnemyListForLayer(game, layer) {
  const norm = normalizeCoopLayer(layer, '');
  if (!game || !norm || !ALLOWED_COMBAT_LAYERS.has(norm)) return [];
  if (game.enemies && typeof game.enemies === 'object' && Array.isArray(game.enemies[norm])) {
    return game.enemies[norm];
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
  mp._deferredWorldSync = null;
  mp._sentFootprintCells = null;
  mp._awaitingGuestWorld = false;
  if (Array.isArray(mp._deferredActions)) mp._deferredActions.length = 0;
  else mp._deferredActions = [];
  if (Array.isArray(mp._deferredTileMutations)) mp._deferredTileMutations.length = 0;
  else mp._deferredTileMutations = [];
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
    // v3.2.0/v3.5.0 深度共修与终局联机状态
    gunnerVehicleId: null,
    gunnerOwnerId: null,
    pendingGunnerSeat: null,
    pendingRiftInvite: null,
    activeRiftSync: null,
    pendingRealmInvite: null,
    pendingSpaceInvite: null,
    rttMs: 0,
    lastError: '',
    // 内部会话代次、连接、健康计时与延迟队列控制
    _sessionGen: _globalMpSessionGen,
    _boundGameSessionGen: null,
    _boundLoadRequestSeq: null,
    _ws: null,
    _wsBase: resolveCoopWsBase(),
    _wsBaseOverride: '',
    _fallbackTried: false,
    _lanOrigin: _cachedLanOrigin || '',
    _welcomed: false,
    _sendAcc: 0,
    _idleAcc: 0,
    _pingAcc: 0,
    _worldSyncAcc: 0,
    _lastReviveProgAt: 0,
    _lastSentSig: '',
    _lastApSig: '',
    _lastFacingDir: 'south',
    _localStrikeSeq: 0,
    _localStrikeProfile: '',
    _localHurtSeq: 0,
    _lastLocalStrikeObj: null,
    _lastLocalHurtObj: null,
    _appliedPatchSeq: 0,
    _appliedWelcomePatches: false,
    _appliedWelcomeSnapshot: false,
    _lastPatchSeq: 0,
    _reconnectAttempts: 0,
    _reconnectTimer: null,
    _stableTimer: null,
    _manualLeave: false,
    _applyingRemote: false,
    _deferredWorldSync: null,
    _awaitingGuestWorld: false,
    _deferredActions: [],
    _deferredTileMutations: [],
    _openedCrates: new Set(),
    _settledRiftLoot: new Set(),
    _participatedRifts: new Set(),
    _pendingRevives: new Map(),
    _riftParticipantsByRun: new Map(),
    _riftAuthoritativeState: new Map(),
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
  const normLayer = typeof p.layer === 'string' ? normalizeCoopLayer(p.layer, rp?.layer || 'surface') : (rp?.layer || 'surface');
  const nextFacingDir = (typeof p.facingDir === 'string' && ALLOWED_FACING_DIRS.has(p.facingDir))
    ? p.facingDir
    : CombatAnim.angleToCardinalDir(facing, rp?.facingDir || 'south');

  if (!rp) {
    rp = {
      id: p.playerId,
      playerId: p.playerId,
      name: sanitizeText(String(p.nickname || '仙友'), '仙友', 16),
      nickname: sanitizeText(String(p.nickname || '仙友'), '仙友', 16),
      color: typeof p.color === 'string' ? p.color : '#38f9d7',
      isHost: !!p.isHost,
      layer: normLayer,
      x: px,
      y: py,
      targetX: px,
      targetY: py,
      vx: Number(p.vx || 0),
      vy: Number(p.vy || 0),
      facing,
      facingDir: nextFacingDir,
      dir: angleToDir4(facing),
      anim: typeof p.anim === 'string' ? p.anim : 'idle',
      walkPhase: 0,
      hp: Number.isFinite(Number(p.hp)) ? Number(p.hp) : 100,
      maxHp: Math.max(1, Number.isFinite(Number(p.maxHp)) ? Number(p.maxHp) : 100),
      realm: Number(p.realm || 0),
      weapon: typeof p.weapon === 'string' ? p.weapon : 'sword',
      armor: typeof p.armor === 'string' ? p.armor : null,
      relic: typeof p.relic === 'string' ? p.relic : null,
      swordFlight: p.swordFlight === true && p.realm >= 4 && !p.downed && !p.vehicle,
      vehicle: p.vehicle || null,
      sneaking: !!p.sneaking,
      dashing: !!p.dashing,
      downed: !!p.downed,
      downedTimer: Number.isFinite(Number(p.downedTimer)) ? Math.max(0, Number(p.downedTimer)) : 0,
      reviveProgress: 0,
      comboCount: Math.max(0, Math.round(Number(p.comboCount || 0))),
      gunnerVehicleId: (typeof p.gunnerVehicleId === 'string' && p.gunnerVehicleId) ? p.gunnerVehicleId : null,
      gunnerOwnerId: (typeof p.gunnerOwnerId === 'string' && p.gunnerOwnerId) ? p.gunnerOwnerId : null,
      realmRunId: typeof p.realmRunId === 'string' ? p.realmRunId : '',
      realmNodeId: typeof p.realmNodeId === 'string' ? p.realmNodeId : '',
      appearance: null,
      _apSig: '',
      _strikeSeq: Math.max(0, Math.round(Number(p.strikeSeq || 0))),
      _hurtSeq: Math.max(0, Math.round(Number(p.hurtSeq || 0))),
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
    if (p.ap && typeof p.ap === 'object') {
      const sig = makeAppearanceSig(p.ap);
      if (sig) {
        rp._apSig = sig;
        rp.appearance = unpackAppearance(p.ap);
      }
    }
    if (!rp.appearance) {
      CharAppearance.ensureEntityAppearance(rp, { isPlayer: true });
    }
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
    if (typeof p.layer === 'string') rp.layer = normLayer;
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
    rp.facingDir = nextFacingDir;
    rp.dir = angleToDir4(facing);
    if (typeof p.anim === 'string') rp.anim = p.anim;
    if (Number.isFinite(Number(p.maxHp))) rp.maxHp = Math.max(1, Number(p.maxHp));
    let hurtTriggered = false;
    if (Number.isFinite(Number(p.hp))) {
      if (Number(p.hp) < rp.hp) {
        rp.hitFlash = 0.18;
        hurtTriggered = true;
      }
      rp.hp = Number(p.hp);
    }
    if (Number.isFinite(Number(p.hurtSeq))) {
      const nextHurtSeq = Math.max(0, Math.round(Number(p.hurtSeq)));
      if (nextHurtSeq > (rp._hurtSeq || 0)) {
        rp._hurtSeq = nextHurtSeq;
        rp.hitFlash = 0.18;
        hurtTriggered = true;
      }
    }
    if (hurtTriggered) {
      try {
        CombatAnim.triggerHurt(rp, { dir: rp.facingDir });
      } catch (_) {}
    }
    if (Number.isFinite(Number(p.strikeSeq))) {
      const nextStrikeSeq = Math.max(0, Math.round(Number(p.strikeSeq)));
      if (nextStrikeSeq > (rp._strikeSeq || 0)) {
        rp._strikeSeq = nextStrikeSeq;
        rp.swingTimer = 0.24;
        rp.swingMaxTimer = 0.24;
        rp.swingAngle = facing;
        rp.swingWeapon = typeof p.weapon === 'string' ? p.weapon : (rp.weapon || 'sword');
        try {
          CombatAnim.triggerStrike(rp, {
            profileId: (typeof p.strikeProfile === 'string' && p.strikeProfile) ? p.strikeProfile : undefined,
            dir: rp.facingDir,
            angle: facing,
            weaponId: rp.swingWeapon,
          });
        } catch (_) {}
      }
    }
    if (p.ap && typeof p.ap === 'object') {
      const sig = makeAppearanceSig(p.ap);
      if (sig && sig !== rp._apSig) {
        rp._apSig = sig;
        rp.appearance = unpackAppearance(p.ap);
      }
    } else if (!rp.appearance) {
      CharAppearance.ensureEntityAppearance(rp, { isPlayer: true });
    }
    if (Number.isFinite(Number(p.realm))) rp.realm = Number(p.realm);
    if (typeof p.weapon === 'string') rp.weapon = p.weapon;
    if (p.armor !== undefined) rp.armor = typeof p.armor === 'string' ? p.armor : null;
    if (p.relic !== undefined) rp.relic = typeof p.relic === 'string' ? p.relic : null;
    if (p.swordFlight !== undefined) rp.swordFlight = p.swordFlight === true;
    if (typeof p.realmRunId === 'string') rp.realmRunId = p.realmRunId;
    if (typeof p.realmNodeId === 'string') rp.realmNodeId = p.realmNodeId;
    rp.vehicle = p.vehicle || null;
    rp.sneaking = !!p.sneaking;
    if (p.downed !== undefined) {
      rp.downed = !!p.downed;
      if (!rp.downed) {
        rp.downedTimer = 0;
        rp.reviveProgress = 0;
      }
    }
    if (rp.downed || rp.vehicle || rp.realm < 4) rp.swordFlight = false;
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
      rp.dashTrail.push({ x: rp.x, y: rp.y, dir: rp.facingDir || 'south', alpha: 0.72 });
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
    leaveRoom(game, { silent: true });
    mp.lastError = '联机房间重连超时，已安全切回单人游玩';
    game?.toast?.('[联机] 联机重连超时，已自动切回单人模式（存档不受影响）', 'warn');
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

  const wsBase = (mp._wsBaseOverride && isApprovedCoopEndpoint(mp._wsBaseOverride, { trustConfig: true }))
    ? mp._wsBaseOverride
    : resolveCoopWsBase();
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
  if (game?.player?.appearance) {
    try {
      const compactAp = packAppearance(game.player.appearance);
      params.set('ap', JSON.stringify(compactAp));
    } catch (_) {}
  }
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
    const wasWelcomed = !!mp._welcomed;
    clearStableTimer(mp);
    mp._ws = null;
    mp.connected = false;
    mp.connecting = false;
    mp._welcomed = false;
    // v3.2.3 #27：断线时立即清退全部残留副驾炮手与本地远端炮手席位，立刻恢复自动炮塔开火！
    clearLocalGunnerState(mp);
    try { VehiclesMod.reconcileGunnerSeatsOnNetworkEvent?.(game, null); } catch (_) {}
    for (const v of getLocalVehiclesArray(game)) {
      if (v && v.gunnerPeerId && v.gunnerPeerId !== 'local' && v.gunnerPeerId !== mp.playerId) {
        v.gunnerPeerId = null;
        v.gunnerName = '';
      }
    }
    const code = evt?.code || 1000;
    if (mp._manualLeave || code === 1008 || isGameSessionInvalidated(game, mp)) {
      mp.active = false;
      mp.reconnecting = false;
      if (code === 1008) {
        leaveRoom(game, { silent: true });
        mp.lastError = '房间已满或被拒绝加入';
      }
      return;
    }
    // 非本地静态托管站首次同源 WS 在 welcome 前断开时，自动单次回退至官方 wss://coop.liuqinci.com
    if (!wasWelcomed && !mp._fallbackTried && !isLocalRuntimeHost() && mp._wsBase !== DEFAULT_PUBLIC_COOP_WS) {
      mp._fallbackTried = true;
      mp._wsBaseOverride = DEFAULT_PUBLIC_COOP_WS;
      openRoomSocket(game, mp, mp.roomCode, mp.nickname);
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
  if (!(mp._participatedRifts instanceof Set)) mp._participatedRifts = new Set();
  if (!(mp._pendingRevives instanceof Map)) mp._pendingRevives = new Map();
  if (!(mp._riftParticipantsByRun instanceof Map)) mp._riftParticipantsByRun = new Map();
  if (!(mp._riftAuthoritativeState instanceof Map)) mp._riftAuthoritativeState = new Map();
  if (mp.pendingGunnerSeat === undefined) mp.pendingGunnerSeat = null;
  if (!Array.isArray(mp._deferredActions)) mp._deferredActions = [];
  if (!Array.isArray(mp._deferredTileMutations)) mp._deferredTileMutations = [];
  if (!(game._settledRiftLootKeys instanceof Set)) game._settledRiftLootKeys = new Set();

  // 便捷实例方法挂载（同时兼容 Multiplayer.broadcastRiftLeave(game, ...) 与 game.multiplayer.broadcastRiftLeave(game, ...)）
  if (typeof mp.broadcastRiftLeave !== 'function') {
    mp.broadcastRiftLeave = (gOrRunId, runIdOrReason, reason) => {
      if (gOrRunId && typeof gOrRunId === 'object') return broadcastRiftLeave(gOrRunId, runIdOrReason, reason);
      return broadcastRiftLeave(game, gOrRunId, runIdOrReason);
    };
  }
  if (typeof mp.broadcastRiftJoin !== 'function') {
    mp.broadcastRiftJoin = (gOrRunId, runIdOrOpts, opts) => {
      if (gOrRunId && typeof gOrRunId === 'object') return broadcastRiftJoin(gOrRunId, runIdOrOpts, opts);
      return broadcastRiftJoin(game, gOrRunId, runIdOrOpts);
    };
  }
  if (typeof mp.broadcastTileMutation !== 'function') {
    mp.broadcastTileMutation = (gOrTx, txOrTy, tyOrTile, tileOrOpts, opts) => {
      if (gOrTx && typeof gOrTx === 'object' && !Array.isArray(gOrTx)) {
        return broadcastTileMutation(gOrTx, txOrTy, tyOrTile, tileOrOpts, opts);
      }
      return broadcastTileMutation(game, gOrTx, txOrTy, tyOrTile, tileOrOpts);
    };
  }

  // v3.5.0 权威命令总线与终局直发通道（绕过 _applyingRemote，允许暂停态控制/回执帧）
  mp.sendAuthorityAction = (kind, payload = {}, sendOpts = {}) => {
    if (!mp || !mp.connected || mp._awaitingGuestWorld || typeof kind !== 'string' || !kind) return false;
    if (isGameSessionInvalidated(game, mp)) {
      leaveRoom(game, { silent: true, skipRestore: true });
      return false;
    }
    const blockReason = getWorldMutationBlockReason(game);
    if (blockReason === 'title_or_stopped' || blockReason === 'loading') return false;
    const isAlwaysAllowed = Boolean(sendOpts?.allowWhilePaused)
      || kind === 'coop_rpc_req'
      || kind === 'coop_rpc_ack'
      || kind === 'coop_state_sync'
      || kind === 'host_snapshot'
      || kind === 'coop_drop_spawn'
      || kind === 'coop_drop_claim'
      || kind === 'coop_drop_claim_ack'
      || kind === 'enemy_sync'
      || kind === 'raid_announce'
      || kind.startsWith('realm_')
      || kind.startsWith('space_');
    if (blockReason === 'paused' && !isAlwaysAllowed) return false;

    const base = (payload && typeof payload === 'object') ? { ...payload } : {};
    const layer = normalizeCoopLayer(sendOpts?.layer || base.layer || game?.activeLayer || 'surface');
    base.layer = layer;
    const activeSeed = Number.isFinite(mp.worldSeed)
      ? mp.worldSeed
      : (Number.isFinite(Number(game?.worlds?.surface?.seed)) ? Math.round(Number(game.worlds.surface.seed)) : null);
    if (activeSeed !== null && base.worldSeed === undefined) base.worldSeed = activeSeed;
    if (mp.worldId && !base.worldId) base.worldId = mp.worldId;

    return sendWsJson(mp, {
      type: 'action',
      kind,
      layer,
      payload: base,
    });
  };
  mp.broadcastAction = (gOrKind, kindOrPayload, maybePayload) => {
    if (gOrKind && typeof gOrKind === 'object') {
      return broadcastAction(gOrKind, kindOrPayload, maybePayload);
    }
    return broadcastAction(game, gOrKind, kindOrPayload);
  };
  game._mpBroadcastAction = (kind, payload = {}, sendOpts = {}) => mp.sendAuthorityAction(kind, payload, sendOpts);

  try { NetAuthority.initNetAuthority(game); } catch (_) {}
  probeLocalLanOrigin(mp);

  if (typeof opts?.wsBase === 'string' && opts.wsBase.trim()) {
    const candidate = opts.wsBase.trim().replace(/\/+$/, '');
    if (isApprovedCoopEndpoint(candidate, { trustConfig: true })) {
      mp._wsBase = candidate;
      mp._wsBaseOverride = candidate;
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
      const layer = normalizeCoopLayer(hitLayer || game.activeLayer || 'surface');
      broadcastAction(game, 'enemy_hit', {
        enemyId: nid,
        netId: nid,
        typeId: String(enemy.typeId || enemy.kind || ''),
        x: Math.round(Number(enemy.x || 0)),
        y: Math.round(Number(enemy.y || 0)),
        dmg: Math.max(1, Math.round(Number(dealt || 0))),
        isCrit: !!meta?.isCrit,
        killed: !!meta?.killed || Number(enemy.hp) <= 0,
        ...((meta.scrollFire===1 || meta.scrollFire===2) && meta.fromPlayer && enemy.hp>0?{scrollFire:meta.scrollFire}:{}),
        layer,
      });
    };
  }

  // v3.2.3/v3.3.0 NEW P1 + #13：自动挂接地块权威变更回调（严格透传第 4 参 layer 或 opts，杜绝跨层覆盖！）
  if (typeof game.notifyTileMutation !== 'function') {
    game.notifyTileMutation = (tx, ty, tile = null, optsOrLayer = {}) => {
      const st = game.multiplayer;
      if (!st || !st.connected || st._applyingRemote) return false;
      return broadcastTileMutation(game, tx, ty, tile, optsOrLayer);
    };
  }

  return mp;
}

export function getInviteUrl(roomCode, opts = {}) {
  const code = normalizeRoomCode(String(roomCode || ''));
  let origin = INVITE_ORIGIN;

  if (typeof opts?.origin === 'string' && opts.origin.trim()) {
    try {
      const parsed = new URL(opts.origin.trim());
      if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') && !parsed.username && !parsed.password) {
        origin = `${parsed.protocol}//${parsed.host}`;
      }
    } catch (_) {}
  } else {
    const wsBase = (typeof opts?.wsBase === 'string' && opts.wsBase.trim())
      ? opts.wsBase.trim()
      : resolveCoopWsBase();
    let targetsOfficial = false;
    try {
      const parsedWs = new URL(wsBase);
      targetsOfficial = isOfficialCoopWsHost(parsedWs.hostname);
    } catch (_) {
      targetsOfficial = false;
    }

    if (targetsOfficial) {
      origin = INVITE_ORIGIN;
    } else if (typeof window !== 'undefined' && window.location) {
      const proto = String(window.location.protocol || '').toLowerCase();
      const hostname = String(window.location.hostname || '').toLowerCase();
      const lanCandidate = (typeof opts?.lanOrigin === 'string' && opts.lanOrigin.trim())
        ? opts.lanOrigin.trim().replace(/\/+$/, '')
        : _cachedLanOrigin;
      if (isLoopbackHost(hostname) && lanCandidate) {
        origin = lanCandidate;
      } else if (proto === 'http:' || proto === 'https:') {
        origin = String(window.location.origin || INVITE_ORIGIN).replace(/\/+$/, '');
      }
    }
  }

  if (!code) return origin;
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
  mp._fallbackTried = false;
  mp._wsBaseOverride = '';
  mp._appliedPatchSeq = 0;
  mp._appliedWelcomePatches = false;
  mp._appliedWelcomeSnapshot = false;
  mp._lastApSig = '';
  mp._openedCrates.clear();
  resetRemotePlayers(mp);

  const openRes = openRoomSocket(game, mp, roomCode, nick);
  const inviteUrl = getInviteUrl(roomCode, { wsBase: mp._wsBase, lanOrigin: mp._lanOrigin });
  if (openRes.ok) {
    game?.toast?.(`[联机] 已创建联机房间【${roomCode}】，分享链接即可邀好友同游！`, 'good');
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
    game?.toast?.(`[联机] ${reason}`, 'warn');
    return { ok: false, reason };
  }
  if (mp.active || mp._ws) {
    leaveRoom(game, { silent: true });
  }
  const nick = sanitizeText(nickname || mp.nickname || getSavedNickname(game), '御剑仙友', 16);
  saveNickname(nick);
  mp._reconnectAttempts = 0;
  mp._fallbackTried = false;
  mp._wsBaseOverride = '';
  mp._appliedPatchSeq = 0;
  mp._appliedWelcomePatches = false;
  mp._appliedWelcomeSnapshot = false;
  mp._lastApSig = '';
  mp._openedCrates.clear();
  resetRemotePlayers(mp);

  const openRes = openRoomSocket(game, mp, code, nick);
  const inviteUrl = getInviteUrl(code, { wsBase: mp._wsBase, lanOrigin: mp._lanOrigin });
  if (openRes.ok) {
    game?.toast?.(`[联机] 正在跃迁加入联机房间【${code}】...`, 'info');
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
  const wasIsolated = Boolean(stashed || game._coopSaveIsolated || game._inCoopIsolatedWorld || game._isCoopIsolatedWorld);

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
  clearLocalGunnerState(mp);
  mp.pendingRiftInvite = null;
  mp.activeRiftSync = null;
  mp.pendingRealmInvite = null;
  mp.pendingSpaceInvite = null;
  mp._fallbackTried = false;
  mp._wsBaseOverride = '';
  mp._appliedPatchSeq = 0;
  mp._lastPatchSeq = 0;
  mp._appliedWelcomePatches = false;
  mp._appliedWelcomeSnapshot = false;
  mp._lastApSig = '';
  NetAuthority.cancelGuestRequests(game);
  if (prevCode) game._netAuthority = null;
  mp._openedCrates?.clear?.();
  mp._settledRiftLoot?.clear?.();
  mp._participatedRifts?.clear?.();
  mp._pendingRevives?.clear?.();
  mp._riftParticipantsByRun?.clear?.();
  mp._riftAuthoritativeState?.clear?.();
  try { VehiclesMod.reconcileGunnerSeatsOnNetworkEvent?.(game, null); } catch (_) {}
  for (const v of getLocalVehiclesArray(game)) {
    if (v && v.gunnerPeerId) {
      v.gunnerPeerId = null;
      v.gunnerName = '';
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

  let restoredSolo = false;
  if (canRestoreSolo) {
    if (typeof game.exitCoopWorld === 'function') {
      try {
        restoredSolo = game.exitCoopWorld(mp, opts)?.restored === true;
      } catch (err) {
        console.error('[LingShu leaveRoom]', err);
      }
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
      restoredSolo = true;
    }
  }
  if (restoredSolo || !canRestoreSolo) mp._stashedSoloState = null;
  NetAuthority.ensureNetAuthorityState(game);
  if (game && typeof game === 'object') {
    game._inCoopIsolatedWorld = false;
    game._isCoopIsolatedWorld = false;
    game._coopSaveIsolated = wasIsolated && !restoredSolo;
    game.isHost = true;
    game._suppressGuestIndependentSpawns = false;
    game._coopWorldId = '';
    game._coopRoomCode = null;
    game._coopMpSessionGen = null;
    game._coopHumbleStart = undefined;
  }

  if (prevCode && !opts?.silent) {
    const message = game._coopSaveIsolated ? '当前世界将保留单人存档保护' : '已回到单人模式';
    game?.toast?.(`[联机] 已离开联机房间【${prevCode}】，${message}`, 'info');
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

// 内部联机控制回执发送器（供 revive_ack / gunner_seat_ack 在入站回执与暂停态下直发，不触发远端动作回声）
function sendCoopControlAction(game, mp, kind, payload = {}) {
  if (!mp || !mp.connected || typeof kind !== 'string' || !kind) return false;
  if (isGameSessionInvalidated(game, mp)) {
    leaveRoom(game, { silent: true, skipRestore: true });
    return false;
  }
  const blockReason = getWorldMutationBlockReason(game);
  if (blockReason === 'title_or_stopped' || blockReason === 'loading') return false;

  const base = (payload && typeof payload === 'object') ? { ...payload } : {};
  const layer = (typeof base.layer === 'string' && base.layer) ? base.layer : (game?.activeLayer || 'surface');
  base.layer = layer;
  const activeSeed = Number.isFinite(mp.worldSeed)
    ? mp.worldSeed
    : (Number.isFinite(Number(game?.worlds?.surface?.seed)) ? Math.round(Number(game.worlds.surface.seed)) : null);
  if (activeSeed !== null && base.worldSeed === undefined) base.worldSeed = activeSeed;
  if (mp.worldId && !base.worldId) base.worldId = mp.worldId;

  return sendWsJson(mp, {
    type: 'action',
    kind,
    payload: base,
  });
}

export function broadcastAction(game, kind, payload = {}) {
  const mp = game?.multiplayer;
  // 单人离线、正在回放远端事件、或处于读档/标题页时静默返回 false（绝不报错、绝不回声！）
  if (!mp || !mp.connected || mp._applyingRemote) return false;
  if (isGameSessionInvalidated(game, mp)) {
    leaveRoom(game, { silent: true, skipRestore: true });
    return false;
  }
  const blockReason = getWorldMutationBlockReason(game);
  if (typeof kind !== 'string' || !kind || (mp._awaitingGuestWorld && kind !== 'chat_bubble')) return false;
  const allowWhilePaused = (kind === 'tile_mutate' && mp.isHost && mp._processingHostCommand)
    || kind === 'chat_bubble'
    || kind === 'revive_ack'
    || kind === 'gunner_seat_ack'
    || kind === 'vehicle_gunner_leave'
    || kind === 'coop_rpc_req'
    || kind === 'coop_rpc_ack'
    || kind === 'coop_state_sync'
    || kind === 'host_snapshot'
    || kind === 'coop_drop_spawn'
    || kind === 'coop_drop_claim'
    || kind === 'coop_drop_claim_ack'
    || kind === 'enemy_sync'
    || kind === 'raid_announce'
    || kind.startsWith('realm_')
    || kind.startsWith('space_');
  if (blockReason === 'title_or_stopped' || blockReason === 'loading') return false;
  if (blockReason === 'paused' && !allowWhilePaused) return false;

  const base = (payload && typeof payload === 'object') ? { ...payload } : {};
  const layer = normalizeCoopLayer(base.layer || game?.activeLayer || 'surface');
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
  const layer = payload.layer || 'surface';
  const w = ALLOWED_WORLD_LAYERS.has(layer) && getWorldForLayer(game, layer);
  const tx = Number(payload.tx), ty = Number(payload.ty);
  if (!w || !Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) return false;
  const bId = sanitizeText(String(payload.buildingId || payload.bId || payload.id || ''), '', 40);
  const anchor = WorldMod.getBuildingAnchorTile(w, tx, ty);
  if (payload.removed) {
    if (!anchor) return true; // 已经收到完整的地块移除包
    if (anchor.building?.townOwned) return false;
    if (bId && anchor.building.id !== bId) return false;
    return WorldMod.removeMultiTileBuilding(w, tx, ty).ok;
  }
  if (!bId) return false;
  const isBlueprint = payload.asBlueprint === true || payload.blueprint === true;
  if (!anchor) {
    const placed = WorldMod.placeMultiTileBuilding(w, tx, ty, bId, {
      dir: Math.round(Number(payload.dir || 0)) & 3,
      recipeIdx: 0,
      builtByCoop: actorId,
      playerBuilt: true,
      ...(isBlueprint ? { blueprint: true, buildProgress: 0 } : {}),
    });
    if (placed.ok && placed.tiles.length > 1) rememberFootprint(placed.tiles);
    return placed.ok;
  }
  if (anchor.building.id !== bId || anchor.x !== tx || anchor.y !== ty) return false;
  if (anchor.building.blueprint && !isBlueprint) {
    delete anchor.building.blueprint;
    delete anchor.building.buildProgress;
    anchor.building.hp = anchor.building.maxHp;
    WorldMod.markTileDirty(w, anchor);
  }
  return true;
}

function applyTileMinePatch(game, payload, byHost) {
  const w = getWorldForLayer(game, payload.layer || 'surface');
  const tx = Math.round(Number(payload.tx));
  const ty = Math.round(Number(payload.ty));
  if (!w || !Number.isFinite(tx) || !Number.isFinite(ty)) return false;
  const tile = WorldMod.getTile?.(w, tx, ty, false);
  if (!tile) return false;
  const cleared = payload.cleared !== false;
  if (!byHost && w===game.worlds?.surface && FELLABLE_TREE_TYPES.has(tile.resource?.type)) return false;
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

function resolveExplicitTileLayer(optsOrLayer, tile = null, fallback = 'surface') {
  const fromOpts = (typeof optsOrLayer === 'string')
    ? optsOrLayer
    : (optsOrLayer && typeof optsOrLayer === 'object' ? optsOrLayer.layer : null);
  const candidate = fromOpts || tile?._layer || tile?.layer || fallback;
  return (typeof candidate === 'string' && ALLOWED_WORLD_LAYERS.has(candidate)) ? candidate : 'surface';
}

function buildTileMutateEntry(game, tx, ty, tile = null, layer = 'surface', reason = '') {
  const safeTx = Math.floor(Number(tx));
  const safeTy = Math.floor(Number(ty));
  if (!Number.isSafeInteger(safeTx) || !Number.isSafeInteger(safeTy)) return null;
  const safeLayer = resolveExplicitTileLayer(layer, tile, 'surface');
  const w = (game?.worlds && typeof game.worlds === 'object') ? (game.worlds[safeLayer] || null) : null;
  const tileObj = (tile && typeof tile === 'object') ? tile : (w ? WorldMod.getTile?.(w, safeTx, safeTy, false) : null);
  if (!tileObj) return null;
  const snap = typeof WorldMod.snapshotTile === 'function' ? WorldMod.snapshotTile(tileObj) : null;
  if (!snap || typeof snap !== 'object') return null;
  const entry = { tx: safeTx, ty: safeTy, layer: safeLayer };
  for (const key of TILE_MUTATE_PATCH_KEYS) {
    if (Object.prototype.hasOwnProperty.call(snap, key) && snap[key] !== undefined) {
      entry[key] = snap[key];
    }
  }
  // 补齐 v3.7/v3.8 农牧/要塞扩展字段（snapshotTile 可能省略）
  if (entry.moisture === undefined && Number.isFinite(Number(tileObj.moisture)) && (tileObj.tilled || tileObj.crop || tileObj.moisture > 0)) {
    entry.moisture = Math.round(Number(tileObj.moisture) * 1000) / 1000;
  }
  if (entry.soilQuality === undefined && typeof tileObj.soilQuality === 'string' && tileObj.soilQuality !== 'normal') {
    entry.soilQuality = tileObj.soilQuality;
  }
  if (entry.fertType === undefined && typeof tileObj.fertType === 'string' && tileObj.fertType) {
    entry.fertType = tileObj.fertType;
  }
  if (entry.cycleId === undefined && Number.isSafeInteger(tileObj.cycleId) && tileObj.cycleId > 1) {
    entry.cycleId = tileObj.cycleId;
  }
  if (entry.draining === undefined && tileObj.draining === true) entry.draining = true;
  if (entry.engraving === undefined && typeof tileObj.engraving === 'string' && tileObj.engraving) {
    entry.engraving = tileObj.engraving;
    if (tileObj.smoothed) entry.smoothed = true;
    if (Number.isFinite(Number(tileObj.beauty))) entry.beauty = Number(tileObj.beauty);
  }
  if (entry.ruin === undefined && tileObj.ruin?.looted) entry.ruin = { ...tileObj.ruin };
  // 快照会省略已删除的尺寸；联机补丁必须明确清空接收端的旧值。
  entry.bWidth = snap.building ? (snap.bWidth ?? tileObj.bWidth ?? snap.building.bWidth ?? null) : null;
  entry.bHeight = snap.building ? (snap.bHeight ?? tileObj.bHeight ?? snap.building.bHeight ?? null) : null;
  entry.buildingPartOf = snap.buildingPartOf ?? null;
  if (reason) {
    const cleanReason = sanitizeText(String(reason), '', 32);
    if (cleanReason) entry.reason = cleanReason;
  }
  return entry;
}

function footprintSize(tile) {
  const def = WorldMod.getBuildingSize(tile.building.id);
  const w = tile.bWidth ?? tile.building.bWidth ?? def.w;
  const h = tile.bHeight ?? tile.building.bHeight ?? def.h;
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || w > 8 || h < 1 || h > 8) return null;
  return { w, h };
}

// 逐格通知与整批通知共用同一发送路径。主格或任一副格都能发出整座建筑。
const knownFootprints = new WeakMap();
function rememberFootprint(cells) {
  for (const cell of cells) {
    if (cell.building || cell.buildingPartOf) knownFootprints.set(cell, cells);
    else knownFootprints.delete(cell);
  }
}

function getOutgoingFootprint(world, cell, x = cell.x, y = cell.y) {
  if (!world || !cell) return null;
  if (!cell.building && !cell.buildingPartOf) {
    const previous = knownFootprints.get(cell);
    if (previous && previous.every(t => !t.building && !t.buildingPartOf)) return previous;
    return null;
  }
  // 调用方可能传入 snapshotTile 的副本。按坐标反查，不能拿副本与世界格做引用比较。
  const anchor = WorldMod.getBuildingAnchorTile(world, x, y);
  if (!anchor) return [];
  const size = footprintSize(anchor);
  if (!size) return [];
  if (size.w * size.h === 1) return null;
  const cells = [];
  for (let dy = 0; dy < size.h; dy++) {
    for (let dx = 0; dx < size.w; dx++) {
      const part = WorldMod.getTile(world, anchor.x + dx, anchor.y + dy, false);
      if (!part || WorldMod.getBuildingAnchorTile(world, part) !== anchor ||
          (part !== anchor && part.buildingPartOf?.id !== anchor.building.id)) return [];
      cells.push(part);
    }
  }
  return cells;
}

// 入房前就已存在的建筑也会先被本地清除，随后才逐格上报。预存其占地以同步拆除。
function rememberExistingFootprints(game) {
  for (const world of [game.worlds?.surface, game.worlds?.cavern, game.worlds?.cavern_z2, game.worlds?.cavern_z3]) {
    if (!world) continue;
    WorldMod.forEachBuildingTile(world, anchor => {
      const cells = getOutgoingFootprint(world, anchor);
      if (cells?.length) rememberFootprint(cells);
    });
  }
}

// 同一事件内，旧版调用者仍会逐格通知。只合并已经随同一占地包发出的相同快照。
function rememberFootprintSend(mp, cells, entries) {
  if (!mp._sentFootprintCells) {
    mp._sentFootprintCells = new WeakMap();
    queueMicrotask(() => { mp._sentFootprintCells = null; });
  }
  rememberFootprint(cells);
  for (let i = 0; i < cells.length; i++) {
    mp._sentFootprintCells.set(cells[i], JSON.stringify(entries[i]));
  }
}

export function broadcastTileMutation(game, tx, ty = null, tile = null, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected || mp._applyingRemote) return false;
  const batch = Array.isArray(tx);
  const options = (batch ? ty : opts) || {};
  const defaultLayer = resolveExplicitTileLayer(options, batch ? null : tile, 'surface');
  const reason = sanitizeText(String(options.reason || ''), '', 32);
  const items = batch ? tx : [{ tx, ty, tile, layer: defaultLayer }];
  const byLayer = new Map();
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const x = item.tx ?? item.x, y = item.ty ?? item.y;
    const layer = resolveExplicitTileLayer(item.layer, item.tile || item, defaultLayer);
    const world = getWorldForLayer(game, layer);
    const cell = item.tile || (batch ? item : WorldMod.getTile(world, x, y, false));
    if (!cell) continue;
    let bucket = byLayer.get(layer);
    if (!bucket) {
      bucket = { groups: [], seen: new Set() };
      byLayer.set(layer, bucket);
    }
    const key = `${x},${y}`;
    if (bucket.seen.has(key)) continue;
    const entry = buildTileMutateEntry(game, x, y, cell, layer, item.reason || reason);
    if (!entry) continue;
    if (!batch && mp._sentFootprintCells && mp._sentFootprintCells.get(cell) === JSON.stringify(entry)) return true;
    const cells = options.footprint || getOutgoingFootprint(world, cell, x, y);
    if (!cells) {
      bucket.groups.push({ entries: [entry] });
      bucket.seen.add(key);
      continue;
    }
    if (!cells.length || cells.length > MAX_TILE_MUTATE_BATCH) return false;
    const entries = cells.map(t => buildTileMutateEntry(game, t.x, t.y, t, layer, item.reason || reason));
    if (entries.some(e => !e)) return false;
    for (const t of cells) bucket.seen.add(`${t.x},${t.y}`);
    bucket.groups.push({ entries, cells });
  }

  let sentAny = false;
  for (const [layer, bucket] of byLayer) {
    let tiles = [];
    const flush = (batchReason = reason) => {
      const payload = !batch && tiles.length === 1
        ? tiles[0]
        : { layer, tiles, ...(batchReason ? { reason: batchReason } : {}) };
      if (!broadcastAction(game, 'tile_mutate', payload)) return false;
      sentAny = true;
      tiles = [];
      return true;
    };
    for (const { entries, cells } of bucket.groups) {
      // 独立发送整座建筑（上限 8×8）。即使旧房间服过滤宽高，矩形边界仍可恢复。
      if (tiles.length && (cells || tiles.length + entries.length > MAX_TILE_MUTATE_BATCH) && !flush()) return false;
      tiles.push(...entries);
      if (cells) {
        if (!flush(reason || 'building_footprint')) return false;
        rememberFootprintSend(mp, cells, entries);
      }
    }
    if (tiles.length && !flush()) return false;
  }
  return sentAny;
}

// 先校验整包和所有锚点，再动世界。房间服旧版仅转发 building，且重连时按格回放，
// 因而也接受单个主格，并由配置尺寸还原副格。不能将旧版副格的 building:null 误作拆除。
function prepareTileMutations(world, entries, layer, isFootprint) {
  const cells = new Map();
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || (entry.layer && entry.layer !== layer)) return null;
    const tx = entry.tx ?? entry.x, ty = entry.ty ?? entry.y;
    if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) return null;
    const key = `${tx},${ty}`;
    if (cells.has(key)) return null;
    const patch = {};
    for (const field of TILE_MUTATE_PATCH_KEYS) {
      if (Object.hasOwn(entry, field) && entry[field] !== undefined) patch[field] = entry[field];
    }
    if (!Object.keys(patch).length || !WorldMod.isValidModifiedTilesContainer([[tx, ty, patch]])) return null;
    if (patch.overhead !== undefined && typeof patch.overhead !== 'boolean') return null;
    if (patch.resource != null && (typeof patch.resource !== 'object' || Array.isArray(patch.resource))) return null;
    if (patch.building === null && (patch.bWidth != null || patch.bHeight != null)) return null;
    if (patch.building != null) {
      const b = patch.building;
      if (typeof b !== 'object' || Array.isArray(b) || typeof b.id !== 'string' || !b.id || patch.buildingPartOf) return null;
      if (isFootprint && entry === entries[0] && entries.length > 1 && patch.bWidth == null && b.bWidth == null) {
        // 发包按行排列，首格是锚点，末格是右下角。逐格重放时仍使用配置尺寸。
        const last = entries[entries.length - 1];
        if (!Number.isSafeInteger(last?.tx) || !Number.isSafeInteger(last?.ty)) return null;
        patch.bWidth = last.tx - tx + 1;
        patch.bHeight = last.ty - ty + 1;
        if (patch.bWidth * patch.bHeight !== entries.length) return null;
      }
      const size = footprintSize(patch);
      if (!size || (b.bWidth != null && b.bWidth !== size.w) || (b.bHeight != null && b.bHeight !== size.h)) return null;
      patch.bWidth = size.w;
      patch.bHeight = size.h;
      patch.building = { ...b, bWidth: size.w, bHeight: size.h };
      patch.buildingPartOf = null;
    }
    cells.set(key, { tx, ty, patch });
  }

  for (const { tx, ty, patch } of cells.values()) {
    if (!patch.building) continue;
    for (let dy = 0; dy < patch.bHeight; dy++) {
      for (let dx = 0; dx < patch.bWidth; dx++) {
        if (!dx && !dy) continue;
        const key = `${tx + dx},${ty + dy}`;
        let part = cells.get(key);
        if (!part) {
          if (entries.length > 1) return null;
          part = { tx: tx + dx, ty: ty + dy, patch: {} };
          cells.set(key, part);
        }
        const bp = part.patch.buildingPartOf;
        if (part.patch.building || part.patch.bWidth != null || part.patch.bHeight != null || bp === null ||
            (bp && (bp.ox !== tx || bp.oy !== ty || bp.id !== patch.building.id))) return null;
        part.patch.building = null;
        part.patch.buildingPartOf = { ox: tx, oy: ty, id: patch.building.id };
      }
    }
  }

  for (const cell of cells.values()) {
    const { tx, ty, patch } = cell;
    if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) return null;
    const bp = patch.buildingPartOf;
    if (bp) {
      const anchor = cells.get(`${bp.ox},${bp.oy}`)?.patch || WorldMod.getTile(world, bp.ox, bp.oy, false);
      if (anchor?.building?.id !== bp.id || (tx === bp.ox && ty === bp.oy)) return null;
      const size = footprintSize(anchor);
      if (!size || tx < bp.ox || ty < bp.oy || tx >= bp.ox + size.w || ty >= bp.oy + size.h) return null;
    }
    cell.tile = WorldMod.getTile(world, tx, ty, true);
    if (!cell.tile) return null;
    if (patch.building === null && patch.buildingPartOf === undefined && cell.tile.buildingPartOf &&
        !WorldMod.getBuildingAnchorTile(world, cell.tile)) patch.buildingPartOf = null;
  }
  return cells;
}

function applyTileMutatePatch(game, payload, msgLayer, byHost, live=false) {
  if (!game || !payload || typeof payload !== 'object') return false;
  const layer = payload.layer || msgLayer || 'surface';
  const world = ALLOWED_WORLD_LAYERS.has(layer) && getWorldForLayer(game, layer);
  const entries = Array.isArray(payload.tiles) ? payload.tiles : [payload];
  if (!world || !entries.length || entries.length > 256) return false;
  const cells = prepareTileMutations(world, entries, layer, payload.reason === 'building_footprint');
  if (!cells) return false;
  // 地表林木统一经砍伐指令结算。旧采掘消息、暂停队列和重入时的房间补丁均不得绕开。
  if (layer==='surface' && !byHost) for (const {tile,patch} of cells.values()) {
    if (patch.resource!==undefined && (FELLABLE_TREE_TYPES.has(tile.resource?.type) ||
        FELLABLE_TREE_TYPES.has(patch.resource?.type))) return false;
  }
  const cue=live && byHost && layer==='surface' && entries.length===1 ? entries[0].reason : '';

  // 结构字段集中提交，避免 applyTileMutation 每写入一个副格都扫描全图。
  let topologyChanged = false;
  world._suppressMultiBlockAutoRecompute = (world._suppressMultiBlockAutoRecompute || 0) + 1;
  try {
    for (const { tile, patch } of cells.values()) {
      const old = tile.building;
      const prev = tile.buildingPartOf;
      const next = patch.buildingPartOf;
      if ((old && patch.building !== undefined &&
          (old.id !== patch.building?.id || tile.bWidth !== patch.bWidth || tile.bHeight !== patch.bHeight)) ||
          (prev && next !== undefined && (next?.ox !== prev.ox || next?.oy !== prev.oy || next?.id !== prev.id))) {
        WorldMod.removeMultiTileBuilding(world, tile.x, tile.y, { skipRecompute: true });
        topologyChanged = true;
      }
    }
    for (const { tile, tx, ty, patch } of cells.values()) {
      const { building, bWidth, bHeight, buildingPartOf, ...terrain } = patch;
      if(layer==='surface' && building?.id==='arrow_turret'){
        // 装匣只能由主机扣款或符带投料，常规地块消息不得覆盖弹药。
        const previous=tile.building;
        building.boltStock=previous?.id==='arrow_turret'?previous.boltStock||0:0;
      }
      if (cue && FELLABLE_TREE_TYPES.has(tile.resource?.type)) {
        if ((cue==='fell_east' || cue==='fell_west') && terrain.resource===null)
          EntitiesMod.showFallingTree(game,tile,cue==='fell_west'?-1:1);
        if ((cue==='cut_east' || cue==='cut_west') && terrain.resource?.type===tile.resource.type) {
          tile._cutFace=cue==='cut_west'?-1:1;
          tile._chopShake=.24;
        }
      }
      if (Object.keys(terrain).length) WorldMod.applyTileMutation(world, tx, ty, terrain);
      // 同步 v3.7/v3.8 农牧/要塞扩展字段
      if (Number.isFinite(Number(terrain.moisture))) {
        tile.moisture = clamp(Number(terrain.moisture), 0, 1);
        tile.lastMoisture = tile.moisture;
      }
      if (typeof terrain.soilQuality === 'string') tile.soilQuality = terrain.soilQuality;
      if (typeof terrain.fertType === 'string') {
        tile.fertType = terrain.fertType;
        if (terrain.fertType) tile.fertilized = true;
      }
      if (Number.isSafeInteger(terrain.cycleId) && terrain.cycleId > 0) tile.cycleId = terrain.cycleId;
      if (typeof terrain.draining === 'boolean') tile.draining = terrain.draining;
      if (typeof terrain.engraving === 'string') tile.engraving = terrain.engraving;
      if (typeof terrain.smoothed === 'boolean') tile.smoothed = terrain.smoothed;
      if (Number.isFinite(Number(terrain.beauty))) tile.beauty = Number(terrain.beauty);
      if (terrain.ruin && typeof terrain.ruin === 'object') tile.ruin = { ...terrain.ruin };
      if (building === undefined && buildingPartOf === undefined && bWidth === undefined && bHeight === undefined) {
        WorldMod.markTileDirty(world, tile);
        continue;
      }
      if (building !== undefined) {
        if (building?.id !== tile.building?.id || !!building?.blueprint !== !!tile.building?.blueprint) topologyChanged = true;
        tile.building = building;
      }
      if (buildingPartOf !== undefined) {
        if (buildingPartOf && !tile.buildingPartOf) topologyChanged = true;
        tile.buildingPartOf = buildingPartOf && { ...buildingPartOf };
      }
      if (bWidth != null) tile.bWidth = bWidth;
      else if (bWidth === null || !tile.building) delete tile.bWidth;
      if (bHeight != null) tile.bHeight = bHeight;
      else if (bHeight === null || !tile.building) delete tile.bHeight;
      WorldMod.markTileDirty(world, tile);
    }
  } finally {
    world._suppressMultiBlockAutoRecompute--;
  }
  if (topologyChanged || world._multiBlockDirty) WorldMod.recomputeMultiBlockStructures(world);
  for (const { tile } of cells.values()) {
    if (tile.building && (tile.bWidth > 1 || tile.bHeight > 1)) {
      const footprint = getOutgoingFootprint(world, tile);
      if (footprint?.length) rememberFootprint(footprint);
    } else if (!tile.buildingPartOf) {
      knownFootprints.delete(tile);
    }
  }
  return true;
}

// #13 立即回放暂停期间暂存的地块变更队列（严格校验同会话代次）
export function flushDeferredTileMutations(game) {
  const mp = game?.multiplayer;
  if (!mp || !Array.isArray(mp._deferredTileMutations) || mp._deferredTileMutations.length === 0) return 0;
  const blockReason = getWorldMutationBlockReason(game);
  if (blockReason === 'title_or_stopped' || blockReason === 'loading') {
    mp._deferredTileMutations.length = 0;
    return 0;
  }
  const queue = mp._deferredTileMutations.splice(0, mp._deferredTileMutations.length);
  let replayed = 0;
  const prevApplying = mp._applyingRemote;
  mp._applyingRemote = true;
  try {
    for (const item of queue) {
      if (!item || item.gen !== mp._sessionGen || !item.msg) continue;
      const p = (item.msg.payload && typeof item.msg.payload === 'object') ? item.msg.payload : {};
      if (!verifyActionWorldIdentity(game, mp, p)) continue;
      if (applyTileMutatePatch(game, p, item.msg.layer || null, isHostTrustedAction(mp,item.msg), true)) {
        replayed += 1;
      }
    }
  } finally {
    mp._applyingRemote = prevApplying;
  }
  return replayed;
}

// #24 共享 (runId, playerId) 秘境结算幂等键工具（与 expeditions.js 本地结算共享同一去重集合，杜绝双份奖励）
export function makeRiftLootSettlementKey(runId, playerId = 'local') {
  const rid = sanitizeText(String(runId || ''), '', 64);
  if (!rid) return '';
  const pid = sanitizeText(String(playerId || 'local'), 'local', 64) || 'local';
  return `${rid}::${pid}`;
}

export function hasRiftLootSettled(game, runId, playerId = null) {
  const mp = game?.multiplayer;
  const rid = sanitizeText(String(runId || ''), '', 64);
  if (!rid) return false;
  const pid = sanitizeText(String(playerId || mp?.playerId || 'local'), 'local', 64) || 'local';
  const pairKey = makeRiftLootSettlementKey(rid, pid);
  if (mp?._settledRiftLoot instanceof Set && (mp._settledRiftLoot.has(pairKey) || mp._settledRiftLoot.has(rid))) {
    return true;
  }
  if (game?._settledRiftLootKeys instanceof Set && (game._settledRiftLootKeys.has(pairKey) || game._settledRiftLootKeys.has(rid))) {
    return true;
  }
  const exp = game?.expeditions;
  if (exp && typeof exp === 'object') {
    if (exp._settledLootKeys instanceof Set && (exp._settledLootKeys.has(pairKey) || exp._settledLootKeys.has(rid))) {
      return true;
    }
    if (exp.settledLootRunId === rid || exp.lootSettledRunId === rid) {
      return true;
    }
  }
  return false;
}

export function claimRiftLootSettlement(game, runId, playerId = null) {
  const mp = game?.multiplayer;
  const rid = sanitizeText(String(runId || ''), '', 64);
  if (!rid) return false;
  const pid = sanitizeText(String(playerId || mp?.playerId || 'local'), 'local', 64) || 'local';
  if (hasRiftLootSettled(game, rid, pid)) return false;
  const pairKey = makeRiftLootSettlementKey(rid, pid);
  if (mp) {
    if (!(mp._settledRiftLoot instanceof Set)) mp._settledRiftLoot = new Set();
    mp._settledRiftLoot.add(pairKey);
    mp._settledRiftLoot.add(rid);
  }
  if (game && typeof game === 'object') {
    if (!(game._settledRiftLootKeys instanceof Set)) game._settledRiftLootKeys = new Set();
    game._settledRiftLootKeys.add(pairKey);
    game._settledRiftLootKeys.add(rid);
    if (game.expeditions && typeof game.expeditions === 'object') {
      if (!(game.expeditions._settledLootKeys instanceof Set)) game.expeditions._settledLootKeys = new Set();
      game.expeditions._settledLootKeys.add(pairKey);
      game.expeditions._settledLootKeys.add(rid);
    }
  }
  return true;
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

  let appliedSeq = Math.max(0, Math.floor(Number(mp._appliedPatchSeq) || 0));

  // 1) 优先应用房主全量增量快照 latestSnapshot（若 patchSeq 更新或首次入房未水合）
  const latestSnap = worldMeta.latestSnapshot;
  if (!mp.isHost && latestSnap && typeof latestSnap === 'object') {
    const snapSeq = Math.max(0, Math.floor(Number(latestSnap.patchSeq ?? latestSnap.snapshotPatchSeq ?? 0)));
    if (!mp._appliedWelcomeSnapshot || snapSeq > appliedSeq) {
      try {
        const res = NetAuthority.applyGuestFullSnapshot(game, latestSnap);
        if (res?.ok) {
          appliedSeq = Math.max(appliedSeq, snapSeq, Number(res.patchSeq) || 0);
          mp._appliedWelcomeSnapshot = true;
        }
      } catch (_) {}
    }
    delete worldMeta.latestSnapshot;
    if (mp.worldMeta && mp.worldMeta !== worldMeta) delete mp.worldMeta.latestSnapshot;
  }

  // 2) 若 worldMeta 携带缓存的共享通道或金库，水合至客机并消费
  if (!mp.isHost && (worldMeta.channels || worldMeta.coopTreasury)) {
    try {
      NetAuthority.handleIncomingStateSync(game, {
        playerId: mp.hostId || '',
        payload: {
          ...(worldMeta.channels ? { channels: worldMeta.channels } : {}),
          ...(worldMeta.coopTreasury ? { coopTreasury: worldMeta.coopTreasury } : {}),
        },
      });
    } catch (_) {}
    delete worldMeta.channels;
    delete worldMeta.coopTreasury;
    if (mp.worldMeta && mp.worldMeta !== worldMeta) {
      delete mp.worldMeta.channels;
      delete mp.worldMeta.coopTreasury;
    }
  }

  // 3) 仅重放 seq > _appliedPatchSeq 的增量地块补丁（无序号旧补丁每次入房最多应用一次），应用后立刻清空防 12s world_sync 反复复活已拆建筑/已收作物！
  if (Array.isArray(worldMeta.tilePatches) && worldMeta.tilePatches.length > 0) {
    let maxSeenSeq = appliedSeq;
    for (const rec of worldMeta.tilePatches) {
      if (!rec || !rec.payload) continue;
      const recSeq = Math.max(0, Math.floor(Number(rec.seq ?? rec.patchSeq ?? rec.payload?.patchSeq ?? 0)));
      if (recSeq > 0) {
        if (recSeq <= appliedSeq) continue;
        maxSeenSeq = Math.max(maxSeenSeq, recSeq);
      } else if (mp._appliedWelcomePatches) {
        continue;
      }
      if (rec.kind === 'build') applyTileBuildPatch(game, rec.payload, 'room_sync');
      else if (rec.kind === 'mine') applyTileMinePatch(game, rec.payload, rec.byHost!==false);
      else if (rec.kind === 'tile_mutate') applyTileMutatePatch(game, rec.payload, null, rec.byHost!==false);
    }
    appliedSeq = Math.max(appliedSeq, maxSeenSeq);
    mp._appliedWelcomePatches = true;
    worldMeta.tilePatches = [];
    if (mp.worldMeta && mp.worldMeta !== worldMeta) {
      mp.worldMeta.tilePatches = [];
    }
  }

  const metaPatchSeq = Math.max(0, Math.floor(Number(worldMeta.patchSeq) || 0));
  mp._appliedPatchSeq = appliedSeq;
  mp._lastPatchSeq = Math.max(Number(mp._lastPatchSeq) || 0, appliedSeq, metaPatchSeq);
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
  game._coopSaveIsolated = true;
  game.isHost = false;
  game._suppressGuestIndependentSpawns = true;

  if (worldRebuilt) {
    mp._appliedPatchSeq = 0;
    mp._appliedWelcomePatches = false;
    mp._appliedWelcomeSnapshot = false;
  }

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

function isHostTrustedAction(mp, msg, allowServerReject = false) {
  if (!mp || !msg) return false;
  if (!mp.hostId) return true;
  if (msg.playerId === mp.hostId) return true;
  if (allowServerReject && msg.playerId === 'server' && msg.payload?.ok === false) return true;
  return false;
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
    // P0-01：暂停态下仍丢弃 enemy_hit 等破坏性战斗伤害，绝不在取消暂停后回溯扣血！
    // #13：暂停态收到的 tile_mutate 入队 _deferredTileMutations，解停即回放绝不丢弃地形同步！
    // #26/#27/v3.5：严禁丢弃 RPC 回执/状态同步/掉落确认/终局同步/救援与炮位握手事件！
    if (kind === 'world_sync') {
      if (!fromDeferred) {
        mp._deferredWorldSync = { gen: mp._sessionGen, msg };
      }
      return;
    }
    if (kind === 'tile_mutate') {
      if (!fromDeferred) {
        if (!Array.isArray(mp._deferredTileMutations)) mp._deferredTileMutations = [];
        mp._deferredTileMutations.push({ gen: mp._sessionGen, msg });
        if (mp._deferredTileMutations.length > MAX_DEFERRED_TILE_MUTATIONS) {
          mp._deferredTileMutations.shift();
        }
      }
      return;
    }
    if (
      kind !== 'chat_bubble'
      && kind !== 'revive_complete'
      && kind !== 'revive_ack'
      && kind !== 'revive_progress'
      && kind !== 'gunner_seat_ack'
      && kind !== 'vehicle_gunner_leave'
      && kind !== 'coop_rpc_req'
      && kind !== 'coop_rpc_ack'
      && kind !== 'coop_state_sync'
      && kind !== 'host_snapshot'
      && kind !== 'coop_drop_spawn'
      && kind !== 'coop_drop_claim_ack'
      && kind !== 'raid_announce'
      && !kind.startsWith('realm_')
      && !kind.startsWith('space_')
    ) {
      return;
    }
  }

  // Executing a guest request creates new authoritative changes. Suppress echoes only
  // when replaying those changes, so the host can publish tile updates immediately.
  if (kind === 'coop_rpc_req') {
    if (!mp.isHost || !verifyActionWorldIdentity(game, mp, payload)) return;
    mp._processingHostCommand = true;
    try { NetAuthority.handleIncomingRpcReq(game, msg); }
    finally { mp._processingHostCommand = false; }
    return;
  }
  mp._applyingRemote = true;
  try {
    if (kind === 'coop_rpc_ack') {
      if (!isHostTrustedAction(mp, msg, true)) return;
      try { NetAuthority.handleIncomingRpcAck(game, msg); } catch (_) {}
      return;
    }

    if (kind === 'coop_state_sync') {
      if (!isHostTrustedAction(mp, msg, false)) return;
      try { NetAuthority.handleIncomingStateSync(game, msg); } catch (_) {}
      return;
    }

    if (kind === 'enemy_sync') {
      if (!isHostTrustedAction(mp, msg, false)) return;
      try { NetAuthority.handleIncomingEnemySync(game, msg); } catch (_) {}
      return;
    }

    if (kind === 'host_snapshot') {
      if (!isHostTrustedAction(mp, msg, false)) return;
      if (!mp.isHost) {
        try { NetAuthority.handleIncomingHostSnapshot(game, msg); } catch (_) {}
      }
      return;
    }

    if (kind === 'coop_drop_spawn') {
      if (!isHostTrustedAction(mp, msg, false)) return;
      try { NetAuthority.handleCoopDropSpawn(game, msg); } catch (_) {}
      return;
    }

    if (kind === 'coop_drop_claim_ack') {
      try {
        const ackRes = NetAuthority.handleCoopDropClaimAck(game, msg);
        if (ackRes?.granted && ackRes?.dropId) {
          playCoopSfx(game, 'coin', 'coin');
          game?.toast?.('[联机赠礼] 已拾取队友赠送的物资！', 'good');
        }
      } catch (_) {}
      return;
    }

    if (kind === 'raid_announce') {
      if (!isHostTrustedAction(mp, msg, false)) return;
      if (!mp.isHost) {
        const title = sanitizeText(String(payload.title || payload.text || '房主防区警报：敌袭来犯！'), '敌袭来犯！', 64);
        const level = payload.level === 'good' || payload.level === 'info' ? payload.level : 'warn';
        playCoopSfx(game, 'gong', 'warn');
        game?.toast?.(`[防区预警] ${title}`, level);
      }
      return;
    }

    // ---- Protocol v3.5 6层上古秘境 (realm_*) 与 360度深空星舰战 (space_*) ----
    if (
      kind === 'realm_invite'
      || kind === 'realm_join'
      || kind === 'realm_leave'
      || kind === 'realm_sync'
      || kind === 'realm_puzzle'
      || kind === 'realm_loot'
    ) {
      try { RealmMod.handleCoopRealmMessage(game, kind, msg); } catch (_) {}
      return;
    }

    if (
      kind === 'space_invite'
      || kind === 'space_join'
      || kind === 'space_leave'
      || kind === 'space_sync'
      || kind === 'space_fire'
      || kind === 'space_victory'
    ) {
      try { SpaceBattleMod.handleCoopSpaceMessage(game, kind, msg); } catch (_) {}
      return;
    }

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
        rp.facingDir = CombatAnim.angleToCardinalDir(rp.facing, rp.facingDir || 'south');
        rp.dir = angleToDir4(rp.facing);
        try {
          CombatAnim.triggerStrike(rp, {
            profileId: (typeof payload.strikeProfile === 'string' && payload.strikeProfile) ? payload.strikeProfile : undefined,
            dir: rp.facingDir,
            angle: rp.swingAngle,
            weaponId: rp.swingWeapon,
          });
        } catch (_) {}
      }
      if (normalizeCoopLayer(payload.layer || msg.layer, '') === 'realm') {
        try { RealmMod.handleCoopRealmMessage(game, kind, msg); } catch (_) {}
      }
      return;
    }

    if (kind === 'shoot') {
      if (rp) {
        rp.anim = 'attack';
        const ang = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : rp.facing;
        rp.facing = ang;
        rp.facingDir = CombatAnim.angleToCardinalDir(ang, rp.facingDir || 'south');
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
        try {
          CombatAnim.triggerStrike(rp, {
            profileId: (typeof payload.strikeProfile === 'string' && payload.strikeProfile) ? payload.strikeProfile : undefined,
            dir: rp.facingDir,
            angle: ang,
            weaponId: payload.weapon || rp.weapon || 'bow',
          });
        } catch (_) {}
      }
      return;
    }

    if (kind === 'enemy_hit') {
      const targetLayer = normalizeCoopLayer(payload.layer || msg.layer, '');
      if (targetLayer === 'realm') {
        try { RealmMod.handleCoopRealmMessage(game, kind, msg); } catch (_) {}
        return;
      }
      // P1-18：严验世界身份、目标图层与精确 id/netId，彻底移除近距离坐标替代！
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      if (!targetLayer || !ALLOWED_COMBAT_LAYERS.has(targetLayer)) return;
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
        // 怪物镜像可能滞后一帧，客户端的致死标记只反映本地预判。
        target.hp = Math.max(0, target.hp - dmg);
        if(mp.isHost && targetLayer==='surface')target._aidSeconds=10;
        // 状态类型由两个房间服务过滤，时长固定由游戏推导，旧端可忽略。
        const fire=payload.scrollFire;
        if ((fire===1 || fire===2) && !payload.killed && rp && !rp.downed && rp.hp>0 &&
            rp.layer===targetLayer && (fire===1 || rp.realm>=4) &&
            payload.typeId===target.typeId && target.hp>0 && !target._burrowed && !target._deathSettled &&
            !(target.dropPodTimer>0) && !target._riftDespawnPending &&
            Math.hypot(target.x-payload.x,target.y-payload.y)<=96 &&
            Math.hypot((rp.targetX??rp.x)-payload.x,(rp.targetY??rp.y)-payload.y)<=768) {
          target.burnTimer=Math.max(Number(target.burnTimer)||0,fire===1?4.5:5);
        }
        if (target.hp <= 0 && mp.isHost) EntitiesMod.settleCoopEnemyDeath(game, target, targetLayer);
        target.hitFlashTimer = 0.14;
        target.hitFlash = 0.14;
        if ((game.activeLayer || 'surface') === targetLayer) {
          game?.spawnFloat?.(target.x, target.y - 18, `${payload.isCrit ? '暴击 ' : ''}-${dmg}`, rp?.color || '#38f9d7');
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
      applyTileMinePatch(game, payload, isHostTrustedAction(mp,msg));
      return;
    }

    if (kind === 'tile_mutate') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const pSeq = Math.max(0, Math.floor(Number(payload.patchSeq ?? 0)));
      if (pSeq > 0) {
        mp._appliedPatchSeq = Math.max(Number(mp._appliedPatchSeq) || 0, pSeq);
        mp._lastPatchSeq = Math.max(Number(mp._lastPatchSeq) || 0, pSeq);
      }
      applyTileMutatePatch(game, payload, msg.layer || null, isHostTrustedAction(mp,msg), true);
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
      // 安全强化 #56：严验房主身份，防止伪造 world_sync 篡改客机时间/种子
      if (msg.playerId && mp.hostId && msg.playerId !== mp.hostId) return;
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
        if (rp.downed) rp.swordFlight = false;
        rp.downedTimer = rp.downed ? Math.max(0, Number(payload.downedTimer ?? 25)) : 0;
        rp.reviveProgress = 0;
        if (rp.downed) rp.anim = 'downed';
        if (Number.isFinite(Number(payload.x))) { rp.x = Number(payload.x); rp.targetX = rp.x; }
        if (Number.isFinite(Number(payload.y))) { rp.y = Number(payload.y); rp.targetY = rp.y; }
        if (rp.downed) {
          playCoopSfx(game, 'coop_join', 'warn');
          game?.toast?.(`[救援] 仙友【${rp.nickname}】濒死倒地！快靠近按 [F] 救援（${Math.round(rp.downedTimer)}s）！`, 'warn');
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
      if (normalizeCoopLayer(payload.layer || msg.layer, '') === 'realm') {
        try { RealmMod.handleCoopRealmMessage(game, kind, msg); } catch (_) {}
      }
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const targetId = sanitizeText(String(payload.targetPlayerId || ''), '', 64);
      const rescuerName = sanitizeText(String(payload.rescuerName || msg.nickname || rp?.nickname || '仙友'), '仙友', 16);
      const hpRatio = clamp(Number(payload.hpRatio || 0.5), 0.1, 1.0);
      const reviveId = sanitizeText(String(payload.reviveId || payload.requestId || ''), '', 64);
      if (!targetId) return;
      if (targetId === mp.playerId) {
        // v3.2.3 #26：即使处于暂停/开菜单态也立即执行救起并回发权威 revive_ack 确认回执！
        let accepted = true;
        if (typeof game?.onCoopRevived === 'function') {
          try {
            const cbRes = game.onCoopRevived(rescuerName, payload);
            if (cbRes && typeof cbRes === 'object' && cbRes.ok === false) accepted = false;
          } catch (_) {}
        } else if (typeof game?.revivePlayer === 'function') {
          try {
            const rvRes = game.revivePlayer(rescuerName, { hpRatio });
            if (rvRes && typeof rvRes === 'object' && rvRes.ok === false) accepted = false;
          } catch (_) {}
        } else if (typeof EntitiesMod.revivePlayer === 'function' && game?.player) {
          try {
            const rvRes = EntitiesMod.revivePlayer(game, rescuerName, { hpRatio });
            if (rvRes && typeof rvRes === 'object' && rvRes.ok === false) accepted = false;
          } catch (_) {}
        } else if (game?.player) {
          game.player.downed = false;
          game.player.downedTimer = 0;
          game.player.reviveProgress = 0;
          game.player.hp = Math.max(1, Math.round((Number(game.player.maxHp) || 100) * hpRatio));
          game.player.invuln = Math.max(Number(game.player.invuln || 0), 2.0);
        }
        const rescuerId = sanitizeText(String(msg.playerId || payload.rescuerPlayerId || ''), '', 64);
        sendCoopControlAction(game, mp, 'revive_ack', {
          rescuerPlayerId: rescuerId,
          rescuerId,
          revivedPlayerId: mp.playerId,
          revivedName: mp.nickname,
          accepted,
          ok: accepted,
          hpRatio,
          hp: Math.round(Number(game?.player?.hp || 1)),
          maxHp: Math.round(Number(game?.player?.maxHp || 100)),
          ...(reviveId ? { reviveId } : {}),
        });
        if (accepted) {
          playCoopSfx(game, 'revive_chime', 'heal');
          game?.toast?.(`仙友【${rescuerName}】将你成功救起！恢复 ${Math.round(hpRatio * 100)}% 气血！`, 'good');
          game?.unlockAchievement?.('ACH_COOP_REVIVE');
        }
      } else {
        // 对同房其他观测者：等待目标回发 revive_ack 再彻底清倒地态（兼容老端不发 ack 时保持温和进度显示）
        const targetRp = mp._remoteMap?.get?.(targetId) || null;
        if (targetRp) {
          targetRp.reviveProgress = 1;
        }
      }
      return;
    }

    if (kind === 'revive_ack') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const revivedId = sanitizeText(String(payload.revivedPlayerId || msg.playerId || ''), '', 64);
      const rescuerId = sanitizeText(String(payload.rescuerPlayerId || payload.rescuerId || ''), '', 64);
      const revivedName = sanitizeText(String(payload.revivedName || rp?.nickname || '仙友'), '仙友', 16);
      const reviveId = sanitizeText(String(payload.reviveId || payload.requestId || ''), '', 64);
      // #26：必须显式 accepted === true（或未提供 accepted 但 ok === true），绝不将缺省/伪造/拒收当作成功！
      const accepted = payload.accepted === true || (payload.accepted === undefined && payload.ok === true);
      if (!revivedId) return;
      // 发送方身份与声明的被救者必须一致（防止第三方伪造他人的复活确认）
      if (msg.playerId && msg.playerId !== revivedId) return;

      let matchedPending = false;
      if (mp._pendingRevives instanceof Map) {
        if (reviveId && mp._pendingRevives.has(reviveId)) {
          const rec = mp._pendingRevives.get(reviveId);
          // #26：若带有已知 reviveId，必须严格匹配其原 targetPlayerId！不匹配则整包丢弃
          if (rec && rec.targetPlayerId && rec.targetPlayerId !== revivedId) {
            return;
          }
          matchedPending = true;
          mp._pendingRevives.delete(reviveId);
        } else {
          for (const [k, rec] of mp._pendingRevives.entries()) {
            if (rec && rec.targetPlayerId === revivedId) {
              matchedPending = true;
              mp._pendingRevives.delete(k);
            }
          }
        }
      }

      if (!accepted) {
        // 拒收时绝不清除远端倒地态、绝不累计救援统计或解锁成就！
        return;
      }

      const targetRp = mp._remoteMap?.get?.(revivedId) || null;
      if (targetRp) {
        targetRp.downed = false;
        targetRp.downedTimer = 0;
        targetRp.reviveProgress = 0;
        if (targetRp.anim === 'downed') targetRp.anim = 'idle';
        if (Number.isFinite(Number(payload.hp))) targetRp.hp = Math.max(1, Math.round(Number(payload.hp)));
      }
      const isLocalRescuer = (rescuerId && rescuerId === mp.playerId) || (!rescuerId && matchedPending);
      if (isLocalRescuer) {
        if (game?.stats && typeof game.stats === 'object') {
          game.stats.coopRevives = (Number(game.stats.coopRevives) || 0) + 1;
        }
        playCoopSfx(game, 'revive_chime', 'heal');
        game?.toast?.(`救援确认！仙友【${revivedName}】已重新起身参战！`, 'good');
        game?.unlockAchievement?.('ACH_COOP_REVIVE');
      } else {
        playCoopSfx(game, 'revive_chime', 'coin');
      }
      return;
    }

    // ---- v3.2.0/v3.2.3 #27/#28 联机双人战车副驾炮手权威握手与驾驶者权威开火 ----
    if (kind === 'vehicle_gunner_join') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const vehId = sanitizeText(String(payload.vehicleId || ''), '', 64);
      const driverId = sanitizeText(String(payload.driverPlayerId || ''), '', 64);
      const gunnerId = sanitizeText(String(msg.playerId || ''), '', 64);
      const gunnerName = sanitizeText(String(payload.gunnerName || msg.nickname || rp?.nickname || '仙友'), '仙友', 16);
      if (!vehId || !gunnerId) return;

      const localVeh = findLocalVehicleById(game, vehId);
      const isMyVehicle = Boolean(
        (driverId && driverId === mp.playerId)
        || (!driverId && localVeh && (!localVeh.ownerPeerId || localVeh.ownerPeerId === 'local' || localVeh.ownerPeerId === mp.playerId))
      );

      if (isMyVehicle) {
        let ackRes = null;
        if (typeof game?.onCoopVehicleGunnerJoin === 'function') {
          try { ackRes = game.onCoopVehicleGunnerJoin(vehId, gunnerId, gunnerName); } catch (_) { ackRes = null; }
        }
        if (!ackRes || typeof ackRes !== 'object' || (!('accepted' in ackRes) && !('ok' in ackRes))) {
          if (typeof VehiclesMod.handleGunnerSeatRequest === 'function' && VehiclesMod.getVehicleById?.(game, vehId)) {
            ackRes = VehiclesMod.handleGunnerSeatRequest(game, vehId, gunnerId, gunnerName);
          } else if (localVeh) {
            if (localVeh.gunnerPeerId && localVeh.gunnerPeerId !== gunnerId) {
              ackRes = { ok: false, accepted: false, reason: 'gunner_occupied', occupantPeerId: localVeh.gunnerPeerId, occupantName: localVeh.gunnerName || '队友' };
            } else {
              localVeh.gunnerPeerId = gunnerId;
              localVeh.gunnerName = gunnerName;
              ackRes = { ok: true, accepted: true, vehicleId: vehId, gunnerPeerId: gunnerId, gunnerName };
            }
          } else {
            ackRes = { ok: false, accepted: false, reason: 'vehicle_not_found' };
          }
        }
        const accepted = ackRes.accepted !== undefined ? !!ackRes.accepted : !!ackRes.ok;
        const reason = accepted ? '' : sanitizeText(String(ackRes.reason || 'rejected'), 'rejected', 32);
        sendCoopControlAction(game, mp, 'gunner_seat_ack', {
          vehicleId: vehId,
          gunnerPlayerId: gunnerId,
          gunnerPeerId: gunnerId,
          driverPlayerId: mp.playerId,
          gunnerName,
          accepted,
          ok: accepted,
          ...(reason ? { reason } : {}),
          ...(ackRes.occupantName ? { occupantName: sanitizeText(String(ackRes.occupantName), '', 16) } : {}),
        });
        if (accepted) {
          if (rp) {
            rp.gunnerVehicleId = vehId;
            rp.gunnerOwnerId = mp.playerId;
          }
          playCoopSfx(game, 'coop_join', 'coin');
          game?.toast?.(`仙友【${gunnerName}】已登乘你的战车副驾炮塔位！`, 'good');
        }
      }
      return;
    }

    if (kind === 'gunner_seat_ack') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const vehId = sanitizeText(String(payload.vehicleId || ''), '', 64);
      const gunnerId = sanitizeText(String(payload.gunnerPlayerId || payload.gunnerPeerId || ''), '', 64);
      const driverId = sanitizeText(String(payload.driverPlayerId || msg.playerId || ''), '', 64);
      const gunnerName = sanitizeText(String(payload.gunnerName || '仙友'), '仙友', 16);
      const accepted = payload.accepted !== undefined ? !!payload.accepted : !!payload.ok;
      const reason = sanitizeText(String(payload.reason || ''), '', 32);
      if (!vehId || !gunnerId) return;

      const normalizedAck = {
        ...payload,
        vehicleId: vehId,
        gunnerPlayerId: gunnerId,
        gunnerPeerId: gunnerId,
        driverPlayerId: driverId,
        gunnerName,
        accepted,
        ok: accepted,
        ...(reason ? { reason } : {}),
      };
      try { VehiclesMod.applyGunnerSeatAck?.(game, normalizedAck); } catch (_) {}

      if (gunnerId === mp.playerId) {
        mp.pendingGunnerSeat = null;
        if (accepted) {
          mp.gunnerVehicleId = vehId;
          mp.gunnerOwnerId = driverId || null;
          playCoopSfx(game, 'coop_join', 'coin');
        } else {
          if (!mp.gunnerVehicleId || mp.gunnerVehicleId === vehId) {
            mp.gunnerVehicleId = null;
            mp.gunnerOwnerId = null;
          }
        }
      } else {
        const targetGunnerRp = mp._remoteMap?.get?.(gunnerId) || null;
        if (targetGunnerRp) {
          if (accepted) {
            targetGunnerRp.gunnerVehicleId = vehId;
            targetGunnerRp.gunnerOwnerId = driverId || null;
          } else if (targetGunnerRp.gunnerVehicleId === vehId) {
            targetGunnerRp.gunnerVehicleId = null;
            targetGunnerRp.gunnerOwnerId = null;
          }
        }
      }
      return;
    }

    if (kind === 'vehicle_gunner_leave') {
      const vehId = sanitizeText(String(payload.vehicleId || ''), '', 64);
      const leaverId = sanitizeText(String(payload.gunnerPlayerId || msg.playerId || ''), '', 64);
      const leaverRp = leaverId ? (mp._remoteMap?.get?.(leaverId) || rp) : rp;
      if (leaverRp) {
        leaverRp.gunnerVehicleId = null;
        leaverRp.gunnerOwnerId = null;
      }
      if (leaverId === mp.playerId || (mp.gunnerVehicleId && mp.gunnerVehicleId === vehId && msg.playerId === mp.gunnerOwnerId)) {
        clearLocalGunnerState(mp);
        try { VehiclesMod.reconcileGunnerSeatsOnNetworkEvent?.(game, Array.from(mp._remoteMap.keys())); } catch (_) {}
        if (game?.vehicles && game.vehicles.gunnerVehicleId === vehId) game.vehicles.gunnerVehicleId = null;
        if (game?.vehicles?.remoteGunnerSeat?.vehicleId === vehId) game.vehicles.remoteGunnerSeat = null;
        if (game?.player?.gunnerVehicleId === vehId) game.player.gunnerVehicleId = null;
      }
      if (typeof game?.onCoopVehicleGunnerLeave === 'function') {
        try { game.onCoopVehicleGunnerLeave(vehId, leaverId); } catch (_) {}
      }
      if (typeof VehiclesMod.leaveVehicleGunner === 'function' && leaverId && leaverId !== mp.playerId) {
        try { VehiclesMod.leaveVehicleGunner(game, leaverId, { vehicleId: vehId, silent: true }); } catch (_) {}
      }
      for (const veh of getLocalVehiclesArray(game)) {
        if (veh && (veh.gunnerPeerId === leaverId || (vehId && veh.id === vehId && veh.gunnerPeerId === leaverId))) {
          veh.gunnerPeerId = null;
          veh.gunnerName = '';
        }
      }
      return;
    }

    if (kind === 'vehicle_gunner_fire') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const vehId = sanitizeText(String(payload.vehicleId || ''), '', 64);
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
      // v3.2.3 #28：仅权威驾驶者端真正生成弹丸并扣除驾驶者弹药，客机/第三方仅播视觉轨迹，严禁双端重复扣弹！
      const localVeh = findLocalVehicleById(game, vehId);
      const isDriverAuthority = Boolean(
        localVeh && (
          (driverId && driverId === mp.playerId)
          || (!driverId && (!localVeh.ownerPeerId || localVeh.ownerPeerId === 'local' || localVeh.ownerPeerId === mp.playerId))
        )
      );
      if (isDriverAuthority) {
        localVeh.turretAngle = ang;
        if (typeof game?.onCoopVehicleGunnerFire === 'function') {
          try { game.onCoopVehicleGunnerFire(vehId, ang, msg.playerId, payload); } catch (_) {}
        } else if (typeof VehiclesMod.fireVehicleGunnerShot === 'function') {
          try { VehiclesMod.fireVehicleGunnerShot(game, vehId, ang, msg.playerId, { remote: true }); } catch (_) {}
        }
      }
      return;
    }

    // ---- v3.2.0/v3.2.3 #23/#24 联机共享肉鸽秘境（规范 runId 邀约 / 参与登记 / 参与者权威结算） ----
    if (kind === 'rift_invite') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const runId = sanitizeText(String(payload.runId || payload.riftId || ''), '', 64);
      if (!runId) return;
      const invite = {
        runId,
        riftId: runId,
        tier: Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1)))),
        wave: Math.max(1, Math.min(10, Math.round(Number(payload.wave || 1)))),
        maxWaves: Math.max(1, Math.min(10, Math.round(Number(payload.maxWaves || 4)))),
        seed: Math.round(Number(payload.seed ?? mp.worldSeed ?? 2026)),
        hostName: sanitizeText(String(payload.hostName || msg.nickname || rp?.nickname || '仙友'), '仙友', 16),
        fromPlayerId: msg.playerId || '',
        participants: Array.isArray(payload.participants) ? [...payload.participants] : (msg.playerId ? [msg.playerId] : []),
        receivedAt: Date.now(),
      };
      mp.pendingRiftInvite = invite;
      if (!(mp._riftAuthoritativeState instanceof Map)) mp._riftAuthoritativeState = new Map();
      const prevAuth = mp._riftAuthoritativeState.get(runId);
      mp._riftAuthoritativeState.set(runId, {
        runId,
        tier: invite.tier,
        wave: Math.max(invite.wave, Number(prevAuth?.wave || 1)),
        maxWaves: invite.maxWaves,
        seed: invite.seed,
        updatedAt: Date.now(),
      });
      if (prevAuth && prevAuth.wave > invite.wave) {
        invite.wave = prevAuth.wave;
      }
      if (mp._riftParticipantsByRun instanceof Map) {
        mp._riftParticipantsByRun.set(runId, new Set(invite.participants));
      }
      playCoopSfx(game, 'rift_portal', 'gong');
      game?.toast?.(`仙友【${invite.hostName}】邀你共闯第 ${invite.tier} 阶上古肉鸽秘境！`, 'good');
      if (typeof game?.onCoopRiftInvite === 'function') {
        try { game.onCoopRiftInvite(invite, mp); } catch (_) {}
      }
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        try { window.dispatchEvent(new CustomEvent('lingshu:coop-rift-invite', { detail: invite })); } catch (_) {}
      }
      return;
    }

    if (kind === 'rift_join') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const runId = sanitizeText(String(payload.runId || payload.riftId || ''), '', 64);
      if (!runId) return;
      if (!(mp._riftParticipantsByRun instanceof Map)) mp._riftParticipantsByRun = new Map();
      let set = mp._riftParticipantsByRun.get(runId);
      if (!set) { set = new Set(); mp._riftParticipantsByRun.set(runId, set); }
      if (Array.isArray(payload.participants)) {
        set.clear();
        for (const pid of payload.participants) if (isSafePeerKey(pid)) set.add(pid);
      } else if (isSafePeerKey(msg.playerId)) {
        set.add(msg.playerId);
      }
      // #23：吸收服务端/房主随 rift_join 回传的最新权威波次，确保后加入客机绝不回退过期波次！
      if (payload.wave !== undefined && Number.isFinite(Number(payload.wave))) {
        const authWave = Math.max(1, Math.min(10, Math.round(Number(payload.wave))));
        if (!(mp._riftAuthoritativeState instanceof Map)) mp._riftAuthoritativeState = new Map();
        const prev = mp._riftAuthoritativeState.get(runId) || { runId, tier: 1, wave: 1, maxWaves: 4, seed: mp.worldSeed ?? 2026 };
        const nextWave = Math.max(prev.wave || 1, authWave);
        mp._riftAuthoritativeState.set(runId, {
          ...prev,
          ...(payload.tier !== undefined ? { tier: Math.max(1, Math.min(10, Math.round(Number(payload.tier)))) } : {}),
          ...(payload.seed !== undefined && Number.isFinite(Number(payload.seed)) ? { seed: Math.round(Number(payload.seed)) } : {}),
          wave: nextWave,
          updatedAt: Date.now(),
        });
        if (mp.pendingRiftInvite && (mp.pendingRiftInvite.runId === runId || mp.pendingRiftInvite.riftId === runId)) {
          mp.pendingRiftInvite.wave = Math.max(mp.pendingRiftInvite.wave || 1, nextWave);
        }
        if (game?.expeditions?.active && game.expeditions.runId === runId && nextWave > (Number(game.expeditions.wave) || 1)) {
          game.expeditions.wave = nextWave;
        }
      }
      if (rp) {
        game?.toast?.(`仙友【${rp.nickname}】已加入秘境共斗！`, 'info');
      }
      return;
    }

    if (kind === 'rift_leave') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const runId = sanitizeText(String(payload.runId || payload.riftId || ''), '', 64);
      if (!runId) return;
      if (mp._riftParticipantsByRun instanceof Map) {
        let set = mp._riftParticipantsByRun.get(runId);
        if (Array.isArray(payload.participants)) {
          set = new Set(payload.participants.filter((pid) => isSafePeerKey(pid)));
          mp._riftParticipantsByRun.set(runId, set);
        } else if (set && msg.playerId) {
          set.delete(msg.playerId);
        }
      }
      return;
    }

    if (kind === 'rift_wave_sync') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const runId = sanitizeText(String(payload.runId || payload.riftId || ''), '', 64);
      if (!runId) return;
      const syncObj = {
        runId,
        riftId: runId,
        tier: Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1)))),
        wave: Math.max(0, Math.round(Number(payload.wave || 1))),
        maxWaves: Math.max(1, Math.round(Number(payload.maxWaves || 4))),
        seed: Number.isFinite(Number(payload.seed)) ? Math.round(Number(payload.seed)) : (mp.activeRiftSync?.seed ?? mp.worldSeed ?? 2026),
        remaining: Math.max(0, Math.round(Number(payload.remaining || 0))),
        state: sanitizeText(String(payload.state || 'active'), 'active', 24),
        bossHp: Math.max(0, Math.round(Number(payload.bossHp || 0))),
        bossMaxHp: Math.max(0, Math.round(Number(payload.bossMaxHp || 0))),
        ...(payload.elapsedSec !== undefined ? { elapsedSec: Number(payload.elapsedSec) } : {}),
        ...(payload.parSec !== undefined ? { parSec: Math.round(Number(payload.parSec)) } : {}),
        ...(payload.waveProgressPct !== undefined ? { waveProgressPct: Math.round(Number(payload.waveProgressPct)) } : {}),
        ...(payload.speedBonusEligible !== undefined ? { speedBonusEligible: !!payload.speedBonusEligible } : {}),
        fromPlayerId: msg.playerId || '',
        updatedAt: Date.now(),
      };
      mp.activeRiftSync = syncObj;
      // #23：持续刷新房主权威波次缓存，并实时前推待接受邀请中的波次，防止客机晚点接邀时回退旧波次！
      if (!(mp._riftAuthoritativeState instanceof Map)) mp._riftAuthoritativeState = new Map();
      const prevAuthSync = mp._riftAuthoritativeState.get(runId);
      const authWaveNow = Math.max(syncObj.wave || 1, Number(prevAuthSync?.wave || 1));
      mp._riftAuthoritativeState.set(runId, {
        runId,
        tier: syncObj.tier,
        wave: authWaveNow,
        maxWaves: syncObj.maxWaves,
        seed: syncObj.seed,
        state: syncObj.state,
        updatedAt: Date.now(),
      });
      if (mp.pendingRiftInvite && (mp.pendingRiftInvite.runId === runId || mp.pendingRiftInvite.riftId === runId)) {
        mp.pendingRiftInvite.wave = Math.max(mp.pendingRiftInvite.wave || 1, authWaveNow);
      }
      if (game?.expeditions?.active && game.expeditions.runId === runId && authWaveNow > (Number(game.expeditions.wave) || 1)) {
        game.expeditions.wave = authWaveNow;
      }
      if (typeof game?.onCoopRiftWaveSync === 'function') {
        try { game.onCoopRiftWaveSync(syncObj, mp); } catch (_) {}
      }
      return;
    }

    if (kind === 'rift_boss_loot') {
      if (!verifyActionWorldIdentity(game, mp, payload)) return;
      const runId = sanitizeText(String(payload.runId || payload.riftId || ''), '', 64);
      if (!runId) return;
      // v3.2.3/v3.3.0 #24：严验本机玩家真实参与了该场 runId 秘境，并与本地结算共享 (runId, playerId) 幂等集合防双份奖励！
      const hasServerList = Array.isArray(payload.participants);
      const serverApproved = hasServerList
        ? (Boolean(mp.playerId) && payload.participants.includes(mp.playerId))
        : true;
      const localParticipated = (mp._participatedRifts instanceof Set && mp._participatedRifts.has(runId))
        || (game?.expeditions?.runId === runId && (game.expeditions.active === true || game.expeditions.phase === 'victory'));
      if (!serverApproved || !localParticipated) {
        return;
      }
      if (!claimRiftLootSettlement(game, runId, mp.playerId || 'local')) return;

      const tier = Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1))));
      const bossName = sanitizeText(String(payload.bossName || '秘境魔将'), '秘境魔将', 24);
      if (typeof game?.onCoopRiftBossLoot === 'function') {
        try { game.onCoopRiftBossLoot({ ...payload, runId, riftId: runId, tier, bossName }, mp); } catch (_) {}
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
      game?.toast?.(`联机共破【${bossName}】！专属秘境宝箱已为你爆落！`, 'good');
      game?.unlockAchievement?.('ACH_RIFT_CONQUEROR');
      game?.unlockAchievement?.('ACH_COOP_REVIVE');
      return;
    }
  } finally {
    mp._applyingRemote = false;
  }
}

function handleCoopHostTransition(game, mp, prevHostId, wasHost) {
  if (!game || !mp) return;
  const nextHostId = String(mp.hostId || '');
  const isNowHost = Boolean(mp.isHost);
  if (nextHostId === prevHostId && isNowHost === wasHost) return;

  for (const rp of mp.remotePlayers) {
    rp.isHost = rp.playerId === nextHostId;
  }

  // 客机晋升房主：解除权威锁（_isCoopIsolatedWorld / _inCoopIsolatedWorld），同时严格保留 _coopSaveIsolated = true 守护单人存档！
  if (!wasHost && isNowHost) {
    game._isCoopIsolatedWorld = false;
    game._inCoopIsolatedWorld = false;
    game.isHost = true;
    game._suppressGuestIndependentSpawns = false;
  } else if (!isNowHost) {
    game.isHost = false;
    game._suppressGuestIndependentSpawns = true;
  }

  try {
    NetAuthority.onHostMigrated(game, {
      wasHost,
      isNowHost,
      prevHostId: String(prevHostId || ''),
    });
  } catch (_) {}

  if (!wasHost && isNowHost && getWorldMutationBlockReason(game) === null) {
    broadcastAction(game, 'world_sync', buildHostWorldSyncPayload(game, mp));
  }
}

function bindRoomVehicles(game, mp) {
  // v3.2.3 #27/#28：入房/重连即重绑本机载具房主前缀并清理过期炮手席位
  if (mp.playerId) {
    try { VehiclesMod.rebindLocalVehicleOwners?.(game, mp.playerId); } catch (_) {}
  }
  const activePeerIds = Array.from(mp._remoteMap.keys());
  try { VehiclesMod.reconcileGunnerSeatsOnNetworkEvent?.(game, activePeerIds); } catch (_) {}
  if (mp.gunnerOwnerId && !mp._remoteMap.has(mp.gunnerOwnerId)) {
    clearLocalGunnerState(mp);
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

  // A paused join still has the solo world in memory. Replay room actions and
  // host transitions in order only after the welcome world has been bound.
  if (mp._awaitingGuestWorld && (type === 'action' || type === 'player_left' || type === 'player_joined' || type === 'host_changed')) {
    if (type === 'action' && ['move', 'attack', 'shoot', 'enemy_sync'].includes(msg.kind)) return;
    if (mp._deferredActions.length >= MAX_DEFERRED_ACTIONS) {
      const idx = mp._deferredActions.findIndex(entry => entry.msg.type === 'action');
      if (idx < 0) return;
      mp._deferredActions.splice(idx, 1);
    }
    mp._deferredActions.push({ gen: mp._sessionGen, msg });
    return;
  }

  if (type === 'welcome') {
    const prevHostId = mp.hostId;
    const wasHost = mp.isHost;
    const prevPlayerId = mp.playerId;
    mp.connected = true;
    mp.connecting = false;
    mp.reconnecting = false;
    mp._welcomed = true;
    mp._lastApSig = '';
    mp.roomCode = normalizeRoomCode(String(msg.roomCode || mp.roomCode || '')) || String(msg.roomCode || mp.roomCode || '');
    mp.playerId = String(msg.playerId || '');
    mp.nickname = sanitizeText(String(msg.nickname || mp.nickname), mp.nickname, 16);
    mp.color = typeof msg.color === 'string' ? msg.color : '#38f9d7';
    mp.isHost = !!msg.isHost;
    mp.hostId = String(msg.hostId || '');
    if (game && typeof game === 'object') {
      game.isHost = mp.isHost;
      game._suppressGuestIndependentSpawns = !mp.isHost;
    }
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

    if (prevHostId && (mp.hostId !== prevHostId || mp.isHost !== wasHost)) {
      handleCoopHostTransition(game, mp, prevHostId, wasHost);
    } else if (prevPlayerId && mp.playerId !== prevPlayerId) {
      NetAuthority.cancelGuestRequests(game, '', 'reconnected');
    }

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
    game?.toast?.(`[联机] 已进入联机房间【${mp.roomCode}】（${roleTag} · 当前 ${mp.remotePlayers.length + 1}/${MAX_PLAYERS} 人）`, 'good');

    const blockReason = getWorldMutationBlockReason(game);
    if (mp.isHost) {
      const hostSeed = Math.round(Number(game?.worlds?.surface?.seed ?? 2026));
      mp.worldSeed = hostSeed;
      mp.worldId = `${mp.roomCode}:${hostSeed}`;
      if (blockReason === null) {
        if (mp.worldMeta && (Array.isArray(mp.worldMeta.tilePatches) || Array.isArray(mp.worldMeta.openedCrates))) {
          reconcileRoomPersistentWorldState(game, mp, mp.worldMeta);
        }
        broadcastAction(game, 'world_sync', buildHostWorldSyncPayload(game, mp));
        try {
          NetAuthority.broadcastHostSnapshot(game, { force: true });
          NetAuthority.flushDirtySyncChannels(game, { force: true });
        } catch (_) {}
      }
    } else if (mp.worldMeta) {
      if (blockReason === null) {
        reconcileGuestCoopWorld(game, mp, mp.worldMeta, mp._sessionGen);
      } else if (blockReason === 'paused') {
        mp._awaitingGuestWorld = true;
        mp._deferredWorldSync = { gen: mp._sessionGen, msg: { kind: 'world_sync', payload: mp.worldMeta } };
      }
    }
    if (!mp._awaitingGuestWorld && (blockReason === null || blockReason === 'paused')) {
      bindRoomVehicles(game, mp);
      rememberExistingFootprints(game);
    }
    return;
  }

  if (type === 'player_joined') {
    const rp = upsertRemotePlayer(mp, msg.player);
    if (msg.hostId) mp.hostId = String(msg.hostId);
    playCoopSfx(game, 'coop_join', 'coin');
    if (rp) {
      game?.toast?.(`[联机] 仙友【${rp.nickname}】御剑加入房间【${mp.roomCode}】！`, 'good');
    }
    if (mp.isHost && getWorldMutationBlockReason(game) === null) {
      broadcastAction(game, 'world_sync', buildHostWorldSyncPayload(game, mp));
      try {
        NetAuthority.broadcastHostSnapshot(game, { force: true });
        NetAuthority.flushDirtySyncChannels(game, { force: true });
        NetAuthority.broadcastEnemySync(game);
      } catch (_) {}
    }
    return;
  }

  if (type === 'player_left') {
    const gone = removeRemotePlayer(mp, msg.playerId);
    const prevHostId = mp.hostId;
    const wasHost = mp.isHost;
    if (msg.hostId) {
      mp.hostId = String(msg.hostId);
      mp.isHost = mp.hostId === mp.playerId;
    }
    if (msg.playerId) {
      if (typeof game?.onCoopVehicleGunnerLeave === 'function' && gone?.gunnerVehicleId) {
        try { game.onCoopVehicleGunnerLeave(gone.gunnerVehicleId, msg.playerId); } catch (_) {}
      }
      // v3.2.3 #27：队友离房时立即对全部载具炮手与本地远端席位执行权威清理
      const remainingPeerIds = Array.from(mp._remoteMap.keys());
      try { VehiclesMod.reconcileGunnerSeatsOnNetworkEvent?.(game, remainingPeerIds); } catch (_) {}
      if (mp.gunnerOwnerId === msg.playerId || mp.pendingGunnerSeat?.driverPlayerId === msg.playerId) {
        clearLocalGunnerState(mp);
      }
      for (const veh of getLocalVehiclesArray(game)) {
        if (veh && veh.gunnerPeerId === msg.playerId) {
          veh.gunnerPeerId = null;
          veh.gunnerName = '';
        }
      }
      // 同步通知 6 层秘境 / 深空星战处理队友断线离场与房主顺位接管
      try {
        RealmMod.handleCoopRealmMessage(game, 'realm_leave', {
          playerId: msg.playerId,
          payload: { newHostId: mp.hostId },
        });
      } catch (_) {}
      try {
        SpaceBattleMod.handleCoopSpaceMessage(game, 'space_leave', {
          playerId: msg.playerId,
          payload: { newHostId: mp.hostId },
        });
      } catch (_) {}
    }
    if (msg.hostId) {
      handleCoopHostTransition(game, mp, prevHostId, wasHost);
    }
    if (gone) {
      game?.toast?.(`[联机] 仙友【${gone.nickname}】已离开联机房间`, 'info');
    }
    return;
  }

  if (type === 'host_changed') {
    const prevHostId = mp.hostId;
    const wasHost = mp.isHost;
    mp.hostId = String(msg.hostId || '');
    mp.isHost = mp.hostId === mp.playerId;
    handleCoopHostTransition(game, mp, prevHostId, wasHost);
    const label = mp.isHost ? '你已成为新房主！' : `房主已移交至【${sanitizeText(String(msg.hostName || '仙友'), '仙友', 16)}】`;
    game?.toast?.(`[房主变更] ${label}`, 'info');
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
      leaveRoom(game, { silent: true });
    }
    game?.toast?.(`[联机] ${mp.lastError}`, 'warn');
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
      if (mp._awaitingGuestWorld) {
        mp._awaitingGuestWorld = false;
        bindRoomVehicles(game, mp);
        rememberExistingFootprints(game);
      }
    }
  }
  if (Array.isArray(mp._deferredTileMutations) && mp._deferredTileMutations.length > 0) {
    flushDeferredTileMutations(game);
  }
  if (Array.isArray(mp._deferredActions) && mp._deferredActions.length > 0) {
    const queue = mp._deferredActions.splice(0, mp._deferredActions.length);
    for (const item of queue) {
      if (item && item.gen === mp._sessionGen && item.msg) {
        handleIncomingCoopMessage(game, item.msg, item.gen);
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
      ? getLocalVehiclesArray(game).find((v) => v && v.id === game.vehicles.activeVehicleId)
      : null;

    // 追踪本地 CombatAnim 骨架攻击/受击序列号（供远端完整驱动 4 向 Q 版角色动画与 VFX）
    const pRig = (p && typeof p === 'object') ? CombatAnim.getAnimRig(p) : null;
    if (pRig) {
      if (pRig.strike && pRig.strike !== mp._lastLocalStrikeObj) {
        mp._lastLocalStrikeObj = pRig.strike;
        mp._localStrikeSeq = (mp._localStrikeSeq || 0) + 1;
        mp._localStrikeProfile = String(pRig.strike.profileId || '');
      }
      if (pRig.hurt && pRig.hurt !== mp._lastLocalHurtObj) {
        mp._lastLocalHurtObj = pRig.hurt;
        mp._localHurtSeq = (mp._localHurtSeq || 0) + 1;
      }
    }

    const inSpace = Boolean(game?.spaceBattle?.active && game.spaceBattle.coopShipPos);
    const inRealm = Boolean(!inSpace && game?.secretRealm?.active && game.secretRealm.coopPlayerPos);
    const spacePos = inSpace ? game.spaceBattle.coopShipPos : null;
    const realmPos = inRealm ? game.secretRealm.coopPlayerPos : null;

    const x = Math.round(Number(inSpace ? spacePos.x : (inRealm ? realmPos.x : (p.x || 0))));
    const y = Math.round(Number(inSpace ? spacePos.y : (inRealm ? realmPos.y : (p.y || 0))));
    const vx = Math.round(Number(inSpace ? 0 : (inRealm ? (realmPos.vx || 0) : (p.vx || 0))));
    const vy = Math.round(Number(inSpace ? 0 : (inRealm ? (realmPos.vy || 0) : (p.vy || 0))));
    const facing = Number((Number(inSpace ? (spacePos.angle || 0) : (inRealm ? (realmPos.facing || 0) : (p.facing || 0)))).toFixed(2));
    const facingDirCandidate = inRealm
      ? (realmPos.facingDir || '')
      : (p.facingDir || pRig?.facingDir || '');
    const facingDir = ALLOWED_FACING_DIRS.has(facingDirCandidate)
      ? facingDirCandidate
      : CombatAnim.angleToCardinalDir(facing, mp._lastFacingDir || 'south');
    mp._lastFacingDir = facingDir;

    const layer = inSpace ? 'space' : (inRealm ? 'realm' : normalizeCoopLayer(game?.activeLayer || 'surface'));
    const hp = Math.round(Number(inRealm ? (realmPos.hp ?? p.hp ?? 100) : (p.hp ?? 100)));
    const maxHp = Math.max(1, Math.round(Number(inRealm ? (realmPos.maxHp ?? p.maxHp ?? 100) : (p.maxHp ?? 100))));
    const weapon = String(p.weapon || 'fist');
    const dashing = Number(p.dashTimer || 0) > 0;
    const sneaking = !!p.sneaking;
    const downed = inRealm ? !!realmPos.downed : !!p.downed;
    const downedTimer = downed
      ? Number(clamp(Number(inRealm ? (realmPos.downedTimer || 0) : (p.downedTimer || 0)), 0, 60).toFixed(2))
      : 0;
    const comboCount = Math.max(0, Math.round(Number(game?.comboStreak?.count || 0)));
    const gunnerVehicleId = mp.gunnerVehicleId || game?.vehicles?.gunnerVehicleId || null;
    const gunnerOwnerId = mp.gunnerOwnerId || null;
    const strikeSeq = mp._localStrikeSeq || 0;
    const strikeProfile = mp._localStrikeProfile || '';
    const hurtSeq = mp._localHurtSeq || 0;
    const anim = downed ? 'downed'
      : activeVeh ? 'drive'
      : dashing ? 'dash'
      : Number(p.swingTimer || 0) > 0 ? 'attack'
      : Math.hypot(vx, vy) > 10 ? 'walk'
      : sneaking ? 'sneak' : 'idle';

    // 仅在首次欢迎后或外观变化时发送紧凑外观 ap，零每帧重打包
    let apPayload = null;
    let apChanged = false;
    if (p.appearance && typeof p.appearance === 'object') {
      const packed = packAppearance(p.appearance);
      const apSig = makeAppearanceSig(packed);
      if (apSig && apSig !== mp._lastApSig) {
        apPayload = packed;
        apChanged = true;
      }
    }

    const swordFlight = p.swordFlight === true && p.realm >= 4 && !downed && !activeVeh && !inSpace && !inRealm;
    const sig = `${x},${y},${facing},${facingDir},${anim},${layer},${hp},${weapon},${p.realm},${swordFlight ? 1 : 0},${dashing ? 1 : 0},${downed ? 1 : 0},${comboCount},${strikeSeq},${hurtSeq},${activeVeh?.id || ''},${gunnerVehicleId || ''}`;
    if (apChanged || sig !== mp._lastSentSig || mp._idleAcc >= IDLE_HEARTBEAT_INTERVAL) {
      mp._lastSentSig = sig;
      mp._idleAcc = 0;
      const stateFrame = {
        type: 'state',
        x,
        y,
        vx,
        vy,
        facing,
        facingDir,
        anim,
        layer,
        hp,
        maxHp,
        realm: Number(p.realm || 0),
        weapon,
        armor: p.armor || null,
        relic: p.relic || null,
        swordFlight,
        sneaking,
        dashing,
        downed,
        downedTimer,
        comboCount,
        strikeSeq,
        strikeProfile,
        hurtSeq,
        gunnerVehicleId,
        gunnerOwnerId,
        nickname: mp.nickname,
        vehicle: activeVeh ? { id: activeVeh.id, angle: Number(activeVeh.angle || 0), speed: Number(activeVeh.speed || 0) } : null,
        ...(inRealm && realmPos.runId ? { realmRunId: String(realmPos.runId), realmNodeId: String(realmPos.nodeId || '') } : {}),
        ...(inSpace && spacePos.battleId ? { spaceBattleId: String(spacePos.battleId), spaceRole: String(spacePos.role || '') } : {}),
      };
      if (apPayload) {
        stateFrame.ap = apPayload;
        mp._lastApSig = makeAppearanceSig(apPayload);
      }
      sendWsJson(mp, stateFrame);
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
  const reviveId = sanitizeText(
    String(opts?.reviveId || `rev_${mp.playerId || 'p'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`),
    '',
    64
  );
  // v3.2.3 #26：仅发送救援请求并登记待确认态，绝不提前清远端倒地或解锁成就，必须收到目标 revive_ack 确认回执后才记功！
  if (!(mp._pendingRevives instanceof Map)) mp._pendingRevives = new Map();
  const sent = broadcastAction(game, 'revive_complete', {
    targetPlayerId: targetId,
    rescuerName,
    hpRatio,
    reviveId,
  });
  if (sent) {
    mp._pendingRevives.set(reviveId, {
      targetPlayerId: targetId,
      rescuerName,
      hpRatio,
      sentAt: Date.now(),
    });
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
  const vehId = sanitizeText(String(vehicleId || ''), '', 64);
  if (!mp || !mp.connected || !vehId) return false;
  const driverId = sanitizeText(String(driverPlayerId || ''), '', 64);
  // v3.2.3 #27：先通过 Vehicles.requestGunnerSeat 登记待确认请求，绝不提前锁定 mp.gunnerVehicleId，等待房主 gunner_seat_ack！
  let reqRes = null;
  if (typeof VehiclesMod.requestGunnerSeat === 'function') {
    try {
      reqRes = VehiclesMod.requestGunnerSeat(game, vehId, driverId || null, mp.playerId || null, mp.nickname);
    } catch (_) {
      reqRes = null;
    }
    if (reqRes && reqRes.ok === false) return false;
  }
  const resolvedDriver = driverId || sanitizeText(String(reqRes?.driverPlayerId || ''), '', 64);
  mp.pendingGunnerSeat = {
    vehicleId: vehId,
    driverPlayerId: resolvedDriver || null,
    requestedAt: Date.now(),
  };
  const sent = broadcastAction(game, 'vehicle_gunner_join', {
    vehicleId: vehId,
    driverPlayerId: resolvedDriver,
    gunnerName: mp.nickname,
  });
  if (!sent) {
    mp.pendingGunnerSeat = null;
    if (game?.vehicles) game.vehicles.pendingGunnerSeat = null;
  }
  return sent;
}

export function leaveRemoteVehicleGunner(game, vehicleId = '') {
  const mp = game?.multiplayer;
  if (!mp) return false;
  const vehId = sanitizeText(String(vehicleId || mp.gunnerVehicleId || mp.pendingGunnerSeat?.vehicleId || ''), '', 64);
  const driverId = sanitizeText(String(mp.gunnerOwnerId || mp.pendingGunnerSeat?.driverPlayerId || ''), '', 64);
  clearLocalGunnerState(mp);
  if (game?.vehicles) {
    if (game.vehicles.pendingGunnerSeat?.vehicleId === vehId) game.vehicles.pendingGunnerSeat = null;
    if (game.vehicles.remoteGunnerSeat?.vehicleId === vehId) game.vehicles.remoteGunnerSeat = null;
    if (game.vehicles.gunnerVehicleId === vehId) game.vehicles.gunnerVehicleId = null;
  }
  if (game?.player?.gunnerVehicleId === vehId) game.player.gunnerVehicleId = null;
  if (!mp.connected || !vehId) return false;
  return broadcastAction(game, 'vehicle_gunner_leave', {
    vehicleId: vehId,
    driverPlayerId: driverId,
  });
}

export function broadcastVehicleGunnerFire(game, payload = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected) return false;
  const vehId = sanitizeText(String(payload.vehicleId || mp.gunnerVehicleId || ''), '', 64);
  if (!vehId) return false;
  const p = game?.player || {};
  const ang = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : Number(p.facing || 0);
  // v3.2.3 #28：客机炮手仅向驾驶者上报开火指令，绝不扣除本机弹药或本地生成权威弹丸！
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
  const runId = sanitizeText(
    String(opts?.runId || opts?.riftId || game?.expeditions?.runId || `rift_${mp.roomCode || 'r'}_${Date.now().toString(36)}`),
    '',
    64
  );
  const wave = Math.max(1, Math.min(10, Math.round(Number(opts?.wave ?? game?.expeditions?.wave ?? 1))));
  const maxWaves = Math.max(1, Math.min(10, Math.round(Number(opts?.maxWaves ?? game?.expeditions?.maxWaves ?? 4))));
  const seed = Math.round(Number(opts?.seed ?? game?.expeditions?.seed ?? mp.worldSeed ?? game?.worlds?.surface?.seed ?? 2026));
  const hostName = sanitizeText(String(opts?.hostName || mp.nickname || game?.player?.name || '仙友'), '仙友', 16);
  if (!(mp._participatedRifts instanceof Set)) mp._participatedRifts = new Set();
  mp._participatedRifts.add(runId);
  if (mp._riftParticipantsByRun instanceof Map) {
    mp._riftParticipantsByRun.set(runId, new Set(mp.playerId ? [mp.playerId] : []));
  }
  return broadcastAction(game, 'rift_invite', {
    runId,
    riftId: runId,
    tier: safeTier,
    wave,
    maxWaves,
    seed,
    hostName,
  });
}

export function broadcastRiftJoin(game, runId, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected) return false;
  const rid = sanitizeText(String(runId || opts?.runId || opts?.riftId || game?.expeditions?.runId || ''), '', 64);
  if (!rid) return false;
  if (!(mp._participatedRifts instanceof Set)) mp._participatedRifts = new Set();
  mp._participatedRifts.add(rid);
  const payload = {
    runId: rid,
    riftId: rid,
    layer: (typeof opts?.layer === 'string' && ALLOWED_WORLD_LAYERS.has(opts.layer)) ? opts.layer : 'rift',
  };
  if (opts?.tier !== undefined) payload.tier = Math.max(1, Math.min(10, Math.round(Number(opts.tier || 1))));
  if (opts?.wave !== undefined) payload.wave = Math.max(0, Math.min(10, Math.round(Number(opts.wave || 1))));
  if (opts?.seed !== undefined && Number.isFinite(Number(opts.seed))) payload.seed = Math.round(Number(opts.seed));
  return broadcastAction(game, 'rift_join', payload);
}

export function broadcastRiftLeave(game, runId = '', reason = 'retreat') {
  const mp = game?.multiplayer;
  if (!mp) return false;
  const rid = sanitizeText(String(runId || game?.expeditions?.runId || mp.activeRiftSync?.runId || mp.activeRiftSync?.riftId || ''), '', 64);
  if (!rid) return false;
  mp._participatedRifts?.delete?.(rid);
  if (!mp.connected) return false;
  return broadcastAction(game, 'rift_leave', {
    runId: rid,
    riftId: rid,
    reason: sanitizeText(String(reason || 'retreat'), 'retreat', 32),
  });
}

export function broadcastRiftWaveSync(game, summary = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected || !summary || typeof summary !== 'object') return false;
  const runId = sanitizeText(String(summary.runId || summary.riftId || mp.activeRiftSync?.runId || mp.activeRiftSync?.riftId || ''), '', 64);
  if (!runId) return false;
  const payload = {
    runId,
    riftId: runId,
    tier: Math.max(1, Math.min(10, Math.round(Number(summary.tier || 1)))),
    wave: Math.max(0, Math.round(Number(summary.wave || 1))),
    maxWaves: Math.max(1, Math.round(Number(summary.maxWaves || 4))),
    remaining: Math.max(0, Math.round(Number(summary.remaining || 0))),
    state: sanitizeText(String(summary.state || 'active'), 'active', 24),
    bossHp: Math.max(0, Math.round(Number(summary.bossHp || 0))),
    bossMaxHp: Math.max(0, Math.round(Number(summary.bossMaxHp || 0))),
  };
  if (summary.seed !== undefined && Number.isFinite(Number(summary.seed))) payload.seed = Math.round(Number(summary.seed));
  if (summary.elapsedSec !== undefined && Number.isFinite(Number(summary.elapsedSec))) payload.elapsedSec = Number(summary.elapsedSec);
  if (summary.parSec !== undefined && Number.isFinite(Number(summary.parSec))) payload.parSec = Math.round(Number(summary.parSec));
  if (summary.waveProgressPct !== undefined && Number.isFinite(Number(summary.waveProgressPct))) payload.waveProgressPct = Math.round(Number(summary.waveProgressPct));
  if (summary.speedBonusEligible !== undefined) payload.speedBonusEligible = !!summary.speedBonusEligible;
  return broadcastAction(game, 'rift_wave_sync', payload);
}

export function broadcastRiftBossLoot(game, payload = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected) return false;
  const runId = sanitizeText(String(payload.runId || payload.riftId || mp.activeRiftSync?.runId || mp.activeRiftSync?.riftId || ''), '', 64);
  if (!runId) return false;
  // #24：登记共享 (runId, playerId) 幂等结算集合，防止房主本地领完后又从广播重复领第二份！
  claimRiftLootSettlement(game, runId, mp.playerId || 'local');
  if (!(mp._participatedRifts instanceof Set)) mp._participatedRifts = new Set();
  mp._participatedRifts.add(runId);
  const p = game?.player || {};
  const partSet = mp._riftParticipantsByRun?.get?.(runId);
  const participants = Array.isArray(payload.participants)
    ? [...payload.participants]
    : (partSet ? Array.from(partSet) : undefined);
  return broadcastAction(game, 'rift_boss_loot', {
    runId,
    riftId: runId,
    tier: Math.max(1, Math.min(10, Math.round(Number(payload.tier || 1)))),
    bossName: sanitizeText(String(payload.bossName || '秘境魔将'), '秘境魔将', 24),
    x: Math.round(Number(payload.x ?? p.x ?? 0)),
    y: Math.round(Number(payload.y ?? p.y ?? 0)),
    ...(Array.isArray(participants) && participants.length > 0 ? { participants } : {}),
  });
}

export function acceptPendingRiftInvite(game) {
  const mp = game?.multiplayer;
  if (!mp || !mp.pendingRiftInvite) return { ok: false, reason: 'no_invite' };
  const rawInvite = mp.pendingRiftInvite;
  const runId = sanitizeText(String(rawInvite.runId || rawInvite.riftId || ''), '', 64);
  // #23：接入房主最新权威波次（从 _riftAuthoritativeState / activeRiftSync 合并，严禁回退至过期波次！）
  const authRec = (runId && mp._riftAuthoritativeState instanceof Map) ? mp._riftAuthoritativeState.get(runId) : null;
  const syncRec = (runId && mp.activeRiftSync && (mp.activeRiftSync.runId === runId || mp.activeRiftSync.riftId === runId))
    ? mp.activeRiftSync
    : null;
  const authWave = Math.max(
    Math.max(1, Math.round(Number(rawInvite.wave || 1))),
    Number(authRec?.wave || 1),
    Number(syncRec?.wave || 1)
  );
  const invite = {
    ...rawInvite,
    runId,
    riftId: runId,
    tier: Math.max(1, Math.min(10, Math.round(Number(authRec?.tier ?? syncRec?.tier ?? rawInvite.tier ?? 1)))),
    wave: authWave,
    maxWaves: Math.max(1, Math.round(Number(authRec?.maxWaves ?? syncRec?.maxWaves ?? rawInvite.maxWaves ?? 4))),
    seed: Math.round(Number(authRec?.seed ?? syncRec?.seed ?? rawInvite.seed ?? mp.worldSeed ?? 2026)),
  };

  let joinRes = null;
  if (typeof game?.startCoopRiftFromInvite === 'function') {
    try { joinRes = game.startCoopRiftFromInvite(invite); } catch (err) { joinRes = { ok: false, reason: err?.message || 'join_error' }; }
  } else if (typeof ExpeditionsMod.joinCoopRiftFromInvite === 'function') {
    try { joinRes = ExpeditionsMod.joinCoopRiftFromInvite(game, invite); } catch (err) { joinRes = { ok: false, reason: err?.message || 'join_error' }; }
  }
  if (joinRes && typeof joinRes === 'object' && joinRes.ok === false) {
    return { ok: false, reason: joinRes.reason || 'join_failed', invite, joinRes };
  }
  mp.pendingRiftInvite = null;
  if (runId) {
    if (!(mp._participatedRifts instanceof Set)) mp._participatedRifts = new Set();
    mp._participatedRifts.add(runId);
    broadcastRiftJoin(game, runId, {
      tier: invite.tier,
      wave: invite.wave,
      seed: invite.seed,
    });
  }
  return { ok: true, invite, runId, wave: invite.wave, joinRes };
}

export function acceptPendingRealmInvite(game) {
  const mp = game?.multiplayer;
  if (!mp || !mp.pendingRealmInvite) return { ok: false, reason: 'no_invite' };
  const invite = { ...mp.pendingRealmInvite };
  try {
    const res = RealmMod.joinCoopSecretRealm(game, invite);
    if (res?.ok) {
      mp.pendingRealmInvite = null;
    }
    return res || { ok: false, reason: 'join_failed' };
  } catch (err) {
    return { ok: false, reason: err?.message || 'join_error' };
  }
}

export function acceptPendingSpaceInvite(game) {
  const mp = game?.multiplayer;
  if (!mp || !mp.pendingSpaceInvite) return { ok: false, reason: 'no_invite' };
  const invite = { ...mp.pendingSpaceInvite };
  try {
    const res = SpaceBattleMod.joinCoopSpaceBattle(game, invite);
    if (res?.ok) {
      mp.pendingSpaceInvite = null;
    }
    return res || { ok: false, reason: 'join_failed' };
  } catch (err) {
    return { ok: false, reason: err?.message || 'join_error' };
  }
}

// ============================================================================
//  状态查询接口（供 renderer.js 与 ui.js 零耦合读取）
// ============================================================================
export function getRemotePlayers(game, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp || !Array.isArray(mp.remotePlayers)) return [];
  if (opts?.includeOtherLayers) return mp.remotePlayers;
  const curLayer = normalizeCoopLayer(game?.activeLayer || 'surface');
  return mp.remotePlayers.filter((rp) => rp && (!rp.layer || normalizeCoopLayer(rp.layer, 'surface') === curLayer));
}

export function getMultiplayerStatus(game) {
  const mp = game?.multiplayer;
  const treasury = game?.coopTreasury && typeof game.coopTreasury === 'object'
    ? game.coopTreasury
    : { items: {}, logs: [], rev: 0 };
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
      wsBase: resolveCoopWsBase(),
      gunnerVehicleId: null,
      pendingRiftInvite: null,
      activeRiftSync: null,
      pendingRealmInvite: null,
      pendingSpaceInvite: null,
      coopTreasury: treasury,
      rttMs: 0,
      lastError: '',
      peers: [],
    };
  }
  const activeWsBase = mp._wsBase || resolveCoopWsBase();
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
    inviteUrl: mp.roomCode ? getInviteUrl(mp.roomCode, { wsBase: activeWsBase, lanOrigin: mp._lanOrigin }) : '',
    wsBase: activeWsBase,
    gunnerVehicleId: mp.gunnerVehicleId || null,
    pendingRiftInvite: mp.pendingRiftInvite || null,
    activeRiftSync: mp.activeRiftSync || null,
    pendingRealmInvite: mp.pendingRealmInvite || null,
    pendingSpaceInvite: mp.pendingSpaceInvite || null,
    coopTreasury: treasury,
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
