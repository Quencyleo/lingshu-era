// Qingyun farm trade. The host owns game.inv and game.farmEconomy together.
// Use recordProduction IN PLACE OF addItem, and consumeLedgerStock IN PLACE OF
// subtracting stock. Only trusted harvest / recipe completion code sets source.
// Network requests supply an offer ID or a shipping selection, never a payout.
import { CROPS, ITEMS, RECIPES } from './config.js';

const PREMIUM = { normal: 100, silver: 135, gold: 175 };
const SOURCES = ['farm', 'crafted', 'market', 'legacy'];
const SEEDS = new Map(Object.entries(ITEMS).filter(([, v]) => v.crop).map(([k, v]) => [v.crop, k]));
const OUTPUTS = new Set(RECIPES.flatMap(r => Object.keys(r.out || {})));
const ORDERS = {
  cook:     { title: '食堂·鲜灵稻', itemId: 'rice', quantity: 4, payout: 120 },
  alchemy:  { title: '丹房·上品九叶芝', itemId: 'lingzhi', quantity: 3, payout: 210, minQuality: 'silver' },
  kitchen:  { title: '行商·灵米仙膳', itemId: 'spirit_meal', quantity: 4, payout: 240, recipeId: 'cook_meal' },
  bakery:   { title: '茶楼·仙桃桂花糕', itemId: 'star_cake', quantity: 2, payout: 280, recipeId: 'cook_star_cake' },
  brewery:  { title: '酒坊·青云灵酒', itemId: 'spirit_wine', quantity: 2, payout: 240, recipeId: 'brew_spirit_wine' },
  drying:   { title: '药铺·金纹干芝', itemId: 'dried_lingzhi', quantity: 2, payout: 320, recipeId: 'craft_dried_lingzhi' },
  canteen:  { title: '驿站·灵能泡面', itemId: 'cyber_noodles', quantity: 4, payout: 280, recipeId: 'cook_cyber_noodles' },
};
const ARTISAN = Object.keys(ORDERS).filter(k => {
  const o = ORDERS[k];
  return o.recipeId && RECIPES.some(r => r.id === o.recipeId && r.out[o.itemId]);
});
const positive = n => Number.isSafeInteger(n) && n > 0;
const count = n => Number.isSafeInteger(n) && n >= 0;
const dayNumber = n => positive(n) && n <= 1000000;
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const id = v => typeof v === 'string' && v.length > 0 && v.length <= 160;
const item = v => id(v) && Object.hasOwn(ITEMS, v) && ITEMS[v].cat !== 'currency';
const grade = v => typeof v === 'string' && Object.hasOwn(PREMIUM, v);
const crop = v => Object.hasOwn(CROPS, v);
const fail = reason => ({ ok: false, reason });
const dayOf = game => game.day ?? 1;
const hourOf = game => game.timeOfDay ?? 8;
const clock = (game, day = dayOf(game)) => (day - 1) * 24 + hourOf(game);
const host = g => g && g.isHost !== false && !g._isCoopIsolatedWorld && !g._inCoopIsolatedWorld &&
  (!g.multiplayer?.connected || g.multiplayer.isHost === true);

export function createEconomyState() {
  return {
    version: 1, ledger: [], nextBatch: 1, offerDay: 0, offers: [], acceptedId: null,
    shippingBin: [], lastShippingDay: 0, lastShipment: null,
  };
}

function units(game, itemId) {
  const n = game.inv?.[itemId] ?? 0;
  return Number.isFinite(n) && n >= 0 && Number.isSafeInteger(Math.floor(n)) ? Math.floor(n) : 0;
}

// Unknown gains can never become verified. For an unreported loss discard
// verified units first, so a later purchase cannot back a stale entitlement.
function reconcile(game, state, itemId) {
  let delta = units(game, itemId);
  let legacy;
  for (const b of state.ledger) {
    if (b.itemId !== itemId) continue;
    delta -= b.quantity;
    if (b.source === 'legacy') legacy = b;
  }
  if (!delta) return;
  if (delta > 0) {
    if (legacy) legacy.quantity += delta;
    else state.ledger.push({ itemId, quantity: delta, source: 'legacy', quality: 'normal',
      harvestedDay: 0, batchId: 'legacy:' + itemId });
    return;
  }
  for (const verified of [true, false]) {
    for (const b of state.ledger) {
      if (b.itemId !== itemId || verified !== (b.source === 'farm' || b.source === 'crafted')) continue;
      const loss = Math.min(-delta, b.quantity);
      b.quantity -= loss;
      delta += loss;
      if (!delta) break;
    }
    if (!delta) break;
  }
  state.ledger = state.ledger.filter(b => b.quantity > 0);
}

