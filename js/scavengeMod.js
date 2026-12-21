// 《灵枢纪元：万象宗门》v3.0 深度生存核心 ② —— 废墟拆解 × 枪械法宝多槽改装 × 真实声波潜行传播
// 零脆性依赖纯模拟模块，100% 兼容 Schema v5 严校验、弹药严格守恒与 v2.8/v2.9 旧档无缝迁移。

import * as CFG from './config.js';
import { TILE_SIZE, EQUIPMENT } from './config.js';
import { getTile, hasMountainRock, markTileDirty } from './world.js';
import { getAnatomyModifiers } from './anatomy.js';

const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const MAX_COMPLETED_SOURCES = 240;
const MAX_ACTIVE_WAVES = 18;
const MAX_INVESTIGATIONS = 40;

export const WEAPON_MOD_DEFS = Object.freeze({
  mod_silencer: Object.freeze({
    id: 'mod_silencer', name: '符文消音器', icon: '🔇', slot: 'muzzle',
    itemId: 'mod_silencer', altItemIds: Object.freeze(['weapon_mod_silencer', 'silencer']),
    compatTypes: Object.freeze(['ranged', 'melee', 'magic']),
    noiseMult: 0.25,
    desc: '枪口/剑鞘安装消音器：射击与出招声波半径大幅降低 75%，极易潜行清理废墟尸群而不惊动街区。',
  }),
  mod_ext_mag: Object.freeze({
    id: 'mod_ext_mag', name: '扩容灵能弹匣', icon: '📦', slot: 'magazine',
    itemId: 'mod_ext_mag', altItemIds: Object.freeze(['mod_extended_mag', 'weapon_mod_ext_mag', 'extended_mag']),
    compatTypes: Object.freeze(['ranged']),
    magMult: 1.60,
    desc: '加装双排扩容弹匣：枪械弹匣容量提升 60%（步枪 10→16 发，左轮 6→10 发），减少交火换弹频次。',
  }),
  mod_qi_barrel: Object.freeze({
    id: 'mod_qi_barrel', name: '灵能加速管', icon: '⚡', slot: 'barrel',
    itemId: 'mod_accel_barrel', altItemIds: Object.freeze(['mod_qi_barrel', 'weapon_mod_qi_barrel', 'qi_barrel']),
    compatTypes: Object.freeze(['ranged', 'magic']),
    projSpeedMult: 1.30,
    dmgMult: 1.08,
    desc: '电磁符文加速管：投射物与飞剑飞行速度 +30%、威力 +8%，大幅压缩远程命中提前量。',
  }),
  mod_rune_sight: Object.freeze({
    id: 'mod_rune_sight', name: '符文灵目瞄具', icon: '🎯', slot: 'optic',
    itemId: 'mod_rune_scope', altItemIds: Object.freeze(['mod_rune_sight', 'weapon_mod_rune_sight', 'rune_sight']),
    compatTypes: Object.freeze(['ranged', 'magic', 'melee']),
    critBonus: 0.18,
    desc: '灵识锁定符文瞄具：武器暴击率直接提升 +18%（遵循 92% 总上限）。',
  }),
  mod_spirit_tassel: Object.freeze({
    id: 'mod_spirit_tassel', name: '聚灵剑穗', icon: '🎐', slot: 'charm',
    itemId: 'mod_qi_tassel', altItemIds: Object.freeze(['mod_spirit_tassel', 'weapon_mod_spirit_tassel', 'spirit_tassel']),
    compatTypes: Object.freeze(['melee', 'magic', 'ranged']),
    qiOnHit: 4,
    desc: '古法聚灵剑穗挂饰：每次有效攻击命中敌人立即回复 +4 点灵气，续航大增。',
  }),
});

export const MAGAZINE_SPECS = Object.freeze({
  rune_pistol:   Object.freeze({ baseCap: 6,  reloadSec: 0.85, ammoPerShot: 1 }),
  spirit_rifle:  Object.freeze({ baseCap: 10, reloadSec: 1.15, ammoPerShot: 1 }),
  heavy_cannon:  Object.freeze({ baseCap: 4,  reloadSec: 1.60, ammoPerShot: 4 }),
});

// 废墟、星舰坠骸与装备颗粒拆解表（精确 1:1 对接 config.js 6 种拆解零件，严守反套利与实体/背包成本校验！）
export const DISASSEMBLE_RECIPES = Object.freeze({
  ruin_mart:     Object.freeze({ worldOnly: true, label: '旧世商超货架', noise: 175, powerNoise: 310, yields: Object.freeze([['copper_wire', 2, 'copper'], ['circuit_board', 1, 'scrap'], ['steel_bearing', 1, 'iron']]) }),
  ruin_pharm:    Object.freeze({ worldOnly: true, label: '废墟药房冷柜', noise: 185, powerNoise: 320, yields: Object.freeze([['copper_wire', 2, 'copper'], ['circuit_board', 2, 'scrap'], ['power_cell', 1, 'battery']]) }),
  ruin_hardware: Object.freeze({ worldOnly: true, label: '五金铺机台',   noise: 220, powerNoise: 380, yields: Object.freeze([['steel_bearing', 3, 'iron'], ['servo_motor', 1, 'scrap'], ['copper_wire', 2, 'copper']]) }),
  ruin_lab:      Object.freeze({ worldOnly: true, label: '研究所机柜',   noise: 240, powerNoise: 420, yields: Object.freeze([['vein_microchip', 2, 'chip'], ['circuit_board', 2, 'scrap'], ['servo_motor', 1, 'scrap'], ['power_cell', 1, 'battery']]) }),
  crash_wreck:   Object.freeze({ worldOnly: true, label: '星舰坠骸残件', noise: 290, powerNoise: 480, yields: Object.freeze([['vein_microchip', 3, 'chip'], ['servo_motor', 2, 'scrap'], ['alloy_plate', 2, 'iron'], ['power_cell', 2, 'battery']]) }),
  scrap:         Object.freeze({ label: '现代废料精细分拣', noise: 110, powerNoise: 180, reqQty: 3, yields: Object.freeze([['copper_wire', 1, 'copper'], ['steel_bearing', 1, 'iron']]) }),
  war_gear:      Object.freeze({ label: '拆解制式军备', noise: 140, powerNoise: 220, reqQty: 1, yields: Object.freeze([['iron', 1], ['copper_wire', 1, 'copper']]) }),
  siege_kit:     Object.freeze({ label: '拆解破城套件', noise: 165, powerNoise: 260, reqQty: 1, yields: Object.freeze([['servo_motor', 1, 'scrap'], ['copper_wire', 1, 'copper']]) }),
  drone_shield:  Object.freeze({ label: '拆解八卦护盾机', noise: 180, powerNoise: 280, reqQty: 1, yields: Object.freeze([['vein_microchip', 1, 'chip'], ['power_cell', 1, 'battery'], ['servo_motor', 1, 'scrap']]) }),
});

