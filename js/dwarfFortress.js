import { dispatchNetCommand } from './coreRegistry.js';
import { exchangeTreasuryStock } from './coopProduction.js';
// 地心要塞。运行时地图、寻路索引和门人引用都不进存档。
// 接入点：读档重建世界和账本后 hydrateFortressState，写档时 prepareFortressSave。
// 所有计时均为模拟秒，建筑参数使用格坐标，单位位置使用世界像素。
import { TILE_SIZE, ITEMS, BUILDINGS, ENEMY_TYPES, BEAST_SPECIES, RECIPES } from './config.js';
import * as Catalog from './fortressCatalog.js';
import * as World from './world.js';
import * as Economy from './farmEconomy.js';
import { createEnemy, createBeast, stepToDuty } from './entities.js';
import { isPermanentDisciple, recordDiscipleInteraction } from './kinship.js';

export const DEPTH_META = Object.freeze({
  0: Object.freeze({ z: 0, id: 'surface', name: '地表青云谷', desc: '阳光牧场与宗门山谷' }),
  '-1': Object.freeze({ z: -1, id: 'cavern_z1', name: 'Z-1 · 青石岩穴', desc: '铁铜煤炭与地脉晶簇，最宜开凿地下大厅' }),
  '-2': Object.freeze({ z: -2, id: 'cavern_z2', name: 'Z-2 · 幽暗菌林', desc: '荧光巨菌木、幽光肥菇与潜伏岩蛛' }),
  '-3': Object.freeze({ z: -3, id: 'cavern_z3', name: 'Z-3 · 熔岩锻炉海', desc: '炽热地心岩浆海与传说天外精金矿脉，免燃料双倍熔炼' }),
});

export const NOBLE_ROLE_DEFS = Catalog.NOBLE_ROLES;

const LAYERS = ['surface', 'cavern', 'cavern_z2', 'cavern_z3'];
const WIDTH = 48, HEIGHT = 36, CX = 24, CY = 18;
const DRINKS = ['fortress_ale', 'spirit_wine', 'artisan_green_tea'];
const MOOD_KINDS = ['fey', 'possessed', 'secretive'];
const BONUS_TYPES = ['atk', 'def', 'craft', 'mood', 'cult'];
const GATES = new Set(['auto_door', 'gate', 'wood_gate', 'iron_gate', 'jade_gate', 'spirit_gate',
  'wood_door', 'iron_door', 'fortress_gate', 'pass_gatehouse']);
const isHost = g => !!g && g.isHost !== false && !g._isCoopIsolatedWorld && !g._inCoopIsolatedWorld &&
  (!g.multiplayer?.connected || g.multiplayer.isHost === true);
const fail = reason => ({ ok: false, reason });
const dict = v => !!v && typeof v === 'object' && !Array.isArray(v);
const list = v => Array.isArray(v) ? v : [];
const validId = v => (typeof v === 'string' && v.length > 0 && v.length <= 100 &&
  !['__proto__', 'constructor', 'prototype'].includes(v)) || Number.isSafeInteger(v);
const validZ = z => Number.isInteger(z) && z >= -3 && z <= 0;
const tick = (game, dt) => isHost(game) && Number.isFinite(dt) && dt > 0;
const count = n => Number.isSafeInteger(n) && n > 0 ? n : 0;
const num = (n, fallback = 0) => Number.isFinite(n) ? n : fallback;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const dayOf = game => count(game.day) || 1;
const center = i => (i + 0.5) * TILE_SIZE;
const cell = (u, axis) => Number.isFinite(u[axis]) ? Math.floor(u[axis] / TILE_SIZE) : u['t' + axis];
const alive = u => u && !u.dead && (u.hp == null || u.hp > 0);
const adult = d => isPermanentDisciple(d) && alive(d) && validId(d.id) && !d.isChild && !d.child &&
  !['child', 'juvenile', 'infant', 'baby'].includes(d.ageStage) && !(Number.isFinite(d.age) && d.age < 18);
const available = d => adult(d) && !d.away && !d.onExpedition && !d.downed;
const ready = b => !!b && !b.blueprint && !b.hostile && b.completed !== false && (b.hp == null || b.hp > 0);
const member = (game, ref) => list(game.disciples).find(d => d && d.id === (dict(ref) ? ref.id : ref));
const layerOf = (game, world) => LAYERS.find(k => game.worlds?.[k] === world) ||
  world?.layerType || game.activeLayer || 'surface';
const current = game => game.worlds?.[game.activeLayer || 'surface'] || game.getCurrentWorld?.();
const layerZ = layer => layer === 'surface' ? 0 : -LAYERS.indexOf(layer);
const worldSeed = game => game.worlds?.surface?.seed ?? game.seed ?? game.worlds?.cavern?.seed ?? 2026;
const copy = obj => JSON.parse(JSON.stringify(obj));
const cleanText = (s, limit = 80) => String(s ?? '').replace(/[<>\u0000-\u001f]/g, '').slice(0, limit);

function tileAt(world, x, y) {
  if (!world || !Number.isSafeInteger(x) || !Number.isSafeInteger(y)) return null;
  if (!world.isInfinite && !world.tiles) return null;
  return World.getTile(world, x, y, false);
}

function buildings(world, fn) {
  if (!world) return;
  // Native infinite maps are streamed. Never traverse their tile proxy or generate a chunk here.
  if (world.isInfinite || bases.has(world)) {
    World.forEachBuildingTile(world, t => { if (ready(t.building)) fn(t); });
  } else {
    for (const row of list(world.tiles)) for (const t of row) if (ready(t?.building)) fn(t);
  }
}

function describe(game, text, kind = 'event', z = layerZ(game.activeLayer)) {
  const s = ensureFortressState(game);
  const entry = { day: dayOf(game), zLevel: validZ(z) ? z : 0, kind, text: cleanText(text, 180) };
  s.chronicle.push(entry);
  // Keep every artifact dedication. Only ordinary news rolls out of the journal.
  if (s.chronicle.length > 96 + s.artifacts.length) {
    const i = s.chronicle.findIndex(e => e.kind !== 'artifact');
    if (i >= 0) s.chronicle.splice(i, 1);
  }
  game.addLog?.(entry.text, 'gold');
  return entry;
}

function cheer(d, amount) {
  d.mood = clamp(num(d.mood, 75) + amount, 0, 100);
}

function cheerSect(game, amount) {
  for (const d of list(game.disciples)) if (isPermanentDisciple(d) && alive(d)) cheer(d, amount);
}

// Exchange against a private working copy of the same ledger. Commit before any HUD callbacks.
// Non-recipe grants (loot, cages, shards) cannot qualify for crop or artisan contracts.
function transact(game, inputs, outputs = {}, crafted = false) {
  if (!isHost(game)) return fail('host_only');
  const inv = game.inv ?? {};
  for (const [id, n] of Object.entries(inputs)) {
    if (!count(n) || !Object.hasOwn(ITEMS, id) || !count(inv[id]) || inv[id] < n) return fail('insufficient_stock');
  }
  for (const [id, n] of Object.entries(outputs)) {
    if (!count(n) || !Object.hasOwn(ITEMS, id) || !count((inv[id] ?? 0) + n)) return fail('invalid_output');
  }
  const state = Economy.ensureEconomyState(game);
  const tx = { inv: { ...inv }, day: dayOf(game), farmEconomy: { ...state, ledger: state.ledger.map(b => ({ ...b })) } };
  if (crafted) {
    const result = Economy.exchangeStock(tx, inputs, outputs);
    if (!result.ok) return result;
  } else {
    for (const [itemId, n] of Object.entries(inputs)) {
      const result = Economy.consumeLedgerStock(tx, itemId, n);
      if (!result.ok) return result;
    }
    for (const [itemId, quantity] of Object.entries(outputs)) {
      if (itemId === 'credits') tx.inv.credits = (tx.inv.credits ?? 0) + quantity;
      else {
        const result = Economy.recordProduction(tx, { itemId, quantity, source: 'legacy' });
        if (!result.ok) return result;
      }
    }
  }
  game.inv ??= inv;
  for (const id of [...Object.keys(inputs), ...Object.keys(outputs)]) inv[id] = tx.inv[id];
  state.ledger = tx.farmEconomy.ledger;
  state.nextBatch = tx.farmEconomy.nextBatch;
  return { ok: true };
}

