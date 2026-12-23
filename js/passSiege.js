// 《灵枢纪元》v2.9 支柱 I —— 四关镇山河 & 标志性垂直切片《南关一夜》
// 管理四大规范山隘（北关·听雪关 / 西关·铸岳关 / 东关·归墟关 / 南关·渡云关）的守将任命、城防评估、
// 活态多阶段攻关（侦察 → 示警 → 列阵 → 攻关 → 退兵/突破 → 战后重建）、关市商道税赋，
// 以及多结局叙事切片《南关一夜》（死守渡口凝聚【归灯誓】 / 急封灵门保城防 / 鸣钟安抚洄岫凝聚【敬山礼】）。

import { TILE_SIZE, BUILDINGS, ENEMY_TYPES, ITEMS, SEASONS, WEATHERS } from './config.js';
import * as WorldMod from './world.js';
import { createEnemy, createDisciple } from './entities.js';
import * as Kinship from './kinship.js';
import * as FormationMod from './formation.js';
import * as Portraits from './portraits.js';
import * as EcologyMod from './ecology.js';
import * as TraditionsMod from './traditions.js';

let _ecologyOverride = null;
let _traditionsOverride = null;

export function bindPassSiegeModules({ ecology = null, traditions = null } = {}) {
  if (ecology) _ecologyOverride = ecology;
  if (traditions) _traditionsOverride = traditions;
}

function getEcologyMod(game) {
  return game?._ecologyMod || _ecologyOverride || EcologyMod;
}

function getTraditionsMod(game) {
  return game?._traditionsMod || _traditionsOverride || TraditionsMod;
}

export const PASS_IDS = ['north', 'west', 'east', 'south'];

export const PASS_META = {
  north: {
    id: 'north',
    baseName: '北关·听雪关',
    shortName: '听雪关',
    basinId: 'north',
    basinName: '听雪谷',
    guardianId: 'guardian_frost_stag',
    guardianName: '霜角天鹿',
    direction: '北',
    threatLabel: '北境劫修与雪原异兽',
    factionHint: 'sword',
    color: '#7dd3fc',
    icon: '❄️',
    enemyPool: ['raider', 'runner_zombie', 'shield_sentinel', 'zombie'],
    fallbackAnchor: { tx: 44, ty: 14 },
  },
  west: {
    id: 'west',
    baseName: '西关·铸岳关',
    shortName: '铸岳关',
    basinId: 'west',
    basinName: '铸岳岭',
    guardianId: 'guardian_furnace_rhino',
    guardianName: '吞炉玄犀',
    direction: '西',
    threatLabel: '赤炎重工掠矿前锋',
    factionHint: 'corp',
    color: '#fb923c',
    icon: '⚒️',
    enemyPool: ['raider', 'shield_sentinel', 'cave_golem', 'volatile_golem'],
    fallbackAnchor: { tx: 14, ty: 44 },
  },
  east: {
    id: 'east',
    baseName: '东关·归墟关',
    shortName: '归墟关',
    basinId: 'east',
    basinName: '归墟道',
    guardianId: 'guardian_hundred_eye',
    guardianName: '百目遗傀',
    direction: '东',
    threatLabel: '旧世废墟游荡尸潮与遗傀',
    factionHint: 'undead',
    color: '#c084fc',
    icon: '🏚️',
    enemyPool: ['zombie', 'runner_zombie', 'cave_golem', 'shadow_splitter'],
    fallbackAnchor: { tx: 74, ty: 44 },
  },
  south: {
    id: 'south',
    baseName: '南关·渡云关',
    shortName: '渡云关',
    basinId: 'south',
    basinName: '渡云泽',
    guardianId: 'guardian_spring_salamander',
    guardianName: '负泉巨螈·洄岫',
    direction: '南',
    threatLabel: '南疆渡口流寇与暗泉异变',
    factionHint: 'merchant',
    color: '#34d399',
    icon: '🌊',
    enemyPool: ['raider', 'runner_zombie', 'qi_leech_priest', 'zombie'],
    fallbackAnchor: { tx: 44, ty: 74 },
  },
};

export const SIEGE_PHASES = ['scout', 'warning', 'muster', 'assault', 'retreat', 'breach', 'rebuild'];

const PHASE_LABELS = {
  scout: '敌军侦察',
  warning: '关钟示警',
  muster: '隘口列阵',
  assault: '铁血攻关',
  retreat: '敌军退兵',
  breach: '关隘失守',
  rebuild: '战后修缮',
};

let _passChronSeq = 1;
let _southPassPromptSeq = 1;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isPlainObject(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.toString.call(v) === '[object Object]';
}

function getGameSessionGen(game) {
  return Number.isFinite(game?._sessionGen) ? game._sessionGen : 0;
}

function isEnemyOfSiege(e, siege) {
  if (!e || !siege || typeof siege.tag !== 'string' || !siege.tag) return false;
  return e._passSiegeTag === siege.tag || e.waveTag === siege.tag || e._southPassTag === siege.tag;
}

function despawnPassSiegeEnemies(game, tag, passId = null) {
  if ((!tag && !passId) || !Array.isArray(game?.enemies?.surface)) return 0;
  const before = game.enemies.surface.length;
  game.enemies.surface = game.enemies.surface.filter((e) => {
    if (!e) return false;
    if (tag && (e._passSiegeTag === tag || e.waveTag === tag || e._southPassTag === tag)) return false;
    if (!tag && passId && (e.passSiegeId === passId || e._passId === passId)) return false;
    return true;
  });
  return before - game.enemies.surface.length;
}

/** v3.5.0 结算攻关波次存活敌军归属：retreat 退兵统一移除；breach 突破正式移交为地表自由劫匪并剥离全部旧波次标签 */
function settlePassSiegeWaveEnemies(game, siege, mode = 'retreat') {
  if (!siege || !Array.isArray(game?.enemies?.surface)) return 0;
  // 前十日普通攻关告破后袭军携掠撤离，保留关损而不是留一群无期限追杀的散兵。
  if (mode === 'retreat' || (siege.day <= 10 && !siege.isSouthPassSlice)) {
    const removed = despawnPassSiegeEnemies(game, siege.tag);
    siege.remaining = 0;
    return removed;
  }
  let handedOff = 0;
  for (const en of game.enemies.surface) {
    if (!en || !isEnemyOfSiege(en, siege)) continue;
    delete en._passSiegeTag;
    delete en.waveTag;
    delete en._southPassTag;
    delete en._passId;
    delete en.passSiegeId;
    en.breachRaider = true;
    en.formerPassSiegeTag = siege.tag;
    en.aggro = true;
    handedOff++;
  }
  siege.remaining = 0;
  return handedOff;
}

/** P1-11：显式遣散并清理当前活跃攻关及其全部敌军，彻底杜绝强切/强启剧情产生孤儿波次 */
function dismissActivePassSiege(game, reason = 'superseded') {
  const st = game?.passSiege;
  const prev = st?.activeSiege;
  if (!prev) return { dismissed: false, removedEnemies: 0 };
  const removedEnemies = despawnPassSiegeEnemies(game, prev.tag, prev.passId);
  const prevName = getPassDisplayName(game, prev.passId);
  st.activeSiege = null;
  if (removedEnemies > 0) {
    game.addLog?.(`🏔️ 原【${prevName}】攻关敌军（${removedEnemies} 名）已撤出战区，战局转入新阶段。`, 'warn');
  }
  return { dismissed: true, prevPassId: prev.passId, prevTag: prev.tag, removedEnemies, reason };
}

function getTraditionModsSafe(game) {
  try {
    const tm = getTraditionsMod(game);
    if (typeof tm?.getTraditionModifiers === 'function') {
      return tm.getTraditionModifiers(game) || {};
    }
  } catch (_) {}
  return {};
}

function findSafeRefugeeSpawn(world, anchors) {
  if (!world || typeof WorldMod.findReachableSpawn !== 'function') return null;
  const pt = WorldMod.findReachableSpawn(world, {
    origin: anchors.inner,
    target: anchors.sect,
    reachTarget: anchors.sect,
    unit: 'px',
    minDistance: 0,
    maxDistance: 160,
    clearanceRadius: 0,
    avoidRock: true,
    isHostile: false,
  }) || WorldMod.findReachableSpawn(world, {
    origin: anchors.sect,
    target: anchors.inner,
    reachTarget: anchors.sect,
    unit: 'px',
    minDistance: 0,
    maxDistance: 220,
    clearanceRadius: 0,
    avoidRock: true,
    isHostile: false,
  });
  return (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) ? pt : null;
}

function isPermanentLivingDisciple(d) {
  if (!d || typeof d !== 'object') return false;
  if (typeof Kinship.isPermanentDisciple === 'function' && !Kinship.isPermanentDisciple(d)) return false;
  if (d._isAllyReinforcement || d.isAllyReinforcement || d._temporaryAlly) return false;
  if (d.dead || !(Number(d.hp) > 0)) return false;
  return true;
}

function unlockCycle5Flag(game, key) {
  if (!game || !key) return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes(key)) game.unlockedSystems.push(key);
}

function appendPassChronicle(game, text, tag = 'battle', meta = null) {
  if (!game || !text) return null;
  const season = SEASONS[game.seasonIdx || 0]?.name || '春·清明';
  const day = Math.max(1, Math.floor(game.day || 1));
  const entry = {
    id: meta?.id || `ch_pass_${tag}_${day}_${Date.now().toString(36)}_${_passChronSeq++}`,
    year: Math.max(1, Math.floor(game.year || 1)),
    day,
    season,
    category: meta?.category || (tag === 'battle' ? 'battle' : 'milestone'),
    tag,
    icon: meta?.icon || '🏔️',
    title: meta?.title || '四关镇山河',
    text,
    actors: Array.isArray(meta?.actors) ? meta.actors : [],
    cause: meta?.cause || '山隘攻防',
    outcome: meta?.outcome || '',
  };
  if (typeof Kinship.appendSectChronicle === 'function') {
    return Kinship.appendSectChronicle(game, entry);
  }
  if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
  game.sectChronicle.unshift(entry);
  if (game.sectChronicle.length > 80) game.sectChronicle.length = 80;
  return entry;
}

function createDefaultPassRecord(passId) {
  const meta = PASS_META[passId] || PASS_META.south;
  return {
    id: meta.id,
    baseName: meta.baseName,
    customName: null,
    namedFor: null,
    commanderId: null,
    commanderLifeId: null,
    commanderName: null,
    victories: 0,
    breaches: 0,
    lastSiegeDay: null,
    morale: 80,
    fortificationScore: 0,
    bellCount: 0,
    gatehouseCount: 0,
    hasMemorial: false,
    rebuildingUntilDay: 0,
  };
}

function createDefaultSouthPassSlice() {
  return {
    status: 'idle', // 'idle' | 'awaiting_choice' | 'combat' | 'resolved'
    triggeredDay: null,
    resolvedDay: null,
    choice: null,   // 'hold_open' | 'seal_gate' | 'pacify_spring'
    outcome: null,  // 'victory' | 'breach' | 'sealed' | 'pacified' | null
    commanderId: null,
    commanderName: null,
    refugeesSaved: 0,
    waveTag: null,
    namedPass: null,
    pendingNamedPass: null,
    chronicleLogged: false,
    guardianOwned: false,
    guardianEncounterId: null,
    _promptToken: null,
    _sessionGen: 0,
    _hydratedPending: false,
    _hydratedAtGen: null,
    _worldRef: null,
  };
}

function getWorldPassRecord(game, passId) {
  const w = game?.worlds?.surface;
  if (!w) return null;
  if (typeof WorldMod.getPass === 'function') {
    try {
      const p = WorldMod.getPass(w, passId);
      if (p) return p;
    } catch (_) {}
  }
  if (w.passes && typeof w.passes === 'object' && !Array.isArray(w.passes)) {
    return w.passes[passId] || null;
  }
  if (Array.isArray(w.passes)) {
    return w.passes.find((p) => p && p.id === passId) || null;
  }
  return null;
}

function syncCustomNameToWorldPass(game, passId, customName) {
  const wp = getWorldPassRecord(game, passId);
  if (wp && typeof wp === 'object') {
    if (customName) {
      wp.customName = customName;
      wp.displayName = customName;
    } else {
      delete wp.customName;
      delete wp.displayName;
    }
  }
}

function getPassAnchorsPx(game, passId) {
  const w = game?.worlds?.surface;
  const wp = getWorldPassRecord(game, passId);
  const meta = PASS_META[passId] || PASS_META.south;
  const toPx = (pt, fallback) => {
    if (pt && Number.isFinite(pt.tx) && Number.isFinite(pt.ty)) {
      return { tx: Math.floor(pt.tx), ty: Math.floor(pt.ty), x: Math.floor(pt.tx) * TILE_SIZE + 16, y: Math.floor(pt.ty) * TILE_SIZE + 16 };
    }
    if (pt && Number.isFinite(pt.x) && Number.isFinite(pt.y)) {
      // world.passes anchors are tile coords when <= width
      const isTile = w && Math.abs(pt.x) <= Math.max(w.width || 88, 128) && Math.abs(pt.y) <= Math.max(w.height || 88, 128);
      const tx = isTile ? Math.floor(pt.x) : Math.floor(pt.x / TILE_SIZE);
      const ty = isTile ? Math.floor(pt.y) : Math.floor(pt.y / TILE_SIZE);
      return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
    }
    const tx = fallback.tx;
    const ty = fallback.ty;
    return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
  };
  const sx = Number.isFinite(w?.spawnX) ? Math.floor(w.spawnX) : 44;
  const sy = Number.isFinite(w?.spawnY) ? Math.floor(w.spawnY) : 44;
  const fb = meta.fallbackAnchor;
  const inner = toPx(wp?.innerAnchor, { tx: Math.round((sx + fb.tx) / 2), ty: Math.round((sy + fb.ty) / 2) });
  const outer = toPx(wp?.outerAnchor, fb);
  const center = (Array.isArray(wp?.centerline) && wp.centerline.length > 0)
    ? toPx(wp.centerline[Math.floor(wp.centerline.length / 2)], inner)
    : {
        tx: Math.round((inner.tx + outer.tx) / 2),
        ty: Math.round((inner.ty + outer.ty) / 2),
        x: Math.round((inner.x + outer.x) / 2),
        y: Math.round((inner.y + outer.y) / 2),
      };
  return {
    inner,
    outer,
    center,
    sect: { tx: sx, ty: sy, x: sx * TILE_SIZE + 16, y: sy * TILE_SIZE + 16 },
    worldPass: wp,
  };
}

function resolveCommanderDisciple(game, rec) {
  if (!game || !rec || !Array.isArray(game.disciples)) return null;
  if (rec.commanderLifeId) {
    const byLife = game.disciples.find((d) => isPermanentLivingDisciple(d) && d.lifeId === rec.commanderLifeId);
    if (byLife) return byLife;
  }
  if (rec.commanderId != null) {
    const byId = game.disciples.find((d) => isPermanentLivingDisciple(d) && String(d.id) === String(rec.commanderId));
    if (byId) return byId;
  }
  return null;
}

