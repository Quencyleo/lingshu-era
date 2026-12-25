// 《灵枢纪元》v6.0.0 Milestone 1 —— 核心循环重铸引擎
// 1) 十小时指数修仙曲线 + 四维破境门槛（灵气/丹药/核心/宗门基建）+ 刷低阶怪衰减
// 2) 金丹御剑穿山越海（越山岩/水面/城墙）+ 化神肉身横渡虚空（零耗气/直赴轨道）
// 3) 真实个人行囊格位与负重上限（16→24→34→48格）+ 箱子/仓库容量 + 一键归仓 + 门人搬运地物
// 4) 作物四大刚需用途矩阵（灵膳修炼倍率 / 炼丹破境灵草 / 工业灵油润滑 / 茶酒士气商贸）

import { ITEMS, REALMS, BUILDINGS, TILE_SIZE } from './config.js';
import * as World from './world.js';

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
      Object.freeze({ anyOf: ['spirit_meal', 'cooked_meat', 'rice'], qty: 2, label: '灵膳 / 熟肉 / 灵稻 ×2' }),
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
    building: Object.freeze({ anyOf: ['campfire', 'alchemy_stove', 'alchemy_hall'], label: '篝火或炼丹炉' }),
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
    building: Object.freeze({ anyOf: ['alchemy_stove', 'alchemy_hall'], label: '炼丹炉或炼丹房' }),
    minBuildings: 4,
    minWealth: 0,
  }),
  Object.freeze({
    fromRealm: 3,
    toRealm: 4,
    toName: '金丹大道',
    reqCult: 14500,
    unlockPrivilege: '【御剑穿山越海】凌空飞越山岭、大河与高墙！',
    flavor: '结成大道金丹须镇杀强敌取其妖核，以宗门兴盛之势引动雷劫。',
    items: Object.freeze([
      Object.freeze({ id: 'pill_foundation', qty: 2, label: '筑基灵丹 ×2' }),
      Object.freeze({
        anyOf: ['boss_core_bronze', 'boss_core_frost', 'boss_core_magma', 'boss_core_void', 'realm_core'],
        qty: 1,
        label: '首领核心或秘境核心 ×1',
      }),
    ]),
    building: Object.freeze({ anyOf: ['alchemy_stove', 'alchemy_hall', 'grand_warehouse'], label: '宗门丹房或巨仓' }),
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
        anyOf: ['boss_core_bronze', 'boss_core_frost', 'boss_core_magma', 'boss_core_void', 'realm_core'],
        qty: 2,
        label: '首领或秘境核心 ×2',
      }),
    ]),
    building: Object.freeze({ anyOf: ['spirit_pillar', 'academy'], label: '灵脉阵柱或天工书院' }),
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
    building: Object.freeze({ anyOf: ['spirit_pillar', 'academy', 'spirit_reactor'], label: '灵脉阵柱 / 书院 / 反应堆' }),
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
    building: Object.freeze({ anyOf: ['spirit_reactor', 'wonder_taiji', 'wonder_stargate'], label: '灵能反应堆或宗门奇观' }),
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
    tier: 1, id: 'pouch_silk', name: '灵丝储物袋', maxSlots: 24, maxUnits: 480,
    cost: Object.freeze({ wood: 14, leather: 6, spirit_stone: 4 }),
    desc: '以兽皮与灵丝缝制的初阶储物袋，扩容至 24 格 / 480 件负重。',
  }),
  Object.freeze({
    tier: 2, id: 'pouch_qiankun', name: '玄纹乾坤囊', maxSlots: 34, maxUnits: 1200,
    cost: Object.freeze({ iron: 16, leather: 12, spirit_stone: 14 }),
    desc: '铭刻缩地阵纹的乾坤法囊，扩容至 34 格 / 1,200 件负重。',
  }),
  Object.freeze({
    tier: 3, id: 'pouch_xumi', name: '太虚须弥戒', maxSlots: 48, maxUnits: 3600,
    cost: Object.freeze({ chip: 6, spirit_stone: 36, realm_core: 1 }),
    desc: '内蕴洞天芥子的高阶须弥戒，扩容至 48 格 / 3,600 件负重，并支持全图远程一键归仓！',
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

// 同步双账本守恒：确保 pocket[id] + stored[id] === Math.floor(game.inv[id] || 0)
export function reconcilePocketAndStorage(game) {
  if (!game?.inv) return;
  const st = ensureCoreOverhaulState(game);
  const pouch = getPouchDef(game);
  const seen = new Set([
    ...Object.keys(game.inv),
    ...Object.keys(st.pocket),
    ...Object.keys(st.stored),
  ]);

  let curSlots = 0;
  let curUnits = 0;
  // 先统计当前合法 pocket 占用
  for (const id of Object.keys(st.pocket)) {
    if (isWeightlessItem(id)) {
      delete st.pocket[id];
      continue;
    }
    const invQty = Math.max(0, Math.floor(Number(game.inv[id]) || 0));
    const pQty = Math.max(0, Math.min(invQty, Math.floor(Number(st.pocket[id]) || 0)));
    if (pQty > 0) {
      st.pocket[id] = pQty;
      curSlots += 1;
      curUnits += pQty;
    } else {
      delete st.pocket[id];
    }
  }

  for (const id of seen) {
    if (isWeightlessItem(id)) {
      delete st.pocket[id];
      delete st.stored[id];
      continue;
    }
    const invQty = Math.max(0, Math.floor(Number(game.inv[id]) || 0));
    const pQty = Math.max(0, Math.floor(Number(st.pocket[id]) || 0));
    if (invQty <= 0) {
      delete st.pocket[id];
      delete st.stored[id];
      continue;
    }
    if (pQty > invQty) {
      curUnits -= (pQty - invQty);
      st.pocket[id] = invQty;
      delete st.stored[id];
      continue;
    }
    const sQty = Math.max(0, Math.floor(Number(st.stored[id]) || 0));
    const sum = pQty + sQty;
    if (sum === invQty) {
      if (sQty <= 0) delete st.stored[id];
      continue;
    }
    if (sum < invQty) {
      // 新增量（例如开局营地补给、自动化产线、门人采集、读旧档）：
      // 随身轻便补给（少量口粮/丹药/种子/弹药）按需补入行囊（不超 50% 上限），大宗建材/矿木与超出部分自然归入营地仓储！
      let delta = invQty - sum;
      const def = ITEMS[id];
      const isFieldEssential = def && (def.cat === 'food' || def.cat === 'pill' || def.cat === 'seed' || def.cat === 'ammo');
      const softSlotCap = Math.max(6, Math.floor(pouch.maxSlots * 0.45));
      const softUnitCap = Math.max(48, Math.floor(pouch.maxUnits * 0.35));
      if (isFieldEssential && sQty === 0 && (pQty > 0 || curSlots < softSlotCap) && curUnits < softUnitCap) {
        const take = Math.min(delta, 12, softUnitCap - curUnits);
        if (take > 0) {
          if (pQty === 0) curSlots += 1;
          st.pocket[id] = pQty + take;
          curUnits += take;
          delta -= take;
        }
      }
      if (delta > 0) {
        st.stored[id] = sQty + delta;
      }
    } else {
      // 消耗量：优先扣仓库再扣行囊（符合“近基建优先耗大仓，保留随身干粮”习惯）
      let needCut = sum - invQty;
      const cutStored = Math.min(sQty, needCut);
      const nextStored = sQty - cutStored;
      if (nextStored > 0) st.stored[id] = nextStored;
      else delete st.stored[id];
      needCut -= cutStored;
      if (needCut > 0) {
        const nextPocket = Math.max(0, pQty - needCut);
        curUnits -= (pQty - nextPocket);
        if (nextPocket > 0) st.pocket[id] = nextPocket;
        else {
          delete st.pocket[id];
          curSlots = Math.max(0, curSlots - 1);
        }
      }
    }
  }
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
  const slotRatio = usedSlots / Math.max(1, pouchDef.maxSlots);
  const unitRatio = usedUnits / Math.max(1, pouchDef.maxUnits);
  return {
    usedSlots,
    maxSlots: pouchDef.maxSlots,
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
  const st = ensureCoreOverhaulState(game);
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
      if (!b || b.blueprint || b.hostile) return;
      const bonus = STORAGE_BUILDING_CAP[b.id];
      if (!bonus) return;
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
  for (const [id, raw] of Object.entries(st.stored)) {
    if (isWeightlessItem(id)) continue;
    const qty = Math.floor(Number(raw) || 0);
    if (qty > 0) {
      usedUnits += qty;
      uniqueTypes += 1;
    }
  }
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
export function receiveToPocket(game, itemId, qty = 1) {
  const check = canPocketAccept(game, itemId, qty);
  if (check.acceptedQty <= 0) return check;
  const st = ensureCoreOverhaulState(game);
  if (typeof game.addItem === 'function') {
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

// 查找玩家附近是否有已建储物设施（储物箱/大仓/枢纽/宗门大殿/篝火）
export function isPlayerNearStorage(game, maxDistTiles = 28) {
  const st = ensureCoreOverhaulState(game);
  if (st && st.pouchTier >= 3) return { ok: true, remote: true, distTiles: 0 };
  const p = game?.player;
  const w = game?.getCurrentWorld?.() || game?.worlds?.surface;
  if (!p || !w) return { ok: true, remote: false, distTiles: 0 };
  const ptx = p.x / TILE_SIZE;
  const pty = p.y / TILE_SIZE;
  const sx = Number.isFinite(w.spawnX) ? w.spawnX : 44;
  const sy = Number.isFinite(w.spawnY) ? w.spawnY : 44;
  let best = Math.hypot(ptx - sx, pty - sy);
  const checkTile = (t) => {
    const b = t?.building;
    if (!b || b.blueprint || b.hostile) return;
    if (STORAGE_BUILDING_CAP[b.id] || b.id === 'campfire' || b.id === 'waystone') {
      const d = Math.hypot(ptx - t.x, pty - t.y);
      if (d < best) best = d;
    }
  };
  if (typeof World.forEachBuildingTile === 'function' && w._buildingCoords) {
    World.forEachBuildingTile(w, checkTile);
  }
  return { ok: best <= maxDistTiles, remote: false, distTiles: Math.round(best) };
}

// 一键归仓（Quick-Stack）：将个人行囊中的大宗建材、矿产、灵材与盈余作物移入宗门仓库
export function depositPocketToWarehouse(game, opts = {}) {
  if (!game?.inv) return { ok: false, movedUnits: 0, movedTypes: 0, reason: 'no_game' };
  const keepEssentials = opts.keepEssentials !== false;
  const near = isPlayerNearStorage(game, opts.maxDistTiles ?? 32);
  if (!near.ok && !opts.force) {
    if (!opts.silent) {
      game.toast?.(`距离储物箱/宗门仓库过远 (${near.distTiles} 格)，请回宗门或就地建【原木储物箱】再归仓！`, 'warn');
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
  const keepCats = new Set(['pill', 'scroll', 'ammo', 'boss']);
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

// 升级个人储物袋（粗布行囊 → 灵丝储物袋 → 玄纹乾坤囊 → 太虚须弥戒）
export function upgradePouchTier(game, opts = {}) {
  const st = ensureCoreOverhaulState(game);
  const next = POUCH_TIERS[st.pouchTier + 1];
  if (!next) {
    if (!opts.silent) game.toast?.('已拥有最高阶【太虚须弥戒】！', 'info');
    return { ok: false, reason: 'max_tier' };
  }
  if (!game.canAffordCost?.(next.cost)) {
    const miss = Object.entries(next.cost || {})
      .filter(([k, v]) => (game.inv?.[k] || 0) < v)
      .map(([k, v]) => `${ITEMS[k]?.name || k} ${Math.floor(game.inv?.[k] || 0)}/${v}`)
      .join('、');
    if (!opts.silent) game.toast?.(`升级【${next.name}】材料不足：缺 ${miss}`, 'warn');
    return { ok: false, reason: 'insufficient_cost', missing: miss };
  }
  game.consumeCost(next.cost);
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
export function tryDiscipleHaulGroundDrop(game, d, dt) {
  if (!game || !d || d.role === 'soldier' || d.drafted || d.hp <= 0) return false;
  if (game.activeLayer !== 'surface' || !Array.isArray(game.lootDrops) || game.lootDrops.length === 0) return false;
  const wh = getWarehouseCapacity(game);
  if (wh.usedUnits >= wh.maxUnits) return false;

  // 寻找地面停留超过 2.5 秒、非纯视觉、距离门人 <= 260px 的掉落物
  let best = null;
  let bestDist = 260;
  for (const drop of game.lootDrops) {
    if (!drop || drop.settled || drop.visualOnly || drop.magnetizing) continue;
    if ((drop.age || 0) < 2.5) continue;
    if (drop.layer && drop.layer !== 'surface') continue;
    if (isWeightlessItem(drop.itemId)) continue;
    if (drop._claimedBy && drop._claimedBy !== d.id) continue;
    const dist = Math.hypot(drop.x - d.x, drop.y - d.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = drop;
    }
  }
  if (!best) return false;
  best._claimedBy = d.id;

  if (bestDist <= 28) {
    const space = Math.max(0, wh.maxUnits - wh.usedUnits);
    const take = Math.min(Math.max(1, Math.floor(best.qty || 1)), space);
    if (take <= 0) {
      delete best._claimedBy;
      return false;
    }
    const st = ensureCoreOverhaulState(game);
    if (typeof game.addItem === 'function') game.addItem(best.itemId, take);
    else if (game.inv) game.inv[best.itemId] = (game.inv[best.itemId] || 0) + take;
    // 门人搬运直接归入 stored（不占玩家个人口袋！）
    const invNow = Math.max(0, Math.floor(Number(game.inv?.[best.itemId]) || 0));
    const pQty = Math.min(invNow, Math.floor(Number(st.pocket[best.itemId]) || 0));
    st.stored[best.itemId] = Math.max(0, invNow - pQty);
    st.stats.hauledDrops = (st.stats.hauledDrops || 0) + take;

    if (take >= best.qty) {
      best.settled = true;
      const idx = game.lootDrops.indexOf(best);
      if (idx >= 0) game.lootDrops.splice(idx, 1);
    } else {
      best.qty -= take;
      delete best._claimedBy;
    }
    const name = ITEMS[best.itemId]?.name || best.name || best.itemId;
    game.spawnFloat?.(d.x, d.y - 22, `搬运归仓 +${take} ${name}`, '#7dd3fc');
    d.stateText = '搬运归仓';
    return true;
  }

  // 走向掉落物
  const ang = Math.atan2(best.y - d.y, best.x - d.x);
  const spd = (d.speed || 95) * 1.05;
  d.x += Math.cos(ang) * spd * dt;
  d.y += Math.sin(ang) * spd * dt;
  d.facing = ang;
  d.walkAnim = (d.walkAnim || 0) + dt * 9;
  d.stateText = '搬运地物';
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
      if (!b || b.blueprint || b.hostile || b.ancient || b.id === 'tomb_chest') return;
      if (isFullContinent && !b.playerBuilt) {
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
  const inv = game?.inv || {};
  if (req.id) {
    const have = Math.floor(Number(inv[req.id]) || 0);
    return { have, need: req.qty, ok: have >= req.qty, chosenId: req.id };
  }
  if (Array.isArray(req.anyOf)) {
    let total = 0;
    let bestId = req.anyOf[0];
    let bestQty = -1;
    for (const id of req.anyOf) {
      const q = Math.floor(Number(inv[id]) || 0);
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

export function consumeBreakthroughItems(game, evalResult = null) {
  const ev = evalResult || evaluateBreakthroughRequirements(game);
  if (!ev.ok) return false;
  const inv = game?.inv;
  if (!inv) return false;
  for (const pil of ev.pillars) {
    if (pil.kind !== 'item' || !pil.req) continue;
    let remain = pil.req.qty;
    if (pil.req.id) {
      inv[pil.req.id] = Math.max(0, Math.floor(inv[pil.req.id] || 0) - remain);
    } else if (Array.isArray(pil.req.anyOf)) {
      for (const id of pil.req.anyOf) {
        if (remain <= 0) break;
        const have = Math.floor(inv[id] || 0);
        if (have <= 0) continue;
        const take = Math.min(have, remain);
        inv[id] = have - take;
        remain -= take;
      }
    }
  }
  reconcilePocketAndStorage(game);
  game.syncBackpack?.();
  return true;
}

// 敌怪境界阶梯推算 + 跨阶刷怪收益衰减 + 灵膳/阵法修为倍率
export function inferEnemyTier(enemy) {
  if (!enemy) return 0;
  if (enemy.isTitan || String(enemy.type || '').startsWith('titan_')) return 6;
  if (enemy.isBoss || String(enemy.type || '').startsWith('boss_')) {
    const hp = Number(enemy.maxHp) || 1000;
    if (hp >= 3500) return 5;
    if (hp >= 2000) return 4;
    return 3;
  }
  const hp = Number(enemy.maxHp) || 65;
  if (hp >= 420) return 3;
  if (hp >= 180) return 2;
  if (hp >= 95) return 1;
  return 0;
}

export function getCultivationSpeedBreakdown(game) {
  const st = ensureCoreOverhaulState(game);
  const mealMult = (st?.mealBuff && st.mealBuff.remainingSec > 0) ? (st.mealBuff.cultMult || 1.0) : 1.0;
  const bStat = countSectBuildings(game, ['spirit_pillar', 'alchemy_hall', 'academy', 'wonder_taiji']);
  const sectMult = 1 + Math.min(0.65, bStat.matched * 0.15);
  return {
    mealMult,
    sectMult,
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
  const gain = Math.max(1, Math.round(base * tierMult * totalMult));
  return { gain, mult: Number((tierMult * totalMult).toFixed(2)), diminished, enemyTier: eTier };
}

// =========================================================================
// 4. 作物四大刚需用途矩阵（灵膳修炼 / 炼丹破境 / 工业灵油 / 茶酒商贸）
// =========================================================================
export const CROP_PURPOSE_META = Object.freeze({
  cultivation_meal: Object.freeze({ id: 'cultivation_meal', label: '灵膳修炼', color: '#f59e0b', desc: '烹食后赋予长效修炼速度与采集效率倍率' }),
  breakthrough_herb: Object.freeze({ id: 'breakthrough_herb', label: '炼丹破境', color: '#38f9d7', desc: '炼制破境灵丹与回复真元的核心灵草' }),
  industrial_feed: Object.freeze({ id: 'industrial_feed', label: '工业织造', color: '#a78bfa', desc: '可提炼机械灵油(+30%自动化产速)与缝制储物袋' }),
  mood_trade: Object.freeze({ id: 'mood_trade', label: '茶酒商贸', color: '#69db7c', desc: '提振门人心情/道心并享高额商队溢价' }),
});

const INDUSTRIAL_FEED_IDS = new Set([
  'bamboo_shoot', 'pine_resin', 'oak_resin', 'maple_syrup', 'wild_truffle',
  'cotton', 'flax', 'hemp', 'soybean', 'sunflower', 'oil_seed', 'sugar_cane',
]);
const BREAKTHROUGH_HERB_IDS = new Set([
  'lingzhi', 'icelotus', 'bloodginseng', 'quantum_shroom', 'fire_lotus',
  'star_orchid', 'moon_blossom', 'thunder_herb', 'frost_berry', 'void_lotus',
]);
const MEAL_CULT_BUFFS = Object.freeze({
  rice: { cultMult: 1.25, workMult: 1.12, sec: 240, name: '灵稻滋养' },
  cooked_meat: { cultMult: 1.30, workMult: 1.18, sec: 300, name: '炙肉壮气' },
  spirit_meal: { cultMult: 1.50, workMult: 1.25, sec: 420, name: '灵膳悟道' },
  spirit_jerky: { cultMult: 1.38, workMult: 1.20, sec: 360, name: '灵脯固本' },
  pill_foundation: { cultMult: 1.65, workMult: 1.20, sec: 480, name: '筑基药力' },
  star_tea: { cultMult: 1.75, workMult: 1.30, sec: 480, name: '星辉悟道' },
  peach_elixir: { cultMult: 1.80, workMult: 1.30, sec: 540, name: '仙桃延寿' },
});

export function classifyItemPurpose(itemId) {
  if (!itemId) return null;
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
  const st = ensureCoreOverhaulState(game);
  const def = ITEMS[itemId];
  const preset = MEAL_CULT_BUFFS[itemId] || (
    def && (def.cat === 'food' || def.cat === 'dish') && (def.hunger || 0) >= 12
      ? {
          cultMult: Number((1.22 + Math.min(0.45, (def.hunger || 15) / 140)).toFixed(2)),
          workMult: 1.15,
          sec: 300,
          name: `${def.name}·食补`,
        }
      : null
  );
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
  const inv = game?.inv || {};
  const candidates = [...INDUSTRIAL_FEED_IDS, 'coal', 'wood'];
  let chosen = null;
  let need = 4;
  for (const id of candidates) {
    const req = id === 'wood' ? 12 : (id === 'coal' ? 6 : 3);
    if (Math.floor(inv[id] || 0) >= req) {
      chosen = id;
      need = req;
      break;
    }
  }
  if (!chosen) {
    if (!opts.silent) game.toast?.('缺少工业作物/树脂（3份）或灵炭（6份），无法提炼机械灵油！', 'warn');
    return { ok: false, reason: 'missing_feed' };
  }
  inv[chosen] -= need;
  reconcilePocketAndStorage(game);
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
  const st = ensureCoreOverhaulState(game);
  if (!saved || typeof saved !== 'object') {
    reconcilePocketAndStorage(game);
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
  reconcilePocketAndStorage(game);
  return st;
}
