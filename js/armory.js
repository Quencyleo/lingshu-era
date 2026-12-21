// 《灵枢纪元》宗门军械库、单账本军备领用、载弹消耗与攻城器械部署引擎
// 严格单账本原则：所有军械成品（制式玄铁甲/灵能步枪/破城冲车箱/破城火炮箱/灵能弹药）仅以 game.inv 为唯一权威库存，
// 绝不双账本复制物资；任何领用、换装与部署失败均保证 100% 原子回滚。

import { TILE_SIZE, ARMY_UNITS, ITEMS } from './config.js';
import * as World from './world.js';

export const ARMORY_ITEM_IDS = Object.freeze([
  'army_armor',
  'army_rifle',
  'siege_ram_crate',
  'siege_cannon_crate',
  'ammo',
  'war_gear',
  'siege_kit',
]);

export const ARMORY_SPEC = Object.freeze({
  armorItemId: 'army_armor',
  rifleItemId: 'army_rifle',
  ramCrateId: 'siege_ram_crate',
  cannonCrateId: 'siege_cannon_crate',
  ammoItemId: 'ammo',
  armorDamageReduction: 0.20,
  rifleRange: 225,
  rifleDmgBonus: 8,
  rifleAmmoPerShot: 1,
  defaultInfantryAmmo: 24,
  maxInfantryAmmo: 48,
  cannonRange: 295,
  cannonHp: 260,
  cannonDmg: 68,
  cannonSpeed: 68,
  cannonSiegeMult: 3.0,
  cannonReloadSec: 1.65,
  cannonAmmoPerShot: 2,
  defaultCannonAmmo: 16,
  maxCannonAmmo: 32,
  ramHp: 380,
  ramDmg: 46,
  ramSpeed: 86,
  ramRange: 52,
  ramSiegeMult: 3.5,
});

let _cannonCounter = 1;
let _ramCounter = 1;
let _unitIdCounter = 1;

function _ensureInv(game) {
  if (!game || typeof game !== 'object') return null;
  if (!game.inv || typeof game.inv !== 'object') game.inv = {};
  return game.inv;
}

