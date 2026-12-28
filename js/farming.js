import { operatingSite } from './frontierSites.js';
// Spirit Spring simulation. In a surface world each plot IS the indexed tile.
// Without a world, farm.plots is a dictionary of the same tile records. Use
// "x,y" or "surface:x,y" for commands. Time is in simulation seconds.
import { CROPS, ERAS, ITEMS, SEASONS, TILE_SIZE, WEATHERS } from './config.js';
import { storedUnits, storageRoom, accessibleUnits, isPlayerNearStorage, reconcilePocketAndStorage } from './coreOverhaul.js';
import { hasSimulationAuthority as host } from './coreRegistry.js';
import { forEachTilledTile, getRoomAtTile, getTile, markTileDirty } from './world.js';
import {
  consumeLedgerStock, ensureEconomyState, expireContracts, generateDailyOffers, processShippingBin, recordProduction,
} from './farmEconomy.js';
import { getFusionStatModifiers, isBundleComplete, isStewarding, RICE_FLOOR } from './sandboxFusion.js';
import {
  getPastoralFarmEffects, SPRINKLER_INTERVAL_SEC, updateArtisanMachines,
  updatePastureAnimalProducts, updateSprinklersAndScarecrows,
} from './artisanMachines.js';

const STEP = 0.5;
const EPS = 1e-9;
const WET = 0.45;
const ESTABLISH = 12;
const GRACE = 6;
const TIMER_COST = 180;
const NEED = {
  rice: 0.60, lingzhi: 0.50, cyberwheat: 0.40, icelotus: 0.65,
  bloodginseng: 0.35, peach_fruit: 0.45, star_flower: 0.40, quantum_shroom: 0.50,
};
for (const [id, { cropGroup }] of Object.entries(CROPS)) {
  NEED[id] ??= cropGroup === 'fruit' ? 0.55 : ['root', 'grain', 'flower'].includes(cropGroup) ? 0.40 : WET;
}
const FERT_TYPES = { fertilizer: 'basic', fert_speed: 'speed', fert_quality: 'quality', fert_retain: 'retain' };
const VALID_FERT_TYPES = new Set(Object.values(FERT_TYPES));
const GRADES = ['normal', 'silver', 'gold'];
const VALUE = { normal: 1, silver: 1.35, gold: 1.75 };
const owners = new WeakMap();
const tileCache = new WeakMap();
const positive = n => Number.isSafeInteger(n) && n > 0;
const nonnegative = n => Number.isFinite(n) && n >= 0;
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const validRow = r => Number.isSafeInteger(r) || (typeof r === 'string' && r.length > 0 && r.length <= 80);
const known = id => typeof id === 'string' && Object.hasOwn(CROPS, id);
const clamp = n => Math.min(1, Math.max(0, n));
const fail = reason => ({ ok: false, reason });
const surface = game => game.worlds?.surface;
const rowOf = p => p.rowId ?? p.y ?? 0;
const seasonOf = game => SEASONS[game.seasonIdx] ??
  SEASONS.find(s => s.id === (game.season?.id ?? game.season)) ?? SEASONS[0];
const totalTime = id => id === 'rice' || id === 'lingzhi' ? 24 : CROPS[id].growTime;
const drying = c => c.id === 'lingzhi' && c.growth >= ESTABLISH && c.growth < c.maxGrowth;

function inSeason(def, season, plot, world) {
  return !season || def.seasons.includes(season) || def.allSeason || plot.allSeason ||
    plot.indoors || plot.indoor || plot.greenhouse || plot.overheadMountain ||
    !!getRoomAtTile(world, plot.x, plot.y)?.sheltered;
}

export function createFarmState() {
  return {
    version: 1, accumulator: 0, ticks: 0, plots: Object.create(null),
    sluiceTarget: null, drainedRows: [], autoDrain: false,
    timerUnlocked: false, pendingSwitch: null, tutorialPlanted: false,
    weather: { ...WEATHERS[0] }, weatherTimer: null,
  };
}

function weatherOf(game, farm) {
  const w = game.weather ?? farm.weather;
  if (typeof w === 'string') return WEATHERS.find(v => v.id === w) ?? { id: w, rain: 0 };
  return w.id ? w : { ...w, id: w.rain > 0 ? 'rain' : 'clear' };
}

function visit(game, farm, fn) {
  const world = surface(game);
  if (!world) {
    for (const key in farm.plots) fn(farm.plots[key], key);
    return;
  }
  // Loaded surface tiles are mutated in place. A world rebuild replaces the
  // Set. Compare every key too, including remove/add pairs of equal size.
  const index = world._tilledCoords;
  if (!world.isInfinite || !index) return forEachTilledTile(world, fn);
  let cached = tileCache.get(index);
  if (!cached) tileCache.set(index, cached = []);
  let i = 0;
  for (const key of index) {
    let entry = cached[i];
    if (entry?.key !== key) {
      const split = key.indexOf(',');
      const tile = getTile(world, Number(key.slice(0, split)), Number(key.slice(split + 1)), false);
      if (!tile) continue;
      cached[i] = entry = { key, tile };
    }
    if (entry.tile.tilled || entry.tile.crop) fn(entry.tile);
    i++;
  }
  cached.length = i;
}

function lookup(game, farm, key) {
  if (typeof key !== 'string') return null;
  const local = key.startsWith('surface:') ? key.slice(8) : key;
  const world = surface(game);
  if (!world) return farm.plots[local] ?? farm.plots[key];
  if (!/^-?\d+,-?\d+$/.test(local)) return null;
  const [x, y] = local.split(',').map(Number);
  return getTile(world, x, y, false);
}

