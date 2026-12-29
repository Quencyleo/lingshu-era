import { tickSigils } from './hillSigils.js';
// 《灵枢纪元》v6.0.0 Milestone 1 —— 核心循环重铸引擎
// 1) 十小时指数修仙曲线 + 四维破境门槛（灵气/丹药/核心/宗门基建）+ 刷低阶怪衰减
// 2) 金丹御剑穿山越海（越山岩/水面/城墙）+ 化神肉身横渡虚空（零耗气/直赴轨道）
// 3) 真实个人行囊格位与负重上限（16→20→28→36格）+ 箱子/仓库容量 + 一键归仓 + 门人搬运地物
// 4) 作物四大刚需用途矩阵（灵膳修炼倍率 / 炼丹破境灵草 / 工业灵油润滑 / 茶酒士气商贸）

import { ITEMS, REALMS, ENEMY_TYPES, BUILDINGS, TILE_SIZE, PASTORAL_DISH_BUFFS } from './config.js';
import { KITCHEN_MENU } from './kitchenCatalog.js';
import * as World from './world.js';
import { registerNetCommand, dispatchNetCommand, hasSimulationAuthority } from './coreRegistry.js';
import { ensureEconomyState, exchangeStock, recordProduction } from './farmEconomy.js';
import { tickPractice, prepareInfusion, cultivationUse, hasMedicine, medicinePlan, startMedicine, medicineStatus } from './cultivationPath.js';
import * as Anatomy from './anatomy.js';

// =========================================================================
// 1. 十小时长线修仙境界门槛与四维破境定义
// =========================================================================
export const REALM_BREAKTHROUGH_DEFS = Object.freeze([
  Object.freeze({
    fromRealm: 0,
    toRealm: 1,
    toName: '炼气初期',
    reqCult: 480,
    unlockPrivilege: '解锁基础法诀与灵泉引气',
    flavor: '凡胎初醒须先食灵谷以养气血，方能引天地灵气入体。',
    items: Object.freeze([
      Object.freeze({ anyOf: ['rice', 'spirit_meal', 'spirit_jerky'], qty: 2, label: '灵稻 / 灵膳 / 灵脯 ×2' }),
    ]),
    building: null,
    minBuildings: 0,
    minWealth: 0,
  }),
  Object.freeze({
    fromRealm: 1,
    toRealm: 2,
    toName: '炼气圆满',
    reqCult: 1600,
    unlockPrivilege: '气海贯通 · 灵气上限大幅跃升',
    flavor: '需采野生灵草配灵石温养丹田，并立炉起火稳固宗门根基。',
    items: Object.freeze([
      Object.freeze({ id: 'lingzhi', qty: 2, label: '九叶灵芝 ×2' }),
      Object.freeze({ id: 'spirit_stone', qty: 4, label: '纯化灵石 ×4' }),
    ]),
    building: Object.freeze({ anyOf: ['campfire', 'alchemy_stove', 'alchemy_hall'], label: '篝火、丹灶或丹坊' }),
    minBuildings: 2,
    minWealth: 0,
  }),
  Object.freeze({
    fromRealm: 2,
    toRealm: 3,
    toName: '筑基真修',
    reqCult: 4800,
    unlockPrivilege: '觉醒蓄力青莲剑气 · 开启宗门天工阵道',
    flavor: '炼气化液必服筑基灵丹，无丹强冲极易功亏一篑。',
    items: Object.freeze([
      Object.freeze({ id: 'pill_foundation', qty: 1, label: '筑基灵丹 ×1' }),
      Object.freeze({ id: 'spirit_stone', qty: 8, label: '纯化灵石 ×8' }),
    ]),
    building: Object.freeze({ anyOf: ['alchemy_stove', 'alchemy_hall'], label: '太极炼丹灶或天工丹坊' }),
    minBuildings: 4,
    minWealth: 0,
  }),
  Object.freeze({
    fromRealm: 3,
    toRealm: 4,
    toName: '金丹大道',
    reqCult: 14500,
    unlockPrivilege: '【御剑穿山越海】凌空飞越山岭、大河与高墙！',
    flavor: '斩首领取妖核，或入秘境寻阵芯。配合丹药与宗门基业，引动金丹雷劫。',
    items: Object.freeze([
      Object.freeze({ id: 'pill_foundation', qty: 2, label: '筑基灵丹 ×2' }),
      Object.freeze({
        anyOf: ['boss_core_bronze', 'boss_core_frost', 'boss_core_dragon', 'realm_core'],
        qty: 1,
        label: '首领核心或秘境核心 ×1',
      }),
    ]),
    building: Object.freeze({ anyOf: ['alchemy_stove', 'alchemy_hall', 'grand_warehouse'], label: '丹灶、丹坊或巨仓' }),
    minBuildings: 8,
    minWealth: 0,
  }),
  Object.freeze({
    fromRealm: 4,
    toRealm: 5,
    toName: '元婴化灵',
    reqCult: 42000,
    unlockPrivilege: '【元婴极速御剑】移速 ×1.78 · 灵气消耗减半',
    flavor: '碎丹成婴须九转仙丹或蟠桃延寿露护持神魂，并建聚灵大阵聚气。',
    items: Object.freeze([
      Object.freeze({ anyOf: ['pill_nine_turn', 'peach_elixir', 'star_tea'], qty: 1, label: '九转金丹 / 蟠桃露 / 星辉茶 ×1' }),
      Object.freeze({
        anyOf: ['boss_core_bronze', 'boss_core_frost', 'boss_core_dragon', 'realm_core'],
        qty: 2,
        label: '首领或秘境核心 ×2',
      }),
    ]),
    building: Object.freeze({ anyOf: ['spirit_pillar', 'academy'], label: '护山阵基灵柱或书院' }),
    minBuildings: 12,
    minWealth: 0,
  }),
  Object.freeze({
    fromRealm: 5,
    toRealm: 6,
    toName: '化神天尊',
    reqCult: 120000,
    unlockPrivilege: '【肉身横渡虚空】零耗气 ×2.15 极速破空 · 肉身直赴星海轨道！',
    flavor: '化神之境天人合一，须具深厚宗门底蕴与秘境道核方能引动九霄神雷。',
    items: Object.freeze([
      Object.freeze({ id: 'pill_nine_turn', qty: 1, label: '九转金丹 ×1' }),
      Object.freeze({ id: 'realm_core', qty: 2, label: '秘境核心 ×2' }),
      Object.freeze({ id: 'spirit_stone', qty: 24, label: '纯化灵石 ×24' }),
    ]),
    building: Object.freeze({ anyOf: ['spirit_pillar', 'academy', 'spirit_reactor'], label: '灵柱、书院或聚变炉' }),
    minBuildings: 16,
    minWealth: 8000,
  }),
  Object.freeze({
    fromRealm: 6,
    toRealm: 7,
    toName: '赛博飞升',
    reqCult: 340000,
    unlockPrivilege: '【大道飞升】全维度肉身破界 · 终极法相全开',
    flavor: '融天道灵脉与星海神机于一体，执掌星穹法则。',
    items: Object.freeze([
      Object.freeze({ id: 'pill_nine_turn', qty: 2, label: '九转金丹 ×2' }),
      Object.freeze({ id: 'realm_core', qty: 3, label: '秘境核心 ×3' }),
      Object.freeze({ id: 'chip', qty: 16, label: '聚灵芯片 ×16' }),
    ]),
    building: Object.freeze({ anyOf: ['spirit_reactor', 'wonder_taiji', 'wonder_stargate'], label: '聚变炉、聚灵塔或星门' }),
    minBuildings: 20,
    minWealth: 20000,
  }),
]);

// 高境界飞行特权查询（金丹穿山越海 / 元婴极速 / 化神肉身渡虚）
export function getFlightPrivilege(game) {
  const realmIdx = Math.max(0, Math.floor(Number(game?.player?.realm) || 0));
  if (realmIdx >= 6) {
    return {
      unlocked: true,
      canCrossMountains: true,
      canCrossSpaceByBody: true,
      speedMult: 2.15,
      qiPerSec: 0,
      label: '肉身渡虚',
      color: '#fde047',
    };
  }
  if (realmIdx === 5) {
    return {
      unlocked: true,
      canCrossMountains: true,
      canCrossSpaceByBody: false,
      speedMult: 1.78,
      qiPerSec: 1.6,
      label: '元婴御剑',
      color: '#67e8f9',
    };
  }
  if (realmIdx === 4) {
    return {
      unlocked: true,
      canCrossMountains: true,
      canCrossSpaceByBody: false,
      speedMult: 1.50,
      qiPerSec: 3.0,
      label: '金丹御剑',
      color: '#38f9d7',
    };
  }
  return {
    unlocked: false,
    canCrossMountains: false,
    canCrossSpaceByBody: false,
    speedMult: 1.0,
    qiPerSec: 4.0,
    label: '未解锁',
    color: '#94a3b8',
  };
}