const VALID_MOD_IDS = new Set(Object.keys(WEAPON_MOD_DEFS));
const VALID_SLOTS = new Set(['muzzle', 'magazine', 'barrel', 'optic', 'charm']);

function isPlainObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.toString.call(v) === '[object Object]';
}

function isStrictFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createEmptyScavengeModState() {
  return {
    v: 1,
    modsByEquip: {},
    magazines: {},
    completedSources: [],
    investigations: [],
    pendingSounds: [],
    soundWaves: [],
    _nextWaveSeq: 1,
    _lastTickSim: -1,
  };
}

function unlockScavengeSystem(game) {
  if (!game || typeof game !== 'object') return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes('scavenge_mod')) {
    game.unlockedSystems.push('scavenge_mod');
  }
}

function resolveRegisteredItem(primaryId, fallbackId = null) {
  const items = CFG.ITEMS || {};
  if (primaryId && Object.prototype.hasOwnProperty.call(items, primaryId)) return primaryId;
  // Support common alias spellings in config.js
  const aliasMap = {
    scrap_board: ['circuit_board', 'pcb_board', 'scrap'],
    steel_bearing: ['bearing', 'iron_bearing', 'gear_bearing', 'iron'],
    bearing: ['steel_bearing', 'iron_bearing', 'gear_bearing', 'iron'],
    servo_motor: ['servo', 'motor', 'scrap'],
    vein_microchip: ['meridian_chip', 'spirit_chip', 'lingmai_chip', 'chip'],
    meridian_chip: ['vein_microchip', 'spirit_chip', 'lingmai_chip', 'chip'],
    copper: ['copper_wire', 'copper'],
  };
  const alts = aliasMap[primaryId] || [];
  for (const a of alts) {
    if (Object.prototype.hasOwnProperty.call(items, a)) return a;
  }
  if (fallbackId && Object.prototype.hasOwnProperty.call(items, fallbackId)) return fallbackId;
  return null;
}

function resolveAvailableModItemId(game, def) {
  const inv = game?.inv;
  if (!inv || !def) return null;
  const cands = [def.itemId, ...(def.altItemIds || [])];
  for (const cid of cands) {
    if (cid && (Number(inv[cid]) || 0) >= 1) return cid;
  }
  return null;
}

export function ensureScavengeModState(game) {
  if (!game || typeof game !== 'object') return createEmptyScavengeModState();
  if (!isPlainObj(game.scavengeMod)) {
    game.scavengeMod = createEmptyScavengeModState();
  }
  const st = game.scavengeMod;
  if (!isPlainObj(st.modsByEquip)) st.modsByEquip = {};
  if (!isPlainObj(st.magazines)) st.magazines = {};
  if (!Array.isArray(st.completedSources)) st.completedSources = [];
  if (!Array.isArray(st.investigations)) st.investigations = [];
  if (!Array.isArray(st.pendingSounds)) st.pendingSounds = [];
  if (!Array.isArray(st.soundWaves)) st.soundWaves = [];
  if (!isStrictFiniteNum(st._nextWaveSeq) || st._nextWaveSeq < 1) st._nextWaveSeq = 1;
  if (!isStrictFiniteNum(st._lastTickSim)) st._lastTickSim = -1;
  if (!Array.isArray(game.soundWaves)) game.soundWaves = st.soundWaves;
  return st;
}

export function resetScavengeModState(game) {
  if (!game || typeof game !== 'object') return { ok: false };
  game.scavengeMod = createEmptyScavengeModState();
  game.soundWaves = game.scavengeMod.soundWaves;
  return { ok: true };
}

export function getWeaponMods(game, weaponId) {
  const st = ensureScavengeModState(game);
  if (!weaponId || typeof weaponId !== 'string' || FORBIDDEN_KEYS.has(weaponId)) return [];
  const list = st.modsByEquip[weaponId];
  return Array.isArray(list) ? list.filter(id => VALID_MOD_IDS.has(id)) : [];
}

export function getWeaponModModifiers(game, weaponId) {
  const mods = getWeaponMods(game, weaponId);
  const out = {
    modIds: mods,
    noiseMult: 1.0,
    magMult: 1.0,
    projSpeedMult: 1.0,
    dmgMult: 1.0,
    critBonus: 0,
    qiOnHit: 0,
    silenced: false,
  };
  for (const id of mods) {
    const def = WEAPON_MOD_DEFS[id];
    if (!def) continue;
    if (def.noiseMult) {
      out.noiseMult *= def.noiseMult;
      if (id === 'mod_silencer') out.silenced = true;
    }
    if (def.magMult) out.magMult *= def.magMult;
    if (def.projSpeedMult) out.projSpeedMult *= def.projSpeedMult;
    if (def.dmgMult) out.dmgMult *= def.dmgMult;
    if (def.critBonus) out.critBonus += def.critBonus;
    if (def.qiOnHit) out.qiOnHit += def.qiOnHit;
  }
  out.noiseMult = clamp(out.noiseMult, 0.15, 1.5);
  out.magMult = clamp(out.magMult, 1.0, 2.5);
  out.projSpeedMult = clamp(out.projSpeedMult, 0.8, 2.0);
  out.dmgMult = clamp(out.dmgMult, 0.8, 1.6);
  out.critBonus = clamp(out.critBonus, 0, 0.45);
  return out;
}

export function getMagazineCapacity(game, weaponId) {
  const spec = MAGAZINE_SPECS[weaponId];
  if (!spec) return 0;
  const mods = getWeaponModModifiers(game, weaponId);
  return Math.max(spec.ammoPerShot, Math.round(spec.baseCap * mods.magMult));
}