function _getInvCount(game, itemId) {
  const inv = game?.inv;
  if (!inv || typeof inv !== 'object') return 0;
  const n = Number(inv[itemId]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function _addInv(game, itemId, qty) {
  const q = Math.floor(Number(qty) || 0);
  if (q <= 0 || !itemId) return 0;
  const inv = _ensureInv(game);
  if (!inv) return 0;
  if (typeof game.addItem === 'function') {
    game.addItem(itemId, q);
  } else {
    inv[itemId] = _getInvCount(game, itemId) + q;
  }
  return q;
}

function _takeInv(game, itemId, qty) {
  const q = Math.floor(Number(qty) || 0);
  if (q <= 0 || !itemId) return 0;
  const inv = _ensureInv(game);
  if (!inv) return 0;
  const have = _getInvCount(game, itemId);
  if (have < q) return 0;
  if (typeof game.removeItem === 'function') {
    const ok = game.removeItem(itemId, q);
    if (ok === false) return 0;
  } else {
    inv[itemId] = have - q;
    if (inv[itemId] <= 0) delete inv[itemId];
  }
  return q;
}

function _isSiegeEngine(unit) {
  if (!unit || typeof unit !== 'object') return false;
  return Boolean(
    unit.isSiegeEngine
    || unit.unitClass === 'siege_ram'
    || unit.unitClass === 'siege_cannon'
    || unit.engineKind === 'ram'
    || unit.engineKind === 'cannon'
  );
}

function _isUnitAlive(unit) {
  return Boolean(unit && typeof unit === 'object' && !unit.dead && Number(unit.hp ?? 1) > 0);
}

function _getActiveWorldForDeploy(game, layer = null) {
  if (!game) return null;
  const targetLayer = layer || game.activeLayer || 'surface';
  if (game.worlds && game.worlds[targetLayer]) return game.worlds[targetLayer];
  if (typeof game.getCurrentWorld === 'function') return game.getCurrentWorld();
  return game.worlds?.surface || null;
}

/**
 * 统计地表已竣工且存活的【宗门军械库】数量与锚点（支持 2×2 多格建筑）。
 */
export function hasOperationalArmory(game) {
  const world = game?.worlds?.surface || null;
  if (!world) return { hasArmory: false, count: 0, anchors: [] };
  const anchors = [];
  const seen = new Set();

  const checkTile = (t) => {
    if (!t || !t.building) return;
    const b = t.building;
    if (b.id !== 'armory' || b.blueprint || b.isBlueprint || b.hostile) return;
    if (Number.isFinite(b.hp) && b.hp <= 0) return;
    const key = `${t.x},${t.y}`;
    if (seen.has(key)) return;
    seen.add(key);
    anchors.push({ tx: t.x, ty: t.y, tile: t, building: b });
  };

  if (world._buildingCoords instanceof Set && world._buildingCoords.size > 0) {
    for (const k of world._buildingCoords) {
      const [tx, ty] = String(k).split(',').map(Number);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      checkTile(World.getTile(world, tx, ty, false));
    }
  } else if (typeof World.forEachLoadedTile === 'function') {
    World.forEachLoadedTile(world, checkTile);
  } else if (Array.isArray(world.tiles)) {
    for (let y = 0; y < world.tiles.length; y++) {
      const row = world.tiles[y];
      if (!Array.isArray(row)) continue;
      for (let x = 0; x < row.length; x++) checkTile(row[x]);
    }
  }

  return { hasArmory: anchors.length > 0, count: anchors.length, anchors };
}

/**
 * 读取单一账本（game.inv）下的实时军械库库存汇总（零双账本）。
 */
export function getArmoryStock(game) {
  const army_armor = _getInvCount(game, 'army_armor');
  const army_rifle = _getInvCount(game, 'army_rifle');
  const siege_ram_crate = _getInvCount(game, 'siege_ram_crate');
  const siege_cannon_crate = _getInvCount(game, 'siege_cannon_crate');
  const ammo = _getInvCount(game, 'ammo');
  const war_gear = _getInvCount(game, 'war_gear');
  const siege_kit = _getInvCount(game, 'siege_kit');
  const armoryInfo = hasOperationalArmory(game);

  return {
    army_armor,
    army_rifle,
    siege_ram_crate,
    siege_cannon_crate,
    ammo,
    war_gear,
    siege_kit,
    hasArmory: armoryInfo.hasArmory,
    armoryCount: armoryInfo.count,
    totalGearReady: army_armor + army_rifle,
    totalEnginesReady: siege_ram_crate + siege_cannon_crate,
  };
}

/**
 * 规范化参战单位的军械挂载结构，并冻结原始基础属性以保证换装/卸装完全无损可逆。
 */
export function ensureUnitLoadout(unit) {
  if (!unit || typeof unit !== 'object') return null;
  if (!unit._armoryBaseStats || typeof unit._armoryBaseStats !== 'object') {
    unit._armoryBaseStats = {
      dmg: Number.isFinite(Number(unit.dmg)) ? Number(unit.dmg) : 20,
      range: Number.isFinite(Number(unit.range)) ? Number(unit.range) : (unit.ranged ? 160 : 44),
      ranged: Boolean(unit.ranged),
      damageReduction: Number.isFinite(Number(unit.damageReduction)) ? Number(unit.damageReduction) : 0,
      ammoPerShot: Number.isFinite(Number(unit.ammoPerShot)) ? Number(unit.ammoPerShot) : 0,
    };
  }
  const isCannon = unit.unitClass === 'siege_cannon' || unit.engineKind === 'cannon';
  const defaultMaxAmmo = isCannon ? ARMORY_SPEC.maxCannonAmmo : ARMORY_SPEC.maxInfantryAmmo;
  if (!unit.loadout || typeof unit.loadout !== 'object') {
    unit.loadout = {
      armor: null,
      rifle: null,
      ammo: 0,
      maxAmmo: defaultMaxAmmo,
      issuedAt: 0,
    };
  } else {
    unit.loadout.armor = unit.loadout.armor === 'army_armor' ? 'army_armor' : null;
    unit.loadout.rifle = unit.loadout.rifle === 'army_rifle' ? 'army_rifle' : null;
    unit.loadout.ammo = Math.max(0, Math.floor(Number(unit.loadout.ammo) || 0));
    unit.loadout.maxAmmo = Math.max(defaultMaxAmmo, Math.floor(Number(unit.loadout.maxAmmo) || defaultMaxAmmo));
  }
  return unit.loadout;
}

/**
 * 将单位当前 loadout 实时映射到战斗属性（玄铁甲减伤 -20%，灵能步枪 225 射程且消耗弹药）。
 */
export function applyLoadoutToUnitStats(unit) {
  if (!unit || typeof unit !== 'object') return unit;
  const lo = ensureUnitLoadout(unit);
  const base = unit._armoryBaseStats;

  const hasArmor = lo.armor === 'army_armor';
  const hasRifle = lo.rifle === 'army_rifle';
  const isCannon = unit.unitClass === 'siege_cannon' || unit.engineKind === 'cannon';

  unit.armorDamageReduction = hasArmor ? ARMORY_SPEC.armorDamageReduction : 0;
  unit.damageReduction = Math.min(0.85, Math.max(0, (base.damageReduction || 0) + unit.armorDamageReduction));

  if (isCannon) {
    unit.ranged = true;
    unit.range = Math.max(base.range || ARMORY_SPEC.cannonRange, ARMORY_SPEC.cannonRange);
    unit.ammoPerShot = ARMORY_SPEC.cannonAmmoPerShot;
    unit.usesArmoryAmmo = true;
  } else if (hasRifle) {
    unit.ranged = true;
    unit.range = Math.max(base.range || 44, ARMORY_SPEC.rifleRange);
    unit.dmg = (base.dmg || 20) + ARMORY_SPEC.rifleDmgBonus;
    unit.ammoPerShot = ARMORY_SPEC.rifleAmmoPerShot;
    unit.usesArmoryAmmo = true;
  } else {
    unit.ranged = base.ranged;
    unit.range = base.range;
    unit.dmg = base.dmg;
    unit.ammoPerShot = base.ammoPerShot || 0;
    unit.usesArmoryAmmo = false;
  }

  return unit;
}

/**
 * 查询单位因制式玄铁甲获得的减伤比例（供战斗伤害结算读取，纯函数零副作用）。
 */
export function getDamageReductionForUnit(unit) {
  if (!unit || typeof unit !== 'object') return 0;
  if (unit.loadout?.armor === 'army_armor') return ARMORY_SPEC.armorDamageReduction;
  const r = Number(unit.armorDamageReduction);
  return Number.isFinite(r) && r > 0 ? Math.min(0.75, r) : 0;
}

/**
 * 从单账本 game.inv 为指定参战单位原子领用军械与弹药。
 * 若请求的必需军械库存不足且未开启 partial，则 100% 原子回滚不扣任何物资。
 */
export function issueLoadout(game, unit, spec = {}, opts = {}) {
  if (!game || !_isUnitAlive(unit)) {
    return { ok: false, reason: 'invalid_unit', issued: { armor: 0, rifle: 0, ammo: 0 } };
  }
  const lo = ensureUnitLoadout(unit);
  const isEngine = _isSiegeEngine(unit);
  const isCannon = unit.unitClass === 'siege_cannon' || unit.engineKind === 'cannon';

  const wantArmor = Boolean(spec?.armor);
  const wantRifle = Boolean(spec?.rifle);
  const rawAmmo = spec?.ammo;
  const wantAmmo = rawAmmo !== undefined && rawAmmo !== null
    ? Math.max(0, Math.floor(Number(rawAmmo) || 0))
    : (wantRifle ? ARMORY_SPEC.defaultInfantryAmmo : 0);

  if (isEngine && (wantArmor || wantRifle)) {
    return { ok: false, reason: 'not_humanoid_unit', issued: { armor: 0, rifle: 0, ammo: 0 } };
  }
  if (isEngine && !isCannon && wantAmmo > 0) {
    return { ok: false, reason: 'engine_no_ammo', issued: { armor: 0, rifle: 0, ammo: 0 } };
  }

  const needArmor = wantArmor && lo.armor !== 'army_armor' ? 1 : 0;
  const needRifle = wantRifle && lo.rifle !== 'army_rifle' ? 1 : 0;
  const ammoCap = isCannon ? ARMORY_SPEC.maxCannonAmmo : ARMORY_SPEC.maxInfantryAmmo;
  const ammoRoom = Math.max(0, ammoCap - lo.ammo);
  const targetAmmo = Math.min(wantAmmo, ammoRoom);

  const missing = [];
  if (needArmor > 0 && _getInvCount(game, 'army_armor') < needArmor) missing.push('army_armor');
  if (needRifle > 0 && _getInvCount(game, 'army_rifle') < needRifle) missing.push('army_rifle');

  if (missing.length > 0 && !opts.partial) {
    return { ok: false, reason: 'insufficient_stock', missing, issued: { armor: 0, rifle: 0, ammo: 0 }, stock: getArmoryStock(game) };
  }

  // 执行原子扣减并保留回滚日志
  const taken = { armor: 0, rifle: 0, ammo: 0 };
  try {
    if (needArmor > 0 && _getInvCount(game, 'army_armor') >= 1) {
      taken.armor = _takeInv(game, 'army_armor', 1);
      if (taken.armor !== 1 && !opts.partial) throw new Error('armor_take_failed');
    }
    if (needRifle > 0 && _getInvCount(game, 'army_rifle') >= 1) {
      taken.rifle = _takeInv(game, 'army_rifle', 1);
      if (taken.rifle !== 1 && !opts.partial) throw new Error('rifle_take_failed');
    }
    if (targetAmmo > 0) {
      const availAmmo = _getInvCount(game, 'ammo');
      const actualAmmo = Math.min(targetAmmo, availAmmo);
      if (actualAmmo > 0) {
        taken.ammo = _takeInv(game, 'ammo', actualAmmo);
      }
    }

    if (taken.armor > 0) lo.armor = 'army_armor';
    if (taken.rifle > 0) lo.rifle = 'army_rifle';
    if (taken.ammo > 0) lo.ammo += taken.ammo;
    lo.maxAmmo = ammoCap;
    lo.issuedAt = Date.now();
    unit._armoryCasualtyHandled = false;
    applyLoadoutToUnitStats(unit);

    const nothingIssued = taken.armor === 0 && taken.rifle === 0 && taken.ammo === 0;
    if (nothingIssued && (needArmor > 0 || needRifle > 0 || targetAmmo > 0)) {
      return { ok: false, reason: 'insufficient_stock', missing, issued: taken, loadout: { ...lo }, stock: getArmoryStock(game) };
    }

    return {
      ok: true,
      issued: taken,
      loadout: { ...lo },
      stock: getArmoryStock(game),
    };
  } catch (err) {
    // 任意异常立即全额回滚至单账本 game.inv
    if (taken.armor > 0) _addInv(game, 'army_armor', taken.armor);
    if (taken.rifle > 0) _addInv(game, 'army_rifle', taken.rifle);
    if (taken.ammo > 0) _addInv(game, 'ammo', taken.ammo);
    return {
      ok: false,
      reason: String(err?.message || 'issue_failed'),
      rolledBack: true,
      issued: { armor: 0, rifle: 0, ammo: 0 },
      stock: getArmoryStock(game),
    };
  }
}

/**
 * 卸下单位装备与剩余弹药并 100% 精准归还至单账本 game.inv。
 */
export function unequipLoadout(game, unit, slots = { armor: true, rifle: true, ammo: true }) {
  if (!game || !unit || typeof unit !== 'object') {
    return { ok: false, reason: 'invalid_unit', returned: { armor: 0, rifle: 0, ammo: 0 } };
  }
  const lo = ensureUnitLoadout(unit);
  const returned = { armor: 0, rifle: 0, ammo: 0 };

  if (slots.armor !== false && lo.armor === 'army_armor') {
    lo.armor = null;
    returned.armor = _addInv(game, 'army_armor', 1);
  }
  if (slots.rifle !== false && lo.rifle === 'army_rifle') {
    lo.rifle = null;
    returned.rifle = _addInv(game, 'army_rifle', 1);
  }
  if (slots.ammo !== false && lo.ammo > 0) {
    const qty = lo.ammo;
    lo.ammo = 0;
    returned.ammo = _addInv(game, 'ammo', qty);
  }

  applyLoadoutToUnitStats(unit);
  return {
    ok: true,
    returned,
    loadout: { ...lo },
    stock: getArmoryStock(game),
  };
}

/**
 * 按战团优先序从军械库自动配发玄铁甲、灵能步枪与补弹（单账本零复制）。
 */
export function autoEquipArmyFromArmory(game, opts = {}) {
  if (!game || !Array.isArray(game.disciples)) {
    return { ok: false, reason: 'no_disciples', equippedUnits: 0, armorIssued: 0, rifleIssued: 0, ammoIssued: 0 };
  }
  const includeWorkers = Boolean(opts.includeWorkers);
  const candidates = game.disciples
    .filter((d) => _isUnitAlive(d) && (includeWorkers || d.role === 'soldier' || d.drafted || _isSiegeEngine(d)))
    .sort((a, b) => {
      const pa = (a.drafted ? 100 : 0) + (a.role === 'soldier' ? 50 : 0) + (Number(a.level) || 1);
      const pb = (b.drafted ? 100 : 0) + (b.role === 'soldier' ? 50 : 0) + (Number(b.level) || 1);
      return pb - pa;
    });

  let equippedUnits = 0;
  let armorIssued = 0;
  let rifleIssued = 0;
  let ammoIssued = 0;

  for (let i = 0; i < candidates.length; i++) {
    const u = candidates[i];
    const lo = ensureUnitLoadout(u);
    const isEngine = _isSiegeEngine(u);
    const isCannon = u.unitClass === 'siege_cannon' || u.engineKind === 'cannon';

    if (isCannon) {
      const needAmmo = Math.max(0, ARMORY_SPEC.defaultCannonAmmo - lo.ammo);
      if (needAmmo > 0 && _getInvCount(game, 'ammo') > 0) {
        const res = issueLoadout(game, u, { ammo: needAmmo }, { partial: true });
        if (res.ok && res.issued.ammo > 0) {
          ammoIssued += res.issued.ammo;
          equippedUnits += 1;
        }
      }
      continue;
    }
    if (isEngine) continue;

    const wantArmor = lo.armor !== 'army_armor' && _getInvCount(game, 'army_armor') > 0;
    const isMeleeSpecialist = u.unitClass === 'vanguard' && opts.equipVanguardRifles !== true;
    const wantRifle = !isMeleeSpecialist && lo.rifle !== 'army_rifle' && _getInvCount(game, 'army_rifle') > 0;
    const willUseRifle = lo.rifle === 'army_rifle' || wantRifle;
    const wantAmmo = willUseRifle ? Math.max(0, ARMORY_SPEC.defaultInfantryAmmo - lo.ammo) : 0;

    if (!wantArmor && !wantRifle && !(wantAmmo > 0 && _getInvCount(game, 'ammo') > 0)) continue;

    const res = issueLoadout(game, u, { armor: wantArmor, rifle: wantRifle, ammo: wantAmmo }, { partial: true });
    if (res.ok) {
      const changed = res.issued.armor + res.issued.rifle + res.issued.ammo;
      if (changed > 0) {
        equippedUnits += 1;
        armorIssued += res.issued.armor;
        rifleIssued += res.issued.rifle;
        ammoIssued += res.issued.ammo;
      }
    }
  }

  return {
    ok: true,
    equippedUnits,
    armorIssued,
    rifleIssued,
    ammoIssued,
    stock: getArmoryStock(game),
  };
}

/**
 * 创建独立重型破城火炮组单位（260 HP，295 射程，3× 建筑伤害，每发耗 2 弹药）。
 */
export function createSiegeCannonUnit(x, y, name = null) {
  const def = ARMY_UNITS?.siege_cannon || {};
  const unitName = name || `破城火炮${_cannonCounter++}号`;
  const unit = {
    id: `armory_cannon_${Date.now().toString(36)}_${_unitIdCounter++}`,
    name: unitName,
    bg: def.name || '天工破城火炮组',
    unitTitle: def.name || '天工破城火炮组',
    trait: { id: 'siege_crew', name: '重炮炮组', combatMult: 1.0, workMult: 0, hungerMult: 0.4, desc: '专司重炮装填与远程轰击城门' },
    role: 'soldier',
    unitClass: 'siege_cannon',
    isSiegeEngine: true,
    engineKind: 'cannon',
    deployedFromCrate: 'siege_cannon_crate',
    x: Number(x) || 0,
    y: Number(y) || 0,
    hp: def.hp || ARMORY_SPEC.cannonHp,
    maxHp: def.hp || ARMORY_SPEC.cannonHp,
    dmg: def.dmg || ARMORY_SPEC.cannonDmg,
    speed: def.speed || ARMORY_SPEC.cannonSpeed,
    ranged: true,
    range: def.range || ARMORY_SPEC.cannonRange,
    siegeMult: def.siegeMult || ARMORY_SPEC.cannonSiegeMult,
    reloadSec: def.reloadSec || ARMORY_SPEC.cannonReloadSec,
    ammoPerShot: def.ammoPerShot || ARMORY_SPEC.cannonAmmoPerShot,
    usesArmoryAmmo: true,
    level: 1,
    xp: 0,
    hunger: 100,
    mood: 88,
    affinity: 50,
    atkCd: 0,
    reloadTimer: 0,
    workTimer: 0,
    state: '炮位待命',
    target: null,
    focusBuilding: null,
    activeOrder: null,
    drafted: false,
    selected: false,
    jobs: { farm: false, mine: false, research: false, build: false, repair: false, guard: true },
    loadout: {
      armor: null,
      rifle: null,
      ammo: 0,
      maxAmmo: ARMORY_SPEC.maxCannonAmmo,
      issuedAt: Date.now(),
    },
  };
  applyLoadoutToUnitStats(unit);
  return unit;
}

/**
 * 创建重装破城冲车单位（380 HP，3.5× 破城伤害，专拆封闭要塞城门）。
 */
export function createSiegeRamUnit(x, y, name = null) {
  const def = ARMY_UNITS?.siege_ram || {};
  const unitName = name || `破城冲车${_ramCounter++}号`;
  const unit = {
    id: `armory_ram_${Date.now().toString(36)}_${_unitIdCounter++}`,
    name: unitName,
    bg: def.name || '天工破城冲车',
    unitTitle: def.name || '天工破城冲车',
    trait: { id: 'ram_crew', name: '冲车战阵', combatMult: 1.0, workMult: 0, hungerMult: 0.4, desc: '重甲撞角破门专精' },
    role: 'soldier',
    unitClass: 'siege_ram',
    isSiegeEngine: true,
    engineKind: 'ram',
    deployedFromCrate: 'siege_ram_crate',
    x: Number(x) || 0,
    y: Number(y) || 0,
    hp: def.hp || ARMORY_SPEC.ramHp,
    maxHp: def.hp || ARMORY_SPEC.ramHp,
    dmg: def.dmg || ARMORY_SPEC.ramDmg,
    speed: def.speed || ARMORY_SPEC.ramSpeed,
    ranged: false,
    range: def.range || ARMORY_SPEC.ramRange,
    siegeMult: def.siegeMult || ARMORY_SPEC.ramSiegeMult,
    ammoPerShot: 0,
    usesArmoryAmmo: false,
    level: 1,
    xp: 0,
    hunger: 100,
    mood: 88,
    affinity: 50,
    atkCd: 0,
    workTimer: 0,
    state: '待命破城',
    target: null,
    focusBuilding: null,
    activeOrder: null,
    drafted: false,
    selected: false,
    jobs: { farm: false, mine: false, research: false, build: false, repair: false, guard: true },
    loadout: {
      armor: null,
      rifle: null,
      ammo: 0,
      maxAmmo: 0,
      issuedAt: Date.now(),
    },
  };
  applyLoadoutToUnitStats(unit);
  return unit;
}

function _findDeploySpot(world, x, y, opts = {}) {
  const tx0 = Math.floor(x / TILE_SIZE);
  const ty0 = Math.floor(y / TILE_SIZE);
  if (!world || opts.skipTileCheck) {
    return { ok: true, x, y, tx: tx0, ty: ty0 };
  }
  const isPassable = (tx, ty) => {
    if (!world.isInfinite && (tx < 0 || ty < 0 || tx >= (world.width || 0) || ty >= (world.height || 0))) {
      return false;
    }
    return !World.isTileBlocked(world, tx, ty, false, false, false);
  };
  if (isPassable(tx0, ty0)) {
    return { ok: true, x, y, tx: tx0, ty: ty0 };
  }
  if (opts.findNearestFree === false) {
    return { ok: false, reason: 'blocked_deploy_tile', tx: tx0, ty: ty0 };
  }
  const maxR = Math.max(1, Math.min(4, Number(opts.searchRadius) || 2));
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = tx0 + dx;
        const ny = ty0 + dy;
        if (isPassable(nx, ny)) {
          return { ok: true, x: nx * TILE_SIZE + TILE_SIZE * 0.5, y: ny * TILE_SIZE + TILE_SIZE * 0.5, tx: nx, ty: ny };
        }
      }
    }
  }
  return { ok: false, reason: 'blocked_deploy_tile', tx: tx0, ty: ty0 };
}

