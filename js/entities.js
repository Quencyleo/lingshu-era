import { fireBolt, guardVictory, markParticipation } from './sentries.js';
import { turnForHome } from './rout.js';
import { stackGroundGoods, shareBurst } from './stockyard.js';
import * as Forestry from './forestry.js';
import { siteAt, restoreAt } from './frontierSites.js';
import { isCavernChest, operateCavernChest, registerCavernTrials } from './cavernTrials.js';
// 实体系统：掌门修仙与生存(潜行/篝火温暖)、门人自治AI(修缮/等级/顿悟/青云游商)、山海灵兽契约与灵脉共鸣、旧世尸潮、镇界妖王二阶段、城防与亲征攻城战
import * as CFG from './config.js';
import {
  TILE_SIZE, CROPS, EQUIPMENT, BUILDINGS, REALMS, BEAST_SPECIES, SEASONS,
  ENEMY_TYPES, ARMY_UNITS, DISCIPLE_NAMES, DISCIPLE_BACKGROUNDS, DISCIPLE_TRAITS
} from './config.js';
import {
  CHUNK_SIZE, isTileBlocked, hasMountainRock, clearMountainRock, findReachableSpawn,
  getTile, markTileDirty, syncBuildingIndexForTile, syncCropIndexForTile,
  forEachLoadedTile, forEachBuildingTile, forEachTilledTile, ensureChunk,
  getBuildingAnchorTile, removeMultiTileBuilding, recomputeMultiBlockStructures,
  SAFE_ZONE_RADIUS_TILES, getSafeZoneCenter, isInSafeZone
} from './world.js';
import { watchProtection } from './nightWatch.js';
import { recordInjury, updateInfirmary } from './infirmary.js';
import { withdrawInvadingProbeOnRescue, guardProbeSite } from './raidDirector.js';
import { concedeBreachedPassOnRescue } from './passSiege.js';
import { openNpcDialogue } from './portraits.js';
import { getCosmicRelicModifiers, getNgPlusModifiers } from './cosmos.js';
import { getArmyUpgradeModifiers, cleanupAllyReinforcements } from './factions.js';
import { getActiveBondOaths, getCompanionOathBuff } from './bonds.js';
import {
  recordDiscipleInteraction, recordDiscipleFallen, grantDiscipleXp,
  ensureDiscipleLifeId, getMasterworkPassiveBonuses, isPermanentDisciple,
  cleanupKinshipTemporaryRefs
} from './kinship.js';
import { recordDiscipleFirst, recordDiscipleBuild } from './sectLives.js';
import * as Formation from './formation.js';
import { screenBolt } from './shieldGrid.js';
import * as SiegeOrders from './siegeOrders.js';
import * as SiegeCampaign from './siegeCampaign.js';
import * as Armory from './armory.js';
import * as Cosmos from './cosmos.js';
import * as Traditions from './traditions.js';
import * as Anatomy from './anatomy.js';
import * as ScavengeMod from './scavengeMod.js';
import * as EnemyAI from './enemyAI.js';
import * as RealmPowers from './realmPowers.js';
import * as Farming from './farming.js';
import * as ArtisanMachines from './artisanMachines.js';
import { emitGameEvent, STANDARD_GAME_EVENTS } from './eventBus.js';
import { registerNetCommand, dispatchNetCommand, hasSimulationAuthority, tickEntityBuffs, getEntityBuffModifiers, bindArsenalCombatAnims } from './coreRegistry.js';
import * as Kitchen from './kitchen.js';
import { noteDuty } from './dutyArt.js';
import * as ColonyZones from './colonyZones.js';
import * as SandboxFusion from './sandboxFusion.js';
import * as Ranching from './ranching.js';
import { seedWildlife, wanderIntoChunk } from './wildlife.js';
import * as BossPatterns from './bossPatterns.js';
import * as Duel from './duel.js';
import { cancelField, fieldMove, heldByHost, tickFieldWitnesses } from './duelField.js';
import { tickRealm, onRealmCounter, onRealmImpact } from './duelRealm.js';
import { tickArms, guideBolt, roundImpact, finishRound } from './duelArms.js';
import { scrollPattern, scrollPoint, thunderTargets, swordAngle } from './duelScrolls.js';
import { titanIsFighting, terrainMoveActive } from './titanTerritory.js';
import { isTempered, weaponSeal } from './duelForge.js';
import { recordInvitationWin } from './duelTrials.js';
import { victoryRewards, rollVictoryRewards, battleBatches, scatterTrophies, trophyDelay } from './combatRewards.js';
import { advanceGroundShot, guideFieldShot, onFieldHit, turnRing, blockWithMoon } from './fieldArms.js';
import * as DwarfFortress from './dwarfFortress.js';
import * as LivingWorld from './livingWorld.js';
import * as ColonySim from './colonySim.js';
import {
  updateWildBeastEcology,
  updateTacticalEnemyEcology,
  getWonderPassiveModifiers,
} from './worldDepthAndAi.js';
import * as ResearchSystem from './researchSystem.js';
import * as CoreOverhaul from './coreOverhaul.js';
import { consumeLedgerStock } from './farmEconomy.js';
import { trainingCycle, pulse as practicePulse } from './cultivationPath.js';
import { carries } from './hillSigils.js';
import { registerModuleState } from './saveMigrator.js';
import {
  executeArsenalWeaponAttack,
  updateArsenalProjectilePhysics,
  updateTacticalEnemySpecials
} from './arsenalCatalog.js';
import { isTileProtectedFromDestruction } from './terrainOps.js';
import * as CombatAnim from './combatAnim.js';

bindArsenalCombatAnims(EQUIPMENT?.weapons);
registerCavernTrials(spawnLootBurst);
Forestry.wireForestry(mineResourceTile,spawnLootBurst);

const MAX_MOVE_STEPS = 16;
const MAX_TRACE_TILES = 256;
const DEV_ASSERTIONS = import.meta.env?.DEV || !globalThis.location ||
  ['localhost', '127.0.0.1', '::1', '[::1]'].includes(globalThis.location.hostname);

function setHitStop(game, sec) {
  if (!game || !Number.isFinite(sec) || sec <= 0) return;
  const next = Math.max(Number(game.hitstopTimer) || 0, Number(game.hitStopTimer) || 0, sec);
  game.hitstopTimer = next;
  game.hitStopTimer = next;
}

const SWAYABLE_FLORA_TYPES = new Set([
  'bamboo', 'pine', 'tree', 'oak', 'spirit_tree', 'berry_bush', 'wild_herb', 'wild_mushroom', 'bush',
]);
const FELLABLE_TREE_TYPES = CFG.FELLABLE_TREE_TYPES;
const HEARTH_BUILDING_IDS = new Set(['campfire', 'furnace', 'smelter', 'spirit_furnace']);
const SWORD_FLIGHT_LOW_BUILDINGS = new Set([
  'wood_wall', 'fence', 'palisade', 'wood_gate', 'bamboo_wall', 'barricade',
  'spike_trap', 'belt', 'road', 'bridge', 'auto_door', 'lamp', 'spirit_lamp', 'campfire',
]);

// =========================================================================
// v3.3.0 活体物理世界引擎：草木弹性拨动 / 定向倾倒树干 / 动态天气生态（灵雨自动润田 + 雷雨夜劈岩落灵石）
// =========================================================================
export function nudgeTileSway(game, world, x, y, vx = 0, vy = 0, strength = 1.0) {
  if (!game || !world || !Number.isFinite(x) || !Number.isFinite(y)) return false;
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const tile = getTile(world, tx, ty, false);
  if (!tile) return false;
  const resType = tile.resource?.type || '';
  const hasFlora = SWAYABLE_FLORA_TYPES.has(resType);
  const hasCrop = Boolean(tile.crop);
  const isGrass = !tile.building && !tile.rock && tile.ground === 'grass';
  if (!hasFlora && !hasCrop && !isGrass) return false;

  const dir = Math.abs(vx) >= 1 ? Math.sign(vx) : (Math.abs(vy) >= 1 ? Math.sign(vy) : ((tx + ty) % 2 === 0 ? 1 : -1));
  const impulse = (hasCrop || resType === 'berry_bush' || resType === 'wild_herb' || resType === 'wild_mushroom')
    ? 3.8
    : (hasFlora ? 2.6 : 1.5);
  tile._swayAngle = Number.isFinite(tile._swayAngle) ? tile._swayAngle : 0;
  tile._swayVel = Math.max(-7.5, Math.min(7.5, (Number(tile._swayVel) || 0) + dir * impulse * strength));
  if (!(game._swayingTiles instanceof Set)) game._swayingTiles = new Set();
  if (game._swayingTiles.size < 96 || game._swayingTiles.has(tile)) {
    game._swayingTiles.add(tile);
  }
  return true;
}

export function updateFoliageSway(game, dt) {
  if (!game || !(game._swayingTiles instanceof Set) || game._swayingTiles.size === 0) return;
  const safeDt = Math.max(0.001, Math.min(0.1, Number(dt) || 0.016));
  const simStamp = typeof game.simElapsed === 'number' ? game.simElapsed : null;
  if (simStamp !== null && game._lastSwaySimStamp === simStamp) return;
  if (simStamp !== null) game._lastSwaySimStamp = simStamp;

  for (const tile of Array.from(game._swayingTiles)) {
    if (!tile) {
      game._swayingTiles.delete(tile);
      continue;
    }
    const ang = Number(tile._swayAngle) || 0;
    const vel = Number(tile._swayVel) || 0;
    const accel = -28 * ang - 6.2 * vel;
    const nextVel = vel + accel * safeDt;
    const nextAng = Math.max(-0.48, Math.min(0.48, ang + nextVel * safeDt));
    if (tile._chopShake > 0) tile._chopShake = Math.max(0, tile._chopShake - safeDt);
    if (Math.abs(nextAng) < 0.002 && Math.abs(nextVel) < 0.002 && !(tile._chopShake > 0)) {
      tile._swayAngle = 0;
      tile._swayVel = 0;
      game._swayingTiles.delete(tile);
    } else {
      tile._swayAngle = nextAng;
      tile._swayVel = nextVel;
    }
  }
}

// 倾倒演出只读取砍倒之前的树种。联机旁观者也能看到同方向倒树，不执行砍伐或结算。
export function showFallingTree(game,tile,dir,layer='surface') {
  const type=tile?.resource?.type;
  if (!FELLABLE_TREE_TYPES.has(type)) return;
  if (!Array.isArray(game.fallingTrees)) game.fallingTrees=[];
  game.fallingTrees.push({
    x:(tile.x+.5)*TILE_SIZE,y:(tile.y+1)*TILE_SIZE,tx:tile.x,ty:tile.y,layer,
    old:Forestry.isOldTree(game,tile),type,dir,angle:0,targetAngle:1.48*dir,
    progress:0,life:.86,maxLife:.86,alpha:1,impactDone:false,
    leafColor:type==='bamboo'?'#69db7c':'#4b6c4f',
  });
  if (game.fallingTrees.length>24) game.fallingTrees.shift();
}
export function updateFallingTrees(game, dt) {
  if (!game || !Array.isArray(game.fallingTrees) || game.fallingTrees.length === 0) return;
  const safeDt = Math.max(0.001, Math.min(0.1, Number(dt) || 0.016));
  const simStamp = typeof game.simElapsed === 'number' ? game.simElapsed : null;
  if (simStamp !== null && game._lastFallTreeSimStamp === simStamp) return;
  if (simStamp !== null) game._lastFallTreeSimStamp = simStamp;

  for (let i = game.fallingTrees.length - 1; i >= 0; i--) {
    const ft = game.fallingTrees[i];
    if (!ft) { game.fallingTrees.splice(i, 1); continue; }
    ft.life = Math.max(0, (Number(ft.life) || 0) - safeDt);
    const maxL = Math.max(0.1, Number(ft.maxLife) || 0.72);
    ft.progress = Math.max(0, Math.min(1, 1 - ft.life / maxL));
    const fallPhase = Math.min(1, ft.progress / 0.72);
    const targetAng = Number.isFinite(ft.targetAngle) ? ft.targetAngle : (1.48 * (ft.dir || 1));
    const rebound=fallPhase<1 ? 0 : Math.sin((ft.progress-.72)/.28*Math.PI)*.055;
    ft.angle = targetAng * (fallPhase*fallPhase-rebound);
    if (fallPhase >= 1 && !ft.impactDone) {
      ft.impactDone = true;
      const tipX = ft.x + (ft.dir || 1) * (ft.old?58:47);
      const tipY = ft.y + 4;
      if (!ft.layer || ft.layer===game.activeLayer) {
        game.spawnParticles?.(tipX, tipY, ft.leafColor || '#4b6c4f', 10, { gravity: 180, vyBias: -95, flutter: true });
        game.spawnParticles?.(tipX, tipY + 2, '#c69c6d', 4, { gravity: 240, vyBias: -60 });
        if (game.player && Math.hypot(ft.x-game.player.x,ft.y-game.player.y)<238) {
          game.addScreenShake?.(ft.old?2:1.3);
          game.audio?.play?.('chop',{pitch:ft.type==='bamboo'?.83:.65});
        }
      }
    }
    ft.alpha = ft.progress > 0.72 ? Math.max(0, 1 - (ft.progress - 0.72) / 0.28) : 1;
    if (ft.life <= 0) {
      game.fallingTrees.splice(i, 1);
    }
  }
}

export function triggerWildCliffLightning(game, opts = {}) {
  if (!game || (game.activeLayer || 'surface') !== 'surface') return { ok: false, reason: 'not_surface' };
  const world = game.worlds?.surface;
  const p = game.player;
  if (!world || !p) return { ok: false, reason: 'no_world_or_player' };

  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const ptx = Math.floor(p.x / TILE_SIZE);
  const pty = Math.floor(p.y / TILE_SIZE);
  const sx = Number.isFinite(world.spawnX) ? world.spawnX : 44;
  const sy = Number.isFinite(world.spawnY) ? world.spawnY : 44;

  let chosenRock = null;
  let chosenDropPos = null;
  const candidates = [];
  const scanRad = Math.max(8, Math.min(20, Math.floor(Number(opts.scanRadiusTiles) || 15)));
  const minDistTiles = Number.isFinite(Number(opts.minDistTiles)) ? Number(opts.minDistTiles) : 4;

  for (let dy = -scanRad; dy <= scanRad; dy++) {
    for (let dx = -scanRad; dx <= scanRad; dx++) {
      const d = Math.hypot(dx, dy);
      if (d < minDistTiles || d > scanRad) continue;
      const tx = ptx + dx;
      const ty = pty + dy;
      if (Math.hypot(tx - sx, ty - sy) <= 5.5) continue;
      const tile = getTile(world, tx, ty, false);
      if (!tile || !hasMountainRock(tile) || tile.overheadMountain) continue;
      const adj = findAdjacentWalkableApproach(world, tx, ty, p.x, p.y);
      if (adj) {
        candidates.push({ tile, adj });
      }
    }
  }

  if (candidates.length === 0) return { ok: false, reason: 'no_exposed_cliff' };
  const picked = candidates[Math.floor(Math.min(0.9999, Math.max(0, rng())) * candidates.length)];
  chosenRock = picked.tile;
  chosenDropPos = picked.adj;

  const wx = chosenRock.x * TILE_SIZE + 16;
  const wy = chosenRock.y * TILE_SIZE + 16;
  const dropX = chosenDropPos.x;
  const dropY = chosenDropPos.y;

  game.effects?.push?.({
    type: 'lightning',
    x1: wx + (rng() - 0.5) * 28,
    y1: wy - 280,
    x2: wx,
    y2: wy,
    life: 0.36,
    color: '#a5f3fc',
  });
  game.effects?.push?.({
    type: 'shockwave',
    x: wx,
    y: wy,
    radius: 78,
    life: 0.42,
    maxLife: 0.42,
    color: '#38bdf8',
  });
  game.spawnParticles?.(wx, wy, '#38bdf8', 16, { gravity: 180, vyBias: -135 });
  game.spawnParticles?.(wx, wy - 4, '#fde047', 10, { gravity: 210, vyBias: -145 });
  game.audio?.play?.('lightning');
  game.addScreenShake?.(3.4);

  const orbs = spawnLootBurst(game, dropX, dropY, [['spirit_stone', 1]], { maxOrbsPerEntry: 1 });
  for (const orb of orbs) {
    orb.sparking = true;
    orb.color = '#38f9d7';
  }
  game.spawnFloat?.(dropX, dropY - 24, '天雷淬石 · +灵石', '#7dd3fc');
  game.addLog?.('雷雨夜天雷击中山崖，震落一枚冒着电花的天然灵石！', 'gold');

  return {
    ok: true,
    rockTx: chosenRock.x,
    rockTy: chosenRock.y,
    dropX,
    dropY,
    orbsSpawned: orbs.length,
  };
}

export function updateDynamicWeatherEcology(game, dt) {
  if (!game || (game.activeLayer || 'surface') !== 'surface') return;
  const world = game.worlds?.surface;
  if (!world) return;
  const safeDt = Math.max(0.001, Math.min(0.15, Number(dt) || 0.016));
  const simStamp = typeof game.simElapsed === 'number' ? game.simElapsed : null;
  if (simStamp !== null && game._lastWeatherEcoStamp === simStamp) return;
  if (simStamp !== null) game._lastWeatherEcoStamp = simStamp;

  const wId = String(game.weather?.id || '');
  const isRaining = (game.weather?.rain || 0) > 0 || wId === 'rain' || wId === 'storm' || wId === 'thunder';
  const isNight = (Number(game.timeOfDay) < 5.5 || Number(game.timeOfDay) >= 19.0);
  const isThunderNight = (isRaining && isNight) || wId === 'storm' || wId === 'thunder';

  // 1) 灵雨自动润泽户外已耕灵田（节流每 0.6s 一次，零帧耗！）
  if (isRaining) {
    game._rainWaterAcc = (Number(game._rainWaterAcc) || 0) + safeDt;
    if (game._rainWaterAcc >= 0.6) {
      game._rainWaterAcc = 0;
      forEachTilledTile(world, (tile) => {
        if (!tile || !tile.tilled || tile.overheadMountain) return;
        if (!tile.watered || (tile.moisture || 0) < 0.95) {
          tile.watered = true;
          tile.moisture = 1.0;
          syncCropIndexForTile(world, tile);
        }
      });
    }
  } else {
    game._rainWaterAcc = 0;
  }

  // 2) 雷雨夜偶发天雷劈中野外山崖，震落冒电花的 bonus spirit_stone！
  if (isThunderNight) {
    if (!Number.isFinite(game._wildLightningCd)) {
      game._wildLightningCd = 15 + Math.random() * 10;
    }
    game._wildLightningCd -= safeDt;
    if (game._wildLightningCd <= 0) {
      game._wildLightningCd = 18 + Math.random() * 14;
      triggerWildCliffLightning(game);
    }
  }
}

// 安全动态桥接流域山灵与洞府共鸣模块（零启动竞态，模块就绪后自动激活全部生态/共鸣倍率联动）
let _ecologyMod = null;
import('./ecology.js')
  .then((m) => { _ecologyMod = m; })
  .catch(() => { _ecologyMod = null; });

let _resonanceMod = null;
import('./resonance.js')
  .then((m) => { _resonanceMod = m; })
  .catch(() => { _resonanceMod = null; });

let _expeditionsMod = null;
import('./expeditions.js')
  .then((m) => { _expeditionsMod = m; })
  .catch(() => { _expeditionsMod = null; });

let _vehiclesMod = null;
import('./vehicles.js')
  .then((m) => { _vehiclesMod = m; })
  .catch(() => { _vehiclesMod = null; });

function getEcologyBridge(game) {
  return game?._ecologyMod || _ecologyMod;
}

function getResonanceBridge(game) {
  return game?._resonanceMod || _resonanceMod;
}

function getExpeditionsBridge(game) {
  return game?._expeditionsMod || _expeditionsMod;
}

function getVehiclesBridge(game) {
  return game?._vehiclesMod || _vehiclesMod;
}

function hasBlessingEntry(listOrMap, id) {
  if (!listOrMap) return 0;
  if (Array.isArray(listOrMap)) {
    let stacks = 0;
    for (const item of listOrMap) {
      if (item === id) stacks += 1;
      else if (item && typeof item === 'object' && item.id === id) {
        stacks += Math.max(1, Math.floor(Number(item.stacks || item.level || 1) || 1));
      }
    }
    return stacks;
  }
  if (typeof listOrMap === 'object') {
    const v = listOrMap[id];
    if (v === true) return 1;
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return Math.floor(v);
  }
  return 0;
}

// v3.2.0 统一读取 8 枚上古秘境肉鸽赐福实战修正（同时桥接 Expeditions.getExpeditionBlessingModifiers 与状态兜底）
export function getSafeExpeditionBlessingMods(game) {
  const out = {
    chainLightning: 0,
    chainBounces: 0,
    tripleBlade: 0,
    critNova: 0,
    vampiricShield: 0,
    dashMine: 0,
    frostRing: 0,
    galeFury: 0,
    treasureMagnet: 0,
    speedMult: 1.0,
    atkSpeedMult: 1.0,
    dashCdMult: 1.0,
    lootMult: 1.0,
    magnetMult: 1.0,
  };
  if (!game || typeof game !== 'object') return out;

  const expMod = getExpeditionsBridge(game);
  const expState = game.expeditions || game.expedition || null;
  // v3.2.3 #21：严格门控肉鸽赐福，仅在秘境激活或通关拾取宽限期内生效，离境即彻底失效
  if (typeof expMod?.isBlessingsActive === 'function') {
    if (!expMod.isBlessingsActive(game)) return out;
  } else if (expState && typeof expState === 'object') {
    const inVictoryGrace = expState.phase === 'victory'
      && Number.isFinite(Number(expState.victoryLootGraceTimer))
      && Number(expState.victoryLootGraceTimer) > 0;
    if (expState.active === false && !inVictoryGrace) return out;
  }
  let raw = null;
  if (typeof expMod?.getExpeditionBlessingModifiers === 'function') {
    try { raw = expMod.getExpeditionBlessingModifiers(game); } catch (_) { raw = null; }
  }
  if (raw && raw.active === false) return out;
  const listA = expState?.activeBlessings;
  const listB = expState?.blessings;
  const listC = raw?.activeBlessings || raw?.blessings;

  const countOf = (id, camelKey, extraKeys = []) => {
    let n = 0;
    if (raw && typeof raw === 'object') {
      const rv = raw[id] ?? raw[camelKey];
      if (rv === true) n = Math.max(n, 1);
      else if (typeof rv === 'number' && Number.isFinite(rv) && rv > 0) n = Math.max(n, Math.floor(rv));
      for (const ek of extraKeys) {
        const ev = raw[ek];
        if (ev === true) n = Math.max(n, 1);
        else if (typeof ev === 'number' && Number.isFinite(ev) && ev > 0) n = Math.max(n, 1);
      }
    }
    n = Math.max(n, hasBlessingEntry(listA, id), hasBlessingEntry(listB, id), hasBlessingEntry(listC, id));
    return Math.min(5, n);
  };

  out.chainLightning = countOf('chain_lightning', 'chainLightning', ['chainBounces', 'chainLightningBounces']);
  out.tripleBlade = countOf('triple_blade', 'tripleBlade', ['extraProjectiles', 'tripleShot', 'splitProjectiles']);
  out.critNova = countOf('crit_nova', 'critNova', ['critExplosion', 'critBurnNova']);
  out.vampiricShield = countOf('vampiric_shield', 'vampiricShield', ['lifestealShield', 'shieldOnHit', 'vampShield']);
  out.dashMine = countOf('dash_mine', 'dashMine', ['dashBomb', 'dashMines']);
  out.frostRing = countOf('frost_ring', 'frostRing', ['frostNovaEveryHits', 'frostEvery4Hits']);
  out.galeFury = countOf('gale_fury', 'galeFury');
  out.treasureMagnet = countOf('treasure_magnet', 'treasureMagnet');

  out.chainBounces = out.chainLightning > 0
    ? Math.max(3, Math.min(6, Math.floor(Number(raw?.chainBounces || raw?.chainLightningBounces) || (2 + out.chainLightning))))
    : 0;

  if (out.galeFury > 0) {
    out.speedMult = Math.max(readSafeMult(raw?.speedMult, 1.0, 2.0), 1 + 0.22 * Math.min(2, out.galeFury));
    out.atkSpeedMult = Math.max(readSafeMult(raw?.atkSpeedMult, 1.0, 2.2), 1 + 0.28 * Math.min(2, out.galeFury));
    out.dashCdMult = Math.min(readSafeMult(raw?.dashCdMult, 0.45, 1.0), Math.max(0.55, 1 - 0.25 * Math.min(2, out.galeFury)));
  } else {
    if (typeof raw?.speedMult === 'number' && Number.isFinite(raw.speedMult) && raw.speedMult > 1) {
      out.speedMult = Math.min(2.0, raw.speedMult);
    }
    if (typeof raw?.atkSpeedMult === 'number' && Number.isFinite(raw.atkSpeedMult) && raw.atkSpeedMult > 1) {
      out.atkSpeedMult = Math.min(2.2, raw.atkSpeedMult);
    }
    if (typeof raw?.dashCdMult === 'number' && Number.isFinite(raw.dashCdMult) && raw.dashCdMult > 0 && raw.dashCdMult < 1) {
      out.dashCdMult = Math.max(0.45, raw.dashCdMult);
    }
  }

  if (out.treasureMagnet > 0) {
    out.lootMult = Math.max(readSafeMult(raw?.lootMult, 1.0, 3.0), 2.0);
    out.magnetMult = Math.max(readSafeMult(raw?.magnetMult || raw?.magnetRadiusMult, 1.0, 3.0), 2.0);
  } else {
    if (typeof raw?.lootMult === 'number' && Number.isFinite(raw.lootMult) && raw.lootMult > 1) {
      out.lootMult = Math.min(3.0, raw.lootMult);
    }
    if (typeof raw?.magnetMult === 'number' && Number.isFinite(raw.magnetMult) && raw.magnetMult > 1) {
      out.magnetMult = Math.min(3.0, raw.magnetMult);
    }
    if (typeof raw?.magnetRadiusMult === 'number' && Number.isFinite(raw.magnetRadiusMult) && raw.magnetRadiusMult > 1) {
      out.magnetMult = Math.max(out.magnetMult, Math.min(3.0, raw.magnetRadiusMult));
    }
  }
  return out;
}

// v3.2.0 连斩狂热系统（3 连斩初燃 / 10 连斩·灵刃激荡 / 25 连斩·剑气沸腾）
export function ensureComboStreak(game) {
  if (!game || typeof game !== 'object') {
    return { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
  }
  if (!game.comboStreak || typeof game.comboStreak !== 'object') {
    game.comboStreak = { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
  }
  const cs = game.comboStreak;
  if (!Number.isFinite(cs.count) || cs.count < 0) cs.count = 0;
  if (!Number.isFinite(cs.timer) || cs.timer < 0) cs.timer = 0;
  if (!Number.isFinite(cs.maxTimer) || cs.maxTimer <= 0) cs.maxTimer = 5.5;
  if (!Number.isFinite(cs.best) || cs.best < 0) cs.best = 0;
  cs.tier = cs.count >= 25 ? 3 : (cs.count >= 10 ? 2 : (cs.count >= 3 ? 1 : 0));
  return cs;
}

export function getComboStreakModifiers(game) {
  const cs = ensureComboStreak(game);
  const active = cs.count >= 3 && cs.timer > 0;
  if (!active) {
    return {
      count: cs.count,
      timer: cs.timer,
      maxTimer: cs.maxTimer,
      best: cs.best,
      tier: 0,
      label: '',
      speedMult: 1.0,
      critBonus: 0,
      flameAura: null,
    };
  }
  if (cs.count >= 25) {
    return {
      count: cs.count,
      timer: cs.timer,
      maxTimer: cs.maxTimer,
      best: cs.best,
      tier: 3,
      label: '剑气沸腾',
      speedMult: 1.22,
      critBonus: 0.20,
      flameAura: 'gold_cyan_inferno',
    };
  }
  if (cs.count >= 10) {
    return {
      count: cs.count,
      timer: cs.timer,
      maxTimer: cs.maxTimer,
      best: cs.best,
      tier: 2,
      label: '灵刃激荡',
      speedMult: 1.16,
      critBonus: 0.14,
      flameAura: 'cyan_gold',
    };
  }
  return {
    count: cs.count,
    timer: cs.timer,
    maxTimer: cs.maxTimer,
    best: cs.best,
    tier: 1,
    label: '连斩初燃',
    speedMult: 1.10,
    critBonus: 0.08,
    flameAura: 'gold',
  };
}

export function registerComboKill(game, enemy = null) {
  if (!game || typeof game !== 'object') return null;
  const cs = ensureComboStreak(game);
  const prevTier = cs.tier;
  cs.count += 1;
  cs.timer = cs.maxTimer || 5.5;
  cs.best = Math.max(cs.best || 0, cs.count);
  cs.tier = cs.count >= 25 ? 3 : (cs.count >= 10 ? 2 : (cs.count >= 3 ? 1 : 0));
  const p = game.player;
  if (p) {
    p.comboStreakCount = cs.count;
    p.comboAuraTier = cs.tier;
  }
  const isMilestone = cs.count === 3 || cs.count === 10 || cs.count === 25 || (cs.count > 25 && cs.count % 25 === 0) || cs.tier > prevTier;
  if (isMilestone) {
    game.audio?.play?.('combo_milestone', { tier: cs.tier, count: cs.count });
    const fx = p?.x ?? enemy?.x ?? 0;
    const fy = p?.y ?? enemy?.y ?? 0;
    const color = cs.tier >= 3 ? '#fde047' : (cs.tier >= 2 ? '#38f9d7' : '#fbbf24');
    const label = cs.tier >= 3
      ? `${cs.count} 连斩 · 剑气沸腾！`
      : (cs.tier >= 2 ? `${cs.count} 连斩 · 灵刃激荡！` : `${cs.count} 连斩！`);
    game.addScreenShake?.(cs.tier >= 3 ? 5.5 : (cs.tier >= 2 ? 4.0 : 2.5));
    game.effects?.push?.({ type: 'shockwave', x: fx, y: fy, radius: cs.tier >= 3 ? 120 : 84, life: 0.36, maxLife: 0.36, color });
    game.spawnParticles?.(fx, fy - 8, color, cs.tier >= 3 ? 16 : 10, { gravity: 140, vyBias: -85 });
    game.spawnFloat?.(fx, fy - 34, label, color);
  }
  return cs;
}

function isCoopSessionActive(game) {
  return !!(game?.multiplayer?.connected && game?.multiplayer?.roomCode);
}

// v3.2.0 联机濒死倒地救援态进入与队友拉起复活（单人模式绝不卡死，保持原有保护）
export function enterPlayerDownedState(game, sourceLabel = '') {
  const p = game?.player;
  if (!game || !p) return { ok: false, reason: 'no_player' };
  p.hp = 0;
  p.downed = true;
  p.downedTimer = 25;
  p.downedMaxTimer = 25;
  p.reviveProgress = 0;
  p.invuln = Math.max(p.invuln || 0, 0.6);
  p.dashTimer = 0;
  p.dashVx = 0;
  p.dashVy = 0;
  p.kbVx = 0;
  p.kbVy = 0;
  p.attackBuffer = 0;
  p.seatedAtPalace = false;
  game.effects?.push?.({ type: 'downed_sos', x: p.x, y: p.y, radius: 76, life: 0.85, maxLife: 0.85, color: '#ef4444' });
  game.spawnParticles?.(p.x, p.y, '#ef4444', 12, { gravity: 180, vyBias: -60 });
  game.spawnFloat?.(p.x, p.y - 26, '重伤倒地！等待救援', '#ef4444');
  game.toast?.('重伤倒地（25秒）！可慢爬避险，等待队友靠近按 [F] 救援！', 'warn');
  try {
    game._onPlayerDownedForCoop?.(p, { downedTimer: p.downedTimer, source: sourceLabel });
  } catch (_) {}
  return { ok: true, downed: true, downedTimer: p.downedTimer };
}

export function revivePlayer(game, rescuerName = '仙友', opts = null) {
  const p = game?.player;
  if (!game || !p) return { ok: false, reason: 'no_player' };
  if (!p.downed && (p.hp || 0) > 0 && !opts?.force) {
    return { ok: false, reason: 'not_downed' };
  }
  const who = (typeof rescuerName === 'string' && rescuerName.trim()) ? rescuerName.trim().slice(0, 24) : '仙友';
  p.downed = false;
  p.downedTimer = 0;
  p.reviveProgress = 0;
  const maxHp = Math.max(40, Math.round(Number(p.maxHp) || 120));
  const restoreHp = Math.max(1, Math.round(maxHp * 0.5));
  p.hp = Math.max(p.hp || 0, restoreHp);
  p.invuln = Math.max(p.invuln || 0, 2.0);
  p.bleeding = 0;
  game.audio?.play?.('revive_chime');
  game.effects?.push?.({ type: 'revive_burst', x: p.x, y: p.y, radius: 96, life: 0.55, maxLife: 0.55, color: '#4ade80' });
  game.spawnParticles?.(p.x, p.y - 6, '#4ade80', 18, { gravity: 150, vyBias: -95 });
  game.spawnParticles?.(p.x, p.y - 6, '#fde047', 10, { gravity: 130, vyBias: -85 });
  game.spawnFloat?.(p.x, p.y - 30, `${who} 扶起了你！`, '#4ade80');
  game.toast?.(`【${who}】将你拉起！恢复 50% 气血并获 2 秒无敌！`, 'good');
  try {
    game._onPlayerRevivedForCoop?.(p, who);
  } catch (_) {}
  return { ok: true, hp: p.hp, maxHp, invuln: p.invuln, rescuerName: who };
}

// v3.2.0 闪避留雷 (dash_mine) 独立推进与引爆结算
export function updateDashMines(game, dt) {
  if (!game || !(dt > 0) || !Array.isArray(game.dashMines) || game.dashMines.length === 0) return 0;
  const curLayer = game.activeLayer || 'surface';
  const enemies = game.getCurrentEnemies?.() || [];
  let detonated = 0;
  for (let i = game.dashMines.length - 1; i >= 0; i--) {
    const m = game.dashMines[i];
    if (!m) {
      game.dashMines.splice(i, 1);
      continue;
    }
    if (m.layer && m.layer !== curLayer) {
      game.dashMines.splice(i, 1);
      continue;
    }
    m.armTimer = Math.max(0, (m.armTimer || 0) - dt);
    m.life = (m.life ?? 6) - dt;
    m.armed = m.armTimer <= 0;
    let trigger = m.life <= 0;
    if (!trigger && m.armed) {
      const tRad = m.triggerRadius || 50;
      for (const en of enemies) {
        if (en && en.hp > 0 && (en.dropPodTimer || 0) <= 0 && Math.hypot(en.x - m.x, en.y - m.y) <= tRad) {
          trigger = true;
          break;
        }
      }
    }
    if (trigger) {
      const blastRad = m.radius || 118;
      const blastDmg = Math.max(30, Math.round(m.dmg || 60));
      game.dashMines.splice(i, 1);
      detonated += 1;
      game.audio?.play?.('cannon');
      game.addScreenShake?.(5.5);
      game.effects?.push?.({ type: 'dash_mine_blast', x: m.x, y: m.y, radius: blastRad, life: 0.45, maxLife: 0.45, color: '#fb923c' });
      game.effects?.push?.({ type: 'shockwave', x: m.x, y: m.y, radius: blastRad, life: 0.38, maxLife: 0.38, color: '#f59e0b' });
      game.spawnParticles?.(m.x, m.y, '#fb923c', 18, { gravity: 230, vyBias: -110 });
      game.spawnParticles?.(m.x, m.y, '#fde047', 10, { gravity: 190, vyBias: -95 });
      for (const en of enemies) {
        if (en && en.hp > 0 && Math.hypot(en.x - m.x, en.y - m.y) <= blastRad) {
          damageEnemy(game, en, blastDmg, '#fb923c', m.x, m.y, { fromPlayer: true, isHeavy: true, isBlessingProc: true, isChain: true });
        }
      }
    }
  }
  return detonated;
}

// v3.2.0 在宗门出生点北侧确定性安全坐标生成发光「上古秘境传送阵」触发点
export function ensureRiftPortalPos(game) {
  const w = game?.worlds?.surface;
  if (!w) return null;
  if (game.riftPortalPos && Number.isFinite(game.riftPortalPos.x) && Number.isFinite(game.riftPortalPos.y)) {
    return game.riftPortalPos;
  }
  const cx = w.spawnX * TILE_SIZE + 16;
  const cy = w.spawnY * TILE_SIZE + 16;
  const spot = findReachableSpawn(w, {
    origin: { x: cx, y: cy },
    target: { tx: w.spawnX, ty: w.spawnY - 7 },
    minDistance: 160,
    maxDistance: 320,
    clearanceRadius: 1,
    avoidRock: true,
    isHostile: false,
  });
  const tx = spot ? spot.tx : w.spawnX;
  const ty = spot ? spot.ty : (w.spawnY - 6);
  game.riftPortalPos = {
    tx,
    ty,
    x: tx * TILE_SIZE + 16,
    y: ty * TILE_SIZE + 16,
    radius: 46,
    label: '秘境试炼',
    active: true,
  };
  return game.riftPortalPos;
}

function readSafeMult(val, min = 0.5, max = 3.5) {
  return (typeof val === 'number' && Number.isFinite(val)) ? Math.max(min, Math.min(max, val)) : 1.0;
}

function getSafeEcoModifiers(game) {
  const eco = getEcologyBridge(game);
  if (typeof eco?.getEcologyModifiers !== 'function') {
    return { miningYieldMult: 1.0, sciMult: 1.0, cropMult: 1.0, factorySpeedMult: 1.0 };
  }
  try {
    const m = eco.getEcologyModifiers(game) || {};
    return {
      miningYieldMult: readSafeMult(m.miningYieldMult, 0.5, 3.0),
      sciMult: readSafeMult(m.sciMult, 0.5, 3.5),
      cropMult: readSafeMult(m.cropMult, 0.5, 3.0),
      factorySpeedMult: readSafeMult(m.factorySpeedMult, 0.5, 3.0),
    };
  } catch (_) {
    return { miningYieldMult: 1.0, sciMult: 1.0, cropMult: 1.0, factorySpeedMult: 1.0 };
  }
}

function getCaveCultivationMult(game, x, y) {
  if (!game || game.activeLayer !== 'surface') return 1.0;
  const w = game.worlds?.surface;
  if (!w) return 1.0;
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const tile = getTile(w, tx, ty, false);
  if (!tile?.overheadMountain) return 1.0;
  const res = getResonanceBridge(game);
  if (typeof res?.getRoomState === 'function') {
    try {
      const rs = res.getRoomState(w, tx, ty);
      return readSafeMult(rs?.cultivationMult, 1.0, 2.5);
    } catch (_) {}
  }
  return 1.0;
}

function _tileContainedInStructure(struct, tx, ty, key) {
  if (!struct || typeof struct !== 'object') return false;
  if (struct.tiles) {
    if (typeof struct.tiles.has === 'function' && struct.tiles.has(key)) return true;
    if (Array.isArray(struct.tiles)) {
      for (const item of struct.tiles) {
        if (item === key) return true;
        if (Array.isArray(item) && item[0] === tx && item[1] === ty) return true;
        if (item && typeof item === 'object' && ((item.x === tx && item.y === ty) || (item.tx === tx && item.ty === ty))) {
          return true;
        }
      }
    }
  }
  const box = struct.bounds || struct;
  if (Number.isFinite(box.minX) && Number.isFinite(box.minY) && Number.isFinite(box.maxX) && Number.isFinite(box.maxY)) {
    if (tx >= box.minX && tx <= box.maxX && ty >= box.minY && ty <= box.maxY) return true;
  } else if (Number.isFinite(box.x) && Number.isFinite(box.y) && Number.isFinite(box.w) && Number.isFinite(box.h)) {
    if (tx >= box.x && tx < box.x + box.w && ty >= box.y && ty < box.y + box.h) return true;
  }
  const cx = Number.isFinite(struct.cx) ? struct.cx : (Number.isFinite(struct.centerX) ? struct.centerX : null);
  const cy = Number.isFinite(struct.cy) ? struct.cy : (Number.isFinite(struct.centerY) ? struct.centerY : null);
  if (cx !== null && cy !== null && Number.isFinite(struct.radius) && struct.radius > 0) {
    if (Math.hypot(tx - cx, ty - cy) <= struct.radius) return true;
  }
  return false;
}

/** v3.3.1 O(1) 查询地块所属多方块房间（bedroom / workshop / storage_hall / pasture） */
export function getMultiBlockRoomAt(world, tx, ty) {
  if (!world || !Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const key = `${tx},${ty}`;
  const index = world._roomByTile;
  if (index) {
    const hit = typeof index.get === 'function' ? index.get(key) : index[key];
    if (hit && typeof hit === 'object') return hit;
    if (typeof hit === 'number' && Array.isArray(world.multiBlockRooms)) {
      return world.multiBlockRooms[hit] || null;
    }
    if (typeof hit === 'string') {
      if (Array.isArray(world.multiBlockRooms)) {
        const byId = world.multiBlockRooms.find((r) => r && (r.id === hit || r.type === hit || r.kind === hit));
        if (byId) return byId;
      }
      return { type: hit };
    }
  }
  const rooms = world.multiBlockRooms;
  if (!Array.isArray(rooms) || rooms.length === 0) return null;
  for (const r of rooms) {
    if (_tileContainedInStructure(r, tx, ty, key)) return r;
  }
  return null;
}

/** v3.3.1 O(1) 查询地块是否处于四柱聚灵大阵范围内（spiritArrays / _arrayByTile） */
export function getSpiritArrayAt(world, tx, ty) {
  if (!world || !Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const key = `${tx},${ty}`;
  const index = world._arrayByTile;
  if (index) {
    const hit = typeof index.get === 'function' ? index.get(key) : index[key];
    if (hit && typeof hit === 'object') return hit.active === false ? null : hit;
    if (typeof hit === 'number' && Array.isArray(world.spiritArrays)) {
      const a = world.spiritArrays[hit];
      return (a && a.active !== false) ? a : null;
    }
    if (typeof hit === 'string') {
      if (Array.isArray(world.spiritArrays)) {
        const byId = world.spiritArrays.find((a) => a && a.active !== false && (a.id === hit || a.type === hit));
        if (byId) return byId;
      }
      return { id: hit, active: true };
    }
    if (hit === true) return { active: true };
  }
  const arrays = world.spiritArrays;
  if (!Array.isArray(arrays) || arrays.length === 0) return null;
  for (const a of arrays) {
    if (!a || a.active === false) continue;
    if (_tileContainedInStructure(a, tx, ty, key)) return a;
  }
  return null;
}

/** v3.3.1 四柱聚灵大阵修炼速度倍率：阵内 2.0×，阵外 1.0× */
export function getSpiritArrayCultivationMult(game, x, y) {
  const w = game?.getCurrentWorld?.() || game?.worlds?.surface;
  if (!w || !Number.isFinite(x) || !Number.isFinite(y)) return 1.0;
  const arr = getSpiritArrayAt(w, Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));
  if (!arr) return 1.0;
  const m = Number.isFinite(arr.cultMult) ? arr.cultMult : arr.cultivationMult;
  return Number.isFinite(m) && m > 1 ? m : 2.0;
}

/** v3.3.1 弟子厢房房间加成查询：厢房内气血与心情恢复 +45% (×1.45) 且雨天不淋湿 */
export function getDiscipleRoomBonuses(world, x, y) {
  if (!world || !Number.isFinite(x) || !Number.isFinite(y)) {
    return { room: null, inBedroom: false, hpRegenMult: 1.0, moodRegenMult: 1.0, dryInRain: false };
  }
  const room = getMultiBlockRoomAt(world, Math.floor(x / TILE_SIZE), Math.floor(y / TILE_SIZE));
  const rType = room?.type || room?.kind;
  const inBedroom = rType === 'bedroom';
  return {
    room,
    inBedroom,
    hpRegenMult: inBedroom ? 1.45 : 1.0,
    moodRegenMult: inBedroom ? 1.45 : 1.0,
    dryInRain: inBedroom,
  };
}

// v3.3.1 双轨硬核灵兽生态驯服规格（优先读取 config.js BEAST_SPECIES 字段，带全物种默认回退）
const PROTECTION_RESET_SECONDS = 8; // 没有遭遇编号的野怪，连续 8 秒无人追击视作脱战。
const PEACEFUL_BEAST_SPECIES = new Set(['spirit_stag', 'spirit_deer', 'xuanwu', 'iron_turtle']);
const FALLBACK_BEAST_TORPOR = {
  spirit_stag: 100,
  spirit_deer: 100,
  xuanwu: 150,
  iron_turtle: 150,
  armored_ox: 130,
  thunder_tiger: 140,
  white_tiger: 140,
  azure_phoenix: 140,
  crimson_phoenix: 140,
  mecha_qilin: 180,
};
const FALLBACK_BEAST_PREMIUM_FOOD = {
  spirit_stag: 'lingzhi',
  spirit_deer: 'lingzhi',
  xuanwu: 'lingzhi',
  iron_turtle: 'lingzhi',
  armored_ox: 'spirit_meal',
  thunder_tiger: 'spirit_jerky',
  white_tiger: 'spirit_jerky',
  azure_phoenix: 'pill_foundation',
  crimson_phoenix: 'pill_foundation',
  mecha_qilin: 'pill_foundation',
};
const FALLBACK_FOOD_NAMES = {
  rice: '灵稻',
  meat: '异兽鲜肉',
  fish: '灵泉锦鲤',
  lingzhi: '九叶灵芝',
  spirit_meal: '灵米仙膳',
  spirit_jerky: '灵肉干',
  spirit_stone: '纯化灵石',
  pill_qi: '聚气丹',
  pill_foundation: '筑基灵丹',
  ration: '军用口粮',
};

export function getBeastTameSpec(speciesId) {
  const sp = BEAST_SPECIES?.[speciesId] || {};
  const tameMode = sp.tameMode || (PEACEFUL_BEAST_SPECIES.has(speciesId) ? 'peaceful' : 'knockout');
  const maxTorpor = Number.isFinite(sp.maxTorpor) && sp.maxTorpor > 0
    ? sp.maxTorpor
    : (FALLBACK_BEAST_TORPOR[speciesId] || 130);
  const favFood = sp.favFood || sp.food || (tameMode === 'peaceful' ? 'rice' : 'meat');
  const premiumFood = sp.premiumFood || FALLBACK_BEAST_PREMIUM_FOOD[speciesId] || 'lingzhi';
  const skittishRadius = Number.isFinite(sp.skittishRadius)
    ? sp.skittishRadius
    : (tameMode === 'peaceful' ? 155 : 0);
  return { tameMode, maxTorpor, favFood, premiumFood, skittishRadius };
}

export function ensureBeastTameFields(beast) {
  if (!beast || typeof beast !== 'object') return null;
  const spec = getBeastTameSpec(beast.speciesId);
  beast.tameMode = spec.tameMode;
  if (spec.tameMode === 'peaceful') {
    beast.knockedOut = false;
    beast.torpor = 0;
    beast.enragedTimer = 0;
  }
  if (!Number.isFinite(beast.maxTorpor) || beast.maxTorpor <= 0) beast.maxTorpor = spec.maxTorpor;
  if (!Number.isFinite(beast.torpor)) beast.torpor = 0;
  if (typeof beast.knockedOut !== 'boolean') beast.knockedOut = false;
  if (!Number.isFinite(beast.fleeTimer)) beast.fleeTimer = 0;
  if (!Number.isFinite(beast.eatTimer)) beast.eatTimer = 0;
  if (!Number.isFinite(beast.feedCd)) beast.feedCd = 0;
  if (!Number.isFinite(beast.enragedTimer)) beast.enragedTimer = 0;
  if (!Number.isFinite(beast.tameQuality)) beast.tameQuality = 100;
  if (!beast.favFood) beast.favFood = spec.favFood;
  if (!beast.premiumFood) beast.premiumFood = spec.premiumFood;
  if (!Number.isFinite(beast.skittishRadius)) beast.skittishRadius = spec.skittishRadius;
  return spec;
}

function getBeastFoodLabel(itemId) {
  if (typeof itemId !== 'string' || !itemId) return '灵食';
  return CFG.ITEMS?.[itemId]?.name || FALLBACK_FOOD_NAMES[itemId] || itemId;
}

function resolveBeastFoodFromInv(game, spec, preferredItem = null, isolatedFood = false) {
  const has = id => isolatedFood ? (game.inv?.[id] || 0) >= 1 : CoreOverhaul.accessibleUnits(game,id) >= 1;
  // 珍馐只在玩家明确选中时使用。交互提示和实际扣除读取同一个选择。
  const slot = game?.getActiveSlot?.();
  if (!preferredItem && slot?.type === 'item') preferredItem = slot.id;
  if (preferredItem && (preferredItem === spec.premiumFood || preferredItem === spec.favFood) && has(preferredItem)) {
    return { itemId: preferredItem, isPremium: preferredItem === spec.premiumFood };
  }
  if (spec.favFood && has(spec.favFood)) {
    return { itemId: spec.favFood, isPremium: false };
  }
  return null;
}

function payBeastFood(game,choice,opts) {
  // Remote requests already put the exact ingredient into an isolated wallet. The
  // actor's pocket and the host's storage must never be reconciled against each other.
  return opts?.isolatedFood ? consumeLedgerStock(game,choice.itemId,1).ok :
    CoreOverhaul.spendPersonalGoods(game,{[choice.itemId]:1});
}

export function getBeastInteractHint(game, beast) {
  if (!beast || beast.hp <= 0) return null;
  if (beast.tamed) {
    return { action: 'ride', label: `骑乘 ${beast.name}`, canFeed: false, state: 'tamed' };
  }
  const spec = ensureBeastTameFields(beast);
  const favLabel = getBeastFoodLabel(spec.favFood);
  const premLabel = getBeastFoodLabel(spec.premiumFood);
  const foodChoice = resolveBeastFoodFromInv(game, spec);
  if (beast.tameMode === 'knockout') {
    if (!beast.knockedOut) {
      return {
        action: 'tranq_required',
        label: `野性未驯 · 需麻醉击晕 (${Math.round(beast.torpor)}/${beast.maxTorpor})`,
        canFeed: false,
        needFood: spec.favFood,
        premiumFood: spec.premiumFood,
        state: 'wild_hostile',
      };
    }
    if (beast.feedCd > 0) {
      return {
        action: 'digesting',
        label: `昏迷消化中 (${beast.feedCd.toFixed(1)}s)`,
        canFeed: false,
        state: 'knocked_out_cd',
      };
    }
    return {
      action: 'feed_knocked',
      label: foodChoice
        ? `投喂【${getBeastFoodLabel(foodChoice.itemId)}】驯服 (${Math.round((beast.tameProgress / Math.max(1, beast.tameReq)) * 100)}%)`
        : `需【${favLabel}】或选中【${premLabel}】投喂`,
      canFeed: Boolean(foodChoice),
      needFood: spec.favFood,
      premiumFood: spec.premiumFood,
      state: 'knocked_out',
    };
  }
  if (beast.fleeTimer > 0) {
    return { action: 'startled', label: '受惊逃离中 · 请轻步等待', canFeed: false, state: 'fleeing' };
  }
  if (beast.eatTimer > 0 || beast.feedCd > 0) {
    const waitSec = beast.eatTimer > 0 ? (beast.eatTimer + beast.feedCd) : beast.feedCd;
    return { action: 'digesting', label: `进食消化中 (${waitSec.toFixed(1)}s)`, canFeed: false, state: 'digesting' };
  }
  return {
    action: 'feed_peaceful',
    label: foodChoice
      ? `轻步投喂【${getBeastFoodLabel(foodChoice.itemId)}】提升信任`
      : `需【${favLabel}】或选中【${premLabel}】投喂`,
    canFeed: Boolean(foodChoice),
    needFood: spec.favFood,
    premiumFood: spec.premiumFood,
    state: 'peaceful_ready',
  };
}

function startlePeacefulBeast(game, beast, x, y, reason) {
  beast.fleeTimer = Math.max(beast.fleeTimer, 4.5);
  beast.eatTimer = 0;
  beast.pendingMeal = null;
  beast.panicked = true;
  beast._fleeFromX = x;
  beast._fleeFromY = y;
  beast._lastStartleReason = reason;
  game.spawnParticles?.(beast.x, beast.y + 6, '#d6d3d1', 8, { gravity: 150, vyBias: -45 });
  if (!(beast._startleFloatCd > 0)) {
    beast._startleFloatCd = 1.5;
    game.spawnFloat?.(beast.x, beast.y - 20, '受惊!', '#fca5a5');
  }
}

/** v3.3.1 冲刺/噪音/挥舞武器惊吓附近野生和平灵兽（skittishRadius 内立刻受惊逃跑！） */
export function alertNearbyPeacefulBeasts(game, originX, originY, extraRadius = 0, reason = 'noise') {
  if (!game || game.activeLayer !== 'surface' || !Array.isArray(game.beasts)) return 0;
  const world = game.worlds?.surface;
  let alerted = 0;
  for (const b of game.beasts) {
    if (!b || b.tamed || b.hp <= 0 || b.knockedOut) continue;
    const spec = ensureBeastTameFields(b);
    if (b.tameMode !== 'peaceful') continue;
    const baseRad = b.skittishRadius || spec.skittishRadius || 155;
    if (baseRad <= 0) continue;
    const bRoom = world ? getMultiBlockRoomAt(world, Math.floor(b.x / TILE_SIZE), Math.floor(b.y / TILE_SIZE)) : null;
    const inPasture = (bRoom?.type || bRoom?.kind) === 'pasture';
    const effRad = (inPasture ? baseRad * 0.5 : baseRad) + Math.max(0, Number(extraRadius) || 0);
    if (Math.hypot(b.x - originX, b.y - originY) <= effRad) {
      startlePeacefulBeast(game, b, originX, originY, reason);
      alerted += 1;
    }
  }
  return alerted;
}

/** v3.3.1 废除麻醉镖直接涨驯服度：改为严格累计眩晕值 (torpor) → 激怒反扑 / 75%惊慌逃跑 / 100%麻醉击晕！ */
export function applyTranqTorporHit(game, beast, power = 40) {
  if (!game || !beast || beast.tamed || beast.hp <= 0) {
    return { ok: false, reason: 'invalid' };
  }
  ensureBeastTameFields(beast);
  if (beast.tameMode === 'peaceful') {
    startlePeacefulBeast(game, beast, game.player?.x ?? beast.x, game.player?.y ?? beast.y, 'tranq');
    game.audio?.play?.('hit');
    return { ok: true, state: 'startled', torpor: 0, maxTorpor: beast.maxTorpor, knockedOut: false };
  }
  const addTorpor = Math.max(8, Math.round(Number(power) || 40));
  const wasKnocked = Boolean(beast.knockedOut);
  beast.torpor = Math.min(beast.maxTorpor, (beast.torpor || 0) + addTorpor);
  beast.eatTimer = 0;
  game.spawnParticles?.(beast.x, beast.y - 6, '#c084fc', 10);
  game.audio?.play?.('hit');

  // 已倒地昏迷时再次补射麻醉镖：安全补满眩晕值且绝不降低驯化品质！
  if (wasKnocked) {
    game.spawnFloat?.(beast.x, beast.y - 20, `补晕 ${Math.round(beast.torpor)}/${beast.maxTorpor}`, '#c084fc');
    return { ok: true, state: 'topped_up', torpor: beast.torpor, maxTorpor: beast.maxTorpor, knockedOut: true };
  }

  // 眩晕值蓄满 → 彻底击晕倒地！
  if (beast.torpor >= beast.maxTorpor) {
    beast.knockedOut = true;
    beast.torpor = beast.maxTorpor;
    beast.fleeTimer = 0;
    beast.enragedTimer = 0;
    beast.panicked = false;
    beast.vx = 0;
    beast.vy = 0;
    game.effects?.push?.({ type: 'shockwave', x: beast.x, y: beast.y, radius: 76, life: 0.44, maxLife: 0.44, color: '#a855f7' });
    game.spawnParticles?.(beast.x, beast.y - 8, '#c084fc', 16);
    game.spawnFloat?.(beast.x, beast.y - 22, '麻醉击晕!', '#c084fc');
    game.toast?.(`【${beast.name}】已被镇魂麻醉击晕！快靠近按 F 投喂驯服，并守护其免受野怪袭扰！`, 'good');
    return { ok: true, state: 'knocked_out', torpor: beast.torpor, maxTorpor: beast.maxTorpor, knockedOut: true };
  }

  const pct = Math.round((beast.torpor / beast.maxTorpor) * 100);
  // 眩晕值 >= 75% → 高晕眩惊慌逃窜！
  if (beast.torpor >= beast.maxTorpor * 0.75) {
    beast.fleeTimer = Math.max(beast.fleeTimer || 0, 5.0);
    beast.enragedTimer = 0;
    beast.panicked = true;
    beast._fleeFromX = game.player?.x ?? beast.x;
    beast._fleeFromY = game.player?.y ?? beast.y;
    game.spawnFloat?.(beast.x, beast.y - 20, `昏沉逃窜 ${pct}%`, '#d8b4fe');
    return { ok: true, state: 'fleeing', torpor: beast.torpor, maxTorpor: beast.maxTorpor, knockedOut: false };
  }

  // 猛兽受麻醉刺激（<75%）→ 立即暴怒反扑主角！
  beast.enragedTimer = Math.max(beast.enragedTimer || 0, 7.5);
  beast.fleeTimer = 0;
  game.spawnFloat?.(beast.x, beast.y - 20, `激怒反扑 ${pct}%`, '#f97316');
  return { ok: true, state: 'enraged', torpor: beast.torpor, maxTorpor: beast.maxTorpor, knockedOut: false };
}

function resolveBasinId(world, tx, ty) {
  const dx = tx - (world?.spawnX ?? 44);
  const dy = ty - (world?.spawnY ?? 44);
  if (Math.abs(dy) >= Math.abs(dx)) {
    return dy <= 0 ? 'north' : 'south';
  }
  return dx <= 0 ? 'west' : 'east';
}

const FALLBACK_SKILL_SCROLLS = {
  scroll_fireball:    { id: 'scroll_fireball',    name: '烈焰火球诀',   reqRealm: 0, qiCost: 28,  cd: 1.4, dmg: 58 },
  scroll_sword_rain:  { id: 'scroll_sword_rain',  name: '青冥剑雨诀',   reqRealm: 1, qiCost: 60,  cd: 2.2, dmg: 42 },
  scroll_heal_array:  { id: 'scroll_heal_array',  name: '回春太极阵',   reqRealm: 2, qiCost: 75,  cd: 4.5, dmg: 0 },
  scroll_lightning:   { id: 'scroll_lightning',   name: '九霄神雷诀',   reqRealm: 3, qiCost: 115, cd: 3.0, dmg: 110 },
  scroll_meteor:      { id: 'scroll_meteor',      name: '天外陨星大阵', reqRealm: 4, qiCost: 220, cd: 5.5, dmg: 240 },
  scroll_star_domain: { id: 'scroll_star_domain', name: '诛仙破界剑域', reqRealm: 5, qiCost: 380, cd: 7.5, dmg: 180 },
};

const FALLBACK_ELDER_TITLES = {
  grand_elder:    { id: 'grand_elder',    name: '大长老',   icon: '王', desc: '全宗门心情与科研 +15%' },
  alchemy_elder:  { id: 'alchemy_elder',  name: '丹堂长老', icon: '丹', desc: '炼丹与灵田产出 +25%' },
  tiangong_elder: { id: 'tiangong_elder', name: '天工堂主', icon: '工', desc: '自动化产线速度 +25%' },
  war_elder:      { id: 'war_elder',      name: '护法神将', icon: '战', desc: '全军攻防 +20%' },
};

const FALLBACK_REFORGE_MULT = {
  common: 1.0,
  spirit: 1.18,
  immortal: 1.38,
  primordial: 1.65,
};

// 读取当前穿戴武器与护甲的法宝淬炼品质倍率与 8 种实战词条 (game.equipAffixes)
function getPlayerAffixState(game) {
  const p = game?.player;
  const map = game?.equipAffixes;
  const activeAffixes = new Set();
  let weaponMult = 1.0;
  let armorMult = 1.0;
  let weaponAffix = null;
  let armorAffix = null;

  if (p && map && typeof map === 'object') {
    const resolveMult = (entry) => {
      if (!entry) return 1.0;
      if (typeof entry.bonusMult === 'number' && entry.bonusMult > 0) return entry.bonusMult;
      const rDef = CFG.REFORGE_RARITIES?.[entry.rarity];
      return rDef?.mult || FALLBACK_REFORGE_MULT[entry.rarity] || 1.0;
    };
    const wEntry = p.weapon ? map[p.weapon] : null;
    if (wEntry) {
      weaponMult = resolveMult(wEntry);
      weaponAffix = wEntry;
      if (wEntry.affixId) activeAffixes.add(wEntry.affixId);
    }
    const aEntry = p.armor ? map[p.armor] : null;
    if (aEntry) {
      armorMult = resolveMult(aEntry);
      armorAffix = aEntry;
      if (aEntry.affixId) activeAffixes.add(aEntry.affixId);
    }
    const rEntry = p.relic ? map[p.relic] : null;
    if (rEntry?.affixId) activeAffixes.add(rEntry.affixId);
  }
  return { weaponMult, armorMult, activeAffixes, weaponAffix, armorAffix };
}

function hasSectElder(game, titleId) {
  return Array.isArray(game.disciples) && game.disciples.some(d => d.hp > 0 && d.elderTitle === titleId);
}

function isOnStoneFloor(world, x, y) {
  if (!world) return false;
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const t = getTile(world, tx, ty, false);
  if (!t) return false;
  return t.ground === 'stone_floor' || (t.building?.id === 'stone_floor' && !t.building.blueprint);
}

function countCosmicMegastructure(game, megaId) {
  const layers = game.cosmos?.layers;
  if (!layers) return 0;
  let total = 0;
  for (const nodes of Object.values(layers)) {
    if (!Array.isArray(nodes)) continue;
    for (const nd of nodes) {
      if (nd?.faction === 'player' && Array.isArray(nd.megastructures) && nd.megastructures.includes(megaId)) {
        total += 1;
      }
    }
  }
  return total;
}

let _uid = 1;
let _enemyNetSeq = 1;
export function nextId(prefix = 'e') {
  return `${prefix}_${_uid++}`;
}

// P1-18：重置敌怪联机确定性序号，配合 spawnInitialEcosystem 保证同种双端开局敌怪 netId 100% 一致！
export function resetEntityNetIdSeq(start = 1) {
  const n = Number.isSafeInteger(start) && start >= 1 ? start : 1;
  _enemyNetSeq = n;
  return _enemyNetSeq;
}

// 读档后推进全局实体 ID 计数器与敌怪 netId 序号至已有最大后缀之后，彻底避免重启/读档后实体 ID 冲突！
export function syncUidCounter(game) {
  let maxSeen = _uid - 1;
  let maxEnemySeq = _enemyNetSeq - 1;
  const scanId = (id, isEnemy = false) => {
    if (typeof id === 'number' && Number.isFinite(id)) {
      if (id > maxSeen) maxSeen = Math.floor(id);
      if (isEnemy && id > maxEnemySeq) maxEnemySeq = Math.floor(id);
      return;
    }
    if (typeof id !== 'string') return;
    const m = id.match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (Number.isFinite(n)) {
        if (n > maxSeen) maxSeen = n;
        if (isEnemy && /^en_\d+$/.test(id) && n > maxEnemySeq) maxEnemySeq = n;
      }
    }
  };
  const scanList = (arr, isEnemy = false) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (!item) continue;
      if (item.id !== undefined) scanId(item.id, isEnemy);
      if (item.netId !== undefined) scanId(item.netId, isEnemy);
    }
  };
  if (game) {
    if (game.player?.id !== undefined) scanId(game.player.id);
    scanList(game.disciples);
    scanList(game.beasts);
    scanList(game.merchants);
    if (game.enemies && typeof game.enemies === 'object') {
      scanList(game.enemies.surface, true);
      scanList(game.enemies.cavern, true);
      scanList(game.enemies.siege, true);
    }
  }
  _uid = Math.max(_uid, maxSeen + 1);
  _enemyNetSeq = Math.max(_enemyNetSeq, maxEnemySeq + 1);
  return _uid;
}

function hasDaoSkillFlag(player, skillId) {
  return Array.isArray(player?.daoSkills) && player.daoSkills.includes(skillId);
}

function ownsSettlement(game, cityId) {
  return Array.isArray(game?.settlements) && game.settlements.some(
    (s) => s && s.id === cityId && s.faction === 'player'
  );
}

// 汇总六势力三级军械改造与军团流派 (getArmyUpgradeModifiers) + 宇宙遗物战斗加成
function getArmyUpgradeBonus(game) {
  const mods = typeof getArmyUpgradeModifiers === 'function' ? getArmyUpgradeModifiers(game) : null;
  const out = {
    meleeMult: mods?.meleeMult || 1,
    rangedMult: mods?.rangedMult || 1,
    siegeMult: mods?.siegeMult || 1,
    lifesteal: mods?.lifesteal || 0,
    hpMult: mods?.hpMult || 1,
    dmgReduction: mods?.dmgReduction || 0,
    critBonus: mods?.critBonus || 0,
    atkSpeedMult: mods?.atkSpeedMult || 1,
    shieldMult: mods?.shieldMult || 1,
  };
  const relicMods = getCosmicRelicModifiers(game);
  if (relicMods?.playerDmgMult && relicMods.playerDmgMult > 1) {
    out.meleeMult *= relicMods.playerDmgMult;
    out.rangedMult *= relicMods.playerDmgMult;
  }
  return out;
}

// P0-2 修复：确保未击杀的唯一镇界 Boss（如地宫古龙王）在读档后 100% 存在，已击杀的绝不复活！
export function ensureUniqueBosses(game) {
  if (!game) return false;
  if (!game.bossesDefeated || typeof game.bossesDefeated !== 'object') {
    game.bossesDefeated = {};
  }
  const cw = game.worlds?.cavern;
  if (!cw || !game.enemies) return false;
  if (!Array.isArray(game.enemies.cavern)) game.enemies.cavern = [];

  // 早期档案可能把地表召唤误记为首斩。矿洞仍在场的守殿真身优先于旧标记。
  const hasDragon = game.enemies.cavern.some(e => e && e.hp > 0 && e.typeId === 'boss_crystal_dragon' && !e.summonedByItem && !e.isRiftEnemy && !e.skipWorldBossFlags);
  if (hasDragon) {
    delete game.bossesDefeated.crystal_dragon;
    delete game.bossesDefeated.boss_crystal_dragon;
    return false;
  }
  if (game.bossesDefeated.crystal_dragon || game.bossesDefeated.boss_crystal_dragon) {
    game.bossesDefeated.crystal_dragon = true;
    game.enemies.cavern = game.enemies.cavern.filter(e => e && (e.typeId !== 'boss_crystal_dragon' || e.summonedByItem));
    return false;
  }

  const spawn = cw.dragonSpawn || {
    x: (cw.spawnX ?? 44) * TILE_SIZE + 16,
    y: ((cw.spawnY ?? 44) - 20) * TILE_SIZE + 16,
  };
  game.enemies.cavern.push(createEnemy('boss_crystal_dragon', spawn.x, spawn.y, 1.0));
  return true;
}

/** @param {number} x @param {number} y @param {string} [role] @param {string|null} [name] */
export function createDisciple(x, y, role = 'worker', name = null) {
  const trait = DISCIPLE_TRAITS[Math.floor(Math.random() * DISCIPLE_TRAITS.length)];
  const bg = DISCIPLE_BACKGROUNDS[Math.floor(Math.random() * DISCIPLE_BACKGROUNDS.length)];
  const d = {
    id: nextId('d'),
    name: name || DISCIPLE_NAMES[Math.floor(Math.random() * DISCIPLE_NAMES.length)],
    bg,
    trait,
    role, // 'worker' | 'soldier'
    unitClass: null,
    ranged: role === 'soldier',
    range: role === 'soldier' ? 140 : 44,
    siegeMult: role === 'soldier' ? 1.25 : 1.0,
    focusBuilding: null,
    level: 1,
    xp: 0,
    x, y,
    hp: role === 'soldier' ? 140 : 100,
    maxHp: role === 'soldier' ? 140 : 100,
    dmg: role === 'soldier' ? 24 : 13,
    speed: role === 'soldier' ? 112 : 98,
    hunger: 92,
    mood: 85,
    affinity: 20,
    elderTitle: null,
    giftedScroll: false,
    bubble: null,
    bubbleCd: 5 + Math.random() * 10,
    atkCd: 0,
    workTimer: 0,
    inspirationCd: 0,
    state: '巡视中',
    target: null,
    drafted: false,
    selected: false,
    jobs: {
      farm: role === 'worker',
      mine: role === 'worker',
      research: role === 'worker',
      build: role === 'worker',
      repair: role === 'worker',
      guard: true,
    },
  };
  ensureDiscipleLifeId(d);
  return d;
}

let _siegeEngineCounter = 1;
export function createSiegeUnit(x, y, unitClass = 'vanguard', name = null) {
  if (unitClass === 'siege_cannon') return Armory.createSiegeCannonUnit(x, y, name);
  const def = ARMY_UNITS?.[unitClass] || ARMY_UNITS?.vanguard || {
    id: 'vanguard', name: '玄铁剑修先锋', role: 'soldier',
    hp: 220, dmg: 28, speed: 118, range: 44, ranged: false, siegeMult: 1.6,
  };
  let unitName = name;
  if (!unitName) {
    if (def.id === 'siege_ram') unitName = `破城冲车${_siegeEngineCounter++}号`;
    else if (def.id === 'mecha_guard') unitName = `仙甲卫·${DISCIPLE_NAMES[Math.floor(Math.random() * DISCIPLE_NAMES.length)]}`;
    else unitName = DISCIPLE_NAMES[Math.floor(Math.random() * DISCIPLE_NAMES.length)];
  }
  const d = createDisciple(x, y, def.role || 'soldier', unitName);
  d.unitClass = def.id;
  d.unitTitle = def.name;
  d.bg = def.name;
  d.hp = def.hp;
  d.maxHp = def.hp;
  d.dmg = def.dmg;
  d.speed = def.speed;
  d.ranged = !!def.ranged;
  d.range = def.range || (def.ranged ? 200 : 46);
  d.siegeMult = def.siegeMult || 1.2;
  if (def.isSiegeEngine) {
    d.isSiegeEngine = true;
    d.engineKind = def.engineKind;
  }
  if (def.id === 'rifleman') {
    // 新兵的首批弹药已在招募费用中扣除。旧档空弹匣只能从库存补给。
    Armory.ensureUnitLoadout(d).ammo = def.cost.ammo;
    d.usesArmoryAmmo = true;
    d.ammoPerShot = 1;
  }
  d.focusBuilding = null;
  return d;
}

/** @param {number} x @param {number} y @param {string} [name] */
export function createMerchant(x, y, name = '青云游商·沈万山') {
  return {
    id: nextId('m'),
    name,
    title: '青云游商',
    role: 'merchant',
    gender: 'M',
    age: 54,
    lineage: 'human',
    isMerchant: true,
    x, y,
    homeX: x,
    homeY: y,
    speed: 44,
    wanderTimer: 2 + Math.random() * 2.5,
    vx: 0,
    vy: 0,
    facing: 0,
    greetingIdx: 0,
    greetings: [
      '掌门安好！今日青云灵市物价波动极大，快来看看稀罕货吧！',
      '灵稻良种、符篆芯片、清毒抗生素，老朽这儿童叟无欺！',
      '听说东边废墟过些时日就会刷新物资，潜行按 Shift 过去更稳妥哦！',
      '多筑书院、多接传送带产线，不出数日便是九州首富宗门！',
    ],
  };
}

/** @param {string} speciesId @param {number} x @param {number} y @param {boolean} [tamed] */
export function createBeast(speciesId, x, y, tamed = false) {
  const sp = BEAST_SPECIES[speciesId];
  const spec = getBeastTameSpec(speciesId);
  const b = {
    id: nextId('b'),
    speciesId,
    name: sp.name,
    x, y, homeX: x, homeY: y,
    hp: sp.hp,
    maxHp: sp.hp,
    dmg: sp.dmg,
    speed: sp.speed,
    tamed,
    tameProgress: tamed ? sp.tameReq : 0,
    tameReq: sp.tameReq,
    tameMode: spec.tameMode,
    torpor: 0,
    maxTorpor: spec.maxTorpor,
    knockedOut: false,
    fleeTimer: 0,
    eatTimer: 0,
    feedCd: 0,
    enragedTimer: 0,
    tameQuality: 100,
    tameTier: null,
    tameTierName: null,
    inPasture: false,
    favFood: spec.favFood,
    premiumFood: spec.premiumFood,
    skittishRadius: spec.skittishRadius,
    atkCd: 0,
    gatherCd: 0,
    skillCd: 0,
    wanderTimer: 1 + Math.random() * 3,
    vx: 0, vy: 0,
    mode: 'guard', // 'guard' | 'gather'
  };
  return Ranching.initBeastRanchFields(b);
}

const FALLBACK_TACTICAL_ENEMIES = {
  shield_sentinel: { name: '玄铜盾卫', hp: 260, dmg: 22, speed: 62, isBoss: false, ranged: false, cult: 38, loot: [['iron', 2], ['credits', 26]] },
  qi_leech_priest: { name: '噬灵妖祭', hp: 150, dmg: 18, speed: 74, isBoss: false, ranged: true,  cult: 42, loot: [['spirit_stone', 2], ['credits', 28]] },
  volatile_golem:  { name: '赤煞爆傀', hp: 190, dmg: 38, speed: 82, isBoss: false, ranged: false, cult: 40, loot: [['coal', 3], ['iron_ore', 2], ['credits', 24]] },
  shadow_splitter: { name: '裂影魔魅', hp: 125, dmg: 20, speed: 122, isBoss: false, ranged: false, cult: 34, loot: [['spirit_stone', 1], ['credits', 22]] },
};

// v2.9 支柱 II 四尊太古守护山灵实战 Boss 模板（可由 Ecology.triggerGuardianEncounter 召唤作战或和平化解！）
export const GUARDIAN_BOSS_TEMPLATES = Object.freeze({
  guardian_frost_stag: Object.freeze({
    id: 'guardian_frost_stag',
    name: '太古山灵 · 霜角天鹿',
    basinId: 'north',
    hp: 2600, dmg: 38, speed: 92, isBoss: true, isGuardian: true, ranged: true,
    color: '#a5f3fc', cult: 240,
    loot: [['guardian_essence', 2], ['spirit_stone', 16], ['credits', 320]],
  }),
  guardian_furnace_rhino: Object.freeze({
    id: 'guardian_furnace_rhino',
    name: '太古山灵 · 吞炉玄犀',
    basinId: 'west',
    hp: 3400, dmg: 52, speed: 68, isBoss: true, isGuardian: true, ranged: true,
    color: '#fb923c', cult: 260,
    loot: [['guardian_essence', 2], ['iron_ore', 20], ['spirit_stone', 14], ['credits', 360]],
  }),
  guardian_hundred_eye: Object.freeze({
    id: 'guardian_hundred_eye',
    name: '太古山灵 · 百目遗傀',
    basinId: 'east',
    hp: 2900, dmg: 42, speed: 74, isBoss: true, isGuardian: true, ranged: true,
    color: '#38f9d7', cult: 250,
    loot: [['guardian_essence', 2], ['resonance_core', 2], ['spirit_stone', 14], ['credits', 340]],
  }),
  guardian_spring_salamander: Object.freeze({
    id: 'guardian_spring_salamander',
    name: '太古山灵 · 负泉巨螈「洄岫」',
    basinId: 'south',
    hp: 3100, dmg: 44, speed: 78, isBoss: true, isGuardian: true, ranged: true,
    color: '#38bdf8', cult: 260,
    loot: [['guardian_essence', 2], ['spirit_stone', 18], ['credits', 350]],
  }),
});

/** @param {string} typeId @param {number} x @param {number} y @param {number} [scale] @param {object|null} [opts] */
export function createEnemy(typeId, x, y, scale = 1.0, opts = null) {
  if (DEV_ASSERTIONS) {
    console.assert(
      typeof typeId === 'string' && typeId.length > 0 && Number.isFinite(x) && Number.isFinite(y) &&
      Number.isFinite(scale) && scale > 0, '[createEnemy] Invalid arguments', { typeId, x, y, scale }
    );
  }
  const gDef = Object.prototype.hasOwnProperty.call(GUARDIAN_BOSS_TEMPLATES, typeId)
    ? GUARDIAN_BOSS_TEMPLATES[typeId]
    : null;
  const def = CFG.ENEMY_TYPES?.[typeId] || ENEMY_TYPES[typeId] || gDef || FALLBACK_TACTICAL_ENEMIES[typeId] || {
    name: '地脉异兽', hp: 120, dmg: 20, speed: 80, isBoss: false, ranged: false,
  };
  const customNetId = (typeof opts?.netId === 'string' && opts.netId.trim()) ? opts.netId.trim().slice(0, 64) : null;
  const eid = customNetId || `en_${_enemyNetSeq++}`;
  const en = {
    id: (typeof opts?.id === 'string' && opts.id.trim()) ? opts.id.trim().slice(0, 64) : eid,
    netId: eid,
    typeId,
    name: def.name,
    x, y,
    hp: Math.round(def.hp * scale),
    maxHp: Math.round(def.hp * scale),
    dmg: Math.round(def.dmg * scale),
    def: Number(def.def) || 0,
    speed: def.speed,
    behavior: def.behavior || (typeId === 'qi_leech_priest' ? 'qi_leech' : typeId === 'shield_sentinel' ? 'shield_reflect' : null),
    isBoss: !!def.isBoss,
    ...(def.isColossalTitan ? {isColossalTitan:true} : {}),
    isGuardian: !!(gDef || def.isGuardian),
    guardianId: gDef ? gDef.id : (def.isGuardian ? typeId : null),
    basinId: gDef?.basinId || def.basinId || null,
    ranged: !!def.ranged,
    phase: 1,
    enraged: false,
    facing: 0,
    vx: 0,
    vy: 0,
    shieldUp: false,
    shieldCycle: typeId === 'shield_sentinel' ? (1.5 + Math.random() * 2.0) : 0,
    shieldReflectTimer: 0,
    shieldHp: 0,
    enemyShield: 0,
    shredTimer: 0,
    leechCd: typeId === 'qi_leech_priest' ? 2.2 : 0,
    primed: false,
    detonateTimer: 0,
    explodeTimer: 0,
    fuseTimer: 0,
    isSplitChild: false,
    barrageSpin: 0,
    atkCd: 0.4,
    specialCd: 3.5,
    aggro: false,
    burnTimer: 0,
    slowTimer: 0,
    frostSlowTimer: 0,
    stunTimer: 0,
    hitFlash: 0,
    kbVx: 0,
    kbVy: 0,
  };
  EnemyAI.assignEnemyArchetype(en);
  if (en.isBoss) BossPatterns.initBossPatternState(en);
  return en;
}

// 召唤四尊太古守护山灵实战 Boss（经 World.findReachableSpawn 确保 3×3 净空绝不刷进山岩！）
export function spawnGuardianBoss(game, guardianId, opts = {}) {
  const gDef = Object.prototype.hasOwnProperty.call(GUARDIAN_BOSS_TEMPLATES, guardianId)
    ? GUARDIAN_BOSS_TEMPLATES[guardianId]
    : null;
  if (!game || !gDef) return null;
  const w = game.worlds?.surface || game.getCurrentWorld?.();
  if (!w) return null;
  if (!game.enemies) game.enemies = { surface: [], cavern: [], siege: [] };
  if (!Array.isArray(game.enemies.surface)) game.enemies.surface = [];

  // 若该山灵已在战场存活则直接返回现有实体（防重复召唤）
  const existing = game.enemies.surface.find(e => e && e.hp > 0 && (e.guardianId === guardianId || e.typeId === guardianId));
  if (existing) return existing;

  const cx = (w.spawnX ?? 44) * TILE_SIZE + 16;
  const cy = (w.spawnY ?? 44) * TILE_SIZE + 16;
  const basinDir = {
    north: { dx: 0, dy: -22 },
    south: { dx: 2, dy: 22 },
    west:  { dx: -22, dy: -1 },
    east:  { dx: 24, dy: 0 },
  }[gDef.basinId] || { dx: 0, dy: 18 };

  const prefTarget = opts.target || {
    tx: (w.spawnX ?? 44) + basinDir.dx,
    ty: (w.spawnY ?? 44) + basinDir.dy,
  };
  const spot = findReachableSpawn(w, {
    origin: opts.origin || { x: cx, y: cy },
    target: prefTarget,
    minTiles: opts.minTiles ?? 10,
    maxTiles: opts.maxTiles ?? 32,
    clearanceRadius: 1,
    avoidRock: true,
    isHostile: true,
  });
  if (!spot) return null;

  const scale = Number.isFinite(Number(opts.scale)) ? Number(opts.scale) : (1 + (game.era || 0) * 0.12);
  const boss = createEnemy(guardianId, spot.x, spot.y, scale);
  boss.aggro = opts.aggro !== false;
  boss.isGuardian = true;
  boss.guardianId = guardianId;
  boss.basinId = gDef.basinId;
  game.enemies.surface.push(boss);

  game.audio?.play?.('guardian_roar');
  game.addScreenShake?.(7.0);
  game.effects?.push?.({ type: 'shockwave', x: boss.x, y: boss.y, radius: 190, life: 0.7, maxLife: 0.7, color: gDef.color });
  game.spawnParticles?.(boss.x, boss.y, gDef.color, 26);
  game.spawnFloat?.(boss.x, boss.y - 36, `${gDef.name}苏醒！`, gDef.color);
  game.toast?.(`地脉震鸣！【${gDef.name}】已在流域关外现身！可迎战或于星图抉择安抚/缔约！`, 'warn');
  game.addLog?.(`太古守护山灵【${gDef.name}】受地脉扰动苏醒于山谷外围。`, 'warn');
  return boss;
}

// 和平化解（缔约/安抚/迁引）战场上的太古守护山灵实体，无双倍掉宝并按 encounterId 去重铭刻空间记忆！
export function pacifyGuardianBoss(game, guardianId, resolution = 'pact', opts = null) {
  if (!game || !guardianId) return false;
  const gDef = GUARDIAN_BOSS_TEMPLATES[guardianId] || null;
  const list = game.enemies?.surface;
  let found = null;
  if (Array.isArray(list)) {
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i];
      if (e && (e.guardianId === guardianId || e.typeId === guardianId)) {
        found = e;
        e._deathSettled = true;
        e.hp = 0;
        list.splice(i, 1);
      }
    }
  }
  const fx = found?.x ?? ((game.worlds?.surface?.spawnX ?? 44) * TILE_SIZE + 16);
  const fy = found?.y ?? ((game.worlds?.surface?.spawnY ?? 44) * TILE_SIZE + 16);
  const col = gDef?.color || '#38f9d7';
  game.effects?.push?.({ type: 'shockwave', x: fx, y: fy, radius: 170, life: 0.65, maxLife: 0.65, color: col });
  game.spawnParticles?.(fx, fy, col, 22);
  game.spawnFloat?.(fx, fy - 34, resolution === 'pact' ? '山灵缔约 · 归山护脉！' : '山灵安息 · 灵气归流', col);

  // P1-17：敬山礼 guardianPacifyBonus 在和平化解时赋予修为与灵脉赐福！
  const tradMods = Traditions.getTraditionModifiers(game);
  if (!opts?.skipPacifyBonus && game.player && tradMods.guardianPacifyBonus > 0) {
    const bonusCult = Math.round(80 * tradMods.guardianPacifyBonus);
    game.player.cult = (game.player.cult || 0) + bonusCult;
    if (Object.prototype.hasOwnProperty.call(CFG.ITEMS || {}, 'spirit_stone')) {
      game.addItem?.('spirit_stone', 1);
    }
    game.spawnFloat?.(fx, fy - 52, `敬山礼福泽 +${bonusCult}修为`, '#69db7c');
  }

  if (!opts?.skipMemory) {
    const kindMap = { pact: 'guardian_pact', appease: 'guardian_appease', guide: 'guardian_guide' };
    const verbMap = { pact: '立下山灵盟约', appease: '鸣钟安抚归宁', guide: '引泉迁脉安居' };
    const dayNow = Math.max(1, Math.floor(Number(game.day) || 1));
    const encId = (typeof opts?.encounterId === 'string' && opts.encounterId.trim())
      ? opts.encounterId.trim()
      : `guardian_peace_${gDef?.basinId || guardianId}_${dayNow}`;
    Traditions.recordSpatialMemory(game, {
      encounterId: encId,
      kind: kindMap[resolution] || 'guardian_pact',
      subjectId: guardianId,
      subjectName: gDef?.name || guardianId,
      location: { tx: Math.floor(fx / TILE_SIZE), ty: Math.floor(fy / TILE_SIZE) },
      passId: gDef?.basinId || null,
      intensity: 88,
      label: `与【${gDef?.name || guardianId}】${verbMap[resolution] || '和平共处'}，山河灵脉重归澄明`,
    });
  }
  return true;
}

// =========================================================================
// v3.1 物理爆装磁吸系统 (spawnLootBurst / updateLootDrops) & 首分钟旧世军火补给箱
// =========================================================================
const MAX_LOOT_DROPS = 96;
const LOOT_MAGNET_RADIUS = TILE_SIZE * 4.5; // 4.5 格自动弧线磁吸
const LOOT_PICKUP_RADIUS = 22;

function classifyLootRarity(itemId) {
  if (typeof itemId !== 'string' || !itemId) return { rarity: 'common', color: '#e2e8f0', pillarHeight: 0 };
  const wep = CFG.EQUIPMENT?.weapons?.[itemId] || EQUIPMENT?.weapons?.[itemId];
  if (wep) {
    return wep.type === 'magic' || wep.orbital || wep.beam
      ? { rarity: 'legendary', color: '#fbbf24', pillarHeight: 62 }
      : { rarity: 'epic', color: '#c084fc', pillarHeight: 48 };
  }
  const def = CFG.ITEMS?.[itemId];
  const price = Number(def?.price) || 0;
  if (
    price >= 240 || itemId === 'guardian_essence' || itemId === 'dragon_scale' || itemId === 'void_crystal'
    || itemId === 'realm_core' || itemId === 'scroll_meteor' || itemId === 'scroll_star_domain'
    || itemId === 'rocket_module' || itemId.startsWith('ship_')
  ) {
    return { rarity: 'legendary', color: '#fbbf24', pillarHeight: 62 };
  }
  if (
    price >= 110 || itemId.startsWith('bionic_') || itemId.startsWith('mod_') || itemId.startsWith('scroll_')
    || itemId === 'mech_core' || itemId === 'resonance_core' || itemId === 'shield_core'
  ) {
    return { rarity: 'epic', color: '#c084fc', pillarHeight: 48 };
  }
  if (
    price >= 40 || itemId === 'spirit_stone' || itemId === 'chip' || itemId === 'battery'
    || itemId === 'vein_microchip' || itemId === 'servo_motor' || itemId === 'circuit_board' || itemId === 'power_cell'
  ) {
    return { rarity: 'rare', color: '#38bdf8', pillarHeight: 36 };
  }
  if (price >= 16 || itemId === 'iron' || itemId === 'copper' || itemId === 'ammo' || itemId === 'steel_bearing') {
    return { rarity: 'uncommon', color: '#4ade80', pillarHeight: 22 };
  }
  return { rarity: 'common', color: '#e2e8f0', pillarHeight: 0 };
}

function grantLootItem(game, drop) {
  if (!game || !drop || !drop.itemId || !(drop.qty > 0)) return false;
  const id = drop.itemId;
  if (CFG.EQUIPMENT?.weapons?.[id] || EQUIPMENT?.weapons?.[id]) {
    if (!Array.isArray(game.ownedWeapons)) game.ownedWeapons = [];
    if (!game.ownedWeapons.includes(id)) game.ownedWeapons.push(id);
    game.syncBackpack?.();
    return true;
  }
  if (typeof game.addItem === 'function') {
    game.addItem(id, drop.qty);
  } else if (game.inv) {
    game.inv[id] = (Number(game.inv[id]) || 0) + drop.qty;
  }
  return true;
}

export function spawnLootBurst(game, x, y, drops, opts = null) {
  if (!game || !Number.isFinite(x) || !Number.isFinite(y) || !drops) return [];
  if (!Array.isArray(game.lootDrops)) game.lootDrops = [];

  const entries = [];
  if (Array.isArray(drops)) {
    for (const d of drops) {
      if (Array.isArray(d) && typeof d[0] === 'string') {
        const qty = Math.floor(Number(d[1]) || 0);
        if (qty > 0) entries.push({ itemId: d[0], qty });
      } else if (d && typeof d === 'object' && typeof d.itemId === 'string') {
        const qty = Math.floor(Number(d.qty) || 0);
        if (qty > 0) entries.push({ itemId: d.itemId, qty });
      }
    }
  } else if (typeof drops === 'object') {
    for (const [itemId, rawQty] of Object.entries(drops)) {
      const qty = Math.floor(Number(rawQty) || 0);
      if (qty > 0) entries.push({ itemId, qty });
    }
  }
  if (entries.length === 0) return [];

  const layer = opts?.layer || game.activeLayer || 'surface';
  const visualOnly = !!opts?.visualOnly;
  const bModsLoot = (!visualOnly && !opts?.skipBlessingDouble) ? getSafeExpeditionBlessingMods(game) : null;
  const lootMult = (bModsLoot && bModsLoot.lootMult > 1) ? bModsLoot.lootMult : 1.0;
  if (lootMult > 1) {
    for (const ent of entries) {
      ent.qty = Math.max(1, Math.round(ent.qty * lootMult));
    }
  }
  const splitMax = Math.max(1, Math.min(6, Math.floor(Number(opts?.maxOrbsPerEntry) || 4)));
  const spawned = [];
  const baseAng = Math.random() * Math.PI * 2;
  let orbIdx = 0;

  for (const ent of entries) {
    const def = CFG.ITEMS?.[ent.itemId] || CFG.EQUIPMENT?.weapons?.[ent.itemId] || EQUIPMENT?.weapons?.[ent.itemId];
    const rareInfo = classifyLootRarity(ent.itemId);
    const orbCount = ent.qty <= 1 ? 1 : Math.min(splitMax, ent.qty <= 6 ? Math.min(3, ent.qty) : splitMax);
    const basePerOrb = Math.floor(ent.qty / orbCount);
    let remainder = ent.qty - basePerOrb * orbCount;

    for (let k = 0; k < orbCount; k++) {
      const qty = basePerOrb + (remainder > 0 ? 1 : 0);
      if (remainder > 0) remainder -= 1;
      if (qty <= 0) continue;

      const ang = baseAng + orbIdx * 1.15 + (Math.random() - 0.5) * 0.45;
      const spd = 72 + Math.random() * 88;
      const drop = {
        id: nextId('loot'),
        itemId: ent.itemId,
        name: def?.name || ent.itemId,
        icon: def?.name?.[0] || '物',
        qty,
        x,
        y,
        z: 6 + Math.random() * 6,
        vz: 155 + Math.random() * 85,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        bounces: 0,
        rarity: rareInfo.rarity,
        color: rareInfo.color,
        pillarHeight: rareInfo.pillarHeight,
        trail: [],
        age: 0,
        maxAge: Number(opts?.maxAge) > 0 ? Number(opts.maxAge) : (opts?.fromHarvest ? 180 : 60),
        pickupDelay: Number.isFinite(Number(opts?.pickupDelay))
          ? Number(opts.pickupDelay)
          : (opts?.instantMagnet ? 0.05 : (opts?.fromHarvest ? 1.15 : 0.72)),
        fromHarvest: !!opts?.fromHarvest,
        harvest: opts?.harvest ? { quality: opts.harvest.quality, harvestedDay: opts.harvest.harvestedDay } : null,
        riftId: opts?.riftId || null,
        magnetizing: false,
        magnetTime: 0,
        settled: false,
        visualOnly,
        layer,
      };
      const stack = game.lootDrops.length >= MAX_LOOT_DROPS && shareBurst(game.lootDrops,drop);
      if (!stack) game.lootDrops.push(drop);
      spawned.push(stack || drop);
      orbIdx += 1;
    }
  }

  // 高密度爆落时同地同物合堆，不把远处掉落或满包溢出变成免费仓储。
  if (game.lootDrops.length > MAX_LOOT_DROPS && !game._groundPileCd) {
    stackGroundGoods(game);
    game._groundPileCd = 6;
  }

  if (spawned.length > 0 && !opts?.silent) {
    game.audio?.play?.('loot_pop');
  }
  return spawned;
}

function releaseCarriedGoods(game, d) {
  const c = d._haulCarrying;
  if (!c) return;
  d._haulCarrying = null;
  if (Number.isSafeInteger(c.qty) && c.qty > 0 && Object.hasOwn(CFG.ITEMS, c.itemId)) {
    spawnLootBurst(game, d.x, d.y, [[c.itemId, c.qty]], { maxOrbsPerEntry: 1, skipBlessingDouble: true, harvest: c.harvest });
  }
}

// 战斗结算把无人拾走的物资留在返程地点。
export function returnGroundCargo(game, home, layer, belongsToRun) {
  if (!Number.isFinite(home?.x) || !Number.isFinite(home?.y)) return 0;
  let n = 0;
  for (const d of game.lootDrops || []) {
    if (!d || d.settled || d.collected || !belongsToRun(d)) continue;
    if (d.visualOnly) { d.settled = true; continue; }
    const angle = n++ * 2.4;
    Object.assign(d, {
      x: home.x + 24 * Math.cos(angle), y: home.y + 24 * Math.sin(angle), layer, riftId: null,
      magnetizing: false, age: 0, pickupDelay: 1.5, z: 4, vz: 64, vx: 0, vy: 0, trail: [],
      _claimedBy: null, _claimUntil: 0,
    });
  }
  return n;
}

// 未拾取物为独立实物。存档、导出复现包、换层均不触发拾取，读档不重骰掉率。
registerModuleState('ground_goods', {
  version: 1,
  defaultState: () => ({ piles: [] }),
  serialize(game) {
    const piles = [];
    for (const d of game.lootDrops || []) {
      if (!d || d.visualOnly || d.settled || d.collected || !(d.qty > 0)) continue;
      const battlefield = d.layer === 'siege';
      const pos = battlefield ? (game.preSiegePos || game.player) : d;
      if (!Number.isFinite(pos?.x) || !Number.isFinite(pos?.y)) continue;
      piles.push([d.itemId, d.qty, Math.round(pos.x), Math.round(pos.y), battlefield ? (game.preSiegePos?.layer || 'surface') : d.layer || 'surface',
        Math.max(0, (d.pickupDelay || 0) - (d.age || 0)), d.fromHarvest ? 1 : 0, d.riftId || null, d.harvest?.quality || null, d.harvest?.harvestedDay || null, ...(d.timber || d.felledLog ? [1] : [])]);
    }
    return { piles };
  },
  hydrate(game, state) {
    game.lootDrops = [];
    if (!Array.isArray(state?.piles)) return;
    for (const row of state.piles) {
      if (!Array.isArray(row)) continue;
      const [id, qty, x, y, layer, delay, harvest, run, quality, harvestedDay, log] = row;
      const cropBatch = Object.hasOwn(CROPS, id) && ['normal', 'silver', 'gold'].includes(quality) &&
        Number.isSafeInteger(harvestedDay) && harvestedDay > 0 && harvestedDay <= (game.day || 1)
        ? { quality, harvestedDay } : null;
      if (typeof id !== 'string' || !(Object.hasOwn(CFG.ITEMS, id) || Object.hasOwn(EQUIPMENT.weapons, id)) ||
          !Number.isSafeInteger(qty) || qty <= 0 || !Number.isFinite(x) || !Number.isFinite(y) ||
          !['surface', 'cavern', 'cavern_z2', 'cavern_z3'].includes(layer)) continue;
      const item = CFG.ITEMS[id] || EQUIPMENT.weapons[id];
      game.lootDrops.push({ id: nextId('loot'), itemId: id, name: item.name, icon: item.name[0], qty, x, y,
        ...classifyLootRarity(id), ...(id==='wood' && log===1 && harvest ? {felledLog:true} : {}), harvest: cropBatch, layer, riftId: typeof run === 'string' ? run.slice(0, 96) : null, fromHarvest: !!harvest, age: 0, maxAge: 180, trail: [],
        pickupDelay: Math.max(0, Math.min(3, Number(delay) || 0)), z: 0, vz: 0, vx: 0, vy: 0,
        magnetizing: false, settled: false, visualOnly: false });
    }
  },
});

export function updateLootDrops(game, dt) {
  if (!game || !(dt > 0) || !Array.isArray(game.lootDrops)) return 0;
  const simNow = typeof game.simElapsed === 'number' ? game.simElapsed : (Number(game.elapsed) || 0);
  if (simNow > 0 && Math.abs(simNow - (game._lastLootDropTickSim ?? -1)) < 1e-6) {
    return 0;
  }
  game._lastLootDropTickSim = simNow;
  if (game._groundPileCd > 0) game._groundPileCd = Math.max(0,game._groundPileCd-dt);

  if ((game._lootComboTimer || 0) > 0) {
    game._lootComboTimer = Math.max(0, game._lootComboTimer - dt);
    if (game._lootComboTimer <= 0) game._lootCombo = 0;
  }

  const p = game.player;
  const curLayer = game.activeLayer || 'surface';
  const bModsMag = getSafeExpeditionBlessingMods(game);
  const effMagnetRadius = LOOT_MAGNET_RADIUS * (bModsMag.magnetMult || 1.0);
  const pullSpeedMult = (bModsMag.magnetMult || 1.0) > 1 ? 1.45 : 1.0;
  let pickedCount = 0;

  for (let i = game.lootDrops.length - 1; i >= 0; i--) {
    const d = game.lootDrops[i];
    if (!d || d.settled || d.collected) {
      game.lootDrops.splice(i, 1);
      continue;
    }
    if (d.layer && d.layer !== curLayer) {
      if (d.visualOnly) game.lootDrops.splice(i, 1);
      else d.magnetizing = false;
      continue;
    }

    d.age = (d.age || 0) + dt;
    // 倒地前物料已记入地面存档，但不提前弹出树干。
    if (d.timber && d.age<.62) continue;
    const distToPlayer = p ? Math.hypot(p.x - d.x, p.y - d.y) : Infinity;
    if (d.magnetizing && (distToPlayer > effMagnetRadius * 1.6 || !(p?.hp > 0))) {
      d.magnetizing = false;
      d.trail = [];
    }
    if (!d.visualOnly && d.age > 2.5 && distToPlayer > effMagnetRadius && !d.z && !d.vz) continue;

    if (!d.magnetizing) {
      // 抛物弹跳物理
      d.vz = (d.vz || 0) - 620 * dt;
      d.z = (d.z || 0) + d.vz * dt;
      // 按指数阻力积分，低帧率或加速时的散落距离与正常帧率保持一致。
      const damp = Math.exp(-4.6 * dt);
      const travel = (1 - damp) / 4.6;
      d.x += (d.vx || 0) * travel;
      d.y += (d.vy || 0) * travel;
      d.vx *= damp;
      d.vy *= damp;
      if (d.z <= 0) {
        d.z = 0;
        if (Math.abs(d.vz) > 48) {
          d.vz = -d.vz * 0.46;
          d.bounces = (d.bounces || 0) + 1;
        } else {
          d.vz = 0;
        }
      }
      const readyAt = d.pickupDelay ?? 0.72;
      if (p && p.hp > 0 && d.age >= readyAt && distToPlayer <= effMagnetRadius &&
          (!d._claimedBy || d.age >= (d._claimUntil || 0))) {
        if (d.visualOnly) {
          d.magnetizing = true;
          d.magnetTime = 0;
        } else {
          if ((d._retryPickupAt || 0) > d.age) continue;
          const cap = CoreOverhaul.canPocketAccept(game, d.itemId, d.qty);
          if (cap.ok && cap.acceptedQty > 0) {
            d.magnetizing = true;
            d.magnetTime = 0;
          } else {
            d._retryPickupAt = d.age + 0.45;
            // 真实行囊已满：绝不强行吞入无限背包！物资留在地面并给出克制提示，可建储物箱归仓或由门人搬运！
            const st = CoreOverhaul.ensureCoreOverhaulState(game);
            const nowT = Number(game.elapsed) || 0;
            if (st && nowT - (st.lastFullWarnAt || -99) >= 5.0) {
              st.lastFullWarnAt = nowT;
              const u = cap.usage || CoreOverhaul.getPocketUsage(game);
              const reasonTxt = cap.reason === 'slots_full'
                ? `行囊格位已满 (${u.usedSlots}/${u.maxSlots})`
                : `行囊负重已满 (${u.usedUnits}/${u.maxUnits})`;
              game.spawnFloat?.(p.x, p.y - 32, `${reasonTxt} · 建箱归仓或等门人搬运`, '#f59e0b');
            }
          }
        }
      }
    }

    if (d.magnetizing && p) {
      d.magnetTime = (d.magnetTime || 0) + dt;
      const dx = p.x - d.x;
      const dy = p.y - d.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= LOOT_PICKUP_RADIUS) {
        let gainedQty = d.qty;
        let overflowQty = 0;
        if (!d.visualOnly) {
          const recv = Object.hasOwn(EQUIPMENT.weapons, d.itemId)
            ? { acceptedQty: grantLootItem(game, d) ? d.qty : 0, overflowQty: 0 }
            : CoreOverhaul.receiveToPocket(game, d.itemId, d.qty, d);
          gainedQty = recv.acceptedQty || 0;
          overflowQty = recv.overflowQty || 0;
        }
        if (gainedQty > 0) {
          game._lootCombo = Math.min(12, (game._lootCombo || 0) + 1);
          game._lootComboTimer = 1.45;
          game.audio?.play?.('loot_magnet_pickup', { combo: game._lootCombo });
          game.spawnParticles?.(p.x, p.y - 6, d.color || '#38f9d7', d.rarity === 'legendary' ? 9 : 4);
          if (!d.visualOnly) {
            const dropName = d.name || CFG.ITEMS?.[d.itemId]?.name || CFG.EQUIPMENT?.weapons?.[d.itemId]?.name || d.itemId || '物资';
            if (game.showReceipt) game.showReceipt(d, gainedQty, dropName);
            else game.spawnFloat?.(p.x, p.y - 22 - (pickedCount % 3) * 12, `+${gainedQty} ${dropName}`, d.color || '#38f9d7');
          }
          pickedCount += 1;
        }
        if (!d.visualOnly && overflowQty > 0) {
          // 仅装得下的部分入袋，余量留在地面绝不吞货！
          d.qty = overflowQty;
          d.magnetizing = false;
          d.magnetTime = 0;
          d.settled = false;
          d.pickupDelay = d.age + 1.8;
          d.vx = (Math.random() - 0.5) * 40;
          d.vy = (Math.random() - 0.5) * 40;
          d.vz = 70;
          continue;
        }
        d.settled = true;
        game.lootDrops.splice(i, 1);
        continue;
      }
      const pullSpd = Math.min(960, (300 + d.magnetTime * 680) * pullSpeedMult);
      const step = Math.min(dist, pullSpd * dt);
      const nx = dx / Math.max(1e-4, dist);
      const ny = dy / Math.max(1e-4, dist);
      // 柔和弧线偏转，近身时收敛为直线直入掌门怀中
      const arcWeight = Math.min(0.32, (dist / effMagnetRadius) * 0.28);
      const side = (i % 2 === 0 ? 1 : -1) * arcWeight;
      d.x += (nx - ny * side) * step;
      d.y += (ny + nx * side) * step;
      d.z = (d.z || 0) + (12 - (d.z || 0)) * Math.min(1, dt * 8);
      if (!Array.isArray(d.trail)) d.trail = [];
      d.trail.push({ x: d.x, y: d.y - d.z });
      if (d.trail.length > 7) d.trail.shift();
    } else if (d.visualOnly && d.age >= (d.maxAge || 45)) {
      game.lootDrops.splice(i, 1);
    }
  }
  return pickedCount;
}

// One salvage lot, enough hide for either a longbow or the first pack upgrade.
const salvage = Object.freeze({ leather: 8, wood: 10, iron: 2, spirit_stone: 2 });
export function openStarterSupplyCrate(game, crate, guest = false) {
  if (!game || !crate || crate.opened) return { ok: false, reason: 'already_opened' };
  if (!hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  crate.opened = true;
  crate.hp = 0;
  const w = game.worlds?.surface || game.getCurrentWorld?.();
  if (w && Number.isFinite(crate.tx) && Number.isFinite(crate.ty)) {
    const t = getTile(w, crate.tx, crate.ty, false);
    if (t?.supplyCrate) { t.supplyCrate = null; markTileDirty(w, t); }
  }
  const orbs = guest ? [] : spawnLootBurst(game, crate.x, crate.y, salvage, {
    maxOrbsPerEntry: 1, pickupDelay: 1.3, skipBlessingDouble: true, layer: 'surface',
  });
  if (game.activeLayer === 'surface') {
    game.audio?.play?.('crit_crunch');
    game.spawnParticles?.(crate.x, crate.y, '#eab859', 14, { gravity: 240, vyBias: -115 });
    game.spawnFloat?.(crate.x, crate.y - 32, '旧箱拆解', '#fbbf24');
    if (!guest) game.addLog?.('精选兽皮可制成穿云角弓，也能缝成更大的储物袋。', 'gold');
  }
  game.publishSalvage?.(crate);
  const result = { ok: true, opened: true, orbsSpawned: orbs.length };
  if (guest) {
    result.grantedBatches = Object.entries(salvage).map(([itemId, quantity]) =>
      ({ itemId, quantity, qty: quantity, quality: 'normal', source: 'loot' }));
  }
  return result;
}

export function damageStarterCrate(game, crate, dmg = 18, guest = false) {
  if (!game || !crate || crate.opened) return { ok: false, opened: false };
  if (!hasSimulationAuthority(game)) return { ok: false, reason: 'host_only' };
  const take = Math.max(8, Math.round(Number(dmg) || 18));
  crate.hp = Math.max(0, (crate.hp ?? 36) - take);
  crate.hitFlash = 0.14;
  game.spawnParticles?.(crate.x, crate.y, '#fbbf24', 8, { gravity: 220, vyBias: -95 });
  game.spawnFloat?.(crate.x, crate.y - 18, `-${take}`, '#fbbf24');
  game.audio?.play?.('hit');
  return crate.hp <= 0 ? openStarterSupplyCrate(game, crate, guest) : { ok: true, opened: false, hp: crate.hp };
}

registerNetCommand('field:salvage', {
  domain: 'field', rateLimitMs: 100,
  validate(_game, input) {
    return typeof input?.id === 'string' && input.id.length <= 96 &&
      (input.action === 'open' || input.action === 'hit') ? { ok: true } : { ok: false, reason: 'invalid_crate' };
  },
  executeHost(game, { id, action }, ctx) {
    const c = game.starterCrates?.find(box => box.id === id);
    const actor = ctx.isRemoteGuest ? game.multiplayer?.remotePlayersById?.[ctx.actorId] : game.player;
    const layer = ctx.isRemoteGuest ? actor?.layer : game.activeLayer;
    if (!actor || !c || c.opened || actor.downed || layer !== 'surface' ||
        !(Math.hypot(actor.x - c.x, actor.y - c.y) < (action === 'open' ? 96 : 125))) {
      return { ok: false, reason: 'unavailable' };
    }
    return action === 'open' ? openStarterSupplyCrate(game, c, ctx.isRemoteGuest)
      : damageStarterCrate(game, c, 20, ctx.isRemoteGuest);
  },
});

export function trySalvage(game, crate, action = 'open') {
  return dispatchNetCommand(game, 'field:salvage', { id: crate?.id, action });
}

// P1-02：序列化/严校验/水合首分钟【旧世军火补给箱】（含地块 tile.supplyCrate 原子重建！）
export function serializeStarterCrates(game) {
  const list = Array.isArray(game?.starterCrates) ? game.starterCrates : [];
  const out = [];
  for (const c of list) {
    if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !c.id) continue;
    const tx = Number.isFinite(c.tx) ? Math.floor(c.tx) : Math.floor((Number(c.x) || 0) / TILE_SIZE);
    const ty = Number.isFinite(c.ty) ? Math.floor(c.ty) : Math.floor((Number(c.y) || 0) / TILE_SIZE);
    if (!Number.isSafeInteger(tx) || !Number.isSafeInteger(ty)) continue;
    const maxHp = Math.max(1, Math.round(Number.isFinite(c.maxHp) ? c.maxHp : 36));
    const opened = !!c.opened;
    const hp = opened ? 0 : Math.max(0, Math.min(maxHp, Math.round(Number.isFinite(c.hp) ? c.hp : maxHp)));
    out.push({
      id: c.id.slice(0, 64),
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim().slice(0, 48) : '旧世军火补给箱',
      tx,
      ty,
      x: Number.isFinite(c.x) ? Math.round(c.x) : (tx * TILE_SIZE + 16),
      y: Number.isFinite(c.y) ? Math.round(c.y) : (ty * TILE_SIZE + 16),
      hp,
      maxHp,
      opened,
      glowColor: typeof c.glowColor === 'string' && c.glowColor.length <= 24 ? c.glowColor : '#fbbf24',
    });
    if (out.length >= 16) break;
  }
  return out;
}

export function validateStarterCratesPayload(raw) {
  if (raw === null || raw === undefined) return { ok: true, data: [] };
  if (!Array.isArray(raw)) return { ok: false, error: '[entities] starterCrates must be an array' };
  const clean = [];
  const seen = new Set();
  for (const c of raw) {
    if (!c || typeof c !== 'object' || Array.isArray(c) || Object.prototype.toString.call(c) !== '[object Object]') {
      return { ok: false, error: '[entities] starterCrate entry must be a plain object' };
    }
    if (typeof c.id !== 'string' || !c.id.trim() || c.id.length > 64) {
      return { ok: false, error: '[entities] invalid starterCrate id' };
    }
    if (!Number.isSafeInteger(c.tx) || !Number.isSafeInteger(c.ty)) {
      return { ok: false, error: '[entities] starterCrate tx/ty must be safe integers' };
    }
    if (c.x !== undefined && (typeof c.x !== 'number' || !Number.isFinite(c.x))) {
      return { ok: false, error: '[entities] starterCrate x must be finite number' };
    }
    if (c.y !== undefined && (typeof c.y !== 'number' || !Number.isFinite(c.y))) {
      return { ok: false, error: '[entities] starterCrate y must be finite number' };
    }
    if (c.opened !== undefined && typeof c.opened !== 'boolean') {
      return { ok: false, error: '[entities] starterCrate opened must be boolean' };
    }
    if (c.hp !== undefined && (typeof c.hp !== 'number' || !Number.isFinite(c.hp) || c.hp < 0)) {
      return { ok: false, error: '[entities] starterCrate hp must be non-negative finite number' };
    }
    if (c.maxHp !== undefined && (typeof c.maxHp !== 'number' || !Number.isFinite(c.maxHp) || c.maxHp < 1)) {
      return { ok: false, error: '[entities] starterCrate maxHp must be positive finite number' };
    }
    if (c.name !== undefined && typeof c.name !== 'string') {
      return { ok: false, error: '[entities] starterCrate name must be string' };
    }
    if (c.glowColor !== undefined && typeof c.glowColor !== 'string') {
      return { ok: false, error: '[entities] starterCrate glowColor must be string' };
    }
    if (seen.has(c.id)) return { ok: false, error: '[entities] duplicate starterCrate id' };
    seen.add(c.id);
    const maxHp = Math.max(1, Math.round(c.maxHp ?? 36));
    const opened = c.opened === true;
    const hp = opened ? 0 : Math.max(0, Math.min(maxHp, Math.round(c.hp ?? maxHp)));
    clean.push({
      id: c.id.trim(),
      name: (c.name && c.name.trim()) ? c.name.trim().slice(0, 48) : '旧世军火补给箱',
      tx: c.tx,
      ty: c.ty,
      x: c.x !== undefined ? Math.round(c.x) : (c.tx * TILE_SIZE + 16),
      y: c.y !== undefined ? Math.round(c.y) : (c.ty * TILE_SIZE + 16),
      hp,
      maxHp,
      hitFlash: 0,
      opened,
      glowColor: typeof c.glowColor === 'string' && c.glowColor.length <= 24 ? c.glowColor : '#fbbf24',
    });
    if (clean.length >= 16) break;
  }
  return { ok: true, data: clean };
}

export function hydrateStarterCrates(game, raw) {
  if (!game || typeof game !== 'object') return [];
  const check = validateStarterCratesPayload(raw);
  if (!check.ok) throw new TypeError(check.error);

  const w = game.worlds?.surface || game.getCurrentWorld?.();
  // 清理旧世界残余补给箱地块引用
  if (w && Array.isArray(game.starterCrates)) {
    for (const prev of game.starterCrates) {
      if (prev && Number.isSafeInteger(prev.tx) && Number.isSafeInteger(prev.ty)) {
        const pt = getTile(w, prev.tx, prev.ty, false);
        if (pt?.supplyCrate) pt.supplyCrate = null;
      }
    }
  }

  game.starterCrates = check.data;
  if (w) {
    for (const c of game.starterCrates) {
      const t = getTile(w, c.tx, c.ty, !c.opened);
      if (!t) continue;
      if (!c.opened) {
        t.supplyCrate = c;
      } else if (t.supplyCrate) {
        t.supplyCrate = null;
      }
      markTileDirty(w, t);
    }
  }
  return game.starterCrates;
}

export function ensureEnemyNetId(enemy) {
  if (!enemy || typeof enemy !== 'object') return null;
  if (typeof enemy.netId !== 'string' || !enemy.netId) {
    const eid = (typeof enemy.id === 'string' && enemy.id) ? enemy.id : `en_${_enemyNetSeq++}`;
    enemy.id = eid;
    enemy.netId = eid;
  }
  return enemy.netId;
}

function createDeterministicEcoRng(seed) {
  let s = (Math.floor(Number(seed) || 2026) >>> 0) || 0x9e3779b9;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAFE_ZONE_WILD_PUSH_MARGIN_TILES = 4;

/**
 * 判断敌怪是否属于“日常随机/野外游荡怪”（受宗门安全区结界约束：不在安全区内刷新、触及边界自动脱战折返）。
 * 血月、四关攻关、主动袭击/天机突袭、护镖、秘境、Boss、攻城图等事件敌怪均豁免，保持原有攻防体验。
 */
export function isDailyWildEnemy(en, game = null) {
  if (!en || typeof en !== 'object') return false;
  // 月潮只放行有事件标记的敌军；野兽不会因异象无端越过护山界。
  if (
    en.isRaid || en.sortieEnd ||
    en.waveTag ||
    en.passSiegeId ||
    en._passSiegeTag ||
    en.breachRaider ||
    en.formerPassSiegeTag ||
    en.isBoss ||
    en.isGuardian ||
    en.isRiftBoss ||
    en.isRiftEnemy ||
    en.fromEvent ||
    en._bloodMoonWaveTag ||
    en._bloodWaveTag ||
    en.isBloodMoon ||
    en.raidId ||
    en._raidTag ||
    en._escortTag ||
    en.isOffworldSentinel ||
    en.aiRole ||
    en.isSapper ||
    en.isArtillery ||
    en.siegeTheme
  ) {
    return false;
  }
  return true;
}

/**
 * 将地表日常野怪的候选格坐标严格校正至宗门安全区外（SAFE_ZONE_RADIUS_TILES + 4 格之外）。
 * 非地表图层（矿洞/攻城）原样找可达落点；地表候选点若落入安全区内，默认沿宗门核心向外径向推出至野区。
 */
export function resolveWildernessEnemySpot(world, tx, ty, opts = {}) {
  if (!world) return null;
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const isSurface = !world.isSiege && !world.isSpaceSiege && !world.isCavern
    && (world.layerType || world.layer || 'surface') === 'surface';
  let candTx = Math.round(Number(tx));
  let candTy = Math.round(Number(ty));
  if (!Number.isFinite(candTx) || !Number.isFinite(candTy)) return null;

  const ctr = getSafeZoneCenter(world);
  const margin = Math.max(SAFE_ZONE_WILD_PUSH_MARGIN_TILES, Number(opts.marginTiles) || SAFE_ZONE_WILD_PUSH_MARGIN_TILES);
  const minWildTiles = SAFE_ZONE_RADIUS_TILES + margin;

  if (isSurface && isInSafeZone(world, candTx, candTy, true)) {
    if (opts.skipIfInSafeZone) return null;
    let dx = candTx - ctr.tx;
    let dy = candTy - ctr.ty;
    let d = Math.hypot(dx, dy);
    if (d < 0.001) {
      const ang = rng() * Math.PI * 2;
      dx = Math.cos(ang);
      dy = Math.sin(ang);
      d = 1;
    }
    const pushDist = minWildTiles + rng() * 6;
    candTx = Math.round(ctr.tx + (dx / d) * pushDist);
    candTy = Math.round(ctr.ty + (dy / d) * pushDist);
  }

  const tryFindAt = (targetTx, targetTy) => {
    const spot = findReachableSpawn(world, {
      origin: { tx: targetTx, ty: targetTy },
      target: { tx: targetTx, ty: targetTy },
      reachTarget: { tx: targetTx, ty: targetTy },
      minTiles: 0,
      maxTiles: 10,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
      jitter: opts.jitter ?? 0,
    });
    if (spot && (!isSurface || !isInSafeZone(world, spot.tx, spot.ty, true))) {
      return spot;
    }
    for (let r = 0; r <= 6; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const gx = targetTx + dx;
          const gy = targetTy + dy;
          if (isSurface && isInSafeZone(world, gx, gy, true)) continue;
          const t = getTile(world, gx, gy, !!world.isInfinite);
          if (t && !hasMountainRock(t) && !isTileBlocked(world, gx, gy, false, true)) {
            return { tx: gx, ty: gy, x: gx * TILE_SIZE + 16, y: gy * TILE_SIZE + 16, tile: t };
          }
        }
      }
    }
    return null;
  };

  let spot = tryFindAt(candTx, candTy);
  if (!spot && isSurface) {
    const baseAng = Math.atan2(candTy - ctr.ty, candTx - ctr.tx);
    for (let k = 1; k <= 6 && !spot; k++) {
      const ang = baseAng + (k % 2 === 1 ? 1 : -1) * Math.ceil(k / 2) * 0.55;
      const rx = Math.round(ctr.tx + Math.cos(ang) * (minWildTiles + 2));
      const ry = Math.round(ctr.ty + Math.sin(ang) * (minWildTiles + 2));
      spot = tryFindAt(rx, ry);
    }
  }
  if (!spot) return null;
  if (isSurface && isInSafeZone(world, spot.tx, spot.ty, true)) return null;
  return spot;
}

/**
 * 统一地表/地下日常随机野怪刷新入口：地表自动保证零安全区刷怪（落入安全区则推至安全区半径 + 4 格之外）。
 */
export function spawnRandomWildEnemy(game, opts = {}) {
  const world = opts.world || game?.getCurrentWorld?.() || game?.worlds?.surface;
  if (!world) return null;
  const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
  const ctr = getSafeZoneCenter(world);
  let candTx = Number.isFinite(Number(opts.tx)) ? Number(opts.tx) : null;
  let candTy = Number.isFinite(Number(opts.ty)) ? Number(opts.ty) : null;
  if (candTx === null || candTy === null) {
    const originTx = Number.isFinite(Number(opts.originTx))
      ? Number(opts.originTx)
      : (Number.isFinite(Number(game?.player?.x)) ? Math.floor(game.player.x / TILE_SIZE) : ctr.tx);
    const originTy = Number.isFinite(Number(opts.originTy))
      ? Number(opts.originTy)
      : (Number.isFinite(Number(game?.player?.y)) ? Math.floor(game.player.y / TILE_SIZE) : ctr.ty);
    const ang = rng() * Math.PI * 2;
    const rad = (Number(opts.minTiles) || 6) + rng() * (Number(opts.spanTiles) || 34);
    candTx = Math.round(originTx + Math.cos(ang) * rad);
    candTy = Math.round(originTy + Math.sin(ang) * rad);
  }
  const spot = resolveWildernessEnemySpot(world, candTx, candTy, {
    rng,
    marginTiles: opts.marginTiles ?? SAFE_ZONE_WILD_PUSH_MARGIN_TILES,
    skipIfInSafeZone: !!opts.skipIfInSafeZone,
    jitter: opts.jitter ?? 0,
  });
  if (!spot) return null;
  const kind = opts.kind || (rng() < 0.25 ? 'runner_zombie' : rng() < 0.55 ? 'raider' : 'zombie');
  const scale = Number.isFinite(Number(opts.scale)) ? Number(opts.scale) : 1.0;
  const en = createEnemy(kind, spot.x, spot.y, scale);
  if (opts.push !== false && game) {
    const layer = world.layerType || world.layer || game.activeLayer || 'surface';
    if (game.enemies && Array.isArray(game.enemies[layer])) {
      game.enemies[layer].push(en);
    } else if (typeof game.getCurrentEnemies === 'function') {
      game.getCurrentEnemies().push(en);
    }
  }
  return en;
}

// 在已加载的山谷中成对择地；同种雌雄相邻，野猪只落在安全区外。
export function spawnInitialEcosystem(game) {
  const w = game.worlds.surface;
  const cx = w.spawnX * TILE_SIZE + 16;
  const cy = w.spawnY * TILE_SIZE + 16;

  // P1-18：同种开局重置敌怪联机序号，并基于世界种子生成确定性初始敌怪位置与 netId（表世界 surface_init_0..N / 地宫 cavern_init_0..N）
  resetEntityNetIdSeq(1);
  const surfaceSeed = Number.isFinite(Number(w?.seed)) ? Math.floor(Number(w.seed)) : 2026;
  const surfaceRng = createDeterministicEcoRng(surfaceSeed ^ 0x51a7c3);
  let surfaceInitIdx = 0;
  const pushSurfaceInitEnemy = (en) => {
    if (!en) return null;
    const nid = `surface_init_${surfaceInitIdx++}`;
    en.id = nid;
    en.netId = nid;
    game.enemies.surface.push(en);
    return en;
  };

  // 在宗门东侧青石道旁刷出友善的【青云游商 NPC】，走近按 F 即可互动交易！
  game.merchants = [
    createMerchant(cx + 108, cy + 12, '青云游商·沈万山'),
  ];

  seedWildlife(game, createBeast);

  // 在宗门安全区之外的旧世街区和荒原刷出初始游荡魔尸与劫修（严格避开安全区半径 24 格内，确保开局 100% 安心种田，且保持同种确定性！）
  const spawnOpenEnemy = (kind, tx, ty, useReachable = true) => {
    if (!useReachable && !isInSafeZone(w, tx, ty, true)) {
      for (let k = 0; k < 9; k++) {
        const gx = tx + (k % 3) - 1;
        const gy = ty + Math.floor(k / 3) - 1;
        if (isInSafeZone(w, gx, gy, true)) continue;
        const t = getTile(w, gx, gy, false);
        if (t && !hasMountainRock(t) && !isTileBlocked(w, gx, gy, false, true)) {
          pushSurfaceInitEnemy(createEnemy(kind, gx * TILE_SIZE + 16, gy * TILE_SIZE + 16));
          return;
        }
      }
    }
    const spot = resolveWildernessEnemySpot(w, tx, ty, {
      rng: surfaceRng,
      marginTiles: SAFE_ZONE_WILD_PUSH_MARGIN_TILES,
      jitter: 0,
    });
    if (spot) {
      pushSurfaceInitEnemy(createEnemy(kind, spot.x, spot.y));
    }
  };
  // Opening salvage and a patrol outside the protected valley.
  game.lootDrops = [];
  game.starterCrates = [];
  game.dashMines = [];
  game.comboStreak = { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
  game.riftPortalPos = null;
  ensureRiftPortalPos(game);
  const crateSpot = findReachableSpawn(w, {
    origin: { x: cx, y: cy },
    target: { tx: w.spawnX + 8, ty: w.spawnY + 3 },
    minDistance: 210,
    maxDistance: 360,
    clearanceRadius: 1,
    avoidRock: true,
    isHostile: false,
  });
  if (crateSpot) {
    const crate = {
      id: 'starter_armory_crate',
      name: '旧世军火补给箱',
      hp: 36,
      maxHp: 36,
      hitFlash: 0,
      opened: false,
      tx: crateSpot.tx,
      ty: crateSpot.ty,
      x: crateSpot.x,
      y: crateSpot.y,
      glowColor: '#fbbf24',
    };
    game.starterCrates.push(crate);
    const ct = getTile(w, crateSpot.tx, crateSpot.ty, false);
    if (ct) {
      ct.supplyCrate = crate;
      markTileDirty(w, ct);
    }
    // 4 只低血练手尸傀置于安全区东缘之外（SAFE_ZONE_RADIUS_TILES + 5 格野区入口），绝不打扰宗门山谷种田！
    const fodderOffsets = [[0, -2], [2, 0], [1, 2], [-1, 3]];
    const wildEdgeTx = w.spawnX + SAFE_ZONE_RADIUS_TILES + 5;
    const wildEdgeTy = w.spawnY + 1;
    for (const [fdx, fdy] of fodderOffsets) {
      const fSpot = resolveWildernessEnemySpot(w, wildEdgeTx + fdx, wildEdgeTy + fdy, {
        rng: surfaceRng,
        marginTiles: SAFE_ZONE_WILD_PUSH_MARGIN_TILES,
        jitter: 0,
      });
      if (fSpot && !isInSafeZone(w, fSpot.tx, fSpot.ty, true)) {
        const z = createEnemy('zombie', fSpot.x, fSpot.y, 1.0);
        z.name = '游荡尸傀';
        z.hp = 34;
        z.maxHp = 34;
        z.dmg = 6;
        z.speed = 54;
        z.aggro = false;
        z.isStarterFodder = true;
        pushSurfaceInitEnemy(z);
      }
    }
  }

  // 药房与五金铺室内各潜伏 1 只游荡魔尸，进店搜刮更具临场感！
  spawnOpenEnemy('zombie', w.spawnX + 19, w.spawnY - 3, false);
  spawnOpenEnemy('zombie', w.spawnX + 14, w.spawnY + 4, false);
  for (let i = 0; i < 12; i++) {
    const tx = w.spawnX + 15 + Math.floor(surfaceRng() * 20);
    const ty = w.spawnY - 12 + Math.floor(surfaceRng() * 20);
    spawnOpenEnemy(i % 4 === 0 ? 'runner_zombie' : 'zombie', tx, ty, true);
  }
  for (let i = 0; i < 8; i++) {
    const tx = w.spawnX - 8 + Math.floor(surfaceRng() * 24);
    const ty = w.spawnY + 18 + Math.floor(surfaceRng() * 16);
    spawnOpenEnemy(i % 3 === 0 ? 'raider' : 'zombie', tx, ty, true);
  }

  // 地下矿洞刷出地脉傀儡 + 4座古墓守卫 + 北侧龙殿古龙王 Boss（确定性种子生成 + cavern_init_0..N）！
  const cw = game.worlds.cavern;
  if (!cw) return;
  const cavernSeed = Number.isFinite(Number(cw?.seed)) ? Math.floor(Number(cw.seed)) : (surfaceSeed + 1009);
  const cavernRng = createDeterministicEcoRng(cavernSeed ^ 0x3b8f91);
  let cavernInitIdx = 0;
  const pushCavernInitEnemy = (en) => {
    if (!en) return null;
    const nid = `cavern_init_${cavernInitIdx++}`;
    en.id = nid;
    en.netId = nid;
    game.enemies.cavern.push(en);
    return en;
  };
  const spawnCavOpen = (kind, gx, gy, scale = 1.0) => {
    const tx = Math.max(2, Math.min(cw.width - 3, Math.floor(gx / TILE_SIZE)));
    const ty = Math.max(2, Math.min(cw.height - 3, Math.floor(gy / TILE_SIZE)));
    if (!isTileBlocked(cw, tx, ty, false, true)) {
      pushCavernInitEnemy(createEnemy(kind, tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, scale));
    }
  };
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const dist = 260 + cavernRng() * 340;
    spawnCavOpen('cave_golem', cw.spawnX * TILE_SIZE + Math.cos(ang) * dist, cw.spawnY * TILE_SIZE + Math.sin(ang) * dist);
  }
  if (Array.isArray(cw.tombChambers)) {
    for (const ch of cw.tombChambers) {
      spawnCavOpen('cave_golem', ch.x + 48, ch.y + 32, 1.0 + ch.tier * 0.15);
    }
  }
  if (cw.dragonSpawn) {
    const dragon = createEnemy('boss_crystal_dragon', cw.dragonSpawn.x, cw.dragonSpawn.y, 1.0);
    pushCavernInitEnemy(dragon);
  }
}

export function getPlayerStats(game) {
  const p = game.player;
  const realm = REALMS[p.realm] || REALMS[0];
  const weapon = EQUIPMENT.weapons[p.weapon] || EQUIPMENT.weapons.wood_sword;
  const armor = EQUIPMENT.armors[p.armor] || EQUIPMENT.armors.cloth_robe;
  const relic = p.relic ? EQUIPMENT.relics[p.relic] : null;
  const mount = p.mountId ? game.beasts.find(b => b.id === p.mountId && b.tamed) : null;
  const mountSp = mount && BEAST_SPECIES[mount.speciesId]?.rideable !== false ? BEAST_SPECIES[mount.speciesId] : null;

  const affixState = getPlayerAffixState(game);
  const cycle = trainingCycle(p);
  let dmg = weapon.dmg * affixState.weaponMult + realm.dmgBonus + cycle.dmg;
  // 修为大道树技能加成：剑道体修(sword_intent)近战+18%，天工赛博(spirit_aim)远程/飞剑+22%
  if (weapon.type === 'melee' && hasDaoSkillFlag(p, 'sword_intent')) dmg *= 1.18;
  if ((weapon.type === 'ranged' || weapon.type === 'magic') && hasDaoSkillFlag(p, 'spirit_aim')) dmg *= 1.22;
  // 九州六大势力永久征服加成：玄天剑城【玄天剑意】近战/飞剑+20%，赤炎重工堡【赤炎重工补给】枪械/重炮+25%！
  if (carries(game,2) && weapon.type === 'melee' && p.qi < p.maxQi*.3) dmg *= 1.3;
  if (carries(game,6) && game._dipperEcho > 0 && (weapon.type === 'ranged' || weapon.type === 'magic')) dmg *= 1.2;
  if (carries(game,7) && p.maxQi > 0 && p.qi >= p.maxQi) dmg *= 1.4;
  const armyBonus = getArmyUpgradeBonus(game);
  const oathBuff = typeof getCompanionOathBuff === 'function' ? getCompanionOathBuff(game) : null;
  const ngMods = typeof getNgPlusModifiers === 'function' ? getNgPlusModifiers(game) : null;
  const mwBonus = typeof getMasterworkPassiveBonuses === 'function' ? getMasterworkPassiveBonuses(game) : null;
  const tradMods = Traditions.getTraditionModifiers(game);
  const anatomyMods = Anatomy.getAnatomyModifiers(game);
  const weaponModStats = ScavengeMod.getWeaponModModifiers(game, weapon.id);
  const comboMods = getComboStreakModifiers(game);
  const blessingMods = getSafeExpeditionBlessingMods(game);
  const fusionMods = SandboxFusion.getFusionStatModifiers(game);
  const pastoralMods = ArtisanMachines.getActivePastoralBuffModifiers(game);
  const artifactMods = DwarfFortress.getArtifactPassiveBonuses(game);
  const regBuffMods = getEntityBuffModifiers(game, p);
  const wonderMods = getWonderPassiveModifiers(game);
  if (wonderMods?.weaponDamageMult > 1) dmg *= wonderMods.weaponDamageMult;
  if (artifactMods?.atkBonus > 0) dmg += artifactMods.atkBonus;
  if (regBuffMods.dmgBonus !== 0) dmg += regBuffMods.dmgBonus;
  if ((weapon.type === 'melee' || weapon.type === 'magic') && ownsSettlement(game, 'xuantian')) dmg *= 1.20;
  if ((weapon.type === 'ranged' || weapon.splash || weapon.beam || weapon.orbital) && ownsSettlement(game, 'chiyan')) dmg *= 1.25;
  if (weapon.type === 'melee' || weapon.type === 'magic') {
    dmg *= armyBonus.meleeMult;
    if (oathBuff?.meleeDmgMult > 1) dmg *= oathBuff.meleeDmgMult;
    if (mwBonus?.meleeDmgMult > 1) dmg *= mwBonus.meleeDmgMult;
    if (anatomyMods.meleeDmgMult !== 1) dmg *= anatomyMods.meleeDmgMult;
  }
  if (weapon.type === 'ranged' || weapon.splash || weapon.beam || weapon.orbital) {
    dmg *= armyBonus.rangedMult;
    if (oathBuff?.rangedDmgMult > 1) dmg *= oathBuff.rangedDmgMult;
    if (mwBonus?.rangedDmgMult > 1) dmg *= mwBonus.rangedDmgMult;
    if (anatomyMods.rangedDmgMult !== 1) dmg *= anatomyMods.rangedDmgMult;
  }
  if (weaponModStats.dmgMult !== 1) dmg *= weaponModStats.dmgMult;
  if (tradMods.combatPowerMult > 1) dmg *= tradMods.combatPowerMult;
  if (ngMods?.active) {
    if (ngMods.dmgMult && ngMods.dmgMult !== 1) dmg *= ngMods.dmgMult;
    const isHeavyW = !!(weapon.orbital || weapon.beam || weapon.splash || weapon.id === 'heavy_cannon' || weapon.id === 'railgun' || weapon.id === 'orbital_beacon');
    if (isHeavyW && ngMods.heavyDmgMult && ngMods.heavyDmgMult !== 1) dmg *= ngMods.heavyDmgMult;
  }
  if (game.hasPolicy('martial_dao')) dmg *= 1.25;
  if (hasSectElder(game, 'war_elder')) dmg *= 1.2;
  if (game.activeLayer === 'siege' && game.hasTech('war_logistics')) dmg *= 1.3;
  if (fusionMods.dmgMult !== 1) dmg *= fusionMods.dmgMult;
  if (regBuffMods.dmgMult !== 1) dmg *= regBuffMods.dmgMult;
  if (pastoralMods.combatDmgMult) dmg *= pastoralMods.combatDmgMult;

  let maxHp = realm.maxHp + cycle.hp + Math.round(armor.hpBonus * affixState.armorMult) + (oathBuff?.maxHpBonus || 0) + (mwBonus?.maxHpBonus || 0) + (regBuffMods.maxHpBonus || 0) + (pastoralMods.maxHpBonus || 0);
  if (hasDaoSkillFlag(p, 'longevity_body')) maxHp = Math.round(maxHp * 1.25);
  if (armyBonus.hpMult > 1) maxHp = Math.round(maxHp * armyBonus.hpMult);
  if (ngMods?.active && ngMods.hpMult && ngMods.hpMult !== 1) maxHp = Math.max(40, Math.round(maxHp * ngMods.hpMult));
  const maxQi = realm.maxQi + cycle.qi + (regBuffMods.maxQiBonus || 0);
  let def = Math.round(armor.def * affixState.armorMult) + (weapon?.defBonus || 0) + (relic?.defBonus || 0) + (fusionMods.defBonus || 0) + (pastoralMods.defBonus || 0) + (artifactMods?.defBonus || 0) + (regBuffMods.defBonus || 0);
  if (hasSectElder(game, 'war_elder')) def = Math.round(def * 1.2);
  if (anatomyMods.defMult !== 1) def = Math.max(0, Math.round(def * anatomyMods.defMult));
  if (fusionMods.defMult !== 1) def = Math.max(0, Math.round(def * fusionMods.defMult));
  if (regBuffMods.defMult !== 1) def = Math.max(0, Math.round(def * regBuffMods.defMult));
  let speed = 155 + realm.speedBonus + cycle.speed;
  const effRelicSpeed = Math.max(relic?.speedMult || 1, fusionMods.speedMult || 1);
  if (effRelicSpeed !== 1) speed *= effRelicSpeed;
  if (mountSp) {
    speed = mountSp.rideSpeed * (game.hasTech('beast_taming') ? 1.25 : 1.0);
  } else if (anatomyMods.speedMult !== 1) {
    speed *= anatomyMods.speedMult;
  }
  if (ngMods?.active && ngMods.playerSpeedMult && ngMods.playerSpeedMult !== 1) {
    speed *= ngMods.playerSpeedMult;
  }
  // 青石神行砖 (+22% 移速)
  if (isOnStoneFloor(game.getCurrentWorld(), p.x, p.y)) speed *= 1.22;
  // 剑道体修【wind_step】：移速 +18%
  if (hasDaoSkillFlag(p, 'wind_step')) speed *= 1.18;
  // 九色灵鹿自然加速增益
  if ((p.speedBuffTimer || 0) > 0) {
    speed *= (p.speedBuffMult || 1.35);
  }
  // 淬炼词条【swift_wind 疾风连斩】：击杀后移速爆发 +35% 持续 2s
  if ((p.swiftWindTimer || 0) > 0) {
    speed *= 1.35;
  }
  // v3.2.0 连斩狂热移速 (+10%~22%) & 肉鸽赐福【狂风疾步】移速加成
  if (comboMods.speedMult > 1) speed *= comboMods.speedMult;
  if (blessingMods.speedMult > 1) speed *= blessingMods.speedMult;
  if (pastoralMods.speedMult && pastoralMods.speedMult !== 1) speed *= pastoralMods.speedMult;
  if (regBuffMods.speedMult !== 1) speed *= regBuffMods.speedMult;
  // v3.3.0 金丹大道 (realm >= 4) 御剑凌波主动滑翔提速 +42%
  const flightPriv = CoreOverhaul.getFlightPrivilege(game);
  const swordFlightActive = !!(p.swordFlight && !p.downed && !p.mountId && flightPriv.unlocked);
  if (swordFlightActive) {
    speed *= flightPriv.speedMult;
  }
  // 潜行/蹲伏模式：60% 移速，大幅降低噪音与尸群侦测范围
  if (p.stealth && !swordFlightActive) {
    speed *= 0.6;
  }
  const ocActive = (game.overclockTimer || 0) > 0;
  let nearSteleCrit = 0;
  if (tradMods.steleCritBonus > 0 && game.activeLayer === 'surface') {
    const sw = game.worlds?.surface;
    if (sw && findNearestBuildingTask(sw, p.x, p.y, 8, (t) => t.building?.id === 'memorial_stele' && !t.building.blueprint)) {
      nearSteleCrit = tradMods.steleCritBonus;
    }
  }
  const wonderCrit = game.wonderBuffs?.swordArray ? 0.12 : 0;
  const critChance = Math.min(0.95, Math.max(0.02, 0.08 + wonderCrit + (pastoralMods.critBonus || 0) + (armyBonus.critBonus || 0) + (oathBuff?.critBonus || 0) + nearSteleCrit + (ngMods?.active ? (ngMods.critBonus || 0) : 0) + (affixState.activeAffixes.has('crit_fury') ? 0.22 : 0) + (ocActive ? 0.15 : 0) + (anatomyMods.critDelta || 0) + (weaponModStats.critBonus || 0) + (comboMods.critBonus || 0) + (fusionMods.critBonus || 0) + (regBuffMods.critBonus || 0)));
  const critMult = (affixState.activeAffixes.has('crit_fury') ? 2.2 : 1.55) + (fusionMods.critMultBonus || 0) + (regBuffMods.critMultBonus || 0);
  const atkSpeedMult = (armyBonus.atkSpeedMult || 1.0) * (affixState.activeAffixes.has('swift_wind') ? 1.28 : 1.0) * (ocActive ? 1.35 : 1.0) * (anatomyMods.atkSpeedMult || 1.0) * (blessingMods.atkSpeedMult || 1.0) * (regBuffMods.atkSpeedMult || 1.0) * (pastoralMods.atkSpeedMult || 1.0);
  const flying = !!(mountSp && mountSp.flying);
  return {
    realm, weapon, armor, relic, mount, mountSp,
    dashCdMult: (relic?.dashCdMult ?? 1) * (carries(game,3) ? .75 : 1), mineBonus: relic?.mineBonus ?? 0,
    qiRegen: 4.2 + Math.max(relic?.qiRegen || 0, fusionMods.qiRegenBonus || 0) + (regBuffMods.qiRegenBonus || 0) + (pastoralMods.qiRegenBonus || 0),
    dmg: Math.round(dmg), maxHp, maxQi, def, speed, flying, swordFlight: swordFlightActive,
    critChance, critMult, atkSpeedMult, affixState, oathBuff, ngMods, mwBonus, tradMods,
    anatomyMods, weaponModStats, comboMods, blessingMods, fusionMods, pastoralMods, regBuffMods,
  };
}

export function isPointLit(game, x, y) {
  if (game.activeLayer === 'siege') return true;
  const world = game.getCurrentWorld();
  const isNight = game.activeLayer === 'cavern' || game.timeOfDay < 5.5 || game.timeOfDay > 19.5;
  if (!isNight) return true;
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  for (let dy = -9; dy <= 9; dy++) {
    for (let dx = -9; dx <= 9; dx++) {
      const tile = getTile(world, tx + dx, ty + dy, false);
      const b = tile?.building;
      if (!b || b.blueprint) continue;
      const def = BUILDINGS[b.id];
      if (!def?.light) continue;
      if (def.powerUse && game.power.ratio < 0.25) continue;
      const dist = Math.hypot((tx + dx) * TILE_SIZE + 16 - x, (ty + dy) * TILE_SIZE + 16 - y);
      if (dist <= def.light) return true;
    }
  }
  return false;
}

export function isNearLitCampfire(game, x, y, radius = 135) {
  if (game.activeLayer === 'siege') return false;
  const world = game.getCurrentWorld();
  if (!world) return false;
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const rTiles = Math.ceil(radius / TILE_SIZE);
  for (let dy = -rTiles; dy <= rTiles; dy++) {
    for (let dx = -rTiles; dx <= rTiles; dx++) {
      const tile = getTile(world, tx + dx, ty + dy, false);
      const bid = tile?.building?.id;
      if (bid && HEARTH_BUILDING_IDS.has(bid) && !tile.building.blueprint) {
        const dist = Math.hypot((tx + dx) * TILE_SIZE + 16 - x, (ty + dy) * TILE_SIZE + 16 - y);
        if (dist <= radius) return true;
      }
    }
  }
  return false;
}

// 记住刚飞过的安全地面。耗尽灵气时优先在附近降落，避免深山中关掉御剑后被卡住。
const lastSafeGround = new WeakMap();
function canLand(world, tx, ty, walkWater) {
  const t = getTile(world, tx, ty, false);
  if (!t || t.ground === 'void_space') return false;
  return !isTileBlocked(world, tx, ty, false, false, false) ||
    (walkWater && t.ground === 'water' && !hasMountainRock(t) && !t.building && !t.megaFootprint);
}
function rememberGround(game, walkWater) {
  const p = game.player, world = game.getCurrentWorld?.();
  if (!world) return;
  const tx = Math.floor(p.x / TILE_SIZE), ty = Math.floor(p.y / TILE_SIZE);
  const prev = lastSafeGround.get(p);
  if (prev?.world === world && prev.tx === tx && prev.ty === ty) return;
  if (canLand(world, tx, ty, walkWater)) lastSafeGround.set(p, {world, tx, ty});
}
function landAtNearest(game, forced) {
  const p = game.player, world = game.getCurrentWorld?.();
  if (!world) return true;
  const tx = Math.floor(p.x / TILE_SIZE), ty = Math.floor(p.y / TILE_SIZE);
  const walkWater = RealmPowers.canPlayerWalkOnWater(game);
  if (canLand(world, tx, ty, walkWater)) return true;
  function search(cx, cy, radius) {
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return false;
    let best = Infinity, dest = null;
    for (let y = cy-radius; y <= cy+radius; y++) {
      for (let x = cx-radius; x <= cx+radius; x++) {
        const px = (x+0.5)*TILE_SIZE, py = (y+0.5)*TILE_SIZE;
        const d = (p.x-px)**2 + (p.y-py)**2;
        if (d >= best || !canLand(world,x,y,walkWater)) continue;
        dest = {x:px, y:py};
        best = d;
      }
    }
    if (!dest) return false;
    p.x = dest.x;
    p.y = dest.y;
    return true;
  }
  if (search(tx, ty, 8)) return true;
  if (!forced) return false;
  // 读旧档可能没有本次飞行的落脚记录。只查已载入地块，不生成远处区块。
  const prev = lastSafeGround.get(p);
  return search(tx,ty,24) || (prev?.world === world && search(prev.tx,prev.ty,2)) ||
    search(world.spawnX,world.spawnY,8);
}

export function flightQiRate(game,privilege=CoreOverhaul.getFlightPrivilege(game)) {
  return (privilege.qiPerSec || 0) * (carries(game,4) ? .5 : 1);
}

export function toggleSwordFlight(game, forceState = null, opts = {}) {
  const p = game?.player;
  if (!game || !p) return { ok: false, active: false, reason: 'no_player' };
  if (p.downed || (typeof p.hp === 'number' && p.hp <= 0)) {
    p.swordFlight = false;
    p.swordFlightHeight = 0;
    return { ok: false, active: false, reason: 'player_downed' };
  }
  const flightPriv = CoreOverhaul.getFlightPrivilege(game);
  if (!flightPriv.unlocked) {
    p.swordFlight = false;
    p.swordFlightHeight = 0;
    if (!opts.silent) game.toast?.('需突破至【金丹大道】方可御剑穿山越海！', 'warn');
    return { ok: false, active: false, reason: 'realm_locked', requiredRealm: 4 };
  }
  const drivingVehicle = !!(p.inVehicleId || game.vehicles?.activeVehicleId);
  if (drivingVehicle || p.seatedAtPalace) {
    p.swordFlight = false;
    p.swordFlightHeight = 0;
    return { ok: false, active: false, reason: drivingVehicle ? 'in_vehicle' : 'seated' };
  }

  const next = typeof forceState === 'boolean' ? forceState : !p.swordFlight;
  if (next) {
    if (flightPriv.qiPerSec > 0 && (Number(p.qi) || 0) < 4 && !opts.free) {
      if (!opts.silent) game.toast?.('灵气不足，无法起剑御空！', 'warn');
      return { ok: false, active: false, reason: 'low_qi' };
    }
    if (p.mountId) p.mountId = null;
    p.stealth = false;
    rememberGround(game, RealmPowers.canPlayerWalkOnWater(game));
    p.swordFlight = true;
    p.swordFlightHeight = 1.0;
    if (!opts.silent) {
      game.audio?.play?.('sword_flight');
      game.effects?.push?.({ type: 'shockwave', x: p.x, y: p.y, radius: 64, life: 0.36, maxLife: 0.36, color: flightPriv.color });
      game.spawnParticles?.(p.x, p.y + 6, flightPriv.color, 16, { gravity: 110, vyBias: -90 });
      game.spawnFloat?.(p.x, p.y - 26, `${flightPriv.label} · 穿山越海`, flightPriv.color);
    }
    return { ok: true, active: true, reason: 'enabled' };
  }

  const wasActive = !!p.swordFlight;
  if (wasActive && !landAtNearest(game, !!opts.autoLand)) {
    if (!opts.silent && !opts.autoLand) game.toast?.('脚下无处落剑，移到山崖边缘再收剑。', 'warn');
    return { ok: false, active: true, reason: 'no_landing' };
  }
  lastSafeGround.delete(p);
  p.swordFlight = false;
  p.swordFlightHeight = 0;
  if (wasActive && !opts.silent) {
    game.spawnParticles?.(p.x, p.y + 8, '#bae6fd', 8, { gravity: 150, vyBias: -45 });
    if (opts.autoLand) {
      game.spawnFloat?.(p.x, p.y - 24, '灵气耗尽 · 平稳落剑', '#94a3b8');
    } else {
      game.spawnFloat?.(p.x, p.y - 24, '收剑落地', '#cbd5e1');
    }
  }
  return { ok: true, active: false, reason: opts.autoLand ? 'qi_depleted' : 'disabled' };
}

// 筑基后蓄力施放青莲剑气，横斩群敌并拨动沿途草木。
export function releaseChargeSwordWave(game, targetX = null, targetY = null, opts = null) {
  const p = game?.player;
  if (!game || !p) return { ok: false, reason: 'no_player' };
  const heldTime = Number(p.chargeTime || 0);
  p.chargeTime = 0;
  p.chargeRatio = 0;
  if (p.downed || (typeof p.hp === 'number' && p.hp <= 0)) {
    return { ok: false, reason: 'player_downed' };
  }
  const realmIdx = RealmPowers.getPlayerRealmIdx(game);
  if (realmIdx < 3) {
    return { ok: false, reason: 'realm_locked', requiredRealm: 3 };
  }
  if (opts?.minChargeRequired && heldTime < 0.35) {
    return { ok: false, reason: 'charge_too_short', heldTime };
  }

  const stats = getPlayerStats(game);
  const wx = Number.isFinite(Number(targetX))
    ? Number(targetX)
    : (Number.isFinite(Number(game.mouse?.worldX)) ? Number(game.mouse.worldX) : p.x + Math.cos(p.facing || 0) * 140);
  const wy = Number.isFinite(Number(targetY))
    ? Number(targetY)
    : (Number.isFinite(Number(game.mouse?.worldY)) ? Number(game.mouse.worldY) : p.y + Math.sin(p.facing || 0) * 140);
  const angle = Math.atan2(wy - p.y, wx - p.x);
  p.facing = angle;
  p.facingDir = CombatAnim.angleToCardinalDir(angle, p.facingDir || 'south');
  CombatAnim.triggerStrike(p, {
    angle,
    dir: p.facingDir,
    weaponId: p.weapon,
    weaponType: 'melee',
    color: '#38f9d7',
    isHeavy: true,
  });
  p.atkCd = Math.max(Number(p.atkCd) || 0, 0.28);
  p.swingTimer = 0.28;
  p.swingAngle = angle;

  const qiSpend = Math.min(Number(p.qi) || 0, 8);
  if (qiSpend > 0) p.qi = Math.max(0, Number(p.qi) - qiSpend);

  const waveRange = 178;
  const waveHalfWidth = 68;
  const fwdX = Math.cos(angle);
  const fwdY = Math.sin(angle);
  const perpX = -fwdY;
  const perpY = fwdX;

  // 剑气只拨动草木，不改变资源、耐久或掉落。
  const world = game.getCurrentWorld?.();
  let grassSwished = 0;
  if (world) {
    const visited = new Set();
    for (let dist = 20; dist <= waveRange; dist += 18) {
      for (let lat = -waveHalfWidth; lat <= waveHalfWidth; lat += 20) {
        const sx = p.x + fwdX * dist + perpX * lat;
        const sy = p.y + fwdY * dist + perpY * lat;
        const tx = Math.floor(sx / TILE_SIZE);
        const ty = Math.floor(sy / TILE_SIZE);
        const key = `${tx},${ty}`;
        if (visited.has(key)) continue;
        visited.add(key);
        if (nudgeTileSway(game, world, sx, sy, fwdX * 180, fwdY * 180, 1.8)) {
          grassSwished += 1;
        }
      }
    }
  }

  // 2) 横斩弧内全部敌怪（1.85× 重击暴击经权威 damageEnemy 结算）
  const waveDmg = Math.max(36, Math.round(stats.dmg * 1.85));
  const enemies = playerTargets(game);
  let enemiesHit = 0;
  for (const en of enemies.slice()) {
    if (!en || en.hp <= 0 || en._riftDespawnPending) continue;
    const dx = en.x - p.x;
    const dy = en.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > waveRange + 24) continue;
    let diff = Math.abs(Math.atan2(dy, dx) - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff <= 0.78 || d <= 52) {
      damageEnemy(game, en, waveDmg, '#38f9d7', p.x, p.y, {
        fromPlayer: true, isCrit: true, isHeavy: true, weaponId: p.weapon,
      });
      enemiesHit += 1;
    }
  }

  // 3) 干脆 38ms 顿帧 + 镜头轻震 + 青莲剑气特效与飞驰月弧弹道
  setHitStop(game, 0.038);
  game.addScreenShake?.(5.2);
  game.audio?.play?.('charge_slash');
  game.effects?.push?.({
    type: 'combo_slash',
    x: p.x,
    y: p.y,
    angle,
    range: waveRange,
    width: waveHalfWidth * 1.8,
    life: 0.34,
    maxLife: 0.34,
    color: '#38f9d7',
    isChargeWave: true,
  });
  game.effects?.push?.({
    type: 'shockwave',
    x: p.x + fwdX * 62,
    y: p.y + fwdY * 62,
    radius: 86,
    life: 0.34,
    maxLife: 0.34,
    color: '#69db7c',
  });
  if (Array.isArray(game.projectiles)) {
    game.projectiles.push({
      from: 'player',
      x: p.x + fwdX * 18,
      y: p.y + fwdY * 18,
      vx: fwdX * 560,
      vy: fwdY * 560,
      dmg: Math.max(18, Math.round(stats.dmg * 0.65)),
      pierce: 6,
      life: 0.32,
      color: '#38f9d7',
      kind: 'sword',
      isChargeWave: true,
      weaponId: p.weapon,
    });
  }
  game.spawnParticles?.(p.x + fwdX * 48, p.y + fwdY * 48, '#38f9d7', 16, { gravity: 130, vyBias: -80 });
  game.spawnParticles?.(p.x + fwdX * 68, p.y + fwdY * 68, '#a7f3d0', 8, { gravity: 110, vyBias: -60, flutter: true });
  game.spawnFloat?.(p.x, p.y - 32, '青莲剑气', '#38f9d7');

  return {
    ok: true,
    angle,
    waveDmg,
    enemiesHit,
    foliageCleared: 0,
    grassSwished,
    hitstop: 0.038,
  };
}

// 无限世界外域区块探索：随主角游历新区块流式激活周边区块，并按距离懒生成野外灵兽与外域敌寇（锁稳 60FPS！）
function populateOuterChunksNearPlayer(game) {
  const world = game.getCurrentWorld();
  if (!world?.isInfinite) return;
  const p = game.player;
  const pcx = Math.floor(Math.floor(p.x / TILE_SIZE) / CHUNK_SIZE);
  const pcy = Math.floor(Math.floor(p.y / TILE_SIZE) / CHUNK_SIZE);

  for (let dcy = -1; dcy <= 1; dcy++) {
    for (let dcx = -1; dcx <= 1; dcx++) {
      const cx = pcx + dcx;
      const cy = pcy + dcy;
      const chunk = ensureChunk(world, cx, cy);
      if (!chunk) continue;
      world.activeChunks?.add(chunk.key);
      if (chunk.entitiesSpawned) continue;

      const midTx = cx * CHUNK_SIZE + 8;
      const midTy = cy * CHUNK_SIZE + 8;
      const dist = Math.hypot(midTx - world.spawnX, midTy - world.spawnY);
      if (dist <= 45) {
        chunk.entitiesSpawned = true;
        continue;
      }
      chunk.entitiesSpawned = true;

      const findOpenInChunk = () => {
        const spot = findReachableSpawn(world, {
          origin: { x: p.x, y: p.y },
          target: { tx: midTx + Math.floor((Math.random() - 0.5) * 8), ty: midTy + Math.floor((Math.random() - 0.5) * 8) },
          minDistance: 160,
          maxDistance: 780,
          clearanceRadius: 0,
          avoidRock: true,
          isHostile: true,
          jitter: 6,
        });
        if (spot) return { tx: spot.tx, ty: spot.ty, tile: spot.tile };
        return null;
      };

      const scale = 1 + Math.min(2.2, (dist - 40) / 140);
      if (world.layerType === 'surface') {
        const enemies = game.enemies.surface;
        if (enemies.length < 45) {
          const cnt = Math.random() < 0.55 ? 2 : 1;
          for (let k = 0; k < cnt && enemies.length < 45; k++) {
            let spot = findOpenInChunk();
            if (!spot) break;
            if (isInSafeZone(world, spot.tx, spot.ty, true)) {
              spot = resolveWildernessEnemySpot(world, spot.tx, spot.ty, { marginTiles: SAFE_ZONE_WILD_PUSH_MARGIN_TILES });
              if (!spot || isInSafeZone(world, spot.tx, spot.ty, true)) continue;
            }
            const roll = Math.random();
            const biome = spot.tile?.biome || 'bamboo';
            const ground = spot.tile?.ground || '';
            const isDesert = biome === 'desert' || ground === 'desert_sand' || ground === 'red_canyon';
            const isSnow = biome === 'snow' || biome === 'glacier' || ground === 'snow' || ground === 'glacier_ice';
            const isVolcanic = biome === 'volcanic' || ground === 'basalt' || ground === 'lava';
            const kind = isDesert
              ? (roll < 0.38 ? 'burrow_scorpion' : roll < 0.64 ? 'flame_gunner' : 'raider')
              : isSnow
                ? (roll < 0.38 ? 'frost_wraith' : roll < 0.65 ? 'iron_halberdier' : 'raider')
                : isVolcanic
                  ? (roll < 0.34 ? 'void_stalker' : roll < 0.66 ? 'volatile_golem' : 'flame_gunner')
                  : biome === 'cursed'
                    ? (roll < 0.20 ? 'void_stalker' : roll < 0.38 ? 'qi_leech_priest' : roll < 0.56 ? 'shadow_splitter' : 'runner_zombie')
                    : biome === 'ruins'
                      ? (roll < 0.22 ? 'flame_gunner' : roll < 0.42 ? 'iron_halberdier' : roll < 0.60 ? 'shield_sentinel' : 'runner_zombie')
                      : biome === 'mountain'
                        ? (roll < 0.26 ? 'iron_halberdier' : roll < 0.48 ? 'volatile_golem' : roll < 0.66 ? 'shield_sentinel' : 'raider')
                        : (roll < 0.16 ? 'flame_gunner' : roll < 0.30 ? 'shadow_splitter' : roll < 0.56 ? 'raider' : 'zombie');
            enemies.push(createEnemy(kind, spot.tx * TILE_SIZE + 16, spot.ty * TILE_SIZE + 16, scale));
          }
        }
        wanderIntoChunk(game, createBeast, midTx, midTy);
      } else if (world.layerType === 'cavern') {
        const enemies = game.enemies.cavern;
        if (enemies.length < 36) {
          const spot = findOpenInChunk();
          if (spot) {
            const cRoll = Math.random();
            const cKind = cRoll < 0.25 ? 'volatile_golem' : cRoll < 0.45 ? 'shield_sentinel' : cRoll < 0.60 ? 'qi_leech_priest' : 'cave_golem';
            enemies.push(createEnemy(cKind, spot.tx * TILE_SIZE + 16, spot.ty * TILE_SIZE + 16, scale));
          }
        }
      }
    }
  }
}

function activeAttackItemId(game) {
  const slot = game.getActiveSlot?.() ?? game.backpackSlots?.[game.activeHotbar];
  return slot?.id ?? null;
}

// 只在重伤回宗时查询出生点，保护受围困的掌门，不改变日常远行的代价。
export function getRescueTerms(game) {
  const w = game.worlds.surface;
  const x = (w.spawnX + 0.5) * TILE_SIZE, y = (w.spawnY + 0.5) * TILE_SIZE;
  const besieged = !!(game.isBloodMoon || game.bloodMoonWave?.active ||
    game.enemies?.surface?.some(e => e?.hp > 0 && (e.x - x) ** 2 + (e.y - y) ** 2 <= (8 * TILE_SIZE) ** 2));
  const coins = Math.max(0, Math.floor(game.inv.credits || 0));
  return { seconds: besieged ? 8 : 2, cost: Math.min(35, besieged ? Math.floor(coins / 20) : coins) };
}

export function updatePlayer(game, dt) {
  const p = game.player;
  // 上一帧的致命伤不能被流血、饥饿的非致死下限或篝火回血抹掉。
  // 联机倒地仍须等救援计时归零，不能提前传回出生点。
  const defeated = !p.downed && p.hp <= 0;

  // 潜行/蹲伏支持（按住 Shift 键触发，同时兼容外部直接设置 p.stealth）
  if (game.keys) {
    const shiftHeld = !!(game.keys['ShiftLeft'] || game.keys['ShiftRight']);
    if (shiftHeld) {
      p.stealth = true;
      p._shiftStealth = true;
    } else if (p._shiftStealth) {
      p.stealth = false;
      p._shiftStealth = false;
    }
  }

  // 推进经 CoreRegistry.registerBuff 注册的主角动态状态增益计时
  tickEntityBuffs(game, p, dt);
  Duel.tickDuel(game,dt);
  tickRealm(game,dt);
  tickArms(game,dt,EnemyAI.hasLineOfSight);

  const stats = getPlayerStats(game);
  p.maxHp = stats.maxHp;
  p.maxQi = stats.maxQi;
  if (p.hp > p.maxHp) p.hp = p.maxHp;
  if (p.qi > p.maxQi) p.qi = p.maxQi;

  // 统一模拟时钟（仅在未暂停 simDt > 0 时推进，彻底杜绝暂停/开菜单吞掉法术连招窗口！）
  game.simElapsed = (game.simElapsed || 0) + dt;
  if (game._swordRainLayer && game._swordRainLayer!==(game.activeLayer||'surface')) {
    game.swordRainWindow=0;
    game.lastSwordRainAt=null;
    game._swordRainLayer=null;
  }
  if ((game.swordRainWindow || 0) > 0) {
    game.swordRainWindow = Math.max(0, game.swordRainWindow - dt);
  }
  if ((game.healArrayWindow || 0) > 0) {
    game.healArrayWindow = Math.max(0, game.healArrayWindow - dt);
  }

  // 持续输入时保留当前帧越过攻击冷却的余量，不能用闲置时间储存连发。
  const overflow = p.atkCd > 0 ? Math.max(0, dt - p.atkCd) : 0;
  p.atkCd = Math.max(0, p.atkCd - dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.beastSkillCd = Math.max(0, (p.beastSkillCd || 0) - dt);
  p.scrollCd = Math.max(0, (p.scrollCd || 0) - dt * (carries(game,5) && p.hp < p.maxHp*.5 ? 1.5 : 1));
  if (game._dipperEcho > 0) game._dipperEcho = Math.max(0,game._dipperEcho - dt);
  p._oathSwordCd = Math.max(0, (p._oathSwordCd || 0) - dt);
  p._oathResonancePulseCd = Math.max(0, (p._oathResonancePulseCd || 0) - dt);

  // 100ms 攻击输入缓冲：冷却结束瞬间无缝接出下一剑，挥剑连击手感丝滑！
  if ((p.attackBuffer || 0) > 0) {
    const sameItem = p.attackBufferSlot === game.activeHotbar &&
      p.attackBufferItemId === activeAttackItemId(game) && p.attackBufferWeapon === p.weapon;
    p.attackBuffer = sameItem ? Math.max(0, p.attackBuffer - dt) : 0;
    if (sameItem && p.atkCd <= 0 && !p.downed && !p.seatedAtPalace && !game.fishing?.active && !game.fishingMini?.active) {
      const bx = Number.isFinite(p.attackBufferX) ? p.attackBufferX : (p.x + Math.cos(p.facing || 0) * 80);
      const by = Number.isFinite(p.attackBufferY) ? p.attackBufferY : (p.y + Math.sin(p.facing || 0) * 80);
      p.attackBuffer = 0;
      if (playerAttack(game, bx, by) && overflow > 0) p.atkCd = Math.max(0.001, p.atkCd - overflow);
    }
  }
  // v3.2.0 连斩狂热计时与金青灵焰拖尾
  const cs = ensureComboStreak(game);
  if (cs.timer > 0) {
    cs.timer = Math.max(0, cs.timer - dt);
    if (cs.timer <= 0) {
      cs.count = 0;
      cs.tier = 0;
      p.comboStreakCount = 0;
      p.comboAuraTier = 0;
    } else if (cs.tier >= 1 && Math.random() < dt * (cs.tier >= 3 ? 11 : cs.tier >= 2 ? 7 : 4)) {
      game.spawnParticles?.(
        p.x + (Math.random() - 0.5) * 20,
        p.y + (Math.random() - 0.5) * 18,
        cs.tier >= 2 && Math.random() < 0.5 ? '#38f9d7' : '#fde047',
        1,
        { gravity: 80, vyBias: -45, size: cs.tier >= 3 ? 3 : 2 }
      );
    }
  }
  // v3.2.0 联机濒死倒地救援倒计时（可缓慢爬行，期间免疫致死伤；25 秒归零安全回城不卡死）
  let downedTimedOut = false;
  if (p.downed) {
    p.downedTimer = Math.max(0, (p.downedTimer ?? 25) - dt);
    if (Math.random() < dt * 3.5) {
      game.spawnParticles?.(p.x + (Math.random() - 0.5) * 22, p.y - 6, Math.random() < 0.5 ? '#ef4444' : '#fbbf24', 1);
    }
    if (p.downedTimer <= 0) {
      p.downed = false;
      p.downedTimer = 0;
      p.reviveProgress = 0;
      downedTimedOut = true;
    }
  }
  //  天工超频状态与散热冷却倒计时
  if ((game.overclockTimer || 0) > 0) {
    game.overclockTimer = Math.max(0, game.overclockTimer - dt);
    if (Math.random() < dt * 7) {
      game.spawnParticles?.(p.x + (Math.random() - 0.5) * 26, p.y + (Math.random() - 0.5) * 26, Math.random() < 0.5 ? '#38f9d7' : '#fde047', 1);
    }
    if (game.overclockTimer <= 0) {
      game.overclockHeatTimer = 4.0;
      game.overclockCooldown = Math.max(game.overclockCooldown || 0, 4.0);
      game.spawnFloat?.(p.x, p.y - 24, '超频散热 (4s)', '#94a3b8');
      game.toast?.('天工超频结束，进入 4 秒温和散热冷却。');
    }
  }
  if ((game.overclockCooldown || 0) > 0) {
    game.overclockCooldown = Math.max(0, game.overclockCooldown - dt);
  }
  if ((game.overclockHeatTimer || 0) > 0) {
    game.overclockHeatTimer = Math.max(0, game.overclockHeatTimer - dt);
  }
  game._thunderShieldComboCd = Math.max(0, (game._thunderShieldComboCd || 0) - dt);
  if ((p.comboTimer || 0) > 0) {
    p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.comboTimer <= 0) p.comboCount = 0;
  }
  if (Array.isArray(game.afterimages) && game.afterimages.length > 0 && !game._afterimagesDecayedByLoop) {
    for (let i = game.afterimages.length - 1; i >= 0; i--) {
      game.afterimages[i].life -= dt;
      if (game.afterimages[i].life <= 0) game.afterimages.splice(i, 1);
    }
  }
  if ((p.dashInvuln || 0) > 0) {
    p.dashInvuln = Math.max(0, p.dashInvuln - dt);
  }
  if (Array.isArray(p.dashTrail) && p.dashTrail.length > 0) {
    for (let i = p.dashTrail.length - 1; i >= 0; i--) {
      p.dashTrail[i].life -= dt;
      if (p.dashTrail[i].life <= 0) p.dashTrail.splice(i, 1);
    }
  }
  if ((p.speedBuffTimer || 0) > 0) {
    p.speedBuffTimer = Math.max(0, p.speedBuffTimer - dt);
  }
  if ((p.swiftWindTimer || 0) > 0) {
    p.swiftWindTimer = Math.max(0, p.swiftWindTimer - dt);
  }
  p._frostNovaCd = Math.max(0, (p._frostNovaCd || 0) - dt);
  if ((p.shieldTimer || 0) > 0) {
    p.shieldTimer = Math.max(0, p.shieldTimer - dt);
    if (p.shieldTimer <= 0) p.shield = 0;
  }
  // 淬炼词条【star_blessing 星辰庇佑】：周期自动凝结护体星盾 (+45 护盾，受 NG+ shieldMult 影响，上限 90)
  if (stats.affixState?.activeAffixes?.has('star_blessing')) {
    p._starShieldCd = Math.max(0, (p._starShieldCd ?? 2) - dt);
    const ngSh = stats.ngMods?.active ? (stats.ngMods.shieldMult ?? 1) : 1;
    const capSh = Math.round(90 * ngSh);
    if (p._starShieldCd <= 0 && (p.shield || 0) < capSh && ngSh > 0) {
      p._starShieldCd = 10.0;
      const addSh = Math.max(1, Math.round(45 * ngSh));
      p.shield = Math.min(capSh, (p.shield || 0) + addSh);
      p.shieldTimer = Math.max(p.shieldTimer || 0, 12.0);
      game.spawnParticles?.(p.x, p.y - 6, '#38bdf8', 8);
      game.spawnFloat?.(p.x, p.y - 24, `星辰护盾 +${addSh}`, '#7dd3fc');
    }
  }

  // v3.3.1 四柱聚灵大阵感应：阵内打坐/静修修炼速度直接翻倍 (2×) 且灵气回复加速
  const curWForArray = game.getCurrentWorld?.();
  const activeSpiritArray = curWForArray
    ? getSpiritArrayAt(curWForArray, Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE))
    : null;
  const spiritArrayCultMult = activeSpiritArray
    ? (Number.isFinite(activeSpiritArray.cultMult) && activeSpiritArray.cultMult > 1
      ? activeSpiritArray.cultMult
      : (Number.isFinite(activeSpiritArray.cultivationMult) && activeSpiritArray.cultivationMult > 1 ? activeSpiritArray.cultivationMult : 2.0))
    : 1.0;
  p.inSpiritArray = Boolean(activeSpiritArray);
  p.spiritArrayCultMult = spiritArrayCultMult;

  // 端坐太初宗门大殿宝座：锁定身形进入宗主运筹冥想状态（持续增长修为、灵气与道心！位于聚灵大阵内再享 2× 修炼速度！）
  if (p.seatedAtPalace) {
    if (p.palaceSeatPos) {
      p.x = p.palaceSeatPos.x;
      p.y = p.palaceSeatPos.y;
    }
    const cultMult = hasDaoSkillFlag(p, 'unity_heaven') ? 1.4 : 1.0;
    p.cult += dt * 1.2 * cultMult * spiritArrayCultMult;
    p.qi = Math.min(p.maxQi, p.qi + dt * 2.5 * (activeSpiritArray ? 1.5 : 1.0));
    p.sanity = Math.min(100, p.sanity + dt * 3.5);
    p.inDarkness = false;
    p.darkTimer = 0;
    if (Math.random() < dt * 1.5) {
      game.spawnParticles(p.x + (Math.random() - 0.5) * 18, p.y - 12, activeSpiritArray ? '#38f9d7' : '#e9c46a', 1);
    }
  } else if (activeSpiritArray && !p.downed) {
    // 站立或吐纳于四柱聚灵大阵之中：天地灵气倒灌，持续获得 2× 阵法修炼增益！
    const cultMult = hasDaoSkillFlag(p, 'unity_heaven') ? 1.4 : 1.0;
    p.cult += dt * 1.2 * cultMult * spiritArrayCultMult;
    if (Math.random() < dt * 1.8) {
      game.spawnParticles?.(p.x + (Math.random() - 0.5) * 20, p.y - 10, '#38f9d7', 1);
    }
  }

  // v3.2.2/v3.3.0 境界质变：金丹期+ 踏水凌波 + 主动御剑凌波滑翔状态维护（仅耗 4 灵气/秒，耗尽平稳落剑）
  const canWalkWater = !p.downed && RealmPowers.canPlayerWalkOnWater(game);
  const drivingVehicleEarly = !!(p.inVehicleId || game.vehicles?.activeVehicleId);
  if (p.swordFlight) {
    const flightPriv = CoreOverhaul.getFlightPrivilege(game);
    if (p.downed || p.seatedAtPalace || drivingVehicleEarly || !flightPriv.unlocked) {
      toggleSwordFlight(game, false, { silent: true });
    } else {
      if (flightPriv.qiPerSec > 0) {
        p.qi = Math.max(0, (Number(p.qi) || 0) - flightQiRate(game,flightPriv) * dt);
      }
      p.swordFlightHeight = 1.0;
      if (flightPriv.qiPerSec > 0 && p.qi <= 0) {
        toggleSwordFlight(game, false, { autoLand: true });
      }
    }
  }
  const isSwordFlying = !!p.swordFlight && !p.downed;
  if (isSwordFlying) rememberGround(game, canWalkWater);

  // 受击轻击退平滑衰减
  if ((p.kbVx || p.kbVy) && !p.seatedAtPalace) {
    moveEntity(game.getCurrentWorld(), p, (p.kbVx || 0) * dt, (p.kbVy || 0) * dt, stats.flying, false, canWalkWater, isSwordFlying);
    const decay = Math.max(0, 1 - dt * 11);
    p.kbVx *= decay;
    p.kbVy *= decay;
    if (Math.hypot(p.kbVx, p.kbVy) < 4) { p.kbVx = 0; p.kbVy = 0; }
  }

  // 雪地（含全冬季户外地面）与雨天/湿润灵田渐隐足迹衰减与切层清理 (game.footprints)
  if (!Array.isArray(game.footprints) || game._footprintsLayer !== game.activeLayer) {
    game.footprints = [];
    game._footprintsLayer = game.activeLayer;
  }
  for (let i = game.footprints.length - 1; i >= 0; i--) {
    game.footprints[i].life -= dt;
    if (game.footprints[i].life <= 0) game.footprints.splice(i, 1);
  }
  p._ruinWakeCd = Math.max(0, (p._ruinWakeCd || 0) - dt);

  // 120ms 顺滑连续位移冲刺（细腻 ≤6px 步进碰撞检测绝不穿墙 + 缓出惯性 + 青金残影与扬尘拖尾）
  let isDashingNow = false;
  if ((p.dashTimer || 0) > 0 && !p.seatedAtPalace) {
    isDashingNow = true;
    const stepDt = Math.min(dt, p.dashTimer);
    const totalDur = p.dashDuration || 0.12;
    const progress = 1 - Math.max(0, p.dashTimer / totalDur);
    // 缓出爆发曲线：起手 1.25× 瞬发推背感，末段 0.75× 稳步收势，全段积分恰等于 1.00×
    const easeMult = 1.25 - 0.50 * progress;
    const dxTotal = (p.dashVx || 0) * easeMult * stepDt;
    const dyTotal = (p.dashVy || 0) * easeMult * stepDt;
    const stepDist = Math.hypot(dxTotal, dyTotal);
    const subSteps = Math.min(MAX_MOVE_STEPS, Math.max(1, Math.ceil(stepDist / 6)));
    const sdx = dxTotal / subSteps;
    const sdy = dyTotal / subSteps;
    const curWorld = game.getCurrentWorld();
    let hitWall = false;
    for (let s = 0; s < subSteps; s++) {
      const bx = p.x, by = p.y;
      moveEntity(curWorld, p, sdx, sdy, stats.flying, false, canWalkWater, isSwordFlying);
      if (Math.hypot(p.x - bx, p.y - by) < 0.25 && stepDist > 0.5) {
        hitWall = true;
        break;
      }
    }
    p.walkAnim += stepDt * 18;

    // 冲刺中每隔 ~28ms 留下青金渐变灵影残像与微尘流光
    if (!Array.isArray(game.afterimages)) game.afterimages = [];
    p._dashTrailAccum = Math.min(0.28, (p._dashTrailAccum || 0) + stepDt);
    while (p._dashTrailAccum >= 0.028) {
      p._dashTrailAccum -= 0.028;
      p._dashTrailIdx = (p._dashTrailIdx || 0) + 1;
      const idx = p._dashTrailIdx;
      const trailNode = {
        x: p.x,
        y: p.y,
        facing: p.facing,
        mountId: p.mountId || null,
        life: 0.22 + Math.min(3, idx) * 0.05,
        maxLife: 0.38,
        color: idx % 2 === 0 ? '#e9c46a' : '#38f9d7',
      };
      game.afterimages.push(trailNode);
      if (!Array.isArray(p.dashTrail)) p.dashTrail = [];
      p.dashTrail.push({ ...trailNode });
      while (p.dashTrail.length > 10) p.dashTrail.shift();
      game.spawnParticles?.(p.x, p.y + 8, idx % 2 === 0 ? '#a5f3fc' : '#cbd5e1', 1, { gravity: 110, vyBias: -30, size: 2 });
    }

    p.dashTimer = hitWall ? 0 : Math.max(0, p.dashTimer - dt);
    if (p.dashTimer <= 0) {
      Duel.finishDash(game);
      p.dashVx = 0;
      p.dashVy = 0;
      p._dashTrailAccum = 0;
      game.spawnParticles?.(p.x, p.y + 10, hitWall ? '#e2e8f0' : '#a5f3fc', hitWall ? 5 : 4, { gravity: 140, vyBias: -45, size: 2 });
    }
  }

  // RPG模式移动 (WASD；驾驶陆行战车、端坐宗主宝座、正在技巧垂钓或 120ms 冲刺中不叠加常规步行)
  const drivingVehicle = !!(p.inVehicleId || game.vehicles?.activeVehicleId);
  let playerMovedOnFoot = false;
  if (!isDashingNow && !drivingVehicle && game.controlMode === 'rpg' && !game.fishing?.active && !game.fishingMini?.active && !p.seatedAtPalace) {
    let mx = 0, my = 0;
    if (game.keys['KeyW'] || game.keys['ArrowUp']) my -= 1;
    if (game.keys['KeyS'] || game.keys['ArrowDown']) my += 1;
    if (game.keys['KeyA'] || game.keys['ArrowLeft']) mx -= 1;
    if (game.keys['KeyD'] || game.keys['ArrowRight']) mx += 1;
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      mx /= len; my /= len;
      p.facing = Math.atan2(my, mx);
      p.facingDir = CombatAnim.angleToCardinalDir(p.facing, p.facingDir || 'south');
      const prevPx = p.x, prevPy = p.y;
      const moveSpeed = p.downed ? Math.max(36, stats.speed * 0.28) : stats.speed;
      moveEntity(game.getCurrentWorld(), p, mx * moveSpeed * dt, my * moveSpeed * dt, p.downed ? false : stats.flying, false, canWalkWater, isSwordFlying);
      p.walkAnim += dt * (p.downed ? 3 : (p.stealth ? 6 : 10));
      if (p.stealth) {
        // 潜行步伐轻盈，更快平息噪音
        game.noiseLevel = Math.max(0, game.noiseLevel - dt * 5);
      }
      const moved = Math.hypot(p.x - prevPx, p.y - prevPy);
      if (moved > 0.1) playerMovedOnFoot = true;
      const curWorld = game.getCurrentWorld();
      const fTile = getTile(curWorld, Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE), false);
      if (moved > 0.2) {
        nudgeTileSway(game, curWorld, p.x, p.y, mx * moveSpeed, my * moveSpeed, isSwordFlying ? 1.35 : 1.0);
      }
      // v3.3.0 金丹御剑凌波：掠过水面激起左右双道白浪水花尾迹，陆地滑翔拖出青玉流光
      if (isSwordFlying && moved > 0.2) {
        const pxSide = -my;
        const pySide = mx;
        if (fTile?.ground === 'water') {
          p._sprayStride = (p._sprayStride || 0) + moved;
          if (p._sprayStride >= 12) {
            p._sprayStride %= 12;
            game.spawnParticles?.(p.x + pxSide * 10 - mx * 6, p.y + pySide * 10 - my * 6 + 6, '#f8fafc', 2, { gravity: 150, vyBias: -55, size: 2 });
            game.spawnParticles?.(p.x - pxSide * 10 - mx * 6, p.y - pySide * 10 - my * 6 + 6, '#bae6fd', 2, { gravity: 150, vyBias: -55, size: 2 });
          }
        } else if (Math.random() < dt * 16) {
          game.spawnParticles?.(p.x - mx * 8, p.y - my * 8 + 8, '#38f9d7', 1, { gravity: 60, vyBias: -25, size: 2 });
        }
      }

      // 真实声波脚步传播：高速奔跑或开启外骨骼肌腱周期发出轻声波，潜行/潜行消音器压制至无声！
      p._stepWaveCd = Math.max(0, (p._stepWaveCd || 0) - dt);
      if (!p.stealth && !stats.flying && !isSwordFlying && moved > 0.3 && p._stepWaveCd <= 0) {
        p._stepWaveCd = 0.85;
        const stepRadius = Math.round((fTile?.ground === 'ruin_floor' ? 165 : 105) * (stats.anatomyMods?.noiseMult || 1.0));
        if (stepRadius >= 80) {
          ScavengeMod.emitSoundWave(game, p.x, p.y, stepRadius, 'footstep', { silenced: stepRadius < 110 });
        }
      }

      // 步入废墟活态交互：非潜行状态奔跑闯入室内废墟地砖会惊醒沉睡的室内魔尸！
      if (game.activeLayer === 'surface' && fTile?.ground === 'ruin_floor' && !p.stealth && !stats.flying && !isSwordFlying && moved > 0.2) {
        let wokeAny = false;
        for (const en of (game.enemies?.surface || [])) {
          if (en.hp > 0 && !en.aggro && (en.typeId === 'zombie' || en.typeId === 'runner_zombie') && Math.hypot(en.x - p.x, en.y - p.y) <= 260) {
            en.aggro = true;
            wokeAny = true;
            game.spawnFloat(en.x, en.y - 18, '闻声惊醒！', '#ef4444');
          }
        }
        if (wokeAny) {
          game.noiseLevel = Math.min(100, game.noiseLevel + 14);
          if (p._ruinWakeCd <= 0) {
            p._ruinWakeCd = 10;
            game.toast('奔跑脚步声惊醒了废墟内的魔尸！按住 Shift 潜行可静默搜刮！', 'warn');
          }
        }
      }

      // 步行于雪原、冬季户外雪地或湿润耕地/雨中草地时，每隔 ~16px 留下渐隐脚印（最多保留 60 枚）
      if (!stats.flying && !isSwordFlying && moved > 0.05) {
        p._fpStride = (p._fpStride || 0) + moved;
        if (p._fpStride >= 16) {
          p._fpStride %= 16;
          if (fTile) {
            const isWinter = (SEASONS[game.seasonIdx]?.id === 'winter') || game.seasonIdx === 3;
            const isOutdoorSnow = isWinter && game.activeLayer === 'surface' && fTile.ground !== 'ruin_floor' && fTile.ground !== 'water' && fTile.ground !== 'void_space' && !fTile.isBridge;
            const isSnow = fTile.ground === 'tundra' || isOutdoorSnow;
            const isRaining = (game.weather?.rain || 0) > 0;
            const isMud = !isSnow && (
              (fTile.tilled && fTile.watered) ||
              (isRaining && !fTile.isBridge && !fTile.isCourtyard && (
                fTile.ground === 'grass' || fTile.ground === 'cursed' ||
                fTile.ground === 'ruins_plain' || fTile.ground === 'mountain'
              ))
            );
            if (isSnow || isMud) {
              const life = isWinter ? 5.2 : 4.5;
              game.footprints.push({
                x: p.x,
                y: p.y,
                life,
                maxLife: life,
                kind: isSnow ? 'snow' : 'mud',
                winter: isWinter,
              });
              while (game.footprints.length > 60) game.footprints.shift();
            }
          }
        }
      }
    }
  }

  // 无限世界外域区块探索与环境生物懒生成
  populateOuterChunksNearPlayer(game);

  // 生存指标衰减（接入山海血脉饥饿倍率与躯干自然回血倍率；联机濒死倒地等待救援期间暂缓自愈/流血扣死）
  const aMods = stats.anatomyMods || Anatomy.getAnatomyModifiers(game);
  if (!p.downed) {
    const hungerBefore = p.hunger;
    p.hunger = Math.max(0, p.hunger - dt * 0.52 * (aMods.hungerRateMult || 1.0) * (carries(game,0) ? .75 : 1));
    // 仅在越过饥饿线时提示，不替掌门动用库存，也不抢战斗输入。
    if (hungerBefore > 25 && p.hunger <= 25) {
      const hint = game.fieldMeals?.()?.length ? '点击头像下方的食物补充饱食' : '随身缺粮，可回仓取食或采野果';
      game.toast?.('腹中空空 · ' + hint, 'warn');
    }
    if (p.hunger <= 0) {
      p.hp = Math.max(1, p.hp - dt * 2.5);
    } else if (p.hunger > 65 && p.hp > 0) {
      let healRate = (game.hasTech('modern_med') ? 2.8 : 1.1) * (aMods.hpRegenMult || 1.0);
      if (hasDaoSkillFlag(p, 'herb_master')) healRate *= 1.35;
      p.hp = Math.min(p.maxHp, p.hp + dt * healRate);
    }
  }

  // 篝火温暖 + 山腹石顶庇护（掏山建家冬暖夏凉、隔绝风雨、安稳道心；确立【同穴之盟】额外缓回气血！）
  const curW = game.getCurrentWorld?.();
  const pFootTile = curW ? getTile(curW, Math.floor(p.x / TILE_SIZE), Math.floor(p.y / TILE_SIZE), false) : null;
  p.underMountainRoof = !!pFootTile?.overheadMountain;
  p.onWaterWalking = !!(canWalkWater && pFootTile?.ground === 'water');
  const playerTradMods = stats.tradMods || Traditions.getTraditionModifiers(game);
  if (p.underMountainRoof) {
    p.sanity = Math.min(100, p.sanity + dt * (1.6 + (playerTradMods.caveSanityPerSec || 0)));
    p.hunger = Math.min(100, p.hunger + dt * 0.12);
    // P1-17：身处共鸣山腹洞府内，洞府共鸣 cultivationMult 直接加速吐纳修炼！（若叠加聚灵大阵则再 ×2）
    const caveCultMult = getCaveCultivationMult(game, p.x, p.y);
    if (caveCultMult > 1.0) {
      p.cult = (p.cult || 0) + dt * 1.8 * caveCultMult * spiritArrayCultMult;
    }
    if (playerTradMods.caveRegenPerSec > 0) {
      p.hp = Math.min(p.maxHp, p.hp + dt * playerTradMods.caveRegenPerSec);
    }
  }
  const nearCampfire = isNearLitCampfire(game, p.x, p.y, 135);
  p.warmByFire = nearCampfire;
  p.hearthWarmth = nearCampfire;
  if (nearCampfire && !p.downed) {
    // v3.3.0 宗门烟火气：靠近点燃的篝火/灵炉触发柔和「烟火暖意」，缓回气血、道心与灵气！
    p.hp = Math.min(p.maxHp, p.hp + dt * 3.2);
    p.sanity = Math.min(100, p.sanity + dt * 6.5);
    if (!isSwordFlying) {
      p.qi = Math.min(p.maxQi, p.qi + dt * 3.5);
    }
    if (Math.random() < dt * 2.2) {
      game.spawnParticles(p.x + (Math.random() - 0.5) * 16, p.y - 8, '#fb923c', 1);
    }
  }

  // 记录是否高速奔行，供野生和平灵兽 skittishRadius 警觉判定
  p._movingFast = Boolean(playerMovedOnFoot && !p.stealth && (isSwordFlying || (p.speedBuffTimer || 0) > 0 || (p.swiftWindTimer || 0) > 0 || !!p.mountId));

  // 灵气回复 + 聚灵玉佩 + 丹道长生【qi_breath】(+40%) + 伙伴誓约加成 + 丹田与太虚灵脉倍率 + 四柱聚灵大阵 (1.5×) + 五象融合圣器
  if (!isSwordFlying) {
  let qiRegen = stats.qiRegen;
  if (carries(game,1) && playerMovedOnFoot && !p.mountId && !drivingVehicleEarly) {
    p.qi = Math.min(p.maxQi,p.qi + 3*dt);
  }
    if (hasDaoSkillFlag(p, 'qi_breath')) qiRegen *= 1.4;
    if (stats.oathBuff?.qiRegenMult > 1) qiRegen *= stats.oathBuff.qiRegenMult;
    if (activeSpiritArray) qiRegen *= 1.5;
    qiRegen *= (aMods.qiRegenMult || 1.0);
    p.qi = Math.min(p.maxQi, p.qi + dt * qiRegen);
  }

  // 五部位伤病 / 赛博义体 / 严寒冻伤 + 声波环每帧推进（内置同帧去重，与 game.loop 协同零重复扣算！）
  const isWinterSeason = (SEASONS[game.seasonIdx]?.id === 'winter') || game.seasonIdx === 3;
  const isColdTile = pFootTile?.ground === 'tundra' || (isWinterSeason && game.activeLayer === 'surface' && pFootTile?.ground !== 'ruin_floor');
  const furnaceWarm = Boolean(stats.fusionMods?.resonance?.warmth || stats.pastoralMods?.warmth);
  Anatomy.updateAnatomy(game, dt, {
    nearWarmth: nearCampfire || p.underMountainRoof || drivingVehicle || furnaceWarm,
    coldEnv: isColdTile && !nearCampfire && !p.underMountainRoof && !drivingVehicle && !furnaceWarm,
    moving: playerMovedOnFoot,
    stealth: !!p.stealth,
    underMountainRoof: !!p.underMountainRoof,
  });
  ScavengeMod.updateScavengeMod(game, dt);
  updateLootDrops(game, dt);
  RealmPowers.updateRealmPowers(game, dt);
  updateFoliageSway(game, dt);
  updateFallingTrees(game, dt);
  updateDynamicWeatherEcology(game, dt);

  // 黑夜黑暗心魔恐惧检查（夜视灵瞳/夜枭暗视、天人合一【unity_heaven】或端坐宗主大殿时道心常稳！）
  const hasUnityHeaven = hasDaoSkillFlag(p, 'unity_heaven');
  const lit = p.seatedAtPalace || !!aMods.nightVisionActive || isPointLit(game, p.x, p.y);
  p.inDarkness = !lit;
  if (!lit && !game.hasWonderTaiji && !hasUnityHeaven) {
    const ngSanMult = stats.ngMods?.active ? (stats.ngMods.sanityDrainMult || 1.0) : 1.0;
    p.sanity = Math.max(0, p.sanity - dt * 2.6 * ngSanMult);
    p.darkTimer = (p.darkTimer || 0) + dt;
    if (p.darkTimer > 11 && p.sanity < 45) {
      p.darkTimer = 0;
      const curW = game.getCurrentWorld();
      // 宗门安全区灵脉护佑：地表安全区内夜晚绝不随机刷出虚空影魔
      if (!isInSafeZone(curW, p.x, p.y, false)) {
        const ang = Math.random() * Math.PI * 2;
        const fiendSpot = findReachableSpawn(curW, {
          origin: { x: p.x, y: p.y },
          target: { x: p.x + Math.cos(ang) * 210, y: p.y + Math.sin(ang) * 210 },
          minDistance: 120,
          maxDistance: 290,
          clearanceRadius: 0,
          avoidRock: true,
          isHostile: true,
        });
        if (fiendSpot && !isInSafeZone(curW, fiendSpot.tx, fiendSpot.ty, true)) {
          game.getCurrentEnemies().push(createEnemy('shadow_fiend', fiendSpot.x, fiendSpot.y));
          game.addLog('黑暗中浮现了【虚空影魔】！快靠近聚灵篝火或霓虹灯！', 'warn');
        }
      }
    }
  } else {
    p.darkTimer = 0;
    const sRegen = (game.hasWonderTaiji ? 5.0 : 1.8) + (hasUnityHeaven ? 3.0 : 0) + Math.max(stats.relic?.sanityRegen || 0, stats.fusionMods?.sanityRegenBonus || 0);
    p.sanity = Math.min(100, p.sanity + dt * sRegen);
  }

  // 伤病状态：流血（长生不灭体【longevity_body】免疫流血！） & 尸毒感染
  if (!p.downed) {
    if (hasDaoSkillFlag(p, 'longevity_body')) {
      p.bleeding = 0;
    } else if (p.bleeding > 0) {
      p.bleeding = Math.max(0, p.bleeding - dt);
      p.hp = Math.max(1, p.hp - dt * 2.2);
    }
    if (p.infected > 0) {
      p.infected = Math.max(0, p.infected - dt * 0.08);
      p.hp = Math.max(1, p.hp - dt * 1.6);
      p.sanity = Math.max(0, p.sanity - dt * 0.9);
    }
  }

  // 八卦护盾无人机 / 融合圣器自动雷击最近敌人
  if ((stats.relic?.autoZap || stats.fusionMods?.autoZap) && !p.downed) {
    p.droneCd = (p.droneCd || 0) - dt;
    if (p.droneCd <= 0) {
      const nearest = findNearestEnemy(game.getCurrentEnemies(), p.x, p.y, 210);
      if (nearest) {
        p.droneCd = 1.25;
        damageEnemy(game, nearest, 35, '#38f9d7');
        game.effects.push({ type: 'lightning', x1: p.x, y1: p.y - 14, x2: nearest.x, y2: nearest.y, life: 0.18, color: '#38f9d7' });
      }
    }
  }

  // 主角阵亡复活保护（联机倒地等待救援期间不提前回城；单人或倒地超时均安全送回宗门篝火复活，若身处肉鸽秘境则先安全撤离！）
  if (!p.downed && (defeated || downedTimedOut || p.hp <= 0)) {
    // 先按受围瞬间结算护身与费用，再让越关者撤出；不可因当帧清场反而多扣钱。
    const rescue = getRescueTerms(game);
    concedeBreachedPassOnRescue(game);
    withdrawInvadingProbeOnRescue(game);
    p.downed = false;
    p.downedTimer = 0;
    p.reviveProgress = 0;
    if (game.expeditions?.active || game.expedition?.active) {
      try { getExpeditionsBridge(game)?.exitRiftExpedition?.(game, 'defeated'); } catch (_) {}
    }
    game.fishingMini = null;
    if (game.fishing) game.fishing.active = false;
    game.telegraphs = [];
    game.projectiles = [];
    if (game.activeLayer === 'siege') {
      game.exitSiege(false);
    }
    const w = game.worlds.surface;
    game.activeLayer = 'surface';
    p.x = w.spawnX * TILE_SIZE + 16;
    p.y = w.spawnY * TILE_SIZE + 16;
    p.kbVx = p.kbVy = 0;
    p.hp = Math.round(p.maxHp * 0.75);
    p.invuln = Math.max(p.invuln || 0, rescue.seconds);
    p.hunger = Math.max(55, p.hunger);
    p.sanity = Math.max(60, p.sanity);
    p.bleeding = 0;
    p.infected = 0;
    const anat = Anatomy.ensureAnatomyState(game);
    for (const pk of ['head', 'torso', 'arms', 'legs', 'dantian']) {
      anat.parts[pk] = Math.max(anat.parts[pk] || 0, 75);
    }
    anat.conditions = anat.conditions.filter(c => c.id === 'fracture');
    anat.heat = Math.min(anat.heat, 30);
    p.shield = 0;
    p.shieldTimer = 0;
    p.dashTimer = 0;
    p.dashVx = 0;
    p.dashVy = 0;
    p.attackBuffer = 0;
    game.inv.credits = (game.inv.credits || 0) - rescue.cost;
    game.toast(`门人将你救回宗门 · 护身 ${rescue.seconds} 息 · 疗伤耗费 ${rescue.cost} 灵币`, 'warn');
    game.addLog(`掌门重伤被救回宗门休养，所幸保住道基。`, 'warn');
  }
}

function getCompletedBondOathList(game) {
  if (typeof getActiveBondOaths === 'function') {
    const list = getActiveBondOaths(game);
    if (Array.isArray(list) && list.length > 0) return list;
  }
  const bonds = game?.stats?.bonds;
  if (!bonds || typeof bonds !== 'object') return [];
  const names = { su_qingqiu: '苏清秋', lin_shuang: '林霜', taixu_fairy: '太虚仙子·云渺', shen_wanshan: '沈万山' };
  const out = [];
  for (const [k, rec] of Object.entries(bonds)) {
    if (rec && typeof rec === 'object' && rec.completed) {
      out.push({ key: k, name: names[k] || k, oath: rec.oath || 'sworn' });
    }
  }
  return out;
}

//  同心合剑实战技：拥有誓约伙伴时，掌门三连斩或血月决战共鸣触发双剑合璧金红剑气纵横斩！
function triggerOathSynchronizedSlash(game, angle, stats, opts = {}) {
  const p = game?.player;
  if (!p) return false;
  const oaths = getCompletedBondOathList(game);
  const isBloodResonance = !!opts.isBloodResonance;
  if (oaths.length === 0 && !isBloodResonance) return false;

  const lead = oaths.find(o => o.key === 'su_qingqiu') || oaths[0] || { key: 'su_qingqiu', name: (game._oathResonanceNames?.[0] || '苏清秋'), oath: 'sworn' };
  const ocMult = (game.overclockTimer || 0) > 0 ? 1.35 : 1.0;
  const slashDmg = Math.max(36, Math.round((stats?.dmg || 45) * (isBloodResonance ? 2.15 : 1.75) * ocMult));
  const affixSnap = Array.from(stats?.affixState?.activeAffixes || []);

  game.audio?.play?.('combo_detonate');
  setHitStop(game, 0.045);
  game.addScreenShake?.(isBloodResonance ? 7.0 : 5.2);

  // 金红交织双剑纵横新月斩波 + 桃花金光星雨（无缝对接 renderer.js oath_slash 特效）
  game.effects.push({ type: 'oath_slash', x: p.x, y: p.y, angle, range: isBloodResonance ? 124 : 104, life: 0.36, maxLife: 0.36, color: '#fb7185' });
  game.effects.push({ type: 'combo_slash', x: p.x, y: p.y, angle: angle + 0.14, range: 96, life: 0.28, maxLife: 0.28, color: '#fbbf24' });
  game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: isBloodResonance ? 175 : 135, life: 0.44, maxLife: 0.44, color: '#fb7185' });
  game.spawnParticles?.(p.x + Math.cos(angle) * 28, p.y + Math.sin(angle) * 28, '#fb7185', 16, { gravity: 130, vyBias: -75, flutter: true });
  game.spawnParticles?.(p.x + Math.cos(angle) * 22, p.y + Math.sin(angle) * 22, '#fbbf24', 14, { gravity: 170, vyBias: -85 });

  // 4 道金红交叉纵横剑气穿透斩击前方战场
  const crossAngles = [-0.30, -0.10, 0.10, 0.30];
  for (let i = 0; i < crossAngles.length; i++) {
    const a = angle + crossAngles[i];
    const isCrimson = i % 2 === 0;
    const perp = a + (isCrimson ? Math.PI * 0.5 : -Math.PI * 0.5);
    game.projectiles.push({
      from: 'player',
      x: p.x + Math.cos(perp) * 10,
      y: p.y + Math.sin(perp) * 10,
      vx: Math.cos(a) * 580,
      vy: Math.sin(a) * 580,
      dmg: Math.round(slashDmg * 0.72),
      affixSnap,
      pierce: 6,
      siegeMult: 1.75,
      isCrit: true,
      life: 0.62,
      color: isCrimson ? '#fb7185' : '#fbbf24',
      kind: 'sword',
    });
  }

  // 前方 210px 宽幅扇形瞬间斩击判定
  const enemies = playerTargets(game);
  const coneRadius = isBloodResonance ? 240 : 200;
  for (const en of enemies) {
    if (!en || en.hp <= 0) continue;
    const d = Math.hypot(en.x - p.x, en.y - p.y);
    if (d <= coneRadius) {
      const ea = Math.atan2(en.y - p.y, en.x - p.x);
      let diff = Math.abs(ea - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff <= 1.35 || d < 52) {
        damageEnemy(game, en, slashDmg, '#fb7185', p.x, p.y, { fromPlayer: true, isCrit: true, isHeavy: true, isCombo: true, affixSnap });
        const kbAng = Math.atan2(en.y - p.y, en.x - p.x);
        en.kbVx = (en.kbVx || 0) + Math.cos(kbAng) * (en.isBoss ? 55 : 150);
        en.kbVy = (en.kbVy || 0) + Math.sin(kbAng) * (en.isBoss ? 55 : 150);
      }
    }
  }
  if (game.activeLayer === 'siege') {
    damageHostileBuildingsInRadius(game, p.x + Math.cos(angle) * 70, p.y + Math.sin(angle) * 70, 96, Math.round(slashDmg * 1.45));
  }

  // 若誓约伙伴本人就在场，同步喊出双剑合璧共鸣气泡与剑气光环
  const leadName = typeof lead.name === 'string' && lead.name ? lead.name : '誓约伙伴';
  const partner = (game.disciples || []).find(d => d?.hp > 0 && typeof d.name === 'string' && d.name && leadName.includes(d.name));
  if (partner) {
    partner.bubble = {
      text: isBloodResonance ? '「双剑合璧，血月斩破！」' : (lead.oath === 'romance' ? '「剑随君意，同心破敌！」' : '「背靠背，斩！」'),
      timer: 3.4,
    };
    game.effects.push({ type: 'shockwave', x: partner.x, y: partner.y, radius: 72, life: 0.35, maxLife: 0.35, color: '#fb7185' });
    game.spawnParticles?.(partner.x, partner.y - 8, '#fbbf24', 8);
  }

  const label = isBloodResonance
    ? `同心合剑·${leadName}破军！`
    : `同心合剑·${leadName}！`;
  game.spawnFloat?.(p.x, p.y - 38, label, '#fb7185');
  return true;
}

function isWildTarget(b) {
  return !!b && !b.tamed && !b.dead && b.hp > 0 && !b.away && !b.onExpedition;
}

// 击杀会立刻移除实体。以独立列表结算一次挥击或范围法术，避免跳过相邻目标。
function playerTargets(game) {
  const enemies = game.getCurrentEnemies?.() ?? [];
  if (game.activeLayer !== 'surface' || !game.beasts?.length || !Ranching.isRanchHost(game)) return enemies;
  return enemies.concat(game.beasts.filter(isWildTarget));
}

export function playerAttack(game, worldX, worldY) {
  const p = game.player;
  if (!p || p.downed) return false;
  if (p.atkCd > 0) {
    // 100ms 攻击输入缓冲：冷却结束前按下攻击自动缓存，冷却归零瞬间无缝接下一剑！
    p.attackBuffer = 0.10;
    p.attackBufferSlot = game.activeHotbar;
    p.attackBufferItemId = activeAttackItemId(game);
    p.attackBufferWeapon = p.weapon;
    p.attackBufferX = Number.isFinite(worldX) ? worldX : (p.x + Math.cos(p.facing || 0) * 80);
    p.attackBufferY = Number.isFinite(worldY) ? worldY : (p.y + Math.sin(p.facing || 0) * 80);
    return false;
  }
  p.attackBuffer = 0;
  const stats = getPlayerStats(game);
  const w = stats.weapon;
  const angle = Math.atan2(worldY - p.y, worldX - p.x);
  p.facing = angle;

  if (w.qiCost && p.qi < w.qiCost) {
    game.toast('灵气不足！服用聚气丹或稍候片刻', 'warn');
    return false;
  }
  let magRes = null;
  if (w.ammo) {
    magRes = ScavengeMod.consumeMagazineRound(game, w.id, w.ammo);
    if (!magRes.ok) {
      game.toast(`灵能弹药不足（需 ${w.ammo} 发）！请在工坊或装配机生产弹药`, 'warn');
      return false;
    }
  }
  if (w.batteryCost && CoreOverhaul.accessibleUnits(game, 'battery') < w.batteryCost) {
    game.toast(`聚灵电池不足（需 ${w.batteryCost} 块）！请在天工产线或工坊制造电池`, 'warn');
    return false;
  }

  const affixes = stats.affixState?.activeAffixes || new Set();
  const wepMods = stats.weaponModStats || ScavengeMod.getWeaponModModifiers(game, w.id);
  const anatMods = stats.anatomyMods || Anatomy.getAnatomyModifiers(game);
  const bMods = stats.blessingMods || getSafeExpeditionBlessingMods(game);
  p.atkCd = w.cd / Math.max(0.5, stats.atkSpeedMult || 1.0);
  if (magRes?.reloaded) {
    const reloadAdd = Math.min(0.45, 0.25 / Math.max(0.45, anatMods.reloadSpeedMult || 1.0));
    p.atkCd += reloadAdd;
    game.spawnFloat?.(p.x, p.y - 24, `换弹 ${magRes.loaded}/${magRes.capacity}`, '#fbbf24');
  }
  if (w.qiCost) p.qi -= w.qiCost;
  if (w.batteryCost) CoreOverhaul.consumeFieldUnits(game, 'battery', w.batteryCost);
  // 淬炼词条【qi_siphon 灵泉回流】：每次攻击额外回复 +12 灵气
  if (affixes.has('qi_siphon')) {
    p.qi = Math.min(p.maxQi, p.qi + 12);
    game.spawnParticles?.(p.x, p.y - 8, '#38f9d7', 3);
  }
  const pierceSiegeMult = affixes.has('armor_pierce') ? 1.35 : 1.0;
  const rollCrit = () => {
    const hitCrit = Math.random() < (stats.critChance || 0.08);
    return { hitCrit, mult: hitCrit ? (stats.critMult || 1.55) : 1.0 };
  };
  if (w.noise) {
    const nMult = (game.hasPolicy('iron_bastion') ? 0.6 : 1.0) * (p.stealth ? 0.45 : 1.0) * (wepMods.noiseMult || 1.0) * (anatMods.noiseMult || 1.0);
    game.noiseLevel = Math.min(100, game.noiseLevel + w.noise * nMult);
    const waveRadius = Math.round(w.noise * 14 * nMult);
    if (waveRadius >= 32) {
      ScavengeMod.emitSoundWave(game, p.x, p.y, waveRadius, w.orbital || w.splash ? 'explosion' : 'gunshot', {
        silenced: !!wepMods.silenced,
      });
    }
  } else if (w.type === 'melee') {
    const meleeNoise = Math.round(78 * (p.stealth ? 0.35 : 1.0) * (anatMods.noiseMult || 1.0));
    if (meleeNoise >= 40) {
      ScavengeMod.emitSoundWave(game, p.x, p.y, meleeNoise, 'melee', { silenced: true });
    }
  }

  const isHeavyWeapon = !!(w.orbital || w.beam || w.splash || w.id === 'heavy_cannon' || w.id === 'railgun' || w.id === 'orbital_beacon');
  p.facingDir = CombatAnim.angleToCardinalDir(angle, p.facingDir || 'south');
  const strikeWeaponType = w.type === 'melee' ? 'melee' : (w.type === 'magic' ? 'magic' : 'ranged');
  const isHeavyArsenal = isHeavyWeapon || ['quake_slam', 'cryo_beam', 'sniper_rail', 'shield_bash'].includes(w.pattern);
  game.triggerPlayerAction?.(w.type === 'melee' ? 'sword' : 'shoot', worldX, worldY);
  game.addScreenShake?.(isHeavyWeapon ? 6.5 : (w.type === 'ranged' ? 2.6 : 2.2));
  // v3.3.1 挥舞武器或开火声响会立刻惊动附近野生和平灵兽！
  alertNearbyPeacefulBeasts(game, p.x, p.y, w.noise ? Math.round(w.noise * 2.5) : 32, 'weapon');

  const volleyStart = game.projectiles?.length || 0;
  let firstHit = null;
  const strike = (g, en, n, color, x, y, opts) => {
    const before = en.hp;
    damageEnemy(g,en,n,color,x,y,{...opts, directStrike:true});
    if (!firstHit && !en.speciesId && en.hp < before) firstHit = en;
  };
  let rigStrikeTriggered = false;
  if (w.pattern && executeArsenalWeaponAttack(game, w, stats, worldX, worldY, angle, {
    seal: weaponSeal(game,w.id),
    visible: EnemyAI.hasLineOfSight,
    targets: playerTargets(game),
    rollCrit,
    damageEnemy: strike,
    moveEntity,
    pierceSiegeMult,
    affixSnap: Array.from(affixes),
    wepMods,
    damageHostileBuildingNear,
    damageHostileBuildingsInRadius,
  })) {
    CombatAnim.triggerStrike(p, {
      angle,
      dir: p.facingDir,
      weaponId: w.id,
      weaponType: strikeWeaponType,
      color: w.color,
      isHeavy: isHeavyArsenal,
    });
    rigStrikeTriggered = true;
    if (w.type === 'melee') {
      const hitRange = (w.range || 72) + 20;
      if (game.activeLayer === 'surface' && Array.isArray(game.starterCrates)) {
        for (const cr of game.starterCrates) {
          if (cr && !cr.opened && Math.hypot(cr.x - p.x, cr.y - p.y) <= hitRange) {
            damageStarterCrate(game, cr, Math.max(20, stats.dmg));
          }
        }
      }
      if (CFG.weaponHasTrait(w.id, 'shatter_rock') && game.activeLayer === 'surface') {
        const rt = findMeleeMountainRockTarget(game.getCurrentWorld(), p, worldX, worldY, angle);
        if (rt?.rock && hasSimulationAuthority(game)) mineMountainRock(game, rt, Math.max(28, Math.round(stats.dmg * 0.95)), true);
      }
      if (game.activeLayer === 'siege') {
        damageHostileBuildingNear(game, p.x + Math.cos(angle) * 40, p.y + Math.sin(angle) * 40, Math.round(stats.dmg * 1.3 * pierceSiegeMult));
      }
    }
  } else if (w.type === 'melee') {
    // 近战三连击连招：0.85 秒内连续挥剑触发第 3 段 180° 金辉破空大斩（1.65× 伤害 + 强击退 + 震屏）！
    if ((p.comboTimer || 0) > 0) {
      p.comboCount = ((p.comboCount || 0) + 1) % 3;
    } else {
      p.comboCount = 0;
    }
    p.comboTimer = 0.85;
    const isFinisher = p.comboCount === 2;
    CombatAnim.triggerStrike(p, {
      angle,
      dir: p.facingDir,
      weaponId: w.id,
      weaponType: 'melee',
      color: isFinisher ? '#e9c46a' : (w.id === 'flame_blade' ? '#f97316' : '#38f9d7'),
      isHeavy: isFinisher,
    });
    rigStrikeTriggered = true;
    const hitRange = w.range + (isFinisher ? 34 : 16);
    const arcHalf = isFinisher ? 1.65 : 1.25;
    const comboMult = isFinisher ? 1.65 : (p.comboCount === 1 ? 1.12 : 1.0);

    // 挥剑重心微步前压：让每一剑都带有踏步发力的厚重实体打击感（端坐/冲刺中不叠加）
    if (!p.seatedAtPalace && (p.dashTimer || 0) <= 0) {
      const stepLunge = isFinisher ? 9 : 4;
      moveEntity(game.getCurrentWorld(), p, Math.cos(angle) * stepLunge, Math.sin(angle) * stepLunge, stats.flying, false, RealmPowers.canPlayerWalkOnWater(game), stats.swordFlight);
    }

    game.audio.play(isFinisher ? 'dash' : 'sword');
    if (isFinisher) {
      game.addScreenShake?.(4.5);
      game.effects.push({ type: 'combo_slash', x: p.x, y: p.y, angle, range: w.range + 28, life: 0.28, maxLife: 0.28, color: '#e9c46a' });
      game.spawnParticles(p.x + Math.cos(angle) * 26, p.y + Math.sin(angle) * 26, '#e9c46a', 14, { gravity: 180, vyBias: -80 });
      game.spawnFloat(p.x, p.y - 26, '三连破空斩！', '#e9c46a');
    } else {
      game.effects.push({ type: 'slash', x: p.x, y: p.y, angle, range: w.range, life: 0.18, color: w.id === 'flame_blade' ? '#f97316' : '#38f9d7' });
    }

    let meleeHitEnemy = false, heatedTarget = null;
    const swept = isFinisher && w.id==='steel_sword' ? new Set() : null;
    const enemies = playerTargets(game);
    for (const en of enemies) {
      const d = Math.hypot(en.x - p.x, en.y - p.y);
      if (d <= hitRange) {
        const ea = Math.atan2(en.y - p.y, en.x - p.x);
        let diff = Math.abs(ea - angle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff <= arcHalf || d < 36) {
          meleeHitEnemy = true;
          // 潜行背刺/偷袭未警觉敌人造成 1.35x 暴击伤害！
          swept?.add(en);
          if (isFinisher && w.id==='flame_blade' && !en.speciesId && en.burnTimer>0 &&
              (!heatedTarget || d<heatedTarget.d)) heatedTarget={x:en.x,y:en.y,d};
          const sneakMult = (p.stealth && !en.aggro) ? 1.35 : 1.0;
          const cr = rollCrit();
          const finalDmg = Math.round(stats.dmg * comboMult * sneakMult * cr.mult);
          const col = cr.hitCrit ? '#f59e0b' : (isFinisher ? '#e9c46a' : (sneakMult > 1 ? '#c084fc' : (w.id === 'flame_blade' ? '#fb923c' : '#fde047')));
          strike(game, en, finalDmg, col, p.x, p.y, {
            fromPlayer:true, pressure:isFinisher ? 'finisher' : null,
            isCrit:cr.hitCrit || isFinisher || sneakMult > 1, isHeavy:isFinisher,
            holdPosition:isFinisher && w.id==='flame_blade',
          });
          if (isFinisher && w.id!=='flame_blade') {
            const kbAng = Math.atan2(en.y - p.y, en.x - p.x);
            en.kbVx = (en.kbVx || 0) + Math.cos(kbAng) * (en.isBoss ? 60 : 140);
            en.kbVy = (en.kbVy || 0) + Math.sin(kbAng) * (en.isBoss ? 60 : 140);
          }
          if (w.id === 'flame_blade' && !en.speciesId) en.burnTimer = 4;
        }
      }
    }
    // 砸开出生点外围发光【旧世军火补给箱】
    if (game.activeLayer === 'surface' && Array.isArray(game.starterCrates)) {
      for (const cr of game.starterCrates) {
        if (!cr || cr.opened) continue;
        if (Math.hypot(cr.x - p.x, cr.y - p.y) <= hitRange + 22) {
          meleeHitEnemy = true;
          damageStarterCrate(game, cr, Math.max(20, stats.dmg));
        }
      }
    }
    if (isFinisher) Duel.finishSword(game,w,angle,stats,isTempered(game,w.id),swept,heatedTarget);
    const canShatterRock = CFG.weaponHasTrait(w.id, 'shatter_rock');
    if (canShatterRock && !meleeHitEnemy && game.activeLayer === 'surface') {
      const rt = findMeleeMountainRockTarget(game.getCurrentWorld(), p, worldX, worldY, angle);
      if (rt?.rock && hasSimulationAuthority(game)) mineMountainRock(game, rt, Math.max(28, Math.round(stats.dmg * 0.95)), true);
    }
    // 攻城战时近战也能砍敌方城门、城墙、箭楼与敌方军营
    if (game.activeLayer === 'siege') {
      const hitPts = [
        [p.x + Math.cos(angle) * 32, p.y + Math.sin(angle) * 32],
        [p.x + Math.cos(angle) * 56, p.y + Math.sin(angle) * 56],
        [p.x + Math.cos(angle - 0.35) * 44, p.y + Math.sin(angle - 0.35) * 44],
        [p.x + Math.cos(angle + 0.35) * 44, p.y + Math.sin(angle + 0.35) * 44],
      ];
      for (const [hx, hy] of hitPts) {
        if (damageHostileBuildingNear(game, hx, hy, Math.round(stats.dmg * 1.25 * comboMult * pierceSiegeMult))) break;
      }
    }
    //  同心合剑：拥有誓约伙伴时，掌门连续挥剑至第 3 段斩自动触发双剑合璧金红剑气纵横斩！
    if (isFinisher && !game._oathResonanceReady && (p._oathSwordCd || 0) <= 0 && getCompletedBondOathList(game).length > 0) {
      p._oathSwordCd = 3.2;
      triggerOathSynchronizedSlash(game, angle, stats, { isBloodResonance: false });
    }
    // v3.2.2/v3.2.3 #19 境界质变重斩破地形：连击第 3 段重斩联动裂岩/震地/断江，严格遵守农田/桥梁/关隘/主殿受保护格守卫
    if (isFinisher && canShatterRock && hasSimulationAuthority(game)) {
      const breakX = p.x + Math.cos(angle) * Math.min(w.range || 52, 48);
      const breakY = p.y + Math.sin(angle) * Math.min(w.range || 52, 48);
      const curW = game.getCurrentWorld?.();
      const btx = Math.floor(breakX / TILE_SIZE);
      const bty = Math.floor(breakY / TILE_SIZE);
      if (!curW || !isTileProtectedFromDestruction(curW, btx, bty)) {
        RealmPowers.onPlayerAttackWorldBreak(game, breakX, breakY, angle, Math.round(stats.dmg * comboMult), true);
      }
    }
    //  肉鸽赐福【剑气三裂 triple_blade】：近战挥剑额外释放三道青金扇形剑气！
    if (bMods.tripleBlade > 0) {
      const affixSnap = Array.from(affixes);
      const bladeDmg = Math.max(10, Math.round(stats.dmg * 0.58 * comboMult));
      for (const spread of [-0.24, 0, 0.24]) {
        const cr = rollCrit();
        game.projectiles.push({
          from: 'player',
          x: p.x, y: p.y,
          vx: Math.cos(angle + spread) * 520,
          vy: Math.sin(angle + spread) * 520,
          dmg: Math.round(bladeDmg * cr.mult),
          isCrit: cr.hitCrit,
          affixSnap,
          weaponId: p.weapon,
          siegeMult: pierceSiegeMult,
          pierce: 2,
          life: 0.44,
          color: cr.hitCrit ? '#fde047' : '#38f9d7',
          kind: 'sword',
          isBlessingSplit: true,
        });
      }
    }
  } else if (w.orbital || w.id === 'orbital_beacon') {
    // 天基轨道离子信标：召唤从天而降的巨型离子光柱，范围毁灭并 3.5× 破城！
    const maxR = w.range || 500;
    const dist = Math.min(maxR, Math.hypot(worldX - p.x, worldY - p.y));
    const tx = p.x + Math.cos(angle) * dist;
    const ty = p.y + Math.sin(angle) * dist;
    const radius = w.splash || 110;
    const siegeMult = (w.siegeMult || 3.5) * pierceSiegeMult;
    game.audio.play('orbital');
    game.effects.push({ type: 'orbital_beam', x: tx, y: ty, radius, life: 0.85, maxLife: 0.85, color: '#38f9d7' });
    game.effects.push({ type: 'shockwave', x: tx, y: ty, radius, life: 0.55, maxLife: 0.55, color: '#38f9d7' });
    game.effects.push({ type: 'shockwave', x: tx, y: ty, radius: radius * 0.65, life: 0.4, maxLife: 0.4, color: '#ffffff' });
    game.spawnParticles(tx, ty, '#38f9d7', 28);
    for (const en of playerTargets(game)) {
      if (en.hp > 0 && Math.hypot(en.x - tx, en.y - ty) <= radius) {
        const cr = rollCrit();
        damageEnemy(game, en, Math.round(stats.dmg * cr.mult), cr.hitCrit ? '#f59e0b' : '#38f9d7', tx, ty, { fromPlayer:true, directStrike:true, isHeavy:true, isCrit:cr.hitCrit });
        if (!en.speciesId) en.burnTimer = Math.max(en.burnTimer, 4.0);
      }
    }
    if (game.activeLayer === 'siege') {
      damageHostileBuildingsInRadius(game, tx, ty, radius, Math.round(stats.dmg * siegeMult));
    }
    const curWOrb = game.getCurrentWorld?.();
    if (CFG.weaponHasTrait(w.id, 'shatter_rock') && curWOrb && hasSimulationAuthority(game) &&
        !isTileProtectedFromDestruction(curWOrb, Math.floor(tx / TILE_SIZE), Math.floor(ty / TILE_SIZE))) {
      RealmPowers.onPlayerAttackWorldBreak(game, tx, ty, angle, Math.round(stats.dmg), true);
    }
  } else if (w.beam || w.id === 'railgun') {
    // 电磁轨道贯穿炮：瞬发高能贯穿离子束，连穿 6 敌与要塞城墙！
    const beamRange = w.range || 480;
    const ex = p.x + Math.cos(angle) * beamRange;
    const ey = p.y + Math.sin(angle) * beamRange;
    game.audio.play('lightning');
    game.effects.push({ type: 'lightning', x1: p.x, y1: p.y, x2: ex, y2: ey, life: 0.28, color: '#38f9d7' });
    game.effects.push({ type: 'lightning', x1: p.x, y1: p.y - 2, x2: ex, y2: ey - 2, life: 0.18, color: '#ffffff' });
    game.spawnParticles(p.x + Math.cos(angle) * 20, p.y + Math.sin(angle) * 20, '#38f9d7', 10);
    let hits = 0;
    const maxPierce = w.pierce || 6;
    for (const en of playerTargets(game)) {
      if (en.hp <= 0 || hits >= maxPierce) continue;
      const rx = en.x - p.x, ry = en.y - p.y;
      const proj = rx * Math.cos(angle) + ry * Math.sin(angle);
      if (proj > 0 && proj <= beamRange) {
        const perp = Math.abs(rx * Math.sin(angle) - ry * Math.cos(angle));
        if (perp <= (en.isBoss ? 34 : 24)) {
          const cr = rollCrit();
          strike(game, en, Math.round(stats.dmg * cr.mult), cr.hitCrit ? '#f59e0b' : '#38f9d7', p.x, p.y, { fromPlayer:true, isHeavy:true, isCrit:cr.hitCrit });
          hits += 1;
        }
      }
    }
    if (game.activeLayer === 'siege') {
      const hitAnchors = new Set();
      for (let d = 24; d <= beamRange; d += 24) {
        const bx = p.x + Math.cos(angle) * d;
        const by = p.y + Math.sin(angle) * d;
        damageHostileBuildingNear(game, bx, by, Math.round(stats.dmg * (w.siegeMult || 1.8) * pierceSiegeMult), hitAnchors);
      }
    }
    if (bMods.tripleBlade > 0) {
      const affixSnap = Array.from(affixes);
      for (const spread of [-0.18, 0.18]) {
        const cr = rollCrit();
        game.projectiles.push({
          from: 'player',
          x: p.x, y: p.y,
          vx: Math.cos(angle + spread) * 760,
          vy: Math.sin(angle + spread) * 760,
          dmg: Math.round(stats.dmg * 0.58 * cr.mult),
          isCrit: cr.hitCrit,
          affixSnap,
          weaponId: p.weapon,
          pierce: 4,
          life: (beamRange * 0.85) / 760,
          color: '#38f9d7',
          kind: 'sword',
          isBlessingSplit: true,
        });
      }
    }
  } else if (w.splash || w.id === 'heavy_cannon') {
    // 天工单兵破城炮：发射高爆炮弹，命中或落地爆燃 68px 范围并对城门城墙造成 3× 破城伤害！
    game.audio.play(wepMods.silenced ? 'silenced_shot' : 'cannon');
    const spd = Math.round(500 * (wepMods.projSpeedMult || 1.0));
    const cr = rollCrit();
    const affixSnap = Array.from(affixes);
    const shellSpreads = bMods.tripleBlade > 0 ? [-0.22, 0, 0.22] : [0];
    for (const sp of shellSpreads) {
      const isSide = sp !== 0;
      const scr = isSide ? rollCrit() : cr;
      game.projectiles.push({
        from: 'player',
        x: p.x, y: p.y,
        vx: Math.cos(angle + sp) * spd,
        vy: Math.sin(angle + sp) * spd,
        dmg: Math.round(stats.dmg * (isSide ? 0.65 : 1.0) * scr.mult),
        isCrit: scr.hitCrit,
        affixSnap,
        weaponId: p.weapon,
        splash: isSide ? Math.round((w.splash || 68) * 0.72) : (w.splash || 68),
        siegeMult: (w.siegeMult || 3.0) * pierceSiegeMult,
        burn: 3.0,
        life: (w.range || 380) / spd,
        color: scr.hitCrit ? '#f59e0b' : '#fb923c',
        kind: 'shell',
        isBlessingSplit: isSide,
      });
    }
    game.spawnParticles(p.x + Math.cos(angle) * 18, p.y + Math.sin(angle) * 18, '#fb923c', 8);
  } else {
    game.audio.play(w.type === 'ranged' ? (wepMods.silenced ? 'silenced_shot' : 'gun') : 'magic');
    const baseCount = w.id === 'flying_sword' ? 3 : 1;
    const spreads = bMods.tripleBlade > 0
      ? (baseCount === 1 ? [-0.20, 0, 0.20] : [-0.32, -0.16, 0, 0.16, 0.32])
      : (baseCount === 1 ? [0] : [-0.16, 0, 0.16]);
    const affixSnap = Array.from(affixes);
    for (const spread of spreads) {
      const isExtraBlade = bMods.tripleBlade > 0 && ((baseCount === 1 && spread !== 0) || (baseCount > 1 && Math.abs(spread) > 0.2));
      const spd = Math.round((w.type === 'ranged' ? 560 : 460) * (wepMods.projSpeedMult || 1.0));
      const cr = rollCrit();
      const baseDmgMult = baseCount > 1 ? 0.65 : (isExtraBlade ? 0.75 : 1.0);
      game.projectiles.push({
        from: 'player',
        x: p.x, y: p.y,
        vx: Math.cos(angle + spread) * spd,
        vy: Math.sin(angle + spread) * spd,
        dmg: Math.round(stats.dmg * baseDmgMult * cr.mult),
        isCrit: cr.hitCrit,
        affixSnap,
        weaponId: p.weapon,
        siegeMult: pierceSiegeMult,
        pierce: w.type === 'magic' ? 2 : 0,
        life: w.range / spd,
        color: cr.hitCrit ? '#f59e0b' : (isExtraBlade ? '#38f9d7' : (w.id === 'quantum_saber' ? '#c084fc' : w.type === 'magic' ? '#38f9d7' : '#facc15')),
        kind: w.type === 'magic' || isExtraBlade ? 'sword' : 'bullet',
        isBlessingSplit: isExtraBlade,
      });
    }
    Duel.shapeVolley(game,volleyStart,worldX,worldY,angle,isTempered(game,w.id));
  }

  if (!rigStrikeTriggered) {
    CombatAnim.triggerStrike(p, {
      angle,
      dir: p.facingDir,
      weaponId: w.id,
      weaponType: strikeWeaponType,
      color: w.color,
      isHeavy: isHeavyWeapon,
    });
  }

  // 武器与附加弹道生成完毕后，再按战斗节奏选择一式境界招数。
  Duel.tagVolley(game,volleyStart);
  if (typeof LivingWorld.triggerRealmLeftClickEvolutions === 'function') {
    LivingWorld.triggerRealmLeftClickEvolutions(game, worldX, worldY, angle, stats.dmg, {weapon:w, volleyStart, firstHit});
  }
  //  血月誓约共鸣态 (game._oathResonanceReady)：掌门挥剑/出招即刻引动双剑合璧金红破军剑气！
  if (game._oathResonanceReady && (p._oathResonancePulseCd || 0) <= 0) {
    p._oathResonancePulseCd = 1.8;
    triggerOathSynchronizedSlash(game, angle, stats, { isBloodResonance: true });
  }
  return true;
}

// 修仙功法卷轴主动施法（可重复使用，消耗高额灵气，境界越高灵气上限与威力越惊人！）
function healingTargets(game,radius) {
  if (!hasSimulationAuthority(game)) return [];
  const p=game.player;
  const nearby=a=>Math.hypot(a.x-p.x,a.y-p.y)<=radius;
  const friends=(game.disciples || []).filter(d=>isDiscipleActiveOnLayer(game,d) && !d.downed && nearby(d));
  for (const b of game.beasts || []) {
    if (!b.tamed || !(b.hp>0) || b.away || b.onExpedition) continue;
    if (game.activeLayer==='siege'?!isSiegeParticipant(game,b):(b.layer||'surface')!==game.activeLayer) continue;
    if (nearby(b)) friends.push(b);
  }
  return friends;
}

function planScroll(game,id,x,y) {
  const p=game.player;
  if (p?.downed || !(p?.hp>0)) return null;
  const aim=scrollPoint(p,id,x,y);
  const def=CFG.SKILL_SCROLLS?.[id] || FALLBACK_SKILL_SCROLLS[id];
  if (!aim || !def) return null;
  aim.def=def;
  aim.cost=def.qiCost||25;
  aim.insufficient=!(p.qi>=aim.cost);
  if (!(game.inv?.[id]>0) || (!(game.coreOverhaul?.pocket?.[id]>0) && CoreOverhaul.accessibleUnits(game,id)<1)) {
    aim.blocked=game.inv?.[id]>0?'卷轴在仓 · 取出后施法':'需携带'+def.name;
  } else if ((p.realm||0)<(def.reqRealm||0)) {
    aim.blocked='需达'+REALMS[def.reqRealm].name;
  }
  if (id==='scroll_lightning') aim.targets=thunderTargets(p,aim,playerTargets(game));
  if (id==='scroll_heal_array') aim.targets=healingTargets(game,aim.spec.radius);
  return aim;
}

export function scrollSight(game,slot) {
  if (slot?.type!=='item' || !game.mouse || !CFG.SKILL_SCROLLS?.[slot.id]) return null;
  const aim=planScroll(game,slot.id,game.mouse.worldX,game.mouse.worldY);
  if (aim?.id==='scroll_fireball') {
    const {x,y}=game.player;
    const edge=traceProjectileSegment(game.getCurrentWorld(),x,y,aim.x,aim.y,{hitHostileBuildings:true});
    let stop=edge;
    for(const en of playerTargets(game)) {
      if (!(en.hp>0) || en._burrowed) continue;
      const hit=segmentCircleIntersect(x,y,edge.x,edge.y,en.x,en.y,en.speciesId?17:en.isBoss?26:18);
      if (hit && (stop===edge || hit.t<stop.t)) stop=hit;
    }
    aim.impact=stop;
  }
  return aim;
}

// 陨星在飞行物列表中等待，落地时重新判定半径。切层、离线重置和读档沿用飞行物清理。
function impactMeteor(game,pr) {
  const {x,y,dmg,angle,affixSnap}=pr;
  const r=scrollPattern('scroll_meteor').radius;
  game.audio.play('meteor');
  game.addScreenShake?.(6.5);
  game.effects.push({type:'shockwave',x,y,radius:r,life:.55,maxLife:.55,color:'#f97316'});
  game.effects.push({type:'shockwave',x,y,radius:r*.6,life:.4,maxLife:.4,color:'#e9c46a'});
  game.spawnParticles(x,y,'#f97316',28);
  for(const en of playerTargets(game)) {
    if (!(en.hp>0) || en._burrowed || Math.hypot(en.x-x,en.y-y)>r) continue;
    const before=en.hp;
    damageEnemy(game,en,dmg,'#fb923c',x,y,{fromPlayer:true,isHeavy:true,affixSnap,scrollFire:2});
    if (en.hp>0 && en.hp<before && !en.speciesId) en.burnTimer=Math.max(en.burnTimer||0,5);
  }
  if (hasSimulationAuthority(game)) {
    if (game.activeLayer==='siege') damageHostileBuildingsInRadius(game,x,y,r,Math.round(dmg*2.5));
    RealmPowers.onPlayerAttackWorldBreak(game,x,y,angle,dmg,true);
  }
  ScavengeMod.emitSoundWave(game,x,y,440,'explosion');
}

export function castSkillScroll(game, scrollId, worldX, worldY) {
  const p=game.player;
  const aim=planScroll(game,scrollId,worldX,worldY);
  if (!aim) return false;
  if (aim.blocked) {
    game.toast?.(aim.blocked,'warn');
    return false;
  }
  const {def,spec,angle,x:txRaw,y:tyRaw,cost:qiCost}=aim;
  if ((p.scrollCd||0)>0) {
    game.toast?.('法诀调息中 · '+p.scrollCd.toFixed(1)+' 秒','warn');
    return false;
  }
  if (aim.insufficient) {
    game.toast?.('灵气不足 · 需 '+qiCost+' 灵气','warn');
    return false;
  }
  const ngModsScroll = typeof getNgPlusModifiers === 'function' ? getNgPlusModifiers(game) : null;
  p.qi -= qiCost;
  p.scrollCd = Math.max(0.25,(def.cd||1.5)*(ngModsScroll?.active?(ngModsScroll.cdMult||1):1));
  const scrollLayer=game.activeLayer||'surface';
  p.facing=angle;
  game.triggerPlayerAction?.('shoot',txRaw,tyRaw);
  if (scrollId!=='scroll_meteor') game.addScreenShake?.(scrollId==='scroll_star_domain' || scrollId==='scroll_lightning'?6.5:2.4);

  const ocSkillMult = (game.overclockTimer || 0) > 0 ? 1.40 : 1.0;
  const realmMult = (1 + (p.realm || 0) * 0.14 + (hasDaoSkillFlag(p, 'spirit_aim') ? 0.22 : 0) + (game.hasPolicy('martial_dao') ? 0.2 : 0))
    * (ownsSettlement(game, 'xuantian') ? 1.20 : 1.0)
    * ocSkillMult;
  const baseDmg = Math.round((def.dmg || 60) * realmMult);
  const breakCast=spec.count && spec.step ? {spent:false} : null;
  const scrollAffixSnap = Array.from(getPlayerAffixState(game).activeAffixes);

  if (scrollId === 'scroll_fireball') {
    const spd = spec.speed;
    game.audio.play('magic');
    game.projectiles.push({
      from: 'player', x: p.x, y: p.y,
      vx: Math.cos(angle) * spd, vy: Math.sin(angle) * spd,
      dmg: baseDmg, splash: spec.radius, siegeMult: 1.6, burn: 4.5, scripture:scrollId, scrollLayer,
      affixSnap: scrollAffixSnap,
      life: Math.max(.001,aim.reach/spd), color: '#f97316', kind: 'fireball',
    });
    game.spawnParticles(p.x, p.y, '#f97316', 10);
    game.spawnFloat(p.x, p.y - 24, '烈焰火球诀', '#fb923c');
  } else if (scrollId === 'scroll_sword_rain') {
    game.audio.play('dash');
    if (typeof game.simElapsed !== 'number') game.simElapsed = 0;
    game.lastSwordRainAt = game.simElapsed;
    game._swordRainLayer = scrollLayer;
    game.swordRainWindow = 4.5;
    game._swordRecallUsedForCast = false;
    for (let i=0;i<spec.count;i++) {
      const a=swordAngle(aim,i);
      game.projectiles.push({
        from: 'player', x: p.x, y: p.y,
        vx: Math.cos(a)*spec.speed, vy: Math.sin(a)*spec.speed,
        dmg: baseDmg, pierce: 4, siegeMult: 1.2, scripture:scrollId, scrollLayer, breakCast,
        affixSnap: scrollAffixSnap,
        life: spec.range/spec.speed, color: '#38f9d7', kind: 'sword',
      });
    }
    game.spawnParticles(p.x, p.y, '#38f9d7', 16);
    game.spawnFloat(p.x, p.y - 24, '青冥剑雨诀', '#38f9d7');
  } else if (scrollId === 'scroll_heal_array') {
    game.audio.play('harvest');
    if (typeof game.simElapsed !== 'number') game.simElapsed = 0;
    game.activeHealArrayUntil = game.simElapsed + 12.0;
    game.healArrayWindow = 12.0;
    const healP = Math.min(p.maxHp-p.hp,Math.round(p.maxHp * 0.45));
    p.hp = Math.min(p.maxHp, p.hp + healP);
    p.sanity = Math.min(100, (p.sanity??100) + 45);
    p.bleeding = 0;
    if (p.infected > 0) p.infected = Math.max(0, p.infected * 0.4);
    for (const a of aim.targets) {
      a.hp=Math.min(a.maxHp,a.hp+Math.round(a.maxHp*.6));
      if (Number.isFinite(a.mood)) a.mood=Math.min(100,a.mood+15);
    }
    game.effects.push({ type: 'heal_ring', x: p.x, y: p.y, radius: spec.radius, life: 0.75, maxLife: 0.75, color: '#69db7c' });
    game.spawnParticles(p.x, p.y, '#69db7c', 22);
    game.spawnFloat(p.x, p.y - 26, `回春太极阵 +${healP}气血`, '#69db7c');
  } else if (scrollId === 'scroll_lightning') {
    game.audio.play('lightning');
    // 气+雷 元素连招【雷霆护盾】：回春阵存在期间施放雷法，为掌门与友军附加 +65 雷霆护盾！
    triggerThunderShieldCombo(game);
    const targets=aim.targets;
    if (targets.length === 0) {
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2;
        const lx = txRaw + Math.cos(a) * 55;
        const ly = tyRaw + Math.sin(a) * 55;
        game.effects.push({ type: 'lightning', x1: lx, y1: ly - 240, x2: lx, y2: ly, life: 0.36, color: '#38bdf8' });
        game.spawnParticles(lx, ly, '#facc15', 6);
      }
    } else {
      for (const en of targets) {
        const wasBurning = (en.burnTimer || 0) > 0;
        damageEnemy(game, en, baseDmg, '#38bdf8', p.x, p.y, { fromPlayer: true, isHeavy: true, affixSnap: scrollAffixSnap });
        if (wasBurning) triggerFireLightningCombo(game, en, baseDmg);
        if (hasSimulationAuthority(game) || !sharedFoe(en,scrollLayer)) en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 0.5 : 1.1);
        game.effects.push({ type: 'lightning', x1: en.x, y1: en.y - 240, x2: en.x, y2: en.y, life: 0.38, color: '#38bdf8' });
        game.spawnParticles(en.x, en.y, '#facc15', 8);
      }
    }
    if (game.activeLayer==='siege' && hasSimulationAuthority(game)) {
      damageHostileBuildingsInRadius(game, txRaw, tyRaw, spec.radius, Math.round(baseDmg * 1.8));
    }
    game.effects.push({ type: 'shockwave', x: txRaw, y: tyRaw, radius: spec.radius, life: 0.45, maxLife: 0.45, color: '#38bdf8' });
    game.spawnFloat(p.x, p.y - 24, '九霄神雷诀', '#38bdf8');
  } else if (scrollId === 'scroll_meteor') {
    game.projectiles.push({
      from:'player',x:txRaw,y:tyRaw,vx:0,vy:0,dmg:baseDmg,angle,
      life:spec.delay,scripture:scrollId,scrollLayer,affixSnap:scrollAffixSnap,
    });
  } else if (scrollId === 'scroll_star_domain') {
    game.audio.play('gong');
    for (let k=0;k<spec.count;k++) {
      const a=swordAngle(aim,k);
      game.projectiles.push({
        from: 'player', x: p.x, y: p.y,
        vx: Math.cos(a)*spec.speed, vy: Math.sin(a)*spec.speed,
        dmg: baseDmg, pierce: 8, siegeMult: 2.0, scripture:scrollId, scrollLayer, breakCast,
        affixSnap: scrollAffixSnap,
        life: spec.range/spec.speed, color: k % 2 === 0 ? '#e9c46a' : '#c084fc', kind: 'sword',
      });
    }
    for (const en of playerTargets(game)) {
      if (en.hp > 0 && !en._burrowed && Math.hypot(en.x - p.x, en.y - p.y) <= spec.radius) {
        damageEnemy(game, en, Math.round(baseDmg * 0.85), '#e9c46a', p.x, p.y, { fromPlayer: true, isHeavy: true, affixSnap: scrollAffixSnap });
      }
    }
    if (game.activeLayer==='siege' && hasSimulationAuthority(game)) {
      damageHostileBuildingsInRadius(game, p.x, p.y, 240, Math.round(baseDmg * 2.0));
    }
    game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: 280, life: 0.65, maxLife: 0.65, color: '#e9c46a' });
    game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: 180, life: 0.48, maxLife: 0.48, color: '#c084fc' });
    game.spawnParticles(p.x, p.y, '#e9c46a', 30);
    game.spawnFloat(p.x, p.y - 28, '诛仙破界剑域！', '#e9c46a');
  }

  Anatomy.recordQiStress(game, Math.round((def.qiCost || 28) * 0.14), 'scroll');
  if (scrollId==='scroll_lightning' && hasSimulationAuthority(game)) {
    RealmPowers.onPlayerAttackWorldBreak(game,txRaw,tyRaw,angle,baseDmg,true);
  }
  if (scrollId==='scroll_lightning' || scrollId==='scroll_star_domain') {
    ScavengeMod.emitSoundWave(game, p.x, p.y, 440, 'explosion');
  }
  return true;
}

// =========================================================================
// 三大修仙元素法术连招 +  天工超频 (triggerTechOverclock)
// =========================================================================
function triggerFireLightningCombo(game, centerEn, baseDmg, tower=false) {
  if (!game || !centerEn || (centerEn._fireLightCd || 0) > 0) return false;
  centerEn._fireLightCd = 0.85;
  const ocComboMult = (game.overclockTimer || 0) > 0 ? 1.50 : 1.0;
  const bonusDmg = Math.max(25, Math.round((baseDmg || 60) * 1.65 * ocComboMult));
  const cx = centerEn.x, cy = centerEn.y;
  const radius = 115;

  if(!tower || Math.hypot(game.player.x-cx,game.player.y-cy)<360)game.audio?.play?.('combo_detonate');
  if(!tower){
    setHitStop(game, 0.04);
    game.addScreenShake?.(6.5);
  }
  game.effects.push({ type: 'shockwave', x: cx, y: cy, radius, life: 0.52, maxLife: 0.52, color: '#f97316' });
  game.effects.push({ type: 'shockwave', x: cx, y: cy, radius: radius * 0.7, life: 0.38, maxLife: 0.38, color: '#38bdf8' });
  game.spawnParticles?.(cx, cy, '#fb923c', 18, { gravity: 200, vyBias: -100 });
  game.spawnParticles?.(cx, cy, '#38bdf8', 12, { gravity: 180, vyBias: -90 });
  game.spawnFloat?.(cx, cy - 32, '雷火爆燃·破甲！', '#fb923c');

  for (const en of tower?game.getCurrentEnemies():playerTargets(game)) {
    if (en.hp > 0 && Math.hypot(en.x - cx, en.y - cy) <= radius) {
      en.shredTimer = Math.max(en.shredTimer || 0, 6.0);
      damageEnemy(game, en, bonusDmg, '#fb923c', cx, cy, { fromPlayer: !tower, fromDefender:tower, isHeavy: true, isCombo: true });
    }
  }
  return true;
}

function triggerThunderShieldCombo(game) {
  const simNow = (typeof game?.simElapsed === 'number') ? game.simElapsed : (game?.elapsed || 0);
  const healActive = (game?.healArrayWindow || 0) > 0 || (game?.activeHealArrayUntil || 0) > simNow;
  if (!game?.player || !healActive) return false;
  if ((game._thunderShieldComboCd || 0) > 0) return false;
  game._thunderShieldComboCd = 3.5;

  const p = game.player;
  const ngShMult = (typeof getNgPlusModifiers === 'function' && getNgPlusModifiers(game)?.active) ? (getNgPlusModifiers(game).shieldMult ?? 1) : 1;
  const ocComboMult = (game.overclockTimer || 0) > 0 ? 1.50 : 1.0;
  const shieldAmt = Math.max(0, Math.round(65 * ocComboMult * ngShMult));
  p.shield = Math.min(Math.round(200 * Math.max(0.4, ngShMult)), (p.shield || 0) + shieldAmt);
  p.shieldTimer = Math.max(p.shieldTimer || 0, 14.0);
  for (const d of (game.disciples || [])) {
    if (hasSimulationAuthority(game) && !d.downed && isDiscipleActiveOnLayer(game, d) && Math.hypot(d.x - p.x, d.y - p.y) <= 260) {
      d.hp = Math.min(d.maxHp, d.hp + Math.round(25 * ocComboMult));
      d.shield = Math.min(90, (d.shield || 0) + Math.round(45 * ocComboMult));
    }
  }
  game.audio?.play?.('combo_detonate');
  game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: 135, life: 0.45, maxLife: 0.45, color: '#38f9d7' });
  game.spawnParticles?.(p.x, p.y - 6, '#38f9d7', 16);
  game.spawnFloat?.(p.x, p.y - 34, `雷霆护盾 +${shieldAmt}！`, '#38f9d7');
  return true;
}

export function triggerTechOverclock(game) {
  if (!game?.player) return { ok: false, reason: '未初始化' };
  if ((game.overclockTimer || 0) > 0) {
    game.toast?.(`天工超频正在全功率运转中（剩余 ${game.overclockTimer.toFixed(1)}s）！`, 'good');
    return { ok: false, reason: 'active' };
  }
  if ((game.overclockCooldown || 0) > 0) {
    game.toast?.(`天工超频散热中（还需 ${Math.ceil(game.overclockCooldown)} 秒）`, 'warn');
    return { ok: false, reason: 'cooldown' };
  }
  if (!game._devGodMode) {
    if ((game.inv?.battery || 0) < 1) {
      game.toast?.('启动【天工超频】需消耗 1 颗【聚灵电池】！请在天工产线或工坊制造。', 'warn');
      return { ok: false, reason: 'no_battery' };
    }
    game.inv.battery -= 1;
  }

  game.overclockTimer = 8.0;
  game.overclockCooldown = 14.0;
  game.overclockHeatTimer = 0;
  Anatomy.recordQiStress(game, 24, 'overclock');
  ScavengeMod.emitSoundWave(game, game.player.x, game.player.y, 260, 'factory');
  const p = game.player;
  game.audio?.play?.('overclock_on');
  game.addScreenShake?.(5.0);
  game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: 155, life: 0.5, maxLife: 0.5, color: '#38f9d7' });
  game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: 100, life: 0.36, maxLife: 0.36, color: '#fde047' });
  game.spawnParticles?.(p.x, p.y, '#38f9d7', 22);
  game.spawnFloat?.(p.x, p.y - 32, '天工超频·全火力暴走！', '#38f9d7');
  game.toast?.('天工超频启动（8秒）：攻速+35% · 技能与炮塔+40% · 元素连招+50% · 暴击+15%！', 'good');
  game.addLog?.('消耗 1 颗聚灵电池激活【天工超频】，8 秒内全火力增幅爆发！', 'gold');
  return { ok: true, duration: 8.0, cooldown: 14.0 };
}

// =========================================================================
// 跨槽位 / 开新局 / NG+ 瞬态战斗与法术连招状态全清零 (resetTransientCombatState)
// 杜绝上一档位残留的法术连招窗口、超频计时、冲刺/输入缓冲、垂钓与视觉反馈污染新档！
// =========================================================================
export function resetTransientCombatState(game) {
  if (!game || typeof game !== 'object') return { ok: false };

  // 1. 法术连招窗口、冷却与同心共鸣瞬态（注意 lastSwordRainAt 必须置 null，绝不能置 0！）
  game.healArrayWindow = 0;
  game.activeHealArrayUntil = 0;
  game.swordRainWindow = 0;
  game.lastSwordRainAt = null;
  game._swordRainLayer = null;
  game._swordRecallUsedForCast = false;
  game.swordRecallCd = 0;
  game._thunderShieldComboCd = 0;
  game.thunderShieldCd = 0;
  game.comboWindow = 0;
  game.comboState = null;
  game._oathResonanceReady = false;
  game._oathResonanceTimer = 0;
  game._oathResonanceNames = [];

  // 2. 天工超频瞬态计时与散热冷却
  game.overclockTimer = 0;
  game.overclockCooldown = 0;
  game.overclockCd = 0;
  game.overclockHeatTimer = 0;

  // 3. 垂钓小游戏与瞬态交互
  game.fishingMini = null;
  game.fishingState = null;
  game._fishingSpaceGuardUntil = 0;
  if (game.fishing && typeof game.fishing === 'object') {
    game.fishing.active = false;
    game.fishing.holding = false;
  }

  // 4. 预警、弹幕、粒子、残影、飘字、顿帧与镜头反馈
  game.telegraphs = [];
  game.projectiles = [];
  game.effects = [];
  game.particles = [];
  game.floatingTexts = [];
  game.floats = [];
  game.afterimages = [];
  game.footprints = [];
  game.hitstopTimer = 0;
  game.hitStopTimer = 0;
  game.swordDrawFlash = 0;
  game.fallingTrees = [];
  if (game._swayingTiles instanceof Set) game._swayingTiles.clear();
  game._wildLightningCd = 16;
  game.screenShake = 0;
  game.damageVignette = 0;
  game.noiseLevel = 0;
  game.lootDrops = [];
  game.dashMines = [];
  game.comboStreak = { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
  game._starDetonateCombo = 0;
  game._starDetonateComboTimer = 0;
  game._lootCombo = 0;
  game._lootComboTimer = 0;
  game._lastLootDropTickSim = -1;
  if (Array.isArray(game.soundWaves)) game.soundWaves.length = 0;
  if (Array.isArray(game.scavengeMod?.soundWaves)) game.scavengeMod.soundWaves.length = 0;

  // 5. 内部层级/刷怪/商队/自然再生时间戳与模拟时钟
  game._lastTelegraphStamp = -1;
  game._telegraphLayer = game.activeLayer || 'surface';
  game._footprintsLayer = game.activeLayer || 'surface';
  game._merchantLastTick = -1;
  game._cavernBossChecked = false;
  game._lastNatureRegrowDay = null;
  game.simElapsed = 0;

  // 6. 按键与鼠标按住状态归零（防跨槽位卡方向键/卡蓄力）
  if (game.keys && typeof game.keys === 'object') {
    for (const k of Object.keys(game.keys)) {
      game.keys[k] = false;
    }
  }
  if (game.mouse && typeof game.mouse === 'object') {
    game.mouse.down = false;
    game.mouse.rightDown = false;
  }

  // 7. 玩家本体瞬态冷却、冲刺惯性、攻击输入缓冲与临时状态
  const p = game.player;
  if (p && typeof p === 'object') {
    p.atkCd = 0;
    p.dashCd = 0;
    p.dashTimer = 0;
    p.dashDuration = 0;
    p.dashVx = 0;
    p.dashVy = 0;
    p.dashStartX = null;
    p.dashStartY = null;
    p.dashInvuln = 0;
    p.dashTrail = [];
    p._dashTrailAccum = 0;
    p._dashTrailIdx = 0;
    p.attackBuffer = 0;
    p.attackBufferX = null;
    p.attackBufferY = null;
    p.attackBufferSlot = null;
    p.attackBufferItemId = null;
    p.attackBufferWeapon = null;
    p.scrollCd = 0;
    p.beastSkillCd = 0;
    p.invuln = 0;
    p.hitFlash = 0;
    p.actionAnim = null;
    p.comboCount = 0;
    p.comboTimer = 0;
    p.comboStreakCount = 0;
    p.comboAuraTier = 0;
    p._frostRingHitCount = 0;
    p.downed = false;
    p.downedTimer = 0;
    p.downedMaxTimer = 25;
    p.reviveProgress = 0;
    p.kbVx = 0;
    p.kbVy = 0;
    p._oathSwordCd = 0;
    p._oathResonancePulseCd = 0;
    p._frostNovaCd = 0;
    p._starShieldCd = 0;
    p._ruinWakeCd = 0;
    p._lastFormFloatAt = 0;
    p.droneCd = 0;
    p.shield = 0;
    p.shieldTimer = 0;
    p.speedBuffTimer = 0;
    p.speedBuffMult = 1;
    p.swiftWindTimer = 0;
    p.stealth = false;
    p._shiftStealth = false;
    p.darkTimer = 0;
    p.inDarkness = false;
    p.warmByFire = false;
    p.underMountainRoof = false;
    p.seatedAtPalace = false;
    p.palaceSeatPos = null;
    p._fpStride = 0;
  }

  return { ok: true };
}

export function playerQiDash(game, worldX, worldY) {
  const p = game.player;
  if (!p || p.downed || p.dashCd > 0 || p.qi < 10 || (p.dashTimer || 0) > 0) return false;
  p.seatedAtPalace = false;
  const stats = getPlayerStats(game);
  const bMods = stats.blessingMods || getSafeExpeditionBlessingMods(game);
  const ngDashCd = stats.ngMods?.active ? (stats.ngMods.dashCdMult || stats.ngMods.cdMult || 1.0) : 1.0;
  // v3.1/v3.2 爽利无敌帧闪避翻滚：0.85s 短冷却（受狂风疾步加速）+ 0.36s 无敌帧 + player.dashTrail 残影队列！
  p.dashCd = Math.max(0.30, 0.85 * ngDashCd * (bMods.dashCdMult || 1.0) * stats.dashCdMult);
  p.qi -= 10;
  const angle = Math.atan2(worldY - p.y, worldX - p.x);
  p.facing = angle;
  p.invuln = Math.max(p.invuln || 0, 0.36);
  p.dashInvuln = 0.36;
  Duel.beginDash(game);
  const dashAffixSnap = Array.from(stats.affixState?.activeAffixes || []);
  const startDashX = p.x, startDashY = p.y;

  //  肉鸽赐福【闪避留雷 dash_mine】：闪避起手于原地布设高爆灵能地雷，敌人踏入或超时即爆！
  if (bMods.dashMine > 0) {
    if (!Array.isArray(game.dashMines)) game.dashMines = [];
    game.dashMines.push({
      id: nextId('dm'),
      x: startDashX,
      y: startDashY,
      layer: game.activeLayer || 'surface',
      radius: 118,
      triggerRadius: 50,
      dmg: Math.max(48, Math.round(stats.dmg * 1.85 * (1 + (bMods.dashMine - 1) * 0.25))),
      armTimer: 0.25,
      life: 7.5,
      maxLife: 7.5,
      armed: false,
      color: '#f59e0b',
    });
    while (game.dashMines.length > 12) game.dashMines.shift();
    game.spawnFloat?.(startDashX, startDashY - 16, '高爆灵雷', '#fb923c');
  }

  // 120ms 顺滑连续惯性冲刺（950 px/s × 0.12s ≈ 114px，兼容雷鹰疾羽 +30% 疾冲距离与双腿完好度！）
  const DASH_DURATION = 0.12;
  const DASH_SPEED = Math.round(950 * (stats.anatomyMods?.dashDistMult || 1.0));
  p.dashTimer = DASH_DURATION;
  if (carries(game,6)) game._dipperEcho = 2;
  p.dashDuration = DASH_DURATION;
  p.dashVx = Math.cos(angle) * DASH_SPEED;
  p.dashVy = Math.sin(angle) * DASH_SPEED;
  p.dashStartX = startDashX;
  p.dashStartY = startDashY;
  p._dashTrailAccum = 0;
  p._dashTrailIdx = 0;

  if (!Array.isArray(game.afterimages)) game.afterimages = [];
  if (!Array.isArray(p.dashTrail)) p.dashTrail = [];
  // 起手瞬间即留第一道青金灵影 + 踏步扬尘，冲刺途中持续补齐流畅拖尾！
  const firstTrail = {
    x: p.x,
    y: p.y,
    facing: p.facing,
    mountId: p.mountId || null,
    life: 0.28,
    maxLife: 0.38,
    color: '#38f9d7',
  };
  game.afterimages.push(firstTrail);
  p.dashTrail.push({ ...firstTrail });
  while (p.dashTrail.length > 10) p.dashTrail.shift();
  game.spawnParticles?.(p.x - Math.cos(angle) * 8, p.y + 9, '#cbd5e1', 7, { gravity: 160, vyBias: -48, size: 2 });
  game.audio?.play?.('dash_whoosh');
  // v3.3.1 猛然冲刺惊起附近野生和平灵兽！
  alertNearbyPeacefulBeasts(game, p.x, p.y, 40, 'dash');

  // 释放三道环形剑气（万剑归宗【myriad_swords】额外释放 2 道剑气，共 5 道！）
  const hasMyriad = hasDaoSkillFlag(p, 'myriad_swords');
  const kSpan = hasMyriad ? 2 : 1;
  const stepAngle = hasMyriad ? 0.22 : 0.28;
  for (let k = -kSpan; k <= kSpan; k++) {
    const a = angle + k * stepAngle;
    game.projectiles.push({
      from: 'player',
      x: p.x, y: p.y,
      vx: Math.cos(a) * 420,
      vy: Math.sin(a) * 420,
      dmg: Math.round(stats.dmg * 1.1),
      affixSnap: dashAffixSnap,
      pierce: 2,
      life: 0.55,
      color: hasMyriad && Math.abs(k) === 2 ? '#e9c46a' : '#38f9d7',
      kind: 'sword',
    });
  }

  // 战+气 元素连招【剑雨回斩】：释放青冥剑雨诀后 4.5 秒（模拟时钟，暂停绝不吞连招！）内冲刺，自动召回 6 道青冥剑影二次穿透斩击！
  const simNow = (typeof game.simElapsed === 'number') ? game.simElapsed : (game.elapsed || 0);
  const rainWindowOk = (game.swordRainWindow || 0) > 0
    || (typeof game.lastSwordRainAt === 'number' && (simNow - game.lastSwordRainAt) >= 0 && (simNow - game.lastSwordRainAt) <= 4.5);
  if (rainWindowOk && !game._swordRecallUsedForCast &&
      (!game._swordRainLayer || game._swordRainLayer===(game.activeLayer||'surface'))) {
    game._swordRecallUsedForCast = true;
    game.swordRainWindow = 0;
    const ocComboMult = (game.overclockTimer || 0) > 0 ? 1.50 : 1.0;
    const recallDmg = Math.round((56 + (p.realm || 0) * 18) * ocComboMult);
    const destX = startDashX + Math.cos(angle) * 110;
    const destY = startDashY + Math.sin(angle) * 110;
    for (let s = 0; s < 6; s++) {
      const ringA = angle + ((s - 2.5) * 0.52);
      const sx = destX + Math.cos(ringA) * 135;
      const sy = destY + Math.sin(ringA) * 135;
      const aimBack = Math.atan2(startDashY - sy, startDashX - sx);
      game.projectiles.push({
        from: 'player',
        x: sx, y: sy,
        vx: Math.cos(aimBack) * 580,
        vy: Math.sin(aimBack) * 580,
        dmg: recallDmg,
        scripture:'scroll_sword_rain',scrollLayer:game.activeLayer||'surface',
        affixSnap: dashAffixSnap,
        pierce: 6,
        siegeMult: 1.4,
        life: 0.65,
        color: '#38f9d7',
        kind: 'sword',
      });
    }
    game.audio?.play?.('combo_detonate');
    game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: 120, life: 0.42, maxLife: 0.42, color: '#38f9d7' });
    game.spawnFloat?.(p.x, p.y - 34, '剑雨回斩！', '#38f9d7');
  }
  game.spawnParticles(p.x, p.y, '#38f9d7', 10);
  return true;
}

// 山海灵兽专属主动绝技 (Q 键触发！)
export function triggerBeastSkill(game) {
  const p = game.player;
  const world = game.getCurrentWorld();
  const enemies = game.getCurrentEnemies();

  // 优先取当前骑乘的灵兽，其次取身边最近的一只驯服灵兽
  let beast = p.mountId ? game.beasts.find(b => b.id === p.mountId && b.tamed && b.hp > 0) : null;
  if (!beast) {
    let bestD = Infinity;
    for (const b of game.beasts) {
      if (!b.tamed || b.hp <= 0 || BEAST_SPECIES[b.speciesId]?.penAnimal) continue;
      const d = Math.hypot(b.x - p.x, b.y - p.y);
      if (d < bestD) { bestD = d; beast = b; }
    }
  }
  if (!beast) {
    game.toast('尚未拥有驯服灵兽！靠近野生灵兽按 F 喂食或射麻醉镖驯服后，按 Q 施展灵兽绝技！', 'warn');
    return false;
  }

  if ((p.beastSkillCd || 0) > 0) {
    game.toast(`灵兽绝技冷却中 (${p.beastSkillCd.toFixed(1)}秒)`, 'warn');
    return false;
  }
  if (p.qi < 15) {
    game.toast('灵气不足（施展灵兽绝技需 15 点灵气）！', 'warn');
    return false;
  }

  p.qi -= 15;
  const stats = getPlayerStats(game);
  const sp = BEAST_SPECIES[beast.speciesId] || BEAST_SPECIES.spirit_stag;
  const aimAngle = (game.mouse && typeof game.mouse.worldX === 'number')
    ? Math.atan2(game.mouse.worldY - p.y, game.mouse.worldX - p.x)
    : (p.facing || 0);
  p.facing = aimAngle;

  const ocBeastMult = (game.overclockTimer || 0) > 0 ? 1.40 : 1.0;
  const techMult = (game.hasTech('beast_taming') ? 1.25 : 1.0) * (game.hasPolicy('martial_dao') ? 1.25 : 1.0) * ocBeastMult;
  const baseDmg = Math.round((beast.dmg + stats.realm.dmgBonus * 0.7) * techMult);
  const beastAffixSnap = Array.from(stats.affixState?.activeAffixes || []);
  const ox = p.mountId === beast.id ? p.x : beast.x;
  const oy = p.mountId === beast.id ? p.y : beast.y;

  if (beast.speciesId === 'thunder_tiger') {
    // 雷霆白虎：奔雷突袭 AOE（可触发 火+雷 雷火爆燃 与 气+雷 雷霆护盾！）
    p.beastSkillCd = 6.0;
    triggerThunderShieldCombo(game);
    const startX = ox, startY = oy;
    p.invuln = Math.max(p.invuln, 0.45);
    const mover = p.mountId === beast.id ? p : beast;
    for (let i = 0; i < 8; i++) {
      moveEntity(world, mover, Math.cos(aimAngle) * 18, Math.sin(aimAngle) * 18, false);
    }
    if (p.mountId === beast.id) { beast.x = p.x; beast.y = p.y; }
    const lx = mover.x, ly = mover.y;
    const hitDmg = Math.round(baseDmg * 2.2);
    game.effects.push({ type: 'lightning', x1: startX, y1: startY, x2: lx, y2: ly, life: 0.28, color: '#facc15' });
    game.effects.push({ type: 'shockwave', x: lx, y: ly, radius: 155, life: 0.45, maxLife: 0.45, color: '#facc15' });
    for (const en of enemies) {
      if (en.hp > 0 && Math.hypot(en.x - lx, en.y - ly) <= 155) {
        const wasBurning = (en.burnTimer || 0) > 0;
        damageEnemy(game, en, hitDmg, '#facc15', lx, ly, { fromPlayer: true, isHeavy: true, affixSnap: beastAffixSnap });
        if (wasBurning) triggerFireLightningCombo(game, en, hitDmg);
        en.slowTimer = Math.max(en.slowTimer, 1.8);
        game.effects.push({ type: 'lightning', x1: lx, y1: ly, x2: en.x, y2: en.y, life: 0.24, color: '#38bdf8' });
      }
    }
    game.spawnParticles(lx, ly, '#facc15', 20);
    game.audio.play('dash');
    game.toast(`【${sp.name}·雷霆奔袭】电闪突进并降下范围雷暴！`, 'good');
  } else if (beast.speciesId === 'azure_phoenix') {
    // 青鸾灵鹤：罡风裂空波
    p.beastSkillCd = 5.5;
    const waveDmg = Math.round(baseDmg * 1.45);
    for (let k = -3; k <= 3; k++) {
      const a = aimAngle + k * 0.2;
      game.projectiles.push({
        from: 'player',
        x: ox, y: oy,
        vx: Math.cos(a) * 480,
        vy: Math.sin(a) * 480,
        dmg: waveDmg,
        affixSnap: beastAffixSnap,
        pierce: 4,
        life: 0.72,
        color: '#38f9d7',
        kind: 'sword',
      });
    }
    for (const en of enemies) {
      if (en.hp > 0) {
        const d = Math.hypot(en.x - ox, en.y - oy);
        if (d < 165) {
          const pushAng = Math.atan2(en.y - oy, en.x - ox);
          moveEntity(world, en, Math.cos(pushAng) * 48, Math.sin(pushAng) * 48, false, true);
        }
      }
    }
    p.bleeding = 0;
    game.effects.push({ type: 'shockwave', x: ox, y: oy, radius: 165, life: 0.42, maxLife: 0.42, color: '#38f9d7' });
    game.spawnParticles(ox, oy, '#38f9d7', 18);
    game.audio.play('magic');
    game.toast(`【${sp.name}·青鸾罡风波】七道翡翠风刃席卷战场！`, 'good');
  } else if (beast.speciesId === 'xuanwu') {
    // 玄武岩龟：不动堡垒护盾 + 震地猛击
    p.beastSkillCd = 8.0;
    p.shield = Math.min(200, (p.shield || 0) + 100);
    p.shieldTimer = 8.5;
    p.invuln = Math.max(p.invuln, 0.7);
    const slamDmg = Math.round(baseDmg * 2.0);
    for (const en of enemies) {
      if (en.hp > 0) {
        const d = Math.hypot(en.x - ox, en.y - oy);
        if (d <= 180) {
          damageEnemy(game, en, slamDmg, '#5fa886');
          en.slowTimer = Math.max(en.slowTimer, 3.0);
          const ang = Math.atan2(en.y - oy, en.x - ox);
          moveEntity(world, en, Math.cos(ang) * 46, Math.sin(ang) * 46, false, true);
        }
      }
    }
    for (const d of game.disciples) {
      if (isDiscipleActiveOnLayer(game, d) && Math.hypot(d.x - ox, d.y - oy) <= 180) {
        d.hp = Math.min(d.maxHp, d.hp + 25);
      }
    }
    game.effects.push({ type: 'shockwave', x: ox, y: oy, radius: 180, life: 0.5, maxLife: 0.5, color: '#5fa886' });
    game.spawnParticles(ox, oy, '#5fa886', 22);
    game.spawnFloat(p.x, p.y - 26, '+100 玄武护盾', '#5fa886');
    game.audio.play('gong');
    game.toast(`【${sp.name}·玄武堡垒震击】获得 100 护盾并震退群敌！`, 'good');
  } else if (beast.speciesId === 'spirit_stag') {
    // 九色灵鹿：自然回春甘露 + 踏风加速
    p.beastSkillCd = 7.0;
    const healAmt = Math.round(p.maxHp * 0.35);
    p.hp = Math.min(p.maxHp, p.hp + healAmt);
    p.sanity = Math.min(100, p.sanity + 28);
    p.bleeding = 0;
    p.speedBuffTimer = 7.0;
    p.speedBuffMult = 1.4;
    for (const d of game.disciples) {
      if (isDiscipleActiveOnLayer(game, d) && Math.hypot(d.x - ox, d.y - oy) <= 280) {
        d.hp = Math.min(d.maxHp, d.hp + 45);
        d.mood = Math.min(100, d.mood + 12);
      }
    }
    for (const b of game.beasts) {
      if (b.tamed && b.hp > 0 && (game.activeLayer !== 'siege' || isSiegeParticipant(game, b)) &&
          Math.hypot(b.x - ox, b.y - oy) <= 280) {
        b.hp = Math.min(b.maxHp, b.hp + 55);
      }
    }
    game.effects.push({ type: 'shockwave', x: ox, y: oy, radius: 170, life: 0.55, maxLife: 0.55, color: '#69db7c' });
    game.spawnParticles(ox, oy, '#7ee8fa', 22);
    game.spawnFloat(p.x, p.y - 26, `+${healAmt} 气血 · 疾风加速`, '#69db7c');
    game.audio.play('harvest');
    game.toast(`【${sp.name}·甘露回春】恢复全员气血道心，移速提升 40%！`, 'good');
  } else if (beast.speciesId === 'armored_ox') {
    // 玄铁蛮牛：裂地眩晕震波
    p.beastSkillCd = 6.5;
    const quakeDmg = Math.round(baseDmg * 1.9);
    for (const en of enemies) {
      if (en.hp > 0 && Math.hypot(en.x - ox, en.y - oy) <= 195) {
        damageEnemy(game, en, quakeDmg, '#cbd5e1');
        en.stunTimer = Math.max(en.stunTimer || 0, en.isBoss ? 1.6 : 3.2);
        game.spawnFloat(en.x, en.y - 22, '眩晕!', '#facc15');
      }
    }
    if (game.activeLayer === 'siege') {
      const hitAnchors = new Set();
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        damageHostileBuildingNear(game, ox + Math.cos(ang) * 48, oy + Math.sin(ang) * 48, 90, hitAnchors);
      }
    }
    game.effects.push({ type: 'shockwave', x: ox, y: oy, radius: 195, life: 0.5, maxLife: 0.5, color: '#cbd5e1' });
    game.spawnParticles(ox, oy, '#cbd5e1', 24);
    game.audio.play('hit');
    game.toast(`【${sp.name}·撼地震波】震晕大范围敌军！`, 'good');
  } else {
    // 机甲麒麟 (mecha_qilin)：三联量子等离子光束
    p.beastSkillCd = 5.5;
    const beamDmg = Math.round(baseDmg * 1.85);
    const beamRange = 390;
    for (const offset of [-0.18, 0, 0.18]) {
      const a = aimAngle + offset;
      const ex = ox + Math.cos(a) * beamRange;
      const ey = oy + Math.sin(a) * beamRange;
      game.effects.push({ type: 'lightning', x1: ox, y1: oy, x2: ex, y2: ey, life: 0.34, color: offset === 0 ? '#38f9d7' : '#e9c46a' });
      game.projectiles.push({
        from: 'player',
        x: ox, y: oy,
        vx: Math.cos(a) * 680,
        vy: Math.sin(a) * 680,
        dmg: beamDmg,
        affixSnap: beastAffixSnap,
        pierce: 6,
        life: 0.6,
        color: offset === 0 ? '#38f9d7' : '#e9c46a',
        kind: 'sword',
      });
      // 光束路径即时灼烧穿透伤害
      for (const en of enemies) {
        if (en.hp <= 0) continue;
        const rx = en.x - ox, ry = en.y - oy;
        const proj = rx * Math.cos(a) + ry * Math.sin(a);
        if (proj > 0 && proj <= beamRange) {
          const perp = Math.abs(rx * Math.sin(a) - ry * Math.cos(a));
          if (perp <= (en.isBoss ? 34 : 24)) {
            damageEnemy(game, en, Math.round(beamDmg * 0.7), '#e9c46a');
            en.burnTimer = Math.max(en.burnTimer, 4.0);
          }
        }
      }
    }
    game.effects.push({ type: 'shockwave', x: ox, y: oy, radius: 130, life: 0.4, maxLife: 0.4, color: '#e9c46a' });
    game.spawnParticles(ox, oy, '#e9c46a', 24);
    game.audio.play('gong');
    game.toast(`【${sp.name}·三联等离子光束】毁灭激光贯穿战场！`, 'good');
  }

  return true;
}

export function fireTranqDart(game, worldX, worldY) {
  const p = game.player;
  if (!CoreOverhaul.consumeFieldUnits(game, 'tranq_dart', 1)) {
    game.toast('没有【镇魂麻醉镖】！可在装备炼丹制作（用于击晕猛兽灵兽），温和灵兽可轻步靠近按 F 投喂驯服', 'warn');
    return;
  }
  const angle = Math.atan2(worldY - p.y, worldX - p.x);
  const torporPower = game.hasTech('beast_taming') ? 52 : 38;
  game.audio.play('gun');
  game.projectiles.push({
    from: 'tranq',
    x: p.x, y: p.y,
    vx: Math.cos(angle) * 440,
    vy: Math.sin(angle) * 440,
    dmg: 0,
    torporPower,
    tamePower: torporPower,
    life: 0.75,
    color: '#c084fc',
    kind: 'tranq',
  });
}

export function triggerBreakthrough(game) {
  const p = game.player;
  const cur = REALMS[p.realm];
  if (!cur || p.realm >= REALMS.length - 1) return false;
  const ev = CoreOverhaul.evaluateBreakthroughRequirements(game);
  if (!ev.ok) {
    game.toast(`破境未就绪：${ev.missingText}`, 'warn');
    return false;
  }
  if (!CoreOverhaul.consumeBreakthroughItems(game, ev)) {
    game.toast('破境灵材不足，本次未突破！', 'warn');
    return false;
  }
  p.cult = Math.min(Math.floor(ev.reqCult * .05), Math.max(0, p.cult - ev.reqCult));
  p.realm += 1;
  p.daoPoints = (p.daoPoints || 0) + 1;
  const next = REALMS[p.realm];
  const stats = getPlayerStats(game);
  p.maxHp = stats.maxHp;
  p.hp = p.maxHp;
  p.maxQi = stats.maxQi;
  p.qi = p.maxQi;
  p.sanity = 100;
  game.stats.breakthroughs += 1;
  game.audio.play('gong');
  game.effects.push({ type: 'lightning', x1: p.x, y1: p.y - 260, x2: p.x, y2: p.y, life: 0.65, color: '#e9c46a' });
  game.effects.push({ type: 'shockwave', x: p.x, y: p.y, radius: 150, life: 0.5, maxLife: 0.5, color: '#e9c46a' });
  game.spawnParticles(p.x, p.y, '#e9c46a', 28);
  const evo = LivingWorld.REALM_LEFT_CLICK_EVOLUTIONS?.[p.realm] || null;
  const evoMsg = evo ? ` 左键觉醒【${evo.name}】！` : '';
  const privMsg = ev.unlockPrivilege ? ` ${ev.unlockPrivilege}` : '';
  game.toast(`天劫降临！突破至【${next.name}】！${evoMsg}${privMsg}`, 'good');
  game.addLog(`九霄惊雷劈落，掌门以灵丹道核证道【${next.name}】！${privMsg}`, 'gold');
  return true;
}

function gainDiscipleXp(game, d, amount) {
  return grantDiscipleXp(d, amount, game, 'duty');
}

function isAllyReinforcement(d) {
  return !!(d && !isPermanentDisciple(d));
}

function isSiegeParticipant(game, unit) {
  if (!unit || unit.dead || unit.hp <= 0 || unit.away || unit.onExpedition ||
      (unit.layer && unit.layer !== 'siege')) return false;
  if (unit.siegeDeployed === false || unit._siegeDeployed === false) return false;
  const roster = game.worlds?.siege?.returnUnits;
  if (roster) {
    if (roster.has(unit)) return true;
    // 双保险：攻城战中场部署的攻城器械（冲车/火炮）或显式标记 siegeDeployed 的单位直接放行参战
    return unit.layer === 'siege' && Boolean(
      unit.isSiegeEngine || unit.unitClass === 'siege_ram' || unit.unitClass === 'siege_cannon' || unit.siegeDeployed === true
    );
  }
  return !isAllyReinforcement(unit) && !!(unit.tamed || unit.role === 'soldier' || unit.drafted ||
    unit.isSiegeEngine || unit.unitClass === 'siege_ram' || unit.unitClass === 'siege_cannon');
}

export function isDiscipleActiveOnLayer(game, d) {
  if (!d || d.dead || d.hp <= 0 || d.away || d.onExpedition) return false;
  const layer = game?.activeLayer || 'surface';
  if (layer === 'siege') return isSiegeParticipant(game, d);
  if (d.layer && d.layer !== layer) return false;
  return layer === 'surface' || !isAllyReinforcement(d);
}

function pruneExpiredAllyReinforcements(game) {
  if (typeof cleanupAllyReinforcements === 'function') {
    return cleanupAllyReinforcements(game, { expiredOnly: true });
  }
  return 0;
}

export function updateMerchants(game, dt) {
  if (game.activeLayer !== 'surface') return;
  const world = game.worlds?.surface;
  if (!world) return;
  // 兼容读档或外部初始化，确保青云游商始终存在
  if (!Array.isArray(game.merchants)) {
    game.merchants = [
      createMerchant(world.spawnX * TILE_SIZE + 124, world.spawnY * TILE_SIZE + 28, '青云游商·沈万山'),
    ];
  }
  if (game._merchantLastTick === game.elapsed) return;
  game._merchantLastTick = game.elapsed;

  const p = game.player;
  for (const m of game.merchants) {
    // 玩家走近时驻足面朝玩家，方便按 F 交谈交易
    const distP = Math.hypot(p.x - m.x, p.y - m.y);
    if (distP < 78) {
      m.vx = 0;
      m.vy = 0;
      m.facing = Math.atan2(p.y - m.y, p.x - m.x);
      continue;
    }

    m.wanderTimer -= dt;
    if (m.wanderTimer <= 0) {
      m.wanderTimer = 2.2 + Math.random() * 3.0;
      const distHome = Math.hypot(m.homeX - m.x, m.homeY - m.y);
      if (distHome > 96) {
        const ang = Math.atan2(m.homeY - m.y, m.homeX - m.x);
        m.vx = Math.cos(ang) * m.speed;
        m.vy = Math.sin(ang) * m.speed;
      } else if (Math.random() < 0.4) {
        m.vx = 0;
        m.vy = 0;
      } else {
        const ang = Math.random() * Math.PI * 2;
        m.vx = Math.cos(ang) * m.speed * 0.7;
        m.vy = Math.sin(ang) * m.speed * 0.7;
      }
    }
    if (m.vx || m.vy) {
      m.facing = Math.atan2(m.vy, m.vx);
      const startX=m.x,startY=m.y;
      moveEntity(world, m, m.vx * dt, m.vy * dt, false);
      if (dt>0 && Math.hypot(startX-m.x,startY-m.y)<dt) {
        m.vx=m.vy=0;
        m.wanderTimer=Math.min(m.wanderTimer,.75);
      }
    }
  }
}

export function interactMerchant(game, merchant = null) {
  const m = merchant || (game.merchants && game.merchants[0]);
  if (!m) return false;
  const greetings = m.greetings || ['掌门安好！今日青云灵市物价波动极大，快来看看稀罕货吧！'];
  const msg = greetings[(m.greetingIdx || 0) % greetings.length];
  m.greetingIdx = ((m.greetingIdx || 0) + 1) % greetings.length;
  game.audio?.play?.('coin');
  game.spawnFloat(m.x, m.y - 24, '欢迎惠顾！', '#e9c46a');
  // 轻度提升沈万山羁绊好感（零循环依赖，与 strategy.js 共享 game.stats.bonds）
  if (game.stats) {
    game.stats.bonds = game.stats.bonds || {};
    const sb = game.stats.bonds.shen_wanshan || (game.stats.bonds.shen_wanshan = { affinity: 15, readTiers: [], claimedTiers: [] });
    sb.affinity = Math.min(100, (sb.affinity || 0) + 2);
  }

  if (typeof document !== 'undefined' && typeof openNpcDialogue === 'function') {
    const marketOpen = game.tutorialDone !== false || (Array.isArray(game.unlockedSystems) && game.unlockedSystems.includes('market'));
    const rumors = [
      '东侧旧世废墟藏着不少遗珍与古今残卷，按住 Shift 潜行过去，魔尸轻易察觉不到你的动静！',
      '北面灵桃古树下常有一位太虚仙子驻足，东边高铁残桥也有位奇才女工匠，掌门有空不妨前去拜访！',
      '给八卦自动灵泉接通灵能电网后，灵田不光长得飞快，收获时还会直灌修为与灵气呢！',
      '自家工坊与装配机量产【制式玄铁军备】与【破城火炮套件】后，就能组建破城冲车军团强攻封闭要塞啦！',
    ];
    const rumor = rumors[(m.greetingIdx + (game.day || 1)) % rumors.length];
    openNpcDialogue(game, {
      portraitKey: 'shen_wanshan',
      character:m,
      name: m.name || '青云游商·沈万山',
      title: '九州行商大掌柜',
      sealText: '青云商行',
      text: msg,
      choices: [
        {
          label: marketOpen ? '进入青云灵市交易' : '看看摊位（完成初辟灵田后全面开市）',
          style: 'gold',
          onClick: (g) => {
            if (marketOpen) {
              g.ui?.openModal?.('market');
            } else {
              openNpcDialogue(g, {
                portraitKey: 'shen_wanshan',
                character:m,
                name: m.name || '青云游商·沈万山',
                title: '九州行商大掌柜',
                sealText: '青云商行',
                text: '哈哈，掌门莫急！先在广场南侧的湿润灵田种下 3 块灵稻，老朽这就把青云灵市的大招牌支起来！',
              });
            }
          },
        },
        {
          label: '闲聊打听行情',
          style: 'primary',
          onClick: (g) => {
            openNpcDialogue(g, {
              portraitKey: 'shen_wanshan',
              name: m.name || '青云游商·沈万山',
              title: '九州行商大掌柜',
              sealText: '青云商行',
              text: rumor,
              choices: marketOpen
                ? [{ label: '顺道进入青云灵市', style: 'gold', onClick: (gg) => gg.ui?.openModal?.('market') }, { label: '多谢掌柜告知', style: 'ghost' }]
                : [{ label: '多谢掌柜告知', style: 'ghost' }],
            });
          },
        },
        { label: '暂且告辞', style: 'ghost' },
      ],
    });
    return true;
  }

  game.toast(`${m.name}：「${msg}」`, 'good');
  if (game.ui?.openModal) {
    game.ui.openModal('market');
  }
  return true;
}

// 门人赠礼系统：提升好感 (0..100) 与心情，好感首次达 60 赠予秘传修仙功法卷轴！
export function giftDisciple(game, discipleOrId, itemId) {
  const d = typeof discipleOrId === 'string'
    ? game.disciples.find(x => x.id === discipleOrId)
    : discipleOrId;
  if (!d || d.hp <= 0) return { ok: false, reason: '找不到该门人' };
  if (!itemId || (game.inv[itemId] || 0) < 1) {
    game.toast('库存中没有该礼物！', 'warn');
    return { ok: false, reason: '库存不足' };
  }

  game.inv[itemId] -= 1;
  const itemDef = CFG.ITEMS?.[itemId] || {};
  const highTier = ['peach_elixir', 'star_tea', 'dragon_pill', 'pill_nine_turn', 'pill_foundation', 'peach_fruit', 'star_flower', 'spirit_wine'].includes(itemId);
  const midTier = ['spirit_meal', 'lingzhi', 'fish', 'pill_qi', 'cyber_noodles', 'iced_americano_qi', 'bloodginseng', 'icelotus'].includes(itemId);
  const gain = highTier ? 22 : (midTier ? 14 : 8);

  d.affinity = Math.min(100, (d.affinity ?? 20) + gain);
  d.mood = Math.min(100, (d.mood ?? 80) + (highTier ? 14 : 9));
  d.bubble = { text: highTier ? '太珍贵了！多谢掌门厚爱！' : '多谢掌门赏赐！', timer: 3.8 };
  game.audio?.play?.('harvest');
  if (game.activeLayer === 'surface') {
    game.spawnParticles(d.x, d.y - 10, '#ff6b9d', 8, { gravity: -40, vyBias: -45, flutter: true });
    game.spawnFloat(d.x, d.y - 24, `好感 +${gain} (${d.affinity})`, '#ff6b9d');
  }

  let scrollReward = null;
  if (d.affinity >= 60 && !d.giftedScroll) {
    d.giftedScroll = true;
    const pool = ['scroll_sword_rain', 'scroll_heal_array', 'scroll_lightning', 'scroll_fireball'];
    scrollReward = pool.find(id => !(game.inv[id] > 0)) || pool[Math.floor(Math.random() * pool.length)];
    const scDef = CFG.SKILL_SCROLLS?.[scrollReward] || FALLBACK_SKILL_SCROLLS[scrollReward];
    game.addItem(scrollReward, 1);
    game.audio?.play?.('gong');
    game.toast(`与【${d.name}】情谊深厚（好感 ${d.affinity}），回赠秘传卷轴【${scDef?.name || scrollReward}】！`, 'good');
    game.addLog(`【门人羁绊】${d.name} 感念掌门厚恩，献上私藏功法卷轴【${scDef?.name || scrollReward}】！`, 'gold');
  } else {
    game.toast(`向【${d.name}】赠送【${itemDef.name || itemId}】，好感 +${gain}（当前 ${d.affinity}/100）！`, 'good');
  }
  return { ok: true, affinity: d.affinity, gain, scrollReward };
}

// 册封宗门长老（唯一职位，赋予全宗门永久强力加成！）
export function appointElder(game, discipleOrId, titleId) {
  const d = typeof discipleOrId === 'string'
    ? game.disciples.find(x => x.id === discipleOrId)
    : discipleOrId;
  if (!d || d.hp <= 0) return false;
  if (!titleId) {
    d.elderTitle = null;
    game.toast(`已卸去【${d.name}】的长老职衔。`);
    return true;
  }
  const titles = CFG.ELDER_TITLES || FALLBACK_ELDER_TITLES;
  const tDef = titles[titleId];
  if (!tDef) return false;

  // 确保每一长老席位唯一
  for (const other of game.disciples) {
    if (other !== d && other.elderTitle === titleId) {
      other.elderTitle = null;
    }
  }
  d.elderTitle = titleId;
  d.mood = Math.min(100, (d.mood ?? 80) + 12);
  d.affinity = Math.min(100, (d.affinity ?? 20) + 10);
  d.bubble = { text: '谨遵掌门法旨！', timer: 4.0 };
  game.audio?.play?.('gong');
  if (game.activeLayer === 'surface') {
    game.spawnParticles(d.x, d.y - 10, '#e9c46a', 12);
    game.spawnFloat(d.x, d.y - 26, `${tDef.name}`, '#e9c46a');
  }
  game.toast(`册封【${d.name}】为【${tDef.name}】！${tDef.desc || ''}`, 'good');
  game.addLog(`宗门大典：掌门册封【${d.name}】担任【${tDef.name}】（${tDef.desc || '护佑宗门'}）！`, 'gold');
  return true;
}

// 开启地下古墓秘室金箱 (tomb_chest)：掉落珍稀功法卷轴、玄晶龙鳞、虚空结晶与大量灵币！
export function lootTombChest(game, tile) {
  if (isCavernChest(game,tile)) return operateCavernChest(game,tile);
  if (siteAt(game,tile)) return restoreAt(game,tile);
  if (game.activeLayer === 'siege' && game.worlds?.siege?.operation) return SiegeCampaign.openVault(game, tile);
  const b = tile?.building;
  if (!b || b.id !== 'tomb_chest' || b.looted) return false;
  const tier = b.tier || 1;
  const chamberName = b.chamberName || '上古地宫';
  const wx = tile.x * TILE_SIZE + 16;
  const wy = tile.y * TILE_SIZE + 16;

  b.looted = true;
  destroyBuilding(game, game.getCurrentWorld(), tile.x, tile.y);

  const credits = 140 + tier * 95;
  const spirits = 6 + tier * 5;
  const scales = tier >= 2 ? 2 : 1;
  const voids = tier >= 2 ? 2 : 1;
  game.addItem('credits', credits);
  game.addItem('spirit_stone', spirits);
  game.addItem('dragon_scale', scales);
  game.addItem('void_crystal', voids);

  const scrollPool = tier >= 3
    ? ['scroll_star_domain', 'scroll_meteor']
    : tier === 2
      ? ['scroll_lightning', 'scroll_heal_array']
      : ['scroll_sword_rain', 'scroll_fireball'];
  const scId = scrollPool[Math.floor(Math.random() * scrollPool.length)];
  const scDef = CFG.SKILL_SCROLLS?.[scId] || FALLBACK_SKILL_SCROLLS[scId];
  game.addItem(scId, 1);

  let daoTxt = '';
  if (tier >= 3) {
    game.player.daoPoints = (game.player.daoPoints || 0) + 1;
    daoTxt = ' · +1 道果点';
  }
  game.stats.ruinsLooted = (game.stats.ruinsLooted || 0) + 1;
  game.effects.push({ type: 'shockwave', x: wx, y: wy, radius: 110, life: 0.5, maxLife: 0.5, color: '#e9c46a' });
  game.spawnParticles(wx, wy, '#e9c46a', 20, { gravity: 180, vyBias: -100 });
  game.spawnFloat(wx, wy - 18, `${scDef?.name || '秘宝'} +${credits}币`, '#e9c46a');
  game.audio?.play?.('achievement');
  game.toast(`开启【${chamberName}·上古金箱】！获【${scDef?.name || scId}】、玄晶龙鳞×${scales}、虚空结晶×${voids}、${credits}灵币${daoTxt}！`, 'good');
  game.addLog(`地宫探秘：开启【${chamberName}】上古金箱，斩获【${scDef?.name || scId}】与稀有古宝！`, 'gold');
  return true;
}

// 同一地形版本共享破口判定，避免每个冲锋单位每帧遍历整张地图。
function fortressBreached(world) {
  if (world._breachVersion !== world._siegeTerrainVer || world._breached === undefined) {
    world._breached = SiegeOrders.hasPassableFortressBreach(world).breached;
    world._breachVersion = world._siegeTerrainVer;
  }
  return world._breached;
}

function stepDiscipleOrder(game, world, d, dt, enemies) {
  let order = d.activeOrder || d.siegeOrder || d.tacticalOrder;
  if (order && ((order.layer && order.layer !== game.activeLayer) ||
      (order.target?.layer && order.target.layer !== game.activeLayer) ||
      (order.automatic && game.squadOrder !== 'charge'))) {
    SiegeOrders.clearUnitOrders(d);
    d.tacticalOrder = null;
    order = null;
  }

  // 自动冲锋和旧版建筑目标也走相同的可达攻击格与弹药结算，跟随/固守不自动拆门。
  if (game.activeLayer === 'siege' && !d.draftOrder && !d.moveTarget &&
      (!order || (order.kind === 'charge' && !order.breachFirst))) {
    const focus = !order && resolveFocusBuildingTile(world, d.focusBuilding);
    let tile = focus;
    if (!tile && (order?.kind === 'charge' || game.squadOrder === 'charge')) {
      if (!fortressBreached(world)) {
        const gate = SiegeOrders.resolveSiegeBreachTarget(world);
        if (gate) tile = getTile(world, gate.tx, gate.ty, false);
      } else if (d.isSiegeEngine || !enemies.length || !findNearestEnemy(enemies, d.x, d.y, 220)) {
        tile = findHostileBuilding(world, d.x, d.y, ['enemy_barracks']);
      }
    }
    if (tile) {
      const result = SiegeOrders.issueOrder(game, {
        kind: 'attackBuilding', unitIds: [d.id], target: { layer: 'siege', tx: tile.x, ty: tile.y },
      });
      if (result.ok) {
        order = d.activeOrder;
        order.automatic = !focus;
      }
    }
  }
  if (!order) {
    d.atkCd = Math.max(0, (d.atkCd || 0) - dt);
    return false;
  }

  // 执行器以 activeOrder 为准，负责本帧唯一一次冷却递减。
  order.state ??= 'active';
  d.activeOrder = d.siegeOrder = order;
  d.tacticalOrder = d._draftTargetRef = d.draftTargetRef = null;
  const result = SiegeOrders.stepUnitSiegeOrder(game, world, d, dt, {
    onDamageBuilding(_world, tile, tx, ty, damage) {
      damageHostileBuildingTile(game, tile, damage);
      gainDiscipleXp(game, d, 6);
      return { destroyed: !tile.building };
    },
  });
  if (result.action === 'unreachable' && game.activeLayer === 'siege' && !fortressBreached(world)) {
    // 内侧军营或箭塔不可达时，记住最终目标，先打开外门。
    const gate = SiegeOrders.resolveSiegeBreachTarget(world);
    if (gate && (gate.tx !== order.target.tx || gate.ty !== order.target.ty)) {
      order.finalTarget = order.target;
      order.target = { layer: 'siege', targetType: 'building', tx: gate.tx, ty: gate.ty, buildingId: gate.id };
      d.focusBuilding = { tx: gate.tx, ty: gate.ty, id: gate.id };
      order.attackSpot = d.attackSpot = null;
    }
  } else if (result.targetDestroyed && order.finalTarget) {
    order.target = order.finalTarget;
    delete order.finalTarget;
    order.attackSpot = null;
    order.state = 'active';
    d.activeOrder = d.siegeOrder = order;
    d.focusBuilding = { tx: order.target.tx, ty: order.target.ty, id: order.target.buildingId };
  }
  return result.handled && !(result.action === 'holding_position' && order.kind === 'rally');
}

function attackDiscipleEnemy(game, d, enemy, ranged, dmg, siegeMult) {
  if (d.atkCd > 0) return;
  if (ranged && d.usesArmoryAmmo && !Armory.consumeUnitAmmo(game, d, d.ammoPerShot || 1).ok) {
    d.state = '弹药耗尽';
    return;
  }
  d.atkCd = d.reloadSec || (ranged ? 0.55 : 0.72);
  gainDiscipleXp(game, d, 5);
  const ang = Math.atan2(enemy.y - d.y, enemy.x - d.x);
  d.facing = ang;
  d.facingDir = CombatAnim.angleToCardinalDir(ang, d.facingDir || 'south');
  CombatAnim.triggerStrike(d, {
    angle: ang,
    dir: d.facingDir,
    weaponId: d.weapon || d.unitClass,
    weaponType: ranged ? 'ranged' : 'melee',
  });
  if (!ranged) {
    if (enemy.speciesId) {
      Ranching.damageWildBeast(game, enemy, dmg, d);
      CombatAnim.triggerHurt(enemy, { fromX: d.x, fromY: d.y, isCrit: false, isHeavy: false, isShielded: false });
    } else {
      damageEnemy(game, enemy, dmg, '#69db7c', d.x, d.y,{fromDefender:true});
    }
    return;
  }
  game.projectiles.push({
    from: 'ally', x: d.x, y: d.y, attacker: d,
    vx: Math.cos(ang) * 440, vy: Math.sin(ang) * 440,
    dmg, siegeMult, life: Math.max(0.75, (d.range || 0) / 440 + 0.05),
    color: d.unitClass === 'mecha_guard' ? '#38f9d7' : '#facc15',
    kind: d.unitClass === 'mecha_guard' ? 'sword' : 'bullet',
  });
}

// 宗门门人自主 AI（战斗 + 疗伤玉床 + 演武桩 + 自动施工 + 自动修缮 + 农耕 + 科研 + 采伐 + 气泡语录 + 等级成长 + 顿悟）
// 贴身优先，避免拿被墙挡住的敌人当靶子，让近旁的袭击者白打。
function residentThreat(world, enemies, d, reach) {
  let enemy = null, dist = reach;
  for (const en of enemies) {
    if (!en || !(en.hp > 0) || en._burrowed || en._riftDespawnPending || en.dropPodTimer > 0 ||
        en.moraleFleeTimer > 0 || en._safeZoneRetreatTimer > 0) continue;
    const range = Math.hypot(en.x - d.x, en.y - d.y);
    if (range > dist || (!en.aggro && range > 48)) continue;
    if (traceProjectileSegment(world, d.x, d.y, en.x, en.y).hit) continue;
    enemy = en;
    dist = range;
  }
  return enemy;
}

function mayRetreat(game, d) {
  return game.activeLayer === 'surface' && (d.role === 'worker' || d.role === 'soldier')
    && !d.drafted && !d.moveTarget && !d.holdPosition && !d.activeOrder && !d.siegeOrder && !d.tacticalOrder
    && !d.downed && !d.isSiegeEngine
    && !(d.role === 'soldier' && (game.squadOrder === 'hold' || game.squadOrder === 'charge'));
}

function evadeToShelter(game, world, d, enemy, step) {
  const baseX = (world.spawnX - 3.5) * TILE_SIZE, baseY = (world.spawnY + 3.5) * TILE_SIZE;
  const dist = Math.hypot(d.x - enemy.x, d.y - enemy.y);
  const away = Math.atan2(d.y - enemy.y, d.x - enemy.x);
  const home = Math.atan2(baseY - d.y, baseX - d.x);
  if (dist > 108 && Math.cos(home - away) > -0.3) {
    if (Math.hypot(baseX - d.x, baseY - d.y) > 40) stepToDuty(game, world, d, baseX, baseY, step);
    return;
  }
  // 敌人截住回营方向时侧移，不穿墙，也不为了回固定休整点迎面撞上追兵。
  let best = null, score = -Infinity;
  for (const turn of [0, 1, -1, 2, -2, 3, -3]) {
    const angle = away + turn * Math.PI / 6;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const rank = Math.cos(angle - home) + Math.cos(angle - away) * (dist < 45 ? 1.5 : 0.8);
    if (rank <= score) continue;
    const probe = Math.min(TILE_SIZE - 1, step + 14);
    const tx = Math.floor((d.x + dx * probe) / TILE_SIZE), ty = Math.floor((d.y + dy * probe) / TILE_SIZE);
    if (isTileBlocked(world, tx, ty, false, false, false)) continue;
    score = rank;
    best = { dx, dy };
  }
  if (best) moveEntity(world, d, best.dx * step, best.dy * step);
}

export function updateDisciples(game, dt) {
  if (!hasSimulationAuthority(game)) return;
  const world = game.getCurrentWorld();
  const isSiege = game.activeLayer === 'siege';
  const enemies = game.getCurrentEnemies();
  updateInfirmary(game, dt, settleFallen);

  // 同步更新地表友善【青云游商】巡游状态，并每日触发野外林木与灵草自然再生
  updateMerchants(game, dt);
  if (game.worlds?.surface && typeof game.day==='number') Forestry.advanceForest(game);

  // 计算房屋上限提升心情（使用 60FPS 建筑空间索引，零全图扫描！）
  let houseCap = 2;
  if (game.worlds.surface) {
    forEachBuildingTile(game.worlds.surface, (t) => {
      if (!t?.building || t.building.blueprint) return;
      if (t.building.id === 'bed_house') houseCap += 3;
      else if (t.building.id === 'sect_palace') houseCap += 4;
    });
  }
  const hasBedBonus = game.disciples.length <= houseCap;
  const isRaining = game.activeLayer === 'surface' && (game.weather?.rain || 0) > 0;
  const isNight = game.activeLayer === 'surface' && (game.timeOfDay < 5.5 || game.timeOfDay >= 19);
  pruneExpiredAllyReinforcements(game);
  const armyUp = getArmyUpgradeBonus(game);

  // 兼容旧档/脚本仅设 d.jobs.mine=false 时保留 chop 禁用态（须在 stepColonyNeedsAndMood 初始化 workPriorities 之前）
  for (const d of game.disciples || []) {
    if (d && !d.workPriorities && d.jobs && d.jobs.mine === false && d.jobs.chop === undefined) {
      d.jobs.chop = false;
    }
  }

  // v3.4.0 推进全体常驻门人四维需求、思绪、心情收敛、正面灵感(>=85)、停工散心(<=18)与征召目标校验
  const colonyStepSummary = (game.activeLayer === 'surface' && !game.paused)
    ? ColonyZones.stepColonyNeedsAndMood(game, dt)
    : null;

  const watch = SandboxFusion.getNightWatch(game);
  Kitchen.planShift(game,dt,watch);
  for (let dIdx = 0; dIdx < game.disciples.length; dIdx++) {
    const d = game.disciples[dIdx];
    if (d?._podLanding) continue;
    // 临时同盟援军严格仅在 surface 层活动，严禁跨层渗入洞穴/攻城/秘境！
    if (!isDiscipleActiveOnLayer(game, d)) continue;
    // 取货文字只属于当次搬运动作。上一趟结束后不能遮住等候仓位、用餐或新的分工。
    if (d.stateText==='拾取物资'||d.stateText==='捆扎物资'||d.stateText==='搬运归仓') delete d.stateText;
    const isPermDisciple = isPermanentDisciple(d);
    if (isPermDisciple) {
      ensureDiscipleLifeId(d);
      ColonyZones.ensureDisciplePriorities(d);
    }
    const inspMods = isPermDisciple
      ? ColonyZones.getDiscipleInspirationModifiers(d)
      : { active: false, craftSpeedMult: 1.0, combatDmgMult: 1.0, moveSpeedMult: 1.0 };
    d.level = d.level || 1;
    d.xp = d.xp || 0;
    const dFootTileEarly = getTile(world, Math.floor(d.x / TILE_SIZE), Math.floor(d.y / TILE_SIZE), false);
    const dRoomBonus = getDiscipleRoomBonuses(world, d.x, d.y);
    d.inBedroom = dRoomBonus.inBedroom;
    d.rainHat = isRaining && !dRoomBonus.dryInRain && !dFootTileEarly?.overheadMountain;
    const csMods = isPermDisciple ? ColonySim.getColonistModifiers(d) : { workSpeedMult: 1.0, moveMult: 1.0 };
    d.workTimer = Math.max(0, d.workTimer - dt * (csMods.workSpeedMult || 1.0));
    if (d.mealBreak!==undefined) {
      const left=Math.min(Number(d.mealBreak)||0,1.65)-dt;
      if (left>0) d.mealBreak=left;
      else delete d.mealBreak;
    }
    if (d.mentalBreak) {
      const attacker = isPermDisciple && mayRetreat(game, d) && residentThreat(world, enemies, d, 196);
      if (attacker) {
        d.state = '惊慌避敌';
        evadeToShelter(game, world, d, attacker, d.speed * dt);
        continue;
      }
      d.state = `崩溃·${d.mentalBreak.name}`;
      if (!d.bubble) d.bubble = { text: '心神烦乱，实在无心干活...', timer: 3.0 };
      const wanderAng = (game.elapsed * 0.7 + dIdx * 2.1) % (Math.PI * 2);
      const stepDist = 28 * dt;
      const nx = d.x + Math.cos(wanderAng) * stepDist;
      const ny = d.y + Math.sin(wanderAng) * stepDist;
      if (!isTileBlocked(world, Math.floor(nx / TILE_SIZE), Math.floor(ny / TILE_SIZE))) {
        d.x = nx;
        d.y = ny;
      }
      continue;
    }
    d.inspirationCd = Math.max(0, (d.inspirationCd || 0) - dt);
    d.aidFloatCd = Math.max(0, (d.aidFloatCd || 0) - dt);
    if (d.bubble) {
      if (typeof d.bubble === 'string') {
        d.bubble = { text: d.bubble, timer: Math.max(0.5, Number(d.bubbleTimer) || 4.0) };
        d.bubbleTimer = 0;
      } else if (typeof d.bubble === 'object') {
        if (!Number.isFinite(d.bubble.timer)) d.bubble.timer = 3.5;
        d.bubble.timer -= dt;
        if (d.bubble.timer <= 0) d.bubble = null;
      } else {
        d.bubble = null;
      }
    }
    d.bubbleCd = Math.max(0, (d.bubbleCd ?? 8) - dt);
    if (d.bubbleCd <= 0 && game.activeLayer === 'surface') {
      d.bubbleCd = 14 + Math.random() * 16;
      let line = null;
      if (d.hunger < 35) line = Math.random() < 0.5 ? '肚子咕咕叫了...' : '好想吃灵米仙膳！';
      else if (d.hp < d.maxHp * 0.40) line = '咳…伤势好重，快扶我去玉床…';
      else if (d.hp < d.maxHp * 0.65) line = '嘶…得去灵疗玉床歇歇';
      else if (typeof d.state === 'string' && d.state.startsWith('激战')) line = '看招！休伤我宗门！';
      else if (typeof d.state === 'string' && d.state.startsWith('搀扶')) line = Math.random() < 0.5 ? '坚持住！我扶你去疗伤！' : '同门别怕，有我在！';
      else if (d.state === '篝火夜话') {
        const fireLines = ['围炉夜话真暖和呀~', '烤灵米真香！', '靠着聚灵篝火，夜寒全消~', '今日宗门又壮大不少呢', '听游商说明日有好货！'];
        line = fireLines[Math.floor(Math.random() * fireLines.length)];
      } else if (d.state === '屋檐避雨') {
        line = Math.random() < 0.5 ? '下雨啦，在屋檐下躲会儿雨~' : '戴上斗笠也不怕灵雨淋湿！';
      } else if (isRaining && Math.random() < 0.45) {
        line = Math.random() < 0.5 ? '灵雨淅沥，还好戴了斗笠！' : '雨天空气真清新~';
      } else if (d.state === '玉床疗伤') line = '玉床暖融融的好舒服~';
      else if (d.state === '演武修练') line = '嘿！哈！剑术又精进了！';
      else if (d.state === '营造施工') line = '咚咚锵！马上完工！';
      else if (d.state === '打理灵田') line = '今年灵稻长势喜人！';
      else if (d.state === '采伐灵材') line = '这批灵材成色真棒！';
      else if (d.elderTitle) line = '本座定护宗门千秋基业！';
      else if (d.mood > 86) line = Math.random() < 0.5 ? '在宗门的日子真舒心~' : '跟着掌门前途无量！';
      if (line) d.bubble = { text: line, timer: 3.6 };
    }

    // 门人深度特质查询（含灵膳神厨减缓饥饿消耗、丹道圣手提升自愈与科研）
    const dTraits = Array.isArray(d.traits) ? d.traits : [];
    const hasTrait = (tid) => dTraits.some(x => (typeof x === 'string' ? x : x?.id) === tid);

    // 营地按伙房分餐，远征只开已发放的行军包，不能隔空取用地表仓库。
    const hMult = (d.trait?.hungerMult || 1) * (hasTrait('spirit_chef') ? 0.72 : 1.0);
    if (!colonyStepSummary || !isPermDisciple) {
      d.hunger = Math.max(0, d.hunger - dt * 0.25 * hMult);
    }
    if (!colonyStepSummary) Kitchen.serveAwayMeal(game,d);

    // 心情计算（表世界常驻门人由 ColonyZones 思绪主导，叠加宗门传统/大长老/遗物/厢房 +45% 恢复加成！）
    const dTradMods = Traditions.getTraditionModifiers(game);
    const grandElderMood = hasSectElder(game, 'grand_elder') ? 12 : 0;
    const relicMood = getCosmicRelicModifiers(game)?.moodBonus || 0;
    const traitMood = (hasTrait('fortune_keeper') ? 8 : 0) + (game.festivalActive ? 14 : 0);
    const dFootTile = getTile(world, Math.floor(d.x / TILE_SIZE), Math.floor(d.y / TILE_SIZE), false);
    const onPassLine = !!(dFootTile?.isMountainPass || (game.activeLayer === 'surface' && findNearestBuildingTask(world, d.x, d.y, 7, (t) => t.building?.id === 'pass_gatehouse' && !t.building.blueprint)));
    const passMoraleBonus = (onPassLine && dTradMods.passMoraleMult > 1) ? 14 : 0;
    const bedroomMoodMult = dRoomBonus.moodRegenMult || 1.0;
    if (!colonyStepSummary || !isPermDisciple) {
      const targetMood = (hasBedBonus ? 82 : 58) + (d.hunger > 40 ? 10 : -25) + (game.hasWonderTaiji ? 15 : 0) + grandElderMood + relicMood + traitMood + passMoraleBonus;
      const clampedTargetMood = Math.max(10, Math.min(100, targetMood));
      const moodDiff = clampedTargetMood - d.mood;
      d.mood += moodDiff * dt * 0.12 * (moodDiff > 0 ? bedroomMoodMult : 1.0);
    } else {
      const extraBonusTarget = grandElderMood + relicMood + traitMood + passMoraleBonus + (game.hasWonderTaiji ? 10 : 0);
      if (extraBonusTarget > 0 && d.mood < 100) {
        d.mood = Math.min(100, d.mood + dt * extraBonusTarget * 0.04 * bedroomMoodMult);
      }
      if (dRoomBonus.inBedroom && d.mood < 96) {
        d.mood = Math.min(100, d.mood + dt * 1.35);
      }
    }
    if (dTradMods.sectMoodRegenPerSec > 0) {
      d.mood = Math.min(100, d.mood + dt * dTradMods.sectMoodRegenPerSec * bedroomMoodMult);
    }
    if (dFootTile?.overheadMountain && dTradMods.caveRegenPerSec > 0 && d.hp < d.maxHp) {
      d.hp = Math.min(d.maxHp, d.hp + dt * dTradMods.caveRegenPerSec);
    }
    if (d.hp < d.maxHp && d.hunger > 35) {
      const baseRegen = game.hasTech('modern_med') ? 3.0 : 1.2;
      const healTraitMult = hasTrait('alchemy_sage') ? 1.45 : 1.0;
      const bedroomHpMult = dRoomBonus.hpRegenMult || 1.0;
      d.hp = Math.min(d.maxHp, d.hp + dt * baseRegen * healTraitMult * bedroomHpMult);
    }

    const dSpeed = d.speed * (isOnStoneFloor(world, d.x, d.y) ? 1.22 : 1.0) * (inspMods.moveSpeedMult || 1.0);

    // 顿悟归于本人，研究心得可与宗门分享，不替掌门修行。
    if (game.activeLayer === 'surface' && isPermDisciple && d.mood > 88 &&
        d.inspirationCd <= 0 && !ColonyZones.foodWeak?.(game,d)) {
      if (Math.random() < dt * 0.035) {
        d.inspirationCd = 90;
        const sciBonus = 15 + d.level * 3;
        game.addItem('science', sciBonus);
        gainDiscipleXp(game, d, 20);
        game.spawnParticles(d.x, d.y - 10, '#e9c46a', 14);
        game.spawnFloat(d.x, d.y - 26, `顿悟 · 科研 +${sciBonus}`, '#e9c46a');
        game.toast(`${d.name} 将顿悟所得记入宗门典籍，科研 +${sciBonus}。`, 'good');
        game.addLog(`【门人顿悟】${d.name} 写下心得，宗门科研 +${sciBonus}。`, 'gold');
      }
    }

    if (d.unitClass === 'rifleman' || d.unitClass === 'siege_cannon' || d.loadout?.rifle === 'army_rifle') {
      d.usesArmoryAmmo = true;
      d.ammoPerShot = d.unitClass === 'siege_cannon' ? Armory.ARMORY_SPEC.cannonAmmoPerShot : Armory.ARMORY_SPEC.rifleAmmoPerShot;
    }
    if (stepDiscipleOrder(game, world, d, dt, enemies)) continue;

    const levelMult = 1 + (d.level - 1) * 0.08;
    const warElderMult = hasSectElder(game, 'war_elder') ? 1.2 : 1.0;
    const isRangedUnit = typeof d.ranged === 'boolean' ? d.ranged : (d.role === 'soldier');
    // 九州六大势力永久征服战力加成 + 深度门人性格词条 (sword_prodigy / iron_veteran / night_owl)
    const traitCombatMult = (hasTrait('sword_prodigy') ? 1.22 : 1.0)
      * (hasTrait('iron_veteran') ? 1.18 : 1.0)
      * (isNight && hasTrait('night_owl') ? 1.22 : 1.0);
    const factionCombatMult = (!isRangedUnit || d.unitClass === 'mecha_guard')
      ? (ownsSettlement(game, 'xuantian') ? 1.20 : 1.0) * armyUp.meleeMult
      : (ownsSettlement(game, 'chiyan') ? 1.25 : 1.0) * armyUp.rangedMult;
    const tradCombatMult = (dTradMods.combatPowerMult || 1.0) * (onPassLine && dTradMods.passMoraleMult > 1 ? 1.10 : 1.0);
    const combatMult = (d.trait?.combatMult || 1) * levelMult * warElderMult * factionCombatMult * traitCombatMult * tradCombatMult * (inspMods.combatDmgMult || 1.0) * (game.hasPolicy('martial_dao') ? 1.25 : 1) * (isSiege && game.hasTech('war_logistics') ? 1.3 : 1);
    const foodFactor = game.activeLayer==='surface' && ColonyZones.foodWeak(game,d) ? 0.8 : 1;
    const atkDmg = Math.round(d.dmg * combatMult * foodFactor);
    const siegeMult = (d.siegeMult || (d.role === 'soldier' ? 1.25 : 1.0)) * armyUp.siegeMult;
    const unitRange = d.range || (isRangedUnit ? 145 : 44);
    const prefCombatRange = isRangedUnit ? unitRange : Math.max(42, unitRange);

    // 0a. v3.4.0 征召战术点控优先（drafted + draftOrder：精准执行右键走位/集火/驻守，绝不受日常劳作打断！）
    if (d.drafted && d.draftOrder) {
      d._aiTask = null;
      d.activeZoneTask = null;
      const ord = d.draftOrder;
      if (ord.type === 'attack') {
        let atkT = d._draftTargetRef;
        if ((!atkT || atkT.hp <= 0) && ord.targetId !== null && ord.targetId !== undefined) {
          atkT = enemies.find((e) => e && e.hp > 0 && (e.id === ord.targetId || e.netId === ord.targetId)) || null;
          d._draftTargetRef = atkT;
        }
        if (atkT && atkT.hp > 0) {
          d.state = `征召集火 ${atkT.name || '敌寇'}`;
          ord.x = Math.round(atkT.x || 0);
          ord.y = Math.round(atkT.y || 0);
          const distT = Math.hypot(atkT.x - d.x, atkT.y - d.y);
          if (distT > prefCombatRange) {
            stepTowardWithSiegeNav(game, world, d, atkT.x, atkT.y, dSpeed * dt);
          } else {
            attackDiscipleEnemy(game, d, atkT, isRangedUnit, atkDmg, siegeMult);
          }
          continue;
        }
        d._draftTargetRef = null;
        d.draftOrder = { type: 'hold', x: Math.round(d.x), y: Math.round(d.y) };
      } else if (ord.type === 'move') {
        d.state = '征召行军';
        const distM = Math.hypot(ord.x - d.x, ord.y - d.y);
        if (distM <= 14) {
          d.draftOrder = { type: 'hold', x: ord.x, y: ord.y };
          d.state = '征召待命';
        } else {
          stepTowardWithSiegeNav(game, world, d, ord.x, ord.y, dSpeed * dt);
        }
        continue;
      }
      // hold 驻守待命：原地警戒射程内敌寇，绝不跑去种田挖矿！
      d.state = '征召待命';
      const nearThreat = findNearestEnemy(enemies, d.x, d.y, prefCombatRange);
      if (nearThreat) {
        d.state = `征召迎敌 ${nearThreat.name || ''}`.trim();
        attackDiscipleEnemy(game, d, nearThreat, isRangedUnit, atkDmg, siegeMult);
      }
      continue;
    }

    // 0b. v3.4.0 克制低心情停工散心（irritable_wander）：温和停工散步平复心境，绝不毁建筑或伤同门！
    // 停工不等于站着挨打。退守时仍受原攻击冷却和弹药限制，不改手动命令、不丢弃货物。
    const guardPriority = d.workPriorities?.guard ?? (d.jobs?.guard === false ? 0 : 1);
    const regroup = SandboxFusion.shouldRegroupWorker(game, d);
    const freeResident = isPermDisciple && mayRetreat(game, d);
    const dry = isRangedUnit && d.usesArmoryAmmo && (d.loadout?.ammo || 0) < (d.ammoPerShot || 1);
    const panic = d.mentalState?.active || d.assign?.hostResponse === 'flee';
    const wounded = d.hp < d.maxHp * (d.state === '退守反击' ? 0.65 : d.role === 'worker' ? 0.45 : 0.30);
    const withdraw = regroup || wounded || panic || dry || !guardPriority;
    // 低优先级警卫只处理身边威胁，劳动者不会因全军冲锋而弃工追出十几格。
    const patrolRange = d.role === 'worker' && guardPriority >= 3
      ? Math.max(prefCombatRange, guardPriority === 3 ? 112 : 64) : Math.max(prefCombatRange, 220);
    const attacker = freeResident && residentThreat(world, enemies, d, withdraw ? 268 : patrolRange);
    if (attacker && (withdraw || attacker.primed)) {
      d.state = panic ? '避敌脱身' : dry ? '空弹撤离' : '退守反击';
      const dist = Math.hypot(attacker.x - d.x, attacker.y - d.y);
      if (!panic && dist <= (dry || !guardPriority ? 44 : prefCombatRange)) {
        attackDiscipleEnemy(game, d, attacker, isRangedUnit && !dry && guardPriority > 0,
          dry || (!guardPriority && isRangedUnit) ? Math.max(1, Math.round(atkDmg * 0.5)) : atkDmg, siegeMult);
      }
      evadeToShelter(game, world, d, attacker, dSpeed * dt);
      continue;
    }

    if (!d.drafted && d.mentalState?.active) {
      d._aiTask = null;
      d.activeZoneTask = null;
      d.state = d.mentalState.name || '停工散心';
      continue;
    }

    if (regroup) {
      // 在原有自然疗伤期间退向内院，敌人不主动追杀入院伤员，流弹和范围技仍照常结算。
      if (d._aiTask) {
        SandboxFusion.releaseOwnerReservations(game, d.id);
        d._aiTask = d.activeZoneTask = null;
      }
      if (d.state !== '退守调息') game.addLog?.(d.name + ' 负伤退守，气血恢复至六成半后归班。', 'note');
      d.state = '退守调息';
      const hx = (world.spawnX - 4) * TILE_SIZE + 16, hy = (world.spawnY + 3) * TILE_SIZE + 16;
      if (Math.hypot(hx - d.x, hy - d.y) > 42) stepToDuty(game, world, d, hx, hy, dSpeed * dt);
      continue;
    }
    const order = d.activeOrder;
    const focus = order?.kind === 'focus' && order.target?.targetType === 'enemy' ? order.target : null;
    const squadMember = isSiege || d.drafted || d.role === 'soldier';
    const hold = d.holdPosition || order?.kind === 'hold' || (squadMember && !order && game.squadOrder === 'hold');
    const follow = order?.kind === 'follow' || (isSiege && !order && game.squadOrder === 'follow');
    const guardEnabled = !!order || isSiege || d.drafted || (!d.moveTarget && guardPriority > 0);
    const aggroRange = hold || follow ? prefCombatRange : (isSiege || game.squadOrder === 'charge' || d.drafted) ? 560 : 220;
    const enemy = focus
      ? enemies.find(e => e.hp > 0 && (e === focus.enemy || e.id === focus.enemyId || e.netId === focus.enemyId))
      : guardEnabled && (freeResident ? attacker : findNearestEnemy(enemies, d.x, d.y, aggroRange));
    if (focus && !enemy) {
      SiegeOrders.clearUnitOrders(d);
      continue;
    }
    if (enemy && (!(hold || follow) || SiegeOrders.hasClearBuildingLOS(world,
        Math.floor(d.x / TILE_SIZE), Math.floor(d.y / TILE_SIZE),
        Math.floor(enemy.x / TILE_SIZE), Math.floor(enemy.y / TILE_SIZE)))) {
      d.state = `激战 ${enemy.name}`;
      if (Math.hypot(enemy.x - d.x, enemy.y - d.y) <= prefCombatRange) {
        attackDiscipleEnemy(game, d, enemy, isRangedUnit, atkDmg, siegeMult);
      } else if (!hold && !follow) {
        stepTowardWithSiegeNav(game, world, d, enemy.x, enemy.y, dSpeed * dt);
      }
      continue;
    }
    // 常规战斗、征召和搬运优先；只有空闲的警卫或搬运门人才执行猎令。
    if (game.activeLayer === 'surface' && !hold && !follow && !order && Ranching.isRanchHost(game) &&
        Ranching.availableForAnimalWork(d, 'guard') && !Ranching.isRoping(d)) {
      let wild = null, nearest = 360;
      for (const b of game.beasts || []) {
        if (!isWildTarget(b) || (!b.markedForHunt && !b.hostileRevenge)) continue;
        const distance = Math.hypot(d.x - b.x, d.y - b.y);
        if (distance < nearest) { wild = b; nearest = distance; }
      }
      if (wild) {
        d.state = '狩猎 ' + wild.name;
        if (nearest <= prefCombatRange && !traceProjectileSegment(world, d.x, d.y, wild.x, wild.y).hit) {
          attackDiscipleEnemy(game, d, wild, isRangedUnit, Math.round(d.dmg * combatMult), siegeMult);
        } else {
          stepToDuty(game, world, d, wild.x, wild.y, dSpeed * dt);
        }
        continue;
      }
    }
    if (Ranching.isRoping(d) && !d.drafted && !order && !d.moveTarget) continue;
    if (hold) {
      d.state = '坚守阵位';
      continue;
    }

    // 2. 战团跟随/指定移动命令
    if (d.moveTarget) {
      d.state = '赶往指令点';
      if (Math.hypot(d.moveTarget.x - d.x, d.moveTarget.y - d.y) < 18) {
        d.moveTarget = null;
      } else {
        stepTowardWithSiegeNav(game, world, d, d.moveTarget.x, d.moveTarget.y, d.speed * dt);
      }
      continue;
    }
    if (d !== watch && ColonySim.runDiscipleVisit?.(game, d, dt, stepToDuty, dSpeed)) continue;
    if (d !== watch && Kitchen.runCookDuty(game,d,dt,stepToDuty,dSpeed)) continue;
    if (follow || (!order && (d.role === 'soldier' || d.drafted) && game.squadOrder === 'follow')) {
      const distP = Math.hypot(game.player.x - d.x, game.player.y - d.y);
      d.state = '护卫掌门';
      if (distP > 70) {
        stepTowardWithSiegeNav(game, world, d, game.player.x, game.player.y, d.speed * dt);
      }
      continue;
    }

    // 3. 殖民地自主工作 AI (仅表世界执行，采用 4Hz 错峰决策 + O(buildings)/O(tilled) 空间索引，50门人同屏零卡顿！)
    if (game.activeLayer !== 'surface') continue;
    const traitWorkMult = (hasTrait('artisan_master') ? 1.35 : 1.0)
      * (hasTrait('spirit_chef') ? 1.20 : 1.0)
      * (isNight && hasTrait('night_owl') ? 1.25 : 1.0);
    // 断粮仍能全力播收、采野菜、救火与狩猎；工地、矿场及对敌才承受虚弱。
    const reliefWork = (d.trait?.workMult || 1) * levelMult * traitWorkMult * (inspMods.craftSpeedMult || 1.0) * (d.mood > 75 ? 1.15 : 0.85);
    const workMult = reliefWork * foodFactor;
    const prios = d.workPriorities || { guard: 3, doctor: 2, farm: 2, build: 2, mine: 2, chop: 2, craft: 2, haul: 3 };
    const baseCx = world.spawnX * TILE_SIZE + 16;
    const baseCy = world.spawnY * TILE_SIZE + 16;
    if (d === watch) {
      if (d._aiTask) {
        SandboxFusion.releaseOwnerReservations(game, d.id);
        d._aiTask = d.activeZoneTask = null;
      }
      d.state = game.timeOfDay >= 18 ? '上夜巡守' : '下夜巡守';
      if (Math.hypot(d.x - baseCx, d.y - baseCy) > 70) stepToDuty(game, world, d, baseCx, baseCy, dSpeed * dt);
      continue;
    }

    if (typeof d._aiThinkTimer !== 'number') {
      d._aiThinkTimer = (dIdx * 0.037) % 0.25;
    }
    d._aiThinkTimer -= dt;

    const validateCachedTask = (task) => {
      if (!task || !task.kind) return false;
      if (task.kind === 'zone') {
        const zt = task.zoneTask;
        if (!zt || !zt.jobKey || !(prios[zt.jobKey] > 0)) return false;
        if (zt.action === 'haul_to_stockpile') {
          return Boolean(d._haulCarrying)
            || (Array.isArray(game.lootDrops) && game.lootDrops.some((ld) => ld && !ld.collected && ld.itemId === zt.itemId));
        }
        const t = getTile(world, zt.tx, zt.ty, false);
        if (!t) return false;
        if (zt.action === 'extinguish') return Boolean(t.burning || (Number(t.fire) || 0) > 0);
        if (zt.action === 'construct') return Boolean(t.building?.blueprint);
        if (zt.action === 'repair') return Boolean(t.building && !t.building.hostile && !t.building.blueprint && t.building.hp < t.building.maxHp);
        if (zt.action === 'clean') return (Number(t.filth) || 0) > 0;
        if (zt.action === 'harvest') return Farming.harvestFits(game,t);
        if (zt.action === 'water') return Farming.needsIrrigation(t);
        if (zt.action === 'plant') return !!Farming.discipleSeed(game, t, zt.cropId, true)
          && ColonyZones.getZoneAtTile(game, t.x, t.y, 'growing')?.cropId === zt.cropId;
        if (zt.action === 'mine_rock') return hasMountainRock(t);
        if (zt.action === 'mine_ore' || zt.action === 'chop_tree') return Boolean(t.resource && !t.building && Forestry.canLog(game,t,true));
        return false;
      }
      if (task.kind === 'rescue') {
        if (!(prios.doctor > 0) || d.hp <= d.maxHp * 0.6 || d.drafted) return false;
        const inj = (game.disciples || []).find(o => o && o.id === task.targetId && o.hp > 0 && o.hp < o.maxHp * 0.55);
        return !!inj;
      }
      if (task.kind === 'idle') return true; // 空闲也遵守错峰决策间隔，避免每帧无效寻矿。
      const t = getTile(world, task.tx, task.ty, false);
      if (!t) return false;
      switch (task.kind) {
        case 'med':
          return (d.hp < d.maxHp * 0.92 || (d.infected || 0) > 0) && t.building?.id === 'med_bed' && !t.building.blueprint;
        case 'build':
          return prios.build > 0 && t.building?.blueprint === true;
        case 'repair':
          return prios.build > 0 && t.building && !t.building.hostile && !t.building.blueprint && t.building.hp < t.building.maxHp;
        case 'farm':
          return prios.farm > 0 && !Farming.trainingPlot(game,t) && (
            Farming.harvestFits(game,t) ||
            Farming.needsIrrigation(t) ||
            (t.tilled && !t.crop && !ColonyZones.getZoneAtTile(game, t.x, t.y, 'growing')
              && Farming.discipleSeed(game,t,Farming.householdCrop(game)))
          );
        case 'research':
          return (d.colonyWorkPriorities?.research ?? prios.craft) > 0 &&
            !t.building?.blueprint && !t.building?.hostile &&
            ResearchSystem.researchBenchStatus(game, t.building?.id).available;
        case 'mine':
          return prios.mine > 0 && (!!t.rock || !!t.resource) && !t.building;
        case 'chop':
          return prios.chop > 0 && !!t.resource && !t.building && Forestry.canLog(game,t);
        case 'dummy':
          return prios.guard > 0 && t.building?.id === 'training_dummy' && !t.building.blueprint;
        case 'campfire':
          return isNight && t.building && HEARTH_BUILDING_IDS.has(t.building.id) && !t.building.blueprint;
        case 'roof':
          return isRaining && (t.building?.id === 'bed_house' || t.building?.id === 'sect_palace') && !t.building.blueprint;
        default:
          return false;
      }
    };

    // 若门人正双手搬运物品归仓，先稳妥送达储存区入库，绝不在 4Hz 换念时丢失手中物资！
    if (d._haulCarrying) {
      d.state = '搬运归仓';
      const hx = Number.isFinite(d._haulCarrying.destX) ? d._haulCarrying.destX : baseCx;
      const hy = Number.isFinite(d._haulCarrying.destY) ? d._haulCarrying.destY : baseCy;
      if (Math.hypot(hx - d.x, hy - d.y) > TILE_SIZE * 1.55) {
        const cargo = d._haulCarrying;
        stepToDuty(game, world, d, hx, hy, dSpeed * dt);
        cargo.elapsed = (cargo.elapsed || 0) + dt;
        if (cargo.elapsed > 32) {
          releaseCarriedGoods(game, d);
          d._haulRetryAt = (game.elapsed || 0) + 12;
        }
      } else {
        if (!CoreOverhaul.deliverCarriedGoods(game, d)) {
          d.state = '等候仓位';
          continue;
        }
        game.spawnParticles?.(hx, hy - 4, '#60a5fa', 4);
        gainDiscipleXp(game, d, 5);
        d._aiTask = null;
        d.activeZoneTask = null;
      }
      continue;
    }

    const taskValid = validateCachedTask(d._aiTask);
    // 已拿到的任务失效立即重排。闲置时遵守错峰计时，避免无人可做的满仓田每帧都扫遍营地。
    if (d._aiThinkTimer <= 0 || (!taskValid && (d._aiTask || !d._hadDutyScan))) {
      d._hadDutyScan=true;
      d._aiThinkTimer = 0.25 + (dIdx % 5) * 0.012; // 错峰 ~4Hz 决策
      let nextTask = null;

      // 3.0 受伤/染毒优先玉床疗伤
      if (d.hp < d.maxHp * 0.65 || (d.infected || 0) > 0) {
        const medTile = findNearestBuildingTask(world, d.x, d.y, 26, (t) => t.building?.id === 'med_bed' && !t.building.blueprint);
        if (medTile) nextTask = { kind: 'med', tx: medTile.x, ty: medTile.y };
      }

      // 3.1 v3.4.0 严格按 ColonyZones 1~4 级优先级表 + 四大划区规则统筹择务！
      if (!nextTask) {
        const candidates = [];

        // (a) 划区任务优先入列（同优先级下优先响应玩家绘制的种植区/储存区/家园区/采伐区！）
        const zoneTask = isPermDisciple ? ColonyZones.getNextZoneTaskForDisciple(game, d) : null;
        if (zoneTask && zoneTask.jobKey) {
          const skipZoneWater = zoneTask.action === 'water' && Boolean(getTile(world, zoneTask.tx, zoneTask.ty, false)?.draining);
          if (!skipZoneWater) {
            candidates.push({ jobKey: zoneTask.jobKey, kind: 'zone', zoneTask, tx: zoneTask.tx, ty: zoneTask.ty });
          }
        }

        // (b) 救护同门 (doctor)
        if (prios.doctor > 0 && d.hp > d.maxHp * 0.6 && !d.drafted) {
          let injured = null, bestInjD = 320;
          for (const other of game.disciples) {
            if (other === d || other.hp <= 0 || other.hp >= other.maxHp * 0.40) continue;
            const dd = Math.hypot(other.x - d.x, other.y - d.y);
            if (dd < bestInjD) { bestInjD = dd; injured = other; }
          }
          if (injured) candidates.push({ jobKey: 'doctor', kind: 'rescue', targetId: injured.id });
        }

        // (c) 蓝图施工与修缮建筑 (build，遵循原子预定锁防多名门人扎堆)
        if (prios.build > 0) {
          const bpTile = findNearestBuildingTask(world, d.x, d.y, 26, (t) =>
            t.building?.blueprint === true && !isDutyDeferred(game,world,d,t)
            && !SandboxFusion.isTargetReservedByOther(game, d.id, SandboxFusion.makeTaskTargetKey('build', t.x, t.y))
          );
          if (bpTile) {
            candidates.push({ jobKey: 'build', kind: 'build', tx: bpTile.x, ty: bpTile.y });
          } else {
            const dmgTile = findNearestBuildingTask(world, d.x, d.y, 18, (t) =>
              t.building && !t.building.hostile && !t.building.blueprint && t.building.hp < t.building.maxHp
              && !SandboxFusion.isTargetReservedByOther(game, d.id, SandboxFusion.makeTaskTargetKey('repair', t.x, t.y))
            );
            if (dmgTile) candidates.push({ jobKey: 'build', kind: 'repair', tx: dmgTile.x, ty: dmgTile.y });
          }
        }

        // 未划区的门人只打理内院；远方旧庄园须由掌门亲探，远田可显式划区接管。
        const inOutskirts = (t) => (t.x-world.spawnX)**2 + (t.y-world.spawnY)**2 <= 18**2;
        // (d) 通用灵田农耕 (farm — 尊重排水行 draining 与原子预定锁)
        if (prios.farm > 0) {
          let openRoom;
          const farmTile = findNearestTilledTask(world, d.x, d.y, 36, (t) =>
            inOutskirts(t) && !Farming.trainingPlot(game,t) && !isDutyDeferred(game,world,d,t) &&
            !SandboxFusion.isTargetReservedByOther(game, d.id, SandboxFusion.makeTaskTargetKey('farm', t.x, t.y)) && (
              (t.crop && t.crop.growth>=t.crop.maxGrowth &&
                Farming.harvestFits(game,t,openRoom??=game.coreOverhaul?CoreOverhaul.storageRoom(game):Infinity)) ||
              Farming.needsIrrigation(t) ||
              (t.tilled && !t.crop && !ColonyZones.getZoneAtTile(game, t.x, t.y, 'growing')
              && Farming.discipleSeed(game,t,Farming.householdCrop(game)))
            )
          );
          if (farmTile) candidates.push({ jobKey: 'farm', kind: 'farm', tx: farmTile.x, ty: farmTile.y });
        }

        // (e) 研习台/书院潜心科研（有激活课题时优先自动寻找匹配阶位的研究台入驻研习！）
        const rank = d.colonyWorkPriorities?.research;
        const wantsResearch = Number.isInteger(rank) ? rank > 0 : (prios.craft > 0 && (d.trait?.id === 'genius' || prios.craft === 1));
        const activeTechId = game.research?.activeTechId || null;
        if (wantsResearch) {
          const reqTier = activeTechId ? (ResearchSystem.getRequiredBenchForTech(activeTechId)?.tier || 1) : 1;
          const acadTile = findNearestBuildingTask(world, d.x, d.y, 26, (t) => {
            const bid = t.building?.id;
            if (!bid || t.building.blueprint || t.building.hostile || !ResearchSystem.isResearchBenchId(bid)) return false;
            const bDef = ResearchSystem.RESEARCH_BENCH_DEFS[bid];
            if (!bDef || t.building.hp <= 0 || !ResearchSystem.researchBenchStatus(game,bid).available) return false;
            if (activeTechId) return bDef.tier >= reqTier;
            return bid === 'academy';
          });
          if (acadTile) candidates.push({ jobKey: 'craft', kind: 'research', tx: acadTile.x, ty: acadTile.y });
        }

        // 没有手动划区时留在宗门近郊。两人不能追同一株药草或同一块矿。
        const freeForDuty = (kind,t) =>
          !isDutyDeferred(game, world, d, t) &&
          !SandboxFusion.isTargetReservedByOther(game,d.id,SandboxFusion.makeTaskTargetKey(kind,t.x,t.y));
        const canStore = !game.coreOverhaul || !(prios.mine || prios.chop) || CoreOverhaul.storageRoom(game)>0;
        // (f) 采矿凿岩 (mine)
        if (canStore && prios.mine > 0) {
          let bestSeamTile = null;
          let bestSeamScore = Infinity;
          const dcx = Math.floor(d.x / TILE_SIZE);
          const dcy = Math.floor(d.y / TILE_SIZE);
          const rockScanR = 20;
          for (let dy = -rockScanR; dy <= rockScanR; dy++) {
            for (let dx = -rockScanR; dx <= rockScanR; dx++) {
              const t = getTile(world, dcx + dx, dcy + dy, false);
              if (!t || t.building || !t.rock) continue;
              const isMarked = !!(t.rock.markedForMine || t.rock.hp < t.rock.maxHp);
              const isOreSeam = ORE_SEAM_ROCK_TYPES.has(t.rock.type);
              if (!isMarked && (!isOreSeam || !inOutskirts(t))) continue;
              if (!freeForDuty('mine',t)) continue;
              if (!isExposedMountainTile(world, t.x, t.y)) continue;
              const d2 = dx * dx + dy * dy;
              const score = d2 - (isMarked ? 80 : 0) - (isOreSeam ? 32 : 0);
              if (score < bestSeamScore) {
                bestSeamScore = score;
                bestSeamTile = t;
              }
            }
          }
          if (bestSeamTile) {
            candidates.push({ jobKey: 'mine', kind: 'mine', tx: bestSeamTile.x, ty: bestSeamTile.y });
          } else {
            const oreTile = findWorkTile(world, d.x, d.y, 16, (t) => {
              if (!t.resource || t.building || !inOutskirts(t) || !freeForDuty('mine',t)) return false;
              if (t.rock || t.resource.isMountainRock) {
                return !!(t.rock && (t.rock.markedForMine || t.rock.hp < t.rock.maxHp || ORE_SEAM_ROCK_TYPES.has(t.rock.type)) && isExposedMountainTile(world, t.x, t.y));
              }
              return !FELLABLE_TREE_TYPES.has(t.resource.type) && !t.resource.forage;
            });
            if (oreTile) candidates.push({ jobKey: 'mine', kind: 'mine', tx: oreTile.x, ty: oreTile.y });
          }
        }

        // (g) 伐木采竹与野果采集 (chop)
        if (canStore && prios.chop > 0) {
          const chopTile = findWorkTile(world, d.x, d.y, 16, (t) =>
            Boolean(t.resource && !t.building && !t.rock && (FELLABLE_TREE_TYPES.has(t.resource.type) || t.resource.forage) &&
              inOutskirts(t) && Forestry.canLog(game,t) && freeForDuty('chop',t))
          );
          if (chopTile) candidates.push({ jobKey: 'chop', kind: 'chop', tx: chopTile.x, ty: chopTile.y });
        }

        // 按 1 > 2 > 3 > 4 权威优先级挑选最佳工作（同级按工种序，0 严格跳过！）
        if (candidates.length > 0) {
          nextTask = isPermDisciple
            ? ColonyZones.pickHighestPriorityJob(game, d, candidates)
            : candidates[0];
        }
      }

      // 3e. 演武桩修练（无待办生产任务时，警卫门人自动练剑）
      if (!nextTask && prios.guard > 0 && (d.role === 'soldier' || prios.guard <= 2)) {
        const dummyTile = findNearestBuildingTask(world, d.x, d.y, 20, (t) => t.building?.id === 'training_dummy' && !t.building.blueprint);
        if (dummyTile) nextTask = { kind: 'dummy', tx: dummyTile.x, ty: dummyTile.y };
      }
      // 3f. 入夜空闲门人围坐篝火/灵炉夜话休整（宗门烟火气）
      if (!nextTask && isNight) {
        const fireTile = findNearestBuildingTask(world, d.x, d.y, 28, (t) => t.building && HEARTH_BUILDING_IDS.has(t.building.id) && !t.building.blueprint);
        if (fireTile) nextTask = { kind: 'campfire', tx: fireTile.x, ty: fireTile.y };
      }
      // 3g. 下雨避雨（若已在多方块弟子厢房或山腹石顶下则天然干燥避雨，无需离开！）
      if (!nextTask && isRaining) {
        const dFoot = getTile(world, Math.floor(d.x / TILE_SIZE), Math.floor(d.y / TILE_SIZE), false);
        if (!dFoot?.overheadMountain && !dRoomBonus.dryInRain) {
          const roofTile = findNearestBuildingTask(world, d.x, d.y, 22, (t) => (t.building?.id === 'bed_house' || t.building?.id === 'sect_palace') && !t.building.blueprint);
          if (roofTile) nextTask = { kind: 'roof', tx: roofTile.x, ty: roofTile.y };
        }
      }
      d._aiTask = nextTask || { kind: 'idle' };
      d.activeZoneTask = nextTask?.kind === 'zone' ? nextTask.zoneTask : null;
      if (isPermDisciple) {
        if (nextTask && nextTask.kind !== 'idle' && nextTask.kind !== 'zone' && Number.isFinite(nextTask.tx) && Number.isFinite(nextTask.ty)) {
          SandboxFusion.reserveTaskTarget(game, d.id, SandboxFusion.makeTaskTargetKey(nextTask.kind, nextTask.tx, nextTask.ty), 10);
        } else if (!nextTask) {
          SandboxFusion.releaseOwnerReservations(game, d.id);
        }
      }
    }

    const curTask = d._aiTask;
    // 已领饭的普通门人在两次劳作间歇脚。前面的守备、交仓和主动指令优先，救护灭火随时可接。
    if (d.mealBreak>0 && !order && d.role!=='soldier' && !d.drafted && !d.tacticalOrder &&
        curTask?.kind!=='med' && curTask?.kind!=='rescue' && curTask?.zoneTask?.action!=='extinguish') {
      d.state='捧碗用饭';
      continue;
    }
    // 已在手的货物走上面的送仓分支。新拾取只能在更优先的农活、救护和明确划区之外开工。
    const beforePickup=curTask?.kind==='farm' && prios.farm>0 && prios.farm<=prios.haul;
    if (!beforePickup && curTask?.kind!=='med' && curTask?.kind!=='rescue' &&
        !d.drafted && !d.moveTarget && !order && d.role!=='soldier' && !curTask?.zoneTask &&
        CoreOverhaul.tryDiscipleHaulGroundDrop(game,d,dt,stepToDuty)) {
      d.state=d.stateText||'搬运归仓';
      continue;
    }
    if (curTask?.kind === 'zone' && curTask.zoneTask) {
      const zt = curTask.zoneTask;
      if (zt.action === 'haul_to_stockpile') {
        const drop = (game.lootDrops || []).find(ld => ld && !ld.collected && !ld.settled && !ld.visualOnly &&
          !ld.magnetizing && (!ld.layer || ld.layer === 'surface') && (!zt.dropId || zt.dropId === ld.id) &&
          (ld.age || 0) >= (ld.pickupDelay || 0) && ld.itemId === zt.itemId);
        if (!drop) {
          d._aiTask = null;
          d.activeZoneTask = null;
        } else {
          d.state = '搬运归仓';
          const dropX = Number(drop.x) || zt.x;
          const dropY = Number(drop.y) || zt.y;
          if (Math.hypot(dropX - d.x, dropY - d.y) > 28) {
            stepToDuty(game, world, d, dropX, dropY, dSpeed * dt);
          } else {
            const qty = Math.min(drop.qty, CoreOverhaul.storageRoom(game), 24);
            if (!qty) { d._aiTask = d.activeZoneTask = null; continue; }
            drop.qty -= qty;
            if (drop.qty === 0) game.lootDrops.splice(game.lootDrops.indexOf(drop), 1);
            d._haulCarrying = { itemId: drop.itemId, qty, destX: zt.x, destY: zt.y };
          }
          continue;
        }
      } else {
        const zTile = getTile(world, zt.tx, zt.ty, false);
        if (zTile) {
          const zpx = zt.tx * TILE_SIZE + 16;
          const zpy = zt.ty * TILE_SIZE + 16;
          if (zt.action === 'extinguish') {
            d.state = '家园区灭火';
            if (Math.hypot(zpx - d.x, zpy - d.y) > 36) {
              stepToDuty(game, world, d, zpx, zpy, dSpeed * 1.15 * dt);
            } else if (d.workTimer <= 0) {
              d.workTimer = 0.5 / reliefWork;
              noteDuty(game,d,'water',zTile);
              zTile.burning = false;
              zTile.fire = 0;
              markTileDirty(world, zTile);
              game.spawnParticles?.(zpx, zpy, '#38bdf8', 6);
              gainDiscipleXp(game, d, 8);
              d._aiTask = null;
              d.activeZoneTask = null;
            }
            continue;
          } else if (zt.action === 'clean') {
            d.state = '清扫家园';
            if (Math.hypot(zpx - d.x, zpy - d.y) > 32) {
              stepToDuty(game, world, d, zpx, zpy, dSpeed * dt);
            } else if (d.workTimer <= 0) {
              d.workTimer = 0.55 / workMult;
              zTile.filth = 0;
              markTileDirty(world, zTile);
              gainDiscipleXp(game, d, 4);
              d._aiTask = null;
              d.activeZoneTask = null;
            }
            continue;
          } else if (zt.action === 'construct' && zTile.building?.blueprint) {
            d.state = '营造施工';
            if (Math.hypot(zpx - d.x, zpy - d.y) > 38) {
              stepToDuty(game, world, d, zpx, zpy, dSpeed * dt);
            } else {
              const b = zTile.building;
              b.buildProgress = Math.min(100, (b.buildProgress || 0) + 28 * workMult * dt);
              if (d.workTimer <= 0) {
                d.workTimer = 0.55;
                noteDuty(game,d,'hammer',zTile);
                game.spawnParticles?.(zpx, zpy, '#e9c46a', 4);
                game.audio?.play?.('mine');
              }
              if (b.buildProgress >= 100) {
                if (completeBlueprintTile(game, zTile, d)) gainDiscipleXp(game, d, 14);
                d._aiTask = null;
                d.activeZoneTask = null;
              }
            }
            continue;
          } else if (zt.action === 'repair' && zTile.building && !zTile.building.hostile && !zTile.building.blueprint && zTile.building.hp < zTile.building.maxHp) {
            d.state = '修缮建筑';
            if (Math.hypot(zpx - d.x, zpy - d.y) > 38) {
              stepToDuty(game, world, d, zpx, zpy, dSpeed * dt);
            } else if (d.workTimer <= 0) {
              d.workTimer = 0.75 / workMult;
              const heal = Math.round(20 * reliefWork);
              noteDuty(game,d,'hammer',zTile);
              zTile.building.hp = Math.min(zTile.building.maxHp, zTile.building.hp + heal);
              game.spawnParticles?.(zpx, zpy, '#38f9d7', 4);
              game.spawnFloat?.(zpx, zpy - 10, `+${heal}`, '#38f9d7');
              gainDiscipleXp(game, d, 8);
              if (zTile.building.hp >= zTile.building.maxHp) {
                d._aiTask = null;
                d.activeZoneTask = null;
              }
            }
            continue;
          } else if (zt.action === 'harvest' || zt.action === 'water' || zt.action === 'plant') {
            d.state = '种植区农耕';
            if (Math.hypot(zpx - d.x, zpy - d.y) > 30) {
              stepToDuty(game, world, d, zpx, zpy, dSpeed * dt);
            } else if (d.workTimer <= 0) {
              d.workTimer = 0.8 / (reliefWork * (d.trait.farmMult || 1));
              if (zt.action === 'harvest' && zTile.crop && zTile.crop.growth >= zTile.crop.maxGrowth) {
                if (harvestCropTile(game,zTile,d.id||'disciple')) {
                  noteDuty(game,d,'reap',zTile);
                  gainDiscipleXp(game,d,8);
                }
              } else if (zt.action === 'water' && Farming.needsIrrigation(zTile)) {
                noteDuty(game,d,'water',zTile);
                zTile.watered = true;
                zTile.moisture = Math.max(Number(zTile.moisture) || 0, 0.85);
                markTileDirty(world, zTile);
                syncCropIndexForTile(world, zTile);
                gainDiscipleXp(game, d, 3);
              } else if (zt.action === 'plant' && !zTile.crop && !zTile.building && !zTile.resource && !hasMountainRock(zTile)) {
                if (Farming.sowByDisciple(game,zTile,zt.cropId, true)) {
                  noteDuty(game,d,'plant',zTile);
                  gainDiscipleXp(game,d,5);
                }
              }
              d._aiTask = null;
              d.activeZoneTask = null;
            }
            continue;
          } else if (zt.action === 'mine_rock' && zTile.rock) {
            const approach = findAdjacentWalkableApproach(world, zTile.x, zTile.y, d.x, d.y);
            if (!approach) {
              d._aiTask = null;
              d.activeZoneTask = null;
            } else {
              d.state = '采伐区开凿';
              if (Math.hypot(zpx - d.x, zpy - d.y) > 48) {
                stepToDuty(game, world, d, approach.x, approach.y, dSpeed * dt);
              } else if (d.workTimer <= 0) {
                const nearOx = game.beasts.some(bx => bx.tamed && bx.hp > 0 && bx.speciesId === 'armored_ox' && Math.hypot(bx.x - d.x, bx.y - d.y) <= 180);
                const mineBoost = (game.hasTech('metallurgy') ? 1.25 : 1.0) * (nearOx ? 1.4 : 1.0);
                d.workTimer = 0.85 / (workMult * mineBoost);
                noteDuty(game,d,'pick',zTile);
                const done = mineMountainRock(game, zTile, nearOx ? 26 : 18, false, null, d);
                gainDiscipleXp(game, d, done ? 8 : 3);
                if (done) { d._aiTask = null; d.activeZoneTask = null; }
              }
              continue;
            }
          } else if ((zt.action === 'mine_ore' || zt.action === 'chop_tree') && zTile.resource && !zTile.building) {
            d.state = zt.action === 'chop_tree' ? '采伐区伐木' : '采伐区采矿';
            if (Math.hypot(zpx - d.x, zpy - d.y) > 34) {
              stepToDuty(game, world, d, zpx, zpy, dSpeed * dt);
            } else if (d.workTimer <= 0) {
              const nearOx = game.beasts.some(bx => bx.tamed && bx.hp > 0 && bx.speciesId === 'armored_ox' && Math.hypot(bx.x - d.x, bx.y - d.y) <= 180);
              const mineBoost = (game.hasTech('metallurgy') ? 1.25 : 1.0) * (nearOx ? 1.4 : 1.0);
              d.workTimer = 0.9 / ((zTile.resource.forage ? reliefWork : workMult) * mineBoost);
              noteDuty(game,d,zt.action==='chop_tree'?'axe':'pick',zTile);
              const done = mineResourceTile(game, zTile, nearOx ? 22 : 16, false, null, d);
              gainDiscipleXp(game, d, done ? 7 : 3);
              if (done) { d._aiTask = null; d.activeZoneTask = null; }
            }
            continue;
          }
        }
      }
    }
    if (curTask?.kind === 'med') {
      const medTile = getTile(world, curTask.tx, curTask.ty, false);
      if (medTile?.building?.id === 'med_bed') {
        const tx = medTile.x * TILE_SIZE + 16, ty = medTile.y * TILE_SIZE + 16;
        d.state = '玉床疗伤';
        if (Math.hypot(tx - d.x, ty - d.y) > 14) {
          stepToDuty(game, world, d, tx, ty, dSpeed * dt);
        } else {
          d.hp = Math.min(d.maxHp, d.hp + dt * 12 * (dRoomBonus.hpRegenMult || 1.0));
          d.infected = 0;
          d.mood = Math.min(100, d.mood + dt * 4 * (dRoomBonus.moodRegenMult || 1.0));
          if (Math.random() < dt * 2.5) game.spawnParticles(tx, ty - 8, '#69db7c', 1);
        }
        continue;
      }
    } else if (curTask?.kind === 'rescue') {
      const injured = (game.disciples || []).find(o => o && o.id === curTask.targetId && o.hp > 0);
      if (injured) {
        const bestInjD = Math.hypot(injured.x - d.x, injured.y - d.y);
        d.state = `搀扶 ${injured.name}`;
        if (bestInjD > 36) {
          stepToDuty(game, world, d, injured.x, injured.y, dSpeed * 1.1 * dt);
        } else {
          injured.hp = Math.min(injured.maxHp, injured.hp + dt * 6.5);
          injured.mood = Math.min(100, injured.mood + dt * 2.0);
          if (d.aidFloatCd <= 0) {
            d.aidFloatCd = 3.8;
            d.bubble = { text: '坚持住！我来扶你疗伤！', timer: 3.2 };
            recordDiscipleInteraction(game, d, injured, 'rescue');
            recordDiscipleFirst(game,d,'aid','bandage',1,{
              x:Math.floor(injured.x/TILE_SIZE), y:Math.floor(injured.y/TILE_SIZE), peer:injured.name,
            });
            game.spawnFloat(injured.x, injured.y - 20, '同门相助', '#69db7c');
            game.spawnParticles(injured.x, injured.y - 6, '#69db7c', 5);
          }
        }
        continue;
      }
    } else if (curTask?.kind === 'build') {
      const bpTile = getTile(world, curTask.tx, curTask.ty, false);
      if (bpTile?.building?.blueprint) {
        const tx = bpTile.x * TILE_SIZE + 16, ty = bpTile.y * TILE_SIZE + 16;
        d.state = '营造施工';
        if (Math.hypot(tx - d.x, ty - d.y) > 38) {
          stepToDuty(game, world, d, tx, ty, d.speed * dt);
        } else {
          const b = bpTile.building;
          b.buildProgress = Math.min(100, (b.buildProgress || 0) + 28 * workMult * dt);
          if (d.workTimer <= 0) {
            d.workTimer = 0.55;
            noteDuty(game,d,'hammer',bpTile);
            game.spawnParticles(tx, ty, '#e9c46a', 4);
            game.audio?.play?.('mine');
          }
          if (b.buildProgress >= 100) {
            if (completeBlueprintTile(game, bpTile, d)) gainDiscipleXp(game, d, 14);
            d._aiTask = null;
          }
        }
        continue;
      }
    } else if (curTask?.kind === 'repair') {
      const dmgTile = getTile(world, curTask.tx, curTask.ty, false);
      if (dmgTile?.building && !dmgTile.building.hostile && !dmgTile.building.blueprint && dmgTile.building.hp < dmgTile.building.maxHp) {
        const tx = dmgTile.x * TILE_SIZE + 16, ty = dmgTile.y * TILE_SIZE + 16;
        d.state = '修缮建筑';
        if (Math.hypot(tx - d.x, ty - d.y) > 38) {
          stepToDuty(game, world, d, tx, ty, d.speed * dt);
        } else if (d.workTimer <= 0) {
          d.workTimer = 0.75 / workMult;
          const heal = Math.round(20 * reliefWork);
          noteDuty(game,d,'hammer',dmgTile);
          dmgTile.building.hp = Math.min(dmgTile.building.maxHp, dmgTile.building.hp + heal);
          game.spawnParticles(tx, ty, '#38f9d7', 4);
          game.spawnFloat(tx, ty - 10, `+${heal}`, '#38f9d7');
          gainDiscipleXp(game, d, 8);
          if (dmgTile.building.hp >= dmgTile.building.maxHp) d._aiTask = null;
        }
        continue;
      }
    } else if (curTask?.kind === 'farm') {
      const farmTile = getTile(world, curTask.tx, curTask.ty, false);
      if (farmTile) {
        syncCropIndexForTile(world, farmTile);
        const tx = farmTile.x * TILE_SIZE + 16, ty = farmTile.y * TILE_SIZE + 16;
        d.state = '打理灵田';
        if (Math.hypot(tx - d.x, ty - d.y) > 28) {
          stepToDuty(game, world, d, tx, ty, d.speed * dt);
        } else if (d.workTimer <= 0) {
          d.workTimer = 0.8 / (reliefWork * (d.trait.farmMult || 1));
          if (farmTile.crop && farmTile.crop.growth >= farmTile.crop.maxGrowth) {
            if (harvestCropTile(game,farmTile,d.id||'disciple')) {
              noteDuty(game,d,'reap',farmTile);
              gainDiscipleXp(game,d,8);
            }
          } else if (farmTile.tilled && !farmTile.crop) {
            if (!ColonyZones.getZoneAtTile(game,farmTile.x,farmTile.y,'growing') &&
                Farming.sowByDisciple(game,farmTile,Farming.householdCrop(game))) {
              noteDuty(game,d,'plant',farmTile);
              gainDiscipleXp(game,d,5);
            }
          } else if (Farming.needsIrrigation(farmTile)) {
            noteDuty(game,d,'water',farmTile);
            farmTile.watered = true;
            farmTile.moisture = Math.max(Number(farmTile.moisture) || 0, 0.85);
            markTileDirty(world, farmTile);
            syncCropIndexForTile(world, farmTile);
            gainDiscipleXp(game, d, 3);
          }
          d._aiTask = null;
        }
        continue;
      }
    } else if (curTask?.kind === 'research') {
      const acadTile = getTile(world, curTask.tx, curTask.ty, false);
      if (acadTile?.building && !acadTile.building.blueprint && ResearchSystem.isResearchBenchId(acadTile.building.id)) {
        const bId = acadTile.building.id;
        const tx = acadTile.x * TILE_SIZE + 16, ty = acadTile.y * TILE_SIZE + 36;
        const activeId = game.research?.activeTechId || null;
        const activeTech = activeId ? CFG.TECHS?.find(t => t.id === activeId) : null;
        d.state = activeTech ? `研习：${activeTech.name}` : '潜心悟道科研';
        if (Math.hypot(tx - d.x, ty - d.y) > 36) {
          stepToDuty(game, world, d, tx, ty, d.speed * dt);
        } else {
          const cyberSciMult = hasDaoSkillFlag(game.player, 'cyber_root') ? 1.25 : 1.0;
          const grandSciMult = hasSectElder(game, 'grand_elder') ? 1.15 : 1.0;
          const relicSciMult = getCosmicRelicModifiers(game)?.sciMult || 1.0;
          const ecoSciMult = getSafeEcoModifiers(game).sciMult;
          const caveCultMult = getCaveCultivationMult(game, d.x, d.y);
          const intelLv = Number(d.skills?.intellectual ?? 6);
          const benchMult = ResearchSystem.researchBenchStatus(game, bId).speedMult;
          if (!benchMult) { d._aiTask = null; continue; }
          const policyMult = game.activePolicies?.includes('dao_resonance') ? 1.35 : 1.0;
          const researchRate = (4.2 + intelLv * 0.45) * (d.trait?.sciMult || 1) * levelMult * benchMult * cyberSciMult * grandSciMult * relicSciMult * ecoSciMult * policyMult;
          if (activeId) {
            ResearchSystem.contributeResearchWork(game, bId, researchRate * dt, {
              name: d.name || '门人',
              role: 'disciple',
              tx: acadTile.x,
              ty: acadTile.y,
              rate: researchRate,
            });
          }
          if (bId === 'academy') {
            game.addItem('science', 1.6 * Math.min(1, benchMult) * (d.trait?.sciMult || 1) * levelMult * cyberSciMult * grandSciMult * relicSciMult * ecoSciMult * dt);
          }
          gainDiscipleXp(game, d, 3.5 * caveCultMult * dt);
        }
        continue;
      }
    } else if (curTask?.kind === 'mine' || curTask?.kind === 'chop') {
      const resTile = getTile(world, curTask.tx, curTask.ty, false);
      if ((resTile?.rock || resTile?.resource) && !resTile.building) {
        const tx = resTile.x * TILE_SIZE + 16, ty = resTile.y * TILE_SIZE + 16;
        if (resTile.rock) {
          const approach = findAdjacentWalkableApproach(world, resTile.x, resTile.y, d.x, d.y);
          if (!approach) {
            d._aiTask = null;
          } else {
            const seamLabel = ORE_SEAM_ROCK_TYPES.has(resTile.rock.type)
              ? (MOUNTAIN_ROCK_DROPS[resTile.rock.type]?.label || '山脉矿脉')
              : '山岩';
            d.state = `开凿${seamLabel}`;
            if (Math.hypot(tx - d.x, ty - d.y) > 48) {
              const step = d.speed * dt;
              const px0 = d.x, py0 = d.y;
              stepToDuty(game, world, d, approach.x, approach.y, step);
              if (Math.hypot(d.x - px0, d.y - py0) < step * 0.25) {
                const ang = Math.atan2(approach.y - d.y, approach.x - d.x);
                const side = d._detourDir || 1;
                moveEntity(world, d, Math.cos(ang + side * Math.PI * 0.5) * step, Math.sin(ang + side * Math.PI * 0.5) * step, false);
                if (Math.hypot(d.x - px0, d.y - py0) < step * 0.2) {
                  d._detourDir = -side;
                  moveEntity(world, d, Math.cos(ang - side * Math.PI * 0.5) * step, Math.sin(ang - side * Math.PI * 0.5) * step, false);
                }
              }
            } else if (d.workTimer <= 0) {
              const nearOx = game.beasts.some(bx => bx.tamed && bx.hp > 0 && bx.speciesId === 'armored_ox' && Math.hypot(bx.x - d.x, bx.y - d.y) <= 180);
              const mineBoost = (game.hasTech('metallurgy') ? 1.25 : 1.0) * (nearOx ? 1.4 : 1.0);
              d.workTimer = 0.85 / (workMult * mineBoost);
              noteDuty(game,d,'pick',resTile);
              const done = mineMountainRock(game, resTile, nearOx ? 26 : 18, false, null, d);
              gainDiscipleXp(game, d, done ? 8 : 3);
              if (done) d._aiTask = null;
            }
            continue;
          }
        } else {
          d.state = resTile.resource.forage ? '采集野果灵草' : '采伐灵材';
          if (Math.hypot(tx - d.x, ty - d.y) > 34) {
            stepToDuty(game, world, d, tx, ty, d.speed * dt);
          } else if (d.workTimer <= 0) {
            const nearOx = game.beasts.some(bx => bx.tamed && bx.hp > 0 && bx.speciesId === 'armored_ox' && Math.hypot(bx.x - d.x, bx.y - d.y) <= 180);
            const mineBoost = (game.hasTech('metallurgy') ? 1.25 : 1.0) * (nearOx ? 1.4 : 1.0);
            d.workTimer = 0.9 / ((resTile.resource.forage ? reliefWork : workMult) * mineBoost);
            noteDuty(game,d,resTile.resource.forage?'reap':curTask.kind==='mine'?'pick':'axe',resTile);
            const done = mineResourceTile(game, resTile, nearOx ? 22 : 16, false, null, d);
            gainDiscipleXp(game, d, done ? 7 : 3);
            if (done) d._aiTask = null;
          }
          continue;
        }
      }
    } else if (curTask?.kind === 'dummy') {
      const dummyTile = getTile(world, curTask.tx, curTask.ty, false);
      if (dummyTile?.building?.id === 'training_dummy') {
        const tx = dummyTile.x * TILE_SIZE + 16, ty = dummyTile.y * TILE_SIZE + 16;
        d.state = '演武修练';
        if (Math.hypot(tx - d.x, ty - d.y) > 36) {
          stepToDuty(game, world, d, tx, ty, dSpeed * dt);
        } else if (d.workTimer <= 0) {
          d.workTimer = 0.9;
          game.spawnParticles(tx, ty - 6, '#e9c46a', 4, { gravity: 200, vyBias: -80 });
          gainDiscipleXp(game, d, 10);
        }
        continue;
      }
    } else if (curTask?.kind === 'campfire') {
      const fireTile = getTile(world, curTask.tx, curTask.ty, false);
      if (fireTile?.building && HEARTH_BUILDING_IDS.has(fireTile.building.id)) {
        const seatAng = (dIdx * 2.39996) % (Math.PI * 2);
        const seatX = fireTile.x * TILE_SIZE + 16 + Math.cos(seatAng) * 42;
        const seatY = fireTile.y * TILE_SIZE + 16 + Math.sin(seatAng) * 38;
        d.state = '篝火夜话';
        if (Math.hypot(seatX - d.x, seatY - d.y) > 14) {
          const prevDx = d.x, prevDy = d.y;
          stepToDuty(game, world, d, seatX, seatY, dSpeed * 0.85 * dt);
          if (Math.hypot(d.x - prevDx, d.y - prevDy) > 0.2) {
            nudgeTileSway(game, world, d.x, d.y, d.x - prevDx, d.y - prevDy, 0.75);
          }
        } else {
          d.mood = Math.min(100, d.mood + dt * 2.4);
          d.hp = Math.min(d.maxHp, d.hp + dt * 1.5);
          if (Math.random() < dt * 0.9) game.spawnParticles(d.x, d.y - 10, '#fb923c', 1);
        }
        continue;
      }
    } else if (curTask?.kind === 'roof') {
      const roofTile = getTile(world, curTask.tx, curTask.ty, false);
      if (roofTile?.building && (roofTile.building.id === 'bed_house' || roofTile.building.id === 'sect_palace')) {
        const rx = roofTile.x * TILE_SIZE + 16 + ((dIdx % 3) - 1) * 22;
        const ry = roofTile.y * TILE_SIZE + 44;
        d.state = '屋檐避雨';
        if (Math.hypot(rx - d.x, ry - d.y) > 20) {
          stepToDuty(game, world, d, rx, ry, dSpeed * 0.9 * dt);
        }
        continue;
      }
    }

    // 空闲：在宗门核心附近巡逻（掠过草木自然拨动摇曳）
    d.state = '宗门休整';
    if (Math.hypot(baseCx - d.x, baseCy - d.y) > 220) {
      const prevDx = d.x, prevDy = d.y;
      stepToDuty(game, world, d, baseCx, baseCy, dSpeed * 0.7 * dt);
      if (Math.hypot(d.x - prevDx, d.y - prevDy) > 0.2) {
        nudgeTileSway(game, world, d.x, d.y, d.x - prevDx, d.y - prevDy, 0.7);
      }
    }
  }
}

// 山海灵兽更新（含九色灵鹿灵泉光环、玄铁蛮牛矿业共鸣与辅助采集）
const smallWildPrey = new Set(['wild_rabbit', 'spirit_chicken', 'spirit_duck']);
const predationTargets = new WeakMap();

function stepPredator(game, world, b, dt) {
  if (b.speciesId !== 'thunder_tiger' && b.speciesId !== 'wild_boar') return false;
  if (b.fleeTimer > 0 || b.eatTimer > 0 || b.enragedTimer > 0 || game.isBloodMoon ||
      isInSafeZone(world, b.x, b.y) || !Ranching.isRanchHost(game)) return false;
  b.preyCd = Math.max(0, (b.preyCd || 0) - dt);
  let prey = predationTargets.get(b);
  if (!prey && b.preyCd <= 0) {
    b.preyCd = 6 + Math.random() * 9;
    let nearest = 220;
    for (const candidate of game.beasts) {
      if (!isWildTarget(candidate) || !smallWildPrey.has(candidate.speciesId) ||
          isInSafeZone(world, candidate.x, candidate.y)) continue;
      const dist = Math.hypot(b.x - candidate.x, b.y - candidate.y);
      if (dist < nearest) { nearest = dist; prey = candidate; }
    }
    if (prey) predationTargets.set(b, prey);
  }
  if (!prey) return false;
  const distance = Math.hypot(prey.x - b.x, prey.y - b.y);
  if (!isWildTarget(prey) || isInSafeZone(world, prey.x, prey.y) || distance > 280 ||
      b.preyCd <= 0 || Math.hypot(b.x - b.homeX, b.y - b.homeY) > 250) {
    predationTargets.delete(b);
    return false;
  }
  if (distance > 30) {
    stepToward(world, b, prey.x, prey.y, b.speed * dt * 1.15);
  } else if (b.atkCd <= 0) {
    b.atkCd = 1.1;
    Ranching.damageWildBeast(game, prey, b.dmg, b, { predation: true });
  }
  return true;
}

function stepRevenge(game, world, b, dt) {
  b.revengeTimer = Math.max(0, b.revengeTimer - dt);
  if (!b.revengeTimer || b.knockedOut) {
    b.hostileRevenge = false;
    b.revengeTarget = null;
    b.revengeTimer = 0;
    return false;
  }
  let target = b.revengeTarget;
  if (!target || target.dead || target.downed || !(target.hp > 0) || target.away || target.onExpedition ||
      (target.layer && target.layer !== 'surface')) target = game.player;
  if (!target || target.downed || target.hp <= 0) return true;
  b.panicked = false;
  const dist = Math.hypot(target.x - b.x, target.y - b.y);
  if (dist > 31) {
    stepToward(world, b, target.x, target.y, Math.min(dist, b.speed * dt * 1.2), BEAST_SPECIES[b.speciesId].flying);
  } else if (b.atkCd <= 0) {
    b.atkCd = 1.05;
    CombatAnim.triggerStrike(b, { angle: Math.atan2(target.y - b.y, target.x - b.x), weaponType: 'melee' });
    hitFriendlyTarget(game, target, { x: b.x, y: b.y, dmg: b.dmg, name: b.name, typeId: 'beast_wild' }, getPlayerStats(game));
  }
  return true;
}

export function updateBeasts(game, dt) {
  if (game.multiplayer?.connected && !game.multiplayer.isHost) {
    for (const b of game.beasts || []) {
      if (b.id === game.player?.mountId) {
        b.x = game.player.x;
        b.y = game.player.y;
      } else if (Number.isFinite(b._netX) && Number.isFinite(b._netY)) {
        b.x += (b._netX - b.x) * Math.min(1, dt * 6);
        b.y += (b._netY - b.y) * Math.min(1, dt * 6);
      }
    }
    return;
  }
  if (!Ranching.isRanchHost(game)) return;
  const world = game.getCurrentWorld();
  const enemies = game.getCurrentEnemies();
  const p = game.player;

  // 捕食可能移除列表中的另一只动物。
  for (const b of game.beasts.slice()) {
    if (!b || b._podLanding || b.dead || b.hp <= 0 || b.away || b.onExpedition || typeof b.speciesId !== 'string' || !Object.hasOwn(BEAST_SPECIES, b.speciesId)) continue;
    if (game.activeLayer === 'siege' && !isSiegeParticipant(game, b)) continue;
    const sp = BEAST_SPECIES[b.speciesId];
    if (sp.penAnimal && (game.activeLayer !== 'surface' || !Ranching.isRanchHost(game))) continue;
    b.atkCd = Math.max(0, (b.atkCd || 0) - dt);
    b.gatherCd = Math.max(0, (b.gatherCd || 0) - dt);
    b.hitFlash = Math.max(0, (b.hitFlash || 0) - dt);
    b.skillCd = Math.max(0, (b.skillCd || 0) - dt);
    b.waterCd = Math.max(0, (b.waterCd || 0) - dt);
    b.panicFloatCd = Math.max(0, (b.panicFloatCd || 0) - dt);

    // 正在被主角骑乘：坐标紧贴主角
    if (p.mountId === b.id && b.tamed) {
      b.x = p.x;
      b.y = p.y;
      b.hp = Math.min(b.maxHp, b.hp + dt * 2);
      continue;
    }

    if (b.tamed) {
      b.hp = Math.min(b.maxHp, b.hp + dt * 1.5);
      if (sp.penAnimal) {
        Ranching.stepHerdAnimal(game,world,b,dt,moveEntity);
        continue;
      }

      // 九色灵鹿被动【灵泉生机光环 (140px)】：自动润泽周围灵田（配合 strategy.js +50% 增速）并疗愈门人与掌门！
      if (game.activeLayer === 'surface' && b.speciesId === 'spirit_stag') {
        const btx = Math.floor(b.x / TILE_SIZE);
        const bty = Math.floor(b.y / TILE_SIZE);
        for (let dy = -5; dy <= 5; dy++) {
          for (let dx = -5; dx <= 5; dx++) {
            const nt = getTile(world, btx + dx, bty + dy, false);
            if (!nt?.tilled) continue;
            const dist = Math.hypot((btx + dx) * TILE_SIZE + 16 - b.x, (bty + dy) * TILE_SIZE + 16 - b.y);
            if (dist <= 140) {
              nt.watered = true;
              nt.moisture = 1.0;
              syncCropIndexForTile(world, nt);
            }
          }
        }
        for (const d of game.disciples) {
          if (d.hp > 0 && d.hp < d.maxHp && Math.hypot(d.x - b.x, d.y - b.y) <= 140) {
            d.hp = Math.min(d.maxHp, d.hp + dt * 3.5);
            d.mood = Math.min(100, d.mood + dt * 0.8);
          }
        }
        if (Math.hypot(p.x - b.x, p.y - b.y) <= 140) {
          p.hp = Math.min(p.maxHp, p.hp + dt * 1.2);
        }
        if (Math.random() < dt * 1.4) {
          game.spawnParticles(b.x + (Math.random() - 0.5) * 40, b.y + (Math.random() - 0.5) * 40, '#7ee8fa', 1);
        }
      }

      // 攻城战优先破门拆营或撕咬敌军
      if (game.activeLayer === 'siege' && game.squadOrder === 'charge' && !sp.flying) {
        const gateTile = !fortressBreached(world) ? findHostileBuilding(world, b.x, b.y, ['fortress_gate']) : null;
        const barrackTile = (!gateTile && enemies.length === 0) ? findHostileBuilding(world, b.x, b.y, ['enemy_barracks', 'arrow_turret', 'tesla_turret']) : null;
        const siegeTarget = gateTile || barrackTile;
        if (siegeTarget) {
          const bx = siegeTarget.x * TILE_SIZE + 16, by = siegeTarget.y * TILE_SIZE + 16;
          if (Math.hypot(bx - b.x, by - b.y) > 46) {
            stepTowardWithSiegeNav(game, world, b, bx, by, b.speed * dt, sp.flying);
          } else if (b.atkCd <= 0) {
            b.atkCd = 0.85;
            const sMult = b.speciesId === 'xuanwu' ? 2.5 : 1.3;
            damageHostileBuildingTile(game, siegeTarget, Math.round(b.dmg * sMult));
          }
          continue;
        }
      }

      const enemy = findNearestEnemy(enemies, b.x, b.y, game.activeLayer === 'siege'
        ? (game.squadOrder === 'charge' ? 560 : 34) : 240);
      if (enemy) {
        const dist = Math.hypot(enemy.x - b.x, enemy.y - b.y);
        if (dist > 34) {
          stepTowardWithSiegeNav(game, world, b, enemy.x, enemy.y, b.speed * dt, sp.flying);
        } else if (b.atkCd <= 0) {
          b.atkCd = 0.85;
          const mult = (game.hasTech('beast_taming') ? 1.25 : 1) * (game.hasPolicy('martial_dao') ? 1.25 : 1);
          damageEnemy(game, enemy, Math.round(b.dmg * mult), sp.color, b.x, b.y,{fromDefender:true});
        }
        continue;
      }

      // 驯服灵兽辅助采集产出 (表世界，玄铁蛮牛直运青石与玄铁原矿入库！)
      if (game.activeLayer === 'surface' && b.gatherCd <= 0) {
        b.gatherCd = b.speciesId === 'armored_ox' ? 12 : 14;
        if (b.speciesId === 'spirit_stag') {
          game.addItem('rice', 2, {campDelivery:true}); game.addItem('lingzhi', 1, {campDelivery:true});
          game.spawnFloat(b.x, b.y - 14, '灵鹿献瑞 +2灵稻 +1灵芝', '#7ee8fa');
        } else if (b.speciesId === 'armored_ox') {
          game.addItem('stone', 4, {campDelivery:true}); game.addItem('iron_ore', 3, {campDelivery:true});
          game.spawnFloat(b.x, b.y - 14, '蛮牛运矿 +4青石 +3玄铁矿', '#cbd5e1');
        } else if (b.speciesId === 'mecha_qilin') {
          game.addItem('spirit_stone', 2, {campDelivery:true});
          game.spawnFloat(b.x, b.y - 14, '麒麟聚灵 +2纯灵石', '#e9c46a');
        }
      }

      // 九色灵鹿主动润田 AI：巡视周边 12 格寻找缺水干裂的耕地，主动走去施放【甘霖润田】浇灌 3×3 灵田！
      if (game.activeLayer === 'surface' && b.speciesId === 'spirit_stag' && game.squadOrder !== 'hold') {
        const dryTile = findWorkTile(world, b.x, b.y, 12, (t) => t.tilled && !t.watered);
        if (dryTile) {
          const tx = dryTile.x * TILE_SIZE + 16, ty = dryTile.y * TILE_SIZE + 16;
          if (Math.hypot(tx - b.x, ty - b.y) > 52) {
            stepToward(world, b, tx, ty, b.speed * dt, sp.flying);
          } else if (b.waterCd <= 0) {
            b.waterCd = 3.5;
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const nt = getTile(world, dryTile.x + dx, dryTile.y + dy, false);
                if (nt?.tilled) {
                  nt.watered = true;
                  nt.moisture = 1.0;
                  markTileDirty(world, nt);
                  syncCropIndexForTile(world, nt);
                }
              }
            }
            game.effects.push({ type: 'shockwave', x: tx, y: ty, radius: 64, life: 0.45, maxLife: 0.45, color: '#38bdf8' });
            game.spawnParticles(tx, ty, '#7ee8fa', 12, { gravity: 140, vyBias: -70 });
            game.spawnFloat(b.x, b.y - 20, '灵鹿甘霖润田', '#7ee8fa');
          }
          continue;
        }
      }

      // 跟随主角
      const distP = Math.hypot(p.x - b.x, p.y - b.y);
      if (distP > 95 && (game.squadOrder === 'follow' || (game.activeLayer === 'siege' && game.squadOrder !== 'hold'))) {
        const prevBx = b.x, prevBy = b.y;
        stepToward(world, b, p.x, p.y, b.speed * dt, sp.flying);
        if (!sp.flying && Math.hypot(b.x - prevBx, b.y - prevBy) > 0.2) {
          nudgeTileSway(game, world, b.x, b.y, b.x - prevBx, b.y - prevBy, 0.85);
        }
      }
    } else if (game.activeLayer === 'surface') {
      // v3.3.1 双轨硬核野生灵兽生态行为（麻醉昏迷/衰减苏醒/引怪守护/和平受惊/进食消化/牧场温顺安居）
      const spec = ensureBeastTameFields(b);
      b._startleFloatCd = Math.max(0, (b._startleFloatCd || 0) - dt);
      const btx = Math.floor(b.x / TILE_SIZE);
      const bty = Math.floor(b.y / TILE_SIZE);
      const bRoom = getMultiBlockRoomAt(world, btx, bty);
      const inPasture = (bRoom?.type || bRoom?.kind) === 'pasture';
      b.inPasture = inPasture;

      if (!Number.isFinite(b.homeX)) b.homeX = b.x;
      if (!Number.isFinite(b.homeY)) b.homeY = b.y;
      if (b.protectionTrustCd > 0) b.protectionTrustCd = Math.max(0, b.protectionTrustCd - dt);

      // 和平灵兽先判定惊吓，再结算本帧进食，避免最后一帧受惊仍获得信任。
      if (b.eatTimer > 0 && b.tameMode === 'knockout') {
        b.eatTimer = b.eatTimer <= dt + 1e-9 ? 0 : b.eatTimer - dt;
      } else if (b.eatTimer <= 0 && b.feedCd > 0) {
        b.feedCd = b.feedCd <= dt + 1e-9 ? 0 : b.feedCd - dt;
      }
      if (b.fleeTimer > 0) {
        b.fleeTimer = Math.max(0, b.fleeTimer - dt);
      }
      if (b.enragedTimer > 0) {
        b.enragedTimer = Math.max(0, b.enragedTimer - dt);
      }

      if (b.hostileRevenge && Ranching.isRanchHost(game) && stepRevenge(game, world, b, dt)) continue;

      // 分支 1：已麻醉击晕倒地（knockedOut）— 眩晕值缓慢衰减、引诱游荡妖魔来袭、归零即苏醒暴怒！
      if (b.knockedOut) {
        b.vx = 0;
        b.vy = 0;
        b.panicked = false;
        const torporDecay = inPasture ? 2.5 : 4.2;
        b.torpor = Math.max(0, (b.torpor || 0) - dt * torporDecay);
        if (Math.random() < dt * 2.4) {
          game.spawnParticles?.(b.x + (Math.random() - 0.5) * 16, b.y - 12, '#c084fc', 1);
        }
        if (b.torpor <= 0) {
          b.knockedOut = false;
          b.eatTimer = 0;
          b.fleeTimer = 0;
          b.enragedTimer = 8.0;
          game.spawnParticles?.(b.x, b.y - 6, '#ef4444', 12);
          game.spawnFloat?.(b.x, b.y - 22, '苏醒暴怒!', '#ef4444');
          game.toast?.(`【${b.name}】从麻醉中苏醒并陷入暴怒！`, 'warn');
        } else {
          // 昏迷血气与灵香吸引周边游荡敌怪前来偷袭（必须守护昏迷猛兽保住驯化品质！）
          for (const en of enemies) {
            if (!en || en.hp <= 0 || en.isBoss || en.isRiftEnemy) continue;
            const dEn = Math.hypot(en.x - b.x, en.y - b.y);
            if (dEn <= 280) {
              en.investigateTarget = { x: b.x, y: b.y, timer: 4.0, kind: 'knocked_beast', beastId: b.id };
              if (dEn <= 240) en.aggro = true;
            }
          }
        }
        continue;
      }

      // 清醒态残留眩晕值自然消退
      if (b.torpor > 0) {
        b.torpor = Math.max(0, b.torpor - dt * 2.8);
      }
      if (stepPredator(game, world, b, dt)) continue;

      // 和平灵兽警觉判定：主角在 skittishRadius 内冲刺 / 高噪音 / 飞速逼近（非潜行）立即受惊逃跑！
      const distP = Math.hypot(p.x - b.x, p.y - b.y);
      if (b.tameMode === 'peaceful' && b.fleeTimer <= 0) {
        const baseSkittish = b.skittishRadius || spec.skittishRadius || 155;
        const effSkittish = inPasture ? Math.round(baseSkittish * 0.45) : baseSkittish;
        const playerStartling = !p.stealth && (
          (p.dashTimer || 0) > 0 ||
          (game.noiseLevel || 0) >= 35 ||
          Boolean(p._movingFast) ||
          Boolean(p.mountId)
        );
        if (effSkittish > 0 && distP <= effSkittish && playerStartling) {
          startlePeacefulBeast(game, b, p.x, p.y, 'movement');
        }
      }

      // 分支 2：正在静心进食（3s 进食态）
      if (b.eatTimer > 0) {
        b.vx = 0;
        b.vy = 0;
        b.panicked = false;
        b.eatTimer = b.eatTimer <= dt + 1e-9 ? 0 : b.eatTimer - dt;
        if (b.eatTimer === 0) finishPeacefulMeal(game, b);
        if (Math.random() < dt * 2.5) {
          game.spawnParticles?.(b.x + (Math.random() - 0.5) * 14, b.y - 8, '#69db7c', 1);
        }
        continue;
      }

      // 脱离家域后持续返航，直到进入内圈再重新选取漫步方向。
      const homeDist = Math.hypot(b.homeX - b.x, b.homeY - b.y);
      if (inPasture || homeDist < 130) {
        if (b.returningHome) b.wanderTimer = 0;
        b.returningHome = false;
      } else if (homeDist > 256) {
        b.returningHome = true;
      }
      if (b.returningHome) {
        b.panicked = false;
        b.vx = (b.homeX - b.x) / homeDist * b.speed;
        b.vy = (b.homeY - b.y) / homeDist * b.speed;
        moveEntity(world, b, b.vx * dt, b.vy * dt, sp.flying);
        continue;
      }

      // 分支 3：受惊逃窜 / 高眩晕惊慌逃跑
      if (b.fleeTimer > 0) {
        b.panicked = true;
        const srcX = Number.isFinite(b._fleeFromX) ? b._fleeFromX : p.x;
        const srcY = Number.isFinite(b._fleeFromY) ? b._fleeFromY : p.y;
        const fleeAng = Math.atan2(b.y - srcY, b.x - srcX);
        b.vx = Math.cos(fleeAng) * b.speed * 1.42;
        b.vy = Math.sin(fleeAng) * b.speed * 1.42;
        const prevBx = b.x, prevBy = b.y;
        moveEntity(world, b, b.vx * dt, b.vy * dt, sp.flying);
        if (!sp.flying && Math.hypot(b.x - prevBx, b.y - prevBy) > 0.2) {
          nudgeTileSway(game, world, b.x, b.y, b.vx, b.vy, 1.0);
        }
        if (Math.random() < dt * 6) {
          game.spawnParticles?.(b.x, b.y + 8, '#d6d3d1', 1, { gravity: 140, vyBias: -35, size: 2 });
        }
        continue;
      }

      // 分支 4：猛兽激怒反扑主角（若眩晕值 >= 75% 则转为惊慌逃窜）
      if (b.enragedTimer > 0 && b.tameMode === 'knockout') {
        if (b.torpor >= b.maxTorpor * 0.75) {
          b.fleeTimer = Math.max(b.fleeTimer || 0, 4.5);
          b.enragedTimer = 0;
          b._fleeFromX = p.x;
          b._fleeFromY = p.y;
        } else {
          b.panicked = false;
          if (distP > 34) {
            stepToward(world, b, p.x, p.y, b.speed * 1.18 * dt, sp.flying);
          } else if (b.atkCd <= 0) {
            b.atkCd = 1.05;
            CombatAnim.triggerStrike(b, { angle: Math.atan2(p.y - b.y, p.x - b.x), weaponType: 'melee' });
            hitFriendlyTarget(game, p, {
              dmg: Math.max(8, Math.round((b.dmg || 20) * 0.65)),
              x: b.x,
              y: b.y,
              name: b.name,
              typeId: 'beast_wild',
            }, getPlayerStats(game));
          }
          continue;
        }
      }

      // 分支 5：血月降临时野外灵兽受惊逃难（安全牧场内保持镇定！）
      if (game.isBloodMoon && !inPasture) {
        b.panicked = true;
        const nearThreat = findNearestEnemy(enemies, b.x, b.y, 260) || (distP < 280 ? p : null);
        if (nearThreat) {
          const fleeAng = Math.atan2(b.y - nearThreat.y, b.x - nearThreat.x);
          b.vx = Math.cos(fleeAng) * b.speed * 1.35;
          b.vy = Math.sin(fleeAng) * b.speed * 1.35;
          if (b.panicFloatCd <= 0) {
            b.panicFloatCd = 7.5;
            game.spawnFloat(b.x, b.y - 18, '血月受惊逃散', '#fca5a5');
            game.spawnParticles(b.x, b.y, '#fca5a5', 4);
          }
        } else {
          b.wanderTimer -= dt;
          if (b.wanderTimer <= 0) {
            b.wanderTimer = 1.2 + Math.random() * 1.8;
            const outAng = Math.atan2(b.y - world.spawnY * TILE_SIZE, b.x - world.spawnX * TILE_SIZE) + (Math.random() - 0.5) * 0.9;
            b.vx = Math.cos(outAng) * b.speed * 1.1;
            b.vy = Math.sin(outAng) * b.speed * 1.1;
          }
        }
        moveEntity(world, b, b.vx * dt, b.vy * dt, sp.flying);
      } else {
        b.panicked = false;
        if (!inPasture) {
          const ecoRes = updateWildBeastEcology(game, b, dt, { world });
          if (ecoRes?.handledMove) continue;
        }
        // 野生灵兽漫步（牧场内温顺留居牧场中心附近，其余按 homeX/homeY 优雅栖息）
        b.wanderTimer -= dt;
        if (b.wanderTimer <= 0) {
          b.wanderTimer = inPasture ? (2.8 + Math.random() * 3.5) : (2 + Math.random() * 3.5);
          let a = Math.random() * Math.PI * 2;
          if (inPasture && bRoom) {
            const box = bRoom.bounds || bRoom;
            const pcx = Number.isFinite(bRoom.cx) ? (bRoom.cx * TILE_SIZE + 16)
              : Number.isFinite(box.minX) ? (((box.minX + box.maxX) * 0.5) * TILE_SIZE + 16)
                : Number.isFinite(box.x) ? ((box.x + (box.w || 2) * 0.5) * TILE_SIZE) : b.x;
            const pcy = Number.isFinite(bRoom.cy) ? (bRoom.cy * TILE_SIZE + 16)
              : Number.isFinite(box.minY) ? (((box.minY + box.maxY) * 0.5) * TILE_SIZE + 16)
                : Number.isFinite(box.y) ? ((box.y + (box.h || 2) * 0.5) * TILE_SIZE) : b.y;
            if (Math.hypot(pcx - b.x, pcy - b.y) > 48) {
              a = Math.atan2(pcy - b.y, pcx - b.x);
            }
          } else if (typeof b.homeX === 'number' && Math.hypot(b.homeX - b.x, b.homeY - b.y) > 130) {
            a = Math.atan2(b.homeY - b.y, b.homeX - b.x);
          }
          const wanderMult = inPasture ? 0.28 : 0.45;
          b.vx = Math.cos(a) * b.speed * wanderMult;
          b.vy = Math.sin(a) * b.speed * wanderMult;
        }
        const prevBx = b.x, prevBy = b.y;
        moveEntity(world, b, b.vx * dt, b.vy * dt, sp.flying);
        if (!sp.flying && Math.hypot(b.x - prevBx, b.y - prevBy) > 0.2) {
          nudgeTileSway(game, world, b.x, b.y, b.vx, b.vy, 0.75);
        }
      }
    }
  }
}

function finishPeacefulMeal(game, beast) {
  const meal = beast.pendingMeal;
  beast.pendingMeal = null;
  if (beast.tameMode !== 'peaceful' || beast.fleeTimer > 0 || !Number.isFinite(meal?.gain) || meal.gain <= 0) return;
  if (meal.isPremium) beast.tameQuality = Math.min(100, beast.tameQuality + 12);
  beast.tameProgress = Math.min(beast.tameReq, (beast.tameProgress || 0) + meal.gain);
  if (beast.tameProgress >= beast.tameReq) {
    completeBeastTaming(game, beast);
  } else {
    const pct = Math.round(100 * beast.tameProgress / beast.tameReq);
    game.spawnFloat?.(beast.x, beast.y - 18, `信任 ${pct}%${meal.inPasture ? ' · 牧场加持' : ''}`, '#69db7c');
  }
}

/** v3.3.1 驯服满值神魂认主结算：金色契约阵特效 + 按驯化品质永久赋予 天品极资(+25%) / 灵品(+10%) / 凡品(+0%) 成长加成！ */
function completeBeastTaming(game, beast) {
  if (!beast || beast.tamed) return;
  const sp = BEAST_SPECIES[beast.speciesId] || {};
  const quality = Math.max(0, Math.min(100, Number.isFinite(beast.tameQuality) ? beast.tameQuality : 100));
  let tameTier = 'mortal';
  let tameTierName = '凡品';
  let statMult = 1.0;
  if (quality >= 85) {
    tameTier = 'celestial';
    tameTierName = '天品极资';
    statMult = 1.25;
  } else if (quality >= 55) {
    tameTier = 'spirit';
    tameTierName = '灵品';
    statMult = 1.10;
  }

  beast.tamed = true;
  beast.markedForHunt = beast.hostileRevenge = false;
  beast.revengeTimer = 0;
  beast.revengeTarget = null;
  beast.tameProgress = beast.tameReq;
  beast.knockedOut = false;
  beast.torpor = 0;
  beast.fleeTimer = 0;
  beast.enragedTimer = 0;
  beast.eatTimer = 0;
  beast.feedCd = 0;
  beast.panicked = false;
  beast.tameQuality = quality;
  beast.tameTier = tameTier;
  beast.tameTierName = tameTierName;
  beast.tameStatMult = statMult;
  if (sp.penAnimal) {
    beast.aiMode = 'pasture';
    beast.returningStock = true;
    beast.driveBlocked = false;
  }

  if (!beast._tameTierApplied) {
    beast._tameTierApplied = true;
    const baseHp = sp.hp || beast.maxHp || 120;
    const baseDmg = sp.dmg || beast.dmg || 15;
    const baseSpd = sp.speed || beast.speed || 100;
    beast.maxHp = Math.round(baseHp * statMult);
    beast.hp = beast.maxHp;
    beast.dmg = Math.round(baseDmg * statMult);
    beast.speed = Math.round(baseSpd * statMult);
  }

  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.tamedCount = (game.stats.tamedCount || 0) + 1;

  const bonusTag = statMult > 1 ? ` +${Math.round((statMult - 1) * 100)}%` : '';
  game.effects?.push?.({ type: 'shockwave', x: beast.x, y: beast.y, radius: 118, life: 0.65, maxLife: 0.65, color: '#e9c46a' });
  game.effects?.push?.({ type: 'shockwave', x: beast.x, y: beast.y, radius: 68, life: 0.45, maxLife: 0.45, color: '#fef08a' });
  game.spawnParticles?.(beast.x, beast.y - 6, '#e9c46a', 24, { gravity: 140, vyBias: -85 });
  game.spawnFloat?.(beast.x, beast.y - 26, `神魂认主 · ${tameTierName}${bonusTag}`, '#e9c46a');
  game.audio?.play?.('tame');
  if (sp.penAnimal) {
    const hasPen = game.ranch?.pens?.some(p => p.enclosed && p.allowedSpecies.includes(beast.speciesId));
    game.toast?.(`${beast.name} · ${beast.sex === 'M' ? '雄' : '雌'}已结契，${hasPen ? '正沿路归栏' : '正在归山。围好牧栏并立标志牌可安置'}。`, 'good');
  } else {
    game.toast?.(`神魂认主！成功驯服【${beast.name}】（${tameTierName}${bonusTag}）！按 R 骑乘，按 Q 施展灵兽绝技！`, 'good');
  }
  game.addLog?.(`神魂认主！驯服山海灵兽【${beast.name}】（${tameTierName}${bonusTag}，驯化品质 ${Math.round(quality)}%），已正式加入宗门！`, 'gold');
}

export function requestBeastFeeding(game, beast, foodId) {
  if (!beast || beast.tamed) return { ok: false, reason: 'invalid' };
  const spec = getBeastTameSpec(beast.speciesId);
  const food = resolveBeastFoodFromInv(game, spec, foodId);
  if (!food && !game.multiplayer?.connected) return feedOrTameBeast(game, beast, 50, true, { foodId });
  if (!food) {
    game.toast?.('缺少适合该灵兽的食物。', 'warn');
    return { ok: false, reason: 'no_food' };
  }
  return dispatchNetCommand(game, 'ranching:feed', { beastId: beast.id, foodId: food.itemId, tamed: false }, {
    onAck: res => { if (!res.ok) game.toast?.('灵兽暂时无法进食，食物已退回。', 'warn'); },
  });
}

export function feedOrTameBeast(game, beast, amount = 45, viaFood = true, opts = {}) {
  if (game?.isHost === false || (game?.multiplayer?.connected && !game.multiplayer.isHost)) {
    return { ok: false, reason: 'host_only' };
  }
  if (!game || !beast || beast.tamed || beast.hp <= 0) {
    return { ok: false, reason: 'invalid' };
  }
  if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: 'invalid_amount' };
  const spec = ensureBeastTameFields(beast);

  // 彻底废除麻醉镖直接涨驯服度的旧通道：viaFood === false 严格转入眩晕累计！
  if (!viaFood) {
    return applyTranqTorporHit(game, beast, amount);
  }

  const world = game.getCurrentWorld?.() || game.worlds?.surface;
  const btx = Math.floor(beast.x / TILE_SIZE);
  const bty = Math.floor(beast.y / TILE_SIZE);
  const bRoom = world ? getMultiBlockRoomAt(world, btx, bty) : null;
  const inPasture = (bRoom?.type || bRoom?.kind) === 'pasture';
  beast.inPasture = inPasture;
  const pastureMult = inPasture ? 1.5 : 1.0;

  // 轨道 A：猛兽/攻击型灵兽（tameMode === 'knockout'）— 未击晕严禁喂食，直接怒吼击退！
  if (beast.tameMode === 'knockout') {
    if (!beast.knockedOut) {
      beast.enragedTimer = Math.max(beast.enragedTimer || 0, 6.5);
      const p = game.player;
      if (p) {
        const pushAng = Math.atan2(p.y - beast.y, p.x - beast.x);
        p.kbVx = (p.kbVx || 0) + Math.cos(pushAng) * 210;
        p.kbVy = (p.kbVy || 0) + Math.sin(pushAng) * 210;
        hitFriendlyTarget(game, p, {
          dmg: Math.max(6, Math.round((beast.dmg || 20) * 0.45)),
          x: beast.x,
          y: beast.y,
          name: beast.name,
          typeId: 'beast_wild',
        }, getPlayerStats(game));
      }
      game.effects?.push?.({ type: 'shockwave', x: beast.x, y: beast.y, radius: 68, life: 0.34, maxLife: 0.34, color: '#ef4444' });
      game.spawnParticles?.(beast.x, beast.y - 6, '#f97316', 10);
      game.spawnFloat?.(beast.x, beast.y - 22, '暴怒拒食!', '#ef4444');
      game.audio?.play?.('hurt');
      game.toast?.('野性未驯，需先以镇魂麻醉镖击晕！', 'warn');
      return { ok: false, reason: 'must_knockout_first', knockedBack: true };
    }
    if ((beast.feedCd || 0) > 0) {
      game.toast?.(`【${beast.name}】正在消化灵食（还需 ${beast.feedCd.toFixed(1)} 秒）`, 'info');
      return { ok: false, reason: 'digestion_cd', remainingCd: beast.feedCd };
    }
    const foodChoice = resolveBeastFoodFromInv(game, spec, opts?.foodId || null, opts?.isolatedFood);
    if (!foodChoice) {
      game.toast?.(`请携带【${getBeastFoodLabel(spec.favFood)}】或选中珍馐【${getBeastFoodLabel(spec.premiumFood)}】投喂昏迷的【${beast.name}】。`, 'warn');
      return { ok: false, reason: 'no_food', needFood: spec.favFood, premiumFood: spec.premiumFood };
    }
    if (!payBeastFood(game,foodChoice,opts)) return {ok:false,reason:'no_food'};
    beast.eatTimer = 2.0;
    beast.feedCd = 3.5;
    if (foodChoice.isPremium) {
      beast.tameQuality = Math.min(100, (beast.tameQuality ?? 100) + 12);
    }
    const techBoost = game.hasTech?.('beast_taming') ? 1.35 : 1.0;
    const foodMult = foodChoice.isPremium ? 1.45 : 1.0;
    const gain = amount * techBoost * foodMult * pastureMult;
    beast.tameProgress = Math.min(beast.tameReq, (beast.tameProgress || 0) + gain);
    game.spawnParticles?.(beast.x, beast.y - 4, foodChoice.isPremium ? '#e9c46a' : '#38f9d7', 10);
    if (beast.tameProgress >= beast.tameReq) {
      completeBeastTaming(game, beast);
      return {
        ok: true,
        tamed: true,
        tier: beast.tameTier,
        tierName: beast.tameTierName,
        quality: beast.tameQuality,
        consumed: foodChoice.itemId,
        isPremium: foodChoice.isPremium,
        pastureBonus: inPasture,
      };
    }
    const pct = Math.round((beast.tameProgress / Math.max(1, beast.tameReq)) * 100);
    game.spawnFloat?.(beast.x, beast.y - 18, `驯服 ${pct}%${inPasture ? ' · 牧场加持' : ''}`, foodChoice.isPremium ? '#e9c46a' : '#c084fc');
    return {
      ok: true,
      tamed: false,
      progress: beast.tameProgress,
      pct,
      consumed: foodChoice.itemId,
      isPremium: foodChoice.isPremium,
      pastureBonus: inPasture,
    };
  }

  // 轨道 B：和平灵兽（tameMode === 'peaceful'）— 需轻步未受惊、真实消耗背包食物、进入 3s 进食 + 5s 消化 CD！
  if ((beast.fleeTimer || 0) > 0) {
    game.toast?.(`【${beast.name}】正受惊逃离，请稍候轻步靠近！`, 'warn');
    return { ok: false, reason: 'fleeing', fleeTimer: beast.fleeTimer };
  }
  if ((beast.eatTimer || 0) > 0 || (beast.feedCd || 0) > 0) {
    const waitSec = beast.eatTimer > 0 ? (beast.eatTimer + (beast.feedCd || 0)) : beast.feedCd;
    game.toast?.(`【${beast.name}】正在进食消化中（还需 ${waitSec.toFixed(1)} 秒）`, 'info');
    return { ok: false, reason: 'digestion_cd', remainingCd: waitSec };
  }
  const foodChoice = resolveBeastFoodFromInv(game, spec, opts?.foodId || null, opts?.isolatedFood);
  if (!foodChoice) {
    game.toast?.(`请携带【${getBeastFoodLabel(spec.favFood)}】或选中珍馐【${getBeastFoodLabel(spec.premiumFood)}】投喂【${beast.name}】。`, 'warn');
    return { ok: false, reason: 'no_food', needFood: spec.favFood, premiumFood: spec.premiumFood };
  }
  if (!payBeastFood(game,foodChoice,opts)) return {ok:false,reason:'no_food'};
  beast.eatTimer = 3.0;
  beast.feedCd = 5.0;
  beast.vx = 0;
  beast.vy = 0;
  const techBoost = game.hasTech?.('beast_taming') ? 1.35 : 1.0;
  const foodMult = foodChoice.isPremium ? 1.45 : 1.0;
  beast.pendingMeal = { gain: amount * techBoost * foodMult * pastureMult, isPremium: foodChoice.isPremium, inPasture };
  game.spawnParticles?.(beast.x, beast.y - 4, '#69db7c', 10);
  const pct = Math.round((beast.tameProgress / Math.max(1, beast.tameReq)) * 100);
  return {
    ok: true,
    tamed: false,
    progress: beast.tameProgress,
    pct,
    consumed: foodChoice.itemId,
    isPremium: foodChoice.isPremium,
    pastureBonus: inPasture,
  };
}

// 命中阈值即切换，避免同帧的多发弹道穿透转场；倍率和预警只由招式引擎结算。
function checkBossPhase2(game, en) {
  if (!en.isBoss || en.phase >= 2 || en.hp <= 0) return;
  const config = BossPatterns.BOSS_PATTERN_CONFIGS[en.typeId] ?? BossPatterns.BOSS_PATTERN_CONFIGS.boss_bronze;
  if (en.hp >= en.maxHp * config.phase2Threshold) return;
  const result = BossPatterns.updateBossPattern(game, en, null, 0);
  if (result.event !== 'phase2_triggered') return;
  en.stunTimer = en.vulnerableTimer = 0;

  // 白骨尸煞坛尸皇二阶段狂暴：额外召唤 2 只狂奔魔尸亲卫扑杀！
  if (en.siegeTheme === 'undead' && game.activeLayer === 'siege') {
    const list = game.getCurrentEnemies();
    for (let u = 0; u < 2 && list.length < 24; u++) {
      const rz = createEnemy('runner_zombie', en.x + (u === 0 ? -36 : 36), en.y + (u === 0 ? -24 : 24), 1.15);
      rz.aggro = true;
      rz.siegeTheme = 'undead';
      list.push(rz);
    }
    game.spawnFloat(en.x, en.y - 56, '唤起白骨亲卫！', '#a855f7');
  }

}

// =========================================================================
// Boss 地面预警攻击系统 (game.telegraphs + updateTelegraphs)
// =========================================================================
export function spawnBossTelegraph(game, en, target, opts = null) {
  if (!game || !en || !target) return null;
  if (!Array.isArray(game.telegraphs)) game.telegraphs = [];
  if (game.telegraphs.length >= 10) return null;

  const ang = Math.atan2(target.y - en.y, target.x - en.x);
  const windup = en.enraged ? 1.05 : 1.38;
  const dmg = Math.round(en.dmg * (en.enraged ? 1.3 : 1.1));
  const theme = en.siegeTheme || '';
  const created = [];
  const pushTg = (obj) => {
    const entry = {
      timer: windup,
      maxTimer: windup,
      dmg,
      sourceId: en.id,
      sourceEnemy: en,
      originX: en.x,
      originY: en.y,
      layer: game.activeLayer,
      ...obj,
      type: obj.kind,
      shape: obj.kind,
      spread: obj.halfAngle ? obj.halfAngle * 2 : undefined,
      element: obj.effectType === 'frost' ? 'ice' : obj.effectType,
    };
    game.telegraphs.push(entry);
    created.push(entry);
  };

  // v3.2.1 秘境魔将 / 守护山灵 / 常规表世界 Boss 三色清晰 0.9s 几何预警技（红扇斩 cone / 琥珀震荡环 ring / 紫红冲锋双轨 rail）
  const explicitPattern = opts?.pattern;
  const useTriPattern = explicitPattern === 'cone' || explicitPattern === 'ring' || explicitPattern === 'rail'
    || !!en.isRiftBoss || !!en.isRiftEnemy || !!en.isGuardian
    || (!theme && en.typeId !== 'boss_crystal_dragon' && en.typeId !== 'boss_deerclops' && en.typeId !== 'boss_cosmic_deity');

  if (useTriPattern) {
    const patterns = ['cone', 'ring', 'rail'];
    const pat = (explicitPattern && patterns.includes(explicitPattern))
      ? explicitPattern
      : patterns[(en._tgTriStep = (en._tgTriStep ?? -1) + 1) % 3];
    const crispWindup = 0.9;
    if (pat === 'cone') {
      pushTg({
        kind: 'cone',
        x: en.x, y: en.y,
        angle: ang, halfAngle: 0.52, radius: 225,
        timer: crispWindup, maxTimer: crispWindup,
        color: '#ef4444', effectType: 'slash', label: '红扇斩',
      });
    } else if (pat === 'ring') {
      pushTg({
        kind: 'ring',
        x: en.x, y: en.y,
        innerRadius: 56, radius: 176, outerRadius: 176,
        timer: crispWindup, maxTimer: crispWindup,
        color: '#f59e0b', effectType: 'fire', label: '琥珀震荡环',
      });
    } else {
      const railLen = 320;
      pushTg({
        kind: 'rail',
        x: en.x, y: en.y,
        x2: en.x + Math.cos(ang) * railLen,
        y2: en.y + Math.sin(ang) * railLen,
        angle: ang, length: railLen, width: 48, railGap: 20,
        timer: crispWindup, maxTimer: crispWindup,
        color: '#d946ef', effectType: 'charge', label: '紫红冲锋双轨',
      });
    }
    game.audio?.play?.('boss_telegraph');
    return created[0] || null;
  }

  if (en.typeId === 'boss_crystal_dragon') {
    en._tgStep = ((en._tgStep || 0) + 1) % 2;
    if (en._tgStep === 0) {
      pushTg({
        kind: 'cone', x: en.x, y: en.y, angle: ang, halfAngle: 0.44, radius: 245,
        color: '#38bdf8', effectType: 'frost', label: '寒晶吐息',
      });
    } else {
      const pts = [
        [target.x, target.y],
        [target.x + Math.cos(ang + 1.3) * 88, target.y + Math.sin(ang + 1.3) * 88],
        [target.x + Math.cos(ang - 1.3) * 88, target.y + Math.sin(ang - 1.3) * 88],
      ];
      for (const [cx, cy] of pts) {
        pushTg({
          kind: 'circle', x: cx, y: cy, radius: 66,
          color: '#7dd3fc', effectType: 'frost', label: '落晶陨星',
        });
      }
    }
  } else if (theme === 'sword') {
    for (let k = -1; k <= 1; k++) {
      pushTg({
        kind: 'circle',
        x: target.x + Math.cos(ang + k * 0.75) * (k === 0 ? 0 : 82),
        y: target.y + Math.sin(ang + k * 0.75) * (k === 0 ? 0 : 82),
        radius: 62, color: '#38bdf8', effectType: 'sword', label: '万剑落阵',
      });
    }
  } else if (theme === 'mojia') {
    const len = 155;
    pushTg({
      kind: 'line', x: target.x - len, y: target.y, x2: target.x + len, y2: target.y, width: 34,
      color: '#22d3ee', effectType: 'lightning', label: '十字雷柱',
    });
    pushTg({
      kind: 'line', x: target.x, y: target.y - len, x2: target.x, y2: target.y + len, width: 34,
      color: '#22d3ee', effectType: 'lightning', label: '十字雷柱',
    });
  } else if (theme === 'corp') {
    const pts = [
      [target.x, target.y],
      [target.x + 86, target.y - 44],
      [target.x - 86, target.y + 44],
    ];
    for (const [cx, cy] of pts) {
      pushTg({
        kind: 'circle', x: cx, y: cy, radius: 74,
        color: '#f97316', effectType: 'fire', label: '熔岩重炮',
      });
    }
  } else if (theme === 'undead') {
    pushTg({
      kind: 'circle', x: target.x, y: target.y, radius: 78,
      color: '#a855f7', effectType: 'poison', label: '尸煞毒爆',
    });
    pushTg({
      kind: 'circle', x: en.x, y: en.y, radius: 118,
      color: '#84cc16', effectType: 'poison', label: '腐毒爆发',
    });
  } else if (theme === 'tianting' || en.typeId === 'boss_cosmic_deity') {
    const beamLen = 360;
    pushTg({
      kind: 'line', x: en.x, y: en.y,
      x2: en.x + Math.cos(ang) * beamLen, y2: en.y + Math.sin(ang) * beamLen,
      width: 36, color: '#38f9d7', effectType: 'cosmic', label: '星穹射线',
    });
    pushTg({
      kind: 'circle', x: target.x, y: target.y, radius: 68,
      color: '#fde047', effectType: 'cosmic', label: '天罚陨光',
    });
  } else if (theme === 'merchant') {
    pushTg({
      kind: 'circle', x: target.x, y: target.y, radius: 68,
      color: '#e9c46a', effectType: 'fire', label: '金轮镇压',
    });
    pushTg({
      kind: 'circle', x: target.x + Math.cos(ang) * 76, y: target.y + Math.sin(ang) * 76, radius: 60,
      color: '#f59e0b', effectType: 'fire', label: '金轮镇压',
    });
  } else if (en.typeId === 'boss_deerclops') {
    pushTg({
      kind: 'cone', x: en.x, y: en.y, angle: ang, halfAngle: 0.46, radius: 225,
      color: '#7dd3fc', effectType: 'frost', label: '玄冰咆哮',
    });
  } else {
    pushTg({
      kind: 'circle', x: target.x, y: target.y, radius: 74,
      color: '#f59e0b', effectType: 'fire', label: '震地重击',
    });
  }

  game.audio?.play?.('boss_telegraph');
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 <= 1e-4) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + dx * t), py - (y1 + dy * t));
}

function detonateTelegraph(game, tg) {
  const p = game.player;
  const pStats = getPlayerStats(game);
  const col = tg.color || '#ef4444';
  const isInShape = (ex, ey) => {
    if (tg.kind === 'circle') {
      return Math.hypot(ex - tg.x, ey - tg.y) <= (tg.radius || 68);
    }
    if (tg.kind === 'ring') {
      const d = Math.hypot(ex - tg.x, ey - tg.y);
      const inner = Number.isFinite(tg.innerRadius) ? tg.innerRadius : 52;
      const outer = Number.isFinite(tg.outerRadius) ? tg.outerRadius : (tg.radius || 176);
      return d >= inner && d <= outer;
    }
    if (tg.kind === 'cone') {
      const dist = Math.hypot(ex - tg.x, ey - tg.y);
      if (dist > (tg.radius || 220)) return false;
      let diff = Math.abs(Math.atan2(ey - tg.y, ex - tg.x) - (tg.angle || 0));
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      return diff <= (tg.halfAngle || 0.45);
    }
    if (tg.kind === 'line' || tg.kind === 'rail') {
      const halfW = (tg.width || (tg.kind === 'rail' ? 48 : 34)) * 0.5;
      return pointToSegmentDist(ex, ey, tg.x, tg.y, tg.x2 ?? tg.x, tg.y2 ?? tg.y) <= halfW;
    }
    return false;
  };

  // 华丽引爆特效、震屏与音效
  game.addScreenShake?.(6.2);
  if (tg.effectType === 'lightning' || tg.effectType === 'cosmic') {
    game.audio?.play?.('lightning');
  } else if (tg.effectType === 'fire' || tg.effectType === 'charge') {
    game.audio?.play?.('cannon');
  } else if (tg.effectType === 'slash') {
    game.audio?.play?.('dash');
  } else {
    game.audio?.play?.('magic');
  }

  if (tg.kind === 'line' || tg.kind === 'rail') {
    const x2 = tg.x2 ?? tg.x, y2 = tg.y2 ?? tg.y;
    const ang = Number.isFinite(tg.angle) ? tg.angle : Math.atan2(y2 - tg.y, x2 - tg.x);
    if (tg.kind === 'rail') {
      const gap = (tg.railGap || 20) * 0.5;
      const px = -Math.sin(ang) * gap;
      const py = Math.cos(ang) * gap;
      game.effects.push({ type: 'lightning', x1: tg.x + px, y1: tg.y + py, x2: x2 + px, y2: y2 + py, life: 0.36, color: col });
      game.effects.push({ type: 'lightning', x1: tg.x - px, y1: tg.y - py, x2: x2 - px, y2: y2 - py, life: 0.36, color: col });
      if (tg.sourceEnemy && tg.sourceEnemy.hp > 0 && !tg.visualOnly && !tg.suppressDisplacement && !tg.isWarningOnly) {
        const cw = game.getCurrentWorld?.();
        if (cw) {
          // 双轨冲锋预警长 320px，分段保留原有冲锋距离与沿途碰撞。
          const dx = (x2 - tg.sourceEnemy.x) * 0.72;
          const dy = (y2 - tg.sourceEnemy.y) * 0.72;
          const parts = Math.ceil(Math.hypot(dx, dy) / (8 * MAX_MOVE_STEPS));
          if (parts <= 4) {
            for (let i = 0; i < parts; i++) moveEntity(cw, tg.sourceEnemy, dx / parts, dy / parts, false, true);
          }
        }
      }
    } else {
      game.effects.push({ type: 'lightning', x1: tg.x, y1: tg.y, x2, y2, life: 0.34, color: col });
      game.effects.push({ type: 'lightning', x1: tg.x, y1: tg.y - 2, x2, y2: y2 - 2, life: 0.22, color: '#ffffff' });
    }
    for (let s = 0; s <= 4; s++) {
      const t = s / 4;
      game.spawnParticles(tg.x + (x2 - tg.x) * t, tg.y + (y2 - tg.y) * t, col, 5, { gravity: 180, vyBias: -80 });
    }
  } else if (tg.kind === 'ring') {
    const rOut = tg.outerRadius || tg.radius || 176;
    game.effects.push({ type: 'shockwave', x: tg.x, y: tg.y, radius: rOut, life: 0.45, maxLife: 0.45, color: col });
    game.effects.push({ type: 'shockwave', x: tg.x, y: tg.y, radius: tg.innerRadius || 56, life: 0.35, maxLife: 0.35, color: '#fef08a' });
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      game.spawnParticles(tg.x + Math.cos(a) * (rOut * 0.7), tg.y + Math.sin(a) * (rOut * 0.7), col, 3, { gravity: 160, vyBias: -70 });
    }
  } else if (tg.kind === 'cone') {
    const midX = tg.x + Math.cos(tg.angle || 0) * ((tg.radius || 220) * 0.55);
    const midY = tg.y + Math.sin(tg.angle || 0) * ((tg.radius || 220) * 0.55);
    game.effects.push({ type: 'shockwave', x: midX, y: midY, radius: (tg.radius || 220) * 0.55, life: 0.42, maxLife: 0.42, color: col });
    for (let k = -2; k <= 2; k++) {
      const a = (tg.angle || 0) + k * ((tg.halfAngle || 0.44) * 0.42);
      const r = (tg.radius || 220) * 0.72;
      game.spawnParticles(tg.x + Math.cos(a) * r, tg.y + Math.sin(a) * r, col, 6, { gravity: 140, vyBias: -60 });
    }
  } else {
    game.effects.push({ type: 'shockwave', x: tg.x, y: tg.y, radius: tg.radius || 68, life: 0.45, maxLife: 0.45, color: col });
    game.spawnParticles(tg.x, tg.y, col, 16, { gravity: 220, vyBias: -100 });
  }

  if (!tg.visualOnly) {
    // 先筛选真实命中的友方目标，再对阵内受护目标使用落点坐标 + Boss 原始施法坐标结算唯一一次护山大阵（杜绝阵外锥形/光束吐息绕过护山大阵！）
    const tgDmg = tg.dmg || 28;
    const candidates = [];
    if (p && p.hp > 0 && isInShape(p.x, p.y)) {
      candidates.push({ ent: p, targetType: 'player' });
    }
    for (const d of (game.disciples || [])) {
      if (!isDiscipleActiveOnLayer(game, d)) continue;
      if (isInShape(d.x, d.y)) candidates.push({ ent: d, targetType: 'disciple' });
    }
    for (const b of (game.beasts || [])) {
      if (game.activeLayer === 'siege' && !isSiegeParticipant(game, b)) continue;
      if (b.tamed && b.hp > 0 && p.mountId !== b.id && isInShape(b.x, b.y)) {
        candidates.push({ ent: b, targetType: 'disciple' });
      }
    }
    if (candidates.length > 0) {
      const sf = game.activeLayer === 'surface' ? game.sectFormation : null;
      const domeActive = !!(sf && sf.active && sf.shield > 0 && sf.radius > 0);
      const insideDome = [];
      const outsideDome = [];
      for (const item of candidates) {
        if (domeActive && Math.hypot(item.ent.x - sf.centerX, item.ent.y - sf.centerY) <= sf.radius + 20) {
          insideDome.push(item);
        } else {
          outsideDome.push(item);
        }
      }
      const originX = tg.originX ?? tg.x;
      const originY = tg.originY ?? tg.y;

      // 阵外目标直接承伤
      for (const { ent, targetType } of outsideDome) {
        hitFriendlyTarget(game, ent, { dmg: tgDmg, typeId: 'boss_lord', x: originX, y: originY, originX, originY, attacker: tg.sourceEnemy || null }, pStats, { skipFormation: true, targetType });
      }

      // 阵内受护目标共享唯一持久攻击上下文（以目标落点校验阵内 + 以 Boss 原始坐标 originX/originY 校验来袭扇区！）
      if (insideDome.length > 0) {
        const lead = insideDome[0];
        const atkCtx = createAttackContext(`tg_${tg.label || 'boss'}`, originX, originY, tgDmg, tg.sourceEnemy || null);
        const fRes = applyFormationIntercept(game, lead.ent.x, lead.ent.y, tgDmg, atkCtx, {
          isPillar: false,
          targetType: lead.targetType,
          impactX: lead.ent.x,
          impactY: lead.ent.y,
        });
        atkCtx.formationResolved = true;
        atkCtx.incomingSector = fRes.sector ?? atkCtx.incomingSector;
        atkCtx.formationBlocked = !!fRes.blocked;
        atkCtx.remainingDamage = Math.max(0, Number(fRes.remainingDmg) || 0);
        if (!atkCtx.formationBlocked) {
          const effDmg = Math.max(1, Math.round(atkCtx.remainingDamage));
          for (const { ent, targetType } of insideDome) {
            hitFriendlyTarget(game, ent, { ...atkCtx, dmg: effDmg, typeId: 'boss_lord', x: originX, y: originY }, pStats, { skipFormation: true, targetType });
          }
        }
      }
    }
  }
}

export function updateTelegraphs(game, dt) {
  if (!game) return;
  if (!Array.isArray(game.telegraphs) || game._telegraphLayer !== game.activeLayer) {
    game.telegraphs = [];
    game._telegraphLayer = game.activeLayer;
  }
  if (dt <= 0) return;
  const stamp = (typeof game.simElapsed === 'number') ? game.simElapsed : (game.elapsed || 0);
  if (stamp > 0 && game._lastTelegraphStamp === stamp) return;
  game._lastTelegraphStamp = stamp;

  for (let i = game.telegraphs.length - 1; i >= 0; i--) {
    const tg = game.telegraphs[i];
    if (!tg) { game.telegraphs.splice(i, 1); continue; }
    tg.timer -= dt;
    if (tg.timer <= 0) {
      game.telegraphs.splice(i, 1);
      detonateTelegraph(game, tg);
    }
  }
}

// =========================================================================
// 高上头技巧垂钓小游戏引擎 (startFishingMinigame / updateFishingMinigame / setFishingHolding)
// 坐标系：0 = 底部，1 = 顶部；按住左键/空格绿玉浮标槽顺滑上浮，松开重力下落！
// =========================================================================
function lookupSeasonalFishDifficulty(seasonIdx, fishId) {
  const sId = SEASONS[seasonIdx]?.id || 'spring';
  const pools = [CFG.SEASONAL_FISH_POOL?.[sId], CFG.SEASONAL_FISH_POOL?.crab_pot];
  for (const pool of pools) {
    if (!Array.isArray(pool)) continue;
    const hit = pool.find(row => row?.id === fishId);
    if (hit) return Number(hit.difficulty) || 1;
  }
  return 1;
}

export function startFishingMinigame(game) {
  if (!game) return null;
  const hasLucky = Array.isArray(game.disciples) && game.disciples.some(
    d => d.hp > 0 && Array.isArray(d.traits) && d.traits.some(t => (typeof t === 'string' ? t : t?.id) === 'lucky_seeker')
  );
  const pastoralMods = ArtisanMachines.getActivePastoralBuffModifiers(game);
  const fishBonus = Math.max(0, Number(pastoralMods?.fishBonus) || 0);
  const luckBonus = (game.festivalActive ? 0.12 : 0) + (hasLucky ? 0.08 : 0) + ((game.player?.realm || 0) * 0.02) + fishBonus * 0.25;
  const roll = Math.random();
  let catchSpec;
  if (roll < 0.05 + luckBonus * 0.25 && CFG.ITEMS?.void_pearl) {
    catchSpec = { fishId: 'void_pearl', fishName: CFG.ITEMS.void_pearl.name || '沧海灵珠', rarity: 'epic', diff: 0.76, barH: 0.22 };
  } else {
    const seasonalFishId = ArtisanMachines.rollSeasonalFish(game.seasonIdx ?? 0, game.weather, game.timeOfDay);
    if (seasonalFishId && Object.hasOwn(CFG.ITEMS || {}, seasonalFishId)) {
      const diffLv = lookupSeasonalFishDifficulty(game.seasonIdx ?? 0, seasonalFishId);
      const rarity = diffLv >= 5 ? 'epic' : (diffLv >= 4 ? 'rare' : (diffLv >= 2 ? 'uncommon' : 'common'));
      const diff = diffLv >= 5 ? 0.74 : (diffLv === 4 ? 0.58 : (diffLv === 3 ? 0.45 : (diffLv === 2 ? 0.34 : 0.25)));
      const barH = diffLv >= 5 ? 0.23 : (diffLv === 4 ? 0.25 : (diffLv === 3 ? 0.27 : (diffLv === 2 ? 0.28 : 0.30)));
      catchSpec = {
        fishId: seasonalFishId,
        fishName: CFG.ITEMS[seasonalFishId].name || seasonalFishId,
        rarity,
        diff,
        barH,
        bonusCount: 1,
      };
    } else if (roll < 0.24 + luckBonus && CFG.ITEMS?.dragon_koi) {
      catchSpec = { fishId: 'dragon_koi', fishName: '锦鲤灵龙', rarity: 'rare', diff: 0.62, barH: 0.24 };
    } else if (roll < 0.56) {
      catchSpec = { fishId: 'fish', fishName: '碧玉灵鲫', rarity: 'uncommon', diff: 0.42, barH: 0.26, bonusCount: 2 };
    } else {
      catchSpec = { fishId: 'fish', fishName: '灵泉锦鲤', rarity: 'common', diff: 0.26, barH: 0.28, bonusCount: 1 };
    }
  }

  const effectiveBarH = Math.min(0.46, catchSpec.barH + fishBonus * 0.22);

  game.fishingMini = {
    active: true,
    holding: false,
    fishY: 0.50,
    fishVel: 0,
    fishTarget: 0.55,
    fishMoveCd: 0.7,
    barY: Math.max(0.05, 0.5 - effectiveBarH * 0.5),
    barH: effectiveBarH,
    barVel: 0,
    progress: 0.25,
    perfect: true,
    inZone: true,
    graceTimer: 0.5,
    difficulty: catchSpec.diff,
    rarity: catchSpec.rarity,
    fishId: catchSpec.fishId,
    fishName: catchSpec.fishName,
    bonusCount: catchSpec.bonusCount || 1,
    fishBonus,
  };
  game.audio?.play?.('fish_bite');
  game.spawnFloat?.(game.player.x, game.player.y - 26, `咬钩！【${catchSpec.fishName}】`, '#38bdf8');
  return game.fishingMini;
}

export function setFishingHolding(game, isHolding) {
  if (game?.fishingMini?.active) {
    game.fishingMini.holding = !!isHolding;
  }
}

export function updateFishingMinigame(game, dt) {
  const fm = game?.fishingMini;
  if (!fm || !fm.active || dt <= 0) return null;

  fm.graceTimer = Math.max(0, (fm.graceTimer || 0) - dt);

  // 1. 碧玉浮标槽物理：按住上浮、松开下落，触底轻弹、阻尼丝滑
  const accel = fm.holding ? 2.75 : -2.20;
  fm.barVel += accel * dt;
  fm.barVel *= Math.pow(0.24, dt);
  fm.barVel = Math.max(-1.45, Math.min(1.45, fm.barVel));
  fm.barY += fm.barVel * dt;
  const maxBarY = Math.max(0.05, 1 - fm.barH);
  if (fm.barY <= 0) {
    fm.barY = 0;
    fm.barVel = Math.max(0, -fm.barVel * 0.25);
  } else if (fm.barY >= maxBarY) {
    fm.barY = maxBarY;
    fm.barVel = Math.min(0, -fm.barVel * 0.15);
  }

  // 2. 灵鱼游动 AI（按稀有度决定冲刺频率与幅度）
  const diff = fm.difficulty ?? 0.35;
  fm.fishMoveCd = (fm.fishMoveCd ?? 0.6) - dt;
  if (fm.fishMoveCd <= 0) {
    fm.fishMoveCd = Math.max(0.32, (1.25 - diff * 0.72) * (0.65 + Math.random() * 0.75));
    const span = 0.28 + diff * 0.56;
    const rawTarget = fm.fishY + (Math.random() - 0.5) * 2 * span;
    fm.fishTarget = Math.max(0.06, Math.min(0.94, rawTarget));
  }
  const fishAccel = (fm.fishTarget - fm.fishY) * (4.2 + diff * 4.5);
  fm.fishVel += fishAccel * dt;
  fm.fishVel *= Math.pow(0.18, dt);
  fm.fishY = Math.max(0.05, Math.min(0.95, fm.fishY + fm.fishVel * dt));

  // 3. 捕获进度条与【完美垂钓】判定（仙膳垂钓增益加速收竿）
  const fishBonus = Math.max(0, Number(fm.fishBonus ?? ArtisanMachines.getActivePastoralBuffModifiers(game)?.fishBonus) || 0);
  const inZone = fm.fishY >= fm.barY - 0.035 && fm.fishY <= fm.barY + fm.barH + 0.035;
  fm.inZone = inZone;
  if (inZone) {
    fm.progress = Math.min(1, fm.progress + dt * 0.27 * (1 + fishBonus * 0.6));
  } else {
    if (fm.graceTimer <= 0) {
      fm.perfect = false;
      fm.progress = Math.max(0, fm.progress - dt * 0.16);
    }
  }

  if (fm.progress >= 1.0) {
    fm.active = false;
    const baseQty = fm.bonusCount || 1;
    const qty = fm.perfect ? baseQty * 2 : baseQty;
    let resolvedId = fm.fishId;
    if (!resolvedId || resolvedId === 'fish' || !Object.hasOwn(CFG.ITEMS || {}, resolvedId)) {
      const rolledSeasonal = ArtisanMachines.rollSeasonalFish(game.seasonIdx ?? 0, game.weather, game.timeOfDay);
      if (rolledSeasonal && Object.hasOwn(CFG.ITEMS || {}, rolledSeasonal)) {
        resolvedId = rolledSeasonal;
      }
    }
    const giveId = Object.hasOwn(CFG.ITEMS || {}, resolvedId) ? resolvedId : 'fish';
    const fishDisplayName = CFG.ITEMS?.[giveId]?.name || fm.fishName || '灵鱼';
    game.addItem?.(giveId, qty);
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.fishCaught = (game.stats.fishCaught || 0) + qty;
    (game.stats.pastoralDiscovered ??= {})[giveId] = true;
    const cultGain = Math.round((fm.perfect ? 26 : 12) * (game.festivalActive ? 1.5 : 1.0));
    if (game.player) game.player.cult += cultGain;

    let extraTxt = '';
    let gotRoe = false;
    const roeChance = Math.min(0.85, (fm.perfect ? 0.45 : 0.24) + (fm.rarity === 'epic' ? 0.25 : fm.rarity === 'rare' ? 0.14 : 0) + fishBonus * 0.25);
    if (Object.hasOwn(CFG.ITEMS || {}, 'fish_roe') && Math.random() < roeChance) {
      game.addItem?.('fish_roe', 1);
      game.stats.pastoralDiscovered.fish_roe = true;
      gotRoe = true;
      extraTxt += ' · 附获【灵鱼珍籽】×1';
    }
    if (fm.perfect) {
      game.audio?.play?.('fish_perfect');
      if (Math.random() < 0.40) {
        const bonusId = giveId === 'void_pearl'
          ? (CFG.ITEMS?.dragon_koi ? 'dragon_koi' : 'spirit_stone')
          : (CFG.ITEMS?.void_pearl ? 'void_pearl' : 'spirit_stone');
        game.addItem?.(bonusId, 1);
        game.stats.pastoralDiscovered[bonusId] = true;
        extraTxt += ` · 额外爆出【${CFG.ITEMS?.[bonusId]?.name || bonusId}】×1`;
      }
      game.spawnParticles?.(game.player.x, game.player.y - 12, '#fde047', 16, { gravity: 150, vyBias: -100 });
      game.spawnFloat?.(game.player.x, game.player.y - 30, `完美垂钓！+${qty} ${fishDisplayName}`, '#fde047');
      game.toast?.(`完美垂钓！双倍斩获【${fishDisplayName}】×${qty}（+${cultGain}修为${extraTxt}）！`, 'good');
    } else {
      game.audio?.play?.('harvest');
      game.spawnParticles?.(game.player.x, game.player.y - 10, '#38bdf8', 10);
      game.spawnFloat?.(game.player.x, game.player.y - 26, `+${qty} ${fishDisplayName}`, '#38f9d7');
      game.toast?.(`钓获【${fishDisplayName}】×${qty}（+${cultGain}修为${extraTxt}）！`, 'good');
    }
    return { done: true, won: true, perfect: fm.perfect, fishId: giveId, fishName: fishDisplayName, qty, gotRoe };
  }

  if (fm.progress <= 0) {
    fm.active = false;
    game.audio?.play?.('hurt');
    game.spawnFloat?.(game.player.x, game.player.y - 24, '灵鱼脱钩了...', '#94a3b8');
    game.toast?.(`【${fm.fishName}】挣脱游走了，按住左键/空格稳住浮标再试一次！`, 'warn');
    return { done: true, won: false, fishName: fm.fishName };
  }

  return { done: false, progress: fm.progress, inZone };
}

// 按六大势力攻城主题生成对应特色守军与增援部队
function createFactionSiegeUnit(theme, x, y, scale = 1.0, idx = 0) {
  let en;
  if (theme === 'merchant') {
    en = createEnemy('raider', x, y, scale);
    en.name = '金甲商队护卫';
    en.maxHp = Math.round(en.maxHp * 1.15);
    en.hp = en.maxHp;
    en.ranged = true;
    en.projColor = '#e9c46a';
    en.projKind = 'bullet';
  } else if (theme === 'sword') {
    en = createEnemy('raider', x, y, scale);
    en.name = '玄天御剑弟子';
    en.speed = Math.round(en.speed * 1.16);
    en.dmg = Math.round(en.dmg * 1.12);
    en.ranged = true;
    en.projColor = '#38bdf8';
    en.projKind = 'sword';
  } else if (theme === 'mojia') {
    if (idx % 2 === 0) {
      en = createEnemy('cave_golem', x, y, scale);
      en.name = '墨家机关巨像';
    } else {
      en = createEnemy('raider', x, y, scale);
      en.name = '墨家机关弩手';
      en.ranged = true;
      en.projColor = '#22d3ee';
      en.projKind = 'orb';
    }
  } else if (theme === 'corp') {
    en = createEnemy('raider', x, y, scale);
    en.name = '赤炎重装枪兵';
    en.maxHp = Math.round(en.maxHp * 1.14);
    en.hp = en.maxHp;
    en.dmg = Math.round(en.dmg * 1.15);
    en.ranged = true;
    en.projColor = '#f97316';
    en.projKind = 'bullet';
  } else if (theme === 'undead') {
    en = createEnemy(idx % 2 === 0 ? 'runner_zombie' : 'zombie', x, y, scale);
  } else if (theme === 'tianting') {
    const pickKind = idx % 3 === 0 ? 'cave_golem' : (idx % 3 === 1 ? 'shadow_fiend' : 'raider');
    en = createEnemy(pickKind, x, y, scale * 1.12);
    en.name = pickKind === 'cave_golem' ? '南天机甲天兵' : pickKind === 'shadow_fiend' ? '南天虚空影卫' : '赛博天庭禁军';
    if (pickKind === 'raider') {
      en.ranged = true;
      en.projColor = '#38f9d7';
      en.projKind = 'orb';
    }
  } else {
    en = createEnemy('raider', x, y, scale);
  }
  en.siegeTheme = theme;
  en.aggro = true;
  return en;
}

export function initializeSiegeGarrison(game, world, enemies) {
  const theme = world.siegeTheme;
  if (!theme || world.isSpaceSiege || world._siegeRosterReady) return;
  world._siegeRosterReady = true;
  if (!enemies.some(e => e?.hp > 0)) return;
  const scale = 1 + (game.era || 0) * 0.1;
  const garrison = world.settlement?.garrison || 16;

  // 1. 转换非 Boss 守军为各势力专属兵种
  for (let i = 0; i < enemies.length; i++) {
    const orig = enemies[i];
    if (!orig || orig.hp <= 0 || orig.isBoss || orig.siegeTheme === theme) continue;
    const themed = createFactionSiegeUnit(theme, orig.x, orig.y, scale, i);
    // 不替换守军对象，保留已发出的集火引用、联机 ID 和入场首帧所受伤害。
    const missing = Math.max(0, (orig.maxHp || orig.hp) - orig.hp);
    Object.assign(orig, themed, { id: orig.id, netId: orig.netId, hp: Math.max(1, themed.hp - missing) });
  }

  // 2. 白骨尸煞坛额外增派 4 只狂奔魔尸，凸显铺天盖地的尸海围城感！
  if (theme === 'undead') {
    for (let k = 0; k < 4; k++) {
      let tx = 22 + Math.floor(Math.random() * 13);
      let ty = 5 + Math.floor(Math.random() * 20);
      for (let t = 0; t < 8 && world.tiles[ty]?.[tx]?.building; t++) {
        tx = 22 + Math.floor(Math.random() * 13);
        ty = 5 + Math.floor(Math.random() * 20);
      }
      enemies.push(createFactionSiegeUnit('undead', tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, scale, k));
    }
  }

  // 3. 定制六大势力城主 Boss 的称号、面板、弹幕风格与机制
  const boss = enemies.find(e => e?.isBoss && e.hp > 0);
  if (!boss) return;
  boss.siegeTheme = theme;
  if (theme === 'merchant') {
    boss.name = '【青云商会·金库总管】';
    boss.projColor = '#e9c46a';
    boss.projKind = 'bullet';
    boss.bonusCredits = 220;
  } else if (theme === 'sword') {
    boss.name = '【玄天剑宗·剑尊独孤凌霄】';
    boss.speed = Math.round(boss.speed * 1.15);
    boss.dmg = Math.round(boss.dmg * 1.1);
    boss.projColor = '#38bdf8';
    boss.projKind = 'sword';
  } else if (theme === 'mojia') {
    boss.name = '【墨家机关盟·天工巨像王】';
    boss.maxHp = Math.round(boss.maxHp * 1.22);
    boss.hp = boss.maxHp;
    boss.projColor = '#22d3ee';
    boss.projKind = 'orb';
  } else if (theme === 'corp') {
    boss.name = '【赤炎财团·重炮督军霍铁山】';
    boss.maxHp = Math.round(boss.maxHp * 1.15);
    boss.hp = boss.maxHp;
    boss.projColor = '#f97316';
    boss.projKind = 'shell';
    boss.cannonSplash = 52;
  } else if (theme === 'undead') {
    boss.name = '【白骨魔尸教·尸皇冥骨老祖】';
    boss.projColor = '#a855f7';
    boss.projKind = 'orb';
  } else if (theme === 'tianting') {
    const deityDef = CFG.ENEMY_TYPES?.boss_cosmic_deity || {
      name: '【赛博南天门·天帝太一零号】', hp: 2400, dmg: 52, speed: 92, isBoss: true, ranged: true,
    };
    const mult = 0.65 + garrison * 0.012;
    boss.typeId = 'boss_cosmic_deity';
    boss.name = '【赛博南天门·天帝太一零号】';
    boss.maxHp = Math.round((deityDef.hp || 2400) * mult);
    boss.hp = boss.maxHp;
    boss.dmg = Math.round((deityDef.dmg || 52) * Math.max(0.85, mult * 0.9));
    boss.speed = deityDef.speed || 92;
    boss.ranged = true;
    boss.projColor = '#38f9d7';
    boss.projKind = 'orb';
  }
}

// 地表妖王与山灵守境，不参与全图索敌。八格内圈可主动撤回，外圈有两格追击迟滞。
// 保留本体、生命和遭遇归属；既不改动关隘 / 秘境首领，也不重新生成掉落。
export function isTerritorialBoss(en) {
  return !!(en?.isBoss && (en.typeId === 'boss_deerclops' || en.isGuardian)
    && !en.passSiegeId && !en._passSiegeTag && !en.siegeTheme && !en._bloodWaveTag
    && !en._bloodMoonWaveTag && !en.isRiftEnemy && !en.isRiftBoss && !en.raidId && !en.isRaid);
}

// 血条与顶部通知使用相同的可见判定。剧情、裂隙及其他层的首领维持原表现；巨型世界首领仅在 22 格内遇敌时显现血条。
export function showsBossBar(game, en) {
  if (!en?.isBoss || en.hp <= 0) return false;
  if (game?.activeLayer === 'siege' && game.worlds?.siege?.operation) {
    const p=game.player;
    // 转阀、逆接和占点时不让远方满血城主挡住战场。交锋后持续显示。
    return en.hp<en.maxHp || !!p && Math.hypot(en.x-p.x,en.y-p.y)<=11*TILE_SIZE;
  }
  if (game?.activeLayer === 'cavern' && en.typeId === 'boss_crystal_dragon' && !en.isRiftBoss) {
    const p=game.player;
    return !!p && Math.hypot(en.x-p.x,en.y-p.y)<=12*TILE_SIZE;
  }
  if (en.isColossalTitan && game?.activeLayer === 'surface') {
    const p = game.player;
    if (!p) return false;
    return titanIsFighting(en, p);
  }
  return !!(game?.activeLayer !== 'surface' || en.aggro || !isTerritorialBoss(en));
}

export function canPursueOutsideGate(en, target, center) {
  return Math.hypot(target.x - center.x, target.y - center.y) > 8 * TILE_SIZE
    && Math.hypot(target.x - en.x, target.y - en.y) < (en.aggro ? 12 : 10) * TILE_SIZE;
}

// 敌人、尸潮、炮塔、弹道更新
// 客机只结算本人。护山阵的资源和地形伤害始终由房主管理。
function guestCovered(game,source,point) {
  const s=game.sectFormation;
  if (game.activeLayer!=='surface' || !s?.active || !(s.shield>0)) return false;
  return Math.hypot(source.x-s.centerX,source.y-s.centerY)>s.radius &&
    Math.hypot(point.x-s.centerX,point.y-s.centerY)<=s.radius &&
    isSectorProtectedByFormation(game,Math.atan2(source.y-s.centerY,source.x-s.centerX));
}
function witnessImpact(game,world,pStats,entry) {
  const {en,move,x,y,atImpact,parts}=entry,p=game.player;
  const family=CFG.ENEMY_TYPES[en.typeId];
  if (!family) return;
  const source={x,y,typeId:en.typeId,dmg:family.dmg};
  if (move.bolt) {
    const a=parts[0].angle;
    game.projectiles.push({from:'enemy',echoLayer:entry.layer,isRemote:true,x,y,sourceEnemy:source,
      vx:Math.cos(a)*338,vy:Math.sin(a)*338,life:move.length/338,dmg:source.dmg,color:'#fed38a',kind:'bullet'});
    return;
  }
  if (atImpact.invuln || p.invuln>0 || !parts.some(part=>Duel.withinStrike(part,atImpact)) ||
      !EnemyAI.hasLineOfSight(world,x,y,atImpact.x,atImpact.y)) return;
  if (move.siphon) {
    const taken=Math.min(move.siphon,Math.floor(p.qi||0));
    if (taken>0) {
      p.qi-=taken;
      game.spawnFloat?.(p.x,p.y-20,`-${taken} 灵力`,'#c084fc');
    }
    return;
  }
  if (guestCovered(game,source,atImpact)) return;
  source.dmg=move.detonate ? Math.max(45,Math.round(family.dmg*1.9)) : Math.round(family.dmg*move.dmg);
  hitFriendlyTarget(game,p,source,pStats,{skipFormation:true,targetType:'player'});
}

function burstGolem(game,world,enemies,pStats,en,part) {
  if (!hasSimulationAuthority(game)) return;
  const {x:rx,y:ry,radius:rad}=part;
  const p=game.player;
  const inBlast=t=>Math.hypot(t.x-rx,t.y-ry)<=rad && EnemyAI.hasLineOfSight(world,rx,ry,t.x,t.y);
  game.audio?.play?.('cannon');
  game.addScreenShake?.(7.0);
  game.effects.push({ type: 'shockwave', x: rx, y: ry, radius: rad, life: 0.48, maxLife: 0.48, color: '#ef4444' });
  game.spawnParticles?.(rx, ry, '#f97316', 22, { gravity: 220, vyBias: -110 });
  game.spawnFloat?.(rx, ry - 26, '赤煞自爆！', '#ef4444');
  // 同一次赤煞自爆共享持久攻击上下文，一次性结算护山大阵！
  const boomDmgP = Math.max(45, Math.round(en.dmg * 1.9));
  const boomCtx = createAttackContext(`boom_${en.id}`, rx, ry, boomDmgP, en);
  if (game.activeLayer === 'surface') {
    resolveFormationForContext(game, rx, ry, boomDmgP, boomCtx, 'player');
  }
  if (!boomCtx.formationBlocked) {
    const ratioRem = boomDmgP > 0 ? (boomCtx.remainingDamage / boomDmgP) : 1;
    if (inBlast(p)) {
      hitFriendlyTarget(game, p, { ...boomCtx, dmg: Math.max(1, Math.round(boomDmgP * ratioRem)), typeId: 'volatile_golem', x: rx, y: ry }, pStats, { skipFormation: true, targetType: 'player' });
    }
    for (const d of (game.disciples || [])) {
      if (isDiscipleActiveOnLayer(game, d) && inBlast(d)) {
        hitFriendlyTarget(game, d, { ...boomCtx, dmg: Math.max(1, Math.round(Math.max(36, Math.round(en.dmg * 1.5)) * ratioRem)), typeId: 'volatile_golem', x: rx, y: ry }, pStats, { skipFormation: true, targetType: 'disciple' });
      }
    }
  }
  for (const other of enemies) {
    if (other !== en && other.hp > 0 && inBlast(other)) {
      damageEnemy(game, other, 65, '#f97316', rx, ry);
    }
  }
  en.hp = 0;
  finalizeEnemyDeath(game, en);
}

export function updateCombatAndEnemies(game, dt) {
  const world = game.getCurrentWorld();
  const enemies = game.getCurrentEnemies();
  const p = game.player;
  const pStats = getPlayerStats(game);

  // 推进 Boss 地面预警攻击倒计时（帧级去重，兼容主循环直调与战斗循环兜底）
  updateTelegraphs(game, dt);

  // P0-2 兜底：首次进入地下矿洞时校验古龙王是否存在（已击杀绝不复活）
  if (game.activeLayer === 'cavern' && !game._cavernBossChecked) {
    game._cavernBossChecked = true;
    ensureUniqueBosses(game);
  }

  // 0. 攻城战开局初始化：深空虚空要塞升级主宰 Boss / 六大势力定制专属守军与城主 Boss / 降维律令炮削半城防！
  if (game.activeLayer === 'siege' && world && !world._v2SiegeChecked) {
    world._v2SiegeChecked = true;
    if (world.isSpaceSiege) {
      const deityDef = CFG.ENEMY_TYPES?.boss_cosmic_deity || {
        name: '【诸天主宰】虚空星穹帝君', hp: 2800, dmg: 64, speed: 96, isBoss: true, ranged: true,
      };
      const scaleMult = 1 + Math.max(0, (world.cosmicScale || 2) - 2) * 0.3;
      for (const en of enemies) {
        if (en.typeId === 'boss_lord') {
          en.typeId = 'boss_cosmic_deity';
          en.name = `【诸天主宰】${world.settlement?.name || '星域'}·星穹帝君`;
          en.maxHp = Math.round(deityDef.hp * scaleMult);
          en.hp = en.maxHp;
          en.dmg = Math.round(deityDef.dmg * scaleMult);
          en.speed = deityDef.speed || 96;
        }
      }
    } else if (world.siegeTheme) {
      initializeSiegeGarrison(game, world, enemies);
    }
    const dimCount = countCosmicMegastructure(game, 'dim_cannon');
    if (dimCount > 0) {
      let struck = 0;
      for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
          const hb = world.tiles[y][x].building;
          if (hb?.hostile && hb.hp > 1) {
            hb.hp = Math.max(1, Math.round(hb.hp * 0.5));
            struck += 1;
          }
        }
      }
      if (struck > 0) {
        game.effects.push({ type: 'orbital_beam', x: 19 * TILE_SIZE + 16, y: 14 * TILE_SIZE + 16, radius: 130, life: 0.9, maxLife: 0.9, color: '#e9c46a' });
        game.audio?.play?.('orbital');
        game.toast('【降维律令炮】跨维齐射！敌方要塞全部城防耐久削半！', 'good');
      }
    }
  }

  // 1. 炮塔自动攻击 + 敌方军营增援（使用 60FPS 建筑空间索引 O(建筑数) 遍历，兼容无限分基地！）
  const ocTurretMult = (game.overclockTimer || 0) > 0 ? 1.40 : 1.0;
  forEachBuildingTile(world, (tile) => {
    const b = tile?.building;
    if (!b || b.blueprint) return;
    const x = tile.x, y = tile.y;

    // 攻城战敌方军营：按六大势力主题刷出专属增援守军（白骨魔尸教双倍速爆尸潮！），须优先摧毁！
    if (b.id === 'enemy_barracks' && b.hostile && game.activeLayer === 'siege') {
      if (world?.operation && !hasSimulationAuthority(game)) return;
      if (b.hp <= 0) return;
      b.spawnCd = (b.spawnCd ?? 14) - dt;
      if (b.spawnCd <= 0) {
        const theme = b.siegeTheme || world.siegeTheme || world.settlement?.faction || 'merchant';
        const isFastUndead = !!b.fastUndead || theme === 'undead';
        b.spawnCd = isFastUndead ? 10 : 16;
        const cap = isFastUndead ? 22 : 18;
        const batch = isFastUndead ? 2 : 1;
        if (enemies.length < cap) {
          const scale = 1 + (game.era || 0) * 0.1;
          b._spawnIdx = (b._spawnIdx || 0) + 1;
          for (let k = 0; k < batch && enemies.length < cap; k++) {
            const sx = (x - 1) * TILE_SIZE + 16;
            const sy = y * TILE_SIZE + 16 + (k === 1 ? 14 : 0);
            const en = createFactionSiegeUnit(theme, sx, sy, scale, b._spawnIdx + k);
            enemies.push(en);
          }
          const fxCol = theme === 'undead' ? '#a855f7' : theme === 'mojia' ? '#22d3ee' : theme === 'sword' ? '#38bdf8' : theme === 'corp' ? '#f97316' : '#ef4444';
          game.spawnParticles((x - 1) * TILE_SIZE + 16, y * TILE_SIZE + 16, fxCol, 8);
          game.spawnFloat(x * TILE_SIZE + 16, y * TILE_SIZE - 8, isFastUndead ? '血坛涌尸！' : '敌营增援！', fxCol);
        }
      }
      return;
    }

    const poweredWeapon = b.id === 'tesla_turret' || b.id === 'spirit_pillar';
    if (poweredWeapon && !b.hostile && !(game.power?.poweredDefense ?? (game.power?.defenseRatio >= 0.25))) return;
    if (b.id === 'arrow_turret' || poweredWeapon) {
      if (b.dormant || b.hp<=0 || (!b.hostile && !hasSimulationAuthority(game))) return;
      // 灵柱沿用雷电炮的射击参数，阵法充能仍由 formationRatio 单独控制。
      const def = BUILDINGS[b.id === 'spirit_pillar' ? 'tesla_turret' : b.id];
      b.cd = Math.max(0, (b.cd || 0) - dt);
      if (b.cd <= 0) {
        const bx = x * TILE_SIZE + 16, by = y * TILE_SIZE + 16;
        if (b.hostile) {
          const maxR = poweredWeapon ? 300 : 260;
          let bestT = null, bestD = maxR;
          const dp = Math.hypot(p.x - bx, p.y - by);
          if (dp < bestD) { bestD = dp; bestT = p; }
          for (const d of game.disciples) {
            if (!isDiscipleActiveOnLayer(game, d)) continue;
            const dd = Math.hypot(d.x - bx, d.y - by);
            if (dd < bestD) { bestD = dd; bestT = d; }
          }
          for (const bt of game.beasts) {
            if (!bt.tamed || bt.hp <= 0 || p.mountId === bt.id) continue;
            if (game.activeLayer === 'siege' && !isSiegeParticipant(game, bt)) continue;
            const db = Math.hypot(bt.x - bx, bt.y - by);
            if (db < bestD) { bestD = db; bestT = bt; }
          }
          if (bestT) {
            if (poweredWeapon) {
              b.cd = 1.1;
              hitFriendlyTarget(game, bestT, { dmg: 22, typeId: 'raider', x: bx, y: by }, pStats);
              game.effects.push({ type: 'lightning', x1: bx, y1: by - 10, x2: bestT.x, y2: bestT.y, life: 0.22, color: '#c084fc' });
            } else {
              b.cd = 1.25;
              fireBolt(game,tile,bestT,14);
            }
          }
        } else {
          const target = findNearestEnemy(enemies, bx, by, def.range);
          if (target) {
            b.cd = def.fireRate / (ocTurretMult > 1 ? 1.2 : 1.0);
            const dmg = Math.round(def.dmg * (game.hasPolicy('iron_bastion') ? 1.35 : 1) * ocTurretMult);
            if (poweredWeapon) {
              const wasBurn = (target.burnTimer || 0) > 0;
              const support={fromDefender:true,townGuard:!!b.townOwned};
              damageEnemy(game, target, dmg, '#38bdf8', bx, by,support);
              if (wasBurn) triggerFireLightningCombo(game, target, dmg,true);
              game.effects.push({ type: 'lightning', x1: bx, y1: by - 10, x2: target.x, y2: target.y, life: 0.2, color: '#38bdf8' });
              const sec = enemies.find(e => e !== target && e.hp > 0 && Math.hypot(e.x - target.x, e.y - target.y) < 110);
              if (sec) {
                damageEnemy(game, sec, Math.round(dmg * 0.6), '#38f9d7', target.x, target.y,support);
                game.effects.push({ type: 'lightning', x1: target.x, y1: target.y, x2: sec.x, y2: sec.y, life: 0.18, color: '#38f9d7' });
              }
            } else {
              fireBolt(game,tile,target,dmg);
            }
          }
        }
      }
    }
  });

  // 2. 敌人 AI (噪音感知/潜行规避 + 宗门安全区边界柔和折返 + NG+ 防重复缩放 + 攻击建筑/门人/主角 + Boss二阶段狂暴弹幕)
  Duel.tickSight(game,dt);
  const baseNoiseRange = 175 + game.noiseLevel * 3.8;
  const isSurfaceSafeLayer = game.activeLayer === 'surface'
    && world
    && !world.isSiege && !world.isSpaceSiege && !world.isCavern
    && (world.layerType || world.layer || 'surface') === 'surface';
  const safeCtr = isSurfaceSafeLayer ? getSafeZoneCenter(world) : null;
  const safeBoundaryPx = (SAFE_ZONE_RADIUS_TILES + 0.5) * TILE_SIZE;
  const safeRetreatClearPx = (SAFE_ZONE_RADIUS_TILES + 2.2) * TILE_SIZE;
  const authority=hasSimulationAuthority(game);
  if (!authority) tickFieldWitnesses(game,dt,entry=>witnessImpact(game,world,pStats,entry));
  const combatOptions = {
    sight:(actor,x,y)=>EnemyAI.hasLineOfSight(world,actor.x,actor.y,x,y),
    move:(actor,dx,dy)=>{
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/9));
      for (let j=0;j<steps;j++) moveEntity(world,actor,dx/steps,dy/steps,false,true);
    },
    burst:(actor,part)=>burstGolem(game,world,enemies,pStats,actor,part),
    victims: chosen => {
      const list = [p];
      for (const disciple of game.disciples) {
        if (isDiscipleActiveOnLayer(game,disciple)) list.push(disciple);
      }
      if (chosen?.speciesId) list.push(chosen);
      return list;
    },
    strike: (actor, angle) => {
      actor.facingDir = CombatAnim.angleToCardinalDir(angle, actor.facingDir || 'south');
      CombatAnim.triggerStrike(actor,{ angle, dir:actor.facingDir, weaponType:actor.ranged ? 'ranged' : 'melee', isHeavy:!!actor.isBoss });
    },
    hit: (victim,dmg,actor) => hitFriendlyTarget(game,victim,{...actor,dmg},pStats),
  };
  for (let i = enemies.length - 1; i >= 0; i--) {
    const en = enemies[i];
    if (!en || en._riftDespawnPending) {
      enemies.splice(i, 1);
      continue;
    }
    if (en.hp <= 0) {
      finalizeEnemyDeath(game, en);
      enemies.splice(i, 1);
      continue;
    }
    if(en._aidSeconds>0)en._aidSeconds=Math.max(0,en._aidSeconds-dt);
    let smartAiRan = false;
    if (!authority && en._netSynced) {
      if (en.typeId==='shield_sentinel') en.shieldUp=!!en._netHints?.shield;
      if (heldByHost(game,en)) continue;
    }
    scaleEnemyForNgPlus(game, en);
    if (en.isBoss) BossPatterns.initBossPatternState(en);
    // 空降突袭舱落地前倒计时：未触地期间免疫伤害，触地瞬间引爆震荡波并扩散声波！
    if ((en.dropPodTimer || 0) > 0) {
      en.dropPodTimer = Math.max(0, en.dropPodTimer - dt);
      EnemyAI.tickEnemyFearState?.(en, dt);
      if (en.dropPodTimer <= 0) {
        en.aggro = true;
        game.audio?.play?.('drop_pod_boom');
        game.addScreenShake?.(6.0);
        game.effects.push({ type: 'shockwave', x: en.x, y: en.y, radius: 120, life: 0.48, maxLife: 0.48, color: '#f97316' });
        game.spawnParticles?.(en.x, en.y, '#fb923c', 18, { gravity: 240, vyBias: -110 });
        game.spawnFloat?.(en.x, en.y - 26, '空降突袭落地！', '#fb923c');
        ScavengeMod.emitSoundWave(game, en.x, en.y, 420, 'drop_pod');
      }
      continue;
    }
    en.atkCd = Math.max(0, en.atkCd - dt);
    en.specialCd = Math.max(0, en.specialCd - dt);
    if ((en.starMarkTimer || 0) > 0) {
      en.starMarkTimer = Math.max(0, en.starMarkTimer - dt);
    }
    en.hitFlash = Math.max(0, (en.hitFlash || 0) - dt);
    en.hitFlashTimer = Math.max(0, (en.hitFlashTimer || 0) - dt);
    en.shredTimer = Math.max(0, (en.shredTimer || 0) - dt);
    if ((en._tell || en._burrowed) && (en.stunTimer > 0 || en.moraleFleeTimer > 0 || !en.aggro ||
        en._safeZoneRetreatTimer > 0)) {
      cancelField(en);
    }
    if (en.pinTimer > 0) {
      en.pinTimer = Math.max(0, en.pinTimer - dt);
      if (!en.pinTimer) en.embeddedPins = 0;
    }
    if (en.frostSlowTimer > 0) en.frostSlowTimer = Math.max(0, en.frostSlowTimer - dt);
    en.shieldReflectTimer = Math.max(0, (en.shieldReflectTimer || 0) - dt);
    en._fireLightCd = Math.max(0, (en._fireLightCd || 0) - dt);
    if (en.bubble) {
      if (typeof en.bubble === 'string') {
        en.bubble = { text: en.bubble, timer: 3.5 };
      } else if (typeof en.bubble === 'object') {
        if (!Number.isFinite(en.bubble.timer)) en.bubble.timer = 3.5;
        en.bubble.timer -= dt;
        if (en.bubble.timer <= 0) en.bubble = null;
      } else {
        en.bubble = null;
      }
    }

    // 战术新敌人 ②：玄铜盾卫 (shield_sentinel) 周期举盾（3.5s 放下 双向 3.0s 举盾反弹正面弹幕）
    if (authority && en.typeId === 'shield_sentinel' && !en._tell && !(en._recovery>0)) {
      en.shieldCycle = (en.shieldCycle ?? 2.5) - dt;
      if (en.shieldCycle <= 0) {
        en.shieldUp = !en.shieldUp;
        en.shieldCycle = en.shieldUp ? 3.0 : 3.5;
        if (en.shieldUp) {
          game.spawnFloat?.(en.x, en.y - 22, '举盾反制', '#fbbf24');
        }
      }
    }
    // 攻城士气动摇：城门/军营崩塌后附近敌军短暂惊慌后退
    if ((en.moraleFleeTimer || 0) > 0 && !en.isBoss) {
      en.moraleFleeTimer = Math.max(0, en.moraleFleeTimer - dt);
      EnemyAI.tickEnemyFearState?.(en, dt);
      const fleeA = Math.atan2(en.y - (en.moraleSrcY ?? p.y), en.x - (en.moraleSrcX ?? p.x));
      moveEntity(world, en, Math.cos(fleeA) * en.speed * 0.65 * dt, Math.sin(fleeA) * en.speed * 0.65 * dt, false, true);
      continue;
    }
    // 平滑受击击退物理位移与阻尼衰减
    if (en._tell || (en.isBoss && (en.bossPattern?.telegraph || en.bossPattern?.state === 'active'))) {
      // 预警发出后，普通击退不能改变已经画出的判定原点与轨迹。
      en.kbVx = en.kbVy = 0;
    } else if (en.kbVx || en.kbVy) {
      moveEntity(world, en, (en.kbVx || 0) * dt, (en.kbVy || 0) * dt, false, true);
      const decay = Math.max(0, 1 - dt * 10);
      en.kbVx *= decay;
      en.kbVy *= decay;
      if (Math.hypot(en.kbVx, en.kbVy) < 4) { en.kbVx = 0; en.kbVy = 0; }
    }
    if (en.burnTimer > 0) {
      const burning=Math.min(dt,en.burnTimer);
      en.burnTimer=Math.max(0,en.burnTimer-burning);
      // 共享层仅由房主积分灼烧。客机保留计时，用于瞄准提示与元素连携。
      if (hasSimulationAuthority(game) || !sharedFoe(en,game.activeLayer||'surface')) {
        en.hp -= burning * 12 * (en.isBoss ? BossPatterns.getBossDamageMultiplier(en) : 1);
        checkBossPhase2(game, en);
      }
      if (en.hp <= 0) {
        finalizeEnemyDeath(game, en);
        enemies.splice(i, 1);
        continue;
      }
    }
    en.slowTimer = Math.max(0, en.slowTimer - dt);
    // 冲锋破防同时写入通用眩晕和招式计时，必须在同一帧衰减。
    if (en.isBoss && (BossPatterns.isBossStaggered(en) || BossPatterns.isBossInvulnerable(en))) {
      BossPatterns.updateBossPattern(game, en, null, dt);
      en.stunTimer = Math.max(0, (en.stunTimer || 0) - dt);
      en.vulnerableTimer = en.bossPattern.staggerTimer;
      en.vx = en.vy = 0;
      continue;
    }
    if ((en.stunTimer || 0) > 0) {
      en.stunTimer = Math.max(0, en.stunTimer - dt);
      if ((en.vulnerableTimer || 0) > 0) {
        en.vulnerableTimer = Math.max(0, en.vulnerableTimer - dt);
        en.vulnerableMult = en.vulnerableTimer > 0 ? 1.5 : 1.0;
      }
      EnemyAI.tickEnemyFearState?.(en, dt);
      if (Math.random() < dt * 4) {
        game.spawnParticles(en.x, en.y - 12, '#facc15', 1);
      }
      continue;
    }

    // 脚下地刺伤害
    const etx = Math.floor(en.x / TILE_SIZE);
    const ety = Math.floor(en.y / TILE_SIZE);
    const curTile = getTile(world, etx, ety, false);
    if (curTile?.building?.id === 'spike_trap' && !curTile.building.blueprint) {
      en._defended=true;
      en.slowTimer = 0.6;
      en.hp -= dt * 22 * (en.isBoss ? BossPatterns.getBossDamageMultiplier(en) : 1);
      checkBossPhase2(game, en);
      if (en.hp <= 0) {
        finalizeEnemyDeath(game, en);
        enemies.splice(i, 1);
        continue;
      }
    }

    // v3.5.0 宗门安全区边界柔和折返：日常野怪接近安全区结界（<= 24.5 格）自动脱战并沿背离宗门核心方向柔和折返野区
    // 地形招式启动、回巢或收招时，保留伤害和状态计时，禁止第二套攻击与移动。
    if (isSurfaceSafeLayer && en.isColossalTitan && (!en.territoryAlert || terrainMoveActive(en))) {
      en.vx = en.vy = en.kbVx = en.kbVy = 0;
      continue;
    }
    if (isSurfaceSafeLayer && en.isOffworldSentinel && guardProbeSite(game, en, dt, moveEntity)) continue;
    if (isSurfaceSafeLayer && turnForHome(game,en,safeCtr)) {
      moveEntity(world,en,en.vx*dt,en.vy*dt,false,true);
      continue;
    }
    const wildGuarded = isSurfaceSafeLayer && isDailyWildEnemy(en, game);
    let distCorePx = Infinity;
    const territorial = isSurfaceSafeLayer && isTerritorialBoss(en);
    const disengaged = territorial && !canPursueOutsideGate(en, p, safeCtr);
    if (disengaged) {
      if (en.aggro && Math.hypot(en.x - safeCtr.x, en.y - safeCtr.y) < 14 * TILE_SIZE) {
        game.spawnFloat?.(en.x, en.y - 35, '退守山外', '#91d9c2');
      }
      en.aggro = false;
      en.targetBeastId = en.investigateTarget = en.rallyTarget = null;
      en.atkCd = Math.max(en.atkCd, 0.65);
      en.specialCd = Math.max(en.specialCd, 1.8);
    }
    if ((wildGuarded || disengaged) && safeCtr) {
      const boundary = disengaged ? 14 * TILE_SIZE : safeBoundaryPx;
      const clearRadius = disengaged ? 15 * TILE_SIZE : safeRetreatClearPx;
      const dxCore = en.x - safeCtr.x;
      const dyCore = en.y - safeCtr.y;
      distCorePx = Math.hypot(dxCore, dyCore);
      const inRetreatHysteresis = (en._safeZoneRetreatTimer || 0) > 0 && distCorePx < clearRadius;
      if (distCorePx <= boundary || inRetreatHysteresis) {
        en.aggro = false;
        en.targetBeastId = null;
        en.investigateTarget = null;
        en.rallyTarget = null;
        if (distCorePx <= boundary) {
          en._safeZoneRetreatTimer = Math.max(en._safeZoneRetreatTimer || 0, 1.4);
        } else {
          en._safeZoneRetreatTimer = Math.max(0, (en._safeZoneRetreatTimer || 0) - dt);
        }
        const outAng = distCorePx > 1e-3
          ? Math.atan2(dyCore, dxCore)
          : (Number.isFinite(en.facing) ? en.facing : 0);
        const retreatSpd = Math.max(48, (en.speed || 64) * (distCorePx <= boundary ? 0.95 : 0.78));
        en.facing = outAng;
        en.vx = Math.cos(outAng) * retreatSpd;
        en.vy = Math.sin(outAng) * retreatSpd;
        const beforeX = en.x;
        const beforeY = en.y;
        moveEntity(world, en, en.vx * dt, en.vy * dt, false, true);
        if (Math.hypot(en.x - beforeX, en.y - beforeY) < 0.25 && dt > 0) {
          // 若直线外退遇树岩阻挡，沿切线小角绕行退回野区
          const altOffsets = [0.45, -0.45, 0.9, -0.9];
          for (const off of altOffsets) {
            const altA = outAng + off;
            const prevD = Math.hypot(en.x - safeCtr.x, en.y - safeCtr.y);
            moveEntity(world, en, Math.cos(altA) * retreatSpd * dt, Math.sin(altA) * retreatSpd * dt, false, true);
            if (Math.hypot(en.x - safeCtr.x, en.y - safeCtr.y) > prevD + 0.1) {
              en.facing = altA;
              break;
            }
          }
        }
        EnemyAI.tickEnemyFearState?.(en, dt);
        continue;
      } else if ((en._safeZoneRetreatTimer || 0) > 0) {
        en._safeZoneRetreatTimer = 0;
      }
    }

    if (disengaged) {
      en.vx = en.vy = 0;
      EnemyAI.tickEnemyFearState?.(en, dt);
      continue;
    }

    // 选择实际追击目标，保护奖励只认锁定的那一只灵兽。
    let target = p;
    let minD = Math.hypot(p.x - en.x, p.y - en.y);
    for (const d of game.disciples) {
      if (!isDiscipleActiveOnLayer(game, d)) continue;
      const dist = Math.hypot(d.x - en.x, d.y - en.y);
      if (dist >= minD || (territorial && !canPursueOutsideGate(en, d, safeCtr))) continue;
      if (safeCtr && SandboxFusion.shouldRegroupWorker(game, d)
          && Math.hypot(d.x - safeCtr.x, d.y - safeCtr.y) <= 8 * TILE_SIZE) continue;
      minD = dist;
      target = d;
    }
    for (const b of game.beasts) {
      if (!b || b.hp <= 0 || p.mountId === b.id || b.away || b.onExpedition) continue;
      if (game.activeLayer !== 'surface' && BEAST_SPECIES[b.speciesId]?.penAnimal) continue;
      if (territorial && !canPursueOutsideGate(en, b, safeCtr)) continue;
      if (game.activeLayer === 'siege' && !isSiegeParticipant(game, b)) continue;
      if (b.tamed) {
        const dist = Math.hypot(b.x - en.x, b.y - en.y);
        if (dist < minD) { minD = dist; target = b; }
      } else if (b.knockedOut && game.activeLayer === 'surface' && !en.isBoss && !en.isRiftEnemy) {
        const dist = Math.hypot(b.x - en.x, b.y - en.y);
        if (dist <= 280 && dist < minD + 45) {
          minD = dist;
          target = b;
        }
      } else if (game.activeLayer === 'surface' && !en.isBoss && !en.isRiftEnemy &&
                 b.tameMode === 'peaceful' && !b.inPasture && Math.abs(b.x - en.x) < 140 &&
                 Math.hypot(b.x - p.x, b.y - p.y) <= 280) {
        // 只在掌门身边选择确实更近的和平灵兽，避免远处野兽无端卷入战斗。
        const dist = Math.hypot(b.x - en.x, b.y - en.y);
        if (dist < minD && dist < 140) { minD = dist; target = b; }
      }
    }

    // 潜行大幅降低魔尸对主角的侦测距离，且潜行拉远后可脱离仇恨；安全区外的日常野怪不锁定结界内的农耕目标
    const targetInSafeZone = wildGuarded && target && isInSafeZone(world, target.x, target.y, false);
    const detectRange = (target === p && p.stealth && !en.isBoss)
      ? Math.max(58, baseNoiseRange * 0.34)
      : baseNoiseRange;

    if (targetInSafeZone && distCorePx <= (SAFE_ZONE_RADIUS_TILES + 2.5) * TILE_SIZE) {
      en.aggro = false;
    } else if (minD < detectRange || game.isBloodMoon || en.isBoss || game.activeLayer === 'siege') {
      en.aggro = true;
    } else if (en.aggro && target === p && p.stealth && minD > 200 && !game.isBloodMoon && !en.isBoss && game.activeLayer !== 'siege') {
      en.aggro = false;
    }

    en.targetBeastId = en.aggro && target.speciesId ? target.id : null;
    if (en.targetBeastId && target.protectionTrustCd > 0) target.protectionTrustCd = PROTECTION_RESET_SECONDS;
    if (en.aggro) {
      if (en.isBoss && BossPatterns.updateBossPattern(game, en, target, dt, combatOptions).handled) {
        en.vx = en.vy = 0;
        continue;
      }
      const move=fieldMove(en);
      combatOptions.protected=targetInSafeZone && distCorePx <= (SAFE_ZONE_RADIUS_TILES + 4.0)*TILE_SIZE;
      if ((en._tell || en._burrowed) && (combatOptions.protected || en.feared || en.fearedByRealm || en.aweFearTimer>0 || !move)) cancelField(en);
      if (move && (en._tell || en._burrowed)) en._slamTelegraph=null;
      if (updateTacticalEnemySpecials(game,en,target,minD,dt,combatOptions)) {
        if (en.hp<=0) enemies.splice(i,1);
        continue;
      }
      en.facing = Math.atan2(target.y - en.y, target.x - en.x);
      en.vx = Math.cos(en.facing) * (en.speed || 60);
      en.vy = Math.sin(en.facing) * (en.speed || 60);
      // 战术新敌人 ①：赤煞爆傀靠近或血量 < 25% 触发 1.1s 预警红圈自爆
      const sf = game.sectFormation;
      const sfVoid = game.activeLayer === 'surface' && sf?.active && sf.shield > 0 && sf.doctrine === 'void_stasis';
      const inVoidDome = sfVoid
        && Math.hypot(en.x - sf.centerX, en.y - sf.centerY) <= (sf.radius + 24)
        && isSectorProtectedByFormation(game, Math.atan2(en.y - sf.centerY, en.x - sf.centerX));
      const spd = en.speed
        * (en.frostSlowTimer > 0 ? 0.35 : (en.slowTimer > 0 ? 0.45 : (inVoidDome ? 0.50 : 1.0)))
        * (en.primed ? 0.35 : 1.0)
        * (en.shieldUp ? 0.65 : 1.0)
        * (en.behavior === 'blink_ambush' && en.hp < en.maxHp * 0.5 ? 1.28 : 1.0);
      const canUseSmartAI = !en.isBoss && !en.isRiftBoss && !en.isGuardian
        && !en.aiRole && !en.isSapper && !en.isArtillery
        && !en.primed && game.activeLayer !== 'siege';

      // v3.2.3 #01/#03：先执行智能战术 AI（先判逃跑/化神威压/眩晕/包抄/风筝），再经 canEnemyFireRanged 权威门控远程开火！
      let smartAiRes = null;
      let tacEcoRes = null;
      if (canUseSmartAI) {
        tacEcoRes = updateTacticalEnemyEcology(game, en, dt, {
          nativeMove: move,
          world,
          enemies,
          target,
          speed: spd,
          onSmashBuilding: (btx, bty, sDmg) => damageFriendlyBuilding(game, btx, bty, sDmg || en.dmg, en),
          onHitTarget: (atk, hitT, sDmg) => hitFriendlyTarget(game, hitT, { ...atk, dmg: sDmg || atk.dmg || 14 }, pStats),
        });
        if (tacEcoRes?.handledMove) {
          smartAiRan = true;
          smartAiRes = { wantsFire: tacEcoRes.canFire !== false };
        } else {
          smartAiRes = EnemyAI.updateSmartEnemyAI(game, en, dt, {
          world,
          enemies,
          target,
          speed: spd,
          decrementStun: false,
          onMeleeHit: (attacker, hitT, dmgMult = 1) => {
            if (attacker && hitT) {
              const hitAng = Math.atan2(hitT.y - attacker.y, hitT.x - attacker.x);
              attacker.facingDir = CombatAnim.angleToCardinalDir(hitAng, attacker.facingDir || 'south');
              CombatAnim.triggerStrike(attacker, { angle: hitAng, dir: attacker.facingDir, weaponType: 'melee', isHeavy: dmgMult > 1.1 });
            }
            hitFriendlyTarget(game, hitT, { ...attacker, dmg: Math.max(2, Math.round((attacker.dmg || 14) * dmgMult)) }, pStats);
          },
          onSmashBuilding: (btx, bty) => damageFriendlyBuilding(game, btx, bty, en.dmg, en),
          });
        }
        smartAiRan = true;
        if (en.hp <= 0 || en._riftDespawnPending) {
          if (en.hp <= 0 && !en._riftDespawnPending) finalizeEnemyDeath(game, en);
          enemies.splice(i, 1);
          continue;
        }
        minD = Math.hypot(target.x - en.x, target.y - en.y);
      } else {
        EnemyAI.tickEnemyFearState?.(en, dt);
        smartAiRan = true;
      }

      const canFireRanged = !(targetInSafeZone && distCorePx <= (SAFE_ZONE_RADIUS_TILES + 4.0) * TILE_SIZE) && (
        (typeof EnemyAI.canEnemyFireRanged === 'function')
          ? EnemyAI.canEnemyFireRanged(en, smartAiRes)
          : (!en.feared && !en.fearedByRealm && en.moraleState !== 'retreating' && en.moraleState !== 'terrified' && !(smartAiRes && smartAiRes.wantsFire === false))
      );

      // 游射已经控制了身位，本命弩箭独占射击，不再叠加普通弹。
      if (en.ranged && !(move?.replacesShot && authority) && minD < 260 && minD > 80 && canFireRanged) {
        if (en.atkCd <= 0 && (!canUseSmartAI || EnemyAI.hasLineOfSight(world, en.x, en.y, target.x, target.y))) {
          en.atkCd = en.isBoss ? (en.enraged ? 0.65 : 1.15) : 1.7;
          const ang = Math.atan2(target.y - en.y, target.x - en.x);
          en.facingDir = CombatAnim.angleToCardinalDir(ang, en.facingDir || 'south');
          CombatAnim.triggerStrike(en, { angle: ang, dir: en.facingDir, weaponType: 'ranged', isHeavy: !!en.isBoss });
          const spreads = (en.isBoss && en.siegeTheme === 'sword')
            ? (en.enraged ? [-0.30, -0.15, 0, 0.15, 0.30] : [-0.18, 0, 0.18])
            : (en.isBoss && en.enraged) ? [-0.22, 0, 0.22] : [0];
          const pColor = en.projColor || (en.enraged ? '#ff4d6d' : (en.isBoss ? '#ff4d6d' : '#f97316'));
          const pKind = en.projKind || 'orb';
          for (const sp of spreads) {
            game.projectiles.push({
              from: 'enemy', x: en.x, y: en.y, sourceEnemy: en,
              vx: Math.cos(ang + sp) * (en.enraged ? 320 : 280),
              vy: Math.sin(ang + sp) * (en.enraged ? 320 : 280),
              dmg: en.dmg,
              splash: (en.isBoss && en.cannonSplash && sp === 0) ? en.cannonSplash : 0,
              life: 1.25,
              color: (en.enraged && sp === 0 && !en.projColor) ? '#e9c46a' : pColor,
              kind: pKind,
            });
          }
        }
      }

      // 外围灵炮阵地 AI（artillery_siege）：保持 220–440px 远程架炮，向最近我方建筑或掌门倾泻高抛预警炮击！
      if ((en.aiRole === 'artillery' || en.isArtillery) && en.atkCd <= 0 && minD <= 460) {
        const bTarget = findNearestBuildingTask(world, en.x, en.y, 15, (t) => t.building && !t.building.hostile && !t.building.blueprint);
        const aimX = bTarget ? (bTarget.x * TILE_SIZE + 16) : target.x;
        const aimY = bTarget ? (bTarget.y * TILE_SIZE + 16) : target.y;
        const distAim = Math.hypot(aimX - en.x, aimY - en.y);
        if (distAim >= 120 && distAim <= 460) {
          en.atkCd = 3.4;
          en.facing = Math.atan2(aimY - en.y, aimX - en.x);
          const angArt = en.facing;
          const artSpd = 260;
          game.projectiles.push({
            from: 'enemy', x: en.x, y: en.y, sourceEnemy: en,
            vx: Math.cos(angArt) * artSpd, vy: Math.sin(angArt) * artSpd,
            dmg: Math.max(24, Math.round(en.dmg * 1.35)),
            splash: 68,
            life: Math.min(2.0, distAim / artSpd + 0.15),
            color: '#f97316',
            kind: 'shell',
          });
          if (!Array.isArray(game.telegraphs)) game.telegraphs = [];
          game.telegraphs.push({
            kind: 'circle', type: 'circle', shape: 'circle',
            x: aimX, y: aimY, radius: 68,
            timer: Math.min(1.6, distAim / artSpd), maxTimer: Math.min(1.6, distAim / artSpd),
            dmg: 0, visualOnly: true, color: '#f97316', label: '外围灵炮轰击', layer: game.activeLayer,
          });
          game.audio?.play?.('cannon');
          ScavengeMod.emitSoundWave(game, en.x, en.y, 480, 'artillery');
          continue;
        }
      }

      // 生态已完成这帧位移。仅补足贴身攻击和破障，防止侧移后又叠加一次直追。
      if (smartAiRes?.handled || tacEcoRes?.telegraph) continue;

      if (minD > ((en.aiRole === 'artillery' || en.isArtillery) ? 240 : 26)) {
        const ang = Math.atan2(target.y - en.y, target.x - en.x);
        const nx = en.x + Math.cos(ang) * spd * dt;
        const ny = en.y + Math.sin(ang) * spd * dt;
        if (wildGuarded && safeCtr && Math.hypot(nx - safeCtr.x, ny - safeCtr.y) <= safeBoundaryPx) {
          en.aggro = false;
          en._safeZoneRetreatTimer = Math.max(en._safeZoneRetreatTimer || 0, 1.2);
          continue;
        }
        const ntx = Math.floor(nx / TILE_SIZE), nty = Math.floor(ny / TILE_SIZE);
        const nextTile = getTile(world, ntx, nty, false);
        // 工兵凿岩掘进 AI（sapper_breach）：遭遇天然山体岩壁时主动破岩掘进开路！
        if ((en.aiRole === 'sapper' || en.isSapper) && nextTile && hasMountainRock(nextTile)) {
          if (en.atkCd <= 0) {
            en.atkCd = 0.85;
            mineMountainRock(game, nextTile, Math.max(26, Math.round((en.dmg || 22) * 1.4)), false);
            game.spawnParticles?.(ntx * TILE_SIZE + 16, nty * TILE_SIZE + 16, '#fbbf24', 7);
            game.spawnFloat?.(en.x, en.y - 20, '工兵凿岩！', '#f59e0b');
            ScavengeMod.emitSoundWave(game, ntx * TILE_SIZE + 16, nty * TILE_SIZE + 16, 220, 'disassemble');
          }
        // 如果被我方城墙、自动灵阵门或建筑阻挡，敌军会攻拆防线（统一经 damageFriendlyBuilding 结算，反伤击杀攻击者绝不吞建筑余伤！）
        } else if ((nextTile?.building || nextTile?.buildingPartOf) &&
                   !getBuildingAnchorTile(world, nextTile)?.building.hostile && isTileBlocked(world, ntx, nty, false, true)) {
          if (en.atkCd <= 0) {
            en.atkCd = 1.0;
            const bRes = damageFriendlyBuilding(game, ntx, nty, en.dmg, en);
            if (bRes.attackerKilled || en.hp <= 0) {
              enemies.splice(i, 1);
              continue;
            }
          }
        } else if (!tacEcoRes?.handledMove) {
          en.vx = Math.cos(ang) * spd;
          en.vy = Math.sin(ang) * spd;
          moveEntity(world, en, en.vx * dt, en.vy * dt, false, true);
        }
      } else if (en.atkCd <= 0 && !(move?.replacesMelee && authority)) {
        en.atkCd = en.enraged ? 0.75 : 1.05;
        const hitAng = Math.atan2(target.y - en.y, target.x - en.x);
        en.facingDir = CombatAnim.angleToCardinalDir(hitAng, en.facingDir || 'south');
        CombatAnim.triggerStrike(en, { angle: hitAng, dir: en.facingDir, weaponType: 'melee', isHeavy: !!en.isBoss });
        hitFriendlyTarget(game, target, en, pStats);
        if (en.hp <= 0) {
          enemies.splice(i, 1);
          continue;
        }
      }
    } else if (!en.isBoss && !en.isRiftBoss && !en.isGuardian && !en.aiRole && !en.isSapper && !en.isArtillery && game.activeLayer !== 'siege'
      && ((en.rallyTarget && (en.rallyTarget.timer || 0) > 0)
        || (EnemyAI.isHighRealmAweActive(game) && Math.hypot(p.x - en.x, p.y - en.y) <= 250)
        || en.feared || en.fearedByRealm || (en.aweFearTimer || 0) > 0 || (en.fearTimer || 0) > 0)) {
      // 未仇恨态支持掠夺者号角集结、化神大能威压惊恐退避与离场后余惧平滑清除 (#03)
      EnemyAI.updateSmartEnemyAI(game, en, dt, {
        world,
        enemies,
        target: p,
        speed: en.speed || 70,
        decrementStun: false,
      });
      smartAiRan = true;
    } else if (en.investigateTarget) {
      // 真实声波调查态：未见玩家时仅循声前往声源点探查（支持发电机/枪声/爆炸声波诱敌！）
      const invT = en.investigateTarget;
      invT.timer = (invT.timer || 0) - dt;
      const dInv = Math.hypot(invT.x - en.x, invT.y - en.y);
      if (invT.timer <= 0 || dInv <= 26) {
        en.investigateTarget = null;
      } else {
        const invAng = Math.atan2(invT.y - en.y, invT.x - en.x);
        const invSpd = (en.speed || 60) * 0.78 * (en.slowTimer > 0 ? 0.45 : 1.0);
        const invNx = en.x + Math.cos(invAng) * invSpd * dt;
        const invNy = en.y + Math.sin(invAng) * invSpd * dt;
        if (wildGuarded && safeCtr && Math.hypot(invNx - safeCtr.x, invNy - safeCtr.y) <= safeBoundaryPx) {
          en.investigateTarget = null;
          en._safeZoneRetreatTimer = Math.max(en._safeZoneRetreatTimer || 0, 1.0);
        } else {
          en.facing = invAng;
          en.vx = Math.cos(invAng) * invSpd;
          en.vy = Math.sin(invAng) * invSpd;
          moveEntity(world, en, en.vx * dt, en.vy * dt, false, true);
        }
      }
    }
    if (!smartAiRan) {
      EnemyAI.tickEnemyFearState?.(en, dt);
    }
  }

  // v3.2.3 #20 安全延迟清理：统一清扫本帧中被标记 _riftDespawnPending 的残余秘境敌怪，绝不在遍历中越界篡改
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (!enemies[i] || enemies[i]._riftDespawnPending) {
      enemies.splice(i, 1);
    }
  }

  // 3. 弹道碰撞更新（P1-18 / MT-05：严格 2D 网格 DDA 地形扫掠 + 连续线段-圆实体相交，消除高速穿敌与斜穿山岩漏检！）
  if (!Array.isArray(game.projectiles)) game.projectiles = [];
  let moons;
  for (let i = game.projectiles.length - 1; i >= 0; i--) {
    const pr = game.projectiles[i];
    if (!pr || typeof pr !== 'object' || Array.isArray(pr) ||
        (pr.from !== 'player' && pr.from !== 'ally' && pr.from !== 'enemy' && pr.from !== 'tranq' && pr.fromPlayer !== true) ||
        !Number.isFinite(pr.x) || !Number.isFinite(pr.y) || !Number.isFinite(pr.vx) || !Number.isFinite(pr.vy) ||
        !Number.isFinite(pr.life) || pr.life <= 0 || !Number.isFinite(pr.dmg) || pr.dmg < 0 ||
        (pr.splash != null && (!Number.isFinite(pr.splash) || pr.splash < 0)) ||
        (pr.siegeMult != null && !Number.isFinite(pr.siegeMult)) ||
        (pr.pierce != null && !Number.isFinite(pr.pierce)) ||
        (pr.burn != null && !Number.isFinite(pr.burn)) ||
        (pr._attackCtx != null && (typeof pr._attackCtx !== 'object' || Array.isArray(pr._attackCtx))) ||
        (pr.from === 'tranq' && !Number.isFinite(pr.torporPower ?? pr.tamePower ?? 40))) {
      game.projectiles.splice(i, 1);
      continue;
    }
    // 弩矢按间隔离弦。只积分本步的飞行时间，远端落点不会因帧率越过射程。
    if (pr.scripture) {
      if (pr.isRemote || pr.scrollLayer!==(game.activeLayer||'surface')) {
        game.projectiles.splice(i,1);
        continue;
      }
      if (pr.scripture==='scroll_meteor') {
        pr.life-=dt;
        if (pr.life<=1e-8) {
          game.projectiles.splice(i,1);
          if (pr.from==='player') impactMeteor(game,pr);
        }
        continue;
      }
    }
    let step = Math.min(pr.life, dt);
    if (pr.delay > 0) {
      const wait = Math.min(dt, pr.delay);
      pr.delay -= wait;
      step = Math.min(pr.life, dt - wait);
    }
    if (!(step > 0)) continue;
    if (pr.follow) guideBolt(game,pr);
    updateArsenalProjectilePhysics(game, pr, enemies, step, (actor,dx,dy)=>moveEntity(world,actor,dx,dy,false,true));
    if (pr.art && pr.from==='player' && !pr.isRemote) {
      if (pr.zone) {
        if (Duel.tickTechniqueZone(game,pr,enemies,step,damageEnemy)) game.projectiles.splice(i,1);
        continue;
      }
      if (pr.art==='triad') Duel.bendSword(pr,step);
    }
    if (pr.zone && pr.from === 'player') {
      if (advanceGroundShot(game, pr, enemies, step, triggerSplashExplosion)) game.projectiles.splice(i, 1);
      continue;
    }
    if (pr.move && pr.from === 'player') {
      step = guideFieldShot(game, pr, step);
      if (!step) { game.projectiles.splice(i, 1); continue; }
    }
    const prevX = pr.x;
    const prevY = pr.y;
    const nextX = prevX + pr.vx * step;
    const nextY = prevY + pr.vy * step;
    if (!Number.isFinite(nextX) || !Number.isFinite(nextY) ||
        Math.abs(nextX - prevX) + Math.abs(nextY - prevY) > MAX_TRACE_TILES * TILE_SIZE) {
      game.projectiles.splice(i, 1);
      continue;
    }
    pr.life -= step;
    if (pr.life < 1e-8) pr.life = 0;

    // 3a. 先用严格 DDA 计算本帧在地形/山岩/墙体上的最大可通行终点（确保墙后目标绝不被穿墙命中！）
    let terrainTrace = null;
    let segEndX = nextX;
    let segEndY = nextY;
    const isAlliedProj = pr.from === 'player' || pr.from === 'ally' || (pr.fromPlayer === true && pr.from !== 'enemy');
    if (!pr.ignoreTerrain || (isAlliedProj && game.activeLayer === 'siege')) {
      terrainTrace = traceProjectileSegment(world, prevX, prevY, nextX, nextY, {
        hitHostileBuildings: isAlliedProj,
        ignoreTerrain: !!pr.ignoreTerrain,
      });
      if (terrainTrace.hit) {
        segEndX = terrainTrace.x;
        segEndY = terrainTrace.y;
      }
    }

    // 3b. 沿实际有效线段 (prev -> segEnd) 执行连续线段-圆实体碰撞（按最早命中参数 t 排序，杜绝高速弹幕跳过静止/高速目标！）
    let consumedByEntity = false;
    let redirected = false;
    if (pr.from === 'tranq') {
      let bestBeast = null;
      let bestHit = null;
      for (const b of game.beasts) {
        if (game.activeLayer !== 'surface' || b.tamed || b.hp <= 0) continue;
        const h = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, b.x, b.y, 22);
        if (h && (!bestHit || h.t < bestHit.t)) {
          bestHit = h;
          bestBeast = b;
        }
      }
      if (bestBeast && bestHit) {
        pr.x = bestHit.x;
        pr.y = bestHit.y;
        if (!pr.isRemote) dispatchNetCommand(game, 'ranching:tranq', {
          beastId: bestBeast.id, power: pr.torporPower ?? pr.tamePower ?? 40,
        });
        consumedByEntity = true;
      }
    } else if (isAlliedProj) {
      const hitCandidates = [];
      for (const en of enemies) {
        if (en.hp <= 0 || en._burrowed || pr.enemyHits?.has(en)) continue;
        const h = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, en.x, en.y, en.isBoss ? 26 : 18);
        if (h) hitCandidates.push({ en, hit: h });
      }
      if (game.activeLayer === 'surface' && Ranching.isRanchHost(game) &&
          (pr.from === 'player' || pr.fromPlayer || pr.attacker)) {
        for (const b of game.beasts || []) {
          if (!isWildTarget(b) || pr.hitBeasts?.has(b)) continue;
          const h = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, b.x, b.y, 17);
          if (h) hitCandidates.push({ en: b, hit: h });
        }
      }
      if (hitCandidates.length > 1) {
        hitCandidates.sort((a, b) => a.hit.t - b.hit.t);
      }
      for (const { en, hit: h } of hitCandidates) {
        if (en.hp <= 0) continue;
        pr.x = h.x;
        pr.y = h.y;
        // 玄铜盾卫举盾正面反弹弹幕 (shield_reflect)！火绳重铳/穿盾弹药直接击穿不反弹！
        if (en.typeId === 'shield_sentinel' && en.shieldUp && !pr.reflected && !pr.ignoreShield &&
            !(en.shredTimer > 0) && !pr.splash && !pr.affixSnap?.includes('armor_pierce')) {
          const pLen = Math.hypot(pr.vx, pr.vy) || 1;
          const dot = (pr.vx / pLen) * Math.cos(en.facing || 0) + (pr.vy / pLen) * Math.sin(en.facing || 0);
          if (dot < 0.25) {
            pr.from = 'enemy';
            pr.fromPlayer = false;
            pr.homingTurn = 0;
            pr.move = null;
            pr.art = null;
            pr.zone = null;
            pr.reflected = true;
            pr.vx = -pr.vx * 0.85;
            pr.vy = -pr.vy * 0.85;
            pr.dmg = Math.max(8, Math.round(pr.dmg * 0.6));
            pr.life = Math.min(0.95, Math.max(0.45, pr.life));
            pr.color = '#fbbf24';
            pr.splash = 0;
            en.shieldReflectTimer = 0.35;
            game.audio?.play?.('shield_reflect');
            game.spawnParticles?.(en.x, en.y, '#fbbf24', 10);
            game.spawnFloat?.(en.x, en.y - 22, '弹反！', '#fbbf24');
            break;
          }
        }
        if (pr.splash) {
          triggerSplashExplosion(game, pr);
          consumedByEntity = true;
          break;
        }
        if (en.speciesId) {
          if (game.multiplayer?.connected && !game.multiplayer.isHost) {
            if (pr.from === 'player' && !pr.isRemote) dispatchNetCommand(game, 'ranching:damage_beast', { beastId: en.id, dmg: pr.dmg });
          } else if (!pr.isRemote) Ranching.damageWildBeast(game, en, pr.dmg, pr.attacker ?? p);
          if (!(pr.pierce > 0)) { consumedByEntity = true; break; }
          (pr.hitBeasts ??= new Set()).add(en);
          pr.pierce--;
          continue;
        }
        const healthBefore=en.hp;
        const impact=pr.round?roundImpact(pr,en):null;
        damageEnemy(game, en, impact?.dmg ?? pr.dmg, pr.color, pr.x, pr.y, {
          pressure: impact?.pressure,
          fromPlayer: pr.from === 'player',
          isChain: !!pr.realmBlade,
          projectile: pr,
          fromAlly: pr.from === 'ally' || !!pr.sourceVehicleId,
          townGuard: !!pr.townGuard,
          fromDefender: pr.from==='ally' && !!(pr.turretBolt||pr.attacker),
          fromVehicleTurret: !!pr.sourceVehicleId || pr.kind === 'vehicle_gunner' || pr.kind === 'vehicle_turret',
          sourceVehicleId: pr.sourceVehicleId || null,
          isCrit: !!pr.isCrit,
          ignoreShield: !!pr.ignoreShield,
          holdPosition: impact?.stable || pr.move === 'frost_orbit' || pr.move === 'pin_detonator' ||
            ['brand','arc','link','triad','fault','cut'].includes(pr.art),
          weaponId:pr.weaponId,
          affixSnap: pr.affixSnap,
        });
        if (en.hp < healthBefore && pr.from === 'player') {
          if (impact) finishRound(game,en,impact);
          onRealmImpact(game,pr,en,damageEnemy);
        }
        if (pr.art && en.hp<healthBefore) Duel.onTechniqueHit(game,pr,en,enemies,damageEnemy);
        if (pr.pierce > 0) (pr.enemyHits ??= new Set()).add(en);
        if (pr.move && pr.from === 'player' && onFieldHit(game, pr, en, enemies, triggerSplashExplosion)) {
          redirected = true;
          break;
        }
        if (pr.knockback > 0 && !en.isBoss) {
          const pLen = Math.hypot(pr.vx, pr.vy) || 1;
          const recoil=impact?.knockback || pr.knockback;
          en.kbVx = (en.kbVx || 0) + (pr.vx / pLen) * recoil;
          en.kbVy = (en.kbVy || 0) + (pr.vy / pLen) * recoil;
        }
        if (pr.burn) en.burnTimer = Math.max(en.burnTimer || 0, pr.burn);
        if (pr.pierce > 0) {
          pr.pierce -= 1;
        } else {
          consumedByEntity = true;
          break;
        }
      }
      if (redirected || pr.from === 'enemy') continue;
      if (!consumedByEntity && pr.from === 'player' && !pr.isRemote && game.activeLayer === 'surface' && Array.isArray(game.starterCrates)) {
        for (const cr of game.starterCrates) {
          if (!cr || cr.opened) continue;
          const ch = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, cr.x, cr.y, 22);
          if (ch) {
            pr.x = ch.x;
            pr.y = ch.y;
            damageStarterCrate(game, cr, Math.max(18, pr.dmg));
            consumedByEntity = true;
            break;
          }
        }
      }

    } else if (pr.from==='enemy' && pr.echoLayer) {
      if (authority || pr.echoLayer!==game.activeLayer) consumedByEntity=true;
      else if (screenBolt(game,pr,segEndX,segEndY,segmentCircleIntersect(prevX,prevY,segEndX,segEndY,p.x,p.y,16)?.t??1,segmentCircleIntersect)) consumedByEntity=true;
      else if (segmentCircleIntersect(prevX,prevY,segEndX,segEndY,p.x,p.y,16)) {
        if (!guestCovered(game,pr.sourceEnemy,p)) hitFriendlyTarget(game,p,pr.sourceEnemy,pStats,
          {skipFormation:true,targetType:'player',isProjectile:true});
        consumedByEntity=true;
      }
    } else if (pr.from === 'enemy') {
      // 持久弹道攻击上下文：首次触阵或穿透缺口后一次性锁定 formationResolved，绝不二次拦截！
      if (!pr._attackCtx) {
        const ox = pr.sourceEnemy?.x ?? (prevX - (pr.vx || 0) * 0.12);
        const oy = pr.sourceEnemy?.y ?? (prevY - (pr.vy || 0) * 0.12);
        pr._attackCtx = createAttackContext(pr.sourceEnemy?.id || 'proj', ox, oy, pr.dmg, pr.sourceEnemy || null);
      }
      if (game.activeLayer === 'surface' && !pr._formationChecked && !pr._attackCtx.formationResolved && game.sectFormation?.active && game.sectFormation.shield > 0) {
        const sf = game.sectFormation;
        const domeHit = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, sf.centerX, sf.centerY, sf.radius || 0);
        if (domeHit) {
          const ix = sf.centerX + (domeHit.x - sf.centerX) * 0.82;
          const iy = sf.centerY + (domeHit.y - sf.centerY) * 0.82;
          const fRes = resolveFormationForContext(game, ix, iy, pr.dmg, pr._attackCtx, 'projectile');
          pr._formationChecked = true; // 无论被挡、部分吸收还是穿透缺口，均只结算一次！
          if (fRes.blocked) {
            game.spawnParticles?.(domeHit.x, domeHit.y, '#c084fc', 6);
            game.projectiles.splice(i, 1);
            continue;
          }
          if (fRes.absorbed > 0) {
            pr.dmg = Math.max(1, Math.round(fRes.remainingDmg));
          }
        }
      }
      // 收集玩家与活跃门人沿线段的连续命中，按最早命中参数 t 结算！
      let bestFriendly = null;
      let bestFHit = null;
      let bestIsPlayer = false;
      const pHit = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, p.x, p.y, 16);
      if (pHit) {
        bestFriendly = p;
        bestFHit = pHit;
        bestIsPlayer = true;
      }
      for (const d of game.disciples) {
        if (!isDiscipleActiveOnLayer(game, d)) continue;
        const dHit = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, d.x, d.y, 16);
        if (dHit && (!bestFHit || dHit.t < bestFHit.t)) {
          bestFriendly = d;
          bestFHit = dHit;
          bestIsPlayer = false;
        }
      }
      if (game.activeLayer === 'surface' && Array.isArray(game.beasts)) {
        for (const bt of game.beasts) {
          if (!bt || bt.hp <= 0 || bt.tamed || (!bt.knockedOut && pr.sourceEnemy?.targetBeastId !== bt.id)) continue;
          const bHit = segmentCircleIntersect(prevX, prevY, segEndX, segEndY, bt.x, bt.y, 20);
          if (bHit && (!bestFHit || bHit.t < bestFHit.t)) {
            bestFriendly = bt;
            bestFHit = bHit;
            bestIsPlayer = false;
          }
        }
      }
      if (screenBolt(game,pr,segEndX,segEndY,bestFHit?.t??1,segmentCircleIntersect)) {
        game.projectiles.splice(i,1);
        continue;
      }
      if (!pr.splash && !pr.reflected && !pr.isRemote) {
        moons??=game.projectiles.filter(m=>m?.moonWard && m.from==='player' && !m.isRemote);
        if (moons.length && blockWithMoon(game,moons,pr,segEndX,segEndY,bestFHit?.t??1,segmentCircleIntersect)) {
          if (pr.from==='enemy') game.projectiles.splice(i,1);
          continue;
        }
      }
      if (bestFriendly && bestFHit) {
        pr.x = bestFHit.x;
        pr.y = bestFHit.y;
        if (pr.splash) {
          triggerEnemySplashExplosion(game, pr, pStats);
        } else {
          hitFriendlyTarget(game, bestFriendly, { ...pr._attackCtx, dmg: pr.dmg, typeId: pr.sourceEnemy?.typeId || 'raider', x: pr.x, y: pr.y }, pStats, {
            skipFormation: !!pr._formationChecked,
            targetType: bestIsPlayer ? 'player' : 'disciple',
            isProjectile: true,
          });
        }
        consumedByEntity = true;
      }
    }

    if (consumedByEntity) {
      game.projectiles.splice(i, 1);
      continue;
    }

    // 3c. 未被前方实体消耗且命中地形/山岩/墙体 → 在精确边界结算墙体伤害/爆炸并销毁弹幕
    if (terrainTrace?.hit) {
      // 一次剑雨或剑域仅能在首个实际碰撞的山岩或残墙触发一次裂地。
      if (pr.breakCast && !pr.breakCast.spent && pr.from==='player' &&
          (terrainTrace.reason==='rock' || terrainTrace.reason==='ruin_wall') && hasSimulationAuthority(game)) {
        pr.breakCast.spent=true;
        RealmPowers.onPlayerAttackWorldBreak(game,terrainTrace.tx*TILE_SIZE+16,terrainTrace.ty*TILE_SIZE+16,
          Math.atan2(pr.vy,pr.vx),pr.dmg,true);
      }
      // The trace stops just before contact. Compare the safe and blocked cells
      // to recover the face normal, reflecting both axes at a diagonal corner.
      if (pr.bouncesLeft > 0 && pr.life > 0 && terrainTrace.reason !== 'hostile_building') {
        const onX = Math.floor(terrainTrace.x / TILE_SIZE) !== terrainTrace.tx;
        const onY = Math.floor(terrainTrace.y / TILE_SIZE) !== terrainTrace.ty;
        if (onX || onY) {
          pr.bouncesLeft--;
          pr.vx *= onX ? -0.88 : 0.88;
          pr.vy *= onY ? -0.88 : 0.88;
          pr.x = terrainTrace.x;
          pr.y = terrainTrace.y;
          game.spawnParticles?.(pr.x, pr.y, pr.color, 6);
          continue;
        }
      }
      if (pr.move === 'crescent_return' && !pr.returning) {
        turnRing(pr);
        pr.x = prevX;
        pr.y = prevY;
        continue;
      }
      pr.x = terrainTrace.x;
      pr.y = terrainTrace.y;
      // DDA 返回的安全坐标在墙外，伤害必须结算到命中格，而非终点所在格。
      if (isAlliedProj && terrainTrace.reason === 'hostile_building' && !pr.splash) {
        damageHostileBuildingTile(game, terrainTrace.tile, Math.round(pr.dmg * (pr.siegeMult ?? 1)));
      }
      if (pr.from === 'enemy' && !pr.echoLayer && terrainTrace.reason === 'wall') {
        if (!pr._attackCtx) {
          const ox = pr.sourceEnemy?.x ?? prevX;
          const oy = pr.sourceEnemy?.y ?? prevY;
          pr._attackCtx = createAttackContext(pr.sourceEnemy?.id || 'proj', ox, oy, pr.dmg, pr.sourceEnemy || null);
        }
        damageFriendlyBuilding(game, terrainTrace.tx, terrainTrace.ty, Math.max(1, Math.round(pr.dmg || 0)), pr._attackCtx);
      }
      if (pr.splash && isAlliedProj) {
        triggerSplashExplosion(game, pr);
      } else if (pr.splash && pr.from === 'enemy') {
        triggerEnemySplashExplosion(game, pr, pStats);
      }
      game.spawnParticles?.(terrainTrace.x, terrainTrace.y, '#94a3b8', 5, { gravity: 200, vyBias: -60 });
      game.projectiles.splice(i, 1);
      continue;
    }

    pr.x = nextX;
    pr.y = nextY;
    if (pr.life <= 0) {
      if (pr.art==='fault') Duel.leaveFault(game,pr);
      if (pr.splash && isAlliedProj) {
        triggerSplashExplosion(game, pr);
      } else if (pr.splash && pr.from === 'enemy') {
        triggerEnemySplashExplosion(game, pr, pStats);
      }
      game.projectiles.splice(i, 1);
      continue;
    }
  }

  // v3.2.0/v3.2.1 闪避留雷引爆推进 + 撞星连爆窗口衰减
  if ((game._starDetonateComboTimer || 0) > 0) {
    game._starDetonateComboTimer = Math.max(0, game._starDetonateComboTimer - dt);
    if (game._starDetonateComboTimer <= 0) game._starDetonateCombo = 0;
  }
  updateDashMines(game, dt);

  // 清理被护山雷击反制阵或闪避灵雷击杀的敌怪
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (enemies[i].hp <= 0) {
      finalizeEnemyDeath(game, enemies[i]);
      enemies.splice(i, 1);
    }
  }

  // 最后一发弹丸可能正好拆掉军营。攻克后绝不强制瞬移传回！开启要塞大门与宝库，交由玩家自由搜刮并择定收编/拆毁/班师！
  if (game.activeLayer === 'siege' && world?.victoryClaimed && world.patrol) SiegeCampaign.tickPatrol(game,world,dt,createFactionSiegeUnit);
  if (game.activeLayer === 'siege' && !world?.victoryClaimed && (world?.operation || enemies.length === 0)) {
    if (world?.operation) SiegeCampaign.tickCampaign(game, dt);
    const capture = tryCaptureSiege(game);
    if (capture) {
      if (typeof game.onSiegeVictoryClaimed === 'function') {
        game.onSiegeVictoryClaimed(capture);
      } else {
        game.exitSiege(true, capture);
      }
    }
  }
}

export function tryCaptureSiege(game) {
  if (game.activeLayer !== 'siege' || !hasSimulationAuthority(game)) return null;
  const world = game.getCurrentWorld();
  if (!world?.settlement || world.victoryClaimed) return null;
  if (world.operation) {
    if (!SiegeCampaign.campaignWon(world.operation) || !(game.player?.hp > 0) || game.player.downed || game.player.dead) return null;
    const result = Cosmos.commitCapture(game, world.settlement, 'siege');
    return result?.ok ? result : null;
  }
  if (game.getCurrentEnemies().some(e => e?.hp > 0 && !e.dead)) return null;
  let barracks = 0;
  forEachBuildingTile(world, tile => {
    const b = tile.building;
    if (b?.hostile && b.id === 'enemy_barracks' && b.hp > 0) barracks++;
  });
  if (barracks) {
    if (!world._barracksHintShown) {
      world._barracksHintShown = true;
      game.toast(`敌军守将已清！请摧毁残余 ${barracks} 座【敌方军营】彻底攻克要塞！`, 'warn');
    }
    return null;
  }
  if (!fortressBreached(world)) {
    if (!world._breachHintShown) {
      world._breachHintShown = true;
      game.toast('守军已清，请破坏城门或城墙，打开通往城内的道路！', 'warn');
    }
    return null;
  }
  const result = Cosmos.commitCapture(game, world.settlement, 'siege');
  return result.ok || result.alreadyCaptured ? result : null;
}

function resolveFocusBuildingTile(world, focus) {
  if (!focus || !world?.tiles) return null;
  let tx, ty;
  if (typeof focus.tx === 'number' && typeof focus.ty === 'number') {
    tx = focus.tx;
    ty = focus.ty;
  } else if (typeof focus.x === 'number' && typeof focus.y === 'number') {
    tx = focus.x < world.width ? Math.floor(focus.x) : Math.floor(focus.x / TILE_SIZE);
    ty = focus.y < world.height ? Math.floor(focus.y) : Math.floor(focus.y / TILE_SIZE);
  } else {
    return null;
  }
  const t = getBuildingAnchorTile(world, tx, ty);
  return (t?.building?.hostile && t.building.hp > 0) ? t : null;
}

function findHostileBuilding(world, x, y, priorityIds) {
  let best = null, bestRank = Infinity, bestDistance = Infinity;
  forEachBuildingTile(world, tile => {
    const b = tile.building;
    if (!b?.hostile || b.hp <= 0) return;
    const rank = priorityIds.indexOf(b.id);
    if (rank < 0 || rank > bestRank) return;
    const distance = Math.hypot((tile.x + 0.5) * TILE_SIZE - x, (tile.y + 0.5) * TILE_SIZE - y);
    if (rank < bestRank || distance < bestDistance) {
      best = tile;
      bestRank = rank;
      bestDistance = distance;
    }
  });
  return best;
}

function stepTowardWithSiegeNav(game, world, ent, tx, ty, step, flying = false) {
  if (!flying && game.activeLayer === 'siege') {
    const flow = SiegeOrders.buildSiegeFlowField(world, [{ tx: Math.floor(tx / TILE_SIZE), ty: Math.floor(ty / TILE_SIZE) }]);
    const next = flow?.getStep(Math.floor(ent.x / TILE_SIZE), Math.floor(ent.y / TILE_SIZE));
    if (next && (next.dx || next.dy)) {
      stepToward(world, ent, (next.tx + 0.5) * TILE_SIZE, (next.ty + 0.5) * TILE_SIZE, step, false);
      return;
    }
    const moatWestX = 16 * TILE_SIZE;
    const moatEastX = (world.isSpaceSiege || world.siegeTheme === 'tianting') ? 19 * TILE_SIZE : 18 * TILE_SIZE;
    const bridgeMinY = 13.3 * TILE_SIZE;
    const bridgeMaxY = 15.7 * TILE_SIZE;
    const bridgeMidY = 14.5 * TILE_SIZE;
    // 西岸过河攻城：先自动引导至石桥/星桥桥头，避免卡在护城河/熔岩壕/毒瘴壕岸边！
    if (ent.x < moatWestX && tx >= moatEastX && (ent.y < bridgeMinY || ent.y > bridgeMaxY)) {
      stepToward(world, ent, 15.5 * TILE_SIZE, bridgeMidY, step, false);
      return;
    }
    if (ent.x > moatEastX && tx < moatWestX && (ent.y < bridgeMinY || ent.y > bridgeMaxY)) {
      stepToward(world, ent, (moatEastX / TILE_SIZE + 0.5) * TILE_SIZE, bridgeMidY, step, false);
      return;
    }
  }
  stepToward(world, ent, tx, ty, step, flying);
}

function destroyBuilding(game, world, tx, ty) {
  const removed = removeMultiTileBuilding(world, tx, ty, { skipRecompute: true });
  if (!removed.ok) return;
  recomputeMultiBlockStructures(world);
  const layer = world.layerType || world.layer || game.activeLayer || 'surface';
  // 清除后格子不再带有锚点，向联机层传递同一批已清除格，保留逐格通知。
  const opts = removed.tiles.length > 1 ? { layer, footprint: removed.tiles } : { layer };
  for (const cell of removed.tiles) {
    game.notifyTileMutation?.(cell.x, cell.y, cell, opts);
  }
}

function damageHostileBuildingTile(game, tile, dmg, hitAnchors = null) {
  if (game.activeLayer === 'siege' && game.worlds?.siege?.operation && !hasSimulationAuthority(game)) return false;
  const world = game.getCurrentWorld();
  tile = getBuildingAnchorTile(world, tile);
  if (!tile?.building?.hostile || !Number.isFinite(dmg) || hitAnchors?.has(tile)) return false;
  hitAnchors?.add(tile);
  const b = tile.building;
  const wx = tile.x * TILE_SIZE + 16;
  const wy = tile.y * TILE_SIZE + 16;
  b.hp -= dmg;
  game.spawnFloat(wx, tile.y * TILE_SIZE, `-${dmg}`, '#facc15');
  game.spawnParticles(wx, wy, b.id === 'fortress_gate' ? '#b83b2a' : '#94a3b8', 5);
  if (b.hp <= 0) {
    const bName = BUILDINGS[b.id]?.name || '敌方工事';
    game.spawnParticles(wx, wy, '#e9c46a', 14);
    if (b.id === 'fortress_gate' || b.id === 'enemy_barracks') {
      // 城门/军营崩塌：触发微顿帧、强震屏、大块砖木碎屑粒子与敌军士气动摇溃退！
      setHitStop(game, 0.05);
      game.addScreenShake?.(9.5);
      game.effects.push({ type: 'gate_collapse', x: wx, y: wy, radius: 118, life: 0.65, maxLife: 0.65, color: '#e9c46a' });
      game.effects.push({ type: 'shockwave', x: wx, y: wy, radius: 118, life: 0.55, maxLife: 0.55, color: '#e9c46a' });
      game.spawnParticles(wx, wy, '#b83b2a', 12, { gravity: 320, vyBias: -145, size: 5, debris: true });
      game.spawnParticles(wx, wy, '#a16207', 10, { gravity: 300, vyBias: -130, size: 5, debris: true });
      game.spawnParticles(wx, wy, '#94a3b8', 8,  { gravity: 340, vyBias: -120, size: 4, debris: true });
      const moraleRadius = b.id === 'fortress_gate' ? 520 : 380;
      let floated = 0;
      for (const en of game.getCurrentEnemies()) {
        if (en.hp <= 0 || en.isBoss) continue;
        if (Math.hypot(en.x - wx, en.y - wy) <= moraleRadius) {
          en.slowTimer = Math.max(en.slowTimer || 0, 4.2);
          en.moraleFleeTimer = 2.0;
          en.moraleSrcX = wx;
          en.moraleSrcY = wy;
          en.bubble = {
            text: b.id === 'fortress_gate' ? '城门破了！快撤！' : '军营塌了！顶不住了！',
            timer: 3.0,
          };
          if (floated < 3) {
            game.spawnFloat(en.x, en.y - 20, '士气动摇！', '#fca5a5');
            floated += 1;
          }
        }
      }
      game.audio?.play?.('gong');
      if (b.id === 'fortress_gate') {
        game.toast('城门崩塌！砖木横飞，敌方守军士气动摇！全军杀入要塞！', 'good');
      } else {
        game.toast(`成功摧毁【${bName}】，敌军增援切断且士气大跌！`, 'good');
      }
    }
    destroyBuilding(game, world, tile.x, tile.y);
  }
  return true;
}

function damageHostileBuildingsInRadius(game, cx, cy, radius, dmg) {
  const world = game.getCurrentWorld();
  if (!world?.tiles) return 0;
  const hitAnchors = new Set();
  let hits = 0;
  const minTx = Math.max(0, Math.floor((cx - radius) / TILE_SIZE));
  const maxTx = Math.min(world.width - 1, Math.ceil((cx + radius) / TILE_SIZE));
  const minTy = Math.max(0, Math.floor((cy - radius) / TILE_SIZE));
  const maxTy = Math.min(world.height - 1, Math.ceil((cy + radius) / TILE_SIZE));
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const t = getTile(world, tx, ty, false);
      if (!t?.building && !t?.buildingPartOf) continue;
      if (Math.hypot(tx * TILE_SIZE + 16 - cx, ty * TILE_SIZE + 16 - cy) <= radius + 14) {
        if (damageHostileBuildingTile(game, t, dmg, hitAnchors)) hits += 1;
      }
    }
  }
  return hits;
}

function triggerSplashExplosion(game, pr) {
  const r = pr.splash || 68;
  if (pr.scripture==='scroll_fireball' && pr.from==='player' && hasSimulationAuthority(game)) {
    RealmPowers.onPlayerAttackWorldBreak(game,pr.x,pr.y,Math.atan2(pr.vy,pr.vx),pr.dmg,true);
  }
  game.effects.push({ type: 'shockwave', x: pr.x, y: pr.y, radius: r, life: 0.42, maxLife: 0.42, color: pr.color || '#f97316' });
  game.spawnParticles(pr.x, pr.y, pr.color || '#f97316', 16);
  const isNet = pr.move === 'snare_net';
  game.audio?.play?.(isNet ? 'magic' : 'cannon');
  if (!isNet) ScavengeMod.emitSoundWave(game, pr.x, pr.y, Math.max(360, Math.round(r * 4.8)), 'explosion');
  for (const en of playerTargets(game)) {
    if (en.hp > 0 && Math.hypot(en.x - pr.x, en.y - pr.y) <= r) {
      const before=en.hp;
      damageEnemy(game, en, pr.dmg, pr.color || '#fb923c', pr.x, pr.y, {
        fromPlayer: pr.from === 'player', projectile: pr, isHeavy: !isNet, holdPosition: isNet,
        isCrit: !!pr.isCrit, affixSnap: pr.affixSnap, scrollFire:pr.scripture==='scroll_fireball'?1:0,
      });
      if (pr.burn && !en.speciesId && (!pr.scripture || (en.hp>0 && en.hp<before))) en.burnTimer = Math.max(en.burnTimer || 0, pr.burn);
      if (pr.shred > 0 && !en.speciesId) en.shredTimer = Math.max(en.shredTimer || 0, pr.shred);
    }
  }
  if (!isNet && game.activeLayer === 'siege') {
    damageHostileBuildingsInRadius(game, pr.x, pr.y, r, Math.round(pr.dmg * (pr.siegeMult || 1.5)));
  }
}

function createAttackContext(sourceId, originX, originY, dmg, realEnemy = null) {
  return {
    sourceId: sourceId || nextId('atk'),
    originX,
    originY,
    x: originX,
    y: originY,
    incomingSector: -1,
    formationResolved: false,
    formationBlocked: false,
    remainingDamage: Math.max(0, Number(dmg) || 0),
    attacker: realEnemy || null,
    _realEnemy: realEnemy || null,
  };
}

function isSectorProtectedByFormation(game, angle) {
  if (typeof Formation.isFormationSectorActive === 'function') {
    return Formation.isFormationSectorActive(game, angle);
  }
  const sf = game?.sectFormation;
  if (!sf || !sf.active || sf.shield <= 0) return false;
  const norm = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const sector = Math.floor(((norm + Math.PI / 8) % (Math.PI * 2)) / (Math.PI / 4)) & 7;
  return !Array.isArray(sf.breachedSectors) || !sf.breachedSectors.includes(sector);
}

function scaleEnemyForNgPlus(game, en) {
  if (!game || !en || en._ngScaled === true) return en;
  const ng = typeof getNgPlusModifiers === 'function' ? getNgPlusModifiers(game) : null;
  if (!ng || !ng.active) return en;
  const hpMult = en.isBoss ? (ng.bossHpMult || ng.enemyHpMult || 1) : (ng.enemyHpMult || 1);
  const dmgMult = ng.enemyDmgMult || 1;
  const spdMult = ng.enemySpeedMult || 1;
  const baseHp = Number.isFinite(en._ngBaseHp) ? en._ngBaseHp : (en.maxHp || 100);
  const baseDmg = Number.isFinite(en._ngBaseDmg) ? en._ngBaseDmg : (en.dmg || 15);
  const baseSpd = Number.isFinite(en._ngBaseSpd) ? en._ngBaseSpd : (en.speed || 70);
  const hpRatio = en.maxHp > 0 ? Math.max(0, Math.min(1, (en.hp ?? en.maxHp) / en.maxHp)) : 1;

  en._ngBaseHp = baseHp;
  en._ngBaseDmg = baseDmg;
  en._ngBaseSpd = baseSpd;
  en._ngScaled = true;
  en._ngScaleSig = `${ng.cycle || 1}:${ng.lawId || ''}:${hpMult}:${dmgMult}:${spdMult}`;

  if (hpMult !== 1) {
    en.maxHp = Math.max(1, Math.round(baseHp * hpMult));
    en.hp = Math.min(en.maxHp, Math.max(1, Math.round(en.maxHp * hpRatio)));
  }
  if (dmgMult !== 1) {
    en.dmg = Math.max(1, Math.round(baseDmg * dmgMult));
  }
  if (spdMult !== 1) {
    en.speed = Math.max(20, Math.round(baseSpd * spdMult));
  }
  return en;
}

function resolveFormationForContext(game, tx, ty, dmg, ctx, targetType = 'player') {
  if (ctx?.formationResolved) {
    return {
      absorbed: 0,
      remainingDmg: ctx.formationBlocked ? 0 : (ctx.remainingDamage ?? dmg),
      blocked: !!ctx.formationBlocked,
      sector: ctx.incomingSector ?? -1,
      breached: false,
      alreadyResolved: true,
    };
  }
  const res = applyFormationIntercept(game, tx, ty, dmg, ctx, { isPillar: targetType === 'pillar', targetType });
  if (ctx) {
    ctx.formationResolved = true;
    ctx.incomingSector = res.sector ?? -1;
    ctx.formationBlocked = !!res.blocked;
    ctx.remainingDamage = Math.max(0, Number(res.remainingDmg) || 0);
  }
  return res;
}

function triggerEnemySplashExplosion(game, pr, pStats) {
  const r = pr.splash || 52;
  game.effects.push({ type: 'shockwave', x: pr.x, y: pr.y, radius: r, life: 0.4, maxLife: 0.4, color: pr.color || '#f97316' });
  game.spawnParticles(pr.x, pr.y, pr.color || '#f97316', 14, { gravity: 200, vyBias: -80 });
  game.audio?.play?.('cannon');
  ScavengeMod.emitSoundWave(game, pr.x, pr.y, Math.max(340, Math.round(r * 4.6)), 'explosion');

  // 同一爆炸共享唯一持久攻击上下文（玩家与门人复用同一来向与一次性大阵结算！）
  const atkCtx = pr._attackCtx || createAttackContext(pr.sourceEnemy?.id || 'splash', pr.x, pr.y, pr.dmg, pr.sourceEnemy || null);
  if (!pr._formationChecked && !atkCtx.formationResolved && game.activeLayer === 'surface') {
    resolveFormationForContext(game, pr.x, pr.y, pr.dmg, atkCtx, 'player');
    pr._formationChecked = true;
  }
  if (atkCtx.formationBlocked) return;
  const effBase = atkCtx.formationResolved ? Math.max(1, Math.round(atkCtx.remainingDamage)) : pr.dmg;

  if (Math.hypot(game.player.x - pr.x, game.player.y - pr.y) <= r) {
    hitFriendlyTarget(game, game.player, { ...atkCtx, dmg: effBase, typeId: 'raider', x: pr.x, y: pr.y }, pStats, { skipFormation: true, targetType: 'player' });
  }
  for (const d of game.disciples) {
    if (isDiscipleActiveOnLayer(game, d) && Math.hypot(d.x - pr.x, d.y - pr.y) <= r) {
      hitFriendlyTarget(game, d, { ...atkCtx, dmg: Math.max(1, Math.round(effBase * 0.8)), typeId: 'raider', x: pr.x, y: pr.y }, pStats, { skipFormation: true, targetType: 'disciple' });
    }
  }
}

function applyFormationIntercept(game, x, y, dmg, attacker = null, opts = null) {
  if (typeof Formation.absorbFormationDamage !== 'function' || dmg <= 0) {
    return { absorbed: 0, remainingDmg: dmg, blocked: false, sector: -1, breached: false, counterTriggered: false };
  }
  const realAtk = attacker?.attacker || attacker?._realEnemy || attacker;
  // 若传入为持久攻击上下文，直接原样透传（含 originX/originY/attacker/formationResolved），绝不污染敌怪本体字段
  const isCtx = !!(attacker && typeof attacker === 'object' && (
    'originX' in attacker || 'incomingSector' in attacker || 'formationResolved' in attacker || 'attacker' in attacker
  ));
  if (isCtx && !attacker.attacker && realAtk && realAtk !== attacker) {
    attacker.attacker = realAtk;
  }
  const atkArg = isCtx ? attacker : realAtk;
  const res = Formation.absorbFormationDamage(game, x, y, dmg, atkArg, opts);
  if (realAtk && typeof realAtk.hp === 'number' && realAtk.hp <= 0 && !realAtk._deathSettled) {
    finalizeEnemyDeath(game, realAtk);
  }
  return res;
}

const PASS_DEFENSE_BUILDING_IDS = new Set([
  'pass_gatehouse', 'warning_bell', 'brick_wall', 'fortress_gate',
  'auto_door', 'arrow_turret', 'tesla_turret', 'memorial_stele',
]);

// 统一我方建筑承伤入口（P0-04 + P1-12）：关楼与关口防务优先经 Formation.absorbGatehouseDamage 扣盾，再过主护山大阵，仅余伤扣建筑 HP！
export function damageFriendlyBuilding(game, tx, ty, dmg, attackerOrCtx = null) {
  const world = game?.getCurrentWorld?.();
  const tile = world ? getBuildingAnchorTile(world, tx, ty) : null;
  if (!tile?.building || tile.building.hostile || tile.building.hp <= 0 || !Number.isFinite(dmg)) {
    return { ok: false, blocked: false, remainingDmg: 0, destroyed: false, attackerKilled: false };
  }
  tx = tile.x;
  ty = tile.y;
  const bId = tile.building.id;
  const isPillar = bId === 'spirit_pillar';
  const bWx = tx * TILE_SIZE + 16;
  const bWy = ty * TILE_SIZE + 16;
  const realAtk = attackerOrCtx?.attacker || attackerOrCtx?._realEnemy || attackerOrCtx;

  let effIncoming = Math.max(0, dmg);
  let gatehouseBlocked = false;
  let gatehouseAbsorbed = 0;

  // P1-12：镇山关楼及关口防务设施优先由所属关隘的关楼护盾吸收来犯伤害，仅将穿透余伤扣减建筑 HP！
  if (effIncoming > 0 && game.activeLayer === 'surface' && PASS_DEFENSE_BUILDING_IDS.has(bId) && typeof Formation.absorbGatehouseDamage === 'function') {
    const owningPassId = Formation.resolveCanonicalPassId(world, tx, ty);
    if (owningPassId) {
      const ghRes = Formation.absorbGatehouseDamage(game, owningPassId, effIncoming, realAtk);
      if (ghRes && ghRes.absorbed > 0) {
        gatehouseAbsorbed = ghRes.absorbed;
        effIncoming = Math.max(0, Number(ghRes.remainingDmg) || 0);
        if (ghRes.blocked || effIncoming <= 0) {
          gatehouseBlocked = true;
          game.spawnParticles?.(bWx, bWy, '#38f9d7', 6);
        }
      }
    }
  }

  // 严禁提前拆包 attackerOrCtx，确保含 formationResolved 的持久上下文直接命中 formation.js 缓存分支零二次扣盾！
  const fRes = (!gatehouseBlocked && effIncoming > 0 && typeof Formation.absorbFormationDamage === 'function')
    ? Formation.absorbFormationDamage(game, bWx, bWy, effIncoming, attackerOrCtx, { isPillar, targetType: isPillar ? 'pillar' : 'building' })
    : { absorbed: 0, remainingDmg: effIncoming, blocked: gatehouseBlocked };

  const fullyBlocked = gatehouseBlocked || !!fRes.blocked || (Number(fRes.remainingDmg) || 0) <= 0;
  let destroyed = false;
  if (!fullyBlocked) {
    const effDmg = Math.max(1, Math.round(fRes.remainingDmg));
    tile.building.hp -= effDmg;
    game.spawnParticles?.(bWx, bWy, '#94a3b8', 4);
    if (tile.building.hp <= 0) {
      destroyed = true;
      const bName = BUILDINGS[bId]?.name || (isPillar ? '护山阵基灵柱' : '城墙');
      game.addLog?.(`建筑【${bName}】被敌袭摧毁！`, 'warn');
      destroyBuilding(game, world, tx, ty);
      if (isPillar) {
        Formation.recordPillarDestroyed?.(game, tx, ty);
        game.audio?.play?.('formation_break');
        game.toast?.(`【${bName}】被敌军摧毁！护山大阵对应方位出现缺口！`, 'warn');
        Formation.evaluateSectFormation?.(game, true);
      } else if (bId === 'sect_palace' || bId === 'pass_gatehouse') {
        game.audio?.play?.('formation_break');
        game.toast?.(`【${bName}】被敌军摧毁！防线护盾出现缺口！`, 'warn');
        Formation.evaluateSectFormation?.(game, true);
      }
    } else {
      markTileDirty(world, tile);
      syncBuildingIndexForTile(world, tile);
    }
  } else {
    game.spawnParticles?.(bWx, bWy, gatehouseBlocked ? '#38f9d7' : '#c084fc', 5);
  }

  // 建筑伤害结算完成后，再结算被雷击反制阵反杀的攻击者
  let attackerKilled = false;
  if (realAtk && typeof realAtk.hp === 'number' && realAtk.hp <= 0) {
    attackerKilled = true;
    if (!realAtk._deathSettled) finalizeEnemyDeath(game, realAtk);
  }
  return {
    ok: true,
    blocked: fullyBlocked,
    remainingDmg: fullyBlocked ? 0 : fRes.remainingDmg,
    gatehouseAbsorbed,
    destroyed,
    attackerKilled,
  };
}

function damageHostileBuildingNear(game, x, y, dmg, hitAnchors = null) {
  const world = game.getCurrentWorld();
  const tx = Math.floor(x / TILE_SIZE);
  const ty = Math.floor(y / TILE_SIZE);
  const tile = getTile(world, tx, ty, false);
  return damageHostileBuildingTile(game, tile, dmg, hitAnchors);
}

export function damagePlayerFromBoss(game, source, dmg) {
  if (source && typeof source.x === 'number' && typeof source.y === 'number' && game?.player) {
    const ang = Math.atan2(game.player.y - source.y, game.player.x - source.x);
    source.facingDir = CombatAnim.angleToCardinalDir(ang, source.facingDir || 'south');
    CombatAnim.triggerStrike(source, { angle: ang, dir: source.facingDir, weaponType: 'melee', isHeavy: true });
  }
  hitFriendlyTarget(game, game.player, { ...source, dmg }, getPlayerStats(game));
}

export function hitTitanTarget(game, attacker, dmg, grace) {
  if (!(game.player?.hp > 0) || game.player.invuln > 0 || !hasSimulationAuthority(game)) return;
  const hp = game.player.hp;
  const stats = typeof game.hasPolicy === 'function' ? getPlayerStats(game) : {def: game.player.def || 0};
  hitFriendlyTarget(game, game.player, {...attacker,dmg}, stats);
  if (game.player.hp < hp) game.player.invuln = Math.max(game.player.invuln || 0, grace);
}

function settleFallen(game,d) {
  game.addLog?.(d.name+' 在战斗中力竭倒下。','warn');
  if (d.loadout || d.isSiegeEngine) Armory.handleUnitCasualtyAndRetreat(game,d,{survived:false});
  recordDiscipleFallen(game,d);
}

function hitFriendlyTarget(game, target, attacker, pStats, opts = null) {
  if (!target || target.hp <= 0) return;
  if (target !== game.player && game.activeLayer === 'surface' && !hasSimulationAuthority(game)
    && game.disciples?.includes(target)) return;
  if (target === game.player && (game.player.downed || game.player.invuln > 0)) return;
  if (game.activeLayer === 'siege' && target !== game.player && !isSiegeParticipant(game, target)) return;

  // 宗门物理护山大阵防御统一接入（显式传 targetType，且尊重已结算攻击上下文防二次拦截！野生昏迷灵兽不受护山阵庇护）
  let incomingDmg = attacker?.dmg;
  if (!Number.isFinite(incomingDmg) || incomingDmg <= 0) return;
  const isWildKnockedBeast = Boolean(target && target.tamed === false && target.knockedOut);
  const alreadyResolved = !!(opts?.skipFormation || attacker?.formationResolved || isWildKnockedBeast);
  const targetType = opts?.targetType || (target === game.player ? 'player' : 'disciple');
  if (!alreadyResolved && incomingDmg > 0 && game.activeLayer === 'surface') {
    const fRes = applyFormationIntercept(game, target.x, target.y, incomingDmg, attacker, { isPillar: false, targetType });
    if (fRes.blocked) {
      CombatAnim.triggerHurt(target, { fromX: attacker?.x, fromY: attacker?.y, isShielded: true });
      const nowSim = typeof game.simElapsed === 'number' ? game.simElapsed : (game.elapsed || 0);
      if (!target._lastFormFloatAt || (nowSim - target._lastFormFloatAt) >= 0.45) {
        target._lastFormFloatAt = nowSim;
        game.spawnFloat?.(target.x, target.y - 24, '护山阵盾格挡', '#c084fc');
      }
      if (target === game.player) game.player.invuln = Math.max(game.player.invuln || 0, 0.14);
      return;
    }
    incomingDmg = Math.max(1, Math.round(fRes.remainingDmg));
  }

  // 宗门传世传统【归灯誓】：在四大关隘要冲守关作战时享 12% 守关减伤！
  const tradModsHit = Traditions.getTraditionModifiers(game);
  if (incomingDmg > 0 && tradModsHit.passDamageReduction > 0 && game.activeLayer === 'surface') {
    const sw = game.worlds?.surface;
    const tTile = sw ? getTile(sw, Math.floor(target.x / TILE_SIZE), Math.floor(target.y / TILE_SIZE), false) : null;
    if (tTile?.isMountainPass || (sw && findNearestBuildingTask(sw, target.x, target.y, 7, (t) => t.building?.id === 'pass_gatehouse' && !t.building.blueprint))) {
      incomingDmg = Math.max(1, Math.round(incomingDmg * (1 - tradModsHit.passDamageReduction)));
    }
  }
  if (!Number.isFinite(incomingDmg)) return;
  if (target === game.player) {
    // 赛博义体【电磁偏转盾】：远程弹幕来袭时自动偏转 60% 伤害！
    const anatMods = pStats?.anatomyMods || Anatomy.getAnatomyModifiers(game);
    if (opts?.isProjectile && incomingDmg > 0) {
      const defl = Anatomy.tryDeflectProjectile(game, incomingDmg, { isProjectile: true });
      if (defl.deflected) incomingDmg = defl.reducedDmg;
    }
    const armyDr = getArmyUpgradeBonus(game).dmgReduction || 0;
    const starDr = getPlayerAffixState(game).activeAffixes.has('star_blessing') ? 0.18 : 0;
    const oathDr = pStats?.oathBuff?.dmgReduction || 0;
    const ngIncMult = pStats?.ngMods?.active ? (pStats.ngMods.incomingDmgMult || 1.0) : 1.0;
    const meleeTraitMult = opts?.isProjectile ? 1.0 : (anatMods.meleeDmgTakenMult || 1.0);
    let realDmg = Math.max(2, Math.round((incomingDmg - pStats.def * 0.45) * (1 - armyDr) * (1 - starDr) * (1 - oathDr) * ngIncMult * meleeTraitMult));
    if (!Number.isFinite(realDmg)) return;
    // 玄武护盾优先吸收伤害
    if ((game.player.shield || 0) > 0) {
      const absorbed = Math.min(game.player.shield, realDmg);
      game.player.shield -= absorbed;
      realDmg -= absorbed;
      if (absorbed > 0) {
        game.spawnFloat(game.player.x, game.player.y - 24, `吸收 ${absorbed}`, '#5fa886');
      }
      if (realDmg <= 0) {
        CombatAnim.triggerHurt(game.player, { fromX: attacker?.x, fromY: attacker?.y, isShielded: true });
        game.player.invuln = 0.2;
        return;
      }
    }
    if (realDmg >= game.player.hp && ArtisanMachines.avertLethalStrike(game, realDmg)) return;
    game.player.hp = Math.max(0, game.player.hp - realDmg);
    game.player.invuln = 0.25;
    game.player.hitFlash = 0.22;
    CombatAnim.triggerHurt(game.player, { fromX: attacker?.x, fromY: attacker?.y, isShielded: false, isHeavy: realDmg >= 25 });
    game.damageVignette = 0.48;
    game.addScreenShake?.(5.5);
    if (typeof attacker.x === 'number' && typeof attacker.y === 'number' && !game.player.seatedAtPalace) {
      const recAng = Math.atan2(game.player.y - attacker.y, game.player.x - attacker.x);
      game.player.kbVx = Math.cos(recAng) * 145;
      game.player.kbVy = Math.sin(recAng) * 145;
    }
    game.spawnParticles(game.player.x, game.player.y, '#ff6b6b', 7, { gravity: 230, vyBias: -90 });
    game.spawnFloat(game.player.x, game.player.y - 16, `-${realDmg}`, '#ff6b6b');
    game.audio.play('hurt');

    // v3.2.0 联机濒死倒地救援态：联机中气血归零进入 25 秒可慢爬求救倒地态，免疫二次致死伤并等待队友 [F] 拉起！
    if (game.player.hp <= 0 && (isCoopSessionActive(game) || opts?.forceCoopDowned)) {
      enterPlayerDownedState(game, attacker?.name || attacker?.typeId || '');
      return;
    }

    // 五部位伤病结算（护山阵/玄武盾穿透后按真实伤害结算部位损耗与流血/感染/骨折！）
    Anatomy.applyCombatTrauma(game, realDmg, attacker, { isProjectile: !!opts?.isProjectile });

    const enDef = ENEMY_TYPES[attacker.typeId];
    if (enDef?.infectChance) {
      const resist = (pStats.relic?.infectResist || 0) + (game.hasTech('modern_med') ? 0.4 : 0) + (anatMods.infectResistBonus || 0);
      if (Math.random() < enDef.infectChance * Math.max(0.04, 1 - resist)) {
        game.player.infected = 60;
        game.toast('被魔尸咬伤感染尸毒！请立即使用【清毒抗生素】！', 'warn');
      } else if (Math.random() < 0.25 && !hasDaoSkillFlag(game.player, 'longevity_body')) {
        game.player.bleeding = 12;
      }
    }
  } else {
    let take = watchProtection(game, target, incomingDmg);
    let absorbedShield = 0;
    if ((target.shield || 0) > 0) {
      const abs = Math.min(target.shield, take);
      target.shield -= abs;
      take -= abs;
      absorbedShield = abs;
    }
    if (absorbedShield > 0 && take <= 0) {
      CombatAnim.triggerHurt(target, { fromX: attacker?.x, fromY: attacker?.y, isShielded: true });
    }
    if (take > 0) {
      const reduction = Armory.getDamageReductionForUnit(target);
      if (reduction) take = Math.max(1, Math.round(take * (1 - reduction)));
      target.hp -= take;
      target.hitFlash = 0.15;
      CombatAnim.triggerHurt(target, { fromX: attacker?.x, fromY: attacker?.y, isShielded: false, isHeavy: take >= 25 });
      game.spawnParticles(target.x, target.y, '#ff8787', 5, { gravity: 210, vyBias: -75 });
      game.spawnFloat(target.x, target.y - 12, `-${take}`, '#ff8787');
      if (target.tamed === false && target.tameMode === 'peaceful') {
        startlePeacefulBeast(game, target, attacker.x, attacker.y, 'attack');
      }
      // v3.3.1 昏迷倒地的野生灵兽遭敌怪攻击：大幅扣除驯化品质 (tameQuality)！
      if (target.knockedOut && !target.tamed && target.hp > 0) {
        const qualLoss = Math.max(12, Math.round(take * 0.9));
        target.tameQuality = Math.max(10, (Number.isFinite(target.tameQuality) ? target.tameQuality : 100) - qualLoss);
        game.spawnFloat?.(target.x, target.y - 26, `受袭损资 -${qualLoss}%`, '#f97316');
        game.toast?.(`【${target.name}】昏迷时遭敌袭击，驯化品质降至 ${Math.round(target.tameQuality)}%！`, 'warn');
      }
      if (target.hp <= 0) {
        if (Array.isArray(game.disciples) && game.disciples.includes(target) && isPermanentDisciple(target)) {
          releaseCarriedGoods(game, target);
          if (!recordInjury(game,target)) settleFallen(game,target);
          else SandboxFusion.releaseOwnerReservations(game,target.id);
        } else game.addLog(`${target.name} 在战斗中力竭倒下！`, 'warn');
      }
    }
  }
}

const syncedBattleLayers = new Set(['surface','cavern','cavern_z2','cavern_z3','siege']);
function sharedFoe(enemy,layer) {
  // 裂隙波次和奇观试炼由各自的参与者协议结算。
  return syncedBattleLayers.has(layer) && !enemy?.isRiftEnemy && !enemy?._isWonderTrialGuardian
    && !String(enemy?.netId || enemy?.id || '').startsWith('rift_');
}

// 主机可能与击杀者不在同一层。收到有效致命命中后立即按敌怪所属层结算，
// 不切换主机地图，也不等待主机下次进入该层。
export function settleCoopEnemyDeath(game,enemy,layer) {
  if (!game?.multiplayer?.connected || !hasSimulationAuthority(game) || !sharedFoe(enemy,layer) ||
      !enemy || !Number.isFinite(enemy.hp) || enemy.hp>0 || enemy._deathSettled ||
      enemy._riftDespawnPending || !game.enemies?.[layer]?.includes(enemy)) return false;
  finalizeEnemyDeath(game,enemy,false,layer);
  return !!enemy._deathSettled;
}

function dropBattleSpoils(game,enemy,layer,goods) {
  const {x,y}=enemy;
  const shared=game.multiplayer?.connected && sharedFoe(enemy,layer);
  const trophy=enemy.isBoss ?? CFG.ENEMY_TYPES?.[enemy.typeId]?.isBoss;
  if (!shared && !trophy) {
    spawnLootBurst(game,x,y,goods,{layer,pickupDelay:.94});
    return;
  }
  if (shared && !hasSimulationAuthority(game)) return;
  const boost=Math.max(1,getSafeExpeditionBlessingMods(game)?.lootMult || 1);
  const local=[];
  for (const [itemId,qty] of battleBatches(goods,boost)) {
    if (shared && !Object.hasOwn(CFG.ITEMS,itemId)) continue;
    if (shared && itemId!=='credits') {
      const pickupDelay=trophy?trophyDelay(itemId,true):.94;
      const result=dispatchNetCommand(game,'combat:publish',{itemId,qty,x,y,layer,pickupDelay});
      if (result?.ok) continue;
    }
    local.push([itemId,qty]);
  }
  if (!local.length) return;
  const piles=spawnLootBurst(game,x,y,local,{
    layer,pickupDelay:trophy?2.05:.94,skipBlessingDouble:true,maxOrbsPerEntry:trophy?1:4,
  });
  if (trophy) scatterTrophies(piles,enemy);
}

// 统一敌人/Boss 死亡结算（幂等防重入）：登记 bestiaryKills、bossesDefeated、裂影分裂、发战利品与修为！
function finalizeEnemyDeath(game, enemy, fromPlayer = false, deathLayer=game.activeLayer || 'surface') {
  if (sharedFoe(enemy,deathLayer) && !hasSimulationAuthority(game)) return;
  if (!enemy || enemy._deathSettled || enemy._riftDespawnPending) return;
  enemy._deathSettled = true;
  if (enemy.isSplitChild && enemy.typeId === 'shadow_splitter') return;
  const def = CFG.ENEMY_TYPES?.[enemy.typeId] || ENEMY_TYPES[enemy.typeId] || GUARDIAN_BOSS_TEMPLATES[enemy.typeId] || FALLBACK_TACTICAL_ENEMIES[enemy.typeId];
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.kills = (game.stats.kills || 0) + 1;
  // v3.2.0 连斩狂热计数 & 秘境波次击杀同步
  const byGuard=guardVictory(enemy,fromPlayer,deathLayer);
  if(byGuard){
    game.stats.guardKills=(game.stats.guardKills||0)+1;
    if(game.stats.guardKills===1)game.addLog?.('守军独自歼敌，战利品照常掉落。亲自助战才计连斩和修为。','good');
  }else registerComboKill(game, enemy);
  try { getExpeditionsBridge(game)?.onRiftEnemyKilled?.(game, enemy); } catch (_) {}
  // 累计万象录·妖魔图鉴击杀数 (game.bestiaryKills)
  if (!game.bestiaryKills || typeof game.bestiaryKills !== 'object') game.bestiaryKills = {};
  if (enemy.typeId) {
    game.bestiaryKills[enemy.typeId] = (game.bestiaryKills[enemy.typeId] || 0) + 1;
  }
  // 战术新敌人 ④：裂影魔魅 (shadow_splitter) 阵亡分裂为 2 只高速影魅子体（继承血月波次/护镖标记防漏算提前结算！）
  // Trial rewards are settled by the sanctuary for the player who summoned the guardian.
  if (enemy._isWonderTrialGuardian || String(enemy.netId || enemy.id).startsWith('wonder_trial_guardian_')) {
    const trial = game.worldDepth?.activeTrials?.find(t => t.enemyId === enemy.id || t.enemyId === enemy.netId);
    if (trial) trial.defeated = true;
    return;
  }
  if (enemy.typeId === 'shadow_splitter' && !enemy.isSplitChild && !enemy.splitSealed) {
    const curList = game.enemies?.[deathLayer] || game.getCurrentEnemies?.();
    if (Array.isArray(curList) && curList.length < 55) {
      for (let s = 0; s < 2; s++) {
        const ang = (s === 0 ? -0.9 : 0.9) + Math.random() * 0.4;
        const child = createEnemy('shadow_splitter', enemy.x + Math.cos(ang) * 24, enemy.y + Math.sin(ang) * 24, 0.45);
        child.name = '裂影分身';
        child.isSplitChild = true;
        if (enemy._bloodWaveTag !== undefined) child._bloodWaveTag = enemy._bloodWaveTag;
        if (enemy._bloodMoonWaveTag !== undefined) child._bloodMoonWaveTag = enemy._bloodMoonWaveTag;
        if (enemy._escortTag !== undefined) child._escortTag = enemy._escortTag;
        if (enemy.isRaid) child.isRaid = true;
        if (enemy.waveTag !== undefined) child.waveTag = enemy.waveTag;
        if (enemy.passSiegeId !== undefined) child.passSiegeId = enemy.passSiegeId;
        if (enemy._passSiegeTag !== undefined) child._passSiegeTag = enemy._passSiegeTag;
        if (enemy.fromEvent) child.fromEvent = true;
        child.speed = Math.round(enemy.speed * 1.18);
        child.dmg = Math.max(8, Math.round(enemy.dmg * 0.65));
        child.aggro = true;
        curList.push(child);
      }
      game.spawnParticles?.(enemy.x, enemy.y, '#a855f7', 12);
      game.spawnFloat?.(enemy.x, enemy.y - 24, '裂影分裂！', '#c084fc');
    }
  }
  // v3.2.3 #11：秘境 Boss / 带 skipWorldBossFlags 的临时怪绝不污染永久表世界/地下洞窟 game.bossesDefeated 标记！
  if (enemy.isBoss) recordInvitationWin(game,enemy,deathLayer);
  if (enemy.isBoss && !enemy.isRiftEnemy && !enemy.isRiftBoss && !enemy.skipWorldBossFlags && !enemy.summonedByItem
    && (enemy.typeId !== 'boss_crystal_dragon' || deathLayer === 'cavern')) {
    if (!game.bossesDefeated || typeof game.bossesDefeated !== 'object') game.bossesDefeated = {};
    if (enemy.typeId === 'boss_crystal_dragon') {
      game.bossesDefeated.crystal_dragon = true;
      if (deathLayer==='cavern' && game.worlds?.cavern) (game.worlds.cavern._trials??={}).dragon=true;
    }
    if (enemy.typeId) game.bossesDefeated[enemy.typeId] = true;
  }
  // P1-07：太古守护山灵实战击杀走单一权威结算与掉落，彻底杜绝 guardian loot 2× 双发奖与 [M] 斩杀后二次补领！
  const stats = getPlayerStats(game);
  const guardian = enemy.isGuardian && enemy.guardianId;
  const personal = !byGuard && (fromPlayer || enemy._aidSeconds > 0);
  const rewards = victoryRewards(enemy, guardian ? GUARDIAN_BOSS_TEMPLATES[guardian] : def, {
    personal,
    lootMult: stats.ngMods?.active ? stats.ngMods.lootMult : 1,
  });
  if (enemy.isGuardian && enemy.guardianId) {
    const gDef = GUARDIAN_BOSS_TEMPLATES[enemy.guardianId];
    const eco = getEcologyBridge(game);
    let ecoRes = null;
    try {
      ecoRes = eco?.resolveGuardianEncounter?.(game, enemy.guardianId, 'slay', { fromCombat: true }) || null;
    } catch (_) {}
    const alreadySettledByEco = ecoRes?.reason === 'already_resolved';
    const grantedByEco = (ecoRes && ecoRes.ok && ecoRes.rewardsGranted && typeof ecoRes.rewardsGranted === 'object')
      ? ecoRes.rewardsGranted
      : {};
    if (!alreadySettledByEco && !ecoRes?.lootGranted && gDef?.loot) {
      for (const [itemId, qty] of rewards.direct) {
        if ((Number(grantedByEco[itemId]) || 0) > 0) continue;
        if (Object.prototype.hasOwnProperty.call(CFG.ITEMS || {}, itemId)) {
          game.addItem?.(itemId, qty);
        }
      }
    }
    if (!alreadySettledByEco && !ecoRes?.memoryRecorded) {
      const dayNow = Math.max(1, Math.floor(Number(game.day) || 1));
      const encId = ecoRes?.encounterId || enemy.encounterId || `guardian_slay_${enemy.basinId || gDef?.basinId || enemy.guardianId}_${dayNow}`;
      Traditions.recordSpatialMemory(game, {
        encounterId: encId,
        kind: 'guardian_slay',
        subjectId: enemy.guardianId,
        subjectName: enemy.name,
        location: { tx: Math.floor((enemy.x || 0) / TILE_SIZE), ty: Math.floor((enemy.y || 0) / TILE_SIZE) },
        passId: enemy.basinId || gDef?.basinId || null,
        intensity: 90,
        label: `力斩太古山灵【${enemy.name}】，炼得山灵精魄`,
      });
    }
  }
  // 共斗个人回神不能按房主代算，客机参战仍有公用的影魔灵石落地。
  const soul = rewards.essence && (fromPlayer || !game.multiplayer?.connected)
    ? SandboxFusion.onEnemyKilledInFusion(game, enemy, { toGround: true }) : null;
  let cultGain = (def?.cult || 12) + (soul?.cultBonus || 0);
  const effRelicCult = Math.max(stats.relic?.cultMult || 1, stats.fusionMods?.cultMult || 1);
  if (effRelicCult > 1) cultGain *= effRelicCult;
  if (game.hasTech?.('alchemy_array')) cultGain *= 1.2;
  if (game.hasPolicy?.('dao_resonance')) cultGain *= 1.45;
  if (game.hasWonderTaiji) cultGain *= 1.5;
  if (hasDaoSkillFlag(game.player, 'unity_heaven')) cultGain *= 1.4;
  const relicCultMult = getCosmicRelicModifiers(game)?.cultMult || 1.0;
  const festCultMult = game.festivalBuff?.cultMult || game.festivalBuffs?.cultMult || (game.festivalActive ? 1.5 : 1.0);
  const ngCultMult = stats.ngMods?.active ? (stats.ngMods.cultMult || 1.0) : 1.0;
  const mwCultMult = stats.mwBonus?.cultMult || 1.0;
  const caveCultMult = game.player ? getCaveCultivationMult(game, game.player.x, game.player.y) : 1.0;
  const spiritArrayMult = game.player ? getSpiritArrayCultivationMult(game, game.player.x, game.player.y) : 1.0;
  cultGain *= relicCultMult * festCultMult * ngCultMult * mwCultMult * caveCultMult * spiritArrayMult;
  if (game.player && !byGuard) {
    const scaled = CoreOverhaul.scaleCombatCultGain(game, enemy, cultGain);
    game.player.cult += scaled.gain;
    if (scaled.diminished && fromPlayer && Math.random() < 0.35) {
      game.spawnFloat?.(enemy.x, enemy.y - 28, `低阶妖邪 +${scaled.gain}修为(衰减)`, '#94a3b8');
    }
  }
  // 每次护兽遭遇只授予一次保护奖励，最后的契约必须由进食完成。
  if (fromPlayer && game.activeLayer === 'surface' && enemy.targetBeastId) {
    const b = game.beasts?.find(beast => beast?.id === enemy.targetBeastId);
    if (b && b.hp > 0 && !b.tamed && !b.knockedOut && getBeastTameSpec(b.speciesId).tameMode === 'peaceful' &&
        Math.hypot(b.x - enemy.x, b.y - enemy.y) <= 280 && !(b.protectionTrustCd > 0) &&
        (!enemy.encounterId || b.protectedEncounterId !== enemy.encounterId)) {
      const req = b.tameReq || 100;
      const progress = b.tameProgress || 0;
      const gain = Math.min(req * 0.35, req - 1 - progress);
      if (gain > 0) {
        b.protectionTrustCd = PROTECTION_RESET_SECONDS;
        b.protectedEncounterId = enemy.encounterId || null;
        b.tameProgress = progress + gain;
        b.fleeTimer = 0;
        b.panicked = false;
        game.spawnParticles?.(b.x, b.y - 6, '#69db7c', 12);
        game.spawnFloat?.(b.x, b.y - 22, `护兽生信 +${Math.round(100 * gain / req)}% (${Math.floor(100 * b.tameProgress / req)}%)`, '#69db7c');
      }
    }
  }
  const { drops: battleLoot, scroll, bounty, dao } = rollVictoryRewards(rewards);
  if (soul && !soul.shadow) battleLoot.push(['spirit_stone', soul.stoneBonus]);
  if (soul?.rareDrop) battleLoot.push([soul.rareDrop, 1]);
  if (bounty) game.spawnFloat?.(enemy.x, enemy.y - 34, `+${bounty} 商会赏金`, '#e9c46a');
  if (dao && game.player) game.player.daoPoints = (game.player.daoPoints || 0) + dao;
  if (scroll) {
    const title = CFG.ITEMS[scroll].name;
    game.audio?.play?.('gong');
    game.toast?.(`击败${enemy.name}，道果 +${dao}。拾取${title}与沧海灵珠。`, 'good');
    game.addLog?.(`${enemy.name}伏诛，获得道果 ${dao} 点，掉落${title}与沧海灵珠。`, 'gold');
  }

  if (battleLoot.length > 0) {
    dropBattleSpoils(game,enemy,deathLayer,battleLoot);
  }

  emitGameEvent(game, STANDARD_GAME_EVENTS.COMBAT_KILLED, {
    enemy,
    typeId: enemy.typeId || null,
    isBoss: Boolean(enemy.isBoss),
    fromPlayer: Boolean(fromPlayer),
    layer: deathLayer,
    totalKills: game.stats.kills,
    byGuard,
  });
}

// 门人可能在按下鼠标的前一帧击退或斩杀目标。短暂保留出剑意图，
// 避免原本瞄准敌人的一次点击落到身后的丹灶；换档换角色即失效。
const nearbyStrikeAt = new WeakMap();
export function prefersWeaponStrike(game, wx, wy) {
  const p = game.player;
  const since = game.elapsed - nearbyStrikeAt.get(p);
  if ((since >= 0 && since < 0.5) || p.atkCd > 0) return true;
  if (game.activeLayer === 'surface' && Ranching.isRanchHost(game) && game.beasts?.some(b =>
    isWildTarget(b) && ((b.x - wx) ** 2 + (b.y - wy) ** 2 <= TILE_SIZE ** 2 ||
      (b.hostileRevenge && (b.x - p.x) ** 2 + (b.y - p.y) ** 2 <= (4 * TILE_SIZE) ** 2)))) return true;
  return game.getCurrentEnemies().some(e => e?.hp > 0 && (
    (e.x - p.x) ** 2 + (e.y - p.y) ** 2 <= (4 * TILE_SIZE) ** 2 ||
    (e.x - wx) ** 2 + (e.y - wy) ** 2 <= TILE_SIZE ** 2
  ));
}

export function damageEnemy(game, enemy, dmg, color = '#fde047', srcX = null, srcY = null, opts = null) {
  if (!enemy || !Number.isFinite(enemy.hp) || enemy.hp <= 0 || !Number.isFinite(dmg) ||
      enemy._riftDespawnPending || (enemy.dropPodTimer || 0) > 0) return;
  if (enemy.speciesId || enemy.species) {
    const res = game.multiplayer?.connected && !game.multiplayer.isHost
      ? dispatchNetCommand(game, 'ranching:damage_beast', { beastId: enemy.id, dmg })
      : Ranching.damageWildBeast(game, enemy, dmg, opts?.attacker ?? game.player);
    CombatAnim.triggerHurt(enemy, {
      fromX: typeof srcX === 'number' ? srcX : (opts?.attacker?.x ?? game.player?.x),
      fromY: typeof srcY === 'number' ? srcY : (opts?.attacker?.y ?? game.player?.y),
      isCrit: !!opts?.isCrit,
      isHeavy: !!opts?.isHeavy,
      isShielded: false,
      color,
    });
    return res;
  }
  if (enemy.isBoss && BossPatterns.isBossInvulnerable(enemy)) return;
  if (enemy._burrowed) return;
  // 玩家飞行子弹命中时优先读取发射瞬间的词条快照 affixSnap，杜绝飞行中切武器继承新词条！
  const activeAffixes = opts?.fromPlayer
    ? (Array.isArray(opts.affixSnap) ? new Set(opts.affixSnap) : getPlayerAffixState(game).activeAffixes)
    : null;

  // 淬炼词条【armor_pierce 破甲穿云】：对 Boss 伤害 +35% + 元素连招破甲易伤 (shredTimer > 0: +40%) + 撞岩破防易伤 (#10: 1.5×) + 盾卫举盾减伤 / 妖祭护盾吸收
  let finalDmg = dmg;
  if (activeAffixes?.has('armor_pierce') && enemy.isBoss && !opts?.isChain) {
    finalDmg = Math.round(finalDmg * 1.35);
  }
  if ((enemy.shredTimer || 0) > 0) {
    finalDmg = Math.round(finalDmg * 1.40);
  }
  const vulnMult = enemy.isBoss
    ? BossPatterns.getBossDamageMultiplier(enemy)
    : EnemyAI.getDamageMultiplier(enemy);
  const isArmorBreak = vulnMult > 1.0;
  if (isArmorBreak) {
    finalDmg = Math.round(finalDmg * vulnMult);
  }
  let wasFrontShielded = false;
  if (enemy.shieldUp && !opts?.ignoreShield && !opts?.isHeavy && !activeAffixes?.has('armor_pierce') && (enemy.shredTimer || 0) <= 0 && !isArmorBreak) {
    if (enemy.behavior === 'shield_wall') {
      const atkX = typeof srcX === 'number' ? srcX : (game.player?.x ?? enemy.x);
      const atkY = typeof srcY === 'number' ? srcY : (game.player?.y ?? enemy.y);
      const atkFromAng = Math.atan2(atkY - enemy.y, atkX - enemy.x);
      const frontHit = Math.cos(atkFromAng - (enemy.facing || 0)) > 0.1;
      if (frontHit) {
        wasFrontShielded = true;
        finalDmg = Math.max(2, Math.round(finalDmg * 0.30));
        game.spawnFloat?.(enemy.x, enemy.y - 18, '铁盾格挡 -70%', '#94a3b8');
      }
    } else {
      finalDmg = Math.max(2, Math.round(finalDmg * 0.55));
    }
  }
  if (!Number.isFinite(finalDmg)) return;
  const curSh = Math.max(enemy.shieldHp || 0, enemy.enemyShield || 0);
  if (curSh > 0) {
    const absorbed = Math.min(curSh, finalDmg);
    enemy.shieldHp = Math.max(0, curSh - absorbed);
    enemy.enemyShield = enemy.shieldHp;
    finalDmg -= absorbed;
    if (absorbed > 0 && finalDmg <= 0) {
      CombatAnim.triggerHurt(enemy, { fromX: srcX, fromY: srcY, isShielded: true });
      game.spawnFloat?.(enemy.x, enemy.y - 16, `盾吸 ${absorbed}`, '#c084fc');
      return;
    }
  }

  if (!Number.isFinite(finalDmg)) return;
  const riposte = finalDmg > 0 && Duel.consumeCounter(game,enemy,opts);
  if (riposte) finalDmg = Math.round(finalDmg * 1.6);
  const hpBefore = enemy.hp;
  const closeMusket=opts?.pressure==='musket' && opts.projectile?.round==='lead' && !enemy.isBoss;
  const cut=finalDmg>0 && opts?.fromPlayer && (opts.directStrike || closeMusket) && Duel.canInterrupt(game,enemy,opts.pressure);
  enemy.hp -= finalDmg;
  if (cut && (enemy.hp>0 || enemy.typeId==='shadow_splitter')) {
    if (enemy.isBoss) BossPatterns.interruptBossCast(game,enemy);
    else Duel.interruptOrdinary(game,enemy);
    setHitStop(game,0.05);
  }
  if (finalDmg > 0) markParticipation(enemy,opts);
  if (finalDmg > 0 && !opts?.townGuard) enemy._sectEngaged = true;
  if (finalDmg > 0) {
    emitGameEvent(game, STANDARD_GAME_EVENTS.COMBAT_DAMAGED, {
      enemy,
      amount: finalDmg,
      hpBefore,
      hpAfter: enemy.hp,
      fromPlayer: Boolean(opts?.fromPlayer),
      isCrit: Boolean(opts?.isCrit),
      killed: enemy.hp <= 0,
      layer: opts?.layer || game.activeLayer || 'surface',
    });
  }
  if (game.player && finalDmg > 0 &&
      (enemy.x - game.player.x) ** 2 + (enemy.y - game.player.y) ** 2 <= (5 * TILE_SIZE) ** 2) {
    nearbyStrikeAt.set(game.player, game.elapsed);
  }
  enemy.aggro = true;
  enemy.hitFlash = 0.14;
  enemy.hitFlashTimer = 0.14;
  ensureEnemyNetId(enemy);
  // P1-18：在权威实际扣血处统一回调联机同步（覆盖近战/远程弹道/卷轴/车载炮塔，按 layer + netId 精准同步且严防远端回声！）
  if (!opts?.fromRemote && !opts?.fromCoop && typeof game._onEnemyDamagedForCoop === 'function' && finalDmg > 0) {
    const dealt = Math.max(1, Math.round(Math.min(Math.max(1, hpBefore), finalDmg)));
    const hitLayer = opts?.layer || game.activeLayer || 'surface';
    try {
      game._onEnemyDamagedForCoop(enemy, dealt, hitLayer, {
        fromPlayer: !!opts?.fromPlayer,
        scrollFire: opts?.fromPlayer && enemy.hp>0 ? opts.scrollFire:undefined,
        isCrit: !!opts?.isCrit,
        killed: enemy.hp <= 0,
      });
    } catch (_) {}
  }
  const isKill = enemy.hp <= 0;
  if (riposte) onRealmCounter(game, enemy, Math.round(finalDmg / 1.6), damageEnemy);
  const isHeavyHit = !!(riposte || opts?.isCrit || opts?.isHeavy || isArmorBreak || finalDmg >= 75 || isKill);
  const ax = typeof srcX === 'number' ? srcX : (game.player?.x ?? enemy.x);
  const ay = typeof srcY === 'number' ? srcY : (game.player?.y ?? enemy.y);
  CombatAnim.triggerHurt(enemy, { fromX: ax, fromY: ay, isCrit: !!opts?.isCrit, isHeavy: isHeavyHit, isShielded: wasFrontShielded, color });
  const kbAng = Math.atan2(enemy.y - ay, enemy.x - ax);
  const baseKb = opts?.holdPosition ? 0 : enemy.isBoss ? 85 : 225;
  const kbMag = isHeavyHit ? baseKb * 1.50 : baseKb;
  enemy.kbVx = (enemy.kbVx || 0) + Math.cos(kbAng) * kbMag;
  enemy.kbVy = (enemy.kbVy || 0) + Math.sin(kbAng) * kbMag;
  const guardHit=opts?.fromDefender||opts?.townGuard;
  if (!guardHit && (opts?.isCrit || isArmorBreak || isKill)) {
    // v3.2.3 手感 #1：暴击 / 撞岩破防 / 击杀触发干脆 35ms 微顿帧（同步维护 hitstopTimer 与 hitStopTimer）
    setHitStop(game, (isKill && enemy.isBoss) ? 0.055 : 0.035);
    if (opts?.isCrit || isArmorBreak) {
      game.audio?.play?.('crit_crunch');
    }
  } else if (!guardHit && isHeavyHit) {
    setHitStop(game, 0.03);
  }
  if (isArmorBreak) {
    game.spawnFloat?.(enemy.x, enemy.y - 28, '破防!', '#fb923c');
    game.spawnParticles(enemy.x, enemy.y - 6, '#fb923c', 8, { gravity: 240, vyBias: -120 });
  }
  if (isHeavyHit) {
    game.spawnParticles(enemy.x, enemy.y, '#fef08a', 7, { gravity: 260, vyBias: -115 });
  }
  game.addScreenShake?.(isKill ? (enemy.isBoss ? 8.5 : 4.5) : (opts?.isCrit || isArmorBreak ? 4.5 : (isHeavyHit ? 4.2 : 2)));
  game.spawnFloat(enemy.x, enemy.y - 14, opts?.isCrit ? `暴击 -${finalDmg}!` : `-${finalDmg}`, isArmorBreak ? '#fb923c' : color);
  game.spawnParticles(enemy.x, enemy.y, color, isKill ? 12 : (isHeavyHit ? 8 : 5), { gravity: 220, vyBias: -80 });

  // 武器改装【聚灵剑穗】：掌门有效击中目标回复 +4 灵气
  if (opts?.fromPlayer && !opts?.isChain) {
    const qiGain = ScavengeMod.onWeaponHit(game, opts?.weaponId || game.player?.weapon, enemy);
    if (qiGain > 0 && game.player) {
      game.spawnParticles?.(game.player.x, game.player.y - 8, '#38f9d7', 2);
    }
  }

  // 六势力军械改造吸血 + 淬炼词条【vampiric 嗜血汲魂】(14%)
  const armyUp = getArmyUpgradeBonus(game);
  const vampRate = (armyUp.lifesteal || 0) + (activeAffixes?.has('vampiric') && !opts?.isChain ? 0.14 : 0);
  if (vampRate > 0 && game.player && game.player.hp > 0) {
    const heal = Math.min(45, Math.max(1, Math.round(finalDmg * vampRate)));
    if (heal > 0) {
      game.player.hp = Math.min(game.player.maxHp, game.player.hp + heal);
      if (activeAffixes?.has('vampiric')) {
        game.spawnParticles?.(game.player.x, game.player.y - 6, '#f43f5e', 3);
      }
    }
  }

  // 淬炼词条【frost_nova 寒霜领域】：命中触发冰环减速附近敌人 45% 持续 2.2s
  if (activeAffixes?.has('frost_nova') && !opts?.isChain) {
    enemy.slowTimer = Math.max(enemy.slowTimer || 0, 2.2);
    if (game.player && (game.player._frostNovaCd || 0) <= 0) {
      game.player._frostNovaCd = 0.45;
      game.effects.push({ type: 'shockwave', x: enemy.x, y: enemy.y, radius: 90, life: 0.34, maxLife: 0.34, color: '#7dd3fc' });
      for (const other of game.getCurrentEnemies()) {
        if (other !== enemy && other.hp > 0 && Math.hypot(other.x - enemy.x, other.y - enemy.y) <= 90) {
          other.slowTimer = Math.max(other.slowTimer || 0, 2.2);
        }
      }
    }
  }

  // 淬炼词条【thunder_chain 雷霆连锁】：35% 概率引雷链弹射附近 2 名敌人造成 45% 雷伤（并触发 火+雷 雷火爆燃 & 气+雷 雷霆护盾！）
  if (activeAffixes?.has('thunder_chain') && !opts?.isChain && !opts?.isCombo && Math.random() < 0.35) {
    triggerThunderShieldCombo(game);
    if ((enemy.burnTimer || 0) > 0) {
      triggerFireLightningCombo(game, enemy, finalDmg);
    }
    const chainDmg = Math.max(6, Math.round(finalDmg * 0.45));
    const nearby = game.getCurrentEnemies()
      .filter(o => o !== enemy && o.hp > 0 && Math.hypot(o.x - enemy.x, o.y - enemy.y) <= 185)
      .sort((a, b) => Math.hypot(a.x - enemy.x, a.y - enemy.y) - Math.hypot(b.x - enemy.x, b.y - enemy.y))
      .slice(0, 2);
    if (nearby.length > 0) {
      game.audio?.play?.('lightning');
      let prevX = enemy.x, prevY = enemy.y;
      for (const nxt of nearby) {
        const nxtBurning = (nxt.burnTimer || 0) > 0;
        game.effects.push({ type: 'lightning', x1: prevX, y1: prevY, x2: nxt.x, y2: nxt.y, life: 0.24, color: '#38bdf8' });
        damageEnemy(game, nxt, chainDmg, '#38bdf8', prevX, prevY, { fromPlayer: true, isChain: true, affixSnap: Array.from(activeAffixes) });
        if (nxtBurning) triggerFireLightningCombo(game, nxt, chainDmg);
        prevX = nxt.x; prevY = nxt.y;
      }
    }
  }

  // v3.2.0 8 枚肉鸽赐福实战触发：连锁闪电弹 / 暴击爆燃 / 嗜血灵盾 / 每 4 击冰霜新星！
  if (opts?.fromPlayer && !opts?.isBlessingProc && finalDmg > 0) {
    const bModsHit = getSafeExpeditionBlessingMods(game);
    const curEnemies = game.getCurrentEnemies?.() || [];

    // v3.2.3 #22 嗜血灵盾 (vampiric_shield)：严格改为击杀时触发，权威委托 Expeditions.applyVampiricShieldOnKill！
    if (bModsHit.vampiricShield > 0 && isKill && !opts?.isChain && game.player && !game.player.downed && game.player.hp > 0) {
      const expModVamp = getExpeditionsBridge(game);
      if (typeof expModVamp?.applyVampiricShieldOnKill === 'function') {
        expModVamp.applyVampiricShieldOnKill(game, { isKill: true, isChain: false, enemy });
      } else {
        const stacks = Math.min(2, bModsHit.vampiricShield);
        const vHeal = 12 * stacks;
        game.player.hp = Math.min(game.player.maxHp || 120, game.player.hp + vHeal);
        const shCap = Math.max(80, Math.round((game.player.maxHp || 120) * 0.65));
        const shGain = 18 * stacks;
        game.player.shield = Math.min(shCap, (game.player.shield || 0) + shGain);
        game.player.shieldTimer = Math.max(game.player.shieldTimer || 0, 10.0);
        game.spawnParticles?.(game.player.x, game.player.y - 6, '#f43f5e', 4);
        game.spawnParticles?.(game.player.x, game.player.y - 6, '#38f9d7', 3);
      }
    }

    //  连锁闪电弹 (chain_lightning)：命中弹跳最多 3+ 名邻近敌人并绘制折线电弧！
    if (bModsHit.chainLightning > 0 && !opts?.isChain) {
      const maxBounces = Math.max(3, bModsHit.chainBounces || 3);
      const bounceDmg = Math.max(10, Math.round(finalDmg * 0.52));
      const hitSet = new Set([enemy]);
      let fromX = enemy.x, fromY = enemy.y;
      let bounced = 0;
      for (let hop = 0; hop < maxBounces; hop++) {
        let best = null, bestD = 225;
        for (const cand of curEnemies) {
          if (!cand || cand.hp <= 0 || hitSet.has(cand)) continue;
          const dist = Math.hypot(cand.x - fromX, cand.y - fromY);
          if (dist < bestD) { bestD = dist; best = cand; }
        }
        if (!best) break;
        hitSet.add(best);
        bounced += 1;
        game.effects?.push?.({
          type: 'lightning',
          x1: fromX, y1: fromY,
          x2: best.x, y2: best.y,
          life: 0.28, maxLife: 0.28,
          color: '#38bdf8',
          isBlessing: true,
        });
        damageEnemy(game, best, bounceDmg, '#38bdf8', fromX, fromY, {
          fromPlayer: true, isChain: true, isBlessingProc: true, weaponId: opts?.weaponId,
        });
        fromX = best.x; fromY = best.y;
      }
      if (bounced > 0) {
        game.audio?.play?.('chain_lightning', { hops: bounced });
      }
    }

    //  暴击爆燃 (crit_nova)：暴击引发 118px 烈焰爆燃 AoE 并灼烧周围敌群！
    if (bModsHit.critNova > 0 && opts?.isCrit) {
      const novaRad = 118;
      const novaDmg = Math.max(16, Math.round(finalDmg * 0.62));
      enemy.burnTimer = Math.max(enemy.burnTimer || 0, 2.8);
      game.effects?.push?.({ type: 'crit_nova', x: enemy.x, y: enemy.y, radius: novaRad, life: 0.42, maxLife: 0.42, color: '#f97316' });
      game.effects?.push?.({ type: 'shockwave', x: enemy.x, y: enemy.y, radius: novaRad, life: 0.36, maxLife: 0.36, color: '#fb923c' });
      game.spawnParticles?.(enemy.x, enemy.y, '#f97316', 14, { gravity: 210, vyBias: -100 });
      game.addScreenShake?.(4.5);
      for (const other of curEnemies) {
        if (!other || other === enemy || other.hp <= 0) continue;
        if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= novaRad) {
          other.burnTimer = Math.max(other.burnTimer || 0, 2.8);
          damageEnemy(game, other, novaDmg, '#f97316', enemy.x, enemy.y, {
            fromPlayer: true, isChain: true, isBlessingProc: true, weaponId: opts?.weaponId,
          });
        }
      }
    }

    //  冰霜新星 (frost_ring)：每第 4 击释放 138px 寒霜冻结环，冻住并重创周围敌人！
    if (bModsHit.frostRing > 0 && !opts?.isChain && game.player) {
      game.player._frostRingHitCount = (game.player._frostRingHitCount || 0) + 1;
      if (game.player._frostRingHitCount % 4 === 0) {
        const frostRad = 138;
        const frostDmg = Math.max(18, Math.round(finalDmg * 0.55));
        game.audio?.play?.('frost_nova');
        game.effects?.push?.({ type: 'frost_nova', x: enemy.x, y: enemy.y, radius: frostRad, life: 0.46, maxLife: 0.46, color: '#38bdf8' });
        game.spawnParticles?.(enemy.x, enemy.y, '#a5f3fc', 16, { gravity: 130, vyBias: -60 });
        game.spawnFloat?.(enemy.x, enemy.y - 26, '冰霜新星！', '#7dd3fc');
        enemy.slowTimer = Math.max(enemy.slowTimer || 0, 3.6);
        if (!enemy.isBoss) enemy.stunTimer = Math.max(enemy.stunTimer || 0, 1.45);
        for (const other of curEnemies) {
          if (!other || other === enemy || other.hp <= 0) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) <= frostRad) {
            other.slowTimer = Math.max(other.slowTimer || 0, 3.6);
            if (!other.isBoss) other.stunTimer = Math.max(other.stunTimer || 0, 1.45);
            damageEnemy(game, other, frostDmg, '#7dd3fc', enemy.x, enemy.y, {
              fromPlayer: true, isChain: true, isBlessingProc: true, weaponId: opts?.weaponId,
            });
          }
        }
      }
    }
  }

  // 检查镇界妖王二阶段狂暴触发！
  checkBossPhase2(game, enemy);

  // v3.2.1 招牌合击「撞星 · 引爆」：车载炮塔/副驾炮手或主角武器命中带裂星印记敌怪时触发 115px 金色连锁爆破，5 连爆激发全屏「星爆共鸣」！
  if (
    (enemy.starMarkTimer || 0) > 0 &&
    !opts?.fromVehicleRam &&
    !opts?.isStarDetonate &&
    (opts?.fromPlayer || opts?.fromAlly || opts?.fromVehicleTurret || opts?.sourceVehicleId) &&
    finalDmg > 0
  ) {
    triggerStarDetonate(game, enemy, finalDmg, opts);
  }

  if (enemy.hp <= 0) {
    // 淬炼词条【swift_wind 疾风连斩】：仅掌门本人击杀敌人时触发 +35% 移速爆发持续 2s（排除友军击杀）
    if (opts?.townGuard && !enemy._sectEngaged && !enemy.isBoss) {
      // The town keeps its spoils. Do not run the sect's kill, taming or bounty handlers.
      enemy._deathSettled = true;
      return;
    }
    if (opts?.fromPlayer && game.player && activeAffixes?.has('swift_wind')) {
      game.player.swiftWindTimer = 2.0;
      game.spawnParticles?.(game.player.x, game.player.y, '#38f9d7', 6);
    }
    if (enemy.isColossalTitan && enemy.typeId) {
      game.stats ??= {};
      game.stats.titansDefeated ??= {};
      game.stats.titansDefeated[enemy.typeId] = true;
      game.toast?.(`巨神【${enemy.name}】轰然倒塌！前往各聚落镇长处可领取丰厚赏金！`, 'gold');
    }
    if (enemy.canCapture && !enemy._captured && game.activeLayer === 'surface' && Math.random() < 0.65) {
      enemy._captured = true;
      ColonySim.captureDownedRaider(game, enemy);
      return;
    }
    finalizeEnemyDeath(game, enemy, opts?.fromPlayer === true && !opts.fromRemote && !opts.fromCoop);
  }
}

// v3.2.1 招牌合击「撞星 · 引爆」（115px 金色爆破 + 连锁引爆邻近裂星印记 + 5 连爆触发全屏「星爆共鸣」！）
export function triggerStarDetonate(game, enemy, baseDmg = 36, opts = null) {
  if (!game || !enemy || !(enemy.starMarkTimer > 0)) {
    return { ok: false, triggered: false, chainCount: game?._starDetonateCombo || 0, resonance: false };
  }
  const depth = Math.floor(Number(opts?.depth) || 0);
  if (depth >= 12) {
    enemy.starMarkTimer = 0;
    return { ok: false, triggered: false, chainCount: game?._starDetonateCombo || 0, resonance: false };
  }

  // 立即消费当前印记，100% 杜绝递归自环！
  enemy.starMarkTimer = 0;
  game._starDetonateCombo = (game._starDetonateCombo || 0) + 1;
  game._starDetonateComboTimer = 4.5;
  const comboNow = game._starDetonateCombo;
  const detRadius = 115;
  const detDmg = Math.max(38, Math.round((Number(baseDmg) || 36) * 1.15 + 24));
  const ex = enemy.x, ey = enemy.y;

  game.audio?.play?.('crit_crunch');
  setHitStop(game, 0.035);
  game.addScreenShake?.(5.5);
  game.effects?.push?.({
    type: 'star_detonate',
    x: ex, y: ey,
    radius: detRadius,
    life: 0.48, maxLife: 0.48,
    color: '#fde047',
    chainCount: comboNow,
  });
  game.effects?.push?.({
    type: 'shockwave',
    x: ex, y: ey,
    radius: detRadius,
    life: 0.38, maxLife: 0.38,
    color: '#fbbf24',
  });
  game.spawnParticles?.(ex, ey, '#fde047', 16, { gravity: 180, vyBias: -105 });
  game.spawnParticles?.(ex, ey, '#38f9d7', 8, { gravity: 150, vyBias: -85 });
  game.spawnFloat?.(ex, ey - 26, `撞星引爆 ×${comboNow}！`, '#fde047');

  const curList = game.getCurrentEnemies?.() || [];
  // 先收集 115px 内同样带有裂星印记的邻居用于连锁引爆
  const chainMarked = [];
  for (const other of curList) {
    if (!other || other === enemy || other.hp <= 0) continue;
    if (Math.hypot(other.x - ex, other.y - ey) <= detRadius) {
      if ((other.starMarkTimer || 0) > 0) chainMarked.push(other);
    }
  }

  // 对目标本体（若仍存活）与 115px 范围内全部敌怪结算额外星爆伤害
  if (enemy.hp > 0) {
    damageEnemy(game, enemy, detDmg, '#fde047', ex, ey, {
      fromPlayer: true, isStarDetonate: true, isChain: true, isHeavy: true,
    });
  }
  for (const other of curList) {
    if (!other || other === enemy || other.hp <= 0) continue;
    if (Math.hypot(other.x - ex, other.y - ey) <= detRadius) {
      damageEnemy(game, other, detDmg, '#fde047', ex, ey, {
        fromPlayer: true, isStarDetonate: true, isChain: true, isHeavy: true,
      });
    }
  }

  // 连续引爆达 5 的倍数 → 触发全屏震撼「星爆共鸣」冲击波与 combo_milestone 音效！
  let resonanceTriggered = false;
  if (comboNow > 0 && comboNow % 5 === 0) {
    resonanceTriggered = true;
    const resRadius = 280;
    const resDmg = Math.max(65, Math.round(detDmg * 1.35));
    game.audio?.play?.('combo_milestone', { tier: 3, count: comboNow });
    setHitStop(game, 0.05);
    game.addScreenShake?.(9.0);
    game.effects?.push?.({
      type: 'star_detonate',
      x: ex, y: ey,
      radius: resRadius,
      life: 0.65, maxLife: 0.65,
      color: '#fef08a',
      isResonance: true,
      chainCount: comboNow,
    });
    game.effects?.push?.({
      type: 'shockwave',
      x: ex, y: ey,
      radius: resRadius,
      life: 0.55, maxLife: 0.55,
      color: '#38f9d7',
    });
    game.spawnFloat?.(ex, ey - 42, '星爆共鸣！', '#fef08a');
    game.toast?.('五连星爆共鸣！苍穹裂星震荡全屏！', 'gold');
    for (const other of curList) {
      if (!other || other === enemy || other.hp <= 0) continue;
      if (Math.hypot(other.x - ex, other.y - ey) <= resRadius) {
        damageEnemy(game, other, resDmg, '#fef08a', ex, ey, {
          fromPlayer: true, isStarDetonate: true, isChain: true, isHeavy: true,
        });
      }
    }
  }

  // 递归连锁引爆邻近带裂星印记的敌怪（即便已被上一跳炸残也引爆星爆冲击波！）
  for (const nextMarked of chainMarked) {
    if ((nextMarked.starMarkTimer || 0) > 0) {
      const sub = triggerStarDetonate(game, nextMarked, detDmg, { ...opts, depth: depth + 1 });
      if (sub?.resonance) resonanceTriggered = true;
    }
  }

  return {
    ok: true,
    triggered: true,
    dmg: detDmg,
    chainCount: game._starDetonateCombo,
    resonance: resonanceTriggered,
  };
}

// v3.0/v3.2.1 陆行灵能战车高速碾压结算（P1-15 单次击杀结算 + 招牌合击「撞星 · 裂星印记」2.5s！）
export function resolveVehicleRamHit(game, vehicle, enemy, impactSpeed, massKg = 600) {
  if (!game || !enemy || enemy.hp <= 0 || enemy._deathSettled || (enemy.dropPodTimer || 0) > 0) {
    return { ok: false, dmg: 0, killed: false, deathSettled: false, starMarked: false };
  }
  const spd = Math.abs(Number(impactSpeed) || 0);
  const mass = Math.max(150, Number(massKg) || 600);
  const dmg = Math.min(240, Math.max(12, Math.round(0.025 * mass * spd)));
  const vx = vehicle?.x ?? game.player?.x ?? enemy.x;
  const vy = vehicle?.y ?? game.player?.y ?? enemy.y;
  damageEnemy(game, enemy, dmg, '#f59e0b', vx, vy, { fromPlayer: true, fromVehicleRam: true, isHeavy: dmg >= 60 });
  const killed = enemy.hp <= 0;
  let starMarked = false;
  if (killed) {
    const curList = game.getCurrentEnemies?.();
    if (Array.isArray(curList)) {
      const idx = curList.indexOf(enemy);
      if (idx !== -1) curList.splice(idx, 1);
    }
  } else {
    // 撞击挂上 2.5s 金色裂星印记（副驾炮塔/主驾补刀即触发「撞星·引爆」连锁金爆！）
    enemy.starMarkTimer = Math.max(enemy.starMarkTimer || 0, 2.5);
    enemy.starMarkMaxTimer = 2.5;
    starMarked = true;
    game.spawnParticles?.(enemy.x, enemy.y - 10, '#fde047', 6, { gravity: 140, vyBias: -75 });
    game.spawnFloat?.(enemy.x, enemy.y - 26, '裂星印记', '#fde047');
    const ang = Math.atan2(enemy.y - vy, enemy.x - vx);
    enemy.kbVx = (enemy.kbVx || 0) + Math.cos(ang) * (enemy.isBoss ? 85 : 240);
    enemy.kbVy = (enemy.kbVy || 0) + Math.sin(ang) * (enemy.isBoss ? 85 : 240);
    if (!enemy.isBoss) enemy.stunTimer = Math.max(enemy.stunTimer || 0, 0.65);
  }
  game.audio?.play?.('vehicle_ram');
  ScavengeMod.emitSoundWave(game, enemy.x, enemy.y, Math.min(460, Math.round(180 + dmg * 1.4)), 'vehicle');
  return { ok: true, dmg, killed, deathSettled: !!enemy._deathSettled, starMarked };
}

// v3.0/v3.1.1 陆行战车车载自动炮塔开火结算（P1-15：规范友方弹道归属 from:'ally' + DDA 连续线段碰撞实扣敌血！）
export function fireVehicleTurretShot(game, vehicle, target, spec = null) {
  if (!game || !vehicle || !target || target.hp <= 0) return { ok: false, projectile: null };
  const ox = Number.isFinite(spec?.x) ? spec.x : vehicle.x;
  const oy = Number.isFinite(spec?.y) ? spec.y : vehicle.y;
  const ang = Math.atan2(target.y - oy, target.x - ox);
  const spd = Math.max(320, Number(spec?.speed) || 540);
  const range = Math.max(160, Number(spec?.range) || 340);
  const dmg = Math.max(10, Math.round(Number(spec?.dmg) || 32));
  const proj = {
    from: 'ally',
    fromPlayer: true,
    sourceVehicleId: vehicle.id || null,
    x: ox,
    y: oy,
    vx: Math.cos(ang) * spd,
    vy: Math.sin(ang) * spd,
    dmg,
    splash: Number(spec?.splash) || 0,
    pierce: Number(spec?.pierce) || 0,
    siegeMult: Number(spec?.siegeMult) || 1.25,
    life: range / spd,
    color: spec?.color || '#38bdf8',
    kind: spec?.kind || 'bullet',
  };
  if (!Array.isArray(game.projectiles)) game.projectiles = [];
  game.projectiles.push(proj);
  game.audio?.play?.(spec?.sfx || 'gun');
  ScavengeMod.emitSoundWave(game, ox, oy, Number(spec?.noiseRadius) || 320, 'gunshot');
  return { ok: true, projectile: proj };
}

// 收获修为只属于亲手动镰的人。客机在成功回执中执行一次，门人与无人机没有此奖励。
export function awardHandHarvest(game,tile,isInfused) {
  if (!game?.player || !tile) return;
  const harvestRelic = getCosmicRelicModifiers(game);
  // 灵田 × 电网 × 修仙联动：通电青玉灵泉滋养的灵植收获时直灌 +14 修为与 +10 灵气！
  const baseCult = isInfused ? 14 : 6;
  const festHarvestMult = game.festivalBuff?.cultMult || game.festivalBuffs?.cultMult || (game.festivalActive ? 1.5 : 1.0);
  const ngHarvestCult = (typeof getNgPlusModifiers === 'function' && getNgPlusModifiers(game)?.active) ? (getNgPlusModifiers(game).cultMult || 1.0) : 1.0;
  const mwHarvestCult = (typeof getMasterworkPassiveBonuses === 'function' ? getMasterworkPassiveBonuses(game)?.cultMult : 1.0) || 1.0;
  const cultBonus = Math.round(baseCult * (hasDaoSkillFlag(game.player, 'unity_heaven') ? 1.4 : 1.0) * (harvestRelic?.cultMult || 1.0) * festHarvestMult * ngHarvestCult * mwHarvestCult);
  if (game.player) {
    game.player.cult = (game.player.cult || 0) + cultBonus;
    if (isInfused) {
      game.player.qi = Math.min(game.player.maxQi, game.player.qi + 10);
      game.spawnParticles?.(tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE + 16, '#38f9d7', 6);
      game.spawnFloat?.(tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE - 14, `灵泉灌顶 +${cultBonus}修为 +10灵气`, '#38f9d7');
    }
  }
}

export function harvestCropTile(game, tile, actorId = 'player', detail = false) {
  if (!game || !tile || !tile.crop) return false;
  const cropId = tile.crop.id;
  const cdef = CROPS[cropId];
  if (!cdef || tile.crop.growth < tile.crop.maxGrowth) return false;

  const isInfused = !!tile.spiritInfused;
  const plotKey = `${tile.x},${tile.y}`;
  const cycleId = (Number.isSafeInteger(tile.cycleId) && tile.cycleId > 0) ? tile.cycleId : 1;

  // v3.4.0 严格委托 Farming.harvestOnce 原子单次收割（彻底杜绝主角/门人/无人机重复收割同一块熟地！）
  const delivery = actorId === 'player' ? { ground: !!game.coreOverhaul } :
    { room: game.coreOverhaul ? CoreOverhaul.storageRoom(game) : Infinity };
  const hRes = Farming.harvestOnce(game, plotKey, cycleId, actorId, delivery);
  if (!hRes || !hRes.ok) return false;

  const qty = hRes.quantity;
  const quality = hRes.quality || 'normal';
  const qualTag = quality === 'gold' ? ' · 金星' : (quality === 'silver' ? ' · 银星' : '');
  if (actorId==='player') awardHandHarvest(game,tile,isInfused);
  else Kitchen.noteFieldDelivery(game,hRes,tile);
  const wx = tile.x * TILE_SIZE + 16;
  const wy = tile.y * TILE_SIZE + 16;
  game.effects?.push?.({ type: 'crop_pop', x: wx, y: wy, item: cdef.yieldItem, life: 0.45, maxLife: 0.45 });
  game.spawnParticles?.(wx, wy, quality === 'gold' ? '#fde047' : '#e9c46a', 7, { gravity: 150, vyBias: -90, flutter: true });
  if (actorId==='player') game.triggerPlayerAction?.('harvest',wx,wy);
  game.spawnFloat?.(wx, tile.y * TILE_SIZE, `+${qty} ${cdef.name}${qualTag}`, quality === 'gold' ? '#fde047' : '#69db7c');
  game.audio?.play?.('harvest');
  spawnLootBurst(game, wx, wy, [[cdef.yieldItem, qty]], hRes.ground
    ? { fromHarvest: true, harvest: hRes, maxOrbsPerEntry: 1, skipBlessingDouble: true, pickupDelay: .95 }
    : { visualOnly: true, silent: true });
  const surfW = game.worlds?.surface || game.getCurrentWorld?.();
  if (surfW) {
    markTileDirty(surfW, tile);
    syncCropIndexForTile(surfW, tile);
  }
  return detail ? hRes : true;
}

const wildGoods=new Set(['obsidian_spire','wild_shroom','giant_glow_shroom']);
function checkWildGather(g,p,ctx) {
  if (!p || !Number.isSafeInteger(p.tx) || !Number.isSafeInteger(p.ty) || !wildGoods.has(p.kind)) return {ok:false,reason:'invalid'};
  const remote=!!ctx?.isRemoteGuest;
  const actor=remote ? g.multiplayer?.remotePlayers?.find(a=>a?.playerId===ctx.actorId) : g.player;
  const layer=remote?actor?.layer:g.activeLayer;
  const x=remote?(actor?.targetX??actor?.x):actor?.x, y=remote?(actor?.targetY??actor?.y):actor?.y;
  if (!actor || actor.downed || actor.hp<=0 || layer!=='surface' ||
      !(Math.hypot(x-(p.tx+.5)*TILE_SIZE,y-(p.ty+.5)*TILE_SIZE)<=SandboxFusion.TOOL_REACH)) return {ok:false,reason:'out_of_range'};
  const tile=getTile(g.worlds?.surface,p.tx,p.ty,false), r=tile?.resource;
  if (!r || tile.building || tile.rock || tile.crop || tile.buildingPartOf || tile.ruin || tile.townId ||
      p.kind!==r.type || !Number.isFinite(r.hp) || r.hp<=0 || p.hp!==r.hp ||
      p.reserves!==(r.reserves??0) || (r.type==='obsidian_spire' && !CFG.resolveMineableVeinOutput(r))) {
    return {ok:false,reason:'stale'};
  }
  return {ok:true,tile};
}

registerNetCommand('ecology:gather',{
  domain:'farming',rateLimitMs:100,
  validate:checkWildGather,
  executeHost(g,p,ctx){
    if (!hasSimulationAuthority(g)) return {ok:false,reason:'host_only'};
    const check=checkWildGather(g,p,ctx);
    if (!check.ok) return check;
    const t=check.tile;
    const sweep={center:t,remote:!!ctx?.isRemoteGuest,depleted:0,add(){}};
    const harvested=mineResourceTile(g,t,p.kind==='obsidian_spire'?34:t.resource.hp+10,true,sweep);
    return {ok:true,harvested,tx:t.x,ty:t.y};
  },
  applyAck(g,res,p) {
    if (hasSimulationAuthority(g) || !res.ok || res.harvested!==true || res.tx!==p.tx || res.ty!==p.ty || !wildGoods.has(p.kind)) return;
    practicePulse(g,p.kind==='obsidian_spire'?'forge':'field',18);
  },
},{source:'entities'});

export function requestWildGather(g,t) {
  const r=t?.resource;
  if (!wildGoods.has(r?.type)) return false;
  const result=dispatchNetCommand(g,'ecology:gather',{tx:t.x,ty:t.y,kind:r.type,hp:r.hp,reserves:r.reserves??0},{
    onAck(res) {
      if (res?.ok) g.triggerPlayerAction?.('mine',(t.x+.5)*TILE_SIZE,(t.y+.5)*TILE_SIZE);
    },
  });
  return !!(result?.ok || result?.pending);
}

export function forageResourceTile(game, tile) {
  if (!tile?.resource?.forage) return false;
  if (wildGoods.has(tile.resource.type) && !hasSimulationAuthority(game)) return requestWildGather(game,tile);
  tile.resource.shakeTimer = 0.26;
  tile.resource.hitFlash = 0.12;
  return mineResourceTile(game, tile, tile.resource.hp + 10, true);
}

function completeBlueprintTile(game, tile, builder = null) {
  const b = tile?.building;
  if (!b || !b.blueprint) return false;
  const tx = tile.x * TILE_SIZE + 16;
  const ty = tile.y * TILE_SIZE + 16;
  const world = game.getCurrentWorld();
  // A walkable plan can become a solid wall under its own builder. Move
  // occupants only to a free cardinal neighbour, never through a wall.
  const def = BUILDINGS[b.id];
  if (def?.solid && !(def.sizeW > 1 || def.sizeH > 1) && hasSimulationAuthority(game)) {
    const moves = [];
    for (const unit of [game.player, ...(game.disciples || [])]) {
      if (!unit || unit.dead || unit.away || unit.onExpedition || unit.swordFlight ||
          (unit.layer && unit.layer !== game.activeLayer) ||
          Math.floor(unit.x / TILE_SIZE) !== tile.x || Math.floor(unit.y / TILE_SIZE) !== tile.y) continue;
      const next = findAdjacentWalkableApproach(world, tile.x, tile.y, unit.x, unit.y);
      if (!next) return false;
      moves.push([unit,next]);
    }
    for (const [unit,next] of moves) {
      unit.x = next.x; unit.y = next.y;
      dutyPaths.delete(unit);
    }
  }
  const previousRooms = world._roomByTile;
  delete b.blueprint;
  delete b.buildProgress;
  b.hp = b.maxHp;
  // 更新索引时暂缓自动扫描，竣工后统一刷新一次。
  world._suppressMultiBlockAutoRecompute = (world._suppressMultiBlockAutoRecompute || 0) + 1;
  try {
    markTileDirty(world, tile);
  } finally {
    world._suppressMultiBlockAutoRecompute--;
  }
  recomputeMultiBlockStructures(world);
  if (builder) recordDiscipleBuild(game,builder,tile,previousRooms,world._roomByTile);
  const layer = world.layerType || world.layer || game.activeLayer || 'surface';
  game.notifyTileMutation?.(tile.x, tile.y, tile, { layer });
  if (b.id === 'spirit_pillar' || b.id === 'sect_palace' || b.id === 'pass_gatehouse') {
    Formation.evaluateSectFormation?.(game, true);
  }
  if (b.id === 'warning_bell') {
    game.audio?.play?.('warning_bell');
  } else {
    game.audio?.play?.('build');
  }
  if (b.id === 'memorial_stele') {
    Traditions.recordSpatialMemory(game, {
      kind: 'memorial_stele',
      subjectId: 'sect',
      subjectName: '宗门',
      location: { tx: tile.x, ty: tile.y },
      intensity: 76,
      label: '于此立下【英烈功德碑】，长灯铭记护宗英豪',
    });
  } else if (b.id === 'pass_gatehouse') {
    const passDir = resolveBasinId(game.getCurrentWorld(), tile.x, tile.y);
    Traditions.recordSpatialMemory(game, {
      kind: 'pass_gatehouse',
      subjectId: 'sect',
      subjectName: '宗门',
      location: { tx: tile.x, ty: tile.y },
      passId: passDir,
      intensity: 78,
      label: '于关隘要冲筑起【镇山关楼】，铁壁锁钥山门',
    });
  }
  game.spawnParticles(tx, ty, '#38f9d7', 12);
  game.spawnFloat(tx, ty - 12, '竣工！', '#e9c46a');
  if (b.id === 'sect_palace') {
    game.audio?.play?.('gong');
    game.toast('【太初宗门大殿】正式竣工！靠近大殿宝座按 F 登座，即可开启统筹规划模式！', 'good');
    game.addLog('宗门核心【太初宗门大殿】落成，掌门可登座运筹帷幄、令门人自动施工！', 'gold');
  } else if (b.id === 'wonder_taiji') {
    game.audio?.play?.('gong');
    game.toast('史诗奇观【太极聚灵塔】竣工！全宗门修为与科研暴涨！', 'good');
    game.addLog('世界奇观【太极聚灵塔】拔地而起，灵气贯通天地！', 'gold');
  } else if (b.id === 'wonder_stargate') {
    game.audio?.play?.('gong');
    game.toast('终极奇观【飞升星门】竣工！你已引领文明跨入星海飞升纪元！', 'good');
    game.addLog('【终极胜利】赛博修仙文明飞升星海，万古流芳！仍可继续自由沙盒游玩。', 'gold');
  } else if (def) {
    game.addLog(`门人合力完工，【${def.name}】正式竣工投入使用！`, 'good');
  }
  return true;
}

export function hammerBlueprintTile(game, tile, amount = 34) {
  const b = tile?.building;
  if (!b || !b.blueprint) return false;
  const tx = tile.x * TILE_SIZE + 16;
  const ty = tile.y * TILE_SIZE + 16;
  b.buildProgress = Math.min(100, (b.buildProgress || 0) + amount);
  markTileDirty(game.getCurrentWorld(), tile);
  game.spawnParticles(tx, ty, '#e9c46a', 6);
  game.audio?.play?.('mine');
  if (b.buildProgress >= 100) {
    return completeBlueprintTile(game, tile);
  }
  game.spawnFloat(tx, ty - 10, `施工 ${Math.round(b.buildProgress)}%`, '#e9c46a');
  return true;
}

function readStrictVeinReserves(resource) {
  if (!resource || typeof resource !== 'object') return 0;
  if (typeof CFG.getMineableVeinReserves === 'function') {
    const r = CFG.getMineableVeinReserves(resource);
    return (typeof r === 'number' && Number.isFinite(r) && r > 0) ? r : 0;
  }
  if (resource.reserves !== undefined) {
    return (typeof resource.reserves === 'number' && Number.isFinite(resource.reserves) && resource.reserves > 0)
      ? resource.reserves
      : 0;
  }
  if (typeof resource.hp === 'number' && Number.isFinite(resource.hp) && resource.hp > 0) {
    return resource.hp;
  }
  return 0;
}

const ORE_SEAM_ROCK_TYPES = new Set(['iron_seam', 'copper_seam', 'coal_seam', 'crystal_seam']);

function isExposedMountainTile(world, tx, ty) {
  if (!world) return false;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (const [dx, dy] of dirs) {
    const nt = getTile(world, tx + dx, ty + dy, false);
    if (nt && !hasMountainRock(nt) && !isTileBlocked(world, tx + dx, ty + dy, false, false)) {
      return true;
    }
  }
  return false;
}

function findAdjacentWalkableApproach(world, tx, ty, fromX, fromY) {
  if (!world) return null;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let best = null;
  let bestD = Infinity;
  for (const [dx, dy] of dirs) {
    const nx = tx + dx;
    const ny = ty + dy;
    const nt = getTile(world, nx, ny, false);
    if (!nt || hasMountainRock(nt) || isTileBlocked(world, nx, ny, false, false)) continue;
    const px = nx * TILE_SIZE + 16;
    const py = ny * TILE_SIZE + 16;
    const d = Math.hypot(px - fromX, py - fromY);
    if (d < bestD) {
      bestD = d;
      best = { tx: nx, ty: ny, x: px, y: py };
    }
  }
  return best;
}

// 2.5D 山体矿脉丝滑近身采掘目标解析（优先精准命中点击的邻近矿脉格，其次前向弧面探测优先矿脉！）
export function findMeleeMountainRockTarget(world, player, worldX, worldY, angle) {
  if (!world || !player) return null;
  if (Number.isFinite(worldX) && Number.isFinite(worldY)) {
    const ctx = Math.floor(worldX / TILE_SIZE);
    const cty = Math.floor(worldY / TILE_SIZE);
    const clicked = getTile(world, ctx, cty, false);
    if (clicked?.rock) {
      const distToCenter = Math.hypot(ctx * TILE_SIZE + 16 - player.x, cty * TILE_SIZE + 16 - player.y);
      if (distToCenter <= 82) return clicked;
    }
  }
  const probeSamples = [
    [22, 0], [34, 0], [48, 0],
    [30, -0.30], [30, 0.30],
    [44, -0.28], [44, 0.28],
  ];
  let best = null;
  let bestScore = Infinity;
  for (const [dist, dAng] of probeSamples) {
    const hx = player.x + Math.cos(angle + dAng) * dist;
    const hy = player.y + Math.sin(angle + dAng) * dist;
    const rt = getTile(world, Math.floor(hx / TILE_SIZE), Math.floor(hy / TILE_SIZE), false);
    if (!rt?.rock) continue;
    const isSeam = ORE_SEAM_ROCK_TYPES.has(rt.rock.type);
    const score = dist + Math.abs(dAng) * 28 - (isSeam ? 18 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = rt;
    }
  }
  return best;
}

export const MOUNTAIN_ROCK_DROPS = Object.freeze({
  granite:      { primary: 'stone',        primaryQty: 5, secondary: null,           secondaryQty: 0, chipCol: '#94a3b8', sparkCol: '#cbd5e1', sfx: 'mine_granite', hitstop: 0.018, shake: 2.0, breakShake: 4.8, disturb: 3, label: '花岗山岩' },
  slate:        { primary: 'stone',        primaryQty: 4, secondary: null,           secondaryQty: 0, chipCol: '#64748b', sparkCol: '#93c5fd', sfx: 'mine_slate',   hitstop: 0.014, shake: 1.7, breakShake: 4.2, disturb: 3, label: '青玄山岩' },
  marble:       { primary: 'stone',        primaryQty: 5, secondary: 'spirit_stone', secondaryQty: 1, secondaryChance: 0.45, chipCol: '#f1f5f9', sparkCol: '#fde68a', sfx: 'mine_granite', hitstop: 0.020, shake: 2.1, breakShake: 5.0, disturb: 4, label: '苍白玉岩' },
  iron_seam:    { primary: 'iron_ore',     primaryQty: 4, secondary: 'stone',        secondaryQty: 2, chipCol: '#d99058', sparkCol: '#fbbf24', sfx: 'mine_copper',  hitstop: 0.024, shake: 2.4, breakShake: 5.4, disturb: 4, label: '玄铁岩脉' },
  copper_seam:  { primary: 'copper_ore',   primaryQty: 4, secondary: 'stone',        secondaryQty: 2, chipCol: '#f59e0b', sparkCol: '#fde047', sfx: 'mine_copper',  hitstop: 0.022, shake: 2.2, breakShake: 5.2, disturb: 4, label: '赤铜岩脉' },
  coal_seam:    { primary: 'coal',         primaryQty: 4, secondary: 'stone',        secondaryQty: 2, chipCol: '#334155', sparkCol: '#f97316', sfx: 'mine_slate',   hitstop: 0.021, shake: 2.2, breakShake: 5.0, disturb: 4, label: '灵炭矿脉' },
  crystal_seam: { primary: 'spirit_stone', primaryQty: 3, secondary: 'stone',        secondaryQty: 2, chipCol: '#38f9d7', sparkCol: '#c084fc', sfx: 'mine_crystal', hitstop: 0.028, shake: 2.6, breakShake: 5.8, disturb: 6, label: '灵晶岩脉' },
});

// v3.7.0 采矿晶簇掉落判定（按地层、生态与季节区分地脉/寒冰/熔岩/万象四类晶簇）
function rollMiningGeodeDrop(game, tile, rockOrVeinType, rng = Math.random) {
  if (!game || !tile) return null;
  const isDeepOrCrystal = game.activeLayer === 'cavern'
    || rockOrVeinType === 'crystal_seam'
    || rockOrVeinType === 'spirit_crystal'
    || rockOrVeinType === 'crystal_vein'
    || rockOrVeinType === 'spirit_ore'
    || tile.biome === 'cursed'
    || tile.biome === 'volcano';
  const isCold = tile.biome === 'tundra'
    || tile.ground === 'snow'
    || SEASONS[game.seasonIdx]?.id === 'winter';
  const baseChance = isDeepOrCrystal ? 0.22 : (rockOrVeinType === 'stone' ? 0.10 : 0.16);
  if (rng() >= baseChance) return null;
  let geodeId;
  if (isDeepOrCrystal) {
    geodeId = rng() < 0.25 ? 'geode_omni' : 'geode_magma';
  } else if (isCold) {
    geodeId = rng() < 0.12 ? 'geode_omni' : 'geode_frozen';
  } else {
    geodeId = rng() < 0.08 ? 'geode_omni' : 'geode_earth';
  }
  return Object.hasOwn(CFG.ITEMS || {}, geodeId) ? geodeId : null;
}

// 开凿自然山体岩块（v2.9/v3.2.2 物理凿山手感：7 岩质含 coal_seam 灵炭矿脉专属碎屑/火星/顿帧/微震/磁吸爆装 + 流域生态联动 + 山腹暗泉发现！）
function playerMiningMultiplier(game) {
  const bonus = EQUIPMENT.relics[game.player?.relic]?.mineBonus ?? 0;
  const meal = ArtisanMachines.getActivePastoralBuffModifiers(game)?.mineBonus ?? 0;
  return (1 + bonus) * (1 + Math.max(0, meal));
}

export function mineMountainRock(game, tile, dmg = 28, byPlayer = true, sweep = null, worker = null) {
  if (!game || !tile) return false;
  const rock = tile.rock;
  if (!rock) {
    if (tile.resource?.isMountainRock) {
      tile.resource = null;
      markTileDirty(game.getCurrentWorld(), tile);
      Ranching.onPenTerrainCleared(game, game.getCurrentWorld(), tile);
    }
    return false;
  }

  const world = game.getCurrentWorld();
  const rType = Object.prototype.hasOwnProperty.call(MOUNTAIN_ROCK_DROPS, rock.type) ? rock.type : 'granite';
  const cfgSpec = CFG.MOUNTAIN_ROCK_VEIN_DEFS && Object.prototype.hasOwnProperty.call(CFG.MOUNTAIN_ROCK_VEIN_DEFS, rType)
    ? CFG.MOUNTAIN_ROCK_VEIN_DEFS[rType]
    : null;
  const dropSpec = cfgSpec ? { ...MOUNTAIN_ROCK_DROPS[rType], ...cfgSpec } : MOUNTAIN_ROCK_DROPS[rType];
  const tradMods = Traditions.getTraditionModifiers(game);
  const pastoralMineMult = playerMiningMultiplier(game);

  let effDmg = Math.max(10, Number(dmg) || 28);
  if (byPlayer) {
    rock.markedForMine = true;
    const toolBoost = (game.hasTech?.('metallurgy') ? 1.25 : 1.0)
      * (1 + Math.min(0.6, (game.player?.realm || 0) * 0.1))
      * SandboxFusion.getToolPowerMultiplier(game, 'tool_pick')
      * pastoralMineMult;
    effDmg = Math.round(effDmg * toolBoost);
  }
  if (tradMods.rockMineSpeedMult > 1) {
    effDmg = Math.round(effDmg * tradMods.rockMineSpeedMult);
  }

  const maxRockHp = Math.max(1, Number(rock.maxHp) || 120);
  const isFinalHit = (rock.hp - effDmg) <= 0;
  rock.hp = Math.max(0, rock.hp - effDmg);
  rock.shakeTimer = 0.28;
  rock.hitFlash = 0.14;
  if (tile.resource?.isMountainRock) {
    tile.resource.hp = rock.hp;
    tile.resource.shakeTimer = rock.shakeTimer;
    tile.resource.hitFlash = rock.hitFlash;
  }

  // v3.3.0 挖山岩/矿脉线性升调音高 (0.85 -> 1.38) + 炽热金属火星飞溅
  const depletedRatio = Math.max(0, Math.min(1, 1 - rock.hp / maxRockHp));
  const minePitch = Number((0.85 + depletedRatio * 0.53).toFixed(3));

  const wx = tile.x * TILE_SIZE + 16;
  const wy = tile.y * TILE_SIZE + 16;
  // 7 种岩质专属多层碎屑与炽热金属/炭火火星粒子
  game.spawnParticles?.(wx, wy, dropSpec.chipCol, isFinalHit ? 16 : 9, { gravity: 270, vyBias: -115, rockType: rType });
  if (rType === 'coal_seam') {
    game.spawnParticles?.(wx, wy + 2, '#1e293b', isFinalHit ? 10 : 5, { gravity: 290, vyBias: -95, rockType: rType });
    game.spawnParticles?.(wx, wy - 5, '#fb923c', isFinalHit ? 8 : 3, { gravity: 150, vyBias: -140, rockType: rType });
  }
  game.spawnParticles?.(wx, wy - 4, dropSpec.sparkCol, isFinalHit ? 12 : 6, { gravity: 180, vyBias: -145, rockType: rType });
  game.spawnParticles?.(wx, wy - 6, '#fde047', isFinalHit ? 9 : 4, { gravity: 195, vyBias: -165, rockType: rType });
  if (byPlayer && (!sweep || tile === sweep.center)) {
    game.triggerPlayerAction?.('mine', wx, wy);
    game.addScreenShake?.(isFinalHit ? dropSpec.breakShake : dropSpec.shake);
    game.audio?.play?.(dropSpec.sfx, { pitch: minePitch });
    if (isFinalHit) {
      setHitStop(game, dropSpec.hitstop);
      game.audio?.play?.('cave_breakthrough');
    }
  }

  if (rock.hp <= 0) {
    const floatParts = [];
    const ecoMods = getSafeEcoModifiers(game);
    const ecoMineMult = ecoMods.miningYieldMult;
    const basePrimaryMult = (dropSpec.primary === 'spirit_stone' && tradMods.crystalYieldMult > 1 ? tradMods.crystalYieldMult : 1.0) * ecoMineMult;
    const primaryQty = basePrimaryMult !== 1.0
      ? Math.max(1, Math.round(dropSpec.primaryQty * basePrimaryMult))
      : dropSpec.primaryQty;
    const rockBurst = [];
    if (dropSpec.primary && Object.prototype.hasOwnProperty.call(CFG.ITEMS || {}, dropSpec.primary)) {
      if (!byPlayer && !game.coreOverhaul) game.addItem?.(dropSpec.primary, primaryQty);
      rockBurst.push([dropSpec.primary, primaryQty]);
      if (!byPlayer && worker) recordDiscipleFirst(game,worker,'stone',dropSpec.primary,primaryQty,tile);
      floatParts.push(`+${primaryQty} ${CFG.ITEMS[dropSpec.primary]?.name || dropSpec.primary}`);
    }
    const dropSec = dropSpec.secondary
      && Object.prototype.hasOwnProperty.call(CFG.ITEMS || {}, dropSpec.secondary)
      && (dropSpec.secondaryChance === undefined || Math.random() < dropSpec.secondaryChance);
    if (dropSec && dropSpec.secondaryQty > 0) {
      const secMult = (dropSpec.secondary === 'spirit_stone' && tradMods.crystalYieldMult > 1 ? tradMods.crystalYieldMult : 1.0) * ecoMineMult;
      const secQty = secMult !== 1.0
        ? Math.max(1, Math.round(dropSpec.secondaryQty * secMult))
        : dropSpec.secondaryQty;
      if (!byPlayer && !game.coreOverhaul) game.addItem?.(dropSpec.secondary, secQty);
      rockBurst.push([dropSpec.secondary, secQty]);
      floatParts.push(`+${secQty} ${CFG.ITEMS[dropSpec.secondary]?.name || dropSpec.secondary}`);
    }
    // v3.7.0 开凿山岩概率掉落对应生态/地层灵矿晶簇
    const geodeDrop = rollMiningGeodeDrop(game, tile, rType);
    if (geodeDrop) {
      if (!byPlayer && !game.coreOverhaul) game.addItem?.(geodeDrop, 1);
      rockBurst.push([geodeDrop, 1]);
      floatParts.push(`+1 ${CFG.ITEMS[geodeDrop]?.name || geodeDrop}`);
    }
    if ((byPlayer || game.coreOverhaul) && rockBurst.length > 0) {
      const piles = spawnLootBurst(game, wx, wy, rockBurst, { fromHarvest: true, pickupDelay: 1.18,
        maxOrbsPerEntry: byPlayer ? 4 : 1, skipBlessingDouble: !byPlayer });
      if (worker) CoreOverhaul.bundleHarvest(worker,piles[0]);
      if (byPlayer) SandboxFusion.onToolActionSuccess(game, 'tool_pick', dropSpec.primary, wx, wy);
    }

    // 挖穿山体：原子清理山岩占位，转为平滑山洞岩地 + 天然山顶遮蔽，支持直接在山腹内建殿宇、工坊与防线！
    clearMountainRock(tile);
    Ranching.onPenTerrainCleared(game, world, tile);
    tile.ground = 'cave_stone';
    tile.overheadMountain = true;
    tile.isCourtyard = false;

    const basinId = resolveBasinId(world, tile.x, tile.y);
    const eco = getEcologyBridge(game);
    const disturb = Math.max(1, Math.round(dropSpec.disturb * (tradMods.basinDisturbanceMult || 1.0)));
    try {
      eco?.recordEcologicalEvent?.(game, {
        basinId,
        kind: 'mine_rock',
        rockType: rType,
        tx: tile.x,
        ty: tile.y,
        disturbanceDelta: disturb,
      });
    } catch (_) {}

    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    game.stats.mountainRocksDug = (game.stats.mountainRocksDug || 0) + 1;
    const dugCount = game.stats.mountainRocksDug;

    // 概率发掘山腹灵泉（灵晶岩脉或南山/西山深处发掘概率更高，且第 10 块保底触发 1 次！）
    const springChance = rType === 'crystal_seam' ? 0.24 : (basinId === 'south' ? 0.14 : 0.08);
    const hitSpring = !tile.subterraneanSpring && ((dugCount === 10 && !(game.stats.springsFound > 0)) || Math.random() < springChance);
    if (hitSpring) {
      tile.subterraneanSpring = true;
      tile.spiritInfused = true;
      game.stats.springsFound = (game.stats.springsFound || 0) + 1;
      game.effects?.push?.({ type: 'shockwave', x: wx, y: wy, radius: 115, life: 0.55, maxLife: 0.55, color: '#38bdf8' });
      game.spawnParticles?.(wx, wy, '#38bdf8', 18, { gravity: 140, vyBias: -130 });
      game.spawnFloat?.(wx, wy - 28, '发掘山腹灵泉！', '#38bdf8');
      game.toast?.('凿穿暗脉！发掘【山腹灵泉】，周围洞府共鸣暴涨，亦可能惊动流域山灵！', 'good');
      game.addLog?.(`于(${tile.x},${tile.y})山腹凿出【天然暗泉灵脉】，灵气氤氲充盈洞厅！`, 'gold');
      try {
        eco?.recordEcologicalEvent?.(game, {
          basinId,
          kind: 'spring_breach',
          rockType: rType,
          tx: tile.x,
          ty: tile.y,
          disturbanceDelta: Math.max(4, Math.round(12 * (tradMods.basinDisturbanceMult || 1.0))),
        });
      } catch (_) {}
      Traditions.recordSpatialMemory(game, {
        kind: 'spring_discovery',
        subjectId: 'player',
        subjectName: game.player?.name || '掌门',
        location: { tx: tile.x, ty: tile.y },
        passId: basinId,
        intensity: 76,
        label: '于山腹深处凿出天然灵泉暗脉，化为宗门洞天宝地',
      });
    } else if (dugCount === 1 || dugCount % 3 === 0) {
      Traditions.recordSpatialMemory(game, {
        kind: 'carve_hall',
        subjectId: 'player',
        subjectName: game.player?.name || '掌门',
        location: { tx: tile.x, ty: tile.y },
        passId: basinId,
        intensity: dugCount === 1 ? 66 : 45,
        label: dugCount === 1 ? '破岩开凿首处山腹洞厅，立下凿山建家之基' : `拓宽山腹洞府（已凿 ${dugCount} 处山岩）`,
      });
    }

    if (dugCount >= 6) {
      Traditions.unlockTraditionCandidate(game, 'tong_xue_meng', '凿山拓厅');
    }
    if (dugCount === 1) {
      if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
      if (!game.unlockedSystems.includes('mountain_engineering')) {
        game.unlockedSystems.push('mountain_engineering');
      }
      if (byPlayer) {
        game.toast?.('破岩开洞！已掏出避风山腹洞厅，可在山体内营建殿宇、工坊与防线！', 'good');
        game.addLog?.('开凿山岩掏出首处【天然山腹洞厅】，山顶石穹可遮风避雨、安稳道心！', 'gold');
      }
    }

    markTileDirty(world, tile);
    if (byPlayer && floatParts.length > 0) {
      if (sweep) {
        for (const [id, qty] of rockBurst) sweep.add(id, qty);
      } else game.spawnFloat?.(wx, wy - 8, floatParts.join(' '), dropSpec.chipCol);
    }
    return true;
  }

  markTileDirty(world, tile);
  return false;
}

export function mineResourceTile(game, tile, dmg = 22, byPlayer = true, sweep = null, worker = null) {
  if (!tile) return false;
  if (tile.rock || tile.resource?.isMountainRock) {
    return mineMountainRock(game, tile, dmg, byPlayer, sweep, worker);
  }
  if (!tile.resource) return false;
  const res = tile.resource;
  const t = res.type;
  const wild=wildGoods.has(t);
  if (wild && (!hasSimulationAuthority(game) || !Number.isFinite(res.hp) || res.hp<=0 || tile.townId)) return false;
  const isVeinType = typeof t === 'string' && Object.prototype.hasOwnProperty.call(CFG.MINEABLE_VEIN_OUTPUTS || {}, t);
  const preVeinOutput = (isVeinType && typeof CFG.resolveMineableVeinOutput === 'function')
    ? CFG.resolveMineableVeinOutput(res)
    : null;
  const preReservesValid = isVeinType ? readStrictVeinReserves(res) : 0;
  // P0-06：权威矿脉校验失败（枯竭或畸形 reserves 如 "1"/null/NaN）严禁重置为 90 或塞入未注册物品！
  if (isVeinType && (!preVeinOutput || preReservesValid <= 0)) {
    return false;
  }

  const isTree = FELLABLE_TREE_TYPES.has(t) || !!res.forage;
  const isFellableTree = FELLABLE_TREE_TYPES.has(t);
  if (isFellableTree && (!hasSimulationAuthority(game) || !Number.isFinite(res.hp) || res.hp<=0 ||
      (!byPlayer && !Forestry.canLog(game,tile,!!worker?.activeZoneTask)))) return false;
  const remote=!!((isFellableTree || wild) && sweep?.remote);
  const old=isFellableTree && Forestry.isOldTree(game,tile);
  const forestWorld=isFellableTree && game.worlds?.surface && getTile(game.worlds.surface,tile.x,tile.y,false)===tile ?
    game.worlds.surface : null;
  const pastoralMineMult = isTree ? 1 : playerMiningMultiplier(game);
  const mealWorkMult = byPlayer && !remote ? CoreOverhaul.getWorkSpeedMultiplier(game) : 1.0;
  const effectivePower = byPlayer
    ? Math.max(10, Math.round((Number(dmg) || 22) * SandboxFusion.getToolPowerMultiplier(game, isTree ? 'tool_axe' : 'tool_pick') * pastoralMineMult * mealWorkMult))
    : dmg;
  const effResDmg=old ? Math.max(1,Math.round(effectivePower*.72)) : effectivePower;
  const maxResHp = Math.max(1, Number(res.maxHp) || (isTree ? 50 : 60));
  const isFinalHit = (res.hp - effResDmg) <= 0;
  res.hp -= effResDmg;
  res.shakeTimer = 0.26;
  res.hitFlash = 0.12;

  const wx = tile.x * TILE_SIZE + 16, wy = tile.y * TILE_SIZE + 16;
  const actor=remote?sweep:byPlayer?game.player:worker;
  const slashDir=actor ? Math.sign(wx-actor.x) || Math.sign(Math.cos(actor.facing||0)) || 1 : 1;
  if (isFellableTree) tile._cutFace=slashDir;
  const resDepleted = Math.max(0, Math.min(1, 1 - Math.max(0, res.hp) / maxResHp));

  if (isTree) {
    tile._chopShake = 0.24;
    tile._swayAngle = Number.isFinite(tile._swayAngle) ? tile._swayAngle : 0;
    tile._swayVel = Math.max(-7.5, Math.min(7.5, (Number(tile._swayVel) || 0) + slashDir*(old?1.45:t==='bamboo'?2.5:1.9)));
    if (!(game._swayingTiles instanceof Set)) game._swayingTiles = new Set();
    game._swayingTiles.add(tile);
  }

  const chipCol = isTree
    ? (t === 'bamboo' ? '#69db7c' : t === 'berry_bush' ? '#ff6b6b' : '#4b6c4f')
    : (t === 'spirit_ore' || t === 'crystal_vein' || t === 'spirit_crystal' ? '#38f9d7'
      : t === 'iron_ore' ? '#d99058'
      : t === 'copper_ore' ? '#f59e0b' : '#cbd5e1');

  const edge = sweep && tile !== sweep.center;
  const onScreen=!forestWorld || game.activeLayer==='surface';
  if (onScreen) game.spawnParticles(wx, wy, chipCol, edge ? 3 : isFinalHit ? 12 : 7, { gravity: 240, vyBias: -95, flutter: isTree });
  if (onScreen && !edge && isFellableTree) {
    game.spawnParticles(wx, wy - 10, t === 'bamboo' ? '#69db7c' : '#4b6c4f', isFinalHit ? 9 : 4, { gravity: 150, vyBias: -85, flutter: true });
  } else if (!edge && !isTree) {
    // 露天矿石采掘迸发炽热金属火星
    game.spawnParticles(wx, wy - 5, '#fde047', isFinalHit ? 8 : 4, { gravity: 190, vyBias: -155 });
  }
  if (onScreen && !edge && isTree && isFinalHit) {
    game.spawnParticles(wx, wy, '#c69c6d', 5, { gravity: 260, vyBias: -110 });
  }
  if (byPlayer && !edge && !remote) {
    game.triggerPlayerAction?.(isTree ? 'chop' : 'mine', wx, wy);
    game.addScreenShake?.(isFinalHit ? 3.5 : 1.6);
    const sfxKey = res.forage ? 'harvest' : (isFellableTree ? 'chop' : 'mine');
    const pitch = sfxKey === 'mine'
      ? Number((0.85 + resDepleted * 0.53).toFixed(3))
      : (sfxKey === 'chop' ? Number((0.92 + resDepleted * 0.36).toFixed(3)) : 1.0);
    game.audio.play(sfxKey, { pitch });
  }

  if (res.hp <= 0) {
    // v3.3.0 砍断树木/翠竹推入 game.fallingTrees 定向 0°->85° 倾倒演出！
    if (isFellableTree) {
      showFallingTree(game,tile,slashDir,forestWorld?'surface':game.activeLayer);
      if (byPlayer && !remote) setHitStop(game, 0.024);
    }
    const gather = (id, qty) => {
      if (wild && game.multiplayer?.connected && dispatchNetCommand(game,'combat:publish',{
        itemId:id,qty,x:wx,y:wy,layer:'surface',pickupDelay:1.05,
      }).ok) return;
      if (!game.coreOverhaul) { game.addItem(id, qty); return; }
      const piles = spawnLootBurst(game, wx, wy, [[id, qty]], { layer:wild?'surface':game.activeLayer, fromHarvest: true, pickupDelay: isFellableTree ? 1.85 : .9, maxOrbsPerEntry: 1, skipBlessingDouble: true });
      if (worker) CoreOverhaul.bundleHarvest(worker,piles[0]);
      if (byPlayer) sweep?.add?.(id, qty);
    };
    const seasonalFind = () => {
      const yieldMult = byPlayer && !remote ? ArtisanMachines.getActivePastoralBuffModifiers(game).forageYieldMult : 1;
      return Math.random() < 0.72 * (yieldMult || 1) ? ArtisanMachines.rollSeasonalForage(game.seasonIdx ?? 0) : null;
    };
    if (t === 'berry_bush') {
      gather('rice', 2);
      if (Math.random() < 0.65) gather('seed_rice', 1);
      const sfId = seasonalFind();
      const sfValid = sfId && Object.hasOwn(CFG.ITEMS || {}, sfId);
      if (sfValid) gather(sfId, 1);
      if (byPlayer) {
        const hBoost = hasDaoSkillFlag(game.player, 'herb_master') ? 11 : 8;
        game.player.hunger = Math.min(100, game.player.hunger + hBoost);
        const sfTxt = sfValid ? ` · +1 ${CFG.ITEMS[sfId].name}` : '';
        game.spawnFloat(wx, wy, `+2 灵果稻${sfTxt}`, '#ff6b6b');
      }
      tile.resource = null;
    } else if (t === 'wild_herb') {
      const sfId = seasonalFind();
      const sfValid = sfId && Object.hasOwn(CFG.ITEMS || {}, sfId);
      if (sfValid) gather(sfId, 1);
      const sfTxt = sfValid ? ` · +1 ${CFG.ITEMS[sfId].name}` : '';
      if (tile.biome === 'tundra') {
        gather('icelotus', 1);
        if (Math.random() < 0.5) gather('seed_icelotus', 1);
        if (byPlayer) game.spawnFloat(wx, wy, `+1 野生寒冰莲${sfTxt}`, '#7ad7f0');
      } else {
        gather('lingzhi', 1);
        if (Math.random() < 0.6) gather('seed_lingzhi', 1);
        if (byPlayer) {
          const cBoost = Math.round(8 * (hasDaoSkillFlag(game.player, 'unity_heaven') ? 1.4 : 1.0) * (hasDaoSkillFlag(game.player, 'herb_master') ? 1.35 : 1.0));
          game.player.cult += cBoost;
          game.spawnFloat(wx, wy, `+1 九叶灵芝${sfTxt}`, '#69db7c');
        }
      }
      tile.resource = null;
    } else if (t==='wild_shroom' || t==='giant_glow_shroom') {
      gather(t==='giant_glow_shroom' && game.era>=2 ? 'quantum_shroom' : 'lingzhi',1);
      tile.resource=null;
    } else if (t === 'wild_mushroom') {
      const rareShroom = (game.era || 0) >= 2 && Math.random() < 0.35 && CFG.ITEMS?.quantum_shroom;
      gather(rareShroom ? 'quantum_shroom' : 'lingzhi', 1);
      if (Math.random() < 0.45) gather(rareShroom ? 'seed_quantumshroom' : 'seed_lingzhi', 1);
      const sfId = seasonalFind();
      const sfValid = sfId && Object.hasOwn(CFG.ITEMS || {}, sfId);
      if (sfValid) gather(sfId, 1);
      if (byPlayer) {
        const cBoost = Math.round(8 * (hasDaoSkillFlag(game.player, 'unity_heaven') ? 1.4 : 1.0));
        game.player.cult += cBoost;
        game.player.qi = Math.min(game.player.maxQi, game.player.qi + 12);
        const sfTxt = sfValid ? ` · +1 ${CFG.ITEMS[sfId].name}` : '';
        game.spawnFloat(wx, wy, `${rareShroom ? '+1 雨后量子灵菌' : '+1 雨后灵菇'}${sfTxt}`, '#c084fc');
      }
      tile.resource = null;
    } else if (FELLABLE_TREE_TYPES.has(t)) {
      const woodQty = (t==='pine' || t==='oak' && maxResHp>94 || t==='spirit_tree' || t==='blossom_tree' || t==='frost_pine') ? 6 : 4;
      const tapId = Forestry.treeProduct(t)?.id;
      const gotTap = tapId && Object.hasOwn(CFG.ITEMS || {}, tapId) && Math.random() < .28;
      const goods = gotTap ? [['wood',woodQty],[tapId,1]] : [['wood',woodQty]];
      tile.resource=null;
      if (forestWorld) {
        Forestry.felled(game,tile,t);
        Forestry.scatterTimber(game,tile,goods,slashDir,worker);
      } else {
        for (const [id,n] of goods) gather(id,n);
      }
      if (byPlayer && !remote) SandboxFusion.onToolActionSuccess(game,'tool_axe','wood',wx,wy,forestWorld ? extra=>{
        Forestry.scatterTimber(game,tile,[[extra,1]],slashDir);
      } : null);
    } else if (t === 'stone') {
      const geodeDrop = rollMiningGeodeDrop(game, tile, 'stone');
      if (byPlayer) {
        const stoneLoot = geodeDrop ? [['stone', 4], [geodeDrop, 1]] : [['stone', 4]];
        spawnLootBurst(game, wx, wy, stoneLoot, { visualOnly: false, fromHarvest: true, pickupDelay: 1.05, maxAge: 180 });
        if (sweep) {
          sweep.add('stone', 4);
          if (geodeDrop) sweep.add(geodeDrop, 1);
        }
      } else {
        gather('stone', 4);
        if (geodeDrop) gather(geodeDrop, 1);
      }
      tile.resource = null;
    } else if (preVeinOutput) {
      // 权威矿脉采掘：产出直取已注册物品 ID（crystal_vein / spirit_crystal → spirit_stone），并严格遵循单储量守恒！
      // 仅当 reserves === undefined（历史旧档）时以权威 getMineableVeinReserves 兜底值初始化，严禁硬编码重置为 90！
      const baseReserves = res.reserves === undefined ? preReservesValid : res.reserves;
      const avail = baseReserves >= 1 ? Math.floor(baseReserves) : 1;
      const yieldAmt = Math.min(3, avail);
      const nextReserves = baseReserves - yieldAmt;
      if (res.reserves !== undefined || res.vein) {
        res.reserves = nextReserves;
      }
      const depleted = nextReserves <= 0 || (!res.vein && res.reserves === undefined);
      const geodeDrop = rollMiningGeodeDrop(game, tile, t);
      if (byPlayer && !wild) {
        const veinLoot = geodeDrop ? [[preVeinOutput, yieldAmt], [geodeDrop, 1]] : [[preVeinOutput, yieldAmt]];
        spawnLootBurst(game, wx, wy, veinLoot, { visualOnly: false, fromHarvest: true, pickupDelay: 1.05, maxAge: 180 });
        if (sweep) {
          sweep.add(preVeinOutput, yieldAmt);
          if (geodeDrop) sweep.add(geodeDrop, 1);
        }
      } else {
        gather(preVeinOutput, yieldAmt);
        if (geodeDrop) gather(geodeDrop, 1);
      }
      if (depleted) {
        tile.resource = null;
        if (sweep) sweep.depleted++;
        else {
          if (byPlayer || game.activeLayer === 'surface') game.spawnFloat(wx, wy - 12, '矿脉枯竭！', '#f97316');
          game.addLog('一处灵矿矿脉已开采枯竭，请向外围山脉或地下矿洞拓展采集！', 'warn');
        }
      } else {
        res.hp = res.maxHp || 60;
      }
    } else {
      // 未注册的未知资源类型严禁塞入背包，直接安全清理节点
      tile.resource = null;
    }
    if (byPlayer && !remote) {
      if (isFellableTree || t==='stone' || preVeinOutput) practicePulse(game,'forge',18);
      else if (t==='berry_bush' || t==='wild_herb' || t==='wild_mushroom' || wild) practicePulse(game,'field',18);
    }
    const changedWorld=(wild && game.worlds?.surface) || forestWorld || game.getCurrentWorld();
    markTileDirty(changedWorld,tile);
    // 本机玩家的采药入口会在清空后通知同伴。客机委托、门人和晶柱在这里发一次即可。
    if (wild && (remote || !byPlayer || t==='obsidian_spire')) game.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface'});
    if (!tile.resource) Ranching.onPenTerrainCleared(game,changedWorld,tile);
    if (forestWorld) game.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface',reason:slashDir<0?'fell_west':'fell_east'});
    return true;
  }
  if (wild) {
    markTileDirty(game.worlds?.surface,tile);
    game.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface'});
  }
  if (forestWorld) {
    markTileDirty(forestWorld,tile);
    game.notifyTileMutation?.(tile.x,tile.y,tile,{layer:'surface',reason:slashDir<0?'cut_west':'cut_east'});
  }
  return false;
}

export function lootRuinTile(game, tile) {
  if (!tile.ruin || tile.ruin.looted) return false;
  tile.ruin.looted = true;
  markTileDirty(game.worlds.surface, tile);
  game.stats.ruinsLooted += 1;
  const stealth = !!game.player?.stealth;
  game.noiseLevel = Math.min(100, game.noiseLevel + (stealth ? 5 : 18));
  game.audio.play('harvest');

  const isInterior = !!tile.ruin.interior;
  const lootTable = isInterior ? {
    ruin_mart:     [['ration', 2], ['rice', 2], ['credits', 22], ['seed_rice', 2]],
    ruin_pharm:    [['bandage', 2], ['antibiotic', 1], ['lingzhi', 1], ['pill_sanity', 1]],
    ruin_hardware: [['scrap', 4], ['iron', 3], ['copper', 3], ['ammo', 12]],
    ruin_lab:      [['chip', 2], ['battery', 2], ['spirit_stone', 3], ['science', 18]],
  } : {
    ruin_mart:     [['ration', 3], ['rice', 2], ['credits', 35], ['seed_rice', 3]],
    ruin_pharm:    [['bandage', 3], ['antibiotic', 2], ['lingzhi', 2], ['pill_sanity', 1]],
    ruin_hardware: [['scrap', 6], ['iron', 4], ['copper', 4], ['ammo', 16]],
    ruin_lab:      [['chip', 3], ['battery', 2], ['spirit_stone', 4], ['science', 25]],
  };
  const drops = lootTable[tile.ruin.kind] || [['scrap', 4], ['credits', 25]];
  spawnLootBurst(game, tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE + 16, drops, { pickupDelay: 1.15 });

  // 研究所服务器柜有几率发现旧世修仙卷轴秘典！
  let scrollMsg = '';
  if (tile.ruin.kind === 'ruin_lab' && Math.random() < 0.35) {
    const labScrolls = ['scroll_fireball', 'scroll_sword_rain', 'scroll_lightning'];
    const scId = labScrolls[Math.floor(Math.random() * labScrolls.length)];
    const scDef = CFG.SKILL_SCROLLS?.[scId] || FALLBACK_SKILL_SCROLLS[scId];
    spawnLootBurst(game, tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE + 16, [[scId, 1]], { pickupDelay: 1.15 });
    scrollMsg = ` · 发现秘卷【${scDef?.name || scId}】`;
  }

  // 旧世废墟 × 修仙悟道联动：解析旧世遗技，融汇古今大道（+修为、+悟道科研，同步接入流域山灵 sciMult 加成！）
  const baseRuinCult = isInterior ? 10 : 15;
  const ruinCult = Math.round(baseRuinCult * (hasDaoSkillFlag(game.player, 'unity_heaven') ? 1.4 : 1.0));
  const ruinSci = Math.max(1, Math.round((isInterior ? 8 : 12) * getSafeEcoModifiers(game).sciMult));
  game.player.cult += ruinCult;
  game.addItem('science', ruinSci);
  game.spawnFloat(tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE - 14, `+${ruinCult}修为 +${ruinSci}科研`, '#38f9d7');

  const label = tile.ruin.parentName ? `${tile.ruin.parentName}·${tile.ruin.name}` : tile.ruin.name;
  game.toast(stealth ? `静默潜行搜刮【${label}】（+${ruinCult}修为 +${ruinSci}科研${scrollMsg}）` : `搜刮【${label}】大丰收（+${ruinCult}修为 +${ruinSci}科研${scrollMsg}）`, 'good');
  game.addLog(`解析旧世遗迹【${label}】，融汇古今大道获 +${ruinCult} 修为、+${ruinSci} 悟道科研${scrollMsg}${stealth ? '（静默潜行未惊动尸群！）' : '！'}`, 'good');

  // 潜行搜刮室内货架完全静默不惊动丧尸 (0%)；强行翻箱会立即惊醒 280px 内魔尸并高概率刷新扑杀尸群！
  if (!stealth) {
    const rx = tile.x * TILE_SIZE + 16, ry = tile.y * TILE_SIZE + 16;
    for (const en of (game.enemies?.surface || [])) {
      if (en.hp > 0 && !en.aggro && (en.typeId === 'zombie' || en.typeId === 'runner_zombie') && Math.hypot(en.x - rx, en.y - ry) <= 280) {
        en.aggro = true;
        game.spawnFloat(en.x, en.y - 18, '闻声扑来！', '#ef4444');
      }
    }
  }
  const alertChance = stealth ? (isInterior ? 0 : 0.05) : (isInterior ? 0.45 : 0.68);
  const w = game.worlds.surface;
  if (alertChance > 0 && !isInSafeZone(w, tile.x, tile.y, true) && Math.random() < alertChance) {
    const spot = findReachableSpawn(w, {
      origin: { tx: tile.x, ty: tile.y },
      target: { tx: tile.x + 4, ty: tile.y + 2 },
      minTiles: 2,
      maxTiles: 7,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile: true,
    });
    if (spot && !isInSafeZone(w, spot.tx, spot.ty, true)) {
      const alerted = createEnemy('zombie', spot.x, spot.y);
      alerted.aggro = true;
      game.enemies.surface.push(alerted);
    }
  }
  return true;
}

function findNearestBuildingTask(world, x, y, radiusTiles, pred) {
  const cx = Math.floor(x / TILE_SIZE);
  const cy = Math.floor(y / TILE_SIZE);
  const maxD2 = radiusTiles * radiusTiles;
  let best = null, bestD2 = maxD2 + 1;
  forEachBuildingTile(world, (t) => {
    const dx = t.x - cx, dy = t.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 > maxD2 || d2 >= bestD2) return;
    if (!pred(t)) return;
    bestD2 = d2;
    best = t;
  });
  return best;
}

function findNearestTilledTask(world, x, y, radiusTiles, pred) {
  const cx = Math.floor(x / TILE_SIZE);
  const cy = Math.floor(y / TILE_SIZE);
  const maxD2 = radiusTiles * radiusTiles;
  let best = null, bestD2 = maxD2 + 1;
  forEachTilledTile(world, (t) => {
    const dx = t.x - cx, dy = t.y - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 > maxD2 || d2 >= bestD2) return;
    if (!pred(t)) return;
    bestD2 = d2;
    best = t;
  });
  return best;
}

function findWorkTile(world, x, y, radiusTiles, pred) {
  const cx = Math.floor(x / TILE_SIZE);
  const cy = Math.floor(y / TILE_SIZE);
  let best = null, bestD = Infinity;
  for (let dy = -radiusTiles; dy <= radiusTiles; dy++) {
    for (let dx = -radiusTiles; dx <= radiusTiles; dx++) {
      const tx = cx + dx, ty = cy + dy;
      const t = getTile(world, tx, ty, false);
      if (!t || !pred(t)) continue;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = t; }
    }
  }
  return best;
}

export function findNearestEnemy(enemies, x, y, maxRange) {
  let best = null, bestD = maxRange;
  for (const en of enemies) {
    if (en.hp <= 0) continue;
    const d = Math.hypot(en.x - x, en.y - y);
    if (d < bestD) { bestD = d; best = en; }
  }
  return best;
}

// P1-18 连续线段-圆相交检测（返回最早命中参数 t ∈ [0, 1] 与交点，杜绝高速弹幕跳过静止/高速目标！）
export function segmentCircleIntersect(ax, ay, bx, by, cx, cy, r) {
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(cx) || !Number.isFinite(cy) || !(r > 0)) {
    return null;
  }
  const dx = bx - ax;
  const dy = by - ay;
  const fx = ax - cx;
  const fy = ay - cy;
  const r2 = r * r;
  // 若起点已在圆内，立即于 t = 0 命中
  if (fx * fx + fy * fy <= r2) {
    return { hit: true, t: 0, x: ax, y: ay };
  }
  const a = dx * dx + dy * dy;
  if (a <= 1e-9) return null;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r2;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const sqrtD = Math.sqrt(disc);
  const t1 = (-b - sqrtD) / (2 * a);
  const t2 = (-b + sqrtD) / (2 * a);
  let tHit = null;
  if (t1 >= 0 && t1 <= 1) tHit = t1;
  else if (t2 >= 0 && t2 <= 1) tHit = t2;
  if (tHit === null) return null;
  return { hit: true, t: tHit, x: ax + dx * tHit, y: ay + dy * tHit };
}

// MT-05 / P1-18 严格 2D 网格 DDA 扫掠（Amanatides & Woo 遍历线段穿过的每一条网格边界，彻底消除斜穿单格山岩漏检与顶点穿缝！）
export function traceProjectileSegment(world, fromX, fromY, toX, toY, opts = null) {
  const endTx = Math.floor(toX / TILE_SIZE);
  const endTy = Math.floor(toY / TILE_SIZE);
  if (!world || !Number.isFinite(fromX) || !Number.isFinite(fromY) || !Number.isFinite(toX) || !Number.isFinite(toY)) {
    return { hit: false, blocked: false, x: toX, y: toY, tx: endTx, ty: endTy, tile: null, reason: null, t: 1 };
  }

  const ignoreBuildings = !!opts?.ignoreBuildings;
  const ignoreHostileWalls = !!opts?.ignoreHostileWalls;
  const blockReason = (tile) => {
    if (!tile) return null;
    if (!opts?.ignoreTerrain && hasMountainRock(tile)) return 'rock';
    if (!opts?.ignoreTerrain && tile.ground === 'ruin_wall') return 'ruin_wall';
    const building = tile.building || (tile.buildingPartOf && getBuildingAnchorTile(world, tile)?.building);
    if (!ignoreBuildings && building && !building.blueprint) {
      const bid = building.id;
      if (building.hostile && ignoreHostileWalls) return null;
      if (building.hostile && opts?.hitHostileBuildings && (building.hp ?? 1) > 0 &&
          (SiegeOrders.SIEGE_BREACH_BUILDINGS.has(bid) || BUILDINGS[bid]?.solid)) return 'hostile_building';
      if (!opts?.ignoreTerrain && (bid === 'brick_wall' || bid === 'fortress_gate')) {
        return 'wall';
      }
    }
    return null;
  };

  let tx = Math.floor(fromX / TILE_SIZE);
  let ty = Math.floor(fromY / TILE_SIZE);

  // 检查起点是否已在实心山岩/墙体内部
  const startTile = getTile(world, tx, ty, false);
  const startReason = blockReason(startTile);
  if (startReason) {
    return { hit: true, blocked: true, x: fromX, y: fromY, tx, ty, tile: startTile, reason: startReason, t: 0 };
  }

  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) <= 1e-9 && Math.abs(dy) <= 1e-9) {
    return { hit: false, blocked: false, x: toX, y: toY, tx, ty, tile: startTile, reason: null, t: 1 };
  }

  const stepX = endTx > tx ? 1 : (endTx < tx ? -1 : 0);
  const stepY = endTy > ty ? 1 : (endTy < ty ? -1 : 0);
  const nextBoundaryX = stepX > 0 ? (tx + 1) * TILE_SIZE : tx * TILE_SIZE;
  const nextBoundaryY = stepY > 0 ? (ty + 1) * TILE_SIZE : ty * TILE_SIZE;

  let tMaxX = (stepX !== 0 && Math.abs(dx) > 1e-12) ? (nextBoundaryX - fromX) / dx : Infinity;
  let tMaxY = (stepY !== 0 && Math.abs(dy) > 1e-12) ? (nextBoundaryY - fromY) / dy : Infinity;
  const tDeltaX = (stepX !== 0 && Math.abs(dx) > 1e-12) ? Math.abs(TILE_SIZE / dx) : Infinity;
  const tDeltaY = (stepY !== 0 && Math.abs(dy) > 1e-12) ? Math.abs(TILE_SIZE / dy) : Infinity;

  const crossings = Math.abs(endTx - tx) + Math.abs(endTy - ty);
  if (crossings > MAX_TRACE_TILES + 2) {
    return { hit: true, blocked: true, x: fromX, y: fromY, tx, ty, tile: startTile, reason: 'trace_limit', t: 0 };
  }
  const maxIter = crossings + 8;
  const EPS = 1e-9;

  for (let iter = 0; iter < maxIter; iter++) {
    if (tx === endTx && ty === endTy) break;
    const nextT = Math.min(tMaxX, tMaxY);
    if (!Number.isFinite(nextT) || nextT > 1 + EPS) break;

    if (Math.abs(tMaxX - tMaxY) <= EPS) {
      // 精确穿过四格交点：先检查两侧正交相邻格（双侧阻挡即角缝阻停），再进对角格！
      const tHit = Math.max(0, Math.min(1, nextT));
      const safeT = Math.max(0, tHit - 1e-4);
      const hitX = fromX + dx * safeT;
      const hitY = fromY + dy * safeT;
      const flankA = getTile(world, tx + stepX, ty, false);
      const flankB = getTile(world, tx, ty + stepY, false);
      const rA = blockReason(flankA);
      const rB = blockReason(flankB);
      if (rA && rB) {
        return { hit: true, blocked: true, x: hitX, y: hitY, tx: tx + stepX, ty, tile: flankA, reason: rA, t: tHit };
      }
      tx += stepX;
      ty += stepY;
      tMaxX = (tx === endTx) ? Infinity : (tMaxX + tDeltaX);
      tMaxY = (ty === endTy) ? Infinity : (tMaxY + tDeltaY);
      const diagTile = getTile(world, tx, ty, false);
      const rDiag = blockReason(diagTile);
      if (rDiag) {
        return { hit: true, blocked: true, x: hitX, y: hitY, tx, ty, tile: diagTile, reason: rDiag, t: tHit };
      }
    } else if (tMaxX < tMaxY) {
      const tHit = Math.max(0, Math.min(1, tMaxX));
      tx += stepX;
      tMaxX = (tx === endTx) ? Infinity : (tMaxX + tDeltaX);
      const tile = getTile(world, tx, ty, false);
      const reason = blockReason(tile);
      if (reason) {
        const safeT = Math.max(0, tHit - 1e-4);
        return { hit: true, blocked: true, x: fromX + dx * safeT, y: fromY + dy * safeT, tx, ty, tile, reason, t: tHit };
      }
    } else {
      const tHit = Math.max(0, Math.min(1, tMaxY));
      ty += stepY;
      tMaxY = (ty === endTy) ? Infinity : (tMaxY + tDeltaY);
      const tile = getTile(world, tx, ty, false);
      const reason = blockReason(tile);
      if (reason) {
        const safeT = Math.max(0, tHit - 1e-4);
        return { hit: true, blocked: true, x: fromX + dx * safeT, y: fromY + dy * safeT, tx, ty, tile, reason, t: tHit };
      }
    }
  }

  const endTile = getTile(world, endTx, endTy, false);
  const endReason = blockReason(endTile);
  if (endReason) {
    return { hit: true, blocked: true, x: fromX, y: fromY, tx: endTx, ty: endTy, tile: endTile, reason: endReason, t: 1 };
  }
  return { hit: false, blocked: false, x: toX, y: toY, tx: endTx, ty: endTy, tile: endTile, reason: null, t: 1 };
}

// 门人内务仅在迎面撞墙时小范围绕行；逐格走回原碰撞器，禁止穿殿、跨水或探路生块。
const dutyPaths = new WeakMap();
const deferredDuties = new WeakMap();
function isDutyDeferred(game,world,d,tile) {
  const entry = deferredDuties.get(d);
  return entry?.world === world && entry.cells.get(tile.x+','+tile.y) > (game.elapsed || 0);
}
function deferWildTask(game,world,d) {
  const task = d._aiTask;
  if (!task || !['mine','chop','farm','build'].includes(task.kind)) return;
  const entry = deferredDuties.get(d);
  const cells = entry?.world === world ? entry.cells : new Map();
  const now = game.elapsed || 0;
  for (const [k,expires] of cells) if (expires<=now) cells.delete(k);
  cells.set(task.tx+','+task.ty,now+12);
  deferredDuties.set(d,{world,cells});
  d._aiTask = null;
  SandboxFusion.releaseOwnerReservations(game,d.id);
}
const dutyDirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];

function findDutyPath(world, sx, sy, gx, gy) {
  // 资源、门墙和研究台本身可能不可步入。抵达相邻格后从原交互半径工作。
  const reach = isTileBlocked(world,gx,gy,false,false,false) ? 1 : 0;
  const queue = [{ x: sx, y: sy }], seen = new Set([sx + ',' + sy]);
  for (let i = 0; i < queue.length && i < 256; i++) {
    const prev = queue[i];
    for (const [dx, dy] of dutyDirs) {
      const x = prev.x + dx, y = prev.y + dy, key = x + ',' + y;
      if (seen.has(key)) continue;
      seen.add(key);
      if (isTileBlocked(world, x, y, false, false, false)) continue;
      const next = { x, y, prev };
      // 远处的田只需先绕开眼前的障碍，随后恢复直行。
      if (Math.abs(x-gx)+Math.abs(y-gy)<=reach || Math.hypot(x - gx, y - gy) < Math.hypot(sx - gx, sy - gy) - 3) {
        const path = [];
        for (let node = next; node.prev; node = node.prev) path.push(node);
        return path;
      }
      queue.push(next);
    }
  }
  return [];
}

export function stepToDuty(game, world, d, tx, ty, step) {
  const now = game.elapsed || 0, dist = Math.hypot(tx - d.x, ty - d.y);
  if (!(dist > 0) || !(step > 0)) return;
  const cell = n => Math.floor(n / TILE_SIZE);
  let route = dutyPaths.get(d);
  if (route && (route.world !== world || route.tx !== tx || route.ty !== ty)) route = null;
  if (!route?.path.length && !(route?.retryAt > now)) {
    const a = Math.min(1, (step + 12) / dist);
    if (isTileBlocked(world, cell(d.x + (tx - d.x) * a), cell(d.y + (ty - d.y) * a), false, false, false)) {
      const path = findDutyPath(world, cell(d.x), cell(d.y), cell(tx), cell(ty));
      if (!path.length && dist > TILE_SIZE * 1.5) deferWildTask(game,world,d);
      route = { world, tx, ty, path, retryAt: now + 0.5 };
      dutyPaths.set(d, route);
    }
  }
  if (route?.path.length) {
    const { x, y } = route.path.at(-1);
    const px = (x + 0.5) * TILE_SIZE, py = (y + 0.5) * TILE_SIZE;
    const left = Math.hypot(px - d.x, py - d.y);
    if (left <= TILE_SIZE * 2 && !isTileBlocked(world, x, y, false, false, false)) {
      stepToward(world, d, px, py, Math.min(step, left));
      if (left <= step + 0.01) route.path.pop();
      return;
    }
    route.path.length = 0;
  }
  stepToward(world, d, tx, ty, Math.min(step, dist));
}

function stepToward(world, ent, tx, ty, step, flying = false) {
  const ang = Math.atan2(ty - ent.y, tx - ent.x);
  moveEntity(world, ent, Math.cos(ang) * step, Math.sin(ang) * step, flying);
}

// MT-06 受限 ≤8px 连续分步碰撞位移（杜绝穿墙穿山；金丹期+ canWalkOnWater=true 踏波而行；御剑可越过山墙、水面与建筑，不能跨入虚空）
export function moveEntity(world, ent, dx, dy, flying = false, isHostile = false, canWalkOnWater = false, swordFlight = false) {
  if (!world || !ent || !Number.isFinite(ent.x) || !Number.isFinite(ent.y) ||
      !Number.isFinite(dx) || !Number.isFinite(dy)) return;
  const totalDist = Math.hypot(dx, dy);
  const steps = Math.ceil(totalDist / 8);
  if (totalDist <= 1e-6 || steps > MAX_MOVE_STEPS) return;
  if (totalDist > 0.2 && !ent.stationary && !ent.isStationary && !ent.isBuilding && !ent.speciesId) {
    ent.facingDir = CombatAnim.angleToCardinalDir(Math.atan2(dy, dx), ent.facingDir || 'south');
  }

  // 自主灵兽只能活动在已加载区块。飞行可越障，但不能越过未加载边界；骑乘时由掌门移动。
  const allowGenerate = !ent.speciesId;
  const orbitalDeck = !isHostile && world.operation?.id === 'cybertianting';
  const crossVoid = orbitalDeck && swordFlight && !ent.downed && ent.realm >= 6;
  const isMoveBlockedAt = (tx, ty) => {
    if (ent.speciesId && Ranching.blocksAnimalAt(world, ent, tx, ty)) return true;
    // 南天门能靠化神渡虚越过舰桥缺口。普通坐骑仍需走桥，落剑仍须实地。
    if (orbitalDeck && (flying || crossVoid) && getTile(world,tx,ty,false)?.ground==='void_space') return !crossVoid;
    if (!isTileBlocked(world, tx, ty, flying, isHostile, allowGenerate)) return false;
    if ((canWalkOnWater || swordFlight) && !flying && !isHostile) {
      const t = getTile(world, tx, ty, false);
      if (!t || t.ground === 'void_space') {
        return true;
      }
      // v6.0.0 金丹御剑穿山越海 / 化神肉身渡虚：真正自由飞越一切山岩、江河、熔岩与城墙殿宇！
      if (swordFlight) {
        return false;
      }
      if (hasMountainRock(t) || t.ground === 'ruin_wall' || t.megaFootprint) {
        return true;
      }
      if (t.ground === 'water' && !t.building) {
        return false;
      }
    }
    return true;
  };

  let stepX = dx / steps;
  let stepY = dy / steps;
  const maxX = world.isInfinite ? Infinity : (world.width - 1) * TILE_SIZE;
  const maxY = world.isInfinite ? Infinity : (world.height - 1) * TILE_SIZE;

  for (let s = 0; s < steps; s++) {
    if (stepX !== 0) {
      const nx = world.isInfinite ? (ent.x + stepX) : Math.max(16, Math.min(maxX, ent.x + stepX));
      if (!isMoveBlockedAt(Math.floor(nx / TILE_SIZE), Math.floor(ent.y / TILE_SIZE))) {
        ent.x = nx;
      } else {
        stepX = 0;
      }
    }
    if (stepY !== 0) {
      const ny = world.isInfinite ? (ent.y + stepY) : Math.max(16, Math.min(maxY, ent.y + stepY));
      if (!isMoveBlockedAt(Math.floor(ent.x / TILE_SIZE), Math.floor(ny / TILE_SIZE))) {
        ent.y = ny;
      } else {
        stepY = 0;
      }
    }
    if (stepX === 0 && stepY === 0) break;
  }
}
