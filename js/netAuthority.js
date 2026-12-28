import { titanWarnings } from './titanTerritory.js';
import { packSummon, restoreSummon } from './duelTrials.js';
import { fieldSerial, appendReleases, beginFieldSync, witnessField, confirmField } from './duelField.js';
// 灵枢纪元：万象宗门 — 单联统一权威命令总线、状态同步通道与分账托管引擎 (js/netAuthority.js)
// 职责：
//   1. 严格保持 ESM 依赖图无环：仅导入核心注册表、事件总线与玩法域模块，绝不静态导入 multiplayer.js 或 DOM/UI
//   2. 实现单人/房主同步直通、联机客机分账托管 RPC (coop_rpc_req / coop_rpc_ack) 与房主幂等防重放
//   3. 注册 4 条哈希去重同步通道 (coop_treasury / pastoral_artisan / sandbox_fusion / fortress_state)
//   4. 驱动 5Hz 房主权威敌怪同步与 60FPS 客机平滑插值 (enemy_sync)
//   5. 提供 <128KB 紧凑增量全量快照序列化与无损客机水合 (host_snapshot) 及房主迁移无缝接管

import * as CoreRegistry from './coreRegistry.js';
import { canPocketAccept, receiveToPocket, isPlayerNearStorage, reconcilePocketAndStorage, spendPersonalGoods } from './coreOverhaul.js';
import { emitGameEvent, STANDARD_GAME_EVENTS } from './eventBus.js';
import * as WorldMod from './world.js';
import * as EntitiesMod from './entities.js';
import * as Farming from './farming.js';
import * as Ranching from './ranching.js';
import * as ArtisanMachines from './artisanMachines.js';
import * as Orchard from './orchardWorks.js';
import * as FarmEconomy from './farmEconomy.js';
import * as TownFavors from './townFavors.js';
import * as LivingWorld from './livingWorld.js';
import * as SandboxFusion from './sandboxFusion.js';
import * as FortressMod from './dwarfFortress.js';
import * as Factory from './factory.js';
import { TILE_SIZE, RECIPES, ITEMS, BEAST_SPECIES } from './config.js';

const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'prototype',
  'constructor',
  'toString',
  'valueOf',
  'toJSON',
]);
const SAFE_ID_RE = /^[a-zA-Z0-9_.:-]{1,64}$/;
const VALID_QUALITIES = new Set(['normal', 'silver', 'gold']);
const VALID_SOURCES = new Set(['farm', 'crafted', 'market', 'legacy']);
const VALID_FERT_IDS = new Set(['fertilizer', 'fert_speed', 'fert_quality', 'fert_retain']);
const SYNCABLE_ENEMY_LAYERS = ['surface', 'cavern', 'cavern_z2', 'cavern_z3', 'siege'];
const SYNCABLE_ENEMY_LAYER_SET = new Set(SYNCABLE_ENEMY_LAYERS);
const VALID_WORLD_LAYERS = new Set(['surface', 'cavern', 'cavern_z2', 'cavern_z3', 'siege']);

const RPC_TIMEOUT_MS = 8000;
const MAX_PROCESSED_RPC_IDS = 512;
const MAX_CLAIMED_DROP_IDS = 512;
const MAX_ACTIVE_DROPS = 64;
const MAX_TREASURY_LOGS = 64;
const ENEMY_SYNC_INTERVAL_SEC = 0.20;
const MAX_ENEMIES_PER_LAYER = 64;
const SNAPSHOT_HEARTBEAT_SEC = 45.0;
const DEFAULT_MAX_SNAPSHOT_BYTES = 122000;
const STATE_PAYLOAD_BYTES = 62000; // Leave space for the enclosing action and room metadata.
const encoder = new TextEncoder();
const jsonBytes = value => encoder.encode(JSON.stringify(value)).length;
const RPC_RATE_BURST = 16;

let _reqCounter = 1;
let _dropCounter = 1;
let _builtinsRegistered = false;