function reconcileAll(game, state) {
  const ids = new Set(state.ledger.map(b => b.itemId));
  for (const k of Object.keys(game.inv || {})) if (item(k) && units(game, k)) ids.add(k);
  for (const k of ids) reconcile(game, state, k);
  return state;
}

export function ensureEconomyState(game) {
  if (!game.farmEconomy) {
    game.farmEconomy = reconcileAll(game, createEconomyState());
  }
  return game.farmEconomy;
}

function validBatch(b) {
  return object(b) && item(b.itemId) && positive(b.quantity) && id(b.batchId) &&
    grade(b.quality) && SOURCES.includes(b.source) &&
    (b.source !== 'farm' || crop(b.itemId)) &&
    (b.source !== 'crafted' || OUTPUTS.has(b.itemId)) &&
    (b.source === 'legacy' ? b.harvestedDay === 0 && b.quality === 'normal' : dayNumber(b.harvestedDay));
}

// All callbacks run after the complete transaction, including the claim flag.
function refresh(game) {
  game.syncBackpack?.();
}

export function recordProduction(game, batch) {
  if (!host(game)) return fail('host_only');
  if (!object(batch)) return fail('invalid_batch');
  const state = ensureEconomyState(game);
  const { itemId, quantity, source } = batch;
  const b = {
    itemId, quantity, source, quality: batch.quality ?? 'normal',
    harvestedDay: source === 'legacy' ? 0 : batch.harvestedDay ?? dayOf(game),
    batchId: batch.batchId ?? 'stock:' + state.nextBatch,
  };
  if (!validBatch(b) || b.harvestedDay > dayOf(game) || b.batchId.startsWith('legacy:') ||
      (batch.batchId != null && b.batchId.startsWith('stock:')) ||
      !positive(state.nextBatch + 1)) return fail('invalid_batch');
  const total = (game.inv?.[itemId] ?? 0) + quantity;
  if (!positive(total)) return fail('inventory_overflow');
  reconcile(game, state, itemId);
  if (state.ledger.some(lot => lot.batchId === b.batchId)) return fail('duplicate_batch');
  game.inv ??= {};
  game.inv[itemId] = total;
  state.nextBatch++;
  state.ledger.push(b);
  if (total === quantity) refresh(game);
  return { ok: true, ...b };
}

function eligible(b, order) {
  return b.itemId === order.itemId && b.source === order.source &&
    (b.source === 'farm' || b.source === 'crafted') &&
    PREMIUM[b.quality] >= PREMIUM[order.minQuality] && b.harvestedDay >= order.day;
}

// Reserve against a private ledger. Even overlapping bin lines cannot spend
// the same batch twice. Prefer the lowest matching grade, then oldest stock.
function take(ledger, itemId, quantity, matches) {
  const lots = ledger.filter(b => b.itemId === itemId && b.quantity && matches(b));
  lots.sort((a, b) => PREMIUM[a.quality] - PREMIUM[b.quality] || a.harvestedDay - b.harvestedDay);
  const used = [];
  for (const b of lots) {
    const n = Math.min(quantity, b.quantity);
    used.push({ ...b, quantity: n });
    b.quantity -= n;
    quantity -= n;
    if (!quantity) return used;
  }
  return null;
}

function commit(game, state, ledger, used, credits, update) {
  const balance = game.inv?.credits ?? 0;
  if (!count(credits) || !count(balance) || !count(balance + credits)) return fail('credit_overflow');
  const remaining = new Map();
  for (const b of used) {
    const left = (remaining.get(b.itemId) ?? game.inv?.[b.itemId]) - b.quantity;
    if (!count(left)) return fail('insufficient_stock');
    remaining.set(b.itemId, left);
  }
  for (const [key, n] of remaining) game.inv[key] = n;
  if (credits) game.inv.credits = balance + credits;
  state.ledger = ledger.filter(b => b.quantity);
  update?.();
  if (used.length || credits) refresh(game);
  return { ok: true, credits, batches: used };
}