function randomStream(seed, z) {
  let n = 2166136261;
  for (const ch of String(seed) + '/' + z) n = Math.imul(n ^ ch.charCodeAt(0), 16777619);
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

function ore(type, reserves) {
  const hp = type === 'adamantine_vein' ? 145 : 90;
  return { type, hp, maxHp: hp, vein: true, reserves,
    itemId: type === 'adamantine_vein' ? 'adamantine_ore' : type };
}

const bases = new WeakMap();
const tileFields = ['ground', 'resource', 'rock', 'building', 'buildingPartOf', 'bWidth', 'bHeight',
  'crop', 'tilled', 'watered', 'ruin', 'beltItem', 'moisture', 'isBridge', 'overheadMountain',
  'artificialRock', 'minedRockType', 'engraving', 'smoothed', 'beauty'];

export function generateDepthWorld(seed, zLevel) {
  if (zLevel !== -2 && zLevel !== -3) throw new RangeError('深层地宫仅支持 Z-2 与 Z-3');
  const rng = randomStream(seed, zLevel);
  const fungal = zLevel === -2;
  const floor = fungal ? 'fungus_floor' : 'basalt';
  const layerType = LAYERS[-zLevel];
  const world = { seed, zLevel, layerType, isCavern: true, isInfinite: false, width: WIDTH, height: HEIGHT,
    spawnX: CX, spawnY: CY, tiles: [], enemies: [] };
  const phase = rng() * Math.PI * 2;
  const pools = Array.from({ length: fungal ? 8 : 6 }, (_, i) => ({
    x: 5 + (i % 4) * 11 + rng() * 4, y: (i < 4 ? 5 : 25) + rng() * 5,
    rx: 2 + rng() * 3, ry: 1.6 + rng() * 2.8,
  }));
  const spots = [];
  for (let y = 0; y < HEIGHT; y++) {
    const row = [];
    const river = 12 + 3 * Math.sin(y * 0.29 + phase) + 1.2 * Math.cos(y * 0.67);
    for (let x = 0; x < WIDTH; x++) {
      const t = { x, y, biome: 'cavern', ground: floor, variant: Math.floor(rng() * 4),
        resource: null, building: null, crop: null, ruin: null, beltItem: null, tilled: false, watered: false };
      row.push(t);
      const distance = Math.max(Math.abs(x - CX), Math.abs(y - CY));
      if (distance <= 2) continue;
      const edge = !x || !y || x === WIDTH - 1 || y === HEIGHT - 1;
      const path = y === CY || x === CX;
      const wet = pools.some(p => ((x - p.x) / p.rx) ** 2 + ((y - p.y) / p.ry) ** 2 < 1);
      const channel = !fungal && (Math.abs(x - river) < 1.7 || Math.abs(x - (WIDTH - river)) < 1.2);
      const ridge = Math.sin(x * 0.51 + phase) + Math.cos(y * 0.65 + phase) + Math.sin((x + y) * 0.31);
      const r = rng();
      if (edge) t.ground = 'ruin_wall';
      else if (!path && (wet || channel)) t.ground = fungal ? 'water' : 'lava';
      else if (!path && ridge > 1.72) t.resource = { type: 'stone', hp: 70, maxHp: 70 };
      else if (!path && fungal && r < 0.19) {
        t.resource = { type: 'fungus_tree', hp: 55, maxHp: 55, glowing: true,
          drops: { cavern_fungus_wood: 3, plump_shroom: 2 } };
      } else if (!path && !fungal && r < 0.095) t.resource = ore('adamantine_vein', 6 + Math.floor(rng() * 9));
      else if (!path && r < (fungal ? 0.33 : 0.18)) {
        t.resource = ore(['iron_ore', 'copper_ore', 'coal', 'spirit_ore'][Math.floor(rng() * 4)], 90 + Math.floor(rng() * 151));
      } else if (distance > 7 && !path) spots.push(t);
    }
    world.tiles.push(row);
  }
  world.tiles[CY][CX].stairLanding = true;
  // Select without replacement and give each spawn a stable identity independent of the global entity counter.
  function spawn(typeId, t) {
    const netId = layerType + '_' + t.x + '_' + t.y;
    const e = createEnemy(typeId, center(t.x), center(t.y), 1, { netId });
    e.homeX = e.x;
    e.homeY = e.y;
    world.enemies.push(e);
  }
  const takeSpot = () => spots.splice(Math.floor(rng() * spots.length), 1)[0];
  for (let i = 0; i < (fungal ? 12 : 9); i++) spawn(fungal ? 'cavern_spider' : 'magma_crab', takeSpot());
  if (!fungal || rng() < 0.2) {
    const lair = takeSpot();
    world.lair = { tx: lair.x, ty: lair.y, typeId: 'forgotten_beast' };
    lair.lair = 'forgotten_beast';
    spawn('forgotten_beast', lair);
  }
  bases.set(world, world.tiles.map(row => row.map(t => [t.ground, t.resource && JSON.stringify(t.resource)])));
  return world;
}

// Handle these two resource types on the final axe/pick hit before the generic gathering fallback.
export function harvestDepthResource(game, world, tx, ty) {
  if (!isHost(game)) return fail('host_only');
  const t = tileAt(world, tx, ty), r = t?.resource;
  const tree = r?.type === 'fungus_tree';
  if (!tree && !(r?.type === 'adamantine_vein' && count(r.reserves))) return fail('no_resource');
  const drops = tree ? { cavern_fungus_wood: 3, plump_shroom: 2 } : { adamantine_ore: Math.min(2, r.reserves) };
  const result = transact(game, {}, drops);
  if (!result.ok) return result;
  if (tree || (r.reserves -= drops.adamantine_ore) === 0) t.resource = null;
  else r.hp = r.maxHp;
  World.markTileDirty(world, t);
  game.syncBackpack?.();
  return { ok: true, drops };
}

// ---- Schema v5 ----

const live = new WeakMap();
const enemyNumbers = ['x', 'y', 'hp', 'maxHp', 'dmg', 'speed', 'homeX', 'homeY', 'phase', 'atkCd',
  'specialCd', 'staggerTimer', 'phaseInvulnTimer', 'burnTimer', 'burnDmg', 'slowTimer', 'bleedTimer', 'bleedTicks'];

function packDepth(world, enemies) {
  const original = bases.get(world);
  const modifiedTiles = [];
  for (const row of world.tiles) for (const t of row) {
    const [ground, resource] = original[t.y][t.x];
    const patch = {};
    if (t.ground !== ground) patch.ground = t.ground;
    if ((t.resource ? JSON.stringify(t.resource) : null) !== resource) patch.resource = t.resource ?? null;
    for (let i = 2; i < tileFields.length; i++) {
      const key = tileFields[i];
      if (t[key] != null && t[key] !== false) patch[key] = t[key];
    }
    if (Object.keys(patch).length) modifiedTiles.push([t.x, t.y, patch]);
  }
  const living = list(enemies).filter(e => e && e.hp > 0 && !e._deathSettled).map(e => {
    const data = { id: e.id, typeId: e.typeId };
    for (const k of enemyNumbers) if (Number.isFinite(e[k])) data[k] = e[k];
    if (e.aggro) data.aggro = true;
    if (e.enraged) data.enraged = true;
    return data;
  });
  return { seed: world.seed, modifiedTiles, enemies: living };
}

function restoreDepth(game, z, saved) {
  const key = LAYERS[-z];
  const world = generateDepthWorld(saved?.seed ?? worldSeed(game), z);
  for (const entry of list(saved?.modifiedTiles)) {
    if (!Array.isArray(entry)) continue;
    const [x, y, patch] = entry;
    const t = tileAt(world, x, y);
    if (!t || !dict(patch)) continue;
    for (const k of tileFields) if (Object.hasOwn(patch, k)) t[k] = patch[k];
  }
  if (Array.isArray(saved?.enemies)) {
    world.enemies = [];
    for (const data of saved.enemies) {
      if (!data || !validId(data.id) || !Object.hasOwn(ENEMY_TYPES, data.typeId) ||
          !(data.hp > 0) || !Number.isFinite(data.x) || !Number.isFinite(data.y)) continue;
      const e = createEnemy(data.typeId, data.x, data.y, 1, { netId: String(data.id) });
      for (const k of enemyNumbers) if (Number.isFinite(data[k])) e[k] = data[k];
      e.aggro = !!data.aggro;
      e.enraged = !!data.enraged;
      world.enemies.push(e);
    }
  }
  World.rebuildBuildingIndex(world);
  world._multiBlockDirty = true;
  (game.worlds ??= {})[key] = world;
  (game.enemies ??= {})[key] = world.enemies;
  return world;
}

// Reuse the save format for edits to seeded caves. Enemies use the separate combat channel.
export function sharedDepthEdits(game) {
  const out = {};
  for (const key of LAYERS.slice(2)) {
    const w = game.worlds?.[key];
    if (!bases.has(w)) continue;
    const { seed, modifiedTiles } = packDepth(w, []);
    out[key] = { seed, modifiedTiles };
  }
  return out;
}

const appliedDepthEdits = new WeakMap();
export function syncDepthEdits(game, depths) {
  if (!game.worlds || !depths || isHost(game)) return;
  for (const z of [-2, -3]) {
    const key = LAYERS[-z], data = depths[key];
    if (!Array.isArray(data?.modifiedTiles) || data.modifiedTiles.length > WIDTH * HEIGHT) continue;
    let w = game.worlds[key];
    if (!bases.has(w) || w.seed !== data.seed) w = restoreDepth(game, z, { seed: data.seed, enemies: [] });
    const original = bases.get(w);
    const next = new Map();
    for (const entry of data.modifiedTiles) {
      if (!Array.isArray(entry)) continue;
      const [x, y, patch] = entry;
      const t = tileAt(w, x, y);
      if (t && dict(patch)) next.set(t, patch);
    }
    // A removed building or depleted vein must not survive the next snapshot.
    for (const [t, old] of appliedDepthEdits.get(w) || []) {
      const patch = next.get(t);
      for (const field of tileFields) {
        if (!Object.hasOwn(old, field) || (patch && Object.hasOwn(patch, field))) continue;
        if (field === 'ground') t.ground = original[t.y][t.x][0];
        else if (field === 'resource') t.resource = JSON.parse(original[t.y][t.x][1]);
        else t[field] = null;
        World.markTileDirty(w, t);
      }
    }
    for (const [t, patch] of next) {
      for (const field of tileFields) if (Object.hasOwn(patch, field)) t[field] = copy(patch[field]);
      World.markTileDirty(w, t);
    }
    appliedDepthEdits.set(w, next);
    World.rebuildBuildingIndex(w);
    w._multiBlockDirty = true;
  }
  if (game.stats?.fortressState) bindState(game, game.stats.fortressState);
}

export function discardFormerHostJobs(game) {
  for (const key of LAYERS) buildings(game.worlds?.[key], t => {
    const b = t.building;
    if (!['magma_smelter', 'magma_forge'].includes(b.id) || !Array.isArray(b.queue)) return;
    if (!b.queue[0]?.shared) b.progress = 0;
    b.queue = b.queue.filter(j => j?.shared);
  });
}

function snapshot(game, s) {
  const z = layerZ(game.activeLayer);
  const data = { ...s, activeDepth: validZ(z) ? z : s.activeDepth, depths: {} };
  // The base game's enemy projection does not include blade wounds.
  const wounds = [];
  for (const layer of ['surface', 'cavern']) for (const e of list(game.enemies?.[layer])) {
    if (e?.hp > 0 && e.bleedTimer > 0 && validId(e.id)) wounds.push([layer, e.id, e.bleedTimer, e.bleedTicks]);
  }
  if (wounds.length) data.wounds = wounds;
  for (const key of LAYERS.slice(2)) {
    const w = game.worlds?.[key];
    if (bases.has(w)) data.depths[key] = packDepth(w, game.enemies?.[key] ?? w.enemies);
    else if (s.depths[key]) data.depths[key] = s.depths[key];
  }
  return data;
}

// Bind the object to the current save, never to a global singleton. JSON serialization also
// works for the existing stats spread in buildSavePayload, even when no depth switch occurred.
function bindState(game, s) {
  (game.stats ??= {}).fortressState = s;
  game.activeDepth = s.activeDepth;
  live.set(game, s);
  Object.defineProperty(s, 'toJSON', { configurable: true, value: () => snapshot(game, s) });
  return s;
}

function newState(game, raw = {}) {
  const z = layerZ(game.activeLayer);
  return {
    version: 1, activeDepth: validZ(raw.activeDepth) ? raw.activeDepth : validZ(z) ? z : 0,
    nextId: count(raw.nextId) || 1, depths: dict(raw.depths) ? raw.depths : {},
    stairs: dict(raw.stairs) ? raw.stairs : {},
    engravings: list(raw.engravings), artifacts: list(raw.artifacts).filter(a => a && BONUS_TYPES.includes(a.bonusType)),
    chronicle: list(raw.chronicle).filter(Boolean), captives: list(raw.captives).filter(c => c && c.captured),
    moods: dict(raw.moods) ? raw.moods : {}, melancholy: dict(raw.melancholy) ? raw.melancholy : {},
    nobles: dict(raw.nobles) ? raw.nobles : {}, mandates: list(raw.mandates).filter(m => m && Object.hasOwn(NOBLE_ROLE_DEFS, m.roleId)),
    tavernElapsed: clamp(num(raw.tavernElapsed), 0, 20),
  };
}

export function ensureFortressState(game) {
  const raw = game.stats?.fortressState;
  if (!isHost(game)) return dict(raw) ? raw : newState(game);
  if (raw && live.get(game) === raw) {
    const z = layerZ(game.activeLayer);
    if (validZ(z)) game.activeDepth = raw.activeDepth = z;
    return raw;
  }
  return dict(raw) ? hydrateFortressState(game) : bindState(game, newState(game));
}

export function serializeFortressState(game) {
  return copy(ensureFortressState(game));
}

// Older v5 validators use a fixed item allowlist for ledger batches and shipping lines.
// Partition only the serialized copy. The inventory stays authoritative and no lots, grades,
// shipping selections or receipts are dropped. Remove this adapter once both validators update.
const fortressItem = line => !!line && Object.hasOwn(Catalog.FORTRESS_ITEMS, line.itemId);

export function prepareFortressSave(game, payload) {
  if (!isHost(game) || !dict(payload?.stats) || payload === game) return payload;
  const s = serializeFortressState(game);
  payload.stats = { ...payload.stats, fortressState: s };
  const eco = payload.farmEconomy;
  if (!eco) return payload;
  const extra = {};
  const projected = { ...eco };
  for (const key of ['ledger', 'shippingBin']) {
    const rows = list(eco[key]);
    if (!rows.some(fortressItem)) continue;
    extra[key] = [];
    projected[key] = rows.filter((line, i) => {
      if (!fortressItem(line)) return true;
      extra[key].push([i, line]);
      return false;
    });
  }
  if (eco.lastShipment?.items?.some(fortressItem)) {
    extra.lastShipment = eco.lastShipment;
    projected.lastShipment = { day: eco.lastShippingDay, items: [], baseCredits: 0, qualityBonus: 0, total: 0 };
  }
  if (Object.keys(extra).length) {
    s.economy = extra;
    payload.farmEconomy = projected;
  }
  return payload;
}

function restoreEconomy(game, extra) {
  if (!dict(extra) || !game.farmEconomy) return;
  const merged = { ...game.farmEconomy };
  for (const key of ['ledger', 'shippingBin']) {
    if (!Array.isArray(extra[key])) continue;
    // hydrateEconomyState may already have derived legacy lots from inv. Replace them, never add stock.
    const rows = merged[key].filter(line => !fortressItem(line));
    for (const pair of extra[key]) {
      if (!Array.isArray(pair) || !Number.isInteger(pair[0]) || pair[0] < 0 ||
          pair[0] > rows.length || !fortressItem(pair[1])) throw new Error('地宫批次记录无效');
      rows.splice(pair[0], 0, pair[1]);
    }
    merged[key] = rows;
  }
  if (extra.lastShipment) merged.lastShipment = extra.lastShipment;
  Economy.hydrateEconomyState(game, merged);
}

export function hydrateFortressState(game, data = game.stats?.fortressState) {
  if (!isHost(game)) return fail('host_only');
  const raw = dict(data) ? copy(data) : {};
  const s = newState(game, raw);
  restoreEconomy(game, raw.economy);
  bindState(game, s);
  for (const wound of list(raw.wounds)) {
    if (!Array.isArray(wound) || !['surface', 'cavern'].includes(wound[0])) continue;
    const enemy = list(game.enemies?.[wound[0]]).find(e => e && e.id === wound[1]);
    if (!enemy) continue;
    enemy.bleedTimer = clamp(num(wound[2]), 0, 1.2);
    enemy.bleedTicks = Math.min(2, count(wound[3]));
  }
  for (const z of [-2, -3]) {
    const key = LAYERS[-z];
    if (dict(s.depths[key]) || s.activeDepth === z) restoreDepth(game, z, s.depths[key]);
    else {
      if (game.worlds) delete game.worlds[key];
      if (game.enemies) delete game.enemies[key];
    }
  }
  // The live maps now own these patches. Recompute only at the next save boundary.
  s.depths = {};
  const cavern = game.worlds?.cavern;
  for (const entry of s.engravings) {
    if (!Array.isArray(entry) || typeof entry[2] !== 'string') continue;
    const t = tileAt(cavern, entry[0], entry[1]);
    if (t) applyEngraving(cavern, t, entry[2]);
  }
  for (const key of LAYERS.slice(1)) refreshRoomBeauty(game.worlds?.[key]);
  for (const d of list(game.disciples)) if (d && validId(d.id)) bindConditions(d, s);
  if (game.activeLayer !== 'siege') {
    game.activeLayer = game._lastSimLayer = LAYERS[-s.activeDepth];
    if (game.player && game.camera) {
      game.camera.x = game.player.x;
      game.camera.y = game.player.y;
    }
  }
  return s;
}

function findStair(world, from, to) {
  const shaft = (from === 0 && to === -1) || (from === -1 && to === 0);
  let found = null;
  buildings(world, t => {
    if (t.building.id === 'spiral_stair' || (shaft && t.building.id === 'mine_shaft')) found ??= t;
  });
  return found;
}

export function prepareDepthRoute(game, from, targetZ, bypass = false) {
  if (!isHost(game)) return fail('host_only');
  if (!validZ(targetZ) || !game.player || !game.worlds?.surface) return fail('invalid_depth');
  const s = ensureFortressState(game);
  if (!validZ(from)) return fail('busy_layer');
  const key = LAYERS[-targetZ];
  let stair = null, returnTile = null;
  if (from !== targetZ && !bypass) {
    // A descent opens the other end of that same stair, never a free dismantlable building.
    // A return link may only lead back up to its source, never down to an unexplored stratum.
    const route = s.stairs[LAYERS[-from]];
    if (targetZ > from && route?.z === targetZ) {
      const origin = tileAt(game.worlds[key], route.tx, route.ty);
      if (ready(origin?.building) && origin.building.id === 'spiral_stair') returnTile = origin;
    }
    if (!returnTile) stair = findStair(game.worlds[LAYERS[-from]], from, targetZ);
    if (!stair && !returnTile) return fail('stair_required');
  }
  if (targetZ === -1 && !game.worlds.cavern) game.worlds.cavern = World.createCavernWorld(Number(worldSeed(game)) + 77);
  if (targetZ < -1 && !game.worlds[key]) restoreDepth(game, targetZ, s.depths[key]);
  const world = game.worlds[key];
  if (!world) return fail('missing_world');
  game.enemies ??= {};
  game.enemies[key] ??= world.enemies || [];
  if (targetZ < from && stair?.building.id === 'spiral_stair') {
    s.stairs[key] = { z: from, tx: stair.x, ty: stair.y };
  }
  return { ok: true, from, zLevel: targetZ, layer: key, seed: world.seed, returnX: returnTile?.x, returnY: returnTile?.y };
}

export function applyDepthArrival(game, route) {
  const { from, zLevel: targetZ, layer: key } = route;
  if (from !== layerZ(game.activeLayer || 'surface') || !validZ(targetZ) || key !== LAYERS[-targetZ]) return fail('stale_route');
  const s = ensureFortressState(game);
  if (targetZ === -1 && !game.worlds.cavern) game.worlds.cavern = World.createCavernWorld(route.seed);
  if (targetZ < -1 && !game.worlds[key]) restoreDepth(game, targetZ, { seed: route.seed, enemies: [] });
  const world = game.worlds[key];
  if (!world || !game.player) return fail('missing_world');
  if (from !== targetZ) {
    const p = game.player;
    if (from === 0) game.surfacePos = { x: p.x, y: p.y };
    game._cancelTransientActions?.();
    for (const k of ['afterimages', 'telegraphs', 'projectiles']) if (Array.isArray(game[k])) game[k].length = 0;
    p.seatedAtPalace = false;
    const home = targetZ === 0 ? game.surfacePos : null;
    p.x = num(home?.x, center(route.returnX ?? world.spawnX ?? 0));
    p.y = num(home?.y, center(route.returnY ?? world.spawnY ?? 0));
    if (game.camera) { game.camera.x = p.x; game.camera.y = p.y; }
  }
  game.activeDepth = s.activeDepth = targetZ;
  game.activeLayer = game._lastSimLayer = key;
  if (from !== targetZ) {
    if (isHost(game)) describe(game, '门人循石阶抵达' + DEPTH_META[targetZ].name, 'depth', targetZ);
    game.ui?.updateHud?.();
  }
  return { ok: true, zLevel: targetZ, layer: key, world };
}

// ---- 石刻与室内陈设 ----

export function switchCavernDepth(game, targetZ, opts = {}) {
  if (!isHost(game)) return fail('host_only');
  const from = layerZ(game.activeLayer || 'surface');
  const route = prepareDepthRoute(game, from, targetZ, opts === true || opts?.bypassStair === true);
  return route.ok ? applyDepthArrival(game, route) : route;
}

export function requestDepthTravel(game, targetZ) {
  return dispatchNetCommand(game, 'fortress:travel', { targetZ, from: layerZ(game.activeLayer || 'surface') }, {
    onAck(res) { if (!res.ok) game.toast?.('地层切换失败，请确认本层楼梯和当前位置。', 'warn'); },
  });
}

function history(game, salt) {
  const s = ensureFortressState(game), stats = game.stats;
  const events = [];
  const victories = game.bossesDefeated ?? stats.bossesDefeated ?? {};
  const won = Array.isArray(victories) ? victories : Object.keys(victories).filter(k => victories[k]);
  for (const id of won) {
    const name = ENEMY_TYPES[id]?.name?.replace(/^【[^】]*】\s*/, '');
    if (name) events.push('击破' + name);
  }
  for (const [key, verb, unit] of [
    ['raidsDefeated', '守退来犯之敌', '阵'], ['kills', '斩妖', '头'], ['mountainRocksDug', '开凿山岩', '处'],
    ['buildingsPlaced', '营建楼阁', '座'], ['cropsHarvested', '收获灵田', '畦'], ['tamedCount', '驯服灵兽', '头'],
  ]) {
    if (count(stats[key])) events.push(verb + stats[key] + unit);
  }
  const recent = s.chronicle.filter(e => !['mood', 'engrave', 'artifact'].includes(e.kind)).at(-1);
  const text = typeof recent === 'string' ? recent : recent?.text;
  if (text) events.push(cleanText(text, 54));
  const sect = '【' + cleanText(game.sectName || '青云宗', 28) + '】';
  return sect + (events.length ? events[Math.abs(salt) % events.length] :
    '于第' + dayOf(game) + '日' + (s.activeDepth < 0 ? '开工于' + DEPTH_META[s.activeDepth].name : '在谷中开炉'));
}

function applyEngraving(world, t, text) {
  t.smoothed = true;
  t.engraving = text;
  t.beauty = 6;
  World.markTileDirty(world, t);
}

const decoratedRooms = new WeakMap();
// Room objects are derived and can be rebuilt after any wall change. Recount each carving
// once per adjoining room, including carvings on the perimeter rather than the room floor.
export function refreshRoomBeauty(world) {
  if (!world) return;
  if (world._multiBlockDirty) World.recomputeMultiBlockStructures(world);
  for (const room of list(world.multiBlockRooms)) {
    const marks = new Set();
    for (const { x, y } of list(room.tiles)) {
      for (const [dx, dy] of [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const t = tileAt(world, x + dx, y + dy);
        if (t?.engraving) marks.add(t);
      }
    }
    room.beauty = num(room.beauty) - num(room.engravingBeauty) + marks.size * 6;
    room.engravingBeauty = marks.size * 6;
  }
  decoratedRooms.set(world, world.multiBlockRooms);
}

export function engraveTile(game, world, tx, ty) {
  if (!isHost(game)) return fail('host_only');
  const z = world?.zLevel ?? layerZ(layerOf(game, world));
  if (!validZ(z) || z >= 0) return fail('underground_only');
  const t = tileAt(world, tx, ty);
  if (!t || ['water', 'lava', 'lava_moat', 'void_space', 'poison_moat'].includes(t.ground) ||
      t.crop || t.buildingPartOf || (t.building && !/wall|floor/.test(t.building.id)) ||
      (t.resource && !['stone', 'mountain_rock'].includes(t.resource.type))) return fail('invalid_surface');
  if (t.engraving) return fail('already_engraved');
  const s = ensureFortressState(game);
  const inscription = '镌刻' + history(game, s.chronicle.length + tx * 17 + ty) + '之史诗浮雕';
  applyEngraving(world, t, inscription);
  // The original infinite cavern serializer only projects known tile fields.
  if (z === -1) s.engravings.push([tx, ty, inscription]);
  refreshRoomBeauty(world);
  cheerSect(game, 6);
  describe(game, inscription, 'engrave', z);
  return { ok: true, inscription, beauty: 6 };
}

// ---- 借火冶炼 ----
export function isAdjacentToMagma(world, tx, ty, sizeW = 1, sizeH = 1) {
  if (!world || ![tx, ty, sizeW, sizeH].every(Number.isSafeInteger) ||
      sizeW < 1 || sizeH < 1 || sizeW > world.width || sizeH > world.height) return false;
  for (let dy = -2; dy < sizeH + 2; dy++) for (let dx = -2; dx < sizeW + 2; dx++) {
    const t = tileAt(world, tx + dx, ty + dy);
    if (t && (t.ground === 'lava' || t.ground === 'lava_moat' ||
        (world.zLevel === -3 && (t.magmaEdge === true || t.ground === 'magma_edge')))) return true;
  }
  return false;
}

// Recipe ratios come from the same catalog as hand crafting. Times are work seconds at 1x.
const magmaRecipes = new Map();
for (const [recipeId, station, seconds] of [
  ['smelt_iron', 'magma_smelter', 4], ['smelt_copper', 'magma_smelter', 4],
  ['smelt_adamantine_bar', 'magma_smelter', 6], ['craft_mechanism_gear', 'magma_forge', 4],
]) {
  const r = RECIPES.find(recipe => recipe.id === recipeId);
  const { coal, ...inputs } = r.in;
  const spec = { recipeId, station, seconds, inputs, outputs: r.out };
  magmaRecipes.set(recipeId, spec);
  magmaRecipes.set(Object.keys(r.out)[0], spec);
  if (station === 'magma_smelter') magmaRecipes.set(Object.keys(inputs)[0], spec);
}

function hot(world, t) {
  const def = BUILDINGS[t.building.id];
  return isAdjacentToMagma(world, t.x, t.y, def.sizeW, def.sizeH);
}

// Queue a batch. Stock is checked again and spent exactly once, when a unit finishes.
export function craftAtMagmaStation(game, world, tx, ty, recipeId, quantity = 1, { shared = false } = {}) {
  if (!isHost(game)) return fail('host_only');
  const t = World.getBuildingAnchorTile(world, tileAt(world, tx, ty));
  const b = t?.building, spec = magmaRecipes.get(recipeId);
  if (!ready(b) || !spec || spec.station !== b.id) return fail('invalid_station_or_recipe');
  if (!hot(world, t)) return fail('no_magma');
  if (!count(quantity) || quantity > 999 || list(b.queue).length >= 32) return fail('invalid_batch');
  if (!Array.isArray(b.queue)) b.queue = [];
  const job = { recipeId: spec.recipeId, count: quantity, ...(shared ? { shared: true } : {}) };
  if (!shared && b.queue[0]?.shared && !game.multiplayer?.connected) {
    b.queue.unshift(job);
    b.progress = 0;
  } else b.queue.push(job);
  World.markTileDirty(world, t);
  return { ok: true, recipeId: spec.recipeId, count: quantity, seconds: spec.seconds / 2 };
}

export function updateMagmaWorkshops(game, dt) {
  if (!tick(game, dt)) return 0;
  ensureFortressState(game);
  let completed = 0;
  const rate = 2 * getNoblePassiveBonuses(game).workBillMult * getArtifactPassiveBonuses(game).craftMult;
  for (const key of LAYERS) {
    const world = game.worlds?.[key];
    buildings(world, t => {
      const b = t.building;
      if (!['magma_forge', 'magma_smelter'].includes(b.id) || !list(b.queue).length || !hot(world, t)) return;
      let work = Math.max(0, num(b.progress)) + dt * rate;
      while (b.queue.length) {
        const job = b.queue[0];
        const spec = magmaRecipes.get(typeof job === 'string' ? job : job?.recipeId);
        if (!spec || spec.station !== b.id || (dict(job) && !count(job.count ?? 1))) {
          b.queue.shift();
          work = 0;
          continue;
        }
        const stock = job.shared ? game.coopTreasury?.items : game.inv;
        if (Object.entries(spec.inputs).some(([id, n]) => count(stock?.[id]) < n)) {
          work = Math.min(num(b.progress), spec.seconds);
          break;
        }
        if (work + 1e-9 < spec.seconds) break;
        const result = job.shared ? exchangeTreasuryStock(game, spec.inputs, spec.outputs)
          : transact(game, spec.inputs, spec.outputs, true);
        if (!result.ok) { work = spec.seconds; break; }
        work = Math.max(0, work - spec.seconds);
        b.progress = 0;
        if (job.count > 1) job.count--;
        else b.queue.shift();
        completed++;
        game.stats.craftsDone = count(game.stats.craftsDone) + 1;
        for (const [id, n] of Object.entries(spec.outputs)) recordMandateProduction(game, id, n);
      }
      b.progress = b.queue.length ? work : 0;
      World.markTileDirty(world, t);
    });
  }
  if (completed) game.syncBackpack?.();
  return completed;
}

// ---- 奇思与传世绝品 ----

// d.mood is the colony's numeric 0..100 stat. Keep the inspector references non-enumerable
// so the timer and the demand list have exactly one owner in the JSON save.
function bindConditions(d, s) {
  for (const [key, map] of [['strangeMood', s.moods], ['melancholy', s.melancholy]]) {
    if (map[d.id]) Object.defineProperty(d, key, { value: map[d.id], writable: true, configurable: true, enumerable: false });
    else delete d[key];
  }
}

function demandCost(demands) {
  if (!list(demands).length || demands.length > 6) return null;
  const cost = {};
  for (const line of demands) {
    const key = line?.itemId;
    if (!validId(key) || !Object.hasOwn(ITEMS, key) || ITEMS[key].cat === 'currency' || !count(line.count) ||
        line.count > 99 || key === 'artifact_shard') return null;
    cost[key] = (cost[key] || 0) + line.count;
  }
  return cost;
}

export function triggerStrangeMood(game, discipleOrId = null, opts = {}) {
  if (!isHost(game)) return fail('host_only');
  const s = ensureFortressState(game);
  const canWork = d => available(d) && !d.drafted && !d.mentalState?.active && !s.moods[d.id] && !s.melancholy[d.id];
  const candidates = list(game.disciples).filter(canWork);
  const rng = randomStream(worldSeed(game) + '/' + dayOf(game), s.nextId);
  const pick = xs => xs[Math.floor(rng() * xs.length)];
  const d = discipleOrId == null ? pick(candidates) : member(game, discipleOrId);
  if (!d || !canWork(d)) return fail('ineligible_disciple');
  const kind = opts.kind ?? pick(MOOD_KINDS);
  if (!MOOD_KINDS.includes(kind)) return fail('invalid_kind');
  const rare = s.activeDepth <= -2 || s.artifacts.length > 0;
  const pool = Catalog.STRANGE_MOOD_DEMAND_POOL.filter(id => id !== 'artifact_shard' &&
    (rare || ['beast_leather', 'iron', 'copper', 'spirit_stone'].includes(id)));
  const first = pick(pool);
  const demands = opts.demands ?? [
    { itemId: first, count: first === 'adamantine_bar' ? 1 : 2 },
    { itemId: pick(pool.filter(id => id !== first)), count: 1 },
  ];
  if (!demandCost(demands)) return fail('invalid_demands');
  const workshopHint = opts.workshopHint || (kind === 'secretive' ? 'assembler' : 'magma_forge');
  const mood = { kind, demands: demands.map(({ itemId, count }) => ({ itemId, count })),
    timer: 180, maxTimer: 180, workshopHint, lifeId: d.lifeId ?? null };
  s.nextId++;
  s.moods[d.id] = mood;
  bindConditions(d, s);
  describe(game, (d.name || '门人') + '忽有奇思，正在寻找' + (BUILDINGS[workshopHint]?.name || '工坊'), 'mood');
  return { ok: true, discipleId: d.id, demands: copy(mood.demands), mood };
}

function createArtifact(game, s, d, cost) {
  const seq = s.nextId;
  const rng = randomStream(worldSeed(game) + '/' + d.id, seq);
  const pick = xs => xs[Math.floor(rng() * xs.length)];
  const base = pick(Catalog.ARTIFACT_PREFIXES) + pick(Catalog.ARTIFACT_FORMS);
  const id = 'relic_' + seq;
  const name = s.artifacts.some(a => a.name === base) ? base + '·第' + seq + '铸' : base;
  const creatorName = cleanText(d.name || '无名匠人', 32);
  const bonusType = pick(BONUS_TYPES);
  const bonusValue = bonusType === 'craft' ? 0.08 : bonusType === 'cult' ? 0.06 : 3 + Math.floor(rng() * 4);
  const materials = Object.entries(cost);
  const materialSummary = materials.map(([k, n]) => ITEMS[k].name + '×' + n).join('、');
  const value = 500 + materials.reduce((total, [k, n]) => total + n * num(ITEMS[k].price, 1) * 5, 0);
  const inscription = creatorName + '铭于' + name + '上，记' + history(game, seq) + '之事。';
  return { id, name, creatorName, materialSummary, inscription, value, bonusType, bonusValue,
    forgedDay: dayOf(game), zLevel: s.activeDepth };
}

export function fulfillStrangeMood(game, discipleOrId) {
  if (!isHost(game)) return fail('host_only');
  const s = ensureFortressState(game), d = member(game, discipleOrId);
  const mood = d && s.moods[d.id];
  if (!available(d) || !mood || !(mood.timer > 0) || (mood.lifeId && d.lifeId !== mood.lifeId)) return fail('no_active_mood');
  const cost = demandCost(mood.demands);
  if (!cost) return fail('invalid_demands');
  const artifact = createArtifact(game, s, d, cost);
  const result = transact(game, cost, { artifact_shard: 1 });
  if (!result.ok) return result;
  s.nextId++;
  delete s.moods[d.id];
  bindConditions(d, s);
  s.artifacts.push(artifact);
  game.stats.craftsDone = count(game.stats.craftsDone) + 1;
  describe(game, artifact.creatorName + '铸成《' + artifact.name + '》。' + artifact.inscription, 'artifact');
  game.syncBackpack?.();
  return { ok: true, artifact };
}

export function getArtifactPassiveBonuses(game) {
  const result = { atkBonus: 0, defBonus: 0, craftMult: 1, moodBonus: 0, cultBonus: 0 };
  for (const a of list(game?.stats?.fortressState?.artifacts)) {
    if (!a || !BONUS_TYPES.includes(a.bonusType) || !Number.isFinite(a.bonusValue) || a.bonusValue < 0) continue;
    const key = a.bonusType === 'craft' ? 'craftMult' : a.bonusType + 'Bonus';
    result[key] += a.bonusValue;
  }
  return result;
}

function liftMelancholy(d, s) {
  const condition = s.melancholy[d.id];
  if (!condition) return;
  cheer(d, clamp(num(condition.penalty, 12), 0, 12));
  delete s.melancholy[d.id];
  bindConditions(d, s);
}

export function comfortDisciple(game, discipleOrId, itemId = 'fortress_ale') {
  if (!isHost(game)) return fail('host_only');
  const s = ensureFortressState(game), d = member(game, discipleOrId);
  if (!available(d) || !s.melancholy[d.id]) return fail('not_melancholy');
  if (!['fortress_ale', 'dish_lavish_feast'].includes(itemId)) return fail('invalid_comfort');
  const result = transact(game, { [itemId]: 1 });
  if (!result.ok) return result;
  liftMelancholy(d, s);
  game.syncBackpack?.();
  return { ok: true };
}

function approach(game, world, d, station, dt) {
  const t = station;
  const def = BUILDINGS[t.building.id];
  const x = center(clamp(cell(d, 'x'), t.x, t.x + (def?.sizeW || 1) - 1));
  const y = center(clamp(cell(d, 'y'), t.y, t.y + (def?.sizeH || 1) - 1));
  const close = () => Math.hypot(d.x - x, d.y - y) <= TILE_SIZE * 1.65;
  if (!close() && Number.isFinite(d.x) && Number.isFinite(d.y)) {
    stepToDuty(game, world, d, x, y, Math.min(96, dt * num(d.speed, 92)));
  }
  return close();
}

function nearestStation(world, d, accepts, preferred) {
  let best = null, score = Infinity;
  buildings(world, t => {
    const id = t.building.id;
    if (!accepts(id)) return;
    const dist = Math.hypot(center(t.x) - d.x, center(t.y) - d.y) * (id === preferred ? 0.8 : 1);
    if (dist < score) { best = t; score = dist; }
  });
  return best;
}

const workshop = id => ['furnace', 'assembler', 'workbench', 'forge', 'alchemy_stove', 'magma_forge', 'magma_smelter'].includes(id) ||
  BUILDINGS[id]?.isWorkshopStation === true;

export function updateStrangeMoods(game, dt) {
  if (!tick(game, dt)) return;
  const s = ensureFortressState(game);
  for (const map of [s.melancholy, s.moods]) for (const [id, condition] of Object.entries(map)) {
    const d = list(game.disciples).find(d => d && String(d.id) === id);
    if (!adult(d) || !dict(condition) || (condition.lifeId && d.lifeId !== condition.lifeId)) {
      delete map[id];
      if (d) bindConditions(d, s);
      continue;
    }
    condition.timer = Math.max(0, num(condition.timer) - dt);
    if (map === s.melancholy) {
      if (!condition.timer) liftMelancholy(d, s);
      continue;
    }
    if (!condition.timer) {
      delete s.moods[id];
      const penalty = clamp(num(d.mood, 75), 0, 12);
      cheer(d, -penalty);
      s.melancholy[id] = { kind: 'melancholy', timer: 120, penalty, lifeId: d.lifeId ?? null };
      bindConditions(d, s);
      describe(game, (d.name || '门人') + '奇思未竟，暂感惆怅，可备烈酒或盛宴慰藉。', 'melancholy');
      continue;
    }
    if (!available(d) || d.drafted || (d.layer && d.layer !== game.activeLayer)) continue;
    const world = current(game);
    const station = nearestStation(world, d, workshop, condition.workshopHint);
    if (station && approach(game, world, d, station, dt)) {
      const cost = demandCost(condition.demands);
      if (cost && Object.entries(cost).every(([k, n]) => game.inv?.[k] >= n)) fulfillStrangeMood(game, d);
    }
  }
}

// ---- 连杆、吊桥与陷阱 ----

const hostile = e => alive(e) && Number.isFinite(e.hp) && !e.friendly && !e.isFriendly && !e.ally && !e.isAlly && !e.neutral &&
  !e.tamed && e.hostile !== false && !e._deathSettled && !e._riftDespawnPending && !(e.dropPodTimer > 0);
const isBoss = e => !!(e.isBoss || e.isGuardian || ENEMY_TYPES[e.typeId]?.isBoss);
const linkable = b => ready(b) && (b.id === 'drawbridge' || GATES.has(b.id));
const foes = (game, world, layer) => list(game.enemies?.[layer] ??
  (game.activeLayer === layer ? game.getCurrentEnemies?.() : null) ?? world.enemies);

// Consult before the catalog's static solid flag, including on a bridge's secondary cell.
// Null delegates ordinary terrain and buildings to World.isTileSolid.
export function fortressSolidOverride(world, tx, ty) {
  const t = tileAt(world, tx, ty);
  if (!t) return null;
  const b = World.getBuildingAnchorTile(world, t)?.building;
  if (ready(b)) {
    if (b.id === 'drawbridge') return !!b.raised;
    if (GATES.has(b.id) && typeof b.open === 'boolean') return !b.open;
  }
  if (t.ground === 'lava' || ['fungus_tree', 'adamantine_vein'].includes(t.resource?.type)) return true;
  return null;
}

export function linkLeverToTarget(game, leverTx, leverTy, targetTx, targetTy, layer = game.activeLayer) {
  if (!isHost(game)) return fail('host_only');
  const key = validZ(layer) ? LAYERS[-layer] : layer;
  if (!LAYERS.includes(key)) return fail('invalid_layer');
  const w = game.worlds?.[key];
  const t = tileAt(w, leverTx, leverTy), lever = t?.building;
  const dst = World.getBuildingAnchorTile(w, tileAt(w, targetTx, targetTy));
  if (!ready(lever) || lever.id !== 'mech_lever' || !linkable(dst?.building)) return fail('invalid_link');
  if (!Array.isArray(lever.linkedTargets)) lever.linkedTargets = [];
  if (lever.linkedTargets.some(l => l?.tx === dst.x && l?.ty === dst.y)) return fail('already_linked');
  lever.linkedTargets.push({ tx: dst.x, ty: dst.y, layer: key });
  World.markTileDirty(w, t);
  return { ok: true, linked: lever.linkedTargets.length };
}

// Mechanical hits bypass armour. Leave dead enemies to the normal enemy tick for a single
// death/loot settlement, and report only damage actually dealt to the cooperative session.
function strike(game, layer, e, damage, label) {
  if (!hostile(e) || e.phaseInvulnTimer > 0) return false;
  const dealt = Math.min(e.hp, damage);
  e.hp = Math.max(0, e.hp - damage);
  e.aggro = true;
  e.hitFlash = 0.14;
  game._onEnemyDamagedForCoop?.(e, dealt, layer, { killed: e.hp <= 0, fromPlayer: false });
  if (label && layer === game.activeLayer) game.spawnFloat?.(e.x, e.y - 14, label, '#f7b267');
  return true;
}

export function pullLever(game, world, leverTx, leverTy) {
  if (!isHost(game)) return fail('host_only');
  const t = tileAt(world, leverTx, leverTy), lever = t?.building;
  const layer = layerOf(game, world);
  if (!ready(lever) || lever.id !== 'mech_lever' || !LAYERS.includes(layer)) return fail('invalid_lever');
  lever.pulled = !lever.pulled;
  const seen = new Set();
  let toggled = 0, crushed = 0;
  for (const link of list(lever.linkedTargets)) {
    if (!link || link.layer !== layer) continue;
    const dst = tileAt(world, link.tx, link.ty), b = dst?.building;
    if (!linkable(b) || seen.has(b)) continue;
    seen.add(b);
    if (b.id === 'drawbridge') {
      b.raised = !b.raised;
      b.solid = b.raised;
      if (!b.raised) {
        for (const e of foes(game, world, layer)) {
          if (!hostile(e) || cell(e, 'y') !== dst.y) continue;
          const x = cell(e, 'x');
          if ((x === dst.x || x === dst.x + 1) && strike(game, layer, e, 280, '吊桥重压!')) crushed++;
        }
      }
    } else {
      b.open = !b.open;
      b.solid = b.locked = !b.open;
    }
    World.markTileDirty(world, dst);
    toggled++;
  }
  World.markTileDirty(world, t);
  return { ok: true, pulled: lever.pulled, toggled, crushed };
}

function capture(game, world, layer, t, unit, source, beast) {
  const b = t.building, index = source.indexOf(unit);
  if (index < 0 || b.captured || b.armed === false || isBoss(unit)) return false;
  const typeId = beast ? unit.speciesId ?? unit.species : unit.typeId;
  if (!validId(typeId)) return false;
  const captured = { kind: beast ? 'beast' : 'enemy', typeId, name: cleanText(unit.name || typeId), hp: unit.hp };
  const result = transact(game, {}, { trapped_cage: 1 });
  if (!result.ok) return false;
  const s = ensureFortressState(game);
  b.armed = false;
  b.captured = captured;
  b.captureId = s.nextId++;
  s.captives.push({ id: b.captureId, layer, tx: t.x, ty: t.y, captured });
  source.splice(index, 1);
  World.markTileDirty(world, t);
  describe(game, '机关合拢，生擒' + captured.name + '，封入铁兽笼。', 'capture', layerZ(layer));
  return true;
}

export function updateFortressTraps(game, world, dt) {
  if (!tick(game, dt) || !world) return 0;
  const layer = layerOf(game, world);
  if (!LAYERS.includes(layer)) return 0;
  const enemies = foes(game, world, layer);
  let triggered = 0, cages = 0;
  buildings(world, t => {
    const b = t.building;
    if (b.id === 'weapon_trap' && b.cooldown > 0) {
      b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.cooldown < 1e-9) b.cooldown = 0;
      World.markTileDirty(world, t);
    }
  });
  // Look up the pressure plate under each unit. Reverse traversal permits live captures.
  function check(units, beast) {
    for (let i = units.length - 1; i >= 0; i--) {
      const u = units[i];
      if (beast) {
        const home = BEAST_SPECIES[u?.speciesId ?? u?.species]?.penAnimal ? 'surface' : game.activeLayer;
        if (!alive(u) || !Number.isFinite(u.hp) || u.tamed || u.knockedOut || u.away || u.onExpedition ||
            (u.layer || home || 'surface') !== layer ||
            !(u.hostileRevenge || u.enraged || u.enragedTimer > 0)) continue;
      } else {
        if (!hostile(u)) continue;
        if (u.bleedTimer > 0) {
          u.bleedTimer = Math.max(0, u.bleedTimer - dt);
          const left = Math.ceil(u.bleedTimer / 0.6);
          const pulses = Math.max(0, Math.min(2, count(u.bleedTicks) - left));
          u.bleedTicks = left;
          if (pulses) strike(game, layer, u, 4 * pulses, '流血');
          if (u.hp <= 0) continue;
        }
      }
      const t = tileAt(world, cell(u, 'x'), cell(u, 'y')), b = t?.building;
      if (!ready(b) || b.armed === false) continue;
      if (b.id === 'cage_trap') {
        if (capture(game, world, layer, t, u, units, beast)) { triggered++; cages++; }
      } else if (!beast && b.id === 'weapon_trap' && !(b.cooldown > 0)) {
        if (!strike(game, layer, u, 58, '锯刃穿刺!')) continue;
        b.cooldown = 1.8;
        u.bleedTimer = 1.2;
        u.bleedTicks = 2;
        World.markTileDirty(world, t);
        triggered++;
      }
    }
  }
  check(enemies, false);
  check(list(game.beasts), true);
  if (cages) game.syncBackpack?.();
  return triggered;
}

export function releaseCagedCreature(game, mode = 'ransom') {
  if (!isHost(game)) return fail('host_only');
  if (!['ransom', 'tame'].includes(mode)) return fail('invalid_mode');
  const s = ensureFortressState(game);
  const i = s.captives.findIndex(({ captured: c }) => mode === 'ransom' ||
    (c.kind === 'beast' && Object.hasOwn(BEAST_SPECIES, c.typeId)));
  if (i < 0 || !count(game.inv?.trapped_cage)) return fail('no_matching_captive');
  const record = s.captives[i], c = record.captured;
  const credits = mode === 'ransom' ? getFortressTradeValue(game, 100) : 0;
  const result = transact(game, { trapped_cage: 1 }, credits ? { credits } : {});
  if (!result.ok) return result;
  s.captives.splice(i, 1);
  const w = game.worlds?.[record.layer];
  const t = tileAt(w, record.tx, record.ty);
  if (t?.building?.id === 'cage_trap' && t.building.captureId === record.id) {
    delete t.building.captured;
    delete t.building.captureId;
    t.building.armed = true;
    World.markTileDirty(w, t);
  }
  let beast = null;
  if (mode === 'tame') {
    const home = game.activeLayer === 'surface' ? game.player : game.surfacePos;
    const x = num(home?.x, center(game.worlds?.surface?.spawnX ?? 0));
    const y = num(home?.y, center(game.worlds?.surface?.spawnY ?? 0));
    beast = createBeast(c.typeId, x, y, true);
    beast.name = c.name;
    beast.hp = clamp(num(c.hp, beast.maxHp), 1, beast.maxHp);
    (game.beasts ??= []).push(beast);
    game.stats.tamedCount = count(game.stats.tamedCount) + 1;
    describe(game, c.name + '归顺山门，成为护山灵兽。', 'tame');
  } else {
    game.stats.sectReputation = num(game.stats.sectReputation) + 2;
    describe(game, '遣返' + c.name + '，收取灵石币' + credits + '枚，宗门声望增加二点。', 'ransom');
  }
  game.syncBackpack?.();
  return { ok: true, mode, credits, beast, captured: c };
}

// ---- 职司、谕令与酒肆 ----

function inOffice(game, role) {
  const id = game.stats?.fortressState?.nobles?.[role];
  return validId(id) && adult(member(game, id));
}

export function appointNoble(game, roleId, discipleId) {
  if (!isHost(game)) return fail('host_only');
  if (!Object.hasOwn(NOBLE_ROLE_DEFS, roleId)) return fail('invalid_role');
  const d = member(game, discipleId);
  if (!available(d)) return fail('ineligible_disciple');
  const s = ensureFortressState(game);
  if (s.nobles[roleId] !== d.id) {
    s.nobles[roleId] = d.id;
    describe(game, (d.name || '门人') + '受任为' + NOBLE_ROLE_DEFS[roleId].name + '。', 'office');
  }
  return { ok: true, roleId, discipleId: d.id, bonuses: getNoblePassiveBonuses(game) };
}

export function getNoblePassiveBonuses(game) {
  const accounting = inOffice(game, 'bookkeeper');
  const military = inOffice(game, 'militia_commander') ? 1.15 : 1;
  return { preciseStockpile: accounting, tradeMult: accounting ? 1.05 : 1,
    workBillMult: inOffice(game, 'manager') ? 1.3 : 1, atkMult: military, defMult: military };
}

export function getFortressTradeValue(game, baseValue) {
  return Math.round(Math.max(0, num(baseValue)) * getNoblePassiveBonuses(game).tradeMult);
}

// Read the reconciled lots, including quality and origin, without mutating warehouse counts.
export function getFortressStockpile(game) {
  if (!isHost(game) || !inOffice(game, 'bookkeeper')) return null;
  const rows = {};
  for (const lot of Economy.serializeEconomyState(game).ledger) {
    const row = rows[lot.itemId] ??= { total: 0, normal: 0, silver: 0, gold: 0, bySource: {} };
    row.total += lot.quantity;
    row[lot.quality] += lot.quantity;
    row.bySource[lot.source] = (row.bySource[lot.source] || 0) + lot.quantity;
  }
  return rows;
}

// Resolve on hit, without multiplying persistent unit stats again on appointment or load.
// Units with no flat armour still benefit from the defensive damage divisor.
export function getFortressCombatStats(game, d) {
  const noble = getNoblePassiveBonuses(game), art = getArtifactPassiveBonuses(game);
  const eligible = isPermanentDisciple(d) && alive(d);
  const attack = num(d?.dmg, num(d?.atk));
  const defense = num(d?.def, num(d?.armor));
  if (!eligible) return { atk: attack, def: defense, incomingMult: 1 };
  return { atk: (attack + art.atkBonus) * noble.atkMult, def: (defense + art.defBonus) * noble.defMult,
    incomingMult: 1 / noble.defMult };
}

const orders = {
  bookkeeper: { title: '酿造 2 坛地宫烈酒', itemId: 'fortress_ale', count: 2, reward: 160 },
  manager: { title: '锻造 2 件玄铁机关连杆', itemId: 'mechanism_gear', count: 2, reward: 140 },
  militia_commander: { title: '熔炼 4 锭精铁，补充守备', itemId: 'iron', count: 4, reward: 180 },
};

export function issueNobleMandate(game, roleId) {
  if (!isHost(game)) return fail('host_only');
  const s = ensureFortressState(game);
  if (!Object.hasOwn(orders, roleId) || !inOffice(game, roleId)) return fail('vacant_office');
  if (s.mandates.some(m => m.roleId === roleId)) return fail('mandate_pending');
  const spec = orders[roleId];
  const mandate = { id: 'order_' + s.nextId++, roleId, ...spec, timer: 300, maxTimer: 300, progress: 0,
    startBatch: Economy.ensureEconomyState(game).nextBatch, issuedDay: dayOf(game) };
  s.mandates.push(mandate);
  describe(game, NOBLE_ROLE_DEFS[roleId].name + '传令，' + mandate.title + '。', 'mandate');
  return { ok: true, mandateId: mandate.id, mandate };
}

// Reconcile other crafting stations from newly produced batches only. Existing inventory,
// purchases and moving an item in and out of a stockpile cannot satisfy a production order.
function observeMandate(game, m) {
  let crafted = 0;
  for (const batch of list(game.farmEconomy?.ledger)) {
    if (batch.itemId !== m.itemId || batch.source !== 'crafted' || !/^stock:\d+$/.test(batch.batchId)) continue;
    if (Number(batch.batchId.slice(6)) >= m.startBatch) crafted += batch.quantity;
  }
  m.progress = Math.min(m.count, Math.max(count(m.progress), crafted));
}

export function recordMandateProduction(game, itemId, quantity) {
  if (!isHost(game) || !count(quantity)) return;
  for (const m of list(game.stats?.fortressState?.mandates)) {
    if (m.itemId === itemId && m.timer > 0) m.progress = Math.min(m.count, count(m.progress) + quantity);
  }
}

export function completeNobleMandate(game, mandateId) {
  if (!isHost(game)) return fail('host_only');
  const s = ensureFortressState(game);
  const index = s.mandates.findIndex(m => m.id === mandateId);
  if (index < 0) return fail('no_mandate');
  const m = s.mandates[index], spec = orders[m.roleId];
  if (!(m.timer > 0) || !inOffice(game, m.roleId)) return fail('expired_mandate');
  observeMandate(game, m);
  if (m.itemId !== spec.itemId || m.progress < spec.count) return fail('unfinished');
  const result = transact(game, {}, { credits: spec.reward });
  if (!result.ok) return result;
  s.mandates.splice(index, 1);
  cheerSect(game, 10);
  describe(game, '谕令告成，' + spec.title + '，赏灵石币' + spec.reward + '枚。', 'completed');
  game.syncBackpack?.();
  return { ok: true, credits: spec.reward, mandate: m };
}

function resting(d, layer) {
  return available(d) && !d.drafted && !d.strangeMood && !d.mentalState?.active && (!d.layer || d.layer === layer) &&
    (d.resting || d.isResting || /^(idle|rest|resting|relax|宗门休整|休息|休整|闲逛|巡视中|酒肆小憩)/i.test(d.state || 'idle'));
}

export function updateTavernAndNobles(game, dt) {
  if (!tick(game, dt)) return 0;
  const s = ensureFortressState(game);
  for (const role of Object.keys(s.nobles)) if (!inOffice(game, role)) delete s.nobles[role];
  for (let i = s.mandates.length - 1; i >= 0; i--) {
    const m = s.mandates[i];
    m.timer = Math.max(0, num(m.timer) - dt);
    if (m.timer <= 0 || !inOffice(game, m.roleId)) {
      s.mandates.splice(i, 1);
      describe(game, '谕令已止，' + orders[m.roleId].title + '，不再催办。', 'expired');
    } else if (m.progress < m.count) observeMandate(game, m);
  }
  const world = current(game);
  if (!world || game.activeLayer === 'siege') return 0;
  const drink = DRINKS.find(id => count(game.inv?.[id]));
  if (!drink) return 0;
  s.tavernElapsed = Math.min(20, s.tavernElapsed + dt);
  if (s.tavernElapsed < 15) return 0;
  const guests = list(game.disciples).filter(d => resting(d, game.activeLayer));
  if (!guests.length) return 0;
  const counter = nearestStation(world, guests[0], id => id === 'tavern_counter');
  if (!counter) return 0;
  const seated = guests.filter(d => approach(game, world, d, counter, dt)).slice(0, 4);
  if (s.tavernElapsed < 20 || !seated.length) return 0;
  // A table shares one serving. Only those who actually reached it receive the effects.
  if (!transact(game, { [drink]: 1 }).ok) return 0;
  s.tavernElapsed = 0;
  for (const [i, d] of seated.entries()) {
    if (drink === 'fortress_ale') liftMelancholy(d, s);
    d.sanity = clamp(num(d.sanity, num(d.needs?.recreation, 75)) + 14, 0, 100);
    if (d.needs) d.needs.recreation = clamp(num(d.needs.recreation, 75) + 14, 0, 100);
    cheer(d, 10);
    for (let j = 0; j < i; j++) recordDiscipleInteraction(game, seated[j], d, 'chat');
  }
  game.syncBackpack?.();
  return seated.length;
}

// Single host tick for the game loop. Work bills run on loaded strata, combat stays local.
export function updateFortress(game, dt) {
  if (!tick(game, dt) || game.activeLayer === 'siege') return;
  const world = current(game);
  if (world && world.multiBlockRooms !== decoratedRooms.get(world)) refreshRoomBeauty(world);
  updateMagmaWorkshops(game, dt);
  updateStrangeMoods(game, dt);
  updateFortressTraps(game, world, dt);
  updateTavernAndNobles(game, dt);
}