// Extend only the untouched, pre-watered starting patch. Never clear a
// resource, a structure or a player's existing field to make room.
function prepareSpring(game) {
  const w = surface(game);
  if (!w?.isInfinite || (game.day ?? 1) !== 1 || game.stats?.cropsPlanted ||
      w._tilledCoords?.size !== 4 || !Number.isInteger(w.spawnX) || !Number.isInteger(w.spawnY)) return;
  const at = (dx, dy) => getTile(w, w.spawnX + dx, w.spawnY + dy, false);
  const starter = [at(2, 2), at(3, 2), at(2, 3), at(3, 3)];
  if (!starter.every(p => p?.tilled && p.watered && !p.crop)) return;
  for (const dx of [4, 1]) {
    const pair = [at(dx, 2), at(dx, 3)];
    if (!pair.every(p => p?.ground === 'grass' && !p.building && !p.buildingPartOf &&
        !p.resource && !p.rock && !p.ruin && !p.landmark && !p.isCourtyard && !p.crop)) continue;
    for (const p of [...starter, ...pair]) {
      p.tilled = p.watered = true;
      p.moisture = 0.75;
      markTileDirty(w, p);
    }
    break;
  }
}

function stage(c) {
  if (c.growth >= c.maxGrowth) return 'ripe';
  return c.id !== 'lingzhi' ? 'growing' : drying(c) ? 'drying' : 'establishing';
}

// Old crops used a different time scale. Convert their completion fraction
// once. The renderer continues to read crop.growth / crop.maxGrowth.
function prepare(p) {
  if (!p || (!p.tilled && !p.crop)) return false;
  p.tilled = true;
  p.moisture = Number.isFinite(p.moisture) ? clamp(p.moisture) : p.watered ? 0.75 : 0;
  p.watered = p.moisture >= WET;
  if (!Number.isFinite(p.lastMoisture)) p.lastMoisture = p.moisture;
  if (!positive(p.cycleId)) p.cycleId = positive(p.crop?.cycleId) ? p.crop.cycleId : 1;
  if (!GRADES.includes(p.soilQuality)) p.soilQuality = 'normal';
  const c = p.crop;
  if (!c) return true;
  if (!known(c.id)) return false;
  const max = totalTime(c.id);
  if (!nonnegative(c.growth)) c.growth = 0;
  if (c.maxGrowth !== max) {
    if (Number.isFinite(c.maxGrowth) && c.maxGrowth > 0) c.growth = max * clamp(c.growth / c.maxGrowth);
    c.maxGrowth = max;
  }
  c.growth = Math.min(c.growth, max);
  c.cycleId = p.cycleId;
  if (!nonnegative(c.dryStress)) c.dryStress = 0;
  if (!nonnegative(c.excessWet)) c.excessWet = 0;
  c.stage = stage(c);
  if (!GRADES.includes(c.quality)) c.quality = quality(p, c);
  return true;
}

export function ensureFarmState(game) {
  const farm = game.farm ??= createFarmState();
  if (owners.get(farm) !== game) {
    owners.set(farm, game);
    if (host(game)) {
      prepareSpring(game);
      visit(game, farm, prepare);
      farm.weather = { ...weatherOf(game, farm) };
      farm.weatherTimer = game.weatherTimer ?? null;
    }
  }
  return farm;
}

function growthRate(id, season, mult, hasPastoralBundle = false) {
  const name = season?.id ?? season;
  if (name && !CROPS[id].seasons.includes(name)) return mult * (hasPastoralBundle ? 0.80 : 0.45);
  // The opening pair use the explicit spring timings, without the old
  // seasonal speedup. Other varieties retain their catalog season bonus.
  return id === 'rice' || id === 'lingzhi' ? mult : mult * (season?.cropMult ?? 1);
}

function lockedRow(game) {
  const world = surface(game);
  return world?.humbleStart && game.day === 1 && !game.stats?.cropsHarvested ? world.spawnY + 3 : null;
}

export function getFarmContext(game) {
  const farm = ensureFarmState(game);
  const season = seasonOf(game);
  const weather = weatherOf(game, farm);
  const tech = game.hasTech?.('agriculture') ?? game.unlockedTechs?.includes('agriculture');
  const policy = game.hasPolicy?.('farming_first') ?? game.activePolicies?.includes('farming_first');
  const festival = game.festivalBuff?.day === game.day ? game.festivalBuff?.cropMult : 1;
  const fusionCropMult = getFusionStatModifiers(game).cropGrowthMult || 1;
  const hasPastoralBundle = isBundleComplete(game, 'pastoral');
  const pastoral = getPastoralFarmEffects(game);
  const growthMult = (1 + (ERAS[game.era]?.cropBonus ?? 0)) * (tech ? 1.15 : 1) *
    (policy ? 1.35 : 1) * (Number.isFinite(festival) && festival > 0 ? festival : 1) * fusionCropMult * pastoral.speedMult;
  const rates = Object.create(null);
  for (const id in CROPS) rates[id] = growthRate(id, season, growthMult, hasPastoralBundle);
  const stags = (game.beasts || []).filter(b => b?.tamed && b.hp > 0 && b.speciesId === 'spirit_stag');
  return {
    season, weather, rain: clamp(weather.rain ?? (weather.id === 'rain' ? 1 : 0)),
    canal: operatingSite(game,'canal') ? {x:surface(game).spawnX,y:surface(game).spawnY} : null,
    growthMult, rates, stags, extraYield: pastoral.extraYield, inv: game.inv, host: host(game), accumulator: farm.accumulator,
    sluiceTarget: farm.sluiceTarget, drainedRows: farm.drainedRows,
    autoDrain: farm.autoDrain, pendingSwitch: farm.pendingSwitch, timerCost: TIMER_COST,
    lockedRow: lockedRow(game),
  };
}

// The caller selects and spends the seed, then writes { id, growth: 0 } to
// tile.crop and syncs the world index. Planting does not add water.
export function canPlant(plot, seedId, context = {}) {
  if (context.host === false || !plot?.tilled || plot.crop || plot.building || plot.buildingPartOf ||
      plot.rock || plot.resource || plot.ruin || (context.lockedRow != null && rowOf(plot) === context.lockedRow) ||
      typeof seedId !== 'string' || !Object.hasOwn(ITEMS, seedId)) return false;
  const id = ITEMS[seedId].crop;
  const season = context.season?.id ?? context.season;
  return known(id) && inSeason(CROPS[id], season, plot, context.world) &&
    (!context.inv || context.inv[seedId] >= 1);
}