/** 复位全量关隘守备与《南关一夜》状态（切槽/新局/读档前调用；preserveWorld=true 时预检阶段绝不篡改原世界关名） */
export function resetPassSiegeState(game, opts = {}) {
  if (!game || typeof game !== 'object') return null;
  const preserveWorld = !!opts?.preserveWorld;
  const passes = {};
  for (const id of PASS_IDS) {
    passes[id] = createDefaultPassRecord(id);
    if (!preserveWorld) syncCustomNameToWorldPass(game, id, null);
  }
  const slice = createDefaultSouthPassSlice();
  slice._sessionGen = getGameSessionGen(game);
  slice._worldRef = game.worlds?.surface || null;
  game.passSiege = {
    passes,
    activeSiege: null,
    southPassSlice: slice,
    totalSiegesWon: 0,
    totalSiegesTriggered: 0,
    lastAutoSiegeDay: null,
    lastTollDay: null,
  };
  return game.passSiege;
}

/** 将当前 game.passSiege 中四关自定义铭牌同步回地表 world.passes（读档提交后调用） */
export function syncAllPassNamesToWorld(game) {
  const st = game?.passSiege;
  if (!st || !st.passes) return;
  for (const id of PASS_IDS) {
    syncCustomNameToWorldPass(game, id, st.passes[id]?.customName || null);
  }
}

/** P1-03：将水合后的待决《南关一夜》显式绑定到当前最新会话代（供读档提交收尾可选调用；即使未显式调用，resolveSouthPassChoice 亦会自动绑定并拦截旧会话令牌） */
export function rebindPassSiegeSession(game) {
  const slice = game?.passSiege?.southPassSlice;
  if (!slice) return null;
  const curGen = getGameSessionGen(game);
  slice._sessionGen = curGen;
  slice._hydratedPending = false;
  slice._hydratedAtGen = null;
  slice._worldRef = game.worlds?.surface || null;
  if (slice.status === 'awaiting_choice') {
    slice._promptToken = `spn_hyd_${Date.now().toString(36)}_${_southPassPromptSeq++}`;
  } else {
    slice._promptToken = null;
  }
  return slice._promptToken;
}

/** 确保 game.passSiege 结构完整且与 world.passes / 存活门人同步 */
export function ensurePassSiegeState(game) {
  if (!game || typeof game !== 'object') return null;
  if (!game.passSiege || typeof game.passSiege !== 'object' || Array.isArray(game.passSiege)) {
    return resetPassSiegeState(game);
  }
  const st = game.passSiege;
  if (!st.passes || typeof st.passes !== 'object' || Array.isArray(st.passes)) {
    st.passes = {};
  }
  const seenCmdIds = new Set();
  const seenCmdLifeIds = new Set();
  for (const id of PASS_IDS) {
    const meta = PASS_META[id];
    const cur = st.passes[id];
    if (!cur || typeof cur !== 'object') {
      st.passes[id] = createDefaultPassRecord(id);
    } else {
      cur.id = id;
      const wp = getWorldPassRecord(game, id);
      cur.baseName = (typeof wp?.name === 'string' && wp.name) ? wp.name : meta.baseName;
      cur.morale = Number.isFinite(cur.morale) ? clamp(Math.round(cur.morale), 0, 100) : 80;
      cur.victories = Math.max(0, Math.floor(Number(cur.victories) || 0));
      cur.breaches = Math.max(0, Math.floor(Number(cur.breaches) || 0));
      cur.rebuildingUntilDay = Math.max(0, Math.floor(Number(cur.rebuildingUntilDay) || 0));
      if (cur.customName) syncCustomNameToWorldPass(game, id, cur.customName);
      // 校验驻守关将是否仍健在且唯一任职（P1-13：杜绝同一门人同时镇守两座关隘！）
      if (cur.commanderId != null || cur.commanderLifeId != null) {
        const liveCmd = resolveCommanderDisciple(game, cur);
        if (liveCmd) {
          const cidKey = String(liveCmd.id);
          const lidKey = liveCmd.lifeId || cur.commanderLifeId || null;
          if (seenCmdIds.has(cidKey) || (lidKey && seenCmdLifeIds.has(lidKey))) {
            cur.commanderId = null;
            cur.commanderLifeId = null;
            cur.commanderName = null;
          } else {
            seenCmdIds.add(cidKey);
            if (lidKey) seenCmdLifeIds.add(lidKey);
            cur.commanderId = liveCmd.id;
            cur.commanderLifeId = lidKey;
            cur.commanderName = liveCmd.name || cur.commanderName;
            liveCmd.assignedPassId = id;
          }
        } else if (Array.isArray(game.disciples) && game.disciples.length > 0) {
          // 若已有门人列表但找不到该守将，清空在任引用（保留 customName/namedFor 历史铭刻）
          cur.commanderId = null;
          cur.commanderLifeId = null;
          cur.commanderName = null;
        }
      }
    }
  }
  if (!st.southPassSlice || typeof st.southPassSlice !== 'object') {
    st.southPassSlice = createDefaultSouthPassSlice();
  }
  if (!Number.isFinite(st.totalSiegesWon)) st.totalSiegesWon = 0;
  if (!Number.isFinite(st.totalSiegesTriggered)) st.totalSiegesTriggered = 0;
  if (st.lastTollDay != null && (!Number.isFinite(st.lastTollDay) || st.lastTollDay < 1)) {
    st.lastTollDay = null;
  }
  return st;
}

/** 获取关隘当前对外铭牌名（若已因守关大捷或《南关一夜》冠名则返回新关名） */
export function getPassDisplayName(game, passId) {
  const st = ensurePassSiegeState(game);
  const rec = st?.passes?.[passId];
  return rec?.customName || rec?.baseName || PASS_META[passId]?.baseName || String(passId || '');
}

function getTraditionMoraleMult(game) {
  try {
    const tm = getTraditionsMod(game);
    if (typeof tm?.getTraditionModifiers === 'function') {
      const mods = tm.getTraditionModifiers(game);
      if (Number.isFinite(mods?.passMoraleMult) && mods.passMoraleMult > 0) return mods.passMoraleMult;
      if (Number.isFinite(mods?.passDefenseMult) && mods.passDefenseMult > 0) return mods.passDefenseMult;
    }
  } catch (_) {}
  return 1.0;
}

function getPassSampleCenters(game, passId) {
  const anchors = getPassAnchorsPx(game, passId);
  const wp = anchors.worldPass;
  const sampleCenters = [anchors.center, anchors.inner, anchors.outer];
  if (Array.isArray(wp?.gateSockets)) {
    for (const gs of wp.gateSockets) {
      if (gs && Number.isFinite(gs.tx ?? gs.x) && Number.isFinite(gs.ty ?? gs.y)) {
        sampleCenters.push({ tx: Math.floor(gs.tx ?? gs.x), ty: Math.floor(gs.ty ?? gs.y) });
      }
    }
  }
  return sampleCenters;
}

/** v3.5.0 统一委托 FormationMod.resolveCanonicalPassId，彻底消除三套不一致的四关归属判断 */
function resolveNearestPassIdForTile(game, tx, ty) {
  const w = game?.worlds?.surface || null;
  if (typeof FormationMod.resolveCanonicalPassId === 'function') {
    return FormationMod.resolveCanonicalPassId(w, tx, ty, { maxDistTiles: 8 })
      || FormationMod.resolveCanonicalPassId(w, tx, ty, { maxDistTiles: Infinity });
  }
  return PASS_IDS[0];
}

function scanPassFortifications(game, passId) {
  const w = game?.worlds?.surface;
  const res = {
    gatehouseCount: 0,
    bellCount: 0,
    memorialCount: 0,
    wallCount: 0,
    gateCount: 0,
    turretCount: 0,
    pillarCount: 0,
    damagedBuildings: [],
    totalBuildings: 0,
  };
  if (!w) return res;

  const sampleCenters = getPassSampleCenters(game, passId);

  const visited = new Set();
  const radius = 8;
  for (const c of sampleCenters) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const tx = c.tx + dx;
        const ty = c.ty + dy;
        const key = `${tx},${ty}`;
        if (visited.has(key)) continue;
        visited.add(key);
        const tile = typeof WorldMod.getTile === 'function'
          ? WorldMod.getTile(w, tx, ty, false)
          : ((tx >= 0 && ty >= 0 && tx < w.width && ty < w.height) ? w.tiles?.[ty]?.[tx] : null);
        const b = tile?.building;
        if (!b || b.blueprint || b.isBlueprint || b.hostile || !(b.hp > 0)) continue;
        // v3.5.0 统一调用权威四关归属纯函数，带等距确定性裁决（north > east > south > west）
        if (resolveNearestPassIdForTile(game, tx, ty) !== passId) continue;
        res.totalBuildings++;
        if (b.hp < b.maxHp) res.damagedBuildings.push(b);
        switch (b.id) {
          case 'pass_gatehouse': res.gatehouseCount++; break;
          case 'warning_bell': res.bellCount++; break;
          case 'memorial_stele': res.memorialCount++; break;
          case 'brick_wall': res.wallCount++; break;
          case 'fortress_gate':
          case 'auto_door': res.gateCount++; break;
          case 'arrow_turret':
          case 'tesla_turret': res.turretCount++; break;
          case 'spirit_pillar': res.pillarCount++; break;
          default: break;
        }
      }
    }
  }
  return res;
}

function buildSinglePassSummary(game, passId) {
  const st = ensurePassSiegeState(game);
  const rec = st.passes[passId];
  const meta = PASS_META[passId];
  const fort = scanPassFortifications(game, passId);
  const cmd = resolveCommanderDisciple(game, rec);

  let gatehouseDefense = { active: false, powered: false, shield: 0, maxShield: 0, ratio: 0, gatehouseCount: fort.gatehouseCount };
  if (typeof FormationMod.getGatehouseDefenseState === 'function') {
    try {
      const gd = FormationMod.getGatehouseDefenseState(game, passId);
      if (gd && typeof gd === 'object') gatehouseDefense = { ...gatehouseDefense, ...gd };
    } catch (_) {}
  }

  let score = 0;
  score += Math.min(46, fort.gatehouseCount * 28);
  score += Math.min(20, fort.bellCount * 14);
  score += Math.min(12, fort.memorialCount * 10);
  score += Math.min(16, fort.gateCount * 10);
  score += Math.min(18, fort.wallCount * 3);
  score += Math.min(24, fort.turretCount * 9);
  score += Math.min(16, fort.pillarCount * 8);
  if (gatehouseDefense.powered && (gatehouseDefense.shield || 0) > 0) score += 10;
  if (cmd) {
    score += Math.min(20, 8 + Math.floor((cmd.level || 1) * 2.5));
  }
  // P1-17：接入流域太古守护山灵结契关防增益（例如北山霜角天鹿和平结契 +18 北关城防！）
  let ecoDefenseBonus = 0;
  try {
    const eco = getEcologyMod(game);
    const ecoMods = typeof eco?.getEcologyModifiers === 'function' ? eco.getEcologyModifiers(game) : null;
    const rawBonus = ecoMods?.passDefenseBonusByPass?.[passId];
    if (typeof rawBonus === 'number' && Number.isFinite(rawBonus) && rawBonus > 0) {
      ecoDefenseBonus = Math.round(rawBonus);
    }
  } catch (_) {}
  score += ecoDefenseBonus;

  const moraleMult = getTraditionMoraleMult(game);
  if (moraleMult > 1) score = Math.round(score * Math.min(1.25, moraleMult));
  score = clamp(Math.round(score), 0, 100);

  rec.fortificationScore = score;
  rec.bellCount = fort.bellCount;
  rec.gatehouseCount = fort.gatehouseCount;
  rec.hasMemorial = fort.memorialCount > 0;

  let grade = '门户洞开';
  let color = '#f87171';
  if (score >= 80) { grade = '铜墙铁壁'; color = '#38f9d7'; }
  else if (score >= 55) { grade = '固若金汤'; color = '#fbbf24'; }
  else if (score >= 30) { grade = '初具规模'; color = '#86efac'; }

  const rebuilding = (game.day || 1) < (rec.rebuildingUntilDay || 0);
  const secured = score >= 30 && !rebuilding;
  const tollBonusCredits = secured ? Math.round(12 + (score - 30) * 0.45 + (fort.gatehouseCount > 0 ? 8 : 0)) : 0;

  return {
    id: passId,
    baseName: rec.baseName,
    customName: rec.customName,
    displayName: rec.customName || rec.baseName,
    namedFor: rec.namedFor,
    direction: meta.direction,
    basinId: meta.basinId,
    basinName: meta.basinName,
    icon: meta.icon,
    color: meta.color,
    score,
    grade,
    gradeColor: color,
    secured,
    rebuilding,
    morale: rec.morale,
    victories: rec.victories,
    breaches: rec.breaches,
    lastSiegeDay: rec.lastSiegeDay,
    commanderId: cmd ? cmd.id : null,
    commanderName: cmd ? cmd.name : null,
    commanderLevel: cmd ? (cmd.level || 1) : 0,
    gatehouseCount: fort.gatehouseCount,
    bellCount: fort.bellCount,
    hasWarningBell: fort.bellCount > 0,
    memorialCount: fort.memorialCount,
    wallCount: fort.wallCount,
    turretCount: fort.turretCount,
    ecoDefenseBonus,
    gatehouseDefense,
    tollBonusCredits,
  };
}

/** 评估单座或全部四大关隘的城防评分、守将、电网关楼护盾与每日关市商税 */
export function getPassDefenseSummary(game, passId = null) {
  const st = ensurePassSiegeState(game);
  if (!st) return null;
  if (passId && PASS_META[passId]) {
    return buildSinglePassSummary(game, passId);
  }
  const passes = {};
  const list = [];
  let totalScore = 0;
  let securedCount = 0;
  let totalDailyToll = 0;
  for (const id of PASS_IDS) {
    const sum = buildSinglePassSummary(game, id);
    passes[id] = sum;
    list.push(sum);
    totalScore += sum.score;
    if (sum.secured) securedCount++;
    totalDailyToll += sum.tollBonusCredits;
  }
  return {
    passes,
    list,
    totalScore: Math.round(totalScore / PASS_IDS.length),
    securedCount,
    totalDailyToll,
    activeSiege: st.activeSiege,
    southPassSlice: st.southPassSlice,
  };
}

