import { orbitSprite } from './orbitArt.js';
import * as SpaceOps from './spaceOperations.js';
import * as Front from './spaceFront.js';
import * as Fleet from './spaceFleet.js';
import { drawFittedHull, fleetSprite } from './spaceFleetArt.js';
import { frontSprite } from './spaceFrontArt.js';
import { reconcilePocketAndStorage, storedUnits } from './coreOverhaul.js';
import { shipArt } from './portArt.js';
// 星舰归属掌门，造舰材料、星港与舰籍随个人存档。地表设施沿用房主世界。
import { ITEMS, SURFACE_AEROSPACE_BUILDINGS } from './config.js';
import * as CoreRegistry from './coreRegistry.js';
import * as SaveMigrator from './saveMigrator.js';

export { SURFACE_AEROSPACE_BUILDINGS };

export const STARSHIP_BLUEPRINTS = Object.freeze({
  swift_corvette: {
    id: 'swift_corvette',
    name: '青鸾级轻型护卫舰',
    role: '高速护航 · 双联脉冲炮',
    tier: 1,
    hull: 420,
    shield: 240,
    dps: 38,
    cargoBonus: 20,
    miningMult: 1.0,
    color: '#38f9d7',
    accent: '#bae6fd',
    surfaceCost: { iron: 24, copper: 14, spirit_stone: 8 },
    orbitalCost: { iron: 18, copper: 10, spirit_stone: 6 },
    buyCredits: 1540,
    desc: '灵巧迅猛的仙舟制式护卫舰，配备双联青冥脉冲炮，适合早期护航与清剿碎星带海盗。',
  },
  mining_barge: {
    id: 'mining_barge',
    name: '玄武级碎星采矿船',
    role: '工业采掘 · 矿石产量 +100%',
    tier: 1,
    hull: 680,
    shield: 320,
    dps: 28,
    cargoBonus: 85,
    miningMult: 2.0,
    color: '#facc15',
    accent: '#fb923c',
    surfaceCost: { iron: 30, copper: 20, battery: 2, spirit_stone: 10 },
    orbitalCost: { iron: 22, copper: 15, battery: 2, spirit_stone: 8 },
    buyCredits: 2280,
    desc: '搭载高能碎岩激光与宽幅牵引光束的重型工程船，在【碎星富矿小行星带】采矿收益直接翻倍！',
  },
  torpedo_frigate: {
    id: 'torpedo_frigate',
    name: '赤霄级重雷驱逐舰',
    role: '破甲攻坚 · 追踪电浆鱼雷',
    tier: 2,
    hull: 760,
    shield: 460,
    dps: 72,
    cargoBonus: 30,
    miningMult: 1.0,
    color: '#fb923c',
    accent: '#fde047',
    surfaceCost: { iron: 42, copper: 24, chip: 6, battery: 3 },
    orbitalCost: { iron: 32, copper: 18, chip: 5, battery: 2 },
    buyCredits: 3120,
    desc: '赤炎重工舰船设计局名舰，侧舷六联发射管持续倾泻反舰电浆鱼雷，专破重甲巡洋舰与炮塔。',
  },
  sword_cruiser: {
    id: 'sword_cruiser',
    name: '太阿级飞剑巡洋舰',
    role: '剑阵制空 · 八柄星辰子剑',
    tier: 2,
    hull: 980,
    shield: 720,
    dps: 96,
    cargoBonus: 40,
    miningMult: 1.15,
    color: '#38bdf8',
    accent: '#e0f2fe',
    surfaceCost: { iron: 54, copper: 28, chip: 8, spirit_stone: 26 },
    orbitalCost: { iron: 40, copper: 21, chip: 6, spirit_stone: 20 },
    buyCredits: 4480,
    desc: '融合蜀山剑匣与电磁弹射导轨的主力巡洋舰，开战释放环绕剑阵绞杀一切逼近敌机。',
  },
  aegis_carrier: {
    id: 'aegis_carrier',
    name: '昆仑级天工航母',
    role: '舰队护盾 · 无人机蜂群母舰',
    tier: 3,
    hull: 1550,
    shield: 1200,
    dps: 125,
    cargoBonus: 90,
    miningMult: 1.25,
    color: '#a855f7',
    accent: '#38f9d7',
    surfaceCost: { iron: 76, copper: 44, chip: 14, battery: 8, spirit_stone: 36 },
    orbitalCost: { iron: 58, copper: 33, chip: 11, battery: 6, spirit_stone: 28 },
    buyCredits: 7680,
    desc: '大型双甲板星际母舰，旗舰护盾上限增加 360 点，作战时提供 4 个舰载机位。',
  },
  dreadnought_titan: {
    id: 'dreadnought_titan',
    name: '祝融级歼星无畏舰',
    role: '脊峰光矛 · 终极主力战列舰',
    tier: 3,
    hull: 2400,
    shield: 1650,
    dps: 195,
    cargoBonus: 60,
    miningMult: 1.0,
    color: '#ef4444',
    accent: '#facc15',
    surfaceCost: { iron: 110, copper: 60, chip: 20, battery: 10, mech_core: 2, spirit_stone: 55 },
    orbitalCost: { iron: 82, copper: 45, chip: 16, battery: 8, mech_core: 2, spirit_stone: 42 },
    buyCredits: 12800,
    desc: '贯通舰首的轴向聚变阳炎光矛配合浑厚玄钢装甲，一炮洞穿天外封锁主力舰阵！',
  },
});

export const SPACE_ZONES = Object.freeze({
  asteroid_belt: {
    id: 'asteroid_belt',
    name: '碎星富矿小行星带',
    subtitle: '独航 · 自由采矿 · C 控温钻井，抢采深层虚空晶',
    badge: '富矿采掘区',
    color: '#facc15',
    danger: 2,
    noTitan: true,
    desc: '单人航区。开火碎矿，按 H 带回现有货物。靠近金色钻井，按 C 耗 1 电池开钻，过热前再按 C 收钻。采矿船提高产量，通电天梯加快采出。',
  },
  derelict_graveyard: {
    id: 'derelict_graveyard',
    name: '古战舰残骸打捞坟场',
    subtitle: '独航 · 拾取轻型残骸 · C 挂缆拖回重型动力舱',
    badge: '残骸打捞区',
    color: '#38bdf8',
    danger: 3,
    noTitan: true,
    desc: '单人航区。靠近旧舰自动回收，首次可找回青鸾护卫舰。蓝色重舱需按 C 耗 2 铁锭挂缆，开火排雷或绕行，42 秒内拖到青色泊位。通电干船坞加长缆绳并多回收两块合金板。',
  },
  trade_starport: {
    id: 'trade_starport',
    name: '太虚中立自由贸易星港',
    subtitle: '独航 · 免费贸易接驳 · 进港可按 C 接护航委托',
    badge: '自由商港区',
    color: '#38f9d7',
    danger: 1,
    noTitan: true,
    desc: '单人航区。免费搭船，入港卖矿、修船或买舰。自备星舰或肉身横渡可按 C 押 80 币护航，跟随驳船并近身转盾。按时抵达退押另奖最多 360 币，毁船、超时或早退损失押金。',
  },
  blockade_fleet: {
    id: 'blockade_fleet',
    name: '天外封锁主力舰队',
    subtitle: '可组队 · 接管前哨，修复三站后保卫星港',
    badge: '主力决战区',
    color: '#f43f5e',
    danger: 4,
    noTitan: false,
    desc: '选线出航。瞄准敌站击毁，或由统帅按 C 驶近、再按 C 接管。击破泰坦后保留战果。化神可御剑穿敌。',
  },
});

const MAX_SHIPS = 24;

function shipSlot(game, id) {
  if (!game || !Object.hasOwn(STARSHIP_BLUEPRINTS, id)) return { ok: false, reason: 'invalid_blueprint' };
  if (ensureStarportState(game).fleet.length >= MAX_SHIPS) {
    game.toast?.('机库已满，现役上限为 24 艘。', 'warn');
    return { ok: false, reason: 'fleet_full' };
  }
  return null;
}

export function ensureStarportState(game) {
  if (!game || typeof game !== 'object') return null;
  if (!game.starportIndustry || typeof game.starportIndustry !== 'object') {
    game.starportIndustry = {
      v: 1,
      orbitalStarportLevel: 0, // 0: 未建, 1: 近地轨道锚站, 2: 零重力造船星港, 3: 武装星环母港
      fleet: [],               // [{ uid, blueprintId, name, origin: 'surface'|'orbital'|'purchased'|'salvaged', hp }]
      nextShipSeq: 1,
      activeDrydockBlueprint: 'swift_corvette',
      totalOresMinedInSpace: 0,
      totalWrecksSalvaged: 0,
    };
  }
  const st = game.starportIndustry;
  if (!Array.isArray(st.fleet)) st.fleet = [];
  if (!Number.isFinite(st.orbitalStarportLevel)) st.orbitalStarportLevel = 0;
  if (!Number.isFinite(st.nextShipSeq) || st.nextShipSeq < 1) st.nextShipSeq = st.fleet.length + 1;
  st.zonesVisited ??= {};
  if (!st.posts?.watch || !st.posts.route) st.posts=Front.packPosts(st.posts);
  if (!st.fieldOps?.drill || !st.fieldOps?.tow || !st.fieldOps?.escort) st.fieldOps = SpaceOps.packFlightRecords(st.fieldOps);
  return st;
}

export function scanSurfaceAerospaceFacilities(game) {
  const res = {
    shipyards: 0, poweredShipyards: 0,
    elevators: 0, poweredElevators: 0,
    dysonRelays: 0,
    firstShipyardTile: null,
    sites: [],
  };
  const sw = game?.worlds?.surface;
  if (!sw) return res;
  const visit = (t) => {
    const b = t?.building;
    if (!b || b.blueprint || b.isBlueprint || b.hostile || (b.hp !== undefined && b.hp <= 0)) return;
    // 旧档尚未计算电网时保留既有行为。明确断电的实体只供定位。
    const powered=b.powered !== false && b.opStatus !== 'no_power';
    if (Object.hasOwn(SURFACE_AEROSPACE_BUILDINGS, b.id) && Number.isInteger(t.x) && Number.isInteger(t.y)) {
      res.sites.push({ kind: b.id, tx: t.x + 1, ty: t.y + 1, width: 3, height: 3, powered });
    }
    if (b.id === 'surface_shipyard') {
      res.shipyards++;
      if (powered) res.poweredShipyards++;
      if (!res.firstShipyardTile) res.firstShipyardTile = t;
    } else if (b.id === 'orbital_elevator_base') {
      res.elevators++;
      if (powered) res.poweredElevators++;
    } else if (b.id === 'planetary_dyson_relay') {
      res.dysonRelays++;
    }
  };
  if (sw._buildingCoords instanceof Set && sw._buildingCoords.size > 0) {
    for (const key of sw._buildingCoords) {
      const [tx, ty] = String(key).split(',').map(Number);
      // Infinite worlds keep a flat row-major array in each 16-tile chunk.
      // The catalog is loaded by config, so this reader stays independent of world initialization.
      const side = 16;
      const cx = Math.floor(tx / side), cy = Math.floor(ty / side);
      const t = sw.isInfinite && sw.chunks instanceof Map
        ? sw.chunks.get(cx + ',' + cy)?.tiles?.[(ty - cy * side) * side + tx - cx * side]
        : sw.tiles?.[ty]?.[tx];
      if (t) visit(t);
    }
  } else if (Array.isArray(sw.tiles)) {
    for (const row of sw.tiles) if (row) for (const t of row) visit(t);
  }
  return res;
}

function canAffordMap(inv, cost) {
  for (const [k, need] of Object.entries(cost || {})) {
    if (inventoryUnits(inv, k) < need) return false;
  }
  return true;
}

function deductCostMap(inv, cost) {
  for (const [k, need] of Object.entries(cost || {})) {
    inv[k] = Math.max(0, Number(inv[k]) - need);
  }
}

function formatCostShort(cost, itemsCatalog) {
  return Object.entries(cost || {})
    .map(([k, v]) => `${itemsCatalog?.[k]?.name || k}×${v}`)
    .join(' · ');
}