const cropSeeds = new Map(Object.entries(ITEMS).filter(([, def]) => def.crop).map(([id, def]) => [def.crop, id]));

// 分区与普通耕地共用。选址不改地、不复制种子；真正落种前再核销一次。
// 托管且无稻种时，用两份余粮就地留种，不产生可重复领取的额外背包物品。
export function discipleSeed(game, plot, cropId, till = false) {
  if (!plot || !host(game) || (game.tutorialDone === false && !(game.tutorialStep >= 1))) return null;
  const seed = cropSeeds.get(cropId);
  if (!seed) return null;
  const stock = storedUnits(game,seed);
  const grain=storedUnits(game,'rice');
  const floor=Math.max(RICE_FLOOR, game.kitchen?.reserve || 0);
  const limit=Math.max(floor+4, game.kitchen?.grainGoal || 16);
  const policy=['save','winter'].includes(game.kitchen?.seeding);
  const saving = stock===0 && cropId==='rice' && grain>=floor+2 &&
    (policy ? grain<limit : isStewarding(game));
  if (!saving && stock < 1) return null;
  const candidate = till && !plot.tilled ? { ...plot, tilled: true } : plot;
  if (!canPlant(candidate, seed, { season: seasonOf(game), world: surface(game), lockedRow: lockedRow(game) })) return null;
  return saving ? 'rice' : seed;
}

// 未划区的田才遵守伙房轮作。冬季用麦种，不替换玩家指定的作物。
// 标准营地的第一畦留给掌门练习。首收、次日或明确划区后交还正常调度。
export function trainingPlot(game,t) {
  const w=surface(game);
  return !!w && game.day===1 && !(game.stats?.cropsHarvested>0) && t?.x===w.spawnX+2 && t.y===w.spawnY+2;
}
export function householdCrop(game) {
  if (game.kitchen?.seeding==='manual') return null;
  return game.kitchen?.seeding==='winter' && seasonOf(game).id==='winter' ? 'cyberwheat' : 'rice';
}

// 门人按各作物的停长线补水。保护排水行，不把结芝后正在干燥的九叶芝反复浇湿。
export function needsIrrigation(plot) {
  const c=plot?.crop;
  if (!c || plot.draining || c.stage==='ripe' || c.growth>=c.maxGrowth || drying(c)) return false;
  const moisture=Number.isFinite(plot.moisture) ? plot.moisture : plot.watered ? .75 : 0;
  return moisture < Math.max(WET,(NEED[c.id]??WET)+.055);
}

export function harvestFits(game,plot,room) {
  const c=plot?.crop;
  if (!c || !known(c.id) || !(c.growth>=c.maxGrowth)) return false;
  if (!game.coreOverhaul) return true;
  room ??= storageRoom(game);
  if (room>=CROPS[c.id].yieldMax+2) return true;
  return room>=yieldFor(plot,c,getPastoralFarmEffects(game).extraYield);
}

// 核销时不回调界面。先完成一块田的原子变动，再交还给背包、联机或教程观察者。
function spendIngredient(game,item,n,hand,remote) {
  const wallet={inv:game.inv,day:game.day,farmEconomy:ensureEconomyState(game)};
  const pocket=game.coreOverhaul?.pocket;
  const carry=hand && !remote && pocket && (storedUnits(game,item)<n || !isPlayerNearStorage(game).ok);
  if (carry && !(pocket[item]>=n)) return false;
  if (!consumeLedgerStock(wallet,item,n).ok) return false;
  if (carry) pocket[item]-=n;
  return true;
}
function plantFromWallet(game,tile,cropId,item,n,hand=false,remote=false) {
  if (!spendIngredient(game,item,n,hand,remote)) return false;
  if (!Number.isFinite(tile.moisture)) tile.moisture = tile.watered ? .75 : 0;
  tile.tilled = true;
  const cycleId = positive(tile.cycleId) ? tile.cycleId : 1;
  tile.cycleId = cycleId;
  tile.crop = { id: cropId, growth: 0, maxGrowth: totalTime(cropId), cycleId };
  markTileDirty(surface(game), tile);
  if (hand && !remote && game.stats) game.stats.cropsPlanted = (game.stats.cropsPlanted || 0) + 1;
  if (!remote && game.coreOverhaul) reconcilePocketAndStorage(game);
  if (!remote) game.syncBackpack?.();
  if (item === 'rice') game.addLog?.('内务 · 留灵稻两份，续种一畦', 'note');
  return true;
}
export function sowByDisciple(game, tile, cropId, till = false) {
  const world = surface(game);
  if (!world || !tile || getTile(world,tile.x,tile.y,false)!==tile) return false;
  const item=discipleSeed(game,tile,cropId,till);
  return !!item && plantFromWallet(game,tile,cropId,item,item==='rice'?2:1);
}
const arable=new Set(['grass','rich_loam','jungle_moss','swamp_mud','savanna','desert_sand','red_sandstone',
  'taiga_floor','beach_sand','tundra','mountain','volcanic_ash','cursed','reclaimed_land']);
export const canTill=t=>t && arable.has(t.ground) && !t.tilled && !t.crop && !t.building && !t.buildingPartOf &&
  !t.ruin && !t.rock && !t.resource;

export function tendSoil(game,tile,mode,offsets) {
  if (!host(game)) return fail('host_only');
  const w=surface(game), water=mode==='water';
  if (!w || !tile || getTile(w,tile.x,tile.y,false)!==tile || (water ? !tile.tilled : mode!=='till' || !canTill(tile))) {
    return fail('invalid_plot');
  }
  let affected=0;
  for(const [dx,dy] of offsets) {
    const t=getTile(w,tile.x+dx,tile.y+dy,false);
    if (water) {
      if (!t?.tilled) continue;
      t.moisture=Math.min(1,Math.max(Number(t.moisture)||0,.78));
      t.watered=true;
    } else {
      if (!canTill(t)) continue;
      t.tilled=true;
      t.moisture=['rich_loam','jungle_moss','swamp_mud'].includes(t.ground) ? .35 : 0;
      t.watered=false;
    }
    t.lastMoisture=t.moisture;
    markTileDirty(w,t);
    game.notifyTileMutation?.(t.x,t.y,t,{layer:'surface'});
    affected++;
  }
  return affected ? {ok:true,affected,mode} : fail('invalid_plot');
}

