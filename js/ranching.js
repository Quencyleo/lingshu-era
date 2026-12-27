// 山海狩猎与围栏畜牧。地形索引、牵引任务和实体引用只在运行期保留。
import { BEAST_SPECIES, BUILDINGS, ITEMS, SEASONS, TILE_SIZE } from './config.js';
import { CARCASS_BUTCHER_YIELDS } from './ranchCatalog.js';
import { getTile, isTileSolid, markTileDirty, getSafeZoneCenter } from './world.js';
import { surfacePath } from './animalTrails.js';
import { DAY_SECONDS, PEN_CAP, BREED_FOOD, normalizeStock, nutrition, penCapacity, mateIn,
  harvestPlan, gestation, rearing, broodSize, childCoat, STRAINS } from './herdLife.js';
import { storageRoom, storedUnits, reconcilePocketAndStorage } from './coreOverhaul.js';
import { hasSimulationAuthority, registerNetCommand } from './coreRegistry.js';
import { consumeLedgerStock, exchangeStock, recordProduction } from './farmEconomy.js';
export { packStock, readStock } from './herdLife.js';
import { createBeast, stepToDuty } from './entities.js';

export const CARCASS_IDS = Object.freeze(['carcass_large', 'carcass_medium', 'carcass_small']);

export const PEN_ANIMAL_SPECIES = Object.freeze(Object.keys(BEAST_SPECIES).filter(id => BEAST_SPECIES[id].penAnimal));
export const MAX_PEN_TILES = 256;

// 只广播视觉状态，取食、生产、行走和食槽库存仍由主机结算。
const herdActions = new Set(['browse','feed','sleep','follow','sniff','watch','return','walk','flee','alert','graze','charge_windup']);
export function animalActivity(value) {
  if (value && typeof value==='object' && !value.tamed) {
    if (value.fleeTimer>0 || value.panicked) return 'flee';
    if (value.eatTimer>0) return 'feed';
  }
  const key=typeof value==='string'?value : value?.tamed ? value._pastureAction : value?._ecoState;
  return herdActions.has(key) ? key : '';
}
const DAILY_LIMIT = 12;
const GRASS = new Set(['grass', 'meadow', 'forest_floor']);
const FORBIDDEN = new Set(['water', 'deep_water', 'lava', 'lava_moat', 'poison_moat', 'cliff', 'void_space', 'ruin_wall']);
const GRAZING = { spring: 0.45, summer: 0.50, autumn: 0.35, winter: 0 };
const DIRECTIONS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const BUCKETS = ['adultM', 'adultF', 'juvenile'];
const caches = new WeakMap();
const ropes = new WeakMap();
const journeys = new WeakMap();
const fail = reason => ({ ok: false, reason });
const validSpecies = id => typeof id === 'string' && Object.hasOwn(BEAST_SPECIES, id);
const living = b => b && b.hp > 0 && !b.dead && !b.away && !b.onExpedition;
const complete = b => b && !b.blueprint && b.completed !== false && (b.hp == null || b.hp > 0);
const worldOf = g => g.worlds?.surface ?? g.world ?? g.getCurrentWorld?.();
const seasonOf = g => SEASONS[g.seasonIdx ?? g.season]?.id ?? g.season?.id ?? g.season ?? 'spring';
const tileKey = b => Math.floor(b.x / TILE_SIZE) + ',' + Math.floor(b.y / TILE_SIZE);
const limitOK = n => n === null || (Number.isInteger(n) && n >= 0 && n <= 50);
const bounded = (n, max, fallback = 0) => Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : fallback;
export const isRanchHost = hasSimulationAuthority;

function cleanLimits(source) {
  const result = {};
  for (const id of Object.keys(BEAST_SPECIES)) {
    const row = source?.[id];
    if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
    for (const field of BUCKETS) {
      if (limitOK(row[field])) (result[id] ??= {})[field] = row[field];
    }
  }
  return result;
}

export function ensureRanchState(game) {
  if (game.ranch?.version === 1 && caches.has(game.ranch)) return game.ranch;
  const stats = { hunted: 0, slaughtered: 0, bred: 0, productsCollected: 0 };
  const saved = game.ranch?.stats ?? game.stats?.ranchStats;
  for (const key of Object.keys(stats)) {
    if (Number.isSafeInteger(saved?.[key]) && saved[key] >= 0) stats[key] = saved[key];
  }
  const autoSlaughter = cleanLimits(game.ranch?.autoSlaughter ?? game.stats?.ranchAutoSlaughter);
  game.ranch = { version: 1, autoSlaughter, pens: [], stats };
  caches.set(game.ranch, { byTile: new Map(), byMarker: new Map(), jobs: [], ropeCd: 0, slaughterCd: 4 });
  return game.ranch;
}

export function serializeRanchStats(game) {
  const ranch = ensureRanchState(game);
  return { ranchAutoSlaughter: cleanLimits(ranch.autoSlaughter), ranchStats: { ...ranch.stats } };
}

export function initBeastRanchFields(beast, opts = {}) {
  const id = beast.speciesId ?? beast.species;
  if (validSpecies(id)) beast.speciesId = id;
  const sex = opts.sex ?? beast.sex;
  beast.sex = sex === 'F' || sex === 'M' ? sex : (Math.random() < 0.5 ? 'F' : 'M');
  const previousGrowth = beast.ageStage === 'juvenile' && beast.growthProgress < 1 ? beast.growthProgress : 0;
  beast.ageStage = (opts.ageStage ?? beast.ageStage) === 'juvenile' ? 'juvenile' : 'adult';
  const adult = beast.ageStage === 'adult';
  beast.growthProgress = adult ? 1 : bounded(opts.growthProgress, 0.99, bounded(previousGrowth, 1));
  beast.pregnantProgress = adult && beast.sex === 'F' ? bounded(opts.pregnantProgress ?? beast.pregnantProgress, 1) : 0;
  beast.productProgress = adult ? bounded(opts.productProgress ?? beast.productProgress, 1) : 0;
  beast.hunger = bounded(opts.hunger ?? beast.hunger, 100, 100);
  beast.markedForHunt = !beast.tamed && (opts.markedForHunt ?? beast.markedForHunt) === true;
  beast.revengeTimer = !beast.tamed ? bounded(opts.revengeTimer ?? beast.revengeTimer, 24) : 0;
  beast.hostileRevenge = beast.revengeTimer > 0 && (opts.hostileRevenge ?? beast.hostileRevenge) === true;
  if (!beast.hostileRevenge) beast.revengeTimer = 0;
  beast.penMarkerKey = typeof (opts.penMarkerKey ?? beast.penMarkerKey) === 'string'
    ? (opts.penMarkerKey ?? beast.penMarkerKey) : null;
  normalizeStock(beast,opts);
  return beast;
}