// 报价只读，按物品图鉴基价比较每艘耗材。地表行情和一次性设施开支另计。
function materialValue(cost) {
  return Object.entries(cost).reduce((sum, [id, n]) => sum + ITEMS[id].price * n, 0);
}

function inventoryUnits(inv, id) {
  const quantity = Math.floor(Number(inv?.[id]));
  return Number.isSafeInteger(quantity) ? Math.max(0, quantity) : 0;
}

function missingMaterials(inv, cost) {
  const missing = {};
  for (const [id, n] of Object.entries(cost)) {
    const deficit = n - inventoryUnits(inv, id);
    if (deficit > 0) missing[id] = deficit;
  }
  return formatCostShort(missing, ITEMS);
}

function minPortLevel(bp) {
  return bp.tier >= 3 ? 2 : 1;
}

function escortBenefits(bp) {
  return { hull: Math.round(bp.hull * 0.25), shield: Math.round(bp.shield * 0.30) };
}

export function getShipQuote(game, blueprintId, facilities = scanSurfaceAerospaceFacilities(game)) {
  if (!Object.hasOwn(STARSHIP_BLUEPRINTS, blueprintId)) return null;
  const bp = STARSHIP_BLUEPRINTS[blueprintId];
  const price = bp.buyCredits;
  const shortfall = Math.max(0, price - inventoryUnits(game?.inv, 'credits'));
  const full = (game?.starportIndustry?.fleet?.length || 0) >= MAX_SHIPS;
  const port = game?.starportIndustry?.orbitalStarportLevel || 0;
  const level = minPortLevel(bp);
  const surfaceValue = materialValue(bp.surfaceCost);
  const orbitalValue = materialValue(bp.orbitalCost);
  const surfaceMissing = missingMaterials(game?.inv, bp.surfaceCost);
  const orbitalMissing = missingMaterials(game?.inv, bp.orbitalCost);
  const shipyard = (facilities?.poweredShipyards ?? facilities?.shipyards) > 0;
  const forgeHint = (facility, missing, cost, value) => [
    facility, missing ? '还缺 ' + missing : '材料齐备', '配方 ' + formatCostShort(cost, ITEMS),
    '耗材折合 ' + value + ' 币，较直购省 ' + (price - value) + ' 币（按基价，不含设施）',
  ].join('\n');
  const benefits = escortBenefits(bp);
  const detail = ['火力 ' + bp.dps, '货舱 +' + bp.cargoBonus,
    '旗舰舰体 +' + benefits.hull, '护盾 +' + benefits.shield];
  if (bp.miningMult > 1) detail.push('采矿 ×' + bp.miningMult + '（取最高）');
  if (bp.id === 'aegis_carrier') detail.push('舰载机位 +4');
  const payment = full ? '机库已满' : shortfall ? '还差 ' + shortfall + ' 币' : '可立即购入';
  const dev = !!game?._devGodMode;
  return {
    price, shortfall, surfaceValue, orbitalValue, full,
    canBuy: !full && (dev || !shortfall),
    canSurface: !full && (dev || (shipyard && !surfaceMissing)),
    canOrbital: !full && (dev || (port >= level && !orbitalMissing)),
    surfaceHint: forgeHint(full ? '机库已满' : shipyard ? '地表干船坞就绪' : facilities?.shipyards ? '干船坞停电，需恢复 '+SURFACE_AEROSPACE_BUILDINGS.surface_shipyard.powerUse+' 点供电' : '需建造地表干船坞',
      surfaceMissing, bp.surfaceCost, surfaceValue),
    orbitalHint: forgeHint(full ? '机库已满' : port >= level ? '轨道船台就绪' : '需轨道星港 Lv.' + level,
      orbitalMissing, bp.orbitalCost, orbitalValue),
    buyHint: '直购 ' + price + ' 币 · ' + payment + '\n' + detail.join(' · '),
  };
}

function registerNewShip(game, blueprintId, origin = 'surface', customLabel = '') {
  const st = ensureStarportState(game);
  const bp = STARSHIP_BLUEPRINTS[blueprintId];
  if (!st || !bp) return null;
  if (shipSlot(game, blueprintId)) return null;
  while (st.fleet.some(ship => ship.uid === 'ship_' + st.nextShipSeq)) st.nextShipSeq++;
  const seq = st.nextShipSeq++;
  const ship = {
    uid: `ship_${seq}`,
    blueprintId: bp.id,
    name: customLabel || `${bp.name.split('级')[0]}#${seq}号舰`,
    classTitle: bp.name,
    integrity:bp.hull, fitted:[], mount:null,
    origin,
    hull: bp.hull,
    shield: bp.shield,
    dps: bp.dps,
  };
  st.fleet.push(ship);
  if (origin === 'purchased') st.totalPurchased = (st.totalPurchased || 0) + 1;
  if (origin === 'orbital' || origin === 'surface') st.totalManufactured = (st.totalManufactured || 0) + 1;
  // 同步把当前船坞展示舰型设为最新完工星舰，使地表 3×3 干船坞内直观呈现停泊舰体！
  st.activeDrydockBlueprint = bp.id;
  return ship;
}

// 途径一：地表【星舰建造干船坞】工业制造
export function manufactureShipOnSurface(game, blueprintId) {
  const bp = STARSHIP_BLUEPRINTS[blueprintId];
  const blocked = shipSlot(game, blueprintId);
  if (blocked) return blocked;
  const fac = scanSurfaceAerospaceFacilities(game);
  if (fac.shipyards <= 0 && !game._devGodMode) {
    game.toast?.('尚未在地表基地建造【星舰建造干船坞 (3×3)】！请先按 [B] 在营造菜单建造干船坞，或前往轨道星港/势力商港购舰。', 'warn');
    return { ok: false, reason: 'no_surface_shipyard' };
  }
  if (!fac.poweredShipyards && !game._devGodMode) {
    game.toast?.('地表干船坞停电。恢复 '+SURFACE_AEROSPACE_BUILDINGS.surface_shipyard.powerUse+' 点供电后再造舰，或改用轨道船台、商港直购。', 'warn');
    return {ok:false,reason:'no_power'};
  }
  if (!game._devGodMode && !canAffordMap(game.inv, bp.surfaceCost)) {
    game.toast?.(`地表制造【${bp.name}】还缺 ${missingMaterials(game.inv, bp.surfaceCost)}`, 'warn');
    return { ok: false, reason: 'insufficient_materials' };
  }
  if (!game._devGodMode) deductCostMap(game.inv, bp.surfaceCost);
  const ship = registerNewShip(game, blueprintId, 'surface');
  game.audio?.play?.('gong');
  game.toast?.(`地表干船坞总装下线！【${bp.name}】（${ship.name}）已编入本宗星际舰队！`, 'good');
  game.addLog?.(`天工造舰：地表星舰干船坞成功建造【${bp.name}】，现已停泊入列！`, 'gold');
  return { ok: true, ship };
}

// 升级近地轨道星港（Lv0 -> Lv1 -> Lv2 -> Lv3）
export function getOrbitalStarportUpgradeCost(level = 0, facilities = null) {
  const cost = [
    { iron: 26, copper: 16, spirit_stone: 14, credits: 280 },
    { iron: 40, chip: 8, battery: 4, credits: 520 },
    { iron: 60, chip: 14, battery: 8, spirit_stone: 30, credits: 900 },
  ][level];
  if (!cost) return null;
  if ((facilities?.poweredElevators ?? facilities?.elevators) > 0) {
    for (const id of Object.keys(cost)) cost[id] = Math.max(1, Math.round(cost[id] * 0.75));
  }
  return cost;
}

export function upgradeOrbitalStarport(game) {
  const st = ensureStarportState(game);
  if (!st) return { ok: false, reason: 'no_state' };
  if (st.orbitalStarportLevel >= 3) {
    game.toast?.('近地轨道星港已达最高阶【三级武装星环母港】！', 'info');
    return { ok: false, reason: 'max_level' };
  }
  const fac=scanSurfaceAerospaceFacilities(game);
  const actualCost = getOrbitalStarportUpgradeCost(st.orbitalStarportLevel,fac);
  if (!actualCost) return { ok: false, reason: 'invalid_level' };

  if (!game._devGodMode && !canAffordMap(game.inv, actualCost)) {
    game.toast?.(`${fac.elevators && !fac.poweredElevators ? '天梯停电，按原价施工。' : ''}扩建轨道星港还缺 ${missingMaterials(game.inv, actualCost)}`, 'warn');
    return { ok: false, reason: 'insufficient_materials', cost: actualCost };
  }
  if (!game._devGodMode) deductCostMap(game.inv, actualCost);
  st.orbitalStarportLevel += 1;
  const titles = ['未建', '一级近地轨道锚站', '二级零重力造船星港', '三级太虚武装星环母港'];
  game.audio?.play?.('gong');
  game.toast?.(`轨道工程竣工！本宗太空基地晋升为【${titles[st.orbitalStarportLevel]}】！`, 'good');
  game.addLog?.(`星港建设：近地轨道星港扩建至 Lv.${st.orbitalStarportLevel}（${titles[st.orbitalStarportLevel]}）！`, 'gold');
  return { ok: true, level: st.orbitalStarportLevel };
}

// 途径二：在【近地轨道星港】零重力组装星舰（省 25% 金属材料，无需占用地表空地！）
export function assembleShipInOrbitalStarport(game, blueprintId) {
  const st = ensureStarportState(game);
  const bp = STARSHIP_BLUEPRINTS[blueprintId];
  const blocked = shipSlot(game, blueprintId);
  if (blocked) return blocked;
  if (st.orbitalStarportLevel < 1 && !game._devGodMode) {
    game.toast?.('尚未在太空建设【近地轨道星港】！请先扩建一级轨道星港后再行轨道造舰。', 'warn');
    return { ok: false, reason: 'no_orbital_starport' };
  }
  if (st.orbitalStarportLevel < minPortLevel(bp) && !game._devGodMode) {
    game.toast?.(`组装重型主力舰【${bp.name}】需将轨道星港升至 Lv.2！`, 'warn');
    return { ok: false, reason: 'starport_level_low' };
  }
  if (!game._devGodMode && !canAffordMap(game.inv, bp.orbitalCost)) {
    game.toast?.(`轨道组装【${bp.name}】还缺 ${missingMaterials(game.inv, bp.orbitalCost)}`, 'warn');
    return { ok: false, reason: 'insufficient_materials' };
  }
  if (!game._devGodMode) deductCostMap(game.inv, bp.orbitalCost);
  const ship = registerNewShip(game, blueprintId, 'orbital');
  game.audio?.play?.('gong');
  game.toast?.(`轨道星港零重力船台完工！【${bp.name}】（${ship.name}）已在近地轨道入列！`, 'good');
  game.addLog?.(`轨道船台已组装【${bp.name}】，比地表少用 ${bp.surfaceCost.iron + bp.surfaceCost.copper - bp.orbitalCost.iron - bp.orbitalCost.copper} 件铁铜材料。`, 'gold');
  return { ok: true, ship };
}

// 途径三：向友好势力船厂或【太虚中立自由贸易星港】直接用灵石币购买现成星舰！
export function purchaseShipWithCredits(game, blueprintId, vendorName = '太虚中立星港商盟') {
  const bp = STARSHIP_BLUEPRINTS[blueprintId];
  const blocked = shipSlot(game, blueprintId);
  if (blocked) return blocked;
  const price = bp.buyCredits;
  const have = inventoryUnits(game.inv, 'credits');
  if (!game._devGodMode && have < price) {
    game.toast?.(`【${bp.name}】售价 ${price} 币，还差 ${price - have} 币。可免费搭船到商港出售原矿。`, 'warn');
    return { ok: false, reason: 'insufficient_credits', price, shortfall: price - have };
  }
  if (!game._devGodMode) game.inv.credits -= price;
  const ship = registerNewShip(game, blueprintId, 'purchased');
  game.audio?.play?.('coin');
  game.toast?.(`星舰采购交付！已斥资 ${price} 灵币自【${vendorName}】购入现成【${bp.name}】（${ship.name}）！`, 'good');
  game.addLog?.(`星际军购：自【${vendorName}】购入【${bp.name}】，即刻编入护航舰队！`, 'gold');
  return { ok: true, ship, price, spent: game._devGodMode ? 0 : price };
}