// =========================================================================
// 通用校验、安全拷贝与运行时传输桥接
// =========================================================================
function isPlainObject(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function isSafeItemId(id) {
  return typeof id === 'string' && SAFE_ID_RE.test(id) && !FORBIDDEN_KEYS.has(id);
}

function isPositiveSafeInt(n) {
  return typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function cleanText(s, fallback = '', maxLen = 32) {
  const cleaned = String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeLayer(layer, fallback = 'surface') {
  return (typeof layer === 'string' && VALID_WORLD_LAYERS.has(layer)) ? layer : fallback;
}

function hasForbiddenKeyShallow(obj) {
  if (!obj || typeof obj !== 'object') return false;
  const keys = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < keys.length; i++) {
    if (FORBIDDEN_KEYS.has(keys[i])) return true;
  }
  return false;
}

function hasForbiddenKeyDeep(obj, depth = 0) {
  if (depth > 12 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      if (hasForbiddenKeyDeep(obj[i], depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.getOwnPropertyNames(obj);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasForbiddenKeyDeep(obj[k], depth + 1)) return true;
  }
  return false;
}

function sanitizeItemMap(raw) {
  const out = {};
  if (!isPlainObject(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!isSafeItemId(k)) continue;
    const qty = Math.floor(Number(v));
    if (Number.isSafeInteger(qty) && qty > 0) out[k] = qty;
  }
  return out;
}

function addBoundedSet(set, value, maxSize) {
  if (set.has(value)) return;
  set.add(value);
  while (set.size > maxSize) {
    const first = set.values().next().value;
    set.delete(first);
  }
}

function makeReqId(game) {
  const pid = cleanText(game?.multiplayer?.playerId || 'local', 'local', 16);
  const seq = (_reqCounter++).toString(36);
  const ts = Date.now().toString(36);
  return `rpc_${pid}_${ts}_${seq}`.slice(0, 64);
}

function makeDropId(game) {
  const pid = cleanText(game?.multiplayer?.playerId || 'host', 'host', 16);
  const seq = (_dropCounter++).toString(36);
  const ts = Date.now().toString(36);
  return `drop_${pid}_${ts}_${seq}`.slice(0, 64);
}

function localSimSeconds(game) {
  if (Number.isFinite(game?.farm?.ticks)) {
    return game.farm.ticks * 0.5 + (Number(game.farm.accumulator) || 0);
  }
  if (Number.isFinite(game?.elapsed)) return game.elapsed;
  return (((Number(game?.day) || 1) - 1) * 24 + (Number(game?.timeOfDay) || 0)) * 4;
}

function resolveWorldByLayer(game, layer) {
  const key = sanitizeLayer(layer || game?.activeLayer || 'surface');
  return game?.worlds?.[key] || (key === game?.activeLayer ? game?.getCurrentWorld?.() : null) || null;
}

function sendCoopAction(game, kind, payload = {}, opts = {}) {
  const mp = game?.multiplayer;
  if (!mp || !mp.connected) return false;
  if (typeof mp.sendAuthorityAction === 'function') {
    try {
      return mp.sendAuthorityAction(kind, payload, opts) !== false;
    } catch (_) {
      return false;
    }
  }
  if (typeof mp.broadcastAction === 'function') {
    try {
      const res = mp.broadcastAction.length >= 3
        ? mp.broadcastAction(game, kind, payload)
        : mp.broadcastAction(kind, payload);
      return res !== false;
    } catch (_) {
      return false;
    }
  }
  if (typeof game?._mpBroadcastAction === 'function') {
    try {
      return game._mpBroadcastAction(kind, payload, opts) !== false;
    } catch (_) {
      return false;
    }
  }
  const ws = mp._ws;
  if (ws && ws.readyState === 1 && typeof ws.send === 'function') {
    const outPayload = { ...payload };
    if (mp.worldId && outPayload.worldId === undefined) outPayload.worldId = mp.worldId;
    if (Number.isFinite(Number(mp.worldSeed)) && outPayload.worldSeed === undefined) {
      outPayload.worldSeed = Number(mp.worldSeed);
    }
    try {
      ws.send(JSON.stringify({
        type: 'action',
        kind,
        payload: outPayload,
        layer: opts.layer || outPayload.layer || game?.activeLayer || 'surface',
      }));
      return true;
    } catch (_) {
      return false;
    }
  }
  return false;
}

// =========================================================================
// 1. 权威判定与状态初始化
// =========================================================================
export function isAuthoritativeHost(game) {
  return CoreRegistry.hasSimulationAuthority(game);
}

export function ensureCoopTreasury(game) {
  if (!game || typeof game !== 'object') {
    return { items: {}, logs: [], rev: 0 };
  }
  if (!isPlainObject(game.coopTreasury)) {
    game.coopTreasury = { items: {}, logs: [], rev: 0 };
  }
  if (!isPlainObject(game.coopTreasury.items)) {
    game.coopTreasury.items = {};
  }
  if (!Array.isArray(game.coopTreasury.logs)) {
    game.coopTreasury.logs = [];
  }
  if (!Number.isSafeInteger(game.coopTreasury.rev) || game.coopTreasury.rev < 0) {
    game.coopTreasury.rev = 0;
  }
  return game.coopTreasury;
}

export function ensureNetAuthorityState(game) {
  if (!game || typeof game !== 'object') return null;
  if (!game._netAuthority || typeof game._netAuthority !== 'object') {
    game._netAuthority = {
      pendingRpcs: new Map(),
      escrow: new Map(),
      processedRpcIds: new Set(),
      channelTimers: new Map(),
      channelHashes: new Map(),
      enemySyncAcc: 0,
      snapshotAcc: 0,
      snapshotRev: 0,
      dirtyChannels: new Set(),
      activeDrops: new Map(),
      claimedDropIds: new Set(),
      stateSyncRev: 0,
      enemySyncRev: 0,
      lastSnapshotPatchSeq: 0,
      rateBuckets: new Map(),
    };
  }
  const st = game._netAuthority;
  if (!(st.pendingRpcs instanceof Map)) st.pendingRpcs = new Map();
  if (!(st.escrow instanceof Map)) st.escrow = new Map();
  if (!(st.processedRpcIds instanceof Set)) st.processedRpcIds = new Set();
  if (!(st.receivedRevs instanceof Map)) st.receivedRevs = new Map();
  if (!(st.channelTimers instanceof Map)) st.channelTimers = new Map();
  if (!(st.channelHashes instanceof Map)) st.channelHashes = new Map();
  if (!(st.dirtyChannels instanceof Set)) st.dirtyChannels = new Set();
  if (!(st.activeDrops instanceof Map)) st.activeDrops = new Map();
  if (!(st.claimedDropIds instanceof Set)) st.claimedDropIds = new Set();
  if (!(st.rateBuckets instanceof Map)) st.rateBuckets = new Map();
  if (!Number.isFinite(st.enemySyncAcc)) st.enemySyncAcc = 0;
  if (!Number.isFinite(st.snapshotAcc)) st.snapshotAcc = 0;
  if (!Number.isSafeInteger(st.snapshotRev)) st.snapshotRev = 0;
  if (!Number.isSafeInteger(st.stateSyncRev)) st.stateSyncRev = 0;
  if (!Number.isSafeInteger(st.enemySyncRev)) st.enemySyncRev = 0;
  if (!Number.isSafeInteger(st.lastSnapshotPatchSeq)) st.lastSnapshotPatchSeq = 0;

  if (game.multiplayer && typeof game.multiplayer === 'object') {
    game.multiplayer._rpcEscrow = st.escrow;
  }
  return st;
}

export function initNetAuthority(game) {
  bindTransportAdapter();
  ensureBuiltinsRegistered();
  if (!game || typeof game !== 'object') return null;
  ensureCoopTreasury(game);
  return ensureNetAuthorityState(game);
}

// 客机晋升房主过渡保护：不触碰 _coopSaveIsolated，也不绕过非联机或 isHost:false 的单测契约
function runAsAuthoritativeHost(game, fn) {
  const promotedIsolated = Boolean(
    game
    && game.isHost !== false
    && game.multiplayer?.connected
    && game.multiplayer.isHost === true
    && (game._isCoopIsolatedWorld || game._inCoopIsolatedWorld)
  );
  if (!promotedIsolated) return fn();
  const prevIso = game._isCoopIsolatedWorld;
  const prevInIso = game._inCoopIsolatedWorld;
  game._isCoopIsolatedWorld = false;
  game._inCoopIsolatedWorld = false;
  try {
    return fn();
  } finally {
    game._isCoopIsolatedWorld = prevIso;
    game._inCoopIsolatedWorld = prevInIso;
  }
}

// =========================================================================
// 2. 分账安全库存工具与客机输入托管 (Guest Escrow)
// =========================================================================
const PREMIUM_ORDER = { normal: 0, silver: 1, gold: 2 };

function normalizeEscrowSpec(itemMap) {
  const list = [];
  if (Array.isArray(itemMap)) {
    for (const entry of itemMap) {
      if (!entry || !isSafeItemId(entry.itemId)) return null;
      const qty = Math.floor(Number(entry.quantity ?? entry.qty ?? 0));
      if (!isPositiveSafeInt(qty)) return null;
      list.push({ itemId: entry.itemId, quantity: qty });
    }
    return list;
  }
  if (isPlainObject(itemMap)) {
    for (const [itemId, rawQty] of Object.entries(itemMap)) {
      if (!isSafeItemId(itemId)) return null;
      const qty = Math.floor(Number(rawQty));
      if (!isPositiveSafeInt(qty)) return null;
      list.push({ itemId, quantity: qty });
    }
    return list;
  }
  return null;
}

function debitLocalInventory(game, itemId, qty, eligible = null) {
  if (!game || typeof game !== 'object' || !isSafeItemId(itemId) || !isPositiveSafeInt(qty)) {
    return { ok: false, reason: 'invalid_quantity' };
  }
  const inv = game.inv;
  const cur = Math.floor(Number(inv?.[itemId]) || 0);
  if (!Number.isSafeInteger(cur) || cur < qty) {
    return { ok: false, reason: 'insufficient_stock' };
  }
  if (eligible) {
    const available = (game.farmEconomy?.ledger || []).reduce((n, lot) =>
      n + (lot.itemId === itemId && eligible(lot) ? lot.quantity : 0), 0);
    if (available < qty) return { ok: false, reason: 'insufficient_production' };
  }
  if (itemId === 'credits' || itemId === 'science' || !game.farmEconomy) {
    inv[itemId] = cur - qty;
    game.syncBackpack?.();
    return {
      ok: true,
      lots: [{ itemId, quantity: qty, source: 'legacy', quality: 'normal', harvestedDay: 0 }],
    };
  }
  if (isAuthoritativeHost(game)) {
    const res = runAsAuthoritativeHost(game, () => FarmEconomy.consumeLedgerStock(game, itemId, qty));
    if (res?.ok) {
      return { ok: true, lots: res.batches || [{ itemId, quantity: qty, source: 'legacy', quality: 'normal', harvestedDay: 0 }] };
    }
  }
  // 客机或非标准物品直接从本地行囊与本地账本扣除，完整保留批次品质与来源以便失败退还
  inv[itemId] = cur - qty;
  const lots = [];
  let remaining = qty;
  const ledger = Array.isArray(game.farmEconomy?.ledger) ? game.farmEconomy.ledger : null;
  if (ledger) {
    const matching = ledger
      .filter((b) => b && b.itemId === itemId && Number(b.quantity) > 0 && (!eligible || eligible(b)))
      .sort((a, b) => (PREMIUM_ORDER[a.quality] ?? 0) - (PREMIUM_ORDER[b.quality] ?? 0)
        || (Number(a.harvestedDay) || 0) - (Number(b.harvestedDay) || 0));
    for (const b of matching) {
      if (remaining <= 0) break;
      const take = Math.min(remaining, Math.floor(Number(b.quantity) || 0));
      if (take <= 0) continue;
      b.quantity -= take;
      remaining -= take;
      lots.push({
        itemId,
        quantity: take,
        source: VALID_SOURCES.has(b.source) ? b.source : 'legacy',
        quality: VALID_QUALITIES.has(b.quality) ? b.quality : 'normal',
        harvestedDay: Number.isSafeInteger(b.harvestedDay) ? b.harvestedDay : 0,
        batchId: typeof b.batchId === 'string' ? b.batchId : undefined,
      });
    }
    game.farmEconomy.ledger = ledger.filter((b) => b && Number(b.quantity) > 0);
  }
  if (remaining > 0) {
    lots.push({ itemId, quantity: remaining, source: 'legacy', quality: 'normal', harvestedDay: 0 });
  }
  game.syncBackpack?.();
  return { ok: true, lots };
}

function creditLocalInventory(game, entries) {
  if (!game || typeof game !== 'object' || !Array.isArray(entries) || entries.length === 0) return 0;
  game.inv = game.inv || {};
  let credited = 0;
  const eco = game.farmEconomy && Array.isArray(game.farmEconomy.ledger) ? game.farmEconomy : null;
  for (const entry of entries) {
    if (!entry || !isSafeItemId(entry.itemId)) continue;
    const qty = Math.floor(Number(entry.quantity ?? entry.qty ?? 0));
    if (!isPositiveSafeInt(qty)) continue;
    const cur = Math.floor(Number(game.inv[entry.itemId]) || 0);
    const next = cur + qty;
    if (!Number.isSafeInteger(next)) continue;
    game.inv[entry.itemId] = next;
    credited += qty;

    if (eco && entry.itemId !== 'credits' && entry.itemId !== 'science') {
      const src = VALID_SOURCES.has(entry.source) ? entry.source : 'legacy';
      const qual = src === 'legacy' ? 'normal' : (VALID_QUALITIES.has(entry.quality) ? entry.quality : 'normal');
      const hDay = src === 'legacy'
        ? 0
        : Math.max(1, Math.floor(Number(entry.harvestedDay ?? game.day) || 1));
      let batchId = typeof entry.batchId === 'string' && entry.batchId ? entry.batchId : null;
      if (batchId) {
        const existing = eco.ledger.find((b) => b && b.batchId === batchId && b.itemId === entry.itemId &&
          b.quality === qual && b.source === src && b.harvestedDay === hDay);
        if (existing) {
          existing.quantity += qty;
          continue;
        }
      }
      if (!batchId || eco.ledger.some((b) => b && b.batchId === batchId)) {
        const nextSeq = Number.isSafeInteger(eco.nextBatch) && eco.nextBatch > 0 ? eco.nextBatch : 1;
        eco.nextBatch = nextSeq;
        do { batchId = 'coop:' + eco.nextBatch++; } while (eco.ledger.some(b => b?.batchId === batchId));
      }
      eco.ledger.push({
        itemId: entry.itemId,
        quantity: qty,
        source: src,
        quality: qual,
        harvestedDay: hDay,
        batchId,
      });
    }
  }
  if (credited > 0) game.syncBackpack?.();
  return credited;
}

export function escrowGuestItems(game, reqId, itemMap, eligible = null, fieldCost = false, pocketOnly = false) {
  if (!game || typeof game !== 'object' || typeof reqId !== 'string' || !reqId) {
    return { ok: false, reason: 'invalid_escrow' };
  }
  const st = ensureNetAuthorityState(game);
  if (st.escrow.has(reqId)) {
    return { ok: false, reason: 'duplicate_escrow' };
  }
  const items = normalizeEscrowSpec(itemMap);
  if (!items) return { ok: false, reason: 'invalid_escrow_items' };
  if (items.length === 0) {
    return { ok: true, lots: [] };
  }

  // 野外下单以发起时的行囊为准，待确认期间不能在另一笔订单中重复使用。
  const carried = game.coreOverhaul && (pocketOnly || (fieldCost && !isPlayerNearStorage(game).ok));
  if (carried) reconcilePocketAndStorage(game);
  const held = new Map();
  // 先全量预检库存，避免中途扣一半失败
  const totals = new Map();
  for (const row of items) {
    totals.set(row.itemId, (totals.get(row.itemId) || 0) + row.quantity);
  }
  for (const [itemId, needed] of totals.entries()) {
    const have = Math.floor(Number(game.inv?.[itemId]) || 0);
    if (carried) held.set(itemId,game.coreOverhaul.pocket[itemId] || 0);
    if (!Number.isSafeInteger(have) || have < needed || (carried && held.get(itemId)<needed)) {
      return { ok: false, reason: 'insufficient_stock', missing: itemId };
    }
  }

  const allLots = [];
  for (const [itemId, needed] of totals.entries()) {
    const res = debitLocalInventory(game, itemId, needed, eligible);
    if (!res.ok) {
      if (allLots.length > 0) creditLocalInventory(game, allLots);
      return res;
    }
    for (const lot of res.lots) allLots.push(lot);
  }

  if (carried) {
    for (const [id,n] of totals) game.coreOverhaul.pocket[id]=held.get(id)-n;
    reconcilePocketAndStorage(game);
  }
  st.escrow.set(reqId, {
    reqId,
    pocketDebit: carried ? [...totals] : null,
    targetHostId: String(game.multiplayer?.hostId || ''),
    createdAt: Date.now(),
    lots: allLots,
  });
  return { ok: true, lots: allLots };
}

export function commitGuestEscrow(game, reqId) {
  const st = ensureNetAuthorityState(game);
  if (!st || typeof reqId !== 'string') return false;
  return st.escrow.delete(reqId);
}

export function refundGuestEscrow(game, reqId) {
  const st = ensureNetAuthorityState(game);
  if (!st || typeof reqId !== 'string') return false;
  const entry = st.escrow.get(reqId);
  if (!entry) return false;
  st.escrow.delete(reqId);
  if (Array.isArray(entry.lots) && entry.lots.length > 0) {
    creditLocalInventory(game, entry.lots);
    if (entry.pocketDebit && game.coreOverhaul) {
      const pack=game.coreOverhaul.pocket;
      for (const [id,n] of entry.pocketDebit) pack[id]=(pack[id]||0)+n;
      // 等待中若已装满，其余退到仓库。切换地图也不改变原始扣料位置。
      reconcilePocketAndStorage(game);
    }
  }
  return true;
}

export function refundAllGuestEscrowsForHost(game, targetHostId = '') {
  const st = ensureNetAuthorityState(game);
  if (!st) return 0;
  let refunded = 0;
  for (const [reqId, entry] of Array.from(st.escrow.entries())) {
    if (!targetHostId || !entry.targetHostId || entry.targetHostId === targetHostId) {
      if (refundGuestEscrow(game, reqId)) refunded += 1;
    }
  }
  return refunded;
}

// 在房主执行客机发起的领域操作时，临时隔离房主私有背包、账本、玩家属性与音效弹窗，确保零串账零复制
function runWithIsolatedWallet(game, escrowLots, fn, opts = {}) {
  const origInv = game.inv;
  const origEco = game.farmEconomy;
  const origSyncBackpack = game.syncBackpack;
  const origAddItem = game.addItem;
  const origConsumeCost = game.consumeCost;
  const origToast = game.toast;
  const origAudio = game.audio;
  const origPlayer = game.player;
  const origActiveLayer = game.activeLayer;
  const origOwnedEquip = game.ownedEquip;
  const hadConsumeCost = Object.prototype.hasOwnProperty.call(game, 'consumeCost');
  const hadOwnedEquip = Object.prototype.hasOwnProperty.call(game, 'ownedEquip');

  const tempInv = Object.create(null);
  const tempLedger = [];
  let seq = 1;
  for (const rawLot of escrowLots || []) {
    if (!rawLot || !isSafeItemId(rawLot.itemId)) continue;
    const qty = Math.floor(Number(rawLot.quantity ?? rawLot.qty ?? 0));
    if (!isPositiveSafeInt(qty)) continue;
    tempInv[rawLot.itemId] = (tempInv[rawLot.itemId] || 0) + qty;
    if (rawLot.itemId !== 'credits' && rawLot.itemId !== 'science') {
      const src = VALID_SOURCES.has(rawLot.source) ? rawLot.source : 'legacy';
      const qual = src === 'legacy' ? 'normal' : (VALID_QUALITIES.has(rawLot.quality) ? rawLot.quality : 'normal');
      tempLedger.push({
        itemId: rawLot.itemId,
        quantity: qty,
        source: src,
        quality: qual,
        harvestedDay: src === 'legacy' ? 0 : Math.max(1, Math.floor(Number(rawLot.harvestedDay || game.day) || 1)),
        batchId: `escrow:${seq++}`,
      });
    }
  }

  const initialBatchCount = seq;
  const tempEco = {
    version: 1,
    ledger: tempLedger,
    nextBatch: seq,
    offerDay: 0,
    offers: [],
    acceptedId: null,
    shippingBin: [],
    lastShippingDay: 0,
    lastShipment: null,
  };

  const extraGrants = [];
  const dummyPlayer = opts.isolatePlayer
    ? {
        x: Number.isFinite(Number(opts.actorX)) ? Number(opts.actorX) : (origPlayer?.x ?? 0),
        y: Number.isFinite(Number(opts.actorY)) ? Number(opts.actorY) : (origPlayer?.y ?? 0),
        hp: 0,
        maxHp: 1_000_000,
        qi: 0,
        maxQi: 1_000_000,
        hunger: 0,
        maxHunger: 1_000_000,
        sanity: 0,
        maxSanity: 1_000_000,
        cult: 0,
        pastoralBuffs: [],
      }
    : null;

  const fusion = SandboxFusion.ensureSandboxFusionState(game);
  const freshness = fusion.freshness;
  fusion.freshness = { ...freshness };
  game.inv = tempInv;
  game.farmEconomy = tempEco;
  game.syncBackpack = () => {};
  game.addItem = (itemId, qty = 1) => {
    const n = Math.floor(Number(qty) || 0);
    if (!isSafeItemId(itemId) || !isPositiveSafeInt(n)) return false;
    tempInv[itemId] = (tempInv[itemId] || 0) + n;
    extraGrants.push({ itemId, qty: n, quantity: n, quality: 'normal', source: 'legacy' });
    return true;
  };
  game.consumeCost = (cost) => {
    if (!isPlainObject(cost)) return false;
    for (const [k, v] of Object.entries(cost)) {
      const n = Math.floor(Number(v) || 0);
      if (n > 0 && (tempInv[k] || 0) < n) return false;
    }
    for (const [k, v] of Object.entries(cost)) {
      const n = Math.floor(Number(v) || 0);
      if (n > 0) tempInv[k] = (tempInv[k] || 0) - n;
    }
    return true;
  };
  game.toast = () => {};
  game.audio = null;
  if (dummyPlayer) game.player = dummyPlayer;
  if (opts.actorLayer && VALID_WORLD_LAYERS.has(opts.actorLayer)) {
    game.activeLayer = opts.actorLayer;
  }
  if (Array.isArray(opts.mergedOwnedEquip)) {
    game.ownedEquip = opts.mergedOwnedEquip;
  }

  try {
    const res = runAsAuthoritativeHost(game, fn);
    const mintedBatches = tempEco.ledger
      .filter((b) => b && b.quantity > 0 && !String(b.batchId || '').startsWith('escrow:'))
      .map((b) => ({
        itemId: b.itemId,
        qty: b.quantity,
        quantity: b.quantity,
        quality: b.quality || 'normal',
        source: b.source || 'legacy',
        harvestedDay: b.harvestedDay || 0,
        batchId: b.batchId,
      }));
    // 合并未进账本的 extraGrants（如 credits / science / addItem 直发）
    const ledgerTotals = new Map();
    for (const b of mintedBatches) {
      ledgerTotals.set(b.itemId, (ledgerTotals.get(b.itemId) || 0) + b.quantity);
    }
    for (const g of extraGrants) {
      if (g.itemId === 'credits' || g.itemId === 'science' || !ledgerTotals.has(g.itemId)) {
        mintedBatches.push(g);
      }
    }
    return {
      res,
      tempInv,
      tempEco,
      mintedBatches,
      extraGrants,
      initialBatchCount,
      dummyPlayer,
    };
  } finally {
    fusion.freshness = freshness;
    game.inv = origInv;
    game.farmEconomy = origEco;
    game.syncBackpack = origSyncBackpack;
    game.addItem = origAddItem;
    if (hadConsumeCost) game.consumeCost = origConsumeCost;
    else delete game.consumeCost;
    game.toast = origToast;
    game.audio = origAudio;
    if (dummyPlayer) game.player = origPlayer;
    if (opts.actorLayer && VALID_WORLD_LAYERS.has(opts.actorLayer)) {
      game.activeLayer = origActiveLayer;
    }
    if (Array.isArray(opts.mergedOwnedEquip)) {
      if (hadOwnedEquip) game.ownedEquip = origOwnedEquip;
      else delete game.ownedEquip;
    }
  }
}

function sanitizeAckResult(res) {
  if (!res || typeof res !== 'object') return { ok: res !== false };
  const out = {};
  for (const [k, v] of Object.entries(res)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      out[k] = v;
    } else if (Array.isArray(v)) {
      try {
        out[k] = JSON.parse(JSON.stringify(v));
      } catch (_) {}
    } else if (isPlainObject(v)) {
      // 跳过含大型循环引用的 tile/world/drill 实例，仅保留纯数据字段
      if (v.chunks instanceof Map || Array.isArray(v.tiles)) continue;
      try {
        out[k] = JSON.parse(JSON.stringify(v));
      } catch (_) {}
    }
  }
  return out;
}

// =========================================================================
// 3. 运输适配器绑定 (Tier-0 CoreRegistry -> Tier-2 NetAuthority)
// =========================================================================
function checkRateBucket(st, key, rateLimitMs) {
  if (!rateLimitMs || rateLimitMs <= 0) return true;
  const now = Date.now();
  let bucket = st.rateBuckets.get(key);
  if (!bucket) {
    bucket = { tokens: RPC_RATE_BURST, lastAt: now };
    st.rateBuckets.set(key, bucket);
    if (st.rateBuckets.size > 256) {
      const oldest = st.rateBuckets.keys().next().value;
      st.rateBuckets.delete(oldest);
    }
  }
  const elapsed = Math.max(0, now - bucket.lastAt);
  if (elapsed > 0) {
    bucket.tokens = Math.min(RPC_RATE_BURST, bucket.tokens + elapsed / rateLimitMs);
    bucket.lastAt = now;
  }
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

const NET_TRANSPORT_ADAPTER = Object.freeze({
  sendRpc(game, def, payload = {}, opts = {}) {
    const mp = game?.multiplayer;
    if (!mp || !mp.connected) {
      return { ok: false, reason: 'not_connected' };
    }
    const st = ensureNetAuthorityState(game);
    const reqId = (typeof opts?.reqId === 'string' && opts.reqId && opts.reqId.length <= 64)
      ? opts.reqId
      : makeReqId(game);
    const ctx = opts?.ctx || {
      commandId: def.id,
      actorId: String(mp.playerId || 'guest'),
      actorName: String(mp.nickname || game?.player?.name || '仙友'),
      isCoop: true,
      isHost: false,
      isRemoteGuest: false,
    };

    const rateKey = `out:${def.id}`;
    if (!opts?.bypassRateLimit && !checkRateBucket(st, rateKey, def.rateLimitMs)) {
      return { ok: false, reason: 'rate_limited' };
    }

    if (st.pendingRpcs.has(reqId)) return { ok: false, reason: 'duplicate_request' };
    let wireArgs = isPlainObject(payload) ? { ...payload } : {};
    delete wireArgs._escrowSummary;
    let escrowed = false;
    if (typeof def.prepareGuestEscrow === 'function') {
      const prep = def.prepareGuestEscrow(game, wireArgs, ctx);
      if (prep && prep.ok === false) {
        return { ok: false, reason: prep.reason || 'escrow_failed', ...(prep.missing ? { missing: prep.missing } : {}) };
      }
      if (prep?.patchPayload && isPlainObject(prep.patchPayload)) {
        wireArgs = { ...wireArgs, ...prep.patchPayload };
      }
      if (prep?.items) {
        const escRes = escrowGuestItems(game, reqId, prep.items, prep.eligible, prep.fieldCost === true, prep.pocketOnly === true);
        if (!escRes.ok) return escRes;
        const entry=st.escrow.get(reqId);
        if (entry && prep.craftSpace) {
          entry.craftSpace=prep.craftSpace;
          entry.pocketDebit=prep.pocketDebit;
        }
        escrowed = true;
        if (escRes.lots.length > 0 && !wireArgs.lotMeta) {
          wireArgs.lotMeta = {
            quality: escRes.lots[0].quality || 'normal',
            source: escRes.lots[0].source || 'legacy',
          };
        }
        wireArgs._escrowSummary = escRes.lots.map((l) => ({
          itemId: l.itemId,
          quantity: l.quantity,
          quality: l.quality || 'normal',
          source: l.source || 'legacy',
          harvestedDay: l.harvestedDay || 0,
        }));
      }
    }

    const sent = sendCoopAction(game, 'coop_rpc_req', {
      reqId,
      cmdId: def.id,
      args: wireArgs,
    });
    if (!sent) {
      if (escrowed) refundGuestEscrow(game, reqId);
      return { ok: false, reason: 'send_failed' };
    }

    st.pendingRpcs.set(reqId, {
      reqId,
      cmdId: def.id,
      def,
      payload: wireArgs,
      sentAt: Date.now(),
      targetHostId: String(mp.hostId || ''),
      onAck: typeof opts?.onAck === 'function' ? opts.onAck : null,
      resolve: typeof opts?.resolve === 'function' ? opts.resolve : null,
    });

    return { ok: true, pending: true, reqId, _mode: 'guest' };
  },

  onHostCommandExecuted(game, def, _payload, result, _ctx) {
    if (!result?.ok || !game?.multiplayer?.connected || !isAuthoritativeHost(game)) return;
    if (def?.syncChannel) {
      markSyncChannelDirty(game, def.syncChannel);
    }
  },
});

function bindTransportAdapter() {
  if (CoreRegistry.getNetTransportAdapter() !== NET_TRANSPORT_ADAPTER) {
    CoreRegistry.setNetTransportAdapter(NET_TRANSPORT_ADAPTER);
  }
}

// =========================================================================
// 4. 同步通道脏标记与哈希去重推送
// =========================================================================
export function markSyncChannelDirty(game, channelId) {
  const st = ensureNetAuthorityState(game);
  if (!st || typeof channelId !== 'string' || !channelId) return false;
  st.dirtyChannels.add(channelId);
  return true;
}

export function flushDirtySyncChannels(game, opts = {}) {
  if (!game?.multiplayer?.connected || !isAuthoritativeHost(game)) return false;
  const st = ensureNetAuthorityState(game);
  const force = Boolean(opts?.force);
  const channels = CoreRegistry.listSyncChannels();
  const changed = {};
  const changedIds = [];
  const sentHashes = new Map();

  for (const ch of channels) {
    if (!force && !st.dirtyChannels.has(ch.id)) continue;
    st.dirtyChannels.delete(ch.id);
    st.channelTimers.set(ch.id, 0);

    let sig = null;
    if (ch.dirtySig) {
      try {
        const rawSig = ch.dirtySig(game);
        sig = rawSig === null || rawSig === undefined ? null : String(rawSig);
      } catch (_) {
        sig = null;
      }
    }
    if (!force && sig !== null && st.channelHashes.get(ch.id) === sig) {
      continue;
    }

    let data;
    try {
      data = ch.serializeHost(game);
    } catch (err) {
      console.error(`[NetAuthority] serializeHost error for channel "${ch.id}":`, err);
      continue;
    }

    const hashKey = sig !== null ? sig : safeJsonStringify(data);
    if (!force && st.channelHashes.get(ch.id) === hashKey) {
      continue;
    }
    sentHashes.set(ch.id, hashKey);
    changed[ch.id] = data;
    changedIds.push(ch.id);
  }

  if (changedIds.length === 0) return false;
  const payloadFor = channels => ({
    rev: st.stateSyncRev + 1, ts: Date.now(), channels,
    ...(channels.coop_treasury ? { coopTreasury: channels.coop_treasury } : {}),
  });
  // A large colony must not prevent unrelated channel updates reaching the room.
  const batches = jsonBytes(payloadFor(changed)) <= STATE_PAYLOAD_BYTES
    ? [changed] : changedIds.map(id => ({ [id]: changed[id] }));
  let sent = false;
  for (const channels of batches) {
    const payload = payloadFor(channels);
    const ids = Object.keys(channels);
    // Single oversized channels travel with the larger periodic snapshot.
    if (jsonBytes(payload) > STATE_PAYLOAD_BYTES) continue;
    if (!sendCoopAction(game, 'coop_state_sync', payload)) {
      for (const id of ids) st.dirtyChannels.add(id);
      continue;
    }
    st.stateSyncRev = payload.rev;
    for (const id of ids) st.channelHashes.set(id, sentHashes.get(id));
    sent = true;
  }
  return sent;
}

function safeJsonStringify(val) {
  try {
    return JSON.stringify(val);
  } catch (_) {
    return String(Date.now());
  }
}

function tickSyncChannels(game, dt) {
  const st = ensureNetAuthorityState(game);
  const channels = CoreRegistry.listSyncChannels();
  let anyDue = st.dirtyChannels.size > 0;
  for (const ch of channels) {
    const acc = (st.channelTimers.get(ch.id) || 0) + dt;
    if (acc >= ch.intervalSec) {
      st.channelTimers.set(ch.id, 0);
      st.dirtyChannels.add(ch.id);
      anyDue = true;
    } else {
      st.channelTimers.set(ch.id, acc);
    }
  }
  if (anyDue) {
    flushDirtySyncChannels(game, { force: false });
  }
}

// =========================================================================
// 5. 内置核心单联命令注册 (Farming / Ranching / Artisan / Fusion / Economy / Fortress / Factory / Treasury / Drops)
// =========================================================================
function resolveTileFromPayload(game, payload, defaultLayer = 'surface') {
  const world = resolveWorldByLayer(game, payload?.layer || defaultLayer);
  if (!world) return { world: null, tile: null, tx: NaN, ty: NaN };
  let tx = Number(payload?.tx);
  let ty = Number(payload?.ty);
  if ((!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) && typeof payload?.plotKey === 'string') {
    const local = payload.plotKey.startsWith('surface:') ? payload.plotKey.slice(8) : payload.plotKey;
    const parts = local.split(',');
    if (parts.length === 2) {
      tx = Number(parts[0]);
      ty = Number(parts[1]);
    }
  }
  const tile = (Number.isSafeInteger(tx) && Number.isSafeInteger(ty))
    ? WorldMod.getTile(world, tx, ty, false)
    : null;
  return { world, tile, tx, ty };
}

function registerBuiltInNetCommands() {
  // Recalculate catalog costs on the host. Missing or partial lots must never create stock.
  const reg = (id, spec) => {
    const executeHost = spec.executeHost;
    if (spec.prepareGuestEscrow) {
      spec.executeHost = (game, payload, ctx) => {
        if (ctx.isRemoteGuest) {
          const expected = spec.prepareGuestEscrow(game, payload, ctx);
          if (expected?.ok === false) return expected;
          if (!CoreRegistry.matchesGuestEscrow(payload, expected?.items || {})) {
            return { ok: false, reason: 'escrow_mismatch' };
          }
        }
        return executeHost(game, payload, ctx);
      };
    }
    return CoreRegistry.registerNetCommand(id, spec, { allowOverride: false, source: 'netAuthority' });
  };

  reg('farming:set_sluice', {
    domain: 'farming',
    syncChannel: 'pastoral_artisan',
    validate(_game, payload) {
      const rowId = payload?.rowId ?? null;
      const validRow = rowId === null || Number.isSafeInteger(rowId)
        || (typeof rowId === 'string' && rowId.length > 0 && rowId.length <= 80);
      if (!validRow) return { ok: false, reason: 'invalid_sluice' };
      return { ok: true };
    },
    prepareGuestEscrow(game, payload) {
      const opts = isPlainObject(payload?.options) ? payload.options : payload;
      if (opts?.buyTimer === true) {
        if (game.farm?.timerUnlocked) return { ok: false, reason: 'timer_already_unlocked' };
        return { ok: true, items: { credits: 180 } };
      }
      return null;
    },
    executeHost(game, payload, ctx) {
      const rowId = payload?.rowId ?? null;
      const options = isPlainObject(payload?.options)
        ? { ...payload.options }
        : {
            ...(payload?.drain !== undefined ? { drain: Boolean(payload.drain) } : {}),
            ...(payload?.autoDrain !== undefined ? { autoDrain: Boolean(payload.autoDrain) } : {}),
            ...(payload?.buyTimer !== undefined ? { buyTimer: payload.buyTimer === true } : {}),
            ...(payload?.delay !== undefined ? { delay: Number(payload.delay) } : {}),
          };
      if (ctx.isRemoteGuest && options.buyTimer === true) {
        const tx = runWithIsolatedWallet(game, [{ itemId: 'credits', quantity: 180, source: 'legacy', quality: 'normal' }], () => (
          Farming.setSluiceTarget(game, rowId, options)
        ));
        return tx.res;
      }
      return runAsAuthoritativeHost(game, () => Farming.setSluiceTarget(game, rowId, options));
    },
  });

  reg('farming:fertilize', {
    domain:'farming', syncChannel:'pastoral_artisan',
    validate(g,p,ctx) {
      if (!VALID_FERT_IDS.has(p?.fertId ?? 'fertilizer')) return {ok:false,reason:'invalid_fertilizer'};
      return fieldTarget(g,p,ctx);
    },
    prepareGuestEscrow(g,p,ctx) {
      const target=fieldEscrow(g,p,ctx);
      return target.ok ? {...target,items:{[p.fertId ?? 'fertilizer']:1},pocketOnly:true} : target;
    },
    executeHost(g,p,ctx) {
      const target=fieldTarget(g,p,ctx);
      if (!target.ok) return target;
      const {tile,key}=target;
      const feed=()=>Farming.applyFertilizer(g,key,p.fertId ?? 'fertilizer',ctx.isRemoteGuest);
      const res=ctx.isRemoteGuest ? runWithIsolatedWallet(g,p._escrowSummary,feed).res : feed();
      if (res?.ok) g.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface'});
      return res;
    },
  });

  // 同一块田只接受同一组坐标和同一轮作次序。客机上报的收成、耕作范围与人物属性均不参与结算。
  function fieldTarget(g,p,ctx) {
    if (!p || (p.layer && p.layer!=='surface')) return {ok:false,reason:'invalid_plot'};
    const {tile,tx,ty}=resolveTileFromPayload(g,p);
    if (!tile || (p.tx!=null && tx!==p.tx) || (p.ty!=null && ty!==p.ty)) return {ok:false,reason:'invalid_plot'};
    const key=tx+','+ty;
    if (p.plotKey!=null && p.plotKey!==key && p.plotKey!=='surface:'+key) return {ok:false,reason:'invalid_plot'};
    const remote=ctx?.isRemoteGuest;
    const actor=remote ? g.multiplayer?.remotePlayers?.find(o=>o.playerId===ctx.actorId) : g.player;
    const x=remote?(actor?.targetX??actor?.x):actor?.x;
    const y=remote?(actor?.targetY??actor?.y):actor?.y;
    const layer=remote?actor?.layer:g.activeLayer;
    if (!actor || actor.downed || actor.hp<=0 || (layer && layer!=='surface') ||
      !(Math.hypot(x-(tx+.5)*TILE_SIZE,y-(ty+.5)*TILE_SIZE)<=SandboxFusion.TOOL_REACH)) {
      return {ok:false,reason:'out_of_range'};
    }
    const cycleId=tile.cycleId || tile.crop?.cycleId || 1;
    if ((p.cycleId!=null || remote) && p.cycleId!==cycleId) return {ok:false,reason:'stale_cycle'};
    return {ok:true,tile,key,cycleId,x,y};
  }

  function fieldEscrow(g,p,ctx) {
    const target=fieldTarget(g,p,ctx);
    if (!target.ok) return target;
    const {key:plotKey,cycleId}=target;
    return {ok:true,patchPayload:{plotKey,cycleId}};
  }

  reg('farming:tend', {
    domain:'farming', syncChannel:'pastoral_artisan',
    validate(g,p,ctx) {
      if (!['till','water'].includes(p?.mode) || (p.mode==='till' && p.tool!=='tool_hoe')) return {ok:false,reason:'invalid_action'};
      return fieldTarget(g,p,ctx);
    },
    prepareGuestEscrow:fieldEscrow,
    executeHost(g,p,ctx) {
      const target=fieldTarget(g,p,ctx);
      if (!target.ok) return target;
      const {tile,x,y}=target;
      const offsets=p.tool==='tool_hoe' ?
        SandboxFusion.getToolSweepOffsets(g,'tool_hoe',x,y,tile.x,tile.y) : [[0,0]];
      return Farming.tendSoil(g,tile,p.mode,offsets);
    },
  });
  reg('farming:sow', {
    domain:'farming', syncChannel:'pastoral_artisan',
    validate(g,p,ctx) {
      if (!isSafeItemId(p?.seed) || !ITEMS[p.seed].crop) return {ok:false,reason:'invalid_seed'};
      return fieldTarget(g,p,ctx);
    },
    prepareGuestEscrow(g,p,ctx) {
      const target=fieldEscrow(g,p,ctx);
      return target.ok ? {...target,items:{[p.seed]:1},pocketOnly:true} : target;
    },
    executeHost(g,p,ctx) {
      const target=fieldTarget(g,p,ctx);
      if (!target.ok) return target;
      const {tile}=target;
      const sow=()=>Farming.sowByHand(g,tile,p.seed,ctx.isRemoteGuest);
      const res=ctx.isRemoteGuest ? runWithIsolatedWallet(g,p._escrowSummary,sow).res : sow();
      if (res?.ok) g.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface'});
      return res;
    },
    applyAck(g,res) {
      if (res.ok && g.stats) g.stats.cropsPlanted=(g.stats.cropsPlanted||0)+1;
    },
  });
  reg('farming:harvest', {
    domain:'farming', syncChannel:'pastoral_artisan',
    validate:fieldTarget, prepareGuestEscrow:fieldEscrow,
    executeHost(g,p,ctx) {
      const target=fieldTarget(g,p,ctx);
      if (!target.ok) return target;
      const {tile,key,cycleId}=target;
      const infused=!!tile.spiritInfused;
      if (!ctx.isRemoteGuest) {
        const local=EntitiesMod.harvestCropTile(g,tile,'player',true);
        if (!local) return {ok:false,reason:'not_ripe'};
        g.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface'});
        return local;
      }
      const tx=runWithIsolatedWallet(g,[],()=>Farming.harvestOnce(g,key,cycleId,ctx.actorId,{remote:true}));
      const res=tx.res;
      if (!res?.ok) return res;
      g.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface'});
      const batches=tx.mintedBatches.map(({batchId,...lot})=>lot);
      return {...res,tx:tile.x,ty:tile.y,infused,grantItems:batches,grantedBatches:batches};
    },
    applyAck(g,res) {
      if (!res.ok || !Number.isSafeInteger(res.tx) || !Number.isSafeInteger(res.ty)) return;
      EntitiesMod.awardHandHarvest(g,{x:res.tx,y:res.ty},res.infused===true);
      if (g.stats) g.stats.cropsHarvested=(g.stats.cropsHarvested||0)+1;
      if (g.coreOverhaul) {
        const n=canPocketAccept(g,res.itemId,res.quantity).acceptedQty;
        if (n) g.coreOverhaul.pocket[res.itemId]=(g.coreOverhaul.pocket[res.itemId]||0)+n;
        reconcilePocketAndStorage(g);
      }
    },
  });

  // ----- B. 围栏畜牧与狩猎 (Ranching) -----
  reg('ranching:toggle_species', {
    domain: 'ranching',
    syncChannel: 'pastoral_artisan',
    validate(_game, payload) {
      if (!Number.isSafeInteger(payload?.tx) || !Number.isSafeInteger(payload?.ty) || !isSafeItemId(payload?.speciesId)) {
        return { ok: false, reason: 'invalid_species' };
      }
      return { ok: true };
    },
    executeHost(game, payload) {
      const res = runAsAuthoritativeHost(game, () => Ranching.togglePenSpecies(game, payload.tx, payload.ty, payload.speciesId));
      if (res?.ok) {
        const pen = Ranching.getPenInfoAt(game, payload.tx, payload.ty);
        const w = game.worlds?.surface;
        if (pen && w) {
          const t = WorldMod.getTile(w, pen.tx, pen.ty, false);
          if (t) game.notifyTileMutation?.(t.x, t.y, t, { layer: 'surface' });
        }
      }
      return res;
    },
  });

  reg('ranching:set_slaughter_limit', {
    domain: 'ranching',
    syncChannel: 'pastoral_artisan',
    validate(_game, payload) {
      if (!isSafeItemId(payload?.speciesId) || typeof payload?.field !== 'string') {
        return { ok: false, reason: 'invalid_limit' };
      }
      return { ok: true };
    },
    executeHost(game, payload) {
      return runAsAuthoritativeHost(game, () => Ranching.setAutoSlaughterLimit(
        game,
        payload.speciesId,
        payload.field,
        payload.value === undefined ? null : payload.value
      ));
    },
  });

  reg('ranching:mark_hunt', {
    domain: 'ranching',
    syncChannel: 'pastoral_artisan',
    executeHost(game, payload) {
      const ref = payload?.beastId ?? payload?.beast;
      return runAsAuthoritativeHost(game, () => Ranching.toggleMarkForHunt(game, ref));
    },
  });

  reg('ranching:butcher', {
    domain: 'ranching',
    syncChannel: 'pastoral_artisan',
    prepareGuestEscrow(game, payload) {
      const chosenId = (payload?.carcassId && Ranching.CARCASS_IDS.includes(payload.carcassId))
        ? payload.carcassId
        : Ranching.CARCASS_IDS.find((id) => (Math.floor(Number(game?.inv?.[id]) || 0)) >= 1);
      if (!chosenId) return { ok: false, reason: 'no_carcass' };
      return {
        ok: true,
        items: { [chosenId]: 1 },
        patchPayload: { carcassId: chosenId },
      };
    },
    executeHost(game, payload, ctx) {
      const carcassId = payload?.carcassId || null;
      const opts = {
        bypassTable: !ctx.isRemoteGuest && Boolean(payload?.bypassTable),
        isolatedWallet: !!ctx.isRemoteGuest,
        ...(Number.isFinite(Number(payload?.x)) ? { x: Number(payload.x) } : {}),
        ...(Number.isFinite(Number(payload?.y)) ? { y: Number(payload.y) } : {}),
      };
      if (ctx.isRemoteGuest) {
        if (!carcassId || !Ranching.CARCASS_IDS.includes(carcassId)) {
          return { ok: false, reason: 'no_carcass' };
        }
        if (!CoreRegistry.matchesGuestEscrow(payload, { [carcassId]: 1 })) {
          return { ok: false, reason: 'missing_carcass_escrow' };
        }
        const tx = runWithIsolatedWallet(
          game,
          payload._escrowSummary,
          () => Ranching.butcherCarcass(game, carcassId, opts)
        );
        const res = tx.res;
        if (res?.ok) {
          const grants = tx.mintedBatches.length > 0
            ? tx.mintedBatches
            : Object.entries(res.outputs || {}).map(([itemId, quantity]) => ({
                itemId,
                qty: quantity,
                quantity,
                quality: 'normal',
                source: 'crafted',
              }));
          return { ...res, grantItems: grants, grantedBatches: grants };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => Ranching.butcherCarcass(game, carcassId, opts));
    },
  });

  reg('ranching:feed', {
    syncChannel: 'pastoral_artisan',
    validate(game, p) {
      const b = game.beasts?.find(b => b.id === p.beastId);
      if (!b || !(b.hp > 0) || !!b.tamed !== !!p.tamed) return { ok: false, reason: 'stale_beast' };
      const sp = BEAST_SPECIES[b.speciesId];
      const spec = EntitiesMod.getBeastTameSpec(b.speciesId);
      const allowed = b.tamed ? [sp?.food, 'rice', 'spirit_meal', 'meat', 'fish'] : [spec.favFood, spec.premiumFood];
      return !!p.foodId && Object.hasOwn(ITEMS, p.foodId) && allowed.includes(p.foodId);
    },
    prepareGuestEscrow: (_g, p) => ({ items: { [p.foodId]: 1 } }),
    executeHost(game, p, ctx) {
      const b = game.beasts.find(b => b.id === p.beastId);
      const cost = { [p.foodId]: 1 };
      if (ctx.isRemoteGuest && !CoreRegistry.matchesGuestEscrow(p, cost)) return { ok: false, reason: 'missing_food' };
      if (b.tamed) {
        if (!ctx.isRemoteGuest && !spendPersonalGoods(game, cost)) return { ok: false, reason: 'no_food' };
        b.hp = Math.min(b.maxHp, b.hp + 45);
        b.hunger = Math.min(100, (b.hunger ?? 70) + 35);
        Ranching.onHandFed(game,b);
        return { ok: true };
      }
      const feed = () => EntitiesMod.feedOrTameBeast(game, b, 50, true, {
        foodId: p.foodId, isolatedFood: ctx.isRemoteGuest === true,
      });
      if (!ctx.isRemoteGuest) return feed();
      if (b.tameMode === 'knockout' && !b.knockedOut) return { ok: false, reason: 'must_knockout_first' };
      return runWithIsolatedWallet(game, p._escrowSummary, feed, { isolatePlayer: true, actorLayer: 'surface' }).res;
    },
  });

  reg('ranching:tranq', {
    syncChannel: 'pastoral_artisan',
    validate: (_g, p) => Number.isFinite(p.power) && p.power > 0 && p.power <= 1000,
    executeHost(game, p) {
      const b = game.beasts?.find(b => b.id === p.beastId);
      return EntitiesMod.applyTranqTorporHit(game, b, p.power);
    },
  });

  reg('ranching:damage_beast', {
    domain: 'ranching',
    syncChannel: 'pastoral_artisan',
    validate(_game, payload) {
      const dmg = Number(payload?.dmg ?? payload?.rawDmg);
      if (!Number.isFinite(dmg) || dmg <= 0) return { ok: false, reason: 'invalid_damage' };
      return { ok: true };
    },
    executeHost(game, payload, ctx) {
      const ref = payload?.beast && game.beasts?.includes(payload.beast)
        ? payload.beast
        : (game.beasts || []).find((b) => b && b.id === (payload?.beastId ?? payload?.beast?.id));
      if (!ref) return { ok: false, reason: 'not_wild' };
      const dmg = Number(payload?.dmg ?? payload?.rawDmg);
      const attacker = ctx.isRemoteGuest
        ? (game.multiplayer?.remotePlayers?.find((rp) => rp?.playerId === ctx.actorId) || game.player)
        : (payload?.attacker || game.player);
      const opts = isPlainObject(payload?.opts) ? { ...payload.opts } : {};
      if (ctx.isRemoteGuest) {
        opts.directInventory = true;
        opts.legacyDirectDrops = false;
        opts.predation = false;
        const tx = runWithIsolatedWallet(game, [], () => Ranching.damageWildBeast(game, ref, dmg, attacker, opts));
        const res = tx.res;
        if (res?.ok && tx.mintedBatches.length > 0) {
          return { ...res, grantItems: tx.mintedBatches, grantedBatches: tx.mintedBatches };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => Ranching.damageWildBeast(game, ref, dmg, attacker, opts));
    },
  });

  reg('ranching:slaughter', {
    domain: 'ranching',
    syncChannel: 'pastoral_artisan',
    executeHost(game, payload, ctx) {
      const ref = payload?.beastId ?? payload?.beast;
      const opts = isPlainObject(payload?.opts) ? { ...payload.opts } : {};
      if (ctx.isRemoteGuest) {
        opts.directInventory = true;
        opts.legacyDirectDrops = false;
        opts.predation = false;
        const tx = runWithIsolatedWallet(game, [], () => Ranching.slaughterBeast(game, ref, opts));
        const res = tx.res;
        if (res?.ok && tx.mintedBatches.length > 0) {
          return { ...res, grantItems: tx.mintedBatches, grantedBatches: tx.mintedBatches };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => Ranching.slaughterBeast(game, ref, opts));
    },
  });

  // ----- C. 田园精加工工坊、晶簇与仙膳 (Artisan) -----
  reg('artisan:load', {
    domain: 'artisan',
    syncChannel: 'pastoral_artisan',
    validate(game, payload, ctx) {
      const inputItemId = payload?.inputItemId || payload?.itemId;
      if (!Number.isSafeInteger(payload?.tx) || !Number.isSafeInteger(payload?.ty) || !isSafeItemId(inputItemId)) {
        return { ok: false, reason: 'invalid_input' };
      }
      const t=Orchard.machineAt(game.worlds?.surface,payload.tx,payload.ty);
      if (!t || !Orchard.inReach(game,t,ctx?.actorId)) return {ok:false,reason:'out_of_range'};
      return { ok: true };
    },
    validateGuest(game, payload) {
      const inputItemId = payload?.inputItemId || payload?.itemId;
      if ((Math.floor(Number(game?.inv?.[inputItemId]) || 0)) < 1) {
        return { ok: false, reason: 'insufficient_stock' };
      }
      const tile = WorldMod.getTile(game?.worlds?.surface, payload.tx, payload.ty, false);
      const b = tile?.building;
      if (b && ArtisanMachines.isArtisanBuilding(b.id)) {
        if (b.artisan?.inputId || b.artisan?.ready) return { ok: false, reason: 'machine_busy' };
        if (!ArtisanMachines.resolveArtisanRecipe(b.id, inputItemId,payload.mix===true)) return { ok: false, reason: 'invalid_input' };
      }
      return { ok: true };
    },
    prepareGuestEscrow(_game, payload) {
      const inputItemId = payload?.inputItemId || payload?.itemId;
      return {
        ok: true,
        items: { [inputItemId]: 1 },
        pocketOnly: true,
        patchPayload: { inputItemId },
      };
    },
    executeHost(game, payload, ctx) {
      const inputItemId = payload?.inputItemId || payload?.itemId;
      let res;
      if (ctx.isRemoteGuest) {
        // 防洗白强契约：未核验/市购/legacy 批次统一压为 'market' 且禁止伪装 'crafted'
        const { source: rawSource, quality: rawQuality } = payload._escrowSummary[0];
        const safeSource = (rawSource === 'farm' || rawSource === 'crafted') ? rawSource : 'market';
        const safeQuality = (safeSource === 'farm' || safeSource === 'crafted') && VALID_QUALITIES.has(rawQuality)
          ? rawQuality
          : 'normal';
        const tx = runWithIsolatedWallet(
          game,
          [{ itemId: inputItemId, quantity: 1, source: safeSource, quality: safeQuality }],
          () => ArtisanMachines.loadArtisanMachine(game, payload.tx, payload.ty, inputItemId,
            {remote:true,actorId:ctx.actorId,mix:payload.mix===true})
        );
        res = tx.res;
      } else {
        res = runAsAuthoritativeHost(game, () => ArtisanMachines.loadArtisanMachine(game, payload.tx, payload.ty, inputItemId,{mix:payload.mix===true}));
      }
      if (res?.ok) {
        const tile = WorldMod.getTile(game?.worlds?.surface, payload.tx, payload.ty, false);
        if (tile) game.notifyTileMutation?.(tile.x, tile.y, tile, { layer: 'surface' });
      }
      return res;
    },
  });

  reg('artisan:collect', {
    domain: 'artisan',
    syncChannel: 'pastoral_artisan',
    validate(game,p,ctx) {
      const t=Orchard.machineAt(game.worlds?.surface,p?.tx,p?.ty);
      if (!t || !Orchard.inReach(game,t,ctx?.actorId)) return {ok:false,reason:'out_of_range'};
      if (p.toStore===true && !ctx?.isHost) return {ok:false,reason:'host_only'};
      return {ok:true};
    },
    validateGuest(game,p) {
      const job=Orchard.machineAt(game.worlds?.surface,p.tx,p.ty)?.building.artisan;
      if (game.coreOverhaul && job?.outputId && canPocketAccept(game,job.outputId,job.outputCount??1).acceptedQty!==(job.outputCount??1)) {
        return {ok:false,reason:'pack_full'};
      }
      return {ok:true};
    },
    executeHost(game,p,ctx) {
      const tile=Orchard.machineAt(game.worlds?.surface,p.tx,p.ty);
      if (!tile || !Orchard.inReach(game,tile,ctx?.actorId)) return {ok:false,reason:'out_of_range'};
      const job=tile.building.artisan;
      if (p.expect && p.expect!==job?.outputId) return {ok:false,reason:'stale'};
      let res;
      if (ctx.isRemoteGuest) {
        if (p.toStore===true) return {ok:false,reason:'host_only'};
        const tx=runWithIsolatedWallet(game,[],()=>ArtisanMachines.collectArtisanMachine(game,p.tx,p.ty,
          {remote:true,actorId:ctx.actorId}));
        res=tx.res;
        if (res?.ok) {
          const batches=tx.mintedBatches.map(({batchId,...lot})=>lot);
          res={...res,grantItems:batches,grantedBatches:batches};
        }
      } else {
        res=runAsAuthoritativeHost(game,()=>ArtisanMachines.collectArtisanMachine(game,p.tx,p.ty,{toStore:p.toStore===true}));
      }
      if (res?.ok) game.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface'});
      return res;
    },
    applyAck(game,r) {
      if (!r.ok || !game.coreOverhaul || !r.itemId || !isPositiveSafeInt(r.count)) return;
      const pack=game.coreOverhaul.pocket;
      const accepted=canPocketAccept(game,r.itemId,r.count).acceptedQty;
      if (accepted) pack[r.itemId]=(pack[r.itemId]||0)+accepted;
      reconcilePocketAndStorage(game);
      if (accepted<r.count) game.toast?.('等待期间行囊已满，余下成品已转仓','warn');
    },
  });

  reg('artisan:crack_geode', {
    domain: 'artisan',
    syncChannel: 'pastoral_artisan',
    validate(_game, payload) {
      if (!isSafeItemId(payload?.geodeId)) return { ok: false, reason: 'invalid_geode' };
      return { ok: true };
    },
    prepareGuestEscrow(_game, payload) {
      return { ok: true, items: { [payload.geodeId]: 1 } };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest) {
        const tx = runWithIsolatedWallet(
          game,
          [{ itemId: payload.geodeId, quantity: 1, source: 'legacy', quality: 'normal' }],
          () => ArtisanMachines.crackGeode(game, payload.geodeId)
        );
        const res = tx.res;
        if (res?.ok) {
          const batches = tx.mintedBatches.length > 0
            ? tx.mintedBatches
            : [{ itemId: res.itemId, qty: res.count, quantity: res.count, quality: 'normal', source: 'legacy' }];
          return { ...res, grantItems: batches, grantedBatches: batches };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => ArtisanMachines.crackGeode(game, payload.geodeId));
    },
  });

  reg('artisan:consume_dish', {
    domain: 'artisan',
    syncChannel: 'pastoral_artisan',
    validate(_game, payload) {
      if (!isSafeItemId(payload?.itemId)) return { ok: false, reason: 'invalid_dish' };
      return { ok: true };
    },
    prepareGuestEscrow(game, payload) {
      const blocked = ArtisanMachines.dishBlock(game, payload.itemId);
      if (blocked) return { ok:false, reason:blocked };
      for (const req of game._netAuthority?.pendingRpcs?.values() || []) {
        if (req.cmdId === 'artisan:consume_dish' && req.payload.itemId === payload.itemId)
          return { ok:false, reason:'dish_pending' };
      }
      return {
        ok: true,
        items: { [payload.itemId]: 1 },
        patchPayload: {
          x: Number.isFinite(Number(payload?.x)) ? Number(payload.x) : (game?.player?.x ?? 0),
          y: Number.isFinite(Number(payload?.y)) ? Number(payload.y) : (game?.player?.y ?? 0),
          layer: sanitizeLayer(payload?.layer || game?.activeLayer || 'surface'),
        },
      };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest) {
        const tx = runWithIsolatedWallet(
          game,
          [{ itemId: payload.itemId, quantity: 1, source: 'legacy', quality: 'normal' }],
          () => ArtisanMachines.consumePastoralDish(game, payload.itemId, true),
          {
            isolatePlayer: true,
            actorX: payload?.x,
            actorY: payload?.y,
            actorLayer: payload?.layer || 'surface',
          }
        );
        const res = tx.res;
        if (res?.ok && tx.dummyPlayer) {
          return {
            ok: true,
            itemId: res.itemId,
            buff: res.buff,
            statDeltas: {
              hp: tx.dummyPlayer.hp || 0,
              qi: tx.dummyPlayer.qi || 0,
              hunger: tx.dummyPlayer.hunger || 0,
              sanity: tx.dummyPlayer.sanity || 0,
              cult: tx.dummyPlayer.cult || 0,
            },
          };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => ArtisanMachines.consumePastoralDish(game, payload.itemId));
    },
    applyAck(game, result) {
      if (!result?.ok || !game?.player) return;
      const p = game.player;
      const deltas = result.statDeltas;
      const before = p.hp;
      if (isPlainObject(deltas)) {
        if (Number(deltas.hp) > 0 && before > 0 && !p.downed) p.hp = Math.min(p.maxHp ?? 100, (p.hp ?? 0) + Number(deltas.hp));
        if (Number(deltas.qi) > 0) p.qi = Math.min(p.maxQi ?? 100, (p.qi ?? 0) + Number(deltas.qi));
        if (Number(deltas.hunger) > 0) p.hunger = Math.min(p.maxHunger ?? 100, (p.hunger ?? 0) + Number(deltas.hunger));
        if (Number(deltas.sanity) > 0) p.sanity = Math.min(p.maxSanity ?? 100, (p.sanity ?? 0) + Number(deltas.sanity));
        if (Number(deltas.cult) > 0) p.cult = (p.cult ?? 0) + Number(deltas.cult);
      }
      const buff = result.buff;
      if (isPlainObject(buff) && typeof buff.id === 'string') {
        const now = localSimSeconds(game);
        const dur = Number.isFinite(Number(buff.durationSec)) && Number(buff.durationSec) > 0
          ? Number(buff.durationSec)
          : 60;
        const live = Array.isArray(p.pastoralBuffs)
          ? p.pastoralBuffs.filter((b) => b && b.id !== buff.id && b.expiresAt > now)
          : [];
        live.push({ ...buff, expiresAt: now + dur });
        p.pastoralBuffs = live;
        result.rescued = ArtisanMachines.emergencyMeal(game, buff.id, before);
      }
      game.ui?.updateHud?.();
    },
  });

  // ----- D. 五象合一沙盒与农商出货箱 (Sandbox Fusion & Economy) -----
  reg('fusion:add_bill', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      if (!isSafeItemId(payload?.recipeId)) return { ok: false, reason: 'unknown_recipe' };
      return { ok: true };
    },
    executeHost(game, payload, ctx) {
      return runAsAuthoritativeHost(game, () => SandboxFusion.addWorkBill(game, payload.recipeId, {
        mode: payload?.mode || 'until',
        target: payload?.target ?? 10,
        shared: ctx.isRemoteGuest,
      }));
    },
  });

  reg('fusion:update_bill', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      if (typeof payload?.billId !== 'string' || !payload.billId) return { ok: false, reason: 'not_found' };
      return { ok: true };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest && !game.sandboxFusion?.bills?.some(b => b.id === payload.billId && b.shared)) {
        return { ok: false, reason: 'private_bill' };
      }
      const patch = isPlainObject(payload?.patch) ? payload.patch : {
        ...(payload?.enabled !== undefined ? { enabled: Boolean(payload.enabled) } : {}),
        ...(payload?.mode !== undefined ? { mode: payload.mode } : {}),
        ...(payload?.target !== undefined ? { target: payload.target } : {}),
      };
      return runAsAuthoritativeHost(game, () => SandboxFusion.updateWorkBill(game, payload.billId, patch));
    },
  });

  reg('fusion:remove_bill', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      if (typeof payload?.billId !== 'string' || !payload.billId) return { ok: false, reason: 'not_found' };
      return { ok: true };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest && !game.sandboxFusion?.bills?.some(b => b.id === payload.billId && b.shared)) {
        return { ok: false, reason: 'private_bill' };
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.removeWorkBill(game, payload.billId));
    },
  });

  reg('fusion:set_stockpile_priority', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      if (typeof payload?.zoneId !== 'string' || !payload.zoneId) return { ok: false, reason: 'invalid_zone' };
      return { ok: true };
    },
    executeHost(game, payload) {
      return runAsAuthoritativeHost(game, () => (
        payload?.cycle
          ? SandboxFusion.cycleStockpilePriority(game, payload.zoneId)
          : SandboxFusion.setStockpilePriority(game, payload.zoneId, payload.priority)
      ));
    },
  });

  reg('fusion:craft', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      const qty = payload?.qty === undefined ? 1 : Math.floor(Number(payload.qty));
      if (!isSafeItemId(payload?.recipeId) || !isPositiveSafeInt(qty)) {
        return { ok: false, reason: 'invalid_recipe' };
      }
      return { ok: true };
    },
    prepareGuestEscrow(game, payload, ctx) {
      const qty = payload?.qty === undefined ? 1 : Math.floor(Number(payload.qty));
      if (!ctx?.isRemoteGuest) {
        // 托管已扣原料但尚未收到成品，避免第二单重复占用同一份空位。
        for (const pending of game._netAuthority?.pendingRpcs?.values() || []) {
          if (pending.cmdId === 'fusion:craft') return { ok:false, reason:'craft_pending' };
        }
        const plan = SandboxFusion.planRecipe(game,payload.recipeId,qty);
        if (!plan.ok) return plan;
        // 本地记录原料真正来自背包的部分。预留信息不随请求发送，也不会写进存档。
        const pocketDebit=[], outputKeys=[];
        let carried=0, stored=0, produced=0;
        for (const [id,n] of Object.entries(plan.inputs)) {
          if (ITEMS[id]?.cat==='currency') continue;
          const fromBag=plan.field ? n : Math.max(0,n-(game.coreOverhaul?.stored?.[id]||0));
          if (fromBag) pocketDebit.push([id,fromBag]);
          carried+=fromBag;
          stored+=n-fromBag;
        }
        const out=RECIPES.find(r=>r.id===payload.recipeId).out;
        for (const [id,n] of Object.entries(out)) {
          if (ITEMS[id]?.cat==='currency') continue;
          produced+=n*qty*(plan.doubleFits?2:1);
          if (plan.field) outputKeys.push(id);
        }
        const craftSpace={pocket:Math.max(carried,plan.field?produced:0),
          warehouse:Math.max(stored,plan.field?0:produced), returnKeys:pocketDebit.map(([id])=>id),outputKeys};
        return { ok:true, items:plan.inputs, fieldCost:true, craftSpace, pocketDebit,
          patchPayload:{ qty, packYield:plan.field, doubleFits:plan.doubleFits } };
      }
      const rawInputs = RECIPES.find(r => r.id === payload.recipeId)?.in;
      if (!rawInputs) return { ok: false, reason: 'missing_recipe_inputs' };
      const scaled = {};
      for (const [k, v] of Object.entries(rawInputs)) {
        const n = Math.floor(Number(v)) * qty;
        if (!isSafeItemId(k) || !isPositiveSafeInt(n)) return { ok: false, reason: 'invalid_quantity' };
        scaled[k] = n;
      }
      return { ok: true, items: scaled, patchPayload: { qty } };
    },
    executeHost(game, payload, ctx) {
      const qty = payload?.qty === undefined ? 1 : Math.floor(Number(payload.qty));
      if (ctx.isRemoteGuest) {
        const lots = payload._escrowSummary;
        const tx = runWithIsolatedWallet(
          game,
          lots,
          () => {
            const actor = Object.create(game);
            actor.coreOverhaul = null;
            actor.stats = game.stats ||= {};
            return SandboxFusion.craftRecipe(actor, payload.recipeId, qty, payload.doubleFits === true);
          },
          { isolatePlayer: true }
        );
        const res = tx.res;
        if (res?.ok) {
          // 货币没有批次，仍需返还给实际制作者。
          for (const [itemId,n] of Object.entries(RECIPES.find(r => r.id === payload.recipeId).out)) {
            if (ITEMS[itemId]?.cat === 'currency') {
              const quantity = n * qty * res.outMult;
              tx.mintedBatches.push({ itemId, quantity, qty:quantity, quality:'normal', source:'legacy' });
            }
          }
          return {
            ...res,
            grantItems: tx.mintedBatches,
            grantedBatches: tx.mintedBatches,
          };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.craftRecipe(game, payload.recipeId, qty));
    },
    applyAck(game, result, payload) {
      if (result?.ok) {
        const recipe = RECIPES.find(r => r.id === payload.recipeId);
        if (recipe) {
          const count = payload.qty * (result.outMult === 2 ? 2 : 1);
          const gains = Object.fromEntries(Object.entries(recipe.out).map(([id,n]) => [id,n*count]));
          SandboxFusion.placeRecipeYield(game,gains,payload.packYield === true);
        }
      }
      if (result?.ok && result?.protoRes?.discovered && game?.player) {
        game.player.sanity = Math.min(100, (game.player.sanity || 0) + 12);
      }
    },
  });

  reg('fusion:brew_alchemy', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      const check = SandboxFusion.evaluateAlchemyPot(payload?.slotItemIds);
      if (!check.ok) return { ok: false, reason: check.reason || 'invalid_ingredient' };
      return { ok: true };
    },
    prepareGuestEscrow(game, payload, ctx) {
      // 服务端仅复算配方与托管明细。背包容量由发起端按本人位置预检。
      const plan = ctx?.isRemoteGuest
        ? SandboxFusion.evaluateAlchemyPot(payload.slotItemIds)
        : SandboxFusion.planAlchemyPot(game, payload.slotItemIds);
      if (!plan.ok) return plan;
      const counts = {};
      for (const id of payload.slotItemIds) counts[id] = (counts[id] || 0) + 1;
      return { ok: true, items: counts, fieldCost: true, patchPayload: { packYield: !!plan.field } };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest) {
        const lots = payload._escrowSummary;
        const tx = runWithIsolatedWallet(
          game,
          lots,
          () => {
            // 隔离钱包已经只含四份托管实物，不再读取或分配主机身上的行囊。
            const actor = Object.create(game);
            actor.coreOverhaul = null;
            actor.stats = game.stats ||= {};
            return SandboxFusion.brewAlchemyPot(actor, payload.slotItemIds);
          },
          { isolatePlayer: true }
        );
        const res = tx.res;
        if (res?.ok) {
          const grants = tx.mintedBatches.length > 0
            ? tx.mintedBatches
            : [
                {
                  itemId: res.outItem,
                  qty: res.outQty,
                  quantity: res.outQty,
                  quality: res.critDouble ? 'silver' : 'normal',
                  source: 'crafted',
                },
                ...(res.newlyDiscovered ? [{ itemId: 'science', qty: 15, quantity: 15, quality: 'normal', source: 'legacy' }] : []),
              ];
          return {
            ok: true,
            formulaId: res.formula?.id || null,
            formulaName: res.formula?.name || null,
            outItem: res.outItem,
            outQty: res.outQty,
            critDouble: Boolean(res.critDouble),
            newlyDiscovered: Boolean(res.newlyDiscovered),
            grantItems: grants,
            grantedBatches: grants,
          };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.brewAlchemyPot(game, payload.slotItemIds));
    },
    applyAck(game, result, payload) {
      if (!result?.ok) return;
      if (result.outItem && result.outQty > 0) {
        SandboxFusion.placeAlchemyYield(game, result.outItem, result.outQty, payload?.packYield === true);
        SandboxFusion.blendFreshnessOnGain(game, result.outItem, result.outQty);
      }
      if (result.newlyDiscovered && game?.player) {
        game.player.sanity = Math.min(100, (game.player.sanity || 0) + 12);
      }
    },
  });

  reg('fusion:submit_offering', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      const bundle = SandboxFusion.OFFERING_BUNDLES.find((b) => b.id === payload?.bundleId);
      if (!bundle) return { ok: false, reason: 'unknown_bundle' };
      const slot = bundle.slots.find((s) => s.itemId === payload?.itemId);
      if (!slot) return { ok: false, reason: 'unknown_slot' };
      return { ok: true };
    },
    prepareGuestEscrow(_game, payload) {
      const bundle = SandboxFusion.OFFERING_BUNDLES.find((b) => b.id === payload.bundleId);
      const slot = bundle?.slots.find((s) => s.itemId === payload.itemId);
      if (!slot) return { ok: false, reason: 'unknown_slot' };
      return { ok: true, items: { [slot.itemId]: slot.qty } };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest) {
        const lots = payload._escrowSummary;
        const tx = runWithIsolatedWallet(
          game,
          lots,
          () => SandboxFusion.submitOfferingSlot(game, payload.bundleId, payload.itemId)
        );
        const res = tx.res;
        if (res?.ok && tx.mintedBatches.length > 0) {
          return { ...res, grantItems: tx.mintedBatches, grantedBatches: tx.mintedBatches };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.submitOfferingSlot(game, payload.bundleId, payload.itemId));
    },
  });

  reg('fusion:compost', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      const qty = payload?.qty === undefined ? 1 : Math.floor(Number(payload.qty));
      if (!SandboxFusion.PERISHABLE_ITEMS.includes(payload?.itemId)) return { ok: false, reason: 'not_perishable' };
      if (!isPositiveSafeInt(qty)) return { ok: false, reason: 'invalid_quantity' };
      return { ok: true };
    },
    prepareGuestEscrow(_game, payload) {
      const qty = payload?.qty === undefined ? 1 : Math.floor(Number(payload.qty));
      return { ok: true, items: { [payload.itemId]: qty }, patchPayload: { qty } };
    },
    executeHost(game, payload, ctx) {
      const qty = payload?.qty === undefined ? 1 : Math.floor(Number(payload.qty));
      if (ctx.isRemoteGuest) {
        const lots = payload._escrowSummary;
        const tx = runWithIsolatedWallet(
          game,
          lots,
          () => SandboxFusion.compostPerishableItem(game, payload.itemId, qty)
        );
        const res = tx.res;
        if (res?.ok) {
          const grants = tx.mintedBatches.length > 0
            ? tx.mintedBatches
            : [{ itemId: 'fertilizer', qty: res.fertGain, quantity: res.fertGain, quality: 'normal', source: 'crafted' }];
          return { ...res, grantItems: grants, grantedBatches: grants };
        }
        return res;
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.compostPerishableItem(game, payload.itemId, qty));
    },
    applyAck(game, _res, { itemId }) {
      const st = SandboxFusion.ensureSandboxFusionState(game);
      st.freshness[itemId] = Math.min(100, (st.freshness[itemId] ?? 100) + 25);
    },
  });

  reg('fusion:upgrade_tool', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      if (!SandboxFusion.UPGRADEABLE_TOOLS.includes(payload?.toolId)) return { ok: false, reason: 'invalid_tool' };
      return { ok: true };
    },
    prepareGuestEscrow(game, payload) {
      const cur = SandboxFusion.getToolTier(game, payload.toolId);
      if (cur >= 3) return { ok: false, reason: 'max_tier' };
      const nextDef = SandboxFusion.TOOL_TIER_DEFS[cur + 1];
      if (!nextDef?.cost) return { ok: false, reason: 'invalid_tier' };
      return { ok: true, items: nextDef.cost, patchPayload: { tier: cur } };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest) {
        const cur = SandboxFusion.getToolTier(game, payload.toolId);
        const nextDef = SandboxFusion.TOOL_TIER_DEFS[cur + 1];
        if (cur >= 3 || !nextDef?.cost) return { ok: false, reason: cur >= 3 ? 'max_tier' : 'invalid_tier' };
        if (payload.tier !== cur || !CoreRegistry.matchesGuestEscrow(payload, nextDef.cost)) {
          return { ok: false, reason: 'stale_upgrade' };
        }
        const lots = payload._escrowSummary;
        const tx = runWithIsolatedWallet(
          game,
          lots,
          () => SandboxFusion.upgradeToolTier(game, payload.toolId)
        );
        return tx.res;
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.upgradeToolTier(game, payload.toolId));
    },
  });

  reg('fusion:engrave_rune', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      if (!SandboxFusion.UPGRADEABLE_TOOLS.includes(payload?.toolId)) return { ok: false, reason: 'invalid_tool' };
      if (!Object.prototype.hasOwnProperty.call(SandboxFusion.TOOL_RUNE_DEFS, payload?.runeId)) {
        return { ok: false, reason: 'invalid_rune' };
      }
      return { ok: true };
    },
    prepareGuestEscrow(_game, payload) {
      const rune = SandboxFusion.TOOL_RUNE_DEFS[payload.runeId];
      return { ok: true, items: rune.cost };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest) {
        const lots = payload._escrowSummary;
        const tx = runWithIsolatedWallet(
          game,
          lots,
          () => SandboxFusion.engraveToolRune(game, payload.toolId, payload.runeId)
        );
        return tx.res;
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.engraveToolRune(game, payload.toolId, payload.runeId));
    },
  });

  reg('fusion:fuse_relic', {
    domain: 'fusion',
    syncChannel: 'sandbox_fusion',
    validate(_game, payload) {
      if (!Object.prototype.hasOwnProperty.call(SandboxFusion.FUSED_RELIC_DEFS, payload?.fusedId)) {
        return { ok: false, reason: 'unknown_fused_relic' };
      }
      return { ok: true };
    },
    prepareGuestEscrow(game, payload, ctx) {
      const def = SandboxFusion.FUSED_RELIC_DEFS[payload.fusedId];
      if (ctx?.isRemoteGuest) return { items: def.cost };
      const owned = new Set(Array.isArray(game?.ownedEquip) ? game.ownedEquip : []);
      if (game?.player?.relic) owned.add(game.player.relic);
      const missing = def.requires.filter((r) => !owned.has(r));
      if (missing.length > 0) return { ok: false, reason: 'missing_relics' };
      return {
        ok: true,
        items: def.cost,
        patchPayload: { ownedEquip: Array.from(owned).slice(0, 64) },
      };
    },
    executeHost(game, payload, ctx) {
      if (ctx.isRemoteGuest) {
        const lots = payload._escrowSummary;
        const merged = new Set();
        if (Array.isArray(payload?.ownedEquip)) {
          for (const eq of payload.ownedEquip) {
            if (isSafeItemId(eq)) merged.add(eq);
          }
        }
        const tx = runWithIsolatedWallet(
          game,
          lots,
          () => SandboxFusion.fuseRelic(game, payload.fusedId),
          { mergedOwnedEquip: Array.from(merged), isolatePlayer: true }
        );
        return tx.res;
      }
      return runAsAuthoritativeHost(game, () => SandboxFusion.fuseRelic(game, payload.fusedId));
    },
  });

  reg('town_favors:serve', {
    domain:'town', syncChannel:'town_favors', rateLimitMs:180,
    validate:TownFavors.validateService,
    prepareGuestEscrow:TownFavors.serviceEscrow,
    executeHost(game,p,ctx) {
      const serve=()=>TownFavors.serveTown(game,p,ctx,LivingWorld);
      if (!ctx.isRemoteGuest) return serve();
      const tx=runWithIsolatedWallet(game,p._escrowSummary,serve,{isolatePlayer:true,actorLayer:'surface'});
      if (!tx.res?.ok) return tx.res;
      // 暂存钱包使用自己的批次序号，交回客机时改用该客机账簿分配的序号。
      const grants=tx.res.credits ? [{itemId:'credits',quantity:tx.res.credits}] :
        tx.mintedBatches.map(({batchId,...lot})=>lot);
      return grants.length ? {...tx.res,grantedBatches:grants} : tx.res;
    },
    applyAck:TownFavors.acknowledgeTown,
  });

  reg('economy:accept_contract', {
    syncChannel: 'pastoral_artisan',
    executeHost: (game, p) => FarmEconomy.acceptContract(game, p.offerId),
  });

  reg('economy:settle_contract', {
    syncChannel: 'pastoral_artisan',
    prepareGuestEscrow(game, p) {
      const o = game.farmEconomy?.offers?.find(o => o.id === p.offerId && o.status === 'accepted');
      if (!o) return { ok: false, reason: 'not_accepted' };
      return { items: { [o.itemId]: o.quantity }, eligible: lot => FarmEconomy.eligibleContractLot(game, o, lot) };
    },
    executeHost(game, p, ctx) {
      if (!ctx.isRemoteGuest) return FarmEconomy.settleContract(game, p.offerId);
      const state = FarmEconomy.ensureEconomyState(game);
      const offer = state.offers.find(o => o.id === p.offerId && o.status === 'accepted');
      if (!offer || state.acceptedId !== p.offerId ||
          !CoreRegistry.matchesGuestEscrow(p, { [offer.itemId]: offer.quantity }) ||
          !p._escrowSummary.every(lot => FarmEconomy.eligibleContractLot(game, offer, lot))) {
        return { ok: false, reason: 'invalid_delivery' };
      }
      const { res } = runWithIsolatedWallet(game, p._escrowSummary, () => {
        game.farmEconomy.offers = state.offers;
        game.farmEconomy.acceptedId = state.acceptedId;
        return FarmEconomy.settleContract(game, p.offerId);
      });
      if (!res.ok) return res;
      return { ok: true, credits: res.credits, grantedBatches: [{ itemId: 'credits', quantity: res.credits }] };
    },
  });

  reg('economy:shipping_add', {
    domain: 'economy',
    actorLocal: true,
    validate(_game, payload) {
      const qty = Math.floor(Number(payload?.quantity ?? payload?.qty ?? 1));
      const quality = payload?.quality ?? null;
      if (!isSafeItemId(payload?.itemId)) return { ok: false, reason: 'invalid_item' };
      if (!isPositiveSafeInt(qty)) return { ok: false, reason: 'invalid_quantity' };
      if (quality !== null && !VALID_QUALITIES.has(quality)) return { ok: false, reason: 'invalid_quality' };
      return { ok: true };
    },
    executeHost(game, payload) {
      const itemId = payload.itemId;
      const qty = Math.floor(Number(payload?.quantity ?? payload?.qty ?? 1));
      const quality = payload?.quality ?? null;
      const def = ITEMS[itemId];
      if (!def || def.noSell || !(Number(def.price) > 0)) {
        return { ok: false, reason: 'not_shippable' };
      }
      const state = FarmEconomy.ensureEconomyState(game);
      const verifiedLots = (state.ledger || []).filter((b) => (
        b && b.itemId === itemId && b.quantity > 0
        && (b.source === 'farm' || (b.source === 'crafted' && (!def || ['food', 'pill', 'med'].includes(def.cat))))
        && (!quality || b.quality === quality)
      ));
      const totalVerified = verifiedLots.reduce((acc, b) => acc + b.quantity, 0);
      const alreadyQueued = (state.shippingBin || [])
        .filter((line) => line && line.itemId === itemId && (!quality || line.quality === quality || !line.quality))
        .reduce((acc, line) => acc + (line.quantity || 0), 0);
      const available = Math.max(0, totalVerified - alreadyQueued);
      if (available < qty) {
        return { ok: false, reason: 'insufficient_production', available };
      }
      const existing = state.shippingBin.find((line) => (
        line && line.itemId === itemId && (line.quality ?? null) === quality && !line.batchId
      ));
      if (existing) {
        existing.quantity += qty;
      } else {
        state.shippingBin.push({ itemId, quantity: qty, ...(quality ? { quality } : {}) });
      }
      game.ui?.updateHud?.();
      return { ok: true, itemId, quantity: qty, quality, shippingCount: state.shippingBin.length };
    },
  });

  reg('economy:shipping_remove', {
    domain: 'economy',
    actorLocal: true,
    validate(_game, payload) {
      const idx = Math.floor(Number(payload?.index));
      if (!Number.isSafeInteger(idx) || idx < 0) return { ok: false, reason: 'invalid_index' };
      return { ok: true };
    },
    executeHost(game, payload) {
      const idx = Math.floor(Number(payload.index));
      const state = FarmEconomy.ensureEconomyState(game);
      if (!Array.isArray(state.shippingBin) || idx < 0 || idx >= state.shippingBin.length) {
        return { ok: false, reason: 'not_found' };
      }
      state.shippingBin.splice(idx, 1);
      game.ui?.updateHud?.();
      return { ok: true, index: idx, shippingCount: state.shippingBin.length };
    },
  });

  // ----- E. 地心要塞机关与工业迁机 (Fortress & Factory) -----
  reg('fortress:travel', {
    syncChannel: 'fortress_state',
    executeHost(game, p, ctx) {
      if (!ctx.isRemoteGuest) return FortressMod.switchCavernDepth(game, p.targetZ);
      const peer = game.multiplayer.remotePlayers?.find(r => r.playerId === ctx.actorId);
      const layers = ['surface', 'cavern', 'cavern_z2', 'cavern_z3'];
      if (!peer || !Number.isInteger(p.from) || layers[-p.from] !== peer.layer) return { ok: false, reason: 'stale_route' };
      return FortressMod.prepareDepthRoute(game, p.from, p.targetZ);
    },
    applyAck: FortressMod.applyDepthArrival,
  });

  reg('fortress:harvest_depth', {
    syncChannel: 'fortress_state',
    validate: (_g, p) => ['cavern_z2', 'cavern_z3'].includes(p.layer) &&
      Number.isSafeInteger(p.tx) && Number.isSafeInteger(p.ty),
    executeHost(game, p, ctx) {
      const world = game.worlds?.[p.layer];
      if (!world) return { ok: false, reason: 'missing_world' };
      const harvest = () => FortressMod.harvestDepthResource(game, world, p.tx, p.ty);
      if (!ctx.isRemoteGuest) return harvest();
      const peer = game.multiplayer.remotePlayers?.find(r => r.playerId === ctx.actorId);
      if (!peer || peer.layer !== p.layer || !(peer.hp > 0) || peer.downed ||
          !(Math.hypot((peer.targetX ?? peer.x) - (p.tx + 0.5) * TILE_SIZE,
            (peer.targetY ?? peer.y) - (p.ty + 0.5) * TILE_SIZE) <= 118)) return { ok: false, reason: 'out_of_range' };
      const tx = runWithIsolatedWallet(game, [], harvest);
      return tx.res.ok ? { ...tx.res, grantedBatches: tx.mintedBatches } : tx.res;
    },
  });

  reg('fortress:pull_lever', {
    domain: 'fortress',
    syncChannel: 'fortress_state',
    validate(_game, payload) {
      if (!Number.isSafeInteger(payload?.tx) || !Number.isSafeInteger(payload?.ty)) {
        return { ok: false, reason: 'invalid_lever' };
      }
      return { ok: true };
    },
    executeHost(game, payload) {
      const layer = sanitizeLayer(payload?.layer || game?.activeLayer || 'surface');
      const world = resolveWorldByLayer(game, layer);
      const res = runAsAuthoritativeHost(game, () => FortressMod.pullLever(game, world, payload.tx, payload.ty));
      if (res?.ok && world) {
        const leverTile = WorldMod.getTile(world, payload.tx, payload.ty, false);
        if (leverTile) {
          game.notifyTileMutation?.(leverTile.x, leverTile.y, leverTile, { layer });
          for (const link of leverTile.building?.linkedTargets || []) {
            if (!link || link.layer !== layer) continue;
            const dst = WorldMod.getTile(world, link.tx, link.ty, false);
            if (dst) game.notifyTileMutation?.(dst.x, dst.y, dst, { layer });
          }
        }
      }
      return res;
    },
  });

  reg('fortress:link_lever', {
    domain: 'fortress',
    syncChannel: 'fortress_state',
    validate(_game, payload) {
      if (![payload?.leverTx, payload?.leverTy, payload?.targetTx, payload?.targetTy].every(Number.isSafeInteger)) {
        return { ok: false, reason: 'invalid_link' };
      }
      return { ok: true };
    },
    executeHost(game, payload) {
      const layer = payload?.layer !== undefined ? payload.layer : (game?.activeLayer || 'surface');
      const res = runAsAuthoritativeHost(game, () => FortressMod.linkLeverToTarget(
        game,
        payload.leverTx,
        payload.leverTy,
        payload.targetTx,
        payload.targetTy,
        layer
      ));
      if (res?.ok) {
        const layerKey = typeof layer === 'string' ? sanitizeLayer(layer) : (game?.activeLayer || 'surface');
        const world = resolveWorldByLayer(game, layerKey);
        const leverTile = world ? WorldMod.getTile(world, payload.leverTx, payload.leverTy, false) : null;
        if (leverTile) game.notifyTileMutation?.(leverTile.x, leverTile.y, leverTile, { layer: layerKey });
      }
      return res;
    },
  });

  reg('fortress:craft_magma', {
    domain: 'fortress',
    syncChannel: 'fortress_state',
    validate(_game, payload) {
      const qty = payload?.quantity === undefined ? 1 : Math.floor(Number(payload.quantity));
      if (!Number.isSafeInteger(payload?.tx) || !Number.isSafeInteger(payload?.ty) || !isSafeItemId(payload?.recipeId) || !isPositiveSafeInt(qty)) {
        return { ok: false, reason: 'invalid_batch' };
      }
      return { ok: true };
    },
    executeHost(game, payload, ctx) {
      const layer = sanitizeLayer(payload?.layer || game?.activeLayer || 'surface');
      const world = resolveWorldByLayer(game, layer);
      const qty = payload?.quantity === undefined ? 1 : Math.floor(Number(payload.quantity));
      const res = runAsAuthoritativeHost(game, () => FortressMod.craftAtMagmaStation(game, world, payload.tx, payload.ty, payload.recipeId, qty, { shared: ctx.isRemoteGuest }));
      if (res?.ok && world) {
        const t = WorldMod.getTile(world, payload.tx, payload.ty, false);
        if (t) game.notifyTileMutation?.(t.x, t.y, t, { layer });
      }
      return res;
    },
  });

  reg('fortress:engrave_tile', {
    domain: 'fortress',
    syncChannel: 'fortress_state',
    validate(_game, payload) {
      if (!Number.isSafeInteger(payload?.tx) || !Number.isSafeInteger(payload?.ty)) {
        return { ok: false, reason: 'invalid_surface' };
      }
      return { ok: true };
    },
    executeHost(game, payload) {
      const layer = sanitizeLayer(payload?.layer || game?.activeLayer || 'cavern');
      const world = resolveWorldByLayer(game, layer);
      const res = runAsAuthoritativeHost(game, () => FortressMod.engraveTile(game, world, payload.tx, payload.ty));
      if (res?.ok && world) {
        const t = WorldMod.getTile(world, payload.tx, payload.ty, false);
        if (t) game.notifyTileMutation?.(t.x, t.y, t, { layer });
      }
      return res;
    },
  });

  reg('fortress:comfort_disciple', {
    domain: 'fortress',
    syncChannel: 'fortress_state',
    validate(_game, payload) {
      const itemId = payload?.itemId || 'fortress_ale';
      if (itemId !== 'fortress_ale' && itemId !== 'dish_lavish_feast') {
        return { ok: false, reason: 'invalid_comfort' };
      }
      if (payload?.discipleId === undefined || payload?.discipleId === null) {
        return { ok: false, reason: 'not_melancholy' };
      }
      return { ok: true };
    },
    prepareGuestEscrow(_game, payload) {
      const itemId = payload?.itemId || 'fortress_ale';
      return { ok: true, items: { [itemId]: 1 }, patchPayload: { itemId } };
    },
    executeHost(game, payload, ctx) {
      const itemId = payload?.itemId || 'fortress_ale';
      if (ctx.isRemoteGuest) {
        const tx = runWithIsolatedWallet(
          game,
          [{ itemId, quantity: 1, source: 'legacy', quality: 'normal' }],
          () => FortressMod.comfortDisciple(game, payload.discipleId, itemId)
        );
        return tx.res;
      }
      return runAsAuthoritativeHost(game, () => FortressMod.comfortDisciple(game, payload.discipleId, itemId));
    },
  });

  reg('factory:move_drill', {
    domain: 'factory',
    syncChannel: 'pastoral_artisan',
    validate(_game, payload) {
      const tx = payload?.tx ?? payload?.preview?.source?.x;
      const ty = payload?.ty ?? payload?.preview?.source?.y;
      if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) {
        return { ok: false, reason: 'invalid_coords' };
      }
      return { ok: true };
    },
    executeHost(game, payload) {
      return runAsAuthoritativeHost(game, () => {
        if (payload?.preview?.ok && payload.preview.source && payload.preview.drill && payload.preview.tile) {
          return Factory.moveDryDrill(game, payload.preview);
        }
        const tx = payload?.tx ?? payload?.preview?.source?.x;
        const ty = payload?.ty ?? payload?.preview?.source?.y;
        const plan = Factory.surveyDryDrill(game, tx, ty);
        if (!plan.ok) return plan;
        if (payload?.signature && plan.signature !== payload.signature) {
          return { ok: false, reason: 'terrain_changed' };
        }
        return Factory.moveDryDrill(game, plan);
      });
    },
  });

  // ----- F. 宗门共享联机金库与玩家地面赠礼交易 (Coop Treasury & Drop Trading) -----
  reg('treasury:deposit', {
    domain: 'treasury',
    syncChannel: 'coop_treasury',
    validate(_game, payload) {
      if (!isSafeItemId(payload?.itemId)) return { ok: false, reason: 'invalid_item' };
      if (!isPositiveSafeInt(payload?.qty)) return { ok: false, reason: 'invalid_quantity' };
      return { ok: true };
    },
    prepareGuestEscrow(_game, payload) {
      return { ok: true, items: { [payload.itemId]: payload.qty } };
    },
    executeHost(game, payload, ctx) {
      const { itemId, qty } = payload;
      const treasury = ensureCoopTreasury(game);
      const cur = Math.floor(Number(treasury.items[itemId]) || 0);
      const next = cur + qty;
      if (!Number.isSafeInteger(next)) return { ok: false, reason: 'treasury_overflow' };

      if (!ctx.isRemoteGuest) {
        const debited = debitLocalInventory(game, itemId, qty);
        if (!debited.ok) return debited;
      }

      treasury.items[itemId] = next;
      treasury.rev += 1;
      treasury.logs.push({
        ts: Date.now(),
        type: 'deposit',
        actorId: cleanText(ctx.actorId, 'local', 48),
        actorName: cleanText(ctx.actorName, '掌门', 24),
        itemId,
        qty,
      });
      if (treasury.logs.length > MAX_TREASURY_LOGS) {
        treasury.logs.splice(0, treasury.logs.length - MAX_TREASURY_LOGS);
      }
      markSyncChannelDirty(game, 'coop_treasury');
      game.ui?.updateHud?.();
      return { ok: true, itemId, qty, balance: next, rev: treasury.rev };
    },
  });

  reg('treasury:withdraw', {
    domain: 'treasury',
    syncChannel: 'coop_treasury',
    validate(_game, payload) {
      if (!isSafeItemId(payload?.itemId)) return { ok: false, reason: 'invalid_item' };
      if (!isPositiveSafeInt(payload?.qty)) return { ok: false, reason: 'invalid_quantity' };
      return { ok: true };
    },
    executeHost(game, payload, ctx) {
      const { itemId, qty } = payload;
      const treasury = ensureCoopTreasury(game);
      const cur = Math.floor(Number(treasury.items[itemId]) || 0);
      if (!Number.isSafeInteger(cur) || cur < qty) {
        return { ok: false, reason: 'insufficient_treasury', available: Math.max(0, cur) };
      }
      // 同步原子扣减，彻底杜绝并发透支
      const next = cur - qty;
      if (next === 0) delete treasury.items[itemId];
      else treasury.items[itemId] = next;
      treasury.rev += 1;
      treasury.logs.push({
        ts: Date.now(),
        type: 'withdraw',
        actorId: cleanText(ctx.actorId, 'local', 48),
        actorName: cleanText(ctx.actorName, '掌门', 24),
        itemId,
        qty,
      });
      if (treasury.logs.length > MAX_TREASURY_LOGS) {
        treasury.logs.splice(0, treasury.logs.length - MAX_TREASURY_LOGS);
      }
      markSyncChannelDirty(game, 'coop_treasury');

      if (!ctx.isRemoteGuest) {
        creditLocalInventory(game, [{ itemId, qty, quantity: qty, quality: 'normal', source: 'legacy' }]);
        game.ui?.updateHud?.();
        return { ok: true, itemId, qty, balance: next, rev: treasury.rev };
      }

      const grants = [{ itemId, qty, quantity: qty, quality: 'normal', source: 'legacy' }];
      return { ok: true, itemId, qty, balance: next, rev: treasury.rev, grantItems: grants, grantedBatches: grants };
    },
  });

  // 仅由主机的战斗结算发布。礼物已从钱包划出，战利品则还未归属任何人。
  reg('combat:publish', {
    domain:'combat', allowGuest:false,
    validate(_game, a){
      if (!isSafeItemId(a?.itemId) || !Object.hasOwn(ITEMS,a.itemId) || ITEMS[a.itemId].cat==='currency') return {ok:false,reason:'invalid_item'};
      if (!isPositiveSafeInt(a.qty) || a.qty>9999) return {ok:false,reason:'invalid_quantity'};
      if (!SYNCABLE_ENEMY_LAYER_SET.has(a.layer) || !Number.isFinite(a.x) || !Number.isFinite(a.y)
          || Math.abs(a.x)>2e6 || Math.abs(a.y)>2e6) return {ok:false,reason:'invalid_position'};
      return {ok:true};
    },
    executeHost(game,a,ctx) {
      if (!ctx.isCoop || !ctx.isHost || ctx.isRemoteGuest || !isAuthoritativeHost(game)) return {ok:false,reason:'host_only'};
      const st=ensureNetAuthorityState(game);
      if (st.activeDrops.size>=MAX_ACTIVE_DROPS-4) return {ok:false,reason:'drop_limit'};
      const dropId=makeDropId(game);
      const delay=clamp(Math.round((Number(a.pickupDelay)||.94)*1000),500,1800);
      const drop={
        dropId, itemId:a.itemId, qty:a.qty, x:Math.round(a.x), y:Math.round(a.y), layer:a.layer,
        fromPlayerId:cleanText(ctx.actorId, 'host',48), fromName:cleanText(ctx.actorName,'掌门',24),
        ts:Date.now(), meta:{ combat:true, delay, slot:st.activeDrops.size%9, quality:'normal', source:'legacy' },
      };
      if (!sendCoopAction(game,'coop_drop_spawn',drop,{layer:drop.layer})) return {ok:false,reason:'send_failed'};
      // 传输适配器可能同步回显。已经裁定的物品不能再次落地。
      if (!st.claimedDropIds.has(dropId) && !st.activeDrops.has(dropId)) registerActiveDrop(st,drop);
      return {ok:true,dropId};
    },
  });

  reg('coop:drop_gift', {
    domain: 'coop',
    validate(_game, payload) {
      if (!isSafeItemId(payload?.itemId)) return { ok: false, reason: 'invalid_item' };
      if (!isPositiveSafeInt(payload?.qty)) return { ok: false, reason: 'invalid_quantity' };
      return { ok: true };
    },
    prepareGuestEscrow(game, payload) {
      return {
        ok: true,
        items: { [payload.itemId]: payload.qty },
        patchPayload: {
          x: Math.round(Number(payload?.x ?? game?.player?.x ?? 0)),
          y: Math.round(Number(payload?.y ?? game?.player?.y ?? 0)),
          layer: sanitizeLayer(payload?.layer || game?.activeLayer || 'surface'),
        },
      };
    },
    executeHost(game, payload, ctx) {
      const { itemId, qty } = payload;
      let lotMeta = ctx.isRemoteGuest ? payload._escrowSummary[0] : isPlainObject(payload?.lotMeta)
        ? {
            quality: VALID_QUALITIES.has(payload.lotMeta.quality) ? payload.lotMeta.quality : 'normal',
            source: VALID_SOURCES.has(payload.lotMeta.source) ? payload.lotMeta.source : 'legacy',
          }
        : null;

      if (!ctx.isRemoteGuest) {
        const debited = debitLocalInventory(game, itemId, qty);
        if (!debited.ok) return debited;
        if (!lotMeta && debited.lots[0]) {
          lotMeta = {
            quality: debited.lots[0].quality || 'normal',
            source: debited.lots[0].source || 'legacy',
          };
        }
      }

      const st = ensureNetAuthorityState(game);
      const drop = {
        dropId: makeDropId(game),
        itemId,
        qty,
        meta: lotMeta,
        x: Math.round(Number(payload?.x ?? game?.player?.x ?? 0)),
        y: Math.round(Number(payload?.y ?? game?.player?.y ?? 0)),
        layer: sanitizeLayer(payload?.layer || game?.activeLayer || 'surface'),
        fromPlayerId: cleanText(ctx.actorId, 'local', 48),
        fromName: cleanText(ctx.actorName, '掌门', 24),
        ts: Date.now(),
      };
      registerActiveDrop(st, drop);

      if (ctx.isCoop) {
        sendCoopAction(game, 'coop_drop_spawn', drop, { layer: drop.layer });
      }
      return { ok: true, dropId: drop.dropId, drop };
    },
  });
}