function allowed(marker) {
  if (!Array.isArray(marker.allowedSpecies)) return [...PEN_ANIMAL_SPECIES];
  return PEN_ANIMAL_SPECIES.filter(id => marker.allowedSpecies.includes(id));
}

function barrier(tile) {
  const b = tile.building;
  return tile.cliff || tile.isCliff || FORBIDDEN.has(tile.ground) ||
    (complete(b) && (BUILDINGS[b.id]?.blocksAnimals || BUILDINGS[b.id]?.isFence ||
      /(^|_)(wall|gate|door|gatehouse)$/.test(b.id)));
}

// moveEntity 在每个小步检查，野兽也不能跨栏。门人牵引由独立的带领任务处理。
export function blocksAnimalAt(world, beast, tx, ty) {
  const tile = getTile(world, tx, ty, false);
  if (!tile) return true;
  if (complete(tile.building) && BUILDINGS[tile.building.id]?.blocksAnimals) {
    // Exit the current threshold even if a new order arrived mid-crossing.
    return tileKey(beast) !== tx + ',' + ty && journeys.get(beast)?.passing !== tx + ',' + ty;
  }
  return !!(beast.tamed && beast.penMarkerKey && barrier(tile));
}

function floodPen(world, origin, season) {
  const key = origin.x + ',' + origin.y;
  const pen = {
    key, markerKey: key, tx: origin.x, ty: origin.y, marker: origin.building,
    enclosed: true, tiles: [], tileKeys: new Set(), boundary: [], grassTiles: 0,
    troughs: [], troughTiles: [], occupants: [], allowedSpecies: allowed(origin.building),
    nutritionSupply: 0, nutritionDemand: 0,
  };
  const seen = new Set([key]);
  const queue = [origin];
  for (let i = 0; i < queue.length; i++) {
    const t = queue[i];
    pen.tiles.push({ x: t.x, y: t.y, tx: t.x, ty: t.y });
    pen.tileKeys.add(t.x + ',' + t.y);
    if (GRASS.has(t.ground)) pen.grassTiles++;
    if (complete(t.building) && !t.building.hostile && t.building.id === 'feed_trough') {
      pen.troughs.push(t.building);
      pen.troughTiles.push(t);
    }
    for (const [dx, dy] of DIRECTIONS) {
      const x = t.x + dx, y = t.y + dy, k = x + ',' + y;
      if (seen.has(k)) continue;
      seen.add(k);
      const next = getTile(world, x, y, false);
      if (!next) {
        pen.enclosed = false;
      } else if (barrier(next) || (next.building?.id !== 'pen_marker' && isTileSolid(world, x, y))) {
        pen.boundary.push({ x, y, tx: x, ty: y });
      } else if (queue.length >= MAX_PEN_TILES) {
        pen.enclosed = false;
      } else {
        queue.push(next);
      }
    }
  }
  pen.area = pen.tiles.length;
  pen.grassSupply = pen.enclosed ? pen.grassTiles * (GRAZING[season] ?? GRAZING.spring) : 0;
  return pen;
}

function storedFeed(trough) {
  return bounded(trough.feedBuffer, BUILDINGS.feed_trough.feedCapacity);
}

function countOccupants(game, ranch, cache) {
  for (const pen of ranch.pens) {
    pen.occupants.length = 0;
    pen.nutritionDemand = 0;
    pen.nutritionSupply = pen.grassSupply;
    if (pen.enclosed) for (const trough of pen.troughs) pen.nutritionSupply += storedFeed(trough);
  }
  const host = isRanchHost(game);
  for (const b of game.beasts || []) {
    if (!b?.tamed) continue;
    const pen = living(b) && !isRidden(game, b) && !b._siegeDeployed && cache.byTile.get(tileKey(b));
    if (host) b.penMarkerKey = pen?.key ?? null;
    if (!pen) continue;
    pen.occupants.push(b);
    pen.nutritionDemand += nutrition(b,cache.season);
  }
}

export function computePenEnclosures(game, world = worldOf(game)) {
  const ranch = ensureRanchState(game);
  const cache = caches.get(ranch);
  const season = seasonOf(game);
  cache.byMarker.clear();
  cache.byTile.clear();
  cache.boundaryKeys = new Set();
  const shelters=[];
  ranch.pens = [];
  for (const key of world?._buildingCoords ?? []) {
    const comma = key.indexOf(',');
    const tile = getTile(world, Number(key.slice(0, comma)), Number(key.slice(comma + 1)), false);
    const marker = tile?.building;
    if (marker?.id==='beast_pen' && complete(marker) && !marker.hostile) shelters.push(tile);
    if (marker?.id !== 'pen_marker' || !complete(marker) || marker.hostile) continue;
    // 同一片草场的多块牌共用一次结算，避免重复投料和繁殖。
    const shared = cache.byTile.get(key);
    if (shared) {
      cache.byMarker.set(key, shared);
      continue;
    }
    const pen = floodPen(world, tile, season);
    ranch.pens.push(pen);
    cache.byMarker.set(key, pen);
    for (const t of pen.boundary) cache.boundaryKeys.add(t.x + ',' + t.y);
    if (pen.enclosed) for (const k of pen.tileKeys) cache.byTile.set(k, pen);
  }
  for (const pen of ranch.pens) {
    pen.sheltered=shelters.some(t=>Math.hypot(t.x-pen.tx,t.y-pen.ty)<=8);
  }
  Object.assign(cache, { world, season, version: world?._buildingVersion, chunks: world?.chunks?.size,
    indexSize: world?._buildingCoords?.size, terrain: world?._terrainVersion });
  countOccupants(game, ranch, cache);
  return ranch.pens;
}

// 天然边界被采掉时建筑版本不会改变。仅在挖通现有围栏的边界后重新扫描。
export function onPenTerrainCleared(game, world, tile) {
  const cache = caches.get(game.ranch);
  if (cache?.world === world && cache?.boundaryKeys?.has(tile.x + ',' + tile.y)) cache.world = null;
}

function ensurePens(game, world, cache) {
  if (cache.world !== world || cache.season !== seasonOf(game) || cache.version !== world?._buildingVersion ||
      cache.chunks !== world?.chunks?.size || cache.indexSize !== world?._buildingCoords?.size ||
      cache.terrain !== world?._terrainVersion) {
    computePenEnclosures(game, world);
  }
}

export function getPenInfoAt(game, tx, ty) {
  const cache = caches.get(ensureRanchState(game));
  ensurePens(game, worldOf(game), cache);
  const key = tx + ',' + ty;
  return cache.byMarker.get(key) ?? cache.byTile.get(key) ?? null;
}