function selected(b, filter) {
  return (filter.quality == null || b.quality === filter.quality) &&
    (filter.batchId == null || b.batchId === filter.batchId) &&
    (filter.source == null || b.source === filter.source);
}

export function consumeLedgerStock(game, itemId, quantity, filter = {}) {
  if (!host(game)) return fail('host_only');
  if (!item(itemId) || !positive(quantity) || !object(filter)) return fail('invalid_quantity');
  const state = ensureEconomyState(game);
  reconcile(game, state, itemId);
  const ledger = state.ledger.map(b => ({ ...b }));
  const used = take(ledger, itemId, quantity, b => selected(b, filter));
  return used ? commit(game, state, ledger, used, 0) : fail('insufficient_stock');
}

// 多料同炉：保留受影响库存格与批次表的撤销记录。所有增减仍经原账本，
// 中途不回调 UI；任一材料/产物失败（含溢出）均不交付半炉。
export function exchangeStock(game, inputs, outputs = {}, { quality = null } = {}) {
  if (!host(game)) return fail('host_only');
  if (!object(inputs) || !object(outputs)) return fail('invalid_recipe');
  const spent = Object.entries(inputs), gains = Object.entries(outputs);
  if (!spent.length || [...spent, ...gains].some(([k, n]) => !Object.hasOwn(ITEMS, k) || !positive(n))) return fail('invalid_recipe');
  if (spent.some(([k, n]) => !count(game.inv?.[k]) || game.inv[k] < n)) return fail('insufficient_stock');
  const state = ensureEconomyState(game);
  const before = new Map([...spent, ...gains].map(([k]) => [k, game.inv[k]]));
  const next = state.nextBatch;
  const ledger = state.ledger.map(lot => ({ ...lot }));
  const tx = { inv: game.inv, farmEconomy: state, day: game.day };
  let committed = false;
  let source = 'crafted', grade = null;
  try {
    for (const [k, n] of spent) {
      if (ITEMS[k].cat === 'currency') { game.inv[k] -= n; continue; }
      const own = crop(k) && consumeLedgerStock(tx, k, n, { source: 'farm' });
      const result = own?.ok ? own : consumeLedgerStock(tx, k, n);
      if (!result.ok) return result;
      for (const lot of result.batches) {
        if (lot.source === 'market') source = 'market';
        if (crop(k) && (!grade || PREMIUM[lot.quality] < PREMIUM[grade])) grade = lot.quality;
      }
    }
    for (const [k, n] of gains) {
      if (ITEMS[k].cat === 'currency') {
        const total = (game.inv[k] ?? 0) + n;
        if (!positive(total)) return fail('inventory_overflow');
        game.inv[k] = total;
      } else {
        const result = recordProduction(tx, { itemId: k, quantity: n, quality: quality ?? grade ?? 'normal', source });
        if (!result.ok) return result;
      }
    }
    committed = true;
  } finally {
    if (!committed) {
      state.nextBatch = next;
      state.ledger = ledger;
      for (const [k, n] of before) {
        if (n === undefined) delete game.inv[k];
        else game.inv[k] = n;
      }
    }
  }
  refresh(game);
  return { ok: true, source };
}

function price(game, key, buying) {
  const mult = game.marketMults?.[key];
  const base = ITEMS[key].price * (Number.isFinite(mult) ? Math.min(1.5, Math.max(0.7, mult)) : 1);
  return buying ? Math.max(2, Math.round(base * 1.25)) : Math.round(base);
}

// Quote the whole planting plan, including surplus food, at posting time.
// Workshop projections include non-crop inputs at their purchase price.
function makeOffer(game, key, day) {
  const spec = ORDERS[key];
  const recipe = spec.recipeId && RECIPES.find(r => r.id === spec.recipeId);
  let seedCost = 0, otherCost = 0, retainedFood = 0;
  if (recipe) {
    const runs = Math.ceil(spec.quantity / recipe.out[spec.itemId]);
    for (const [input, qty] of Object.entries(recipe.in)) {
      if (!crop(input)) {
        otherCost += runs * qty * price(game, input, true);
        continue;
      }
      const perTile = input === 'lingzhi' ? 1 : CROPS[input].yieldMin;
      const plots = Math.ceil(runs * qty / perTile);
      seedCost += plots * price(game, SEEDS.get(input), true);
      if (ITEMS[input].hunger) retainedFood += plots * perTile - runs * qty;
    }
  } else {
    seedCost = 3 * price(game, SEEDS.get(spec.itemId), true);
    if (spec.itemId === 'rice') retainedFood = 2;
  }
  const tutorial = day === 1 && key === 'cook' &&
    (game.tutorialDone === false || game.worlds?.surface?.humbleStart === true);
  const offer = {
    ...spec, id: 'qingyun:' + day + ':' + key, key, day, status: 'open',
    source: recipe ? 'crafted' : 'farm', minQuality: spec.minQuality ?? 'normal',
    seedCost, otherCost, netProfit: spec.payout - seedCost - otherCost, retainedFood,
    tutorial, deadline: null, deadlineDay: null, deadlineHour: null,
  };
  if (!tutorial) setDeadline(offer, (day - 1) * 24 + 18);
  return offer;
}