export function sowByHand(game,tile,seed,remote=false) {
  if (!host(game)) return fail('host_only');
  const world=surface(game);
  if (!world || !tile || getTile(world,tile.x,tile.y,false)!==tile || !tile.tilled || tile.crop) return fail('invalid_plot');
  if (!canPlant(tile,seed,{season:seasonOf(game),world})) return fail('cannot_plant');
  if (!remote && accessibleUnits(game,seed)<1) return fail('insufficient_stock');
  const cropId=ITEMS[seed].crop;
  if (!plantFromWallet(game,tile,cropId,seed,1,true,remote)) return fail('insufficient_stock');
  return {ok:true,cropId,cycleId:tile.cycleId};
}

function divert(farm, rowId, drain) {
  const protectedRows = new Set(farm.drainedRows);
  if (drain) {
    protectedRows.add(rowId);
    if (farm.sluiceTarget === rowId) farm.sluiceTarget = null;
  } else {
    if (farm.sluiceTarget != null) protectedRows.add(farm.sluiceTarget);
    protectedRows.delete(rowId);
    farm.sluiceTarget = rowId;
  }
  farm.drainedRows = [...protectedRows];
}

// null closes the gate. {drain:true} protects just this row. {autoDrain:true}
// closes the active row on establishment. From day two, an explicit buyTimer
// purchases the permanent upgrade. {delay:seconds} queues one replacement.
export function setSluiceTarget(farm, rowId, options = {}) {
  const game = owners.get(farm) ?? (farm?.version === 1 ? null : farm);
  if (game && !host(game)) return fail('host_only');
  if (game) farm = ensureFarmState(game);
  if (!farm || !object(options) || (rowId !== null && !validRow(rowId)) ||
      (options.drain && rowId === null) || (options.autoDrain != null && typeof options.autoDrain !== 'boolean')) {
    return fail('invalid_sluice');
  }
  const delay = options.delay ?? 0;
  if (!nonnegative(delay) || !Number.isSafeInteger(Math.ceil(delay / STEP))) return fail('invalid_delay');
  if (options.buyTimer === true && !farm.timerUnlocked) {
    if (!game || !(game.day >= 2) || !Number.isSafeInteger(game.inv?.credits) ||
        game.inv.credits < TIMER_COST) return fail('timer_unavailable');
    game.inv.credits -= TIMER_COST;
    farm.timerUnlocked = true;
  }
  if (delay && !farm.timerUnlocked) return fail('timer_locked');
  const drain = options.drain === true;
  if (delay) {
    farm.pendingSwitch = { rowId, drain, ticks: Math.ceil(delay / STEP) };
  } else {
    farm.pendingSwitch = null;
    divert(farm, rowId, drain);
  }
  if (options.autoDrain != null) farm.autoDrain = options.autoDrain;
  return { ok: true, sluiceTarget: farm.sluiceTarget, autoDrain: farm.autoDrain };
}

function stagNearby(p, stags) {
  if (!stags?.length) return false;
  const x = (p.x + 0.5) * TILE_SIZE, y = (p.y + 0.5) * TILE_SIZE;
  for (const b of stags) if ((b.x - x) ** 2 + (b.y - y) ** 2 <= 140 ** 2) return true;
  return false;
}

function quality(p, c) {
  // Fertility buys tolerance to short dry spells. It never masks waterlogging.
  const stressed = c.dryStress - Math.max(0, GRADES.indexOf(p.soilQuality)) * 4;
  const dryGrade = stressed > 10 ? 0 : stressed > 3 ? 1 : 2;
  const wetGrade = c.excessWet >= 12 ? 0 : c.excessWet > GRACE ? 1 : 2;
  return GRADES[Math.min(wetGrade, dryGrade + (p.fertType === 'quality' ? 1 : 0))];
}

export function getPlotQualityGrade(plot) {
  const c = plot?.crop;
  if (c && GRADES.includes(c.quality)) return c.quality;
  if (c) return quality(plot, { dryStress: c.dryStress ?? 0, excessWet: c.excessWet ?? 0 });
  return GRADES.includes(plot?.soilQuality) ? plot.soilQuality : 'normal';
}

function explain(p) {
  const c = p.crop;
  const reason = [];
  if (p.fertType === 'speed') reason.push('速生催芽肥使生长加快25%');
  if (p.fertType === 'quality') reason.push('上品蕴灵肥可抵消一档缺水造成的降级');
  if (p.fertType === 'retain') reason.push('锁水玉壤肥使水分蒸发减半');
  if (p.soilQuality !== 'normal') reason.push('草木灰肥增加耐旱时间' + GRADES.indexOf(p.soilQuality) * 4 + '秒');
  if (!c) return reason.length ? reason.join('，') + '。' : '空田可施草木灰肥，每级增加四秒耐旱时间。';
  if (c.dryStress > 0) reason.push('缺水停长' + c.dryStress + '秒');
  if (c.excessWet > GRACE) reason.push('结芝后积水' + c.excessWet + '秒，超过六秒宽限');
  if (c.quality === 'gold') reason.push(c.id === 'lingzhi' && c.stage === 'ripe' ? '排水及时，足干十二秒' : '水分适宜');
  if (c.quality === 'normal' && c.excessWet >= 12) reason.push('药性降低，仍可收成');
  return reason.length ? reason.join('，') + '。' : '保留原有收成品级。';
}