// 每次从面板、停泊环或商馆交易都走同一笔个人钱包事务。
export function refitShip(game, uid, service) {
  return CoreRegistry.dispatchNetCommand(game,'starport:order',{action:'service',uid,service});
}
export function shipServiceQuote(game,uid,service) {
  const st=ensureStarportState(game), ship=st.fleet.find(s=>s.uid===uid);
  if (!ship) return {reason:'missing_ship'};
  return Fleet.serviceQuote(ship,service,st,scanSurfaceAerospaceFacilities(game));
}

export function orderStarship(game, action, blueprintId) {
  return CoreRegistry.dispatchNetCommand(game, 'starport:order', { action, blueprintId });
}

CoreRegistry.registerNetCommand('starport:order', {
  actorLocal: true,
  executeHost(game, { action, blueprintId, uid, service }) {
    let res;
    if (action === 'surface') res = manufactureShipOnSurface(game, blueprintId);
    else if (action === 'orbital') res = assembleShipInOrbitalStarport(game, blueprintId);
    else if (action === 'buy') {
      if (game.spaceBattle?.active && !game.spaceBattle.tradeStation?.inDockRange) {
        return { ok: false, reason: 'not_docked' };
      }
      res = purchaseShipWithCredits(game, blueprintId);
      const sb=game.spaceBattle;
      if (res.ok && sb?.active && sb.tradeStation?.inDockRange && !sb.bodyFlight) {
        if (sb.fieldOp) sb.fieldOp.shuttle=false;
        if (Array.isArray(sb.allies)) deployEscort(sb, res.ship, sb.allies.length, sb.allies.length + 1);
      }
    }
    else if (action === 'upgrade') res = upgradeOrbitalStarport(game);
    else if (action === 'sell') res = sellDockedOre(game);
    else if (action === 'outfit') res = fitFlightRig(game,blueprintId);
    else if (action === 'service') {
      res=Fleet.serviceShip(game,ensureStarportState(game),scanSurfaceAerospaceFacilities(game),uid,service);
    }
    else if (action === 'plot' || action === 'restore_post') {
      if (game.isHost===false && !game.multiplayer?.connected) return {ok:false,reason:'host_only'};
      if (game.spaceBattle?.active) return {ok:false,reason:'in_flight'};
      const st=ensureStarportState(game);
      if (action==='plot') return Front.selectPost(st,blueprintId);
      const quote=Front.postQuote(st,blueprintId,scanSurfaceAerospaceFacilities(game));
      if (quote.reason) return {ok:false,reason:quote.reason};
      if (Object.entries(quote.cost).some(([id,n])=>storedUnits(game,id)<n)) return {ok:false,reason:'insufficient_materials'};
      deductCostMap(game.inv,quote.cost);
      st.posts[blueprintId].owned=st.posts[blueprintId].online=true;
      const def=Front.FRONTS[blueprintId];
      game.toast?.(def.name+' · '+def.project+'投产 · '+def.effect,'good');
      res={ok:true,cost:quote.cost};
    }
    else return { ok: false, reason: 'invalid_order' };
    if (res.ok) {
      if (game.coreOverhaul) reconcilePocketAndStorage(game);
      game.syncBackpack?.();
    }
    return res;
  },
}, { source: 'starportIndustry' });

export function getFleetSummary(game) {
  const st = ensureStarportState(game);
  const fac = scanSurfaceAerospaceFacilities(game);
  let cargoCapacity = 24;
  let totalHullBonus = 0;
  let totalShieldBonus = 0;
  let totalDps = 0;
  let miningMult = 1.0;
  const counts = {}, registered = {}, available = [], damaged = [];
  for (const s of (st?.fleet || [])) {
    const bp = STARSHIP_BLUEPRINTS[s.blueprintId];
    if (!bp) continue;
    registered[bp.id]=(registered[bp.id]||0)+1;
    const hp=Fleet.integrity(s,bp.hull);
    if (hp < bp.hull) damaged.push(s);
    if (hp<=0) continue;
    available.push(s);
    counts[bp.id] = (counts[bp.id] || 0) + 1;
    const bonus = escortBenefits(bp);
    totalHullBonus += bonus.hull;
    totalShieldBonus += bonus.shield;
    totalDps += bp.dps;
    cargoCapacity += bp.cargoBonus;
    if (bp.miningMult > miningMult) miningMult = bp.miningMult;
  }
  if (fac.dysonRelays > 0) {
    totalShieldBonus += fac.dysonRelays * 350;
  }
  if ((st?.orbitalStarportLevel || 0) > 0) {
    totalHullBonus += st.orbitalStarportLevel * 180;
    totalShieldBonus += st.orbitalStarportLevel * 160;
  }
  return {
    totalShips: available.length,
    available, registered, damaged,
    command:available.find(s=>s.uid===st?.commandUid)||null,
    orbitalStarportLevel: st?.orbitalStarportLevel || 0,
    facilities: fac,
    counts, cargoCapacity,
    totalHullBonus,
    totalShieldBonus,
    totalDps,
    miningMult,
    fleet: st?.fleet || [],
  };
}

// 绘制星舰高清像素缩略图 Canvas（供船坞 UI 与太空星港商店直接渲染真实飞船造型，绝非方框文字！）
export function drawStarshipBlueprintCanvas(blueprintId, w = 84, h = 48) {
  if (typeof document === 'undefined') return null;
  const source = shipArt(blueprintId);
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h * 2;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const scale = Math.min(c.width / 140, c.height / 92);
  const width = Math.round(source.width * scale), height = Math.round(source.height * scale);
  ctx.drawImage(source, Math.floor((c.width - width) / 2), Math.floor((c.height - height) / 2), width, height);
  return c;
}

// 四大非换皮深空实景航区启动与实时更新/渲染引擎（直接挂载进 spacebattle.js！）
// =========================================================================
export function hasSpaceTransport(game, zoneId) {
  const ship = game?.vehicles?.orbitalShip || game?.orbitalShip;
  return !!(zoneId === 'trade_starport' || game?._devGodMode ||
    game?.starportIndustry?.fleet?.length || ship?.stats?.isOperational || ship?.assembled || ship?.launched);
}

export function launchSpaceZone(game, zoneId, startSpaceBattleFn, entryMode = 'fleet') {
  const zone = SPACE_ZONES[zoneId];
  if (!game || !zone || typeof startSpaceBattleFn !== 'function') return null;
  const front=zoneId==='blockade_fleet' ? Front.frontPlan(ensureStarportState(game)) : null;
  const pseudoNode = {
    id: `zone_${zone.id}`,
    name: front?.name || zone.name,
    cosmicScale: 2,
    scaleIndex: 2,
    garrison: front?.garrison || 60,
    spaceZoneId: zone.id,
    isSpaceZone: true, entryMode,
  };
  return startSpaceBattleFn(game, pseudoNode, 2, { spaceZoneId: zone.id, entryMode });
}

const escortSpecs = {
  swift_corvette:    ['interceptor', 6.2, 450, 0.42, 310, 'pulse'],
  mining_barge:      ['frigate', 3.1, 420, 0.8, 165, 'drill'],
  torpedo_frigate:   ['frigate', 4.2, 720, 1.65, 226, 'torpedo'],
  sword_cruiser:     ['frigate', 5.2, 600, 2.4, 255, 'blades'],
  aegis_carrier:     ['cruiser', 2.8, 580, 1.2, 184, 'aegis'],
  dreadnought_titan: ['cruiser', 2, 890, 2.3, 156, 'lance'],
};

function deployEscort(sb, ship, index, count) {
  const bp = STARSHIP_BLUEPRINTS[ship?.blueprintId];
  if (!bp || !Fleet.integrity(ship,bp.hull) || sb.allies.some(a => a.shipId && a.shipId === ship.uid)) return;
  const ang = index * Math.PI * 2 / Math.max(1, count);
  const dist = 85 + (index % 3) * 34;
  const [kind, turn, range, baseFireCd, spd, payload] = escortSpecs[bp.id];
  sb.allies.push({
    kind, turn, range, baseFireCd, spd, payload, blueprintId: bp.id, shipId: ship.uid,
    orbitPhase: ang, orbitDir: index % 2 ? -1 : 1,
    x: (sb.flagship?.x ?? 700) + Math.cos(ang) * dist,
    y: (sb.flagship?.y ?? 700) + Math.sin(ang) * dist,
    vx: 0, vy: 0, angle: 0, alphaFlash: 0, hitFlash: 0,
    hp: bp.hull, maxHp: bp.hull, shield: bp.shield, maxShield: bp.shield,
    radius: bp.tier >= 3 ? 20 : 15, fireCd: 0.35 + (index % 5) * 0.12,
    dmg: Math.max(1, Math.round(bp.dps * baseFireCd * (sb.dmgScale || 1))),
    customName: ship.name, customColor: bp.color, isPlayerBuiltShip: true,
  });
  Fleet.readyEscort(sb,ship,sb.allies.at(-1));
}

const WRECK_LOOT = [
  { alloy_plate: 4, iron: 6 }, { chip: 5, void_crystal: 1 },
  { servo_motor: 3, copper: 6 }, { battery: 4, power_cell: 1 },
  { credits: 240, spirit_stone: 4 }, { mech_core: 1, chip: 2 },
  { battery: 3, alloy_plate: 3 }, { void_crystal: 2, spirit_stone: 4 },
  { war_gear: 2, ammo: 12 },
];

const ORE_BIDS = Object.freeze({ spirit_ore: 28, copper_ore: 14, iron_ore: 12 });
const EXPORT_PRIORITY = Object.keys(ORE_BIDS);

// 出航时按单价从高到低装货。进港后只能出售该航次装载且仍持有的原矿。
export function getStarportOreQuote(game, capacity = getFleetSummary(game).cargoCapacity, manifest = null) {
  const cargo = {};
  let units = 0, earned = 0;
  for (const id of EXPORT_PRIORITY) {
    const qty = Math.min(inventoryUnits(game?.inv, id), Math.floor(capacity) - units,
      manifest ? inventoryUnits(manifest, id) : Infinity);
    if (!(qty > 0)) continue;
    cargo[id] = qty;
    units += qty;
    earned += Math.round(qty * ORE_BIDS[id] * 1.45);
  }
  return { cargo, units, earned };
}

CoreRegistry.registerNetCommand('starport:field_action', {
  actorLocal:true,
  executeHost(game) {
    const result=SpaceOps.operate(game,game.spaceBattle,stow);
    if (result.mode) {
      if (game.coreOverhaul) reconcilePocketAndStorage(game);
      game.syncBackpack?.();
    }
    return result;
  },
}, {source:'starportIndustry'});

function fitFlightRig(game,zone) {
  if (game.spaceBattle?.active) return {ok:false,reason:'in_flight'};
  const st=ensureStarportState(game);
  const quote=SpaceOps.flightRigQuote(st,zone,scanSurfaceAerospaceFacilities(game));
  if (!quote || quote.reason) return {ok:false,reason:quote?.reason || 'unknown_rig'};
  if (Object.entries(quote.cost).some(([id,n])=>storedUnits(game,id)<n)) return {ok:false,reason:'insufficient_materials'};
  deductCostMap(game.inv,quote.cost);
  st.fieldOps[quote.mode].fitted=true;
  game.toast?.(quote.kit+'已装配。下次出航生效。','good');
  return {ok:true,mode:quote.mode,cost:quote.cost};
}

function sellDockedOre(game) {
  const sb = game.spaceBattle;
  if (!sb?.active || sb.spaceZoneId !== 'trade_starport' || !sb.tradeStation?.inDockRange) {
    return { ok: false, reason: 'not_docked' };
  }
  const { cargo, units, earned } = getStarportOreQuote(game, sb.cargoCapacity, sb.exportCargo || {});
  for (const [id, qty] of Object.entries(cargo)) {
    game.inv[id] -= qty;
    sb.exportCargo[id] -= qty;
  }
  if (earned > 0) game.inv.credits = (Number(game.inv.credits) || 0) + earned;
  return { ok: earned > 0, earned, units };
}

function cargoMass(loot) {
  let n = 0;
  for (const [id, qty] of Object.entries(loot)) if (id !== 'credits') n += qty;
  return n;
}

