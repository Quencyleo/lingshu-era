// Surface pastoral simulation. All times are simulation seconds. Only the host
// mutates tiles or stock, and all spatial queries stay inside loaded chunks.
import {
  ARTISAN_MACHINE_RULES, CROPS, GEODE_LOOT_TABLES, ITEMS, PASTORAL_BUILDINGS,
  PASTORAL_DISH_BUFFS, REALMS, RECIPES, SEASONS, SEASONAL_FISH_POOL, SEASONAL_FORAGE_POOL, TILE_SIZE,
} from './config.js';
import { consumeLedgerStock, ensureEconomyState, recordProduction } from './farmEconomy.js';
import { forEachBuildingTile, getTile, getRoomAtTile, markTileDirty } from './world.js';

import { hasSimulationAuthority as host, registerNetCommand } from './coreRegistry.js';
import {
  applyMealCultBuff, canPocketAccept, isPlayerNearStorage, reconcilePocketAndStorage,
  settleFieldSpend, storedUnits, storageRoom,
} from './coreOverhaul.js';
import {
  ARTISAN_BUILDING_IDS, completed, isArtisanBuilding, resolveArtisanRecipe, machineAt, inReach,
  dispatchOrders, connection, pollen, blossoms, lineOf, routeJob, closeJob, canClaim, retiredBatch,
} from './orchardWorks.js';
export { ARTISAN_BUILDING_IDS, isArtisanBuilding, resolveArtisanRecipe };
const surface = game => game?.worlds?.surface ?? game?.world;
const fail = reason => ({ ok: false, reason });
const validId = (table, id) => typeof id === 'string' && Object.hasOwn(table, id);
const idOf = value => value?.id ?? value;
const seasonId = season => Number.isInteger(season) ? SEASONS[season]?.id : idOf(season);
const weatherId = weather => typeof weather === 'string' ? weather :
  weather?.id ?? (weather?.rain > 0 ? 'rain' : weather?.snow > 0 ? 'snow' : 'clear');
const EPS = 1e-9;

// Use the real inventory and ledger, deferring syncBackpack until machine
// state, discoveries and claim flags are committed. No callback mid-transfer.
function ledgerView(game) {
  return { inv: game.inv ??= {}, day: game.day, farmEconomy: ensureEconomyState(game) };
}

// The v5 validator only admits CROPS as farm lots and RECIPES outputs as
// crafted lots. Keep other gains in the ledger as unverified stock, with
// their origin in the batch id. Never grant them contract eligibility.
const recipeOutputs = new Set(RECIPES.flatMap(r => Object.keys(r.out || {})));
function produce(tx, itemId, quantity, source, quality = 'normal') {
  if (source !== 'geode') {
    const batch = recordProduction(tx, { itemId, quantity, source, quality });
    if (batch.reason !== 'invalid_batch') return batch;
    // Prefer the requested provenance as soon as the ledger supports it.
    const unsupported = (source === 'farm' && !Object.hasOwn(CROPS, itemId)) ||
      (source === 'crafted' && !recipeOutputs.has(itemId));
    if (!unsupported) return batch;
  }
  const batchId = `pastoral:${source}:${itemId}:${quality}:${tx.farmEconomy.nextBatch}`;
  return recordProduction(tx, { itemId, quantity, source: 'legacy', batchId });
}

export const SPRINKLER_RADII = Object.freeze({
  sprinkler_basic: 'cross', sprinkler_quality: 1, sprinkler_jade: 2,
});

// Absolute [x, y] pairs, excluding the sprinkler itself.
export function getSprinklerCoveredCoords(tx, ty, buildingId) {
  if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty) || !validId(SPRINKLER_RADII, buildingId)) return [];
  const pattern = SPRINKLER_RADII[buildingId];
  const radius = pattern === 'cross' ? 1 : pattern;
  const coords = [];
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if ((!dx && !dy) || (pattern === 'cross' && dx && dy)) continue;
      coords.push([tx + dx, ty + dy]);
    }
  }
  return coords;
}

export const SPRINKLER_INTERVAL_SEC = 6;