function yieldFor(p, c, extraYield) {
  const def = CROPS[c.id];
  const base = c.id === 'rice' ? 2 : c.id === 'lingzhi' ? 1 :
    Math.min(def.yieldMax, def.yieldMin + GRADES.indexOf(c.quality));
  return base + (extraYield?.(p, base) ?? 0);
}

// 伙房和农艺台采用与田间结算相同的基础时长、分级产量，不预支守田加成。
export function cropBaseline(id) {
  if (!known(id)) return null;
  return {
    seconds:totalTime(id),
    min:yieldFor(null,{id,quality:'normal'}),
    max:yieldFor(null,{id,quality:'gold'}),
  };
}

// Integrate a single fixed interval. Count only time wholly inside a valid
// moisture band. The last simulated sample defeats stray worker/animal writes
// on a drained row. Rain remains a real risk on exposed soil.
function advance(p, ctx) {
  const c = p.crop;
  const row = rowOf(p);
  const finish = c && drying(c);
  const protectedRow = ctx.drainedRows?.includes(row) || (ctx.autoDrain && finish);
  const open = !protectedRow && row != null && row === ctx.sluiceTarget;
  const canal = !!ctx.canal && c && !finish && p.moisture<.62 &&
    (p.x-ctx.canal.x)**2+(p.y-ctx.canal.y)**2<=100;
  const irrigated = open || (!protectedRow && (p.spiritInfused || canal));
  const before = protectedRow && Number.isFinite(p.lastMoisture) ? p.lastMoisture : p.moisture;
  const rain = p.overheadMountain ? 0 : (ctx.rain ?? ctx.weather?.rain ?? 0);
  // 稻田蓄水：手浇至 78% 可维持 12 秒；显式排水和灵芝干燥仍走原速。
  const evaporation = c?.id === 'rice' && !protectedRow ? 0.015 : 0.08;
  const loss = p.fertType === 'retain' && !protectedRow ? evaporation * 0.5 : evaporation;
  const rate = irrigated ? 0.25 * (stagNearby(p, ctx.stags) ? 1.5 : 1) : -loss;
  // Quantization avoids a floating point wobble at exactly 45%, 50% or 60%.
  const after = Math.round(clamp(before + STEP * (rate + 0.16 * rain)) * 1e9) / 1e9;
  p.lastMoisture = p.moisture = after;
  p.watered = after >= WET;
  p.draining = !!protectedRow;
  if (!c || c.stage === 'ripe') return null;
  let waiting = null;
  if (finish) {
    if (Math.max(before, after) < WET) c.growth += STEP;
    else {
      c.excessWet += STEP;
      waiting = 'drain';
    }
  } else if (Math.min(before, after) + EPS < NEED[c.id]) {
    c.dryStress += STEP;
    waiting = 'fill';
  } else {
    // Regrowth has its own seasonal interval. Preserve technology, policies
    // and fertilizer bonuses without applying the initial season boost twice.
    const rate = c.regrowing ? (ctx.growthMult ?? ctx.rates?.[c.id] ?? 1) :
      ctx.rates?.[c.id] ?? growthRate(c.id, ctx.season, ctx.growthMult ?? 1);
    const limit = c.id === 'lingzhi' ? ESTABLISH : c.maxGrowth;
    c.growth = Math.min(limit, c.growth + STEP * rate * (p.fertType === 'speed' ? 1.25 : 1));
    if (limit - c.growth < EPS) c.growth = limit;
    if (c.regrowing && c.growth === c.maxGrowth) delete c.regrowing;
  }
  if (waiting) c.quality = quality(p, c);
  else c.stage = stage(c);
  return waiting;
}

function accumulate(state, key, dt) {
  const elapsed = (state[key] ?? 0) + dt;
  const steps = Math.floor((elapsed + EPS) / STEP);
  if (!Number.isSafeInteger(steps)) return 0;
  const remainder = elapsed - steps * STEP;
  state[key] = remainder < EPS ? 0 : remainder;
  return steps;
}

// Standalone stepping uses a plot-local clock. The whole farm instead shares
// one accumulator across every plot, including those in remote chunks.
export function stepPlot(plot, context = {}, dt = STEP) {
  if (context.host === false || !nonnegative(dt) || !prepare(plot)) return false;
  const steps = accumulate(plot, 'plotRemainder', dt);
  for (let i = 0; i < steps; i++) advance(plot, context);
  return plot;
}

function finishSwitch(farm, drainRow) {
  if (drainRow != null) divert(farm, drainRow, true);
  const timer = farm.pendingSwitch;
  if (timer && --timer.ticks === 0) {
    divert(farm, timer.rowId, timer.drain);
    farm.pendingSwitch = null;
  }
}

function tick(game, farm) {
  const ctx = getFarmContext(game);
  let drainRow = null, planted = 0;
  visit(game, farm, p => {
    const newCrop = p.crop && (!p.crop.stage || p.crop.cycleId !== p.cycleId);
    if ((newCrop || !Number.isFinite(p.lastMoisture)) && !prepare(p)) return;
    advance(p, ctx);
    if (!p.crop) return;
    planted++;
    if (ctx.autoDrain && rowOf(p) === ctx.sluiceTarget && drying(p.crop)) drainRow = rowOf(p);
  });
  // Defer the switch until all plots have seen the same water supply.
  finishSwitch(farm, drainRow);
  if (planted >= 3) farm.tutorialPlanted = true;
  farm.weather = { ...ctx.weather };
  farm.weatherTimer = game.weatherTimer ?? null;
  farm.ticks++;
  updateSprinklersAndScarecrows(game, STEP);
  updateArtisanMachines(game, STEP);
  updatePastureAnimalProducts(game, STEP);
}

function tradeClock(game) {
  const day = game.day ?? 1;
  const state = game.farmEconomy;
  if (day > 1 && (state?.lastShippingDay ?? 0) < day - 1) processShippingBin(game, day - 1);
  if ((game.timeOfDay ?? 8) >= 6 && state?.offerDay !== day) generateDailyOffers(game, day);
  else if (state) expireContracts(game, day);
}

