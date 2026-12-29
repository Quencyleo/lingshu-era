import { grantTriumph } from './cultivationPath.js';
import { shipArt } from './portArt.js';
// 灵枢纪元 · 360° 深空仙舟星舰舰队大战引擎（零外部资源，纯程序化高清像素 60 FPS）
// 适用于 scaleIndex >= 2（恒星系 / 银河星系 / 诸天星海 / 宇宙 / 无尽多元）星域亲征决战。
//
// 公开集成接口：
//   startSpaceBattle(game, targetNode, scaleIndex)
//   updateSpaceBattle(game, dt)
//   renderSpaceBattle(ctx, canvas, game)
//   handleSpaceBattleKeyDown(game, code)
//   handleSpaceBattleMouse(game, type, sx, sy, button)
//   endSpaceBattle(game, victory)
//   smiteSpaceBattle(game)
//   isSpaceBattleActive(game)
//   FLEET_DOCTRINES / setSpaceBattleDoctrine(game, doctrineId) / triggerSpaceReinforcement(game)
//   startApexTrial(game) / allocateApexLoadout(game, shieldModules, cannonModules)

import { COMMAND_INSIGNIA, commandInsignia } from './insigniaArt.js';
import { renderOrbitSky } from './orbitArt.js';
import * as SpaceOps from './spaceOperations.js';
import * as Front from './spaceFront.js';
import * as Fleet from './spaceFleet.js';
import { drawFittedHull, drawCommandVessel, drawFleetRound, gunBadge, drawAim } from './spaceFleetArt.js';
import { renderFront, frontRadar, frontSprite, swordBadge } from './spaceFrontArt.js';
import { storageRoom } from './coreOverhaul.js';
import { getCharacterMapSprite } from './characterAppearance.js';
import * as CosmosMod from './cosmos.js';
import * as FactionsMod from './factions.js';
import * as WorldMod from './world.js';
import * as CoreRegistry from './coreRegistry.js';
import {
  initSpaceZoneArena, getFleetSummary, hasSpaceTransport, unloadSpaceCargo, ensureStarportState,
  updateSpaceZoneObjects,
  renderSpaceZoneObjects,
  checkSpaceZoneProjectileHit,
  removeInSpaceTradeDockBar,
} from './starportIndustry.js';

// ============================================================================
//  联机通信安全桥接（严禁静态导入 multiplayer.js 防止 ESM 循环）
// ============================================================================
function _broadcastCoopAction(game, kind, payload = {}) {
  if (!game || !kind) return false;
  try {
    if (typeof game.multiplayer?.broadcastAction === 'function') {
      return game.multiplayer.broadcastAction(game, kind, payload);
    }
    if (typeof game._mpBroadcastAction === 'function') {
      return game._mpBroadcastAction(kind, payload);
    }
    if (typeof game._broadcastCoopAction === 'function') {
      return game._broadcastCoopAction(kind, payload);
    }
    const ws = game.multiplayer?._ws;
    if (game.multiplayer?.connected && ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'action', kind, payload }));
      return true;
    }
  } catch (_) {}
  return false;
}

function _isCoopSpaceBattle(game, sb) {
  return !!(game?.multiplayer?.connected && sb?.coop);
}

function _claimSpaceVictoryIdempotent(game, battleId) {
  if (!game || !battleId) return true;
  const pid = game.multiplayer?.playerId || 'local';
  const key = `${battleId}::${pid}`;
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  if (!Array.isArray(game.stats.spaceClaimedBattles)) game.stats.spaceClaimedBattles = [];
  if (game.stats.spaceClaimedBattles.includes(key)) return false;
  game.stats.spaceClaimedBattles.push(key);
  if (game.stats.spaceClaimedBattles.length > 60) {
    game.stats.spaceClaimedBattles = game.stats.spaceClaimedBattles.slice(-60);
  }
  return true;
}

function _broadcastSpaceSync(game, sb) {
  if (!_isCoopSpaceBattle(game, sb) || !sb.coop.isRunHost) return false;
  if (sb.boss?.hiddenByZone) return false;
  const f = sb.flagship;
  const boss = sb.boss;
  sb.coop.lastSyncAt = Date.now();
  return _broadcastCoopAction(game, 'space_sync', {
    battleId: sb.coop.battleId,
    doctrineId: sb.doctrine,
    scaleIndex: sb.scaleIndex,
    flagship: f ? {
      ...(sb.bodyFlight ? {bodyFlight: true} : {}),
      ...(f.helm ? {helm:f.helm.id, mount:f.mount, blades:f.helm.blades} : {}),
      x: Math.round(f.x),
      y: Math.round(f.y),
      vx: Math.round(f.vx || 0),
      vy: Math.round(f.vy || 0),
      angle: Number((f.angle || 0).toFixed(2)),
      hp: Math.round(f.hp),
      maxHp: Math.round(f.maxHp),
      shield: Math.round(f.shield),
      maxShield: Math.round(f.maxShield),
      freeCharges: sb.apex?.freeReinforceCharges || 0,
      reinforceDiscount: sb.cosmicLaws?.effects?.reinforceDiscount || 1,
    } : null,
    boss: boss ? {
      x: Math.round(boss.x),
      y: Math.round(boss.y),
      hp: Math.round(boss.hp),
      maxHp: Math.round(boss.maxHp),
      shield: Math.round(boss.shield),
      maxShield: Math.round(boss.maxShield),
      phase: boss.phase || 1,
      rot: Number((boss.rot || 0).toFixed(2)),
      spires: (boss.spires || []).map((sp) => Math.round(sp.hp)),
      front: Front.packFront(sb.front),
      deathRayState: boss.deathRay?.state || 'idle',
      deathRayAngle: Number((boss.deathRay?.angle || 0).toFixed(2)),
    } : null,
    subTitan: sb.subTitan ? {
      x: Math.round(sb.subTitan.x),
      y: Math.round(sb.subTitan.y),
      hp: Math.round(sb.subTitan.hp),
      maxHp: Math.round(sb.subTitan.maxHp),
      shield: Math.round(sb.subTitan.shield),
      maxShield: Math.round(sb.subTitan.maxShield),
    } : null,
    apex: sb.apex ? {
      stage: sb.apex.stage || 1,
      crystalsBroken: !!sb.apex.crystalsBroken,
      crystals: (sb.apex.crystals || []).map((c) => [Math.round(c.x), Math.round(c.y), Math.round(c.hp), Math.round(c.maxHp)]),
    } : null,
    enemies: (sb.enemies || []).slice(0, 24).map((en) => [
      en.kind,
      Math.round(en.x),
      Math.round(en.y),
      Math.round(en.hp),
      Math.round(en.maxHp),
      Number((en.angle || 0).toFixed(2)),
    ]),
    peers: Array.from(sb.coop.remoteShips.values()).map((rs) => ({
      playerId: rs.playerId,
      nickname: rs.nickname,
      color: rs.color,
      role: rs.role,
      x: Math.round(rs.x),
      y: Math.round(rs.y),
      angle: Number((rs.angle || 0).toFixed(2)),
      hp: Math.round(rs.hp || 100),
      maxHp: Math.round(rs.maxHp || 100),
    })),
  });
}

function _emitCoopSpaceFire(game, sb, firePayload = {}) {
  if (!_isCoopSpaceBattle(game, sb)) return false;
  const now = Date.now();
  const isImportant = firePayload.fireKind === 'shield_overdrive'
    || firePayload.fireKind === 'torpedo'
    || firePayload.fireKind === 'star_beam'
    || firePayload.fireKind === 'reinforce';
  if (!isImportant && now - (sb.coop._lastFireBroadcastAt || 0) < 135) return false;
  sb.coop._lastFireBroadcastAt = now;
  const f = sb.flagship;
  return _broadcastCoopAction(game, 'space_fire', {
    battleId: sb.coop.battleId,
    role: sb.coop.role || (sb.coop.isRunHost ? 'flagship' : 'wingman'),
    x: Math.round(firePayload.x ?? f?.x ?? 0),
    y: Math.round(firePayload.y ?? f?.y ?? 0),
    angle: Number(Number(firePayload.angle ?? f?.angle ?? 0).toFixed(2)),
    tx: firePayload.tx !== undefined ? Math.round(firePayload.tx) : undefined,
    ty: firePayload.ty !== undefined ? Math.round(firePayload.ty) : undefined,
    targetKind: firePayload.targetKind || 'boss',
    fireKind: firePayload.fireKind || 'salvo',
    dmg: Math.max(0, Math.round(Number(firePayload.dmg || 0))),
    pct: firePayload.pct !== undefined ? Number(firePayload.pct) : undefined,
    color: typeof firePayload.color === 'string' ? firePayload.color : (game.multiplayer?.color || '#38f9d7'),
  });
}

// 注册 [G] 工厂曲率增援至 CoreRegistry 统一网络命令（若底座已支持 registerNetCommand）
function reinforcementCost(sb) {
  const discount = sb.cosmicLaws?.effects?.reinforceDiscount || 1;
  const battery = Math.max(1, Math.round(2 * discount));
  return discount <= 0.5 ? { battery } : { mech_core: 1, battery };
}

if (typeof CoreRegistry.registerNetCommand === 'function') {
  try {
    CoreRegistry.registerNetCommand('space:reinforce', {
      domain: 'space',
      allowGuest: true,
      rateLimitMs: 400,
      prepareGuestEscrow(game) {
        const sb = game.spaceBattle;
        if (sb.apex?.freeReinforceCharges > 0) return { patchPayload: { free: true } };
        const cost = reinforcementCost(sb);
        const useCrystal = !Object.entries(cost).every(([id, n]) => (game.inv?.[id] || 0) >= n);
        return { items: useCrystal ? { void_crystal: 1 } : cost, patchPayload: { useCrystal } };
      },
      validate(game, payload, ctx) {
        if (!isSpaceBattleActive(game)) return { ok: false, reason: 'not_in_space_battle' };
        const sb = game.spaceBattle;
        if (ctx.isRemoteGuest && (!sb.coop?.isRunHost || sb.coop.battleId !== payload.battleId ||
            !sb.coop.joinedPeers?.has(ctx.actorId))) return { ok: false, reason: 'not_participant' };
        if (!sb.flagship || sb.victorySeq || sb.defeatSeq || sb.flagship.gCd > 0) {
          return { ok: false, reason: 'cooldown_or_finished' };
        }
        return { ok: true };
      },
      executeHost(game, payload, ctx) {
        const sb = game.spaceBattle;
        const free = Boolean(payload.free);
        if (ctx.isRemoteGuest) {
          const cost = free ? {} : (payload.useCrystal ? { void_crystal: 1 } : reinforcementCost(sb));
          if ((free && !(sb.apex?.freeReinforceCharges > 0)) || !CoreRegistry.matchesGuestEscrow(payload, cost)) {
            return { ok: false, reason: 'cost_changed' };
          }
        }
        const ok = triggerWarpReinforcement(game, sb, { fromNetCommand: true, guestPaid: ctx.isRemoteGuest && !free });
        return { ok: !!ok, charges: sb.apex?.freeReinforceCharges || 0 };
      },
      applyAck(game, result, payload) {
        const sb = game.spaceBattle;
        if (sb?.coop?.battleId !== payload.battleId || !sb.flagship) return;
        if (sb.apex) sb.apex.freeReinforceCharges = result.charges;
        sb.flagship.gCd = sb.flagship.gMaxCd;
      },
    }, { source: 'spacebattle', allowOverride: true });
  } catch (_) {}
}

const {
  getScaleMeta,
  getCosmicMegastructureCounts,
  calculateCosmicPower,
  ensureCosmicState,
  canAscendScale,
} = CosmosMod;

// ============================================================================
//  v2.4 舰队三大战术流派 & 宇宙法则 / 遗物 / 军械改造联动定义
// ============================================================================
export const FLEET_DOCTRINES = {
  carrier_swarm: {
    id: 'carrier_swarm',
    key: '1',
    name: '航母蜂群',
    icon: '',
    shortDesc: '截击机 +45% · 弹幕密度拉满',
    color: '#38f9d7',
  },
  siege_artillery: {
    id: 'siege_artillery',
    key: '2',
    name: '重炮破盾',
    icon: '',
    shortDesc: '歼星炮CD -25% · 破盾/炮塔伤 +40%',
    color: '#fbbf24',
  },
  sword_vanguard: {
    id: 'sword_vanguard',
    key: '3',
    name: '御剑突袭',
    icon: '',
    shortDesc: '机动 +30% · 降维星剑 +12 · 瞬移增伤',
    color: '#c084fc',
  },
};

// 安全兜底法则定义（优先以 cosmos.js/config.js getCosmicLayerLaws 返回的 law.effects 为唯一权威）
const KNOWN_COSMIC_LAWS = {
  shield_null: {
    id: 'shield_null', icon: '', name: '灵盾衰弱',
    desc: '本维时空排斥护盾：敌我护盾上限 -45%，但双方舰体装甲与机动速度 +25%！',
    effects: { shieldMult: 0.55, hullMult: 1.25, speedMult: 1.25 },
  },
  twin_titans: {
    id: 'twin_titans', icon: '', name: '双子泰坦',
    desc: '敌方深空母舰旁额外跃迁 1 艘护卫副泰坦；击破后额外获得 1.8 倍虚空结晶与科研！',
    effects: { twinTitans: true, rewardMult: 1.8 },
  },
  wormhole_ambush: {
    id: 'wormhole_ambush', icon: '', name: '虫洞伏击',
    desc: '亚空间裂缝极度活跃：敌方虫洞增援提速 +45%，但我方 [G] 曲率紧急增援消耗减半！',
    effects: { wormholeRateMult: 1.45, reinforceDiscount: 0.5 },
  },
  nebula_overcharge: {
    id: 'nebula_overcharge', icon: '', name: '高能星云',
    desc: '高能灵子星云充盈战场：深空主炮与降维剑域冷却 -25%，舰队全武器伤害 +30%！',
    effects: { cdMult: 0.75, dmgMult: 1.30 },
  },
  gravity_well: {
    id: 'gravity_well', icon: '', name: '黑洞引力井',
    desc: '强引力畸变降低战机机动 -15%，但重炮、鱼雷与歼星主炮对泰坦伤害 +35%！',
    effects: { speedMult: 0.85, heavyDmgMult: 1.35 },
  },
  golden_ether: {
    id: 'golden_ether', icon: '', name: '鸿蒙灵潮',
    desc: '星海灵气充沛：本维度每日朝贡与战利品 +60%，旗舰护盾回复速度 +40%！',
    effects: { tributeMult: 1.6, shieldRegenMult: 1.4 },
  },
};

function resolveCosmicLayerLaws(game, scaleIndex) {
  let raw = null;
  try {
    if (typeof CosmosMod.getCosmicLayerLaws === 'function') {
      raw = CosmosMod.getCosmicLayerLaws(game, scaleIndex);
    }
  } catch (_) {}
  if (!Array.isArray(raw) || raw.length === 0) {
    const ll = game?.cosmos?.layerLaws;
    if (ll) raw = ll[scaleIndex] || ll[String(scaleIndex)] || null;
  }
  if (!Array.isArray(raw) || raw.length === 0) {
    const lm = game?.cosmos?.layerMeta?.[scaleIndex] || game?.cosmos?.layerMeta?.[String(scaleIndex)];
    if (Array.isArray(lm?.laws)) raw = lm.laws;
  }

  const catalog = CosmosMod.COSMIC_LAYER_LAWS || KNOWN_COSMIC_LAWS;
  const list = [];
  const flags = {
    twin_titans: false,
    shield_null: false,
    wormhole_ambush: false,
    nebula_overcharge: false,
    gravity_well: false,
    golden_ether: false,
  };
  // 直接从每条 law.effects 及 NG+ 轮回法则严格聚合全部收益与代价倍率（严防携带法则与层法则重复叠加）
  const effects = {
    shieldMult: 1.0,
    hullMult: 1.0,
    speedMult: 1.0,
    playerSpeedMult: 1.0,
    enemySpeedMult: 1.0,
    enemyHpMult: 1.0,
    bossHpMult: 1.0,
    enemyDmgMult: 1.0,
    incomingDmgMult: 1.0,
    dmgMult: 1.0,
    heavyDmgMult: 1.0,
    cdMult: 1.0,
    dashCdMult: 1.0,
    critBonus: 0,
    shieldRegenMult: 1.0,
    wormholeRateMult: 1.0,
    reinforceDiscount: 1.0,
    tributeMult: 1.0,
    lootMult: 1.0,
    sciMult: 1.0,
    rewardMult: 1.0,
    twinTitans: false,
    ngPlusActive: false,
    ngPlusCycle: 0,
    ngPlusLawId: null,
    ngPlusTitle: '',
  };

  // 读取 NG+ 轮回法则权威聚合倍率（getNgPlusModifiers）
  let ngMods = null;
  try {
    if (typeof CosmosMod.getNgPlusModifiers === 'function') {
      const m = CosmosMod.getNgPlusModifiers(game);
      if (m && m.active && m.lawId) ngMods = m;
    }
  } catch (_) {}

  if (ngMods) {
    effects.ngPlusActive = true;
    effects.ngPlusCycle = ngMods.cycle || 1;
    effects.ngPlusLawId = ngMods.lawId;
    effects.ngPlusTitle = ngMods.lawDef?.title || ngMods.lawDef?.name || ngMods.lawId;

    if (Number.isFinite(ngMods.shieldMult) && ngMods.shieldMult > 0) effects.shieldMult *= ngMods.shieldMult;
    if (Number.isFinite(ngMods.hullMult) && ngMods.hullMult > 0) effects.hullMult *= ngMods.hullMult;
    if (Number.isFinite(ngMods.playerSpeedMult) && ngMods.playerSpeedMult > 0) {
      effects.playerSpeedMult *= ngMods.playerSpeedMult;
      effects.speedMult *= ngMods.playerSpeedMult;
    }
    if (Number.isFinite(ngMods.enemySpeedMult) && ngMods.enemySpeedMult > 0) effects.enemySpeedMult *= ngMods.enemySpeedMult;
    if (Number.isFinite(ngMods.enemyHpMult) && ngMods.enemyHpMult > 0) effects.enemyHpMult *= ngMods.enemyHpMult;
    if (Number.isFinite(ngMods.bossHpMult) && ngMods.bossHpMult > 0) effects.bossHpMult *= ngMods.bossHpMult;
    if (Number.isFinite(ngMods.enemyDmgMult) && ngMods.enemyDmgMult > 0) effects.enemyDmgMult *= ngMods.enemyDmgMult;
    if (Number.isFinite(ngMods.incomingDmgMult) && ngMods.incomingDmgMult > 0) effects.incomingDmgMult *= ngMods.incomingDmgMult;
    if (Number.isFinite(ngMods.dmgMult) && ngMods.dmgMult > 0) effects.dmgMult *= ngMods.dmgMult;
    if (Number.isFinite(ngMods.heavyDmgMult) && ngMods.heavyDmgMult > 0) effects.heavyDmgMult *= ngMods.heavyDmgMult;
    if (Number.isFinite(ngMods.cdMult) && ngMods.cdMult > 0) effects.cdMult *= ngMods.cdMult;
    if (Number.isFinite(ngMods.dashCdMult) && ngMods.dashCdMult > 0) effects.dashCdMult *= ngMods.dashCdMult;
    if (Number.isFinite(ngMods.critBonus) && ngMods.critBonus > 0) effects.critBonus += ngMods.critBonus;
    if (Number.isFinite(ngMods.wormholeRateMult) && ngMods.wormholeRateMult > 0) effects.wormholeRateMult *= ngMods.wormholeRateMult;
    if (Number.isFinite(ngMods.reinforceDiscount) && ngMods.reinforceDiscount > 0) {
      effects.reinforceDiscount = Math.min(effects.reinforceDiscount, ngMods.reinforceDiscount);
    }
    if (Number.isFinite(ngMods.tributeMult) && ngMods.tributeMult > 0) effects.tributeMult *= ngMods.tributeMult;
    if (Number.isFinite(ngMods.lootMult) && ngMods.lootMult > 0) effects.lootMult *= ngMods.lootMult;
    if (Number.isFinite(ngMods.sciMult) && ngMods.sciMult > 0) effects.sciMult *= ngMods.sciMult;
    if (ngMods.twinTitans) effects.twinTitans = true;
    if (ngMods.lawId in flags) flags[ngMods.lawId] = true;

    list.push({
      id: ngMods.lawId,
      icon: ngMods.lawDef?.icon || '✦',
      name: `轮回·${effects.ngPlusTitle}(第${effects.ngPlusCycle}世)`,
      desc: `${ngMods.lawDef?.boon || ''} ${ngMods.lawDef?.curse || ''}`.trim(),
      fromNgPlus: true,
      effects: { ...(ngMods.lawDef?.effects || {}) },
    });
  }

  if (Array.isArray(raw)) {
    for (const item of raw) {
      const id = typeof item === 'string' ? item : (item?.id || item?.key || '');
      if (!id) continue;
      // 若该法则已由 NG+ 轮回权威倍率生效，跳过重复乘算以防双倍叠加！
      if (ngMods && id === ngMods.lawId) continue;

      const preset = catalog[id] || KNOWN_COSMIC_LAWS[id];
      const ef = (typeof item === 'object' && item?.effects) ? item.effects : (preset?.effects || {});
      list.push({
        id,
        icon: (typeof item === 'object' && item?.icon) || preset?.icon || '◆',
        name: (typeof item === 'object' && item?.name) || preset?.name || id,
        desc: (typeof item === 'object' && item?.desc) || preset?.desc || '高维宇宙法则生效中',
        effects: { ...ef },
      });
      if (id in flags) flags[id] = true;

      if (Number.isFinite(ef.shieldMult) && ef.shieldMult > 0) effects.shieldMult *= ef.shieldMult;
      if (Number.isFinite(ef.hullMult) && ef.hullMult > 0) {
        // 非 NG+ 层法则（如护盾失效·双方舰体装甲 +25%）仅在此统一折算一次至敌我三端，杜绝 NG+ 敌方双乘
        effects.hullMult *= ef.hullMult;
        if (!Number.isFinite(ef.enemyHpMult)) effects.enemyHpMult *= ef.hullMult;
        if (!Number.isFinite(ef.bossHpMult)) effects.bossHpMult *= ef.hullMult;
      }
      if (Number.isFinite(ef.enemyHpMult) && ef.enemyHpMult > 0) effects.enemyHpMult *= ef.enemyHpMult;
      if (Number.isFinite(ef.bossHpMult) && ef.bossHpMult > 0) effects.bossHpMult *= ef.bossHpMult;
      if (Number.isFinite(ef.speedMult) && ef.speedMult > 0) {
        effects.speedMult *= ef.speedMult;
        effects.playerSpeedMult *= ef.speedMult;
        effects.enemySpeedMult *= ef.speedMult;
      }
      if (Number.isFinite(ef.dmgMult) && ef.dmgMult > 0) effects.dmgMult *= ef.dmgMult;
      if (Number.isFinite(ef.heavyDmgMult) && ef.heavyDmgMult > 0) effects.heavyDmgMult *= ef.heavyDmgMult;
      if (Number.isFinite(ef.cdMult) && ef.cdMult > 0) effects.cdMult *= ef.cdMult;
      if (Number.isFinite(ef.dashCdMult) && ef.dashCdMult > 0) effects.dashCdMult *= ef.dashCdMult;
      if (Number.isFinite(ef.critBonus) && ef.critBonus > 0) effects.critBonus += ef.critBonus;
      if (Number.isFinite(ef.shieldRegenMult) && ef.shieldRegenMult > 0) effects.shieldRegenMult *= ef.shieldRegenMult;
      if (Number.isFinite(ef.wormholeRateMult) && ef.wormholeRateMult > 0) effects.wormholeRateMult *= ef.wormholeRateMult;
      if (Number.isFinite(ef.reinforceDiscount) && ef.reinforceDiscount > 0) {
        effects.reinforceDiscount = Math.min(effects.reinforceDiscount, ef.reinforceDiscount);
      }
      if (Number.isFinite(ef.tributeMult) && ef.tributeMult > 0) effects.tributeMult *= ef.tributeMult;
      if (Number.isFinite(ef.rewardMult) && ef.rewardMult > 0) effects.rewardMult *= ef.rewardMult;
      if (ef.twinTitans) effects.twinTitans = true;
    }
  }
  return { list, flags, effects };
}

function resolveCosmicRelics(game) {
  const mods = {
    count: 0,
    names: [],
    flagHpMult: 1,
    flagShieldMult: 1,
    beamDmgMult: 1,
    spaceDmgMult: 1,
    cdSpeedMult: 1,
    allyFireRateMult: 1,
    extraSwords: 0,
    swordDmgMult: 1,
    hullRegenRate: 0,
    shieldRegenMult: 1,
    lootMult: 1,
    dashCdMult: 1,
    extraReinforce: 0,
    extraFleetCap: 0,
    allyStatMult: 1,
  };

  // 优先读取 cosmos.js 权威聚合倍率 getCosmicRelicModifiers(game)
  try {
    if (typeof CosmosMod.getCosmicRelicModifiers === 'function') {
      const cm = CosmosMod.getCosmicRelicModifiers(game);
      if (cm) {
        if (Number.isFinite(cm.spaceDmgMult) && cm.spaceDmgMult > 0) mods.spaceDmgMult = cm.spaceDmgMult;
        if (Number.isFinite(cm.spaceShieldMult) && cm.spaceShieldMult > 0) mods.flagShieldMult = cm.spaceShieldMult;
        if (Number.isFinite(cm.spaceCdMult) && cm.spaceCdMult > 0 && cm.spaceCdMult < 1) {
          mods.cdSpeedMult = 1 / cm.spaceCdMult;
        }
        if (Number.isFinite(cm.bonusStarSwords)) mods.extraSwords = Math.max(0, Math.floor(cm.bonusStarSwords));
        if (Number.isFinite(cm.bonusFleet)) mods.extraFleetCap = Math.max(0, Math.floor(cm.bonusFleet));
        if (Number.isFinite(cm.lootMult) && cm.lootMult > 0) mods.lootMult = cm.lootMult;
      }
    }
  } catch (_) {}

  const raw = game?.cosmos?.relics;
  if (!raw) return mods;

  const catalog = CosmosMod.COSMIC_RELICS || {};
  const entries = [];
  if (Array.isArray(raw)) {
    for (const r of raw) {
      const id = typeof r === 'string' ? r : (r?.id || r?.key || '');
      if (id) entries.push({ id, obj: typeof r === 'object' ? r : catalog[id] });
    }
  } else if (typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw)) {
      if (v) entries.push({ id: k, obj: typeof v === 'object' ? v : catalog[k] });
    }
  }

  for (const { id, obj } of entries) {
    mods.count++;
    const label = obj?.name || id;
    mods.names.push(label);
    const sig = `${id} ${label}`.toLowerCase();

    if (/taichu|primordial|star_core|太初星核/.test(sig)) {
      mods.flagHpMult += 0.20;
      mods.beamDmgMult += 0.25;
    }
    if (/overclock|matrix|tiangong|超频矩阵/.test(sig)) {
      mods.allyFireRateMult += 0.20;
    }
    if (/sword|jianxia|青冥剑匣/.test(sig)) {
      if (mods.extraSwords === 0) mods.extraSwords += 8;
      mods.swordDmgMult += 0.30;
    }
    if (/leyline|bounty|spirit|abundance|vein|seal|丰饶印|灵脉/.test(sig)) {
      mods.hullRegenRate += 0.015;
      mods.shieldRegenMult += 0.40;
    }
    if (/warp|stargate|gate|token|edict|星门令|跃迁/.test(sig)) {
      mods.dashCdMult *= 0.78;
      mods.extraReinforce += 2;
    }
    if (/crown|sovereign|dominion|myriad|multiverse|统御冠|万界/.test(sig)) {
      mods.allyStatMult += 0.20;
    }
  }
  return mods;
}

function resolveFactionUpgrades(game) {
  const out = {
    siegeMult: 1.0,
    rangedMult: 1.0,
    meleeMult: 1.0,
    shieldMult: 1.0,
    shieldRegenBonus: 0,
    hpMult: 1.0,
    atkSpeedMult: 1.0,
    critBonus: 0,
    dmgReduction: 0,
    lifesteal: 0,
    lootBonus: 0,
    spaceBeamCdReduce: 0,
    spaceKillShield: 0,
    totalTiers: 0,
  };

  // 直接对接 js/factions.js 权威接口 getArmyUpgradeModifiers(game)
  try {
    const ext = typeof FactionsMod.getArmyUpgradeModifiers === 'function'
      ? FactionsMod.getArmyUpgradeModifiers(game)
      : (typeof game?.getArmyUpgradeModifiers === 'function' ? game.getArmyUpgradeModifiers() : null);
    if (ext && typeof ext === 'object') {
      out.siegeMult = 1 + (Number(ext.siegeMultBonus) || 0);
      out.rangedMult = 1 + (Number(ext.rangedDmgBonus) || 0);
      out.meleeMult = 1 + (Number(ext.meleeDmgBonus) || 0);
      out.shieldMult = 1 + (Number(ext.shieldBonus) || 0);
      out.shieldRegenBonus = Number(ext.shieldRegenBonus) || 0;
      out.hpMult = 1 + (Number(ext.hpBonus) || 0);
      out.atkSpeedMult = 1 + (Number(ext.atkSpeedBonus) || 0);
      out.critBonus = clamp(Number(ext.critBonus) || 0, 0, 0.65);
      out.dmgReduction = clamp(Number(ext.dmgReduction) || 0, 0, 0.45);
      out.lifesteal = clamp(Number(ext.lifesteal) || 0, 0, 0.45);
      out.lootBonus = Number(ext.lootBonus) || 0;
      out.spaceBeamCdReduce = clamp(Number(ext.spaceBeamCdReduce) || 0, 0, 0.45);
      out.spaceKillShield = Math.max(0, Number(ext.spaceKillShield) || 0);
      out.totalTiers = Number(ext.totalTierCount) || (Array.isArray(ext.summaryTags) ? ext.summaryTags.length : 0);
      return out;
    }
  } catch (_) {}

  const fu = game?.factionUpgrades;
  if (!fu || typeof fu !== 'object') return out;
  const tiersObj = fu.tiers && typeof fu.tiers === 'object' ? fu.tiers : fu;
  for (const [k, v] of Object.entries(tiersObj)) {
    const tier = typeof v === 'number' ? v : Number(v?.tier ?? v?.level ?? 0);
    if (!Number.isFinite(tier) || tier <= 0) continue;
    out.totalTiers += tier;
    const branch = String(v?.branch || k).toLowerCase();
    if (/siege|mojia/.test(branch)) out.siegeMult += 0.15 * tier;
    else if (/ranged|corp/.test(branch)) out.rangedMult += 0.12 * tier;
    else if (/undead|blood/.test(branch)) out.lifesteal = Math.min(0.24, out.lifesteal + 0.06 * tier);
    else if (/tianting|shield/.test(branch)) out.shieldMult += 0.14 * tier;
    else if (/sword/.test(branch)) out.meleeMult += 0.13 * tier;
  }
  return out;
}

function resolveFactorySupply(game) {
  const inv = game?.inv || {};
  const battery = Math.max(0, Math.floor(Number(inv.battery || 0)));
  const mechCore = Math.max(0, Math.floor(Number(inv.mech_core || 0)));
  const voidCrystal = Math.max(0, Math.floor(Number(inv.void_crystal || 0)));
  return {
    battery,
    mechCore,
    voidCrystal,
    shieldBonus: clamp(Math.floor(battery / 2) * 0.025, 0, 0.35),
    fireBonus: clamp(mechCore * 0.035, 0, 0.40),
    penBonus: clamp(voidCrystal * 0.04, 0, 0.36),
  };
}

// v3.0.0: 读取轨道逐格拼装巡天母舰（game.vehicles.orbitalShip）的定制舰炮/护盾/聚变堆/曲率引擎/驻守门人加成
export function getOrbitalShipSpaceBonuses(game) {
  const empty = {
    active: false,
    shipName: '',
    moduleCount: 0,
    cannonCount: 0,
    shieldGenCount: 0,
    reactorCount: 0,
    hullCount: 0,
    warpCount: 0,
    bayCount: 0,
    crewCount: 0,
    fireBonus: 0,
    lanceBonus: 0,
    shieldBonus: 0,
    shieldRegenBonus: 0,
    hullBonus: 0,
    hullRegenRate: 0,
    reactorCdBonus: 0,
    speedBonus: 0,
    dashCdMult: 1.0,
    bonusFleet: 0,
    fireMult: 1.0,
    lanceMult: 1.0,
    shieldMult: 1.0,
    shieldRegenMult: 1.0,
    hullMult: 1.0,
    reactorCdSpeed: 1.0,
    speedMult: 1.0,
  };
  const ship = game?.vehicles?.orbitalShip || game?.orbitalShip;
  if (!ship || typeof ship !== 'object' || Array.isArray(ship)) return empty;

  let moduleCount = 0;
  let cannonCount = 0;
  let shieldGenCount = 0;
  let reactorCount = 0;
  let hullCount = 0;
  let warpCount = 0;
  let bayCount = 0;

  const inspectCell = (cell) => {
    if (!cell) return;
    const rawId = typeof cell === 'string'
      ? cell
      : (cell.partId || cell.moduleId || cell.id || cell.type || cell.kind || '');
    const id = String(rawId).toLowerCase();
    if (!id || id === 'empty' || id === 'none') return;
    moduleCount++;
    if (/shield/.test(id)) shieldGenCount++;
    else if (/lance|cannon|turret|weapon|gun|rail|laser/.test(id)) cannonCount++;
    else if (/reactor|fusion|power|core|generator/.test(id)) reactorCount++;
    else if (/warp|engine|thruster|drive/.test(id)) warpCount++;
    else if (/hull|keel|armor|frame|plating|bridge|command/.test(id)) hullCount++;
    else if (/drop|pod|hangar|eco|farm|train|cultiv|bay|cabin/.test(id)) bayCount++;
    else hullCount++;
  };

  if (Array.isArray(ship.grid)) {
    for (const row of ship.grid) {
      if (Array.isArray(row)) {
        for (const cell of row) inspectCell(cell);
      } else {
        inspectCell(row);
      }
    }
  } else if (ship.grid && typeof ship.grid === 'object') {
    for (const cell of Object.values(ship.grid)) inspectCell(cell);
  }
  if (moduleCount === 0 && Array.isArray(ship.modules)) {
    for (const m of ship.modules) inspectCell(m);
  } else if (moduleCount === 0 && ship.modules && typeof ship.modules === 'object') {
    for (const m of Object.values(ship.modules)) inspectCell(m);
  }
  if (moduleCount === 0 && Array.isArray(ship.parts)) {
    for (const p of ship.parts) inspectCell(p);
  }

  // 兼容预汇总字段（直接对齐 vehicles.js ship.stats.spaceBattleBonuses，绝不重复叠算）
  const st = ship.stats || ship.summary || ship.bonuses || {};
  const sbb = (st && typeof st.spaceBattleBonuses === 'object' && st.spaceBattleBonuses) ? st.spaceBattleBonuses : null;
  if (st && st.isOperational === false) return empty;

  cannonCount = Math.max(cannonCount, Math.max(0, Math.floor(Number(st.cannonCount ?? st.lanceCount ?? st.weapons ?? 0) || 0)));
  shieldGenCount = Math.max(shieldGenCount, Math.max(0, Math.floor(Number(st.shieldGenCount ?? st.shieldCount ?? st.shields ?? 0) || 0)));
  reactorCount = Math.max(reactorCount, Math.max(0, Math.floor(Number(st.reactorCount ?? st.reactors ?? 0) || 0)));
  hullCount = Math.max(hullCount, Math.max(0, Math.floor(Number(st.hullCount ?? st.keelCount ?? 0) || 0)));
  warpCount = Math.max(warpCount, Math.max(0, Math.floor(Number(st.warpCount ?? st.engineCount ?? 0) || 0)));
  moduleCount = Math.max(moduleCount, Math.max(0, Math.floor(Number(st.moduleCount || 0))), cannonCount + shieldGenCount + reactorCount + hullCount + warpCount + bayCount);

  let crewCount = 0;
  const rawCrew = Array.isArray(ship.crew) ? ship.crew
    : Array.isArray(ship.assignedDisciples) ? ship.assignedDisciples
    : Array.isArray(ship.crewIds) ? ship.crewIds : null;
  if (rawCrew) {
    crewCount = rawCrew.filter((c) => c && (typeof c === 'string' || (c.hp === undefined || c.hp > 0))).length;
  } else if (Number.isFinite(Number(ship.crewCount ?? st.crewCount))) {
    crewCount = Math.max(0, Math.floor(Number(ship.crewCount ?? st.crewCount)));
  }

  const explicitFire = Math.max(
    0,
    Number(st.firepowerBonus ?? st.cannonBonus ?? st.spaceDmgBonus ?? 0) || 0,
    sbb && Number.isFinite(Number(sbb.cannonMult)) ? Math.max(0, Number(sbb.cannonMult) - 1) : 0
  );
  const explicitShield = Math.max(
    0,
    Number(st.shieldBonus ?? st.spaceShieldBonus ?? 0) || 0,
    sbb && Number.isFinite(Number(sbb.shieldMult)) ? Math.max(0, Number(sbb.shieldMult) - 1) : 0
  );
  const explicitReactor = Math.max(
    0,
    Number(st.reactorCdBonus ?? st.cdBonus ?? st.spaceCdBonus ?? 0) || 0,
    sbb && Number.isFinite(Number(sbb.fireRateMult)) ? Math.max(0, Number(sbb.fireRateMult) - 1) : 0
  );
  const explicitHull = Math.max(
    0,
    Number(st.hullBonus ?? st.spaceHullBonus ?? 0) || 0,
    sbb && Number.isFinite(Number(sbb.hullMult)) ? Math.max(0, Number(sbb.hullMult) - 1) : 0
  );
  const explicitSpeed = Math.max(
    0,
    Number(st.speedBonus ?? st.warpBonus ?? 0) || 0,
    sbb && Number.isFinite(Number(sbb.speedMult)) ? Math.max(0, Number(sbb.speedMult) - 1) : 0
  );

  const hasShip = moduleCount > 0
    || explicitFire > 0 || explicitShield > 0 || explicitReactor > 0 || explicitHull > 0
    || !!(ship.launched || ship.assembled || ship.online || st.isOperational);
  if (!hasShip) return empty;

  const fireBonus = clamp(Math.max(cannonCount * 0.14 + crewCount * 0.03, explicitFire), 0, 1.50);
  const lanceBonus = clamp(Math.max(cannonCount * 0.16 + reactorCount * 0.08, explicitFire), 0, 1.60);
  const shieldBonus = clamp(Math.max(shieldGenCount * 0.14 + hullCount * 0.02, explicitShield), 0, 1.50);
  const shieldRegenBonus = clamp(Math.max(shieldGenCount * 0.12 + reactorCount * 0.06, explicitShield * 0.45), 0, 0.85);
  const hullBonus = clamp(Math.max(hullCount * 0.06 + bayCount * 0.03, explicitHull), 0, 1.20);
  const hullRegenRate = clamp(bayCount * 0.004, 0, 0.02);
  const reactorCdBonus = clamp(Math.max(reactorCount * 0.11 + crewCount * 0.02, explicitReactor), 0, 0.80);
  const speedBonus = clamp(Math.max(warpCount * 0.09, explicitSpeed), 0, 0.65);
  const dashCdMult = clamp(1 - warpCount * 0.07, 0.65, 1.0);
  const bonusFleet = clamp(Math.floor(bayCount * 1.5 + crewCount * 0.5), 0, 6);

  return {
    active: true,
    shipName: ship.name || '巡天仙舰',
    moduleCount,
    cannonCount,
    shieldGenCount,
    reactorCount,
    hullCount,
    warpCount,
    bayCount,
    crewCount,
    fireBonus,
    lanceBonus,
    shieldBonus,
    shieldRegenBonus,
    hullBonus,
    hullRegenRate,
    reactorCdBonus,
    speedBonus,
    dashCdMult,
    bonusFleet,
    fireMult: Number((1 + fireBonus).toFixed(3)),
    lanceMult: Number((1 + lanceBonus).toFixed(3)),
    shieldMult: Number((1 + shieldBonus).toFixed(3)),
    shieldRegenMult: Number((1 + shieldRegenBonus).toFixed(3)),
    hullMult: Number((1 + hullBonus).toFixed(3)),
    reactorCdSpeed: Number((1 + reactorCdBonus).toFixed(3)),
    speedMult: Number((1 + speedBonus).toFixed(3)),
  };
}

// ============================================================================
//  常量与星域主题配色（太阳系 / 银河 / 星海 / 多元宇宙）
// ============================================================================
const ARENA_W = 3400;
const ARENA_H = 2200;
const TWO_PI = Math.PI * 2;

const SCALE_THEMES = [
  // 0: scale 2 恒星系（碧金日冕星云 + 巨型土星光环气态行星）
  {
    id: 'solar',
    badge: '恒星系轨道决战',
    bgTop: '#030814',
    bgBot: '#071826',
    nebulaA: [20, 184, 166],   // 沧澜碧青
    nebulaB: [245, 158, 11],   // 熔金日冕
    nebulaC: [56, 189, 248],   // 天青星尘
    riftColor: '#fde047',
    riftEdge: '#2dd4bf',
    bossTitle: '轨道戴森泰坦母舰',
    bossPrimary: '#334155',
    bossTrim: '#f59e0b',
    bossCore: '#fb7185',
    bossGlow: '#f97316',
    enemyAccent: '#fb923c',
    shieldCol: '#38bdf8',
    megabody: 'ringed_giant',
  },
  // 1: scale 3 银河星系（紫蓝旋臂星云 + 吞星吸积黑洞）
  {
    id: 'galaxy',
    badge: '银河旋臂星海会战',
    bgTop: '#050416',
    bgBot: '#110a2b',
    nebulaA: [99, 102, 241],   // 靛蓝旋臂
    nebulaB: [168, 85, 247],   // 紫微星尘
    nebulaC: [45, 212, 191],   // 灵脉青辉
    riftColor: '#c084fc',
    riftEdge: '#38bdf8',
    bossTitle: '星河天穹无畏泰坦',
    bossPrimary: '#1e1b4b',
    bossTrim: '#a855f7',
    bossCore: '#f43f5e',
    bossGlow: '#c084fc',
    enemyAccent: '#e879f9',
    shieldCol: '#818cf8',
    megabody: 'black_hole',
  },
  // 2: scale 4 诸天星海（湛蓝鎏金星渊 + 双奇点戴森残环）
  {
    id: 'starsea',
    badge: '诸天星海远征决战',
    bgTop: '#030718',
    bgBot: '#140826',
    nebulaA: [14, 165, 233],   // 苍穹星海
    nebulaB: [236, 72, 153],   // 绯紫星瀑
    nebulaC: [250, 204, 21],   // 鸿蒙金辉
    riftColor: '#f472b6',
    riftEdge: '#fde047',
    bossTitle: '诸天虚空星渊巨兽',
    bossPrimary: '#1e293b',
    bossTrim: '#ec4899',
    bossCore: '#fde047',
    bossGlow: '#f43f5e',
    enemyAccent: '#fb7185',
    shieldCol: '#38f9d7',
    megabody: 'dyson_singularity',
  },
  // 3: scale 5+ 宇宙 / 无尽多元（绯金裂隙 + 多元奇点神瞳）
  {
    id: 'multiverse',
    badge: '无尽多元维界终战',
    bgTop: '#090212',
    bgBot: '#1e0619',
    nebulaA: [225, 29, 72],    // 寂灭绯红
    nebulaB: [245, 158, 11],   // 创世鎏金
    nebulaC: [139, 92, 246],   // 鸿蒙紫电
    riftColor: '#fde047',
    riftEdge: '#f43f5e',
    bossTitle: '多元终焉维界主宰',
    bossPrimary: '#260a1e',
    bossTrim: '#fde047',
    bossCore: '#f43f5e',
    bossGlow: '#fbbf24',
    enemyAccent: '#f43f5e',
    shieldCol: '#f472b6',
    megabody: 'multiverse_eye',
  },
];

function getThemeForScale(scaleIndex) {
  const s = Math.max(2, Math.floor(Number(scaleIndex) || 2));
  if (s === 2) return { idx: 0, ...SCALE_THEMES[0] };
  if (s === 3) return { idx: 1, ...SCALE_THEMES[1] };
  if (s === 4) return { idx: 2, ...SCALE_THEMES[2] };
  return { idx: 3, ...SCALE_THEMES[3] };
}

// 数学工具
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function normAngle(a) {
  return Number.isFinite(a) ? Math.atan2(Math.sin(a), Math.cos(a)) : 0;
}
function lerpAngle(a, b, t) {
  const safeA = Number.isFinite(a) ? normAngle(a) : 0;
  const safeB = Number.isFinite(b) ? normAngle(b) : safeA;
  return normAngle(safeA + normAngle(safeB - safeA) * clamp(t, 0, 1));
}
function distSq(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }
function seededRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 点到线段距离（用于激光主炮与死光射线精准命中检测）
function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return distSq(px, py, x1, y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return distSq(px, py, cx, cy);
}

// ============================================================================
//  程序化高清像素战舰 & 泰坦 & 星云离屏精灵缓存（零外部图片依赖）
// ============================================================================
const SPRITE_CACHE = {
  ready: false,
  flagship: null,
  interceptor: null,
  frigate: null,
  cruiser: null,
  qilin_wing: null,
  celestial_sword: null,
  spire_destroyed: null,
  law_crystal: null,
  ember_cottage: null,
  enemies: {},     // keyed by themeIdx
  bosses: {},      // keyed by themeIdx
  spires: {},      // keyed by themeIdx
  nebulas: {},     // keyed by themeIdx
  megabodies: {},  // keyed by themeIdx
};

function makeOffscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function px(ctx, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// 对称像素块（垂直中心线 cy 对称，快速刻画高精度星舰船体）
function symPx(ctx, cy, x, dy, w, h, col) {
  ctx.fillStyle = col;
  const rx = Math.round(x);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillRect(rx, Math.round(cy - dy - rh), rw, rh);
  ctx.fillRect(rx, Math.round(cy + dy), rw, rh);
}

// 1) 玩家旗舰：「太初仙舟战列旗舰」 (52×38, 舰首朝右 +X)
function buildFlagshipSprite() {
  const W = 52, H = 38, cy = 19;
  const { c, ctx } = makeOffscreen(W, H);

  // 外翼飞檐仙舟羽翼（玄黑基底 + 鎏金镶边 + 碧玉流光）
  symPx(ctx, cy, 8, 9, 20, 7, '#0f172a');
  symPx(ctx, cy, 10, 10, 17, 5, '#1e293b');
  symPx(ctx, cy, 12, 11, 14, 3, '#0e7490');
  symPx(ctx, cy, 6, 14, 15, 3, '#b45309');
  symPx(ctx, cy, 8, 15, 16, 2, '#facc15');
  symPx(ctx, cy, 18, 13, 14, 2, '#fde047');
  // 羽翼末梢飞檐翘角
  symPx(ctx, cy, 4, 15, 5, 2, '#fef08a');
  symPx(ctx, cy, 24, 12, 10, 3, '#334155');
  symPx(ctx, cy, 28, 11, 8, 2, '#38f9d7');

  // 侧舷双磁轨炮舱
  symPx(ctx, cy, 22, 7, 17, 4, '#1e293b');
  symPx(ctx, cy, 24, 8, 15, 2, '#64748b');
  symPx(ctx, cy, 35, 8, 8, 2, '#22d3ee');
  symPx(ctx, cy, 41, 8, 4, 2, '#ecfeff');

  // 船尾双灵能引擎舱
  symPx(ctx, cy, 3, 4, 9, 5, '#1e293b');
  symPx(ctx, cy, 2, 5, 3, 3, '#38f9d7');
  symPx(ctx, cy, 1, 5, 2, 3, '#ecfeff');
  symPx(ctx, cy, 5, 5, 6, 3, '#334155');
  symPx(ctx, cy, 6, 6, 4, 1, '#facc15');

  // 中央仙舟战列主舰体（瓷白玉甲 + 玄金龙骨）
  px(ctx, 7, cy - 8, 30, 16, '#0f172a');
  px(ctx, 9, cy - 7, 28, 14, '#1e293b');
  px(ctx, 11, cy - 6, 26, 12, '#cbd5e1');
  px(ctx, 13, cy - 5, 24, 10, '#f1f5f9');
  px(ctx, 16, cy - 4, 20, 8, '#ecfeff');

  // 船体鎏金纹饰与朱砂仙舟脊线
  symPx(ctx, cy, 12, 5, 22, 1, '#eab308');
  px(ctx, 10, cy - 2, 8, 4, '#991b1b');
  px(ctx, 11, cy - 1, 6, 2, '#f43f5e');

  // 双龙首飞檐舰首（环抱太初主炮聚能膛）
  symPx(ctx, cy, 34, 3, 13, 4, '#0f172a');
  symPx(ctx, cy, 35, 3, 12, 3, '#e2e8f0');
  symPx(ctx, cy, 37, 4, 11, 2, '#facc15');
  symPx(ctx, cy, 45, 3, 6, 2, '#fef08a');
  symPx(ctx, cy, 49, 2, 3, 2, '#ffffff');
  // 主炮聚能膛口
  px(ctx, 35, cy - 3, 10, 6, '#083344');
  px(ctx, 36, cy - 2, 9, 4, '#06b6d4');
  px(ctx, 38, cy - 1, 8, 2, '#a5f3fc');
  px(ctx, 43, cy - 1, 4, 2, '#ffffff');

  // 中央八卦太极聚灵核心炉
  px(ctx, 19, cy - 4, 10, 8, '#0f172a');
  px(ctx, 20, cy - 3, 8, 6, '#b45309');
  px(ctx, 21, cy - 2, 6, 4, '#fde047');
  px(ctx, 22, cy - 2, 4, 4, '#06b6d4');
  px(ctx, 23, cy - 1, 2, 2, '#ffffff');
  // 舰桥琉璃窗
  px(ctx, 30, cy - 3, 4, 6, '#0e7490');
  px(ctx, 31, cy - 2, 3, 4, '#38f9d7');
  px(ctx, 32, cy - 1, 2, 2, '#ecfeff');

  return c;
}

// 2) 友军截击机：「青冥御剑截击机」 (18×16)
function buildInterceptorSprite() {
  const { c, ctx } = makeOffscreen(18, 16);
  const cy = 8;
  // 飞剑流线羽翼
  symPx(ctx, cy, 3, 2, 7, 4, '#0f172a');
  symPx(ctx, cy, 4, 2, 5, 3, '#0e7490');
  symPx(ctx, cy, 3, 5, 5, 2, '#eab308');
  symPx(ctx, cy, 5, 4, 4, 1, '#38f9d7');
  // 剑刃主机身
  px(ctx, 2, cy - 2, 13, 4, '#0f172a');
  px(ctx, 4, cy - 1, 12, 2, '#e2e8f0');
  px(ctx, 12, cy - 1, 5, 2, '#67e8f9');
  px(ctx, 15, cy - 1, 3, 2, '#ffffff');
  // 驾驶舱灵光与尾焰口
  px(ctx, 7, cy - 1, 3, 2, '#38f9d7');
  px(ctx, 1, cy - 1, 2, 2, '#22d3ee');
  return c;
}

// 3) 友军驱逐舰：「天工灵能驱逐舰」 (26×22)
function buildFrigateSprite() {
  const { c, ctx } = makeOffscreen(26, 22);
  const cy = 11;
  // 双体战舰副翼与磁轨双炮管
  symPx(ctx, cy, 4, 4, 16, 5, '#0f172a');
  symPx(ctx, cy, 5, 5, 13, 3, '#334155');
  symPx(ctx, cy, 7, 6, 10, 2, '#d97706');
  symPx(ctx, cy, 17, 5, 7, 2, '#22d3ee');
  symPx(ctx, cy, 22, 5, 3, 2, '#ecfeff');
  // 中央天工青铜主舱
  px(ctx, 4, cy - 4, 16, 8, '#1e293b');
  px(ctx, 6, cy - 3, 13, 6, '#94a3b8');
  px(ctx, 8, cy - 2, 10, 4, '#e2e8f0');
  px(ctx, 12, cy - 2, 4, 4, '#06b6d4');
  px(ctx, 13, cy - 1, 2, 2, '#ffffff');
  // 舰首撞角与推进口
  px(ctx, 18, cy - 2, 5, 4, '#facc15');
  px(ctx, 21, cy - 1, 3, 2, '#fef08a');
  symPx(ctx, cy, 2, 2, 3, 2, '#38f9d7');
  return c;
}

// 4) 友军战列舰：「玄武无畏战列舰」 (34×26)
function buildCruiserSprite() {
  const { c, ctx } = makeOffscreen(34, 26);
  const cy = 13;
  // 玄武厚重龟甲舷侧
  symPx(ctx, cy, 5, 6, 20, 6, '#0f172a');
  symPx(ctx, cy, 6, 7, 18, 4, '#155e75');
  symPx(ctx, cy, 8, 8, 14, 2, '#eab308');
  // 琥珀鱼雷发射井
  symPx(ctx, cy, 13, 7, 4, 2, '#f59e0b');
  symPx(ctx, cy, 19, 7, 4, 2, '#fde047');
  // 主舰体装甲甲板
  px(ctx, 4, cy - 6, 25, 12, '#0f172a');
  px(ctx, 6, cy - 5, 22, 10, '#334155');
  px(ctx, 8, cy - 4, 19, 8, '#64748b');
  px(ctx, 10, cy - 3, 15, 6, '#cbd5e1');
  // 鎏金破阵舰首
  px(ctx, 25, cy - 4, 6, 8, '#b45309');
  px(ctx, 27, cy - 3, 5, 6, '#facc15');
  px(ctx, 30, cy - 2, 4, 4, '#fef08a');
  // 中央灵能核心与三联喷口
  px(ctx, 14, cy - 2, 6, 4, '#0891b2');
  px(ctx, 15, cy - 1, 4, 2, '#38f9d7');
  px(ctx, 2, cy - 4, 3, 2, '#38f9d7');
  px(ctx, 2, cy - 1, 3, 2, '#facc15');
  px(ctx, 2, cy + 2, 3, 2, '#38f9d7');
  return c;
}

// 5) 友军灵兽星际僚机：「金甲机甲麒麟僚机」 (24×20)
function buildQilinWingSprite() {
  const { c, ctx } = makeOffscreen(24, 20);
  const cy = 10;
  // 展开的金焰机甲双翼
  symPx(ctx, cy, 4, 3, 12, 6, '#78350f');
  symPx(ctx, cy, 5, 4, 11, 4, '#f59e0b');
  symPx(ctx, cy, 7, 5, 9, 2, '#fde047');
  symPx(ctx, cy, 3, 7, 6, 2, '#fef08a');
  // 金甲麒麟机身与碧玉龙角
  px(ctx, 5, cy - 3, 14, 6, '#92400e');
  px(ctx, 7, cy - 2, 12, 4, '#fbbf24');
  px(ctx, 16, cy - 2, 6, 4, '#fef08a');
  px(ctx, 20, cy - 1, 3, 2, '#ffffff');
  // 碧玉核心与双瞳
  px(ctx, 11, cy - 2, 4, 4, '#0d9488');
  px(ctx, 12, cy - 1, 2, 2, '#5eead4');
  symPx(ctx, cy, 17, 1, 2, 1, '#38f9d7');
  // 尾焰鬃毛
  px(ctx, 1, cy - 2, 4, 4, '#f97316');
  px(ctx, 2, cy - 1, 3, 2, '#fde047');
  return c;
}

// 6) 「降维剑域」36柄巨型星辰飞剑精灵 (36×12)
function buildCelestialSwordSprite() {
  const { c, ctx } = makeOffscreen(36, 12);
  const cy = 6;
  // 剑格护手（紫金）
  px(ctx, 6, cy - 5, 3, 10, '#a855f7');
  px(ctx, 7, cy - 4, 2, 8, '#fde047');
  // 剑柄与剑穗灵珠
  px(ctx, 1, cy - 1, 6, 2, '#f59e0b');
  px(ctx, 0, cy - 2, 2, 4, '#38f9d7');
  // 璀璨巨剑剑身
  px(ctx, 9, cy - 3, 20, 6, '#7c3aed');
  px(ctx, 10, cy - 2, 21, 4, '#38bdf8');
  px(ctx, 11, cy - 1, 23, 2, '#ecfeff');
  px(ctx, 31, cy - 1, 5, 2, '#ffffff');
  return c;
}

// 7) 敌方星舰三舰种（按星域主题动态配色）
function buildEnemySpritesForTheme(theme) {
  const accent = theme.enemyAccent;
  const trim = theme.bossTrim;
  const core = theme.bossCore;

  // 敌方截击机：虚空噬星蜂舰 (18×16)
  const f = makeOffscreen(18, 16);
  {
    const cy = 8;
    symPx(ctxOf(f), cy, 6, 3, 10, 4, '#09090b');
    symPx(ctxOf(f), cy, 8, 4, 9, 2, '#3f1d38');
    symPx(ctxOf(f), cy, 11, 5, 7, 2, accent);
    px(ctxOf(f), 3, cy - 3, 10, 6, '#18181b');
    px(ctxOf(f), 5, cy - 2, 8, 4, '#4c1d95');
    px(ctxOf(f), 8, cy - 1, 4, 2, core);
    px(ctxOf(f), 11, cy - 1, 3, 2, '#ffffff');
    px(ctxOf(f), 1, cy - 1, 3, 2, accent);
  }

  // 敌方导弹护卫舰：熵寂毁灭护卫舰 (24×20)
  const v = makeOffscreen(24, 20);
  {
    const cy = 10;
    symPx(ctxOf(v), cy, 5, 4, 14, 5, '#09090b');
    symPx(ctxOf(v), cy, 7, 5, 12, 3, '#27272a');
    symPx(ctxOf(v), cy, 12, 6, 8, 2, trim);
    symPx(ctxOf(v), cy, 16, 4, 6, 2, core);
    px(ctxOf(v), 3, cy - 4, 17, 8, '#18181b');
    px(ctxOf(v), 6, cy - 3, 14, 6, '#3f3f46');
    px(ctxOf(v), 12, cy - 2, 8, 4, accent);
    px(ctxOf(v), 18, cy - 1, 5, 2, '#fecdd3');
    px(ctxOf(v), 1, cy - 2, 3, 4, core);
  }

  // 敌方重型巡洋舰：暗物质重炮巡洋舰 (30×24)
  const cr = makeOffscreen(30, 24);
  {
    const cy = 12;
    symPx(ctxOf(cr), cy, 4, 5, 20, 6, '#09090b');
    symPx(ctxOf(cr), cy, 6, 6, 17, 4, '#1f2937');
    symPx(ctxOf(cr), cy, 9, 7, 13, 2, trim);
    symPx(ctxOf(cr), cy, 18, 5, 9, 2, accent);
    px(ctxOf(cr), 3, cy - 6, 23, 12, '#111827');
    px(ctxOf(cr), 5, cy - 5, 20, 10, '#374151');
    px(ctxOf(cr), 8, cy - 3, 16, 6, '#1e1b4b');
    px(ctxOf(cr), 12, cy - 2, 8, 4, core);
    px(ctxOf(cr), 14, cy - 1, 4, 2, '#ffffff');
    px(ctxOf(cr), 24, cy - 3, 5, 6, accent);
    px(ctxOf(cr), 27, cy - 1, 3, 2, '#ffffff');
    symPx(ctxOf(cr), cy, 1, 2, 3, 3, core);
  }

  return { fighter: f.c, corvette: v.c, cruiser: cr.c };
}

function ctxOf(pair) { return pair.ctx; }

// 8) Boss 可破坏轨道炮塔 (22×22) 与 焦黑残骸
function buildBossSpireSprite(theme) {
  const { c, ctx } = makeOffscreen(22, 22);
  const cx = 11, cy = 11;
  // 八角炮塔基座
  px(ctx, 3, 3, 16, 16, '#09090b');
  px(ctx, 4, 4, 14, 14, '#1e293b');
  px(ctx, 5, 5, 12, 12, '#334155');
  px(ctx, 6, 6, 10, 10, theme.bossTrim);
  px(ctx, 7, 7, 8, 8, '#0f172a');
  // 炮管（朝右 +X）
  px(ctx, 11, cy - 3, 10, 6, '#1e293b');
  px(ctx, 12, cy - 2, 9, 4, '#64748b');
  px(ctx, 15, cy - 1, 7, 2, theme.bossCore);
  px(ctx, 19, cy - 1, 3, 2, '#ffffff');
  // 中央充能核心
  px(ctx, cx - 2, cy - 2, 4, 4, theme.bossCore);
  px(ctx, cx - 1, cy - 1, 2, 2, '#ffffff');
  return c;
}

function buildDestroyedSpireSprite() {
  const { c, ctx } = makeOffscreen(22, 22);
  px(ctx, 4, 4, 14, 14, '#09090b');
  px(ctx, 5, 5, 12, 12, '#1c1917');
  px(ctx, 7, 7, 8, 8, '#0c0a09');
  px(ctx, 8, 9, 3, 2, '#dc2626');
  px(ctx, 11, 7, 2, 3, '#f97316');
  px(ctx, 9, 11, 4, 2, '#7f1d1d');
  return c;
}

// 8b) 终极试炼二阶·道法：逆转宇宙法则晶核 (28×28)
function buildLawCrystalSprite() {
  const { c, ctx } = makeOffscreen(28, 28);
  const cx = 14, cy = 14;
  for (let y = 0; y < 28; y++) {
    for (let x = 0; x < 28; x++) {
      const m = Math.abs(x - cx) + Math.abs(y - cy);
      if (m > 12) continue;
      let col = '#1e1b4b';
      if (m === 12) col = '#09090b';
      else if (m >= 10) col = '#fde047';
      else if (m >= 7) col = (x < cx) ? '#a855f7' : '#7c3aed';
      else if (m >= 4) col = (y < cy) ? '#e879f9' : '#38bdf8';
      else if (m >= 2) col = '#fef08a';
      else col = '#ffffff';
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  // 四角环绕符文星点
  px(ctx, 3, 3, 2, 2, '#fde047');
  px(ctx, 23, 3, 2, 2, '#fde047');
  px(ctx, 3, 23, 2, 2, '#38f9d7');
  px(ctx, 23, 23, 2, 2, '#38f9d7');
  return c;
}

// 8c) 终极试炼三阶·归宗：深空星幕中央「宗门残火与草庐」像素投影 (180×110)
function buildEmberCottageSprite() {
  const W = 180, H = 110;
  const { c, ctx } = makeOffscreen(W, H);
  // 浮空仙土残岛轮廓（微光暖金青玉线条）
  for (let y = 66; y < 98; y++) {
    const dy = y - 66;
    const halfW = Math.round(76 - dy * 1.9);
    if (halfW <= 4) break;
    const x0 = 90 - halfW;
    px(ctx, x0, y, halfW * 2, 1, dy < 4 ? '#115e59' : dy < 12 ? '#0f2942' : '#08172b');
    if (dy === 0 || dy === 1) px(ctx, x0 + 2, y, Math.max(2, halfW * 2 - 4), 1, '#2dd4bf');
  }

  // 左侧：最初的荒原草庐（茅草屋檐 + 木梁 + 温暖灯窗）
  // 茅草屋顶
  for (let r = 0; r < 18; r++) {
    const rw = 16 + r * 2.6;
    const rx = Math.round(58 - rw * 0.5);
    px(ctx, rx, 28 + r, Math.round(rw), 1, r % 3 === 0 ? '#fde047' : '#d97706');
  }
  px(ctx, 34, 45, 48, 2, '#fef08a');
  // 墙体与木柱
  px(ctx, 40, 47, 36, 20, '#78350f');
  px(ctx, 42, 47, 32, 19, '#b45309');
  px(ctx, 40, 47, 3, 20, '#451a03');
  px(ctx, 73, 47, 3, 20, '#451a03');
  // 温暖长明灯窗（暖金透光）
  px(ctx, 46, 51, 9, 9, '#fef08a');
  px(ctx, 47, 52, 7, 7, '#ffffff');
  px(ctx, 50, 51, 1, 9, '#78350f');
  px(ctx, 46, 55, 9, 1, '#78350f');
  // 木门与屋檐挂灯
  px(ctx, 60, 53, 8, 14, '#451a03');
  px(ctx, 61, 54, 6, 13, '#92400e');
  px(ctx, 76, 46, 3, 5, '#f43f5e');
  px(ctx, 77, 47, 1, 3, '#fef08a');

  // 中央：最初的宗门残火石圈篝火（炽暖橘金）
  px(ctx, 94, 63, 18, 5, '#475569');
  px(ctx, 96, 61, 14, 4, '#64748b');
  px(ctx, 98, 57, 10, 6, '#f97316');
  px(ctx, 100, 52, 6, 9, '#facc15');
  px(ctx, 101, 48, 4, 8, '#fef08a');
  px(ctx, 102, 53, 2, 4, '#ffffff');
  // 残火升腾火星
  px(ctx, 100, 42, 2, 2, '#fde047');
  px(ctx, 105, 38, 2, 2, '#fb923c');
  px(ctx, 102, 31, 1, 2, '#fef08a');

  // 右侧：当初在残火旁种下的那片金色灵稻田（6 株饱满金穗！）
  px(ctx, 118, 63, 34, 5, '#713f12');
  px(ctx, 119, 64, 32, 3, '#422006');
  for (let i = 0; i < 6; i++) {
    const gx = 121 + i * 5;
    px(ctx, gx, 54, 2, 10, '#22c55e');
    px(ctx, gx - 1, 51, 3, 4, '#facc15');
    px(ctx, gx, 50, 2, 2, '#fef08a');
  }
  return c;
}

// 8d) v2.8.1 归宗终战：全量扫描表世界定位宗门大殿锚心 + 地标优先 + 空间均匀采样，绘制高亮暖金「真实宗门剪影」像素投影！
function buildPlayerSectSilhouette(game) {
  const world = game?.worlds?.surface;
  if (!world) return null;

  const readTileAt = (tx, ty) => {
    if (typeof world.getTile === 'function') return world.getTile(tx, ty, false);
    if (world.chunks && typeof WorldMod.getTile === 'function') {
      return WorldMod.getTile(world, tx, ty, false);
    }
    if (world.chunks) {
      const cx = Math.floor(tx / 16), cy = Math.floor(ty / 16);
      const ch = world.chunks.get ? world.chunks.get(`${cx},${cy}`) : world.chunks[`${cx},${cy}`];
      if (!ch) return null;
      const lx = ((tx % 16) + 16) % 16;
      const ly = ((ty % 16) + 16) % 16;
      return ch.rows?.[ly]?.[lx] || ch.tiles?.[ly * 16 + lx] || null;
    }
    return world.tiles?.[ty]?.[tx] || null;
  };

  const isCompletedFriendlyBuilding = (b) => (
    !!b && !b.blueprint && !b.isBlueprint && !b.hostile && !(Number.isFinite(b.hp) && b.hp <= 0)
  );
  const getAnchorRank = (id) => (
    id === 'sect_palace' ? 4
      : id === 'wonder_taiji' ? 3
      : id === 'wonder_stargate' ? 2
      : id === 'campfire' ? 1
      : 0
  );
  const uniformSpatialSample = (arr, maxCount) => {
    if (arr.length <= maxCount) return arr;
    const sorted = [...arr].sort((a, b) => {
      const bandA = Math.floor(a.ty / 2);
      const bandB = Math.floor(b.ty / 2);
      if (bandA !== bandB) return bandA - bandB;
      return a.tx - b.tx;
    });
    const out = [];
    for (let i = 0; i < maxCount; i++) {
      out.push(sorted[Math.floor((i * sorted.length) / maxCount)]);
    }
    return out;
  };

  // 全量扫描真实已竣工友方建筑（绝不提前截断，确保大型宗门必定准确定位 sect_palace 锚心！）
  const rawBuildings = [];
  let anchorBld = null;
  let bestAnchorRank = 0;

  if (world._buildingCoords instanceof Set && world._buildingCoords.size > 0) {
    for (const key of world._buildingCoords) {
      const parts = String(key).split(',');
      const tx = Number(parts[0]), ty = Number(parts[1]);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      const tile = readTileAt(tx, ty);
      const b = tile?.building;
      if (!isCompletedFriendlyBuilding(b)) continue;
      const id = b.id || b.type || 'wall';
      const rec = { tx, ty, id };
      rawBuildings.push(rec);
      const rank = getAnchorRank(id);
      if (rank > bestAnchorRank) {
        bestAnchorRank = rank;
        anchorBld = rec;
      }
    }
  } else if (Array.isArray(world.tiles)) {
    const sx = Math.round(world.spawnX || 44);
    const sy = Math.round(world.spawnY || 44);
    for (let ty = sy - 36; ty <= sy + 36; ty++) {
      for (let tx = sx - 36; tx <= sx + 36; tx++) {
        const b = readTileAt(tx, ty)?.building;
        if (!isCompletedFriendlyBuilding(b)) continue;
        const id = b.id || b.type || 'wall';
        const rec = { tx, ty, id };
        rawBuildings.push(rec);
        const rank = getAnchorRank(id);
        if (rank > bestAnchorRank) {
          bestAnchorRank = rank;
          anchorBld = rec;
        }
      }
    }
  }

  // 至少建有 2 座真实已竣工建筑才生成玩家专属宗门剪影，否则优雅回退经典草庐残火
  if (rawBuildings.length < 2) return null;

  const cxTile = anchorBld ? anchorBld.tx : Math.round(world.spawnX || 44);
  const cyTile = anchorBld ? anchorBld.ty : Math.round(world.spawnY || 44);

  let inWindow = rawBuildings.filter((b) => Math.abs(b.tx - cxTile) <= 28 && Math.abs(b.ty - cyTile) <= 24);
  if (inWindow.length < 2) {
    inWindow = rawBuildings.filter((b) => Math.abs(b.tx - cxTile) <= 48 && Math.abs(b.ty - cyTile) <= 40);
  }
  if (inWindow.length < 2) inWindow = rawBuildings;

  // P0-11: 先永久锁定 1 号席给宗门主殿 sect_palace，再锁唯一奇观（太极塔/星门/初始篝火）与最多 8 根方位均匀的代表灵柱，
  // 仅对剩余预算（至 180）按三层做空间均匀采样，确保 500 建筑含 183+ 高优地标时仍 100% 绘出主殿与完整八卦灵柱！
  const MAX_BUILDINGS = 180;
  const locked = [];
  const lockedKeys = new Set();
  const lockBuilding = (b) => {
    if (!b || locked.length >= MAX_BUILDINGS) return false;
    const k = `${b.tx},${b.ty}`;
    if (lockedKeys.has(k)) return false;
    lockedKeys.add(k);
    locked.push(b);
    return true;
  };

  // 1) 永久锁定 1 号席给 sect_palace 主殿（优先锚心主殿）
  const palaceAnchor = (anchorBld && anchorBld.id === 'sect_palace')
    ? anchorBld
    : inWindow.find((b) => b.id === 'sect_palace');
  if (palaceAnchor) lockBuilding(palaceAnchor);

  // 2) 锁定唯一奇观（太极聚灵塔 / 飞升星门）与初始残火篝火/锚心
  const firstTaiji = inWindow.find((b) => b.id === 'wonder_taiji');
  const firstStargate = inWindow.find((b) => b.id === 'wonder_stargate');
  const firstCampfire = inWindow.find((b) => b.id === 'campfire');
  if (firstTaiji) lockBuilding(firstTaiji);
  if (firstStargate) lockBuilding(firstStargate);
  if (firstCampfire) lockBuilding(firstCampfire);
  if (anchorBld) lockBuilding(anchorBld);

  // 3) 按方位角均匀锁定最多 8 根代表护山阵基灵柱（保证完整八卦连阵必绘）
  const allPillars = inWindow.filter((b) => b.id === 'spirit_pillar');
  if (allPillars.length > 0) {
    const byAngle = allPillars
      .map((p) => ({ b: p, ang: Math.atan2(p.ty - cyTile, p.tx - cxTile) }))
      .sort((a, b) => a.ang - b.ang);
    const keepPillars = Math.min(8, byAngle.length);
    for (let i = 0; i < keepPillars; i++) {
      lockBuilding(byAngle[Math.floor((i * byAngle.length) / keepPillars)].b);
    }
  }

  // 4) 剩余预算按「其余地标 > 殿宇工业炮台 > 传送带城墙」三层空间均匀采样
  const LANDMARK_IDS = new Set(['sect_palace', 'wonder_taiji', 'wonder_stargate', 'spirit_pillar', 'campfire']);
  const KEY_BLD_RE = /^(bed_house|barracks|academy|med_bed|spirit_lamp)$|furnace|smelter|assembler|spirit_reactor|alchemy_stove|alchemy_furnace|drone_hub|collector|storage_hub|drill|wind_gen|solar_bagua|sprinkler|mine_shaft|turret|gate|auto_door/;
  const tier1Rest = [];
  const tier2 = [];
  const tier3 = [];
  for (const b of inWindow) {
    if (lockedKeys.has(`${b.tx},${b.ty}`)) continue;
    if (LANDMARK_IDS.has(b.id)) tier1Rest.push(b);
    else if (KEY_BLD_RE.test(b.id)) tier2.push(b);
    else tier3.push(b);
  }

  let buildings = [...locked];
  if (buildings.length < MAX_BUILDINGS && tier1Rest.length > 0) {
    buildings = buildings.concat(uniformSpatialSample(tier1Rest, MAX_BUILDINGS - buildings.length));
  }
  if (buildings.length < MAX_BUILDINGS && tier2.length > 0) {
    buildings = buildings.concat(uniformSpatialSample(tier2, MAX_BUILDINGS - buildings.length));
  }
  if (buildings.length < MAX_BUILDINGS && tier3.length > 0) {
    buildings = buildings.concat(uniformSpatialSample(tier3, MAX_BUILDINGS - buildings.length));
  }
  if (buildings.length < 2) return null;

  // 全量收集视窗内真实灵田 _cropCoords 并空间均匀采样（上限 120 畦）
  const rawCrops = [];
  if (world._cropCoords instanceof Set && world._cropCoords.size > 0) {
    for (const key of world._cropCoords) {
      const parts = String(key).split(',');
      const tx = Number(parts[0]), ty = Number(parts[1]);
      if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
      if (Math.abs(tx - cxTile) <= 28 && Math.abs(ty - cyTile) <= 24) {
        const tile = readTileAt(tx, ty);
        if (tile?.crop) rawCrops.push({ tx, ty });
      }
    }
  }
  const crops = uniformSpatialSample(rawCrops, 120);

  // 计算紧凑包围盒并映射至 280×156 暖金像素星穹画幅
  let minX = cxTile, maxX = cxTile, minY = cyTile, maxY = cyTile;
  for (const b of buildings) {
    if (b.tx < minX) minX = b.tx;
    if (b.tx > maxX) maxX = b.tx;
    if (b.ty < minY) minY = b.ty;
    if (b.ty > maxY) maxY = b.ty;
  }
  for (const cr of crops) {
    if (cr.tx < minX) minX = cr.tx;
    if (cr.tx > maxX) maxX = cr.tx;
    if (cr.ty < minY) minY = cr.ty;
    if (cr.ty > maxY) maxY = cr.ty;
  }

  const W = 280, H = 156;
  const { c, ctx } = makeOffscreen(W, H);

  // 浮空仙宗灵脉基座轮廓（高亮碧金光沿，深空星云下清晰耀眼）
  for (let y = 112; y < 146; y++) {
    const dy = y - 112;
    const hw = Math.round(120 - dy * 2.8);
    if (hw <= 6) break;
    px(ctx, 140 - hw, y, hw * 2, 1, dy < 4 ? '#14b8a6' : dy < 13 ? '#1e3a5f' : '#0f172a');
    if (dy === 0) px(ctx, 140 - hw + 2, y, Math.max(4, hw * 2 - 4), 1, '#fef08a');
    else if (dy <= 2) px(ctx, 140 - hw + 3, y, Math.max(4, hw * 2 - 6), 1, '#5eead4');
  }

  const spanX = Math.max(10, maxX - minX + 2);
  const spanY = Math.max(8, maxY - minY + 2);
  const scaleX = Math.min(8.5, 212 / spanX);
  const scaleY = Math.min(4.2, 62 / spanY);
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;
  const toScreen = (tx, ty) => ({
    sx: Math.round(140 + (tx - midX) * scaleX),
    sy: Math.round(86 + (ty - midY) * scaleY),
  });

  // 1) 若玩家筑有 >=4 根护山阵基灵柱，绘制双层亮金八卦连阵光链！
  const pillars = buildings.filter((b) => b.id === 'spirit_pillar');
  if (pillars.length >= 4) {
    const sortedP = pillars
      .map((p) => ({ ...p, ...toScreen(p.tx, p.ty), ang: Math.atan2(p.ty - cyTile, p.tx - cxTile) }))
      .sort((a, b) => a.ang - b.ang);
    ctx.save();
    ctx.beginPath();
    sortedP.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.sx, p.sy - 6);
      else ctx.lineTo(p.sx, p.sy - 6);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.50)';
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // 2) 绘制玩家真实灵田金色稻穗（增亮穗尖金辉）
  for (const cr of crops) {
    const { sx, sy } = toScreen(cr.tx, cr.ty);
    px(ctx, sx - 2, sy, 4, 2, '#92400e');
    px(ctx, sx - 1, sy - 3, 2, 3, '#4ade80');
    px(ctx, sx - 1, sy - 5, 2, 2, '#fde047');
    px(ctx, sx, sy - 6, 1, 1, '#fef9c3');
  }

  // 3) 按纵深排序逐一绘制玩家真实宗门建筑高亮暖金像素剪影！
  const sortedBlds = [...buildings].sort((a, b) => a.ty - b.ty);
  for (const b of sortedBlds) {
    const { sx, sy } = toScreen(b.tx, b.ty);
    const id = b.id;
    if (id === 'sect_palace') {
      // 宏伟重檐飞角【太初宗门大殿】璀璨金色圣影
      px(ctx, sx - 15, sy - 10, 30, 12, '#b45309');
      px(ctx, sx - 13, sy - 9, 26, 10, '#f59e0b');
      px(ctx, sx - 18, sy - 13, 36, 4, '#fde047');
      px(ctx, sx - 18, sy - 14, 36, 1, '#fef9c3');
      px(ctx, sx - 12, sy - 19, 24, 6, '#fbbf24');
      px(ctx, sx - 15, sy - 20, 30, 3, '#fef08a');
      px(ctx, sx - 14, sy - 21, 28, 1, '#ffffff');
      px(ctx, sx - 4, sy - 24, 8, 4, '#fef08a');
      px(ctx, sx - 1, sy - 28, 2, 4, '#ffffff');
      px(ctx, sx - 4, sy - 6, 8, 7, '#fef08a');
      px(ctx, sx - 2, sy - 5, 4, 5, '#ffffff');
    } else if (id === 'wonder_taiji') {
      // 拔地而起【太极聚灵塔】
      px(ctx, sx - 7, sy - 6, 14, 8, '#0d9488');
      px(ctx, sx - 9, sy - 8, 18, 2, '#fde047');
      px(ctx, sx - 5, sy - 15, 10, 7, '#14b8a6');
      px(ctx, sx - 7, sy - 17, 14, 2, '#fef08a');
      px(ctx, sx - 3, sy - 23, 6, 6, '#5eead4');
      px(ctx, sx - 2, sy - 28, 4, 5, '#fef08a');
      px(ctx, sx - 1, sy - 31, 2, 3, '#ffffff');
    } else if (id === 'wonder_stargate') {
      // 飞升星门环形圣影
      ctx.save();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(sx, sy - 12, 10, 0, TWO_PI);
      ctx.stroke();
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sx, sy - 12, 6, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();
      px(ctx, sx - 8, sy - 2, 16, 4, '#94a3b8');
      px(ctx, sx - 7, sy - 3, 14, 1, '#fef08a');
    } else if (id === 'spirit_pillar') {
      // 护山阵基灵柱
      px(ctx, sx - 3, sy - 10, 6, 11, '#0891b2');
      px(ctx, sx - 2, sy - 13, 4, 4, '#5eead4');
      px(ctx, sx - 1, sy - 17, 2, 4, '#fef9c3');
    } else if (id === 'campfire') {
      // 最初的聚灵篝火残火
      px(ctx, sx - 4, sy - 1, 8, 3, '#94a3b8');
      px(ctx, sx - 3, sy - 5, 6, 5, '#fb923c');
      px(ctx, sx - 2, sy - 8, 4, 5, '#fde047');
      px(ctx, sx - 1, sy - 10, 2, 4, '#ffffff');
    } else if (id === 'spirit_lamp') {
      px(ctx, sx - 1, sy - 8, 2, 9, '#b45309');
      px(ctx, sx - 2, sy - 11, 4, 4, '#fef08a');
      px(ctx, sx - 1, sy - 10, 2, 2, '#ffffff');
    } else if (id === 'bed_house' || id === 'barracks' || id === 'academy' || id === 'med_bed') {
      px(ctx, sx - 6, sy - 7, 12, 8, '#d97706');
      px(ctx, sx - 8, sy - 10, 16, 3, '#fde047');
      px(ctx, sx - 7, sy - 11, 14, 1, '#fef9c3');
      px(ctx, sx - 2, sy - 5, 4, 4, '#fef08a');
    } else if (/furnace|smelter|assembler|spirit_reactor|alchemy_stove|alchemy_furnace|drone_hub|collector|storage_hub|drill|wind_gen|solar_bagua|sprinkler|mine_shaft/.test(id)) {
      // 天工工业产线塔楼与反应炉剪影
      px(ctx, sx - 4, sy - 9, 8, 10, '#475569');
      px(ctx, sx - 3, sy - 12, 6, 4, (id === 'spirit_reactor' || id === 'collector') ? '#5eead4' : '#fbbf24');
      px(ctx, sx - 1, sy - 15, 2, 3, '#fef9c3');
    } else if (/turret|gate|wall|auto_door/.test(id)) {
      px(ctx, sx - 3, sy - 6, 6, 7, '#94a3b8');
      if (/turret/.test(id)) px(ctx, sx - 1, sy - 10, 2, 4, '#7dd3fc');
      else px(ctx, sx - 3, sy - 7, 6, 1, '#fef08a');
    } else {
      // 传送带 / 青石路 / 电桩极简灵脉光点
      px(ctx, sx - 1, sy - 1, 3, 2, 'rgba(94, 234, 212, 0.85)');
    }
  }

  return {
    canvas: c,
    buildingCount: buildings.length,
    totalBuildingCount: inWindow.length,
    cropCount: crops.length,
    totalCropCount: rawCrops.length,
    pillarCount: pillars.length,
    anchorId: anchorBld ? anchorBld.id : 'spawn',
    hasSectPalace: buildings.some((b) => b.id === 'sect_palace'),
    sectName: game?.sectName || '太初天工宗',
  };
}

// 9) 巨型 140×140 轨道戴森泰坦 / 多元虚空星穹母舰主体（像素级精绘多层巨舰）
function buildBossHullSprite(theme) {
  const S = 140;
  const cx = 70, cy = 70;
  const { c, ctx } = makeOffscreen(S, S);

  // 按像素圆环绘制厚重八角戴森巨舰装甲
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 6/8 重对称星堡轮廓调制
      const oct = Math.cos(ang * 6) * 4.5 + Math.cos(ang * 12) * 1.8;
      const effR = r - oct;

      if (effR > 63) continue;

      // 镂空装甲通风槽（展现精密机械戴森结构）
      const spoke = Math.abs(Math.sin(ang * 3));
      const inGap = effR > 40 && effR < 49 && spoke > 0.24 && spoke < 0.78;
      if (inGap) {
        // 内部发光能量导轨网格
        if ((x + y) % 6 === 0 && effR > 43 && effR < 46) {
          ctx.fillStyle = theme.bossGlow;
          ctx.fillRect(x, y, 1, 1);
        }
        continue;
      }

      let col = theme.bossPrimary;

      // 最外层玄铁暗影护边
      if (effR > 59.5) {
        col = '#09090b';
      } else if (effR > 56.5) {
        // 鎏金/紫金重甲外圈
        col = ((Math.floor(ang * 12 / Math.PI) & 1) === 0) ? theme.bossTrim : '#475569';
      } else if (effR > 49) {
        // 外环装甲板（明暗像素斜角）
        const shade = (dx + dy) < 0 ? '#334155' : theme.bossPrimary;
        col = ((x % 8 === 0) || (y % 8 === 0)) ? '#0f172a' : shade;
        // 能量脉冲导轨
        if (Math.abs(effR - 53) < 1.1) col = theme.bossGlow;
      } else if (effR > 36) {
        // 支撑主辐射龙骨肋条
        col = spoke <= 0.24 ? '#475569' : '#1e293b';
        if (spoke < 0.08) col = theme.bossTrim;
      } else if (effR > 32) {
        // 中环星炉能量环
        col = '#09090b';
        if (effR > 33 && effR < 35) col = theme.bossTrim;
      } else if (effR > 21) {
        // 内层星穹核心护盾甲
        const radial = Math.abs(Math.sin(ang * 6));
        col = radial < 0.14 ? theme.bossTrim : ((dx - dy) < 0 ? '#334155' : '#1e1b4b');
        if (Math.abs(effR - 26) < 1.2 && radial > 0.2) col = theme.bossCore;
      } else if (effR > 16) {
        // 奇点核心围环
        col = '#09090b';
        if (effR > 17.5 && effR < 19.5) col = theme.bossGlow;
      } else if (effR > 9) {
        // 炽热奇点星核外层
        col = theme.bossCore;
      } else if (effR > 4.5) {
        col = '#fde047';
      } else {
        col = '#ffffff';
      }

      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // 6 个炮塔挂载堡垒加固圈（与 6 座可破坏轨道炮塔精确对齐 r = 54）
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const bx = Math.round(cx + Math.cos(a) * 54);
    const by = Math.round(cy + Math.sin(a) * 54);
    px(ctx, bx - 9, by - 9, 18, 18, '#09090b');
    px(ctx, bx - 7, by - 7, 14, 14, '#1e293b');
    px(ctx, bx - 5, by - 5, 10, 10, theme.bossTrim);
    px(ctx, bx - 3, by - 3, 6, 6, '#0f172a');
  }

  // 舰桥灯窗与符文亮点
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + Math.PI / 12;
    const lx = Math.round(cx + Math.cos(a) * 29);
    const ly = Math.round(cy + Math.sin(a) * 29);
    px(ctx, lx - 1, ly - 1, 3, 3, '#ecfeff');
  }

  return c;
}

// 10) 像素星云背景缓存（240×140 像素点阵抖动放大渲染，极高颜值且 0 帧率开销）
function buildNebulaBackdrop(theme) {
  const W = 240, H = 140;
  const { c, ctx } = makeOffscreen(W, H);
  const rand = seededRand(8801 + theme.idx * 733);

  // 生成 9 团星云云核
  const blobs = [];
  const cols = [theme.nebulaA, theme.nebulaB, theme.nebulaC];
  for (let i = 0; i < 10; i++) {
    blobs.push({
      x: (0.1 + rand() * 0.8) * W,
      y: (0.12 + rand() * 0.76) * H,
      rx: 28 + rand() * 52,
      ry: 16 + rand() * 34,
      col: cols[i % cols.length],
      str: 0.28 + rand() * 0.32,
      rot: (rand() - 0.5) * 1.4,
    });
  }

  // 4×4 Bayer 像素抖动矩阵，呈现出绝美的高级像素星云质感
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  const img = ctx.createImageData(W, H);
  const data = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const dx = x - b.x;
        const dy = y - b.y;
        const cs = Math.cos(b.rot), sn = Math.sin(b.rot);
        const lx = (dx * cs - dy * sn) / b.rx;
        const ly = (dx * sn + dy * cs) / b.ry;
        const d2 = lx * lx + ly * ly;
        if (d2 >= 1.5) continue;
        // 叠合波纹丝缕
        const wave = 0.75 + 0.25 * Math.sin(lx * 3.8 + ly * 2.6 + i);
        const fall = Math.max(0, 1 - d2 * 0.72);
        const w = fall * fall * b.str * wave;
        rSum += b.col[0] * w;
        gSum += b.col[1] * w;
        bSum += b.col[2] * w;
        aSum += w;
      }
      const dither = (bayer[y & 3][x & 3] / 16) * 0.08;
      const alpha = clamp((aSum - 0.06 + dither), 0, 0.72);
      const quant = Math.floor(alpha * 7) / 7;
      const idx = (y * W + x) * 4;
      if (quant > 0.04 && aSum > 0.01) {
        data[idx] = clamp(Math.round(rSum / aSum), 0, 255);
        data[idx + 1] = clamp(Math.round(gSum / aSum), 0, 255);
        data[idx + 2] = clamp(Math.round(bSum / aSum), 0, 255);
        data[idx + 3] = Math.round(quant * 155);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// 11) 宇宙奇观巨体像素图（巨型光环气态行星 / 吞星黑洞 / 双奇点戴森环 / 多元神瞳）
function buildMegabodySprite(theme) {
  const S = 220;
  const cx = 110, cy = 110;
  const { c, ctx } = makeOffscreen(S, S);

  if (theme.megabody === 'ringed_giant') {
    // 后半环（被行星遮挡的金色光环）
    drawPixelRing(ctx, cx, cy, 98, 28, -0.28, true, '#b45309', '#f59e0b', '#fef08a');
    // 巨型像素条纹气态行星球体
    const R = 52;
    for (let y = cy - R; y <= cy + R; y++) {
      for (let x = cx - R; x <= cx + R; x++) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        // 阴影新月光照（左上方恒星光照）
        const light = (-dx * 0.68 - dy * 0.45) / R;
        const band = Math.sin((dy + Math.sin(dx * 0.14) * 3) * 0.34);
        let col;
        if (light < -0.35) col = '#071524';
        else if (light < -0.05) col = band > 0 ? '#0f3649' : '#164e63';
        else if (light < 0.32) col = band > 0.2 ? '#0d9488' : band < -0.2 ? '#d97706' : '#0891b2';
        else col = band > 0.15 ? '#5eead4' : '#fde047';
        // 边缘大气辉光
        if (d > R - 2.4 && light > -0.1) col = '#67e8f9';
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // 前半环（凌越行星前方的璀璨光环）
    drawPixelRing(ctx, cx, cy, 98, 28, -0.28, false, '#d97706', '#facc15', '#fef9c3');
  } else if (theme.megabody === 'black_hole') {
    // 引力透镜外环与旋涡吸积盘（后半）
    drawPixelRing(ctx, cx, cy, 102, 32, -0.22, true, '#7c3aed', '#f97316', '#fde047');
    // 极轴相对论能量喷流
    px(ctx, cx - 3, 6, 6, 98, 'rgba(168,85,247,0.34)');
    px(ctx, cx - 1, 10, 2, 92, 'rgba(224,242,254,0.75)');
    px(ctx, cx - 3, 116, 6, 98, 'rgba(168,85,247,0.34)');
    px(ctx, cx - 1, 118, 2, 92, 'rgba(224,242,254,0.75)');
    // 引力透镜上下弯曲光子弧
    for (let y = cy - 48; y <= cy + 48; y++) {
      for (let x = cx - 48; x <= cx + 48; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 46) continue;
        if (d < 30) {
          ctx.fillStyle = '#020108';
          ctx.fillRect(x, y, 1, 1);
        } else if (d < 33.5) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(x, y, 1, 1);
        } else if (d < 38) {
          ctx.fillStyle = ((x + y) & 1) ? '#f97316' : '#c084fc';
          ctx.fillRect(x, y, 1, 1);
        } else if (((x ^ y) & 3) === 0) {
          ctx.fillStyle = '#6366f1';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // 前半炽热吸积盘
    drawPixelRing(ctx, cx, cy, 102, 32, -0.22, false, '#ea580c', '#fbbf24', '#ffffff');
  } else if (theme.megabody === 'dyson_singularity') {
    // 诸天星海：破碎戴森巨环环抱双星蓝金奇点
    drawPixelRing(ctx, cx, cy, 96, 36, 0.32, true, '#0369a1', '#38bdf8', '#fde047');
    drawPixelRing(ctx, cx, cy, 80, 74, -0.5, true, '#831843', '#ec4899', '#fbcfe8');
    for (let y = cy - 40; y <= cy + 40; y++) {
      for (let x = cx - 40; x <= cx + 40; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 38) continue;
        let col = '#020617';
        if (d < 16) col = '#ffffff';
        else if (d < 23) col = '#38f9d7';
        else if (d < 30) col = ((x + y) & 1) ? '#0ea5e9' : '#facc15';
        else if (((x + y) & 2) === 0) col = '#ec4899';
        else continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    drawPixelRing(ctx, cx, cy, 96, 36, 0.32, false, '#0284c7', '#38f9d7', '#fef08a');
  } else {
    // 多元宇宙：绯金多元奇点神瞳
    drawPixelRing(ctx, cx, cy, 102, 34, -0.24, true, '#9f1239', '#f43f5e', '#fde047');
    drawPixelRing(ctx, cx, cy, 92, 34, 0.45, true, '#581c87', '#a855f7', '#fef08a');
    for (let y = cy - 44; y <= cy + 44; y++) {
      for (let x = cx - 44; x <= cx + 44; x++) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > 42) continue;
        // 竖瞳奇点缝隙
        const slit = Math.abs(dx) * 2.4 + Math.abs(dy) * 0.45;
        let col;
        if (slit < 10 && d < 24) col = '#05010a';
        else if (d < 20) col = '#fef08a';
        else if (d < 29) col = ((x + y) & 1) ? '#f43f5e' : '#f59e0b';
        else if (d < 36) col = '#7c3aed';
        else if (((x ^ y) & 3) === 0) col = '#fb7185';
        else continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    drawPixelRing(ctx, cx, cy, 102, 34, -0.24, false, '#e11d48', '#fbbf24', '#ffffff');
  }
  return c;
}

function drawPixelRing(ctx, cx, cy, rx, ry, rot, backHalf, colOuter, colMid, colInner) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * TWO_PI;
    const isBack = Math.sin(a) < 0;
    if (isBack !== backHalf) continue;
    for (let layer = 0; layer < 14; layer++) {
      const f = 0.68 + layer * 0.025;
      if (layer === 5 || layer === 10) continue; // 卡西尼星环缝隙
      const lx = Math.cos(a) * rx * f;
      const ly = Math.sin(a) * ry * f;
      const pxX = Math.round(cx + lx * cs - ly * sn);
      const pxY = Math.round(cy + lx * sn + ly * cs);
      ctx.fillStyle = layer < 4 ? colInner : layer < 9 ? colMid : colOuter;
      ctx.fillRect(pxX, pxY, 1, 1);
    }
  }
}

function ensureSprites(theme) {
  if (!SPRITE_CACHE.ready) {
    SPRITE_CACHE.flagship = buildFlagshipSprite();
    SPRITE_CACHE.interceptor = buildInterceptorSprite();
    SPRITE_CACHE.frigate = buildFrigateSprite();
    SPRITE_CACHE.cruiser = buildCruiserSprite();
    SPRITE_CACHE.qilin_wing = buildQilinWingSprite();
    SPRITE_CACHE.celestial_sword = buildCelestialSwordSprite();
    SPRITE_CACHE.spire_destroyed = buildDestroyedSpireSprite();
    SPRITE_CACHE.law_crystal = buildLawCrystalSprite();
    SPRITE_CACHE.ember_cottage = buildEmberCottageSprite();
    SPRITE_CACHE.ready = true;
  }
  const k = theme.idx;
  if (!SPRITE_CACHE.enemies[k]) SPRITE_CACHE.enemies[k] = buildEnemySpritesForTheme(theme);
  if (!SPRITE_CACHE.bosses[k]) SPRITE_CACHE.bosses[k] = buildBossHullSprite(theme);
  if (!SPRITE_CACHE.spires[k]) SPRITE_CACHE.spires[k] = buildBossSpireSprite(theme);
  if (!SPRITE_CACHE.nebulas[k]) SPRITE_CACHE.nebulas[k] = buildNebulaBackdrop(theme);
  if (!SPRITE_CACHE.megabodies[k]) SPRITE_CACHE.megabodies[k] = buildMegabodySprite(theme);
}

// ============================================================================
//  独立轻量太空战 HUD 样式注入与 DOM 管理（退出时彻底销毁清理）
// ============================================================================
const HUD_STYLE_ID = 'spaceBattleStyle';
const HUD_DOM_ID = 'spaceBattleHud';

function injectHudStyles() {
  if (document.getElementById(HUD_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HUD_STYLE_ID;
  style.textContent = `
body.space-battle-active #topLeftHud,
body.space-battle-active #topRightHud,
body.space-battle-active #vitalBars,
body.space-battle-active #colonyHudRoot,
body.space-battle-active #chTacticalBar,
body.space-battle-active #chSiegeSummary,
body.space-battle-active #controlsLearnCard,
body.space-battle-active #siegeRibbon,
body.space-battle-active #cavernRibbon,
body.space-battle-active #festivalBanner,
body.space-battle-active #caravanBanner,
body.space-battle-active #fishingMiniWidget,
body.space-battle-active #contextHintBar,
body.space-battle-active #interactionPrompt,
body.space-battle-active #fishingWidget,
body.space-battle-active #radialWheelOverlay,
body.space-battle-active #downedBanner,
body.space-battle-active #riftVictoryBanner,
body.space-battle-active #riftBlessingOverlay {
  display: none !important;
}
html body.space-battle-active #bottomHud {
  display: flex !important;
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  pointer-events: none !important;
  z-index: 62 !important;
}
html body.space-battle-active #bottomHud > :not(#coopChatBar) {
  display: none !important;
}
html body.space-battle-active #coopChatBar {
  z-index: 65 !important;
  pointer-events: auto !important;
}
.sb-coop-role-btn {
  margin-top: 6px;
  width: 100%;
  cursor: pointer;
  font-family: inherit;
  font-size: 11px;
  font-weight: 700;
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid rgba(94, 234, 212, 0.72);
  background: linear-gradient(180deg, rgba(15, 118, 110, 0.90), rgba(17, 94, 89, 0.92));
  color: #ecfeff;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.sb-coop-role-btn.gunner {
  border-color: rgba(250, 204, 21, 0.8);
  background: linear-gradient(180deg, rgba(161, 98, 7, 0.92), rgba(113, 63, 18, 0.92));
  color: #fef9c3;
}
.sb-coop-role-btn:hover { filter: brightness(1.16); }
#spaceBattleHud {
  position: fixed;
  inset: 0;
  z-index: 48;
  pointer-events: none;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  color: #e2e8f0;
  user-select: none;
}
.sb-panel {
  pointer-events: auto;
  background: linear-gradient(160deg, rgba(6, 13, 28, 0.86), rgba(10, 20, 42, 0.78));
  border: 1px solid rgba(56, 249, 215, 0.34);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55), inset 0 0 12px rgba(56, 249, 215, 0.08);
  border-radius: 10px;
  backdrop-filter: blur(6px);
}
/* 顶部中央：泰坦母舰血盾巨条 */
.sb-operation {
  position:absolute; top:12px; left:288px; right:16px; margin:0 auto;
  width:min(485px, calc(100vw - 304px)); box-sizing:border-box;
  padding:7px 11px; display:flex; gap:10px; align-items:center; font-size:12px;
}
.sb-op-caption { flex:1; min-width:0; }
.sb-op-caption > div:first-child { display:flex; align-items:center; justify-content:space-between; gap:4px; }
.sb-op-caption span { font-size:11px; color:#afc3d7; }
.sb-op-caption small { display:block; font-size:11px; line-height:1.4; }
.sb-op-track { height:4px; margin:5px 0; background:#324555; overflow:hidden; }
.sb-op-track i { display:block; height:100%; transform-origin:left; }
.sb-operation button {
  padding:8px 10px; border:1px solid currentColor; background:#172a3a;
  font-family:inherit; font-size:12px; font-weight:700; border-radius:5px; cursor:pointer;
}
.sb-operation button:disabled { opacity:.58; }
.sb-operation button:is(:hover,:focus-visible) { background:#294253; }
.sb-field-orders {
  position:absolute; top:calc(100% + 4px); left:0; right:0; display:flex; flex-wrap:wrap;
  justify-content:center; align-items:center; gap:6px; padding:4px 9px; color:#f5dc90;
  border-color:#e9c98477; font-size:12px;
}
.sb-field-orders[hidden], .sb-field-orders button[hidden] { display:none; }
.sb-field-orders > span { flex:1; text-align:center; white-space:nowrap; }
.sb-field-orders button { padding:5px 9px; color:#fee4a1; white-space:nowrap; }
.sb-field-orders button canvas { width:28px; height:22px; margin:-3px 5px -3px 0; vertical-align:middle; image-rendering:pixelated; }
.sb-field-orders button:disabled { cursor:default; color:#c6d5e3; opacity:.75; }
@media (max-width:720px) {
  .sb-operation { left:282px; right:8px; width:auto; gap:5px; }
  .sb-operation canvas { display:none !important; }
  .sb-operation .sb-op-caption > div:first-child { display:block; }
  .sb-op-caption span { display:block; }
}
@media (max-width:525px) {
  .sb-operation { left:10px; top:184px; max-width:390px; }
}
.sb-boss-wrap {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  width: min(560px, 52vw);
  padding: 8px 14px 9px;
  border-color: rgba(244, 63, 94, 0.48);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.65), 0 0 18px rgba(244, 63, 94, 0.16);
}
.sb-boss-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
  font-size: 13px;
}
.sb-boss-name {
  font-weight: 800;
  color: #fef08a;
  letter-spacing: 0.6px;
  text-shadow: 0 0 10px rgba(250, 204, 21, 0.45);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sb-boss-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: #cbd5e1;
  flex-shrink: 0;
}
.sb-pill {
  padding: 1px 7px;
  border-radius: 99px;
  background: rgba(244, 63, 94, 0.22);
  border: 1px solid rgba(251, 113, 133, 0.42);
  color: #fecdd3;
  font-weight: 700;
}
.sb-bar-track {
  position: relative;
  height: 15px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 5px;
  overflow: hidden;
}
.sb-bar-track.sm { height: 13px; margin-top: 4px; }
.sb-bar-fill {
  height: 100%;
  transition: width 0.08s linear;
}
.sb-bar-boss-hp {
  background: linear-gradient(90deg, #991b1b, #ef4444 55%, #f59e0b);
  box-shadow: 0 0 10px rgba(239, 68, 68, 0.55);
}
.sb-bar-boss-sh {
  background: linear-gradient(90deg, #0284c7, #38bdf8 60%, #a5f3fc);
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.65);
}
.sb-bar-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  line-height: 1;
  font-weight: 700;
  color: #ffffff;
  text-shadow: 0 1px 2px #000, 0 0 4px rgba(0, 0, 0, 0.85);
}
.sb-boss-warn {
  margin-top: 4px;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  color: #fda4af;
  letter-spacing: 0.5px;
  min-height: 15px;
}
/* 左上角：旗舰血盾 + 舰队数 + 曲率撤离 */
.sb-fleet-wrap {
  position: absolute;
  top: 12px;
  left: 14px;
  width: 248px;
  padding: 9px 11px;
}
.sb-fleet-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.sb-flag-title {
  font-size: 12.5px;
  font-weight: 800;
  color: #38f9d7;
  text-shadow: 0 0 8px rgba(56, 249, 215, 0.4);
}
.sb-retreat-btn {
  pointer-events: auto;
  cursor: pointer;
  background: linear-gradient(135deg, rgba(190, 18, 60, 0.85), rgba(136, 19, 55, 0.92));
  color: #ffe4e6;
  border: 1px solid rgba(251, 113, 133, 0.65);
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 700;
  transition: transform 0.12s, filter 0.12s;
}
.sb-retreat-btn:hover { transform: scale(1.04); filter: brightness(1.18); }
.sb-bar-flag-hp {
  background: linear-gradient(90deg, #059669, #34d399 60%, #a7f3d0);
}
.sb-bar-flag-sh {
  background: linear-gradient(90deg, #0891b2, #22d3ee 60%, #cffafe);
}
.sb-fleet-counts {
  margin-top: 7px;
  padding-top: 6px;
  border-top: 1px solid rgba(148, 163, 184, 0.2);
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11.5px;
}
.sb-ally-cnt { color: #5eead4; font-weight: 700; }
.sb-enemy-cnt { color: #fda4af; font-weight: 700; }
.sb-order-tag {
  margin-top: 4px;
  font-size: 11px;
  color: #fde68a;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
}
.sb-supply-row {
  margin-top: 5px;
  padding-top: 5px;
  border-top: 1px dashed rgba(148, 163, 184, 0.22);
  font-size: 10.5px;
  color: #93c5fd;
  line-height: 1.35;
}
.sb-doctrine-mini {
  pointer-events: auto;
  cursor: pointer;
  margin-top: 5px;
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.84);
  border: 1px solid rgba(56, 249, 215, 0.42);
  color: #e2e8f0;
  font-size: 11px;
  font-weight: 700;
  transition: border-color 0.14s, filter 0.14s;
}
.sb-doctrine-mini:hover { border-color: #fde047; filter: brightness(1.14); }
/* 顶部中央：宇宙法则词条胶囊 */
.sb-laws-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 5px;
  margin-top: 5px;
}
.sb-law-chip {
  padding: 1px 7px;
  border-radius: 99px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(124, 58, 237, 0.26);
  border: 1px solid rgba(192, 132, 252, 0.55);
  color: #f3e8ff;
}
/* 出征舰队三大流派选择浮条（开战4.5秒展开，可随时按1/2/3或点击切换） */
.sb-doctrine-bar {
  position: absolute;
  bottom: 84px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 10px;
  border-color: rgba(250, 204, 21, 0.52);
  box-shadow: 0 6px 26px rgba(0, 0, 0, 0.65), 0 0 18px rgba(250, 204, 21, 0.16);
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.sb-doctrine-bar.collapsed {
  opacity: 0;
  pointer-events: none;
  transform: translateX(-50%) translateY(10px);
}
.sb-doc-label {
  font-size: 11px;
  font-weight: 800;
  color: #fde047;
  white-space: nowrap;
  padding-right: 4px;
}
.sb-doc-btn {
  pointer-events: auto;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 4px 9px;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.88);
  border: 1px solid rgba(148, 163, 184, 0.34);
  color: #e2e8f0;
  font-size: 11px;
  line-height: 1.25;
  transition: transform 0.1s, border-color 0.15s, box-shadow 0.15s;
}
.sb-doc-btn:hover { transform: translateY(-2px); border-color: #fde047; }
.sb-doc-btn.active {
  border-color: #38f9d7;
  background: linear-gradient(150deg, rgba(14, 116, 144, 0.42), rgba(15, 23, 42, 0.92));
  box-shadow: 0 0 12px rgba(56, 249, 215, 0.32);
}
.sb-doc-btn strong { color: #fef08a; font-size: 11.5px; }
.sb-doc-btn span { font-size: 9.5px; color: #cbd5e1; white-space: nowrap; }
.sb-doc-fold {
  pointer-events: auto;
  cursor: pointer;
  background: rgba(30, 41, 59, 0.8);
  border: 1px solid rgba(148, 163, 184, 0.3);
  border-radius: 6px;
  color: #94a3b8;
  padding: 4px 6px;
  font-size: 11px;
}
.sb-doc-fold:hover { color: #fff; border-color: #fde047; }
.sb-skill-cost {
  font-size: 9px;
  color: #7dd3fc;
  line-height: 1.1;
}
/* v2.7 终极试炼·三阶进度刻痕与战略装载限额浮条 + 誓约伙伴救场切入条 */
.sb-phase-tick {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 2px;
  background: rgba(254, 240, 138, 0.85);
  z-index: 2;
  pointer-events: none;
}
.sb-apex-phases {
  display: flex;
  justify-content: center;
  gap: 6px;
  margin-top: 5px;
}
.sb-apex-stage {
  padding: 1px 8px;
  border-radius: 99px;
  font-size: 10px;
  font-weight: 700;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(148, 163, 184, 0.3);
  color: #94a3b8;
}
.sb-apex-stage.active {
  background: rgba(250, 204, 21, 0.22);
  border-color: #fde047;
  color: #fef08a;
  box-shadow: 0 0 10px rgba(250, 204, 21, 0.32);
}
.sb-apex-stage.done {
  background: rgba(16, 185, 129, 0.22);
  border-color: #34d399;
  color: #a7f3d0;
}
.sb-loadout-bar {
  position: absolute;
  bottom: 146px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px;
  border-color: rgba(56, 249, 215, 0.62);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.72), 0 0 20px rgba(56, 249, 215, 0.2);
}
.sb-loadout-bar.hidden { display: none !important; }
.sb-lo-title { font-size: 11.5px; font-weight: 800; color: #fde047; white-space: nowrap; }
.sb-lo-group {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: #e2e8f0;
  white-space: nowrap;
}
.sb-lo-btn {
  pointer-events: auto;
  cursor: pointer;
  background: rgba(30, 41, 59, 0.92);
  border: 1px solid rgba(56, 249, 215, 0.45);
  color: #f8fafc;
  border-radius: 5px;
  padding: 2px 7px;
  font-size: 11px;
  font-weight: 700;
}
.sb-lo-btn:hover { border-color: #fde047; color: #fef08a; }
.sb-lo-btn.confirm {
  background: linear-gradient(135deg, #0d9488, #0284c7);
  border-color: #5eead4;
}
.sb-cutin-banner {
  position: absolute;
  top: 168px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 6;
  min-width: 360px;
  max-width: 680px;
  padding: 9px 18px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(15, 23, 42, 0.92), rgba(49, 16, 66, 0.88));
  border: 1.5px solid #fde047;
  box-shadow: 0 10px 34px rgba(0, 0, 0, 0.7), 0 0 24px rgba(250, 204, 21, 0.35);
  text-align: center;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.25s ease;
}
.sb-cutin-banner.show { opacity: 1; }
.sb-cutin-who { font-size: 12px; font-weight: 800; color: #38f9d7; letter-spacing: 0.8px; }
.sb-cutin-line { margin-top: 3px; font-size: 14px; font-weight: 800; color: #fef08a; text-shadow: 0 1px 4px #000; }
/* 底部中央：旗舰星际技能条 */
.sb-skills-wrap {
  position: absolute;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: stretch;
  gap: 6px;
  padding: 6px 9px;
  max-width: 96vw;
}
.sb-skill-btn {
  pointer-events: auto;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 82px;
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.34);
  background: rgba(15, 23, 42, 0.84);
  color: #e2e8f0;
  font-size: 11px;
  line-height: 1.25;
  transition: transform 0.1s, border-color 0.15s, box-shadow 0.15s;
}
.sb-skill-btn:hover { transform: translateY(-2px); border-color: #fde047; }
.sb-skill-btn.ready {
  border-color: rgba(56, 249, 215, 0.65);
  box-shadow: 0 0 10px rgba(56, 249, 215, 0.22);
}
.sb-skill-btn.ult-ready {
  border-color: rgba(250, 204, 21, 0.85);
  box-shadow: 0 0 14px rgba(250, 204, 21, 0.36);
}
.sb-skill-btn.on-cd {
  opacity: 0.62;
  border-color: rgba(100, 116, 139, 0.35);
}
.sb-skill-key {
  font-size: 10px;
  font-weight: 800;
  color: #fde047;
  letter-spacing: 0.4px;
}
.sb-skill-name {
  font-size: 11px;
  font-weight: 700;
  color: #f1f5f9;
  white-space: nowrap;
}
.sb-skill-cd {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 3px;
  background: linear-gradient(90deg, #38f9d7, #fde047);
  transition: width 0.08s linear;
}
.sb-skill-timer {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(2, 6, 23, 0.82);
  color: #fef08a;
  font-weight: 800;
  font-size: 13px;
  text-shadow: 0 0 6px rgba(250, 204, 21, 0.55);
}
`;
  document.head.appendChild(style);
}

const bodyForms={carrier_swarm:'回锋守式',siege_artillery:'天光破阵',sword_vanguard:'御剑突袭'};
function mountSpaceBattleHud(game, sb) {
  injectHudStyles();
  removeSpaceBattleHud();
  document.body.classList.add('space-battle-active');

  const root = document.createElement('div');
  root.id = HUD_DOM_ID;
  if (root.dataset && (sb.spaceZoneId || Front.frontRoute(sb.coop?.targetName))) root.dataset.zone=sb.spaceZoneId || 'blockade_fleet';
  if (sb.bodyFlight && root.dataset) root.dataset.traveler = 'sword';
  root.innerHTML = `
    <div class="sb-panel sb-boss-wrap" id="sbBossWrap" style="${sb.boss?.hiddenByZone ? 'display:none;' : ''}">
      <div class="sb-boss-head">
        <span class="sb-boss-name" id="sbBossName"></span>
        <span class="sb-boss-meta">
          <span class="sb-pill" id="sbScaleBadge"></span>
          <span id="sbSpireCount">炮塔 6/6</span>
        </span>
      </div>
      <div class="sb-bar-track">
        <div class="sb-bar-fill sb-bar-boss-hp" id="sbBossHpFill" style="width:100%"></div>
        ${sb.apexTrial ? '<div class="sb-phase-tick" style="left:33.3%"></div><div class="sb-phase-tick" style="left:66.6%"></div>' : ''}
        <div class="sb-bar-text" id="sbBossHpText"></div>
      </div>
      <div class="sb-bar-track sm">
        <div class="sb-bar-fill sb-bar-boss-sh" id="sbBossShFill" style="width:100%"></div>
        <div class="sb-bar-text" id="sbBossShText"></div>
      </div>
      ${sb.apexTrial ? `
      <div class="sb-apex-phases" id="sbApexPhases">
        <span class="sb-apex-stage active" id="sbApexSt1">① 一阶·天工</span>
        <span class="sb-apex-stage" id="sbApexSt2">② 二阶·道法</span>
        <span class="sb-apex-stage" id="sbApexSt3">③ 三阶·归宗</span>
      </div>` : ''}
      <div class="sb-laws-row" id="sbLawsRow" style="display:none"></div>
      <div class="sb-boss-warn" id="sbBossWarn"></div>
    </div>

    ${sb.apexTrial ? `
    <div class="sb-cutin-banner" id="sbCutinBanner">
      <div class="sb-cutin-who" id="sbCutinWho"></div>
      <div class="sb-cutin-line" id="sbCutinLine"></div>
    </div>
    <div class="sb-panel sb-loadout-bar" id="sbApexLoadoutBar">
      <span class="sb-lo-title" id="sbLoTitle">[天工] 一阶·天工 战略装载</span>
      <span class="sb-lo-group">护盾模组 <b id="sbLoShieldVal">3</b> <button class="sb-lo-btn" id="sbLoShieldPlus" type="button">+护盾</button></span>
      <span class="sb-lo-group">主炮/增援 <b id="sbLoCannonVal">3</b> <button class="sb-lo-btn" id="sbLoCannonPlus" type="button">+主炮</button></span>
      <button class="sb-lo-btn confirm" id="sbLoConfirm" type="button">锁定配置</button>
    </div>` : ''}

    <div class="sb-panel sb-fleet-wrap">
      <div class="sb-fleet-top">
        <span class="sb-flag-title" id="sbFlagTitle">太初仙舟战列旗舰</span>
        <button class="sb-retreat-btn" id="sbBtnRetreat" type="button">${sb.bodyFlight?'收剑返航':'曲率撤离'}</button>
      </div>
      <div class="sb-bar-track">
        <div class="sb-bar-fill sb-bar-flag-hp" id="sbFlagHpFill" style="width:100%"></div>
        <div class="sb-bar-text" id="sbFlagHpText"></div>
      </div>
      <div class="sb-bar-track sm">
        <div class="sb-bar-fill sb-bar-flag-sh" id="sbFlagShFill" style="width:100%"></div>
        <div class="sb-bar-text" id="sbFlagShText"></div>
      </div>
      <div class="sb-fleet-counts">
        <span class="sb-ally-cnt" id="sbAllyCnt">友军舰队 0</span>
        <span class="sb-enemy-cnt" id="sbEnemyCnt">敌方星舰 0</span>
      </div>
      <div class="sb-order-tag">
        <span id="sbOrderLabel">阵型：全舰突击 [X]</span>
        <span id="sbGodTag"></span>
      </div>
      <button class="sb-coop-role-btn" id="sbCoopRoleBtn" type="button" style="display:none" title="按 [Tab] 在护航仙舟僚舰与旗舰副炮灵盾官之间实时切换">
        <span id="sbCoopRoleText">护航仙舟僚舰</span>
        <span>[Tab] 切换僚舰/副炮官</span>
      </button>
      <button class="sb-doctrine-mini" id="sbDoctrineMini" type="button" title="按 1、2、3 切换战法">
        <span id="sbDoctrineMiniText">航母蜂群</span>
        <span style="color:#fde047;font-size:10px">[1/2/3]</span>
      </button>
      <div class="sb-supply-row" id="sbSupplyRow" style="display:none"></div>
    </div>

    <div class="sb-panel sb-doctrine-bar" id="sbDoctrineBar">
      <span class="sb-doc-label" id="sbDocHeader">出征流派</span>
      <button class="sb-doc-btn" id="sbDocCarrier" type="button" data-doc="carrier_swarm">
        <strong>[1] ${sb.bodyFlight?bodyForms.carrier_swarm:'航母蜂群'}</strong>
        <span>${sb.bodyFlight?'护体延长 2.5 秒 · 反击增强':'舰载截击机 +45%'}</span>
      </button>
      <button class="sb-doc-btn" id="sbDocSiege" type="button" data-doc="siege_artillery">
        <strong>[2] ${sb.bodyFlight?bodyForms.siege_artillery:'重炮破盾'}</strong>
        <span>Q 冷却 -25% · 破盾拆塔 +40%</span>
      </button>
      <button class="sb-doc-btn" id="sbDocSword" type="button" data-doc="sword_vanguard">
        <strong>[3] 御剑突袭</strong>
        <span>机动 +30% · 突进增伤</span>
      </button>
      <button class="sb-doc-fold" id="sbDocFold" type="button" title="收起流派浮条">▾</button>
    </div>

    <div class="sb-panel sb-skills-wrap">
      <button class="sb-skill-btn ready" id="sbSkillLmb" type="button" title="${sb.bodyFlight?'按住左键交替出剑，第三击双剑合流。点中移动舰可追踪。':'按住左键连续发射磁轨弹与飞剑'}">
        <span class="sb-skill-key">[左键]</span>
        <span class="sb-skill-name">${sb.bodyFlight?'双剑合流':'磁轨齐射'}</span>
        <div class="sb-skill-cd" style="width:100%"></div>
      </button>
      <button class="sb-skill-btn ready" id="sbSkillRmb" type="button" title="${sb.bodyFlight?'右键或 Shift 穿过敌人，缩短冷却并放出护体剑':'右键或 Shift 向光标方向曲率瞬移'}">
        <span class="sb-skill-key">[右键]</span>
        <span class="sb-skill-name">${sb.bodyFlight?'穿云斩':'曲率瞬移'}</span>
        <div class="sb-skill-cd" id="sbCdBarRmb" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtRmb" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ult-ready" id="sbSkillQ" type="button" title="蓄力 0.4 秒，沿准星方向贯穿敌阵">
        <span class="sb-skill-key">[Q]</span>
        <span class="sb-skill-name">${sb.bodyFlight?'贯日剑光':'歼星主炮'}</span>
        <div class="sb-skill-cd" id="sbCdBarQ" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtQ" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ult-ready" id="sbSkillE" type="button" title="紫金降维波动清空全屏敌弹并唤出巨型星辰飞剑齐袭">
        <span class="sb-skill-key">[E]</span>
        <span class="sb-skill-name">降维剑域</span>
        <div class="sb-skill-cd" id="sbCdBarE" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtE" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ult-ready" id="sbSkillF" type="button" title="${sb.bodyFlight?'六剑护体，截弹反击。用穿云斩命中敌人可将余剑尽数放出。':'全舰同步金辉过载，向敌方泰坦倾泻归航鱼雷与激光总攻'}">
        <span class="sb-skill-key">[F]</span>
        <span class="sb-skill-name">${sb.bodyFlight?'六剑护体':'全舰齐射'}</span>
        <div class="sb-skill-cd" id="sbCdBarF" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtF" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ready" id="sbSkillR" type="button" title="回满护盾并清除附近敌弹。半径 ${sb.postSupport?.mirror?625:380}">
        <span class="sb-skill-key">[R]</span>
        <span class="sb-skill-name">${sb.bodyFlight?'罡气回护':'护盾过载'}</span>
        <div class="sb-skill-cd" id="sbCdBarR" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtR" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ready" id="sbSkillG" type="button" title="消耗地面工厂库存（1机甲核+2电池 或 1虚空结晶）虫洞跃迁增援4艘精英星舰并回复25%护盾">
        <span class="sb-skill-key">[G]</span>
        <span class="sb-skill-name">曲率增援</span>
        <span class="sb-skill-cost" id="sbCostG">核1 池2 / 晶1</span>
        <div class="sb-skill-cd" id="sbCdBarG" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtG" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ready" id="sbSkillZX" type="button" title="按 Z 切换护航阵型，按 X 切换全舰突击">
        <span class="sb-skill-key">[Z/X]</span>
        <span class="sb-skill-name" id="sbSkillZXLabel">护航/全舰突击</span>
        <div class="sb-skill-cd" style="width:100%"></div>
      </button>
    </div>
  `;
  SpaceOps.mountOperationHud(game,sb,root,()=>handleSpaceBattleKeyDown(game,'KeyH'));
  if (Front.hostilePost(sb)) {
    const prompt=root.querySelector('#sbBossWarn');
    prompt.style.pointerEvents='auto';
    prompt.style.cursor='pointer';
    prompt.title='按 C 驶近，再按 C 接管。也可在此操作。';
    prompt.addEventListener('click',event=>{
      event.stopPropagation();
      if (game.spaceBattle===sb) Front.controlPost(game);
    });
  }
  document.body.appendChild(root);

  for (const key of Object.keys(COMMAND_INSIGNIA)) {
    const btn = root.querySelector('#sbSkill' + key);
    if (!btn?.prepend) continue;
    const label = btn.querySelector('.sb-skill-name');
    if (key==='Lmb' && sb.flagship?.helm) {
      const spec=sb.flagship.helm.spec;
      label.textContent=spec.fire;
      btn.title=spec.hint+(spec.velocity?' 蓝菱形指示直射提前量。':' 金框指示锁定目标。');
    }
    if (key==='G') label.appendChild(btn.querySelector('#sbCostG'));
    label.dataset.tip=btn.title;
    const glyph = (key==='Lmb' && sb.flagship?.helm && gunBadge(sb.flagship.helm.id))
      || (sb.bodyFlight && swordBadge(key)) || commandInsignia(key);
    glyph.setAttribute('aria-hidden', 'true');
    btn.setAttribute('aria-label', label.textContent+' · '+btn.title);
    btn.removeAttribute('title');
    btn.prepend(glyph);
  }

  // 阻止 HUD 按钮点击穿透到画布触发开火或闪避
  const stopClick = (e) => e.stopPropagation();
  root.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('mousedown', stopClick);
    btn.addEventListener('mouseup', stopClick);
  });

  const primary=root.querySelector('#sbSkillLmb');
  const beginFire=(e)=>{
    e.stopPropagation();
    if (game.spaceBattle!==sb || !sb.active || e.button>0) return;
    sb._mouseViaHandler=true;
    if (e.type==='pointerdown') {
      sb.mouseDown=true;
      primary.setPointerCapture?.(e.pointerId);
    }
    fireFlagshipSalvo(game,sb);
  };
  primary?.addEventListener('pointerdown',beginFire);
  primary?.addEventListener('click',e=>{ if (!e.detail) beginFire(e); });
  for(const event of ['pointerup','pointercancel','lostpointercapture']) {
    primary?.addEventListener(event,()=>{sb.mouseDown=false;});
  }
  root.querySelector('#sbBtnRetreat')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (game.spaceBattle===sb) endSpaceBattle(game,!!sb.victorySeq);
  });
  root.querySelector('#sbCoopRoleBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleCoopSpaceRole(game);
  });
  root.querySelector('#sbSkillRmb')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerWarpDash(game, sb);
  });
  root.querySelector('#sbSkillQ')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerStarBeam(game, sb);
  });
  root.querySelector('#sbSkillE')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerDimensionalSwordDomain(game, sb);
  });
  root.querySelector('#sbSkillF')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerArmadaAlphaStrike(game, sb);
  });
  root.querySelector('#sbSkillR')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerShieldOvercharge(game, sb);
  });
  root.querySelector('#sbSkillG')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerWarpReinforcement(game, sb);
  });
  root.querySelector('#sbSkillZX')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setFleetOrder(game, sb, sb.fleetOrder === 'escort' ? 'assault' : 'escort');
  });
  root.querySelector('#sbDoctrineMini')?.addEventListener('click', (e) => {
    e.stopPropagation();
    sb.doctrineBarOpen = !sb.doctrineBarOpen;
    sb.doctrineAutoFoldTimer = sb.doctrineBarOpen ? 8.0 : 0;
    syncHud(game, sb, true);
  });
  root.querySelector('#sbDocFold')?.addEventListener('click', (e) => {
    e.stopPropagation();
    sb.doctrineBarOpen = false;
    sb.doctrineAutoFoldTimer = 0;
    syncHud(game, sb, true);
  });
  root.querySelectorAll('.sb-doc-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const docId = btn.getAttribute('data-doc');
      if (docId) setSpaceBattleDoctrine(game, docId);
    });
  });

  if (sb.apexTrial) {
    root.querySelector('#sbLoShieldPlus')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sb.apex && sb.apex.cannonModules > 0) {
        allocateApexLoadout(game, sb.apex.shieldModules + 1, sb.apex.cannonModules - 1);
      }
    });
    root.querySelector('#sbLoCannonPlus')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sb.apex && sb.apex.shieldModules > 0) {
        allocateApexLoadout(game, sb.apex.shieldModules - 1, sb.apex.cannonModules + 1);
      }
    });
    root.querySelector('#sbLoConfirm')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (sb.apex) {
        sb.apex.loadoutLocked = true;
        syncHud(game, sb, true);
        spawnFloatText(sb, sb.flagship.x, sb.flagship.y - 44, `[天工] 战略装载锁定（护盾×${sb.apex.shieldModules} · 主炮×${sb.apex.cannonModules}）`, '#38f9d7', 1.4);
      }
    });
  }

  sb.hudRefs = {
    root,
    bossName: root.querySelector('#sbBossName'),
    retreat: root.querySelector('#sbBtnRetreat'),
    scaleBadge: root.querySelector('#sbScaleBadge'),
    spireCount: root.querySelector('#sbSpireCount'),
    bossHpFill: root.querySelector('#sbBossHpFill'),
    bossHpText: root.querySelector('#sbBossHpText'),
    bossShFill: root.querySelector('#sbBossShFill'),
    bossShText: root.querySelector('#sbBossShText'),
    lawsRow: root.querySelector('#sbLawsRow'),
    bossWarn: root.querySelector('#sbBossWarn'),
    flagTitle: root.querySelector('#sbFlagTitle'),
    coopRoleBtn: root.querySelector('#sbCoopRoleBtn'),
    coopRoleText: root.querySelector('#sbCoopRoleText'),
    flagHpFill: root.querySelector('#sbFlagHpFill'),
    flagHpText: root.querySelector('#sbFlagHpText'),
    flagShFill: root.querySelector('#sbFlagShFill'),
    flagShText: root.querySelector('#sbFlagShText'),
    allyCnt: root.querySelector('#sbAllyCnt'),
    enemyCnt: root.querySelector('#sbEnemyCnt'),
    orderLabel: root.querySelector('#sbOrderLabel'),
    godTag: root.querySelector('#sbGodTag'),
    doctrineMiniText: root.querySelector('#sbDoctrineMiniText'),
    supplyRow: root.querySelector('#sbSupplyRow'),
    doctrineBar: root.querySelector('#sbDoctrineBar'),
    docHeader: root.querySelector('#sbDocHeader'),
    docBtns: {
      carrier_swarm: root.querySelector('#sbDocCarrier'),
      siege_artillery: root.querySelector('#sbDocSiege'),
      sword_vanguard: root.querySelector('#sbDocSword'),
    },
    skillRmb: root.querySelector('#sbSkillRmb'),
    cdBarRmb: root.querySelector('#sbCdBarRmb'),
    cdTxtRmb: root.querySelector('#sbCdTxtRmb'),
    skillQ: root.querySelector('#sbSkillQ'),
    cdBarQ: root.querySelector('#sbCdBarQ'),
    cdTxtQ: root.querySelector('#sbCdTxtQ'),
    skillE: root.querySelector('#sbSkillE'),
    cdBarE: root.querySelector('#sbCdBarE'),
    cdTxtE: root.querySelector('#sbCdTxtE'),
    skillF: root.querySelector('#sbSkillF'),
    cdBarF: root.querySelector('#sbCdBarF'),
    cdTxtF: root.querySelector('#sbCdTxtF'),
    skillR: root.querySelector('#sbSkillR'),
    cdBarR: root.querySelector('#sbCdBarR'),
    cdTxtR: root.querySelector('#sbCdTxtR'),
    skillG: root.querySelector('#sbSkillG'),
    costG: root.querySelector('#sbCostG'),
    cdBarG: root.querySelector('#sbCdBarG'),
    cdTxtG: root.querySelector('#sbCdTxtG'),
    zxLabel: root.querySelector('#sbSkillZXLabel'),
    apexSt1: root.querySelector('#sbApexSt1'),
    apexSt2: root.querySelector('#sbApexSt2'),
    apexSt3: root.querySelector('#sbApexSt3'),
    apexLoadoutBar: root.querySelector('#sbApexLoadoutBar'),
    loTitle: root.querySelector('#sbLoTitle'),
    loShieldVal: root.querySelector('#sbLoShieldVal'),
    loCannonVal: root.querySelector('#sbLoCannonVal'),
    cutinBanner: root.querySelector('#sbCutinBanner'),
    cutinWho: root.querySelector('#sbCutinWho'),
    cutinLine: root.querySelector('#sbCutinLine'),
  };

  // 渲染一次宇宙法则词条徽章
  if (sb.hudRefs.lawsRow && sb.cosmicLaws?.list?.length > 0) {
    sb.hudRefs.lawsRow.style.display = 'flex';
    sb.hudRefs.lawsRow.innerHTML = sb.cosmicLaws.list
      .map((l) => `<span class="sb-law-chip" title="${l.desc}">${l.icon} 法则·${l.name}</span>`)
      .join('');
  }

  syncHud(game, sb, true);
}

function removeSpaceBattleHud() {
  document.body.classList.remove('space-battle-active');
  const el = document.getElementById(HUD_DOM_ID);
  if (el) el.remove();
}

function updateSkillButton(btn, bar, txt, cd, maxCd, isUlt = false) {
  if (!btn || !bar || !txt) return;
  if (cd <= 0.05) {
    btn.classList.remove('on-cd');
    btn.classList.add(isUlt ? 'ult-ready' : 'ready');
    bar.style.width = '100%';
    txt.style.display = 'none';
  } else {
    btn.classList.add('on-cd');
    btn.classList.remove('ready', 'ult-ready');
    const pct = clamp(1 - cd / maxCd, 0, 1) * 100;
    bar.style.width = `${pct.toFixed(1)}%`;
    txt.style.display = 'flex';
    txt.textContent = `${cd.toFixed(1)}s`;
  }
}

function syncHud(game, sb, force = false) {
  const h = sb?.hudRefs;
  if (!h) return;
  if (!force && sb._hudTimer < 0.08) return;
  sb._hudTimer = 0;

  const boss = sb.boss;
  const f = sb.flagship;
  const bossWrapEl = document.getElementById('sbBossWrap');
  if (boss?.hiddenByZone) {
    if (bossWrapEl) bossWrapEl.style.display = 'none';
    SpaceOps.syncOperationHud(sb);
  } else if (bossWrapEl) {
    bossWrapEl.style.display = '';
  }
  const aliveSpires = boss.spires.filter((sp) => sp.hp > 0).length;

  h.bossName.textContent = boss.name;
  h.scaleBadge.textContent = sb.theme.badge;
  h.spireCount.textContent = `轨道炮塔 ${aliveSpires}/${boss.spires.length}`;

  const bhpPct = clamp(boss.hp / boss.maxHp, 0, 1) * 100;
  const bshPct = boss.maxShield > 0 ? clamp(boss.shield / boss.maxShield, 0, 1) * 100 : 0;
  h.bossHpFill.style.width = `${bhpPct.toFixed(1)}%`;
  h.bossHpText.textContent = `舰体 ${Math.ceil(Math.max(0, boss.hp))} / ${Math.ceil(boss.maxHp)}`;
  h.bossShFill.style.width = `${bshPct.toFixed(1)}%`;
  h.bossShText.textContent = boss.hp <= 0
    ? '行星护盾彻底崩解'
    : boss.shield > 1
      ? `行星护盾 ${Math.ceil(boss.shield)} / ${Math.ceil(boss.maxShield)}`
      : boss.shieldBrokenTimer > 0
        ? `护盾击碎！虚弱窗口 ${boss.shieldBrokenTimer.toFixed(1)}s`
        : '护盾充能中...';

  if (sb.front) {
    const clickable=!!Front.hostilePost(sb) && !sb.front.capturing && (!sb.coop || sb.coop.isRunHost);
    h.bossWarn.style.pointerEvents=clickable?'auto':'none';
    h.bossWarn.style.cursor=clickable?'pointer':'';
  }
  if (sb.victorySeq) {
    if (h.retreat) h.retreat.textContent='凯旋结算';
    h.bossWarn.textContent = sb.apexTrial
      ? '万界归宗！太初归源星主彻底陨落，已解锁【携带法则轮回转生】！'
      : '超新星坍缩！敌方星际泰坦已灰飞烟灭！';
  } else if (sb.apexTrial && sb.apex?.stage === 2 && sb.apex.crystals.some((c) => c.hp > 0)) {
    const aliveCr = sb.apex.crystals.filter((c) => c.hp > 0).length;
    h.bossWarn.textContent = `二阶·道法：星主逆转法则回充中！速以 [Q/E/F] 击碎 ${aliveCr} 枚逆转法则晶核！`;
  } else if (boss.deathRay.state === 'telegraph') {
    h.bossWarn.textContent = '警告！绯红歼灭死光正在充能 — 右键/LT 曲率瞬移闪避！';
  } else if (boss.deathRay.state === 'firing') {
    h.bossWarn.textContent = '绯红死光横扫星域！保持机动绕行！';
  } else if (sb.front) {
    h.bossWarn.textContent=Front.statusLine(sb);
  } else if (sb.apexTrial && sb.apex?.stage === 3) {
    h.bossWarn.textContent = '三阶·归宗：残火长明，同袍星舰并肩切入！一举斩落太初归源星主！';
  } else if (sb.wormholes.some((w) => w.team === 'ally')) {
    h.bossWarn.textContent = '蓝金曲率虫洞开启！地面工厂精英增援星舰跃迁抵达！';
  } else if (sb.wormholes.some((w) => w.team !== 'ally')) {
    h.bossWarn.textContent = '空间跃迁虫洞开启！敌方星际增援编队正在跃出！';
  } else if (sb.dimCannonBeam && sb.dimCannonBeam.timer > 0) {
    h.bossWarn.textContent = '【降维律令炮】跨星域主炮打击命中！敌方护盾瓦解！';
  } else if (boss.phase >= 2) {
    h.bossWarn.textContent = '泰坦进入狂暴二阶段 · 弹幕密度与跃迁频率全面激增！';
  } else {
    h.bossWarn.textContent = sb.apexTrial
      ? '一阶·天工：下方可调配战略装载配额（护盾 vs 主炮/增援），全力推进至 66%！'
      : '优先摧毁6座轨道炮塔，削弱泰坦护盾再生与弹幕压制';
  }

  // 同步终极试炼三阶段指示器、战略装载条与伙伴救场切入横幅
  if (sb.apexTrial && sb.apex) {
    const st = sb.apex.stage;
    const setCls = (el, idx) => {
      if (!el) return;
      el.classList.toggle('active', st === idx);
      el.classList.toggle('done', st > idx);
    };
    setCls(h.apexSt1, 1);
    setCls(h.apexSt2, 2);
    setCls(h.apexSt3, 3);
    if (h.apexLoadoutBar) {
      const showLo = st === 1 && !sb.apex.loadoutLocked;
      h.apexLoadoutBar.classList.toggle('hidden', !showLo);
      if (h.loTitle) h.loTitle.textContent = `[天工] 一阶·天工 战略配额(${sb.apex.totalModules}点)`;
      if (h.loShieldVal) h.loShieldVal.textContent = String(sb.apex.shieldModules);
      if (h.loCannonVal) h.loCannonVal.textContent = String(sb.apex.cannonModules);
    }
    if (h.cutinBanner) {
      const ci = sb.apex.activeCutin;
      const showCi = !!(ci && ci.timer > 0);
      h.cutinBanner.classList.toggle('show', showCi);
      if (showCi) {
        if (h.cutinWho) h.cutinWho.textContent = ci.who;
        if (h.cutinLine) h.cutinLine.textContent = ci.line;
      }
    }
  }

  const fhpPct = clamp(f.hp / f.maxHp, 0, 1) * 100;
  const fshPct = clamp(f.shield / f.maxShield, 0, 1) * 100;
  h.flagHpFill.style.width = `${fhpPct.toFixed(1)}%`;
  h.flagHpText.textContent = `${sb.bodyFlight ? '真元' : '舰体'} ${Math.ceil(Math.max(0, f.hp))} / ${Math.ceil(f.maxHp)}`;
  h.flagShFill.style.width = `${fshPct.toFixed(1)}%`;
  h.flagShText.textContent = `护盾 ${Math.ceil(Math.max(0, f.shield))} / ${Math.ceil(f.maxShield)}`;

  const alliesAlive = sb.allies.length;
  const subAlive = sb.subTitan && sb.subTitan.hp > 0 ? 1 : 0;
  const enemiesAlive = sb.enemies.length + (boss.hp > 0 ? 1 : 0) + subAlive;
  h.allyCnt.textContent = sb.bodyFlight
    ? (f.swordGuard?'护体 '+f.swordGuard.count+' 剑 · '+Math.ceil(f.swordGuard.time)+' 秒':'御剑 · 第 '+(f.shotCounter%3+1)+' 击')
    : `护航 ${alliesAlive + (sb.coop?.remoteShips?.size || 0)}`;
  if (f.helm && sb.spaceZoneId!=='trade_starport') h.allyCnt.textContent+=' · '+Fleet.helmReadout(sb);
  if (sb.bodyFlight && h.zxLabel.parentElement) h.zxLabel.parentElement.hidden=!alliesAlive;
  h.enemyCnt.textContent = `敌方星舰 ${enemiesAlive}`;
  h.orderLabel.textContent = sb.fleetOrder === 'escort' ? '护航阵型' : '全舰突击';
  h.godTag.textContent = game?._devGodMode ? '[护盾] 无敌锁满' : '';
  h.zxLabel.textContent = sb.fleetOrder === 'escort' ? '当前：护航' : '当前：突击';

  if (h.flagTitle) {
    if (sb.coop && !sb.coop.isRunHost) {
      h.flagTitle.textContent = sb.coop.role === 'flagship_gunner' ? '旗舰副炮与灵盾官' : '护航仙舟僚舰';
    } else if (f.helm) {
      h.flagTitle.textContent=f.helm.name+' · '+(Fleet.MODULES[f.mount]?.name || '旗舰');
    } else if (sb.coop && sb.coop.isRunHost) {
      h.flagTitle.textContent = sb.bodyFlight?'肉身御剑 · 统帅':'太初仙舟战列旗舰 · 联机主舰';
    } else {
      h.flagTitle.textContent = sb.bodyFlight ? '化神 · 肉身渡虚' : sb.spaceZoneId === 'trade_starport' && !sb.allies.length ? '商盟接驳船' : '太初仙舟战列旗舰';
    }
  }
  if (h.coopRoleBtn) {
    const showRole = !!(sb.coop && !sb.coop.isRunHost);
    h.coopRoleBtn.style.display = showRole ? 'flex' : 'none';
    if (showRole) {
      const isGunner = sb.coop.role === 'flagship_gunner';
      h.coopRoleBtn.classList.toggle('gunner', isGunner);
      if (h.coopRoleText) {
        const shCd = sb.coop.shieldPulseCd || 0;
        h.coopRoleText.textContent = isGunner
          ? (shCd > 0.1 ? `副炮与灵盾官 ([R] ${shCd.toFixed(1)}s)` : '副炮与灵盾官 ([R] 灵盾+18%)')
          : '护航仙舟僚舰';
      }
    }
  }

  // 更新三大战术流派浮条与迷你入口
  const docDef = FLEET_DOCTRINES[sb.doctrine] || FLEET_DOCTRINES.carrier_swarm;
  if (h.doctrineMiniText) {
    h.doctrineMiniText.textContent = sb.bodyFlight?bodyForms[sb.doctrine]:docDef.name;
  }
  if (h.doctrineBar) {
    h.doctrineBar.classList.toggle('collapsed', !sb.doctrineBarOpen);
    if (h.docHeader) {
      h.docHeader.textContent = sb.elapsed < 4.5
        ? `战法 · ${Math.ceil(4.5 - sb.elapsed)} 秒`
        : '切换战法';
    }
    for (const [id, btn] of Object.entries(h.docBtns || {})) {
      if (btn) btn.classList.toggle('active', sb.doctrine === id);
    }
  }

  // 更新地面工厂直供 / 宇宙遗物 / 军械改造摘要
  if (h.supplyRow) {
    const parts = [];
    const support=Front.GATES.filter(k=>sb.postSupport?.[k]).map(k=>Front.FRONTS[k].name);
    if (support.length) parts.push(support.join(' · '));
    const fs = sb.factorySupply;
    if (fs && (fs.shieldBonus > 0 || fs.fireBonus > 0 || fs.penBonus > 0)) {
      const segs = [];
      if (fs.shieldBonus > 0) segs.push(`盾+${Math.round(fs.shieldBonus * 100)}%`);
      if (fs.fireBonus > 0) segs.push(`火+${Math.round(fs.fireBonus * 100)}%`);
      if (fs.penBonus > 0) segs.push(`破+${Math.round(fs.penBonus * 100)}%`);
      parts.push(`工厂直供：${segs.join(' ')}`);
    }
    if (sb.relicMods?.count > 0) {
      parts.push(`◆ 遗物 ×${sb.relicMods.count}`);
    }
    if (sb.factionMods?.totalTiers > 0) {
      parts.push(`[军械] 军械改造 Lv.${sb.factionMods.totalTiers}`);
    }
    if (sb.orbitalShipMods?.active) {
      const os = sb.orbitalShipMods;
      const osegs = [];
      if (os.fireBonus > 0) osegs.push(`炮+${Math.round(os.fireBonus * 100)}%`);
      if (os.shieldBonus > 0) osegs.push(`盾+${Math.round(os.shieldBonus * 100)}%`);
      if (os.reactorCdBonus > 0) osegs.push(`堆+${Math.round(os.reactorCdBonus * 100)}%`);
      if (os.hullBonus > 0 && osegs.length < 3) osegs.push(`甲+${Math.round(os.hullBonus * 100)}%`);
      parts.push(`[母舰] ${os.shipName}${osegs.length > 0 ? `：${osegs.join(' ')}` : ''}`);
    }
    if (parts.length > 0) {
      h.supplyRow.style.display = 'block';
      h.supplyRow.textContent = parts.join(' · ');
    } else {
      h.supplyRow.style.display = 'none';
    }
  }

  updateSkillButton(h.skillRmb, h.cdBarRmb, h.cdTxtRmb, f.dashCd, f.dashMaxCd, false);
  updateSkillButton(h.skillQ, h.cdBarQ, h.cdTxtQ, f.qCd, f.qMaxCd, true);
  updateSkillButton(h.skillE, h.cdBarE, h.cdTxtE, f.eCd, f.eMaxCd, true);
  updateSkillButton(h.skillF, h.cdBarF, h.cdTxtF, f.fCd, f.fMaxCd, true);
  const rCdVal = (sb.coop && !sb.coop.isRunHost && sb.coop.role === 'flagship_gunner') ? (sb.coop.shieldPulseCd || 0) : f.rCd;
  const rMaxVal = (sb.coop && !sb.coop.isRunHost && sb.coop.role === 'flagship_gunner') ? (sb.coop.shieldPulseMaxCd || 8.0) : f.rMaxCd;
  updateSkillButton(h.skillR, h.cdBarR, h.cdTxtR, rCdVal, rMaxVal, false);
  updateSkillButton(h.skillG, h.cdBarG, h.cdTxtG, f.gCd, f.gMaxCd, false);
  if (h.costG) {
    const inv = game?.inv || {};
    const mc = Math.floor(inv.mech_core || 0);
    const bt = Math.floor(inv.battery || 0);
    const vc = Math.floor(inv.void_crystal || 0);
    const discounted = (sb.cosmicLaws?.effects?.reinforceDiscount || 1) < 1;
    const reqBt = Math.max(1, Math.round(2 * (sb.cosmicLaws?.effects?.reinforceDiscount || 1)));
    if (game?._devGodMode) {
      h.costG.textContent = '无敌免费';
    } else if (sb.apex && sb.apex.freeReinforceCharges > 0) {
      h.costG.textContent = `战略免耗 ×${sb.apex.freeReinforceCharges}`;
    } else if (discounted && bt >= reqBt) {
      h.costG.textContent = `折半 池${bt}/${reqBt}`;
    } else if (mc >= 1 && bt >= reqBt) {
      h.costG.textContent = `核${mc} 池${bt}`;
    } else if (vc >= 1) {
      h.costG.textContent = `晶${vc} 虚空晶`;
    } else {
      h.costG.textContent = discounted ? `缺池${reqBt}/晶1` : '缺核/电池';
    }
  }
}

// ============================================================================
//  核心公开 API：初始化、更新、渲染、输入、退出、天威清场
// ============================================================================
export function isSpaceBattleActive(game) {
  return !!(game && game.spaceBattle && game.spaceBattle.active);
}

// v2.7 终极试炼入口：「万界归源之战」（三阶段：天工 → 道法 → 归宗，严禁自动结算！）
export function startApexTrial(game, opts = {}) {
  if (!game) return null;
  const apexScale = Math.max(5, Math.floor(Number(opts?.scaleIndex ?? game?.cosmos?.maxScale ?? 5)));
  const apexNode = {
    id: opts?.battleId || 'apex_origin_throne',
    name: opts?.targetName || '万界归源星穹王座',
    faction: 'apex_origin',
    cosmicScale: apexScale,
    scaleIndex: apexScale,
    garrison: 6200,
    tax: 8800,
    sciTax: 1400,
    spiritTax: 520,
    isApexTrial: true,
  };
  return startSpaceBattle(game, apexNode, apexScale, { ...opts, apexTrial: true });
}

export function allocateApexLoadout(game, shieldModules, cannonModules) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;
  if (!sb.apexTrial || !sb.apex) return false;
  const total = sb.apex.totalModules;
  const sh = clamp(Math.round(Number(shieldModules) || 0), 0, total);
  const cn = clamp(total - sh, 0, total);
  sb.apex.shieldModules = sh;
  sb.apex.cannonModules = cn;
  sb.apex.freeReinforceCharges = Math.max(1, Math.floor(cn / 2));

  // 实时刷新旗舰护盾上限、当前护盾与 Q/G 冷却倍率
  const f = sb.flagship;
  const prevRatio = f.maxShield > 0 ? clamp(f.shield / f.maxShield, 0, 1) : 1;
  const shBonus = 1 + sh * 0.12;
  const baseMaxSh = sb.apex.baseFlagMaxShield || f.maxShield;
  f.maxShield = Math.round(baseMaxSh * shBonus);
  f.shield = Math.min(f.maxShield, Math.max(f.shield, Math.round(f.maxShield * prevRatio)));

  const qBase = (sb.doctrine === 'siege_artillery' ? 9.0 : 12.0) * (1 - (sb.factionMods?.spaceBeamCdReduce || 0));
  const cdFactor = Math.max(0.65, 1 - cn * 0.05);
  f.qMaxCd = Number((qBase * cdFactor).toFixed(2));
  f.gMaxCd = Number((14.0 * cdFactor).toFixed(2));
  f.qCd = Math.min(f.qCd, f.qMaxCd);
  f.gCd = Math.min(f.gCd, f.gMaxCd);

  spawnShockwave(sb, f.x, f.y, 16, 120, sh >= cn ? '#38f9d7' : '#fde047', 0.35, 3);
  syncHud(game, sb, true);
  return true;
}

export function startSpaceBattle(game, targetNode, scaleIndex, options = {}) {
  if (!game) return null;
  const isApexTrial = !!(options?.apexTrial || targetNode?.isApexTrial);
  const zoneId = options.spaceZoneId || targetNode?.spaceZoneId;
  const transit = hasSpaceTransport(game, zoneId);
  const coopPassenger = options.fromCoopInvite && game.multiplayer?.connected;
  const ascend = (options.entryMode || targetNode?.entryMode) === 'body_transcend';
  const bodyFlight = !coopPassenger && (ascend || !transit) && (game.player?.realm >= 6 || !!game._devGodMode);
  if (!bodyFlight && !coopPassenger && (ascend || !transit)) {
    game.toast?.(ascend ? '化神后可肉身横渡。' : '缺少星舰。建造、组装或向商港购买首舰，化神后也可肉身横渡。', 'warn');
    return null;
  }
  if (game.spaceBattle?.active) return null;
  const fleet = getFleetSummary(game);

  // 若已有进行中的星海战役，先干净卸载旧 HUD 与监听
  if (game.spaceBattle?._cleanupListeners) {
    game.spaceBattle._cleanupListeners();
  }
  removeSpaceBattleHud();

  const resolvedScale = Math.max(
    2,
    Math.floor(Number(scaleIndex ?? targetNode?.cosmicScale ?? targetNode?.scaleIndex ?? 2))
  );
  const theme = getThemeForScale(resolvedScale);
  ensureSprites(theme);

  game._cancelTransientActions?.();
  try { game.clearBuildSelection?.(); } catch (_) {}
  game.ui?.closeModal?.();

  // P0-10: 太空舰队编成与门人战力加成严格排除临时血月同盟援军（_isAllyReinforcement）与阵亡门人
  const permanentDisciples = (Array.isArray(game.disciples) ? game.disciples : [])
    .filter((d) => d && d.hp > 0 && !d.dead && !d._isAllyReinforcement);
  const soldiers = permanentDisciples.filter((d) => d.role === 'soldier' || d.drafted).length;
  const workers = permanentDisciples.filter((d) => d.role !== 'soldier' && !d.drafted).length;

  // 计算玩家真实地面战力与宇宙巨构加成（战力评估同步使用过滤后的常驻门人列表，防止临时援军撑高火力）
  let cosmicPowerTotal = 320;
  try {
    ensureCosmicState(game);
    const cpGame = Object.create(game, {
      disciples: { value: permanentDisciples, enumerable: true, configurable: true },
    });
    const cp = calculateCosmicPower(cpGame);
    if (cp && Number.isFinite(cp.total)) cosmicPowerTotal = Math.max(120, cp.total);
  } catch (_) {}

  let megaCounts = { dyson_ring: 0, dim_cannon: 0, star_hub: 0, total: 0 };
  try {
    megaCounts = getCosmicMegastructureCounts(game);
  } catch (_) {}

  const tamedBeasts = (Array.isArray(game.beasts) ? game.beasts : []).filter((b) => b && b.tamed && b.hp > 0);
  const hasMechaQilin = tamedBeasts.some((b) => b.speciesId === 'mecha_qilin');
  const realm = Number(game.player?.realm || 0);
  const era = Number(game.era || 0);

  // v2.4 + v3.0 读取宇宙法则、永久宇宙遗物、六大势力三级军械改造、地面工厂直供补给与轨道巡天母舰定制加成
  const cosmicLaws = resolveCosmicLayerLaws(game, resolvedScale);
  const relicMods = resolveCosmicRelics(game);
  const factionMods = resolveFactionUpgrades(game);
  const factorySupply = resolveFactorySupply(game);
  const orbitalShipMods = getOrbitalShipSpaceBonuses(game);
  const activeDoctrine = FLEET_DOCTRINES[game._spaceDoctrine] ? game._spaceDoctrine : 'carrier_swarm';
  game._spaceDoctrine = activeDoctrine;

  // 火力缩放倍率（严格读取 law.effects.dmgMult + 宇宙战力 + 巨构 + 地面工厂直供 + 巡天母舰舰炮 + 军械改造 + 遗物）
  const scaleDiff = Math.pow(1.42, Math.min(8, resolvedScale - 2));
  const lawEf = cosmicLaws.effects;
  const lawEnergyMult = lawEf.dmgMult || 1.0;
  const powerMult = clamp(0.9 + Math.log10(1 + cosmicPowerTotal / 140) * 0.65 + realm * 0.04, 0.9, 4.2)
    * (1 + (megaCounts.dyson_ring || 0) * 0.16 + (megaCounts.dim_cannon || 0) * 0.24)
    * (1 + factorySupply.fireBonus)
    * orbitalShipMods.fireMult
    * factionMods.rangedMult
    * (relicMods.spaceDmgMult || 1)
    * lawEnergyMult;
  const dmgScale = scaleDiff * clamp(powerMult * 0.72, 0.85, 6.2);

  const nodeName = targetNode?.name || '深空未知星域';
  const garrison = Math.max(40, Number(targetNode?.garrison || 140));

  // 旗舰属性（严格读取 law.effects.shieldMult / hullMult + 工厂供盾 + 巡天母舰装甲/护盾 + 遗物 + 军械改造）
  const shieldLawMult = lawEf.shieldMult || 1.0;
  const hullLawMult = lawEf.hullMult || 1.0;
  const flagMaxHp = Math.round(
    (1350 + realm * 75 + era * 120)
      * (1 + (resolvedScale - 2) * 0.24)
      * relicMods.flagHpMult
      * (factionMods.hpMult || 1)
      * orbitalShipMods.hullMult
      * hullLawMult
  );
  const flagMaxShield = Math.round(
    (950 + realm * 55 + (megaCounts.dyson_ring || 0) * 160)
      * (1 + (resolvedScale - 2) * 0.24)
      * (1 + factorySupply.shieldBonus)
      * relicMods.flagShieldMult
      * factionMods.shieldMult
      * orbitalShipMods.shieldMult
      * shieldLawMult
  );

  const startX = ARENA_W * 0.34;
  const startY = ARENA_H * 0.5;
  const bossX = ARENA_W * 0.66;
  const bossY = ARENA_H * 0.5;

  const baseDashCd = (activeDoctrine === 'sword_vanguard' ? 1.54 : 2.2) * relicMods.dashCdMult * orbitalShipMods.dashCdMult * (lawEf.dashCdMult || 1.0);
  const baseQCd = (activeDoctrine === 'siege_artillery' ? 9.0 : 12.0) * (1 - (factionMods.spaceBeamCdReduce || 0));

  const flagship = {
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: bodyFlight ? 12 : 22,
    hp: flagMaxHp,
    maxHp: flagMaxHp,
    shield: flagMaxShield,
    maxShield: flagMaxShield,
    shieldRegenDelay: 0,
    hitFlash: 0,
    shieldFlash: 0,
    invuln: 0.8,
    overchargeTimer: 0,
    vanguardBuff: 0,
    fireCd: 0,
    shotCounter: 0,
    // 技能冷却
    dashCd: 0,
    dashMaxCd: baseDashCd,
    qCd: 0,
    qMaxCd: baseQCd,
    eCd: 0,
    eMaxCd: 15.0,
    fCd: 0,
    fMaxCd: 10.0,
    rCd: 0,
    rMaxCd: 11.0,
    gCd: 0,
    gMaxCd: 14.0,
    // 太初歼星主炮状态机
    starBeam: {
      state: 'idle', // 'idle' | 'charge' | 'firing'
      timer: 0,
      angle: 0,
      tickAcc: 0,
    },
  };

  // 巨型 140×140 轨道戴森泰坦 / 终极试炼「太初归源星主」 Boss（仅乘 bossHpMult，绝不与玩家 hullMult 重复叠加）
  const apexHpMult = isApexTrial ? 1.42 : 1.0;
  const bossHp = Math.round((9200 + Math.min(8000, garrison * 6.5)) * scaleDiff * (lawEf.bossHpMult || 1.0) * apexHpMult);
  const bossShield = Math.round(bossHp * (isApexTrial ? 0.40 : 0.44) * shieldLawMult);
  const spireMaxHp = Math.round(bossHp * 0.082);

  const spires = [];
  for (let i = 0; i < 6; i++) {
    const baseAngle = (i * Math.PI) / 3;
    spires.push({
      index: i,
      baseAngle,
      kind: i % 2 === 0 ? 'plasma' : 'missile',
      hp: spireMaxHp,
      maxHp: spireMaxHp,
      x: bossX + Math.cos(baseAngle) * 54,
      y: bossY + Math.sin(baseAngle) * 54,
      aimAngle: Math.PI,
      fireCd: 1.4 + i * 0.45,
      hitFlash: 0,
      chargeGlow: 0,
    });
  }

  const boss = {
    name: isApexTrial ? '太初归源星主 · 万界终焉皇' : `${nodeName} · ${theme.bossTitle}`,
    x: bossX,
    y: bossY,
    anchorX: bossX,
    anchorY: bossY,
    vx: 0,
    vy: 0,
    radius: 66,
    shieldRadius: 82,
    hp: bossHp,
    maxHp: bossHp,
    shield: bossShield,
    maxShield: bossShield,
    shieldBrokenTimer: 0,
    shieldHitAngle: Math.PI,
    shieldFlash: 0,
    hitFlash: 0,
    rot: 0,
    shieldRot: 0,
    phase: 1,
    spires,
    ringCd: 3.4,
    ringSpiralOffset: 0,
    wormholeCd: 10.5,
    deathRay: {
      state: 'idle', // 'idle' | 'telegraph' | 'firing'
      cd: 7.5,
      timer: 0,
      angle: Math.PI,
      sweepDir: 1,
      sweepRate: 0.82,
      tickAcc: 0,
    },
  };

  // 3 层深空视差星海（260 颗像素星辰，含星芒巨星）
  const starRand = seededRand(resolvedScale * 3571 + (nodeName.length * 131));
  const starPalette = ['#ffffff', '#bae6fd', '#fde68a', '#c4b5fd', '#5eead4', '#fda4af'];
  const stars = [];
  for (let i = 0; i < 260; i++) {
    const layer = i < 120 ? 0 : i < 210 ? 1 : 2;
    stars.push({
      x: starRand() * 2400,
      y: starRand() * 1500,
      layer,
      par: layer === 0 ? 0.08 : layer === 1 ? 0.19 : 0.34,
      sz: layer === 2 && i % 7 === 0 ? 3 : layer >= 1 && i % 3 === 0 ? 2 : 1,
      cross: i % 23 === 0,
      col: starPalette[Math.floor(starRand() * starPalette.length)],
      phase: starRand() * TWO_PI,
      spd: 1.4 + starRand() * 3.0,
    });
  }

  // 只有服役母舰、星港与航母有能力维持舰载机编队。普通船坞不提供免费战舰。
  const flightDeck = !bodyFlight && zoneId !== 'trade_starport' &&
    (orbitalShipMods.active || fleet.counts.aegis_carrier || fleet.orbitalStarportLevel >= 2);
  const deckSlots = flightDeck ? clamp(
    (orbitalShipMods.active ? 5 : 0) + 4 * (fleet.counts.aegis_carrier || 0) +
    Math.max(0, fleet.orbitalStarportLevel - 1) * 3 +
    Math.floor(soldiers / 2 + workers / 5) + relicMods.extraFleetCap + orbitalShipMods.bonusFleet,
    0, 24) : 0;
  const qilinCount = hasMechaQilin && !bodyFlight && zoneId !== 'trade_starport' ? 1 : 0;
  const fleetBudget = deckSlots + qilinCount;
  const cruiserCount = Math.floor(deckSlots / 8);
  const frigateCount = Math.floor(deckSlots / 4);
  const baseInterceptors = deckSlots - cruiserCount - frigateCount;
  const carrierBonusInterceptors = Math.round(baseInterceptors * 0.45);
  const interceptorCount = baseInterceptors + (activeDoctrine === 'carrier_swarm' ? carrierBonusInterceptors : 0);

  // 若激活【双子泰坦】宇宙法则（law.effects.twinTitans），在主泰坦身侧生成护卫副泰坦！
  let subTitan = null;
  if (lawEf.twinTitans || cosmicLaws.flags.twin_titans) {
    const subHp = Math.round(bossHp * 0.42);
    const subShield = Math.round(subHp * 0.38 * shieldLawMult);
    const subSpires = [];
    for (let i = 0; i < 3; i++) {
      const ba = (i * TWO_PI) / 3;
      subSpires.push({
        index: i,
        baseAngle: ba,
        hp: Math.round(spireMaxHp * 0.7),
        maxHp: Math.round(spireMaxHp * 0.7),
        x: bossX - 180 + Math.cos(ba) * 38,
        y: bossY - 210 + Math.sin(ba) * 38,
        aimAngle: Math.PI,
        fireCd: 1.8 + i * 0.6,
        hitFlash: 0,
      });
    }
    subTitan = {
      name: `${nodeName} · 护卫副泰坦`,
      x: bossX - 170,
      y: bossY - 210,
      orbitAngle: -1.9,
      rot: 0,
      radius: 44,
      shieldRadius: 56,
      hp: subHp,
      maxHp: subHp,
      shield: subShield,
      maxShield: subShield,
      shieldFlash: 0,
      hitFlash: 0,
      ringCd: 5.0,
      spires: subSpires,
    };
  }

  // v2.7 终极试炼三阶状态对象（仅在 apexTrial 模式下激活）
  let apexState = null;
  if (isApexTrial) {
    const totalModules = clamp(6 + Math.floor((factorySupply.battery + factorySupply.mechCore * 2) / 6), 6, 10);
    const initSh = Math.floor(totalModules / 2);
    const initCn = totalModules - initSh;
    apexState = {
      stage: 1, // 1: 天工 (100-66%) | 2: 道法 (66-33%) | 3: 归宗 (33-0%)
      totalModules,
      shieldModules: initSh,
      cannonModules: initCn,
      baseFlagMaxShield: flagMaxShield,
      loadoutLocked: false,
      loadoutAutoLockTimer: 12.0,
      freeReinforceCharges: Math.max(1, Math.floor(initCn / 2)),
      crystals: [],
      crystalsBroken: false,
      emberReveal: 0,
      sectSilhouette: buildPlayerSectSilhouette(game),
      companionQueue: [],
      companionShips: [],
      companionBuffTimer: 0,
      activeCutin: null,
    };
  }

  const sb = {
    active: true,
    bodyFlight, bodyActor: bodyFlight ? game.player : null,
    apexTrial: isApexTrial,
    apex: apexState,
    targetNode,
    scaleIndex: resolvedScale,
    scaleMeta: getScaleMeta(resolvedScale),
    theme,
    prevLayer: game.activeLayer === 'cavern' ? 'cavern' : 'surface',
    elapsed: 0,
    timeScale: 1,
    hitstopTimer: 0,
    screenShake: 0,
    screenFlash: 0,
    screenFlashCol: '#ffffff',
    vignetteFlash: 0,
    dmgScale,
    scaleDiff,
    doctrine: activeDoctrine,
    doctrineBarOpen: true,
    doctrineAutoFoldTimer: 4.5,
    doctrineSwitchCd: 0,
    carrierBonusSpawned: activeDoctrine === 'carrier_swarm',
    carrierBonusCount: carrierBonusInterceptors,
    cosmicLaws,
    relicMods,
    factionMods,
    factorySupply,
    orbitalShipMods,
    fleetOrder: 'assault', // 'escort' | 'assault'
    alphaStrikeBuff: 0,
    alphaLockTimer: 0,
    reinforceCd: activeDoctrine === 'carrier_swarm' ? 7.5 : 10.5,
    desiredAllies: activeDoctrine === 'carrier_swarm' ? (fleetBudget + carrierBonusInterceptors) : fleetBudget,
    baseFleetBudget: fleetBudget,
    flagship,
    boss,
    subTitan,
    allies: [],
    enemies: [],
    projectiles: [],
    celestialSwords: [],
    shockwaves: [],
    afterimages: [],
    particles: [],
    debris: [],
    floats: [],
    wormholes: [],
    rifts: [],
    riftCd: cosmicLaws.flags.nebula_overcharge ? 1.2 : 2.2,
    dimCannonPending: (megaCounts.dim_cannon || 0) > 0 ? 0.95 : -1,
    dimCannonBeam: null,
    stars,
    camera: { x: startX + 160, y: startY },
    mouseScreenX: (game.canvas?.width || window.innerWidth || 1280) * 0.65,
    mouseScreenY: (game.canvas?.height || window.innerHeight || 720) * 0.5,
    mouseWorldX: bossX,
    mouseWorldY: bossY,
    mouseDown: false,
    _mouseViaHandler: false,
    gpMoveX: 0,
    gpMoveY: 0,
    gpFiring: false,
    _gpPrevButtons: {},
    _hudTimer: 1,
    _sfxThrottle: {},
    victorySeq: null,
    defeatSeq: null,
    _hushFollowupTimer: 0,
    _hushFollowupDone: false,
    hudRefs: null,
    _cleanupListeners: null,
  };

  // 生成友军编队
  const spawnAlliedWave = (kind, count) => {
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * TWO_PI;
      const dist = kind === 'cruiser' ? 115 : kind === 'frigate' ? 145 : kind === 'qilin_wing' ? 88 : 175;
      sb.allies.push(createAlliedShip(sb, kind, startX - 40 + Math.cos(a) * dist, startY + Math.sin(a) * dist * 1.15, i));
    }
  };
  spawnAlliedWave('interceptor', interceptorCount);
  spawnAlliedWave('frigate', frigateCount);
  spawnAlliedWave('cruiser', cruiserCount);
  if (qilinCount > 0) spawnAlliedWave('qilin_wing', qilinCount);

  // 生成初始敌方护航星际舰队
  const initEnemyFighters = clamp(8 + resolvedScale * 2, 10, 18);
  const initEnemyCorvettes = clamp(3 + Math.floor(resolvedScale * 0.8), 4, 8);
  const initEnemyCruisers = clamp(2 + Math.floor((resolvedScale - 2) * 0.7), 2, 5);
  for (let i = 0; i < initEnemyFighters; i++) {
    const a = (i / initEnemyFighters) * TWO_PI;
    sb.enemies.push(createEnemyShip(sb, 'fighter', bossX + Math.cos(a) * 260, bossY + Math.sin(a) * 220));
  }
  for (let i = 0; i < initEnemyCorvettes; i++) {
    const a = (i / initEnemyCorvettes) * TWO_PI + 0.4;
    sb.enemies.push(createEnemyShip(sb, 'corvette', bossX + Math.cos(a) * 320, bossY + Math.sin(a) * 260));
  }
  for (let i = 0; i < initEnemyCruisers; i++) {
    const a = (i / initEnemyCruisers) * TWO_PI + 0.9;
    sb.enemies.push(createEnemyShip(sb, 'cruiser', bossX + Math.cos(a) * 210, bossY + Math.sin(a) * 240));
  }

  // 防止鼠标拖出窗口导致左键卡住
  const onWinUp = () => { if (sb) sb.mouseDown = false; };
  window.addEventListener('mouseup', onWinUp);
  window.addEventListener('blur', onWinUp);
  sb._cleanupListeners = () => {
    window.removeEventListener('mouseup', onWinUp);
    window.removeEventListener('blur', onWinUp);
  };

  game.spaceBattle = sb;
  sb._endSpaceBattle = endSpaceBattle;
  sb.spawnRaider = (kind, x, y) => createEnemyShip(sb, kind, x, y);
  initSpaceZoneArena(game, sb, { ...options, fleet });
  if (bodyFlight) {
    flagship.maxShield = Math.round(flagship.maxShield * 1.25);
    flagship.shield = flagship.maxShield;
    sb.dmgScale *= 1.40;
  }
  if (sb.boss.hiddenByZone || bodyFlight) {
    sb.doctrineBarOpen = false;
  }

  // 联机 360° 深空仙舟舰队协作状态初始化（仅真实星海战役启用，跳过非战斗和平空域）
  if (game.multiplayer?.connected && !sb.boss?.hiddenByZone) {
    const isGuestJoin = !!options?.fromCoopInvite;
    const roomCode = game.multiplayer.roomCode || 'r';
    const battleId = String(options?.battleId || `space_${roomCode}_${Date.now().toString(36)}`);
    const coopSeed = Math.round(Number(options?.seed ?? (Date.now() & 0xfffff)));
    if (options?.doctrineId && FLEET_DOCTRINES[options.doctrineId]) {
      sb.doctrine = options.doctrineId;
      game._spaceDoctrine = options.doctrineId;
    }
    sb.coop = {
      battleId,
      isRunHost: !isGuestJoin,
      hostId: isGuestJoin
        ? String(options?.hostId || game.multiplayer.hostId || '')
        : String(game.multiplayer.playerId || game.multiplayer.hostId || 'host'),
      role: isGuestJoin ? 'wingman' : 'flagship',
      seed: coopSeed,
      scaleIndex: resolvedScale,
      targetName: nodeName,
      isApex: !!isApexTrial,
      remoteShips: new Map(),
      remoteBeams: [],
      joinedPeers: new Set(game.multiplayer.playerId ? [game.multiplayer.playerId] : []),
      lastSyncAt: 0,
      _syncAcc: 0,
      _lastFireBroadcastAt: 0,
      shieldPulseCd: 0,
      shieldPulseMaxCd: 8.0,
      settled: false,
      victoryBroadcasted: false,
      hostFlagship: {
        x: startX,
        y: startY,
        vx: 0,
        vy: 0,
        angle: 0,
        hp: flagMaxHp,
        maxHp: flagMaxHp,
        shield: flagMaxShield,
        maxShield: flagMaxShield,
      },
    };
    if (isGuestJoin) {
      sb.flagship.isCoopWingman = true;
      sb.flagship.x = clamp(startX - 58, 120, ARENA_W - 120);
      sb.flagship.y = clamp(startY + 78, 120, ARENA_H - 120);
      sb.doctrineBarOpen = false;
    }
    sb.coopShipPos = {
      x: Math.round(sb.flagship.x),
      y: Math.round(sb.flagship.y),
      angle: 0,
      role: sb.coop.role,
      battleId,
      layer: 'space',
    };
    if (!isGuestJoin) {
      _broadcastCoopAction(game, 'space_invite', {
        battleId,
        scaleIndex: resolvedScale,
        targetName: nodeName,
        seed: coopSeed,
        doctrineId: sb.doctrine,
        isApex: !!isApexTrial,
        hostName: game.multiplayer.nickname || game.player?.name || '掌门',
      });
    }
  }
  if (typeof game.audio?.setMood === 'function') {
    const preferredMood = isApexTrial ? 'apex' : 'space';
    game.audio.setMood(preferredMood);
    const curMood = typeof game.audio.getMood === 'function' ? game.audio.getMood() : preferredMood;
    if (curMood !== preferredMood) {
      game.audio.setMood('space');
      const cur2 = typeof game.audio.getMood === 'function' ? game.audio.getMood() : 'space';
      if (cur2 !== 'space') {
        game.audio.setMood('siege');
        game._lastAudioMood = 'siege';
      } else {
        game._lastAudioMood = 'space';
      }
    } else {
      game._lastAudioMood = preferredMood;
    }
  }
  if (!sb.boss.hiddenByZone) {
    game.audio?.setBossPhase?.(1);
    game.audio?.play?.('boss');
  }
  game.audio?.play?.('gong');

  mountSpaceBattleHud(game, sb);
  if (sb.apexTrial && sb.apex) {
    allocateApexLoadout(game, sb.apex.shieldModules, sb.apex.cannonModules);
  }

  const docInfo = FLEET_DOCTRINES[sb.doctrine];
  const lawTxt = sb.cosmicLaws.list.length > 0 ? ` · 宇宙法则【${sb.cosmicLaws.list.map((l) => l.name).join('/')}】` : '';
  game.toast?.(
    sb.apexTrial
      ? `[试炼] 终极试炼【万界归源之战】启幕！历经「天工 → 道法 → 归宗」三阶决战，亲手斩落太初归源星主！（禁止自动结算）`
      : sb.spaceZoneDef && sb.boss?.hiddenByZone
        ? `${bodyFlight ? '肉身横渡' : '仙舟编队'} · ${sb.spaceZoneDef.name}`
        : sb.bodyFlight?'左键御剑 · F 护体 · 右键穿敌放剑':
          sb.front?.id==='watch'?'拦截攻城梭 · 守住至少一座前哨':
          sb.front?'按 C 驶近 · 再按 C 接管 · 或瞄准敌站开火':
          `${docInfo.name} · ${boss.name}${lawTxt}`,
    'info'
  );
  return sb;
}

function createAlliedShip(sb, kind, x, y, slotIdx = 0, elite = false) {
  const lawEf = sb.cosmicLaws?.effects || {};
  const s = sb.dmgScale * (sb.relicMods?.allyStatMult || 1) * (elite ? 1.42 : 1.0);
  const hullLaw = lawEf.hullMult || 1.0;
  const shLaw = (lawEf.shieldMult || 1.0)
    * (1 + (sb.factorySupply?.shieldBonus || 0))
    * (sb.factionMods?.shieldMult || 1);
  const spdLaw = lawEf.playerSpeedMult || lawEf.speedMult || 1.0;
  const hpMult = (1 + (sb.scaleIndex - 2) * 0.22) * (sb.relicMods?.allyStatMult || 1) * hullLaw * (elite ? 1.45 : 1.0);
  const shMult = (1 + (sb.scaleIndex - 2) * 0.22) * shLaw * (elite ? 1.45 : 1.0);
  const presets = {
    interceptor: { hp: 165, shield: 70, spd: 325, turn: 6.2, r: 9, fireCd: 0.46, dmg: 20, range: 430 },
    frigate:     { hp: 320, shield: 150, spd: 235, turn: 4.2, r: 13, fireCd: 0.72, dmg: 38, range: 540 },
    cruiser:     { hp: 620, shield: 320, spd: 165, turn: 2.8, r: 17, fireCd: 1.35, dmg: 84, range: 660 },
    qilin_wing:  { hp: 380, shield: 200, spd: 290, turn: 5.5, r: 12, fireCd: 0.58, dmg: 48, range: 520 },
  };
  const p = presets[kind] || presets.interceptor;
  return {
    kind,
    elite: !!elite,
    x: clamp(x, 120, ARENA_W - 120),
    y: clamp(y, 120, ARENA_H - 120),
    vx: 0,
    vy: 0,
    angle: 0,
    radius: p.r,
    hp: Math.round(p.hp * hpMult),
    maxHp: Math.round(p.hp * hpMult),
    shield: Math.round(p.shield * shMult),
    maxShield: Math.round(p.shield * shMult),
    spd: p.spd * spdLaw,
    turn: p.turn,
    fireCd: Math.random() * p.fireCd,
    baseFireCd: p.fireCd,
    dmg: Math.round(p.dmg * s),
    range: p.range,
    orbitDir: (slotIdx % 2 === 0 ? 1 : -1),
    orbitPhase: slotIdx * 1.17 + Math.random() * 2,
    hitFlash: 0,
    alphaFlash: elite ? 1.4 : 0,
  };
}

function createEnemyShip(sb, kind, x, y) {
  const lawEf = sb.cosmicLaws?.effects || {};
  // 敌舰仅应用 enemyHpMult（非 NG+ 对称 hullMult 已在 resolveCosmicLayerLaws 折算入 enemyHpMult，NG+ 严防双乘！）
  const sc = sb.scaleDiff * (lawEf.enemyHpMult || 1.0);
  const spdLaw = lawEf.enemySpeedMult || lawEf.speedMult || 1.0;
  const dmgLaw = lawEf.enemyDmgMult || 1.0;
  const presets = {
    fighter:  { hp: 145, spd: 285, turn: 5.2, r: 9, fireCd: 1.15, dmg: 16, range: 430 },
    corvette: { hp: 340, spd: 205, turn: 3.6, r: 12, fireCd: 1.75, dmg: 30, range: 540 },
    cruiser:  { hp: 780, spd: 140, turn: 2.3, r: 16, fireCd: 2.05, dmg: 44, range: 620 },
  };
  const p = presets[kind] || presets.fighter;
  return {
    kind,
    x: clamp(x, 120, ARENA_W - 120),
    y: clamp(y, 120, ARENA_H - 120),
    vx: 0,
    vy: 0,
    angle: Math.PI,
    radius: p.r,
    hp: Math.round(p.hp * sc),
    maxHp: Math.round(p.hp * sc),
    spd: p.spd * spdLaw,
    turn: p.turn,
    fireCd: 0.6 + Math.random() * p.fireCd,
    baseFireCd: p.fireCd,
    dmg: Math.round(p.dmg * (1 + (sb.scaleIndex - 2) * 0.25) * dmgLaw),
    range: p.range,
    orbitDir: Math.random() > 0.5 ? 1 : -1,
    orbitPhase: Math.random() * TWO_PI,
    hitFlash: 0,
  };
}

function playSfxThrottled(game, sb, key, minInterval = 0.08, opts = undefined) {
  if (!game?.audio?.play) return;
  const last = sb._sfxThrottle[key] || -10;
  if (sb.elapsed - last < minInterval) return;
  sb._sfxThrottle[key] = sb.elapsed;
  game.audio.play(key, opts);
}

// 优先调用太空战专属音效（兼容音频引擎热升级），未注册时优雅回退至现有高冲击音效
function playSpaceSfx(game, sb, preferred, fallback, minInterval = 0.08, opts = undefined) {
  const audio = game?.audio;
  if (!audio?.play) return;
  const key = (typeof audio[`_s_${preferred}`] === 'function') ? preferred : fallback;
  playSfxThrottled(game, sb, key, minInterval, opts);
}

// ============================================================================
//  v2.4 三大战术流派切换 & [G] 地面工厂曲率紧急增援
// ============================================================================
export function setSpaceBattleDoctrine(game, doctrineId) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;
  const def = FLEET_DOCTRINES[doctrineId];
  if (!def) return false;
  if (sb.doctrine === doctrineId) {
    sb.doctrineBarOpen = false;
    syncHud(game, sb, true);
    return true;
  }
  if (sb.elapsed >= 4.5 && sb.doctrineSwitchCd > 0) {
    spawnFloatText(sb, sb.flagship.x, sb.flagship.y - 36, `[冷却] 阵型重组冷却 ${sb.doctrineSwitchCd.toFixed(1)}s`, '#fbbf24', 0.9);
    return false;
  }

  sb.doctrine = doctrineId;
  game._spaceDoctrine = doctrineId;
  if (sb.elapsed >= 4.5) sb.doctrineSwitchCd = 5.0;

  const f = sb.flagship;
  const relicDash = sb.relicMods?.dashCdMult || 1;
  const lawDash = sb.cosmicLaws?.effects?.dashCdMult || 1;
  f.dashMaxCd = (doctrineId === 'sword_vanguard' ? 1.54 : 2.2) * relicDash * lawDash *
    (sb.orbitalShipMods?.dashCdMult || 1) * (f.mount==='boost' ? 0.75 : 1);
  f.dashCd = Math.min(f.dashCd, f.dashMaxCd);
  f.qMaxCd = (doctrineId === 'siege_artillery' ? 9.0 : 12.0) * (1 - (sb.factionMods?.spaceBeamCdReduce || 0));
  f.qCd = Math.min(f.qCd, f.qMaxCd);

  if (doctrineId === 'carrier_swarm') {
    sb.desiredAllies = sb.baseFleetBudget + sb.carrierBonusCount;
    sb.reinforceCd = Math.min(sb.reinforceCd, 7.5);
    if (!sb.carrierBonusSpawned) {
      sb.carrierBonusSpawned = true;
      for (let i = 0; i < sb.carrierBonusCount; i++) {
        const a = (i / Math.max(1, sb.carrierBonusCount)) * TWO_PI;
        const sx = clamp(f.x - 90 + Math.cos(a) * 145, 90, ARENA_W - 90);
        const sy = clamp(f.y + Math.sin(a) * 145, 90, ARENA_H - 90);
        sb.allies.push(createAlliedShip(sb, 'interceptor', sx, sy, sb.allies.length + i, false));
      }
      spawnShockwave(sb, f.x, f.y, 24, 240, '#38f9d7', 0.48, 4);
    }
  } else {
    sb.desiredAllies = sb.baseFleetBudget;
  }

  spawnShockwave(sb, f.x, f.y, 18, 170, def.color, 0.42, 4);
  spawnFloatText(sb,f.x,f.y-42,sb.bodyFlight?bodyForms[doctrineId]:def.name,def.color,1.1);
  playSpaceSfx(game, sb, 'warp_jump', 'gong', 0.05);
  syncHud(game, sb, true);
  return true;
}

export function triggerSpaceReinforcement(game) {
  if (!isSpaceBattleActive(game)) return false;
  return triggerWarpReinforcement(game, game.spaceBattle);
}

function triggerWarpReinforcement(game, sb, opts = {}) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq) return false;
  if (f.gCd > 0) return false;

  // 联机客机按 [G] 曲率增援时，通过 CoreRegistry.dispatchNetCommand('space:reinforce') 或 space_fire 上报房主协同
  if (!opts.fromNetCommand && _isCoopSpaceBattle(game, sb) && !sb.coop.isRunHost) {
    if (sb.coop.reinforcementPending) return false;
    const result = CoreRegistry.dispatchNetCommand(game, 'space:reinforce', { battleId: sb.coop.battleId }, {
      onAck(ack) {
        sb.coop.reinforcementPending = false;
        if (!ack.ok) game.toast?.('增援未获准，预扣物资已退回。', 'warn');
      },
    });
    sb.coop.reinforcementPending = !!result.pending;
    if (!result.ok) game.toast?.('增援物资不足或暂不可用。', 'warn');
    return result.ok;
  }

  let usedLabel = '无敌免费';
  if (opts.guestPaid) {
    usedLabel = '队员已支付';
  } else if (!game?._devGodMode && sb.apex && sb.apex.freeReinforceCharges > 0) {
    sb.apex.freeReinforceCharges -= 1;
    usedLabel = `战略装载免耗(余${sb.apex.freeReinforceCharges})`;
  } else if (!game?._devGodMode) {
    const inv = game?.inv || {};
    const mc = Math.floor(inv.mech_core || 0);
    const bt = Math.floor(inv.battery || 0);
    const vc = Math.floor(inv.void_crystal || 0);
    const disc = sb.cosmicLaws?.effects?.reinforceDiscount || 1.0;
    const reqBt = Math.max(1, Math.round(2 * disc));
    const reqMc = disc <= 0.5 ? 0 : 1;
    if (mc >= reqMc && bt >= reqBt) {
      const costObj = reqMc > 0 ? { mech_core: reqMc, battery: reqBt } : { battery: reqBt };
      if (typeof game.consumeCost === 'function') {
        game.consumeCost(costObj);
      } else {
        if (reqMc > 0) game.addItem?.('mech_core', -reqMc);
        game.addItem?.('battery', -reqBt);
      }
      usedLabel = reqMc > 0 ? `耗 核${reqMc} 池${reqBt}` : `虫洞折半 耗 池${reqBt}`;
    } else if (vc >= 1) {
      if (typeof game.consumeCost === 'function') {
        game.consumeCost({ void_crystal: 1 });
      } else {
        game.addItem?.('void_crystal', -1);
      }
      usedLabel = '耗 晶1';
    } else {
      const needTxt = reqMc > 0 ? `【${reqMc}机甲核+${reqBt}电池】或【1虚空结晶】` : `【${reqBt}电池】或【1虚空结晶】`;
      spawnFloatText(sb, f.x, f.y - 40, `[警报] 曲率增援需${needTxt}`, '#fda4af', 1.5);
      game.toast?.(`[警报] 库存不足！地面工厂生产${needTxt}即可按 [G] 曲率增援！`, 'warn');
      playSfxThrottled(game, sb, 'warn', 0.25);
      return false;
    }
  }

  f.gCd = f.gMaxCd;

  // 立即回复旗舰 25% 护盾与 12% 舰体，并在旗舰旁开启蓝金跃迁虫洞直投精英星舰！
  const shHeal = Math.round(f.maxShield * 0.25);
  const hpHeal = Math.round(f.maxHp * 0.12);
  f.shield = Math.min(f.maxShield, f.shield + shHeal);
  f.hp = Math.min(f.maxHp, f.hp + hpHeal);
  f.shieldFlash = 1.0;

  const back = f.angle + Math.PI;
  const wx = clamp(f.x + Math.cos(back) * 115, 130, ARENA_W - 130);
  const wy = clamp(f.y + Math.sin(back) * 115, 130, ARENA_H - 130);

  const shipKinds = ['cruiser', 'frigate', 'qilin_wing', 'interceptor'];
  const extraCount = sb.relicMods?.extraReinforce || 0;
  for (let i = 0; i < extraCount; i++) {
    shipKinds.push(i % 2 === 0 ? 'frigate' : 'interceptor');
  }

  // 生成蓝金耀眼友军虫洞（0.25s 即刻跃出精英星舰，视觉残影维持 1.1s）
  sb.wormholes.push({
    team: 'ally',
    x: wx,
    y: wy,
    timer: 0.22,
    maxTimer: 0.95,
    rot: 0,
    spawned: false,
    elite: true,
    wave: shipKinds,
  });

  sb.screenShake = Math.max(sb.screenShake, 7.5);
  sb.screenFlash = Math.max(sb.screenFlash, 0.22);
  sb.screenFlashCol = '#38bdf8';
  spawnShockwave(sb, wx, wy, 18, 220, '#38bdf8', 0.55, 6);
  spawnShockwave(sb, wx, wy, 12, 165, '#fde047', 0.45, 4);
  spawnShockwave(sb, f.x, f.y, 14, 150, '#38f9d7', 0.4, 3);
  spawnBurstParticles(sb, wx, wy, ['#38bdf8', '#fde047', '#38f9d7', '#ffffff'], 42, 260);
  spawnFloatText(sb, f.x, f.y - 44, `[增援] 曲率紧急增援(${usedLabel}) · ${shipKinds.length}艘精英星舰 +25%护盾！`, '#7dd3fc', 1.65);
  playSpaceSfx(game, sb, 'warp_jump', 'dash', 0.05);
  playSfxThrottled(game, sb, 'gong', 0.05);
  syncHud(game, sb, true);
  return true;
}

// ============================================================================
//  旗舰三大毁天灭地大招 + 护盾过载 + 曲率瞬移 + 舰队指令
// ============================================================================
function triggerWarpDash(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq || f.dashCd > 0) return false;

  f.dashCd = f.dashMaxCd;
  if (f.helm?.id==='swift_corvette') f.helm.wake=1.6;
  f.invuln = Math.max(f.invuln, 0.48);
  if (sb.doctrine === 'sword_vanguard') {
    f.vanguardBuff = 3.6;
  }

  // 优先按当前移动键方向瞬移，否则朝向光标方向瞬移
  let dx = 0, dy = 0;
  const k = game?.keys || {};
  if (k['KeyW'] || k['ArrowUp']) dy -= 1;
  if (k['KeyS'] || k['ArrowDown']) dy += 1;
  if (k['KeyA'] || k['ArrowLeft']) dx -= 1;
  if (k['KeyD'] || k['ArrowRight']) dx += 1;

  let dirAngle;
  if (dx !== 0 || dy !== 0) {
    dirAngle = Math.atan2(dy, dx);
  } else {
    dirAngle = Math.atan2(sb.mouseWorldY - f.y, sb.mouseWorldX - f.x);
  }

  // 生成 7 个星尘残影轨迹（御剑突袭瞬移距离 +25%）
  const jumpDist = sb.bodyFlight ? 265 : sb.doctrine === 'sword_vanguard' ? 220 : 175;
  const ox = f.x, oy = f.y;
  const nx = clamp(f.x + Math.cos(dirAngle) * jumpDist, 90, ARENA_W - 90);
  const ny = clamp(f.y + Math.sin(dirAngle) * jumpDist, 90, ARENA_H - 90);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    sb.afterimages.push({
      x: lerp(ox, nx, t),
      y: lerp(oy, ny, t),
      angle: f.angle,
      life: 0.34 - t * 0.14,
      maxLife: 0.34,
      col: i % 2 === 0 ? '#38f9d7' : '#fde047',
    });
  }
  f.x = nx;
  f.y = ny;
  f.vx = Math.cos(dirAngle) * 440;
  f.vy = Math.sin(dirAngle) * 440;
  if (sb.bodyFlight) Front.cutThrough(sb,ox,oy,
    (enemy,dmg)=>damageEnemyShip(game,sb,enemy,dmg,'#8ff6dc'),
    dmg=>damageBoss(game,sb,dmg,dirAngle,'#8ff6dc',true));

  spawnShockwave(sb, ox, oy, 16, 95, '#38f9d7', 0.28, 3);
  spawnShockwave(sb, nx, ny, 14, 115, '#fde047', 0.32, 3);
  spawnBurstParticles(sb, ox, oy, ['#38f9d7', '#fde047', '#ffffff'], 16, 160);
  spawnBurstParticles(sb, nx, ny, ['#38f9d7', '#67e8f9', '#ffffff'], 18, 200);
  sb.screenShake = Math.max(sb.screenShake, 4.5);
  playSpaceSfx(game, sb, 'warp_jump', 'dash', 0.05);
  return true;
}

function triggerStarBeam(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq) return false;
  if (f.qCd > 0 || f.starBeam.state !== 'idle') return false;

  f.qCd = f.qMaxCd;
  f.starBeam.state = 'charge';
  f.starBeam.timer = 0.40; // 0.4秒蓄力漩涡
  f.starBeam.angle = f.angle;
  f.starBeam.tickAcc = 0;

  spawnShockwave(sb, f.x, f.y, 130, 18, '#fde047', 0.40, 4);
  spawnFloatText(sb, f.x, f.y - 34, '[主炮] 太初歼星主炮蓄能！', '#fde047', 1.15);
  if (_isCoopSpaceBattle(game, sb) && !sb.coop.isRunHost) {
    _emitCoopSpaceFire(game, sb, {
      fireKind: 'star_beam',
      x: f.x,
      y: f.y,
      angle: f.angle,
      tx: sb.boss?.x ?? sb.mouseWorldX,
      ty: sb.boss?.y ?? sb.mouseWorldY,
      targetKind: 'boss',
      dmg: Math.round(320 * sb.dmgScale),
      color: '#fde047',
    });
  }
  playSfxThrottled(game, sb, 'magic', 0.05);
  return true;
}

function triggerDimensionalSwordDomain(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq || f.eCd > 0) return false;

  f.eCd = f.eMaxCd;
  sb.screenShake = Math.max(sb.screenShake, 10);
  sb.screenFlash = Math.max(sb.screenFlash, 0.34);
  sb.screenFlashCol = '#c084fc';

  // 横扫全屏的紫金降维波动（清空全部敌方弹幕）
  spawnShockwave(sb, f.x, f.y, 24, 1650, '#c084fc', 0.85, 8);
  spawnShockwave(sb, f.x, f.y, 16, 1480, '#fde047', 0.72, 5);

  let clearedBullets = 0;
  for (let i = sb.projectiles.length - 1; i >= 0; i--) {
    const p = sb.projectiles[i];
    if (p.team === 'enemy') {
      clearedBullets++;
      if (clearedBullets <= 45) {
        sb.particles.push({
          x: p.x, y: p.y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90,
          life: 0.45, maxLife: 0.45, sz: 3, col: '#fde047',
        });
      }
      sb.projectiles.splice(i, 1);
    }
  }

  // 唤出巨型星辰飞剑环绕仙舟并齐射歼敌（基础 36 柄 + 御剑突袭 +12 + 青冥剑匣遗物 +8！）
  const swordCount = 36 + (sb.doctrine === 'sword_vanguard' ? 12 : 0) + (sb.relicMods?.extraSwords || 0);
  const swordDmg = Math.round(
    145 * sb.dmgScale
      * (1 + (sb.factorySupply?.penBonus || 0))
      * (sb.relicMods?.swordDmgMult || 1)
      * (sb.factionMods?.meleeMult || 1)
      * (f.vanguardBuff > 0 ? 1.35 : 1.0)
  );
  for (let i = 0; i < swordCount; i++) {
    const a = (i / swordCount) * TWO_PI;
    const rad = 72 + (i % 3) * 28;
    const sx = f.x + Math.cos(a) * rad;
    const sy = f.y + Math.sin(a) * rad;
    sb.celestialSwords.push({
      x: sx,
      y: sy,
      vx: Math.cos(a) * 120,
      vy: Math.sin(a) * 120,
      angle: a,
      delay: 0.14 + (i % 9) * 0.028,
      life: 3.1,
      dmg: swordDmg,
      pierce: 2,
      hitIds: new Set(),
    });
  }

  spawnFloatText(sb, f.x, f.y - 40, `[剑域] 降维剑域 · ${swordCount}柄天罡星剑！(清弹${clearedBullets})`, '#e879f9', 1.45);
  playSpaceSfx(game, sb, 'star_slash', 'meteor', 0.05);
  playSfxThrottled(game, sb, 'gong', 0.05);
  return true;
}

function triggerArmadaAlphaStrike(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq || f.fCd > 0) return false;

  f.fCd = f.fMaxCd;
  if (sb.bodyFlight) {
    Front.beginGuard(sb);
    spawnShockwave(sb,f.x,f.y,22,90,'#71e7cb',0.3,3);
    playSpaceSfx(game,sb,'star_slash','sword',0.05);
    return true;
  }
  sb.alphaStrikeBuff = 4.2;
  sb.alphaLockTimer = 0.55;
  sb.screenShake = Math.max(sb.screenShake, 7.5);
  spawnShockwave(sb, f.x, f.y, 30, 520, '#fde047', 0.55, 4);

  const boss = sb.boss;
  // 旗舰同步发射 6 枚金芒归航鱼雷
  for (let i = 0; i < 6; i++) {
    const spread = (i - 2.5) * 0.24;
    const a = f.angle + spread;
    sb.projectiles.push({
      team: 'ally',
      kind: 'torpedo',
      x: f.x + Math.cos(a) * 24,
      y: f.y + Math.sin(a) * 24,
      vx: Math.cos(a) * 430,
      vy: Math.sin(a) * 430,
      angle: a,
      spd: 560,
      dmg: Math.round(135 * sb.dmgScale),
      life: 4.0,
      homing: true,
      col: '#fde047',
      r: 5,
    });
  }

  // 全舰队同步金辉闪烁并倾泻归航鱼雷 + 过载光束直轰泰坦！
  for (const ship of sb.allies) {
    ship.alphaFlash = 1.8;
    const tx = boss.hp > 0 ? boss.x : sb.mouseWorldX;
    const ty = boss.hp > 0 ? boss.y : sb.mouseWorldY;
    const aim = Math.atan2(ty - ship.y, tx - ship.x);

    // 每艘友舰发射 1~2 枚金辉归航鱼雷 + 1 道过载重光束
    const torpCount = ship.kind === 'cruiser' ? 3 : ship.kind === 'frigate' ? 2 : 1;
    for (let k = 0; k < torpCount; k++) {
      const a = aim + (k - (torpCount - 1) / 2) * 0.28 + (Math.random() - 0.5) * 0.1;
      sb.projectiles.push({
        team: 'ally',
        kind: 'torpedo',
        x: ship.x + Math.cos(a) * 14,
        y: ship.y + Math.sin(a) * 14,
        vx: Math.cos(a) * 390,
        vy: Math.sin(a) * 390,
        angle: a,
        spd: 540,
        dmg: Math.round((ship.kind === 'cruiser' ? 115 : 68) * sb.dmgScale),
        life: 3.8,
        homing: true,
        col: '#fbbf24',
        r: 4,
      });
    }
    sb.projectiles.push({
      team: 'ally',
      kind: 'alpha_laser',
      x: ship.x + Math.cos(aim) * 14,
      y: ship.y + Math.sin(aim) * 14,
      vx: Math.cos(aim) * 860,
      vy: Math.sin(aim) * 860,
      angle: aim,
      dmg: Math.round(62 * sb.dmgScale),
      life: 2.1,
      col: '#38f9d7',
      r: 4,
    });
  }

  spawnFloatText(sb, f.x, f.y - 38, `[齐射] 全舰齐射 · ${sb.allies.length + 1} 舰总攻！`, '#fde047', 1.4);
  if (_isCoopSpaceBattle(game, sb) && !sb.coop.isRunHost) {
    _emitCoopSpaceFire(game, sb, {
      fireKind: 'torpedo',
      x: f.x,
      y: f.y,
      angle: f.angle,
      tx: boss?.x ?? sb.mouseWorldX,
      ty: boss?.y ?? sb.mouseWorldY,
      targetKind: 'boss',
      dmg: Math.round(280 * sb.dmgScale),
      color: '#fde047',
    });
  }
  playSfxThrottled(game, sb, 'gong', 0.05);
  playSfxThrottled(game, sb, 'cannon', 0.05);
  return true;
}

function triggerShieldOvercharge(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq) return false;

  // 联机客机「旗舰副炮与灵盾官」按 [R] 触发旗舰灵盾过载脉冲（+18% 旗舰护盾 / 8 秒冷却）
  if (_isCoopSpaceBattle(game, sb) && !sb.coop.isRunHost && sb.coop.role === 'flagship_gunner') {
    if ((sb.coop.shieldPulseCd || 0) > 0) {
      spawnFloatText(sb, f.x, f.y - 34, `[灵盾官] 脉冲充能 ${sb.coop.shieldPulseCd.toFixed(1)}s`, '#7dd3fc', 0.9);
      return false;
    }
    sb.coop.shieldPulseCd = sb.coop.shieldPulseMaxCd || 8.0;
    const hf = sb.coop.hostFlagship || f;
    if (hf.maxShield > 0) {
      hf.shield = Math.min(hf.maxShield, (hf.shield || 0) + Math.round(hf.maxShield * 0.18));
    }
    f.shield = Math.min(f.maxShield, f.shield + Math.round(f.maxShield * 0.18));
    f.shieldFlash = 1.0;
    spawnShockwave(sb, hf.x, hf.y, 24, 240, '#38f9d7', 0.50, 5);
    spawnShockwave(sb, hf.x, hf.y, 16, 180, '#fde047', 0.38, 3);
    spawnBurstParticles(sb, hf.x, hf.y, ['#38f9d7', '#fde047', '#ffffff'], 24, 210);
    spawnFloatText(sb, hf.x, hf.y - 40, '[灵盾官] 旗舰护盾过载脉冲 +18%！', '#5eead4', 1.35);
    _emitCoopSpaceFire(game, sb, {
      fireKind: 'shield_overdrive',
      x: hf.x,
      y: hf.y,
      angle: f.angle,
      pct: 0.18,
      dmg: 0,
      color: '#38f9d7',
    });
    playSfxThrottled(game, sb, 'magic', 0.05);
    syncHud(game, sb, true);
    return true;
  }

  if (f.rCd > 0) return false;

  f.rCd = f.rMaxCd;
  f.shield = f.maxShield;
  f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.18));
  f.overchargeTimer = 3.8;
  f.shieldFlash = 1.0;

  // 半径 360px 护盾过载冲击波：弹飞敌机并抹除近身弹幕
  const purgeRadius=sb.postSupport?.mirror?625:380;
  spawnShockwave(sb, f.x, f.y, 24, purgeRadius, '#38f9d7', 0.48, 6);
  spawnShockwave(sb, f.x, f.y, 18, 310, '#ffffff', 0.36, 3);
  spawnBurstParticles(sb, f.x, f.y, ['#38f9d7', '#67e8f9', '#ffffff'], 28, 240);

  for (let i = sb.projectiles.length - 1; i >= 0; i--) {
    const p = sb.projectiles[i];
    if (p.team === 'enemy' && distSq(f.x, f.y, p.x, p.y) < purgeRadius * purgeRadius) {
      sb.projectiles.splice(i, 1);
    }
  }
  for (const en of sb.enemies) {
    const d = Math.hypot(en.x - f.x, en.y - f.y);
    if (d < 360 && d > 1) {
      const push = (1 - d / 360) * 520;
      en.vx += ((en.x - f.x) / d) * push;
      en.vy += ((en.y - f.y) / d) * push;
      damageEnemyShip(game, sb, en, Math.round(95 * sb.dmgScale), '#38f9d7');
    }
  }

  sb.screenShake = Math.max(sb.screenShake, 6);
  spawnFloatText(sb, f.x, f.y - 34, '[护盾] 护盾过载满溢！', '#5eead4', 1.25);
  playSfxThrottled(game, sb, 'lightning', 0.05);
  playSfxThrottled(game, sb, 'magic', 0.05);
  return true;
}

function setFleetOrder(game, sb, order) {
  sb.fleetOrder = order === 'escort' ? 'escort' : 'assault';
  const label = sb.fleetOrder === 'escort' ? '[护航] 舰队切换：护航阵型 [Z]' : '[突击] 舰队切换：全舰突击 [X]';
  spawnFloatText(sb, sb.flagship.x, sb.flagship.y - 32, label, '#fde047', 1.15);
  playSfxThrottled(game, sb, 'click', 0.05);
}

// ============================================================================
//  输入处理接口
// ============================================================================
export function handleSpaceBattleKeyDown(game, code, repeat = false) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;

  if (code === 'KeyC' && sb.front) {
    if (!repeat) Front.controlPost(game);
    return true;
  }
  if (code === 'KeyC' && sb.fieldOp) {
    if (!repeat) SpaceOps.controlOperation(game);
    return true;
  }
  if ((code==='KeyV' || code==='KeyB') && sb.fieldOp?.controls?.orders) {
    if (!repeat) SpaceOps.callCityAid(game,code==='KeyV'?0:1);
    return true;
  }
  if (code === 'KeyH' && sb.boss?.hiddenByZone && !sb.defeatSeq) {
    endSpaceBattle(game, true);
    return true;
  }
  if (code === 'Tab' && sb.coop && !sb.coop.isRunHost) {
    toggleCoopSpaceRole(game);
    return true;
  }

  if (code === 'Escape') {
    // 联机客机按 Esc 仅本机退出并发送 space_leave，严禁终止房主与其他仙友的战役！
    if (sb.coop && !sb.coop.isRunHost) {
      endSpaceBattle(game, !!sb.victorySeq, { guestLocalExit: true });
      return true;
    }
    if (sb.victorySeq) {
      endSpaceBattle(game, true);
    } else {
      endSpaceBattle(game, false);
    }
    return true;
  }

  if (sb.victorySeq && (code === 'Space' || code === 'Enter') && sb.victorySeq.timer > 1.0) {
    endSpaceBattle(game, true);
    return true;
  }

  if (code === 'KeyQ') { triggerStarBeam(game, sb); return true; }
  if (code === 'KeyE') { triggerDimensionalSwordDomain(game, sb); return true; }
  if (code === 'KeyF') { triggerArmadaAlphaStrike(game, sb); return true; }
  if (code === 'KeyR') { triggerShieldOvercharge(game, sb); return true; }
  if (code === 'KeyG') { triggerWarpReinforcement(game, sb); return true; }
  if (code === 'Digit1') { setSpaceBattleDoctrine(game, 'carrier_swarm'); return true; }
  if (code === 'Digit2') { setSpaceBattleDoctrine(game, 'siege_artillery'); return true; }
  if (code === 'Digit3') { setSpaceBattleDoctrine(game, 'sword_vanguard'); return true; }
  if (code === 'KeyZ') { setFleetOrder(game, sb, 'escort'); return true; }
  if (code === 'KeyX') { setFleetOrder(game, sb, 'assault'); return true; }
  if (code === 'ShiftLeft' || code === 'ShiftRight') { triggerWarpDash(game, sb); return true; }
  if (code === 'Space') {
    fireFlagshipSalvo(game, sb);
    return true;
  }
  return false;
}

export function handleSpaceBattleMouse(game, type, sx, sy, button = 0) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;

  if (Number.isFinite(sx) && Number.isFinite(sy)) {
    const canvas = game.canvas;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
      const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
      sb.mouseScreenX = sx * scaleX;
      sb.mouseScreenY = sy * scaleY;
    } else {
      sb.mouseScreenX = sx;
      sb.mouseScreenY = sy;
    }
    sb.mouseWorldX=sb.camera.x-(canvas?.width || window.innerWidth || 1280)*.5+sb.mouseScreenX;
    sb.mouseWorldY=sb.camera.y-(canvas?.height || window.innerHeight || 720)*.5+sb.mouseScreenY;
    sb._mouseViaHandler = true;
  }

  const t = String(type || '').toLowerCase();
  if (t === 'move' || t === 'mousemove') {
    return true;
  }
  if (t === 'down' || t === 'mousedown') {
    if (button === 2) {
      triggerWarpDash(game, sb);
    } else if (button === 0) {
      sb.mouseDown = true;
      fireFlagshipSalvo(game, sb);
    }
    return true;
  }
  if (t === 'up' || t === 'mouseup') {
    if (button === 0 || button === undefined) {
      sb.mouseDown = false;
    }
    return true;
  }
  return false;
}

// ============================================================================
//  DevConsole 天威清场（瞬间触发星海超新星大捷！）
// ============================================================================
export function smiteSpaceBattle(game) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;
  if (sb.victorySeq) return true;

  // 清除全部敌舰与弹幕，击碎全部轨道炮塔，引爆泰坦超新星！
  for (const en of sb.enemies) {
    spawnBurstParticles(sb, en.x, en.y, ['#fde047', '#38f9d7', '#ffffff'], 16, 220);
    spawnShipDebris(sb, en.x, en.y, 4, '#fde047');
  }
  sb.enemies.length = 0;
  sb.wormholes.length = 0;
  sb.projectiles = sb.projectiles.filter((p) => p.team === 'ally');

  for (const sp of sb.boss.spires) {
    if (sp.hp > 0) {
      sp.hp = 0;
      spawnBurstParticles(sb, sp.x, sp.y, ['#fde047', '#f97316', '#ffffff'], 20, 260);
    }
  }
  if (sb.subTitan && sb.subTitan.hp > 0) {
    sb.subTitan.shield = 0;
    sb.subTitan.hp = 0;
    for (const sp of sb.subTitan.spires) sp.hp = 0;
    spawnShockwave(sb, sb.subTitan.x, sb.subTitan.y, 16, 260, '#fde047', 0.65, 6);
    spawnBurstParticles(sb, sb.subTitan.x, sb.subTitan.y, ['#fde047', '#c084fc', '#ffffff'], 34, 280);
  }
  if (sb.apex?.crystals?.length) {
    for (const cr of sb.apex.crystals) {
      if (cr.hp > 0) {
        cr.hp = 0;
        spawnShockwave(sb, cr.x, cr.y, 10, 120, '#e879f9', 0.45, 4);
      }
    }
    sb.apex.crystalsBroken = true;
  }
  sb.boss.shield = 0;
  sb.boss.hp = 0;
  sb.boss.deathRay.state = 'idle';

  triggerBossSupernova(game, sb);
  game.toast?.('[天威] 天威星陨！太初神罚瞬间湮灭敌方星际舰队与泰坦母舰！', 'good');
  return true;
}

// ============================================================================
//  退出与结算接口（支持联机按 battleId::playerId 幂等发奖与仅房主改写星域归属）
// ============================================================================
export function endSpaceBattle(game, victory = false, opts = {}) {
  removeInSpaceTradeDockBar();
  removeSpaceBattleHud();
  if (!game || !game.spaceBattle) return false;

  const sb = game.spaceBattle;
  if (sb._cleanupListeners) {
    try { sb._cleanupListeners(); } catch (_) {}
  }

  const isCoop = _isCoopSpaceBattle(game, sb);
  const isRunHost = !isCoop || !!sb.coop.isRunHost;
  const battleId = sb.coop?.battleId || '';
  const node = sb.targetNode;
  if (victory && (sb.front || Front.frontRoute(sb.coop?.targetName))) {
    // 来自统帅的最终快照必须先于结算，撤退与幽灵重放不能领取据点。
    if (!sb.front || (!isCoop && sb.coop) || !Front.frontVictory(sb,opts.remoteVictoryPayload)) victory=false;
    if (victory && isCoop && isRunHost) _broadcastSpaceSync(game,sb);
  }
  const s = sb.scaleIndex;

  // 若联机房主取得星海胜利，先向全体参战仙友广播 space_victory 结算（仅发一次）
  if (isCoop && isRunHost && victory && !sb.coop.victoryBroadcasted && !sb.boss?.hiddenByZone) {
    sb.coop.victoryBroadcasted = true;
    const lawEf = sb.cosmicLaws?.effects || {};
    const lootMult = (sb.relicMods?.lootMult || 1)
      * (1 + (sb.factionMods?.lootBonus || 0))
      * (lawEf.tributeMult || 1.0)
      * (lawEf.lootMult || 1.0);
    const twinRewardMult = (lawEf.rewardMult || 1.0) * (lawEf.sciMult || 1.0);
    _broadcastCoopAction(game, 'space_victory', {
      battleId,
      scaleIndex: s,
      targetName: node?.name || sb.coop.targetName || '深空星域',
      isApex: !!sb.apexTrial,
      lootMult,
      twinRewardMult,
      tax: Number(node?.tax || 120),
      spiritTax: Number(node?.spiritTax || 20),
      sciTax: Number(node?.sciTax || 45),
      rewardMult: Number(lawEf.rewardMult || 1.0),
    });
  } else if (isCoop && !victory) {
    // 非胜利退出（含客机按 Esc 局部撤出）仅发送 space_leave，绝不影响房主战役！
    _broadcastCoopAction(game, 'space_leave', {
      battleId,
      role: sb.coop?.role || 'wingman',
      reason: opts?.guestLocalExit ? 'guest_escape' : 'retreat',
    });
  }

  const service=Fleet.settleSortie(game,sb);
  if (service && !sb.boss?.hiddenByZone) {
    game.addLog?.(service.text,'gold');
    if (victory || sb.front) game.toast?.(service.text,'warn');
  }
  game.spaceBattle = null;
  game.activeLayer = sb.prevLayer || 'surface';
  game._lastAudioMood = null;
  game.audio?.setBossPhase?.(1);
  game.audio?.setMood?.(game.activeLayer === 'cavern' ? 'cavern' : 'day');

  if (node?.isSpaceZone && sb.boss?.hiddenByZone) {
    if (!game.player || !game.inv || !game.addItem) return true;
    game.audio?.play?.('gong');
    const result = unloadSpaceCargo(game, sb, storageRoom(game), goods => game.unloadOrbitalFreight(goods));
    const report = ['返航 · ' + node.name];
    if (service) report.push(service.text);
    if (sb.fieldOp?.report) report.push(sb.fieldOp.report);
    if (result.delivered) report.push('入仓 ' + result.delivered);
    if (result.loose) report.push('落点待搬 ' + result.loose);
    if (result.lost) report.push('战损 ' + result.lost);
    game.toast?.(report.join(' · '), result.lost ? 'warn' : 'good');
    game.addLog?.(report.join(' · '), 'gold');
    game.ui?.updateHud?.();
    return true;
  }

  if (victory && node) {
    const canClaimRewards = !isCoop || (!sb.coop.settled && _claimSpaceVictoryIdempotent(game, battleId));
    if (sb.coop) sb.coop.settled = true;

    // 仅单人或联机房主修改星域节点归属与触发宇宙遗物三选一！
    if (isRunHost) {
      node.faction = 'player';
      node.relation = 100;
      node.color = '#38f9d7';
    }

    const lawEf = sb.cosmicLaws?.effects || {};
    const lootMult = Number(opts?.remoteVictoryPayload?.lootMult) || (
      (sb.relicMods?.lootMult || 1)
        * (1 + (sb.factionMods?.lootBonus || 0))
        * (lawEf.tributeMult || 1.0)
        * (lawEf.lootMult || 1.0)
    );
    const twinRewardMult = Number(opts?.remoteVictoryPayload?.twinRewardMult) || ((lawEf.rewardMult || 1.0) * (lawEf.sciMult || 1.0));
    const rewardMult = Number(opts?.remoteVictoryPayload?.rewardMult) || (lawEf.rewardMult || 1.0);
    const taxVal = Number(opts?.remoteVictoryPayload?.tax ?? node.tax ?? 120);
    const spiritTaxVal = Number(opts?.remoteVictoryPayload?.spiritTax ?? node.spiritTax ?? 20);
    const sciTaxVal = Number(opts?.remoteVictoryPayload?.sciTax ?? node.sciTax ?? 45);
    const post=canClaimRewards && sb.front ? Front.bookVictory(ensureStarportState(game),sb) : null;
    if (service && post?.owned && post.first && isRunHost && !game.starportIndustry.yardCredit) {
      game.starportIndustry.yardCredit=true;
      post.summary+=' · 获转港检修一次';
    }
    const frontRate=post?.multiplier || 1;
    const creditReward = Math.round(Math.max(480, Math.round(taxVal * 5)) * lootMult * frontRate);
    const spiritReward = Math.round((post?8:Math.max(36, Math.round(spiritTaxVal * 2.6 + s * 20))) * lootMult * frontRate);
    const sciReward = Math.round(Math.max(95, Math.round(sciTaxVal * 3.6 + s * 58)) * lootMult * twinRewardMult * frontRate);
    const mechReward = post?Math.round(2*frontRate):Math.max(2, Math.min(12, s * 2));
    const voidReward = post?Math.floor(frontRate * rewardMult):Math.max(1, Math.round(Math.min(8, s - 1) * rewardMult));
    const alloyReward = post?Math.round(4*frontRate):Math.max(4, s * 3);

    let triumph = '';
    if (canClaimRewards) {
      game.addItem?.('credits', creditReward);
      game.addItem?.('science', sciReward);
      if (post) {
        sb.zoneLootBag={spirit_stone:spiritReward,mech_core:mechReward,void_crystal:voidReward,alloy_plate:alloyReward};
        const delivery=unloadSpaceCargo(game,sb,storageRoom(game),goods=>game.unloadOrbitalFreight(goods));
        post.report=post.summary+' · 入仓 '+delivery.delivered+(delivery.loose?' · 待搬 '+delivery.loose:'');
      } else {
        game.addItem?.('spirit_stone', spiritReward);
        game.addItem?.('mech_core', mechReward);
        game.addItem?.('void_crystal', voidReward);
        game.addItem?.('alloy_plate', alloyReward);
      }

      game.stats = game.stats || {};
      game.stats.spaceWins = (game.stats.spaceWins || 0) + 1;
      triumph = grantTriumph(game);
      game.stats.spaceWinsByScale = game.stats.spaceWinsByScale || {};
      game.stats.spaceWinsByScale[s] = (game.stats.spaceWinsByScale[s] || 0) + 1;
      game.stats.ach = game.stats.ach || {};
      game.stats.ach.spaceWins = (game.stats.ach.spaceWins || 0) + 1;
      try { game.unlockAchievement?.('ACH_SPACE_ADMIRAL'); } catch (_) {}
      try { window?.lingshuDesktop?.steam?.unlockAchievement?.('ACH_SPACE_ADMIRAL'); } catch (_) {}
      if (sb.apexTrial) {
        game.stats.apexTrialCleared = true;
        game.stats.apexTrialWins = (game.stats.apexTrialWins || 0) + 1;
        game.stats.ach.apexTrialCleared = true;
        try { game.unlockAchievement?.('ACH_APEX_TRIAL'); } catch (_) {}
        try { window?.lingshuDesktop?.steam?.unlockAchievement?.('ACH_APEX_TRIAL'); } catch (_) {}
      }
    }

    game.audio?.play?.('achievement');
    game.audio?.play?.('gong');

    const metaName = sb.scaleMeta?.shortName || '深空星域';
    game.toast?.(
      (triumph ? '凯旋行功480秒 · 同境药膳配三脉提速15% · ' : '') + (post?node.name+' · '+post.report+' · '+creditReward+' 币':sb.apexTrial
        ? `[凯旋] 万界归宗大捷！亲手斩落【太初归源星主】，已解锁【ACH_APEX_TRIAL】与「◆ 携带法则轮回转生 (NG+)」！（+${creditReward}灵币 +${sciReward}科研 +${voidReward}虚空结晶）`
        : `[凯旋] 星海大捷！太初仙舟舰队击碎【${node.name}】泰坦母舰！缴获 +${creditReward}灵币 +${spiritReward}灵石 +${sciReward}科研 +${mechReward}机甲核 +${voidReward}虚空结晶！`),
      'good'
    );
    game.addLog?.(
      post?node.name+' · '+post.report+' · '+creditReward+' 币、'+sciReward+' 科研、'+spiritReward+' 灵石、'+mechReward+' 机甲核、'+voidReward+' 虚空晶、'+alloyReward+' 合金板':sb.apexTrial
        ? `[史诗] 万界归宗史诗：掌门亲驾【太初仙舟战列旗舰】历经天工、道法、归宗三阶试炼，在宗门残火与同袍星光见证下斩落【太初归源星主】，解锁「◆ 携带法则轮回转生 (NG+)」！`
        : `[捷报] 星际捷报：掌门亲驾【太初仙舟战列旗舰】于【${metaName}·${node.name}】击爆敌方轨道泰坦，星域归附【${game.sectName || '太初天工宗'}】！`,
      'gold'
    );

    if (canClaimRewards && isRunHost && (!post || post.first)) {
      try {
        const cosmos = ensureCosmicState(game);
        if (typeof CosmosMod.recordCosmicManualVictory === 'function') {
          CosmosMod.recordCosmicManualVictory(game, s);
        }
        if (typeof CosmosMod.rollCosmicRelicChoices === 'function' && (!Array.isArray(cosmos.pendingRelicChoices) || cosmos.pendingRelicChoices.length === 0)) {
          CosmosMod.rollCosmicRelicChoices(game, `击破【${node.name}】轨道泰坦母舰`);
        }
        if (Array.isArray(cosmos.pendingRelicChoices) && cosmos.pendingRelicChoices.length > 0) {
          game.toast?.('◆ 诸天星核共鸣！已触发【宇宙遗物 · 三选一】赐福仪式！', 'good');
          if (typeof game.ui?.openCosmicRelicModal === 'function') {
            game.ui.openCosmicRelicModal();
          } else if (typeof game.ui?.showCosmicRelicModal === 'function') {
            game.ui.showCosmicRelicModal();
          } else if (typeof game.ui?.checkPendingRelicChoices === 'function') {
            game.ui.checkPendingRelicChoices();
          }
          if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
            window.dispatchEvent(new CustomEvent('lingshu:cosmic-relic-choices', {
              detail: { choices: cosmos.pendingRelicChoices, scaleIndex: s, node },
            }));
          }
        }
        if (s === cosmos.maxScale && canAscendScale(game, s).canAscend) {
          game.toast?.('[升维] 已满足破界升维条件！打开【诸天星图】点击「◆ 破界升维」迈向更高宇宙！', 'good');
        }
      } catch (_) {}
    }
  } else if (!victory) {
    game.audio?.play?.('dash');
    game.toast?.(sb.front?'撤回星港 · 既有据点保留，本次战果作废。':
      sb.bodyFlight?'收剑返宗 · 肉身已归。':service?.text || '撤回宗门星港，护盾重新充能。', 'warn');
  }

  game.ui?.updateHud?.();
  return true;
}

// ============================================================================
//  联机 360° 深空仙舟舰队公开接口：受邀参战 / 双角色切换 / 入站消息总线
// ============================================================================
export function joinCoopSpaceBattle(game, invite) {
  if (!game || !invite || !invite.battleId) return { ok: false, reason: 'invalid_invite' };
  const scaleIndex = Math.max(2, Math.floor(Number(invite.scaleIndex || 2)));
  const targetName = String(invite.targetName || '联机深空星域').slice(0, 32);
  const pseudoNode = {
    id: String(invite.battleId),
    name: targetName,
    faction: 'enemy',
    cosmicScale: scaleIndex,
    scaleIndex,
    garrison: 220,
    tax: 260,
    sciTax: 90,
    spiritTax: 45,
    isApexTrial: !!invite.isApex,
  };
  const sb = startSpaceBattle(game, pseudoNode, scaleIndex, {
    fromCoopInvite: true,
    battleId: String(invite.battleId),
    seed: Number.isFinite(Number(invite.seed)) ? Math.round(Number(invite.seed)) : 2026,
    doctrineId: invite.doctrineId,
    apexTrial: !!invite.isApex,
    isApex: !!invite.isApex,
    hostId: invite.hostId || invite.fromPlayerId || game.multiplayer?.hostId || '',
  });
  if (!sb) return { ok: false, reason: 'start_failed' };
  if (game.multiplayer?.pendingSpaceInvite?.battleId === sb.coop?.battleId) {
    game.multiplayer.pendingSpaceInvite = null;
  }
  _broadcastCoopAction(game, 'space_join', {
    battleId: String(invite.battleId),
    role: 'wingman',
    scaleIndex,
  });
  game.toast?.(`[联机星战] 已驾驭【护航仙舟僚舰】跃迁入场！按 [Tab] 可随时切换为旗舰副炮与灵盾官！`, 'good');
  return { ok: true, sb, battleId: String(invite.battleId), role: 'wingman' };
}

export function toggleCoopSpaceRole(game) {
  if (!isSpaceBattleActive(game)) return { ok: false, reason: 'not_active' };
  const sb = game.spaceBattle;
  if (!sb.coop || sb.coop.isRunHost) return { ok: false, reason: 'host_is_flagship' };
  const nextRole = sb.coop.role === 'flagship_gunner' ? 'wingman' : 'flagship_gunner';
  sb.coop.role = nextRole;
  const f = sb.flagship;
  const hf = sb.coop.hostFlagship;
  if (nextRole === 'flagship_gunner' && hf) {
    f.x = hf.x;
    f.y = hf.y;
    f.vx = 0;
    f.vy = 0;
    spawnShockwave(sb, hf.x, hf.y, 16, 110, '#fde047', 0.35, 3);
    spawnFloatText(sb, hf.x, hf.y - 42, '[角色切换] 登舰担任：旗舰副炮与灵盾官（360°双联炮塔 + [R] 护盾过载+18%）', '#fde047', 1.5);
  } else {
    const baseX = hf ? hf.x : f.x;
    const baseY = hf ? hf.y : f.y;
    f.x = clamp(baseX - 64, 100, ARENA_W - 100);
    f.y = clamp(baseY + 72, 100, ARENA_H - 100);
    f.invuln = Math.max(f.invuln, 0.45);
    spawnShockwave(sb, f.x, f.y, 14, 95, '#38f9d7', 0.35, 3);
    spawnFloatText(sb, f.x, f.y - 42, '[角色切换] 出舱驾驭：护航仙舟僚舰（独立360°推进与齐射）', '#38f9d7', 1.45);
  }
  _broadcastCoopAction(game, 'space_join', {
    battleId: sb.coop.battleId,
    role: nextRole,
    scaleIndex: sb.scaleIndex,
  });
  playSfxThrottled(game, sb, 'click', 0.05);
  syncHud(game, sb, true);
  return { ok: true, role: nextRole };
}

export function handleCoopSpaceMessage(game, kind, msg = {}) {
  if (!game || !kind) return false;
  const payload = (msg && typeof msg.payload === 'object' && msg.payload) ? msg.payload : (msg || {});
  const senderId = String(msg?.playerId || payload?.fromPlayerId || '');
  const selfId = String(game.multiplayer?.playerId || '');
  const senderName = String(msg?.nickname || payload?.hostName || '仙友').slice(0, 16);
  const senderColor = String(msg?.color || game.multiplayer?.remotePlayersById?.[senderId]?.color || payload?.color || '#38f9d7');

  if (kind === 'space_invite') {
    if (senderId && selfId && senderId === selfId) return false;
    if (!payload.battleId) return false;
    const inv = {
      battleId: String(payload.battleId),
      scaleIndex: Math.max(2, Math.floor(Number(payload.scaleIndex || 2))),
      targetName: String(payload.targetName || '联机深空星域').slice(0, 32),
      seed: Number.isFinite(Number(payload.seed)) ? Math.round(Number(payload.seed)) : 2026,
      doctrineId: payload.doctrineId || 'carrier_swarm',
      isApex: !!payload.isApex,
      hostName: senderName,
      hostId: senderId,
      fromPlayerId: senderId,
      receivedAt: Date.now(),
    };
    if (game.multiplayer) {
      game.multiplayer.pendingSpaceInvite = inv;
    }
    if (!isSpaceBattleActive(game) || game.spaceBattle.coop?.battleId !== inv.battleId) {
      game.toast?.(`[联机星战] ${senderName} 发起了【${inv.targetName}】360°仙舟星海大战，可受邀协同出征！`, 'info');
    }
    return true;
  }

  const sb = isSpaceBattleActive(game) ? game.spaceBattle : null;
  if (!sb || !sb.coop) return false;
  if (!senderId || !payload.battleId || String(payload.battleId)!==sb.coop.battleId) return false;
  if ((kind==='space_sync' || kind==='space_victory') && senderId!==sb.coop.hostId) return false;
  if (kind==='space_fire' && sb.coop.isRunHost && !sb.coop.joinedPeers.has(senderId)) return false;

  if (kind === 'space_join') {
    if (!senderId || senderId === selfId) return false;
    const role = payload.role === 'flagship_gunner' ? 'flagship_gunner' : 'wingman';
    sb.coop.joinedPeers.add(senderId);
    const existing = sb.coop.remoteShips.get(senderId);
    const anchorX = sb.flagship?.x || ARENA_W * 0.34;
    const anchorY = sb.flagship?.y || ARENA_H * 0.5;
    sb.coop.remoteShips.set(senderId, {
      playerId: senderId,
      nickname: senderName,
      color: senderColor,
      role,
      x: existing ? existing.x : (role === 'flagship_gunner' ? anchorX : clamp(anchorX - 55, 100, ARENA_W - 100)),
      y: existing ? existing.y : (role === 'flagship_gunner' ? anchorY : clamp(anchorY + 75, 100, ARENA_H - 100)),
      targetX: existing ? existing.targetX : anchorX,
      targetY: existing ? existing.targetY : anchorY,
      angle: existing ? existing.angle : 0,
      hp: existing ? existing.hp : 100,
      maxHp: existing ? existing.maxHp : 100,
      lastSeen: Date.now(),
    });
    if (sb.coop.isRunHost) {
      _broadcastSpaceSync(game, sb);
      const roleLabel = role === 'flagship_gunner' ? '旗舰副炮与灵盾官' : '护航仙舟僚舰';
      spawnFloatText(sb, anchorX, anchorY - 48, `[协同] ${senderName} 切换为【${roleLabel}】`, senderColor, 1.35);
    }
    return true;
  }

  if (kind === 'space_leave') {
    if (!senderId || senderId === selfId) return false;
    sb.coop.joinedPeers.delete(senderId);
    sb.coop.remoteShips.delete(senderId);
    spawnFloatText(sb, sb.flagship.x, sb.flagship.y - 44, `[离队] ${senderName} 曲率返航`, '#94a3b8', 1.15);
    if (senderId === sb.coop.hostId && game.multiplayer?.isHost && !sb.coop.isRunHost) {
      sb.coop.isRunHost = true;
      sb.coop.role = 'flagship';
      sb.coop.hostId = selfId;
      for (const id of sb.coop.remoteShips.keys()) sb.coop.joinedPeers.add(id);
      sb.flagship.isCoopWingman = false;
      game.toast?.('[联机星战] 原舰队统帅已撤离，由你接任主旗舰指挥！', 'info');
      _broadcastSpaceSync(game, sb);
      syncHud(game, sb, true);
    }
    return true;
  }

  if (kind === 'space_sync') {
    if (senderId && selfId && senderId === selfId) return false;
    if (sb.coop.isRunHost || sb.boss?.hiddenByZone) return false;

    if (payload.doctrineId && FLEET_DOCTRINES[payload.doctrineId]) {
      sb.doctrine = payload.doctrineId;
    }
    if (payload.flagship && typeof payload.flagship === 'object') {
      const pf = payload.flagship;
      const hf = sb.coop.hostFlagship || (sb.coop.hostFlagship = {});
      hf.bodyFlight = pf.bodyFlight === true;
      hf.helm = hf.bodyFlight ? null : Fleet.normalizeHelm(pf);
      if (hf.helm?.id==='sword_cruiser') hf.helm.blades=clamp(Math.floor(Number(pf.blades)||0),0,8);
      hf.bodyActor = hf.bodyFlight
        ? game.multiplayer?.remotePlayersById?.[senderId] || hf.bodyActor || {id: senderId}
        : null;
      if (sb.apex && Number.isSafeInteger(pf.freeCharges)) sb.apex.freeReinforceCharges = pf.freeCharges;
      if (sb.cosmicLaws?.effects && Number.isFinite(pf.reinforceDiscount)) sb.cosmicLaws.effects.reinforceDiscount = pf.reinforceDiscount;
      hf.targetX = Number(pf.x ?? hf.x ?? sb.flagship.x);
      hf.targetY = Number(pf.y ?? hf.y ?? sb.flagship.y);
      if (!Number.isFinite(hf.x) || Math.hypot(hf.targetX - hf.x, hf.targetY - hf.y) > 480) {
        hf.x = hf.targetX;
        hf.y = hf.targetY;
      }
      hf.vx = Number(pf.vx || 0);
      hf.vy = Number(pf.vy || 0);
      hf.angle = Number(pf.angle || 0);
      hf.hp = Math.max(0, Number(pf.hp ?? hf.hp ?? 1000));
      hf.maxHp = Math.max(1, Number(pf.maxHp ?? hf.maxHp ?? 1000));
      hf.shield = Math.max(0, Number(pf.shield ?? hf.shield ?? 500));
      hf.maxShield = Math.max(1, Number(pf.maxShield ?? hf.maxShield ?? 500));
    }

    if (payload.boss && sb.boss) {
      const pb = payload.boss;
      if (pb.front) Front.syncFront(sb,pb.front);
      sb.boss._netTargetX = Number(pb.x ?? sb.boss.x);
      sb.boss._netTargetY = Number(pb.y ?? sb.boss.y);
      if (Math.hypot(sb.boss._netTargetX - sb.boss.x, sb.boss._netTargetY - sb.boss.y) > 420) {
        sb.boss.x = sb.boss._netTargetX;
        sb.boss.y = sb.boss._netTargetY;
      }
      sb.boss.hp = Math.max(0, Number(pb.hp ?? sb.boss.hp));
      sb.boss.maxHp = Math.max(1, Number(pb.maxHp ?? sb.boss.maxHp));
      sb.boss.shield = Math.max(0, Number(pb.shield ?? sb.boss.shield));
      sb.boss.maxShield = Math.max(0, Number(pb.maxShield ?? sb.boss.maxShield));
      sb.boss.phase = Math.max(1, Math.round(Number(pb.phase ?? sb.boss.phase)));
      if (Number.isFinite(Number(pb.rot))) sb.boss.rot = Number(pb.rot);
      if (Array.isArray(pb.spires) && Array.isArray(sb.boss.spires)) {
        for (let i = 0; i < sb.boss.spires.length && i < pb.spires.length; i++) {
          sb.boss.spires[i].hp = Math.max(0, Number(pb.spires[i] || 0));
        }
      }
      if (pb.deathRayState && sb.boss.deathRay) {
        sb.boss.deathRay.state = String(pb.deathRayState);
        if (Number.isFinite(Number(pb.deathRayAngle))) sb.boss.deathRay.angle = Number(pb.deathRayAngle);
      }
    }

    if (payload.subTitan && sb.subTitan) {
      sb.subTitan.x = lerp(sb.subTitan.x, Number(payload.subTitan.x ?? sb.subTitan.x), 0.55);
      sb.subTitan.y = lerp(sb.subTitan.y, Number(payload.subTitan.y ?? sb.subTitan.y), 0.55);
      sb.subTitan.hp = Math.max(0, Number(payload.subTitan.hp ?? sb.subTitan.hp));
      sb.subTitan.maxHp = Math.max(1, Number(payload.subTitan.maxHp ?? sb.subTitan.maxHp));
      sb.subTitan.shield = Math.max(0, Number(payload.subTitan.shield ?? sb.subTitan.shield));
      sb.subTitan.maxShield = Math.max(0, Number(payload.subTitan.maxShield ?? sb.subTitan.maxShield));
    }

    if (payload.apex && sb.apex) {
      sb.apex.stage = Math.max(1, Math.round(Number(payload.apex.stage || 1)));
      sb.apex.crystalsBroken = !!payload.apex.crystalsBroken;
      if (Array.isArray(payload.apex.crystals)) {
        for (let i = 0; i < sb.apex.crystals.length && i < payload.apex.crystals.length; i++) {
          const row = payload.apex.crystals[i];
          if (Array.isArray(row) && row.length >= 4) {
            sb.apex.crystals[i].x = Number(row[0]);
            sb.apex.crystals[i].y = Number(row[1]);
            sb.apex.crystals[i].hp = Math.max(0, Number(row[2]));
            sb.apex.crystals[i].maxHp = Math.max(1, Number(row[3]));
          }
        }
      }
    }

    if (Array.isArray(payload.enemies)) {
      const targetLen = payload.enemies.length;
      while (sb.enemies.length > targetLen) sb.enemies.pop();
      for (let i = 0; i < targetLen; i++) {
        const row = payload.enemies[i];
        if (!Array.isArray(row) || row.length < 5) continue;
        const [ekind, ex, ey, ehp, emaxHp, eang] = row;
        if (!sb.enemies[i]) {
          sb.enemies[i] = createEnemyShip(sb, String(ekind || 'fighter'), Number(ex) || ARENA_W * 0.65, Number(ey) || ARENA_H * 0.5);
        }
        const en = sb.enemies[i];
        en.kind = String(ekind || en.kind);
        en._netTargetX = Number(ex);
        en._netTargetY = Number(ey);
        en.hp = Math.max(0, Number(ehp));
        en.maxHp = Math.max(1, Number(emaxHp));
        if (Number.isFinite(Number(eang))) en.angle = Number(eang);
      }
    }

    if (Array.isArray(payload.peers)) {
      const activeIds = new Set();
      for (const p of payload.peers) {
        if (!p || !p.playerId || p.playerId === selfId) continue;
        activeIds.add(p.playerId);
        const old = sb.coop.remoteShips.get(p.playerId);
        sb.coop.remoteShips.set(p.playerId, {
          playerId: p.playerId,
          nickname: String(p.nickname || '仙友').slice(0, 16),
          color: p.color || '#38f9d7',
          role: p.role === 'flagship_gunner' ? 'flagship_gunner' : 'wingman',
          x: old ? old.x : Number(p.x || 0),
          y: old ? old.y : Number(p.y || 0),
          targetX: Number(p.x || 0),
          targetY: Number(p.y || 0),
          angle: Number(p.angle || 0),
          hp: Number(p.hp || 100),
          maxHp: Math.max(1, Number(p.maxHp || 100)),
          lastSeen: Date.now(),
        });
      }
      for (const pid of sb.coop.remoteShips.keys()) {
        if (!activeIds.has(pid)) sb.coop.remoteShips.delete(pid);
      }
    }
    return true;
  }

  if (kind === 'space_fire') {
    if (senderId && selfId && senderId === selfId) return false;
    const fireKind = String(payload.fireKind || 'salvo');
    const fx = Number.isFinite(Number(payload.x)) ? Number(payload.x) : (sb.flagship?.x || ARENA_W * 0.34);
    const fy = Number.isFinite(Number(payload.y)) ? Number(payload.y) : (sb.flagship?.y || ARENA_H * 0.5);
    const fang = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : 0;
    const col = typeof payload.color === 'string' ? payload.color : senderColor;
    const role = payload.role === 'flagship_gunner' ? 'flagship_gunner' : 'wingman';

    // 更新远端队友飞船状态以便渲染僚舰与副炮塔朝向
    if (senderId) {
      const rs = sb.coop.remoteShips.get(senderId) || {
        playerId: senderId,
        nickname: senderName,
        color: col,
        role,
        x: fx,
        y: fy,
        targetX: fx,
        targetY: fy,
        angle: fang,
        hp: 100,
        maxHp: 100,
      };
      rs.role = role;
      rs.targetX = fx;
      rs.targetY = fy;
      if (Math.hypot(fx - rs.x, fy - rs.y) > 420) { rs.x = fx; rs.y = fy; }
      rs.angle = fang;
      rs.color = col;
      rs.lastSeen = Date.now();
      sb.coop.remoteShips.set(senderId, rs);
    }

    if (fireKind === 'shield_overdrive') {
      const hf = sb.coop.isRunHost ? sb.flagship : (sb.coop.hostFlagship || sb.flagship);
      const pct = clamp(Number(payload.pct || 0.18), 0.05, 0.25);
      if (sb.coop.isRunHost && sb.flagship) {
        const addSh = Math.round(sb.flagship.maxShield * pct);
        sb.flagship.shield = Math.min(sb.flagship.maxShield, sb.flagship.shield + addSh);
        sb.flagship.shieldFlash = 1.0;
        _broadcastSpaceSync(game, sb);
      }
      if (hf) {
        spawnShockwave(sb, hf.x, hf.y, 24, 240, '#38f9d7', 0.50, 5);
        spawnBurstParticles(sb, hf.x, hf.y, ['#38f9d7', '#fde047', '#ffffff'], 22, 190);
        spawnFloatText(sb, hf.x, hf.y - 44, `[灵盾官] ${senderName} 旗舰护盾过载 +${Math.round(pct * 100)}%！`, '#5eead4', 1.35);
      }
      return true;
    }

    // Reinforcement requires a participant-scoped command and a verified payment.
    if (fireKind === 'reinforce') return false;

    // 视觉呈现远端僚舰/副炮塔激光弧与弹道
    const tx = Number.isFinite(Number(payload.tx)) ? Number(payload.tx) : (fx + Math.cos(fang) * 560);
    const ty = Number.isFinite(Number(payload.ty)) ? Number(payload.ty) : (fy + Math.sin(fang) * 560);
    if (fireKind === 'gunner_turret' || fireKind === 'star_beam') {
      sb.coop.remoteBeams.push({
        x1: fx,
        y1: fy,
        x2: tx,
        y2: ty,
        col,
        width: fireKind === 'star_beam' ? 14 : 5,
        life: fireKind === 'star_beam' ? 0.35 : 0.18,
        maxLife: fireKind === 'star_beam' ? 0.35 : 0.18,
      });
    } else {
      sb.projectiles.push({
        team: 'ally',
        kind: fireKind === 'torpedo' ? 'torpedo' : 'railgun',
        fromRemoteCoop: true,
        x: fx + Math.cos(fang) * 16,
        y: fy + Math.sin(fang) * 16,
        vx: Math.cos(fang) * (fireKind === 'torpedo' ? 540 : 940),
        vy: Math.sin(fang) * (fireKind === 'torpedo' ? 540 : 940),
        angle: fang,
        spd: 580,
        dmg: 0, // 远端纯视觉弹丸，权威伤害由下方房主直接结算防重复扣血！
        life: fireKind === 'torpedo' ? 1.8 : 0.9,
        homing: fireKind === 'torpedo',
        col,
        r: fireKind === 'torpedo' ? 5 : 4,
      });
    }

    // 房主权威结算远端仙友伤害（严格校验边界并守卫 boss.hiddenByZone）
    const rawDmg = Math.max(0, Math.round(Number(payload.dmg || 0)));
    if (sb.coop.isRunHost && rawDmg > 0 && !sb.boss?.hiddenByZone && !sb.victorySeq) {
      const capDmg = Math.max(180, Math.round((sb.boss?.maxHp || 10000) * 0.08));
      const safeDmg = Math.min(rawDmg, capDmg);
      const tKind = String(payload.targetKind || 'boss');
      if (Front.remotePostFire(sb,tKind,fx,fy,tx,ty,safeDmg)) return true;
      if (tKind === 'sub_titan' && sb.subTitan && sb.subTitan.hp > 0) {
        damageSubTitan(game, sb, safeDmg, col);
      } else if (tKind === 'crystal' && sb.apex?.crystals?.length) {
        const cr = sb.apex.crystals.find((c) => c.hp > 0);
        if (cr) damageLawCrystal(game, sb, cr, safeDmg, fireKind === 'star_beam');
      } else if (tKind === 'enemy' && sb.enemies.length > 0) {
        let bestEn = null, bestD2 = Infinity;
        for (const en of sb.enemies) {
          const d2 = distSq(tx, ty, en.x, en.y);
          if (d2 < bestD2) { bestD2 = d2; bestEn = en; }
        }
        if (bestEn) damageEnemyShip(game, sb, bestEn, safeDmg, col);
      } else if (sb.boss && sb.boss.hp > 0) {
        const liveSp = tKind === 'spire' ? sb.boss.spires.find((sp) => sp.hp > 0) : null;
        if (liveSp) {
          damageBossSpire(game, sb, liveSp, safeDmg, col);
        } else {
          damageBoss(game, sb, safeDmg, Math.atan2(fy - sb.boss.y, fx - sb.boss.x), col, fireKind === 'gunner_turret' || fireKind === 'star_beam');
        }
      }
    }
    return true;
  }

  if (kind === 'space_victory') {
    if (sb.coop.isRunHost || sb.coop.settled) return false;
    if (Front.frontRoute(sb.coop.targetName) && (!sb.front || !Front.frontVictory(sb,payload))) return false;
    if (sb.boss && !sb.boss.hiddenByZone) {
      sb.boss.shield = 0;
      sb.boss.hp = 0;
    }
    endSpaceBattle(game, true, { remoteVictoryPayload: payload });
    return true;
  }

  return false;
}

// ============================================================================
//  主循环更新：360° 零重力星舰物理、舰队混战、泰坦 Boss 机制与超新星演出
// ============================================================================
export function updateSpaceBattle(game, rawDt = 0.016) {
  if (!isSpaceBattleActive(game)) return;
  const sb = game.spaceBattle;

  const realDt = clamp(Number(rawDt) || 0.016, 0.001, 0.05);
  sb.elapsed += realDt;
  sb._hudTimer += realDt;

  // 慢动作顿帧（Boss 超新星爆发 0.25s 电影级顿帧；联机模式严禁单边时间膨胀导致时钟漂移！）
  const isCoop = _isCoopSpaceBattle(game, sb);
  if (isCoop) {
    sb.hitstopTimer = 0;
    sb.timeScale = 1.0;
  } else if (sb.hitstopTimer > 0) {
    sb.hitstopTimer = Math.max(0, sb.hitstopTimer - realDt);
    sb.timeScale = 0.14;
  } else {
    sb.timeScale = lerp(sb.timeScale, 1.0, Math.min(1, realDt * 9));
  }
  const dt = realDt * sb.timeScale;

  // 屏幕震动、闪白、受击红晕衰减（尊重无障碍开关 noScreenShake / reducedFlash）
  if (game.a11y?.noScreenShake) {
    sb.screenShake = 0;
  } else if (sb.screenShake > 0) {
    sb.screenShake = Math.max(0, sb.screenShake - realDt * 22);
  }
  if (sb.screenFlash > 0) sb.screenFlash = Math.max(0, sb.screenFlash - realDt * 1.45);
  if (sb.vignetteFlash > 0) sb.vignetteFlash = Math.max(0, sb.vignetteFlash - realDt * 2.1);
  if (game.a11y?.reducedFlash) {
    if (sb.screenFlash > 0.22) sb.screenFlash = 0.22;
    if (sb.vignetteFlash > 0.28) sb.vignetteFlash = 0.28;
  }

  // 同步鼠标屏幕坐标与世界坐标（兼容 game.mouse 自动同步 + 手柄右摇杆 360° 精准瞄准）
  const W = game.canvas?.width || window.innerWidth || 1280;
  const H = game.canvas?.height || window.innerHeight || 720;
  sb.viewportW=W;
  sb.viewportH=H;
  if (!sb._mouseViaHandler && game.mouse) {
    sb.mouseScreenX = game.mouse.x || W * 0.65;
    sb.mouseScreenY = game.mouse.y || H * 0.5;
  }
  pollSpaceBattleGamepad(game, sb, W, H);
  sb.mouseWorldX = sb.camera.x - W * 0.5 + sb.mouseScreenX;
  sb.mouseWorldY = sb.camera.y - H * 0.5 + sb.mouseScreenY;

  // 1. 远景撕裂维度闪电裂隙
  updateDimensionalRifts(sb, dt);

  // 2. 降维律令炮巨构开局打击（若玩家在宇宙中建有 dim_cannon）
  updateOpeningDimCannon(game, sb, dt);

  // 3. 胜利超新星演出 或 撤离演出
  if (sb.victorySeq) {
    sb.victorySeq.timer += realDt;
    // P1-13: 终极试炼静默期（0.60s）过后平滑跟进仪式铜锣（skipDuck: true 严禁打断凯旋礼赞和弦）
    if (sb._hushFollowupTimer > 0) {
      sb._hushFollowupTimer -= realDt;
      if (sb._hushFollowupTimer <= 0 && !sb._hushFollowupDone) {
        sb._hushFollowupDone = true;
        game.audio?.play?.('gong', { skipDuck: true, volume: 0.72 });
      }
    }
    // 连续二次链式爆炸火花
    if (sb.victorySeq.timer < 1.35 && Math.random() < realDt * 14) {
      const ang = Math.random() * TWO_PI;
      const dist = Math.random() * 140;
      const ex = sb.boss.x + Math.cos(ang) * dist;
      const ey = sb.boss.y + Math.sin(ang) * dist;
      spawnBurstParticles(sb, ex, ey, ['#ffffff', '#fde047', '#38f9d7', '#f43f5e'], 14, 240);
      spawnShockwave(sb, ex, ey, 8, 95, '#fde047', 0.35, 3);
    }
    updateVisualEffects(sb, dt);
    updateCamera(sb, W, H, realDt);
    syncHud(game, sb);
    if (sb.victorySeq.timer >= 2.85) {
      endSpaceBattle(game, true);
    }
    return;
  }

  if (sb.defeatSeq) {
    sb.defeatSeq.timer += realDt;
    updateVisualEffects(sb, dt);
    updateCamera(sb, W, H, realDt);
    syncHud(game, sb);
    if (sb.defeatSeq.timer >= 1.35) {
      endSpaceBattle(game, false);
    }
    return;
  }

  // 4. 更新玩家旗舰（360° 零重力推进 + 武器 + 大招）
  updateFlagship(game, sb, dt);
  if (sb.flagship.swordGuard) Front.tickGuard(sb,dt);

  // 5. 更新友军星际舰队（舰载机与自有战舰协同）
  updateAlliedFleet(game, sb, dt);

  // 6. 更新敌方护航星舰与空间虫洞增援
  updateWormholes(game, sb, dt);
  updateEnemyFleet(game, sb, dt);

  // 7. 更新巨型轨道戴森泰坦 Boss（若当前是非换皮实景空域如采矿带/残骸坟场/自由星港，则运行专属空域交互体！）
  updateSpaceZoneObjects(game, sb, dt, damageFlagship);
  const isCoopGuest = isCoop && !sb.coop.isRunHost;
  if (!sb.boss?.hiddenByZone) {
    if (isCoopGuest) {
      // 联机客机平滑插值房主权威同步的 Boss、敌舰、主旗舰与队友僚舰
      const sm = Math.min(1, dt * 12);
      if (Number.isFinite(sb.boss._netTargetX) && Number.isFinite(sb.boss._netTargetY)) {
        sb.boss.x = lerp(sb.boss.x, sb.boss._netTargetX, sm);
        sb.boss.y = lerp(sb.boss.y, sb.boss._netTargetY, sm);
      }
      sb.boss.shieldRot -= dt * 0.62;
      for (const sp of sb.boss.spires || []) {
        const wa = sp.baseAngle + sb.boss.rot;
        sp.x = sb.boss.x + Math.cos(wa) * 54;
        sp.y = sb.boss.y + Math.sin(wa) * 54;
      }
      for (const en of sb.enemies || []) {
        if (Number.isFinite(en._netTargetX) && Number.isFinite(en._netTargetY)) {
          en.x = lerp(en.x, en._netTargetX, sm);
          en.y = lerp(en.y, en._netTargetY, sm);
        }
      }
    } else {
      if (sb.front && Front.tickFront(sb,dt,
        damage=>damageFlagship(game,sb,damage),
        damage=>damageBoss(game,sb,damage,Math.PI,'#71fed3',true))==='overrun') {
        game.toast?.('三站失守 · 母港完成修复后可立即重整出航。','warn');
        endSpaceBattle(game,false);
        return;
      }
      if (sb.victorySeq || sb.defeatSeq) return;
      updateBoss(game, sb, dt);
      updateSubTitan(game, sb, dt);
      updateApexTrial(game, sb, dt);
    }
  }

  // 7.5 联机深空协作状态插值、灵盾官冷却衰减、远端激光弧更新与 5Hz space_sync 广播
  if (isCoop && sb.coop) {
    if (sb.coop.shieldPulseCd > 0) sb.coop.shieldPulseCd = Math.max(0, sb.coop.shieldPulseCd - realDt);
    const hf = sb.coop.hostFlagship;
    if (isCoopGuest && hf && Number.isFinite(hf.targetX) && Number.isFinite(hf.targetY)) {
      const hfAlpha = Math.min(1, realDt * 14);
      hf.x = lerp(hf.x, hf.targetX, hfAlpha);
      hf.y = lerp(hf.y, hf.targetY, hfAlpha);
    }
    const rsAlpha = Math.min(1, realDt * 14);
    for (const rs of sb.coop.remoteShips.values()) {
      if (rs.role === 'flagship_gunner') {
        const anchor = sb.coop.isRunHost ? sb.flagship : (sb.coop.hostFlagship || sb.flagship);
        if (anchor) { rs.x = anchor.x; rs.y = anchor.y; }
      } else if (Number.isFinite(rs.targetX) && Number.isFinite(rs.targetY)) {
        rs.x = lerp(rs.x, rs.targetX, rsAlpha);
        rs.y = lerp(rs.y, rs.targetY, rsAlpha);
      }
    }
    // 也从 multiplayer.remotePlayers 补充同空域队友实时位置（20Hz state 上报）
    const remoteList = game.multiplayer?.remotePlayers;
    if (Array.isArray(remoteList)) {
      for (const rp of remoteList) {
        if (!rp || !rp.playerId || (rp.layer !== 'space' && rp.layer !== 'space_battle')) continue;
        const rs = sb.coop.remoteShips.get(rp.playerId);
        if (rs && rs.role !== 'flagship_gunner' && Number.isFinite(rp.x) && Number.isFinite(rp.y)) {
          rs.targetX = clamp(rp.x, 80, ARENA_W - 80);
          rs.targetY = clamp(rp.y, 80, ARENA_H - 80);
          if (Number.isFinite(rp.facing)) rs.angle = rp.facing;
        }
      }
    }
    for (let i = sb.coop.remoteBeams.length - 1; i >= 0; i--) {
      sb.coop.remoteBeams[i].life -= realDt;
      if (sb.coop.remoteBeams[i].life <= 0) sb.coop.remoteBeams.splice(i, 1);
    }
    sb.coopShipPos = {
      x: Math.round(sb.flagship.x),
      y: Math.round(sb.flagship.y),
      angle: Number((sb.flagship.angle || 0).toFixed(2)),
      role: sb.coop.role,
      battleId: sb.coop.battleId,
      layer: 'space',
    };
    if (sb.coop.isRunHost) {
      sb.coop._syncAcc = (sb.coop._syncAcc || 0) + realDt;
      if (sb.coop._syncAcc >= 0.20) {
        sb.coop._syncAcc = 0;
        _broadcastSpaceSync(game, sb);
      }
    }
  }

  // 8. 更新炮弹、归航鱼雷、36柄巨型星辰飞剑
  updateProjectiles(game, sb, dt);
  updateCelestialSwords(game, sb, dt);

  // 9. 更新视觉粒子、碎片、残影、冲击波、飘字
  updateVisualEffects(sb, dt);

  // 10. 相机平滑追踪
  if (game.a11y?.noScreenShake) sb.screenShake = 0;
  if (game.a11y?.reducedFlash && sb.screenFlash > 0.22) sb.screenFlash = 0.22;
  updateCamera(sb, W, H, realDt);

  // 11. 同步太空战轻量 HUD
  syncHud(game, sb);
}

// ============================================================================
//  v2.7 手柄 360° 太空战轮询（左摇杆推进 + 右摇杆精准 360° 瞄准 + 肩键/功能键释放大招）
// ============================================================================
function pollSpaceBattleGamepad(game, sb, W, H) {
  sb.gpMoveX = 0;
  sb.gpMoveY = 0;
  sb.gpFiring = false;
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
  let pads;
  try { pads = navigator.getGamepads(); } catch (_) { return; }
  if (!pads) return;

  let gp = null;
  for (let i = 0; i < pads.length; i++) {
    if (pads[i] && pads[i].connected) { gp = pads[i]; break; }
  }
  if (!gp) return;

  const axes = gp.axes || [];
  const dead = 0.18;

  // 左摇杆：360° 模拟量推进
  const lx = Number(axes[0] || 0);
  const ly = Number(axes[1] || 0);
  if (Math.hypot(lx, ly) > dead) {
    sb.gpMoveX = clamp(lx, -1, 1);
    sb.gpMoveY = clamp(ly, -1, 1);
  }

  // 右摇杆：360° 精准瞄准（围绕旗舰定位准星并即时对准炮口）
  const rx = Number(axes[2] || 0);
  const ry = Number(axes[3] || 0);
  if (Math.hypot(rx, ry) > dead) {
    const aimAng = Math.atan2(ry, rx);
    const f = sb.flagship;
    const fScreenX = f.x - (sb.camera.x - W * 0.5);
    const fScreenY = f.y - (sb.camera.y - H * 0.5);
    sb.mouseScreenX = clamp(fScreenX + Math.cos(aimAng) * 260, 24, W - 24);
    sb.mouseScreenY = clamp(fScreenY + Math.sin(aimAng) * 260, 24, H - 24);
    sb._mouseViaHandler = true;
  }

  const btns = gp.buttons || [];
  const isDown = (idx) => {
    const b = btns[idx];
    if (!b) return false;
    return !!(b.pressed || (typeof b.value === 'number' && b.value > 0.35));
  };
  const prev = sb._gpPrevButtons || {};
  const justPressed = (idx) => isDown(idx) && !prev[idx];

  // 持续按住 RT(7) 或 A(0) 齐射主炮
  if (isDown(7) || isDown(0)) {
    sb.gpFiring = true;
  }

  // 胜利画面按 Start(9) / A(0) 立即凯旋
  if (sb.victorySeq) {
    if ((justPressed(9) || justPressed(0)) && sb.victorySeq.timer > 0.9) {
      endSpaceBattle(game, true);
    }
  } else {
    if (justPressed(10)) {
      if (sb.front) Front.controlPost(game);
      else if (sb.fieldOp) SpaceOps.controlOperation(game);
    }
    if (justPressed(6) || justPressed(1)) triggerWarpDash(game, sb);          // LT / B -> 曲率瞬移
    if (justPressed(4) || justPressed(2)) triggerStarBeam(game, sb);          // LB / X -> [Q] 太初歼星主炮
    if (justPressed(5) || justPressed(3)) triggerDimensionalSwordDomain(game, sb); // RB / Y -> [E] 降维剑域
    if (justPressed(12)) triggerArmadaAlphaStrike(game, sb);                  // D-Up -> [F] 全舰齐射
    if (justPressed(15)) triggerShieldOvercharge(game, sb);                   // D-Right -> [R] 护盾过载
    if (justPressed(13)) triggerWarpReinforcement(game, sb);                  // D-Down -> [G] 曲率增援
    if (justPressed(14)) setFleetOrder(game, sb, sb.fleetOrder === 'escort' ? 'assault' : 'escort'); // D-Left -> [Z/X]
  }

  const nextPrev = {};
  for (let i = 0; i < Math.min(18, btns.length); i++) nextPrev[i] = isDown(i);
  sb._gpPrevButtons = nextPrev;
}

// ============================================================================
//  v2.7 终极试炼·万界归源之战（一阶·天工 → 二阶·道法 → 三阶·归宗）
// ============================================================================
function updateApexTrial(game, sb, dt) {
  if (!sb.apexTrial || !sb.apex || !sb.boss || sb.boss.hp <= 0 || sb.victorySeq) return;
  const ax = sb.apex;
  const boss = sb.boss;
  const f = sb.flagship;

  if (ax.companionBuffTimer > 0) ax.companionBuffTimer = Math.max(0, ax.companionBuffTimer - dt);
  if (ax.activeCutin) {
    ax.activeCutin.timer -= dt;
    if (ax.activeCutin.timer <= 0) ax.activeCutin = null;
  }

  // 一阶·天工：战略装载浮条 12 秒自动锁定（玩家也可随时手动微调后锁定）
  if (ax.stage === 1 && !ax.loadoutLocked) {
    ax.loadoutAutoLockTimer -= dt;
    if (ax.loadoutAutoLockTimer <= 0) {
      ax.loadoutLocked = true;
      syncHud(game, sb, true);
    }
  }

  const hpRatio = boss.hp / Math.max(1, boss.maxHp);

  // 触发 二阶·道法（<= 66% HP）：星主逆转宇宙法则，唤出 3 枚逆转法则晶核汲能回充！
  if (ax.stage === 1 && hpRatio <= 0.66) {
    ax.stage = 2;
    boss.phase = Math.max(boss.phase || 1, 2);
    ax.loadoutLocked = true;
    const crystalNames = ['逆转·灵盾律晶', '逆转·时空律晶', '逆转·毁灭律晶'];
    const crystalHp = Math.round(boss.maxHp * 0.095);
    ax.crystals = [];
    for (let i = 0; i < 3; i++) {
      const a = (i * TWO_PI) / 3;
      ax.crystals.push({
        index: i,
        name: crystalNames[i],
        angle: a,
        orbitR: 168,
        x: boss.x + Math.cos(a) * 168,
        y: boss.y + Math.sin(a) * 168,
        hp: crystalHp,
        maxHp: crystalHp,
        radius: 19,
        hitFlash: 0,
      });
    }
    if (!_isCoopSpaceBattle(game, sb)) sb.hitstopTimer = 0.16;
    sb.screenShake = game?.a11y?.noScreenShake ? 0 : 11;
    sb.screenFlash = game?.a11y?.reducedFlash ? 0.18 : 0.45;
    sb.screenFlashCol = '#c084fc';
    spawnShockwave(sb, boss.x, boss.y, 30, 480, '#c084fc', 0.85, 7);
    ax.activeCutin = {
      who: '[二阶] 二阶 · 道法降临',
      line: '太初归源星主逆转宇宙法则！速用 [Q/E/F] 击碎 3 枚逆转法则晶核破除虚空汲能！',
      timer: 4.0,
    };
    spawnFloatText(sb, boss.x, boss.y - 104, '[二阶] 二阶·道法：三枚逆转律晶降临！', '#e879f9', 1.8);
    game.audio?.setBossPhase?.(2);
    game.audio?.play?.('boss');
    game.audio?.play?.('lightning');
    syncHud(game, sb, true);
  }

  // 二阶·道法：更新 3 枚逆转法则晶核轨道与虚空汲能回充
  if (ax.crystals.length > 0 && !ax.crystalsBroken) {
    let alive = 0;
    for (const cr of ax.crystals) {
      if (cr.hitFlash > 0) cr.hitFlash = Math.max(0, cr.hitFlash - dt);
      cr.angle += dt * 0.72;
      cr.x = boss.x + Math.cos(cr.angle) * cr.orbitR;
      cr.y = boss.y + Math.sin(cr.angle) * cr.orbitR;
      if (cr.hp > 0) alive++;
    }
    if (alive > 0) {
      // 汲能回充：每枚晶核每秒为星主回复 0.7% 最大生命（上限锁在 68% 以下，防无限倒退回一阶）
      const capHp = boss.maxHp * 0.68;
      if (boss.hp < capHp) {
        boss.hp = Math.min(capHp, boss.hp + boss.maxHp * 0.007 * alive * dt);
      }
      if (Math.random() < dt * 16) {
        const pick = ax.crystals.find((c) => c.hp > 0);
        if (pick) {
          sb.particles.push({
            x: pick.x, y: pick.y,
            vx: (boss.x - pick.x) * 1.4, vy: (boss.y - pick.y) * 1.4,
            life: 0.4, maxLife: 0.4, sz: 3, col: '#e879f9',
          });
        }
      }
    }
  }

  // 触发 三阶·归宗（<= 33% HP）：深空星幕映现宗门残火与草庐，誓约伙伴乘星光战舟切入绝技救场！
  if (ax.stage < 3 && hpRatio <= 0.33) {
    ax.stage = 3;
    boss.phase = 3;
    ax.crystalsBroken = true;
    for (const cr of ax.crystals) cr.hp = 0;

    if (!_isCoopSpaceBattle(game, sb)) sb.hitstopTimer = 0.20;
    sb.screenShake = game?.a11y?.noScreenShake ? 0 : 12;
    sb.screenFlash = game?.a11y?.reducedFlash ? 0.18 : 0.52;
    sb.screenFlashCol = '#fde047';
    spawnShockwave(sb, f.x, f.y, 24, 620, '#fde047', 0.95, 7);
    ax.activeCutin = {
      who: '[三阶] 三阶 · 归宗 · 旧世已灭，残火长明',
      line: '最初的荒原草庐与残火映彻星穹——宗门誓约伙伴正撕裂星海驰援掌门！',
      timer: 3.6,
    };
    game.audio?.setBossPhase?.(3);
    game.audio?.play?.('gong');

    // 读取 game.stats.bonds 构筑切入救场伙伴队列（已缔结誓约伙伴悉数登场，若尚无誓约则由苏清秋与云渺代表宗门同袍响应残火）
    const bonds = game?.stats?.bonds || {};
    const rosterDefs = [
      {
        key: 'su_qingqiu', name: '苏清秋', shipName: '青莲流光剑舟', color: '#5eead4', trail: '#f9a8d4',
        oathLine: (oath) => oath === 'romance'
          ? '「夫君，城头那盏长明灯一直为你亮着——同心合剑，斩断归源！」'
          : '「掌门，城头剑舞之约未忘——生死同袍，剑破万界！」',
        fallbackLine: '「掌门！残火未灭，苏清秋率青莲剑舟为你挡下这万界星潮！」',
        skill: 'peach_swords',
      },
      {
        key: 'lin_shuang', name: '林霜', shipName: '天工苍蓝重巡', color: '#38bdf8', trail: '#fde047',
        oathLine: () => '「旧世天工星火不灭！全反应炉超载，双联轨炮贯穿星主核心！」',
        fallbackLine: '「林霜天工舰队已就位！以旧世星火轰碎虚空壁垒！」',
        skill: 'hyper_rail',
      },
      {
        key: 'yun_miao', altKey: 'taixu_fairy', name: '云渺', shipName: '太虚灵桃仙槎', color: '#f472b6', trail: '#fde047',
        oathLine: () => '「千年灵桃为证，万界因果尽归掌门剑下——太虚花雨清穹！」',
        fallbackLine: '「太虚仙子云渺应残火之召而来——花雨涤荡星幕，护佑掌门！」',
        skill: 'petal_purge',
      },
      {
        key: 'shen_wanshan', name: '沈万山', shipName: '万宝鎏金旗舰', color: '#fbbf24', trail: '#38f9d7',
        oathLine: () => '「老沈今日押上九州全部家底！万宝金舰护驾，替掌门撞开登顶路！」',
        fallbackLine: '「青云商盟全舰增援！财通诸天，助掌门一战定鼎！」',
        skill: 'gold_armada',
      },
    ];

    const getBondRec = (def) => bonds[def.key] || (def.altKey ? bonds[def.altKey] : null);
    const completedKeys = rosterDefs.filter((r) => getBondRec(r)?.completed);
    const chosen = completedKeys.length > 0 ? completedKeys : [rosterDefs[0], rosterDefs[2]];
    ax.companionQueue = chosen.map((def, idx) => {
      const bondInfo = getBondRec(def);
      const isBonded = !!bondInfo?.completed;
      const oathTag = bondInfo?.oath === 'romance' ? '[道侣] 道侣誓约' : isBonded ? '[至交] 生死至交' : '[同袍] 宗门同袍';
      return {
        ...def,
        isBonded,
        oathTag,
        line: isBonded ? def.oathLine(bondInfo.oath) : def.fallbackLine,
        delay: 0.55 + idx * 1.35,
      };
    });
    syncHud(game, sb, true);
  }

  // 三阶·归宗：残火草庐星幕渐显 + 触发誓约伙伴流光星舰切入绝技救场！
  if (ax.stage >= 3) {
    ax.emberReveal = Math.min(1, ax.emberReveal + dt * 0.45);
    // 队列触发伙伴切入
    for (let i = ax.companionQueue.length - 1; i >= 0; i--) {
      const item = ax.companionQueue[i];
      item.delay -= dt;
      if (item.delay <= 0) {
        ax.companionQueue.splice(i, 1);
        triggerApexCompanionRescue(game, sb, item);
      }
    }
    // 伴飞誓约星舰持续环绕旗舰协助打击星主
    for (const cs of ax.companionShips) {
      cs.orbitAngle += dt * 0.85;
      const gx = f.x + Math.cos(cs.orbitAngle) * 118;
      const gy = f.y + Math.sin(cs.orbitAngle) * 118;
      cs.x = lerp(cs.x, gx, dt * 3.5);
      cs.y = lerp(cs.y, gy, dt * 3.5);
      cs.angle = Math.atan2(boss.y - cs.y, boss.x - cs.x);
      cs.fireCd -= dt;
      if (cs.fireCd <= 0 && boss.hp > 0) {
        cs.fireCd = 0.72;
        const aim = cs.angle;
        sb.projectiles.push({
          team: 'ally', kind: 'alpha_laser', fromSkill: true,
          x: cs.x + Math.cos(aim) * 16, y: cs.y + Math.sin(aim) * 16,
          vx: Math.cos(aim) * 920, vy: Math.sin(aim) * 920,
          angle: aim, dmg: Math.round(92 * sb.dmgScale), life: 1.8, col: cs.color, r: 4.5,
        });
      }
      if (Math.random() < dt * 22) {
        sb.particles.push({
          x: cs.x - Math.cos(cs.angle) * 14, y: cs.y - Math.sin(cs.angle) * 14,
          vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40,
          life: 0.35, maxLife: 0.35, sz: 3, col: cs.trail,
        });
      }
    }
  }
}

function triggerApexCompanionRescue(game, sb, comp) {
  const f = sb.flagship;
  const boss = sb.boss;
  const ax = sb.apex;
  const isFirst = ax.companionShips.length === 0;

  // 回复 40% 护盾（首位登场）或 22% 护盾（后续伙伴）+ 15% 舰体应急修复
  const shRatio = isFirst ? 0.40 : 0.22;
  f.shield = Math.min(f.maxShield, f.shield + Math.round(f.maxShield * shRatio));
  f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.15));
  f.shieldFlash = 1.0;

  const entryAngle = Math.PI + (ax.companionShips.length - 1.5) * 0.65;
  const sx = clamp(f.x + Math.cos(entryAngle) * 135, 110, ARENA_W - 110);
  const sy = clamp(f.y + Math.sin(entryAngle) * 135, 110, ARENA_H - 110);

  ax.companionShips.push({
    key: comp.key,
    name: comp.name,
    shipName: comp.shipName,
    color: comp.color,
    trail: comp.trail,
    x: sx,
    y: sy,
    angle: Math.atan2(boss.y - sy, boss.x - sx),
    orbitAngle: entryAngle,
    fireCd: 0.35,
  });

  ax.activeCutin = {
    who: `${comp.oathTag} · ${comp.name}【${comp.shipName}】切入战场！`,
    line: comp.line,
    timer: 3.4,
  };

  spawnShockwave(sb, sx, sy, 16, 220, comp.color, 0.55, 5);
  spawnBurstParticles(sb, sx, sy, [comp.color, comp.trail, '#ffffff'], 34, 240);
  spawnFloatText(sb, f.x, f.y - 46, `[驰援] ${comp.name}切入救场！旗舰护盾 +${Math.round(shRatio * 100)}%！`, comp.color, 1.55);
  playSpaceSfx(game, sb, 'warp_jump', 'gong', 0.04);

  // 各伙伴专属破灭星光救场绝技！
  if (comp.skill === 'peach_swords') {
    const swDmg = Math.round(135 * sb.dmgScale * (comp.isBonded ? 1.25 : 1.0));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TWO_PI;
      sb.celestialSwords.push({
        x: sx + Math.cos(a) * 52, y: sy + Math.sin(a) * 52,
        vx: Math.cos(a) * 140, vy: Math.sin(a) * 140,
        angle: a, delay: 0.1 + (i % 6) * 0.03, life: 3.2, dmg: swDmg, pierce: 2, hitIds: new Set(),
      });
    }
    playSpaceSfx(game, sb, 'star_slash', 'sword', 0.04);
  } else if (comp.skill === 'hyper_rail') {
    const burstDmg = Math.round(boss.maxHp * (comp.isBonded ? 0.055 : 0.04));
    damageBoss(game, sb, burstDmg, Math.atan2(sy - boss.y, sx - boss.x), '#38bdf8', true);
    sb.dimCannonBeam = { x1: sx, y1: sy, x2: boss.x, y2: boss.y, timer: 0.85, maxTimer: 0.85 };
    playSpaceSfx(game, sb, 'yamato_beam', 'orbital', 0.04);
  } else if (comp.skill === 'petal_purge') {
    sb.projectiles = sb.projectiles.filter((p) => p.team === 'ally');
    ax.companionBuffTimer = 6.5;
    f.invuln = Math.max(f.invuln, 2.0);
    spawnShockwave(sb, f.x, f.y, 24, 1500, '#f472b6', 0.85, 7);
    spawnFloatText(sb, f.x, f.y - 68, '[归宗] 太虚花雨清空全屏弹幕 · 归宗仙光伤害 +35%！', '#f9a8d4', 1.6);
  } else if (comp.skill === 'gold_armada') {
    const kinds = ['cruiser', 'frigate', 'qilin_wing', 'frigate', 'interceptor', 'interceptor'];
    for (let i = 0; i < kinds.length && sb.allies.length < 56; i++) {
      const a = (i / kinds.length) * TWO_PI;
      sb.allies.push(createAlliedShip(sb, kinds[i], sx + Math.cos(a) * 60, sy + Math.sin(a) * 60, sb.allies.length + i, true));
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.atan2(boss.y - sy, boss.x - sx) + (i - 3.5) * 0.16;
      sb.projectiles.push({
        team: 'ally', kind: 'torpedo', fromSkill: true,
        x: sx, y: sy, vx: Math.cos(a) * 440, vy: Math.sin(a) * 440,
        angle: a, spd: 600, dmg: Math.round(140 * sb.dmgScale), life: 4.0, homing: true, col: '#fde047', r: 5,
      });
    }
  }
  syncHud(game, sb, true);
}

function getSpaceCritChance(sb) {
  return clamp((sb?.cosmicLaws?.effects?.critBonus || 0) + (sb?.factionMods?.critBonus || 0), 0, 0.85);
}

function rollSpaceCrit(sb, rawDmg) {
  const chance = getSpaceCritChance(sb);
  if (chance > 0 && Math.random() < chance) {
    return { dmg: Math.round(rawDmg * 1.6), isCrit: true };
  }
  return { dmg: rawDmg, isCrit: false };
}

function damageLawCrystal(game, sb, cr, rawDmg, fromSkill = false, critOpts = null) {
  if (!cr || cr.hp <= 0) return;
  const rolled = critOpts?.critRolled ? { dmg: rawDmg, isCrit: !!critOpts.isCrit } : rollSpaceCrit(sb, rawDmg);
  // 流派技能 [Q]/[E]/[F] 对逆转法则晶核造成 2.2 倍破法伤害！
  const dmg = Math.round(rolled.dmg * (fromSkill ? 2.2 : 1.0));
  cr.hp -= dmg;
  cr.hitFlash = 0.18;
  if (cr.hp <= 0) {
    cr.hp = 0;
    const boss = sb.boss;
    const ax = sb.apex;
    sb.screenShake = game?.a11y?.noScreenShake ? 0 : Math.max(sb.screenShake, 9);
    spawnShockwave(sb, cr.x, cr.y, 12, 160, '#e879f9', 0.5, 5);
    spawnBurstParticles(sb, cr.x, cr.y, ['#e879f9', '#fde047', '#38f9d7', '#ffffff'], 30, 240);
    const remain = ax.crystals.filter((c) => c.hp > 0).length;
    if (remain === 0) {
      ax.crystalsBroken = true;
      const shatterDmg = Math.round(boss.maxHp * 0.08);
      boss.shield = 0;
      boss.shieldBrokenTimer = 14.0;
      boss.hp = Math.max(1, boss.hp - shatterDmg);
      boss.hitFlash = 0.45;
      sb.screenFlash = game?.a11y?.reducedFlash ? 0.18 : 0.42;
      sb.screenFlashCol = '#38f9d7';
      spawnShockwave(sb, boss.x, boss.y, 40, 380, '#38f9d7', 0.75, 7);
      spawnFloatText(sb, boss.x, boss.y - 96, `[破晶] 三枚逆转法则晶核尽数粉碎！虚空汲能瓦解 -${shatterDmg}`, '#38f9d7', 1.85);
      playSpaceSfx(game, sb, 'supernova', 'orbital', 0.04);
    } else {
      const partDmg = Math.round(boss.maxHp * 0.035);
      boss.hp = Math.max(1, boss.hp - partDmg);
      spawnFloatText(sb, cr.x, cr.y - 26, `[破晶] 击碎【${cr.name}】！余 ${remain} 枚`, '#fde047', 1.45);
      playSfxThrottled(game, sb, 'cannon', 0.05);
    }
    syncHud(game, sb, true);
  } else if (rolled.isCrit || Math.random() < 0.35) {
    spawnFloatText(sb, cr.x, cr.y - 18, `${rolled.isCrit ? '暴击 ' : fromSkill ? '法术 ' : ''}-${dmg}`, (rolled.isCrit || fromSkill) ? '#fde047' : '#e879f9', rolled.isCrit ? 0.88 : 0.72);
  }
}

function updateDimensionalRifts(sb, dt) {
  sb.riftCd -= dt;
  const maxRifts = sb.scaleIndex >= 5 ? 4 : sb.scaleIndex >= 3 ? 3 : 2;
  if (sb.riftCd <= 0 && sb.rifts.length < maxRifts) {
    sb.riftCd = sb.scaleIndex >= 5 ? (1.8 + Math.random() * 2.2) : (3.2 + Math.random() * 3.5);
    const x0 = 0.08 + Math.random() * 0.84;
    const y0 = 0.08 + Math.random() * 0.72;
    const ang = (Math.random() - 0.5) * 1.6;
    const pts = [];
    const segs = 9;
    let cx = x0, cy = y0;
    for (let i = 0; i <= segs; i++) {
      pts.push({ x: cx, y: cy });
      cx += Math.cos(ang) * 0.026 + (Math.random() - 0.5) * 0.016;
      cy += Math.sin(ang) * 0.042 + (Math.random() - 0.5) * 0.024;
    }
    sb.rifts.push({
      pts,
      life: 1.5 + Math.random() * 1.2,
      maxLife: 2.7,
      seed: Math.random() * 100,
    });
  }
  for (let i = sb.rifts.length - 1; i >= 0; i--) {
    sb.rifts[i].life -= dt;
    if (sb.rifts[i].life <= 0) sb.rifts.splice(i, 1);
  }
}

function updateOpeningDimCannon(game, sb, dt) {
  if (sb.dimCannonPending > 0) {
    sb.dimCannonPending -= dt;
    if (sb.dimCannonPending <= 0) {
      sb.dimCannonPending = -1;
      const boss = sb.boss;
      sb.dimCannonBeam = {
        x1: boss.x - 1100,
        y1: boss.y - 720,
        x2: boss.x + 280,
        y2: boss.y + 185,
        timer: 1.35,
        maxTimer: 1.35,
      };
      // 直接粉碎敌方泰坦开局行星护盾并重创舰体与炮塔！
      boss.shield = 0;
      boss.shieldBrokenTimer = 14.0;
      const shockDmg = Math.round(boss.maxHp * 0.16);
      boss.hp = Math.max(1, boss.hp - shockDmg);
      boss.hitFlash = 0.45;
      for (const sp of boss.spires) {
        if (sp.hp > 0) {
          sp.hp = Math.max(1, sp.hp - Math.round(sp.maxHp * 0.35));
          sp.hitFlash = 0.35;
        }
      }
      sb.screenShake = Math.max(sb.screenShake, 13);
      sb.screenFlash = Math.max(sb.screenFlash, 0.45);
      sb.screenFlashCol = '#fde047';
      spawnShockwave(sb, boss.x, boss.y, 28, 360, '#fde047', 0.7, 7);
      spawnShockwave(sb, boss.x, boss.y, 18, 280, '#f43f5e', 0.55, 5);
      spawnBurstParticles(sb, boss.x, boss.y, ['#fde047', '#38bdf8', '#f43f5e', '#ffffff'], 46, 320);
      spawnFloatText(sb, boss.x, boss.y - 84, `[律令炮] 降维律令炮粉碎护盾 -${shockDmg}`, '#fde047', 1.8);
      game.audio?.play?.('orbital');
      game.audio?.play?.('gong');
      game.toast?.('[律令炮] 【降维律令炮】跨星域巨构主炮齐射！敌方泰坦行星护盾当场粉碎！', 'good');
    }
  }
  if (sb.dimCannonBeam) {
    sb.dimCannonBeam.timer -= dt;
    if (sb.dimCannonBeam.timer <= 0) sb.dimCannonBeam = null;
  }
}

function updateFlagship(game, sb, dt) {
  const f = sb.flagship;

  // DevConsole 无敌模式：锁定满血满盾
  if (game?._devGodMode) {
    f.hp = f.maxHp;
    f.shield = f.maxShield;
  }

  // 技能冷却递减（严格读取 law.effects.cdMult、巡天母舰聚变反应堆加速与天工超频矩阵遗物倍率）
  const lawEf = sb.cosmicLaws?.effects || {};
  const lawCdSpeed = (lawEf.cdMult && lawEf.cdMult > 0) ? (1 / lawEf.cdMult) : 1.0;
  const cdRate = lawCdSpeed * (sb.relicMods?.cdSpeedMult || 1.0) * (sb.orbitalShipMods?.reactorCdSpeed || 1.0);
  if (sb.doctrineSwitchCd > 0) sb.doctrineSwitchCd = Math.max(0, sb.doctrineSwitchCd - dt);
  if (sb.doctrineBarOpen && sb.doctrineAutoFoldTimer > 0) {
    sb.doctrineAutoFoldTimer -= dt;
    if (sb.doctrineAutoFoldTimer <= 0) sb.doctrineBarOpen = false;
  }
  if (f.fireCd>0 || f.helm) f.fireCd-=dt;
  if (f.dashCd > 0) f.dashCd = Math.max(0, f.dashCd - dt * cdRate);
  if (f.qCd > 0) f.qCd = Math.max(0, f.qCd - dt * cdRate);
  if (f.eCd > 0) f.eCd = Math.max(0, f.eCd - dt * cdRate);
  if (f.fCd > 0) f.fCd = Math.max(0, f.fCd - dt * cdRate);
  if (f.rCd > 0) f.rCd = Math.max(0, f.rCd - dt * cdRate);
  if (f.gCd > 0) f.gCd = Math.max(0, f.gCd - dt * cdRate);
  if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
  if (f.overchargeTimer > 0) f.overchargeTimer = Math.max(0, f.overchargeTimer - dt);
  if (f.vanguardBuff > 0) f.vanguardBuff = Math.max(0, f.vanguardBuff - dt);
  if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
  if (f.shieldFlash > 0) f.shieldFlash = Math.max(0, f.shieldFlash - dt);
  if (sb.alphaStrikeBuff > 0) sb.alphaStrikeBuff = Math.max(0, sb.alphaStrikeBuff - dt);
  if (sb.alphaLockTimer > 0) sb.alphaLockTimer = Math.max(0, sb.alphaLockTimer - dt);

  // 灵脉丰饶印遗物 + 巡天母舰生态维生舱：持续旗舰舰体纳米再生
  const totalHullRegen = (sb.relicMods?.hullRegenRate || 0) + (sb.orbitalShipMods?.hullRegenRate || 0);
  if (totalHullRegen > 0 && f.hp > 0 && f.hp < f.maxHp) {
    f.hp = Math.min(f.maxHp, f.hp + f.maxHp * totalHullRegen * dt);
  }

  // 脱战 3.2 秒后护盾高速自动再生（融合遗物、军械改造、巡天母舰护盾发生器、终极试炼护盾模组与 law.effects.shieldRegenMult）
  if (f.shieldRegenDelay > 0) {
    f.shieldRegenDelay -= dt;
  } else if (f.shield < f.maxShield) {
    const apexShRegen = sb.apex ? (1 + sb.apex.shieldModules * 0.15) : 1.0;
    const shRegenMult = (sb.relicMods?.shieldRegenMult || 1)
      * (1 + (sb.factionMods?.shieldRegenBonus || 0))
      * (sb.orbitalShipMods?.shieldRegenMult || 1)
      * (lawEf.shieldRegenMult || 1.0)
      * apexShRegen;
    f.shield = Math.min(f.maxShield, f.shield + f.maxShield * 0.14 * shRegenMult * dt);
  }

  // 【黑洞引力井】宇宙法则：泰坦产生温和引力牵引
  if (sb.cosmicLaws?.flags?.gravity_well && sb.boss && sb.boss.hp > 0) {
    const gdx = sb.boss.x - f.x;
    const gdy = sb.boss.y - f.y;
    const gd = Math.hypot(gdx, gdy);
    if (gd > 150 && gd < 1400) {
      f.vx += (gdx / gd) * 145 * dt;
      f.vy += (gdy / gd) * 145 * dt;
    }
  }

  // 联机客机「旗舰副炮与灵盾官」锁定附着于房主旗舰舰体，独立360°鼠标旋转双联重炮塔！
  const isGunnerMode = !!(sb.coop && !sb.coop.isRunHost && sb.coop.role === 'flagship_gunner');
  if (isGunnerMode && sb.coop.hostFlagship) {
    f.x = sb.coop.hostFlagship.x;
    f.y = sb.coop.hostFlagship.y;
    f.vx = sb.coop.hostFlagship.vx || 0;
    f.vy = sb.coop.hostFlagship.vy || 0;
    const aimAngle = Math.atan2(sb.mouseWorldY - f.y, sb.mouseWorldX - f.x);
    f.angle = lerpAngle(f.angle, aimAngle, 16.0 * dt);
    const holdingFire = sb.mouseDown || sb.gpFiring || (!!game.mouse?.down && !sb._mouseViaHandler);
    if (holdingFire) {
      fireFlagshipSalvo(game, sb);
    }
    updateStarBeam(game, sb, dt);
    return;
  }

  // 360° 零重力牛顿惯性推进（WASD + 手柄左摇杆无缝融合；御剑突袭机动 +30% + 巡天母舰曲率引擎 + law.effects.playerSpeedMult）
  const mobMult = (sb.bodyFlight ? 1.35 : Fleet.propulsion(f)) * (sb.doctrine === 'sword_vanguard' ? 1.30 : 1.0)
    * (sb.orbitalShipMods?.speedMult || 1.0)
    * (lawEf.playerSpeedMult || lawEf.speedMult || 1.0);
  const k = game?.keys || {};
  let ax = Number(sb.gpMoveX || 0);
  let ay = Number(sb.gpMoveY || 0);
  if (k['KeyW'] || k['ArrowUp']) ay -= 1;
  if (k['KeyS'] || k['ArrowDown']) ay += 1;
  if (k['KeyA'] || k['ArrowLeft']) ax -= 1;
  if (k['KeyD'] || k['ArrowRight']) ax += 1;
  const steering = (sb.front?Front.guideToPost:SpaceOps.guidance)(sb,Math.hypot(ax,ay)>0.05);
  if (steering) { ax=steering.x; ay=steering.y; }
  const thrustMag = Math.hypot(ax, ay);
  const thrusting = thrustMag > 0.05;
  if (thrusting) {
    const norm = thrustMag > 1 ? (1 / thrustMag) : 1;
    const accel = (f.starBeam.state === 'firing' ? 560 : 940) * mobMult;
    f.vx += ax * norm * accel * dt;
    f.vy += ay * norm * accel * dt;
  }

  // 柔和深空阻尼与最大速度上限
  const damp = Math.exp(-2.65 * dt);
  f.vx *= damp;
  f.vy *= damp;
  const maxSpd = Math.min(SpaceOps.operationSpeed(sb),(f.starBeam.state === 'firing' ? 240 : 380) * mobMult);
  const curSpd = Math.hypot(f.vx, f.vy);
  if (curSpd > maxSpd) {
    f.vx = (f.vx / curSpd) * maxSpd;
    f.vy = (f.vy / curSpd) * maxSpd;
  }

  f.x += f.vx * dt;
  f.y += f.vy * dt;

  // 柔和星域引力边界（无生硬城墙碰撞）
  const pad = 80;
  if (f.x < pad) { f.x = pad; f.vx = Math.abs(f.vx) * 0.45; }
  if (f.x > ARENA_W - pad) { f.x = ARENA_W - pad; f.vx = -Math.abs(f.vx) * 0.45; }
  if (f.y < pad) { f.y = pad; f.vy = Math.abs(f.vy) * 0.45; }
  if (f.y > ARENA_H - pad) { f.y = ARENA_H - pad; f.vy = -Math.abs(f.vy) * 0.45; }

  // 平滑舰首转向光标（主炮齐射期间具重型炮口惯性）
  const aimAngle = Math.atan2(sb.mouseWorldY - f.y, sb.mouseWorldX - f.x);
  const turnSpeed = f.starBeam.state === 'firing' ? 3.2 : f.helm?.spec.turn || 11.5;
  f.angle = lerpAngle(f.angle, aimAngle, turnSpeed * dt);

  // 推进器碧玉尾焰粒子
  if ((thrusting || curSpd > 80) && Math.random() < dt * 52) {
    const back = f.angle + Math.PI;
    const side = f.angle + Math.PI * 0.5;
    for (const sgn of [-1, 1]) {
      const tx = f.x + Math.cos(back) * 22 + Math.cos(side) * 7 * sgn;
      const ty = f.y + Math.sin(back) * 22 + Math.sin(side) * 7 * sgn;
      sb.particles.push({
        x: tx,
        y: ty,
        vx: Math.cos(back) * (120 + Math.random() * 90) + f.vx * 0.25,
        vy: Math.sin(back) * (120 + Math.random() * 90) + f.vy * 0.25,
        life: 0.26 + Math.random() * 0.14,
        maxLife: 0.4,
        sz: thrusting ? 3 : 2,
        col: Math.random() > 0.35 ? '#38f9d7' : '#a5f3fc',
      });
    }
  }

  // 持续按住左键或手柄 RT/A 开火
  const holdingFire = sb.mouseDown || sb.gpFiring || (!!game.mouse?.down && !sb._mouseViaHandler);
  const primaryActive=holdingFire && f.starBeam.state!=='firing';
  if (f.helm) {
    Fleet.trackHelm(sb,dt,primaryActive);
    // 叠加反应堆与法则时，单帧可能越过数次短冷却。松手或蓄力后不积压齐射。
    if (primaryActive) {
      for (let i=0; i<8 && f.fireCd < -1e-8; i++) fireFlagshipSalvo(game,sb);
      if (f.fireCd<0) f.fireCd=0;
    }
  } else if (primaryActive) fireFlagshipSalvo(game,sb);

  // 更新 Q 键「太初歼星主炮」状态机
  updateStarBeam(game, sb, dt);
}

function fireFlagshipSalvo(game, sb) {
  const f = sb.flagship;
  if (!f || f.fireCd>0 || f.starBeam.state==='firing' || sb.victorySeq || sb.defeatSeq) return;
  // 接入超频星云 cdMult、巡天母舰聚变堆射速加成与军械攻速加成（默认 0.12s，nebula_overcharge 下为 0.09s）
  const lawCdMult = clamp(sb.cosmicLaws?.effects?.cdMult || 1.0, 0.5, 1.5);
  const atkSpdMult = clamp((sb.factionMods?.atkSpeedMult || 1.0) * (sb.orbitalShipMods?.reactorCdSpeed || 1.0), 0.6, 3.0);
  const period=(f.helm?.spec.period || 0.12)*lawCdMult/atkSpdMult;
  f.primaryPeriod=period;
  f.fireCd = f.helm ? period+Math.min(0,f.fireCd) : Number(period.toFixed(4));
  f.shotCounter++;

  const cos = Math.cos(f.angle), sin = Math.sin(f.angle);
  const pxSide = -sin, pySide = cos;
  const bossDist = Math.hypot((sb.boss?.x || f.x) - f.x, (sb.boss?.y || f.y) - f.y);
  const vanguardMult = sb.doctrine === 'sword_vanguard'
    ? (1 + (f.vanguardBuff > 0 ? 0.42 : 0) + (bossDist < 460 ? 0.22 : 0))
    : 1.0;
  const siegeRailMult = sb.doctrine === 'siege_artillery' ? 1.20 : 1.0;
  const apexDmgMult = (sb.apex ? (1 + sb.apex.cannonModules * 0.11) : 1.0) * (sb.apex?.companionBuffTimer > 0 ? 1.35 : 1.0);
  const boltDmg = Math.round(44 * sb.dmgScale * vanguardMult * siegeRailMult * apexDmgMult);
  const boltCol = sb.doctrine === 'siege_artillery' ? '#fde047' : (f.vanguardBuff > 0 ? '#e879f9' : '#38f9d7');

  // 联机客机「旗舰副炮与灵盾官」：发射双联重型等离子/剑光炮塔射线，并上报房主权威扣血！
  const targetKind=Front.frontTarget(sb,sb.mouseWorldX,sb.mouseWorldY);
  const postAim=targetKind==='post';
  if (sb.postSupport?.lance && f.shotCounter%6===0) {
    sb.projectiles.push({team:'ally',kind:'gold_lance',fromFlagship:true,postAim,
      x:f.x+cos*15,y:f.y+sin*15,vx:cos*1400,vy:sin*1400,angle:f.angle,
      dmg:Math.round(boltDmg*2.9),life:1.16,col:'#f3d552',r:8});
  }
  if (f.helm && !sb.passenger) {
    const sound=Fleet.fireHull(sb,boltDmg,postAim,rollSpaceCrit);
    playSfxThrottled(game,sb,sound,0.14,{volume:.45});
    return;
  }
  if (sb.bodyFlight) {
    Front.fireBlades(sb,boltDmg,postAim);
    playSfxThrottled(game,sb,'sword',0.18,{volume:0.48});
    return;
  }
  const isCoopGuest = _isCoopSpaceBattle(game, sb) && !sb.coop.isRunHost;
  if (isCoopGuest && sb.coop.role === 'flagship_gunner') {
    const turretDmg = Math.round(boltDmg * 1.45);
    const tx = f.x + cos * 1150;
    const ty = f.y + sin * 1150;
    const beamCol = game.multiplayer?.color || '#fde047';
    for (const sgn of [-1, 1]) {
      const mx = f.x + cos * 14 + pxSide * 13 * sgn;
      const my = f.y + sin * 14 + pySide * 13 * sgn;
      sb.coop.remoteBeams.push({
        x1: mx, y1: my, x2: tx, y2: ty,
        col: sgn < 0 ? '#fde047' : beamCol,
        width: 5,
        life: 0.14,
        maxLife: 0.14,
      });
      sb.projectiles.push({
        team: 'ally',
        kind: 'alpha_laser',
        fromFlagship: true,
        x: mx, y: my,
        vx: cos * 1180, vy: sin * 1180,
        angle: f.angle,
        dmg: turretDmg,
        life: 1.1,
        col: '#fde047',
        r: 4.5,
      });
    }
    _emitCoopSpaceFire(game, sb, {
      fireKind: 'gunner_turret',
      x: f.x,
      y: f.y,
      angle: f.angle,
      tx: sb.mouseWorldX,
      ty: sb.mouseWorldY,
      targetKind,
      dmg: turretDmg * 2,
      color: beamCol,
    });
    playSpaceSfx(game, sb, 'plasma_laser', 'gun', 0.10, { volume: 0.45 });
    return;
  }

  // 左右舷双联磁轨青冥炮弹（接入虫洞伏击 / 势力全局暴击率，单次判定严防二次暴击）
  for (const sgn of [-1, 1]) {
    const mx = f.x + cos * 20 + pxSide * 10 * sgn;
    const my = f.y + sin * 20 + pySide * 10 * sgn;
    const spread = (Math.random() - 0.5) * 0.035;
    const a = f.angle + spread;
    const rolled = rollSpaceCrit(sb, boltDmg);
    sb.projectiles.push({
      team: 'ally',
      kind: 'railgun', postAim,
      fromFlagship: true,
      x: mx,
      y: my,
      vx: Math.cos(a) * 980,
      vy: Math.sin(a) * 980,
      angle: a,
      dmg: rolled.dmg,
      isCrit: rolled.isCrit,
      critRolled: true,
      life: 1.45,
      col: rolled.isCrit ? '#fef08a' : boltCol,
      r: rolled.isCrit ? 5 : 4,
    });
  }
  if (isCoopGuest) {
    _emitCoopSpaceFire(game, sb, {
      fireKind: 'salvo',
      x: f.x,
      y: f.y,
      angle: f.angle,
      tx: sb.mouseWorldX,
      ty: sb.mouseWorldY,
      targetKind,
      dmg: boltDmg * 2,
      color: game.multiplayer?.color || '#38f9d7',
    });
  }

  // 每 4 轮（御剑突袭每 3 轮）额外放出一对青冥归航飞剑
  const swordEvery = sb.doctrine === 'sword_vanguard' ? 3 : 4;
  if (f.shotCounter % swordEvery === 0) {
    const swBoltDmg = Math.round(
      58 * sb.dmgScale * vanguardMult * (sb.relicMods?.swordDmgMult || 1) * (sb.factionMods?.meleeMult || 1)
    );
    for (const sgn of [-1, 1]) {
      const a = f.angle + 0.38 * sgn;
      const swRolled = rollSpaceCrit(sb, swBoltDmg);
      sb.projectiles.push({
        team: 'ally',
        kind: 'sword_bolt',
        fromFlagship: true,
        x: f.x + cos * 12 + pxSide * 14 * sgn,
        y: f.y + sin * 12 + pySide * 14 * sgn,
        vx: Math.cos(a) * 520,
        vy: Math.sin(a) * 520,
        angle: a,
        spd: 680,
        dmg: swRolled.dmg,
        isCrit: swRolled.isCrit,
        critRolled: true,
        life: 2.3,
        homing: targetKind!=='intercept', mark:Front.aimedPod(sb),
        col: swRolled.isCrit ? '#ffffff' : '#fde047',
        r: swRolled.isCrit ? 5 : 4,
      });
    }
    playSfxThrottled(game, sb, 'sword', 0.16, { volume: 0.48 });
  } else {
    playSpaceSfx(game, sb, 'plasma_laser', 'gun', 0.11, { volume: 0.42 });
  }
}

function updateStarBeam(game, sb, dt) {
  const f = sb.flagship;
  const beam = f.starBeam;
  if (beam.state === 'idle') return;

  beam.angle = f.angle;
  const muzzleX = f.x + Math.cos(beam.angle) * 26;
  const muzzleY = f.y + Math.sin(beam.angle) * 26;

  if (beam.state === 'charge') {
    beam.timer -= dt;
    // 蓄力粒子向舰首主炮口疯狂坍缩聚能
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * TWO_PI;
      const dist = 36 + Math.random() * 48;
      sb.particles.push({
        x: muzzleX + Math.cos(a) * dist,
        y: muzzleY + Math.sin(a) * dist,
        vx: -Math.cos(a) * 190,
        vy: -Math.sin(a) * 190,
        life: 0.22,
        maxLife: 0.22,
        sz: 3,
        col: i % 2 === 0 ? '#fde047' : '#38f9d7',
      });
    }
    if (beam.timer <= 0) {
      beam.state = 'firing';
      beam.timer = 1.65;
      beam.tickAcc = 0;
      sb.screenShake = Math.max(sb.screenShake, 12);
      sb.screenFlash = Math.max(sb.screenFlash, 0.28);
      sb.screenFlashCol = '#fde047';
      spawnShockwave(sb, muzzleX, muzzleY, 16, 160, '#fde047', 0.36, 5);
      playSpaceSfx(game, sb, 'yamato_beam', 'orbital', 0.05);
      playSfxThrottled(game, sb, 'lightning', 0.05);
    }
    return;
  }

  if (beam.state === 'firing') {
    beam.timer -= dt;
    sb.screenShake = Math.max(sb.screenShake, 11.5);
    // 微弱后坐力
    f.vx -= Math.cos(beam.angle) * 160 * dt;
    f.vy -= Math.sin(beam.angle) * 160 * dt;

    const beamLen = 2200;
    const x2 = muzzleX + Math.cos(beam.angle) * beamLen;
    const y2 = muzzleY + Math.sin(beam.angle) * beamLen;
    const halfWidth = 30; // 48px 可视主炮 + 能量外晕判定

    beam.tickAcc += dt;
    if (beam.tickAcc >= 0.065) {
      beam.tickAcc = 0;
      const tickDmg = Math.round(
        138 * sb.dmgScale
          * (1 + (sb.factorySupply?.penBonus || 0))
          * (sb.relicMods?.beamDmgMult || 1)
          * (sb.orbitalShipMods?.lanceMult || 1)
          * (sb.factionMods?.siegeMult || 1)
          * (sb.cosmicLaws?.effects?.heavyDmgMult || 1)
          * (sb.apex ? (1 + sb.apex.cannonModules * 0.11) : 1.0)
          * (sb.apex?.companionBuffTimer > 0 ? 1.35 : 1.0)
      );

      // 终极试炼二阶·道法：歼星主炮直击逆转法则晶核（享 2.2× 破法加成！）
      if (sb.apex?.crystals?.length) {
        for (const cr of sb.apex.crystals) {
          if (cr.hp <= 0) continue;
          const hitR = halfWidth + cr.radius;
          if (pointToSegmentDistSq(cr.x, cr.y, muzzleX, muzzleY, x2, y2) <= hitR * hitR) {
            damageLawCrystal(game, sb, cr, tickDmg, true);
          }
        }
      }

      // 瞬间蒸发沿途敌方截击机/护卫舰/巡洋舰
      for (let i = sb.enemies.length - 1; i >= 0; i--) {
        const en = sb.enemies[i];
        const hitR = halfWidth + en.radius;
        if (pointToSegmentDistSq(en.x, en.y, muzzleX, muzzleY, x2, y2) <= hitR * hitR) {
          damageEnemyShip(game, sb, en, Math.round(tickDmg * 1.4), '#fde047');
          spawnBurstParticles(sb, en.x, en.y, ['#fde047', '#38f9d7', '#ffffff'], 5, 160);
        }
      }

      // 轰击双子护卫副泰坦
      if (sb.subTitan && sb.subTitan.hp > 0) {
        const st = sb.subTitan;
        const stHitR = halfWidth + (st.shield > 1 ? st.shieldRadius : st.radius);
        if (pointToSegmentDistSq(st.x, st.y, muzzleX, muzzleY, x2, y2) <= stHitR * stHitR) {
          damageSubTitan(game, sb, tickDmg, '#fde047');
        }
      }

      // 融化泰坦轨道炮塔
      const boss = sb.boss;
      if (boss.hp > 0) {
        for (const sp of boss.spires) {
          if (sp.hp <= 0) continue;
          const hitR = halfWidth + 14;
          if (pointToSegmentDistSq(sp.x, sp.y, muzzleX, muzzleY, x2, y2) <= hitR * hitR) {
            damageBossSpire(game, sb, sp, Math.round(tickDmg * 0.9), '#fde047');
          }
        }
        // 轰击泰坦主体与行星护盾
        const bossHitR = halfWidth + (boss.shield > 1 ? boss.shieldRadius : boss.radius);
        if (pointToSegmentDistSq(boss.x, boss.y, muzzleX, muzzleY, x2, y2) <= bossHitR * bossHitR) {
          damageBoss(game, sb, tickDmg, Math.atan2(muzzleY - boss.y, muzzleX - boss.x), '#fde047', true);
          spawnBurstParticles(sb, boss.x - Math.cos(beam.angle) * 58, boss.y - Math.sin(beam.angle) * 58, ['#fde047', '#38f9d7', '#ffffff'], 7, 210);
        }
      }
    }

    if (beam.timer <= 0) {
      beam.state = 'idle';
    }
  }
}

// ============================================================================
//  友军星际舰队 AI（16–36 艘战舰编队狗斗 / 绕飞 / 齐射）
// ============================================================================
function fireEscortVolley(sb, ship, aim) {
  const type = ship.payload;
  Fleet.fireRelay(sb,ship,Math.min(ship.dmg,70));
  const shots = type === 'blades' ? 8 : type === 'aegis' ? 4 : type === 'pulse' || type === 'torpedo' ? 2 : 1;
  const homing = ['blades', 'torpedo', 'aegis'].includes(type);
  const speed = ({ pulse: 820, drill: 660, lance: 1160, blades: 640, torpedo: 450, aegis: 540 })[type];
  const kind = ({ pulse: 'sword_laser', drill: 'plasma', lance: 'gold_lance', blades: 'sword_laser', torpedo: 'torpedo', aegis: 'plasma' })[type];
  if (type === 'aegis') {
    for (const ally of [sb.flagship, ...sb.allies]) {
      if (Math.hypot(ally.x - ship.x, ally.y - ship.y) > 320 || ally.shield >= ally.maxShield) continue;
      ally.shield = Math.min(ally.maxShield, ally.shield + 18);
      ally.shieldFlash = 0.4;
    }
    spawnShockwave(sb, ship.x, ship.y, 15, 106, ship.customColor, 0.45, 1.4);
  }
  for (let i = 0; i < shots; i++) {
    const offset = i - (shots - 1) / 2;
    const a = aim + (homing ? offset * 0.35 : 0);
    const side = type === 'pulse' ? offset * 12 : 0;
    const boost = type === 'lance' || type === 'torpedo' ? sb.cosmicLaws?.effects?.heavyDmgMult || 1 : 1;
    sb.projectiles.push({
      team: 'ally', kind, sourceShip: ship.shipId, art:type==='blades'?null:type==='aegis'?'echo':type,
      x: ship.x + Math.cos(a) * 18 - Math.sin(aim) * side, y: ship.y + Math.sin(a) * 18 + Math.cos(aim) * side,
      vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, spd: speed, angle: a, homing,
      dmg: Math.max(1, Math.round(ship.dmg * boost / shots)), life: homing ? 2.9 : 1.25,
      col: ship.customColor, r: type === 'lance' ? 8 : type === 'torpedo' ? 5 : 3,
    });
  }
}

function updateAlliedFleet(game, sb, dt) {
  const f = sb.flagship;
  const boss = sb.boss;

  // 若战损过半，周期从我方母港曲率跃迁增援战舰（航母蜂群更快且增派截击机群！）
  sb.reinforceCd -= dt;
  const isSwarm = sb.doctrine === 'carrier_swarm';
  let inService = 0;
  if (sb.reinforceCd <= 0) for (const ally of sb.allies) if (!ally.isPlayerBuiltShip) inService++;
  if (sb.reinforceCd <= 0 && inService < Math.ceil(sb.desiredAllies * 0.68)) {
    sb.reinforceCd = isSwarm ? 7.5 : 10.5;
    const kinds = isSwarm ? ['interceptor', 'interceptor', 'interceptor', 'frigate'] : ['interceptor', 'frigate', 'cruiser'];
    for (let i = 0; i < Math.min(kinds.length, sb.desiredAllies - inService); i++) {
      const rx = clamp(f.x - 190 + (Math.random() - 0.5) * 140, 100, ARENA_W - 100);
      const ry = clamp(f.y + (Math.random() - 0.5) * 260, 100, ARENA_H - 100);
      sb.allies.push(createAlliedShip(sb, kinds[i], rx, ry, sb.allies.length + i));
      spawnShockwave(sb, rx, ry, 8, 52, '#38f9d7', 0.35, 2);
    }
  }

  for (let i = sb.allies.length - 1; i >= 0; i--) {
    const ship = sb.allies[i];
    if (ship.hitFlash > 0) ship.hitFlash = Math.max(0, ship.hitFlash - dt);
    if (ship.alphaFlash > 0) ship.alphaFlash = Math.max(0, ship.alphaFlash - dt);
    if (ship.shield < ship.maxShield) {
      ship.shield = Math.min(ship.maxShield, ship.shield + ship.maxShield * 0.05 * dt);
    }

    // 选择交战目标
    let target = null;
    let bestScore = Infinity;
    const preferEscort = sb.fleetOrder === 'escort' || ship.kind === 'qilin_wing';

    for (const en of sb.enemies) {
      const d = Math.hypot(en.x - ship.x, en.y - ship.y);
      const dFlag = Math.hypot(en.x - f.x, en.y - f.y);
      const score = preferEscort ? (d * 0.6 + dFlag * 0.9) : d;
      if (score < bestScore) {
        bestScore = score;
        target = en;
      }
    }

    // 突击阵型下，战列舰与驱逐舰优先锁定副泰坦/敌方炮塔/泰坦主体
    if (sb.subTitan && sb.subTitan.hp > 0 && (!target || (sb.fleetOrder === 'assault' && bestScore > 340))) {
      target = sb.subTitan;
    } else if (boss.hp > 0 && (!target || (sb.fleetOrder === 'assault' && (ship.kind === 'cruiser' || ship.kind === 'frigate' || bestScore > 460)))) {
      const liveSpire = boss.spires.find((sp) => sp.hp > 0);
      target = liveSpire || boss;
    }

    if (!target && ship.payload === 'drill' && sb.asteroids?.length) {
      let best = ship.range;
      for (const rock of sb.asteroids) {
        const dist = Math.hypot(rock.x - ship.x, rock.y - ship.y);
        if (dist < best) { target = rock; best = dist; }
      }
    }
    // 计算理想飞行航点
    let goalX, goalY;
    if (sb.fleetOrder === 'escort') {
      const orbitA = sb.elapsed * 0.65 * ship.orbitDir + ship.orbitPhase;
      const r = ship.kind === 'qilin_wing' ? 95 : ship.kind === 'cruiser' ? 165 : 135;
      goalX = f.x + Math.cos(orbitA) * r;
      goalY = f.y + Math.sin(orbitA) * r;
    } else if (target) {
      const desiredDist = ship.kind === 'cruiser' ? 390 : ship.kind === 'frigate' ? 300 : 210;
      const angFromT = Math.atan2(ship.y - target.y, ship.x - target.x) + ship.orbitDir * 0.72;
      goalX = target.x + Math.cos(angFromT) * desiredDist;
      goalY = target.y + Math.sin(angFromT) * desiredDist;
    } else {
      goalX = f.x + 120;
      goalY = f.y;
    }

    const desiredAngle = Math.atan2(goalY - ship.y, goalX - ship.x);
    ship.angle = lerpAngle(ship.angle, desiredAngle, ship.turn * dt);

    const spdMult = sb.alphaStrikeBuff > 0 ? 1.42 : 1.0;
    const thrust = ship.spd * spdMult;
    ship.vx = lerp(ship.vx, Math.cos(ship.angle) * thrust, dt * 3.6);
    ship.vy = lerp(ship.vy, Math.sin(ship.angle) * thrust, dt * 3.6);

    ship.x = clamp(ship.x + ship.vx * dt, 70, ARENA_W - 70);
    ship.y = clamp(ship.y + ship.vy * dt, 70, ARENA_H - 70);

    // 轻微推进尾迹（截击机和麒麟僚机）
    if ((ship.kind === 'interceptor' || ship.kind === 'qilin_wing') && Math.random() < dt * 14) {
      sb.particles.push({
        x: ship.x - Math.cos(ship.angle) * 10,
        y: ship.y - Math.sin(ship.angle) * 10,
        vx: -ship.vx * 0.25,
        vy: -ship.vy * 0.25,
        life: 0.2,
        maxLife: 0.2,
        sz: 2,
        col: ship.kind === 'qilin_wing' ? '#fde047' : '#38f9d7',
      });
    }

    // 友舰自动开火（融合航母蜂群双发连射、重炮破盾三联鱼雷与天工超频遗物）
    const swarmBonus = (sb.doctrine === 'carrier_swarm' && (ship.kind === 'interceptor' || ship.kind === 'qilin_wing')) ? 1.25 : 1.0;
    const rateMult = (sb.alphaStrikeBuff > 0 ? 1.5 : 1.0) * swarmBonus * (sb.relicMods?.allyFireRateMult || 1.0);
    ship.fireCd -= dt * rateMult;
    if (ship.fireCd <= 0 && target) {
      const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
      if (dist <= ship.range + (target.radius || 20)) {
        ship.fireCd = ship.baseFireCd * (0.85 + Math.random() * 0.3);
        const aim = Math.atan2(target.y - ship.y, target.x - ship.x);

        if (ship.payload) {
          fireEscortVolley(sb, ship, aim);
        } else if (ship.kind === 'interceptor') {
          if (sb.doctrine === 'carrier_swarm') {
            for (const spread of [-0.07, 0.07]) {
              const a = aim + spread;
              sb.projectiles.push({
                team: 'ally', kind: 'sword_laser',
                x: ship.x + Math.cos(a) * 10, y: ship.y + Math.sin(a) * 10,
                vx: Math.cos(a) * 780, vy: Math.sin(a) * 780,
                angle: a, dmg: Math.round(ship.dmg * 0.72), life: 1.2, col: '#5eead4', r: 3,
              });
            }
          } else {
            sb.projectiles.push({
              team: 'ally', kind: 'sword_laser',
              x: ship.x + Math.cos(aim) * 10, y: ship.y + Math.sin(aim) * 10,
              vx: Math.cos(aim) * 760, vy: Math.sin(aim) * 760,
              angle: aim, dmg: ship.dmg, life: 1.2, col: '#5eead4', r: 3,
            });
          }
        } else if (ship.kind === 'frigate') {
          const sx = -Math.sin(aim) * 6, sy = Math.cos(aim) * 6;
          for (const sgn of [-1, 1]) {
            sb.projectiles.push({
              team: 'ally', kind: 'plasma',
              x: ship.x + Math.cos(aim) * 12 + sx * sgn,
              y: ship.y + Math.sin(aim) * 12 + sy * sgn,
              vx: Math.cos(aim) * 690, vy: Math.sin(aim) * 690,
              angle: aim, dmg: Math.round(ship.dmg * 0.65), life: 1.4, col: '#38bdf8', r: 3.5,
            });
          }
        } else if (ship.kind === 'cruiser') {
          const spreads = sb.doctrine === 'siege_artillery' ? [-0.28, 0, 0.28] : [-0.24, 0.24];
          const heavyMult = sb.cosmicLaws?.effects?.heavyDmgMult || 1;
          for (const spA of spreads) {
            const a = aim + spA;
            sb.projectiles.push({
              team: 'ally', kind: 'torpedo',
              x: ship.x + Math.cos(a) * 14, y: ship.y + Math.sin(a) * 14,
              vx: Math.cos(a) * 320, vy: Math.sin(a) * 320,
              angle: a, spd: 460, dmg: Math.round(ship.dmg * heavyMult), life: 3.4, homing: true, col: '#f59e0b', r: 4.5,
            });
          }
        } else if (ship.kind === 'qilin_wing') {
          sb.projectiles.push({
            team: 'ally', kind: 'gold_lance',
            x: ship.x + Math.cos(aim) * 14, y: ship.y + Math.sin(aim) * 14,
            vx: Math.cos(aim) * 840, vy: Math.sin(aim) * 840,
            angle: aim, dmg: ship.dmg, life: 1.35, col: '#fde047', r: 4,
          });
        }
      }
    }
  }
}

// ============================================================================
//  敌方空间虫洞跃迁 & 护航星舰 AI
// ============================================================================
function updateWormholes(game, sb, dt) {
  for (let i = sb.wormholes.length - 1; i >= 0; i--) {
    const wh = sb.wormholes[i];
    wh.timer -= dt;
    wh.rot += dt * (wh.team === 'ally' ? -5.4 : 4.2);
    if (wh.timer <= 0 && !wh.spawned) {
      wh.spawned = true;
      if (wh.team === 'ally') {
        const cap = 56;
        for (let k = 0; k < wh.wave.length && sb.allies.length < cap; k++) {
          const a = (k / Math.max(1, wh.wave.length)) * TWO_PI;
          sb.allies.push(createAlliedShip(sb, wh.wave[k], wh.x + Math.cos(a) * 44, wh.y + Math.sin(a) * 44, sb.allies.length + k, !!wh.elite));
        }
        spawnShockwave(sb, wh.x, wh.y, 16, 150, '#38bdf8', 0.45, 5);
        spawnShockwave(sb, wh.x, wh.y, 12, 115, '#fde047', 0.38, 3);
        spawnBurstParticles(sb, wh.x, wh.y, ['#38bdf8', '#fde047', '#38f9d7', '#ffffff'], 28, 220);
      } else {
        const cap = sb.cosmicLaws?.flags?.wormhole_ambush ? 28 : 24;
        for (let k = 0; k < wh.wave.length && sb.enemies.length < cap; k++) {
          const a = (k / wh.wave.length) * TWO_PI;
          const en = createEnemyShip(sb, wh.wave[k], wh.x + Math.cos(a) * 36, wh.y + Math.sin(a) * 36);
          en.fromWormhole = true;
          sb.enemies.push(en);
        }
        spawnShockwave(sb, wh.x, wh.y, 14, 110, '#c084fc', 0.45, 4);
        spawnBurstParticles(sb, wh.x, wh.y, ['#c084fc', '#f43f5e', '#ffffff'], 18, 180);
        playSfxThrottled(game, sb, 'magic', 0.1);
      }
    }
    const linger = wh.team === 'ally' ? -0.9 : -0.45;
    if (wh.timer <= linger) {
      sb.wormholes.splice(i, 1);
    }
  }
}

function updateEnemyFleet(game, sb, dt) {
  const f = sb.flagship;

  for (let i = sb.enemies.length - 1; i >= 0; i--) {
    const en = sb.enemies[i];
    if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);

    // 选择交战目标（优先附近友舰或旗舰）
    let target = f;
    let bestD = Math.hypot(f.x - en.x, f.y - en.y) * 0.92;
    for (const al of sb.allies) {
      const d = Math.hypot(al.x - en.x, al.y - en.y);
      if (d < bestD) {
        bestD = d;
        target = al;
      }
    }

    if (en.convoyRaider) target=SpaceOps.courierTarget(sb) || target;
    const desiredDist = en.kind === 'cruiser' ? 350 : en.kind === 'corvette' ? 290 : 210;
    const angFromT = Math.atan2(en.y - target.y, en.x - target.x) + en.orbitDir * 0.65;
    const gx = target.x + Math.cos(angFromT) * desiredDist;
    const gy = target.y + Math.sin(angFromT) * desiredDist;

    en.angle = lerpAngle(en.angle, Math.atan2(gy - en.y, gx - en.x), en.turn * dt);
    en.vx = lerp(en.vx, Math.cos(en.angle) * en.spd, dt * 3.0);
    en.vy = lerp(en.vy, Math.sin(en.angle) * en.spd, dt * 3.0);
    en.x = clamp(en.x + en.vx * dt, 70, ARENA_W - 70);
    en.y = clamp(en.y + en.vy * dt, 70, ARENA_H - 70);

    en.fireCd -= dt;
    if (en.fireCd <= 0) {
      const d = Math.hypot(target.x - en.x, target.y - en.y);
      if (d <= en.range + 40) {
        en.fireCd = en.baseFireCd * (0.85 + Math.random() * 0.35);
        const aim = Math.atan2(target.y - en.y, target.x - en.x);
        if (en.kind === 'fighter') {
          sb.projectiles.push({
            team: 'enemy', kind: 'e_laser',
            x: en.x + Math.cos(aim) * 10, y: en.y + Math.sin(aim) * 10,
            vx: Math.cos(aim) * 460, vy: Math.sin(aim) * 460,
            angle: aim, dmg: en.dmg, life: 2.0, col: sb.theme.enemyAccent, r: 3.5,
          });
        } else if (en.kind === 'corvette') {
          for (const sgn of [-1, 1]) {
            const a = aim + 0.16 * sgn;
            sb.projectiles.push({
              team: 'enemy', kind: 'e_orb',
              x: en.x + Math.cos(a) * 12, y: en.y + Math.sin(a) * 12,
              vx: Math.cos(a) * 355, vy: Math.sin(a) * 355,
              angle: a, dmg: en.dmg, life: 2.5, col: '#f43f5e', r: 4.5,
            });
          }
        } else {
          // 重型巡洋舰三联扇形暗物质炮
          for (let k = -1; k <= 1; k++) {
            const a = aim + k * 0.18;
            sb.projectiles.push({
              team: 'enemy', kind: 'e_plasma',
              x: en.x + Math.cos(a) * 16, y: en.y + Math.sin(a) * 16,
              vx: Math.cos(a) * 390, vy: Math.sin(a) * 390,
              angle: a, dmg: en.dmg, life: 2.6, col: '#e879f9', r: 5,
            });
          }
        }
      }
    }
  }
}

// ============================================================================
//  巨型轨道戴森泰坦 Boss 逻辑（6座可破坏炮塔 + 行星护盾 + 弹幕 + 绯红死光 + 虫洞）
// ============================================================================
function updateBoss(game, sb, dt) {
  const boss = sb.boss;
  const f = sb.flagship;
  if (!boss || boss.hp <= 0) return;

  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.shieldFlash > 0) boss.shieldFlash = Math.max(0, boss.shieldFlash - dt);

  // P1-12: 常规太空泰坦 Boss 阶段演进（二阶段 <=55% / 三阶段 <=25%），同步显式驱动 audio.setBossPhase(2|3)
  if (!sb.apexTrial) {
    if (boss.phase < 2 && boss.hp <= boss.maxHp * 0.55) {
      boss.phase = 2;
      sb.screenShake = game?.a11y?.noScreenShake ? 0 : Math.max(sb.screenShake, 10);
      spawnShockwave(sb, boss.x, boss.y, 40, 420, '#f43f5e', 0.75, 6);
      spawnFloatText(sb, boss.x, boss.y - 92, '[狂暴] 泰坦核心超载 · 二阶段狂暴！', '#fda4af', 1.6);
      game.audio?.setBossPhase?.(2);
      game.audio?.play?.('boss');
    }
    if (boss.phase < 3 && boss.hp <= boss.maxHp * 0.25) {
      boss.phase = 3;
      sb.screenShake = game?.a11y?.noScreenShake ? 0 : Math.max(sb.screenShake, 12);
      spawnShockwave(sb, boss.x, boss.y, 48, 520, '#fde047', 0.85, 7);
      spawnFloatText(sb, boss.x, boss.y - 108, '[终焉] 泰坦终焉临界 · 三阶段决战！', '#fde047', 1.75);
      game.audio?.setBossPhase?.(3);
      game.audio?.play?.('boss');
    }
  } else if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.55) {
    boss.phase = 2;
    sb.screenShake = game?.a11y?.noScreenShake ? 0 : Math.max(sb.screenShake, 10);
    spawnShockwave(sb, boss.x, boss.y, 40, 420, '#f43f5e', 0.75, 6);
    spawnFloatText(sb, boss.x, boss.y - 92, '[狂暴] 泰坦核心超载 · 二阶段狂暴！', '#fda4af', 1.6);
  }

  // 泰坦缓慢在星域中威严巡航悬浮
  const hoverX = boss.anchorX + Math.sin(sb.elapsed * 0.28) * 130;
  const hoverY = boss.anchorY + Math.cos(sb.elapsed * 0.42) * 190;
  boss.x = lerp(boss.x, hoverX, dt * 0.7);
  boss.y = lerp(boss.y, hoverY, dt * 0.7);
  boss.rot += dt * (boss.phase >= 2 ? 0.24 : 0.15);
  boss.shieldRot -= dt * 0.62;

  // 行星能量护盾缓慢再生（被击碎后有 12 秒虚弱空窗，且剩余炮塔越少再生越慢）
  const liveSpires = boss.spires.filter((sp) => sp.hp > 0).length;
  if (boss.shieldBrokenTimer > 0) {
    boss.shieldBrokenTimer = Math.max(0, boss.shieldBrokenTimer - dt);
  } else if (boss.shield < boss.maxShield) {
    const regenFactor = 0.014 + (liveSpires / 6) * 0.024;
    boss.shield = Math.min(boss.maxShield, boss.shield + boss.maxShield * regenFactor * dt);
  }

  // 更新 6 座可破坏轨道武器炮塔
  for (const sp of boss.spires) {
    const worldAng = sp.baseAngle + boss.rot;
    sp.x = boss.x + Math.cos(worldAng) * 54;
    sp.y = boss.y + Math.sin(worldAng) * 54;
    if (sp.hitFlash > 0) sp.hitFlash = Math.max(0, sp.hitFlash - dt);
    if (sp.chargeGlow > 0) sp.chargeGlow = Math.max(0, sp.chargeGlow - dt * 2.5);
    if (sp.hp <= 0) {
      // 已摧毁炮塔持续冒出焦烟火花
      if (Math.random() < dt * 6) {
        sb.particles.push({
          x: sp.x + (Math.random() - 0.5) * 8,
          y: sp.y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 35,
          vy: (Math.random() - 0.5) * 35,
          life: 0.45, maxLife: 0.45, sz: 2,
          col: Math.random() > 0.4 ? '#f97316' : '#57534e',
        });
      }
      continue;
    }

    sp.aimAngle = Math.atan2(f.y - sp.y, f.x - sp.x);
    sp.fireCd -= dt * (boss.phase >= 2 ? 1.25 : 1.0);
    if (sp.fireCd <= 0) {
      sp.fireCd = sp.kind === 'plasma' ? (2.3 + Math.random() * 0.7) : (3.1 + Math.random() * 0.9);
      sp.chargeGlow = 1.0;
      const distF = Math.hypot(f.x - sp.x, f.y - sp.y);
      if (distF < 1350) {
        const enemyDmgMult = sb.cosmicLaws?.effects?.enemyDmgMult || 1.0;
        const dmg = Math.round((sp.kind === 'plasma' ? 28 : 38) * (1 + (sb.scaleIndex - 2) * 0.24) * enemyDmgMult);
        if (sp.kind === 'plasma') {
          for (const spread of [-0.14, 0, 0.14]) {
            const a = sp.aimAngle + spread;
            sb.projectiles.push({
              team: 'enemy', kind: 'e_orb',
              x: sp.x + Math.cos(a) * 14, y: sp.y + Math.sin(a) * 14,
              vx: Math.cos(a) * 330, vy: Math.sin(a) * 330,
              angle: a, dmg, life: 3.4, col: '#fb7185', r: 5,
            });
          }
        } else {
          // 虚空追踪飞弹（转弯速度温和，易机动摆脱）
          sb.projectiles.push({
            team: 'enemy', kind: 'e_missile',
            x: sp.x + Math.cos(sp.aimAngle) * 14, y: sp.y + Math.sin(sp.aimAngle) * 14,
            vx: Math.cos(sp.aimAngle) * 260, vy: Math.sin(sp.aimAngle) * 260,
            angle: sp.aimAngle, spd: 310, dmg, life: 4.0, homing: true, col: '#c084fc', r: 5.5,
          });
        }
      }
    }
  }

  // 螺旋弹幕等离子环（留有可穿行间隙，极具弹幕美感）
  boss.ringCd -= dt;
  if (boss.ringCd <= 0) {
    boss.ringCd = boss.phase >= 2 ? 3.2 : 4.4;
    boss.ringSpiralOffset += 0.38;
    const count = (boss.phase >= 2 ? 16 : 12) + Math.floor(liveSpires * 0.8);
    const dmg = Math.round(24 * (1 + (sb.scaleIndex - 2) * 0.22) * (sb.cosmicLaws?.effects?.enemyDmgMult || 1.0));
    for (let i = 0; i < count; i++) {
      // 保留一对导航缺口方便走位
      if (i % 7 === 0) continue;
      const a = boss.ringSpiralOffset + (i / count) * TWO_PI;
      sb.projectiles.push({
        team: 'enemy', kind: 'e_ring',
        x: boss.x + Math.cos(a) * 62,
        y: boss.y + Math.sin(a) * 62,
        vx: Math.cos(a) * 245,
        vy: Math.sin(a) * 245,
        angle: a, dmg, life: 4.5,
        col: i % 2 === 0 ? '#f43f5e' : '#c084fc',
        r: 5.5,
      });
    }
    spawnShockwave(sb, boss.x, boss.y, 45, 130, '#f43f5e', 0.35, 3);
    playSfxThrottled(game, sb, 'magic', 0.25, { volume: 0.55 });
  }

  // 周期性开启空间跃迁虫洞召唤敌方护航编队（严格读取 law.effects.wormholeRateMult）
  const whRateMult = sb.cosmicLaws?.effects?.wormholeRateMult || 1.0;
  const ambushLaw = whRateMult > 1.01 || !!sb.cosmicLaws?.flags?.wormhole_ambush;
  boss.wormholeCd -= dt * whRateMult;
  const maxEnemyWh = ambushLaw ? 3 : 2;
  const activeEnemyWh = sb.wormholes.filter((w) => w.team !== 'ally').length;
  if (boss.wormholeCd <= 0 && sb.enemies.length < (ambushLaw ? 24 : 18) && activeEnemyWh < maxEnemyWh) {
    boss.wormholeCd = boss.phase >= 2 ? 13.5 : 17.5;
    const side = Math.random() > 0.5 ? 1 : -1;
    const anchorX = ambushLaw ? lerp(boss.x, f.x, 0.48) : boss.x;
    const wx = clamp(anchorX + (Math.random() - 0.5) * 420, 260, ARENA_W - 260);
    const wy = clamp(boss.y + side * (250 + Math.random() * 140), 220, ARENA_H - 220);
    sb.wormholes.push({
      team: 'enemy',
      x: wx,
      y: wy,
      timer: ambushLaw ? 1.35 : 1.8,
      maxTimer: ambushLaw ? 1.35 : 1.8,
      rot: 0,
      spawned: false,
      wave: boss.phase >= 2
        ? ['fighter', 'fighter', 'corvette', 'cruiser']
        : ['fighter', 'fighter', 'fighter', 'corvette'],
    });
    spawnFloatText(sb, wx, wy - 44, ambushLaw ? '[虫洞] 虫洞伏击！敌方侧翼奇袭！' : '[虫洞] 空间跃迁虫洞开启！', '#c084fc', 1.4);
    playSfxThrottled(game, sb, 'warn', 0.25);
  }

  // 戏剧化绯红歼灭死光横扫（1.2秒红线预警 → 2.1秒宽幅横扫激光！）
  const dr = boss.deathRay;
  if (dr.state === 'idle') {
    dr.cd -= dt;
    if (dr.cd <= 0) {
      dr.state = 'telegraph';
      dr.timer = 1.20;
      const toFlag = Math.atan2(f.y - boss.y, f.x - boss.x);
      dr.sweepDir = Math.random() > 0.5 ? 1 : -1;
      // 预警线落在旗舰侧翼 44° 处，随后朝旗舰方向横扫
      dr.angle = toFlag - dr.sweepDir * 0.76;
      dr.sweepRate = boss.phase >= 2 ? 0.92 : 0.76;
      playSfxThrottled(game, sb, 'warn', 0.1);
      spawnFloatText(sb, boss.x, boss.y - 84, '[警报] 绯红死光充能预警！', '#fda4af', 1.35);
    }
  } else if (dr.state === 'telegraph') {
    dr.timer -= dt;
    if (Math.random() < dt * 36) {
      const a = Math.random() * TWO_PI;
      sb.particles.push({
        x: boss.x + Math.cos(a) * 58,
        y: boss.y + Math.sin(a) * 58,
        vx: -Math.cos(a) * 140,
        vy: -Math.sin(a) * 140,
        life: 0.28, maxLife: 0.28, sz: 3, col: '#f43f5e',
      });
    }
    if (dr.timer <= 0) {
      dr.state = 'firing';
      dr.timer = 2.15;
      dr.tickAcc = 0;
      sb.screenShake = Math.max(sb.screenShake, 8);
      playSfxThrottled(game, sb, 'orbital', 0.1);
    }
  } else if (dr.state === 'firing') {
    dr.timer -= dt;
    dr.angle += dr.sweepDir * dr.sweepRate * dt;
    sb.screenShake = Math.max(sb.screenShake, 4.5);

    const rayLen = 2100;
    const x2 = boss.x + Math.cos(dr.angle) * rayLen;
    const y2 = boss.y + Math.sin(dr.angle) * rayLen;

    dr.tickAcc += dt;
    if (dr.tickAcc >= 0.08) {
      dr.tickAcc = 0;
      // 命中玩家旗舰（右键曲率瞬移的无敌帧可直接穿越！）
      const flagR = 20 + f.radius;
      const rayEnemyDmg = sb.cosmicLaws?.effects?.enemyDmgMult || 1.0;
      if (pointToSegmentDistSq(f.x, f.y, boss.x, boss.y, x2, y2) <= flagR * flagR) {
        damageFlagship(game, sb, Math.round(52 * (1 + (sb.scaleIndex - 2) * 0.22) * rayEnemyDmg));
      }
      // 命中友军战舰
      for (let i = sb.allies.length - 1; i >= 0; i--) {
        const al = sb.allies[i];
        const ar = 18 + al.radius;
        if (pointToSegmentDistSq(al.x, al.y, boss.x, boss.y, x2, y2) <= ar * ar) {
          damageAlliedShip(sb, al, Math.round(36 * (1 + (sb.scaleIndex - 2) * 0.2) * rayEnemyDmg));
        }
      }
    }

    if (dr.timer <= 0) {
      dr.state = 'idle';
      dr.cd = boss.phase >= 2 ? 6.8 : 9.2;
    }
  }
}

// 【双子泰坦】法则护卫副泰坦逻辑
function updateSubTitan(game, sb, dt) {
  const st = sb.subTitan;
  const boss = sb.boss;
  const f = sb.flagship;
  if (!st || st.hp <= 0 || !boss || boss.hp <= 0) return;

  if (st.hitFlash > 0) st.hitFlash = Math.max(0, st.hitFlash - dt);
  if (st.shieldFlash > 0) st.shieldFlash = Math.max(0, st.shieldFlash - dt);

  st.orbitAngle += dt * 0.42;
  st.rot -= dt * 0.28;
  const tx = boss.x + Math.cos(st.orbitAngle) * 235;
  const ty = boss.y + Math.sin(st.orbitAngle) * 215;
  st.x = lerp(st.x, clamp(tx, 180, ARENA_W - 180), dt * 1.8);
  st.y = lerp(st.y, clamp(ty, 180, ARENA_H - 180), dt * 1.8);

  if (st.shield > 0 && st.shield < st.maxShield) {
    st.shield = Math.min(st.maxShield, st.shield + st.maxShield * 0.015 * dt);
  }

  for (const sp of st.spires) {
    const wa = sp.baseAngle + st.rot;
    sp.x = st.x + Math.cos(wa) * 36;
    sp.y = st.y + Math.sin(wa) * 36;
    if (sp.hp <= 0) continue;
    sp.aimAngle = Math.atan2(f.y - sp.y, f.x - sp.x);
    sp.fireCd -= dt;
    if (sp.fireCd <= 0) {
      sp.fireCd = 2.6 + Math.random() * 0.8;
      if (Math.hypot(f.x - sp.x, f.y - sp.y) < 1250) {
        const dmg = Math.round(24 * (1 + (sb.scaleIndex - 2) * 0.22));
        for (const spread of [-0.11, 0.11]) {
          const a = sp.aimAngle + spread;
          sb.projectiles.push({
            team: 'enemy', kind: 'e_orb',
            x: sp.x + Math.cos(a) * 10, y: sp.y + Math.sin(a) * 10,
            vx: Math.cos(a) * 320, vy: Math.sin(a) * 320,
            angle: a, dmg, life: 3.1, col: '#e879f9', r: 4.5,
          });
        }
      }
    }
  }

  st.ringCd -= dt;
  if (st.ringCd <= 0) {
    st.ringCd = 5.4;
    const count = 10;
    const dmg = Math.round(22 * (1 + (sb.scaleIndex - 2) * 0.2));
    for (let i = 0; i < count; i++) {
      const a = st.rot + (i / count) * TWO_PI;
      sb.projectiles.push({
        team: 'enemy', kind: 'e_ring',
        x: st.x + Math.cos(a) * 42, y: st.y + Math.sin(a) * 42,
        vx: Math.cos(a) * 235, vy: Math.sin(a) * 235,
        angle: a, dmg, life: 3.8, col: '#fbbf24', r: 4.5,
      });
    }
  }
}

function damageSubTitan(game, sb, rawDmg, col = '#fde047', critOpts = null) {
  const st = sb.subTitan;
  if (!st || st.hp <= 0) return;
  const rolled = critOpts?.critRolled ? { dmg: rawDmg, isCrit: !!critOpts.isCrit } : rollSpaceCrit(sb, rawDmg);
  const siegeMult = (sb.doctrine === 'siege_artillery' ? 1.40 : 1.0) * (sb.factionMods?.siegeMult || 1.0);
  if (st.shield > 1) {
    const shDmg = Math.round(rolled.dmg * siegeMult);
    st.shield = Math.max(0, st.shield - shDmg);
    st.shieldFlash = 0.45;
    if (rolled.isCrit) spawnFloatText(sb, st.x, st.y - 38, `[盾暴]-${shDmg}`, '#fde047', 0.85);
    if (st.shield <= 0) {
      spawnShockwave(sb, st.x, st.y, 44, 150, '#38bdf8', 0.42, 4);
      spawnFloatText(sb, st.x, st.y - 54, '[破盾] 副泰坦护盾击碎！', '#67e8f9', 1.2);
    }
    return;
  }
  const dmg = Math.round(rolled.dmg * (sb.factionMods?.siegeMult || 1.0));
  st.hp -= dmg;
  st.hitFlash = 0.16;
  applyFactionLifesteal(sb, dmg);
  if (st.hp <= 0) {
    st.hp = 0;
    for (const sp of st.spires) sp.hp = 0;
    sb.screenShake = Math.max(sb.screenShake, 11);
    spawnShockwave(sb, st.x, st.y, 20, 320, '#fde047', 0.72, 7);
    spawnShockwave(sb, st.x, st.y, 14, 240, '#c084fc', 0.58, 5);
    spawnBurstParticles(sb, st.x, st.y, ['#fde047', '#c084fc', '#f43f5e', '#ffffff'], 46, 310);
    spawnShipDebris(sb, st.x, st.y, 26, '#fde047');
    // 副泰坦陨落引发连锁震荡：直接崩解主泰坦护盾并重创 12% 舰体！
    if (sb.boss && sb.boss.hp > 0) {
      const chainDmg = Math.round(sb.boss.maxHp * 0.12);
      sb.boss.shield = 0;
      sb.boss.shieldBrokenTimer = Math.max(sb.boss.shieldBrokenTimer, 12.0);
      sb.boss.hp = Math.max(1, sb.boss.hp - chainDmg);
      sb.boss.hitFlash = 0.35;
      spawnFloatText(sb, st.x, st.y - 60, `[击毁] 护卫副泰坦击毁！连锁重创主泰坦 -${chainDmg}`, '#fde047', 1.8);
    }
    playSpaceSfx(game, sb, 'supernova', 'orbital', 0.05);
  } else if (rolled.isCrit || Math.random() < 0.25) {
    spawnFloatText(sb, st.x, st.y - 34, rolled.isCrit ? `暴击 -${dmg}` : `-${dmg}`, rolled.isCrit ? '#fde047' : col, rolled.isCrit ? 0.9 : 0.7);
  }
}

function applyFactionLifesteal(sb, dmgDealt) {
  const ls = sb.factionMods?.lifesteal || 0;
  const f = sb.flagship;
  if (ls <= 0 || !f || f.hp <= 0) return;
  const heal = Math.min(Math.round(f.maxHp * 0.025), Math.max(1, Math.round(dmgDealt * ls * 0.22)));
  f.hp = Math.min(f.maxHp, f.hp + heal);
  f.shield = Math.min(f.maxShield, f.shield + Math.round(heal * 0.6));
}

// ============================================================================
//  弹幕、归航鱼雷与 36 柄星辰飞剑碰撞结算
// ============================================================================
function updateProjectiles(game, sb, dt) {
  const f = sb.flagship;
  const boss = sb.boss;

  for (let i = sb.projectiles.length - 1; i >= 0; i--) {
    if (sb.victorySeq || sb.defeatSeq) break;
    const p = sb.projectiles[i];
    const stepTime=Math.min(dt,p.life);
    p.life -= dt;
    if (stepTime <= 0) {
      sb.projectiles.splice(i, 1);
      continue;
    }

    // 归航导弹 / 飞剑平滑追踪
    if (p.mark?.hp>0) {
      const heading=Math.atan2(p.mark.y-p.y,p.mark.x-p.x);
      p.angle=lerpAngle(p.angle,heading,Math.min(1,dt*16));
      p.vx=Math.cos(p.angle)*p.spd;
      p.vy=Math.sin(p.angle)*p.spd;
    }
    if (p.homing) {
      let tx = null, ty = null;
      if (p.team === 'ally') {
        let best = 680 * 680;
        for (const en of sb.enemies) {
          const d2 = distSq(p.x, p.y, en.x, en.y);
          if (d2 < best) { best = d2; tx = en.x; ty = en.y; }
        }
        if (tx === null && boss.hp > 0) {
          const liveSp = boss.spires.find((sp) => sp.hp > 0);
          tx = liveSp ? liveSp.x : boss.x;
          ty = liveSp ? liveSp.y : boss.y;
        }
      } else {
        tx = f.x; ty = f.y;
      }
      if (tx !== null) {
        const desired = Math.atan2(ty - p.y, tx - p.x);
        const turnRate = p.team === 'ally' ? 5.6 : 2.2;
        p.angle = lerpAngle(p.angle, desired, turnRate * dt);
        const sp = p.spd || Math.hypot(p.vx, p.vy);
        p.vx = Math.cos(p.angle) * sp;
        p.vy = Math.sin(p.angle) * sp;
      }
      if (Math.random() < dt * 28) {
        sb.particles.push({
          x: p.x, y: p.y, vx: -p.vx * 0.12, vy: -p.vy * 0.12,
          life: 0.22, maxLife: 0.22, sz: 2, col: p.col,
        });
      }
    }

    p.prevX=p.x; p.prevY=p.y;
    p.x += p.vx * stepTime;
    p.y += p.vy * stepTime;

    if (p.x < -80 || p.x > ARENA_W + 80 || p.y < -80 || p.y > ARENA_H + 80) {
      sb.projectiles.splice(i, 1);
      continue;
    }

    let hit = false;

    if (p.team === 'ally') {
      if (p.fromRemoteCoop || (p.dmg || 0) <= 0) {
        // 远端队友纯视觉弹丸：仅做命中火花，权威伤害已由房主 space_fire 统一结算！
        if (boss && !boss.hiddenByZone && boss.hp > 0) {
          const bRadius = boss.shield > 1 ? boss.shieldRadius : boss.radius;
          if (Front.impactTime(p,boss,bRadius)<Infinity) {
            hit = true;
          }
        }
      } else {
      const pCrit = p.critRolled ? { isCrit: !!p.isCrit, critRolled: true } : null;
      // 命中敌方护航星舰
      // 光矛穿透三艘护卫。长帧中可能连续擦过多艘，每艘只结算一次。
      let en=Front.firstCollision(p,sb.enemies);
      while (en) {
        if (p.pierced) p.pierced.add(en);
        damageEnemyShip(game,sb,en,p.dmg,p.col,pCrit);
        if (!p.pierced || p.pierced.size>=3) { hit=true; break; }
        p.dmg=Math.max(1,Math.round(p.dmg*.82));
        en=Front.firstCollision(p,sb.enemies);
      }
      if (!hit && sb.front && Front.strikePost(sb,p)) hit=true;
      if (!hit && checkSpaceZoneProjectileHit(game, sb, p)) {
        hit = true;
      }
      // 命中终极试炼二阶·道法逆转法则晶核
      if (!hit && sb.apex?.crystals?.length) {
        for (const cr of sb.apex.crystals) {
          if (cr.hp <= 0) continue;
          if (Front.impactTime(p,cr,cr.radius)<Infinity) {
            const isSkillShot = !!(p.fromSkill || p.kind === 'alpha_laser' || p.kind === 'torpedo');
            damageLawCrystal(game, sb, cr, p.dmg, isSkillShot, pCrit);
            hit = true;
            break;
          }
        }
      }
      // 命中双子护卫副泰坦
      if (!hit && sb.subTitan && sb.subTitan.hp > 0) {
        const st = sb.subTitan;
        if (Front.impactTime(p,st,st.shield>1?st.shieldRadius:st.radius)<Infinity) {
          damageSubTitan(game, sb, p.dmg, p.col, pCrit);
          hit = true;
        }
      }
      // 命中泰坦轨道炮塔（仅在炮塔存活时优先命中）
      if (!hit && boss.hp > 0 && !boss.hiddenByZone) {
        for (const sp of boss.spires) {
          if (sp.hp <= 0) continue;
          if (Front.impactTime(p,sp,14)<Infinity) {
            damageBossSpire(game, sb, sp, p.dmg, p.col, pCrit);
            hit = true;
            break;
          }
        }
      }
      // 命中泰坦行星护盾或本体
      if (!hit && boss.hp > 0 && !boss.hiddenByZone) {
        const bRadius = boss.shield > 1 ? boss.shieldRadius : boss.radius;
        if (Front.impactTime(p,boss,bRadius)<Infinity) {
          damageBoss(game, sb, p.dmg, Math.atan2(p.y - boss.y, p.x - boss.x), p.col, false, pCrit);
          hit = true;
        }
      }
      }
    } else {
      // 敌方弹幕命中玩家旗舰
      if (Fleet.repelWithBlades(sb,p)) hit=true;
      if (!hit && Front.impactTime(p,f,f.radius*0.85)<Infinity) {
        damageFlagship(game, sb, p.dmg);
        hit = true;
      }
      // 敌方弹幕命中友军战舰
      if (!hit && sb.fieldOp && SpaceOps.hitCourier(sb,p)) hit=true;
      if (!hit) {
        const al=Front.firstCollision(p,sb.allies);
        if (al) {
          damageAlliedShip(sb,al,p.dmg);
          hit=true;
        }
      }
    }

    if (hit) {
      spawnBurstParticles(sb, p.x, p.y, [p.col, '#ffffff'], p.kind === 'torpedo' ? 9 : 4, p.kind === 'torpedo' ? 140 : 80);
    }
    if (hit || p.life<=0) sb.projectiles.splice(i,1);
  }
}

function updateCelestialSwords(game, sb, dt) {
  const boss = sb.boss;
  for (let i = sb.celestialSwords.length - 1; i >= 0; i--) {
    const sw = sb.celestialSwords[i];
    sw.life -= dt;
    if (sw.life <= 0) {
      sb.celestialSwords.splice(i, 1);
      continue;
    }

    if (sw.delay > 0) {
      sw.delay -= dt;
      // 蓄势锁敌指向泰坦或最近敌舰
      let tx = boss.x, ty = boss.y;
      if (sb.enemies.length > 0 && i % 2 === 0) {
        const pick = sb.enemies[i % sb.enemies.length];
        tx = pick.x; ty = pick.y;
      }
      sw.angle = lerpAngle(sw.angle, Math.atan2(ty - sw.y, tx - sw.x), dt * 14);
      continue;
    }

    // 寻敌急袭
    let tx = boss.hp > 0 ? boss.x : sw.x + Math.cos(sw.angle) * 400;
    let ty = boss.hp > 0 ? boss.y : sw.y + Math.sin(sw.angle) * 400;
    let bestD2 = 720 * 720;
    for (const en of sb.enemies) {
      if (sw.hitIds.has(en)) continue;
      const d2 = distSq(sw.x, sw.y, en.x, en.y);
      if (d2 < bestD2) { bestD2 = d2; tx = en.x; ty = en.y; }
    }
    const desired = Math.atan2(ty - sw.y, tx - sw.x);
    sw.angle = lerpAngle(sw.angle, desired, dt * 6.5);
    const spd = 940;
    sw.vx = Math.cos(sw.angle) * spd;
    sw.vy = Math.sin(sw.angle) * spd;
    sw.prevX=sw.x; sw.prevY=sw.y;
    sw.x += sw.vx * dt;
    sw.y += sw.vy * dt;

    if (Math.random() < dt * 34) {
      sb.particles.push({
        x: sw.x, y: sw.y, vx: -sw.vx * 0.1, vy: -sw.vy * 0.1,
        life: 0.24, maxLife: 0.24, sz: 3, col: Math.random() > 0.5 ? '#c084fc' : '#fde047',
      });
    }

    // 剑刃穿刺判定
    for (let j = sb.enemies.length - 1; j >= 0; j--) {
      const en = sb.enemies[j];
      if (sw.hitIds.has(en)) continue;
      if (Front.impactTime(sw,en,en.radius+18)<Infinity) {
        sw.hitIds.add(en);
        damageEnemyShip(game, sb, en, Math.round(sw.dmg * 1.35), '#e879f9');
        spawnBurstParticles(sb, en.x, en.y, ['#c084fc', '#fde047', '#ffffff'], 8, 170);
        sw.pierce--;
        if (sw.pierce <= 0) break;
      }
    }

    if (sw.pierce > 0 && sb.apex?.crystals?.length) {
      for (const cr of sb.apex.crystals) {
        if (cr.hp <= 0 || sw.hitIds.has(cr)) continue;
        if (Front.impactTime(sw,cr,cr.radius+18)<Infinity) {
          sw.hitIds.add(cr);
          damageLawCrystal(game, sb, cr, sw.dmg, true);
          spawnShockwave(sb, sw.x, sw.y, 6, 46, '#e879f9', 0.25, 2);
          sw.pierce--;
          if (sw.pierce <= 0) break;
        }
      }
    }

    if (sw.pierce > 0 && sb.subTitan && sb.subTitan.hp > 0 && !sw.hitIds.has(sb.subTitan)) {
      const st = sb.subTitan;
      const stR = st.shield > 1 ? st.shieldRadius : st.radius;
      if (Front.impactTime(sw,st,stR+14)<Infinity) {
        sw.hitIds.add(st);
        damageSubTitan(game, sb, sw.dmg, '#e879f9');
        spawnShockwave(sb, sw.x, sw.y, 6, 42, '#c084fc', 0.25, 2);
        sw.pierce--;
      }
    }

    if (sw.pierce > 0 && boss.hp > 0) {
      for (const sp of boss.spires) {
        if (sp.hp <= 0 || sw.hitIds.has(sp)) continue;
        if (Front.impactTime(sw,sp,28)<Infinity) {
          sw.hitIds.add(sp);
          damageBossSpire(game, sb, sp, sw.dmg, '#e879f9');
          sw.pierce--;
          break;
        }
      }
    }

    if (sw.pierce > 0 && boss.hp > 0 && !sw.hitIds.has(boss)) {
      const bR = boss.shield > 1 ? boss.shieldRadius : boss.radius;
      if (Front.impactTime(sw,boss,bR+14)<Infinity) {
        sw.hitIds.add(boss);
        damageBoss(game, sb, sw.dmg, Math.atan2(sw.y - boss.y, sw.x - boss.x), '#e879f9', true);
        spawnShockwave(sb, sw.x, sw.y, 6, 46, '#c084fc', 0.25, 2);
        sw.pierce = 0;
      }
    }

    if (sw.pierce <= 0) {
      sb.celestialSwords.splice(i, 1);
    }
  }
}

// ============================================================================
//  伤害结算与超新星终结演出
// ============================================================================
function damageFlagship(game, sb, rawDmg) {
  const f = sb.flagship;
  if (!f || f.invuln > 0 || sb.victorySeq || sb.defeatSeq) return;
  if (game?._devGodMode) {
    f.hp = f.maxHp;
    f.shield = f.maxShield;
    f.shieldFlash = 0.35;
    return;
  }

  let dmg = Math.round(rawDmg * (sb.cosmicLaws?.effects?.incomingDmgMult || 1.0));
  if (sb.factionMods?.dmgReduction > 0) dmg = Math.round(dmg * (1 - sb.factionMods.dmgReduction));
  if (f.overchargeTimer > 0) dmg = Math.round(dmg * 0.45);
  f.shieldRegenDelay = 3.2;

  if (f.shield > 0) {
    const absorbed = Math.min(f.shield, dmg);
    f.shield -= absorbed;
    dmg -= absorbed;
    f.shieldFlash = 0.65;
  }
  if (dmg > 0) {
    f.hp -= Fleet.armorHit(f,dmg);
    f.hitFlash = 0.22;
    sb.vignetteFlash = Math.max(sb.vignetteFlash, 0.55);
    sb.screenShake = Math.max(sb.screenShake, 5.5);
    playSfxThrottled(game, sb, 'hurt', 0.18, { volume: 0.7 });
  } else {
    sb.screenShake = Math.max(sb.screenShake, 2.5);
  }

  if (f.hp <= 0) {
    f.hp = 0;
    sb.defeatSeq = { timer: 0 };
    sb.screenFlash = 0.55;
    sb.screenFlashCol = '#38f9d7';
    spawnShockwave(sb, f.x, f.y, 16, 280, '#38f9d7', 0.8, 6);
    spawnBurstParticles(sb, f.x, f.y, ['#38f9d7', '#fde047', '#ffffff'], 40, 260);
    game.audio?.play?.('dash');
    game.toast?.(sb.bodyFlight?'真元耗尽 · 收剑返宗。':'旗舰重创 · 正在紧急撤离。','warn');
  }
}

function damageAlliedShip(sb, ship, dmg) {
  let rem = dmg;
  if (ship.shield > 0) {
    const ab = Math.min(ship.shield, rem);
    ship.shield -= ab;
    rem -= ab;
  }
  if (rem > 0) {
    ship.hp -= Fleet.armorHit(ship,rem);
    ship.hitFlash = 0.16;
  }
  if (ship.hp <= 0) {
    const idx = sb.allies.indexOf(ship);
    if (idx !== -1) sb.allies.splice(idx, 1);
    spawnBurstParticles(sb, ship.x, ship.y, ['#38f9d7', '#f59e0b', '#ffffff'], 14, 170);
    spawnShipDebris(sb, ship.x, ship.y, 4, '#67e8f9');
    spawnShockwave(sb, ship.x, ship.y, 6, 44, '#38f9d7', 0.28, 2);
  }
}

function damageEnemyShip(game, sb, en, dmg, col = '#fde047', critOpts = null) {
  const rolled = critOpts?.critRolled ? { dmg, isCrit: !!critOpts.isCrit } : rollSpaceCrit(sb, dmg);
  const finalDmg = rolled.dmg;
  en.hp -= finalDmg;
  en.hitFlash = 0.16;
  if (en.hp <= 0) {
    const idx = sb.enemies.indexOf(en);
    if (idx !== -1) sb.enemies.splice(idx, 1);
    const big = en.kind === 'cruiser';
    spawnBurstParticles(sb, en.x, en.y, [sb.theme.enemyAccent, '#fde047', '#ffffff'], big ? 28 : 14, big ? 230 : 165);
    spawnShipDebris(sb, en.x, en.y, big ? 9 : 4, sb.theme.enemyAccent);
    spawnShockwave(sb, en.x, en.y, 8, big ? 86 : 46, sb.theme.enemyAccent, 0.34, big ? 4 : 2);
    if (big) sb.screenShake = Math.max(sb.screenShake, 5);
    // 【虫洞伏击】法则：击杀虫洞增援敌舰返还 4% 旗舰护盾；军械改造击杀回盾
    if (sb.flagship) {
      let killSh = 0;
      if (sb.cosmicLaws?.flags?.wormhole_ambush && en.fromWormhole) killSh += Math.round(sb.flagship.maxShield * 0.04);
      if (sb.factionMods?.spaceKillShield > 0) killSh += Math.round(sb.flagship.maxShield * sb.factionMods.spaceKillShield);
      if (killSh > 0) {
        sb.flagship.shield = Math.min(sb.flagship.maxShield, sb.flagship.shield + killSh);
        sb.flagship.shieldFlash = Math.max(sb.flagship.shieldFlash, 0.35);
      }
    }
    applyFactionLifesteal(sb, en.maxHp * 0.15);
    playSfxThrottled(game, sb, 'hit', 0.08, { volume: big ? 0.8 : 0.45 });
  } else if (rolled.isCrit || Math.random() < 0.25) {
    spawnFloatText(sb, en.x, en.y - 14, rolled.isCrit ? `暴击 -${finalDmg}` : `-${finalDmg}`, rolled.isCrit ? '#fde047' : col, rolled.isCrit ? 0.85 : 0.65);
  }
}

function damageBossSpire(game, sb, sp, dmg, col = '#fde047', critOpts = null) {
  if (sp.hp <= 0) return;
  const boss = sb.boss;
  const rolled = critOpts?.critRolled ? { dmg, isCrit: !!critOpts.isCrit } : rollSpaceCrit(sb, dmg);
  // 重炮破盾流派（塔尖伤害 +40%）+ 势力破城军械改造 + 工厂虚空结晶破甲
  const spireBonus = (sb.doctrine === 'siege_artillery' ? 1.40 : 1.0)
    * (sb.factionMods?.siegeMult || 1.0)
    * (1 + (sb.factorySupply?.penBonus || 0) * 0.5);
  const boosted = Math.round(rolled.dmg * spireBonus);
  // 若泰坦行星护盾仍在，炮塔只承受 68% 穿透伤害，同时分流削弱行星护盾
  let actual = boosted;
  if (boss.shield > 1) {
    const shHit = Math.round(boosted * 0.45);
    boss.shield = Math.max(0, boss.shield - shHit);
    boss.shieldFlash = 0.35;
    actual = Math.round(boosted * 0.68);
  }
  sp.hp -= actual;
  sp.hitFlash = 0.16;

  if (sp.hp <= 0) {
    sp.hp = 0;
    // 炮塔殉爆：对泰坦核心造成剧烈震荡真伤 + 削弱护盾
    const bonusCoreDmg = Math.round(boss.maxHp * 0.045);
    boss.hp = Math.max(1, boss.hp - Front.lockCore(sb,bonusCoreDmg));
    boss.shield = Math.max(0, boss.shield - Math.round(boss.maxShield * 0.18));
    boss.hitFlash = 0.28;
    sb.screenShake = Math.max(sb.screenShake, 9.5);
    spawnShockwave(sb, sp.x, sp.y, 10, 125, '#fde047', 0.45, 4);
    spawnBurstParticles(sb, sp.x, sp.y, ['#fde047', '#f97316', '#f43f5e', '#ffffff'], 30, 260);
    spawnShipDebris(sb, sp.x, sp.y, 10, '#f97316');
    spawnFloatText(sb, sp.x, sp.y - 22, `[摧毁] 轨道炮塔摧毁！核心震荡 -${bonusCoreDmg}`, '#fde047', 1.45);
    playSfxThrottled(game, sb, 'cannon', 0.05);
  } else if (rolled.isCrit || Math.random() < 0.2) {
    spawnFloatText(sb, sp.x, sp.y - 16, rolled.isCrit ? `暴击 -${actual}` : `-${actual}`, rolled.isCrit ? '#fde047' : col, rolled.isCrit ? 0.85 : 0.65);
  }
}

function damageBoss(game, sb, dmg, impactAngle, col = '#fde047', isHeavy = false, critOpts = null) {
  const boss = sb.boss;
  if (!boss || boss.hiddenByZone || boss.hp <= 0 || sb.victorySeq) return;
  const rolled = critOpts?.critRolled ? { dmg, isCrit: !!critOpts.isCrit } : rollSpaceCrit(sb, dmg);
  const isCrit = rolled.isCrit;
  const baseDmg = rolled.dmg;

  if (boss.shield > 1) {
    // 重炮破盾流派破盾伤害 +40% + 势力破城改造 + 工厂虚空结晶破甲
    const shMult = (sb.doctrine === 'siege_artillery' ? 1.40 : 1.0)
      * (sb.factionMods?.siegeMult || 1.0)
      * (1 + (sb.factorySupply?.penBonus || 0) * 0.5);
    const shDmg = Math.round(baseDmg * shMult);
    boss.shield -= shDmg;
    boss.shieldFlash = Math.min(1.0, boss.shieldFlash + 0.38);
    boss.shieldHitAngle = impactAngle;
    if (isHeavy) playSpaceSfx(game, sb, 'shield_hit', 'hit', 0.12, { volume: 0.55 });
    if (isCrit || isHeavy || Math.random() < 0.24) {
      spawnFloatText(
        sb,
        boss.x + Math.cos(impactAngle) * 76,
        boss.y + Math.sin(impactAngle) * 76,
        isCrit ? `[盾暴]-${shDmg}` : `[盾]-${shDmg}`,
        isCrit ? '#fde047' : '#67e8f9',
        isCrit ? 0.88 : 0.72
      );
    }
    if (boss.shield <= 0) {
      boss.shield = 0;
      boss.shieldBrokenTimer = 12.0;
      sb.screenShake = Math.max(sb.screenShake, 9);
      spawnShockwave(sb, boss.x, boss.y, 76, 260, '#38bdf8', 0.55, 6);
      // 48 片蓝青护盾晶体碎裂飞散
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TWO_PI + Math.random() * 0.1;
        const spd = 140 + Math.random() * 200;
        sb.particles.push({
          x: boss.x + Math.cos(a) * boss.shieldRadius,
          y: boss.y + Math.sin(a) * boss.shieldRadius,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.7 + Math.random() * 0.4,
          maxLife: 1.1,
          sz: 3 + (i % 2),
          col: i % 2 === 0 ? '#67e8f9' : '#ffffff',
        });
      }
      spawnFloatText(sb, boss.x, boss.y - 96, '[破盾] 行星护盾击碎！全舰集火母舰核心！', '#67e8f9', 1.65);
      playSfxThrottled(game, sb, 'lightning', 0.05);
    }
    return;
  }

  // 终极试炼二阶·道法：逆转法则晶核未全数击碎前，星主本体享受 55% 虚空减伤；暴击已在入口单次结算
  const crystalGuard = (sb.apex?.stage === 2 && !sb.apex.crystalsBroken && sb.apex.crystals.some((c) => c.hp > 0)) ? 0.45 : 1.0;
  const coreDmg = Front.lockCore(sb,Math.round(
    baseDmg * (sb.factionMods?.siegeMult || 1.0) * (1 + (sb.factorySupply?.penBonus || 0) * 0.35) * crystalGuard
  ));
  if (!coreDmg) return;
  // 联机客机本地保留 Boss 至少 1 点血量，等待房主权威下发 space_victory 再结算大捷！
  if (_isCoopSpaceBattle(game, sb) && !sb.coop.isRunHost) {
    boss.hp = Math.max(1, boss.hp - coreDmg);
    boss.hitFlash = 0.14;
    if (isCrit || isHeavy || Math.random() < 0.28) {
      spawnFloatText(sb, boss.x + (Math.random() - 0.5) * 60, boss.y - 40 + (Math.random() - 0.5) * 35, isCrit ? `暴击 -${coreDmg}` : `-${coreDmg}`, isCrit ? '#fde047' : col, isCrit ? 0.95 : 0.8);
    }
    return;
  }
  boss.hp -= coreDmg;
  boss.hitFlash = 0.14;
  if (isHeavy) applyFactionLifesteal(sb, coreDmg);
  if (isCrit || isHeavy || Math.random() < 0.28) {
    spawnFloatText(
      sb,
      boss.x + (Math.random() - 0.5) * 60,
      boss.y - 40 + (Math.random() - 0.5) * 35,
      isCrit ? `暴击 -${coreDmg}` : `-${coreDmg}`,
      isCrit ? '#fde047' : col,
      isCrit ? 0.95 : 0.8
    );
  }
  if (isHeavy) playSfxThrottled(game, sb, 'hit', 0.09, { volume: 0.75 });

  if (boss.hp <= 0) {
    boss.hp = 0;
    triggerBossSupernova(game, sb);
  }
}

// 电影级 Boss 陨落超新星大爆发（0.25秒慢动作顿帧 → 炫目白金闪屏 → 3重巨型超新星冲击波 + 145+ 发光星舰残骸！）
function triggerBossSupernova(game, sb) {
  if (sb.victorySeq) return;
  const boss = sb.boss;
  boss.deathRay.state = 'idle';
  sb.victorySeq = { timer: 0 };

  // 联机模式禁用单边 hitstopTimer 慢动作顿帧防各端时钟漂移！
  const isCoop = _isCoopSpaceBattle(game, sb);
  sb.hitstopTimer = isCoop ? 0 : 0.25;
  sb.timeScale = isCoop ? 1.0 : 0.14;
  sb.screenShake = game?.a11y?.noScreenShake ? 0 : 14;
  sb.screenFlash = game?.a11y?.reducedFlash ? 0.22 : 0.96;
  sb.screenFlashCol = '#fef9c3';

  // 3 重巨型超新星扩散冲击波环（白金 / 苍青 / 绯紫）
  spawnShockwave(sb, boss.x, boss.y, 24, 960, '#ffffff', 1.55, 11);
  spawnShockwave(sb, boss.x, boss.y, 18, 820, '#fde047', 1.35, 9);
  spawnShockwave(sb, boss.x, boss.y, 12, 680, '#38f9d7', 1.18, 7);

  // 148 块发光星舰装甲碎片与恒星尘埃向全宇宙四射！
  const debrisCols = ['#fde047', '#f97316', '#f43f5e', '#38f9d7', '#e2e8f0', '#c084fc'];
  for (let i = 0; i < 148; i++) {
    const a = Math.random() * TWO_PI;
    const spd = 75 + Math.random() * 520;
    sb.debris.push({
      x: boss.x + (Math.random() - 0.5) * 60,
      y: boss.y + (Math.random() - 0.5) * 60,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      rot: Math.random() * TWO_PI,
      vrot: (Math.random() - 0.5) * 10,
      w: 3 + Math.floor(Math.random() * 8),
      h: 2 + Math.floor(Math.random() * 6),
      col: debrisCols[i % debrisCols.length],
      glow: i % 3 === 0,
      life: 1.8 + Math.random() * 1.4,
      maxLife: 3.2,
    });
  }
  spawnBurstParticles(sb, boss.x, boss.y, ['#ffffff', '#fde047', '#f97316', '#38f9d7'], 90, 440);

  // 冲击波顺势清空残余敌舰与敌方弹幕
  for (const en of sb.enemies) {
    spawnBurstParticles(sb, en.x, en.y, ['#fde047', '#ffffff'], 10, 180);
  }
  sb.enemies.length = 0;
  sb.wormholes.length = 0;
  sb.projectiles = sb.projectiles.filter((p) => p.team === 'ally');

  if (sb.apexTrial) {
    // P1-13: 终极试炼触发戏剧性 0.60s 绝对静默 + 凯旋礼赞，严禁同帧触发 meteor/gong 打断静默窗！
    playSpaceSfx(game, sb, 'boss_victory_hush', 'supernova', 0.02);
    sb._hushFollowupTimer = 0.68;
    sb._hushFollowupDone = false;
  } else {
    playSpaceSfx(game, sb, 'supernova', 'orbital', 0.02);
    game.audio?.play?.('meteor');
    game.audio?.play?.('gong');
  }
}

// ============================================================================
//  视觉特效池管理
// ============================================================================
function spawnShockwave(sb, x, y, r0, r1, col, dur = 0.45, width = 3) {
  sb.shockwaves.push({ x, y, r0, r1, col, life: dur, maxLife: dur, width });
}

function spawnBurstParticles(sb, x, y, cols, count, maxSpd) {
  const cap = 560;
  for (let i = 0; i < count; i++) {
    if (sb.particles.length >= cap) sb.particles.shift();
    const a = Math.random() * TWO_PI;
    const spd = (0.2 + Math.random() * 0.8) * maxSpd;
    const life = 0.28 + Math.random() * 0.45;
    sb.particles.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life, maxLife: life,
      sz: 2 + (Math.random() > 0.65 ? 2 : 0),
      col: cols[i % cols.length],
    });
  }
}

function spawnShipDebris(sb, x, y, count, accentCol) {
  for (let i = 0; i < count; i++) {
    if (sb.debris.length > 260) sb.debris.shift();
    const a = Math.random() * TWO_PI;
    const spd = 60 + Math.random() * 190;
    sb.debris.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      rot: Math.random() * TWO_PI,
      vrot: (Math.random() - 0.5) * 9,
      w: 3 + Math.floor(Math.random() * 4),
      h: 2 + Math.floor(Math.random() * 3),
      col: i % 2 === 0 ? accentCol : '#94a3b8',
      glow: i % 3 === 0,
      life: 0.9 + Math.random() * 0.6,
      maxLife: 1.5,
    });
  }
}

function spawnFloatText(sb, x, y, text, col = '#ffffff', life = 0.9) {
  if (sb.floats.length > 42) sb.floats.shift();
  let fy = y;
  for (let tries = 0; tries < 5; tries++) {
    const clash = sb.floats.some((f) => Math.abs(f.x - x) < 120 && Math.abs(f.y - fy) < 20);
    if (!clash) break;
    fy -= 21;
  }
  sb.floats.push({ x, y: fy, text, col, life, maxLife: life });
}

function updateVisualEffects(sb, dt) {
  for (let i = sb.shockwaves.length - 1; i >= 0; i--) {
    sb.shockwaves[i].life -= dt;
    if (sb.shockwaves[i].life <= 0) sb.shockwaves.splice(i, 1);
  }
  for (let i = sb.afterimages.length - 1; i >= 0; i--) {
    sb.afterimages[i].life -= dt;
    if (sb.afterimages[i].life <= 0) sb.afterimages.splice(i, 1);
  }
  for (let i = sb.particles.length - 1; i >= 0; i--) {
    const p = sb.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.97;
    p.vy *= 0.97;
    if (p.life <= 0) sb.particles.splice(i, 1);
  }
  for (let i = sb.debris.length - 1; i >= 0; i--) {
    const d = sb.debris[i];
    d.life -= dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= 0.985;
    d.vy *= 0.985;
    d.rot += d.vrot * dt;
    if (d.life <= 0) sb.debris.splice(i, 1);
  }
  for (let i = sb.floats.length - 1; i >= 0; i--) {
    const fl = sb.floats[i];
    fl.life -= dt;
    fl.y -= 34 * dt;
    if (fl.life <= 0) sb.floats.splice(i, 1);
  }
}

function updateCamera(sb, W, H, dt) {
  const f = sb.flagship;
  const boss = sb.boss;
  let targetX = f.x + (sb.mouseScreenX - W * 0.5) * 0.22;
  let targetY = f.y + (sb.mouseScreenY - H * 0.5) * 0.22;

  // 若泰坦处于超新星爆发演出，镜头聚焦超新星奇观
  if (sb.victorySeq) {
    targetX = lerp(f.x, boss.x, 0.72);
    targetY = lerp(f.y, boss.y, 0.72);
  } else if (boss.hp > 0) {
    // 轻微拉向泰坦方向，兼顾宽阔视野与旗舰操作感
    const dBoss = Math.hypot(boss.x - f.x, boss.y - f.y);
    if (dBoss < 1050) {
      targetX = lerp(targetX, boss.x, 0.18);
      targetY = lerp(targetY, boss.y, 0.18);
    }
  }

  sb.camera.x = lerp(sb.camera.x, clamp(targetX, W * 0.35, ARENA_W - W * 0.35), Math.min(1, dt * 6.5));
  sb.camera.y = lerp(sb.camera.y, clamp(targetY, H * 0.35, ARENA_H - H * 0.35), Math.min(1, dt * 6.5));
}

// ============================================================================
//  60 FPS 全高清像素深空主画布渲染
// ============================================================================
export function renderSpaceBattle(ctx, canvas, game) {
  if (!ctx || !isSpaceBattleActive(game)) return;
  const sb = game.spaceBattle;
  const cv = canvas || ctx.canvas;
  if (cv && cv.id === 'gameCanvas' && typeof window !== 'undefined') {
    const ww = window.innerWidth || cv.width;
    const wh = window.innerHeight || cv.height;
    if (cv.width !== ww || cv.height !== wh) {
      cv.width = ww;
      cv.height = wh;
    }
  }
  const W = cv?.width || window.innerWidth || 1280;
  const H = cv?.height || window.innerHeight || 720;

  ensureSprites(sb.theme);
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. 深空底色渐变 + 像素抖动宇宙星云 + 巨型宇宙天体（气态光环行星 / 黑洞 / 奇点神瞳）
  renderCosmicBackdrop(ctx, W, H, sb);

  // 2. 屏幕空间裂缝闪电（维度撕裂特效，尊重无障碍护眼弱闪）
  renderDimensionalRifts(ctx, W, H, sb, game);

  // 3. 3 层视差闪烁像素星空 + 终极试炼三阶·归宗「宗门残火与草庐」深空投影
  renderParallaxStarfield(ctx, W, H, sb);
  renderApexEmberBackdrop(ctx, W, H, sb, game);

  // 4. 进入世界坐标（含屏幕震动偏移，尊重 game.a11y.noScreenShake 无障碍开关）
  const shakeAmt = game?.a11y?.noScreenShake ? 0 : sb.screenShake;
  const shakeX = shakeAmt > 0.1 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
  const shakeY = shakeAmt > 0.1 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
  const camLeft = sb.camera.x - W * 0.5 + shakeX;
  const camTop = sb.camera.y - H * 0.5 + shakeY;

  ctx.save();
  ctx.translate(-Math.round(camLeft), -Math.round(camTop));

  // 5. 柔和星域边界符文光幕（仅靠近边缘时隐现，绝无城墙/格子感）
  renderArenaBoundary(ctx, sb);

  // 6. 空间跃迁虫洞漩涡
  renderWormholes(ctx, sb);

  // 7. 曲率瞬移残影与底粒子
  renderAfterimages(ctx, sb);
  renderParticlesAndDebris(ctx, sb);

  renderSpaceZoneObjects(ctx, sb, game);
  SpaceOps.renderOperation(ctx,sb);
  renderFront(ctx,sb);

  // 8. 已部署的护航舰与舰载机
  renderAlliedFleet(ctx, sb);

  // 9. 敌方护航星舰
  renderEnemyFleet(ctx, sb);

  // 10. 轨道泰坦
  renderSubTitan(ctx, sb);
  renderBoss(ctx, sb);
  renderApexCrystals(ctx, sb);
  renderApexCompanions(ctx, sb);

  // 11. 玩家旗舰「太初仙舟战列旗舰」 + 联机队友僚舰/副炮塔激光弧 + Q键太初歼星主炮
  renderCoopShipsAndBeams(ctx, sb);
  renderFlagship(ctx, sb);

  // 12. 降维律令炮开局跨维主炮光束
  renderOpeningDimCannon(ctx, sb);

  // 13. 全部星际激光、等离子弹、归航鱼雷与 36 柄巨型星辰飞剑
  renderProjectiles(ctx, sb);
  renderCelestialSwords(ctx, sb);

  // 14. 冲击波光环（含 Boss 超新星三重巨型冲击波）
  renderShockwaves(ctx, sb);

  // 15. 飘动伤害与战况提示字
  renderFloats(ctx, sb);

  ctx.restore();

  // 16. 屏幕空间 HUD 辅助：泰坦离屏方位指针 + 深空战术小雷达 + 像素准星 + 受击红晕 + 超新星白金闪屏 + 凯旋横幅
  renderOffscreenBossIndicator(ctx, W, H, sb, camLeft, camTop);
  SpaceOps.renderBearing(ctx,sb,camLeft,camTop,W,H);
  renderTacticalRadar(ctx, W, H, sb);
  drawAim(ctx,sb);
  renderScreenPostFX(ctx, W, H, sb, game);

  ctx.restore();
}

function renderCosmicBackdrop(ctx, W, H, sb) {
  if (renderOrbitSky(ctx, W, H, sb)) return;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, sb.theme.bgTop);
  grad.addColorStop(1, sb.theme.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 视差偏移的像素星云云图
  const neb = SPRITE_CACHE.nebulas[sb.theme.idx];
  if (neb) {
    const ox = -((sb.camera.x - ARENA_W * 0.5) * 0.04);
    const oy = -((sb.camera.y - ARENA_H * 0.5) * 0.04);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.88;
    ctx.drawImage(neb, Math.round(ox - W * 0.06), Math.round(oy - H * 0.06), Math.round(W * 1.12), Math.round(H * 1.12));
    ctx.restore();
  }

  // 巨型宇宙天体奇观（气态光环行星 / 吞星黑洞 / 双奇点戴森环 / 多元神瞳）
  const body = SPRITE_CACHE.megabodies[sb.theme.idx];
  if (body) {
    const bx = W * 0.72 - (sb.camera.x - ARENA_W * 0.5) * 0.07;
    const by = H * 0.34 - (sb.camera.y - ARENA_H * 0.5) * 0.07;
    const drawSize = Math.round(Math.min(W, H) * 0.58);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(bx), Math.round(by));
    // 黑洞/奇点缓慢自转，气态巨行星保持倾角
    if (sb.theme.megabody !== 'ringed_giant') {
      ctx.rotate(Math.sin(sb.elapsed * 0.16) * 0.08);
    }
    ctx.globalAlpha = 0.92;
    ctx.drawImage(body, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();
  }
}

function renderDimensionalRifts(ctx, W, H, sb, game) {
  if (sb.rifts.length === 0) return;
  const flashScale = game?.a11y?.reducedFlash ? 0.42 : 1.0;
  ctx.save();
  for (const r of sb.rifts) {
    const alpha = Math.sin((r.life / r.maxLife) * Math.PI) * 0.85 * flashScale;
    if (alpha <= 0.02) continue;

    // 外层紫金空间撕裂辉光
    ctx.strokeStyle = sb.theme.riftEdge;
    ctx.globalAlpha = alpha * 0.42;
    ctx.lineWidth = 7;
    ctx.beginPath();
    r.pts.forEach((pt, idx) => {
      const jitter = Math.sin(sb.elapsed * 28 + idx * 3 + r.seed) * 3;
      const sx = pt.x * W + jitter;
      const sy = pt.y * H + jitter * 0.6;
      if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    // 炽热核心锯齿闪电裂痕
    ctx.strokeStyle = sb.theme.riftColor;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha * 0.85;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function renderParallaxStarfield(ctx, W, H, sb) {
  const camX = sb.camera.x;
  const camY = sb.camera.y;
  const t = sb.elapsed;

  for (let i = 0; i < sb.stars.length; i++) {
    const st = sb.stars[i];
    const sx = (((st.x - camX * st.par) % W) + W) % W;
    const sy = (((st.y - camY * st.par) % H) + H) % H;
    const tw = 0.45 + 0.55 * Math.sin(t * st.spd + st.phase);
    ctx.globalAlpha = tw;
    ctx.fillStyle = st.col;
    const rx = Math.round(sx);
    const ry = Math.round(sy);
    ctx.fillRect(rx, ry, st.sz, st.sz);
    if (st.cross && tw > 0.68) {
      ctx.globalAlpha = tw * 0.65;
      ctx.fillRect(rx - 3, ry, st.sz + 6, 1);
      ctx.fillRect(rx, ry - 3, 1, st.sz + 6);
    }
  }
  ctx.globalAlpha = 1;
}

function renderArenaBoundary(ctx, sb) {
  const f = sb.flagship;
  const edgeDist = Math.min(f.x, ARENA_W - f.x, f.y, ARENA_H - f.y);
  const alpha = clamp(1 - edgeDist / 420, 0.08, 0.45);
  ctx.save();
  ctx.strokeStyle = `rgba(56, 249, 215, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 14]);
  ctx.strokeRect(48, 48, ARENA_W - 96, ARENA_H - 96);
  ctx.restore();
}

function renderWormholes(ctx, sb) {
  for (const wh of sb.wormholes) {
    const isAlly = wh.team === 'ally';
    const prog = 1 - clamp(wh.timer / Math.max(0.1, wh.maxTimer), -0.8, 1);
    const r = isAlly
      ? (22 + Math.sin(clamp(prog, 0, 1) * Math.PI * 0.85) * 52)
      : (18 + Math.sin(clamp(prog, 0, 1) * Math.PI * 0.85) * 44);
    ctx.save();
    ctx.translate(Math.round(wh.x), Math.round(wh.y));
    ctx.rotate(wh.rot);
    // 漩涡外环（友军蓝金跃迁门 vs 敌军紫红虚空虫洞）
    ctx.strokeStyle = isAlly ? '#38bdf8' : '#c084fc';
    ctx.lineWidth = isAlly ? 5 : 4;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r), 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = isAlly ? '#fde047' : '#f43f5e';
    ctx.lineWidth = isAlly ? 3 : 2;
    for (let k = 0; k < 4; k++) {
      const a0 = k * Math.PI * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r * 0.68), a0, a0 + 0.95);
      ctx.stroke();
    }
    ctx.fillStyle = isAlly ? 'rgba(56, 189, 248, 0.35)' : '#090314';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r * 0.45), 0, TWO_PI);
    ctx.fill();
    if (isAlly) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-3, -3, 6, 6);
    }
    ctx.restore();
  }
}

function travelerSprite(sb,angle) {
  const dir=['east','south','west','north'][Math.round(2*angle/Math.PI)&3];
  return getCharacterMapSprite(sb.bodyActor,0,{isPlayer:true,dir,weaponKind:'sword'});
}
function drawSwordTraveler(ctx, traveler, angle, elapsed, invuln = 0) {
  const actor = travelerSprite(traveler, angle);
  if (!actor) return false;
  const hover = Math.round(Math.sin(elapsed * 4) * 1.5);
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.translate(0, 14 + hover);
  ctx.rotate((Math.cos(angle) < 0 ? Math.PI : 0) + Math.sin(angle) * 0.14);
  ctx.drawImage(frontSprite('shard'), -23, -8, 46, 16);
  ctx.restore();
  if (invuln > 0) ctx.globalAlpha = 0.85;
  ctx.drawImage(actor, -16, -24 + hover, 32, 40);
  return true;
}
function renderAfterimages(ctx, sb) {
  if (!sb.afterimages.length) return;
  const spr = sb.bodyFlight ? travelerSprite(sb,sb.flagship.angle) : SPRITE_CACHE.flagship;
  if (!spr) return;
  for (const ai of sb.afterimages) {
    const a = clamp(ai.life / ai.maxLife, 0, 1) * 0.52;
    ctx.save();
    ctx.translate(Math.round(ai.x), Math.round(ai.y));
    ctx.globalAlpha = a;
    if (sb.bodyFlight) ctx.drawImage(spr, -16, -22, 32, 40);
    else {
      ctx.rotate(ai.angle);
      const f=sb.flagship;
      if (f.helm) drawFittedHull(ctx,f.helm.id,f.mount,f.hp/f.maxHp,80);
      else ctx.drawImage(spr, -spr.width * 0.6, -spr.height * 0.6, spr.width * 1.2, spr.height * 1.2);
    }
    ctx.strokeStyle = ai.col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }
}

function renderParticlesAndDebris(ctx, sb) {
  for (const p of sb.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.col;
    ctx.fillRect(Math.round(p.x - p.sz * 0.5), Math.round(p.y - p.sz * 0.5), p.sz, p.sz);
  }
  ctx.globalAlpha = 1;

  for (const d of sb.debris) {
    const alpha = clamp(d.life / d.maxLife, 0, 1);
    ctx.save();
    ctx.translate(Math.round(d.x), Math.round(d.y));
    ctx.rotate(d.rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = d.col;
    ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
    if (d.glow) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -1, 2, 2);
    }
    ctx.restore();
  }
}

function renderAlliedFleet(ctx, sb) {
  // 全舰齐射金色集火锁敌光束
  if (sb.alphaLockTimer > 0 && sb.boss.hp > 0) {
    const a = clamp(sb.alphaLockTimer / 0.55, 0, 1) * 0.65;
    ctx.save();
    ctx.strokeStyle = `rgba(253, 224, 71, ${a.toFixed(2)})`;
    ctx.lineWidth = 1.5;
    for (const ship of sb.allies) {
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(sb.boss.x, sb.boss.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const ship of sb.allies) {
    const custom = ship.isPlayerBuiltShip && ship.blueprintId;
    const spr = custom ? shipArt(ship.blueprintId) : SPRITE_CACHE[ship.kind] || SPRITE_CACHE.interceptor;
    const drawW = custom ? Math.round(ship.radius * 3.25) : spr.width * 1.1;
    const drawH = custom ? Math.round(drawW * spr.height / spr.width) : spr.height * 1.1;
    ctx.save();
    ctx.translate(Math.round(ship.x), Math.round(ship.y));
    ctx.rotate(ship.angle);

    // 推进器光点
    if (!custom) {
      const flame=4+Math.sin(sb.elapsed*32+ship.orbitPhase)*2.5;
      ctx.fillStyle=ship.kind==='qilin_wing'?'#fde047':'#38f9d7';
      ctx.fillRect(-drawW*.46-flame,-2,flame+2,4);
    }

    // 全舰齐射金色过载光环 或 工厂增援精英舰蓝金光环
    if (ship.alphaFlash > 0) {
      ctx.strokeStyle = `rgba(253, 224, 71, ${clamp(ship.alphaFlash, 0, 1).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ship.radius + 7, 0, TWO_PI);
      ctx.stroke();
    } else if (ship.elite) {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, ship.radius + 5, 0, TWO_PI);
      ctx.stroke();
    }

    if (custom) drawFittedHull(ctx,ship.blueprintId,ship.mount,ship.hp/ship.maxHp,drawW,.62,ship.hitFlash);
    else ctx.drawImage(spr, -drawW / 2, -drawH / 2, drawW, drawH);

    if (!custom && ship.hitFlash > 0) {
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-ship.radius, -ship.radius * 0.7, ship.radius * 2, ship.radius * 1.4);
    }
    ctx.restore();

    // 受损战舰显示精致微型血条
    if (ship.hp < ship.maxHp) {
      const bw = 20;
      ctx.fillStyle = 'rgba(2,6,23,0.75)';
      ctx.fillRect(Math.round(ship.x - bw * 0.5), Math.round(ship.y - ship.radius - 8), bw, 3);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(Math.round(ship.x - bw * 0.5), Math.round(ship.y - ship.radius - 8), Math.round(bw * clamp(ship.hp / ship.maxHp, 0, 1)), 3);
    }
  }
}

function renderEnemyFleet(ctx, sb) {
  const pack = SPRITE_CACHE.enemies[sb.theme.idx];
  if (!pack) return;
  for (const en of sb.enemies) {
    const spr = pack[en.kind] || pack.fighter;
    ctx.save();
    ctx.translate(Math.round(en.x), Math.round(en.y));
    ctx.rotate(en.angle);

    // 敌舰绯红尾焰
    const fl = 4 + Math.sin(sb.elapsed * 28 + en.orbitPhase) * 2;
    ctx.fillStyle = sb.theme.bossCore;
    ctx.fillRect(-spr.width * 0.55 - fl, -2, fl + 2, 4);

    ctx.drawImage(spr, -spr.width * 0.55, -spr.height * 0.55, spr.width * 1.1, spr.height * 1.1);
    if (en.hitFlash > 0) {
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-en.radius, -en.radius * 0.7, en.radius * 2, en.radius * 1.4);
    }
    ctx.restore();

    if (en.hp < en.maxHp) {
      const bw = en.kind === 'cruiser' ? 28 : 18;
      ctx.fillStyle = 'rgba(2,6,23,0.8)';
      ctx.fillRect(Math.round(en.x - bw * 0.5), Math.round(en.y - en.radius - 8), bw, 3);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(Math.round(en.x - bw * 0.5), Math.round(en.y - en.radius - 8), Math.round(bw * clamp(en.hp / en.maxHp, 0, 1)), 3);
    }
  }
}

function renderApexEmberBackdrop(ctx, W, H, sb, game = null) {
  if (!sb.apexTrial || !sb.apex || sb.apex.emberReveal <= 0.01) return;
  const sectSil = sb.apex.sectSilhouette;
  const spr = sectSil?.canvas || SPRITE_CACHE.ember_cottage;
  if (!spr) return;
  const alpha = sb.apex.emberReveal;
  const cx = Math.round(W * 0.5);
  const cy = Math.round(H * 0.45);
  // P0-11: 小视口按比例缩放居中，避免与顶部 Boss 血条或底部技能条碰撞
  const baseW = sectSil ? 448 : 360;
  const baseH = sectSil ? 250 : 220;
  const fitScale = Math.min(1, (W * 0.72) / baseW, (H * 0.44) / baseH);
  const drawW = Math.max(160, Math.round(baseW * fitScale));
  const drawH = Math.max(90, Math.round(baseH * fitScale));
  const haloR = Math.round(Math.max(drawW, drawH) * 0.72);
  const reducedFlash = !!game?.a11y?.reducedFlash;

  ctx.save();
  // 深蓝柔暗垫底 + 亮暖金星海圣光圆晕（#208 §1：高对比度凸显玩家真实宗门轮廓）
  const rad = ctx.createRadialGradient(cx, cy, Math.max(18, Math.round(haloR * 0.09)), cx, cy, haloR);
  rad.addColorStop(0, `rgba(254, 240, 138, ${((reducedFlash ? 0.22 : 0.36) * alpha).toFixed(2)})`);
  rad.addColorStop(0.42, `rgba(45, 212, 191, ${((reducedFlash ? 0.10 : 0.18) * alpha).toFixed(2)})`);
  rad.addColorStop(0.75, `rgba(2, 6, 23, ${(0.34 * alpha).toFixed(2)})`);
  rad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = rad;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, TWO_PI);
  ctx.fill();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = (sectSil ? 0.90 : 0.82) * alpha;
  if (!reducedFlash) {
    ctx.shadowColor = 'rgba(254, 240, 138, 0.58)';
    ctx.shadowBlur = 12;
  }
  ctx.drawImage(spr, Math.round(cx - drawW * 0.5), Math.round(cy - drawH * 0.5), drawW, drawH);
  ctx.restore();

  // 袅袅升腾的暖金残火火星
  ctx.globalAlpha = 0.86 * alpha;
  for (let i = 0; i < 18; i++) {
    const phase = (sb.elapsed * 0.45 + i * 0.19) % 1;
    const ex = cx + Math.sin(sb.elapsed * 1.4 + i * 2.1) * (drawW * 0.22) + (i - 9) * (drawW * 0.013);
    const ey = cy + drawH * 0.18 - phase * (drawH * 0.68);
    ctx.fillStyle = i % 2 === 0 ? '#fef08a' : '#fb923c';
    ctx.fillRect(Math.round(ex), Math.round(ey), 2, 2);
  }

  // 苍穹诗句高亮金底绶带浮刻（#208 §1：深空星云下清晰锐利，小屏自适应不遮挡技能栏）
  const dispBldCount = sectSil ? (sectSil.totalBuildingCount || sectSil.buildingCount) : 0;
  const dispCropCount = sectSil ? (sectSil.totalCropCount || sectSil.cropCount) : 0;
  const caption = sectSil
    ? `「 ${sectSil.sectName} · ${dispBldCount}座殿宇${dispCropCount > 0 ? `与${dispCropCount}畦灵田` : ''}映彻星穹 · 归宗一战 」`
    : '「 旧世已灭，残火长明 · 归宗一战 」';
  const fontSize = fitScale < 0.82 ? 12 : 14;
  ctx.font = `bold ${fontSize}px "Microsoft YaHei", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const capY = Math.min(H - 96, Math.round(cy + drawH * 0.5 + 18));
  const textW = Math.min(W - 48, Math.ceil(ctx.measureText(caption).width));
  const pillW = textW + 28;
  const pillH = fontSize + 12;
  const pillX = Math.round(cx - pillW * 0.5);
  const pillY = Math.round(capY - pillH * 0.5);

  ctx.globalAlpha = 0.94 * alpha;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.76)';
  ctx.fillRect(pillX, pillY, pillW, pillH);
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

  ctx.globalAlpha = 0.98 * alpha;
  ctx.fillStyle = '#020617';
  ctx.fillText(caption, cx + 1, capY + 1, W - 64);
  if (!reducedFlash) {
    ctx.shadowColor = 'rgba(250, 204, 21, 0.65)';
    ctx.shadowBlur = 8;
  }
  ctx.fillStyle = '#fef9c3';
  ctx.fillText(caption, cx, capY, W - 64);
  ctx.restore();
}

function renderApexCrystals(ctx, sb) {
  if (!sb.apexTrial || !sb.apex?.crystals?.length) return;
  const boss = sb.boss;
  const spr = SPRITE_CACHE.law_crystal;
  for (const cr of sb.apex.crystals) {
    if (cr.hp <= 0) continue;
    // 晶核与星主核心之间的紫金虚空汲能光链
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 121, 249, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cr.x, cr.y);
    ctx.lineTo(boss.x, boss.y);
    ctx.stroke();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(cr.x, cr.y);
    ctx.lineTo(boss.x, boss.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.translate(Math.round(cr.x), Math.round(cr.y));
    ctx.rotate(sb.elapsed * 1.6 + cr.index * 2);
    if (spr) ctx.drawImage(spr, -18, -18, 36, 36);
    if (cr.hitFlash > 0) {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-14, -14, 28, 28);
    }
    ctx.restore();

    // 晶核血条与名牌
    const bw = 54;
    const bx = Math.round(cr.x - bw * 0.5);
    const by = Math.round(cr.y - 28);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
    ctx.fillRect(bx, by, bw, 5);
    ctx.fillStyle = '#e879f9';
    ctx.fillRect(bx, by, Math.round(bw * clamp(cr.hp / cr.maxHp, 0, 1)), 5);
    ctx.font = 'bold 10px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fef08a';
    ctx.fillText(`◆ ${cr.name}`, Math.round(cr.x), by - 4);
  }
}

function renderApexCompanions(ctx, sb) {
  if (!sb.apexTrial || !sb.apex?.companionShips?.length) return;
  const spr = SPRITE_CACHE.qilin_wing || SPRITE_CACHE.cruiser;
  for (const cs of sb.apex.companionShips) {
    ctx.save();
    ctx.translate(Math.round(cs.x), Math.round(cs.y));
    // 誓约星光外环
    ctx.strokeStyle = cs.color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 22, sb.elapsed * 2, sb.elapsed * 2 + Math.PI * 1.5);
    ctx.stroke();

    ctx.rotate(cs.angle);
    if (spr) ctx.drawImage(spr, -16, -13, 32, 26);
    ctx.restore();

    ctx.font = 'bold 10px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = cs.color;
    ctx.fillText(`◆ ${cs.name}·${cs.shipName}`, Math.round(cs.x), Math.round(cs.y - 24));
  }
}

function renderSubTitan(ctx, sb) {
  const st = sb.subTitan;
  if (!st || st.hp <= 0) return;
  const hull = SPRITE_CACHE.bosses[sb.theme.idx];
  const spireSpr = SPRITE_CACHE.spires[sb.theme.idx];

  ctx.save();
  ctx.translate(Math.round(st.x), Math.round(st.y));
  ctx.save();
  ctx.rotate(st.rot);
  if (hull) ctx.drawImage(hull, -46, -46, 92, 92);
  ctx.fillStyle = st.hitFlash > 0 ? '#ffffff' : '#c084fc';
  ctx.globalAlpha = 0.48;
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, TWO_PI);
  ctx.fill();
  ctx.restore();

  if (st.shield > 1) {
    ctx.strokeStyle = st.shieldFlash > 0.1 ? '#ffffff' : '#c084fc';
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, st.shieldRadius, 0, TWO_PI);
    ctx.stroke();
  }
  ctx.restore();

  for (const sp of st.spires) {
    if (sp.hp <= 0 || !spireSpr) continue;
    ctx.save();
    ctx.translate(Math.round(sp.x), Math.round(sp.y));
    ctx.rotate(sp.aimAngle);
    ctx.drawImage(spireSpr, -9, -9, 18, 18);
    ctx.restore();
  }

  // 副泰坦头顶专属血盾条与名牌
  const bw = 76;
  const bx = Math.round(st.x - bw * 0.5);
  const by = Math.round(st.y - 66);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  ctx.fillRect(bx, by, bw, 5);
  ctx.fillStyle = '#f43f5e';
  ctx.fillRect(bx, by, Math.round(bw * clamp(st.hp / st.maxHp, 0, 1)), 5);
  if (st.maxShield > 0 && st.shield > 0) {
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(bx, by + 6, Math.round(bw * clamp(st.shield / st.maxShield, 0, 1)), 3);
  }
  ctx.font = 'bold 10px "Microsoft YaHei", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3e8ff';
  ctx.fillText('◇ 护卫副泰坦', Math.round(st.x), by - 4);
}

function renderBoss(ctx, sb) {
  const boss = sb.boss;
  if (!boss || boss.hiddenByZone || (boss.hp <= 0 && sb.victorySeq && sb.victorySeq.timer > 0.32)) return;

  const hull = SPRITE_CACHE.bosses[sb.theme.idx];
  const spireAliveSpr = SPRITE_CACHE.spires[sb.theme.idx];
  const spireDeadSpr = SPRITE_CACHE.spire_destroyed;

  ctx.save();
  ctx.translate(Math.round(boss.x), Math.round(boss.y));

  // 外围逆旋戴森能量符文星环
  ctx.save();
  ctx.rotate(-boss.rot * 1.6);
  ctx.strokeStyle = boss.phase >= 2 ? 'rgba(244, 63, 94, 0.55)' : 'rgba(250, 204, 21, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a0 = (i * Math.PI) / 3 + 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, 74, a0, a0 + 0.78);
    ctx.stroke();
  }
  ctx.restore();

  // 140×140 巨型像素泰坦母舰主船体
  ctx.save();
  ctx.rotate(boss.rot);
  if (hull) {
    ctx.drawImage(hull, -70, -70, 140, 140);
  }
  // 奇点核心脉动光辉
  const corePulse = 11 + Math.sin(sb.elapsed * (boss.phase >= 2 ? 12 : 6)) * 3.5;
  ctx.fillStyle = boss.hitFlash > 0 ? '#ffffff' : sb.theme.bossCore;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.arc(0, 0, corePulse * 1.8, 0, TWO_PI);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-3, -3, 6, 6);

  // 低血量动态熔裂战损纹
  if (boss.hp < boss.maxHp * 0.6) {
    ctx.strokeStyle = boss.hp < boss.maxHp * 0.3 ? '#fef08a' : '#f97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -18); ctx.lineTo(-8, -4); ctx.lineTo(14, -22);
    ctx.moveTo(22, 16); ctx.lineTo(6, 5); ctx.lineTo(-18, 28);
    ctx.stroke();
  }

  // 超新星引爆瞬间的刺目白热裂纹
  if (sb.victorySeq) {
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();

  // 渲染 6 座挂载轨道武器炮塔
  for (const sp of boss.spires) {
    ctx.save();
    ctx.translate(Math.round(sp.x), Math.round(sp.y));
    if (sp.hp > 0) {
      ctx.rotate(sp.aimAngle);
      if (spireAliveSpr) ctx.drawImage(spireAliveSpr, -11, -11, 22, 22);
      if (sp.chargeGlow > 0.1) {
        ctx.fillStyle = `rgba(254, 240, 138, ${sp.chargeGlow.toFixed(2)})`;
        ctx.fillRect(6, -3, 8, 6);
      }
      if (sp.hitFlash > 0) {
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-10, -10, 20, 20);
      }
    } else if (spireDeadSpr) {
      ctx.drawImage(spireDeadSpr, -11, -11, 22, 22);
    }
    ctx.restore();

    if (sp.hp > 0 && sp.hp < sp.maxHp) {
      const bw = 22;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(Math.round(sp.x - bw * 0.5), Math.round(sp.y - 17), bw, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(Math.round(sp.x - bw * 0.5), Math.round(sp.y - 17), Math.round(bw * clamp(sp.hp / sp.maxHp, 0, 1)), 3);
    }
  }

  // 双层同心旋转行星能量护盾环
  if (boss.shield > 1) {
    const shPct = clamp(boss.shield / boss.maxShield, 0, 1);
    const shCol = boss.shieldFlash > 0.1 ? '#ecfeff' : sb.theme.shieldCol;
    ctx.save();
    ctx.translate(Math.round(boss.x), Math.round(boss.y));

    // 半透明能量穹顶
    ctx.fillStyle = shCol;
    ctx.globalAlpha = 0.08 + boss.shieldFlash * 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, boss.shieldRadius, 0, TWO_PI);
    ctx.fill();

    // 内外双层旋转六边形能量护盾弧（护盾越残缺，缺口越大）
    const arcSegs = 6;
    const arcSpan = (TWO_PI / arcSegs) * (0.36 + shPct * 0.52);
    ctx.strokeStyle = shCol;
    ctx.globalAlpha = 0.65 + boss.shieldFlash * 0.35;
    ctx.lineWidth = 3;
    for (let i = 0; i < arcSegs; i++) {
      const a0 = boss.shieldRot + (i / arcSegs) * TWO_PI;
      ctx.beginPath();
      ctx.arc(0, 0, boss.shieldRadius, a0, a0 + arcSpan);
      ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.45 + boss.shieldFlash * 0.35;
    for (let i = 0; i < arcSegs; i++) {
      const a0 = -boss.shieldRot * 1.4 + (i / arcSegs) * TWO_PI;
      ctx.beginPath();
      ctx.arc(0, 0, boss.shieldRadius + 7, a0, a0 + arcSpan * 0.72);
      ctx.stroke();
    }

    // 受击弧闪光
    if (boss.shieldFlash > 0.05) {
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = boss.shieldFlash;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, boss.shieldRadius, boss.shieldHitAngle - 0.52, boss.shieldHitAngle + 0.52);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 绯红歼灭死光（预警红线 / 横扫超级死光）
  const dr = boss.deathRay;
  if (dr.state === 'telegraph' || dr.state === 'firing') {
    const rayLen = 2100;
    const x2 = boss.x + Math.cos(dr.angle) * rayLen;
    const y2 = boss.y + Math.sin(dr.angle) * rayLen;
    ctx.save();
    if (dr.state === 'telegraph') {
      const blink = 0.45 + 0.55 * Math.sin(sb.elapsed * 32);
      ctx.strokeStyle = `rgba(244, 63, 94, ${blink.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      // 充能红核
      const cr = 10 + (1 - dr.timer / 1.2) * 22;
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(244, 63, 94, ${(0.45 + blink * 0.4).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, cr, 0, TWO_PI);
      ctx.fill();
    } else {
      const jitter = Math.sin(sb.elapsed * 55) * 4;
      ctx.lineCap = 'round';
      // 外层绯红死光晕
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.45)';
      ctx.lineWidth = 44 + jitter;
      ctx.beginPath(); ctx.moveTo(boss.x, boss.y); ctx.lineTo(x2, y2); ctx.stroke();
      // 中层烈焰红束
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 26 + jitter * 0.5;
      ctx.stroke();
      // 炽白核线
      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 10;
      ctx.stroke();
      // 发射源眩光球
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, 24 + jitter * 0.4, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }
}

function renderCoopShipsAndBeams(ctx, sb) {
  const coop = sb?.coop;
  if (!coop) return;

  // 1) 若本机为联机客机，独立渲染房主主旗舰（含血盾条与呼号）
  if (!coop.isRunHost && coop.hostFlagship && SPRITE_CACHE.flagship) {
    const hf = coop.hostFlagship;
    const fSpr = SPRITE_CACHE.flagship;
    ctx.save();
    ctx.translate(Math.round(hf.x), Math.round(hf.y));
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, TWO_PI);
    ctx.stroke();
    const special=hf.bodyFlight
      ? drawSwordTraveler(ctx,hf,hf.angle || 0,sb.elapsed)
      : drawCommandVessel(ctx,hf,sb.elapsed);
    if (!special) {
      ctx.rotate(hf.angle || 0);
      ctx.drawImage(fSpr, -fSpr.width * 0.6, -fSpr.height * 0.6, fSpr.width * 1.2, fSpr.height * 1.2);
    }
    ctx.restore();

    const bw = 56;
    const bx = Math.round(hf.x - bw * 0.5);
    const by = Math.round(hf.y - 42);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = '#34d399';
    ctx.fillRect(bx, by, Math.round(bw * clamp((hf.hp || 1) / Math.max(1, hf.maxHp || 1), 0, 1)), 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(bx, by + 5, Math.round(bw * clamp((hf.shield || 0) / Math.max(1, hf.maxShield || 1), 0, 1)), 2);
    ctx.font = 'bold 10px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fde047';
    ctx.fillText(hf.bodyFlight ? '[御剑主将]' : '[联机主旗舰]', Math.round(hf.x), by - 4);
  }

  // 2) 渲染全部远端联机仙友（护航仙舟僚舰 或 附着于旗舰的双联副炮塔）
  const wingSpr = SPRITE_CACHE.cruiser || SPRITE_CACHE.qilin_wing || SPRITE_CACHE.flagship;
  for (const rs of coop.remoteShips.values()) {
    const col = rs.color || '#38f9d7';
    ctx.save();
    ctx.translate(Math.round(rs.x), Math.round(rs.y));
    if (rs.role === 'flagship_gunner') {
      // 双联重型等离子副炮塔（独立旋转指向炮手瞄准角）
      ctx.rotate(rs.angle || 0);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-8, -11, 20, 22);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-8, -11, 20, 22);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(4, -8, 18, 4);
      ctx.fillRect(4, 4, 18, 4);
      ctx.fillStyle = col;
      ctx.fillRect(-3, -3, 6, 6);
    } else {
      // 敏捷护航仙舟僚舰 + 专属队友色光环与尾焰
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TWO_PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.rotate(rs.angle || 0);
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.6;
      ctx.fillRect(-26, -3, 10, 6);
      ctx.globalAlpha = 1;
      if (wingSpr) ctx.drawImage(wingSpr, -20, -16, 40, 32);
    }
    ctx.restore();

    ctx.font = 'bold 10px "Microsoft YaHei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const callsign = rs.role === 'flagship_gunner' ? `[副炮官] ${rs.nickname}` : `[僚舰] ${rs.nickname}`;
    ctx.fillStyle = 'rgba(2,6,23,0.85)';
    ctx.fillText(callsign, Math.round(rs.x) + 1, Math.round(rs.y - (rs.role === 'flagship_gunner' ? 46 : 27)));
    ctx.fillStyle = col;
    ctx.fillText(callsign, Math.round(rs.x), Math.round(rs.y - (rs.role === 'flagship_gunner' ? 47 : 28)));
  }

  // 3) 渲染副炮塔重型激光弧与主炮联机光束
  for (const bm of coop.remoteBeams || []) {
    const fade = clamp(bm.life / Math.max(0.05, bm.maxLife || 0.16), 0, 1);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = fade * 0.55;
    ctx.strokeStyle = bm.col || '#fde047';
    ctx.lineWidth = (bm.width || 5) * 2.1 * fade;
    ctx.beginPath();
    ctx.moveTo(bm.x1, bm.y1);
    ctx.lineTo(bm.x2, bm.y2);
    ctx.stroke();

    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, (bm.width || 5) * 0.55 * fade);
    ctx.beginPath();
    ctx.moveTo(bm.x1, bm.y1);
    ctx.lineTo(bm.x2, bm.y2);
    ctx.stroke();
    ctx.restore();
  }
}

function renderFlagship(ctx, sb) {
  const f = sb.flagship;
  const isCoopGuest = !!(sb.coop && !sb.coop.isRunHost);
  const isGuestGunner = isCoopGuest && sb.coop.role === 'flagship_gunner';
  const spr = isCoopGuest && !isGuestGunner
    ? (SPRITE_CACHE.cruiser || SPRITE_CACHE.flagship)
    : SPRITE_CACHE.flagship;
  if (!f || !spr) return;

  // 若本机为客机「旗舰副炮与灵盾官」，仅在房主旗舰甲板上绘制双联重型旋转炮塔与瞄准引线
  if (isGuestGunner) {
    ctx.save();
    ctx.translate(Math.round(f.x), Math.round(f.y));
    ctx.rotate(f.angle);
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(420, 0);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-9, -12, 22, 24);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2;
    ctx.strokeRect(-9, -12, 22, 24);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(6, -9, 20, 5);
    ctx.fillRect(6, 4, 20, 5);
    ctx.fillStyle = '#38f9d7';
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
    return;
  }

  // 先渲染 Q 键「太初歼星主炮」蓄力漩涡 / 48px 贯穿全屏金青主炮光束
  const beam = f.starBeam;
  if (beam.state !== 'idle') {
    const mx = f.x + Math.cos(beam.angle) * 28;
    const my = f.y + Math.sin(beam.angle) * 28;
    ctx.save();
    if (beam.state === 'charge') {
      const prog = 1 - clamp(beam.timer / 0.40, 0, 1);
      const r = 46 * (1 - prog * 0.65);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mx, my, r, sb.elapsed * 10, sb.elapsed * 10 + Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = '#38f9d7';
      ctx.globalAlpha = 0.55 + prog * 0.45;
      ctx.beginPath();
      ctx.arc(mx, my, 8 + prog * 14, 0, TWO_PI);
      ctx.fill();
      // 细微瞄准引光
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(beam.angle) * 1400, my + Math.sin(beam.angle) * 1400);
      ctx.stroke();
    } else if (beam.state === 'firing') {
      const fade = clamp(beam.timer / 0.25, 0, 1);
      const pulse = Math.sin(sb.elapsed * 64) * 5;
      const x2 = mx + Math.cos(beam.angle) * 2200;
      const y2 = my + Math.sin(beam.angle) * 2200;
      ctx.lineCap = 'round';
      ctx.globalAlpha = fade * 0.44;
      ctx.strokeStyle = '#38f9d7';
      ctx.lineWidth = (66 + pulse) * fade;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(x2, y2); ctx.stroke();

      ctx.globalAlpha = fade * 0.88;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = (48 + pulse * 0.6) * fade; // 48px 毁天灭地金青歼星主炮！
      ctx.stroke();

      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 22 * fade;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 9 * fade;
      ctx.stroke();

      // 炮口高能喷发花环
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(mx, my, (28 + pulse * 0.5) * fade, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(Math.round(f.x), Math.round(f.y));

  // 旋转轨道护盾环（碧玉流光 / 御剑突袭紫金剑意环）
  if (f.shield > 1 || f.overchargeTimer > 0 || f.vanguardBuff > 0) {
    const shCol = f.overchargeTimer > 0 ? '#fde047' : (f.vanguardBuff > 0 ? '#e879f9' : '#38f9d7');
    const shAlpha = (f.overchargeTimer > 0 || f.vanguardBuff > 0) ? 0.88 : (0.38 + f.shieldFlash * 0.55);
    ctx.save();
    ctx.rotate(sb.elapsed * 1.9);
    ctx.strokeStyle = shCol;
    ctx.globalAlpha = shAlpha;
    ctx.lineWidth = f.overchargeTimer > 0 ? 3.5 : 2;
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI * 0.5 + 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, 34, a0, a0 + 1.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (!isCoopGuest && (sb.bodyFlight
    ? drawSwordTraveler(ctx, sb, f.angle, sb.elapsed, f.invuln)
    : drawCommandVessel(ctx,f,sb.elapsed))) {
    ctx.restore();
    return;
  }

  ctx.rotate(f.angle);

  // 双碧玉离子推进尾焰
  const spd = Math.hypot(f.vx, f.vy);
  const flameLen = 10 + (spd / 380) * 18 + Math.sin(sb.elapsed * 42) * 4;
  for (const sy of [-6, 6]) {
    ctx.fillStyle = 'rgba(56, 249, 215, 0.52)';
    ctx.fillRect(-30 - flameLen, sy - 3, flameLen + 6, 6);
    ctx.fillStyle = '#ecfeff';
    ctx.fillRect(-28 - flameLen * 0.65, sy - 1.5, flameLen * 0.65 + 4, 3);
  }

  // 无敌瞬移闪烁微透明
  if (f.invuln > 0) {
    ctx.globalAlpha = 0.72 + 0.25 * Math.sin(sb.elapsed * 45);
  }
  ctx.drawImage(spr, -spr.width * 0.6, -spr.height * 0.6, spr.width * 1.2, spr.height * 1.2);

  if (f.hitFlash > 0) {
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(-26, -18, 52, 36);
  }
  ctx.restore();
}

function renderOpeningDimCannon(ctx, sb) {
  const b = sb.dimCannonBeam;
  if (!b || b.timer <= 0) return;
  const fade = clamp(b.timer / b.maxTimer, 0, 1);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalAlpha = fade * 0.45;
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 74 * fade;
  ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();

  ctx.globalAlpha = fade * 0.9;
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 36 * fade;
  ctx.stroke();

  ctx.globalAlpha = fade;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14 * fade;
  ctx.stroke();
  ctx.restore();
}

function renderProjectiles(ctx, sb) {
  for (const p of sb.projectiles) {
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y));
    if (drawFleetRound(ctx,p)) { ctx.restore(); continue; }
    if (p.kind==='sky_shard') {
      const art=frontSprite('shard');
      ctx.imageSmoothingEnabled=false;
      ctx.rotate(p.angle);
      ctx.drawImage(art,-18,-9,37,19);
    } else if (p.kind === 'railgun' || p.kind === 'sword_laser' || p.kind === 'alpha_laser' || p.kind === 'gold_lance' || p.kind === 'e_laser') {
      ctx.rotate(p.angle);
      const len = p.kind === 'alpha_laser' ? 24 : p.kind === 'gold_lance' ? 20 : p.kind === 'railgun' ? 16 : 12;
      const th = p.kind === 'alpha_laser' ? 4 : 3;
      ctx.fillStyle = p.col;
      ctx.fillRect(-len * 0.6, -th * 0.5, len, th);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-len * 0.35, -1, len * 0.75, 2);
    } else if (p.kind === 'torpedo' || p.kind === 'sword_bolt' || p.kind === 'e_missile') {
      ctx.rotate(p.angle);
      ctx.fillStyle = p.col;
      ctx.fillRect(-7, -2.5, 13, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, -1.5, 6, 3);
    } else {
      // 等离子球 / 弹幕环能量核
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 1.5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -2, 4, 4);
    }
    ctx.restore();
  }
}

function renderCelestialSwords(ctx, sb) {
  const spr = SPRITE_CACHE.celestial_sword;
  if (!spr || sb.celestialSwords.length === 0) return;
  for (const sw of sb.celestialSwords) {
    ctx.save();
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);
    // 剑光残影拖尾
    ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
    ctx.fillRect(-34, -4, 34, 8);
    ctx.drawImage(spr, -18, -6, 36, 12);
    ctx.restore();
  }
}

function renderShockwaves(ctx, sb) {
  for (const s of sb.shockwaves) {
    const t = 1 - clamp(s.life / s.maxLife, 0, 1);
    const r = lerp(s.r0, s.r1, 1 - Math.pow(1 - t, 2.2));
    const alpha = clamp(1 - t, 0, 1);
    ctx.save();
    ctx.strokeStyle = s.col;
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineWidth = Math.max(1.5, s.width * (1 - t * 0.6));
    ctx.beginPath();
    ctx.arc(Math.round(s.x), Math.round(s.y), Math.max(1, r), 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }
}

function renderFloats(ctx, sb) {
  if (sb.floats.length === 0) return;
  ctx.save();
  ctx.font = 'bold 13px "Microsoft YaHei", system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const fl of sb.floats) {
    ctx.globalAlpha = clamp(fl.life / Math.min(0.45, fl.maxLife), 0, 1);
    ctx.fillStyle = '#020617';
    ctx.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
    ctx.fillStyle = fl.col;
    ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
  }
  ctx.restore();
}

function renderOffscreenBossIndicator(ctx, W, H, sb, camLeft, camTop) {
  const boss = sb.boss;
  if (!boss || boss.hp <= 0) return;
  const sx = boss.x - camLeft;
  const sy = boss.y - camTop;
  if (sx >= 60 && sx <= W - 60 && sy >= 60 && sy <= H - 60) return;

  const ang = Math.atan2(sy - H * 0.5, sx - W * 0.5);
  const edgeX = clamp(W * 0.5 + Math.cos(ang) * (W * 0.44), 56, W - 56);
  const edgeY = clamp(H * 0.5 + Math.sin(ang) * (H * 0.40), 96, H - 96);

  ctx.save();
  ctx.translate(Math.round(edgeX), Math.round(edgeY));
  ctx.rotate(ang);
  ctx.fillStyle = '#f43f5e';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-10, -9);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderTacticalRadar(ctx, W, H, sb) {
  const rw = 136;
  const rh = 88;
  const rx = W - rw - 14;
  const ry = H - rh - 14;

  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 24, 0.72)';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = 'rgba(56, 249, 215, 0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  // 十字星轨参考线
  ctx.fillStyle = 'rgba(56, 249, 215, 0.14)';
  ctx.fillRect(rx + 1, ry + Math.round(rh * 0.5), rw - 2, 1);
  ctx.fillRect(rx + Math.round(rw * 0.5), ry + 1, 1, rh - 2);

  const sx = (x) => rx + clamp(x / ARENA_W, 0, 1) * (rw - 6) + 3;
  const sy = (y) => ry + clamp(y / ARENA_H, 0, 1) * (rh - 6) + 3;

  // 空间虫洞（友军蓝金 / 敌军紫点）
  for (const wh of sb.wormholes) {
    ctx.fillStyle = wh.team === 'ally' ? '#38bdf8' : '#c084fc';
    ctx.fillRect(Math.round(sx(wh.x)) - 2, Math.round(sy(wh.y)) - 2, 4, 4);
  }
  // 双子护卫副泰坦紫金点
  if (sb.subTitan && sb.subTitan.hp > 0) {
    const stx = Math.round(sx(sb.subTitan.x));
    const sty = Math.round(sy(sb.subTitan.y));
    ctx.fillStyle = '#c084fc';
    ctx.fillRect(stx - 2, sty - 2, 5, 5);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(stx - 1, sty - 1, 2, 2);
  }
  // 友军星舰碧点
  ctx.fillStyle = '#34d399';
  for (const al of sb.allies) {
    ctx.fillRect(Math.round(sx(al.x)) - 1, Math.round(sy(al.y)) - 1, 2, 2);
  }
  // 联机队友僚舰/主旗舰雷达定位点
  if (sb.coop) {
    if (!sb.coop.isRunHost && sb.coop.hostFlagship) {
      const hx = Math.round(sx(sb.coop.hostFlagship.x));
      const hy = Math.round(sy(sb.coop.hostFlagship.y));
      ctx.fillStyle = '#fde047';
      ctx.fillRect(hx - 2, hy - 2, 5, 5);
    }
    for (const rs of sb.coop.remoteShips.values()) {
      ctx.fillStyle = rs.color || '#67e8f9';
      ctx.fillRect(Math.round(sx(rs.x)) - 2, Math.round(sy(rs.y)) - 2, 4, 4);
    }
  }
  // 敌方星舰红点
  ctx.fillStyle = '#fb7185';
  for (const en of sb.enemies) {
    ctx.fillRect(Math.round(sx(en.x)) - 1, Math.round(sy(en.y)) - 1, 2, 2);
  }
  if (sb.boss?.hiddenByZone) {
    for (const obj of sb.asteroids || sb.derelicts || [sb.tradeStation]) {
      if (!obj || obj.salvaged) continue;
      const x = Math.round(sx(obj.x)), y = Math.round(sy(obj.y));
      const size = obj === sb.tradeStation ? 6 : obj.grantsShip ? 4 : 2;
      ctx.strokeStyle = obj.grantsShip ? '#f6cd69' : obj.coreCol || '#72ddfa';
      ctx.lineWidth = 1;
      ctx.strokeRect(x - size / 2, y - size / 2, size, size);
    }
  }
  // 泰坦母舰闪烁金红大标
  if (sb.boss.hp > 0) {
    const bx = Math.round(sx(sb.boss.x));
    const by = Math.round(sy(sb.boss.y));
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(bx - 3, by - 3, 6, 6);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(bx - 1, by - 1, 2, 2);
  }
  // 玩家旗舰青白定位点
  SpaceOps.radarMark(ctx,sb,sx,sy);
  frontRadar(ctx,sb,sx,sy);
  const fx = Math.round(sx(sb.flagship.x));
  const fy = Math.round(sy(sb.flagship.y));
  ctx.fillStyle = '#38f9d7';
  ctx.fillRect(fx - 2, fy - 2, 5, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx - 1, fy - 1, 3, 3);

  ctx.font = 'bold 9px "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.fillText('深空战术星图', rx + 5, ry + 11);
  ctx.restore();
}

function renderScreenPostFX(ctx, W, H, sb, game) {
  const reducedFlash = !!game?.a11y?.reducedFlash;

  // 受击红晕边缘警示（尊重 reducedFlash 护眼弱闪）
  if (sb.vignetteFlash > 0.01) {
    const vigAlpha = sb.vignetteFlash * (reducedFlash ? 0.25 : 0.55);
    const g = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.25, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    g.addColorStop(0, 'rgba(225, 29, 72, 0)');
    g.addColorStop(1, `rgba(225, 29, 72, ${vigAlpha.toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // 全屏超新星白金 / 降维紫金闪屏（开启 reducedFlash 后大幅柔和化避免刺目白闪）
  if (sb.screenFlash > 0.01) {
    ctx.save();
    ctx.globalAlpha = reducedFlash
      ? clamp(sb.screenFlash * 0.22, 0, 0.18)
      : clamp(sb.screenFlash, 0, 0.92);
    ctx.fillStyle = sb.screenFlashCol || '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Boss 击破后的星海大捷横幅
  if (sb.victorySeq && sb.victorySeq.timer > 0.32) {
    const alpha = clamp((sb.victorySeq.timer - 0.32) / 0.28, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    const bandY = Math.round(H * 0.39);
    ctx.fillStyle = 'rgba(4, 10, 26, 0.84)';
    ctx.fillRect(0, bandY - 44, W, 96);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, bandY - 44, W, 2);
    ctx.fillRect(0, bandY + 50, W, 2);

    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = '#020617';
    ctx.fillText('✦ 星 海 大 捷 · 超 新 星 凯 旋 ✦', W * 0.5 + 2, bandY + 6);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('✦ 星 海 大 捷 · 超 新 星 凯 旋 ✦', W * 0.5, bandY + 4);
    ctx.font = 'bold 15px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = '#020617';
    ctx.fillText(`【${sb.targetNode?.name || '目标星域'}】轨道泰坦彻底陨落，星域已纳入宗门版图！（按 Space/Esc 立即凯旋）`, W * 0.5 + 1, bandY + 35);
    ctx.fillStyle = '#5eead4';
    ctx.fillText(`【${sb.targetNode?.name || '目标星域'}】轨道泰坦彻底陨落，星域已纳入宗门版图！（按 Space/Esc 立即凯旋）`, W * 0.5, bandY + 34);
    ctx.restore();
  }
}