function setDeadline(order, at) {
  order.deadline = at; // absolute in-game hours since day 1 midnight
  order.deadlineDay = Math.floor(at / 24) + 1;
  order.deadlineHour = at % 24;
}

function orderFor(state, ref) {
  const orderId = typeof ref === 'string' ? ref : ref?.id;
  return state.offers.find(o => o.id === orderId);
}

export function expireContracts(game, day = dayOf(game)) {
  if (!host(game) || !dayNumber(day)) return 0;
  const state = ensureEconomyState(game);
  const now = clock(game, day);
  let expired = 0;
  for (const o of state.offers) {
    if (o.status !== 'open' && o.status !== 'accepted') continue;
    if (o.deadline === null && (game.tutorialDone || game.tutorialStep > 0 ||
        game.stats?.cropsPlanted >= 3 || game.farm?.tutorialPlanted)) {
      setDeadline(o, now + 12);
    }
    if (o.deadline !== null && now >= o.deadline) {
      o.status = 'expired';
      expired++;
    }
  }
  return expired;
}

// Safe to poll. A tutorial delivery can cross midnight and retains its slot.
export function generateDailyOffers(game, day = dayOf(game)) {
  if (!dayNumber(day)) return [];
  if (!host(game)) return game?.multiplayer?.connected
    ? (game.farmEconomy?.offers || []).map(o => ({ ...o })) : [];
  const state = ensureEconomyState(game);
  expireContracts(game, day);
  const outstanding = state.offers.some(o => o.tutorial && (o.status === 'accepted' || o.status === 'open'));
  if (day > state.offerDay && hourOf(game) >= 6 && !outstanding) {
    const seed = game.worlds?.surface?.seed ?? game.seed ?? 0;
    const roll = (Math.imul(seed | 0, 2654435761) + Math.imul(day, 1013904223)) >>> 0;
    const artisan = day > 2 && (game.era >= 1 || game.stats?.craftsDone > 0 || day >= 4);
    const pair = artisan ? [roll & 1 ? 'cook' : 'alchemy', ARTISAN[(roll >>> 1) % ARTISAN.length]]
                         : ['cook', 'alchemy'];
    state.offers = pair.map(key => makeOffer(game, key, day));
    state.offerDay = day;
    state.acceptedId = null;
    expireContracts(game, day);
  }
  if (state.offerDay !== day && !outstanding) return [];
  return state.offers.map(o => ({ ...o }));
}

export function acceptContract(game, offerId) {
  if (!host(game)) return fail('host_only');
  const state = ensureEconomyState(game);
  expireContracts(game);
  const o = orderFor(state, offerId);
  if (!o || o.status !== 'open' || state.acceptedId || clock(game) < (o.day - 1) * 24 + 6) {
    return fail('not_available');
  }
  state.acceptedId = o.id;
  for (const other of state.offers) other.status = other === o ? 'accepted' : 'declined';
  return { ok: true, contract: { ...o } };
}

export function getEligibleStock(game, contract) {
  const state = ensureEconomyState(game);
  const o = orderFor(state, contract);
  if (!o) return 0;
  if (host(game)) reconcile(game, state, o.itemId);
  let n = 0;
  for (const b of state.ledger) if (eligible(b, o) && b.harvestedDay <= dayOf(game)) n += b.quantity;
  return Math.min(n, units(game, o.itemId));
}

export function quoteContractProfit(game, contract) {
  const o = orderFor(ensureEconomyState(game), contract);
  if (!o) return null;
  return { ...o, eligibleStock: getEligibleStock(game, o),
    secondsLeft: o.deadline == null ? 48 : Math.max(0, (o.deadline - clock(game)) * 4) };
}