// dt is gameplay time, after speed and pause. Keep the sub-tick remainder
// across frames and saves. Never drop ticks at a slow frame rate.
export function stepFarm(game, dt) {
  if (!host(game) || !nonnegative(dt)) return 0;
  const farm = ensureFarmState(game);
  const steps = accumulate(farm, 'accumulator', dt);
  for (let i = 0; i < steps; i++) tick(game, farm);
  // Strategy advances the clock before calling stepFarm (four seconds per hour).
  if (game.timeOfDay >= 6 && game.timeOfDay - dt / 4 < 6) {
    updateSprinklersAndScarecrows(game, 0, { forceDawn: true });
  }
  if (steps) tradeClock(game);
  return steps;
}

// Forecast on a detached copy with the same thresholds, stag range, weather
// and timed switch as the live farm. Stop on a stable stall, not a fictitious
// countdown. The suggested plan irrigates first, then diverts on establishment.
function project(plot, context, plan) {
  const p = { ...plot, crop: { ...plot.crop } };
  const ctx = { ...context, pendingSwitch: context.pendingSwitch && { ...context.pendingSwitch } };
  if (plan) {
    ctx.drainedRows = [];
    ctx.pendingSwitch = null;
    ctx.sluiceTarget = rowOf(p);
    ctx.autoDrain = true;
  }
  let fillSeconds = 0, drainSeconds = 0, seconds = 0, establishedAt = null;
  while (p.crop.stage !== 'ripe') {
    const before = p.moisture;
    const wait = advance(p, ctx);
    seconds += STEP;
    if (establishedAt === null && drying(p.crop)) establishedAt = seconds;
    if (wait === 'fill') fillSeconds += STEP;
    if (wait === 'drain') drainSeconds += STEP;
    const close = ctx.autoDrain && rowOf(p) === ctx.sluiceTarget && drying(p.crop);
    if (wait && before === p.moisture && !ctx.pendingSwitch && !close) {
      return { seconds: null, fillSeconds, drainSeconds, stalled: wait, quality: p.crop.quality };
    }
    finishSwitch(ctx, close ? rowOf(p) : null);
    if (seconds >= 960 && p.crop.stage !== 'ripe') {
      return { seconds: null, fillSeconds, drainSeconds, stalled: wait ?? 'slow', quality: p.crop.quality };
    }
  }
  return { seconds, fillSeconds, drainSeconds, establishedAt, stalled: null, quality: p.crop.quality };
}

// A saturated bed takes seven seconds to drain. Try closing one second
// before establishment, but show this advice only if simulation confirms it.
function goldDiversion(p, context, plan) {
  if (p.crop.stage !== 'establishing' || rowOf(p) !== context.sluiceTarget ||
      context.pendingSwitch || plan.quality === 'gold' || !(plan.establishedAt >= 1)) return null;
  const switchIn = plan.establishedAt - 1;
  const ctx = { ...context, autoDrain: false };
  if (switchIn === 0) divert(ctx, null, false);
  else ctx.pendingSwitch = { ticks: switchIn / STEP, rowId: null, drain: false };
  const best = project(p, ctx, false);
  return best.seconds && best.quality === 'gold' ? { switchIn, seconds: best.seconds } : null;
}

export function forecastHarvest(plot, context = {}) {
  if (!plot) return null;
  const p = { ...plot, crop: plot.crop ? { ...plot.crop } : null };
  if (!prepare(p)) return null;
  const c = p.crop;
  const quality = getPlotQualityGrade(p);
  const status = {
    stage: c?.stage ?? 'empty', moisture: p.moisture, watered: p.watered, cycleId: p.cycleId,
    soilQuality: p.soilQuality, quality, qualityMultiplier: VALUE[quality], qualityReason: explain(p),
  };
  if (!c) return { ...status, seconds: null, nextAction: '播种' };
  const current = project(p, context, false);
  const plan = current.stalled ? project(p, context, true) : current;
  const remainder = p.plotRemainder || context.accumulator || 0;
  const remaining = n => n === null ? null : Math.max(0, n - remainder);
  const goldPlan = goldDiversion(p, context, plan);
  if (goldPlan) {
    goldPlan.switchIn = remaining(goldPlan.switchIn);
    goldPlan.seconds = remaining(goldPlan.seconds);
  }
  const isDrying = drying(c);
  const threshold = isDrying ? WET : NEED[c.id];
  const goal = (isDrying ? '低于' : '至少') + Math.round(threshold * 100) + '%';
  let nextAction = '保持湿度' + goal;
  if (c.stage === 'ripe') nextAction = '可收获';
  else if (isDrying) nextAction = '排水至湿度低于45%，累计干燥十二秒';
  else if (current.stalled === 'fill') nextAction = '引灵泉灌溉，湿度' + goal;
  else if (goldPlan) nextAction = (goldPlan.switchIn ? Math.round(goldPlan.switchIn * 10) / 10 + '秒后' : '现在') + '分流，提前一秒排水可保金品';
  else if (c.id === 'lingzhi') nextAction = '保持湿度至少50%，结芝后立即分流';
  return {
    ...status, itemId: c.id, growth: c.growth, maxGrowth: c.maxGrowth, nextAction,
    moistureGoal: goal, drySeconds: c.id === 'lingzhi' ? Math.max(0, c.growth - ESTABLISH) : 0,
    excessWet: c.excessWet, graceRemaining: Math.max(0, GRACE - c.excessWet),
    seconds: remaining(current.seconds), stalled: current.stalled, plannedSeconds: remaining(plan.seconds), goldPlan,
    fillSeconds: plan.fillSeconds, drainSeconds: plan.drainSeconds,
    projectedQuality: plan.quality, quantity: yieldFor(p, { ...c, quality: plan.quality }, context.extraYield),
  };
}

function setFertilizer(p, type) {
  if (type) {
    p.fertType = type;
    p.fertilized = true;
  } else {
    delete p.fertType;
    delete p.fertilized;
  }
}