export function updateSprinklersAndScarecrows(game, dt, { forceDawn = false } = {}) {
  const world = surface(game);
  if (!host(game) || !world || !Number.isFinite(dt) || dt < 0) return 0;
  // A save in the middle of a watering interval must not postpone the next pulse.
  const clock = game.farm ?? game;
  const elapsed = (clock.sprinklerElapsed ?? 0) + dt;
  const pulses = Math.floor((elapsed + EPS) / SPRINKLER_INTERVAL_SEC);
  clock.sprinklerElapsed = forceDawn ? 0 : Math.max(0, elapsed - pulses * SPRINKLER_INTERVAL_SEC);
  if (!forceDawn && !pulses) return 0;
  let watered = 0;
  forEachBuildingTile(world, tile => {
    const b = tile.building;
    if (!completed(b) || !validId(SPRINKLER_RADII, b.id)) return;
    for (const [x, y] of getSprinklerCoveredCoords(tile.x, tile.y, b.id)) {
      const plot = getTile(world, x, y, false);
      if (!plot || (!plot.tilled && !plot.crop)) continue;
      plot.watered = true;
      plot.moisture = Math.max(plot.moisture || 0, 0.92);
      // Leave lastMoisture alone. A drained row protects its previous sample.
      markTileDirty(world, plot);
      watered++;
    }
    b.lastWaterPulseAt = game.elapsed ?? simSeconds(game);
    markTileDirty(world, tile);
  });
  return watered;
}

// Chebyshev distance. Wards do not stack and removing one takes effect at once.
export function getScarecrowYieldBonus(world, tx, ty) {
  if (!world || world._buildingCoords?.size === 0 || !Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) return 0;
  const r = PASTORAL_BUILDINGS.scarecrow_ward.wardRadius;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = tx + dx, y = ty + dy;
      if (world._buildingCoords && !world._buildingCoords.has(x + ',' + y)) continue;
      const b = getTile(world, x, y, false)?.building;
      if (b?.id === 'scarecrow_ward' && completed(b)) return 0.12;
    }
  }
  return 0;
}

const GRADES = ['normal', 'silver', 'gold'];

// 手投只取自己的随身原料；接仓排单只取仓货。客机材料已经在独立钱包中托管。
export function loadArtisanMachine(game, tx, ty, inputItemId, opts = {}) {
  if (!host(game)) return fail('host_only');
  const world = surface(game), tile=machineAt(world,tx,ty);
  if (!tile) return fail('invalid_machine');
  const b=tile.building, row=lineOf(game,tile);
  if (b.artisan?.inputId || b.artisan?.ready || (row?.plan && !opts.toStore)) return fail('machine_busy');
  if (!row && Object.keys(game.orchardWorks?.lines||{}).length>=128) return fail('limit');
  const recipe=resolveArtisanRecipe(b.id,inputItemId,opts.mix);
  if (!recipe) return fail('invalid_input');
  if (recipe.flower && !blossoms(world,tile).has(recipe.flower)) return fail('no_flower');
  if (opts.toStore) {
    if (opts.remote || !connection(game,tile,opts.nodes)) return fail('no_warehouse');
    if (storedUnits(game,inputItemId)<=0) return fail('insufficient_stock');
  } else if (!opts.remote && game.coreOverhaul) {
    reconcilePocketAndStorage(game);
    if (!(game.coreOverhaul.pocket[inputItemId]>0)) return fail('insufficient_stock');
  }
  const spent = consumeLedgerStock(ledgerView(game), inputItemId, 1);
  if (!spent.ok) return spent;
  const lot = spent.batches[0];
  const grade = GRADES.indexOf(lot.quality) + (recipe.qualityBoost ? 1 : 0);
  const quality = GRADES[Math.min(2, Math.max(grade, GRADES.indexOf(recipe.minQuality)))];
  const { outputId, outputCount, duration } = recipe;
  b.artisan = {
    inputId: inputItemId, outputId, outputCount, progress: 0, duration, ready: false, quality,
    inputSource: lot.source,
  };
  if (!opts.toStore && !opts.remote && game.coreOverhaul) game.coreOverhaul.pocket[inputItemId]--;
  if (!opts.remote && game.coreOverhaul) reconcilePocketAndStorage(game);
  routeJob(game,tile,opts);
  markTileDirty(world, tile);
  game.syncBackpack?.();
  return { ok: true, outputId, outputCount, duration, quality, seconds:artisanSeconds(world,b.id,tx,ty,duration) };
}

function passiveActive(game, rules) {
  if (rules.activeSeasons) return rules.activeSeasons.includes(seasonId(game.seasonIdx ?? game.season ?? 0));
  return rules.weatherTriggers.includes(weatherId(game.weather ?? game.farm?.weather));
}

// Accumulate work, not wall time. A leak or repair changes only the
// remaining part of a batch, including one restored from a save.
export function artisanSeconds(world,id,x,y,duration) {
  return Math.round(10*Math.max(0,duration)/cellarRate(world,id,x,y))/10;
}
function cellarRate(world, id, x, y) {
  if (id !== 'artisan_keg') return 1;
  const room = getRoomAtTile(world, x, y);
  return room?.specialty === 'cellar' ? 1 + room.prodBonus : 1;
}