function stow(game, sb, loot) {
  const weight = cargoMass(loot);
  if (weight > sb.cargoCapacity - sb.cargoUsed - (sb.fieldOp?.reserve || 0)) {
    if (!sb.cargoWarned) game.toast?.('余舱不足，按 H 返航卸货。采矿船可扩充货舱。', 'warn');
    sb.cargoWarned = true;
    return false;
  }
  sb.cargoUsed += weight;
  for (const [id, qty] of Object.entries(loot)) sb.zoneLootBag[id] = (sb.zoneLootBag[id] || 0) + qty;
  return true;
}

// 返航后仓库优先，装不下的物资在落点形成实物。战损只保全一半，回收的船不扣除。
export function unloadSpaceCargo(game, sb, room, spill) {
  if (!sb?.zoneLootBag || sb.unloaded) return { delivered: 0, loose: 0, lost: 0 };
  SpaceOps.closeOperation(game,sb,stow);
  sb.unloaded = true;
  const excess = {};
  let delivered = 0, lost = 0;
  for (const [id, original] of Object.entries(sb.zoneLootBag)) {
    const qty = sb.flagship.hp > 0 ? original : Math.ceil(original / 2);
    lost += original - qty;
    const put = id === 'credits' ? qty : Math.min(room, qty);
    if (put > 0) game.addItem(id, put, { toWarehouse: true });
    if (id !== 'credits') {
      delivered += put;
      room -= put;
      if (qty > put) excess[id] = qty - put;
    }
  }
  const loose = cargoMass(excess);
  if (loose) spill(excess);
  return { delivered, loose, lost };
}

export function initSpaceZoneArena(game, sb, options = {}) {
  if (!game || !sb) return;
  const zoneId = options?.spaceZoneId || sb.targetNode?.spaceZoneId || null;
  const summary = options.fleet || getFleetSummary(game);
  sb.passenger=!!options.fromCoopInvite;
  sb.postSupport=Front.onlineSupport(ensureStarportState(game));
  if (sb.flagship && !sb.bodyFlight) {
    sb.flagship.maxHp += summary.totalHullBonus;
    sb.flagship.hp = sb.flagship.maxHp;
    sb.flagship.maxShield += summary.totalShieldBonus;
    sb.flagship.shield = sb.flagship.maxShield;
  }
  if (!sb.bodyFlight && !sb.passenger && Array.isArray(sb.allies)) {
    Fleet.takeCommand(sb,summary.command);
    const escorts=(summary.available || summary.fleet).filter(ship=>ship!==summary.command);
    escorts.forEach((ship,index)=>deployEscort(sb,ship,index,escorts.length));
  }

  if (!zoneId || !SPACE_ZONES[zoneId]) return;
  const zone = SPACE_ZONES[zoneId];
  sb.spaceZoneId = zoneId;
  sb.spaceZoneDef = zone;
  sb.zoneLootBag = {};
  sb.cargoCapacity = sb.bodyFlight ? 32 : summary.cargoCapacity;
  sb.cargoUsed = 0;
  sb.miningMult = sb.bodyFlight ? 1 : summary.miningMult;
  const ledger = ensureStarportState(game);
  ledger.zonesVisited[zoneId] = (ledger.zonesVisited[zoneId] || 0) + 1;
  if (zoneId==='blockade_fleet') Front.enterFront(sb,ledger);

  // 非主力决战区（小行星采矿带 / 残骸坟场 / 中立贸易星港）：彻底移除换皮泰坦 Boss 与虫洞刷怪海！
  if (zone.noTitan) {
    if (sb.boss) {
      sb.boss.hp = 0;
      sb.boss.shield = 0;
      sb.boss.spires = [];
      sb.boss.hiddenByZone = true;
    }
    sb.subTitan = null;
    sb.wormholes = [];
    sb.dimCannonPending = -1;
    sb.fleetOrder = 'escort';
    sb.enemies = [];
  }

  const cx = sb.flagship?.x || 820;
  const cy = sb.flagship?.y || 750;

  if (zoneId === 'asteroid_belt') {
    // 生成 28 颗可开火击碎的富矿小行星 + 零星碎星海盗巡逻艇
    sb.theme = { ...sb.theme, bgTop: '#0d1017', bgBot: '#1c150c' };
    sb.asteroids = [];
    const oreTypes = [
      { kind: 'iron', name: '富铁陨岩', itemId: 'iron_ore', qty: 5, col: '#94a3b8', coreCol: '#cbd5e1', hp: 150, r: 28 },
      { kind: 'copper', name: '赤铜星石', itemId: 'copper_ore', qty: 5, col: '#b45309', coreCol: '#fb923c', hp: 140, r: 25 },
      { kind: 'spirit', name: '纯灵晶核陨', itemId: 'spirit_stone', qty: 4, col: '#0284c7', coreCol: '#38f9d7', hp: 210, r: 30 },
      { kind: 'void', name: '紫微虚空晶陨', itemId: 'void_crystal', qty: 1, col: '#6b21a8', coreCol: '#e879f9', hp: 320, r: 34 },
    ];
    for (let i = 0; i < 28; i++) {
      const spec = oreTypes[i % 9 === 0 ? 3 : i % 3 === 0 ? 2 : i % 2 === 0 ? 0 : 1];
      const ang = (i / 28) * Math.PI * 2 + (i % 3) * 0.2;
      const dist = 170 + ((i * 97) % 680);
      sb.asteroids.push({
        id: `ast_${i}`,
        ...spec,
        maxHp: spec.hp,
        x: Math.max(120, Math.min(2280, cx + Math.cos(ang) * dist)),
        y: Math.max(120, Math.min(1380, cy + Math.sin(ang) * dist * 0.82)),
        vx: ((i % 5) - 2) * 8,
        vy: (((i * 3) % 5) - 2) * 7,
        rot: i * 0.7,
        rotSpd: ((i % 2 === 0 ? 1 : -1) * 0.35),
        hitFlash: 0,
      });
    }
    sb.orePickups = [];
    sb.pirateWaveCd = 9.0;
  } else if (zoneId === 'derelict_graveyard') {
    // 生成 9 具巨型上古折断星舰残骸与可近距牵引打捞的黑匣军火舱
    sb.theme = { ...sb.theme, bgTop: '#06131c', bgBot: '#0c1f2c' };
    sb.derelicts = [];
    const hullNames = [
      '上古青冥巡洋舰断舰', '旧世天工科考船黑匣', '折戟护卫舰完好船体',
      '太乙聚变动力舱残躯', '星商武装货轮金库舱', '南天无人母舰机库残骸',
      '墨家机关雷击舰残骸', '远古星门信标中继舱', '失落军团重火器货柜',
    ];
    for (let i = 0; i < 9; i++) {
      const ang = (i / 9) * Math.PI * 2 + 0.35;
      const dist = 210 + (i % 3) * 185;
      sb.derelicts.push({
        id: `wreck_${i}`,
        name: hullNames[i],
        x: Math.max(160, Math.min(2240, cx + Math.cos(ang) * dist)),
        y: Math.max(160, Math.min(1340, cy + Math.sin(ang) * dist * 0.8)),
        rot: (i * 0.85) % (Math.PI * 2),
        salvageProgress: 0,
        salvageNeeded: 1.5,
        salvaged: false,
        grantsShip: i === 2 && !ledger.recoveredCorvette && summary.totalShips < MAX_SHIPS,
        cargo: WRECK_LOOT[i],
        hullId: ['sword_cruiser', 'mining_barge', 'swift_corvette', 'dreadnought_titan',
          'mining_barge', 'aegis_carrier', 'torpedo_frigate', 'swift_corvette', 'dreadnought_titan'][i],
      });
    }
    sb.pirateWaveCd = 7.5;
  } else if (zoneId === 'trade_starport') {
    // 中央巨型旋转八角自由贸易星港（零敌对泰坦，飞近即可打开太空船坞商店直购飞船/卖矿/修船！）
    sb.theme = { ...sb.theme, bgTop: '#081426', bgBot: '#132742' };
    // 仅结算出港时装载的矿物，按价值优先配载，反复点交割不会遥取地面库存。
    sb.exportCargo = getStarportOreQuote(game, sb.cargoCapacity).cargo;
    sb.tradeStation = {
      name: '太虚星环自由贸易母港',
      x: cx + 310,
      y: cy,
      radius: 145,
      rot: 0,
      dockedModalOpen: false,
    };
  }
  SpaceOps.prepareOperation(game,sb,summary,hasSpaceTransport(game,null));
}

export function checkSpaceZoneProjectileHit(game, sb, proj) {
  if (sb?.spaceZoneId==='derelict_graveyard') return SpaceOps.hitMagnet(game,sb,proj);
  if (!sb || sb.spaceZoneId !== 'asteroid_belt' || !Array.isArray(sb.asteroids)) return false;
  const ast=Front.firstCollision(proj,sb.asteroids);
  if (!ast) return false;
  const i=sb.asteroids.indexOf(ast);
  ast.hp -= (proj.dmg || 28)*(proj.art==='drill'?1.8:1);
  ast.hitFlash = 0.14;
  if (ast.hp <= 0) {
    sb.asteroids.splice(i, 1);
    const mult = sb.miningMult || 1.0;
    const qty = Math.max(1, Math.round(ast.qty * mult));
    sb.orePickups = sb.orePickups || [];
    sb.orePickups.push({
      itemId: ast.itemId,
      qty,
      col: ast.coreCol,
      x: ast.x,
      y: ast.y,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
    });
    // 巨石碎裂为 2 块小铁矿石，采掘反馈极佳！
    if (ast.r >= 28 && sb.asteroids.length < 36) {
      for (let s = -1; s <= 1; s += 2) {
        sb.asteroids.push({
          id: `${ast.id}_sub_${s}`,
          kind: 'iron', name: '碎裂矿块', itemId: ast.itemId === 'void_crystal' ? 'spirit_stone' : ast.itemId,
          qty: Math.max(1, Math.floor(ast.qty * 0.5)),
          col: ast.col, coreCol: ast.coreCol,
          hp: 65, maxHp: 65, r: 16,
          x: ast.x + s * 18, y: ast.y - s * 12,
          vx: s * 28, vy: -s * 22, rot: 0, rotSpd: s * 0.9, hitFlash: 0,
        });
      }
    }
    game.audio?.play?.('cannon');
  }
  return true;
}