function registerActiveDrop(st, drop) {
  if (!st || !drop || typeof drop.dropId !== 'string' || !drop.dropId) return;
  st.activeDrops.set(drop.dropId, drop);
  while (st.activeDrops.size > MAX_ACTIVE_DROPS) {
    const oldestKey = st.activeDrops.keys().next().value;
    st.activeDrops.delete(oldestKey);
  }
}

export function dropCoopGift(game, itemId, qty = 1, opts = {}) {
  return CoreRegistry.dispatchNetCommand(game, 'coop:drop_gift', {
    itemId,
    qty: Math.floor(Number(qty)),
    x: opts?.x ?? game?.player?.x ?? 0,
    y: opts?.y ?? game?.player?.y ?? 0,
    layer: opts?.layer || game?.activeLayer || 'surface',
  }, opts);
}

function creditCombatDrop(game,drop) {
  const n=drop.qty;
  const got=receiveToPocket(game,drop.itemId,n);
  const accepted=got.acceptedQty || 0;
  if (accepted>0) {
    game.showReceipt?.(drop,accepted,ITEMS[drop.itemId]?.name || drop.itemId);
    game.audio?.play?.('loot_magnet_pickup',{combo:1});
  }
  // 请求发出到裁决返回期间可能换层、背包填满。剩余实物仅属于胜者。
  if (accepted<n) {
    EntitiesMod.spawnLootBurst(game,drop.x,drop.y,[[drop.itemId,n-accepted]],
      {layer:drop.layer,skipBlessingDouble:true,pickupDelay:.8});
    game.toast?.('行囊已满，余下战利品留在原处。','warn');
  }
}