export function updateArtisanMachines(game, dt) {
  const world = surface(game);
  if (!host(game) || !world || !Number.isFinite(dt) || dt <= 0) return 0;
  let finished = 0;
  dispatchOrders(game,loadArtisanMachine,collectArtisanMachine);
  forEachBuildingTile(world, tile => {
    const b = tile.building;
    if (!completed(b) || !isArtisanBuilding(b.id) || b.artisan?.ready) return;
    const rules = ARTISAN_MACHINE_RULES[b.id];
    let job = b.artisan;
    if (rules.passive) {
      const hive=b.id==='bee_house';
      if (!passiveActive(game,rules) && !(hive && pollen(game,tile).active)) return;
      if (!job?.outputId) {
        job = b.artisan = {
          inputId: null, outputId: rules.out ?? pollen(game,tile).item,
          outputCount: rules.qty ?? 1, progress: 0, duration: rules.cycleSec, ready: false, quality: 'normal',
        };
      }
    } else if (!job?.inputId) return;
    if (!Number.isFinite(job.progress) || job.progress < 0 || !Number.isFinite(job.duration) || job.duration <= 0) return;
    job.progress = Math.min(job.duration, job.progress + dt * cellarRate(world, b.id, tile.x, tile.y));
    if (job.progress + EPS >= job.duration) {
      // Flowers can appear or be harvested mid-cycle. Sample again at completion.
      if (b.id==='bee_house') {
        const apiary=pollen(game,tile);
        job.outputId=apiary.item;
        job.quality=apiary.quality;
      }
      job.progress = job.duration;
      job.ready = true;
      finished++;
    }
    markTileDirty(world, tile);
  });
  // 完成这一刻就交货。补下一批时进度为零，本步绝不会重复推进时间。
  if (finished) dispatchOrders(game,loadArtisanMachine,collectArtisanMachine);
  return finished;
}

// Revalidate saved jobs against the machine catalog before issuing any stock.
function validResult(id, job) {
  if (!GRADES.includes(job.quality) || job.progress !== job.duration) return false;
  const rule = ARTISAN_MACHINE_RULES[id];
  if (rule.passive) {
    const outputs = rule.out ? [rule.out] : [rule.defaultOut, rule.flowerOut];
    return !job.inputId && outputs.includes(job.outputId) && job.outputCount === (rule.qty ?? 1) &&
      job.duration === rule.cycleSec;
  }
  const old=retiredBatch(id,job.inputId);
  if (old && job.outputId===old.out && job.outputCount===1 && job.duration===old.duration) return true;
  const recipe = resolveArtisanRecipe(id, job.inputId, id==='seed_extractor' && job.duration!==rule.cycleSec);
  return recipe && recipe.outputId === job.outputId && recipe.outputCount === job.outputCount &&
    recipe.duration === job.duration;
}

// 手投酒直接封坛。原酒仍在工位内，不能先入袋再扣一份更便宜的酒。
export function caskChoice(game,tile,actorId,remote=false) {
  const b=tile?.building,job=b?.artisan;
  if (b?.id!=='artisan_keg' || !job?.ready || job.outputCount!==1 || !validResult(b.id,job)) return null;
  const recipe=resolveArtisanRecipe(b.id,job.outputId);
  if (recipe?.outputId!=='artisan_aged_wine') return null;
  const row=lineOf(game,tile);
  if (row?.plan || row?.toStore || !canClaim(game,tile,actorId,remote)) return null;
  if (row?.owner && row.owner!==(actorId||game.multiplayer?.playerId||'local') &&
      (remote || row.owner!=='local')) return null;
  return {
    inputId:job.outputId,outputId:recipe.outputId,outputCount:recipe.outputCount,
    quality:GRADES[Math.min(2,GRADES.indexOf(job.quality)+(recipe.qualityBoost?1:0))],
    duration:recipe.duration,seconds:artisanSeconds(surface(game),b.id,tile.x,tile.y,recipe.duration)
  };
}

registerNetCommand('artisan:seal',{
  domain:'artisan',syncChannel:'pastoral_artisan',rateLimitMs:180,
  executeHost(game,p,ctx) {
    if (!host(game)) return fail('host_only');
    const world=surface(game), t=machineAt(world,p?.tx,p?.ty);
    if (!t || !inReach(game,t,ctx?.actorId)) return fail('out_of_range');
    const job=t.building.artisan;
    if (!job?.ready || job.outputId!==p.expect) return fail('stale');
    const next=caskChoice(game,t,ctx?.actorId,!!ctx?.isRemoteGuest);
    if (!next) return fail('reserved');
    const {seconds,...batch}=next;
    t.building.artisan={...batch,progress:0,ready:false,inputSource:'crafted'};
    routeJob(game,t,{actorId:ctx?.actorId});
    markTileDirty(world,t);
    game.notifyTileMutation?.(t.x,t.y,t,{layer:'surface'});
    return {ok:true,...next};
  }
},{source:'artisanMachines'});