export function updateSpaceZoneObjects(game, sb, dt, damageFlagship) {
  if (!game || !sb || !sb.spaceZoneId) return;
  const f = sb.flagship;
  if (!f) return;
  SpaceOps.tickOperation(game,sb,dt,stow,damageFlagship);

  // 1) 小行星带旋转漂移、牵引光束自动吸矿入仓、海盗小队袭扰
  if (sb.spaceZoneId === 'asteroid_belt') {
    for (const ast of (sb.asteroids || [])) {
      ast.x += ast.vx * dt;
      ast.y += ast.vy * dt;
      ast.rot += ast.rotSpd * dt;
      if (ast.hitFlash > 0) ast.hitFlash = Math.max(0, ast.hitFlash - dt);
      if (ast.x < 90) ast.vx = Math.abs(ast.vx);
      if (ast.y < 90) ast.vy = Math.abs(ast.vy);
      if (ast.x > 3310) ast.vx = -Math.abs(ast.vx);
      if (ast.y > 2110) ast.vy = -Math.abs(ast.vy);
    }
    for (let i = (sb.orePickups || []).length - 1; i >= 0; i--) {
      const pk = sb.orePickups[i];
      const d = Math.hypot(f.x - pk.x, f.y - pk.y);
      if (d < (f.helm?.id==='mining_barge'?640:sb.miningMult > 1 ? 440 : 280)) {
        const pull = Math.min(d, 360 * dt);
        pk.x += ((f.x - pk.x) / Math.max(1, d)) * pull;
        pk.y += ((f.y - pk.y) / Math.max(1, d)) * pull;
      } else {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
      }
      if (d < 34) {
        const accepted = Math.max(0,Math.min(pk.qty, sb.cargoCapacity - sb.cargoUsed - (sb.fieldOp?.reserve || 0)));
        if (!accepted) {
          if (!sb.cargoWarned) game.toast?.('货舱已满，按 H 返航卸货。', 'warn');
          sb.cargoWarned = true;
          continue;
        }
        stow(game, sb, { [pk.itemId]: accepted });
        pk.qty -= accepted;
        if (!pk.qty) sb.orePickups.splice(i, 1);
        const st = ensureStarportState(game);
        if (st) st.totalOresMinedInSpace = (st.totalOresMinedInSpace || 0) + accepted;
        sb.floats?.push?.({ x: f.x, y: f.y - 26, text: `+${accepted} ${ITEMS?.[pk.itemId]?.name || pk.itemId}`, col: pk.col, life: 1.0, maxLife: 1.0 });
        game.audio?.play?.('coin');
      }
    }
  }

  // 2) 古战舰残骸打捞坟场：靠近 110px 自动投射打捞光束读条！
  if (sb.spaceZoneId === 'derelict_graveyard' && Array.isArray(sb.derelicts)) {
    for (const wr of sb.derelicts) {
      if (wr.salvaged) continue;
      const d = Math.hypot(f.x - wr.x, f.y - wr.y);
      if (d <= 115) {
        wr.salvageProgress = Math.min(wr.salvageNeeded, (wr.salvageProgress || 0) + dt);
        if (wr.salvageProgress >= wr.salvageNeeded) {
          const st = ensureStarportState(game);
          if (wr.grantsShip && !st.recoveredCorvette && st.fleet.length < MAX_SHIPS) {
            const recovered = registerNewShip(game, 'swift_corvette', 'salvaged', '古仙舟遗舰·青鸾');
            st.recoveredCorvette = true;
            if (!sb.bodyFlight) deployEscort(sb, recovered, sb.allies.length, sb.allies.length + 1);
            game.toast?.('牵引完成。古仙舟遗舰·青鸾加入编队。', 'good');
          } else {
            if (!stow(game, sb, wr.cargo)) continue;
            game.toast?.(wr.name + ' · ' + formatCostShort(wr.cargo, ITEMS), 'good');
          }
          wr.salvaged = true;
          st.totalWrecksSalvaged = (st.totalWrecksSalvaged || 0) + 1;
          game.audio?.play?.('gong');
        }
      } else if (wr.salvageProgress > 0) {
        wr.salvageProgress = Math.max(0, wr.salvageProgress - dt * 0.4);
      }
    }
  }

  // 3) 小行星带与残骸坟场周期刷新小股海盗/拾荒无人机（绝非无聊木桩，也绝不强制打泰坦）
  if ((sb.spaceZoneId === 'asteroid_belt' || sb.spaceZoneId === 'derelict_graveyard') && Array.isArray(sb.enemies)) {
    sb.pirateWaveCd = (sb.pirateWaveCd || 10) - dt;
    if (sb.pirateWaveCd <= 0 && sb.enemies.length < 6) {
      sb.pirateWaveCd = 13.5;
      for (let k = 0; k < 3; k++) {
        const ang = Math.random() * Math.PI * 2;
        const pirate = sb.spawnRaider?.(k === 0 ? 'corvette' : 'fighter', f.x + Math.cos(ang) * 520, f.y + Math.sin(ang) * 420);
        if (pirate) sb.enemies.push(pirate);
      }
    }
  }

  // 4) 太虚中立贸易星港旋转与靠近自动停泊条
  if (sb.spaceZoneId === 'trade_starport' && sb.tradeStation) {
    sb.tradeStation.rot += dt * 0.18;
    const dist = Math.hypot(f.x - sb.tradeStation.x, f.y - sb.tradeStation.y);
    sb.tradeStation.inDockRange = !SpaceOps.courierTarget(sb) && dist <= sb.tradeStation.radius + 75;
    if (sb.tradeStation.inDockRange) {
      f.hp = Math.min(f.maxHp, f.hp + f.maxHp * 0.15 * dt);
      f.shield = Math.min(f.maxShield, f.shield + f.maxShield * 0.25 * dt);
    }
    syncInSpaceTradeDockBar(game, sb);
  } else {
    removeInSpaceTradeDockBar();
  }
}

export function removeInSpaceTradeDockBar() {
  if (typeof document !== 'undefined') {
    document.getElementById('v6InSpaceStarportDock')?.remove();
  }
}