export function togglePenSpecies(game, tx, ty, speciesId) {
  if (!isRanchHost(game)) return fail('host_only');
  if (!PEN_ANIMAL_SPECIES.includes(speciesId)) return fail('invalid_species');
  const pen = getPenInfoAt(game, tx, ty);
  if (!pen) return fail('no_pen');
  const enabled = !pen.allowedSpecies.includes(speciesId);
  pen.allowedSpecies = enabled ? [...pen.allowedSpecies, speciesId] : pen.allowedSpecies.filter(id => id !== speciesId);
  pen.marker.allowedSpecies = [...pen.allowedSpecies];
  caches.get(game.ranch).ropeCd = 0;
  markTileDirty(worldOf(game), pen.tx, pen.ty);
  return { ok: true, allowed: enabled, allowedSpecies: pen.allowedSpecies };
}

export function setAutoSlaughterLimit(game, speciesId, field, value) {
  if (!isRanchHost(game)) return fail('host_only');
  if (!validSpecies(speciesId)) return fail('invalid_species');
  if (!BUCKETS.includes(field) || !limitOK(value)) return fail('invalid_limit');
  const row = ensureRanchState(game).autoSlaughter[speciesId] ??= {};
  row[field] = value;
  return { ok: true, value };
}

function findBeast(game, ref) {
  if (ref == null) return null;
  return game.beasts?.find(b => b && (b === ref || b.id === ref));
}

function isRidden(game, b) {
  return b.ridden || (b.id != null && game.player?.mountId === b.id);
}

export function toggleMarkForHunt(game, beastOrId) {
  if (!isRanchHost(game)) return fail('host_only');
  const b = findBeast(game, beastOrId);
  if (!living(b) || b.tamed) return fail('not_wild');
  b.markedForHunt = !b.markedForHunt;
  return { ok: true, marked: b.markedForHunt };
}

function removeBeast(game, b) {
  b.hp = 0;
  b.dead = true;
  b.markedForHunt = b.hostileRevenge = false;
  b.revengeTarget = null;
  b.revengeTimer = 0;
  const index = game.beasts.indexOf(b);
  if (index >= 0) game.beasts.splice(index, 1);
  if (b.id != null && game.player?.mountId === b.id) game.player.mountId = null;
  const pen = caches.get(game.ranch)?.byMarker.get(b.penMarkerKey);
  if (pen) {
    const i = pen.occupants.indexOf(b);
    if (i >= 0) {
      pen.occupants.splice(i, 1);
      pen.nutritionDemand = Math.max(0, pen.nutritionDemand - BEAST_SPECIES[b.speciesId ?? b.species].nutritionNeed);
    }
  }
  b.penMarkerKey = null;
}

function resolveCarcassId(sp) {
  if (sp?.carcassType && CARCASS_BUTCHER_YIELDS[sp.carcassType]) return sp.carcassType;
  return 'carcass_medium';
}