/** 任命常驻门人镇守指定山隘（传 discipleId=null 卸任；严禁任命阵亡门人或血月临时援军！） */
export function assignPassCommander(game, passId, discipleId = null, opts = {}) {
  if (!game || !PASS_META[passId]) {
    return { ok: false, reason: '无效的关隘标识。' };
  }
  const silent = !!opts?.silent;
  const st = ensurePassSiegeState(game);
  const rec = st.passes[passId];
  const dispName = rec.customName || rec.baseName;

  if (discipleId == null || discipleId === '') {
    const prevName = rec.commanderName;
    const prevD = resolveCommanderDisciple(game, rec);
    if (prevD && prevD.assignedPassId === passId) prevD.assignedPassId = null;
    rec.commanderId = null;
    rec.commanderLifeId = null;
    rec.commanderName = null;
    const msg = prevName ? `🏔️ 【${prevName}】已卸任【${dispName}】守将之职。` : `🏔️ 【${dispName}】当前暂无在任守将。`;
    if (!silent) game.addLog?.(msg, 'good');
    return { ok: true, pass: buildSinglePassSummary(game, passId), commander: null, msg };
  }

  const target = (game.disciples || []).find((d) =>
    d && (String(d.id) === String(discipleId) || d.lifeId === discipleId || d.name === discipleId)
  );
  if (!target) {
    return { ok: false, reason: '未找到指定门人。' };
  }
  if (!isPermanentLivingDisciple(target)) {
    const reason = '仅存活的宗门常驻门人可受命镇守山隘（临时盟友援军与阵亡者不可任职）。';
    if (!silent) game.toast?.(`⚠️ ${reason}`, 'warn');
    return { ok: false, reason };
  }

  // 若该门人原本镇守他关，自动调任免除双岗（P1-13 严格独占）
  for (const otherId of PASS_IDS) {
    const o = st.passes[otherId];
    if (otherId !== passId && o && (String(o.commanderId) === String(target.id) || (target.lifeId && o.commanderLifeId === target.lifeId))) {
      o.commanderId = null;
      o.commanderLifeId = null;
      o.commanderName = null;
    }
  }
  // 卸任该关原守将的标记
  const oldCmd = resolveCommanderDisciple(game, rec);
  if (oldCmd && oldCmd !== target && oldCmd.assignedPassId === passId) {
    oldCmd.assignedPassId = null;
  }

  const lifeId = typeof Kinship.ensureDiscipleLifeId === 'function' ? Kinship.ensureDiscipleLifeId(target) : (target.lifeId || String(target.id));
  rec.commanderId = target.id;
  rec.commanderLifeId = lifeId;
  rec.commanderName = target.name;
  rec.morale = clamp((rec.morale || 80) + 8, 0, 100);
  target.assignedPassId = passId;
  if (!silent) {
    target.bubble = { text: `奉掌门之命，誓守${PASS_META[passId].shortName}！`, timer: 4.5 };
  }

  // 记录守将驻关空间记忆
  try {
    const tm = getTraditionsMod(game);
    const anchors = getPassAnchorsPx(game, passId);
    tm?.recordSpatialMemory?.(game, {
      kind: 'pass_command',
      subjectId: lifeId,
      witnessIds: [],
      location: { tx: anchors.inner.tx, ty: anchors.inner.ty },
      passId,
      intensity: 1,
      label: `${target.name}受命镇守${dispName}`,
    });
  } catch (_) {}

  const msg = `🏯 任命【${target.name}】为【${dispName}】镇关守将！关隘士气大振。`;
  if (!silent) {
    game.audio?.play?.('gong');
    game.toast?.(msg, 'good');
    game.addLog?.(msg, 'gold');
  }
  return { ok: true, pass: buildSinglePassSummary(game, passId), commander: target, msg };
}

function _isHostileSpawnTileWalkable(world, tx, ty) {
  if (!world || !Number.isInteger(tx) || !Number.isInteger(ty)) return false;
  const tile = typeof WorldMod.getTile === 'function'
    ? WorldMod.getTile(world, tx, ty, false)
    : ((tx >= 0 && ty >= 0 && tx < world.width && ty < world.height) ? world.tiles?.[ty]?.[tx] : null);
  if (!tile) return false;
  if (typeof WorldMod.hasMountainRock === 'function' && WorldMod.hasMountainRock(tile)) return false;
  if (tile.rock) return false;
  if (typeof WorldMod.isTileBlocked === 'function') {
    if (WorldMod.isTileBlocked(world, tx, ty, false, true, false)) return false;
  } else if (tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'void_space' || tile.ground === 'ruin_wall') {
    return false;
  }
  return true;
}

/** v3.5.0 从关外已验证可达种子格出发做有界 BFS，为攻关敌军收集互不重复的独立出生格（解决 12 敌挤在 4 格缺陷！） */
function collectDistinctPassSpawnTiles(world, seedPt, anchors, desiredCount, occupiedKeys) {
  if (!world || !seedPt) return [];
  const startTx = Math.floor(seedPt.x / TILE_SIZE);
  const startTy = Math.floor(seedPt.y / TILE_SIZE);
  const outerTx = Math.floor(anchors.outer.x / TILE_SIZE);
  const outerTy = Math.floor(anchors.outer.y / TILE_SIZE);
  const sectX = anchors.sect.x;
  const sectY = anchors.sect.y;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  for (const maxRadius of [10, 16]) {
    const visited = new Set([`${startTx},${startTy}`]);
    const queue = [{ tx: startTx, ty: startTy }];
    let head = 0;
    const outerPreferred = [];
    const fallbackValid = [];

    while (head < queue.length && visited.size < 360) {
      const cur = queue[head++];
      const key = `${cur.tx},${cur.ty}`;
      if (_isHostileSpawnTileWalkable(world, cur.tx, cur.ty)) {
        if (!occupiedKeys.has(key)) {
          const px = cur.tx * TILE_SIZE + 16;
          const py = cur.ty * TILE_SIZE + 16;
          const distOuter = Math.hypot(cur.tx - outerTx, cur.ty - outerTy);
          const distSect = Math.hypot(px - sectX, py - sectY);
          const item = { tx: cur.tx, ty: cur.ty, x: px, y: py, key, distOuter, distSect };
          if (distSect >= 160) outerPreferred.push(item);
          else fallbackValid.push(item);
        }
        for (let d = 0; d < dirs.length; d++) {
          const nx = cur.tx + dirs[d][0];
          const ny = cur.ty + dirs[d][1];
          const nk = `${nx},${ny}`;
          if (visited.has(nk)) continue;
          if (Math.hypot(nx - outerTx, ny - outerTy) > maxRadius) continue;
          visited.add(nk);
          if (_isHostileSpawnTileWalkable(world, nx, ny)) {
            queue.push({ tx: nx, ty: ny });
          }
        }
      }
    }

    const bySpread = (a, b) => (a.distOuter - b.distOuter) || (a.tx - b.tx) || (a.ty - b.ty);
    outerPreferred.sort(bySpread);
    fallbackValid.sort(bySpread);
    const combined = outerPreferred.concat(fallbackValid);
    if (combined.length >= desiredCount || maxRadius === 16) {
      return combined.slice(0, desiredCount);
    }
  }
  return [];
}

function spawnPassSiegeWave(game, siege) {
  const w = game?.worlds?.surface;
  if (!w || !Array.isArray(game?.enemies?.surface)) return 0;
  const meta = PASS_META[siege.passId] || PASS_META.south;
  const anchors = getPassAnchorsPx(game, siege.passId);
  const era = game.era || 0;
  const desiredCount = clamp(siege.desiredCount || (5 + Math.floor(era * 1.4)), 3, 12);
  const scale = 1 + era * 0.14 + (siege.isSouthPassSlice ? 0.12 : 0);
  const pool = meta.enemyPool.filter((k) => !!ENEMY_TYPES[k]);
  const safePool = pool.length > 0 ? pool : ['raider', 'zombie'];

  // 先求关外可达种子点，再经有界 BFS 分配互不重叠的独立出生格（四关 12 名敌兵均分布于 12 个独立格！）
  let seedPt = null;
  if (typeof WorldMod.findReachableSpawn === 'function') {
    seedPt = WorldMod.findReachableSpawn(w, {
      origin: anchors.outer,
      target: anchors.outer,
      reachTarget: anchors.sect,
      unit: 'px',
      minDistance: 0,
      maxDistance: 256,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
    }) || WorldMod.findReachableSpawn(w, {
      origin: anchors.sect,
      target: anchors.outer,
      reachTarget: anchors.sect,
      unit: 'px',
      minDistance: 220,
      maxDistance: 720,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
    });
  }

  const occupiedKeys = new Set();
  for (const existing of game.enemies.surface) {
    if (existing && existing.hp > 0 && Number.isFinite(existing.x) && Number.isFinite(existing.y)) {
      occupiedKeys.add(`${Math.floor(existing.x / TILE_SIZE)},${Math.floor(existing.y / TILE_SIZE)}`);
    }
  }
  const distinctSpots = seedPt
    ? collectDistinctPassSpawnTiles(w, seedPt, anchors, desiredCount, occupiedKeys)
    : [];

  let spawned = 0;
  for (let i = 0; i < desiredCount; i++) {
    let pt = distinctSpots[i] || null;
    if (!pt && typeof WorldMod.findReachableSpawn === 'function') {
      const jitterAng = ((i / Math.max(1, desiredCount)) - 0.5) * 2.2;
      const ringDist = 64 + (i % 4) * 40;
      const prefTarget = {
        x: anchors.outer.x + Math.cos(jitterAng) * ringDist,
        y: anchors.outer.y + Math.sin(jitterAng) * ringDist,
      };
      const cand = WorldMod.findReachableSpawn(w, {
        origin: anchors.outer,
        target: prefTarget,
        reachTarget: anchors.sect,
        unit: 'px',
        minDistance: 0,
        maxDistance: 320,
        clearanceRadius: 0,
        avoidRock: true,
        isHostile: true,
      });
      if (cand) pt = cand;
    }
    if (!pt) continue;
    const tileKey = `${Math.floor(pt.x / TILE_SIZE)},${Math.floor(pt.y / TILE_SIZE)}`;
    occupiedKeys.add(tileKey);
    const kind = safePool[i % safePool.length];
    const en = createEnemy(kind, pt.x, pt.y, scale);
    en.aggro = true;
    // P1-04：同时写入规范持久化字段 (passSiegeId/waveTag) 与运行时别名，确保存档读档后精确关联原攻关波次
    en._passSiegeTag = siege.tag;
    en.waveTag = siege.tag;
    en._passId = siege.passId;
    en.passSiegeId = siege.passId;
    if (siege.isSouthPassSlice) en._southPassTag = siege.tag;
    game.enemies.surface.push(en);
    spawned++;
  }
  siege.spawnedCount = spawned;
  siege.remaining = spawned;
  siege.waveEnemiesSpawned = spawned > 0;
  return spawned;
}

/** 触发指定山隘的活态多阶段攻关（侦察 → 示警 → 列阵 → 攻关 → 退兵/突破 → 战后重建） */
export function triggerPassSiege(game, passId = 'south', opts = {}) {
  if (!game) return { ok: false, reason: '无效游戏状态。' };
  const pid = PASS_META[passId] ? passId : 'south';
  const st = ensurePassSiegeState(game);
  if (st.activeSiege) {
    if (!opts.force) {
      return { ok: false, reason: 'active_siege', msg: `【${getPassDisplayName(game, st.activeSiege.passId)}】战事正酣，请先击退当前来敌。`, siege: st.activeSiege };
    }
    // P1-11：强启新攻关前必须显式遣散原有攻关敌军与状态，保证 0 孤儿波次残留！
    dismissActivePassSiege(game, 'forced_new_siege');
  }

  const rec = st.passes[pid];
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  if (!opts.force && day < (rec.rebuildingUntilDay || 0)) {
    return {
      ok: false,
      reason: 'pass_rebuilding',
      rebuildingUntilDay: rec.rebuildingUntilDay,
      msg: `【${getPassDisplayName(game, pid)}】正处于战后抢修保护期（至第 ${rec.rebuildingUntilDay} 日）。`,
    };
  }

  const sum = buildSinglePassSummary(game, pid);
  const tag = `pass_${pid}_d${day}_${Math.floor(Math.random() * 1e5)}`;
  const bellBonusSec = sum.hasWarningBell ? 4 : 0;

  // 解锁相关 Cycle 5 系统键
  unlockCycle5Flag(game, 'pass_gatehouse');
  unlockCycle5Flag(game, 'pass_command');
  unlockCycle5Flag(game, 'guardian_encounter');
  unlockCycle5Flag(game, 'sect_traditions');

  const siege = {
    tag,
    passId: pid,
    passName: sum.displayName,
    phase: opts.immediateAssault ? 'muster' : 'scout',
    phaseTimer: opts.immediateAssault ? 0.05 : (5 + bellBonusSec),
    elapsed: 0,
    assaultElapsed: 0,
    desiredCount: opts.enemyCount || (5 + Math.floor((game.era || 0) * 1.4)),
    spawnedCount: 0,
    remaining: 0,
    kills: 0,
    hasWarningBell: sum.hasWarningBell,
    commanderName: sum.commanderName || null,
    isSouthPassSlice: !!opts.isSouthPassSlice,
    waveEnemiesSpawned: false,
    day,
    outcome: null,
  };

  st.activeSiege = siege;
  st.totalSiegesTriggered = (st.totalSiegesTriggered || 0) + 1;
  rec.lastSiegeDay = day;

  if (sum.hasWarningBell) {
    try { game.audio?.play?.('warning_bell'); } catch (_) { game.audio?.play?.('warn'); }
  } else {
    game.audio?.play?.('warn');
  }

  const bellTxt = sum.hasWarningBell ? '（警世灵钟提前鸣响，争取 +4 秒布防时间！）' : '';
  game.toast?.(`🏔️ 【四关军情】敌军斥候现身【${sum.displayName}】外围！${bellTxt}`, 'warn');
  game.addLog?.(`🏔️ 关隘战报：【${sum.displayName}】进入「侦察」阶段，${PASS_META[pid].threatLabel}正朝山隘集结！${bellTxt}`, 'warn');

  // 若立即进入列阵，直接刷出攻关敌军并转入 assault
  if (opts.immediateAssault) {
    const spawned = spawnPassSiegeWave(game, siege);
    if (spawned === 0) {
      game.addLog?.(`🏔️ 来犯敌军被【${sum.displayName}】险峻天险阻断去路，无功而返。`, 'good');
      st.activeSiege = null;
      return { ok: true, siege: null, spawned: 0, blockedByTerrain: true };
    }
    siege.phase = 'assault';
    siege.phaseTimer = 0;
    siege.assaultElapsed = 0;
    game.audio?.play?.('warn');
    game.toast?.(`⚔️ 【${sum.displayName}】铁血攻关开始！${spawned} 名敌军杀向关口！`, 'warn');
    game.addLog?.(`⚔️ 【${sum.displayName}】进入「攻关」阶段：${spawned} 名敌军强攻关隘！`, 'warn');
  }
  return { ok: true, siege };
}

/**
 * P1-11：每日/袭击推进循环接入的四关常规多阶段攻关调度器（北/西/东/南四关完整 scout → warning → muster → assault）
 * 严格遵守活跃攻关守卫、战后修缮冷却、血月避让、《南关一夜》避让、冷却间隔与渐进解锁闸门。
 */