export function canClaimCombatDrop(game,drop,now=Date.now()) {
  if (!drop?.meta?.combat) return {ok:true};
  if (!isPositiveSafeInt(drop.qty) || !Object.hasOwn(ITEMS,drop.itemId) || ITEMS[drop.itemId].cat==='currency') return {ok:false,reason:'invalid_item'};
  if ((game.activeLayer||'surface')!==drop.layer) return {ok:false,reason:'layer_mismatch'};
  const distance=Math.hypot(game.player?.x-drop.x,game.player?.y-drop.y);
  if (!Number.isFinite(distance) || distance>72) return {ok:false,reason:'out_of_range'};
  if (now<drop.ts+drop.meta.delay) return {ok:false,reason:'dropping'};
  const space=canPocketAccept(game,drop.itemId,drop.qty);
  return space.acceptedQty===drop.qty?{ok:true}:{ok:false,reason:'pack_full'};
}

export function requestClaimCoopDrop(game, dropId) {
  if (!game || typeof dropId !== 'string' || !dropId || dropId.length > 64) {
    return { ok: false, reason: 'invalid_drop_id' };
  }
  const st = ensureNetAuthorityState(game);
  const mp = game.multiplayer;

  const pending = st.activeDrops.get(dropId);
  if (pending?.meta?.combat) {
    const ready=canClaimCombatDrop(game,pending);
    if (!ready.ok) return ready;
  }
  if (!mp || !mp.connected) {
    const drop = st.activeDrops.get(dropId);
    if (!drop) return { ok: false, reason: 'not_found' };
    st.activeDrops.delete(dropId);
    addBoundedSet(st.claimedDropIds, dropId, MAX_CLAIMED_DROP_IDS);
    if (drop.meta?.combat) creditCombatDrop(game,drop);
    else creditLocalInventory(game, [{
      itemId: drop.itemId,
      qty: drop.qty,
      quantity: drop.qty,
      quality: drop.meta?.quality || 'normal',
      source: drop.meta?.source || 'legacy',
    }]);
    return { ok: true, accepted: true, dropId, drop };
  }

  const sent = sendCoopAction(game, 'coop_drop_claim', {
    dropId,
    worldId: mp.worldId || '',
  });
  if (!sent) return { ok: false, reason: 'send_failed' };
  return { ok: true, pending: true, dropId };
}