export function collectArtisanMachine(game, tx, ty, opts = {}) {
  if (!host(game)) return fail('host_only');
  const world = surface(game);
  const tile = machineAt(world, tx, ty);
  if (!tile) return fail('invalid_machine');
  const b = tile.building, job = b.artisan;
  if (!job?.ready) return fail('not_ready');
  if (!validResult(b.id, job)) return fail('invalid_output');
  const { outputId: itemId, outputCount: count, quality } = job;
  if (!canClaim(game,tile,opts.actorId,opts.remote)) return fail('reserved');
  const row=lineOf(game,tile);
  if (row?.plan?.bin && !opts.delivered) return fail('reserved');
  const transfer=opts.toStore || row?.toStore || (row?.owner && row.owner!=='local' && row.owner!==(opts.actorId||game.multiplayer?.playerId||'local'));
  if (transfer) {
    if (opts.remote || !connection(game,tile,opts.nodes)) return fail('no_warehouse');
    if (game.coreOverhaul) {
      reconcilePocketAndStorage(game);
      if (storageRoom(game)<count) return fail('warehouse_full');
    }
  } else if (!opts.remote && game.coreOverhaul && canPocketAccept(game,itemId,count).acceptedQty!==count) {
    return fail('pack_full');
  }
  // As in exchangeStock, purchased materials cannot become verified contract stock.
  const source = job.inputSource === 'market' ? 'market' : 'crafted';
  const result = produce(ledgerView(game), itemId, count, source, quality);
  if (!result.ok) return result;
  b.artisan = null;
  closeJob(game,tile);
  if (!opts.remote && game.coreOverhaul) {
    const pack=game.coreOverhaul.pocket;
    if (!transfer) pack[itemId]=(pack[itemId]||0)+count;
    reconcilePocketAndStorage(game);
  }
  markTileDirty(world, tile);
  game.syncBackpack?.();
  return { ok: true, itemId, count, quality, toStore:!!transfer };
}

const HINTS = {
  artisan_keg: '鲜果、时蔬、谷物、灵茶、蜂蜜或酒',
  artisan_jar: '鲜果、时蔬、山珍或灵鱼珍籽',
  artisan_press: '禽蛋、鲜乳、灵绒、松露、蓝莓、紫茄或冬梅',
  seed_extractor: '任意可播种作物的收成',
  bee_house: '花田可提升蜜质，冬季仅在五格内有冬梅盛开时采蜜',
  lightning_collector: '灵雨或雷暴时自动蓄电',
};
const LABELS = { idle: '待投料', working: '加工中', ready: '可收取', dormant: '休眠中' };

export function getArtisanMachineStatus(game, tx, ty) {
  const b = machineAt(surface(game), tx, ty)?.building;
  if (!b) return null;
  const job = b.artisan, rules = ARTISAN_MACHINE_RULES[b.id];
  const dormant = rules.passive && !passiveActive(game, rules) &&
    !(b.id==='bee_house' && pollen(game,{x:tx,y:ty}).active);
  const working = job?.outputId || rules.passive;
  const state = job?.ready ? 'ready' : dormant ? 'dormant' : working ? 'working' : 'idle';
  const duration = job?.duration ?? (rules.passive ? rules.cycleSec : 0);
  const elapsed = job?.progress ?? 0;
  const outputId = b.id==='bee_house' && !job?.ready ? pollen(game,{x:tx,y:ty}).item :
    job?.outputId ?? rules.defaultOut ?? rules.out;
  return {
    rate:cellarRate(surface(game),b.id,tx,ty),
    state, label: LABELS[state], inputName: ITEMS[job?.inputId]?.name ?? '',
    outputName: ITEMS[outputId]?.name ?? '', progress: duration ? Math.min(1, elapsed / duration) : 0,
    remainingSec: Math.max(0, duration - elapsed) / cellarRate(surface(game), b.id, tx, ty), acceptedHint: HINTS[b.id],
  };
}