export function maybeTriggerScheduledPassSiege(game, opts = {}) {
  if (!game) return { ok: false, reason: 'no_game' };
  const st = ensurePassSiegeState(game);
  const day = Math.max(1, Math.floor(Number(game.day) || 1));

  if (!opts.force) {
    if (day < 4) return { ok: false, reason: 'early_days' };
    if (game.isBloodMoon || game.bloodMoonWave?.active) return { ok: false, reason: 'blood_moon' };
    if (st.activeSiege) return { ok: false, reason: 'active_siege', siege: st.activeSiege };
    if (st.southPassSlice?.status === 'awaiting_choice' || st.southPassSlice?.status === 'combat') {
      return { ok: false, reason: 'south_pass_slice_active' };
    }
    const unlocked = !!game.tutorialDone
      || (Number(game.tutorialStep) || 0) >= 2
      || (Array.isArray(game.unlockedSystems) && (
        game.unlockedSystems.includes('pass_gatehouse') || game.unlockedSystems.includes('pass_command')
      ));
    if (!unlocked) return { ok: false, reason: 'not_unlocked' };

    const cooldownDays = Number.isFinite(opts.cooldownDays) ? Math.max(1, Math.floor(opts.cooldownDays)) : 3;
    if (Number.isFinite(st.lastAutoSiegeDay) && (day - st.lastAutoSiegeDay) < cooldownDays) {
      return { ok: false, reason: 'cooldown', lastAutoSiegeDay: st.lastAutoSiegeDay };
    }
  }

  // 排除处于战后修缮保护期的关隘
  const eligible = PASS_IDS.filter((id) => day >= (st.passes[id]?.rebuildingUntilDay || 0));
  if (eligible.length === 0) {
    return { ok: false, reason: 'all_passes_rebuilding' };
  }

  // 概率门控（默认第 6 日起若尚未经历首次四关攻关则必触发一次，之后每日按概率平稳轮动）
  if (!opts.force && !opts.guaranteed) {
    const firstDue = !Number.isFinite(st.lastAutoSiegeDay) && day >= 6;
    const chance = Number.isFinite(opts.chance) ? opts.chance : (firstDue ? 1.0 : 0.42);
    if (Math.random() >= chance) {
      return { ok: false, reason: 'chance_skip' };
    }
  }

  let chosenPassId = null;
  if (opts.preferredPassId && eligible.includes(opts.preferredPassId)) {
    chosenPassId = opts.preferredPassId;
  } else {
    // 轮换四关：优先挑选最久未曾受攻（或从未受攻）的关隘，保证北/西/东/南均有完整侦察→示警→列阵→攻关体验
    const sorted = [...eligible].sort((a, b) => {
      const da = Number.isFinite(st.passes[a]?.lastSiegeDay) ? st.passes[a].lastSiegeDay : -999;
      const db = Number.isFinite(st.passes[b]?.lastSiegeDay) ? st.passes[b].lastSiegeDay : -999;
      return da - db;
    });
    const oldestDay = Number.isFinite(st.passes[sorted[0]]?.lastSiegeDay) ? st.passes[sorted[0]].lastSiegeDay : -999;
    const topBucket = sorted.filter((id) => (Number.isFinite(st.passes[id]?.lastSiegeDay) ? st.passes[id].lastSiegeDay : -999) === oldestDay);
    chosenPassId = topBucket[Math.floor(Math.random() * topBucket.length)] || sorted[0];
  }

  const res = triggerPassSiege(game, chosenPassId, {
    immediateAssault: false,
    enemyCount: opts.enemyCount,
    force: !!opts.force,
  });
  if (res.ok) {
    st.lastAutoSiegeDay = day;
  }
  return res;
}

/** P1-10：显式退散由《南关一夜》剧情唤醒的无实体南关山灵，杜绝封门/开战后在 [M] 舆图白嫖镇杀 */
function dismissStoryOwnedSouthGuardian(game, slice, { calmDisturbance = true } = {}) {
  if (!game || !slice || !slice.guardianOwned) return false;
  let dismissed = false;
  try {
    const eco = getEcologyMod(game);
    const ecoState = typeof eco?.ensureEcologyState === 'function' ? eco.ensureEcologyState(game) : game.ecology;
    const southBasin = ecoState?.basins?.south || null;
    const hasLiveBoss = Array.isArray(game.enemies?.surface) && game.enemies.surface.some(
      (e) => e && e.hp > 0 && (
        e.typeId === 'guardian_spring_salamander'
        || e.type === 'guardian_spring_salamander'
        || e.guardianId === 'guardian_spring_salamander'
      )
    );
    if (!hasLiveBoss && southBasin && southBasin.guardianState === 'awakened') {
      if (typeof eco?.cancelGuardianEncounter === 'function') {
        eco.cancelGuardianEncounter(game, 'south', { source: 'night_of_south_pass' });
      }
      if (ecoState.activeEncounter && ecoState.activeEncounter.basinId === 'south') {
        ecoState.activeEncounter = null;
      }
      if (calmDisturbance && Number.isFinite(southBasin.disturbance)) {
        // 降至唤醒阈值（75）以下，防止下一帧 updateBasinEcology 立刻再次唤醒无实体山灵
        southBasin.disturbance = Math.min(southBasin.disturbance, 58);
      }
      southBasin.guardianState = (Number(southBasin.disturbance) || 0) >= 45 ? 'stirring' : 'dormant';
      dismissed = true;
    }
  } catch (_) {}
  slice.guardianOwned = false;
  return dismissed;
}

/** P1-08 & P1-17 & P1-18：《南关一夜》「死守渡口」战终唯一权威结算入口（杜绝秒发双胜 + 严守可达刷新 + 接入归灯誓难民欢迎加成） */
function finalizeSouthPassHoldOpenVictory(game, siege = null) {
  const st = ensurePassSiegeState(game);
  const slice = st.southPassSlice;
  const southRec = st.passes.south;
  const defender = pickSouthPassDefender(game);
  const cmd = resolveCommanderDisciple(game, southRec) || defender.disciple || null;
  const cmdName = slice.commanderName || cmd?.name || defender.name || '秦镇山';
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const anchors = getPassAnchorsPx(game, 'south');
  const tm = getTraditionsMod(game);
  const tradMods = getTraditionModsSafe(game);
  const refugeeBonus = Math.max(0, Math.floor(Number(tradMods?.refugeeWelcomeBonus) || 0));

  const newPassName = slice.pendingNamedPass || `${cmdName}·渡云关`;
  const era = game.era || 0;
  const credits = 120 + era * 35 + refugeeBonus * 40;
  const spirit = 8 + era * 3;
  const sci = 45 + era * 15;

  southRec.morale = 100;
  southRec.victories = (southRec.victories || 0) + 1;
  st.totalSiegesWon = (st.totalSiegesWon || 0) + 1;

  game.addItem?.('credits', credits);
  game.addItem?.('spirit_stone', spirit);
  game.addItem?.('science', sci);
  if (!game.stats) game.stats = {};
  game.stats.sectReputation = (game.stats.sectReputation || 0) + 22 + refugeeBonus * 6;
  game.stats.passSiegesWon = (game.stats.passSiegesWon || 0) + 1;
  game.stats.southPassResolved = 'hold_open';

  // P1-18：严守 World.findReachableSpawn，返回 null 时中止刷新，绝不落入未检阻塞坐标！
  const w = game.worlds?.surface;
  const desiredRecruits = 1 + Math.min(2, refugeeBonus);
  let recruitedCount = 0;
  if (w && Array.isArray(game.disciples)) {
    for (let i = 0; i < desiredRecruits; i++) {
      const pos = findSafeRefugeeSpawn(w, anchors);
      if (!pos) break;
      const rookie = createDisciple(pos.x, pos.y, 'worker');
      rookie.bg = i === 0 ? '南疆渡口匠人' : '南疆归灯流民';
      rookie.level = Math.max(2, (rookie.level || 2) + refugeeBonus);
      if (refugeeBonus > 0) {
        rookie.maxHp = (rookie.maxHp || 100) + refugeeBonus * 15;
        rookie.hp = rookie.maxHp;
      }
      rookie.mood = 100;
      rookie.bubble = { text: '多谢掌门与守将开闸救命！', timer: 5.5 };
      game.disciples.push(rookie);
      recruitedCount++;
    }
  }

  // 守将与参战常驻门人走权威成长曲线（单次结算）
  if (cmd && typeof Kinship.grantDiscipleXp === 'function') {
    Kinship.grantDiscipleXp(cmd, 65, game);
  }
  for (const d of game.disciples || []) {
    if (isPermanentLivingDisciple(d) && d !== cmd && (d.role === 'soldier' || d.drafted || d.assignedPassId === 'south')) {
      if (typeof Kinship.grantDiscipleXp === 'function') Kinship.grantDiscipleXp(d, 25, game);
    }
  }

  // 永久铭刻南关守将之名（同步写入 game.passSiege 与 world.passes 供主画布铭牌直绘）
  southRec.customName = newPassName;
  southRec.namedFor = cmdName;
  syncCustomNameToWorldPass(game, 'south', newPassName);

  slice.status = 'resolved';
  slice.resolvedDay = day;
  slice.choice = 'hold_open';
  slice.outcome = 'victory';
  slice.refugeesSaved = 18 + refugeeBonus * 4;
  slice.namedPass = newPassName;
  slice.pendingNamedPass = null;
  slice.chronicleLogged = true;
  slice._promptToken = null;

  // 确保剧情唤醒的无实体南关山灵已退散
  dismissStoryOwnedSouthGuardian(game, slice);

  // P1-17：统一发出 'pass_defense' 空间记忆（按 encounterId 去重）并凝聚【归灯誓】
  try {
    tm?.unlockTraditionCandidate?.(game, 'gui_deng_shi');
    tm?.recordSpatialMemory?.(game, {
      kind: 'pass_defense',
      encounterId: siege?.tag || `south_pass_hold_open_d${slice.triggeredDay || day}`,
      subjectId: cmd?.lifeId || defender.lifeId || 'player',
      witnessIds: [],
      location: { tx: anchors.center.tx, ty: anchors.center.ty },
      passId: 'south',
      intensity: 90,
      label: `《南关一夜》：${cmdName}死守${newPassName}迎民入谷`,
    });
  } catch (_) {}

  const recruitNote = recruitedCount > 0 ? `、新收 ${recruitedCount} 名南疆匠人入门` : '（山道暂阻，匠人暂留关外营帐）';
  const outcomeSummary = `击退夜袭救下 ${slice.refugeesSaved} 名难民${recruitNote}，凝聚【归灯誓】；南关永久更名为【${newPassName}】！`;
  const chronicleText = `【南关一夜】暴雨夜暗泉倒涌，掌门与${cmdName}死守渡口击退夜袭匪众、救下${slice.refugeesSaved}名难民，宗门凝聚【归灯誓】，渡云关自此铭刻【${newPassName}】！`;

  appendPassChronicle(game, chronicleText, 'milestone', {
    id: `ch_south_pass_night_${day}_hold_open`,
    icon: '🏮',
    title: `南关一夜 · ${newPassName}`,
    actors: [cmdName, newPassName],
    cause: '南山暗泉异变',
    outcome: `退敌 +${credits}灵币`,
  });

  game.audio?.play?.('gong');
  game.toast?.(`🏮 《南关一夜》守关大捷！${outcomeSummary}`, 'good');
  game.addLog?.(`🏮 ${chronicleText}（缴获 +${credits} 灵币、+${spirit} 灵石、+${sci} 科研）`, 'gold');

  return {
    ok: true,
    choice: 'hold_open',
    outcome: 'victory',
    namedPass: newPassName,
    traditionUnlocked: 'gui_deng_shi',
    refugeesSaved: slice.refugeesSaved,
    recruitedCount,
    credits,
    science: sci,
    spiritStone: spirit,
    msg: outcomeSummary,
  };
}

// 山门腹地失守且掌门被救回：沿用常规失守结算，绝不计为守关大捷或掉落。
export function concedeBreachedPassOnRescue(game) {
  const siege = game.passSiege?.activeSiege;
  if (game.activeLayer !== 'surface' || siege?.phase !== 'assault' || siege.isSouthPassSlice || !(siege.day <= 10)) return false;
  const { sect } = getPassAnchorsPx(game, siege.passId);
  if (!game.enemies?.surface?.some(e => e?.hp > 0 && isEnemyOfSiege(e, siege)
      && Math.hypot(e.x - sect.x, e.y - sect.y) < 140)) return false;
  return resolveActivePassSiege(game, 'breach').ok;
}