// =========================================================================
// 2. 真实个人行囊容量（储物袋阶梯） + 宗门仓储容量 + 门人搬运
// =========================================================================
export const POUCH_TIERS = Object.freeze([
  Object.freeze({
    tier: 0, id: 'pouch_cloth', name: '粗布行囊', maxSlots: 16, maxUnits: 180,
    cost: null,
    desc: '随身基础行囊，最多携带 16 种物资（总负重 180 件）。超出物资将留于地面，须建储物箱归仓或派门人搬运。',
  }),
  Object.freeze({
    tier: 1, id: 'pouch_silk', name: '灵丝储物袋', maxSlots: 20, maxUnits: 240,
    cost: Object.freeze({ wood: 14, leather: 6, spirit_stone: 4 }),
    desc: '以兽皮与灵丝缝制的初阶储物袋，扩容至 20 格 / 240 件负重。',
  }),
  Object.freeze({
    tier: 2, id: 'pouch_qiankun', name: '玄纹乾坤囊', maxSlots: 28, maxUnits: 480,
    cost: Object.freeze({ iron: 16, leather: 12, spirit_stone: 14 }),
    desc: '铭刻缩地阵纹的乾坤法囊，扩容至 28 格 / 480 件负重。',
  }),
  Object.freeze({
    tier: 3, id: 'pouch_xumi', name: '太虚须弥戒', maxSlots: 36, maxUnits: 860,
    cost: Object.freeze({ chip: 6, spirit_stone: 36, realm_core: 1 }),
    desc: '36 格 / 860 件负重。地表有通电机港时可远程归仓。取物与补给仍需到仓。',
  }),
]);

export const STORAGE_BUILDING_CAP = Object.freeze({
  storage_chest: 340,
  collector: 500,
  grand_warehouse: 2400,
  bed_house: 140,
  sect_palace: 380,
});

export const BASE_CAMP_STASH_CAP = 260;

// 工业设备和农艺设备按仓点覆盖，手工取用与司厨另按人物活动范围计算。
export const STOCK_REACH = Object.freeze({
  camp:4, storage_chest:4, grand_warehouse:8, warehouse_grand:8, drone_hub:12,
});
export function isCompletedSectBuilding(b) {
  return !!(b?.id && !b.blueprint && !b.isBlueprint && !b.hostile && !b.townOwned &&
    !b.ancient && !b.dormant && !b.isPart && !b.isSubTile && b.completed!==false && !(b.hp<=0));
}

export function isCampStorage(b) {
  return isCompletedSectBuilding(b) && Object.hasOwn(STORAGE_BUILDING_CAP,b.id);
}

// 货币类与极少量不可占用行囊的抽象凭证
function isWeightlessItem(itemId) {
  if (!itemId || typeof itemId !== 'string') return true;
  const def = ITEMS[itemId];
  if (!def) return true;
  return def.cat === 'currency';
}

export function ensureCoreOverhaulState(game) {
  if (!game || typeof game !== 'object') return null;
  if (!game.coreOverhaul || typeof game.coreOverhaul !== 'object') {
    game.coreOverhaul = {
      pouchTier: 0,
      pocket: Object.create(null),
      stored: Object.create(null),
      mealBuff: null, // { id, name, cultMult, workMult, remainingSec, maxSec }
      lubricantTimer: 0,
      lowTierKillStreak: 0,
      lastFullWarnAt: -99,
      stats: {
        depositedCount: 0,
        hauledDrops: 0,
        pouchUpgrades: 0,
        mealsEatenForCult: 0,
        lubricantsCrafted: 0,
      },
    };
  }
  const st = game.coreOverhaul;
  if (!Number.isInteger(st.pouchTier) || st.pouchTier < 0 || st.pouchTier >= POUCH_TIERS.length) {
    st.pouchTier = 0;
  }
  if (!st.pocket || typeof st.pocket !== 'object') st.pocket = Object.create(null);
  if (!st.stored || typeof st.stored !== 'object') st.stored = Object.create(null);
  if (!st.stats || typeof st.stats !== 'object') {
    st.stats = { depositedCount: 0, hauledDrops: 0, pouchUpgrades: 0, mealsEatenForCult: 0, lubricantsCrafted: 0 };
  }
  return st;
}

export function getPouchDef(game) {
  const st = ensureCoreOverhaulState(game);
  const tier = st ? st.pouchTier : 0;
  return POUCH_TIERS[Math.max(0, Math.min(POUCH_TIERS.length - 1, tier))] || POUCH_TIERS[0];
}

function returnPriority(id) {
  const cat = ITEMS[id]?.cat;
  if (cat === 'med' || cat === 'pill') return 0;
  if (cat === 'food') return 1;
  if (id === 'ammo' || id === 'tranq_dart') return 2;
  return 3;
}

// 同步双账本守恒：确保 pocket[id] + stored[id] === Math.floor(game.inv[id] || 0)
export function reconcilePocketAndStorage(game, restoring = false) {
  if (!game?.inv) return;
  const st = ensureCoreOverhaulState(game);
  const pouch = getPouchDef(game);
  const seen = new Set([
    ...Object.keys(game.inv),
    ...Object.keys(st.pocket),
    ...Object.keys(st.stored),
  ]);

  // 旧档的灵丝袋和乾坤囊容量更大。远行中载入时先保留原本随身的药食和弹药，
  // 超量部分记入仓库，即使仓满也不截断总库存。常规整理不重排随身物资。
  const recovering = restoring === true && (st.pouchTier === 1 || st.pouchTier === 2);
  const order = recovering ? [...seen].sort((a,b) => returnPriority(a) - returnPriority(b)) : seen;
  let slots = 0, units = 0, returned = 0;
  for (const id of order) {
    const total = Math.max(0, Math.floor(Number(game.inv[id]) || 0));
    if (!total || isWeightlessItem(id)) {
      delete st.pocket[id];
      delete st.stored[id];
      continue;
    }
    // 新增仓货不得自动补进远行行囊。旧存档超出的份额只转存，不丢弃。
    const carried = slots < pouch.maxSlots ? Math.max(0, Math.min(
      total, pouch.maxUnits - units, Math.floor(Number(st.pocket[id]) || 0))) : 0;
    if (recovering) returned += Math.max(0, Math.min(total, Math.floor(Number(st.pocket[id]) || 0)) - carried);
    if (carried > 0) {
      st.pocket[id] = carried;
      slots++;
      units += carried;
    } else delete st.pocket[id];
    if (total > carried) st.stored[id] = total - carried;
    else delete st.stored[id];
  }
  if (returned) game.addLog?.(`行囊容量调整，超出的 ${returned} 件物资已归仓。回营或在箱柜旁可取用。`, 'note');
}

// 开局以职业分发的现有物资装包一次。后续出发前由玩家自己取舍。
export function packStartingSupplies(game) {
  reconcilePocketAndStorage(game);
  const st = ensureCoreOverhaulState(game);
  if (Object.keys(st.pocket).length) return;
  // 先留两袋种子给掌门开田，常规开局其余十袋留给农人。富足剧本仍可带足行装。
  const share = (id, carry, save, max) => Math.min(max,Math.max(carry,(st.stored[id]||0)-save));
  for (const [id, limit] of Object.entries({
    ammo: 24, bandage: 3, antibiotic: 1, tranq_dart: 6, pill_qi: 2,
    ration: share('ration',2,3,4), spirit_meal: share('spirit_meal',1,2,3),
    seed_rice: share('seed_rice',2,10,12), seed_lingzhi: share('seed_lingzhi',2,3,6),
    seed_cyberwheat: share('seed_cyberwheat',1,2,4), meat: share('meat',1,3,3),
  })) {
    const take = Math.min(st.stored[id] || 0, limit);
    if (take > 0) st.pocket[id] = take;
  }
  reconcilePocketAndStorage(game);
}

// 同一时间只允许一张制作订单在途。原料退回与成品入袋互斥，保留两种结果中较大的占用。
function craftReservation(game) {
  const escrow=game?._netAuthority?.escrow;
  if (escrow?.size) for (const record of escrow.values()) if (record.craftSpace) return record.craftSpace;
  return null;
}