export function eligibleContractLot(game, offer, lot) {
  return eligible(lot, offer) && lot.harvestedDay <= dayOf(game);
}

export function settleContract(game, contractId) {
  if (!host(game)) return fail('host_only');
  const state = ensureEconomyState(game);
  expireContracts(game);
  const o = orderFor(state, contractId);
  if (!o || state.acceptedId !== o.id || o.status !== 'accepted' || dayOf(game) < o.day) {
    return fail('not_accepted');
  }
  reconcile(game, state, o.itemId);
  const ledger = state.ledger.map(b => ({ ...b }));
  const used = take(ledger, o.itemId, o.quantity, b => eligible(b, o) && b.harvestedDay <= dayOf(game));
  if (!used) return fail('insufficient_production');
  const result = commit(game, state, ledger, used, o.payout, () => { o.status = 'settled'; });
  return { ...result, contractId: o.id };
}

// 出货箱 holds selections, not a second inventory. A selection is
// { itemId, quantity, quality?, batchId? }. Re-check every lot at pickup.
function validSelection(line) {
  return object(line) && item(line.itemId) && positive(line.quantity) &&
    (line.quality == null || grade(line.quality)) && (line.batchId == null || id(line.batchId));
}

function shippable(b) {
  const def = ITEMS[b.itemId];
  return !def.noSell && def.price > 0 && (b.source === 'farm' ||
    (b.source === 'crafted' && ['food', 'pill', 'med'].includes(def.cat)));
}

// Call with 'sleep' before advancing the day, 'midnight' immediately after,
// or the explicit day being closed. Replaying either event never pays twice.
export function processShippingBin(game, when = 'midnight') {
  if (!host(game)) return fail('host_only');
  return settlePrivateBin(game, when);
}

// The host announces closed days. Each peer owns its selection, production ledger and payout.
export function applyShippingClose(game, day) {
  if (!game?.multiplayer?.connected || game.multiplayer.isHost || !dayNumber(day)) return fail('invalid_close');
  return settlePrivateBin(game, day);
}

function settlePrivateBin(game, when) {
  const day = when === 'sleep' ? dayOf(game) :
    when === 'midnight' ? dayOf(game) - (hourOf(game) >= 24 ? 0 : 1) : when;
  const state = ensureEconomyState(game);
  if (!dayNumber(day) || day > dayOf(game) || day <= state.lastShippingDay) return fail('already_closed');
  if (!state.shippingBin.every(validSelection)) return fail('invalid_selection');
  for (const k of new Set(state.shippingBin.map(line => line.itemId))) reconcile(game, state, k);
  const ledger = state.ledger.map(b => ({ ...b }));
  const used = [], groups = new Map();
  // Specific requests must reserve their lots before unrestricted requests.
  const specificity = line => line.batchId ? 2 : line.quality ? 1 : 0;
  const lines = [...state.shippingBin].sort((a, b) => specificity(b) - specificity(a));
  for (const line of lines) {
    const lots = take(ledger, line.itemId, line.quantity,
      b => b.harvestedDay <= day && shippable(b) && selected(b, line));
    if (!lots) return fail('insufficient_production');
    for (const b of lots) {
      used.push(b);
      const key = b.itemId + ':' + b.quality;
      if (!groups.has(key)) groups.set(key, { itemId: b.itemId, quality: b.quality, quantity: 0 });
      groups.get(key).quantity += b.quantity;
    }
  }
  const summary = { day, items: [...groups.values()], baseCredits: 0, qualityBonus: 0, total: 0 };
  for (const line of summary.items) {
    line.unitPrice = price(game, line.itemId, false);
    line.baseCredits = line.quantity * line.unitPrice;
    const scaled = line.baseCredits * PREMIUM[line.quality] + 50;
    if (!positive(scaled)) return fail('credit_overflow');
    line.total = Math.floor(scaled / 100);
    line.qualityBonus = line.total - line.baseCredits;
    summary.baseCredits += line.baseCredits;
    summary.qualityBonus += line.qualityBonus;
    summary.total += line.total;
  }
  const result = commit(game, state, ledger, used, summary.total, () => {
    state.lastShippingDay = day;
    state.lastShipment = summary;
    state.shippingBin = [];
  });
  return result.ok ? { ok: true, ...structuredClone(summary) } : result;
}