/** 结束当前活跃攻关（'retreat' 守关大捷 / 'breach' 关隘失守）并进入战后重建 */
export function resolveActivePassSiege(game, outcome = 'retreat') {
  const st = ensurePassSiegeState(game);
  const siege = st?.activeSiege;
  if (!siege || siege.phase === 'rebuild') return { ok: false, reason: '当前无进行中的关隘战事。' };

  const pid = siege.passId;
  const rec = st.passes[pid];
  const dispName = rec.customName || rec.baseName;
  const anchors = getPassAnchorsPx(game, pid);
  const cmd = resolveCommanderDisciple(game, rec);
  const isSouthSliceCombat = !!(siege.isSouthPassSlice && st.southPassSlice?.status === 'combat');

  if (outcome === 'retreat') {
    siege.phase = 'retreat';
    siege.outcome = 'victory';

    if (isSouthSliceCombat) {
      // P1-08：《南关一夜》hold_open 仅在战终执行唯一一次胜利结算，杜绝双倍胜利与双倍发奖！
      finalizeSouthPassHoldOpenVictory(game, siege);
    } else {
      rec.victories = (rec.victories || 0) + 1;
      rec.morale = clamp((rec.morale || 80) + 12, 0, 100);
      st.totalSiegesWon = (st.totalSiegesWon || 0) + 1;

      const era = game.era || 0;
      const credits = 95 + era * 35;
      const spirit = 8 + era * 3;
      const sci = 35 + era * 15;
      game.addItem?.('credits', credits);
      game.addItem?.('spirit_stone', spirit);
      game.addItem?.('science', sci);
      if (!game.stats) game.stats = {};
      game.stats.sectReputation = (game.stats.sectReputation || 0) + 15;
      game.stats.passSiegesWon = (game.stats.passSiegesWon || 0) + 1;

      // 守将与全宗常驻参战门人走权威成长曲线 Kinship.grantDiscipleXp
      if (cmd && typeof Kinship.grantDiscipleXp === 'function') {
        Kinship.grantDiscipleXp(cmd, 55, game);
      }
      for (const d of game.disciples || []) {
        if (isPermanentLivingDisciple(d) && d !== cmd && (d.role === 'soldier' || d.drafted || d.assignedPassId === pid)) {
          if (typeof Kinship.grantDiscipleXp === 'function') Kinship.grantDiscipleXp(d, 25, game);
        }
      }

      // P1-17：统一发出 'pass_defense' 事件（按 encounterId 去重）并驱动【归灯誓】/【遗剑归宗】候选
      try {
        const tm = getTraditionsMod(game);
        if (tm?.recordSpatialMemory) {
          tm.recordSpatialMemory(game, {
            kind: 'pass_defense',
            encounterId: siege.tag,
            subjectId: cmd ? (cmd.lifeId || String(cmd.id)) : 'player',
            witnessIds: [],
            location: { tx: anchors.inner.tx, ty: anchors.inner.ty },
            passId: pid,
            intensity: 65,
            label: `${cmd ? cmd.name : '全宗守军'}于${dispName}血战退敌`,
          });
        }
        if (rec.hasMemorial) tm?.unlockTraditionCandidate?.(game, 'yi_jian_gui_zong');
      } catch (_) {}

      const cmdTxt = cmd ? `守将【${cmd.name}】` : '全宗守军';
      appendPassChronicle(game, `${cmdTxt}力守【${dispName}】击退来犯敌军（斩敌 ${siege.kills} 名），山门安泰！`, 'battle', {
        icon: '🏯',
        title: `${dispName}大捷`,
        actors: cmd ? [cmd.name, dispName] : [dispName],
        outcome: `退敌 +${credits}灵币`,
      });
      game.audio?.play?.('gong');
      game.toast?.(`🏯 【${dispName}】守关大捷！敌军退兵，缴获 +${credits} 灵币、+${spirit} 纯化灵石！`, 'good');
      game.addLog?.(`🏯 四关捷报：${cmdTxt}死守【${dispName}】全歼来敌，缴获 +${credits} 灵币、+${spirit} 灵石、+${sci} 科研！`, 'gold');
    }
  } else {
    siege.phase = 'breach';
    siege.outcome = 'breach';
    rec.breaches = (rec.breaches || 0) + 1;
    rec.morale = clamp((rec.morale || 80) - 18, 15, 100);
    rec.rebuildingUntilDay = (game.day || 1) + 1;

    if (isSouthSliceCombat) {
      const slice = st.southPassSlice;
      slice.status = 'resolved';
      slice.resolvedDay = Math.max(1, Math.floor(Number(game.day) || 1));
      slice.choice = 'hold_open';
      slice.outcome = 'breach';
      slice.refugeesSaved = 0;
      slice.namedPass = dispName;
      slice.pendingNamedPass = null;
      slice.chronicleLogged = true;
      slice._promptToken = null;
      dismissStoryOwnedSouthGuardian(game, slice);
      if (!game.stats) game.stats = {};
      game.stats.southPassResolved = 'hold_open_breach';
    }

    appendPassChronicle(game, `敌军突破【${dispName}】外防线，守军收拢重整并紧急修缮关防。`, 'battle', {
      icon: '🔥',
      title: `${dispName}告急`,
      actors: cmd ? [cmd.name, dispName] : [dispName],
      outcome: '关防受损',
    });
    game.toast?.(`🔥 【${dispName}】外防告破！已转入战后抢修状态。`, 'warn');
    game.addLog?.(`🔥 四关警报：【${dispName}】遭敌突破，建议增筑【镇山关楼】与炮塔并调派精锐守将！`, 'warn');
  }

  // v3.5.0 按波次统一清理或正式移交存活敌军，彻底杜绝突破/退兵结算后残留旧 waveTag！
  settlePassSiegeWaveEnemies(game, siege, outcome === 'retreat' ? 'retreat' : 'breach');

  // 进入短暂战后重建收尾阶段
  siege.phase = 'rebuild';
  siege.phaseTimer = 4.0;
  return { ok: true, outcome: siege.outcome, siege };
}

/** 每帧推进四关活态多阶段攻关状态机（侦察 → 示警 → 列阵 → 攻关 → 退兵/突破 → 战后重建） */
export function updatePassSieges(game, dt) {
  if (!game || !(dt > 0)) return null;
  const st = ensurePassSiegeState(game);
  const siege = st?.activeSiege;
  if (!siege) return null;

  // P1-08：玩家离开地表（如进入矿洞/攻城/秘境/太空战或暂停）时，地表敌军停止推进，同步暂停关隘计时防白嫖超时退兵！
  if ((game.activeLayer && game.activeLayer !== 'surface') || game.paused || game.spaceBattle?.active || game.secretRealm?.active) {
    return siege;
  }

  siege.elapsed = (siege.elapsed || 0) + dt;
  const pid = siege.passId;
  const rec = st.passes[pid];
  const dispName = rec.customName || rec.baseName;

  if (siege.phase === 'scout') {
    siege.phaseTimer -= dt;
    if (siege.phaseTimer <= 0) {
      siege.phase = 'warning';
      siege.phaseTimer = siege.hasWarningBell ? 6.0 : 4.5;
      try { game.audio?.play?.(siege.hasWarningBell ? 'warning_bell' : 'warn'); } catch (_) {}
      const cmd = resolveCommanderDisciple(game, rec);
      if (cmd) {
        cmd.bubble = { text: `${PASS_META[pid].shortName}戒备！敌军将至！`, timer: 4.5 };
      }
      game.addLog?.(`🔔 【${dispName}】进入「示警」阶段：关楼护盾蓄能，守军登城备战！`, 'warn');
    }
    return siege;
  }

  if (siege.phase === 'warning') {
    siege.phaseTimer -= dt;
    if (siege.phaseTimer <= 0) {
      siege.phase = 'muster';
      siege.phaseTimer = 3.0;
      game.addLog?.(`⚔️ 【${dispName}】进入「列阵」阶段：敌方前锋正自山隘外口展开阵势！`, 'warn');
    }
    return siege;
  }

  if (siege.phase === 'muster') {
    siege.phaseTimer -= dt;
    if (siege.phaseTimer <= 0) {
      const spawned = spawnPassSiegeWave(game, siege);
      if (spawned === 0) {
        // 山隘完全封阻无可达落点：安全撤回攻关，绝不卡死也不刷进山岩！
        game.addLog?.(`🏔️ 来犯敌军被【${dispName}】险峻天险阻断去路，无功而返。`, 'good');
        st.activeSiege = null;
        return null;
      }
      siege.phase = 'assault';
      siege.assaultElapsed = 0;
      game.audio?.play?.('warn');
      game.toast?.(`⚔️ 【${dispName}】铁血攻关开始！${spawned} 名敌军杀向关口！`, 'warn');
      game.addLog?.(`⚔️ 【${dispName}】进入「攻关」阶段：${spawned} 名敌军强攻关隘！`, 'warn');
    }
    return siege;
  }

  if (siege.phase === 'assault') {
    siege.assaultElapsed = (siege.assaultElapsed || 0) + dt;
    const aliveList = (game.enemies?.surface || []).filter(
      (e) => e && isEnemyOfSiege(e, siege) && e.hp > 0
    );
    const alive = aliveList.length;
    if (alive < siege.remaining) {
      siege.kills += (siege.remaining - alive);
      siege.remaining = alive;
    }

    // P1-12：护关电网护盾已交由 entities.damageFriendlyBuilding 真实承伤吸收，移除旧的空转近邻扣盾计时器

    if (alive === 0) {
      resolveActivePassSiege(game, 'retreat');
      return siege;
    }

    // 超时且敌军已突入宗门腹地（距出生点 < 140px）则判定突破；否则直接清除退兵实体（绝不置 hp=0 触发死亡战利品！）
    if (siege.assaultElapsed >= 95) {
      const anchors = getPassAnchorsPx(game, pid);
      const penetrated = aliveList.some((e) => Math.hypot((e.x || 0) - anchors.sect.x, (e.y || 0) - anchors.sect.y) < 140);
      if (penetrated) {
        resolveActivePassSiege(game, 'breach');
      } else {
        // P1-08：未突入腹地，敌军粮尽自退——直接从地表列表移除，绝不掉死亡战利品也不虚增击杀数！
        despawnPassSiegeEnemies(game, siege.tag);
        siege.remaining = 0;
        resolveActivePassSiege(game, 'retreat');
      }
    }
    return siege;
  }

  // v3.5.0 兼容旧档/异常状态停留在已结算的 retreat/breach：首帧立即清理波次归属并归一推进至 rebuild，绝不卡死！
  if (siege.phase === 'retreat' || siege.phase === 'breach') {
    const isBreach = siege.phase === 'breach';
    settlePassSiegeWaveEnemies(game, siege, isBreach ? 'breach' : 'retreat');
    siege.outcome = siege.outcome || (isBreach ? 'breach' : 'victory');
    siege.phase = 'rebuild';
    siege.phaseTimer = (Number.isFinite(siege.phaseTimer) && siege.phaseTimer > 0) ? Math.min(siege.phaseTimer, 10) : 4.0;
    return siege;
  }

  if (siege.phase === 'rebuild') {
    siege.phaseTimer -= dt;
    if (siege.phaseTimer <= 0) {
      // 战后修缮受损关防建筑 25% 血量
      const fort = scanPassFortifications(game, pid);
      for (const b of fort.damagedBuildings) {
        b.hp = Math.min(b.maxHp, b.hp + Math.round(b.maxHp * 0.25));
      }
      st.activeSiege = null;
      return null;
    }
    return siege;
  }

  return siege;
}

// ======================================================================
// 标志性垂直切片：《南关一夜》
// 南山暗泉异动 → 难民涌至渡云关 → 负泉巨螈·洄岫苏醒伴随敌军趁夜逼关 → 三大命运抉择
// 1. hold_open（死守渡口放难民入谷 → 战终统一结算凝聚【归灯誓】）
// 2. seal_gate（急封灵门保城防 → 退散南关山灵、保全工坊与关楼，凝聚【遗剑归宗】）
// 3. pacify_spring（先验安魂符/灵气与山灵资格，鸣钟安抚洄岫引泉解围 → 凝聚【敬山礼】）
// 通关后南关永久铭刻守将之名并写入宗门编年史！
// ======================================================================
function pickSouthPassDefender(game) {
  const st = ensurePassSiegeState(game);
  const southRec = st.passes.south;
  const assigned = resolveCommanderDisciple(game, southRec);
  if (assigned) return { disciple: assigned, name: assigned.name, id: assigned.id, lifeId: assigned.lifeId || String(assigned.id) };

  const perms = (game.disciples || []).filter(isPermanentLivingDisciple);
  // P1-13：优先从尚未镇守他关的常驻门人中推选，避免无谓抽调北/西/东关在任守将
  const busyIds = new Set();
  const busyLifeIds = new Set();
  for (const oid of PASS_IDS) {
    if (oid === 'south') continue;
    const o = st.passes[oid];
    if (o?.commanderId != null) busyIds.add(String(o.commanderId));
    if (o?.commanderLifeId) busyLifeIds.add(o.commanderLifeId);
  }
  const unassigned = perms.filter((d) => !busyIds.has(String(d.id)) && (!d.lifeId || !busyLifeIds.has(d.lifeId)));
  const pool = unassigned.length > 0 ? unassigned : perms;
  const preferred = pool.find((d) => d.name === '苏清秋')
    || [...pool].sort((a, b) => ((b.role === 'soldier' ? 10 : 0) + (b.level || 1)) - ((a.role === 'soldier' ? 10 : 0) + (a.level || 1)))[0]
    || null;
  if (preferred) {
    return {
      disciple: preferred,
      name: preferred.name,
      id: preferred.id,
      lifeId: typeof Kinship.ensureDiscipleLifeId === 'function' ? Kinship.ensureDiscipleLifeId(preferred) : String(preferred.id),
    };
  }
  return { disciple: null, name: '秦镇山', id: null, lifeId: null };
}