export function getPocketUsage(game) {
  reconcilePocketAndStorage(game);
  const st = ensureCoreOverhaulState(game);
  const pouchDef = getPouchDef(game);
  const nextPouchDef = POUCH_TIERS[pouchDef.tier + 1] || null;
  let usedSlots = 0;
  let usedUnits = 0;
  for (const [id, raw] of Object.entries(st.pocket)) {
    if (isWeightlessItem(id)) continue;
    const qty = Math.floor(Number(raw) || 0);
    if (qty > 0) {
      usedSlots += 1;
      usedUnits += qty;
    }
  }
  const held=craftReservation(game);
  if (held) {
    const missing=items=>items.reduce((sum,id)=>sum+(!st.pocket[id]?1:0),0);
    usedSlots+=Math.max(missing(held.returnKeys),missing(held.outputKeys));
    usedUnits+=held.pocket;
  }
  const slotRatio = usedSlots / Math.max(1, pouchDef.maxSlots);
  const unitRatio = usedUnits / Math.max(1, pouchDef.maxUnits);
  return {
    usedSlots,
    maxSlots: pouchDef.maxSlots,
    craftPending: !!held,
    usedUnits,
    maxUnits: pouchDef.maxUnits,
    ratio: Math.max(slotRatio, unitRatio),
    isFull: usedSlots >= pouchDef.maxSlots || usedUnits >= pouchDef.maxUnits,
    pouchDef,
    nextPouchDef,
  };
}

export function getWarehouseCapacity(game) {
  reconcilePocketAndStorage(game);
  return warehouseCounts(game, ensureCoreOverhaulState(game));
}

// A render pass may sample the shelves but must never redistribute a player's goods.
export function warehouseCounts(game, st = game?.coreOverhaul) {
  let chests = 0;
  let collectors = 0;
  let warehouses = 0;
  let houses = 0;
  let palaces = 0;
  let cap = BASE_CAMP_STASH_CAP;

  const scanWorld = (w) => {
    if (!w) return;
    const visit = (t) => {
      const b = t?.building;
      if (!isCampStorage(b)) return;
      const bonus = STORAGE_BUILDING_CAP[b.id];
      cap += bonus;
      if (b.id === 'storage_chest') chests += 1;
      else if (b.id === 'collector') collectors += 1;
      else if (b.id === 'grand_warehouse') warehouses += 1;
      else if (b.id === 'bed_house') houses += 1;
      else if (b.id === 'sect_palace') palaces += 1;
    };
    if (typeof World.forEachBuildingTile === 'function' && w._buildingCoords) {
      World.forEachBuildingTile(w, visit);
    } else if (typeof World.forEachLoadedTile === 'function') {
      World.forEachLoadedTile(w, visit);
    }
  };
  scanWorld(game?.worlds?.surface);
  scanWorld(game?.worlds?.cavern);

  let usedUnits = 0;
  let uniqueTypes = 0;
  for (const [id, raw] of Object.entries(st?.stored || {})) {
    if (isWeightlessItem(id)) continue;
    const qty = Math.floor(Number(raw) || 0);
    if (qty > 0) {
      usedUnits += qty;
      uniqueTypes += 1;
    }
  }
  usedUnits+=craftReservation(game)?.warehouse || 0;
  return {
    usedUnits,
    maxUnits: cap,
    uniqueTypes,
    chests,
    collectors,
    warehouses,
    houses,
    palaces,
    ratio: usedUnits / Math.max(1, cap),
    isFull: usedUnits >= cap,
  };
}

// 严格判定个人行囊能否装下野外掉落物（真实背包约束核心！）
export function canPocketAccept(game, itemId, qty = 1) {
  const n = Math.max(0, Math.floor(Number(qty) || 0));
  if (n <= 0) return { ok: true, acceptedQty: 0, overflowQty: 0, reason: 'zero' };
  if (isWeightlessItem(itemId) || game?._disableBackpackCap) {
    return { ok: true, acceptedQty: n, overflowQty: 0, reason: 'weightless' };
  }
  const usage = getPocketUsage(game);
  const st = ensureCoreOverhaulState(game);
  const alreadyHasSlot = Math.floor(Number(st.pocket[itemId]) || 0) > 0;
  if (!alreadyHasSlot && usage.usedSlots >= usage.maxSlots) {
    return { ok: false, acceptedQty: 0, overflowQty: n, reason: 'slots_full', usage };
  }
  const freeUnits = Math.max(0, usage.maxUnits - usage.usedUnits);
  if (freeUnits <= 0) {
    return { ok: false, acceptedQty: 0, overflowQty: n, reason: 'weight_full', usage };
  }
  const acceptedQty = Math.min(n, freeUnits);
  return {
    ok: acceptedQty > 0,
    acceptedQty,
    overflowQty: n - acceptedQty,
    reason: acceptedQty < n ? 'partial_weight' : 'ok',
    usage,
  };
}

// 接收野外拾取物进入个人行囊（仅装得下的部分进兜，超重返回 overflowQty 留在地面！）
function settleHarvest(game, itemId, quantity, cargo) {
  const h = cargo?.harvest;
  if (!h) return false;
  return recordProduction(game, { itemId, quantity, source: 'farm',
    quality: h.quality, harvestedDay: h.harvestedDay }).ok;
}

export function receiveToPocket(game, itemId, qty = 1, cargo = null) {
  const check = canPocketAccept(game, itemId, qty);
  if (check.acceptedQty <= 0) return check;
  const st = ensureCoreOverhaulState(game);
  if (cargo?.harvest) {
    if (!settleHarvest(game, itemId, check.acceptedQty, cargo)) {
      return { ok: false, reason: 'bad_batch', acceptedQty: 0, overflowQty: qty };
    }
  } else if (typeof game.addItem === 'function') {
    game.addItem(itemId, check.acceptedQty);
  } else if (game.inv) {
    game.inv[itemId] = (game.inv[itemId] || 0) + check.acceptedQty;
  }
  if (!isWeightlessItem(itemId)) {
    st.pocket[itemId] = (Math.floor(Number(st.pocket[itemId]) || 0)) + check.acceptedQty;
    // 确保 reconcile 不重复计入 stored
    const invNow = Math.max(0, Math.floor(Number(game.inv?.[itemId]) || 0));
    const storedNow = Math.max(0, invNow - st.pocket[itemId]);
    if (storedNow > 0) st.stored[itemId] = storedNow;
    else delete st.stored[itemId];
  }
  return check;
}

// 查找玩家附近是否有已建储物设施（储物箱/大仓/枢纽/宗门大殿/民居）
export function isPlayerNearStorage(game, maxDistTiles = 7) {
  const st = ensureCoreOverhaulState(game);
  const p = game?.player;
  const w = game?.getCurrentWorld?.() || game?.worlds?.surface;
  if (!p || !w) return { ok: true, remote: false, distTiles: 0 };
  const ptx = p.x / TILE_SIZE;
  const pty = p.y / TILE_SIZE;
  const sx = Number.isFinite(w.spawnX) ? w.spawnX : 44;
  const sy = Number.isFinite(w.spawnY) ? w.spawnY : 44;
  let best = w === game?.worlds?.surface ? Math.hypot(ptx - sx - 0.5, pty - sy - 0.5) : Infinity;
  const checkTile = (t) => {
    const b = t?.building;
    if (isCampStorage(b)) {
      const d = Math.hypot(ptx - t.x - 0.5, pty - t.y - 0.5);
      if (d < best) best = d;
    }
  };
  if (typeof World.forEachBuildingTile === 'function' && w._buildingCoords) {
    World.forEachBuildingTile(w, checkTile);
  } else if (w.tiles) World.forEachLoadedTile(w, checkTile);
  const ok = best <= maxDistTiles;
  // 须弥戒仅允许把已有货物送回有电的地表机港。消费与建造始终检查身上的实际余量。
  let remote = false;
  if (!ok && st?.pouchTier === 3 && game.power?.gen>0 && game.power?.industryRatio>=0.25) {
    const surface = game.worlds?.surface;
    const checkHub = t=>{
      const b=t?.building;
      if (b?.id==='drone_hub' && !b.isPart && !b.hostile && !b.townOwned && !b.blueprint &&
          !b.isBlueprint && !b.dormant && !(b.hp<=0) && b.completed!==false) remote=true;
    };
    if (surface?._buildingCoords) World.forEachBuildingTile(surface,checkHub);
    else if (surface?.tiles) World.forEachLoadedTile(surface,checkHub);
  }
  return { ok, remote, distTiles: Number.isFinite(best) ? Math.ceil(best) : null };
}

// 行囊与宗门共用总账。野外消耗只可从行囊扣除，避免扣仓后又从同一槽反复使用。
export function accessibleUnits(game, id) {
  const n = Math.max(0, Math.floor(Number(game?.inv?.[id]) || 0));
  if (!n || !game?.coreOverhaul || isWeightlessItem(id) || (game._devInfiniteQiAmmo && id === 'ammo') ||
      isPlayerNearStorage(game).ok) return n;
  return Math.min(n, game.coreOverhaul.pocket?.[id] || 0);
}

export function settleFieldSpend(game, id, before, carried) {
  const n = Math.max(0, Math.floor(Number(game?.inv?.[id]) || 0));
  if (!game?.coreOverhaul || isWeightlessItem(id) || before <= n) return;
  const st = game.coreOverhaul;
  const keep = Math.max(0, carried - (before - n));
  if (keep) st.pocket[id] = keep;
  else delete st.pocket[id];
  if (n > keep) st.stored[id] = n - keep;
  else delete st.stored[id];
}