/**
 * 消耗 1 份破城冲车箱或破城火炮箱部署攻城器械；
 * 若坐标非法、地形阻挡、单位上限或注册异常，则 100% 原子回滚库存（零吞箱子）。
 */
export function deployEngine(game, kind, x, y, opts = {}) {
  if (!game || typeof game !== 'object') {
    return { ok: false, reason: 'no_game', rolledBack: false };
  }
  const normKind = kind === 'siege_ram' ? 'ram' : (kind === 'siege_cannon' ? 'cannon' : kind);
  if (normKind !== 'ram' && normKind !== 'cannon') {
    return { ok: false, reason: 'unknown_engine_kind', rolledBack: false };
  }
  const crateId = normKind === 'ram' ? ARMORY_SPEC.ramCrateId : ARMORY_SPEC.cannonCrateId;
  if (_getInvCount(game, crateId) < 1) {
    return { ok: false, reason: 'insufficient_crate', crateId, rolledBack: false, stock: getArmoryStock(game) };
  }
  if (!Number.isFinite(Number(x)) || !Number.isFinite(Number(y))) {
    return { ok: false, reason: 'invalid_coords', crateId, rolledBack: false, stock: getArmoryStock(game) };
  }

  const targetLayer = opts.layer || game.activeLayer || 'surface';
  const world = opts.world || _getActiveWorldForDeploy(game, targetLayer);
  const spot = _findDeploySpot(world, Number(x), Number(y), opts);
  if (!spot.ok) {
    return { ok: false, reason: spot.reason, crateId, rolledBack: false, stock: getArmoryStock(game) };
  }

  const maxEngines = Number.isFinite(Number(opts.maxEngines)) ? Number(opts.maxEngines) : 16;
  const activeEngines = Array.isArray(game.disciples)
    ? game.disciples.filter((d) => _isUnitAlive(d) && _isSiegeEngine(d)).length
    : 0;
  if (activeEngines >= maxEngines) {
    return { ok: false, reason: 'engine_cap_reached', crateId, rolledBack: false, stock: getArmoryStock(game) };
  }

  let crateTaken = 0;
  let ammoTaken = 0;
  try {
    crateTaken = _takeInv(game, crateId, 1);
    if (crateTaken !== 1) {
      return { ok: false, reason: 'insufficient_crate', crateId, rolledBack: false, stock: getArmoryStock(game) };
    }

    const unit = normKind === 'ram'
      ? createSiegeRamUnit(spot.x, spot.y, opts.name || null)
      : createSiegeCannonUnit(spot.x, spot.y, opts.name || null);
    unit.layer = targetLayer;
    if (opts.drafted) unit.drafted = true;

    // 火炮部署时顺带从单账本装填首批弹药（可关闭）
    if (normKind === 'cannon' && opts.loadAmmo !== false) {
      const reqAmmo = Math.min(
        ARMORY_SPEC.maxCannonAmmo,
        Math.max(0, Math.floor(Number(opts.initialAmmo ?? ARMORY_SPEC.defaultCannonAmmo) || 0)),
      );
      const avail = _getInvCount(game, 'ammo');
      const toLoad = Math.min(reqAmmo, avail);
      if (toLoad > 0) {
        ammoTaken = _takeInv(game, 'ammo', toLoad);
        unit.loadout.ammo = ammoTaken;
      }
    }

    if (typeof opts.onBeforeRegister === 'function') {
      const allow = opts.onBeforeRegister(unit, spot);
      if (allow === false) throw new Error('deploy_rejected_by_hook');
    }

    if (!Array.isArray(game.disciples)) game.disciples = [];
    game.disciples.push(unit);

    // 攻城战中场部署器械：自动登记进 game.worlds.siege.returnUnits（兼容 Map 归巢快照与 Set），
    // 确保 isSiegeParticipant 立即放行行动、且战后撤离/读档能平稳归返地表宗门！
    if (targetLayer === 'siege') {
      unit.siegeDeployed = true;
      const roster = game.worlds?.siege?.returnUnits;
      if (roster instanceof Map) {
        const surf = game.worlds?.surface;
        const homeTx = Math.round(Number(surf?.spawnX ?? 44));
        const homeTy = Math.round(Number(surf?.spawnY ?? 44)) + 2;
        roster.set(unit, {
          x: homeTx * TILE_SIZE + TILE_SIZE * 0.5,
          y: homeTy * TILE_SIZE + TILE_SIZE * 0.5,
          layer: 'surface',
          state: unit.state || '待命破城',
          drafted: Boolean(unit.drafted),
          draftOrder: null,
        });
      } else if (roster instanceof Set) {
        roster.add(unit);
      }
    }

    return {
      ok: true,
      kind: normKind,
      crateId,
      unit,
      ammoLoaded: ammoTaken,
      spot,
      stock: getArmoryStock(game),
    };
  } catch (err) {
    if (crateTaken > 0) _addInv(game, crateId, crateTaken);
    if (ammoTaken > 0) _addInv(game, 'ammo', ammoTaken);
    return {
      ok: false,
      reason: String(err?.message || 'deploy_failed'),
      crateId,
      rolledBack: true,
      stock: getArmoryStock(game),
    };
  }
}