// Ash still raises the soil one tier per application. Only one specialty
// fertilizer is active at a time. Its benefit lasts for the life of the plant.
export function applyFertilizer(game, plotKey, fertId = 'fertilizer', remote = false) {
  if (!host(game)) return fail('host_only');
  if (typeof fertId !== 'string' || !Object.hasOwn(FERT_TYPES, fertId)) return fail('invalid_fertilizer');
  const p = lookup(game, ensureFarmState(game), plotKey);
  const type = FERT_TYPES[fertId];
  if (!prepare(p) || p.crop?.stage === 'ripe' ||
      (type === 'basic' ? p.soilQuality === 'gold' : p.fertType === type)) return fail('cannot_fertilize');
  if (!spendIngredient(game,fertId,1,true,remote)) return fail('insufficient_stock');
  if (type === 'basic') p.soilQuality = GRADES[GRADES.indexOf(p.soilQuality) + 1];
  setFertilizer(p, type);
  if (!remote && game.coreOverhaul) reconcilePocketAndStorage(game);
  if (p.crop) p.crop.quality = quality(p, p.crop);
  if (surface(game)) markTileDirty(surface(game), p);
  return { ok: true, soilQuality: p.soilQuality, quality: getPlotQualityGrade(p) };
}

// Retire the claimed cycle BEFORE inventory observers can re-enter. Keep
// the old crop untouched for the payout and for rollback on a rejected batch.
export function harvestOnce(game, plotKey, cycleId, actorId, delivery = null) {
  if (!host(game)) return fail('host_only');
  if (!positive(cycleId) || !positive(cycleId + 1) || !validRow(actorId)) return fail('invalid_claim');
  const farm = ensureFarmState(game);
  const p = lookup(game, farm, plotKey);
  if (!prepare(p) || !p.crop || p.cycleId !== cycleId) return fail('stale_cycle');
  const c = p.crop;
  if (c.stage !== 'ripe') return fail('not_ripe');
  const key = Number.isInteger(p.x) && Number.isInteger(p.y) ? p.x + ',' + p.y : plotKey.replace(/^surface:/, '');
  const qualityReason = explain(p);
  const soil = p.soilQuality, fertType = p.fertType;
  const def = CROPS[c.id];
  const quantity = yieldFor(p, c, getPastoralFarmEffects(game).extraYield);
  if (Number.isFinite(delivery?.room) && quantity > delivery.room) return fail('warehouse_full');
  p.cycleId++;
  if (def.regrowTime > 0 && inSeason(def, seasonOf(game).id, p, surface(game))) {
    p.crop = {
      ...c, growth: Math.max(0, c.maxGrowth - def.regrowTime), cycleId: p.cycleId,
      regrowing: true, stage: 'growing', dryStress: 0, excessWet: 0, quality: 'gold',
    };
  } else {
    p.crop = null;
    p.soilQuality = 'normal';
    setFertilizer(p, null);
  }
  const output = {
    itemId: def.yieldItem, quantity, quality: c.quality, source: 'farm',
    harvestedDay: game.day ?? 1, batchId: 'surface:' + key + ':' + cycleId,
  };
  // 手采以地面收成为唯一凭据。无人机、委托和联机导出仍用原子批次入账。
  const ground = actorId === 'player' && delivery?.ground === true && !game.multiplayer?.connected;
  const batch = ground ? { ok: true, ...output, ground: true } : recordProduction(game, output);
  if (!batch.ok) {
    p.crop = c;
    p.cycleId = cycleId;
    p.soilQuality = soil;
    setFertilizer(p, fertType);
    return batch;
  }
  if (surface(game)) markTileDirty(surface(game), p);
  if (actorId==='player' && !delivery?.remote && game.stats) game.stats.cropsHarvested = (game.stats.cropsHarvested ?? 0) + 1;
  return { ...batch, actorId, cycleId, qualityReason, qualityMultiplier: VALUE[c.quality] };
}

// Store only agriculture fields. Never copy terrain, building data or a
// reference to a live tile into the save or multiplayer payload.
function snapshotPlot(plot) {
  const p = { ...plot, crop: plot.crop ? { ...plot.crop } : null };
  if (!prepare(p)) throw new Error('Invalid cultivated plot');
  const c = p.crop;
  const protectedSample = p.draining && Number.isFinite(p.lastMoisture) ? p.lastMoisture : p.moisture;
  const data = {
    tilled: true, rowId: rowOf(p), moisture: protectedSample, watered: protectedSample >= WET,
    draining: !!p.draining, cycleId: p.cycleId, soilQuality: p.soilQuality,
    crop: c && {
      id: c.id, growth: c.growth, maxGrowth: c.maxGrowth, stage: c.stage,
      dryStress: c.dryStress, excessWet: c.excessWet, quality: c.quality, cycleId: p.cycleId,
    },
  };
  if (Number.isSafeInteger(p.x)) data.x = p.x;
  if (Number.isSafeInteger(p.y)) data.y = p.y;
  if (p.plotRemainder) data.plotRemainder = Math.round(p.plotRemainder * 1e12) / 1e12;
  if (p.overheadMountain) data.overheadMountain = true;
  if (p.spiritInfused) data.spiritInfused = true;
  if (p.indoors || p.indoor || p.greenhouse) data.indoors = true;
  if (p.allSeason) data.allSeason = true;
  if (p.fertType) setFertilizer(data, p.fertType);
  if (c?.regrowing) data.crop.regrowing = true;
  return data;
}

export function serializeFarmState(game) {
  const farm = ensureFarmState(game);
  const plots = {};
  visit(game, farm, (p, key) => {
    const k = surface(game) ? p.x + ',' + p.y : key;
    plots[k] = snapshotPlot(p);
  });
  return {
    version: 1, ticks: farm.ticks, accumulator: Math.round(farm.accumulator * 1e12) / 1e12, plots,
    ...(farm.sprinklerElapsed ? { sprinklerElapsed: farm.sprinklerElapsed } : {}),
    sluiceTarget: farm.sluiceTarget, drainedRows: [...farm.drainedRows], autoDrain: farm.autoDrain,
    timerUnlocked: farm.timerUnlocked, pendingSwitch: farm.pendingSwitch && { ...farm.pendingSwitch },
    tutorialPlanted: farm.tutorialPlanted, weather: { ...weatherOf(game, farm) },
    weatherTimer: game.weatherTimer ?? farm.weatherTimer,
  };
}