function syncInSpaceTradeDockBar(game, sb) {
  if (typeof document === 'undefined' || !sb?.tradeStation) return;
  let dock = document.getElementById('v6InSpaceStarportDock');
  if (!sb.active || sb.spaceZoneId !== 'trade_starport' || !sb.tradeStation.inDockRange) {
    if (dock) dock.remove();
    return;
  }
  if (!dock) {
    dock = document.createElement('div');
    dock.id = 'v6InSpaceStarportDock';
    dock.style.cssText = 'position:fixed;bottom:12px;left:50%;transform:translateX(-50%);z-index:46;width:min(860px,94vw);padding:10px 14px;background:linear-gradient(180deg,rgba(10,22,38,0.96),rgba(6,13,24,0.98));border:2px solid #38f9d7;border-radius:7px;box-shadow:0 10px 32px rgba(0,0,0,0.78);color:#e2e8f0;font-size:12px;';
    document.body.appendChild(dock);
    dock._lastCredits = -1;
    dock._lastFleetLen = -1;
  }
  const credits = inventoryUnits(game.inv, 'credits');
  const st = ensureStarportState(game);
  const fleetLen = st?.fleet?.length || 0;
  const offer = getStarportOreQuote(game, sb.cargoCapacity, sb.exportCargo || {});
  if (dock._lastCredits === credits && dock._lastFleetLen === fleetLen && dock._lastOffer === offer.earned) return;
  dock._lastOffer = offer.earned;
  dock._lastCredits = credits;
  dock._lastFleetLen = fleetLen;

  const buyList = Object.keys(STARSHIP_BLUEPRINTS);
  dock.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
      <div>
        <b style="color:#38f9d7;font-size:13.5px;">太虚星环自由贸易母港 · 太空船坞直购柜台</b>
        <span style="margin-left:8px;color:#94a3b8;">持有灵币：<b style="color:#facc15">${credits}</b> · 现役护航舰：<b style="color:#86efac">${fleetLen} 艘</b></span>
      </div>
      <div style="display:flex;gap:6px;">
        <button type="button" class="btn-secondary btn-sm" id="v6StarportSellOreBtn">${offer.units ? `卖出 ${offer.units} 件原矿 · +${offer.earned} 币` : "本航次无原矿"}</button>
        <button type="button" class="btn-primary btn-sm" id="v6StarportReturnBtn">返航母星地表</button>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;" id="v6StarportShipCards"></div>
  `;
  const cardsHost = dock.querySelector('#v6StarportShipCards');
  for (const bid of buyList) {
    const bp = STARSHIP_BLUEPRINTS[bid];
    const quote = getShipQuote(game, bid, null);
    const status = quote.full ? '机库已满' : quote.canBuy ? '可购入'
      : quote.shortfall <= offer.earned ? '卖矿后可购' : '还差 ' + quote.shortfall + ' 币';
    const thumb = drawStarshipBlueprintCanvas(bid, 72, 36);
    const url = thumb ? thumb.toDataURL() : '';
    const card = document.createElement('div');
    card.style.cssText = 'padding:6px 8px;background:rgba(15,28,46,0.92);border:1px solid rgba(56,189,248,0.35);border-radius:5px;display:flex;flex-direction:column;gap:3px;';
    card.innerHTML = `
      <div style="display:grid;justify-items:center;gap:2px;">
        ${url ? `<img src="${url}" style="width:80px;height:40px;image-rendering:pixelated;" alt="" />` : ''}
        <b style="color:#fef08a;font-size:11.5px;">${bp.name.replace('级', '')}</b>
      </div>
      <div style="font-size:10px;color:#94a3b8;">甲 ${bp.hull} · 盾 ${bp.shield}<br>火力 ${bp.dps} · 舱 ${bp.cargoBonus}</div>
      <div style="font-size:10.5px;color:${quote.canBuy ? '#86efac' : '#fde68a'}">${status}</div>
      <button type="button" class="${quote.canBuy ? 'btn-primary btn-gold' : 'btn-secondary'} btn-sm" style="margin-top:2px;font-size:10.5px;">
        直购 ${quote.price} 币
      </button>
    `;
    card.querySelector('button').disabled = !quote.canBuy;
    card.title = bp.role + '\n' + quote.buyHint;
    card.querySelector('button').onclick = () => {
      const res = orderStarship(game, 'buy', bid);
      if (!res.ok) return;
      dock._lastCredits = -1;
      syncInSpaceTradeDockBar(game, sb);
    };
    cardsHost.appendChild(card);
  }
  const sellButton = dock.querySelector('#v6StarportSellOreBtn');
  sellButton.disabled = !offer.units;
  sellButton.title = offer.units
    ? formatCostShort(offer.cargo, ITEMS) + '（已含港口加价 45%）'
    : '返乡采集原灵矿、赤铜原矿或玄铁原矿后可免费搭船运来。';
  sellButton.onclick = () => {
    const { earned } = orderStarship(game, 'sell');
    if (earned > 0) {
      game.audio?.play?.('coin');
      game.toast?.(`星港矿石期货交割完成，溢价斩获 +${earned} 灵石币！`, 'good');
      dock._lastCredits = -1;
      syncInSpaceTradeDockBar(game, sb);
    } else {
      game.toast?.('本航次无可售原矿。地表采矿后可免费搭船再来。', 'info');
    }
  };
  dock.querySelector('#v6StarportReturnBtn').onclick = () => {
    removeInSpaceTradeDockBar();
    if (typeof sb._endSpaceBattle === 'function') sb._endSpaceBattle(game, true);
    else game.endSpaceBattle?.(true);
  };
}

export function renderSpaceZoneObjects(ctx, sb, game) {
  if (!ctx || !sb || !sb.spaceZoneId) return;
  const f = sb.flagship;

  // 1) 渲染富矿小行星与牵引矿石
  if (sb.spaceZoneId === 'asteroid_belt') {
    for (const ast of (sb.asteroids || [])) {
      ctx.save();
      ctx.translate(Math.round(ast.x), Math.round(ast.y));
      const img = orbitSprite(ast.kind);
      const r = Math.round(ast.r * 1.12);
      ctx.rotate(Math.sin(ast.rot) * 0.28);
      ctx.drawImage(img, -r, -r, r * 2, r * 2);
      if (ast.hp < ast.maxHp) {
        ctx.strokeStyle = ast.hitFlash > 0 ? '#fff1cb' : '#162032';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.58);
        ctx.lineTo(-r * 0.25, -r * 0.16);
        ctx.lineTo(-r * 0.4, r * 0.15);
        if (ast.hp < ast.maxHp / 2) ctx.lineTo(r * 0.3, r * 0.72);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const pk of (sb.orePickups || [])) {
      if (f && Math.hypot(f.x - pk.x, f.y - pk.y) < (sb.miningMult > 1 ? 440 : 280)) {
        ctx.strokeStyle = 'rgba(56,249,215,0.35)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(pk.x, pk.y);
        ctx.stroke();
      }
      const icon = game?.renderer?.sprites?.items?.[pk.itemId] || orbitSprite('iron');
      ctx.drawImage(icon, Math.round(pk.x) - 9, Math.round(pk.y) - 9, 18, 18);
    }
  }

  // 2) 渲染古战舰折断残骸与青色打捞光束读条
  if (sb.spaceZoneId === 'derelict_graveyard') {
    for (const wr of (sb.derelicts || [])) {
      ctx.save();
      ctx.translate(Math.round(wr.x), Math.round(wr.y));
      ctx.rotate(wr.rot + 0.07 * Math.sin(sb.elapsed * 0.6 + wr.y));
      const hull = shipArt(wr.hullId);
      const h = hull.height;
      ctx.globalAlpha = wr.salvaged ? 0.24 : 0.86;
      if (wr.grantsShip && !wr.salvaged) {
        ctx.drawImage(hull, -48, -h / 3, 96, h * 2 / 3);
      } else {
        // 舰艏、舰艉绕断口异向漂移，间隙内是可以牵引的黑匣。
        ctx.drawImage(hull, 0, 0, 70, h, -68, -h / 2.8, 54, h / 1.4);
        ctx.rotate(-0.29);
        ctx.drawImage(hull, 79, 0, 65, h, 2, -h / 2.8 + 4, 50, h / 1.4);
      }
      if (!wr.salvaged) {
        const blink = 0.55 + 0.45 * Math.sin((sb.elapsed || 0) * 6);
        ctx.fillStyle = wr.grantsShip ? `rgba(250,204,21,${blink})` : `rgba(56,249,215,${blink})`;
        ctx.beginPath();
        ctx.arc(16, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (!wr.salvaged) {
        ctx.fillStyle = wr.grantsShip ? '#fde047' : '#bae6fd';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        const nearby = f && Math.hypot(wr.x - f.x, wr.y - f.y) < 235;
        if (nearby || wr.grantsShip) {
          ctx.fillText(wr.grantsShip ? '拖回青鸾' : wr.name, wr.x, wr.y - 58);
          if (!wr.grantsShip) ctx.fillText(formatCostShort(wr.cargo, ITEMS), wr.x, wr.y - 42);
        }

        if (wr.salvageProgress > 0 && f) {
          ctx.strokeStyle = '#38f9d7';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(f.x, f.y);
          ctx.lineTo(wr.x, wr.y);
          ctx.stroke();
          ctx.setLineDash([]);

          const pct = Math.min(1, wr.salvageProgress / wr.salvageNeeded);
          ctx.fillStyle = 'rgba(15,23,42,0.9)';
          ctx.fillRect(wr.x - 36, wr.y + 24, 72, 7);
          ctx.fillStyle = '#38f9d7';
          ctx.fillRect(wr.x - 35, wr.y + 25, Math.round(70 * pct), 5);
        }
      }
    }
  }

  // 3) 渲染太虚中立自由贸易旋转八角星环母港
  if (sb.spaceZoneId === 'trade_starport' && sb.tradeStation) {
    const st = sb.tradeStation;
    ctx.save();
    ctx.translate(Math.round(st.x), Math.round(st.y));
    const harbor = orbitSprite('harbor');
    ctx.drawImage(harbor, -152, -152, 304, 304);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = st.inDockRange ? '#7cfcd2' : '#56cdc0a8';
    ctx.setLineDash([18, 12, 3, 12]);
    ctx.lineDashOffset = -st.rot * 100;
    ctx.beginPath();
    ctx.arc(0, 0, st.radius + 75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4) 为玩家亲手建造/购买的实名护航星舰绘制专属金色舰名铭牌！
  for (const al of (sb.allies || [])) {
    if (al.isPlayerBuiltShip && al.customName && al.hp > 0 &&
        (Math.hypot(al.x - sb.mouseWorldX, al.y - sb.mouseWorldY) < 48 || al.hp < al.maxHp * 0.35)) {
      ctx.fillStyle = al.customColor || '#67e8f9';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(al.customName, Math.round(al.x), Math.round(al.y - 18));
    }
  }
}

// =========================================================================
// [M] 星图与地表干船坞共用的【天地一体化星港与四大深空实景航区总控台】 UI
// =========================================================================
// 在星图的真实航线选择处调用。首航战绩和建设条件来自同一本船坞账册。
// 复用星图底部的详勘栏，装配预览、主舰和护航舰共用像素坐标。
export function mountFleetDesk(game,summary,uid,panel) {
  const {info,act,pick,zone}=panel, st=ensureStarportState(game);
  const ship=summary.fleet.find(s=>s.uid===uid) || summary.damaged[0] || summary.command || summary.fleet[0];
  if (!ship) return;
  const hp=Fleet.integrity(ship), assigned=summary.command===ship, spec=Fleet.HELMS[ship.blueprintId];
  function add(host,tag,cls,label) {
    const el=document.createElement(tag);
    el.className=cls;
    if (label) el.textContent=label;
    host.appendChild(el);
    return el;
  }
  function button(host,label,cls,click,title,disabled=false) {
    const el=add(host,'button',cls,label);
    el.type='button';
    el.title=title;
    el.disabled=disabled;
    el.addEventListener('click',click);
    return el;
  }
  function apply(action) {
    const outcome=refitShip(game,ship.uid,action);
    if (!outcome.ok) game.toast?.(outcome.reason==='need_yard'?'接通地面造船厂或建成轨道星港。':'请核对机库与仓储余量。','warn');
    pick('fleet_refit',ship.uid);
  }
  function quote(action) {
    const result=Fleet.serviceQuote(ship,action,st,summary.facilities);
    const cost=result.cost || {};
    const ready=!result.reason && Object.entries(cost).every(([id,n])=>
      (id==='credits' ? game.inv?.credits : storedUnits(game,id))>=n);
    const parts=Object.entries(cost).map(([id,n])=>({id,n,name:ITEMS[id]?.name||id}));
    return {...result,ready,parts,text:formatCostShort(cost,ITEMS)};
  }
  const icon=add(info,'canvas','fleet-hull');
  icon.width=192;icon.height=114;
  const ctx=icon.getContext('2d');
  ctx.save();
  ctx.translate(96,57);
  drawFittedHull(ctx,ship.blueprintId,ship.mount,hp/ship.hull,154);
  ctx.restore();
  const profile=add(info,'div','fleet-identity');
  const line=add(profile,'div','fleet-helm');
  const select=add(line,'select','');
  select.title='查看各舰的装配与战损';
  select.setAttribute('aria-label','选择舰艇');
  for(const vessel of summary.fleet) {
    const status=vessel===summary.command?'旗舰':!Fleet.integrity(vessel)?'待修':'护航';
    const option=add(select,'option','',vessel.name+' · '+status);
    option.value=vessel.uid;
  }
  select.value=ship.uid;
  select.addEventListener('change',()=>pick('fleet_refit',select.value));
  add(line,'b',hp<ship.hull?'worn':'',hp+'/'+ship.hull).title='舰体完整度 · 战损带回母港，护盾每次出航重充';
  const bar=add(profile,'div','fleet-gauge');
  add(bar,'i','').style.width=(hp/ship.hull*100)+'%';
  const caption=add(profile,'div','fleet-manual');
  add(caption,'strong','',spec.fire+' · ');
  add(caption,'span','',spec.hint);
  const modules=add(info,'div','fleet-sockets');
  const small={boost:'推进 +15%',screen:'减伤 30%',relay:'追击双弹'};
  for(const [id,mod] of Object.entries(Fleet.MODULES)) {
    const active=ship.mount===id, q=quote(id), needs=q.reason==='need_yard';
    const hint=mod.hint+(active?' 再点卸下。':q.owned?' 已有，可免费换装。':' 制作消耗仓储 '+q.text+'。')+
      (needs?' 需要通电的造船厂或轨道星港。':'')+' 每舰一席，替换保留旧件。';
    const tab=button(modules,'','fleet-fitting',()=>apply(id),hint,!q.ready);
    tab.setAttribute('aria-pressed',String(active));
    const top=add(tab,'div','fleet-socket-name');
    const art=add(top,'canvas','');
    const source=fleetSprite(id);
    art.width=source.width;art.height=source.height;
    art.getContext('2d').drawImage(source,0,0);
    add(top,'b','',mod.name);
    add(tab,'span','',small[id]);
    const row=add(tab,'div','fleet-recipe');
    if (q.owned) row.textContent=active?'已装 · 卸下':'换装';
    else if (needs) row.textContent='需船坞或星港';
    else for(const {id:material,n,name} of q.parts) {
      const need=add(row,'span',storedUnits(game,material)<n?'short':'');
      need.title=name+' · '+storedUnits(game,material)+' / '+n;
      const sprite=game.sprites?.items?.[material];
      if (sprite) {
        const pic=add(need,'canvas','');
        pic.width=pic.height=32;
        pic.getContext('2d').drawImage(sprite,0,0,32,32);
      }
      add(need,'b','',(sprite?'':name.slice(0,1))+n);
    }
  }
  button(act,assigned?'改回原旗舰':'挂帅驾驶','btn-primary btn-sm',()=>apply('command'),
    '本舰成为出航时的可操控旗舰，原编队保留。受损舰会以现有完整度出航。',!hp);
  button(act,'选航线','btn-secondary btn-sm',()=>pick('space_zone',zone||'asteroid_belt'),'返回星图选线，设置保留');
  if (hp<ship.hull) {
    const q=quote('repair'), c=quote('contract'), free=st.yardCredit;
    button(act,'修 · 铁'+q.cost.iron+' 铜'+q.cost.copper,'btn-secondary btn-sm',()=>apply('repair'),
      q.text+'。取用仓储，有运转中的船坞或轨道星港时节省材料。',!q.ready);
    button(act,free?'用缴获工位':'委修 '+c.cost.credits+' 币','btn-secondary btn-sm',
      ()=>apply(free?'redeem':'contract'),free?'消耗上次接管据点获得的免费检修机会。':'委托商港修理，消耗灵石币。',!free && !c.ready);
  } else add(act,'span','fleet-ok',st.yardCredit?'舰体完好 · 余一次免费检修':'舰体完好 · 每舰一件');
}

// 只切换星图选区，出航、交货和投产仍由各自的显式指令执行。
function selectLane(game,zone,post) {
  const ui=game.ui;
  if (!ui || game.spaceBattle?.active || !Object.hasOwn(SPACE_ZONES,zone)) return;
  if (post && !orderStarship(game,'plot',post).ok) return;
  ui._astrolabeSelection={kind:'space_zone',id:zone};
  ui._astrolabeOrbit=true;
  if (ui.currentModal==='worldmap' && ui.renderModal) ui.renderModal();
  else ui.openModal?.('worldmap');
}

function mountFrontWorkshop(game,host) {
  const line=document.createElement('div');
  line.className='sb-front-picker';
  line.style.cssText='display:grid;gap:4px;margin:3px 0;color:#cbd7ed;font-size:11px';
  function render() {
    const st=ensureStarportState(game), ledger=st.posts, selected=ledger.route;
    const developed=Front.GATES.filter(k=>ledger[k].online).length;
    line.innerHTML='';
    const tabs=document.createElement('div');
    tabs.className='sb-front-tabs';
    tabs.style.cssText='display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px';
    for (const [id,def] of Object.entries(Front.FRONTS)) {
      const rec=ledger[id], active=id===selected, locked=id==='watch' && developed<3;
      const btn=document.createElement('button');
      btn.type='button'; btn.disabled=locked;
      btn.dataset.post=id;
      btn.title=locked?'三座前哨投产后解锁':def.name+' · '+(rec.owned?def.aid:def.hazard);
      btn.setAttribute('aria-pressed',String(active));
      btn.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px;padding:2px 0;'+
        'cursor:'+(locked?'default':'pointer')+';font:inherit;line-height:1.25;background:'+(active?def.color+'25':'#0a1927')+
        ';color:'+(locked?'#a6afbf':def.color)+';border:1px solid '+def.color+(active?'ee':'36')+';border-radius:6px';
      const c=document.createElement('canvas'), pic=frontSprite(def.icon);
      c.width=pic.width; c.height=pic.height;
      c.getContext('2d').drawImage(pic,0,0);
      c.style.cssText='width:42px;height:32px;object-fit:contain;image-rendering:pixelated;opacity:'+(locked?'.55':'1');
      btn.appendChild(c);
      const label=document.createElement('span');
      label.textContent=def.name;
      const status=document.createElement('small');
      status.style.cssText='display:block;font-size:10px;opacity:.9';
      status.textContent=locked?developed+'/3':id==='watch'?'守关':rec.online?'投产':rec.owned?'已占':rec.wins?'重建':'敌占';
      label.appendChild(status);
      btn.appendChild(label);
      btn.onclick=()=>{ if (orderStarship(game,'plot',id).ok) render(); };
      tabs.appendChild(btn);
    }
    line.appendChild(tabs);
    const rec=ledger[selected], def=Front.FRONTS[selected];
    const title=document.createElement('div');
    title.style.color=def.color;
    title.textContent=def.name+(rec.wins?' · 胜 '+rec.wins+' 次':' · 首战')+' · '+(rec.owned?def.aid:def.hazard)+
      (rec.wins?' · 复战锁舰雷':'');
    if (rec.wins) title.title='离开锁舰雷的红圈，或击破它反击敌舰并补充 16% 护盾。';
    const notes=document.createElement('div');
    notes.className='sb-front-detail';
    notes.appendChild(title);
    const info=document.createElement('div');
    notes.appendChild(info);
    line.appendChild(notes);
    if (selected==='watch') {
      info.textContent='击毁破关舰。存活据点越多，赏金越高。失守可重整再战。';
      return;
    }
    info.textContent=def.project+' · '+def.effect;
    if (rec.online) return;
    if (!rec.wins) {
      const assist=document.createElement('div');
      assist.textContent='可组队 · 远射拆站，或统帅按 C 驶近、再按 C 接管。';
      assist.style.color='#93dfcf';
      notes.appendChild(assist);
      return;
    }
    const facilities=scanSurfaceAerospaceFacilities(game);
    const quote=Front.postQuote(st,selected,facilities);
    const stock=Object.fromEntries(Object.keys(quote.cost).map(id=>[id,storedUnits(game,id)]));
    const missing=missingMaterials(stock,quote.cost);
    const action=document.createElement('button');
    action.type='button'; action.className='btn-primary btn-sm';
    const cost=formatCostShort(quote.cost,ITEMS);
    action.style.cssText='font-size:11px;white-space:normal;line-height:1.4;min-height:26px';
    notes.appendChild(action);
    if (!st.fieldOps[def.mode]?.cleared) {
      action.dataset.supply=def.area;
      action.textContent='转到'+def.supply+' · 完成一次并返航';
      action.title='仅切换航区。按 C 驶近，再按 C 开工。投产还需通电的干船坞或轨道锚站，以及 '+cost;
      action.onclick=()=>selectLane(game,def.area);
      return;
    }
    if (quote.reason==='no_yard') {
      const site=facilities.firstShipyardTile;
      action.textContent=site?'查看断电船坞 · 也可建轨道锚站':'查看干船坞选址 · 也可建轨道锚站';
      action.title='作业已完成，投产还需造船设施和 '+cost;
      action.onclick=()=>{ if (!game.spaceBattle?.active) openFacilityMap(game,'surface_shipyard',{tile:site}); };
      return;
    }
    action.title=(rec.owned?'投产取仓储物料 ':'重建多耗 5 合金板、8 铁锭。复战可接管。总计 ')+cost;
    action.disabled=!!quote.reason || !!missing;
    action.textContent=missing?'仓库还需 '+missing:(quote.rebuild?'重建投产':'投产')+' · '+cost;
    action.onclick=()=>{
      const res=orderStarship(game,'restore_post',selected);
      if (res.ok) game.ui?.updateHud?.();
      render();
    };
  }
  render();
  host.appendChild(line);
}

export function mountFlightWorkshop(game,host,zone) {
  if (!host || typeof document==='undefined') return;
  if (zone==='blockade_fleet') return mountFrontWorkshop(game,host);
  if (!Object.hasOwn(SpaceOps.FIELD_KITS,zone)) return;
  const line=document.createElement('div');
  line.style.cssText='display:flex;gap:9px;align-items:center;flex-wrap:wrap;padding:5px 0;color:#c7d6e6;font-size:11px';
  const render=()=>{
    const st=ensureStarportState(game);
    const quote=SpaceOps.flightRigQuote(st,zone,scanSurfaceAerospaceFacilities(game));
    const best=quote.mode==='tow'?(quote.best/10).toFixed(1)+' 秒':quote.mode==='drill'?quote.best+' 层':'船况 '+quote.best+'%';
    const stock=Object.fromEntries(Object.keys(quote.cost).map(id=>[id,storedUnits(game,id)]));
    const missing=missingMaterials(stock,quote.cost);
    line.innerHTML='';
    line.appendChild(SpaceOps.operationPreview(quote.icon));
    const info=document.createElement('div');
    info.style.cssText='flex:1;min-width:150px;line-height:1.5';
    const label=document.createElement('b');
    label.style.color=quote.color;
    label.textContent=quote.kit+(quote.fitted?' · 已安装':'')+(quote.cleared?' · 完成 '+quote.cleared+' 次 · 最佳 '+best:'');
    info.appendChild(label);
    const effect=document.createElement('div');
    effect.textContent='本航次 '+quote.itinerary+' · '+quote.effect+(game.player?.realm>=6 && quote.mode!=='escort'?' · 肉身作业消耗 12 灵力':'');
    info.appendChild(effect);
    const post=Front.GATES.find(id=>Front.FRONTS[id].area===zone);
    if (post) {
      const def=Front.FRONTS[post], rec=st.posts[post];
      const route=document.createElement('div');
      route.style.cssText='display:flex;align-items:center;gap:4px 10px;flex-wrap:wrap';
      const link=document.createElement('button');
      link.type='button';
      link.dataset.planPost=post;
      link.style.cssText='padding:0;border:0;background:none;cursor:pointer;text-decoration:underline;text-underline-offset:2px;font:inherit';
      link.style.color=def.color;
      link.textContent=def.name+' · '+(rec.online?'已投产':!rec.wins?'待攻取':!quote.cleared?'待供货':'查看投产');
      link.title='转到封锁线前哨。'+def.project+'投产后，'+def.effect;
      link.onclick=()=>selectLane(game,'blockade_fleet',post);
      route.appendChild(link);
      const detail=document.createElement('span');
      const support=SpaceOps.supportBrief(game,zone);
      detail.textContent=rec.online?def.effect:support || (quote.cleared?'供货完成 · 可查看封锁线前哨':'完成本区作业并返航，满足前哨供货条件');
      if (support) detail.title='地表军坊调令 · '+support+'。开工后每航次限一枚。';
      route.appendChild(detail);
      info.appendChild(route);
    }
    if (!quote.fitted) {
      const note=document.createElement('div');
      note.style.color='#edc57f';
      note.textContent=quote.reason==='no_clearance'?'完成一次'+quote.name+'并安全返航后解锁':
        quote.reason==='no_yard'?'建造并供电给干船坞，或发射轨道锚站':
        missing?'仓库缺少 '+missing:'从仓库取 '+formatCostShort(quote.cost,ITEMS);
      info.appendChild(note);
    }
    line.appendChild(info);
    if (!quote.reason) {
      const button=document.createElement('button');
      button.type='button';
      button.className='btn-primary btn-sm';
      button.textContent='装配';
      button.title=formatCostShort(quote.cost,ITEMS);
      button.disabled=!!missing;
      button.onclick=()=>{
        const result=orderStarship(game,'outfit',zone);
        if (result.ok) game.ui?.updateHud?.();
        render();
      };
      line.appendChild(button);
    }
  };
  render();
  host.appendChild(line);
}

export function renderGroundedAerospaceHubPanel(ui, hostEl, startSpaceBattleFn) {
  const g = ui.game;
  const summary = getFleetSummary(g);
  const fac = summary.facilities;
  const st = ensureStarportState(g);
  const offer = getStarportOreQuote(g, summary.cargoCapacity);
  const starportTitles = ['未建（可立即发射锚站）', 'Lv.1 近地轨道锚站', 'Lv.2 零重力造船星港', 'Lv.3 太虚武装星环母港'];

  const panel = document.createElement('div');
  panel.className = 'v6-aerospace-hub';
  panel.style.cssText = 'margin:8px 0 10px;padding:10px 12px;background:linear-gradient(180deg,rgba(11,20,34,0.96),rgba(7,12,22,0.98));border:1.5px solid rgba(56,249,215,0.42);border-radius:6px;display:flex;flex-direction:column;gap:10px;';

  const upCost = getOrbitalStarportUpgradeCost(st.orbitalStarportLevel, fac);
  const upCostTxt = upCost ? formatCostShort(upCost, ITEMS) : '已满级';

  panel.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <div>
        <b style="color:#38f9d7;font-size:13.5px;">天地一体星际工业链 · 船坞总装与本星系四大实景空域</b>
        <span style="margin-left:8px;font-size:11.5px;color:#cbd5e1;">
          干船坞在线：<b style="color:${fac.poweredShipyards > 0 ? '#4ade80' : '#f97316'}">${fac.poweredShipyards}/${fac.shipyards}</b> ·
          天梯在线：<b>${fac.poweredElevators}/${fac.elevators}</b> ·
          行星受能阵：<b>${fac.dysonRelays}</b> ·
          太空星港：<b style="color:#facc15">${starportTitles[st.orbitalStarportLevel]}</b>
        </span>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <span style="font-size:11.5px;color:#fde68a;">现役星舰编队：<b>${summary.totalShips} 艘</b>（旗舰护盾 +${summary.totalShieldBonus} · 舰体 +${summary.totalHullBonus}）</span>
        ${upCost ? `<button type="button" class="btn-primary btn-sm" id="v6UpgradeOrbitalPortBtn" title="需：${ui._esc(upCostTxt)}">扩建太空轨道星港 (Lv.${st.orbitalStarportLevel + 1})</button>` : ''}
      </div>
    </div>

    <!-- 三途径造舰与购舰船台（高清像素星舰剪影 + 地表造 / 轨道星港造 / 灵币直购） -->
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;" id="v6ShipyardBlueprintsGrid"></div>

    <!-- 本星系四大非换皮深空实景航区一键出航 -->
    <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;" id="v6SpaceZonesGrid"></div>
  `;

  const upBtn = panel.querySelector('#v6UpgradeOrbitalPortBtn');
  if (upBtn) {
    upBtn.addEventListener('click', () => {
      orderStarship(g, 'upgrade');
      ui.renderModal();
    });
  }

  const bpGrid = panel.querySelector('#v6ShipyardBlueprintsGrid');
  for (const bp of Object.values(STARSHIP_BLUEPRINTS)) {
    const ownedCnt = summary.counts[bp.id] || 0;
    const quote = getShipQuote(g, bp.id, fac);
    const thumb = drawStarshipBlueprintCanvas(bp.id, 84, 44);
    const url = thumb ? thumb.toDataURL() : '';
    const card = document.createElement('div');
    card.style.cssText = 'padding:8px 9px;background:rgba(15,25,42,0.92);border:1px solid rgba(148,163,184,0.28);border-radius:5px;display:flex;flex-direction:column;gap:4px;';
    card.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;">
        ${url ? `<img src="${url}" style="width:68px;height:36px;image-rendering:pixelated;background:#080d18;border:1px solid rgba(56,189,248,0.3);border-radius:4px;" alt="" />` : ''}
        <div style="flex:1;min-width:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <b style="color:#fef08a;font-size:12px;">${ui._esc(bp.name)}</b>
            <span class="badge-tag">${ownedCnt} 艘</span>
          </div>
          <div style="font-size:10.5px;color:#67e8f9;">${ui._esc(bp.role)}</div>
          <div style="font-size:10px;color:#94a3b8;">舰体 ${bp.hull} · 护盾 ${bp.shield} · 火力 ${bp.dps}</div>
        </div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:2px;">
        <button type="button" class="${quote.canSurface ? 'btn-primary' : 'btn-secondary'} btn-sm" data-act="surface" style="flex:1;font-size:10px;padding:2px 5px;" title="${ui._esc(quote.surfaceHint)}">地表坞造</button>
        <button type="button" class="${quote.canOrbital ? 'btn-primary' : 'btn-secondary'} btn-sm" data-act="orbital" style="flex:1;font-size:10px;padding:2px 5px;" title="${ui._esc(quote.orbitalHint)}">轨道组装</button>
        <button type="button" class="${quote.canBuy ? 'btn-primary btn-gold' : 'btn-secondary'} btn-sm" data-act="buy" style="flex:1;font-size:10px;padding:2px 5px;" title="${ui._esc(quote.buyHint)}">商港买 ${quote.price}币</button>
      </div>
    `;
    card.querySelector('[data-act="surface"]').onclick = () => {
      orderStarship(g, 'surface', bp.id);
      ui.renderModal();
    };
    card.querySelector('[data-act="orbital"]').onclick = () => {
      orderStarship(g, 'orbital', bp.id);
      ui.renderModal();
    };
    card.querySelector('[data-act="buy"]').onclick = () => {
      orderStarship(g, 'buy', bp.id);
      ui.renderModal();
    };
    bpGrid.appendChild(card);
  }

  const zoneGrid = panel.querySelector('#v6SpaceZonesGrid');
  for (const zn of Object.values(SPACE_ZONES)) {
    const zCard = document.createElement('div');
    zCard.style.cssText = `padding:8px 10px;background:rgba(14,22,36,0.94);border:1.5px solid ${zn.color}66;border-radius:5px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;`;
    zCard.innerHTML = `
      <div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
          <b style="color:${zn.color};font-size:12px;">${ui._esc(zn.name)}</b>
          <span style="font-size:9.5px;padding:1px 6px;border-radius:8px;background:rgba(15,23,42,0.9);color:${zn.color};border:1px solid ${zn.color}88;">${ui._esc(zn.badge)}</span>
        </div>
        <div style="font-size:10.5px;color:#cbd5e1;margin-top:4px;line-height:1.4;">${ui._esc(zn.subtitle)}</div>
      </div>
      <button type="button" class="btn-primary btn-sm" style="width:100%;font-size:11px;">${zn.id === 'trade_starport'
    ? '免费搭船' + (offer.units ? ' · 可卖 ' + offer.earned + ' 币' : ' · 运矿到港') : '启航进入此空域'}</button>
    `;
    zCard.querySelector('button').onclick = () => {
      ui.closeModal();
      launchSpaceZone(g, zn.id, startSpaceBattleFn);
    };
    mountFlightWorkshop(g,zCard,zn.id);
    zoneGrid.appendChild(zCard);
  }

  hostEl.appendChild(panel);
}

// =========================================================================
// 架构无损迁移示范：通过 CoreRegistry & SaveMigrator 声明式挂载三大地表航天巨构行为、Buff 与扩展存档段
// （无需在 game.js / renderer.js / colonyHud.js / factory.js 硬塞任何专属 if-else 分支）
// =========================================================================
function packFleet(raw) {
  const int = n => Number.isSafeInteger(n) && n >= 0 ? Math.min(n, 1000000000) : 0;
  const fleet = [], used = new Set();
  let seq = Math.max(1, int(raw.nextShipSeq));
  const ships = Array.isArray(raw.fleet) ? raw.fleet.slice(0, MAX_SHIPS) : [];
  for (const saved of ships) {
    if (!saved || !Object.hasOwn(STARSHIP_BLUEPRINTS, saved.blueprintId)) continue;
    const bp = STARSHIP_BLUEPRINTS[saved.blueprintId];
    const origin = ['purchased', 'orbital', 'salvaged'].includes(saved.origin) ? saved.origin : 'surface';
    let uid = saved.uid;
    if (typeof uid !== 'string' || !/^ship_[1-9]\d{0,8}$/.test(uid) || used.has(uid)) uid = 'ship_' + seq++;
    used.add(uid);
    seq = Math.max(seq, Number(uid.slice(5)) + 1);
    const name = origin === 'salvaged' ? '古仙舟遗舰·青鸾' : bp.name.split('级')[0] + '#' + uid.slice(5) + '号舰';
    fleet.push({ uid, blueprintId: bp.id, name, classTitle: bp.name, origin, hull: bp.hull, shield: bp.shield, dps: bp.dps,
      ...Fleet.loadService(saved,bp.hull) });
  }
  return {
    commandUid:fleet.find(s=>s.uid===raw.commandUid && s.integrity>0)?.uid||null,
    yardCredit:raw.yardCredit===true,
    v: 1, fleet, nextShipSeq: seq, orbitalStarportLevel: Math.min(3, int(raw.orbitalStarportLevel)),
    activeDrydockBlueprint: fleet.at(-1)?.blueprintId || 'swift_corvette',
    recoveredCorvette: !!raw.recoveredCorvette || fleet.some(s => s.origin === 'salvaged'),
    totalManufactured: int(raw.totalManufactured), totalPurchased: int(raw.totalPurchased),
    totalOresMinedInSpace: int(raw.totalOresMinedInSpace), totalWrecksSalvaged: int(raw.totalWrecksSalvaged),
    zonesVisited: Object.fromEntries(Object.keys(SPACE_ZONES).map(k => [k, int(raw.zonesVisited?.[k])])),
    fieldOps: SpaceOps.packFlightRecords(raw.fieldOps),
    posts: Front.packPosts(raw.posts),
  };
}

// All three aerospace facilities occupy 3x3 tiles. The atlas identifies a site by its centre.
function openFacilityMap(game, kind, site) {
  const ui = game?.ui;
  if (!ui) return;
  const tx = site?.tile?.x ?? site?.tx, ty = site?.tile?.y ?? site?.ty;
  ui._astrolabeSelection = Number.isInteger(tx) && Number.isInteger(ty)
    ? {kind: 'megastructure', id: kind + '_' + (tx + 1) + '_' + (ty + 1)}
    : {kind: 'works_plan', id: kind};
  ui._astrolabeOrbit = true;
  ui.openModal?.('worldmap');
}

function registerStarportFoundationHooks() {
  CoreRegistry.registerBuff('aerospace_aegis_resonance', {
    name: '天穹星港护盾共鸣',
    category: 'aerospace',
    maxStacks: 3,
    defaultDuration: 45,
    modifiers: {
      defBonus: 12,
      speedMult: 1.08,
      qiRegenBonus: 1.8,
    },
  }, { source: 'starportIndustry' });

  CoreRegistry.registerBuildingBehavior('surface_shipyard', {
    interactPriority: 1.65,
    interactVariant: 'merchant',
    onTick: (game, { building, dt, power }) => {
      const powered = !power || power.poweredIndustry !== false || (power.ratio ?? 1) >= 0.25;
      building.opStatus = powered ? 'running' : 'no_power';
      building._beaconPhase = ((Number(building._beaconPhase) || 0) + dt) % 3600;
      const summary = getFleetSummary(game);
      building.workProgress = summary.totalShips > 0 ? 1 : 0.25;
    },
    getInteractPrompt: (game) => {
      const summary = getFleetSummary(game);
      return `打开 星舰建造干船坞（现役舰队 ${summary.totalShips} 艘 · 总装与出航）`;
    },
    onInteract: (game, site) => {
      game.audio?.play?.('click');
      openFacilityMap(game, 'surface_shipyard', site);
      return true;
    },
    renderOverlay: (ctx, game, { centerX, py, elapsed, lowFx }) => {
      const summary = getFleetSummary(game);
      const pulse = 0.5 + 0.5 * Math.sin((elapsed || 0) * 3.2);
      ctx.fillStyle = `rgba(56, 249, 215, ${(0.55 + pulse * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(centerX, py + 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (!lowFx && summary.totalShips > 0) {
        ctx.fillStyle = 'rgba(8, 15, 28, 0.82)';
        ctx.fillRect(Math.round(centerX - 24), Math.round(py - 12), 48, 13);
        ctx.strokeStyle = 'rgba(56, 249, 215, 0.65)';
        ctx.lineWidth = 1;
        ctx.strokeRect(Math.round(centerX - 24), Math.round(py - 12), 48, 13);
        ctx.fillStyle = '#67e8f9';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`舰队 ${summary.totalShips}艘`, Math.round(centerX), Math.round(py - 2));
      }
    },
    getInspectorInfo: (game, building, site) => {
      const summary = getFleetSummary(game);
      const st = ensureStarportState(game);
      return {
        statusText: building.blueprint ? '施工中' : `船坞就绪 · ${summary.totalShips} 艘`,
        statusTone: building.blueprint ? 'idle' : 'ok',
        rows: [
          { label: '现役星舰编队', value: `${summary.totalShips} 艘（护盾 +${summary.totalShieldBonus} · 舰体 +${summary.totalHullBonus}）` },
          { label: '太空轨道星港', value: `Lv.${st.orbitalStarportLevel} · 累计造舰 ${st.totalManufactured || 0} 艘` },
        ],
        actions: [
          {
            id: 'open_shipyard_hub',
            label: '星舰总装与出航',
            tone: 'primary',
            onClick: (g) => {
              g.audio?.play?.('click');
              openFacilityMap(g, 'surface_shipyard', site);
            },
          },
        ],
      };
    },
  }, { source: 'starportIndustry' });

  CoreRegistry.registerBuildingBehavior('orbital_elevator_base', {
    interactPriority: 1.7,
    interactVariant: 'merchant',
    onTick: (_game, { building, dt, power }) => {
      const powered = !power || power.poweredIndustry !== false || (power.ratio ?? 1) >= 0.25;
      building.opStatus = powered ? 'running' : 'no_power';
      if (powered) {
        building.workProgress = ((Number(building.workProgress) || 0) + dt * 0.08) % 1;
      }
    },
    getInteractPrompt: () => '接入 天梯星港基座（建港与扩建费用减免约 25%）',
    onInteract: (game, site) => {
      game.audio?.play?.('click');
      openFacilityMap(game, 'orbital_elevator_base', site);
      return true;
    },
    renderOverlay: (ctx, _game, { centerX, py, footBottomY, elapsed, lowFx }) => {
      if (lowFx) return;
      const pulse = 0.5 + 0.5 * Math.sin((elapsed || 0) * 4.0);
      ctx.strokeStyle = `rgba(103, 232, 249, ${(0.22 + pulse * 0.26).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX, footBottomY - 18);
      ctx.lineTo(centerX, py - 22);
      ctx.stroke();
    },
    getInspectorInfo: (game, building, site) => {
      const st = ensureStarportState(game);
      return {
        statusText: building.blueprint ? '施工中' : '天梯电磁贯通',
        statusTone: building.blueprint ? 'idle' : 'running',
        rows: [
          { label: '天梯运输', value: '建港与扩建费用减免约 25%' },
          { label: '当前轨道星港', value: `Lv.${st.orbitalStarportLevel}` },
        ],
        actions: [
          {
            id: 'open_orbital_port',
            label: '打开轨道星港',
            tone: 'primary',
            onClick: (g) => {
              g.audio?.play?.('click');
              openFacilityMap(g, 'orbital_elevator_base', site);
            },
          },
        ],
      };
    },
  }, { source: 'starportIndustry' });

  CoreRegistry.registerBuildingBehavior('planetary_dyson_relay', {
    interactPriority: 1.85,
    getInteractPrompt: (game) => (
      CoreRegistry.hasEntityBuff(game?.player, 'aerospace_aegis_resonance')
        ? '行星戴森受能巨阵（已激活天穹星港护盾共鸣 · 打开深空星图）'
        : '汲取 行星戴森受能巨阵（赋予 45s 天穹护盾共鸣 + 打开星图）'
    ),
    onInteract: (game, site) => {
      if (game?.player) {
        CoreRegistry.applyEntityBuff(game, game.player, 'aerospace_aegis_resonance', { duration: 45 });
        game.toast?.('行星戴森受能巨阵共鸣激活：护甲 +12、移速 +8%、回灵提升（45 秒）！', 'good');
      }
      game.audio?.play?.('click');
      openFacilityMap(game, 'planetary_dyson_relay', site);
      return true;
    },
    getInspectorInfo: (_game, building, site) => ({
      statusText: building.blueprint ? '施工中' : '天穹聚能 +165kW',
      statusTone: building.blueprint ? 'idle' : 'ok',
      rows: [
        { label: '清洁电网直供', value: '全天候稳定输出 +165 kW' },
        { label: '天地护盾共鸣', value: '按 [F] 为掌门附加【天穹星港护盾共鸣】并联动旗舰' },
      ],
      actions: [
        {
          id: 'open_dyson_map',
          label: '深空航区总控',
          tone: 'primary',
          onClick: (g) => openFacilityMap(g, 'planetary_dyson_relay', site),
        },
      ],
    }),
  }, { source: 'starportIndustry' });

  SaveMigrator.registerModuleState('starport_industry', {
    version: 1,
    defaultState: () => ({
      orbitalStarportLevel: 0,
      fleet: [],
      totalManufactured: 0,
      totalPurchased: 0,
      zonesVisited: {},
    }),
    serialize: game => packFleet(ensureStarportState(game)),
    hydrate: (game, data) => {
      game.starportIndustry = packFleet(data || {});
    },
  }, { source: 'starportIndustry' });
}

registerStarportFoundationHooks();