// =========================================================================
// 6. 内置 4 条哈希去重同步通道 (coop_treasury / pastoral_artisan / sandbox_fusion / fortress_state)
// =========================================================================
function registerBuiltInSyncChannels() {
  const reg = (id, spec) => CoreRegistry.registerSyncChannel(id, spec, { allowOverride: false, source: 'netAuthority' });

  // 1) 宗门共享联机金库
  reg('coop_treasury', {
    intervalSec: 1.0,
    scope: 'world',
    dirtySig(game) {
      const t = ensureCoopTreasury(game);
      return `${t.rev}:${Object.keys(t.items).length}:${t.logs.length}`;
    },
    serializeHost(game) {
      const t = ensureCoopTreasury(game);
      return {
        rev: t.rev,
        items: { ...t.items },
        logs: t.logs.slice(-32),
      };
    },
    hydrateGuest(game, data) {
      if (!isPlainObject(data) || hasForbiddenKeyDeep(data)) return;
      const t = ensureCoopTreasury(game);
      t.rev = Number.isSafeInteger(data.rev) && data.rev >= 0 ? data.rev : t.rev + 1;
      t.items = sanitizeItemMap(data.items);
      t.logs = Array.isArray(data.logs)
        ? data.logs.slice(-MAX_TREASURY_LOGS).filter((e) => isPlainObject(e) && isSafeItemId(e.itemId))
        : [];
      game.ui?.updateHud?.();
    },
  });

  // 2) 田园农牧与精加工工坊（绝不泄露/覆写客机私有 ledger 与 inv）
  reg('pastoral_artisan', {
    intervalSec: 1.5,
    scope: 'world',
    serializeHost(game) {
      const farm = game?.farm ? {
        ticks: Number(game.farm.ticks) || 0,
        sluiceTarget: game.farm.sluiceTarget ?? null,
        drainedRows: Array.isArray(game.farm.drainedRows) ? game.farm.drainedRows.slice(0, 64) : [],
        autoDrain: Boolean(game.farm.autoDrain),
        timerUnlocked: Boolean(game.farm.timerUnlocked),
        pendingSwitch: game.farm.pendingSwitch ? { ...game.farm.pendingSwitch } : null,
      } : null;

      const ranchStats = Ranching.serializeRanchStats(game);
      const beastsSummary = Array.isArray(game?.beasts)
        ? game.beasts.slice(0, 80).filter(Boolean).map((b) => ({
            id: b.id,
            speciesId: b.speciesId || b.species || '',
            tamed: Boolean(b.tamed),
            sex: b.sex || 'M',
            ageStage: b.ageStage || 'adult',
            hunger: Math.round(Number(b.hunger ?? 100)),
            markedForHunt: Boolean(b.markedForHunt),
            penMarkerKey: b.penMarkerKey || null,
            pose: Ranching.animalActivity(b),
          stock: Ranching.packStock(b),
            x: Math.round(Number(b.x || 0)),
            y: Math.round(Number(b.y || 0)),
            hp: Math.round(Number(b.hp || 0)),
            maxHp: Math.round(Number(b.maxHp || 1)),
            tame: [b.tameProgress, b.tameQuality, b.tameTier, b.tameTierName, b.torpor, !!b.knockedOut,
              b.feedCd, b.eatTimer, b.fleeTimer, b.dmg, b.speed, b.pregnantProgress, b.pendingMeal, b.ageDays],
          }))
        : [];

      const eco = game?.farmEconomy ? {
        offerDay: Number(game.farmEconomy.offerDay) || 0,
        offers: Array.isArray(game.farmEconomy.offers) ? game.farmEconomy.offers.map((o) => ({ ...o })) : [],
        acceptedId: game.farmEconomy.acceptedId ?? null,
        closedThrough: Math.max(0, (game.day || 1) - 1, game.farmEconomy.lastShippingDay || 0),
      } : null;

      const artisans = [];
      const sw = game?.worlds?.surface;
      if (sw) {
        WorldMod.forEachBuildingTile(sw, (tile) => {
          if (artisans.length >= 64) return;
          const b = tile?.building;
          if (!b || !ArtisanMachines.isArtisanBuilding(b.id)) return;
          artisans.push({
            tx: tile.x,
            ty: tile.y,
            id: b.id,
            artisan: b.artisan ? { ...b.artisan } : null,
          });
        });
      }

      return { farm, ranch: ranchStats, beastsSummary, fullHerd: (game.beasts?.length ?? 0) <= 80, economy: eco, artisans };
    },
    hydrateGuest(game, data) {
      if (!isPlainObject(data) || hasForbiddenKeyDeep(data)) return;
      if (isPlainObject(data.farm)) {
        const f = Farming.ensureFarmState(game);
        if (Number.isFinite(Number(data.farm.ticks))) f.ticks = Number(data.farm.ticks);
        f.sluiceTarget = data.farm.sluiceTarget ?? null;
        if (Array.isArray(data.farm.drainedRows)) f.drainedRows = [...data.farm.drainedRows];
        f.autoDrain = Boolean(data.farm.autoDrain);
        f.timerUnlocked = Boolean(data.farm.timerUnlocked);
        f.pendingSwitch = isPlainObject(data.farm.pendingSwitch) ? { ...data.farm.pendingSwitch } : null;
      }
      if (isPlainObject(data.ranch)) {
        const r = Ranching.ensureRanchState(game);
        if (isPlainObject(data.ranch.ranchAutoSlaughter)) {
          r.autoSlaughter = JSON.parse(JSON.stringify(data.ranch.ranchAutoSlaughter));
        }
        if (isPlainObject(data.ranch.ranchStats)) {
          r.stats = { ...r.stats, ...data.ranch.ranchStats };
        }
      }
      if (Array.isArray(data.beastsSummary)) {
        game.beasts ??= [];
        const liveIds = new Set();
        const byId = new Map();
        for (const b of game.beasts) {
          if (b && b.id !== undefined) byId.set(b.id, b);
        }
        for (const sb of data.beastsSummary) {
          if (!isPlainObject(sb) || sb.id === undefined) continue;
          if (!Object.hasOwn(BEAST_SPECIES, sb.speciesId) || !(sb.hp > 0)) continue;
          let local = byId.get(sb.id);
          if (local && local.speciesId !== sb.speciesId) {
            game.beasts.splice(game.beasts.indexOf(local), 1);
            local = null;
          }
          if (!local) {
            local = EntitiesMod.createBeast(sb.speciesId, sb.x, sb.y, sb.tamed);
            local.id = sb.id;
            game.beasts.push(local);
          }
          liveIds.add(sb.id);
          local._netX = sb.x;
          local._netY = sb.y;
          local.maxHp = sb.maxHp;
          if (Array.isArray(sb.tame)) {
            const keys = ['tameProgress','tameQuality','tameTier','tameTierName','torpor','knockedOut',
              'feedCd','eatTimer','fleeTimer','dmg','speed','pregnantProgress','pendingMeal','ageDays'];
            keys.forEach((k, i) => { if (sb.tame[i] != null || k === 'pendingMeal') local[k] = sb.tame[i]; });
          }
          local.tamed = Boolean(sb.tamed);
          local.sex = sb.sex === 'F' ? 'F' : 'M';
          local.ageStage = sb.ageStage === 'juvenile' ? 'juvenile' : 'adult';
          local.hunger = clamp(Number(sb.hunger ?? local.hunger ?? 100), 0, 100);
          local.markedForHunt = Boolean(sb.markedForHunt);
          local.penMarkerKey = typeof sb.penMarkerKey === 'string' ? sb.penMarkerKey : null;
          local._pastureAction = Ranching.animalActivity(sb.pose);
          Ranching.readStock(local,sb.stock);
          if (Number.isFinite(Number(sb.hp))) local.hp = Number(sb.hp);
        }
        if (data.fullHerd === true) {
          game.beasts = game.beasts.filter(b => liveIds.has(b.id));
          if (game.player?.mountId && !liveIds.has(game.player.mountId)) game.player.mountId = null;
        }
      }
      if (isPlainObject(data.economy)) {
        const eco = FarmEconomy.ensureEconomyState(game);
        const previousOffers = JSON.stringify(eco.offers);
        const lastClose = eco.lastShippingDay;
        eco.offerDay = Number(data.economy.offerDay) || 0;
        if (Array.isArray(data.economy.offers)) eco.offers = JSON.parse(JSON.stringify(data.economy.offers));
        eco.acceptedId = data.economy.acceptedId ?? null;
        if (data.economy.closedThrough > eco.lastShippingDay) {
          FarmEconomy.applyShippingClose(game, data.economy.closedThrough);
        }
        if (game.ui?.currentModal === 'market' &&
            (lastClose !== eco.lastShippingDay || previousOffers !== JSON.stringify(eco.offers))) game.ui.renderModal?.();
      }
      if (Array.isArray(data.artisans) && game?.worlds?.surface) {
        const sw = game.worlds.surface;
        for (const entry of data.artisans) {
          if (!isPlainObject(entry) || !Number.isSafeInteger(entry.tx) || !Number.isSafeInteger(entry.ty)) continue;
          const tile = WorldMod.getTile(sw, entry.tx, entry.ty, false);
          if (tile?.building && tile.building.id === entry.id) {
            tile.building.artisan = isPlainObject(entry.artisan) ? { ...entry.artisan } : null;
            WorldMod.markTileDirty(sw, tile);
          }
        }
      }
    },
  });

  // 3) 五象合一沙盒状态
  reg('sandbox_fusion', {
    intervalSec: 1.5,
    scope: 'world',
    serializeHost(game) {
      const data = SandboxFusion.serializeSandboxFusion(game);
      data.bills = data.bills.filter(b => b.shared);
      delete data.freshness;
      delete data.lastFreshnessDay;
      delete data.waystoneCd;
      return data;
    },
    hydrateGuest(game, data) {
      if (!isPlainObject(data) || hasForbiddenKeyDeep(data)) return;
      try {
        const local = SandboxFusion.ensureSandboxFusionState(game);
        SandboxFusion.hydrateSandboxFusion(game, {
          ...data, freshness: local.freshness, lastFreshnessDay: local.lastFreshnessDay, waystoneCd: local.waystoneCd,
        });
      } catch (err) {
        console.error('[NetAuthority] sandbox_fusion hydrateGuest error:', err);
      }
    },
  });

  // 4) 地心要塞状态（跳过只限房主的 hydrateFortressState，客机直接轻量同步共享摘要）
  reg('fortress_state', {
    intervalSec: 2.0,
    scope: 'world',
    onHostMigrate(game, isNowHost) {
      if (isNowHost) FortressMod.discardFormerHostJobs(game);
    },
    serializeHost(game) {
      const fs = game?.stats?.fortressState;
      if (!isPlainObject(fs)) return null;
      return {
        version: 1,

        depths: FortressMod.sharedDepthEdits(game),
        nextId: Number.isSafeInteger(fs.nextId) ? fs.nextId : 1,
        stairs: isPlainObject(fs.stairs) ? JSON.parse(JSON.stringify(fs.stairs)) : {},
        engravings: Array.isArray(fs.engravings) ? fs.engravings.slice(-64) : [],
        artifacts: Array.isArray(fs.artifacts) ? JSON.parse(JSON.stringify(fs.artifacts.slice(-48))) : [],
        chronicle: Array.isArray(fs.chronicle) ? JSON.parse(JSON.stringify(fs.chronicle.slice(-48))) : [],
        captives: Array.isArray(fs.captives) ? JSON.parse(JSON.stringify(fs.captives.slice(-32))) : [],
        moods: isPlainObject(fs.moods) ? JSON.parse(JSON.stringify(fs.moods)) : {},
        melancholy: isPlainObject(fs.melancholy) ? JSON.parse(JSON.stringify(fs.melancholy)) : {},
        nobles: isPlainObject(fs.nobles) ? JSON.parse(JSON.stringify(fs.nobles)) : {},
        mandates: Array.isArray(fs.mandates) ? JSON.parse(JSON.stringify(fs.mandates.slice(-16))) : [],
      };
    },
    hydrateGuest(game, data) {
      if (!isPlainObject(data) || hasForbiddenKeyDeep(data)) return;
      game.stats = game.stats || {};
      const prev = isPlainObject(game.stats.fortressState) ? game.stats.fortressState : {};
      game.stats.fortressState = {
        ...prev,
        ...JSON.parse(JSON.stringify(data)),
        activeDepth: prev.activeDepth ?? game.activeDepth ?? 0,
        depths: isPlainObject(prev.depths) ? prev.depths : {},
      };
      FortressMod.syncDepthEdits(game, data.depths);
      const cavern = game.worlds?.cavern;
      if (cavern && Array.isArray(data.engravings)) {
        for (const entry of data.engravings) {
          if (!Array.isArray(entry) || !Number.isSafeInteger(entry[0]) || !Number.isSafeInteger(entry[1]) || typeof entry[2] !== 'string') {
            continue;
          }
          const tile = WorldMod.getTile(cavern, entry[0], entry[1], false);
          if (tile && tile.engraving !== entry[2]) {
            tile.smoothed = true;
            tile.engraving = entry[2];
            tile.beauty = 6;
            WorldMod.markTileDirty(cavern, tile);
          }
        }
      }
    },
  });
}