export function getMagazineState(game, weaponId) {
  const st = ensureScavengeModState(game);
  const spec = MAGAZINE_SPECS[weaponId];
  if (!spec) return null;
  const cap = getMagazineCapacity(game, weaponId);
  let loaded = st.magazines[weaponId];
  if (!isStrictFiniteNum(loaded) || loaded < 0) loaded = 0;
  loaded = Math.min(cap, Math.floor(loaded));
  st.magazines[weaponId] = loaded;
  return {
    weaponId,
    loaded,
    capacity: cap,
    ammoPerShot: spec.ammoPerShot,
    reloadSec: spec.reloadSec,
  };
}

// 严格弹药守恒装填：从 game.inv.ammo 搬入对应武器弹匣，总量恒定零刷弹！
export function reloadWeapon(game, weaponId = null) {
  if (!game) return { ok: false, reason: 'no_game' };
  const wid = weaponId || game.player?.weapon;
  const spec = MAGAZINE_SPECS[wid];
  if (!spec) return { ok: false, reason: 'no_magazine' };
  const st = ensureScavengeModState(game);
  const cap = getMagazineCapacity(game, wid);
  const cur = Math.min(cap, Math.max(0, Math.floor(Number(st.magazines[wid]) || 0)));
  const need = cap - cur;
  if (need <= 0) return { ok: true, weaponId: wid, loaded: cur, capacity: cap, added: 0 };
  const invAmmo = Math.max(0, Math.floor(Number(game.inv?.ammo) || 0));
  if (invAmmo <= 0) return { ok: false, reason: 'no_ammo', loaded: cur, capacity: cap };
  const take = Math.min(need, invAmmo);
  game.inv.ammo = invAmmo - take;
  st.magazines[wid] = cur + take;
  const aMods = getAnatomyModifiers(game);
  const effReloadSec = Number((spec.reloadSec / Math.max(0.45, aMods.reloadSpeedMult || 1.0)).toFixed(2));
  if (game.player) {
    game.player.atkCd = Math.max(game.player.atkCd || 0, Math.min(0.65, effReloadSec * 0.45));
    game.spawnFloat?.(game.player.x, game.player.y - 24, `🔄 换弹 ${st.magazines[wid]}/${cap}`, '#fbbf24');
  }
  game.audio?.play?.('disassemble_clink');
  return { ok: true, weaponId: wid, loaded: st.magazines[wid], capacity: cap, added: take, reloadSec: effReloadSec };
}

// 严格弹药守恒射击扣弹：优先耗弹匣，弹匣不足时自动用背包弹药补装，确保总弹量 100% 守恒！
export function consumeMagazineRound(game, weaponId, ammoCost = 1) {
  const cost = Math.max(1, Math.floor(Number(ammoCost) || 1));
  if (!game) return { ok: false, reason: 'no_game' };
  const spec = MAGAZINE_SPECS[weaponId];
  if (!spec) {
    const have = Math.max(0, Math.floor(Number(game.inv?.ammo) || 0));
    if (have < cost) return { ok: false, reason: 'no_ammo', have, need: cost };
    game.inv.ammo = have - cost;
    return { ok: true, reloaded: false, remainingInv: game.inv.ammo };
  }

  const st = ensureScavengeModState(game);
  const cap = getMagazineCapacity(game, weaponId);
  let loaded = Math.min(cap, Math.max(0, Math.floor(Number(st.magazines[weaponId]) || 0)));
  let reloaded = false;
  if (loaded < cost) {
    const invAmmo = Math.max(0, Math.floor(Number(game.inv?.ammo) || 0));
    if (loaded + invAmmo < cost) {
      return { ok: false, reason: 'no_ammo', loaded, invAmmo, need: cost };
    }
    const take = Math.min(cap - loaded, invAmmo);
    game.inv.ammo = invAmmo - take;
    loaded += take;
    reloaded = true;
  }
  loaded -= cost;
  st.magazines[weaponId] = loaded;
  return { ok: true, reloaded, loaded, capacity: cap, remainingInv: Math.max(0, Math.floor(Number(game.inv?.ammo) || 0)) };
}

function resolveModId(rawId) {
  if (typeof rawId !== 'string' || !rawId) return null;
  if (VALID_MOD_IDS.has(rawId)) return rawId;
  for (const [id, def] of Object.entries(WEAPON_MOD_DEFS)) {
    if (def.itemId === rawId || (def.altItemIds && def.altItemIds.includes(rawId))) return id;
  }
  return null;
}

export function installWeaponMod(game, weaponId, rawModId, opts = null) {
  if (!game || typeof weaponId !== 'string' || FORBIDDEN_KEYS.has(weaponId)) {
    return { ok: false, reason: 'invalid_weapon' };
  }
  const modId = resolveModId(rawModId);
  if (!modId) {
    return { ok: false, reason: 'invalid_mod' };
  }
  const wepDef = EQUIPMENT?.weapons?.[weaponId] || CFG.EQUIPMENT?.weapons?.[weaponId];
  if (!wepDef) return { ok: false, reason: 'unknown_weapon' };
  const modDef = WEAPON_MOD_DEFS[modId];
  if (!modDef.compatTypes.includes(wepDef.type)) {
    return { ok: false, reason: 'incompatible_weapon', weaponId, modId, message: `【${modDef.name}】不适用于【${wepDef.name}】` };
  }

  const st = ensureScavengeModState(game);
  const curList = Array.isArray(st.modsByEquip[weaponId]) ? [...st.modsByEquip[weaponId]] : [];
  if (curList.includes(modId)) {
    return { ok: false, reason: 'already_installed', weaponId, modId };
  }

  // Enforce one mod per slot on the same weapon
  const sameSlotIdx = curList.findIndex(id => WEAPON_MOD_DEFS[id]?.slot === modDef.slot);
  if (sameSlotIdx !== -1 && !opts?.replace) {
    return { ok: false, reason: 'slot_occupied', slot: modDef.slot, existing: curList[sameSlotIdx] };
  }

  let usedItemId = null;
  if (!opts?.free && !game._devGodMode) {
    usedItemId = resolveAvailableModItemId(game, modDef);
    if (!usedItemId) {
      return { ok: false, reason: 'missing_item', need: modDef.itemId, modId };
    }
    game.inv[usedItemId] = Math.max(0, (Number(game.inv[usedItemId]) || 0) - 1);
  }

  if (sameSlotIdx !== -1) {
    const oldId = curList[sameSlotIdx];
    curList.splice(sameSlotIdx, 1);
    const oldDef = WEAPON_MOD_DEFS[oldId];
    if (oldDef && game.inv) {
      const refId = resolveRegisteredItem(oldDef.itemId) || oldDef.itemId;
      if (typeof game.addItem === 'function') game.addItem(refId, 1);
      else game.inv[refId] = (Number(game.inv[refId]) || 0) + 1;
    }
  }
  curList.push(modId);
  st.modsByEquip[weaponId] = curList;
  unlockScavengeSystem(game);
  game.audio?.play?.('disassemble_clink');
  game.toast?.(`🔧 已为【${wepDef.name}】加装【${modDef.name}】！`, 'good');
  return { ok: true, weaponId, modId, mods: [...curList], usedItemId };
}