export function consumeFieldUnits(game, id, qty) {
  if (!Number.isSafeInteger(qty) || qty < 1 || accessibleUnits(game, id) < qty) return false;
  if (game._devInfiniteQiAmmo && id === 'ammo') return true;
  if (game.coreOverhaul && !isWeightlessItem(id) && !isPlayerNearStorage(game).ok) {
    const pocket = game.coreOverhaul.pocket;
    pocket[id] -= qty;
    if (pocket[id] <= 0) delete pocket[id];
  }
  game.inv[id] -= qty;
  return true;
}

// 产线与自动投料只动仓库，保留门主身上的最后一份口粮与弹药。
export function storedUnits(game, id) {
  const total = Math.floor(Number(game?.inv?.[id]) || 0);
  return Math.max(0, total - (game?.coreOverhaul?.pocket?.[id] || 0));
}

export function payFieldCost(game, cost) {
  if (isPlayerNearStorage(game).ok) return game.consumeCost(cost);
  const items = Object.entries(cost || {});
  if (items.some(([id, n]) => !Number.isSafeInteger(n) || n < 1 || accessibleUnits(game, id) < n)) return false;
  for (const [id, n] of items) consumeFieldUnits(game, id, n);
  game.syncBackpack?.();
  return true;
}

export function storageRoom(game) {
  const wh = getWarehouseCapacity(game);
  return Math.max(0, wh.maxUnits - wh.usedUnits);
}

// 自动送到山门的实物先占仓位。装不下的部分只在地表产生一次，不能再触发战利品倍率。
export function acceptDelivery(g,itemId,qty,spawn) {
  if(!g?.coreOverhaul||!g.worlds?.surface||!Number.isSafeInteger(qty)||qty<1||isWeightlessItem(itemId))return qty;
  if(!hasSimulationAuthority(g))return 0;
  const put=Math.min(storageRoom(g),qty);
  if(put===qty)return qty;
  const w=g.worlds.surface,layer='surface';
  const x=((w.spawnX??44)+.5)*TILE_SIZE,y=((w.spawnY??44)+.5)*TILE_SIZE;
  const n=qty-put;
  const published=g.multiplayer?.connected && dispatchNetCommand(g,'combat:publish',{
    itemId,qty:n,x,y,layer,pickupDelay:1.7,
  })?.ok;
  if(!published)spawn(g,x,y,[[itemId,n]],{layer,pickupDelay:1.7,skipBlessingDouble:true,maxOrbsPerEntry:1,silent:true});
  if(g._lastCampOverflow!==g.day){
    g._lastCampOverflow=g.day;
    g.addLog?.('仓位已满，新到物资落在山门。可从行囊转出仓货，或建原木储物箱。','warn');
    g.toast?.('余货已卸在山门，清仓后可搬运。','warn');
  }
  return put;
}

export function moveCargo(game, { itemId, direction, qty }) {
  if (!Object.hasOwn(ITEMS, itemId) || isWeightlessItem(itemId) || !Number.isSafeInteger(qty) ||
      qty < 1 || !['to_warehouse', 'to_pocket'].includes(direction)) return { ok: false, reason: 'invalid_item' };
  const near = isPlayerNearStorage(game);
  if (!near.ok && !(near.remote && direction==='to_warehouse')) return { ok: false, reason: 'too_far' };
  reconcilePocketAndStorage(game);
  const { pocket, stored } = ensureCoreOverhaulState(game);
  const deposit = direction === 'to_warehouse';
  const [from, to] = deposit ? [pocket, stored] : [stored, pocket];
  const count = Math.min(qty, from[itemId] || 0);
  if (!count) return { ok: false, reason: 'empty' };
  const cap = deposit ? null : canPocketAccept(game, itemId, count);
  const move = deposit ? Math.min(count, storageRoom(game)) : cap.acceptedQty;
  if (!move) return { ok: false, reason: deposit ? 'warehouse_full' : cap.reason };
  from[itemId] -= move;
  if (!from[itemId]) delete from[itemId];
  to[itemId] = (to[itemId] || 0) + move;
  return { ok: true, moved: move, left: count - move };
}

registerNetCommand('pouch:move', { actorLocal: true, executeHost: moveCargo });
registerNetCommand('pouch:upgrade', { actorLocal: true, executeHost: game => upgradePouchTier(game) });
registerNetCommand('pouch:deposit', { actorLocal: true, executeHost: game => depositPocketToWarehouse(game) });

// 一键归仓（Quick-Stack）：将个人行囊中的大宗建材、矿产、灵材与盈余作物移入宗门仓库
export function depositPocketToWarehouse(game, opts = {}) {
  if (!game?.inv) return { ok: false, movedUnits: 0, movedTypes: 0, reason: 'no_game' };
  const keepEssentials = opts.keepEssentials !== false;
  const near = isPlayerNearStorage(game, opts.maxDistTiles ?? 7);
  if (!near.ok && !near.remote && !opts.force) {
    if (!opts.silent) {
      game.toast?.(`请在营地或储物设施 7 格内归仓。远征时可就地建原木储物箱。`, 'warn');
    }
    return { ok: false, movedUnits: 0, movedTypes: 0, reason: 'too_far', distTiles: near.distTiles };
  }

  reconcilePocketAndStorage(game);
  const st = ensureCoreOverhaulState(game);
  const wh = getWarehouseCapacity(game);
  let freeWh = Math.max(0, wh.maxUnits - wh.usedUnits);
  if (freeWh <= 0) {
    if (!opts.silent) {
      game.toast?.(`宗门仓库已满 (${wh.usedUnits}/${wh.maxUnits})！请建造【原木储物箱】或【宗门巨仓】扩容。`, 'warn');
    }
    return { ok: false, movedUnits: 0, movedTypes: 0, reason: 'warehouse_full', wh };
  }

  let movedUnits = 0;
  let movedTypes = 0;
  const keepCats = new Set(['pill', 'scroll', 'med', 'boss']);
  for (const [id, rawQty] of Object.entries(st.pocket)) {
    if (freeWh <= 0) break;
    if (isWeightlessItem(id)) continue;
    const qty = Math.floor(Number(rawQty) || 0);
    if (qty <= 0) continue;
    const def = ITEMS[id];
    // 保留少量随身口粮/丹药/弹药/种子（如果勾选保留随身补给）
    let keep = 0;
    if (keepEssentials && def) {
      if (keepCats.has(def.cat)) keep = qty;
      else if (id === 'ammo' || id === 'tranq_dart') keep = Math.min(qty, id === 'ammo' ? 36 : 6);
      else if (def.cat === 'food' && (def.hunger || 0) >= 15) keep = Math.min(qty, 4);
      else if (def.cat === 'seed') keep = Math.min(qty, 8);
    }
    const movable = Math.max(0, qty - keep);
    if (movable <= 0) continue;
    const take = Math.min(movable, freeWh);
    if (take <= 0) continue;
    const remainPocket = qty - take;
    if (remainPocket > 0) st.pocket[id] = remainPocket;
    else delete st.pocket[id];
    st.stored[id] = (Math.floor(Number(st.stored[id]) || 0)) + take;
    freeWh -= take;
    movedUnits += take;
    movedTypes += 1;
  }

  if (movedUnits > 0) {
    st.stats.depositedCount = (st.stats.depositedCount || 0) + movedUnits;
    if (!opts.silent) {
      game.audio?.play?.('loot_magnet_pickup');
      game.toast?.(`一键归仓完成：${movedTypes} 类共 ${movedUnits} 件物资已入宗门仓库！`, 'good');
      if (game.player) game.spawnFloat?.(game.player.x, game.player.y - 26, `归仓 +${movedUnits}`, '#69db7c');
    }
    game.ui?.updateHud?.();
    return { ok: true, movedUnits, movedTypes, reason: 'ok' };
  }
  if (!opts.silent) {
    game.toast?.('行囊中暂无可归仓的大宗物资。', 'info');
  }
  return { ok: false, movedUnits: 0, movedTypes: 0, reason: 'nothing_to_move' };
}

// 旧档的精选兽皮优先使用，不足部分用牧场剥取的兽皮，合并扣料而不改变原有商品与批次 ID。
export function getPouchUpgradeCost(game, next = POUCH_TIERS[getPouchDef(game).tier + 1]) {
  const cost = { ...next?.cost };
  if (cost.leather) {
    const owned = Math.max(0, Math.floor(Number(game.inv?.leather) || 0));
    if (owned < cost.leather) {
      cost.beast_leather = cost.leather - owned;
      if (owned) cost.leather = owned;
      else delete cost.leather;
    }
  }
  return cost;
}