function ensureBuiltinsRegistered() {
  if (_builtinsRegistered) return;
  _builtinsRegistered = true;
  registerBuiltInNetCommands();
  registerBuiltInSyncChannels();
}

// =========================================================================
// 7. 5Hz 房主权威动态敌怪同步与 60FPS 客机平滑插值
// =========================================================================
function collectOccupiedEnemyLayers(game, explicitLayers = null) {
  if (Array.isArray(explicitLayers) && explicitLayers.length > 0) {
    return explicitLayers.filter((l) => SYNCABLE_ENEMY_LAYER_SET.has(l));
  }
  const set = new Set();
  const hostLayer = game?.activeLayer || 'surface';
  if (SYNCABLE_ENEMY_LAYER_SET.has(hostLayer)) set.add(hostLayer);
  for (const rp of game?.multiplayer?.remotePlayers || []) {
    if (rp && typeof rp.layer === 'string' && SYNCABLE_ENEMY_LAYER_SET.has(rp.layer)) {
      set.add(rp.layer);
    }
  }
  if (set.size === 0) set.add('surface');
  return Array.from(set);
}

function getLayerAnchors(game, layer) {
  const anchors = [];
  if (game?.player && (game.activeLayer || 'surface') === layer) {
    anchors.push({ x: Number(game.player.x) || 0, y: Number(game.player.y) || 0 });
  }
  for (const rp of game?.multiplayer?.remotePlayers || []) {
    if (rp && (rp.layer || 'surface') === layer) {
      anchors.push({ x: Number(rp.x) || 0, y: Number(rp.y) || 0 });
    }
  }
  if (anchors.length === 0 && game?.worlds?.[layer]) {
    const w = game.worlds[layer];
    anchors.push({ x: (Number(w.spawnX) || 44) * 32, y: (Number(w.spawnY) || 44) * 32 });
  }
  return anchors;
}

// enemy_sync 前 11 位沿用原协议。仅有动作时追加短数字数组，最多两段预警。
// 客机只绘制提示，不把房主动作写入本地招式状态机、伤害队列或存档。
const WARNING_SHAPES = ['circle','cone','rail','ring'];
const WARNING_STRIDE = 10;
function packEnemyHints(en) {
  const pins=en.pinTimer>0 ? Math.min(2,en.embeddedPins||0) : 0;
  const flags=(en._burrowed?1:0) | (en.shieldUp?2:0) | (pins<<2);
  const phase=en.bossPattern;
  if (!flags && !en._tell && !en.isColossalTitan && !phase?.telegraph && !phase?.echoSlam?.telegraph) return null;
  const values=[flags];
  const add=(part,timer)=>{
    if (!(timer>0) || !part || values.length>=(en.isColossalTitan?5:2)*WARNING_STRIDE+1) return;
    const shape=WARNING_SHAPES.indexOf(part.shape);
    if (shape<0 || !Number.isFinite(part.x) || !Number.isFinite(part.y)) return;
    values.push(shape,Math.round(part.x),Math.round(part.y),
      Math.round(part.radius || part.range || part.length || 0),Math.round(part.width || part.innerRadius || 0),
      Math.round((part.angle||0)*1000),Math.round((part.halfAngle||0)*1000),
      Math.ceil(timer*100),Math.ceil((part.maxTimer||timer)*100),part.element==='ice'?1:0);
  };
  if (en.aggro && !(en.stunTimer>0) && Array.isArray(en._tell?.parts)) {
    for (const part of en._tell.parts) add(part,en._tell.timer);
  }
  if (en.isColossalTitan) for (const part of titanWarnings(en)) add(part,part.timer);
  add(phase?.telegraph,phase?.telegraph?.timer);
  add(phase?.echoSlam?.telegraph,phase?.echoSlam?.timer);
  return flags || values.length>1 ? values : null;
}

function readEnemyHints(values,layer) {
  if (!Array.isArray(values) || values.length>1+5*WARNING_STRIDE ||
      (values.length-1)%WARNING_STRIDE!==0 || !values.every(Number.isSafeInteger)) return null;
  const flags=values[0];
  if (flags<0 || flags>11) return null;
  const parts=[];
  for(let i=1;i<values.length;i+=WARNING_STRIDE) {
    const [kind,x,y,size,width,bearing,arc,time,total,ice]=values.slice(i,i+WARNING_STRIDE);
    const shape=WARNING_SHAPES[kind];
    if(!shape || size<1 || size>1024 || width<0 || width>512 || Math.abs(bearing)>6300 ||
       arc<0 || arc>3142 || time<1 || time>total || total>500 || Math.abs(x)>1e7 || Math.abs(y)>1e7) continue;
    parts.push({shape,x,y,radius:size,length:size,range:size,width,innerRadius:width,
      angle:bearing/1000,halfAngle:arc/1000,element:ice?'ice':'fire',layer,
      timer:time/100,maxTimer:total/100,visualOnly:true,isWarningOnly:true,dmg:0});
  }
  return {burrowed:!!(flags&1),shield:!!(flags&2),pins:flags>>2,parts,age:0};
}

export function buildEnemySyncPayload(game, opts = {}) {
  const st = ensureNetAuthorityState(game);
  const layersToSync = collectOccupiedEnemyLayers(game, opts?.layers);
  const maxPerLayer = isPositiveSafeInt(opts?.maxPerLayer) ? Math.min(64, opts.maxPerLayer) : MAX_ENEMIES_PER_LAYER;
  const layers = {};

  for (const layer of layersToSync) {
    const rawList = Array.isArray(game?.enemies?.[layer]) ? game.enemies[layer] : [];
    const anchors = getLayerAnchors(game, layer);
    const alive = [];
    for (let i = 0; i < rawList.length; i++) {
      const e = rawList[i];
      if (!e || !(Number(e.hp) > 0) || e._deathSettled || e._riftDespawnPending) continue;
      if (!e.netId || typeof e.netId !== 'string') {
        e.netId = (typeof e.id === 'string' && e.id) ? e.id : `${layer}_en_${i + 1}`;
      }
      let minDistSq = Infinity;
      const ex = Number(e.x) || 0;
      const ey = Number(e.y) || 0;
      for (let j = 0; j < anchors.length; j++) {
        const dx = ex - anchors[j].x;
        const dy = ey - anchors[j].y;
        const d2 = dx * dx + dy * dy;
        if (d2 < minDistSq) minDistSq = d2;
      }
      alive.push({
        e,
        isBoss: Boolean(e.isBoss || e.isGuardian),
        minDistSq,
      });
    }
    alive.sort((a, b) => {
      if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
      return a.minDistSq - b.minDistSq;
    });

    const packed = [];
    const limit = Math.min(maxPerLayer, alive.length);
    for (let i = 0; i < limit; i++) {
      const { e, isBoss } = alive[i];
      const phase = Math.max(1, Math.round(Number(e.bossPhase ?? e.phase ?? 1)));
      packed.push([
        String(e.netId).slice(0, 64),
        String(e.typeId || 'zombie').slice(0, 48),
        Math.round(Number(e.x) || 0),
        Math.round(Number(e.y) || 0),
        Math.round(Number(e.vx) || 0),
        Math.round(Number(e.vy) || 0),
        Math.max(1, Math.round(Number(e.hp) || 1)),
        Math.max(1, Math.round(Number(e.maxHp ?? e.hp) || 1)),
        phase,
        isBoss ? 1 : 0,
        cleanText(e.name || '', '', 32),
      ]);
      const hints=packEnemyHints(e);
      const summon=isBoss && e.summonedByItem ? packSummon(e) : null;
      const action=summon || (hints && fieldSerial(game,e));
      if (hints || action) packed[packed.length-1].push(hints);
      if (action) packed[packed.length-1].push(action);
    }
    appendReleases(game,layer,packed);
    layers[layer] = packed;
  }

  return {
    rev: st ? ++st.enemySyncRev : 1,
    ts: Date.now(),
    layers,
  };
}

export function broadcastEnemySync(game, opts = {}) {
  if (!game?.multiplayer?.connected || !isAuthoritativeHost(game)) return false;
  const payload = buildEnemySyncPayload(game, opts);
  return sendCoopAction(game, 'enemy_sync', payload);
}

export function tickEnemySync(game, dt) {
  if (!game?.multiplayer?.connected || !isAuthoritativeHost(game)) return false;
  const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
  if (step <= 0) return false;
  const st = ensureNetAuthorityState(game);
  st.enemySyncAcc += step;
  if (st.enemySyncAcc < ENEMY_SYNC_INTERVAL_SEC) return false;
  st.enemySyncAcc %= ENEMY_SYNC_INTERVAL_SEC;
  return broadcastEnemySync(game);
}

export function applyGuestEnemySync(game, msgOrPayload) {
  if (!game || typeof game !== 'object' || !msgOrPayload || typeof msgOrPayload !== 'object') return 0;
  const mp = game.multiplayer;
  if (mp?.connected && isAuthoritativeHost(game)) return 0;
  if (msgOrPayload.playerId && mp?.hostId && msgOrPayload.playerId !== mp.hostId) return 0;

  const payload = (msgOrPayload.payload && typeof msgOrPayload.payload === 'object')
    ? msgOrPayload.payload
    : msgOrPayload;
  if (hasForbiddenKeyShallow(payload)) return 0;

  let layersMap = null;
  if (isPlainObject(payload.layers)) {
    layersMap = payload.layers;
  } else if (typeof payload.layer === 'string' && Array.isArray(payload.enemies)) {
    layersMap = { [payload.layer]: payload.enemies };
  }
  if (!layersMap) return 0;
  const fieldState=beginFieldSync(game,payload.rev);

  game.enemies = game.enemies || { surface: [], cavern: [], siege: [] };
  let totalUpdated = 0;

  for (const [layer, tuples] of Object.entries(layersMap)) {
    if (!SYNCABLE_ENEMY_LAYER_SET.has(layer) || !Array.isArray(tuples)) continue;
    if (!Array.isArray(game.enemies[layer])) game.enemies[layer] = [];
    const list = game.enemies[layer];

    const byNetId = new Map();
    for (const en of list) {
      if (!en) continue;
      if (typeof en.netId === 'string' && en.netId) byNetId.set(en.netId, en);
      if (typeof en.id === 'string' && en.id && !byNetId.has(en.id)) byNetId.set(en.id, en);
    }

    const seenIds = new Set();
    const limit = Math.min(MAX_ENEMIES_PER_LAYER, tuples.length);
    for (let i = 0; i < limit; i++) {
      const row = tuples[i];
      if (!Array.isArray(row) || row.length < 8) continue;
      const netId = typeof row[0] === 'string' ? row[0].trim().slice(0, 64) : '';
      const typeId = typeof row[1] === 'string' ? row[1].trim().slice(0, 48) : '';
      const x = Number(row[2]);
      const y = Number(row[3]);
      const vx = Number(row[4]) || 0;
      const vy = Number(row[5]) || 0;
      const hp = Number(row[6]);
      const maxHp = Math.max(1, Number(row[7]) || 1);
      const bossPhase = Math.max(1, Math.round(Number(row[8]) || 1));
      const isBoss = Boolean(row[9]);
      const name = typeof row[10] === 'string' ? cleanText(row[10], '', 32) : '';

      if (!netId || !typeId || !Number.isFinite(x) || !Number.isFinite(y) || !(hp > 0)) continue;
      seenIds.add(netId);

      let en = byNetId.get(netId);
      if (!en) {
        en = EntitiesMod.createEnemy(typeId, x, y, 1.0, { id: netId, netId });
        en.id = netId;
        en.netId = netId;
        en._netSynced = true;
        en._netTargetX = x;
        en._netTargetY = y;
        list.push(en);
        byNetId.set(netId, en);
      }

      en._netSynced = true;
      en._netLastSyncAt = Date.now();
      en._netHints = readEnemyHints(row[11],layer);
      en._netTargetX = x;
      en._netTargetY = y;
      if (Math.hypot((Number(en.x) || 0) - x, (Number(en.y) || 0) - y) > 260) {
        en.x = x;
        en.y = y;
      }
      en.vx = vx;
      en.vy = vy;
      en.hp = hp;
      en.maxHp = maxHp;
      en.phase = bossPhase;
      en.bossPhase = bossPhase;
      if (isBoss) en.isBoss = true;
      if (isBoss && row[12] && (layer==='surface' || layer==='cavern')) restoreSummon(en,row[12]);
      if (!isBoss && row[12] && layer===game.activeLayer) witnessField(fieldState,en,row[12],layer);
      if (name) en.name = name;
      totalUpdated += 1;
    }
    if (layer===game.activeLayer) confirmField(fieldState,tuples,layer);

    // 仅裁剪已被房主同步覆盖图层上的失效敌怪，非同步图层不受影响
    for (let i = list.length - 1; i >= 0; i--) {
      const en = list[i];
      const key = (typeof en?.netId === 'string' && en.netId) ? en.netId : String(en?.id || '');
      if (!seenIds.has(key)) {
        list.splice(i, 1);
      }
    }
  }

  return totalUpdated;
}

export function tickGuestEnemyInterpolation(game, dt) {
  if (!game || !game.enemies) return 0;
  if (game.multiplayer?.connected && isAuthoritativeHost(game)) return 0;
  const step = clamp(Number(dt) || 0.016, 0.001, 0.1);
  const alpha = 1 - Math.exp(-16 * step);
  let count = 0;

  for (const layer of SYNCABLE_ENEMY_LAYERS) {
    const list = game.enemies[layer];
    if (!Array.isArray(list) || list.length === 0) continue;
    for (let i = 0; i < list.length; i++) {
      const en = list[i];
      if (!en || !Number.isFinite(en._netTargetX) || !Number.isFinite(en._netTargetY)) continue;
      if (en._netHints) {
        const hints=en._netHints;
        for (const part of hints.parts) part.timer=Math.max(0,part.timer-step);
        hints.age += step;
        if (hints.age>0.8 && !hints.parts.some(part=>part.timer>0)) en._netHints=null;
      }
      en.x = (Number(en.x) || 0) + (en._netTargetX - (Number(en.x) || 0)) * alpha;
      en.y = (Number(en.y) || 0) + (en._netTargetY - (Number(en.y) || 0)) * alpha;
      if (Math.abs(Number(en.vx) || 0) > 1 || Math.abs(Number(en.vy) || 0) > 1) {
        en.facing = Math.atan2(Number(en.vy) || 0, Number(en.vx) || 0);
      }
      count += 1;
    }
  }
  return count;
}

// =========================================================================
// 8. 紧凑增量全量快照 (buildHostFullSnapshot / applyGuestFullSnapshot)
//    支持 1,000+ 修改地块稳定压在 128KB 以内，严禁调用 _applySaveData
// =========================================================================
function packCompactBuilding(b) {
  if (!b || typeof b !== 'object' || typeof b.id !== 'string') return null;
  const out = { id: b.id };
  const hp = Number.isFinite(Number(b.hp)) ? Math.round(Number(b.hp)) : null;
  const maxHp = Number.isFinite(Number(b.maxHp)) ? Math.round(Number(b.maxHp)) : null;
  if (hp !== null) out.hp = hp;
  if (maxHp !== null && maxHp !== hp) out.maxHp = maxHp;
  if (Number.isInteger(b.dir) && b.dir > 0) out.dir = b.dir;
  if (b.blueprint) {
    out.blueprint = true;
    if (Number.isFinite(Number(b.buildProgress)) && Number(b.buildProgress) > 0) {
      out.buildProgress = Math.round(Number(b.buildProgress) * 100) / 100;
    }
  }
  if (b.hostile) out.hostile = true;
  if (b.townOwned) out.townOwned = true;
  if (b.id==='arrow_turret' && !b.hostile && !b.townOwned) {
    if (Number.isSafeInteger(b.boltStock) && b.boltStock>0) out.boltStock=Math.min(12,b.boltStock);
    if (Number.isSafeInteger(b.boltFacing)) out.boltFacing=b.boltFacing & 7;
    if (b.cd>0) out.cd=Math.min(1.25,Math.ceil(b.cd*20)/20);
  }
  if (Number.isInteger(b.bWidth) && b.bWidth > 1) out.bWidth = b.bWidth;
  if (Number.isInteger(b.bHeight) && b.bHeight > 1) out.bHeight = b.bHeight;
  if (Number.isInteger(b.recipeIdx) && b.recipeIdx >= 0) out.recipeIdx = b.recipeIdx;
  if (isPlainObject(b.artisan)) {
    const a = b.artisan;
    out.artisan = {
      ...(a.inputId ? { inputId: a.inputId } : {}),
      ...(a.outputId ? { outputId: a.outputId } : {}),
      outputCount: a.outputCount ?? 1,
      progress: Math.round((Number(a.progress) || 0) * 10) / 10,
      duration: Number(a.duration) || 0,
      ...(a.ready ? { ready: true } : {}),
      quality: a.quality || 'normal',
      ...(a.inputSource ? { inputSource: a.inputSource } : {}),
    };
  }
  if (Number.isFinite(Number(b.feedBuffer)) && Number(b.feedBuffer) > 0) {
    out.feedBuffer = Math.round(Number(b.feedBuffer) * 100) / 100;
  }
  if (Array.isArray(b.allowedSpecies)) out.allowedSpecies = [...b.allowedSpecies];
  if (b.sluiceOpen === true || b.sluiceOpen === false) out.sluiceOpen = b.sluiceOpen;
  if (b.pulled) out.pulled = true;
  if (Array.isArray(b.linkedTargets) && b.linkedTargets.length > 0) {
    out.linkedTargets = b.linkedTargets.map((l) => ({ tx: l.tx, ty: l.ty, layer: l.layer }));
  }
  if (b.raised) out.raised = true;
  if (typeof b.open === 'boolean') out.open = b.open;
  if (b.locked) out.locked = true;
  if (b.armed === false) out.armed = false;
  if (Array.isArray(b.queue) && b.queue.length > 0) out.queue = b.queue.slice(0, 32);
  if (typeof b.opStatus === 'string' && b.opStatus && b.opStatus !== 'idle') out.opStatus = b.opStatus;
  return out;
}