export function removeWeaponMod(game, weaponId, rawModId, opts = null) {
  if (!game || typeof weaponId !== 'string' || FORBIDDEN_KEYS.has(weaponId)) {
    return { ok: false, reason: 'invalid_weapon' };
  }
  const modId = resolveModId(rawModId);
  if (!modId) {
    return { ok: false, reason: 'invalid_mod' };
  }
  const st = ensureScavengeModState(game);
  const curList = Array.isArray(st.modsByEquip[weaponId]) ? st.modsByEquip[weaponId] : [];
  const idx = curList.indexOf(modId);
  if (idx === -1) return { ok: false, reason: 'not_installed', weaponId, modId };
  curList.splice(idx, 1);
  st.modsByEquip[weaponId] = curList;

  // 严格弹药守恒：卸下扩容弹匣若导致弹匣超容，多余弹药原数退回 game.inv.ammo！
  let refundedAmmo = 0;
  if (modId === 'mod_ext_mag' && MAGAZINE_SPECS[weaponId]) {
    const newCap = getMagazineCapacity(game, weaponId);
    const curLoaded = Math.max(0, Math.floor(Number(st.magazines[weaponId]) || 0));
    if (curLoaded > newCap) {
      refundedAmmo = curLoaded - newCap;
      st.magazines[weaponId] = newCap;
      if (game.inv) game.inv.ammo = (Number(game.inv.ammo) || 0) + refundedAmmo;
    }
  }

  const modDef = WEAPON_MOD_DEFS[modId];
  if (opts?.refund !== false && game.inv && modDef) {
    const refId = resolveRegisteredItem(modDef.itemId) || modDef.itemId;
    if (typeof game.addItem === 'function') game.addItem(refId, 1);
    else game.inv[refId] = (Number(game.inv[refId]) || 0) + 1;
  }
  game.audio?.play?.('disassemble_clink');
  return { ok: true, weaponId, modId, mods: [...curList], refundedAmmo };
}

export function onWeaponHit(game, weaponId, enemy = null) {
  if (!game || !weaponId) return 0;
  const mods = getWeaponModModifiers(game, weaponId);
  if (mods.qiOnHit > 0 && game.player) {
    const maxQi = Number(game.player.maxQi) || 100;
    const before = Number(game.player.qi) || 0;
    game.player.qi = Math.min(maxQi, before + mods.qiOnHit);
    return Math.max(0, game.player.qi - before);
  }
  return 0;
}

function findAuthoritativeWreck(game, wreckId, tx, ty) {
  const wrecks = game?.megastructures?.wrecks;
  if (!Array.isArray(wrecks) || wrecks.length === 0) return null;
  for (const w of wrecks) {
    if (!w || typeof w !== 'object') continue;
    if (wreckId && w.id === wreckId) return w;
    if (Number.isFinite(tx) && Number.isFinite(ty) && Number.isFinite(w.anchorTx) && Number.isFinite(w.anchorTy)) {
      const ww = Math.max(1, Math.floor(w.width || 3));
      const wh = Math.max(1, Math.floor(w.height || 3));
      if (tx >= w.anchorTx && tx < w.anchorTx + ww && ty >= w.anchorTy && ty < w.anchorTy + wh) {
        return w;
      }
    }
  }
  return null;
}