function dropCarcassAt(game, b, sp, { directInventory = false } = {}) {
  const carcassId = resolveCarcassId(sp);
  const qty = 1;
  if (!directInventory && Array.isArray(game.lootDrops)) {
    game.lootDrops.push({
      id: `carcass_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      x: b.x,
      y: b.y,
      itemId: carcassId,
      count: qty,
      qty,
      ttl: 360,
      layer: b.layer || game.activeLayer || 'surface',
      isCarcass: true,
      speciesId: b.speciesId ?? b.species,
    });
    const label = ITEMS[carcassId]?.name || '兽尸';
    game.spawnFloat?.(b.x, b.y - 20, `${label}（带回屠宰台）`, '#d6b47c');
    return [[carcassId, qty]];
  }
  const credited = typeof game.addItem === 'function'
    ? game.addItem(carcassId, qty, { ranchLoot: true }) !== false
    : recordProduction(game, { itemId: carcassId, quantity: qty, source: 'legacy' }).ok;
  return credited ? [[carcassId, qty]] : [];
}

export function findCompletedButcherTable(game) {
  const world = worldOf(game);
  if (!world?._buildingCoords) return null;
  for (const key of world._buildingCoords) {
    const split = key.indexOf(',');
    const tx = Number(key.slice(0, split)), ty = Number(key.slice(split + 1));
    const t = getTile(world, tx, ty, false);
    if (t?.building?.id === 'butcher_table' && complete(t.building) && !t.building.isPart && !t.building.isSubTile) {
      return { tile: t, tx, ty };
    }
  }
  return null;
}

export function hasCompletedButcherTable(game) {
  return Boolean(findCompletedButcherTable(game));
}

export function getHeldCarcassSummary(game) {
  const counts = {};
  let total = 0;
  for (const id of CARCASS_IDS) {
    const n = Math.max(0, Math.floor(Number(game?.inv?.[id]) || 0));
    counts[id] = n;
    total += n;
  }
  return { counts, total };
}

export function butcherCarcass(game, carcassId = null, opts = {}) {
  if (!isRanchHost(game)) return fail('host_only');
  const table = opts.bypassTable ? null : findCompletedButcherTable(game);
  if (!opts.bypassTable && !table) return fail('no_butcher_table');
  if (carcassId && !CARCASS_IDS.includes(carcassId)) return fail('no_carcass');
  const chosenId = carcassId || CARCASS_IDS.find(id => game.inv?.[id] >= 1);
  if (!chosenId) return fail('no_carcass');
  if (!(game.inv?.[chosenId] >= 1)) return fail('insufficient_carcass');
  const yields = CARCASS_BUTCHER_YIELDS[chosenId];
  const outputs = Object.entries(yields).map(([itemId, quantity]) => ({ itemId, quantity }));
  // 交互屠宰可用手中兽尸。远程托管的独立账本只导出成品，不触碰房主的行囊或仓位。
  if (game.coreOverhaul && !opts.isolatedWallet) {
    const units = outputs.reduce((n,o) => n + o.quantity,0);
    if (storageRoom(game) + Math.min(1,storedUnits(game,chosenId)) < units) return fail('storage_full');
  }
  const ex = exchangeStock(game, { [chosenId]:1 }, yields);
  if (!ex.ok) return ex;
  if (game.coreOverhaul && !opts.isolatedWallet) reconcilePocketAndStorage(game);
  const ranch = ensureRanchState(game);
  ranch.stats.butchered = (ranch.stats.butchered || 0) + 1;
  const fxX = opts.x ?? (table ? (table.tx + 1) * TILE_SIZE : game.player?.x ?? 0);
  const fxY = opts.y ?? (table ? table.ty * TILE_SIZE : game.player?.y ?? 0);
  const summary = outputs.map(o => `${ITEMS[o.itemId]?.name || o.itemId}×${o.quantity}`).join(' ');
  game.spawnFloat?.(fxX, fxY - 18, `屠宰：${summary}`, '#cfa866');
  game.syncBackpack?.();
  return { ok: true, carcassId: chosenId, outputs: yields };
}

function collectYield(game, b, drops) {
  const loot = [];
  for (const [id, qty] of drops || []) {
    const n = b.ageStage === 'juvenile' ? Math.floor(qty * 0.5) : qty;
    if (n <= 0) continue;
    const credited = typeof game.addItem === 'function'
      ? game.addItem(id, n, { ranchLoot: true }) !== false
      : recordProduction(game, { itemId: id, quantity: n, source: 'legacy' }).ok;
    if (credited) loot.push([id, n]);
  }
  return loot;
}

function enrage(game, beast, attacker) {
  beast.hostileRevenge = true;
  beast.revengeTimer = 24;
  beast.revengeTarget = attacker ?? game.player;
  beast.fleeTimer = beast.eatTimer = 0;
  beast.panicked = false;
  game.spawnFloat?.(beast.x, beast.y - 30, '反扑!', '#dc143c');
}

export function damageWildBeast(game, beast, rawDmg, attacker, opts = {}) {
  if (beast?.tamed) return fail('tamed_protected');
  if (!isRanchHost(game)) return fail('host_only');
  const id = beast?.speciesId ?? beast?.species;
  if (!living(beast) || !validSpecies(id) || !game.beasts?.includes(beast)) return fail('not_wild');
  if (!Number.isFinite(rawDmg) || rawDmg <= 0 || !Number.isFinite(beast.hp)) return fail('invalid_damage');
  const sp = BEAST_SPECIES[id];
  const damage = Math.min(beast.hp, rawDmg);
  beast.hp -= damage;
  beast.hitFlash = 0.16;
  game.spawnFloat?.(beast.x, beast.y - 14, '-' + Math.ceil(damage), '#ff8787');
  if (beast.hp <= 0) {
    removeBeast(game, beast);
    if (opts.predation) {
      const loot = dropCarcassAt(game, beast, sp);
      return { ok: true, killed: true, loot, carcassId: loot[0]?.[0] || null };
    }
    ensureRanchState(game).stats.hunted++;
    const loot = opts.legacyDirectDrops
      ? collectYield(game, beast, sp.huntLoot)
      : dropCarcassAt(game, beast, sp, { directInventory: !!opts.directInventory });
    return { ok: true, killed: true, loot, carcassId: loot[0]?.[0] || null };
  }
  if (!beast.knockedOut && !beast.hostileRevenge) {
    const revenge = !opts.predation && (opts.forceRevenge ?? (Math.random() < sp.revengeChance));
    if (revenge) {
      enrage(game, beast, attacker);
      let alerted = 0;
      for (const other of game.beasts) {
        if (other === beast || !living(other) || other.tamed || other.knockedOut || other.hostileRevenge ||
            (other.speciesId ?? other.species) !== id || Math.hypot(other.x - beast.x, other.y - beast.y) > 180) continue;
        enrage(game, other, attacker);
        if (++alerted === 2) break;
      }
    } else {
      beast.eatTimer = 0;
      beast.fleeTimer = 6;
      beast._fleeFromX = attacker?.x ?? game.player?.x;
      beast._fleeFromY = attacker?.y ?? game.player?.y;
    }
  }
  return { ok: true, killed: false, revenge: !!beast.hostileRevenge };
}

export function slaughterBeast(game, beastOrId, { auto = false, directInventory = false, legacyDirectDrops = false } = {}) {
  if (!isRanchHost(game)) return fail('host_only');
  const b = findBeast(game, beastOrId);
  if (!living(b) || b.tamed !== true || b._siegeDeployed) return fail('not_tamed');
  const id = b.speciesId ?? b.species;
  if (!validSpecies(id)) return fail('invalid_species');
  const sp = BEAST_SPECIES[id];
  removeBeast(game, b);
  ensureRanchState(game).stats.slaughtered++;
  const loot = legacyDirectDrops
    ? collectYield(game, b, sp.slaughterYield ?? sp.huntLoot)
    : dropCarcassAt(game, b, sp, { directInventory: directInventory || auto });
  if (legacyDirectDrops) {
    game.spawnFloat?.(b.x, b.y - 18, auto ? '按限额入库' : '屠宰入库', '#c4ae8c');
  }
  return { ok: true, loot, carcassId: loot[0]?.[0] || null };
}

function enforceLimits(game, ranch) {
  for (const [id, limits] of Object.entries(ranch.autoSlaughter)) {
    if (!validSpecies(id)) continue;
    const groups = { adultM: [], adultF: [], juvenile: [] };
    for (const b of game.beasts || []) {
      if (!living(b) || !b.tamed || b._siegeDeployed || b.speciesId !== id) continue;
      groups[b.ageStage === 'juvenile' ? 'juvenile' : b.sex === 'M' ? 'adultM' : 'adultF'].push(b);
    }
    const priority = b => (isRidden(game,b) ? 4 : 0) + (b.pregnantProgress>0 ? 2 : 0) + (b.rareCoat ? 1 : 0);
    for (const bucket of BUCKETS) {
      const limit = limits?.[bucket], group = groups[bucket];
      if (limit == null || !limitOK(limit) || group.length <= limit) continue;
      group.sort((a, b) => priority(a) - priority(b));
      for (let i = 0; i < group.length - limit; i++) slaughterBeast(game, group[i], { auto: true });
    }
  }
}

function feedPen(game, world, pen, dt) {
  if (!pen.enclosed || !pen.occupants.length) return;
  const deficit = Math.max(0, pen.nutritionDemand - pen.grassSupply);
  let consumption = deficit * dt / DAY_SECONDS;
  for (const tile of pen.troughTiles) {
    const trough = tile.building;
    let buffer = storedFeed(trough);
    if (pen.nutritionSupply < pen.nutritionDemand && buffer + 8 <= BUILDINGS.feed_trough.feedCapacity) {
      const item = storedUnits(game,'hay_bundle') >= 1 ? 'hay_bundle' :
        storedUnits(game,'rice') > Math.max(12,game.kitchen?.reserve || 0) ? 'rice' : null;
      if (item && consumeLedgerStock(game, item, 1).ok) {
        buffer += 8;
        pen.nutritionSupply += 8;
      }
    }
    const spent = Math.min(consumption, buffer);
    consumption -= spent;
    buffer -= spent;
    pen.nutritionSupply -= spent;
    if (buffer !== trough.feedBuffer) {
      trough.feedBuffer = buffer;
      markTileDirty(world, tile);
    }
  }
  const hungerChange = consumption > 0 ? -consumption * DAY_SECONDS / pen.nutritionDemand : 2 * dt;
  for (const b of pen.occupants) {
    b.hunger = bounded(b.hunger + hungerChange, 100);
  }
}

// 旧田园系统也会在跨日帧派发物产。预先结算其中的兽舍，活体一律由下方的生长时钟结算。
function beginProductDay(game, world, dt) {
  const stats = game.stats ??= {};
  const day = (game.day ?? 1) + ((game.timeOfDay ?? 0) + dt * 24 / DAY_SECONDS >= 24 ? 1 : 0);
  if (stats.ranchProductDay >= day && Number.isInteger(stats.ranchProductsToday) &&
      stats.ranchProductsToday >= 0 && stats.ranchProductsToday <= DAILY_LIMIT) return;
  // A save from the daily settlement system may already have paid out today.
  stats.ranchProductsToday=stats.lastPastureDay===day ? DAILY_LIMIT : 0;
  stats.lastPastureDay=stats.ranchProductDay=day;
}

function collectProduct(game,ranch,b,sp,dt,pen) {
  if (!sp.productId || b.hunger<=0 || (sp.penAnimal &&
      (!pen?.enclosed || !pen.allowedSpecies.includes(b.speciesId) || b.hunger<35))) return;
  const plan=harvestPlan(b,sp,sp.penAnimal && !!mateIn(b,pen.occupants));
  if (!plan) return;
  b.productProgress=Math.min(1,b.productProgress+dt/plan.seconds);
  if (b.productProgress<1-1e-9 || game.stats.ranchProductsToday>=DAILY_LIMIT) return;
  if (game.coreOverhaul && storageRoom(game)<1) return;
  const itemId=plan.itemId;
  if (!recordProduction(game,{itemId,quantity:1,source:'legacy'}).ok) return;
  b.productProgress=0;
  b.harvests=(b.harvests || 0)+1;
  game.stats.ranchProductsToday++;
  ranch.stats.productsCollected++;
  (game.stats.pastoralDiscovered ??= {})[itemId]=true;
  if (game.coreOverhaul) reconcilePocketAndStorage(game);
  game.spawnFloat?.(b.x,b.y-18,ITEMS[itemId].name+' +1', itemId===sp.productId ? '#abe6a6' : '#f5db94');
}

function breed(game,ranch,pen,dt) {
  if (!pen.enclosed) return;
  const cap=penCapacity(pen);
  for (const b of pen.occupants) {
    if (b.sex!=='F' || b.ageStage!=='adult' || b.hunger<BREED_FOOD ||
        !pen.allowedSpecies.includes(b.speciesId)) continue;
    if (b.breedRest>0) {
      b.breedRest=Math.max(0,b.breedRest-dt);
      continue;
    }
    if (pen.occupants.length>=cap || game.beasts.length>=80) continue;
    const sp=BEAST_SPECIES[b.speciesId];
    if (!sp?.penAnimal) continue;
    if (!b.pregnantProgress) {
      const sire=mateIn(b,pen.occupants);
      if (!sire) continue;
      b.coverId=sire.id;
      b.coverRare=!!sire.rareCoat;
    }
    b.pregnantProgress=Math.min(1,b.pregnantProgress+dt/gestation(sp));
    if (b.pregnantProgress<1-1e-9) continue;
    const world=worldOf(game);
    const distance=t=>Math.hypot(center(t.x)-b.x,center(t.y)-b.y);
    const empty=pen.tiles.filter(t=>!isTileSolid(world,t.x,t.y) &&
      !pen.occupants.some(a=>coord(a.x)===t.x && coord(a.y)===t.y)).sort((a,c)=>distance(a)-distance(c));
    const count=Math.min(empty.length,cap-pen.occupants.length,80-game.beasts.length,broodSize(b,sp));
    if (!count) continue;
    let rare=false;
    for (let i=0;i<count;i++) {
      const child=createBeast(b.speciesId,center(empty[i].x),center(empty[i].y),true);
      initBeastRanchFields(child,{ageStage:'juvenile',growthProgress:0,penMarkerKey:pen.key,
        damId:b.id,sireId:b.coverId,rareCoat:childCoat(b,i),sex:(herdSeed(b.id)+b.broods+i)%2 ? 'F' : 'M'});
      rare ||= child.rareCoat;
      game.beasts.push(child);
      pen.occupants.push(child);
      pen.nutritionDemand+=nutrition(child,seasonOf(game));
      ranch.stats.bred++;
    }
    b.pregnantProgress=0;
    b.breedRest=sp.breedCycleDays*DAY_SECONDS-gestation(sp);
    b.coverId=null;
    b.nestFed=b.coverRare=false;
    b.broods++;
    const news=(rare ? STRAINS[b.speciesId].name : '')+sp.name+(count>1?' · 双生':' · 添丁');
    game.spawnFloat?.(b.x,b.y-28,news,'#f5db94');
    game.addLog?.(news+'，草料充足可继续成长。','good');
  }
}

export function isRoping(unit) {
  return ropes.has(unit);
}

export function availableForAnimalWork(d, job) {
  if (!living(d) || d.drafted || d.activeOrder || d.moveTarget || d.holdPosition || d._haulCarrying ||
      d.activeZoneTask || d.mentalState?.active || d._siegeDeployed || (d.layer && d.layer !== 'surface') ||
      (d._aiTask && d._aiTask.kind !== 'idle') || (d.maxHp && d.hp < d.maxHp * 0.65)) return false;
  const priorities = d.workPriorities ?? d.jobs;
  return priorities ? priorities[job] > 0 || priorities.haul > 0 : d.job === job || d.job === 'haul';
}

function assignRopes(game, ranch, cache) {
  if (!ranch.pens.some(p => p.enclosed && p.occupants.length < PEN_CAP)) return;
  for (const d of game.disciples ?? []) {
    if (!availableForAnimalWork(d, 'farm') || isRoping(d) || d.state?.startsWith('狩猎')) continue;
    let best = null, distance = TILE_SIZE * 26;
    for (const b of game.beasts || []) {
      if (!living(b) || !b.tamed || b._siegeDeployed || isRidden(game, b) || isRoping(b) ||
          b.returningStock || b.aiMode==='follow' || b.aiMode==='guard' ||
          !BEAST_SPECIES[b.speciesId]?.penAnimal || cache.byMarker.get(b.penMarkerKey)?.allowedSpecies.includes(b.speciesId)) continue;
      const dist = Math.hypot(b.x - d.x, b.y - d.y);
      if (dist >= distance) continue;
      for (const pen of ranch.pens) {
        if (!pen.enclosed || !pen.allowedSpecies.includes(b.speciesId) ||
            pen.occupants.length + cache.jobs.filter(j => j.key === pen.key).length >= PEN_CAP) continue;
        const dest = pen.tiles.find(t => !isTileSolid(cache.world, t.x, t.y));
        if (!dest) continue;
        best = { d, b, key: pen.key, x: (dest.x + 0.5) * TILE_SIZE, y: (dest.y + 0.5) * TILE_SIZE, ttl: 36 };
        distance = dist;
        break;
      }
    }
    if (!best) continue;
    cache.jobs.push(best);
    ropes.set(d, best);
    ropes.set(best.b, best);
  }
}

function stepRopes(game, world, ranch, cache, dt) {
  const surface = !game.activeLayer || game.activeLayer === 'surface';
  cache.ropeCd -= dt;
  if (surface && cache.ropeCd <= 0) {
    cache.ropeCd = 3;
    assignRopes(game, ranch, cache);
  }
  for (let i = cache.jobs.length - 1; i >= 0; i--) {
    const job = cache.jobs[i], { d, b, key, x, y } = job;
    const pen = cache.byMarker.get(key);
    job.ttl -= dt;
    if (surface && job.ttl > 0 && availableForAnimalWork(d, 'farm') && living(b) && b.tamed &&
        !isRidden(game, b) && pen?.enclosed && pen.allowedSpecies.includes(b.speciesId) &&
        pen.tileKeys.has(tileKey(job)) && pen.occupants.length < PEN_CAP && !d.state?.startsWith('激战')) {
      if (!job.leading && Math.hypot(b.x - d.x, b.y - d.y) <= 30) job.leading = true;
      d.state = job.leading ? '牵引入栏' : '前往牵引';
      stepToDuty(game, world, d, job.leading ? x : b.x, job.leading ? y : b.y, Math.min(96, (d.speed || 80) * dt));
      if (!job.leading) continue;
      // 只有随门人带领的牲畜可以随其越过牧栏，途中不再独立寻路。
      b.x = d.x;
      b.y = d.y;
      if (cache.byTile.get(tileKey(b)) !== pen) continue;
      b.homeX = b.x;
      b.homeY = b.y;
      b.penMarkerKey = key;
      game.spawnFloat?.(b.x, b.y - 18, '归栏', '#a3d9af');
    }
    ropes.delete(d);
    ropes.delete(b);
    cache.jobs.splice(i, 1);
  }
}

// 牧群的路径、停留时间和嗅探目标只在本次模拟中存在。读档后按当前围栏重选。
const chores = new WeakMap();
const handMeals = new WeakMap();
const center = v => (v+.5)*TILE_SIZE;
const coord = v => Math.floor(v/TILE_SIZE);
const pointKey = (x,y) => x+','+y;
function herdSeed(id) {
  let h=0;
  for (const c of String(id || '')) h=(Math.imul(h,31)+c.charCodeAt(0))>>>0;
  return h;
}
function sample(h) {
  h.seed=(Math.imul(1664525,h.seed)+1013904223)>>>0;
  return h.seed/4294967296;
}
export function onHandFed(game,b) {
  if (!isRanchHost(game) || !living(b) || !b.tamed || !BEAST_SPECIES[b.speciesId]?.penAnimal) return;
  chores.delete(b);
  handMeals.set(b,2.4);
  if (b.sex==='F' && b.ageStage==='adult' && b.penMarkerKey) b.nestFed=true;
  b._pastureAction='feed';
  b.vx=b.vy=0;
}

// 仅扩展已经加载的可达牧地。沿父指针回走，绕开凹形栅栏，并在地形变化后丢弃旧路线。
function accessibleGround(world,b,pen) {
  const x=coord(b.x), y=coord(b.y);
  const queue=[{x,y,steps:0,parent:null}], seen=new Set([pointKey(x,y)]);
  for(let i=0;i<queue.length;i++) {
    const here=queue[i];
    if (!pen && here.steps>=4) continue;
    for (const [dx,dy] of DIRECTIONS) {
      const tx=here.x+dx, ty=here.y+dy, key=pointKey(tx,ty);
      if (seen.has(key) || (pen && !pen.tileKeys.has(key))) continue;
      seen.add(key);
      const t=getTile(world,tx,ty,false);
      if (!t || barrier(t) || isTileSolid(world,tx,ty)) continue;
      queue.push({x:tx,y:ty,steps:here.steps+1,parent:here});
    }
  }
  return queue;
}

function closestDam(game,pen,b) {
  if (b.ageStage!=='juvenile') return null;
  let best=null, score=Infinity;
  for (const a of pen?.occupants || game.beasts || []) {
    if (!living(a) || !a.tamed || a._siegeDeployed || a.speciesId!==b.speciesId ||
        a.ageStage!=='adult' || a.penMarkerKey!==b.penMarkerKey) continue;
    if (b.damId && b.damId===a.id) return a;
    const d=Math.hypot(a.x-b.x,a.y-b.y)+(a.sex==='F'?0:TILE_SIZE*4);
    if (d<score) { score=d; best=a; }
  }
  return best;
}

function herdPlan(game,world,b,h,pen,night,danger) {
  const mother=closestDam(game,pen,b);
  const infant=mother && Math.hypot(mother.x-b.x,mother.y-b.y)>TILE_SIZE*1.8;
  const hungry=b.hunger<53;
  const duck=b.speciesId==='spirit_duck';
  const winter=seasonOf(game)==='winter';
  const troughs=pen?.troughTiles.filter(t=>complete(t.building) && storedFeed(t.building)>0) || [];
  const rack=troughs.length && (hungry || (winter && sample(h)<.53));
  const rest=night && !hungry && !danger;
  const homeX=Number.isFinite(b.homeX)?b.homeX:b.x, homeY=Number.isFinite(b.homeY)?b.homeY:b.y;
  const far=!pen && Math.hypot(b.x-homeX,b.y-homeY)>TILE_SIZE*5;
  const task=danger?'flee':infant?'follow':rest?'sleep':far?'return':rack?'feed':hungry?'graze':'browse';
  h.path=[];
  h.intent=task;
  h.replan=danger ? .65 : infant ? 1.5 : rest ? 12 : 6;
  h.stall=0;
  const options=accessibleGround(world,b,pen);
  let best=null, high=-Infinity, onGrass=false, byRack=false;
  for(const p of options) {
    const x=center(p.x), y=center(p.y), t=getTile(world,p.x,p.y,false);
    if (!t) continue;
    const grass=!winter && GRASS.has(t.ground) && !t.crop && !t.tilled && !t.building;
    let cost=0;
    for (const a of pen?.occupants || game.beasts || []) {
      if (a!==b && living(a) && (a.x-x)**2+(a.y-y)**2 < 24**2) cost+=3;
    }
    let score=sample(h)-cost;
    let near=false;
    if (danger) {
      score+=Math.hypot(x-danger.x,y-danger.y)/TILE_SIZE-.34*p.steps;
    } else if (infant) {
      score-=Math.abs(Math.hypot(x-mother.x,y-mother.y)/TILE_SIZE-1)*3+.12*p.steps;
    } else if (rest) {
      score+=(grass ? .85 : 0)-p.steps*.46;
      if (mother) score-=Math.hypot(x-mother.x,y-mother.y)/TILE_SIZE;
    } else if (far) {
      score-=Math.hypot(x-homeX,y-homeY)/TILE_SIZE;
    } else if (rack) {
      let distance=Infinity;
      for (const v of troughs) distance=Math.min(distance,Math.hypot(p.x-v.x,p.y-v.y));
      near=distance<=1.5;
      score-=Math.abs(distance-1)*5+.18*p.steps;
    } else {
      score+=(grass ? hungry?5:1.1:0)-.45*Math.abs(p.steps-(hungry?1:2.2));
      if (!pen) score-=.18*Math.hypot(x-homeX,y-homeY)/TILE_SIZE;
      if (duck && !hungry && DIRECTIONS.some(([u,v])=>getTile(world,p.x+u,p.y+v,false)?.ground==='water')) score+=1;
    }
    if (score>high) { best=p; high=score; onGrass=grass; byRack=near; }
  }
  for(let t=best;t?.parent;t=t.parent) h.path.push({x:center(t.x),y:center(t.y)});
  h.done=danger?'watch':rest?'sleep':byRack?'feed':onGrass?'graze':sample(h)<.45?'sniff':'watch';
  h.pause=rest ? 5+sample(h)*8 : danger ? .25 : .9+sample(h)*2;
}

// Orders store only intent. Terrain routes are disposable so reloading or moving a
// fence can never leave an animal following an old path across water or a new wall.
const orders=new Set(['pasture','follow','guard']);
function leader(game,id) {
  if (!id || id===game.multiplayer?.playerId) return game.player;
  const peer=game.multiplayer?.remotePlayers?.find(p=>p.playerId===id);
  if (!peer || peer.layer && peer.layer!=='surface' || peer.downed || peer.hp<=0) return null;
  return {x:peer.targetX ?? peer.x,y:peer.targetY ?? peer.y};
}

export function leadStock(game,payload,ctx={}) {
  if (!isRanchHost(game)) return fail('host_only');
  const b=findBeast(game,payload?.beastId), mode=payload?.mode;
  if (!living(b) || !b.tamed || !BEAST_SPECIES[b.speciesId]?.penAnimal ||
      b._siegeDeployed || isRidden(game,b)) return fail('not_tamed');
  if (!orders.has(mode) || isRoping(b)) return fail('busy');
  const id=ctx.isRemoteGuest ? ctx.actorId : null;
  if (mode==='follow' && (game.activeLayer!=='surface' || !leader(game,id))) return fail('surface_only');
  b.aiMode=mode;
  b.herderId=mode==='follow' ? id : null;
  b.returningStock=mode==='pasture';
  b.homeX=b.x; b.homeY=b.y;
  b.driveBlocked=false;
  journeys.delete(b);
  chores.delete(b);
  return {ok:true,mode};
}
registerNetCommand('ranching:lead',{
  domain:'ranching',syncChannel:'pastoral_artisan',
  validate:(_g,p)=>!!p?.beastId && orders.has(p.mode),executeHost:leadStock,
});

function admits(pen,b) {
  return pen?.enclosed && pen.allowedSpecies.includes(b.speciesId) &&
    (pen.occupants.includes(b) || pen.occupants.length<PEN_CAP);
}

function toPen(world,b,pen,origin) {
  const target=pen.tiles.find(t=>!isTileSolid(world,t.x,t.y));
  if (!target) return null;
  const gates=new Set();
  for (const p of [origin,pen]) {
    for (const t of p?.boundary || []) gates.add(t.x+','+t.y);
  }
  return surfacePath(world,b,{x:center(target.x),y:center(target.y)},{stock:true,gates});
}

function settleStock(game,b,pen) {
  b.homeX=b.x; b.homeY=b.y;
  b.returningStock=false;
  b.driveBlocked=false;
  journeys.delete(b);
  chores.delete(b);
  game.spawnFloat?.(b.x,b.y-18,pen?'归栏':'归山', '#bfe1a8');
}

function drive(game,world,b,dt,move,pen) {
  const follow=b.aiMode==='follow';
  const pens=game.ranch?.pens;
  if (!follow) {
    if (admits(pen,b)) {
      if (b.returningStock || journeys.has(b)) settleStock(game,b,pen);
      return false;
    }
    if (!b.returningStock && !(b.aiMode==='pasture' && pens?.some(p=>admits(p,b)))) return false;
  }
  const goal=follow ? leader(game,b.herderId) : getSafeZoneCenter(world);
  if (!goal) {
    b.aiMode='pasture'; b.returningStock=true; b.herderId=null;
    journeys.delete(b);
    return false;
  }
  const close=Math.hypot(goal.x-b.x,goal.y-b.y)<S_LEAD;
  if (follow && close) {
    b.vx=b.vy=0;
    b._pastureAction='watch';
    b.driveBlocked=false;
    journeys.delete(b);
    return true;
  }
  let state=journeys.get(b);
  if (state) state.cooldown-=dt;
  const lost=state?.pen && !admits(state.pen,b);
  if (!state || lost || state.world!==world || state.version!==world._buildingVersion ||
      (state.cooldown<=0 && (follow || !state.path?.length))) {
    let path=null, destination=null;
    if (follow) {
      path=surfacePath(world,b,goal,{near:1});
    } else {
      const d=p=>Math.hypot(b.x-center(p.tx),b.y-center(p.ty));
      const free=(pens || []).filter(p=>admits(p,b)).sort((a,c)=>d(a)-d(c));
      for (const p of free.slice(0,4)) {
        path=toPen(world,b,p,pen);
        if (path) { destination=p; break; }
      }
      if (!free.length) {
        if (Math.hypot(goal.x-b.x,goal.y-b.y)<5*TILE_SIZE) {
          settleStock(game,b,null);
          return false;
        }
        path=surfacePath(world,b,goal,{stock:true,near:4});
      }
    }
    state={path,world,version:world._buildingVersion,pen:destination,
      cooldown:path?.length ? (follow ? .8 : 3) : 6};
    journeys.set(b,state);
    b.driveBlocked=!path;
    if (!path) game.spawnFloat?.(b.x,b.y-18,'归路受阻','#ecb27e');
  }
  const next=state.path?.at(-1);
  if (!next) {
    b.vx=b.vy=0;
    b._pastureAction='watch';
    return true;
  }
  b._pastureAction=follow ? 'follow' : 'return';
  const x=b.x,y=b.y, dx=next.x-x,dy=next.y-y;
  const len=Math.hypot(dx,dy), step=Math.min(len,Math.max(76,b.speed||0)*dt);
  state.passing=tileKey(next);
  if (len>1) move(world,b,step*dx/len,step*dy/len);
  state.passing=null;
  b.vx=(b.x-x)/dt; b.vy=(b.y-y)/dt;
  if (Math.hypot(next.x-b.x,next.y-b.y)<1.5) state.path.pop();
  else if (Math.abs(b.vx)+Math.abs(b.vy)<1) {
    state.path=null; state.cooldown=.65;
  }
  return true;
}
const S_LEAD=TILE_SIZE*1.65;

export function stepHerdAnimal(game,world,b,dt,move) {
  if (!isRanchHost(game) || !living(b) || !b.tamed || !BEAST_SPECIES[b.speciesId]?.penAnimal ||
      game.activeLayer!=='surface' || b._siegeDeployed || !Number.isFinite(dt) || !(dt>0)) return false;
  if (isRoping(b)) {
    chores.delete(b);
    b._pastureAction='follow';
    return true;
  }
  const chewing=handMeals.get(b);
  if (chewing>0) {
    if (chewing>dt) handMeals.set(b,chewing-dt);
    else handMeals.delete(b);
    b.vx=b.vy=0;
    b._pastureAction='feed';
    return true;
  }
  const cache=caches.get(game.ranch);
  const pen=cache?.byTile.get(tileKey(b)) || null;
  if (drive(game,world,b,dt,move,pen)) return true;
  let h=chores.get(b);
  if (!h || h.world!==world || h.pen!==pen?.key || h.version!==world._buildingVersion) {
    h={world,pen:pen?.key,version:world._buildingVersion,path:[],pause:0,replan:0,scan:0,seed:herdSeed(b.id)};
    chores.set(b,h);
  }
  const night=game.timeOfDay>=21 || game.timeOfDay<5;
  if ((h.scan-=dt)<=0) {
    h.scan=.38+sample(h)*.18;
    const enemies=game.enemies?.surface || [];
    const danger=enemies.find(e=>living(e) && (e.x-b.x)**2+(e.y-b.y)**2 < (TILE_SIZE*3.5)**2);
    if (!!danger!==!!h.danger) h.replan=0;
    h.danger=danger ? {x:danger.x,y:danger.y} : null;
  }
  h.replan-=dt;
  if (h.replan<=0 || h.night!==night || h.hungry!==(b.hunger<53) || (!h.path.length && h.pause<=0)) {
    h.night=night; h.hungry=b.hunger<53;
    herdPlan(game,world,b,h,pen,night,h.danger);
  }
  const goal=h.path.at(-1);
  if (!goal) {
    b._pastureAction=h.done;
    b.vx=b.vy=0;
    h.pause-=dt;
    if (h.danger) b.facing=Math.atan2(h.danger.y-b.y,h.danger.x-b.x);
    return true;
  }
  b._pastureAction=h.intent==='sleep' || h.intent==='feed' || h.intent==='graze' ? 'walk' : h.intent;
  const x=b.x, y=b.y;
  const dx=goal.x-x, dy=goal.y-y, dist=Math.hypot(dx,dy);
  const pace=(Number(b.speed)||50)*(h.danger ? .92 : h.intent==='follow' ? .52 : .32);
  const step=Math.min(pace*dt,dist);
  if (dist>1) move(world,b,dx/dist*step,dy/dist*step);
  b.vx=(b.x-x)/dt; b.vy=(b.y-y)/dt;
  if (Math.hypot(goal.x-b.x,goal.y-b.y)<1.5) h.path.pop();
  else if (Math.hypot(b.vx,b.vy)<1) {
    h.stall+=dt;
    if (h.stall>.42) h.replan=0;
  } else h.stall=0;
  return true;
}

export function updateRanching(game, dt) {
  if (!isRanchHost(game) || !Number.isFinite(dt) || dt <= 0) return;
  const ranch = ensureRanchState(game), cache = caches.get(ranch);
  const world = worldOf(game);
  ensurePens(game, world, cache);
  for (const b of game.beasts || []) {
    if (b && (!b.sex || !b.ageStage || !Number.isFinite(b.hunger))) initBeastRanchFields(b);
  }
  if (cache.jobs.length || ranch.pens.length) stepRopes(game, world, ranch, cache, dt);
  countOccupants(game, ranch, cache);
  for (const pen of ranch.pens) feedPen(game, world, pen, dt);
  beginProductDay(game, world, dt);
  for (const b of game.beasts || []) {
    if (!living(b) || b._siegeDeployed) continue;
    const sp = BEAST_SPECIES[b.speciesId];
    if (!sp) continue;
    if (b.tamed && sp.penAnimal && !b.penMarkerKey) {
      const t = world && getTile(world, Math.floor(b.x / TILE_SIZE), Math.floor(b.y / TILE_SIZE), false);
      const grazing = cache.season !== 'winter' && GRASS.has(t?.ground);
      b.hunger = bounded(b.hunger + (grazing ? 2 : -1) * dt, 100);
    }
    if (b.ageStage === 'juvenile') {
      if (sp.penAnimal && (!b.penMarkerKey || b.hunger<35)) continue;
      const warmth=cache.byMarker.get(b.penMarkerKey)?.sheltered ? 1.25 : 1;
      b.growthProgress = Math.min(1, b.growthProgress + dt * warmth / rearing(sp));
      if (b.growthProgress >= 1 - 1e-9) {
        b.ageStage = 'adult';
        b.growthProgress = 1;
        game.spawnFloat?.(b.x, b.y - 18, '长成', '#e6d39c');
      }
      continue;
    }
    if (b.tamed) collectProduct(game,ranch,b,sp,dt,cache.byMarker.get(b.penMarkerKey));
  }
  for (const pen of ranch.pens) breed(game, ranch, pen, dt);
  cache.slaughterCd -= dt;
  if (cache.slaughterCd <= 1e-9) {
    cache.slaughterCd = 4;
    enforceLimits(game, ranch);
  }
  // 空闲工匠门人自动在屠宰台分解库存兽尸
  cache.butcherCd = (cache.butcherCd ?? 6) - dt;
  if (cache.butcherCd <= 1e-9) {
    cache.butcherCd = 6;
    const carcassId = CARCASS_IDS.find(id => storedUnits(game,id) > 0);
    if (carcassId) {
      const table = findCompletedButcherTable(game);
      const worker = table && (game.disciples || []).find(d => availableForAnimalWork(d, 'craft') || availableForAnimalWork(d, 'haul'));
      if (table && worker) {
        butcherCarcass(game, carcassId, { x: (table.tx + 1) * TILE_SIZE, y: table.ty * TILE_SIZE });
      }
    }
  }
}