/** 触发标志性多结局切片《南关一夜》：暗泉异动、难民抵关、洄岫苏醒、弹出沉浸抉择对话 */
export function triggerNightOfSouthPass(game, opts = {}) {
  if (!game) return { ok: false, reason: '无效游戏状态。' };
  const st = ensurePassSiegeState(game);
  const slice = st.southPassSlice;
  if ((slice.status === 'resolved' || slice.status === 'combat') && !opts.force) {
    return {
      ok: false,
      alreadyResolved: slice.status === 'resolved',
      inCombat: slice.status === 'combat',
      choice: slice.choice,
      slice,
    };
  }

  // P1-11：当常规 activeSiege 正在进行时默认阻止强插《南关一夜》，防止孤儿化原有攻关敌军；
  // 若显式传入 force: true（如开发者工具）则先完整遣散原攻关敌军与状态再启动剧情！
  if (st.activeSiege) {
    if (!opts.force) {
      const activeName = getPassDisplayName(game, st.activeSiege.passId);
      const msg = `【${activeName}】战事正酣（${PHASE_LABELS[st.activeSiege.phase] || st.activeSiege.phase}），请先击退当前来敌后再赴南关决断！`;
      game.toast?.(`⚠️ ${msg}`, 'warn');
      return {
        ok: false,
        reason: 'active_siege_in_progress',
        activeSiege: st.activeSiege,
        msg,
      };
    }
    dismissActivePassSiege(game, 'night_of_south_pass_force');
  }

  // 渐进解锁相关 Cycle 5 系统键
  unlockCycle5Flag(game, 'pass_gatehouse');
  unlockCycle5Flag(game, 'pass_command');
  unlockCycle5Flag(game, 'ecology_survey');
  unlockCycle5Flag(game, 'guardian_encounter');
  unlockCycle5Flag(game, 'sect_traditions');

  const defender = pickSouthPassDefender(game);
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const promptToken = `spn_${Date.now().toString(36)}_${_southPassPromptSeq++}`;
  const capturedSessionGen = getGameSessionGen(game);
  const capturedWorldRef = game.worlds?.surface || null;

  slice.status = 'awaiting_choice';
  slice.triggeredDay = day;
  slice.resolvedDay = null;
  slice.choice = null;
  slice.outcome = null;
  slice.commanderId = defender.id;
  slice.commanderName = defender.name;
  slice.pendingNamedPass = null;
  slice.guardianEncounterId = `night_of_south_pass_d${day}`;
  slice._promptToken = promptToken;
  slice._sessionGen = capturedSessionGen;
  slice._hydratedPending = false;
  slice._hydratedAtGen = null;
  slice._worldRef = capturedWorldRef;

  // 剧情氛围同步：切入暴雨天气与夜雨时辰，使顶部天气栏、雨幕粒子与夜景光照贴合「子夜暴雨临关」
  const rainWeather = (Array.isArray(WEATHERS) && WEATHERS.find((w) => w && w.id === 'rain'))
    || { id: 'rain', name: '灵雨', rain: 1, snow: 0, tempDelta: -3, solarMult: 0.65 };
  game.weather = rainWeather;
  if (game.afterRainTimer > 0) game.afterRainTimer = 0;
  if (!Number.isFinite(game.timeOfDay) || (game.timeOfDay >= 5 && game.timeOfDay < 19.5)) {
    game.timeOfDay = 20.2;
  }

  // P1-13：若南关尚未任命守将且有存活常驻门人，必须经独占入口 assignPassCommander 任命（绝不让同一门人兼守两关！）
  if (!st.passes.south.commanderId && defender.disciple) {
    assignPassCommander(game, 'south', defender.id, { silent: true });
  }

  // P1-10：联动支柱 II 扰动暗泉，但严禁覆盖它域活跃山灵遭遇，也不覆盖已结算/已实体苏醒的南关山灵！
  slice.guardianOwned = false;
  try {
    const eco = getEcologyMod(game);
    const ecoState = typeof eco?.ensureEcologyState === 'function' ? eco.ensureEcologyState(game) : game.ecology;
    const activeEnc = ecoState?.activeEncounter || null;
    const otherBasinActive = !!(activeEnc && activeEnc.basinId && activeEnc.basinId !== 'south');
    const southBasinBefore = ecoState?.basins?.south || null;
    const southAlreadyResolved = southBasinBefore?.guardianState === 'resolved';
    const southAlreadyAwakened = southBasinBefore?.guardianState === 'awakened';

    eco?.recordEcologicalEvent?.(game, {
      kind: 'carve_cave',
      basinId: 'south',
      amount: 2,
      piercedSpring: true,
      suppressAwaken: true,
    });

    if (!otherBasinActive && !southAlreadyResolved && !southAlreadyAwakened) {
      const trigRes = eco?.triggerGuardianEncounter?.(game, 'south', {
        source: 'night_of_south_pass',
        spawnBoss: false,
        silent: true,
        encounterId: slice.guardianEncounterId,
      });
      if (trigRes?.ok) {
        slice.guardianOwned = true;
      }
    }
  } catch (_) {}

  try { game.audio?.play?.('warning_bell'); } catch (_) {}
  try { game.audio?.play?.('guardian_roar'); } catch (_) { game.audio?.play?.('warn'); }
  try { game.audio?.setMood?.('guardian'); } catch (_) {}

  const southSum = buildSinglePassSummary(game, 'south');
  const hasCharm = (game.inv?.mountain_charm || 0) >= 1;
  const bellHint = southSum.hasWarningBell ? '渡云关警世灵钟正自行嗡鸣共震' : '山风里回荡着远古暗泉的潮鸣';
  const callbackGuard = {
    expectedToken: promptToken,
    expectedSessionGen: capturedSessionGen,
    expectedWorldRef: capturedWorldRef,
    fromDialogue: true,
  };

  const pages = [
    `子夜暴雨倾盆，南山【渡云泽】地底暗泉突然倒涌，幽蓝水雾漫过石阶——十八名扶老携幼的南疆流民正沿着古道拼命奔向【${southSum.displayName}】！`,
    `更远处，赤红火把在雨幕中连成一线：趁夜截杀的南疆匪众正紧咬难民身后！而南山断崖之下，背负古泉的太古守护山灵【负泉巨螈·洄岫】已缓缓睁开幽蓝双目……`,
    `守关大将【${defender.name}】按剑立于关楼风口，回望掌门：“${bellHint}！放难民入谷便须冒死开闸迎敌；急封灵门可保关楼无虞；若敢鸣钟安抚洄岫，或可借太古灵泉一举解围——请掌门决断！”`,
  ];

  const choices = [
    {
      id: 'hold_open',
      label: '🏮 死守渡口，开闸放难民入谷！（迎战夜袭匪众，胜后收留南疆匠人、凝聚【归灯誓】并铭刻关名）',
      style: 'gold',
      onClick: (g) => resolveSouthPassChoice(g, 'hold_open', callbackGuard),
    },
    {
      id: 'seal_gate',
      label: '🛡️ 急封灵门，保全关防与山腹工坊！（修复关防、退散暗泉异动、得共鸣阵芯/灵石、凝聚【遗剑归宗】）',
      style: 'primary',
      onClick: (g) => resolveSouthPassChoice(g, 'seal_gate', callbackGuard),
    },
    {
      id: 'pacify_spring',
      label: hasCharm
        ? '🔔 鸣钟焚【山灵安魂符】，安抚洄岫引泉解围！（全救难民、和平安抚山灵、凝聚【敬山礼】）'
        : '🔔 鸣钟运灵（需【山灵安魂符】或 30 灵气），安抚洄岫引泉解围！（全救难民、和平安抚山灵、凝聚【敬山礼】）',
      style: 'good',
      onClick: (g) => resolveSouthPassChoice(g, 'pacify_spring', callbackGuard),
    },
  ];

  if (!opts.silent) {
    let opened = false;
    if (typeof Portraits.openSouthPassNightDialogue === 'function') {
      try {
        Portraits.openSouthPassNightDialogue(game, {
          commander: defender.disciple || { name: defender.name },
          passName: southSum.displayName,
          refugeeCount: 18,
          hasWarningBell: southSum.hasWarningBell,
          hasMountainCharm: hasCharm,
          sessionToken: promptToken,
          onChoice: (choiceId, g) => resolveSouthPassChoice(g || game, choiceId, callbackGuard),
        });
        opened = true;
      } catch (_) {}
    }
    if (!opened && typeof Portraits.openNpcDialogue === 'function') {
      try {
        Portraits.openNpcDialogue(game, {
          portraitKey: defender.name === '苏清秋' ? 'su_qingqiu' : (defender.name === '林霜' ? 'lin_shuang' : 'pass_veteran'),
          name: defender.name,
          title: `${southSum.displayName}守将 · 《南关一夜》`,
          sealText: '镇关',
          actBadge: '✦ 标志剧情 · 南关一夜 ✦',
          text: pages,
          choices,
        });
      } catch (_) {}
    }
  }

  game.toast?.(`🌊 标志剧情【南关一夜】启幕！暗泉涌动，洄岫苏醒，请速赴渡云关决断！`, 'warn');
  game.addLog?.(`🌊 《南关一夜》：南山暗泉异动，难民涌向【${southSum.displayName}】，太古山灵【负泉巨螈·洄岫】苏醒，待掌门定夺！`, 'gold');
  return { ok: true, slice, commanderName: defender.name, promptToken, choices: choices.map((c) => c.id) };
}

/** 结算《南关一夜》抉择（'hold_open' | 'seal_gate' | 'pacify_spring'）：严守 awaiting_choice、会话令牌与原子扣费 */
export function resolveSouthPassChoice(game, choice = 'hold_open', opts = {}) {
  if (!game) return { ok: false, reason: '无效游戏状态。' };
  const validChoices = ['hold_open', 'seal_gate', 'pacify_spring'];
  const picked = validChoices.includes(choice) ? choice : 'hold_open';
  const st = ensurePassSiegeState(game);
  const slice = st.southPassSlice;

  // P1-03：严格拒绝非 awaiting_choice 状态与跨会话/陈旧对话回调！
  if (slice.status === 'resolved') {
    return { ok: false, alreadyResolved: true, choice: slice.choice, namedPass: slice.namedPass, slice };
  }
  if (slice.status === 'combat') {
    return { ok: false, reason: 'in_combat', choice: slice.choice, slice };
  }
  if (slice.status !== 'awaiting_choice') {
    return { ok: false, reason: 'not_awaiting_choice', status: slice.status, slice };
  }
  if (opts?.expectedToken != null && (!slice._promptToken || slice._promptToken !== opts.expectedToken)) {
    return { ok: false, stale: true, reason: 'stale_dialogue_callback' };
  }
  if (opts?.expectedSessionGen != null && getGameSessionGen(game) !== opts.expectedSessionGen) {
    return { ok: false, stale: true, reason: 'stale_session' };
  }
  if (opts?.expectedWorldRef != null && game.worlds?.surface !== opts.expectedWorldRef) {
    return { ok: false, stale: true, reason: 'stale_world' };
  }
  // P1-03：水合待决态（hydratePassSiege 先于 game._sessionGen++ 执行）在同世界、同/次一提交会话代内自动绑定至新会话，
  // 确保读档后的新鲜三分支选择全部畅通，而跨会话/跨世界陈旧操作与旧弹窗回调一律严拒！
  const curSessionGen = getGameSessionGen(game);
  if (slice._worldRef && game.worlds?.surface && game.worlds.surface !== slice._worldRef) {
    return { ok: false, stale: true, reason: 'stale_world' };
  }
  if (slice._hydratedPending) {
    const hydGen = Number.isFinite(slice._hydratedAtGen) ? slice._hydratedAtGen : curSessionGen;
    if (curSessionGen < hydGen || curSessionGen > hydGen + 1) {
      return { ok: false, stale: true, reason: 'stale_session' };
    }
    slice._sessionGen = curSessionGen;
    slice._hydratedPending = false;
    slice._hydratedAtGen = null;
  } else if (Number.isFinite(game._sessionGen) && Number.isFinite(slice._sessionGen) && game._sessionGen !== slice._sessionGen) {
    return { ok: false, stale: true, reason: 'stale_session' };
  }

  const southRec = st.passes.south;
  const defender = pickSouthPassDefender(game);
  const cmdName = slice.commanderName || defender.name || '秦镇山';
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const anchors = getPassAnchorsPx(game, 'south');
  const eco = getEcologyMod(game);
  const tm = getTraditionsMod(game);

  if (picked === 'hold_open') {
    // P1-11：若此时存在非《南关一夜》的常规攻关在进行中，默认拒绝覆盖防孤儿敌军；显式 force 时先遣散旧波次！
    if (st.activeSiege && !st.activeSiege.isSouthPassSlice) {
      if (!opts?.force) {
        const activeName = getPassDisplayName(game, st.activeSiege.passId);
        const msg = `【${activeName}】战事正酣，请先击退当前来敌后再开闸死守南关！`;
        game.toast?.(`⚠️ ${msg}`, 'warn');
        return { ok: false, reason: 'active_siege_in_progress', activeSiege: st.activeSiege, msg };
      }
      dismissActivePassSiege(game, 'hold_open_force');
    }

    // P1-08 & P1-10：选择死守渡口先退散剧情唤醒的无实体山灵并转入 'combat' 实战阶段，战终由 resolveActivePassSiege 唯一一次发奖结算！
    dismissStoryOwnedSouthGuardian(game, slice);
    slice._promptToken = null;
    slice.choice = 'hold_open';
    slice.pendingNamedPass = `${cmdName}·渡云关`;

    const siegeRes = triggerPassSiege(game, 'south', {
      force: true,
      immediateAssault: true,
      enemyCount: 5,
      isSouthPassSlice: true,
    });
    const spawnedSiege = siegeRes?.siege || null;

    if (spawnedSiege && spawnedSiege.spawnedCount > 0) {
      slice.status = 'combat';
      slice.waveTag = spawnedSiege.tag;
      const combatMsg = `开闸迎敌！${spawnedSiege.spawnedCount} 名南疆夜袭匪众扑向【${southRec.customName || southRec.baseName}】，击退全部来敌即可迎难民入谷并凝聚【归灯誓】！`;
      game.audio?.play?.('gong');
      game.toast?.(`🏮 ${combatMsg}`, 'warn');
      game.addLog?.(`🏮 《南关一夜》：${combatMsg}`, 'gold');
      return {
        ok: true,
        choice: 'hold_open',
        status: 'combat',
        pending: true,
        namedPass: slice.pendingNamedPass,
        traditionUnlocked: null,
        refugeesSaved: 0,
        siege: spawnedSiege,
        msg: combatMsg,
      };
    }

    // 地形完全封死导致 0 敌生成：不产生第二场攻关，直接执行唯一一次战终结算
    const fin = finalizeSouthPassHoldOpenVictory(game, null);
    return { ...fin, siege: null };
  }

  if (picked === 'seal_gate') {
    // P1-10：急封灵门时显式退散剧情唤醒的无实体南关山灵，杜绝事后在 [M] 舆图白嫖镇杀！
    dismissStoryOwnedSouthGuardian(game, slice);

    const newPassName = `${cmdName}·镇云关`;
    slice.refugeesSaved = 0;
    southRec.morale = clamp((southRec.morale || 80) - 5, 45, 90);
    southRec.victories = (southRec.victories || 0) + 1;

    // 修复南关所有城防设施至满血
    const fort = scanPassFortifications(game, 'south');
    for (const b of fort.damagedBuildings) b.hp = b.maxHp;

    const coreId = ITEMS.resonance_core ? 'resonance_core' : 'iron';
    game.addItem?.(coreId, coreId === 'resonance_core' ? 2 : 12);
    game.addItem?.('spirit_stone', 12);
    game.addItem?.('science', 50);
    if (defender.disciple && typeof Kinship.grantDiscipleXp === 'function') {
      Kinship.grantDiscipleXp(defender.disciple, 45, game);
    }

    // 真实代价感：轻微全宗记忆「南关封门之叹」
    if (!Array.isArray(game.sectMemories)) game.sectMemories = [];
    const absNow = day + (game.timeOfDay || 12) / 24;
    game.sectMemories.push({ id: 'south_pass_seal_sigh', label: '南关封门保城防之叹', delta: -3, until: absNow + 1.5 });
    if (game.sectMemories.length > 14) game.sectMemories.shift();

    southRec.customName = newPassName;
    southRec.namedFor = cmdName;
    syncCustomNameToWorldPass(game, 'south', newPassName);

    slice.status = 'resolved';
    slice.resolvedDay = day;
    slice.choice = 'seal_gate';
    slice.outcome = 'sealed';
    slice.namedPass = newPassName;
    slice.chronicleLogged = true;
    slice._promptToken = null;

    try {
      tm?.unlockTraditionCandidate?.(game, 'yi_jian_gui_zong');
      tm?.recordSpatialMemory?.(game, {
        kind: 'night_of_south_pass',
        encounterId: slice.guardianEncounterId || `south_pass_seal_d${day}`,
        subjectId: defender.lifeId || 'player',
        witnessIds: [],
        location: { tx: anchors.center.tx, ty: anchors.center.ty },
        passId: 'south',
        intensity: 80,
        label: `《南关一夜》：${cmdName}急封${newPassName}保全城防`,
      });
    } catch (_) {}

    const outcomeSummary = `灵门紧闭保全关楼与工坊，暗泉异动渐平，获 ${ITEMS[coreId]?.name || coreId} 与灵石，凝聚【遗剑归宗】；南关铭刻【${newPassName}】！`;
    const chronicleText = `【南关一夜】南山暗泉暴涨之际，掌门与${cmdName}果断急封灵门保全关防与山腹工坊，重铸秩序并铭刻【${newPassName}】。`;
    appendPassChronicle(game, chronicleText, 'milestone', {
      id: `ch_south_pass_night_${day}_seal_gate`,
      icon: '🛡️',
      title: `南关一夜 · ${newPassName}`,
      actors: [cmdName, newPassName],
      cause: '南山暗泉异变',
      outcome: outcomeSummary,
    });

    if (!game.stats) game.stats = {};
    game.stats.southPassResolved = 'seal_gate';
    game.audio?.play?.('build');
    game.toast?.(`🏮 《南关一夜》尘埃落定！${outcomeSummary}`, 'good');
    game.addLog?.(`🏮 ${chronicleText}`, 'gold');

    return {
      ok: true,
      choice: 'seal_gate',
      namedPass: newPassName,
      traditionUnlocked: 'yi_jian_gui_zong',
      refugeesSaved: 0,
      siege: null,
      msg: outcomeSummary,
    };
  }

  // 抉择三：pacify_spring —— P1-09 严守「先验山灵资格 + 先验资源（mountain_charm >= 1 或满足灵气消耗）→ 校验全过才原子扣费发奖！」
  const southBasin = typeof eco?.getBasinState === 'function' ? eco.getBasinState(game, 'south') : null;
  const ecoState = typeof eco?.ensureEcologyState === 'function' ? eco.ensureEcologyState(game) : game.ecology;
  if (!southBasin || southBasin.guardianState === 'resolved') {
    const msg = '渡云泽太古山灵【洄岫】因果已结，无法再借鸣钟安抚解围，请另择死守或封门之策！';
    game.toast?.(`⚠️ ${msg}`, 'warn');
    return { ok: false, reason: 'guardian_already_resolved', msg };
  }
  if (ecoState?.activeEncounter && ecoState.activeEncounter.basinId && ecoState.activeEncounter.basinId !== 'south' && southBasin.guardianState !== 'awakened') {
    const msg = '当前它域山灵遭遇尚未平息，南山洄岫未及响应，请先化解他域山灵或改择其他抉择！';
    game.toast?.(`⚠️ ${msg}`, 'warn');
    return { ok: false, reason: 'other_guardian_active', msg };
  }
  if (southBasin.guardianState !== 'awakened') {
    const msg = '南山太古山灵【洄岫】当前未现身渡云泽，无法行鸣钟安抚之仪！';
    game.toast?.(`⚠️ ${msg}`, 'warn');
    return { ok: false, reason: 'guardian_not_awakened', msg };
  }

  const tradMods = getTraditionModsSafe(game);
  const pacifyBonus = Math.max(0, Number(tradMods?.guardianPacifyBonus) || 0);
  const qiCost = Math.max(15, Math.round(30 * (1 - Math.min(0.4, pacifyBonus))));
  const haveCharm = Math.floor(Number(game.inv?.mountain_charm) || 0);
  const haveQi = Number.isFinite(Number(game.player?.qi)) ? Number(game.player.qi) : 0;
  const useCharm = haveCharm >= 1;
  const canPayQi = !useCharm && haveQi >= qiCost;

  if (!useCharm && !canPayQi && !game._devGodMode) {
    const msg = `鸣钟安抚【洄岫】需消耗【山灵安魂符】×1 或至少 ${qiCost} 点灵气（当前符 ${haveCharm}、灵气 ${Math.floor(haveQi)}）！`;
    game.toast?.(`⚠️ ${msg}`, 'warn');
    return {
      ok: false,
      reason: 'insufficient_resources',
      needItem: 'mountain_charm',
      needQi: qiCost,
      haveCharm,
      haveQi,
      msg,
    };
  }

  // 原子调用 Ecology.resolveGuardianEncounter：绝不在失败时兜底扣符或发奖！
  const ecoMode = useCharm ? 'pact' : 'appease';
  const encId = slice.guardianEncounterId || `night_of_south_pass_d${day}`;
  let ecoRes = null;
  try {
    ecoRes = eco?.resolveGuardianEncounter?.(game, 'south', ecoMode, { encounterId: encId });
  } catch (err) {
    ecoRes = { ok: false, reason: err?.message || 'ecology_error' };
  }
  if (!ecoRes || ecoRes.ok !== true) {
    const msg = ecoRes?.message || '山灵安抚仪式未能成契，资源未消耗，请重新决断。';
    game.toast?.(`⚠️ ${msg}`, 'warn');
    return { ok: false, reason: ecoRes?.reason || 'guardian_resolution_failed', ecoRes, msg };
  }

  // 生态结算成功后才原子扣除灵气（若走安魂符路径，Ecology 已完成单次扣符）并提交奖励与冠名！
  if (!useCharm && !game._devGodMode && game.player) {
    game.player.qi = Math.max(0, haveQi - qiCost);
  }

  const newPassName = `${cmdName}·洄岫渡`;
  const rewardScale = 1 + pacifyBonus;
  const sciGain = Math.round(60 * rewardScale);
  const cultGain = Math.round(85 * rewardScale);
  const repGain = Math.round(25 * rewardScale);

  slice.refugeesSaved = 18;
  slice.guardianOwned = false;
  southRec.morale = 100;
  southRec.victories = (southRec.victories || 0) + 1;
  st.totalSiegesWon = (st.totalSiegesWon || 0) + 1;

  const essenceId = ITEMS.guardian_essence ? 'guardian_essence' : 'spirit_stone';
  game.addItem?.(essenceId, essenceId === 'guardian_essence' ? 1 : 14);
  game.addItem?.('science', sciGain);
  if (game.player) game.player.cult = (game.player.cult || 0) + cultGain;
  if (!game.stats) game.stats = {};
  game.stats.sectReputation = (game.stats.sectReputation || 0) + repGain;
  game.stats.southPassResolved = 'pacify_spring';

  if (defender.disciple && typeof Kinship.grantDiscipleXp === 'function') {
    Kinship.grantDiscipleXp(defender.disciple, 65, game);
  }

  southRec.customName = newPassName;
  southRec.namedFor = cmdName;
  syncCustomNameToWorldPass(game, 'south', newPassName);

  slice.status = 'resolved';
  slice.resolvedDay = day;
  slice.choice = 'pacify_spring';
  slice.outcome = 'pacified';
  slice.namedPass = newPassName;
  slice.chronicleLogged = true;
  slice._promptToken = null;

  try {
    tm?.unlockTraditionCandidate?.(game, 'jing_shan_li');
    tm?.recordSpatialMemory?.(game, {
      kind: 'night_of_south_pass',
      encounterId: `${encId}_story`,
      subjectId: defender.lifeId || 'player',
      witnessIds: [],
      location: { tx: anchors.center.tx, ty: anchors.center.ty },
      passId: 'south',
      intensity: 95,
      label: `《南关一夜》：${cmdName}鸣钟安抚洄岫铭刻${newPassName}`,
    });
  } catch (_) {}

  const outcomeSummary = `钟声抚平太古山灵【洄岫】之怒，灵泉雾障退敌救下全部 18 名难民，凝聚【敬山礼】；南关永久铭刻【${newPassName}】！`;
  const chronicleText = `【南关一夜】掌门与${cmdName}鸣钟安抚太古山灵【负泉巨螈·洄岫】，灵泉化雾退散匪众、庇护十八难民，宗门凝聚【敬山礼】，南关永铭【${newPassName}】！`;

  appendPassChronicle(game, chronicleText, 'milestone', {
    id: `ch_south_pass_night_${day}_pacify_spring`,
    icon: '🏮',
    title: `南关一夜 · ${newPassName}`,
    actors: [cmdName, '负泉巨螈·洄岫', newPassName],
    cause: '南山暗泉异变',
    outcome: outcomeSummary,
  });

  try { game.audio?.play?.('warning_bell'); } catch (_) {}
  game.audio?.play?.('achievement');
  game.toast?.(`🏮 《南关一夜》尘埃落定！${outcomeSummary}`, 'good');
  game.addLog?.(`🏮 ${chronicleText}`, 'gold');

  return {
    ok: true,
    choice: 'pacify_spring',
    namedPass: newPassName,
    traditionUnlocked: 'jing_shan_li',
    refugeesSaved: 18,
    ecoMode,
    siege: null,
    msg: outcomeSummary,
  };
}

