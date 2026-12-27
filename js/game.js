import * as Kitchen from './kitchen.js';
import { containSiegeCamera } from './vergeArt.js';
import { queueFieldText, receiveNotice, stepReceipts } from './fieldSignals.js';
import { connectFrontier, sitePrompt } from './frontierSites.js';
import { nearbyTrial, operateTrial } from './cavernTrials.js';
// 灵枢纪元：万象宗门 — 主游戏引擎入口与输入/存档/状态循环
import {
  TILE_SIZE, DEFAULT_CAMERA_ZOOM, ITEMS, CROPS, BUILDINGS, EQUIPMENT, WEATHERS, REALMS,
  INITIAL_SETTLEMENTS, BEAST_SPECIES, TUTORIAL_CHAPTERS,
  ARTISAN_MACHINE_RULES, GEODE_LOOT_TABLES, PASTORAL_DISH_BUFFS
} from './config.js';
import * as Config from './config.js';
import { PixelSpriteBank } from './sprites.js';
import { createMountainScroll } from './mountainScroll.js';
import { SoundEngine } from './audio.js';
import { PixelRenderer } from './renderer.js';
import { createSurfaceWorld, createCavernWorld, createSiegeWorld, getBiomeName } from './world.js';
import * as World from './world.js';
import { getAssemblerRecipe } from './factory.js';
import * as Factory from './factory.js';
import {
  createDisciple, createBeast, createEnemy, spawnInitialEcosystem, updatePlayer,
  updateDisciples, updateBeasts, updateCombatAndEnemies, playerAttack,
  playerQiDash, fireTranqDart, harvestCropTile, mineResourceTile,
  lootRuinTile, requestBeastFeeding
} from './entities.js';
import * as Entities from './entities.js';
import {
  initMarketPrices, updateWorldTimeAndEconomy,
  ALL_UNLOCK_KEYS, isSystemUnlocked, getUnlockChapterForKey, evaluateTutorial,
  getCompanionBondDialogue, openCompanionBondDialogue
} from './strategy.js';
import * as Strategy from './strategy.js';
import { ensureCosmicState, sanitizeCosmicState, recordCosmicManualVictory } from './cosmos.js';
import {
  startSpaceBattle, updateSpaceBattle, renderSpaceBattle,
  handleSpaceBattleKeyDown, handleSpaceBattleMouse, endSpaceBattle, isSpaceBattleActive
} from './spacebattle.js';
import * as SpaceBattle from './spacebattle.js';
import * as Realm from './realm.js';
import * as Factions from './factions.js';
import * as Formation from './formation.js';
import * as Kinship from './kinship.js';
import * as Blueprints from './blueprints.js';
import * as Ecology from './ecology.js';
import * as Resonance from './resonance.js';
import * as PassSiege from './passSiege.js';
import * as Traditions from './traditions.js';
import * as TerrainOps from './terrainOps.js';
import * as Megastructures from './megastructures.js';
import * as OrbitalDescent from './orbitalDescent.js';
import * as RaidDirector from './raidDirector.js';
import * as Anatomy from './anatomy.js';
import * as ScavengeMod from './scavengeMod.js';
import * as Vehicles from './vehicles.js';
import * as Multiplayer from './multiplayer.js';
import * as NetAuthority from './netAuthority.js';
import * as Expeditions from './expeditions.js';
import * as RealmPowers from './realmPowers.js';
import * as EnemyAI from './enemyAI.js';
import * as Farming from './farming.js';
import * as ArtisanMachines from './artisanMachines.js';
import * as FarmEconomy from './farmEconomy.js';
import * as ColonyZones from './colonyZones.js';
import * as SandboxFusion from './sandboxFusion.js';
import * as Ranching from './ranching.js';
import * as BossPatterns from './bossPatterns.js';
import * as DwarfFortress from './dwarfFortress.js';
import * as LivingWorld from './livingWorld.js';
import * as ColonySim from './colonySim.js';
import * as ResearchSystem from './researchSystem.js';
import * as WorldDepthAndAi from './worldDepthAndAi.js';
import * as CoreOverhaul from './coreOverhaul.js';
import {
  playOpeningPrologue, openPrologueReplay, isPrologueActive, skipOpeningPrologue,
  OPENING_SCENARIOS, STORYTELLERS, DIFFICULTY_PRESETS, LANDING_SITES,
  rollPartyForScenario, rollStartingPet, buildOpeningChronicleNotice,
} from './intro.js';
import { findNearestLandmark, getLandmarkPromptLabel, interactLandmark, evaluateUltimateQuest, generateWorldLandmarks } from './landmarks.js';
import { openNpcDialogue, getPortraitKeyForDisciple, normalizeAppearance } from './portraits.js';
import * as Portraits from './portraits.js';
import * as CharAppearance from './characterAppearance.js';
import { LocalLLMOracle } from './llm.js';
import { UIManager } from './ui.js';
import { ColonyHudController } from './colonyHud.js';
import { getUiIconHtml } from './uiIcons.js';
import { TacticalBar, setTacticalIconProvider } from './tacticalBar.js';
import * as SiegeOrders from './siegeOrders.js';
import * as SiegeCampaign from './siegeCampaign.js';
import * as SiegeView from './siegeView.js';
import * as Armory from './armory.js';
import { createEventBus, STANDARD_GAME_EVENTS } from './eventBus.js';
import * as CoreRegistry from './coreRegistry.js';
import * as SaveMigrator from './saveMigrator.js';

const MAX_SCHEMA_VERSION = 5;
const MAX_VALID_SAVE_TS_MS = Date.UTC(9999, 0, 1);
const MAX_VALID_SAVE_REV = Number.MAX_SAFE_INTEGER - 1;
const MAX_LEGACY_GRID_DIM = 128;
const SAVE_SLOTS = ['autosave', 'slot1', 'slot2', 'slot3', 'slot4', 'slot5'];

export const KEYBIND_DEFS = Object.freeze([
  Object.freeze({ action: 'moveUp',       canonical: 'KeyW',  defaultCode: 'KeyW',  label: '向上移动',         group: '基础移动与身法' }),
  Object.freeze({ action: 'moveDown',     canonical: 'KeyS',  defaultCode: 'KeyS',  label: '向下移动',         group: '基础移动与身法' }),
  Object.freeze({ action: 'moveLeft',     canonical: 'KeyA',  defaultCode: 'KeyA',  label: '向左移动',         group: '基础移动与身法' }),
  Object.freeze({ action: 'moveRight',    canonical: 'KeyD',  defaultCode: 'KeyD',  label: '向右移动',         group: '基础移动与身法' }),
  Object.freeze({ action: 'dash',         canonical: 'Space', defaultCode: 'Space', label: '闪避翻滚 / 收杆',  group: '基础移动与身法' }),
  Object.freeze({ action: 'radial',       canonical: 'KeyQ',  defaultCode: 'KeyQ',  label: '快捷轮盘 / 绝技',  group: '基础移动与身法' }),
  Object.freeze({ action: 'interact',     canonical: 'KeyF',  defaultCode: 'KeyF',  label: '万象交互',         group: '战斗与交互' }),
  Object.freeze({ action: 'mountSkill',   canonical: 'KeyR',  defaultCode: 'KeyR',  label: '境界神通 / 坐骑',  group: '战斗与交互' }),
  Object.freeze({ action: 'rotateBuild',  canonical: 'KeyT',  defaultCode: 'KeyT',  label: '旋转建筑 / 蓝图',  group: '战斗与交互' }),
  Object.freeze({ action: 'tacticalMode', canonical: 'Tab',   defaultCode: 'Tab',   label: '亲身 / 统筹切换',  group: '战斗与交互' }),
  Object.freeze({ action: 'inventory',    canonical: 'KeyE',  defaultCode: 'KeyE',  label: '宗门卷轴 / 背包',  group: '界面与卷轴' }),
  Object.freeze({ action: 'profile',      canonical: 'KeyU',  defaultCode: 'KeyU',  label: '掌门角色属性',     group: '界面与卷轴' }),
  Object.freeze({ action: 'craft',        canonical: 'KeyI',  defaultCode: 'KeyI',  label: '锻造与炼丹',       group: '界面与卷轴' }),
  Object.freeze({ action: 'build',        canonical: 'KeyB',  defaultCode: 'KeyB',  label: '宗门营造抽屉',     group: '界面与卷轴' }),
  Object.freeze({ action: 'colony',       canonical: 'KeyP',  defaultCode: 'KeyP',  label: '门人军团面板',     group: '界面与卷轴' }),
  Object.freeze({ action: 'tech',         canonical: 'KeyK',  defaultCode: 'KeyK',  label: '科技与修为演化',   group: '界面与卷轴' }),
  Object.freeze({ action: 'worldmap',     canonical: 'KeyM',  defaultCode: 'KeyM',  label: '九州舆图与星图',   group: '界面与卷轴' }),
  Object.freeze({ action: 'market',       canonical: 'KeyV',  defaultCode: 'KeyV',  label: '青云灵市 / 御剑',  group: '界面与卷轴' }),
  Object.freeze({ action: 'codex',        canonical: 'KeyH',  defaultCode: 'KeyH',  label: '查阅万象录',       group: '界面与卷轴' }),
  Object.freeze({ action: 'settings',     canonical: 'KeyG',  defaultCode: 'KeyG',  label: '系统与键位设置',   group: '界面与卷轴' }),
]);

const KEYBIND_ACTION_ALIASES = Object.freeze({
  dodge: 'dash',
  wheel: 'radial',
  scroll: 'inventory',
  character: 'profile',
});

const KEYBIND_RESERVED_CODES = new Set([
  'Escape', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12',
  'MetaLeft', 'MetaRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight',
  'CapsLock', 'NumLock', 'ScrollLock', 'ContextMenu', 'PrintScreen', 'Pause',
]);

const VALID_FACING_DIRS = new Set(['south', 'east', 'north', 'west']);
const LINEAGE_ID_LIST = Object.freeze([
  'human', 'fox_yaoxiu', 'tiger_yaoxiu', 'dragon_born',
  'lingyu', 'xuanjia', 'juxiong', 'jiou',
]);

function normalizeLineageAlias(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.toLowerCase() === 'terran_cultivator' ? 'human' : s;
}

function cloneSanitizedAppearance(rawApp, fallbackName = '', fallbackLineage = null) {
  if (!rawApp || typeof rawApp !== 'object') return null;
  const normFallback = normalizeLineageAlias(fallbackLineage);
  if (Number.isInteger(rawApp.hairIdx)) {
    const normalized = typeof CharAppearance.normalizeAppearance === 'function'
      ? CharAppearance.normalizeAppearance(rawApp)
      : { ...rawApp };
    const copy = { ...normalized };
    const normCopyLin = normalizeLineageAlias(copy.lineage);
    const rawIdx = Number.isInteger(copy.lineageIdx)
      ? copy.lineageIdx
      : (normCopyLin ? LINEAGE_ID_LIST.indexOf(normCopyLin)
        : (normFallback ? LINEAGE_ID_LIST.indexOf(normFallback) : 0));
    const safeIdx = rawIdx >= 0 && rawIdx < LINEAGE_ID_LIST.length ? rawIdx : 0;
    copy.lineageIdx = safeIdx;
    copy.lineage = LINEAGE_ID_LIST[safeIdx];
    return copy;
  }
  const merged = (normFallback && !rawApp.lineage)
    ? { ...rawApp, lineage: normFallback }
    : (typeof rawApp.lineage === 'string' && rawApp.lineage.trim().toLowerCase() === 'terran_cultivator'
      ? { ...rawApp, lineage: 'human' }
      : rawApp);
  return normalizeAppearance(merged, fallbackName);
}

export function formatKeyCodeLabel(code) {
  const c = String(code || '').trim();
  if (!c) return '-';
  if (/^Key([A-Z])$/.test(c)) return c.slice(3);
  if (/^Digit([0-9])$/.test(c)) return c.slice(5);
  if (/^Numpad([0-9])$/.test(c)) return `Num${c.slice(6)}`;
  const map = {
    Space: 'Space', Tab: 'Tab', Enter: 'Enter', Backspace: 'Bksp',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
    ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift',
    Backquote: '`', Minus: '-', Equal: '=',
    BracketLeft: '[', BracketRight: ']', Backslash: '\\',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  };
  return map[c] || c;
}
const CHARGE_SWORD_WAVE_WEAPONS = new Set([
  'wood_sword',
  'steel_sword',
  'flame_blade',
  'flying_sword',
  'quantum_saber',
]);

function clearBattleOrders(unit) {
  SiegeOrders.clearUnitOrders(unit);
  unit.tacticalOrder = null;
  unit._draftTargetRef = null;
  unit.draftTargetRef = null;
  unit.target = null;
}

// 入场快照只保存返程信息。存档在副本上复用同一恢复逻辑，不回滚伤亡、领装或耗弹。
function restoreSiegeUnit(unit, home) {
  unit.x = home.x;
  unit.y = home.y;
  unit.layer = home.layer;
  unit.selected = false;
  unit.state = home.state;
  clearBattleOrders(unit);
  unit.drafted = !!home.drafted && unit.hp > 0 && !unit.dead;
  if (unit.drafted && home.draftOrder) unit.draftOrder = { ...home.draftOrder };
  delete unit.preX;
  delete unit.preY;
  delete unit._siegeDeployed;
  return unit;
}

function siegeSpawnSlots(world) {
  // 西岸按每列九格展开，先填中间九行，再使用上下翼。跳过掌门、障碍和浮空图的虚空。
  const slots = [];
  const rows = Array.from({ length: world.height }, (_, y) => y)
    .sort((a, b) => Math.abs(a - world.spawnY) - Math.abs(b - world.spawnY));
  const columns = Array.from({ length: 14 }, (_, i) => i + 2)
    .sort((a, b) => Math.abs(a - world.spawnX + 1) - Math.abs(b - world.spawnX + 1));
  for (let start = 0; start < rows.length; start += 9) {
    for (const tx of columns) {
      for (const ty of rows.slice(start, start + 9)) {
        if (tx === world.spawnX && ty === world.spawnY) continue;
        if (World.isTileBlocked(world, tx, ty, false, false, false)) continue;
        slots.push({ x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE });
      }
    }
  }
  return slots;
}

export class LingShuGame {
  constructor() {
    this.events = createEventBus({ name: 'LingShuGame' });
    CoreRegistry.bindAppearanceCatalog(null, Portraits);
    Ranching.ensureRanchState(this);
    DwarfFortress.ensureFortressState(this);
    CoreOverhaul.ensureCoreOverhaulState(this);
    this.canvas = document.getElementById('gameCanvas');
    this.gpuCanvas = document.getElementById('gpuCanvas');
    this.minimapCanvas = document.getElementById('minimapCanvas');
    this.minimapCanvas?.addEventListener('click', (e) => {
      if (!this.running || !this._minimapView) return;
      const rect = this.minimapCanvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;
      const mv = this._minimapView;
      const tx = mv.startTx + rx * mv.spanW;
      const ty = mv.startTy + ry * mv.spanH;
      if (this.controlMode !== 'colony') this.controlMode = 'colony';
      this.camera.x = tx * TILE_SIZE;
      this.camera.y = ty * TILE_SIZE;
      this.audio?.play?.('click');
      this.ui?.updateHud?.();
    });
    this.sprites = new PixelSpriteBank();
    this.audio = new SoundEngine();
    this.renderer = new PixelRenderer(this.canvas, this.minimapCanvas, this.sprites);
    this.oracle = new LocalLLMOracle();
    this.logisticsOverlay = false;
    this.keys = {};
    this._heldPhysicalKeys = new Map();
    this.keybinds = {};
    this._physicalToCanonical = new Map();
    this._managedCanonicalSet = new Set(KEYBIND_DEFS.map(d => d.canonical));
    this._loadKeybinds();
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, down: false };
    this.hoverTile = null;
    this.boxSelect = null;
    this.camera = { x: 0, y: 0, zoom: DEFAULT_CAMERA_ZOOM };

    this.colonyHud = new ColonyHudController(this, {
      resolveIcon: getUiIconHtml,
      bindKeys: false,
      issueOrder: (game, payload) => {
        const unitIds = payload.unitIds || this._commandUnits().map(d => d.id);
        if (!unitIds.length) return { ok: false, reason: 'no_eligible_units' };
        return SiegeOrders.issueOrder(game, { ...payload, unitIds });
      },
    });
    this.ui = new UIManager(this);
    this.ui.colonyHud = this.colonyHud;
    setTacticalIconProvider(getUiIconHtml);
    this.tacticalBar = new TacticalBar(this);

    this.running = false;
    this.speed = 1;
    this._devTimeScale = 1.0;
    this._devStepFrames = 0;
    this._devOverlays = Object.create(null);
    this._devOneHitKill = false;
    this._devInfiniteQiAmmo = false;
    this._devFreeBuild = false;
    this._devAltTeleport = false;
    this._devBrush = null;
    this._devBrushDragging = false;
    this._devBrushLastTileKey = null;
    this.elapsed = 0;
    this.hudTick = 0;
    this.screenShake = 0;
    this._loopErrorState = { lastSig: null, consecutiveCount: 0, suspended: false, lastDiagnostic: null };
    this._autosaveSuspended = false;
    this._loopRecoveryEl = null;
    this.activeZoneTool = null;
    this.activeZoneCropId = 'rice';
    this.zoneDrag = null;
    this.activeOrderTool = null;
    this.orderDrag = null;
    this.farm = null;
    this.farmEconomy = null;
    this.colony = null;
    this.sandboxFusion = null;
    this.damageVignette = 0;
    this.hitstopTimer = 0;
    this.hitStopTimer = 0;
    this.fallingTrees = [];
    this.swordDrawFlash = 0;
    this._leftChargeArmed = false;
    this._gpuInitDone = false;
    this._gpuInitPromise = null;
    this._perfTelemetry = {
      fps: 60,
      frameMs: 16.6,
      renderMs: 0,
      maxRafMs: 0,
      lastNow: 0,
      lastUiAt: 0,
    };
    this._footstepTimer = 0;
    this._prevPlayerPos = null;
    this.bossesDefeated = {};
    this.factionUpgrades = {};
    this.dailyCommissions = null;
    this._escortContract = null;
    this.equipAffixes = {};
    this.festivalClaimed = {};
    this.festivalWishClaimed = {};
    this.festivalActive = null;
    this.festivalBuff = null;
    this.festivalBlessingDay = 0;
    this.festivalReforgeLuck = 0;
    this.sectChronicle = [];
    if (this.ui) {
      this.ui._logBuffer = [];
      this.ui.discipleReplies = {};
    }
    this.skyLanterns = [];
    this.telegraphs = [];
    this.fishingMini = null;
    this._fishingSpaceGuardUntil = 0;
    this._lastSimLayer = 'surface';
    this.bestiaryKills = {};
    this.loadoutPresets = [null, null, null];
    this.favoriteRecipes = [];
    this.realmBestDepth = 0;
    this.overclockTimer = 0;
    this.overclockCooldown = 0;
    this.overclockHeatTimer = 0;
    this.visitingCaravan = null;
    this._cosmicTradeTreaty = null;
    this.tradeTreaties = {};
    this._nextCaravanDay = 0;
    this._lastCaravanDay = 0;
    this._oathResonanceReady = false;
    this._oathResonanceTimer = 0;
    this._oathResonanceNames = [];
    this.sectMemories = [];
    this.bloodMoonWave = null;
    this.sectFengshui = null;
    this.sectFormation = null;
    this.powerPriority = 'industry';
    this.factionMatrix = null;
    this.allyDebts = {};
    this.factionEnvoy = null;
    this.activeEnvoy = null;
    this._factionDiploMeta = null;
    this.sectKinship = null;
    this.sectLives = null;
    this.kitchen = null;
    this.sectMasterworks = [];
    this.customBlueprints = [];
    this.factoryAnalytics = null;
    this.ecology = null;
    this.passSiege = null;
    this.sectTraditions = null;
    this.megastructures = null;
    this.orbitalDescent = null;
    this.raidDirector = null;
    this.anatomy = null;
    this.scavengeMod = null;
    this.vehicles = null;
    this.expeditions = null;
    this.pendingLetters = [];
    this.comboStreak = { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
    this.riftPortalPos = null;
    this._gunnerVehiclePeer = null;
    this._gunnerFireCd = 0;
    this._qHoldState = { down: false, timer: null, wheelOpened: false, token: 0 };
    this._resetSwordCharge?.();
    this.fallingTrees = [];
    this.swordDrawFlash = 0;
    this.soundWaves = [];
    this.activeEdictSelection = null;
    this.activeMegaSelection = null;
    this._terrainOps = TerrainOps;
    this.emitSoundWave = (x, y, radius, source = 'unknown', opts = null) =>
      ScavengeMod.emitSoundWave?.(this, x, y, radius, source, opts);
    this.notifyTileMutation = (tx, ty, tile, layerOrOpts = null) => {
      const opts = typeof layerOrOpts === 'string'
        ? { layer: layerOrOpts }
        : (layerOrOpts && typeof layerOrOpts === 'object' ? layerOrOpts : undefined);
      return Multiplayer.broadcastTileMutation?.(this, tx, ty, tile, opts);
    };
    try { PassSiege.bindPassSiegeModules?.({ ecology: Ecology, traditions: Traditions }); } catch (_) {}
    try {
      RaidDirector.bindRaidDirectorModules?.({
        orbitalDescent: OrbitalDescent,
        megastructures: Megastructures,
        terrainOps: TerrainOps,
        scavengeMod: ScavengeMod,
        anatomy: Anatomy,
      });
    } catch (_) {}
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this.ngPlus = null;
    this._wasInSecretRealm = false;
    this.a11y = this._loadA11yFromStorage();
    this._gpState = { connected: false, name: '', prevButtons: [], stickKeys: new Set() };
    this._lastWeatherAmbience = null;
    this._lastAudioMood = null;
    this._lastBossPhase = 1;
    this._allyDeployedWaves = {};
    this._settledDroneDeliveries = new Set();
    this._lastAutoSaveDay = 1;
    this._saving = false;
    this._pendingSave = null;
    this._pendingSavesBySlot = new Map();
    this._inFlightSaveAborts = new Map();
    this._saveSessionId = 1;
    this._sessionGen = 1;
    this._loadRequestSeq = 0;
    this._loadingSave = false;
    this._loadingSaveDepth = 0;
    this._isCoopIsolatedWorld = false;
    this._inCoopIsolatedWorld = false;
    this._coopWorldSeed = null;
    this._coopRoomCode = null;
    this._coopWorldId = null;
    this.humbleStart = false;
    this._onEnemyDamagedForCoop = (en, dealt, layer, meta = null) => {
      let effectiveDealt = Number(dealt) || 0;
      if (this._devOneHitKill && meta?.fromPlayer && en && Number(en.hp) > 0 && !this.multiplayer?._applyingRemote) {
        const remHp = Math.max(0, Number(en.hp) || 0);
        en.shieldHp = 0;
        en.enemyShield = 0;
        en.hp = 0;
        effectiveDealt = Math.max(effectiveDealt + remHp, 999999);
      }
      if (!this.multiplayer?.connected || this.multiplayer?._applyingRemote) return;
      if (!en || !(effectiveDealt > 0)) return;
      const eid = (typeof en.netId === 'string' && en.netId) ? en.netId : en.id;
      if (!eid) return;
      Multiplayer.broadcastAction?.(this, 'enemy_hit', {
        enemyId: eid,
        netId: eid,
        dmg: Math.max(1, Math.round(effectiveDealt)),
        killed: Boolean(meta?.killed) || Number(en.hp || 0) <= 0,
        isCrit: !!meta?.isCrit,
        layer: layer || this.activeLayer || 'surface',
        x: Math.round(Number(en.x || 0)),
        y: Math.round(Number(en.y || 0)),
      });
    };
    this._onPlayerDownedForCoop = (downed = true, downedTimer = 25) => {
      if (!this.multiplayer?.connected) return;
      Multiplayer.broadcastPlayerDowned?.(this, downed, downedTimer);
    };
    this._onPlayerRevivedForCoop = () => {
      this.ui?.updateHud?.();
    };
    this.onCoopVehicleGunnerJoin = (vehId, peerId, gunnerName) => {
      Vehicles.joinVehicleAsGunner?.(this, vehId, peerId, gunnerName);
      this.ui?.updateHud?.();
    };
    this.onCoopVehicleGunnerLeave = (vehId, peerId) => {
      Vehicles.leaveVehicleAsGunner?.(this, vehId, peerId);
      this.ui?.updateHud?.();
    };
    this.onCoopVehicleGunnerFire = (vehId, angle, peerId, payload = null) => {
      Vehicles.fireVehicleGunnerShot?.(this, vehId, angle, peerId, { remote: true, senderPeerId: peerId, payload });
    };
    this.onCoopRiftInvite = (invite) => {
      const from = invite?.fromName || invite?.hostName || '仙友';
      this.toast(`[秘境邀约] 【${from}】邀请共闯上古秘境！按住 [Q] 选「刷秘境」或靠近北侧传送阵按 [F] 立即同游！`, 'good');
      this.ui?.updateHud?.();
    };
    this.activeSaveSlot = 'autosave';
    this._latestSaveSlot = 'autosave';
    this._isStaticHost = false;
    this._slotCommittedSession = Object.create(null);
    this._slotOpGen = Object.create(null);
    this._lastSaveTsMs = 0;
    this._lastSaveRev = 0;
    this._pendingA11yCommitRef = null;
    this.merchants = [];
    this.powerLinks = [];
    this.afterimages = [];
    this._afterimagesDecayedByLoop = true;
    this.lootDrops = [];
    this.starterCrates = [];
    this.ownedWeapons = ['wood_sword'];
    this.logisticsDrones = [];
    this.factoryThroughput = { itemsPerMin: 0, activeMachines: 0, droneCount: 0 };
    this.previewGame = null;
    this._didUrlAutoJoin = false;
    this.openPrologueReplay = () => openPrologueReplay(this, null);
    this._coopSaveIsolated = false;
    this.isHost = true;
    this._suppressGuestIndependentSpawns = false;
    try { Multiplayer.initMultiplayer(this); } catch (_) {}
    try { NetAuthority.initNetAuthority(this); } catch (_) {}

    this.controlMode = 'rpg'; // 'rpg' | 'colony'
    this.activeLayer = 'surface'; // 'surface' | 'cavern' | 'siege'
    this.buildSelection = null;
    this.buildDir = 1; // 0:N 1:E 2:S 3:W
    this.squadOrder = 'follow';
    this.currentBiomeName = '灵竹青原';

    // 渐进式新手引导与系统解锁状态
    this.tutorialDone = true;
    this.tutorialStep = 0;
    this.unlockedSystems = [...ALL_UNLOCK_KEYS];
    this.tutorialProgress = { step: 0, id: 'ch1_farm', cur: 0, target: 3, done: true };

    this.fishing = { active: false, pos: 0, dir: 1, zoneStart: 35, zoneWidth: 26 };

    this._initBackpack(false);
    this.colonyHud.mount();
    this.tacticalBar.mount();
    // 在按钮自身的点击处理之前取最新框选，避免向未选中的后方部队下令。
    this.tacticalBar.barEl?.addEventListener('click', e => {
      if (!this._syncTacticalSelection()) e.stopPropagation();
    }, true);
    this._bindInputs();
    this.ui?.refreshKeybindDisplays?.();
    this.applyA11ySettings();
    this._initGpuRenderer();
    this._checkExistingSave();
    this._setupTitleArt();
    this._initTitlePreview();
    this._tryUrlAutoJoin();

    // 启动标题背景实时像素世界预览动画
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  get hasBlockingModal() {
    return !!this.ui?.currentModal && (this.ui.currentModal !== 'build' || this.ui.currentTab === 'mega');
  }

  get paused() {
    return !this.running || this.speed === 0 || this.hasBlockingModal || !!this.ui?.isRiftBlessingPickerOpen?.() || !!this.activeEvent || !!this.npcDialogueOpen;
  }

  get _inTitleScreen() {
    return !this.running;
  }

  _loadSavedCoopAppearance() {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage?.getItem('lingshu_coop_appearance');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  _extractPlayerProfileForCoop() {
    const p = this.player;
    const base = (this._playerProfile && typeof this._playerProfile === 'object') ? { ...this._playerProfile } : {};
    if (p && typeof p === 'object') {
      if (p.appearance && typeof p.appearance === 'object') base.appearance = { ...p.appearance };
      if (p.gender) base.gender = p.gender;
      if (Number.isFinite(Number(p.appearanceSeed))) base.appearanceSeed = Math.floor(Number(p.appearanceSeed));
      if (Number.isFinite(Number(p.age))) base.age = Math.round(Number(p.age));
      if (p.childhood) base.childhood = p.childhood;
      if (p.childhoodId) base.childhoodId = p.childhoodId;
      if (p.adulthood) base.adulthood = p.adulthood;
      if (p.adulthoodId) base.adulthoodId = p.adulthoodId;
      if (p.bio) base.bio = p.bio;
      if (p.facingDir) base.facingDir = p.facingDir;
      if (p.skills && typeof p.skills === 'object') base.skills = { ...p.skills };
      if (p.passions && typeof p.passions === 'object') base.passions = { ...p.passions };
      if (Array.isArray(p.traits) && p.traits.length > 0) base.traits = [...p.traits];
    }
    return Object.keys(base).length > 0 ? base : null;
  }

  exitCoopWorld(mp = null) {
    const stashed = mp?._stashedSoloState || this.multiplayer?._stashedSoloState || null;
    let restored = false;
    if (stashed?.props) {
      try {
        this._restoreRuntimeRollbackSnapshot(stashed);
        restored = true;
      } catch (err) {
        console.error('[LingShu exitCoopWorld rollback error]', err);
      }
    }
    if (restored) {
      if (mp) mp._stashedSoloState = null;
      if (this.multiplayer) this.multiplayer._stashedSoloState = null;
      this._coopSaveIsolated = false;
    } else if (stashed || this._isCoopIsolatedWorld || this._inCoopIsolatedWorld) {
      this._coopSaveIsolated = true;
    }
    this._isCoopIsolatedWorld = false;
    this._inCoopIsolatedWorld = false;
    this._suppressGuestIndependentSpawns = false;
    this.isHost = true;
    this._coopWorldSeed = null;
    this._coopRoomCode = null;
    this._coopWorldId = null;
    this._coopMpSessionGen = null;
    this.syncBackpack?.();
    this.ui?.renderHotbar?.();
    this.ui?.updateHud?.();
    return { ok: !stashed || restored, restored };
  }

  initCoopWorldFromHost(worldMeta = {}, mp = null) {
    return this.reconcileCoopWorldFromHost(worldMeta, mp);
  }

  reconcileCoopWorldFromHost(worldMeta = {}, mp = null) {
    if (!worldMeta || typeof worldMeta !== 'object') return { ok: false, reason: 'invalid_meta' };
    if (this.multiplayer?.isHost && !worldMeta._force) return { ok: false, reason: 'is_host' };
    const rawSeed = worldMeta.worldSeed ?? worldMeta.seed;
    const numSeed = Number(rawSeed);
    if (!Number.isFinite(numSeed)) return { ok: false, reason: 'invalid_seed' };
    const targetSeed = Math.round(numSeed);
    const curSeed = Number(this.worlds?.surface?.seed);
    const targetRoom = String(worldMeta.roomCode || mp?.roomCode || this.multiplayer?.roomCode || '').trim().toUpperCase();
    const targetWorldId = String(worldMeta.worldId || (targetRoom ? `${targetRoom}:${targetSeed}` : `seed:${targetSeed}`));
    const targetMpGen = Number(mp?._sessionGen ?? this.multiplayer?._sessionGen ?? 0);
    const hasExplicitHumble = worldMeta.humbleStart !== undefined || worldMeta.guided !== undefined;
    const hostHumble = hasExplicitHumble ? Boolean(worldMeta.humbleStart ?? worldMeta.guided) : false;
    const hostSect = (typeof worldMeta.sectName === 'string' && worldMeta.sectName.trim())
      ? worldMeta.sectName.trim().slice(0, 24)
      : (this.sectName || '万象联机宗');
    // P1-17：按 roomCode + worldSeed + _mpSessionGen + humbleStart 严格判定重建——即使新房 B 与旧房 A 种子相同也必须重建全新洁净世界，绝不复用旧房建筑！
    const roomChanged = Boolean(targetRoom && this._coopRoomCode !== targetRoom);
    const worldIdChanged = Boolean(this._coopWorldId && this._coopWorldId !== targetWorldId);
    const mpGenChanged = Boolean(targetMpGen > 0 && this._coopMpSessionGen && this._coopMpSessionGen !== targetMpGen);
    const humbleChanged = hasExplicitHumble && Boolean(this.worlds?.surface?.humbleStart) !== hostHumble;
    const needRebuild = !this.running
      || !this.worlds?.surface
      || !this._isCoopIsolatedWorld
      || curSeed !== targetSeed
      || roomChanged
      || worldIdChanged
      || mpGenChanged
      || humbleChanged;

    const targetMp = mp || this.multiplayer;
    if (needRebuild) {
      // 若玩家正从单人档跳入联机房，先完整暂存单人运行态以便退房后无损恢复
      if (this.running && !this._coopSaveIsolated && targetMp && !targetMp._stashedSoloState) {
        try {
          targetMp._stashedSoloState = this._captureRuntimeRollbackSnapshot?.() || null;
        } catch (_) {}
      }
      const nick = this.player?.name || targetMp?.nickname || '御剑仙友';
      const preservedAppearance = (this.player?.appearance && typeof this.player.appearance === 'object')
        ? { ...this.player.appearance }
        : this._loadSavedCoopAppearance();
      const preservedProfile = this._extractPlayerProfileForCoop();
      this.startNewGame({
        sectName: hostSect,
        playerName: nick,
        origin: this.chosenOrigin || 'cultivator',
        guided: hostHumble,
        skipPrologue: true,
        keepMultiplayer: true,
        isCoopIsolatedWorld: true,
        seed: targetSeed,
        ...(preservedAppearance ? { playerAppearance: preservedAppearance } : {}),
        ...(preservedProfile ? { playerProfile: preservedProfile } : {}),
      });
    } else {
      this._isCoopIsolatedWorld = true;
      this._inCoopIsolatedWorld = true;
      this._coopWorldSeed = targetSeed;
    }
    this._coopSaveIsolated = true;
    this.isHost = false;
    this._suppressGuestIndependentSpawns = true;
    this._coopRoomCode = targetRoom || null;
    this._coopWorldId = targetWorldId;
    this._coopMpSessionGen = targetMpGen > 0 ? targetMpGen : null;
    this.humbleStart = Boolean(this.worlds?.surface?.humbleStart);

    if (Number.isFinite(Number(worldMeta.day)) && Number(worldMeta.day) >= 1) {
      this.day = Math.floor(Number(worldMeta.day));
      this._lastAutoSaveDay = this.day;
    }
    if (Number.isFinite(Number(worldMeta.seasonIdx))) {
      this.seasonIdx = Math.max(0, Math.min(3, Math.floor(Number(worldMeta.seasonIdx))));
    }
    if (Number.isFinite(Number(worldMeta.timeOfDay))) {
      this.timeOfDay = Math.max(0, Math.min(24, Number(worldMeta.timeOfDay)));
    }
    if (Number.isFinite(Number(worldMeta.era))) {
      this.era = Math.max(0, Math.min(20, Math.floor(Number(worldMeta.era))));
    }
    if (typeof worldMeta.weather === 'string') {
      const wObj = WEATHERS.find((w) => w && w.id === worldMeta.weather);
      if (wObj) this.weather = wObj;
    }
    this.sectName = hostSect;
    if (needRebuild && this.player && this.worlds?.surface) {
      const sx = Number.isFinite(Number(worldMeta.spawnX)) ? Math.round(Number(worldMeta.spawnX)) : (this.worlds.surface.spawnX ?? 44);
      const sy = Number.isFinite(Number(worldMeta.spawnY)) ? Math.round(Number(worldMeta.spawnY)) : (this.worlds.surface.spawnY ?? 44);
      this.player.x = sx * TILE_SIZE + 16;
      this.player.y = sy * TILE_SIZE + 16;
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.toast(`[联机] 已按房主灵域种子 (#${targetSeed}) 初始化隔离联机世界（单人存档完全受保护）！`, 'good');
    }
    this.ui?.updateHud?.();
    return { ok: true, rebuilt: needRebuild, seed: targetSeed, isolated: true };
  }

  syncCoopHostWorld(worldMeta = {}) {
    return this.reconcileCoopWorldFromHost(worldMeta);
  }

  _tryUrlAutoJoin() {
    if (this._didUrlAutoJoin || typeof window === 'undefined') return false;
    try {
      const qs = new URLSearchParams(window.location?.search || '');
      const rawRoom = (qs.get('room') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!/^[A-Z0-9]{3,12}$/.test(rawRoom)) return false;
      this._didUrlAutoJoin = true;
      const savedNick = (qs.get('nick') || localStorage.getItem('lingshu_coop_nick') || '御剑仙友').trim().slice(0, 12) || '御剑仙友';
      const savedAp = this._loadSavedCoopAppearance();
      if (!this.running) {
        this.startNewGame({
          sectName: '万象联机宗',
          playerName: savedNick,
          origin: 'cultivator',
          guided: false,
          skipPrologue: true,
          isCoopIsolatedWorld: true,
          ...(savedAp ? { playerAppearance: savedAp } : {}),
        });
      }
      Multiplayer.checkUrlAutoJoin?.(this, { nickname: savedNick });
      this.ui?.updateHud?.();
      return true;
    } catch (_) {
      return false;
    }
  }

  _setupTitleArt() {
    const title = document.getElementById('titleOverlay');
    if (!title) return;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'title-preview-switch';
    toggle.textContent = '庭院实景';
    toggle.addEventListener('click', () => {
      this._showCourtyard = !this._showCourtyard;
      this._initTitlePreview();
      toggle.textContent = this._showCourtyard ? '山门月夜' : '庭院实景';
    });
    title.querySelector('.live-preview-badge')?.replaceWith(toggle);
    const badge = title.querySelector('.title-badge');
    if (badge) badge.textContent = '太初';
    for (const [id, label] of Object.entries({
      btnRevealSetup: '开宗立派', btnOpenCoopTitle: '邀友同行', btnContinueSave: '再续仙途',
      btnOpenSaveCenterTitle: '读取存档', btnWatchIntro: '重温序章',
    })) {
      const btn = document.getElementById(id);
      if (btn) btn.textContent = label;
    }
    const menu = document.getElementById('titleMainMenu');
    menu?.prepend(document.getElementById('btnContinueSave'));
    menu?.addEventListener('keydown', e => {
      if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
      const options = [...menu.querySelectorAll('button:not(.hidden):enabled')];
      const active = options.indexOf(e.target);
      if (active < 0) return;
      e.preventDefault();
      options[(active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length]?.focus();
    });
  }

  _initTitlePreview() {
    if (!this._showCourtyard) {
      try {
        this.previewGame = { paint: createMountainScroll() };
        return;
      } catch (err) {
        console.warn('山门画卷暂不可用，切换庭院实景', err);
      }
    }
    try {
      const world = createSurfaceWorld(2026);
      const sx = world.spawnX;
      const sy = world.spawnY;

      // 布置一段运行中的迷你传送带产线 + 灵田 + 宗门建筑作为标题画面实时景观
      const place = (tx, ty, b) => {
        const t = world.tiles[ty]?.[tx];
        if (!t) return;
        t.ground = 'grass';
        t.resource = null;
        t.ruin = null;
        t.building = { dir: 1, hp: 200, maxHp: 200, ...b };
      };
      if (world.tiles[sy - 3]?.[sx - 6]) {
        world.tiles[sy - 3][sx - 6].resource = { type: 'iron_ore', hp: 120, maxHp: 120, vein: true };
        world.tiles[sy - 3][sx - 6].building = { id: 'drill', dir: 1, hp: 220, maxHp: 220 };
      }
      place(sx - 5, sy - 3, { id: 'belt', dir: 1 });
      place(sx - 4, sy - 3, { id: 'furnace', dir: 1 });
      place(sx - 3, sy - 3, { id: 'belt', dir: 1 });
      place(sx - 2, sy - 3, { id: 'collector', dir: 1 });
      place(sx - 5, sy - 4, { id: 'wind_gen', dir: 1 });
      place(sx - 3, sy - 4, { id: 'solar_bagua', dir: 1 });
      place(sx + 2, sy - 3, { id: 'bed_house', dir: 1 });
      place(sx + 4, sy - 3, { id: 'academy', dir: 1 });
      place(sx + 3, sy - 1, { id: 'spirit_lamp', dir: 1 });
      place(sx - 2, sy + 2, { id: 'alchemy_stove', dir: 1 });
      place(sx + 2, sy + 1, { id: 'sprinkler', dir: 1 });

      const previewCrops = ['rice', 'lingzhi', 'cyberwheat', 'icelotus'];
      for (let dy = 2; dy <= 3; dy++) {
        for (let dx = 1; dx <= 4; dx++) {
          const t = world.tiles[sy + dy]?.[sx + dx];
          if (!t || t.building || t.isCourtyard || t.ground === 'water') continue;
          const cid = previewCrops[(dx + dy) % previewCrops.length];
          const cdef = CROPS[cid] || CROPS.rice;
          t.ground = 'grass';
          t.resource = null;
          t.tilled = true;
          t.watered = true;
          t.crop = { id: cid, growth: cdef.growTime * (0.65 + ((dx * 3 + dy) % 4) * 0.14), maxGrowth: cdef.growTime };
        }
      }

      const cx = sx * TILE_SIZE + 16;
      const cy = sy * TILE_SIZE + 16;
      const previewDisciples = [
        createDisciple(cx - 50, cy + 20, 'worker', '苏清秋'),
        createDisciple(cx + 64, cy + 28, 'soldier', '顾长风'),
      ];
      const previewBeasts = [
        { id: 'pv_stag', speciesId: 'spirit_stag', name: '九色灵鹿', x: cx + 110, y: cy - 36, hp: 110, maxHp: 110, tamed: true, tameProgress: 100, tameReq: 100 },
        { id: 'pv_phx', speciesId: 'azure_phoenix', name: '青鸾灵鹤', x: cx - 120, y: cy - 80, hp: 180, maxHp: 180, tamed: true, tameProgress: 100, tameReq: 100 },
      ];
      const previewMerchants = typeof Entities.createMerchant === 'function'
        ? [Entities.createMerchant(cx + 108, cy + 12, '青云游商·沈万山')]
        : [];

      this.previewGame = {
        elapsed: 0,
        timeOfDay: 11.5,
        seasonIdx: 0,
        weather: WEATHERS[0],
        isBloodMoon: false,
        activeLayer: 'surface',
        controlMode: 'colony',
        camera: { x: cx, y: cy, zoom: 1.5 },
        centerX: cx,
        centerY: cy,
        power: { gen: 83, use: 30, ratio: 1 },
        powerLinks: [],
        inv: { iron: 10, copper: 10, spirit_stone: 10 },
        worlds: { surface: world },
        player: {
          name: '', x: cx, y: cy, hp: 130, maxHp: 130, realm: 2,
          weapon: 'flying_sword', relic: 'drone_shield', mountId: null,
          facing: 0, walkAnim: 0, atkCd: 0, stealth: false, warmByFire: false,
        },
        disciples: previewDisciples,
        beasts: previewBeasts,
        merchants: previewMerchants,
        enemies: { surface: [] },
        projectiles: [],
        effects: [],
        particles: [],
        floats: [],
        afterimages: [],
        logisticsDrones: [],
        hoverTile: null,
        boxSelect: null,
        buildSelection: null,
        hasWonderTaiji: false,
        getCurrentWorld() { return this.worlds.surface; },
        getCurrentEnemies() { return this.enemies.surface; },
        canAffordBuilding() { return true; },
        hasPolicy() { return false; },
        hasTech() { return true; },
        addItem() {},
        spawnFloat() {},
        spawnParticles() {},
      };
    } catch (_) {
      this.previewGame = null;
    }
  }

  getHotbarKeyLabelFor(predicate) {
    if (!Array.isArray(this.backpackSlots)) return '[E]';
    for (let i = 0; i < 10; i++) {
      const s = this.backpackSlots[i];
      if (s && predicate(s)) return `[${i === 9 ? 0 : i + 1}]`;
    }
    return '[E背包]';
  }

  publishSalvage(crate) {
    if (this.multiplayer?.connected && this.multiplayer.isHost) {
      Multiplayer.broadcastAction?.(this, 'crate_open', {
        tx: crate.tx, ty: crate.ty, crateId: crate.id, layer: 'surface',
        x: Math.round(crate.x), y: Math.round(crate.y),
      });
    }
  }

  _celebrateFirstHarvest() {
    if (this.stats._firstHarvestCelebrated) return;
    this.stats._firstHarvestCelebrated = true;
    const p = this.player;
    this.audio.play('harvest');
    setTimeout(() => this.audio?.play?.('coin'), 110);
    setTimeout(() => this.audio?.play?.('achievement'), 230);
    if (p) {
      this.spawnFloat(p.x, p.y - 26, '初次丰收', '#fde047');
      this.spawnParticles(p.x, p.y, '#e6bc66', 16, { gravity: 150, vyBias: -105, size: 3 });
    }
    this.toast('收成已落地。走近拾取，可在修为页配膳，或留给门人搬运。', 'good');
    this.addLog('第一次收获。作物可配膳、加工、交货或卖给游商。', 'gold');
  }

  _initBackpack(guided = true) {
    this.activeHotbar = 0;
    this.backpackSlots = new Array(30).fill(null);
    const mainWeapon = this.player?.weapon || 'wood_sword';
    if (guided) {
      this.backpackSlots[0] = { type: 'weapon', id: mainWeapon };
      this.backpackSlots[1] = { type: 'tool', id: 'tool_pick' };
      this.backpackSlots[2] = { type: 'tool', id: 'tool_axe' };
      this.backpackSlots[3] = { type: 'tool', id: 'tool_hoe' };
      this.backpackSlots[4] = { type: 'item', id: 'seed_rice' };
      this.backpackSlots[5] = { type: 'item', id: 'spirit_meal' };
      this.backpackSlots[6] = { type: 'item', id: 'bandage' };
    } else {
      this.backpackSlots[0] = { type: 'weapon', id: mainWeapon };
      this.backpackSlots[1] = { type: 'tool', id: 'tool_pick' };
      this.backpackSlots[2] = { type: 'tool', id: 'tool_axe' };
      this.backpackSlots[3] = { type: 'tool', id: 'tool_hoe' };
      this.backpackSlots[4] = { type: 'item', id: 'seed_rice' };
      this.backpackSlots[5] = { type: 'item', id: 'spirit_meal' };
      this.backpackSlots[6] = { type: 'item', id: 'bandage' };
      this.backpackSlots[7] = { type: 'tool', id: 'tool_fish' };
      this.backpackSlots[8] = { type: 'item', id: 'tranq_dart' };
      this.backpackSlots[9] = { type: 'build', id: 'belt' };
    }
    this.syncBackpack();
  }

  getActiveSlot() {
    return this.backpackSlots?.[this.activeHotbar] || null;
  }

  getSlotDisplayInfo(slot) {
    if (!slot) return null;
    if (slot.type === 'weapon') {
      const w = EQUIPMENT.weapons[slot.id] || EQUIPMENT.weapons.wood_sword;
      const affInfo = typeof Config.getEquipAffixInfo === 'function' ? Config.getEquipAffixInfo(this, slot.id) : null;
      const safeMult = Number.isFinite(Number(affInfo?.bonusMult)) ? Number(affInfo.bonusMult) : (Number.isFinite(Number(affInfo?.rarityDef?.mult)) ? Number(affInfo.rarityDef.mult) : 1);
      const effDmg = affInfo ? Math.round((w?.dmg || 10) * safeMult) : (w?.dmg || 10);
      const rarName = affInfo?.rarityDef?.name || '凡品';
      const affTag = affInfo ? ` · 〔${rarName}〕${affInfo.affixDef?.icon || ''}${affInfo.affixDef?.name || ''}` : '';
      const wTypeLbl = w?.type === 'ranged' ? '远程' : w?.type === 'magic' ? '法术' : '近战';
      const wTraits = Array.isArray(w?.traits) ? w.traits : [];
      const traitNotes = [];
      if (wTraits.includes('cleave_wood')) traitNotes.push('可斩林木');
      if (wTraits.includes('shatter_rock')) traitNotes.push('可碎山岩');
      const traitTag = traitNotes.length ? ` · 特性：${traitNotes.join('/')}` : '';
      return {
        iconKey: slot.id,
        icon: w?.icon || '剑',
        name: w?.name || '灵剑',
        shortName: w?.name || '灵剑',
        count: null,
        desc: w ? `主武器 · 攻击 ${effDmg} · 射程 ${w.range}（${wTypeLbl}）${traitTag}${affTag}` : '随身武器',
        kind: 'weapon',
      };
    }
    if (slot.type === 'tool') {
      const cfgTool = Config.TOOLS?.[slot.id] || null;
      const fallbackMeta = {
        tool_pick: { icon: '镐', name: '青铜矿镐', shortName: '矿镐', desc: '专用于开采山岩矿脉与凿石；砍树请切青铜伐木斧。' },
        tool_axe: { icon: '斧', name: '青铜伐木斧', shortName: '伐木斧', desc: '专用于砍伐古松翠竹与拆木构；采矿请切青铜矿镐。' },
        tool_hoe: { icon: '锄', name: '开垦灵锄', shortName: '灵锄', desc: '专用于开垦草地为良田，或为已翻耕田垄浇灌灵水。' },
        tool_fish: { icon: '钓', name: '灵泉钓竿', shortName: '灵钓竿', desc: '专用于在灵泉河畔面向水面抛竿垂钓灵鱼与旧世沉箱。' },
      }[slot.id] || { icon: '器', name: '工具', shortName: '工具', desc: '宗门随身工具。' };
      const meta = cfgTool ? {
        icon: cfgTool.icon || fallbackMeta.icon,
        name: cfgTool.name || fallbackMeta.name,
        shortName: cfgTool.shortName || cfgTool.name || fallbackMeta.shortName,
        desc: cfgTool.desc || fallbackMeta.desc,
      } : fallbackMeta;
      const isUpgradable = SandboxFusion.UPGRADEABLE_TOOLS?.includes(slot.id);
      const tier = isUpgradable ? SandboxFusion.getToolTier(this, slot.id) : 1;
      const rune = isUpgradable ? SandboxFusion.getToolRune(this, slot.id) : null;
      const displayName = isUpgradable ? SandboxFusion.getToolDisplayName(this, slot.id) : meta.name;
      const tierTag = isUpgradable ? ` · [${SandboxFusion.TOOL_TIER_DEFS[tier]?.shapeLabel || '1×1'}]` : '';
      const runeTag = rune ? ` · 〔${rune.name}〕` : '';
      return {
        iconKey: tier > 1 ? slot.id + '_t' + tier : slot.id,
        icon: meta.icon,
        name: displayName,
        shortName: tier > 1 ? SandboxFusion.TOOL_TIER_DEFS[tier].prefix.slice(0, 2) + meta.shortName.slice(-1) : meta.shortName,
        count: null,
        desc: `${meta.desc}${tierTag}${runeTag}`,
        kind: slot.id === 'tool_hoe' ? 'hoe' : slot.id === 'tool_fish' ? 'fish' : slot.id === 'tool_axe' ? 'axe' : 'pick',
      };
    }
    if (slot.type === 'build') {
      const b = BUILDINGS[slot.id] || BUILDINGS.belt;
      return {
        iconKey: slot.id,
        icon: b?.icon || '构',
        name: b?.name || '传送带',
        shortName: slot.id === 'belt' ? '传送带' : b?.name || '传送带',
        count: null,
        desc: b?.desc || '手持后左键直接在地图铺设，按 T 旋转方向。',
        kind: 'build',
      };
    }
    if (slot.type === 'item') {
      const def = ITEMS[slot.id];
      if (!def) return null;
      const qty = CoreOverhaul.accessibleUnits(this, slot.id);
      return {
        iconKey: slot.id,
        icon: def.icon || '物',
        name: def.name,
        shortName: def.name,
        count: qty,
        desc: def.desc || '宗门物资。',
        kind: def.cat === 'seed' ? 'seed' : slot.id === 'tranq_dart' ? 'tranq' : 'item',
        def,
      };
    }
    return null;
  }

  syncBackpack() {
    if (Array.isArray(this.ownedWeapons) && this.ownedWeapons.length > 0) {
      if (!Array.isArray(this.ownedEquip)) this.ownedEquip = ['wood_sword', 'cloth_robe'];
      for (const wid of this.ownedWeapons) {
        if (EQUIPMENT.weapons?.[wid] && !this.ownedEquip.includes(wid)) {
          this.ownedEquip.push(wid);
        }
      }
    }
    if (!Array.isArray(this.backpackSlots) || this.backpackSlots.length < 30) {
      const old = Array.isArray(this.backpackSlots) ? this.backpackSlots : [];
      this.backpackSlots = new Array(30).fill(null);
      for (let i = 0; i < Math.min(old.length, 30); i++) this.backpackSlots[i] = old[i];
    }

    // 1. 清理数量归零的消耗品/物资槽位，以及已无效的条目
    for (let i = 0; i < this.backpackSlots.length; i++) {
      const s = this.backpackSlots[i];
      if (!s) continue;
      if (s.type === 'item') {
        if (!ITEMS[s.id] || Math.floor(this.inv?.[s.id] || 0) <= 0) {
          this.backpackSlots[i] = null;
        }
      } else if (s.type === 'weapon') {
        if (!EQUIPMENT.weapons[s.id] || (this.ownedEquip && !this.ownedEquip.includes(s.id))) {
          this.backpackSlots[i] = null;
        }
      }
    }

    // 避免重复槽位
    const seen = new Set();
    for (let i = 0; i < this.backpackSlots.length; i++) {
      const s = this.backpackSlots[i];
      if (!s) continue;
      const key = `${s.type}:${s.id}`;
      if (seen.has(key)) this.backpackSlots[i] = null;
      else seen.add(key);
    }

    const placeSlot = (entry, preferHotbar = false) => {
      const key = `${entry.type}:${entry.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      if (preferHotbar) {
        for (let i = 0; i < 10; i++) {
          if (!this.backpackSlots[i]) { this.backpackSlots[i] = entry; return; }
        }
      }
      for (let i = 10; i < this.backpackSlots.length; i++) {
        if (!this.backpackSlots[i]) { this.backpackSlots[i] = entry; return; }
      }
      for (let i = 0; i < 10; i++) {
        if (!this.backpackSlots[i]) { this.backpackSlots[i] = entry; return; }
      }
      this.backpackSlots.push(entry);
    };

    // 2. 确保核心与已解锁工具入袋（兼容老档自动补发 tool_axe 青铜伐木斧不卡死）
    placeSlot({ type: 'tool', id: 'tool_pick' }, true);
    placeSlot({ type: 'tool', id: 'tool_axe' }, true);
    placeSlot({ type: 'tool', id: 'tool_hoe' }, true);
    if (this.isUnlocked('tool_fish')) placeSlot({ type: 'tool', id: 'tool_fish' }, true);
    if (this.isUnlocked('tool_belt')) placeSlot({ type: 'build', id: 'belt' }, true);

    // 3. 确保已拥有武器在背包中
    for (const eqId of (this.ownedEquip || [])) {
      if (EQUIPMENT.weapons[eqId]) {
        placeSlot({ type: 'weapon', id: eqId }, eqId === this.player?.weapon);
      }
    }

    // 4. 将库存中的非货币物资同步到背包格子（种子/麻醉镖/食物优先放空余快捷格，材料优先放行囊格）
    if (this.inv) {
      for (const [id, def] of Object.entries(ITEMS)) {
        if (def.cat === 'currency') continue;
        if (Math.floor(this.inv[id] || 0) >= 1) {
          const preferRow1 = def.cat === 'scroll' || def.cat === 'seed' || id === 'tranq_dart' || id === 'spirit_meal' || id === 'bandage';
          placeSlot({ type: 'item', id }, preferRow1);
        }
      }
    }

    // 同步当前手持建造状态
    const cur = this.getActiveSlot();
    if (cur?.type !== 'build' && this.buildSelection === 'belt') {
      this.buildSelection = null;
    }
  }

  swapBackpackSlots(idxA, idxB) {
    if (!Number.isSafeInteger(idxA) || !Number.isSafeInteger(idxB)) return false;
    if (idxA === idxB || idxA < 0 || idxB < 0) return false;
    if (!Array.isArray(this.backpackSlots) || idxA >= this.backpackSlots.length || idxB >= this.backpackSlots.length) return false;
    const tmp = this.backpackSlots[idxA];
    this.backpackSlots[idxA] = this.backpackSlots[idxB];
    this.backpackSlots[idxB] = tmp;

    // 若交换影响到当前选中的底部快捷栏槽位，同步装备/建造选型
    if (idxA === this.activeHotbar || idxB === this.activeHotbar) {
      const cur = this.getActiveSlot();
      if (cur?.type === 'weapon' && EQUIPMENT.weapons[cur.id] && this.ownedEquip.includes(cur.id)) {
        this.player.weapon = cur.id;
        this.buildSelection = null;
      } else if (cur?.type === 'build') {
        this.buildSelection = cur.id;
      } else {
        this.buildSelection = null;
      }
    }
    this.audio.play('click');
    this.ui.renderHotbar();
    return true;
  }

  sortBackpackStorage() {
    const rest = this.backpackSlots.slice(10).filter(Boolean);
    const rank = (s) => {
      if (s.type === 'weapon') return 1;
      if (s.type === 'tool') return 2;
      if (s.type === 'build') return 3;
      const cat = ITEMS[s.id]?.cat || '';
      if (cat === 'seed') return 4;
      if (cat === 'food' || cat === 'med' || cat === 'pill' || cat === 'boss') return 5;
      if (cat === 'combat' || cat === 'tech' || cat === 'tool') return 6;
      if (cat === 'crop') return 7;
      return 8;
    };
    rest.sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id));
    const totalLen = Math.max(30, 10 + Math.ceil(rest.length / 10) * 10);
    const next = new Array(totalLen).fill(null);
    for (let i = 0; i < 10; i++) next[i] = this.backpackSlots[i] || null;
    for (let i = 0; i < rest.length; i++) next[10 + i] = rest[i];
    this.backpackSlots = next;
    this.audio.play('click');
    this.toast('已整理行囊格（第一行快捷栏位置保持不变）！', 'good');
  }

  bindItemToHotbar(itemId, slotIdx) {
    const def = ITEMS[itemId];
    if (!def || slotIdx < 0 || slotIdx >= 10) return false;
    this.syncBackpack();
    const curIdx = this.backpackSlots.findIndex(s => s?.type === 'item' && s.id === itemId);
    if (curIdx >= 0) {
      this.swapBackpackSlots(curIdx, slotIdx);
    } else if ((this.inv[itemId] || 0) >= 1) {
      const displaced = this.backpackSlots[slotIdx];
      this.backpackSlots[slotIdx] = { type: 'item', id: itemId };
      if (displaced) {
        const emptyIdx = this.backpackSlots.findIndex((s, i) => i >= 10 && !s);
        if (emptyIdx >= 0) this.backpackSlots[emptyIdx] = displaced;
        else this.backpackSlots.push(displaced);
      }
      this.ui.renderHotbar();
    }
    this.toast(`已将【${def.name}】放入快捷栏 [${slotIdx === 9 ? 0 : slotIdx + 1}]`, 'good');
    return true;
  }

  // #34 统一装备武器入口：同步主武器、选中对应快捷栏并清除建造选型
  selectAndEquipWeapon(slotOrId) {
    if (!this.player) return { ok: false, reason: 'no_player' };
    this.syncBackpack?.();
    let weaponId = null;
    let slotIdx = -1;
    if (typeof slotOrId === 'number' && Number.isSafeInteger(slotOrId)) {
      const entry = this.backpackSlots?.[slotOrId];
      if (entry?.type === 'weapon') {
        weaponId = entry.id;
        slotIdx = slotOrId;
      }
    } else if (slotOrId && typeof slotOrId === 'object' && slotOrId.type === 'weapon') {
      weaponId = slotOrId.id;
    } else if (typeof slotOrId === 'string') {
      weaponId = slotOrId;
    }
    if (!weaponId || !EQUIPMENT.weapons?.[weaponId]) return { ok: false, reason: 'invalid_weapon' };
    if (!Array.isArray(this.ownedEquip) || !this.ownedEquip.includes(weaponId)) {
      return { ok: false, reason: 'not_owned' };
    }

    this.player.weapon = weaponId;
    this.clearBuildSelection?.();
    this.buildSelection = null;

    const slots = this.backpackSlots || [];
    if (slotIdx < 0 || slots[slotIdx]?.type !== 'weapon' || slots[slotIdx]?.id !== weaponId) {
      slotIdx = slots.findIndex(s => s?.type === 'weapon' && s.id === weaponId);
    }
    if (slotIdx >= 0 && slotIdx < 10) {
      this.activeHotbar = slotIdx;
    } else if (slotIdx >= 10) {
      let targetHb = slots.slice(0, 10).findIndex(s => !s);
      if (targetHb < 0) targetHb = slots.slice(0, 10).findIndex(s => s?.type === 'weapon');
      if (targetHb < 0) targetHb = 0;
      this.swapBackpackSlots(slotIdx, targetHb);
      this.activeHotbar = targetHb;
    }
    this.audio?.play?.('click');
    this.ui?.renderHotbar?.();
    this.ui?.updateHud?.();
    return { ok: true, weaponId, hotbarIdx: this.activeHotbar };
  }

  isUnlocked(key) {
    return isSystemUnlocked(this, key);
  }

  requireUnlocked(key, friendlyName = '') {
    if (this.isUnlocked(key)) return true;
    const ch = getUnlockChapterForKey(key);
    const chLabel = ch ? `【${ch.title}】` : '前置启蒙任务';
    this.audio.play('click');
    this.toast(`[未解锁] ${friendlyName || '该功能'}尚未解锁！完成${chLabel}即可解锁（或点左侧「跳过引导」）`, 'warn');
    return false;
  }

  onTutorialChapterComplete(ch, info = {}) {
    const newlyUnlocked = info.newlyUnlocked || ch?.unlocks || [];
    const completedAll = !!info.completedAll;
    // 第三章搜刮废墟完成：迎来第一位逃难散修【苏清秋】直接落地入宗（零弹窗打断）
    if (ch?.id === 'ch3_ruins' && this.disciples.length === 0 && this.worlds?.surface) {
      const cx = this.worlds.surface.spawnX * TILE_SIZE + 16;
      const cy = this.worlds.surface.spawnY * TILE_SIZE + 16;
      const firstDisciple = createDisciple(cx - 38, cy + 22, 'worker', '苏清秋');
      this.disciples.push(firstDisciple);
      this.spawnParticles(firstDisciple.x, firstDisciple.y, '#e2b458', 20);
      this.effects?.push?.({ type: 'shockwave', x: firstDisciple.x, y: firstDisciple.y, radius: 72, life: 0.55, maxLife: 0.55, color: '#e2b458' });
      this.addLog('散修【苏清秋】感念掌门恩德，正式拜入山门！', 'gold');
      this.toast('门人【苏清秋】已入宗助阵，按 [P] 可随时安排分工。', 'good');
    }
    this.syncBackpack();
    this.ui.showUnlockBanner(ch, { newlyUnlocked, completedAll });
    this.ui.highlightUnlockedKeys(newlyUnlocked);
    this.ui.updateHud();
  }

  skipTutorial() {
    if (this.tutorialDone) return;
    const prev = new Set(this.unlockedSystems || []);
    const newly = ALL_UNLOCK_KEYS.filter(k => !prev.has(k));
    this.tutorialDone = true;
    this.tutorialStep = TUTORIAL_CHAPTERS.length;
    this.unlockedSystems = [...ALL_UNLOCK_KEYS];
    this.tutorialProgress = { step: TUTORIAL_CHAPTERS.length, id: 'sandbox', cur: 1, target: 1, done: true };

    // 若原本处于独行启蒙开局，补齐基础门人与沙盒起手物资并开启地脉矿井
    if (this.worlds?.surface) {
      const w = this.worlds.surface;
      const cx = w.spawnX * TILE_SIZE + 16;
      const cy = w.spawnY * TILE_SIZE + 16;
      if (this.disciples.length === 0) {
        this.disciples.push(
          createDisciple(cx - 48, cy + 28, 'worker', '苏清秋'),
          createDisciple(cx + 48, cy + 28, 'worker', '陈墨白'),
          createDisciple(cx - 24, cy + 56, 'soldier', '顾长风'),
        );
      }
      const boost = { credits: 140, wood: 30, stone: 25, iron: 14, copper: 10, spirit_stone: 8, science: 35, ammo: 24, seed_lingzhi: 5, tranq_dart: 6 };
      for (const [k, v] of Object.entries(boost)) this.addItem(k, v);
      const msTile = this._getTile(w, w.spawnX - 2, w.spawnY - 4, true);
      if (msTile && !msTile.building) {
        msTile.building = { id: 'mine_shaft', dir: 1, hp: 320, maxHp: 320 };
        this._markDirty(w, msTile);
      }
      const bhTile = this._getTile(w, w.spawnX + 3, w.spawnY - 4, true);
      if (bhTile && !bhTile.building) {
        bhTile.building = { id: 'bed_house', dir: 1, hp: 260, maxHp: 260 };
        this._markDirty(w, bhTile);
      }
      const palTile = this._getTile(w, w.spawnX, w.spawnY - 5, true);
      if (palTile && !palTile.building) {
        palTile.ground = 'grass';
        palTile.resource = null;
        palTile.ruin = null;
        palTile.building = { id: 'sect_palace', dir: 1, hp: 900, maxHp: 900 };
        this._markDirty(w, palTile);
      }
    }

    this.syncBackpack();
    this.audio.play('gong');
    this.addLog('已开启【自由沙盒模式】，万象系统全面显现，天地任掌门纵横！', 'gold');
    this.ui.showUnlockBanner(null, { newlyUnlocked: newly, completedAll: true, skipped: true });
    this.ui.highlightUnlockedKeys(newly);
    this.ui.updateHud();
  }

  getPlayerId() {
    if (this._playerId) return this._playerId;
    let pid = null;
    try {
      pid = localStorage.getItem('lingshu_player_id');
      if (!pid || !/^[a-zA-Z0-9_-]{4,48}$/.test(pid)) {
        pid = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem('lingshu_player_id', pid);
      }
    } catch (_) {
      pid = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
    }
    this._playerId = pid;
    return pid;
  }

  async _checkExistingSave() {
    let latestSlot = null;
    let latestTs = -1;
    let latestRev = -1;
    let hasSave = false;
    const consider = (slot, data) => {
      if (!data || typeof data !== 'object') return;
      hasSave = true;
      const st = this.parseSaveOrderStamp(data);
      if (
        !latestSlot ||
        st.tsMs > latestTs ||
        (st.tsMs === latestTs && st.rev > latestRev)
      ) {
        latestSlot = slot;
        latestTs = st.tsMs;
        latestRev = st.rev;
      }
    };
    for (const slot of SAVE_SLOTS) {
      for (const key of [`lingshu_save_${slot}`, `lingshu_save_${slot}_backup`]) {
        try {
          const raw = localStorage.getItem(key);
          if (!raw) continue;
          const parsed = JSON.parse(raw);
          if (this._validateAndSanitizeSaveData(parsed).ok) {
            consider(slot, parsed);
          }
        } catch (_) {}
      }
    }
    try {
      const res = await fetch('/api/saves', {
        headers: { 'X-Player-Id': this.getPlayerId() },
      });
      const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
      if (res.status === 404 || res.status === 405 || ct.includes('text/html')) {
        this._isStaticHost = true;
      } else if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && data.staticHost === true) {
          this._isStaticHost = true;
        } else if (Array.isArray(data?.slots)) {
          for (const entry of data.slots) {
            if (entry && typeof entry.slot === 'string' && SAVE_SLOTS.includes(entry.slot)) {
              consider(entry.slot, { meta: entry.meta || {} });
            }
          }
        }
      }
    } catch (_) {}
    this._latestSaveSlot = latestSlot || 'autosave';
    document.getElementById('btnContinueSave')?.classList.toggle('hidden', !hasSave);
    return hasSave;
  }

  _bumpSlotOpGen(slot = 'autosave') {
    if (!this._slotOpGen) this._slotOpGen = Object.create(null);
    const key = (typeof slot === 'string' && slot) ? slot : 'autosave';
    const next = (this._slotOpGen[key] || 0) + 1;
    this._slotOpGen[key] = next;
    return next;
  }

  _canonicalJson(value) {
    const normalize = (v) => {
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) return v.map(normalize);
      const out = {};
      for (const k of Object.keys(v).sort()) {
        if (v[k] !== undefined) out[k] = normalize(v[k]);
      }
      return out;
    };
    try {
      return JSON.stringify(normalize(value));
    } catch (_) {
      return JSON.stringify(value);
    }
  }

  _advanceSaveSession(committedSlot = null) {
    const nextSession = (this._saveSessionId || 0) + 1;
    this._saveSessionId = nextSession;
    if (!this._slotCommittedSession) this._slotCommittedSession = Object.create(null);
    if (committedSlot && typeof committedSlot === 'string') {
      this._bumpSlotOpGen(committedSlot);
      this._slotCommittedSession[committedSlot] = Math.max(this._slotCommittedSession[committedSlot] || 0, nextSession);
      if (this._pendingSavesBySlot instanceof Map) {
        const queued = this._pendingSavesBySlot.get(committedSlot);
        if (queued && (queued.sessionId || 0) < nextSession) {
          this._pendingSavesBySlot.delete(committedSlot);
          try { queued.resolve?.({ ok: false, stale: true, slot: committedSlot }); } catch (_) {}
        }
        this._pendingSave = this._pendingSavesBySlot.size > 0
          ? this._pendingSavesBySlot.values().next().value
          : null;
      }
      if (this._inFlightSaveAborts instanceof Map) {
        const aborts = this._inFlightSaveAborts.get(committedSlot);
        if (aborts) {
          for (const ctrl of aborts) {
            try { ctrl.abort(); } catch (_) {}
          }
          aborts.clear();
        }
      }
    }
    return nextSession;
  }

  startNewGame({
    sectName, playerName, origin, guided = true, skipPrologue = false, ngPlus = null,
    keepMultiplayer = false, isCoopIsolatedWorld = false, isolateCoopSave = false, seed: explicitSeed = null,
    scenario = null, storyteller = null, difficulty = 'standard',
    landingSite = 'qingyun_valley', startSeason = 0, colonists = null, startingColonists = null,
    playerAppearance = null, playerProfile = null,
    pet = null, wildernessStart = null,
    planetSeed = null, planetLon = null, planetLat = null, planetBiomeId = null,
    planetBiomeName = null, planetTempC = null, mapStrategy = null, mapStrategyName = null, coordText = null, hilliness = null,
  }) {
    // P0-01：开启新局前必须先切断并作废任何旧联机房间（除非显式为客机按房主 seed 重建同房隔离世界）
    if (!keepMultiplayer) {
      try { Multiplayer.leaveRoom?.(this, { silent: true }); } catch (_) {}
    }
    this._netAuthority = null;
    this.coopTreasury = null;
    this._isCoopIsolatedWorld = !!isCoopIsolatedWorld;
    this._inCoopIsolatedWorld = !!isCoopIsolatedWorld;
    this._coopSaveIsolated = !!(isCoopIsolatedWorld || isolateCoopSave);
    this.isHost = !isCoopIsolatedWorld || Boolean(this.multiplayer?.connected && this.multiplayer?.isHost);
    this._suppressGuestIndependentSpawns = Boolean(isCoopIsolatedWorld && !(this.multiplayer?.connected && this.multiplayer?.isHost));
    this._playerProfile = (playerProfile && typeof playerProfile === 'object') ? { ...playerProfile } : null;
    try { NetAuthority.initNetAuthority(this); } catch (_) {}
    this.humbleStart = !!guided;
    if (!isCoopIsolatedWorld) {
      this._coopRoomCode = null;
      this._coopWorldId = null;
    }
    this._coopWorldSeed = (isCoopIsolatedWorld && typeof explicitSeed === 'number' && Number.isFinite(explicitSeed))
      ? Math.round(explicitSeed)
      : null;
    this._sessionGen = (this._sessionGen || 1) + 1;
    this._loadRequestSeq = (this._loadRequestSeq || 0) + 1;
    this.activeSaveSlot = 'autosave';
    this._advanceSaveSession('autosave');
    try { Portraits.closeDialogue?.(this); } catch (_) {}
    try { Portraits.invalidateDialogueSession?.(this); } catch (_) {}
    this.ui?.clearToasts?.();
    this._livingVisits = null;
    this._lastLivingZoneKey = null;
    this.ui?.clearMilestones?.();
    this._clearLoopRecoveryState?.();
    this.npcDialogueOpen = false;
    this.ui?.closeModal?.();
    this._cancelQHoldWheel?.();
    this._leaveCoopVehicleGunner?.(true);
    try { Expeditions.exitRiftExpedition?.(this, 'title'); } catch (_) {}
    if (isSpaceBattleActive(this)) endSpaceBattle(this, false);
    if (Realm?.isSecretRealmActive?.(this)) Realm.extractSecretRealm?.(this, false);
    if (isPrologueActive()) skipOpeningPrologue();
    document.body.classList.remove('secret-realm-active');
    this.previewGame = null;
    this.buildSelection = null;
    this.activeZoneTool = null;
    this.zoneDrag = null;
    this.activeOrderTool = null;
    this.orderDrag = null;
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this.activeEdictSelection = null;
    this.activeMegaSelection = null;
    this.soundWaves = [];
    this.boxSelect = null;
    this._devStepFrames = 0;
    this._devBrush = null;
    this._devBrushDragging = false;
    this._devBrushLastTileKey = null;
    if (!this._devOverlays || typeof this._devOverlays !== 'object') {
      this._devOverlays = Object.create(null);
    }
    this.buildDir = 1;
    this.ngPlus = ngPlus || null;
    this.sectName = sectName;
    this.year = 1;
    this.day = 1;
    this._lastAutoSaveDay = 1;
    this.seasonIdx = Math.max(0, Math.min(3, Math.floor(Number(startSeason) || 0)));
    this.timeOfDay = 8.0;
    this.openingDropPods = [];
    this.openingScorchMarks = [];
    this.openingConfig = null;
    this.weather = WEATHERS[0];
    this.era = 0;
    this.isBloodMoon = false;
    this.bloodMoonWarning = 0;
    this.noiseLevel = 0;
    this.storytellerTimer = 55;
    this.activeEvent = null;
    this.pendingLetters = [];
    this.hasWonderTaiji = false;
    this.screenShake = 0;
    this.damageVignette = 0;
    this.hitstopTimer = 0;
    this.hitStopTimer = 0;
    this._footstepTimer = 0;
    this.bossesDefeated = {};
    this.factionUpgrades = {};
    this.dailyCommissions = null;
    this._escortContract = null;
    this.equipAffixes = {};
    this.festivalClaimed = {};
    this.festivalWishClaimed = {};
    this.festivalActive = null;
    this.festivalBuff = null;
    this.festivalBlessingDay = 0;
    this.festivalReforgeLuck = 0;
    this.sectChronicle = [];
    if (this.ui) {
      this.ui._logBuffer = [];
      this.ui.discipleReplies = {};
    }
    this.skyLanterns = [];
    this.telegraphs = [];
    this.fishingMini = null;
    this._fishingSpaceGuardUntil = 0;
    this._lastSimLayer = 'surface';
    this.bestiaryKills = {};
    this.loadoutPresets = [null, null, null];
    this.favoriteRecipes = [];
    this.realmBestDepth = 0;
    this.overclockTimer = 0;
    this.overclockCooldown = 0;
    this.overclockHeatTimer = 0;
    this.visitingCaravan = null;
    this._cosmicTradeTreaty = null;
    this.tradeTreaties = {};
    this._nextCaravanDay = 0;
    this._lastCaravanDay = 0;
    this._oathResonanceReady = false;
    this._oathResonanceTimer = 0;
    this._oathResonanceNames = [];
    this.sectMemories = [];
    this.bloodMoonWave = null;
    this.sectFengshui = null;
    this.sectFormation = null;
    this.powerPriority = 'industry';
    this.factionMatrix = null;
    this.allyDebts = {};
    this.factionEnvoy = null;
    this.activeEnvoy = null;
    this._factionDiploMeta = null;
    this.sectKinship = null;
    this.sectLives = null;
    this.kitchen = null;
    this.sectMasterworks = [];
    this.customBlueprints = [];
    this.factoryAnalytics = null;
    this.ecology = null;
    this.passSiege = null;
    this.sectTraditions = null;
    this.megastructures = null;
    this.orbitalDescent = null;
    this.raidDirector = null;
    this.anatomy = null;
    this.scavengeMod = null;
    this.vehicles = null;
    this.expeditions = null;
    this.pendingLetters = [];
    this.comboStreak = { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
    this.riftPortalPos = null;
    this._gunnerVehiclePeer = null;
    this._gunnerFireCd = 0;
    this._cancelQHoldWheel?.();
    this._resetSwordCharge?.();
    this.fallingTrees = [];
    this.swordDrawFlash = 0;
    this.soundWaves = [];
    try { PassSiege.bindPassSiegeModules?.({ ecology: Ecology, traditions: Traditions }); } catch (_) {}
    try {
      RaidDirector.bindRaidDirectorModules?.({
        orbitalDescent: OrbitalDescent,
        megastructures: Megastructures,
        terrainOps: TerrainOps,
        scavengeMod: ScavengeMod,
        anatomy: Anatomy,
      });
    } catch (_) {}
    try { Factory.resetFactoryAnalytics?.(this); } catch (_) {}
    try { Ecology.resetEcologyState?.(this); } catch (_) { this.ecology = null; }
    try { PassSiege.resetPassSiegeState?.(this); } catch (_) { this.passSiege = null; }
    try { Traditions.resetTraditionsState?.(this); } catch (_) { this.sectTraditions = null; }
    try { Megastructures.resetMegastructuresState?.(this); } catch (_) { this.megastructures = null; }
    try { OrbitalDescent.resetOrbitalDescent?.(this); } catch (_) { this.orbitalDescent = null; }
    try { RaidDirector.resetRaidDirectorState?.(this); } catch (_) { this.raidDirector = null; }
    try { Anatomy.resetAnatomyState?.(this); } catch (_) { this.anatomy = null; }
    try { ScavengeMod.resetScavengeModState?.(this); } catch (_) { this.scavengeMod = null; }
    try { Vehicles.resetVehicles?.(this); } catch (_) { this.vehicles = null; }
    try { Expeditions.resetExpedition?.(this); } catch (_) { this.expeditions = null; }
    try { RealmPowers.resetState?.(this); } catch (_) { this.realmPowers = null; }
    try { SandboxFusion.resetSandboxFusionState?.(this); } catch (_) { this.sandboxFusion = null; }
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this._allyDeployedWaves = {};
    this._settledDroneDeliveries = new Set();
    this._lastLivingWorldDiploDay = null;
    this._lastRaidDay = null;
    try { Entities.resetTransientCombatState?.(this); } catch (err) { console.error('[LingShu ResetCombat]', err); }
    try { Strategy.resetLegacyDiplomacyState?.(this); } catch (err) { console.error('[LingShu ResetLegacyDiplo]', err); }
    this._lastBossPhase = 1;
    try { this.audio?.setBossPhase?.(1); } catch (_) {}
    this._wasInSecretRealm = false;
    this._forcedFestival = null;
    this._announcedFestivalKey = null;
    this._lastWeatherAmbience = null;
    this._lastAudioMood = null;
    document.getElementById('fishingMiniWidget')?.classList.add('hidden');
    document.getElementById('festivalBanner')?.classList.add('hidden');
    document.getElementById('caravanBanner')?.classList.add('hidden');

    // 渐进式新手引导 vs 自由沙盒全解锁模式
    this.tutorialDone = !guided;
    this.tutorialStep = guided ? 0 : TUTORIAL_CHAPTERS.length;
    this.unlockedSystems = guided ? [] : [...ALL_UNLOCK_KEYS];
    this.tutorialProgress = {
      step: this.tutorialStep,
      id: guided ? (TUTORIAL_CHAPTERS[0]?.id || 'ch1_farm') : 'sandbox',
      cur: 0,
      target: guided ? (TUTORIAL_CHAPTERS[0]?.target || 3) : 1,
      done: !guided,
    };

    this.power = { gen: 0, use: 0, ratio: 1 };
    this.powerLinks = [];
    this.afterimages = [];
    this._afterimagesDecayedByLoop = true;
    this.logisticsDrones = [];
    this.factoryThroughput = { itemsPerMin: 0, activeMachines: 0, droneCount: 0 };
    this.merchants = [];
    this.stats = {
      kills: 0, ruinsLooted: 0, breakthroughs: 0, tamedCount: 0,
      cropsPlanted: 0, cropsHarvested: 0, marketTrades: 0, craftsDone: 0, buildingsPlaced: 0,
      landmarksDiscovered: 0, bonds: {}, apexTrialCleared: false,
    };
    this.ultimateVictory = false;
    this.eternalFreeEra = false;
    this.ultimateQuest = null;
    this.trailJournal = null;
    this._trailBearing = null;
    this.npcDialogueOpen = false;
    this.unlockedTechs = [];
    this.activePolicies = [];
    this.completedQuests = [];
    this.questProgress = {};
    this.marketMults = initMarketPrices();
    this.settlements = JSON.parse(JSON.stringify(INITIAL_SETTLEMENTS));
    this.siegeCampaign = {};
    this._campaignMirror = null;
    this.settlements[0].name = sectName;
    this.cosmos = null;
    this.starportIndustry = null;
    ensureCosmicState(this);
    this.chosenOrigin = origin;

    // 统一映射四步向导天机叙事者（qingyun/songhe_peace/tianji_chaos）与 v5.0.0 ColonySim 叙事者（classic_chronicler/peaceful_keeper/chaos_weaver）
    const STORYTELLER_TO_COLONY = {
      qingyun: 'classic_chronicler',
      songhe_peace: 'peaceful_keeper',
      tianji_chaos: 'chaos_weaver',
    };
    const COLONY_TO_STORYTELLER = {
      classic_chronicler: 'qingyun',
      peaceful_keeper: 'songhe_peace',
      chaos_weaver: 'tianji_chaos',
    };
    const resolvedOpeningStoryteller = (storyteller && STORYTELLERS[storyteller])
      ? storyteller
      : (COLONY_TO_STORYTELLER[storyteller] || 'qingyun');
    const resolvedColonyStoryteller = (storyteller && ColonySim.STORYTELLERS[storyteller])
      ? storyteller
      : (STORYTELLER_TO_COLONY[resolvedOpeningStoryteller] || 'classic_chronicler');

    const scDef = (scenario && OPENING_SCENARIOS[scenario]) ? OPENING_SCENARIOS[scenario] : null;
    const stDef = STORYTELLERS[resolvedOpeningStoryteller] || STORYTELLERS.qingyun;
    const dfDef = DIFFICULTY_PRESETS[difficulty] || DIFFICULTY_PRESETS.standard;
    const siteDef = LANDING_SITES[landingSite] || LANDING_SITES.qingyun_valley;
    const useWilderness = wildernessStart !== null ? !!wildernessStart : Boolean(scDef?.wildernessStart);

    // 初始库存（若选择灵舟坠降/残宗遗脉等初创剧本则采用剧本专属物资；否则保持经典启蒙/自由沙盒物资）
    if (scDef) {
      this.inv = { ...scDef.inv };
    } else if (guided) {
      this.inv = {
        credits: 20, science: 0,
        wood: 14, stone: 8, coal: 0,
        iron_ore: 0, iron: 0, copper_ore: 0, copper: 0,
        spirit_ore: 0, spirit_stone: 0, scrap: 0,
        ammo: 0,
        seed_rice: 6, seed_lingzhi: 0, seed_cyberwheat: 0,
        rice: 3, ration: 0, meat: 0, spirit_meal: 1,
        bandage: 1, antibiotic: 0, pill_qi: 0, tranq_dart: 0,
      };
    } else {
      this.inv = {
        credits: 180, science: 30,
        wood: 45, stone: 35, coal: 12,
        iron_ore: 8, iron: 14, copper_ore: 6, copper: 10,
        spirit_ore: 6, spirit_stone: 8, scrap: 8,
        ammo: 24,
        seed_rice: 12, seed_lingzhi: 5, seed_cyberwheat: 2,
        rice: 8, ration: 5, meat: 4, spirit_meal: 3,
        bandage: 3, antibiotic: 2, pill_qi: 2, tranq_dart: 6,
      };
    }

    this.ownedEquip = scDef
      ? Array.from(new Set([...(scDef.weapons || ['wood_sword']), ...(scDef.armors || ['cloth_robe'])]))
      : ['wood_sword', 'cloth_robe'];

    // 生成表世界与地脉矿洞（灵舟坠降/荒野剧本采用零预建空地；客机同步时严按房主 seed 生成同地形隔离世界）
    const seed = (typeof explicitSeed === 'number' && Number.isFinite(explicitSeed))
      ? Math.round(explicitSeed)
      : (Math.floor(Math.random() * 90000) + 1000);
    if (scDef) {
      this.openingConfig = {
        scenario: scDef.id,
        storyteller: stDef.id,
        difficulty: dfDef.id,
        landingSite: siteDef.id,
        startSeason: this.seasonIdx,
        seed,
        planetSeed: Number.isFinite(Number(planetSeed)) ? Math.round(Number(planetSeed)) : seed,
        planetLon: Number.isFinite(Number(planetLon)) ? Number(planetLon) : null,
        planetLat: Number.isFinite(Number(planetLat)) ? Number(planetLat) : null,
        planetBiomeId: planetBiomeId || null,
        planetBiomeName: planetBiomeName || null,
        planetTempC: Number.isFinite(Number(planetTempC)) ? Number(planetTempC) : null,
        mapStrategy: mapStrategy || null,
        mapStrategyName: mapStrategyName || null,
        coordText: coordText || null,
        hilliness: hilliness || null,
        graceDays: stDef.graceDays,
        threatMult: Number((stDef.threatMult * dfDef.threatMult).toFixed(2)),
        eventRateMult: stDef.eventRateMult,
      };
    }
    this.worlds = {
      surface: createSurfaceWorld(seed, {
        humbleStart: guided,
        wildernessStart: useWilderness,
        landingSite: siteDef.id,
        mapStrategy: mapStrategy || null,
        hilliness: hilliness || null,
        planetLon,
        planetLat,
        planetBiomeId,
        planetBiomeName,
        planetTempC,
      }),
      cavern: createCavernWorld(seed + 77),
      siege: null,
    };
    this.activeLayer = 'surface';
    const cx = this.worlds.surface.spawnX * TILE_SIZE + 16;
    const cy = this.worlds.surface.spawnY * TILE_SIZE + 16;

    this.player = {
      name: playerName,
      x: cx, y: cy,
      hp: 130, maxHp: 130,
      hunger: 100, sanity: 100,
      qi: 100, maxQi: 100,
      cult: scDef ? (scDef.startCult || 0) : (guided ? 0 : 20), realm: 0,
      daoPoints: 1,
      chargeTime: 0, chargeRatio: 0, swordFlight: false,
      daoSkills: [],
      weapon: scDef?.startWeapon || 'wood_sword',
      armor: scDef?.startArmor || 'cloth_robe',
      relic: scDef?.relic || null,
      mountId: null,
      facing: 0, facingDir: 'south', walkAnim: 0,
      atkCd: 0, dashCd: 0, invuln: 0,
      stealth: false, beastSkillCd: 0, seatedAtPalace: false,
      hitFlash: 0, actionAnim: null,
      bleeding: 0, infected: 0, inDarkness: false,
    };
    const rawPlayerApp = (playerAppearance && typeof playerAppearance === 'object')
      ? playerAppearance
      : (playerProfile?.appearance && typeof playerProfile.appearance === 'object' ? playerProfile.appearance : null);
    if (rawPlayerApp) {
      const clonedPlayerApp = cloneSanitizedAppearance(rawPlayerApp, playerName, playerProfile?.lineage || null);
      if (clonedPlayerApp) {
        this.player.appearance = clonedPlayerApp;
        if (clonedPlayerApp.gender) this.player.gender = clonedPlayerApp.gender;
      }
    }
    if (playerProfile && typeof playerProfile === 'object') {
      if (Number.isFinite(Number(playerProfile.appearanceSeed))) {
        this.player.appearanceSeed = Math.floor(Number(playerProfile.appearanceSeed));
      }
      if (playerProfile.gender && !this.player.gender) this.player.gender = playerProfile.gender;
      if (playerProfile.age !== undefined && playerProfile.age !== null && playerProfile.age !== '' && typeof playerProfile.age !== 'boolean' && Number.isFinite(Number(playerProfile.age))) {
        this.player.age = Math.max(16, Math.min(120, Math.round(Number(playerProfile.age))));
      }
      if (typeof playerProfile.childhood === 'string' && playerProfile.childhood.trim()) {
        this.player.childhood = playerProfile.childhood.trim().slice(0, 24);
      }
      if (typeof playerProfile.childhoodId === 'string' && playerProfile.childhoodId.trim()) {
        this.player.childhoodId = playerProfile.childhoodId.trim().slice(0, 32);
      }
      if (typeof playerProfile.adulthood === 'string' && playerProfile.adulthood.trim()) {
        this.player.adulthood = playerProfile.adulthood.trim().slice(0, 24);
      }
      if (typeof playerProfile.adulthoodId === 'string' && playerProfile.adulthoodId.trim()) {
        this.player.adulthoodId = playerProfile.adulthoodId.trim().slice(0, 32);
      }
      if (typeof playerProfile.bio === 'string' && playerProfile.bio.trim()) {
        this.player.bio = playerProfile.bio.trim().slice(0, 300);
      } else if (playerProfile.bio && typeof playerProfile.bio === 'object' && typeof playerProfile.bio.narrative === 'string') {
        this.player.bio = playerProfile.bio.narrative.trim().slice(0, 300);
      } else if (this.player.childhood || this.player.adulthood) {
        this.player.bio = ColonySim.composeColonistBio(this.player).narrative;
      }
      if (VALID_FACING_DIRS.has(playerProfile.facingDir)) {
        this.player.facingDir = playerProfile.facingDir;
      }
      if (playerProfile.skills && typeof playerProfile.skills === 'object') {
        this.player.skills = { ...playerProfile.skills };
      }
      if (playerProfile.passions && typeof playerProfile.passions === 'object') {
        this.player.passions = { ...playerProfile.passions };
      }
      if (Array.isArray(playerProfile.traits) && playerProfile.traits.length > 0) {
        this.player.traits = [...playerProfile.traits];
      }
    }
    if (scDef && Array.isArray(scDef.startTechs) && scDef.startTechs.length) {
      for (const tk of scDef.startTechs) {
        if (!this.unlockedTechs.includes(tk)) this.unlockedTechs.push(tk);
      }
    }

    // 初始门人：优先使用初创四步向导掷骰阵容（自动补全 v5.0.0 ColonySim 事务矩阵与作息表）；其次支持自由沙盒重掷人物卡与默认门人
    const applyCustomProfileToDisciple = (d, spec) => {
      if (!spec || typeof spec !== 'object') return d;
      if (spec.bg && typeof spec.bg === 'string') d.bg = spec.bg;
      if (spec.trait && typeof spec.trait === 'object') d.trait = { ...spec.trait };
      if (spec.age !== undefined && spec.age !== null && spec.age !== '' && typeof spec.age !== 'boolean' && Number.isFinite(Number(spec.age))) {
        d.age = Math.max(16, Math.min(120, Math.round(Number(spec.age))));
      }
      if (typeof spec.childhood === 'string' && spec.childhood.trim()) d.childhood = spec.childhood.trim().slice(0, 24);
      if (typeof spec.childhoodId === 'string' && spec.childhoodId.trim()) d.childhoodId = spec.childhoodId.trim().slice(0, 32);
      if (typeof spec.adulthood === 'string' && spec.adulthood.trim()) d.adulthood = spec.adulthood.trim().slice(0, 24);
      if (typeof spec.adulthoodId === 'string' && spec.adulthoodId.trim()) d.adulthoodId = spec.adulthoodId.trim().slice(0, 32);
      const clonedApp = cloneSanitizedAppearance(spec.appearance, d.name, spec.lineage || null);
      if (clonedApp) {
        d.appearance = clonedApp;
        if (clonedApp.gender) d.gender = clonedApp.gender;
      } else if (spec.gender) {
        d.gender = spec.gender;
      }
      if (Number.isFinite(Number(spec.appearanceSeed))) d.appearanceSeed = Math.floor(Number(spec.appearanceSeed));
      const baseSrc = (spec._baseSkills && typeof spec._baseSkills === 'object')
        ? spec._baseSkills
        : ((spec.baseSkills && typeof spec.baseSkills === 'object') ? spec.baseSkills : null);
      if (baseSrc) {
        d._baseSkills = { ...baseSrc };
        d.baseSkills = { ...baseSrc };
      }
      if (spec._appliedBackstoryBonuses && typeof spec._appliedBackstoryBonuses === 'object') {
        d._appliedBackstoryBonuses = { ...spec._appliedBackstoryBonuses };
      }
      if (spec.skills && typeof spec.skills === 'object') d.skills = { ...spec.skills };
      if (spec.passions && typeof spec.passions === 'object') d.passions = { ...spec.passions };
      if (Array.isArray(spec.traits) && spec.traits.length > 0) d.traits = [...spec.traits];
      if (Array.isArray(spec.schedule) && spec.schedule.length === 24) d.schedule = [...spec.schedule];
      if (spec.workPriorities && typeof spec.workPriorities === 'object') {
        d.colonyWorkPriorities = { ...spec.workPriorities };
      }
      if (typeof spec.bio === 'string' && spec.bio.trim()) {
        d.bio = spec.bio.trim().slice(0, 300);
      } else if (spec.bio && typeof spec.bio === 'object' && typeof spec.bio.narrative === 'string') {
        d.bio = spec.bio.narrative.trim().slice(0, 300);
      }
      if (VALID_FACING_DIRS.has(spec.facingDir)) d.facingDir = spec.facingDir;
      d._colonySimRolled = true;
      return d;
    };

    if (scDef) {
      const partySpecs = Array.isArray(colonists)
        ? colonists.slice(0, Math.max(0, scDef.colonistCount || 0))
        : rollPartyForScenario(scDef.id);
      const podOffsets = [
        [-58, 26], [56, 22], [-18, 62], [68, -28], [-64, -26],
      ];
      this.disciples = partySpecs.map((spec, idx) => {
        const [ox, oy] = podOffsets[idx % podOffsets.length];
        const role = spec?.role === 'soldier' ? 'soldier' : 'worker';
        const d = createDisciple(cx + ox, cy + oy, role, spec?.name || null);
        applyCustomProfileToDisciple(d, spec);
        if (spec?.quirk) {
          d.quirk = { ...spec.quirk };
          if (spec.quirk.hpBonus) { d.maxHp += spec.quirk.hpBonus; d.hp = d.maxHp; }
          if (spec.quirk.speedMult) d.speed = Math.round(d.speed * spec.quirk.speedMult);
          if (spec.quirk.moodBonus) d.mood = Math.min(100, (d.mood || 85) + spec.quirk.moodBonus);
          if (spec.quirk.incapable === 'guard' && d.jobs) {
            d.jobs.guard = false;
            d.role = 'worker';
            d.ranged = false;
          }
        }
        const combatLv = Number(spec?.skills?.combat) || 0;
        if (combatLv > 6) d.dmg += Math.round((combatLv - 6) * 1.4);
        return ColonySim.ensureDiscipleProfile(d, idx);
      });
    } else if (guided) {
      this.disciples = [];
    } else if (Array.isArray(startingColonists) && startingColonists.length > 0) {
      const offsets = [[-48, 28, 'worker'], [48, 28, 'worker'], [-24, 56, 'soldier']];
      this.disciples = startingColonists.slice(0, 3).map((cand, idx) => {
        const [ox, oy, defRole] = offsets[idx % offsets.length];
        const role = cand?.role === 'soldier' ? 'soldier' : (cand?.role === 'worker' ? 'worker' : defRole);
        const d = createDisciple(cx + ox, cy + oy, role, cand.name || '门人');
        applyCustomProfileToDisciple(d, cand);
        return ColonySim.ensureDiscipleProfile(d, idx);
      });
    } else {
      this.disciples = [
        ColonySim.ensureDiscipleProfile(createDisciple(cx - 48, cy + 28, 'worker', '苏清秋'), 1),
        ColonySim.ensureDiscipleProfile(createDisciple(cx + 48, cy + 28, 'worker', '陈墨白'), 2),
        ColonySim.ensureDiscipleProfile(createDisciple(cx - 24, cy + 56, 'soldier', '顾长风'), 3),
      ];
    }
    this.stats.initialRosterCount = this.disciples.length;
    this.beasts = [];
    if (this.ui) { this.ui._trackedSpecies = null; this.ui._beastShelf = null; this.ui._infusionCrop = null; }
    this.ranch = null;
    Ranching.ensureRanchState(this);
    this.fortress = null;
    DwarfFortress.ensureFortressState(this);
    this.squadOrder = 'follow';
    this.preSiegePos = this.siegeBattleId = this.lastTacticalOrder = null;
    this.tacticalBar?.setPendingTargetMode(null);
    this._syncSquadOrderUi();
    if (this.tacticalBar) this.tacticalBar.selectedUnitIds = null;
    this.enemies = { surface: [], cavern: [], cavern_z2: [], cavern_z3: [], siege: [] };
    this.townNpcs = [];
    LivingWorld.stampTownsAndEcology(this);
    const csInit = ColonySim.ensureColonySimState(this);
    if (csInit && resolvedColonyStoryteller && ColonySim.STORYTELLERS[resolvedColonyStoryteller]) {
      csInit.storyteller = resolvedColonyStoryteller;
    }
    ColonySim.stampAncientDanger(this);
    connectFrontier(this);
    // The game instance survives title-screen restarts and co-op world changes.
    this.research = null;
    this.worldDepth = null;
    ResearchSystem.ensureResearchState(this);
    WorldDepthAndAi.ensureWorldDepthState(this);
    this.coreOverhaul = null;
    this.cultivationPath = null;
    this.nightWatch = this._watchSignal = null;
    this.frontierSites = [];
    this.weaponTempering = {};
    this.astrolabeCompassTarget = null;
    if (this.ui) this.ui._astrolabeSelection = null;
    CoreOverhaul.ensureCoreOverhaulState(this);
    CoreOverhaul.packStartingSupplies(this);
    this.projectiles = [];
    this.effects = [];
    this.particles = [];
    this.floats = [];
    this.lootDrops = [];
    this.starterCrates = [];
    this.ownedWeapons = [...(this.ownedEquip || ['wood_sword'])];

    // 自由沙盒模式启用出身特色开局加成（若已选定初创剧本则以剧本配置为主）
    if (!guided && !scDef) {
      if (origin === 'cultivator') {
        this.ownedEquip.push('steel_sword', 'jade_pendant');
        this.player.weapon = 'steel_sword';
        this.player.relic = 'jade_pendant';
        this.inv.pill_foundation = 1;
        this.player.cult = 65;
      } else if (origin === 'engineer') {
        this.unlockedTechs.push('metallurgy', 'steam_runes');
        this.inv.iron += 24;
        this.inv.copper += 18;
        this.inv.chip = 4;
        // #16 工程师初始钻机产线优先落盘于可入炉矿脉（iron/copper/coal_seam，避免 crystal_seam 卡炉），且绝不放在空草地上
        const w = this.worlds.surface;
        let drillTile = null;
        let fallbackDrillTile = null;
        for (let r = 4; r <= 32 && !drillTile; r++) {
          for (let dy = -r; dy <= r && !drillTile; dy++) {
            for (let dx = -r; dx <= r && !drillTile; dx++) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
              const cand = this._getTile(w, w.spawnX + dx, w.spawnY + dy, true);
              if (!cand || cand.building || cand.resource || cand.crop || cand.ruin || cand.landmark) continue;
              if (cand.ground === 'water' || cand.ground === 'ruin_wall' || cand.ground === 'void_space') continue;
              if (World.hasMountainRock?.(cand) || World.hasReservedFootprint?.(cand)) continue;
              if (!World.canPlaceStructure?.(cand, 'drill', w)) continue;
              if (typeof Factory.isSmeltableDrillVein === 'function') {
                if (Factory.isSmeltableDrillVein(cand, w)) {
                  drillTile = cand;
                } else if (!fallbackDrillTile && Factory.isValidDrillVein?.(cand, w)) {
                  fallbackDrillTile = cand;
                }
              } else if (Factory.isValidDrillVein?.(cand, w)) {
                drillTile = cand;
              }
            }
          }
        }
        if (!drillTile) drillTile = fallbackDrillTile;
        if (drillTile) {
          const sx = drillTile.x;
          const sy = drillTile.y;
          const canPlaceDemo = (tx, ty, bId) => {
            const t = this._getTile(w, tx, ty, true);
            if (!t || t.building || t.resource || t.crop || t.ruin || t.landmark) return null;
            if (t.ground === 'water' || t.ground === 'ruin_wall' || t.ground === 'void_space') return null;
            if (World.hasMountainRock?.(t) || World.hasReservedFootprint?.(t)) return null;
            if (typeof World.canPlaceStructure === 'function' && !World.canPlaceStructure(t, bId, w)) return null;
            return t;
          };
          drillTile.building = { id: 'drill', dir: 1, hp: 220, maxHp: 220 };
          this._markDirty(w, drillTile);
          const dirs = [[1, 0, 1], [-1, 0, 3], [0, 1, 2], [0, -1, 0]];
          let placedLine = false;
          for (const [vx, vy, dCode] of dirs) {
            const t1 = canPlaceDemo(sx + vx, sy + vy, 'belt');
            const t2 = canPlaceDemo(sx + vx * 2, sy + vy * 2, 'furnace');
            const t3 = canPlaceDemo(sx + vx * 3, sy + vy * 3, 'collector');
            if (t1 && t2 && t3) {
              drillTile.building.dir = dCode;
              t1.building = { id: 'belt', dir: dCode, hp: 80, maxHp: 80 };
              t2.building = { id: 'furnace', dir: dCode, hp: 240, maxHp: 240 };
              t3.building = { id: 'collector', dir: dCode, hp: 220, maxHp: 220 };
              this._markDirty(w, t1); this._markDirty(w, t2); this._markDirty(w, t3);
              placedLine = true;
              break;
            }
          }
          if (!placedLine) {
            for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
              const tColl = canPlaceDemo(sx + ox, sy + oy, 'collector');
              if (tColl) {
                tColl.building = { id: 'collector', dir: 1, hp: 220, maxHp: 220 };
                this._markDirty(w, tColl);
                break;
              }
            }
          }
          for (const [ox, oy] of [[0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]]) {
            const tWind = canPlaceDemo(sx + ox, sy + oy, 'wind_gen');
            if (tWind) {
              tWind.building = { id: 'wind_gen', dir: 1, hp: 180, maxHp: 180 };
              this._markDirty(w, tWind);
              break;
            }
          }
        }
      } else if (origin === 'farmer') {
        this.unlockedTechs.push('agriculture');
        this.inv.credits += 300;
        this.inv.seed_rice += 16;
        this.inv.seed_cyberwheat += 8;
        const w = this.worlds.surface;
        const fx = w.spawnX + 2;
        const fy = w.spawnY + 1;
        const ft = this._getTile(w, fx, fy, true);
        if (ft) { ft.building = { id: 'sprinkler', dir: 1, hp: 140, maxHp: 140 }; this._markDirty(w, ft); }
      } else if (origin === 'commander') {
        this.unlockedTechs.push('metallurgy', 'steam_runes');
        this.ownedEquip.push('rune_pistol', 'tac_robe');
        this.player.weapon = 'rune_pistol';
        this.player.armor = 'tac_robe';
        this.inv.ammo += 60;
        this.disciples.push(createDisciple(cx + 36, cy + 56, 'soldier', '秦九霄'));
        this.disciples.push(createDisciple(cx, cy + 68, 'soldier', '陆沉舟'));
      }
    }

    try { Entities.resetEntityNetIdSeq?.(); } catch (_) {}
    if (!this._suppressGuestIndependentSpawns) {
      spawnInitialEcosystem(this);
    }
    // 灵舟坠降/荒野初创剧本：生成随行灵宠 + 启动非阻塞火流星空投舱迫降与散落补给物资！
    let openingPetEntity = null;
    if (scDef) {
      const petSpec = (pet === undefined || pet === null) ? (scDef.petEnabled ? rollStartingPet(scDef.id) : null) : pet;
      if (petSpec && petSpec.speciesId && BEAST_SPECIES[petSpec.speciesId]) {
        const pb = createBeast(petSpec.speciesId, cx - 34, cy + 44, true);
        if (pb) {
          pb.name = petSpec.name || pb.name;
          this.beasts.push(pb);
          openingPetEntity = pb;
        }
      }
      if (scDef.dropPodLanding) {
        this._launchOpeningDropPods(scDef, cx, cy, openingPetEntity);
      } else if (Array.isArray(scDef.scatterDrops) && scDef.scatterDrops.length > 0) {
        const half = Math.ceil(scDef.scatterDrops.length / 2);
        Entities.spawnLootBurst?.(this, cx + 44, cy - 18, scDef.scatterDrops.slice(0, half), { maxAge: 180 });
        Entities.spawnLootBurst?.(this, cx - 44, cy - 22, scDef.scatterDrops.slice(half), { maxAge: 180 });
      }
      // 荒野剧本下自动将发光补给箱重命名为「坠落灵舱残骸」并贴近迫降空地
      if (scDef.dropPodLanding && Array.isArray(this.starterCrates) && this.starterCrates[0]) {
        this.starterCrates[0].name = '坠落灵舱残骸';
      }
    }
    try { Entities.resetTransientCombatState?.(this); } catch (err) { console.error('[LingShu NewGame ResetCombat]', err); }
    try { Factions.initFactionDiplomacy?.(this); } catch (_) {}
    try { Kinship.ensureKinshipState?.(this); } catch (_) {}
    this._celebratedMultiBlocks = new Set();
    try { Formation.evaluateSectFormation?.(this, true); } catch (_) {}
    try { this._refreshMultiBlockStructures(this.worlds?.surface, { announceNew: false }); } catch (_) {}
    try { Ecology.ensureEcologyState?.(this); } catch (_) {}
    try { PassSiege.ensurePassSiegeState?.(this); } catch (_) {}
    try { Traditions.ensureTraditionsState?.(this); } catch (_) {}
    try { Megastructures.ensureMegastructuresState?.(this); } catch (_) {}
    try { OrbitalDescent.ensureOrbitalDescentState?.(this); } catch (_) {}
    try { RaidDirector.ensureRaidDirectorState?.(this); } catch (_) {}
    try { Anatomy.ensureAnatomyState?.(this); } catch (_) {}
    try { ScavengeMod.ensureScavengeModState?.(this); } catch (_) {}
    try { Vehicles.ensureVehiclesState?.(this); } catch (_) {}
    try { Expeditions.ensureExpeditionState?.(this); } catch (_) {}
    try {
      this.farm = Farming.createFarmState();
      Farming.ensureFarmState(this);
    } catch (err) { console.error('[LingShu NewGame Farming]', err); }
    try {
      this.farmEconomy = FarmEconomy.createEconomyState();
      FarmEconomy.ensureEconomyState(this);
      FarmEconomy.generateDailyOffers(this, this.day || 1);
    } catch (err) { console.error('[LingShu NewGame FarmEconomy]', err); }
    try { ColonyZones.resetColonyState?.(this); } catch (err) { console.error('[LingShu NewGame ColonyZones]', err); }
    try { SandboxFusion.resetSandboxFusionState?.(this); } catch (err) { console.error('[LingShu NewGame SandboxFusion]', err); }
    try { Entities.ensureRiftPortalPos?.(this); } catch (_) {}
    if (!this.riftPortalPos && this.worlds?.surface) {
      const ptx = this.worlds.surface.spawnX ?? 44;
      const pty = (this.worlds.surface.spawnY ?? 44) - 6;
      this.riftPortalPos = { tx: ptx, ty: pty, x: ptx * TILE_SIZE + 16, y: pty * TILE_SIZE + 16 };
    }
    this._initBackpack(guided);
    // v3.1.0 开局即战：默认手持灵剑，左键立即挥砍/砸东侧补给箱；按 [5] 切灵稻种一键播种！
    if (guided) {
      const wepIdx = this.backpackSlots.findIndex((s, i) => i < 10 && s?.type === 'weapon');
      if (wepIdx >= 0) this.activeHotbar = wepIdx;
    }

    this.camera.x = cx;
    this.camera.y = cy;
    this.camera.zoom = DEFAULT_CAMERA_ZOOM;
    this.running = true;
    this.audio.startBgm();
    this.ui.showGameHud();
    this.ui?.renderPendingLetters?.();
    this.ui.updateHud();
    const landingLabel = planetBiomeName || siteDef.name;
    this.addLog(
      scDef
        ? `【${sectName}】· ${scDef.name}（${stDef.name} / ${landingLabel}${coordText ? ` ${coordText}` : ''}）于灵枢历元年启程！`
        : (guided
          ? `灵枢历元年，${playerName}在残火旁初醒，重建【${sectName}】！`
          : `【${sectName}】启程！掌门 ${playerName} 踏入灵域！`),
      'gold'
    );
    if (scDef && !ngPlus) {
      const openingToastText = scDef.dropPodLanding
        ? `${scDef.name}！灵舱迫降青云，清点散落物资并打开【营造】安营立宗`
        : `${scDef.name}！荒野初立，伐竹生火、开垦灵田，书写你的宗门史诗`;
      if (!skipPrologue) {
        playOpeningPrologue(this, () => {
          this._showEntryControlsGuide(7500);
          this.toast(openingToastText, 'good');
        }, {
          eyebrow: `${scDef.name} · ${landingLabel}${coordText ? ` (${coordText})` : ''}`,
          title: `${sectName} · ${scDef.dropPodLanding ? '灵舱着陆' : '荒野初立'}`,
          subtitle: `地图策略：${mapStrategyName || siteDef.name} · 天机：${stDef.name}（${dfDef.name}）`,
          durationMs: 2400,
        });
      } else {
        this._showEntryControlsGuide(7500);
        this.toast(openingToastText, 'good');
      }
      try {
        Strategy.notifyMilestoneOrNarration?.(this, buildOpeningChronicleNotice(this, this.openingConfig));
      } catch (_) {}
    } else if (!this.tutorialDone && !ngPlus) {
      if (!skipPrologue) {
        // v3.1.0 开局 0.5s 极速直进实战（零阻塞 1.8s 水墨标题淡入，绝不弹阻塞文字墙！）
        playOpeningPrologue(this, () => this._showEntryControlsGuide(7500));
      } else {
        this._showEntryControlsGuide(7500);
      }
      this.addLog('东侧旧箱还有鞣皮和木料，可打制角弓或缝制储物袋。', 'good');
    } else if (ngPlus) {
      this._showEntryControlsGuide(7500);
      this.toast(`✦ 轮回飞升【${ngPlus.title || `第${ngPlus.cycle}世`}】已启程！`, 'good');
      this.addLog(`✦ 轮回新纪元：${playerName}携法则开启【${ngPlus.title || `第${ngPlus.cycle}世`}】！`, 'gold');
    } else {
      this.addLog('旧箱在营地外围。取出鞣皮和木料，再决定制弓还是扩容。', 'good');
    }
  }

  _launchOpeningDropPods(scDef, cx, cy, petEntity = null) {
    this.openingDropPods = [];
    this.openingScorchMarks = [];
    const lines = Array.isArray(scDef?.arrivalLines) && scDef.arrivalLines.length
      ? scDef.arrivalLines
      : ['舱门弹开了！先清点物资支起篝火！'];
    // 1) 掌门主舱率先呼啸着陆（0.45s 落地，不锁操作！）
    this.openingDropPods.push({
      kind: 'founder',
      x: cx,
      y: cy,
      delay: 0.0,
      duration: 0.48,
      elapsed: 0,
      landed: false,
      shockTimer: 0,
      label: this.player?.name || '掌门',
    });
    // 2) 每位掷骰门人搭乘独立逃生灵舱错峰迫降，落地瞬间弹开舱门现身并冒出开场台词！
    (this.disciples || []).forEach((d, idx) => {
      if (!d) return;
      d._podLanding = true;
      this.openingDropPods.push({
        kind: 'disciple',
        disciple: d,
        line: lines[idx % lines.length],
        x: d.x,
        y: d.y,
        delay: 0.25 + idx * 0.34,
        duration: 0.82,
        elapsed: 0,
        landed: false,
        shockTimer: 0,
        label: d.name,
      });
    });
    // 3) 随行灵宠灵舱
    if (petEntity) {
      petEntity._podLanding = true;
      this.openingDropPods.push({
        kind: 'pet',
        pet: petEntity,
        x: petEntity.x,
        y: petEntity.y,
        delay: 0.52,
        duration: 0.85,
        elapsed: 0,
        landed: false,
        shockTimer: 0,
        label: petEntity.name || '随行灵宠',
      });
    }
    // 4) 2~3 个物资补给舱散落空地四周，着陆后直接爆出可拾取物理物资包！
    const drops = Array.isArray(scDef?.scatterDrops) ? scDef.scatterDrops : [];
    const supplyOffsets = [[74, -22], [-72, -16], [16, -68]];
    if (drops.length > 0) {
      const podCount = Math.min(supplyOffsets.length, Math.max(1, Math.ceil(drops.length / 3)));
      const chunkSize = Math.ceil(drops.length / podCount);
      for (let i = 0; i < podCount; i++) {
        const slice = drops.slice(i * chunkSize, (i + 1) * chunkSize);
        if (!slice.length) continue;
        const [ox, oy] = supplyOffsets[i];
        this.openingDropPods.push({
          kind: 'supply',
          drops: slice,
          x: cx + ox,
          y: cy + oy,
          delay: 0.65 + i * 0.32,
          duration: 0.86,
          elapsed: 0,
          landed: false,
          shockTimer: 0,
          label: '灵舱补给',
        });
      }
    }
  }

  _updateOpeningDropPods(dt) {
    const step = Math.min(0.08, Math.max(0, Number(dt) || 0.016));
    const pods = this.openingDropPods || [];
    for (let i = pods.length - 1; i >= 0; i--) {
      const pod = pods[i];
      if (!pod) { pods.splice(i, 1); continue; }
      pod.elapsed += step;
      if (!pod.landed) {
        const activeT = pod.elapsed - (pod.delay || 0);
        if (activeT >= (pod.duration || 0.8)) {
          pod.landed = true;
          pod.shockTimer = 0.65;
          this.openingScorchMarks.push({
            x: pod.x,
            y: pod.y,
            kind: pod.kind,
            smokeTimer: 16,
            age: 0,
          });
          if (this.openingScorchMarks.length > 12) this.openingScorchMarks.shift();
          this.addScreenShake?.(pod.kind === 'founder' ? 4.2 : 2.6);
          try { this.audio?.play?.(pod.kind === 'founder' ? 'gong' : 'hit'); } catch (_) {}
          this.spawnParticles?.(pod.x, pod.y, '#e8cf8c', 12, { gravity: 140, vyBias: -95, size: 3, speed: 1.1 });
          this.spawnParticles?.(pod.x, pod.y, '#52cfbe', 8, { gravity: 75, vyBias: -65, size: 2, speed: 0.85 });
          this.spawnParticles?.(pod.x, pod.y + 4, '#6b6458', 10, { gravity: 90, vyBias: -45, size: 3, speed: 0.75 });
          if (pod.kind === 'disciple' && pod.disciple) {
            pod.disciple._podLanding = false;
            pod.disciple.bubble = pod.line || '舱门弹开了！';
            pod.disciple.bubbleTimer = 6.5;
            pod.disciple.state = '初抵整备';
            this.spawnFloat?.(pod.x, pod.y - 22, `${pod.disciple.name} 平安着陆`, '#8ef0d8');
          } else if (pod.kind === 'pet' && pod.pet) {
            pod.pet._podLanding = false;
            this.spawnFloat?.(pod.x, pod.y - 20, `${pod.pet.name} 跃出灵舱`, '#f5d493');
          } else if (pod.kind === 'supply' && Array.isArray(pod.drops)) {
            Entities.spawnLootBurst?.(this, pod.x, pod.y, pod.drops, { maxAge: 180 });
            this.spawnFloat?.(pod.x, pod.y - 18, '补给舱坠落 · 物资散落', '#e8cf8c');
          }
        }
      } else {
        pod.shockTimer = Math.max(0, (pod.shockTimer || 0) - step);
        if (pod.shockTimer <= 0) {
          pods.splice(i, 1);
        }
      }
    }
    const marks = this.openingScorchMarks || [];
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (!m) continue;
      m.age = (m.age || 0) + step;
      if (m.smokeTimer > 0) m.smokeTimer = Math.max(0, m.smokeTimer - step);
    }
  }

  applyNgPlusRebirth(ngPlus) {
    if (!ngPlus || typeof ngPlus !== 'object') return false;
    const savedMeta = {
      sectName: this.sectName || '太初天工宗',
      playerName: this.player?.name || '林玄机',
      origin: this.chosenOrigin || 'cultivator',
      bestiaryKills: { ...(this.bestiaryKills || {}) },
      loadoutPresets: Array.isArray(this.loadoutPresets) ? this.loadoutPresets.slice(0, 3) : [null, null, null],
      favoriteRecipes: Array.isArray(this.favoriteRecipes) ? [...this.favoriteRecipes] : [],
      realmBestDepth: Number(this.realmBestDepth || 0),
      customBlueprints: typeof Blueprints.sanitizeCustomBlueprints === 'function'
        ? Blueprints.sanitizeCustomBlueprints(this.customBlueprints)
        : (Array.isArray(this.customBlueprints) ? JSON.parse(JSON.stringify(this.customBlueprints)).slice(0, 24) : []),
    };
    this.startNewGame({
      sectName: savedMeta.sectName,
      playerName: savedMeta.playerName,
      origin: savedMeta.origin,
      guided: false,
      skipPrologue: true,
      ngPlus,
    });
    this.bestiaryKills = savedMeta.bestiaryKills;
    this.loadoutPresets = savedMeta.loadoutPresets;
    this.favoriteRecipes = savedMeta.favoriteRecipes;
    this.realmBestDepth = savedMeta.realmBestDepth;
    this.customBlueprints = typeof Blueprints.sanitizeCustomBlueprints === 'function'
      ? Blueprints.sanitizeCustomBlueprints(savedMeta.customBlueprints)
      : savedMeta.customBlueprints;
    this._cosmicTradeTreaty = null;
    this.tradeTreaties = {};
    this.visitingCaravan = null;
    this._nextCaravanDay = 0;
    this._lastCaravanDay = 0;
    this._oathResonanceReady = false;
    this._oathResonanceTimer = 0;
    this._oathResonanceNames = [];
    this.sectMemories = [];
    if (ngPlus.carriedRelicId && this.cosmos) {
      if (!Array.isArray(this.cosmos.relics)) this.cosmos.relics = [];
      if (!this.cosmos.relics.includes(ngPlus.carriedRelicId)) {
        this.cosmos.relics.push(ngPlus.carriedRelicId);
      }
    }
    if (ngPlus.carriedLawId === 'twin_titans') {
      this.addItem('realm_core', 1);
    }
    this.audio.play('gong');
    this.ui?.updateHud?.();
    this.saveGame('autosave', { auto: true });
    return true;
  }

  getCurrentWorld() {
    return this.worlds[this.activeLayer];
  }

  _getTile(world, tx, ty, create = false) {
    if (!world) return null;
    if (typeof World.getTile === 'function') return World.getTile(world, tx, ty, create);
    return world.tiles?.[ty]?.[tx] || null;
  }

  _markDirty(world, tile) {
    if (world && tile && typeof World.markTileDirty === 'function') {
      World.markTileDirty(world, tile);
    }
  }

  recallToSectHome() {
    if (!this.running || !this.player || !this.worlds?.surface) return;
    if (this.activeLayer === 'siege') {
      this.toast('攻城战中无法缩地回宗，请点击【鸣金收兵】撤回本宗！', 'warn');
      return;
    }
    const mirror = EQUIPMENT.relics[this.player.relic]?.recallEnabled === true;
    this._cancelTransientActions();
    this.afterimages = [];
    this.telegraphs = [];
    this.projectiles = [];
    this.player.seatedAtPalace = false;
    this.activeLayer = 'surface';
    this._lastSimLayer = 'surface';
    const w = this.worlds.surface;
    const homeX = (w.spawnX ?? 44) * TILE_SIZE + 16;
    const homeY = (w.spawnY ?? 44) * TILE_SIZE + 16;
    this.spawnParticles(this.player.x, this.player.y, '#57c4ad', 14);
    this.player.x = homeX;
    this.player.y = homeY;
    if (mirror) {
      // 归宗镜落点立即定身，不继承野外击退、冲刺或未释放的蓄力，也不扣灵气。
      this.player.kbVx = this.player.kbVy = this.player.dashTimer = this.player.attackBuffer = 0;
      this.spawnFloat(homeX, homeY - 26, '缩地归宗', '#8ce8db');
    }
    this.camera.x = homeX;
    this.camera.y = homeY;
    // 将骑乘或跟随状态下的灵兽与征召护卫一并带回宗门广场
    for (const b of (this.beasts || [])) {
      if (b && b.tamed && b.hp > 0 && !b.away && !b.onExpedition && !BEAST_SPECIES[b.speciesId]?.penAnimal &&
          (b.id === this.player.mountId || this.squadOrder === 'follow')) {
        b.x = homeX + (Math.random() - 0.5) * 36;
        b.y = homeY + 18 + (Math.random() - 0.5) * 24;
      }
    }
    for (const d of (this.disciples || [])) {
      if (d && d.hp > 0 && d.drafted && Math.hypot(d.x - homeX, d.y - homeY) > 640) {
        d.x = homeX + (Math.random() - 0.5) * 56;
        d.y = homeY + 26 + (Math.random() - 0.5) * 28;
        d.moveTarget = null;
      }
    }
    this.spawnParticles(homeX, homeY, '#e6bc66', 18);
    this.spawnParticles(homeX, homeY, '#57c4ad', 12);
    this.audio.play('magic');
    this.toast(mirror ? '归宗镜已将你送回宗门广场。' : '缩地成寸，已返回宗门广场！', 'good');
    this.ui.updateHud();
    return true;
  }

  damagePlayer(damage, { source } = {}) {
    Entities.damagePlayerFromBoss(this, source, damage);
  }

  getCurrentEnemies() {
    return this.enemies[this.activeLayer] || [];
  }

  hasTech(id) {
    return this.unlockedTechs.includes(id);
  }

  hasPolicy(id) {
    return this.activePolicies.includes(id);
  }

  unloadOrbitalFreight(cargo) {
    Entities.spawnLootBurst(this, this.player.x, this.player.y, cargo, {
      layer: this.activeLayer, skipBlessingDouble: true, pickupDelay: 1.6,
    });
  }

  addItem(id, amt, opts = null) {
    const prev = Math.floor(this.inv[id] || 0);
    if (opts?.ranchLoot) {
      // 猎获和屠宰只记一次库存与批次，不生成农产合约凭据。
      const batch = FarmEconomy.recordProduction(this, { itemId: id, quantity: amt, source: 'legacy' });
      if (!batch.ok) return false;
    } else {
      this.inv[id] = (this.inv[id] || 0) + amt;
    }
    const next = Math.floor(this.inv[id] || 0);
    if (amt > 0 && typeof id === 'string' && id && this.stats && typeof this.stats === 'object') {
      (this.stats.pastoralDiscovered ??= {})[id] = true;
    }
    if (amt > 0 && SandboxFusion.PERISHABLE_ITEMS?.includes(id)) {
      SandboxFusion.blendFreshnessOnGain?.(this, id, amt);
    }
    if (!opts?.ranchLoot && ((prev <= 0 && next > 0) || (prev > 0 && next <= 0))) {
      this.syncBackpack();
    }
  }

  canAffordCost(cost) {
    for (const [k, v] of Object.entries(cost || {})) {
      if ((this.inv[k] || 0) < v) return false;
    }
    return true;
  }

  canAffordBuilding(bId) {
    if (bId === '__demolish__' || this._devFreeBuild) return true;
    const def = BUILDINGS[bId];
    if (!def) return false;
    if (this.controlMode === 'colony' && this.disciples?.some(d => d.hp > 0 && d.role === 'worker')) {
      return this.canAffordCost(def.cost);
    }
    return Object.entries(def.cost || {}).every(([id, n]) => CoreOverhaul.accessibleUnits(this, id) >= n);
  }

  consumeCost(cost) {
    if (!this.canAffordCost(cost)) return false;
    let zeroed = false;
    for (const [k, v] of Object.entries(cost || {})) {
      this.inv[k] -= v;
      if (Math.floor(this.inv[k] || 0) <= 0) zeroed = true;
    }
    if (zeroed) this.syncBackpack();
    return true;
  }

  _refundCost(cost) {
    if (!cost || typeof cost !== 'object') return;
    let changed = false;
    for (const [k, v] of Object.entries(cost)) {
      const amt = Number(v);
      if (!Number.isFinite(amt) || amt <= 0) continue;
      this.inv[k] = (Number(this.inv[k]) || 0) + amt;
      changed = true;
    }
    if (changed) this.syncBackpack?.();
  }

  depositPocketToWarehouse(opts = {}) {
    return CoreOverhaul.depositPocketToWarehouse(this, opts);
  }

  upgradePouchTier(opts = {}) {
    return CoreOverhaul.upgradePouchTier(this, opts);
  }

  refineIndustrialLubricant(opts = {}) {
    return CoreRegistry.dispatchNetCommand(this, 'factory:lubricate', { sourceId: opts.sourceId });
  }

  getBreakthroughStatus() {
    return CoreOverhaul.evaluateBreakthroughRequirements(this);
  }

  toast(msg, kind = '') { this.ui.toast(msg, kind); }
  addLog(msg, kind = '') { this.ui.addLogEntry(msg, kind); }

  spawnFloat(x, y, text, color = '#fff') {
    queueFieldText(this, x, y, text, color);
  }

  showReceipt(drop, quantity, name) {
    receiveNotice(this, drop, quantity, name);
  }

  addScreenShake(amt) {
    if (this.a11y?.noScreenShake) return;
    if (!Number.isFinite(amt) || amt <= 0) return;
    this.screenShake = Math.min(14, Math.max(this.screenShake || 0, amt));
  }

  _loadA11yFromStorage() {
    const def = {
      reducedFlash: false,
      noScreenShake: false,
      lowFx: false,
      fontScale: 100,
      gpuEnabled: true,
      showFps: false,
    };
    try {
      const raw = localStorage.getItem('lingshu_a11y');
      const parsed = raw ? JSON.parse(raw) : null;
      const gpuRaw = localStorage.getItem('lingshu_gpu_enabled');
      const fpsRaw = localStorage.getItem('lingshu_show_fps');
      const gpuVal = (parsed && typeof parsed.gpuEnabled === 'boolean')
        ? parsed.gpuEnabled
        : (gpuRaw !== null ? gpuRaw !== '0' && gpuRaw !== 'false' : true);
      const fpsVal = (parsed && typeof parsed.showFps === 'boolean')
        ? parsed.showFps
        : (fpsRaw === '1' || fpsRaw === 'true');
      return {
        reducedFlash: !!parsed?.reducedFlash,
        noScreenShake: !!parsed?.noScreenShake,
        lowFx: !!parsed?.lowFx,
        fontScale: [100, 110, 120].includes(Number(parsed?.fontScale)) ? Number(parsed.fontScale) : 100,
        gpuEnabled: gpuVal,
        showFps: fpsVal,
      };
    } catch (_) {
      return def;
    }
  }

  setA11yOption(key, value) {
    if (!this.a11y || typeof this.a11y !== 'object') this.a11y = this._loadA11yFromStorage();
    if (key === 'fontScale') {
      this.a11y.fontScale = [100, 110, 120].includes(Number(value)) ? Number(value) : 100;
    } else if (['reducedFlash', 'noScreenShake', 'lowFx', 'gpuEnabled', 'showFps'].includes(key)) {
      this.a11y[key] = !!value;
    }
    try {
      localStorage.setItem('lingshu_a11y', JSON.stringify(this.a11y));
      if (key === 'gpuEnabled') localStorage.setItem('lingshu_gpu_enabled', this.a11y.gpuEnabled ? '1' : '0');
      if (key === 'showFps') localStorage.setItem('lingshu_show_fps', this.a11y.showFps ? '1' : '0');
    } catch (_) {}
    this.applyA11ySettings();
  }

  applyA11ySettings() {
    const a = this.a11y || { reducedFlash: false, noScreenShake: false, lowFx: false, fontScale: 100, gpuEnabled: true, showFps: false };
    if (a.noScreenShake) this.screenShake = 0;
    if (a.reducedFlash && this.damageVignette > 0.28) this.damageVignette = 0.28;
    document.body.classList.toggle('a11y-reduced-flash', !!a.reducedFlash);
    document.body.classList.toggle('a11y-low-fx', !!a.lowFx);
    document.body.classList.toggle('a11y-scale-110', a.fontScale === 110);
    document.body.classList.toggle('a11y-scale-120', a.fontScale === 120);
    this.ui?.updateFpsBadge?.(true);
  }

  // ===== v3.3.0 WebGL2 GPU 硬件加速挂载与真机性能遥测 =====
  _isGpuCurrentlyActive() {
    if (!this.renderer || this.renderer.gpuEnabled === false) return false;
    if (typeof this.renderer.isGpuActive === 'function') return !!this.renderer.isGpuActive();
    if (typeof this.renderer.gpu?.isActive === 'function') return !!this.renderer.gpu.isActive();
    return Boolean(this.renderer.gpuActive);
  }

  _syncGpuCanvasVisibility(forceHide = false) {
    const gc = this.gpuCanvas || document.getElementById('gpuCanvas');
    if (!gc) return;
    this.gpuCanvas = gc;
    const show = !forceHide && this.a11y?.gpuEnabled !== false && this.renderer?.gpuEnabled !== false;
    const targetVis = show ? 'visible' : 'hidden';
    if (gc.style.visibility !== targetVis) gc.style.visibility = targetVis;
  }

  _syncCanvasSizes() {
    const w = Math.max(1, window.innerWidth || 1280);
    const h = Math.max(1, window.innerHeight || 720);
    try { this.renderer?.resize?.(w, h); } catch (_) {}
    try {
      if (typeof this.renderer?.resizeGpu === 'function') {
        this.renderer.resizeGpu(w, h);
      } else if (this.renderer?.gpu && typeof this.renderer.gpu.resize === 'function' && this.renderer.gpu.isActive?.()) {
        this.renderer.gpu.resize(w, h);
      }
    } catch (_) {}
  }

  async _initGpuRenderer() {
    const gc = this.gpuCanvas || document.getElementById('gpuCanvas');
    this.gpuCanvas = gc;
    const wantGpu = this.a11y?.gpuEnabled !== false;
    if (this.renderer) {
      if (typeof this.renderer.setGpuEnabled === 'function') {
        try { this.renderer.setGpuEnabled(wantGpu); } catch (_) {}
      } else {
        this.renderer.gpuEnabled = wantGpu;
      }
    }
    this._syncGpuCanvasVisibility(!wantGpu);
    if (!wantGpu || !gc || typeof this.renderer?.initGpu !== 'function') {
      this._syncCanvasSizes();
      this.ui?.updateFpsBadge?.(true);
      return false;
    }
    if (this._gpuInitPromise) return this._gpuInitPromise;
    this._gpuInitPromise = (async () => {
      try {
        const res = await this.renderer.initGpu(gc);
        this._gpuInitDone = true;
        this._syncCanvasSizes();
        this._syncGpuCanvasVisibility(this.a11y?.gpuEnabled === false);
        this.ui?.updateFpsBadge?.(true);
        if (this.ui?.currentModal === 'oracle' && this.ui?.currentTab === 'settings') {
          this.ui.renderModal();
        }
        return Boolean(res !== false && this._isGpuCurrentlyActive());
      } catch (_) {
        this._gpuInitDone = true;
        if (this.renderer) this.renderer.gpuEnabled = false;
        this._syncGpuCanvasVisibility(true);
        this.ui?.updateFpsBadge?.(true);
        return false;
      } finally {
        this._gpuInitPromise = null;
      }
    })();
    return this._gpuInitPromise;
  }

  async setGpuEnabled(enabled) {
    const next = !!enabled;
    this.setA11yOption('gpuEnabled', next);
    if (this.renderer) {
      if (typeof this.renderer.setGpuEnabled === 'function') {
        try { this.renderer.setGpuEnabled(next); } catch (_) {}
      } else {
        this.renderer.gpuEnabled = next;
      }
    }
    this._syncGpuCanvasVisibility(!next);
    if (next && !this._isGpuCurrentlyActive() && typeof this.renderer?.initGpu === 'function') {
      await this._initGpuRenderer();
    } else {
      this._syncCanvasSizes();
    }
    this.ui?.updateFpsBadge?.(true);
    return this._isGpuCurrentlyActive();
  }

  setShowFps(enabled) {
    this.setA11yOption('showFps', !!enabled);
    this.ui?.updateFpsBadge?.(true);
    return !!this.a11y?.showFps;
  }

  _recordFrameMetrics(now, renderMs = 0) {
    const t = this._perfTelemetry;
    if (!t) return;
    if (t.lastNow > 0) {
      const rafMs = Math.max(0.1, now - t.lastNow);
      const clampedRaf = Math.min(250, rafMs);
      t.frameMs = t.frameMs * 0.88 + clampedRaf * 0.12;
      const instFps = 1000 / Math.max(1, clampedRaf);
      t.fps = t.fps * 0.88 + Math.min(240, instFps) * 0.12;
      if (rafMs > t.maxRafMs) t.maxRafMs = rafMs;
    }
    t.lastNow = now;
    if (Number.isFinite(renderMs) && renderMs >= 0) {
      t.renderMs = t.renderMs * 0.86 + renderMs * 0.14;
    }
    if (this.a11y?.showFps && (now - t.lastUiAt) >= 250) {
      t.lastUiAt = now;
      this.ui?.updateFpsBadge?.(false);
    }
  }

  getPerfStats() {
    const t = this._perfTelemetry || { fps: 60, frameMs: 16.6, renderMs: 0, maxRafMs: 0 };
    const gpuEnabled = this.a11y?.gpuEnabled !== false && this.renderer?.gpuEnabled !== false;
    const gpuActive = this._isGpuCurrentlyActive();
    let gpuStats = null;
    try {
      gpuStats = this.renderer?.getGpuStats?.() || this.renderer?.gpu?.getStats?.() || null;
    } catch (_) {}
    const rawBackend = String(gpuStats?.backend || this.renderer?.gpu?.backend || '').toLowerCase();
    const backendLabel = gpuActive
      ? (rawBackend === 'webgl2' ? 'WebGL2' : ((rawBackend === 'webgl1' || rawBackend === 'webgl') ? 'WebGL1' : 'Canvas2D'))
      : 'Canvas2D';
    return {
      fps: Math.round(t.fps || 0),
      frameMs: Number((t.frameMs || 0).toFixed(2)),
      renderMs: Number((t.renderMs || 0).toFixed(2)),
      maxRafMs: Number((t.maxRafMs || 0).toFixed(1)),
      gpuEnabled,
      gpuActive,
      backend: backendLabel,
      gpuStats,
    };
  }

  // ===== v3.3.0 筑基蓄力青莲剑气 + 金丹御剑凌波 + 0→7 全境界突破统一入口 =====
  _canChargeSwordWave() {
    const p = this.player;
    if (!this.running || !p || p.downed || (p.hp || 0) <= 0) return false;
    if ((p.realm || 0) < 3) return false;
    if (this.speed <= 0 || this.ui?.currentModal || this.ui?.radialWheelOpen || this.ui?.isRiftBlessingPickerOpen?.() || this.activeEvent || this.npcDialogueOpen) return false;
    if (this.controlMode !== 'rpg' || this.buildSelection || this.activeEdictSelection || this.activeMegaSelection || this.blueprintCaptureBox || this._gunnerVehiclePeer) return false;
    if (this.fishingMini?.active || this.fishing?.active || isSpaceBattleActive(this) || Realm?.isSecretRealmActive?.(this)) return false;
    const slot = this.getActiveSlot?.();
    if (!slot || slot.type !== 'weapon' || typeof slot.id !== 'string') return false;
    const wDef = EQUIPMENT.weapons?.[slot.id];
    if (!wDef || wDef.type === 'ranged') return false;
    return Boolean(wDef.canChargeSwordWave === true || CHARGE_SWORD_WAVE_WEAPONS.has(slot.id));
  }

  _resetSwordCharge() {
    this._leftChargeArmed = false;
    if (this.player) {
      this.player.chargeTime = 0;
      this.player.chargeRatio = 0;
    }
  }

  _releaseChargedSwordWave() {
    const held = Number(this.player?.chargeTime || 0);
    const armed = !!this._leftChargeArmed;
    this._resetSwordCharge();
    if (!armed || held < 0.35 || !this._canChargeSwordWave()) return { ok: false, reason: 'not_charged', held };
    this._updateMouseWorld();
    if (typeof Entities.releaseChargeSwordWave === 'function') {
      if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(true);
      const res = this._withDevOneHitBuff(() => Entities.releaseChargeSwordWave(this, this.mouse.worldX, this.mouse.worldY));
      if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(true);
      this.ui?.updateHud?.();
      return (res && typeof res === 'object') ? res : { ok: Boolean(res !== false), held };
    }
    return { ok: false, reason: 'unavailable', held };
  }

  toggleSwordFlight() {
    const p = this.player;
    if (!this.running || !p) return { ok: false, reason: 'not_running' };
    if ((p.realm || 0) < 4) return { ok: false, reason: 'realm_locked' };
    if (this.speed <= 0) return { ok: false, reason: 'paused' };
    if (this.ui?.currentModal || this.ui?.isRiftBlessingPickerOpen?.() || this.activeEvent || this.npcDialogueOpen) {
      return { ok: false, reason: 'ui_blocked' };
    }
    if (p.downed || (p.hp || 0) <= 0) return { ok: false, reason: 'not_ready' };
    if (isSpaceBattleActive(this) || Realm?.isSecretRealmActive?.(this)) return { ok: false, reason: 'wrong_mode' };
    let res = null;
    if (typeof Entities.toggleSwordFlight === 'function') {
      res = Entities.toggleSwordFlight(this);
    } else {
      // 安全兜底（若实体御剑函数尚未导出，避免异常并维持状态可读）
      if (p.swordFlight) {
        p.swordFlight = false;
        this.toast('收剑落地', 'good');
        res = { ok: true, active: false };
      } else if ((p.qi || 0) < 8) {
        this.toast('灵气不足，无法御剑凌波', 'warn');
        res = { ok: false, reason: 'no_qi', active: false };
      } else {
        p.swordFlight = true;
        this.audio?.play?.('sword_flight');
        this.toast('金丹御剑凌波！可自由踏剑越水，按 [V] 收剑落地', 'good');
        res = { ok: true, active: true };
      }
    }
    this.ui?.updateHud?.();
    return (res && typeof res === 'object') ? res : { ok: Boolean(res), active: !!p.swordFlight };
  }

  attemptBreakthrough() {
    return CoreRegistry.dispatchNetCommand(this, 'cultivation:advance', { realm: this.player?.realm });
  }

  _advanceRealm() {
    const p = this.player;
    if (!this.running || !p) return { ok: false, reason: 'not_running' };
    const maxRealmIdx = Math.max(0, REALMS.length - 1);
    const prevRealm = Math.max(0, Math.min(maxRealmIdx, Math.floor(Number(p.realm) || 0)));
    p.realm = prevRealm;
    if (prevRealm >= maxRealmIdx) {
      return { ok: false, reason: 'max_realm', realm: prevRealm };
    }
    const curDef = REALMS[prevRealm] || REALMS[0];
    if ((Number(p.cult) || 0) < (curDef?.reqCult || 0)) {
      Entities.triggerBreakthrough?.(this);
      return { ok: false, reason: 'insufficient_cult', realm: prevRealm };
    }
    Entities.triggerBreakthrough?.(this);
    evaluateTutorial(this);
    const nextRealm = Math.max(0, Math.min(maxRealmIdx, Math.floor(Number(p.realm) || 0)));
    p.realm = nextRealm;
    if (nextRealm > prevRealm) {
      try { RealmPowers.ensureState?.(this); } catch (_) {}
      const milestoneHints = {
        3: '筑基新悟：解锁长按左键「青莲剑气」与 [R] 境界神通·裂岩剑气！',
        4: '金丹大道：解锁 [V] 御剑凌波踏水飞行与 [R] 裂地灵震！',
        5: '元婴化灵：解锁 [R] 一剑断江蒸河取鱼！',
        6: '化神天尊：解锁 [R] 缩地瞬步！',
        7: '登临【赛博飞升】绝巅，万象大道圆融贯通！',
      };
      if (milestoneHints[nextRealm]) {
        this.addLog?.(milestoneHints[nextRealm], 'gold');
      }
      this.ui?.updateHud?.();
      return { ok: true, prevRealm, realm: nextRealm, realmName: REALMS[nextRealm]?.name || '' };
    }
    this.ui?.updateHud?.();
    return { ok: false, reason: 'unchanged', realm: nextRealm };
  }

  triggerOverclock() {
    if (!this.running || !this.player) return false;
    if (typeof Entities.triggerTechOverclock === 'function') {
      const res = Entities.triggerTechOverclock(this);
      this.ui?.updateHud?.();
      return !!(res && typeof res === 'object' ? res.ok : res);
    }
    this.toast('天工超频模块准备中，请稍候片刻！', 'warn');
    return false;
  }

  enterSecretRealm(themeId = 'sword_ruin', opts = {}) {
    if (!this.running || !this.player) return null;
    this._cancelTransientActions();
    this.telegraphs = [];
    this.projectiles = [];
    this.fishingMini = null;
    document.getElementById('fishingMiniWidget')?.classList.add('hidden');
    if (typeof Realm?.enterSecretRealm !== 'function') {
      this.toast('秘境古阵引擎尚未就绪，请稍候片刻！', 'warn');
      return null;
    }
    const res = Realm.enterSecretRealm(this, themeId, opts);
    if (res) this._wasInSecretRealm = true;
    return res;
  }

  saveLoadoutPreset(idx) {
    if (!this.player || idx < 0 || idx > 2) return false;
    if (!Array.isArray(this.loadoutPresets) || this.loadoutPresets.length < 3) {
      this.loadoutPresets = [null, null, null];
    }
    const scrolls = (this.backpackSlots || [])
      .slice(0, 10)
      .filter(s => s?.type === 'item' && ITEMS[s.id]?.cat === 'scroll')
      .map(s => s.id);
    const names = ['配装一', '配装二', '配装三'];
    this.loadoutPresets[idx] = {
      name: names[idx],
      weapon: this.player.weapon || 'wood_sword',
      armor: this.player.armor || 'cloth_robe',
      relic: this.player.relic || null,
      scrolls,
    };
    this.audio.play('click');
    const wName = EQUIPMENT.weapons[this.player.weapon]?.name || '灵剑';
    this.toast(`已保存【${names[idx]}】：${wName}${scrolls.length ? ` + ${scrolls.length}道卷轴` : ''}！`, 'good');
    return true;
  }

  applyLoadoutPreset(idx) {
    if (!this.player || idx < 0 || idx > 2) return false;
    const preset = this.loadoutPresets?.[idx];
    if (!preset) {
      this.toast(`请先保存【配装${['一', '二', '三'][idx]}】！`, 'warn');
      return false;
    }
    if (preset.weapon && this.ownedEquip?.includes(preset.weapon) && EQUIPMENT.weapons[preset.weapon]) {
      this.player.weapon = preset.weapon;
    }
    if (preset.armor && this.ownedEquip?.includes(preset.armor) && EQUIPMENT.armors[preset.armor]) {
      this.player.armor = preset.armor;
    }
    if (preset.relic && this.ownedEquip?.includes(preset.relic) && EQUIPMENT.relics[preset.relic]) {
      this.player.relic = preset.relic;
    } else if (preset.relic === null) {
      this.player.relic = null;
    }
    // 将预设中仍持有库存的修仙卷轴自动调入快捷栏空位/后段槽位
    if (Array.isArray(preset.scrolls) && preset.scrolls.length > 0) {
      let targetSlot = 9;
      for (const scId of preset.scrolls) {
        if ((this.inv?.[scId] || 0) < 1) continue;
        const inHotbar = this.backpackSlots.slice(0, 10).some(s => s?.type === 'item' && s.id === scId);
        if (inHotbar) continue;
        while (targetSlot >= 5 && this.backpackSlots[targetSlot]?.type === 'item' && ITEMS[this.backpackSlots[targetSlot].id]?.cat === 'scroll') {
          targetSlot--;
        }
        if (targetSlot >= 4) {
          this.bindItemToHotbar(scId, targetSlot);
          targetSlot--;
        }
      }
    }
    this.syncBackpack();
    this.audio.play('gong');
    this.ui?.renderHotbar?.();
    const wName = EQUIPMENT.weapons[this.player.weapon]?.name || '神兵';
    this.toast(`已一键切换【${preset.name || `配装${['一', '二', '三'][idx]}`}】(${wName})！`, 'good');
    return true;
  }

  toggleFavoriteRecipe(recipeId) {
    if (!recipeId) return false;
    if (!Array.isArray(this.favoriteRecipes)) this.favoriteRecipes = [];
    const idx = this.favoriteRecipes.indexOf(recipeId);
    if (idx >= 0) this.favoriteRecipes.splice(idx, 1);
    else this.favoriteRecipes.push(recipeId);
    this.audio.play('click');
    return idx < 0;
  }

  triggerPlayerAction(kind, tx, ty) {
    if (!this.player) return;
    const dur = (kind === 'mine' || kind === 'chop' || kind === 'hoe' || kind === 'sword') ? 0.24 : 0.20;
    const angle = Math.atan2((ty ?? this.player.y) - this.player.y, (tx ?? this.player.x + 1) - this.player.x);
    this.player.facing = angle;
    this.player.actionAnim = { kind, timer: dur, duration: dur, angle };
  }

  spawnParticles(x, y, color, count = 6, opts = {}) {
    if (this.a11y?.lowFx) {
      if (this.particles.length > 70) return;
      count = Math.max(1, Math.ceil(count * 0.45));
    }
    const gravity = opts.gravity || 0;
    const vyBias = opts.vyBias || 0;
    const baseSize = opts.size || 3;
    const flutter = !!opts.flutter;
    const spdScale = opts.speed || 1;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (30 + Math.random() * 88) * spdScale;
      const life = flutter ? (0.55 + Math.random() * 0.35) : (0.35 + Math.random() * 0.25);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + vyBias,
        gravity,
        flutter,
        groundY: y + 8 + Math.random() * 8,
        phase: Math.random() * Math.PI * 2,
        color,
        size: Math.max(2, baseSize + Math.floor(Math.random() * 2)),
        life,
        maxLife: life,
      });
    }
  }

  setSpeed(spd) {
    this.speed = spd;
    if (spd > 0) this._devStepFrames = 0;
    if (spd <= 0) {
      this._cancelQHoldWheel?.();
      this._resetSwordCharge?.();
    }
    document.querySelectorAll('.speed-btn').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.speed) === spd);
    });
  }

  stepDevFrame(frames = 1) {
    if (typeof this.setSpeed === 'function') this.setSpeed(0);
    else this.speed = 0;
    this._devStepFrames = Math.max(1, Math.min(30, Math.round(Number(frames) || 1)));
    return this._devStepFrames;
  }

  _syncDevInfiniteQiAmmo(forFire = false) {
    if (!this._devInfiniteQiAmmo || !this.player) return;
    const maxQi = Number(this.player.maxQi);
    if (Number.isFinite(maxQi) && maxQi > 0) {
      this.player.qi = maxQi;
    }
    if (forFire && this.inv && typeof this.inv === 'object') {
      const curAmmo = Number(this.inv.ammo) || 0;
      if (curAmmo < 50) {
        this.inv.ammo = Math.max(curAmmo, 50);
      }
    }
    const wId = this.player.weapon;
    if (wId && typeof ScavengeMod.getMagazineCapacity === 'function') {
      const cap = ScavengeMod.getMagazineCapacity(this, wId);
      if (cap > 0) {
        const st = ScavengeMod.ensureScavengeModState?.(this);
        if (st?.magazines) {
          st.magazines[wId] = cap;
        }
      }
    }
  }

  _withDevOneHitBuff(fn) {
    if (!this._devOneHitKill || !this.player) return fn();
    if (!CoreRegistry.getBuff?.('dev_one_hit_kill')) {
      try {
        CoreRegistry.registerBuff?.('dev_one_hit_kill', {
          name: 'Dev One-Hit',
          category: 'dev',
          maxStacks: 1,
          defaultDuration: 1,
          modifiers: { dmgBonus: 999999 },
          source: 'dev_workbench',
        });
      } catch (_) {}
    }
    const p = this.player;
    const hadArray = Array.isArray(p.activeBuffs);
    if (!hadArray) p.activeBuffs = [];
    const prevHad = p.activeBuffs.some((b) => b && b.id === 'dev_one_hit_kill');
    const tempEntry = !prevHad ? { id: 'dev_one_hit_kill', remaining: 1, stacks: 1 } : null;
    if (tempEntry) p.activeBuffs.push(tempEntry);
    try {
      return fn();
    } finally {
      if (tempEntry && Array.isArray(p.activeBuffs)) {
        const idx = p.activeBuffs.indexOf(tempEntry);
        if (idx >= 0) p.activeBuffs.splice(idx, 1);
        if (!hadArray && p.activeBuffs.length === 0) delete p.activeBuffs;
      }
    }
  }

  _syncSquadOrderUi() {
    document.querySelectorAll('.order-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.order === this.squadOrder);
    });
    this.tacticalBar?.setActiveOrder(this.squadOrder === 'hold' ? 'rally' : this.squadOrder === 'charge' ? 'charge' : null);
  }

  setSquadOrder(order) {
    this.squadOrder = order;
    for (const d of this.disciples || []) {
      if (!Entities.isDiscipleActiveOnLayer(this, d) || (!d.drafted && d.role !== 'soldier' && !d.isSiegeEngine)) continue;
      clearBattleOrders(d);
    }
    this.lastTacticalOrder = null;
    this.tacticalBar?.setPendingTargetMode(null);
    this._syncSquadOrderUi();
    const labels = { follow: '全军跟随掌门！', charge: '全军冲锋杀敌！', hold: '全军固守防线！' };
    this.toast(`军令：${labels[order]}`);
  }

  _leaveThrone() {
    const p = this.player;
    if (!p?.seatedAtPalace) return;
    p.seatedAtPalace = false;
    const world = this.worlds.surface;
    const x = Math.floor(p.x / TILE_SIZE), y = Math.floor(p.y / TILE_SIZE);
    if (!World.isTileBlockedNoGen(world, x, y)) return;
    // 宝座在实体大殿内部；起身时优先落在南侧台阶，不能将玩家锁在建筑碰撞格。
    for (let r = 1; r <= 3; r++) {
      for (let dy = r; dy >= -r; dy--) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || World.isTileBlockedNoGen(world, x + dx, y + dy)) continue;
          p.x = (x + dx + 0.5) * TILE_SIZE;
          p.y = (y + dy + 0.5) * TILE_SIZE;
          return;
        }
      }
    }
  }

  togglePalaceThrone(tile, tx, ty) {
    if (!this.running || !this.player || this.activeLayer !== 'surface') return;
    if (this.player.seatedAtPalace) {
      this._leaveThrone();
      this.controlMode = 'rpg';
      this.audio.play('click');
      this.toast('掌门起身下座，亲身踏入灵域！');
      this.ui.updateHud();
      return;
    }
    const world = this.getCurrentWorld();
    let ptx = tx, pty = ty;
    if ((ptx === undefined || pty === undefined) && world?.tiles) {
      outer: for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
          if (world.tiles[y][x] === tile) { ptx = x; pty = y; break outer; }
        }
      }
    }
    if (ptx !== undefined && pty !== undefined) {
      this.player.x = ptx * TILE_SIZE + 16;
      this.player.y = (pty + 1) * TILE_SIZE + 4;
      this.player.palaceSeatPos = { x: this.player.x, y: this.player.y };
    }
    this.player.seatedAtPalace = true;
    const firstUnlock = !this.unlockedSystems.includes('god_mode');
    if (firstUnlock) this.unlockedSystems.push('god_mode');
    this.controlMode = 'colony';
    this.audio.play('gong');
    this.spawnParticles(this.player.x, this.player.y, '#e6bc66', 20);
    this.addLog('掌门登临【太初宗门大殿】宝座，开启宗门统筹规划模式，门人将自动按蓝图施工！', 'gold');
    this.ui.showUnlockBanner(
      {
        title: '登临宗主宝座 · 统筹规划开启',
        unlockNames: ['宗门统筹规划 [Tab]', '建筑蓝图自动施工', '战团框选调遣'],
      },
      { newlyUnlocked: firstUnlock ? ['god_mode'] : [], completedAll: false }
    );
    if (firstUnlock) this.ui.highlightUnlockedKeys(['god_mode']);
    this.ui.updateHud();
  }

  toggleControlMode() {
    if (this.activeLayer !== 'siege' && !this.isUnlocked('god_mode')) {
      this.audio.play('click');
      this.toast('请先在【营造】亲手建成【太初宗门大殿】，并靠近宝座按 F 登座以开启统筹规划模式！', 'warn');
      return;
    }
    this.controlMode = this.controlMode === 'rpg' ? 'colony' : 'rpg';
    if (this.controlMode === 'rpg' && this.player) {
      this._leaveThrone();
    }
    this.audio.play('click');
    if (this.activeLayer === 'siege') {
      this.toast(
        this.controlMode === 'colony'
          ? '已切换【攻城战术视图】：左键框选将士，右键穿插行军或集火敌方城门/兵营！'
          : '已切换【亲身冲阵模式】：WASD 亲自率军破阵！',
        'good'
      );
    } else {
      this.toast(
        this.controlMode === 'colony'
          ? '已切换【宗门统筹规划模式】：划定建筑蓝图由门人自动施工，框选门人调遣！'
          : '已起身回归【角色扮演模式】：WASD 亲自行动战斗'
      );
    }
  }

  selectHotbar(idx) {
    if (idx < 0 || idx >= 10) return;
    this.activeHotbar = idx;
    this.activeZoneTool = this.zoneDrag = null;
    this.tacticalBar?.setPendingTargetMode(null);
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    const slot = this.backpackSlots?.[idx] || null;
    if (slot?.type === 'weapon' && EQUIPMENT.weapons[slot.id] && this.ownedEquip?.includes(slot.id)) {
      this.player.weapon = slot.id;
      this.buildSelection = null;
    } else if (slot?.type === 'build') {
      this.buildSelection = slot.id;
    } else {
      this.buildSelection = null;
    }
    this.audio.play('click');
    this.ui.renderHotbar();
  }

  clearBuildSelection() {
    this.buildSelection = null;
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this.activeEdictSelection = null;
    this.activeMegaSelection = null;
    this.activeZoneTool = null;
    this.zoneDrag = null;
    this.activeOrderTool = null;
    this.orderDrag = null;
  }

  setZoneTool(kind = null, opts = {}) {
    const validKinds = new Set(['growing', 'stockpile', 'home', 'harvest_mine', 'clear']);
    const next = (typeof kind === 'string' && validKinds.has(kind)) ? kind : null;
    this.buildSelection = null;
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this.activeEdictSelection = null;
    this.activeMegaSelection = null;
    this.boxSelect = null;
    this.zoneDrag = null;
    this.activeZoneTool = next;
    if (next === 'stockpile' && Array.isArray(opts.allowedCategories)) {
      this.activeStockpileCategories = [...opts.allowedCategories];
    }
    if (opts && typeof opts.cropId === 'string' && Object.hasOwn(CROPS, opts.cropId)) {
      this.activeZoneCropId = opts.cropId;
    }
    this.audio?.play?.('click');
    if (next) {
      const lbl = next === 'clear' ? '清除区域' : (ColonyZones.ZONE_DEFS?.[next]?.name || next);
      this.toast(`已开启【${lbl}】划区工具：左键拖拽框选地块落区，右键或 Esc 退出`, 'good');
    }
    this.ui?.updateHud?.();
    return this.activeZoneTool;
  }

  interactSpiritSluice(tile, tx, ty) {
    if (!tile || this.activeLayer !== 'surface') return { ok: false, reason: 'invalid_layer' };
    const world = this.worlds?.surface;
    const farm = Farming.ensureFarmState(this);
    let targetRow = Number.isInteger(ty) ? ty : (Number.isInteger(tile.y) ? tile.y : Math.floor(this.player.y / TILE_SIZE));
    if (world) {
      let hasTilledOnRow = false;
      for (let dx = -8; dx <= 8; dx++) {
        const c = this._getTile(world, (tx ?? tile.x ?? 0) + dx, targetRow, false);
        if (c?.tilled) { hasTilledOnRow = true; break; }
      }
      if (!hasTilledOnRow) {
        for (const dy of [1, -1]) {
          for (let dx = -8; dx <= 8; dx++) {
            const c = this._getTile(world, (tx ?? tile.x ?? 0) + dx, targetRow + dy, false);
            if (c?.tilled) { targetRow = targetRow + dy; hasTilledOnRow = true; break; }
          }
          if (hasTilledOnRow) break;
        }
      }
    }
    const isCurrentlyOpen = farm.sluiceTarget === targetRow;
    const isCoopGuest = Boolean(this.multiplayer?.connected && !this.multiplayer.isHost);
    const applySluiceFeedback = (resObj) => {
      if (!resObj?.ok) {
        this.toast(resObj?.reason === 'host_only' ? '联机模式仅房主可拨动灵泉水闸！' : '当前无法切换灵泉水闸状态', 'warn');
        return;
      }
      const nowOpen = resObj.sluiceTarget === targetRow;
      if (tile.building) tile.building.sluiceOpen = nowOpen;
      if (world) this._markDirty(world, tile);
      const cx = (tx ?? tile.x ?? 0) * TILE_SIZE + 16;
      const cy = (ty ?? tile.y ?? 0) * TILE_SIZE + 16;
      this.audio?.play?.('water');
      this.spawnParticles(cx, cy, nowOpen ? '#38bdf8' : '#e9c46a', 10, { gravity: 180, vyBias: -70, size: 2 });
      this.toast(
        nowOpen
          ? `[水闸] 灵泉水闸已【开闸引流】灌溉第 ${targetRow} 行灵田！`
          : `[水闸] 灵泉水闸已【关闸排干】第 ${targetRow} 行，助九叶灵芝凝结金星上品！`,
        'good'
      );
      this.ui?.updateHud?.();
    };
    if (isCoopGuest) {
      const rpcRes = NetAuthority.dispatchCommand(this, 'farming:set_sluice', {
        rowId: targetRow,
        drain: isCurrentlyOpen,
      }, { onAck: applySluiceFeedback });
      if (!rpcRes?.ok) applySluiceFeedback(rpcRes);
      return rpcRes;
    }
    const res = Farming.setSluiceTarget(this, targetRow, { drain: isCurrentlyOpen });
    applySluiceFeedback(res);
    if (!res?.ok) return res;
    const nowOpen = res.sluiceTarget === targetRow;
    return { ...res, rowId: targetRow, open: nowOpen };
  }

  openShippingBinModal() {
    FarmEconomy.ensureEconomyState(this);
    this.audio?.play?.('click');
    this.ui?.openModal?.('shipping_bin', null, { bypassLock: true });
  }

  interactArtisanMachine(tile, tx, ty) {
    if (this.activeLayer !== 'surface' || !tile?.building || tile.building.blueprint || tile.building.hostile) {
      return { ok: false, reason: 'invalid_machine' };
    }
    const b = tile.building;
    if (!ArtisanMachines.isArtisanBuilding(b.id)) {
      return { ok: false, reason: 'invalid_machine' };
    }
    const world = this.worlds?.surface;
    const targetTx = Number.isInteger(tx) ? tx : tile.x;
    const targetTy = Number.isInteger(ty) ? ty : tile.y;
    const bName = BUILDINGS[b.id]?.name || b.id;
    const wx = targetTx * TILE_SIZE + 16;
    const wy = targetTy * TILE_SIZE + 16;

    const isCoopGuest = Boolean(this.multiplayer?.connected && !this.multiplayer.isHost);

    // 1) 成品已就绪：直接一键收取
    if (b.artisan?.ready) {
      const handleCollectRes = (res) => {
        if (res?.ok) {
          const outName = ITEMS[res.itemId]?.name || res.itemId;
          const qualPrefix = res.quality === 'gold' ? '金星·' : (res.quality === 'silver' ? '银星·' : '');
          if (this.stats && typeof this.stats === 'object') {
            (this.stats.pastoralDiscovered ??= {})[res.itemId] = true;
          }
          this.audio?.play?.('harvest');
          this.triggerPlayerAction?.('plant', wx, wy);
          this.spawnParticles?.(wx, wy - 6, res.quality === 'gold' ? '#fde047' : '#38f9d7', 10, { gravity: 170, vyBias: -85, size: 2 });
          this.spawnFloat?.(wx, wy - 16, `+${res.count} ${qualPrefix}${outName}`, res.quality === 'gold' ? '#fde047' : '#38f9d7');
          this.toast?.(`已收取【${bName}】产出的【${qualPrefix}${outName}】×${res.count}`, 'good');
          if (!isCoopGuest && world) this.notifyTileMutation?.(targetTx, targetTy, tile, { layer: 'surface' });
          this.ui?.renderHotbar?.();
          this.ui?.updateHud?.();
          return { ok: true, action: 'collect', ...res };
        }
        this._toastToolHint(res?.reason === 'host_only' ? '联机模式仅房主可收取工坊成品' : `当前无法收取【${bName}】成品`);
        return { ok: false, action: 'collect_failed', reason: res?.reason };
      };
      if (isCoopGuest) {
        const rpcRes = NetAuthority.dispatchCommand(this, 'artisan:collect', { tx: targetTx, ty: targetTy }, { onAck: handleCollectRes });
        if (!rpcRes?.ok) return handleCollectRes(rpcRes);
        return { ok: true, pending: true, action: 'collect_pending', reqId: rpcRes.reqId };
      }
      const res = ArtisanMachines.collectArtisanMachine(this, targetTx, targetTy);
      return handleCollectRes(res);
    }

    // 2) 空闲工坊：若快捷栏手持有效原料，立即投料加工
    const rule = ARTISAN_MACHINE_RULES?.[b.id];
    const slot = this.getActiveSlot?.();
    if (!b.artisan?.inputId && !b.artisan?.ready) {
      if (!rule?.passive && slot?.type === 'item' && typeof slot.id === 'string' && slot.id) {
        const inputId = slot.id;
        const handleLoadRes = (res) => {
          if (res?.ok) {
            const inName = ITEMS[inputId]?.name || inputId;
            const outName = ITEMS[res.outputId]?.name || res.outputId;
            this.audio?.play?.('plant');
            this.triggerPlayerAction?.('plant', wx, wy);
            this.spawnParticles?.(wx, wy - 4, '#38f9d7', 8, { gravity: 160, vyBias: -65, size: 2 });
            this.spawnFloat?.(wx, wy - 14, `投入${inName} -> ${outName}`, '#80e9de');
            this.toast?.(`已向【${bName}】投入【${inName}】，正在加工【${outName}】（约 ${Math.ceil(res.duration)} 秒）`, 'good');
            if (!isCoopGuest && world) this.notifyTileMutation?.(targetTx, targetTy, tile, { layer: 'surface' });
            this.ui?.renderHotbar?.();
            this.ui?.updateHud?.();
            return { ok: true, action: 'load', ...res };
          }
          const st = ArtisanMachines.getArtisanMachineStatus(this, targetTx, targetTy);
          if (res?.reason === 'host_only') {
            this._toastToolHint('联机模式仅房主可操作工坊投料');
          } else if (res?.reason === 'insufficient_stock') {
            this._toastToolHint(`行囊中已无【${ITEMS[inputId]?.name || inputId}】可投入`);
          } else {
            this._toastToolHint(`【${bName}】暂不接收【${ITEMS[inputId]?.name || inputId}】，可投入：${st?.acceptedHint || '对应农牧原料'}`);
          }
          return { ok: false, action: 'load_rejected', reason: res?.reason, status: st };
        };
        if (isCoopGuest) {
          const rpcRes = NetAuthority.dispatchCommand(this, 'artisan:load', { tx: targetTx, ty: targetTy, inputItemId: inputId }, { onAck: handleLoadRes });
          if (!rpcRes?.ok) return handleLoadRes(rpcRes);
          return { ok: true, pending: true, action: 'load_pending', reqId: rpcRes.reqId };
        }
        const res = ArtisanMachines.loadArtisanMachine(this, targetTx, targetTy, inputId);
        return handleLoadRes(res);
      }
      const st = ArtisanMachines.getArtisanMachineStatus(this, targetTx, targetTy);
      if (st?.state === 'working') {
        this._toastToolHint(`【${bName}】正在产制【${st.outputName || '成品'}】（${Math.round((st.progress || 0) * 100)}%，剩余约 ${Math.ceil(st.remainingSec || 0)} 秒）`);
      } else if (st?.state === 'dormant') {
        this._toastToolHint(`【${bName}】当前休眠中：${st.acceptedHint || ''}`);
      } else {
        this._toastToolHint(`【${bName}】空闲待投料，手持以下原料左键点击即可投入：${st?.acceptedHint || '对应农牧原料'}`);
      }
      return { ok: false, action: 'status', status: st };
    }

    // 3) 加工中状态提示
    const st = ArtisanMachines.getArtisanMachineStatus(this, targetTx, targetTy);
    this._toastToolHint(`【${bName}】正在加工【${st?.outputName || '成品'}】（${Math.round((st?.progress || 0) * 100)}%，剩余约 ${Math.ceil(st?.remainingSec || 0)} 秒）`);
    return { ok: false, action: 'working', status: st };
  }

  addToShippingBin(itemId, quantity = 1, quality = null) {
    const res = NetAuthority.dispatchCommand(this, 'economy:shipping_add', { itemId, quantity, quality });
    if (res.ok) {
      this.audio?.play?.('coin');
      this.toast('已投入出货箱，午夜自动结算。', 'good');
    } else this.toast('可出货的自产库存不足或物品不可出售。', 'warn');
    return res;
  }

  removeFromShippingBin(index) {
    const res = NetAuthority.dispatchCommand(this, 'economy:shipping_remove', { index });
    if (res.ok) this.audio?.play?.('click');
    return res.ok;
  }

  selectTerraformingEdict(kind) {
    const def = OrbitalDescent.TERRAFORMING_EDICTS?.[kind];
    if (!def) return false;
    if (!def.requiresTarget) {
      const res = OrbitalDescent.castTerraformingEdict?.(this, kind);
      this.ui?.updateHud?.();
      return !!res?.ok;
    }
    this.clearBuildSelection();
    this.activeEdictSelection = kind;
    this.audio?.play?.('click');
    this.toast(`[天基敕令] 已选定【${def.name}】：左键点击大陆目标地块施放（右键/Esc 取消）`, 'good');
    this.ui?.updateHud?.();
    return true;
  }

  selectMegastructureBuild(kind) {
    const def = Megastructures.MEGASTRUCTURE_DEFS?.[kind];
    if (!def) return false;
    if (!this._devGodMode && !this._devFreeBuild && def.unlockKey && !this.isUnlocked(def.unlockKey)) {
      this.toast(`[未解锁] 【${def.name}】尚未解锁，请先推进宗门历程后再奠基！`, 'warn');
      return false;
    }
    this.clearBuildSelection();
    this.activeMegaSelection = kind;
    this.ui?.closeModal?.();
    this.audio?.play?.('click');
    this.toast(`[巨构] 已选定多格巨构【${def.name} (${def.width}×${def.height})】：左键点击平整空地奠基（右键/Esc 取消）`, 'good');
    this.ui?.updateHud?.();
    return true;
  }

  selectCustomBlueprint(bpOrId) {
    const bp = typeof bpOrId === 'string'
      ? (this.customBlueprints || []).find(b => b && b.id === bpOrId)
      : bpOrId;
    if (!bp || !Array.isArray(bp.items) || bp.items.length === 0) {
      this.toast('无效的自定义产线蓝图！', 'warn');
      return false;
    }
    this.blueprintCaptureBox = null;
    this.activeBlueprint = JSON.parse(JSON.stringify(bp));
    this.buildSelection = `__custom_bp__:${bp.id}`;
    this.audio.play('click');
    this.toast(`已选定蓝图【${bp.name}】(${bp.width}×${bp.height})：左键落地，按 [T] 顺时针旋转 90°，右键退出`, 'good');
    return true;
  }

  startBlueprintCaptureMode() {
    if (this.activeLayer !== 'surface') {
      this.toast('仅可在表世界宗门领地框选复制产线蓝图！', 'warn');
      return false;
    }
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this.buildSelection = '__capture_bp__';
    this.audio.play('click');
    this.toast('蓝图框选复制：在地图上按住左键拖拽框选现有产线，松开即刻收藏（右键/Esc 退出）！', 'good');
    return true;
  }

  panCameraToTile(tx, ty, label = '') {
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) return false;
    if (this.activeLayer === 'siege') {
      this.toast('攻城战中无法切回表世界查看产线瓶颈！', 'warn');
      return false;
    }
    if (this.activeLayer === 'cavern') {
      // 规范退回表世界流程，清理矿洞弹幕/预警并还原地表坐标，严禁直接改写图层字符串
      this.toggleCavernLayer();
    }
    if (this.activeLayer !== 'surface') {
      this.toast('请先返回表世界宗门领地后再定位产线瓶颈！', 'warn');
      return false;
    }
    const wx = Math.floor(tx) * TILE_SIZE + 16;
    const wy = Math.floor(ty) * TILE_SIZE + 16;
    if (this.controlMode !== 'colony') {
      this.controlMode = 'colony';
      if (this.player) this.player.seatedAtPalace = false;
    }
    this.camera.x = wx;
    this.camera.y = wy;
    this.camera.zoom = Math.max(1.5, Math.min(2.3, this.camera.zoom || DEFAULT_CAMERA_ZOOM));
    this.audio.play('click');
    this.spawnParticles(wx, wy, '#fde047', 14);
    this.spawnFloat(wx, wy - 14, label ? `${label}` : `定位 (${tx},${ty})`, '#fde047');
    this.toast(`已定位至 ${label || `(${tx},${ty})`}（已切至统筹视角，按 Tab 可随时回到掌门视角）`, 'good');
    this.ui?.updateHud?.();
    return true;
  }

  setPowerPriority(priority = 'industry') {
    const next = priority === 'formation' ? 'formation' : 'industry';
    if (typeof Factory.setPowerPriority === 'function') Factory.setPowerPriority(this, next);
    if (typeof Formation.setPowerPriority === 'function') {
      Formation.setPowerPriority(this, next);
    } else {
      this.powerPriority = next;
      this.audio?.play?.('click');
      this.toast(next === 'formation' ? '配电策略已切换：护山优先' : '配电策略已切换：工业优先', 'good');
    }
    // 即使在暂停态也立即重算权威电网分配与护山阵盾供电率
    try {
      if (typeof Factory.updatePowerGrid === 'function') Factory.updatePowerGrid(this);
      else Factory.updateFactory?.(this, 0);
    } catch (err) { console.error('[LingShu PowerGrid]', err); }
    try { Formation.evaluateSectFormation?.(this, false); } catch (err) { console.error('[LingShu Formation]', err); }
    this.ui?.updateHud?.();
    return next;
  }

  toggleCavernLayer(fold = false) {
    if (!this.running || !this.worlds?.cavern || !this.worlds?.surface) return;
    if (this.activeLayer === 'surface' && !this.requireUnlocked('cavern', '地脉幽邃矿洞')) return;
    if (this.activeLayer === 'siege') {
      this.toast('攻城战中无法进入矿洞！', 'warn');
      return;
    }
    const landing = fold === true && World.cavernFoldTarget(this, true)?.landing;
    if (fold === true && !landing) {
      this.toast('地脉受阻，请移步再试，或沿原路回返。', 'warn');
      return;
    }
    this._cancelTransientActions();
    this.afterimages = [];
    this.telegraphs = [];
    this.projectiles = [];
    if (this.player) this.player.seatedAtPalace = false;
    if (this.activeLayer === 'surface') {
      this.surfacePos = { x: this.player.x, y: this.player.y };
      this.activeLayer = 'cavern';
      this._lastSimLayer = 'cavern';
      const cw = this.worlds.cavern;
      this.player.x = cw.spawnX * TILE_SIZE + 16;
      this.player.y = cw.spawnY * TILE_SIZE + 16;
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.toast('地宫一格，地表四格。可循原路，亦可借地脉折跃。', 'good');
    } else {
      this.activeLayer = 'surface';
      this._lastSimLayer = 'surface';
      if (landing) {
        this.player.x = landing.tx * TILE_SIZE + TILE_SIZE / 2;
        this.player.y = landing.ty * TILE_SIZE + TILE_SIZE / 2;
      } else if (this.surfacePos) {
        this.player.x = this.surfacePos.x;
        this.player.y = this.surfacePos.y;
      }
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.toast(landing ? `地脉折跃 · 地表（${landing.tx}，${landing.ty}）` : '已循原路返回地表。', 'good');
    }
    this.ui?.updateHud?.();
    this.audio.play('click');
  }

  _cancelTransientActions() {
    this.mouse.down = false;
    this._resetSwordCharge?.();
    this.boxSelect = null;
    this.blueprintCaptureBox = null;
    this.activeBlueprint = null;
    this.activeEdictSelection = null;
    this.activeMegaSelection = null;
    if (this.buildSelection === '__capture_bp__' || (typeof this.buildSelection === 'string' && this.buildSelection.startsWith('__custom_bp__:'))) {
      this.buildSelection = null;
    }
    if (this.fishing.active) {
      this.fishing.active = false;
      document.getElementById('fishingWidget')?.classList.add('hidden');
    }
    if (this.fishingMini) {
      if (this.fishingMini.active) {
        this._fishingSpaceGuardUntil = performance.now() + 380;
      }
      this.fishingMini.active = false;
      this.fishingMini.holding = false;
      if (typeof Entities.setFishingHolding === 'function') {
        Entities.setFishingHolding(this, false);
      }
      this.fishingMini = null;
      document.getElementById('fishingMiniWidget')?.classList.add('hidden');
    }
  }

  _prepareSiegeArmy() {
    const army = this.disciples.filter(d => Kinship.isPermanentDisciple(d) && d.hp > 0 && !d.dead &&
      !d.away && !d.onExpedition && (!d.layer || d.layer === 'surface') &&
      (d.role === 'soldier' || d.drafted || d.isSiegeEngine));
    // 缺少某类器械时各开一箱。先在地表确定合法返程位置，幸存器械保留耐久与余弹。
    const stock = Armory.getArmoryStock(this);
    const pos = this.activeLayer === 'cavern' ? this.surfacePos || this.player : this.player;
    for (const [index, kind] of ['siege_ram', 'siege_cannon'].entries()) {
      if (!stock[kind + '_crate'] || army.some(d => d.unitClass === kind) || this.disciples.length >= 120) continue;
      const res = Armory.deployEngine(this, kind, pos.x + (index ? -1 : 1) * TILE_SIZE, pos.y, { layer: 'surface' });
      if (res.ok) army.push(res.unit);
    }
    // 共享库存，仅将参战名单交给军械库，避免给临时援军或外派单位发放物资。
    const muster = Object.assign(Object.create(this), { disciples: army });
    Armory.autoEquipArmyFromArmory(muster);
    for (const d of army) {
      if (d.unitClass !== 'rifleman' || d.loadout?.rifle) continue;
      const need = Armory.ARMORY_SPEC.defaultInfantryAmmo - (d.loadout?.ammo || 0);
      if (need > 0 && this.inv.ammo > 0) Armory.issueLoadout(this, d, { ammo: need }, { partial: true });
    }
    this.syncBackpack?.();
    return army;
  }

  startSiege(settlement, scaleIndex) {
    if (!this.running || !settlement || this.activeLayer === 'siege' || isSpaceBattleActive(this)) return false;
    if (!Number(settlement.cosmicScale ?? scaleIndex ?? 0) && Object.hasOwn(SiegeCampaign.CITIES, settlement.id)) {
      return SiegeCampaign.deploy(this, settlement);
    }
    if (settlement.faction === 'player' || settlement._capturedByPlayer) return false;
    return this._enterSiege(settlement, scaleIndex);
  }

  _scatterSiegeCargo(x, y, drops) {
    Entities.spawnLootBurst(this, x, y, drops, { layer: 'siege', skipBlessingDouble: true, pickupDelay: 1.1 });
  }

  _enterSiege(settlement, scaleIndex, mirror = null) {
    if (!this.running || !settlement || this.activeLayer === 'siege' || isSpaceBattleActive(this)) return false;
    const visiting = settlement.faction === 'player' || settlement._capturedByPlayer;
    if (!mirror && !CoreRegistry.hasSimulationAuthority(this) && Object.hasOwn(SiegeCampaign.CITIES,settlement.id)) return false;
    if (this.player?.downed || this.player?.dead) return false;
    const cosmicScale = Number(settlement?.cosmicScale ?? scaleIndex ?? this.cosmos?.activeScale ?? 0);
    if (cosmicScale >= 2) {
      if (this.ui?.currentModal) this.ui.closeModal();
      this._cancelTransientActions();
      this.telegraphs = [];
      this.projectiles = [];
      startSpaceBattle(this, settlement, cosmicScale);
      return;
    }
    if (this.ui?.currentModal) this.ui.closeModal();
    this._cancelTransientActions();
    this.clearBuildSelection();
    this.colonyHud?.closeArchitect(false);
    this.colonyHud?.clearSelection();
    // 驾驶席与炮手席依赖地表坐标，先按载具原有规则寻找安全落点。
    if (this.player?.inVehicleId || this.player?.gunnerVehicleId || this.vehicles?.activeVehicleId) {
      if (!Vehicles.toggleBoardVehicle(this)?.ok) return false;
    }
    const army = visiting || mirror ? [] : this._prepareSiegeArmy();
    const pos = this.activeLayer === 'cavern' ? this.surfacePos || this.player : this.player;
    this.preSiegePos = { x: pos.x, y: pos.y, layer: 'surface', squadOrder: this.squadOrder };
    this.siegeBattleId = mirror?.run || `siege_${settlement.id}_${Date.now()}`;
    this.worlds.siege = createSiegeWorld(settlement);
    this.activeLayer = 'siege';
    this._lastSimLayer = 'siege';
    this.controlMode = 'rpg';
    if (this.player) this.player.seatedAtPalace = false;
    this.buildSelection = null;
    this.telegraphs = [];
    this.projectiles = [];
    this.afterimages = [];

    const sw = this.worlds.siege;
    this.player.x = (sw.spawnX + 0.5) * TILE_SIZE;
    this.player.y = (sw.spawnY + 0.5) * TILE_SIZE;
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;

    SiegeCampaign.openCampaign(this, sw);
    sw.returnUnits = new Map();
    if (sw.operation && (visiting || mirror)) {
      sw.isVisit = !!visiting;
      sw.homeMount = this.player.mountId;
      this.player.mountId = null;
      if (mirror) SiegeCampaign.follow(this, mirror);
      else {
        this.enemies.siege = [];
        SiegeCampaign.restoreCity(this, sw);
      }
      if (sw.victoryClaimed) {
        this.camera.x = this.player.x = 30.5 * TILE_SIZE;
        this.camera.y = this.player.y = 13.5 * TILE_SIZE;
        this._renderSiegeVictoryBanner();
      }
      this.tacticalBar?.update(this);
      return true;
    }
    const slots = siegeSpawnSlots(sw);
    const beasts = this.beasts.filter(b => b?.tamed && b.hp > 0 && !b.dead && !b.away && !b.onExpedition &&
      !BEAST_SPECIES[b.speciesId]?.penAnimal);
    for (const unit of [...army, ...beasts]) {
      const slot = slots[sw.returnUnits.size];
      if (!slot) break;
      const { x, y, layer, state, drafted, draftOrder } = unit;
      sw.returnUnits.set(unit, { x, y, layer, state, drafted, draftOrder: draftOrder && { ...draftOrder } });
      Object.assign(unit, slot, { layer: 'siege', _siegeDeployed: true, selected: false });
      clearBattleOrders(unit);
    }

    if (army.length) Kitchen.issueMarchMeals(this, army.filter(d => sw.returnUnits.has(d)));

    // 生成敌方守军与城主 / 深空帝君 Boss（避开城内建筑格；garrison 统一归一化为有限非负数，缺省默认 16）
    this.enemies.siege = [];
    const isSpace = !!sw.isSpaceSiege;
    const rawGarrison = Number(settlement?.garrison);
    const garrison = (Number.isFinite(rawGarrison) && rawGarrison >= 0) ? rawGarrison : 16;
    const count = Math.min(14, Math.max(4, Math.floor(garrison * 0.45)));
    for (let i = 0; i < count; i++) {
      let etx = 24 + Math.floor(Math.random() * 11);
      let ety = 6 + Math.floor(Math.random() * 18);
      for (let tries = 0; tries < 8 && sw.tiles[ety]?.[etx]?.building; tries++) {
        etx = 22 + Math.floor(Math.random() * 14);
        ety = 5 + Math.floor(Math.random() * 20);
      }
      const ex = etx * TILE_SIZE + 16;
      const ey = ety * TILE_SIZE + 16;
      const kind = isSpace ? (i % 3 === 0 ? 'shadow_fiend' : 'raider') : (settlement.faction === 'undead' ? 'runner_zombie' : 'raider');
      const en = createEnemy(kind, ex, ey, 1 + this.era * 0.1 + (isSpace ? 0.35 : 0));
      en.aggro = true;
      this.enemies.siege.push(en);
    }
    const bossType = isSpace ? 'boss_cosmic_deity' : 'boss_lord';
    const boss = createEnemy(bossType, 33 * TILE_SIZE + 16, 15 * TILE_SIZE + 16, 0.75 + garrison * 0.02);
    boss.name = isSpace ? `【${settlement.name}·虚空星穹帝君】` : `【${settlement.name}城主】`;
    boss.aggro = true;
    this.enemies.siege.push(boss);
    Entities.initializeSiegeGarrison(this, sw, this.enemies.siege);
    SiegeCampaign.deployGuards(sw, this.enemies.siege);

    this.setSquadOrder('charge');
    this.tacticalBar?.update(this);
    this.audio.play('gong');
    this.toast(
      sw.operation ? SiegeCampaign.CITIES[sw.operation.id].plan : isSpace
        ? `深空虚空要塞突袭打响！击破星际城防与【${settlement.name}】虚空星穹帝君！`
        : `攻城战打响！亲自率军击破【${settlement.name}】守军与城主！`,
      'warn'
    );
    return true;
  }

  onSiegeVictoryClaimed(capture) {
    const sw = this.worlds?.siege;
    if (!sw || sw.victoryClaimed || !capture?.ok) return;
    if (sw.operation && !SiegeCampaign.rememberVictory(this, sw, capture)) return;
    sw.victoryClaimed = true;
    sw.captureResult = capture;
    const st = sw.settlement;

    if (!sw._winCounted && capture?.ok && st) {
      sw._winCounted = true;
      this.stats.siegeWins = (this.stats.siegeWins || 0) + 1;
      try { recordCosmicManualVictory?.(this, Number(st.cosmicScale || 0)); } catch (_) {}
    }

    if (sw.operation) {
      SiegeCampaign.restoreCity(this, sw);
      this.enemies.siege.length = 0;
      this.projectiles = [];
      this.telegraphs = [];
      this._scatterSiegeCargo(this.player.x, this.player.y, [['credits', 180], ['spirit_stone', 12], ['iron', 14]]);
      this.audio?.play?.('gong');
      this.toast(`已取下${st.name}。余众归降，库门已开。离城后仍可从星图重访。`, 'good');
      this.addLog(`${st.name} · ${SiegeCampaign.CITIES[st.id].charter}`, 'gold');
      this._renderSiegeVictoryBanner();
      return;
    }

    // 旧制要塞仍按原规则处理。
    for (let y = 0; y < sw.height; y++) {
      const row = sw.tiles?.[y];
      if (!row) continue;
      for (let x = 0; x < sw.width; x++) {
        const t = row[x];
        const b = t?.building;
        if (!b || !b.hostile) continue;
        if (b.id === 'fortress_gate' || b.id === 'wood_wall') {
          t.building = null;
        } else {
          b.hostile = false;
        }
      }
    }
    SiegeOrders.invalidateSiegeFlowCache(sw);

    // 2) 在中央镇域主旗台升起本宗胜捷纪念碑，并爆出实体战利品！
    const ped = sw.conquestPedestal || { tx: 34, ty: 14 };
    const pedTile = sw.tiles?.[ped.ty]?.[ped.tx];
    if (pedTile) {
      pedTile.resource = null;
      pedTile.building = { id: 'memorial_stele', dir: 1, hp: 500, maxHp: 500, hostile: false, isConquestBanner: true };
    }
    const px = ped.tx * TILE_SIZE + 16;
    const py = ped.ty * TILE_SIZE + 16;
    Entities.spawnLootBurst?.(this, px, py, [['credits', 180], ['spirit_stone', 12], ['iron', 14]], { layer: 'siege' });
    this.audio?.play?.('gong');
    this.toast(`已攻克【${st?.name || '敌方要塞'}】！城门与 3 口秘藏金箱已洞开——自由搜刮后可在顶部战果栏选择【收编分舵 / 拆毁掠夺 / 凯旋回宗】！`, 'good');
    this.addLog(`征伐大捷：攻陷【${st?.name || '敌方要塞'}】！现可漫步城内开启金箱搜刮，并裁决此城命运。`, 'gold');
    this._renderSiegeVictoryBanner();
  }

  resolveSiegePostVictoryChoice(choiceId) {
    const sw = this.worlds?.siege;
    if (!sw?.victoryClaimed || this.activeLayer !== 'siege') return false;
    if (sw.operation && choiceId !== 'extract') {
      const ok = SiegeCampaign.manage(this, sw.operation.id, choiceId);
      this._renderSiegeVictoryBanner();
      return ok;
    }
    const st = sw.settlement;
    if (choiceId === 'annex' && !sw.postVictoryDecision) {
      sw.postVictoryDecision = 'annex';
      if (st) {
        st.outpostMode = 'tribute_branch';
        st.tax = Math.round((Number(st.tax) || 60) * 1.5);
      }
      this.audio?.play?.('gong');
      this.toast(`已将【${st?.name || '要塞'}】正式收编为本宗【朝贡分舵】（每日贡税永久 +50% 并附铁锭灵石车队）！搜刮完金箱后点击「凯旋回宗」即可返回。`, 'good');
      this._renderSiegeVictoryBanner();
      return true;
    }
    if (choiceId === 'raze' && !sw.postVictoryDecision) {
      sw.postVictoryDecision = 'raze';
      if (st) st.outpostMode = 'razed_ruin';
      const ped = sw.conquestPedestal || { tx: 34, ty: 14 };
      Entities.spawnLootBurst?.(this, this.player.x, this.player.y, [
        ['iron', 45], ['stone', 70], ['spirit_stone', 18], ['credits', 360],
      ], { layer: 'siege' });
      this.addScreenShake?.(6.0);
      this.audio?.play?.('cannon');
      this.toast(`已拆解【${st?.name || '要塞'}】重甲城防！海量精铁、青石与灵币已爆出，拾取后点击「凯旋回宗」班师！`, 'warn');
      this._renderSiegeVictoryBanner();
      return true;
    }
    if (choiceId === 'extract') {
      this.exitSiege(true, sw.captureResult || { ok: true });
      return true;
    }
    return false;
  }

  _renderSiegeVictoryBanner() {
    if (typeof document === 'undefined') return;
    let bar = document.getElementById('siegeVictoryBanner');
    const sw = this.worlds?.siege;
    if (sw?.operation) return SiegeView.renderCampaign(this);
    if (!sw || !sw.victoryClaimed || this.activeLayer !== 'siege') {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'siegeVictoryBanner';
      bar.style.cssText = 'position:fixed;top:78px;left:50%;transform:translateX(-50%);z-index:38;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:10px;max-width:min(92vw,880px);padding:8px 16px;background:linear-gradient(90deg,rgba(20,34,26,0.96),rgba(16,24,38,0.96));border:2px solid #facc15;border-radius:6px;box-shadow:0 8px 28px rgba(0,0,0,0.72);color:#fef08a;font-size:12.5px;';
      document.body.appendChild(bar);
    }
    const stName = sw.settlement?.name || '敌方要塞';
    const decided = sw.postVictoryDecision;
    const statusTxt = decided === 'annex'
      ? `【${stName}】已设为朝贡分舵（贡税+50%）· 可继续搜刮城内金箱`
      : decided === 'raze'
        ? `【${stName}】城防已拆解掠夺 · 拾取战利品后随时班师`
        : `【${stName}】已攻克！城门已开，可自由漫步开启秘藏金箱并裁决城池处置：`;
    bar.innerHTML = `<span style="font-weight:700;">${statusTxt}</span>`;
    if (!decided) {
      const bAnnex = document.createElement('button');
      bAnnex.type = 'button';
      bAnnex.className = 'btn-primary btn-sm btn-gold';
      bAnnex.textContent = '收编为朝贡分舵 (+50%贡税)';
      bAnnex.onclick = () => this.resolveSiegePostVictoryChoice('annex');
      const bRaze = document.createElement('button');
      bRaze.type = 'button';
      bRaze.className = 'btn-secondary btn-sm';
      bRaze.textContent = '拆毁城防掠夺建材';
      bRaze.onclick = () => this.resolveSiegePostVictoryChoice('raze');
      bar.append(bAnnex, bRaze);
    }
    const bExit = document.createElement('button');
    bExit.type = 'button';
    bExit.className = 'btn-primary btn-sm';
    bExit.textContent = '凯旋班师回宗';
    bExit.onclick = () => this.resolveSiegePostVictoryChoice('extract');
    bar.appendChild(bExit);
  }

  exitSiege(victory, capture = null) {
    if (this.activeLayer !== 'siege') return;
    const scene = this.worlds?.siege;
    if (scene?.operation) {
      if (victory && !scene.victoryClaimed) return false;
      victory = scene.victoryClaimed;
      capture = scene.captureResult || { ok: victory };
    }
    if (victory && !capture) capture = this.worlds.siege?.captureResult || Entities.tryCaptureSiege(this);
    if (victory && !capture) return;
    const wasAlreadyCounted = !!this.worlds.siege?._winCounted;
    if (typeof document !== 'undefined') document.getElementById('siegeVictoryBanner')?.remove();
    this._cancelTransientActions();
    this.colonyHud?.clearSelection();
    const sw = this.worlds.siege;
    const st = sw?.settlement;
    this.activeLayer = this.preSiegePos?.layer || 'surface';
    this._lastSimLayer = this.activeLayer;
    this.controlMode = 'rpg';
    const w = this.worlds.surface;
    this.player.x = this.preSiegePos?.x ?? (w.spawnX * TILE_SIZE);
    this.player.y = this.preSiegePos?.y ?? (w.spawnY * TILE_SIZE);
    Entities.returnGroundCargo(this, this.player, this.activeLayer, d => d.layer === 'siege');
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.telegraphs = [];
    this.projectiles = [];
    this._lastBossPhase = 1;
    try { this.audio?.setBossPhase?.(1); } catch (_) {}

    for (const [unit, home] of sw.returnUnits) {
      const survived = unit.hp > 0 && !unit.dead;
      if (this.disciples.includes(unit) && !unit._armoryCasualtyHandled) {
        Armory.handleUnitCasualtyAndRetreat(this, unit, { survived });
      }
      restoreSiegeUnit(unit, home);
    }
    if (sw.homeMount && this.beasts?.some(b => b.id === sw.homeMount && b.tamed && b.hp > 0 && !b.dead)) {
      this.player.mountId = sw.homeMount;
    }
    this.squadOrder = this.preSiegePos?.squadOrder || 'follow';
    this.preSiegePos = null;
    Kitchen.clearMarchMeals(this);
    this.siegeBattleId = null;
    if (this.tacticalBar) this.tacticalBar.selectedUnitIds = null;
    this.lastTacticalOrder = null;
    this.worlds.siege = null;
    this.enemies.siege = [];
    this.tacticalBar?.setPendingTargetMode(null);
    this._syncSquadOrderUi();
    this.tacticalBar?.update(this);

    if (victory && sw.operation) {
      this.toast(`已离开${st.name}，可在星图重访。`, 'good');
      return;
    }
    if (victory && capture.ok && st) {
      if (!wasAlreadyCounted) {
        this.stats.siegeWins = (this.stats.siegeWins || 0) + 1;
        try { recordCosmicManualVictory?.(this, Number(st.cosmicScale || 0)); } catch (_) {}
      }
      this.audio.play('gong');
      this.toast(`凯旋归宗！【${st.name}】战果与贡税已悉数归入本宗！`, 'good');
      this.addLog(`征伐史诗：掌门亲率大军攻破【${st.name}】，满载战利品凯旋回宗！`, 'gold');
    } else {
      this.toast('已鸣金收兵撤回本宗休整！', 'warn');
    }
  }

  _isAnatomyTraumaMedicine(id) {
    if (!id || typeof id !== 'string') return false;
    if (typeof Anatomy.isAnatomyMedicalItem === 'function' && Anatomy.isAnatomyMedicalItem(id)) {
      return true;
    }
    return [
      'hemostatic_bandage', 'bandage', 'antiseptic_elixir', 'detox_elixir',
      'antibiotic', 'antibiotics', 'bone_splint', 'splint',
      'meridian_salve', 'warming_salve', 'warm_meridian_balm', 'meridian_powder',
      'mech_repair_kit', 'pill_nine_turn', 'peach_elixir',
    ].includes(id);
  }

  isItemUsable(id) {
    if (!id || typeof id !== 'string') return false;
    if (CoreRegistry.isRegisteredUsableItem(id)) return true;
    if (id === 'formation_patch_box' || id === 'battery') return true;
    if (Object.hasOwn(GEODE_LOOT_TABLES || {}, id)) return true;
    if (Object.hasOwn(PASTORAL_DISH_BUFFS || {}, id)) return true;
    if (this._isAnatomyTraumaMedicine(id)) return true;
    const def = Object.hasOwn(ITEMS, id) ? ITEMS[id] : null;
    if (!def) return false;
    return !!(def.hunger || def.hp || def.qi || def.sanity || def.cult || def.moodAll || def.cureBleed || def.cureInfect || def.cat === 'boss');
  }

  useConsumable(id) {
    const total = Math.floor(this.inv?.[id] || 0);
    const available = CoreOverhaul.accessibleUnits(this, id);
    if (total > 0 && available < 1) {
      this.toast?.(`【${ITEMS[id]?.name || id}】存放在宗门。靠近库房取出后才能随身使用。`, 'warn');
      return false;
    }
    if (total === 0 || CoreOverhaul.isPlayerNearStorage(this).ok) return this._useAvailableConsumable(id);
    // 各专用物品沿用原有权威扣账与失败回滚。远行时只对实际扣除的份额重排分账。
    try {
      return this._useAvailableConsumable(id);
    } finally {
      CoreOverhaul.settleFieldSpend(this, id, total, available);
    }
  }

  _useAvailableConsumable(id) {
    const regUse = CoreRegistry.triggerRegisteredItemUse(this, id);
    if (regUse.handled) {
      if (regUse.ok) {
        this.syncBackpack?.();
        this.ui?.renderHotbar?.();
        this.ui?.updateHud?.();
      } else if (regUse.message) {
        this.toast?.(regUse.message, 'warn');
      } else if (regUse.reason === 'insufficient_stock') {
        this.toast?.(`库存中没有【${ITEMS[id]?.name || id}】！`, 'warn');
      }
      return regUse.ok;
    }
    if (Object.hasOwn(Config.BOSS_SUMMON_SPECS, id)) {
      if (!Ranching.isRanchHost(this)) {
        this.toast('联机时请由房主使用召唤祭器。', 'warn');
        return false;
      }
      const result = BossPatterns.summonBossByItem(this, id, { createEnemy });
      if (result.ok) {
        this.syncBackpack();
        this.ui?.renderHotbar?.();
        this.ui?.updateHud?.();
      }
      return result.ok;
    }
    if (id === 'formation_patch_box') {
      if (typeof Formation.useFormationPatchBox === 'function') {
        const res = Formation.useFormationPatchBox(this);
        if (res?.ok) {
          this.syncBackpack();
          this.ui?.updateHud?.();
        }
        return !!res?.ok;
      }
      this.toast('护山大阵修补模块未就绪！', 'warn');
      return false;
    }
    if (id === 'battery') {
      if (typeof Formation.emergencyBatteryCharge === 'function') {
        const res = Formation.emergencyBatteryCharge(this);
        if (res?.ok) {
          this.syncBackpack();
          this.ui?.updateHud?.();
        }
        return !!res?.ok;
      }
      this.toast('护山大阵紧急充能模块未就绪！', 'warn');
      return false;
    }
    // v3.7.0 快捷栏/背包直接开凿四类灵矿晶簇 (geode_earth / geode_frozen / geode_magma / geode_omni)
    if (typeof id === 'string' && Object.hasOwn(GEODE_LOOT_TABLES || {}, id)) {
      const handleGeodeRes = (res) => {
        if (res?.ok) {
          const geodeName = ITEMS[id]?.name || id;
          const outName = ITEMS[res.itemId]?.name || res.itemId;
          this.audio?.play?.(res.isRare ? 'achievement' : 'mine');
          if (this.player) {
            this.spawnParticles?.(this.player.x, this.player.y - 10, res.isRare ? '#fde047' : '#38f9d7', res.isRare ? 16 : 10, { gravity: 180, vyBias: -95, size: 2 });
            this.spawnFloat?.(this.player.x, this.player.y - 24, `开簇得【${outName}】×${res.count}`, res.isRare ? '#fde047' : '#38f9d7');
          }
          this.toast?.(`${res.isRare ? '珍奇现世！' : ''}敲开【${geodeName}】，获得【${outName}】×${res.count}！`, 'good');
          this.ui?.renderHotbar?.();
          this.ui?.updateHud?.();
          return true;
        }
        const geodeMsg = {
          host_only: '联机模式仅房主可开凿晶簇',
          insufficient_stock: `行囊中已无【${ITEMS[id]?.name || id}】！`,
        };
        this.toast?.(geodeMsg[res?.reason] || `当前无法敲开【${ITEMS[id]?.name || id}】`, 'warn');
        return false;
      };
      if (this.multiplayer?.connected && !this.multiplayer.isHost) {
        const rpcRes = NetAuthority.dispatchCommand(this, 'artisan:crack_geode', { geodeId: id }, { onAck: handleGeodeRes });
        if (!rpcRes?.ok) return handleGeodeRes(rpcRes);
        return true;
      }
      const res = ArtisanMachines.crackGeode(this, id);
      return handleGeodeRes(res);
    }
    // v3.7.0 快捷栏/背包直接品尝 12 道田园仙膳与灵茶（统一经权威 consumePastoralDish 扣库存并挂持续增益）
    if (typeof id === 'string' && Object.hasOwn(PASTORAL_DISH_BUFFS || {}, id)) {
      const handleDishRes = (res) => {
        if (res?.ok) {
          const itemDef = ITEMS[id];
          const buffDef = PASTORAL_DISH_BUFFS[id];
          CoreOverhaul.applyMealCultBuff(this, id);
          this.audio?.play?.('harvest');
          if (this.player) {
            this.spawnParticles?.(this.player.x, this.player.y - 8, '#fde047', 10, { gravity: 150, vyBias: -75, size: 2 });
            this.spawnFloat?.(this.player.x, this.player.y - 24, `仙膳增益·${buffDef?.name || itemDef?.name || id}`, '#fde047');
          }
          const durTxt = buffDef?.durationSec ? `（持续 ${buffDef.durationSec} 秒）` : '';
          const feastTxt = id === 'dish_lavish_feast' ? '，周边八格内门人心情同步大增' : '';
          this.toast?.(`品尝【${itemDef?.name || id}】，获得【${buffDef?.name || '仙膳增益'}】${durTxt}${feastTxt}！`, 'good');
          this.ui?.renderHotbar?.();
          this.ui?.updateHud?.();
          return true;
        }
        const dishMsg = {
          host_only: '联机模式仅房主可分发品尝仙膳',
          insufficient_stock: `行囊中已无【${ITEMS[id]?.name || id}】！`,
        };
        this.toast?.(dishMsg[res?.reason] || `当前无法食用【${ITEMS[id]?.name || id}】`, 'warn');
        return false;
      };
      if (this.multiplayer?.connected && !this.multiplayer.isHost) {
        const rpcRes = NetAuthority.dispatchCommand(this, 'artisan:consume_dish', {
          itemId: id,
          x: this.player?.x ?? 0,
          y: this.player?.y ?? 0,
          layer: this.activeLayer || 'surface',
        }, { onAck: handleDishRes });
        if (!rpcRes?.ok) return handleDishRes(rpcRes);
        return true;
      }
      const res = ArtisanMachines.consumePastoralDish(this, id);
      return handleDishRes(res);
    }
    if ((this.inv[id] || 0) < 1) {
      this.toast(`库存中没有【${ITEMS[id]?.name || id}】！`, 'warn');
      return false;
    }
    const def = Object.hasOwn(ITEMS, id) ? ITEMS[id] : null;
    const p = this.player;

    // P1-16：创伤专药（止血绷带/消毒灵液/接骨夹板/护脉暖膏/抗生素等）优先走权威 Anatomy.treatCondition，
    // 治愈成功才由权威接口扣除 1 份，健康无伤时不白耗专药！
    if (this._isAnatomyTraumaMedicine(id) && typeof Anatomy.treatCondition === 'function') {
      const treatRes = Anatomy.treatCondition(this, id);
      if (treatRes?.ok) {
        this.syncBackpack();
        this.ui?.updateHud?.();
        return true;
      }
      if (treatRes?.reason === 'nothing_to_treat') {
        const hasFallbackBenefit = !!(
          def && (
            def.hunger || def.sanity || def.qi || def.cult || def.moodAll ||
            (def.hp && p && Number(p.hp) < Number(p.maxHp || 100))
          )
        );
        if (!hasFallbackBenefit) {
          this.toast(`当前体魄无对应伤势，已保留【${def?.name || id}】未消耗！`, 'info');
          return false;
        }
      } else {
        return false;
      }
    }

    if (!def) {
      this.toast(`物品【${id}】不可直接使用！`, 'warn');
      return false;
    }

    if (id === 'boss_talisman') {
      if (this.multiplayer?.connected && !this.multiplayer.isHost) {
        this.toast('[联机] 仅房主可祭出血煞召魔符召唤世界 Boss（已保留符箓）！', 'warn');
        return false;
      }
      const world = this.getCurrentWorld?.();
      let spawnPt = null;
      if (world && typeof World.findReachableSpawn === 'function') {
        const found = World.findReachableSpawn(world, {
          origin: { x: p.x, y: p.y },
          target: { x: p.x, y: p.y },
          minDistance: 160,
          maxDistance: 360,
          clearanceRadius: 1,
          avoidRock: true,
        });
        if (found && Number.isFinite(found.x) && Number.isFinite(found.y)) {
          spawnPt = { x: found.x, y: found.y };
        }
      } else if (world) {
        const fallbackDirs = [[7, 0], [-7, 0], [0, 7], [0, -7], [5, 5], [-5, 5], [5, -5], [-5, -5]];
        const ptx = Math.floor(p.x / TILE_SIZE);
        const pty = Math.floor(p.y / TILE_SIZE);
        for (const [dx, dy] of fallbackDirs) {
          const t = this._getTile(world, ptx + dx, pty + dy, false);
          const blocked = !t || t.rock || t.resource?.isMountainRock || t.ground === 'water' || t.ground === 'lava_moat' || t.ground === 'poison_moat' || t.ground === 'void_space' || t.ground === 'ruin_wall' || t.building;
          if (!blocked) {
            spawnPt = { x: (ptx + dx) * TILE_SIZE + 16, y: (pty + dy) * TILE_SIZE + 16 };
            break;
          }
        }
      }
      if (!spawnPt) {
        this.toast('附近山岩阻隔或无可通行落点，无法召唤【青铜古煞王】！（已保留血煞召魔符）', 'warn');
        return false;
      }
      this.inv[id] -= 1;
      if (Math.floor(this.inv[id] || 0) <= 0) this.syncBackpack();
      const en = createEnemy('boss_bronze', spawnPt.x, spawnPt.y);
      en.aggro = true;
      this.getCurrentEnemies().push(en);
      this.audio.play('boss');
      this.toast('血煞冲天！【Boss·青铜古煞王】已降临战场！', 'warn');
      this.addLog('掌门祭出血煞召魔符，成功召唤上古Boss【青铜古煞王】！', 'warn');
      return true;
    }

    // 服食当刻同步核销农货批次，防止同类补货后沿用旧凭证；联机客机直接核销自身私有行囊与账本！
    if (def.hunger) {
      if (this.multiplayer?.connected && !this.multiplayer.isHost) {
        if ((this.inv[id] || 0) < 1) {
          this.toast('灵粮不足，本次未服用', 'warn');
          return false;
        }
        this.inv[id] -= 1;
        if (Array.isArray(this.farmEconomy?.ledger)) {
          const lot = this.farmEconomy.ledger.find((b) => b && b.itemId === id && b.quantity > 0);
          if (lot) {
            lot.quantity -= 1;
            if (lot.quantity <= 0) {
              this.farmEconomy.ledger = this.farmEconomy.ledger.filter((b) => b && b.quantity > 0);
            }
          }
        }
        if (Math.floor(this.inv[id] || 0) <= 0) this.syncBackpack();
      } else {
        const used = FarmEconomy.consumeLedgerStock(this, id, 1);
        if (!used.ok) {
          this.toast(used.reason === 'host_only' ? '请由掌门分发灵粮' : '灵粮不足，本次未服用', 'warn');
          return false;
        }
      }
    } else {
      this.inv[id] -= 1;
      if (Math.floor(this.inv[id] || 0) <= 0) this.syncBackpack();
    }
    if (id === 'sky_lantern') {
      if (typeof Strategy.useSkyLantern === 'function') {
        Strategy.useSkyLantern(this);
      } else {
        if (def?.sanity) p.sanity = Math.min(100, p.sanity + def.sanity);
        if (def?.qi) p.qi = Math.min(p.maxQi, p.qi + def.qi);
        for (const d of this.disciples || []) {
          if (d && d.hp > 0) d.mood = Math.min(100, (d.mood ?? 80) + (def?.moodAll || 10));
        }
        this.audio.play('firework');
        this.spawnParticles(p.x, p.y - 16, '#fb923c', 16, { gravity: -35, vyBias: -60, size: 3 });
        this.toast('放飞祈福孔明灯！全宗门心情与气运提升！', 'good');
      }
      return;
    }
    const alchemyBundleMult = SandboxFusion.getFusionStatModifiers?.(this)?.consumableMult || 1.0;
    const herbMult = ((Array.isArray(p.daoSkills) && p.daoSkills.includes('herb_master')) ? 1.35 : 1.0) * alchemyBundleMult;
    if (def.hp) p.hp = Math.min(p.maxHp, p.hp + Math.round(def.hp * herbMult));
    if (def.hunger) p.hunger = Math.min(100, p.hunger + Math.round(def.hunger * herbMult));
    if (def.sanity) p.sanity = Math.min(100, p.sanity + Math.round(def.sanity * herbMult));
    if (def.qi) p.qi = Math.min(p.maxQi, p.qi + Math.round(def.qi * herbMult));
    if (def.cult) p.cult += Math.round(def.cult * herbMult);
    if (def.moodAll) {
      for (const d of this.disciples || []) {
        if (d && d.hp > 0) d.mood = Math.min(100, (d.mood ?? 80) + def.moodAll);
      }
    }
    if (def.cureBleed) p.bleeding = 0;
    if (def.cureInfect) p.infected = 0;
    const mealBuff = CoreOverhaul.applyMealCultBuff(this, id);
    CoreOverhaul.reconcilePocketAndStorage(this);
    this.audio.play('harvest');
    this.spawnParticles(p.x, p.y, '#7bc47f', 8);
    const buffTxt = mealBuff
      ? `（${mealBuff.name}：修为 ×${mealBuff.cultMult.toFixed(2)}，采伐 ×${mealBuff.workMult.toFixed(2)}，持续 ${Math.round(mealBuff.remainingSec)}s）`
      : '';
    this.toast(`已使用【${def.name}】！${buffTxt}`, 'good');
    return true;
  }

  // ===== 钓鱼小游戏（v2.5 竖排灵玉浮标收杆优先，向下兼容旧版横条） =====
  startFishing() {
    if (typeof Entities.startFishingMinigame === 'function') {
      if (this.fishingMini?.active) return;
      Entities.startFishingMinigame(this);
      this.ui?.updateFishingMini?.();
      return;
    }
    this.fishing = {
      active: true,
      pos: 0,
      dir: 1,
      zoneStart: 25 + Math.random() * 45,
      zoneWidth: 24,
    };
    document.getElementById('fishZone').style.left = `${this.fishing.zoneStart}%`;
    document.getElementById('fishZone').style.width = `${this.fishing.zoneWidth}%`;
    document.getElementById('fishingWidget').classList.remove('hidden');
  }

  attemptReelFish() {
    if (!this.fishing.active) return;
    const f = this.fishing;
    f.active = false;
    document.getElementById('fishingWidget')?.classList.add('hidden');
    if (f.pos >= f.zoneStart && f.pos <= f.zoneStart + f.zoneWidth) {
      const fishBonus = ArtisanMachines.getActivePastoralBuffModifiers(this)?.fishBonus || 0;
      const seasonalFishId = ArtisanMachines.rollSeasonalFish(this.seasonIdx ?? 0, this.weather, this.timeOfDay);
      const giveFish = (seasonalFishId && Object.hasOwn(ITEMS, seasonalFishId)) ? seasonalFishId : 'fish';
      const fishName = ITEMS[giveFish]?.name || '灵泉锦鲤';
      const r = Math.random();
      if (r < 0.72) {
        this.addItem(giveFish, 1);
        let roeTxt = '';
        if (Object.hasOwn(ITEMS, 'fish_roe') && Math.random() < Math.min(0.75, 0.25 + fishBonus * 0.25)) {
          this.addItem('fish_roe', 1);
          roeTxt = '，并附获【灵鱼珍籽】×1';
        }
        this.toast(`钓获当季鲜鱼【${fishName}】×1${roeTxt}！`, 'good');
      } else if (r < 0.90) {
        this.addItem('spirit_stone', 2);
        this.addItem(giveFish, 1);
        this.toast(`钓起沉底宝箱：获得【纯化灵石】×2 与【${fishName}】×1！`, 'good');
      } else {
        this.addItem('battery', 1);
        this.addItem('scrap', 3);
        this.toast('从河底捞出旧时代【聚灵电池】×1 与废料×3！', 'good');
      }
      if (this.stats && typeof this.stats === 'object') {
        this.stats.fishCaught = (this.stats.fishCaught || 0) + 1;
      }
      this.audio.play('harvest');
    } else {
      this.toast('灵鱼脱钩游走了，请再试一次！', 'warn');
    }
  }

  // TacticalBar 以游戏实例为回调宿主。只有集结和集火需要下一次地图点击。
  onTargetModeChange(kind) {
    if (!kind) return;
    this.clearBuildSelection();
    this.mouse.down = false;
    this.boxSelect = null;
    this.toast(kind === 'rally' ? '点击地图指定集结点' : '点击要集火的敌军或工事');
  }

  _commandUnits() {
    const active = (this.disciples || []).filter(d => Entities.isDiscipleActiveOnLayer(this, d));
    const siege = this.activeLayer === 'siege';
    const selected = active.filter(d => d.selected && (siege || d.drafted || this.controlMode === 'colony'));
    if (selected.length) return selected;
    return active.filter(d => siege || d.drafted || (this.passSiege?.active && d.role === 'soldier'));
  }

  _syncTacticalSelection() {
    const units = this._commandUnits();
    this.tacticalBar.selectedUnitIds = units.map(d => d.id);
    return units.length > 0;
  }

  _enemyAtPointer() {
    let nearest = null, distance = 32;
    for (const enemy of this.getCurrentEnemies()) {
      if (!enemy || enemy.hp <= 0) continue;
      const dist = Math.hypot(enemy.x - this.mouse.worldX, enemy.y - this.mouse.worldY);
      if (dist < distance) { distance = dist; nearest = enemy; }
    }
    return nearest;
  }

  _orderAtPointer() {
    const world = this.getCurrentWorld();
    const { tx, ty } = this.hoverTile;
    const { worldX: wx, worldY: wy } = this.mouse;
    const units = this._commandUnits();
    if (!units.length) {
      if (this.controlMode !== 'colony') playerQiDash(this, wx, wy);
      return;
    }

    // 精确点中工事优先于附近敌人，不向实心建筑中心发出移动命令。
    const anchor = World.getBuildingAnchorTile(world, tx, ty);
    if (anchor?.building?.hostile && anchor.building.hp > 0) {
      const seq = this._orderSeq = (this._orderSeq || 0) + 1;
      const result = SiegeOrders.issueOrder(this, {
        battleId: this.siegeBattleId || `${this.activeLayer}_battle`,
        unitIds: units.map(d => d.id),
        kind: 'attackBuilding',
        target: { layer: this.activeLayer, tx: anchor.x, ty: anchor.y },
        seq,
      });
      if (!result.ok) return;
      this.tacticalBar?.setActiveOrder('focus');
      this.audio.play('click');
      this.spawnParticles((anchor.x + 0.5) * TILE_SIZE, (anchor.y + 0.5) * TILE_SIZE, '#e05844', 10);
      this.toast(`集火指令：${result.affectedCount} 名将士猛攻【${BUILDINGS[anchor.building.id]?.name || '敌方工事'}】！`, 'warn');
      return;
    }

    // 亲身模式没有框选或征召时，空地右键仍是掌门的闪避。
    if (this.controlMode !== 'colony' && !units.some(d => d.selected || d.drafted)) {
      playerQiDash(this, wx, wy);
      return;
    }
    const enemy = this._enemyAtPointer();
    for (const d of units) {
      clearBattleOrders(d);
      if (enemy) ColonyZones.issueDraftAttackOrder(d, enemy, { autoDraft: true });
      else ColonyZones.issueDraftMoveOrder(d, wx, wy, { autoDraft: true });
    }
    this.lastTacticalOrder = null;
    this.tacticalBar?.setActiveOrder(enemy ? 'focus' : 'rally');
    this.audio.play('click');
    this.spawnParticles(enemy?.x ?? wx, enemy?.y ?? wy, enemy ? '#ef4444' : '#57c4ad', 8);
    this.toast(enemy ? `征召集火：${units.length} 名门人锁定【${enemy.name || '敌寇'}】！`
      : `征召走位：已派遣 ${units.length} 名门人前往指定阵位！`);
  }

  // ===== 自定义键位系统（本地持久化 + 冲突自动互换 + 全局逻辑键码映射）=====
  _showEntryControlsGuide(durationMs = 7500) {
    if (typeof this.ui?.showEntryControlsGuide === 'function') {
      this.ui.showEntryControlsGuide(durationMs);
    } else if (typeof this.ui?.triggerEntryControlsGuide === 'function') {
      this.ui.triggerEntryControlsGuide(durationMs);
    }
  }

  getKeybindDefs() {
    return KEYBIND_DEFS;
  }

  formatKeyCodeLabel(code) {
    return formatKeyCodeLabel(code);
  }

  _resolveKeybindAction(action) {
    if (!action) return '';
    return KEYBIND_ACTION_ALIASES[action] || action;
  }

  _rebuildKeybindLookup() {
    this._physicalToCanonical.clear();
    for (const def of KEYBIND_DEFS) {
      const phys = this.keybinds[def.action] || def.defaultCode;
      this._physicalToCanonical.set(phys, def.canonical);
    }
  }

  _loadKeybinds() {
    const map = {};
    for (const def of KEYBIND_DEFS) map[def.action] = def.defaultCode;
    try {
      const raw = localStorage.getItem('lingshu_keybinds');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          const normalized = {};
          for (const [k, v] of Object.entries(parsed)) {
            normalized[this._resolveKeybindAction(k)] = v;
          }
          const used = new Set();
          for (const def of KEYBIND_DEFS) {
            const val = normalized[def.action];
            if (typeof val === 'string' && val.length >= 2 && val.length <= 24 && !KEYBIND_RESERVED_CODES.has(val) && !used.has(val)) {
              map[def.action] = val;
              used.add(val);
            }
          }
          for (const def of KEYBIND_DEFS) {
            if (!used.has(map[def.action])) {
              used.add(map[def.action]);
            }
          }
        }
      }
    } catch (_) {}
    this.keybinds = map;
    this._rebuildKeybindLookup();
  }

  _saveKeybinds() {
    try {
      localStorage.setItem('lingshu_keybinds', JSON.stringify(this.keybinds));
    } catch (_) {}
  }

  resolveLogicalKeyCode(physicalCode) {
    if (!physicalCode) return '';
    if (this._physicalToCanonical?.has(physicalCode)) {
      return this._physicalToCanonical.get(physicalCode);
    }
    if (this._managedCanonicalSet?.has(physicalCode)) {
      return '__unbound__';
    }
    return physicalCode;
  }

  getKeyCodeForAction(action) {
    const canonicalAction = this._resolveKeybindAction(action);
    const def = KEYBIND_DEFS.find(d => d.action === canonicalAction);
    if (!def) return '';
    return this.keybinds?.[canonicalAction] || def.defaultCode;
  }

  getKeybindCode(id) {
    return this.getKeyCodeForAction(id);
  }

  getKeyLabelForAction(action) {
    return formatKeyCodeLabel(this.getKeyCodeForAction(action));
  }

  getKeybindLabel(id) {
    return this.getKeyLabelForAction(id);
  }

  getMoveKeysSummary() {
    const u = this.getKeyLabelForAction('moveUp');
    const l = this.getKeyLabelForAction('moveLeft');
    const d = this.getKeyLabelForAction('moveDown');
    const r = this.getKeyLabelForAction('moveRight');
    if (u === 'W' && l === 'A' && d === 'S' && r === 'D') return 'WASD';
    return `${u}/${l}/${d}/${r}`;
  }

  setKeybind(action, newPhysicalCode) {
    const canonicalAction = this._resolveKeybindAction(action);
    const def = KEYBIND_DEFS.find(d => d.action === canonicalAction);
    if (!def) return { ok: false, reason: '未知动作' };
    const code = String(newPhysicalCode || '').trim();
    if (!code || KEYBIND_RESERVED_CODES.has(code)) {
      return { ok: false, reason: '该按键为系统保留键，无法绑定' };
    }
    const prevCode = this.getKeyCodeForAction(canonicalAction);
    if (prevCode === code) {
      return { ok: true, swappedWith: null };
    }
    let swappedDef = null;
    for (const other of KEYBIND_DEFS) {
      if (other.action !== canonicalAction && this.getKeyCodeForAction(other.action) === code) {
        this.keybinds[other.action] = prevCode;
        swappedDef = other;
        break;
      }
    }
    this.keybinds[canonicalAction] = code;
    this._rebuildKeybindLookup();
    this._saveKeybinds();
    this.keys = {};
    this._heldPhysicalKeys?.clear?.();
    this.ui?.refreshKeybindDisplays?.();
    return { ok: true, swappedWith: swappedDef ? swappedDef.label : null, prevCode };
  }

  resetKeybinds() {
    for (const def of KEYBIND_DEFS) {
      this.keybinds[def.action] = def.defaultCode;
    }
    this._rebuildKeybindLookup();
    this._saveKeybinds();
    this.keys = {};
    this._heldPhysicalKeys?.clear?.();
    this.ui?.refreshKeybindDisplays?.();
  }

  resetKeybindsToDefault() {
    this.resetKeybinds();
  }

  // ===== 主键鼠交互 =====
  _bindInputs() {
    // 捕获阶段优先处理设置界面的「自定义改键」监听，防止任何弹窗/快捷监听误触发
    window.addEventListener('keydown', (e) => {
      if (this.ui?._capturingKeybindAction) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.ui._handleKeybindCaptureKey(e);
      }
    }, true);

    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
        if (e.code === 'Escape') {
          try { document.activeElement.blur(); } catch (_) {}
        } else {
          return;
        }
      }
      const code = this.resolveLogicalKeyCode(e.code);
      this._heldPhysicalKeys.set(e.code, code);
      if (code && code !== '__unbound__') this.keys[code] = true;
      if (!this.running) {
        if (code === 'Escape' && this.ui?.currentModal) {
          e.preventDefault();
          this.ui.closeModal();
        }
        return;
      }
      if (isPrologueActive()) return;

      // ? (Shift+/) 随时开关情境快捷键与手柄速查浮层
      if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
        e.preventDefault();
        this.ui.toggleHotkeyOverlay();
        return;
      }
      if (this.ui.hotkeyOverlayOpen) {
        if (code === 'Escape') {
          e.preventDefault();
          this.ui.toggleHotkeyOverlay(false);
        }
        return;
      }

      // 360° 深空仙舟舰队战键位优先接管
      if (isSpaceBattleActive(this)) {
        if (handleSpaceBattleKeyDown(this, code, e.repeat)) e.preventDefault();
        return;
      }

      // v2.6 程序化肉鸽秘境独立键位路由
      if (Realm?.isSecretRealmActive?.(this)) {
        if (Realm.handleSecretRealmKeyDown?.(this, code)) e.preventDefault();
        return;
      }

      // v2.5 互动垂钓竖排收杆优先接管 Space / Esc
      if (this.fishingMini?.active) {
        if (code === 'Space') {
          e.preventDefault();
          Entities.setFishingHolding?.(this, true);
          return;
        }
        if (code === 'Escape') {
          e.preventDefault();
          this._cancelTransientActions();
          this.toast('✦ 已收回灵泉钓竿。');
          return;
        }
      }

      if (this.fishing.active && code === 'Space') {
        e.preventDefault();
        this.attemptReelFish();
        return;
      }

      // v3.2 3选1肉鸽赐福浮层优先响应 [1]/[2]/[3] 秒选，期间屏蔽世界按键
      if (this.ui?.isRiftBlessingPickerOpen?.()) {
        if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
          e.preventDefault();
          const idx = Number(code.replace('Digit', '')) - 1;
          this.ui.pickRiftBlessingByIndex(idx);
        }
        return;
      }

      // 叙事抉择弹窗或立绘对话激活时屏蔽游戏快捷键
      if (this.activeEvent || this.npcDialogueOpen) return;
      // 弹窗可用方向键、空格和 Tab 操作，不能同时发出地面命令。
      if (this.hasBlockingModal && /^(Tab|Space|Home|Key[TCXZFBRQ]|Arrow(Up|Down|Left|Right))$/.test(code)) {
        this.keys[code] = false;
        return;
      }

      if (!this.hasBlockingModal && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (code === 'F3') {
          e.preventDefault();
          if (!e.repeat) this.colonyHud?.toggleLogisticsOverlay();
          return;
        }
        if (code === 'Escape' && this.tacticalBar?.pendingTargetKind) {
          e.preventDefault();
          this.tacticalBar.setPendingTargetMode(null);
          return;
        }
        if (code === 'KeyF' && this.activeLayer === 'siege' && this.worlds.siege?.operation && this.controlMode !== 'colony') {
          const mark = SiegeCampaign.tracking(this);
          if (mark?.interact) {
            e.preventDefault();
            if (!e.repeat) SiegeCampaign.interact(this, mark);
            return;
          }
        }
        if (this.activeLayer === 'siege' && !this.worlds.siege?.victoryClaimed && this.tacticalBar && (code === 'KeyB' || code === 'KeyF')) {
          e.preventDefault();
          if (e.repeat || !this._syncTacticalSelection()) return;
          if (code === 'KeyB') this.tacticalBar.handleKeyDown(this, code);
          else {
            const kind = this.tacticalBar.pendingTargetKind === 'focus' ? null : 'focus';
            this.tacticalBar.setPendingTargetMode(kind);
            this.onTargetModeChange(kind);
          }
          return;
        }
        if (code === 'KeyB' || ((code === 'KeyT' || code === 'KeyR') && (this.buildSelection || this.getActiveSlot?.()?.type === 'build')) || code === 'Escape') {
          this.colonyHud?.onKey(e);
          if (e.defaultPrevented) return;
        }
      }

      if (code === 'F5') {
        e.preventDefault();
        if (!e.repeat) this.quickSaveF5();
        return;
      }
      if (code === 'F8') {
        e.preventDefault();
        if (!e.repeat) this.ui?.openQuickLoadConfirm?.();
        return;
      }

      if (code === 'Tab') { e.preventDefault(); this.toggleControlMode(); }
      else if (code === 'Escape') {
        e.preventDefault();
        if (this.ui?.radialWheelOpen) {
          this._cancelQHoldWheel();
        } else if (this.ui.currentModal) this.ui.closeModal();
        else if (this.buildSelection || this.activeBlueprint || this.blueprintCaptureBox || this.activeEdictSelection || this.activeMegaSelection || this.activeZoneTool || this.zoneDrag || this.activeOrderTool || this.orderDrag) this.clearBuildSelection();
        else this.ui.openModal('pause', null, { bypassLock: true });
      } else if (code === 'KeyT') {
        if (this.activeBlueprint && typeof this.buildSelection === 'string' && this.buildSelection.startsWith('__custom_bp__:')) {
          const rotated = Blueprints.rotateBlueprint?.(this.activeBlueprint);
          if (rotated) {
            this.activeBlueprint = rotated;
            this.audio.play('click');
            this.toast(`↻ 蓝图【${rotated.name}】已顺时针旋转 90°（${rotated.width}×${rotated.height}）`, 'good');
          }
        } else {
          this.buildDir = (this.buildDir + 1) % 4;
          this.audio.play('click');
        }
      } else if (code === 'Home' && EQUIPMENT.relics[this.player?.relic]?.recallEnabled) {
        e.preventDefault();
        if (!e.repeat) this.recallToSectHome();
      } else if ((code === 'PageDown' || code === 'PageUp') && !this.ui?.currentModal && this.activeLayer !== 'siege') {
        e.preventDefault();
        if (!e.repeat) {
          const curZ = this.activeLayer === 'surface' ? 0 : (this.activeLayer === 'cavern' ? -1 : (this.activeLayer === 'cavern_z2' ? -2 : -3));
          const targetZ = code === 'PageDown' ? Math.max(-3, curZ - 1) : Math.min(0, curZ + 1);
          if (targetZ !== curZ) {
            const res = DwarfFortress.requestDepthTravel(this, targetZ);
            if (!res?.ok && res?.reason) {
              this.toast((res.reason === 'stair_required' || res.reason === 'stairs_required') ? '需在本层建造【旋转楼梯】方可继续深入地底！' : '当前无法切换地层深度', 'warn');
            }
          }
        }
      } else if (code === 'KeyF') {
        if (!e.repeat || this.activeLayer !== 'cavern' || !nearbyTrial(this)) this._handleInteractKey();
      }
      else if (code === 'KeyR') {
        if (e.repeat || this.ui?.currentModal) return;
        const unlocked = typeof RealmPowers.isAnyPowerUnlocked === 'function'
          ? RealmPowers.isAnyPowerUnlocked(this)
          : ((RealmPowers.getPlayerRealmIdx?.(this) || 0) >= 3);
        if (unlocked && !e.shiftKey) {
          this.castSmartRealmPower();
        } else {
          this._handleMountKey();
        }
      }
      else if (code === 'KeyQ') {
        if (!e.repeat && !this.ui?.currentModal) {
          this._startQHoldWheel();
        }
      }
      else if (code === 'KeyE') this.ui.toggleModal('inventory');
      else if (code === 'KeyH') this.ui.toggleModal('codex');
      else if (code === 'KeyI') this.ui.toggleModal('craft');
      else if (code === 'KeyK') {
        if (!this.isUnlocked('tech') && (this.tutorialStep >= 1 || (this.player?.cult || 0) >= 25 || (this.player?.realm || 0) >= 1)) {
          this.ui.toggleModal('tech', 'dao', { bypassLock: true });
        } else {
          this.ui.toggleModal('tech');
        }
      }
      else if (code === 'KeyP') this.ui.toggleModal('colony');
      else if (code === 'KeyM') this.ui.toggleModal('worldmap');
      else if (code === 'KeyV') {
        if (this.ui?.currentModal === 'market') {
          this.ui.closeModal();
        } else if (!this.ui?.currentModal && !this.activeEvent && !this.npcDialogueOpen && (this.player?.realm || 0) >= 4 && !e.shiftKey) {
          if (!e.repeat) this.toggleSwordFlight();
        } else {
          this.ui.toggleModal('market');
        }
      }
      else if (code === 'KeyG') this.ui.toggleModal('oracle');
      else if (code === 'KeyZ') {
        if (!this.ui.currentModal && this.activeLayer === 'surface' && (this.controlMode === 'colony' || this.activeZoneTool || this.buildSelection)) {
          this.setZoneTool(this.activeZoneTool ? null : 'growing');
        } else {
          this.setSquadOrder('follow');
        }
      }
      else if (code === 'KeyX') this.setSquadOrder('charge');
      else if (code === 'KeyC') {
        if (this.activeLayer !== 'siege' && this.controlMode !== 'colony') {
          this.triggerOverclock();
        } else {
          this.setSquadOrder('hold');
        }
      }
      else if (code === 'Enter') {
        if (!this.ui.currentModal && this.multiplayer?.connected) {
          e.preventDefault();
          this.ui?.toggleCoopChatBar?.(true);
        }
      }
      else if (code === 'Space') {
        e.preventDefault();
        if (e.repeat || performance.now() < (this._fishingSpaceGuardUntil || 0)) return;
        if (this.speed === 0 || this.controlMode === 'colony') {
          this.setSpeed(this.speed === 0 ? 1 : 0);
        } else if (!this.ui.currentModal && this.player) {
          // v3.1.0 Space 键丝滑无敌帧灵气翻滚（优先沿移动方向，静止时朝光标方向！）
          let dx = 0, dy = 0;
          if (this.keys['KeyW'] || this.keys['ArrowUp']) dy -= 1;
          if (this.keys['KeyS'] || this.keys['ArrowDown']) dy += 1;
          if (this.keys['KeyA'] || this.keys['ArrowLeft']) dx -= 1;
          if (this.keys['KeyD'] || this.keys['ArrowRight']) dx += 1;
          const tx = (dx || dy) ? (this.player.x + dx * 140) : this.mouse.worldX;
          const ty = (dx || dy) ? (this.player.y + dy * 140) : this.mouse.worldY;
          if (playerQiDash(this, tx, ty)) {
            Multiplayer.broadcastAction?.(this, 'attack', {
              angle: Math.atan2(ty - this.player.y, tx - this.player.x),
              weapon: 'dash',
              x: this.player.x,
              y: this.player.y,
            });
          }
        }
      }
      else if (code.startsWith('Digit')) {
        const raw = Number(code.replace('Digit', ''));
        if (raw >= 1 && raw <= 9) this.selectHotbar(raw - 1);
        else if (raw === 0) this.selectHotbar(9);
      }
    });

    window.addEventListener('keyup', (e) => {
      const held = this._heldPhysicalKeys.get(e.code);
      this._heldPhysicalKeys.delete(e.code);
      const code = this.resolveLogicalKeyCode(e.code);
      if (held && held !== '__unbound__') this.keys[held] = false;
      if (code && code !== '__unbound__') this.keys[code] = false;
      if ((held === 'KeyQ' || code === 'KeyQ') && this._qHoldState?.down) {
        this._releaseQHoldWheel();
      }
      if (this.fishingMini?.active && (held === 'Space' || code === 'Space')) {
        Entities.setFishingHolding?.(this, false);
      }
    });
    window.addEventListener('blur', () => {
      this.keys = {};
      this._heldPhysicalKeys.clear();
      this.mouse.down = false;
      this._resetSwordCharge?.();
      this.boxSelect = null;
      this.blueprintCaptureBox = null;
      this.zoneDrag = null;
      this._devBrushDragging = false;
      this._devBrushLastTileKey = null;
      this._cancelQHoldWheel();
      if (this.fishingMini?.active) Entities.setFishingHolding?.(this, false);
      if (this.player) this.player.stealth = false;
    });

    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
      if (isSpaceBattleActive(this)) {
        handleSpaceBattleMouse(this, 'move', this.mouse.x, this.mouse.y, e.button);
        return;
      }
      if (Realm?.isSecretRealmActive?.(this)) {
        Realm.handleSecretRealmMouse?.(this, 'move', this.mouse.x, this.mouse.y, e.button);
        return;
      }
      this._updateMouseWorld();
      if (
        this._devBrushDragging &&
        this._devBrush?.active &&
        this._devBrush.allowDrag &&
        typeof this._devBrush.onPaint === 'function'
      ) {
        const btx = this.hoverTile?.tx;
        const bty = this.hoverTile?.ty;
        const tileKey = (btx !== undefined && bty !== undefined) ? `${btx},${bty}` : null;
        if (tileKey && tileKey !== this._devBrushLastTileKey) {
          this._devBrushLastTileKey = tileKey;
          try {
            this._devBrush.onPaint(this, {
              tx: btx,
              ty: bty,
              worldX: this.mouse.worldX,
              worldY: this.mouse.worldY,
              button: e.button,
              ctrlKey: e.ctrlKey,
              shiftKey: e.shiftKey,
              isDrag: true,
            });
          } catch (err) {
            console.error('[DevBrush] drag onPaint error:', err);
          }
        }
      }
      if (this.boxSelect) {
        this.boxSelect.x2 = this.mouse.worldX;
        this.boxSelect.y2 = this.mouse.worldY;
      }
      if (this.blueprintCaptureBox && this.hoverTile) {
        this.blueprintCaptureBox.tx2 = this.hoverTile.tx;
        this.blueprintCaptureBox.ty2 = this.hoverTile.ty;
      }
      if (this.zoneDrag && this.hoverTile) {
        this.zoneDrag.x2 = this.hoverTile.tx;
        this.zoneDrag.y2 = this.hoverTile.ty;
      }
      if (this.orderDrag && this.hoverTile) {
        this.orderDrag.x2 = this.hoverTile.tx;
        this.orderDrag.y2 = this.hoverTile.ty;
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.running || this.hasBlockingModal || this.npcDialogueOpen || this.activeEvent ||
          this.ui?.radialWheelOpen || this.ui?.isRiftBlessingPickerOpen?.()) return;
      if (isSpaceBattleActive(this)) {
        const rect = this.canvas.getBoundingClientRect();
        handleSpaceBattleMouse(this, 'down', e.clientX - rect.left, e.clientY - rect.top, e.button);
        return;
      }
      if (Realm?.isSecretRealmActive?.(this)) {
        const rect = this.canvas.getBoundingClientRect();
        Realm.handleSecretRealmMouse?.(this, 'down', e.clientX - rect.left, e.clientY - rect.top, e.button);
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
      this._updateMouseWorld();
      if (this.tacticalBar?.pendingTargetKind && (e.button === 0 || e.button === 2)) {
        if (e.button === 2 || !this._syncTacticalSelection()) this.tacticalBar.setPendingTargetMode(null);
        else this.tacticalBar.handleMapClick(this, this.mouse.worldX, this.mouse.worldY, {
          ...this.hoverTile, enemy: this._enemyAtPointer(),
        });
        return;
      }
      if (e.button === 2) {
        if (this.buildSelection || this.activeEdictSelection || this.activeMegaSelection || this.activeZoneTool || this.zoneDrag || this.activeOrderTool || this.orderDrag) {
          this.clearBuildSelection();
          this.audio.play('click');
          this.ui?.updateHud?.();
          return;
        }
        this._orderAtPointer();
        return;
      }

      if (e.button === 0) {
        if (this.ui?.radialWheelOpen || this.ui?.isRiftBlessingPickerOpen?.()) return;
        if (this._devAltTeleport && e.altKey && this.player && this.getCurrentWorld?.()) {
          this._updateMouseWorld();
          const tpX = this.mouse.worldX;
          const tpY = this.mouse.worldY;
          this.player.x = tpX;
          this.player.y = tpY;
          if (this.camera) {
            this.camera.x = tpX;
            this.camera.y = tpY;
          }
          this.spawnParticles?.(tpX, tpY, '#38f9d7', 16, { gravity: 90, vyBias: -55, size: 2 });
          this.spawnParticles?.(tpX, tpY, '#fde047', 10, { gravity: 70, vyBias: -45, size: 2 });
          this.audio?.play?.('dash');
          return;
        }
        if (this._devBrush?.active && typeof this._devBrush.onPaint === 'function') {
          this._updateMouseWorld();
          const btx = this.hoverTile?.tx;
          const bty = this.hoverTile?.ty;
          this._devBrushDragging = true;
          this._devBrushLastTileKey = (btx !== undefined && bty !== undefined) ? `${btx},${bty}` : null;
          try {
            this._devBrush.onPaint(this, {
              tx: btx,
              ty: bty,
              worldX: this.mouse.worldX,
              worldY: this.mouse.worldY,
              button: e.button,
              ctrlKey: e.ctrlKey,
              shiftKey: e.shiftKey,
              isDrag: false,
            });
          } catch (err) {
            console.error('[DevBrush] onPaint error:', err);
          }
          return;
        }
        if (this.fishingMini?.active) {
          this.mouse.down = true;
          Entities.setFishingHolding?.(this, true);
          return;
        }
        // v3.2/v3.3 #27/#28 联机副驾炮塔 360° 鼠标输入（严格仅在 gunner_seat_ack 确认落座后生效）
        if (this._getConfirmedGunnerSeat?.()) {
          this.mouse.down = true;
          this._fireCoopGunnerTurret(this.mouse.worldX, this.mouse.worldY);
          return;
        }
        if (this.activeEdictSelection && this.hoverTile) {
          const kind = this.activeEdictSelection;
          const res = OrbitalDescent.castTerraformingEdict?.(this, kind, this.hoverTile.tx, this.hoverTile.ty);
          if (res?.ok) {
            this.activeEdictSelection = null;
          }
          this.ui?.updateHud?.();
          return;
        }
        if (this.activeMegaSelection && this.hoverTile) {
          const kind = this.activeMegaSelection;
          const res = Megastructures.startMegastructure?.(this, kind, this.hoverTile.tx, this.hoverTile.ty);
          if (res?.ok) {
            this.activeMegaSelection = null;
            this.syncBackpack?.();
          }
          this.ui?.updateHud?.();
          return;
        }
        if (this.activeOrderTool && this.hoverTile && this.activeLayer === 'surface') {
          this.orderDrag = {
            kind: this.activeOrderTool,
            x1: this.hoverTile.tx,
            y1: this.hoverTile.ty,
            x2: this.hoverTile.tx,
            y2: this.hoverTile.ty,
          };
          return;
        }
        if (this.activeZoneTool && this.hoverTile && this.activeLayer === 'surface') {
          this.zoneDrag = {
            kind: this.activeZoneTool,
            x1: this.hoverTile.tx,
            y1: this.hoverTile.ty,
            x2: this.hoverTile.tx,
            y2: this.hoverTile.ty,
          };
          return;
        }
        if (this.buildSelection === '__capture_bp__' && this.hoverTile) {
          this.blueprintCaptureBox = {
            tx1: this.hoverTile.tx,
            ty1: this.hoverTile.ty,
            tx2: this.hoverTile.tx,
            ty2: this.hoverTile.ty,
            isTileCoord: true,
          };
        } else if (this.buildSelection) {
          this.mouse.down = this.buildSelection === 'belt' || this.buildSelection === 'stone_floor';
          this._placeBuildingAtHover();
        } else if (this.controlMode === 'colony') {
          this.boxSelect = { x1: this.mouse.worldX, y1: this.mouse.worldY, x2: this.mouse.worldX, y2: this.mouse.worldY };
        } else {
          const slot = this.getActiveSlot();
          // 敌人与丹灶、作物或门人重叠时优先出剑；交战中不可误开工坊。
          const combatStrike = slot?.type === 'weapon' && Entities.prefersWeaponStrike(this, this.mouse.worldX, this.mouse.worldY);
          if (combatStrike) this.colonyHud?.clearSelection?.();
          const sel = combatStrike ? null : this.colonyHud?.selectAtWorld(this.mouse.worldX, this.mouse.worldY, true);
          if (sel?.kind === 'disciple' || sel?.kind === 'siegeUnit') return;
          if (sel?.kind === 'building' && !sel.ref.hostile) {
            // 检视机器不能误切配方。保留手工敲蓝图、开闸、工坊投料收货和开宝箱等直接交互。
            if ((sel.ref.blueprint && (slot?.type === 'tool' || !slot)) ||
                ['spirit_sluice', 'tomb_chest', 'shipping_bin', 'alchemy_stove', 'alchemy_hall'].includes(sel.ref.id) ||
                ArtisanMachines.isArtisanBuilding(sel.ref.id)) this._useActiveHotbar();
            return;
          }
          if (sel?.kind === 'crop' && (slot?.type === 'weapon' || slot?.id === 'axe' || slot?.id === 'pickaxe')) return;
          this.mouse.down = true;
          if (this._canChargeSwordWave()) {
            this._leftChargeArmed = true;
            this.player.chargeTime = 0;
            this.player.chargeRatio = 0;
          }
          if (combatStrike) this._attackWithCoopSync(this.mouse.worldX, this.mouse.worldY);
          else this._useActiveHotbar();
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      this._devBrushDragging = false;
      this._devBrushLastTileKey = null;
      const wasChargeArmed = this._leftChargeArmed;
      this.mouse.down = false;
      if (e.button === 0 && wasChargeArmed) {
        this._releaseChargedSwordWave();
      } else if (wasChargeArmed) {
        this._resetSwordCharge();
      }
      if (this.fishingMini?.active) {
        Entities.setFishingHolding?.(this, false);
      }
      if (isSpaceBattleActive(this)) {
        const rect = this.canvas.getBoundingClientRect();
        handleSpaceBattleMouse(this, 'up', e.clientX - rect.left, e.clientY - rect.top, e.button);
        return;
      }
      if (Realm?.isSecretRealmActive?.(this)) {
        const rect = this.canvas.getBoundingClientRect();
        Realm.handleSecretRealmMouse?.(this, 'up', e.clientX - rect.left, e.clientY - rect.top, e.button);
        return;
      }
      if (this.orderDrag) {
        const drag = this.orderDrag;
        this.orderDrag = null;
        if (this.activeLayer === 'surface') {
          const res = ColonySim.applyBoxOrder(this, drag.kind, drag.x1, drag.y1, drag.x2, drag.y2);
          const def = ColonySim.ORDER_TOOLS[drag.kind];
          if (res?.ok) {
            this.audio?.play?.('click');
            this.toast(`已下达【${def?.name || drag.kind}】指令，共标记 ${res.count} 处目标`, res.count > 0 ? 'good' : 'warn');
          }
        }
        return;
      }
      if (this.zoneDrag) {
        const drag = this.zoneDrag;
        this.zoneDrag = null;
        if (this.activeLayer === 'surface') {
          if (drag.kind === 'clear') {
            const res = ColonyZones.removeZoneTiles(this, drag.x1, drag.y1, drag.x2, drag.y2);
            if (res?.removedCount > 0) {
              this.audio?.play?.('click');
              this.toast(`已清除 ${res.removedCount} 格宗门区域规划`, 'good');
            }
          } else {
            const opts = this.colonyHud?.getZoneOptions?.(drag.kind)
              ?? (drag.kind === 'growing' ? { cropId: this.activeZoneCropId || 'rice' } : {});
            const res = ColonyZones.addZoneRect(this, drag.kind, drag.x1, drag.y1, drag.x2, drag.y2, opts);
            if (res?.ok) {
              const zName = ColonyZones.ZONE_DEFS?.[drag.kind]?.name || drag.kind;
              const cropSuffix = (drag.kind === 'growing' && CROPS[opts.cropId]) ? `（${CROPS[opts.cropId].name}）` : '';
              if (this.colonyHud && res.zone?.id) {
                this.colonyHud.zoneId = String(res.zone.id);
                this.colonyHud.update?.();
              }
              this.audio?.play?.('build');
              this.toast(`已划定【${zName}${cropSuffix}】共 ${res.addedCount || res.zone?.tiles?.length || 0} 格！`, 'good');
            } else if (res?.reason) {
              this.toast(`划区未生效：${res.reason}`, 'warn');
            }
          }
          this.ui?.updateHud?.();
        }
      }
      if (this.blueprintCaptureBox) {
        const cap = this.blueprintCaptureBox;
        this.blueprintCaptureBox = null;
        const world = this.worlds?.surface;
        const seq = (this.customBlueprints?.length || 0) + 1;
        const bp = Blueprints.captureBlueprintRect?.(world, cap.tx1, cap.ty1, cap.tx2, cap.ty2, `天工产线 #${seq}`);
        if (bp) {
          const saved = Blueprints.saveCustomBlueprint?.(this, bp) || bp;
          this.selectCustomBlueprint(saved);
        } else {
          this.toast('选区内未发现可复制的产线建筑（唯一奇观/大殿/矿井不可复制）！', 'warn');
        }
      }
      if (this.boxSelect) {
        const { x1, y1, x2, y2 } = this.boxSelect;
        if (Math.hypot(x2 - x1, y2 - y1) * this.camera.zoom < 5) {
          this.boxSelect = null;
          for (const d of this.disciples) d.selected = false;
          this.colonyHud?.selectAtWorld(x1, y1);
          return;
        }
        this.colonyHud?.clearSelection();
        const minX = Math.min(this.boxSelect.x1, this.boxSelect.x2);
        const maxX = Math.max(this.boxSelect.x1, this.boxSelect.x2);
        const minY = Math.min(this.boxSelect.y1, this.boxSelect.y2);
        const maxY = Math.max(this.boxSelect.y1, this.boxSelect.y2);
        for (const d of this.disciples) {
          d.selected = Entities.isDiscipleActiveOnLayer(this, d) && d.x >= minX && d.x <= maxX && d.y >= minY && d.y <= maxY;
        }
        this.boxSelect = null;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('resize', () => this._syncCanvasSizes());
    this.canvas.addEventListener('wheel', (e) => {
      if (!this.running || this.hasBlockingModal) return;
      if (e.ctrlKey || this.controlMode === 'colony') {
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        this.camera.zoom = Math.max(0.7, Math.min(2.8, this.camera.zoom * factor));
      } else {
        const delta = e.deltaY > 0 ? 1 : -1;
        const nextIdx = (this.activeHotbar + delta + 10) % 10;
        this.selectHotbar(nextIdx);
      }
    }, { passive: true });
  }

  _updateMouseWorld() {
    const W = this.renderer?._viewW || window.innerWidth || this.canvas.width;
    const H = this.renderer?._viewH || window.innerHeight || this.canvas.height;
    this.mouse.worldX = (this.mouse.x - W / 2) / this.camera.zoom + this.camera.x;
    this.mouse.worldY = (this.mouse.y - H / 2) / this.camera.zoom + this.camera.y;
    const tx = Math.floor(this.mouse.worldX / TILE_SIZE);
    const ty = Math.floor(this.mouse.worldY / TILE_SIZE);
    if (this.hoverTile?.tx !== tx || this.hoverTile?.ty !== ty) this.hoverTile = { tx, ty };
  }

  _placeBuildingAtHover() {
    if (!this.hoverTile || this.activeLayer === 'siege') return;
    const world = this.getCurrentWorld();
    if (!world || !world.tiles) return;
    const { tx, ty } = this.hoverTile;
    if (!world.isInfinite && (tx < 0 || ty < 0 || ty >= world.height || tx >= world.width)) return;
    const tile = this._getTile(world, tx, ty, true);
    if (!tile) return;

    if (this.buildSelection === '__capture_bp__') return;

    if (this.buildSelection === '__demolish__') {
      const resolved = this._resolveBuildingAnchor(world, tile);
      const anchorTile = resolved?.tile || tile;
      const anchorX = resolved?.tx ?? tx;
      const anchorY = resolved?.ty ?? ty;
      if (anchorTile?.building?.townOwned) {
        this.toast('这是城里的公产。靠近店家按 F 可看货。');
        return;
      }
      if (anchorTile?.building && !anchorTile.building.hostile) {
        const removedSnap = { ...anchorTile.building };
        Factory.salvageFactoryBuilding(this, anchorTile, world);
        const removedId = anchorTile.building.id;
        const def = BUILDINGS[removedId];
        const bW = Math.max(1, Math.floor(Number(anchorTile.bWidth || anchorTile.building.bWidth || def?.sizeW || 1)));
        const bH = Math.max(1, Math.floor(Number(anchorTile.bHeight || anchorTile.building.bHeight || def?.sizeH || 1)));
        if (def?.cost) {
          for (const [k, v] of Object.entries(def.cost)) this.addItem(k, Math.max(1, Math.floor(v / 2)));
        }
        const worldLayer = world?.layerType || world?.layer || this.activeLayer || 'surface';
        if (typeof World.removeMultiTileBuilding === 'function') {
          World.removeMultiTileBuilding(world, anchorX, anchorY);
        } else {
          anchorTile.building = null;
          anchorTile.beltItem = null;
          delete anchorTile.bWidth;
          delete anchorTile.bHeight;
          for (let dy = 0; dy < bH; dy++) {
            for (let dx = 0; dx < bW; dx++) {
              const ft = this._getTile(world, anchorX + dx, anchorY + dy, false);
              if (!ft) continue;
              if (ft.buildingPartOf && ft.buildingPartOf.ox === anchorX && ft.buildingPartOf.oy === anchorY) {
                delete ft.buildingPartOf;
              }
              this._markDirty(world, ft);
            }
          }
        }
        for (let dy = 0; dy < bH; dy++) {
          for (let dx = 0; dx < bW; dx++) {
            const ft = this._getTile(world, anchorX + dx, anchorY + dy, false);
            if (!ft) continue;
            this._markDirty(world, ft);
            this.notifyTileMutation?.(anchorX + dx, anchorY + dy, ft, { layer: worldLayer });
          }
        }
        this._refreshMultiBlockStructures(world, { announceNew: false });
        if (removedId === 'spirit_pillar') {
          try { Formation.markPillarDemolished?.(this, anchorX, anchorY); } catch (_) {}
          try { Formation.evaluateSectFormation?.(this, true); } catch (_) {}
        } else if (removedId === 'sect_palace' || removedId === 'palace') {
          try { Formation.evaluateSectFormation?.(this, true); } catch (_) {}
        }
        this.audio.play('mine');
        this.spawnParticles(anchorX * TILE_SIZE + (bW * TILE_SIZE) / 2, anchorY * TILE_SIZE + (bH * TILE_SIZE) / 2, '#94a3b8', 6);
        Multiplayer.broadcastAction?.(this, 'build', {
          tx: anchorX, ty: anchorY,
          bId: removedId,
          buildingId: removedId,
          id: removedId,
          removed: true,
          layer: worldLayer,
        });
        const removedPayload = {
          buildingId: removedId,
          building: removedSnap,
          tx: anchorX,
          ty: anchorY,
          width: bW,
          height: bH,
          layer: worldLayer,
          world,
        };
        CoreRegistry.notifyBuildingRemoved(this, removedPayload);
        this.events?.emit(STANDARD_GAME_EVENTS.BUILDING_REMOVED, removedPayload);
      }
      return;
    }

    if (this.activeLayer !== 'surface' && (World.isSurfaceOnlyIndustry(this.buildSelection) ||
        this.buildSelection?.startsWith('__stamp__:') || this.buildSelection?.startsWith('__custom_bp__:'))) {
      this.toast('工业设施与产线蓝图只能在地表建造。', 'warn');
      return;
    }
    if (typeof this.buildSelection === 'string' && this.buildSelection.startsWith('__custom_bp__:')) {
      const bpId = this.buildSelection.slice('__custom_bp__:'.length);
      const bp = this.activeBlueprint || (this.customBlueprints || []).find(b => b && b.id === bpId);
      if (bp && typeof Blueprints.placeCustomBlueprint === 'function') {
        const res = Blueprints.placeCustomBlueprint(this, bp, tx, ty);
        if (res?.ok) {
          this.syncBackpack?.();
          evaluateTutorial(this);
          try { Formation.evaluateSectFormation?.(this, true); } catch (_) {}
          try { this._refreshMultiBlockStructures(world, { announceNew: true }); } catch (_) {}
          this.ui?.updateHud?.();
        }
      } else {
        this.toast('自定义产线蓝图引擎未就绪！', 'warn');
      }
      return;
    }

    if (typeof this.buildSelection === 'string' && this.buildSelection.startsWith('__stamp__:')) {
      const stampId = this.buildSelection.slice('__stamp__:'.length);
      if (typeof Factory.placeFactoryStamp === 'function') {
        const res = Factory.placeFactoryStamp(this, stampId, tx, ty);
        if (res?.ok) {
          this.syncBackpack?.();
          evaluateTutorial(this);
          this.buildSelection = null;
          this.ui?.updateHud?.();
        }
      } else {
        this.toast('产线模组蓝图系统正在就绪，请稍候！', 'warn');
      }
      return;
    }

    const def = BUILDINGS[this.buildSelection];
    if (!def) return;
    // P1-15：严格校验建筑渐进解锁门禁与前置科技，防止切档/重开后携带锁定建筑选型绕过界面直接落成
    const freeBuild = Boolean(this._devFreeBuild);
    if (!this._devGodMode && !freeBuild) {
      if (def.minUnlock && !this.isUnlocked(def.minUnlock)) {
        this.buildSelection = null;
        this.toast(`[未解锁] 【${def.name}】尚未解锁，请先推进宗门历程后再营造！`, 'warn');
        return;
      }
      if (def.reqTech && !this.hasTech(def.reqTech)) {
        this.buildSelection = null;
        this.toast(`[未解锁] 【${def.name}】需先在科技树研习前置科技后方可营造！`, 'warn');
        return;
      }
    }
    const tileHasRock = typeof World.hasMountainRock === 'function'
      ? World.hasMountainRock(tile)
      : Boolean(tile.rock || tile.resource?.isMountainRock);
    if (tileHasRock) {
      this.toast('此处为未挖穿的天然山体岩脉，请先用矿镐开凿洞厅后再营造！', 'warn');
      return;
    }
    if (
      tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat' ||
      tile.ground === 'void_space' || tile.ground === 'ruin_wall' || tile.ruin || tile.building || tile.buildingPartOf
    ) {
      this.toast('该地块不可建造（已被占用或为水域/墙体）！', 'warn');
      return;
    }
    if (tile.crop) {
      this.toast('请先收获或清理此处的灵田作物后再营造！', 'warn');
      return;
    }
    if (def.id === 'drill') {
      const validVein = typeof Factory.isValidDrillVein === 'function'
        ? Factory.isValidDrillVein(tile, world)
        : (typeof Blueprints.isValidDrillVein === 'function'
          ? Blueprints.isValidDrillVein(tile, world)
          : (typeof Config.resolveMineableVeinOutput === 'function'
            ? Config.resolveMineableVeinOutput(tile.resource) !== null
            : false));
      if (!validVein) {
        this.toast('自动灵脉钻机需架设在已凿山腹岩地或紧贴山体矿脉旁', 'warn');
        return;
      }
    } else if (tile.resource) {
      this.toast('请先清理此处的树木或岩石后再营造！', 'warn');
      return;
    }
    const sizeW = Math.max(1, Math.floor(Number(def.sizeW) || 1));
    const sizeH = Math.max(1, Math.floor(Number(def.sizeH) || 1));
    if (typeof World.canPlaceStructure === 'function' && !World.canPlaceStructure(tile, def.id, world)) {
      this.toast(
        (sizeW > 1 || sizeH > 1)
          ? `【${def.name}】需 ${sizeW}×${sizeH} 完整空地，所选区域存在障碍物或已占用！`
          : '该地块不满足建造准入条件（山岩或地形受限）！',
        'warn'
      );
      return;
    }
    if (def.unique) {
      // 检查是否已经建过该奇观 / 唯一主殿（兼容无限区块与有限地图）
      let alreadyBuilt = false;
      if (typeof World.forEachLoadedTile === 'function') {
        World.forEachLoadedTile(world, (t) => {
          if (t?.building?.id === def.id) alreadyBuilt = true;
        });
      } else {
        for (const row of world.tiles) {
          for (const t of row) {
            if (t?.building?.id === def.id) { alreadyBuilt = true; break; }
          }
          if (alreadyBuilt) break;
        }
      }
      if (alreadyBuilt) {
        this.toast(`【${def.name}】全宗门只能建造一座！`, 'warn');
        return;
      }
    }
    const hasWorkers = this.disciples.some(d => d.hp > 0 && d.role === 'worker');
    const fieldBuild = this.controlMode !== 'colony' || !hasWorkers;
    if (!freeBuild && !(fieldBuild ? CoreOverhaul.payFieldCost(this, def.cost) : this.consumeCost(def.cost))) {
      this.toast(fieldBuild && !CoreOverhaul.isPlayerNearStorage(this).ok
        ? '随身材料不足。请回仓取材，或指派门人按蓝图施工。' : '建造材料不足。', 'warn');
      return;
    }

    const hpMult = (def.cat === 'defense' && this.hasTech('fortification')) ? 1.5 : 1.0;
    const asBlueprint = !freeBuild && this.controlMode === 'colony' && hasWorkers && def.id !== 'belt' && def.id !== 'stone_floor';
    const bldData = {
      id: def.id,
      dir: this.buildDir,
      hp: Math.round(def.hp * hpMult),
      maxHp: Math.round(def.hp * hpMult),
      recipeIdx: 0,
      playerBuilt: true,
      ...(sizeW > 1 || sizeH > 1 ? { bWidth: sizeW, bHeight: sizeH } : {}),
      ...(asBlueprint ? { blueprint: true, buildProgress: 0 } : {}),
    };
    if (typeof World.placeMultiTileBuilding === 'function') {
      const placedByWorld = World.placeMultiTileBuilding(world, tx, ty, def.id, bldData);
      if (!placedByWorld || placedByWorld.ok === false || !tile.building) {
        // 放置失败时原子退还一次建造材料并立即返回，严禁落入手动覆盖写回！
        if (!freeBuild) {
          if (fieldBuild && !CoreOverhaul.isPlayerNearStorage(this).ok) {
            for (const [id, n] of Object.entries(def.cost || {})) CoreOverhaul.receiveToPocket(this, id, n);
          } else this._refundCost(def.cost);
        }
        this.toast(placedByWorld?.reason || '此处空间受阻或无法落基，建造已取消并退还材料！', 'warn');
        this.ui?.updateHud?.();
        return;
      }
      if (typeof tile.building === 'string') {
        tile.building = bldData;
      } else {
        Object.assign(tile.building, bldData);
      }
    } else {
      tile.building = bldData;
      if (sizeW > 1 || sizeH > 1) {
        tile.bWidth = sizeW;
        tile.bHeight = sizeH;
        for (let dy = 0; dy < sizeH; dy++) {
          for (let dx = 0; dx < sizeW; dx++) {
            if (dx === 0 && dy === 0) continue;
            const part = this._getTile(world, tx + dx, ty + dy, true);
            if (part) {
              part.buildingPartOf = { ox: tx, oy: ty, id: def.id };
              this._markDirty(world, part);
            }
          }
        }
      }
    }
    const worldLayer = world?.layerType || world?.layer || this.activeLayer || 'surface';
    for (let dy = 0; dy < sizeH; dy++) {
      for (let dx = 0; dx < sizeW; dx++) {
        const ft = this._getTile(world, tx + dx, ty + dy, false);
        if (!ft) continue;
        this._markDirty(world, ft);
        if (sizeW > 1 || sizeH > 1) {
          this.notifyTileMutation?.(tx + dx, ty + dy, ft, { layer: worldLayer });
        }
      }
    }
    this.stats.buildingsPlaced = (this.stats.buildingsPlaced || 0) + 1;
    if (!asBlueprint) {
      try { SandboxFusion.recordPrototypeDiscovery?.(this, 'building', def.id, def.name); } catch (_) {}
    }
    Multiplayer.broadcastAction?.(this, 'build', {
      tx, ty,
      bId: def.id,
      buildingId: def.id,
      id: def.id,
      dir: this.buildDir,
      asBlueprint: Boolean(asBlueprint),
      layer: worldLayer,
    });
    this.audio.play('build');
    this.spawnParticles(tx * TILE_SIZE + (sizeW * TILE_SIZE) / 2, ty * TILE_SIZE + (sizeH * TILE_SIZE) / 2, asBlueprint ? '#e6bc66' : '#38f9d7', 8);
    if (asBlueprint) {
      this.spawnFloat(tx * TILE_SIZE + 16, ty * TILE_SIZE, '蓝图待建', '#7de8d2');
    }
    const placedPayload = {
      buildingId: def.id,
      building: tile.building,
      tile,
      tx,
      ty,
      width: sizeW,
      height: sizeH,
      asBlueprint: Boolean(asBlueprint),
      layer: worldLayer,
      world,
    };
    CoreRegistry.notifyBuildingPlaced(this, placedPayload);
    this.events?.emit(STANDARD_GAME_EVENTS.BUILDING_PLACED, placedPayload);
    evaluateTutorial(this);

    // v3.3.1 建墙/门/围栏/阵柱/家具后自动重算封闭房间、灵兽牧场与四角聚灵大阵
    this._refreshMultiBlockStructures(world, { announceNew: !asBlueprint });

    if (def.id === 'spirit_pillar' || def.id === 'sect_palace' || def.id === 'pass_gatehouse' || def.id === 'warning_bell') {
      try { Formation.evaluateSectFormation?.(this, true); } catch (_) {}
      try { PassSiege.getPassDefenseSummary?.(this); } catch (_) {}
    }
    if (def.id === 'memorial_stele') {
      try {
        Traditions.unlockTraditionCandidate?.(this, 'yi_jian_gui_zong', '立碑敬英烈');
        Traditions.recordSpatialMemory?.(this, {
          kind: 'memorial',
          location: { tx, ty },
          day: this.day,
          intensity: 2,
          label: '宗门立起【英烈功德碑】，祭火长明铭刻故人遗愿',
        });
      } catch (_) {}
    }
    if (def.id === 'resonance_furnace') {
      tile.building.furnaceMode = 'quiet';
      this._markDirty(world, tile);
    }

    if (def.id === 'sect_palace' && !asBlueprint) {
      this.audio.play('gong');
      this.toast('【太初宗门大殿】已亲手落成！走近大殿宝座按 F 登座，即可开启统筹规划模式！', 'good');
      this.addLog('宗门主殿【太初宗门大殿】巍然落成，走近宝座按 F 即可统御全宗蓝图施工！', 'gold');
    } else if (def.id === 'wonder_taiji') {
      this.audio.play('gong');
      this.toast('史诗奇观【太极聚灵塔】竣工！全宗门修为与科研暴涨！', 'good');
      this.addLog('世界奇观【太极聚灵塔】拔地而起，灵气贯通天地！', 'gold');
    } else if (def.id === 'wonder_stargate') {
      this.audio.play('gong');
      this.toast('终极奇观【飞升星门】竣工！你已引领文明跨入星海飞升纪元！', 'good');
      this.addLog('【终极胜利】赛博修仙文明飞升星海，万古流芳！仍可继续自由沙盒游玩。', 'gold');
    }
  }

  _attackWithCoopSync(wx, wy) {
    if (!this.player) return;
    const prevCd = this.player.atkCd || 0;
    if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(true);
    this._withDevOneHitBuff(() => playerAttack(this, wx, wy));
    if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(true);
    // P1-18：实际扣血同步已统一挂钩于 entities.js damageEnemy -> this._onEnemyDamagedForCoop（覆盖近战与延迟远程弹道），
    // 此处仅广播挥剑/发射动画姿态，彻底杜绝近战重复扣血与远程漏同步！
    if (this.multiplayer?.connected && (this.player.atkCd || 0) > prevCd) {
      const wId = this.player.weapon || 'wood_sword';
      const wDef = EQUIPMENT.weapons?.[wId];
      const angle = Math.atan2(wy - this.player.y, wx - this.player.x);
      const isRanged = !!(wDef?.ranged || wDef?.type === 'ranged' || wDef?.type === 'magic');
      Multiplayer.broadcastAction?.(this, isRanged ? 'shoot' : 'attack', {
        angle,
        weapon: wId,
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
        tx: Math.round(wx),
        ty: Math.round(wy),
        layer: this.activeLayer || 'surface',
      });
    }
  }

  _useActiveHotbar() {
    const slot = this.getActiveSlot();
    const world = this.getCurrentWorld();
    if (!world || !world.tiles) return;
    const wx = this.mouse.worldX;
    const wy = this.mouse.worldY;
    const tx = this.hoverTile?.tx ?? Math.floor(this.player.x / TILE_SIZE);
    const ty = this.hoverTile?.ty ?? Math.floor(this.player.y / TILE_SIZE);
    const tile = this._getTile(world, tx, ty, true);
    const distTile = Math.hypot(tx * TILE_SIZE + 16 - this.player.x, ty * TILE_SIZE + 16 - this.player.y);

    // 1. v3.3.1 严格「手上拿什么，就只能干什么！」工具专精派发
    const tileCx = tx * TILE_SIZE + 16;
    const tileCy = ty * TILE_SIZE + 16;
    const resClass = this._classifyResourceTile(tile);
    const resolvedBld = this._resolveBuildingAnchor(world, tile);
    const anchorTile = resolvedBld?.tile || tile;
    const anchorTx = resolvedBld?.tx ?? tx;
    const anchorTy = resolvedBld?.ty ?? ty;

    // 1a-0) 直接左键点击我方灵泉水闸 / 宗门出货箱 / 炼丹灶 / 田园工坊机器 / 屠宰台 / 要塞机关
    if (
      anchorTile?.building &&
      !anchorTile.building.blueprint &&
      !anchorTile.building.hostile &&
      distTile <= 128
    ) {
      const bId = anchorTile.building.id;
      if (bId === 'butcher_table') {
        const res = NetAuthority.dispatchCommand(this, 'ranching:butcher', { x: this.player.x, y: this.player.y }, {
          onAck: result => result.ok ? this.ui?.updateHud?.() : this._toastToolHint('请确认背包中有尸体且靠近屠宰台'),
        });
        if (res.pending) return;
        if (res?.ok) {
          this.audio.play('craft');
          this.spawnParticles(tileCx, tileCy, '#f59e0b', 10, { gravity: 180, vyBias: -60, size: 2 });
          this.syncBackpack();
          this.ui?.renderHotbar?.();
          this.ui?.updateHud?.();
        } else {
          this.colonyHud?.selectTile?.(anchorTx, anchorTy, { forceInspector: true });
          this._toastToolHint(res?.reason === 'no_carcass' ? '背包暂无猎物尸体，击杀野兽或屠宰牲畜后会掉落尸体！' : '请在屠宰台旁整理背包再分解');
        }
        return;
      }
      if (bId === 'mech_lever') {
        const res = NetAuthority.dispatchCommand(this, 'fortress:pull_lever', {
          layer: this.activeLayer, tx: anchorTx, ty: anchorTy,
        }, { onAck: result => result.ok ? this.ui?.updateHud?.() : this._toastToolHint('拉动机关失败') });
        if (res.pending) return;
        if (res?.ok) {
          this.audio.play('click');
          this.ui?.updateHud?.();
        } else {
          this.colonyHud?.selectTile?.(anchorTx, anchorTy, { forceInspector: true });
          this._toastToolHint(res?.reason === 'unlinked_lever' ? '该拉杆尚未绑定吊桥或自动门，请在右下检查卡点击「绑定附近吊桥」' : '拉动机关失败');
        }
        return;
      }
      if (bId === 'spiral_stair') {
        const curZ = this.activeLayer === 'surface' ? 0 : (this.activeLayer === 'cavern' ? -1 : (this.activeLayer === 'cavern_z2' ? -2 : -3));
        const nextZ = curZ > -3 ? curZ - 1 : 0;
        const res = DwarfFortress.requestDepthTravel(this, nextZ);
        if (res?.ok) {
          this.audio.play('click');
          this.ui?.updateHud?.();
        }
        return;
      }
      if (bId === 'magma_smelter' || bId === 'magma_forge' || bId === 'tavern_counter') {
        this.colonyHud?.selectTile?.(anchorTx, anchorTy, { forceInspector: true });
        return;
      }
      if (
        this.activeLayer === 'surface' &&
        (bId === 'spirit_sluice' || bId === 'shipping_bin' || bId === 'alchemy_stove' || bId === 'alchemy_hall' || ArtisanMachines.isArtisanBuilding(bId))
      ) {
        if (bId === 'spirit_sluice') {
          this.interactSpiritSluice(anchorTile, anchorTx, anchorTy);
        } else if (bId === 'shipping_bin') {
          this.openShippingBinModal();
        } else if (ArtisanMachines.isArtisanBuilding(bId)) {
          this.interactArtisanMachine(anchorTile, anchorTx, anchorTy);
        } else {
          this.ui?.openModal?.('craft', 'alchemy_pot', { bypassLock: true });
        }
        return;
      }
    }

    // 1a-0b) 地底深层专属资源直采（荧光菌木 / 精金矿脉）
    if (
      (this.activeLayer === 'cavern_z2' || this.activeLayer === 'cavern_z3') &&
      tile?.resource &&
      (tile.resource.type === 'fungus_tree' || tile.resource.type === 'adamantine_vein') &&
      distTile <= 118
    ) {
      const hRes = NetAuthority.dispatchCommand(this, 'fortress:harvest_depth', { layer: this.activeLayer, tx, ty }, {
        onAck: result => result.ok ? this.ui?.updateHud?.() : this._toastToolHint('矿脉已耗尽或距离过远'),
      });
      if (hRes.pending) return;
      if (hRes?.ok) {
        this.audio.play(tile.resource ? 'mine' : 'pickup');
        this.spawnParticles(tileCx, tileCy, tile.resource?.type === 'adamantine_vein' ? '#38f9d7' : '#a78bfa', 8, { gravity: 160, vyBias: -50, size: 2 });
        this.syncBackpack();
        this.ui?.updateHud?.();
        return;
      }
    }

    // 1a-1) 四类灵肥 (fertilizer / fert_speed / fert_quality / fert_retain) -> 撒于已垦灵田增肥催生保水提质
    const FERT_ITEM_META = {
      fertilizer: { color: '#fde047', effect: (res) => `该地块肥力升为【${res.soilQuality === 'gold' ? '金星沃土' : (res.soilQuality === 'silver' ? '银星肥田' : '普通田土')}】` },
      fert_speed: { color: '#4ade80', effect: () => '该地块作物生长速度提升 25%' },
      fert_quality: { color: '#facc15', effect: () => '抵消一档缺水降级并大幅提高银/金星收获率' },
      fert_retain: { color: '#38bdf8', effect: () => '水分蒸发减半，锁水更持久' },
    };
    if (slot?.type === 'item' && Object.hasOwn(FERT_ITEM_META, slot.id)) {
      const fertName = ITEMS[slot.id]?.name || '灵肥';
      if (!tile || distTile > 118) { this._toastToolHint(`距离太远，请走近已垦灵田施撒【${fertName}】！`); return; }
      if (!tile.tilled) { this._toastToolHint(`【${fertName}】只能施于已垦灵田！`); return; }
      const fertId = slot.id;
      const isCoopGuest = Boolean(this.multiplayer?.connected && !this.multiplayer.isHost);
      const handleFertRes = (res) => {
        if (res?.ok) {
          if (!isCoopGuest) {
            this._markDirty(world, tile);
            this.notifyTileMutation?.(tx, ty, tile, { layer: 'surface' });
          }
          this.audio.play('plant');
          this.triggerPlayerAction('plant', tileCx, tileCy);
          const meta = FERT_ITEM_META[fertId];
          this.spawnParticles(tileCx, tileCy, meta.color, 10, { gravity: 180, vyBias: -70, size: 2 });
          this.spawnFloat(tileCx, tileCy - 12, `已施【${fertName}】`, meta.color);
          this.toast(`已施撒【${fertName}】，${meta.effect(res)}！`, 'good');
          this.syncBackpack();
          this.ui?.renderHotbar?.();
          this.ui?.updateHud?.();
        } else {
          const msgMap = {
            cannot_fertilize: fertId === 'fertilizer'
              ? '该田块已达金星最高肥力或作物已成熟，无需再施肥'
              : `该田块已施用【${fertName}】或作物已成熟，无需重复施肥`,
            insufficient_stock: `行囊中已无【${fertName}】！`,
            host_only: '联机模式仅房主可操作灵田施肥',
          };
          this._toastToolHint(msgMap[res?.reason] || `当前无法对该地块施撒【${fertName}】`);
        }
      };
      if (isCoopGuest) {
        const rpcRes = NetAuthority.dispatchCommand(this, 'farming:fertilize', {
          tx, ty, plotKey: `${tx},${ty}`, fertId,
        }, { onAck: handleFertRes });
        if (!rpcRes?.ok) handleFertRes(rpcRes);
        return;
      }
      const res = Farming.applyFertilizer(this, `${tx},${ty}`, fertId);
      handleFertRes(res);
      return;
    }

    // 1a) 修仙诀法卷轴
    if (slot?.type === 'item' && typeof slot.id === 'string' && (ITEMS[slot.id]?.cat === 'scroll' || slot.id.startsWith('scroll_'))) {
      if (typeof Entities.castSkillScroll === 'function') {
        Entities.castSkillScroll(this, slot.id, wx, wy);
      } else {
        this.toast('法诀蓄力中，请稍候片刻！', 'warn');
      }
      return;
    }

    // 1b) 镇魂麻醉镖 -> 只能射击叠眩晕值，绝不挖矿砍树
    if (slot?.type === 'item' && slot.id === 'tranq_dart') {
      if (!this.requireUnlocked('tool_tranq', '镇魂麻醉镖')) return;
      fireTranqDart(this, wx, wy);
      return;
    }

    // 1c) 灵泉钓竿 -> 只能向水面抛竿垂钓
    if (slot?.type === 'tool' && slot.id === 'tool_fish') {
      if (!this.requireUnlocked('tool_fish', '灵泉垂钓')) return;
      if (this.fishingMini?.active) return;
      if (tile?.ground === 'water' && distTile < 130) {
        this.startFishing();
      } else {
        this._toastToolHint('灵泉钓竿只能面向水面抛竿垂钓，请走近河岸点击水面');
      }
      return;
    }

    // 先定一次中心，再按阶位展开；范围内每格至多结算一次，绝不二次吸附。
    if (slot?.type === 'tool' && (slot.id === 'tool_pick' || slot.id === 'tool_axe')) {
      if (anchorTile?.building?.blueprint && !anchorTile.building.hostile) {
        if (distTile <= SandboxFusion.TOOL_REACH) this._hammerBlueprintAt(world, anchorTile, tileCx, anchorTy);
        else this._toastToolHint('请走近蓝图再落锤');
        return;
      }
      const axe = slot.id === 'tool_axe';
      const target = SandboxFusion.resolveHarvestTarget(world, this.player, slot.id, tx, ty, this.mouse);
      if (!target) {
        if (distTile > SandboxFusion.TOOL_REACH) {
          this._toastToolHint(axe ? '请走近林木再挥斧' : '请走近矿脉再落镐');
        } else {
          this.triggerPlayerAction(axe ? 'chop' : 'mine', tileCx, tileCy);
          if (!this.a11y?.lowFx) this.spawnParticles(wx, wy, '#acb8ad', 3, { gravity: 160, size: 1 });
          if (axe ? resClass.isRock : resClass.isWood) this._toastToolHint(axe ? '山石坚凝，宜用矿镐' : '林木茂密，宜用伐木斧');
        }
        return;
      }
      const offsets = SandboxFusion.getToolSweepOffsets(this, slot.id, this.player.x, this.player.y, target.x, target.y);
      // 临时合并飘字；不存档、不回写库存，采掘与联机广播仍逐格执行。
      const sweep = offsets.length > 1 ? {
        center: target, depleted: 0, gains: new Map(),
        add(id, n) { this.gains.set(id, (this.gains.get(id) || 0) + n); },
      } : null;
      for (const [ox, oy] of offsets) {
        const st = this._getTile(world, target.x + ox, target.y + oy, false);
        if (!SandboxFusion.canHarvestTile(st, slot.id)) continue;
        if (Math.hypot(st.x * TILE_SIZE + 16 - this.player.x, st.y * TILE_SIZE + 16 - this.player.y) > SandboxFusion.TOOL_REACH) continue;
        this._mineTileAndSync(world, st, 34, sweep);
      }
      const cx = target.x * TILE_SIZE + 16, cy = target.y * TILE_SIZE + 16;
      if (sweep?.gains.size) {
        const labels = Array.from(sweep.gains, ([id, n]) => '+' + n + ' ' + ITEMS[id].name);
        for (let i = 0; i < labels.length; i += 2) {
          this.spawnFloat(cx, cy - 26 - i * 10, labels.slice(i, i + 2).join(' · '), axe ? '#e8c79a' : '#80e9de');
        }
        if (sweep.depleted) this.addLog('本次采尽矿脉 ' + sweep.depleted + ' 处，可往山腹或地宫寻矿。', 'warn');
      }
      this._toolSparks(slot.id, cx, cy);
      return;
    }

    // 1f) 开垦灵锄 (tool_hoe) -> 支持青铜 1×1 → 玄铁 1×3 → 紫金 3×3 范围翻地开田与浇灌！
    if (slot?.type === 'tool' && slot.id === 'tool_hoe') {
      if (!tile || distTile > 118) { this._toastToolHint('距离太远，请走近草地或灵田！'); return; }
      const offsets = SandboxFusion.getToolSweepOffsets(this, 'tool_hoe', this.player.x, this.player.y, tx, ty);
      if (tile.tilled) {
        let wateredCount = 0;
        for (const [ox, oy] of offsets) {
          const st = (ox === 0 && oy === 0) ? tile : this._getTile(world, tx + ox, ty + oy, false);
          if (!st || !st.tilled) continue;
          st.moisture = Math.min(1, Math.max(Number(st.moisture) || 0, 0.78));
          st.lastMoisture = st.moisture;
          st.watered = true;
          if (typeof World.syncCropIndexForTile === 'function') World.syncCropIndexForTile(world, st);
          this._markDirty(world, st);
          wateredCount++;
        }
        this.audio.play('water');
        this.triggerPlayerAction('water', tileCx, tileCy);
        this.effects.push({ type: 'water_splash', x: tileCx, y: tileCy, life: 0.30, maxLife: 0.30 });
        this.spawnParticles(tileCx, tileCy, '#57c4ad', Math.min(18, 6 + wateredCount * 2), { gravity: 210, vyBias: -85, size: 2 });
        if (wateredCount > 1) this.spawnFloat(tileCx, tileCy - 12, `灵锄润田 ×${wateredCount}`, '#38bdf8');
        SandboxFusion.onToolActionSuccess(this, 'tool_hoe', null, tileCx, tileCy);
      } else if (
        (tile.ground === 'grass' || tile.ground === 'rich_loam' || tile.ground === 'jungle_moss' || tile.ground === 'swamp_mud' || tile.ground === 'savanna' || tile.ground === 'desert_sand' || tile.ground === 'red_sandstone' || tile.ground === 'taiga_floor' || tile.ground === 'beach_sand' || tile.ground === 'tundra' || tile.ground === 'mountain' || tile.ground === 'volcanic_ash' || tile.ground === 'cursed' || tile.ground === 'reclaimed_land') &&
        !tile.resource && !tile.building && !tile.buildingPartOf && !tile.ruin && !tile.rock
      ) {
        const canTillGround = (g) => (
          g === 'grass' || g === 'rich_loam' || g === 'jungle_moss' || g === 'swamp_mud' ||
          g === 'savanna' || g === 'desert_sand' || g === 'red_sandstone' || g === 'taiga_floor' ||
          g === 'beach_sand' || g === 'tundra' || g === 'mountain' || g === 'volcanic_ash' ||
          g === 'cursed' || g === 'reclaimed_land'
        );
        let tilledCount = 0;
        for (const [ox, oy] of offsets) {
          const st = (ox === 0 && oy === 0) ? tile : this._getTile(world, tx + ox, ty + oy, true);
          if (!st || st.tilled || !canTillGround(st.ground) || st.resource || st.building || st.buildingPartOf || st.ruin || st.rock) continue;
          st.tilled = true;
          const isRich = st.ground === 'rich_loam' || st.ground === 'jungle_moss' || st.ground === 'swamp_mud';
          st.moisture = isRich ? 0.35 : 0;
          st.lastMoisture = st.moisture;
          st.watered = false;
          if (st.ground === 'rich_loam') st.soilQuality = 'rich';
          if (typeof World.syncCropIndexForTile === 'function') World.syncCropIndexForTile(world, st);
          this._markDirty(world, st);
          tilledCount++;
        }
        this.audio.play('mine');
        this.triggerPlayerAction('hoe', tileCx, tileCy);
        this._toolSparks(slot.id, tileCx, tileCy);
        this.addScreenShake(tilledCount > 1 ? 2.2 : 1.4);
        this.spawnParticles(tileCx, tileCy, '#8c5e35', Math.min(20, 6 + tilledCount * 2), { gravity: 250, vyBias: -95, size: 3 });
        this.spawnParticles(tileCx, tileCy, '#659e4c', 4, { gravity: 160, vyBias: -70, flutter: true, size: 2 });
        if (tilledCount > 1) this.spawnFloat(tileCx, tileCy - 12, `灵锄开垦 ×${tilledCount}`, '#4ade80');
        SandboxFusion.onToolActionSuccess(this, 'tool_hoe', null, tileCx, tileCy);
      } else {
        this._toastToolHint(tile.ground === 'glacier_ice'
          ? '玄冰坚硬如铁，请寻觅周边雪地或填土后再开垦！'
          : '开垦灵锄只能翻垦空旷自然地表为灵田，或浇灌已垦灵田');
      }
      return;
    }

    // 1g) 灵种 (cat === 'seed') -> 只能播于已垦灵田（绝不自动替锄头翻地，也不白送水分！）
    if (slot?.type === 'item' && ITEMS[slot.id]?.cat === 'seed') {
      if (!tile || distTile > 118) { this._toastToolHint('距离太远，请走近已垦灵田播种！'); return; }
      const seedDef = ITEMS[slot.id];
      if (tile.crop && tile.crop.growth >= tile.crop.maxGrowth) {
        const prevH = this.stats.cropsHarvested || 0;
        if (harvestCropTile(this, tile)) {
          if ((this.stats.cropsHarvested || 0) === prevH) this.stats.cropsHarvested = prevH + 1;
          if (this.stats.cropsHarvested === 1) this._celebrateFirstHarvest();
          evaluateTutorial(this);
        }
        return;
      }
      if (!tile.tilled || tile.ruin || tile.building || tile.buildingPartOf || tile.resource || tile.rock) {
        this._toastToolHint('灵种只能播于已垦灵田！请先切【开垦灵锄】翻地开田');
        return;
      }
      if (!tile.crop) {
        if (!CoreOverhaul.consumeFieldUnits(this, slot.id, 1)) {
          this.toast(`随身没有【${seedDef?.name || slot.id}】，靠近库房领取或前往灵市采购。`, 'warn');
          this.syncBackpack();
          return;
        }
        if (Math.floor(this.inv[slot.id] || 0) <= 0) this.syncBackpack();
        const cdef = CROPS[seedDef.crop] || CROPS.rice;
        tile.crop = { id: seedDef.crop, growth: 0, maxGrowth: cdef.growTime };
        if (typeof World.syncCropIndexForTile === 'function') World.syncCropIndexForTile(world, tile);
        try { Farming.ensureFarmState(this); } catch (_) {}
        this._markDirty(world, tile);
        this.triggerPlayerAction('plant', tileCx, tileCy);
        this.effects.push({ type: 'seed_arc', x1: this.player.x, y1: this.player.y - 6, x2: tileCx, y2: tileCy, life: 0.28, maxLife: 0.28 });
        this.spawnParticles(tileCx, tileCy, '#8c5e35', 6, { gravity: 230, vyBias: -75, size: 2 });
        this.spawnParticles(tileCx, tileCy, '#e6bc66', 4, { gravity: 150, vyBias: -65, size: 2 });
        this.stats.cropsPlanted = (this.stats.cropsPlanted || 0) + 1;
        this.audio.play('plant');
        evaluateTutorial(this);
        return;
      }
      tile.moisture = Math.min(1, Math.max(Number(tile.moisture) || 0, 0.78));
      tile.lastMoisture = tile.moisture;
      tile.watered = true;
      this._markDirty(world, tile);
      this.audio.play('water');
      this.triggerPlayerAction('water', tileCx, tileCy);
      this.effects.push({ type: 'water_splash', x: tileCx, y: tileCy, life: 0.30, maxLife: 0.30 });
      this.spawnParticles(tileCx, tileCy, '#57c4ad', 8, { gravity: 210, vyBias: -85, size: 2 });
      return;
    }

    // 1h) 手持可服用食物/医药/灵丹/召魔符/续阵匣/聚灵电池 -> 统一分发使用
    if (slot?.type === 'item' && this.isItemUsable(slot.id)) {
      this.useConsumable(slot.id);
      return;
    }

    // 1i) 手持武器（剑/枪/炮）-> 只战斗攻击！绝不挖矿或砍树（除非 config.js 武器显式带 cleave_wood / shatter_rock 特性）
    if (slot?.type === 'weapon') {
      if (this.activeLayer === 'surface' && Array.isArray(this.starterCrates)) {
        const clickedCrate = this.starterCrates.find(c =>
          c && !c.opened && Math.hypot(c.x - wx, c.y - wy) < 46 && Math.hypot(c.x - this.player.x, c.y - this.player.y) < 120
        );
        if (clickedCrate) {
          this.triggerPlayerAction('sword', clickedCrate.x, clickedCrate.y);
          Entities.trySalvage(this, clickedCrate, 'hit');
          return;
        }
      }
      const wDef = EQUIPMENT.weapons?.[slot.id] || EQUIPMENT.weapons?.[this.player?.weapon];
      const wId = wDef?.id || slot.id;
      const wTraits = Array.isArray(wDef?.traits) ? wDef.traits : [];
      const canCleaveWood = typeof Config.weaponHasTrait === 'function'
        ? Config.weaponHasTrait(wId, 'cleave_wood')
        : wTraits.includes('cleave_wood');
      const canShatterRock = typeof Config.weaponHasTrait === 'function'
        ? Config.weaponHasTrait(wId, 'shatter_rock')
        : wTraits.includes('shatter_rock');
      if (tile && distTile <= 118) {
        if (resClass.isWood && canCleaveWood) {
          this._mineTileAndSync(world, tile, 34);
          return;
        }
        if (resClass.isRock && canShatterRock) {
          this._mineTileAndSync(world, tile, 34);
          return;
        }
      }
      this._attackWithCoopSync(wx, wy);
      return;
    }

    // 2. 空手或常规非消耗物资 -> 仅采摘成熟作物 / 地面野生灵果灵草 / 交互 NPC 与建筑（绝不徒手挖山砍树，绝不左键白嫖驯兽！）
    if (tile?.crop && tile.crop.growth >= tile.crop.maxGrowth && distTile <= 118) {
      const prevH = this.stats.cropsHarvested || 0;
      if (harvestCropTile(this, tile)) {
        if ((this.stats.cropsHarvested || 0) === prevH) this.stats.cropsHarvested = prevH + 1;
        if (this.stats.cropsHarvested === 1) this._celebrateFirstHarvest();
        evaluateTutorial(this);
      }
      return;
    }
    if (resClass.isForage && distTile <= 118) {
      const worldLayer = world?.layerType || world?.layer || this.activeLayer || 'surface';
      if (typeof Entities.forageResourceTile === 'function') {
        Entities.forageResourceTile(this, tile);
      } else {
        mineResourceTile(this, tile, 99, true);
      }
      if (!tile.resource) {
        this.notifyTileMutation?.(tx, ty, tile, { layer: worldLayer });
      }
      return;
    }
    if (tile?.ruin && !tile.ruin.looted && distTile <= 118) {
      lootRuinTile(this, tile);
      evaluateTutorial(this);
      return;
    }
    if (this.activeLayer === 'surface' && world.landmarks?.length) {
      const clickedLm = findNearestLandmark(world, wx, wy, 56);
      if (clickedLm && Math.hypot(clickedLm.x - this.player.x, clickedLm.y - this.player.y) < 145) {
        interactLandmark(this, clickedLm);
        evaluateUltimateQuest(this);
        return;
      }
    }
    if (this.activeLayer === 'surface' && Array.isArray(this.merchants)) {
      const clickedMerchant = this.merchants.find(m =>
        m && Math.hypot(m.x - wx, m.y - wy) < 40 && Math.hypot(m.x - this.player.x, m.y - this.player.y) < 135
      );
      if (clickedMerchant) {
        if (clickedMerchant._isVisitingCaravan) {
          this.audio.play('coin');
          this.ui.openModal('caravan');
          return;
        }
        if (!this.isUnlocked('market')) {
          const ch = getUnlockChapterForKey('market');
          this.audio.play('click');
          this.toast(`${clickedMerchant.name || '青云游商'}：「先完成【${ch?.shortTitle || '开垦灵田'}】，老朽的青云灵市便为你开张！」`, 'warn');
        } else if (typeof Entities.interactMerchant === 'function') {
          Entities.interactMerchant(this, clickedMerchant);
        } else {
          this.ui.openModal('market');
        }
        return;
      }
    }
    if (anchorTile?.building?.id === 'tomb_chest' && !anchorTile.building.looted && distTile <= 125) {
      if (typeof Entities.lootTombChest === 'function') {
        Entities.lootTombChest(this, anchorTile);
      } else {
        anchorTile.building.looted = true;
        this.addItem('credits', 150);
        this.addItem('spirit_stone', 12);
        this.audio.play('coin');
        this.toast('开启【上古地宫金箱】获得灵石与灵币！', 'good');
      }
      return;
    }
    if (anchorTile?.building && !anchorTile.building.hostile && !anchorTile.building.townOwned && distTile <= 128) {
      if (anchorTile.building.blueprint) {
        this._hammerBlueprintAt(world, anchorTile, tileCx, anchorTy);
        return;
      }
      if (anchorTile.building.id === 'sect_palace' || anchorTile.building.id === 'palace') {
        this.togglePalaceThrone(anchorTile, anchorTx, anchorTy);
        return;
      }
      if (anchorTile.building.id === 'storage_chest' || anchorTile.building.id === 'collector' || anchorTile.building.id === 'grand_warehouse') {
        this.audio.play('click');
        this.ui.openModal('inventory', 'warehouse');
        return;
      }
      if (anchorTile.building.id === 'assembler') {
        Factory.configureMachine(this,anchorTile,'recipe');
        return;
      }
      if (anchorTile.building.id === 'mine_shaft') {
        this.toggleCavernLayer();
        return;
      }
    }
    if (resClass.isWood && distTile <= 118) {
      this._toastToolHint('徒手无法伐木，请切【青铜伐木斧】砍树');
      return;
    }
    if (resClass.isRock && distTile <= 118) {
      this._toastToolHint('徒手无法采矿，请切【青铜矿镐】采矿');
      return;
    }
  }

  // ===== v3.3.1 工具专精分类、多格建筑锚点解析与自由成房成阵庆祝 =====
  _toolSparks(id, x, y) {
    const tier = SandboxFusion.getToolTier(this, id);
    if (tier < 2 || this.a11y?.lowFx || this.particles.length >= 120) return;
    const opts = { gravity: 185, vyBias: -70, size: 2 };
    this.spawnParticles(x, y, tier === 3 ? '#ba88ff' : '#a9dcff', 5, opts);
    if (tier === 3) this.spawnParticles(x, y, '#f8d781', 4, opts);
  }

  _toastToolHint(msg) {
    const now = performance.now();
    if (now - (this._lastToolHintAt || 0) < 900) return;
    this._lastToolHintAt = now;
    this.toast(msg, 'warn');
  }

  _classifyResourceTile(tile) {
    if (!tile) return { isForage: false, isWood: false, isRock: false };
    const r = tile.resource || null;
    const rt = String(r?.type || '');
    const isForage = Boolean(
      r && (r.forage || rt === 'berry_bush' || rt === 'wild_herb' || rt === 'wild_mushroom' || rt === 'herb' || rt === 'berry')
    );
    const isRock = Boolean(
      tile.rock
      || r?.isMountainRock
      || r?.vein
      || (r && (
        rt === 'stone' || rt === 'rock' || rt === 'iron_ore' || rt === 'copper_ore'
        || rt === 'spirit_ore' || rt === 'coal' || rt === 'crystal' || rt === 'granite'
        || rt === 'slate' || rt.endsWith('_seam') || rt.endsWith('_ore')
      ))
    );
    const isWood = Boolean(
      r && !isForage && !isRock && (
        Config.FELLABLE_TREE_TYPES.has(rt)
        || rt === 'peach_tree' || rt === 'wood' || rt === 'dead_tree' || rt === 'log'
      )
    );
    return { isForage, isWood, isRock };
  }

  _resolveBuildingAnchor(world, tile) {
    if (!tile) return null;
    if (tile.building) return { tile, tx: tile.x, ty: tile.y };
    if (tile.buildingPartOf && world) {
      const ox = tile.buildingPartOf.ox;
      const oy = tile.buildingPartOf.oy;
      const anchor = this._getTile(world, ox, oy, false);
      if (anchor?.building) return { tile: anchor, tx: ox, ty: oy };
    }
    return null;
  }

  _mineTileAndSync(world, tile, dmg = 34, sweep = null) {
    if (!tile) return;
    const worldLayer = world?.layerType || world?.layer || this.activeLayer || 'surface';
    const resKind = tile.resource?.isMountainRock ? 'rock' : (tile.resource?.type || 'resource');
    const hadRock = !!(tile.rock || tile.resource?.isMountainRock);
    const prevGround = tile.ground;
    mineResourceTile(this, tile, dmg, true, sweep);
    if (!tile.resource || (hadRock && !tile.rock) || tile.ground !== prevGround) {
      if (typeof this.notifyTileMutation === 'function') {
        this.notifyTileMutation(tile.x, tile.y, tile, { layer: worldLayer });
      } else {
        Multiplayer.broadcastAction?.(this, 'mine', {
          tx: tile.x, ty: tile.y,
          cleared: true,
          kind: resKind,
          layer: worldLayer,
        });
      }
    }
  }

  _hammerBlueprintAt(world, anchorTile, tileCx, anchorTy) {
    if (!anchorTile?.building?.blueprint) return;
    this.triggerPlayerAction('mine', tileCx, anchorTy * TILE_SIZE + 16);
    this.addScreenShake(1.6);
    if (typeof Entities.hammerBlueprintTile === 'function') {
      Entities.hammerBlueprintTile(this, anchorTile, 34);
    } else {
      anchorTile.building.buildProgress = Math.min(100, (anchorTile.building.buildProgress || 0) + 35);
      this.audio.play('build');
      this.spawnParticles(tileCx, anchorTy * TILE_SIZE + 16, '#e6bc66', 7, { gravity: 240, vyBias: -90, size: 2 });
      if (anchorTile.building.buildProgress >= 100) {
        delete anchorTile.building.blueprint;
        anchorTile.building.hp = anchorTile.building.maxHp;
        this.spawnFloat(tileCx, anchorTy * TILE_SIZE, '竣工！', '#e6bc66');
      }
    }
    if (!anchorTile.building.blueprint) {
      this._refreshMultiBlockStructures(world, { announceNew: true });
      try {
        const bId = anchorTile.building.id;
        SandboxFusion.recordPrototypeDiscovery?.(this, 'building', bId, BUILDINGS[bId]?.name || bId);
      } catch (_) {}
    }
  }

  _refreshMultiBlockStructures(world, { announceNew = true } = {}) {
    if (!world || typeof World.recomputeMultiBlockStructures !== 'function') return null;
    const res = World.recomputeMultiBlockStructures(world);
    if (!(this._celebratedMultiBlocks instanceof Set)) {
      this._celebratedMultiBlocks = new Set();
    }
    const rooms = Array.isArray(world.multiBlockRooms) ? world.multiBlockRooms : [];
    const arrays = Array.isArray(world.spiritArrays) ? world.spiritArrays : [];
    const ROOM_CONGRATS = {
      bedroom: '封顶成室！【弟子厢房】落成（遮雨保暖 · 门人休整回复 +45%）',
      workshop: '炉火通明！【天工工坊】落成（工坊内冶炼加工速度 +30%）',
      storage_hall: '库府成形！【宗门大库】落成（物资井然有序）',
      pasture: '围栏成牧！【灵兽牧场】落成（场内驯兽效率 +50%，灵兽安心栖息）',
    };
    for (const r of rooms) {
      if (!r || !r.type) continue;
      const typeKey = `room:${r.type}`;
      if (!this._celebratedMultiBlocks.has(typeKey)) {
        this._celebratedMultiBlocks.add(typeKey);
        if (announceNew && ROOM_CONGRATS[r.type]) {
          this.audio?.play?.('gong');
          this.toast(ROOM_CONGRATS[r.type], 'good');
          this.addLog?.(ROOM_CONGRATS[r.type], 'gold');
        }
      }
    }
    if (arrays.length > 0) {
      const arrKey = 'array:spirit_array';
      if (!this._celebratedMultiBlocks.has(arrKey)) {
        this._celebratedMultiBlocks.add(arrKey);
        if (announceNew) {
          const msg = '四柱贯脉！【四角聚灵大阵】激活（阵内打坐修炼速度 2×）';
          this.audio?.play?.('gong');
          this.toast(msg, 'good');
          this.addLog?.(msg, 'gold');
        }
      }
    }
    return res;
  }

  // ===== v3.2.0 极乐动作与联机共修核心操作（Hold Q 快捷轮盘 · 秘境传送阵 · 倒地救援 · 副驾炮塔） =====
  _canUseQHoldWheel() {
    return Boolean(
      this.running
      && this.speed > 0
      && this.player
      && !this.player.downed
      && (this.player.hp ?? 0) > 0
      && !this.ui?.currentModal
      && !this.ui?.isRiftBlessingPickerOpen?.()
      && !this.activeEvent
      && !this.npcDialogueOpen
      && !isPrologueActive()
    );
  }

  _startQHoldWheel() {
    if (!this._canUseQHoldWheel()) {
      this._cancelQHoldWheel();
      return;
    }
    if (!this._qHoldState) this._qHoldState = { down: false, timer: null, wheelOpened: false, token: 0 };
    const st = this._qHoldState;
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    st.down = true;
    st.wheelOpened = false;
    const tok = ++st.token;
    st.timer = setTimeout(() => {
      st.timer = null;
      if (!st.down || st.token !== tok) return;
      if (this._canUseQHoldWheel()) {
        st.wheelOpened = !!this.ui?.openRadialWheel?.();
      } else {
        this._cancelQHoldWheel();
      }
    }, 150);
  }

  _releaseQHoldWheel() {
    const st = this._qHoldState;
    if (!st) return;
    if (st.timer) { clearTimeout(st.timer); st.timer = null; }
    const wasOpen = !!st.wheelOpened || !!this.ui?.radialWheelOpen;
    st.down = false;
    st.wheelOpened = false;
    if (!this._canUseQHoldWheel()) {
      this.ui?.closeRadialWheel?.();
      return;
    }
    if (wasOpen) {
      this.ui?.commitRadialWheel?.();
    } else {
      this._handleBeastSkillKey();
    }
  }

  _cancelQHoldWheel() {
    const st = this._qHoldState;
    if (st) {
      if (st.timer) { clearTimeout(st.timer); st.timer = null; }
      st.down = false;
      st.wheelOpened = false;
      st.token = (st.token || 0) + 1;
    }
    this.ui?.closeRadialWheel?.();
  }

  cycleOwnedWeapon() {
    if (!this.player) return false;
    const owned = Array.from(new Set([
      ...(Array.isArray(this.ownedEquip) ? this.ownedEquip : []),
      ...(Array.isArray(this.ownedWeapons) ? this.ownedWeapons : []),
    ])).filter((id) => id && EQUIPMENT.weapons?.[id]);
    if (owned.length === 0) return false;
    const curIdx = owned.indexOf(this.player.weapon);
    const nextId = owned[(curIdx + 1) % owned.length];
    this.player.weapon = nextId;
    const hotIdx = (this.backpackSlots || []).findIndex((s, i) => i < 10 && s?.type === 'weapon' && s.id === nextId);
    if (hotIdx >= 0) this.activeHotbar = hotIdx;
    this.audio?.play?.('click');
    const wName = EQUIPMENT.weapons[nextId]?.name || nextId;
    this.toast(`已切换主兵器：【${wName}】`, 'good');
    this.ui?.renderHotbar?.();
    return true;
  }

  triggerQiDashForward() {
    if (!this.running || !this.player) return false;
    let dx = 0, dy = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) dy -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) dy += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) dx -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) dx += 1;
    const tx = (dx || dy) ? (this.player.x + dx * 140) : this.mouse.worldX;
    const ty = (dx || dy) ? (this.player.y + dy * 140) : this.mouse.worldY;
    const ok = !!playerQiDash(this, tx, ty);
    if (ok) {
      Multiplayer.broadcastAction?.(this, 'attack', {
        angle: Math.atan2(ty - this.player.y, tx - this.player.x),
        weapon: 'dash',
        x: Math.round(this.player.x),
        y: Math.round(this.player.y),
      });
    }
    return ok;
  }

  enterOrToggleRiftExpedition(tier = 1) {
    if (!this.running || !this.player) return false;
    if (this.player.downed || this.player.hp <= 0) {
      this.toast('重伤濒死状态下无法进出上古秘境', 'warn');
      return false;
    }
    if (this.expeditions?.active) {
      Expeditions.exitRiftExpedition?.(this, 'manual');
      this.ui?.updateHud?.();
      return true;
    }
    // #23 [Q] 轮盘与 [F] 传送阵统一优先接取待接队友秘境邀请，确保加入房主权威同场而非另起单人局
    if (this.multiplayer?.connected && this.multiplayer?.pendingRiftInvite && typeof Multiplayer.acceptPendingRiftInvite === 'function') {
      const joinRes = Multiplayer.acceptPendingRiftInvite(this);
      if (joinRes?.ok) {
        this.audio?.play?.('rift_portal');
        this.ui?.updateHud?.();
        return true;
      }
    }
    const res = Expeditions.startRiftExpedition?.(this, tier);
    if (res?.ok) {
      this.audio?.play?.('rift_portal');
      this.ui?.updateHud?.();
      return true;
    }
    if (res?.message || res?.reason) {
      this.toast(`无法开启上古秘境：${res.message || res.reason}`, 'warn');
    }
    return false;
  }

  // #27 仅根据已获房主 gunner_seat_ack 确认的权威席位同步本地炮手跟随与开火许可
  _getConfirmedGunnerSeat() {
    const mp = this.multiplayer;
    if (!mp || !mp.connected || !mp.gunnerVehicleId) {
      if (this._gunnerVehiclePeer) this._gunnerVehiclePeer = null;
      if (this.player?.gunnerVehicleId) this.player.gunnerVehicleId = null;
      return null;
    }
    const vehId = String(mp.gunnerVehicleId);
    const ownerId = mp.gunnerOwnerId ? String(mp.gunnerOwnerId) : null;
    const remotes = Multiplayer.getRemotePlayers?.(this) || [];
    const driver = remotes.find((rp) => rp && (
      (ownerId && rp.playerId === ownerId)
      || (rp.vehicle && rp.vehicle.id === vehId)
    ) && rp.vehicle);
    if (!driver) return null;
    const seat = {
      playerId: driver.playerId,
      nickname: driver.nickname || '仙友',
      vehicleId: vehId,
      driver,
    };
    this._gunnerVehiclePeer = {
      playerId: seat.playerId,
      nickname: seat.nickname,
      vehicleId: seat.vehicleId,
    };
    if (this.player) this.player.gunnerVehicleId = vehId;
    return seat;
  }

  _joinCoopVehicleGunner(remotePeer) {
    if (!remotePeer || !remotePeer.playerId || !remotePeer.vehicle) return false;
    const vehId = remotePeer.vehicle.id || `veh_${remotePeer.playerId}`;
    // #27 严禁在收到房主 gunner_seat_ack 前提前瞬移或写入落座状态，仅发起正式入座申请
    let requested = false;
    if (typeof Multiplayer.joinRemoteVehicleGunner === 'function') {
      requested = Boolean(Multiplayer.joinRemoteVehicleGunner(this, vehId, remotePeer.playerId));
    } else {
      requested = Boolean(Multiplayer.broadcastAction?.(this, 'vehicle_gunner_join', {
        driverPlayerId: remotePeer.playerId,
        vehicleId: vehId,
        gunnerName: this.player?.name || this.multiplayer?.nickname || '仙友',
      }));
    }
    if (!requested) return false;
    this.audio?.play?.('click');
    this.toast(`正在申请登上【${remotePeer.nickname || '仙友'}】副驾炮塔，等待驾驶者确认...`, 'info');
    this.ui?.updateHud?.();
    return true;
  }

  _leaveCoopVehicleGunner(silent = false) {
    const confirmed = this._gunnerVehiclePeer;
    const pending = this.multiplayer?.pendingGunnerSeat || null;
    const vehId = confirmed?.vehicleId || this.multiplayer?.gunnerVehicleId || pending?.vehicleId || '';
    const driverId = confirmed?.playerId || this.multiplayer?.gunnerOwnerId || pending?.driverPlayerId || '';
    const nickname = confirmed?.nickname || '仙友';
    this._gunnerVehiclePeer = null;
    if (this.player) this.player.gunnerVehicleId = null;
    if (!vehId && !confirmed && !pending) return false;
    if (typeof Multiplayer.leaveRemoteVehicleGunner === 'function') {
      Multiplayer.leaveRemoteVehicleGunner(this, vehId);
    } else if (vehId) {
      Multiplayer.broadcastAction?.(this, 'vehicle_gunner_leave', {
        driverPlayerId: driverId,
        vehicleId: vehId,
      });
    }
    if (!silent) {
      this.audio?.play?.('click');
      this.toast(confirmed ? `已离开【${nickname}】副驾炮塔` : '已取消副驾炮塔登乘申请', 'info');
      this.ui?.updateHud?.();
    }
    return true;
  }

  _fireCoopGunnerTurret(wx, wy) {
    // #27/#28 严格要求已获 gunner_seat_ack 确认落座；客机炮手仅发送开火输入指令，绝不本地生成伤害弹道或扣本地弹药！
    const seat = this._getConfirmedGunnerSeat();
    if (!seat || !this.player) return false;
    if ((this._gunnerFireCd || 0) > 0) return false;
    this._gunnerFireCd = 0.2;
    const ang = Math.atan2(wy - this.player.y, wx - this.player.x);
    this.player.facing = ang;
    const firePayload = {
      driverPlayerId: seat.playerId,
      vehicleId: seat.vehicleId,
      angle: Number(ang.toFixed(3)),
      x: Math.round(this.player.x),
      y: Math.round(this.player.y),
      tx: Math.round(wx),
      ty: Math.round(wy),
      layer: this.activeLayer || 'surface',
    };
    if (typeof Multiplayer.broadcastVehicleGunnerFire === 'function') {
      Multiplayer.broadcastVehicleGunnerFire(this, firePayload);
    } else {
      Multiplayer.broadcastAction?.(this, 'vehicle_gunner_fire', firePayload);
    }
    this.audio?.play?.('gunshot');
    return true;
  }

  getNearbyInteractables() {
    const result = { primary: null, beastSkill: null };
    if (!this.running || !this.player) return result;
    const p = this.player;
    const world = this.getCurrentWorld();

    // -0.2 联机濒死队友救援最高优先级（靠近倒地好友按 [F] 瞬时拉起！）
    if (this.multiplayer?.connected && !p.downed) {
      const peers = Multiplayer.getRemotePlayers?.(this) || [];
      let downedPeer = null, bestD = 115;
      for (const rp of peers) {
        if (!rp || !rp.downed) continue;
        const d = Math.hypot((rp.x ?? 0) - p.x, (rp.y ?? 0) - p.y);
        if (d < bestD) { bestD = d; downedPeer = rp; }
      }
      if (downedPeer) {
        result.primary = {
          kind: 'coop_revive',
          key: 'F',
          label: `救援倒地仙友【${downedPeer.nickname || '仙友'}】`,
          target: downedPeer,
          variant: 'merchant',
        };
        return result;
      }
    }

    // -0.1 已在联机队友副驾炮塔上时，[F] 离座
    if (this._gunnerVehiclePeer) {
      result.primary = {
        kind: 'coop_gunner_leave',
        key: 'F',
        label: `离开【${this._gunnerVehiclePeer.nickname || '仙友'}】副驾炮塔`,
        target: this._gunnerVehiclePeer,
        variant: 'merchant',
      };
      return result;
    }

    // 0. 已在驾驶陆行战车时，[F] 安全下车
    const activeVeh = Vehicles.getActiveVehicle?.(this);
    if (activeVeh) {
      result.primary = {
        kind: 'vehicle_dismount',
        key: 'F',
        label: `离开战车【${activeVeh.name || '陆行灵能战车'}】`,
        target: activeVeh,
        variant: 'merchant',
      };
      return result;
    }

    // 0.30 联机地面赠礼包裹（72px 内按 [F] 发起单胜者原子拾取）
    if (!result.primary && this._netAuthority?.activeDrops instanceof Map && this._netAuthority.activeDrops.size > 0) {
      const curLyr = this.activeLayer || 'surface';
      let bestDrop = null, bestDropDist = 72;
      for (const drop of this._netAuthority.activeDrops.values()) {
        if (!drop || !Number.isFinite(drop.x) || !Number.isFinite(drop.y)) continue;
        if (drop.layer && drop.layer !== curLyr) continue;
        if (drop.meta?.combat && Date.now()<drop.ts+drop.meta.delay) continue;
        const d = Math.hypot(drop.x - p.x, drop.y - p.y);
        if (d <= bestDropDist) { bestDropDist = d; bestDrop = drop; }
      }
      if (bestDrop) {
        const itemName = ITEMS[bestDrop.itemId]?.name || bestDrop.itemId || '物资';
        result.primary = {
          kind: 'coop_drop',
          key: 'F',
          label: `拾取${bestDrop.meta?.combat ? '战利品' : '赠礼'}【${itemName} ×${bestDrop.qty}】`,
          target: bestDrop,
          variant: 'merchant',
        };
      }
    }

    // 0.35 联机队友正在驾驶的战车 -> [F] 登上副驾炮塔 360° 狂扫！
    if (!result.primary && this.activeLayer === 'surface' && this.multiplayer?.connected) {
      const peers = Multiplayer.getRemotePlayers?.(this) || [];
      let vehPeer = null, bestVd = 130;
      for (const rp of peers) {
        if (!rp || !rp.vehicle || rp.downed) continue;
        const d = Math.hypot((rp.x ?? 0) - p.x, (rp.y ?? 0) - p.y);
        if (d < bestVd) { bestVd = d; vehPeer = rp; }
      }
      if (vehPeer) {
        result.primary = {
          kind: 'coop_gunner_join',
          key: 'F',
          label: `登上【${vehPeer.nickname || '仙友'}】副驾炮塔`,
          target: vehPeer,
          variant: 'merchant',
        };
      }
    }

    // 城内先处理联机救援、掉落和副驾请求，再与最近的店家或固定柜台交互。
    if (!result.primary && this.activeLayer === 'surface') {
      result.primary = LivingWorld.nearestTownInteraction?.(this) || null;
    }

    // 0.5 附近可登乘的陆行灵能战车（仅地表）
    if (!result.primary && this.activeLayer === 'surface') {
      const nearVeh = Vehicles.findNearestVehicle?.(this, p.x, p.y, 118);
      if (nearVeh && nearVeh.hp > 0 && nearVeh.stats?.hasSeat) {
        result.primary = {
          kind: 'vehicle_board',
          key: 'F',
          label: `登乘【${nearVeh.name || '陆行灵能战车'}】`,
          target: nearVeh,
          variant: 'merchant',
        };
      }
    }

    // 0.55 上古肉鸽秘境传送阵（出生点北侧安全坐标，按 [F] 一键开刷！）
    if (!result.primary && this.activeLayer === 'surface' && !this.expeditions?.active && this.riftPortalPos) {
      const dRift = Math.hypot((this.riftPortalPos.x ?? 0) - p.x, (this.riftPortalPos.y ?? 0) - p.y);
      if (dRift < 96) {
        result.primary = {
          kind: 'rift_portal',
          key: 'F',
          label: '踏入 上古秘境试炼（3分钟肉鸽爆装）',
          target: this.riftPortalPos,
          variant: 'merchant',
        };
      }
    }

    // 0.6 开局 60 秒发光旧世军火补给箱（仅地表）
    if (!result.primary && this.activeLayer === 'surface' && Array.isArray(this.starterCrates)) {
      const nearCrate = this.starterCrates.find(c => c && !c.opened && Math.hypot(c.x - p.x, c.y - p.y) < 88);
      if (nearCrate) {
        result.primary = {
          kind: 'starter_crate',
          key: 'F',
          label: `拆取 ${nearCrate.name || '旧世补给箱'}`,
          target: nearCrate,
          variant: 'merchant',
        };
      }
    }

    // 1. 九州奇观与驻地剧情 NPC（仅地表）
    if (!result.primary && this.activeLayer === 'surface' && world?.landmarks?.length) {
      const lm = findNearestLandmark(world, p.x, p.y, 96);
      if (lm) {
        const rawLbl = getLandmarkPromptLabel(lm, this) || `探访 ${lm.name || '九州奇观'}`;
        result.primary = {
          kind: 'landmark',
          key: 'F',
          label: rawLbl.replace(/^\[F\]\s*/i, ''),
          target: lm,
          variant: 'merchant',
        };
      }
    }

    // 1.5 友好游商 NPC（仅地表）
    if (!result.primary && this.activeLayer === 'surface' && Array.isArray(this.merchants)) {
      let bestM = null, bestMDist = 92;
      for (const m of this.merchants) {
        if (!m || (m.hp !== undefined && m.hp <= 0)) continue;
        const d = Math.hypot((m.x ?? 0) - p.x, (m.y ?? 0) - p.y);
        if (d < bestMDist) { bestMDist = d; bestM = m; }
      }
      if (bestM) {
        result.primary = {
          kind: 'merchant',
          key: 'F',
          label: bestM._isVisitingCaravan
            ? `拜访 ${bestM.name || '行商车队'}（限定稀珍）`
            : `与${bestM.name || '青云游商'}交易`,
          target: bestM,
          variant: 'merchant',
        };
      }
    }

    // 2. 周围 2 格内的废墟、地脉矿井、装配机、成熟灵植
    if (!result.primary && this.activeLayer === 'cavern') result.primary = nearbyTrial(this);
    if ((!result.primary || result.primary.kind === 'merchant') && world?.tiles) {
      const ptx = Math.floor(p.x / TILE_SIZE);
      const pty = Math.floor(p.y / TILE_SIZE);
      let bestTileAct = null;
      let bestDist = Infinity;
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const t = this._getTile(world, ptx + dx, pty + dy, false);
          if (!t) continue;
          const dist = Math.hypot((ptx + dx) * TILE_SIZE + 16 - p.x, (pty + dy) * TILE_SIZE + 16 - p.y);
          let act = null;
          const bAnchor = this._resolveBuildingAnchor(world, t);
          const bTile = bAnchor?.tile || t;
          const bId = !bTile?.building?.townOwned && bTile?.building?.id || null;
          if (bId === 'tomb_chest' && !bTile.building.looted) {
            act = { kind: 'tomb_chest', key: 'F', label: sitePrompt(this,bTile), target: bTile, variant: 'merchant', prio: 1 };
          } else if (this.activeLayer === 'surface' && Megastructures.getWreckAt?.(this, ptx + dx, pty + dy)) {
            const wk = Megastructures.getWreckAt(this, ptx + dx, pty + dy);
            act = { kind: 'crash_wreck', key: 'F', label: `拆解星舰坠骸【${wk.name || wk.shipName || '星舰残骸'}】`, target: wk, variant: 'merchant', prio: 1 };
          } else if (t.ruin && !t.ruin.looted) {
            act = { kind: 'ruin', key: 'F', label: `搜刮 ${t.ruin.name || '现代废墟'}`, target: t, prio: 1 };
          } else if (t.ruin && t.ruin.looted && !t.ruin.disassembled && (this._devGodMode || this.isUnlocked('scavenge_mod'))) {
            act = { kind: 'ruin_disassemble', key: 'F', label: `精密拆解 ${t.ruin.name || '旧世废墟'} 零件`, target: t, prio: 3 };
          } else if (ResearchSystem.isResearchBenchId(bId) && !bTile.building.blueprint) {
            const rtx = bAnchor?.tx ?? (ptx + dx);
            const rty = bAnchor?.ty ?? (pty + dy);
            const isHere = p.researchingBench && p.researchingBench.tx === rtx && p.researchingBench.ty === rty;
            const actId = this.research?.activeTechId;
            const actTech = actId ? Config.TECHS.find(t => t.id === actId) : null;
            const bName = ResearchSystem.RESEARCH_BENCH_DEFS[bId]?.name || '研究台';
            act = {
              kind: 'research_bench',
              key: 'F',
              label: isHere
                ? `起身结束研习（${bName}）`
                : actTech
                  ? `亲自研习【${actTech.name}】（${bName}）`
                  : `使用【${bName}】开始研习科技`,
              target: bTile,
              tx: rtx,
              ty: rty,
              variant: 'merchant',
              prio: 1.4,
            };
          } else if ((bId === 'sect_palace' || bId === 'palace') && !bTile.building.blueprint) {
            act = {
              kind: 'sect_palace',
              key: 'F',
              label: p.seatedAtPalace ? '离开宗主宝座' : '登临宗主宝座 · 开启统筹规划模式',
              target: bTile,
              tx: bAnchor?.tx ?? (ptx + dx),
              ty: bAnchor?.ty ?? (pty + dy),
              variant: 'merchant',
              prio: 1.5,
            };
          } else if (bId === 'spirit_sluice' && !bTile.building.blueprint) {
            const stx = bAnchor?.tx ?? (ptx + dx);
            const sty = bAnchor?.ty ?? (pty + dy);
            const isOpen = this.farm?.sluiceTarget === sty || !!bTile.building.sluiceOpen;
            act = {
              kind: 'spirit_sluice',
              key: 'F',
              label: isOpen ? '灵泉水闸：关闸排干（培金星灵芝）' : '灵泉水闸：开闸引流灌溉',
              target: bTile,
              tx: stx,
              ty: sty,
              prio: 1.8,
            };
          } else if (bId === 'shipping_bin' && !bTile.building.blueprint) {
            const binLines = Array.isArray(this.farmEconomy?.shippingBin) ? this.farmEconomy.shippingBin.length : 0;
            act = {
              kind: 'shipping_bin',
              key: 'F',
              label: binLines > 0 ? `打开宗门出货箱（已投 ${binLines} 批 · 午夜结算）` : '打开宗门出货箱（投放自产农货享品质溢价）',
              target: bTile,
              variant: 'merchant',
              prio: 1.8,
            };
          } else if (ArtisanMachines.isArtisanBuilding(bId) && !bTile.building.blueprint) {
            const atx = bAnchor?.tx ?? (ptx + dx);
            const aty = bAnchor?.ty ?? (pty + dy);
            const st = ArtisanMachines.getArtisanMachineStatus(this, atx, aty);
            const bName = BUILDINGS[bId]?.name || bId;
            const artLbl = st?.state === 'ready'
              ? `收取【${bName}】成品：${st.outputName || '工坊良品'}`
              : st?.state === 'working'
                ? `${bName} 加工中（${Math.round((st.progress || 0) * 100)}%）`
                : `操作【${bName}】（手持原料投料）`;
            act = {
              kind: 'artisan_machine',
              key: 'F',
              label: artLbl,
              target: bTile,
              tx: atx,
              ty: aty,
              prio: st?.state === 'ready' ? 1.75 : 2.1,
            };
          } else if (bId === 'mine_shaft') {
            act = { kind: 'mine_shaft', key: 'F', label: this.activeLayer === 'cavern' ? '返回表世界地表' : '潜入地脉矿洞', target: bTile, prio: 2 };
          } else if (bId === 'assembler') {
            const rec = getAssemblerRecipe(bTile.building.recipeIdx || 0);
            act = { kind: 'assembler', key: 'F', label: `切换装配配方 (${rec?.label || '产线'})`, target: bTile, prio: 2 };
          } else if (bId === 'storage_chest' || bId === 'collector' || bId === 'grand_warehouse') {
            act = { kind: 'collector', key: 'F', label: bId === 'storage_chest' ? '打开原木储物箱 / 归仓' : '打开宗门总仓库 (储物枢纽)', target: bTile, prio: 2 };
          } else if (bId && CoreRegistry.hasBuildingBehavior(bId) && !bTile.building.blueprint) {
            act = CoreRegistry.getRegisteredBuildingInteractPrompt(
              this,
              bTile,
              bAnchor?.tx ?? (ptx + dx),
              bAnchor?.ty ?? (pty + dy),
              world
            );
          } else if (t.crop && t.crop.growth >= t.crop.maxGrowth) {
            const cName = CROPS[t.crop.id]?.name || '成熟灵植';
            act = { kind: 'crop', key: 'F', label: `收获 ${cName}`, target: t, tx: ptx + dx, ty: pty + dy, prio: 4 };
          } else if (t.resource?.forage) {
            const fName = t.resource.type === 'berry_bush' ? '野生灵果丛' : '野生灵草';
            act = { kind: 'forage', key: 'F', label: `采集 ${fName}`, target: t, prio: 5 };
          }
          if (act) {
            const score = act.prio * 1000 + dist;
            if (score < bestDist) { bestDist = score; bestTileAct = act; }
          }
        }
      }
      // 殿前一格内优先登座，避免游商路过时截走教学中的 F 键。
      if (bestTileAct && (!result.primary || (bestTileAct.kind === 'sect_palace' && bestDist <= bestTileAct.prio * 1000 + TILE_SIZE * 1.6))) {
        result.primary = bestTileAct;
      }
    }

    // 3. 附近野生山海灵兽（v3.3.1 双轨生态驯兽精准状态提示）
    if (!result.primary && this.activeLayer === 'surface' && Array.isArray(this.beasts)) {
      let bestB = null, bestBDist = 92;
      for (const b of this.beasts) {
        if (!b || b.tamed || b.hp <= 0) continue;
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < bestBDist) { bestBDist = d; bestB = b; }
      }
      if (bestB) {
        const sp = BEAST_SPECIES[bestB.speciesId || bestB.species] || {};
        const spName = sp.name || bestB.name || '灵兽';
        if (!Number.isFinite(Number(bestB.tameProgress))) bestB.tameProgress = 0;
        if (!Number.isFinite(Number(bestB.tameReq)) || Number(bestB.tameReq) <= 0) {
          bestB.tameReq = Number(sp.tameReq) || 100;
        }
        const tameReq = Math.max(1, Number(bestB.tameReq));
        const pct = Math.max(0, Math.min(100, Math.round((Number(bestB.tameProgress || 0) / tameReq) * 100)));
        const hint = typeof Entities.getBeastInteractHint === 'function'
          ? Entities.getBeastInteractHint(this, bestB)
          : null;
        let label = '';
        if (hint && typeof hint.label === 'string' && hint.label) {
          const cleanHintLabel = hint.label.replace(/\(NaN%\)/g, `(${pct}%)`);
          const needPct = (hint.action === 'feed_peaceful' || hint.action === 'feed_knocked') && !cleanHintLabel.includes('%');
          label = `【${spName}】${cleanHintLabel}${needPct ? ` (${pct}%)` : ''}`;
        } else {
          const tameMode = sp.tameMode || 'peaceful';
          const favId = sp.favFood || sp.food || 'rice';
          const premId = sp.premiumFood || null;
          const hasFav = Boolean(favId && Math.floor(this.inv?.[favId] || 0) >= 1);
          const hasPrem = Boolean(premId && Math.floor(this.inv?.[premId] || 0) >= 1);
          const useId = hasFav ? favId : premId;
          const foodName = ITEMS[useId]?.name || ITEMS[favId]?.name || '灵粮';
          const favName = ITEMS[favId]?.name || '灵粮';
          if (tameMode === 'knockout') {
            if (bestB.knockedOut) {
              if ((bestB.feedCd || 0) > 0) {
                label = `【${spName}】昏迷消化中 (${Number(bestB.feedCd).toFixed(1)}s)`;
              } else {
                label = (hasFav || hasPrem)
                  ? `趁昏喂食${foodName}驯服【${spName}】(${pct}%)`
                  : `缺少${favName} · 无法趁昏喂食【${spName}】`;
              }
            } else {
              label = `${spName} · 野性未驯（需手持镇魂麻醉镖击晕）`;
            }
          } else {
            if ((bestB.fleeTimer || 0) > 0) {
              label = `${spName} 受惊逃窜中（请收剑潜行轻步靠近）`;
            } else if ((bestB.eatTimer || 0) > 0 || (bestB.feedCd || 0) > 0) {
              const waitSec = (bestB.eatTimer || 0) > 0 ? ((bestB.eatTimer || 0) + (bestB.feedCd || 0)) : (bestB.feedCd || 0);
              label = `${spName} 进食消化中 (${waitSec.toFixed(1)}s)`;
            } else {
              label = (hasFav || hasPrem)
                ? `轻步投喂${foodName}予【${spName}】(${pct}%)`
                : `需携带${favName}方可轻步投喂【${spName}】`;
            }
          }
        }
        result.primary = { kind: 'beast', key: 'F', label, target: bestB, hint };
      }
    }

    // 3.5 附近友好门人（按 F 开启 64×64 高清立绘闲聊！）
    if (!result.primary && this.activeLayer === 'surface' && Array.isArray(this.disciples)) {
      let bestD = null, bestDDist = 68;
      for (const d of this.disciples) {
        if (!d || d.hp <= 0) continue;
        const dist = Math.hypot(d.x - p.x, d.y - p.y);
        if (dist < bestDDist) { bestDDist = dist; bestD = d; }
      }
      if (bestD) {
        result.primary = { kind: 'disciple', key: 'F', label: `与 ${bestD.name} 交谈`, target: bestD };
      }
    }

    // 4. 山海灵兽绝技 [Q] 状态检测（骑乘中或拥有已驯服灵兽）
    const activeBeast = (p.mountId && this.beasts.find(b => b.id === p.mountId && b.tamed && b.hp > 0))
      || this.beasts.find(b => b.tamed && b.hp > 0 && !BEAST_SPECIES[b.speciesId]?.penAnimal);
    if (activeBeast) {
      const sp = BEAST_SPECIES[activeBeast.speciesId];
      const cd = Math.max(0, p.beastSkillCd || 0, activeBeast.skillCd || 0);
      result.beastSkill = {
        ready: cd <= 0.05,
        cd,
        beastName: sp?.name || activeBeast.name || '灵兽',
      };
    }

    return result;
  }

  _handleInteractKey() {
    if (!this.running || !this.player) return;
    if (this.player.seatedAtPalace) {
      this.togglePalaceThrone();
      return;
    }
    if (this._getConfirmedGunnerSeat?.() || this.multiplayer?.pendingGunnerSeat) {
      this._leaveCoopVehicleGunner(false);
      return;
    }
    if (Vehicles.getActiveVehicle?.(this)) {
      Vehicles.toggleBoardVehicle?.(this);
      this.ui?.updateHud?.();
      return;
    }
    const { primary } = this.getNearbyInteractables();
    if (primary?.kind === 'town') {
      LivingWorld.interactNearestTownNpc?.(this);
      return;
    }
    if (!primary) {
      this.toast('附近没有可交互的秘境传送阵、游商、战车、宗门大殿、星舰坠骸、废墟、成熟灵植、矿井、装配机或野生灵兽。');
      return;
    }

    if (primary.kind === 'coop_revive') {
      const rp = primary.target;
      const rescuerName = this.player?.name || this.multiplayer?.nickname || '掌门';
      // #26 严格等待远端目标回传 revive_ack(accepted:true) 后再由联机模块清倒地态与累计 coopRevives，绝不提前乐观记功
      if (typeof Multiplayer.broadcastReviveComplete === 'function') {
        Multiplayer.broadcastReviveComplete(this, rp.playerId, { rescuerName });
      } else {
        Multiplayer.broadcastAction?.(this, 'revive_complete', {
          targetPlayerId: rp.playerId,
          rescuerName,
          x: Math.round(rp.x || this.player.x),
          y: Math.round(rp.y || this.player.y),
        });
      }
      this.audio?.play?.('revive_chime');
      this.spawnParticles(rp.x ?? this.player.x, rp.y ?? this.player.y, '#69db7c', 12);
      this.toast(`已向【${rp.nickname || '仙友'}】渡入救援灵气，等待对方确认起身...`, 'info');
      this.ui?.updateHud?.();
      return;
    }
    if (primary.kind === 'coop_drop') {
      const drop = primary.target;
      const claimRes = NetAuthority.requestClaimCoopDrop(this, drop.dropId);
      if (claimRes?.reason === 'pack_full') this.toast('行囊装不下这批战利品，腾出空间再拾取。','warn');
      if (claimRes?.ok && !claimRes?.pending) {
        this.audio?.play?.('coin');
        if (!drop.meta?.combat) this.toast(`[联机赠礼] 已拾取【${ITEMS[drop.itemId]?.name || drop.itemId} ×${drop.qty}】！`, 'good');
      }
      this.ui?.updateHud?.();
      return;
    }
    if (primary.kind === 'coop_gunner_join') {
      this._joinCoopVehicleGunner(primary.target);
      return;
    }
    if (primary.kind === 'rift_portal') {
      this.enterOrToggleRiftExpedition(1);
      return;
    }

    if (primary.kind === 'starter_crate') {
      Entities.trySalvage(this, primary.target);
      this.ui?.updateHud?.();
      return;
    }
    if (primary.kind === 'vehicle_board') {
      Vehicles.toggleBoardVehicle?.(this, primary.target?.id);
      this.ui?.updateHud?.();
      return;
    }
    if (primary.kind === 'crash_wreck') {
      Megastructures.salvageCrashWreck?.(this, primary.target?.id);
      this.syncBackpack?.();
      this.ui?.updateHud?.();
      return;
    }
    if (primary.kind === 'ruin_disassemble') {
      ScavengeMod.disassembleTarget?.(this, primary.target);
      this.syncBackpack?.();
      this.ui?.updateHud?.();
      return;
    }

    if (primary.kind === 'research_bench') {
      ResearchSystem.startPlayerResearchAtBench(this, primary.tx, primary.ty);
      return;
    }
    if (primary.kind === 'cavern_trial') { operateTrial(this, primary); return; }
    if (primary.kind === 'tomb_chest') {
      if (typeof Entities.lootTombChest === 'function') {
        Entities.lootTombChest(this, primary.target);
      } else {
        primary.target.building.looted = true;
        this.addItem('credits', 150);
        this.addItem('spirit_stone', 12);
        this.audio.play('coin');
        this.toast('开启【上古地宫金箱】获得灵石与灵币！', 'good');
      }
      return;
    }
    if (primary.kind === 'landmark') {
      interactLandmark(this, primary.target);
      evaluateUltimateQuest(this);
      return;
    }
    if (primary.kind === 'disciple') {
      const d = primary.target;
      this.audio.play('click');
      (async () => {
        let replyText = '';
        try {
          if (typeof this.oracle?.talkToDisciple === 'function') {
            const res = await this.oracle.talkToDisciple(this, d);
            replyText = typeof res === 'string' ? res : (res?.text || res?.reply || res?.content || '');
          }
        } catch (_) {}
        if (!replyText) replyText = `「掌门安好！我正在${d.state || '勤勉修行'}，宗门上下欣欣向荣，请掌门放心！」`;
        const bondData = typeof getCompanionBondDialogue === 'function' ? getCompanionBondDialogue(this, d) : null;
        const choices = [];
        if (bondData?.present) {
          choices.push({
            label: bondData.storyTier ? `触发全新羁绊剧情（好感 ${bondData.affinity}）` : `羁绊秘话与专属任务 (${bondData.hearts})`,
            style: 'gold',
            onClick: () => setTimeout(() => openCompanionBondDialogue(this, d), 40),
          });
        }
        choices.push(
          { label: '打开门人分工面板', style: 'primary', onClick: () => this.ui.openModal('colony', 'disciples') },
          { label: '告辞，继续忙吧', style: 'ghost', onClick: () => {} }
        );
        openNpcDialogue(this, {
          portraitKey: getPortraitKeyForDisciple(d),
          name: d.name,
          title: `${d.bg || '宗门门人'} · ${d.trait?.name || '勤勉'}`,
          sealText: d.role === 'soldier' ? '战将' : '门人',
          text: replyText,
          disciple: d,
          choices,
        });
      })();
      return;
    }
    if (primary.kind === 'sect_palace') {
      this.togglePalaceThrone(primary.target, primary.tx, primary.ty);
      return;
    }

    if (primary.kind === 'merchant') {
      if (primary.target?._isVisitingCaravan) {
        this.audio.play('coin');
        this.ui.openModal('caravan');
        return;
      }
      if (!this.isUnlocked('market')) {
        const ch = getUnlockChapterForKey('market');
        this.audio.play('click');
        this.toast(`${primary.target.name || '青云游商'}：「掌门先完成【${ch?.shortTitle || '第一章'}】，老朽的青云灵市便为你盛大开张！」`, 'warn');
        return;
      }
      if (typeof Entities.interactMerchant === 'function') {
        Entities.interactMerchant(this, primary.target);
        return;
      }
      const m = primary.target;
      const greet = m.greeting || m.greetings?.[0] || '道友留步！今日青云灵市行情大好，快来看看稀缺种子与灵石宝货！';
      this.audio.play('coin');
      this.ui.openModal('market');
      this.toast(`${m.name || '青云游商'}：「${greet}」`, 'good');
      return;
    }
    if (primary.kind === 'ruin') {
      lootRuinTile(this, primary.target);
      evaluateTutorial(this);
      return;
    }
    if (primary.kind === 'spirit_sluice') {
      this.interactSpiritSluice(primary.target, primary.tx, primary.ty);
      return;
    }
    if (primary.kind === 'shipping_bin') {
      this.openShippingBinModal();
      return;
    }
    if (primary.kind === 'artisan_machine') {
      this.interactArtisanMachine(primary.target, primary.tx, primary.ty);
      return;
    }
    if (primary.kind === 'mine_shaft') {
      this.toggleCavernLayer();
      return;
    }
    if (primary.kind === 'assembler') {
      Factory.configureMachine(this,primary.target,'recipe');
      return;
    }
    if (primary.kind === 'collector') {
      this.audio.play('click');
      this.ui.openModal('inventory', 'warehouse');
      return;
    }
    if (primary.kind === 'registered_building') {
      CoreRegistry.triggerRegisteredBuildingInteract(this, primary.target, primary.tx, primary.ty, this.getCurrentWorld());
      this.ui?.updateHud?.();
      return;
    }
    if (primary.kind === 'crop') {
      if (this.multiplayer?.connected && !this.multiplayer.isHost) {
        const ctxTx = Number.isInteger(primary.tx) ? primary.tx : primary.target?.x;
        const ctxTy = Number.isInteger(primary.ty) ? primary.ty : primary.target?.y;
        NetAuthority.dispatchCommand(this, 'farming:harvest', {
          tx: ctxTx,
          ty: ctxTy,
          plotKey: `${ctxTx},${ctxTy}`,
        }, {
          onAck: (ack) => {
            if (ack?.ok) {
              this.audio?.play?.('harvest');
              this.toast(`已收获【${ITEMS[ack.itemId]?.name || ack.itemId} ×${ack.quantity || 1}】！`, 'good');
              this.ui?.renderHotbar?.();
              this.ui?.updateHud?.();
            }
          },
        });
        return;
      }
      const prevH = this.stats.cropsHarvested || 0;
      if (harvestCropTile(this, primary.target)) {
        if ((this.stats.cropsHarvested || 0) === prevH) this.stats.cropsHarvested = prevH + 1;
        if (this.stats.cropsHarvested === 1) this._celebrateFirstHarvest();
        evaluateTutorial(this);
      }
      return;
    }
    if (primary.kind === 'forage') {
      const curW = this.getCurrentWorld();
      const worldLayer = curW?.layerType || curW?.layer || this.activeLayer || 'surface';
      if (typeof Entities.forageResourceTile === 'function') {
        Entities.forageResourceTile(this, primary.target);
      } else {
        mineResourceTile(this, primary.target, 99, true);
      }
      if (!primary.target?.resource) {
        this.notifyTileMutation?.(primary.target.x, primary.target.y, primary.target, { layer: worldLayer });
      }
      return;
    }
    if (primary.kind === 'beast') {
      const activeSlot = this.getActiveSlot?.();
      const explicitFoodId = (activeSlot?.type === 'item' && typeof activeSlot.id === 'string') ? activeSlot.id : null;
      requestBeastFeeding(this, primary.target, explicitFoodId);
      evaluateTutorial(this);
      return;
    }
  }

  _handleBeastSkillKey() {
    if (!this.running || !this.player) return;
    if (typeof Entities.triggerBeastSkill === 'function') {
      Entities.triggerBeastSkill(this);
      return;
    }
    const mounted = this.player.mountId
      ? this.beasts.find(b => b.id === this.player.mountId && b.tamed && b.hp > 0)
      : this.beasts.find(b => b.tamed && b.hp > 0 && !BEAST_SPECIES[b.speciesId]?.penAnimal);
    if (!mounted) {
      this.toast('尚未驯服山海灵兽！靠近野生灵兽按 F 喂食或用麻醉镖驯服后可按 Q 施展绝技', 'warn');
    } else {
      this.toast(`【${mounted.name}】灵兽绝技蓄力就绪！`, 'good');
    }
  }

  castSmartRealmPower(optX = null, optY = null) {
    if (!this.running || !this.player || this.player.downed || (this.player.hp ?? 0) <= 0) {
      return { ok: false, reason: 'not_ready' };
    }
    if (this.speed <= 0) return { ok: false, reason: 'paused' };
    if (this.ui?.currentModal || this.ui?.isRiftBlessingPickerOpen?.() || this.activeEvent || this.npcDialogueOpen || isPrologueActive()) {
      return { ok: false, reason: 'ui_blocked' };
    }
    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT' || activeEl.isContentEditable)) {
      return { ok: false, reason: 'input_focused' };
    }
    const unlocked = typeof RealmPowers.isAnyPowerUnlocked === 'function'
      ? RealmPowers.isAnyPowerUnlocked(this)
      : ((RealmPowers.getPlayerRealmIdx?.(this) || 0) >= 3);
    if (!unlocked) return { ok: false, reason: 'realm_locked' };

    this._updateMouseWorld?.();
    const p = this.player;
    const txW = Number.isFinite(optX)
      ? optX
      : (Number.isFinite(this.mouse?.worldX) ? this.mouse.worldX : p.x + Math.cos(p.facing || 0) * 140);
    const tyW = Number.isFinite(optY)
      ? optY
      : (Number.isFinite(this.mouse?.worldY) ? this.mouse.worldY : p.y + Math.sin(p.facing || 0) * 140);

    const activePowers = RealmPowers.getActiveRealmPowers?.(this) || [];
    const byId = new Map(activePowers.map(pw => [pw.id, pw]));
    const preview = typeof RealmPowers.previewSmartCast === 'function'
      ? RealmPowers.previewSmartCast(this, txW, tyW)
      : null;

    const world = this.getCurrentWorld?.() || this.worlds?.surface;
    const gtx = Math.floor(txW / TILE_SIZE);
    const gty = Math.floor(tyW / TILE_SIZE);
    let nearWater = false;
    let nearRock = false;
    if (world) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const t = World.getTile?.(world, gtx + dx, gty + dy, false);
          if (!t) continue;
          if (t.ground === 'water' || t.ground === 'river') nearWater = true;
          if (World.hasMountainRock?.(t) || t.ground === 'ruin_wall') nearRock = true;
        }
      }
    }

    const dist = Math.hypot(txW - p.x, tyW - p.y);
    const order = [];
    if (preview?.powerId && byId.has(preview.powerId)) order.push(preview.powerId);
    if (nearWater && byId.has('sever_river')) {
      order.push('sever_river', 'shatter_ground', 'cleave_mountain', 'spatial_blink');
    } else if (nearRock) {
      if (byId.has('sever_river')) order.push('sever_river');
      order.push('cleave_mountain', 'shatter_ground', 'spatial_blink');
    } else {
      if (byId.has('spatial_blink') && dist >= 160) order.push('spatial_blink');
      order.push('shatter_ground', 'cleave_mountain', 'sever_river', 'spatial_blink');
    }

    const candidates = [...new Set(order)].filter(id => byId.has(id));
    let lastRes = { ok: false, reason: 'no_power' };
    const readyFirst = candidates.filter(id => byId.get(id)?.ready);
    const tryOrder = readyFirst.length > 0 ? [...readyFirst, ...candidates.filter(id => !readyFirst.includes(id))] : candidates;

    for (const pid of tryOrder) {
      if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(false);
      const res = this._withDevOneHitBuff(() => RealmPowers.castRealmWorldPower?.(this, pid, txW, tyW));
      if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(false);
      lastRes = res || lastRes;
      if (res?.ok) {
        this.ui?.updateHud?.();
        return res;
      }
      if (res?.reason === 'low_qi') break;
    }

    if (lastRes?.reason === 'cooldown') {
      const sec = Math.max(1, Math.ceil(Number(lastRes.remainingCd ?? lastRes.remaining ?? 1)));
      this.toast(`境界神通调息中（${sec}s）`, 'warn');
    } else if (lastRes?.reason === 'low_qi') {
      const needQi = Math.ceil(Number(lastRes.qiCost ?? lastRes.need ?? 14));
      this.toast(`灵气不足（需 ${needQi} 灵气）`, 'warn');
    }
    return lastRes;
  }

  _handleMountKey() {
    const p = this.player;
    if (p.mountId) {
      p.mountId = null;
      this.audio.play('click');
      this.toast('已下马！');
      return;
    }
    const rideable = b => b.tamed && b.hp > 0 && !b.away && !b.onExpedition && BEAST_SPECIES[b.speciesId]?.rideable !== false;
    const near = this.beasts.find(b => rideable(b) && Math.hypot(b.x - p.x, b.y - p.y) < 220)
      || this.beasts.find(rideable);
    if (!near) {
      this.toast('尚未拥有驯服灵兽！在野外靠近灵鹿/蛮牛/白虎/青鸾按 F 喂食或用麻醉镖驯服', 'warn');
      return;
    }
    p.mountId = near.id;
    near.x = p.x; near.y = p.y;
    this.audio.play('gong');
    this.toast(`已骑乘【${near.name}】！`, 'good');
  }

  // ===== 存档与读档 (独立玩家 ID 云端隔离 + LocalStorage 双备份 + JSON 导入导出) =====
  _compactEnemies(list) {
    if (!Array.isArray(list)) return [];
    const num = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
    return list
      .filter(e => e && e.hp > 0)
      .map(e => ({
        id: e.id, typeId: e.typeId, name: e.name,
        x: Math.round(num(e.x, 0)), y: Math.round(num(e.y, 0)),
        hp: Math.ceil(num(e.hp, 1)), maxHp: Math.ceil(num(e.maxHp, num(e.hp, 1))),
        dmg: num(e.dmg, 12), speed: num(e.speed, 65),
        range: num(e.range, 36), ranged: !!e.ranged,
        isBoss: !!e.isBoss, aggro: !!e.aggro,
        atkCd: num(e.atkCd, 0), specialCd: num(e.specialCd, 0),
        slowTimer: num(e.slowTimer, 0), burnTimer: num(e.burnTimer, 0),
        burnDmg: num(e.burnDmg, 0), hitFlash: num(e.hitFlash, 0),
        facing: num(e.facing, 1),
        homeX: Number.isFinite(e.homeX) ? Math.round(e.homeX) : Math.round(num(e.x, 0)),
        homeY: Number.isFinite(e.homeY) ? Math.round(e.homeY) : Math.round(num(e.y, 0)),
        kbVx: num(e.kbVx, 0), kbVy: num(e.kbVy, 0),
        moraleTimer: num(e.moraleTimer, 0),
        phase: num(e.phase, 1), enraged: !!e.enraged,
        ...(e.summonedByItem ? { summonedByItem: e.summonedByItem } : {}),
        ...(e.isBoss ? { staggerTimer: num(e.staggerTimer), phaseInvulnTimer: num(e.phaseInvulnTimer) } : {}),
        scale: num(e.scale, 1),
        drops: e.drops, exp: e.exp, cult: e.cult,
        aiType: e.aiType, bossKey: e.bossKey,
        faction: e.faction, rewardCredits: e.rewardCredits,
        tombChamber: e.tombChamber,
        ...(e.isSplitChild ? { isSplitChild: true } : {}),
        ...(e._bloodWaveTag ? { _bloodWaveTag: e._bloodWaveTag } : {}),
        ...(e.shieldHp > 0 ? { shieldHp: Math.ceil(num(e.shieldHp, 0)) } : {}),
        ...(e._escortTag ? { _escortTag: e._escortTag } : {}),
        ...(e.isGuardian ? { isGuardian: true } : {}),
        ...(typeof e.type === 'string' && e.type ? { type: e.type } : {}),
        ...(typeof e.guardianId === 'string' && e.guardianId ? { guardianId: e.guardianId } : {}),
        ...(typeof e.basinId === 'string' && e.basinId ? { basinId: e.basinId } : {}),
        ...(typeof e.passSiegeId === 'string' && e.passSiegeId ? { passSiegeId: e.passSiegeId } : {}),
        ...(typeof e.waveTag === 'string' && e.waveTag ? { waveTag: e.waveTag } : {}),
        ...(typeof e._passSiegeTag === 'string' && e._passSiegeTag ? { _passSiegeTag: e._passSiegeTag } : {}),
        ...(e.siegeWave !== undefined && e.siegeWave !== null ? { siegeWave: e.siegeWave } : {}),
        ...(typeof e.targetPassId === 'string' && e.targetPassId ? { targetPassId: e.targetPassId } : {}),
        ...(typeof e.encounterId === 'string' && e.encounterId ? { encounterId: e.encounterId } : {}),
        ...(e._ngScaled ? { _ngScaled: true } : {}),
        ...(Number.isFinite(e._ngBaseHp) ? { _ngBaseHp: e._ngBaseHp } : {}),
        ...(Number.isFinite(e._ngBaseDmg) ? { _ngBaseDmg: e._ngBaseDmg } : {}),
        ...(Number.isFinite(e._ngBaseSpd) ? { _ngBaseSpd: e._ngBaseSpd } : {}),
        ...(typeof e._ngScaleSig === 'string' ? { _ngScaleSig: e._ngScaleSig } : {}),
        ...(typeof e.aiRole === 'string' && e.aiRole ? { aiRole: e.aiRole } : {}),
        ...(e.isArtillery ? { isArtillery: true } : {}),
        ...(e.sapperCanDig ? { sapperCanDig: true } : {}),
        ...(e.isSapper ? { isSapper: true } : {}),
        ...(Number.isFinite(Number(e.artilleryCooldown)) ? { artilleryCooldown: Number(e.artilleryCooldown) } : {}),
        ...(Number.isFinite(Number(e.artilleryCd)) ? { artilleryCd: Number(e.artilleryCd) } : {}),
        ...(Number.isFinite(Number(e.artilleryRange)) ? { artilleryRange: Number(e.artilleryRange) } : {}),
        ...(Number.isFinite(Number(e.digCooldown)) ? { digCooldown: Number(e.digCooldown) } : {}),
        ...(Number.isFinite(Number(e.sapperCd)) ? { sapperCd: Number(e.sapperCd) } : {}),
        ...(Number.isFinite(Number(e.dropPodTimer)) ? { dropPodTimer: Number(e.dropPodTimer) } : {}),
        ...(e.isOffworld ? { isOffworld: true } : {}),
        ...(e.offworldAct !== undefined && e.offworldAct !== null ? { offworldAct: e.offworldAct } : {}),
        ...(typeof e.raidId === 'string' || typeof e.raidId === 'number' ? { raidId: e.raidId } : {}),
        ...(typeof e._raidTag === 'string' && e._raidTag ? { _raidTag: e._raidTag } : {}),
        ...(typeof e.netId === 'string' && e.netId ? { netId: e.netId } : (typeof e.id === 'string' && e.id ? { netId: e.id } : {})),
        ...(typeof EnemyAI.serializeEnemyAIState === 'function' ? { aiState: EnemyAI.serializeEnemyAIState(e) } : {}),
      }));
  }

  _hydrateEnemies(list) {
    if (!Array.isArray(list)) return [];
    const isPlain = (v) => !!(v && typeof v === 'object' && !Array.isArray(v));
    const num = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
    const sanitizePointTarget = (t, withTimer = false) => {
      if (!isPlain(t) || typeof t.x !== 'number' || !Number.isFinite(t.x) || typeof t.y !== 'number' || !Number.isFinite(t.y)) {
        return null;
      }
      const base = { x: t.x, y: t.y };
      if (withTimer) {
        base.timer = (typeof t.timer === 'number' && Number.isFinite(t.timer) && t.timer >= 0) ? t.timer : 0;
      }
      return base;
    };
    const maxSpd = Number(EnemyAI.MAX_ENEMY_SPEED) || 420;
    return list
      .filter(e => (
        isPlain(e) &&
        typeof e.typeId === 'string' && e.typeId.trim().length > 0 &&
        typeof e.x === 'number' && Number.isFinite(e.x) &&
        typeof e.y === 'number' && Number.isFinite(e.y) &&
        num(e.hp, 0) > 0
      ))
      .map(e => {
        const cleanTypeId = e.typeId.trim().slice(0, 64);
        const cleanInvestigate = sanitizePointTarget(e.investigateTarget, true);
        const cleanRally = sanitizePointTarget(e.rallyTarget, false);
        const rawAiState = isPlain(e.aiState) ? {
          ...e.aiState,
          investigateTarget: sanitizePointTarget(e.aiState.investigateTarget, true),
          rallyTarget: sanitizePointTarget(e.aiState.rallyTarget, false),
        } : null;
        const hydrated = {
          ...e,
          typeId: cleanTypeId,
          name: (typeof e.name === 'string' && e.name.trim()) ? e.name.trim().slice(0, 48) : cleanTypeId,
          x: num(e.x, 0),
          y: num(e.y, 0),
          hp: num(e.hp, 1),
          maxHp: Math.max(1, num(e.maxHp, num(e.hp, 1))),
          dmg: num(e.dmg, 12),
          speed: Math.min(maxSpd, Math.max(0, num(e.speed, 65))),
          range: num(e.range, 36),
          ranged: !!e.ranged,
          isBoss: !!e.isBoss,
          aggro: !!e.aggro,
          atkCd: num(e.atkCd, 0),
          specialCd: num(e.specialCd, 0),
          slowTimer: num(e.slowTimer, 0),
          burnTimer: num(e.burnTimer, 0),
          burnDmg: num(e.burnDmg, 0),
          hitFlash: num(e.hitFlash, 0),
          facing: num(e.facing, 1),
          homeX: num(e.homeX, num(e.x, 0)),
          homeY: num(e.homeY, num(e.y, 0)),
          kbVx: num(e.kbVx, 0),
          kbVy: num(e.kbVy, 0),
          moraleTimer: num(e.moraleTimer, 0),
          phase: num(e.phase, 1),
          enraged: !!e.enraged,
          ...(e.isBoss && Config.BOSS_SUMMON_SPECS[e.summonedByItem]?.bossId === cleanTypeId
            ? { summonedByItem: e.summonedByItem, fromEvent: true, guaranteedCoreDrop: Config.BOSS_SUMMON_SPECS[e.summonedByItem].coreItemId } : {}),
          ...(e.isBoss ? { staggerTimer: Math.max(0, Math.min(2.5, num(e.staggerTimer))),
            phaseInvulnTimer: Math.max(0, Math.min(0.65, num(e.phaseInvulnTimer))) } : {}),
          investigateTarget: cleanInvestigate,
          rallyTarget: cleanRally,
          ...(e.isSplitChild ? { isSplitChild: true } : {}),
          ...(e._bloodWaveTag ? { _bloodWaveTag: e._bloodWaveTag } : {}),
          ...(num(e.shieldHp, 0) > 0 ? { shieldHp: num(e.shieldHp, 0) } : {}),
          ...(e.isGuardian ? { isGuardian: true } : {}),
          ...(typeof e.type === 'string' && e.type ? { type: e.type } : {}),
          ...(typeof e.guardianId === 'string' && e.guardianId ? { guardianId: e.guardianId } : {}),
          ...(typeof e.basinId === 'string' && e.basinId ? { basinId: e.basinId } : {}),
          ...(typeof e.passSiegeId === 'string' && e.passSiegeId ? { passSiegeId: e.passSiegeId } : {}),
          ...(typeof e.waveTag === 'string' && e.waveTag ? { waveTag: e.waveTag } : {}),
          ...(typeof e._passSiegeTag === 'string' && e._passSiegeTag ? { _passSiegeTag: e._passSiegeTag } : {}),
          ...(e.siegeWave !== undefined && e.siegeWave !== null ? { siegeWave: e.siegeWave } : {}),
          ...(typeof e.targetPassId === 'string' && e.targetPassId ? { targetPassId: e.targetPassId } : {}),
          ...(typeof e.encounterId === 'string' && e.encounterId ? { encounterId: e.encounterId } : {}),
          ...(e._ngScaled ? { _ngScaled: true } : {}),
          ...(Number.isFinite(Number(e._ngBaseHp)) ? { _ngBaseHp: Number(e._ngBaseHp) } : {}),
          ...(Number.isFinite(Number(e._ngBaseDmg)) ? { _ngBaseDmg: Number(e._ngBaseDmg) } : {}),
          ...(Number.isFinite(Number(e._ngBaseSpd)) ? { _ngBaseSpd: Number(e._ngBaseSpd) } : {}),
          ...(typeof e._ngScaleSig === 'string' ? { _ngScaleSig: e._ngScaleSig } : {}),
          ...(typeof e.aiRole === 'string' && e.aiRole ? { aiRole: e.aiRole } : {}),
          ...(e.isArtillery ? { isArtillery: true } : {}),
          ...(e.sapperCanDig ? { sapperCanDig: true } : {}),
          ...(e.isSapper ? { isSapper: true } : {}),
          ...(Number.isFinite(Number(e.artilleryCooldown)) ? { artilleryCooldown: Number(e.artilleryCooldown) } : {}),
          ...(Number.isFinite(Number(e.artilleryCd)) ? { artilleryCd: Number(e.artilleryCd) } : {}),
          ...(Number.isFinite(Number(e.artilleryRange)) ? { artilleryRange: Number(e.artilleryRange) } : {}),
          ...(Number.isFinite(Number(e.digCooldown)) ? { digCooldown: Number(e.digCooldown) } : {}),
          ...(Number.isFinite(Number(e.sapperCd)) ? { sapperCd: Number(e.sapperCd) } : {}),
          ...(Number.isFinite(Number(e.dropPodTimer)) ? { dropPodTimer: Number(e.dropPodTimer) } : {}),
          ...(e.isOffworld ? { isOffworld: true } : {}),
          ...(e.offworldAct !== undefined && e.offworldAct !== null ? { offworldAct: e.offworldAct } : {}),
          ...(typeof e.raidId === 'string' || typeof e.raidId === 'number' ? { raidId: e.raidId } : {}),
          ...(typeof e._raidTag === 'string' && e._raidTag ? { _raidTag: e._raidTag } : {}),
          ...(typeof e.netId === 'string' && e.netId ? { netId: e.netId } : (typeof e.id === 'string' && e.id ? { netId: e.id } : {})),
        };
        if (typeof EnemyAI.restoreEnemyAIState === 'function') {
          try { EnemyAI.restoreEnemyAIState(hydrated, rawAiState || hydrated); } catch (_) {}
        }
        // 二次兜底校验：防止 restoreEnemyAIState 写回畸形目标坐标导致实体更新期抛错
        hydrated.investigateTarget = sanitizePointTarget(hydrated.investigateTarget, true);
        hydrated.rallyTarget = sanitizePointTarget(hydrated.rallyTarget, false);
        hydrated.speed = Math.min(maxSpd, Math.max(0, num(hydrated.speed, 65)));
        if (hydrated.isBoss) {
          delete hydrated.bossPattern;
          BossPatterns.initBossPatternState(hydrated);
        }
        return hydrated;
      });
  }

  _parseStrictIsoDateMs(raw) {
    if (typeof raw !== 'string') return 0;
    const trimmed = raw.trim();
    if (!trimmed) return 0;
    // P1-01：meta.savedAt 必须为严格公历 ISO-8601 字符串（与 desktop/main.js、server.py 100% 同源：严拒纯数字、数字串与假公历日期）
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:[Zz]|([+-])(\d{2}):?(\d{2}))?)?$/.exec(trimmed);
    if (!m) return 0;
    const year = Number(m[1]), month = Number(m[2]), day = Number(m[3]);
    const hasTime = m[4] !== undefined;
    const hour = hasTime ? Number(m[4]) : 0;
    const minute = hasTime ? Number(m[5]) : 0;
    const second = m[6] !== undefined ? Number(m[6]) : 0;
    const msFrac = m[7] !== undefined ? Number(m[7].slice(0, 3).padEnd(3, '0')) : 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return 0;
    // 公历真实日期回校验（严拒 JS Date.parse 静默滚月假日期，如 "2026-02-30T00:00:00Z" / 非闰年 "2026-02-29T00:00:00Z"）
    const calCheck = new Date(Date.UTC(year, month - 1, day));
    if (calCheck.getUTCFullYear() !== year || calCheck.getUTCMonth() !== month - 1 || calCheck.getUTCDate() !== day) {
      return 0;
    }
    let tzOffsetMs = 0;
    if (m[8] !== undefined) {
      const tzSign = m[8] === '-' ? -1 : 1;
      const tzH = Number(m[9]);
      const tzM = Number(m[10]);
      if (tzH > 23 || tzM > 59) return 0;
      tzOffsetMs = tzSign * (tzH * 60 + tzM) * 60000;
    }
    const ms = Date.UTC(year, month - 1, day, hour, minute, second, msFrac) - tzOffsetMs;
    return (Number.isSafeInteger(ms) && ms > 0 && ms <= MAX_VALID_SAVE_TS_MS) ? ms : 0;
  }

  _normalizeValidSaveTsMs(rawTs, { allowIso = true } = {}) {
    if (allowIso) {
      // P1-01：meta.savedAt 仅接受合法公历 ISO-8601 字符串，严拒数字与数字字符串！
      return this._parseStrictIsoDateMs(rawTs);
    }
    if (typeof rawTs === 'number') {
      // P0-02 / P1-01：savedAtMs 严格要求安全正整数毫秒戳且 <= Date.UTC(9999, 0, 1)
      if (Number.isSafeInteger(rawTs) && rawTs > 0 && rawTs <= MAX_VALID_SAVE_TS_MS) {
        return rawTs;
      }
      return 0;
    }
    return 0;
  }

  _nextSaveMetaStamp() {
    const rawNow = Date.now();
    const now = (Number.isSafeInteger(rawNow) && rawNow > 0 && rawNow <= MAX_VALID_SAVE_TS_MS)
      ? rawNow
      : Date.UTC(2026, 0, 1);
    const prevMs = (Number.isSafeInteger(this._lastSaveTsMs) && this._lastSaveTsMs > 0 && this._lastSaveTsMs <= MAX_VALID_SAVE_TS_MS)
      ? this._lastSaveTsMs
      : 0;
    const prevRev = (typeof this._lastSaveRev === 'number' && Number.isSafeInteger(this._lastSaveRev) && this._lastSaveRev >= 0 && this._lastSaveRev < MAX_VALID_SAVE_REV)
      ? this._lastSaveRev
      : 0;
    // 若已贴近时间上限 Date.UTC(9999, 0, 1)，稳住时间戳并严格递增 saveRev 保持单调新于既有存档（杜绝下次 F5 判 stale）
    const nextMs = now > prevMs
      ? now
      : (prevMs < MAX_VALID_SAVE_TS_MS ? prevMs + 1 : MAX_VALID_SAVE_TS_MS);
    const nextRev = prevRev + 1;
    const iso = new Date(nextMs).toISOString();
    this._lastSaveTsMs = nextMs;
    this._lastSaveRev = nextRev;
    return {
      savedAt: iso,
      savedAtMs: nextMs,
      saveRev: nextRev,
    };
  }

  parseSaveOrderStamp(data) {
    const meta = (data && typeof data === 'object' && data.meta && typeof data.meta === 'object') ? data.meta : null;
    let tsMs = 0;
    let invalidTs = false;
    if (meta && meta.savedAt !== undefined && meta.savedAt !== null) {
      tsMs = this._normalizeValidSaveTsMs(meta.savedAt, { allowIso: true });
      if (tsMs <= 0) invalidTs = true;
    } else if (meta && meta.savedAtMs !== undefined && meta.savedAtMs !== null) {
      tsMs = this._normalizeValidSaveTsMs(meta.savedAtMs, { allowIso: false });
      if (tsMs <= 0) invalidTs = true;
    } else if (data && typeof data === 'object' && data.savedAtMs !== undefined && data.savedAtMs !== null) {
      tsMs = this._normalizeValidSaveTsMs(data.savedAtMs, { allowIso: false });
      if (tsMs <= 0) invalidTs = true;
    }
    const rawRev = meta?.saveRev;
    const hasRev = typeof rawRev === 'number' && Number.isSafeInteger(rawRev) && rawRev >= 0 && rawRev <= MAX_VALID_SAVE_REV;
    const rev = hasRev ? rawRev : 0;
    const hasTs = tsMs > 0;
    return { tsMs, rev, hasTs, hasRev, hasOrder: hasTs || hasRev, invalidTs };
  }

  _hasSaveOrderMeta(stamp) {
    return !!(stamp && (stamp.hasOrder || stamp.hasTs || stamp.hasRev || stamp.tsMs > 0 || stamp.rev > 0));
  }

  _compareSaveOrder(a, b) {
    const sa = this.parseSaveOrderStamp(a);
    const sb = this.parseSaveOrderStamp(b);
    if (sa.tsMs !== sb.tsMs) return sa.tsMs > sb.tsMs ? 1 : -1;
    if (sa.rev !== sb.rev) return sa.rev > sb.rev ? 1 : -1;
    return 0;
  }

  _observeSaveMetaStamp(data) {
    if (!data || typeof data !== 'object') return;
    const { tsMs, rev, hasRev } = this.parseSaveOrderStamp(data);
    if (tsMs > 0 && tsMs <= MAX_VALID_SAVE_TS_MS) {
      try {
        // 先验证可安全转换为 ISO-8601 字符串，再提交运行态时间戳，杜绝 P0-02 越界时间戳毒化后续存盘
        const testIso = new Date(tsMs).toISOString();
        if (testIso && tsMs > (this._lastSaveTsMs || 0)) {
          this._lastSaveTsMs = tsMs;
        }
      } catch (_) {}
    }
    if (hasRev && rev >= 0 && rev < MAX_VALID_SAVE_REV && rev > (this._lastSaveRev || 0)) {
      this._lastSaveRev = rev;
    }
  }

  buildSavePayload() {
    // 未拾取货物随扩展存档原地保存。快照不可改变玩家、地面或仓库的库存。
    const safeLayer = this.activeLayer === 'cavern' ? 'cavern' : 'surface';
    const inSiege = this.activeLayer === 'siege';
    const savePlayer = inSiege && this.preSiegePos
      ? { ...this.player, x: this.preSiegePos.x, y: this.preSiegePos.y }
      : this.player;
    const project = unit => {
      const home = this.worlds.siege?.returnUnits?.get(unit);
      if (!home) return unit;
      const copy = restoreSiegeUnit({ ...unit }, home);
      if (unit.loadout) copy.loadout = { ...unit.loadout };
      if ((unit.dead || unit.hp <= 0) && copy.loadout && !copy._armoryCasualtyHandled) {
        Armory.handleUnitCasualtyAndRetreat(this, copy, { survived: false });
      }
      return copy;
    };
    const disciples = inSiege ? this.disciples.map(project) : this.disciples;
    const beasts = this.beasts.map(b => {
      // 反扑目标可能是门人或掌门，只保存其标识，避免把整个运行期对象图写入存档。
      const { revengeTarget, ...saved } = inSiege ? project(b) : b;
      if (saved.hostileRevenge && revengeTarget && revengeTarget !== this.player) saved.revengeTargetId = revengeTarget.id;
      return saved;
    });
    const colonyView = inSiege ? Object.assign(Object.create(this), { disciples, activeLayer: safeLayer }) : this;
    const stamp = this._nextSaveMetaStamp();
    const payload = {
      schemaVersion: 5,
      meta: {
        schemaVersion: 5,
        sectName: this.sectName,
        playerName: savePlayer?.name || '林玄机',
        year: this.year,
        seasonIdx: this.seasonIdx,
        day: this.day,
        era: this.era,
        realm: Number.isFinite(Number(savePlayer?.realm)) ? Number(savePlayer.realm) : 0,
        credits: Math.floor(Number(this.inv?.credits) || 0),
        disciples: Array.isArray(this.disciples) ? this.disciples.length : 0,
        activeLayer: safeLayer,
        playerId: this.getPlayerId(),
        savedAt: stamp.savedAt,
        savedAtMs: stamp.savedAtMs,
        saveRev: stamp.saveRev,
      },
      sectName: this.sectName, year: this.year, day: this.day, seasonIdx: this.seasonIdx,
      timeOfDay: this.timeOfDay, era: this.era,
      weather: this.weather ? { ...this.weather } : { ...WEATHERS[0] },
      weatherTimer: Number.isFinite(this.weatherTimer) ? this.weatherTimer : null,
      activeLayer: safeLayer,
      surfacePos: (this.surfacePos && Number.isFinite(this.surfacePos.x) && Number.isFinite(this.surfacePos.y))
        ? { x: Math.round(this.surfacePos.x), y: Math.round(this.surfacePos.y) }
        : null,
      inv: this.inv, ownedEquip: this.ownedEquip,
      backpackSlots: Array.isArray(this.backpackSlots) ? this.backpackSlots : [],
      unlockedTechs: this.unlockedTechs,
      activePolicies: this.activePolicies, completedQuests: this.completedQuests,
      stats: {
        ...(this.stats || {}),
        ...Ranching.serializeRanchStats(this),
        bonds: (this.stats?.bonds && typeof this.stats.bonds === 'object') ? { ...this.stats.bonds } : {},
        apexTrialCleared: !!this.stats?.apexTrialCleared,
      },
      ngPlus: this.ngPlus ? { ...this.ngPlus } : null,
      marketMults: this.marketMults, settlements: this.settlements,
      cosmos: this.cosmos || null,
      bossesDefeated: this.bossesDefeated || {},
      factionUpgrades: this.factionUpgrades || {},
      dailyCommissions: this.dailyCommissions || null,
      escortContract: this._escortContract || null,
      equipAffixes: this.equipAffixes || {},
      festivalClaimed: this.festivalClaimed || {},
      festivalWishClaimed: this.festivalWishClaimed || {},
      festivalBuff: this.festivalBuff || null,
      festivalBlessingDay: this.festivalBlessingDay || 0,
      festivalReforgeLuck: this.festivalReforgeLuck || 0,
      sectChronicle: Array.isArray(this.sectChronicle) ? this.sectChronicle.slice(0, 80) : [],
      sectFormation: typeof Formation.serializeSectFormation === 'function' ? Formation.serializeSectFormation(this) : (this.sectFormation || null),
      powerPriority: this.powerPriority === 'formation' ? 'formation' : 'industry',
      factionMatrix: this.factionMatrix || null,
      allyDebts: this.allyDebts || {},
      factionEnvoy: this.factionEnvoy || this.activeEnvoy || null,
      _factionDiploMeta: this._factionDiploMeta || null,
      legacyDiplomacy: typeof Strategy.serializeLegacyDiplomacyState === 'function'
        ? Strategy.serializeLegacyDiplomacyState(this)
        : {
            lastLivingWorldDiploDay: Number.isFinite(Number(this._lastLivingWorldDiploDay)) ? Number(this._lastLivingWorldDiploDay) : null,
            lastRaidDay: Number.isFinite(Number(this._lastRaidDay)) ? Number(this._lastRaidDay) : null,
          },
      _lastLivingWorldDiploDay: Number.isFinite(Number(this._lastLivingWorldDiploDay)) ? Number(this._lastLivingWorldDiploDay) : null,
      _lastRaidDay: Number.isFinite(Number(this._lastRaidDay)) ? Number(this._lastRaidDay) : null,
      sectMemories: Array.isArray(this.sectMemories) ? this.sectMemories.slice(-30) : [],
      _allyDeployedWaves: this._allyDeployedWaves || {},
      sectKinship: this.sectKinship || null,
      sectMasterworks: Array.isArray(this.sectMasterworks) ? this.sectMasterworks.slice(0, 36) : [],
      ecology: typeof Ecology.serializeEcology === 'function' ? Ecology.serializeEcology(this) : null,
      passSiege: typeof PassSiege.serializePassSiege === 'function' ? PassSiege.serializePassSiege(this) : null,
      traditions: typeof Traditions.serializeTraditions === 'function' ? Traditions.serializeTraditions(this) : null,
      megastructures: typeof Megastructures.serializeMegastructures === 'function' ? Megastructures.serializeMegastructures(this) : null,
      orbitalDescent: typeof OrbitalDescent.serializeOrbitalDescent === 'function' ? OrbitalDescent.serializeOrbitalDescent(this) : null,
      raidDirector: typeof RaidDirector.serializeRaidDirector === 'function' ? RaidDirector.serializeRaidDirector(this) : null,
      anatomy: typeof Anatomy.serializeAnatomy === 'function' ? Anatomy.serializeAnatomy(this) : null,
      scavengeMod: typeof ScavengeMod.serializeScavengeMod === 'function' ? ScavengeMod.serializeScavengeMod(this) : null,
      vehicles: typeof Vehicles.serializeVehicles === 'function' ? Vehicles.serializeVehicles(this) : null,
      expeditions: typeof Expeditions.serializeExpedition === 'function' ? Expeditions.serializeExpedition(this) : null,
      farming: typeof Farming.serializeFarmState === 'function' ? Farming.serializeFarmState(this) : null,
      farmEconomy: typeof FarmEconomy.serializeEconomyState === 'function' ? FarmEconomy.serializeEconomyState(this) : null,
      colony: ColonyZones.serializeColonyState(colonyView),
      sandboxFusion: typeof SandboxFusion.serializeSandboxFusion === 'function' ? SandboxFusion.serializeSandboxFusion(this) : null,
      realmPowers: typeof RealmPowers.serializeState === 'function' ? RealmPowers.serializeState(this) : null,
      pendingLetters: typeof Strategy.serializePendingLetters === 'function' ? Strategy.serializePendingLetters(this) : [],
      customBlueprints: typeof Blueprints.serializeCustomBlueprints === 'function'
        ? Blueprints.serializeCustomBlueprints(this.customBlueprints)
        : (Array.isArray(this.customBlueprints) ? this.customBlueprints.slice(0, 24) : []),
      logisticsDrones: typeof Factory.serializeLogisticsDrones === 'function' ? Factory.serializeLogisticsDrones(this) : [],
      _settledDroneDeliveries: this._settledDroneDeliveries instanceof Set
        ? Array.from(this._settledDroneDeliveries).slice(-256)
        : (Array.isArray(this._settledDroneDeliveries) ? this._settledDroneDeliveries.slice(-256) : []),
      bestiaryKills: this.bestiaryKills || {},
      loadoutPresets: Array.isArray(this.loadoutPresets) ? this.loadoutPresets.slice(0, 3) : [null, null, null],
      favoriteRecipes: Array.isArray(this.favoriteRecipes) ? [...this.favoriteRecipes] : [],
      a11y: this.a11y || this._loadA11yFromStorage(),
      realmBestDepth: Number(this.realmBestDepth || 0),
      realmSnap: typeof Realm?.getSecretRealmSnapshot === 'function' ? Realm.getSecretRealmSnapshot(this) : null,
      visitingCaravan: this.visitingCaravan || null,
      _cosmicTradeTreaty: this._cosmicTradeTreaty || null,
      _nextCaravanDay: Number(this._nextCaravanDay || 0),
      _oathResonanceReady: !!this._oathResonanceReady,
      _oathResonanceTimer: Number.isFinite(Number(this._oathResonanceTimer)) ? Number(this._oathResonanceTimer) : 0,
      _oathResonanceNames: Array.isArray(this._oathResonanceNames) ? [...this._oathResonanceNames] : [],
      bloodMoonWave: this.bloodMoonWave ? { ...this.bloodMoonWave } : null,
      isBloodMoon: !!this.isBloodMoon,
      bloodMoonWarning: Number.isFinite(Number(this.bloodMoonWarning)) ? Number(this.bloodMoonWarning) : 0,
      overclockTimer: Number.isFinite(Number(this.overclockTimer)) ? Number(this.overclockTimer) : 0,
      overclockCooldown: Number.isFinite(Number(this.overclockCooldown)) ? Number(this.overclockCooldown) : 0,
      overclockHeatTimer: Number.isFinite(Number(this.overclockHeatTimer)) ? Number(this.overclockHeatTimer) : 0,
      ultimateVictory: !!this.ultimateVictory, eternalFreeEra: !!this.eternalFreeEra,
      ultimateQuest: this.ultimateQuest || null,
      openingConfig: this.openingConfig ? { ...this.openingConfig } : null,
      coreOverhaul: CoreOverhaul.serializeCoreOverhaul(this),
      tutorialDone: this.tutorialDone, tutorialStep: this.tutorialStep, unlockedSystems: this.unlockedSystems,
      player: savePlayer, disciples, beasts,
      squadOrder: inSiege ? this.preSiegePos?.squadOrder : this.squadOrder,
      merchants: this.merchants || [],
      starterCrates: typeof Entities.serializeStarterCrates === 'function'
        ? Entities.serializeStarterCrates(this)
        : (Array.isArray(this.starterCrates) ? this.starterCrates.slice(0, 16) : []),
      enemies: {
        surface: this._compactEnemies(this.enemies?.surface),
        cavern: this._compactEnemies(this.enemies?.cavern),
      },
      worlds: {
        surface: typeof World.serializeWorld === 'function' ? World.serializeWorld(this.worlds.surface) : this.worlds.surface,
        cavern: typeof World.serializeWorld === 'function' ? World.serializeWorld(this.worlds.cavern) : this.worlds.cavern,
      },
      ext: SaveMigrator.serializeExtensions(this),
    };
    if (typeof DwarfFortress.prepareFortressSave === 'function') {
      DwarfFortress.prepareFortressSave(this, payload);
    }
    this.events?.emit(STANDARD_GAME_EVENTS.SAVE_SERIALIZE, {
      save: payload,
      schemaVersion: payload.schemaVersion,
      ext: payload.ext,
    });
    return payload;
  }

  exportSaveJson() {
    if (!this.running || !this.player) {
      this.toast('请先进入游戏后再导出存档！', 'warn');
      return;
    }
    try {
      const payload = this.buildSavePayload();
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = String(this.sectName || 'lingshu').replace(/[\\/:*?"<>|\s]+/g, '_');
      a.href = url;
      a.download = `lingshu_${safeName}_Y${this.year}D${this.day}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.audio.play('click');
      this.toast('已导出宗门存档 JSON 文件，可直接备份或发送给开发者！', 'good');
    } catch (err) {
      this.toast(`导出存档失败：${err?.message || '未知错误'}`, 'warn');
    }
  }

  _validateAndSanitizeSaveData(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, reason: '存档根结构无效' };
    }
    const isPlainObj = (v) => !!(v && typeof v === 'object' && !Array.isArray(v));
    const isStrictFiniteNum = (v) => typeof v === 'number' && Number.isFinite(v);
    const isStrictNonNegNum = (v) => isStrictFiniteNum(v) && v >= 0;
    const isOptStr = (v) => v === undefined || v === null || typeof v === 'string';
    const isOptFiniteNum = (v) => v === undefined || v === null || isStrictFiniteNum(v);
    const isOptIdStr = (v) => v === undefined || v === null || typeof v === 'string' || (typeof v === 'number' && Number.isSafeInteger(v));

    // P0-01 / P0-02：校验协议版本上限 (<= 4) 与 meta 排序时间戳/版本号边界
    if (raw.schemaVersion !== undefined && raw.schemaVersion !== null) {
      if (typeof raw.schemaVersion !== 'number' || !Number.isInteger(raw.schemaVersion) || raw.schemaVersion < 1 || raw.schemaVersion > MAX_SCHEMA_VERSION) {
        return { ok: false, reason: `不支持的存档协议版本 (schemaVersion=${String(raw.schemaVersion)})` };
      }
    }
    if (raw.meta !== undefined && raw.meta !== null) {
      if (!isPlainObj(raw.meta)) {
        return { ok: false, reason: '存档元信息格式无效 (meta)' };
      }
      if (raw.meta.schemaVersion !== undefined && raw.meta.schemaVersion !== null) {
        if (typeof raw.meta.schemaVersion !== 'number' || !Number.isInteger(raw.meta.schemaVersion) || raw.meta.schemaVersion < 1 || raw.meta.schemaVersion > MAX_SCHEMA_VERSION) {
          return { ok: false, reason: `不支持的存档元信息版本 (meta.schemaVersion=${String(raw.meta.schemaVersion)})` };
        }
      }
      if (raw.meta.savedAt !== undefined && raw.meta.savedAt !== null) {
        if (
          typeof raw.meta.savedAt !== 'string' ||
          !raw.meta.savedAt.trim() ||
          this._normalizeValidSaveTsMs(raw.meta.savedAt, { allowIso: true }) <= 0
        ) {
          return { ok: false, reason: '存档时间戳越界或无效 (meta.savedAt)' };
        }
      }
      if (raw.meta.savedAtMs !== undefined && raw.meta.savedAtMs !== null) {
        if (typeof raw.meta.savedAtMs !== 'number' || this._normalizeValidSaveTsMs(raw.meta.savedAtMs, { allowIso: false }) <= 0) {
          return { ok: false, reason: '存档毫秒时间戳越界或无效 (meta.savedAtMs)' };
        }
      }
      if (raw.meta.saveRev !== undefined && raw.meta.saveRev !== null) {
        if (typeof raw.meta.saveRev !== 'number' || !Number.isSafeInteger(raw.meta.saveRev) || raw.meta.saveRev < 0 || raw.meta.saveRev > MAX_VALID_SAVE_REV) {
          return { ok: false, reason: '存档修订号越界或格式无效 (meta.saveRev)' };
        }
      }
    }
    if (raw.savedAtMs !== undefined && raw.savedAtMs !== null) {
      if (typeof raw.savedAtMs !== 'number' || this._normalizeValidSaveTsMs(raw.savedAtMs, { allowIso: false }) <= 0) {
        return { ok: false, reason: '存档顶层毫秒时间戳越界或无效 (savedAtMs)' };
      }
    }
    if (!raw.player || typeof raw.player !== 'object' || Array.isArray(raw.player)) {
      return { ok: false, reason: '缺少有效主角数据 (player)' };
    }
    if (!raw.worlds || typeof raw.worlds !== 'object' || Array.isArray(raw.worlds)) {
      return { ok: false, reason: '缺少有效世界容器 (worlds)' };
    }
    const isValidCoordKeyFallback = (key) => {
      if (typeof key !== 'string' || !/^-?[0-9]+,-?[0-9]+$/.test(key)) return false;
      const [xs, ys] = key.split(',');
      const x = Number(xs), y = Number(ys);
      return Number.isSafeInteger(x) && Number.isSafeInteger(y);
    };
    const isValidModifiedTilePatch = (patch) => {
      if (!isPlainObj(patch)) return false;
      if ('rock' in patch && patch.rock !== undefined && patch.rock !== null) {
        const r = patch.rock;
        if (
          !isPlainObj(r) ||
          typeof r.type !== 'string' || !r.type.trim() ||
          typeof r.hp !== 'number' || !Number.isFinite(r.hp) || r.hp < 0 ||
          typeof r.maxHp !== 'number' || !Number.isFinite(r.maxHp) || r.maxHp <= 0
        ) {
          return false;
        }
      }
      for (const bf of ['overheadMountain', 'isMountainPass', 'subterraneanSpring', 'artificialRock', 'terraformed']) {
        if (bf in patch && patch[bf] !== undefined) {
          if (typeof patch[bf] !== 'boolean') return false;
        }
      }
      if ('megaFootprint' in patch && patch.megaFootprint !== undefined && patch.megaFootprint !== null) {
        const mf = patch.megaFootprint;
        if (
          !isPlainObj(mf) ||
          typeof mf.id !== 'string' || !mf.id.trim() ||
          typeof mf.anchorTx !== 'number' || !Number.isSafeInteger(mf.anchorTx) ||
          typeof mf.anchorTy !== 'number' || !Number.isSafeInteger(mf.anchorTy) ||
          ('solid' in mf && mf.solid !== undefined && typeof mf.solid !== 'boolean')
        ) {
          return false;
        }
      }
      return true;
    };
    const isValidModifiedTiles = (mt) => {
      if (typeof World.isValidModifiedTilesContainer === 'function' && !World.isValidModifiedTilesContainer(mt)) {
        return false;
      }
      if (Array.isArray(mt)) {
        for (let i = 0; i < mt.length; i++) {
          const row = mt[i];
          if (
            !Array.isArray(row) ||
            row.length < 3 ||
            typeof row[0] !== 'number' || !Number.isSafeInteger(row[0]) ||
            typeof row[1] !== 'number' || !Number.isSafeInteger(row[1]) ||
            !isValidModifiedTilePatch(row[2])
          ) {
            return false;
          }
        }
        return true;
      }
      if (isPlainObj(mt)) {
        for (const [k, val] of Object.entries(mt)) {
          if (!isValidCoordKeyFallback(k) || !isValidModifiedTilePatch(val)) return false;
        }
        return true;
      }
      return false;
    };
    const isValidWorldShape = (w) => {
      if (!isPlainObj(w)) return false;
      // 0. 严守旧版 88×88（上限 128）安全整数尺寸边界，拦截 width/height/w/h: 1e20 等冻死载荷
      for (const dimKey of ['width', 'height', 'w', 'h']) {
        if (dimKey in w && w[dimKey] !== undefined && w[dimKey] !== null) {
          const dv = w[dimKey];
          if (typeof dv !== 'number' || !Number.isSafeInteger(dv) || dv < 1 || dv > MAX_LEGACY_GRID_DIM) {
            return false;
          }
        }
      }
      for (const spKey of ['spawnX', 'spawnY']) {
        if (spKey in w && w[spKey] !== undefined && w[spKey] !== null) {
          const sv = w[spKey];
          if (typeof sv !== 'number' || !Number.isSafeInteger(sv) || Math.abs(sv) > 1e6) {
            return false;
          }
        }
      }
      // 1. 只要存在 tiles 字段（即使与 isInfinite / chunks 共存），一律强制要求非空真实行数组且尺寸 <= MAX_LEGACY_GRID_DIM（严拒 tiles: [] / [{ length: 1e20 }]）
      if ('tiles' in w && w.tiles !== undefined) {
        if (!Array.isArray(w.tiles) || w.tiles.length === 0 || w.tiles.length > MAX_LEGACY_GRID_DIM) return false;
        for (let y = 0; y < w.tiles.length; y++) {
          const row = w.tiles[y];
          if (row === null || row === undefined) continue;
          if (!Array.isArray(row) || row.length > MAX_LEGACY_GRID_DIM) return false;
        }
      }
      // 2. 只要存在 modifiedTiles 字段，严拒 null 并逐项校验 [int x, int y, plainObj patch] 或 { k: plainObj }
      if ('modifiedTiles' in w && w.modifiedTiles !== undefined) {
        if (!isValidModifiedTiles(w.modifiedTiles)) return false;
      }
      // 3. 只要存在 chunks 字段，必须为非数组纯对象（严拒 chunks: null / chunks: []）
      if ('chunks' in w && w.chunks !== undefined && !isPlainObj(w.chunks)) {
        return false;
      }
      return Boolean(
        isPlainObj(w.chunks) ||
        (Array.isArray(w.tiles) && w.tiles.length > 0) ||
        (w.isInfinite === true && (
          Array.isArray(w.modifiedTiles) ||
          isPlainObj(w.modifiedTiles) ||
          (typeof w.seed === 'number' && Number.isFinite(w.seed))
        ))
      );
    };
    if (!isValidWorldShape(raw.worlds.surface)) {
      return { ok: false, reason: '表世界地图结构无效 (worlds.surface 须为含 chunks/tiles/infinite 数据的对象)' };
    }
    if (raw.worlds.cavern !== undefined && raw.worlds.cavern !== null) {
      if (!isValidWorldShape(raw.worlds.cavern)) {
        return { ok: false, reason: '洞穴世界地图结构无效 (worlds.cavern)' };
      }
    }
    // 严格拒绝非数组原始值污染核心集合（如 beasts: 42 / disciples: 123 / enemies: "bad"）
    if (raw.disciples !== undefined && !Array.isArray(raw.disciples)) {
      return { ok: false, reason: '门人列表格式无效 (disciples 必须为数组)' };
    }
    if (raw.beasts !== undefined && !Array.isArray(raw.beasts)) {
      return { ok: false, reason: '灵兽列表格式无效 (beasts 必须为数组)' };
    }
    if (raw.settlements !== undefined && !Array.isArray(raw.settlements)) {
      return { ok: false, reason: '城池列表格式无效 (settlements 必须为数组)' };
    }
    if (raw.enemies !== undefined && raw.enemies !== null) {
      if (typeof raw.enemies !== 'object' || Array.isArray(raw.enemies)) {
        return { ok: false, reason: '敌怪容器格式无效 (enemies)' };
      }
      if (raw.enemies.surface !== undefined && !Array.isArray(raw.enemies.surface)) {
        return { ok: false, reason: '表世界敌怪列表无效 (enemies.surface)' };
      }
      if (raw.enemies.cavern !== undefined && !Array.isArray(raw.enemies.cavern)) {
        return { ok: false, reason: '洞穴敌怪列表无效 (enemies.cavern)' };
      }
    }
    if (raw.inv !== undefined && !isPlainObj(raw.inv)) {
      return { ok: false, reason: '库存对象格式无效 (inv)' };
    }
    if (raw.player.inv !== undefined && !isPlainObj(raw.player.inv)) {
      return { ok: false, reason: '主角库存格式无效 (player.inv)' };
    }
    if (raw.player.inventory !== undefined && !isPlainObj(raw.player.inventory)) {
      return { ok: false, reason: '主角行囊格式无效 (player.inventory)' };
    }
    if (raw.stats !== undefined && raw.stats !== null && !isPlainObj(raw.stats)) {
      return { ok: false, reason: '统计对象格式无效 (stats)' };
    }
    const extCheck = SaveMigrator.validateExtSection(raw.ext);
    if (!extCheck.ok) {
      return { ok: false, reason: `扩展存档段格式无效 (${extCheck.reason})` };
    }
    // v2.9.1 P0-01 Schema v4 扩展段深度类型校验（与 desktop/main.js、server.py 100% 同源，严拒 {toString:0}/NaN/畸形嵌套）
    const isValidEcologySection = (eco) => {
      if (eco === undefined || eco === null) return true;
      if (!isPlainObj(eco)) return false;
      if ('version' in eco && eco.version !== undefined && !isStrictFiniteNum(eco.version)) return false;
      if ('totalMineEvents' in eco && eco.totalMineEvents !== undefined && !isStrictNonNegNum(eco.totalMineEvents)) return false;
      if ('totalOverclockSec' in eco && eco.totalOverclockSec !== undefined && !isStrictNonNegNum(eco.totalOverclockSec)) return false;
      if ('springDisturbed' in eco && eco.springDisturbed !== undefined && typeof eco.springDisturbed !== 'boolean') return false;
      if ('history' in eco && eco.history !== undefined) {
        if (!Array.isArray(eco.history)) return false;
        for (const item of eco.history) {
          if (!isPlainObj(item)) return false;
          if ('day' in item && !isOptFiniteNum(item.day)) return false;
          if ('delta' in item && !isOptFiniteNum(item.delta)) return false;
          if ('kind' in item && item.kind !== undefined && typeof item.kind !== 'string') return false;
          for (const sf of ['basinId', 'guardianId', 'resolution', 'source']) {
            if (sf in item && !isOptStr(item[sf])) return false;
          }
        }
      }
      if ('activeEncounter' in eco && eco.activeEncounter !== undefined && eco.activeEncounter !== null) {
        const enc = eco.activeEncounter;
        if (!isPlainObj(enc)) return false;
        for (const sf of ['basinId', 'guardianId', 'source', 'encounterId', 'entityId']) {
          if (sf in enc && !isOptIdStr(enc[sf])) return false;
        }
        for (const nf of ['startedDay', 'tx', 'ty', 'tremorTimer']) {
          if (nf in enc && !isOptFiniteNum(enc[nf])) return false;
        }
      }
      if ('basins' in eco && eco.basins !== undefined) {
        if (!isPlainObj(eco.basins)) return false;
        for (const b of Object.values(eco.basins)) {
          if (!isPlainObj(b)) return false;
          for (const nf of ['waterBalance', 'forestHealth', 'spiritualEnergy', 'disturbance', 'temperature', 'eventCount']) {
            if (nf in b && b[nf] !== undefined && !isStrictFiniteNum(b[nf])) return false;
          }
          for (const onf of ['resolvedDay', 'lastAwakenedDay']) {
            if (onf in b && !isOptFiniteNum(b[onf])) return false;
          }
          for (const osf of ['id', 'guardianState', 'guardianResolution', 'activeEncounterId', 'resolvedEncounterId']) {
            if (osf in b && !isOptStr(b[osf])) return false;
          }
        }
      }
      return true;
    };

    const isValidPassSiegeSection = (ps) => {
      if (ps === undefined || ps === null) return true;
      if (!isPlainObj(ps)) return false;
      if ('totalSiegesWon' in ps && ps.totalSiegesWon !== undefined && !isStrictNonNegNum(ps.totalSiegesWon)) return false;
      if ('totalSiegesTriggered' in ps && ps.totalSiegesTriggered !== undefined && !isStrictNonNegNum(ps.totalSiegesTriggered)) return false;
      for (const onf of ['lastAutoSiegeDay', 'lastTollDay']) {
        if (onf in ps && !isOptFiniteNum(ps[onf])) return false;
      }
      if ('passes' in ps && ps.passes !== undefined) {
        if (!isPlainObj(ps.passes)) return false;
        for (const p of Object.values(ps.passes)) {
          if (!isPlainObj(p)) return false;
          for (const nf of ['victories', 'breaches', 'morale', 'rebuildingUntilDay', 'fortificationScore', 'bellCount', 'gatehouseCount']) {
            if (nf in p && p[nf] !== undefined && !isStrictFiniteNum(p[nf])) return false;
          }
          for (const onf of ['lastSiegeDay', 'lastTollDay']) {
            if (onf in p && !isOptFiniteNum(p[onf])) return false;
          }
          for (const osf of ['id', 'baseName', 'customName', 'namedFor', 'commanderLifeId', 'commanderName']) {
            if (osf in p && !isOptStr(p[osf])) return false;
          }
          if ('commanderId' in p && !isOptIdStr(p.commanderId)) return false;
        }
      }
      if ('southPassSlice' in ps && ps.southPassSlice !== undefined && ps.southPassSlice !== null) {
        const sp = ps.southPassSlice;
        if (!isPlainObj(sp)) return false;
        if ('refugeesSaved' in sp && sp.refugeesSaved !== undefined && !isStrictNonNegNum(sp.refugeesSaved)) return false;
        for (const onf of ['triggeredDay', 'resolvedDay', 'promptSessionGen']) {
          if (onf in sp && !isOptFiniteNum(sp[onf])) return false;
        }
        for (const bf of ['chronicleLogged', 'guardianOwned']) {
          if (bf in sp && sp[bf] !== undefined && typeof sp[bf] !== 'boolean') return false;
        }
        for (const osf of ['status', 'choice', 'commanderName', 'namedPass', 'waveTag', 'promptToken']) {
          if (osf in sp && !isOptStr(sp[osf])) return false;
        }
        if ('commanderId' in sp && !isOptIdStr(sp.commanderId)) return false;
      }
      if ('activeSiege' in ps && ps.activeSiege !== undefined && ps.activeSiege !== null) {
        const ase = ps.activeSiege;
        if (!isPlainObj(ase)) return false;
        if ('desiredCount' in ase && ase.desiredCount !== undefined && (typeof ase.desiredCount !== 'number' || !Number.isInteger(ase.desiredCount) || ase.desiredCount < 0)) {
          return false;
        }
        if ('isSouthPassSlice' in ase && ase.isSouthPassSlice !== undefined && typeof ase.isSouthPassSlice !== 'boolean') {
          return false;
        }
        for (const nf of ['timer', 'duration', 'wave', 'maxWaves', 'startedDay', 'remainingSec', 'remaining', 'elapsed', 'assaultElapsed', 'enemyCount', 'spawnedCount', 'killedCount', 'kills', 'phaseTimer']) {
          if (nf in ase && !isOptFiniteNum(ase[nf])) return false;
        }
        for (const sf of ['passId', 'phase', 'status', 'siegeId', 'waveTag', 'tag']) {
          if (sf in ase && !isOptStr(ase[sf])) return false;
        }
      }
      return true;
    };

    const isValidTraditionsSection = (tr) => {
      if (tr === undefined || tr === null) return true;
      if (!isPlainObj(tr)) return false;
      if ('version' in tr && tr.version !== undefined && !isStrictFiniteNum(tr.version)) return false;
      if ('_nextMemSeq' in tr && tr._nextMemSeq !== undefined && (!isStrictFiniteNum(tr._nextMemSeq) || tr._nextMemSeq < 1)) return false;
      for (const af of ['candidates', 'active', 'settledEncounterIds']) {
        if (af in tr && tr[af] !== undefined) {
          if (!Array.isArray(tr[af])) return false;
          for (const v of tr[af]) {
            if (typeof v !== 'string') return false;
          }
        }
      }
      if ('memories' in tr && tr.memories !== undefined) {
        if (!Array.isArray(tr.memories)) return false;
        for (const m of tr.memories) {
          if (!isPlainObj(m)) return false;
          if ('label' in m && m.label !== undefined && typeof m.label !== 'string') return false;
          for (const osf of ['id', 'kind', 'subjectId', 'passId', 'encounterId']) {
            if (osf in m && !isOptStr(m[osf])) return false;
          }
          for (const nf of ['tx', 'ty', 'x', 'y', 'day', 'year', 'seq', 'intensity']) {
            if (nf in m && !isOptFiniteNum(m[nf])) return false;
          }
          if ('location' in m && m.location !== undefined && m.location !== null) {
            if (!isPlainObj(m.location)) return false;
            for (const cnf of ['tx', 'ty', 'x', 'y']) {
              if (cnf in m.location && !isOptFiniteNum(m.location[cnf])) return false;
            }
          }
          if ('witnessIds' in m && m.witnessIds !== undefined) {
            if (!Array.isArray(m.witnessIds) || m.witnessIds.some(w => typeof w !== 'string')) return false;
          }
        }
      }
      if ('counters' in tr && tr.counters !== undefined) {
        if (!isPlainObj(tr.counters)) return false;
        for (const val of Object.values(tr.counters)) {
          if (!isStrictNonNegNum(val)) return false;
        }
      }
      if ('adoptedMeta' in tr && tr.adoptedMeta !== undefined) {
        if (!isPlainObj(tr.adoptedMeta)) return false;
        for (const m of Object.values(tr.adoptedMeta)) {
          if (!isPlainObj(m)) return false;
          for (const nf of ['adoptedDay', 'adoptedYear', 'violations']) {
            if (nf in m && m[nf] !== undefined && !isStrictFiniteNum(m[nf])) return false;
          }
        }
      }
      return true;
    };

    if (!isValidEcologySection(raw.ecology)) {
      return { ok: false, reason: '流域生态段字段格式无效 (ecology)' };
    }
    if (!isValidPassSiegeSection(raw.passSiege)) {
      return { ok: false, reason: '四关攻防段字段格式无效 (passSiege)' };
    }
    if (!isValidTraditionsSection(raw.traditions)) {
      return { ok: false, reason: '宗门传统段字段格式无效 (traditions)' };
    }
    if (!isValidTraditionsSection(raw.sectTraditions)) {
      return { ok: false, reason: '宗门传统段字段格式无效 (sectTraditions)' };
    }
    // v3.0.0 Schema v5 六大可选存档段严格深校验（兼容 Schema v4 旧档缺省/null，严拒原型污染键，存在时走各自模块权威校验器）
    const hasForbiddenKeysDeep = (obj, depth = 0) => {
      if (!obj || typeof obj !== 'object' || depth > 8) return false;
      if (Array.isArray(obj)) return obj.some(item => hasForbiddenKeysDeep(item, depth + 1));
      for (const k of Object.keys(obj)) {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
        if (hasForbiddenKeysDeep(obj[k], depth + 1)) return true;
      }
      return false;
    };
    const v30Sections = [
      ['megastructures', Megastructures.validateMegastructuresPayload],
      ['orbitalDescent', OrbitalDescent.validateOrbitalDescent],
      ['raidDirector', RaidDirector.validateRaidDirectorPayload],
      ['anatomy', Anatomy.validateAnatomyPayload],
      ['scavengeMod', ScavengeMod.validateScavengeModPayload],
      ['vehicles', Vehicles.validateVehicles],
      ['expeditions', Expeditions.validateExpedition],
      ['farming', Farming.validateFarmState],
      ['farmEconomy', FarmEconomy.validateEconomyState],
      ['colony', ColonyZones.validateColonyState],
      ['sandboxFusion', SandboxFusion.validateSandboxFusionPayload],
    ];
    const sanitizedV30 = Object.create(null);
    const isStrictSafeNonNegInt = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
    for (const [secKey, valFn] of v30Sections) {
      const secVal = raw[secKey];
      if (secVal === undefined || secVal === null) continue;
      if (!isPlainObj(secVal)) {
        return { ok: false, reason: `v3.0 存档段格式无效 (${secKey} 必须为纯对象)` };
      }
      if (hasForbiddenKeysDeep(secVal)) {
        return { ok: false, reason: `v3.0 存档段包含非法原型键 (${secKey})` };
      }
      // P1-01 三端 Schema v5 严检兜底（确保与 server.py / desktop/main.js 零差异：严拒字符串布尔、小数计数、重复 ID）
      if (secKey === 'orbitalDescent') {
        for (const bk of ['active', 'vanguardDefeated']) {
          if (bk in secVal && secVal[bk] !== undefined && typeof secVal[bk] !== 'boolean') {
            return { ok: false, reason: `orbitalDescent.${bk} 必须为布尔值` };
          }
        }
        if (isPlainObj(secVal.stats)) {
          for (const [sk, sv] of Object.entries(secVal.stats)) {
            if (!isStrictSafeNonNegInt(sv)) return { ok: false, reason: `orbitalDescent.stats.${sk} 必须为安全非负整数` };
          }
        }
      } else if (secKey === 'raidDirector') {
        for (const ik of ['version', 'lastRaidDay', 'nextRaidDay', 'totalRaidsTriggered', 'totalRaidsDefeated']) {
          if (ik in secVal && secVal[ik] !== undefined && secVal[ik] !== null && !isStrictSafeNonNegInt(secVal[ik])) {
            return { ok: false, reason: `raidDirector.${ik} 必须为安全非负整数` };
          }
        }
        if (isPlainObj(secVal.activeRaid)) {
          for (const ik of ['day', 'spawnedCount', 'remaining', 'kills']) {
            if (ik in secVal.activeRaid && secVal.activeRaid[ik] !== undefined && secVal.activeRaid[ik] !== null && !isStrictSafeNonNegInt(secVal.activeRaid[ik])) {
              return { ok: false, reason: `raidDirector.activeRaid.${ik} 必须为安全非负整数` };
            }
          }
        }
      } else if (secKey === 'megastructures') {
        if (Array.isArray(secVal.wrecks)) {
          const seenW = new Set();
          for (const w of secVal.wrecks) {
            if (!isPlainObj(w) || typeof w.id !== 'string' || !w.id || seenW.has(w.id)) {
              return { ok: false, reason: 'megastructures.wrecks 包含无效或重复 ID' };
            }
            seenW.add(w.id);
            if ('salvaged' in w && typeof w.salvaged !== 'boolean') {
              return { ok: false, reason: 'megastructures.wrecks[].salvaged 必须为布尔值' };
            }
          }
        }
        if ('pendingLaunches' in secVal && secVal.pendingLaunches !== undefined) {
          if (!Array.isArray(secVal.pendingLaunches) || secVal.pendingLaunches.length > 64) {
            return { ok: false, reason: 'megastructures.pendingLaunches 必须为数组' };
          }
          const seenL = new Set();
          for (const pl of secVal.pendingLaunches) {
            if (!isPlainObj(pl) || typeof pl.launchId !== 'string' || !pl.launchId || seenL.has(pl.launchId) || typeof pl.delivered !== 'boolean') {
              return { ok: false, reason: 'megastructures.pendingLaunches 条目无效或重复' };
            }
            seenL.add(pl.launchId);
          }
        }
      } else if (secKey === 'vehicles') {
        if (isPlainObj(secVal.orbitalShip)) {
          for (const bk of ['unlocked', 'hoveringContinent', 'starterBundleGranted']) {
            if (bk in secVal.orbitalShip && secVal.orbitalShip[bk] !== undefined && typeof secVal.orbitalShip[bk] !== 'boolean') {
              return { ok: false, reason: `vehicles.orbitalShip.${bk} 必须为布尔值` };
            }
          }
        }
      }
      if (typeof valFn === 'function') {
        const resV = valFn(secVal);
        if (resV === false || (resV && typeof resV === 'object' && resV.ok === false)) {
          return { ok: false, reason: `v3.0 存档段校验失败 (${secKey}): ${resV?.reason || resV?.error || '畸形字段'}` };
        }
        const canonicalSec = (resV && typeof resV === 'object')
          ? (resV.sanitized ?? resV.normalized ?? resV.data ?? resV.clean ?? null)
          : null;
        if (isPlainObj(canonicalSec)) {
          if (secKey === 'colony') {
            sanitizedV30[secKey] = {
              ...canonicalSec,
              disciples: isPlainObj(resV.disciples) ? resV.disciples : {},
            };
          } else {
            sanitizedV30[secKey] = canonicalSec;
          }
        }
      }
    }
    // P1-01 / P1-02：可选 starterCrates 段严格校验（支持旧档缺省/null，存在时严拒畸形字段与重复 ID 并保留清洗后规范数组）
    let sanitizedStarterCrates = undefined;
    if (raw.starterCrates !== undefined && raw.starterCrates !== null) {
      if (!Array.isArray(raw.starterCrates) || hasForbiddenKeysDeep(raw.starterCrates)) {
        return { ok: false, reason: '开局补给箱存档段格式无效 (starterCrates)' };
      }
      if (typeof Entities.validateStarterCratesPayload === 'function') {
        const scRes = Entities.validateStarterCratesPayload(raw.starterCrates);
        if (!scRes?.ok) {
          return { ok: false, reason: `开局补给箱存档段校验失败 (starterCrates): ${scRes?.error || '畸形字段'}` };
        }
        sanitizedStarterCrates = Array.isArray(scRes.data) ? scRes.data : [];
      } else {
        const seenCrateIds = new Set();
        for (const c of raw.starterCrates) {
          if (
            !isPlainObj(c) || typeof c.id !== 'string' || !c.id.trim() || seenCrateIds.has(c.id) ||
            !Number.isSafeInteger(c.tx) || !Number.isSafeInteger(c.ty) ||
            (c.opened !== undefined && typeof c.opened !== 'boolean')
          ) {
            return { ok: false, reason: '开局补给箱条目格式无效 (starterCrates)' };
          }
          seenCrateIds.add(c.id);
        }
        sanitizedStarterCrates = raw.starterCrates.slice(0, 16);
      }
    }
    // 严格校验全部进度与集合数组字段（存在且非数组直接拒绝整单）
    const STRICT_ARRAY_FIELDS = [
      'unlockedTechs', 'activePolicies', 'completedQuests', 'claimedQuests',
      'unlockedAreas', 'bondedCompanions', 'relics', 'achievements',
      'ownedEquip', 'unlockedSystems', 'favoriteRecipes', 'sectChronicle',
      'sectMasterworks', 'merchants', 'loadoutPresets', 'backpackSlots',
      'customBlueprints', 'logisticsDrones',
    ];
    for (const field of STRICT_ARRAY_FIELDS) {
      if (raw[field] !== undefined && !Array.isArray(raw[field])) {
        return { ok: false, reason: `存档集合字段格式无效 (${field} 必须为数组)` };
      }
    }
    const num = (v, fb, min = -Infinity, max = Infinity) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb;
    };
    const int = (v, fb, min = 0, max = 1e9) => Math.floor(num(v, fb, min, max));
    const str = (v, fb = '', maxLen = 120) => {
      if (typeof v !== 'string') return fb;
      return v.trim().slice(0, maxLen) || fb;
    };
    const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

    let candidate;
    try {
      candidate = JSON.parse(JSON.stringify(raw));
    } catch (_) {
      return { ok: false, reason: '存档包含不可序列化结构' };
    }

    // P1-01：将模块校验器返回的规范清洗对象落盘回写至 candidate，确保浏览器落盘/导入导出始终写入规范净态！
    for (const secKey of Object.keys(sanitizedV30)) {
      try {
        candidate[secKey] = JSON.parse(JSON.stringify(sanitizedV30[secKey]));
      } catch (_) {}
    }
    if (sanitizedStarterCrates !== undefined) {
      try {
        candidate.starterCrates = JSON.parse(JSON.stringify(sanitizedStarterCrates));
      } catch (_) {}
    }

    candidate.sectName = str(candidate.sectName, '太初天工宗', 24);
    candidate.year = int(candidate.year, 1, 1, 99999);
    candidate.day = int(candidate.day, 1, 1, 999999);
    candidate.seasonIdx = int(candidate.seasonIdx, 0, 0, 3);
    candidate.timeOfDay = num(candidate.timeOfDay, 8, 0, 24);
    candidate.era = int(candidate.era, 0, 0, 20);
    candidate.activeLayer = candidate.activeLayer === 'cavern' ? 'cavern' : 'surface';
    candidate.powerPriority = candidate.powerPriority === 'formation' ? 'formation' : 'industry';

    // 清洗主角核心数值防 NaN/Infinity 污染
    const p = candidate.player;
    p.name = str(p.name, '林玄机', 16);
    p.x = num(p.x, 44 * TILE_SIZE + 16, -1e6, 1e6);
    p.y = num(p.y, 44 * TILE_SIZE + 16, -1e6, 1e6);
    p.maxHp = num(p.maxHp, 100, 10, 1e7);
    p.hp = num(p.hp, p.maxHp, 1, p.maxHp);
    p.maxQi = num(p.maxQi, 100, 10, 1e7);
    p.qi = num(p.qi, p.maxQi, 0, p.maxQi);
    p.hunger = num(p.hunger, 100, 0, 100);
    p.sanity = num(p.sanity, 100, 0, 100);
    p.realm = int(p.realm, 0, 0, Math.max(0, REALMS.length - 1));
    p.cult = num(p.cult, 0, 0, 1e12);
    p.chargeTime = 0;
    p.chargeRatio = 0;
    p.swordFlight = Boolean(p.swordFlight && p.realm >= 4 && !p.downed && p.hp > 0);
    p.daoSkills = Array.isArray(p.daoSkills)
      ? Array.from(new Set(
          p.daoSkills
            .filter(id => typeof id === 'string' && id.trim().length > 0 && id.length <= 48)
            .map(id => id.trim())
        ))
      : [];
    if (isPlainObj(p.appearance)) {
      p.appearance = cloneSanitizedAppearance(p.appearance, p.name, typeof p.lineage === 'string' ? p.lineage : null);
      if (p.appearance?.gender) p.gender = p.appearance.gender;
    } else {
      delete p.appearance;
    }
    if (p.appearanceSeed !== undefined) {
      if (isStrictFiniteNum(p.appearanceSeed)) p.appearanceSeed = Math.floor(p.appearanceSeed);
      else delete p.appearanceSeed;
    }
    if (p.age !== undefined) {
      if (isStrictFiniteNum(p.age)) p.age = Math.max(16, Math.min(120, Math.round(p.age)));
      else delete p.age;
    }
    if (p.childhood !== undefined) {
      const ch = str(p.childhood, '', 24);
      if (ch) p.childhood = ch; else delete p.childhood;
    }
    if (p.childhoodId !== undefined) {
      const chId = str(p.childhoodId, '', 32);
      if (chId) p.childhoodId = chId; else delete p.childhoodId;
    }
    if (p.adulthood !== undefined) {
      const ad = str(p.adulthood, '', 24);
      if (ad) p.adulthood = ad; else delete p.adulthood;
    }
    if (p.adulthoodId !== undefined) {
      const adId = str(p.adulthoodId, '', 32);
      if (adId) p.adulthoodId = adId; else delete p.adulthoodId;
    }
    if (p.bio !== undefined) {
      const rawBio = typeof p.bio === 'string' ? p.bio : (isPlainObj(p.bio) && typeof p.bio.narrative === 'string' ? p.bio.narrative : '');
      const safeBio = str(rawBio, '', 300);
      if (safeBio) p.bio = safeBio; else delete p.bio;
    }
    if (p.facingDir !== undefined && !VALID_FACING_DIRS.has(p.facingDir)) {
      p.facingDir = 'south';
    }

    // 清洗库存（P1-01：允许有界有限小数 science 避免书院产出小数在存读档时归零，其余物资严格正整数，拒绝 true/"2"/1.5/[2]/NaN/负值）
    const cleanInv = {};
    if (candidate.inv && typeof candidate.inv === 'object' && !Array.isArray(candidate.inv)) {
      for (const [k, v] of Object.entries(candidate.inv)) {
        if (BAD_KEYS.has(k) || typeof k !== 'string' || k.length > 48) continue;
        if (k === 'science') {
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
            cleanInv[k] = Math.min(1e9, Math.round(v * 10000) / 10000);
          }
        } else if (typeof v === 'number' && Number.isInteger(v) && v > 0) {
          cleanInv[k] = Math.min(1e9, v);
        }
      }
    }
    candidate.inv = cleanInv;

    // 清洗编年史（上限 80 条，强制日期数字规范化）
    if (Array.isArray(candidate.sectChronicle)) {
      candidate.sectChronicle = candidate.sectChronicle
        .filter(e => e && typeof e === 'object')
        .slice(0, 80)
        .map(e => ({
          ...e,
          year: int(e.year, candidate.year, 1, 99999),
          day: int(e.day, candidate.day, 1, 999999),
          season: str(e.season, '', 16),
          tag: str(e.tag, '', 32),
          category: str(e.category, '', 32),
          icon: str(e.icon, '', 6),
          title: str(e.title, '', 64),
          text: str(e.text, '', 260),
          cause: str(e.cause, '', 48),
          outcome: str(e.outcome, '', 48),
          actors: Array.isArray(e.actors) ? e.actors.slice(0, 6).map(a => str(a, '', 24)).filter(Boolean) : [],
        }));
    } else {
      candidate.sectChronicle = [];
    }

    // 清洗署名传奇杰作（上限 36 件）
    if (Array.isArray(candidate.sectMasterworks)) {
      candidate.sectMasterworks = candidate.sectMasterworks
        .filter(mw => mw && typeof mw === 'object')
        .slice(0, 36)
        .map((mw, idx) => ({
          ...mw,
          id: str(mw.id, `mw_${idx + 1}`, 48),
          name: str(mw.name || mw.baseName, '宗门杰作', 64),
          baseName: str(mw.baseName, '宗门杰作', 48),
          icon: str(mw.icon, '纹', 6),
          itemId: typeof mw.itemId === 'string' && Object.hasOwn(ITEMS, mw.itemId) ? mw.itemId : '',
          year: int(mw.year, candidate.year, 1, 99999),
          day: int(mw.day, candidate.day, 1, 999999),
          friendshipAtCreation: int(mw.friendshipAtCreation, 60, 0, 100),
          story: str(mw.story, '', 300),
          effectDesc: str(mw.effectDesc, '', 140),
          creators: Array.isArray(mw.creators)
            ? mw.creators.slice(0, 4).filter(c => c && typeof c === 'object').map(c => ({
                id: c.id ?? '',
                name: str(c.name, '门人', 24),
                role: str(c.role, 'worker', 16),
                traitName: str(c.traitName, '门人', 24),
              }))
            : [],
        }));
    } else {
      candidate.sectMasterworks = [];
    }

    // 清洗自定义蓝图（统一复用 Blueprints.sanitizeCustomBlueprints，严守 UTF-8 ≤ 120,000 字节与 24×24/576 格硬限）
    if (typeof Blueprints.sanitizeCustomBlueprints === 'function') {
      candidate.customBlueprints = Blueprints.sanitizeCustomBlueprints(candidate.customBlueprints);
    } else {
      const cleanBps = [];
      const encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;
      const utf8Bytes = (s) => (encoder ? encoder.encode(s).length : unescape(encodeURIComponent(s)).length);
      if (Array.isArray(candidate.customBlueprints)) {
        let totalBytes = 2;
        for (const rawBp of candidate.customBlueprints.slice(0, 24)) {
          if (!rawBp || typeof rawBp !== 'object' || !Array.isArray(rawBp.items)) continue;
          const safeItems = [];
          const seen = new Set();
          let maxX = 0, maxY = 0;
          for (const it of rawBp.items.slice(0, 576)) {
            if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !Object.hasOwn(BUILDINGS, it.id)) continue;
            const bdef = BUILDINGS[it.id];
            if (!bdef || bdef.hostileOnly || bdef.unique) continue;
            const dx = int(it.dx, -1, 0, 23);
            const dy = int(it.dy, -1, 0, 23);
            if (dx < 0 || dy < 0) continue;
            const k = `${dx},${dy}`;
            if (seen.has(k)) continue;
            seen.add(k);
            if (dx > maxX) maxX = dx;
            if (dy > maxY) maxY = dy;
            safeItems.push({
              dx, dy, id: it.id,
              dir: (((int(it.dir, 1, -8, 8)) % 4) + 4) % 4,
              ...(it.id === 'assembler' ? { recipeIdx: int(it.recipeIdx, 0, 0, 32) } : {}),
            });
          }
          if (safeItems.length === 0) continue;
          const cost = typeof Blueprints.computeBlueprintCost === 'function'
            ? Blueprints.computeBlueprintCost(safeItems)
            : {};
          const bp = {
            id: str(rawBp.id, `bp_${cleanBps.length + 1}`, 48),
            name: str(rawBp.name, '自定义产线', 24),
            icon: str(rawBp.icon, '图', 4),
            width: Math.min(24, maxX + 1),
            height: Math.min(24, maxY + 1),
            rotation: (((int(rawBp.rotation, 0, -8, 8)) % 4) + 4) % 4,
            items: safeItems,
            totalCost: cost,
            createdAt: int(rawBp.createdAt, Date.now(), 0, 9e15),
          };
          const bLen = utf8Bytes(JSON.stringify(bp)) + (cleanBps.length > 0 ? 1 : 0);
          if (totalBytes + bLen > 120000) break;
          totalBytes += bLen;
          cleanBps.push(bp);
        }
      }
      candidate.customBlueprints = cleanBps;
    }

    // 清洗在途物流无人机（删除 64 条硬截断，完整保留 carryIndustrial 并统一委托 Factory.sanitizeLogisticsDrones）
    if (typeof Factory.sanitizeLogisticsDrones === 'function') {
      candidate.logisticsDrones = Factory.sanitizeLogisticsDrones(candidate.logisticsDrones);
    } else if (Array.isArray(candidate.logisticsDrones)) {
      candidate.logisticsDrones = candidate.logisticsDrones
        .filter(d => d && typeof d === 'object')
        .slice(0, 512)
        .map(d => ({
          hubKey: str(d.hubKey, '', 32),
          carryItem: typeof d.carryItem === 'string' && Object.hasOwn(ITEMS, d.carryItem) ? d.carryItem : null,
          carryCount: int(d.carryCount, 1, 0, 999),
          carryIndustrial: !!d.carryIndustrial,
          deliveryId: str(d.deliveryId, '', 64),
          x: num(d.x, p.x, -1e6, 1e6),
          y: num(d.y, p.y, -1e6, 1e6),
        }));
    } else {
      candidate.logisticsDrones = [];
    }

    if (Array.isArray(candidate._settledDroneDeliveries)) {
      candidate._settledDroneDeliveries = candidate._settledDroneDeliveries
        .filter(id => typeof id === 'string' && id.length > 0 && id.length <= 64)
        .slice(-256);
    } else {
      candidate._settledDroneDeliveries = [];
    }

    // 清洗门人列表（强校验 state/name/trait/jobs/memories 不变量，杜绝数字字段与缺省字段导致模拟/渲染崩毁）
    const NEUTRAL_DISCIPLE_TRAIT = { id: 'steady', name: '沉稳', desc: '心境平稳', hungerMult: 1 };
    const DISCIPLE_JOB_KEYS = ['farm', 'mine', 'research', 'build', 'repair', 'guard'];
    if (Array.isArray(candidate.disciples)) {
      candidate.disciples = candidate.disciples
        .filter(isPlainObj)
        .slice(0, 120)
        .map((d) => {
          const role = (d.role === 'soldier' || d.role === 'worker') ? d.role : 'worker';
          const isWorker = role === 'worker';
          const jobs = {
            farm: isWorker,
            mine: isWorker,
            research: isWorker,
            build: isWorker,
            repair: isWorker,
            guard: true,
          };
          if (isPlainObj(d.jobs)) {
            for (const jk of DISCIPLE_JOB_KEYS) {
              if (typeof d.jobs[jk] === 'boolean') jobs[jk] = d.jobs[jk];
            }
          }
          const trait = isPlainObj(d.trait)
            ? {
                ...d.trait,
                id: str(d.trait.id, NEUTRAL_DISCIPLE_TRAIT.id, 24),
                name: str(d.trait.name, NEUTRAL_DISCIPLE_TRAIT.name, 24),
                desc: str(d.trait.desc, NEUTRAL_DISCIPLE_TRAIT.desc, 64),
                hungerMult: (typeof d.trait.hungerMult === 'number' && Number.isFinite(d.trait.hungerMult))
                  ? Math.max(0.2, Math.min(3, d.trait.hungerMult))
                  : 1,
              }
            : { ...NEUTRAL_DISCIPLE_TRAIT };
          const maxHp = num(d.maxHp, 100, 1, 1e7);
          const cleanD = {
            ...d,
            role,
            name: str(d.name, '无名弟子', 24),
            state: str(d.state, '巡视中', 32),
            x: num(d.x, p.x, -1e6, 1e6),
            y: num(d.y, p.y, -1e6, 1e6),
            maxHp,
            hp: num(d.hp, maxHp, 0, maxHp),
            hunger: num(d.hunger, 80, 0, 100),
            mood: num(d.mood, 80, 0, 100),
            trait,
            jobs,
            memories: Array.isArray(d.memories) ? d.memories.filter(isPlainObj).slice(-8) : [],
          };
          if (cleanD.oathPartnerName !== undefined && cleanD.oathPartnerName !== null && typeof cleanD.oathPartnerName !== 'string') {
            cleanD.oathPartnerName = str(cleanD.oathPartnerName, '', 24);
          }
          if (d.age !== undefined) {
            if (isStrictFiniteNum(d.age)) {
              cleanD.age = Math.max(16, Math.min(120, Math.round(d.age)));
            } else {
              delete cleanD.age;
            }
          }
          if (d.childhood !== undefined) {
            const safeChildhood = str(d.childhood, '', 24);
            if (safeChildhood) cleanD.childhood = safeChildhood;
            else delete cleanD.childhood;
          }
          if (d.childhoodId !== undefined) {
            const safeChildhoodId = str(d.childhoodId, '', 32);
            if (safeChildhoodId) cleanD.childhoodId = safeChildhoodId;
            else delete cleanD.childhoodId;
          }
          if (d.adulthood !== undefined) {
            const safeAdulthood = str(d.adulthood, '', 24);
            if (safeAdulthood) cleanD.adulthood = safeAdulthood;
            else delete cleanD.adulthood;
          }
          if (d.adulthoodId !== undefined) {
            const safeAdulthoodId = str(d.adulthoodId, '', 32);
            if (safeAdulthoodId) cleanD.adulthoodId = safeAdulthoodId;
            else delete cleanD.adulthoodId;
          }
          if (d.bio !== undefined) {
            const rawBio = typeof d.bio === 'string' ? d.bio : (isPlainObj(d.bio) && typeof d.bio.narrative === 'string' ? d.bio.narrative : '');
            const safeBio = str(rawBio, '', 300);
            if (safeBio) cleanD.bio = safeBio;
            else delete cleanD.bio;
          }
          if (d.appearanceSeed !== undefined) {
            if (isStrictFiniteNum(d.appearanceSeed)) cleanD.appearanceSeed = Math.floor(d.appearanceSeed);
            else delete cleanD.appearanceSeed;
          }
          if (isPlainObj(d.appearance)) {
            cleanD.appearance = cloneSanitizedAppearance(d.appearance, cleanD.name, typeof d.lineage === 'string' ? d.lineage : null);
            if (cleanD.appearance?.gender) cleanD.gender = cleanD.appearance.gender;
          } else {
            delete cleanD.appearance;
          }
          if (d.facingDir !== undefined && !VALID_FACING_DIRS.has(d.facingDir)) {
            cleanD.facingDir = 'south';
          }
          return cleanD;
        });
    } else {
      candidate.disciples = [];
    }

    // 清洗山海灵兽列表（迁移 legacy species -> speciesId，严检注册表与有限坐标，补齐 homeX/homeY 并清除悬空坐骑）
    if (Array.isArray(candidate.beasts)) {
      const cleanBeasts = [];
      for (const b of candidate.beasts.slice(0, 80)) {
        if (!isPlainObj(b)) continue;
        const speciesId = typeof b.speciesId === 'string'
          ? b.speciesId
          : (typeof b.species === 'string' ? b.species : '');
        if (!speciesId || !Object.hasOwn(BEAST_SPECIES, speciesId)) continue;
        if (!isStrictFiniteNum(b.x) || !isStrictFiniteNum(b.y)) continue;
        const spDef = BEAST_SPECIES[speciesId];
        const maxHp = num(b.maxHp, spDef.hp || 100, 1, 1e7);
        cleanBeasts.push({
          ...b,
          speciesId,
          name: str(b.name, spDef.name || '灵兽', 24),
          x: b.x,
          y: b.y,
          homeX: isStrictFiniteNum(b.homeX) ? b.homeX : b.x,
          homeY: isStrictFiniteNum(b.homeY) ? b.homeY : b.y,
          tameProgress: num(b.tameProgress, 0, 0, 1e6),
          tameReq: num(b.tameReq, spDef.tameReq || 100, 1, 1e6),
          maxHp,
          hp: num(b.hp, maxHp, 0, maxHp),
        });
      }
      candidate.beasts = cleanBeasts;
    } else {
      candidate.beasts = [];
    }
    if (p.mountId !== undefined && p.mountId !== null) {
      const hasValidMount = candidate.beasts.some(b => b.id === p.mountId && b.tamed && b.hp > 0 &&
        BEAST_SPECIES[b.speciesId]?.rideable !== false);
      if (!hasValidMount) p.mountId = null;
    }

    // 清洗游商列表（过滤 null / 非纯对象 / 非有限坐标条目）
    if (Array.isArray(candidate.merchants)) {
      candidate.merchants = candidate.merchants
        .filter(m => isPlainObj(m) && isStrictFiniteNum(m.x) && isStrictFiniteNum(m.y))
        .slice(0, 16)
        .map(m => ({
          ...m,
          name: str(m.name, '青云游商', 32),
          homeX: isStrictFiniteNum(m.homeX) ? m.homeX : m.x,
          homeY: isStrictFiniteNum(m.homeY) ? m.homeY : m.y,
        }));
    } else {
      candidate.merchants = [];
    }

    // 清洗敌怪容器（过滤数组/非法 typeId 及畸形 investigateTarget/rallyTarget）
    if (isPlainObj(candidate.enemies)) {
      const cleanEnemyList = (arr) => {
        if (!Array.isArray(arr)) return [];
        const validPt = (pt, withTimer = false) => {
          if (!isPlainObj(pt) || !isStrictFiniteNum(pt.x) || !isStrictFiniteNum(pt.y)) return null;
          return withTimer
            ? { x: pt.x, y: pt.y, timer: isStrictNonNegNum(pt.timer) ? pt.timer : 0 }
            : { x: pt.x, y: pt.y };
        };
        const out = [];
        for (const e of arr.slice(0, 400)) {
          if (!isPlainObj(e)) continue;
          if (typeof e.typeId !== 'string' || !e.typeId.trim()) continue;
          if (!isStrictFiniteNum(e.x) || !isStrictFiniteNum(e.y)) continue;
          if (!isStrictFiniteNum(e.hp) || e.hp <= 0) continue;
          const cleanE = {
            ...e,
            typeId: e.typeId.trim().slice(0, 64),
            investigateTarget: validPt(e.investigateTarget, true),
            rallyTarget: validPt(e.rallyTarget, false),
          };
          if (isPlainObj(e.aiState)) {
            cleanE.aiState = {
              ...e.aiState,
              investigateTarget: validPt(e.aiState.investigateTarget, true),
              rallyTarget: validPt(e.aiState.rallyTarget, false),
            };
          }
          out.push(cleanE);
        }
        return out;
      };
      candidate.enemies = {
        ...candidate.enemies,
        surface: cleanEnemyList(candidate.enemies.surface),
        cavern: cleanEnemyList(candidate.enemies.cavern),
      };
    }

    // 清洗青云灵市物价倍率（严拒 marketMults: 4 等非法类型，缺省与异常项归 1 并钳至 0.7..1.5）
    const rawMarket = isPlainObj(candidate.marketMults) ? candidate.marketMults : null;
    const cleanMarket = {};
    for (const itemId of Object.keys(ITEMS)) {
      const mv = rawMarket ? rawMarket[itemId] : undefined;
      cleanMarket[itemId] = (typeof mv === 'number' && Number.isFinite(mv))
        ? +Math.max(0.7, Math.min(1.5, mv)).toFixed(2)
        : 1;
    }
    candidate.marketMults = cleanMarket;

    // 清洗每日高价商行悬赏订单（过滤 null / 未知物品 / 非正整数数量 / 非有限奖励）
    if (candidate.dailyCommissions !== undefined && candidate.dailyCommissions !== null) {
      const rawOrders = Array.isArray(candidate.dailyCommissions)
        ? candidate.dailyCommissions
        : (isPlainObj(candidate.dailyCommissions) && Array.isArray(candidate.dailyCommissions.orders)
            ? candidate.dailyCommissions.orders
            : null);
      const commDay = isPlainObj(candidate.dailyCommissions)
        ? int(candidate.dailyCommissions.day, candidate.day, 1, 999999)
        : candidate.day;
      const cleanOrders = [];
      if (Array.isArray(rawOrders)) {
        for (const o of rawOrders.slice(0, 12)) {
          if (!isPlainObj(o)) continue;
          if (typeof o.id !== 'string' || !o.id.trim() || o.id.length > 64) continue;
          if (typeof o.itemId !== 'string' || !Object.hasOwn(ITEMS, o.itemId)) continue;
          const rawQty = o.qty ?? o.amount;
          if (typeof rawQty !== 'number' || !Number.isSafeInteger(rawQty) || rawQty < 1 || rawQty > 1e6) continue;
          const def = ITEMS[o.itemId];
          const parseReward = (a, b, fb) => {
            const v = a !== undefined ? a : b;
            if (v === undefined || v === null) return fb;
            if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return null;
            return Math.min(1e9, Math.round(v));
          };
          const rewardCredits = parseReward(o.rewardCredits, o.credits, Math.max(25, Math.round((def.price || 10) * rawQty * 1.65)));
          const rewardScience = parseReward(o.rewardScience, o.science, 12);
          const rewardReputation = parseReward(o.rewardReputation, o.rewardRep, 6);
          if (rewardCredits === null || rewardScience === null || rewardReputation === null) continue;
          const rawPrem = o.premiumMult ?? o.mult;
          const premiumMult = (typeof rawPrem === 'number' && Number.isFinite(rawPrem) && rawPrem >= 1 && rawPrem <= 5)
            ? +rawPrem.toFixed(2)
            : 1.65;
          const completed = Boolean(o.completed === true || o.done === true);
          cleanOrders.push({
            ...o,
            id: o.id.trim(),
            day: commDay,
            itemId: o.itemId,
            itemName: str(o.itemName, def.name, 48),
            icon: str(o.icon, def.icon || '物', 8),
            qty: rawQty,
            premiumMult,
            rewardCredits,
            rewardScience,
            rewardReputation,
            completed,
            done: completed,
          });
        }
      }
      candidate.dailyCommissions = cleanOrders.length > 0 ? { day: commDay, orders: cleanOrders } : null;
    }

    // 清洗诸天星域容器（严格校验每层节点数组，并将 maxScale 收敛为与真实已解锁层一致的非负安全整数）
    if (candidate.cosmos !== undefined && candidate.cosmos !== null) {
      candidate.cosmos = sanitizeCosmicState(candidate.cosmos, { strictUnlockedLayers: true });
    } else {
      candidate.cosmos = null;
    }

    if (Array.isArray(candidate.settlements)) {
      candidate.settlements = candidate.settlements
        .filter(isPlainObj)
        .slice(0, 32)
        .map(s => {
          const gVal = Number(s.garrison);
          return {
            ...s,
            garrison: (Number.isFinite(gVal) && gVal >= 0) ? Math.min(1e7, Math.round(gVal)) : 16,
          };
        });
    }

    // P0-01 干跑水合预检（完全隔离沙盒，零污染活态与主备档）：确保任何能通过校验的存档 100% 不会在真实水合时抛错
    const dryRes = this._dryRunHydrateSaveSections(candidate);
    if (!dryRes.ok) {
      return { ok: false, reason: `子系统水合预检未通过：${dryRes.reason}` };
    }

    return { ok: true, data: candidate };
  }

  _dryRunHydrateSaveSections(candidate) {
    try {
      const sandbox = {
        day: candidate?.day || 1,
        year: candidate?.year || 1,
        seasonIdx: candidate?.seasonIdx || 0,
        _sessionGen: 1,
        worlds: { surface: { passes: {}, width: 0, height: 0, tiles: [] } },
        disciples: [],
        enemies: { surface: [], cavern: [], siege: [] },
        stats: {},
        inv: {},
      };
      if (candidate?.ecology !== undefined && candidate?.ecology !== null) {
        if (typeof Ecology.validateEcologyPayload === 'function') {
          const ecoChk = Ecology.validateEcologyPayload(candidate.ecology);
          if (ecoChk === false || (ecoChk && typeof ecoChk === 'object' && ecoChk.ok === false)) {
            return { ok: false, reason: ecoChk?.reason || 'ecology 校验失败' };
          }
        }
        if (typeof Ecology.hydrateEcology === 'function') {
          Ecology.hydrateEcology(sandbox, JSON.parse(JSON.stringify(candidate.ecology)));
        }
      }
      const trPayload = candidate?.traditions !== undefined ? candidate.traditions : candidate?.sectTraditions;
      if (trPayload !== undefined && trPayload !== null && typeof Traditions.hydrateTraditions === 'function') {
        Traditions.hydrateTraditions(sandbox, JSON.parse(JSON.stringify(trPayload)));
      }
      if (candidate?.passSiege !== undefined && candidate?.passSiege !== null && typeof PassSiege.hydratePassSiege === 'function') {
        PassSiege.hydratePassSiege(sandbox, JSON.parse(JSON.stringify(candidate.passSiege)));
      }
      if (candidate?.megastructures !== undefined && candidate?.megastructures !== null && typeof Megastructures.hydrateMegastructures === 'function') {
        Megastructures.hydrateMegastructures(sandbox, JSON.parse(JSON.stringify(candidate.megastructures)));
      }
      if (candidate?.orbitalDescent !== undefined && candidate?.orbitalDescent !== null && typeof OrbitalDescent.hydrateOrbitalDescent === 'function') {
        const odRes = OrbitalDescent.hydrateOrbitalDescent(sandbox, JSON.parse(JSON.stringify(candidate.orbitalDescent)));
        if (odRes && odRes.ok === false) {
          return { ok: false, reason: odRes.error || 'orbitalDescent 水合预检失败' };
        }
      }
      if (candidate?.raidDirector !== undefined && candidate?.raidDirector !== null && typeof RaidDirector.hydrateRaidDirector === 'function') {
        RaidDirector.hydrateRaidDirector(sandbox, JSON.parse(JSON.stringify(candidate.raidDirector)));
      }
      if (candidate?.anatomy !== undefined && candidate?.anatomy !== null && typeof Anatomy.hydrateAnatomy === 'function') {
        Anatomy.hydrateAnatomy(sandbox, JSON.parse(JSON.stringify(candidate.anatomy)));
      }
      if (candidate?.scavengeMod !== undefined && candidate?.scavengeMod !== null && typeof ScavengeMod.hydrateScavengeMod === 'function') {
        ScavengeMod.hydrateScavengeMod(sandbox, JSON.parse(JSON.stringify(candidate.scavengeMod)));
      }
      if (candidate?.vehicles !== undefined && candidate?.vehicles !== null && typeof Vehicles.hydrateVehicles === 'function') {
        Vehicles.hydrateVehicles(sandbox, JSON.parse(JSON.stringify(candidate.vehicles)));
      }
      if (candidate?.expeditions !== undefined && candidate?.expeditions !== null && typeof Expeditions.hydrateExpedition === 'function') {
        const expRes = Expeditions.hydrateExpedition(sandbox, JSON.parse(JSON.stringify(candidate.expeditions)));
        if (expRes && expRes.ok === false) {
          return { ok: false, reason: expRes.error || expRes.reason || 'expeditions 水合预检失败' };
        }
      }
      if (candidate?.farmEconomy !== undefined && candidate?.farmEconomy !== null && typeof FarmEconomy.hydrateEconomyState === 'function') {
        FarmEconomy.hydrateEconomyState(sandbox, JSON.parse(JSON.stringify(candidate.farmEconomy)));
      }
      if (candidate?.farming !== undefined && candidate?.farming !== null && typeof Farming.hydrateFarmState === 'function') {
        const farmSandbox = { day: sandbox.day, weather: candidate.weather || WEATHERS[0] };
        Farming.hydrateFarmState(farmSandbox, JSON.parse(JSON.stringify(candidate.farming)));
      }
      if (candidate?.colony !== undefined && candidate?.colony !== null && typeof ColonyZones.hydrateColonyState === 'function') {
        ColonyZones.hydrateColonyState(sandbox, JSON.parse(JSON.stringify(candidate.colony)));
      }
      if (candidate?.sandboxFusion !== undefined && candidate?.sandboxFusion !== null && typeof SandboxFusion.hydrateSandboxFusion === 'function') {
        SandboxFusion.hydrateSandboxFusion(sandbox, JSON.parse(JSON.stringify(candidate.sandboxFusion)));
      }
      if (candidate?.realmPowers !== undefined && candidate?.realmPowers !== null && typeof RealmPowers.validateState === 'function') {
        const rpRes = RealmPowers.validateState(candidate.realmPowers);
        if (rpRes && rpRes.ok === false) {
          return { ok: false, reason: rpRes.error || rpRes.reason || 'realmPowers 校验失败' };
        }
      }
      if (candidate?.pendingLetters !== undefined && candidate?.pendingLetters !== null && typeof Strategy.validatePendingLetters === 'function') {
        const plRes = Strategy.validatePendingLetters(candidate.pendingLetters);
        if (plRes && plRes.ok === false) {
          return { ok: false, reason: plRes.error || plRes.reason || 'pendingLetters 校验失败' };
        }
      }
      if (candidate?.starterCrates !== undefined && candidate?.starterCrates !== null && typeof Entities.hydrateStarterCrates === 'function') {
        Entities.hydrateStarterCrates(sandbox, JSON.parse(JSON.stringify(candidate.starterCrates)));
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err?.message || '水合异常' };
    }
  }

  _captureRuntimeRollbackSnapshot() {
    const SKIP_KEYS = new Set([
      'canvas', 'gpuCanvas', 'minimapCanvas', 'sprites', 'audio', 'renderer', 'oracle', 'ui', 'colonyHud', 'tacticalBar',
      'events', 'keys', '_heldPhysicalKeys', 'keybinds', '_physicalToCanonical', '_managedCanonicalSet', 'mouse', '_saving', '_pendingSave', '_pendingSavesBySlot',
      '_inFlightSaveAborts', '_saveSessionId', '_sessionGen', '_loadRequestSeq',
      '_isStaticHost', '_slotCommittedSession', '_terrainOps', 'emitSoundWave', 'notifyTileMutation', 'multiplayer', 'openPrologueReplay',
      '_loadingSave', '_loadingSaveDepth', '_onEnemyDamagedForCoop', '_qHoldState',
      '_onPlayerDownedForCoop', '_onPlayerRevivedForCoop',
      'onCoopVehicleGunnerJoin', 'onCoopVehicleGunnerLeave', 'onCoopVehicleGunnerFire', 'onCoopRiftInvite',
      '_slotOpGen', '_lastSaveTsMs', '_lastSaveRev', '_pendingA11yCommitRef',
      '_gpuInitDone', '_gpuInitPromise', '_perfTelemetry', '_leftChargeArmed', '_lastToolHintAt', '_lastLoopGuardLogAt',
      '_loopErrorState', '_autosaveSuspended', '_loopRecoveryEl',
      '_devTimeScale', '_devStepFrames', '_devOverlays', '_devOneHitKill', '_devInfiniteQiAmmo',
      '_devFreeBuild', '_devAltTeleport', '_devBrush', '_devBrushDragging', '_devBrushLastTileKey',
    ]);
    const worldPassMeta = {};
    const surfPasses = this.worlds?.surface?.passes;
    if (surfPasses && typeof surfPasses === 'object') {
      for (const [pid, pObj] of Object.entries(surfPasses)) {
        if (pObj && typeof pObj === 'object') {
          worldPassMeta[pid] = {
            customName: pObj.customName,
            namedFor: pObj.namedFor,
            name: pObj.name,
          };
        }
      }
    }
    const props = {};
    for (const key of Object.keys(this)) {
      if (SKIP_KEYS.has(key)) continue;
      const val = this[key];
      if (key === 'worlds' && val && typeof val === 'object') {
        props[key] = { ...val };
      } else if (key === 'enemies' && val && typeof val === 'object') {
        props[key] = Object.fromEntries(Object.entries(val).map(([layer, list]) =>
          [layer, Array.isArray(list) ? [...list] : list]));
      } else if (val instanceof Set) {
        props[key] = new Set(val);
      } else if (Array.isArray(val)) {
        props[key] = [...val];
      } else if (val && typeof val === 'object' && (
        key === 'player' || key === 'inv' || key === 'stats' || key === 'camera' ||
        key === 'preSiegePos' || key === 'surfacePos' || key === 'power' ||
        key === 'allyDebts' || key === '_allyDeployedWaves' || key === 'bossesDefeated' ||
        key === 'factionUpgrades' || key === 'equipAffixes' || key === 'festivalClaimed' ||
        key === 'festivalWishClaimed' || key === 'bestiaryKills' || key === 'tutorialProgress' ||
        key === 'ngPlus' || key === 'bloodMoonWave' || key === 'marketMults' || key === 'a11y'
      )) {
        try { props[key] = JSON.parse(JSON.stringify(val)); } catch (_) { props[key] = { ...val }; }
      } else if (val && typeof val === 'object' && (
        key === 'sectFormation' || key === 'sectKinship' || key === 'factionMatrix' ||
        key === 'factoryAnalytics' || key === 'cosmos' ||
        key === 'ecology' || key === 'passSiege' || key === 'sectTraditions' ||
        key === 'megastructures' || key === 'orbitalDescent' || key === 'raidDirector' ||
        key === 'anatomy' || key === 'scavengeMod' || key === 'vehicles' || key === 'expeditions' || key === 'comboStreak' || key === 'realmPowers' || key === 'pendingLetters' ||
        key === 'farm' || key === 'farmEconomy' || key === 'colony'
      )) {
        try { props[key] = JSON.parse(JSON.stringify(val)); } catch (_) { props[key] = val; }
      } else {
        props[key] = val;
      }
    }
    const domHidden = {};
    const domIds = [
      'titleOverlay', 'topLeftHud', 'topRightHud', 'vitalBars', 'bottomHud',
      'siegeRibbon', 'cavernRibbon', 'fishingMiniWidget', 'caravanBanner', 'festivalBanner',
      'orbitalDescentRibbon', 'raidDirectorRibbon', 'riftWaveRibbon', 'downedBanner',
      'riftBlessingOverlay', 'radialWheelOverlay', 'edictQuickbar', 'vehicleHudBar',
    ];
    if (typeof document !== 'undefined') {
      for (const id of domIds) {
        const el = document.getElementById(id);
        if (el) domHidden[id] = el.classList.contains('hidden');
      }
    }
    let prevA11yRaw = null;
    try { prevA11yRaw = localStorage.getItem('lingshu_a11y'); } catch (_) {}
    return {
      props,
      bodyClassName: typeof document !== 'undefined' ? document.body.className : '',
      docElFontScale: typeof document !== 'undefined' ? document.documentElement?.dataset?.fontScale : undefined,
      docElFontSize: typeof document !== 'undefined' ? (document.documentElement?.style?.fontSize ?? '') : '',
      prevA11yRaw,
      didCommitA11yStorage: false,
      domHidden,
      worldPassMeta,
      uiLogBuffer: Array.isArray(this.ui?._logBuffer) ? [...this.ui._logBuffer] : [],
      uiDiscipleReplies: this.ui?.discipleReplies ? { ...this.ui.discipleReplies } : {},
    };
  }

  _restoreRuntimeRollbackSnapshot(snap) {
    if (!snap || !snap.props) return;
    const SKIP_KEYS = new Set([
      'canvas', 'gpuCanvas', 'minimapCanvas', 'sprites', 'audio', 'renderer', 'oracle', 'ui', 'colonyHud', 'tacticalBar',
      'events', 'keys', '_heldPhysicalKeys', 'keybinds', '_physicalToCanonical', '_managedCanonicalSet', 'mouse', '_saving', '_pendingSave', '_pendingSavesBySlot',
      '_inFlightSaveAborts', '_saveSessionId', '_sessionGen', '_loadRequestSeq',
      '_isStaticHost', '_slotCommittedSession', '_terrainOps', 'emitSoundWave', 'notifyTileMutation', 'multiplayer', 'openPrologueReplay',
      '_loadingSave', '_loadingSaveDepth', '_onEnemyDamagedForCoop', '_qHoldState',
      '_onPlayerDownedForCoop', '_onPlayerRevivedForCoop',
      'onCoopVehicleGunnerJoin', 'onCoopVehicleGunnerLeave', 'onCoopVehicleGunnerFire', 'onCoopRiftInvite',
      '_slotOpGen', '_lastSaveTsMs', '_lastSaveRev', '_pendingA11yCommitRef',
      '_gpuInitDone', '_gpuInitPromise', '_perfTelemetry', '_leftChargeArmed', '_lastToolHintAt', '_lastLoopGuardLogAt',
      '_loopErrorState', '_autosaveSuspended', '_loopRecoveryEl',
      '_devTimeScale', '_devStepFrames', '_devOverlays', '_devOneHitKill', '_devInfiniteQiAmmo',
      '_devFreeBuild', '_devAltTeleport', '_devBrush', '_devBrushDragging', '_devBrushLastTileKey',
    ]);
    // 清理失败期间可能挂载到 this 上的多余临时键
    for (const key of Object.keys(this)) {
      if (SKIP_KEYS.has(key)) continue;
      if (!Object.hasOwn(snap.props, key)) delete this[key];
    }
    for (const [key, val] of Object.entries(snap.props)) {
      this[key] = val;
    }
    // 恢复表世界四关自定义铭牌字段，彻底杜绝失败读档清空原世界关隘铭刻名
    if (snap.worldPassMeta && this.worlds?.surface?.passes && typeof this.worlds.surface.passes === 'object') {
      for (const [pid, meta] of Object.entries(snap.worldPassMeta)) {
        const pObj = this.worlds.surface.passes[pid];
        if (!pObj || typeof pObj !== 'object' || !meta) continue;
        if (meta.customName === undefined) delete pObj.customName;
        else pObj.customName = meta.customName;
        if (meta.namedFor === undefined) delete pObj.namedFor;
        else pObj.namedFor = meta.namedFor;
        if (meta.name === undefined) delete pObj.name;
        else pObj.name = meta.name;
      }
    }
    if (this.ui) {
      this.ui._logBuffer = Array.isArray(snap.uiLogBuffer) ? [...snap.uiLogBuffer] : [];
      this.ui.discipleReplies = snap.uiDiscipleReplies ? { ...snap.uiDiscipleReplies } : {};
    }
    // P0-14：仅当 _applySaveData 确实执行过 lingshu_a11y 写盘时才回滚 localStorage，确保所有失败回滚路径对 lingshu_a11y 写盘调用严格为 0 次！
    if (snap.didCommitA11yStorage === true) {
      try {
        if (typeof snap.prevA11yRaw === 'string') {
          localStorage.setItem('lingshu_a11y', snap.prevA11yRaw);
        } else {
          localStorage.removeItem('lingshu_a11y');
        }
      } catch (_) {}
    }
    if (typeof document !== 'undefined') {
      document.body.className = snap.bodyClassName || '';
      if (document.documentElement) {
        if (snap.docElFontScale === undefined) delete document.documentElement.dataset.fontScale;
        else document.documentElement.dataset.fontScale = snap.docElFontScale;
        document.documentElement.style.fontSize = snap.docElFontSize ?? '';
      }
      for (const [id, isHidden] of Object.entries(snap.domHidden || {})) {
        document.getElementById(id)?.classList.toggle('hidden', !!isHidden);
      }
    }
    if (this.running) {
      try { this.ui?.updateHud?.(); } catch (_) {}
    }
  }

  importSaveJson(jsonText) {
    try {
      const parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
      const check = this._validateAndSanitizeSaveData(parsed);
      if (!check.ok) {
        this.toast(`存档校验未通过（已保留当前进度）：${check.reason}`, 'warn');
        return false;
      }
      // 完整运行态事务快照：即使处于攻城/秘境/太空战且异常发生在 showGameHud() / applyA11ySettings() / toast() 晚期，仍 100% 完整回滚原图层与活态，且对 lingshu_a11y 严格零写盘！
      const rollbackSnap = this._captureRuntimeRollbackSnapshot();
      const isolatedCandidate = JSON.parse(JSON.stringify(check.data));
      this._pendingA11yCommitRef = rollbackSnap;
      // P0-01：导入替换当前世界前先切断并作废旧联机房间，杜绝远端残留消息污染导入单人档！
      try { Multiplayer.leaveRoom?.(this, { silent: true }); } catch (_) {}
      try {
        this._applySaveData(isolatedCandidate, '导入存档');
      } catch (applyErr) {
        console.error('[LingShu ImportSave Rollback]', applyErr);
        if (rollbackSnap) {
          try { this._restoreRuntimeRollbackSnapshot(rollbackSnap); } catch (rbErr) { console.error('[LingShu Rollback Error]', rbErr); }
        }
        try { this.toast(`导入存档应用失败（已完整保留当前状态）：${applyErr?.message || '数据不兼容'}`, 'warn'); } catch (_) {}
        return false;
      } finally {
        this._pendingA11yCommitRef = null;
      }
      // 仅在校验与水合均成功后，推进 autosave 槽会话围栏（清除旧会话排队与在途请求）并从最新活态重新生成纯净存档写入自动存档
      this._advanceSaveSession('autosave');
      try {
        const cleanPostHydrate = this.buildSavePayload();
        localStorage.setItem('lingshu_save_autosave', JSON.stringify(cleanPostHydrate));
      } catch (_) {}
      return true;
    } catch (err) {
      try { this.toast(`解析存档 JSON 失败（原档未受影响）：${err?.message || '文件损坏'}`, 'warn'); } catch (_) {}
      return false;
    }
  }

  _writeLocalSaveMonotonic(slot, serialized, { allowConflictStore = true } = {}) {
    const primaryKey = `lingshu_save_${slot}`;
    let incomingParsed = null;
    try {
      incomingParsed = JSON.parse(serialized);
    } catch (_) {
      return { status: 'invalid', savedLocal: false };
    }
    const incMeta = (incomingParsed && typeof incomingParsed === 'object' && incomingParsed.meta && typeof incomingParsed.meta === 'object')
      ? incomingParsed.meta
      : null;
    const incStamp = this.parseSaveOrderStamp(incomingParsed);
    // P0-02 / P1-05：严拒非法时间戳、小数 savedAtMs、小数或越界 saveRev 进入本地主档或轮换污染 _backup
    if (incStamp.invalidTs) {
      return { status: 'invalid', reason: 'invalid_timestamp', savedLocal: false };
    }
    if (incMeta && incMeta.saveRev !== undefined && incMeta.saveRev !== null && !incStamp.hasRev) {
      return { status: 'invalid', reason: 'invalid_save_rev', savedLocal: false };
    }
    const prevRaw = localStorage.getItem(primaryKey);
    if (prevRaw) {
      let prevParsed = null;
      let prevValid = false;
      try {
        prevParsed = JSON.parse(prevRaw);
        prevValid = this._validateAndSanitizeSaveData(prevParsed).ok;
      } catch (_) {}
      if (prevValid && prevParsed) {
        const prevStamp = this.parseSaveOrderStamp(prevParsed);
        const prevHasOrder = this._hasSaveOrderMeta(prevStamp);
        const incHasOrder = this._hasSaveOrderMeta(incStamp);
        if (prevHasOrder && !incHasOrder) {
          return { status: 'stale', reason: 'missing_order_metadata', savedLocal: false };
        }
        const cmp = this._compareSaveOrder(incomingParsed, prevParsed);
        if (cmp < 0) {
          return { status: 'stale', reason: 'stale_save_rejected', savedLocal: false };
        }
        if (cmp === 0 && prevHasOrder) {
          if (this._canonicalJson(incomingParsed) === this._canonicalJson(prevParsed)) {
            return { status: 'idempotent', savedLocal: true };
          }
          if (allowConflictStore) {
            try { localStorage.setItem(`lingshu_save_conflict_${slot}`, serialized); } catch (_) {}
          }
          return { status: 'conflict', reason: 'equal_stamp_conflict', savedLocal: false };
        }
        // 严格更新：仅当旧主档合法且内容确有变化时才轮转至 _backup，保护离线备份多样性
        if (prevRaw !== serialized) {
          try { localStorage.setItem(`${primaryKey}_backup`, prevRaw); } catch (_) {}
        }
      }
    }
    localStorage.setItem(primaryKey, serialized);
    this._bumpSlotOpGen(slot);
    return { status: 'committed', savedLocal: true };
  }

  async saveGame(slot = 'autosave', opts = {}) {
    const hasFrozenJson = !!(opts && typeof opts._frozenJson === 'string');
    const hasFrozenPayload = !!(opts && opts._frozenPayload && typeof opts._frozenPayload === 'object');
    const hasFrozen = hasFrozenJson || hasFrozenPayload;
    if (!this.running && !hasFrozen) return { ok: false, reason: 'not_running', slot };
    if (!hasFrozen && this._autosaveSuspended && opts?.auto) {
      return { ok: false, skipped: 'loop_error_suspended', reason: 'loop_error_suspended', slot };
    }
    // P0-01 / P1-17 / v3.5：联机隔离世界（含客机晋升新房主期间 _coopSaveIsolated）严禁覆写单人 autosave / autosave_backup！
    const isGuestCoopIsolated = !!(this._coopSaveIsolated || this._isCoopIsolatedWorld || this._inCoopIsolatedWorld || (this.multiplayer?.connected && !this.multiplayer?.isHost));
    if (!hasFrozen && isGuestCoopIsolated) {
      if (opts?.auto || slot === 'autosave' || slot === 'autosave_backup') {
        if (!opts?.auto && !opts?.silent) {
          this.toast('[存档保护] 当前处于联机隔离世界，已阻止覆盖你的单人自动存档（autosave）！', 'warn');
        }
        return { ok: false, skipped: 'coop_guest_isolated', blocked: 'coop_guest_isolated', reason: 'coop_guest_isolated', slot };
      }
    }
    if (!this._pendingSavesBySlot) this._pendingSavesBySlot = new Map();
    if (!this._inFlightSaveAborts) this._inFlightSaveAborts = new Map();
    if (!this._slotCommittedSession) this._slotCommittedSession = Object.create(null);
    if (!this._slotOpGen) this._slotOpGen = Object.create(null);

    const saveSessionId = (opts && Number.isFinite(Number(opts._sessionId)))
      ? Number(opts._sessionId)
      : (this._saveSessionId || 1);
    // NEW-P1-01：捕获发起保存时的世界会话代次，严禁旧世界的延迟保存回包篡改新世界/新局的 activeSaveSlot！
    const saveSessionGen = (opts && Number.isSafeInteger(opts._sessionGen))
      ? opts._sessionGen
      : (this._sessionGen || 1);
    const expectedOpGen = (opts && Number.isInteger(opts._expectedOpGen)) ? opts._expectedOpGen : null;
    const isGenMismatch = () => expectedOpGen !== null && (this._slotOpGen[slot] || 0) !== expectedOpGen;
    const isStale = () => saveSessionId < (this._slotCommittedSession[slot] || 0) || isGenMismatch();
    if (isStale()) return { ok: false, stale: true, slot };

    // P0-13：单一不可变 JSON 字节流，仅在开写/入队时序列化一次，严禁后续对活态对象二次 JSON.stringify！
    const serialized = hasFrozenJson
      ? opts._frozenJson
      : JSON.stringify(hasFrozenPayload ? opts._frozenPayload : this.buildSavePayload());

    if (this._saving) {
      // 按槽位独立排队（Slot B 绝不覆盖待刷盘的 Slot A），同时挂载 deferred Promise 确保 await saveGame 必待真正落盘后再 resolve！
      if (isStale()) return { ok: false, stale: true, slot };
      const prevQueued = this._pendingSavesBySlot.get(slot);
      if (prevQueued) {
        try { prevQueued.resolve?.({ ok: false, superseded: true, slot }); } catch (_) {}
      }
      let resolveQueued = null;
      const queuedPromise = new Promise((resolve) => {
        resolveQueued = resolve;
      });
      const entry = {
        slot,
        opts: { ...(opts || {}), _sessionGen: saveSessionGen },
        payloadJson: serialized,
        sessionId: saveSessionId,
        resolve: resolveQueued,
        promise: queuedPromise,
      };
      this._pendingSavesBySlot.set(slot, entry);
      this._pendingSave = entry;
      return queuedPromise;
    }
    this._saving = true;
    try {
      if (isStale()) return { ok: false, stale: true, slot };
      let savedLocal = false;
      let steamSynced = false;
      let serverSaved = false;
      let staleRejected = false;
      // C2：浏览器本地存储同样严守单调排序、同戳幂等与冲突保全（拒绝旧档/同戳异体覆写主档与破坏 _backup！）
      let localRes = { status: 'error', savedLocal: false };
      try {
        if (isStale()) return { ok: false, stale: true, slot };
        localRes = this._writeLocalSaveMonotonic(slot, serialized);
        if (localRes.status === 'stale' || localRes.status === 'conflict') {
          staleRejected = true;
          if (localRes.status === 'conflict' && !opts.silent && saveSessionId === this._saveSessionId) {
            this.toast(`[存档提示] 检测到同时间戳存档分歧，已保留原主档并将另一份副本保全至冲突槽 (lingshu_save_conflict_${slot})！`, 'warn');
          }
          return { ok: false, stale: true, reason: localRes.reason || localRes.status, slot };
        }
        if (localRes.savedLocal) {
          this._slotCommittedSession[slot] = Math.max(this._slotCommittedSession[slot] || 0, saveSessionId);
          savedLocal = true;
        }
      } catch (_) {}

      // 若本步是带 expectedOpGen 的修复回写且刚才 _writeLocalSaveMonotonic 推进了本地代次，则同步放行后续远端追平
      const postLocalStale = () => saveSessionId < (this._slotCommittedSession[slot] || 0) || (
        expectedOpGen !== null && (this._slotOpGen[slot] || 0) !== (localRes.status === 'committed' ? expectedOpGen + 1 : expectedOpGen)
      );
      if (postLocalStale()) return { ok: false, stale: true, slot };

      // C1：进入 fetch 传输兜底 try/catch 前先构造并校验 new Request('/api/save', fetchOpts)；非法 Header/构造期 TypeError 绝不触发 steam.cloudWrite 兜底！
      let networkTransportError = false;
      let res = null;
      let fetchOpts = null;
      let requestValidated = false;
      const abortCtrl = typeof AbortController === 'function' ? new AbortController() : null;
      if (abortCtrl) {
        let aborts = this._inFlightSaveAborts.get(slot);
        if (!aborts) {
          aborts = new Set();
          this._inFlightSaveAborts.set(slot, aborts);
        }
        aborts.add(abortCtrl);
      }
      try {
        fetchOpts = {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Player-Id': this.getPlayerId(),
          },
          body: `{"slot":${JSON.stringify(slot)},"data":${serialized}}`,
          ...(abortCtrl ? { signal: abortCtrl.signal } : {}),
        };
        if (typeof Request === 'function') {
          new Request('/api/save', fetchOpts);
        }
        requestValidated = true;
      } catch (prepErr) {
        console.error('[LingShu Save Request Prep]', prepErr);
      }

      if (requestValidated && fetchOpts) {
        try {
          res = await fetch('/api/save', fetchOpts);
        } catch (fetchErr) {
          // 严格限定仅通过 Request 校验后的 fetch() 自身真实网络传输型 TypeError（排除 AbortError / SecurityError / SyntaxError 及一切非 TypeError 异常）才允许走桌面 IPC 兜底
          const errName = fetchErr?.name || '';
          const isTransportTypeError =
            (fetchErr instanceof TypeError || errName === 'TypeError') &&
            errName !== 'AbortError' &&
            errName !== 'SecurityError' &&
            errName !== 'SyntaxError';
          if (isTransportTypeError && !(abortCtrl?.signal?.aborted)) {
            networkTransportError = true;
          }
        } finally {
          if (abortCtrl) {
            this._inFlightSaveAborts.get(slot)?.delete(abortCtrl);
          }
        }
      } else if (abortCtrl) {
        this._inFlightSaveAborts.get(slot)?.delete(abortCtrl);
      }

      if (res) {
        if (postLocalStale()) return { ok: false, stale: true, slot };
        const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
        if (res.status === 404 || res.status === 405) {
          this._isStaticHost = true;
        } else if (res.status === 400) {
          const errBody = await res.json().catch(() => null);
          console.warn('[LingShu Save 400]', slot, errBody?.error || errBody || 'bad_request');
        } else if (res.status === 409) {
          const body = await res.json().catch(() => null);
          if (
            !body ||
            body.stale === true ||
            body.error === 'stale_save_rejected' ||
            body.error === 'equal_stamp_conflict' ||
            body.error === 'missing_order_metadata'
          ) {
            staleRejected = true;
            if (body?.error === 'equal_stamp_conflict') {
              try { localStorage.setItem(`lingshu_save_conflict_${slot}`, serialized); } catch (_) {}
            }
          }
        } else if (res.ok) {
          if (ct.includes('text/html')) {
            this._isStaticHost = true;
          } else {
            const body = await res.json().catch(() => null);
            if (postLocalStale()) return { ok: false, stale: true, slot };
            if (!body || typeof body !== 'object' || body.staticHost === true) {
              this._isStaticHost = true;
            } else {
              this._slotCommittedSession[slot] = Math.max(this._slotCommittedSession[slot] || 0, saveSessionId);
              if (body.localSaved) savedLocal = true;
              if (body.steamSynced === true) steamSynced = true;
              else if (body.ok === true && !('steamSynced' in body)) serverSaved = true;
            }
          }
        }
      }

      // 仅当经 Request 预校验的 fetch() 本身抛出真实网络传输型 TypeError 时才走桌面 IPC 兜底
      if (networkTransportError && !res && !staleRejected && !postLocalStale() && !(abortCtrl?.signal?.aborted)) {
        try {
          const deskWrite = window.lingshuDesktop?.steam?.cloudWrite || window.lingshuDesktop?.cloud?.write;
          if (typeof deskWrite === 'function') {
            const okDesk = await deskWrite(`lingshu_${slot}.json`, serialized);
            if (postLocalStale()) return { ok: false, stale: true, slot };
            if (okDesk && typeof okDesk === 'object' && okDesk.stale === true) {
              staleRejected = true;
            } else if (okDesk === true || okDesk?.ok === true || okDesk?.steamSynced === true) {
              this._slotCommittedSession[slot] = Math.max(this._slotCommittedSession[slot] || 0, saveSessionId);
              steamSynced = true;
            }
          }
        } catch (err) {
          console.error('[LingShu Desktop Cloud Write]', err);
        }
      }

      if (localRes.status === 'invalid') {
        return { ok: false, reason: localRes.reason || 'invalid', slot };
      }
      if (postLocalStale() || staleRejected) return { ok: false, stale: true, slot };
      if (!savedLocal && !steamSynced && !serverSaved) {
        if (!opts.silent && saveSessionId === this._saveSessionId && (this._sessionGen || 1) === saveSessionGen) {
          this.toast('[存档异常] 存档写入失败（本地与云端均未成功），请尽快在存读档中心导出存档 JSON！', 'warn');
        }
        return { ok: false, slot, savedLocal: false, serverSaved: false, steamSynced: false };
      }
      // NEW-P1-01：仅当会话代次未切换时才更新 activeSaveSlot，严禁旧局延迟回包劫持新局/他槽 F5 目标！
      if (SAVE_SLOTS.includes(slot) && !opts.auto && !opts._preserveActiveSlot && (this._sessionGen || 1) === saveSessionGen) {
        this.activeSaveSlot = slot;
      }
      if (!opts.silent && saveSessionId === this._saveSessionId && (this._sessionGen || 1) === saveSessionGen) {
        if (!opts.auto) this.audio.play('click');
        const slotLbl = this.getSaveSlotLabel(slot);
        const suffix = steamSynced
          ? '（已同步云存档）'
          : serverSaved
            ? '（已保存至本机与服务端）'
            : this._isStaticHost
              ? '（已保存至本地浏览器存档）'
              : '（已保存至本地浏览器存档，未同步云端）';
        this.toast(
          opts.auto
            ? `自动存档完成（第 ${this.day} 日）${suffix}`
            : `已保存至【${slotLbl}】！${suffix}`,
          'good'
        );
      }
      return { ok: true, slot, savedLocal, serverSaved, steamSynced, staticHost: !!this._isStaticHost };
    } finally {
      this._saving = false;
      let next = null;
      if (this._pendingSavesBySlot instanceof Map && this._pendingSavesBySlot.size > 0) {
        for (const [qSlot, qEntry] of Array.from(this._pendingSavesBySlot.entries())) {
          this._pendingSavesBySlot.delete(qSlot);
          if ((qEntry.sessionId || 0) < (this._slotCommittedSession[qSlot] || 0)) {
            try { qEntry.resolve?.({ ok: false, stale: true, slot: qSlot }); } catch (_) {}
            continue;
          }
          if (qEntry.opts && Number.isInteger(qEntry.opts._expectedOpGen) && (this._slotOpGen[qSlot] || 0) !== qEntry.opts._expectedOpGen) {
            try { qEntry.resolve?.({ ok: false, stale: true, slot: qSlot }); } catch (_) {}
            continue;
          }
          next = qEntry;
          break;
        }
        this._pendingSave = this._pendingSavesBySlot.size > 0
          ? this._pendingSavesBySlot.values().next().value
          : null;
      } else {
        this._pendingSave = null;
      }
      if (next) {
        const nextPromise = this.saveGame(next.slot, {
          ...(next.opts || {}),
          _frozenJson: next.payloadJson,
          _sessionId: next.sessionId,
        });
        if (typeof next.resolve === 'function') {
          Promise.resolve(nextPromise).then(
            (resVal) => { try { next.resolve(resVal); } catch (_) {} },
            (err) => { try { next.resolve({ ok: false, slot: next.slot, error: err?.message || String(err) }); } catch (_) {} }
          );
        }
      }
    }
  }

  async loadGame(slot = 'autosave') {
    const isValid = (d) => this._validateAndSanitizeSaveData(d).ok;
    if (!this._slotOpGen) this._slotOpGen = Object.create(null);
    // P0-01：整个异步读档期间标记 _loadingSave = true，使 multiplayer.js 严格屏蔽/暂缓远端 world_sync 与动作修改！
    this._loadingSaveDepth = (this._loadingSaveDepth || 0) + 1;
    this._loadingSave = true;
    try {
    // D1 + P1-02：捕获槽位操作代次、会话代次 _sessionGen 与读档请求序号 _loadRequestSeq，
    // 水合前与修复回写前严格复核，严禁延迟读档覆盖期间新开的宗门或更新的读档请求！
    const loadGen = this._slotOpGen[slot] || 0;
    const loadSessionGen = this._sessionGen || 1;
    const loadReqId = (this._loadRequestSeq = (this._loadRequestSeq || 0) + 1);
    const isStaleLoad = () => (this._sessionGen || 1) !== loadSessionGen || this._loadRequestSeq !== loadReqId;

    const readLocalSnapshot = () => {
      let loc = null;
      let fromBak = false;
      try {
        const raw = localStorage.getItem(`lingshu_save_${slot}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (isValid(parsed)) loc = parsed;
        }
      } catch (_) {}
      try {
        const bakRaw = localStorage.getItem(`lingshu_save_${slot}_backup`);
        if (bakRaw) {
          const parsed = JSON.parse(bakRaw);
          if (isValid(parsed) && (!loc || this._compareSaveOrder(parsed, loc) > 0)) {
            loc = parsed;
            fromBak = true;
          }
        }
      } catch (_) {}
      return { data: loc, fromBackup: fromBak };
    };

    // P0-D + D3：全量收集 3 份独立候选（1. HTTP 磁盘/服务端 2. 桌面 Steam 四态云能力 3. 浏览器 localStorage+备份）
    let httpData = null;
    let httpStatus = 'read_error'; // 'ok' | 'missing' | 'read_error' | 'network_error'
    let steamData = null;
    let steamStatus = 'unavailable'; // 'ok' | 'missing' | 'unavailable' | 'error'

    const readHttp = (async () => {
      try {
        const res = await fetch(`/api/load/${encodeURIComponent(slot)}`, {
          headers: { 'X-Player-Id': this.getPlayerId() },
        });
        const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
        if (res.status === 404) {
          if (ct.includes('text/html')) this._isStaticHost = true;
          httpStatus = 'missing';
        } else if (res.status === 405) {
          this._isStaticHost = true;
          httpStatus = 'read_error';
        } else if (res.ok) {
          if (ct.includes('text/html')) {
            this._isStaticHost = true;
            httpStatus = 'read_error';
          } else {
            const parsed = await res.json();
            if (parsed && typeof parsed === 'object' && parsed.staticHost === true) {
              this._isStaticHost = true;
              httpStatus = 'read_error';
            } else if (isValid(parsed)) {
              httpData = parsed;
              httpStatus = 'ok';
            } else {
              httpStatus = 'read_error';
            }
          }
        } else {
          // 严格收窄：仅 HTTP 404 视为 missing，403/401/429/500 等均标为 read_error，绝不触发副本修复写回！
          httpStatus = 'read_error';
        }
      } catch (_) {
        httpStatus = 'network_error';
      }
    })();

    const deskReadStatus = window.lingshuDesktop?.steam?.cloudReadStatus || window.lingshuDesktop?.cloud?.readStatus;
    const deskGetCap = window.lingshuDesktop?.steam?.getCloudCapability || window.lingshuDesktop?.cloud?.getCapability;
    const deskReadLegacy = window.lingshuDesktop?.steam?.cloudRead || window.lingshuDesktop?.cloud?.read;
    const readSteam = (async () => {
      try {
        if (typeof deskReadStatus === 'function') {
          const resSt = await deskReadStatus(slot);
          const st = resSt && typeof resSt === 'object' ? resSt.status : 'error';
          if (st === 'ok') {
            const rawPayload = resSt.raw ?? resSt.data;
            const parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
            if (isValid(parsed)) {
              steamData = parsed;
              steamStatus = 'ok';
            } else {
              steamStatus = 'error';
            }
          } else if (st === 'missing' || st === 'unavailable' || st === 'error') {
            steamStatus = st;
          } else {
            steamStatus = 'error';
          }
          return;
        }
        if (typeof deskReadLegacy === 'function') {
          if (typeof deskGetCap === 'function') {
            try {
              const cap = await deskGetCap();
              if (cap && (cap.available === false || cap.enabled === false || cap.status === 'unavailable')) {
                steamStatus = 'unavailable';
                return;
              }
            } catch (_) {}
          }
          const deskRaw = await deskReadLegacy(`lingshu_${slot}.json`);
          if (deskRaw && typeof deskRaw === 'object' && typeof deskRaw.status === 'string') {
            if (deskRaw.status === 'ok') {
              const rawPayload = deskRaw.raw ?? deskRaw.data;
              const parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
              if (isValid(parsed)) {
                steamData = parsed;
                steamStatus = 'ok';
              } else {
                steamStatus = 'error';
              }
            } else if (deskRaw.status === 'missing' || deskRaw.status === 'unavailable' || deskRaw.status === 'error') {
              steamStatus = deskRaw.status;
            } else {
              steamStatus = 'error';
            }
          } else if (deskRaw) {
            const parsed = typeof deskRaw === 'string' ? JSON.parse(deskRaw) : deskRaw;
            if (isValid(parsed)) {
              steamData = parsed;
              steamStatus = 'ok';
            } else {
              steamStatus = 'error';
            }
          } else {
            steamStatus = 'missing';
          }
        }
      } catch (err) {
        steamStatus = 'error';
        console.error('[LingShu Desktop Cloud Read]', err);
      }
    })();

    let localSnap = readLocalSnapshot();
    await Promise.all([readHttp, readSteam]);

    // P1-02：读档等待期间若已开启新局或发起新的读档请求，立即静默中止（绝不篡改新局或触发任何副本回写）！
    if (isStaleLoad()) {
      return false;
    }

    // D1：水合前复核槽位操作代次——若读档等待期间本槽已有新提交（如 Day 5 落盘），重新拉取本地最新副本加入择新池！
    if ((this._slotOpGen[slot] || 0) !== loadGen) {
      localSnap = readLocalSnapshot();
    }
    const genBeforeHydrate = this._slotOpGen[slot] || 0;
    const localData = localSnap.data;
    const recoveredFromBackup = localSnap.fromBackup;

    // 使用各副本原始 (savedAt, saveRev) 跨三端全量择新（同戳保持 steam/http/local 确定性优先级）
    const candidates = [];
    if (steamData) candidates.push({ source: 'steam', data: steamData, fromBackup: false });
    if (httpData) candidates.push({ source: 'http', data: httpData, fromBackup: false });
    if (localData) candidates.push({ source: 'local', data: localData, fromBackup: recoveredFromBackup });

    let winner = null;
    for (const cand of candidates) {
      if (!winner || this._compareSaveOrder(cand.data, winner.data) > 0) {
        winner = cand;
      }
    }

    if (!winner) {
      this.toast('未找到有效存档文件！', 'warn');
      return false;
    }
    const data = winner.data;

    // D2 + P1-06：检测同戳/同修订号异体分歧并安全保全另一份副本至 lingshu_save_conflict_<slot>，严禁静默丢弃！
    let conflictPreserved = false;
    const winnerStamp = this.parseSaveOrderStamp(data);
    if (this._hasSaveOrderMeta(winnerStamp)) {
      const winnerCanon = this._canonicalJson(data);
      for (const cand of candidates) {
        if (cand === winner) continue;
        if (this._compareSaveOrder(cand.data, data) === 0 && this._canonicalJson(cand.data) !== winnerCanon) {
          try {
            localStorage.setItem(`lingshu_save_conflict_${slot}`, JSON.stringify(cand.data));
            conflictPreserved = true;
          } catch (_) {}
          break;
        }
      }
    }

    // 先严格校验胜出存档合法性，再套用完整运行态事务回滚边界水合与同步（严禁失败毁攻城态或上传非法档！）
    const check = this._validateAndSanitizeSaveData(data);
    if (!check.ok) {
      this.toast(`读取存档失败（存档结构受损）：${check.reason}`, 'warn');
      return false;
    }
    if (isStaleLoad()) {
      return false;
    }
    const prevSettledCount = Array.isArray(data._settledDroneDeliveries) ? data._settledDroneDeliveries.length : 0;
    const rollbackSnap = this._captureRuntimeRollbackSnapshot();
    const isolatedCandidate = JSON.parse(JSON.stringify(check.data));
    this._pendingA11yCommitRef = rollbackSnap;
    // P0-01：读档生效替换世界前，必须先切断并作废当前联机房间！
    try { Multiplayer.leaveRoom?.(this, { silent: true }); } catch (_) {}
    try {
      this._applySaveData(isolatedCandidate, winner.fromBackup ? '从自动备份恢复' : '读取存档');
    } catch (applyErr) {
      console.error('[LingShu LoadGame Rollback]', applyErr);
      if (rollbackSnap) {
        try { this._restoreRuntimeRollbackSnapshot(rollbackSnap); } catch (rbErr) { console.error('[LingShu LoadGame Rollback Error]', rbErr); }
      }
      try { this.toast(`读取存档应用失败（已完整保留当前状态）：${applyErr?.message || '数据不兼容'}`, 'warn'); } catch (_) {}
      return false;
    } finally {
      this._pendingA11yCommitRef = null;
    }

    const postHydrateSessionGen = this._sessionGen;
    if (SAVE_SLOTS.includes(slot)) {
      this.activeSaveSlot = slot;
    }

    if (conflictPreserved) {
      try {
        this.toast(`[存档提示] 检测到同时间戳存档分歧，已载入主副本并将另一份安全保留至冲突槽 (lingshu_save_conflict_${slot})！`, 'warn');
      } catch (_) {}
    }

    // D1 + P1-02：水合后、修复回写前再次复核会话代次、请求序号与槽位代次；若期间已有切换或新提交，直接中止修复回写！
    if (
      this._sessionGen !== postHydrateSessionGen ||
      this._loadRequestSeq !== loadReqId ||
      (this._slotOpGen[slot] || 0) !== genBeforeHydrate
    ) {
      return true;
    }
    this._advanceSaveSession(slot);
    const postLoadGen = this._slotOpGen[slot] || 0;

    // D3：仅当副本明确缺失 (HTTP 404 / Steam missing) 或严格更旧时才触发回写追平；403/500/unavailable/staticHost 绝不触发修复写盘！
    const localLagging = !localData || this._compareSaveOrder(data, localData) > 0 || (winner.source === 'local' && winner.fromBackup);
    const httpLagging = !this._isStaticHost && (
      (httpStatus === 'missing') || (httpStatus === 'ok' && !!httpData && this._compareSaveOrder(data, httpData) > 0)
    );
    const steamLagging = (steamStatus === 'missing') || (steamStatus === 'ok' && !!steamData && this._compareSaveOrder(data, steamData) > 0);

    if (
      (localLagging || httpLagging || steamLagging) &&
      this._sessionGen === postHydrateSessionGen &&
      this._loadRequestSeq === loadReqId &&
      (this._slotOpGen[slot] || 0) === postLoadGen
    ) {
      const dronesSettledDuringHydrate =
        Array.isArray(data.logisticsDrones) &&
        data.logisticsDrones.length > 0 &&
        (this._settledDroneDeliveries?.size || 0) > prevSettledCount;
      const syncJson = dronesSettledDuringHydrate
        ? JSON.stringify(this.buildSavePayload())
        : JSON.stringify(data);
      if (httpLagging || steamLagging) {
        // 经统一有序保存通道追平服务端/磁盘/本地（绑定 _expectedOpGen 防并发倒灌，409 静默处理）
        try {
          this.saveGame(slot, { auto: true, silent: true, _frozenJson: syncJson, _expectedOpGen: postLoadGen }).catch(() => {});
        } catch (_) {}
      } else if (localLagging) {
        // 仅本地浏览器副本落后：经单调本地写入器追平，0 次多余网络/IPC 写！
        try {
          this._writeLocalSaveMonotonic(slot, syncJson);
        } catch (_) {}
      }
    }
    return true;
    } finally {
      this._loadingSaveDepth = Math.max(0, (this._loadingSaveDepth || 1) - 1);
      this._loadingSave = this._loadingSaveDepth > 0;
    }
  }

  _applySaveData(data, actionLabel = '读取存档') {
    const migratedSave = SaveMigrator.migrateSavePayload(data, { clone: false });
    data = migratedSave.data;
    // P0-01：任何通过 _applySaveData 载入单人档的路径，均先切断并作废旧联机房并清除客机隔离标记！
    try { Multiplayer.leaveRoom?.(this, { silent: true }); } catch (_) {}
    this._netAuthority = null;
    this.coopTreasury = null;
    this._isCoopIsolatedWorld = false;
    this._inCoopIsolatedWorld = false;
    this._coopSaveIsolated = false;
    this.isHost = true;
    this._suppressGuestIndependentSpawns = false;
    this._coopWorldSeed = null;
    this._coopRoomCode = null;
    this._coopWorldId = null;
    // 暂存旧太空战/秘境引用，待新档完整水合与 showGameHud() 均无异常后再安全卸载，确保失败回滚 100% 不毁现场！
    const prevSpaceBattle = isSpaceBattleActive(this) ? this.spaceBattle : null;
    const prevSecretRealm = Realm?.isSecretRealmActive?.(this) ? this.secretRealm : null;
    this.spaceBattle = null;
    this.secretRealm = null;
    document.body.classList.remove('secret-realm-active');
    this.ui?.closeModal?.();
    if (this.ui) {
      this.ui._logBuffer = [];
      this.ui.discipleReplies = {};
    }
    // P1-03：在子系统水合之前先推进 _sessionGen 并强关当前立绘剧情与《南关一夜》对话，
    // 确保旧会话回调彻底失效，同时 PassSiege.hydratePassSiege 绑定的 promptSessionGen 与提交后的新会话代次完全一致！
    this._sessionGen = (this._sessionGen || 1) + 1;
    try { Portraits.closeDialogue?.(this); } catch (_) {}
    try { Portraits.invalidateDialogueSession?.(this); } catch (_) {}
    this.npcDialogueOpen = false;
    try { Portraits.stopAllShowcasePortraits?.(); } catch (_) {}

    // P0-13 & P1-06：彻底清零全部跨槽可变运行态、瞬态战斗窗与旧外交时间戳，防止上一存档残留污染新档
    this.previewGame = null;
    this.sectFormation = null;
    this.sectKinship = null;
    this.sectLives = null;
    this.kitchen = null;
    this.sectMasterworks = [];
    this.customBlueprints = [];
    this.factoryAnalytics = null;
    this.ecology = null;
    this.passSiege = null;
    this.sectTraditions = null;
    this.megastructures = null;
    this.orbitalDescent = null;
    this.raidDirector = null;
    this.anatomy = null;
    this.scavengeMod = null;
    this.vehicles = null;
    this.expeditions = null;
    this.pendingLetters = [];
    this.comboStreak = { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
    this.riftPortalPos = null;
    this._gunnerVehiclePeer = null;
    this._gunnerFireCd = 0;
    this._qHoldState = { down: false, timer: null, wheelOpened: false, token: 0 };
    this._resetSwordCharge?.();
    this.fallingTrees = [];
    this.swordDrawFlash = 0;
    this.soundWaves = [];
    this.activeEdictSelection = null;
    this.activeMegaSelection = null;
    try { PassSiege.bindPassSiegeModules?.({ ecology: Ecology, traditions: Traditions }); } catch (_) {}
    try {
      RaidDirector.bindRaidDirectorModules?.({
        orbitalDescent: OrbitalDescent,
        megastructures: Megastructures,
        terrainOps: TerrainOps,
        scavengeMod: ScavengeMod,
        anatomy: Anatomy,
      });
    } catch (_) {}
    try { Factory.resetFactoryAnalytics?.(this); } catch (err) { console.error('[LingShu ResetAnalytics]', err); }
    try { Entities.resetTransientCombatState?.(this); } catch (err) { console.error('[LingShu ResetCombat]', err); }
    try { Strategy.resetLegacyDiplomacyState?.(this); } catch (err) { console.error('[LingShu ResetLegacyDiplo]', err); }
    try { Ecology.resetEcologyState?.(this); } catch (err) { console.error('[LingShu ResetEcology]', err); this.ecology = null; }
    // 回滚防破坏：替换 this.worlds 前传入 { preserveWorld: true }，防止失败读档清空原世界四关自定义铭牌名
    try { PassSiege.resetPassSiegeState?.(this, { preserveWorld: true }); } catch (err) { console.error('[LingShu ResetPassSiege]', err); this.passSiege = null; }
    try { Traditions.resetTraditionsState?.(this); } catch (err) { console.error('[LingShu ResetTraditions]', err); this.sectTraditions = null; }
    this._lastLivingWorldDiploDay = null;
    this._lastRaidDay = null;
    this.sectMemories = [];
    this.logisticsDrones = [];
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this.buildSelection = null;
    this.activeZoneTool = null;
    this.zoneDrag = null;
    this.boxSelect = null;
    this.factionMatrix = null;
    this.allyDebts = {};
    this.factionEnvoy = null;
    this.activeEnvoy = null;
    this._factionDiploMeta = null;
    this._allyDeployedWaves = (data._allyDeployedWaves && typeof data._allyDeployedWaves === 'object') ? { ...data._allyDeployedWaves } : {};
    this._settledDroneDeliveries = Array.isArray(data._settledDroneDeliveries)
      ? new Set(data._settledDroneDeliveries.filter(x => typeof x === 'string' && x.length > 0 && x.length <= 64).slice(-256))
      : new Set();
    this._lastBossPhase = 1;
    try { this.audio?.setBossPhase?.(1); } catch (_) {}

    this.sectName = data.sectName || '太初天工宗';
    this.year = data.year || 1; this.day = data.day || 1; this.seasonIdx = data.seasonIdx || 0;
    this._lastAutoSaveDay = this.day;
    this.timeOfDay = data.timeOfDay ?? 8; this.era = data.era || 0;
    // 保留存档内天气状态（杜绝读档重置晴天以刷作物品质的漏洞）
    const savedWeather = data.farming?.weather ?? data.weather;
    let restoredWeather = WEATHERS[0];
    if (typeof savedWeather === 'string') {
      restoredWeather = WEATHERS.find(w => w.id === savedWeather) || WEATHERS[0];
    } else if (savedWeather && typeof savedWeather === 'object' && !Array.isArray(savedWeather) && typeof savedWeather.id === 'string') {
      const baseW = WEATHERS.find(w => w.id === savedWeather.id) || WEATHERS[0];
      restoredWeather = { ...baseW, ...savedWeather };
    }
    this.weather = { ...restoredWeather };
    if (typeof data.weatherTimer === 'number' && Number.isFinite(data.weatherTimer) && data.weatherTimer >= 0) {
      this.weatherTimer = data.weatherTimer;
    } else if (typeof data.farming?.weatherTimer === 'number' && Number.isFinite(data.farming.weatherTimer) && data.farming.weatherTimer >= 0) {
      this.weatherTimer = data.farming.weatherTimer;
    }
    this.isBloodMoon = false; this.bloodMoonWarning = 0; this.noiseLevel = 0;
    this.storytellerTimer = 60; this.activeEvent = null;
    this.pendingLetters = [];
    this.power = { gen: 0, use: 0, ratio: 1 };
    this.powerLinks = [];
    this.afterimages = [];
    this._afterimagesDecayedByLoop = true;
    this.logisticsDrones = [];
    this.factoryThroughput = { itemsPerMin: 0, activeMachines: 0, droneCount: 0 };
    this.inv = (data.inv && typeof data.inv === 'object' && !Array.isArray(data.inv)) ? { ...data.inv } : {};
    this.ownedEquip = Array.isArray(data.ownedEquip) ? [...data.ownedEquip] : ['wood_sword', 'cloth_robe'];
    this.backpackSlots = Array.isArray(data.backpackSlots) ? JSON.parse(JSON.stringify(data.backpackSlots)) : null;
    this.unlockedTechs = data.unlockedTechs || []; this.activePolicies = data.activePolicies || [];
    this.completedQuests = data.completedQuests || []; this.questProgress = {};
    this.stats = {
      kills: 0, ruinsLooted: 0, breakthroughs: 0, tamedCount: 0,
      cropsPlanted: 0, cropsHarvested: 0, marketTrades: 0, craftsDone: 0, buildingsPlaced: 0,
      landmarksDiscovered: 0, bonds: {}, apexTrialCleared: false,
      ...(data.stats || {}),
      bonds: (data.stats?.bonds && typeof data.stats.bonds === 'object') ? { ...data.stats.bonds } : {},
      apexTrialCleared: !!data.stats?.apexTrialCleared,
    };
    this.ngPlus = (data.ngPlus && typeof data.ngPlus === 'object') ? { ...data.ngPlus } : null;
    this.ultimateVictory = !!data.ultimateVictory;
    this.eternalFreeEra = !!data.eternalFreeEra;
    this.ultimateQuest = data.ultimateQuest || null;
    this.npcDialogueOpen = false;
    this.tutorialDone = data.tutorialDone !== undefined ? !!data.tutorialDone : true;
    this.tutorialStep = data.tutorialStep ?? (this.tutorialDone ? TUTORIAL_CHAPTERS.length : 0);
    this.unlockedSystems = Array.isArray(data.unlockedSystems)
      ? data.unlockedSystems
      : (this.tutorialDone ? [...ALL_UNLOCK_KEYS] : []);
    this.tutorialProgress = {
      step: this.tutorialStep,
      id: this.tutorialDone ? 'sandbox' : (TUTORIAL_CHAPTERS[this.tutorialStep]?.id || 'ch1_farm'),
      cur: 0,
      target: this.tutorialDone ? 1 : (TUTORIAL_CHAPTERS[this.tutorialStep]?.target || 1),
      done: this.tutorialDone,
    };
    this.camera.zoom = DEFAULT_CAMERA_ZOOM;
    this.marketMults = (data.marketMults && typeof data.marketMults === 'object' && !Array.isArray(data.marketMults))
      ? { ...data.marketMults }
      : initMarketPrices();
    this.settlements = data.settlements || JSON.parse(JSON.stringify(INITIAL_SETTLEMENTS));
    this.cosmos = data.cosmos ? sanitizeCosmicState(data.cosmos, { strictUnlockedLayers: true }) : null;
    ensureCosmicState(this);
    const safePlayerClone = (data.player && typeof data.player === 'object')
      ? JSON.parse(JSON.stringify(data.player))
      : {};
    const safeDaoSkills = Array.isArray(safePlayerClone.daoSkills)
      ? Array.from(new Set(safePlayerClone.daoSkills.filter(id => typeof id === 'string' && id.trim().length > 0).map(id => id.trim())))
      : [];
    this.player = { beastSkillCd: 0, daoPoints: 1, ...safePlayerClone, daoSkills: safeDaoSkills, stealth: false, seatedAtPalace: false, hitFlash: 0, actionAnim: null };
    // 对新水合的主角与全局战斗瞬态执行一次彻底归零（随后再恢复存档中持久化的超频/共鸣态），彻底杜绝跨槽连招/冷却残留
    try { Entities.resetTransientCombatState?.(this); } catch (err) { console.error('[LingShu Save ResetCombat]', err); }
    this.screenShake = 0;
    this.damageVignette = 0;
    this.hitstopTimer = 0;
    this.hitStopTimer = 0;
    this.bossesDefeated = { ...(data.bossesDefeated || {}) };
    this.factionUpgrades = { ...(data.factionUpgrades || {}) };
    this.dailyCommissions = data.dailyCommissions || null;
    this.equipAffixes = { ...(data.equipAffixes || {}) };
    this.festivalClaimed = (data.festivalClaimed && typeof data.festivalClaimed === 'object' && !Array.isArray(data.festivalClaimed))
      ? { ...data.festivalClaimed } : {};
    this.festivalWishClaimed = { ...(data.festivalWishClaimed || {}) };
    this.festivalBuff = data.festivalBuff || null;
    this.festivalBlessingDay = data.festivalBlessingDay || 0;
    this.festivalReforgeLuck = data.festivalReforgeLuck || 0;
    this.sectChronicle = Array.isArray(data.sectChronicle) ? [...data.sectChronicle] : [];
    this.powerPriority = data.powerPriority === 'formation' ? 'formation' : 'industry';
    this.factionMatrix = (data.factionMatrix && typeof data.factionMatrix === 'object')
      ? JSON.parse(JSON.stringify(data.factionMatrix)) : null;
    this.allyDebts = (data.allyDebts && typeof data.allyDebts === 'object') ? { ...data.allyDebts } : {};
    this.factionEnvoy = (data.factionEnvoy && typeof data.factionEnvoy === 'object')
      ? { ...data.factionEnvoy }
      : ((data.activeEnvoy && typeof data.activeEnvoy === 'object') ? { ...data.activeEnvoy } : null);
    this.activeEnvoy = this.factionEnvoy;
    this._factionDiploMeta = (data._factionDiploMeta && typeof data._factionDiploMeta === 'object') ? { ...data._factionDiploMeta } : null;
    this.sectKinship = (data.sectKinship && typeof data.sectKinship === 'object')
      ? JSON.parse(JSON.stringify(data.sectKinship)) : null;
    this.sectMasterworks = Array.isArray(data.sectMasterworks) ? [...data.sectMasterworks] : [];
    this.customBlueprints = Array.isArray(data.customBlueprints) ? [...data.customBlueprints] : [];
    this.factoryAnalytics = null;
    this.activeBlueprint = null;
    this.blueprintCaptureBox = null;
    this.bestiaryKills = (data.bestiaryKills && typeof data.bestiaryKills === 'object') ? { ...data.bestiaryKills } : {};
    this.loadoutPresets = Array.isArray(data.loadoutPresets) && data.loadoutPresets.length >= 3
      ? data.loadoutPresets.slice(0, 3) : [null, null, null];
    this.favoriteRecipes = Array.isArray(data.favoriteRecipes) ? [...data.favoriteRecipes] : [];
    this.realmBestDepth = Number.isFinite(Number(data.realmBestDepth)) ? Number(data.realmBestDepth) : 0;
    // P0-14：无障碍设置写盘与 DOM 修改推迟到 showGameHud() 成功提交之后，确保失败导入/读档零写盘！
    let pendingA11y = null;
    if (data.a11y && typeof data.a11y === 'object') {
      pendingA11y = {
        reducedFlash: !!data.a11y.reducedFlash,
        noScreenShake: !!data.a11y.noScreenShake,
        lowFx: !!data.a11y.lowFx,
        fontScale: [100, 110, 120].includes(Number(data.a11y.fontScale)) ? Number(data.a11y.fontScale) : 100,
      };
    }
    this.overclockTimer = Math.max(0, Number.isFinite(Number(data.overclockTimer)) ? Number(data.overclockTimer) : 0);
    this.overclockCooldown = Math.max(0, Number.isFinite(Number(data.overclockCooldown)) ? Number(data.overclockCooldown) : 0);
    this.overclockHeatTimer = Math.max(0, Number.isFinite(Number(data.overclockHeatTimer)) ? Number(data.overclockHeatTimer) : 0);
    this.visitingCaravan = data.visitingCaravan || null;
    try {
      if (typeof Strategy.hydrateLegacyDiplomacyState === 'function') {
        Strategy.hydrateLegacyDiplomacyState(this, data);
      } else {
        const ld = data.legacyDiplomacy;
        const rawDiploDay = ld?.lastLivingWorldDiploDay ?? ld?._lastLivingWorldDiploDay ?? data._lastLivingWorldDiploDay;
        const rawRaidDay = ld?.lastRaidDay ?? ld?._lastRaidDay ?? data._lastRaidDay;
        this._lastLivingWorldDiploDay = Number.isFinite(Number(rawDiploDay)) ? Number(rawDiploDay) : null;
        this._lastRaidDay = Number.isFinite(Number(rawRaidDay)) ? Number(rawRaidDay) : null;
        this._cosmicTradeTreaty = data._cosmicTradeTreaty || null;
        this._nextCaravanDay = Number.isFinite(Number(data._nextCaravanDay)) ? Number(data._nextCaravanDay) : null;
        this.sectMemories = Array.isArray(data.sectMemories) ? JSON.parse(JSON.stringify(data.sectMemories)).slice(-30) : [];
      }
    } catch (err) {
      console.error('[LingShu Save LegacyDiplomacy]', err);
    }
    this._escortContract = data.escortContract || data._escortContract || null;
    this._oathResonanceReady = !!data._oathResonanceReady;
    this._oathResonanceTimer = Math.max(0, Number.isFinite(Number(data._oathResonanceTimer)) ? Number(data._oathResonanceTimer) : 0);
    this._oathResonanceNames = Array.isArray(data._oathResonanceNames) ? [...data._oathResonanceNames] : [];
    this.bloodMoonWave = (data.bloodMoonWave && typeof data.bloodMoonWave === 'object') ? { ...data.bloodMoonWave } : null;
    if (this.bloodMoonWave?.active || data.isBloodMoon) {
      this.isBloodMoon = true;
      const bw = WEATHERS.find(w => w.id === 'blood');
      if (bw) this.weather = bw;
    }
    if (Number.isFinite(Number(data.bloodMoonWarning)) && Number(data.bloodMoonWarning) > 0) {
      this.bloodMoonWarning = Number(data.bloodMoonWarning);
    }
    this.sectFengshui = null;
    this._wasInSecretRealm = false;
    this.telegraphs = [];
    this.fishingMini = null;
    this._fishingSpaceGuardUntil = 0;
    this._lastSimLayer = 'surface';
    this.skyLanterns = [];
    this._forcedFestival = null;
    this._lastWeatherAmbience = null;
    this._lastAudioMood = null;
    document.getElementById('fishingMiniWidget')?.classList.add('hidden');
    document.getElementById('caravanBanner')?.classList.add('hidden');
    this.festivalActive = typeof Strategy.getActiveFestival === 'function' ? Strategy.getActiveFestival(this) : null;
    this.disciples = data.disciples || [];
    this.beasts = data.beasts || [];
    if (this.ui) { this.ui._trackedSpecies = null; this.ui._beastShelf = null; this.ui._infusionCrop = null; }
    this.ranch = null;
    Ranching.ensureRanchState(this);
    for (const b of this.beasts) {
      Ranching.initBeastRanchFields(b);
      b.revengeTarget = b.hostileRevenge
        ? (this.disciples.find(d => d.id != null && d.id === b.revengeTargetId) ?? this.player) : null;
      delete b.revengeTargetId;
      b.penMarkerKey = null;
    }
    this.squadOrder = ['follow', 'hold', 'charge'].includes(data.squadOrder) ? data.squadOrder : 'follow';
    this.preSiegePos = this.siegeBattleId = this.lastTacticalOrder = null;
    this.tacticalBar?.setPendingTargetMode(null);
    this._syncSquadOrderUi();
    if (this.tacticalBar) this.tacticalBar.selectedUnitIds = null;
    const hydrate = (w, fallback) => (w ? (typeof World.hydrateWorld === 'function' ? World.hydrateWorld(w) : w) : fallback);
    this.worlds = {
      surface: hydrate(data.worlds.surface, createSurfaceWorld(2026)),
      cavern: hydrate(data.worlds.cavern, createCavernWorld(8088)),
      siege: null,
    };
    this.humbleStart = Boolean(this.worlds?.surface?.humbleStart);
    try { generateWorldLandmarks(this.worlds.surface); } catch (err) { console.error('[LingShu Save Landmarks]', err); }
    Ranching.computePenEnclosures(this, this.worlds.surface);
    const sx = (this.worlds.surface.spawnX || 44) * TILE_SIZE + 16;
    const sy = (this.worlds.surface.spawnY || 44) * TILE_SIZE + 16;
    const validMerchants = Array.isArray(data.merchants)
      ? data.merchants.filter(m => m && typeof m === 'object' && !Array.isArray(m) && Number.isFinite(m.x) && Number.isFinite(m.y))
      : [];
    this.merchants = validMerchants.length > 0
      ? validMerchants
      : (typeof Entities.createMerchant === 'function' ? [Entities.createMerchant(sx + 108, sy + 12, '青云游商·沈万山')] : []);
    this.enemies = {
      surface: this._hydrateEnemies(data.enemies?.surface),
      cavern: this._hydrateEnemies(data.enemies?.cavern),
      siege: [],
    };
    if (typeof Entities.ensureUniqueBosses === 'function') {
      try { Entities.ensureUniqueBosses(this); } catch (err) { console.error('[LingShu Save Bosses]', err); }
    }
    if (typeof Entities.syncUidCounter === 'function') {
      try { Entities.syncUidCounter(this); } catch (err) { console.error('[LingShu Save UID]', err); }
    }
    try { Factions.initFactionDiplomacy?.(this); } catch (err) { console.error('[LingShu Save Diplomacy]', err); }
    try { Kinship.ensureKinshipState?.(this); } catch (err) { console.error('[LingShu Save Kinship]', err); }
    try {
      if (data.sectFormation && typeof Formation.hydrateSectFormation === 'function') {
        Formation.hydrateSectFormation(this, data.sectFormation);
      } else {
        Formation.ensureSectFormation?.(this);
      }
      Factory.updatePowerGrid?.(this);
      Formation.evaluateSectFormation?.(this, true);
      this._celebratedMultiBlocks = new Set();
      this._refreshMultiBlockStructures(this.worlds?.surface, { announceNew: false });
    } catch (err) {
      console.error('[LingShu Save Formation]', err);
    }
    try {
      if (typeof Factory.hydrateLogisticsDrones === 'function') {
        Factory.hydrateLogisticsDrones(this, data.logisticsDrones);
      }
    } catch (err) {
      console.error('[LingShu Save Drones]', err);
    }
    // P0-01：严禁吞掉 Schema v4/v5 核心子系统水合异常——任何畸形字段抛错均直接上抛触发完整事务回滚！
    if (typeof Ecology.hydrateEcology === 'function') {
      Ecology.hydrateEcology(this, data.ecology || null);
    }
    if (typeof Traditions.hydrateTraditions === 'function') {
      Traditions.hydrateTraditions(this, data.traditions || data.sectTraditions || null);
    }
    if (typeof PassSiege.hydratePassSiege === 'function') {
      PassSiege.hydratePassSiege(this, data.passSiege || null);
    }
    try { Ecology.reconcileGuardianEncounters?.(this); } catch (_) {}
    this.projectiles = []; this.effects = []; this.particles = []; this.floats = [];
    this.lootDrops = [];
    this.openingDropPods = [];
    this.openingScorchMarks = [];
    this.openingConfig = (data.openingConfig && typeof data.openingConfig === 'object' && !Array.isArray(data.openingConfig))
      ? { ...data.openingConfig }
      : null;
    // P1-02：完整水合未开启开局补给箱及地块 tile.supplyCrate 引用（兼容旧档缺省/null 安全置空）
    if (typeof Entities.hydrateStarterCrates === 'function') {
      Entities.hydrateStarterCrates(this, data.starterCrates ?? null);
    } else {
      this.starterCrates = Array.isArray(data.starterCrates) ? JSON.parse(JSON.stringify(data.starterCrates)) : [];
    }
    this.ownedWeapons = [...(this.ownedEquip || ['wood_sword'])];
    this.surfacePos = (data.surfacePos && Number.isFinite(data.surfacePos.x) && Number.isFinite(data.surfacePos.y))
      ? { x: data.surfacePos.x, y: data.surfacePos.y }
      : null;
    const restoredLayer = (data.activeLayer === 'cavern' && this.worlds?.cavern) ? 'cavern' : 'surface';
    this.activeLayer = restoredLayer;
    this._lastSimLayer = restoredLayer;
    // v3.0.0 Schema v5 六大核心子系统原子水合（兼容 Schema v4 旧档自动净零复位，任何畸形均直抛回滚！）
    if (typeof Megastructures.hydrateMegastructures === 'function') {
      Megastructures.hydrateMegastructures(this, data.megastructures ?? null);
    }
    // P1-05：读档后扫描并自动补登表世界残留的任何孤儿 3×3 crash_wreck 占位为可拆解坠骸，彻底杜绝不可清理死块！
    try { Megastructures.reconcileOrphanWreckFootprints?.(this); } catch (err) { console.error('[LingShu ReconcileWrecks]', err); }
    if (typeof OrbitalDescent.hydrateOrbitalDescent === 'function') {
      const odRes = OrbitalDescent.hydrateOrbitalDescent(this, data.orbitalDescent ?? null);
      if (odRes && odRes.ok === false) {
        throw new Error(odRes.error || '[LingShu] Invalid orbitalDescent payload');
      }
    }
    if (typeof RaidDirector.hydrateRaidDirector === 'function') {
      RaidDirector.hydrateRaidDirector(this, data.raidDirector ?? null);
    }
    if (typeof Anatomy.hydrateAnatomy === 'function') {
      Anatomy.hydrateAnatomy(this, data.anatomy ?? null);
    }
    if (typeof ScavengeMod.hydrateScavengeMod === 'function') {
      ScavengeMod.hydrateScavengeMod(this, data.scavengeMod ?? null);
    }
    if (typeof Vehicles.hydrateVehicles === 'function') {
      Vehicles.hydrateVehicles(this, data.vehicles ?? null);
    }
    this.comboStreak = { count: 0, timer: 0, maxTimer: 5.5, best: 0, tier: 0 };
    this._gunnerVehiclePeer = null;
    this._gunnerFireCd = 0;
    this._cancelQHoldWheel?.();
    if (typeof Expeditions.hydrateExpedition === 'function') {
      const expRes = Expeditions.hydrateExpedition(this, data.expeditions ?? null);
      if (expRes && expRes.ok === false) {
        throw new Error(expRes.error || expRes.reason || '[LingShu] Invalid expeditions payload');
      }
    }
    if (typeof FarmEconomy.hydrateEconomyState === 'function') {
      FarmEconomy.hydrateEconomyState(this, data.farmEconomy ?? null);
    }
    if (typeof Farming.hydrateFarmState === 'function') {
      Farming.hydrateFarmState(this, data.farming ?? null);
    }
    if (typeof ColonyZones.hydrateColonyState === 'function') {
      ColonyZones.hydrateColonyState(this, data.colony ?? null);
    }
    if (typeof SandboxFusion.hydrateSandboxFusion === 'function') {
      SandboxFusion.hydrateSandboxFusion(this, data.sandboxFusion ?? null);
    }
    if (typeof DwarfFortress.hydrateFortressState === 'function') {
      DwarfFortress.hydrateFortressState(this);
    }
    try { LivingWorld.stampTownsAndEcology?.(this); } catch (_) {}
    try { ColonySim.ensureColonySimState?.(this); } catch (_) {}
    try { CoreOverhaul.hydrateCoreOverhaul?.(this, data.coreOverhaul ?? null); } catch (_) {}
    this.research = null;
    this.worldDepth = null;
    SaveMigrator.hydrateExtensions(this, data.ext ?? null);
    // 旧档的殖民地数据也会恢复征召指令，待其加载后再清除残留战场目标。
    for (const unit of [...this.disciples, ...this.beasts]) {
      if (Number.isFinite(unit.preX) && Number.isFinite(unit.preY)) {
        restoreSiegeUnit(unit, { x: unit.preX, y: unit.preY, layer: 'surface', drafted: unit.drafted });
      }
    }
    if (typeof RealmPowers.restoreState === 'function') {
      if (data.realmPowers !== undefined && data.realmPowers !== null) {
        const rpRes = RealmPowers.restoreState(this, data.realmPowers);
        if (rpRes && rpRes.ok === false) {
          throw new Error(rpRes.error || rpRes.reason || '[LingShu] Invalid realmPowers payload');
        }
      } else {
        RealmPowers.resetState?.(this);
      }
    }
    if (typeof Strategy.hydratePendingLetters === 'function') {
      const rawLetters = data.pendingLetters ?? data.legacyDiplomacy?.pendingLetters ?? [];
      Strategy.hydratePendingLetters(this, rawLetters);
    }
    try { Entities.ensureRiftPortalPos?.(this); } catch (_) {}
    if (!this.riftPortalPos && this.worlds?.surface) {
      const ptx = this.worlds.surface.spawnX ?? 44;
      const pty = (this.worlds.surface.spawnY ?? 44) - 6;
      this.riftPortalPos = { tx: ptx, ty: pty, x: ptx * TILE_SIZE + 16, y: pty * TILE_SIZE + 16 };
    }
    this.camera.x = this.player.x; this.camera.y = this.player.y;
    if (!this.backpackSlots) this._initBackpack(!this.tutorialDone);
    else this.syncBackpack();
    this.ui?.clearToasts?.();
    this._livingVisits = null;
    this._lastLivingZoneKey = null;
    this.ui?.clearMilestones?.();
    this._clearLoopRecoveryState?.();
    this.running = true;
    this.audio.startBgm();
    this.ui.showGameHud();
    this.ui?.renderPendingLetters?.();
    if (pendingA11y) {
      this.a11y = pendingA11y;
    }
    this.applyA11ySettings();
    this._showEntryControlsGuide(5500);
    this.toast(`↺ 已成功${actionLabel}：【${this.sectName}】第 ${this.day} 日！`, 'good');
    // 仅在 showGameHud / applyA11ySettings / toast 均无异常完成后，再卸载旧叠加层并在最终收尾落盘 lingshu_a11y（彻底杜绝失败导入/读档写盘！）
    if (prevSpaceBattle) {
      try {
        endSpaceBattle({ spaceBattle: prevSpaceBattle, audio: this.audio }, false);
      } catch (err) {
        console.error('[LingShu Cleanup SpaceBattle]', err);
      }
    }
    if (prevSecretRealm) {
      try { prevSecretRealm.active = false; } catch (_) {}
      document.body.classList.remove('secret-realm-active');
    }
    if (data.realmSnap && typeof Realm?.restoreSecretRealm === 'function') {
      try { Realm.restoreSecretRealm(this, data.realmSnap); } catch (err) { console.error('[LingShu RestoreRealm]', err); }
    }
    this._observeSaveMetaStamp(data);
    this.events?.emit(STANDARD_GAME_EVENTS.SAVE_HYDRATE, {
      save: data,
      schemaVersion: data.schemaVersion || SaveMigrator.CURRENT_SAVE_SCHEMA,
      ext: data.ext || {},
      migrated: migratedSave.migrated,
      stepsApplied: migratedSave.stepsApplied,
      actionLabel,
    });
    try { Portraits.invalidateDialogueSession?.(this); } catch (_) {}
    if (pendingA11y) {
      try {
        localStorage.setItem('lingshu_a11y', JSON.stringify(this.a11y));
        if (this._pendingA11yCommitRef) this._pendingA11yCommitRef.didCommitA11yStorage = true;
      } catch (_) {}
    }
  }

  // ===== 6 槽位可视化存读档中心 API (autosave + slot1..slot5 + F5/F8 + 删除/导入/导出) =====
  getSaveSlotNames() {
    return [...SAVE_SLOTS];
  }

  getSaveSlotLabel(slot = 'autosave') {
    if (slot === 'autosave') return '自动存档';
    const m = /^slot([1-5])$/.exec(String(slot || ''));
    if (m) return `手动槽位 ${m[1]}`;
    return String(slot || 'autosave');
  }

  _extractSaveSlotSummary(slot, rawData, source = 'local', hasConflict = false) {
    const data = (rawData && typeof rawData === 'object') ? rawData : {};
    const meta = (data.meta && typeof data.meta === 'object') ? data.meta : {};
    const stamp = this.parseSaveOrderStamp(data);
    const savedAtMs = stamp.tsMs;
    let savedAtText = '';
    if (savedAtMs > 0) {
      try {
        const d = new Date(savedAtMs);
        const pad = (n) => String(n).padStart(2, '0');
        savedAtText = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      } catch (_) {}
    }
    return {
      slot,
      label: this.getSaveSlotLabel(slot),
      exists: true,
      sectName: String(data.sectName || meta.sectName || '太初天工宗').slice(0, 24),
      playerName: String(data.player?.name || meta.playerName || '林玄机').slice(0, 16),
      realm: Number.isFinite(Number(data.player?.realm))
        ? Math.max(0, Math.floor(Number(data.player.realm)))
        : (Number.isFinite(Number(meta.realm)) ? Math.max(0, Math.floor(Number(meta.realm))) : 0),
      year: Math.max(1, Math.floor(Number(data.year || meta.year || 1))),
      seasonIdx: Math.max(0, Math.min(3, Math.floor(Number(data.seasonIdx ?? meta.seasonIdx ?? 0)))),
      day: Math.max(1, Math.floor(Number(data.day || meta.day || 1))),
      era: Math.max(0, Math.floor(Number(data.era ?? meta.era ?? 0))),
      credits: Math.max(0, Math.floor(Number(data.inv?.credits ?? meta.credits ?? 0))),
      disciples: Array.isArray(data.disciples)
        ? data.disciples.length
        : Math.max(0, Math.floor(Number(meta.disciples ?? 0))),
      savedAt: typeof meta.savedAt === 'string' ? meta.savedAt : (savedAtMs > 0 ? new Date(savedAtMs).toISOString() : ''),
      savedAtMs,
      savedAtText,
      saveRev: stamp.rev,
      source,
      hasConflict: !!hasConflict,
    };
  }

  async listSaveSlots() {
    const serverBySlot = new Map();
    try {
      const res = await fetch('/api/saves', {
        headers: { 'X-Player-Id': this.getPlayerId() },
      });
      const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
      if (res.status === 404 || res.status === 405 || ct.includes('text/html')) {
        this._isStaticHost = true;
      } else if (res.ok) {
        const body = await res.json().catch(() => null);
        if (!body || body.staticHost === true) {
          this._isStaticHost = true;
        } else if (Array.isArray(body.slots)) {
          for (const entry of body.slots) {
            if (entry && typeof entry.slot === 'string' && SAVE_SLOTS.includes(entry.slot)) {
              serverBySlot.set(entry.slot, { meta: entry.meta || {} });
            }
          }
        }
      }
    } catch (_) {}

    const results = [];
    for (const slot of SAVE_SLOTS) {
      let bestData = null;
      let bestSource = 'local';
      let hasConflict = false;
      try {
        hasConflict = !!localStorage.getItem(`lingshu_save_conflict_${slot}`);
      } catch (_) {}
      try {
        const raw = localStorage.getItem(`lingshu_save_${slot}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (this._validateAndSanitizeSaveData(parsed).ok) {
            bestData = parsed;
            bestSource = 'local';
          }
        }
      } catch (_) {}
      try {
        const bakRaw = localStorage.getItem(`lingshu_save_${slot}_backup`);
        if (bakRaw) {
          const parsed = JSON.parse(bakRaw);
          if (this._validateAndSanitizeSaveData(parsed).ok && (!bestData || this._compareSaveOrder(parsed, bestData) > 0)) {
            bestData = parsed;
            bestSource = 'backup';
          }
        }
      } catch (_) {}

      const srv = serverBySlot.get(slot);
      if (srv) {
        if (!bestData) {
          bestData = srv;
          bestSource = 'server';
        } else {
          const cmp = this._compareSaveOrder(srv, bestData);
          if (cmp > 0) {
            bestData = srv;
            bestSource = 'server';
          } else if (cmp === 0 && bestSource === 'local') {
            bestSource = 'synced';
          }
        }
      }

      if (bestData) {
        results.push(this._extractSaveSlotSummary(slot, bestData, bestSource, hasConflict));
      } else {
        results.push({
          slot,
          label: this.getSaveSlotLabel(slot),
          exists: false,
          hasConflict,
        });
      }
    }
    return results;
  }

  async deleteSaveSlot(slot) {
    if (typeof slot !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/.test(slot)) {
      return { ok: false, reason: '无效存档槽位' };
    }
    // NEW-P1-03：同步推进 _slotOpGen[slot]、_saveSessionId 与 _loadRequestSeq，彻底阻断任何在途延迟读档复活刚删除的槽位！
    this._advanceSaveSession(slot);
    this._loadRequestSeq = (this._loadRequestSeq || 0) + 1;
    try { localStorage.removeItem(`lingshu_save_${slot}`); } catch (_) {}
    try { localStorage.removeItem(`lingshu_save_${slot}_backup`); } catch (_) {}
    try { localStorage.removeItem(`lingshu_save_conflict_${slot}`); } catch (_) {}

    let serverDeleted = false;
    let serverError = null;
    try {
      let res = await fetch(`/api/delete/${encodeURIComponent(slot)}`, {
        method: 'DELETE',
        headers: { 'X-Player-Id': this.getPlayerId() },
      });
      const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
      if (res.status === 405 && !ct.includes('text/html')) {
        res = await fetch(`/api/delete/${encodeURIComponent(slot)}`, {
          method: 'POST',
          headers: { 'X-Player-Id': this.getPlayerId() },
        });
      }
      const finalCt = (res.headers?.get?.('content-type') || '').toLowerCase();
      if (res.status === 404 || res.status === 405 || finalCt.includes('text/html')) {
        this._isStaticHost = true;
      } else if (res.ok) {
        const body = await res.json().catch(() => null);
        if (body?.staticHost === true) {
          this._isStaticHost = true;
        } else if (body?.ok === true) {
          serverDeleted = true;
        } else {
          serverError = body?.error || 'invalid_delete_response';
        }
      } else {
        serverError = `HTTP ${res.status}`;
      }
    } catch (err) {
      if (!this._isStaticHost) {
        serverError = err?.message || 'network_error';
      }
    }

    let ipcAttempted = false;
    let ipcDeleted = false;
    let ipcError = null;
    try {
      const delFn = window.lingshuDesktop?.deleteSave
        || window.lingshuDesktop?.save?.delete
        || window.lingshuDesktop?.steam?.cloudDelete
        || window.lingshuDesktop?.cloud?.delete;
      if (typeof delFn === 'function') {
        ipcAttempted = true;
        const resIpc = await delFn(slot);
        if (resIpc === true || resIpc?.ok === true) {
          ipcDeleted = true;
        } else {
          ipcError = resIpc?.error || 'ipc_delete_failed';
        }
      }
    } catch (err) {
      ipcAttempted = true;
      ipcError = err?.message || 'ipc_delete_error';
    }

    // 删档完成后再次推进槽代次防任何并发残留写回
    this._bumpSlotOpGen(slot);
    this._checkExistingSave().catch(() => {});

    const remoteFailed = (!this._isStaticHost && serverError !== null) || (ipcAttempted && !ipcDeleted);
    if (remoteFailed) {
      const detail = serverError || ipcError || '远端服务异常';
      this.audio?.play?.('click');
      this.toast(`[存档提示] 本地浏览器已清除【${this.getSaveSlotLabel(slot)}】，但远端删除失败（${detail}），请检查服务后重试！`, 'warn');
      return {
        ok: false,
        slot,
        partialLocalDeleted: true,
        serverDeleted,
        ipcDeleted,
        error: detail,
      };
    }

    this.audio?.play?.('click');
    this.toast(`已彻底删除【${this.getSaveSlotLabel(slot)}】及其备份与冲突副本！`, 'good');
    return { ok: true, slot, serverDeleted, ipcDeleted };
  }

  async exportSaveSlotJson(slot = 'autosave') {
    // NEW-P1-02：跨本地主档、本地备份、服务端 /api/load/<slot> 与桌面/云端全量比对，严格导出最新合法副本（与存读档中心和 loadGame 100% 同源）！
    const isValid = (d) => this._validateAndSanitizeSaveData(d).ok;
    const candidates = [];

    const readSteamCandidate = async () => {
      try {
        const deskReadStatus = window.lingshuDesktop?.steam?.cloudReadStatus || window.lingshuDesktop?.cloud?.readStatus;
        const deskReadLegacy = window.lingshuDesktop?.steam?.cloudRead || window.lingshuDesktop?.cloud?.read;
        if (typeof deskReadStatus === 'function') {
          const resSt = await deskReadStatus(slot);
          if (resSt && resSt.status === 'ok') {
            const rawPayload = resSt.raw ?? resSt.data;
            const parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
            if (isValid(parsed)) return parsed;
          }
        } else if (typeof deskReadLegacy === 'function') {
          const deskRaw = await deskReadLegacy(`lingshu_${slot}.json`);
          if (deskRaw) {
            const rawPayload = (typeof deskRaw === 'object' && deskRaw.status === 'ok') ? (deskRaw.raw ?? deskRaw.data) : deskRaw;
            const parsed = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
            if (isValid(parsed)) return parsed;
          }
        }
      } catch (_) {}
      return null;
    };

    const readHttpCandidate = async () => {
      if (this._isStaticHost) return null;
      try {
        const res = await fetch(`/api/load/${encodeURIComponent(slot)}`, {
          headers: { 'X-Player-Id': this.getPlayerId() },
        });
        const ct = (res.headers?.get?.('content-type') || '').toLowerCase();
        if (res.status === 404 || res.status === 405 || ct.includes('text/html')) {
          if (ct.includes('text/html') || res.status === 405) this._isStaticHost = true;
          return null;
        }
        if (res.ok) {
          const parsed = await res.json();
          if (parsed && parsed.staticHost === true) {
            this._isStaticHost = true;
            return null;
          }
          if (isValid(parsed)) return parsed;
        }
      } catch (_) {}
      return null;
    };

    const [steamData, httpData] = await Promise.all([readSteamCandidate(), readHttpCandidate()]);
    if (steamData) candidates.push({ source: 'steam', data: steamData });
    if (httpData) candidates.push({ source: 'http', data: httpData });

    try {
      const raw = localStorage.getItem(`lingshu_save_${slot}`);
      if (raw) {
        const p = JSON.parse(raw);
        if (isValid(p)) candidates.push({ source: 'local', data: p });
      }
    } catch (_) {}
    try {
      const bak = localStorage.getItem(`lingshu_save_${slot}_backup`);
      if (bak) {
        const p = JSON.parse(bak);
        if (isValid(p)) candidates.push({ source: 'backup', data: p });
      }
    } catch (_) {}

    let winner = null;
    for (const cand of candidates) {
      if (!winner || this._compareSaveOrder(cand.data, winner.data) > 0) {
        winner = cand;
      }
    }
    const payload = winner?.data || null;
    if (!payload) {
      this.toast(`【${this.getSaveSlotLabel(slot)}】当前为空，无法导出！`, 'warn');
      return false;
    }
    try {
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeName = String(payload.sectName || payload.meta?.sectName || 'lingshu').replace(/[\\/:*?"<>|\s]+/g, '_');
      const y = Math.max(1, Math.floor(Number(payload.year || payload.meta?.year || 1)));
      const d = Math.max(1, Math.floor(Number(payload.day || payload.meta?.day || 1)));
      a.href = url;
      a.download = `lingshu_${safeName}_${slot}_Y${y}D${d}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.audio?.play?.('click');
      this.toast(`已导出【${this.getSaveSlotLabel(slot)}】最新存档 JSON 文件！`, 'good');
      return true;
    } catch (err) {
      this.toast(`导出槽位存档失败：${err?.message || '未知错误'}`, 'warn');
      return false;
    }
  }

  async importSaveJsonToSlot(slot, jsonText, { switchToSlot = false } = {}) {
    if (typeof slot !== 'string' || !SAVE_SLOTS.includes(slot)) {
      this.toast('无效的目标存档槽位！', 'warn');
      return { ok: false, reason: 'invalid_slot' };
    }
    let parsed;
    try {
      parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    } catch (err) {
      this.toast(`导入失败（JSON 文件损坏，原槽位未受影响）：${err?.message || '格式错误'}`, 'warn');
      return { ok: false, reason: 'invalid_json' };
    }
    const check = this._validateAndSanitizeSaveData(parsed);
    if (!check.ok) {
      this.toast(`导入校验未通过（原槽位未受影响）：${check.reason}`, 'warn');
      return { ok: false, reason: check.reason };
    }

    const cleanData = JSON.parse(JSON.stringify(check.data));
    // 观测目标槽位现有时间戳：用户显式手动导入到指定槽位时，若旧戳更小或相等则分配新单调戳以允许覆盖
    let existingTarget = null;
    try {
      const prevRaw = localStorage.getItem(`lingshu_save_${slot}`);
      if (prevRaw) {
        const prevParsed = JSON.parse(prevRaw);
        if (this._validateAndSanitizeSaveData(prevParsed).ok) existingTarget = prevParsed;
      }
    } catch (_) {}
    if (existingTarget) this._observeSaveMetaStamp(existingTarget);
    this._observeSaveMetaStamp(cleanData);
    if (!cleanData.meta || typeof cleanData.meta !== 'object') cleanData.meta = {};
    if (!existingTarget || this._compareSaveOrder(cleanData, existingTarget) <= 0 || !this._hasSaveOrderMeta(this.parseSaveOrderStamp(cleanData))) {
      const stamp = this._nextSaveMetaStamp();
      cleanData.meta.savedAt = stamp.savedAt;
      cleanData.meta.savedAtMs = stamp.savedAtMs;
      cleanData.meta.saveRev = stamp.saveRev;
    }
    cleanData.meta.sectName = cleanData.sectName || cleanData.meta.sectName || '太初天工宗';
    cleanData.meta.year = cleanData.year || 1;
    cleanData.meta.seasonIdx = cleanData.seasonIdx ?? 0;
    cleanData.meta.day = cleanData.day || 1;
    cleanData.meta.era = cleanData.era || 0;
    cleanData.meta.realm = cleanData.player?.realm || 0;
    cleanData.meta.credits = Math.floor(Number(cleanData.inv?.credits) || 0);
    cleanData.meta.disciples = Array.isArray(cleanData.disciples) ? cleanData.disciples.length : 0;
    cleanData.meta.playerName = cleanData.player?.name || '林玄机';

    const postCheck = this._validateAndSanitizeSaveData(cleanData);
    if (!postCheck.ok) {
      this.toast(`导入预检未通过（原槽位未受影响）：${postCheck.reason}`, 'warn');
      return { ok: false, reason: postCheck.reason };
    }

    const finalCleanPayload = postCheck.data || cleanData;
    this._advanceSaveSession(slot);
    const saveRes = await this.saveGame(slot, {
      _frozenPayload: finalCleanPayload,
      silent: true,
      _preserveActiveSlot: true,
    });
    if (!saveRes?.ok) {
      this.toast(`导入写入【${this.getSaveSlotLabel(slot)}】失败，请稍后重试！`, 'warn');
      return { ok: false, reason: 'write_failed' };
    }

    this._checkExistingSave().catch(() => {});
    this.audio?.play?.('click');
    if (switchToSlot) {
      await this.loadGame(slot);
    } else {
      this.toast(`已导入【${cleanData.sectName}】至【${this.getSaveSlotLabel(slot)}】！（当前对局未受影响）`, 'good');
    }
    return { ok: true, slot, sectName: cleanData.sectName, day: cleanData.day };
  }

  async quickSaveF5() {
    if (!this.running || !this.player) return { ok: false, reason: 'not_running' };
    const slot = SAVE_SLOTS.includes(this.activeSaveSlot) ? this.activeSaveSlot : 'autosave';
    const isGuestCoopIsolated = !!(this._coopSaveIsolated || this._isCoopIsolatedWorld || this._inCoopIsolatedWorld || (this.multiplayer?.connected && !this.multiplayer?.isHost));
    if (isGuestCoopIsolated && slot === 'autosave') {
      this.toast('[存档保护] 当前处于联机隔离世界，已禁止 F5 覆盖单人自动存档（autosave）！', 'warn');
      return { ok: false, skipped: 'coop_guest_isolated', blocked: 'coop_guest_isolated', reason: 'coop_guest_isolated', slot };
    }
    return this.saveGame(slot, { auto: false });
  }

  returnToTitleScreen() {
    // P0-01：返回标题界面前必须先切断并作废当前联机房间，彻底防止旧房间 world_sync/事件渗透至后续单人档！
    try { Multiplayer.leaveRoom?.(this, { silent: true }); } catch (_) {}
    this._isCoopIsolatedWorld = false;
    this._inCoopIsolatedWorld = false;
    this._coopSaveIsolated = false;
    this.isHost = true;
    this._suppressGuestIndependentSpawns = false;
    this._coopWorldSeed = null;
    this._coopRoomCode = null;
    this._coopWorldId = null;
    this._sessionGen = (this._sessionGen || 1) + 1;
    this._loadRequestSeq = (this._loadRequestSeq || 0) + 1;
    try { Portraits.closeDialogue?.(this); } catch (_) {}
    try { Portraits.invalidateDialogueSession?.(this); } catch (_) {}
    this.ui?.clearToasts?.();
    this._livingVisits = null;
    this._lastLivingZoneKey = null;
    this.ui?.clearMilestones?.();
    this._clearLoopRecoveryState?.();
    this.npcDialogueOpen = false;
    this.ui?.closeModal?.();
    this._cancelQHoldWheel?.();
    this._leaveCoopVehicleGunner?.(true);
    try { Expeditions.exitRiftExpedition?.(this, 'title'); } catch (_) {}
    if (isSpaceBattleActive(this)) endSpaceBattle(this, false);
    if (Realm?.isSecretRealmActive?.(this)) Realm.extractSecretRealm?.(this, false);
    if (isPrologueActive()) skipOpeningPrologue();
    this._cancelTransientActions?.();
    this.clearBuildSelection?.();
    this.activeEvent = null;
    this.pendingLetters = [];
    try { RealmPowers.resetState?.(this); } catch (_) { this.realmPowers = null; }
    try { SandboxFusion.resetSandboxFusionState?.(this); } catch (_) { this.sandboxFusion = null; }
    if (this.activeLayer === 'siege') this.exitSiege(false);
    this.running = false;
    this.speed = 1;
    this.colonyHud?.closeArchitect(true);
    this.colonyHud?.clearSelection();
    this.tacticalBar?.barEl?.classList.add('hidden');
    this.tacticalBar?.summaryEl?.classList.add('hidden');
    document.body.classList.remove('secret-realm-active');
    for (const id of [
      'topLeftHud', 'topRightHud', 'vitalBars', 'bottomHud', 'siegeRibbon', 'cavernRibbon',
      'fishingMiniWidget', 'caravanBanner', 'festivalBanner', 'unlockBanner',
      'orbitalDescentRibbon', 'raidDirectorRibbon', 'riftWaveRibbon', 'downedBanner',
      'riftBlessingOverlay', 'radialWheelOverlay', 'edictQuickbar', 'vehicleHudBar', 'coopChatBar',
    ]) {
      document.getElementById(id)?.classList.add('hidden');
    }
    document.getElementById('titleSetupDrawer')?.classList.add('hidden');
    document.getElementById('titleMainMenu')?.classList.remove('hidden');
    document.getElementById('titleOverlay')?.classList.remove('hidden');
    if (!this.previewGame) this._initTitlePreview();
    this._checkExistingSave().catch(() => {});
    this.audio?.play?.('click');
  }

  resolveSouthPassChoice(choice = 'hold_open') {
    if (typeof PassSiege.resolveSouthPassChoice === 'function') {
      const res = PassSiege.resolveSouthPassChoice(this, choice);
      this.ui?.updateHud?.();
      if (this.ui?.currentModal === 'worldmap' || this.ui?.currentModal === 'colony') {
        this.ui.renderModal();
      }
      return res;
    }
    return { ok: false, reason: 'passSiege_not_ready' };
  }

  // ===== 基础手柄轮询支持（左摇杆移动 + A交互/攻击 + B冲刺 + X菜单 + Y绝技/超频 + LB/RB切格 + Start暂停） =====
  _pollGamepad() {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    let pads;
    try { pads = navigator.getGamepads(); } catch (_) { return; }
    const pad = pads ? Array.from(pads).find(p => p && p.connected) : null;
    const st = this._gpState;
    if (!pad) {
      if (st.connected) {
        if (Realm?.isSecretRealmActive?.(this)) {
          if (st.prevButtons[0]) Realm.handleSecretRealmMouse?.(this, 'up', this.canvas.width * 0.65, this.canvas.height * 0.5, 0);
          if (st.prevButtons[1]) Realm.handleSecretRealmMouse?.(this, 'up', this.canvas.width * 0.65, this.canvas.height * 0.5, 2);
        }
        for (const k of st.stickKeys) this.keys[k] = false;
        st.stickKeys.clear();
        st.connected = false;
        st.name = '';
        st.prevButtons = [];
      }
      return;
    }
    st.connected = true;
    st.name = pad.id || '手柄';

    const ax = Number(pad.axes?.[0] || 0);
    const ay = Number(pad.axes?.[1] || 0);
    const dead = 0.24;
    const want = new Set();
    if (ax < -dead) want.add('KeyA');
    if (ax > dead) want.add('KeyD');
    if (ay < -dead) want.add('KeyW');
    if (ay > dead) want.add('KeyS');
    for (const oldKey of st.stickKeys) {
      if (!want.has(oldKey)) this.keys[oldKey] = false;
    }
    for (const k of want) this.keys[k] = true;
    st.stickKeys = want;

    const btns = pad.buttons || [];
    const pressed = (idx) => !!(btns[idx]?.pressed);
    const justPressed = (idx) => pressed(idx) && !st.prevButtons[idx];
    const justReleased = (idx) => !pressed(idx) && !!st.prevButtons[idx];

    // 12 秒开场序章期间彻底屏蔽手柄穿透至游戏世界：仅允许 B / Start 跳过序章！
    if (isPrologueActive()) {
      for (const oldKey of st.stickKeys) this.keys[oldKey] = false;
      st.stickKeys.clear();
      if (justPressed(1) || justPressed(9)) {
        skipOpeningPrologue();
      }
      st.prevButtons = btns.map(b => !!b?.pressed);
      return;
    }

    if (!this.activeEvent && !this.npcDialogueOpen) {
      if (Realm?.isSecretRealmActive?.(this)) {
        const aimX = this.canvas.width * 0.65;
        const aimY = this.canvas.height * 0.5;
        if (justPressed(0)) Realm.handleSecretRealmMouse?.(this, 'down', aimX, aimY, 0);
        if (justReleased(0)) Realm.handleSecretRealmMouse?.(this, 'up', aimX, aimY, 0);
        if (justPressed(1)) Realm.handleSecretRealmMouse?.(this, 'down', aimX, aimY, 2);
        if (justReleased(1)) Realm.handleSecretRealmMouse?.(this, 'up', aimX, aimY, 2);
        if (justPressed(2)) {
          Realm.handleSecretRealmKeyDown?.(this, 'KeyF')
            || Realm.handleSecretRealmKeyDown?.(this, 'KeyE')
            || Realm.handleSecretRealmKeyDown?.(this, 'Enter');
        }
        if (justPressed(3)) Realm.handleSecretRealmKeyDown?.(this, 'KeyQ');
        if (justPressed(4)) Realm.handleSecretRealmKeyDown?.(this, 'KeyV');
        if (justPressed(9)) Realm.handleSecretRealmKeyDown?.(this, 'Escape');
      } else {
        if (justPressed(2)) {
          this.ui.toggleModal('inventory');
        } else if (justPressed(1)) {
          if (this.ui.hotkeyOverlayOpen) this.ui.toggleHotkeyOverlay(false);
          else if (this.ui.currentModal) this.ui.closeModal();
          else if (this.player) {
            const ang = this.player.facing || 0;
            playerQiDash(this, this.player.x + Math.cos(ang) * 140, this.player.y + Math.sin(ang) * 140);
          }
        } else if (!this.ui.currentModal) {
          if (justPressed(0)) {
            const near = this.getNearbyInteractables();
            if (near.primary) this._handleInteractKey();
            else if (this.player) {
              const ang = this.player.facing || 0;
              if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(true);
              this._withDevOneHitBuff(() => playerAttack(this, this.player.x + Math.cos(ang) * 90, this.player.y + Math.sin(ang) * 90));
              if (this._devInfiniteQiAmmo) this._syncDevInfiniteQiAmmo(true);
            }
          }
          if (justPressed(3)) this._handleBeastSkillKey();
          if (justPressed(4)) this.selectHotbar((this.activeHotbar + 9) % 10);
          if (justPressed(5)) this.selectHotbar((this.activeHotbar + 1) % 10);
          if (justPressed(9)) this.setSpeed(this.speed === 0 ? 1 : 0);
        }
      }
    }
    st.prevButtons = btns.map(b => !!b?.pressed);
  }

  // ===== 主循环 (60FPS · v3.3.1 P0 三连同源异常熔断 + 独立恢复覆层 + 单一 rAF 保底) =====
  _extractLoopErrorSignature(err) {
    const rawMsg = (err && typeof err === 'object' && 'message' in err) ? err.message : err;
    const message = String(rawMsg ?? 'Unknown loop error').trim().slice(0, 240) || 'Unknown loop error';
    const rawStack = (err && typeof err === 'object' && typeof err.stack === 'string') ? err.stack : '';
    const stackLines = rawStack.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const frameLine = stackLines.find(l => l.startsWith('at ') || l.includes('@') || /:\d+:\d+/.test(l))
      || stackLines[1]
      || stackLines[0]
      || '';
    const firstFrame = frameLine.slice(0, 240);
    return {
      signature: `${message}\n${firstFrame}`,
      message,
      firstFrame,
      stack: rawStack ? rawStack.slice(0, 2400) : message,
    };
  }

  _clearLoopRecoveryState() {
    this._loopErrorState = { lastSig: null, consecutiveCount: 0, suspended: false, lastDiagnostic: null };
    this._autosaveSuspended = false;
    this._hideLoopRecoveryOverlay();
  }

  _hideLoopRecoveryOverlay() {
    if (this._loopRecoveryEl) {
      try { this._loopRecoveryEl.remove(); } catch (_) {}
      this._loopRecoveryEl = null;
    }
    if (typeof document !== 'undefined') {
      const existing = document.querySelector('[data-ls-loop-recovery="1"]');
      if (existing) {
        try { existing.remove(); } catch (_) {}
      }
    }
  }

  _showLoopRecoveryOverlay(diag) {
    if (typeof document === 'undefined' || !document.body) return;
    this._hideLoopRecoveryOverlay();
    const overlay = document.createElement('div');
    overlay.id = 'lsLoopRecoveryOverlay';
    overlay.dataset.lsLoopRecovery = '1';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = [
      'position:fixed', 'inset:0', 'z-index:999999',
      'display:flex', 'align-items:center', 'justify-content:center',
      'background:rgba(10,12,18,0.86)', 'backdrop-filter:blur(4px)',
      'padding:20px', 'font-family:system-ui,-apple-system,"Microsoft YaHei",sans-serif',
      'color:#f1f5f9',
    ].join(';');

    const card = document.createElement('div');
    card.style.cssText = [
      'width:min(560px, 94vw)', 'background:#161b26',
      'border:2px solid #e6bc66', 'border-radius:8px',
      'box-shadow:0 18px 48px rgba(0,0,0,0.65)', 'padding:20px 22px',
    ].join(';');

    const title = document.createElement('div');
    title.style.cssText = 'font-size:18px;font-weight:700;color:#fbbf24;margin-bottom:8px;';
    title.textContent = '[熔断保护] 主循环异常熔断保护已触发';

    const desc = document.createElement('div');
    desc.style.cssText = 'font-size:13px;line-height:1.55;color:#cbd5e1;margin-bottom:12px;';
    desc.textContent = '检测到连续 3 帧出现相同运行期异常。为防止损坏存档，已自动暂停模拟与自动存档并清空输入。您可以复制诊断信息或立即读取上次安全存档恢复游玩。';

    const diagPayload = JSON.stringify(diag || {}, null, 2);
    const pre = document.createElement('pre');
    pre.style.cssText = [
      'margin:0 0 14px 0', 'padding:10px 12px', 'max-height:180px', 'overflow:auto',
      'background:#0b0f17', 'border:1px solid rgba(148,163,184,0.28)', 'border-radius:4px',
      'font-family:ui-monospace,Consolas,monospace', 'font-size:11.5px', 'line-height:1.45',
      'color:#fda4af', 'white-space:pre-wrap', 'word-break:break-all',
    ].join(';');
    pre.textContent = `错误: ${diag?.message || 'Unknown error'}\n栈帧: ${diag?.firstFrame || '(无堆栈)'}\n图层: ${diag?.layer || 'surface'} · 第${diag?.year || 1}年 第${diag?.day || 1}日 · 连续触发 ${diag?.count || 3} 次`;

    const statusLine = document.createElement('div');
    statusLine.style.cssText = 'font-size:12px;color:#38f9d7;min-height:18px;margin-bottom:10px;';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:10px;flex-wrap:wrap;justify-content:flex-end;';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.dataset.action = 'copy-diagnostic';
    copyBtn.textContent = '复制诊断信息';
    copyBtn.style.cssText = [
      'padding:8px 14px', 'border-radius:4px', 'border:1px solid #64748b',
      'background:#1e293b', 'color:#f8fafc', 'font-size:13px', 'font-weight:600', 'cursor:pointer',
    ].join(';');
    copyBtn.addEventListener('click', async () => {
      try {
        if (navigator?.clipboard?.writeText) {
          await navigator.clipboard.writeText(diagPayload);
        } else {
          const ta = document.createElement('textarea');
          ta.value = diagPayload;
          ta.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        statusLine.textContent = '诊断信息已复制到剪贴板。';
        statusLine.style.color = '#38f9d7';
      } catch (_) {
        statusLine.textContent = '浏览器拦截了自动复制，请手动选中上方报错信息。';
        statusLine.style.color = '#fbbf24';
      }
    });

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.dataset.action = 'load-last-good-save';
    loadBtn.textContent = '读取上次安全存档';
    loadBtn.style.cssText = [
      'padding:8px 16px', 'border-radius:4px', 'border:1px solid #e6bc66',
      'background:#92400e', 'color:#fef3c7', 'font-size:13px', 'font-weight:700', 'cursor:pointer',
    ].join(';');
    loadBtn.addEventListener('click', async () => {
      loadBtn.disabled = true;
      statusLine.textContent = '正在读取上次安全存档...';
      statusLine.style.color = '#fde047';
      const primarySlot = this.activeSaveSlot || 'autosave';
      const slotsToTry = primarySlot === 'autosave' ? ['autosave'] : [primarySlot, 'autosave'];
      let loaded = false;
      for (const s of slotsToTry) {
        try {
          const ok = await this.loadGame(s);
          if (ok) { loaded = true; break; }
        } catch (_) {}
      }
      if (loaded) {
        this._clearLoopRecoveryState();
      } else {
        loadBtn.disabled = false;
        statusLine.textContent = '未找到可恢复的有效存档，请导出/导入外部存档或刷新页面开启新局。';
        statusLine.style.color = '#fca5a5';
      }
    });

    btnRow.append(copyBtn, loadBtn);
    card.append(title, desc, pre, statusLine, btnRow);
    overlay.appendChild(card);
    document.body.appendChild(overlay);
    this._loopRecoveryEl = overlay;
  }

  _handleLoopFrameException(err) {
    if (!this._loopErrorState) {
      this._loopErrorState = { lastSig: null, consecutiveCount: 0, suspended: false, lastDiagnostic: null };
    }
    const st = this._loopErrorState;
    const info = this._extractLoopErrorSignature(err);
    if (st.lastSig === info.signature) {
      st.consecutiveCount += 1;
    } else {
      st.lastSig = info.signature;
      st.consecutiveCount = 1;
    }
    const errNow = performance.now();
    if (st.consecutiveCount === 1 || st.consecutiveCount === 3 || !this._lastLoopGuardLogAt || errNow - this._lastLoopGuardLogAt > 1500) {
      this._lastLoopGuardLogAt = errNow;
      console.error(`[LoopGuard strike ${st.consecutiveCount}/3]`, err);
    }
    st.lastDiagnostic = {
      time: new Date().toISOString(),
      count: st.consecutiveCount,
      message: info.message,
      firstFrame: info.firstFrame,
      stack: info.stack,
      layer: this.activeLayer || 'surface',
      year: this.year || 1,
      day: this.day || 1,
      era: this.era || 0,
      controlMode: this.controlMode || 'rpg',
      activeSaveSlot: this.activeSaveSlot || 'autosave',
    };
    if (st.consecutiveCount >= 3 && !st.suspended) {
      st.suspended = true;
      this._autosaveSuspended = true;
      // 清空全部实时输入，防止恢复后粘连移动或误触发攻击/框选
      if (this.keys && typeof this.keys === 'object') {
        for (const k of Object.keys(this.keys)) this.keys[k] = false;
      }
      if (this.mouse && typeof this.mouse === 'object') {
        this.mouse.down = false;
        this.mouse.rightDown = false;
      }
      this._resetSwordCharge?.();
      this._cancelQHoldWheel?.();
      this.boxSelect = null;
      this._showLoopRecoveryOverlay(st.lastDiagnostic);
    }
  }

  loop(now) {
    try {
      if (this._loopErrorState?.suspended) return;
      this._stepLoopFrame(now);
      if (this._loopErrorState && this._loopErrorState.consecutiveCount > 0) {
        this._loopErrorState.consecutiveCount = 0;
        this._loopErrorState.lastSig = null;
      }
    } catch (err) {
      this._handleLoopFrameException(err);
    } finally {
      requestAnimationFrame((t) => this.loop(t));
    }
  }

  _stepLoopFrame(now) {
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.running && this.previewGame) {
      const pg = this.previewGame;
      if (pg.paint) {
        this._syncGpuCanvasVisibility(true);
        const t0 = performance.now();
        if (pg.paint(this.renderer, rawDt, this.a11y?.lowFx)) this._recordFrameMetrics(now, performance.now() - t0);
        return;
      }
      // 标题界面实时像素宗门昼夜微缩画卷（镜头轻偏右，把右侧 68%+ 完整留给宗门灯火与灵兽流萤！）
      pg.elapsed += rawDt;
      pg.timeOfDay = 17.6 + Math.sin(pg.elapsed * 0.14) * 2.2;
      pg.camera.x = pg.centerX - 68 + Math.cos(pg.elapsed * 0.20) * 125;
      pg.camera.y = pg.centerY + Math.sin(pg.elapsed * 0.15) * 72;
      pg.player.walkAnim = pg.elapsed * 4;
      for (let i = 0; i < pg.beasts.length; i++) {
        const b = pg.beasts[i];
        const ang = pg.elapsed * (0.45 + i * 0.2) + i * 2.2;
        b.x = pg.centerX + Math.cos(ang) * (105 + i * 35);
        b.y = pg.centerY + Math.sin(ang) * (70 + i * 20);
      }
      try {
        this._syncGpuCanvasVisibility(false);
        Factory.updateFactory(pg, rawDt);
        const _r0 = performance.now();
        this.renderer.render(pg, rawDt);
        this._recordFrameMetrics(now, performance.now() - _r0);
      } catch (_) {}
      return;
    }

    if (this.running) {
      const devScale = Math.max(0.05, Math.min(20, Number(this._devTimeScale) || 1.0));
      const exclusiveDevScale = Math.max(0.1, Math.min(8, devScale));

      // 360° 深空仙舟星舰大战全屏独占循环（跳过地面逻辑与地面渲染，保留成就与音频系统）
      if (isSpaceBattleActive(this)) {
        this._syncGpuCanvasVisibility(true);
        document.body.classList.remove('secret-realm-active');
        if (this._lastWeatherAmbience && this._lastWeatherAmbience !== 'clear') {
          this._lastWeatherAmbience = 'clear';
          this.audio?.setWeatherAmbience?.('clear');
        }
        this.elapsed += rawDt;
        if (this.canvas.width !== window.innerWidth || this.canvas.height !== window.innerHeight) {
          this.canvas.width = window.innerWidth;
          this.canvas.height = window.innerHeight;
        }
        updateSpaceBattle(this, rawDt * exclusiveDevScale);
        try {
          Multiplayer.updateMultiplayer?.(this, rawDt);
          NetAuthority.tickNetAuthority?.(this, rawDt);
        } catch (_) {}
        const _r0 = performance.now();
        renderSpaceBattle(this.renderer.ctx, this.canvas, this);
        this._recordFrameMetrics(now, performance.now() - _r0);
        return;
      }

      // v2.6 程序化肉鸽秘境独立独占循环（入场强清地表预警/弹幕/垂钓、冻结地表 elapsed 与连招计时器、切 realm 配乐）
      const inSecretRealm = !!Realm?.isSecretRealmActive?.(this);
      document.body.classList.toggle('secret-realm-active', inSecretRealm);
      if (inSecretRealm) {
        this._syncGpuCanvasVisibility(true);
        if (!this._wasInSecretRealm) {
          this._wasInSecretRealm = true;
          this._cancelTransientActions();
          this.telegraphs = [];
          this.projectiles = [];
          this.fishingMini = null;
          document.getElementById('fishingMiniWidget')?.classList.add('hidden');
        }
        if (this._lastWeatherAmbience && this._lastWeatherAmbience !== 'clear') {
          this._lastWeatherAmbience = 'clear';
          this.audio?.setWeatherAmbience?.('clear');
        }
        if (typeof this.audio?.setMood === 'function' && this._lastAudioMood !== 'realm') {
          this._lastAudioMood = 'realm';
          this.audio.setMood('realm');
        }
        if (this.canvas.width !== window.innerWidth || this.canvas.height !== window.innerHeight) {
          this.canvas.width = window.innerWidth;
          this.canvas.height = window.innerHeight;
        }
        this._pollGamepad();
        Realm.updateSecretRealm?.(this, rawDt * exclusiveDevScale);
        try {
          Multiplayer.updateMultiplayer?.(this, rawDt);
          NetAuthority.tickNetAuthority?.(this, rawDt);
        } catch (_) {}
        const _r0 = performance.now();
        Realm.renderSecretRealm?.(this.renderer.ctx, this.canvas, this);
        this._recordFrameMetrics(now, performance.now() - _r0);
        return;
      }
      this._wasInSecretRealm = false;
      this._syncGpuCanvasVisibility(false);

      this._pollGamepad();

      // Shift 潜行/蹲伏状态实时同步
      if (this.player) {
        this.player.stealth = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
      }

      // #30 暂停/弹窗/选赐福/濒死/死亡时立即取消 Q 长按轮盘
      if ((this._qHoldState?.down || this.ui?.radialWheelOpen) && !this._canUseQHoldWheel()) {
        this._cancelQHoldWheel();
      }

      // 重击微顿帧（hitstop）：兼容 hitstopTimer 与 hitStopTimer，仅衰减顿帧计时与保留渲染
      const hitStopNow = Math.max(Number(this.hitstopTimer) || 0, Number(this.hitStopTimer) || 0);
      const inHitstop = hitStopNow > 0;
      if (inHitstop) {
        const nextHs = Math.max(0, hitStopNow - rawDt);
        this.hitstopTimer = nextHs;
        this.hitStopTimer = nextHs;
      }

      // 跨层防御不变量：即使在暂停或调试瞬移切层时，也彻底清零预警/弹幕/垂钓残留
      if (this._lastSimLayer && this._lastSimLayer !== this.activeLayer) {
        this.telegraphs = [];
        this.projectiles = [];
        if (this.fishingMini) {
          this.fishingMini = null;
          document.getElementById('fishingMiniWidget')?.classList.add('hidden');
        }
      }
      this._lastSimLayer = this.activeLayer;

      const radialSlowMo = this.ui?.radialWheelOpen ? 0.25 : 1.0;
      const simBlocked = Boolean(
        this.hasBlockingModal ||
        this.ui?.isRiftBlessingPickerOpen?.() ||
        this.activeEvent ||
        this.npcDialogueOpen ||
        inHitstop ||
        isPrologueActive()
      );
      let totalSimDt = 0;
      if (!simBlocked) {
        if (this.speed === 0 && (this._devStepFrames || 0) > 0) {
          this._devStepFrames = Math.max(0, Math.floor(this._devStepFrames) - 1);
          totalSimDt = 1 / 60;
        } else {
          totalSimDt = rawDt * this.speed * devScale * radialSlowMo;
        }
      }
      const simDt = Math.min(0.05, totalSimDt);
      this.elapsed += rawDt;

      // 相机控制（RPG 跟随主角 / 上帝模式 WASD 自由漫游）
      if (this.controlMode === 'rpg') {
        this.camera.x += (this.player.x - this.camera.x) * Math.min(1, rawDt * 8);
        this.camera.y += (this.player.y - this.camera.y) * Math.min(1, rawDt * 8);
      } else {
        const panSpd = (360 / this.camera.zoom) * rawDt;
        if (this.keys['KeyW'] || this.keys['ArrowUp']) this.camera.y -= panSpd;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) this.camera.y += panSpd;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) this.camera.x -= panSpd;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) this.camera.x += panSpd;
      }

      // 钓鱼小游戏更新（优先 v2.5 竖排浮标，兼容旧版横条；对话/弹窗/暂停期间暂停推进，收杆后 380ms 防 Space 误暂停）
      if (this.activeLayer === 'siege') {
        containSiegeCamera(this.camera, this.worlds.siege, this.renderer._viewW || window.innerWidth,
          this.renderer._viewH || window.innerHeight, this.controlMode === 'colony');
      }
      // 指针不动时，走位、相机平移和缩放同样改变瞄准格。
      if (this.hoverTile) this._updateMouseWorld();

      const fishWasActive = !!this.fishingMini?.active;
      if (fishWasActive) {
        if (!this.hasBlockingModal && !this.activeEvent && !this.npcDialogueOpen && this.speed > 0) {
          if (typeof Entities.updateFishingMinigame === 'function') {
            Entities.updateFishingMinigame(this, rawDt);
          }
        }
        if (!this.fishingMini?.active) {
          this._fishingSpaceGuardUntil = performance.now() + 380;
        }
        this.ui?.updateFishingMini?.();
      } else if (this.ui?._fishingMiniVisible) {
        this.ui.updateFishingMini();
      }
      if (this.fishing.active) {
        this.fishing.pos += this.fishing.dir * rawDt * 125;
        if (this.fishing.pos >= 98) { this.fishing.pos = 98; this.fishing.dir = -1; }
        if (this.fishing.pos <= 0) { this.fishing.pos = 0; this.fishing.dir = 1; }
        const curEl = document.getElementById('fishCursor');
        if (curEl) curEl.style.left = `${this.fishing.pos}%`;
      }

      // v3.3.0 筑基+ 长按左键累计青莲剑气蓄力（松开 >=0.35s 释放横斩剑气；暂停/弹窗/倒地立即归零）
      if (this.mouse.down && this._leftChargeArmed && simDt > 0 && this._canChargeSwordWave()) {
        this.player.chargeTime = Math.min(2.5, (Number(this.player.chargeTime) || 0) + simDt);
        this.player.chargeRatio = Math.max(0, Math.min(1, (this.player.chargeTime - 0.1) / 0.25));
      } else if (this.player && ((this.player.chargeTime || 0) > 0 || (this.player.chargeRatio || 0) > 0)) {
        this._resetSwordCharge();
      }

      // 连续左键攻击、副驾炮塔连射或连铺传送带/神行青石砖
      if (this.mouse.down && simDt > 0 && !this.hasBlockingModal && !this.activeZoneTool && !this.zoneDrag && !this.boxSelect && !this.tacticalBar?.pendingTargetKind && !this.ui.radialWheelOpen && !this.ui.isRiftBlessingPickerOpen?.() && !this.fishingMini?.active) {
        if (this._getConfirmedGunnerSeat?.()) {
          this._fireCoopGunnerTurret(this.mouse.worldX, this.mouse.worldY);
        } else if (this.buildSelection === 'belt' || this.buildSelection === 'stone_floor') this._placeBuildingAtHover();
        else if (!this.buildSelection && this.controlMode === 'rpg' && this.getActiveSlot()?.type === 'weapon') {
          const holdingChargeStance = this._leftChargeArmed && (this.player?.chargeTime || 0) >= 0.12 && this._canChargeSwordWave();
          if (!holdingChargeStance) {
            this._attackWithCoopSync(this.mouse.worldX, this.mouse.worldY);
          }
        }
      }

      // 衰减镜头震动、受击红晕与主角动作动画
      if (this.screenShake > 0) this.screenShake = Math.max(0, this.screenShake - rawDt * 24);
      if (this.damageVignette > 0) {
        if (this.a11y?.reducedFlash && this.damageVignette > 0.28) this.damageVignette = 0.28;
        this.damageVignette = Math.max(0, this.damageVignette - rawDt * 1.45);
      }
      if (this.player) {
        if (this.player.hitFlash > 0) this.player.hitFlash = Math.max(0, this.player.hitFlash - rawDt);
        if (this.player.actionAnim) {
          this.player.actionAnim.timer -= rawDt;
          if (this.player.actionAnim.timer <= 0) this.player.actionAnim = null;
        }
      }

      if (totalSimDt > 0) {
        if (this._devInfiniteQiAmmo) {
          this._syncDevInfiniteQiAmmo(Boolean((this.player?.attackBuffer || 0) > 0));
        }
        const prevPx = this.player.x;
        const prevPy = this.player.y;
        this._withDevOneHitBuff(() => updatePlayer(this, simDt));
        if (this._devInfiniteQiAmmo) {
          this._syncDevInfiniteQiAmmo(false);
        }

        // 脚步扬尘微粒（每 ~0.22s 随地形色飘起轻尘）
        const movedDist = Math.hypot(this.player.x - prevPx, this.player.y - prevPy);
        if (movedDist > 0.6 && this.player.researchingBench) {
          ResearchSystem.stopPlayerResearch(this, false);
        }
        if (movedDist > 0.6 && !this.player.seatedAtPalace) {
          this._footstepTimer = (this._footstepTimer || 0) + rawDt;
          if (this._footstepTimer >= 0.22) {
            this._footstepTimer = 0;
            const cw = this.getCurrentWorld();
            const gnd = this._getTile(cw, Math.floor(this.player.x / TILE_SIZE), Math.floor(this.player.y / TILE_SIZE), false)?.ground;
            const dustCol = this.player.mountId ? '#7de8d2'
              : (gnd === 'snow' || gnd === 'tundra') ? '#dbeafe'
              : (gnd === 'road' || gnd === 'siege_stone' || gnd === 'stone' || gnd === 'ruin_floor') ? '#c4b8a6'
              : '#b5a07a';
            this.spawnParticles(this.player.x, this.player.y + 9, dustCol, 2, { gravity: 90, vyBias: -24, size: 2, speed: 0.35 });
          }
        } else {
          this._footstepTimer = 0.14;
        }

        const suppressGuestSpawns = Boolean(
          this._suppressGuestIndependentSpawns
          || !NetAuthority.isAuthoritativeHost(this)
        );
        const stepCount = totalSimDt > 0.05 ? Math.min(10, Math.ceil(totalSimDt / 0.05)) : 1;
        const subDt = stepCount > 1 ? Math.min(0.05, totalSimDt / stepCount) : totalSimDt;
        for (let _simStep = 0; _simStep < stepCount; _simStep++) {
          Ranching.updateRanching(this, subDt);
          try { DwarfFortress.updateFortress?.(this, subDt); } catch (_) {}
          if (!suppressGuestSpawns) {
            try { LivingWorld.updateLivingWorld?.(this, subDt); } catch (_) {}
            try { ColonySim.updateColonySim?.(this, subDt); } catch (_) {}
          }
          try { ResearchSystem.updateResearchSystem?.(this, subDt); } catch (_) {}
          try { WorldDepthAndAi.updateWonderSanctuaries?.(this, subDt); } catch (_) {}
          try { CoreOverhaul.updateCoreOverhaul?.(this, subDt); } catch (_) {}
          if (!suppressGuestSpawns) {
            updateDisciples(this, subDt);
            try { Kinship.updateDiscipleKinship?.(this, subDt); } catch (_) {}
          }
          updateBeasts(this, subDt);
          try { Anatomy.updateAnatomy?.(this, subDt); } catch (_) {}
          try { ScavengeMod.updateScavengeMod?.(this, subDt); } catch (_) {}
          try { Vehicles.updateVehicles?.(this, subDt, { keys: this.keys, emitSoundWave: this.emitSoundWave }); } catch (_) {}
          if (this._gunnerFireCd > 0) this._gunnerFireCd = Math.max(0, this._gunnerFireCd - subDt);
          // #27 仅当收到房主 gunner_seat_ack 后（mp.gunnerVehicleId 已确认）才同步炮手坐标；司机离席/断线立即清退
          const confirmedSeat = this._getConfirmedGunnerSeat?.();
          if (confirmedSeat && confirmedSeat.driver && this.player) {
            this.player.x = confirmedSeat.driver.x;
            this.player.y = confirmedSeat.driver.y;
          } else if (this._gunnerVehiclePeer) {
            this._leaveCoopVehicleGunner(true);
          }
          try { Expeditions.updateExpedition?.(this, subDt); } catch (_) {}
          const power = Factory.computePowerSnapshot(this, subDt);
          if (this._devOneHitKill && Array.isArray(this.projectiles) && this.projectiles.length > 0) {
            for (let pi = 0; pi < this.projectiles.length; pi++) {
              const proj = this.projectiles[pi];
              if (proj && proj.from === 'player' && !proj.isRemote && Number(proj.dmg) < 999999) {
                proj.dmg = 999999;
              }
            }
          }
          updateCombatAndEnemies(this, subDt);
          if (!suppressGuestSpawns) {
            Factory.updateFactory(this, subDt, power);
          }
          // updateSectFormation 读取 game.power；战损使电网重算时使用最新快照。
          Formation.updateSectFormation(this, subDt, this.power);
          try { Ecology.updateBasinEcology?.(this, subDt); } catch (_) {}
          if (!suppressGuestSpawns) {
            try { PassSiege.updatePassSieges?.(this, subDt); } catch (_) {}
          }
          try { Megastructures.updateMegastructures?.(this, subDt); } catch (_) {}
          if (!suppressGuestSpawns) {
            try { OrbitalDescent.updateOrbitalDescent?.(this, subDt); } catch (_) {}
            try { RaidDirector.updateRaidDirector?.(this, subDt); } catch (_) {}
          }
          try { SandboxFusion.updateSandboxFusion?.(this, subDt); } catch (_) {}
          const prevSimDay = this.day;
          if (!suppressGuestSpawns) {
            updateWorldTimeAndEconomy(this, subDt);
          } else {
            // 客机平滑推进本地视觉昼夜时辰（权威日期/季节/血月/入侵由房主同步），严禁客机独立摇骰生成血月与敌袭
            this.timeOfDay = ((Number(this.timeOfDay) || 8) + subDt * 0.25) % 24;
          }
          const isNewDawnDay = this.day !== prevSimDay;
          try {
            ArtisanMachines.updateArtisanMachines(this, subDt);
            ArtisanMachines.updateSprinklersAndScarecrows(this, subDt, isNewDawnDay ? { forceDawn: true } : undefined);
          } catch (_) {}
          if (
            _simStep + 1 < stepCount &&
            (this.hasBlockingModal || this.activeEvent || this.npcDialogueOpen || this.ui?.isRiftBlessingPickerOpen?.())
          ) {
            break;
          }
        }
        if (this.openingDropPods?.length || this.openingScorchMarks?.length) {
          this._updateOpeningDropPods(rawDt);
        }
        evaluateUltimateQuest(this);

        // 每 2 个游戏日自动存档一次（围城使用返程投影，客机隔离世界/晋升新房主隔离世界和异常熔断期间禁止写入）
        const isGuestCoop = !!(this._coopSaveIsolated || this._isCoopIsolatedWorld || this._inCoopIsolatedWorld || (this.multiplayer?.connected && !this.multiplayer?.isHost));
        if (!isGuestCoop && !this._autosaveSuspended && this.day >= (this._lastAutoSaveDay || 1) + 2) {
          this._lastAutoSaveDay = this.day;
          this.saveGame('autosave', { auto: true });
        }

        const curW = this.getCurrentWorld();
        if (curW) {
          this.currentBiomeName = getBiomeName(
            curW,
            Math.floor(this.player.x / TILE_SIZE),
            Math.floor(this.player.y / TILE_SIZE)
          );
        }
        if (this._devInfiniteQiAmmo) {
          this._syncDevInfiniteQiAmmo(false);
        }
      }

      // 更新特效、凌波残影、物理弹跳/飘落粒子与飘字
      for (let i = this.effects.length - 1; i >= 0; i--) {
        this.effects[i].life -= rawDt;
        if (this.effects[i].life <= 0) this.effects.splice(i, 1);
      }
      for (let i = this.afterimages.length - 1; i >= 0; i--) {
        this.afterimages[i].life -= rawDt;
        if (this.afterimages[i].life <= 0) this.afterimages.splice(i, 1);
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        if (pt.gravity) {
          pt.vy += pt.gravity * rawDt;
          if (pt.flutter) {
            pt.vx += Math.sin(this.elapsed * 9 + (pt.phase || 0)) * 45 * rawDt;
            if (pt.vy > 42) pt.vy = 42;
          }
        }
        pt.x += pt.vx * rawDt;
        pt.y += pt.vy * rawDt;
        if (pt.gravity && !pt.flutter && pt.groundY !== undefined && pt.y > pt.groundY && pt.vy > 0) {
          pt.y = pt.groundY;
          pt.vy *= -0.36;
          pt.vx *= 0.68;
        }
        pt.life -= rawDt;
        if (pt.life <= 0) this.particles.splice(i, 1);
      }
      stepReceipts(this, rawDt, this.ui?.receiptRail);
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const ft = this.floats[i];
        ft.y -= 28 * rawDt; ft.life -= rawDt;
        if (ft.life <= 0) this.floats.splice(i, 1);
      }

      try {
        Multiplayer.updateMultiplayer?.(this, rawDt);
        NetAuthority.tickNetAuthority?.(this, rawDt);
      } catch (_) {}
      // 若补给箱通过远程弹道/近战在 entities.js 内部爆开授武，实时同步入背包快捷栏
      if (Array.isArray(this.ownedWeapons) && this.ownedEquip && this.ownedWeapons.some(w => EQUIPMENT.weapons?.[w] && !this.ownedEquip.includes(w))) {
        this.syncBackpack();
        this.ui?.renderHotbar?.();
      }
      const _renderStart = performance.now();
      this.renderer.render(this, rawDt);
      this._recordFrameMetrics(now, performance.now() - _renderStart);

      this.hudTick += rawDt;
      if (this.hudTick >= 0.16) {
        this.hudTick = 0;
        // UIManager.updateHud 已刷新两个控制器，独立运行时才直接驱动。
        if (this.ui?.updateHud) this.ui.updateHud();
        else {
          this.colonyHud?.update(now);
          this.tacticalBar?.update(this);
        }
        // 环境天气雨声/春雷分层音频同步（仅地表生效，入洞/攻城静音雨景）
        if (typeof this.audio?.setWeatherAmbience === 'function') {
          const ambId = this.activeLayer === 'surface' ? (this.weather?.id || 'clear') : 'clear';
          if (this._lastWeatherAmbience !== ambId) {
            this._lastWeatherAmbience = ambId;
            this.audio.setWeatherAmbience(ambId);
          }
        }
        // 动态语境自适应古风配乐切换（昼/夜/佳节/矿洞/战斗/Boss三阶段/攻城Boss三阶段）
        if (typeof this.audio?.setMood === 'function') {
          let mood = 'day';
          let landBossPhase = 1;
          const curEn = this.getCurrentEnemies();
          if (this.activeLayer === 'siege') {
            mood = 'siege';
            const siegeBoss = curEn.find(e => e && e.hp > 0 && e.isBoss);
            if (siegeBoss) {
              const hpRatio = (Number(siegeBoss.maxHp) > 0) ? (Number(siegeBoss.hp) / Number(siegeBoss.maxHp)) : 1;
              landBossPhase = hpRatio > 0.66 ? 1 : (hpRatio > 0.33 ? 2 : 3);
            }
          } else if (this.activeLayer === 'surface' && OrbitalDescent.isOrbitalDescentActive?.(this)) {
            mood = 'cosmic_descent';
            const odInfo = OrbitalDescent.getOrbitalDescentHudInfo?.(this);
            if (odInfo && odInfo.totalEnemyMaxHp > 0 && odInfo.enemyShipCount > 0) {
              const hpRatio = odInfo.totalEnemyHp / odInfo.totalEnemyMaxHp;
              landBossPhase = hpRatio > 0.66 ? 1 : (hpRatio > 0.33 ? 2 : 3);
            } else if (this.orbitalDescent?.phase === 'climax') {
              landBossPhase = 3;
            } else if (this.orbitalDescent?.phase === 'engagement') {
              landBossPhase = 2;
            }
          } else {
            const activeGuardian = curEn.find(e => e && e.hp > 0 && e.aggro && (e.isGuardian || (typeof e.typeId === 'string' && e.typeId.startsWith('guardian_'))) && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 760);
            const activeBoss = !activeGuardian ? curEn.find(e => e && e.hp > 0 && e.isBoss && (e.aggro || !Entities.isTerritorialBoss(e)) && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 560) : null;
            if (activeGuardian) {
              mood = 'guardian';
              const hpRatio = (Number(activeGuardian.maxHp) > 0) ? (Number(activeGuardian.hp) / Number(activeGuardian.maxHp)) : 1;
              landBossPhase = hpRatio > 0.66 ? 1 : (hpRatio > 0.33 ? 2 : 3);
            } else if (activeBoss) {
              mood = 'boss';
              const hpRatio = (Number(activeBoss.maxHp) > 0) ? (Number(activeBoss.hp) / Number(activeBoss.maxHp)) : 1;
              landBossPhase = hpRatio > 0.66 ? 1 : (hpRatio > 0.33 ? 2 : 3);
            } else if (this.isBloodMoon) {
              mood = 'combat';
            } else {
              const hasCombat = curEn.some(e => e && e.hp > 0 && (e.aggro && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 340));
              if (hasCombat) mood = 'combat';
              else if (this.activeLayer === 'cavern') mood = 'cavern';
              else if (this.activeLayer === 'surface' && (Strategy.getActiveFestival?.(this) || this.festivalActive)) mood = 'festival';
              else if (this.timeOfDay < 6 || this.timeOfDay >= 19.5) mood = 'night';
            }
          }
          if (this._lastAudioMood !== mood) {
            this._lastAudioMood = mood;
            this.audio.setMood(mood);
          }
          if (typeof this.audio?.setBossPhase === 'function') {
            const targetPhase = (mood === 'boss' || mood === 'siege' || mood === 'guardian' || mood === 'cosmic_descent') ? landBossPhase : 1;
            if (this._lastBossPhase !== targetPhase) {
              this._lastBossPhase = targetPhase;
              this.audio.setBossPhase(targetPhase);
            }
          }
        }
      }
    }
  }
}

if (typeof window !== 'undefined') window.game = new LingShuGame();
