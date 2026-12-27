import { saleQuote,recordSale } from './marketFlow.js';
import { isWaiting } from './infirmary.js';
import { joinSortie, recallStrays } from './rout.js';
import { isDailyWildEnemy } from './entities.js';
import { hasSimulationAuthority, registerNetCommand, dispatchNetCommand } from './coreRegistry.js';
import { accessibleUnits, storedUnits, isPlayerNearStorage, reconcilePocketAndStorage, storageRoom, canPocketAccept, settleFieldSpend } from './coreOverhaul.js';
import { operatingSite } from './frontierSites.js';
import { collectTribute } from './siegeCampaign.js';
// 战略与经济引擎：节气昼夜、青云灵市、宗门科技与国策、天道奇遇导演、九州外交与诸天星域朝贡、废墟周期刷新、任务系统
import {
  SEASONS, WEATHERS, CROPS, ITEMS, TECHS, ERAS, POLICIES,
  QUESTS, TUTORIAL_CHAPTERS, DAO_SKILLS, TILE_SIZE, BUILDINGS, BEAST_SPECIES, FACTIONS, ENEMY_TYPES
} from './config.js';
import { muster, serveWatch } from './nightWatch.js';
import { seasonalMigration } from './wildlife.js';
import { createDisciple, createEnemy, createBeast, createMerchant, isTerritorialBoss } from './entities.js';
import { isRegrouping, markLateRelief, bloodMoonDue } from './raidDirector.js';
import * as WorldMod from './world.js';
import { collectCosmicTribute, calculateCosmicPower, getCosmicNodes, peacefulAnnexCosmic, getCosmicRelicModifiers, getNgPlusModifiers, commitCapture as _commitCaptureBase } from './cosmos.js';
import * as Kinship from './kinship.js';
import * as FactoryMod from './factory.js';
import * as Farming from './farming.js';
import * as FarmEconomy from './farmEconomy.js';
import * as PassSiegeMod from './passSiege.js';
import * as TraditionsMod from './traditions.js';
import * as SandboxFusion from './sandboxFusion.js';
import { emitGameEvent, STANDARD_GAME_EVENTS } from './eventBus.js';
import { getCompanionOathBuff } from './bonds.js';
import { openNpcDialogue } from './portraits.js';
import {
  getOwnedFactionBonuses, collectFactionSpecialtyTribute, getFactionRaidPlan, getFactionProfile,
  initFactionDiplomacy, simulateDailyFactionWorld, stepFactionDiplomacyDaily,
  isCityIndependent, cleanupInvalidFactionWars,
  deployAllyBloodMoonReinforcements, cleanupAllyReinforcements,
} from './factions.js';

// 九州六大势力档案、循环委托、三级军械改造与动态列国风云：一并由 strategy.js 转出，便于 UI 直接引用
export {
  FACTION_PROFILES, getFactionProfile, getOwnedFactionBonuses, triggerFactionTalk,
  executeFactionSpecialAction, canExecuteFactionSpecialAction, collectFactionSpecialtyTribute,
  getOriginalFaction, getFactionRaidPlan, getPassCaravanTradeBonus,
  UPGRADE_TIER_NAMES, FACTION_CONTRACTS, FACTION_UPGRADE_TREES, ARMY_DOCTRINES,
  ensureFactionUpgrades, getFactionContract, completeFactionContract,
  getFactionUpgradeInfo, upgradeFactionOrdnance, selectArmyDoctrine, getArmyUpgradeModifiers,
  initFactionDiplomacy, simulateDailyFactionWorld, stepFactionDiplomacyDaily,
  isCityIndependent, cleanupInvalidFactionWars,
  getFactionWars, getFactionAlliances,
  getActiveEnvoy, respondToEnvoy, deployAllyBloodMoonReinforcements, cleanupAllyReinforcements,
} from './factions.js';

// v2.9 四关镇山河与《南关一夜》转出，便于 UI 与外围模块统一调用
export {
  PASS_IDS, PASS_META, ensurePassSiegeState, resetPassSiegeState, syncAllPassNamesToWorld,
  assignPassCommander, updatePassSieges, triggerPassSiege, maybeTriggerScheduledPassSiege,
  resolveActivePassSiege, triggerNightOfSouthPass, resolveSouthPassChoice, getPassDefenseSummary,
  getPassDisplayName, serializePassSiege, hydratePassSiege,
} from './passSiege.js';

function getTraditionModsSafe(game) {
  try {
    return typeof TraditionsMod.getTraditionModifiers === 'function'
      ? (TraditionsMod.getTraditionModifiers(game) || {})
      : {};
  } catch (_) {
    return {};
  }
}

/** P1-18：严守 World.findReachableSpawn 的门人/难民安全落点解析器（返回 null 时由调用方安全中止，绝不落入未检阻塞格） */
function findSafeSectDiscipleSpawn(world, prefDx = 32, prefDy = 32) {
  if (!world) return null;
  const cx = (world.spawnX || 44) * TILE_SIZE + 16;
  const cy = (world.spawnY || 44) * TILE_SIZE + 16;
  const sectCenter = { x: cx, y: cy };
  return resolveReachableSpawn(world, {
    origin: sectCenter,
    target: { x: cx + prefDx, y: cy + prefDy },
    reachTarget: sectCenter,
    unit: 'px',
    minDistance: 0,
    maxDistance: 180,
    clearanceRadius: 0,
    avoidRock: true,
    isHostile: false,
  });
}

function safeNgPlusMods(game) {
  try {
    return typeof getNgPlusModifiers === 'function' ? (getNgPlusModifiers(game) || {}) : {};
  } catch (_) {
    return {};
  }
}

/** 严格过滤常驻宗门门人，彻底排除血月临时盟友援军（P0-10） */
function isPermanentSectDisciple(d) {
  if (typeof Kinship.isPermanentDisciple === 'function') return Kinship.isPermanentDisciple(d);
  return !!(d && typeof d === 'object' && !d._isAllyReinforcement && !d.isAllyReinforcement && !d._temporaryAlly);
}

/** 供地面与 UI 查询的当前有效道心消耗倍率（叠加 NG+ 永夜轮回等全局法则） */
export function getEffectiveSanityDrainMult(game) {
  const ng = safeNgPlusMods(game);
  const v = Number(ng?.sanityDrainMult);
  return Number.isFinite(v) && v > 0 ? Math.max(0.25, Math.min(3.0, v)) : 1;
}

function clampWorldCoord(world, x, y) {
  const minX = 2 * TILE_SIZE;
  const minY = 2 * TILE_SIZE;
  const maxX = Math.max(minX, (world.width - 3) * TILE_SIZE);
  const maxY = Math.max(minY, (world.height - 3) * TILE_SIZE);
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

/**
 * MT-02 / MT-04：统一可达安全刷怪点解析器（严格委托 World.findReachableSpawn，绝不刷入山岩/水域/不可达孤岛；
 * 无任何合法可达格时严格返回 null 交由调用方安全延后！）
 */
function resolveReachableSpawn(world, opts = {}) {
  if (!world) return null;
  if (typeof WorldMod.findReachableSpawn === 'function') {
    return WorldMod.findReachableSpawn(world, {
      avoidRock: true,
      clearanceRadius: 0,
      isHostile: true,
      ...opts,
    });
  }
  // 兜底（若 mock world 未导出 findReachableSpawn）：仍严格校验无山岩/非水域/非阻挡，无合法格返回 null
  const ox = opts.origin?.x ?? ((world.spawnX ?? 44) * TILE_SIZE + 16);
  const oy = opts.origin?.y ?? ((world.spawnY ?? 44) * TILE_SIZE + 16);
  const minD = Math.max(0, Number(opts.minDistance) || 0);
  const maxD = Math.max(minD + 64, Number(opts.maxDistance) || 480);
  const clearance = Math.max(0, Math.floor(Number(opts.clearanceRadius) || 0));
  const checkClear = (tx, ty) => {
    for (let dy = -clearance; dy <= clearance; dy++) {
      for (let dx = -clearance; dx <= clearance; dx++) {
        if (!isValidLandSpawnTile(world, tx + dx, ty + dy)) return false;
      }
    }
    return true;
  };
  const stepDist = Math.max(TILE_SIZE, Math.round((maxD - minD) / 6));
  for (let d = minD; d <= maxD; d += stepDist) {
    const samples = d === 0 ? 1 : 16;
    for (let k = 0; k < samples; k++) {
      const a = (k / samples) * Math.PI * 2;
      const rx = ox + Math.cos(a) * d;
      const ry = oy + Math.sin(a) * d;
      const pt = world.isInfinite ? { x: rx, y: ry } : clampWorldCoord(world, rx, ry);
      const tx = Math.floor(pt.x / TILE_SIZE);
      const ty = Math.floor(pt.y / TILE_SIZE);
      if (checkClear(tx, ty)) {
        return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
      }
    }
  }
  return null;
}

/** 尝试在西北雪原或宗门可达外围刷新冬季世界 Boss【昆仑独眼妖王】，绝不刷进山岩（无可达净空则安全延后） */
export function trySpawnWinterBoss(game) {
  const w = game?.worlds?.surface;
  if (!w || !Array.isArray(game?.enemies?.surface)) return { spawned: false, deferred: true, reason: 'no_world' };
  // 未讨伐的妖王只驻守本境；下一个冬季不叠加第二只。
  if (game.enemies.surface.some(e => e?.typeId === 'boss_deerclops' && e.hp > 0 && isTerritorialBoss(e))) {
    game._pendingWinterBoss = false;
    return { spawned: false, deferred: false, reason: 'already_alive' };
  }
  const sx = (w.spawnX ?? 44) * TILE_SIZE + 16;
  const sy = (w.spawnY ?? 44) * TILE_SIZE + 16;
  const sectCenter = { x: sx, y: sy };
  const nwTarget = { x: sx - 16 * TILE_SIZE, y: sy - 16 * TILE_SIZE };

  let pt = resolveReachableSpawn(w, {
    origin: sectCenter,
    target: nwTarget,
    reachTarget: sectCenter,
    unit: 'px',
    minDistance: 320,
    maxDistance: 720,
    clearanceRadius: 1,
    avoidRock: true,
    isHostile: true,
  });
  if (!pt) {
    // 备选放宽至单格净空（若周围狭谷偏窄），但依然严格避开山岩与水域且保证 4 向可达
    pt = resolveReachableSpawn(w, {
      origin: sectCenter,
      target: nwTarget,
      reachTarget: sectCenter,
      unit: 'px',
      minDistance: 260,
      maxDistance: 720,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
    });
  }
  if (!pt) {
    game._pendingWinterBoss = true;
    return { spawned: false, deferred: true, reason: 'no_reachable_spawn' };
  }
  game._pendingWinterBoss = false;
  const boss = createEnemy('boss_deerclops', pt.x, pt.y);
  game.enemies.surface.push(boss);
  game.audio?.play?.('boss');
  game.addLog?.('昆仑独眼妖王现于雪原（' + pt.tx + '，' + pt.ty + '）。退至山门八格之内，可避其追击。', 'warn');
  game.toast?.('独眼妖王现身雪原 · 退回山门内圈可脱战', 'warn');
  return { spawned: true, deferred: false, boss, point: pt };
}

function adjustSettlementRelation(game, settlementId, delta) {
  const st = game.settlements?.find(s => s.id === settlementId);
  if (!st || st.faction === 'player') return null;
  st.relation = Math.max(-100, Math.min(100, (st.relation || 0) + delta));
  return st;
}

export function initMarketPrices() {
  const mults = {};
  for (const id of Object.keys(ITEMS)) {
    mults[id] = +(0.85 + Math.random() * 0.35).toFixed(2);
  }
  return mults;
}

export function refreshMarketPrices(game) {
  if (!game) return;
  if (!game.marketMults || typeof game.marketMults !== 'object' || Array.isArray(game.marketMults)) {
    game.marketMults = initMarketPrices();
  }
  for (const id of Object.keys(ITEMS)) {
    const rawPrev = Number(game.marketMults[id]);
    const prev = (Number.isFinite(rawPrev) && rawPrev > 0) ? Math.max(0.7, Math.min(1.5, rawPrev)) : 1;
    const next = Math.max(0.7, Math.min(1.5, prev + (Math.random() - 0.48) * 0.25));
    game.marketMults[id] = +next.toFixed(2);
  }
}

export const MARKET_BUYABLE_ITEMS = [
  ...Object.keys(ITEMS).filter(id=>ITEMS[id].cat==='seed'&&CROPS[ITEMS[id].crop]&&ITEMS[id].price>0),
  'fertilizer','fert_speed','fert_quality','fert_retain','wood','stone','bandage','spirit_meal',
  'iron','copper','spirit_stone','ammo','antibiotic','tranq_dart','pill_qi',
  'hemostatic_bandage','antiseptic_elixir','bone_splint','meridian_salve',
];

export function marketCapacity(g,id) {
  if(!g?.coreOverhaul)return {stored:9999,carried:0,near:true,max:9999};
  const near=isPlayerNearStorage(g).ok;
  const stored=near?storageRoom(g):0;
  const carried=canPocketAccept(g,id,9999).acceptedQty;
  return {stored,carried,near,max:stored+carried};
}

// 购入的一个批次只入账一次。先放入附近的仓库，再装进行囊。
function marketDelivery(g,id,n,price) {
  const room=marketCapacity(g,id);
  if(n>room.max){
    const msg=room.near?'仓库和行囊空间不足，未扣款。':'随身袋放不下，回到仓边可直接入库。';
    g.toast?.(msg,'warn');return {ok:false,reason:'no_room',max:room.max,msg};
  }
  const receipt=_recordMarketLedgerGain(g,id,n);
  if(!receipt.ok)return receipt;
  g.inv.credits-=price;
  const toPocket=Math.max(0,n-room.stored);
  if(g.coreOverhaul){
    const pocket=g.coreOverhaul.pocket;
    if(toPocket)pocket[id]=(pocket[id]||0)+toPocket;
    reconcilePocketAndStorage(g);
  }
  return {ok:true,toPocket,toWarehouse:n-toPocket};
}

function marketBasePrice(game,itemId) {
  const def = ITEMS[itemId];
  if (!def || !def.price || def.noSell) return 0;
  let p = def.price * (game?.marketMults?.[itemId] || 1);
  const eraDef = ERAS[game?.era];
  if (eraDef?.sellBonus) p *= (1 + eraDef.sellBonus);
  if (def.cat === 'crop' && game?.hasPolicy?.('farming_first')) p *= 1.2;
  if (game?.hasPolicy?.('mercantile')) p *= 1.3;
  // 征服青云商会【万宝金脉】：灵市售价永久加成
  try {
    const fb = getOwnedFactionBonuses(game);
    if (fb.sellMult) p *= (1 + fb.sellMult);
  } catch (_) {}
  // P0-12：轮回 NG+ 商贸收益倍率（必须在 0.95× 买价防套利封顶之前乘入，确保绝无买进卖出套利漏洞！）
  const ng = safeNgPlusMods(game);
  const ngTradeMult = Number(ng?.tradeMult ?? ng?.tributeMult ?? 1);
  if (Number.isFinite(ngTradeMult) && ngTradeMult > 0 && ngTradeMult !== 1) {
    p *= ngTradeMult;
  }
  let finalPrice = Math.max(1, Math.round(p));
  // 修复 P0-3：凡是在灵市有有效买价的商品，卖出价严格封顶为买价的 95%，彻底杜绝同市场原地买进卖出刷钱套利
  if (def.price > 0 && def.cat !== 'currency') {
    const buyPrice = getBuyPrice(game, itemId);
    if (Number.isFinite(buyPrice) && buyPrice > 0) {
      finalPrice = Math.min(finalPrice, Math.floor(buyPrice * 0.95));
    }
  }
  return Math.max(1, finalPrice);
}

export function quoteSale(g,id,n=1){
  if(!Object.hasOwn(ITEMS,id)||ITEMS[id].cat==='currency')return null;
  return saleQuote(g,id,n,marketBasePrice(g,id));
}
export function getSellPrice(g,id){
  return quoteSale(g,id)?.unitPrice||0;
}
export function getBuyPrice(game, itemId) {
  const def = ITEMS[itemId];
  if (!def || !def.price) return 999;
  return Math.max(2, Math.round(def.price * (game?.marketMults?.[itemId] || 1) * 1.25));
}

function _recordMarketLedgerGain(game, itemId, qty) {
  const n = Math.floor(Number(qty) || 0);
  if (n <= 0) return { ok: false, reason: 'invalid_qty' };
  const def = ITEMS[itemId];
  if (def && def.cat !== 'currency') {
    const res = FarmEconomy.recordProduction(game, {
      itemId,
      quantity: n,
      quality: 'normal',
      source: 'market',
      harvestedDay: Math.max(1, Math.floor(Number(game?.day) || 1)),
    });
    if (res?.ok) return res;
  }
  game.addItem?.(itemId, n);
  return { ok: true, fallback: true };
}

function _consumeMarketLedgerStock(game, itemId, qty) {
  const n = Math.floor(Number(qty) || 0);
  if (n <= 0) return { ok: false, reason: 'invalid_qty' };
  const def = ITEMS[itemId];
  if (def && def.cat !== 'currency') {
    const res = FarmEconomy.consumeLedgerStock(game, itemId, n);
    if (res?.ok) return res;
  }
  const have = Math.floor(Number(game?.inv?.[itemId]) || 0);
  if (have < n) return { ok: false, reason: 'insufficient_stock' };
  game.inv[itemId] = have - n;
  return { ok: true, fallback: true };
}

function recordRoutine(game, headline, detail) {
  if (!game.tutorialDone && game.day < 4) game.toast?.(headline, 'good');
  game.addLog?.(detail, 'note');
}

function _notifyShippingSettlement(game, shipRes) {
  if (!game || !shipRes || !shipRes.ok) return false;
  const day = shipRes.day;
  if (Number.isSafeInteger(day) && game._lastNotifiedShippingDay === day) return false;
  if (Number.isSafeInteger(day)) game._lastNotifiedShippingDay = day;
  if (!(shipRes.total > 0) || !Array.isArray(shipRes.items) || shipRes.items.length === 0) return false;
  const itemDesc = shipRes.items.map((line) => {
    const name = ITEMS[line.itemId]?.name || line.itemId;
    const tag = line.quality === 'gold' ? '(金星)' : (line.quality === 'silver' ? '(银星)' : '');
    return `${name}${tag}×${line.quantity}`;
  }).join('、');
  const bonusTxt = shipRes.qualityBonus > 0 ? `（含品质溢价 +${shipRes.qualityBonus}）` : '';
  game.audio?.play?.('coin');
  recordRoutine(game, `宗门出货箱午夜结算：+${shipRes.total} 灵币${bonusTxt}！`,
    `【宗门出货箱结算】第 ${day} 日售出 ${itemDesc}，实收 +${shipRes.total} 灵币（基础 ${shipRes.baseCredits} + 溢价 ${shipRes.qualityBonus}）。`);
  return true;
}

/** v3.4.0 青云灵市权威购入入口：登记 source: 'market' 账本批次，彻底封死市场买入倒卖交付农产合约套利！ */
export function buyMarketItem(game, itemId, qty = 1) {
  if (!game || typeof itemId !== 'string' || !Object.hasOwn(ITEMS, itemId)) {
    return { ok: false, reason: 'invalid_item' };
  }
  const n = Math.floor(Number(qty) || 0);
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, reason: 'invalid_qty' };
  const def = ITEMS[itemId];
  if(!MARKET_BUYABLE_ITEMS.includes(itemId)||!def.price||
      (!game.tutorialDone&&!game._devGodMode&&!game.sandbox&&game.gameMode!=='sandbox'&&
        def.minUnlock&&game.isUnlocked&&!game.isUnlocked(def.minUnlock)))return {ok:false,reason:'unavailable'};
  const unitPrice = getBuyPrice(game, itemId);
  const totalCost = unitPrice * n;
  const credits = Math.floor(Number(game.inv?.credits) || 0);
  if (credits < totalCost) {
    game.toast?.(`灵石币不足：需要 ${totalCost} 灵币（当前 ${credits}）`, 'warn');
    return { ok: false, reason: 'insufficient_credits', totalCost };
  }
  const rec=marketDelivery(game,itemId,n,totalCost);
  if(!rec.ok)return rec;
  if (!game.stats) game.stats = {};
  game.stats.marketTrades = (game.stats.marketTrades || 0) + 1;
  game.audio?.play?.('coin');
  game.toast?.(`购入【${def.name}】×${n}（-${totalCost} 灵币）`, 'good');
  return { ...rec, itemId, quantity: n, unitPrice, totalCost, source: 'market' };
}

/** v3.4.0 青云灵市权威售出入口：经 FarmEconomy.consumeLedgerStock 同步核销批次库存，杜绝账实分离套利！ */
export function sellMarketItem(game, itemId, qty = 1, expected) {
  if (!game || typeof itemId !== 'string' || !Object.hasOwn(ITEMS, itemId)) {
    return { ok: false, reason: 'invalid_item' };
  }
  const n = Math.floor(Number(qty) || 0);
  if (!Number.isSafeInteger(n) || n <= 0) return { ok: false, reason: 'invalid_qty' };
  const def = ITEMS[itemId];
  if (def.noSell || !def.price || def.cat==='currency') return { ok: false, reason: 'not_sellable' };
  const q=quoteSale(game,itemId,n);
  if(!q)return {ok:false,reason:'not_sellable'};
  if(expected!=null&&expected!==q.earned){
    game.toast?.('行情有变，已刷新报价，尚未出售。','warn');
    return {ok:false,reason:'quote_changed'};
  }
  const {unitPrice,earned}=q;
  const before=game.inv?.[itemId]||0, held=game.coreOverhaul?.pocket?.[itemId]||0;
  const fromField=game.coreOverhaul&&!isPlayerNearStorage(game).ok;
  if(fromField&&n>held){
    game.toast?.('远行时仅可出售随身物品。','warn');
    return {ok:false,reason:'too_far'};
  }
  const spent = _consumeMarketLedgerStock(game, itemId, n);
  if (!spent?.ok) {
    game.toast?.(`库存不足，无法出售【${def.name}】×${n}`, 'warn');
    return spent;
  }
  if(fromField)settleFieldSpend(game,itemId,before,held);
  if(game.coreOverhaul)reconcilePocketAndStorage(game);
  recordSale(game,q);
  game.addItem?.('credits', earned);
  if (!game.stats) game.stats = {};
  game.stats.marketTrades = (game.stats.marketTrades || 0) + 1;
  game.audio?.play?.('coin');
  game.toast?.(`售出【${def.name}】×${n}（+${earned} 灵币）`, 'good');
  return { ok: true, itemId, quantity: n, unitPrice, earned, qtyAtPrice:q.qtyAtPrice };
}
registerNetCommand('market:trade',{
  actorLocal:true,allowWhilePaused:true,
  executeHost(g,p){
    if(!Number.isSafeInteger(p?.qty)||p.qty<1||!Object.hasOwn(ITEMS,p.id))return {ok:false,reason:'invalid_item'};
    if(p.mode==='buy')return buyMarketItem(g,p.id,p.qty);
    if(p.mode==='sell')return sellMarketItem(g,p.id,p.qty,p.expected);
    return {ok:false,reason:'invalid_mode'};
  },
},{source:'strategy'});

// ======================================================================
// 每日青云灵市高价悬赏订单（3 笔限量 1.65×~2.20× 加工溢价单，替代原地刷价套利）
// ======================================================================
const COMMISSION_CLIENTS = [
  { name: '青云商会·沈万山', settlementId: 'qingyun', prefix: '商行急购' },
  { name: '青云百味楼', settlementId: 'qingyun', prefix: '酒楼特采' },
  { name: '玄天剑宗后勤司', settlementId: 'xuantian', prefix: '剑宗军需' },
  { name: '墨家天工物料库', settlementId: 'mojia', prefix: '机关特采' },
  { name: '赤炎前线补给营', settlementId: 'chiyan', prefix: '重工急单' },
  { name: '丹鼎灵药阁', settlementId: 'qingyun', prefix: '丹阁悬赏' },
];

const COMMISSION_POOLS = [
  // 槽位 1：农桑与灵膳加工（前期即可完成，鼓励种田+烹饪增值）
  [
    { itemId: 'rice', qtyMin: 5, qtyMax: 9, minEra: 0 },
    { itemId: 'lingzhi', qtyMin: 3, qtyMax: 5, minEra: 0 },
    { itemId: 'fish', qtyMin: 3, qtyMax: 5, minEra: 0 },
    { itemId: 'spirit_meal', qtyMin: 2, qtyMax: 4, minEra: 0 },
    { itemId: 'spirit_jerky', qtyMin: 2, qtyMax: 4, minEra: 0 },
    { itemId: 'pill_sanity', qtyMin: 2, qtyMax: 4, minEra: 0 },
    { itemId: 'cyberwheat', qtyMin: 3, qtyMax: 6, minEra: 1 },
    { itemId: 'icelotus', qtyMin: 2, qtyMax: 4, minEra: 1 },
    { itemId: 'peach_fruit', qtyMin: 2, qtyMax: 3, minEra: 1 },
    { itemId: 'star_cake', qtyMin: 2, qtyMax: 3, minEra: 2 },
    { itemId: 'quantum_stew', qtyMin: 1, qtyMax: 2, minEra: 3 },
  ],
  // 槽位 2：冶炼、建材与军工产线（鼓励钻机+熔炉+装配机加工增值）
  [
    { itemId: 'wood', qtyMin: 10, qtyMax: 18, minEra: 0, maxEra: 1 },
    { itemId: 'stone', qtyMin: 10, qtyMax: 16, minEra: 0, maxEra: 1 },
    { itemId: 'iron', qtyMin: 4, qtyMax: 8, minEra: 0 },
    { itemId: 'copper', qtyMin: 4, qtyMax: 8, minEra: 0 },
    { itemId: 'spirit_stone', qtyMin: 3, qtyMax: 6, minEra: 0 },
    { itemId: 'war_gear', qtyMin: 2, qtyMax: 3, minEra: 1 },
    { itemId: 'chip', qtyMin: 2, qtyMax: 4, minEra: 2 },
    { itemId: 'battery', qtyMin: 2, qtyMax: 4, minEra: 2 },
    { itemId: 'alloy_plate', qtyMin: 2, qtyMax: 3, minEra: 2 },
    { itemId: 'siege_kit', qtyMin: 1, qtyMax: 2, minEra: 2 },
  ],
  // 槽位 3：高溢价珍品特单（1.85×~2.20× 灵币 + 丰厚科研与声望）
  [
    { itemId: 'spirit_wine', qtyMin: 2, qtyMax: 3, minEra: 0 },
    { itemId: 'cyber_noodles', qtyMin: 2, qtyMax: 4, minEra: 0 },
    { itemId: 'iced_americano_qi', qtyMin: 2, qtyMax: 4, minEra: 0 },
    { itemId: 'jade_incense', qtyMin: 2, qtyMax: 3, minEra: 0 },
    { itemId: 'pill_qi', qtyMin: 2, qtyMax: 3, minEra: 0 },
    { itemId: 'antibiotic', qtyMin: 2, qtyMax: 3, minEra: 1 },
    { itemId: 'bloodginseng', qtyMin: 2, qtyMax: 3, minEra: 1 },
    { itemId: 'pill_foundation', qtyMin: 1, qtyMax: 2, minEra: 2 },
    { itemId: 'star_flower', qtyMin: 2, qtyMax: 3, minEra: 2 },
    { itemId: 'star_tea', qtyMin: 1, qtyMax: 2, minEra: 3 },
    { itemId: 'peach_elixir', qtyMin: 1, qtyMax: 2, minEra: 3 },
    { itemId: 'shield_core', qtyMin: 1, qtyMax: 2, minEra: 3 },
  ],
];

function buildDailyCommissionsForDay(game, day) {
  const era = game?.era || 0;
  const usedItems = new Set();
  const orders = [];
  let bonusMult = 1.0;
  if (game?.hasPolicy?.('mercantile')) bonusMult *= 1.15;
  try {
    const fb = getOwnedFactionBonuses(game);
    if (fb.sellMult) bonusMult *= (1 + fb.sellMult * 0.75);
  } catch (_) {}
  const ngTrade = Number(safeNgPlusMods(game)?.tradeMult ?? safeNgPlusMods(game)?.tributeMult ?? 1);
  if (Number.isFinite(ngTrade) && ngTrade > 0 && ngTrade !== 1) {
    bonusMult *= ngTrade;
  }

  for (let slot = 0; slot < 3; slot++) {
    const rawPool = COMMISSION_POOLS[slot] || COMMISSION_POOLS[0];
    let pool = rawPool.filter(spec => {
      const def = ITEMS[spec.itemId];
      if (!def || !def.price || usedItems.has(spec.itemId)) return false;
      if (era < (spec.minEra || 0)) return false;
      if (typeof spec.maxEra === 'number' && era > spec.maxEra) return false;
      if (def.minUnlock && !isSystemUnlocked(game, def.minUnlock)) return false;
      return true;
    });
    if (pool.length === 0) {
      pool = rawPool.filter(spec => ITEMS[spec.itemId]?.price > 0 && !usedItems.has(spec.itemId));
    }
    if (pool.length === 0) continue;

    const spec = pool[Math.floor(Math.random() * pool.length)];
    usedItems.add(spec.itemId);
    const def = ITEMS[spec.itemId];
    const qty = spec.qtyMin + Math.floor(Math.random() * (spec.qtyMax - spec.qtyMin + 1));
    const minPrem = slot === 2 ? 1.85 : 1.65;
    const maxPrem = slot === 2 ? 2.20 : 1.98;
    const premiumMult = +(minPrem + Math.random() * (maxPrem - minPrem)).toFixed(2);
    const baseUnit = Math.max(def.price, getBuyPrice(game, spec.itemId));
    const rewardCredits = Math.max(25, Math.round(def.price * qty * premiumMult * bonusMult));
    // 确保高溢价订单单价至少高于基础参考价 1.65×
    const finalCredits = Math.max(rewardCredits, Math.round(baseUnit * qty * (slot === 2 ? 1.55 : 1.4)));
    const rewardScience = 12 + era * 8 + slot * 6;
    const rewardReputation = 6 + slot * 3;
    const client = COMMISSION_CLIENTS[(day * 3 + slot * 2 + Math.floor(Math.random() * 2)) % COMMISSION_CLIENTS.length];

    orders.push({
      id: `comm_d${day}_${slot}`,
      day,
      slot,
      client: client.name,
      settlementId: client.settlementId,
      title: `${client.prefix}·${def.name}`,
      itemId: spec.itemId,
      itemName: def.name,
      icon: def.icon || '箱',
      qty,
      premiumMult,
      rewardCredits: finalCredits,
      rewardScience,
      rewardReputation,
      relationGain: 3 + slot,
      completed: false,
      desc: `${client.name} 以 ${premiumMult.toFixed(2)}× 高溢价限量收购 ${def.name} ×${qty}。`,
    });
  }
  return { day, orders };
}

/** 校验单笔每日悬赏订单字段合法性（拦截 null/未知物品/非正整数数量/非有限奖励） */
function sanitizeCommissionOrder(o, fallbackDay = 1) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return null;
  if (typeof o.id !== 'string' || !o.id.trim() || o.id.length > 64) return null;
  if (typeof o.itemId !== 'string' || !Object.hasOwn(ITEMS, o.itemId)) return null;
  const rawQty = o.qty ?? o.amount;
  if (typeof rawQty !== 'number' || !Number.isSafeInteger(rawQty) || rawQty < 1 || rawQty > 1e6) return null;
  const def = ITEMS[o.itemId];
  const safeReward = (val, alt, fb = 0) => {
    const v = val !== undefined ? val : alt;
    if (v === undefined || v === null) return fb;
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
    return Math.min(1e9, Math.round(v));
  };
  const rewardCredits = safeReward(o.rewardCredits, o.credits, Math.max(25, Math.round((def.price || 10) * rawQty * 1.65)));
  const rewardScience = safeReward(o.rewardScience, o.science, 12);
  const rewardReputation = safeReward(o.rewardReputation, o.rewardRep, 6);
  if (rewardCredits === null || rewardScience === null || rewardReputation === null) return null;
  const rawPrem = o.premiumMult ?? o.mult;
  const premiumMult = (typeof rawPrem === 'number' && Number.isFinite(rawPrem) && rawPrem >= 1 && rawPrem <= 5)
    ? +rawPrem.toFixed(2)
    : 1.65;
  const completed = Boolean(o.completed === true || o.done === true);
  return {
    ...o,
    id: o.id.trim(),
    day: (typeof o.day === 'number' && Number.isSafeInteger(o.day) && o.day >= 1) ? o.day : fallbackDay,
    itemId: o.itemId,
    itemName: typeof o.itemName === 'string' && o.itemName.trim() ? o.itemName.trim().slice(0, 48) : def.name,
    icon: typeof o.icon === 'string' && o.icon ? o.icon.slice(0, 8) : (def.icon || '箱'),
    qty: rawQty,
    premiumMult,
    rewardCredits,
    rewardScience,
    rewardReputation,
    relationGain: (typeof o.relationGain === 'number' && Number.isFinite(o.relationGain) && o.relationGain >= 0) ? Math.min(50, Math.round(o.relationGain)) : 3,
    completed,
    done: completed,
  };
}

/** 刷新每日灵市高价悬赏订单（默认仅跨日刷新，传 force=true 强制重随） */
export function refreshDailyCommissions(game, force = false) {
  if (!game) return [];
  const day = game.day || 1;
  // 兼容若旧档误存为数组或非法原语
  if (Array.isArray(game.dailyCommissions)) {
    game.dailyCommissions = { day, orders: game.dailyCommissions };
  } else if (game.dailyCommissions !== null && game.dailyCommissions !== undefined && typeof game.dailyCommissions !== 'object') {
    game.dailyCommissions = null;
  }
  if (!force && game.dailyCommissions && game.dailyCommissions.day === day && Array.isArray(game.dailyCommissions.orders)) {
    const cleanOrders = game.dailyCommissions.orders
      .map((o) => sanitizeCommissionOrder(o, day))
      .filter(Boolean);
    if (cleanOrders.length > 0) {
      game.dailyCommissions.orders = cleanOrders;
      return cleanOrders;
    }
  }
  game.dailyCommissions = buildDailyCommissionsForDay(game, day);
  return game.dailyCommissions.orders;
}

/** 获取当日 3 笔灵市高价悬赏订单数组 */
export function getDailyCommissions(game) {
  if (!game) return [];
  return refreshDailyCommissions(game, false);
}

/** 交付并完成指定悬赏订单 */
export function completeCommission(game, id) {
  if (!game || typeof id !== 'string' || !id) return { ok: false, msg: '无效的悬赏订单。' };
  const orders = getDailyCommissions(game);
  const order = orders.find(o => o && o.id === id);
  if (!order) return { ok: false, msg: '该悬赏订单已过期或不存在。' };
  if (order.completed) {
    const msg = `订单【${order.title}】今日已完成！`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  const have = Math.floor(game.inv?.[order.itemId] || 0);
  if (have < order.qty) {
    const msg = `物资不足：需要 ${order.itemName} ×${order.qty}（当前 ${have}）`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }

  const spentOrder = _consumeMarketLedgerStock(game, order.itemId, order.qty);
  if (!spentOrder?.ok) {
    const msg = `物资不足：需要 ${order.itemName} ×${order.qty}（当前 ${have}）`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  game.addItem('credits', order.rewardCredits);
  game.addItem('science', order.rewardScience);
  order.completed = true;
  if (!game.stats) game.stats = {};
  game.stats.marketTrades = (game.stats.marketTrades || 0) + 1;
  game.stats.commissionsDone = (game.stats.commissionsDone || 0) + 1;
  game.stats.sectReputation = (game.stats.sectReputation || 0) + order.rewardReputation;
  if (order.settlementId && order.relationGain) {
    adjustSettlementRelation(game, order.settlementId, order.relationGain);
  }

  game.audio?.play('coin');
  const msg = `完成商行悬赏【${order.title}】：+${order.rewardCredits} 灵币 · +${order.rewardScience} 科研 · 声望 +${order.rewardReputation}！`;
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  evaluateTutorial(game);
  return {
    ok: true,
    order,
    rewardCredits: order.rewardCredits,
    rewardScience: order.rewardScience,
    rewardReputation: order.rewardReputation,
    msg,
  };
}

export function updateWorldTimeAndEconomy(game, dt) {
  // 噪音缓慢衰减
  game.noiseLevel = Math.max(0, game.noiseLevel - dt * 3.5);

  // 昼夜流逝 (1小时 = 4秒，1日 = 96秒)
  const prevHour = game.timeOfDay;
  game.timeOfDay += dt * 0.25;

  // 日落血月检测 (常规每 4 日；若轮回 NG+ 血月节奏倍率 ≥ 1.3 则加快至每 3 日夜间爆发)
  const ngMods = safeNgPlusMods(game);
  const ngPace = clampNum(Number(ngMods?.bloodMoonPaceMult ?? ngMods?.wormholeRateMult ?? 1) || 1, 0.5, 2.0);
  const isBloodNightDay = bloodMoonDue(game.day, ngPace);
  const alarmHour = isBloodNightDay && operatingSite(game,'beacon') ? 7 : 11;
  if (isBloodNightDay && prevHour < alarmHour && game.timeOfDay >= alarmHour && !game.bloodMoonWave?.active && !game.bloodMoonWarning) {
    // 烽火在日出后传至山门，增加 16 秒整备时间，仍然酉时开战。
    const warnSec = (18 - game.timeOfDay) * 4 + dt;
    game.bloodMoonWarning = warnSec;
    game.addLog(`今夜有三波魔尸来袭。酉时鸣角，卯时退潮。可用灵稻或仙膳备守山餐。`, 'warn');
    game.toast('今夜守山 · 备餐可使全宗门人每波回血', 'warn');
  }
  if (game.bloodMoonWarning > 0) {
    game.bloodMoonWarning -= dt;
    if (game.bloodMoonWarning <= 0) {
      game.bloodMoonWarning = 0;
      startBloodMoonSiege(game);
    }
  }
  // 三波预警血月守城主更新循环（来袭方位倒计时 → 刷波 → 计数清场 → 三波凯旋战报）
  updateBloodMoonWave(game, dt);

  // P0-12：轮回 NG+ 血月心魔压迫（黑夜黑暗消耗已由 entities.js 乘入 sanityDrainMult，此处仅叠加血月额外侵蚀避免重复扣减）
  const ngSanityMult = getEffectiveSanityDrainMult(game);
  if (ngSanityMult > 1 && dt > 0 && game.player && !game.hasWonderTaiji && !hasDaoSkill(game, 'unity_heaven')) {
    const p = game.player;
    if (game.isBloodMoon && !p.seatedAtPalace) {
      p.sanity = Math.max(0, (p.sanity ?? 100) - dt * 1.4 * (ngSanityMult - 1));
    }
  }

  // 无波次信息的旧档仍可在破晓时恢复常态。
  if (game.isBloodMoon && prevHour < 6 && game.timeOfDay >= 6 && !game.bloodMoonWave?.active) {
    game.isBloodMoon = false;
    game.weather = WEATHERS[0];
    try { cleanupAllyReinforcements(game); } catch (_) {}
    game.addLog('黎明破晓，血月退散，宗门成功熬过尸潮！', 'good');
    addSectMemory(game, '熬过血月尸潮，劫后余生', 6, 1.5, 'blood_survived');
  }

  // 每日 06:00 晨钟：自动派发今日青云灵市农产合约并清理过期合约
  if (prevHour < 6 && game.timeOfDay >= 6) {
    try {
      FarmEconomy.expireContracts(game, game.day);
      FarmEconomy.generateDailyOffers(game, game.day);
    } catch (_) {}
  }

  // 跨日结算
  if (game.timeOfDay >= 24) {
    game.timeOfDay -= 24;
    game.day += 1;
    onNewDay(game);
  }

  // 誓约【同心合剑】共鸣倒计时衰减
  if ((game._oathResonanceTimer || 0) > 0) {
    game._oathResonanceTimer = Math.max(0, game._oathResonanceTimer - dt);
    if (game._oathResonanceTimer <= 0) {
      game._oathResonanceReady = false;
    }
  }

  // 实体行商车队 22:00 离场检测
  updateVisitingCaravan(game);

  // 四季仙侠佳节状态同步与孔明灯漂浮动画更新
  syncFestivalState(game, dt);

  // v3.4.0 表世界全部农作物（核心区+外域区块）统一收归权威田园引擎 Farming.stepFarm 推进，彻底消灭重复双写！
  if (game.worlds?.surface) {
    const prevShipDay = game.farmEconomy?.lastShippingDay || 0;
    Farming.stepFarm(game, dt);
    const curShipment = game.farmEconomy?.lastShipment;
    if (curShipment && (game.farmEconomy?.lastShippingDay || 0) > prevShipDay) {
      _notifyShippingSettlement(game, { ok: true, ...curShipment });
    }
  }

  // 天道叙事来信计时器（v3.2.3 零打扰 + 战斗免打扰：Day 1–2 绝不发随机来信，激战中暂停倒计时，Day 3+ 放宽间隔且队列 ≥2 封时不堆积）
  const storyDay = Math.max(1, Math.floor(Number(game.day) || 1));
  const pendingQueue = getPendingLetters(game);
  const inCombat = isPlayerInIntenseCombat(game);
  if (storyDay < MIN_AUTO_STORY_DAY) {
    if (!Number.isFinite(game.storytellerTimer) || game.storytellerTimer < 60) {
      game.storytellerTimer = 95;
    }
  } else if (inCombat) {
    if (!Number.isFinite(game.storytellerTimer) || game.storytellerTimer < 20) {
      game.storytellerTimer = 25;
    }
  } else if (
    game.activeLayer === 'surface'
    && !game.activeEvent
    && !game.isBloodMoon
    && !game.bloodMoonWave?.active
    && !game.expeditions?.active
  ) {
    game.storytellerTimer = (Number.isFinite(game.storytellerTimer) ? game.storytellerTimer : 140) - dt;
    if (game.storytellerTimer <= 0) {
      if (pendingQueue.length >= AUTO_LETTER_SOFT_CAP) {
        game.storytellerTimer = 75 + Math.random() * 45;
      } else {
        game.storytellerTimer = 165 + Math.random() * 85;
        triggerStorytellerEvent(game, null, { auto: true });
      }
    }
  }

  // 脱离激战后平滑释放战中延后的非紧急里程碑/旁白
  if (!inCombat && Array.isArray(game._deferredMilestones) && game._deferredMilestones.length > 0) {
    _flushDeferredMilestones(game);
  }

  // 门人心境思绪：让心情真实收敛到「基准 + 逐条思绪之和」，并结算护镖契约
  updateDiscipleMoodThoughts(game, dt);

  // 渐进式新手引导章节进度与系统解锁检测
  evaluateTutorial(game);

  // 任务进度自动检测
  evaluateQuests(game);
}

// 旧世废墟周期刷新：每5天直接委托 WorldMod.respawnRuins 刷新全部已搜刮废墟遗珍点（杜绝重复嵌套遍历 tiles）
export function refreshLootedRuins(game) {
  const world = game?.worlds?.surface;
  if (!world) return 0;

  let refreshed = 0;
  if (typeof WorldMod.respawnRuins === 'function') {
    const res = WorldMod.respawnRuins(world);
    refreshed = (typeof res === 'number' && Number.isFinite(res) && res > 0) ? Math.floor(res) : 0;
  } else if (typeof WorldMod.forEachLoadedTile === 'function') {
    WorldMod.forEachLoadedTile(world, (t) => {
      if (t?.ruin && t.ruin.looted) {
        t.ruin.looted = false;
        WorldMod.markTileDirty?.(world, t);
        refreshed++;
      }
    });
  }

  if (refreshed > 0) {
    recordRoutine(game, '废墟补给已至', '东侧旧墟有 ' + refreshed + ' 处可再探取 · 靠近按 F');
  }
  return refreshed;
}

function sanitizeOptionalDay(v) {
  if (typeof v !== 'number') return null;
  if (!Number.isFinite(v) || v < 1) return null;
  return Math.floor(v);
}

function sanitizeSectMemories(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const m of list) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
    const label = typeof m.label === 'string' ? m.label.trim().slice(0, 80) : '';
    const rawId = typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 80) : label;
    if (!label || !rawId || rawId === '__proto__' || rawId === 'constructor' || rawId === 'prototype') continue;
    if (typeof m.delta !== 'number' || !Number.isFinite(m.delta)) continue;
    const delta = Math.max(-50, Math.min(50, Math.round(m.delta)));
    if (delta === 0) continue;
    if (typeof m.until !== 'number' || !Number.isFinite(m.until) || m.until <= 0) continue;
    if (seen.has(rawId)) continue;
    seen.add(rawId);
    out.push({ id: rawId, label, delta, until: m.until });
    if (out.length >= 14) break;
  }
  return out;
}

/**
 * 复位旧外交与策略层跨槽瞬态时间戳/宗门集体记忆/缓存（P0-13 / P1-06）：
 * 在切换存档槽位、导入存档、开新局或 NG+ 轮回转生前调用，彻底隔离 A/B 槽位状态。
 */
export function resetLegacyDiplomacyState(game) {
  if (!game || typeof game !== 'object') return null;
  game._lastLivingWorldDiploDay = null;
  game._lastRaidDay = null;
  game._nextCaravanDay = null;
  game._announcedFestivalKey = null;
  game._forcedFestival = null;
  game._forcedFestivalDay = null;
  game._cosmicTradeTreaty = null;
  game._escortContract = null;
  game._oathResonanceReady = false;
  game._oathResonanceTimer = 0;
  game._oathResonanceNames = null;
  game._moodEnvCache = null;
  game._fengshuiCache = null;
  game._moodTick = 0;
  game._bondEvalTick = 0;
  game._recentEventIds = [];
  game.sectMemories = [];
  game.pendingLetters = [];
  game._deferredMilestones = [];
  game.cosmicForesight = null;
  game.sectFengshui = null;
  game._pendingWinterBoss = false;
  return {
    lastLivingWorldDiploDay: null,
    lastRaidDay: null,
    nextCaravanDay: null,
    announcedFestivalKey: null,
    cosmicTradeTreaty: null,
    sectMemories: [],
    pendingLetters: [],
  };
}

/**
 * 序列化旧外交同日防重、劫掠冷却时间戳、宗门集体记忆与未读信函队列（Schema v4/v5 持久化），
 * 保证存读档同日绝不二次发钱/劫掠、记忆不串槽，且血月胜报等未读奖励 100% 留存！
 */
export function serializeLegacyDiplomacyState(game) {
  if (!game || typeof game !== 'object') {
    return {
      lastLivingWorldDiploDay: null,
      lastRaidDay: null,
      nextCaravanDay: null,
      announcedFestivalKey: null,
      cosmicTradeTreaty: null,
      sectMemories: [],
      pendingLetters: [],
    };
  }
  const treaty = game._cosmicTradeTreaty;
  const cleanTreaty = (
    treaty && typeof treaty === 'object' && !Array.isArray(treaty) &&
    Number.isFinite(Number(treaty.daily)) && Number(treaty.daily) >= 0 &&
    Number.isFinite(Number(treaty.daysLeft)) && Number(treaty.daysLeft) > 0
  )
    ? { daily: Math.floor(Number(treaty.daily)), daysLeft: Math.min(30, Math.floor(Number(treaty.daysLeft))) }
    : null;
  return {
    lastLivingWorldDiploDay: sanitizeOptionalDay(game._lastLivingWorldDiploDay),
    lastRaidDay: sanitizeOptionalDay(game._lastRaidDay),
    nextCaravanDay: sanitizeOptionalDay(game._nextCaravanDay),
    announcedFestivalKey: (typeof game._announcedFestivalKey === 'string' && game._announcedFestivalKey.length > 0 && game._announcedFestivalKey.length <= 64)
      ? game._announcedFestivalKey
      : null,
    cosmicTradeTreaty: cleanTreaty,
    sectMemories: sanitizeSectMemories(game.sectMemories),
    pendingLetters: serializePendingLetters(game),
  };
}

/**
 * 从存档快照水合旧外交与策略层时间戳、宗门集体记忆与未读信函队列（#32）：
 * 先全量清零复位再校验写入，并通过事件注册表重建未读信函抉择回调，缺失字段/旧档默认 null/[] 绝不沿用上一槽位残留。
 */
export function hydrateLegacyDiplomacyState(game, data = null) {
  if (!game || typeof game !== 'object') return null;
  resetLegacyDiplomacyState(game);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    try { game.ui?.renderPendingLetters?.(); } catch (_) {}
    return serializeLegacyDiplomacyState(game);
  }
  const src = (data.legacyDiplomacy && typeof data.legacyDiplomacy === 'object' && !Array.isArray(data.legacyDiplomacy))
    ? data.legacyDiplomacy
    : data;

  game._lastLivingWorldDiploDay = sanitizeOptionalDay(src.lastLivingWorldDiploDay ?? src._lastLivingWorldDiploDay);
  game._lastRaidDay = sanitizeOptionalDay(src.lastRaidDay ?? src._lastRaidDay);
  game._nextCaravanDay = sanitizeOptionalDay(src.nextCaravanDay ?? src._nextCaravanDay);
  const festKey = src.announcedFestivalKey ?? src._announcedFestivalKey;
  game._announcedFestivalKey = (typeof festKey === 'string' && festKey.length > 0 && festKey.length <= 64) ? festKey : null;
  const treaty = src.cosmicTradeTreaty ?? src._cosmicTradeTreaty;
  if (treaty && typeof treaty === 'object' && !Array.isArray(treaty)) {
    const daily = Number(treaty.daily);
    const daysLeft = Number(treaty.daysLeft);
    if (Number.isFinite(daily) && daily >= 0 && Number.isFinite(daysLeft) && daysLeft > 0) {
      game._cosmicTradeTreaty = { daily: Math.floor(daily), daysLeft: Math.min(30, Math.floor(daysLeft)) };
    }
  }
  game.sectMemories = sanitizeSectMemories(src.sectMemories ?? data.sectMemories);
  hydratePendingLetters(game, data.pendingLetters ?? src.pendingLetters ?? null);
  return serializeLegacyDiplomacyState(game);
}

// 九州活世界外交：敌对势力派劫掠队偷袭 + 友好/结盟城池派遣商队赠礼（P1-06：严格仅限独立城池 + 同日幂等）
export function processLivingWorldDiplomacy(game, opts = {}) {
  const world = game?.worlds?.surface;
  if (!world || !Array.isArray(game.settlements)) return { skipped: true, gifted: false, raided: false };
  const day = Math.max(1, Math.floor(game.day || 1));
  const forceStep = !!(opts?.forceStep || opts?.force);
  if (!forceStep && Number.isFinite(game._lastLivingWorldDiploDay) && game._lastLivingWorldDiploDay === day) {
    return { skipped: true, gifted: false, raided: false };
  }
  game._lastLivingWorldDiploDay = day;

  let gifted = false;
  let raided = false;

  // 1. 友好/盟友独立城池 (isCityIndependent && relation >= 70) 定期派遣贸易商队赠礼
  const friendlyCities = game.settlements.filter(s => isCityIndependent(s) && (s.relation || 0) >= 70);
  if (friendlyCities.length > 0 && (game.day % 2 === 0 || Math.random() < 0.55)) {
    gifted = true;
    const st = friendlyCities[Math.floor(Math.random() * friendlyCities.length)];
    const factionName = FACTIONS[st.faction]?.name || st.faction;
    let passTollExtra = 0;
    try {
      const pSum = PassSiegeMod.getPassDefenseSummary(game);
      if (pSum?.securedCount > 0) passTollExtra = pSum.securedCount * 10;
    } catch (_) {}
    const creditGift = 75 + Math.floor(Math.random() * 55) + game.era * 15 + passTollExtra;
    game.addItem('credits', creditGift);

    let extraTxt = '';
    if (st.faction === 'merchant') {
      game.addItem('seed_cyberwheat', 2, {campDelivery:true});
      game.addItem('spirit_wine', 1, {campDelivery:true});
      extraTxt = '+2 光伏灵麦种、+1 青云百花灵酿';
    } else if (st.faction === 'sword') {
      game.addItem('iron', 6, {campDelivery:true});
      game.addItem('pill_qi', 2, {campDelivery:true});
      extraTxt = '+6 精铁锭、+2 聚气丹';
    } else if (st.faction === 'mojia') {
      game.addItem('chip', 2, {campDelivery:true});
      game.addItem('copper', 6, {campDelivery:true});
      game.addItem('science', 25);
      extraTxt = '+2 符篆芯片、+6 赤铜线、+25 科研';
    } else if (st.faction === 'corp') {
      game.addItem('ammo', 25, {campDelivery:true});
      game.addItem('battery', 2, {campDelivery:true});
      extraTxt = '+25 灵能弹药、+2 聚灵电池';
    } else if (st.faction === 'tianting') {
      game.addItem('spirit_stone', 6, {campDelivery:true});
      game.addItem('chip', 3, {campDelivery:true});
      extraTxt = '+6 纯化灵石、+3 符篆芯片';
    } else {
      game.addItem('spirit_stone', 4, {campDelivery:true});
      game.addItem('scrap', 4, {campDelivery:true});
      extraTxt = '+4 纯化灵石、+4 现代废料';
    }

    game.audio?.play('coin');
    recordRoutine(game, `友好商队！【${st.name}】赠礼 +${creditGift} 灵币与特产！`,
      `九州商路：【${factionName}·${st.name}】(关系 ${st.relation}) 派来友好商队赠礼：+${creditGift} 灵石币，${extraTxt}！`);
  }

  // 2. 敌对独立城池 (isCityIndependent && relation < -50，排除已附庸/归附城池) 偶尔派出劫掠队袭扰本宗（避开前2日与血月日）
  const hostileCities = game.settlements.filter(s => isCityIndependent(s) && (s.relation || 0) < -50);
  const daysSinceRaid = Number.isFinite(game._lastRaidDay) ? (day - game._lastRaidDay) : Infinity;
  const ngDiploPace = clampNum(Number(safeNgPlusMods(game)?.bloodMoonPaceMult ?? safeNgPlusMods(game)?.wormholeRateMult ?? 1) || 1, 0.5, 2.0);
  const isBloodDay = bloodMoonDue(day, ngDiploPace);
  if (
    hostileCities.length > 0 &&
    day >= 3 &&
    !game.isBloodMoon && !isRegrouping(game) &&
    !isBloodDay &&
    daysSinceRaid >= 2 &&
    Math.random() < 0.45
  ) {
    const st = hostileCities[Math.floor(Math.random() * hostileCities.length)];
    const factionName = FACTIONS[st.faction]?.name || st.faction;

    const plan = getFactionRaidPlan(game, st);
    const count = plan.kinds.length;
    const cx = world.spawnX * TILE_SIZE + 16;
    const cy = world.spawnY * TILE_SIZE + 16;
    const sectCenter = { x: cx, y: cy };
    const baseAngle = Math.random() * Math.PI * 2;
    const scale = (1 + game.era * 0.12) * (plan.scaleMult || 1);

    let spawnedCount = 0;
    for (let i = 0; i < count; i++) {
      const ang = baseAngle + (i - count / 2) * 0.18;
      const dist = 420 + Math.random() * 90;
      const prefTarget = { x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist };
      const pt = resolveReachableSpawn(world, {
        origin: sectCenter,
        target: prefTarget,
        reachTarget: sectCenter,
        unit: 'px',
        minDistance: 260,
        maxDistance: 620,
        clearanceRadius: 0,
        avoidRock: true,
        isHostile: true,
      });
      if (!pt) continue;
      const kind = plan.kinds[i];
      const en = createEnemy(kind, pt.x, pt.y, scale);
      joinSortie(game,en);
      game.enemies.surface.push(en);
      spawnedCount++;
    }

    if (spawnedCount > 0) {
      raided = true;
      game._lastRaidDay = day;
      const leader = plan.profile ? `${plan.profile.leaderTitle}「${plan.profile.leaderName}」` : '';
      game.audio?.play('warn');
      game.toast(`敌对劫掠！【${st.name}】${plan.flavor ? '：' + plan.flavor : `派出 ${spawnedCount} 名劫匪偷袭宗门`}！`, 'warn');
      game.addLog(`九州军情：敌对势力【${factionName}·${st.name}】(关系 ${st.relation}) ${leader ? leader + '下令，' : ''}${spawnedCount} 人劫掠队突袭山门！${plan.profile ? '（' + plan.profile.fightStyle + '）' : ''}攻占该城或遣使赠礼可根除袭扰！`, 'warn');
    }
  }
  return { skipped: false, gifted, raided };
}

function onNewDay(game) {
  recallStrays(game,isDailyWildEnemy);
  // 每3天轮换节气/季节
  if ((game.day - 1) % 3 === 0) {
    game.seasonIdx = (game.seasonIdx + 1) % SEASONS.length;
    if (game.seasonIdx === 0) game.year += 1;
    const s = SEASONS[game.seasonIdx];
    recordRoutine(game, `节气更迭：进入【${s.name}】！`,
      `节气轮回进入【${s.name}】，青云灵市物价随之波动。`);

    // 冬季触发寒冬Boss【昆仑独眼妖王】（MT-02：统一经 World.findReachableSpawn 解析无山岩可达点，绝不写死坐标刷进山岩）
    if (s.id === 'winter' && game.day >= 9) {
      trySpawnWinterBoss(game);
    }
  } else if (game._pendingWinterBoss && SEASONS[game.seasonIdx]?.id === 'winter' && game.day >= 9) {
    trySpawnWinterBoss(game);
  }

  // 更新天气
  const s = SEASONS[game.seasonIdx];
  if (!game.isBloodMoon) {
    const r = Math.random();
    if (s.id === 'winter' && r < 0.55) game.weather = WEATHERS.find(w => w.id === 'snow');
    else if (r < 0.25) game.weather = WEATHERS.find(w => w.id === 'rain');
    else if (r < 0.42) game.weather = WEATHERS.find(w => w.id === 'fog');
    else game.weather = WEATHERS[0];
  }

  emitGameEvent(game, STANDARD_GAME_EVENTS.DAY_STARTED, {
    day: game.day,
    year: game.year,
    seasonIdx: game.seasonIdx,
    seasonId: s?.id || 'spring',
    weatherId: game.weather?.id || 'clear',
  });

  // 刷新灵市物价、每日 3 笔高价商行悬赏订单、农产合约过期/刷新与午夜出货箱自动结算
  refreshMarketPrices(game);
  try { refreshDailyCommissions(game, true); } catch (_) {}
  try {
    const shipRes = FarmEconomy.processShippingBin(game, 'midnight');
    _notifyShippingSettlement(game, shipRes);
    FarmEconomy.expireContracts(game, game.day);
    if ((game.timeOfDay ?? 0) >= 6) {
      FarmEconomy.generateDailyOffers(game, game.day);
    }
  } catch (_) {}
  try { SandboxFusion.onNewDayFusion?.(game); } catch (_) {}

  // 每5天刷新被搜刮过的现代废墟物资点
  if (game.day > 1 && game.day % 5 === 0) {
    refreshLootedRuins(game);
  }

  // 九州附属城池每日朝贡税收（叠加时代/科技/国策加成 + 朝贡分舵车队物资）
  const tribute = collectTribute(game);
  let taxTotal = tribute.tax;
  const sciTribute = tribute.science;
  const branchCount = tribute.branches;
  if (branchCount > 0) {
    game.addItem('iron', branchCount * 6, { toWarehouse: true, campDelivery:true });
    game.addItem('spirit_stone', branchCount * 4, { toWarehouse: true, campDelivery:true });
  }
  if (game.wonderBuffs?.railFreight) {
    game.addItem('iron_ore', 16, { toWarehouse: true, campDelivery:true });
    game.addItem('copper_ore', 12, { toWarehouse: true, campDelivery:true });
    game.addItem('scrap', 10, { toWarehouse: true, campDelivery:true });
    game.addItem('credits', 60);
    game.addLog('【旧世磁浮货运专线】早班货列抵港：+16 玄铁矿、+12 赤铜矿、+10 废料已入宗门仓库，+60 灵币！', 'good');
  }
  if (taxTotal > 0) {
    const eraDef = ERAS[game.era];
    if (eraDef?.taxBonus) taxTotal = Math.round(taxTotal * (1 + eraDef.taxBonus));
    if (game.hasTech('war_logistics')) taxTotal = Math.round(taxTotal * 1.3);
    if (game.hasPolicy('mercantile')) taxTotal = Math.round(taxTotal * 1.4);
    const ngTribMult = Number(safeNgPlusMods(game)?.tributeMult ?? safeNgPlusMods(game)?.tradeMult ?? 1);
    if (Number.isFinite(ngTribMult) && ngTribMult > 0 && ngTribMult !== 1) {
      taxTotal = Math.round(taxTotal * ngTribMult);
    }
    game.addItem('credits', taxTotal);
    game.addItem('science', sciTribute);
    game.audio?.play('coin');
    game.addLog(`九州附属城池上缴每日贡税，+${taxTotal} 灵石币，+${sciTribute} 科研点。`, 'gold');
  }

  // 已归附势力每日专属特产朝贡（万宝金脉 / 玄天剑意 / 墨家非攻天工 / 赤炎重工 / 拔除血月灾源 / 南天星轨）
  if (tribute.due.size) collectFactionSpecialtyTribute(game, tribute.due);

  // v2.9 四关商道每日关市税赋（每座稳固关隘每日为过关商队征收额外商税）
  try { collectDailyPassCaravanToll(game); } catch (_) {}

  // 诸天星域（星球/星系/银河/星海/宇宙/多元宇宙）每日朝贡
  collectCosmicTribute(game);

  // 九州活世界外交事件（友好商队赠礼 + 敌对势力劫掠）
  const diploRes = processLivingWorldDiplomacy(game);

  // P1-11：四关常规多阶段攻关（北/西/东/南完整 scout → warning → muster → assault）接入每日推进循环（严格遵守活跃/修缮/血月/冷却守卫）
  const pace = safeNgPlusMods(game);
  const reservedNight = bloodMoonDue(game.day, pace?.bloodMoonPaceMult ?? pace?.wormholeRateMult ?? 1);
  if (!reservedNight && !diploRes?.raided && !isRegrouping(game)
      && !game.raidDirector?.activeRaid && !game.raidDirector?.activeOffworld
      && typeof PassSiegeMod.maybeTriggerScheduledPassSiege === 'function') {
    try {
      const hostileCities = (game.settlements || []).filter((st) => isCityIndependent(st) && (st.relation || 0) < -30);
      let preferredPassId = null;
      if (hostileCities.length > 0) {
        const picked = hostileCities[Math.floor(Math.random() * hostileCities.length)];
        preferredPassId = getFactionRaidPlan(game, picked)?.targetPassId || null;
      }
      PassSiegeMod.maybeTriggerScheduledPassSiege(game, { source: 'daily', preferredPassId });
    } catch (_) {}
  }

  // 九州动态风云：六大势力 15 组双边关系每日演化、城际宣战/停战/复兴与外交使者派遣
  try { simulateDailyFactionWorld(game); } catch (_) {}
  if (!game.isBloodMoon && !game.bloodMoonWave?.active) {
    try { cleanupAllyReinforcements(game); } catch (_) {}
  } else {
    // P0-10：跨日即使血月尚未结束，也按期清理已过期或阵亡的临时盟友援军，杜绝永久滞留
    try { cleanupAllyReinforcements(game, { expiredOnly: true }); } catch (_) {}
  }

  // 四大伙伴羁绊每日自然增长
  try { tickCompanionAffinityDaily(game); } catch (_) {}

  // 深度门人性格词条每日宗门福利（灵膳神厨加餐 / 寻宝福星捡宝 / 丹道圣手炼丹 / 聚财童子创收 / 天工巧匠省料）
  try { tickDiscipleTraitDaily(game); } catch (_) {}

  // 佳节跨日清理：若非第 7 的倍数日且强制佳节来自前一日，则自然结束昨日佳节
  if (game._forcedFestival && game._forcedFestivalDay && game._forcedFestivalDay !== game.day) {
    game._forcedFestival = null;
    game._forcedFestivalDay = null;
  }
  if (game.festivalBuff && game.festivalBuff.day !== game.day) {
    game.festivalBuff = null;
  }
  syncFestivalState(game, 0);

  // 每 3~5 日造访宗门广场的实体行商车队
  if (!Number.isFinite(game._nextCaravanDay)) {
    game._nextCaravanDay = Math.max(3, (game.day || 1) + 2);
  }
  if (game.day >= game._nextCaravanDay && !game.isBloodMoon) {
    try { spawnVisitingCaravan(game, false); } catch (_) {}
    game._nextCaravanDay = game.day + 3 + Math.floor(Math.random() * 3);
  }

  // 诸天星盟贸易条约：条约期内每日跨维贸易分红
  const treaty = game._cosmicTradeTreaty;
  if (treaty && treaty.daysLeft > 0) {
    treaty.daysLeft -= 1;
    game.addItem('credits', treaty.daily);
    game.addItem('science', Math.round(treaty.daily * 0.15));
    game.addLog(`诸天星盟贸易条约分红：+${treaty.daily} 灵币、+${Math.round(treaty.daily * 0.15)} 科研（剩余 ${treaty.daysLeft} 日）。`, 'gold');
    if (treaty.daysLeft <= 0) game._cosmicTradeTreaty = null;
  }

  seasonalMigration(game, createBeast);
}

// ======================================================================
// 三波预警血月守城系统（每波 10s 来袭方位倒计时 + wave_horn + 递增战术魔军 + 凯旋战报）
// ======================================================================
const BLOOD_MOON_DIRS = [
  { key: 'east',  name: '东方', angle: 0 },
  { key: 'south', name: '南方', angle: Math.PI * 0.5 },
  { key: 'west',  name: '西方', angle: Math.PI },
  { key: 'north', name: '北方', angle: Math.PI * 1.5 },
];

function pickBloodMoonDir(prevKey = null) {
  const pool = BLOOD_MOON_DIRS.filter(d => d.key !== prevKey);
  return pool[Math.floor(Math.random() * pool.length)] || BLOOD_MOON_DIRS[0];
}

function getBloodMoonWaveUnitPool(wave, era) {
  const has = (k) => !!ENEMY_TYPES[k];
  if (wave <= 1) {
    return ['zombie', 'zombie', 'runner_zombie'];
  }
  if (wave === 2) {
    const p = ['runner_zombie', 'zombie', 'runner_zombie'];
    if (has('shield_sentinel')) p.push('shield_sentinel');
    if (has('qi_leech_priest')) p.push('qi_leech_priest');
    if (has('shadow_splitter')) p.push('shadow_splitter');
    else p.push('raider');
    return p;
  }
  // 第 3 波：全战术精英总攻
  const p = ['runner_zombie', 'runner_zombie'];
  if (has('shield_sentinel')) p.push('shield_sentinel');
  if (has('qi_leech_priest')) p.push('qi_leech_priest');
  if (has('volatile_golem')) p.push('volatile_golem');
  if (has('shadow_splitter')) p.push('shadow_splitter');
  if (era >= 2 && has('cave_golem')) p.push('cave_golem');
  if (p.length <= 2) p.push('raider', 'zombie');
  return p;
}

const INVALID_SPAWN_GROUNDS = new Set(['water', 'lava_moat', 'poison_moat', 'void_space', 'ruin_wall']);

function isValidLandSpawnTile(world, tx, ty) {
  if (!world) return false;
  const tile = typeof WorldMod.getTile === 'function'
    ? WorldMod.getTile(world, tx, ty, true)
    : ((tx >= 0 && ty >= 0 && tx < world.width && ty < world.height) ? world.tiles?.[ty]?.[tx] : null);
  if (!tile) return false;
  if (typeof WorldMod.hasMountainRock === 'function' && WorldMod.hasMountainRock(tile)) return false;
  if (tile.rock || tile.resource?.isMountainRock) return false;
  if (INVALID_SPAWN_GROUNDS.has(tile.ground)) return false;
  if (tile.building) {
    const def = BUILDINGS[tile.building.id];
    if (def?.solid || def?.blocksHostileOnly || tile.building.id === 'brick_wall' || tile.building.id === 'fortress_gate') {
      return false;
    }
  }
  if (typeof WorldMod.isTileBlocked === 'function') {
    try {
      if (WorldMod.isTileBlocked(world, tx, ty, false, true)) return false;
    } catch (_) {}
  }
  return true;
}

/** 血月刷怪与迷路回收通用陆地落点校验：优先走 World.findReachableSpawn，严格避开山岩/水域/不可达孤岛，无合法格返回 null */
function findSafeBloodMoonSpawn(world, cx, cy, baseAngle, baseDist = 420) {
  if (!world) return null;
  const sectCenter = { x: cx, y: cy };
  const prefTarget = {
    x: cx + Math.cos(baseAngle) * baseDist,
    y: cy + Math.sin(baseAngle) * baseDist,
  };
  if (typeof WorldMod.findReachableSpawn === 'function') {
    const isClose = baseDist <= 270;
    const p1 = WorldMod.findReachableSpawn(world, {
      origin: sectCenter,
      target: prefTarget,
      reachTarget: sectCenter,
      unit: 'px',
      minDistance: isClose ? Math.max(96, Math.round(baseDist * 0.65)) : 280,
      maxDistance: isClose ? Math.min(295, Math.round(baseDist + 40)) : Math.max(520, Math.round(baseDist + 140)),
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
    });
    if (p1) return { x: p1.x, y: p1.y };
    const p2 = WorldMod.findReachableSpawn(world, {
      origin: sectCenter,
      target: prefTarget,
      reachTarget: sectCenter,
      unit: 'px',
      minDistance: 64,
      maxDistance: 290,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
    });
    return p2 ? { x: p2.x, y: p2.y } : null;
  }

  const angleOffsets = [0, 0.14, -0.14, 0.28, -0.28, 0.44, -0.44, 0.65, -0.65, 0.95, -0.95, Math.PI];
  const distSteps = [0, -48, 48, -96, 80, -140, 110, -180, -64, 64, -120, -160];
  for (let attempt = 0; attempt < 12; attempt++) {
    const ang = baseAngle + angleOffsets[attempt];
    const dist = Math.max(190, baseDist + distSteps[attempt]);
    const rawX = cx + Math.cos(ang) * dist;
    const rawY = cy + Math.sin(ang) * dist;
    const pt = world?.isInfinite ? { x: rawX, y: rawY } : clampWorldCoord(world, rawX, rawY);
    const tx = Math.floor(pt.x / TILE_SIZE);
    const ty = Math.floor(pt.y / TILE_SIZE);
    if (isValidLandSpawnTile(world, tx, ty)) {
      return { x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
    }
  }
  const sx = world?.spawnX ?? Math.floor(cx / TILE_SIZE);
  const sy = world?.spawnY ?? Math.floor(cy / TILE_SIZE);
  const radii = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 5, 4, 3, 2, 1];
  for (const r of radii) {
    for (let k = 0; k < 16; k++) {
      const a = baseAngle + (k / 16) * Math.PI * 2;
      const tx = sx + Math.round(Math.cos(a) * r);
      const ty = sy + Math.round(Math.sin(a) * r);
      if (isValidLandSpawnTile(world, tx, ty)) {
        return { x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
      }
    }
  }
  return null;
}

function spawnSingleBloodMoonWave(game, bm) {
  const w = game.worlds?.surface;
  if (!w || !game.enemies?.surface) return 0;
  const cx = w.spawnX * TILE_SIZE + 16;
  const cy = w.spawnY * TILE_SIZE + 16;
  const baseCount = Math.min(18, 5 + Math.floor((game.day || 4) * 0.9));
  const waveFactor = bm.wave === 1 ? 0.75 : (bm.wave === 2 ? 0.95 : 1.15);
  const ngPace = clampNum(Number(safeNgPlusMods(game)?.bloodMoonPaceMult ?? safeNgPlusMods(game)?.wormholeRateMult ?? 1) || 1, 0.5, 2.0);
  const paceCountMult = ngPace > 1 ? Math.min(1.25, 1 + (ngPace - 1) * 0.4) : 1;
  const opening = muster(game, bm);
  let waveCount = opening?.count ?? Math.max(3, Math.round(baseCount * waveFactor * paceCountMult));

  // 攻陷白骨尸煞坛【拔除血月灾源】：尸潮规模永久减半
  let purged = false;
  try {
    const fb = getOwnedFactionBonuses(game);
    if (fb.bloodMoonMult < 1) {
      waveCount = Math.max(2, Math.round(waveCount * fb.bloodMoonMult));
      purged = true;
    }
  } catch (_) {}

  const pool = opening?.pool || getBloodMoonWaveUnitPool(bm.wave, game.era || 0);
  const scale = 1 + (game.era || 0) * 0.14 + (bm.wave - 1) * 0.12;
  const tag = `bm_d${game.day || 1}_w${bm.wave}_${Math.floor(Math.random() * 1e5)}`;
  bm.waveTag = tag;

  let spawnedActual = 0;
  for (let i = 0; i < waveCount; i++) {
    const spread = ((i / Math.max(1, waveCount - 1)) - 0.5) * 0.72;
    const ang = bm.dirAngle + spread + (Math.random() - 0.5) * 0.12;
    const dist = 410 + Math.random() * 140;
    const pt = findSafeBloodMoonSpawn(w, cx, cy, ang, dist);
    if (!pt) continue;
    const type = pool[i % pool.length];
    const en = createEnemy(type, pt.x, pt.y, scale);
    en.aggro = true;
    en._bloodMoonWaveTag = tag;
    en._bloodWaveTag = tag;
    game.enemies.surface.push(en);
    spawnedActual++;
  }

  bm.phase = 'fighting';
  bm.prepTimer = 0;
  bm.stragglerTimer = 0;
  bm.spawnedCount = spawnedActual;
  bm.remaining = spawnedActual;
  bm.totalSpawned = (bm.totalSpawned || 0) + spawnedActual;
  serveWatch(game);

  game.audio?.play?.('warn');
  const note = purged ? '（白骨尸煞坛已拔除，规模减半）' : '';
  game.toast?.(`【血月第 ${bm.wave}/${bm.totalWaves} 波】${spawnedActual} 只魔物自【${bm.dirName}】来袭！`, 'warn');
  game.addLog?.(`血月魔尸潮第 ${bm.wave}/${bm.totalWaves} 波爆发！${spawnedActual} 只魔物正从【${bm.dirName}】围攻宗门！${note}`, 'warn');

  // 第三波总攻：检测已完成羁绊终章誓约的伙伴，触发专属高光战场救场演出与【同心合剑】支援！
  if (bm.wave >= bm.totalWaves && !bm._oathRescueTriggered) {
    try { triggerBloodMoonOathRescue(game, bm); } catch (_) {}
  }
  return spawnedActual;
}

const OATH_COMPANION_META = {
  su_qingqiu:   { name: '苏清秋', icon: '战' },
  lin_shuang:   { name: '林霜',   icon: '雷' },
  taixu_fairy:  { name: '云渺',   icon: '桃' },
  shen_wanshan: { name: '沈万山', icon: '币' },
};

/** 查询已完成羁绊终章誓约的伙伴列表（兼容 game.stats.bonds[npcKey] = { completed: true, oath }） */
export function getCompletedBondOaths(game) {
  const bonds = game?.stats?.bonds;
  if (!bonds || typeof bonds !== 'object') return [];
  const list = [];
  for (const [key, meta] of Object.entries(OATH_COMPANION_META)) {
    const rec = bonds[key];
    if (rec && rec.completed) {
      list.push({
        key,
        name: meta.name,
        icon: meta.icon,
        oath: rec.oath || 'sworn',
        day: rec.day || 1,
        year: rec.year || 1,
      });
    }
  }
  return list;
}

/**
 * 血月第三波总攻 · 誓约伙伴高光战场救场演出：
 * 设置 game._oathResonanceReady = true（18s 同心合剑共鸣），全军振奋回血，
 * 苏清秋独守缺口释放全屏剑意支援，林霜/云渺/沈万山各自施展专属救场绝技！
 */
export function triggerBloodMoonOathRescue(game, bm = null) {
  if (!game) return { triggered: false, oaths: [] };
  const activeBm = bm || game.bloodMoonWave;
  if (activeBm?._oathRescueTriggered) return { triggered: false, oaths: [] };
  const oaths = getCompletedBondOaths(game);
  if (oaths.length === 0) return { triggered: false, oaths: [] };

  if (activeBm) activeBm._oathRescueTriggered = true;
  game._oathResonanceReady = true;
  game._oathResonanceTimer = 18;
  game._oathResonanceNames = oaths.map(o => o.name);

  // 1. 全军振奋回血 + 掌门气血灵气道心大振
  const p = game.player;
  if (p) {
    p.hp = Math.min(p.maxHp || 100, (p.hp || 0) + Math.round((p.maxHp || 100) * 0.35));
    p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + Math.round((p.maxQi || 100) * 0.45));
    p.sanity = 100;
    p.bleeding = 0;
  }
  for (const d of game.disciples || []) {
    if (d && d.hp > 0) {
      d.hp = Math.min(d.maxHp || 100, d.hp + Math.round((d.maxHp || 100) * 0.40));
      d.mood = 100;
    }
  }
  addSectMemory(game, '月下誓约共赴血月·全宗死战', 10, 2, 'oath_blood_rescue');

  const w = game.worlds?.surface;
  const cx = (w?.spawnX ?? 44) * TILE_SIZE + 16;
  const cy = (w?.spawnY ?? 44) * TILE_SIZE + 16;
  const dirName = activeBm?.dirName || '东方';
  const dirAngle = activeBm?.dirAngle ?? 0;
  const waveTag = activeBm?.waveTag || '';
  const waveEnemies = (game.enemies?.surface || []).filter(
    e => e && e.hp > 0 && (!waveTag || e._bloodMoonWaveTag === waveTag || e._bloodWaveTag === waveTag)
  );

  const acts = [];
  const byKey = Object.fromEntries(oaths.map(o => [o.key, o]));

  // 2a. 苏清秋：【同心合剑 · 独守缺口】全屏桃花剑意重创血月总攻
  if (byKey.su_qingqiu) {
    const isRomance = byKey.su_qingqiu.oath === 'romance';
    const su = (game.disciples || []).find(d => d && d.hp > 0 && d.name === '苏清秋');
    const callout = isRomance
      ? `掌门守好身后，${dirName}缺口——清秋替你一剑斩断！同心合剑！`
      : `生死之约岂敢忘怀！${dirName}缺口我来独守——同心合剑！`;
    if (su) {
      su.hp = su.maxHp;
      const guardPt = findSafeBloodMoonSpawn(w, cx, cy, dirAngle, 165);
      if (guardPt) {
        su.x = guardPt.x;
        su.y = guardPt.y;
      }
      su.bubble = { text: callout.slice(0, 28), timer: 6.5 };
    }
    const rawDmg = Math.round(55 + (p?.realm || 1) * 28);
    let hitCount = 0;
    for (const en of waveEnemies) {
      // 削减至多 55% 最大血量，让玩家与苏清秋联手收割最后决战
      const dmg = Math.min(rawDmg, Math.max(12, Math.floor((en.maxHp || en.hp || 80) * 0.55)));
      en.hp = Math.max(1, en.hp - dmg);
      en.hitFlash = 0.25;
      hitCount++;
      game.effects?.push({
        type: 'combo_slash',
        x: en.x, y: en.y,
        angle: Math.atan2(en.y - cy, en.x - cx),
        radius: 44, color: '#f472b6', life: 0.45, maxLife: 0.45,
      });
    }
    game.effects?.push({ type: 'shockwave', x: cx, y: cy, radius: 180, color: '#f472b6', life: 0.85, maxLife: 0.85 });
    try { game.spawnParticles?.(cx, cy, '#fbcfe8', 24, { gravity: 30, vyBias: -40, size: 3, flutter: true }); } catch (_) {}
    acts.push(`苏清秋发动【同心合剑】独守${dirName}缺口，桃花剑意重创 ${hitCount} 只血月魔物`);
  }

  // 2b. 林霜：【天工防线超载】修复炮塔城墙 + 补电池 + 雷弧轰击
  if (byKey.lin_shuang) {
    const lin = (game.disciples || []).find(d => d && d.hp > 0 && d.name === '林霜');
    if (lin) lin.bubble = { text: '防线电网我来超频！别想碰咱山门一根梁柱！', timer: 6.0 };
    forEachSurfaceBuilding(game, (t) => {
      const b = t.building;
      if (!b || b.blueprint || b.hostile) return;
      if (b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * 0.35));
    });
    game.addItem?.('battery', 2);
    for (const en of waveEnemies.slice(0, 4)) {
      en.hp = Math.max(1, en.hp - Math.round(35 + (game.era || 1) * 14));
      game.effects?.push({ type: 'lightning', x1: cx, y1: cy, x2: en.x, y2: en.y, color: '#38f9d7', life: 0.4 });
    }
    acts.push('林霜超频修复全宗防线并补给电池×2');
  }

  // 2c. 云渺：【千年桃华阵】全员净毒 + 全体魔物迟缓
  if (byKey.taixu_fairy) {
    if (p) { p.infected = 0; p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + 35); }
    for (const d of game.disciples || []) if (d && d.hp > 0) d.infected = 0;
    for (const en of waveEnemies) en.slowTimer = Math.max(en.slowTimer || 0, 5.0);
    game.effects?.push({ type: 'heal_ring', x: cx, y: cy, radius: 190, color: '#f472b6', life: 1.0, maxLife: 1.0 });
    acts.push('太虚仙子·云渺降下桃华灵阵净化尸毒并迟缓魔军');
  }

  // 2d. 沈万山：【青云镖队驰援】空投战地弹药与药膳
  if (byKey.shen_wanshan) {
    game.addItem?.('ammo', 40);
    game.addItem?.('bandage', 2);
    game.addItem?.('spirit_meal', 1);
    acts.push('沈万山率青云镖队驰援送达弹药×40与急救补给');
  }

  try { game.audio?.play?.('gong'); } catch (_) {}
  const lead = byKey.su_qingqiu ? '【同心合剑】苏清秋踏月驰援！' : `【誓约驰援】${oaths.map(o => o.name).join('、')}共赴血月决战！`;
  game.toast?.(`${lead}全军气血大振，同心共鸣激活 18 秒！`, 'good');
  game.addLog?.(`血月终波誓约救场：${acts.join('；')}！全军振奋回血，掌门【同心合剑】剑意就绪！`, 'gold');
  addSectChronicle(game, `血月第三波总攻之际，${oaths.map(o => o.name).join('、')}践诺驰援山门，力挽狂澜！`, 'bond');
  return { triggered: true, oaths, acts };
}

/** 启动三波预警血月守城（默认第 1 波按 NG+ 节奏 5~10s 来袭方位倒计时 + wave_horn；immediateFirstWave=true 则立即刷出第 1 波） */
export function startBloodMoonSiege(game, { immediateFirstWave = false, waveKey = null } = {}) {
  if (!game) return null;
  game.isBloodMoon = true;
  game.bloodMoonWarning = 0;
  const bloodWeather = WEATHERS.find(w => w.id === 'blood');
  if (bloodWeather) game.weather = bloodWeather;

  const ngPace = clampNum(Number(safeNgPlusMods(game)?.bloodMoonPaceMult ?? safeNgPlusMods(game)?.wormholeRateMult ?? 1) || 1, 0.5, 2.0);
  const prepSecs = Math.max(4, Math.round(6 / ngPace));
  const siegeId = typeof waveKey === 'string' && waveKey
    ? waveKey
    : `bm_d${game.day || 4}_${Math.floor(Math.random() * 1e5)}`;

  const dir = pickBloodMoonDir(null);
  const bm = {
    active: true,
    siegeId,
    wave: 1,
    totalWaves: 3,
    phase: 'prep',
    dirKey: dir.key,
    dirName: dir.name,
    dirAngle: dir.angle,
    prepTimer: immediateFirstWave ? 0 : prepSecs,
    prepDuration: prepSecs,
    waveTag: '',
    spawnedCount: 0,
    remaining: 0,
    kills: 0,
    totalSpawned: 0,
    rewardsClaimed: false,
    day: game.day || 4,
  };
  if (muster(game,bm)) bm.regroupThrough = bm.day + 1;
  game.bloodMoonWave = bm;

  try { game.audio?.play?.('wave_horn'); } catch (_) { game.audio?.play?.('warn'); }
  // P0-10：调用自带按 waveKey 幂等防重锁的盟友驰援入口，重复调用绝不双刷/双扣恩情
  try { deployAllyBloodMoonReinforcements(game, bm.siegeId); } catch (_) {}
  if (immediateFirstWave) {
    spawnSingleBloodMoonWave(game, bm);
  } else {
    game.toast?.(`【血月第 1/3 波】${dir.name}尸潮来袭 · ${prepSecs} 秒倒计时！`, 'warn');
    game.addLog?.(`血月战号吹响！【第 1/3 波】${dir.name}尸潮将于 ${prepSecs} 秒后抵近山门，快布防迎敌！`, 'warn');
  }
  return bm;
}

/** 取消或提前终止当前血月攻城，并立即礼送清理全部临时盟友援军 */
export function cancelBloodMoonSiege(game) {
  if (!game) return { ok: false, removedReinforcements: 0 };
  if (game.bloodMoonWave) {
    game.bloodMoonWave.active = false;
    game.bloodMoonWave.phase = 'cancelled';
  }
  game.isBloodMoon = false;
  game.bloodMoonWarning = 0;
  if (WEATHERS?.[0]) game.weather = WEATHERS[0];
  let removed = 0;
  try { removed = cleanupAllyReinforcements(game); } catch (_) {}
  return { ok: true, removedReinforcements: removed };
}

/** 每帧推进三波血月守城状态（倒计时 → 刷波 → 清场晋级 → 3/3 全歼凯旋战报） */
export function updateBloodMoonWave(game, dt) {
  const bm = game?.bloodMoonWave;
  if (!bm || !bm.active || !(dt > 0)) return;

  // 只回收本场带标记的活敌（包括分裂子体）。不走死亡链，不把退潮算作清场；
  // 在下一波生成/誓约驰援之前处理，旧档即使跨过多个黎明也只结算一次。
  const nights = Number.isSafeInteger(bm.day) ? game.day - bm.day
    : (game.timeOfDay >= 6 && game.timeOfDay < 18 ? 1 : 0);
  if (nights > 1 || (nights === 1 && game.timeOfDay >= 6)) {
    const surface = game.enemies?.surface || [];
    const tag = bm.waveTag;
    let withdrawn = 0;
    if (typeof tag === 'string' && tag) {
      for (let i = surface.length - 1; i >= 0; i--) {
        const e = surface[i];
        if (e?.hp > 0 && (e._bloodMoonWaveTag === tag || e._bloodWaveTag === tag)) {
          surface.splice(i, 1);
          withdrawn++;
        }
      }
    }
    // 恰在破晓前清完最后一波，仍让下方原有结算发一次奖。
    if (withdrawn || !tag || bm.phase !== 'fighting' || bm.wave !== bm.totalWaves || nights > 1) {
      cancelBloodMoonSiege(game);
      if (nights > 1 || game.timeOfDay >= 12 || !Number.isSafeInteger(bm.day)) markLateRelief(game);
      bm.remaining = 0;
      game.addLog?.('卯时退潮 · 残敌退去 ' + withdrawn + '，未全歼三波，不计战赏。', 'gold');
      game.toast?.('血月已退 · 可整军补给', 'good');
      return;
    }
  }

  if (bm.phase === 'prep') {
    bm.prepTimer = Math.max(0, (bm.prepTimer || 0) - dt);
    if (bm.prepTimer <= 0) {
      spawnSingleBloodMoonWave(game, bm);
    }
    return;
  }

  if (bm.phase === 'fighting') {
    // 兜底：若第 3 波从存档恢复且尚未触发誓约救场，此处补触发一次
    if (bm.wave >= bm.totalWaves && !bm._oathRescueTriggered) {
      try { triggerBloodMoonOathRescue(game, bm); } catch (_) {}
    }
    const aliveList = (game.enemies?.surface || []).filter(
      e => e && (e._bloodMoonWaveTag === bm.waveTag || e._bloodWaveTag === bm.waveTag) && e.hp > 0
    );
    const alive = aliveList.length;
    if (alive < bm.remaining) {
      bm.kills += (bm.remaining - alive);
      bm.remaining = alive;
      bm.stragglerTimer = 0;
    } else if (alive > bm.remaining) {
      // 裂影魔魅分裂出继承 _bloodWaveTag 的子体时同步修正剩余计数，绝不漏算
      bm.remaining = alive;
    }

    // 防迷路卡波回收：仅剩 ≤2 只怪且超过 35 秒未接近宗门外圈时，强制拉近至宗门外圈合法陆地并高亮方位
    if (alive > 0 && alive <= 2) {
      const w = game.worlds?.surface;
      const cx = (w?.spawnX ?? 44) * TILE_SIZE + 16;
      const cy = (w?.spawnY ?? 44) * TILE_SIZE + 16;
      const farStragglers = aliveList.filter(e => Math.hypot((e.x || 0) - cx, (e.y || 0) - cy) > 280);
      if (farStragglers.length > 0) {
        bm.stragglerTimer = (bm.stragglerTimer || 0) + dt;
        if (bm.stragglerTimer >= 35) {
          bm.stragglerTimer = 0;
          farStragglers.forEach((en, idx) => {
            const pt = findSafeBloodMoonSpawn(w, cx, cy, bm.dirAngle + idx * 0.25, 255);
            if (!pt) return;
            en.x = pt.x;
            en.y = pt.y;
            en.aggro = true;
            game.effects?.push({ type: 'shockwave', x: pt.x, y: pt.y, radius: 56, color: '#ef4444', life: 0.75, maxLife: 0.75 });
          });
          game.toast?.(`迷途血月残敌已引力拉近至宗门【${bm.dirName}】外圈！`, 'warn');
          game.addLog?.(`血月波次校验：${farStragglers.length} 只迷途残敌已被拉近至宗门【${bm.dirName}】外圈，速去清剿！`, 'warn');
        }
      } else {
        bm.stragglerTimer = 0;
      }
    } else {
      bm.stragglerTimer = 0;
    }

    if (alive === 0) {
      if (bm.wave < bm.totalWaves) {
        const prevWave = bm.wave;
        bm.wave += 1;
        const nextDir = pickBloodMoonDir(bm.dirKey);
        const ngPaceNext = clampNum(Number(safeNgPlusMods(game)?.bloodMoonPaceMult ?? safeNgPlusMods(game)?.wormholeRateMult ?? 1) || 1, 0.5, 2.0);
        const nextPrepSecs = Math.max(3, Math.round(4 / ngPaceNext));
        bm.dirKey = nextDir.key;
        bm.dirName = nextDir.name;
        bm.dirAngle = nextDir.angle;
        bm.phase = 'prep';
        bm.prepTimer = nextPrepSecs;
        bm.prepDuration = nextPrepSecs;
        try { game.audio?.play?.('wave_horn'); } catch (_) { game.audio?.play?.('warn'); }
        game.toast?.(`第 ${prevWave} 波全歼！【第 ${bm.wave}/${bm.totalWaves} 波】${nextDir.name}尸潮来袭 · ${nextPrepSecs} 秒！`, 'warn');
        game.addLog?.(`血月第 ${prevWave} 波击退！战号再鸣，【第 ${bm.wave}/${bm.totalWaves} 波】将于 ${nextPrepSecs} 秒后自【${nextDir.name}】强攻！`, 'warn');
      } else if (!bm.rewardsClaimed) {
        // 3/3 全歼：血月守城凯旋战报！
        bm.active = false;
        bm.phase = 'victory';
        bm.rewardsClaimed = true;
        game.isBloodMoon = false;
        game.weather = WEATHERS[0];
        try { cleanupAllyReinforcements(game); } catch (_) {}

        const era = game.era || 0;
        const coreKey = ITEMS.realm_core ? 'realm_core' : (ITEMS.mech_core ? 'mech_core' : 'spirit_stone');
        const coreAmt = coreKey === 'spirit_stone' ? 12 : 1;
        const spiritAmt = 10 + era * 4;
        const sciAmt = 55 + era * 20;
        const credAmt = 120 + era * 45;
        const repAmt = 25;

        game.addItem?.(coreKey, coreAmt);
        game.addItem?.('spirit_stone', spiritAmt);
        game.addItem?.('science', sciAmt);
        game.addItem?.('credits', credAmt);
        if (!game.stats) game.stats = {};
        game.stats.sectReputation = (game.stats.sectReputation || 0) + repAmt;
        game.stats.bloodMoonClears = (game.stats.bloodMoonClears || 0) + 1;

        addSectMemory(game, '血月三波守城大捷', 10, 2, 'blood_moon_triumph');
        addSectChronicle(game, `全宗浴血击退三波血月魔尸潮（斩妖 ${bm.kills} 只），缴获秘境阵芯与海量灵石！`, 'battle');

        try { game.audio?.play?.('achievement'); } catch (_) { game.audio?.play?.('gong'); }
        const coreName = ITEMS[coreKey]?.name || '秘境阵芯';
        const rewardSummary = `${coreName}×${coreAmt} · 纯化灵石×${spiritAmt} · 悟道科研 +${sciAmt} · 灵石币 +${credAmt} · 宗门声望 +${repAmt}`;
        game.toast?.(`血月三波守城大捷！获 ${coreName}×${coreAmt}、+${spiritAmt}灵石、+${sciAmt}科研！`, 'good');
        game.addLog?.(`【血月守城凯旋战报】全歼三波血月魔尸（共斩 ${bm.kills} 只）！已颁发战利品：${rewardSummary}！`, 'gold');

        // v3.2.3 (#32)：通过可序列化事件注册表构建【血月守城凯旋战报】并静默投递至右侧来信栏（读档 100% 还原全员 +25% 气血休整抉择！）
        const reportEv = buildBloodMoonReportEvent({
          day: Math.max(1, Math.floor(Number(game.day) || 1)),
          kills: Math.max(0, Math.floor(Number(bm.kills) || 0)),
          rewardSummary,
          healPct: 0.25,
        });
        triggerStorytellerEvent(game, reportEv, {
          kind: 'battle',
          templateId: 'blood_moon_report',
          payload: reportEv.payload,
        });
      }
    }
  }
}

// 兼容调用别名：devconsole 与外部模块可直接调用 startBloodMoonWaves(game) 触发 10s 方位倒计时首波
export function startBloodMoonWaves(game, opts) {
  return startBloodMoonSiege(game, opts);
}

// 兼容旧版调用入口：立即拉起三波血月守城并刷出第 1 波（第 2、3 波自动按 10s 方位预警推进）
export function spawnBloodMoonHorde(game) {
  return startBloodMoonSiege(game, { immediateFirstWave: true });
}

// 宗门科技演进与纪元晋升
export function researchTech(game, techId) {
  const tech = TECHS.find(t => t.id === techId);
  if (!tech) return false;
  if (game.unlockedTechs.includes(techId)) return false;
  for (const r of tech.reqs) {
    if (!game.unlockedTechs.includes(r)) {
      game.toast('尚未完成前置科技研究！', 'warn');
      return false;
    }
  }
  if ((game.inv.science || 0) < tech.cost) {
    game.toast(`悟道科研点不足（需要 ${tech.cost}）！建造【天工悟道书院】可快速积累`, 'warn');
    return false;
  }
  game.inv.science -= tech.cost;
  game.unlockedTechs.push(techId);
  game.audio?.play('gong');
  game.toast(`科技突破：【${tech.name}】研究完成！`, 'good');
  game.addLog(`文明演进：宗门掌握了【${tech.name}】！${tech.desc}`, 'gold');

  // 检查是否晋升新纪元并颁发纪元里程碑奖励
  const count = game.unlockedTechs.length;
  let newEra = game.era;
  for (const e of ERAS) {
    if (count >= e.reqTechs) newEra = e.id;
  }
  if (newEra > game.era) {
    game.era = newEra;
    const eraDef = ERAS[newEra];
    if (eraDef?.eraReward && Object.keys(eraDef.eraReward).length > 0) {
      for (const [k, v] of Object.entries(eraDef.eraReward)) {
        game.addItem(k, v);
      }
    } else {
      game.addItem('credits', 120 * newEra);
    }
    notifyMilestoneOrNarration(game, { id: 'era_' + newEra, title: '宗门 · ' + eraDef.name, desc: '宗门迈入【' + eraDef.name + '】。' + (eraDef.bonus || '') });
    game.addLog(`史诗里程碑：${game.sectName} 正式迈入【${eraDef.name}】！${eraDef.bonus || ''}`, 'gold');
  }
  return true;
}

export function togglePolicy(game, policyId) {
  const idx = game.activePolicies.indexOf(policyId);
  if (idx >= 0) {
    game.activePolicies.splice(idx, 1);
    return true;
  }
  if (game.activePolicies.length >= 3) {
    game.toast('最多同时颁布 3 项宗门国策，请先卸下一项！', 'warn');
    return false;
  }
  game.activePolicies.push(policyId);
  game.audio?.play('click');
  return true;
}

// 修仙大道技能树：查询与消耗道果点解锁
export function hasDaoSkill(game, id) {
  return Array.isArray(game?.player?.daoSkills) && game.player.daoSkills.includes(id);
}

export function unlockDaoSkill(game, skillId) {
  const skill = DAO_SKILLS.find(s => s.id === skillId);
  if (!skill || !game?.player) return false;
  const p = game.player;
  if (!Array.isArray(p.daoSkills)) p.daoSkills = [];
  if (typeof p.daoPoints !== 'number') p.daoPoints = 0;

  if (p.daoSkills.includes(skillId)) return false;
  if (skill.req && !p.daoSkills.includes(skill.req)) {
    const reqDef = DAO_SKILLS.find(s => s.id === skill.req);
    game.toast?.(`尚未参悟前置大道【${reqDef?.name || skill.req}】！`, 'warn');
    return false;
  }

  const cost = skill.cost || 1;
  if (p.daoPoints < cost) {
    game.toast?.(`道果点不足（需要 ${cost} 点）！突破修仙境界或斩杀 Boss 可获道果点`, 'warn');
    return false;
  }

  p.daoPoints -= cost;
  p.daoSkills.push(skillId);
  if (skillId === 'longevity_body') {
    p.bleeding = 0;
  }
  game.audio?.play('gong');
  game.toast?.(`大道顿悟！已解锁【${skill.name}】：${skill.desc}`, 'good');
  game.addLog?.(`修为大道：掌门消耗 ${cost} 道果点，参悟【${skill.branchName}·${skill.name}】！${skill.desc}`, 'gold');
  return true;
}

// ======================================================================
// 门人心境思绪系统：逐条列出每位门人「为何开心 / 为何烦闷」，并真实驱动心情收敛
// ======================================================================
export const MOOD_BASELINE = 62; // 门人心境基准值（所有思绪加减在此基础上叠加）
const MOOD_REFRESH_SEC = 0.5;

function clampNum(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

// 兼容无限区块世界与旧版有限地图的地表瓦片遍历
function forEachSurfaceTile(game, fn) {
  const w = game?.worlds?.surface;
  if (!w) return;
  if (w.isInfinite && typeof WorldMod.forEachLoadedTile === 'function') {
    WorldMod.forEachLoadedTile(w, (t) => { if (t) fn(t, t.x, t.y); });
    return;
  }
  if (Array.isArray(w.tiles)) {
    for (let y = 0; y < w.tiles.length; y++) {
      const row = w.tiles[y];
      if (!row) continue;
      for (let x = 0; x < row.length; x++) {
        const t = row[x];
        if (t) fn(t, typeof t.x === 'number' ? t.x : x, typeof t.y === 'number' ? t.y : y);
      }
    }
  }
}

// 增量 O(buildings) 地表建筑遍历：优先使用 world._buildingCoords，杜绝周期性全图网格扫描
function forEachSurfaceBuilding(game, fn) {
  const w = game?.worlds?.surface;
  if (!w) return;
  if (w._buildingCoords instanceof Set) {
    for (const key of w._buildingCoords) {
      const comma = key.indexOf(',');
      const tx = Number(key.slice(0, comma));
      const ty = Number(key.slice(comma + 1));
      const t = getSurfaceTileSafe(w, tx, ty);
      if (!t?.building) continue;
      fn(t, tx, ty);
    }
    return;
  }
  if (w.isInfinite && typeof WorldMod.forEachBuildingTile === 'function') {
    WorldMod.forEachBuildingTile(w, (t) => { if (t?.building) fn(t, t.x, t.y); });
    return;
  }
  forEachSurfaceTile(game, (t, fx, fy) => {
    if (t?.building) fn(t, typeof t.x === 'number' ? t.x : fx, typeof t.y === 'number' ? t.y : fy);
  });
}

// 增量 O(crops) 地表农田遍历：优先使用 world._cropCoords，杜绝周期性全图网格扫描
function forEachSurfaceCrop(game, fn) {
  const w = game?.worlds?.surface;
  if (!w) return;
  if (w._cropCoords instanceof Set) {
    for (const key of w._cropCoords) {
      const comma = key.indexOf(',');
      const tx = Number(key.slice(0, comma));
      const ty = Number(key.slice(comma + 1));
      const t = getSurfaceTileSafe(w, tx, ty);
      if (!t?.crop) continue;
      fn(t, tx, ty);
    }
    return;
  }
  if (w.isInfinite && typeof WorldMod.forEachCropTile === 'function') {
    WorldMod.forEachCropTile(w, (t) => { if (t?.crop) fn(t, t.x, t.y); });
    return;
  }
  forEachSurfaceTile(game, (t, fx, fy) => {
    if (t?.crop) fn(t, typeof t.x === 'number' ? t.x : fx, typeof t.y === 'number' ? t.y : fy);
  });
}

// 以「第几日 + 当日时辰」表示的绝对游戏时间（单位：日）
function gameAbsTime(game) {
  return (game?.day || 1) + (game?.timeOfDay || 0) / 24;
}

// 宗门集体记忆：如「熬过血月尸潮」「痛失同门」，持续若干游戏日后自然淡忘
export function addSectMemory(game, label, delta, days = 2, id = null) {
  if (!game || !label || !delta) return null;
  if (!Array.isArray(game.sectMemories)) game.sectMemories = [];
  const key = id || label;
  const until = gameAbsTime(game) + Math.max(0.1, days);
  const existing = game.sectMemories.find(m => m.id === key);
  if (existing) {
    existing.label = label;
    existing.delta = Math.round(delta);
    existing.until = Math.max(existing.until, until);
    return existing;
  }
  const mem = { id: key, label, delta: Math.round(delta), until };
  game.sectMemories.push(mem);
  if (game.sectMemories.length > 14) game.sectMemories.shift();
  return mem;
}

// 门人个人记忆：仅影响该门人自身心境
export function addDiscipleMemory(game, disciple, label, delta, days = 2, id = null) {
  if (!game || !disciple || !label || !delta) return null;
  if (!Array.isArray(disciple.memories)) disciple.memories = [];
  const key = id || label;
  const until = gameAbsTime(game) + Math.max(0.1, days);
  const existing = disciple.memories.find(m => m.id === key);
  if (existing) {
    existing.label = label;
    existing.delta = Math.round(delta);
    existing.until = Math.max(existing.until, until);
    return existing;
  }
  const mem = { id: key, label, delta: Math.round(delta), until };
  disciple.memories.push(mem);
  if (disciple.memories.length > 8) disciple.memories.shift();
  return mem;
}

// 扫描地表宗门环境（1 秒缓存，避免每帧全图遍历；仅计入常驻门人，排除血月临时援军）
function getMoodEnvironment(game) {
  const now = Date.now();
  const discCount = Array.isArray(game?.disciples) ? game.disciples.filter(isPermanentSectDisciple).length : 0;
  const cached = game?._moodEnvCache;
  if (cached && now - cached.at < 1000 && cached.discCount === discCount) return cached;

  const env = {
    at: now, discCount,
    houses: 0, palace: false, lights: 0, stoves: 0, academies: 0,
    turrets: 0, walls: 0, stargate: false, taiji: !!game?.hasWonderTaiji,
  };
  forEachSurfaceBuilding(game, (t) => {
    const b = t.building;
    if (!b || b.blueprint || b.hostile) return;
    switch (b.id) {
      case 'bed_house': env.houses++; break;
      case 'sect_palace': env.palace = true; break;
      case 'campfire':
      case 'spirit_lamp': env.lights++; break;
      case 'alchemy_stove': env.stoves++; break;
      case 'academy': env.academies++; break;
      case 'arrow_turret':
      case 'tesla_turret': env.turrets++; break;
      case 'brick_wall':
      case 'fortress_gate': env.walls++; break;
      case 'wonder_stargate': env.stargate = true; break;
      default: break;
    }
  });
  // 与门人心情引擎保持一致：基础 2 人 + 青瓦弟子居 3 人/座 + 太初宗门大殿 4 人
  env.houseCap = 2 + env.houses * 3 + (env.palace ? 4 : 0);
  env.overcrowded = discCount > env.houseCap;
  env.conquered = (game?.settlements || []).filter(s => s.faction === 'player' && s.id !== 'capital').length;
  env.cosmicScale = game?.cosmos?.maxScale || 0;
  if (game) game._moodEnvCache = env;
  return env;
}

/**
 * 返回门人逐条心境思绪：[{ id, label, delta }]，按加成从高到低排序。
 * 门人最终心情会缓慢收敛到 MOOD_BASELINE + Σdelta（限制在 5~100）。
 */
export function getDiscipleMoodThoughts(game, disciple) {
  const d = disciple;
  if (!game || !d) return [];
  const env = getMoodEnvironment(game);
  const out = [];
  const push = (id, label, delta) => {
    const v = Math.round(delta);
    if (v) out.push({ id, label, delta: v });
  };
  const trait = d.trait?.id || '';
  const deepTraits = ensureDiscipleTraits(d);
  const deepIds = new Set(deepTraits.map(t => t.id));
  const baseSanityMult = typeof d.trait?.sanityMult === 'number' ? d.trait.sanityMult : 1;
  const deepSanityMult = deepTraits.reduce((m, t) => Math.min(m, t.effects?.sanityMult ?? 1), 1);
  const ngSanityMult = getEffectiveSanityDrainMult(game);
  const fearMult = Math.min(baseSanityMult, deepSanityMult) * ngSanityMult;
  const fear = (v) => Math.min(-1, Math.round(v * fearMult)); // 道心如铁 / 铁血战魂 / 夜行灵猫 不易惊惧；NG+ 永夜轮回加剧惊惧
  const state = String(d.state || '');

  // 1. 饮食
  const hunger = d.hunger ?? 80;
  if (hunger > 40) {
    if (hunger >= 80) {
      const fineFood = (game.inv?.spirit_meal || 0) > 0 || (game.inv?.cyber_noodles || 0) > 0;
      if (fineFood) push('meal_fine', '饱餐灵米仙膳', 10);
      else push('meal_full', '粗茶淡饭，总算吃饱', 6);
    } else {
      push('meal_ok', '三餐尚能果腹', 3);
    }
    if (trait === 'glutton' && hunger >= 85) push('glutton_happy', '干饭先锋：今日吃得真痛快', 4);
  } else if (hunger > 18) {
    push('hungry', '腹中饥饿难耐', -18);
  } else {
    push('starving', '饿得头晕眼花、手脚发软', -26);
  }
  if (trait === 'glutton' && hunger <= 40) push('glutton_sad', '干饭先锋：没饭吃比挨刀还难受', -4);

  // 2. 居所与宗门建筑
  const hasRoof = env.houses > 0 || env.palace;
  if (env.overcrowded) {
    push('crowded', hasRoof ? '弟子居人满为患，只能打地铺' : '露天宿营略显简陋', hasRoof ? -10 : -6);
  } else if (env.houses > 0) {
    push('house', '居有青瓦弟子居', 8);
  } else if (!env.palace) {
    push('camp', '露天宿营略显简陋', -6);
  }
  if (env.palace) push('palace', '太初宗门大殿庇佑', 12);
  if (game.player?.seatedAtPalace) push('palace_seat', '掌门坐镇大殿统筹全宗', 4);
  if (env.taiji) push('taiji', '太极聚灵塔镇压心魔', 15);
  if (env.stargate) push('stargate', '飞升星门映照诸天', 10);
  if (env.stoves > 0) push('stove', '丹灶飘香，药膳管够', 3);
  if (env.turrets >= 2 || env.walls >= 6) {
    push('defense', '城防森严，夜里睡得安稳', env.turrets >= 4 ? 6 : 4);
  } else if ((game.day || 1) >= 4 && env.turrets === 0) {
    push('no_defense', '山门无炮塔守护，心里发慌', fear(-4));
  }

  // 3. 天象与威胁
  if (game.isBloodMoon) {
    if (deepIds.has('iron_veteran')) push('trait_iron_veteran', '铁血战魂：临阵不惧血月', 4);
    else push('blood_moon', '血月妖气侵扰', fear(-8));
  } else if ((game.bloodMoonWarning || 0) > 0) {
    push('blood_warn', '血月将至，心神不宁', fear(-4));
  }
  const hour = typeof game.timeOfDay === 'number' ? game.timeOfDay : 12;
  const isNight = hour >= 20 || hour < 5;
  if (isNight) {
    if (deepIds.has('night_owl')) push('trait_night_owl', '夜行灵猫：星夜精神焕发', 8);
    else if (trait === 'night_owl') push('night_owl', '夜深人静，灵感如泉涌', 5);
    else if (env.lights === 0) push('dark', '长夜无灯，黑暗中似有低语', fear(-5));
  }
  const activeFest = getActiveFestival(game);
  const tradMods = getTraditionModsSafe(game);
  const tradFestMult = Math.max(1, Number(tradMods?.festivalBonusMult) || 1);
  if (activeFest) push('festival_joy', `${activeFest.name}：张灯结彩喜气洋洋`, Math.round(10 * tradFestMult));
  if ((Number(tradMods?.sectMoodRegenPerSec) || 0) > 0) {
    push('tradition_bai_jia_yan', '百家宴俗：四时共庆烟火长宁', 5);
  }
  const wid = game.weather?.id;
  if (wid === 'rain') push('rain', '灵雨润田，心旷神怡', 2);
  else if (wid === 'snow' && env.lights === 0 && env.stoves === 0) push('cold', '大雪封山，寒气侵骨', fear(-3));
  else if (wid === 'fog') push('fog', '幽雾弥漫，阴森难安', fear(-2));
  else if (wid === 'clear' && SEASONS[game.seasonIdx || 0]?.id === 'spring') push('spring', '春光明媚，万物生发', 2);

  // 4. 身体状况
  const hpRatio = (d.hp ?? 100) / Math.max(1, d.maxHp ?? 100);
  if (hpRatio < 0.35) push('wounded_bad', '重伤垂危，痛不欲生', -12);
  else if (hpRatio < 0.6) push('wounded', '伤口隐隐作痛', -5);
  if (d.infected) push('infected', '尸毒侵体，浑身发冷', -10);

  // 5. 职司、性格与修为
  if (d.drafted) {
    if (deepIds.has('sword_prodigy')) push('trait_sword_prodigy', '剑道奇才：拔剑出阵意气风发', 6);
    else if (trait === 'sword_nut') push('draft_joy', '剑痴武疯：终于能上阵杀敌', 6);
    else push('drafted', '奉命征召，枕戈待旦', -3);
  }
  if (deepIds.has('spirit_chef') && hunger >= 70) push('trait_spirit_chef', '灵膳神厨：炊烟袅袅心甚欢喜', 6);
  if (deepIds.has('artisan_master') && (state.includes('修') || state.includes('建') || state.includes('采伐'))) {
    push('trait_artisan_master', '天工巧匠：沉醉营造之乐', 4);
  }
  if (deepIds.has('alchemy_sage') && (env.stoves > 0 || state.includes('科研') || state.includes('悟道'))) {
    push('trait_alchemy_sage', '丹道圣手：潜心炼丹悟道', 4);
  }
  if (deepIds.has('lucky_seeker')) push('trait_lucky_seeker', '寻宝福星：吉星高照好运连连', 4);
  if (deepIds.has('fortune_keeper') && (game.inv?.credits || 0) >= 300) {
    push('trait_fortune_keeper', '聚财童子：库房充盈喜上眉梢', 5);
  }
  if (trait === 'green_thumb' && state.includes('灵田')) push('green_thumb', '灵植圣手：亲手侍弄灵田', 4);
  if ((trait === 'genius' || trait === 'craftsman') && (state.includes('科研') || state.includes('悟道') || state.includes('书院'))) {
    push('scholar', '醉心钻研天工典籍', 4);
  }
  if (trait === 'genius' && env.academies === 0) push('no_academy', '天工奇才：宗门竟无书院可钻研', -3);
  if (trait === 'diligent' && state && !state.includes('巡视') && !state.includes('闲')) push('diligent', '勤劳务实：有活干心里踏实', 3);
  if (trait === 'lucky_star') push('lucky', '气运锦鲤：总觉得好事将近', 3);
  const lvl = d.level || 1;
  if (lvl >= 10) push('level_high', '修为大成，道心通明', 6);
  else if (lvl >= 5) push('level_mid', '修为精进，道心渐稳', 3);

  // 6. 宗门荣耀、风水气运与产业
  if (env.conquered >= 1) push('glory', '宗门威震九州', Math.min(8, 2 + env.conquered * 2));
  if (env.cosmicScale >= 1) push('cosmic_glory', '诸天征伐，与有荣焉', Math.min(10, 4 + env.cosmicScale * 2));
  try {
    const fs = calculateSectFengshui(game);
    if (fs?.moodBonus) push('fengshui', `宗门风水·${fs.grade}(${fs.score}分)`, fs.moodBonus);
  } catch (_) {}
  try {
    const rm = getCosmicRelicModifiers(game);
    if (rm?.moodBonus > 0) push('cosmic_relic', '诸天宇宙遗物庇佑', rm.moodBonus);
  } catch (_) {}
  if (d.role !== 'soldier' && game.power && (game.power.gen || 0) > 0 && (game.power.use || 0) > game.power.gen) {
    push('power_out', '电网过载，产线频频停摆', -3);
  }

  // 7. 掌门亲自关怀（2 分钟内交谈过）与羁绊终章誓约
  if (d._lastChatAt && Date.now() - d._lastChatAt < 120000) push('chat', '掌门亲切交谈', 6);
  const compKey = resolveCompanionKey(d);
  if (compKey && game.stats?.bonds?.[compKey]?.completed) {
    const isRom = game.stats.bonds[compKey].oath === 'romance';
    push('bond_oath', isRom ? '月下同契·道侣相托' : '生死至交·共守山河', 12);
  }

  // 8. 宗门集体记忆与个人记忆（奇遇抉择、血月、同门陨落等）
  const nowAbs = gameAbsTime(game);
  for (const m of game.sectMemories || []) {
    if (m && m.until > nowAbs) push(`mem_${m.id}`, m.label, m.delta);
  }
  for (const m of d.memories || []) {
    if (m && m.until > nowAbs) push(`pmem_${m.id}`, m.label, m.delta);
  }

  out.sort((a, b) => b.delta - a.delta);
  return out;
}

// 心境总览：供 UI 心情胶囊 / 门人详情展示
export function summarizeDiscipleMood(game, disciple) {
  const thoughts = getDiscipleMoodThoughts(game, disciple);
  const sum = thoughts.reduce((acc, t) => acc + t.delta, 0);
  const target = Math.round(clampNum(MOOD_BASELINE + sum, 5, 100));
  const current = Math.round(disciple?.mood ?? 80);
  let label;
  if (current > 88) label = '心境澄明 · 可触发顿悟';
  else if (current > 75) label = '心情愉悦 · 干活 +15%';
  else if (current >= 45) label = '心绪平平 · 干活 -15%';
  else if (current >= 25) label = '压抑烦闷 · 干活 -15%';
  else label = '濒临崩溃';
  const trend = target > current + 1 ? 'up' : target < current - 1 ? 'down' : 'stable';
  return { baseline: MOOD_BASELINE, thoughts, sum, target, current, label, trend };
}

// 门人原生心情引擎的收敛目标（与 entities.updateDisciples 完全一致，用于等价校正）
function nativeMoodTarget(game, d, hasBedBonus) {
  const t = (hasBedBonus ? 82 : 58) + ((d.hunger ?? 0) > 40 ? 10 : -25) + (game.hasWonderTaiji ? 15 : 0);
  return clampNum(t, 10, 100);
}

/**
 * 每帧调用：让门人心情真正收敛到「基准 + 全部思绪之和」，使思绪列表所见即所得。
 * 原生引擎以 (T - mood)·k 收敛，这里叠加 (D - T)·k，合成后即为 (D - mood)·k。
 */
export function updateDiscipleMoodThoughts(game, dt) {
  if (!game || !Array.isArray(game.disciples) || !(dt > 0)) return;
  game._moodTick = (game._moodTick || 0) - dt;
  const refresh = game._moodTick <= 0;
  if (refresh) {
    game._moodTick = MOOD_REFRESH_SEC;
    const nowAbs = gameAbsTime(game);
    if (Array.isArray(game.sectMemories)) {
      game.sectMemories = game.sectMemories.filter(m => m && m.until > nowAbs);
    }
    for (const d of game.disciples) {
      if (!isPermanentSectDisciple(d)) continue;
      if (Array.isArray(d.memories) && d.memories.length) {
        d.memories = d.memories.filter(m => m && m.until > nowAbs);
      }
      // 同门陨落：全宗哀悼（临时盟友援军战死不触发本宗痛失同门）
      if (d.hp <= 0 && !d._mourned && !isWaiting(game,d) && typeof d._moodDesired === 'number') {
        d._mourned = true;
        addSectMemory(game, `痛失同门【${d.name || '无名弟子'}】`, -10, 2, `mourn_${d.id || d.name}`);
      }
    }
    updateEscortContract(game);
    game._bondEvalTick = ((game._bondEvalTick || 0) + 1) % 4;
    if (game._bondEvalTick === 0) {
      try { evaluateCompanionBonds(game); } catch (_) {}
    }
  }

  const env = getMoodEnvironment(game);
  const tradMods = getTraditionModsSafe(game);
  const tradMoodRegen = Math.max(0, Number(tradMods?.sectMoodRegenPerSec) || 0);
  const permCount = game.disciples.filter(isPermanentSectDisciple).length;
  const hasBedBonus = permCount <= env.houseCap;
  for (const d of game.disciples) {
    if (!isPermanentSectDisciple(d) || !(d.hp > 0)) continue;
    ensureDiscipleTraits(d);
    if (refresh || typeof d._moodDesired !== 'number') {
      const sum = getDiscipleMoodThoughts(game, d).reduce((acc, t) => acc + t.delta, 0);
      d._moodDesired = clampNum(MOOD_BASELINE + sum, 5, 100);
    }
    const correction = d._moodDesired - nativeMoodTarget(game, d, hasBedBonus);
    d.mood = clampNum((d.mood ?? 80) + correction * dt * 0.12 + tradMoodRegen * dt, 0, 100);
    // 门人性格金句活态气泡（无其他气泡时每隔 22~38 秒偶发一句）
    tickDiscipleTraitBubble(game, d, dt);
  }
}

// ======================================================================
// 宗门活态编年史（P1-10：全部路由至 kinship.appendSectChronicle 权威 80 条上限入口）
// ======================================================================
let _strategyChronicleSeq = 1;

export function addSectChronicle(game, text, tag = 'event', meta = null) {
  if (!game || !text) return null;
  const seasonName = SEASONS[game.seasonIdx || 0]?.name || '春·清明';
  const catMap = {
    battle: 'battle',
    war: 'war',
    bond: 'bond',
    festival: 'festival',
    diplomacy: 'diplomacy',
    trade: 'diplomacy',
    trait: 'kinship',
    event: 'milestone',
  };
  const category = meta?.category || catMap[tag] || 'milestone';
  const day = Math.max(1, Math.floor(game.day || 1));
  const year = Math.max(1, Math.floor(game.year || 1));
  const entry = {
    id: meta?.id || `ch_str_${category}_${day}_${Date.now().toString(36)}_${_strategyChronicleSeq++}`,
    year,
    day,
    season: seasonName,
    category,
    tag,
    icon: meta?.icon,
    title: meta?.title,
    text,
    actors: Array.isArray(meta?.actors) ? meta.actors : [],
    cause: meta?.cause,
    outcome: meta?.outcome,
  };
  if (typeof Kinship.appendSectChronicle === 'function') {
    return Kinship.appendSectChronicle(game, entry);
  }
  if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
  const fallback = { ...entry, ts: Date.now() };
  game.sectChronicle.unshift(fallback);
  if (game.sectChronicle.length > 80) game.sectChronicle.length = 80;
  return fallback;
}

export function getSectChronicle(game) {
  if (!game) return [];
  if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
  return game.sectChronicle;
}

// ======================================================================
// 宗门风水美观度系统（扫描宗门大殿/出生点周边 14 格：自然灵气 + 建筑雅致 vs 工业噪音递减扣分）
// ======================================================================
function diminishingScore(count, unit, maxCap, linearCap = 4) {
  if (!(count > 0)) return 0;
  const eff = Math.min(count, linearCap) + Math.sqrt(Math.max(0, count - linearCap)) * 1.45;
  return Math.min(maxCap, Math.round(eff * unit));
}

function getSurfaceTileSafe(world, tx, ty) {
  if (!world) return null;
  if (typeof WorldMod.getTile === 'function') {
    return WorldMod.getTile(world, tx, ty, false);
  }
  if (tx < 0 || ty < 0 || tx >= world.width || ty >= world.height) return null;
  return world.tiles?.[ty]?.[tx] || null;
}

/**
 * 计算宗门风水评分（1.5 秒缓存，支持无限区块世界）：
 * 返回 { score (0..100), grade ('凶'|'平'|'吉'|'上吉'|'洞天福地'), color, moodBonus, caravanBonus, breakdown, tips, center }
 */
export function calculateSectFengshui(game, force = false) {
  const now = Date.now();
  if (!force && game?._fengshuiCache && now - game._fengshuiCache.at < 1500) {
    return game._fengshuiCache.value;
  }

  const w = game?.worlds?.surface;
  let cx = w?.spawnX ?? 44;
  let cy = w?.spawnY ?? 44;

  // 若已建【太初宗门大殿】，以大殿为宗门风水龙脉中心（O(buildings) 增量查找）
  if (w) {
    let foundPalace = false;
    forEachSurfaceBuilding(game, (t, tx, ty) => {
      if (foundPalace || !t?.building || t.building.blueprint || t.building.hostile) return;
      if (t.building.id === 'sect_palace' && typeof tx === 'number' && typeof ty === 'number') {
        cx = tx;
        cy = ty;
        foundPalace = true;
      }
    });
  }

  const R = 14;
  let waterTiles = 0;
  let sprinklers = 0;
  let greenery = 0;
  let crops = 0;
  let lights = 0;
  let palace = 0;
  let courtyard = 0;
  let wonders = 0;
  let heavyNoise = 0;
  let blight = 0;

  if (w) {
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const t = getSurfaceTileSafe(w, cx + dx, cy + dy);
        if (!t) continue;
        const dist = Math.hypot(dx, dy);
        if (t.ground === 'water') waterTiles++;
        if (t.ground === 'cursed' || t.ground === 'ruin_wall') blight++;
        if (t.crop) crops++;
        const rKind = t.resource?.kind || t.resource?.type || t.resource?.id || '';
        if (rKind && /bamboo|pine|tree|herb|berry|flower|shroom|peach|lotus/i.test(String(rKind))) {
          greenery++;
        }
        const b = t.building;
        if (!b || b.blueprint || b.hostile) continue;
        switch (b.id) {
          case 'sect_palace': palace++; break;
          case 'wonder_taiji': wonders += 1.6; break;
          case 'wonder_stargate': wonders += 1.2; break;
          case 'campfire':
          case 'spirit_lamp': lights++; break;
          case 'sprinkler': sprinklers++; break;
          case 'bed_house':
          case 'academy':
          case 'med_bed':
          case 'memorial_stele':
          case 'warning_bell': courtyard += 1.4; break;
          case 'stone_floor': courtyard += 0.25; break;
          case 'drill':
          case 'furnace':
          case 'assembler':
            // 仅紧邻生活核心 10 格内的重工业才产生明显噪音扣分（远置西侧矿区不受罚）
            if (dist <= 10) heavyNoise += (b.id === 'assembler' ? 1.4 : 1.0);
            break;
          default: break;
        }
      }
    }
  }

  const breakdown = [];
  const addFactor = (id, label, delta) => {
    const v = Math.round(delta);
    if (v) breakdown.push({ id, label, delta: v });
  };

  const waterScore = diminishingScore(waterTiles, 1.4, 10, 4) + diminishingScore(sprinklers, 3.0, 6, 2);
  const floraScore = diminishingScore(greenery + crops * 0.65, 1.8, 14, 5);
  const lightScore = diminishingScore(lights, 2.6, 10, 3);
  const palaceScore = palace > 0 ? 14 : 0;
  const buildScore = diminishingScore(courtyard, 2.2, 14, 4);
  const wonderScore = Math.min(22, Math.round(wonders * 10));
  const noisePenalty = -diminishingScore(heavyNoise, 3.4, 22, 3);
  const blightPenalty = -diminishingScore(blight, 1.0, 6, 2);

  addFactor('water', '灵水环抱·灵泉润脉', waterScore);
  addFactor('flora', '翠竹灵田·草木葱茏', floraScore);
  addFactor('lights', '薪火灵灯·灯火长明', lightScore);
  addFactor('palace', '太初宗门大殿镇脉', palaceScore);
  addFactor('courtyard', '青瓦画檐·神行雅舍', buildScore);
  addFactor('wonder', '镇宗奇观·天地道韵', wonderScore);
  addFactor('noise', '重工噪音·烟尘紧邻', noisePenalty);
  addFactor('blight', '荒煞残垣·未净煞气', blightPenalty);

  const rawScore = 38 + waterScore + floraScore + lightScore + palaceScore + buildScore + wonderScore + noisePenalty + blightPenalty;
  const score = clampNum(Math.round(rawScore), 0, 100);

  let grade, color, moodBonus, caravanBonus;
  if (score >= 85) {
    grade = '洞天福地'; color = '#38f9d7'; moodBonus = 10; caravanBonus = 0.25;
  } else if (score >= 70) {
    grade = '上吉'; color = '#fbbf24'; moodBonus = 6; caravanBonus = 0.15;
  } else if (score >= 52) {
    grade = '吉'; color = '#86efac'; moodBonus = 3; caravanBonus = 0.08;
  } else if (score >= 34) {
    grade = '平'; color = '#cbd5e1'; moodBonus = 0; caravanBonus = 0;
  } else {
    grade = '凶'; color = '#f87171'; moodBonus = -5; caravanBonus = -0.05;
  }

  const tips = [];
  if (palace === 0) tips.push('建造【太初宗门大殿】镇守龙脉（+14 风水）');
  if (noisePenalty <= -6) tips.push('将钻机/熔炉/装配机移至距大殿 10 格外的工业区，可消除重工噪音扣分');
  if (lightScore < 6) tips.push('在宗门广场添置【聚灵篝火】或【霓虹聚灵灯】提升夜色祥瑞');
  if (floraScore < 8) tips.push('在广场旁保留翠竹林木或开辟灵田可聚自然灵气');
  if (wonderScore === 0 && score < 85) tips.push('建造【奇观·太极聚灵塔】可大幅冲刺「洞天福地」评级');
  if (tips.length === 0) tips.push('宗门山水相宜、气运鼎盛，门人心境与行商车队品质均获大幅加持！');

  breakdown.sort((a, b) => b.delta - a.delta);
  const value = {
    score,
    grade,
    color,
    moodBonus,
    caravanBonus,
    breakdown,
    tips: tips.slice(0, 3),
    center: { tx: cx, ty: cy },
  };
  if (game) {
    game._fengshuiCache = { at: now, value };
    game.sectFengshui = value;
  }
  return value;
}

// ======================================================================
// 实体行商车队系统（每 3~5 日造访宗门广场，持续至当日 22:00；3 件限定稀珍 + 1 笔高价收购单）
// ======================================================================
const CARAVAN_THEMES = [
  { name: '青云星海珍宝车队', leaderName: '青云特使·沈金宝', greeting: '贵宗风水气派不凡！这趟车队带来三件压箱底的稀罕宝贝，掌门速来挑挑！' },
  { name: '墨家百工行商驼队', leaderName: '天工行商·鲁千机', greeting: '听说贵宗天工产线红火，我特意绕道送来秘境阵芯与稀缺功法卷轴！' },
  { name: '昆仑丹药异珍车队', leaderName: '昆仑女商·苏璃', greeting: '刚从昆仑寒潭和秘境边缘收来一批奇珍，只在贵宗广场停驻到戌亥之交（22:00）！' },
  { name: '诸天云游奇珍商队', leaderName: '星海游商·白玉堂', greeting: '千金易得、奇珍难求！顺道高价收购贵宗一批特产，绝不让您吃亏！' },
];

function removeCaravanEntity(game) {
  if (!Array.isArray(game?.merchants)) return;
  game.merchants = game.merchants.filter(m => !m?._isVisitingCaravan);
}

/** 召唤一支实体行商车队停驻宗门广场（force=true 可随时调试召唤） */
export function spawnVisitingCaravan(game, force = false) {
  if (!game) return null;
  if (!force && game.visitingCaravan?.active && game.visitingCaravan.day === (game.day || 1)) {
    return game.visitingCaravan;
  }

  const w = game.worlds?.surface;
  const fs = calculateSectFengshui(game, true);
  // 真实体现全档位风水奖惩 + 稳固关隘商道护航加成（每座稳固关隘额外提升车队收购溢价 +3%，最高 +12%）
  const rawBonus = typeof fs.caravanBonus === 'number' ? fs.caravanBonus : 0;
  let securedPasses = 0;
  try {
    const pSum = PassSiegeMod.getPassDefenseSummary(game);
    securedPasses = Math.max(0, Math.min(4, pSum?.securedCount || 0));
  } catch (_) {}
  const passTradeBonus = securedPasses * 0.03;
  const discountFactor = clampNum(+(1 - rawBonus).toFixed(4), 0.72, 1.15);
  const buybackBoost = clampNum(+(1 + rawBonus + passTradeBonus).toFixed(4), 0.85, 1.42);
  const era = game.era || 0;
  const day = game.day || 1;
  const theme = CARAVAN_THEMES[(day + Math.floor(Math.random() * CARAVAN_THEMES.length)) % CARAVAN_THEMES.length];

  const px = ((w?.spawnX ?? 44) + 3) * TILE_SIZE + 16;
  const py = ((w?.spawnY ?? 44) + 2) * TILE_SIZE + 16;

  // 槽位 0：稀缺修仙技能卷轴
  const scrollPool = [
    'scroll_fireball',
    'scroll_sword_rain',
    'scroll_heal_array',
    ...(era >= 2 ? ['scroll_lightning'] : []),
    ...(era >= 3 || fs.score >= 70 ? ['scroll_meteor'] : []),
  ].filter(id => ITEMS[id]);
  const sId = scrollPool[Math.floor(Math.random() * scrollPool.length)] || 'scroll_fireball';

  // 槽位 1：秘境阵芯 / 沧海灵珠 / 机甲核 / 锦鲤灵龙
  const rareCorePool = [
    ...(ITEMS.realm_core ? ['realm_core', 'realm_core'] : []),
    ...(ITEMS.void_pearl ? ['void_pearl'] : []),
    ...(ITEMS.dragon_koi ? ['dragon_koi'] : []),
    ...(era >= 2 && ITEMS.mech_core ? ['mech_core'] : []),
    'spirit_stone',
  ].filter(id => ITEMS[id]);
  const cId = rareCorePool[Math.floor(Math.random() * rareCorePool.length)] || 'spirit_stone';

  // 槽位 2：罕见高阶灵种或极品仙丹
  const seedElixirPool = [
    'seed_peach', 'seed_starflower', 'seed_quantumshroom', 'seed_bloodginseng',
    'seed_icelotus', 'pill_foundation', 'peach_elixir', 'star_tea', 'festival_cake',
  ].filter(id => ITEMS[id]);
  const eId = seedElixirPool[Math.floor(Math.random() * seedElixirPool.length)] || 'seed_icelotus';

  const makeOffer = (slotIdx, itemId, qty, tag, baseMult = 0.85) => {
    const def = ITEMS[itemId] || { name: itemId, icon: '箱', price: 80, desc: '' };
    const origPrice = Math.max(30, Math.round((def.price || 80) * qty * baseMult));
    const price = Math.max(20, Math.round(origPrice * discountFactor));
    return {
      id: `caravan_offer_${slotIdx}`,
      kind: 'buy',
      itemId,
      itemName: def.name,
      icon: def.icon || '箱',
      qty,
      price,
      origPrice,
      stock: 1,
      bought: false,
      tag,
      desc: def.desc || '行商车队限量稀珍。',
    };
  };

  const coreQty = cId === 'spirit_stone' ? 8 : 1;
  const thirdQty = eId.startsWith('seed_') ? 3 : 1;
  const offers = [
    makeOffer(0, sId, 1, '秘传功法', 0.82),
    makeOffer(1, cId, coreQty, '镇队奇珍', 0.88),
    makeOffer(2, eId, thirdQty, '稀世灵珍', 0.85),
  ];

  // 1 笔高价收购单（1.95× ~ 2.35× + 风水加成）
  const buybackPool = [
    { itemId: 'spirit_meal', qty: 3 },
    { itemId: 'spirit_wine', qty: 2 },
    { itemId: 'cyber_noodles', qty: 3 },
    { itemId: 'iron', qty: 10 },
    { itemId: 'copper', qty: 10 },
    { itemId: 'war_gear', qty: 2 },
    ...(era >= 2 ? [{ itemId: 'chip', qty: 3 }, { itemId: 'battery', qty: 3 }] : []),
    ...(ITEMS.star_cake ? [{ itemId: 'star_cake', qty: 2 }] : []),
  ].filter(x => ITEMS[x.itemId]);
  const bbSpec = buybackPool[Math.floor(Math.random() * buybackPool.length)] || { itemId: 'rice', qty: 6 };
  const bbDef = ITEMS[bbSpec.itemId];
  const bbMult = +(1.95 + Math.random() * 0.40).toFixed(2);
  const ngCaravanTrade = Number(safeNgPlusMods(game)?.tradeMult ?? safeNgPlusMods(game)?.tributeMult ?? 1);
  const tradeMult = Number.isFinite(ngCaravanTrade) && ngCaravanTrade > 0 ? ngCaravanTrade : 1;
  const rewardCredits = Math.max(80, Math.round((bbDef.price || 25) * bbSpec.qty * bbMult * buybackBoost * tradeMult));
  const buybackModPct = Math.round((buybackBoost - 1) * 100);
  const buybackModLabel = buybackModPct > 0
    ? `含风水【${fs.grade}】溢价 +${buybackModPct}%`
    : (buybackModPct < 0 ? `受风水【${fs.grade}】折价 ${buybackModPct}%` : `风水【${fs.grade}】平价`);
  const buyback = {
    id: 'caravan_buyback',
    kind: 'sell',
    itemId: bbSpec.itemId,
    itemName: bbDef.name,
    icon: bbDef.icon || '箱',
    qty: bbSpec.qty,
    premiumMult: bbMult,
    rewardCredits,
    rewardScience: 18 + era * 8,
    completed: false,
    desc: `行商车队以 ${bbMult.toFixed(2)}× 高价收购 ${bbDef.name} ×${bbSpec.qty}（${buybackModLabel}）。`,
  };

  // 若强制召唤时已晚于 21:30，顺延停留至当日 24:00 方便玩家交易
  const departHour = (force && (game.timeOfDay || 12) >= 21.5) ? 24 : 22;

  game.visitingCaravan = {
    id: `caravan_d${day}_${Math.floor(Math.random() * 1e5)}`,
    active: true,
    day,
    departHour,
    name: theme.name,
    leaderName: theme.leaderName,
    greeting: theme.greeting,
    x: px,
    y: py,
    fengshuiScore: fs.score,
    fengshuiGrade: fs.grade,
    caravanBonus: rawBonus,
    securedPasses,
    passTollBonusPct: Math.round(passTradeBonus * 100),
    discountPct: Math.round((1 - discountFactor) * 100),
    priceModPct: Math.round((discountFactor - 1) * 100),
    buybackModPct,
    offers,
    buyback,
  };

  // 在宗门广场同步投放实体车队商旅 NPC
  if (Array.isArray(game.merchants) && typeof createMerchant === 'function') {
    removeCaravanEntity(game);
    const m = createMerchant(px, py, `${theme.leaderName}`);
    m._isVisitingCaravan = true;
    m.homeX = px;
    m.homeY = py;
    game.merchants.push(m);
  }

  game.audio?.play?.('coin');
  addSectChronicle(game, `【${theme.name}】携 3 件稀珍与高价收购单造访宗门广场（风水评级：${fs.grade}）。`, 'trade');
  recordRoutine(game, `【${theme.name}】造访宗门广场（停驻至 ${departHour}:00），携 3 件限定奇珍与高价收购单！`,
    `实体行商车队：【${theme.name}】(${theme.leaderName}) 已抵达宗门广场，带来 ${offers.map(o => o.itemName).join('、')} 并高价收购 ${bbDef.name}！`);
  return game.visitingCaravan;
}

/** 获取当前在访行商车队（无则返回 null） */
export function getVisitingCaravan(game) {
  return game?.visitingCaravan?.active ? game.visitingCaravan : null;
}

/** 检测行商车队是否到点（22:00）启程离去 */
export function updateVisitingCaravan(game) {
  const c = game?.visitingCaravan;
  if (!c || !c.active) return;
  const departHour = c.departHour || 22;
  const expired = (game.day > c.day) || (game.day === c.day && (game.timeOfDay || 0) >= departHour);
  if (expired) {
    c.active = false;
    game.visitingCaravan = null;
    removeCaravanEntity(game);
    game.addLog?.(`【${c.name}】收起灯笼启程离去，数日后再携新奇珍造访！`, 'good');
  }
}

/** 交付行商车队的高价收购单 */
export function fulfillCaravanBuyback(game) {
  const c = getVisitingCaravan(game);
  if (!c || !c.buyback) {
    const msg = '当前暂无在访行商车队。';
    game?.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  const bb = c.buyback;
  if (bb.completed) {
    const msg = '本趟车队的高价收购单已交付完成！';
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  const have = Math.floor(game.inv?.[bb.itemId] || 0);
  if (have < bb.qty) {
    const msg = `交货不足：需要 ${bb.itemName} ×${bb.qty}（当前 ${have}）`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  const spentBb = _consumeMarketLedgerStock(game, bb.itemId, bb.qty);
  if (!spentBb?.ok) {
    const msg = `交货不足：需要 ${bb.itemName} ×${bb.qty}（当前 ${have}）`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  game.addItem?.('credits', bb.rewardCredits);
  game.addItem?.('science', bb.rewardScience);
  bb.completed = true;
  if (!game.stats) game.stats = {};
  game.stats.marketTrades = (game.stats.marketTrades || 0) + 1;
  game.stats.sectReputation = (game.stats.sectReputation || 0) + 12;
  game.audio?.play?.('coin');
  const msg = `交付车队高价收购单【${bb.itemName}×${bb.qty}】：+${bb.rewardCredits} 灵币 · +${bb.rewardScience} 科研！`;
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  evaluateTutorial(game);
  return { ok: true, buyback: bb, msg };
}

/** 购买在访行商车队的限定稀珍（若传入 buyback id 亦自动路由至交付收购单） */
export function buyCaravanOffer(game, offerId) {
  const c = getVisitingCaravan(game);
  if (!c) {
    const msg = '行商车队已启程离去，请待数日后再次造访！';
    game?.toast?.(`${msg}`, 'warn');
    return { ok: false, msg };
  }
  if (c.buyback && offerId === c.buyback.id) {
    return fulfillCaravanBuyback(game);
  }
  const offer = (c.offers || []).find(o => o.id === offerId);
  if (!offer) {
    const msg = '未找到该车队货品。';
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  if (offer.bought || offer.stock <= 0) {
    const msg = `【${offer.itemName}】已售罄！`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  if ((game.inv?.credits || 0) < offer.price) {
    const msg = `灵石币不足：需要 ${offer.price} 灵币（当前 ${Math.floor(game.inv?.credits || 0)}）`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  const receipt=marketDelivery(game,offer.itemId,offer.qty,offer.price);
  if(!receipt.ok)return receipt;
  offer.bought = true;
  offer.stock = 0;
  if (!game.stats) game.stats = {};
  game.stats.marketTrades = (game.stats.marketTrades || 0) + 1;
  game.audio?.play?.('coin');
  const msg = `自【${c.name}】购得限定稀珍：${offer.icon} ${offer.itemName} ×${offer.qty}（花费 ${offer.price} 灵币）！`;
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  evaluateTutorial(game);
  return { ok: true, offer, msg };
}

// ======================================================================
// 中国传统 × 修仙四季佳节体系（春·灵桃祈福节 / 夏·丹火炼器会 / 秋·中秋星灯夜 / 冬·岁末守岁宴）
// 每季第 7 日（及 7 的倍数日，或调试强制开启 game._forcedFestival）自动激活 game.festivalActive
// ======================================================================
export const FESTIVALS = {
  spring: {
    id: 'spring',
    season: 'spring',
    name: '灵桃祈福节',
    icon: '桃',
    color: '#f472b6',
    accent: '#fde047',
    hostKey: 'taixu_fairy',
    hostName: '太虚仙子·云渺',
    tagline: '一树桃花醒地脉，万灯凌空祈丰年',
    desc: '阳春灵桃初绽，全宗放飞祈福孔明灯，当日灵田生长、修为吐纳与天工产线皆享 1.5× 佳节吉运！',
    themeColors: ['#f472b6', '#fbbf24', '#38f9d7'],
    bonusSummary: '孔明灯 ×3 · 灵桂月饼 ×2 · 全宗心情 +25 · 耕作/修为/产线 1.5×',
  },
  summer: {
    id: 'summer',
    season: 'summer',
    name: '丹火炼器会',
    icon: '火',
    color: '#fb923c',
    accent: '#fde047',
    hostKey: 'su_qingqiu',
    hostName: '首席剑修·苏清秋',
    tagline: '炎夏丹炉映星斗，千锤百炼出神锋',
    desc: '芒种阳气最盛，宗门大开丹火炉与淬炼砧，神兵淬炼与工坊冶炼皆得 1.5× 佳节火候加持！',
    themeColors: ['#fb923c', '#facc15', '#f43f5e'],
    bonusSummary: '孔明灯 ×3 · 灵桂月饼 ×2 · 全宗心情 +25 · 耕作/修为/产线 1.5×',
  },
  autumn: {
    id: 'autumn',
    season: 'autumn',
    name: '中秋星灯夜',
    icon: '灯',
    color: '#f59e0b',
    accent: '#fef08a',
    hostKey: 'lin_shuang',
    hostName: '旧世机甲匠师·林霜',
    tagline: '星河倒映青瓦檐，千盏孔明寄长思',
    desc: '白露金风玉露，天工与修仙同庆中秋，灵桂月饼飘香，千盏孔明灯随晚风升入星河！',
    themeColors: ['#f59e0b', '#fef08a', '#38bdf8'],
    bonusSummary: '孔明灯 ×3 · 灵桂月饼 ×2 · 全宗心情 +25 · 耕作/修为/产线 1.5×',
  },
  winter: {
    id: 'winter',
    season: 'winter',
    name: '岁末守岁宴',
    icon: '焰',
    color: '#ef4444',
    accent: '#fde047',
    hostKey: 'shen_wanshan',
    hostName: '青云大掌柜·沈万山',
    tagline: '瑞雪围炉烹仙膳，烟火辞旧迎新元',
    desc: '大雪封山岁末围炉，全宗门人同享流水守岁宴，烟花冲霄驱散妖邪，共迎新岁气运！',
    themeColors: ['#ef4444', '#fbbf24', '#a855f7'],
    bonusSummary: '孔明灯 ×3 · 灵桂月饼 ×2 · 全宗心情 +25 · 耕作/修为/产线 1.5×',
  },
};

function ensureFestivalClaimedMap(game) {
  if (!game) return {};
  if (Array.isArray(game.festivalClaimed)) {
    const map = {};
    for (const k of game.festivalClaimed) if (k) map[k] = true;
    game.festivalClaimed = map;
  } else if (!game.festivalClaimed || typeof game.festivalClaimed !== 'object') {
    game.festivalClaimed = {};
  }
  return game.festivalClaimed;
}

function getFestivalClaimKey(game, fest) {
  return `y${game?.year || 1}_${fest?.id || 'spring'}_d${game?.day || 1}`;
}

/** 查询当前激活的四季仙侠佳节（第 7/14/21… 日或调试强制开启 game._forcedFestival）；非佳节返回 null */
export function getActiveFestival(game) {
  if (!game) return null;
  let fest = null;
  const seasonId = SEASONS[game.seasonIdx || 0]?.id || 'spring';
  if (game._forcedFestival) {
    if (typeof game._forcedFestival === 'string' && FESTIVALS[game._forcedFestival]) {
      fest = FESTIVALS[game._forcedFestival];
    } else if (typeof game._forcedFestival === 'object' && FESTIVALS[game._forcedFestival.id]) {
      fest = FESTIVALS[game._forcedFestival.id];
    } else {
      fest = FESTIVALS[seasonId] || FESTIVALS.spring;
    }
    if (!game._forcedFestivalDay) game._forcedFestivalDay = game.day || 1;
  } else {
    const day = Math.floor(game.day || 1);
    if (day >= 7 && day % 7 === 0) {
      fest = FESTIVALS[seasonId] || FESTIVALS.spring;
    }
  }
  if (!fest) return null;
  const claimKey = getFestivalClaimKey(game, fest);
  const claimed = !!ensureFestivalClaimedMap(game)[claimKey];
  return {
    ...fest,
    day: game.day || 1,
    year: game.year || 1,
    claimKey,
    claimed,
  };
}

/** 放飞像素孔明灯与烟花（写入 game.skyLanterns 与 game.effects，供 renderer.js 渲染） */
export function launchSkyLanterns(game, lanternCount = 12, fireworkCount = 4) {
  if (!game) return 0;
  if (!Array.isArray(game.skyLanterns)) game.skyLanterns = [];
  const w = game.worlds?.surface;
  const cx = game.player?.x ?? ((w?.spawnX || 44) * TILE_SIZE);
  const cy = game.player?.y ?? ((w?.spawnY || 44) * TILE_SIZE);
  const fest = getActiveFestival(game);
  const palette = fest?.themeColors || ['#fb923c', '#fde047', '#f472b6', '#38f9d7'];

  for (let i = 0; i < lanternCount; i++) {
    const maxLife = 10 + Math.random() * 8;
    game.skyLanterns.push({
      x: cx + (Math.random() - 0.5) * 460,
      y: cy + (Math.random() - 0.3) * 240,
      vx: (Math.random() - 0.5) * 14,
      vy: -(20 + Math.random() * 18),
      life: maxLife,
      maxLife,
      color: palette[i % palette.length],
      size: 6 + Math.floor(Math.random() * 4),
      wobble: Math.random() * Math.PI * 2,
    });
  }
  if (game.skyLanterns.length > 48) {
    game.skyLanterns.splice(0, game.skyLanterns.length - 48);
  }

  for (let i = 0; i < fireworkCount; i++) {
    const fx = cx + (Math.random() - 0.5) * 380;
    const fy = cy - 70 - Math.random() * 140;
    const col = palette[i % palette.length];
    game.effects?.push({
      type: 'firework',
      x: fx,
      y: fy,
      color: col,
      radius: 48 + Math.random() * 24,
      life: 1.05,
      maxLife: 1.05,
    });
    try {
      game.spawnParticles?.(fx, fy, col, 14, { gravity: 48, vyBias: -52, size: 3, speed: 1.05 });
    } catch (_) {}
  }

  if (fireworkCount > 0) {
    try { game.audio?.play?.('firework'); } catch (_) { game.audio?.play?.('gong'); }
  }
  return lanternCount;
}

/** 同步 game.festivalActive 状态并更新漂浮孔明灯物理 */
export function syncFestivalState(game, dt = 0) {
  if (!game) return null;
  const active = getActiveFestival(game);
  game.festivalActive = active;

  if (active && game._announcedFestivalKey !== active.claimKey) {
    game._announcedFestivalKey = active.claimKey;
    addSectMemory(game, `共庆${active.name}`, 10, 1, `fest_day_${active.id}`);
    addSectChronicle(game, `第 ${active.year} 年宗门迎来【${active.name}】——${active.tagline}`, 'festival');
    launchSkyLanterns(game, 6, 2);
    recordRoutine(game, `${active.icon} 今日恰逢【${active.name}】！点击顶部佳节横幅参与庆典领赐福、放飞孔明灯！`,
      `${active.icon} 仙侠佳节：【${active.name}】启幕！${active.desc}`);
  }

  if (Array.isArray(game.skyLanterns) && game.skyLanterns.length > 0 && dt > 0) {
    for (let i = game.skyLanterns.length - 1; i >= 0; i--) {
      const l = game.skyLanterns[i];
      l.life -= dt;
      if (l.life <= 0) {
        game.skyLanterns.splice(i, 1);
        continue;
      }
      l.wobble = (l.wobble || 0) + dt * 1.8;
      l.x += (l.vx + Math.sin(l.wobble) * 12) * dt;
      l.y += l.vy * dt;
    }
  }
  return active;
}

/** 读取当日佳节吉运倍率（已领赐福享 1.5×，佳节当日基础享 1.15×；叠加【百家宴】岁时传统 festivalBonusMult 加成！） */
export function getFestivalMultipliers(game) {
  const active = getActiveFestival(game);
  const tradMods = getTraditionModsSafe(game);
  const tradFestMult = Math.max(1, Number(tradMods?.festivalBonusMult) || 1);
  const scaleMult = (base) => Number((1 + (base - 1) * tradFestMult).toFixed(3));
  const scaleLuck = (base) => Number((base * tradFestMult).toFixed(3));
  if (game?.festivalBuff && game.festivalBuff.day === (game.day || 1)) {
    return {
      active: true,
      festival: active || FESTIVALS[game.festivalBuff.festivalId] || null,
      cropMult: scaleMult(game.festivalBuff.cropMult || 1.5),
      cultMult: scaleMult(game.festivalBuff.cultMult || 1.5),
      factoryMult: scaleMult(game.festivalBuff.factoryMult || 1.5),
      reforgeLuck: scaleLuck(game.festivalBuff.reforgeLuck || 0.25),
      traditionFestivalMult: tradFestMult,
    };
  }
  if (active) {
    return {
      active: true,
      festival: active,
      cropMult: scaleMult(1.15),
      cultMult: scaleMult(1.15),
      factoryMult: scaleMult(1.15),
      reforgeLuck: scaleLuck(0.1),
      traditionFestivalMult: tradFestMult,
    };
  }
  return { active: false, festival: null, cropMult: 1, cultMult: 1, factoryMult: 1, reforgeLuck: 0, traditionFestivalMult: tradFestMult };
}

/** 领取本季佳节赐福（每季佳节限领 1 次：孔明灯×3 + 灵桂月饼×2 + 全宗心情+25 + 1.5×佳节吉运 + 放飞12盏孔明灯与烟花；叠加【百家宴】加成） */
export function claimFestivalBlessing(game) {
  const fest = getActiveFestival(game);
  if (!game || !fest) {
    const reason = '今日并非四季仙侠佳节（每逢第 7 / 14 / 21… 日自动启幕）。';
    game?.toast?.(`${reason}`, 'warn');
    return { ok: false, reason };
  }
  const claimedMap = ensureFestivalClaimedMap(game);
  if (claimedMap[fest.claimKey]) {
    const reason = `本季【${fest.name}】佳节赐福已领取，请尽享当日佳节吉运！`;
    game.toast?.(`${reason}`, 'warn');
    return { ok: false, alreadyClaimed: true, festival: fest, reason };
  }

  claimedMap[fest.claimKey] = true;
  if (game.festivalActive) game.festivalActive.claimed = true;

  // P1-17：接入【百家宴】岁时传统 festivalBonusMult（默认 1.0，确立百家宴后为 1.20）
  const tradMods = getTraditionModsSafe(game);
  const tradFestMult = Math.max(1, Number(tradMods?.festivalBonusMult) || 1);
  const lanternQty = Math.max(3, Math.round(3 * tradFestMult));
  const cakeQty = Math.max(2, Math.round(2 * tradFestMult));
  const moodGain = Math.round(25 * tradFestMult);
  const sanityGain = Math.round(35 * tradFestMult);
  const qiGain = Math.round(40 * tradFestMult);
  const cultGain = Math.round(60 * tradFestMult);

  const lanternKey = ITEMS.sky_lantern ? 'sky_lantern' : 'spirit_stone';
  const cakeKey = ITEMS.festival_cake ? 'festival_cake' : 'spirit_meal';
  game.addItem?.(lanternKey, lanternQty);
  game.addItem?.(cakeKey, cakeQty);

  // 全宗常驻门人心情、掌门修为、道心与灵气回充（排除阵亡与临时援军）
  for (const d of game.disciples || []) {
    if (isPermanentSectDisciple(d) && d.hp > 0) {
      d.mood = Math.min(100, (d.mood ?? 80) + moodGain);
      d.hunger = Math.min(100, (d.hunger ?? 80) + 20);
    }
  }
  if (game.player) {
    game.player.sanity = Math.min(100, (game.player.sanity ?? 100) + sanityGain);
    game.player.qi = Math.min(game.player.maxQi || 100, (game.player.qi || 0) + qiGain);
    game.player.cult = (game.player.cult || 0) + cultGain;
  }

  // 当日佳节吉运基值（getFestivalMultipliers 动态叠加百家宴倍率）
  game.festivalBuff = {
    festivalId: fest.id,
    name: fest.name,
    day: game.day || 1,
    cropMult: 1.5,
    cultMult: 1.5,
    factoryMult: 1.5,
    reforgeLuck: 0.25,
  };
  addSectMemory(game, `${fest.name}赐福·阖宗欢庆`, Math.round(14 * tradFestMult), 1.5, `fest_bless_${fest.id}`);
  addSectChronicle(game, `全宗共领【${fest.name}】赐福，十二盏祈福孔明灯凌空映照山门！`, 'festival');

  // 同步记录岁时庆典空间记忆（自然推动【百家宴】传世传统浮现）
  try {
    const w = game.worlds?.surface;
    const tx = Number.isFinite(w?.spawnX) ? Math.floor(w.spawnX) : 44;
    const ty = Number.isFinite(w?.spawnY) ? Math.floor(w.spawnY) : 44;
    TraditionsMod.recordSpatialMemory?.(game, {
      kind: 'festival',
      encounterId: `fest_${fest.claimKey}`,
      subjectId: 'player',
      location: { tx, ty },
      intensity: 55,
      label: `阖宗共庆【${fest.name}】`,
    });
  } catch (_) {}

  // 放飞 12 盏孔明灯与 5 束烟花
  launchSkyLanterns(game, 12, 5);
  try { game.audio?.play?.('achievement'); } catch (_) { game.audio?.play?.('gong'); }

  const effMult = getFestivalMultipliers(game);
  const tradTxt = tradFestMult > 1 ? `（百家宴加持 ${effMult.cropMult.toFixed(2)}×）` : '';
  const msg = `${fest.icon} 领取【${fest.name}】佳节赐福！获得 祈福孔明灯×${lanternQty}、灵桂月饼×${cakeQty}，全宗心情 +${moodGain}，当日耕作/修为/产线 ${effMult.cropMult.toFixed(2)}×${tradTxt}！`;
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  return {
    ok: true,
    festival: fest,
    rewards: { [lanternKey]: lanternQty, [cakeKey]: cakeQty },
    moodGain,
    cultGain,
    traditionFestivalMult: tradFestMult,
    buff: game.festivalBuff,
    lanternsLaunched: 12,
    msg,
  };
}

/** 放飞 1 盏背包中的祈福孔明灯（提振全宗心情、稳固道心并增进修为） */
export function useSkyLantern(game) {
  if (!game) return { ok: false, reason: '无效状态。' };
  launchSkyLanterns(game, 5, 2);
  for (const d of game.disciples || []) {
    if (isPermanentSectDisciple(d) && d.hp > 0) d.mood = Math.min(100, (d.mood ?? 80) + 8);
  }
  if (game.player) {
    game.player.sanity = Math.min(100, (game.player.sanity ?? 100) + 25);
    game.player.cult = (game.player.cult || 0) + 35;
  }
  addSectMemory(game, '祈福孔明灯映苍穹', 6, 1, 'sky_lantern_wish');
  game.toast?.('祈福孔明灯缓缓升空！全宗门心情 +8，掌门道心 +25、修为 +35！', 'good');
  game.addLog?.('掌门亲手放飞祈福孔明灯，暖橘灯影随晚风升入星海，全宗气运渐涨！', 'gold');
  return { ok: true };
}

// ======================================================================
// 深度门人性格词条（8 种高辨识度特质，自动分配 1~2 项并持久化于 disciple.traits）
// ======================================================================
export const DISCIPLE_TRAITS = {
  sword_prodigy: {
    id: 'sword_prodigy',
    name: '剑道奇才',
    icon: '战',
    color: '#60a5fa',
    desc: '天生剑骨：战斗伤害 +28%（基础攻 +6）、移速 +8%，出阵作战时心情 +6！',
    effects: { combatMult: 1.28, dmgBonus: 6, speedMult: 1.08, draftMood: 6 },
    quotes: [
      '一剑破万法，来多少妖魔我都接得住！',
      '刚才巡山顺手悟了半式剑诀，掌门要不要切磋？',
      '剑锋不冷，道心不灭！',
    ],
  },
  artisan_master: {
    id: 'artisan_master',
    name: '天工巧匠',
    icon: '修',
    color: '#f59e0b',
    desc: '巧夺天工：干活/建造效率 +35%、科研 +20%，每日精工省料为宗门多产精铁与赤铜！',
    effects: { workMult: 1.35, buildMult: 1.40, sciMult: 1.20, dailyArtisan: true },
    quotes: [
      '这处齿轮间隙我拿灵锉修过，顺滑得很！',
      '蓝图画得再复杂，三锤两铆就能立起来！',
      '器以载道，每条传送带都是宗门的血脉。',
    ],
  },
  spirit_chef: {
    id: 'spirit_chef',
    name: '灵膳神厨',
    icon: '面',
    color: '#fb923c',
    desc: '炊烟暖宗：耕作收割 +30%、饥饿减缓 25%，每日暗中加餐为仓库添灵米仙膳！',
    effects: { farmMult: 1.30, hungerMult: 0.75, moodBonus: 6, dailyFood: true },
    quotes: [
      '先喝碗热灵米粥，吃饱才有力气修仙！',
      '刚拿灵芝吊了锅高汤，香得灵鹿都探头呢！',
      '民以食为天，今日大伙儿加餐！',
    ],
  },
  lucky_seeker: {
    id: 'lucky_seeker',
    name: '寻宝福星',
    icon: '幸',
    color: '#34d399',
    desc: '气运逆天：耕作 +25%、寻宝爆率 +25%，每日巡山常白捡纯化灵石、芯片或灵药！',
    effects: { farmMult: 1.25, workMult: 1.15, lootBonus: 0.25, dailyFind: true },
    quotes: [
      '拔棵杂草都能刨出纯化灵石，这手气没谁了！',
      '右眼皮跳了一早，今日宗门必有大喜事！',
      '逢凶化吉、天降横财，跟着我走准没错！',
    ],
  },
  iron_veteran: {
    id: 'iron_veteran',
    name: '铁血战魂',
    icon: '盾',
    color: '#ef4444',
    desc: '百战不屈：气血上限 +35、战斗伤害 +18%、无惧血月与黑夜压迫！',
    effects: { maxHpBonus: 35, combatMult: 1.18, sanityMult: 0.35, dmgReduction: 0.12 },
    quotes: [
      '这点伤连皮都没擦破！血月来多少我顶在最前头！',
      '老兵不死，防线一步不退！',
      '山门在，我在！',
    ],
  },
  alchemy_sage: {
    id: 'alchemy_sage',
    name: '丹道圣手',
    icon: '丹',
    color: '#c084fc',
    desc: '妙手丹心：悟道科研 +40%、自愈速度大幅提升，每日炼成聚气丹并反哺掌门修为！',
    effects: { sciMult: 1.40, healMult: 1.80, dailyAlchemy: true },
    quotes: [
      '文武火候恰到好处，这一炉聚气丹快成丹了！',
      '丹道与分子炼金本就同源，妙哉！',
      '掌门若觉灵气亏空，随时来我丹房讨丹。',
    ],
  },
  night_owl: {
    id: 'night_owl',
    name: '夜行灵猫',
    icon: '枭',
    color: '#818cf8',
    desc: '暗夜精灵：黑夜无视阴暗焦虑且心情 +8，夜间作业与科研爆发 +35%！',
    effects: { workMult: 1.20, sciMult: 1.25, sanityMult: 0.40, nightBonus: 1.35, nightMood: 8 },
    quotes: [
      '夜深人静才是灵感爆棚的黄金时段！',
      '大伙儿先歇，守夜和调产线交给我！',
      '星月当空，我比白天还精神三分！',
    ],
  },
  fortune_keeper: {
    id: 'fortune_keeper',
    name: '聚财童子',
    icon: '币',
    color: '#facc15',
    desc: '招财进宝：精于筹算持家，每日为宗门额外创收灵石币，库房充盈时心情 +5！',
    effects: { workMult: 1.12, dailyCredits: true, moodBonus: 5 },
    quotes: [
      '算盘一响，黄金万两！今日账面又盈余啦！',
      '掌门记得去灵市接高价悬赏，那可是暴利！',
      '省一块精铁就是赚十六灵币，精打细算！',
    ],
  },
};

export const DISCIPLE_TRAIT_LIST = Object.values(DISCIPLE_TRAITS);
const DISCIPLE_TRAIT_IDS = Object.keys(DISCIPLE_TRAITS);

const SIGNATURE_DISCIPLE_TRAITS = {
  '苏清秋': ['sword_prodigy', 'iron_veteran'],
  '林霜': ['artisan_master', 'night_owl'],
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 确保门人拥有 1~2 个深度性格特质（持久化为 disciple.traits = ['sword_prodigy', ...]），
 * 幂等应用基础属性加成，并返回完整特质对象数组 [{ id, name, icon, color, desc, effects, quotes }]。
 */
export function ensureDiscipleTraits(disciple) {
  if (!disciple || typeof disciple !== 'object') return [];
  // v5.0.0：保留开局重掷或殖民模拟已生成的性格特性，绝不覆盖！
  if (disciple._colonySimRolled && Array.isArray(disciple.traits) && disciple.traits.length > 0) {
    return disciple.traits.map(tid => DISCIPLE_TRAITS[tid] || { id: tid, name: tid, icon: '', color: '#d4a652', desc: '', effects: {}, quotes: [] });
  }

  // 清洗或迁移既有 traits（兼容字符串 ID 或对象）
  let ids = [];
  if (Array.isArray(disciple.traits) && disciple.traits.length > 0) {
    for (const entry of disciple.traits) {
      const tid = typeof entry === 'string' ? entry : entry?.id;
      if (tid && DISCIPLE_TRAITS[tid] && !ids.includes(tid)) ids.push(tid);
      if (ids.length >= 2) break;
    }
  }

  // 若尚未分配，自动分配 1~2 个贴合出身/定位的鲜明特质
  if (ids.length === 0) {
    const sig = SIGNATURE_DISCIPLE_TRAITS[disciple.name];
    if (sig) {
      ids = [...sig];
    } else {
      const seed = hashSeed(`${disciple.id || ''}_${disciple.name || ''}_${disciple.bg || ''}`);
      const bg = String(disciple.bg || '');
      let preferred = null;
      if (disciple.role === 'soldier' || /剑修|特种兵|战/.test(bg)) preferred = (seed % 2 === 0) ? 'sword_prodigy' : 'iron_veteran';
      else if (/芯片|钳工|电工|木雕|地勤|架构|机甲/.test(bg)) preferred = 'artisan_master';
      else if (/烧烤|酿酒|农学|厨/.test(bg)) preferred = 'spirit_chef';
      else if (/丹|护士|教授/.test(bg)) preferred = 'alchemy_sage';
      else if (/古玩|商/.test(bg)) preferred = 'fortune_keeper';
      else if (/程序|道士/.test(bg)) preferred = 'night_owl';
      else if (/拾荒|风水|御兽/.test(bg)) preferred = 'lucky_seeker';

      const first = preferred || DISCIPLE_TRAIT_IDS[seed % DISCIPLE_TRAIT_IDS.length];
      ids.push(first);
      // 72% 门人拥有 2 个特质，28% 拥有 1 个特质
      if ((seed % 100) < 72) {
        const rest = DISCIPLE_TRAIT_IDS.filter(k => k !== first);
        ids.push(rest[(seed >>> 3) % rest.length]);
      }
    }
  }

  disciple.traits = ids;

  // 幂等应用基础战斗/生命词条加成（不重复叠加，兼容读档）
  if (!disciple._deepTraitsApplied) {
    disciple._deepTraitsApplied = true;
    const mods = getDiscipleTraitModifiers(disciple);
    if (mods.dmgBonus > 0 && typeof disciple.dmg === 'number') {
      disciple.dmg += mods.dmgBonus;
    }
    if (mods.maxHpBonus > 0 && typeof disciple.maxHp === 'number') {
      disciple.maxHp += mods.maxHpBonus;
      disciple.hp = Math.min(disciple.maxHp, (disciple.hp || 0) + mods.maxHpBonus);
    }
    if (mods.speedMult > 1 && typeof disciple.speed === 'number') {
      disciple.speed = Math.round(disciple.speed * mods.speedMult);
    }
  }

  return ids.map(id => DISCIPLE_TRAITS[id]).filter(Boolean);
}

/** 汇总某门人全部深度性格特质的战斗/施工/耕作/科研/防压倍率 */
export function getDiscipleTraitModifiers(disciple) {
  const mods = {
    combatMult: 1,
    workMult: 1,
    buildMult: 1,
    farmMult: 1,
    sciMult: 1,
    hungerMult: 1,
    sanityMult: 1,
    speedMult: 1,
    healMult: 1,
    nightBonus: 1,
    dmgBonus: 0,
    maxHpBonus: 0,
    lootBonus: 0,
    dmgReduction: 0,
  };
  if (!disciple || !Array.isArray(disciple.traits)) return mods;
  for (const tid of disciple.traits) {
    const def = DISCIPLE_TRAITS[typeof tid === 'string' ? tid : tid?.id];
    const ef = def?.effects;
    if (!ef) continue;
    if (ef.combatMult) mods.combatMult *= ef.combatMult;
    if (ef.workMult) mods.workMult *= ef.workMult;
    if (ef.buildMult) mods.buildMult *= ef.buildMult;
    if (ef.farmMult) mods.farmMult *= ef.farmMult;
    if (ef.sciMult) mods.sciMult *= ef.sciMult;
    if (ef.hungerMult) mods.hungerMult *= ef.hungerMult;
    if (ef.sanityMult) mods.sanityMult = Math.min(mods.sanityMult, ef.sanityMult);
    if (ef.speedMult) mods.speedMult *= ef.speedMult;
    if (ef.healMult) mods.healMult *= ef.healMult;
    if (ef.nightBonus) mods.nightBonus = Math.max(mods.nightBonus, ef.nightBonus);
    if (ef.dmgBonus) mods.dmgBonus += ef.dmgBonus;
    if (ef.maxHpBonus) mods.maxHpBonus += ef.maxHpBonus;
    if (ef.lootBonus) mods.lootBonus += ef.lootBonus;
    if (ef.dmgReduction) mods.dmgReduction = Math.min(0.4, mods.dmgReduction + ef.dmgReduction);
  }
  return mods;
}

/** 随机抽取一句贴合门人性格特质的活态金句 */
export function getDiscipleTraitQuote(disciple) {
  const defs = ensureDiscipleTraits(disciple);
  if (!defs.length) return '';
  const picked = defs[Math.floor(Math.random() * defs.length)];
  const list = picked.quotes || [];
  return list.length ? list[Math.floor(Math.random() * list.length)] : '';
}

function tickDiscipleTraitBubble(game, d, dt) {
  if (d.bubble && d.bubble.timer > 0) return;
  if (typeof d._traitBubbleCd !== 'number') {
    d._traitBubbleCd = 14 + Math.random() * 24;
    return;
  }
  d._traitBubbleCd -= dt;
  if (d._traitBubbleCd > 0) return;
  d._traitBubbleCd = 24 + Math.random() * 26;
  if (game.activeLayer !== 'surface') return;
  const fest = getActiveFestival(game);
  let text = '';
  if (fest && Math.random() < 0.45) {
    const festLines = [
      `${fest.icon} ${fest.name}快乐！放孔明灯咯！`,
      '这灵桂月饼真香，咱宗门越来越热闹啦！',
      '愿宗门灯火长明、诸天无敌！',
    ];
    text = festLines[Math.floor(Math.random() * festLines.length)];
  } else {
    text = getDiscipleTraitQuote(d);
  }
  if (text) {
    d.bubble = { text: text.slice(0, 26), timer: 4.2 };
  }
}

// 每日门人深度特质福利结算（汇总为 1 条清爽金字日志，不刷屏）
function tickDiscipleTraitDaily(game) {
  if (!game || !Array.isArray(game.disciples)) return;
  const reports = [];
  const capPerTrait = { food: 0, find: 0, alchemy: 0, credits: 0, artisan: 0 };
  const era = game.era || 0;

  for (const d of game.disciples) {
    if (!isPermanentSectDisciple(d) || d.hp <= 0) continue;
    const defs = ensureDiscipleTraits(d);
    for (const t of defs) {
      const ef = t.effects || {};
      if (ef.dailyFood && capPerTrait.food < 2) {
        capPerTrait.food++;
        game.addItem?.('spirit_meal', 1);
        reports.push(`${d.name}(灵膳神厨) 加餐 +1 灵米仙膳`);
      }
      if (ef.dailyFind && capPerTrait.find < 2 && Math.random() < 0.7) {
        capPerTrait.find++;
        const finds = [
          ['spirit_stone', 2, '纯化灵石×2'],
          ['lingzhi', 2, '九叶灵芝×2'],
          ['credits', 45 + era * 15, `${45 + era * 15} 灵币`],
          ...(era >= 2 ? [['chip', 1, '符篆芯片×1']] : []),
        ];
        const [itemId, amt, label] = finds[Math.floor(Math.random() * finds.length)];
        game.addItem?.(itemId, amt);
        reports.push(`${d.name}(寻宝福星) 巡山捡到 ${label}`);
      }
      if (ef.dailyAlchemy && capPerTrait.alchemy < 2) {
        capPerTrait.alchemy++;
        game.addItem?.('pill_qi', 1);
        if (game.player) game.player.cult = (game.player.cult || 0) + 25;
        reports.push(`${d.name}(丹道圣手) 成丹 +1 聚气丹、掌门修为 +25`);
      }
      if (ef.dailyCredits && capPerTrait.credits < 2) {
        capPerTrait.credits++;
        const gain = 35 + era * 15;
        game.addItem?.('credits', gain);
        reports.push(`${d.name}(聚财童子) 持家创收 +${gain} 灵币`);
      }
      if (ef.dailyArtisan && capPerTrait.artisan < 2) {
        capPerTrait.artisan++;
        game.addItem?.('iron', 3);
        game.addItem?.('copper', 2);
        reports.push(`${d.name}(天工巧匠) 精工省料 +3 精铁 +2 赤铜`);
      }
    }
  }
  if (reports.length > 0) {
    const line = `门人奇才佳话：${reports.join('；')}！`;
    game.addLog?.(line, 'gold');
    addSectChronicle(game, reports[0], 'trait');
  }
}

// ======================================================================
// 四大羁绊伙伴：好感 30 / 60 / 90 解锁专属剧情对话与个人羁绊任务
// 存档：NPC 好感 / 已领奖励 / 已读剧情均存于 game.stats.bonds（随 stats 自动存档）
//       门人伙伴（苏清秋、林霜）的好感存于门人自身 d.affinity
// ======================================================================
export const BOND_THRESHOLDS = [30, 60, 90];

function bondState(game) {
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  if (!game.stats.bonds || typeof game.stats.bonds !== 'object') game.stats.bonds = {};
  const s = game.stats.bonds;
  for (const k of ['affinity', 'claimed', 'seen', 'notified', 'questNotified', 'last']) {
    if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  }
  return s;
}

// 城镇、废墟、赠送的开局场景都在同一张地表，不能替本宗完成营造目标。
function completeColonyBuilding(b) {
  return !!(b && (b.playerBuilt === true || b.builtByCoop) && !b.ancient && !b.hostile && !b.blueprint);
}

function countSurfaceBuildings(game, pred) {
  let n = 0;
  forEachSurfaceBuilding(game, (t) => {
    const b = t.building;
    if (completeColonyBuilding(b) && pred(b)) n++;
  });
  return n;
}

function countPlantedCrops(game) {
  let n = 0;
  forEachSurfaceCrop(game, () => { n++; });
  return n;
}

function firstExistingItem(ids, fallback) {
  for (const id of ids) if (ITEMS[id]) return id;
  return fallback;
}

const ownedCityCount = (g) => (g.settlements || []).filter(s => s.faction === 'player' && s.id !== 'capital').length;

export const COMPANION_BONDS = {
  su_qingqiu: {
    key: 'su_qingqiu', name: '苏清秋', title: '首席剑修', portraitKey: 'su_qingqiu', sealText: '清秋',
    kind: 'disciple', names: ['苏清秋'], baseAffinity: 20,
    absentText: '（苏清秋尚未拜入山门——完成第三章搜刮旧世废墟后，这位逃难剑修便会前来投奔。）',
    smallTalk: [
      ['掌门，宗门里的活我都记着呢。剑……先放一放，等田里的灵稻收完再说。', '我从废墟里逃出来时只带了这柄断剑。别看它锈了，剑脊上还刻着祖父武馆的名字。'],
      ['今日巡山，我在剑冢附近听见风里有剑鸣……是错觉吧？', '掌门的剑法比上次又快了半分，我得加紧练了。'],
      ['有掌门在前头，我这把剑才知道该往哪儿指。', '以前只想活下去，现在……想让这座山门一直亮着灯。'],
      ['清秋此生，只为一人一宗拔剑。掌门，往后的路我陪你走到诸天尽头。', '若有一日宗门遭劫，我便是山门前最后一道剑光。'],
    ],
    tiers: [
      {
        at: 30, name: '断剑与故乡',
        pages: [
          '掌门……你问这柄断剑？它叫「秋水」。旧世崩塌那年，祖父的武馆塌了半边，他把剑塞进我怀里，说：「剑断了不要紧，剑心别断。」',
          '我抱着它在废墟里躲了三十七天，魔尸从头顶的楼板上走过去，我连呼吸都不敢。',
          '所以……谢谢你收留我。若掌门愿意，请陪我斩够三十个妖魔——我想告诉祖父，秋水还能出鞘。',
        ],
        quest: {
          id: 'su_t1', title: '秋水重鸣', desc: '累计斩杀 30 名妖魔敌寇',
          progress: (g) => ({ cur: g.stats?.kills || 0, target: 30 }),
          reward: { scroll_sword_rain: 1, credits: 120 }, rewardText: '青冥剑雨诀卷轴 ×1、120 灵币、苏清秋攻击 +6',
          apply: (g, d) => { if (d) d.dmg = (d.dmg || 13) + 6; },
        },
      },
      {
        at: 60, name: '剑心试炼',
        pages: [
          '掌门，昨夜我梦见自己站在雷云之下，一剑劈开了天。醒来时，秋水剑身上的锈……褪了一寸。',
          '我想我的剑心快到门槛了。可我一个人跨不过去——修行这条路，总要有人走在前面照亮。',
          '等掌门筑基那日，请让我在一旁护法。我想亲眼看看，那道门后面是什么样子。',
        ],
        quest: {
          id: 'su_t2', title: '同证筑基', desc: '掌门突破至筑基期（境界 ≥ 3）',
          progress: (g) => ({ cur: Math.min(3, g.player?.realm || 0), target: 3 }),
          reward: { pill_foundation: 1 }, rewardText: '筑基灵丹 ×1、苏清秋气血上限 +30、个人心情「与掌门并肩论剑」+8',
          apply: (g, d) => {
            if (d) { d.maxHp = (d.maxHp || 100) + 30; d.hp = d.maxHp; addDiscipleMemory(g, d, '与掌门并肩论剑', 8, 3, 'su_bond_duel'); }
          },
        },
      },
      {
        at: 90, name: '清秋一剑，守此山门',
        pages: [
          '掌门，秋水已经完全不锈了。你看——剑身里映着的，是咱们宗门的灯火。',
          '祖父说剑心别断。我从前不懂，以为剑心是恨，是不服。现在我知道了，剑心是「有想守护的东西」。',
          '所以，苏清秋在此立誓：此生此剑，只为太初一宗、为掌门一人出鞘。待你统御九州三城之日，我要在城头为你舞一曲剑。',
        ],
        quest: {
          id: 'su_t3', title: '九州城头剑舞', desc: '统御至少 3 座九州城池',
          progress: (g) => ({ cur: ownedCityCount(g), target: 3 }),
          reward: { scroll_star_domain: 1, credits: 300 }, rewardText: '诛仙破界剑域卷轴 ×1、300 灵币、苏清秋攻击 +12、全宗「首席剑修立誓守山」+6',
          apply: (g, d) => {
            if (d) d.dmg = (d.dmg || 13) + 12;
            addSectMemory(g, '首席剑修立誓守山', 6, 3, 'su_bond_oath');
          },
        },
      },
    ],
  },
  lin_shuang: {
    key: 'lin_shuang', name: '林霜', title: '旧世机甲匠师', portraitKey: 'lin_shuang', sealText: '天工',
    kind: 'disciple', names: ['林霜'], baseAffinity: 10,
    absentText: '（林霜仍守在东边的旧世高铁残桥——去残桥找她聊聊，完成第三章后便可邀请她入宗。）',
    smallTalk: [
      ['别碰那个红色的阀门！……啊，抱歉，职业病。', '你们修仙的管这叫「灵气」，我们以前管它叫「异常能量读数」。本质上都一样，就是单位换算麻烦。'],
      ['传送带的拐角我重新算了一遍公差，现在一分钟能多跑两件货。', '有时候半夜醒来，还以为自己在维修班宿舍，窗外有列车经过。'],
      ['掌门，你是第一个认真听我讲变压器原理的人。……不，打瞌睡不算。', '我把列车黑匣子里的线路图都备份进宗门书院了，以后谁都能学。'],
      ['旧世没能留住的东西，我想在这里一件件造回来——和你一起。', '等机甲麒麟起飞那天，第一个坐上去的必须是你。我连安全带都调好了。'],
    ],
    tiers: [
      {
        at: 30, name: '残桥上的最后一班车',
        pages: [
          '那节车厢是 G7 次的末班车。崩塌那晚灵能读数全线爆表，列车自动制动，停在了桥中间。',
          '乘客都疏散了，我留下来，是因为总得有人记得这些机器是怎么运转的。……听起来很傻吧？',
          '不过现在我有新车间了。帮我在宗门里搭起至少 4 台天工机器——我想看看灵能产线能不能比旧世的流水线更漂亮。',
        ],
        quest: {
          id: 'lin_t1', title: '新世流水线', desc: '在地表建成至少 4 座天工产线机器（钻机/熔炉/装配机/传送带等）',
          progress: (g) => ({ cur: countSurfaceBuildings(g, b => BUILDINGS[b.id]?.cat === 'factory'), target: 4 }),
          reward: { chip: 6, battery: 4 }, rewardText: '符篆芯片 ×6、聚灵电池 ×4',
        },
      },
      {
        at: 60, name: '列车核心重启',
        pages: [
          '我一直没告诉你——那节车厢底下，还封着一颗旧世的灵能牵引核心。它没坏，只是……睡着了。',
          '要唤醒它，得先懂灵能微电子。旧世的人只摸到了门槛，可你们书院的符篆芯片，恰好能补上最后那块拼图。',
          '掌门，研究【灵能微电子学】吧。我想让它再转一次——就一次也好。',
        ],
        quest: {
          id: 'lin_t2', title: '唤醒牵引核心', desc: '研究科技【灵能微电子学】',
          progress: (g) => ({ cur: (g.unlockedTechs || []).includes('electric_qi') ? 1 : 0, target: 1 }),
          reward: { mech_core: 1, science: 120 }, rewardText: '天工机甲核 ×1、120 科研、林霜个人心情「核心重新转动」+10',
          apply: (g, d) => { if (d) addDiscipleMemory(g, d, '旧世核心重新转动', 10, 3, 'lin_bond_core'); },
        },
      },
      {
        at: 90, name: '旧世与新世的桥',
        pages: [
          '牵引核心转起来的那一刻，我哭了。不是因为怀念——是因为我终于确定，旧世没有白白结束。',
          '那座残桥以前连着两座城，现在它连着旧世和新世。而你……是站在桥中间的人。',
          '最后一个愿望：让机甲麒麟飞起来。旧世的钢铁，新世的灵气，一起冲上天——那会是我造过最美的东西。',
        ],
        quest: {
          id: 'lin_t3', title: '钢铁麒麟腾空', desc: '研究【机械山海工程】或拥有一只机甲麒麟',
          progress: (g) => ({
            cur: ((g.unlockedTechs || []).includes('mecha_beasts') || (g.beasts || []).some(b => b.tamed && b.speciesId === 'mecha_qilin')) ? 1 : 0,
            target: 1,
          }),
          reward: { mech_core: 2, mech_repair_kit: 2 }, rewardText: '天工机甲核 ×2、机甲修理包 ×2、全宗「天工匠心薪火相传」+5',
          apply: (g) => addSectMemory(g, '天工匠心薪火相传', 5, 3, 'lin_bond_bridge'),
        },
      },
    ],
  },
  taixu_fairy: {
    key: 'taixu_fairy', name: '云渺', title: '太虚仙子', portraitKey: 'taixu_fairy', sealText: '太虚',
    kind: 'npc', names: ['云渺', '太虚仙子·云渺', '太虚仙子'], baseAffinity: 12,
    smallTalk: [
      ['此树已守望九州一千三百年。若你倦了，便来树下坐坐。', '凡人总急着赶路。可灵气复苏，本就是从一朵桃花开始的。'],
      ['你身上的灵气比初见时清亮了许多。看来这条路，你走得认真。', '桃花今年开得早，许是你山门的灯火暖了地脉。'],
      ['我很久没有和人说这么多话了。……再坐一会儿吧。', '你可知，天外还有天？那些星光里，有我来时的路。'],
      ['一千三百年，我只见过一次这样的人——那个人后来飞升了，再也没回来。你……会回来的吧？', '你若去往诸天，我便在这棵树下，替你守着九州的春天。'],
    ],
    tiers: [
      {
        at: 30, name: '一树桃花，一千三百年',
        pages: [
          '旧世崩塌那夜，万木俱焚。唯有这棵桃树在灰烬里重新抽芽——那一刻，天地间第一缕灵气醒了。',
          '我从太虚而来，奉命守这第一缕灵气。可守了一千三百年，也会寂寞。',
          '你既有心问道，便先把根基打牢。待你修至炼气圆满，我以桃露为你洗一次经脉。',
        ],
        quest: {
          id: 'yun_t1', title: '桃露洗髓', desc: '掌门修至炼气圆满（境界 ≥ 2）',
          progress: (g) => ({ cur: Math.min(2, g.player?.realm || 0), target: 2 }),
          reward: { pill_qi: 3 }, rewardText: '聚气丹 ×3、+100 修为、道心回满',
          apply: (g) => { g.player.cult += 100; g.player.sanity = 100; },
        },
      },
      {
        at: 60, name: '灵气复苏之源',
        pages: [
          '你可知灵气为何复苏？不是天恩，是因为人间还有人愿意种下一粒种子，等它发芽。',
          '这棵桃树记得每一个在废墟里种地的人。他们大多没能等到收成。',
          '让你的灵田同时绿上二十四株吧。地脉会记住你的名字——我也会。',
        ],
        quest: {
          id: 'yun_t2', title: '万亩春色', desc: '宗门灵田同时种植至少 24 株作物',
          progress: (g) => ({ cur: countPlantedCrops(g), target: 24 }),
          reward: {}, rewardText: '+1 道果点、珍稀灵种、全宗「仙子祝福·春满山门」+6',
          apply: (g) => {
            g.player.daoPoints = (g.player.daoPoints || 0) + 1;
            g.addItem(firstExistingItem(['seed_peach', 'seed_starflower', 'seed_quantumshroom', 'seed_bloodginseng'], 'seed_icelotus'), 3);
            addSectMemory(g, '仙子祝福·春满山门', 6, 3, 'yun_bond_spring');
          },
        },
      },
      {
        at: 90, name: '太虚之外',
        pages: [
          '我曾以为，守着这棵树就是我的全部。直到看见你一步步把九州的灯火点亮。',
          '太虚之外是诸天，诸天之外是更大的诸天。我来时的路，就藏在那些星光里。',
          '若有一日你冲破九州的天幕，请替我看一眼太虚的故乡——然后，回来告诉我。',
        ],
        quest: {
          id: 'yun_t3', title: '替她看一眼故乡', desc: '破界升维至星球尺度及以上',
          progress: (g) => ({ cur: Math.min(1, g.cosmos?.maxScale || 0), target: 1 }),
          reward: { scroll_meteor: 1 }, rewardText: '天外陨星大阵卷轴 ×1、+2 道果点、称号「仙缘知己」',
          apply: (g) => {
            g.player.daoPoints = (g.player.daoPoints || 0) + 2;
            bondState(g).titles = Array.from(new Set([...(bondState(g).titles || []), '仙缘知己']));
          },
        },
      },
    ],
  },
  shen_wanshan: {
    key: 'shen_wanshan', name: '沈万山', title: '青云商会大掌柜', portraitKey: 'shen_wanshan', sealText: '万山',
    kind: 'npc', names: ['沈万山', '青云游商·沈万山'], baseAffinity: 15,
    smallTalk: [
      ['哎哟掌门！今儿行情好，看看这批灵种？童叟无欺！', '做买卖嘛，讲究一个「信」字。末世里，信比灵石还值钱。'],
      ['掌门最近出手越来越阔绰了，沈某佩服！', '青云灵市每日随节气起伏，低吸高抛，这是沈家三代的诀窍。'],
      ['不瞒掌门，沈某走南闯北这么多年，像贵宗这样讲信用的主顾，不多。', '我那商队啊，最近都绕着贵宗的山门走——安全！'],
      ['掌门，沈某这辈子最得意的买卖，就是当年押注了你。', '诸天那么大，总得有人把货送到星星上去。这活儿，沈某包了！'],
    ],
    tiers: [
      {
        at: 30, name: '青云第一单',
        pages: [
          '掌门可知沈某为何总在你山门外转悠？——因为我闻得出来，哪里会出大主顾。',
          '旧世崩塌前，沈家在青云镇开了三代绸缎庄。崩塌后，绸缎不值钱了，可「信」还值钱。',
          '这样，你在灵市里跟我做满十五笔买卖，我便当你是自家人——往后有好货，先紧着你。',
        ],
        quest: {
          id: 'shen_t1', title: '十五笔买卖', desc: '在青云灵市累计完成 15 笔交易',
          progress: (g) => ({ cur: g.stats?.marketTrades || 0, target: 15 }),
          reward: { credits: 200, seed_cyberwheat: 4 }, rewardText: '200 灵币、光伏灵麦种 ×4',
        },
      },
      {
        at: 60, name: '九州商路',
        pages: [
          '自家人说句实话：青云商会里，有人想拿你们宗门当肥羊宰。沈某压下来了。',
          '可我一个人压不了多久。若贵宗与青云商镇交情够深，那些人就不敢动歪心思。',
          '把青云商镇的关系做到八十，或者干脆把它纳入版图——到那时，九州商路就是咱们的了。',
        ],
        quest: {
          id: 'shen_t2', title: '打通九州商路', desc: '青云商镇关系 ≥ 80，或已将其纳入版图',
          progress: (g) => {
            const st = (g.settlements || []).find(s => s.id === 'qingyun');
            const v = st ? (st.faction === 'player' ? 80 : Math.max(0, st.relation || 0)) : 0;
            return { cur: Math.min(80, v), target: 80 };
          },
          reward: { credits: 500, spirit_wine: 3 }, rewardText: '500 灵币、青云百花灵酿 ×3',
        },
      },
      {
        at: 90, name: '诸天商盟',
        pages: [
          '掌门，沈某这辈子最得意的买卖，就是当年在你山门外押了第一注。',
          '九州太小了。我听说星海那头有会走路的城、会说话的星舟——那得是多大的生意！',
          '待你库藏三千灵币、踏出九州天幕，沈家商号便挂上贵宗旗号，一起做诸天的买卖！',
        ],
        quest: {
          id: 'shen_t3', title: '诸天商号', desc: '库存 ≥ 3000 灵石币，且已破界升维至星球尺度',
          progress: (g) => {
            const c = Math.min(1, (g.inv?.credits || 0) / 3000);
            const s = (g.cosmos?.maxScale || 0) >= 1 ? 1 : 0;
            return { cur: Math.floor((c * 0.5 + s * 0.5) * 100), target: 100 };
          },
          reward: { mech_core: 2, credits: 1000 }, rewardText: '天工机甲核 ×2、1000 灵币、称号「诸天财神」',
          apply: (g) => {
            bondState(g).titles = Array.from(new Set([...(bondState(g).titles || []), '诸天财神']));
          },
        },
      },
    ],
  },
};

function resolveCompanionKey(discipleOrKey) {
  if (!discipleOrKey) return null;
  if (typeof discipleOrKey === 'string') {
    if (COMPANION_BONDS[discipleOrKey]) return discipleOrKey;
    for (const c of Object.values(COMPANION_BONDS)) {
      if (c.names.some(n => discipleOrKey === n || discipleOrKey.includes(n))) return c.key;
    }
    return null;
  }
  const obj = discipleOrKey;
  if (obj.companionKey && COMPANION_BONDS[obj.companionKey]) return obj.companionKey;
  const name = String(obj.name || '');
  for (const c of Object.values(COMPANION_BONDS)) {
    if (c.names.some(n => name === n || name.includes(n))) return c.key;
  }
  return null;
}

function findCompanionDisciple(game, key) {
  const c = COMPANION_BONDS[key];
  if (!c || c.kind !== 'disciple') return null;
  return (game?.disciples || []).find(d => d && d.hp > 0 && c.names.includes(d.name)) || null;
}

/** 读取伙伴好感（0~100）。可传门人对象、伙伴 key（su_qingqiu / lin_shuang / taixu_fairy / shen_wanshan）或姓名 */
export function getCompanionAffinity(game, discipleOrKey) {
  const key = resolveCompanionKey(discipleOrKey);
  if (key) {
    const c = COMPANION_BONDS[key];
    if (c.kind === 'disciple') {
      const d = (discipleOrKey && typeof discipleOrKey === 'object') ? discipleOrKey : findCompanionDisciple(game, key);
      if (!d) return 0;
      return Math.round(clampNum(typeof d.affinity === 'number' ? d.affinity : c.baseAffinity, 0, 100));
    }
    const s = bondState(game);
    return Math.round(clampNum(typeof s.affinity[key] === 'number' ? s.affinity[key] : c.baseAffinity, 0, 100));
  }
  if (discipleOrKey && typeof discipleOrKey === 'object') return Math.round(clampNum(discipleOrKey.affinity || 0, 0, 100));
  return 0;
}

/** 增减伙伴好感，返回新好感值。普通门人同样写入 d.affinity */
export function addCompanionAffinity(game, discipleOrKey, delta) {
  if (!game || !delta) return getCompanionAffinity(game, discipleOrKey);
  const key = resolveCompanionKey(discipleOrKey);
  const c = key ? COMPANION_BONDS[key] : null;
  if (c && c.kind === 'npc') {
    const s = bondState(game);
    const cur = typeof s.affinity[key] === 'number' ? s.affinity[key] : c.baseAffinity;
    s.affinity[key] = clampNum(cur + delta, 0, 100);
    return Math.round(s.affinity[key]);
  }
  const d = (discipleOrKey && typeof discipleOrKey === 'object') ? discipleOrKey : (key ? findCompanionDisciple(game, key) : null);
  if (!d) return 0;
  const base = typeof d.affinity === 'number' ? d.affinity : (c ? c.baseAffinity : 0);
  d.affinity = clampNum(base + delta, 0, 100);
  return Math.round(d.affinity);
}

function buildCompanionQuests(game, key, affinity, d) {
  const c = COMPANION_BONDS[key];
  const s = bondState(game);
  const claimed = s.claimed[key] || [];
  return c.tiers.map(t => {
    let prog = { cur: 0, target: 1 };
    try { prog = t.quest.progress(game, d) || prog; } catch (_) {}
    const cur = Math.min(prog.target, Math.max(0, Math.floor(prog.cur || 0)));
    return {
      at: t.at, name: t.name, id: t.quest.id, title: t.quest.title, desc: t.quest.desc,
      cur, target: prog.target, done: cur >= prog.target,
      unlocked: affinity >= t.at, claimed: claimed.includes(t.at), rewardText: t.quest.rewardText,
    };
  });
}

/** 领取羁绊任务奖励：tierAt 省略时自动领取首个「已解锁且完成未领」的奖励 */
export function claimCompanionBondReward(game, discipleOrKey, tierAt = null) {
  if (!hasSimulationAuthority(game)) return false;
  const key = resolveCompanionKey(discipleOrKey);
  if (!game || !key) return false;
  const c = COMPANION_BONDS[key];
  const d = c.kind === 'disciple'
    ? ((discipleOrKey && typeof discipleOrKey === 'object') ? discipleOrKey : findCompanionDisciple(game, key))
    : null;
  if (c.kind === 'disciple' && (!d || d.dead || d.hp<=0 || !game.disciples?.includes(d))) {
    game.toast?.(`【${c.name}】眼下不在宗门。`, 'warn');
    return false;
  }
  const affinity = getCompanionAffinity(game, d || key);
  const quests = buildCompanionQuests(game, key, affinity, d);
  const q = tierAt === null
    ? quests.find(x => x.unlocked && x.done && !x.claimed)
    : quests.find(x => x.at === tierAt);
  if (!q || !q.unlocked || !q.done || q.claimed) {
    game.toast?.('羁绊任务尚未完成或奖励已领取。', 'warn');
    return false;
  }
  const tier = c.tiers.find(t => t.at === q.at);
  for (const [id, n] of Object.entries(tier.quest.reward || {})) {
    if (ITEMS[id] || id === 'credits' || id === 'science') game.addItem(id, n);
  }
  try { tier.quest.apply?.(game, d); } catch (_) {}
  const s = bondState(game);
  s.claimed[key] = Array.from(new Set([...(s.claimed[key] || []), q.at]));
  game.audio?.play('achievement');
  game.toast?.(`羁绊任务【${q.title}】完成！${c.name}：${q.rewardText}`, 'good');
  game.addLog?.(`与【${c.name}】的羁绊任务「${q.title}」圆满达成，获得：${q.rewardText}！`, 'gold');
  return true;
}

/**
 * 伙伴羁绊对话：返回可直接传给 portraits.openNpcDialogue(game, opts) 的对象，并附带好感/阶段/任务数据。
 * 非伙伴返回 null。
 */
export function getCompanionBondDialogue(game, discipleOrKey) {
  const key = resolveCompanionKey(discipleOrKey);
  if (!game || !key) return null;
  const c = COMPANION_BONDS[key];
  const s = bondState(game);
  const d = c.kind === 'disciple'
    ? ((discipleOrKey && typeof discipleOrKey === 'object' && discipleOrKey.hp > 0) ? discipleOrKey : findCompanionDisciple(game, key))
    : null;
  const present = c.kind === 'npc' || !!d;
  const affinity = present ? getCompanionAffinity(game, d || key) : 0;
  const tier = BOND_THRESHOLDS.filter(t => affinity >= t).length;
  const nextThreshold = BOND_THRESHOLDS.find(t => affinity < t) || null;
  const quests = buildCompanionQuests(game, key, affinity, d);
  const seen = s.seen[key] || [];
  // 羁绊剧情按顺序解锁：先讲最早一段未读的故事，即使好感一次跨过多个阶段也不会错过
  const unseenStory = c.tiers.find(t => affinity >= t.at && !seen.includes(t.at)) || null;
  const activeQuest = quests.find(q => q.unlocked && !q.claimed) || null;
  const hearts = '心'.repeat(tier) + '空'.repeat(3 - tier);

  let text;
  if (!present) {
    text = [c.absentText || `（${c.name}暂不在宗门。）`];
  } else if (unseenStory) {
    text = [`【羁绊 · ${unseenStory.name}】`, ...unseenStory.pages];
  } else {
    const talk = c.smallTalk[Math.min(tier, c.smallTalk.length - 1)] || c.smallTalk[0];
    text = [talk[Math.floor(Math.random() * talk.length)]];
  }
  if (present) {
    const status = [`${hearts} 好感 ${affinity}/100${nextThreshold ? `（${nextThreshold} 解锁下一段羁绊剧情）` : '（羁绊已至巅峰）'}`];
    if (activeQuest) status.push(`羁绊任务「${activeQuest.title}」：${activeQuest.desc}（${activeQuest.cur}/${activeQuest.target}）${activeQuest.done ? '  可领取！' : ''}`);
    text.push(status.join('\n'));
  }

  const choices = [];
  if (present) {
    const surface=game.worlds?.surface, room=game.multiplayer?.roomCode;
    for (const q of quests) {
      if (q.unlocked && q.done && !q.claimed) {
        choices.push({
          label: `领取羁绊奖励「${q.title}」`, style: 'gold',
          hint: q.rewardText,
          onClick: (g) => g===game && g.worlds?.surface===surface && g.multiplayer?.roomCode===room
            && claimCompanionBondReward(g, d || key, q.at),
        });
      }
    }
    for (const t of c.tiers) {
      if (affinity >= t.at && seen.includes(t.at) && t !== unseenStory) {
        choices.push({
          label: `重温·${t.name}`, style: 'ghost', keepOpen: true,
          onClick: (g, api) => api?.setText?.([`【羁绊 · ${t.name}】`, ...t.pages]),
        });
      }
    }
  }
  choices.push({ label: '告辞', style: 'ghost' });

  return {
    key, companionKey: key, name: c.name, title: c.title, portraitKey: c.portraitKey, sealText: c.sealText,
    disciple: d || undefined, present, affinity, tier, hearts, nextThreshold,
    storyTier: unseenStory ? unseenStory.at : null,
    quests, activeQuest, text, choices,
  };
}

/** 一键打开伙伴羁绊对话（自动标记新剧情已读），返回对话框 api；非伙伴返回 null */
export function openCompanionBondDialogue(game, discipleOrKey) {
  if (!hasSimulationAuthority(game)) return null;
  const dlg = getCompanionBondDialogue(game, discipleOrKey);
  if (!dlg) return null;
  if (dlg.storyTier) {
    const s = bondState(game);
    s.seen[dlg.key] = Array.from(new Set([...(s.seen[dlg.key] || []), dlg.storyTier]));
  }
  try {
    return openNpcDialogue(game, dlg);
  } catch (_) {
    return null;
  }
}

/** 四大伙伴总览（供 UI 列表 / 羁绊面板） */
export function getCompanionList(game) {
  return Object.keys(COMPANION_BONDS).map(key => {
    const dlg = getCompanionBondDialogue(game, key);
    return {
      key, name: dlg.name, title: dlg.title, portraitKey: dlg.portraitKey,
      present: dlg.present, affinity: dlg.affinity, tier: dlg.tier, hearts: dlg.hearts,
      nextThreshold: dlg.nextThreshold, activeQuest: dlg.activeQuest,
      claimable: dlg.quests.some(q => q.unlocked && q.done && !q.claimed),
      hasNewStory: !!dlg.storyTier,
    };
  });
}

// 每日羁绊自然增长：伙伴门人同居共事、沈万山随交易、云渺随修行与探访
function tickCompanionAffinityDaily(game) {
  const s = bondState(game);
  for (const key of ['su_qingqiu', 'lin_shuang']) {
    const d = findCompanionDisciple(game, key);
    if (d) addCompanionAffinity(game, d, (d.mood ?? 80) >= 75 ? 2 : 1);
  }
  const trades = game.stats?.marketTrades || 0;
  const lastTrades = typeof s.last.trades === 'number' ? s.last.trades : trades;
  const qy = (game.settlements || []).find(st => st.id === 'qingyun');
  addCompanionAffinity(game, 'shen_wanshan', 1 + Math.min(6, Math.max(0, trades - lastTrades)) + ((qy && (qy.faction === 'player' || (qy.relation || 0) >= 70)) ? 2 : 0));
  s.last.trades = trades;

  const breaks = game.stats?.breakthroughs || 0;
  const visits = game.stats?.landmarkVisits || 0;
  const lastBreaks = typeof s.last.breaks === 'number' ? s.last.breaks : breaks;
  const lastVisits = typeof s.last.visits === 'number' ? s.last.visits : visits;
  addCompanionAffinity(game, 'taixu_fairy', 1 + Math.max(0, breaks - lastBreaks) * 6 + Math.min(4, Math.max(0, visits - lastVisits) * 2));
  s.last.breaks = breaks;
  s.last.visits = visits;
}

// 羁绊阶段 / 任务达成提醒（约每 2 秒检测一次）
export function evaluateCompanionBonds(game) {
  if (!game) return;
  const s = bondState(game);
  for (const key of Object.keys(COMPANION_BONDS)) {
    const c = COMPANION_BONDS[key];
    const d = c.kind === 'disciple' ? findCompanionDisciple(game, key) : null;
    if (c.kind === 'disciple' && !d) continue;
    const aff = getCompanionAffinity(game, d || key);
    const notified = s.notified[key] || (s.notified[key] = []);
    for (const t of c.tiers) {
      if (aff >= t.at && !notified.includes(t.at)) {
        notified.push(t.at);
        game.audio?.play('gong');
        recordRoutine(game, `与【${c.name}】的羁绊加深！解锁专属剧情「${t.name}」（好感 ${t.at}）`,
          `羁绊：与【${c.name}】好感达到 ${t.at}，解锁专属剧情「${t.name}」与羁绊任务「${t.quest.title}」——${t.quest.desc}。`);
      }
    }
    const qn = s.questNotified[key] || (s.questNotified[key] = []);
    for (const q of buildCompanionQuests(game, key, aff, d)) {
      if (q.unlocked && q.done && !q.claimed && !qn.includes(q.at)) {
        qn.push(q.at);
        game.toast?.(`【${c.name}】的羁绊任务「${q.title}」已完成，与其交谈即可领取奖励！`, 'good');
      }
    }
  }
}

// 奇遇事件刷怪：围绕宗门山门扇形刷出敌寇
function spawnEventEnemies(g, kinds, distTiles = 12, tag = null) {
  const w = g.worlds?.surface;
  if (!w || !g.enemies?.surface) return [];
  const cx = w.spawnX * TILE_SIZE + 16;
  const cy = w.spawnY * TILE_SIZE + 16;
  const sectCenter = { x: cx, y: cy };
  const baseAng = Math.random() * Math.PI * 2;
  const scale = 1 + (g.era || 0) * 0.12;
  const spawned = [];
  kinds.forEach((rawKind, i) => {
    const kind = ENEMY_TYPES[rawKind] ? rawKind : 'zombie';
    const ang = baseAng + (i - kinds.length / 2) * 0.22;
    const dist = distTiles * TILE_SIZE + Math.random() * 60;
    const prefTarget = { x: cx + Math.cos(ang) * dist, y: cy + Math.sin(ang) * dist };
    const pt = resolveReachableSpawn(w, {
      origin: sectCenter,
      target: prefTarget,
      reachTarget: sectCenter,
      unit: 'px',
      minDistance: Math.max(160, Math.round(dist * 0.55)),
      maxDistance: Math.max(360, Math.round(dist + 180)),
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
    });
    if (!pt) return;
    const en = createEnemy(kind, pt.x, pt.y, scale);
    en.aggro = true;
    if (tag) en._escortTag = tag;
    g.enemies.surface.push(en);
    spawned.push(en);
  });
  return spawned;
}

// 赤炎商队护镖契约：击退全部劫道魔修即结算重金镖银
function updateEscortContract(game) {
  const c = game._escortContract;
  if (!c) return;
  const enemies = game.enemies?.surface || [];
  const alive = enemies.filter(e => e && e._escortTag === c.tag && e.hp > 0).length;
  if (alive === 0) {
    game._escortContract = null;
    game.addItem('credits', c.reward);
    game.addItem('spirit_wine', 2);
    game.addItem('war_gear', 1);
    adjustSettlementRelation(game, 'qingyun', 15);
    addSectMemory(game, '护镖大捷，宗门扬名江湖', 6, 2, 'escort_win');
    game.audio?.play('coin');
    game.toast?.(`护镖大捷！赤炎商队奉上 ${c.reward} 灵币镖银与谢礼！`, 'good');
    game.addLog?.(`赤炎商队护镖功成：劫道魔修尽数伏诛，获镖银 +${c.reward} 灵币、+2 青云百花灵酿、+1 制式玄铁军备！`, 'gold');
  } else if (gameAbsTime(game) > c.until) {
    game._escortContract = null;
    for (const e of enemies) if (e && e._escortTag === c.tag) e._escortTag = null;
    const partial = Math.round(c.reward * 0.25);
    game.addItem('credits', partial);
    addSectMemory(game, '护镖失期，商队折损', -4, 1, 'escort_fail');
    game.toast?.(`护镖超时，商队仅付 ${partial} 灵币辛苦费。`, 'warn');
    game.addLog?.(`赤炎商队护镖逾期：仍有 ${alive} 名劫道魔修流窜，商队折损后仅支付 ${partial} 灵币。`, 'warn');
  }
}

// 奇遇由房主裁决。支付用同一批次账本，离仓时只交行囊里的米。
const grainChoices={undead_extortion:{rice:3,credits:70},beast_migration:{rice:4}};
function grainChoiceReason(g,id) {
  if (!hasSimulationAuthority(g)) return '仅房主可交粮。';
  const cost=grainChoices[id];
  if (!cost || !g.player || !g.worlds?.surface || (g.activeLayer && g.activeLayer!=='surface')) return '回到地表再交粮。';
  if (id==='undead_extortion' && !g.settlements?.some(s=>s.id==='baigu' && s.faction!=='player')) return '此地已无勒索使团。';
  if (cost.credits && !(g.inv?.credits>=cost.credits)) return '灵币不足。';
  return accessibleUnits(g,'rice')<cost.rice ? '需要灵稻 '+cost.rice+' 份，靠近仓库可动用仓粮。' : '';
}
registerNetCommand('story:grain', {
  domain:'economy', allowGuest:false,
  validate:(_g,p)=>typeof p?.id==='string' && Object.hasOwn(grainChoices,p.id),
  executeHost(g,p,ctx) {
    if (ctx?.isRemoteGuest || !hasSimulationAuthority(g)) return {ok:false,reason:'host_only'};
    if (!Object.hasOwn(grainChoices,p.id) || grainChoiceReason(g,p.id)) return {ok:false,reason:'unavailable'};
    const cost=grainChoices[p.id];
    const fromBag=g.coreOverhaul ? Math.max(0,cost.rice-(isPlayerNearStorage(g).ok?storedUnits(g,'rice'):0)) : 0;
    const result=FarmEconomy.exchangeStock({inv:g.inv,day:g.day,farmEconomy:FarmEconomy.ensureEconomyState(g)},cost);
    if (!result.ok) return result;
    if (fromBag) g.coreOverhaul.pocket.rice-=fromBag;
    if (g.coreOverhaul) reconcilePocketAndStorage(g);
    g.syncBackpack?.();
    return {ok:true};
  },
},{source:'strategy'});

// 天道奇遇事件库 (24大原创古今交融奇遇，其中 2 大诸天危机需破界升维后触发)
export const STORY_EVENTS = [
  {
    id: 'cyber_wanderer',
    badge: '山门奇遇',
    title: '流浪赛博散修叩响山门',
    desc: '一位背着损坏无人机与断剑的散修逃避尸潮来到宗门外，恳求加入门下，愿为宗门耕田守城、研习天工。',
    choices: [
      {
        label: '敞开山门接纳为正式门人（消耗 25 灵石币安家费，+1 门人）',
        run: (g) => {
          const w = g.worlds?.surface;
          const pos = findSafeSectDiscipleSpawn(w, 40, 20);
          if (!pos) {
            g.toast?.('山门四周被山石阻塞，散修暂无法入谷，请先开辟空地！', 'warn');
            return;
          }
          const refBonus = Math.max(0, Math.floor(Number(getTraditionModsSafe(g)?.refugeeWelcomeBonus) || 0));
          if (refBonus > 0) {
            g.toast?.('【归灯誓】明灯引路：散修感念宗门仁义，免安家费并携资入宗！', 'good');
          } else if ((g.inv.credits || 0) < 25) {
            g.toast('灵石币不足25，改为免费收留！', 'good');
          } else {
            g.inv.credits -= 25;
          }
          const d = createDisciple(pos.x, pos.y, 'worker');
          if (refBonus > 0) {
            d.level = (d.level || 1) + refBonus;
            d.maxHp = (d.maxHp || 100) + refBonus * 15;
            d.hp = d.maxHp;
            d.mood = 100;
            g.addItem?.('credits', 30 * refBonus);
          }
          g.disciples.push(d);
          g.addLog(`新门人【${d.name}】(${d.bg}·${d.trait.name}) 正式加入宗门！${refBonus > 0 ? `（归灯誓加成 Lv.${d.level}）` : ''}`, 'good');
        },
      },
      {
        label: '赐予一碗灵米饭，换取他手中的旧时代科技情报（+35 科研点，+2 现代废料）',
        run: (g) => {
          g.addItem('science', 35);
          g.addItem('scrap', 2);
          g.addLog('散修留下旧时代芯片图纸后拜别离去，获得 +35 悟道科研。', 'good');
        },
      },
    ],
  },
  {
    id: 'spirit_meteor',
    badge: '天象异变',
    title: '灵脉陨石坠落宗门近郊',
    desc: '一道青金流星划破夜空，坠落在灵竹青原边缘，散发出浓郁灵气与高纯度玄铁金属光泽！',
    choices: [
      {
        label: '立即组织人手抢收陨石核心（+10 原灵矿，+10 玄铁原矿，+6 精铁锭）',
        run: (g) => {
          g.addItem('spirit_ore', 10);
          g.addItem('iron_ore', 10);
          g.addItem('iron', 6);
          g.addLog('宗门抢先开采灵脉陨石，收获大量灵矿与玄铁！', 'gold');
        },
      },
      {
        label: '以掌门神识感悟天外道韵（+95 修为，+30 科研点）',
        run: (g) => {
          g.player.cult += 95;
          g.addItem('science', 30);
          g.addLog('掌门观摩星陨道痕，修为与悟道大幅精进！', 'gold');
        },
      },
    ],
  },
  {
    id: 'biolab_airdrop',
    badge: '旧世电台',
    title: '无线电截获生物研究所空投箱',
    desc: '老旧对讲机里传来自动应急广播：一批末世前封存的医疗与军工空投舱落在附近，但信号可能也引来了魔尸。',
    choices: [
      {
        label: '强行夺取空投补给！（+3 清毒抗生素，+30 灵能弹药，+4 符篆芯片，引来3只魔尸）',
        run: (g) => {
          g.addItem('antibiotic', 3);
          g.addItem('ammo', 30);
          g.addItem('chip', 4);
          const w = g.worlds.surface;
          for (let i = 0; i < 3; i++) {
            const pt = clampWorldCoord(w, (w.spawnX + 10) * TILE_SIZE + i * 24, w.spawnY * TILE_SIZE);
            const en = createEnemy('runner_zombie', pt.x, pt.y);
            en.aggro = true;
            g.enemies.surface.push(en);
          }
          g.audio?.play('warn');
          g.addLog('成功回收军工空投箱，但枪声与信标惊动了 3 只疾行魔尸！', 'warn');
        },
      },
      {
        label: '谨慎观察，只远程解析空投频段（+45 悟道科研点）',
        run: (g) => {
          g.addItem('science', 45);
          g.addLog('解析研究所加密频段，获得 +45 悟道科研。', 'good');
        },
      },
    ],
  },
  {
    id: 'qingyun_caravan',
    badge: '九州商队',
    title: '九州云游行商车队路过',
    desc: '挂着八卦灯笼的装甲越野商队停驻山门外，商队掌柜笑眯眯地展示着稀有种子与灵兽秘宝。',
    choices: [
      {
        label: '花费 60 灵石币收购稀有灵植包（+4 光伏灵麦种，+3 寒冰莲种，+2 血参种）',
        run: (g) => {
          if ((g.inv.credits || 0) < 60) {
            g.toast('灵石币不足 60！', 'warn');
            return;
          }
          g.inv.credits -= 60;
          g.addItem('seed_cyberwheat', 4);
          g.addItem('seed_icelotus', 3);
          g.addItem('seed_bloodginseng', 2);
          g.audio?.play('coin');
          g.addLog('从行商处购得珍稀灵植种子，农业产值即将起飞！', 'good');
        },
      },
      {
        label: '招募商队退役护卫加入我方军团（消耗 80 灵石币，+1 精锐战兵）',
        run: (g) => {
          if ((g.inv.credits || 0) < 80) {
            g.toast('灵石币不足 80！', 'warn');
            return;
          }
          const w = g.worlds?.surface;
          const pos = findSafeSectDiscipleSpawn(w, -36, 20);
          if (!pos) {
            g.toast?.('山门外通路阻塞，护卫暂无法入宗！', 'warn');
            return;
          }
          g.inv.credits -= 80;
          const s = createDisciple(pos.x, pos.y, 'soldier');
          g.disciples.push(s);
          g.audio?.play('gong');
          g.addLog(`退役精锐护卫【${s.name}】宣誓效忠，加入宗门战团！`, 'gold');
        },
      },
      {
        label: '以茶会友，交流九州商情（+50 灵石币顺手佣金）',
        run: (g) => {
          g.addItem('credits', 50);
          g.audio?.play('coin');
          g.addLog('为商队指明避尸路线，获赠 50 灵石币酬谢。', 'good');
        },
      },
    ],
  },
  {
    id: 'double_eleven_sale',
    badge: '青云商潮',
    title: '双十一青云灵市狂欢大促',
    desc: '青云商会挂起十里赛博霓虹横幅，高喊“满百灵币减三十、符篆芯片零点秒杀”！全宗门弟子都在刷灵能传音符疯狂加购。',
    choices: [
      {
        label: '趁低价狂扫军工与熬夜大礼包（消耗 70 灵币，+4 符篆芯片，+4 聚灵电池，+4 光伏麦种，+3 赛博泡面）',
        run: (g) => {
          if ((g.inv.credits || 0) < 70) {
            g.toast('灵石币不足 70，掌柜送了你 2 桶赛博灵能泡面当试吃！', 'good');
            g.addItem('cyber_noodles', 2);
            return;
          }
          g.inv.credits -= 70;
          g.addItem('chip', 4);
          g.addItem('battery', 4);
          g.addItem('seed_cyberwheat', 4);
          g.addItem('cyber_noodles', 3);
          adjustSettlementRelation(g, 'qingyun', 12);
          g.audio?.play('coin');
          g.addLog('双十一抄底成功！宗门仓库堆满灵能芯片、电池与赛博泡面！', 'gold');
        },
      },
      {
        label: '反向直播带货！借大促流量高价甩卖宗门特产（全品类市价 +25%，立刻入账 111 灵石币）',
        run: (g) => {
          for (const id of Object.keys(g.marketMults || {})) {
            g.marketMults[id] = Math.min(1.65, +((g.marketMults[id] || 1) * 1.25).toFixed(2));
          }
          g.addItem('credits', 111);
          g.audio?.play('coin');
          g.toast('青云灵市行情暴涨 25%！快按 V 抛售赚大钱！', 'good');
          g.addLog('宗门开启全息灵麦直播带货，斩获 111 灵石币并拉升青云灵市全线行情！', 'gold');
        },
      },
      {
        label: '没收灵能手机！全宗静坐清心抵制消费主义（全员心情 +18，掌门道心回满、修为 +65）',
        run: (g) => {
          g.player.sanity = 100;
          g.player.cult += 65;
          for (const d of g.disciples) {
            if (d.hp > 0) d.mood = Math.min(100, (d.mood || 80) + 18);
          }
          g.addLog('掌门带头戒断网购，全宗道心澄明、修为大进！', 'good');
        },
      },
    ],
  },
  {
    id: 'delivery_sword_mixup',
    badge: '御剑奇闻',
    title: '外卖剑修御剑送错极品丹药',
    desc: '一名身披黄袍、脚踏平衡飞剑的【饿了修】骑手急匆匆降落山门，塞给你一个印着“南天门VIP特供”的恒温丹箱便化作流光远去，显然送错单了……',
    choices: [
      {
        label: '拆箱笑纳！天予不取反受其咎（+1 筑基灵丹，+2 聚气丹，+2 赛博泡面，赛博南天门关系 -12）',
        run: (g) => {
          g.addItem('pill_foundation', 1);
          g.addItem('pill_qi', 2);
          g.addItem('cyber_noodles', 2);
          adjustSettlementRelation(g, 'cybertianting', -12);
          g.audio?.play('harvest');
          g.addLog('截胡南天门VIP外卖箱，收获筑基灵丹与极品丹药！对方发来一封愤怒差评！', 'gold');
        },
      },
      {
        label: '御剑传音退还丹箱并给五星好评（+120 灵币谢礼，赛博南天门关系 +20，掌门修为 +55）',
        run: (g) => {
          g.addItem('credits', 120);
          g.player.cult += 55;
          g.player.sanity = 100;
          adjustSettlementRelation(g, 'cybertianting', 20);
          g.audio?.play('coin');
          g.addLog('拾金不昧赢得骑手与南天门好评！获赠 120 灵石币打赏与外交好感！', 'good');
        },
      },
      {
        label: '倒杯灵能冰美式顺手高薪挖角骑手！（消耗 50 灵币，招募一名【外卖剑修】精锐战兵）',
        run: (g) => {
          const w = g.worlds?.surface;
          const pos = findSafeSectDiscipleSpawn(w, 32, -24);
          if (!pos) {
            g.toast?.('山门四周暂无可通行空地，骑手暂未入列！', 'warn');
            return;
          }
          if ((g.inv.credits || 0) >= 50) g.inv.credits -= 50;
          const s = createDisciple(pos.x, pos.y, 'soldier');
          s.bg = '外卖剑修';
          s.speed = Math.max(s.speed, 128);
          g.disciples.push(s);
          g.audio?.play('gong');
          g.addLog(`神速骑手【${s.name}】(外卖剑修) 脱下黄袍换上宗门战甲，正式入列！`, 'gold');
        },
      },
    ],
  },
  {
    id: 'undead_extortion',
    badge: '魔道来犯',
    title: '白骨尸教使者勒索“阴间保护费”',
    desc: '几名裹着破烂防化服的尸煞坛邪修在山门外架起高音喇叭嚣张喊话：“速交 70 灵币与 3 份灵稻孝敬尸祖，不然今夜就驱尸踩平你们的破传送带！”',
    choices: [
      {
        label: '“魔道妖人也敢撒野？全军随我剁了他们！”（刷出 4 名敌寇迎战，+90 修为，白骨坛关系 -15）',
        run: (g) => {
          g.player.cult += 90;
          adjustSettlementRelation(g, 'baigu', -15);
          const w = g.worlds.surface;
          for (let i = 0; i < 4; i++) {
            const pt = clampWorldCoord(w, (w.spawnX + 8 + i) * TILE_SIZE, (w.spawnY + 5) * TILE_SIZE);
            const en = createEnemy(i % 2 === 0 ? 'raider' : 'runner_zombie', pt.x, pt.y, 1 + g.era * 0.1);
            en.aggro = true;
            g.enemies.surface.push(en);
          }
          g.audio?.play('warn');
          g.toast('撕破脸皮！4 名白骨尸教劫匪已冲向山门！', 'warn');
          g.addLog('掌门怒斥白骨尸教使者，双方拔剑相向！战意激昂，修为 +90！', 'warn');
        },
      },
      {
        label: '假装交货，在麻袋里塞满【八卦雷符】炸他丫的！（白骨坛守军 -4，+95 灵币缴获，+40 科研）',
        run: (g) => {
          const st = g.settlements?.find(s => s.id === 'baigu');
          if (st && st.faction !== 'player') st.garrison = Math.max(6, st.garrison - 4);
          g.addItem('credits', 95);
          g.addItem('science', 40);
          g.audio?.play('magic');
          g.addLog('一声惊雷炸飞勒索使团！白骨尸煞坛守军受损，我方顺手缴获 95 灵币与邪修笔记！', 'gold');
        },
      },
      {
        label: '暂避锋芒（交 70 灵币与 3 灵稻，白骨尸煞坛关系 +28）',
        unavailable:g=>grainChoiceReason(g,'undead_extortion'),
        run: (g) => {
          if (!dispatchNetCommand(g,'story:grain',{id:'undead_extortion'}).ok) return;
          adjustSettlementRelation(g, 'baigu', 28);
          g.addLog('交出 70 灵币和 3 份灵稻，白骨尸煞坛使者撤离山门。', 'good');
        },
      },
    ],
  },
  {
    id: 'ancient_wafer_ruins',
    badge: '旧世遗珍',
    title: '古代 7 纳米灵能晶圆废墟发出信号',
    desc: '天工书院截获了来自旧纪元地下晶圆厂的周期脉冲，废墟中似乎还封存着完好的光刻八卦盘与军规级芯片！',
    choices: [
      {
        label: '派精锐小队掘取晶圆库（+6 符篆芯片，+4 聚灵电池，+8 现代废料，噪音短暂 +30）',
        run: (g) => {
          g.addItem('chip', 6);
          g.addItem('battery', 4);
          g.addItem('scrap', 8);
          g.noiseLevel = Math.min(100, (g.noiseLevel || 0) + 30);
          g.audio?.play('build');
          g.addLog('晶圆废墟发掘大获全胜！收获大量符篆芯片与聚灵电池！', 'gold');
        },
      },
      {
        label: '远程逆向解析光刻阵法图纸（+85 悟道科研点，+6 赤铜线）',
        run: (g) => {
          g.addItem('science', 85);
          g.addItem('copper', 6);
          g.audio?.play('magic');
          g.addLog('成功破译旧日微电子光刻典籍，获得 +85 悟道科研！', 'good');
        },
      },
      {
        label: '共享频段给【墨家天工城】展开联合考古（墨家关系 +25，+150 灵币，+35 科研）',
        run: (g) => {
          adjustSettlementRelation(g, 'mojia', 25);
          g.addItem('credits', 150);
          g.addItem('science', 35);
          g.audio?.play('coin');
          g.addLog('与墨家天工城强强联手，外交关系大涨并分得 150 灵币红利！', 'gold');
        },
      },
    ],
  },
  {
    id: 'beast_migration',
    badge: '山海灵潮',
    title: '山海异兽迁徙潮掠过灵竹青原',
    desc: '远方灵雾翻涌，成群的九色灵鹿、玄铁蛮牛与雷霆白虎正沿灵泉河畔大迁徙，万兽蹄声震得农田沙沙作响！',
    choices: [
      {
        label: '抛洒灵稻果蔬亲近兽群，直接收服一只神兽！（消耗 4 灵稻，立即获 1 只已驯服山海灵兽）',
        unavailable:g=>grainChoiceReason(g,'beast_migration'),
        run: (g) => {
          if (!dispatchNetCommand(g,'story:grain',{id:'beast_migration'}).ok) return;
          const pool = ['spirit_stag', 'armored_ox', 'thunder_tiger', 'azure_phoenix'];
          const spId = pool[Math.floor(Math.random() * pool.length)];
          const w = g.worlds.surface;
          const pOrigin = { x: g.player.x, y: g.player.y };
          const pt = resolveReachableSpawn(w, {
            origin: pOrigin,
            target: { x: g.player.x + 56, y: g.player.y + 24 },
            reachTarget: pOrigin,
            unit: 'px',
            minDistance: 32,
            maxDistance: 160,
            clearanceRadius: 0,
            avoidRock: true,
            isHostile: false,
          }) || pOrigin;
          const b = createBeast(spId, pt.x, pt.y, true);
          g.beasts.push(b);
          g.stats.tamedCount = (g.stats.tamedCount || 0) + 1;
          g.audio?.play('tame');
          g.toast(`奇缘！已直接驯服【${BEAST_SPECIES[spId].name}】，按 R 随时骑乘！`, 'good');
          g.addLog(`山海迁徙奇缘：一只【${BEAST_SPECIES[spId].name}】欣然认主，加入宗门！`, 'gold');
        },
      },
      {
        label: '沿兽道收集脱落灵角与兽肉（+6 异兽鲜肉，+8 纯化灵石，+4 镇魂麻醉镖）',
        run: (g) => {
          g.addItem('meat', 6);
          g.addItem('spirit_stone', 8);
          g.addItem('tranq_dart', 4);
          g.audio?.play('harvest');
          g.addLog('沿迁徙路线捡满异兽鲜肉与纯化灵石，满载而归！', 'good');
        },
      },
      {
        label: '观摩万兽奔腾参悟《山海御兽经》（全体已驯服灵兽满血，+55 科研，+60 修为）',
        run: (g) => {
          for (const b of g.beasts) {
            if (b.tamed && b.hp > 0) b.hp = b.maxHp;
          }
          g.addItem('science', 55);
          g.player.cult += 60;
          g.addLog('掌门观百兽悟道，已驯服灵兽状态全满，科研与修为双丰收！', 'gold');
        },
      },
    ],
  },
  {
    id: 'sword_prodigy_duel',
    badge: '山门论剑',
    title: '魔宗天才剑修御剑登门踢馆',
    desc: '一名背负霓虹双刃光剑、自称“黑莲剑子”的狂傲天才凌空叫阵：“听闻贵宗竟用传送带流水线炼剑，辱没仙道！可敢接我一剑？”',
    choices: [
      {
        label: '亲自拔剑迎战！教他做人！（境界≥2大胜：+180 灵币 +130 修为；否则苦战得 +90 修为 +2 聚气丹）',
        run: (g) => {
          if (g.player.realm >= 2) {
            g.addItem('credits', 180);
            g.player.cult += 130;
            adjustSettlementRelation(g, 'xuantian', 20);
            g.audio?.play('gong');
            g.toast('一剑败敌！黑莲剑子心服口服奉上赌注 180 灵币！', 'good');
            g.addLog('掌门三招击败登门踢馆的黑莲剑子，九州剑修无不震动！', 'gold');
          } else {
            g.player.cult += 90;
            g.addItem('pill_qi', 2);
            g.audio?.play('sword');
            g.addLog('与魔宗天才激战百招虽未完胜，却领悟剑意暴涨 +90 修为，对方留丹致敬离去！', 'good');
          }
        },
      },
      {
        label: '“时代变了道友！”打开九霄电网+现代弹幕齐射把他吓傻（+100 灵币赌注，+30 弹药，+60 科研）',
        run: (g) => {
          g.addItem('credits', 100);
          g.addItem('ammo', 30);
          g.addItem('science', 60);
          g.audio?.play('gun');
          g.addLog('赛博工业火力齐射瞬间击碎传统剑修世界观！对方丢下赌注仓皇御剑逃遁！', 'gold');
        },
      },
      {
        label: '摆下灵酒宴席论道，顺便安利自动化种田（+80 修为，玄天剑城关系 +25，+2 青云百花灵酿）',
        run: (g) => {
          g.player.cult += 80;
          g.addItem('spirit_wine', 2);
          adjustSettlementRelation(g, 'xuantian', 25);
          g.addLog('一场把酒言欢化干戈为玉帛！玄天剑城对本宗好感暴涨！', 'good');
        },
      },
    ],
  },
  {
    id: 'auspicious_snow_harvest',
    badge: '节气祥瑞',
    title: '瑞雪兆丰年 · 寒梅灵泉井喷',
    desc: '漫天瑞雪挟着纯净太阴灵气飘落山门，灵田泥土竟泛起淡青色宝光，枯木逢春、寒梅凌雪盛开，连河中锦鲤都跃出水面！',
    choices: [
      {
        label: '催动地脉灵气全面催熟现有灵田！（全部农作物生长 +65%，+3 寒冰莲，+2 青云百花灵酿）',
        run: (g) => {
          const w = g.worlds?.surface;
          if (w) {
            for (const row of w.tiles) {
              for (const t of row) {
                if (t.crop) {
                  t.watered = true;
                  t.crop.growth = Math.min(t.crop.maxGrowth, t.crop.growth + t.crop.maxGrowth * 0.65);
                  if (t.crop.growth >= t.crop.maxGrowth) t.crop.stage = 'ripe';
                }
              }
            }
          }
          g.addItem('icelotus', 3);
          g.addItem('spirit_wine', 2);
          g.audio?.play('harvest');
          g.toast('瑞雪催熟！全宗灵田即将迎来超级大丰收！', 'good');
          g.addLog('瑞雪滋养地脉，全宗灵植疯长 65%，并采得寒冰莲与灵酿！', 'gold');
        },
      },
      {
        label: '扫雪烹茶安抚全宗，闭关体悟太阴大道（掌门与全体门人气血/心情/道心全满，+75 修为）',
        run: (g) => {
          g.player.hp = g.player.maxHp;
          g.player.sanity = 100;
          g.player.qi = g.player.maxQi;
          g.player.cult += 75;
          for (const d of g.disciples) {
            if (d.hp > 0) { d.hp = d.maxHp; d.mood = 100; d.hunger = Math.max(d.hunger, 85); }
          }
          g.audio?.play('gong');
          g.addLog('瑞雪烹茶暖人心，全宗上下精神焕发，掌门修为 +75！', 'good');
        },
      },
      {
        label: '将太阴寒气导入熔炉冷却管，超频产线与书院（+65 科研点，+12 精铁锭，+8 纯化灵石）',
        run: (g) => {
          g.addItem('science', 65);
          g.addItem('iron', 12);
          g.addItem('spirit_stone', 8);
          g.audio?.play('build');
          g.addLog('天然液冷超频成功！书院算力暴涨，熔炉额外产出大批精铁与灵石！', 'gold');
        },
      },
    ],
  },
  {
    id: 'cyber_tribulation_overload',
    badge: '天雷异变',
    title: '赛博雷劫过载 · 灵能电网逆冲',
    desc: '宗门上空紫霄劫云骤聚，一道粗如水桶的天道雷劫竟被避雷针直接导流进地下电网！千兆伏特天雷正在线路中疯狂奔涌！',
    choices: [
      {
        label: '以身引雷淬炼肉身！险中求道！（掌门损 25 气血不致命，+165 修为，+40 科研点）',
        run: (g) => {
          g.player.hp = Math.max(15, g.player.hp - 25);
          g.player.cult += 165;
          g.addItem('science', 40);
          g.effects.push({ type: 'lightning', x1: g.player.x, y1: g.player.y - 260, x2: g.player.x, y2: g.player.y, life: 0.6, color: '#c084fc' });
          g.audio?.play('gong');
          g.toast('紫霄雷淬成功！掌门修为暴涨 +165！', 'good');
          g.addLog('掌门硬抗赛博雷劫淬体成功，经脉拓宽，修为暴增 165 点！', 'gold');
        },
      },
      {
        label: '全功率并网储能！把天雷灌进电池与芯片工厂！（+6 聚灵电池，+4 符篆芯片，+10 纯化灵石）',
        run: (g) => {
          g.addItem('battery', 6);
          g.addItem('chip', 4);
          g.addItem('spirit_stone', 10);
          g.audio?.play('magic');
          g.addLog('天道紫雷被瞬间转化为清洁能源！仓库充满聚灵电池与高纯灵石！', 'gold');
        },
      },
      {
        label: '泄流修复全宗建筑，顺手把雷弧引去烤野味（全部受损建筑满血，+2 机甲修理包，+6 异兽鲜肉）',
        run: (g) => {
          const w = g.worlds?.surface;
          if (w) {
            for (const row of w.tiles) {
              for (const t of row) {
                if (t.building && !t.building.hostile) t.building.hp = t.building.maxHp;
              }
            }
          }
          g.addItem('mech_repair_kit', 2);
          g.addItem('meat', 6);
          g.audio?.play('build');
          g.addLog('电弧紧急泄流化险为夷！全宗建筑修复如新，还白捡一顿雷烤异兽大餐！', 'good');
        },
      },
    ],
  },
  {
    id: 'bronze_hologram_slips',
    badge: '古今秘藏',
    title: '地脉古墓掘出青铜全息竹简',
    desc: '采矿门人在玄铁矿脉深处掘出一卷战国青铜竹简，接入聚灵电池后竟投射出立体星图，同载《墨经》机关术与量子阵法公式！',
    choices: [
      {
        label: '送入天工书院日夜破译，冲刺下一纪元！（+115 悟道科研点，+3 续命灵能冰美式）',
        run: (g) => {
          g.addItem('science', 115);
          g.addItem('iced_americano_qi', 3);
          g.audio?.play('gong');
          g.addLog('全息竹简极大推动宗门科技树演进！获得 +115 悟道科研！', 'gold');
        },
      },
      {
        label: '按竹简失传工艺立刻精炼玄铁与灵矿（+16 精铁锭，+14 赤铜线，+10 纯化灵石）',
        run: (g) => {
          g.addItem('iron', 16);
          g.addItem('copper', 14);
          g.addItem('spirit_stone', 10);
          g.audio?.play('build');
          g.addLog('照古法炉火提纯矿石，军工与工业原料暴涨！', 'good');
        },
      },
      {
        label: '拓印副本拍卖给九州名门大派（+260 灵石币，青云商镇与墨家天工城好感各 +15）',
        run: (g) => {
          g.addItem('credits', 260);
          adjustSettlementRelation(g, 'qingyun', 15);
          adjustSettlementRelation(g, 'mojia', 15);
          g.audio?.play('coin');
          g.addLog('青铜全息竹简拓本拍出天价 260 灵石币，九州诸侯交口称赞！', 'gold');
        },
      },
    ],
  },
  {
    id: 'sect_night_market',
    badge: '宗门烟火',
    title: '宗门灵厨大赛 · 赛博夜市开张',
    desc: '连日抗尸潮与赶工产线让门人紧绷许久，弟子们自发架起霓虹烧烤架与太极丹锅，提议办一场“万象灵厨夜市”犒劳全宗！',
    choices: [
      {
        label: '掌门豪气买单摆流水席！（消耗 40 灵币，全员饱食与心情回满，+3 灵米仙膳，+3 赛博泡面，+2 灵酿）',
        run: (g) => {
          if ((g.inv.credits || 0) >= 40) g.inv.credits -= 40;
          g.player.hunger = 100;
          g.player.sanity = 100;
          for (const d of g.disciples) {
            if (d.hp > 0) { d.hunger = 100; d.mood = 100; }
          }
          g.addItem('spirit_meal', 3);
          g.addItem('cyber_noodles', 3);
          g.addItem('spirit_wine', 2);
          addSectMemory(g, '宗门夜市流水席，吃撑喝美', 8, 2, 'night_market_feast');
          g.audio?.play('harvest');
          g.addLog('宗门赛博夜市灯火通明！全员吃撑喝美，凝聚力达到顶峰！', 'gold');
        },
      },
      {
        label: '对外开放夜市，广邀青云客商收摊位费！（+145 灵石币，青云商镇关系 +20，+2 续命冰美式）',
        run: (g) => {
          g.addItem('credits', 145);
          g.addItem('iced_americano_qi', 2);
          adjustSettlementRelation(g, 'qingyun', 20);
          g.audio?.play('coin');
          g.addLog('宗门灵厨夜市一夜爆火，净赚 145 灵币摊位费，商誉传遍青云！', 'gold');
        },
      },
      {
        label: '借夜市烟火气广发英雄帖招贤纳士（免费招募 1 名新门人，全员心情 +20）',
        run: (g) => {
          const w = g.worlds?.surface;
          const pos = findSafeSectDiscipleSpawn(w, 28, 36);
          if (!pos) {
            g.toast?.('宗门广场暂无可通行落脚点，奇人暂无法入门！', 'warn');
            return;
          }
          const d = createDisciple(pos.x, pos.y, 'worker');
          g.disciples.push(d);
          for (const m of g.disciples) {
            if (isPermanentSectDisciple(m) && m.hp > 0) m.mood = Math.min(100, (m.mood || 80) + 20);
          }
          g.audio?.play('gong');
          g.addLog(`奇人【${d.name}】(${d.bg}·${d.trait.name}) 慕夜市烧烤之名而来，当场拜入本宗！`, 'good');
        },
      },
    ],
  },
  // ───────────── 古今诸天 · 八大新奇遇 ─────────────
  {
    id: 'substation_reboot',
    badge: '旧世遗构',
    title: '废弃灵能变电站重启',
    desc: '山门东南的旧世变电站忽然嗡鸣作响，锈蚀的变压器上竟缠满天然灵脉。若强行合闸，可白得海量电能与芯片——但站内封存的失控巡检傀儡与游荡魔尸也可能一并苏醒。',
    choices: [
      {
        label: '冒险强行合闸！（+8 聚灵电池，+6 符篆芯片，+40 科研；六成几率惊醒 2 傀儡 + 3 魔尸伏击）',
        run: (g) => {
          g.addItem('battery', 8);
          g.addItem('chip', 6);
          g.addItem('science', 40);
          g.noiseLevel = Math.min(100, (g.noiseLevel || 0) + 35);
          if (Math.random() < 0.6) {
            spawnEventEnemies(g, ['cave_golem', 'cave_golem', 'zombie', 'runner_zombie', 'zombie'], 11);
            g.audio?.play('warn');
            g.toast('合闸成功！但失控巡检傀儡与魔尸被电弧惊醒，正扑向山门！', 'warn');
            g.addLog('变电站重启：仓库涌入大批电池与芯片，然而 2 具失控傀儡与 3 只魔尸随电流苏醒伏击！', 'warn');
          } else {
            g.addItem('copper', 10);
            g.audio?.play('magic');
            g.toast('完美合闸！站内傀儡早已锈死，还额外拆得 10 赤铜线！', 'good');
            g.addLog('变电站平稳重启：电池、芯片与赤铜线满载而归，有惊无险！', 'gold');
          }
        },
      },
      {
        label: '派工程门人逐柜拆解（稳妥：+4 电池，+3 芯片，+12 赤铜线；有电工/芯片出身门人则翻倍）',
        run: (g) => {
          const expert = (g.disciples || []).find(d => isPermanentSectDisciple(d) && d.hp > 0 && (d.bg === '国企电工班长' || d.bg === '前芯片工程师' || d.bg === '老牌钳工'));
          const mult = expert ? 2 : 1;
          g.addItem('battery', 4 * mult);
          g.addItem('chip', 3 * mult);
          g.addItem('copper', 12 * mult);
          if (expert) addDiscipleMemory(g, expert, '老本行大显身手', 8, 2, 'substation_expert');
          g.audio?.play('build');
          g.addLog(expert
            ? `【${expert.name}】(${expert.bg}) 熟门熟路拆解变电站，收获翻倍！`
            : '门人谨慎拆解变电站柜体，安稳收获电池、芯片与赤铜线。', 'good');
        },
      },
      {
        label: '将变电站坐标献给墨家天工城共建（墨家关系 +22，+130 灵币，+30 科研）',
        run: (g) => {
          adjustSettlementRelation(g, 'mojia', 22);
          g.addItem('credits', 130);
          g.addItem('science', 30);
          g.audio?.play('coin');
          g.addLog('墨家天工城接手变电站共建，回赠 130 灵币与机关图纸，两宗交谊日深！', 'gold');
        },
      },
    ],
  },
  {
    id: 'sword_immortal_trial',
    badge: '剑冢遗魂',
    title: '上古剑仙残魂考校',
    desc: '后山断崖剑冢中，一缕白衣残魂踏月而出，周身万剑悬空：“吾守此冢三千年，只为寻一个配得上吾剑意之人。小友，接剑，或听雷？”',
    choices: [
      {
        label: '拔剑应战！（炼气初期及以上：获【青冥剑雨诀】卷轴 +120 修为；未达则受伤得 +70 修为 +2 聚气丹）',
        run: (g) => {
          if ((g.player.realm || 0) >= 1) {
            g.addItem('scroll_sword_rain', 1);
            g.player.cult += 120;
            g.audio?.play('sword');
            g.toast('剑仙抚须大笑：“孺子可教！”【青冥剑雨诀】已收入背包，装备即可施放！', 'good');
            g.addLog('掌门与上古剑仙残魂过招百合不落下风，获传【青冥剑雨诀】卷轴，修为 +120！', 'gold');
          } else {
            g.player.hp = Math.max(10, g.player.hp - 35);
            g.player.cult += 70;
            g.addItem('pill_qi', 2);
            g.audio?.play('hit');
            g.addLog('修为尚浅被剑气震退，残魂赠两枚聚气丹：“待你破境，再来取剑。”修为 +70。', 'good');
          }
        },
      },
      {
        label: '盘坐受其雷法灌顶（掌门损 20 气血，获【九霄神雷诀】卷轴（筑基期可施放），+60 修为）',
        run: (g) => {
          g.player.hp = Math.max(12, g.player.hp - 20);
          g.player.cult += 60;
          g.addItem('scroll_lightning', 1);
          g.effects?.push({ type: 'lightning', x1: g.player.x, y1: g.player.y - 240, x2: g.player.x, y2: g.player.y, life: 0.55, color: '#a5f3fc' });
          g.audio?.play('magic');
          g.toast('九霄雷意贯体！【九霄神雷诀】已收入背包（筑基期即可施展）！', 'good');
          g.addLog('剑仙残魂以雷法灌顶，掌门获【九霄神雷诀】卷轴，经脉中雷光隐隐！', 'gold');
        },
      },
      {
        label: '为剑仙立碑焚香，送其魂归天地（道心回满，全宗「剑仙英灵护佑」+6 心情 3 日，玄天剑城关系 +15）',
        run: (g) => {
          g.player.sanity = 100;
          g.player.cult += 40;
          adjustSettlementRelation(g, 'xuantian', 15);
          addSectMemory(g, '剑仙英灵护佑山门', 6, 3, 'sword_immortal_blessing');
          g.audio?.play('gong');
          g.addLog('掌门为上古剑仙立碑，残魂含笑化作漫天剑光护佑山门，全宗心安！', 'good');
        },
      },
    ],
  },
  {
    id: 'armory_cipher',
    badge: '旧世军备',
    title: '旧世军火库密码破解',
    desc: '拾荒门人在废墟地下停车场发现一扇印着“第七战备仓”的合金密码门，门后隐约可见成排的制式甲胄、攻城火药与弹药箱——正好武装宗门产线军团！',
    choices: [
      {
        label: '暴力切割闸门！（+3 制式玄铁军备，+1 破城火炮套件，+60 灵能弹药；噪音大作引来 3 只疾行尸）',
        run: (g) => {
          g.addItem('war_gear', 3);
          g.addItem('siege_kit', 1);
          g.addItem('ammo', 60);
          g.noiseLevel = Math.min(100, (g.noiseLevel || 0) + 45);
          spawnEventEnemies(g, ['runner_zombie', 'runner_zombie', 'runner_zombie'], 10);
          g.audio?.play('warn');
          g.addLog('切割火花四溅，军火库洞开！但轰鸣声引来 3 只血月疾行尸！', 'warn');
        },
      },
      {
        label: '交给书院破译电子锁（消耗 40 科研：+2 军备，+2 破城套件，+40 弹药，悄无声息）',
        run: (g) => {
          if ((g.inv.science || 0) >= 40) {
            g.inv.science -= 40;
            g.addItem('war_gear', 2);
            g.addItem('siege_kit', 2);
            g.addItem('ammo', 40);
            g.audio?.play('magic');
            g.addLog('书院算出旧世密码，军火库静默开启：破城套件可直接组装冲车与单兵破城炮！', 'gold');
          } else {
            g.addItem('war_gear', 1);
            g.addItem('ammo', 20);
            g.toast('科研点不足 40，只撬开了外层储物柜。', 'warn');
            g.addLog('科研不足，仅从外柜取得 1 套军备与 20 发弹药。', 'good');
          }
        },
      },
      {
        label: '将坐标卖给青云商镇（+220 灵石币，青云商镇关系 +12）',
        run: (g) => {
          g.addItem('credits', 220);
          adjustSettlementRelation(g, 'qingyun', 12);
          g.audio?.play('coin');
          g.addLog('军火库坐标高价转手青云商镇，入账 220 灵石币。', 'good');
        },
      },
    ],
  },
  {
    id: 'star_merchant_market',
    badge: '诸天星商',
    title: '诸天星商跨界黑市',
    desc: '午夜子时，山门上空裂开一道紫色虚空门，一艘挂满青铜风铃的星舟缓缓降下。蒙面星商低语：“只此一夜，诸天奇珍，半价不到……”',
    choices: [
      {
        label: '以 220 灵币购【天外陨星大阵】卷轴（市价近 600！金丹期可施放）',
        run: (g) => {
          if ((g.inv.credits || 0) < 220) {
            g.addItem('science', 20);
            g.toast('灵石币不足 220，星商叹息着留下一页星图（+20 科研）。', 'warn');
            return;
          }
          g.inv.credits -= 220;
          g.addItem('scroll_meteor', 1);
          g.audio?.play('coin');
          g.addLog('自诸天星商处购得【天外陨星大阵】卷轴，金丹期后可召陨星焚城！', 'gold');
        },
      },
      {
        label: '以 190 灵币购 2 枚【天工机甲核】（机甲、核聚变炉、星门的核心）',
        run: (g) => {
          if ((g.inv.credits || 0) < 190) {
            g.addItem('chip', 1);
            g.toast('灵石币不足 190，星商丢下一片废旧芯片（+1 芯片）。', 'warn');
            return;
          }
          g.inv.credits -= 190;
          g.addItem('mech_core', 2);
          g.audio?.play('coin');
          g.addLog('半价购得 2 枚天工机甲核，赛博机甲卫与核聚变炉指日可待！', 'gold');
        },
      },
      {
        label: '以 150 灵币购 2 枚【筑基灵丹】（每枚 +180 修为）',
        run: (g) => {
          if ((g.inv.credits || 0) < 150) {
            g.addItem('pill_qi', 1);
            g.toast('灵石币不足 150，星商赠一枚聚气丹结个善缘。', 'warn');
            return;
          }
          g.inv.credits -= 150;
          g.addItem('pill_foundation', 2);
          g.audio?.play('coin');
          g.addLog('黑市购得 2 枚筑基灵丹，破境冲关底气十足！', 'gold');
        },
      },
      {
        label: '以 14 纯化灵石易货，开一只诸天盲盒（随机：陨星卷轴 / 机甲核 / 筑基灵丹）',
        run: (g) => {
          if ((g.inv.spirit_stone || 0) < 14) {
            g.toast('纯化灵石不足 14，星舟已悄然离去……', 'warn');
            return;
          }
          g.inv.spirit_stone -= 14;
          const pool = [['scroll_meteor', 1, '天外陨星大阵卷轴'], ['mech_core', 1, '天工机甲核'], ['pill_foundation', 2, '筑基灵丹 ×2']];
          const [id, n, name] = pool[Math.floor(Math.random() * pool.length)];
          g.addItem(id, n);
          g.audio?.play('magic');
          g.toast(`诸天盲盒开出【${name}】！`, 'good');
          g.addLog(`以灵石易货开启诸天盲盒，获得【${name}】！`, 'gold');
        },
      },
    ],
  },
  {
    id: 'refugee_medics',
    badge: '流民仁心',
    title: '流民医护队求庇护',
    desc: '一支背着红十字药箱、被尸潮追了三天三夜的流民医护队踉跄来到山门。为首的护士长擦去脸上血污：“我们会缝合、会配药，只求一处安身之所。”',
    choices: [
      {
        label: '收留护士长入门（+1 Lv.3 急救科护士门人，+3 战术绷带，全宗「仁心远播」+5 心情 3 日）',
        run: (g) => {
          const w = g.worlds?.surface;
          const pos = findSafeSectDiscipleSpawn(w, 24, 40);
          if (!pos) {
            g.toast?.('山门通路被山石阻隔，医护队暂无法进谷，已赠予紧急绷带！', 'warn');
            g.addItem('bandage', 3);
            return;
          }
          // P1-17：接入【归灯誓】难民欢迎传统加成 refugeeWelcomeBonus
          const refBonus = Math.max(0, Math.floor(Number(getTraditionModsSafe(g)?.refugeeWelcomeBonus) || 0));
          const d = createDisciple(pos.x, pos.y, 'worker');
          d.bg = '急救科护士';
          d.level = 3 + refBonus;
          d.maxHp += 20 + refBonus * 15;
          d.hp = d.maxHp;
          d.mood = 100;
          g.disciples.push(d);
          g.addItem('bandage', 3 + refBonus * 2);
          if (refBonus > 0) {
            g.addItem?.('credits', 45 * refBonus);
            if (!g.stats) g.stats = {};
            g.stats.sectReputation = (g.stats.sectReputation || 0) + 6 * refBonus;
          }
          addSectMemory(g, '宗门收留流民，仁心远播', 5 + refBonus * 3, 3, 'refugee_kindness');
          try {
            TraditionsMod.recordSpatialMemory?.(g, {
              kind: 'refugee_shelter',
              encounterId: `refugee_medics_d${Math.max(1, Math.floor(Number(g.day) || 1))}`,
              subjectId: d.lifeId || String(d.id),
              location: { tx: Math.floor(pos.x / TILE_SIZE), ty: Math.floor(pos.y / TILE_SIZE) },
              intensity: 60,
              label: `山门收留流民医护队【${d.name}】`,
            });
          } catch (_) {}
          g.audio?.play('gong');
          g.addLog(`护士长【${d.name}】(急救科护士·${d.trait.name}) 拜入宗门，从此伤员有人照料！${refBonus > 0 ? `（归灯誓迎民加成 Lv.${d.level}、+${45 * refBonus} 灵币）` : ''}`, 'gold');
        },
      },
      {
        label: '以粮换药（消耗至多 4 灵稻/罐头：+4 清毒抗生素，+3 战术绷带）',
        run: (g) => {
          let paid = 0;
          for (const fid of ['rice', 'ration']) {
            const take = Math.min(4 - paid, g.inv[fid] || 0);
            if (take > 0) { g.inv[fid] -= take; paid += take; }
            if (paid >= 4) break;
          }
          g.addItem('antibiotic', paid >= 4 ? 4 : 2);
          g.addItem('bandage', 3);
          g.audio?.play('harvest');
          g.addLog(`以 ${paid} 份口粮换得医护队珍藏的抗生素与绷带。`, 'good');
        },
      },
      {
        label: '请医护队为全宗义诊（掌门与门人气血全满并解除尸毒，全宗「伤病尽去」+4 心情 2 日）',
        run: (g) => {
          g.player.hp = g.player.maxHp;
          g.player.infected = 0;
          g.player.bleeding = 0;
          for (const d of g.disciples) {
            if (d.hp > 0) { d.hp = d.maxHp; d.infected = 0; }
          }
          addSectMemory(g, '医护队义诊，伤病尽去', 4, 2, 'refugee_clinic');
          g.audio?.play('magic');
          g.addLog('医护队连夜义诊，全宗伤员痊愈，临别时还留下一句“保重”。', 'good');
        },
      },
    ],
  },
  {
    id: 'leyline_spring',
    badge: '地脉祥瑞',
    title: '地脉灵泉喷涌',
    desc: '一声闷响，宗门地底灵脉冲破岩层，一道青碧灵泉直冲三丈高！泉水所过之处草木疯长、灵气浓得几乎凝成雾霭——千载难逢的大机缘！',
    choices: [
      {
        label: '开渠引泉灌田！（全部灵田浇透并聚灵滋养，生长 +50%，+4 九叶灵芝）',
        run: (g) => {
          let n = 0;
          forEachSurfaceTile(g, (t) => {
            if (t.crop) {
              t.watered = true;
              t.spiritInfused = true;
              t.crop.growth = Math.min(t.crop.maxGrowth, t.crop.growth + t.crop.maxGrowth * 0.5);
              if (t.crop.growth >= t.crop.maxGrowth) t.crop.stage = 'ripe';
              n++;
            }
          });
          g.addItem('lingzhi', 4);
          g.audio?.play('harvest');
          g.toast(`灵泉灌田！${n} 块灵田获得永久聚灵滋养！`, 'good');
          g.addLog(`地脉灵泉引入灵田：${n} 块灵田浇透并聚灵滋养，长势暴涨 50%！`, 'gold');
        },
      },
      {
        label: '掌门泉眼闭关！（+160 修为，灵气/道心回满，+1 道果点）',
        run: (g) => {
          g.player.cult += 160;
          g.player.qi = g.player.maxQi;
          g.player.sanity = 100;
          g.player.daoPoints = (g.player.daoPoints || 0) + 1;
          g.audio?.play('gong');
          g.toast('泉眼悟道！修为 +160，并凝出 1 枚道果！', 'good');
          g.addLog('掌门坐镇泉眼吞吐灵气七日，修为暴涨 160，凝结 1 枚道果点！', 'gold');
        },
      },
      {
        label: '让门人轮流泡泉淬体（全体门人 +30 经验、心情回满，「灵泉沐浴」+8 心情 2 日）',
        run: (g) => {
          for (const d of g.disciples) {
            if (isPermanentSectDisciple(d) && d.hp > 0) {
              if (typeof Kinship.grantDiscipleXp === 'function') {
                Kinship.grantDiscipleXp(d, 30, g);
              } else {
                d.xp = (d.xp || 0) + 30;
              }
              d.mood = 100;
              d.hp = d.maxHp;
            }
          }
          addSectMemory(g, '灵泉沐浴，经脉通透', 8, 2, 'leyline_bath');
          g.audio?.play('magic');
          g.addLog('全宗门人轮番浸泡灵泉，个个神清气爽、经脉通透！', 'good');
        },
      },
    ],
  },
  {
    id: 'red_flame_escort',
    badge: '护镖江湖',
    title: '赤炎商队求护镖',
    desc: '一支插着赤炎旗的蒸汽驼队急停山门：“前方山道有魔宗劫修设伏，求贵宗出手护镖！事成之后，镖银加倍奉上！”远处尘烟中已隐约可见刀光。',
    choices: [
      {
        label: '接镖！亲率门人迎敌（刷出劫道魔修，限 1 日内全歼可得 300+ 灵币镖银与谢礼）',
        run: (g) => {
          const count = Math.min(7, 4 + Math.floor((g.era || 0) * 0.6));
          const tag = `escort_${g.day}_${Math.floor(Math.random() * 1e6)}`;
          const kinds = Array.from({ length: count }, () => 'raider');
          spawnEventEnemies(g, kinds, 12, tag);
          const reward = 300 + (g.era || 0) * 60;
          g._escortContract = { tag, reward, until: gameAbsTime(g) + 1 };
          g.addItem('credits', 60);
          g.audio?.play('warn');
          g.toast(`接下赤炎镖！${count} 名劫道魔修来袭，1 日内全歼可得 ${reward} 灵币！`, 'warn');
          g.addLog(`宗门接下赤炎商队镖单（定金 60 灵币）：${count} 名魔宗劫修正扑向山门，全歼即结算 ${reward} 灵币镖银！`, 'warn');
        },
      },
      {
        label: '出借连弩与弹药助其突围（消耗至多 30 弹药：+160 灵币，青云商镇关系 +10）',
        run: (g) => {
          const paid = Math.min(30, g.inv.ammo || 0);
          g.inv.ammo = (g.inv.ammo || 0) - paid;
          const credits = paid >= 30 ? 160 : 70 + paid * 3;
          g.addItem('credits', credits);
          adjustSettlementRelation(g, 'qingyun', 10);
          g.audio?.play('coin');
          g.addLog(`借出 ${paid} 发灵能弹药助赤炎商队突围，获酬金 ${credits} 灵币。`, 'good');
        },
      },
      {
        label: '指点一条避开劫道的山间小路（+45 灵币，零风险）',
        run: (g) => {
          g.addItem('credits', 45);
          g.addLog('为赤炎商队指明山间密道，商队平安绕行，留下 45 灵币致谢。', 'good');
        },
      },
    ],
  },
  {
    id: 'cosmic_whisper',
    badge: '星海低语',
    title: '星域古神低语',
    desc: '夜观星象时，北斗第七星忽明忽暗，一段古老而浩瀚的低语直接在掌门识海中回荡——那是来自诸天之外的古神，似在指引星海航路，又似在窥伺凡间道心。',
    choices: [
      {
        label: '敞开识海聆听天机（+120 科研（升维越高越多），+2 聚灵电池，已破界则 +1 机甲核；道心 -30，全宗「古神低语」-5 心情 2 日）',
        run: (g) => {
          const scale = g.cosmos?.maxScale || 0;
          const sci = 120 + scale * 60;
          g.addItem('science', sci);
          g.addItem('battery', 2);
          if (scale >= 1) g.addItem('mech_core', 1);
          g.player.sanity = Math.max(10, (g.player.sanity ?? 100) - 30);
          addSectMemory(g, '古神低语萦绕梦境', -5, 2, 'cosmic_whisper_dread');
          g.cosmicForesight = { until: gameAbsTime(g) + 3, scale };
          g.audio?.play('magic');
          g.toast(`天机入梦！+${sci} 科研，诸天星舰整备完毕！`, 'good');
          g.addLog(`掌门聆听星域古神低语，参透星海航路：+${sci} 悟道科研，星舰战备物资入库，但宗门弟子夜夜惊梦……`, 'gold');
        },
      },
      {
        label: '以周天星盘推演诸天战局（+70 科研，+2 符篆芯片，并推算出宗门当前诸天战力）',
        run: (g) => {
          g.addItem('science', 70);
          g.addItem('chip', 2);
          let powerTxt = '';
          try {
            const cp = calculateCosmicPower(g);
            if (cp && typeof cp.total === 'number') powerTxt = `当前诸天战力 ${cp.total}`;
          } catch (_) {}
          g.audio?.play('gong');
          g.addLog(`周天星盘推演完毕：+70 科研、+2 芯片。${powerTxt ? powerTxt + '，' : ''}宜先稳固本界，再图破界升维。`, 'gold');
          if (powerTxt) g.toast(`星盘显示：${powerTxt}`, 'good');
        },
      },
      {
        label: '以太极心诀封印低语（道心回满，+60 修为，全宗「道心坚定」+4 心情 2 日）',
        run: (g) => {
          g.player.sanity = 100;
          g.player.cult += 60;
          addSectMemory(g, '道心坚定，不惧天外邪音', 4, 2, 'cosmic_whisper_sealed');
          g.audio?.play('gong');
          g.addLog('掌门以太极心诀封闭识海，天外低语渐渐消散，全宗道心愈发坚定。', 'good');
        },
      },
    ],
  },
  // ───────────── 诸天多元宇宙危机（破界升维后方会降临）─────────────
  {
    id: 'void_rift_invasion',
    badge: '诸天危机',
    title: '虚空裂隙入侵',
    condition: (g) => (g.cosmos?.maxScale || 0) >= 1,
    desc: '宗门上空的星幕被撕开一道紫黑色裂隙，无数虚空影魔顺着破碎的空间倾泻而下。星图警报齐鸣：裂隙另一端，连着某个已被吞噬殆尽的位面……',
    choices: [
      {
        label: '掌门亲率战团封印裂隙！（刷出一大波虚空影魔；立即获虚空战利品与科研，全宗同仇敌忾）',
        run: (g) => {
          const scale = Math.max(1, g.cosmos?.maxScale || 1);
          const n = Math.min(10, 4 + scale * 2);
          const kinds = Array.from({ length: n }, (_, i) => (i % 4 === 3 ? 'runner_zombie' : 'shadow_fiend'));
          if (scale >= 2 && ENEMY_TYPES.boss_cosmic_deity) kinds.push('boss_cosmic_deity');
          spawnEventEnemies(g, kinds, 10);
          const loot = firstExistingItem(['void_crystal'], 'spirit_stone');
          g.addItem(loot, loot === 'spirit_stone' ? 14 * scale : 2 + scale);
          g.addItem('science', 80 * scale);
          addSectMemory(g, '同仇敌忾，誓封虚空裂隙', 4, 2, 'void_rift_rally');
          g.audio?.play('boss');
          g.toast(`虚空裂隙洞开！${kinds.length} 只虚空魔物降临，全宗迎战！`, 'warn');
          g.addLog(`诸天危机：虚空裂隙撕裂宗门上空，${kinds.length} 只虚空魔物蜂拥而至！掌门率众迎战，先行缴获裂隙边缘的虚空结晶与 ${80 * scale} 科研。`, 'warn');
        },
      },
      {
        label: '以天工科技反向稳定裂隙（消耗 4 聚灵电池 + 1 天工机甲核：化危为机，获海量科研与虚空能源）',
        run: (g) => {
          const scale = Math.max(1, g.cosmos?.maxScale || 1);
          if ((g.inv.battery || 0) >= 4 && (g.inv.mech_core || 0) >= 1) {
            g.inv.battery -= 4;
            g.inv.mech_core -= 1;
            g.addItem('science', 220 + 90 * scale);
            g.addItem('battery', 10);
            const loot = firstExistingItem(['void_crystal'], 'spirit_stone');
            g.addItem(loot, loot === 'spirit_stone' ? 20 : 3);
            addSectMemory(g, '天工逆转虚空，宗门威名远播', 6, 2, 'void_rift_tech');
            g.audio?.play('orbital');
            g.toast('裂隙被天工力场稳定为虚空能源井！科研暴涨！', 'good');
            g.addLog(`天工堂以机甲核构筑反向力场，将虚空裂隙驯化为能源井：+${220 + 90 * scale} 科研、+10 聚灵电池！`, 'gold');
          } else {
            spawnEventEnemies(g, ['shadow_fiend', 'shadow_fiend', 'shadow_fiend'], 9);
            g.addItem('science', 40);
            g.toast('物资不足，力场仅勉强压制裂隙，仍有 3 只影魔漏网！', 'warn');
            g.addLog('电池或机甲核不足，力场半途崩溃：裂隙虽已收窄，仍有 3 只虚空影魔钻入山门！', 'warn');
          }
        },
      },
      {
        label: '献祭 20 纯化灵石平息虚空（安全但心有余悸：全宗「虚空阴影」-4 心情 2 日）',
        run: (g) => {
          const paid = Math.min(20, g.inv.spirit_stone || 0);
          g.inv.spirit_stone = (g.inv.spirit_stone || 0) - paid;
          if (paid < 20) spawnEventEnemies(g, ['shadow_fiend', 'shadow_fiend'], 9);
          addSectMemory(g, '虚空阴影笼罩山门', -4, 2, 'void_rift_dread');
          g.audio?.play('magic');
          g.addLog(paid >= 20
            ? '二十枚灵石投入裂隙，虚空渐渐合拢……可那道紫黑色的疤痕，仍印在每个弟子的梦里。'
            : `灵石不足（仅献 ${paid} 枚），裂隙合拢前仍有 2 只影魔逃逸！`, paid >= 20 ? 'good' : 'warn');
        },
      },
    ],
  },
  {
    id: 'star_alliance_summit',
    badge: '诸天外交',
    title: '诸天星盟峰会',
    condition: (g) => (g.cosmos?.maxScale || 0) >= 1,
    desc: '一枚刻满星纹的青铜请柬穿越维度落在宗门大殿：诸天各星域势力将召开「星盟峰会」，共商虚空之患与跨维商路。作为新晋破界者，贵宗的一举一动都将被诸天瞩目。',
    choices: [
      {
        label: '慷慨主办峰会！（消耗 200×尺度 灵币：当前星域所有非我方势力关系 +20，全宗「主办星盟峰会」+6）',
        run: (g) => {
          const scale = Math.max(1, g.cosmos?.maxScale || 1);
          const cost = 200 * scale;
          if ((g.inv.credits || 0) < cost) {
            g.toast(`灵石币不足 ${cost}，只得作为普通与会者出席。`, 'warn');
            g.addItem('science', 50);
            g.addLog('宗门囊中羞涩，以普通与会者身份出席星盟峰会，旁听收获 +50 科研。', 'good');
            return;
          }
          g.inv.credits -= cost;
          let n = 0;
          try {
            for (const node of getCosmicNodes(g, scale) || []) {
              if (node && node.faction !== 'player') {
                node.relation = Math.min(100, (node.relation || 0) + 20);
                n++;
              }
            }
          } catch (_) {}
          addSectMemory(g, '宗门主办诸天星盟峰会', 6, 3, 'summit_host');
          g.audio?.play('gong');
          g.toast(`星盟峰会圆满落幕！${n} 个星域势力对本宗好感 +20！`, 'good');
          g.addLog(`本宗于大殿主办诸天星盟峰会，宾客如云：${n} 个星域势力关系 +20，诸天皆知太初之名！`, 'gold');
        },
      },
      {
        label: '签订跨维贸易条约（未来 5 日每日 +120×尺度 灵币与科研分红）',
        run: (g) => {
          const scale = Math.max(1, g.cosmos?.maxScale || 1);
          g._cosmicTradeTreaty = { daily: 120 * scale, daysLeft: 5 };
          adjustSettlementRelation(g, 'qingyun', 10);
          g.audio?.play('coin');
          g.toast(`跨维贸易条约生效！未来 5 日每日 +${120 * scale} 灵币分红！`, 'good');
          g.addLog(`宗门与诸天商盟签订跨维贸易条约：未来 5 日每日分红 ${120 * scale} 灵币，青云商镇亦随之受益。`, 'gold');
        },
      },
      {
        label: '于峰会上宣示宗门武力！（诸天战力 ≥ 300×尺度：当场令一方星域势力和平归附；不足则群雄侧目，关系 -10）',
        run: (g) => {
          const scale = Math.max(1, g.cosmos?.maxScale || 1);
          let power = 0;
          try { power = calculateCosmicPower(g)?.total || 0; } catch (_) {}
          const need = 300 * scale;
          let nodes = [];
          try { nodes = (getCosmicNodes(g, scale) || []).filter(n => n && n.faction !== 'player'); } catch (_) {}
          if (power >= need && nodes.length > 0) {
            nodes.sort((a, b) => (a.garrison || 0) - (b.garrison || 0));
            const target = nodes[0];
            target.relation = Math.max(target.relation || 0, 85);
            let ok = false;
            try { ok = peacefulAnnexCosmic(g, target, scale); } catch (_) {}
            if (!ok) { commitCapture(g, target, 'diplomacy', { scaleIndex: scale, grantRewards: false }); }
            addSectMemory(g, '宗门武威震慑诸天', 6, 3, 'summit_might');
            g.addLog(`掌门于星盟峰会展露诸天战力 ${power}（需 ${need}），【${target.name}】当场俯首归附！`, 'gold');
          } else {
            for (const n of nodes) n.relation = Math.max(-100, (n.relation || 0) - 10);
            g.player.cult += 60;
            g.toast(`诸天战力 ${power} 未达 ${need}，群雄侧目，星域关系 -10……`, 'warn');
            g.addLog(`峰会上宣示武力未能服众（诸天战力 ${power} / ${need}），各星域对本宗心生戒备；掌门亦从中淬炼道心，修为 +60。`, 'warn');
          }
        },
      },
    ],
  },
];

const MAX_PENDING_LETTERS = 3;
const AUTO_LETTER_SOFT_CAP = 2;
const MIN_AUTO_STORY_DAY = 3;
const VALID_LETTER_KINDS = new Set(['story', 'trade', 'battle', 'cosmic', 'milestone', 'letter']);
const FORBIDDEN_JSON_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
let _pendingLetterSeq = 1;

const STORY_EVENTS_BY_ID = new Map();
for (const ev of STORY_EVENTS) {
  if (ev && typeof ev.id === 'string' && ev.id) {
    STORY_EVENTS_BY_ID.set(ev.id, ev);
  }
}

function _stripLeadingEmoji(text) {
  if (typeof text !== 'string') return '';
  return text
    .replace(/^[\s\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\u200D]+/gu, '')
    .trim();
}

function _isPlainObj(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function _sanitizeJsonValue(val, depth = 0) {
  if (depth > 4 || val === null || val === undefined) return null;
  const t = typeof val;
  if (t === 'boolean') return val;
  if (t === 'number') return Number.isFinite(val) ? val : null;
  if (t === 'string') return val.slice(0, 320);
  if (Array.isArray(val)) {
    return val.slice(0, 12).map((item) => _sanitizeJsonValue(item, depth + 1));
  }
  if (_isPlainObj(val)) {
    const out = {};
    let keys = 0;
    for (const k of Object.keys(val)) {
      if (FORBIDDEN_JSON_KEYS.has(k) || keys >= 16) continue;
      const cleaned = _sanitizeJsonValue(val[k], depth + 1);
      if (cleaned !== undefined) {
        out[k] = cleaned;
        keys++;
      }
    }
    return out;
  }
  return null;
}

function _inferLetterKind(ev, explicitKind = null) {
  if (typeof explicitKind === 'string' && VALID_LETTER_KINDS.has(explicitKind.trim())) {
    return explicitKind.trim();
  }
  const id = String(ev?.id || '').toLowerCase();
  const badge = String(ev?.badge || '');
  if (id.includes('blood_moon') || id.includes('raid') || id.includes('ambush') || badge.includes('战报') || badge.includes('警报')) {
    return 'battle';
  }
  if (id.includes('merchant') || id.includes('caravan') || id.includes('market') || id.includes('trade') || badge.includes('商')) {
    return 'trade';
  }
  if (id.includes('cosmic') || id.includes('star') || id.includes('void') || badge.includes('诸天') || badge.includes('星')) {
    return 'cosmic';
  }
  if (id.includes('milestone') || id.includes('tutorial') || badge.includes('里程碑') || badge.includes('启蒙')) {
    return 'milestone';
  }
  return 'story';
}

/** 规范构建可跨存读档重建回调的【血月守城凯旋战报】事件（#32） */
export function buildBloodMoonReportEvent(rawPayload = {}) {
  const src = _isPlainObj(rawPayload) ? rawPayload : {};
  const day = Math.max(1, Math.min(1e6, Math.floor(Number(src.day) || 1)));
  const kills = Math.max(0, Math.min(1e6, Math.floor(Number(src.kills) || 0)));
  const healPctRaw = Number(src.healPct);
  const healPct = Number.isFinite(healPctRaw) ? Math.max(0.05, Math.min(1, healPctRaw)) : 0.25;
  const healLabelPct = Math.round(healPct * 100);
  const rewardSummary = (typeof src.rewardSummary === 'string' && src.rewardSummary.trim())
    ? src.rewardSummary.trim().slice(0, 260)
    : '秘境阵芯、纯化灵石、悟道科研与灵石币已入库';
  const payload = { day, kills, rewardSummary, healPct };
  return {
    id: (typeof src.id === 'string' && src.id.trim()) ? src.id.trim().slice(0, 64) : `blood_moon_report_${day}`,
    templateId: 'blood_moon_report',
    payload,
    badge: '血月凯旋战报',
    title: '血月三波守城大捷',
    desc: `全宗众志成城，成功击退来自四方的全部 3 波血月魔尸潮，累计斩妖 ${kills} 只！\n\n战利品已入库：${rewardSummary}。全宗门人心境大振（+10 心情 2 日）！`,
    choices: [
      {
        label: `收兵庆功，归宗休整（全员气血 +${healLabelPct}%）`,
        run: (g) => {
          let healed = 0;
          for (const d of g?.disciples || []) {
            if (d && !d.dead && Number(d.hp) > 0 && Number(d.maxHp) > 0) {
              const before = d.hp;
              d.hp = Math.min(d.maxHp, d.hp + Math.round(d.maxHp * healPct));
              if (d.hp > before) healed++;
            }
          }
          g?.toast?.(`全宗收兵休整，门人气血恢复 +${healLabelPct}%！`, 'good');
          g?.addLog?.(`血月战后庆功休整完成（${healed} 名门人恢复 +${healLabelPct}% 气血）。`, 'good');
        },
      },
    ],
  };
}

function _buildOracleDynamicEvent(rawPayload = {}, rec = null) {
  const src = _isPlainObj(rawPayload) ? rawPayload : {};
  const title = _stripLeadingEmoji(src.title || rec?.title || '灵脉异变') || '灵脉异变';
  const badge = _stripLeadingEmoji(src.badge || rec?.badge || '天道奇遇') || '天道奇遇';
  const desc = (typeof src.desc === 'string' && src.desc.trim())
    ? src.desc.trim().slice(0, 320)
    : '一道赛博灵光划破苍穹，天道法则为之一震。';
  const choiceALabel = (typeof src.choiceALabel === 'string' && src.choiceALabel.trim())
    ? src.choiceALabel.trim().slice(0, 96)
    : '果断探索（+75 灵币，+55 修为，+5 纯化灵石）';
  const choiceBLabel = (typeof src.choiceBLabel === 'string' && src.choiceBLabel.trim())
    ? src.choiceBLabel.trim().slice(0, 96)
    : '稳健研析（+60 科研，+2 符篆芯片）';
  const payload = { id: src.id || rec?.id || null, badge, title, desc, choiceALabel, choiceBLabel };
  return {
    id: (typeof payload.id === 'string' && payload.id) ? payload.id : `oracle_event_${rec?.day || 1}`,
    templateId: 'oracle_dynamic_event',
    payload,
    badge,
    title,
    desc,
    choices: [
      {
        label: choiceALabel,
        run: (g) => {
          g?.addItem?.('credits', 75);
          if (g?.player) g.player.cult = (Number(g.player.cult) || 0) + 55;
          g?.addItem?.('spirit_stone', 5);
          g?.audio?.play?.('coin');
          g?.addLog?.(`【${title}】完成果断抉择，宗门气运大涨！`, 'gold');
        },
      },
      {
        label: choiceBLabel,
        run: (g) => {
          g?.addItem?.('science', 60);
          g?.addItem?.('chip', 2);
          g?.audio?.play?.('coin');
          g?.addLog?.(`【${title}】完成稳健研析，悟道科研 +60、符篆芯片 +2！`, 'good');
        },
      },
    ],
  };
}

function _buildMilestoneNoticeEvent(rawPayload = {}, rec = null) {
  const src = _isPlainObj(rawPayload) ? rawPayload : {};
  const title = _stripLeadingEmoji(src.title || rec?.title || '宗门纪事') || '宗门纪事';
  const badge = _stripLeadingEmoji(src.badge || rec?.badge || '宗门里程碑') || '宗门里程碑';
  const desc = (typeof src.desc === 'string' && src.desc.trim())
    ? src.desc.trim().slice(0, 320)
    : '宗门近期已有新的演进与突破，战歇之后可细细检视。';
  const ackLabel = (typeof src.ackLabel === 'string' && src.ackLabel.trim())
    ? src.ackLabel.trim().slice(0, 72)
    : '已知晓，录入宗门纪册';
  const payload = { id: src.id || rec?.id || null, badge, title, desc, ackLabel };
  return {
    id: (typeof payload.id === 'string' && payload.id) ? payload.id : `milestone_${rec?.day || 1}`,
    templateId: 'milestone_notice',
    payload,
    badge,
    title,
    desc,
    choices: [
      {
        label: ackLabel,
        run: (g) => {
          g?.addLog?.(`已阅【${title}】。`, 'good');
        },
      },
    ],
  };
}

const LETTER_EVENT_REGISTRY = new Map([
  ['blood_moon_report', buildBloodMoonReportEvent],
  ['oracle_dynamic_event', _buildOracleDynamicEvent],
  ['milestone_notice', _buildMilestoneNoticeEvent],
]);

/** 注册可序列化信函事件工厂（供读档后通过 templateId + payload 重建抉择回调） */
export function registerLetterEventFactory(templateId, builderFn) {
  if (typeof templateId !== 'string' || !templateId.trim() || typeof builderFn !== 'function') return false;
  LETTER_EVENT_REGISTRY.set(templateId.trim().slice(0, 64), builderFn);
  return true;
}

/** 根据持久化信函记录（templateId / id + payload）从注册表重建含可执行 choices[].run 回调的完整事件对象（#32） */
export function reconstructPendingLetterEvent(record) {
  if (!record || typeof record !== 'object') return null;
  const tpl = (typeof record.templateId === 'string' && record.templateId.trim()) ? record.templateId.trim() : null;
  const id = (typeof record.id === 'string' && record.id.trim()) ? record.id.trim() : null;
  const payload = _isPlainObj(record.payload) ? record.payload : {};

  if (tpl && LETTER_EVENT_REGISTRY.has(tpl)) {
    try { return LETTER_EVENT_REGISTRY.get(tpl)(payload, record); } catch (_) { return null; }
  }
  if (tpl && STORY_EVENTS_BY_ID.has(tpl)) {
    return STORY_EVENTS_BY_ID.get(tpl);
  }
  if (id && STORY_EVENTS_BY_ID.has(id)) {
    return STORY_EVENTS_BY_ID.get(id);
  }
  if (id && id.startsWith('blood_moon_report')) {
    return buildBloodMoonReportEvent({ id, day: record.day, ...payload });
  }
  if (id && LETTER_EVENT_REGISTRY.has(id)) {
    try { return LETTER_EVENT_REGISTRY.get(id)(payload, record); } catch (_) { return null; }
  }
  if (typeof payload.choiceALabel === 'string' && payload.choiceALabel.trim()) {
    return _buildOracleDynamicEvent(payload, record);
  }
  if (typeof payload.desc === 'string' && payload.desc.trim()) {
    return _buildMilestoneNoticeEvent(payload, record);
  }
  return null;
}

function _resolveLetterTemplateAndPayload(ev, options = {}) {
  const explicitTpl = (typeof options.templateId === 'string' && options.templateId.trim())
    ? options.templateId.trim().slice(0, 64)
    : ((typeof ev?.templateId === 'string' && ev.templateId.trim()) ? ev.templateId.trim().slice(0, 64) : null);
  const explicitPayload = options.payload !== undefined ? options.payload : ev?.payload;
  if (explicitTpl) {
    return {
      templateId: explicitTpl,
      payload: _sanitizeJsonValue(explicitPayload),
    };
  }
  if (ev?.id && STORY_EVENTS_BY_ID.has(ev.id)) {
    return { templateId: ev.id, payload: null };
  }
  if (typeof ev?.id === 'string' && ev.id.startsWith('blood_moon_report')) {
    return {
      templateId: 'blood_moon_report',
      payload: _sanitizeJsonValue({
        id: ev.id,
        day: Number(String(ev.id).replace(/^blood_moon_report_/, '')) || 1,
        kills: 0,
        healPct: 0.25,
      }),
    };
  }
  if (Array.isArray(ev?.choices) && ev.choices.length >= 2) {
    return {
      templateId: 'oracle_dynamic_event',
      payload: _sanitizeJsonValue({
        id: ev.id || null,
        badge: ev.badge || '天道奇遇',
        title: ev.title || '灵脉异变',
        desc: ev.desc || '',
        choiceALabel: ev.choices[0]?.label || '',
        choiceBLabel: ev.choices[1]?.label || '',
      }),
    };
  }
  return {
    templateId: 'milestone_notice',
    payload: _sanitizeJsonValue({
      id: ev?.id || null,
      badge: ev?.badge || '宗门密信',
      title: ev?.title || '宗门来信',
      desc: ev?.desc || '',
      ackLabel: ev?.choices?.[0]?.label || '',
    }),
  };
}

/** 检测玩家附近是否正处于激烈战斗态（v3.2.3 战斗免打扰核心判定） */
export function isPlayerInIntenseCombat(game, opts = {}) {
  if (!game || typeof game !== 'object') return false;
  if (game.player?.downed === true) return true;
  if (game.expeditions?.active === true) return true;
  if (game.isBloodMoon === true || game.bloodMoonWave?.active === true) return true;

  const p = game.player;
  if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  const layer = (typeof game.activeLayer === 'string' && game.activeLayer) ? game.activeLayer : 'surface';
  const enemies = Array.isArray(game.enemies?.[layer])
    ? game.enemies[layer]
    : (Array.isArray(game.enemies?.surface) ? game.enemies.surface : []);
  if (enemies.length === 0) return false;

  const radius = Number.isFinite(Number(opts.radius)) && Number(opts.radius) > 0 ? Number(opts.radius) : 340;
  const closeRadius = Math.min(220, radius);
  const bossRadius = Math.max(460, radius + 120);
  const recentlyHurt = (Number(p.hurtTimer) || 0) > 0 || (Number(game.damageVignette) || 0) > 0.15;

  let nearbyCount = 0;
  for (const e of enemies) {
    if (!e || !(Number(e.hp) > 0) || !Number.isFinite(e.x) || !Number.isFinite(e.y)) continue;
    const dist = Math.hypot(e.x - p.x, e.y - p.y);
    if (layer === 'surface' && isTerritorialBoss(e) && !e.aggro) continue;
    if (e.isBoss && dist <= bossRadius) return true;
    if (dist <= closeRadius && (e.aggro || (e.lungeTelegraph || 0) > 0 || (e.chargeTimer || 0) > 0)) return true;
    if (dist <= radius) {
      nearbyCount++;
      if (nearbyCount >= 2) return true;
      if (recentlyHurt) return true;
    }
  }
  return false;
}

function _flushDeferredMilestones(game) {
  if (!game || !Array.isArray(game._deferredMilestones) || game._deferredMilestones.length === 0) return 0;
  if (isPlayerInIntenseCombat(game) || game.activeEvent) return 0;
  const pending = game._deferredMilestones.splice(0, game._deferredMilestones.length);
  let flushed = 0;
  for (const item of pending) {
    if (!item || typeof item !== 'object') continue;
    if (item.type === 'tutorial_chapter' && typeof game.onTutorialChapterComplete === 'function') {
      try {
        game.onTutorialChapterComplete(item.chapter, item.meta);
        flushed++;
      } catch (_) {}
    } else if (item.type === 'milestone_letter') {
      const ev = _buildMilestoneNoticeEvent(item.payload || {});
      notifyMilestoneOrNarration(game, ev.payload);
      flushed++;
    }
  }
  return flushed;
}

/** 非紧急里程碑/旁白统一投递入口：玩家激战中绝不强制弹窗，平滑转为右侧静默信函或战后释放 */
export function notifyMilestoneOrNarration(game, notice = {}, opts = {}) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  const ev = _buildMilestoneNoticeEvent({
    id: notice.id || `milestone_${Math.max(1, Math.floor(Number(game.day) || 1))}_${_pendingLetterSeq}`,
    badge: notice.badge || '宗门里程碑',
    title: notice.title || '宗门新进',
    desc: notice.desc || '',
    ackLabel: notice.ackLabel || '已知晓，录入宗门纪册',
  });
  const inCombat = isPlayerInIntenseCombat(game);
  if (inCombat && opts.deferUntilCalm === true) {
    if (!Array.isArray(game._deferredMilestones)) game._deferredMilestones = [];
    if (game._deferredMilestones.length < 4) {
      game._deferredMilestones.push({ type: 'milestone_letter', payload: ev.payload });
    }
    return { ok: true, mode: 'deferred_combat', event: ev };
  }
  // 自动通知不能抢占键盘；仅在主动展卷后显示详情，奖励由触发处结算。
  if (game.ui?.showMilestone) {
    game.ui.showMilestone(ev.title, () => {
      game.activeEvent = ev;
      game.ui.showStoryEvent(ev);
    });
    return { ok: true, mode: 'scroll', event: ev };
  }
  return triggerStorytellerEvent(game, ev, {
    kind: 'milestone',
    templateId: 'milestone_notice',
    payload: ev.payload,
    immediate: false,
  });
}

export function getPendingLetters(game) {
  if (!game || typeof game !== 'object') return [];
  if (!Array.isArray(game.pendingLetters)) game.pendingLetters = [];
  return game.pendingLetters;
}

export function clearPendingLetters(game) {
  if (!game || typeof game !== 'object') return;
  game.pendingLetters = [];
  try { game.ui?.renderPendingLetters?.(); } catch (_) {}
}

/** 序列化未读信函队列为 100% 纯 JSON（按事件 templateId + payload 持久化，不含函数，#32） */
export function serializePendingLetters(game) {
  const queue = getPendingLetters(game);
  const out = [];
  const seenUids = new Set();
  const seenIds = new Set();
  for (const l of queue) {
    if (!l || typeof l !== 'object') continue;
    const id = (typeof l.id === 'string' && l.id.trim()) ? l.id.trim().slice(0, 64) : null;
    const uid = (typeof l.uid === 'string' && l.uid.trim()) ? l.uid.trim().slice(0, 64) : null;
    if (!id || !uid || seenUids.has(uid) || seenIds.has(id)) continue;
    seenUids.add(uid);
    seenIds.add(id);
    const resolved = _resolveLetterTemplateAndPayload(l.event || l, {
      templateId: l.templateId,
      payload: l.payload,
    });
    out.push({
      id,
      uid,
      title: _stripLeadingEmoji(l.title || l.event?.title || '宗门来信').slice(0, 80) || '宗门来信',
      badge: _stripLeadingEmoji(l.badge || l.event?.badge || '宗门密信').slice(0, 40) || '宗门密信',
      kind: VALID_LETTER_KINDS.has(l.kind) ? l.kind : _inferLetterKind(l.event || l),
      day: Math.max(1, Math.min(1e6, Math.floor(Number(l.day) || 1))),
      createdAt: Number.isFinite(Number(l.createdAt)) ? Math.max(0, Number(l.createdAt)) : 0,
      templateId: resolved.templateId,
      payload: resolved.payload,
    });
    if (out.length >= MAX_PENDING_LETTERS) break;
  }
  return out;
}

/** 严格校验 pendingLetters 存档载荷（Schema v5 兼容：null/undefined 返回空数组，严拒毒键与非法类型） */
export function validatePendingLetters(raw) {
  if (raw === null || raw === undefined) return { ok: true, normalized: [] };
  if (!Array.isArray(raw) || raw.length > 16) {
    return { ok: false, error: '[Strategy] pendingLetters must be an array (max 16)' };
  }
  const normalized = [];
  const seenUids = new Set();
  const seenIds = new Set();
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!_isPlainObj(item)) {
      return { ok: false, error: `[Strategy] pendingLetters[${i}] must be a plain object` };
    }
    for (const k of Object.keys(item)) {
      if (FORBIDDEN_JSON_KEYS.has(k)) {
        return { ok: false, error: `[Strategy] Forbidden key in pendingLetters[${i}]` };
      }
    }
    if (typeof item.id !== 'string' || !item.id.trim() || item.id.length > 64) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].id` };
    }
    if (typeof item.uid !== 'string' || !item.uid.trim() || item.uid.length > 64) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].uid` };
    }
    if (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 120) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].title` };
    }
    if (item.day !== undefined && (typeof item.day !== 'number' || !Number.isSafeInteger(item.day) || item.day < 1 || item.day > 1e6)) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].day` };
    }
    if (item.createdAt !== undefined && (typeof item.createdAt !== 'number' || !Number.isFinite(item.createdAt) || item.createdAt < 0)) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].createdAt` };
    }
    if (item.kind !== undefined && (typeof item.kind !== 'string' || !VALID_LETTER_KINDS.has(item.kind))) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].kind` };
    }
    if (item.templateId !== undefined && item.templateId !== null && (typeof item.templateId !== 'string' || item.templateId.length > 64)) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].templateId` };
    }
    if (item.payload !== undefined && item.payload !== null && !_isPlainObj(item.payload)) {
      return { ok: false, error: `[Strategy] Invalid pendingLetters[${i}].payload` };
    }
    const uid = item.uid.trim();
    const id = item.id.trim();
    if (seenUids.has(uid) || seenIds.has(id)) continue;
    seenUids.add(uid);
    seenIds.add(id);
    normalized.push({
      id,
      uid,
      title: _stripLeadingEmoji(item.title).slice(0, 80) || '宗门来信',
      badge: (typeof item.badge === 'string' && item.badge.trim()) ? _stripLeadingEmoji(item.badge).slice(0, 40) : '宗门密信',
      kind: item.kind || 'story',
      day: item.day ?? 1,
      createdAt: item.createdAt ?? 0,
      templateId: (typeof item.templateId === 'string' && item.templateId.trim()) ? item.templateId.trim() : id,
      payload: _sanitizeJsonValue(item.payload),
    });
    if (normalized.length >= MAX_PENDING_LETTERS) break;
  }
  return { ok: true, normalized };
}

/** 从存档恢复未读信函队列并通过事件注册表重建全部可执行抉择回调（#32） */
export function hydratePendingLetters(game, rawLetters = null) {
  if (!game || typeof game !== 'object') return [];
  game.pendingLetters = [];
  if (rawLetters === null || rawLetters === undefined) {
    try { game.ui?.renderPendingLetters?.(); } catch (_) {}
    return game.pendingLetters;
  }
  const check = validatePendingLetters(rawLetters);
  if (!check.ok) {
    try { game.ui?.renderPendingLetters?.(); } catch (_) {}
    return game.pendingLetters;
  }
  for (const rec of check.normalized) {
    const ev = reconstructPendingLetterEvent(rec);
    if (!ev) continue;
    const seqMatch = /_(\d+)$/.exec(rec.uid);
    if (seqMatch) {
      const n = Number(seqMatch[1]);
      if (Number.isSafeInteger(n) && n >= _pendingLetterSeq) {
        _pendingLetterSeq = n + 1;
      }
    }
    game.pendingLetters.push({
      id: rec.id,
      uid: rec.uid,
      title: rec.title,
      badge: rec.badge,
      kind: rec.kind,
      event: ev,
      day: rec.day,
      createdAt: rec.createdAt,
      templateId: rec.templateId,
      payload: rec.payload,
    });
    if (game.pendingLetters.length >= MAX_PENDING_LETTERS) break;
  }
  try { game.ui?.renderPendingLetters?.(); } catch (_) {}
  return game.pendingLetters;
}

/**
 * v3.2.3 零打扰叙事投递（含 #32 持久化元信息 + 激战免打扰降级）：
 * - 默认将奇遇事件静默写入非阻塞 game.pendingLetters 队列（上限 3 封，每封含 { id, uid, title, kind, event, day, templateId, payload }），
 *   绝不直接调用 game.ui.showStoryEvent(ev) 锁屏突脸！
 * - 自动计时触发（opts.auto === true）严守 Day 1–2 静默、激战期暂缓且队列 ≥2 封时不堆积新信；
 * - 显式传入 { immediate: true } 时：若玩家正处激烈战斗（且未传 forceImmediate: true），自动平滑转入右侧静默信函绝不打断闪避战斗！
 */
export function triggerStorytellerEvent(game, customEvent = null, opts = {}) {
  if (!game || typeof game !== 'object') return null;
  const options = (opts && typeof opts === 'object') ? opts : {};
  const queue = getPendingLetters(game);
  const isAuto = Boolean(options.auto);
  const day = Math.max(1, Math.floor(Number(game.day) || 1));

  if (isAuto) {
    if (day < MIN_AUTO_STORY_DAY) return null;
    if (queue.length >= AUTO_LETTER_SOFT_CAP) return null;
    if (isPlayerInIntenseCombat(game)) return null;
  }

  let ev = customEvent;
  if (!ev) {
    if (!Array.isArray(game._recentEventIds)) game._recentEventIds = [];
    const pendingIds = new Set(queue.map((l) => l && l.id).filter(Boolean));
    const eligible = STORY_EVENTS.filter((e) => {
      if (typeof e.condition !== 'function') return true;
      try { return !!e.condition(game); } catch (_) { return false; }
    });
    if (eligible.length === 0) return null;
    const fresh = eligible.filter((e) => !game._recentEventIds.includes(e.id) && !pendingIds.has(e.id));
    const nonDup = eligible.filter((e) => !pendingIds.has(e.id));
    const pool = fresh.length > 0 ? fresh : (nonDup.length > 0 ? nonDup : eligible);
    ev = pool[Math.floor(Math.random() * pool.length)];
    if (ev?.id) {
      game._recentEventIds.push(ev.id);
      if (game._recentEventIds.length > Math.min(9, STORY_EVENTS.length - 1)) {
        game._recentEventIds.shift();
      }
    }
  }
  if (!ev) return null;

  const combatDeferredImmediate = options.immediate === true
    && options.forceImmediate !== true
    && isPlayerInIntenseCombat(game);

  if (options.immediate === true && !combatDeferredImmediate) {
    game.activeEvent = ev;
    try { game.ui?.showStoryEvent?.(ev); } catch (_) {}
    return { ok: true, mode: 'immediate', event: ev };
  }

  // 同 ID 未读来信去重，避免右侧队列出现两封完全相同的信件
  if (ev.id) {
    const existing = queue.find((l) => l && l.id === ev.id);
    if (existing) {
      try { game.ui?.renderPendingLetters?.(); } catch (_) {}
      return { ok: true, mode: combatDeferredImmediate ? 'queued_combat_deferred' : 'queued', duplicate: true, letter: existing, event: existing.event };
    }
  }

  while (queue.length >= MAX_PENDING_LETTERS) {
    queue.shift();
  }

  const uid = `letter_d${day}_${_pendingLetterSeq++}`;
  const cleanTitle = _stripLeadingEmoji(ev.title || ev.badge || '宗门来信') || '宗门来信';
  const cleanBadge = _stripLeadingEmoji(ev.badge || '宗门密信') || '宗门密信';
  const { templateId, payload } = _resolveLetterTemplateAndPayload(ev, options);
  const letter = {
    id: ev.id || uid,
    uid,
    title: cleanTitle,
    badge: cleanBadge,
    kind: _inferLetterKind(ev, options.kind),
    event: ev,
    day,
    createdAt: Number.isFinite(game.elapsed) ? Number(game.elapsed) : 0,
    templateId,
    payload,
  };
  queue.push(letter);
  try { game.ui?.renderPendingLetters?.(); } catch (_) {}
  return {
    ok: true,
    mode: combatDeferredImmediate ? 'queued_combat_deferred' : 'queued',
    letter,
    event: ev,
  };
}

/** 玩家主动点击右侧静默信函条：移出队列并打开事件详情窗（若缺瞬态 event 则自动由注册表重建！） */
export function openPendingLetter(game, uid = null) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  const queue = getPendingLetters(game);
  if (queue.length === 0) return { ok: false, reason: 'empty' };
  const idx = (uid !== null && uid !== undefined && uid !== '')
    ? queue.findIndex((l) => l && (l.uid === uid || l.id === uid))
    : 0;
  if (idx < 0) return { ok: false, reason: 'not_found' };
  const [letter] = queue.splice(idx, 1);
  try { game.ui?.renderPendingLetters?.(); } catch (_) {}
  const ev = letter?.event || reconstructPendingLetterEvent(letter);
  if (ev) {
    if (letter) letter.event = ev;
    game.activeEvent = ev;
    try { game.ui?.showStoryEvent?.(ev); } catch (_) {}
  }
  return { ok: true, letter, event: ev || null, remaining: queue.length };
}

/** 玩家点击右侧静默信函条「×」划掉，不弹任何窗口 */
export function dismissPendingLetter(game, uid = null) {
  if (!game || typeof game !== 'object') return { ok: false, reason: 'invalid_game' };
  const queue = getPendingLetters(game);
  if (queue.length === 0) return { ok: false, reason: 'empty' };
  const idx = (uid !== null && uid !== undefined && uid !== '')
    ? queue.findIndex((l) => l && (l.uid === uid || l.id === uid))
    : 0;
  if (idx < 0) return { ok: false, reason: 'not_found' };
  const [dismissed] = queue.splice(idx, 1);
  try { game.ui?.renderPendingLetters?.(); } catch (_) {}
  return { ok: true, dismissed, remaining: queue.length };
}

// 渐进式新手引导与核心系统逐章解锁控制器
export const ALL_UNLOCK_KEYS = [
  'market', 'craft', 'build', 'colony', 'god_mode', 'tech',
  'cavern', 'worldmap', 'oracle', 'tool_fish', 'tool_tranq', 'tool_belt',
];

// v2.9《第四境·山河有忆》Cycle 5 渐进解锁系统键：在明确写入 game.unlockedSystems 前严格返回 false（未解锁彻底隐藏）
export const CYCLE5_UNLOCK_KEYS = [
  'pass_gatehouse',
  'pass_command',
  'mountain_engineering',
  'ecology_survey',
  'guardian_encounter',
  'resonance_industry',
  'sect_traditions',
  'mountain_ascension',
];

const CYCLE5_UNLOCK_SET = new Set(CYCLE5_UNLOCK_KEYS);

// v3.0《第五境·深度生存模拟 × 巨构移山 · 巡天母舰》Cycle 6 渐进解锁系统键：
// 初生引导与 Day-1 严格返回 false（未解锁彻底隐藏，不受 tutorialDone 绕过，随进程自然解锁）
export const V30_UNLOCK_KEYS = [
  'anatomy_med',
  'scavenge_mod',
  'ground_vehicle',
  'raid_director',
  'megastructures',
  'offworld_events',
  'orbital_ship',
  'terraforming_edicts',
];

const V30_UNLOCK_SET = new Set(V30_UNLOCK_KEYS);

export const V30_UNLOCK_NAMES = Object.freeze({
  anatomy_med: '医道创伤与赛博义体',
  scavenge_mod: '废墟拆解与兵器改装',
  ground_vehicle: '陆行灵能战车车库',
  raid_director: '天机袭扰推演',
  megastructures: '多格擎天巨构营造',
  offworld_events: '天外异象升维链',
  orbital_ship: '近地轨道·巡天母舰船坞',
  terraforming_edicts: '移山填海天基敕令',
});

const ALWAYS_OPEN_UNLOCK_KEYS = new Set(['inventory', 'codex', 'settings', 'help', 'save', 'quest']);

export function getUnlockChapterForKey(key) {
  if (key === 'factory') {
    return TUTORIAL_CHAPTERS.find(ch => Array.isArray(ch.unlocks) && ch.unlocks.includes('tool_belt')) || null;
  }
  return TUTORIAL_CHAPTERS.find(ch => Array.isArray(ch.unlocks) && ch.unlocks.includes(key)) || null;
}

/** v3.5.0 唯一权威工业可见性判定（映射到 build && tool_belt，杜绝 Day-1 误露产线/工厂！） */
export function canUseFactory(game) {
  return isSystemUnlocked(game, 'build') && isSystemUnlocked(game, 'tool_belt');
}

export function isSystemUnlocked(game, key) {
  if (!key) return true;
  if (typeof key !== 'string') return false;
  // Cycle 5 与 v3.0 全部渐进解锁键在显式解锁进入 game.unlockedSystems 前严格返回 false（不受 tutorialDone 绕过）
  if (CYCLE5_UNLOCK_SET.has(key) || V30_UNLOCK_SET.has(key)) {
    if (!game || !Array.isArray(game.unlockedSystems)) return false;
    return game.unlockedSystems.includes(key);
  }
  // v3.5.0 显式复合解锁键映射（消除未注册键如 'factory' 默认返回 true 的 Day-1 误露漏洞！）
  if (key === 'factory') {
    if (!game || game.tutorialDone) return true;
    return isSystemUnlocked(game, 'build') && isSystemUnlocked(game, 'tool_belt');
  }
  if (key === 'armory' || key === 'siege_orders') {
    if (!game || game.tutorialDone) return true;
    if (Array.isArray(game.unlockedSystems) && game.unlockedSystems.includes(key)) return true;
    return isSystemUnlocked(game, 'colony') && isSystemUnlocked(game, 'build');
  }
  if (key === 'sandbox') return !!(game && game.tutorialDone);
  if (ALWAYS_OPEN_UNLOCK_KEYS.has(key)) return true;
  if (!game || game.tutorialDone) return true;
  if (ALL_UNLOCK_KEYS.includes(key)) {
    return Array.isArray(game.unlockedSystems) && game.unlockedSystems.includes(key);
  }
  // 教学未完成时对未注册的未知系统键默认隐藏（fail-closed），杜绝首日意外露出未解锁入口！
  return false;
}

/** 幂等解锁指定系统键（供教学章节与 v2.9 Cycle 5 渐进解锁复用） */
export function unlockSystemKey(game, key) {
  if (!game || !key || typeof key !== 'string') return false;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (game.unlockedSystems.includes(key)) return false;
  game.unlockedSystems.push(key);
  return true;
}

const CYCLE5_UNLOCK_NAMES = {
  pass_gatehouse: '镇山关楼',
  pass_command: '关将统筹',
  mountain_engineering: '掏山建家与洞府营造',
  ecology_survey: '四流域生态勘察',
  guardian_encounter: '太古山灵交锋',
  resonance_industry: '洞府共鸣工坊',
  sect_traditions: '宗门传世传统',
  mountain_ascension: '山腹洞府破境大典',
};

/**
 * v2.9 Cycle 5 自然章节与里程碑渐进解锁：
 * - Ch2 完成 (tutorialStep >= 2) → pass_gatehouse
 * - Ch3 完成 (tutorialStep >= 3) → pass_command
 * - Ch4 完成 (tutorialStep >= 4) → mountain_engineering, ecology_survey, resonance_industry
 * - Ch5 完成 / 首场攻关 / 首次凿穿山岩 → guardian_encounter, sect_traditions, mountain_ascension
 */
export function evaluateCycle5Unlocks(game) {
  if (!game) return [];
  const step = Math.max(0, Math.floor(Number(game.tutorialStep) || 0));
  const done = !!game.tutorialDone || step >= TUTORIAL_CHAPTERS.length;
  const stats = game.stats || {};
  // P1-16：优先读取真实山岩挖掘计数 stats.mountainRocksDug（兼容旧测试别名 rocksMined / mountainRocksMined）
  const hasMinedMountain = (stats.mountainRocksDug || 0) >= 1
    || (stats.rocksMined || 0) >= 1
    || (stats.mountainRocksMined || 0) >= 1;
  const hasPassSiege = (game.passSiege?.totalSiegesTriggered || 0) >= 1 || (stats.passSiegesWon || 0) >= 1;

  const granted = [];
  const grant = (k) => {
    if (unlockSystemKey(game, k)) granted.push(k);
  };

  if (done || step >= 2) grant('pass_gatehouse');
  if (done || step >= 3) grant('pass_command');
  if (done || step >= 4) {
    grant('mountain_engineering');
    grant('ecology_survey');
    grant('resonance_industry');
  }
  if (done || hasPassSiege || hasMinedMountain) {
    grant('guardian_encounter');
    grant('sect_traditions');
    grant('mountain_ascension');
  }

  if (granted.length > 0) {
    const labels = granted.map((k) => CYCLE5_UNLOCK_NAMES[k] || k).join(' · ');
    game.addLog?.(`山河感悟：已解锁【${labels}】！`, 'gold');
  }
  return granted;
}

/**
 * v3.0《第五境》渐进自然里程碑解锁：
 * - 初生开局 Day-1（tutorialStep < 3 且未搜刮/未涉战/未建巨构）严格全为 false，彻底零剧透！
 * - anatomy_med / scavenge_mod：Ch3 完成（搜刮旧世废墟）、或已有废墟搜刮/创伤/实战体验
 * - ground_vehicle：Ch4 完成（或启蒙通关）且已研 steam_runes 或完成首件自动产线入库
 * - raid_director：Ch4 完成（或启蒙通关）或第 4 日起 / 已历经守关战
 * - megastructures：启蒙通关且已掌握 steam_runes/electric_qi，或步入筑基/第 6 日以上
 * - offworld_events：启蒙通关且已掌握 electric_qi / 建成任意巨构 / 已有天外事件进度或第 8 日以上
 * - terraforming_edicts：建成【地脉重塑天枢】巨构、击落星海母舰、研成 cyber_xianxia 或跨入 scale >= 2
 * - orbital_ship：建成【破穹运载火箭发射井】、发射运载火箭、母舰已启坞、击落星海母舰或升维 scale >= 1
 */
export function evaluateV30Unlocks(game) {
  if (!game) return [];
  const step = Math.max(0, Math.floor(Number(game.tutorialStep) || 0));
  const done = !!game.tutorialDone || step >= TUTORIAL_CHAPTERS.length;
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const stats = game.stats || {};
  const techs = Array.isArray(game.unlockedTechs) ? game.unlockedTechs : [];
  const hasTech = (id) => techs.includes(id);
  const realm = Math.max(0, Math.floor(Number(game.player?.realm) || 0));

  const megasList = Array.isArray(game.megastructures?.structures)
    ? game.megastructures.structures
    : (Array.isArray(game.megastructures?.list) ? game.megastructures.list : []);
  // P1-10：竣工巨构判定严格要求 commissioned === true 且有效正生命 hp > 0（严禁 stage >= 3 施工中提前解锁！）
  const hasCompletedMega = (typeId) => megasList.some(
    (m) => m && typeof m === 'object'
      && (!typeId || m.kind === typeId || m.id === typeId || m.type === typeId)
      && m.commissioned === true
      && typeof m.hp === 'number' && Number.isFinite(m.hp) && m.hp > 0
  );
  // §8.3：权威击杀统计对齐 stats.kills（兼容历史旧别名 stats.enemiesKilled）
  const rawKills = typeof stats.kills === 'number' && Number.isFinite(stats.kills) ? Math.max(0, Math.floor(stats.kills)) : 0;
  const legacyKills = typeof stats.enemiesKilled === 'number' && Number.isFinite(stats.enemiesKilled) ? Math.max(0, Math.floor(stats.enemiesKilled)) : 0;
  const totalKills = Math.max(rawKills, legacyKills);
  const rocketsLaunched = Math.max(
    Number(game.megastructures?.rocketsLaunched) || 0,
    Number(stats.rocketsLaunched) || 0,
    Number(game.vehicles?.orbitalShip?.launchesReceived) || 0,
    Number(game.vehicles?.orbitalShip?.rocketsReceived) || 0
  );
  const completedActs = Array.isArray(game.raidDirector?.completedActs) ? game.raidDirector.completedActs : [];
  const offworldAct = Math.max(
    completedActs.length,
    Number(game.raidDirector?.offworldAct) || 0,
    Number(game.raidDirector?.act) || 0,
    Number(stats.offworldAct) || 0
  );
  const defeatedOrbitalShips = Math.max(
    Number(game.orbitalDescent?.stats?.shipsDestroyed) || 0,
    Number(game.orbitalDescent?.defeatedShips) || 0,
    Number(game.orbitalDescent?.shipsDestroyed) || 0,
    Number(stats.orbitalShipsDestroyed) || 0
  );
  const maxScale = Math.max(0, Math.floor(Number(game.cosmos?.maxScale) || 0));

  const granted = [];
  const grant = (k) => {
    if (unlockSystemKey(game, k)) granted.push(k);
  };

  // 1. 医道创伤与义体
  const hasTraumaOrLoot = (stats.ruinsLooted || 0) >= 1
    || totalKills >= 3
    || !!game.anatomy?.hasEverInjured
    || (Array.isArray(game.anatomy?.conditions) && game.anatomy.conditions.length > 0)
    || (Array.isArray(game.anatomy?.injuries) && game.anatomy.injuries.length > 0);
  if (done || step >= 3 || hasTraumaOrLoot) {
    grant('anatomy_med');
  }

  // 2. 废墟拆解与兵器改装
  const hasScavengeProgress = (stats.ruinsLooted || 0) >= 1
    || (stats.itemsDisassembled || 0) >= 1
    || (Array.isArray(game.scavengeMod?.completedSources) && game.scavengeMod.completedSources.length >= 1)
    || (game.scavengeMod?.disassembledCount || 0) >= 1;
  if (done || step >= 3 || hasScavengeProgress) {
    grant('scavenge_mod');
  }

  // 3. 陆行灵能战车
  if (
    ((done || step >= 4) && (hasTech('steam_runes') || (stats.industrialDelivered || 0) >= 1))
    || !!game.vehicles?.ground?.unlocked
    || (Array.isArray(game.vehicles?.vehicles) && game.vehicles.vehicles.length >= 1)
  ) {
    grant('ground_vehicle');
  }

  // 4. 天机袭扰导演
  if (
    done || step >= 4 || day >= 4
    || (stats.passSiegesWon || 0) >= 1
    || totalKills >= 12
    || (game.raidDirector?.totalRaidsTriggered || 0) >= 1
    || (game.raidDirector?.totalRaids || 0) >= 1
  ) {
    grant('raid_director');
  }

  // 5. 多格擎天巨构
  if (
    (done && (hasTech('steam_runes') || hasTech('electric_qi') || day >= 6 || realm >= 2))
    || megasList.length >= 1
  ) {
    grant('megastructures');
  }

  // 6. 天外事件升维链
  if (
    (done && (hasTech('electric_qi') || day >= 8 || maxScale >= 1))
    || hasCompletedMega(null)
    || offworldAct >= 1
    || defeatedOrbitalShips >= 1
  ) {
    grant('offworld_events');
  }

  // 7. 移山填海天基敕令
  if (
    hasCompletedMega('terraforming_nexus')
    || defeatedOrbitalShips >= 1
    || offworldAct >= 3
    || completedActs.includes('act3_starsea_vanguard')
    || hasTech('cyber_xianxia')
    || maxScale >= 2
  ) {
    grant('terraforming_edicts');
  }

  // 8. 近地轨道·巡天母舰船坞
  if (
    hasCompletedMega('rocket_starport')
    || rocketsLaunched >= 1
    || defeatedOrbitalShips >= 1
    || maxScale >= 1
    || !!game.vehicles?.orbitalShip?.unlocked
    || !!game.vehicles?.orbitalShip?.operational
    || !!game.vehicles?.orbitalShip?.stats?.isOperational
  ) {
    grant('orbital_ship');
  }

  if (granted.length > 0) {
    const labels = granted.map((k) => V30_UNLOCK_NAMES[k] || k).join(' · ');
    game.addLog?.(`天枢演进：已解锁【${labels}】！`, 'gold');
  }
  return granted;
}

/** 每日征收稳固山隘的过关商队关市税赋（叠加 NG+ 商贸倍率；P1-13：记录 lastTollDay 防同日双领！） */
export function collectDailyPassCaravanToll(game) {
  if (!game) return { securedCount: 0, credits: 0 };
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const psState = typeof PassSiegeMod.ensurePassSiegeState === 'function' ? PassSiegeMod.ensurePassSiegeState(game) : game.passSiege;
  if (psState && psState.lastTollDay === day) {
    return { securedCount: 0, credits: 0, alreadyCollected: true, day };
  }
  let summary = null;
  try { summary = PassSiegeMod.getPassDefenseSummary(game); } catch (_) { return { securedCount: 0, credits: 0 }; }
  if (!summary || !(summary.totalDailyToll > 0)) return { securedCount: summary?.securedCount || 0, credits: 0 };

  const ngTrade = Number(safeNgPlusMods(game)?.tradeMult ?? safeNgPlusMods(game)?.tributeMult ?? 1);
  const mult = Number.isFinite(ngTrade) && ngTrade > 0 ? ngTrade : 1;
  const credits = Math.max(1, Math.round(summary.totalDailyToll * mult));
  if (psState) psState.lastTollDay = day;
  game.addItem?.('credits', credits);
  game.audio?.play?.('coin');
  game.addLog?.(`四关商道安靖（${summary.securedCount} 座稳固关隘）：过关商队缴纳每日关市税赋 +${credits} 灵石币！`, 'gold');
  return { securedCount: summary.securedCount, credits, day, summary };
}

// 防卡关教学工业材料兜底（按缺失建筑动态核算缺口，杜绝软锁亦不可刷资源）
const RELIEF_MAX_CLAIMS = 3;

function isIndustryChapterDef(ch) {
  if (!ch || !ch.id) return false;
  return ch.id === 'ch5_industry' || ch.id === 'ch4_industry' || String(ch.id).includes('industry');
}

/** 扫描工业革命闭环教学 4 步进度（太初宗门大殿/统筹 + 灵脉钻机 + 符能传送带 + 严密绑定真实工业产线入库凭证 stats.industrialDelivered >= 1） */
export function getIndustryTutorialStatus(game) {
  const stats = game?.stats || {};
  let hasPalace = !!stats.palaceSeated || !!game?.player?.seatedAtPalace || (stats.blueprintsCompleted || 0) >= 1;
  let drillCount = 0;
  let beltCount = 0;
  let powerCount = 0;
  let collectorCount = 0;
  forEachSurfaceBuilding(game, (t) => {
    const b = t?.building;
    if (!completeColonyBuilding(b)) return;
    if (b.id === 'sect_palace') hasPalace = true;
    if (!b.blueprint) {
      if (b.id === 'drill') drillCount++;
      if (b.id === 'belt' || b.id === 'splitter' || b.id === 'drone_hub') beltCount++;
      if (b.id === 'wind_gen' || b.id === 'solar_bagua' || b.id === 'spirit_reactor' || b.id === 'wonder_taiji') powerCount++;
      if (b.id === 'collector' || b.id === 'furnace' || b.id === 'drone_hub') collectorCount++;
    }
  });
  const hasDrill = drillCount >= 1;
  const hasBelt = beltCount >= 1;
  const hasPower = powerCount >= 1 || (game?.power?.gen || 0) >= 10;
  const hasCollector = collectorCount >= 1;
  // P0-08：严格绑定真实通电工业产线入库凭证 stats.industrialDelivered（丹炉炼丹与农田无人机绝不计入！）
  const deliveredCount = Math.max(0, Math.floor(stats.industrialDelivered || 0));
  const hasDelivered = deliveredCount >= 1;

  const substeps = [
    { id: 'palace', label: '建成太初宗门大殿或门人统筹施工', done: hasPalace },
    { id: 'drill', label: '在矿脉架设自动灵脉钻机', done: hasDrill },
    { id: 'belt', label: '铺设符能传送带', done: hasBelt },
    { id: 'delivered', label: `产线真实入库成品（${Math.min(1, deliveredCount)}/1）`, done: hasDelivered },
  ];
  const stepsDone = substeps.filter(s => s.done).length;
  const ch = TUTORIAL_CHAPTERS[game?.tutorialStep ?? -1];
  return {
    isIndustryStep: !game?.tutorialDone && isIndustryChapterDef(ch),
    hasPalace,
    hasDrill,
    hasBelt,
    hasPower,
    hasCollector,
    hasDelivered,
    drillCount,
    beltCount,
    powerCount,
    collectorCount,
    deliveredCount,
    stepsDone,
    total: 4,
    completed: hasPalace && hasDrill && hasBelt && hasDelivered,
    substeps,
  };
}

/** 检测玩家在工业教学阶段缺失哪些闭环建筑，并按缺失建筑动态核算材料与科研缺口 */
export function canClaimTutorialReliefKit(game) {
  if (!game || game.tutorialDone) return { canClaim: false, reason: '启蒙引导已全部完成。', missing: {}, missingBuildings: [] };
  const ch = TUTORIAL_CHAPTERS[game.tutorialStep];
  if (!isIndustryChapterDef(ch)) {
    return { canClaim: false, reason: '仅在天工工业教学章节开放防卡关器材补给。', missing: {}, missingBuildings: [] };
  }
  const claims = game.stats?.tutorialReliefClaims || 0;
  if (claims >= RELIEF_MAX_CLAIMS) {
    return { canClaim: false, reason: '教学器材补给包已达领取上限（3 次）。', missing: {}, missingBuildings: [] };
  }

  const ind = getIndustryTutorialStatus(game);
  const required = {};
  const missingBuildings = [];
  const addCost = (cost, mult = 1) => {
    for (const [k, v] of Object.entries(cost || {})) {
      if (v > 0) required[k] = (required[k] || 0) + v * mult;
    }
  };
  if (!ind.hasPalace) {
    missingBuildings.push('太初宗门大殿');
    addCost(BUILDINGS.sect_palace?.cost || { wood: 28, stone: 24, iron: 8 }, 1);
  }
  if (!ind.hasDrill) {
    missingBuildings.push('自动灵脉钻机');
    addCost(BUILDINGS.drill?.cost || { iron: 8, copper: 4, stone: 6 }, 1);
  }
  if (!ind.hasBelt) {
    missingBuildings.push('符能传送带×3');
    addCost(BUILDINGS.belt?.cost || { iron: 1, wood: 1 }, 3);
  }
  if (!ind.hasPower) {
    missingBuildings.push('风雷符车电桩');
    addCost(BUILDINGS.wind_gen?.cost || { wood: 12, iron: 6, copper: 6 }, 1);
  }
  if (!ind.hasCollector) {
    missingBuildings.push('吸灵储物枢纽');
    addCost(BUILDINGS.collector?.cost || { wood: 10, iron: 6 }, 1);
  }

  const missing = {};
  for (const [id, needQty] of Object.entries(required)) {
    const have = Math.floor(game.inv?.[id] || 0);
    if (have < needQty) missing[id] = needQty - have;
  }
  const unlocked = game.unlockedTechs || [];
  if (!unlocked.includes('steam_runes')) {
    const needSci = (unlocked.includes('metallurgy') ? 0 : 35) + 90;
    const haveSci = Math.floor(game.inv?.science || 0);
    if (haveSci < needSci) missing.science = needSci - haveSci;
  }

  const hasShortfall = Object.keys(missing).length > 0;
  if (!hasShortfall) {
    const reason = missingBuildings.length === 0
      ? '核心工业建筑已齐备，请接通电力与传送带出口等待首件成品自动入库！'
      : '当前工业材料与科研已充足，可直接建造缺失产线建筑！';
    return { canClaim: false, reason, missing: {}, missingBuildings };
  }
  return { canClaim: true, reason: '', missing, missingBuildings, claimsLeft: RELIEF_MAX_CLAIMS - claims };
}

/** 防卡关兜底：按当前缺失的工业教学建筑动态补齐精确材料与科研缺口 */
export function claimTutorialReliefKit(game) {
  const check = canClaimTutorialReliefKit(game);
  if (!check.canClaim) {
    game?.toast?.(`${check.reason}`, 'warn');
    return { ok: false, reason: check.reason, granted: {}, missingBuildings: check.missingBuildings || [] };
  }
  if (!game.stats) game.stats = {};
  game.stats.tutorialReliefClaims = (game.stats.tutorialReliefClaims || 0) + 1;

  const granted = {};
  const parts = [];
  for (const [id, amt] of Object.entries(check.missing)) {
    if (amt <= 0) continue;
    game.addItem?.(id, amt);
    granted[id] = amt;
    const name = id === 'science' ? '悟道科研' : (ITEMS[id]?.name || id);
    parts.push(`+${amt} ${name}`);
  }
  game.audio?.play('coin');
  const bldTxt = check.missingBuildings?.length ? `针对缺失【${check.missingBuildings.join('、')}】` : '天工教学补给';
  const msg = `已领取教学器材补给（${bldTxt}）：${parts.join('、')}！`;
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  return {
    ok: true,
    granted,
    missingBuildings: check.missingBuildings || [],
    msg,
    claimsLeft: RELIEF_MAX_CLAIMS - game.stats.tutorialReliefClaims,
  };
}

export function evaluateTutorial(game) {
  if (!game) return null;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (typeof game.tutorialStep !== 'number' || game.tutorialStep < 0) game.tutorialStep = 0;
  if (game.player?.seatedAtPalace) {
    if (!game.stats) game.stats = {};
    game.stats.palaceSeated = true;
  }

  if (game.tutorialDone || game.tutorialStep >= TUTORIAL_CHAPTERS.length) {
    game.tutorialDone = true;
    for (const k of ALL_UNLOCK_KEYS) {
      if (!game.unlockedSystems.includes(k)) game.unlockedSystems.push(k);
    }
    evaluateCycle5Unlocks(game);
    evaluateV30Unlocks(game);
    game.tutorialProgress = { step: TUTORIAL_CHAPTERS.length, id: 'sandbox', cur: 1, target: 1, done: true };
    return null;
  }

  // 即使当前章节未完成，也同步检测已达成章节与里程碑对应的 Cycle 5 与 v3.0 渐进解锁
  evaluateCycle5Unlocks(game);
  evaluateV30Unlocks(game);

  const ch = TUTORIAL_CHAPTERS[game.tutorialStep];
  if (!ch) return null;

  let cur = 0;
  let target = ch.target;
  let completed = false;
  let substeps = null;
  const stats = game.stats || {};

  if (ch.id === 'ch1_farm') {
    // 仅统计玩家及门人实际操作。地图自带的农田与异地作物不能提前跳过播种引导。
    const bestCount = Math.max(stats.cropsPlanted || 0, stats.cropsHarvested || 0);
    cur = Math.min(ch.target, bestCount);
    completed = bestCount >= ch.target;
  } else if (ch.id === 'ch2_survive') {
    const trades = stats.marketTrades || 0;
    const crafts = stats.craftsDone || 0;
    cur = Math.min(ch.target, trades + crafts);
    completed = trades >= 1 || crafts >= 1;
  } else if (ch.id === 'ch3_ruins') {
    const looted = stats.ruinsLooted || 0;
    cur = Math.min(ch.target, looted);
    completed = looted >= 1;
  } else if (ch.id === 'ch4_beast_realm') {
    const tamed = stats.tamedCount || 0;
    const breaks = stats.breakthroughs || 0;
    cur = Math.min(ch.target, tamed + breaks);
    completed = tamed >= 1 || breaks >= 1;
  } else if (isIndustryChapterDef(ch)) {
    // 真实工业革命闭环检测：太初大殿/统筹 + 自动灵脉钻机 + 符能传送带 + 实际工业产出入库 ≥ 1 件
    const ind = getIndustryTutorialStatus(game);
    cur = ind.stepsDone;
    target = ind.total;
    completed = ind.completed;
    substeps = ind.substeps;
  }

  game.tutorialProgress = {
    step: game.tutorialStep,
    id: ch.id,
    cur,
    target,
    done: false,
    ...(substeps ? { substeps } : {}),
  };

  if (!completed) return null;

  const newlyUnlocked = [];
  for (const k of ch.unlocks || []) {
    if (k === 'sandbox') continue;
    if (!game.unlockedSystems.includes(k)) {
      game.unlockedSystems.push(k);
      newlyUnlocked.push(k);
    }
  }

  for (const [itemId, cnt] of Object.entries(ch.reward || {})) {
    game.addItem?.(itemId, cnt);
  }

  game.tutorialStep += 1;
  const completedAll = game.tutorialStep >= TUTORIAL_CHAPTERS.length;
  if (completedAll) {
    game.tutorialDone = true;
    for (const k of ALL_UNLOCK_KEYS) {
      if (!game.unlockedSystems.includes(k)) game.unlockedSystems.push(k);
    }
    game.tutorialProgress = { step: TUTORIAL_CHAPTERS.length, id: 'sandbox', cur: 1, target: 1, done: true };
  }
  const newlyCycle5 = evaluateCycle5Unlocks(game);
  for (const ck of newlyCycle5) newlyUnlocked.push(ck);
  const newlyV30 = evaluateV30Unlocks(game);
  for (const vk of newlyV30) newlyUnlocked.push(vk);

  game.audio?.play('gong');
  const unlockText = (ch.unlockNames || []).join(' · ');
  game.addLog?.(
    `完成【${ch.title}】！已解锁：${unlockText || '新系统'}。`,
    'gold'
  );
  if (completedAll) {
    game.addLog?.('全部五章启蒙任务圆满完成！宗门万象系统全面解锁，欢迎进入【完全自由沙盒模式】！', 'gold');
  }

  // v3.2.3 战斗免打扰：激战中完成启蒙章节仍即时发奖解锁，但非紧急章节庆祝横幅/旁白延后至战歇并静默投递轻胶囊
  if (isPlayerInIntenseCombat(game)) {
    if (!Array.isArray(game._deferredMilestones)) game._deferredMilestones = [];
    if (typeof game.onTutorialChapterComplete === 'function' && game._deferredMilestones.length < 4) {
      game._deferredMilestones.push({
        type: 'tutorial_chapter',
        chapter: ch,
        meta: { newlyUnlocked, completedAll },
      });
    }
    notifyMilestoneOrNarration(game, {
      id: `tutorial_done_${ch.id}`,
      badge: '启蒙里程碑',
      title: completedAll ? '宗门启蒙圆满' : `完成 · ${ch.shortTitle || ch.title}`,
      desc: completedAll
        ? '全部五章启蒙任务圆满完成！宗门万象系统已全面解锁，战后可随时展开宏图。'
        : `已完成【${ch.title}】，已解锁：${unlockText || '新系统'}（奖励已自动入库）。`,
    });
  } else if (typeof game.onTutorialChapterComplete === 'function') {
    game.onTutorialChapterComplete(ch, { newlyUnlocked, completedAll });
  } else {
    game.toast?.(
      completedAll
        ? '宗门启蒙圆满完成！全部系统已解锁，畅享完全自由沙盒！'
        : `完成【${ch.shortTitle}】！解锁：${unlockText}`,
      'good'
    );
  }

  return { completed: true, chapter: ch, newlyUnlocked, completedAll };
}

// 自动检测宗门纪元长期目标进度（O(crops) + O(buildings) 增量统计，杜绝每帧全图扫描）
export function evaluateQuests(game) {
  const world = game.worlds.surface;
  if (!world) return;
  let lights = 0, factoryCount = 0;
  forEachSurfaceBuilding(game, (t) => {
    const b = t.building;
    if (!completeColonyBuilding(b)) return;
    if (b.id === 'campfire' || b.id === 'spirit_lamp') lights++;
    if (BUILDINGS[b.id]?.cat === 'factory') factoryCount++;
  });
  const progress = {
    q_farm: Math.max(0, Math.floor(game.stats?.cropsPlanted || 0)),
    q_light: lights,
    q_scavenge: game.stats.ruinsLooted,
    q_realm: game.stats.breakthroughs,
    q_tame: game.stats.tamedCount,
    q_factory: factoryCount,
    q_tech: game.unlockedTechs.length,
    q_conquer: game.settlements.filter(s => s.faction === 'player' && s.id !== 'capital').length,
  };
  game.questProgress = progress;
  if (!hasSimulationAuthority(game)) return;

  for (const q of QUESTS) {
    if (game.completedQuests.includes(q.id)) continue;
    if ((progress[q.id] || 0) >= q.target) {
      game.completedQuests.push(q.id);
      for (const [itemId, cnt] of Object.entries(q.reward)) {
        game.addItem(itemId, cnt);
      }
      game.audio?.play('gong');
      recordRoutine(game, `达成目标【${q.title}】！已发放丰厚奖励！`,
        `纪元目标 · ${q.title}　${Object.entries(q.reward).map(([id,n])=>(ITEMS[id]?.name||id)+' ×'+n).join('、')}`);
    }
  }
}

/**
 * v3.5.0 权威统一据点占领入口（复用于主动攻城 / 自动征伐 / 外交归附）：
 * 清理旧附庸关系与失效列国战争（cleanupInvalidFactionWars），严格幂等防重复发奖！
 */
export function commitCapture(game, settlement, mode = 'siege', opts = {}) {
  return _commitCaptureBase(game, settlement, mode, {
    ...opts,
    cleanupWars: cleanupInvalidFactionWars,
  });
}

// 九州自动推演攻城（也可选择亲自率军破阵！仅计常驻战兵排除血月临时援军，接入 NG+ 攻城与敌军倍率，攻克统一走 commitCapture 幂等落盘！）
export function autoResolveSiege(game, settlement) {
  if (!settlement || settlement.faction === 'player' || settlement._capturedByPlayer === true) return false;
  const soldiers = (game.disciples || []).filter(d => isPermanentSectDisciple(d) && d.hp > 0 && (d.role === 'soldier' || d.drafted)).length;
  const beasts = (game.beasts || []).filter(b => b && b.tamed && b.hp > 0).length;
  const ng = safeNgPlusMods(game);
  const ngSiegeMult = Number(ng?.siegeDmgMult ?? ng?.heavyDmgMult ?? ng?.dmgMult ?? 1);
  const ngEnemyHpMult = Number(ng?.enemyHpMult ?? 1);
  const baseOur = 10 + (game.player?.realm || 0) * 5 + soldiers * 4 + beasts * 5 + (game.hasTech?.('war_logistics') ? 8 : 0);
  const ourPower = baseOur * (Number.isFinite(ngSiegeMult) && ngSiegeMult > 0 ? ngSiegeMult : 1);
  const enemyPower = (settlement.garrison || 10) * 1.4 * (Number.isFinite(ngEnemyHpMult) && ngEnemyHpMult > 0 ? ngEnemyHpMult : 1);
  if (ourPower >= enemyPower) {
    const capRes = commitCapture(game, settlement, 'auto_siege', {
      rewards: {
        credits: (settlement.tax || 20) * 3,
        spirit_stone: 12,
      },
    });
    if (!capRes.ok) return false;
    game.audio?.play?.('gong');
    game.toast?.(`大捷！我军一举攻克【${settlement.name}】！`, 'good');
    game.addLog?.(`九州战报：我军奇袭攻克【${settlement.name}】，从此每日进贡灵税！`, 'gold');
    return true;
  } else {
    game.toast?.(`兵力不足（我方战力 ${Math.round(ourPower)} vs 守军 ${Math.round(enemyPower)}），建议亲自下场攻城或招募更多战兵！`, 'warn');
    return false;
  }
}
