// 灵枢纪元：万象宗门 — 主游戏引擎入口与输入/存档/状态循环
import {
  TILE_SIZE, ITEMS, CROPS, BUILDINGS, EQUIPMENT, WEATHERS,
  INITIAL_SETTLEMENTS, BEAST_SPECIES, TUTORIAL_CHAPTERS
} from './config.js';
import * as Config from './config.js';
import { PixelSpriteBank } from './sprites.js';
import { SoundEngine } from './audio.js';
import { PixelRenderer } from './renderer.js';
import { createSurfaceWorld, createCavernWorld, createSiegeWorld, getBiomeName } from './world.js';
import * as World from './world.js';
import { updateFactory, getAssemblerRecipe, ASSEMBLER_RECIPES } from './factory.js';
import * as Factory from './factory.js';
import {
  createDisciple, createEnemy, spawnInitialEcosystem, updatePlayer,
  updateDisciples, updateBeasts, updateCombatAndEnemies, playerAttack,
  playerQiDash, fireTranqDart, harvestCropTile, mineResourceTile,
  lootRuinTile, feedOrTameBeast
} from './entities.js';
import * as Entities from './entities.js';
import {
  initMarketPrices, updateWorldTimeAndEconomy,
  ALL_UNLOCK_KEYS, isSystemUnlocked, getUnlockChapterForKey, evaluateTutorial,
  getCompanionBondDialogue, openCompanionBondDialogue
} from './strategy.js';
import * as Strategy from './strategy.js';
import { ensureCosmicState, recordCosmicManualVictory } from './cosmos.js';
import {
  startSpaceBattle, updateSpaceBattle, renderSpaceBattle,
  handleSpaceBattleKeyDown, handleSpaceBattleMouse, endSpaceBattle, isSpaceBattleActive
} from './spacebattle.js';
import * as SpaceBattle from './spacebattle.js';
import * as Realm from './realm.js';
import { playOpeningPrologue, isPrologueActive, skipOpeningPrologue } from './intro.js';
import { findNearestLandmark, getLandmarkPromptLabel, interactLandmark, evaluateUltimateQuest, generateWorldLandmarks } from './landmarks.js';
import { openNpcDialogue, getPortraitKeyForDisciple } from './portraits.js';
import { LocalLLMOracle } from './llm.js';
import { UIManager } from './ui.js';

class LingShuGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.minimapCanvas = document.getElementById('minimapCanvas');
    this.sprites = new PixelSpriteBank();
    this.audio = new SoundEngine();
    this.renderer = new PixelRenderer(this.canvas, this.minimapCanvas, this.sprites);
    this.oracle = new LocalLLMOracle();
    this.ui = new UIManager(this);

    this.running = false;
    this.speed = 1;
    this.elapsed = 0;
    this.hudTick = 0;
    this.screenShake = 0;
    this.damageVignette = 0;
    this.hitstopTimer = 0;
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
    this.ngPlus = null;
    this._wasInSecretRealm = false;
    this.a11y = this._loadA11yFromStorage();
    this._gpState = { connected: false, name: '', prevButtons: [], stickKeys: new Set() };
    this._lastWeatherAmbience = null;
    this._lastAudioMood = null;
    this._lastAutoSaveDay = 1;
    this._saving = false;
    this._pendingSave = null;
    this.merchants = [];
    this.powerLinks = [];
    this.afterimages = [];
    this._afterimagesDecayedByLoop = true;
    this.logisticsDrones = [];
    this.factoryThroughput = { itemsPerMin: 0, activeMachines: 0, droneCount: 0 };
    this.previewGame = null;

    this.keys = {};
    this.mouse = { x: 0, y: 0, worldX: 0, worldY: 0, down: false };
    this.hoverTile = null;
    this.boxSelect = null;

    this.camera = { x: 0, y: 0, zoom: 1.5 };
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
    this._bindInputs();
    this.applyA11ySettings();
    this._checkExistingSave();
    this._initTitlePreview();

    // 启动标题背景实时像素世界预览动画
    this.lastTime = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  _initTitlePreview() {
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

  _celebrateFirstHarvest() {
    if (this.stats._firstHarvestCelebrated) return;
    this.stats._firstHarvestCelebrated = true;
    const p = this.player;
    this.audio.play('harvest');
    setTimeout(() => this.audio?.play?.('coin'), 110);
    setTimeout(() => this.audio?.play?.('achievement'), 230);
    if (p) {
      this.spawnFloat(p.x, p.y - 26, '✨ 初获灵稻 · 丰收大吉！', '#fde047');
      this.spawnParticles(p.x, p.y, '#e6bc66', 16, { gravity: 150, vyBias: -105, size: 3 });
    }
    const merchant = this.merchants?.[0];
    if (merchant) {
      merchant.bubble = { text: '好香的新米！快来青云灵市交高价悬赏！', timer: 6.5 };
    }
    this.toast('🌾 初次丰收！青云游商·沈万山正在高价收购新米，按 [V] 或走近交谈即可赚取第一桶金！', 'good');
    this.addLog('🌾 灵田初获丰收！青云游商·沈万山闻香而来，邀掌门前往青云灵市交付高价悬赏。', 'gold');
  }

  _initBackpack(guided = true) {
    this.activeHotbar = 0;
    this.backpackSlots = new Array(30).fill(null);
    const mainWeapon = this.player?.weapon || 'wood_sword';
    if (guided) {
      this.backpackSlots[0] = { type: 'weapon', id: mainWeapon };
      this.backpackSlots[1] = { type: 'tool', id: 'tool_pick' };
      this.backpackSlots[2] = { type: 'tool', id: 'tool_hoe' };
      this.backpackSlots[3] = { type: 'item', id: 'seed_rice' };
      this.backpackSlots[4] = { type: 'item', id: 'spirit_meal' };
      this.backpackSlots[5] = { type: 'item', id: 'bandage' };
    } else {
      this.backpackSlots[0] = { type: 'weapon', id: mainWeapon };
      this.backpackSlots[1] = { type: 'tool', id: 'tool_pick' };
      this.backpackSlots[2] = { type: 'tool', id: 'tool_hoe' };
      this.backpackSlots[3] = { type: 'item', id: 'seed_rice' };
      this.backpackSlots[4] = { type: 'item', id: 'seed_lingzhi' };
      this.backpackSlots[5] = { type: 'tool', id: 'tool_fish' };
      this.backpackSlots[6] = { type: 'item', id: 'tranq_dart' };
      this.backpackSlots[7] = { type: 'build', id: 'belt' };
      this.backpackSlots[8] = { type: 'item', id: 'spirit_meal' };
      this.backpackSlots[9] = { type: 'item', id: 'bandage' };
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
      return {
        iconKey: slot.id,
        icon: w?.icon || '⚔️',
        name: w?.name || '灵剑',
        shortName: (w?.name || '灵剑').slice(0, 4),
        count: null,
        desc: w ? `主武器 · 攻击 ${effDmg} · 射程 ${w.range}${w.ranged ? '（远程）' : '（近战）'}${affTag}` : '随身武器',
        kind: 'weapon',
      };
    }
    if (slot.type === 'tool') {
      const meta = {
        tool_pick: { icon: '⛏️', name: '青铜矿镐斧', shortName: '矿镐斧', desc: '砍伐灵木、开采矿石与敲碎顽岩的多用工具。' },
        tool_hoe: { icon: '🌾', name: '开垦灵锄', shortName: '灵锄', desc: '开垦草地为良田，或为已翻耕田垄浇灌灵水。' },
        tool_fish: { icon: '🎣', name: '灵泉钓竿', shortName: '灵钓竿', desc: '在灵泉河畔点击水面垂钓灵鱼与旧世沉箱。' },
      }[slot.id] || { icon: '🛠️', name: '工具', shortName: '工具', desc: '宗门随身工具。' };
      return {
        iconKey: slot.id,
        icon: meta.icon,
        name: meta.name,
        shortName: meta.shortName,
        count: null,
        desc: meta.desc,
        kind: slot.id === 'tool_hoe' ? 'hoe' : slot.id === 'tool_fish' ? 'fish' : 'pick',
      };
    }
    if (slot.type === 'build') {
      const b = BUILDINGS[slot.id] || BUILDINGS.belt;
      return {
        iconKey: slot.id,
        icon: b?.icon || '➡️',
        name: b?.name || '传送带',
        shortName: (b?.name || '传送带').slice(0, 4),
        count: null,
        desc: b?.desc || '手持后左键直接在地图铺设，按 T 旋转方向。',
        kind: 'build',
      };
    }
    if (slot.type === 'item') {
      const def = ITEMS[slot.id];
      if (!def) return null;
      const qty = Math.floor(this.inv?.[slot.id] || 0);
      return {
        iconKey: slot.id,
        icon: def.icon || '📦',
        name: def.name,
        shortName: def.name.slice(0, 4),
        count: qty,
        desc: def.desc || '宗门物资。',
        kind: def.cat === 'seed' ? 'seed' : slot.id === 'tranq_dart' ? 'tranq' : 'item',
        def,
      };
    }
    return null;
  }

  syncBackpack() {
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

    // 2. 确保核心与已解锁工具入袋
    placeSlot({ type: 'tool', id: 'tool_pick' }, true);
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
    if (idxA === idxB || idxA < 0 || idxB < 0) return false;
    if (idxA >= this.backpackSlots.length || idxB >= this.backpackSlots.length) return false;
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
    this.toast('✨ 已整理行囊格（第一行快捷栏位置保持不变）！', 'good');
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
    this.toast(`📌 已将【${def.name}】放入快捷栏 [${slotIdx === 9 ? 0 : slotIdx + 1}]！`, 'good');
    return true;
  }

  isUnlocked(key) {
    return isSystemUnlocked(this, key);
  }

  requireUnlocked(key, friendlyName = '') {
    if (this.isUnlocked(key)) return true;
    const ch = getUnlockChapterForKey(key);
    const chLabel = ch ? `【${ch.title}】` : '前置启蒙任务';
    this.audio.play('click');
    this.toast(`🔒 ${friendlyName || '该功能'}尚未解锁！完成${chLabel}即可解锁（或点左侧「跳过引导」）`, 'warn');
    return false;
  }

  onTutorialChapterComplete(ch, info = {}) {
    const newlyUnlocked = info.newlyUnlocked || ch?.unlocks || [];
    const completedAll = !!info.completedAll;
    // 第三章搜刮废墟完成：迎来第一位逃难散修【苏清秋】正式拜入山门！
    if (ch?.id === 'ch3_ruins' && this.disciples.length === 0 && this.worlds?.surface) {
      const cx = this.worlds.surface.spawnX * TILE_SIZE + 16;
      const cy = this.worlds.surface.spawnY * TILE_SIZE + 16;
      const firstDisciple = createDisciple(cx - 38, cy + 22, 'worker', '苏清秋');
      this.disciples.push(firstDisciple);
      this.spawnParticles(firstDisciple.x, firstDisciple.y, '#e6bc66', 18);
      this.addLog('🌟 逃难散修【苏清秋】感念掌门恩德，正式拜入山门！宗门传承由此重续！', 'gold');
      setTimeout(() => {
        if (!this.running || this.npcDialogueOpen) return;
        openNpcDialogue(this, {
          portraitKey: 'su_qingqiu',
          name: '苏清秋',
          title: '青衣剑修 · 首位门人',
          sealText: '拜师',
          text: [
            '「多谢掌门救济！旧世灾变之后，我一路避祸南行，见此处灵田焕彩、薪火长明，方知天下尚有正道宗门。」',
            '「清秋愿执剑随侍左右——平日可助掌门耕植、采矿、修造殿宇；若有魔尸来犯，亦可提剑迎敌！」',
          ],
          choices: [
            { label: '✦ 欢迎入宗，同兴太初基业！', style: 'primary', onClick: () => this.toast('🌟 【苏清秋】已正式加入宗门！按 [P] 可随时安排分工或交谈。', 'good') },
          ],
        });
      }, 450);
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
    this.addLog('🌌 已开启【自由沙盒模式】，万象系统全面显现，天地任掌门纵横！', 'gold');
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
    let hasSave = false;
    try { hasSave = !!localStorage.getItem('lingshu_save_autosave'); } catch (_) {}
    if (!hasSave) {
      try {
        const res = await fetch('/api/saves', {
          headers: { 'X-Player-Id': this.getPlayerId() },
        });
        if (res.ok) {
          const data = await res.json();
          if (data.slots && data.slots.some(s => s.slot === 'autosave')) hasSave = true;
        }
      } catch (_) {}
    }
    if (hasSave) {
      document.getElementById('btnContinueSave')?.classList.remove('hidden');
    }
  }

  startNewGame({ sectName, playerName, origin, guided = true, skipPrologue = false, ngPlus = null }) {
    if (isSpaceBattleActive(this)) endSpaceBattle(this, false);
    if (Realm?.isSecretRealmActive?.(this)) Realm.extractSecretRealm?.(this, false);
    if (isPrologueActive()) skipOpeningPrologue();
    document.body.classList.remove('secret-realm-active');
    this.previewGame = null;
    this.ngPlus = ngPlus || null;
    this.sectName = sectName;
    this.year = 1;
    this.day = 1;
    this._lastAutoSaveDay = 1;
    this.seasonIdx = 0;
    this.timeOfDay = 8.0;
    this.weather = WEATHERS[0];
    this.era = 0;
    this.isBloodMoon = false;
    this.bloodMoonWarning = 0;
    this.noiseLevel = 0;
    this.storytellerTimer = 55;
    this.activeEvent = null;
    this.hasWonderTaiji = false;
    this.screenShake = 0;
    this.damageVignette = 0;
    this.hitstopTimer = 0;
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
    this.npcDialogueOpen = false;
    this.unlockedTechs = [];
    this.activePolicies = [];
    this.completedQuests = [];
    this.questProgress = {};
    this.marketMults = initMarketPrices();
    this.settlements = JSON.parse(JSON.stringify(INITIAL_SETTLEMENTS));
    this.settlements[0].name = sectName;
    this.cosmos = null;
    ensureCosmicState(this);
    this.chosenOrigin = origin;

    // 初始库存（启蒙模式从荒原残火独行出发；自由沙盒则赐予完备起手资材）
    if (guided) {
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

    this.ownedEquip = ['wood_sword', 'cloth_robe'];

    // 生成表世界与地脉矿洞（启蒙模式采用质朴荒原开局）
    const seed = Math.floor(Math.random() * 90000) + 1000;
    this.worlds = {
      surface: createSurfaceWorld(seed, { humbleStart: guided }),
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
      cult: guided ? 0 : 20, realm: 0,
      daoPoints: 1,
      daoSkills: [],
      weapon: 'wood_sword',
      armor: 'cloth_robe',
      relic: null,
      mountId: null,
      facing: 0, walkAnim: 0,
      atkCd: 0, dashCd: 0, invuln: 0,
      stealth: false, beastSkillCd: 0, seatedAtPalace: false,
      hitFlash: 0, actionAnim: null,
      bleeding: 0, infected: 0, inDarkness: false,
    };

    // 启蒙模式孤身初醒（第3章迎首位门人苏清秋）；自由沙盒自带3位初始门人
    this.disciples = guided ? [] : [
      createDisciple(cx - 48, cy + 28, 'worker', '苏清秋'),
      createDisciple(cx + 48, cy + 28, 'worker', '陈墨白'),
      createDisciple(cx - 24, cy + 56, 'soldier', '顾长风'),
    ];
    this.beasts = [];
    this.enemies = { surface: [], cavern: [], siege: [] };
    this.projectiles = [];
    this.effects = [];
    this.particles = [];
    this.floats = [];

    // 自由沙盒模式启用出身特色开局加成
    if (!guided) {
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
        // 预搭一条示范迷你传送带产线在西侧矿脉
        const w = this.worlds.surface;
        const sx = w.spawnX - 6;
        const sy = w.spawnY - 3;
        const putDemo = (dx, dy, b) => {
          const dt = this._getTile(w, sx + dx, sy + dy, true);
          if (dt) { dt.building = b; this._markDirty(w, dt); }
        };
        putDemo(0, 0, { id: 'drill', dir: 1, hp: 220, maxHp: 220 });
        putDemo(1, 0, { id: 'belt', dir: 1, hp: 80, maxHp: 80 });
        putDemo(2, 0, { id: 'furnace', dir: 1, hp: 240, maxHp: 240 });
        putDemo(3, 0, { id: 'belt', dir: 1, hp: 80, maxHp: 80 });
        putDemo(4, 0, { id: 'collector', dir: 1, hp: 220, maxHp: 220 });
        putDemo(1, -1, { id: 'wind_gen', dir: 1, hp: 180, maxHp: 180 });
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

    spawnInitialEcosystem(this);
    this._initBackpack(guided);
    // 黄金前 30 秒：启蒙引导档开局自动手持【灵稻种】，一键左键点亮耕地即可播种！
    if (guided) {
      const seedIdx = this.backpackSlots.findIndex((s, i) => i < 10 && s?.type === 'item' && s.id === 'seed_rice');
      if (seedIdx >= 0) this.activeHotbar = seedIdx;
    }

    this.camera.x = cx;
    this.camera.y = cy;
    this.camera.zoom = 1.5;
    this.running = true;
    this.audio.startBgm();
    this.ui.showGameHud();
    this.ui.updateHud();
    this.addLog(
      guided
        ? `灵枢历元年，${playerName}在灵竹青原的残火旁苏醒，欲重建【${sectName}】。`
        : `【${sectName}】正式开宗立派！掌门 ${playerName} 踏入万象灵域！`,
      'gold'
    );
    if (!this.tutorialDone) {
      const openOpeningDialogue = () => {
        if (!this.running || this.tutorialDone || this.npcDialogueOpen) return;
        openNpcDialogue(this, {
          portraitKey: 'taixu_fairy',
          name: '太虚仙子·云渺',
          title: '灵枢历元年 · 序章启示',
          sealText: '序章',
          text: [
            `旧纪元的芯片文明已在灵气复苏与魔尸灾变中倾覆，唯有灵竹青原间一簇残火未灭。`,
            `作为【${sectName}】最后的传人，${playerName}怀揣几粒灵稻种与一柄桃木剑初醒于此——从垦出南侧三畦灵田起步，终有一天你将重铸天工灵网、御剑破界，加冕多元宇宙之主！`,
          ],
          choices: [
            {
              label: '✦ 拾起桃木剑与灵稻种，踏出第一步',
              style: 'primary',
              onClick: (g) => {
                g.audio.play('gong');
                const k = g.getHotbarKeyLabelFor(s => s.type === 'item' && s.id === 'seed_rice');
                g.toast(`🌱 已为你手持 ${k} 灵稻种，左键点击东南侧发光湿润耕地直接播种！`, 'good');
              },
            },
            {
              label: '🌌 直接开启【自由沙盒模式】（全系统与宗门大殿立即可用）',
              style: 'gold',
              onClick: (g) => {
                g.skipTutorial();
              },
            },
          ],
        });
      };
      if (!skipPrologue && !ngPlus) {
        // 12 秒水墨像素电影感开场序章（可随时 Esc/空格/点击跳过，无缝淡入实机首帧）
        playOpeningPrologue(this, openOpeningDialogue);
      } else {
        openOpeningDialogue();
      }
    } else if (ngPlus) {
      this.toast(`✦ 轮回飞升【${ngPlus.title || `第${ngPlus.cycle}世`}】已启程！携带法则【${ngPlus.carriedLawName || ''}】再战诸天！`, 'good');
      this.addLog(`✦ 轮回新纪元：${playerName}携宇宙法则【${ngPlus.carriedLawName || ''}】开启【${ngPlus.title || `第${ngPlus.cycle}世`}】！`, 'gold');
    } else {
      this.toast(`🌌 自由沙盒模式已开启！天地万象任掌门挥洒！`, 'good');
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
    this.camera.x = homeX;
    this.camera.y = homeY;
    // 将骑乘或跟随状态下的灵兽与征召护卫一并带回宗门广场
    for (const b of (this.beasts || [])) {
      if (b && b.tamed && b.hp > 0 && (b.id === this.player.mountId || this.squadOrder === 'follow')) {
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
    this.toast('🏠 缩地成寸，已返回宗门广场！', 'good');
    this.ui.updateHud();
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

  addItem(id, amt) {
    const prev = Math.floor(this.inv[id] || 0);
    this.inv[id] = (this.inv[id] || 0) + amt;
    const next = Math.floor(this.inv[id] || 0);
    if ((prev <= 0 && next > 0) || (prev > 0 && next <= 0)) {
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
    if (bId === '__demolish__') return true;
    const def = BUILDINGS[bId];
    return def ? this.canAffordCost(def.cost) : false;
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

  toast(msg, kind = '') { this.ui.toast(msg, kind); }
  addLog(msg, kind = '') { this.ui.addLogEntry(msg, kind); }

  spawnFloat(x, y, text, color = '#fff') {
    this.floats.push({ x, y, text, color, life: 1.1 });
  }

  addScreenShake(amt) {
    if (this.a11y?.noScreenShake) return;
    if (!Number.isFinite(amt) || amt <= 0) return;
    this.screenShake = Math.min(14, Math.max(this.screenShake || 0, amt));
  }

  _loadA11yFromStorage() {
    const def = { reducedFlash: false, noScreenShake: false, lowFx: false, fontScale: 100 };
    try {
      const raw = localStorage.getItem('lingshu_a11y');
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return {
        reducedFlash: !!parsed?.reducedFlash,
        noScreenShake: !!parsed?.noScreenShake,
        lowFx: !!parsed?.lowFx,
        fontScale: [100, 110, 120].includes(Number(parsed?.fontScale)) ? Number(parsed.fontScale) : 100,
      };
    } catch (_) {
      return def;
    }
  }

  setA11yOption(key, value) {
    if (!this.a11y || typeof this.a11y !== 'object') this.a11y = this._loadA11yFromStorage();
    if (key === 'fontScale') {
      this.a11y.fontScale = [100, 110, 120].includes(Number(value)) ? Number(value) : 100;
    } else if (['reducedFlash', 'noScreenShake', 'lowFx'].includes(key)) {
      this.a11y[key] = !!value;
    }
    try { localStorage.setItem('lingshu_a11y', JSON.stringify(this.a11y)); } catch (_) {}
    this.applyA11ySettings();
  }

  applyA11ySettings() {
    const a = this.a11y || { reducedFlash: false, noScreenShake: false, lowFx: false, fontScale: 100 };
    if (a.noScreenShake) this.screenShake = 0;
    if (a.reducedFlash && this.damageVignette > 0.28) this.damageVignette = 0.28;
    document.body.classList.toggle('a11y-reduced-flash', !!a.reducedFlash);
    document.body.classList.toggle('a11y-low-fx', !!a.lowFx);
    document.body.classList.toggle('a11y-scale-110', a.fontScale === 110);
    document.body.classList.toggle('a11y-scale-120', a.fontScale === 120);
  }

  triggerOverclock() {
    if (!this.running || !this.player) return false;
    if (typeof Entities.triggerTechOverclock === 'function') {
      const res = Entities.triggerTechOverclock(this);
      this.ui?.updateHud?.();
      return !!(res && typeof res === 'object' ? res.ok : res);
    }
    this.toast('⚡ 天工超频模块准备中，请稍候片刻！', 'warn');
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
      this.toast('🌀 秘境古阵引擎尚未就绪，请稍候片刻！', 'warn');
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
    this.toast(`💾 已保存【${names[idx]}】：${wName}${scrolls.length ? ` + ${scrolls.length}道卷轴` : ''}！`, 'good');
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
    this.toast(`⚔️ 已一键切换【${preset.name || `配装${['一', '二', '三'][idx]}`}】(${wName})！`, 'good');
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
    document.querySelectorAll('.speed-btn').forEach(b => {
      b.classList.toggle('active', Number(b.dataset.speed) === spd);
    });
  }

  setSquadOrder(order) {
    this.squadOrder = order;
    document.querySelectorAll('.order-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.order === order);
    });
    const labels = { follow: '全军跟随掌门！', charge: '全军冲锋杀敌！', hold: '全军固守防线！' };
    this.toast(`🚩 军令：${labels[order]}`);
  }

  togglePalaceThrone(tile, tx, ty) {
    if (!this.running || !this.player || this.activeLayer !== 'surface') return;
    if (this.player.seatedAtPalace) {
      this.player.seatedAtPalace = false;
      this.controlMode = 'rpg';
      this.audio.play('click');
      this.toast('⚔️ 掌门起身下座，亲身踏入灵域！');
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
    this.addLog('🏛️ 掌门登临【太初宗门大殿】宝座，开启宗门统筹规划模式，门人将自动按蓝图施工！', 'gold');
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
      this.toast('🏛️ 请先在【营造】亲手建成【太初宗门大殿】，并靠近宝座按 F 登座以开启统筹规划模式！', 'warn');
      return;
    }
    this.controlMode = this.controlMode === 'rpg' ? 'colony' : 'rpg';
    if (this.controlMode === 'rpg' && this.player) {
      this.player.seatedAtPalace = false;
    }
    this.audio.play('click');
    if (this.activeLayer === 'siege') {
      this.toast(
        this.controlMode === 'colony'
          ? '🎯 已切换【攻城战术视图】：左键框选将士，右键穿插行军或集火敌方城门/兵营！'
          : '⚔️ 已切换【亲身冲阵模式】：WASD 亲自率军破阵！',
        'good'
      );
    } else {
      this.toast(
        this.controlMode === 'colony'
          ? '🏛️ 已切换【宗门统筹规划模式】：划定建筑蓝图由门人自动施工，框选门人调遣！'
          : '⚔️ 已起身回归【角色扮演模式】：WASD 亲自行动战斗'
      );
    }
  }

  selectHotbar(idx) {
    if (idx < 0 || idx >= 10) return;
    this.activeHotbar = idx;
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

  toggleCavernLayer() {
    if (!this.running || !this.worlds?.cavern || !this.worlds?.surface) return;
    if (this.activeLayer === 'surface' && !this.requireUnlocked('cavern', '地脉幽邃矿洞')) return;
    if (this.activeLayer === 'siege') {
      this.toast('攻城战中无法进入矿洞！', 'warn');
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
      this.toast('⛏️ 已潜入【地脉幽邃矿洞】！这里遍布稀有灵矿与地脉傀儡，注意随身火光！', 'good');
    } else {
      this.activeLayer = 'surface';
      this._lastSimLayer = 'surface';
      if (this.surfacePos) {
        this.player.x = this.surfacePos.x;
        this.player.y = this.surfacePos.y;
      }
      this.camera.x = this.player.x;
      this.camera.y = this.player.y;
      this.toast('☀️ 已返回表世界地表！', 'good');
    }
    this.audio.play('click');
  }

  _cancelTransientActions() {
    this.mouse.down = false;
    this.boxSelect = null;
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

  startSiege(settlement, scaleIndex) {
    if (!this.running || !settlement || this.activeLayer === 'siege' || isSpaceBattleActive(this)) return;
    const cosmicScale = Number(settlement?.cosmicScale ?? scaleIndex ?? this.cosmos?.activeScale ?? 0);
    if (cosmicScale >= 2) {
      if (this.ui?.currentModal) this.ui.closeModal();
      this._cancelTransientActions();
      this.telegraphs = [];
      this.projectiles = [];
      startSpaceBattle(this, settlement, cosmicScale);
      return;
    }
    this._cancelTransientActions();
    this.preSiegePos = { x: this.player.x, y: this.player.y, layer: this.activeLayer };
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
    this.player.x = sw.spawnX * TILE_SIZE;
    this.player.y = sw.spawnY * TILE_SIZE;
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;

    // 调集我方战兵与驯服灵兽入场（按近战破城前排 + 远程火力后排整队！）
    let frontIdx = 0;
    let backIdx = 0;
    for (const d of this.disciples) {
      if (d.hp > 0 && (d.role === 'soldier' || d.drafted)) {
        d.preX = d.x; d.preY = d.y;
        d.focusBuilding = null;
        d.moveTarget = null;
        d.selected = false;
        const isRanged = !!d.ranged;
        const colX = isRanged ? (sw.spawnX - 3.2) : (sw.spawnX - 1.4);
        const rowI = isRanged ? backIdx++ : frontIdx++;
        d.x = colX * TILE_SIZE;
        d.y = (sw.spawnY - 4 + (rowI % 9) * 1.1) * TILE_SIZE;
      }
    }
    for (const b of this.beasts) {
      if (b.tamed && b.hp > 0) {
        b.preX = b.x; b.preY = b.y;
        b.x = (sw.spawnX - 1) * TILE_SIZE;
        b.y = (sw.spawnY + 2) * TILE_SIZE;
      }
    }

    // 生成敌方守军与城主 / 深空帝君 Boss（避开城内建筑格）
    this.enemies.siege = [];
    const isSpace = !!sw.isSpaceSiege;
    const count = Math.min(14, Math.max(4, Math.floor(settlement.garrison * 0.45)));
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
    const boss = createEnemy(bossType, 33 * TILE_SIZE + 16, 15 * TILE_SIZE + 16, 0.75 + settlement.garrison * 0.02);
    boss.name = isSpace ? `【${settlement.name}·虚空星穹帝君】` : `【${settlement.name}城主】`;
    boss.aggro = true;
    this.enemies.siege.push(boss);

    this.setSquadOrder('charge');
    this.audio.play('gong');
    this.toast(
      isSpace
        ? `🌌 深空虚空要塞突袭打响！击破星际城防与【${settlement.name}】虚空星穹帝君！`
        : `⚔️ 攻城战打响！亲自率军击破【${settlement.name}】守军与城主！`,
      'warn'
    );
  }

  exitSiege(victory) {
    if (this.activeLayer !== 'siege') return;
    this._cancelTransientActions();
    const st = this.worlds.siege?.settlement;
    this.activeLayer = this.preSiegePos?.layer || 'surface';
    this._lastSimLayer = this.activeLayer;
    this.controlMode = 'rpg';
    const w = this.worlds.surface;
    this.player.x = this.preSiegePos?.x ?? (w.spawnX * TILE_SIZE);
    this.player.y = this.preSiegePos?.y ?? (w.spawnY * TILE_SIZE);
    this.camera.x = this.player.x;
    this.camera.y = this.player.y;
    this.telegraphs = [];
    this.projectiles = [];

    for (const d of this.disciples) {
      d.focusBuilding = null;
      d.moveTarget = null;
      d.selected = false;
      if (d.preX !== undefined) { d.x = d.preX; d.y = d.preY; delete d.preX; delete d.preY; }
    }
    for (const b of this.beasts) {
      if (b.preX !== undefined) { b.x = b.preX; b.y = b.preY; delete b.preX; delete b.preY; }
    }

    if (victory && st) {
      st.faction = 'player';
      st.relation = 100;
      st.color = '#38f9d7';
      this.addItem('credits', Math.max(120, Math.round((st.tax || 60) * 4)));
      this.addItem('spirit_stone', Math.max(18, st.spiritTax || 18));
      this.addItem('science', Math.max(45, st.sciTax || 45));
      this.stats.siegeWins = (this.stats.siegeWins || 0) + 1;
      try { recordCosmicManualVictory?.(this, Number(st.cosmicScale || 0)); } catch (_) {}
      this.audio.play('gong');
      this.toast(`🏆 大捷！亲征攻克【${st.name}】，斩获战利品与永久星域贡税！`, 'good');
      this.addLog(`征伐史诗：掌门亲率大军攻破【${st.name}】，高悬【${this.sectName}】战旗！`, 'gold');
    } else {
      this.toast('已鸣金收兵撤回本宗休整！', 'warn');
    }
  }

  useConsumable(id) {
    if ((this.inv[id] || 0) < 1) {
      this.toast(`库存中没有【${ITEMS[id]?.name || id}】！`, 'warn');
      return;
    }
    const def = ITEMS[id];
    const p = this.player;
    this.inv[id] -= 1;
    if (Math.floor(this.inv[id] || 0) <= 0) this.syncBackpack();

    if (id === 'boss_talisman') {
      const en = createEnemy('boss_bronze', p.x + 220, p.y);
      en.aggro = true;
      this.getCurrentEnemies().push(en);
      this.audio.play('boss');
      this.toast('👹 血煞冲天！【Boss·青铜古煞王】已降临战场！', 'warn');
      this.addLog('掌门祭出血煞召魔符，成功召唤上古Boss【青铜古煞王】！', 'warn');
      return;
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
        this.toast('🏮 放飞祈福孔明灯！全宗门心情与气运提升！', 'good');
      }
      return;
    }
    const herbMult = p.daoSkills?.includes('herb_master') ? 1.35 : 1.0;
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
    this.audio.play('harvest');
    this.spawnParticles(p.x, p.y, '#7bc47f', 8);
    this.toast(`已使用【${def.name}】！`, 'good');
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
    document.getElementById('fishingWidget').classList.add('hidden');
    if (f.pos >= f.zoneStart && f.pos <= f.zoneStart + f.zoneWidth) {
      const r = Math.random();
      if (r < 0.65) {
        this.addItem('fish', 2);
        this.toast('🎣 钓上 2 条肥美的【灵泉锦鲤】！', 'good');
      } else if (r < 0.88) {
        this.addItem('spirit_stone', 2);
        this.addItem('fish', 1);
        this.toast('🎣 钓起沉底宝箱：+2 纯化灵石 +1 灵泉锦鲤！', 'good');
      } else {
        this.addItem('battery', 1);
        this.addItem('scrap', 3);
        this.toast('🎣 从河底捞出旧时代【聚灵电池】与废料！', 'good');
      }
      this.audio.play('harvest');
    } else {
      this.toast('🐟 鱼儿脱钩跑啦！再试一次！', 'warn');
    }
  }

  // ===== 主键鼠交互 =====
  _bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (document.activeElement && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      this.keys[e.code] = true;
      if (!this.running) return;
      if (isPrologueActive()) return;

      // ? (Shift+/) 随时开关情境快捷键与手柄速查浮层
      if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) {
        e.preventDefault();
        this.ui.toggleHotkeyOverlay();
        return;
      }
      if (this.ui.hotkeyOverlayOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          this.ui.toggleHotkeyOverlay(false);
        }
        return;
      }

      // 360° 深空仙舟舰队战键位优先接管
      if (isSpaceBattleActive(this)) {
        if (handleSpaceBattleKeyDown(this, e.code)) e.preventDefault();
        return;
      }

      // v2.6 程序化肉鸽秘境独立键位路由
      if (Realm?.isSecretRealmActive?.(this)) {
        if (Realm.handleSecretRealmKeyDown?.(this, e.code)) e.preventDefault();
        return;
      }

      // v2.5 互动垂钓竖排收杆优先接管 Space / Esc
      if (this.fishingMini?.active) {
        if (e.code === 'Space') {
          e.preventDefault();
          Entities.setFishingHolding?.(this, true);
          return;
        }
        if (e.code === 'Escape') {
          e.preventDefault();
          this._cancelTransientActions();
          this.toast('🎣 已收回灵泉钓竿。');
          return;
        }
      }

      if (this.fishing.active && e.code === 'Space') {
        e.preventDefault();
        this.attemptReelFish();
        return;
      }

      // 叙事抉择弹窗或立绘对话激活时屏蔽游戏快捷键
      if (this.activeEvent || this.npcDialogueOpen) return;

      if (e.code === 'Tab') { e.preventDefault(); this.toggleControlMode(); }
      else if (e.code === 'Escape') {
        if (this.ui.currentModal) this.ui.closeModal();
        else this.buildSelection = null;
      } else if (e.code === 'KeyT') {
        this.buildDir = (this.buildDir + 1) % 4;
        this.audio.play('click');
      } else if (e.code === 'KeyF') this._handleInteractKey();
      else if (e.code === 'KeyR') this._handleMountKey();
      else if (e.code === 'KeyQ') this._handleBeastSkillKey();
      else if (e.code === 'KeyE') this.ui.toggleModal('inventory');
      else if (e.code === 'KeyH') this.ui.toggleModal('codex');
      else if (e.code === 'KeyB') this.ui.toggleModal('build');
      else if (e.code === 'KeyI') this.ui.toggleModal('craft');
      else if (e.code === 'KeyK') {
        if (!this.isUnlocked('tech') && (this.tutorialStep >= 1 || (this.player?.cult || 0) >= 25)) {
          this.ui.toggleModal('tech', 'dao', { bypassLock: true });
        } else {
          this.ui.toggleModal('tech');
        }
      }
      else if (e.code === 'KeyP') this.ui.toggleModal('colony');
      else if (e.code === 'KeyM') this.ui.toggleModal('worldmap');
      else if (e.code === 'KeyV') this.ui.toggleModal('market');
      else if (e.code === 'KeyG') this.ui.toggleModal('oracle');
      else if (e.code === 'KeyZ') this.setSquadOrder('follow');
      else if (e.code === 'KeyX') this.setSquadOrder('charge');
      else if (e.code === 'KeyC') {
        if (this.activeLayer !== 'siege' && this.controlMode !== 'colony') {
          this.triggerOverclock();
        } else {
          this.setSquadOrder('hold');
        }
      }
      else if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat || performance.now() < (this._fishingSpaceGuardUntil || 0)) return;
        this.setSpeed(this.speed === 0 ? 1 : 0);
      }
      else if (e.code.startsWith('Digit')) {
        const raw = Number(e.code.replace('Digit', ''));
        if (raw >= 1 && raw <= 9) this.selectHotbar(raw - 1);
        else if (raw === 0) this.selectHotbar(9);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (this.fishingMini?.active && e.code === 'Space') {
        Entities.setFishingHolding?.(this, false);
      }
    });
    window.addEventListener('blur', () => {
      this.keys = {};
      this.mouse.down = false;
      this.boxSelect = null;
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
      if (this.boxSelect) {
        this.boxSelect.x2 = this.mouse.worldX;
        this.boxSelect.y2 = this.mouse.worldY;
      }
    });

    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.running || this.ui.currentModal || this.npcDialogueOpen) return;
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
      this._updateMouseWorld();
      if (e.button === 2) {
        if (this.buildSelection) {
          this.buildSelection = null;
          this.audio.play('click');
        } else if (this.controlMode === 'colony') {
          // 战术/上帝模式右键：攻城态支持集火敌方要塞建筑（城门/城墙/箭楼/军营），否则派遣行军！
          const world = this.getCurrentWorld();
          let targetList = this.disciples.filter(d => d.hp > 0 && d.selected);
          if (targetList.length === 0 && this.activeLayer === 'siege') {
            targetList = this.disciples.filter(d => d.hp > 0 && (d.role === 'soldier' || d.drafted));
          }
          if (targetList.length === 0) return;

          let hostileTarget = null;
          if (this.activeLayer === 'siege' && world?.tiles && this.hoverTile) {
            const { tx, ty } = this.hoverTile;
            const exact = world.tiles[ty]?.[tx];
            if (exact?.building?.hostile) {
              hostileTarget = { tx, ty, id: exact.building.id };
            } else {
              let bestD = Infinity;
              for (let dy = -1; dy <= 1; dy++) {
                for (let dx = -1; dx <= 1; dx++) {
                  const cand = world.tiles[ty + dy]?.[tx + dx];
                  if (cand?.building?.hostile) {
                    const dist = Math.hypot((tx + dx) * TILE_SIZE + 16 - this.mouse.worldX, (ty + dy) * TILE_SIZE + 16 - this.mouse.worldY);
                    if (dist < bestD && dist < 44) {
                      bestD = dist;
                      hostileTarget = { tx: tx + dx, ty: ty + dy, id: cand.building.id };
                    }
                  }
                }
              }
            }
          }

          if (hostileTarget) {
            const bx = hostileTarget.tx * TILE_SIZE + 16;
            const by = hostileTarget.ty * TILE_SIZE + 16;
            for (const d of targetList) {
              d.focusBuilding = { ...hostileTarget };
              d.moveTarget = { x: bx, y: by };
              d.drafted = true;
            }
            this.audio.play('click');
            this.spawnParticles(bx, by, '#e05844', 10);
            this.toast(`🎯 集火指令：${targetList.length} 名将士猛攻【${BUILDINGS[hostileTarget.id]?.name || '敌方工事'}】！`, 'warn');
          } else {
            for (const d of targetList) {
              d.focusBuilding = null;
              d.moveTarget = { x: this.mouse.worldX, y: this.mouse.worldY };
              d.drafted = true;
            }
            this.audio.play('click');
            this.spawnParticles(this.mouse.worldX, this.mouse.worldY, '#57c4ad', 8);
            this.toast(`🚩 已派遣 ${targetList.length} 名门人将士前往指定阵位！`);
          }
        } else {
          playerQiDash(this, this.mouse.worldX, this.mouse.worldY);
        }
        return;
      }

      if (e.button === 0) {
        if (this.fishingMini?.active) {
          this.mouse.down = true;
          Entities.setFishingHolding?.(this, true);
          return;
        }
        this.mouse.down = true;
        if (this.buildSelection) {
          this._placeBuildingAtHover();
        } else if (this.controlMode === 'colony') {
          this.boxSelect = { x1: this.mouse.worldX, y1: this.mouse.worldY, x2: this.mouse.worldX, y2: this.mouse.worldY };
        } else {
          this._useActiveHotbar();
        }
      }
    });

    window.addEventListener('mouseup', (e) => {
      this.mouse.down = false;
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
      if (this.boxSelect) {
        const minX = Math.min(this.boxSelect.x1, this.boxSelect.x2);
        const maxX = Math.max(this.boxSelect.x1, this.boxSelect.x2);
        const minY = Math.min(this.boxSelect.y1, this.boxSelect.y2);
        const maxY = Math.max(this.boxSelect.y1, this.boxSelect.y2);
        for (const d of this.disciples) {
          d.selected = d.x >= minX && d.x <= maxX && d.y >= minY && d.y <= maxY;
        }
        this.boxSelect = null;
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('wheel', (e) => {
      if (!this.running || this.ui.currentModal) return;
      if (e.ctrlKey || this.controlMode === 'colony') {
        const factor = e.deltaY > 0 ? 0.9 : 1.1;
        this.camera.zoom = Math.max(0.7, Math.min(2.2, this.camera.zoom * factor));
      } else {
        const delta = e.deltaY > 0 ? 1 : -1;
        const nextIdx = (this.activeHotbar + delta + 10) % 10;
        this.selectHotbar(nextIdx);
      }
    }, { passive: true });
  }

  _updateMouseWorld() {
    const W = this.canvas.width, H = this.canvas.height;
    this.mouse.worldX = (this.mouse.x - W / 2) / this.camera.zoom + this.camera.x;
    this.mouse.worldY = (this.mouse.y - H / 2) / this.camera.zoom + this.camera.y;
    this.hoverTile = {
      tx: Math.floor(this.mouse.worldX / TILE_SIZE),
      ty: Math.floor(this.mouse.worldY / TILE_SIZE),
    };
  }

  _placeBuildingAtHover() {
    if (!this.hoverTile || this.activeLayer === 'siege') return;
    const world = this.getCurrentWorld();
    if (!world || !world.tiles) return;
    const { tx, ty } = this.hoverTile;
    if (!world.isInfinite && (tx < 0 || ty < 0 || ty >= world.height || tx >= world.width)) return;
    const tile = this._getTile(world, tx, ty, true);
    if (!tile) return;

    if (this.buildSelection === '__demolish__') {
      if (tile.building && !tile.building.hostile) {
        const def = BUILDINGS[tile.building.id];
        if (def?.cost) {
          for (const [k, v] of Object.entries(def.cost)) this.addItem(k, Math.max(1, Math.floor(v / 2)));
        }
        tile.building = null;
        tile.beltItem = null;
        this._markDirty(world, tile);
        this.audio.play('mine');
        this.spawnParticles(tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, '#94a3b8', 6);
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
    if (tile.ground === 'water' || tile.ground === 'void_space' || tile.ground === 'ruin_wall' || tile.ruin || tile.building) {
      this.toast('该地块不可建造（已被占用或为水域/墙体）！', 'warn');
      return;
    }
    if (tile.resource && def.id !== 'drill') {
      this.toast('请先清理此处的树木或岩石（钻机可直接架设在矿脉上）！', 'warn');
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
    if (!this.consumeCost(def.cost)) {
      this.toast('建造材料不足！', 'warn');
      return;
    }

    const hpMult = (def.cat === 'defense' && this.hasTech('fortification')) ? 1.5 : 1.0;
    const hasWorkers = this.disciples.some(d => d.hp > 0 && d.role === 'worker');
    const asBlueprint = this.controlMode === 'colony' && hasWorkers && def.id !== 'belt' && def.id !== 'stone_floor';
    tile.building = {
      id: def.id,
      dir: this.buildDir,
      hp: Math.round(def.hp * hpMult),
      maxHp: Math.round(def.hp * hpMult),
      recipeIdx: 0,
      ...(asBlueprint ? { blueprint: true, buildProgress: 0 } : {}),
    };
    this._markDirty(world, tile);
    this.stats.buildingsPlaced = (this.stats.buildingsPlaced || 0) + 1;
    this.audio.play('build');
    this.spawnParticles(tx * TILE_SIZE + 16, ty * TILE_SIZE + 16, asBlueprint ? '#e6bc66' : '#38f9d7', 8);
    if (asBlueprint) {
      this.spawnFloat(tx * TILE_SIZE + 16, ty * TILE_SIZE, '📐 蓝图待建', '#7de8d2');
    }
    evaluateTutorial(this);

    if (def.id === 'sect_palace' && !asBlueprint) {
      this.audio.play('gong');
      this.toast('🏛️ 【太初宗门大殿】已亲手落成！走近大殿宝座按 F 登座，即可开启统筹规划模式！', 'good');
      this.addLog('宗门主殿【太初宗门大殿】巍然落成，走近宝座按 F 即可统御全宗蓝图施工！', 'gold');
    } else if (def.id === 'wonder_taiji') {
      this.audio.play('gong');
      this.toast('🏯 史诗奇观【太极聚灵塔】竣工！全宗门修为与科研暴涨！', 'good');
      this.addLog('世界奇观【太极聚灵塔】拔地而起，灵气贯通天地！', 'gold');
    } else if (def.id === 'wonder_stargate') {
      this.audio.play('gong');
      this.toast('🌌 终极奇观【飞升星门】竣工！你已引领文明跨入星海飞升纪元！', 'good');
      this.addLog('【终极胜利】赛博修仙文明飞升星海，万古流芳！仍可继续自由沙盒游玩。', 'gold');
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

    // 1. 专属手持物品响应（修仙诀法卷轴 / 麻醉镖 / 灵钓竿）
    if (slot?.type === 'item' && (ITEMS[slot.id]?.cat === 'scroll' || slot.id.startsWith('scroll_'))) {
      if (typeof Entities.castSkillScroll === 'function') {
        Entities.castSkillScroll(this, slot.id, wx, wy);
      } else {
        this.toast('✨ 法诀蓄力中，请稍候片刻！', 'warn');
      }
      return;
    }
    if (slot?.type === 'item' && slot.id === 'tranq_dart') {
      if (!this.requireUnlocked('tool_tranq', '镇魂麻醉镖')) return;
      fireTranqDart(this, wx, wy);
      return;
    }
    if (slot?.type === 'tool' && slot.id === 'tool_fish') {
      if (!this.requireUnlocked('tool_fish', '灵泉垂钓')) return;
      if (this.fishingMini?.active) return;
      if (tile?.ground === 'water' && distTile < 130) {
        this.startFishing();
      } else {
        this.toast('请走到南侧灵泉河岸边，点击水面下杆垂钓！', 'warn');
      }
      return;
    }

    // ===== 智能左键交互（优先判定点击敌人 / 成熟灵植 / 废墟 / 游商 / 野生灵兽 / 树木矿石 / 建筑） =====
    const enemies = this.getCurrentEnemies();
    const clickedEnemy = enemies.find(en => en && en.hp > 0 && Math.hypot(en.x - wx, en.y - wy) < 46);
    if (clickedEnemy) {
      playerAttack(this, wx, wy);
      return;
    }

    // 手持可服用食物/医药/灵丹/召魔符 -> 直接服用或祭出
    if (slot?.type === 'item') {
      const def = ITEMS[slot.id];
      const isConsumable = def && !!(def.hunger || def.hp || def.qi || def.sanity || def.cult || def.cureBleed || def.cureInfect || def.cat === 'boss');
      if (isConsumable) {
        this.useConsumable(slot.id);
        return;
      }
    }

    // 若手持种子且点击的是可播种的耕地/空草地，优先直接翻土播种
    const tileCx = tx * TILE_SIZE + 16;
    const tileCy = ty * TILE_SIZE + 16;
    if (slot?.type === 'item' && ITEMS[slot.id]?.cat === 'seed' && tile && distTile <= 118 && !tile.ruin && !tile.building && !tile.resource) {
      const seedDef = ITEMS[slot.id];
      if (tile.crop && tile.crop.growth >= tile.crop.maxGrowth) {
        if (harvestCropTile(this, tile)) {
          this.stats.cropsHarvested = (this.stats.cropsHarvested || 0) + 1;
          if (this.stats.cropsHarvested === 1) this._celebrateFirstHarvest();
          evaluateTutorial(this);
        }
        return;
      }
      if (!tile.tilled && tile.ground === 'grass') {
        tile.tilled = true;
        if (typeof World.syncCropIndexForTile === 'function') World.syncCropIndexForTile(world, tile);
        this._markDirty(world, tile);
      }
      if (tile.tilled && !tile.crop) {
        if ((this.inv[slot.id] || 0) < 1) {
          this.toast(`没有【${seedDef?.name || slot.id}】了，按 [E] 更换种子或前往青云灵市采购！`, 'warn');
          this.syncBackpack();
          return;
        }
        this.inv[slot.id] -= 1;
        if (Math.floor(this.inv[slot.id] || 0) <= 0) this.syncBackpack();
        const cdef = CROPS[seedDef.crop] || CROPS.rice;
        tile.crop = { id: seedDef.crop, growth: 0, maxGrowth: cdef.growTime };
        tile.watered = true;
        if (typeof World.syncCropIndexForTile === 'function') World.syncCropIndexForTile(world, tile);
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
      if (tile.crop) {
        tile.watered = true;
        this._markDirty(world, tile);
        this.audio.play('water');
        this.triggerPlayerAction('water', tileCx, tileCy);
        this.effects.push({ type: 'water_splash', x: tileCx, y: tileCy, life: 0.30, maxLife: 0.30 });
        this.spawnParticles(tileCx, tileCy, '#57c4ad', 8, { gravity: 210, vyBias: -85, size: 2 });
        return;
      }
    }

    // 成熟作物 -> 一键收割
    if (tile?.crop && tile.crop.growth >= tile.crop.maxGrowth && distTile <= 118) {
      if (harvestCropTile(this, tile)) {
        this.stats.cropsHarvested = (this.stats.cropsHarvested || 0) + 1;
        if (this.stats.cropsHarvested === 1) this._celebrateFirstHarvest();
        evaluateTutorial(this);
      }
      return;
    }

    // 未搜刮旧世废墟 -> 一键搜刮
    if (tile?.ruin && !tile.ruin.looted && distTile <= 118) {
      lootRuinTile(this, tile);
      evaluateTutorial(this);
      return;
    }

    // 点击九州奇观 / 驻地仙子工匠 -> 直接触发奇观赐福与高清立绘对话
    if (this.activeLayer === 'surface' && world.landmarks?.length) {
      const clickedLm = findNearestLandmark(world, wx, wy, 56);
      if (clickedLm && Math.hypot(clickedLm.x - this.player.x, clickedLm.y - this.player.y) < 145) {
        interactLandmark(this, clickedLm);
        evaluateUltimateQuest(this);
        return;
      }
    }

    // 点击青云游商 -> 直接对话交易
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
          this.toast(`🏮 ${clickedMerchant.name || '青云游商'}：「先完成【${ch?.shortTitle || '开垦灵田'}】，老朽的青云灵市便为你开张！」`, 'warn');
        } else if (typeof Entities.interactMerchant === 'function') {
          Entities.interactMerchant(this, clickedMerchant);
        } else {
          this.ui.openModal('market');
        }
        return;
      }
    }

    // 点击野生灵兽 -> 靠近直接喂食驯服
    if (this.activeLayer === 'surface' && Array.isArray(this.beasts)) {
      const clickedBeast = this.beasts.find(b =>
        b && !b.tamed && b.hp > 0 && Math.hypot(b.x - wx, b.y - wy) < 40 && Math.hypot(b.x - this.player.x, b.y - this.player.y) < 125
      );
      if (clickedBeast) {
        feedOrTameBeast(this, clickedBeast, 50, true);
        evaluateTutorial(this);
        return;
      }
    }

    // 点击树木 / 矿石 / 灵草浆果 -> 自动采伐 / 采摘
    if (tile?.resource && distTile <= 118) {
      if (tile.resource.forage && typeof Entities.forageResourceTile === 'function') {
        Entities.forageResourceTile(this, tile);
      } else {
        mineResourceTile(this, tile, 28, true);
      }
      return;
    }

    // 点击上古地宫金箱 -> 一键开箱夺宝
    if (tile?.building?.id === 'tomb_chest' && !tile.building.looted && distTile <= 125) {
      if (typeof Entities.lootTombChest === 'function') {
        Entities.lootTombChest(this, tile);
      } else {
        tile.building.looted = true;
        this.addItem('credits', 150);
        this.addItem('spirit_stone', 12);
        this.audio.play('coin');
        this.toast('💰 开启【上古地宫金箱】获得灵石与灵币！', 'good');
      }
      return;
    }

    // 点击太初宗门大殿 / 储物枢纽 / 装配机 / 矿井 / 蓝图 -> 直接交互
    if (tile?.building && !tile.building.hostile && distTile <= 128) {
      if (tile.building.blueprint) {
        this.triggerPlayerAction('mine', tileCx, tileCy);
        this.addScreenShake(1.6);
        if (typeof Entities.hammerBlueprintTile === 'function') {
          Entities.hammerBlueprintTile(this, tile, 34);
        } else {
          tile.building.buildProgress = Math.min(100, (tile.building.buildProgress || 0) + 35);
          this.audio.play('build');
          this.spawnParticles(tileCx, tileCy, '#e6bc66', 7, { gravity: 240, vyBias: -90, size: 2 });
          if (tile.building.buildProgress >= 100) {
            delete tile.building.blueprint;
            tile.building.hp = tile.building.maxHp;
            this.spawnFloat(tileCx, ty * TILE_SIZE, '🔨 竣工！', '#e6bc66');
          }
        }
        return;
      }
      if (tile.building.id === 'sect_palace') {
        this.togglePalaceThrone(tile, tx, ty);
        return;
      }
      if (tile.building.id === 'collector') {
        this.audio.play('click');
        this.ui.openModal('inventory', 'warehouse');
        return;
      }
      if (tile.building.id === 'assembler') {
        const recLen = Math.max(1, ASSEMBLER_RECIPES?.length || 8);
        tile.building.recipeIdx = ((tile.building.recipeIdx || 0) + 1) % recLen;
        this._markDirty(world, tile);
        const rec = getAssemblerRecipe(tile.building.recipeIdx);
        this.audio.play('click');
        this.toast(`🏭 装配机配方已切换为：【${rec?.label || '默认'}】`, 'good');
        return;
      }
      if (tile.building.id === 'mine_shaft') {
        this.toggleCavernLayer();
        return;
      }
    }

    // 手持灵锄 -> 翻土 / 浇水
    if (slot?.type === 'tool' && slot.id === 'tool_hoe') {
      if (!tile || distTile > 118) { this.toast('距离太远，请走近些！', 'warn'); return; }
      if (tile.tilled) {
        tile.watered = true;
        if (typeof World.syncCropIndexForTile === 'function') World.syncCropIndexForTile(world, tile);
        this._markDirty(world, tile);
        this.audio.play('water');
        this.triggerPlayerAction('water', tileCx, tileCy);
        this.effects.push({ type: 'water_splash', x: tileCx, y: tileCy, life: 0.30, maxLife: 0.30 });
        this.spawnParticles(tileCx, tileCy, '#57c4ad', 8, { gravity: 210, vyBias: -85, size: 2 });
      } else if (tile.ground === 'grass' && !tile.resource && !tile.building && !tile.ruin) {
        tile.tilled = true;
        tile.watered = true;
        if (typeof World.syncCropIndexForTile === 'function') World.syncCropIndexForTile(world, tile);
        this._markDirty(world, tile);
        this.audio.play('mine');
        this.triggerPlayerAction('hoe', tileCx, tileCy);
        this.addScreenShake(1.4);
        this.spawnParticles(tileCx, tileCy, '#8c5e35', 8, { gravity: 250, vyBias: -95, size: 3 });
        this.spawnParticles(tileCx, tileCy, '#659e4c', 4, { gravity: 160, vyBias: -70, flutter: true, size: 2 });
      }
      return;
    }

    // 默认：挥动当前装备武器攻击（含攻城态劈砍敌方城门/兵营/城墙）
    playerAttack(this, wx, wy);
  }

  getNearbyInteractables() {
    const result = { primary: null, beastSkill: null };
    if (!this.running || !this.player) return result;
    const p = this.player;
    const world = this.getCurrentWorld();

    // 1. 九州奇观与驻地剧情 NPC（仅地表）
    if (this.activeLayer === 'surface' && world?.landmarks?.length) {
      const lm = findNearestLandmark(world, p.x, p.y, 96);
      if (lm) {
        const rawLbl = getLandmarkPromptLabel(lm) || `探访 ${lm.name || '九州奇观'}`;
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
    if (!result.primary && world && world.tiles) {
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
          if (t.building?.id === 'tomb_chest' && !t.building.looted) {
            act = { kind: 'tomb_chest', key: 'F', label: '开启 上古地宫金箱', target: t, variant: 'merchant', prio: 1 };
          } else if (t.ruin && !t.ruin.looted) {
            act = { kind: 'ruin', key: 'F', label: `搜刮 ${t.ruin.name || '现代废墟'}`, target: t, prio: 1 };
          } else if (t.building?.id === 'sect_palace' && !t.building.blueprint) {
            act = {
              kind: 'sect_palace',
              key: 'F',
              label: p.seatedAtPalace ? '离开宗主宝座' : '登临宗主宝座 · 开启统筹规划模式',
              target: t,
              tx: ptx + dx,
              ty: pty + dy,
              variant: 'merchant',
              prio: 1.5,
            };
          } else if (t.building?.id === 'mine_shaft') {
            act = { kind: 'mine_shaft', key: 'F', label: this.activeLayer === 'cavern' ? '返回表世界地表' : '潜入地脉矿洞', target: t, prio: 2 };
          } else if (t.building?.id === 'assembler') {
            const rec = getAssemblerRecipe(t.building.recipeIdx || 0);
            act = { kind: 'assembler', key: 'F', label: `切换装配配方 (${rec?.label || '产线'})`, target: t, prio: 2 };
          } else if (t.building?.id === 'collector') {
            act = { kind: 'collector', key: 'F', label: '打开宗门总仓库 (储物枢纽)', target: t, prio: 2 };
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
      if (bestTileAct) result.primary = bestTileAct;
    }

    // 3. 附近野生山海灵兽
    if (!result.primary && this.activeLayer === 'surface' && Array.isArray(this.beasts)) {
      let bestB = null, bestBDist = 85;
      for (const b of this.beasts) {
        if (!b || b.tamed || b.hp <= 0) continue;
        const d = Math.hypot(b.x - p.x, b.y - p.y);
        if (d < bestBDist) { bestBDist = d; bestB = b; }
      }
      if (bestB) {
        const spName = BEAST_SPECIES[bestB.speciesId]?.name || bestB.name || '灵兽';
        result.primary = { kind: 'beast', key: 'F', label: `喂食驯服 ${spName}`, target: bestB };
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
      || this.beasts.find(b => b.tamed && b.hp > 0);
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
    const { primary } = this.getNearbyInteractables();
    if (!primary) {
      this.toast('附近没有可交互的游商、宗门大殿、废墟、成熟灵植、矿井、装配机或野生灵兽。');
      return;
    }

    if (primary.kind === 'tomb_chest') {
      if (typeof Entities.lootTombChest === 'function') {
        Entities.lootTombChest(this, primary.target);
      } else {
        primary.target.building.looted = true;
        this.addItem('credits', 150);
        this.addItem('spirit_stone', 12);
        this.audio.play('coin');
        this.toast('💰 开启【上古地宫金箱】获得灵石与灵币！', 'good');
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
            label: bondData.storyTier ? `✨ 触发全新羁绊剧情（好感 ${bondData.affinity}）` : `💗 羁绊秘话与专属任务 (${bondData.hearts})`,
            style: 'gold',
            onClick: () => setTimeout(() => openCompanionBondDialogue(this, d), 40),
          });
        }
        choices.push(
          { label: '📋 打开门人分工面板', style: 'primary', onClick: () => this.ui.openModal('colony', 'disciples') },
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
        this.toast(`🏮 ${primary.target.name || '青云游商'}：「掌门先完成【${ch?.shortTitle || '第一章'}】，老朽的青云灵市便为你盛大开张！」`, 'warn');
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
      this.toast(`🏮 ${m.name || '青云游商'}：「${greet}」`, 'good');
      return;
    }
    if (primary.kind === 'ruin') {
      lootRuinTile(this, primary.target);
      evaluateTutorial(this);
      return;
    }
    if (primary.kind === 'mine_shaft') {
      this.toggleCavernLayer();
      return;
    }
    if (primary.kind === 'assembler') {
      const b = primary.target.building;
      const recLen = Math.max(1, ASSEMBLER_RECIPES?.length || 8);
      b.recipeIdx = ((b.recipeIdx || 0) + 1) % recLen;
      this._markDirty(this.getCurrentWorld(), primary.target);
      const rec = getAssemblerRecipe(b.recipeIdx);
      this.audio.play('click');
      this.toast(`🏭 装配机配方已切换为：【${rec?.label || '默认'}】`, 'good');
      return;
    }
    if (primary.kind === 'collector') {
      this.audio.play('click');
      this.ui.openModal('inventory', 'warehouse');
      return;
    }
    if (primary.kind === 'crop') {
      if (harvestCropTile(this, primary.target)) {
        this.stats.cropsHarvested = (this.stats.cropsHarvested || 0) + 1;
        if (this.stats.cropsHarvested === 1) this._celebrateFirstHarvest();
        evaluateTutorial(this);
      }
      return;
    }
    if (primary.kind === 'forage') {
      if (typeof Entities.forageResourceTile === 'function') {
        Entities.forageResourceTile(this, primary.target);
      } else {
        mineResourceTile(this, primary.target, 99, true);
      }
      return;
    }
    if (primary.kind === 'beast') {
      feedOrTameBeast(this, primary.target, 50, true);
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
      : this.beasts.find(b => b.tamed && b.hp > 0);
    if (!mounted) {
      this.toast('尚未驯服山海灵兽！靠近野生灵兽按 F 喂食或用麻醉镖驯服后可按 Q 施展绝技', 'warn');
    } else {
      this.toast(`✨ 【${mounted.name}】灵兽绝技蓄力就绪！`, 'good');
    }
  }

  _handleMountKey() {
    const p = this.player;
    if (p.mountId) {
      p.mountId = null;
      this.audio.play('click');
      this.toast('已下马！');
      return;
    }
    const near = this.beasts.find(b => b.tamed && b.hp > 0 && Math.hypot(b.x - p.x, b.y - p.y) < 220)
      || this.beasts.find(b => b.tamed && b.hp > 0);
    if (!near) {
      this.toast('尚未拥有驯服灵兽！在野外靠近灵鹿/蛮牛/白虎/青鸾按 F 喂食或用麻醉镖驯服', 'warn');
      return;
    }
    p.mountId = near.id;
    near.x = p.x; near.y = p.y;
    this.audio.play('gong');
    this.toast(`🐎 已骑乘【${near.name}】！`, 'good');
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
        scale: num(e.scale, 1),
        drops: e.drops, exp: e.exp, cult: e.cult,
        aiType: e.aiType, bossKey: e.bossKey,
        faction: e.faction, rewardCredits: e.rewardCredits,
        tombChamber: e.tombChamber,
        ...(e.isSplitChild ? { isSplitChild: true } : {}),
        ...(e._bloodWaveTag ? { _bloodWaveTag: e._bloodWaveTag } : {}),
        ...(e.shieldHp > 0 ? { shieldHp: Math.ceil(num(e.shieldHp, 0)) } : {}),
        ...(e._escortTag ? { _escortTag: e._escortTag } : {}),
      }));
  }

  _hydrateEnemies(list) {
    if (!Array.isArray(list)) return [];
    const num = (v, fb = 0) => (Number.isFinite(v) ? v : fb);
    return list
      .filter(e => e && num(e.hp, 0) > 0)
      .map(e => ({
        ...e,
        x: num(e.x, 0),
        y: num(e.y, 0),
        hp: num(e.hp, 1),
        maxHp: Math.max(1, num(e.maxHp, num(e.hp, 1))),
        dmg: num(e.dmg, 12),
        speed: num(e.speed, 65),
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
        ...(e.isSplitChild ? { isSplitChild: true } : {}),
        ...(e._bloodWaveTag ? { _bloodWaveTag: e._bloodWaveTag } : {}),
        ...(num(e.shieldHp, 0) > 0 ? { shieldHp: num(e.shieldHp, 0) } : {}),
      }));
  }

  buildSavePayload() {
    const safeLayer = this.activeLayer === 'cavern' ? 'cavern' : 'surface';
    const savePlayer = this.activeLayer === 'siege' && this.preSiegePos
      ? { ...this.player, x: this.preSiegePos.x, y: this.preSiegePos.y }
      : this.player;
    return {
      schemaVersion: 3,
      meta: {
        schemaVersion: 3,
        sectName: this.sectName, day: this.day, era: this.era,
        activeLayer: safeLayer,
        playerId: this.getPlayerId(), savedAt: new Date().toISOString(),
      },
      sectName: this.sectName, year: this.year, day: this.day, seasonIdx: this.seasonIdx,
      timeOfDay: this.timeOfDay, era: this.era,
      activeLayer: safeLayer,
      surfacePos: (this.surfacePos && Number.isFinite(this.surfacePos.x) && Number.isFinite(this.surfacePos.y))
        ? { x: Math.round(this.surfacePos.x), y: Math.round(this.surfacePos.y) }
        : null,
      inv: this.inv, ownedEquip: this.ownedEquip, backpackSlots: this.backpackSlots,
      unlockedTechs: this.unlockedTechs,
      activePolicies: this.activePolicies, completedQuests: this.completedQuests,
      stats: {
        ...(this.stats || {}),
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
      sectChronicle: Array.isArray(this.sectChronicle) ? this.sectChronicle.slice(-40) : [],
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
      tutorialDone: this.tutorialDone, tutorialStep: this.tutorialStep, unlockedSystems: this.unlockedSystems,
      player: savePlayer, disciples: this.disciples, beasts: this.beasts,
      merchants: this.merchants || [],
      enemies: {
        surface: this._compactEnemies(this.enemies?.surface),
        cavern: this._compactEnemies(this.enemies?.cavern),
      },
      worlds: {
        surface: typeof World.serializeWorld === 'function' ? World.serializeWorld(this.worlds.surface) : this.worlds.surface,
        cavern: typeof World.serializeWorld === 'function' ? World.serializeWorld(this.worlds.cavern) : this.worlds.cavern,
      },
    };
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
      this.toast('📤 已导出宗门存档 JSON 文件，可直接备份或发送给开发者！', 'good');
    } catch (err) {
      this.toast(`导出存档失败：${err?.message || '未知错误'}`, 'warn');
    }
  }

  importSaveJson(jsonText) {
    try {
      const data = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
      if (!data || !data.player || !data.worlds?.surface) {
        this.toast('存档格式无效，请选择正确的灵枢纪元 JSON 存档文件！', 'warn');
        return false;
      }
      try {
        localStorage.setItem('lingshu_save_autosave', JSON.stringify(data));
      } catch (_) {}
      this._applySaveData(data, '导入存档');
      return true;
    } catch (err) {
      this.toast(`解析存档 JSON 失败：${err?.message || '文件损坏'}`, 'warn');
      return false;
    }
  }

  async saveGame(slot = 'autosave', opts = {}) {
    if (!this.running) return;
    if (this._saving) {
      // 严禁静默丢弃：排入待写队列，当前写入完成后立即补写最新进度（保障 NG+ 轮回与秘境暂存 100% 必达）
      this._pendingSave = { slot, opts: { ...(opts || {}) } };
      return;
    }
    this._saving = true;
    try {
      const payload = this.buildSavePayload();
      const serialized = JSON.stringify(payload);
      let savedLocal = false;
      let savedCloud = false;
      try {
        // 自动滚动备份上一份有效存档，防意外断电/损坏丢档
        const primaryKey = `lingshu_save_${slot}`;
        const prevRaw = localStorage.getItem(primaryKey);
        if (prevRaw) {
          try {
            const prevParsed = JSON.parse(prevRaw);
            if (prevParsed && prevParsed.player && prevParsed.worlds?.surface) {
              localStorage.setItem(`${primaryKey}_backup`, prevRaw);
            }
          } catch (_) {}
        }
        localStorage.setItem(primaryKey, serialized);
        savedLocal = true;
      } catch (_) {}
      try {
        if (typeof window.lingshuDesktop?.cloud?.write === 'function') {
          const okDesk = await window.lingshuDesktop.cloud.write(`lingshu_${slot}.json`, serialized);
          if (okDesk) savedCloud = true;
        }
      } catch (_) {}
      try {
        const res = await fetch('/api/save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Player-Id': this.getPlayerId(),
          },
          body: JSON.stringify({ slot, data: payload }),
        });
        if (res.ok) savedCloud = true;
      } catch (_) {}
      if (!savedLocal && !savedCloud) {
        this.toast('⚠️ 存档写入失败（本地与云端均未成功），请尽快在设置页导出存档 JSON！', 'warn');
        return;
      }
      if (!opts.auto) this.audio.play('click');
      const suffix = (!savedCloud && savedLocal) ? '（仅本机缓存，联网后自动同步）' : '';
      this.toast(opts.auto ? `💾 自动存档完成（第 ${this.day} 日）${suffix}` : `💾 宗门进度已保存！${suffix}`, 'good');
    } finally {
      this._saving = false;
      if (this._pendingSave && this.running) {
        const next = this._pendingSave;
        this._pendingSave = null;
        this.saveGame(next.slot, next.opts);
      }
    }
  }

  async loadGame(slot = 'autosave') {
    const isValid = (d) => !!(d && d.player && d.worlds?.surface);
    const getTs = (d) => {
      const t = Date.parse(d?.meta?.savedAt || '');
      return Number.isFinite(t) ? t : 0;
    };
    let cloudData = null;
    let localData = null;
    let recoveredFromBackup = false;
    try {
      const res = await fetch(`/api/load/${slot}`, {
        headers: { 'X-Player-Id': this.getPlayerId() },
      });
      if (res.ok) {
        const parsed = await res.json();
        if (isValid(parsed)) cloudData = parsed;
      }
    } catch (_) {}
    if (!cloudData) {
      try {
        if (typeof window.lingshuDesktop?.cloud?.read === 'function') {
          const deskRaw = await window.lingshuDesktop.cloud.read(`lingshu_${slot}.json`);
          if (deskRaw) {
            const parsed = typeof deskRaw === 'string' ? JSON.parse(deskRaw) : deskRaw;
            if (isValid(parsed)) cloudData = parsed;
          }
        }
      } catch (_) {}
    }
    try {
      const raw = localStorage.getItem(`lingshu_save_${slot}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (isValid(parsed)) localData = parsed;
      }
    } catch (_) {}
    // 主存档损坏或解析失败时，自动回滚至滚动备份槽
    if (!localData) {
      try {
        const bakRaw = localStorage.getItem(`lingshu_save_${slot}_backup`);
        if (bakRaw) {
          const parsed = JSON.parse(bakRaw);
          if (isValid(parsed)) {
            localData = parsed;
            recoveredFromBackup = true;
          }
        }
      } catch (_) {}
    }

    let data = null;
    let localNewer = false;
    if (cloudData && localData) {
      if (getTs(localData) > getTs(cloudData)) {
        data = localData;
        localNewer = true;
      } else {
        data = cloudData;
      }
    } else {
      data = localData || cloudData;
      localNewer = !!localData && !cloudData;
    }

    if (!data) {
      this.toast('未找到有效存档文件！', 'warn');
      return;
    }
    if (localNewer) {
      // 断线期间本地产生的新进度优先载入，并静默补传回云端
      try {
        fetch('/api/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Player-Id': this.getPlayerId() },
          body: JSON.stringify({ slot, data }),
        }).catch(() => {});
      } catch (_) {}
    }
    this._applySaveData(data, recoveredFromBackup ? '从自动备份恢复' : '读取存档');
  }

  _applySaveData(data, actionLabel = '读取存档') {
    if (isSpaceBattleActive(this)) endSpaceBattle(this, false);
    if (Realm?.isSecretRealmActive?.(this)) Realm.extractSecretRealm?.(this, false);
    document.body.classList.remove('secret-realm-active');
    this.previewGame = null;
    this.sectName = data.sectName || '太初天工宗';
    this.year = data.year || 1; this.day = data.day || 1; this.seasonIdx = data.seasonIdx || 0;
    this._lastAutoSaveDay = this.day;
    this.timeOfDay = data.timeOfDay ?? 8; this.era = data.era || 0;
    this.weather = WEATHERS[0];
    this.isBloodMoon = false; this.bloodMoonWarning = 0; this.noiseLevel = 0;
    this.storytellerTimer = 60; this.activeEvent = null;
    this.power = { gen: 0, use: 0, ratio: 1 };
    this.powerLinks = [];
    this.afterimages = [];
    this._afterimagesDecayedByLoop = true;
    this.logisticsDrones = [];
    this.factoryThroughput = { itemsPerMin: 0, activeMachines: 0, droneCount: 0 };
    this.inv = data.inv || {}; this.ownedEquip = data.ownedEquip || ['wood_sword', 'cloth_robe'];
    this.backpackSlots = Array.isArray(data.backpackSlots) ? data.backpackSlots : null;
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
    this.camera.zoom = 1.5;
    this.marketMults = data.marketMults || initMarketPrices();
    this.settlements = data.settlements || JSON.parse(JSON.stringify(INITIAL_SETTLEMENTS));
    this.cosmos = data.cosmos || null;
    ensureCosmicState(this);
    this.player = { beastSkillCd: 0, daoPoints: 1, daoSkills: [], ...data.player, stealth: false, seatedAtPalace: false, hitFlash: 0, actionAnim: null };
    this.screenShake = 0;
    this.damageVignette = 0;
    this.hitstopTimer = 0;
    this.bossesDefeated = { ...(data.bossesDefeated || {}) };
    this.factionUpgrades = { ...(data.factionUpgrades || {}) };
    this.dailyCommissions = data.dailyCommissions || null;
    this._escortContract = data.escortContract || data._escortContract || null;
    this.equipAffixes = { ...(data.equipAffixes || {}) };
    this.festivalClaimed = (data.festivalClaimed && typeof data.festivalClaimed === 'object' && !Array.isArray(data.festivalClaimed))
      ? { ...data.festivalClaimed } : {};
    this.festivalWishClaimed = { ...(data.festivalWishClaimed || {}) };
    this.festivalBuff = data.festivalBuff || null;
    this.festivalBlessingDay = data.festivalBlessingDay || 0;
    this.festivalReforgeLuck = data.festivalReforgeLuck || 0;
    this.sectChronicle = Array.isArray(data.sectChronicle) ? [...data.sectChronicle] : [];
    this.bestiaryKills = (data.bestiaryKills && typeof data.bestiaryKills === 'object') ? { ...data.bestiaryKills } : {};
    this.loadoutPresets = Array.isArray(data.loadoutPresets) && data.loadoutPresets.length >= 3
      ? data.loadoutPresets.slice(0, 3) : [null, null, null];
    this.favoriteRecipes = Array.isArray(data.favoriteRecipes) ? [...data.favoriteRecipes] : [];
    this.realmBestDepth = Number.isFinite(Number(data.realmBestDepth)) ? Number(data.realmBestDepth) : 0;
    if (data.a11y && typeof data.a11y === 'object') {
      this.a11y = {
        reducedFlash: !!data.a11y.reducedFlash,
        noScreenShake: !!data.a11y.noScreenShake,
        lowFx: !!data.a11y.lowFx,
        fontScale: [100, 110, 120].includes(Number(data.a11y.fontScale)) ? Number(data.a11y.fontScale) : 100,
      };
      try { localStorage.setItem('lingshu_a11y', JSON.stringify(this.a11y)); } catch (_) {}
    }
    this.applyA11ySettings();
    this.overclockTimer = Math.max(0, Number.isFinite(Number(data.overclockTimer)) ? Number(data.overclockTimer) : 0);
    this.overclockCooldown = Math.max(0, Number.isFinite(Number(data.overclockCooldown)) ? Number(data.overclockCooldown) : 0);
    this.overclockHeatTimer = Math.max(0, Number.isFinite(Number(data.overclockHeatTimer)) ? Number(data.overclockHeatTimer) : 0);
    this.visitingCaravan = data.visitingCaravan || null;
    this._cosmicTradeTreaty = data._cosmicTradeTreaty || null;
    this._nextCaravanDay = Number.isFinite(Number(data._nextCaravanDay)) ? Number(data._nextCaravanDay) : 0;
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
    this._announcedFestivalKey = null;
    this._lastWeatherAmbience = null;
    this._lastAudioMood = null;
    document.getElementById('fishingMiniWidget')?.classList.add('hidden');
    document.getElementById('caravanBanner')?.classList.add('hidden');
    this.festivalActive = typeof Strategy.getActiveFestival === 'function' ? Strategy.getActiveFestival(this) : null;
    this.disciples = data.disciples || [];
    this.beasts = data.beasts || [];
    const hydrate = (w, fallback) => (w ? (typeof World.hydrateWorld === 'function' ? World.hydrateWorld(w) : w) : fallback);
    this.worlds = {
      surface: hydrate(data.worlds.surface, createSurfaceWorld(2026)),
      cavern: hydrate(data.worlds.cavern, createCavernWorld(8088)),
      siege: null,
    };
    try { generateWorldLandmarks(this.worlds.surface); } catch (_) {}
    const sx = (this.worlds.surface.spawnX || 44) * TILE_SIZE + 16;
    const sy = (this.worlds.surface.spawnY || 44) * TILE_SIZE + 16;
    this.merchants = (Array.isArray(data.merchants) && data.merchants.length > 0)
      ? data.merchants
      : (typeof Entities.createMerchant === 'function' ? [Entities.createMerchant(sx + 108, sy + 12, '青云游商·沈万山')] : []);
    this.enemies = {
      surface: this._hydrateEnemies(data.enemies?.surface),
      cavern: this._hydrateEnemies(data.enemies?.cavern),
      siege: [],
    };
    if (typeof Entities.ensureUniqueBosses === 'function') {
      try { Entities.ensureUniqueBosses(this); } catch (_) {}
    }
    if (typeof Entities.syncUidCounter === 'function') {
      try { Entities.syncUidCounter(this); } catch (_) {}
    }
    this.projectiles = []; this.effects = []; this.particles = []; this.floats = [];
    this.surfacePos = (data.surfacePos && Number.isFinite(data.surfacePos.x) && Number.isFinite(data.surfacePos.y))
      ? { x: data.surfacePos.x, y: data.surfacePos.y }
      : null;
    const restoredLayer = (data.activeLayer === 'cavern' && this.worlds?.cavern) ? 'cavern' : 'surface';
    this.activeLayer = restoredLayer;
    this._lastSimLayer = restoredLayer;
    this.camera.x = this.player.x; this.camera.y = this.player.y;
    if (!this.backpackSlots) this._initBackpack(!this.tutorialDone);
    else this.syncBackpack();
    this.running = true;
    this.audio.startBgm();
    this.ui.showGameHud();
    if (data.realmSnap && typeof Realm?.restoreSecretRealm === 'function') {
      try { Realm.restoreSecretRealm(this, data.realmSnap); } catch (_) {}
    }
    this.toast(`↺ 已成功${actionLabel}：【${this.sectName}】第 ${this.day} 日！`, 'good');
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
              playerAttack(this, this.player.x + Math.cos(ang) * 90, this.player.y + Math.sin(ang) * 90);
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

  // ===== 主循环 (60FPS) =====
  loop(now) {
    const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.running && this.previewGame) {
      // 标题界面实时像素宗门昼夜微缩画卷（镜头轻偏右，把右侧 68%+ 完整留给宗门灯火与灵兽流萤！）
      const pg = this.previewGame;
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
        updateFactory(pg, rawDt);
        this.renderer.render(pg, rawDt);
      } catch (_) {}
      requestAnimationFrame((t) => this.loop(t));
      return;
    }

    if (this.running) {
      // 360° 深空仙舟星舰大战全屏独占循环（跳过地面逻辑与地面渲染，保留成就与音频系统）
      if (isSpaceBattleActive(this)) {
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
        updateSpaceBattle(this, rawDt);
        renderSpaceBattle(this.renderer.ctx, this.canvas, this);
        requestAnimationFrame((t) => this.loop(t));
        return;
      }

      // v2.6 程序化肉鸽秘境独立独占循环（入场强清地表预警/弹幕/垂钓、冻结地表 elapsed 与连招计时器、切 realm 配乐）
      const inSecretRealm = !!Realm?.isSecretRealmActive?.(this);
      document.body.classList.toggle('secret-realm-active', inSecretRealm);
      if (inSecretRealm) {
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
        Realm.updateSecretRealm?.(this, rawDt);
        Realm.renderSecretRealm?.(this.renderer.ctx, this.canvas, this);
        requestAnimationFrame((t) => this.loop(t));
        return;
      }
      this._wasInSecretRealm = false;

      this._pollGamepad();

      // Shift 潜行/蹲伏状态实时同步
      if (this.player) {
        this.player.stealth = !!(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
      }

      // 重击微顿帧（hitstop）：仅衰减顿帧计时与保留渲染，爆发极致打击感！
      const inHitstop = (this.hitstopTimer || 0) > 0;
      if (inHitstop) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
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

      const simDt = (this.ui.currentModal || this.activeEvent || this.npcDialogueOpen || inHitstop || isPrologueActive()) ? 0 : rawDt * this.speed;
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
      const fishWasActive = !!this.fishingMini?.active;
      if (fishWasActive) {
        if (!this.ui.currentModal && !this.activeEvent && !this.npcDialogueOpen && this.speed > 0) {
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

      // 连续左键攻击或连铺传送带/神行青石砖
      if (this.mouse.down && simDt > 0 && !this.ui.currentModal && !this.fishingMini?.active) {
        if (this.buildSelection === 'belt' || this.buildSelection === 'stone_floor') this._placeBuildingAtHover();
        else if (!this.buildSelection && this.controlMode === 'rpg' && this.getActiveSlot()?.type === 'weapon') {
          playerAttack(this, this.mouse.worldX, this.mouse.worldY);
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

      if (simDt > 0) {
        const prevPx = this.player.x;
        const prevPy = this.player.y;
        updatePlayer(this, simDt);

        // 脚步扬尘微粒（每 ~0.22s 随地形色飘起轻尘）
        const movedDist = Math.hypot(this.player.x - prevPx, this.player.y - prevPy);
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

        updateDisciples(this, simDt);
        updateBeasts(this, simDt);
        updateCombatAndEnemies(this, simDt);
        updateFactory(this, simDt);
        updateWorldTimeAndEconomy(this, simDt);
        evaluateUltimateQuest(this);

        // 每 2 个游戏日自动存档一次（非攻城态）
        if (this.activeLayer !== 'siege' && this.day >= (this._lastAutoSaveDay || 1) + 2) {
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
      for (let i = this.floats.length - 1; i >= 0; i--) {
        const ft = this.floats[i];
        ft.y -= 28 * rawDt; ft.life -= rawDt;
        if (ft.life <= 0) this.floats.splice(i, 1);
      }

      this.renderer.render(this, rawDt);

      this.hudTick += rawDt;
      if (this.hudTick >= 0.16) {
        this.hudTick = 0;
        this.ui.updateHud();
        // 环境天气雨声/春雷分层音频同步（仅地表生效，入洞/攻城静音雨景）
        if (typeof this.audio?.setWeatherAmbience === 'function') {
          const ambId = this.activeLayer === 'surface' ? (this.weather?.id || 'clear') : 'clear';
          if (this._lastWeatherAmbience !== ambId) {
            this._lastWeatherAmbience = ambId;
            this.audio.setWeatherAmbience(ambId);
          }
        }
        // 动态语境自适应古风配乐切换（昼/夜/佳节/矿洞/战斗/攻城）
        if (typeof this.audio?.setMood === 'function') {
          let mood = 'day';
          if (this.activeLayer === 'siege') {
            mood = 'siege';
          } else if (this.isBloodMoon) {
            mood = 'combat';
          } else {
            const curEn = this.getCurrentEnemies();
            const hasCombat = curEn.some(e => e && e.hp > 0 && (e.isBoss || (e.aggro && Math.hypot(e.x - this.player.x, e.y - this.player.y) < 340)));
            if (hasCombat) mood = 'combat';
            else if (this.activeLayer === 'cavern') mood = 'cavern';
            else if (this.activeLayer === 'surface' && (Strategy.getActiveFestival?.(this) || this.festivalActive)) mood = 'festival';
            else if (this.timeOfDay < 6 || this.timeOfDay >= 19.5) mood = 'night';
          }
          if (this._lastAudioMood !== mood) {
            this._lastAudioMood = mood;
            this.audio.setMood(mood);
          }
        }
      }
    }

    requestAnimationFrame((t) => this.loop(t));
  }
}

window.game = new LingShuGame();