// 升级个人储物袋（粗布行囊 → 灵丝储物袋 → 玄纹乾坤囊 → 太虚须弥戒）
export function upgradePouchTier(game, opts = {}) {
  const st = ensureCoreOverhaulState(game);
  const next = POUCH_TIERS[st.pouchTier + 1];
  if (!next) {
    if (!opts.silent) game.toast?.('已拥有最高阶【太虚须弥戒】！', 'info');
    return { ok: false, reason: 'max_tier' };
  }
  if (!isPlayerNearStorage(game).ok) {
    if (!opts.silent) game.toast?.('请回营地或在箱柜旁缝制行囊。', 'warn');
    return {ok:false,reason:'too_far'};
  }
  const cost = getPouchUpgradeCost(game, next);
  if (!game.canAffordCost?.(cost)) {
    const miss = Object.entries(cost)
      .filter(([k, v]) => (game.inv?.[k] || 0) < v)
      .map(([k, v]) => `${ITEMS[k]?.name || k} ${Math.floor(game.inv?.[k] || 0)}/${v}`)
      .join('、');
    if (!opts.silent) game.toast?.(`升级【${next.name}】材料不足：缺 ${miss}`, 'warn');
    return { ok: false, reason: 'insufficient_cost', missing: miss };
  }
  if (!game.consumeCost(cost)) return { ok: false, reason: 'insufficient_cost' };
  st.pouchTier = next.tier;
  st.stats.pouchUpgrades = (st.stats.pouchUpgrades || 0) + 1;
  reconcilePocketAndStorage(game);
  if (!opts.silent) {
    game.audio?.play?.('gong');
    game.toast?.(`行囊进阶为【${next.name}】！随身容量提升至 ${next.maxSlots} 格 / ${next.maxUnits} 负重！`, 'good');
    if (game.player) {
      game.spawnParticles?.(game.player.x, game.player.y - 10, '#e9c46a', 18);
      game.spawnFloat?.(game.player.x, game.player.y - 30, `进阶·${next.name}`, '#e9c46a');
    }
  }
  game.ui?.updateHud?.();
  return { ok: true, tier: next.tier, pouchDef: next };
}

// 门人搬运工拾取玩家满包留在地面的物理掉落物，直接搬入宗门仓库！
// 收工后先在现场捆扎主产物。仅短租地面货物，打断、存读档或失去行动力后可以由别人接手。
const harvestClaims = new WeakMap();
// 跟踪到目标的实际进展。沿墙来回走、只是原地转圈，都不会占住全天搬运班。
const haulApproach = new WeakMap();
const blockedPiles = new WeakMap();
export function bundleHarvest(worker,drop) {
  if (!worker?.id || !drop || worker.workPriorities?.haul===0 || worker.role==='soldier') return;
  const prev=harvestClaims.get(worker);
  if (prev && prev._claimUntil>prev.age && !prev.settled) return;
  drop._claimedBy=worker.id;
  drop._claimUntil=Math.max(3.5,(drop.pickupDelay||0)+1.5);
  harvestClaims.set(worker,drop);
}

export function tryDiscipleHaulGroundDrop(game, d, dt, walkTo) {
  if (!game || !d || d.workPriorities?.haul === 0 || d.role === 'soldier' || d.drafted || d.hp <= 0 || d._haulCarrying) return false;
  if (game.activeLayer !== 'surface' || !Array.isArray(game.lootDrops) || game.lootDrops.length === 0) return false;
  if ((d._haulRetryAt || 0) > (game.elapsed || 0)) return false;

  // 寻找地面停留超过 2.5 秒、非纯视觉、距离门人 <= 260px 的掉落物
  let best = null;
  let bestDist = 260;
  const claim=harvestClaims.get(d);
  if (claim && !claim.settled && !claim.collected && claim._claimedBy===d.id &&
      claim.age<claim._claimUntil && game.lootDrops.includes(claim) && Math.hypot(claim.x-d.x,claim.y-d.y)<180) {
    if (claim.age<Math.max(1.2,claim.pickupDelay||0)) {
      d.stateText='捆扎物资';
      return true;
    }
    best=claim;
    bestDist=Math.hypot(claim.x-d.x,claim.y-d.y);
  } else if (claim) harvestClaims.delete(d);
  if (!best) for (const drop of game.lootDrops) {
    if (!drop || drop.settled || drop.collected || drop.visualOnly || drop.magnetizing) continue;
    if ((drop.age || 0) < Math.max(2.5, drop.pickupDelay || 0)) continue;
    if (drop.layer && drop.layer !== 'surface') continue;
    if (isWeightlessItem(drop.itemId)) continue;
    if ((blockedPiles.get(d)?.get(drop) || 0) > (drop.age || 0)) continue;
    if (drop._claimedBy && drop._claimedBy !== d.id && (drop._claimUntil || 0) > drop.age) continue;
    const dist = Math.hypot(drop.x - d.x, drop.y - d.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = drop;
    }
  }
  if (!best) return false;
  const space = storageRoom(game);
  if (!space) { d._haulRetryAt = (game.elapsed || 0) + 2; return false; }
  best._claimedBy = d.id;
  best._claimUntil = best.age + 1;

  if (bestDist <= 28) {
    harvestClaims.delete(d);
    haulApproach.delete(d);
    const take = Math.min(Math.floor(best.qty || 0), space, 24);
    if (take <= 0) return false;
    const w = game.worlds?.surface;
    const dest = { x: ((w?.spawnX ?? 44) + 0.5) * TILE_SIZE, y: ((w?.spawnY ?? 44) + 0.5) * TILE_SIZE };
    let distance = Math.hypot(dest.x - d.x, dest.y - d.y);
    if (w?._buildingCoords) World.forEachBuildingTile(w, t => {
      const b = t?.building;
      if (!isCampStorage(b)) return;
      const x = (t.x + 0.5) * TILE_SIZE, y = (t.y + 0.5) * TILE_SIZE;
      const reach = Math.hypot(x - d.x, y - d.y);
      if (reach < distance) { distance = reach; dest.x = x; dest.y = y; }
    });
    if (take >= best.qty) {
      best.settled = true;
      const idx = game.lootDrops.indexOf(best);
      if (idx >= 0) game.lootDrops.splice(idx, 1);
    } else {
      best.qty -= take;
      delete best._claimedBy;
    }
    d._haulCarrying = { itemId: best.itemId, qty: take, destX: dest.x, destY: dest.y };
    if (best.harvest) d._haulCarrying.harvest = { ...best.harvest };
    if (distance <= TILE_SIZE * 2) deliverCarriedGoods(game, d);
    d.stateText = '搬运归仓';
    return true;
  }
  if (!walkTo) return false;
  let progress=haulApproach.get(d);
  if (progress?.target!==best) {
    progress={target:best,minDist:bestDist,stall:0};
    haulApproach.set(d,progress);
  }
  walkTo(game,game.worlds.surface,d,best.x,best.y,Math.min(bestDist,(d.speed || 95)*dt));
  const gap=Math.hypot(d.x-best.x,d.y-best.y);
  if (gap+2 < progress.minDist) {
    progress.minDist=gap;
    progress.stall=0;
  } else progress.stall+=dt;
  if (progress.stall>1.6) {
    if (!blockedPiles.has(d)) blockedPiles.set(d,new WeakMap());
    blockedPiles.get(d).set(best,(best.age || 0)+14);
    haulApproach.delete(d);
    harvestClaims.delete(d);
    delete best._claimedBy;
    return false;
  }
  d.stateText = '拾取物资';
  return true;
}

// 到库和途中满仓分别处理，绝不丢弃尚未交付的部分。
export function deliverCarriedGoods(game, d) {
  const cargo = d._haulCarrying;
  if (!cargo || !Number.isSafeInteger(cargo.qty) || cargo.qty < 1 || !Object.hasOwn(ITEMS, cargo.itemId)) {
    d._haulCarrying = null;
    return false;
  }
  const take = Math.min(cargo.qty, storageRoom(game));
  if (take <= 0) return false;
  if (cargo.harvest) {
    if (!settleHarvest(game, cargo.itemId, take, cargo)) return false;
  } else if (game.addItem) game.addItem(cargo.itemId, take);
  else game.inv[cargo.itemId] = (game.inv[cargo.itemId] || 0) + take;
  cargo.qty -= take;
  const st = ensureCoreOverhaulState(game);
  st.stats.hauledDrops = (st.stats.hauledDrops || 0) + take;
  game.spawnFloat?.(d.x, d.y - 22, `入库 +${take} ${ITEMS[cargo.itemId].name}`, '#7dd3fc');
  if (cargo.qty > 0) return false;
  d._haulCarrying = null;
  return true;
}