function validPlot(p) {
  if (!object(p) || p.tilled !== true || !validRow(p.rowId) || !positive(p.cycleId) ||
      !nonnegative(p.moisture) || p.moisture > 1 || p.watered !== (p.moisture >= WET) ||
      typeof p.draining !== 'boolean' || !GRADES.includes(p.soilQuality) ||
      (p.fertType !== undefined && !VALID_FERT_TYPES.has(p.fertType)) ||
      (p.fertilized !== undefined && p.fertilized !== !!p.fertType) ||
      (p.indoors !== undefined && typeof p.indoors !== 'boolean') ||
      (p.allSeason !== undefined && typeof p.allSeason !== 'boolean') ||
      (p.plotRemainder !== undefined && (!nonnegative(p.plotRemainder) || p.plotRemainder >= STEP)) ||
      (p.overheadMountain !== undefined && typeof p.overheadMountain !== 'boolean') ||
      (p.spiritInfused !== undefined && typeof p.spiritInfused !== 'boolean') ||
      (p.x !== undefined && !Number.isSafeInteger(p.x)) || (p.y !== undefined && !Number.isSafeInteger(p.y))) {
    return false;
  }
  const c = p.crop;
  return c === null || (object(c) && known(c.id) && c.cycleId === p.cycleId &&
    (c.regrowing === undefined || (c.regrowing === true && CROPS[c.id].regrowTime > 0 && c.growth < c.maxGrowth)) &&
    c.maxGrowth === totalTime(c.id) && nonnegative(c.growth) && c.growth <= c.maxGrowth &&
    nonnegative(c.excessWet) && nonnegative(c.dryStress) && GRADES.includes(c.quality) &&
    c.stage === stage(c) && (c.excessWet === 0 || (c.id === 'lingzhi' && c.growth >= ESTABLISH)));
}

export function validateFarmState(data) {
  if (data == null) return { ok: true, isLegacy: true };
  if (!object(data) || data.version !== 1 || !object(data.plots) ||
      !nonnegative(data.accumulator) || data.accumulator >= STEP || !Number.isSafeInteger(data.ticks) ||
      (data.sprinklerElapsed !== undefined && (!nonnegative(data.sprinklerElapsed) ||
        data.sprinklerElapsed >= SPRINKLER_INTERVAL_SEC)) ||
      data.ticks < 0 || typeof data.tutorialPlanted !== 'boolean') return fail('invalid_farm');
  const { sluiceTarget, drainedRows, pendingSwitch: timer, weather } = data;
  if ((sluiceTarget !== null && !validRow(sluiceTarget)) || !Array.isArray(drainedRows) ||
      !drainedRows.every(validRow) || drainedRows.includes(sluiceTarget) ||
      typeof data.autoDrain !== 'boolean' || typeof data.timerUnlocked !== 'boolean' ||
      (timer !== null && (!data.timerUnlocked || !object(timer) || !positive(timer.ticks) ||
        typeof timer.drain !== 'boolean' || (timer.rowId === null ? timer.drain : !validRow(timer.rowId))))) {
    return fail('invalid_sluice');
  }
  if (!object(weather) || typeof weather.id !== 'string' || !weather.id.length ||
      (weather.rain != null && (!nonnegative(weather.rain) || weather.rain > 1)) ||
      !Object.values(weather).every(v => typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v)) ||
      (data.weatherTimer !== null && !nonnegative(data.weatherTimer))) return fail('invalid_weather');
  for (const [key, p] of Object.entries(data.plots)) {
    if (!key || key.length > 120 || Object.hasOwn(Object.prototype, key) || !validPlot(p)) return fail('invalid_plot');
  }
  return { ok: true };
}

// Load the surface first. Resolve all coordinates without generating chunks,
// then install the validated snapshot and restore weather before the next tick.
export function hydrateFarmState(game, data) {
  const check = validateFarmState(data);
  if (!check.ok) throw new Error('Invalid farm save: ' + check.reason);
  if (check.isLegacy) {
    game.farm = createFarmState();
    return ensureFarmState(game);
  }
  const farm = structuredClone(data);
  const w = surface(game);
  const targets = [];
  for (const [key, saved] of Object.entries(farm.plots)) {
    const tile = w ? lookup(game, farm, key) : saved;
    if (!tile || (w && (key !== tile.x + ',' + tile.y || saved.x !== tile.x || saved.y !== tile.y))) {
      throw new Error('Missing surface plot: ' + key);
    }
    targets.push([tile, saved]);
  }
  for (const [tile, saved] of targets) {
    const p = snapshotPlot(saved);
    tile.tilled = true;
    tile.moisture = tile.lastMoisture = p.moisture;
    tile.watered = p.watered;
    tile.rowId = p.rowId;
    tile.draining = p.draining;
    if (p.plotRemainder || tile.plotRemainder) tile.plotRemainder = p.plotRemainder ?? 0;
    if (p.spiritInfused || tile.spiritInfused) tile.spiritInfused = !!p.spiritInfused;
    if (p.indoors) tile.indoors = true;
    if (p.allSeason) tile.allSeason = true;
    tile.cycleId = p.cycleId;
    tile.soilQuality = p.soilQuality;
    setFertilizer(tile, p.fertType);
    tile.crop = p.crop;
    if (w) markTileDirty(w, tile);
  }
  if (w) farm.plots = Object.create(null);
  game.weather = { ...farm.weather };
  if (farm.weatherTimer !== null || 'weatherTimer' in game) game.weatherTimer = farm.weatherTimer;
  game.farm = farm;
  owners.set(farm, game);
  return farm;
}