function sanitizeOptionalStr(v, maxLen = 48) {
  if (typeof v !== 'string') return null;
  const s = v.trim().slice(0, maxLen);
  return s.length > 0 ? s : null;
}

function sanitizeOptionalDay(v) {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 1) return null;
  return Math.floor(v);
}

function strictOptionalString(v, fieldName, maxLen = 48) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') {
    throw new TypeError(`[PassSiege] Invalid string field "${fieldName}"`);
  }
  const s = v.trim().slice(0, maxLen);
  return s.length > 0 ? s : null;
}

function strictOptionalId(v, fieldName, maxLen = 48) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'string') return v.trim().slice(0, maxLen) || null;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v).slice(0, maxLen);
  throw new TypeError(`[PassSiege] Invalid id field "${fieldName}"`);
}

function strictOptionalNumber(v, fieldName, { min = 0, max = 1e9, integer = true, fallback = 0 } = {}) {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new TypeError(`[PassSiege] Invalid numeric field "${fieldName}"`);
  }
  const val = integer ? Math.floor(v) : v;
  return clamp(val, min, max);
}

function strictOptionalDay(v, fieldName) {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 1) {
    throw new TypeError(`[PassSiege] Invalid day field "${fieldName}"`);
  }
  return Math.floor(v);
}

function strictOptionalBool(v, fieldName, fallback = false) {
  if (v === undefined || v === null) return fallback;
  if (typeof v !== 'boolean') {
    throw new TypeError(`[PassSiege] Invalid boolean field "${fieldName}"`);
  }
  return v;
}

/** 序列化四关防御、活跃攻关阶段/波次/计时器、守将铭刻与《南关一夜》进度（Schema v4 安全增量段） */
export function serializePassSiege(game) {
  const st = ensurePassSiegeState(game);
  if (!st) return null;
  const passes = {};
  for (const id of PASS_IDS) {
    const p = st.passes[id] || createDefaultPassRecord(id);
    passes[id] = {
      id,
      baseName: typeof p.baseName === 'string' && p.baseName ? p.baseName : PASS_META[id].baseName,
      customName: sanitizeOptionalStr(p.customName, 40),
      namedFor: sanitizeOptionalStr(p.namedFor, 24),
      commanderId: (typeof p.commanderId === 'string' || typeof p.commanderId === 'number') ? String(p.commanderId).slice(0, 48) : null,
      commanderLifeId: sanitizeOptionalStr(p.commanderLifeId, 64),
      commanderName: sanitizeOptionalStr(p.commanderName, 24),
      victories: Math.max(0, Math.floor(Number.isFinite(p.victories) ? p.victories : 0)),
      breaches: Math.max(0, Math.floor(Number.isFinite(p.breaches) ? p.breaches : 0)),
      lastSiegeDay: sanitizeOptionalDay(p.lastSiegeDay),
      morale: clamp(Math.round(Number.isFinite(p.morale) ? p.morale : 80), 0, 100),
      rebuildingUntilDay: Math.max(0, Math.floor(Number.isFinite(p.rebuildingUntilDay) ? p.rebuildingUntilDay : 0)),
    };
  }
  const sp = st.southPassSlice || createDefaultSouthPassSlice();
  const s = st.activeSiege;
  const activeSiege = (s && typeof s === 'object' && PASS_META[s.passId] && SIEGE_PHASES.includes(s.phase))
    ? {
        tag: sanitizeOptionalStr(s.tag, 64) || `pass_${s.passId}_d${Math.max(1, Math.floor(Number(s.day) || 1))}`,
        passId: s.passId,
        passName: sanitizeOptionalStr(s.passName, 40) || PASS_META[s.passId].baseName,
        phase: s.phase,
        phaseTimer: Math.max(0, Number((Number.isFinite(s.phaseTimer) ? s.phaseTimer : 0).toFixed(2))),
        elapsed: Math.max(0, Number((Number.isFinite(s.elapsed) ? s.elapsed : 0).toFixed(2))),
        assaultElapsed: Math.max(0, Number((Number.isFinite(s.assaultElapsed) ? s.assaultElapsed : 0).toFixed(2))),
        desiredCount: clamp(Math.floor(Number.isFinite(s.desiredCount) ? s.desiredCount : 5), 1, 24),
        spawnedCount: clamp(Math.floor(Number.isFinite(s.spawnedCount) ? s.spawnedCount : 0), 0, 24),
        remaining: clamp(Math.floor(Number.isFinite(s.remaining) ? s.remaining : 0), 0, 24),
        kills: clamp(Math.floor(Number.isFinite(s.kills) ? s.kills : 0), 0, 999),
        hasWarningBell: !!s.hasWarningBell,
        commanderName: sanitizeOptionalStr(s.commanderName, 24),
        isSouthPassSlice: !!s.isSouthPassSlice,
        waveEnemiesSpawned: !!s.waveEnemiesSpawned,
        day: sanitizeOptionalDay(s.day) || Math.max(1, Math.floor(Number(game.day) || 1)),
        outcome: (s.outcome === 'victory' || s.outcome === 'breach') ? s.outcome : null,
      }
    : null;

  return {
    passes,
    activeSiege,
    southPassSlice: {
      status: ['idle', 'awaiting_choice', 'combat', 'resolved'].includes(sp.status) ? sp.status : 'idle',
      triggeredDay: sanitizeOptionalDay(sp.triggeredDay),
      resolvedDay: sanitizeOptionalDay(sp.resolvedDay),
      choice: ['hold_open', 'seal_gate', 'pacify_spring'].includes(sp.choice) ? sp.choice : null,
      outcome: ['victory', 'breach', 'sealed', 'pacified'].includes(sp.outcome) ? sp.outcome : null,
      commanderId: (typeof sp.commanderId === 'string' || typeof sp.commanderId === 'number') ? String(sp.commanderId).slice(0, 48) : null,
      commanderName: sanitizeOptionalStr(sp.commanderName, 24),
      refugeesSaved: Math.max(0, Math.floor(Number.isFinite(sp.refugeesSaved) ? sp.refugeesSaved : 0)),
      waveTag: sanitizeOptionalStr(sp.waveTag, 64),
      namedPass: sanitizeOptionalStr(sp.namedPass, 40),
      pendingNamedPass: sanitizeOptionalStr(sp.pendingNamedPass, 40),
      chronicleLogged: !!sp.chronicleLogged,
      guardianOwned: !!sp.guardianOwned,
      guardianEncounterId: sanitizeOptionalStr(sp.guardianEncounterId, 64),
    },
    totalSiegesWon: Math.max(0, Math.floor(Number.isFinite(st.totalSiegesWon) ? st.totalSiegesWon : 0)),
    totalSiegesTriggered: Math.max(0, Math.floor(Number.isFinite(st.totalSiegesTriggered) ? st.totalSiegesTriggered : 0)),
    lastAutoSiegeDay: sanitizeOptionalDay(st.lastAutoSiegeDay),
    lastTollDay: sanitizeOptionalDay(st.lastTollDay),
  };
}

/**
 * P0-01 & P1-04：原子化水合 Schema v4 四关状态：
 * 1. 先在独立候选态中深度校验全部嵌套数值/字符串/布尔/枚举（拒 {toString:0} / NaN / 越型），异常直接抛出且绝不污染原运行态与原 world.passes；
 * 2. 校验通过后一次性提交、同步关名，并将持久化 activeSiege 与读档后的地表敌军（waveTag/passSiegeId）精确关联！
 */