// =========================================================================
// 3. 四维破境评估、执行与刷低阶怪衰减
// =========================================================================
function countSectBuildings(game, anyOfIds = null) {
  let total = 0;
  let matched = 0;
  const set = Array.isArray(anyOfIds) ? new Set(anyOfIds) : null;
  for (const w of [game?.worlds?.surface, game?.worlds?.cavern]) {
    if (!w) continue;
    const sx = Number.isFinite(w.spawnX) ? w.spawnX : 50;
    const sy = Number.isFinite(w.spawnY) ? w.spawnY : 50;
    const isFullContinent = (w.width || 0) >= 96 || !!w.isInfinite;
    const visit = (t) => {
      const b = t?.building;
      if (!isCompletedSectBuilding(b) || b.id === 'tomb_chest') return;
      if (!b.playerBuilt && w===game.worlds.cavern) {
        // 地宫入口的返程井和古墓火盆都有独立耐久。旧版自建矿井、篝火
        // 未写 playerBuilt，仍保留正常建筑耐久，不能按距出生点远近误删。
        if (b.id==='mine_shaft' && t.x===sx && t.y===sy && b.maxHp===999) return;
        if (b.id==='campfire') {
          if (b.maxHp===120 && t.x===sx && t.y===sy-2) return;
          if (b.maxHp===160 && t.y===w.dragonSpawn?.ty+4 && Math.abs(t.x-w.dragonSpawn.tx)===3) return;
          if (b.maxHp===140 && (w.tombChambers?.some?.(c=>t.y===c?.ty-1 && Math.abs(t.x-c.tx)===2) ||
              World.getTile(w,t.x+1,t.y+1,false)?.building?.id==='tomb_chest')) return;
        }
      } else if (isFullContinent && !b.playerBuilt) {
        const dist = Math.hypot((t.x ?? sx) - sx, (t.y ?? sy) - sy);
        if (dist > (w.wildernessStart ? 10 : 14)) return;
      }
      total += 1;
      if (set && set.has(b.id)) matched += 1;
    };
    if (typeof World.forEachBuildingTile === 'function' && w._buildingCoords) {
      World.forEachBuildingTile(w, visit);
    }
  }
  return { total, matched };
}

function getAvailableForReq(game, req) {
  if (req.id) {
    const have = accessibleUnits(game, req.id);
    return { have, need: req.qty, ok: have >= req.qty, chosenId: req.id };
  }
  if (Array.isArray(req.anyOf)) {
    let total = 0;
    let bestId = req.anyOf[0];
    let bestQty = -1;
    for (const id of req.anyOf) {
      const q = accessibleUnits(game, id);
      total += q;
      if (q > bestQty) {
        bestQty = q;
        bestId = id;
      }
    }
    return { have: total, need: req.qty, ok: total >= req.qty, chosenId: bestId };
  }
  return { have: 0, need: 0, ok: true, chosenId: null };
}

export function evaluateBreakthroughRequirements(game) {
  const p = game?.player;
  if (!p) return { ok: false, reason: 'no_player', pillars: [] };
  const realmIdx = Math.max(0, Math.floor(Number(p.realm) || 0));
  if (realmIdx >= REALMS.length - 1) {
    return { ok: false, reason: 'max_realm', realmIdx, pillars: [], missingText: '已达当前最高境界' };
  }
  const def = REALM_BREAKTHROUGH_DEFS[realmIdx];
  const curRealm = REALMS[realmIdx] || REALMS[0];
  const reqCult = def?.reqCult ?? curRealm.reqCult ?? 500;
  const curCult = Math.floor(Number(p.cult) || 0);

  const pillars = [];
  // 1) 修为门槛
  pillars.push({
    kind: 'cult',
    label: '境界修为',
    have: curCult,
    need: reqCult,
    ok: curCult >= reqCult,
    detail: `${curCult} / ${reqCult}`,
  });

  // 2) 丹药 / 灵膳 / 首领核心消耗
  for (const itemReq of (def?.items || [])) {
    const res = getAvailableForReq(game, itemReq);
    pillars.push({
      kind: 'item',
      req: itemReq,
      label: itemReq.label,
      have: res.have,
      need: res.need,
      ok: res.ok,
      detail: `${Math.min(res.have, res.need)} / ${res.need}`,
    });
  }

  // 3) 宗门基建门槛
  if (def?.building || (def?.minBuildings || 0) > 0) {
    const bStat = countSectBuildings(game, def?.building?.anyOf || null);
    if (def?.building) {
      pillars.push({
        kind: 'building',
        label: `宗门建筑：${def.building.label}`,
        have: bStat.matched,
        need: 1,
        ok: bStat.matched >= 1,
        detail: bStat.matched >= 1 ? '已建成' : '未建造',
      });
    }
    if ((def?.minBuildings || 0) > 0) {
      pillars.push({
        kind: 'building_count',
        label: `宗门规模（建筑 ≥ ${def.minBuildings} 座）`,
        have: bStat.total,
        need: def.minBuildings,
        ok: bStat.total >= def.minBuildings,
        detail: `${bStat.total} / ${def.minBuildings}`,
      });
    }
  }

  // 4) 宗门总底蕴（灵币+估值）
  if ((def?.minWealth || 0) > 0) {
    const wealth = Math.floor(Number(game?.colonySim?.wealth?.total) || Number(game?.inv?.credits) || 0);
    pillars.push({
      kind: 'wealth',
      label: `宗门底蕴估值 ≥ ${def.minWealth}`,
      have: wealth,
      need: def.minWealth,
      ok: wealth >= def.minWealth,
      detail: `${wealth} / ${def.minWealth}`,
    });
  }

  const missing = pillars.filter(x => !x.ok);
  return {
    ok: missing.length === 0,
    realmIdx,
    toName: def?.toName || REALMS[realmIdx + 1]?.name || '',
    unlockPrivilege: def?.unlockPrivilege || '',
    flavor: def?.flavor || '',
    reqCult,
    curCult,
    pillars,
    missing,
    missingText: missing.map(m => `${m.label}(${m.detail})`).join('；'),
  };
}

// 只传递掌门的库存和批次表，个人处方不会接触公库或改变世界。
export function spendPersonalGoods(game, cost) {
  if (!game?.inv || !cost) return false;
  const pairs = Object.entries(cost);
  if (!pairs.length || pairs.some(([id, n]) => !Object.hasOwn(ITEMS, id) ||
      !Number.isSafeInteger(n) || n < 1 || accessibleUnits(game, id) < n)) return false;
  const near = isPlayerNearStorage(game).ok;
  const before = pairs.map(([id]) => [id, game.inv[id], game.coreOverhaul?.pocket?.[id] || 0]);
  const wallet = { inv: game.inv, day: game.day || 1, farmEconomy: ensureEconomyState(game) };
  if (!exchangeStock(wallet, cost).ok) return false;
  if (!near) for (const [id, total, carried] of before) settleFieldSpend(game, id, total, carried);
  reconcilePocketAndStorage(game);
  game.syncBackpack?.();
  return true;
}

export function consumeBreakthroughItems(game, evalResult = null) {
  // 按当前境界重新报价，旧面板与连点不能重复突破。
  if (evalResult && (!evalResult.ok || evalResult.realmIdx !== game?.player?.realm)) return false;
  const ev = evaluateBreakthroughRequirements(game);
  if (!ev.ok) return false;
  const cost = {};
  for (const pil of ev.pillars) {
    if (pil.kind !== 'item' || !pil.req) continue;
    let remain = pil.req.qty;
    for (const id of pil.req.anyOf || [pil.req.id]) {
      const take = Math.min(remain, accessibleUnits(game, id) - (cost[id] || 0));
      if (take > 0) { cost[id] = (cost[id] || 0) + take; remain -= take; }
      if (!remain) break;
    }
    if (remain) return false;
  }
  return spendPersonalGoods(game, cost);
}

const RECOVERY = { hp:'气血', qi:'灵气', hunger:'饱食', sanity:'道心' };
export const isMedicine = id => hasMedicine(id) || Anatomy.isAnatomyMedicalItem(id);
export const quickMedicine = id => (ITEMS[id]?.cat === 'pill' || ITEMS[id]?.cat === 'med') && isMedicine(id);