/**
 * 扣除参战单位射击弹药：严格优先消耗 unit.loadout.ammo；缺弹时拒射，绝不白嫖无限弹药。
 */
export function consumeUnitAmmo(game, unit, count = 1, opts = {}) {
  if (!unit || typeof unit !== 'object') {
    return { ok: false, reason: 'invalid_unit', consumed: 0, remaining: 0 };
  }
  const need = Math.max(1, Math.floor(Number(count) || Number(unit.ammoPerShot) || 1));
  const lo = ensureUnitLoadout(unit);
  const isCannon = unit.unitClass === 'siege_cannon' || unit.engineKind === 'cannon';

  if (lo.ammo >= need) {
    lo.ammo -= need;
    return { ok: true, source: 'loadout', consumed: need, remaining: lo.ammo };
  }

  // 允许在显式开启后备直抽（如军械库范围内补给）时从单账本补足
  if (opts.fallbackInv === true && _getInvCount(game, 'ammo') >= need) {
    const taken = _takeInv(game, 'ammo', need);
    if (taken === need) {
      return { ok: true, source: 'inv', consumed: need, remaining: lo.ammo };
    }
  }

  return {
    ok: false,
    reason: 'out_of_ammo',
    consumed: 0,
    remaining: lo.ammo,
    fallbackMelee: !isCannon,
  };
}