function packCompactCrop(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string') return null;
  const growth = Math.round((Number(c.growth) || 0) * 100) / 100;
  const maxGrowth = Number(c.maxGrowth) || 24;
  const out = {
    id: c.id,
    growth,
    maxGrowth,
  };
  const defaultStage = growth >= maxGrowth
    ? 'ripe'
    : (c.id === 'lingzhi' ? (growth >= 12 ? 'drying' : 'establishing') : 'growing');
  if (typeof c.stage === 'string' && c.stage && c.stage !== defaultStage) out.stage = c.stage;
  if (isPositiveSafeInt(c.cycleId) && c.cycleId !== 1) out.cycleId = c.cycleId;
  if (typeof c.quality === 'string' && c.quality !== 'normal') out.quality = c.quality;
  if (Number(c.dryStress) > 0) out.dryStress = Math.round(Number(c.dryStress) * 10) / 10;
  if (Number(c.excessWet) > 0) out.excessWet = Math.round(Number(c.excessWet) * 10) / 10;
  if (c.regrowing) out.regrowing = true;
  if (c.withered) out.withered = true;
  return out;
}

function packCompactTilePatch(t, fromModifiedKeys = false) {
  const patch = {};
  const hasAutoClearSurface = Boolean(t.building || WorldMod.hasBuildingPart(t) || t.tilled || t.crop || t.overheadMountain);
  if (typeof t.ground === 'string' && t.ground) {
    // 耕地/作物格默认草地可省写；其余地形与非草地完整保留
    if (!(t.ground === 'grass' && (t.tilled || t.crop) && !t.terraformed)) {
      patch.ground = t.ground;
    }
  }

  if (t.rock && typeof t.rock === 'object') {
    const r = {
      type: t.rock.type,
      hp: Math.round(Number(t.rock.hp) || 0),
      maxHp: Math.round(Number(t.rock.maxHp) || 1),
    };
    if (t.rock.reserves !== undefined) r.reserves = t.rock.reserves;
    if (isPositiveSafeInt(t.rock.drillReserves)) r.drillReserves = t.rock.drillReserves;
    patch.rock = r;
  } else if (t.rock === null && !hasAutoClearSurface && (fromModifiedKeys || t.minedRockType || t.ground === 'cave_stone')) {
    patch.rock = null;
  }

  if (t.resource && typeof t.resource === 'object' && !t.rock) {
    patch.resource = {
      type: t.resource.type,
      ...(Number.isFinite(Number(t.resource.hp)) ? { hp: Math.round(Number(t.resource.hp)) } : {}),
      ...(Number.isFinite(Number(t.resource.maxHp)) ? { maxHp: Math.round(Number(t.resource.maxHp)) } : {}),
      ...(t.resource.reserves !== undefined ? { reserves: t.resource.reserves } : {}),
      ...(t.resource.vein ? { vein: true } : {}),
      ...(t.resource.forage ? { forage: true } : {}),
    };
  } else if (fromModifiedKeys && t.resource === null && !t.rock && !hasAutoClearSurface) {
    patch.resource = null;
  }

  if (t.overheadMountain) patch.overhead = true;
  if (typeof t.minedRockType === 'string' && t.minedRockType) patch.minedRockType = t.minedRockType;
  if (t.artificialRock && t.rock) patch.artificialRock = true;
  if (t.terraformed) patch.terraformed = true;
  if (t.isBridge) patch.isBridge = true;
  if (t.isCourtyard) patch.isCourtyard = true;
  if (t.isMountainPass) patch.isMountainPass = true;
  if (t.spiritInfused) patch.spiritInfused = true;
  if (t.draining) patch.draining = true;

  if (t.tilled) patch.tilled = true;
  const hasMoisture = (t.tilled || t.crop || Number(t.moisture) > 0) && Number.isFinite(Number(t.moisture));
  const roundedMoisture = hasMoisture ? Math.round(Number(t.moisture) * 1000) / 1000 : null;
  if (roundedMoisture !== null) {
    patch.moisture = roundedMoisture;
    if (Boolean(t.watered) !== (roundedMoisture >= 0.45)) {
      patch.watered = Boolean(t.watered);
    }
  } else if (t.watered) {
    patch.watered = true;
  }
  if (typeof t.soilQuality === 'string' && t.soilQuality !== 'normal' && VALID_QUALITIES.has(t.soilQuality)) {
    patch.soilQuality = t.soilQuality;
  }
  if (typeof t.fertType === 'string' && t.fertType) patch.fertType = t.fertType;

  if (t.crop) {
    const c = packCompactCrop(t.crop);
    if (c) patch.crop = c;
  }
  if ((t.tilled || t.crop) && isPositiveSafeInt(t.cycleId) && t.cycleId !== 1 && patch.crop?.cycleId !== t.cycleId) {
    patch.cycleId = t.cycleId;
  }
  if (t.building) {
    const b = packCompactBuilding(t.building);
    if (b) patch.building = b;
  }
  if (Number.isInteger(t.bWidth) && t.bWidth > 1) patch.bWidth = t.bWidth;
  if (Number.isInteger(t.bHeight) && t.bHeight > 1) patch.bHeight = t.bHeight;
  if (WorldMod.hasBuildingPart(t)) {
    patch.buildingPartOf = {
      ox: t.buildingPartOf.ox,
      oy: t.buildingPartOf.oy,
      id: t.buildingPartOf.id,
    };
  }
  if (t.ruin?.looted) patch.ruin = { ...t.ruin };
  if (typeof t.engraving === 'string' && t.engraving) {
    patch.engraving = t.engraving;
    if (t.smoothed) patch.smoothed = true;
    if (Number.isFinite(Number(t.beauty))) patch.beauty = Number(t.beauty);
  }
  return patch;
}

export function serializeCompactModifiedTiles(world, opts = {}) {
  if (!world || typeof world !== 'object') return [];
  const maxBytes = isPositiveSafeInt(opts?.maxBytes) ? opts.maxBytes : 96000;
  const seen = new Set();
  const priorityHigh = [];
  const priorityLow = [];

  const visitTile = (t, fromModified) => {
    if (!t || !Number.isSafeInteger(t.x) || !Number.isSafeInteger(t.y)) return;
    const key = `${t.x},${t.y}`;
    if (seen.has(key)) return;
    seen.add(key);
    const patch = packCompactTilePatch(t, fromModified);
    if (Object.keys(patch).length === 0) return;
    const tuple = [t.x, t.y, patch];
    if (t.building || WorldMod.hasBuildingPart(t) || t.crop || t.tilled) {
      priorityHigh.push(tuple);
    } else {
      priorityLow.push(tuple);
    }
  };

  if (world.modifiedKeys) {
    for (const key of world.modifiedKeys) {
      const comma = key.indexOf(',');
      if (comma < 0) continue;
      const tx = Number(key.slice(0, comma));
      const ty = Number(key.slice(comma + 1));
      const t = WorldMod.getTile(world, tx, ty, false);
      if (t) visitTile(t, true);
    }
  }

  WorldMod.forEachLoadedTile(world, (t) => {
    if (
      t.building || WorldMod.hasBuildingPart(t) || t.crop || t.tilled || t.watered
      || t.ruin?.looted || t.overheadMountain || t.terraformed || t.artificialRock
      || t.minedRockType || t.engraving || t.ground === 'glassed_crater'
      || t.ground === 'reclaimed_land' || t.ground === 'spirit_rift'
      || (t.rock && (t.rock.hp < t.rock.maxHp || t.rock.drillReserves !== undefined))
    ) {
      visitTile(t, false);
    }
  });

  const out = [];
  let bytes = 2;
  const appendList = (src) => {
    for (let i = 0; i < src.length; i++) {
      const row = src[i];
      const len = jsonBytes(row) + 1;
      if (bytes + len > maxBytes) break;
      bytes += len;
      out.push(row);
    }
  };
  appendList(priorityHigh);
  appendList(priorityLow);
  return out;
}

export function buildHostFullSnapshot(game, opts = {}) {
  const st = ensureNetAuthorityState(game);
  const maxBytes = isPositiveSafeInt(opts?.maxBytes) ? opts.maxBytes : DEFAULT_MAX_SNAPSHOT_BYTES;
  const channels = {};
  for (const ch of CoreRegistry.listSyncChannels()) {
    try {
      channels[ch.id] = ch.serializeHost(game);
    } catch (_) {}
  }

  const treasury = ensureCoopTreasury(game);
  const coopTreasury = {
    rev: treasury.rev,
    items: { ...treasury.items },
    logs: treasury.logs.slice(-32),
  };

  const surfaceSeed = Math.round(Number(game?.worlds?.surface?.seed ?? game?.multiplayer?.worldSeed ?? 2026));
  const baseShell = {
    version: 1,
    ts: Date.now(),
    rev: st ? ++st.snapshotRev : 1,
    patchSeq: Math.max(0, Math.floor(Number(game?.multiplayer?.worldMeta?.patchSeq ?? game?.multiplayer?._lastPatchSeq ?? 0))),
    worldId: String(game?.multiplayer?.worldId || `${game?.multiplayer?.roomCode || 'coop'}:${surfaceSeed}`),
    worldSeed: surfaceSeed,
    day: Math.max(1, Math.floor(Number(game?.day) || 1)),
    seasonIdx: Math.floor(Number(game?.seasonIdx) || 0),
    timeOfDay: Number(game?.timeOfDay ?? 8),
    era: Math.floor(Number(game?.era) || 0),
    sectName: cleanText(game?.sectName || '青云宗', '青云宗', 32),
    coopTreasury,
    channels,
    tilesSurface: [],
    tilesCavern: [],
  };

  const shellBytes = jsonBytes(baseShell);
  const remainingBudget = Math.max(0, maxBytes - shellBytes - 512);
  const cavernCap = game?.worlds?.cavern ? Math.floor(remainingBudget * 0.30) : 0;
  baseShell.tilesCavern = game?.worlds?.cavern && cavernCap > 2
    ? serializeCompactModifiedTiles(game.worlds.cavern, { maxBytes: cavernCap })
    : [];
  const actualCavernBytes = jsonBytes(baseShell.tilesCavern);
  const surfaceBudget = remainingBudget - actualCavernBytes;
  baseShell.tilesSurface = game?.worlds?.surface && surfaceBudget > 2
    ? serializeCompactModifiedTiles(game.worlds.surface, { maxBytes: surfaceBudget })
    : [];

  return baseShell;
}

function reconcileMultiTileBuildingsLocal(world) {
  if (!world) return;
  const multiAnchors = [];
  WorldMod.forEachLoadedTile(world, (t) => {
    if (!t) return;
    if (WorldMod.hasBuildingPart(t)) {
      const anchor = WorldMod.getTile(world, t.buildingPartOf.ox, t.buildingPartOf.oy, false);
      if (!anchor?.building || anchor.building.id !== t.buildingPartOf.id) {
        t.buildingPartOf = null;
      }
    }
    if (t.building) {
      const bw = Number(t.building.bWidth ?? t.bWidth ?? 1);
      const bh = Number(t.building.bHeight ?? t.bHeight ?? 1);
      if (Number.isInteger(bw) && Number.isInteger(bh) && (bw > 1 || bh > 1)) {
        const w = Math.min(8, bw);
        const h = Math.min(8, bh);
        t.building.bWidth = w;
        t.building.bHeight = h;
        t.bWidth = w;
        t.bHeight = h;
        multiAnchors.push({ tile: t, w, h });
      }
    }
  });
  for (const { tile, w, h } of multiAnchors) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        if (dx === 0 && dy === 0) continue;
        const sub = WorldMod.getTile(world, tile.x + dx, tile.y + dy, true);
        if (!sub) continue;
        sub.building = null;
        sub.buildingPartOf = { ox: tile.x, oy: tile.y, id: tile.building.id };
        WorldMod.markTileDirty(world, sub);
      }
    }
  }
}

function hydrateWorldTilesFromSnapshot(world, tileEntries) {
  if (!world || !Array.isArray(tileEntries) || tileEntries.length === 0) return 0;
  let applied = 0;
  world._suppressMultiBlockAutoRecompute = (world._suppressMultiBlockAutoRecompute || 0) + 1;
  try {
    for (let i = 0; i < tileEntries.length; i++) {
      const entry = tileEntries[i];
      if (!Array.isArray(entry) || entry.length < 3) continue;
      const tx = entry[0];
      const ty = entry[1];
      const patch = entry[2];
      if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty) || !isPlainObject(patch) || hasForbiddenKeyDeep(patch)) {
        continue;
      }
      const tile = WorldMod.getTile(world, tx, ty, true);
      if (!tile) continue;

      const autoCleared = Boolean(patch.building || patch.buildingPartOf || patch.tilled || patch.crop || patch.overhead || patch.overheadMountain);
      if (typeof patch.ground === 'string' && WorldMod.VALID_TERRAINS.has(patch.ground)) {
        tile.ground = patch.ground;
      } else if ((patch.tilled || patch.crop) && !patch.ground && (tile.ground === 'mountain' || tile.ground === 'water')) {
        tile.ground = 'grass';
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'minedRockType')) {
        tile.minedRockType = typeof patch.minedRockType === 'string' ? patch.minedRockType : null;
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'rock')) {
        if (patch.rock === null) {
          WorldMod.clearMountainRock(tile);
        } else if (isPlainObject(patch.rock)) {
          tile.rock = { ...patch.rock };
        }
      } else if (autoCleared && tile.rock) {
        WorldMod.clearMountainRock(tile);
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'resource')) {
        if (patch.resource === null) {
          if (!tile.rock) tile.resource = null;
        } else if (isPlainObject(patch.resource) && !tile.rock) {
          tile.resource = { ...patch.resource };
        }
      } else if (autoCleared && !tile.rock && tile.resource && !tile.resource.vein) {
        tile.resource = null;
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'overhead')) {
        tile.overheadMountain = Boolean(patch.overhead);
      } else if (Object.prototype.hasOwnProperty.call(patch, 'overheadMountain')) {
        tile.overheadMountain = Boolean(patch.overheadMountain);
      }
      for (const bf of ['artificialRock', 'terraformed', 'isBridge', 'isCourtyard', 'isMountainPass', 'spiritInfused', 'draining', 'tilled', 'watered']) {
        if (Object.prototype.hasOwnProperty.call(patch, bf)) {
          tile[bf] = Boolean(patch[bf]);
        }
      }
      if (Number.isFinite(Number(patch.moisture))) {
        tile.moisture = clamp(Number(patch.moisture), 0, 1);
        tile.lastMoisture = tile.moisture;
        if (!Object.prototype.hasOwnProperty.call(patch, 'watered')) {
          tile.watered = tile.moisture >= 0.45;
        }
      }
      if (typeof patch.soilQuality === 'string' && VALID_QUALITIES.has(patch.soilQuality)) {
        tile.soilQuality = patch.soilQuality;
      } else if (tile.tilled && !tile.soilQuality) {
        tile.soilQuality = 'normal';
      }
      if (typeof patch.fertType === 'string' && patch.fertType) {
        tile.fertType = patch.fertType;
        tile.fertilized = true;
      }
      if (isPositiveSafeInt(patch.cycleId)) {
        tile.cycleId = patch.cycleId;
      } else if (isPositiveSafeInt(patch.crop?.cycleId)) {
        tile.cycleId = patch.crop.cycleId;
      } else if (tile.tilled && !isPositiveSafeInt(tile.cycleId)) {
        tile.cycleId = 1;
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'crop')) {
        if (isPlainObject(patch.crop) && typeof patch.crop.id === 'string') {
          const gVal = Number(patch.crop.growth) || 0;
          const mVal = Number(patch.crop.maxGrowth) || 24;
          const defaultStage = gVal >= mVal
            ? 'ripe'
            : (patch.crop.id === 'lingzhi' ? (gVal >= 12 ? 'drying' : 'establishing') : 'growing');
          tile.crop = {
            id: patch.crop.id,
            growth: gVal,
            maxGrowth: mVal,
            stage: typeof patch.crop.stage === 'string' ? patch.crop.stage : defaultStage,
            cycleId: isPositiveSafeInt(patch.crop.cycleId) ? patch.crop.cycleId : (tile.cycleId || 1),
            quality: VALID_QUALITIES.has(patch.crop.quality) ? patch.crop.quality : 'normal',
            dryStress: Number(patch.crop.dryStress) || 0,
            excessWet: Number(patch.crop.excessWet) || 0,
            ...(patch.crop.regrowing ? { regrowing: true } : {}),
            ...(patch.crop.withered ? { withered: true } : {}),
          };
        } else {
          tile.crop = null;
        }
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'building')) {
        if (isPlainObject(patch.building) && typeof patch.building.id === 'string') {
          const b = JSON.parse(JSON.stringify(patch.building));
          if (b.hp !== undefined && b.maxHp === undefined) b.maxHp = b.hp;
          tile.building = b;
          if (Number.isInteger(b.bWidth) && b.bWidth > 1) tile.bWidth = b.bWidth;
          if (Number.isInteger(b.bHeight) && b.bHeight > 1) tile.bHeight = b.bHeight;
        } else {
          tile.building = null;
        }
      }
      if (Number.isInteger(patch.bWidth) && patch.bWidth > 1) tile.bWidth = patch.bWidth;
      if (Number.isInteger(patch.bHeight) && patch.bHeight > 1) tile.bHeight = patch.bHeight;
      if (Object.prototype.hasOwnProperty.call(patch, 'buildingPartOf')) {
        tile.buildingPartOf = isPlainObject(patch.buildingPartOf)
          ? { ox: patch.buildingPartOf.ox, oy: patch.buildingPartOf.oy, id: patch.buildingPartOf.id }
          : null;
      }
      if (isPlainObject(patch.ruin)) tile.ruin = { ...patch.ruin };
      if (typeof patch.engraving === 'string' && patch.engraving) {
        tile.engraving = patch.engraving;
        tile.smoothed = patch.smoothed !== false;
        if (Number.isFinite(Number(patch.beauty))) tile.beauty = Number(patch.beauty);
      }

      WorldMod.normalizeTerrainTile(tile);
      WorldMod.markTileDirty(world, tile);
      applied += 1;
    }

    reconcileMultiTileBuildingsLocal(world);
    WorldMod.rebuildBuildingIndex(world);
    WorldMod.rebuildCropIndex(world);
  } finally {
    world._suppressMultiBlockAutoRecompute = Math.max(0, (world._suppressMultiBlockAutoRecompute || 1) - 1);
  }
  WorldMod.recomputeMultiBlockStructures(world);
  return applied;
}

export function applyGuestFullSnapshot(game, snapshotOrMsg) {
  if (!game || typeof game !== 'object' || !snapshotOrMsg || typeof snapshotOrMsg !== 'object') {
    return { ok: false, reason: 'invalid_snapshot' };
  }
  const snap = (snapshotOrMsg.payload && typeof snapshotOrMsg.payload === 'object')
    ? snapshotOrMsg.payload
    : snapshotOrMsg;
  if (!isPlainObject(snap) || hasForbiddenKeyShallow(snap)) {
    return { ok: false, reason: 'invalid_snapshot' };
  }

  const mp = game.multiplayer;
  if (snap.worldId && mp?.worldId && snap.worldId !== mp.worldId) {
    return { ok: false, reason: 'world_mismatch' };
  }

  // 严禁调用 game._applySaveData！直接水合至客机已隔离世界实例
  const surfaceTiles = (game.worlds?.surface && Array.isArray(snap.tilesSurface))
    ? hydrateWorldTilesFromSnapshot(game.worlds.surface, snap.tilesSurface)
    : 0;
  const cavernTiles = (game.worlds?.cavern && Array.isArray(snap.tilesCavern))
    ? hydrateWorldTilesFromSnapshot(game.worlds.cavern, snap.tilesCavern)
    : 0;

  if (Number.isFinite(Number(snap.day)) && Number(snap.day) >= 1) game.day = Math.floor(Number(snap.day));
  if (Number.isFinite(Number(snap.seasonIdx))) game.seasonIdx = Math.floor(Number(snap.seasonIdx));
  if (Number.isFinite(Number(snap.timeOfDay))) game.timeOfDay = Number(snap.timeOfDay);
  if (Number.isFinite(Number(snap.era))) game.era = Math.floor(Number(snap.era));
  if (typeof snap.sectName === 'string' && snap.sectName) game.sectName = cleanText(snap.sectName, game.sectName, 32);

  if (isPlainObject(snap.coopTreasury)) {
    const ch = CoreRegistry.getSyncChannel('coop_treasury');
    ch?.hydrateGuest?.(game, snap.coopTreasury, { fromSnapshot: true, rev: snap.rev });
  }
  if (isPlainObject(snap.channels)) {
    for (const [chId, chData] of Object.entries(snap.channels)) {
      if (FORBIDDEN_KEYS.has(chId) || chData === null || chData === undefined) continue;
      const ch = CoreRegistry.getSyncChannel(chId);
      if (!ch) continue;
      try {
        ch.hydrateGuest(game, chData, { fromSnapshot: true, rev: snap.rev, channelId: chId });
      } catch (err) {
        console.error(`[NetAuthority] snapshot channel hydrate error "${chId}":`, err);
      }
    }
  }

  const st = ensureNetAuthorityState(game);
  const patchSeq = Math.max(0, Math.floor(Number(snap.patchSeq) || 0));
  st.lastSnapshotPatchSeq = Math.max(st.lastSnapshotPatchSeq, patchSeq);
  if (mp && typeof mp === 'object') {
    mp._appliedPatchSeq = Math.max(Number(mp._appliedPatchSeq) || 0, patchSeq);
  }

  emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_SYNC, {
    kind: 'host_snapshot',
    rev: Number(snap.rev) || 0,
    patchSeq,
  });

  return {
    ok: true,
    rev: Number(snap.rev) || 0,
    patchSeq,
    surfaceTiles,
    cavernTiles,
  };
}

export function broadcastHostSnapshot(game, opts = {}) {
  if (!game?.multiplayer?.connected || !isAuthoritativeHost(game)) return false;
  const snapshot = buildHostFullSnapshot(game, opts);
  return sendCoopAction(game, 'host_snapshot', snapshot);
}