// 同一份预览供药匣、背包、快捷栏和实际扣料使用。治疗需求与可否吸收新的修为分开判断。
export function medicineReadout(game,id) {
  if (!isMedicine(id) || !Object.hasOwn(ITEMS,id) || !game.player) return null;
  const p = game.player, def = ITEMS[id];
  const mult = game.consumableMultiplier?.() || 1;
  const plan = medicinePlan(game,id,mult);
  const targets = {}, effects = [];
  for (const [stat,name] of Object.entries(RECOVERY)) {
    if (!def[stat]) continue;
    const max = (stat === 'hp' ? p.maxHp : stat === 'qi' ? p.maxQi : 100) || 100;
    const value = p[stat] ?? max, raw = Math.round(def[stat]*mult);
    if (value < max) targets[stat] = Math.min(max,value+raw);
    effects.push(name+'+'+raw);
  }
  const trauma = Anatomy.isAnatomyMedicalItem(id) && (
    game.anatomy?.conditions?.some(c=>Anatomy.CONDITION_DEFS[c.id]?.treatments.includes(id)) ||
    Object.values(game.anatomy?.parts || {}).some(n=>n<100)
  );
  const cure = trauma || (def.cureBleed && p.bleeding>0) || (def.cureInfect && p.infected>0);
  const restore = !!cure || Object.keys(targets).length > 0;
  const blocked = p.downed || p.hp <= 0 ? '倒地无法服用' : plan?.accepted || restore ? ''
    : plan?.active ? '药力未化' : plan ? '本境修为已满' : '暂无伤势';
  const active = medicineStatus(game);
  const wait = active?.sec ? '约'+active.sec+'秒' : '收割、退敌或探路可化药';
  const status = blocked || (plan?.replace ? '换用强药' : plan?.accepted ? '服用行功' :
    plan?.active ? '仅回复，保留原药' : plan ? '本境已满，仅回复' : '立即施治');
  if (plan?.instant) effects.push('修为+'+Math.ceil(plan.instant));
  if (plan?.next) effects.push((plan.replace ? '替换为' : '行功再得')+Math.ceil(plan.next.left)+'修为');
  if (plan?.active) effects.push(ITEMS[plan.active.id].name+'余'+Math.ceil(plan.active.left)+' · '+wait);
  if (!plan && def.cureBleed) effects.push('止血');
  if (!plan && def.cureInfect) effects.push('解毒');
  return { status, blocked, targets, plan, description:effects.join(' · ') };
}

function takeMedicine(game,{id,realm,condition}) {
  const p = game.player;
  if (typeof id !== 'string' || !Object.hasOwn(ITEMS,id) || !isMedicine(id) || realm !== p?.realm)
    return {ok:false, reason:'state_changed'};
  if (accessibleUnits(game,id)<1) return {ok:false, reason:'insufficient_stock'};
  if (condition && (!Anatomy.CONDITION_DEFS[condition]?.treatments?.includes(id) ||
      !game.anatomy?.conditions?.some(c=>c.id===condition))) return {ok:false, reason:'state_changed'};
  const view = medicineReadout(game,id);
  if (!view || view.blocked) return {ok:false,reason:'not_needed',message:view?.blocked,detail:view?.description};
  // 伤势与基础回复可能同时存在。诊疗成功已扣过一份，只补足该药承诺的回复。
  const treatment = Anatomy.isAnatomyMedicalItem(id)
    ? Anatomy.treatCondition(game,id,condition,spendPersonalGoods) : null;
  if (treatment && !treatment.ok && treatment.reason!=='nothing_to_treat') return treatment;
  if (!treatment?.ok && !spendPersonalGoods(game,{[id]:1})) return {ok:false,reason:'insufficient_stock'};
  for (const [stat,target] of Object.entries(view.targets)) p[stat] = Math.max(p[stat] || 0,target);
  if (!condition || condition === 'bleeding') if (ITEMS[id].cureBleed) p.bleeding=0;
  if (!condition || condition === 'infection') if (ITEMS[id].cureInfect) p.infected=0;
  const plan = view.plan;
  if (plan) startMedicine(game,plan);
  const meal = applyMealCultBuff(game,id);
  return {ok:true,id, treated:!!treatment?.ok, status:view.status, instant:plan?.instant || 0,
    left:plan?.next?.left || 0, replace:!!plan?.replace, meal};
}

registerNetCommand('cultivation:medicine', {actorLocal:true,executeHost:takeMedicine});

registerNetCommand('cultivation:brew', {
  actorLocal: true,
  executeHost: (game, input) => prepareInfusion(game, input, spendPersonalGoods),
});
registerNetCommand('cultivation:advance', {
  actorLocal: true,
  executeHost: (game, { realm }) => realm === game.player?.realm ? game._advanceRealm() : { ok: false, reason: 'state_changed' },
});
registerNetCommand('factory:lubricate', {
  actorLocal: true,
  executeHost: (game, input) => refineIndustrialLubricant(game, { sourceId: input.sourceId }),
});

// 敌怪境界阶梯推算 + 跨阶刷怪收益衰减 + 灵膳/阵法修为倍率
export function inferEnemyTier(enemy) {
  if (!enemy) return 0;
  const type = enemy.typeId || enemy.type || '';
  const template = ENEMY_TYPES[type];
  if (enemy.isTitan || String(type).startsWith('titan_')) return 6;
  if (enemy.isBoss || template?.isBoss || String(type).startsWith('boss_')) {
    const hp = Number(enemy.maxHp) || 1000;
    if (hp >= 3500) return 5;
    if (hp >= 2000) return 4;
    return 3;
  }
  const hp = Number(template?.hp || enemy.maxHp) || 65;
  if (hp >= 420) return 3;
  if (hp >= 180) return 2;
  if (hp >= 95) return 1;
  return 0;
}

export function getCultivationSpeedBreakdown(game) {
  const st = ensureCoreOverhaulState(game);
  const mealMult = (st?.mealBuff && st.mealBuff.remainingSec > 0) ? (st.mealBuff.cultMult || 1.0) : 1.0;
  const bStat = countSectBuildings(game, ['spirit_pillar', 'alchemy_hall', 'academy', 'wonder_taiji']);
  let alchemy = false;
  if (game.cultivationPath?.medicine && game.player) {
    const world = game.worlds?.[game.activeLayer];
    alchemy = World.getRoomAtTile(world,game.player.x/TILE_SIZE,game.player.y/TILE_SIZE)?.specialty === 'alchemy';
  }
  const sectMult = 1 + Math.min(0.65, bStat.matched * 0.15);
  return {
    mealMult,
    sectMult,
    alchemy,
    totalMult: Number((mealMult * sectMult).toFixed(3)),
    mealBuff: (st?.mealBuff && st.mealBuff.remainingSec > 0) ? st.mealBuff : null,
  };
}

export function scaleCombatCultGain(game, enemy, rawCult) {
  const base = Math.max(0, Number(rawCult) || 0);
  if (base <= 0) return { gain: 0, mult: 1, diminished: false };
  const pRealm = Math.max(0, Math.floor(Number(game?.player?.realm) || 0));
  const eTier = inferEnemyTier(enemy);
  const gap = pRealm - eTier;
  let tierMult = 1.0;
  let diminished = false;
  if (gap < 0) tierMult = Math.min(1.45, 1.0 + Math.abs(gap) * 0.18);
  else if (gap === 1) tierMult = 0.65;
  else if (gap === 2) { tierMult = 0.28; diminished = true; }
  else if (gap >= 3) { tierMult = 0.10; diminished = true; }

  const { totalMult } = getCultivationSpeedBreakdown(game);
  const def = ENEMY_TYPES[enemy?.typeId || enemy?.type];
  const peak = enemy?.isBoss || enemy?.isTitan || def?.isBoss || eTier >= 4;
  // 高倍区间逐渐收敛，低阶怪的基础身份不受血月加血影响。
  const natural = Math.max(1, Number(def?.cult) || base);
  const rawMult = base / natural * totalMult;
  const bounded = rawMult <= 1.7 ? rawMult : 1.7 + 1.1 * Math.tanh((rawMult - 1.7) / 1.1);
  const ceiling = Math.max(5, REALMS[Math.min(6, pRealm)].reqCult * (peak ? 0.12 : 0.026));
  const gain = Math.max(1, Math.round(Math.min(ceiling, natural * tierMult * bounded * (peak ? 1 : 0.76))));
  return { gain, mult: Number((gain / base).toFixed(2)), diminished, enemyTier: eTier };
}

// =========================================================================
// 4. 作物四大刚需用途矩阵（灵膳修炼 / 炼丹破境 / 工业灵油 / 茶酒商贸）
// =========================================================================
export const CROP_PURPOSE_META = Object.freeze({
  sect_meal: Object.freeze({ id:'sect_meal', label:'伙房供餐', color:'#9ee4cb', desc:'入仓后由伙房按家常、守山或出征用途分发' }),
  cultivation_meal: Object.freeze({ id: 'cultivation_meal', label: '灵膳修炼', color: '#f59e0b', desc: '烹食后赋予长效修炼速度与采集效率倍率' }),
  breakthrough_herb: Object.freeze({ id: 'breakthrough_herb', label: '炼丹破境', color: '#38f9d7', desc: '炼制破境灵丹与回复真元的核心灵草' }),
  industrial_feed: Object.freeze({ id: 'industrial_feed', label: '工业织造', color: '#a78bfa', desc: '可提炼机械灵油(+30%自动化产速)与缝制储物袋' }),
  mood_trade: Object.freeze({ id: 'mood_trade', label: '茶酒商贸', color: '#69db7c', desc: '提振门人心情/道心并享高额商队溢价' }),
});