function validOffer(o, day) {
  if (!object(o) || !id(o.key) || !Object.hasOwn(ORDERS, o.key)) return false;
  const spec = ORDERS[o.key];
  if (o.day !== day || o.id !== 'qingyun:' + day + ':' + o.key || o.itemId !== spec.itemId ||
      o.quantity !== spec.quantity || o.payout !== spec.payout || o.title !== spec.title ||
      o.source !== (spec.recipeId ? 'crafted' : 'farm') || o.recipeId !== spec.recipeId ||
      o.minQuality !== (spec.minQuality ?? 'normal') || !count(o.seedCost) || !count(o.otherCost) ||
      o.netProfit !== o.payout - o.seedCost - o.otherCost || !count(o.retainedFood) ||
      !['open', 'accepted', 'declined', 'expired', 'settled'].includes(o.status) ||
      typeof o.tutorial !== 'boolean' || (o.tutorial && (o.day !== 1 || o.key !== 'cook'))) return false;
  if (o.deadline === null) return o.tutorial && o.deadlineDay === null && o.deadlineHour === null;
  return Number.isFinite(o.deadline) && dayNumber(o.deadlineDay) &&
    o.deadlineDay === Math.floor(o.deadline / 24) + 1 && o.deadlineHour === o.deadline % 24 &&
    (o.tutorial ? o.deadline >= 18 : o.deadline === (day - 1) * 24 + 18);
}

function validShipment(s, day) {
  if (!day) return s === null;
  if (!object(s) || s.day !== day || !Array.isArray(s.items)) return false;
  let base = 0, bonus = 0;
  for (const line of s.items) {
    if (!validSelection(line) || !grade(line.quality) || !positive(line.unitPrice) ||
        line.baseCredits !== line.unitPrice * line.quantity ||
        line.total !== Math.floor((line.baseCredits * PREMIUM[line.quality] + 50) / 100) ||
        line.qualityBonus !== line.total - line.baseCredits) return false;
    base += line.baseCredits;
    bonus += line.qualityBonus;
  }
  return count(s.total) && s.baseCredits === base && s.qualityBonus === bonus && s.total === base + bonus;
}

export function validateEconomyState(data) {
  if (data == null) return { ok: true, isLegacy: true };
  if (!object(data) || data.version !== 1 || !positive(data.nextBatch) || !Array.isArray(data.ledger) ||
      !Array.isArray(data.offers) || !Array.isArray(data.shippingBin)) return fail('invalid_economy');
  const ids = new Set(), totals = new Map();
  for (const b of data.ledger) {
    if (!validBatch(b) || ids.has(b.batchId)) return fail('invalid_batch');
    ids.add(b.batchId);
    const n = (totals.get(b.itemId) ?? 0) + b.quantity;
    if (!positive(n)) return fail('inventory_overflow');
    totals.set(b.itemId, n);
  }
  const { offers, offerDay, acceptedId, lastShippingDay } = data;
  if (!(offerDay === 0 || dayNumber(offerDay)) || offers.length !== (offerDay ? 2 : 0) ||
      !offers.every(o => validOffer(o, offerDay)) || new Set(offers.map(o => o.id)).size !== offers.length ||
      (acceptedId !== null && !offers.some(o => o.id === acceptedId)) ||
      offers.some(o => acceptedId === null ? !['open', 'expired'].includes(o.status) :
        o.id === acceptedId ? !['accepted', 'settled', 'expired'].includes(o.status) : o.status !== 'declined')) {
    return fail('invalid_contract');
  }
  if (!(lastShippingDay === 0 || dayNumber(lastShippingDay)) || !data.shippingBin.every(validSelection) ||
      !validShipment(data.lastShipment, lastShippingDay)) return fail('invalid_shipping');
  return { ok: true };
}

// Inventory and the game clock live in the main save. Restore them first.
// A missing ledger imports ordinary stock, never additional inventory.
export function serializeEconomyState(game) {
  const copy = structuredClone(ensureEconomyState(game));
  return reconcileAll(game, copy);
}

export function hydrateEconomyState(game, data) {
  const check = validateEconomyState(data);
  if (!check.ok) throw new Error('Invalid farm economy save: ' + check.reason);
  const state = check.isLegacy ? createEconomyState() : structuredClone(data);
  game.farmEconomy = reconcileAll(game, state);
  return state;
}