// =========================================================================
// 9. 入站网络消息处理器与房主迁移无缝接管
// =========================================================================
export function handleIncomingRpcReq(game, msg) {
  if (!game || typeof game !== 'object' || !msg || typeof msg !== 'object') {
    return { ok: false, reason: 'invalid_message' };
  }
  if (!isAuthoritativeHost(game)) {
    return { ok: false, reason: 'not_host' };
  }

  const payload = isPlainObject(msg.payload) ? msg.payload : msg;
  const reqId = typeof payload.reqId === 'string' ? payload.reqId.trim().slice(0, 64) : '';
  const cmdId = typeof (payload.cmdId || payload.commandId) === 'string'
    ? String(payload.cmdId || payload.commandId).trim()
    : '';
  const args = isPlainObject(payload.args)
    ? payload.args
    : (isPlainObject(payload.payload) ? payload.payload : {});
  const fromPlayerId = cleanText(msg.playerId || payload.fromPlayerId || '', '', 64);
  const fromNickname = cleanText(payload.fromNickname || msg.nickname || '仙友', '仙友', 24);

  if (!reqId || !cmdId || !fromPlayerId || fromPlayerId === game.multiplayer?.playerId) {
    return { ok: false, reason: 'invalid_rpc_envelope' };
  }
  if (hasForbiddenKeyDeep(args)) {
    sendRpcAck(game, { reqId, cmdId, toPlayerId: fromPlayerId, ok: false, reason: 'forbidden_key' });
    return { ok: false, reason: 'forbidden_key', reqId };
  }

  const st = ensureNetAuthorityState(game);
  // 房主幂等防重放：同一 reqId 绝不二次扣款或二次放行提款
  if (st.processedRpcIds.has(reqId)) {
    return { ok: false, duplicate: true, reason: 'duplicate_req', reqId };
  }

  const def = CoreRegistry.getNetCommand(cmdId);
  if (!def) {
    sendRpcAck(game, { reqId, cmdId, toPlayerId: fromPlayerId, ok: false, reason: 'unknown_command' });
    return { ok: false, reason: 'unknown_command', reqId };
  }
  if (!def.allowGuest) {
    sendRpcAck(game, { reqId, cmdId, toPlayerId: fromPlayerId, ok: false, reason: 'host_only' });
    return { ok: false, reason: 'host_only', reqId };
  }

  const rateKey = `in:${fromPlayerId}:${cmdId}`;
  if (!checkRateBucket(st, rateKey, def.rateLimitMs)) {
    sendRpcAck(game, { reqId, cmdId, toPlayerId: fromPlayerId, ok: false, reason: 'rate_limited' });
    return { ok: false, reason: 'rate_limited', reqId };
  }

  addBoundedSet(st.processedRpcIds, reqId, MAX_PROCESSED_RPC_IDS);

  const ctx = {
    commandId: cmdId,
    actorId: fromPlayerId || 'guest',
    actorName: fromNickname,
    isCoop: true,
    isHost: true,
    isLocalSolo: false,
    isRemoteGuest: Boolean(fromPlayerId && fromPlayerId !== game.multiplayer?.playerId),
    reqId,
  };

  if (def.validate) {
    try {
      const check = def.validate(game, args, ctx);
      if (check === false || (check && typeof check === 'object' && check.ok === false)) {
        const reason = (check && check.reason) || 'validation_failed';
        sendRpcAck(game, { reqId, cmdId, toPlayerId: fromPlayerId, ok: false, reason });
        return { ok: false, reason, reqId };
      }
    } catch (err) {
      console.error(`[NetAuthority] RPC validate error for "${cmdId}":`, err);
      sendRpcAck(game, { reqId, cmdId, toPlayerId: fromPlayerId, ok: false, reason: 'validate_error' });
      return { ok: false, reason: 'validate_error', reqId };
    }
  }

  let rawRes;
  try {
    rawRes = def.executeHost(game, args, ctx);
  } catch (err) {
    console.error(`[NetAuthority] RPC executeHost error for "${cmdId}":`, err);
    sendRpcAck(game, { reqId, cmdId, toPlayerId: fromPlayerId, ok: false, reason: 'execute_error' });
    return { ok: false, reason: 'execute_error', reqId };
  }

  const ok = rawRes !== false && !(rawRes && typeof rawRes === 'object' && rawRes.ok === false);
  const reason = (rawRes && typeof rawRes === 'object' && rawRes.reason) ? String(rawRes.reason) : null;
  const grantItems = (ok && Array.isArray(rawRes?.grantItems)) ? rawRes.grantItems : null;
  const grantedBatches = (ok && Array.isArray(rawRes?.grantedBatches)) ? rawRes.grantedBatches : null;
  const cleanResult = sanitizeAckResult(rawRes);

  sendRpcAck(game, {
    reqId,
    cmdId,
    toPlayerId: fromPlayerId,
    ok,
    reason,
    result: cleanResult,
    grantItems,
    grantedBatches,
  });

  emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_COMMAND, {
    commandId: cmdId,
    domain: def.domain,
    actorId: ctx.actorId,
    mode: 'remote_host',
    ok,
    reason,
    reqId,
    payload: args,
    result: cleanResult,
  });

  if (ok && def.syncChannel) {
    markSyncChannelDirty(game, def.syncChannel);
    flushDirtySyncChannels(game, { force: false });
  }

  return { ok, reason, reqId, result: cleanResult, grantItems, grantedBatches, _mode: 'remote_host' };
}

function sendRpcAck(game, { reqId, cmdId, toPlayerId, ok, reason = null, result = null, grantItems = null, grantedBatches = null }) {
  return sendCoopAction(game, 'coop_rpc_ack', {
    reqId,
    cmdId,
    toPlayerId: toPlayerId || '',
    targetPlayerId: toPlayerId || '',
    ok: Boolean(ok),
    ...(reason ? { reason } : {}),
    ...(result ? { result } : {}),
    ...(grantItems ? { grantItems } : {}),
    ...(grantedBatches ? { grantedBatches } : {}),
  });
}

export function handleIncomingRpcAck(game, msg) {
  if (!game || typeof game !== 'object' || !msg || typeof msg !== 'object') {
    return { ok: false, reason: 'invalid_ack' };
  }
  const mp = game.multiplayer;
  const payload = isPlainObject(msg.payload) ? msg.payload : msg;
  const reqId = typeof payload.reqId === 'string' ? payload.reqId.trim() : '';
  if (!reqId) return { ok: false, reason: 'missing_req_id' };

  const ok = payload.ok === true;
  // 防伪造回执：仅接受房主发出的 ack；服务器仅允许发出 ok:false（如 host_unavailable）
  if (msg.playerId && mp?.hostId) {
    const isFromHost = msg.playerId === mp.hostId;
    const isServerReject = msg.playerId === 'server' && !ok;
    if (!isFromHost && !isServerReject) {
      return { ok: false, reason: 'untrusted_ack_sender' };
    }
  }
  const targetId = payload.toPlayerId || payload.targetPlayerId || '';
  if (targetId && mp?.playerId && targetId !== mp.playerId) {
    return { ok: false, reason: 'not_target_peer' };
  }

  const st = ensureNetAuthorityState(game);
  const pending = st.pendingRpcs.get(reqId);
  if (pending && payload.cmdId && pending.cmdId !== payload.cmdId) {
    return { ok: false, reason: 'wrong_command', reqId };
  }
  if (!pending) {
    return { ok: false, reason: 'unknown_or_duplicate_ack', reqId };
  }
  // 立即移除挂起项，彻底杜绝重复 ack 二次发奖
  st.pendingRpcs.delete(reqId);

  const mergedResult = {
    ...(isPlainObject(payload.result) ? payload.result : {}),
    ok,
    ...(payload.reason ? { reason: payload.reason } : {}),
    reqId,
    _mode: 'guest_ack',
  };

  if (ok) {
    commitGuestEscrow(game, reqId);
    const grants = Array.isArray(payload.grantedBatches) && payload.grantedBatches.length > 0
      ? payload.grantedBatches
      : (Array.isArray(payload.grantItems) ? payload.grantItems : null);
    if (grants && grants.length > 0) {
      creditLocalInventory(game, grants);
      for (const grant of grants) {
        SandboxFusion.blendFreshnessOnGain(game, grant.itemId, grant.quantity ?? grant.qty);
      }
    }
    if (typeof pending.def?.applyAck === 'function') {
      try {
        pending.def.applyAck(game, mergedResult, pending.payload, {
          commandId: pending.cmdId,
          actorId: String(mp?.playerId || 'guest'),
          actorName: String(mp?.nickname || game?.player?.name || '仙友'),
          isCoop: true,
          isHost: false,
          isRemoteGuest: false,
          reqId,
        });
      } catch (err) {
        console.error(`[NetAuthority] applyAck error for "${pending.cmdId}":`, err);
      }
    }
  } else {
    refundGuestEscrow(game, reqId);
  }

  emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_COMMAND, {
    commandId: pending.cmdId,
    domain: pending.def?.domain || 'general',
    actorId: String(mp?.playerId || 'guest'),
    mode: 'guest_ack',
    ok,
    reason: mergedResult.reason || null,
    reqId,
    payload: pending.payload,
    result: mergedResult,
  });

  try { pending.onAck?.(mergedResult); } catch (_) {}
  try { pending.resolve?.(mergedResult); } catch (_) {}
  return mergedResult;
}

export function handleIncomingStateSync(game, msg) {
  if (!game || typeof game !== 'object' || !msg || typeof msg !== 'object') {
    return { ok: false, applied: [] };
  }
  const mp = game.multiplayer;
  if (mp?.connected && isAuthoritativeHost(game)) {
    return { ok: false, reason: 'host_ignores_state_sync', applied: [] };
  }
  if (msg.playerId && mp?.hostId && msg.playerId !== mp.hostId) {
    return { ok: false, reason: 'untrusted_sync_sender', applied: [] };
  }
  const payload = isPlainObject(msg.payload) ? msg.payload : msg;
  if (hasForbiddenKeyShallow(payload)) return { ok: false, applied: [] };

  const channelsMap = {};
  if (isPlainObject(payload.channels)) {
    Object.assign(channelsMap, payload.channels);
  }
  if (typeof payload.channelId === 'string' && payload.data !== undefined) {
    channelsMap[payload.channelId] = payload.data;
  }
  if (isPlainObject(payload.coopTreasury) && !channelsMap.coop_treasury) {
    channelsMap.coop_treasury = payload.coopTreasury;
  }

  const applied = [];
  const st = ensureNetAuthorityState(game);
  const meta = { rev: Number(payload.rev) || 0, ts: Number(payload.ts) || Date.now(), fromSnapshot: false };
  for (const [chId, chData] of Object.entries(channelsMap)) {
    if (FORBIDDEN_KEYS.has(chId) || chData === null || chData === undefined) continue;
    const ch = CoreRegistry.getSyncChannel(chId);
    if (!ch) continue;
    try {
      if (meta.rev > 0 && meta.rev <= (st.receivedRevs.get(chId) || 0)) continue;
      ch.hydrateGuest(game, chData, { ...meta, channelId: chId });
      if (meta.rev > 0) st.receivedRevs.set(chId, meta.rev);
      applied.push(chId);
    } catch (err) {
      console.error(`[NetAuthority] hydrateGuest error for channel "${chId}":`, err);
    }
  }

  if (applied.length > 0) {
    emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_SYNC, {
      kind: 'state_sync',
      channelIds: applied,
      rev: meta.rev,
    });
  }
  return { ok: true, applied };
}

export function handleIncomingEnemySync(game, msg) {
  return applyGuestEnemySync(game, msg);
}

export function handleIncomingHostSnapshot(game, msg) {
  if (!game || typeof game !== 'object' || !msg || typeof msg !== 'object') {
    return { ok: false, reason: 'invalid_snapshot' };
  }
  const mp = game.multiplayer;
  if (mp?.connected && isAuthoritativeHost(game)) {
    return { ok: false, reason: 'host_ignores_snapshot' };
  }
  if (msg.playerId && mp?.hostId && msg.playerId !== mp.hostId) {
    return { ok: false, reason: 'untrusted_snapshot_sender' };
  }
  const st = ensureNetAuthorityState(game);
  const rev = Number((msg.payload || msg).rev);
  if (rev > 0 && rev <= (st.lastHostSnapshotRev || 0)) return { ok: false, reason: 'stale_snapshot' };
  const result = applyGuestFullSnapshot(game, msg);
  if (result.ok && rev > 0) st.lastHostSnapshotRev = rev;
  return result;
}

export function handleCoopDropSpawn(game, msg) {
  if (!game || typeof game !== 'object' || !msg || typeof msg !== 'object') {
    return { ok: false };
  }
  const payload = isPlainObject(msg.payload) ? msg.payload : msg;
  const dropId = typeof payload.dropId === 'string' ? payload.dropId.trim().slice(0, 64) : '';
  const itemId = payload.itemId;
  const qty = Math.floor(Number(payload.qty));
  if (!dropId || !isSafeItemId(itemId) || !isPositiveSafeInt(qty)) {
    return { ok: false, reason: 'invalid_drop' };
  }
  const st = ensureNetAuthorityState(game);
  if (st.claimedDropIds.has(dropId)) {
    return { ok: false, reason: 'already_claimed' };
  }
  const drop = {
    dropId,
    itemId,
    qty,
    meta: isPlainObject(payload.meta) ? { ...payload.meta } : null,
    x: Math.round(Number(payload.x) || 0),
    y: Math.round(Number(payload.y) || 0),
    layer: sanitizeLayer(payload.layer || 'surface'),
    fromPlayerId: cleanText(payload.fromPlayerId || msg.playerId || '', '', 64),
    fromName: cleanText(payload.fromName || msg.nickname || '仙友', '仙友', 24),
    ts: Number(payload.ts) || Date.now(),
  };
  if (drop.meta?.combat) {
    if (!Object.hasOwn(ITEMS,itemId) || ITEMS[itemId].cat==='currency') return {ok:false,reason:'invalid_item'};
    drop.meta.delay=clamp(Math.round(Number(drop.meta.delay)||940),500,1800);
    drop.ts=st.activeDrops.get(dropId)?.ts ?? Date.now();
  }
  registerActiveDrop(st, drop);
  emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_SYNC, {
    kind: 'drop_spawn',
    dropId,
  });
  return { ok: true, drop };
}

export function handleCoopDropClaimAck(game, payloadOrMsg) {
  if (!game || typeof game !== 'object' || !payloadOrMsg || typeof payloadOrMsg !== 'object') {
    return { ok: false, accepted: false, granted: false };
  }
  const payload = isPlainObject(payloadOrMsg.payload) ? payloadOrMsg.payload : payloadOrMsg;
  const dropId = typeof payload.dropId === 'string' ? payload.dropId.trim().slice(0, 64) : '';
  if (!dropId) return { ok: false, accepted: false, granted: false };

  const st = ensureNetAuthorityState(game);
  const cachedDrop = st.activeDrops.get(dropId) || null;
  const accepted = payload.accepted === true;
  if (!accepted) {
    if (payload.reason === 'already_claimed' || payload.reason === 'not_found') {
      st.activeDrops.delete(dropId);
    }
    return { ok: true, accepted: false, granted: false, dropId, reason: payload.reason || 'rejected' };
  }

  // 所有端统一移除世界地面掉落，确保视觉与状态同步清理
  st.activeDrops.delete(dropId);

  const winnerPlayerId = String(payload.winnerPlayerId || payload.claimerId || '');
  const localPlayerId = String(game.multiplayer?.playerId || '');
  let granted = false;

  if (winnerPlayerId && localPlayerId && winnerPlayerId === localPlayerId && !st.claimedDropIds.has(dropId)) {
    addBoundedSet(st.claimedDropIds, dropId, MAX_CLAIMED_DROP_IDS);
    const drop = isPlainObject(payload.drop) ? payload.drop : cachedDrop;
    if (drop && isSafeItemId(drop.itemId) && isPositiveSafeInt(Math.floor(Number(drop.qty)))) {
      if (drop.meta?.combat && Object.hasOwn(ITEMS,drop.itemId) && ITEMS[drop.itemId].cat!=='currency') creditCombatDrop(game,drop);
      else creditLocalInventory(game, [{
        itemId: drop.itemId,
        qty: Math.floor(Number(drop.qty)),
        quantity: Math.floor(Number(drop.qty)),
        quality: drop.meta?.quality || 'normal',
        source: drop.meta?.source || 'legacy',
      }]);
      granted = true;
    }
  } else {
    addBoundedSet(st.claimedDropIds, dropId, MAX_CLAIMED_DROP_IDS);
  }

  emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_SYNC, {
    kind: 'drop_claim_ack',
    dropId,
    accepted: true,
  });
  return { ok: true, accepted: true, granted, dropId, winnerPlayerId };
}

export function cancelGuestRequests(game, targetHostId = '', reason = 'room_left') {
  const st = ensureNetAuthorityState(game);
  let refundedCount = 0;
  for (const [reqId, pending] of Array.from(st.pendingRpcs.entries())) {
    if (!targetHostId || !pending.targetHostId || pending.targetHostId === targetHostId) {
      st.pendingRpcs.delete(reqId);
      if (refundGuestEscrow(game, reqId)) refundedCount += 1;
      const failRes = { ok: false, reason, reqId };
      try { pending.onAck?.(failRes); } catch (_) {}
      try { pending.resolve?.(failRes); } catch (_) {}
    }
  }
  refundedCount += refundAllGuestEscrowsForHost(game, targetHostId);
  return refundedCount;
}

export function onHostMigrated(game, info = {}) {
  if (!game || typeof game !== 'object') {
    return { ok: false, refundedCount: 0, wasHost: false, isNowHost: false };
  }
  const wasHost = Boolean(info?.wasHost);
  const isNowHost = Boolean(info?.isNowHost);
  const prevHostId = String(info?.prevHostId || '');
  const st = ensureNetAuthorityState(game);

  // 1) 退还并清理指向旧房主的全部待回执托管物品与挂起 RPC
  st.receivedRevs.clear();
  st.lastHostSnapshotRev = 0;
  const refundedCount = cancelGuestRequests(game, prevHostId, 'host_migrated');

  // 2) 通知全部同步通道处理房主变更
  for (const ch of CoreRegistry.listSyncChannels()) {
    if (typeof ch.onHostMigrate === 'function') {
      try {
        ch.onHostMigrate(game, isNowHost, { wasHost, prevHostId });
      } catch (err) {
        console.error(`[NetAuthority] channel onHostMigrate error "${ch.id}":`, err);
      }
    }
  }

  // 3) 若本机晋升为新房主：安全推进实体序号、重建围栏/建筑结构并立即广播权威状态
  if (!wasHost && isNowHost) {
    game.isHost = true;
    game._suppressGuestIndependentSpawns = false;
    try { EntitiesMod.syncUidCounter(game); } catch (_) {}
    try { Ranching.computePenEnclosures(game); } catch (_) {}
    if (game.worlds?.surface) {
      try { WorldMod.recomputeMultiBlockStructures(game.worlds.surface); } catch (_) {}
    }
    st.channelHashes.clear();
    for (const ch of CoreRegistry.listSyncChannels()) {
      st.dirtyChannels.add(ch.id);
    }
    if (game.multiplayer?.connected) {
      broadcastHostSnapshot(game);
      flushDirtySyncChannels(game, { force: true });
      broadcastEnemySync(game);
    }
  }

  emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_SYNC, {
    kind: 'host_migrated',
    wasHost,
    isNowHost,
    prevHostId,
  });

  return { ok: true, refundedCount, wasHost, isNowHost, prevHostId };
}

// =========================================================================
// 10. 主循环权威驱动 (tickNetAuthority)
// =========================================================================
export function tickNetAuthority(game, dt = 0.016) {
  if (!game || typeof game !== 'object') return;
  const mp = game.multiplayer;
  if (!mp || !mp.connected) return;

  const st = ensureNetAuthorityState(game);
  const step = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;

  if (isAuthoritativeHost(game)) {
    tickEnemySync(game, step);
    tickSyncChannels(game, step);
    st.snapshotAcc += step;
    if (st.snapshotAcc >= SNAPSHOT_HEARTBEAT_SEC) {
      st.snapshotAcc = 0;
      broadcastHostSnapshot(game);
    }
    return;
  }

  // 客机：60FPS 敌怪平滑插值 + 8s 挂起 RPC 超时自动退款
  tickGuestEnemyInterpolation(game, step);
  if (st.pendingRpcs.size > 0) {
    const now = Date.now();
    for (const [reqId, pending] of Array.from(st.pendingRpcs.entries())) {
      if (now - pending.sentAt >= RPC_TIMEOUT_MS) {
        st.pendingRpcs.delete(reqId);
        refundGuestEscrow(game, reqId);
        const timeoutRes = { ok: false, reason: 'rpc_timeout', reqId, _mode: 'guest_ack' };
        emitGameEvent(game, STANDARD_GAME_EVENTS.AUTHORITY_COMMAND, {
          commandId: pending.cmdId,
          domain: pending.def?.domain || 'general',
          actorId: String(mp.playerId || 'guest'),
          mode: 'guest_ack',
          ok: false,
          reason: 'rpc_timeout',
          reqId,
          payload: pending.payload,
          result: timeoutRes,
        });
        try { pending.onAck?.(timeoutRes); } catch (_) {}
        try { pending.resolve?.(timeoutRes); } catch (_) {}
      }
    }
  }
}

// 便捷重导出别名
export const dispatchCommand = CoreRegistry.dispatchNetCommand;
export const registerNetCommand = CoreRegistry.registerNetCommand;
export const registerSyncChannel = CoreRegistry.registerSyncChannel;

export const BUILTIN_NET_COMMANDS = Object.freeze([
  'farming:set_sluice',
  'farming:fertilize',
  'farming:tend',
  'farming:sow',
  'farming:harvest',
  'ranching:toggle_species',
  'ranching:set_slaughter_limit',
  'ranching:mark_hunt',
  'ranching:butcher',
  'ranching:feed',
  'ranching:tranq',
  'ranching:damage_beast',
  'ranching:slaughter',
  'artisan:load',
  'artisan:collect',
  'artisan:crack_geode',
  'artisan:consume_dish',
  'fusion:add_bill',
  'fusion:update_bill',
  'fusion:remove_bill',
  'fusion:set_stockpile_priority',
  'fusion:craft',
  'fusion:brew_alchemy',
  'fusion:submit_offering',
  'fusion:compost',
  'fusion:upgrade_tool',
  'fusion:engrave_rune',
  'fusion:fuse_relic',
  'economy:accept_contract',
  'economy:settle_contract',
  'economy:shipping_add',
  'economy:shipping_remove',
  'fortress:travel',
  'fortress:harvest_depth',
  'fortress:pull_lever',
  'fortress:link_lever',
  'fortress:craft_magma',
  'fortress:engrave_tile',
  'fortress:comfort_disciple',
  'factory:move_drill',
  'treasury:deposit',
  'treasury:withdraw',
  'coop:drop_gift',
]);

export const BUILTIN_SYNC_CHANNELS = Object.freeze([
  'coop_treasury',
  'pastoral_artisan',
  'sandbox_fusion',
  'fortress_state',
]);

// 模块加载时自动绑定运输适配器并注册全部内置命令与同步通道
bindTransportAdapter();
ensureBuiltinsRegistered();