const INDUSTRIAL_FEED_IDS = new Set([
  'pine_tar', 'oak_resin', 'tree_sap', 'sun_flower', 'cyberwheat', 'golden_corn', 'green_bean',
  'maple_syrup', 'wild_truffle', 'wild_bamboo_shoot',
]);
const BREAKTHROUGH_HERB_IDS = new Set(['lingzhi', 'icelotus', 'bloodginseng', 'quantum_shroom', 'star_flower']);
const MEAL_CULT_BUFFS = Object.freeze({
  rice: { cultMult: 1.25, workMult: 1.12, sec: 240, name: '灵稻滋养' },
  spirit_meal: { cultMult: 1.50, workMult: 1.25, sec: 420, name: '灵膳悟道' },
  spirit_jerky: { cultMult: 1.38, workMult: 1.20, sec: 360, name: '灵脯固本' },
  pill_foundation: { cultMult: 1.65, workMult: 1.20, sec: 480, name: '筑基药力' },
  star_tea: { cultMult: 1.75, workMult: 1.30, sec: 480, name: '星辉悟道' },
  peach_elixir: { cultMult: 1.80, workMult: 1.30, sec: 540, name: '仙桃延寿' },
});

export function classifyItemPurpose(itemId) {
  if (!itemId) return null;
  if (Object.hasOwn(KITCHEN_MENU,itemId)) return CROP_PURPOSE_META.sect_meal;
  if (BREAKTHROUGH_HERB_IDS.has(itemId)) return CROP_PURPOSE_META.breakthrough_herb;
  if (INDUSTRIAL_FEED_IDS.has(itemId)) return CROP_PURPOSE_META.industrial_feed;
  if (MEAL_CULT_BUFFS[itemId]) return CROP_PURPOSE_META.cultivation_meal;
  const def = ITEMS[itemId];
  if (!def) return null;
  if (def.cat === 'pill') return CROP_PURPOSE_META.breakthrough_herb;
  if (def.cat === 'food' || def.cat === 'dish') {
    if ((def.sanity || 0) >= 20 || /酒|茶|酿|蜜|芝士|果酱/.test(def.name || '')) {
      return CROP_PURPOSE_META.mood_trade;
    }
    return CROP_PURPOSE_META.cultivation_meal;
  }
  if (def.cat === 'crop' || def.cat === 'forage') {
    if (/草|莲|芝|参|兰|菌/.test(def.name || '')) return CROP_PURPOSE_META.breakthrough_herb;
    if (/麻|棉|油|脂|胶|竹/.test(def.name || '')) return CROP_PURPOSE_META.industrial_feed;
    if (/茶|果|桃|葡|梅|瓜/.test(def.name || '')) return CROP_PURPOSE_META.mood_trade;
    return CROP_PURPOSE_META.cultivation_meal;
  }
  return null;
}

// 食用灵膳/熟食/丹茶时触发长效修炼+采伐倍率 Buff！
export function applyMealCultBuff(game, itemId) {
  if (Object.hasOwn(KITCHEN_MENU,itemId)) return null;
  const st = ensureCoreOverhaulState(game);
  const def = ITEMS[itemId];
  const dish = PASTORAL_DISH_BUFFS[itemId];
  let preset = MEAL_CULT_BUFFS[itemId];
  if (!preset && dish?.cultMult) {
    preset = { cultMult:dish.cultMult, workMult:1.15, sec:dish.durationSec, name:dish.name };
  } else if (!preset && def && (def.cat === 'food' || def.cat === 'dish' || cultivationUse(itemId)) && def.hunger >= 12) {
    preset = {
      cultMult: Number((1.22 + Math.min(0.45, def.hunger / 140)).toFixed(2)),
      workMult:1.15, sec:300, name:`${def.name}·食补`,
    };
  }
  if (!preset) return null;
  // 若已有更高倍率 Buff 仅延长时长，否则替换为更强灵膳
  const cur = st.mealBuff;
  if (cur && cur.remainingSec > 0 && cur.cultMult > preset.cultMult) {
    cur.remainingSec = Math.min(cur.maxSec, cur.remainingSec + Math.round(preset.sec * 0.5));
    return cur;
  }
  st.mealBuff = {
    id: itemId,
    name: preset.name,
    cultMult: preset.cultMult,
    workMult: preset.workMult,
    remainingSec: preset.sec,
    maxSec: preset.sec,
  };
  st.stats.mealsEatenForCult = (st.stats.mealsEatenForCult || 0) + 1;
  return st.mealBuff;
}

// 工业作物/树脂/油料一键提炼【机械灵油】：全宗门自动化产线速度 +30% 持续 180 秒！
export function refineIndustrialLubricant(game, opts = {}) {
  const st = ensureCoreOverhaulState(game);
  if (st.lubricantTimer >= 540) return { ok: false, reason: 'full' };
  const sources = [...INDUSTRIAL_FEED_IDS, 'coal', 'wood'];
  if (opts.sourceId && !sources.includes(opts.sourceId)) return { ok: false, reason: 'bad_feed' };
  const candidates = opts.sourceId ? [opts.sourceId] : sources;
  let chosen = null;
  let need = 4;
  for (const id of candidates) {
    const req = id === 'wood' ? 12 : (id === 'coal' ? 6 : 3);
    if (accessibleUnits(game, id) >= req) {
      chosen = id;
      need = req;
      break;
    }
  }
  if (!chosen) {
    if (!opts.silent) game.toast?.('缺少工业作物/树脂（3份）或灵炭（6份），无法提炼机械灵油！', 'warn');
    return { ok: false, reason: 'missing_feed' };
  }
  if (!spendPersonalGoods(game, { [chosen]: need })) return { ok: false, reason: 'missing_feed' };
  st.lubricantTimer = Math.min(540, (st.lubricantTimer || 0) + 180);
  st.stats.lubricantsCrafted = (st.stats.lubricantsCrafted || 0) + 1;
  if (!opts.silent) {
    const srcName = ITEMS[chosen]?.name || chosen;
    game.audio?.play?.('click');
    game.toast?.(`以【${srcName}×${need}】提炼机械灵油！全宗自动化产速 +30%（剩余 ${Math.round(st.lubricantTimer)}s）`, 'good');
  }
  game.ui?.updateHud?.();
  return { ok: true, sourceId: chosen, consumed: need, lubricantTimer: st.lubricantTimer };
}

export function getWorkSpeedMultiplier(game) {
  const st = ensureCoreOverhaulState(game);
  return (st?.mealBuff && st.mealBuff.remainingSec > 0) ? (st.mealBuff.workMult || 1.0) : 1.0;
}

export function getFactoryLubricantMultiplier(game) {
  const st = ensureCoreOverhaulState(game);
  return (st && st.lubricantTimer > 0) ? 1.30 : 1.0;
}

export function updateCoreOverhaul(game, dt) {
  if (!game || !(dt > 0)) return;
  const st = ensureCoreOverhaulState(game);
  tickPractice(game, dt, getCultivationSpeedBreakdown);
  if (game.hillSigils?.target) tickSigils(game,dt);
  if (st.mealBuff && st.mealBuff.remainingSec > 0) {
    st.mealBuff.remainingSec = Math.max(0, st.mealBuff.remainingSec - dt);
    if (st.mealBuff.remainingSec <= 0) st.mealBuff = null;
  }
  if (st.lubricantTimer > 0) {
    st.lubricantTimer = Math.max(0, st.lubricantTimer - dt);
  }
}

export function serializeCoreOverhaul(game) {
  reconcilePocketAndStorage(game);
  const st = ensureCoreOverhaulState(game);
  return {
    pouchTier: st.pouchTier,
    pocket: { ...st.pocket },
    stored: { ...st.stored },
    mealBuff: st.mealBuff ? { ...st.mealBuff } : null,
    lubricantTimer: Math.round(st.lubricantTimer || 0),
    stats: { ...st.stats },
  };
}

export function hydrateCoreOverhaul(game, saved) {
  game.coreOverhaul = null;
  const st = ensureCoreOverhaulState(game);
  if (!saved || typeof saved !== 'object') {
    packStartingSupplies(game);
    return st;
  }
  st.pouchTier = Number.isInteger(saved.pouchTier)
    ? Math.max(0, Math.min(POUCH_TIERS.length - 1, saved.pouchTier))
    : 0;
  st.pocket = Object.assign(Object.create(null), (saved.pocket && typeof saved.pocket === 'object') ? saved.pocket : {});
  st.stored = Object.assign(Object.create(null), (saved.stored && typeof saved.stored === 'object') ? saved.stored : {});
  st.mealBuff = (saved.mealBuff && typeof saved.mealBuff === 'object' && saved.mealBuff.remainingSec > 0)
    ? { ...saved.mealBuff }
    : null;
  st.lubricantTimer = Math.max(0, Number(saved.lubricantTimer) || 0);
  if (saved.stats && typeof saved.stats === 'object') {
    st.stats = { ...st.stats, ...saved.stats };
  }
  reconcilePocketAndStorage(game, true);
  return st;
}