export function hydratePassSiege(game, data = null) {
  if (!game || typeof game !== 'object') return null;
  if (data === null || data === undefined) {
    resetPassSiegeState(game);
    return ensurePassSiegeState(game);
  }
  if (!isPlainObject(data)) {
    throw new TypeError('[PassSiege] Invalid passSiege payload: expected plain object or null');
  }
  const src = (data.passSiege !== undefined)
    ? (isPlainObject(data.passSiege) ? data.passSiege : (() => { throw new TypeError('[PassSiege] Invalid nested passSiege object'); })())
    : data;

  // 在独立候选态中构造并校验全部嵌套字段（失败则原 game.passSiege 与 world.passes 零篡改！）
  const nextPasses = {};
  for (const id of PASS_IDS) {
    nextPasses[id] = createDefaultPassRecord(id);
  }

  if (src.passes !== undefined && src.passes !== null) {
    if (!isPlainObject(src.passes)) {
      throw new TypeError('[PassSiege] Invalid passes map');
    }
    for (const id of PASS_IDS) {
      const raw = src.passes[id];
      if (raw === undefined || raw === null) continue;
      if (!isPlainObject(raw)) {
        throw new TypeError(`[PassSiege] Invalid pass record "${id}"`);
      }
      const dst = nextPasses[id];
      if (raw.id !== undefined && raw.id !== null && raw.id !== id) {
        throw new TypeError(`[PassSiege] Invalid pass record id "${id}"`);
      }
      if (raw.baseName !== undefined && raw.baseName !== null) {
        const bn = strictOptionalString(raw.baseName, `passes.${id}.baseName`, 40);
        if (bn) dst.baseName = bn;
      }
      dst.customName = strictOptionalString(raw.customName, `passes.${id}.customName`, 40);
      dst.namedFor = strictOptionalString(raw.namedFor, `passes.${id}.namedFor`, 24);
      dst.commanderId = strictOptionalId(raw.commanderId, `passes.${id}.commanderId`, 48);
      dst.commanderLifeId = strictOptionalString(raw.commanderLifeId, `passes.${id}.commanderLifeId`, 64);
      dst.commanderName = strictOptionalString(raw.commanderName, `passes.${id}.commanderName`, 24);
      dst.victories = strictOptionalNumber(raw.victories, `passes.${id}.victories`, { min: 0, max: 1e6, integer: true, fallback: 0 });
      dst.breaches = strictOptionalNumber(raw.breaches, `passes.${id}.breaches`, { min: 0, max: 1e6, integer: true, fallback: 0 });
      dst.lastSiegeDay = strictOptionalDay(raw.lastSiegeDay, `passes.${id}.lastSiegeDay`);
      dst.morale = strictOptionalNumber(raw.morale, `passes.${id}.morale`, { min: 0, max: 100, integer: true, fallback: 80 });
      dst.rebuildingUntilDay = strictOptionalNumber(raw.rebuildingUntilDay, `passes.${id}.rebuildingUntilDay`, { min: 0, max: 1e6, integer: true, fallback: 0 });
    }
  }

  const nextSlice = createDefaultSouthPassSlice();
  nextSlice._promptToken = null;
  nextSlice._sessionGen = getGameSessionGen(game);
  nextSlice._worldRef = game.worlds?.surface || null;

  if (src.southPassSlice !== undefined && src.southPassSlice !== null) {
    if (!isPlainObject(src.southPassSlice)) {
      throw new TypeError('[PassSiege] Invalid southPassSlice object');
    }
    const rawSp = src.southPassSlice;
    if (rawSp.status !== undefined && rawSp.status !== null) {
      if (typeof rawSp.status !== 'string' || !['idle', 'awaiting_choice', 'combat', 'resolved'].includes(rawSp.status)) {
        throw new TypeError('[PassSiege] Invalid southPassSlice.status');
      }
      nextSlice.status = rawSp.status;
    }
    nextSlice.triggeredDay = strictOptionalDay(rawSp.triggeredDay, 'southPassSlice.triggeredDay');
    nextSlice.resolvedDay = strictOptionalDay(rawSp.resolvedDay, 'southPassSlice.resolvedDay');
    if (rawSp.choice !== undefined && rawSp.choice !== null) {
      if (typeof rawSp.choice !== 'string' || !['hold_open', 'seal_gate', 'pacify_spring'].includes(rawSp.choice)) {
        throw new TypeError('[PassSiege] Invalid southPassSlice.choice');
      }
      nextSlice.choice = rawSp.choice;
    }
    if (rawSp.outcome !== undefined && rawSp.outcome !== null) {
      if (typeof rawSp.outcome !== 'string' || !['victory', 'breach', 'sealed', 'pacified'].includes(rawSp.outcome)) {
        throw new TypeError('[PassSiege] Invalid southPassSlice.outcome');
      }
      nextSlice.outcome = rawSp.outcome;
    }
    nextSlice.commanderId = strictOptionalId(rawSp.commanderId, 'southPassSlice.commanderId', 48);
    nextSlice.commanderName = strictOptionalString(rawSp.commanderName, 'southPassSlice.commanderName', 24);
    nextSlice.refugeesSaved = strictOptionalNumber(rawSp.refugeesSaved, 'southPassSlice.refugeesSaved', { min: 0, max: 1e5, integer: true, fallback: 0 });
    nextSlice.waveTag = strictOptionalString(rawSp.waveTag, 'southPassSlice.waveTag', 64);
    nextSlice.namedPass = strictOptionalString(rawSp.namedPass, 'southPassSlice.namedPass', 40);
    nextSlice.pendingNamedPass = strictOptionalString(rawSp.pendingNamedPass, 'southPassSlice.pendingNamedPass', 40);
    nextSlice.chronicleLogged = strictOptionalBool(rawSp.chronicleLogged, 'southPassSlice.chronicleLogged', false);
    nextSlice.guardianOwned = strictOptionalBool(rawSp.guardianOwned, 'southPassSlice.guardianOwned', false);
    nextSlice.guardianEncounterId = strictOptionalString(rawSp.guardianEncounterId, 'southPassSlice.guardianEncounterId', 64);
  }

  // P1-03：还原 awaiting_choice 时签发全新 promptToken 并标记水合待绑定，
  // 既令旧会话遗留弹窗因 token 不匹配被拦截，又让读档完成（含随后 _sessionGen++）后的新鲜三分支决策全部正常生效！
  if (nextSlice.status === 'awaiting_choice') {
    nextSlice._promptToken = `spn_hyd_${Date.now().toString(36)}_${_southPassPromptSeq++}`;
    nextSlice._hydratedPending = true;
    nextSlice._hydratedAtGen = getGameSessionGen(game);
    nextSlice._sessionGen = null;
  } else {
    nextSlice._promptToken = null;
    nextSlice._hydratedPending = false;
    nextSlice._hydratedAtGen = null;
    nextSlice._sessionGen = getGameSessionGen(game);
  }

  let nextActiveSiege = null;
  if (src.activeSiege !== undefined && src.activeSiege !== null) {
    if (!isPlainObject(src.activeSiege)) {
      throw new TypeError('[PassSiege] Invalid activeSiege object');
    }
    const rawS = src.activeSiege;
    if (typeof rawS.passId !== 'string' || !PASS_META[rawS.passId]) {
      throw new TypeError('[PassSiege] Invalid activeSiege.passId');
    }
    if (typeof rawS.phase !== 'string' || !SIEGE_PHASES.includes(rawS.phase)) {
      throw new TypeError('[PassSiege] Invalid activeSiege.phase');
    }
    const tag = strictOptionalString(rawS.tag, 'activeSiege.tag', 64)
      || `pass_${rawS.passId}_d${Math.max(1, Math.floor(Number(game.day) || 1))}`;
    if (rawS.outcome !== undefined && rawS.outcome !== null && rawS.outcome !== 'victory' && rawS.outcome !== 'breach') {
      throw new TypeError('[PassSiege] Invalid activeSiege.outcome');
    }
    const isSettledIntermediate = rawS.phase === 'retreat' || rawS.phase === 'breach';
    const rawTimer = strictOptionalNumber(rawS.phaseTimer, 'activeSiege.phaseTimer', { min: 0, max: 3600, integer: false, fallback: 0 });
    nextActiveSiege = {
      tag,
      passId: rawS.passId,
      passName: strictOptionalString(rawS.passName, 'activeSiege.passName', 40) || PASS_META[rawS.passId].baseName,
      // v3.5.0 读档遇到已结算的 retreat/breach 立即归一推进至 rebuild，防止卡死阻断后续攻关！
      phase: isSettledIntermediate ? 'rebuild' : rawS.phase,
      phaseTimer: isSettledIntermediate ? (rawTimer > 0 ? Math.min(rawTimer, 10) : 4.0) : rawTimer,
      elapsed: strictOptionalNumber(rawS.elapsed, 'activeSiege.elapsed', { min: 0, max: 36000, integer: false, fallback: 0 }),
      assaultElapsed: strictOptionalNumber(rawS.assaultElapsed, 'activeSiege.assaultElapsed', { min: 0, max: 3600, integer: false, fallback: 0 }),
      desiredCount: strictOptionalNumber(rawS.desiredCount, 'activeSiege.desiredCount', { min: 1, max: 24, integer: true, fallback: 5 }),
      spawnedCount: strictOptionalNumber(rawS.spawnedCount, 'activeSiege.spawnedCount', { min: 0, max: 24, integer: true, fallback: 0 }),
      remaining: isSettledIntermediate ? 0 : strictOptionalNumber(rawS.remaining, 'activeSiege.remaining', { min: 0, max: 24, integer: true, fallback: 0 }),
      kills: strictOptionalNumber(rawS.kills, 'activeSiege.kills', { min: 0, max: 999, integer: true, fallback: 0 }),
      hasWarningBell: strictOptionalBool(rawS.hasWarningBell, 'activeSiege.hasWarningBell', false),
      commanderName: strictOptionalString(rawS.commanderName, 'activeSiege.commanderName', 24),
      isSouthPassSlice: strictOptionalBool(rawS.isSouthPassSlice, 'activeSiege.isSouthPassSlice', false),
      waveEnemiesSpawned: strictOptionalBool(rawS.waveEnemiesSpawned, 'activeSiege.waveEnemiesSpawned', rawS.phase === 'assault'),
      day: strictOptionalDay(rawS.day, 'activeSiege.day') || Math.max(1, Math.floor(Number(game.day) || 1)),
      outcome: rawS.outcome || (rawS.phase === 'breach' ? 'breach' : (rawS.phase === 'retreat' ? 'victory' : null)),
      _normalizedFromPhase: isSettledIntermediate ? rawS.phase : null,
    };
  }

  const totalSiegesWon = strictOptionalNumber(src.totalSiegesWon, 'totalSiegesWon', { min: 0, max: 1e6, integer: true, fallback: 0 });
  const totalSiegesTriggered = strictOptionalNumber(src.totalSiegesTriggered, 'totalSiegesTriggered', { min: 0, max: 1e6, integer: true, fallback: 0 });
  const lastAutoSiegeDay = strictOptionalDay(src.lastAutoSiegeDay, 'lastAutoSiegeDay');
  const lastTollDay = strictOptionalDay(src.lastTollDay, 'lastTollDay');

  // 全部校验通过——原子提交到 game.passSiege 并同步关名！
  game.passSiege = {
    passes: nextPasses,
    activeSiege: nextActiveSiege,
    southPassSlice: nextSlice,
    totalSiegesWon,
    totalSiegesTriggered,
    lastAutoSiegeDay,
    lastTollDay,
  };
  syncAllPassNamesToWorld(game);

  // P1-04：读档后将地表存活敌军（waveTag / passSiegeId）与 activeSiege / southPassSlice.combat 精确关联！
  const surfaceEnemies = Array.isArray(game.enemies?.surface) ? game.enemies.surface : [];
  for (const e of surfaceEnemies) {
    if (!e || !(e.hp > 0)) continue;
    const tag = e.waveTag || e._passSiegeTag || e._southPassTag || null;
    const pid = e.passSiegeId || e._passId || null;
    if (tag) {
      e._passSiegeTag = tag;
      e.waveTag = tag;
    }
    if (pid && PASS_META[pid]) {
      e._passId = pid;
      e.passSiegeId = pid;
    }
  }

  // 若处于《南关一夜》combat 态且旧档缺失 activeSiege，则按残存 waveTag 敌军重建攻关上下文
  if (!game.passSiege.activeSiege && nextSlice.status === 'combat' && nextSlice.waveTag) {
    const matched = surfaceEnemies.filter(
      (e) => e && e.hp > 0 && (e.waveTag === nextSlice.waveTag || e._passSiegeTag === nextSlice.waveTag || e._southPassTag === nextSlice.waveTag)
    );
    if (matched.length > 0) {
      game.passSiege.activeSiege = {
        tag: nextSlice.waveTag,
        passId: 'south',
        passName: nextPasses.south.customName || nextPasses.south.baseName,
        phase: 'assault',
        phaseTimer: 0,
        elapsed: 0,
        assaultElapsed: 0,
        desiredCount: matched.length,
        spawnedCount: matched.length,
        remaining: matched.length,
        kills: 0,
        hasWarningBell: false,
        commanderName: nextSlice.commanderName || null,
        isSouthPassSlice: true,
        waveEnemiesSpawned: true,
        day: nextSlice.triggeredDay || Math.max(1, Math.floor(Number(game.day) || 1)),
        outcome: null,
      };
    }
  }

  const active = game.passSiege.activeSiege;
  if (active && active._normalizedFromPhase) {
    const prevPhase = active._normalizedFromPhase;
    delete active._normalizedFromPhase;
    settlePassSiegeWaveEnemies(game, active, prevPhase === 'breach' ? 'breach' : 'retreat');
  } else if (active && active.phase === 'rebuild') {
    // 已进入 rebuild 收尾态时确保无残留旧 waveTag 孤儿敌军
    settlePassSiegeWaveEnemies(game, active, active.outcome === 'breach' ? 'breach' : 'retreat');
  }
  if (active && active.phase === 'assault') {
    // 兼容仅保存了 passSiegeId 而未保存 waveTag 的敌军记录，按关隘绑定回当前波次
    for (const e of surfaceEnemies) {
      if (!e || !(e.hp > 0)) continue;
      if (!e._passSiegeTag && !e.waveTag && (e.passSiegeId === active.passId || e._passId === active.passId)) {
        e._passSiegeTag = active.tag;
        e.waveTag = active.tag;
        if (active.isSouthPassSlice) e._southPassTag = active.tag;
      }
    }
    const matched = surfaceEnemies.filter((e) => e && e.hp > 0 && isEnemyOfSiege(e, active));
    active.remaining = matched.length;
    if (matched.length > 0) {
      active.spawnedCount = Math.max(active.spawnedCount, matched.length);
      active.waveEnemiesSpawned = true;
    }
  }

  return ensurePassSiegeState(game);
}

export { PHASE_LABELS as PASS_SIEGE_PHASE_LABELS };