export function disassembleTarget(game, target, opts = null) {
  if (!game || !target) return { ok: false, reason: 'invalid_target' };
  const st = ensureScavengeModState(game);
  const aMods = getAnatomyModifiers(game);
  const powerMode = opts?.mode === 'power';
  const bonusMult = aMods.disassembleBonusMult || 1.0;

  let recipeKey = null;
  let sourceKey = null;
  let verifiedWorldSource = false;
  let wx = game.player?.x ?? 0;
  let wy = game.player?.y ?? 0;
  let tileRef = null;
  let wreckRef = null;

  const activeWorld = (typeof game.getCurrentWorld === 'function' ? game.getCurrentWorld() : null)
    || game.worlds?.[game.activeLayer || 'surface']
    || game.worlds?.surface
    || null;
  const world = activeWorld;

  if (typeof target === 'string') {
    recipeKey = target;
  } else if (isPlainObj(target)) {
    const hasExplicitTileProp = Object.prototype.hasOwnProperty.call(target, 'tile') && target.tile !== undefined;
    if (target.kind === 'item' && typeof target.itemId === 'string') {
      recipeKey = target.itemId;
    } else if (target.kind === 'crash_wreck' || target.wreckId) {
      recipeKey = 'crash_wreck';
      if (game.activeLayer && game.activeLayer !== 'surface') {
        return { ok: false, reason: 'no_active_wreck' };
      }
      const rawTileLike = isPlainObj(target.tile) ? target.tile : target;
      const wtx = Number.isFinite(rawTileLike?.tx) ? Math.floor(rawTileLike.tx) : (Number.isFinite(rawTileLike?.x) ? Math.floor(rawTileLike.x) : (Number.isFinite(target.tx) ? Math.floor(target.tx) : NaN));
      const wty = Number.isFinite(rawTileLike?.ty) ? Math.floor(rawTileLike.ty) : (Number.isFinite(rawTileLike?.y) ? Math.floor(rawTileLike.y) : (Number.isFinite(target.ty) ? Math.floor(target.ty) : NaN));
      if (hasExplicitTileProp) {
        const liveWreckTile = (activeWorld && Number.isSafeInteger(wtx) && Number.isSafeInteger(wty))
          ? getTile(activeWorld, wtx, wty, false)
          : null;
        if (!liveWreckTile || target.tile !== liveWreckTile) {
          return { ok: false, reason: 'detached_tile' };
        }
      }
      wreckRef = findAuthoritativeWreck(game, typeof target.wreckId === 'string' ? target.wreckId : null, wtx, wty);
      if (wreckRef) {
        if (wreckRef.salvaged || (Number.isFinite(wreckRef.stagesRemaining) && wreckRef.stagesRemaining <= 0)) {
          return { ok: false, reason: 'already_disassembled', sourceKey: `wreck_${wreckRef.id}` };
        }
        sourceKey = `wreck_${wreckRef.id}`;
        verifiedWorldSource = true;
        wx = (wreckRef.anchorTx + Math.floor((wreckRef.width || 3) / 2)) * TILE_SIZE + 16;
        wy = (wreckRef.anchorTy + Math.floor((wreckRef.height || 3) / 2)) * TILE_SIZE + 16;
      } else if (activeWorld && Number.isFinite(wtx) && Number.isFinite(wty)) {
        tileRef = getTile(activeWorld, wtx, wty, false);
        const hasLiveTileWreck = !!(
          (tileRef?.wreck && !tileRef.wreck.disassembled)
          || tileRef?.building?.id === 'crash_wreck'
          || tileRef?.megaFootprint?.kind === 'crash_wreck'
        );
        if (hasLiveTileWreck) {
          const fpId = tileRef?.megaFootprint?.id || tileRef?.wreck?.id;
          sourceKey = `wreck_${fpId || `${tileRef.x},${tileRef.y}`}`;
          verifiedWorldSource = true;
          wx = tileRef.x * TILE_SIZE + 16;
          wy = tileRef.y * TILE_SIZE + 16;
        }
      }
      if (!verifiedWorldSource) {
        return { ok: false, reason: 'no_active_wreck' };
      }
    } else {
      // Extra-02：严禁信任调用方传入的脱节 target.tile / 伪造地块对象！必须从权威 activeWorld.getTile(tx, ty) 实查活体地块并校验同源！
      const rawTileLike = isPlainObj(target.tile) ? target.tile : target;
      const candTx = Number.isSafeInteger(rawTileLike?.tx)
        ? rawTileLike.tx
        : (Number.isSafeInteger(rawTileLike?.x)
          ? rawTileLike.x
          : (Number.isSafeInteger(target.tx) ? target.tx : null));
      const candTy = Number.isSafeInteger(rawTileLike?.ty)
        ? rawTileLike.ty
        : (Number.isSafeInteger(rawTileLike?.y)
          ? rawTileLike.y
          : (Number.isSafeInteger(target.ty) ? target.ty : null));
      const liveTile = (activeWorld && candTx !== null && candTy !== null)
        ? getTile(activeWorld, candTx, candTy, false)
        : null;
      if (hasExplicitTileProp && (!liveTile || target.tile !== liveTile)) {
        return { ok: false, reason: 'detached_tile' };
      }
      if (!hasExplicitTileProp && (target.ruin || target.wreck || target.megaFootprint || target.building) && (!liveTile || target !== liveTile)) {
        return { ok: false, reason: 'detached_tile' };
      }
      tileRef = liveTile;
      if (tileRef?.ruin) {
        recipeKey = Object.prototype.hasOwnProperty.call(DISASSEMBLE_RECIPES, tileRef.ruin.kind) ? tileRef.ruin.kind : 'ruin_hardware';
        sourceKey = `ruin_${tileRef.x},${tileRef.y}`;
        verifiedWorldSource = true;
        wx = tileRef.x * TILE_SIZE + 16;
        wy = tileRef.y * TILE_SIZE + 16;
      } else if (tileRef && ((tileRef.wreck && !tileRef.wreck.disassembled) || tileRef.building?.id === 'crash_wreck' || tileRef.megaFootprint?.kind === 'crash_wreck')) {
        recipeKey = 'crash_wreck';
        wreckRef = findAuthoritativeWreck(game, tileRef.megaFootprint?.id || tileRef.wreck?.id || null, tileRef.x, tileRef.y);
        if (wreckRef && (wreckRef.salvaged || (Number.isFinite(wreckRef.stagesRemaining) && wreckRef.stagesRemaining <= 0))) {
          return { ok: false, reason: 'already_disassembled', sourceKey: `wreck_${wreckRef.id}` };
        }
        sourceKey = `wreck_${wreckRef?.id || tileRef.megaFootprint?.id || tileRef.wreck?.id || `${tileRef.x},${tileRef.y}`}`;
        verifiedWorldSource = true;
        wx = tileRef.x * TILE_SIZE + 16;
        wy = tileRef.y * TILE_SIZE + 16;
      } else if (typeof target.recipeKey === 'string') {
        recipeKey = target.recipeKey;
      }
    }
  }

  const spec = recipeKey && Object.prototype.hasOwnProperty.call(DISASSEMBLE_RECIPES, recipeKey)
    ? DISASSEMBLE_RECIPES[recipeKey]
    : null;
  if (!spec) return { ok: false, reason: 'not_disassemblable', recipeKey };

  // 补遗 B：世界实体配方严禁凭空调用领奖！必须核验真实存活废墟/权威坠骸台账；背包配方必须严格正消耗！
  if (spec.worldOnly) {
    if (!verifiedWorldSource || !sourceKey) {
      return { ok: false, reason: 'missing_world_source', recipeKey };
    }
  } else {
    const reqQty = Math.floor(Number(spec.reqQty) || 0);
    if (reqQty <= 0) {
      return { ok: false, reason: 'invalid_recipe_cost', recipeKey };
    }
    if (!game._devGodMode) {
      const have = Math.floor(Number(game.inv?.[recipeKey]) || 0);
      if (have < reqQty) {
        return { ok: false, reason: 'missing_item', need: recipeKey, reqQty, have };
      }
      game.inv[recipeKey] = Math.max(0, have - reqQty);
    }
  }

  // Permanent source guard: disassembled ruin machines/wrecks cannot be re-farmed!
  if (sourceKey && (st.completedSources.includes(sourceKey) || tileRef?.ruin?.disassembled || tileRef?.wreck?.disassembled)) {
    return { ok: false, reason: 'already_disassembled', sourceKey };
  }

  if (sourceKey) {
    st.completedSources.push(sourceKey);
    if (st.completedSources.length > MAX_COMPLETED_SOURCES) {
      st.completedSources.splice(0, st.completedSources.length - MAX_COMPLETED_SOURCES);
    }
    if (tileRef?.ruin) {
      tileRef.ruin.disassembled = true;
      tileRef.ruin.looted = true;
      if (world) markTileDirty(world, tileRef);
    }
    if (tileRef?.wreck && typeof tileRef.wreck === 'object') {
      tileRef.wreck.disassembled = true;
      if (world) markTileDirty(world, tileRef);
    }
    if (wreckRef) {
      wreckRef.scavengeDisassembled = true;
    }
  }

  const gained = {};
  const floatParts = [];
  for (const entry of spec.yields) {
    const [primaryId, baseQty, fallbackId] = entry;
    const itemId = resolveRegisteredItem(primaryId, fallbackId);
    if (!itemId) continue;
    const qty = Math.max(1, Math.round(baseQty * (sourceKey ? bonusMult : 1.0)));
    if (typeof game.addItem === 'function') game.addItem(itemId, qty);
    else if (game.inv) game.inv[itemId] = (Number(game.inv[itemId]) || 0) + qty;
    gained[itemId] = (gained[itemId] || 0) + qty;
    floatParts.push(`+${qty}${CFG.ITEMS?.[itemId]?.name || itemId}`);
  }

  const baseNoise = powerMode ? (spec.powerNoise || 320) : (spec.noise || 175);
  const stealthMult = game.player?.stealth ? 0.55 : 1.0;
  const effNoiseRadius = Math.round(baseNoise * stealthMult * (aMods.noiseMult || 1.0));
  emitSoundWave(game, wx, wy, effNoiseRadius, powerMode ? 'power_disassemble' : 'disassemble', {
    silenced: effNoiseRadius < 120,
  });

  unlockScavengeSystem(game);
  game.audio?.play?.('disassemble_clink');
  game.spawnParticles?.(wx, wy, '#38bdf8', 10);
  if (floatParts.length > 0) {
    game.spawnFloat?.(wx, wy - 16, `🔧 拆解：${floatParts.join(' ')}`, '#38f9d7');
  }
  game.toast?.(`🔧 完成拆解【${spec.label}】：${floatParts.join('、')}`, 'good');
  return { ok: true, recipeKey, sourceKey, gained, noiseRadius: effNoiseRadius };
}