/**
 * 战损与撤退结算：
 * - survived = true：保留单位随身军械与余弹（传 returnGear/packToCrate 时精准归还至单账本 game.inv）；
 * - survived = false：已装备军械与被毁器械随战损消耗（绝不复制！），幂等防重复调用。
 */
export function handleUnitCasualtyAndRetreat(game, unit, opts = {}) {
  if (!game || !unit || typeof unit !== 'object') {
    return { ok: false, reason: 'invalid_unit', lostItems: {}, returnedItems: {} };
  }
  const survived = Boolean(opts.survived);
  const lo = ensureUnitLoadout(unit);
  const isEngine = _isSiegeEngine(unit);
  const crateId = unit.deployedFromCrate
    || (unit.unitClass === 'siege_cannon' ? ARMORY_SPEC.cannonCrateId : (unit.unitClass === 'siege_ram' ? ARMORY_SPEC.ramCrateId : null));

  if (!survived) {
    if (unit._armoryCasualtyHandled) {
      return { ok: true, survived: false, alreadyHandled: true, lostItems: {}, returnedItems: {} };
    }
    unit._armoryCasualtyHandled = true;
    const lostItems = {};
    if (lo.armor === 'army_armor') {
      lostItems.army_armor = 1;
      lo.armor = null;
    }
    if (lo.rifle === 'army_rifle') {
      lostItems.army_rifle = 1;
      lo.rifle = null;
    }
    if (lo.ammo > 0) {
      lostItems.ammo = lo.ammo;
      lo.ammo = 0;
    }
    if (isEngine && crateId) {
      lostItems[crateId] = 1;
    }
    applyLoadoutToUnitStats(unit);
    return { ok: true, survived: false, lostItems, returnedItems: {}, stock: getArmoryStock(game) };
  }

  // 存活撤退 / 战后收兵
  const returnedItems = {};
  if (opts.returnGear === true) {
    const uRes = unequipLoadout(game, unit, {
      armor: true,
      rifle: true,
      ammo: opts.returnAmmo !== false,
    });
    if (uRes.returned.armor > 0) returnedItems.army_armor = uRes.returned.armor;
    if (uRes.returned.rifle > 0) returnedItems.army_rifle = uRes.returned.rifle;
    if (uRes.returned.ammo > 0) returnedItems.ammo = uRes.returned.ammo;
  } else if (opts.returnAmmo === true && lo.ammo > 0) {
    const qty = lo.ammo;
    lo.ammo = 0;
    returnedItems.ammo = _addInv(game, 'ammo', qty);
  }

  if (isEngine && opts.packToCrate === true && crateId && !unit._packedToCrate) {
    unit._packedToCrate = true;
    if (lo.ammo > 0) {
      const qty = lo.ammo;
      lo.ammo = 0;
      returnedItems.ammo = (returnedItems.ammo || 0) + _addInv(game, 'ammo', qty);
    }
    returnedItems[crateId] = _addInv(game, crateId, 1);
    if (Array.isArray(game.disciples)) {
      const idx = game.disciples.indexOf(unit);
      if (idx >= 0) game.disciples.splice(idx, 1);
    }
    const roster = game.worlds?.siege?.returnUnits;
    if (roster instanceof Map || roster instanceof Set) {
      roster.delete(unit);
    }
  }

  return { ok: true, survived: true, lostItems: {}, returnedItems, stock: getArmoryStock(game) };
}

export function getArmoryItemMeta(itemId) {
  return ITEMS[itemId] || null;
}