// Stable per world and claim. A failed claim or save reload never rerolls loot.
function rollFor(seed, key, index) {
  let n = (seed | 0) ^ Math.imul(index, 0x9e3779b1);
  for (let i = 0; i < key.length; i++) n = Math.imul(n ^ key.charCodeAt(i), 16777619);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function weighted(pool, rng) {
  if (!pool?.length) return null;
  const total = pool.reduce((sum, row) => sum + row.weight, 0);
  let pick = Math.min(1, Math.max(0, rng())) * total;
  for (const row of pool) {
    pick -= row.weight;
    if (pick < 0) return row;
  }
  return pool[pool.length - 1];
}

export function crackGeode(game, geodeId) {
  if (!host(game)) return fail('host_only');
  if (!validId(GEODE_LOOT_TABLES, geodeId)) return fail('invalid_geode');
  const index = game.stats?.geodesCracked ?? 0;
  const roll = () => rollFor(surface(game)?.seed ?? game.seed, geodeId, index);
  const { itemId, qty: count } = weighted(GEODE_LOOT_TABLES[geodeId], roll);
  const tx = ledgerView(game);
  // Like exchangeStock, defer observers and undo the debit if the credit
  // fails (e.g. integer overflow). Raw minerals aren't recipe outputs.
  const before = tx.inv[geodeId];
  const ledger = tx.farmEconomy.ledger.map(lot => ({ ...lot }));
  const spent = consumeLedgerStock(tx, geodeId, 1);
  if (!spent.ok) return spent;
  const gain = produce(tx, itemId, count, 'geode');
  if (!gain.ok) {
    tx.inv[geodeId] = before;
    tx.farmEconomy.ledger = ledger;
    return gain;
  }
  const stats = game.stats ??= {};
  stats.geodesCracked = index + 1;
  (stats.pastoralDiscovered ??= {})[itemId] = true;
  game.syncBackpack?.();
  return { ok: true, geodeId, itemId, count, isRare: ITEMS[itemId].cat === 'relic' };
}

// Each day has one bounded payout, including after a long sleep or a reload.
// Pens rotate through the ranch stock even without a matching beast species.
const PEN_GOODS = ['spirit_egg', 'duck_egg', 'spirit_milk', 'goat_milk', 'spirit_wool', 'wild_truffle', 'rabbit_foot'];
const BEAST_GOODS = {
  armored_ox: 'spirit_milk', spirit_stag: 'goat_milk', azure_phoenix: 'spirit_egg',
  thunder_tiger: 'spirit_wool', xuanwu: 'duck_egg', mecha_qilin: 'wild_truffle',
};
const DAILY_LIMIT = 12;

export function updatePastureAnimalProducts(game, dt) {
  if (!host(game) || !Number.isFinite(dt) || dt <= 0) return 0;
  // Timed stock production owns live ranches. Legacy farm-only callers still settle
  // once per day, and empty shelters cannot generate goods.
  if (game.ranch?.version === 1 || !game.beasts?.some(b=>b?.tamed && !b.dead && b.hp>0 && !b.away && !b.onExpedition)) return 0;
  const day = game.day ?? 1;
  if (!Number.isSafeInteger(day) || day < 1 || game.stats?.lastPastureDay >= day) return 0;
  const stats = game.stats ??= {};
  stats.lastPastureDay = day;
  const yields = new Map();
  let count = 0;
  function add(itemId) {
    yields.set(itemId, (yields.get(itemId) ?? 0) + 1);
    count++;
  }
  for (const beast of game.beasts || []) {
    if (count >= DAILY_LIMIT) break;
    if (!beast?.tamed || beast.dead || beast.hp <= 0 || beast.away || beast.onExpedition) continue;
    add(validId(BEAST_GOODS, beast.speciesId) ? BEAST_GOODS[beast.speciesId] : PEN_GOODS[(day + count) % PEN_GOODS.length]);
  }
  let pen = 0;
  forEachBuildingTile(surface(game), tile => {
    if (count < DAILY_LIMIT && tile.building.id === 'beast_pen' && completed(tile.building)) {
      add(PEN_GOODS[(day - 1 + pen++) % PEN_GOODS.length]);
    }
  });
  if (!count) return 0;
  const tx = ledgerView(game);
  let produced = 0;
  for (const [id, qty] of yields) {
    if (produce(tx, id, qty, 'farm').ok) produced += qty;
  }
  if (produced) game.syncBackpack?.();
  return produced;
}

// Return item ids. The current catalog gates fish by weather, with no hour restrictions.
export function rollSeasonalFish(season, weather, timeOfDay, rng = Math.random) {
  const pool = SEASONAL_FISH_POOL[seasonId(season)];
  if (!Array.isArray(pool)) return null;
  const sky = weatherId(weather);
  const wet = sky === 'storm' || sky === 'thunder' ? 'rain' : sky;
  const choices = pool.filter(row => !row.weather || row.weather === 'any' || row.weather === wet);
  return weighted(choices, rng)?.id ?? null;
}

export function rollSeasonalForage(season, rng = Math.random) {
  const pool = SEASONAL_FORAGE_POOL[seasonId(season)];
  return Array.isArray(pool) ? weighted(pool, rng)?.id ?? null : null;
}

// Farm ticks survive schema-v5 reloads and stop during pause. Standalone
// callers can supply elapsed seconds without creating a farm.
function simSeconds(game) {
  if (Number.isFinite(game.farm?.ticks)) return game.farm.ticks * 0.5 + (game.farm.accumulator ?? 0);
  return game.elapsed ?? (((game.day ?? 1) - 1) * 24 + (game.timeOfDay ?? 0)) * 4;
}

function liveBuffs(game) {
  const buffs = game?.player?.pastoralBuffs;
  if (!Array.isArray(buffs)) return [];
  const now = simSeconds(game);
  return buffs.filter(buff => buff?.expiresAt > now && validId(PASTORAL_DISH_BUFFS, buff.id));
}

const bonus = mult => Math.round(((mult ?? 1) - 1) * 1000) / 1000;

// 仙膳由本人结算。客机在权威回执时才按本人的剩余气血判定，不取房主或影子钱包的数值。
export function dishBlock(game, id) {
  if (!validId(PASTORAL_DISH_BUFFS, id)) return 'invalid_dish';
  const p = game.player;
  if (!p || p.downed || p.hp <= 0) return 'incapacitated';
  if (id !== 'artisan_aged_wine') return null;
  const wine = liveBuffs(game).find(b=>b.id === id);
  return wine ? (wine.spent ? 'wine_cooling' : 'wine_active') : null;
}

const percent = fraction => Number((100 * fraction).toFixed(1)) + '%';
const luckCrit = value => value * .2;
const rescueInterval = 45;
const wineRecovery = 120;
const strongestModifiers = ['combatDmgMult','atkSpeedMult','maxHpBonus','qiRegenBonus','forageYieldMult'];
const effectText = new Map();

// 客机与存档均只用菜谱编号认效果。曾经入档的旧配方可直接补齐属性。
export function dishEffectText(id) {
  if (!validId(PASTORAL_DISH_BUFFS, id)) return '';
  if (effectText.has(id)) return effectText.get(id);
  const b = PASTORAL_DISH_BUFFS[id];
  const parts = [];
  if (id === 'artisan_aged_wine') parts.push('抵挡致命战击一次');
  if (b.combatDmgMult) parts.push('伤害 +' + percent(b.combatDmgMult - 1));
  if (b.atkSpeedMult) parts.push('攻速 +' + percent(b.atkSpeedMult - 1));
  if (b.defBonus) parts.push('防御 +' + b.defBonus);
  if (b.maxHpBonus) parts.push('气血上限 +' + b.maxHpBonus);
  if (b.qiRegenBonus) parts.push('每秒回气 +' + b.qiRegenBonus);
  if (b.luckBonus) parts.push('暴击 +' + percent(luckCrit(b.luckBonus)));
  if (b.speedMult) parts.push('移速 +' + percent(b.speedMult - 1));
  if (b.warmth) parts.push('御寒');
  if (b.mineSpeedMult) parts.push('采矿 +' + percent(b.mineSpeedMult - 1));
  if (b.farmSpeedMult) parts.push('耕作 +' + percent(b.farmSpeedMult - 1));
  if (b.farmYieldMult) parts.push('产量 +' + percent(b.farmYieldMult - 1));
  if (b.forageYieldMult) parts.push('时令采集率 +' + percent(b.forageYieldMult - 1));
  if (b.fishingBonus) parts.push('垂钓 +' + percent(b.fishingBonus));
  if (b.cultMult) parts.push('食补修为 ×' + b.cultMult);
  const text = parts.join(' · ');
  effectText.set(id,text);
  return text;
}

export function dishReadout(game, id) {
  if (!validId(PASTORAL_DISH_BUFFS, id)) return null;
  const def = PASTORAL_DISH_BUFFS[id];
  const now = simSeconds(game);
  const active = liveBuffs(game).find(b => b.id === id);
  const remaining = active ? Math.ceil(active.expiresAt - now) : 0;
  const rescueWait = def.rescueHeal ? Math.max(0, Math.ceil((game.player?.mealRescueUntil || 0) - now)) : 0;
  const rescueReady = !!(def.rescueHeal && !rescueWait && game.player?.hp > 0 &&
    game.player.hp <= game.player.maxHp * .30 && !game.player.downed);
  const pending = game._netAuthority?.pendingRpcs;
  let blocked = dishBlock(game, id);
  if (!blocked && pending?.size) for (const req of pending.values()) {
    if (req.cmdId === 'artisan:consume_dish' && req.payload?.itemId === id) blocked = 'dish_pending';
  }
  const status = blocked === 'wine_cooling' ? '酒力未退 ' + remaining + '秒'
    : blocked === 'wine_active' ? '续命在身 ' + remaining + '秒'
    : blocked === 'dish_pending' ? '正在品尝'
    : blocked === 'incapacitated' ? '倒地无法进食'
    : rescueWait ? '急救还需 ' + rescueWait + '秒'
    : rescueReady ? '可急救 · 护身2秒'
    : remaining && ITEMS[id].cult ? '续用不叠修为 '+remaining+'秒'
    : remaining ? '生效中 ' + remaining + '秒' : '';
  return { remaining, rescueReady, rescueWait, blocked, status, duration:def.durationSec,
    description:dishEffectText(id) + ' · ' + def.durationSec + '秒' +
      (ITEMS[id].cult && !remaining ? ' · 修为+'+ITEMS[id].cult : '') };
}

export function emergencyMeal(game, id, before) {
  const p = game.player, fraction = PASTORAL_DISH_BUFFS[id]?.rescueHeal;
  if (!fraction || !(before > 0 && before <= p.maxHp * .30) || p.downed) return false;
  const now = simSeconds(game);
  if (p.mealRescueUntil > now) return false;
  p.mealRescueUntil = now + rescueInterval;
  p.hp = Math.min(p.maxHp, Math.max(p.hp, before + Math.ceil(p.maxHp * fraction)));
  p.invuln = Math.max(p.invuln || 0, 2);
  game.spawnFloat?.(p.x, p.y - 42, '急救 +'+Math.round(p.hp-before)+' · 护身2秒', '#9bffb0');
  return true;
}

// 只在护山阵、减伤和个人盾全部结算之后尝试。无自动饮酒，不拦饥饿或主动撤离。
export function avertLethalStrike(game, damage) {
  const p = game.player;
  if (!p || p.downed || !(p.hp > 0 && damage >= p.hp && p.maxHp > 0)) return false;
  const wine = liveBuffs(game).find(b=>b.id === 'artisan_aged_wine');
  if (!wine || wine.spent) return false;
  wine.spent = true;
  wine.name = '酒力未退';
  wine.expiresAt = simSeconds(game) + wineRecovery;
  p.hp = Math.ceil(p.maxHp / 4);
  p.invuln = Math.max(p.invuln || 0, 2);
  game.spawnParticles?.(p.x, p.y, '#f9d178', 16);
  game.spawnFloat?.(p.x, p.y - 26, '窖藏续命 · 护身2秒', '#ffe19c');
  game.addLog?.('百岁窖藏仙酿挡下致命一击，保住 '+p.hp+' 气血。酒力120秒后消退。','gold');
  game.ui?.updateHud?.();
  return true;
}

const dishStats = ['hp','qi','hunger','sanity','cult'];

function applyServing(game, id, amounts, escrow, shared) {
  const p = game.player, before = p.hp, def = PASTORAL_DISH_BUFFS[id];
  const caps = { hunger:p.maxHunger ?? 100, hp:p.maxHp ?? 100, qi:p.maxQi ?? 100, sanity:p.maxSanity ?? 100 };
  for (const [stat, max] of Object.entries(caps)) {
    if (amounts[stat]) p[stat] = Math.min(max, (p[stat] ?? 0) + amounts[stat]);
  }
  // 同一道仙膳可再用于急救，增益期间不重复领修为。远端回执传入原值，由食用者检查自身增益。
  const prior = escrow ? [] : liveBuffs(game);
  const space = !escrow && REALMS[p.realm] ? (REALMS[p.realm+1] ? Math.max(0,REALMS[p.realm].reqCult-(p.cult||0)) : 0) : Infinity;
  const cultivation = prior.some(b=>b.id===id) ? 0 : Math.min(space,amounts.cult || 0);
  if (cultivation) p.cult = (p.cult ?? 0) + cultivation;
  if (shared && id === 'dish_lavish_feast') {
    for (const d of game.disciples || []) {
      if (!d || d.dead || d.hp <= 0 || d.away || d.onExpedition || (d.layer || 'surface') !== (game.activeLayer || 'surface')) continue;
      if (Math.hypot(d.x - p.x, d.y - p.y) <= TILE_SIZE * 8) d.mood = Math.min(100, (d.mood ?? 80) + 15);
    }
  }
  const buff = {
    ...def, speedMult: def.speedMult ?? 1, farmBonus: bonus(def.farmSpeedMult) + bonus(def.farmYieldMult),
    mineBonus: bonus(def.mineSpeedMult), fishBonus: def.fishingBonus ?? 0, defBonus: def.defBonus ?? 0,
    expiresAt: simSeconds(game) + def.durationSec,
  };
  p.pastoralBuffs = prior.filter(b => b.id !== id);
  p.pastoralBuffs.push(buff);
  if (!escrow && game.coreOverhaul) {
    reconcilePocketAndStorage(game);
    applyMealCultBuff(game, id);
  }
  const rescued = !escrow && emergencyMeal(game, id, before);
  game.syncBackpack?.();
  return { ok:true, itemId:id, buff, rescued, cultivation };
}

// 房主只在隔离的托管钱包结算来客。随身份额和救急冷却由实际食用者处理。
export function consumePastoralDish(game, itemId, escrow = false) {
  if (!host(game)) return fail('host_only');
  if (!game.player || !validId(PASTORAL_DISH_BUFFS, itemId)) return fail('invalid_dish');
  const blocked = !escrow && dishBlock(game,itemId);
  if (blocked) return fail(blocked);
  const field = !escrow && game.coreOverhaul && !isPlayerNearStorage(game).ok;
  const before = game.inv?.[itemId] || 0;
  const carried = field ? Math.min(before, game.coreOverhaul.pocket?.[itemId] || 0) : 0;
  if (field && carried < 1) return fail(before ? 'in_storage' : 'insufficient_stock');
  const spent = consumeLedgerStock(ledgerView(game), itemId, 1);
  if (!spent.ok) return spent;
  if (field) settleFieldSpend(game, itemId, before, carried);
  return applyServing(game, itemId, ITEMS[itemId], escrow, true);
}

// 在提交托管之前校验回执。倒地或品类不符时仍可以原批次退回。
export function dishReceiptError(game, id, result) {
  const blocked = dishBlock(game,id);
  if (blocked) return blocked;
  if (result?.itemId !== id || result.buff?.id !== id || !result.statDeltas ||
      dishStats.some(stat => (result.statDeltas[stat] ?? 0) !== (ITEMS[id][stat] ?? 0))) return 'invalid_dish_receipt';
  return null;
}

export function applyDishReceipt(game, result) {
  if (host(game) || !result?.ok || dishReceiptError(game, result.itemId, result)) return;
  const applied = applyServing(game, result.itemId, result.statDeltas, false, false);
  result.buff = applied.buff;
  result.rescued = applied.rescued;
  result.cultivation = applied.cultivation;
  game.ui?.updateHud?.();
}

export function getActivePastoralBuffModifiers(game) {
  const mods = { speedMult: 1, farmBonus: 0, mineBonus: 0, fishBonus: 0, defBonus: 0 };
  for (const buff of liveBuffs(game)) {
    const def = PASTORAL_DISH_BUFFS[buff.id];
    mods.speedMult *= def.speedMult ?? 1;
    mods.farmBonus += bonus(def.farmSpeedMult) + bonus(def.farmYieldMult);
    mods.mineBonus += bonus(def.mineSpeedMult);
    mods.fishBonus += def.fishingBonus ?? 0;
    mods.defBonus += def.defBonus ?? 0;
    // 旧版的移速、耕作等仍依各自规则叠加。新增战斗属性同类取强，单菜刷新不叠层。
    for (const key of strongestModifiers) {
      if (def[key]) mods[key] = Math.max(mods[key] || 0, def[key]);
    }
    if (def.luckBonus) mods.critBonus = Math.max(mods.critBonus || 0, luckCrit(def.luckBonus));
    if (def.warmth) mods.warmth = true;
  }
  return mods;
}

// Keep growth and yield effects distinct in the farm simulator. Use the same
// reproducible fractional yield for the forecast and the eventual claim.
export function getPastoralFarmEffects(game) {
  let speedMult = 1, yieldBonus = 0;
  for (const buff of liveBuffs(game)) {
    const def = PASTORAL_DISH_BUFFS[buff.id];
    speedMult *= def.farmSpeedMult ?? 1;
    yieldBonus += bonus(def.farmYieldMult);
  }
  const world = surface(game);
  return {
    speedMult,
    extraYield(plot, base) {
      const ward = getScarecrowYieldBonus(world, plot.x, plot.y) ? 1 : 0;
      if (!yieldBonus) return ward;
      const extra = base * yieldBonus;
      const roll = rollFor(world?.seed, plot.x + ',' + plot.y, plot.cycleId);
      return ward + Math.floor(extra) + (roll < extra % 1 ? 1 : 0);
    },
  };
}