function tileAcousticCost(world, tx, ty) {
  const tile = getTile(world, tx, ty, false);
  if (!tile) return 99;
  if (hasMountainRock(tile)) return 99;
  if (tile.ground === 'ruin_wall') return 6;
  const b = tile.building;
  if (b && !b.blueprint) {
    if (b.id === 'brick_wall' || b.id === 'fortress_gate') return 6;
    if (b.id === 'auto_door') return b.open ? 1 : 3;
    const def = CFG.BUILDINGS?.[b.id];
    if (def?.solid) return 3;
  }
  return 1;
}

// 真实地格代价声波传播（空地=1、关门/建筑=3、废墟墙/砖墙=6、实心山岩阻断=99），扩散视觉声波环并引导未警觉敌人前往调查声源！
export function emitSoundWave(game, x, y, radius, source = 'unknown', opts = null) {
  if (!game || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const st = ensureScavengeModState(game);
  const effRadius = clamp(Math.round(Number(radius) || 0), 0, 960);
  if (effRadius < 24) return null;

  const layer = opts?.layer || game.activeLayer || 'surface';
  const silenced = !!opts?.silenced;
  const color = opts?.color || (
    source === 'explosion' || source === 'artillery' || source === 'drop_pod' ? '#f97316'
      : source === 'gunshot' ? (silenced ? '#38bdf8' : '#facc15')
      : source === 'generator' || source === 'vehicle' || source === 'factory' ? '#c084fc'
      : '#38f9d7'
  );
  const maxAge = clamp(0.45 + effRadius / 520, 0.45, 1.45);
  const wave = {
    id: `sw_${st._nextWaveSeq++}`,
    x,
    y,
    radius: effRadius,
    maxRadius: effRadius,
    currentRadius: 12,
    age: 0,
    maxAge,
    source: String(source || 'unknown').slice(0, 32),
    color,
    silenced,
    layer,
  };
  st.soundWaves.push(wave);
  while (st.soundWaves.length > MAX_ACTIVE_WAVES) st.soundWaves.shift();
  game.soundWaves = st.soundWaves;

  // Propagate sound through tile grid with Dijkstra/bucket BFS to alert nearby enemies accurately
  const world = game.worlds?.[layer] || game.getCurrentWorld?.();
  const enemies = game.enemies?.[layer] || game.getCurrentEnemies?.() || [];
  let alertedCount = 0;

  if (world && Array.isArray(enemies) && enemies.length > 0) {
    const startTx = Math.floor(x / TILE_SIZE);
    const startTy = Math.floor(y / TILE_SIZE);
    const maxCost = Math.max(1, Math.min(26, effRadius / TILE_SIZE));

    // Pre-filter candidate enemies within Euclidean bounding box before running BFS
    const candidates = [];
    for (const en of enemies) {
      if (!en || en.hp <= 0) continue;
      if (Math.hypot(en.x - x, en.y - y) <= effRadius + 24) {
        candidates.push(en);
      }
    }

    if (candidates.length > 0) {
      const distMap = new Map();
      const startKey = `${startTx},${startTy}`;
      distMap.set(startKey, 0);
      // Simple priority queue via sorted buckets (costs are small integers 1..26 -> O(V)!)
      const maxBucket = Math.ceil(maxCost);
      const buckets = Array.from({ length: maxBucket + 1 }, () => []);
      buckets[0].push([startTx, startTy]);
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

      for (let d = 0; d <= maxBucket; d++) {
        const q = buckets[d];
        for (let qi = 0; qi < q.length; qi++) {
          const [cx, cy] = q[qi];
          const ck = `${cx},${cy}`;
          if ((distMap.get(ck) ?? Infinity) < d) continue;
          for (let k = 0; k < 4; k++) {
            const nx = cx + dirs[k][0];
            const ny = cy + dirs[k][1];
            const stepCost = tileAcousticCost(world, nx, ny);
            if (stepCost >= 99) continue;
            const nd = d + stepCost;
            if (nd > maxBucket) continue;
            const nk = `${nx},${ny}`;
            if (nd < (distMap.get(nk) ?? Infinity)) {
              distMap.set(nk, nd);
              buckets[nd].push([nx, ny]);
            }
          }
        }
      }

      const priority = (source === 'explosion' || source === 'artillery' || source === 'gunshot') ? 3
        : (source === 'generator' || source === 'vehicle') ? 2 : 1;
      for (const en of candidates) {
        const etx = Math.floor(en.x / TILE_SIZE);
        const ety = Math.floor(en.y / TILE_SIZE);
        const acDist = distMap.get(`${etx},${ety}`);
        if (acDist === undefined || acDist > maxCost) continue;

        const curInv = en.investigateTarget;
        if (!curInv || priority >= (curInv.priority || 0) || (curInv.timer || 0) < 2) {
          en.investigateTarget = {
            x,
            y,
            timer: clamp(6 + (maxCost - acDist) * 0.5, 5, 14),
            source: wave.source,
            power: effRadius,
            priority,
          };
          alertedCount += 1;
          if (!en.aggro) {
            game.spawnFloat?.(en.x, en.y - 18, '❓ 循声探查', color);
          }
        }
      }
    }
  }

  if (alertedCount > 0) {
    st.investigations.unshift({ x: Math.round(x), y: Math.round(y), source: wave.source, count: alertedCount, ttl: 10 });
    if (st.investigations.length > MAX_INVESTIGATIONS) st.investigations.length = MAX_INVESTIGATIONS;
  }

  return { wave, alertedCount };
}

// Blueprint object-style alias
export function emitSound(game, payload) {
  if (!payload || typeof payload !== 'object') return null;
  const radius = Number.isFinite(payload.radius)
    ? payload.radius
    : Math.max(48, (Number(payload.power) || 10) * TILE_SIZE);
  return emitSoundWave(game, payload.x, payload.y, radius, payload.kind || payload.source || 'sound', payload);
}

export function triggerDecoyNoise(game, x, y, kind = 'generator') {
  const radius = kind === 'generator' ? 480 : 320;
  game.audio?.play?.('disassemble_clink');
  game.toast?.('📢 已启动声波诱饵装置，附近敌群正循声前往调查！', 'info');
  return emitSoundWave(game, x, y, radius, kind, { color: '#c084fc' });
}

export function updateScavengeMod(game, dt) {
  if (!game || !(dt > 0)) return null;
  const st = ensureScavengeModState(game);
  const simNow = typeof game.simElapsed === 'number' ? game.simElapsed : (Number(game.elapsed) || 0);
  if (simNow > 0 && Math.abs(simNow - st._lastTickSim) < 1e-6) {
    return st;
  }
  st._lastTickSim = simNow;

  for (let i = st.soundWaves.length - 1; i >= 0; i--) {
    const w = st.soundWaves[i];
    if (!w) { st.soundWaves.splice(i, 1); continue; }
    w.age += dt;
    const progress = clamp(w.age / Math.max(0.1, w.maxAge), 0, 1);
    w.currentRadius = 12 + (w.maxRadius - 12) * (1 - Math.pow(1 - progress, 2));
    if (w.age >= w.maxAge) {
      st.soundWaves.splice(i, 1);
    }
  }
  game.soundWaves = st.soundWaves;

  for (let i = st.investigations.length - 1; i >= 0; i--) {
    const inv = st.investigations[i];
    if (!inv) { st.investigations.splice(i, 1); continue; }
    inv.ttl = (inv.ttl || 0) - dt;
    if (inv.ttl <= 0) st.investigations.splice(i, 1);
  }
  return st;
}

export function serializeScavengeMod(game) {
  const st = ensureScavengeModState(game);
  const modsByEquip = {};
  for (const [wid, list] of Object.entries(st.modsByEquip)) {
    if (FORBIDDEN_KEYS.has(wid) || !Array.isArray(list)) continue;
    const clean = list.filter(id => typeof id === 'string' && VALID_MOD_IDS.has(id)).slice(0, 5);
    if (clean.length > 0) modsByEquip[wid] = clean;
  }
  const magazines = {};
  for (const [wid, cnt] of Object.entries(st.magazines)) {
    if (FORBIDDEN_KEYS.has(wid) || !Object.prototype.hasOwnProperty.call(MAGAZINE_SPECS, wid)) continue;
    if (isStrictFiniteNum(cnt) && cnt >= 0) {
      magazines[wid] = Math.floor(cnt);
    }
  }
  return {
    v: 1,
    modsByEquip,
    magazines,
    completedSources: st.completedSources
      .filter(s => typeof s === 'string' && s.length > 0 && s.length <= 80)
      .slice(-MAX_COMPLETED_SOURCES),
    investigations: st.investigations
      .filter(iv => isPlainObj(iv) && isStrictFiniteNum(iv.x) && isStrictFiniteNum(iv.y))
      .slice(0, MAX_INVESTIGATIONS)
      .map(iv => ({
        x: Math.round(iv.x),
        y: Math.round(iv.y),
        source: typeof iv.source === 'string' ? iv.source.slice(0, 32) : 'sound',
        count: Math.max(0, Math.floor(Number(iv.count) || 0)),
        ttl: Math.max(0, Math.round((Number(iv.ttl) || 0) * 10) / 10),
      })),
    pendingSounds: [],
  };
}

export function validateScavengeModPayload(raw) {
  if (raw === null || raw === undefined) {
    return { ok: true, data: createEmptyScavengeModState() };
  }
  if (!isPlainObj(raw)) {
    return { ok: false, error: '[scavengeMod] payload must be a plain object' };
  }
  const src = Object.prototype.hasOwnProperty.call(raw, 'scavengeMod') ? raw.scavengeMod : raw;
  if (src === null || src === undefined) {
    return { ok: true, data: createEmptyScavengeModState() };
  }
  if (!isPlainObj(src)) {
    return { ok: false, error: '[scavengeMod] section must be a plain object' };
  }
  if (src.v !== undefined && (!Number.isSafeInteger(src.v) || src.v < 1 || src.v > 5)) {
    return { ok: false, error: '[scavengeMod] invalid schema version v' };
  }

  const next = createEmptyScavengeModState();

  if (src.modsByEquip !== undefined) {
    if (!isPlainObj(src.modsByEquip)) return { ok: false, error: '[scavengeMod] modsByEquip must be a plain object' };
    for (const [wid, list] of Object.entries(src.modsByEquip)) {
      if (FORBIDDEN_KEYS.has(wid)) continue;
      if (!Array.isArray(list)) return { ok: false, error: `[scavengeMod] modsByEquip["${wid}"] must be an array` };
      const clean = [];
      const usedSlots = new Set();
      for (const rawMid of list) {
        const mid = resolveModId(rawMid);
        if (!mid) {
          return { ok: false, error: `[scavengeMod] invalid mod id in "${wid}"` };
        }
        const slot = WEAPON_MOD_DEFS[mid].slot;
        if (!VALID_SLOTS.has(slot) || usedSlots.has(slot)) {
          return { ok: false, error: `[scavengeMod] duplicate mod slot "${slot}" on "${wid}"` };
        }
        usedSlots.add(slot);
        clean.push(mid);
      }
      if (clean.length > 0) next.modsByEquip[wid] = clean;
    }
  }

  if (src.magazines !== undefined) {
    if (!isPlainObj(src.magazines)) return { ok: false, error: '[scavengeMod] magazines must be a plain object' };
    for (const [wid, cnt] of Object.entries(src.magazines)) {
      if (FORBIDDEN_KEYS.has(wid)) continue;
      if (!isStrictFiniteNum(cnt) || cnt < 0 || !Number.isInteger(cnt) || cnt > 200) {
        return { ok: false, error: `[scavengeMod] invalid magazine count for "${wid}"` };
      }
      if (Object.prototype.hasOwnProperty.call(MAGAZINE_SPECS, wid)) {
        next.magazines[wid] = cnt;
      }
    }
  }

  if (src.completedSources !== undefined) {
    if (!Array.isArray(src.completedSources)) return { ok: false, error: '[scavengeMod] completedSources must be an array' };
    for (const s of src.completedSources) {
      if (typeof s !== 'string' || s.length === 0 || s.length > 80) {
        return { ok: false, error: '[scavengeMod] invalid completedSources entry' };
      }
      if (!next.completedSources.includes(s)) next.completedSources.push(s);
    }
    if (next.completedSources.length > MAX_COMPLETED_SOURCES) {
      next.completedSources = next.completedSources.slice(-MAX_COMPLETED_SOURCES);
    }
  }

  if (src.investigations !== undefined) {
    if (!Array.isArray(src.investigations)) return { ok: false, error: '[scavengeMod] investigations must be an array' };
    for (const iv of src.investigations) {
      if (!isPlainObj(iv)) return { ok: false, error: '[scavengeMod] investigation entry must be a plain object' };
      if (!isStrictFiniteNum(iv.x) || !isStrictFiniteNum(iv.y)) {
        return { ok: false, error: '[scavengeMod] investigation coordinates must be finite numbers' };
      }
      if (iv.source !== undefined && typeof iv.source !== 'string') {
        return { ok: false, error: '[scavengeMod] investigation source must be string' };
      }
      if (iv.count !== undefined && (!isStrictFiniteNum(iv.count) || iv.count < 0)) {
        return { ok: false, error: '[scavengeMod] invalid investigation count' };
      }
      if (iv.ttl !== undefined && (!isStrictFiniteNum(iv.ttl) || iv.ttl < 0)) {
        return { ok: false, error: '[scavengeMod] invalid investigation ttl' };
      }
      if (next.investigations.length < MAX_INVESTIGATIONS) {
        next.investigations.push({
          x: iv.x,
          y: iv.y,
          source: (iv.source || 'sound').slice(0, 32),
          count: iv.count !== undefined ? Math.floor(iv.count) : 0,
          ttl: iv.ttl ?? 5,
        });
      }
    }
  }

  if (src.pendingSounds !== undefined) {
    if (!Array.isArray(src.pendingSounds)) {
      return { ok: false, error: '[scavengeMod] pendingSounds must be an array' };
    }
    for (const ps of src.pendingSounds) {
      if (!isPlainObj(ps) || !isStrictFiniteNum(ps.x) || !isStrictFiniteNum(ps.y)) {
        return { ok: false, error: '[scavengeMod] invalid pendingSounds entry' };
      }
    }
  }

  return { ok: true, data: next };
}

export function hydrateScavengeMod(game, data) {
  if (!game || typeof game !== 'object') return createEmptyScavengeModState();
  const check = validateScavengeModPayload(data);
  if (!check.ok) {
    throw new TypeError(check.error);
  }
  game.scavengeMod = check.data;
  game.soundWaves = game.scavengeMod.soundWaves;
  return game.scavengeMod;
}

export function getScavengeModSummary(game) {
  const st = ensureScavengeModState(game);
  const curWep = game?.player?.weapon || 'wood_sword';
  return {
    unlocked: !!game?.unlockedSystems?.includes?.('scavenge_mod')
      || Object.keys(st.modsByEquip).length > 0
      || st.completedSources.length > 0,
    weaponId: curWep,
    equippedMods: getWeaponMods(game, curWep).map(id => WEAPON_MOD_DEFS[id]),
    weaponModifiers: getWeaponModModifiers(game, curWep),
    magazine: getMagazineState(game, curWep),
    completedCount: st.completedSources.length,
    activeWaveCount: st.soundWaves.length,
  };
}

// Blueprint standard lifecycle aliases
export const init = ensureScavengeModState;
export const tick = updateScavengeMod;
export const serialize = serializeScavengeMod;
export const validate = validateScavengeModPayload;
export const hydrate = hydrateScavengeMod;
export const reset = resetScavengeModState;
