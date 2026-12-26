// 全系统交互 UI 控制器 (93%视野极简古风边角HUD + 统一[E]宗门卷轴 + 行囊同步10格快捷栏 + 天工军团整编 + 三大演化树 + 诸天星图)
import {
  ITEMS, CROPS, BUILDINGS, EQUIPMENT, RECIPES, TECHS, ERAS, POLICIES,
  REALMS, BEAST_SPECIES, QUESTS, FACTIONS, SEASONS, WEATHERS, TILE_SIZE,
  TUTORIAL_CHAPTERS, DAO_BRANCHES, DAO_SKILLS, ARMY_UNITS, ELDER_TITLES,
  ITEM_CATEGORY_ORDER, ITEM_CATEGORY_META, getItemCategory, getItemCategoryMeta, getRecipeCategory
} from './config.js';
import * as Config from './config.js';
import {
  getSellPrice, getBuyPrice, researchTech, togglePolicy,
  triggerStorytellerEvent, ALL_UNLOCK_KEYS, isSystemUnlocked,
  getUnlockChapterForKey, evaluateTutorial, hasDaoSkill, unlockDaoSkill,
  getDiscipleMoodThoughts
} from './strategy.js';
import * as Strategy from './strategy.js';
import * as Factory from './factory.js';
import { triggerBreakthrough, createDisciple, createBeast, createSiegeUnit } from './entities.js';
import * as Entities from './entities.js';
import {
  getScaleMeta, ensureCosmicState, getCosmicNodes, findCosmicNodeAt,
  calculateCosmicPower, canAscendScale, ascendToNextScale, getCosmicGiftCost,
  diplomacyGiftCosmic, peacefulAnnexCosmic, autoConquerCosmicNode,
  getCosmicFactionLabel, renderCosmicCanvas,
  COSMIC_MEGASTRUCTURES, buildCosmicMegastructure
} from './cosmos.js';
import * as Cosmos from './cosmos.js';
import { getPortraitDataUrl, getPortraitKeyForDisciple, openNpcDialogue } from './portraits.js';
import * as Portraits from './portraits.js';
import {
  getFactionProfile, getOwnedFactionBonuses, triggerFactionTalk,
  canExecuteFactionSpecialAction, executeFactionSpecialAction
} from './factions.js';
import * as Factions from './factions.js';
import { cavernFoldTarget } from './world.js';
import { getUltimateQuestStatus } from './landmarks.js';
import { renderAchievementsPanel } from './achievements.js';
import * as World from './world.js';
import * as Realm from './realm.js';
import * as Bonds from './bonds.js';
import * as SpaceBattle from './spacebattle.js';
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
import * as Farming from './farming.js';
import * as FarmEconomy from './farmEconomy.js';
import * as ColonyZones from './colonyZones.js';
import * as SandboxFusion from './sandboxFusion.js';
import {
  PlanetGlobeView, bakePlanetTexture, evaluatePlanetLandingTile,
  findPlanetLandingSpots, PLANET_MAP_STRATEGIES,
} from './planetGlobe.js';
import {
  renderGraphicalTechConstellation,
  renderGraphicalMeridianCultivation,
  renderIllustratedBestiaryCodex,
} from './visualUiCodex.js';
import {
  renderPrestigeCharacterSheet,
  renderGraphicalBuildVault,
  renderGraphicalCraftForge,
  renderGraphicalEraTimeline,
  renderGraphicalPolicyHall,
  renderGraphicalOfferingAltars,
  renderGraphicalAchievementsHall,
  renderGraphicalArmyDock,
  renderGraphicalRoomsConstellation,
  renderGraphicalStorytellerAltar,
} from './visualUiOverhaul.js';
import {
  renderGraphicalPocketAndWarehouse,
  renderGraphicalMarketPavilion,
  renderGraphicalColonyRoster,
  renderGraphicalCraftSpecials,
  renderGraphicalSaveCenter,
  renderGraphicalTownServices,
} from './visualUiComplete.js';
import {
  renderUnifiedSpaceAstrolabe,
} from './worldDepthAndAi.js';
import {
  renderGroundedAerospaceHubPanel,
  purchaseShipWithCredits,
} from './starportIndustry.js';
import {
  playOpeningPrologue, openPrologueReplay, isPrologueActive,
  OPENING_SCENARIOS, STORYTELLERS, DIFFICULTY_PRESETS, LANDING_SITES,
  COLONIST_SKILL_KEYS, hashSeedString, rollColonistCandidate, rollPartyForScenario, rollStartingPet,
} from './intro.js';
import { getUiIconHtml, hydrateUiIcons, hasUiIcon } from './uiIcons.js';
import * as Armory from './armory.js';
import {
  PASTORAL_ITEMS, PASTORAL_CROPS, PASTORAL_BUILDINGS,
  GEODE_LOOT_TABLES, PASTORAL_DISH_BUFFS,
} from './pastoralCatalog.js';
import * as ArtisanMachines from './artisanMachines.js';
import * as BossPatterns from './bossPatterns.js';
import * as Ranching from './ranching.js';
import * as DwarfFortress from './dwarfFortress.js';
import * as LivingWorld from './livingWorld.js';
import * as ColonySim from './colonySim.js';
import * as CoreOverhaul from './coreOverhaul.js';
import * as CharAppearance from './characterAppearance.js';

const MODAL_LABELS = {
  profile: '角色与个人属性 [U]',
  inventory: '随身背包与宗门仓库 [E]',
  build: '营造天工 [B]',
  craft: '装备炼丹 [I]',
  tech: '科技与文明演化树 [K]',
  colony: '门人灵兽 [P]',
  worldmap: '诸天星图 [M]',
  market: '青云灵市 [V]',
  oracle: '天道灵智 [G]',
  codex: '万象录 [H]',
  realm: '程序化肉鸽秘境',
  caravan: '来访行商车队',
  saves: '宗门存读档中心',
  coop: '联机共修房间',
  pause: '宗门系统菜单 [Esc]',
  quickload: '快速读档确认 [F8]',
};

const SEASON_CN = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
const ROMANS = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];
const SLOT_DRAG_MIME = 'application/x-lingshu-slot';
const STUDIO_DIRS_FALLBACK = Object.freeze(['south', 'east', 'north', 'west']);
const DIR_SHORT_LABELS = Object.freeze({ south: '正', east: '右', north: '背', west: '左' });
const DIR_FULL_LABELS = Object.freeze({ south: '正面', east: '右侧面', north: '背面', west: '左侧面' });
const FALLBACK_LINEAGES = Object.freeze([
  { id: 'human',        name: '九州凡裔', tag: '五行道体' },
  { id: 'fox_yaoxiu',   name: '青丘狐裔', tag: '山海灵狐' },
  { id: 'tiger_yaoxiu', name: '白虎战裔', tag: '庚金战魄' },
  { id: 'dragon_born',  name: '苍龙灵裔', tag: '沧溟龙脉' },
  { id: 'lingyu',       name: '太虚羽裔', tag: '感气仙翎' },
  { id: 'xuanjia',      name: '玄面游侠', tag: '暗金兽面' },
  { id: 'juxiong',      name: '昆仑巨灵', tag: '古巫金身' },
  { id: 'jiou',         name: '天工偃甲', tag: '墨家灵躯' },
]);
const UI_KEYBIND_DEFS = Object.freeze([
  { id: 'moveUp',    label: '向上移动',     group: '移动与探索', defaultCode: 'KeyW' },
  { id: 'moveDown',  label: '向下移动',     group: '移动与探索', defaultCode: 'KeyS' },
  { id: 'moveLeft',  label: '向左移动',     group: '移动与探索', defaultCode: 'KeyA' },
  { id: 'moveRight', label: '向右移动',     group: '移动与探索', defaultCode: 'KeyD' },
  { id: 'dodge',     label: '闪避翻滚',     group: '战斗与交互', defaultCode: 'Space' },
  { id: 'wheel',     label: '快捷轮盘/兽技', group: '战斗与交互', defaultCode: 'KeyQ' },
  { id: 'interact',  label: '万象交互',     group: '战斗与交互', defaultCode: 'KeyF' },
  { id: 'scroll',    label: '宗门卷轴/背包', group: '宗门卷轴与界面', defaultCode: 'KeyE' },
  { id: 'character', label: '角色属性',     group: '宗门卷轴与界面', defaultCode: 'KeyU' },
  { id: 'colony',    label: '门人军团',     group: '宗门卷轴与界面', defaultCode: 'KeyP' },
  { id: 'tech',      label: '演化树',       group: '宗门卷轴与界面', defaultCode: 'KeyK' },
  { id: 'worldmap',  label: '九州星图',     group: '宗门卷轴与界面', defaultCode: 'KeyM' },
  { id: 'settings',  label: '系统设置',     group: '宗门卷轴与界面', defaultCode: 'KeyG' },
]);

export class UIManager {
  constructor(game) {
    this.game = game;
    this.currentModal = null;
    this.currentTab = null;
    this.selectedSettlementId = 'qingyun';
    this.invFilter = 'all';
    this.invSearch = '';
    this.warehouseFilter = 'all';
    this.warehouseSearch = '';
    this.marketBuyFilter = 'all';
    this.marketSellFilter = 'all';
    this.marketShowAllSeasonSeeds = false;
    this.pastoralCodexGroup = 'all';
    this.pastoralCodexOwnedOnly = false;
    this.craftRecipeFilter = 'all';
    this.invDrawerOpen = false;
    this.selectedInvItem = null;
    this.selectedBackpackIdx = null;
    this._invSwapSourceIdx = null;
    this.questCollapsed = false;
    this.minimapOpen = false;
    this.logOpen = false;
    this.discipleReplies = {};
    this.llmTestState = null;
    this._worldMapRaf = null;
    this._planetGlobe = null;
    this._worldMapViewMode = 'globe';
    this._zoneToolbarEl = null;
    this._lastZoneToolbarSig = '';
    this._unlockBannerTimer = null;
    this._justUnlocked = new Set();
    let savedUiFull = false;
    let savedHideClc = false;
    try {
      savedUiFull = localStorage.getItem('lingshu_ui_all_menus') === '1';
      savedHideClc = localStorage.getItem('lingshu_hide_clc') === '1';
    } catch (_) {}
    this._uiFullMode = savedUiFull;
    this._controlsCardDismissed = savedHideClc;
    this._hotkeyShowAdvanced = false;
    this._manualRevealedUiKeys = new Set();
    this._uiMilestoneCache = { at: -1, flags: null };
    this._seenUiMilestones = null;
    if (this.game && typeof this.game === 'object') {
      this.game.isUiEntryVisible = (key) => this.isUiEntryVisible(key);
      this.game.isUiJustUnlocked = (key) => this._justUnlocked.has(key);
      this.game.getUiBuildTier = () => this.getBasicBuildTier();
    }
    this._fishingMiniVisible = false;
    this._lastFishingIconKey = null;
    this.hotkeyOverlayOpen = false;
    this.recipeFavOnly = false;
    this.realmHardMode = false;
    this.bestiaryFilter = 'all';
    this.chronicleFilter = 'all';
    this.passEcoCollapsed = true;
    this.v30WorldBarCollapsed = true;
    this.selectedVehicleId = null;
    this.selectedGroundPartId = 'armor_plate';
    this.selectedOrbitalModId = 'hull_keel';
    this._lastEdictSig = '';
    this._lastOrbitalRibbonSig = '';
    this._lastRaidRibbonSig = '';
    this._lastVehicleHudSig = '';
    this._lastRiftRibbonSig = '';
    this._lastRiftVictorySig = '';
    this._dismissedRiftVictoryKey = '';
    this._lastPendingLettersSig = '';
    this._lastDownedSig = '';
    this._lastBlessingSig = '';
    this.radialWheelOpen = false;
    this.radialSelectedIdx = -1;
    this._radialSectors = [];
    this._radialMouseHandler = null;
    this.coopChatOpen = false;
    this._coopPollTimer = null;
    this._saveCenterConfirm = null;
    this._pauseConfirmTitle = false;
    this._saveCenterRenderSeq = 0;
    this._quickLoadSlot = 'autosave';
    this._logBuffer = [];
    this._lastModalRenderKey = null;
    this._hotbarNodes = null;
    this._hotbarSigs = [];
    this._lastZoneTierKey = null;
    this._lastZoneToastAt = 0;
    this._selectedStartingColonistIdx = 0;
    this._studioPreviewDir = 'south';
    this._studioSubTab = 'appearance';
    this._studioAnimRaf = null;
    this._studioWalkFrame = 0;
    this._studioWalkAcc = 0;
    this._studioAnimLastTs = 0;
    this._disciplePortraitDirs = {};
    this._capturingKeybindAction = null;
    this._entryGuideRemainingMs = 0;
    this._entryGuideLastTick = 0;
    this._entryGuideHoverCount = 0;
    this._entryGuideHoverTimer = null;
    this._customSelectClosers = [];
    this._customSelectGlobalBound = false;
    this._bindStaticElements();
    try { hydrateUiIcons(document); } catch (_) {}
  }

  _closeAllCustomSelects(exceptWrap = null) {
    const alive = [];
    for (const item of this._customSelectClosers) {
      if (!item?.wrap || !item.wrap.isConnected) continue;
      alive.push(item);
      if (exceptWrap && item.wrap === exceptWrap) continue;
      item.close();
    }
    this._customSelectClosers = alive;
  }

  _closeAnyOpenCustomSelect() {
    let closedAny = false;
    const alive = [];
    for (const item of (this._customSelectClosers || [])) {
      if (!item?.wrap || !item.wrap.isConnected) continue;
      alive.push(item);
      if (item.wrap.classList.contains('is-open')) {
        item.close();
        closedAny = true;
      }
    }
    this._customSelectClosers = alive;
    return closedAny;
  }

  _bindCustomSelectGlobals() {
    if (this._customSelectGlobalBound || typeof document === 'undefined') return;
    this._customSelectGlobalBound = true;
    document.addEventListener('click', () => this._closeAllCustomSelects(null));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this._closeAnyOpenCustomSelect()) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
  }

  _enhanceSelectWithLsDropdown(selectOrId, opts = {}) {
    const sel = typeof selectOrId === 'string' ? document.getElementById(selectOrId) : selectOrId;
    if (!sel || sel.dataset.lsEnhanced === '1') return null;
    this._bindCustomSelectGlobals();
    sel.dataset.lsEnhanced = '1';
    sel.classList.add('ls-native-select-sr');

    const compact = !!opts.compact;
    const swatches = opts.swatches || null;
    const wrap = document.createElement('div');
    wrap.className = `ls-select${compact ? ' is-compact' : ''}${opts.dropup ? ' is-dropup' : ''}`;
    if (sel.id) wrap.dataset.forSelect = sel.id;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ls-select-trigger';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const menu = document.createElement('div');
    menu.className = 'ls-select-menu hidden';
    menu.setAttribute('role', 'listbox');

    const parseLabel = (raw) => {
      const s = String(raw || '').trim();
      if (compact) return { main: s, sub: '' };
      const m = /^([^（(]+)[（(]([^）)]+)[）)]$/.exec(s);
      if (m) return { main: m[1].trim(), sub: m[2].trim() };
      return { main: s, sub: '' };
    };

    const closeSelf = () => {
      wrap.classList.remove('is-open');
      menu.classList.add('hidden');
      trigger.setAttribute('aria-expanded', 'false');
    };

    const renderTriggerAndMenu = () => {
      const curOpt = sel.options[sel.selectedIndex] || sel.options[0];
      const curParts = parseLabel(curOpt?.textContent || '');
      const curSwatch = swatches ? (swatches[curOpt?.value] || curOpt?.dataset?.swatch || '') : (curOpt?.dataset?.swatch || '');
      trigger.innerHTML = `
        <span class="ls-select-trigger-text">
          <span class="ls-select-main">${curSwatch ? `<span class="ls-select-swatch" style="background:${this._esc(curSwatch)}"></span>` : ''}${this._esc(curParts.main)}</span>
          ${curParts.sub ? `<span class="ls-select-sub">${this._esc(curParts.sub)}</span>` : ''}
        </span>
        <svg class="ls-select-arrow" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4 L6 8.5 L10 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"/></svg>
      `;
      menu.innerHTML = '';
      for (const opt of Array.from(sel.options)) {
        const p = parseLabel(opt.textContent);
        const optSw = swatches ? (swatches[opt.value] || opt.dataset?.swatch || '') : (opt.dataset?.swatch || '');
        const item = document.createElement('button');
        item.type = 'button';
        item.className = `ls-select-option ${opt.value === sel.value ? 'is-selected' : ''}`;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', opt.value === sel.value ? 'true' : 'false');
        item.dataset.value = opt.value;
        item.innerHTML = `
          <span class="ls-select-opt-mark" aria-hidden="true">◆</span>
          <span class="ls-select-opt-body">
            <span class="ls-select-opt-title">${optSw ? `<span class="ls-select-swatch" style="background:${this._esc(optSw)}"></span>` : ''}${this._esc(p.main)}</span>
            ${p.sub ? `<span class="ls-select-opt-desc">${this._esc(p.sub)}</span>` : ''}
          </span>
        `;
        item.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (sel.value !== opt.value) {
            sel.value = opt.value;
            sel.dispatchEvent(new Event('change', { bubbles: true }));
          }
          closeSelf();
          renderTriggerAndMenu();
          this.game.audio?.play?.('click');
        });
        menu.appendChild(item);
      }
    };

    this._customSelectClosers.push({ wrap, close: closeSelf });

    trigger.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const willOpen = menu.classList.contains('hidden');
      this._closeAllCustomSelects(willOpen ? wrap : null);
      if (willOpen && !opts.dropup && typeof window !== 'undefined') {
        const rect = wrap.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        wrap.classList.toggle('is-dropup', spaceBelow < 210 && rect.top > spaceBelow);
      }
      wrap.classList.toggle('is-open', willOpen);
      menu.classList.toggle('hidden', !willOpen);
      trigger.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      this.game.audio?.play?.('click');
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeSelf();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        const nextIdx = (sel.selectedIndex + step + sel.options.length) % sel.options.length;
        sel.selectedIndex = nextIdx;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        renderTriggerAndMenu();
      }
    });

    sel.addEventListener('change', renderTriggerAndMenu);
    sel.insertAdjacentElement('afterend', wrap);
    wrap.append(trigger, menu);
    renderTriggerAndMenu();
    return wrap;
  }

  _initCustomTitleSelects() {
    this._enhanceSelectWithLsDropdown('selectStoryteller');
    this._enhanceSelectWithLsDropdown('selectOrigin');
  }

  _getStudioDirs() {
    return Array.isArray(CharAppearance.CHAR_DIRS) && CharAppearance.CHAR_DIRS.length === 4
      ? CharAppearance.CHAR_DIRS
      : STUDIO_DIRS_FALLBACK;
  }

  _getLineageCatalog() {
    return Array.isArray(CharAppearance.LINEAGES) && CharAppearance.LINEAGES.length > 0
      ? CharAppearance.LINEAGES
      : FALLBACK_LINEAGES;
  }

  _resolveEntityLineageMeta(ent) {
    const lineages = this._getLineageCatalog();
    const ap = ent?.appearance;
    if (ap && typeof ap === 'object') {
      if (typeof ap.lineage === 'string') {
        const byId = lineages.find(l => l.id === ap.lineage);
        if (byId) return byId;
      }
      if (Number.isInteger(ap.lineageIdx) && lineages[ap.lineageIdx]) {
        return lineages[ap.lineageIdx];
      }
    }
    return lineages[0];
  }

  _getPortraitUrlForDir(ent, dir = 'south') {
    try {
      if (typeof CharAppearance.getCharacterPortraitDataUrl === 'function') {
        CharAppearance.ensureEntityAppearance(ent);
        const url = CharAppearance.getCharacterPortraitDataUrl(ent, { dir });
        if (url) return url;
      }
    } catch (_) {}
    try {
      const key = ent?.portraitKey || getPortraitKeyForDisciple(ent);
      return getPortraitDataUrl(key, dir);
    } catch (_) {
      return '';
    }
  }

  _syncLegacySixSkillsFromColonySkills(ent) {
    if (!ent || !ent.skills || typeof ent.skills !== 'object') return;
    const s = ent.skills;
    if (s.melee !== undefined || s.shooting !== undefined) {
      s.combat = Math.max(1, Math.min(20, Math.max(Number(s.melee) || 0, Number(s.shooting) || 0)));
    }
    if (s.plants !== undefined) s.farm = Math.max(1, Math.min(20, Number(s.plants) || 0));
    if (s.mining !== undefined) s.mine = Math.max(1, Math.min(20, Number(s.mining) || 0));
    if (s.construction !== undefined) s.build = Math.max(1, Math.min(20, Number(s.construction) || 0));
    if (s.crafting !== undefined) s.craft = Math.max(1, Math.min(20, Number(s.crafting) || 0));
    if (s.intellectual !== undefined) s.research = Math.max(1, Math.min(20, Number(s.intellectual) || 0));
  }

  _ensureStudioEntity(ent, seedHint = 1001, isPlayer = false) {
    if (!ent || typeof ent !== 'object') return ent;
    CharAppearance.ensureEntityAppearance(ent, isPlayer ? { isPlayer: true } : null);
    if (typeof CharAppearance.normalizeAppearance === 'function') {
      ent.appearance = CharAppearance.normalizeAppearance(ent.appearance);
    }
    if (ent.appearance && typeof ent.appearance === 'object') {
      const lineages = this._getLineageCatalog();
      if (!Number.isInteger(ent.appearance.lineageIdx)) {
        const foundIdx = lineages.findIndex(l => l.id === ent.appearance.lineage);
        ent.appearance.lineageIdx = foundIdx >= 0 ? foundIdx : 0;
      }
      ent.appearance.lineage = lineages[ent.appearance.lineageIdx]?.id || 'human';
      if (ent.appearance.gender) ent.gender = ent.appearance.gender;
    }
    if (typeof ColonySim.ensureColonistBackstoryFields === 'function') {
      ColonySim.ensureColonistBackstoryFields(ent, seedHint);
    } else {
      const clampedAge = Math.max(16, Math.min(120, Math.round(Number(ent.age) || (isPlayer ? 24 : 26))));
      ent.age = clampedAge;
      const cCat = Array.isArray(ColonySim.CHILDHOOD_CATALOG) ? ColonySim.CHILDHOOD_CATALOG : [];
      const aCat = Array.isArray(ColonySim.ADULTHOOD_CATALOG) ? ColonySim.ADULTHOOD_CATALOG : [];
      if (!ent.childhood && cCat.length) ent.childhood = cCat[Math.abs(seedHint) % cCat.length].name;
      if (!ent.adulthood && aCat.length) ent.adulthood = aCat[Math.abs(seedHint * 3) % aCat.length].name;
    }
    // 补全 12 艺初始值（不覆盖已有数值）
    const hasAll12 = ent.skills && ColonySim.SKILL_DEFS.every(sk => Number.isFinite(Number(ent.skills[sk.id])));
    if (!hasAll12) {
      const rolled = ColonySim.rollColonistCandidate(seedHint);
      const legacy = ent.skills || {};
      const nextSkills = { ...rolled.skills };
      if (Number.isFinite(Number(legacy.combat))) { nextSkills.melee = Math.max(nextSkills.melee, Number(legacy.combat)); nextSkills.shooting = Math.max(nextSkills.shooting, Number(legacy.combat) - 1); }
      if (Number.isFinite(Number(legacy.farm))) nextSkills.plants = Number(legacy.farm);
      if (Number.isFinite(Number(legacy.mine))) nextSkills.mining = Number(legacy.mine);
      if (Number.isFinite(Number(legacy.build))) nextSkills.construction = Number(legacy.build);
      if (Number.isFinite(Number(legacy.craft))) nextSkills.crafting = Number(legacy.craft);
      if (Number.isFinite(Number(legacy.research))) nextSkills.intellectual = Number(legacy.research);
      ent.skills = { ...legacy, ...nextSkills };
      ent.passions = { ...rolled.passions, ...(ent.passions || {}) };
      if (!Array.isArray(ent.traits) || ent.traits.length === 0) ent.traits = [...rolled.traits];
      if (typeof ColonySim.applyColonistProfileEdits === 'function') {
        ColonySim.applyColonistProfileEdits(ent, { age: ent.age, childhood: ent.childhood, adulthood: ent.adulthood });
      }
    }
    this._syncLegacySixSkillsFromColonySkills(ent);
    if (ent.childhood && ent.adulthood) {
      ent.bg = `${ent.childhood} · ${ent.adulthood}`;
    }
    return ent;
  }

  _rerollColonistStatsPreservingLook(ent, seed = Date.now(), isPlayer = false) {
    if (!ent || typeof ent !== 'object') return ent;
    const savedApp = ent.appearance ? { ...ent.appearance } : null;
    const savedSeed = ent.appearanceSeed;
    const savedName = ent.name;
    const savedRole = ent.role;
    const savedIsPlayer = isPlayer || !!ent.isPlayer;
    const savedSlotIdx = ent.slotIdx;
    const savedAge = ent.age;
    const savedChild = ent.childhood;
    const savedChildId = ent.childhoodId;
    const savedAdult = ent.adulthood;
    const savedAdultId = ent.adulthoodId;
    const savedIncapable = ent.incapable;
    const fn = typeof ColonySim.rerollColonistStatsOnly === 'function'
      ? ColonySim.rerollColonistStatsOnly
      : ColonySim.rerollColonistStats;
    const next = typeof fn === 'function' ? fn(ent, seed) : ColonySim.rollColonistCandidate(seed);
    Object.assign(ent, next, {
      name: savedName || next.name,
      role: savedRole || (savedIsPlayer ? 'player' : 'worker'),
      ...(savedIsPlayer ? { isPlayer: true } : {}),
      slotIdx: savedSlotIdx,
      appearance: savedApp || next.appearance,
      appearanceSeed: savedSeed !== undefined ? savedSeed : ent.appearanceSeed,
      gender: savedApp?.gender || next.gender || ent.gender,
      age: savedAge ?? next.age,
      childhood: savedChild || next.childhood,
      childhoodId: savedChildId || next.childhoodId,
      adulthood: savedAdult || next.adulthood,
      adulthoodId: savedAdultId || next.adulthoodId,
      incapable: savedIncapable ?? ent.incapable ?? null,
    });
    this._ensureStudioEntity(ent, seed, savedIsPlayer);
    return ent;
  }

  _stopStudioPreviewAnim() {
    if (this._studioAnimRaf) {
      cancelAnimationFrame(this._studioAnimRaf);
      this._studioAnimRaf = null;
    }
    this._studioAnimLastTs = 0;
    this._studioWalkAcc = 0;
  }

  _drawStudioPreviewSprite(canvasEl, ent, isPlayer = false, walkFrame = 0) {
    if (!canvasEl || !canvasEl.isConnected) return false;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return false;

    const w = canvasEl.width || 64;
    const h = canvasEl.height || 80;
    const dir = this._studioPreviewDir || 'south';

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);

    let spr = null;
    try {
      CharAppearance.ensureEntityAppearance(ent);
      spr = CharAppearance.getCharacterMapSprite(ent, walkFrame ? (walkFrame & 3) : 0, { dir, isPlayer });
    } catch (_) {}

    if (spr) {
      ctx.drawImage(spr, 0, 0, w, h);
    }
    return true;
  }

  _startStudioIdleAnim(canvasEl, ent, isPlayer = false) {
    this._stopStudioPreviewAnim();
    this._studioWalkFrame = 0;
    this._studioWalkAcc = 0;
    this._studioAnimLastTs = performance.now();
    this._drawStudioPreviewSprite(canvasEl, ent, isPlayer, 0);

    const tick = (now) => {
      if (!canvasEl || !canvasEl.isConnected) {
        this._studioAnimRaf = null;
        return;
      }
      const dt = Math.min(0.12, Math.max(0, (now - (this._studioAnimLastTs || now)) / 1000));
      this._studioAnimLastTs = now;
      this._studioWalkAcc += dt;
      if (this._studioWalkAcc >= 0.24) {
        this._studioWalkAcc -= 0.24;
        this._studioWalkFrame = (this._studioWalkFrame + 1) & 3;
        this._drawStudioPreviewSprite(canvasEl, ent, isPlayer, this._studioWalkFrame);
      }
      this._studioAnimRaf = requestAnimationFrame(tick);
    };
    this._studioAnimRaf = requestAnimationFrame(tick);
  }

  _mountCharacterStudio(hostEl, opts = {}) {
    const g = this.game;
    const ent = opts.entity;
    if (!hostEl || !ent) return;
    this._stopStudioPreviewAnim();

    const isPlayer = !!opts.isPlayer;
    const allowRoleToggle = !!opts.allowRoleToggle;
    const onMutate = typeof opts.onMutate === 'function' ? opts.onMutate : (() => {});
    const onRerollStats = typeof opts.onRerollStats === 'function' ? opts.onRerollStats : null;

    this._ensureStudioEntity(ent, hashSeedString(ent.name || 'lingshu'), isPlayer);
    const ap = ent.appearance;
    const dirs = this._getStudioDirs();
    if (!dirs.includes(this._studioPreviewDir)) this._studioPreviewDir = 'south';
    const dir = this._studioPreviewDir;
    const subTab = (this._studioSubTab === 'story' || this._studioSubTab === 'skills') ? this._studioSubTab : 'appearance';
    this._studioSubTab = subTab;

    const lineages = this._getLineageCatalog();
    const activeLineage = this._resolveEntityLineageMeta(ent);
    const ageMeta = typeof ColonySim.getAgeStageMeta === 'function'
      ? ColonySim.getAgeStageMeta(ent.age ?? 24)
      : { age: Math.max(16, Math.min(120, Math.round(Number(ent.age) || 24))), id: 'young', name: '青年中坚', desc: '' };
    ent.age = ageMeta.age;

    const bio = typeof ColonySim.composeColonistBio === 'function'
      ? ColonySim.composeColonistBio(ent)
      : {
          stageName: ageMeta.name,
          lineageName: activeLineage.name,
          lineageTag: activeLineage.tag,
          childhoodName: ent.childhood || '山村牧童',
          adulthoodName: ent.adulthood || '宗门执事',
          specialtyLine: '',
          narrative: '',
        };

    const bigPortraitUrl = this._getPortraitUrlForDir(ent, dir);
    const dirSegHtml = dirs.map(d =>
      `<button type="button" class="studio-dir-seg ${d === dir ? 'is-active' : ''}" data-dir="${d}" title="${DIR_FULL_LABELS[d]}">${DIR_SHORT_LABELS[d]}</button>`
    ).join('');

    const setField = (field, idx) => {
      if (typeof CharAppearance.setEntityAppearanceField === 'function') {
        CharAppearance.setEntityAppearanceField(ent, field, idx);
      } else {
        ap[field] = idx;
        if (field === 'lineageIdx') ap.lineage = lineages[idx]?.id || 'human';
      }
      if (field === 'lineageIdx' && typeof ColonySim.applyColonistProfileEdits === 'function') {
        ColonySim.applyColonistProfileEdits(ent, { lineage: lineages[idx]?.id || 'human' });
      }
    };

    const skillNameMap = Object.fromEntries(ColonySim.SKILL_DEFS.map(sk => [sk.id, sk.name]));
    const formatBackstoryOpt = (it) => {
      const bonuses = Object.entries(it.skillBonuses || {})
        .filter(([, v]) => Number(v) > 0)
        .map(([k, v]) => `${skillNameMap[k] || k}+${v}`)
        .join(' ');
      return bonuses ? `${it.name} · ${bonuses}` : it.name;
    };

    let rightTabHtml = '';
    if (subTab === 'appearance') {
      const bodyList = CharAppearance.BODY_TYPES || [];
      const faceList = CharAppearance.FACE_SHAPES || [];
      const skinList = CharAppearance.SKIN_TONES || [];
      const hairList = CharAppearance.HAIR_STYLES || [];
      const hairColList = CharAppearance.HAIR_COLORS || [];
      const browList = CharAppearance.EYEBROW_STYLES || [];
      const eyeList = CharAppearance.EYE_STYLES || [];
      const eyeColList = CharAppearance.EYE_COLORS || [];
      const featList = CharAppearance.FACIAL_FEATURES || [];
      const outfitList = CharAppearance.OUTFIT_STYLES || [];

      const renderIdxPills = (field, arr, curIdx) => arr.map((it, i) =>
        `<button type="button" class="studio-pill ${i === curIdx ? 'is-active' : ''}" data-ap-field="${field}" data-ap-idx="${i}">${this._esc(it.name)}</button>`
      ).join('');
      const renderSwatches = (field, arr, curIdx) => {
        const curName = arr[curIdx]?.name || '';
        return `<div class="studio-swatch-row">${arr.map((it, i) =>
          `<button type="button" class="studio-swatch-chip ${i === curIdx ? 'is-active' : ''}" data-ap-field="${field}" data-ap-idx="${i}" title="${this._esc(it.name)}"><i style="background:${this._esc(it.hex || it.primary || '#64748b')}"></i></button>`
        ).join('')}<span class="studio-swatch-active-name">${this._esc(curName)}</span></div>`;
      };
      const renderStepSelect = (field, arr, curIdx, withSwatch = false) => `
        <div class="studio-stepper-row">
          <button type="button" class="studio-step-btn" data-ap-step="${field}" data-delta="-1" aria-label="上一项">
            <svg class="studio-dir-arrow" viewBox="0 0 10 10" aria-hidden="true"><path d="M6.8 1.8 L2.6 5 L6.8 8.2 Z" fill="currentColor"/></svg>
          </button>
          <select class="studio-ap-select" data-ap-select="${field}">
            ${arr.map((it, i) => `<option value="${i}" ${withSwatch && it.primary ? `data-swatch="${this._esc(it.primary)}"` : ''} ${i === curIdx ? 'selected' : ''}>${this._esc(it.name)}</option>`).join('')}
          </select>
          <button type="button" class="studio-step-btn" data-ap-step="${field}" data-delta="1" aria-label="下一项">
            <svg class="studio-dir-arrow" viewBox="0 0 10 10" aria-hidden="true"><path d="M3.2 1.8 L7.4 5 L3.2 8.2 Z" fill="currentColor"/></svg>
          </button>
        </div>
      `;

      const curLinIdx = lineages.findIndex(l => l.id === activeLineage.id);
      const isFemAp = ap.gender === 'F';
      rightTabHtml = `
        <div class="studio-controls-list">
          <div class="studio-ctrl-row">
            <span class="studio-ctrl-label">性别</span>
            <div class="studio-pill-group">
              <button type="button" class="studio-pill ${!isFemAp ? 'is-active' : ''}" data-ap-gender="M">男修</button>
              <button type="button" class="studio-pill ${isFemAp ? 'is-active' : ''}" data-ap-gender="F">女修</button>
            </div>
          </div>
          <div class="studio-ctrl-row is-top">
            <span class="studio-ctrl-label">灵裔</span>
            <div class="studio-pill-group">${renderIdxPills('lineageIdx', lineages, curLinIdx >= 0 ? curLinIdx : 0)}</div>
          </div>
          <div class="studio-ctrl-row is-top">
            <span class="studio-ctrl-label">体型</span>
            <div class="studio-pill-group">${renderIdxPills('bodyIdx', bodyList, ap.bodyIdx || 0)}</div>
          </div>
          <div class="studio-ctrl-row is-top">
            <span class="studio-ctrl-label">脸型</span>
            <div class="studio-pill-group">${renderIdxPills('faceIdx', faceList, ap.faceIdx || 0)}</div>
          </div>
          <div class="studio-ctrl-row">
            <span class="studio-ctrl-label">肤色</span>
            ${renderSwatches('skinIdx', skinList, ap.skinIdx || 0)}
          </div>
          <div class="studio-two-col">
            <div class="studio-ctrl-row">
              <span class="studio-ctrl-label">发型</span>
              ${renderStepSelect('hairIdx', hairList, ap.hairIdx || 0, false)}
            </div>
            <div class="studio-ctrl-row">
              <span class="studio-ctrl-label">服饰</span>
              ${renderStepSelect('outfitIdx', outfitList, ap.outfitIdx || 0, true)}
            </div>
          </div>
          <div class="studio-ctrl-row">
            <span class="studio-ctrl-label">发色</span>
            ${renderSwatches('hairColIdx', hairColList, ap.hairColIdx || 0)}
          </div>
          <div class="studio-two-col">
            <div class="studio-ctrl-row">
              <span class="studio-ctrl-label">眉形</span>
              ${renderStepSelect('browIdx', browList, ap.browIdx || 0, false)}
            </div>
            <div class="studio-ctrl-row">
              <span class="studio-ctrl-label">眼眸</span>
              ${renderStepSelect('eyeIdx', eyeList, ap.eyeIdx || 0, false)}
            </div>
          </div>
          <div class="studio-two-col">
            <div class="studio-ctrl-row">
              <span class="studio-ctrl-label">瞳色</span>
              ${renderSwatches('eyeColIdx', eyeColList, ap.eyeColIdx || 0)}
            </div>
            <div class="studio-ctrl-row">
              <span class="studio-ctrl-label">面饰</span>
              ${renderStepSelect('featIdx', featList, ap.featIdx || 0, false)}
            </div>
          </div>
        </div>
      `;
    } else if (subTab === 'story') {
      const childCatalog = Array.isArray(ColonySim.CHILDHOOD_CATALOG) ? ColonySim.CHILDHOOD_CATALOG : [];
      const adultCatalog = Array.isArray(ColonySim.ADULTHOOD_CATALOG) ? ColonySim.ADULTHOOD_CATALOG : [];
      const curChild = ent.childhood || bio.childhoodName || childCatalog[0]?.name || '';
      const curAdult = ent.adulthood || bio.adulthoodName || adultCatalog[0]?.name || '';
      const childMeta = childCatalog.find(it => it.name === curChild || it.id === curChild) || childCatalog[0];
      const adultMeta = adultCatalog.find(it => it.name === curAdult || it.id === curAdult) || adultCatalog[0];

      const mergedBonuses = {};
      for (const src of [childMeta?.skillBonuses, adultMeta?.skillBonuses]) {
        if (!src) continue;
        for (const [k, v] of Object.entries(src)) {
          if (Number(v) > 0) mergedBonuses[k] = (mergedBonuses[k] || 0) + Number(v);
        }
      }
      const bonusChipsHtml = Object.entries(mergedBonuses)
        .map(([k, v]) => `<span class="studio-bonus-chip">${this._esc(skillNameMap[k] || k)} +${v}</span>`)
        .join('');

      rightTabHtml = `
        <div class="studio-controls-list">
          <div class="studio-ctrl-row">
            <span class="studio-ctrl-label">年龄</span>
            <div class="studio-age-row">
              <button type="button" class="studio-step-btn" data-age-step="-1" aria-label="减龄">-</button>
              <input type="number" class="studio-age-input" data-studio-age="1" min="16" max="120" value="${ageMeta.age}" />
              <button type="button" class="studio-step-btn" data-age-step="1" aria-label="增龄">+</button>
              <span class="studio-age-unit">岁</span>
              <button type="button" class="studio-mini-btn" data-age-rand="1">随机</button>
              <span class="studio-age-stage" title="${this._esc(ageMeta.desc || '')}">${this._esc(ageMeta.name)}</span>
            </div>
          </div>
          <div class="studio-ctrl-row">
            <span class="studio-ctrl-label">童年</span>
            <div class="studio-select-row">
              <select class="studio-story-sel" data-story-kind="childhood">
                ${childCatalog.map(it => `<option value="${this._esc(it.name)}" ${it.name === curChild ? 'selected' : ''}>${this._esc(formatBackstoryOpt(it))}</option>`).join('')}
              </select>
              <button type="button" class="studio-mini-btn" data-story-rand="childhood">随机</button>
            </div>
          </div>
          <div class="studio-ctrl-row">
            <span class="studio-ctrl-label">成年</span>
            <div class="studio-select-row">
              <select class="studio-story-sel" data-story-kind="adulthood">
                ${adultCatalog.map(it => `<option value="${this._esc(it.name)}" ${it.name === curAdult ? 'selected' : ''}>${this._esc(formatBackstoryOpt(it))}</option>`).join('')}
              </select>
              <button type="button" class="studio-mini-btn" data-story-rand="adulthood">随机</button>
            </div>
          </div>
          ${bonusChipsHtml ? `
          <div class="studio-ctrl-row">
            <span class="studio-ctrl-label">加成</span>
            <div class="studio-bonus-chips">${bonusChipsHtml}</div>
          </div>` : ''}
          <div class="studio-bio-card">
            <div class="studio-bio-text">${this._esc(bio.narrative || '')}</div>
            ${bio.specialtyLine ? `<div class="studio-bio-spec">${this._esc(bio.specialtyLine)}</div>` : ''}
          </div>
        </div>
      `;
    } else {
      const traitPills = [];
      if (Array.isArray(ent.traits) && ent.traits.length > 0) {
        for (const tid of ent.traits) {
          const def = ColonySim.TRAIT_DEFS?.[tid] || Strategy.DISCIPLE_TRAITS?.[tid];
          const label = def?.name || (typeof ColonySim.getTraitDisplayName === 'function' ? ColonySim.getTraitDisplayName(tid) : tid);
          traitPills.push(`<span class="studio-trait-pill" title="${this._esc(def?.desc || '')}">${this._esc(label)}</span>`);
        }
      } else if (ent.trait?.name) {
        traitPills.push(`<span class="studio-trait-pill" title="${this._esc(ent.trait.desc || '')}">${this._esc(ent.trait.name)}</span>`);
      }
      if (ent.quirk?.name) {
        traitPills.push(`<span class="studio-trait-pill" title="${this._esc(ent.quirk.effect || '')}">${this._esc(ent.quirk.name)}</span>`);
      }
      const skillsHtml = ColonySim.SKILL_DEFS.map(sk => {
        const val = Number(ent.skills?.[sk.id] || 0);
        const p = Number(ent.passions?.[sk.id] || 0);
        const stars = p === 2 ? '★★' : (p === 1 ? '★' : '');
        const isStrong = val >= 8 || p > 0;
        const pct = Math.max(4, Math.min(100, Math.round((val / 20) * 100)));
        return `
          <div class="studio-skill-cell ${isStrong ? 'is-strong' : ''}">
            <div class="studio-skill-top">
              <span>${this._esc(sk.name)}</span>
              <span class="studio-skill-val">${val}${stars ? `<span class="studio-skill-stars">${stars}</span>` : ''}</span>
            </div>
            <div class="studio-skill-bar"><i style="width:${pct}%"></i></div>
          </div>
        `;
      }).join('');

      rightTabHtml = `
        <div class="studio-skills-card">
          <div class="studio-skills-head">
            <div class="studio-bg-meta">
              <span>${ageMeta.age}岁 · ${this._esc(bio.lineageName || activeLineage.name)} · ${this._esc(ent.childhood || bio.childhoodName)} → ${this._esc(ent.adulthood || bio.adulthoodName)}</span>
              ${traitPills.join('')}
            </div>
            ${onRerollStats ? '<button type="button" class="studio-mini-btn" data-studio-reroll-stats="1">重掷技能</button>' : ''}
          </div>
          <div class="studio-skill-grid">${skillsHtml}</div>
        </div>
      `;
    }

    hostEl.innerHTML = `
      <div class="studio-grid">
        <div class="studio-preview-stage">
          <div class="studio-showcase-card">
            <div class="studio-showcase-stage">
              <div class="studio-portrait-col" data-studio-cycle-dir="1" title="点击切换朝向">
                <div class="studio-portrait-frame">
                  <img class="studio-portrait-big" data-studio-portrait="1" src="${bigPortraitUrl}" alt="${this._esc(ent.name)}" />
                </div>
                <span>半身立绘</span>
              </div>
              <div class="studio-chibi-col" data-studio-cycle-dir="1" title="点击切换朝向">
                <div class="studio-chibi-stage">
                  <canvas class="studio-sprite-canvas" data-studio-sprite="1" width="64" height="80"></canvas>
                  <div class="studio-pedestal" aria-hidden="true"></div>
                </div>
                <span>局内身姿</span>
              </div>
            </div>
            <div class="studio-dir-segmented">${dirSegHtml}</div>
          </div>
          <div class="studio-identity-row">
            <input type="text" class="studio-name-input" data-studio-name="1" maxlength="10" value="${this._esc(ent.name)}" placeholder="角色道号" />
            <button type="button" class="studio-mini-btn" data-studio-rand-name="1">随机名</button>
          </div>
          <div class="studio-stage-foot">
            ${allowRoleToggle ? `<button type="button" class="studio-role-btn ${ent.role === 'soldier' ? 'is-soldier' : ''}" data-studio-role="1">${ent.role === 'soldier' ? '护宗剑修' : '内务门人'}</button>` : ''}
            <button type="button" class="studio-mini-btn" data-studio-rand-look="1">随机外形</button>
          </div>
        </div>
        <div class="studio-config-panel">
          <div class="studio-subtabs">
            <button type="button" class="studio-subtab ${subTab === 'appearance' ? 'is-active' : ''}" data-studio-subtab="appearance">捏脸塑形</button>
            <button type="button" class="studio-subtab ${subTab === 'story' ? 'is-active' : ''}" data-studio-subtab="story">生平志略</button>
            <button type="button" class="studio-subtab ${subTab === 'skills' ? 'is-active' : ''}" data-studio-subtab="skills">技艺特质</button>
          </div>
          ${rightTabHtml}
        </div>
      </div>
    `;

    const sprCanvas = hostEl.querySelector('[data-studio-sprite]');
    this._startStudioIdleAnim(sprCanvas, ent, isPlayer);

    // 全部下拉框统一升级为暗色玄铁描金 .ls-select
    hostEl.querySelectorAll('select.studio-ap-select, select.studio-story-sel').forEach(sel => {
      this._enhanceSelectWithLsDropdown(sel, { compact: true });
    });

    const setPreviewDir = (nextDir) => {
      if (!dirs.includes(nextDir)) return;
      this._studioPreviewDir = nextDir;
      const bigImg = hostEl.querySelector('[data-studio-portrait]');
      if (bigImg) bigImg.src = this._getPortraitUrlForDir(ent, nextDir);
      hostEl.querySelectorAll('.studio-dir-seg[data-dir]').forEach(el => {
        el.classList.toggle('is-active', el.dataset.dir === nextDir);
      });
      this._drawStudioPreviewSprite(sprCanvas, ent, isPlayer, this._studioWalkFrame);
      g.audio?.play?.('click');
    };

    hostEl.querySelectorAll('.studio-dir-seg[data-dir]').forEach(btn => {
      btn.addEventListener('click', () => setPreviewDir(btn.dataset.dir));
    });
    hostEl.querySelectorAll('[data-studio-cycle-dir]').forEach(el => {
      el.addEventListener('click', () => {
        const curIdx = Math.max(0, dirs.indexOf(this._studioPreviewDir));
        setPreviewDir(dirs[(curIdx + 1) % dirs.length]);
      });
    });

    hostEl.querySelector('[data-studio-name]')?.addEventListener('input', (e) => {
      const v = e.target.value.trim().slice(0, 10);
      ent.name = v || (isPlayer ? '林玄机' : '门人');
      if (typeof opts.onNameInput === 'function') opts.onNameInput(ent.name);
    });

    hostEl.querySelector('[data-studio-rand-name]')?.addEventListener('click', () => {
      const genderHint = ent.appearance?.gender || ent.gender || 'M';
      const excludeSet = new Set();
      if (ent.name) excludeSet.add(ent.name);
      const extraNames = typeof opts.getExcludeNames === 'function'
        ? opts.getExcludeNames()
        : (Array.isArray(opts.excludeNames) ? opts.excludeNames : []);
      for (const n of extraNames) {
        if (n) excludeSet.add(n);
      }
      ent.name = ColonySim.rollRandomDiscipleName(
        Date.now() + Math.floor(Math.random() * 999999),
        genderHint,
        excludeSet
      );
      if (typeof opts.onNameInput === 'function') opts.onNameInput(ent.name);
      g.audio?.play?.('click');
      onMutate();
    });

    hostEl.querySelector('[data-studio-rand-look]')?.addEventListener('click', () => {
      CharAppearance.rerollEntityAppearance(ent);
      if (typeof CharAppearance.normalizeAppearance === 'function') {
        ent.appearance = CharAppearance.normalizeAppearance(ent.appearance);
      }
      if (ent.appearance?.gender) ent.gender = ent.appearance.gender;
      if (typeof ColonySim.applyColonistProfileEdits === 'function') {
        ColonySim.applyColonistProfileEdits(ent, { lineage: ent.appearance?.lineage || 'human' });
      }
      g.audio?.play?.('click');
      onMutate();
    });

    hostEl.querySelector('[data-studio-role]')?.addEventListener('click', () => {
      if (ent.incapable === 'guard') {
        g.toast?.(`${ent.name} 不喜杀伐，仅任内务门人`, 'warn');
        return;
      }
      ent.role = ent.role === 'soldier' ? 'worker' : 'soldier';
      g.audio?.play?.('click');
      onMutate();
    });

    hostEl.querySelectorAll('[data-studio-subtab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextSub = btn.dataset.studioSubtab;
        if (!nextSub || nextSub === this._studioSubTab) return;
        this._studioSubTab = nextSub;
        g.audio?.play?.('click');
        onMutate();
      });
    });

    hostEl.querySelectorAll('[data-ap-gender]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.apGender === 'F' ? 'F' : 'M';
        if (typeof CharAppearance.setEntityAppearanceField === 'function') {
          CharAppearance.setEntityAppearanceField(ent, 'gender', val);
        } else {
          ap.gender = val;
        }
        ent.gender = val;
        g.audio?.play?.('click');
        onMutate();
      });
    });

    hostEl.querySelectorAll('[data-ap-field]').forEach(btn => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.apField;
        const idx = Number(btn.dataset.apIdx);
        if (!field || !Number.isFinite(idx)) return;
        setField(field, idx);
        g.audio?.play?.('click');
        onMutate();
      });
    });

    hostEl.querySelectorAll('[data-ap-select]').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const field = sel.dataset.apSelect;
        const idx = Number(e.target.value);
        if (!field || !Number.isFinite(idx)) return;
        setField(field, idx);
        g.audio?.play?.('click');
        onMutate();
      });
    });

    const catalogByField = {
      hairIdx: CharAppearance.HAIR_STYLES || [],
      outfitIdx: CharAppearance.OUTFIT_STYLES || [],
      browIdx: CharAppearance.EYEBROW_STYLES || [],
      eyeIdx: CharAppearance.EYE_STYLES || [],
      featIdx: CharAppearance.FACIAL_FEATURES || [],
    };
    hostEl.querySelectorAll('[data-ap-step]').forEach(btn => {
      btn.addEventListener('click', () => {
        const field = btn.dataset.apStep;
        const delta = Number(btn.dataset.delta) || 1;
        const arr = catalogByField[field];
        if (!arr || !arr.length) return;
        const nextIdx = ((Number(ap[field]) || 0) + delta + arr.length) % arr.length;
        setField(field, nextIdx);
        g.audio?.play?.('click');
        onMutate();
      });
    });

    const applyAge = (val) => {
      const clamped = Math.max(16, Math.min(120, Math.round(Number(val) || 24)));
      if (typeof ColonySim.applyColonistProfileEdits === 'function') {
        ColonySim.applyColonistProfileEdits(ent, { age: clamped });
      } else {
        ent.age = clamped;
      }
      this._syncLegacySixSkillsFromColonySkills(ent);
      g.audio?.play?.('click');
      onMutate();
    };
    hostEl.querySelectorAll('[data-age-step]').forEach(btn => {
      btn.addEventListener('click', () => applyAge((ent.age || 24) + (Number(btn.dataset.ageStep) || 1)));
    });
    hostEl.querySelector('[data-age-rand]')?.addEventListener('click', () => {
      const curAge = Number(ent.age) || 24;
      let nextAge = curAge;
      for (let tries = 0; tries < 12 && nextAge === curAge; tries++) {
        nextAge = Math.random() < 0.72
          ? (16 + Math.floor(Math.random() * 40))
          : (56 + Math.floor(Math.random() * 65));
      }
      applyAge(nextAge);
    });
    hostEl.querySelector('[data-studio-age]')?.addEventListener('change', (e) => applyAge(e.target.value));

    hostEl.querySelectorAll('[data-story-kind]').forEach(sel => {
      sel.addEventListener('change', (e) => {
        const kind = sel.dataset.storyKind;
        if (typeof ColonySim.applyColonistProfileEdits === 'function') {
          ColonySim.applyColonistProfileEdits(ent, { [kind]: e.target.value });
        } else {
          ent[kind] = e.target.value;
        }
        if (ent.childhood && ent.adulthood) ent.bg = `${ent.childhood} · ${ent.adulthood}`;
        this._syncLegacySixSkillsFromColonySkills(ent);
        g.audio?.play?.('click');
        onMutate();
      });
    });

    hostEl.querySelectorAll('[data-story-rand]').forEach(btn => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.storyRand || 'both';
        ColonySim.rerollColonistBackstory?.(ent, Date.now() + Math.floor(Math.random() * 99999), kind);
        if (ent.childhood && ent.adulthood) ent.bg = `${ent.childhood} · ${ent.adulthood}`;
        this._syncLegacySixSkillsFromColonySkills(ent);
        g.audio?.play?.('click');
        onMutate();
      });
    });

    hostEl.querySelector('[data-studio-reroll-stats]')?.addEventListener('click', () => {
      if (onRerollStats) onRerollStats();
    });
  }

  _renderTitleColonistStudio() {
    const g = this.game;
    const box = document.getElementById('colonistRerollList');
    if (!box || !Array.isArray(this._rolledStartingColonists) || this._rolledStartingColonists.length === 0) return;

    const list = this._rolledStartingColonists;
    if (this._selectedStartingColonistIdx < 0 || this._selectedStartingColonistIdx >= list.length) {
      this._selectedStartingColonistIdx = 0;
    }
    const activeIdx = this._selectedStartingColonistIdx;
    const roles = ['worker', 'worker', 'soldier'];
    const roleLabels = ['外门工匠', '外门工匠', '内门护卫'];
    list.forEach((c, i) => {
      if (!c.role) c.role = roles[i] || 'worker';
      this._ensureStudioEntity(c, 500 + i * 97, false);
    });
    const active = list[activeIdx];

    const makeTopSkillsStr = (c) => ColonySim.SKILL_DEFS
      .map(sk => ({ name: sk.name, val: c.skills?.[sk.id] || 0, p: c.passions?.[sk.id] || 0 }))
      .sort((a, b) => (b.val + b.p * 3) - (a.val + a.p * 3))
      .slice(0, 2)
      .map(s => `${s.name}${s.val}${s.p === 2 ? '★★' : (s.p === 1 ? '★' : '')}`)
      .join(' · ');

    box.innerHTML = '';
    const tabsWrap = document.createElement('div');
    tabsWrap.className = 'colonist-roster-tabs';
    list.forEach((c, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `colonist-roster-tab ${idx === activeIdx ? 'is-active' : ''}`;
      btn.dataset.cidx = String(idx);
      const isSol = c.role === 'soldier';
      btn.innerHTML = `
        <img class="colonist-tab-thumb" src="${this._getPortraitUrlForDir(c, 'south')}" alt="${this._esc(c.name)}" />
        <div class="colonist-tab-meta">
          <div class="colonist-tab-name-row">
            <span class="colonist-tab-name">${this._esc(c.name)}</span>
            <span class="colonist-role-tag ${isSol ? 'soldier' : ''}">${isSol ? '护宗剑修' : (roleLabels[idx] || '门人')}</span>
          </div>
          <div class="colonist-tab-skills">${this._esc(makeTopSkillsStr(c))}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        this._selectedStartingColonistIdx = idx;
        g.audio?.play?.('click');
        this._renderTitleColonistStudio();
      });
      tabsWrap.appendChild(btn);
    });
    box.appendChild(tabsWrap);

    const studioHost = document.createElement('div');
    box.appendChild(studioHost);
    this._mountCharacterStudio(studioHost, {
      entity: active,
      isPlayer: false,
      allowRoleToggle: true,
      getExcludeNames: () => list.map(c => c?.name).filter(Boolean),
      onMutate: () => this._renderTitleColonistStudio(),
      onNameInput: (newName) => {
        const tabNameEl = tabsWrap.querySelector(`.colonist-roster-tab[data-cidx="${activeIdx}"] .colonist-tab-name`);
        if (tabNameEl) tabNameEl.textContent = newName;
      },
      onRerollStats: () => {
        this._rerollColonistStatsPreservingLook(active, Date.now() + Math.floor(Math.random() * 99999));
        g.audio?.play?.('click');
        this._renderTitleColonistStudio();
      },
    });
  }

  _getKeybindDefs() {
    const g = this.game;
    const raw = (typeof g.getKeybindDefs === 'function' ? g.getKeybindDefs() : null)
      || (Array.isArray(g.KEYBIND_DEFS) ? g.KEYBIND_DEFS : null)
      || UI_KEYBIND_DEFS;
    return raw.map(d => ({
      id: d.id || d.action,
      label: d.label || d.name || d.id || d.action,
      group: d.group || '常用快捷键',
      defaultCode: d.defaultCode || d.code || '',
    }));
  }

  _formatKeyCodeFallback(code) {
    const c = String(code || '');
    if (c.startsWith('Key')) return c.slice(3);
    if (c.startsWith('Digit')) return c.slice(5);
    if (c === 'Space') return 'Space';
    return c || '?';
  }

  _getKeybindLabel(id, fallback = '') {
    const g = this.game;
    const aliasMap = { dodge: 'dash', wheel: 'radial', scroll: 'inventory', character: 'profile' };
    if (typeof g.getKeybindLabel === 'function') {
      const v = g.getKeybindLabel(id);
      if (v) return v;
    }
    if (typeof g.getKeyLabelForAction === 'function') {
      const v = g.getKeyLabelForAction(id) || (aliasMap[id] ? g.getKeyLabelForAction(aliasMap[id]) : '');
      if (v) return v;
    }
    if (typeof g.getKeybindCode === 'function') {
      const c = g.getKeybindCode(id);
      if (c) return this._formatKeyCodeFallback(c);
    }
    const def = UI_KEYBIND_DEFS.find(d => d.id === id);
    return fallback || (def ? this._formatKeyCodeFallback(def.defaultCode) : '');
  }

  _getMoveKeysSummary() {
    const g = this.game;
    if (typeof g.getMoveKeysSummary === 'function') return g.getMoveKeysSummary();
    const u = this._getKeybindLabel('moveUp', 'W');
    const l = this._getKeybindLabel('moveLeft', 'A');
    const d = this._getKeybindLabel('moveDown', 'S');
    const r = this._getKeybindLabel('moveRight', 'D');
    return `${u}${l}${d}${r}`;
  }

  showEntryControlsGuide(durationMs = 7500) {
    this._entryGuideRemainingMs = 0;
    this._entryGuideLastTick = performance.now();
    this.refreshKeybindDisplays();
    this._syncControlsLearnCard();
    this._syncEntryControlsGuide();
  }

  triggerEntryControlsGuide(durationMs = 7500) {
    return this.showEntryControlsGuide(durationMs);
  }

  setControlsCardDismissed(dismissed, opts = {}) {
    this._controlsCardDismissed = !!dismissed;
    try { localStorage.setItem('lingshu_hide_clc', this._controlsCardDismissed ? '1' : '0'); } catch (_) {}
    this._syncControlsLearnCard();
    if (opts.toast) {
      this.game?.toast?.(
        this._controlsCardDismissed
          ? '已收起操作速览卡，随时可点击底部「指南 ?」或按 [?] 查阅键位'
          : '已在画面左上重新展开「上手操作速览」',
        'good'
      );
    }
  }

  _syncControlsLearnCard() {
    const card = document.getElementById('controlsLearnCard');
    if (!card) return;
    const g = this.game;
    const show = Boolean(g?.running && !this._controlsCardDismissed && !isPrologueActive());
    card.classList.toggle('hidden', !show);
  }

  refreshKeybindDisplays() {
    const mv = this._getMoveKeysSummary();
    const kDodge = this._getKeybindLabel('dodge', 'Space');
    const kWheel = this._getKeybindLabel('wheel', 'Q');
    const kInteract = this._getKeybindLabel('interact', 'F');
    const kScroll = this._getKeybindLabel('scroll', 'E');
    const kColony = this._getKeybindLabel('colony', 'P');

    const scrollKbd = document.querySelector('#btnOpenScroll kbd');
    if (scrollKbd) scrollKbd.textContent = kScroll;

    const clcList = document.getElementById('controlsLearnList');
    if (clcList) {
      const rows = [
        [`<kbd>${this._esc(mv)}</kbd>`, '移动角色'],
        ['<kbd>1-5</kbd> <kbd>左键</kbd>', '切工具 · 采集/播种/战斗'],
        [`<kbd>${this._esc(kInteract)}</kbd>`, '交谈 / 拾取 / 设施交互'],
        [`<kbd>B</kbd> <kbd>${this._esc(kColony)}</kbd> <kbd>${this._esc(kScroll)}</kbd>`, '营造 · 门人 · 背包'],
        [`<kbd>${this._esc(kDodge)}</kbd> <kbd>Esc</kbd>`, '闪避 · 存档与菜单'],
      ];
      clcList.innerHTML = rows.map(([kHtml, desc]) =>
        `<div class="clc-row"><span class="clc-keys">${kHtml}</span><span>${this._esc(desc)}</span></div>`
      ).join('');
    }
    this._syncControlsLearnCard();

    const tabActionMap = {
      profile: ['掌门个人属性与装备', 'character', 'U'],
      inventory: ['随身背包', 'scroll', 'E'],
      colony: ['宗门门人与分工', 'colony', 'P'],
      tech: ['科技、文明与修为演化树', 'tech', 'K'],
      worldmap: ['九州舆图与诸天星图', 'worldmap', 'M'],
      oracle: ['系统设置与键位', 'settings', 'G'],
    };
    document.querySelectorAll('#scrollFolderTabs .folder-tab').forEach(btn => {
      const spec = tabActionMap[btn.dataset.modal];
      if (spec) btn.title = `${spec[0]} [${this._getKeybindLabel(spec[1], spec[2])}]`;
    });

    const guide = document.getElementById('entryControlsGuide');
    if (guide) {
      guide.innerHTML = `
        <span><kbd>${this._esc(mv)}</kbd> 移动</span>
        <span class="entry-guide-sep">·</span>
        <span><kbd>${this._esc(kDodge)}</kbd> 闪避</span>
        <span class="entry-guide-sep">·</span>
        <span><kbd>${this._esc(kInteract)}</kbd> 交互</span>
        <span class="entry-guide-sep">·</span>
        <span><kbd>B</kbd> 营造</span>
        <span class="entry-guide-sep">·</span>
        <span><kbd>${this._esc(kScroll)}</kbd> 背包</span>
        <button type="button" class="entry-guide-rebind-btn" data-open-keybinds="1">操作指南</button>
      `;
      guide.querySelector('[data-open-keybinds]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        this.game.audio?.play?.('click');
        this.toggleHotkeyOverlay(true);
      });
    }
    if (this.hotkeyOverlayOpen) {
      this.toggleHotkeyOverlay(true);
    }
  }

  _syncEntryControlsGuide() {
    const g = this.game;
    const guide = document.getElementById('entryControlsGuide');
    if (!guide) return;
    const now = performance.now();
    const dt = this._entryGuideLastTick ? Math.min(250, Math.max(0, now - this._entryGuideLastTick)) : 0;
    this._entryGuideLastTick = now;

    if (!g.running || this.currentModal || isPrologueActive()) {
      guide.classList.add('hidden');
      guide.classList.remove('is-fading');
      return;
    }

    const ctxHint = document.getElementById('contextHintBar');
    const ctxBusy = ctxHint && !ctxHint.classList.contains('hidden');
    const interEl = document.getElementById('interactionPrompt');
    const interBusy = interEl && !interEl.classList.contains('hidden');
    const hudDrawerBusy = Boolean(g.colonyHud?.state?.architectOpen || g.colonyHud?.state?.selectedEntity);
    if ((ctxBusy || interBusy || hudDrawerBusy) && this._entryGuideHoverCount <= 0) {
      guide.classList.add('hidden');
      guide.classList.remove('is-fading');
      return;
    }

    if (this._entryGuideRemainingMs > 0 && this._entryGuideHoverCount <= 0) {
      this._entryGuideRemainingMs = Math.max(0, this._entryGuideRemainingMs - dt);
    }

    const hovering = this._entryGuideHoverCount > 0;
    const active = hovering || this._entryGuideRemainingMs > 0;
    if (!active) {
      guide.classList.add('hidden');
      guide.classList.remove('is-fading');
      return;
    }
    guide.classList.remove('hidden');
    guide.classList.toggle('is-fading', !hovering && this._entryGuideRemainingMs < 700);
  }

  _handleKeybindCaptureKey(e) {
    const action = this._capturingKeybindAction;
    if (!action) return;
    if (e.code === 'Escape') {
      this._capturingKeybindAction = null;
      this.game.audio?.play?.('click');
      if (this.currentModal === 'oracle' && this.currentTab === 'keybinds') this.renderModal();
      return;
    }
    const res = this.game.setKeybind?.(action, e.code);
    if (res && res.ok === false) {
      this.game.toast?.(res.reason || '该按键不可绑定，请换一个按键或按 Esc 取消', 'warn');
      return;
    }
    this._capturingKeybindAction = null;
    this.game.audio?.play?.('click');
    this.refreshKeybindDisplays();
    const def = this._getKeybindDefs().find(d => d.id === action);
    const lbl = this._getKeybindLabel(action, this._formatKeyCodeFallback(e.code));
    const swapped = res?.swappedWith || res?.swapped;
    if (swapped) {
      const swDef = this._getKeybindDefs().find(d => d.id === swapped);
      this.game.toast?.(`已将【${def?.label || action}】设为 ${lbl}（与【${swDef?.label || swapped}】自动互换）`, 'good');
    } else {
      this.game.toast?.(`已将【${def?.label || action}】设为 ${lbl}`, 'good');
    }
    if (this.currentModal === 'oracle' && this.currentTab === 'keybinds') this.renderModal();
  }

  _bindStaticElements() {
    const g = this.game;

    this._initCustomTitleSelects();

    const initColonistCandidates = () => {
      const baseSeed = Date.now() + Math.floor(Math.random() * 99999);
      this._rolledStartingColonists = [0, 1, 2].map(i => {
        const c = ColonySim.rollColonistCandidate(baseSeed + i * 97);
        c.role = i === 2 ? 'soldier' : 'worker';
        return this._ensureStudioEntity(c, baseSeed + i * 97, false);
      });
      this._selectedStartingColonistIdx = 0;
      this._renderTitleColonistStudio();
    };
    const rerollColonistSkillsOnly = () => {
      if (!Array.isArray(this._rolledStartingColonists) || this._rolledStartingColonists.length < 3) {
        initColonistCandidates();
        return;
      }
      const baseSeed = Date.now() + Math.floor(Math.random() * 99999);
      this._rolledStartingColonists.forEach((c, i) => {
        this._rerollColonistStatsPreservingLook(c, baseSeed + i * 97);
      });
      this._renderTitleColonistStudio();
    };
    const randomizeAllAppearances = () => {
      if (!Array.isArray(this._rolledStartingColonists) || this._rolledStartingColonists.length < 3) {
        initColonistCandidates();
        return;
      }
      this._rolledStartingColonists.forEach((c) => {
        CharAppearance.rerollEntityAppearance(c);
        if (typeof CharAppearance.normalizeAppearance === 'function') {
          c.appearance = CharAppearance.normalizeAppearance(c.appearance);
        }
        if (c.appearance?.gender) c.gender = c.appearance.gender;
        if (typeof ColonySim.applyColonistProfileEdits === 'function') {
          ColonySim.applyColonistProfileEdits(c, { lineage: c.appearance?.lineage || 'human' });
        }
      });
      this._renderTitleColonistStudio();
    };
    const syncOriginVisibility = () => {
      const drawerOpen = !document.getElementById('titleSetupDrawer')?.classList.contains('hidden');
      const guided = document.getElementById('checkGuidedTutorial')?.checked ?? true;
      document.getElementById('originFieldRow')?.classList.toggle('hidden', guided);
      document.getElementById('colonistRerollBox')?.classList.toggle('hidden', guided);
      document.querySelector('.title-card.title-sidebar')?.classList.toggle('is-sandbox-setup', drawerOpen && !guided);
      if (guided || !drawerOpen) {
        this._stopStudioPreviewAnim();
      } else {
        if (!this._rolledStartingColonists) initColonistCandidates();
        else this._renderTitleColonistStudio();
      }
    };
    syncOriginVisibility();
    document.getElementById('checkGuidedTutorial')?.addEventListener('change', syncOriginVisibility);
    document.getElementById('btnRerollColonists')?.addEventListener('click', () => {
      rerollColonistSkillsOnly();
      g.audio?.play?.('click');
    });
    document.getElementById('btnRandomAllAppearances')?.addEventListener('click', () => {
      randomizeAllAppearances();
      g.audio?.play?.('click');
    });

    document.getElementById('btnRevealSetup')?.addEventListener('click', () => {
      this._openColonyWizard();
      g.audio?.play?.('click');
    });

    document.getElementById('btnOpenQuickSetup')?.addEventListener('click', () => {
      this._closeColonyWizard();
      document.getElementById('titleMainMenu')?.classList.add('hidden');
      document.getElementById('titleSetupDrawer')?.classList.remove('hidden');
      syncOriginVisibility();
      g.audio?.play?.('click');
    });

    document.getElementById('btnSwitchToWizard')?.addEventListener('click', () => {
      this._stopStudioPreviewAnim();
      document.getElementById('titleSetupDrawer')?.classList.add('hidden');
      document.getElementById('titleMainMenu')?.classList.remove('hidden');
      document.querySelector('.title-card.title-sidebar')?.classList.remove('is-sandbox-setup');
      this._openColonyWizard();
      g.audio?.play?.('click');
    });

    document.getElementById('btnCloseColonyWizard')?.addEventListener('click', () => {
      this._closeColonyWizard();
      g.audio?.play?.('click');
    });

    document.getElementById('btnCwPrev')?.addEventListener('click', () => {
      if (!this._cwState) return;
      this._cwState.step = Math.max(0, this._cwState.step - 1);
      this._renderColonyWizard();
      g.audio?.play?.('click');
    });

    document.getElementById('btnCwNext')?.addEventListener('click', () => {
      if (!this._cwState) return;
      this._cwState.step = Math.min(3, this._cwState.step + 1);
      this._cwState.maxStepReached = Math.max(Number(this._cwState.maxStepReached) || 0, this._cwState.step);
      this._renderColonyWizard();
      g.audio?.play?.('click');
    });

    document.getElementById('btnCwLaunch')?.addEventListener('click', () => {
      this._launchFromColonyWizard();
    });

    document.querySelectorAll('#cwSteps .cw-step-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!this._cwState) return;
        const stIdx = Number(btn.dataset.step);
        const maxReached = Math.max(this._cwState.step || 0, Number(this._cwState.maxStepReached) || 0);
        if (!Number.isFinite(stIdx) || stIdx > maxReached) return;
        this._cwState.step = Math.max(0, Math.min(3, stIdx));
        this._renderColonyWizard();
        g.audio?.play?.('click');
      });
    });

    window.addEventListener('keydown', (e) => {
      if (this._capturingKeybindAction) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this._handleKeybindCaptureKey(e);
        return;
      }
      if (e.key === 'Escape') {
        if (this._closeAnyOpenCustomSelect()) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        const cw = document.getElementById('colonyWizardOverlay');
        if (cw && !cw.classList.contains('hidden')) {
          e.preventDefault();
          this._closeColonyWizard();
        }
      }
    }, true);

    document.getElementById('btnCancelSetup')?.addEventListener('click', () => {
      this._stopStudioPreviewAnim();
      this._closeAllCustomSelects(null);
      document.getElementById('titleSetupDrawer')?.classList.add('hidden');
      document.getElementById('titleMainMenu')?.classList.remove('hidden');
      document.querySelector('.title-card.title-sidebar')?.classList.remove('is-sandbox-setup');
      g.audio?.play?.('click');
    });

    document.getElementById('btnWatchIntro')?.addEventListener('click', () => {
      openPrologueReplay(g, null);
    });

    document.getElementById('btnOpenCoopTitle')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.openModal('coop', null, { bypassLock: true });
    });

    document.getElementById('btnCoopHud')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.openModal('coop', null, { bypassLock: true });
    });

    const chatBar = document.getElementById('coopChatBar');
    const chatInp = document.getElementById('coopChatInput');
    const sendQuickChat = (txt) => {
      const clean = String(txt || '').trim();
      if (!clean) return;
      Multiplayer.sendChatBubble?.(g, clean);
      if (chatInp) chatInp.value = '';
      this.toggleCoopChatBar(false);
    };
    chatBar?.querySelectorAll('.coop-sig-btn').forEach(btn => {
      btn.addEventListener('click', () => sendQuickChat(btn.dataset.sig || btn.textContent));
    });
    document.getElementById('btnCoopChatSend')?.addEventListener('click', () => sendQuickChat(chatInp?.value));
    document.getElementById('btnCoopChatClose')?.addEventListener('click', () => this.toggleCoopChatBar(false));
    chatInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        sendQuickChat(chatInp.value);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        this.toggleCoopChatBar(false);
      }
    });

    document.getElementById('btnStartNew')?.addEventListener('click', () => {
      this._stopStudioPreviewAnim();
      this._closeAllCustomSelects(null);
      document.querySelector('.title-card.title-sidebar')?.classList.remove('is-sandbox-setup');
      const sect = document.getElementById('inputSectName').value.trim() || '太初天工宗';
      const pname = document.getElementById('inputPlayerName').value.trim() || '林玄机';
      const origin = document.getElementById('selectOrigin').value;
      const guided = document.getElementById('checkGuidedTutorial')?.checked ?? true;
      const storyteller = document.getElementById('selectStoryteller')?.value || 'classic_chronicler';
      const startingColonists = !guided ? (this._rolledStartingColonists || null) : null;
      g.startNewGame({ sectName: sect, playerName: pname, origin, guided, storyteller, startingColonists });
    });

    this._initColonyWizardState();

    document.getElementById('btnContinueSave')?.addEventListener('click', () => {
      g.loadGame(g._latestSaveSlot || 'autosave');
    });

    document.getElementById('btnOpenSaveCenterTitle')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.openModal('saves', null, { bypassLock: true });
    });

    // 左上角可折叠目标条
    const syncQuestFold = () => {
      document.getElementById('questRibbonCollapsed')?.classList.toggle('hidden', !this.questCollapsed);
      document.getElementById('questRibbonExpanded')?.classList.toggle('hidden', this.questCollapsed);
    };
    document.getElementById('btnCollapseQuest')?.addEventListener('click', () => {
      this.questCollapsed = true;
      syncQuestFold();
      g.audio.play('click');
    });
    document.getElementById('questRibbonCollapsed')?.addEventListener('click', () => {
      this.questCollapsed = false;
      syncQuestFold();
      g.audio.play('click');
    });

    // 右上角抽屉开关（小地图 / 纪事，默认折叠）
    document.getElementById('btnToggleMinimap')?.addEventListener('click', () => {
      this.minimapOpen = !this.minimapOpen;
      if (this.minimapOpen) this.logOpen = false;
      this._syncDrawers();
      g.audio.play('click');
    });
    document.getElementById('btnToggleLog')?.addEventListener('click', () => {
      this.logOpen = !this.logOpen;
      if (this.logOpen) {
        this.minimapOpen = false;
        if (document.getElementById('btnToggleLog')?.classList.contains('has-notes')) this.chronicleFilter = 'note';
      }
      this._syncDrawers();
      g.audio.play('click');
    });

    document.getElementById('btnToggleMode')?.addEventListener('click', () => g.toggleControlMode());
    document.getElementById('btnSiegeTactics')?.addEventListener('click', () => g.toggleControlMode());
    document.getElementById('btnBreakthrough')?.addEventListener('click', () => {
      if (typeof g.attemptBreakthrough === 'function') {
        g.attemptBreakthrough();
      } else {
        triggerBreakthrough(g);
        evaluateTutorial(g);
        this.updateHud();
      }
    });
    document.getElementById('hudRealmBadge')?.addEventListener('click', () => {
      if (!g.running || g.activeEvent) return;
      this.openModal('profile', null, { bypassLock: true });
    });
    // 角色 · 个人属性快捷键（跟随自定义键位，启蒙首日即可打开；输入框内不拦截）
    window.addEventListener('keydown', (e) => {
      if (this._capturingKeybindAction) return;
      const logicalCode = typeof g.resolveLogicalKeyCode === 'function' ? g.resolveLogicalKeyCode(e.code) : e.code;
      if (logicalCode !== 'KeyU' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (!g.running || g.activeEvent) return;
      e.preventDefault();
      this.toggleModal('profile', null, { bypassLock: true });
    });
    document.getElementById('btnSkipTutorial')?.addEventListener('click', () => g.skipTutorial());
    document.getElementById('btnRecallHome')?.addEventListener('click', () => g.recallToSectHome());
    document.getElementById('btnSwitchLayer')?.addEventListener('click', () => g.toggleCavernLayer());
    document.getElementById('btnFoldCavern')?.addEventListener('click', () => g.toggleCavernLayer(true));
    document.getElementById('btnExitCavern')?.addEventListener('click', () => g.toggleCavernLayer());
    document.getElementById('btnRetreatSiege')?.addEventListener('click', () => g.exitSiege(false));
    document.getElementById('btnAskOracleQuick')?.addEventListener('click', () => this.openModal('oracle'));
    document.getElementById('btnOpenScroll')?.addEventListener('click', () => this.toggleModal('inventory'));
    document.getElementById('btnModalUiMode')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.setUiFullMode(!this._uiFullMode, { toast: true });
    });
    this._syncUiModeButton();
    document.getElementById('btnModalCodex')?.addEventListener('click', () => this.openModal('codex'));
    document.getElementById('btnSaveQuick')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.openModal('saves', null, { bypassLock: true });
    });
    document.getElementById('btnOpenPauseMenu')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.openModal('pause', null, { bypassLock: true });
    });
    document.getElementById('btnHotkeyHelp')?.addEventListener('click', () => this.toggleHotkeyOverlay());
    document.getElementById('btnOpenGuideBar')?.addEventListener('click', () => this.toggleHotkeyOverlay());
    document.getElementById('btnClcFull')?.addEventListener('click', () => this.toggleHotkeyOverlay(true));
    document.getElementById('btnClcClose')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.setControlsCardDismissed(true, { toast: true });
    });
    const bindGuideHover = (el) => {
      if (!el) return;
      el.addEventListener('mouseenter', () => {
        if (this._entryGuideHoverTimer) { clearTimeout(this._entryGuideHoverTimer); this._entryGuideHoverTimer = null; }
        this._entryGuideHoverCount++;
        this.refreshKeybindDisplays();
        this._syncEntryControlsGuide();
      });
      el.addEventListener('mouseleave', () => {
        if (this._entryGuideHoverTimer) clearTimeout(this._entryGuideHoverTimer);
        this._entryGuideHoverTimer = setTimeout(() => {
          this._entryGuideHoverCount = Math.max(0, this._entryGuideHoverCount - 1);
          this._syncEntryControlsGuide();
        }, 220);
      });
    };
    bindGuideHover(document.getElementById('btnHotkeyHelp'));
    bindGuideHover(document.getElementById('btnOpenScroll'));
    bindGuideHover(document.getElementById('entryControlsGuide'));
    this.refreshKeybindDisplays();
    document.getElementById('btnCloseHotkeyOverlay')?.addEventListener('click', () => this.toggleHotkeyOverlay(false));
    document.getElementById('hotkeyOverlay')?.addEventListener('click', (e) => {
      if (e.target.id === 'hotkeyOverlay') this.toggleHotkeyOverlay(false);
    });
    document.getElementById('btnQuickOverclock')?.addEventListener('click', () => g.triggerOverclock());
    document.getElementById('btnQuickRealm')?.addEventListener('click', () => {
      g.audio.play('click');
      this.openModal('realm', null, { bypassLock: true });
    });
    document.getElementById('caravanBanner')?.addEventListener('click', () => {
      if (!g.running || g.activeEvent || g.npcDialogueOpen || this.currentModal) return;
      g.audio.play('coin');
      this.openModal('caravan', null, { bypassLock: true });
    });

    document.getElementById('btnAudioToggle')?.addEventListener('click', (e) => {
      const muted = g.audio.toggleMute();
      e.currentTarget.innerHTML = this._uiIco(muted ? 'audio_off' : 'audio_on', 12);
    });

    document.querySelectorAll('.speed-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        g.setSpeed(Number(btn.dataset.speed));
      });
    });

    document.querySelectorAll('.order-btn[data-order]').forEach(btn => {
      btn.addEventListener('click', () => {
        g.setSquadOrder(btn.dataset.order);
      });
    });

    // 统一 [E] 卷轴顶部木质文件夹标签
    document.querySelectorAll('.folder-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.modal;
        if (!target) return;
        if (target === 'tech' && !g.isUnlocked('tech') && (g.tutorialStep >= 1 || (g.player?.cult || 0) >= 25)) {
          this.openModal('tech', 'dao', { bypassLock: true });
        } else {
          this.openModal(target);
        }
      });
    });

    document.getElementById('btnCloseModal')?.addEventListener('click', () => this.closeModal());
    document.getElementById('modalBackdrop')?.addEventListener('click', (e) => {
      if (e.target.id === 'modalBackdrop') this.closeModal();
    });

    // v2.8 右侧宗门日志/编年史抽屉 5 维筛选标签（全部 / 编年 / 战果 / 人物 / 起因）
    document.querySelectorAll('#chronicleFilterRow .chr-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.chronicleFilter = btn.dataset.chr || 'all';
        g.audio?.play?.('click');
        this.renderLogDrawer();
      });
    });

    document.getElementById('btnReelFish')?.addEventListener('click', () => g.attemptReelFish());

    // 四季仙侠佳节顶部朱红横幅点击 -> 打开佳节立绘祈愿/赐福剧情
    document.getElementById('festivalBanner')?.addEventListener('click', () => {
      if (!g.running || g.activeEvent || g.npcDialogueOpen || this.currentModal) return;
      const fest = (typeof Strategy.getActiveFestival === 'function' ? Strategy.getActiveFestival(g) : null) || g.festivalActive;
      if (!fest) return;
      g.audio.play('click');
      if (typeof Portraits.openFestivalDialogue === 'function') {
        document.getElementById('festivalBanner')?.classList.add('hidden');
        Portraits.openFestivalDialogue(g, fest.id);
      } else if (typeof Strategy.claimFestivalBlessing === 'function') {
        Strategy.claimFestivalBlessing(g);
        this.updateHud();
      }
    });

    // v2.5 交互式技巧垂钓碧玉竖槽：直接按住竖条本身也可上浮收杆
    const fmEl = document.getElementById('fishingMiniWidget');
    if (fmEl) {
      const holdStart = (e) => {
        if (!g.fishingMini?.active) return;
        e.preventDefault();
        Entities.setFishingHolding?.(g, true);
      };
      const holdEnd = () => {
        if (!g.fishingMini?.active) return;
        Entities.setFishingHolding?.(g, false);
      };
      fmEl.addEventListener('mousedown', holdStart);
      fmEl.addEventListener('mouseup', holdEnd);
      fmEl.addEventListener('mouseleave', holdEnd);
      fmEl.addEventListener('touchstart', holdStart, { passive: false });
      fmEl.addEventListener('touchend', holdEnd);
    }

    // 小地图点击平移相机（支持无限雷达窗口相对坐标与有限战场绝对坐标）
    document.getElementById('minimapCanvas')?.addEventListener('click', (e) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const rx = (e.clientX - rect.left) / rect.width;
      const ry = (e.clientY - rect.top) / rect.height;
      const w = g.getCurrentWorld();
      if (!w) return;
      if (!g.isUnlocked('god_mode') && g.activeLayer !== 'siege') return;
      if (g.controlMode === 'rpg') g.toggleControlMode();
      if (w.isInfinite) {
        const cx = Math.floor((g.camera?.x ?? g.player.x) / TILE_SIZE);
        const cy = Math.floor((g.camera?.y ?? g.player.y) / TILE_SIZE);
        const span = 92;
        g.camera.x = (cx + (rx - 0.5) * span) * TILE_SIZE;
        g.camera.y = (cy + (ry - 0.5) * span) * TILE_SIZE;
      } else {
        g.camera.x = rx * w.width * TILE_SIZE;
        g.camera.y = ry * w.height * TILE_SIZE;
      }
    });
  }

  _syncDrawers() {
    document.getElementById('minimapDrawer')?.classList.toggle('hidden', !this.minimapOpen);
    document.getElementById('logDrawer')?.classList.toggle('hidden', !this.logOpen);
    document.getElementById('btnToggleMinimap')?.classList.toggle('active', this.minimapOpen);
    document.getElementById('btnToggleLog')?.classList.toggle('active', this.logOpen);
    if (this.logOpen) this.renderLogDrawer();
  }

  // ===== 16×16 高清像素图标与原创矢量图标渲染助手（零系统 Emoji） =====
  _uiIco(key, size = 14, cls = '') {
    try {
      return getUiIconHtml(key, size, cls);
    } catch (_) {
      return '';
    }
  }

  _cleanUiText(str) {
    return String(str ?? '').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, '').replace(/\s{2,}/g, ' ').trim();
  }

  _pxIconHtml(key, _fallbackUnused = '', cls = 'px-icon') {
    const safeCls = this._esc(cls || 'px-icon');
    const url = this.game.sprites?.getItemDataUrl?.(key);
    if (url) {
      return `<img class="${safeCls}" src="${url}" alt="" draggable="false" />`;
    }
    const sz = cls.includes('inv') ? 24 : (cls.includes('hotbar') ? 18 : (cls.includes('sm') ? 13 : 15));
    const iconKey = hasUiIcon(key) ? key : 'fallback';
    return this._uiIco(iconKey, sz, safeCls);
  }

  _safeInt(val, fallback = 1) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
  }

  _esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  showGameHud() {
    document.getElementById('titleOverlay')?.classList.add('hidden');
    document.getElementById('topLeftHud')?.classList.remove('hidden');
    document.getElementById('topRightHud')?.classList.remove('hidden');
    document.getElementById('vitalBars')?.classList.remove('hidden');
    document.getElementById('bottomHud')?.classList.remove('hidden');
    this.minimapOpen = false;
    this.logOpen = false;
    this.chronicleFilter = 'all';
    this.markNotes(false);
    this._syncDrawers();
    const goldIc = document.getElementById('hudGoldIcon');
    if (goldIc) goldIc.innerHTML = this._pxIconHtml('credits', '', 'px-icon-sm');
    this._lastZoneTierKey = null;
    this._manualRevealedUiKeys.clear();
    this._seenUiMilestones = null;
    this._uiMilestoneCache = { at: -1, flags: null };
    this._syncUiModeButton();
    this.refreshKeybindDisplays();
    this._syncControlsLearnCard();
    try { hydrateUiIcons(document); } catch (_) {}
    this.renderHotbar();
  }

  // 限制同时最多展示 2 条克制轻提示，2.2s 自动淡出，保持视野通透
  toast(msg, kind = '') {
    const box = document.getElementById('toastContainer');
    if (!box) return;
    while (box.children.length >= 2) {
      box.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = this._cleanUiText(msg);
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 220);
    }, 2200);
  }

  // v3.2.2 克制解锁提示：收束为单条轻提示，不再弹大横幅遮挡视野
  showUnlockBanner(ch, { newlyUnlocked = [], completedAll = false, skipped = false } = {}) {
    const el = document.getElementById('unlockBanner');
    if (el) el.classList.add('hidden');
    if (this._unlockBannerTimer) {
      clearTimeout(this._unlockBannerTimer);
      this._unlockBannerTimer = null;
    }

    const names = ch?.unlockNames?.length
      ? ch.unlockNames.join(' · ')
      : newlyUnlocked.map(k => MODAL_LABELS[k] || k).slice(0, 4).join(' · ');

    if (completedAll) {
      const msg = skipped
        ? '自由沙盒已开启 · 全系统功能就绪'
        : `启蒙圆满 · 已解锁 ${names || '全部功能'}`;
      this.toast(msg, 'good');
    } else if (names) {
      this.toast(`新功能解锁 · ${names}`, 'good');
    } else if (ch?.title) {
      this.toast(`阶段达成 · ${ch.title}`, 'good');
    }
  }

  // 会话内的演出队列与三封持久化事件信函分离，晋阶不挤掉待处理的选择事件。
  clearMilestones() {
    this._scrolls = [];
    const el = document.getElementById('milestoneScroll');
    if (el) { el.classList.add('hidden'); el.onclick = null; }
  }

  showMilestone(title, read) {
    this._scrolls ??= [];
    this._scrolls.push({ title, read });
    this._renderMilestone();
  }

  _renderMilestone() {
    const el = document.getElementById('milestoneScroll');
    const queue = this._scrolls;
    if (!el || !queue?.length) return;
    const now = this.game.elapsed || 0;
    if (queue[0].until <= now) queue.shift();
    if (!queue.length) { this.clearMilestones(); return; }
    const item = queue[0];
    if (item.until && item.count === queue.length) return;
    item.until ??= now + 9;
    item.count = queue.length;
    el.querySelector('b').textContent = item.title;
    el.querySelector('small').textContent = item.count > 1 ? '余' + (item.count - 1) + '卷' : '详阅';
    el.classList.remove('hidden');
    el.onclick = () => {
      if (this.game.npcDialogueOpen || this.game.activeEvent || queue[0] !== item) return;
      queue.shift();
      el.blur();
      if (queue.length) this._renderMilestone();
      else this.clearMilestones();
      item.read();
    };
  }

  renderPendingLetters() {
    const g = this.game;
    const stack = document.getElementById('pendingLetterStack');
    if (!stack) return;
    const raw = (g.running && Array.isArray(g.pendingLetters)) ? g.pendingLetters.slice(0, 3) : [];
    if (raw.length === 0) {
      if (this._lastPendingLettersSig !== '') {
        this._lastPendingLettersSig = '';
        stack.innerHTML = '';
      }
      stack.classList.add('hidden');
      return;
    }
    const sig = raw.map((it, idx) => `${it?.uid || it?.id || idx}:${it?.title || it?.event?.title || ''}`).join('|');
    if (this._lastPendingLettersSig === sig) {
      stack.classList.remove('hidden');
      return;
    }
    this._lastPendingLettersSig = sig;
    stack.innerHTML = '';
    for (const item of raw) {
      if (!item) continue;
      const uid = item.uid || item.id || '';
      const rawTitle = String(item.title || item.event?.title || '宗门来信').replace(/^[^\u4e00-\u9fa5A-Za-z0-9]+/, '').trim();
      const shortTitle = rawTitle.length > 28 ? `${rawTitle.slice(0, 28)}…` : (rawTitle || '宗门来信');
      const pill = document.createElement('div');
      pill.className = 'pending-letter-pill';
      pill.dataset.letterUid = uid;

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'pending-letter-open';
      openBtn.title = `点击查阅：${rawTitle}`;
      openBtn.innerHTML = `<span class="pending-letter-tag">信</span><span class="pending-letter-title">${this._esc(shortTitle)}</span>`;
      openBtn.addEventListener('click', () => {
        if (typeof Strategy.openPendingLetter === 'function') {
          Strategy.openPendingLetter(g, uid);
        } else {
          const arr = Array.isArray(g.pendingLetters) ? g.pendingLetters : [];
          const i = arr.findIndex(x => (x?.uid || x?.id) === uid);
          const picked = i >= 0 ? arr.splice(i, 1)[0] : item;
          if (picked?.event) this.showStoryEvent(picked.event);
        }
        this._lastPendingLettersSig = '';
        this.renderPendingLetters();
      });

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'pending-letter-close';
      dismissBtn.title = '忽略此信';
      dismissBtn.textContent = '×';
      dismissBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (typeof Strategy.dismissPendingLetter === 'function') {
          Strategy.dismissPendingLetter(g, uid);
        } else if (Array.isArray(g.pendingLetters)) {
          const i = g.pendingLetters.findIndex(x => (x?.uid || x?.id) === uid);
          if (i >= 0) g.pendingLetters.splice(i, 1);
        }
        this._lastPendingLettersSig = '';
        this.renderPendingLetters();
      });

      pill.append(openBtn, dismissBtn);
      stack.appendChild(pill);
    }
    stack.classList.remove('hidden');
  }

  highlightUnlockedKeys(keys = []) {
    for (const k of keys) this._justUnlocked.add(k);
    setTimeout(() => {
      for (const k of keys) this._justUnlocked.delete(k);
      if (this.game.running) this.updateHud();
    }, 3600);
  }

  _classifyChronicleEntry(entry) {
    const raw = `${entry?.category || ''} ${entry?.tag || ''} ${entry?.title || ''} ${entry?.text || ''} ${entry?.cause || ''} ${entry?.outcome || ''}`.toLowerCase();
    const tags = new Set();
    if (/war|siege|blood|combat|raid|battle|victory|征伐|宣战|停战|围城|血月|攻城|破城|战果|大捷|击杀|驰援|煞/.test(raw)) {
      tags.add('war');
    }
    if (/kinship|masterwork|bond|disciple|mentor|fallen|同门|师徒|传艺|杰作|共铸|拜师|羁绊|誓约|长老|门人|遗愿|挚友/.test(raw)) {
      tags.add('people');
    }
    if (/diplomacy|envoy|alliance|trade|festival|tech|era|formation|cause|起因|使者|通商|结盟|调停|佳节|科技|护山|大阵|奇观|飞升|轮回/.test(raw)) {
      tags.add('cause');
    }
    if (entry?.actors?.length > 0) tags.add('people');
    if (entry?.cause) tags.add('cause');
    if (entry?.outcome) tags.add('war');
    return tags;
  }

  markNotes(unread) {
    const btn = document.getElementById('btnToggleLog');
    if (!btn) return;
    btn.classList.toggle('has-notes', unread);
    btn.title = unread ? '宗门纪事 · 有新宗务' : '展开/收起宗门纪事';
    btn.setAttribute('aria-label', btn.title);
  }

  reportDryDrill(tile) {
    const location = { tx: tile.x, ty: tile.y };
    this.addLogEntry('钻机停转（' + tile.x + '，' + tile.y + '）· 点此检视，再勘脉接线', 'note', location);
    // 多机同时耗尽仍只占一卷，展开可分别定位；过期后仍留在宗务簿。
    const title = '钻机停转 · 勘脉复工';
    if (!this._scrolls?.some(item => item.title === title)) {
      this.showMilestone(title, () => {
        this.chronicleFilter = 'note';
        this.logOpen = true;
        this.minimapOpen = false;
        this._syncDrawers();
      });
    }
  }

  inspectDryDrill({ tx, ty }) {
    const g = this.game;
    if (g.activeLayer !== 'surface') return this.toast('请回到地表再检视', 'warn');
    const tile = World.getTile(g.worlds.surface, tx, ty, false);
    if (tile?.building?.id !== 'drill') return this.toast('原址已无钻机');
    this.logOpen = false;
    this._syncDrawers();
    g.colonyHud?.selectEntity({ kind: 'building', ref: tile });
  }

  renderLogDrawer() {
    if (!this.logOpen) return;
    const list = document.getElementById('eventLogList');
    if (!list) return;
    const g = this.game;
    const filter = this.chronicleFilter || 'all';
    document.querySelectorAll('#chronicleFilterRow .chr-filter-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.chr === filter);
    });
    if (filter === 'note') this.markNotes(false);
    const chronicles = Array.isArray(g.sectChronicle) ? g.sectChronicle : [];
    const logs = Array.isArray(this._logBuffer) ? this._logBuffer : [];

    list.innerHTML = '';

    const CHRONICLE_TAG_LABELS = {
      battle: '战事战果',
      war: '列国战火',
      siege: '攻城略地',
      blood: '血月魔潮',
      combat: '交锋战报',
      raid: '敌袭警报',
      bond: '同门羁绊',
      kinship: '同门春秋',
      mentor: '师徒传艺',
      masterwork: '传世杰作',
      fallen: '英烈铭记',
      diplomacy: '九州外交',
      envoy: '外交使者',
      alliance: '列国盟约',
      trade: '商路风云',
      festival: '佳节盛典',
      formation: '护山大阵',
      milestone: '宗门里程碑',
      tech: '天工演化',
      era: '纪元跃迁',
      realm: '秘境奇遇',
      cosmos: '诸天征程',
      chronicle: '宗门编年',
      event: '宗门轶事',
      good: '宗门喜讯',
      gold: '盛世史册',
      warn: '宗门急报',
    };

    const makeChronicleNode = (ch) => {
      const tags = this._classifyChronicleEntry(ch);
      const cls = tags.has('war') ? 'war' : tags.has('people') ? 'people' : 'cause';
      const el = document.createElement('div');
      el.className = `chronicle-entry ${cls}`;
      const yr = this._safeInt(ch.year, this._safeInt(g.year, 1));
      const dy = this._safeInt(ch.day, 1);
      const rawKey = String(ch.tag || ch.category || '').trim().toLowerCase();
      const mappedTag = CHRONICLE_TAG_LABELS[rawKey]
        || (ch.tag && /[\u4e00-\u9fa5]/.test(String(ch.tag)) ? String(ch.tag) : '宗门编年');
      const headTag = ch.title
        ? (ch.icon ? `${ch.title}` : ch.title)
        : (ch.icon ? `${this._uiIco("colony", 12)} ${mappedTag.replace(/^[^\u4e00-\u9fa5]+\s*/, '')}` : mappedTag);
      const metaBits = [];
      if (ch.cause) metaBits.push(`起因:${ch.cause}`);
      if (Array.isArray(ch.actors) && ch.actors.length) metaBits.push(`人物:${ch.actors.join('·')}`);
      if (ch.outcome) metaBits.push(`战果:${ch.outcome}`);
      el.innerHTML = `
        <div class="chr-meta"><span>${this._esc(headTag)}</span><span>第${yr}年·D${dy}${ch.season ? `·${this._esc(ch.season)}` : ''}</span></div>
        <div>${this._esc(ch.text || ch.title || '')}</div>
        ${metaBits.length ? `<div style="font-size:10px;color:#b8aa90;margin-top:2px;">${this._esc(metaBits.join(' ｜ '))}</div>` : ''}
      `;
      return el;
    };

    const makeLogNode = (it) => {
      const el = document.createElement(it.location ? 'button' : 'div');
      if (it.location) {
        el.type = 'button';
        el.onclick = () => this.inspectDryDrill(it.location);
      }
      el.className = `log-entry ${it.kind || ''}`;
      el.textContent = `[D${it.day} ${it.hh}:${it.mm}] ${it.msg}`;
      if (it.times > 1) el.textContent += ' · 共' + it.times + '次';
      return el;
    };

    if (filter === 'note') {
      for (const it of logs) if (it.kind === 'note') list.appendChild(makeLogNode(it));
    } else if (filter === 'all') {
      const topChron = chronicles.slice(0, 6);
      for (const ch of topChron) list.appendChild(makeChronicleNode(ch));
      const maxLogs = g.tutorialDone ? 12 : 5;
      for (const it of logs.slice(0, maxLogs)) list.appendChild(makeLogNode(it));
    } else if (filter === 'chronicle') {
      for (const ch of chronicles.slice(0, 30)) list.appendChild(makeChronicleNode(ch));
    } else {
      const matchedChron = chronicles.filter(ch => this._classifyChronicleEntry(ch).has(filter));
      for (const ch of matchedChron.slice(0, 24)) list.appendChild(makeChronicleNode(ch));
      if (matchedChron.length < 6) {
        const matchedLogs = logs.filter(it => this._classifyChronicleEntry({ text: it.msg, tag: it.kind }).has(filter));
        for (const it of matchedLogs.slice(0, 8)) list.appendChild(makeLogNode(it));
      }
    }

    if (list.children.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'font-size:11px;color:var(--text-muted);padding:6px 2px;';
      empty.textContent = filter === 'note' ? '暂无宗务。收成、工单、商路与缺矿消息将汇入此卷。' : filter === 'all'
        ? '宗门初立，尚无卷宗记载。开荒、建阵、外交与同门传艺皆将载入编年史。'
        : '此分类下暂无宗门编年史记载（列国宣战、同门师徒杰作、佳节外交与护山破阵将自动铭刻）。';
      list.appendChild(empty);
    }
  }

  addLogEntry(msg, kind = '', location = null) {
    const g = this.game;
    const hh = String(Math.floor(g.timeOfDay || 0)).padStart(2, '0');
    const mm = String(Math.floor(((g.timeOfDay || 0) % 1) * 60)).padStart(2, '0');
    if (!Array.isArray(this._logBuffer)) this._logBuffer = [];
    msg = this._cleanUiText(msg);
    let times = 1;
    if (kind === 'note') {
      const idx = this._logBuffer.findIndex(it => it.kind === kind && it.day === g.day && it.msg === msg);
      if (idx >= 0) times += this._logBuffer.splice(idx, 1)[0].times || 1;
      if (!this.logOpen || this.chronicleFilter !== 'note') this.markNotes(true);
    }
    this._logBuffer.unshift({ day: g.day || 1, hh, mm, msg, kind, location, times, ts: Date.now() });
    if (this._logBuffer.length > 40) this._logBuffer.length = 40;
    this.renderLogDrawer();
  }

  renderHotbar() {
    const g = this.game;
    const container = document.getElementById('hotbarSlots');
    if (!container || !g.player) return;
    g.syncBackpack?.();

    // v3.5.0 固定复用 10 个 .hotbar-slot[data-slot-idx] 节点，杜绝每帧重建 DOM 破坏拖放与焦点
    if (!Array.isArray(this._hotbarNodes) || this._hotbarNodes.length !== 10 || container.children.length !== 10 || this._hotbarNodes[0]?.el?.parentElement !== container) {
      container.innerHTML = '';
      this._hotbarNodes = [];
      this._hotbarSigs = new Array(10).fill('');
      for (let idx = 0; idx < 10; idx++) {
        const keyLabel = idx === 9 ? '0' : String(idx + 1);
        const el = document.createElement('div');
        el.className = 'hotbar-slot empty';
        el.dataset.slotIdx = String(idx);
        const keySpan = document.createElement('span');
        keySpan.className = 'slot-key';
        keySpan.textContent = keyLabel;
        const iconSpan = document.createElement('span');
        iconSpan.className = 'slot-icon';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'slot-name';
        const countSpan = document.createElement('span');
        countSpan.className = 'slot-count';
        el.append(keySpan, iconSpan, nameSpan, countSpan);

        el.addEventListener('dragstart', (e) => {
          const curSlot = g.backpackSlots?.[idx] || null;
          if (!curSlot) { e.preventDefault(); return; }
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData(SLOT_DRAG_MIME, String(idx));
          el.classList.add('dragging');
        });
        el.addEventListener('dragend', () => el.classList.remove('dragging'));
        el.addEventListener('dragover', (e) => {
          if (e.dataTransfer?.types && !Array.from(e.dataTransfer.types).includes(SLOT_DRAG_MIME)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          el.classList.add('drag-over');
        });
        el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
        el.addEventListener('drop', (e) => {
          const raw = e.dataTransfer?.getData(SLOT_DRAG_MIME);
          el.classList.remove('drag-over');
          if (!raw || !/^\d+$/.test(raw)) return;
          e.preventDefault();
          const from = Number(raw);
          const curBp = g.backpackSlots || [];
          if (Number.isSafeInteger(from) && from >= 0 && from < curBp.length && curBp[from] && from !== idx) {
            g.swapBackpackSlots(from, idx);
          }
        });
        el.addEventListener('click', () => g.selectHotbar(idx));
        el.addEventListener('mouseenter', () => this._showHotbarTip(idx, true));
        el.addEventListener('mouseleave', () => this._hideHotbarTip());
        container.appendChild(el);
        this._hotbarNodes.push({ el, keySpan, iconSpan, nameSpan, countSpan, lastIconKey: '' });
      }
    }

    // v3.7.1 格内不再塞道具名：切换选中时在快捷栏正上方浮现一行克制名称提示
    if (this._hotbarTipActive !== g.activeHotbar) {
      const firstPaint = this._hotbarTipActive === undefined;
      this._hotbarTipActive = g.activeHotbar;
      if (!firstPaint && Number.isInteger(g.activeHotbar)) this._showHotbarTip(g.activeHotbar, false);
    }

    for (let idx = 0; idx < 10; idx++) {
      const node = this._hotbarNodes[idx];
      const slot = g.backpackSlots?.[idx] || null;
      const keyLabel = idx === 9 ? '0' : String(idx + 1);
      const isSelected = g.activeHotbar === idx && (!g.buildSelection || (slot?.type === 'build' && g.buildSelection === slot.id));
      const info = slot ? g.getSlotDisplayInfo(slot) : null;
      const countStr = (info && info.count !== null && info.count !== undefined) ? String(info.count) : '';
      const iconKey = slot ? (info?.iconKey || slot.id || '') : '';
      const fullName = slot ? (info?.name || slot.id || '') : '';
      const shortLbl = slot ? (info?.shortName || fullName) : '';
      const sig = `${slot?.type || ''}|${slot?.id || ''}|${iconKey}|${countStr}|${isSelected ? 1 : 0}|${fullName}`;
      if (sig === this._hotbarSigs[idx]) continue;
      this._hotbarSigs[idx] = sig;

      const { el, iconSpan, nameSpan, countSpan } = node;
      if (!slot) {
        el.className = `hotbar-slot empty ${isSelected ? 'active' : ''}`.trim();
        el.draggable = false;
        el.title = `[${keyLabel}] 空栏位（按 E 打开背包点击交换放入）`;
        if (node.lastIconKey !== '') {
          iconSpan.innerHTML = '';
          node.lastIconKey = '';
        }
        iconSpan.style.display = 'none';
        nameSpan.textContent = '';
        nameSpan.style.display = 'none';
        countSpan.textContent = '';
        countSpan.style.display = 'none';
      } else {
        el.className = `hotbar-slot ${isSelected ? 'active' : ''}`.trim();
        el.draggable = true;
        el.title = `[${keyLabel}] ${fullName}${info?.desc ? ' — ' + this._cleanUiText(info.desc) : ''}`;
        iconSpan.style.display = '';
        if (node.lastIconKey !== iconKey) {
          iconSpan.innerHTML = this._pxIconHtml(iconKey, '', 'px-icon-hotbar');
          node.lastIconKey = iconKey;
        }
        nameSpan.textContent = shortLbl;
        nameSpan.style.display = '';
        countSpan.textContent = countStr;
        countSpan.style.display = countStr !== '' ? '' : 'none';
      }
    }
  }

  _ensureHotbarTip() {
    const wrap = document.querySelector('#bottomHud .bottom-toolbar-wrap');
    if (!wrap) return null;
    let tip = document.getElementById('hotbarNameTip');
    if (!tip || tip.parentElement !== wrap) {
      tip?.remove();
      tip = document.createElement('div');
      tip.id = 'hotbarNameTip';
      tip.className = 'hotbar-name-tip';
      tip.setAttribute('aria-live', 'polite');
      wrap.appendChild(tip);
    }
    return tip;
  }

  _showHotbarTip(idx, fromHover = false) {
    const g = this.game;
    const tip = this._ensureHotbarTip();
    const slotEl = this._hotbarNodes?.[idx]?.el;
    if (!tip || !slotEl) return;
    const slot = g.backpackSlots?.[idx] || null;
    const info = slot ? g.getSlotDisplayInfo?.(slot) : null;
    const name = slot ? String(info?.name || slot.id || '') : '';
    clearTimeout(this._hotbarTipTimer);
    if (!name) { tip.classList.remove('show'); return; }
    const cnt = (info && info.count !== null && info.count !== undefined && Number(info.count) > 1) ? ` × ${info.count}` : '';
    tip.textContent = `${this._cleanUiText(name)}${cnt}`;
    const wrapRect = tip.parentElement.getBoundingClientRect();
    const r = slotEl.getBoundingClientRect();
    tip.style.left = `${Math.round(r.left - wrapRect.left + r.width / 2)}px`;
    tip.classList.add('show');
    this._hotbarTipHover = !!fromHover;
    if (!fromHover) {
      this._hotbarTipTimer = setTimeout(() => { if (!this._hotbarTipHover) tip.classList.remove('show'); }, 1600);
    }
  }

  _hideHotbarTip() {
    this._hotbarTipHover = false;
    clearTimeout(this._hotbarTipTimer);
    document.getElementById('hotbarNameTip')?.classList.remove('show');
  }

  // v3.8.0 检视卡「安抚驯服」：与 F 键喂食同一入口（需靠近，优先使用手持食物）
  tameBeastFromInspector(b) {
    const g = this.game;
    const p = g.player;
    if (!b || b.tamed || !(Number(b.hp) > 0) || !p) return { ok: false, reason: 'invalid' };
    if (Math.hypot((b.x || 0) - p.x, (b.y || 0) - p.y) > 120) {
      g.toast?.(`请先靠近【${b.name || BEAST_SPECIES[b.speciesId || b.species]?.name || '灵兽'}】再安抚驯服`, 'warn');
      return { ok: false, reason: 'too_far' };
    }
    const slot = g.getActiveSlot?.();
    const foodId = (slot?.type === 'item' && typeof slot.id === 'string') ? slot.id : null;
    const res = Entities.requestBeastFeeding(g, b, foodId);
    evaluateTutorial(g);
    g.syncInventorySlots?.();
    return res;
  }

  updateHud() {
    const g = this.game;
    const p = g.player;
    if (!p) return;

    const season = SEASONS[g.seasonIdx] || SEASONS[0];
    const eraDef = ERAS[g.era] || ERAS[0];
    const maxRealmIdx = Math.max(0, REALMS.length - 1);
    const safeRealmIdx = Math.max(0, Math.min(maxRealmIdx, Math.floor(Number(p.realm) || 0)));
    const realmDef = REALMS[safeRealmIdx] || REALMS[0];
    const guided = !g.tutorialDone;
    const step = g.tutorialStep || 0;

    // 1. 右上角：紧凑硬朗时辰灵币牌（全部接入 uiIcons 原创图标）
    const seasonIc = document.getElementById('hudSeasonIcon');
    if (seasonIc) {
      const sKey = ['spring', 'summer', 'autumn', 'winter'][g.seasonIdx] || 'spring';
      if (seasonIc.dataset.uiIcon !== sKey || !seasonIc.querySelector('svg')) {
        seasonIc.dataset.uiIcon = sKey;
        seasonIc.innerHTML = this._uiIco(sKey, 13);
      }
    }
    const dateEl = document.getElementById('hudDateText');
    if (dateEl) dateEl.textContent = `${g.year}年 ${season.name} 第${g.day}日`;
    const hh = String(Math.floor(g.timeOfDay)).padStart(2, '0');
    const mm = String(Math.floor((g.timeOfDay % 1) * 60)).padStart(2, '0');
    const clockEl = document.getElementById('hudClockText');
    if (clockEl) clockEl.textContent = `${hh}:${mm}`;
    const wDef = (Array.isArray(WEATHERS) ? WEATHERS.find(w => w.id === g.weather?.id) : null) || g.weather || WEATHERS?.[0] || { name: '晴朗', tempDelta: 0 };
    const csWeather = g.stats?.colonySim;
    const temp = Math.round(ColonySim.computeAmbientTempC(g));
    const condTag = csWeather?.activeCondition?.name ? ` · ${csWeather.activeCondition.name}` : '';
    const weatherEl = document.getElementById('hudWeatherText');
    if (weatherEl) weatherEl.textContent = `${wDef?.name || '晴朗'} ${temp}°C${condTag}`;

    // v3.5.0 宗门安全区 × 荒野险境地界徽标（#hudZoneBadge）+ 10s 防刷屏跨界提示
    const zoneBadgeEl = document.getElementById('hudZoneBadge');
    if (zoneBadgeEl) {
      let zKey = 'safe';
      let zCls = 'safe';
      let zIcon = 'shield';
      let zLabel = '安全区';
      let zTip = '宗门灵脉庇佑：无随机野怪刷出，可安心种田营造';
      if (g.activeLayer === 'cavern') {
        zKey = 'cavern';
        zCls = 'cavern';
        zIcon = 'warning';
        zLabel = '地脉险境';
        zTip = '荒野险境：野怪出没，分布高阶矿脉、异兽与古遗迹';
      } else if (g.activeLayer === 'siege') {
        zKey = 'siege';
        zCls = 'siege';
        zIcon = 'order_charge';
        zLabel = '要塞战区';
        zTip = '攻城战场：敌方守军与要塞城防戒备中';
      } else {
        const sw = g.worlds?.surface;
        let tier = 0;
        if (sw && typeof World.getWildernessTier === 'function') {
          const wt = World.getWildernessTier(sw, p.x, p.y, false);
          tier = wt?.safe ? 0 : Math.max(1, Math.min(3, Math.floor(Number(wt?.tier) || 0)));
        } else if (sw) {
          const safeR = Number(World.SAFE_ZONE_RADIUS_TILES) || 24;
          const ctr = typeof World.getSafeZoneCenter === 'function'
            ? World.getSafeZoneCenter(sw)
            : { tx: sw.spawnX ?? 44, ty: sw.spawnY ?? 44 };
          const distTiles = Math.hypot((p.x / TILE_SIZE) - (ctr.tx ?? 44), (p.y / TILE_SIZE) - (ctr.ty ?? 44));
          if (distTiles <= safeR) tier = 0;
          else if (distTiles <= 48) tier = 1;
          else if (distTiles <= 84) tier = 2;
          else tier = 3;
        }
        if (tier === 0) {
          zKey = 'safe';
          zCls = 'safe';
          zIcon = 'shield';
          zLabel = '安全区';
          zTip = '宗门灵脉庇佑：无随机野怪刷出，可安心种田营造';
        } else if (tier === 1) {
          zKey = 'wild-1';
          zCls = 'wild-1';
          zIcon = 'warning';
          zLabel = '野区·近郊';
          zTip = '荒野险境：野怪出没，分布高阶矿脉、异兽与古遗迹';
        } else if (tier === 2) {
          zKey = 'wild-2';
          zCls = 'wild-2';
          zIcon = 'warning';
          zLabel = '野区·险境';
          zTip = '荒野险境：野怪出没，分布高阶矿脉、异兽与古遗迹';
        } else {
          zKey = 'wild-3';
          zCls = 'wild-3';
          zIcon = 'warning';
          zLabel = '野区·禁地';
          zTip = '荒野险境：野怪出没，分布高阶矿脉、异兽与古遗迹';
        }
      }
      if (zoneBadgeEl.dataset.zoneSig !== zKey) {
        zoneBadgeEl.dataset.zoneSig = zKey;
        zoneBadgeEl.className = `hud-zone-badge ${zCls}`;
        zoneBadgeEl.title = zTip;
        zoneBadgeEl.dataset.zoneIcon = zIcon;
        zoneBadgeEl.innerHTML = `<span>${zLabel}</span>`;
      }
      if (g.running && g.activeLayer === 'surface') {
        const prev = this._lastZoneTierKey;
        if (prev && prev !== zKey) {
          const nowMs = Date.now();
          if (nowMs - (this._lastZoneToastAt || 0) >= 10000) {
            this._lastZoneToastAt = nowMs;
            if (zKey === 'safe') {
              g.toast('已返回宗门安全区：灵脉庇佑，无随机野怪刷出，可安心种田营造', 'good');
            } else {
              g.toast(`已踏入【${zLabel}】：野怪出没，分布高阶矿脉、异兽与古遗迹`, 'warn');
            }
          }
        }
        this._lastZoneTierKey = zKey;
      } else if (g.running) {
        this._lastZoneTierKey = zKey;
      }
    }

    const eraEl = document.getElementById('hudEraBadge');
    if (eraEl) {
      eraEl.textContent = (eraDef.name || '').split('·').pop()?.trim() || eraDef.name;
      eraEl.title = eraDef.name;
      eraEl.classList.toggle('hidden', !this.isUiEntryVisible('tech'));
    }

    const mBtn = document.getElementById('btnToggleMode');
    if (mBtn) {
      const canMode = g.activeLayer === 'siege' || g.controlMode === 'colony' || this.isUiEntryVisible('zones');
      mBtn.classList.toggle('hidden', !canMode);
      if (canMode) {
        const isPlan = g.controlMode === 'colony';
        mBtn.className = `clock-mode-btn ${isPlan ? 'mode-colony' : 'mode-rpg'} ${this._justUnlocked.has('god_mode') ? 'just-unlocked' : ''}`;
        const mKey = g.activeLayer === 'siege'
          ? (isPlan ? 'order_focus' : 'order_charge')
          : (p.seatedAtPalace ? 'home' : isPlan ? 'colony' : 'order_charge');
        const mLbl = g.activeLayer === 'siege'
          ? (isPlan ? '战术' : '亲阵')
          : (p.seatedAtPalace ? '起身' : isPlan ? '规划' : '亲身');
        const mSig = `${mKey}|${mLbl}`;
        if (mBtn.dataset.modeSig !== mSig) {
          mBtn.dataset.modeSig = mSig;
          mBtn.innerHTML = `${this._uiIco(mKey, 12)}<span>${mLbl}</span>`;
        }
      }
    }

    const goldVal = document.getElementById('hudGoldVal');
    if (goldVal) goldVal.textContent = String(Math.floor(g.inv.credits || 0));

    const pwrPill = document.getElementById('hudPowerPill');
    if (pwrPill) {
      // 荒野开荒期隐藏工业电网，待解锁天工/电网阶段后再显现
      const showPwr = this.isUiEntryVisible('logistics') && ((g.power?.gen || 0) > 0 || (g.power?.use || 0) > 0);
      pwrPill.classList.toggle('hidden', !showPwr);
      if (showPwr) {
        const fmtKw = (v) => Number((Number(v) || 0).toFixed(1));
        const pTxt = `${fmtKw(g.power.gen)}/${fmtKw(g.power.use)}kW`;
        if (pwrPill.dataset.pwrSig !== pTxt) {
          pwrPill.dataset.pwrSig = pTxt;
          pwrPill.innerHTML = `${this._uiIco('power', 11)}<span>${pTxt}</span>`;
        }
        pwrPill.classList.toggle('warn', g.power.use > g.power.gen);
      }
    }

    // 折叠小地图与纪事抽屉内容更新（无限世界附带距宗门里程）
    const coordsEl = document.getElementById('hudCoords');
    if (coordsEl) {
      const ptx = Math.floor(p.x / TILE_SIZE);
      const pty = Math.floor(p.y / TILE_SIZE);
      const cw = g.getCurrentWorld();
      const homeDist = cw?.isInfinite ? Math.round(Math.hypot(ptx - (cw.spawnX ?? 44), pty - (cw.spawnY ?? 44))) : 0;
      coordsEl.textContent = homeDist > 35 ? `X:${ptx} Y:${pty} · 距宗${homeDist}` : `X:${ptx} Y:${pty}`;
    }
    const cavBtn = document.getElementById('btnSwitchLayer');
    if (cavBtn) {
      const cavOpen = g.isUnlocked('cavern') || g.activeLayer === 'cavern';
      cavBtn.classList.toggle('hidden', !cavOpen);
      const cKey = g.activeLayer === 'cavern' ? 'sun' : 'cavern';
      const cLbl = g.activeLayer === 'cavern' ? '地表' : '矿洞';
      if (cavBtn.dataset.layerSig !== cKey) {
        cavBtn.dataset.layerSig = cKey;
        cavBtn.innerHTML = `${this._uiIco(cKey, 12)}<span>${cLbl}</span>`;
      }
    }
    document.getElementById('btnAskOracleQuick')?.classList.toggle('hidden', !g.isUnlocked('oracle'));

    // 2. 右下角：极简纤细竖排像素状态管（初入荒原仅显气血/饱食/道心，吐纳灵气后渐显灵气管与境界）
    const showRealmAndQi = this._uiFullMode || (guided && step >= 1) || (p.cult || 0) >= 25 || safeRealmIdx >= 1 || (p.daoPoints || 0) >= 2;
    this._setVBar('barHp', 'tubeHp', p.hp, p.maxHp, `气血 ${Math.ceil(p.hp)}/${p.maxHp}`);
    this._setVBar('barHunger', 'tubeHunger', p.hunger, 100, `饱食 ${Math.ceil(p.hunger)}%`);
    this._setVBar('barSanity', 'tubeSanity', p.sanity, 100, `道心 ${Math.ceil(p.sanity)}%`);
    document.getElementById('tubeQi')?.classList.toggle('hidden', !showRealmAndQi);
    if (showRealmAndQi) {
      this._setVBar('barQi', 'tubeQi', p.qi, p.maxQi, `灵气 ${Math.ceil(p.qi)}/${p.maxQi}`);
    }

    const realmEl = document.getElementById('hudRealmBadge');
    const breakEval = CoreOverhaul.evaluateBreakthroughRequirements(g);
    const cultBreakdown = CoreOverhaul.getCultivationSpeedBreakdown(g);
    if (realmEl) {
      const dp = p.daoPoints || 0;
      realmEl.textContent = dp > 0 ? `${realmDef.name}·${dp}道` : realmDef.name;
      const buffNote = cultBreakdown.mealBuff ? ` · ${cultBreakdown.mealBuff.name} ×${cultBreakdown.totalMult.toFixed(2)}` : (cultBreakdown.sectMult > 1 ? ` · 宗门聚灵 ×${cultBreakdown.sectMult.toFixed(2)}` : '');
      realmEl.title = safeRealmIdx >= maxRealmIdx
        ? `当前境界：${realmDef.name}（已达飞升绝巅 · 修为 ${Math.floor(p.cult)}）· 点击打开修为大道树`
        : `当前境界：${realmDef.name}（修为 ${Math.floor(p.cult)}/${realmDef.reqCult}${buffNote}）· ${breakEval.ok ? '四维已齐，可渡劫破境！' : `待补：${breakEval.missingText}`}`;
      realmEl.classList.toggle('hidden', !showRealmAndQi);
    }
    const canBreak = showRealmAndQi && safeRealmIdx < maxRealmIdx && breakEval.ok;
    document.getElementById('btnBreakthrough')?.classList.toggle('hidden', !canBreak);

    // v3.2.2 筑基期起在右下境界条旁轻显极简哑光 [R] 境界神通小钮；v6.0.0 增设随身行囊微胶囊与金丹御剑穿山/化神渡虚标识
    const vitalDock = document.getElementById('vitalBars');
    if (vitalDock) {
      let bagPill = vitalDock.querySelector('[data-action="pocket-status"]');
      if (!bagPill) {
        bagPill = document.createElement('button');
        bagPill.type = 'button';
        bagPill.id = 'btnPocketQuickPill';
        bagPill.dataset.action = 'pocket-status';
        bagPill.className = 'vbars-realm-pill';
        bagPill.style.cssText = 'background:rgba(20,24,32,0.92);border:1px solid rgba(212,166,82,0.38);color:#e2d5b8;border-radius:5px;padding:2px 6px;font-size:10px;font-weight:600;white-space:nowrap;cursor:pointer;align-self:flex-end;';
        bagPill.addEventListener('click', () => {
          const u = CoreOverhaul.getPocketUsage(g);
          if (u.ratio >= 0.72) {
            const dep = CoreOverhaul.depositPocketToWarehouse(g);
            if (!dep.ok) this.openModal('inventory', 'grid');
          } else {
            this.openModal('inventory', 'grid');
          }
        });
        const frame = vitalDock.querySelector('.vbars-frame');
        if (frame) vitalDock.insertBefore(bagPill, frame);
        else vitalDock.appendChild(bagPill);
      }
      if (g.running) {
        const pu = CoreOverhaul.getPocketUsage(g);
        const whc = CoreOverhaul.getWarehouseCapacity(g);
        const bagLabel = pu.isFull
          ? `满 ${pu.usedSlots}/${pu.maxSlots}`
          : `囊 ${pu.usedSlots}/${pu.maxSlots}`;
        if (bagPill.textContent !== bagLabel) bagPill.textContent = bagLabel;
        bagPill.style.borderColor = pu.isFull ? 'rgba(248,113,113,0.78)' : (pu.ratio >= 0.75 ? 'rgba(245,158,11,0.65)' : 'rgba(212,166,82,0.35)');
        bagPill.style.color = pu.isFull ? '#fca5a5' : (pu.ratio >= 0.75 ? '#fcd34d' : '#d6cbb5');
        bagPill.title = `${pu.pouchDef.name}：${pu.usedSlots}/${pu.maxSlots} 格 · 负重 ${pu.usedUnits}/${pu.maxUnits} | 宗门仓库 ${whc.usedUnits}/${whc.maxUnits}（点击查看行囊，满包时快捷归仓）`;
      }
      bagPill.classList.toggle('hidden', !g.running);
      let rpBtn = vitalDock.querySelector('[data-action="realm-power"]');
      if (!rpBtn) {
        rpBtn = document.createElement('button');
        rpBtn.type = 'button';
        rpBtn.id = 'btnRealmPowerQuick';
        rpBtn.dataset.action = 'realm-power';
        rpBtn.className = 'vbars-realm-pill hidden';
        rpBtn.style.cssText = 'background:rgba(20,24,32,0.92);border:1px solid rgba(226,180,88,0.48);color:#e2b458;border-radius:5px;padding:3px 8px;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer;';
        rpBtn.addEventListener('click', () => g.castSmartRealmPower?.());
        const frame = vitalDock.querySelector('.vbars-frame');
        if (frame) vitalDock.insertBefore(rpBtn, frame);
        else vitalDock.appendChild(rpBtn);
      }
      const unlockedRp = typeof RealmPowers.isAnyPowerUnlocked === 'function'
        ? RealmPowers.isAnyPowerUnlocked(g)
        : ((RealmPowers.getPlayerRealmIdx?.(g) || 0) >= 3);
      const showRp = Boolean(g.running && unlockedRp);
      rpBtn.classList.toggle('hidden', !showRp);
      if (showRp) {
        const actives = RealmPowers.getActiveRealmPowers?.(g) || [];
        const readyAny = actives.some(pw => pw.ready);
        const minCd = actives.length ? Math.min(...actives.map(pw => Number(pw.cd || 0))) : 0;
        const label = (!readyAny && minCd > 0.1) ? `[R] 神通 ${Math.ceil(minCd)}s` : '[R] 境界神通';
        if (rpBtn.textContent !== label) rpBtn.textContent = label;
        rpBtn.style.borderColor = readyAny ? 'rgba(226,180,88,0.55)' : 'rgba(255,255,255,0.12)';
        rpBtn.style.color = readyAny ? '#e2b458' : '#9aa6b8';
        const names = (RealmPowers.getUnlockedRealmPowers?.(g) || []).map(pw => pw.name).join(' · ');
        rpBtn.title = `按 [R] 朝鼠标方向施放境界神通（已解锁：${names || '裂岩剑气'}）`;
      }

      let sfBtn = vitalDock.querySelector('[data-action="sword-flight"]');
      if (!sfBtn) {
        sfBtn = document.createElement('button');
        sfBtn.type = 'button';
        sfBtn.id = 'btnSwordFlightQuick';
        sfBtn.dataset.action = 'sword-flight';
        sfBtn.className = 'vbars-realm-pill hidden';
        sfBtn.style.cssText = 'background:rgba(20,24,32,0.92);border:1px solid rgba(78,205,196,0.45);color:#7fe3da;border-radius:5px;padding:3px 8px;font-size:11px;font-weight:600;white-space:nowrap;cursor:pointer;';
        sfBtn.addEventListener('click', () => g.toggleSwordFlight?.());
        const frame = vitalDock.querySelector('.vbars-frame');
        if (frame) vitalDock.insertBefore(sfBtn, frame);
        else vitalDock.appendChild(sfBtn);
      }
      const showSf = Boolean(g.running && safeRealmIdx >= 4);
      sfBtn.classList.toggle('hidden', !showSf);
      if (showSf) {
        const flying = !!p.swordFlight;
        const sfLabel = flying ? '[V] 御剑中 · 收剑' : '[V] 御剑凌波';
        if (sfBtn.textContent !== sfLabel) sfBtn.textContent = sfLabel;
        sfBtn.style.background = flying ? 'rgba(28,58,64,0.94)' : 'rgba(20,24,32,0.92)';
        sfBtn.style.borderColor = flying ? 'rgba(94,234,212,0.75)' : 'rgba(78,205,196,0.38)';
        sfBtn.style.color = flying ? '#99f6e4' : '#7fe3da';
        sfBtn.title = flying
          ? '御剑凌波中（踏剑越水 · 4灵气/秒），按 [V] 收剑落地'
          : '金丹大道：按 [V] 踏飞剑凌波越水提速（灵市改为 [Shift+V]）';
      }
    }

    // 3. 左上角：极简折叠目标羊皮条 + 攻城/矿洞/血月/状态微条
    this._renderQuestBox();

    const siegeRib = document.getElementById('siegeRibbon');
    if (siegeRib) {
      if (g.activeLayer === 'siege') {
        siegeRib.classList.remove('hidden');
        const rem = g.enemies.siege.filter(e => e.hp > 0).length;
        let barracks = 0;
        const sw = g.worlds.siege;
        if (sw?.tiles) {
          for (const row of sw.tiles) {
            for (const t of row) {
              if (t.building?.hostile && t.building.id === 'enemy_barracks') barracks++;
            }
          }
        }
        const stEl = document.getElementById('siegeStatusText');
        if (stEl) {
          stEl.innerHTML = `${this._uiIco('order_charge', 12)} <b>【${this._esc(sw?.settlement?.name || '敌塞')}】</b>守军 ${rem}${barracks > 0 ? ` · 敌营 ${barracks}` : ''}`;
        }
        document.getElementById('btnSiegeTactics')?.classList.toggle('active', g.controlMode === 'colony');
      } else {
        siegeRib.classList.add('hidden');
      }
    }

    this._renderMilestone();
    if (g.activeLayer === 'cavern') {
      const aim = cavernFoldTarget(g);
      const coords = document.getElementById('cavernCoords');
      const fold = document.getElementById('btnFoldCavern');
      const target = aim?.landing || aim;
      const label = aim ? `地宫 ${aim.x},${aim.y} → 地表 ${target.tx},${target.ty}` +
        (aim.unknown ? ' 附近' : !aim.landing ? ' 受阻' : (target.tx !== aim.tx || target.ty !== aim.ty) ? ' 避障' : '') : '地脉未定，请循原路返回';
      if (coords && coords.textContent !== label) coords.textContent = label;
      if (fold) fold.disabled = !aim?.unknown && !aim?.landing;
    }
    document.getElementById('cavernRibbon')?.classList.toggle('hidden', g.activeLayer !== 'cavern');

    const bmEl = document.getElementById('bloodMoonAlert');
    if (bmEl) {
      const bmw = g.bloodMoonWave;
      const lblEl = document.getElementById('bloodMoonLabel');
      const cdEl = document.getElementById('bloodMoonCountdown');
      if (bmw?.active) {
        bmEl.classList.remove('hidden');
        if (bmw.phase === 'prep') {
          if (lblEl) lblEl.innerHTML = `${this._uiIco('moon', 12)} <b>血月第 ${bmw.wave || 1}/${bmw.totalWaves || 3} 波</b>`;
          if (cdEl) cdEl.textContent = `${bmw.dirName || '四方'}来袭 · ${Math.max(0, Math.ceil(bmw.prepTimer || 0))}s`;
        } else {
          if (lblEl) lblEl.innerHTML = `${this._uiIco('order_charge', 12)} <b>血月第 ${bmw.wave || 1}/${bmw.totalWaves || 3} 波激战</b>`;
          if (cdEl) cdEl.textContent = `余 ${bmw.remaining || 0} · 六时退潮`;
        }
      } else if (g.bloodMoonWarning > 0 || g.isBloodMoon) {
        bmEl.classList.remove('hidden');
        if (lblEl) lblEl.innerHTML = `${this._uiIco('moon', 12)} <b>血月将至</b>`;
        if (cdEl) cdEl.textContent = g.isBloodMoon ? '魔潮袭城！' : `${Math.ceil(g.bloodMoonWarning)}秒`;
      } else {
        bmEl.classList.add('hidden');
      }
    }

    // 右上角超轻量快捷条（天工超频 / 程序化秘境，严格随阶段里程碑显现）
    this._checkUiMilestoneUnlocks();
    const qaStrip = document.getElementById('quickActionStrip');
    const ocBtn = document.getElementById('btnQuickOverclock');
    const rlBtn = document.getElementById('btnQuickRealm');
    if (qaStrip && ocBtn && rlBtn) {
      const showOc = this.isUiEntryVisible('quick:overclock');
      const showRealm = this.isUiEntryVisible('quick:realm');
      ocBtn.classList.toggle('hidden', !showOc);
      if (showOc) {
        const ocActive = (g.overclockTimer || 0) > 0;
        const ocCd = !ocActive && (g.overclockCooldown || 0) > 0;
        ocBtn.classList.toggle('active', ocActive);
        ocBtn.classList.toggle('on-cd', ocCd);
        const ocTxt = ocActive
          ? `超频 ${Math.ceil(g.overclockTimer)}s`
          : ocCd ? `冷却 ${Math.ceil(g.overclockCooldown)}s` : '超频 [C]';
        if (ocBtn.dataset.ocSig !== ocTxt) {
          ocBtn.dataset.ocSig = ocTxt;
          ocBtn.innerHTML = `${this._uiIco('power', 12)}<span>${ocTxt}</span>`;
        }
      }
      rlBtn.classList.toggle('hidden', !showRealm);
      qaStrip.classList.toggle('hidden', !showOc && !showRealm);
    }

    const tags = [];
    if (g.ngPlus?.active) tags.push(`<span class="effect-tag buff">${this._uiIco('star_gold', 11)} ${this._esc(g.ngPlus.title || `第${g.ngPlus.cycle}世`)}</span>`);
    if (p.seatedAtPalace) tags.push(`<span class="effect-tag buff">${this._uiIco('home', 11)} 宗主宝座</span>`);
    if ((g.overclockTimer || 0) > 0) tags.push(`<span class="effect-tag buff">${this._uiIco('power', 11)} 天工超频 ${Math.ceil(g.overclockTimer)}s</span>`);
    if (p.stealth) tags.push(`<span class="effect-tag stealth">${this._uiIco('fog', 11)} 潜行</span>`);
    if (p.warmByFire || p.nearCampfire) tags.push(`<span class="effect-tag warm">${this._uiIco('sun', 11)} 暖意</span>`);
    if ((p.shield || 0) > 0) tags.push(`<span class="effect-tag buff">${this._uiIco('shield', 11)} 盾${Math.ceil(p.shield)}</span>`);
    if ((p.speedBuffTimer || 0) > 0) tags.push(`<span class="effect-tag buff">${this._uiIco('play_2x', 11)} 加速</span>`);
    if (Array.isArray(p.pastoralBuffs) && p.pastoralBuffs.length > 0) {
      const nowSim = Number.isFinite(g.farm?.ticks)
        ? g.farm.ticks * 0.5 + (g.farm.accumulator ?? 0)
        : (g.elapsed ?? (((g.day ?? 1) - 1) * 24 + (g.timeOfDay ?? 0)) * 4);
      for (const pb of p.pastoralBuffs) {
        if (!pb || !(pb.expiresAt > nowSim)) continue;
        const rem = Math.max(1, Math.ceil(pb.expiresAt - nowSim));
        tags.push(`<span class="effect-tag buff">${this._uiIco('food', 11)} ${this._esc(pb.name || '仙膳')} ${rem}s</span>`);
      }
    }
    if (p.bleeding > 0) tags.push(`<span class="effect-tag">${this._uiIco('hp', 11)} 流血</span>`);
    if (p.infected > 0) tags.push(`<span class="effect-tag">${this._uiIco('warning', 11)} 尸毒</span>`);
    if (Array.isArray(g.anatomy?.conditions)) {
      for (const c of g.anatomy.conditions) {
        if (!c || (c.id === 'bleeding' && p.bleeding > 0) || (c.id === 'infection' && p.infected > 0)) continue;
        const cdef = Anatomy.CONDITION_DEFS?.[c.id];
        if (cdef) tags.push(`<span class="effect-tag">${this._uiIco('warning', 11)} ${this._esc(cdef.name)}</span>`);
      }
    }
    if ((g.anatomy?.heat || 0) >= 80) tags.push(`<span class="effect-tag">${this._uiIco('warning', 11)} 义体过热 ${Math.round(g.anatomy.heat)}%</span>`);
    const activeBionics = Array.isArray(g.anatomy?.implants) ? g.anatomy.implants.filter(i => i?.active).length : 0;
    if (activeBionics > 0) tags.push(`<span class="effect-tag buff">${this._uiIco('armor', 11)} 义体×${activeBionics}</span>`);
    if (p.inDarkness) tags.push(`<span class="effect-tag">${this._uiIco('moon', 11)} 暗影</span>`);
    if (g.hasWonderTaiji) tags.push(`<span class="effect-tag buff">${this._uiIco('formation', 11)} 太极聚灵</span>`);

    // Boss血条避让 + 四季仙侠佳节条 + 来访行商车队条
    let bosses = 0;
    for (const e of g.getCurrentEnemies()) {
      if (Entities.showsBossBar(g, e) && ++bosses === 2) break;
    }
    const hasBoss = bosses > 0;
    const toasts = document.getElementById('toastContainer');
    toasts?.classList.toggle('boss-active', hasBoss);
    toasts?.classList.toggle('boss-pair', bosses > 1);

    const activeFest = (typeof Strategy.getActiveFestival === 'function' ? Strategy.getActiveFestival(g) : null) || g.festivalActive;
    const showFestBanner = !!(activeFest && g.activeLayer === 'surface' && !hasBoss && !this.currentModal && !g.activeEvent && !g.npcDialogueOpen && !g.spaceBattle?.active && !this.hotkeyOverlayOpen);
    const festEl = document.getElementById('festivalBanner');
    if (festEl) {
      festEl.classList.toggle('hidden', !showFestBanner);
      if (showFestBanner) {
        const festIconEl = festEl.querySelector('.fest-lantern');
        if (festIconEl && !festIconEl.querySelector('svg')) festIconEl.innerHTML = this._uiIco('clock', 14);
        const festTxt = document.getElementById('festivalBannerText');
        if (festTxt) {
          festTxt.textContent = activeFest.claimed
            ? `${activeFest.name}庆典中 · 1.5×吉运（点击放灯祈福）`
            : `今日佳节 · ${activeFest.name}（点击许愿赐福 · 1.5×吉运）`;
        }
      }
    }

    const activeCaravan = typeof Strategy.getVisitingCaravan === 'function'
      ? Strategy.getVisitingCaravan(g)
      : (g.visitingCaravan?.active ? g.visitingCaravan : null);
    const showCaravanBanner = !!(activeCaravan && g.activeLayer === 'surface' && !hasBoss && !this.currentModal && !g.activeEvent && !g.npcDialogueOpen && !g.spaceBattle?.active && !this.hotkeyOverlayOpen);
    const carEl = document.getElementById('caravanBanner');
    if (carEl) {
      carEl.classList.toggle('hidden', !showCaravanBanner);
      if (showCaravanBanner) {
        const carTxt = document.getElementById('caravanBannerText');
        if (carTxt) {
          const remOffers = (activeCaravan.offers || []).filter(o => !o.bought && (o.stock ?? 1) > 0).length;
          carTxt.textContent = `${activeCaravan.name || '行商车队'}造访宗门（停至 ${activeCaravan.departHour || 22}:00 · 余 ${remOffers} 珍宝）`;
        }
      }
    }
    if (activeFest || g.festivalBuff) {
      tags.push(`<span class="effect-tag buff">${this._uiIco('star_gold', 11)} 佳节1.5×</span>`);
    }
    const effRow = document.getElementById('statusEffectsRow');
    if (effRow) effRow.innerHTML = tags.join('');

    // 诸天遗物三选一仪式自动触发（非弹窗/非对话/非太空战时优雅弹出）
    if (
      g.cosmos?.pendingRelicChoices?.length > 0
      && !this.currentModal && !g.activeEvent && !g.npcDialogueOpen
      && !g.spaceBattle?.active && !this._relicModalOpen
    ) {
      this.showCosmicRelicModal();
    }

    // 卷轴入口脉冲提醒（当新分页刚解锁时闪烁金边）
    const hasNewTab = this._justUnlocked.size > 0;
    document.getElementById('btnOpenScroll')?.classList.toggle('just-unlocked', hasNewTab);

    // 4. 浮动交互提示 + 联机状态钮 + v3.0 条件战况/驾驶/移山敕令条 + 建造/统筹/攻城微条
    const coopBtn = document.getElementById('btnCoopHud');
    const mpSt = Multiplayer.getMultiplayerStatus?.(g);
    if (coopBtn) {
      const mpActive = Boolean(mpSt?.connected || mpSt?.connecting || mpSt?.reconnecting);
      coopBtn.classList.toggle('hidden', !this._uiFullMode && !mpActive);
      if (mpSt?.connected) {
        coopBtn.classList.add('online');
        coopBtn.textContent = `在线 ${mpSt.playerCount}人`;
        coopBtn.title = `联机房【${mpSt.roomCode}】(${mpSt.playerCount}/${mpSt.maxPlayers}人 · 延迟${mpSt.rttMs || 0}ms) · Enter快捷聊天`;
      } else if (mpSt?.connecting || mpSt?.reconnecting) {
        coopBtn.classList.remove('online');
        coopBtn.textContent = '连房中';
        coopBtn.title = `正在连接房间【${mpSt.roomCode}】...`;
      } else {
        coopBtn.classList.remove('online');
        coopBtn.textContent = '联机';
        coopBtn.title = '多人实时联机共修（一键创建房间 / 复制链接邀友开黑）';
        if (this.coopChatOpen) this.toggleCoopChatBar(false);
      }
    }
    this._updateCoopInviteBanner(mpSt);
    this._updateV30HudStrips();
    this._updateV32Hud();
    this.renderPendingLetters();
    this._updateInteractionPrompt();
    const hint = document.getElementById('contextHintBar');
    if (hint) {
      if (g.activeEdictSelection) {
        const edDef = OrbitalDescent.TERRAFORMING_EDICTS?.[g.activeEdictSelection];
        hint.textContent = `天基敕令【${edDef?.name || g.activeEdictSelection}】· 左键点击目标地块施放（半径 ${edDef?.radius || 3} 格）· 右键/Esc 取消`;
        hint.classList.remove('hidden');
      } else if (g.activeMegaSelection) {
        const mDef = Megastructures.MEGASTRUCTURE_DEFS?.[g.activeMegaSelection];
        hint.textContent = `巨构奠基【${mDef?.name || g.activeMegaSelection} (${mDef?.width || 3}×${mDef?.height || 3})】· 左键空地铺设 · 右键/Esc 取消`;
        hint.classList.remove('hidden');
      } else if (typeof g.buildSelection === 'string' && g.buildSelection.startsWith('__stamp__:')) {
        const stId = g.buildSelection.slice('__stamp__:'.length);
        const st = Factory.FACTORY_STAMPS?.[stId];
        hint.textContent = `产线模组：${st?.name || '产线模组'}（${st?.width || 5}×${st?.height || 2}） · 左键落地 · 右键取消`;
        hint.classList.remove('hidden');
      } else if (g.activeZoneTool) {
        const zLbl = g.activeZoneTool === 'clear'
          ? '清除区域'
          : (ColonyZones.ZONE_DEFS?.[g.activeZoneTool]?.name || g.activeZoneTool);
        hint.textContent = `划区规划【${zLbl}】· 左键拖拽框选地块落区 · 右键/Esc 退出划区`;
        hint.classList.remove('hidden');
      } else if (g.buildSelection) {
        const bDef = BUILDINGS[g.buildSelection];
        const dirs = ['北', '东', '南', '西'];
        const rotLbl = this._getKeybindLabel?.('rotateBuild', 'T') || 'T';
        const willBp = g.controlMode === 'colony' && g.disciples.some(d => d.hp > 0 && d.role === 'worker') && g.buildSelection !== 'belt' && g.buildSelection !== '__demolish__';
        hint.textContent = `${willBp ? '蓝图规划' : '营造'}：${bDef?.name || '拆除'} · 左键放置 · ${rotLbl} 旋转(${dirs[g.buildDir]}) · 右键取消`;
        hint.classList.remove('hidden');
      } else if (g.controlMode === 'colony' && g.activeLayer === 'siege') {
        hint.textContent = '攻城战术：左键框选将士 · 右键行军或集火敌方城防 · Tab 切回亲身';
        hint.classList.remove('hidden');
      } else if (g.controlMode === 'colony') {
        hint.textContent = '统筹视图：WASD 漫游 · 左键框选右键调遣 · 按 [Z] 拖拽划区 · F/Tab 返回亲身';
        hint.classList.remove('hidden');
      } else {
        hint.classList.add('hidden');
      }
    }

    this._syncEntryControlsGuide();
    this._syncZoneToolbar();
    this.renderHotbar();
    try { this.game.colonyHud?.update?.(performance.now()); } catch (_) {}
    try { this.game.tacticalBar?.update?.(this.game); } catch (_) {}
  }

  _destroyPlanetGlobe() {
    if (this._planetGlobe) {
      try { this._planetGlobe.destroy(); } catch (_) {}
      this._planetGlobe = null;
    }
  }

  _syncZoneToolbar() {
    if (typeof document === 'undefined' || !document.body) return;
    const g = this.game;
    const shouldShow = Boolean(
      g.running &&
      g.activeLayer === 'surface' &&
      !this.currentModal &&
      !g.npcDialogueOpen &&
      !this.colonyHud?.state?.architectOpen &&
      !this.colonyHud?.state?.selectedEntity &&
      (g.controlMode === 'colony' || g.activeZoneTool || g.buildSelection)
    );
    if (!shouldShow) {
      if (this._zoneToolbarEl) this._zoneToolbarEl.style.display = 'none';
      return;
    }
    if (!this._zoneToolbarEl) {
      const bar = document.createElement('div');
      bar.className = 'zone-toolbar';
      bar.dataset.lsZoneToolbar = '1';
      bar.style.cssText = 'position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:48;box-shadow:0 6px 22px rgba(0,0,0,0.48);';
      document.body.appendChild(bar);
      this._zoneToolbarEl = bar;
    }
    this._zoneToolbarEl.style.display = 'flex';
    const zoneCount = Array.isArray(g.colony?.zones) ? g.colony.zones.length : 0;
    const sig = `${g.activeZoneTool || ''}|${g.activeZoneCropId || 'rice'}|${zoneCount}`;
    if (sig === this._lastZoneToolbarSig) return;
    this._lastZoneToolbarSig = sig;

    const bar = this._zoneToolbarEl;
    bar.innerHTML = '';
    const title = document.createElement('span');
    title.style.cssText = 'font-size:11px;font-weight:700;color:#d4a652;margin-right:2px;white-space:nowrap;display:inline-flex;align-items:center;gap:4px;';
    title.innerHTML = `${this._uiIco('build', 12)}<span>划区 (${zoneCount})</span>`;
    bar.appendChild(title);

    const btns = [
      ['growing', 'zone_growing', '种植区'],
      ['stockpile', 'zone_stockpile', '储存区'],
      ['home', 'zone_home', '家园区'],
      ['harvest_mine', 'zone_mine', '采伐区'],
      ['clear', 'zone_clear', '清除'],
    ];
    for (const [zk, ik, label] of btns) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `zone-btn ${g.activeZoneTool === zk ? 'active' : ''}`;
      btn.dataset.zone = zk;
      btn.innerHTML = `${this._uiIco(ik, 12)}<span>${label}</span>`;
      btn.addEventListener('click', () => {
        g.setZoneTool(g.activeZoneTool === zk ? null : zk);
      });
      bar.appendChild(btn);
    }

    if (g.activeZoneTool === 'growing') {
      const sel = document.createElement('select');
      sel.className = 'v29-select';
      sel.style.cssText = 'padding:3px 6px;font-size:11.5px;';
      for (const [cid, cdef] of Object.entries(CROPS)) {
        const opt = document.createElement('option');
        opt.value = cid;
        opt.textContent = `作物：${cdef.name}`;
        if ((g.activeZoneCropId || 'rice') === cid) opt.selected = true;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => {
        g.activeZoneCropId = sel.value || 'rice';
        this._lastZoneToolbarSig = '';
        this._syncZoneToolbar();
      });
      bar.appendChild(sel);
    }

    if (g.activeZoneTool) {
      const exitBtn = document.createElement('button');
      exitBtn.type = 'button';
      exitBtn.className = 'zone-btn';
      exitBtn.innerHTML = `${this._uiIco('close', 11)}<span>退出</span>`;
      exitBtn.addEventListener('click', () => g.setZoneTool(null));
      bar.appendChild(exitBtn);
    }
  }

  _resolveDynamicHint(raw) {
    const g = this.game;
    if (!raw || typeof g.getHotbarKeyLabelFor !== 'function') return raw || '';
    const map = [
      [/\[\d\]\s*灵剑/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'weapon')}灵剑`],
      [/\[\d\]\s*矿镐斧?/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'tool' && s.id === 'tool_pick')}矿镐`],
      [/\[\d\]\s*伐木斧/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'tool' && s.id === 'tool_axe')}伐木斧`],
      [/\[\d\]\s*灵锄/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'tool' && s.id === 'tool_hoe')}灵锄`],
      [/\[\d\]\s*灵稻种/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'item' && s.id === 'seed_rice')}灵稻种`],
      [/\[\d\]\s*灵钓竿/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'tool' && s.id === 'tool_fish')}灵钓竿`],
      [/\[\d\]\s*麻醉镖/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'item' && s.id === 'tranq_dart')}麻醉镖`],
      [/\[\d\]\s*传送带/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'build' && s.id === 'belt')}传送带`],
    ];
    let out = String(raw);
    for (const [re, fn] of map) out = out.replace(re, fn);
    return out;
  }

  _renderQuestBox() {
    const g = this.game;
    const titleEl = document.getElementById('hudQuestTitle');
    const skipBtn = document.getElementById('btnSkipTutorial');
    const boxEl = document.getElementById('hudQuestCompact');
    if (!boxEl) return;

    if (!g.tutorialDone) {
      const chIdx = Math.min(TUTORIAL_CHAPTERS.length - 1, g.tutorialStep || 0);
      const ch = TUTORIAL_CHAPTERS[chIdx];
      const prog = g.tutorialProgress || { cur: 0, target: ch?.target || 1 };
      const pct = Math.max(0, Math.min(100, (prog.cur / Math.max(1, prog.target)) * 100));
      if (titleEl) titleEl.textContent = `启蒙 ${chIdx + 1}/${TUTORIAL_CHAPTERS.length}`;
      skipBtn?.classList.remove('hidden');

      let hintText = this._resolveDynamicHint(ch?.hint || '');
      if (chIdx === 0 && prog.cur < 3) {
        const seedK = typeof g.getHotbarKeyLabelFor === 'function'
          ? g.getHotbarKeyLabelFor(s => s.type === 'item' && s.id === 'seed_rice')
          : '[5]';
        hintText = `按 ${seedK} 点东南灵田三格播种，再持灵锄浇水。东侧另有补给箱。`;
      }

      const reliefChk = typeof Strategy.canClaimTutorialReliefKit === 'function'
        ? Strategy.canClaimTutorialReliefKit(g)
        : { canClaim: false };
      const showRelief = !!reliefChk?.canClaim;

      boxEl.innerHTML = `
        <div class="qr-line" title="${this._esc(this._resolveDynamicHint(ch?.hint || ''))}">
          <span class="qr-text">${this._esc(ch?.shortTitle || '启程')}</span>
          <span class="qr-count mono">${prog.cur}/${prog.target}</span>
        </div>
        <div class="qr-hint">${this._esc(hintText)}</div>
        <div class="qr-track"><div class="qr-fill" style="width:${pct}%"></div></div>
        ${showRelief ? `<button id="btnQuestReliefKit" class="btn-relief-kit">${this._uiIco('backpack', 12)} 领器材包</button>` : ''}
      `;
      if (showRelief) {
        boxEl.querySelector('#btnQuestReliefKit')?.addEventListener('click', () => {
          Strategy.claimTutorialReliefKit(g);
          this.updateHud();
        });
      }
    } else {
      skipBtn?.classList.add('hidden');
      const placed = Number(g.stats?.buildingsPlaced || 0);
      if (!this._uiFullMode && (Number(g.day) || 1) <= 2 && placed < 2) {
        const pct = Math.min(100, Math.round((placed / 2) * 100));
        if (titleEl) titleEl.textContent = '初立山门 · 起步';
        boxEl.innerHTML = `
          <div class="qr-line">
            <span class="qr-text">搭建初始营地</span>
            <span class="qr-count mono">${placed}/2</span>
          </div>
          <div class="qr-hint">点右下「营造 [B]」安放篝火与弟子居，或按 [1-5] 切工具伐木种稻。</div>
          <div class="qr-track"><div class="qr-fill" style="width:${pct}%"></div></div>
        `;
        return;
      }
      const ult = getUltimateQuestStatus(g);
      if (ult.victory) {
        if (titleEl) titleEl.textContent = '多元宇宙之主';
        boxEl.innerHTML = `
          <div class="qr-line" title="已加冕多元宇宙之主，进入永恒自由纪元！">
            <span class="qr-text" style="color:var(--gold)">永恒自由纪元</span>
            <span class="qr-count mono">6/6</span>
          </div>
          <div class="qr-track"><div class="qr-fill" style="width:100%"></div></div>
        `;
      } else if (ult.current) {
        const cur = ult.current;
        const pct = Math.max(0, Math.min(100, Math.round((cur.pct || 0) * 100)));
        if (titleEl) titleEl.textContent = `终极大道 ${cur.idx}/${ult.total}`;
        boxEl.innerHTML = `
          <div class="qr-line" title="${this._esc(cur.desc || '')}">
            <span class="qr-text">${this._esc(cur.name)}</span>
            <span class="qr-count mono">${pct}%</span>
          </div>
          <div class="qr-hint">${this._esc(cur.progressText || cur.desc || '')}</div>
          <div class="qr-track"><div class="qr-fill" style="width:${pct}%"></div></div>
        `;
      }
    }
  }

  _setVBar(barId, tubeId, cur, max, tooltip) {
    const pct = Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100));
    const b = document.getElementById(barId);
    const t = document.getElementById(tubeId);
    if (b) b.style.height = `${pct}%`;
    if (t && tooltip) t.title = tooltip;
  }

  // v2.5 交互式技巧垂钓碧玉竖槽 60FPS 驱动（entities.js 坐标系：0 = 底部，1 = 顶部）
  updateFishingMini() {
    const g = this.game;
    const fm = g.fishingMini;
    const widget = document.getElementById('fishingMiniWidget');
    if (!widget) return;
    if (!fm || !fm.active) {
      if (this._fishingMiniVisible || !widget.classList.contains('hidden')) {
        widget.classList.add('hidden');
        this._fishingMiniVisible = false;
        this._lastFishingIconKey = null;
      }
      return;
    }
    if (!this._fishingMiniVisible || widget.classList.contains('hidden')) {
      widget.classList.remove('hidden');
      this._fishingMiniVisible = true;
    }

    const nameEl = document.getElementById('fmFishName');
    const fishTitle = fm.fishName || fm.fishDef?.name || '灵泉锦鲤';
    if (nameEl && nameEl.textContent !== fishTitle) nameEl.textContent = fishTitle;

    const perfEl = document.getElementById('fmPerfectTag');
    if (perfEl) perfEl.classList.toggle('lost', !fm.perfect);

    const barEl = document.getElementById('fmBobberBar');
    if (barEl) {
      const barH = Math.max(0.10, Math.min(0.75, Number.isFinite(fm.barH) ? fm.barH : 0.28));
      const barY = Math.max(0, Math.min(1 - barH, Number.isFinite(fm.barY) ? fm.barY : 0.36));
      barEl.style.top = `${((1 - barY - barH) * 100).toFixed(2)}%`;
      barEl.style.height = `${(barH * 100).toFixed(2)}%`;
      barEl.classList.toggle('catching', !!fm.inZone);
    }

    const fishEl = document.getElementById('fmFishIcon');
    if (fishEl) {
      const fishY = Math.max(0, Math.min(1, Number.isFinite(fm.fishY) ? fm.fishY : 0.5));
      const visTop = Math.max(6, Math.min(94, (1 - fishY) * 100));
      fishEl.style.top = `${visTop.toFixed(2)}%`;
      const iconKey = fm.fishId || 'fish';
      if (this._lastFishingIconKey !== iconKey) {
        this._lastFishingIconKey = iconKey;
        const fallback = '';
        fishEl.innerHTML = this._pxIconHtml(iconKey, fallback, 'px-icon-sm');
      }
    }

    const progEl = document.getElementById('fmProgFill');
    if (progEl) {
      const prog = Math.max(0, Math.min(1, Number.isFinite(fm.progress) ? fm.progress : 0));
      progEl.style.height = `${(prog * 100).toFixed(2)}%`;
      progEl.classList.toggle('perfect', !!fm.perfect);
    }
  }

  _updateInteractionPrompt() {
    const el = document.getElementById('interactionPrompt');
    if (!el) return;
    const g = this.game;
    if (!g.running || g.controlMode !== 'rpg' || this.currentModal || g.activeEvent || g.npcDialogueOpen) {
      el.classList.add('hidden');
      return;
    }
    const near = typeof g.getNearbyInteractables === 'function' ? g.getNearbyInteractables() : { primary: null, beastSkill: null };
    const pills = [];
    if (near.primary) {
      // 隐藏未解锁矿井提示
      if (!(near.primary.kind === 'mine_shaft' && !g.isUnlocked('cavern'))) {
        const cls = near.primary.variant ? `prompt-pill ${near.primary.variant}` : 'prompt-pill';
        pills.push(`<div class="${cls}"><kbd>${near.primary.key}</kbd><span>${this._esc(near.primary.label)}</span></div>`);
      }
    }
    if (near.beastSkill) {
      const bs = near.beastSkill;
      if (bs.ready) {
        pills.push(`<div class="prompt-pill skill"><kbd>Q</kbd><span>${this._esc(bs.beastName)}绝技</span></div>`);
      } else {
        pills.push(`<div class="prompt-pill cd"><kbd>Q</kbd><span>绝技冷却 ${Math.ceil(bs.cd)}s</span></div>`);
      }
    }
    if (pills.length === 0) {
      el.classList.add('hidden');
    } else {
      const html = pills.join('');
      if (el.innerHTML !== html) el.innerHTML = html;
      el.classList.remove('hidden');
    }
  }

  _setBar(barId, valId, cur, max, text) {
    const pct = Math.max(0, Math.min(100, (cur / Math.max(1, max)) * 100));
    const b = document.getElementById(barId);
    const v = document.getElementById(valId);
    if (b) b.style.width = `${pct}%`;
    if (v) v.textContent = text;
  }

  // ===== 四阶段自然递进界面披露引擎（不触碰 strategy.isSystemUnlocked 底层沙盒权限） =====
  _syncUiModeButton() {
    const btn = document.getElementById('btnModalUiMode');
    if (!btn) return;
    const full = !!this._uiFullMode;
    btn.textContent = full ? '全部展开' : '精简递进';
    btn.classList.toggle('is-full', full);
    btn.title = full
      ? '当前为全功能展开模式，点击切回随进程自然递进的精简界面'
      : '当前为精简递进模式（随宗门发展自动显现新页签），点击立即展开全部菜单';
  }

  setUiFullMode(flag, opts = {}) {
    const next = !!flag;
    this._uiFullMode = next;
    try { localStorage.setItem('lingshu_ui_all_menus', next ? '1' : '0'); } catch (_) {}
    this._uiMilestoneCache = { at: -1, flags: null };
    this._syncUiModeButton();
    const g = this.game;
    if (g?.colonyHud) {
      if (g.colonyHud.lastSig) {
        delete g.colonyHud.lastSig.functions;
        delete g.colonyHud.lastSig.grid;
      }
      g.colonyHud.update?.();
    }
    this._renderFolderTabs();
    if (this.currentModal) this.renderModal();
    if (g?.running) this.updateHud();
    if (opts.toast) {
      g?.toast?.(
        next ? '已切换为「全部展开」：所有菜单与高阶页签常驻可见' : '已切换为「精简递进」：界面将随宗门发展阶段自然显现',
        'good'
      );
    }
  }

  _scanUiMilestones(force = false) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!force && this._uiMilestoneCache.flags && now - this._uiMilestoneCache.at < 800) {
      return this._uiMilestoneCache.flags;
    }
    const g = this.game || {};
    const surf = g.worlds?.surface;
    const sx = surf?.spawnX ?? 50;
    const sy = surf?.spawnY ?? 50;
    const sectBldgs = new Set();
    let sectCampOrWorkCount = 0;
    let hasSectDefenseBldg = false;
    let hasSectFactoryBldg = false;
    let hasSectStove = false;
    let hasSectForge = false;
    let hasSectWorkstation = false;
    let hasSectShrine = false;
    let hasSectPrisonBed = false;
    let hasSectRanch = false;

    const DEFENSE_IDS = new Set(['wood_wall', 'stone_wall', 'brick_wall', 'wall', 'watchtower', 'turret', 'arrow_tower', 'spirit_turret', 'trap_spike', 'armory', 'barracks']);
    const STOVE_IDS = new Set(['alchemy_stove', 'alchemy_hall']);
    const FORGE_IDS = new Set(['forge', 'anvil', 'resonance_furnace', 'furnace']);
    const WORKSTATION_IDS = new Set(['workbench', 'forge', 'anvil', 'alchemy_stove', 'alchemy_hall', 'loom', 'kiln', 'carpentry_bench', 'stonecutter', 'assembler', 'furnace', 'resonance_furnace', 'research_desk']);
    const SHRINE_IDS = new Set(['offering_shrine', 'spirit_altar', 'shrine', 'sect_palace']);
    const RANCH_IDS = new Set(['pen_marker', 'ranch_pen', 'animal_pen', 'barn', 'feeding_trough']);

    const bIdx = surf?.buildingIndex;
    if (bIdx && typeof bIdx.values === 'function') {
      for (const tile of bIdx.values()) {
        const b = tile?.building;
        if (!b || b.hostile || b.ancient || b.blueprint) continue;
        const dist = Math.hypot((tile.x ?? sx) - sx, (tile.y ?? sy) - sy);
        if (dist > 18) continue;
        const id = b.id || '';
        if (!id || id === 'tomb_chest') continue;
        sectBldgs.add(id);
        sectCampOrWorkCount++;
        const def = BUILDINGS[id];
        if (DEFENSE_IDS.has(id) || def?.cat === 'defense') hasSectDefenseBldg = true;
        if (def?.cat === 'factory' || id === 'belt' || id === 'drill' || id === 'assembler' || id === 'splitter' || id === 'wind_gen' || id === 'solar_bagua' || id === 'spirit_reactor') {
          hasSectFactoryBldg = true;
        }
        if (STOVE_IDS.has(id)) hasSectStove = true;
        if (FORGE_IDS.has(id)) hasSectForge = true;
        if (WORKSTATION_IDS.has(id)) hasSectWorkstation = true;
        if (SHRINE_IDS.has(id)) hasSectShrine = true;
        if (id === 'prison_bed' || b.isPrisonBed) hasSectPrisonBed = true;
        if (RANCH_IDS.has(id)) hasSectRanch = true;
      }
    }

    const inv = g.inv || {};
    const hasFactoryItemInInv = Boolean(
      (inv.belt || 0) > 0 || (inv.drill || 0) > 0 || (inv.assembler || 0) > 0
      || (inv.wind_gen || 0) > 0 || (inv.battery || 0) > 0 || (inv.spirit_core || 0) > 0
    );
    const px = Number.isFinite(g.player?.x) ? g.player.x : sx * TILE_SIZE;
    const py = Number.isFinite(g.player?.y) ? g.player.y : sy * TILE_SIZE;
    const distFromSpawnTiles = Math.hypot(px / TILE_SIZE - sx, py / TILE_SIZE - sy);
    const hasTieredTool = Boolean(g.toolTiers && Object.values(g.toolTiers).some(v => Number(v) > 0));
    const soldierCount = (g.disciples || []).filter(d => d && !d.dead && (d.hp ?? 1) > 0 && (d.role === 'soldier' || d.drafted)).length;
    const hasTamedBeast = (g.beasts || []).some(b => b && !b.dead && (b.tamed || b.owned || b.isPet));
    const day = Number(g.day) || 1;
    const techCount = Array.isArray(g.unlockedTechs) ? g.unlockedTechs.length : 0;

    const placedCount = Number(g.stats?.buildingsPlaced || 0);
    const cropsPlanted = Number(g.stats?.cropsPlanted || 0);
    const cropsHarvested = Number(g.stats?.cropsHarvested || 0);
    const craftsDone = Number(g.stats?.craftsDone || 0);
    const hasZone = (g.colony?.zones?.length || 0) >= 1;
    const isLegacySect = !surf?.wildernessStart && sectCampOrWorkCount >= 2;

    const stage2 = Boolean(
      (placedCount >= 1 && (cropsPlanted >= 1 || placedCount >= 2))
      || cropsHarvested >= 1
      || craftsDone >= 1
      || techCount >= 1
      || day >= 2
      || isLegacySect
    );
    const hasZoneCue = Boolean(hasZone || stage2);
    const hasTechCue = Boolean(
      sectBldgs.has('research_desk')
      || sectBldgs.has('academy')
      || sectBldgs.has('sect_palace')
      || techCount >= 1
      || (g.player?.cult || 0) >= 60
      || (g.player?.daoPoints || 0) >= 2
      || (g.player?.realm || 0) >= 1
      || day >= 2
    );
    const hasDefenseCue = Boolean(
      stage2 && (
        (g.stats?.kills || 0) >= 1
        || day >= 2
        || g.isBloodMoon
        || (g.bloodMoonWarning || 0) > 0
        || g.hasTech?.('metallurgy')
        || hasSectDefenseBldg
      )
    );
    const hasMarketCue = Boolean(
      day >= 3
      || (inv.credits || 0) >= 900
      || (g.stats?.marketTrades || 0) >= 1
      || g.visitingCaravan?.active
      || sectBldgs.has('market')
      || sectBldgs.has('shipping_bin')
      || sectBldgs.has('caravan_post')
    );
    const hasWorldmapCue = Boolean(
      day >= 3
      || techCount >= 2
      || (g.player?.realm || 0) >= 1
      || (g.stats?.landmarksDiscovered || 0) >= 1
      || distFromSpawnTiles > 26
    );
    const hasFactoryCue = Boolean(
      g.hasTech?.('steam_runes')
      || g.hasTech?.('electric_qi')
      || hasSectFactoryBldg
      || hasFactoryItemInInv
    );

    let buildTier = 0;
    if (techCount >= 3 || (g.player?.realm || 0) >= 2 || day >= 6) buildTier = 3;
    else if (techCount >= 1 || placedCount >= 4 || day >= 3) buildTier = 2;
    else if (placedCount >= 1 || isLegacySect || day >= 2) buildTier = 1;

    const flags = {
      stage2,
      hasZoneCue,
      hasTechCue,
      hasDefenseCue,
      hasMarketCue,
      hasWorldmapCue,
      hasFactoryCue,
      buildTier,
      hasStove: Boolean(hasSectStove || (day >= 2 && cropsHarvested >= 1)),
      hasForge: Boolean(hasSectForge || g.hasTech?.('metallurgy') || hasTieredTool),
      hasWorkstation: hasSectWorkstation,
      hasTechUnlocked: Boolean(techCount >= 1 || sectBldgs.has('sect_palace')),
      hasBundlesCue: Boolean(stage2 && (day >= 2 || (g.offeringBundles?.completedCount || 0) > 0 || hasSectShrine)),
      hasBeastsCue: Boolean(hasTamedBeast || hasSectRanch),
      hasRoomsCue: Boolean((g.stats?.colonySim?.rooms?.length || 0) > 0 || day >= 3),
      hasPrisonersCue: Boolean((g.stats?.colonySim?.prisoners?.length || 0) > 0 || hasSectPrisonBed),
      hasArmyCue: Boolean(soldierCount >= 2 || sectBldgs.has('armory') || sectBldgs.has('barracks') || day >= 3),
      hasStorytellerCue: Boolean(hasMarketCue || day >= 3),
      hasQuickRealm: Boolean((g.player?.realm || 0) >= 1),
      hasQuickOverclock: Boolean((inv.battery || 0) >= 1 || (g.overclockTimer || 0) > 0 || g.hasTech?.('electric_qi')),
    };
    this._uiMilestoneCache = { at: now, flags };
    return flags;
  }

  getBasicBuildTier() {
    const g = this.game;
    if (!g || this._uiFullMode || g._devGodMode || g._devUnlocked || g.devMode === true) return 3;
    return this._scanUiMilestones().buildTier ?? 0;
  }

  _checkUiMilestoneUnlocks() {
    const g = this.game;
    if (!g?.running) return;
    const f = this._scanUiMilestones();
    const cur = {
      stage2: f.stage2,
      tech: f.hasTechCue,
      defense: f.hasDefenseCue,
      market: f.hasMarketCue,
      worldmap: f.hasWorldmapCue,
      factory: f.hasFactoryCue,
    };
    if (!this._seenUiMilestones) {
      this._seenUiMilestones = cur;
      return;
    }
    const prev = this._seenUiMilestones;
    this._seenUiMilestones = cur;
    if (this._uiFullMode || g._devGodMode || g._devUnlocked || g.devMode === true) return;

    const pulseKeys = [];
    let toastMsg = '';
    if (!prev.stage2 && cur.stage2) {
      pulseKeys.push('craft', 'zones', 'arch:farming');
      toastMsg = '营地初成：已解锁【制作】【划区】与【农田灵植】';
    } else if (!prev.tech && cur.tech) {
      pulseKeys.push('tech');
      toastMsg = '悟道启迪：已解锁【演化】修为与科技树';
    } else if (!prev.defense && cur.defense) {
      pulseKeys.push('arch:defense');
      toastMsg = '山门戒备：营造抽屉已显现【防御军工】';
    } else if (!prev.market && cur.market) {
      pulseKeys.push('market');
      toastMsg = '商路初通：已显现【灵市】交易入口';
    } else if (!prev.worldmap && cur.worldmap) {
      pulseKeys.push('worldmap');
      toastMsg = '远游四方：已显现【星图】九州舆图';
    } else if (!prev.factory && cur.factory) {
      pulseKeys.push('logistics', 'arch:factory', 'arch:blueprints');
      toastMsg = '天工初成：已显现【物流】【天工产线】与【蓝图】';
    }
    if (pulseKeys.length > 0) {
      for (const k of pulseKeys) this._justUnlocked.add(k);
      setTimeout(() => {
        for (const k of pulseKeys) this._justUnlocked.delete(k);
        if (g.colonyHud?.lastSig) delete g.colonyHud.lastSig.functions;
      }, 12000);
      if (g.colonyHud?.lastSig) {
        delete g.colonyHud.lastSig.functions;
        g.colonyHud.update?.();
      }
      if (toastMsg) g.toast?.(toastMsg, 'good');
    }
  }

  isUiEntryVisible(key) {
    const g = this.game;
    if (!g) return true;
    if (g._devGodMode || g._devUnlocked || g.devMode === true || this._uiFullMode) return true;
    if (this._manualRevealedUiKeys.has(key)) return true;

    const TOP_KEYS = new Set(['build', 'zones', 'colony', 'craft', 'market', 'tech', 'worldmap', 'logistics']);
    if (!g.tutorialDone && TOP_KEYS.has(key) && typeof g.isUnlocked === 'function' && !g.isUnlocked(key)) {
      return false;
    }

    if (
      key === 'build' || key === 'orders' || key === 'basic'
      || key === 'arch:basic' || key === 'arch:zones' || key === 'arch:orders'
      || key === 'colony' || key === 'inventory' || key === 'profile' || key === 'oracle' || key === 'codex'
    ) {
      return true;
    }

    const f = this._scanUiMilestones();
    switch (key) {
      case 'zones':
        return f.hasZoneCue;
      case 'craft':
      case 'arch:farming':
        return f.stage2;
      case 'tech':
        return f.hasTechCue;
      case 'arch:defense':
        return f.hasDefenseCue;
      case 'market':
        return f.hasMarketCue;
      case 'worldmap':
        return f.hasWorldmapCue;
      case 'logistics':
      case 'arch:factory':
      case 'arch:blueprints':
        return f.hasFactoryCue;
      case 'quick:realm':
        return f.hasQuickRealm;
      case 'quick:overclock':
        return f.hasQuickOverclock;
      case 'tab:craft:alchemy_pot':
        return f.hasStove;
      case 'tab:craft:tools_fusion':
        return f.hasForge;
      case 'tab:craft:work_bills':
        return f.hasWorkstation;
      case 'tab:tech:era':
      case 'tab:tech:policies':
        return f.hasTechUnlocked;
      case 'tab:tech:bundles':
        return f.hasBundlesCue;
      case 'tab:colony:beasts':
        return f.hasBeastsCue;
      case 'tab:colony:rooms':
        return f.hasRoomsCue;
      case 'tab:colony:prisoners':
        return f.hasPrisonersCue;
      case 'tab:colony:army':
        return f.hasArmyCue;
      case 'tab:colony:storyteller':
        return f.hasStorytellerCue;
      default:
        return true;
    }
  }

  // ===== 统一 [E] 宗门百宝卷轴管理器 =====
  _renderFolderTabs() {
    const g = this.game;
    const hideFolderTabs = !g.running
      || this.currentModal === 'saves'
      || this.currentModal === 'coop'
      || this.currentModal === 'pause'
      || this.currentModal === 'quickload';
    document.getElementById('scrollFolderTabs')?.classList.toggle('hidden', hideFolderTabs);
    document.getElementById('btnModalCodex')?.classList.toggle('hidden', !g.running);
    document.getElementById('btnModalUiMode')?.classList.toggle('hidden', !g.running || hideFolderTabs);
    this._syncUiModeButton();
    if (hideFolderTabs) return;
    const daoEarlyOpen = !g.isUnlocked('tech') && (g.tutorialStep >= 1 || (g.player?.cult || 0) >= 25);
    document.querySelectorAll('.folder-tab').forEach(btn => {
      const key = btn.dataset.modal;
      const visible = this.isUiEntryVisible(key) || (key === 'tech' && daoEarlyOpen);
      btn.classList.toggle('tab-locked-hidden', !visible);
      btn.classList.toggle('active', this.currentModal === key);
      btn.classList.toggle('just-unlocked', this._justUnlocked.has(key));
      if (key === 'tech') {
        btn.textContent = daoEarlyOpen ? '修为' : '演化';
      }
    });
  }

  toggleModal(name, tab = null, opts = {}) {
    if (this.game.activeEvent) return;
    if (name === 'build' && this.game.colonyHud && !opts?.forceModal && tab !== 'mega') {
      if (!opts.bypassLock && !this.game.requireUnlocked('build', MODAL_LABELS.build)) {
        return;
      }
      if (this.currentModal) this.closeModal();
      this.game.colonyHud.dispatch({ type: 'TOGGLE_ARCHITECT', category: tab || null });
      return;
    }
    if (this.currentModal === name && (!tab || this.currentTab === tab)) {
      this.closeModal();
    } else {
      this.openModal(name, tab, opts);
    }
  }

  openModal(name, tab = null, opts = {}) {
    if (this.game.activeEvent) return;
    if (this.hotkeyOverlayOpen) this.toggleHotkeyOverlay(false);
    const alwaysFree = name === 'inventory'
      || name === 'profile'
      || name === 'codex'
      || name === 'realm'
      || name === 'caravan'
      || name === 'saves'
      || name === 'coop'
      || name === 'pause'
      || name === 'quickload'
      || opts.bypassLock;
    if (!alwaysFree && !this.game.requireUnlocked(name, MODAL_LABELS[name] || name)) {
      return;
    }
    // v3.5.0 非阻塞营造抽屉路由：严禁弹出全屏模糊弹窗打断模拟与地图操作
    if (name === 'build' && this.game.colonyHud && !opts?.forceModal && tab !== 'mega') {
      if (this.currentModal) this.closeModal();
      this.game._cancelTransientActions?.();
      this.game._cancelQHoldWheel?.();
      this.game._resetSwordCharge?.();
      this.game.colonyHud.dispatch({ type: 'OPEN_ARCHITECT', category: tab || null });
      return;
    }
    this.game._cancelTransientActions?.();
    this.game._cancelQHoldWheel?.();
    this.game._resetSwordCharge?.();
    // 打开中央全屏卷轴时自动收起左下建造抽屉，杜绝双层界面叠压
    this.game.colonyHud?.dispatch?.({ type: 'CLOSE_ARCHITECT' });
    this._manualRevealedUiKeys.add(name);
    this._justUnlocked.delete(name);
    if (tab) this._manualRevealedUiKeys.add(`tab:${name}:${tab}`);
    this.currentModal = name;
    this.currentTab = tab;
    this.selectedBackpackIdx = null;
    this._invSwapSourceIdx = null;
    this._saveCenterConfirm = null;
    this._pauseConfirmTitle = false;
    // 打开卷轴时立即隐藏解锁横幅，绝不遮挡顶部标题栏
    document.getElementById('unlockBanner')?.classList.add('hidden');
    document.getElementById('modalBackdrop')?.classList.remove('hidden');
    document.getElementById('interactionPrompt')?.classList.add('hidden');
    document.getElementById('toastContainer')?.classList.add('modal-active');
    this.renderModal();
  }

  closeModal() {
    if (this._worldMapRaf) {
      cancelAnimationFrame(this._worldMapRaf);
      this._worldMapRaf = null;
    }
    this._destroyPlanetGlobe();
    if (this._coopPollTimer) {
      clearInterval(this._coopPollTimer);
      this._coopPollTimer = null;
    }
    try { Portraits.stopAllShowcasePortraits?.(); } catch (_) {}
    this.currentModal = null;
    this.currentTab = null;
    this.selectedBackpackIdx = null;
    this._invSwapSourceIdx = null;
    this._saveCenterConfirm = null;
    this._pauseConfirmTitle = false;
    this._capturingKeybindAction = null;
    this._lastModalRenderKey = null;
    document.getElementById('modalBackdrop')?.classList.add('hidden');
    document.getElementById('toastContainer')?.classList.remove('modal-active');
  }

  renderModal() {
    if (this._worldMapRaf) {
      cancelAnimationFrame(this._worldMapRaf);
      this._worldMapRaf = null;
    }
    this._destroyPlanetGlobe();
    if (this._coopPollTimer) {
      clearInterval(this._coopPollTimer);
      this._coopPollTimer = null;
    }
    try { Portraits.stopAllShowcasePortraits?.(); } catch (_) {}
    const name = this.currentModal;
    if (!name) return;
    this._renderFolderTabs();
    const titleEl = document.getElementById('modalTitle');
    const tabsEl = document.getElementById('modalTabs');
    const bodyEl = document.getElementById('modalBody');
    const renderKey = `${name}:${this.currentTab || ''}`;
    const shouldResetScroll = renderKey !== this._lastModalRenderKey;
    tabsEl.innerHTML = '';
    bodyEl.innerHTML = '';
    bodyEl.classList.remove('inv2-modal-body');

    if (name === 'inventory') {
      titleEl.textContent = '随身储物袋 · 宗门仓柜';
      const tabs = [
        ['grid', '储物分仓'],
        ['warehouse', '总仓与快装'],
      ];
      this.currentTab = this.currentTab || 'grid';
      this._renderTabs(tabsEl, tabs);
      this._renderInventoryBody(bodyEl, this.currentTab);
    } else if (name === 'build') {
      titleEl.textContent = '宗门营造';
      const tabs = [
        ['factory', '产线'],
        ['survival', '农耕'],
        ['colony', '殿宇'],
        ['defense', '城防'],
        ['wonder', '奇观'],
      ];
      const showMegaTab = !!(
        this.game._devGodMode
        || this.game.isUnlocked('megastructures')
        || (this.game.megastructures?.structures?.length > 0)
        || (this.game.megastructures?.wrecks?.length > 0)
      );
      if (showMegaTab) tabs.push(['mega', '巨构']);
      if (!this.currentTab || !tabs.some(([id]) => id === this.currentTab)) this.currentTab = 'factory';
      this._renderTabs(tabsEl, tabs);
      if (this.currentTab === 'mega') this._renderMegastructuresBody(bodyEl);
      else this._renderBuildBody(bodyEl, this.currentTab);
    } else if (name === 'craft') {
      titleEl.textContent = '锻造与炼丹';
      const tabs = [
        ['recipes', '合成'],
        ['weapons', '武器'],
        ['armors', '护甲'],
        ['bag', '丹药服用'],
      ];
      if (this.isUiEntryVisible('tab:craft:alchemy_pot')) tabs.push(['alchemy_pot', '百味丹鼎']);
      if (this.isUiEntryVisible('tab:craft:tools_fusion')) tabs.push(['tools_fusion', '淬炼熔合']);
      if (this.isUiEntryVisible('tab:craft:work_bills')) tabs.push(['work_bills', '宗门工单']);
      const showAnatomyTab = !!(
        this.game._devGodMode
        || this.game.isUnlocked('anatomy_med')
        || (this.game.anatomy?.conditions?.length > 0)
        || (this.game.anatomy?.implants?.length > 0)
        || (this.game.anatomy?.mutations?.length > 0)
      );
      const showModTab = !!(
        this.game._devGodMode
        || this.game.isUnlocked('scavenge_mod')
        || (this.game.scavengeMod && Object.keys(this.game.scavengeMod.modsByEquip || {}).length > 0)
      );
      if (showAnatomyTab) tabs.push(['anatomy', '义体']);
      if (showModTab) tabs.push(['modding', '改装']);
      if (!this.currentTab || !tabs.some(([id]) => id === this.currentTab)) this.currentTab = 'recipes';
      this._renderTabs(tabsEl, tabs);
      if (this.currentTab === 'anatomy') this._renderAnatomyBody(bodyEl);
      else if (this.currentTab === 'modding') this._renderScavengeModBody(bodyEl);
      else if (this.currentTab === 'alchemy_pot') this._renderAlchemyPotBody(bodyEl);
      else if (this.currentTab === 'tools_fusion') this._renderToolAndRelicFusionBody(bodyEl);
      else if (this.currentTab === 'work_bills') this._renderWorkBillsBody(bodyEl);
      else this._renderCraftBody(bodyEl, this.currentTab);
    } else if (name === 'tech') {
      const fullTech = this.game.isUnlocked('tech');
      titleEl.textContent = fullTech ? '演化树' : '修为大道';
      const tabs = fullTech
        ? [
            ['dao', '修为'],
            ['tree', '科技'],
            ['bestiary', '图鉴'],
            ['achievements', '成就'],
          ]
        : [
            ['dao', '修为'],
            ['bestiary', '图鉴'],
            ['achievements', '成就'],
          ];
      if (fullTech && this.isUiEntryVisible('tab:tech:era')) tabs.splice(2, 0, ['era', '文明']);
      if (fullTech && this.isUiEntryVisible('tab:tech:policies')) tabs.push(['policies', '国策']);
      if (this.isUiEntryVisible('tab:tech:bundles')) tabs.push(['bundles', '万象供奉']);
      if (!this.currentTab || !tabs.some(([id]) => id === this.currentTab)) {
        this.currentTab = fullTech ? 'tree' : 'dao';
      }
      this._renderTabs(tabsEl, tabs);
      if (this.currentTab === 'achievements') renderGraphicalAchievementsHall(this, bodyEl, this.game);
      else if (this.currentTab === 'bestiary') this._renderBestiaryBody(bodyEl);
      else if (this.currentTab === 'bundles') this._renderOfferingBundlesBody(bodyEl);
      else this._renderTechBody(bodyEl, this.currentTab);
    } else if (name === 'colony') {
      titleEl.textContent = '宗门门人总览';
      const tabs = [
        ['disciples', '门人'],
        ['work', '分工统筹'],
        ['schedule', '作息排班'],
      ];
      if (this.isUiEntryVisible('tab:colony:beasts')) tabs.push(['beasts', '灵兽']);
      if (this.isUiEntryVisible('tab:colony:rooms')) tabs.push(['rooms', '房间与室温']);
      if (this.isUiEntryVisible('tab:colony:prisoners')) tabs.push(['prisoners', '监牢劝降']);
      if (this.isUiEntryVisible('tab:colony:army')) tabs.push(['army', '军团']);
      if (this.isUiEntryVisible('tab:colony:storyteller')) tabs.push(['storyteller', '天机与财富']);
      const showVehiclesTab = !!(
        this.game._devGodMode
        || this.game.isUnlocked('ground_vehicle')
        || (this.game.vehicles?.vehicles?.length > 0)
      );
      const showOrbitalTab = !!(
        this.game._devGodMode
        || this.game.isUnlocked('orbital_ship')
        || this.game.vehicles?.orbitalShip?.unlocked
      );
      if (showVehiclesTab) tabs.push(['vehicles', '战车']);
      if (showOrbitalTab) tabs.push(['orbital', '母舰']);
      if (!this.currentTab || !tabs.some(([id]) => id === this.currentTab)) this.currentTab = 'disciples';
      this._renderTabs(tabsEl, tabs);
      if (this.currentTab === 'work') this._renderColonyWorkTab(bodyEl);
      else if (this.currentTab === 'schedule') this._renderColonyScheduleTab(bodyEl);
      else if (this.currentTab === 'rooms') this._renderColonyRoomsTab(bodyEl);
      else if (this.currentTab === 'prisoners') this._renderColonyPrisonersTab(bodyEl);
      else if (this.currentTab === 'storyteller') this._renderColonyStorytellerTab(bodyEl);
      else if (this.currentTab === 'vehicles') this._renderVehicleGarageBody(bodyEl);
      else if (this.currentTab === 'orbital') this._renderOrbitalShipyardBody(bodyEl);
      else this._renderColonyBody(bodyEl, this.currentTab);
    } else if (name === 'town_service') {
      titleEl.textContent = this._activeTownNpc?.townName || '聚落城邦服务';
      this._renderTownServiceBody(bodyEl);
    } else if (name === 'worldmap') {
      titleEl.textContent = '九州星图';
      this._renderWorldMapBody(bodyEl);
    } else if (name === 'realm') {
      titleEl.textContent = '上古秘境';
      this._renderRealmPortalBody(bodyEl);
    } else if (name === 'caravan') {
      titleEl.textContent = '行商车队';
      this._renderCaravanBody(bodyEl);
    } else if (name === 'shipping_bin') {
      titleEl.textContent = '宗门出货箱';
      this._renderShippingBinBody(bodyEl);
    } else if (name === 'profile') {
      titleEl.textContent = '角色 · 个人属性';
      this.currentTab = null;
      this._renderProfileBody(bodyEl);
    } else if (name === 'market') {
      titleEl.textContent = '青云灵市';
      const tabs = [
        ['buy', '采购'],
        ['sell', '出售'],
      ];
      this.currentTab = this.currentTab || 'buy';
      this._renderTabs(tabsEl, tabs);
      this._renderMarketBody(bodyEl, this.currentTab);
    } else if (name === 'oracle') {
      titleEl.textContent = '系统与设置';
      const tabs = [
        ['settings', '系统设置'],
        ['keybinds', '键位设置'],
        ['chat', '天道问策'],
      ];
      this.currentTab = this.currentTab || (this.game.oracle?.config?.enabled ? 'chat' : 'settings');
      this._renderTabs(tabsEl, tabs);
      this._renderOracleBody(bodyEl, this.currentTab);
    } else if (name === 'saves') {
      titleEl.textContent = '存读档中心';
      this._renderSaveCenterBody(bodyEl);
    } else if (name === 'coop') {
      titleEl.textContent = '多人联机';
      this._renderCoopModalBody(bodyEl);
    } else if (name === 'pause') {
      titleEl.textContent = '系统菜单';
      this._renderPauseBody(bodyEl);
    } else if (name === 'quickload') {
      titleEl.textContent = '快速读档';
      this._renderQuickLoadConfirmBody(bodyEl);
    } else if (name === 'codex') {
      titleEl.textContent = '万象录';
      const tabs = [
        ['pillars', '玩法循环'],
        ['controls', '操作说明'],
        ['pastoral', '山海物产图鉴'],
        ['bestiary', '妖魔图鉴'],
        ['chronicle', '传世编年'],
        ['achievements', '宗门成就'],
      ];
      this.currentTab = this.currentTab || 'pillars';
      this._renderTabs(tabsEl, tabs);
      if (this.currentTab === 'achievements') renderGraphicalAchievementsHall(this, bodyEl, this.game);
      else if (this.currentTab === 'bestiary') this._renderBestiaryBody(bodyEl);
      else if (this.currentTab === 'pastoral') this._renderPastoralCodexBody(bodyEl);
      else if (this.currentTab === 'chronicle') this._renderFortressChronicleBody(bodyEl);
      else this._renderCodexBody(bodyEl, this.currentTab);
    }
    // 统一将弹窗内残留的原生 <select> 自动升级为暗色玄铁描金 .ls-select，根除系统白底弹窗
    bodyEl.querySelectorAll('select:not([data-ls-enhanced="1"])').forEach((sel) => {
      this._enhanceSelectWithLsDropdown(sel, { compact: true });
    });
    const finalRenderKey = `${name}:${this.currentTab || ''}`;
    if (shouldResetScroll || finalRenderKey !== this._lastModalRenderKey) {
      bodyEl.scrollTop = 0;
    }
    this._lastModalRenderKey = finalRenderKey;
  }

  _renderTabs(tabsEl, tabs) {
    for (const [id, label] of tabs) {
      const b = document.createElement('button');
      b.className = `tab-btn ${this.currentTab === id ? 'active' : ''}`;
      b.textContent = label;
      b.addEventListener('click', () => {
        this.currentTab = id;
        this.renderModal();
      });
      tabsEl.appendChild(b);
    }
  }

  _costHtml(cost) {
    return Object.entries(cost || {}).map(([k, v]) => {
      const has = Math.floor(this.game.inv[k] || 0);
      const miss = has < v ? 'missing' : '';
      return `<span class="cost-chip ${miss}">${this._pxIconHtml(k, ITEMS[k]?.icon || '', 'px-icon-sm')} ${ITEMS[k]?.name || k} ${has}/${v}</span>`;
    }).join('');
  }

  _getWarehouseStats() {
    const g = this.game;
    const wh = CoreOverhaul.getWarehouseCapacity(g);
    const pocket = CoreOverhaul.getPocketUsage(g);
    return {
      chests: wh.chests,
      collectors: wh.collectors,
      warehouses: wh.warehouses,
      houses: wh.houses,
      capacity: wh.maxUnits,
      totalItems: wh.usedUnits,
      uniqueTypes: wh.uniqueTypes,
      pocket,
      wh,
    };
  }

  _itemDescWithCropMeta(id, def) {
    let text = def.desc || '';
    const purpose = CoreOverhaul.classifyItemPurpose(id);
    if (purpose) {
      text = `【${purpose.label}】${text}`;
    }
    if (def.cat === 'seed' && def.crop && CROPS[def.crop]) {
      const c = CROPS[def.crop];
      const sList = (c.seasons || []).map(s => SEASON_CN[s] || s).join('/');
      const yieldItem = ITEMS[c.yieldItem];
      const sellEst = yieldItem ? getSellPrice(this.game, c.yieldItem) : 0;
      const yPurpose = CoreOverhaul.classifyItemPurpose(c.yieldItem);
      const pTag = yPurpose ? ` · 用途：${yPurpose.label}` : '';
      const meta = `适种：${sList} · 收获 ${c.yieldMin}~${c.yieldMax} 份${yieldItem?.name || c.name}（约 ${sellEst}/份${pTag}）`;
      text = text ? `${text}（${meta}）` : meta;
    }
    return text || '灵域珍藏物资。';
  }

  _getSlotInvCategory(entry) {
    if (!entry) return 'ore_material';
    return typeof getItemCategory === 'function' ? getItemCategory(entry) : 'ore_material';
  }

  _getInvCatMeta(entryOrCat) {
    if (typeof entryOrCat === 'string' && Object.prototype.hasOwnProperty.call(ITEM_CATEGORY_META, entryOrCat)) {
      return ITEM_CATEGORY_META[entryOrCat];
    }
    return typeof getItemCategoryMeta === 'function'
      ? getItemCategoryMeta(entryOrCat)
      : (ITEM_CATEGORY_META.ore_material || { id: 'ore_material', label: '矿石原料', shortTag: '矿/料', color: '#7aa2f7' });
  }

  _catBadgeHtml(entryOrCat) {
    const meta = this._getInvCatMeta(entryOrCat);
    return `<span class="item-cat-badge" style="--cat-color:${meta.color}">${this._esc(meta.label)}</span>`;
  }

  _catStripHtml(entryOrCat) {
    const meta = this._getInvCatMeta(entryOrCat);
    return `<span class="item-cat-strip" style="--cat-color:${meta.color}"></span>`;
  }

  _buildCategoryBar(activeCat, countsByCat, onChange, { showEmpty = false } = {}) {
    const bar = document.createElement('div');
    bar.className = 'panel-cat-bar';
    let total = 0;
    for (const k of ITEM_CATEGORY_ORDER) total += Number(countsByCat?.[k] || 0);

    const makePill = (catId, label, count, color = null) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cat-pill ${activeCat === catId ? 'active' : ''}`;
      btn.dataset.cat = catId;
      if (color) {
        btn.dataset.catColor = color;
        btn.style.setProperty('--cat-color', color);
      }
      btn.innerHTML = `${this._esc(label)}<span class="cat-pill-count">${count}</span>`;
      btn.addEventListener('click', () => onChange(catId));
      return btn;
    };

    bar.appendChild(makePill('all', '全部', total, null));
    for (const catId of ITEM_CATEGORY_ORDER) {
      const cnt = Number(countsByCat?.[catId] || 0);
      if (!showEmpty && cnt <= 0 && activeCat !== catId) continue;
      const meta = ITEM_CATEGORY_META[catId];
      if (!meta) continue;
      bar.appendChild(makePill(catId, meta.label, cnt, meta.color));
    }
    return bar;
  }

  _getWeaponMetrics(weaponId) {
    const w = EQUIPMENT.weapons?.[weaponId];
    if (!w) return null;
    const affInfo = typeof Config.getEquipAffixInfo === 'function' ? Config.getEquipAffixInfo(this.game, weaponId) : null;
    const mult = Number.isFinite(Number(affInfo?.bonusMult))
      ? Number(affInfo.bonusMult)
      : (Number.isFinite(Number(affInfo?.rarityDef?.mult)) ? Number(affInfo.rarityDef.mult) : 1);
    const dmg = Math.round((Number(w.dmg) || 10) * mult);
    const cd = Math.max(0.08, Number(w.cd) || 0.35);
    const dps = Math.round(dmg / cd);
    const range = Math.round(Number(w.range) || 64);
    const typeLabel = w.type === 'ranged' ? '远程枪炮' : w.type === 'magic' ? '法术御剑' : '近战兵器';
    const costParts = [];
    if (w.qiCost > 0) costParts.push(`灵气 ${w.qiCost}`);
    if (w.ammo > 0) costParts.push(`弹药 ${w.ammo}`);
    if (w.batteryCost > 0) costParts.push(`电池 ${w.batteryCost}`);
    return {
      w, dmg, dps, range, cd, typeLabel,
      costLabel: costParts.length ? costParts.join(' · ') : '零消耗',
      affInfo, mult,
    };
  }

  _getInvShortName(entry, info) {
    if (!entry) return '';
    return String(info?.name || ITEMS[entry.id]?.name || entry.id || '');
  }

  _getInvCatLabel(catKey) {
    return this._getInvCatMeta(catKey).label;
  }

  // ===== [E] 极简护眼 8 大类分组双栏背包 + 宗门总仓库 =====
  _renderInventoryBody(bodyEl, tab) {
    return renderGraphicalPocketAndWarehouse(this, bodyEl, tab || 'grid');
  }

  _renderInventoryBodyLegacyUnused(bodyEl, tab) {
    const g = this.game;
    g.syncBackpack?.();
    const wh = this._getWarehouseStats();

    if (tab === 'grid') {
      if (this.invFilter !== 'all' && !ITEM_CATEGORY_ORDER.includes(this.invFilter)) {
        this.invFilter = 'all';
      }

      const wrap = document.createElement('div');
      wrap.className = 'inv2-wrap';

      // 1) 顶部单行工具栏：8大类胶囊筛选（带实时数量角标）+ 搜索 + 整理 + 已存N种 + 窄屏抽屉钮
      const toolbar = document.createElement('div');
      toolbar.className = 'inv2-toolbar';

      const catBarHost = document.createElement('div');
      catBarHost.className = 'inv2-cats';

      const tools = document.createElement('div');
      tools.className = 'inv2-tools';

      const searchInput = document.createElement('input');
      searchInput.type = 'search';
      searchInput.className = 'inv2-search';
      searchInput.placeholder = '搜索名称或用途...';
      searchInput.value = this.invSearch || '';
      searchInput.setAttribute('aria-label', '搜索背包物品');
      searchInput.addEventListener('input', () => {
        this.invSearch = searchInput.value;
        refreshView();
      });

      const sortBtn = document.createElement('button');
      sortBtn.type = 'button';
      sortBtn.className = 'btn-secondary btn-sm inv2-sort-btn';
      sortBtn.textContent = '整理';
      sortBtn.addEventListener('click', () => {
        g.sortBackpackStorage();
        this._invSwapSourceIdx = null;
        this.selectedBackpackIdx = null;
        refreshView();
      });

      const quickStackBtn = document.createElement('button');
      quickStackBtn.type = 'button';
      quickStackBtn.className = 'btn-secondary btn-sm inv2-sort-btn';
      quickStackBtn.title = '一键收入当前层散落地面掉落物并按 8 大类整理行囊';
      quickStackBtn.textContent = '扫掠归仓';
      quickStackBtn.addEventListener('click', () => {
        SandboxFusion.quickStackNearbyLoot(g);
        this._invSwapSourceIdx = null;
        this.selectedBackpackIdx = null;
        refreshView();
      });

      const drawerBtn = document.createElement('button');
      drawerBtn.type = 'button';
      drawerBtn.className = 'inv2-drawer-toggle';
      drawerBtn.textContent = this.invDrawerOpen ? '收起详情' : '查看详情';
      drawerBtn.addEventListener('click', () => {
        this.invDrawerOpen = !this.invDrawerOpen;
        syncDrawerClass();
      });

      const countEl = document.createElement('span');
      countEl.className = 'inv2-count mono';

      tools.append(searchInput, sortBtn, quickStackBtn, drawerBtn, countEl);
      toolbar.append(catBarHost, tools);

      // 1b) v6.0.0 真实行囊负重 / 宗门仓库容量 / 一键归仓 / 升级储物袋 / 工业灵油控制条
      const logisticsBar = document.createElement('div');
      logisticsBar.id = 'invLogisticsBar';
      logisticsBar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;margin:4px 0 6px;background:rgba(16,20,27,0.86);border:1px solid rgba(212,166,82,0.28);border-radius:6px;font-size:11.5px;';
      const renderLogisticsBar = () => {
        const pu = CoreOverhaul.getPocketUsage(g);
        const whc = CoreOverhaul.getWarehouseCapacity(g);
        const stCo = CoreOverhaul.ensureCoreOverhaulState(g);
        const slotPct = Math.min(100, Math.round((pu.usedSlots / Math.max(1, pu.maxSlots)) * 100));
        const unitPct = Math.min(100, Math.round((pu.usedUnits / Math.max(1, pu.maxUnits)) * 100));
        const whPct = Math.min(100, Math.round((whc.usedUnits / Math.max(1, whc.maxUnits)) * 100));
        const pBarCol = pu.isFull ? '#ef4444' : (pu.ratio >= 0.75 ? '#f59e0b' : '#3eb89a');
        const wBarCol = whc.isFull ? '#ef4444' : (whc.ratio >= 0.8 ? '#f59e0b' : '#60a5fa');
        const nextP = pu.nextPouchDef;
        const nextCostTxt = nextP ? Object.entries(nextP.cost || {}).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join(' ') : '';
        const lubSec = Math.round(stCo?.lubricantTimer || 0);
        logisticsBar.innerHTML = `
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:14px;">
            <div>
              <span style="color:#d4a652;font-weight:700;">${this._esc(pu.pouchDef.name)}</span>
              <span style="color:#cbd5e1;margin-left:6px;">格位 <b>${pu.usedSlots}/${pu.maxSlots}</b> · 负重 <b>${pu.usedUnits}/${pu.maxUnits}</b></span>
              <div style="width:150px;height:5px;background:#1f2937;border-radius:3px;overflow:hidden;margin-top:3px;">
                <div style="width:${Math.max(slotPct, unitPct)}%;height:100%;background:${pBarCol};"></div>
              </div>
            </div>
            <div>
              <span style="color:#93c5fd;font-weight:700;">宗门仓储</span>
              <span style="color:#cbd5e1;margin-left:6px;"><b>${whc.usedUnits}/${whc.maxUnits}</b>（箱×${whc.chests} 枢×${whc.collectors} 仓×${whc.warehouses}）</span>
              <div style="width:150px;height:5px;background:#1f2937;border-radius:3px;overflow:hidden;margin-top:3px;">
                <div style="width:${whPct}%;height:100%;background:${wBarCol};"></div>
              </div>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;" class="co-log-actions"></div>
        `;
        const actHost = logisticsBar.querySelector('.co-log-actions');
        const depBtn = document.createElement('button');
        depBtn.type = 'button';
        depBtn.className = 'btn-primary btn-sm';
        depBtn.textContent = '一键归仓';
        depBtn.title = '将随身大宗矿木建材与盈余作物移入宗门储物箱/仓库（保留随身丹药与少量口粮）';
        depBtn.addEventListener('click', () => {
          CoreOverhaul.depositPocketToWarehouse(g);
          renderLogisticsBar();
          refreshView();
        });
        actHost.appendChild(depBtn);

        if (nextP) {
          const upBtn = document.createElement('button');
          upBtn.type = 'button';
          upBtn.className = 'btn-secondary btn-sm';
          upBtn.textContent = `进阶·${nextP.name}`;
          upBtn.title = `扩容至 ${nextP.maxSlots}格/${nextP.maxUnits}负重，耗材：${nextCostTxt}`;
          upBtn.addEventListener('click', () => {
            CoreOverhaul.upgradePouchTier(g);
            renderLogisticsBar();
            refreshView();
          });
          actHost.appendChild(upBtn);
        }

        const lubBtn = document.createElement('button');
        lubBtn.type = 'button';
        lubBtn.className = 'btn-secondary btn-sm';
        lubBtn.textContent = lubSec > 0 ? `机械灵油 +30% (${lubSec}s)` : '提炼机械灵油';
        lubBtn.title = '消耗工业作物/树脂/灵炭提炼机械灵油，全宗门自动化产线速度 +30% 持续 180 秒';
        lubBtn.addEventListener('click', () => {
          CoreOverhaul.refineIndustrialLubricant(g);
          renderLogisticsBar();
          refreshView();
        });
        actHost.appendChild(lubBtn);
      };
      renderLogisticsBar();

      // 2) 上方极简 1–0 快捷栏（仅细底分隔线，支持专用 MIME 拖拽互换）
      const hotbarStrip = document.createElement('div');
      hotbarStrip.className = 'inv2-hotbar-strip';
      const hotbarHead = document.createElement('div');
      hotbarHead.className = 'inv2-strip-head';
      hotbarHead.innerHTML = '<span>快捷栏 1–0</span><span class="inv2-strip-hint">拖拽或双击可与下方行囊互换</span>';
      const hotbarGrid = document.createElement('div');
      hotbarGrid.className = 'inv2-hotbar-grid';
      hotbarStrip.append(hotbarHead, hotbarGrid);

      // 3) 下方双栏主体：左 8 大类分组/筛选 8 列网格 + 右固定 268px 常驻详情栏（窄屏 <960px 自动收折抽屉）
      const mainRow = document.createElement('div');
      mainRow.className = 'inv2-main';
      const gridPane = document.createElement('div');
      gridPane.className = 'inv2-grid-pane';

      const inspPane = document.createElement('aside');
      inspPane.className = 'inv2-inspector';
      mainRow.append(gridPane, inspPane);

      wrap.append(toolbar, logisticsBar, hotbarStrip, mainRow);
      bodyEl.appendChild(wrap);

      const syncDrawerClass = () => {
        const hasSel = this.selectedBackpackIdx !== null && Boolean((g.backpackSlots || [])[this.selectedBackpackIdx]);
        drawerBtn.textContent = this.invDrawerOpen ? '收起详情' : '查看详情';
        const miniBtn = inspPane.querySelector('.inv2-drawer-bar .inv2-drawer-toggle');
        if (miniBtn) miniBtn.textContent = this.invDrawerOpen ? '收起' : '展开';
        inspPane.classList.toggle('drawer-open', !!this.invDrawerOpen && hasSel);
        inspPane.classList.toggle('drawer-collapsed', !this.invDrawerOpen && hasSel);
      };

      const moveSlotToHotbar = (fromIdx) => {
        const slots = g.backpackSlots || [];
        if (!Number.isSafeInteger(fromIdx) || fromIdx < 0 || fromIdx >= slots.length || !slots[fromIdx]) return;
        let target = -1;
        for (let i = 0; i < 10; i++) {
          if (!slots[i]) { target = i; break; }
        }
        if (target < 0) {
          target = (g.activeHotbar >= 0 && g.activeHotbar < 10) ? g.activeHotbar : 9;
        }
        g.swapBackpackSlots(fromIdx, target);
        this.selectedBackpackIdx = target;
        this._invSwapSourceIdx = null;
        g.audio?.play?.('click');
        refreshView();
      };

      const makeSlotEl = (idx, isHotbarRow) => {
        const bp = g.backpackSlots || [];
        const entry = bp[idx] || null;
        const info = entry ? g.getSlotDisplayInfo(entry) : null;
        const isSelected = this.selectedBackpackIdx === idx;
        const isSwapSrc = this._invSwapSourceIdx === idx;
        const isHeld = isHotbarRow && g.activeHotbar === idx;
        const keyTxt = isHotbarRow ? (idx === 9 ? '0' : String(idx + 1)) : '';
        const shortLbl = entry ? this._getInvShortName(entry, info) : '';
        const catMeta = entry ? this._getInvCatMeta(entry) : null;

        const el = document.createElement('div');
        el.className = `inv2-slot ${isHotbarRow ? 'is-hotbar' : ''} ${!entry ? 'empty' : ''} ${isSelected ? 'selected' : ''} ${isSwapSrc ? 'swap-src' : ''} ${isHeld ? 'held' : ''}`;
        el.dataset.slotIdx = String(idx);
        if (catMeta) el.dataset.cat = catMeta.id;
        el.draggable = !!entry;
        el.tabIndex = entry ? 0 : -1;
        el.title = entry
          ? `[${catMeta.label}] ${info?.name || entry.id}${info?.count != null ? ` ×${info.count}` : ''}`
          : (isHotbarRow ? `快捷栏 ${keyTxt}` : '空行囊格');

        if (entry && info) {
          const iconClass = isHotbarRow ? 'px-icon-hotbar' : 'px-icon-inv';
          el.innerHTML = `
            ${keyTxt ? `<span class="inv2-key">${keyTxt}</span>` : ''}
            ${info.count != null ? `<span class="inv2-qty mono">${info.count}</span>` : ''}
            ${this._pxIconHtml(info.iconKey, info.icon, iconClass)}
            <span class="inv2-name">${this._esc(shortLbl)}</span>
            ${this._catStripHtml(catMeta.id)}
          `;
        } else if (keyTxt) {
          el.innerHTML = `<span class="inv2-key">${keyTxt}</span>`;
        }

        // #35 专用 MIME 拖拽 + 严检安全整数索引
        el.addEventListener('dragstart', (e) => {
          if (!entry) { e.preventDefault(); return; }
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData(SLOT_DRAG_MIME, String(idx));
          el.classList.add('dragging');
        });
        el.addEventListener('dragend', () => el.classList.remove('dragging'));
        el.addEventListener('dragover', (e) => {
          if (e.dataTransfer?.types && !Array.from(e.dataTransfer.types).includes(SLOT_DRAG_MIME)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          el.classList.add('drag-over');
        });
        el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
        el.addEventListener('drop', (e) => {
          const raw = e.dataTransfer?.getData(SLOT_DRAG_MIME);
          el.classList.remove('drag-over');
          if (!raw || !/^\d+$/.test(raw)) return;
          e.preventDefault();
          const from = Number(raw);
          const curBp = g.backpackSlots || [];
          // #35 严禁空源或越界索引触发交换，仅在 swapBackpackSlots 真正成功后更新详情选中项
          if (Number.isSafeInteger(from) && from >= 0 && from < curBp.length && curBp[from] && from !== idx) {
            if (g.swapBackpackSlots(from, idx)) {
              this.selectedBackpackIdx = idx;
              this._invSwapSourceIdx = null;
              g.audio?.play?.('click');
              refreshView();
            }
          }
        });

        el.addEventListener('click', () => {
          if (this._invSwapSourceIdx !== null) {
            const curBp = g.backpackSlots || [];
            const src = this._invSwapSourceIdx;
            if (Number.isSafeInteger(src) && src >= 0 && src < curBp.length && curBp[src] && src !== idx) {
              if (g.swapBackpackSlots(src, idx)) {
                this.selectedBackpackIdx = idx;
              }
            }
            this._invSwapSourceIdx = null;
            g.audio?.play?.('click');
            refreshView();
            return;
          }
          if (!entry) return;
          this.selectedBackpackIdx = idx;
          if (typeof window !== 'undefined' && window.innerWidth <= 960) {
            this.invDrawerOpen = true;
          }
          g.audio?.play?.('click');
          refreshView();
        });

        if (!isHotbarRow && entry) {
          el.addEventListener('dblclick', () => moveSlotToHotbar(idx));
        }

        return el;
      };

      const renderInspector = (bp, visibleIdxSet, fallbackIdx) => {
        inspPane.innerHTML = '';
        // #33 严防隐藏项残留操作：当前选中格若不在当前筛选/搜索可见集合内，立即切至首个可见项或清空
        let inspIdx = this.selectedBackpackIdx;
        if (inspIdx === null || !bp[inspIdx] || !visibleIdxSet.has(inspIdx)) {
          inspIdx = (fallbackIdx !== null && bp[fallbackIdx] && visibleIdxSet.has(fallbackIdx)) ? fallbackIdx : null;
          this.selectedBackpackIdx = inspIdx;
        }
        const slot = (inspIdx !== null && inspIdx >= 0) ? bp[inspIdx] : null;
        if (!slot) {
          inspPane.innerHTML = '<div class="inv2-insp-empty">当前筛选下无可选物品</div>';
          syncDrawerClass();
          return;
        }

        const info = g.getSlotDisplayInfo(slot);
        const def = slot.type === 'item' ? ITEMS[slot.id] : null;
        const wMetrics = slot.type === 'weapon' ? this._getWeaponMetrics(slot.id) : null;
        const sellP = def ? getSellPrice(g, slot.id) : 0;
        const catMeta = this._getInvCatMeta(slot);
        const descText = def ? this._itemDescWithCropMeta(slot.id, def) : (wMetrics?.w?.desc || info?.desc || '随身携带物品。');

        // 窄屏抽屉顶部收展条（桌面端仅隐藏 toggle 按钮）
        const drawerBar = document.createElement('div');
        drawerBar.className = 'inv2-drawer-bar';
        drawerBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;';
        drawerBar.innerHTML = `${this._catBadgeHtml(catMeta.id)}`;
        const miniToggle = document.createElement('button');
        miniToggle.type = 'button';
        miniToggle.className = 'inv2-drawer-toggle';
        miniToggle.style.cssText = 'height:22px;padding:0 8px;font-size:11px;';
        miniToggle.textContent = this.invDrawerOpen ? '收起' : '展开';
        miniToggle.addEventListener('click', () => {
          this.invDrawerOpen = !this.invDrawerOpen;
          miniToggle.textContent = this.invDrawerOpen ? '收起' : '展开';
          syncDrawerClass();
        });
        drawerBar.appendChild(miniToggle);
        inspPane.appendChild(drawerBar);

        const head = document.createElement('div');
        head.className = 'inv2-insp-head';
        head.innerHTML = `
          <div class="inv2-insp-icon">${this._pxIconHtml(info?.iconKey || slot.id, info?.icon || '', 'px-icon-lg')}</div>
          <div class="inv2-insp-titles">
            <div class="inv2-insp-title">${this._esc(info?.name || slot.id)}</div>
            <div class="inv2-insp-meta">${info?.count != null ? `持有 ${info.count}` : (slot.type === 'weapon' && g.player.weapon === slot.id ? '当前已装备' : '随身装备')}</div>
          </div>
        `;
        inspPane.appendChild(head);

        // 手感 #5 武器精确数值（读取 wDef.type、DPS、射程、消耗 + 与当前装备的绿/红差值）
        const statChips = [];
        if (wMetrics) {
          statChips.push({ text: wMetrics.typeLabel });
          statChips.push({ text: `攻击 ${wMetrics.dmg}` });
          statChips.push({ text: `DPS ${wMetrics.dps}` });
          statChips.push({ text: `射程 ${wMetrics.range}` });
          statChips.push({ text: wMetrics.costLabel });
          if (g.player.weapon && g.player.weapon !== slot.id) {
            const curM = this._getWeaponMetrics(g.player.weapon);
            if (curM) {
              const dDmg = wMetrics.dmg - curM.dmg;
              const dDps = wMetrics.dps - curM.dps;
              const dRng = wMetrics.range - curM.range;
              if (dDmg !== 0) statChips.push({ text: `攻 ${dDmg > 0 ? '+' : ''}${dDmg}`, color: dDmg > 0 ? '#63c782' : '#e06c75' });
              if (dDps !== 0) statChips.push({ text: `DPS ${dDps > 0 ? '+' : ''}${dDps}`, color: dDps > 0 ? '#63c782' : '#e06c75' });
              if (dRng !== 0) statChips.push({ text: `距 ${dRng > 0 ? '+' : ''}${dRng}`, color: dRng > 0 ? '#63c782' : '#e06c75' });
            }
          }
        }
        if (def?.cat === 'scroll') {
          statChips.push({ text: `灵气 ${def.qiCost || 25}` });
          statChips.push({ text: `需 ${REALMS[def.reqRealm || 0]?.name || '炼气初期'}` });
          if (def.cd) statChips.push({ text: `冷却 ${def.cd}s` });
        }
        if (def?.hp) statChips.push({ text: `气血 +${def.hp}`, color: '#63c782' });
        if (def?.hunger) statChips.push({ text: `饱食 +${def.hunger}` });
        if (def?.sanity) statChips.push({ text: `道心 +${def.sanity}` });
        if (def?.qi) statChips.push({ text: `灵气 +${def.qi}`, color: '#4ecdc4' });
        if (def?.cult) statChips.push({ text: `修为 +${def.cult}`, color: '#e2b458' });
        if (def?.cureBleed) statChips.push({ text: '止血' });
        if (def?.cureInfect) statChips.push({ text: '驱毒' });
        const isGeode = Boolean(def && (def.isGeode || Object.hasOwn(GEODE_LOOT_TABLES, slot.id)));
        const isCarcass = Boolean(def && (def.isCarcass || String(slot.id).startsWith('carcass_')));
        const isTrappedCage = slot.id === 'trapped_cage';
        const pastoralBuffDef = (def && Object.hasOwn(PASTORAL_DISH_BUFFS, slot.id)) ? PASTORAL_DISH_BUFFS[slot.id] : null;
        if (isGeode) statChips.push({ text: '可敲开晶簇', color: '#3eb89a' });
        if (isCarcass) statChips.push({ text: '需屠宰台分解', color: '#c8a464' });
        if (isTrappedCage) statChips.push({ text: '活捉异兽铁笼', color: '#c8a464' });
        if (pastoralBuffDef) statChips.push({ text: `仙膳·${pastoralBuffDef.name} (${pastoralBuffDef.durationSec}s)`, color: '#3eb89a' });
        if (sellP > 0) statChips.push({ text: `估价 ${sellP} 币` });

        if (statChips.length) {
          const statsRow = document.createElement('div');
          statsRow.className = 'inv2-insp-stats';
          statsRow.innerHTML = statChips
            .map(s => `<span class="inv2-stat-chip mono"${s.color ? ` style="color:${s.color};border-color:${s.color}55"` : ''}>${this._esc(s.text)}</span>`)
            .join('');
          inspPane.appendChild(statsRow);
        }

        const descEl = document.createElement('div');
        descEl.className = 'inv2-insp-desc';
        descEl.textContent = descText;
        inspPane.appendChild(descEl);

        if (this._invSwapSourceIdx === inspIdx) {
          const swapNote = document.createElement('div');
          swapNote.className = 'inv2-swap-note';
          swapNote.textContent = '已进入交换模式：点击任意另一格即可互换位置';
          inspPane.appendChild(swapNote);
        }

        const actions = document.createElement('div');
        actions.className = 'inv2-actions';

        const bionicDef = def?.cat === 'bionic'
          ? Object.values(Anatomy.BIONIC_DEFS || {}).find(d => d.itemId === slot.id || d.id === slot.id)
          : null;
        const modDef = def?.cat === 'mod'
          ? Object.values(ScavengeMod.WEAPON_MOD_DEFS || {}).find(d => d.itemId === slot.id || d.id === slot.id)
          : null;
        const isUsable = def && (
          typeof g.isItemUsable === 'function'
            ? g.isItemUsable(slot.id)
            : Boolean(def.hunger || def.hp || def.qi || def.sanity || def.cult || def.cureBleed || def.cureInfect || def.cat === 'boss')
        );

        if (def?.cat === 'scroll') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.textContent = inspIdx < 10 ? '手持施放' : '放入快捷栏';
          btn.addEventListener('click', () => {
            if (inspIdx < 10) {
              g.selectHotbar(inspIdx);
              this.closeModal();
            } else {
              moveSlotToHotbar(inspIdx);
            }
          });
          actions.appendChild(btn);
        } else if (isCarcass) {
          const hasTable = Ranching.hasCompletedButcherTable ? Ranching.hasCompletedButcherTable(g) : false;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.dataset.action = 'butcher-carcass';
          btn.textContent = hasTable ? '在屠宰台分解' : '需先建造屠宰台';
          btn.disabled = !hasTable || Math.floor(g.inv?.[slot.id] || 0) < 1;
          btn.addEventListener('click', () => {
            const onRes = (res) => {
              if (res?.ok) {
                g.audio?.play?.('craft');
                g.syncBackpack?.();
                this.renderHotbar();
                this.updateHud();
              } else {
                g.toast?.(res?.reason === 'no_butcher_table' ? '请先在营地建造【屠宰台】再分解猎物尸体' : '当前无法分解该尸体', 'warn');
              }
              refreshView();
            };
            if (g.multiplayer?.connected && !g.multiplayer.isHost) {
              const rpcRes = NetAuthority.dispatchCommand(g, 'ranching:butcher', { carcassId: slot.id }, { onAck: onRes });
              if (!rpcRes?.ok) onRes(rpcRes);
              return;
            }
            onRes(Ranching.butcherCarcass(g, slot.id));
          });
          actions.appendChild(btn);
        } else if (isTrappedCage) {
          const btnRansom = document.createElement('button');
          btnRansom.type = 'button';
          btnRansom.className = 'btn-primary inv2-act-main';
          btnRansom.dataset.action = 'cage-ransom';
          btnRansom.textContent = '遣返收赎';
          btnRansom.disabled = Math.floor(g.inv?.[slot.id] || 0) < 1;
          btnRansom.addEventListener('click', () => {
            const res = DwarfFortress.releaseCagedCreature(g, 'ransom');
            if (res?.ok) {
              g.audio?.play?.('coin');
              this.updateHud();
            } else {
              g.toast?.('当前无法开启捕兽铁笼', 'warn');
            }
            refreshView();
          });
          actions.appendChild(btnRansom);

          const btnTame = document.createElement('button');
          btnTame.type = 'button';
          btnTame.className = 'btn-secondary';
          btnTame.dataset.action = 'cage-tame';
          btnTame.textContent = '驯化入宗';
          btnTame.disabled = Math.floor(g.inv?.[slot.id] || 0) < 1;
          btnTame.addEventListener('click', () => {
            const res = DwarfFortress.releaseCagedCreature(g, 'tame');
            if (res?.ok) {
              g.audio?.play?.('gong');
              this.updateHud();
            } else {
              g.toast?.('当前无法驯化笼中异兽', 'warn');
            }
            refreshView();
          });
          actions.appendChild(btnTame);
        } else if (isGeode) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.dataset.action = 'crack-geode';
          btn.textContent = '砸开晶簇';
          btn.disabled = Math.floor(g.inv?.[slot.id] || 0) < 1;
          btn.addEventListener('click', () => {
            const onRes = (res) => {
              if (res?.ok) {
                const lootName = ITEMS[res.itemId]?.name || res.itemId;
                const rareTag = res.isRare ? '【稀世古物】' : '';
                g.audio?.play?.(res.isRare ? 'gong' : 'coin');
                g.toast?.(`砸开【${def.name}】，收获${rareTag}【${lootName}】×${res.count}！`, 'good');
                this.updateHud();
              } else {
                const msg = res?.reason === 'host_only' ? '联机客机暂不可敲开晶簇'
                  : res?.reason === 'insufficient_stock' ? '晶簇库存不足'
                  : '当前无法砸开该晶簇';
                g.toast?.(msg, 'warn');
              }
              refreshView();
            };
            if (g.multiplayer?.connected && !g.multiplayer.isHost) {
              const rpcRes = NetAuthority.dispatchCommand(g, 'artisan:crack_geode', { geodeId: slot.id }, { onAck: onRes });
              if (!rpcRes?.ok) onRes(rpcRes);
              return;
            }
            onRes(ArtisanMachines.crackGeode(g, slot.id));
          });
          actions.appendChild(btn);
        } else if (pastoralBuffDef) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.dataset.action = 'consume-dish';
          btn.textContent = '享用仙膳';
          btn.disabled = Math.floor(g.inv?.[slot.id] || 0) < 1;
          btn.addEventListener('click', () => {
            const onRes = (res) => {
              if (res?.ok) {
                const bDef = res.buff || pastoralBuffDef;
                const dur = Math.round(bDef?.durationSec || 0);
                g.audio?.play?.('harvest');
                g.toast?.(`享用【${def.name}】，获得增益【${bDef?.name || '仙膳祝福'}】（${dur}秒）！`, 'good');
                this.updateHud();
              } else {
                const msg = res?.reason === 'host_only' ? '联机客机暂不可直接享用'
                  : res?.reason === 'insufficient_stock' ? '仙膳库存不足'
                  : '当前无法享用该仙膳';
                g.toast?.(msg, 'warn');
              }
              refreshView();
            };
            if (g.multiplayer?.connected && !g.multiplayer.isHost) {
              const rpcRes = NetAuthority.dispatchCommand(g, 'artisan:consume_dish', {
                itemId: slot.id,
                x: g.player?.x ?? 0,
                y: g.player?.y ?? 0,
                layer: g.activeLayer || 'surface',
              }, { onAck: onRes });
              if (!rpcRes?.ok) onRes(rpcRes);
              return;
            }
            onRes(ArtisanMachines.consumePastoralDish(g, slot.id));
          });
          actions.appendChild(btn);
        } else if (/^boss_summon_/.test(slot.id) && Object.hasOwn(BossPatterns.BOSS_SUMMON_MAP || {}, slot.id)) {
          // v3.8.0 首领召唤物：唯一铜金主按钮（宗门安全区内温和拦截且不消耗）
          const spec = BossPatterns.BOSS_SUMMON_MAP[slot.id];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cz-btn main inv2-act-main';
          btn.dataset.action = 'summon-boss';
          btn.textContent = '召唤首领';
          btn.title = `在荒野或地脉矿洞使用【${spec?.itemName || def?.name || ''}】召唤首领；宗门安全区内不会消耗`;
          btn.disabled = Math.floor(g.inv?.[slot.id] || 0) < 1;
          btn.addEventListener('click', () => {
            const res = BossPatterns.summonBossByItem(g, slot.id);
            g.syncInventorySlots?.();
            if (res?.ok) {
              this.updateHud();
              this.closeModal();
            } else {
              refreshView();
            }
          });
          actions.appendChild(btn);
        } else if (isUsable) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = def.cat === 'boss' ? 'btn-danger inv2-act-main' : 'btn-primary inv2-act-main';
          btn.textContent = def.cat === 'boss' ? '召魔使用' : '使用';
          btn.addEventListener('click', () => {
            g.useConsumable(slot.id);
            if (def.cat === 'boss' || slot.id === 'sky_lantern') this.closeModal();
            else refreshView();
          });
          actions.appendChild(btn);
        } else if (slot.type === 'weapon') {
          const equipped = g.player.weapon === slot.id && g.activeHotbar === inspIdx && !g.buildSelection;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.textContent = equipped ? '已装备' : '装备';
          btn.disabled = equipped;
          btn.addEventListener('click', () => {
            // #34 统一装备武器入口：同步选中快捷栏并清空 buildSelection
            const res = g.selectAndEquipWeapon?.(slot.id);
            if (res?.ok) {
              this.selectedBackpackIdx = res.hotbarIdx;
              g.toast?.(`已装备【${wMetrics?.w?.name || slot.id}】`, 'good');
            }
            refreshView();
          });
          actions.appendChild(btn);
        } else if (bionicDef) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.textContent = '装备义体';
          btn.addEventListener('click', () => {
            Anatomy.installBionic?.(g, bionicDef.id);
            refreshView();
          });
          actions.appendChild(btn);
        } else if (modDef) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.textContent = '装备改装';
          btn.addEventListener('click', () => {
            ScavengeMod.installWeaponMod?.(g, g.player.weapon, modDef.id);
            refreshView();
          });
          actions.appendChild(btn);
        } else if (slot.type === 'build') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'btn-primary inv2-act-main';
          btn.textContent = '手持建造';
          btn.addEventListener('click', () => {
            g.buildSelection = slot.id;
            this.closeModal();
          });
          actions.appendChild(btn);
        }

        const subRow = document.createElement('div');
        subRow.className = 'inv2-actions-row';

        if (inspIdx >= 10) {
          const hbBtn = document.createElement('button');
          hbBtn.type = 'button';
          hbBtn.className = 'btn-secondary btn-sm';
          hbBtn.textContent = '放入快捷栏';
          hbBtn.addEventListener('click', () => moveSlotToHotbar(inspIdx));
          subRow.appendChild(hbBtn);
        } else {
          const swapBtn = document.createElement('button');
          swapBtn.type = 'button';
          swapBtn.className = 'btn-secondary btn-sm';
          swapBtn.textContent = this._invSwapSourceIdx === inspIdx ? '取消交换' : '交换位置';
          swapBtn.addEventListener('click', () => {
            this._invSwapSourceIdx = this._invSwapSourceIdx === inspIdx ? null : inspIdx;
            refreshView();
          });
          subRow.appendChild(swapBtn);
        }

        const disSpec = def ? ScavengeMod.DISASSEMBLE_RECIPES?.[slot.id] : null;
        if (disSpec && !disSpec.worldOnly && (g.inv[slot.id] || 0) >= 1) {
          const disBtn = document.createElement('button');
          disBtn.type = 'button';
          disBtn.className = 'btn-secondary btn-sm';
          disBtn.textContent = '拆解';
          disBtn.addEventListener('click', () => {
            ScavengeMod.disassembleTarget?.(g, { kind: 'item', itemId: slot.id }, { mode: 'manual' });
            refreshView();
          });
          subRow.appendChild(disBtn);
        }

        if (def && sellP > 0 && (g.inv[slot.id] || 0) >= 1) {
          const sellBtn = document.createElement('button');
          sellBtn.type = 'button';
          sellBtn.className = 'btn-secondary btn-sm';
          sellBtn.textContent = `出售 (${sellP}币)`;
          sellBtn.addEventListener('click', () => {
            if ((g.inv[slot.id] || 0) < 1) return;
            g.inv[slot.id] -= 1;
            g.addItem('credits', sellP);
            g.stats.marketTrades = (g.stats.marketTrades || 0) + 1;
            g.audio?.play?.('coin');
            evaluateTutorial(g);
            refreshView();
          });
          subRow.appendChild(sellBtn);
        }

        if (subRow.childNodes.length > 0) actions.appendChild(subRow);
        inspPane.appendChild(actions);

        // v3.6.0 灵粮保鲜度显示 + 天工问材逆向用途反查
        if (slot.type === 'item' && def) {
          const sf = SandboxFusion.ensureSandboxFusionState(g);
          if (SandboxFusion.PERISHABLE_ITEMS.includes(slot.id)) {
            const fresh = sf.freshness?.[slot.id] ?? 100;
            const freshCol = fresh >= 60 ? '#4ade80' : (fresh >= 30 ? '#fbbf24' : '#fb7185');
            const fBox = document.createElement('div');
            fBox.style.cssText = 'margin-top:8px;padding:6px 8px;border:1px solid rgba(148,163,184,0.22);border-radius:6px;background:rgba(15,23,42,0.45);font-size:11px;display:flex;align-items:center;justify-content:space-between;gap:6px;';
            fBox.innerHTML = `<span>保鲜度 <b class="mono" style="color:${freshCol}">${fresh}%</b></span>`;
            const compBtn = document.createElement('button');
            compBtn.type = 'button';
            compBtn.className = 'btn-secondary btn-sm';
            compBtn.textContent = '沤肥(+2)';
            compBtn.disabled = (g.inv[slot.id] || 0) < 1;
            compBtn.addEventListener('click', () => {
              if (g.multiplayer?.connected && !g.multiplayer.isHost) {
                NetAuthority.dispatchCommand(g, 'fusion:compost', { itemId: slot.id, qty: 1 }, {
                  onAck: () => refreshView(),
                });
                return;
              }
              SandboxFusion.compostPerishableItem(g, slot.id, 1);
              refreshView();
            });
            fBox.appendChild(compBtn);
            inspPane.appendChild(fBox);
          }

          const usage = SandboxFusion.lookupItemUsages(slot.id);
          const hasAny = usage.recipes.length || usage.buildings.length || usage.equipment.length || usage.bundles.length || usage.potTags;
          if (hasAny) {
            const uBox = document.createElement('div');
            uBox.style.cssText = 'margin-top:6px;padding:6px 8px;border:1px solid rgba(212,166,82,0.28);border-radius:6px;background:rgba(20,25,35,0.58);font-size:11px;line-height:1.45;';
            const headRow = document.createElement('div');
            headRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap;margin-bottom:4px;';
            headRow.innerHTML = '<span style="font-weight:700;color:#e6bc66;">天工问材 · 可用于</span>';
            const jumpRow = document.createElement('div');
            jumpRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:3px;';
            if (usage.recipes.length) {
              const jb = document.createElement('button');
              jb.type = 'button'; jb.className = 'btn-secondary btn-sm'; jb.style.padding = '2px 6px'; jb.textContent = '合成';
              jb.addEventListener('click', () => this.openModal('craft', 'recipes'));
              jumpRow.appendChild(jb);
            }
            if (usage.potTags) {
              const pb = document.createElement('button');
              pb.type = 'button'; pb.className = 'btn-secondary btn-sm'; pb.style.padding = '2px 6px'; pb.textContent = '丹鼎';
              pb.addEventListener('click', () => this.openModal('craft', 'alchemy_pot'));
              jumpRow.appendChild(pb);
            }
            if (usage.bundles.length) {
              const bb = document.createElement('button');
              bb.type = 'button'; bb.className = 'btn-secondary btn-sm'; bb.style.padding = '2px 6px'; bb.textContent = '供奉';
              bb.addEventListener('click', () => this.openModal('tech', 'bundles'));
              jumpRow.appendChild(bb);
            }
            if (jumpRow.childNodes.length) headRow.appendChild(jumpRow);
            uBox.appendChild(headRow);

            const bodyDiv = document.createElement('div');
            let html = '';
            if (usage.bundles.length) {
              html += `<div style="color:#4ade80;">供奉：${usage.bundles.map(b => `${this._esc(b.bundleName)}(×${b.qty})`).join('、')}</div>`;
            }
            if (usage.recipes.length) {
              html += `<div style="color:#cbd5e1;">合成：${usage.recipes.slice(0, 3).map(r => this._esc(r.name)).join('、')}${usage.recipes.length > 3 ? ` 等${usage.recipes.length}项` : ''}</div>`;
            }
            if (usage.buildings.length) {
              html += `<div style="color:#93c5fd;">营造：${usage.buildings.slice(0, 3).map(b => this._esc(b.name)).join('、')}${usage.buildings.length > 3 ? ` 等${usage.buildings.length}项` : ''}</div>`;
            }
            if (usage.equipment.length) {
              html += `<div style="color:#fca5a5;">锻兵：${usage.equipment.slice(0, 3).map(eq => this._esc(eq.name)).join('、')}</div>`;
            }
            if (usage.potTags) {
              const tLabels = Object.entries(usage.potTags)
                .map(([k, v]) => `${SandboxFusion.ALCHEMY_TAG_LABELS?.[k] || k} ${v}`)
                .join(' · ');
              html += `<div style="color:#c084fc;">丹鼎灵性：${this._esc(tLabels)}</div>`;
            }
            bodyDiv.innerHTML = html;
            uBox.appendChild(bodyDiv);
            inspPane.appendChild(uBox);
          }
        }
        syncDrawerClass();
      };

      const refreshView = () => {
        g.syncBackpack?.();
        const bp = g.backpackSlots || [];
        const freshWh = this._getWarehouseStats();
        const q = (this.invSearch || '').trim().toLowerCase();
        const activeFilter = this.invFilter || 'all';
        const isFiltered = activeFilter !== 'all' || q.length > 0;

        // 统计行囊（含快捷栏）各 8 大类持有数量用于胶囊角标
        const countsByCat = Object.create(null);
        for (const k of ITEM_CATEGORY_ORDER) countsByCat[k] = 0;
        for (let i = 0; i < bp.length; i++) {
          const e = bp[i];
          if (!e) continue;
          const ck = this._getSlotInvCategory(e);
          countsByCat[ck] = (countsByCat[ck] || 0) + 1;
        }
        catBarHost.innerHTML = '';
        catBarHost.appendChild(this._buildCategoryBar(activeFilter, countsByCat, (nextCat) => {
          this.invFilter = nextCat;
          refreshView();
        }, { showEmpty: false }));

        const matchesEntry = (entry) => {
          if (!entry) return false;
          const cat = this._getSlotInvCategory(entry);
          if (activeFilter !== 'all' && cat !== activeFilter) return false;
          if (q) {
            const info = g.getSlotDisplayInfo(entry);
            const catMeta = this._getInvCatMeta(cat);
            const hay = `${info?.name || ''} ${this._getInvShortName(entry, info)} ${catMeta.label} ${ITEMS[entry.id]?.desc || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        };

        // 渲染上方 1–0 快捷栏
        hotbarGrid.innerHTML = '';
        const visibleIdxSet = new Set();
        const matchedHotbarIndices = [];
        for (let i = 0; i < 10; i++) {
          hotbarGrid.appendChild(makeSlotEl(i, true));
          if (bp[i] && (!isFiltered || matchesEntry(bp[i]))) {
            visibleIdxSet.add(i);
            if (matchesEntry(bp[i])) matchedHotbarIndices.push(i);
          }
        }

        // 收集下方行囊格索引
        const matchedIndices = [];
        for (let i = 10; i < bp.length; i++) {
          const entry = bp[i];
          if (!entry) continue;
          if (!matchesEntry(entry)) continue;
          matchedIndices.push(i);
          visibleIdxSet.add(i);
        }

        countEl.textContent = isFiltered
          ? `筛选 ${matchedIndices.length + matchedHotbarIndices.length} / 已存 ${freshWh.uniqueTypes} 种`
          : `已存 ${freshWh.uniqueTypes} 种`;

        gridPane.innerHTML = '';
        if (matchedIndices.length === 0 && isFiltered) {
          const emptyHint = document.createElement('div');
          emptyHint.className = 'inv2-empty-state';
          emptyHint.textContent = matchedHotbarIndices.length > 0
            ? '匹配物品位于上方快捷栏（1–0）'
            : '当前分类或搜索词下暂无匹配物品';
          gridPane.appendChild(emptyHint);
        } else if (!isFiltered) {
          // 选「全部」且无搜索词：按 8 大类自动分组并带清晰分组小标题与计数
          const grouped = new Map();
          for (const k of ITEM_CATEGORY_ORDER) grouped.set(k, []);
          for (const idx of matchedIndices) {
            const ck = this._getSlotInvCategory(bp[idx]);
            if (!grouped.has(ck)) grouped.set(ck, []);
            grouped.get(ck).push(idx);
          }
          let renderedAnyGroup = false;
          for (const catId of ITEM_CATEGORY_ORDER) {
            const list = grouped.get(catId) || [];
            if (list.length === 0) continue;
            renderedAnyGroup = true;
            const meta = ITEM_CATEGORY_META[catId];
            const sec = document.createElement('section');
            sec.className = 'inv-group-section';
            sec.dataset.cat = catId;
            const hdr = document.createElement('div');
            hdr.className = 'inv-group-header';
            hdr.style.setProperty('--cat-color', meta.color);
            hdr.innerHTML = `<span>${this._esc(meta.label)}</span><span class="inv-group-count">${list.length}</span>`;
            const grpGrid = document.createElement('div');
            grpGrid.className = 'inv-group-grid';
            for (const idx of list) grpGrid.appendChild(makeSlotEl(idx, false));
            sec.append(hdr, grpGrid);
            gridPane.appendChild(sec);
          }
          // 若下方行囊全空，展示一行简洁空放格方便拖拽
          if (!renderedAnyGroup) {
            const emptyGrid = document.createElement('div');
            emptyGrid.className = 'inv-group-grid';
            for (let i = 10; i < Math.min(bp.length, 18); i++) {
              emptyGrid.appendChild(makeSlotEl(i, false));
            }
            gridPane.appendChild(emptyGrid);
          }
        } else {
          // 选中单一分类或搜索：平铺 8 列网格
          const flatGrid = document.createElement('div');
          flatGrid.className = 'inv-group-grid';
          for (const idx of matchedIndices) flatGrid.appendChild(makeSlotEl(idx, false));
          gridPane.appendChild(flatGrid);
        }

        // #33 严格仅在当前可见集合内选取默认/保留检视项
        let fallbackIdx = null;
        if (matchedIndices.length > 0) fallbackIdx = matchedIndices[0];
        else if (matchedHotbarIndices.length > 0) fallbackIdx = matchedHotbarIndices[0];
        else if (!isFiltered && bp[g.activeHotbar]) fallbackIdx = g.activeHotbar;
        renderInspector(bp, visibleIdxSet, fallbackIdx);
        this.renderHotbar();
      };

      refreshView();
    } else {
      // Tab 2: 宗门总仓库与当前装备槽（同步升级 8 大类筛选 + 搜索 + 自动分组标题）
      const wDef = EQUIPMENT.weapons[g.player.weapon] || EQUIPMENT.weapons.wood_sword;
      const aDef = EQUIPMENT.armors[g.player.armor] || EQUIPMENT.armors.cloth_robe;
      const rDef = g.player.relic ? EQUIPMENT.relics[g.player.relic] : null;
      const masterUrl = getPortraitDataUrl('player');
      const curRealm = REALMS[g.player.realm] || REALMS[0];

      bodyEl.innerHTML = `
        <div class="panel-box" style="margin-bottom:12px;">
          <h3>掌门法相与当前装备</h3>
          <div class="wh-master-row">
            <div class="wh-portrait-card">
              <img class="portrait-master" src="${masterUrl}" alt="" draggable="false" />
              <div class="wh-portrait-meta">
                <div style="font-size:15px;font-weight:700;color:var(--gold)">${this._esc(g.player.name)}</div>
                <div style="font-size:11.5px;color:var(--text-main);">${this._esc(g.sectName)} · ${this._esc(curRealm.name)}</div>
                <div style="font-size:11px;color:var(--text-muted);" class="mono">气血 ${Math.ceil(g.player.hp)}/${g.player.maxHp} · 灵气 ${Math.ceil(g.player.qi)}/${g.player.maxQi}</div>
              </div>
            </div>
            <div class="equip-slot-grid" style="flex:1;margin-bottom:0;">
              <div class="equip-slot-card">
                <div class="equip-slot-icon">${this._pxIconHtml(wDef.id, wDef.icon, 'px-icon-slot')}</div>
                <div>
                  <div style="font-size:11px;color:var(--text-muted)">主武器</div>
                  <div style="font-weight:700;color:var(--text-main)">${this._esc(wDef.name)}</div>
                  <div style="font-size:11px;color:var(--gold)" class="mono">攻击 ${wDef.dmg} · 射程 ${wDef.range}</div>
                </div>
              </div>
              <div class="equip-slot-card">
                <div class="equip-slot-icon">${this._pxIconHtml(aDef.id, aDef.icon, 'px-icon-slot')}</div>
                <div>
                  <div style="font-size:11px;color:var(--text-muted)">护甲道袍</div>
                  <div style="font-weight:700;color:var(--text-main)">${this._esc(aDef.name)}</div>
                  <div style="font-size:11px;color:var(--neon-cyan)" class="mono">防御 ${aDef.def} · 气血 +${aDef.hpBonus}</div>
                </div>
              </div>
              <div class="equip-slot-card">
                <div class="equip-slot-icon">${rDef ? this._pxIconHtml(rDef.id, rDef.icon, 'px-icon-slot') : '—'}</div>
                <div>
                  <div style="font-size:11px;color:var(--text-muted)">法宝饰品</div>
                  <div style="font-weight:700;color:var(--text-main)">${rDef ? this._esc(rDef.name) : '空置'}</div>
                  <div style="font-size:11px;color:var(--text-muted)">${rDef ? this._esc(rDef.desc) : '锻造炼丹后穿戴'}</div>
                </div>
              </div>
            </div>
          </div>
          <div id="whEquipBtns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;"></div>
        </div>
        <div class="panel-box">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
            <h3 style="margin:0;">宗门总仓库（已存 ${wh.uniqueTypes} 种 · 合计 ${wh.totalItems} 件）</h3>
            <span style="font-size:11.5px;color:var(--text-muted);" class="mono">储物枢纽 ${wh.collectors} 座 · 弟子居 ${wh.houses} 座</span>
          </div>
          <div class="inv2-toolbar" style="margin-bottom:10px;">
            <div class="wh-cat-host"></div>
            <div class="inv2-tools">
              <input type="search" class="inv2-search wh-search-input" placeholder="搜索库存物资..." aria-label="搜索仓库物资" />
              <button type="button" class="btn-secondary btn-sm wh-go-bag-btn">返回行囊</button>
            </div>
          </div>
          <div class="wh-grouped-list"></div>
        </div>
      `;

      const eqBtns = bodyEl.querySelector('#whEquipBtns');
      if (eqBtns && g.isUnlocked('craft')) {
        const b = document.createElement('button');
        b.className = 'btn-secondary btn-sm';
        b.textContent = '前往制作更换武器';
        b.addEventListener('click', () => this.openModal('craft', 'weapons'));
        eqBtns.appendChild(b);
      }
      bodyEl.querySelector('.wh-go-bag-btn')?.addEventListener('click', () => {
        this.currentTab = 'grid';
        this.renderModal();
      });

      const whCatHost = bodyEl.querySelector('.wh-cat-host');
      const whSearchEl = bodyEl.querySelector('.wh-search-input');
      const whListEl = bodyEl.querySelector('.wh-grouped-list');
      if (whSearchEl) whSearchEl.value = this.warehouseSearch || '';

      const renderWarehouseList = () => {
        const allItems = Object.entries(ITEMS)
          .filter(([id, def]) => def.cat !== 'currency' && Math.floor(g.inv[id] || 0) > 0)
          .map(([id, def]) => ({ id, def, qty: Math.floor(g.inv[id] || 0), cat: getItemCategory(id) }));

        const countsByCat = Object.create(null);
        for (const k of ITEM_CATEGORY_ORDER) countsByCat[k] = 0;
        for (const it of allItems) countsByCat[it.cat] = (countsByCat[it.cat] || 0) + 1;

        if (this.warehouseFilter !== 'all' && !ITEM_CATEGORY_ORDER.includes(this.warehouseFilter)) {
          this.warehouseFilter = 'all';
        }
        if (whCatHost) {
          whCatHost.innerHTML = '';
          whCatHost.appendChild(this._buildCategoryBar(this.warehouseFilter, countsByCat, (nextCat) => {
            this.warehouseFilter = nextCat;
            renderWarehouseList();
          }));
        }

        const q = (this.warehouseSearch || '').trim().toLowerCase();
        const filtered = allItems.filter(it => {
          if (this.warehouseFilter !== 'all' && it.cat !== this.warehouseFilter) return false;
          if (q) {
            const meta = ITEM_CATEGORY_META[it.cat];
            const hay = `${it.def.name || ''} ${it.def.desc || ''} ${meta?.label || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        });

        if (!whListEl) return;
        whListEl.innerHTML = '';
        if (filtered.length === 0) {
          whListEl.innerHTML = '<div class="inv2-empty-state">当前分类或搜索词下暂无库存物资</div>';
          return;
        }

        const makeWhSlot = (it) => {
          const meta = this._getInvCatMeta(it.cat);
          const sellP = getSellPrice(g, it.id);
          const card = document.createElement('div');
          card.className = 'inv2-slot';
          card.dataset.cat = it.cat;
          card.title = `[${meta.label}] ${it.def.name} ×${it.qty}${sellP > 0 ? ` · 估价 ${sellP} 币` : ''}\n${this._itemDescWithCropMeta(it.id, it.def)}`;
          card.innerHTML = `
            <span class="inv2-qty mono">${it.qty}</span>
            ${this._pxIconHtml(it.id, it.def.icon || '', 'px-icon-inv')}
            <span class="inv2-name">${this._esc(this._getInvShortName({ type: 'item', id: it.id }, { name: it.def.name }))}</span>
            ${this._catStripHtml(it.cat)}
          `;
          card.addEventListener('click', () => {
            const slotIdx = (g.backpackSlots || []).findIndex(s => s?.type === 'item' && s.id === it.id);
            if (slotIdx >= 0) this.selectedBackpackIdx = slotIdx;
            this.invFilter = 'all';
            this.invSearch = '';
            this.currentTab = 'grid';
            this.renderModal();
          });
          return card;
        };

        if (this.warehouseFilter === 'all' && !q) {
          for (const catId of ITEM_CATEGORY_ORDER) {
            const list = filtered.filter(it => it.cat === catId);
            if (list.length === 0) continue;
            const meta = ITEM_CATEGORY_META[catId];
            const sec = document.createElement('section');
            sec.className = 'inv-group-section';
            const hdr = document.createElement('div');
            hdr.className = 'inv-group-header';
            hdr.style.setProperty('--cat-color', meta.color);
            hdr.innerHTML = `<span>${this._esc(meta.label)}</span><span class="inv-group-count">${list.length}</span>`;
            const grid = document.createElement('div');
            grid.className = 'inv-group-grid';
            for (const it of list) grid.appendChild(makeWhSlot(it));
            sec.append(hdr, grid);
            whListEl.appendChild(sec);
          }
        } else {
          const grid = document.createElement('div');
          grid.className = 'inv-group-grid';
          for (const it of filtered) grid.appendChild(makeWhSlot(it));
          whListEl.appendChild(grid);
        }
      };

      whSearchEl?.addEventListener('input', () => {
        this.warehouseSearch = whSearchEl.value;
        renderWarehouseList();
      });
      renderWarehouseList();
    }
  }

  _togglePowerPriority() {
    const g = this.game;
    const next = g.powerPriority === 'formation' ? 'industry' : 'formation';
    if (typeof g.setPowerPriority === 'function') {
      g.setPowerPriority(next);
    } else {
      if (typeof Factory.setPowerPriority === 'function') Factory.setPowerPriority(g, next);
      if (typeof Formation.setPowerPriority === 'function') Formation.setPowerPriority(g, next);
      try { Factory.updatePowerGrid?.(g); } catch (_) {}
      try { Formation.evaluateSectFormation?.(g, false); } catch (_) {}
    }
    this.renderModal();
  }

  _createFormationControlBox() {
    const g = this.game;
    const sf = typeof Formation.evaluateSectFormation === 'function'
      ? Formation.evaluateSectFormation(g, false)
      : (Formation.ensureSectFormation?.(g) || null);
    if (!sf) return null;

    const doctrines = Formation.FORMATION_DOCTRINES || {};
    const curDoc = doctrines[sf.doctrine] || Object.values(doctrines)[0] || { icon: '', name: '八卦阵', color: '#38f9d7' };
    const pct = sf.maxShield > 0 ? Math.max(0, Math.min(100, (sf.shield / sf.maxShield) * 100)) : 0;
    const breachNames = (sf.breachedSectors || []).map(s => Formation.SECTOR_NAMES?.[s] || `方位${s}`);
    const isFormPrio = g.powerPriority === 'formation';
    const battQty = Math.floor(g.inv?.battery || 0);
    const patchQty = Math.floor(g.inv?.formation_patch_box || 0);
    const coreQty = Math.floor(g.inv?.realm_core || 0);

    const box = document.createElement('div');
    box.className = 'formation-control-box';
    box.innerHTML = `
      <div class="formation-head">
        <div>
          <span style="font-weight:700;color:#d8b4fe;font-size:12.5px;">宗门物理护山大阵 · ${this._esc(sf.tierName || '未成阵')}</span>
          <span class="badge-tag" style="margin-left:6px;border-color:${curDoc.color};color:${curDoc.color}">${this._esc(curDoc.name)}</span>
          ${sf.active && !sf.powered ? '<span class="badge-tag" style="margin-left:4px;border-color:#f87171;color:#fca5a5;">电力不足</span>' : ''}
          ${breachNames.length > 0 ? `<span class="badge-tag" style="margin-left:4px;border-color:#ef4444;color:#fecaca;">缺口：${this._esc(breachNames.join('、'))}</span>` : ''}
        </div>
        <div style="font-size:11px;color:var(--text-muted);">
          灵柱 <b style="color:var(--gold)">${sf.pillarCount || 0}</b> 根 · 耗电 <b>${sf.powerReq || 0}kW</b> · 累计挡伤 <b style="color:var(--neon-cyan)">${Math.round(sf.totalBlocked || 0)}</b>
        </div>
      </div>
      <div class="formation-shield-track" title="护山阵盾：${Math.round(sf.shield || 0)} / ${Math.round(sf.maxShield || 0)}（多余电力自动充能）">
        <div class="formation-shield-fill" style="width:${pct.toFixed(1)}%;background:linear-gradient(90deg, ${curDoc.color}, #38f9d7);"></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#d8d0c4;gap:8px;flex-wrap:wrap;">
        <span>阵盾 <b>${Math.round(sf.shield || 0)}</b> / ${Math.round(sf.maxShield || 0)} ${sf.rechargeRate > 0 ? `<span style="color:#6ee7b7">(+${sf.rechargeRate.toFixed(1)}/s)</span>` : ''}</span>
        <span style="color:var(--text-muted);">${sf.active ? this._esc(curDoc.desc || '') : '绕宗门大殿布设 ≥4 根【护山阵基灵柱】（相邻 ≤14 格）即可成四正小阵，≥8 根成八方八卦大阵！'}</span>
      </div>
    `;

    // 3 种阵型切换按钮（耗 1 秘境阵芯解锁，已解锁免费互切）
    const docRow = document.createElement('div');
    docRow.className = 'formation-actions-row';
    const docLbl = document.createElement('span');
    docLbl.style.cssText = 'font-size:11px;color:#c4b5fd;font-weight:700;align-self:center;';
    docLbl.textContent = `阵型切换(阵芯:${coreQty})：`;
    docRow.appendChild(docLbl);

    for (const doc of Object.values(doctrines)) {
      const unlocked = Array.isArray(sf.unlockedDoctrines) && sf.unlockedDoctrines.includes(doc.id);
      const isCur = sf.doctrine === doc.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `formation-doctrine-btn ${isCur ? 'active' : ''}`;
      btn.title = `${doc.name}：${doc.desc}${unlocked ? '\n（已掌握，免费切换）' : '\n（首次启用需消耗 1 枚秘境阵芯）'}`;
      btn.textContent = `${doc.shortName || doc.name}${isCur ? ' [已成]' : unlocked ? '' : ' (1芯)'}`;
      btn.addEventListener('click', () => {
        Formation.upgradeFormationDoctrine?.(g, doc.id);
        this.renderModal();
      });
      docRow.appendChild(btn);
    }
    box.appendChild(docRow);

    // 紧急电池充能 / 续阵匣瞬修 / 配电优先级切换
    const opsRow = document.createElement('div');
    opsRow.className = 'formation-actions-row';

    const battBtn = document.createElement('button');
    battBtn.type = 'button';
    battBtn.className = 'btn-secondary btn-sm';
    battBtn.textContent = `电池紧急充能 (${battQty})`;
    battBtn.title = '燃烧 1~2 颗聚灵电池立即为护山阵盾补充 220~440 护盾值';
    battBtn.addEventListener('click', () => {
      Formation.emergencyBatteryCharge?.(g);
      g.syncBackpack?.();
      this.renderModal();
    });

    const patchBtn = document.createElement('button');
    patchBtn.type = 'button';
    patchBtn.className = patchQty > 0 ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    patchBtn.textContent = `续阵匣瞬修 (${patchQty})`;
    patchBtn.title = '消耗 1 只同门发明【续阵匣】：瞬间修复全部受损灵柱、重构已毁断柱并回复 45% 阵盾！';
    patchBtn.addEventListener('click', () => {
      const res = Formation.useFormationPatchBox?.(g);
      if (res?.ok) g.syncBackpack?.();
      this.renderModal();
    });

    const prioBtn = document.createElement('button');
    prioBtn.type = 'button';
    prioBtn.className = isFormPrio ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    prioBtn.textContent = isFormPrio ? '配电：护山优先 (切换)' : '配电：工业优先 (切换)';
    prioBtn.title = '电力吃紧时切换分配策略：护山优先保大阵与炮塔，工业优先保钻机/熔炉/装配机';
    prioBtn.addEventListener('click', () => this._togglePowerPriority());

    opsRow.append(battBtn, patchBtn, prioBtn);
    box.appendChild(opsRow);
    return box;
  }

  _createFactoryAnalyticsPanel() {
    const g = this.game;
    const an = typeof Factory.getFactoryAnalytics === 'function' ? Factory.getFactoryAnalytics(g) : null;
    if (!an) return null;

    const panel = document.createElement('div');
    panel.className = 'analytics-panel';

    const indPct = Math.round((an.industryRatio ?? 1) * 100);
    const defPct = Math.round((an.defenseRatio ?? 1) * 100);
    const cnt = an.counts || { running: 0, idle: 0, no_power: 0, no_ore: 0, jammed: 0, total: 0 };
    const isFormPrio = (an.priority || g.powerPriority) === 'formation';

    const head = document.createElement('div');
    head.className = 'formation-head';
    head.innerHTML = `
      <span style="font-size:12px;font-weight:700;color:#7de8d2;">
        ${an.windowSec || 60}秒天工产销分析
        <span style="font-weight:400;color:var(--text-muted);font-size:11px;margin-left:6px;">
          运转 ${cnt.running} · 待机 ${cnt.idle} · 工业供电 ${indPct}% · 护山供电 ${defPct}%
        </span>
      </span>
    `;
    const prioBtn = document.createElement('button');
    prioBtn.type = 'button';
    prioBtn.className = isFormPrio ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    prioBtn.style.cssText = 'font-size:10.5px;padding:3px 8px;';
    prioBtn.textContent = isFormPrio ? '配电：护山优先' : '配电：工业优先';
    prioBtn.title = '点击切换电网配电优先级（工业优先 vs 护山优先）';
    prioBtn.addEventListener('click', () => this._togglePowerPriority());
    head.appendChild(prioBtn);
    panel.appendChild(head);

    const items = Array.isArray(an.items) ? an.items.slice(0, 8) : [];
    if (items.length > 0) {
      const rateGrid = document.createElement('div');
      rateGrid.className = 'analytics-rate-grid';
      for (const row of items) {
        const chip = document.createElement('div');
        chip.className = 'analytics-rate-chip analytics-item-pill';
        chip.title = `${row.name}：60秒内产出 ${row.produced60 || 0} / 消耗 ${row.consumed60 || 0} / 入库 ${row.delivered60 || 0}`;
        chip.innerHTML = `
          <span>${this._pxIconHtml(row.id, row.icon || '', 'px-icon-sm')} ${this._esc(row.name)}</span>
          <span style="display:inline-flex;gap:4px;white-space:nowrap;">
            <span class="analytics-prod">+${row.prodPerMin}/分</span>
            ${row.consPerMin > 0 ? `<span class="analytics-cons">-${row.consPerMin}</span>` : ''}
          </span>
        `;
        rateGrid.appendChild(chip);
      }
      panel.appendChild(rateGrid);
    } else {
      const hint = document.createElement('div');
      hint.style.cssText = 'font-size:11px;color:var(--text-muted);margin-bottom:4px;';
      hint.textContent = '产线投运后将实时统计最近 60 秒各工业品的每分钟产出/消耗与瓶颈诊断。';
      panel.appendChild(hint);
    }

    const bns = Array.isArray(an.bottlenecks) ? an.bottlenecks : [];
    const bnRow = document.createElement('div');
    bnRow.className = 'bottleneck-list';
    if (bns.length > 0) {
      const lbl = document.createElement('span');
      lbl.style.cssText = 'font-size:11px;color:#fca5a5;font-weight:700;align-self:center;';
      lbl.textContent = `瓶颈 (${bns.length}) 一键定位：`;
      bnRow.appendChild(lbl);
      const stLabels = { no_power: '缺电', no_ore: '无矿', jammed: '堵塞' };
      for (const bn of bns.slice(0, 8)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bottleneck-jump-btn ${bn.status === 'jammed' ? 'jammed' : bn.status === 'no_ore' ? 'no_ore' : ''}`;
        const stTxt = stLabels[bn.status] || bn.status;
        btn.textContent = `${bn.icon || ''}${bn.name}(${bn.tx},${bn.ty})·${stTxt}`;
        btn.title = `${bn.reason}\n点击关闭面板并立即将镜头定位至该建筑！`;
        btn.addEventListener('click', () => {
          this.closeModal();
          g.panCameraToTile?.(bn.tx, bn.ty, `${bn.name}·${stTxt}`);
        });
        bnRow.appendChild(btn);
      }
    } else if (cnt.total > 0) {
      bnRow.innerHTML = `<span style="font-size:11px;color:#6ee7b7;">[已成] 全线 ${cnt.total} 台工业机器运转通畅，当前零缺电/缺矿/堵塞瓶颈！</span>`;
    }
    panel.appendChild(bnRow);
    return panel;
  }

  _createCustomBlueprintsBar() {
    const g = this.game;
    const bar = document.createElement('div');
    bar.className = 'custom-bp-bar';

    const lbl = document.createElement('span');
    lbl.style.cssText = 'font-size:11.5px;font-weight:700;color:#fde68a;';
    lbl.textContent = '自定义蓝图：';
    bar.appendChild(lbl);

    const capBtn = document.createElement('button');
    capBtn.type = 'button';
    capBtn.className = 'btn-primary btn-sm';
    capBtn.style.cssText = 'font-size:11px;padding:3px 8px;';
    capBtn.textContent = '框选复制产线';
    capBtn.title = '在地图上按住左键拖拽框选一段已建产线，自动清洗库存并收藏为可旋转蓝图！';
    capBtn.addEventListener('click', () => {
      this.closeModal();
      g.startBlueprintCaptureMode?.();
    });
    bar.appendChild(capBtn);

    const savedList = Array.isArray(g.customBlueprints) ? g.customBlueprints : [];
    lbl.textContent = `自定义蓝图 (${savedList.length})：`;
    if (savedList.length === 0) {
      const empty = document.createElement('span');
      empty.style.cssText = 'font-size:11px;color:var(--text-muted);';
      empty.textContent = '尚无收藏蓝图（框选复制现有产线后支持按 T 90°旋转并一键批量铺设）';
      bar.appendChild(empty);
    } else {
      const listWrap = document.createElement('div');
      listWrap.className = 'custom-bp-list';
      for (const bp of savedList) {
        if (!bp || typeof bp !== 'object') continue;
        const chip = document.createElement('div');
        chip.className = 'custom-bp-chip';
        const bpW = this._safeInt(bp.width, 1);
        const bpH = this._safeInt(bp.height, 1);
        const costTxt = Object.entries(bp.totalCost || {}).map(([k, v]) => `${ITEMS[k]?.name || k}×${this._safeInt(v, 0)}`).join(' ');
        const placeBtn = document.createElement('button');
        placeBtn.type = 'button';
        placeBtn.textContent = `${bp.name || '自定义产线'} (${bpW}×${bpH})`;
        placeBtn.title = `点击铺设（含 ${bp.items?.length || 0} 座建筑，铺设中按 T 顺时针旋转 90°）\n总建材：${costTxt}`;
        placeBtn.addEventListener('click', () => {
          this.closeModal();
          g.selectCustomBlueprint?.(bp);
        });

        const rotBtn = document.createElement('button');
        rotBtn.type = 'button';
        rotBtn.textContent = '↻';
        rotBtn.title = '将此收藏蓝图顺时针旋转 90° 并保存';
        rotBtn.addEventListener('click', () => {
          const rot = Blueprints.rotateBlueprint?.(bp);
          if (rot) {
            Blueprints.saveCustomBlueprint?.(g, rot);
            g.audio?.play?.('click');
            this.renderModal();
          }
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.textContent = '×';
        delBtn.style.color = '#fca5a5';
        delBtn.title = `删除蓝图【${bp.name || '自定义产线'}】`;
        delBtn.addEventListener('click', () => {
          Blueprints.deleteCustomBlueprint?.(g, bp.id);
          g.audio?.play?.('click');
          this.renderModal();
        });

        chip.append(placeBtn, rotBtn, delBtn);
        listWrap.appendChild(chip);
      }
      bar.appendChild(listWrap);
    }
    return bar;
  }

  _renderBuildBody(bodyEl, tab) {
    return renderGraphicalBuildVault(this, bodyEl, tab);
  }

  _renderBuildBodyLegacyUnused(bodyEl, tab) {
    const g = this.game;
    const tp = g.factoryThroughput || { itemsPerMin: 0, deliveredPerMin: 0, beltMovesPerMin: 0, activeMachines: 0, droneCount: 0 };
    const delivered = Math.round(tp.deliveredPerMin ?? tp.itemsPerMin ?? 0);
    const beltMoves = Math.round(tp.beltMovesPerMin ?? tp.itemsPerMin ?? 0);
    if (tab === 'factory' || tp.activeMachines > 0 || tp.droneCount > 0) {
      const tpBar = document.createElement('div');
      tpBar.className = 'factory-throughput-bar';
      tpBar.innerHTML = `
        <span><b>天工灵网实时产线监测</b></span>
        <div class="throughput-metrics">
          <span class="throughput-pill" title="真正完成冶炼/装配并入库的成品速率">真实入库 ${delivered} 件/分</span>
          <span class="throughput-pill" title="传送带与无人机搬运节拍">搬运 ${beltMoves} 次/分</span>
          <span class="throughput-pill">机器 ${tp.activeMachines || 0} 台</span>
          <span class="throughput-pill">无人机 ${tp.droneCount || 0} 架</span>
          <span class="throughput-pill ${g.power.use > g.power.gen ? 'warn' : ''}">电网 ${Number((Number(g.power.gen) || 0).toFixed(1))}/${Number((Number(g.power.use) || 0).toFixed(1))}kW</span>
        </div>
      `;
      const reliefInfo = typeof Strategy.canClaimTutorialReliefKit === 'function'
        ? Strategy.canClaimTutorialReliefKit(g)
        : { canClaim: false };
      if (reliefInfo?.canClaim) {
        const reliefBtn = document.createElement('button');
        reliefBtn.className = 'btn-secondary btn-sm';
        reliefBtn.textContent = '领教学器材';
        reliefBtn.title = '工业引导缺料时免费补发教学钻机、传送带与基础木石';
        reliefBtn.addEventListener('click', () => {
          Strategy.claimTutorialReliefKit(g);
          this.renderModal();
        });
        tpBar.appendChild(reliefBtn);
      }
      bodyEl.appendChild(tpBar);
    }

    // v2.8 城防页签顶部：护山大阵总控面板（阵型切换 / 电池充能 / 续阵匣 / 配电优先级）
    if (tab === 'defense') {
      const fBox = this._createFormationControlBox();
      if (fBox) bodyEl.appendChild(fBox);
    }

    // v2.8 天工产线页签：60 秒产销分析与瓶颈一键跳转 + 自定义蓝图复制/旋转/收藏
    if (tab === 'factory') {
      const anPanel = this._createFactoryAnalyticsPanel();
      if (anPanel) bodyEl.appendChild(anPanel);
      bodyEl.appendChild(this._createCustomBlueprintsBar());
    }

    // v2.9 山腹洞府共鸣工坊 + 洞府破境大典（严格渐进隐藏：未解锁零渲染）
    if (tab === 'factory' || tab === 'colony') {
      const cavePanel = this._createCaveResonancePanel();
      if (cavePanel) bodyEl.appendChild(cavePanel);
    }

    // v2.5 一键产线蓝图模组（天工灵枢产线页签顶部紧凑 3 键快捷条）
    const stampsList = Object.values(Factory.FACTORY_STAMPS || {});
    if (tab === 'factory' && stampsList.length > 0) {
      const strip = document.createElement('div');
      strip.className = 'stamps-strip';
      const label = document.createElement('span');
      label.style.cssText = 'font-size:11.5px;font-weight:700;color:var(--gold);margin-right:4px;';
      label.textContent = '一键产线模组：';
      strip.appendChild(label);

      for (const st of stampsList) {
        const locked = !g._devGodMode && st.reqTech && !g.hasTech(st.reqTech);
        const reqName = st.reqTech ? (TECHS.find(t => t.id === st.reqTech)?.name || st.reqTech) : '';
        const costTxt = Object.entries(st.totalCost || {})
          .map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`)
          .join(' ');
        const btn = document.createElement('button');
        btn.className = 'stamp-btn';
        if (locked) btn.style.opacity = '0.68';
        btn.title = `${st.desc}\n总耗材：${costTxt}${locked ? `\n（需先研究科技：${reqName}）` : ''}`;
        btn.textContent = `${st.name}`;
        btn.addEventListener('click', () => {
          if (locked) {
            g.audio.play('click');
            g.toast(`请先在【演化三大树 K】研究科技【${reqName}】，即可一键铺设【${st.name}】！`, 'warn');
            return;
          }
          g.activeBlueprint = null;
          g.blueprintCaptureBox = null;
          g.buildSelection = `__stamp__:${st.id}`;
          this.closeModal();
          g.audio.play('click');
          g.toast(`已选定一键模组【${st.name}】，左键点击空旷平地（钻机位可直对矿脉）即可整线落地！`, 'good');
        });
        strip.appendChild(btn);
      }
      bodyEl.appendChild(strip);
    }

    // 宗门风水评级卡片（在殿宇与薪火农耕页签清晰展示布局加成与重工降噪提示）
    if (tab === 'colony' || tab === 'survival') {
      const fsCard = this._createFengshuiCard();
      if (fsCard) bodyEl.appendChild(fsCard);

      // v3.9.0 宗门要职与敕令（极简墨灰面板，零彩虹边框与零Emoji）
      const fortressCard = this._createNoblesMandatesCard();
      if (fortressCard) bodyEl.appendChild(fortressCard);
    }

    const surfW = g.worlds?.surface;
    const roomsList = Array.isArray(surfW?.multiBlockRooms) ? surfW.multiBlockRooms : [];
    const arraysList = Array.isArray(surfW?.spiritArrays) ? surfW.spiritArrays : [];
    const roomCounts = { bedroom: 0, workshop: 0, storage_hall: 0, pasture: 0 };
    for (const rm of roomsList) {
      if (rm?.type && Object.hasOwn(roomCounts, rm.type)) roomCounts[rm.type] += 1;
    }
    const builtSummaries = [];
    if (roomCounts.bedroom > 0) builtSummaries.push(`厢房 ${roomCounts.bedroom}`);
    if (roomCounts.workshop > 0) builtSummaries.push(`工坊 ${roomCounts.workshop}`);
    if (roomCounts.storage_hall > 0) builtSummaries.push(`大库 ${roomCounts.storage_hall}`);
    if (roomCounts.pasture > 0) builtSummaries.push(`牧场 ${roomCounts.pasture}`);
    if (arraysList.length > 0) builtSummaries.push(`聚灵大阵 ${arraysList.length}`);

    const guideStrip = document.createElement('div');
    guideStrip.className = 'build-multiblock-guide';
    guideStrip.style.cssText = 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:7px 10px;margin-bottom:10px;border-radius:6px;background:#1b212c;border:1px solid rgba(226,180,88,0.24);font-size:11.5px;color:#cbd5e1;';
    guideStrip.innerHTML = `
      <span><b style="color:#e2b458;">自由成房 / 结阵指引：</b>墙体+门围合封闭空间自动成 <b>厢房(+45%休整) / 工坊(+30%加工) / 大库</b> · 围栏+食槽成 <b>灵兽牧场(+50%驯兽)</b> · 四角立 4 根 <b>聚灵阵柱</b> 自动激活 <b>聚灵大阵(2×修炼)</b></span>
      ${builtSummaries.length ? `<span class="badge-tag mono" style="border-color:rgba(78,205,196,0.45);color:#7fe3da;">已建成：${builtSummaries.join(' · ')}</span>` : ''}
    `;
    bodyEl.appendChild(guideStrip);

    // v3.4.0 宗门划区快捷启动栏（点击直接收起弹窗在地图拖拽落区）
    const zoneBar = document.createElement('div');
    zoneBar.className = 'zone-toolbar';
    zoneBar.style.marginBottom = '10px';
    const zLbl = document.createElement('span');
    zLbl.style.cssText = 'font-size:11.5px;font-weight:700;color:#e9c46a;margin-right:4px;';
    zLbl.textContent = '宗门拖拽划区 [Z]：';
    zoneBar.appendChild(zLbl);
    for (const [zk, label] of [['growing', '种植区'], ['stockpile', '储存区'], ['home', '家园区'], ['harvest_mine', '采伐区'], ['clear', '清除区域']]) {
      const zb = document.createElement('button');
      zb.type = 'button';
      zb.className = `zone-btn ${g.activeZoneTool === zk ? 'active' : ''}`;
      zb.dataset.zone = zk;
      zb.textContent = label;
      zb.addEventListener('click', () => {
        this.closeModal();
        g.setZoneTool(zk);
      });
      zoneBar.appendChild(zb);
    }
    bodyEl.appendChild(zoneBar);

    const list = Object.values(BUILDINGS).filter(b => {
      if (b.hostileOnly) return false;
      if (b.minUnlock && !g._devGodMode && !g.isUnlocked(b.minUnlock)) return false;
      return tab === 'survival' ? (b.cat === 'survival' || b.cat === 'farming') : b.cat === tab;
    });
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;';
    bar.innerHTML = `<span style="color:var(--text-muted);font-size:12px;">选定建筑后在地图左键放置（多格建筑标有 <b>W×H</b> 占地），按 <b>T</b> 旋转方向，<b>右键</b>退出建造。</span>`;
    const demBtn = document.createElement('button');
    demBtn.className = 'btn-danger btn-sm';
    demBtn.textContent = '拆除建筑';
    demBtn.addEventListener('click', () => {
      g.activeBlueprint = null;
      g.blueprintCaptureBox = null;
      g.buildSelection = '__demolish__';
      this.closeModal();
      g.toast('已进入拆除模式：左键点击我方建筑（多格建筑任一格均可）拆除并返还一半材料', 'warn');
    });
    bar.appendChild(demBtn);
    bodyEl.appendChild(bar);

    const grid = document.createElement('div');
    grid.className = 'card-grid';
    for (const b of list) {
      const locked = b.reqTech && !g.hasTech(b.reqTech);
      const reqName = b.reqTech ? (TECHS.find(t => t.id === b.reqTech)?.name || b.reqTech) : '';
      const sizeW = Math.max(1, Math.floor(Number(b.sizeW) || 1));
      const sizeH = Math.max(1, Math.floor(Number(b.sizeH) || 1));
      const isMultiTile = sizeW > 1 || sizeH > 1;
      const card = document.createElement('div');
      card.className = `item-card item-card-compact ${!locked ? '' : 'locked'}`;
      card.title = `${b.name}${isMultiTile ? `（${sizeW}×${sizeH} 多格建筑）` : ''}：${b.desc || ''}`;
      const bPills = [];
      if (isMultiTile) bPills.push(`<span class="compact-pill mono" style="border:1px solid rgba(226,180,88,0.45);color:#e2b458;background:rgba(226,180,88,0.12);">${sizeW}×${sizeH}</span>`);
      if (b.powerGen) bPills.push(`<span class="compact-pill" style="color:#86efac;">+${b.powerGen}W</span>`);
      if (b.powerUse) bPills.push(`<span class="compact-pill" style="color:#fbbf24;">-${b.powerUse}W</span>`);
      if (b.hp) bPills.push(`<span class="compact-pill">耐久${b.hp}</span>`);
      if (b.dmg) bPills.push(`<span class="compact-pill" style="color:#fca5a5;">攻${b.dmg}</span>`);
      if (b.light) bPills.push(`<span class="compact-pill" style="color:#fde047;">照明</span>`);
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._pxIconHtml(b.id, b.icon, 'px-icon')} ${b.name}</span>
          <div class="compact-stat-line">${bPills.join('')}</div>
        </div>
        <div class="cost-row">${this._costHtml(b.cost)}</div>
      `;
      const btn = document.createElement('button');
      if (locked) {
        btn.className = 'btn-secondary btn-sm';
        btn.disabled = true;
        btn.textContent = `需科技：${reqName}`;
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.textContent = isMultiTile ? `选定营造 (${sizeW}×${sizeH})` : '选定营造';
        btn.addEventListener('click', () => {
          g.activeBlueprint = null;
          g.blueprintCaptureBox = null;
          g.buildSelection = b.id;
          this.closeModal();
          const rotLbl = this._getKeybindLabel?.('rotateBuild', 'T') || 'T';
          g.toast(`已选择营造【${b.name}】${isMultiTile ? `（需 ${sizeW}×${sizeH} 空地）` : ''}，左键放置，按 ${rotLbl} 旋转`);
        });
      }
      card.appendChild(btn);
      grid.appendChild(card);
    }
    bodyEl.appendChild(grid);
  }

  _costHtmlRich(cost) {
    const g = this.game;
    return Object.entries(cost || {}).map(([k, v]) => {
      const have = Math.floor(g.inv?.[k] || 0);
      const ok = have >= v;
      const name = ITEMS[k]?.name || k;
      return `<span class="${ok ? 'cost-chip-ok' : 'cost-chip-lack'}" title="${name}：当前拥有 ${have}，单次需要 ${v}">${this._pxIconHtml(k, ITEMS[k]?.icon || '', 'px-icon-sm')} ${name} ${have}/${v}</span>`;
    }).join('');
  }

  _createLoadoutBar() {
    const g = this.game;
    const bar = document.createElement('div');
    bar.className = 'loadout-bar';
    const title = document.createElement('span');
    title.className = 'loadout-bar-title';
    title.textContent = '一键配装预设：';
    bar.appendChild(title);

    const labels = ['配装一', '配装二', '配装三'];
    for (let i = 0; i < 3; i++) {
      const preset = g.loadoutPresets?.[i] || null;
      const grp = document.createElement('div');
      grp.className = 'loadout-slot-group';

      const applyBtn = document.createElement('button');
      applyBtn.className = 'loadout-apply-btn';
      applyBtn.disabled = !preset;
      const wName = preset ? (EQUIPMENT.weapons[preset.weapon]?.name || preset.weapon) : '';
      applyBtn.textContent = preset ? `${labels[i]} · ${wName.slice(0, 4)}` : `${labels[i]} (空)`;
      applyBtn.title = preset
        ? `点击一键换装：武器 ${wName} / 护甲 ${EQUIPMENT.armors[preset.armor]?.name || '无'} / 法宝 ${EQUIPMENT.relics[preset.relic]?.name || '无'}${preset.scrolls?.length ? ` / 卷轴×${preset.scrolls.length}` : ''}`
        : `尚未保存，点击右侧「存」记录当前全身装备与快捷栏卷轴`;
      applyBtn.addEventListener('click', () => {
        if (g.applyLoadoutPreset(i)) this.renderModal();
      });

      const saveBtn = document.createElement('button');
      saveBtn.className = 'loadout-save-btn';
      saveBtn.textContent = '存';
      saveBtn.title = `将当前穿戴的武器、护甲、法宝与快捷栏卷轴存入【${labels[i]}】`;
      saveBtn.addEventListener('click', () => {
        g.saveLoadoutPreset(i);
        this.renderModal();
      });

      grp.append(applyBtn, saveBtn);
      bar.appendChild(grp);
    }
    return bar;
  }

  _renderCraftBody(bodyEl, tab) {
    return renderGraphicalCraftForge(this, bodyEl, tab);
  }

  _renderCraftBodyLegacyUnused(bodyEl, tab) {
    const g = this.game;
    if (tab === 'weapons' || tab === 'armors') {
      bodyEl.appendChild(this._createLoadoutBar());
    }
    const grid = document.createElement('div');
    grid.className = 'card-grid';

    if (tab === 'recipes') {
      const favSet = new Set(Array.isArray(g.favoriteRecipes) ? g.favoriteRecipes : []);
      const maxBatchOf = (r) => {
        const entries = Object.entries(r.in || {});
        if (entries.length === 0) return 1;
        let m = 999;
        for (const [k, v] of entries) {
          m = Math.min(m, Math.floor((g.inv?.[k] || 0) / Math.max(1, v)));
        }
        return Math.max(0, m);
      };

      const visibleRecipes = RECIPES.filter(r => !(r.minUnlock && !g._devGodMode && !g.isUnlocked(r.minUnlock)));
      const countsByCat = Object.create(null);
      for (const k of ITEM_CATEGORY_ORDER) countsByCat[k] = 0;
      for (const r of visibleRecipes) {
        const rc = getRecipeCategory(r);
        countsByCat[rc] = (countsByCat[rc] || 0) + 1;
      }
      if (this.craftRecipeFilter !== 'all' && !ITEM_CATEGORY_ORDER.includes(this.craftRecipeFilter)) {
        this.craftRecipeFilter = 'all';
      }

      const filterBar = document.createElement('div');
      filterBar.className = 'recipe-filter-bar';
      const craftableCount = visibleRecipes.filter(r => !(r.reqTech && !g.hasTech(r.reqTech)) && maxBatchOf(r) >= 1).length;
      filterBar.innerHTML = `<span style="font-size:12px;color:var(--text-muted);">当前可炼制 <b class="mono" style="color:var(--neon-cyan)">${craftableCount}</b> 项配方</span>`;
      const favToggle = document.createElement('button');
      favToggle.className = `btn-sm ${this.recipeFavOnly ? 'btn-primary' : 'btn-secondary'}`;
      favToggle.textContent = `只看收藏 (${favSet.size})`;
      favToggle.addEventListener('click', () => {
        this.recipeFavOnly = !this.recipeFavOnly;
        g.audio.play('click');
        this.renderModal();
      });
      filterBar.appendChild(favToggle);
      bodyEl.appendChild(filterBar);

      // 8 大类筛选条（与背包/仓库/灵市 100% 统一）
      const catBar = this._buildCategoryBar(this.craftRecipeFilter, countsByCat, (nextCat) => {
        this.craftRecipeFilter = nextCat;
        g.audio?.play?.('click');
        this.renderModal();
      });
      catBar.style.marginBottom = '10px';
      bodyEl.appendChild(catBar);

      const ordered = [...visibleRecipes]
        .filter(r => (!this.recipeFavOnly || favSet.has(r.id)) && (this.craftRecipeFilter === 'all' || getRecipeCategory(r) === this.craftRecipeFilter))
        .sort((a, b) => (favSet.has(b.id) ? 1 : 0) - (favSet.has(a.id) ? 1 : 0));

      if (ordered.length === 0) {
        bodyEl.insertAdjacentHTML('beforeend', '<div class="inv2-empty-state">当前分类下暂无可显示配方</div>');
        return;
      }

      const doBatchCraft = (r, times) => {
        const qty = Math.max(1, Math.min(times, maxBatchOf(r)));
        if (qty < 1 || maxBatchOf(r) < 1) {
          g.toast('材料不足，请查看红色缺料项', 'warn');
          return;
        }
        const onCraftRes = (result) => {
          if (!result?.ok) {
            g.toast(result?.reason === 'host_only' ? '请由掌门主持炼制' : '未能成炉，材料已保留', 'warn');
            return;
          }
          const { critDouble, outMult: craftMult = 1, protoRes } = result;
          g.audio.play('harvest');
          const outTxt = Object.entries(r.out).map(([k, v]) => `${ITEMS[k]?.name || k}×${v * qty * craftMult}`).join(' ');
          g.toast(`炼制完成 (×${qty})${critDouble ? '【百工双成暴击！】' : ''}：${outTxt}${protoRes?.discovered ? ' · 首次顿悟 +10科研/+12道心' : ''}`, 'good');
          evaluateTutorial(g);
          this.renderModal();
        };
        if (g.multiplayer?.connected && !g.multiplayer.isHost) {
          const rpcRes = NetAuthority.dispatchCommand(g, 'fusion:craft', { recipeId: r.id, qty, inputs: r.in }, { onAck: onCraftRes });
          if (!rpcRes?.ok) onCraftRes(rpcRes);
          return;
        }
        onCraftRes(SandboxFusion.craftRecipe(g, r.id, qty));
      };

      const makeRecipeCard = (r) => {
        const locked = r.reqTech && !g.hasTech(r.reqTech);
        const isFav = favSet.has(r.id);
        const maxC = locked ? 0 : maxBatchOf(r);
        const firstOut = Object.keys(r.out)[0];
        const catId = getRecipeCategory(r);
        const card = document.createElement('div');
        card.className = `item-card item-card-compact ${isFav ? 'unlocked' : ''}`;
        card.title = `${r.name}：${r.desc || ITEMS[firstOut]?.desc || ''}`;
        const outTxt = Object.entries(r.out).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join(' ');
        card.innerHTML = `
          <div class="item-card-head">
            <span class="item-card-title">${this._pxIconHtml(firstOut, ITEMS[firstOut]?.icon || '', 'px-icon')} ${this._esc(r.name)}</span>
            <div style="display:flex;align-items:center;gap:4px;">
              ${this._catBadgeHtml(catId)}
              <button type="button" class="recipe-fav-btn ${isFav ? 'fav' : ''}" title="${isFav ? '取消收藏' : '收藏置顶'}">${isFav ? '' : ''}</button>
            </div>
          </div>
          <div class="compact-one-line" style="color:var(--text-muted);">${this._esc(outTxt)}${r.desc ? ` · ${this._esc(r.desc)}` : ''}</div>
          <div class="cost-row">${this._costHtmlRich(r.in)}</div>
        `;
        card.querySelector('.recipe-fav-btn')?.addEventListener('click', () => {
          g.toggleFavoriteRecipe(r.id);
          this.renderModal();
        });
        if (locked) {
          const btn = document.createElement('button');
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true;
          btn.textContent = `需科技：${TECHS.find(t => t.id === r.reqTech)?.name || r.reqTech}`;
          card.appendChild(btn);
        } else {
          const row = document.createElement('div');
          row.className = 'craft-batch-row';
          const b1 = document.createElement('button');
          b1.className = 'btn-primary btn-sm';
          b1.disabled = maxC < 1;
          b1.textContent = '炼制 ×1';
          b1.addEventListener('click', () => doBatchCraft(r, 1));

          const b5 = document.createElement('button');
          b5.className = 'btn-secondary btn-sm';
          b5.disabled = maxC < 5;
          b5.textContent = '×5';
          b5.addEventListener('click', () => doBatchCraft(r, 5));

          const bAll = document.createElement('button');
          bAll.className = 'btn-secondary btn-sm';
          bAll.disabled = maxC < 1;
          bAll.textContent = maxC > 0 ? `全部(${maxC})` : '缺料';
          bAll.addEventListener('click', () => doBatchCraft(r, maxC));

          row.append(b1, b5, bAll);
          card.appendChild(row);
        }
        return card;
      };

      if (this.craftRecipeFilter === 'all') {
        for (const catId of ITEM_CATEGORY_ORDER) {
          const groupList = ordered.filter(r => getRecipeCategory(r) === catId);
          if (groupList.length === 0) continue;
          const meta = ITEM_CATEGORY_META[catId];
          const sec = document.createElement('section');
          sec.className = 'inv-group-section';
          const hdr = document.createElement('div');
          hdr.className = 'inv-group-header';
          hdr.style.setProperty('--cat-color', meta.color);
          hdr.innerHTML = `<span>${this._esc(meta.label)}</span><span class="inv-group-count">${groupList.length}</span>`;
          const gGrid = document.createElement('div');
          gGrid.className = 'card-grid';
          for (const r of groupList) gGrid.appendChild(makeRecipeCard(r));
          sec.append(hdr, gGrid);
          bodyEl.appendChild(sec);
        }
      } else {
        for (const r of ordered) grid.appendChild(makeRecipeCard(r));
        bodyEl.appendChild(grid);
      }
      return;
    } else if (tab === 'weapons') {
      for (const w of Object.values(EQUIPMENT.weapons)) {
        const owned = g.ownedEquip.includes(w.id);
        const equipped = g.player.weapon === w.id;
        const locked = w.reqTech && !g.hasTech(w.reqTech);
        const affInfo = owned && typeof Config.getEquipAffixInfo === 'function'
          ? Config.getEquipAffixInfo(g, w.id)
          : null;
        const safeMult = Number.isFinite(Number(affInfo?.bonusMult))
          ? Number(affInfo.bonusMult)
          : (Number.isFinite(Number(affInfo?.rarityDef?.mult)) ? Number(affInfo.rarityDef.mult) : 1);
        const rarColor = affInfo?.rarityDef?.color || '#cbd5e1';
        const rarBg = affInfo?.rarityDef?.bg || 'rgba(203,213,225,0.12)';
        const rarName = affInfo?.rarityDef?.name || '凡品';
        const validRarity = ['spirit', 'immortal', 'primordial'].includes(affInfo?.rarity) ? affInfo.rarity : '';
        const rarityCls = validRarity ? `rarity-${validRarity}` : '';
        const effDmg = affInfo ? Math.round(w.dmg * safeMult) : w.dmg;
        const card = document.createElement('div');
        card.className = `item-card item-card-compact ${equipped ? 'active-card' : owned ? 'unlocked' : ''} ${rarityCls}`;
        card.title = `${w.name}：${w.desc || ''}`;
        card.innerHTML = `
          <div class="item-card-head">
            <span class="item-card-title">${this._pxIconHtml(w.id, w.icon, 'px-icon')} ${w.name}</span>
            <div class="compact-stat-line">
              <span class="compact-pill" style="color:#fca5a5;">${effDmg}</span>
              ${w.range ? `<span class="compact-pill">${w.range}</span>` : ''}
            </div>
          </div>
          ${affInfo ? `
            <div class="reforge-affix-row">
              <span class="rarity-pill" style="color:${rarColor};background:${rarBg}">${this._esc(rarName)} ${safeMult.toFixed(2)}×</span>
              <span class="affix-pill" title="${this._esc(affInfo.affixDef?.desc || '')}">${this._esc(affInfo.affixDef?.name || '灵纹')}</span>
            </div>
          ` : ''}
          ${!owned ? `<div class="cost-row">${this._costHtml(w.cost)}</div>` : ''}
        `;
        const btn = document.createElement('button');
        if (equipped) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true; btn.textContent = '已装备';
        } else if (owned) {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '装备';
          btn.addEventListener('click', () => {
            if (typeof g.selectAndEquipWeapon === 'function') g.selectAndEquipWeapon(w.id);
            else { g.player.weapon = w.id; g.audio.play('click'); }
            this.renderModal();
          });
        } else if (locked) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true;
          btn.textContent = `需科技：${TECHS.find(t => t.id === w.reqTech)?.name}`;
        } else {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '锻造并装备';
          btn.addEventListener('click', () => {
            if (!g.consumeCost(w.cost)) { g.toast('锻造材料不足', 'warn'); return; }
            g.ownedEquip.push(w.id);
            if (typeof g.selectAndEquipWeapon === 'function') g.selectAndEquipWeapon(w.id);
            else { g.player.weapon = w.id; g.syncBackpack?.(); }
            g.stats.craftsDone = (g.stats.craftsDone || 0) + 1;
            g.audio.play('gong');
            g.toast(`锻造并装备【${w.name}】`, 'good');
            evaluateTutorial(g);
            this.renderModal();
          });
        }
        if (owned && typeof Config.rollEquipmentAffix === 'function') {
          const pair = document.createElement('div');
          pair.className = 'equip-btn-pair';
          const cost = Config.getReforgeCost?.(g, w.id) || { iron: 3, credits: 45 };
          const rfBtn = document.createElement('button');
          rfBtn.className = 'btn-reforge btn-sm';
          rfBtn.textContent = '淬炼';
          rfBtn.title = `灵火淬炼：消耗 精铁锭×${cost.iron} + 灵石币×${cost.credits} 随机重铸品质（凡/灵/仙/洪荒）与实战词条`;
          rfBtn.addEventListener('click', () => {
            const res = Config.rollEquipmentAffix(g, w.id);
            if (res?.ok) {
              g.syncBackpack?.();
              this.renderModal();
            }
          });
          pair.append(btn, rfBtn);
          if ((g.inv?.void_pearl || 0) >= 1) {
            const pearlBtn = document.createElement('button');
            pearlBtn.className = 'btn-reforge btn-sm';
            pearlBtn.style.cssText = 'flex:0 0 auto;border-color:#c084fc;';
            pearlBtn.textContent = '保仙';
            pearlBtn.title = `额外消耗 1 枚【沧海灵珠】+ ${cost.iron}铁/${cost.credits}币，必出仙品或洪荒品质！`;
            pearlBtn.addEventListener('click', () => {
              const res = Config.rollEquipmentAffix(g, w.id, null, { useVoidPearl: true });
              if (res?.ok) {
                g.syncBackpack?.();
                this.renderModal();
              }
            });
            pair.appendChild(pearlBtn);
          }
          card.appendChild(pair);
        } else {
          card.appendChild(btn);
        }
        grid.appendChild(card);
      }
    } else if (tab === 'armors') {
      const entries = [
        ...Object.values(EQUIPMENT.armors).map(x => ({ ...x, slot: 'armor' })),
        ...Object.values(EQUIPMENT.relics).map(x => ({ ...x, slot: 'relic' })),
      ];
      for (const a of entries) {
        const owned = g.ownedEquip.includes(a.id);
        const equipped = (a.slot === 'armor' ? g.player.armor : g.player.relic) === a.id;
        const locked = a.reqTech && !g.hasTech(a.reqTech);
        const affInfo = owned && typeof Config.getEquipAffixInfo === 'function'
          ? Config.getEquipAffixInfo(g, a.id)
          : null;
        const safeMult = Number.isFinite(Number(affInfo?.bonusMult))
          ? Number(affInfo.bonusMult)
          : (Number.isFinite(Number(affInfo?.rarityDef?.mult)) ? Number(affInfo.rarityDef.mult) : 1);
        const rarColor = affInfo?.rarityDef?.color || '#cbd5e1';
        const rarBg = affInfo?.rarityDef?.bg || 'rgba(203,213,225,0.12)';
        const rarName = affInfo?.rarityDef?.name || '凡品';
        const validRarity = ['spirit', 'immortal', 'primordial'].includes(affInfo?.rarity) ? affInfo.rarity : '';
        const rarityCls = validRarity ? `rarity-${validRarity}` : '';
        const card = document.createElement('div');
        card.className = `item-card item-card-compact ${equipped ? 'active-card' : owned ? 'unlocked' : ''} ${rarityCls}`;
        card.title = `${a.name}：${a.desc || ''}`;
        card.innerHTML = `
          <div class="item-card-head"><span class="item-card-title">${this._pxIconHtml(a.id, a.icon, 'px-icon')} ${a.name}</span><span class="badge-tag">${a.slot === 'armor' ? `${a.def} +${a.hpBonus}` : '法宝'}</span></div>
          ${affInfo ? `
            <div class="reforge-affix-row">
              <span class="rarity-pill" style="color:${rarColor};background:${rarBg}">${this._esc(rarName)} ${safeMult.toFixed(2)}×</span>
              <span class="affix-pill" title="${this._esc(affInfo.affixDef?.desc || '')}">${this._esc(affInfo.affixDef?.name || '灵纹')}</span>
            </div>
          ` : ''}
          ${!owned ? `<div class="cost-row">${this._costHtml(a.cost)}</div>` : ''}
        `;
        const btn = document.createElement('button');
        if (equipped) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true; btn.textContent = '[已成] 已穿戴';
        } else if (owned) {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '穿戴';
          btn.addEventListener('click', () => {
            if (a.slot === 'armor') g.player.armor = a.id; else g.player.relic = a.id;
            g.audio.play('click'); this.renderModal();
          });
        } else if (locked) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true;
          btn.textContent = `需科技：${TECHS.find(t => t.id === a.reqTech)?.name}`;
        } else {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '炼制并穿戴';
          btn.addEventListener('click', () => {
            if (!g.consumeCost(a.cost)) { g.toast('材料不足！', 'warn'); return; }
            g.ownedEquip.push(a.id);
            if (a.slot === 'armor') g.player.armor = a.id; else g.player.relic = a.id;
            g.stats.craftsDone = (g.stats.craftsDone || 0) + 1;
            g.audio.play('gong');
            g.toast(`获得并穿戴【${a.name}】！`, 'good');
            evaluateTutorial(g);
            this.renderModal();
          });
        }
        if (owned && typeof Config.rollEquipmentAffix === 'function') {
          const pair = document.createElement('div');
          pair.className = 'equip-btn-pair';
          const cost = Config.getReforgeCost?.(g, a.id) || { iron: 3, credits: 45 };
          const rfBtn = document.createElement('button');
          rfBtn.className = 'btn-reforge btn-sm';
          rfBtn.textContent = '淬炼';
          rfBtn.title = `灵火淬炼：消耗 精铁锭×${cost.iron} + 灵石币×${cost.credits} 随机重铸品质（凡/灵/仙/洪荒）与护体词条`;
          rfBtn.addEventListener('click', () => {
            const res = Config.rollEquipmentAffix(g, a.id);
            if (res?.ok) {
              g.syncBackpack?.();
              this.renderModal();
            }
          });
          pair.append(btn, rfBtn);
          if ((g.inv?.void_pearl || 0) >= 1) {
            const pearlBtn = document.createElement('button');
            pearlBtn.className = 'btn-reforge btn-sm';
            pearlBtn.style.cssText = 'flex:0 0 auto;border-color:#c084fc;';
            pearlBtn.textContent = '保仙';
            pearlBtn.title = `额外消耗 1 枚【沧海灵珠】+ ${cost.iron}铁/${cost.credits}币，必出仙品或洪荒品质！`;
            pearlBtn.addEventListener('click', () => {
              const res = Config.rollEquipmentAffix(g, a.id, null, { useVoidPearl: true });
              if (res?.ok) {
                g.syncBackpack?.();
                this.renderModal();
              }
            });
            pair.appendChild(pearlBtn);
          }
          card.appendChild(pair);
        } else {
          card.appendChild(btn);
        }
        grid.appendChild(card);
      }
    } else if (tab === 'bag') {
      const usable = Object.entries(ITEMS).filter(([id, def]) =>
        (g.inv[id] || 0) >= 1 && (typeof g.isItemUsable === 'function'
          ? g.isItemUsable(id)
          : (def.hunger || def.hp || def.qi || def.sanity || def.cult || def.moodAll || def.cureBleed || def.cureInfect || def.cat === 'boss' || id === 'formation_patch_box' || id === 'battery'))
      );
      if (usable.length === 0) {
        bodyEl.innerHTML = '<p style="color:var(--text-muted)">暂无可直接服用的食物、丹药、续阵匣、聚灵电池或召魔符。</p>';
        return;
      }
      for (const [id, def] of usable) {
        const card = document.createElement('div');
        card.className = 'item-card';
        const effs = [];
        if (def.hp) effs.push(`气血+${def.hp}`);
        if (def.hunger) effs.push(`饱食+${def.hunger}`);
        if (def.sanity) effs.push(`道心+${def.sanity}`);
        if (def.qi) effs.push(`灵气+${def.qi}`);
        if (def.cult) effs.push(`修为+${def.cult}`);
        if (def.moodAll) effs.push(`全宗心情+${def.moodAll}`);
        if (def.cureBleed) effs.push('止血');
        if (def.cureInfect) effs.push('根治尸毒');
        if (def.cat === 'boss') effs.push('在附近召唤【青铜古煞王】');
        if (id === 'formation_patch_box') effs.push('瞬修受损/断阵灵柱并回复 45% 护山阵盾');
        if (id === 'battery') effs.push('燃烧 1~2 颗立即为护山大阵补充 220~440 阵盾');
        const isPastoralDishItem = Object.hasOwn(PASTORAL_DISH_BUFFS, id);
        if (isPastoralDishItem) {
          const pb = PASTORAL_DISH_BUFFS[id];
          effs.push(`增益·${pb.name}(${pb.durationSec}s)`);
        }
        card.innerHTML = `
          <div class="item-card-head"><span class="item-card-title">${this._pxIconHtml(id, def.icon, 'px-icon')} ${this._esc(def.name)}</span><span class="badge-tag">库存 ${Math.floor(g.inv[id])}</span></div>
          <div class="item-card-desc">${this._esc(effs.join(' · '))}</div>
        `;
        const btn = document.createElement('button');
        btn.className = def.cat === 'boss' ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
        btn.textContent = def.cat === 'boss'
          ? '祭出召唤魔主！'
          : id === 'sky_lantern'
            ? '放飞祈福孔明灯'
            : id === 'formation_patch_box'
              ? '启封续阵匣瞬修大阵'
              : id === 'battery'
                ? '紧急为护山大阵充能'
                : isPastoralDishItem
                  ? '享用仙膳'
                  : '服用 / 使用';
        btn.addEventListener('click', () => {
          if (isPastoralDishItem) {
            const onDishRes = (res) => {
              if (res?.ok) {
                const bDef = res.buff || PASTORAL_DISH_BUFFS[id];
                g.audio?.play?.('harvest');
                g.toast?.(`享用【${def.name}】，获得增益【${bDef?.name || '仙膳祝福'}】（${Math.round(bDef?.durationSec || 0)}秒）！`, 'good');
                this.updateHud();
              } else {
                g.toast?.(res?.reason === 'host_only' ? '联机客机暂不可直接享用' : '当前无法享用该仙膳', 'warn');
              }
              this.renderModal();
            };
            if (g.multiplayer?.connected && !g.multiplayer.isHost) {
              const rpcRes = NetAuthority.dispatchCommand(g, 'artisan:consume_dish', {
                itemId: id,
                x: g.player?.x ?? 0,
                y: g.player?.y ?? 0,
                layer: g.activeLayer || 'surface',
              }, { onAck: onDishRes });
              if (!rpcRes?.ok) onDishRes(rpcRes);
              return;
            }
            onDishRes(ArtisanMachines.consumePastoralDish(g, id));
            return;
          }
          g.useConsumable(id);
          if (def.cat === 'boss' || id === 'sky_lantern') this.closeModal(); else this.renderModal();
        });
        card.appendChild(btn);
        grid.appendChild(card);
      }
    }

    bodyEl.appendChild(grid);
  }

  // ===== [K] 三大可视化演化树（科技演化树 / 文明发展阶段树 / 修为大道树 / 国策槽） =====
  _renderTechBody(bodyEl, tab) {
    const g = this.game;

    if (tab === 'tree') {
      renderGraphicalTechConstellation(this, bodyEl);
      return;
    }
    if (tab === 'dao') {
      renderGraphicalMeridianCultivation(this, bodyEl);
      return;
    }
    if (tab === 'era') {
      renderGraphicalEraTimeline(this, bodyEl);
      return;
    }
    if (tab === 'policies' || tab !== 'tree_legacy_unused') {
      renderGraphicalPolicyHall(this, bodyEl);
      return;
    }
    if (tab === 'tree_legacy_unused') {
      const curEra = ERAS[g.era] || ERAS[0];
      const top = document.createElement('div');
      top.className = 'tree-header-bar';
      top.innerHTML = `
        <div>当前纪元：<b style="color:var(--gold)">${curEra.name}</b>（已研 ${g.unlockedTechs.length}/${TECHS.length} 项）</div>
        <div class="tree-legend">
          <span><i class="tree-legend-dot" style="background:var(--gold)"></i>已掌握</span>
          <span><i class="tree-legend-dot" style="background:var(--neon-cyan)"></i>可研究</span>
          <span><i class="tree-legend-dot" style="background:#594126"></i>未解锁</span>
          <b style="color:var(--neon-cyan)">${this._pxIconHtml('science', '', 'px-icon-sm')} ${Math.floor(g.inv.science || 0)} 科研点</b>
        </div>
      `;
      bodyEl.appendChild(top);

      // 计算每个科技节点在 6纪 × 3行 画布中的精准坐标
      const COL_W = 198, NODE_W = 168, NODE_H = 114, ROW_GAP = 132, TOP_PAD = 42, LEFT_PAD = 14;
      const totalW = ERAS.length * COL_W + 20;
      const totalH = TOP_PAD + 3 * ROW_GAP + 14;

      const posMap = {};
      const usedPerEra = {};
      for (const t of TECHS) {
        const e = t.era || 0;
        let row = typeof t.row === 'number' ? t.row : (usedPerEra[e] || 0);
        usedPerEra[e] = Math.max(usedPerEra[e] || 0, row + 1);
        const x = LEFT_PAD + e * COL_W;
        const y = TOP_PAD + row * ROW_GAP;
        posMap[t.id] = { x, y, cx: x + NODE_W / 2, cy: y + NODE_H / 2 };
      }

      const scroll = document.createElement('div');
      scroll.className = 'tech-tree-scroll';
      const stage = document.createElement('div');
      stage.className = 'tech-tree-stage';
      stage.style.width = `${totalW}px`;
      stage.style.height = `${totalH}px`;

      // 纪元列背景与列标题
      for (let e = 0; e < ERAS.length; e++) {
        const era = ERAS[e];
        const colBg = document.createElement('div');
        colBg.className = `era-col-bg ${e === g.era ? 'current' : ''}`;
        colBg.style.left = `${e * COL_W}px`;
        colBg.style.width = `${COL_W}px`;
        stage.appendChild(colBg);

        const head = document.createElement('div');
        head.className = `era-col-head ${e === g.era ? 'current' : e < g.era ? 'passed' : ''}`;
        head.style.left = `${LEFT_PAD + e * COL_W}px`;
        head.style.width = `${NODE_W}px`;
        head.textContent = `${ROMANS[e]} · ${era.name.split('·')[1]?.trim() || era.name}`;
        stage.appendChild(head);
      }

      // SVG 发光贝塞尔曲线连线层
      const svgNS = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(svgNS, 'svg');
      svg.setAttribute('class', 'tree-svg-layer');
      svg.setAttribute('viewBox', `0 0 ${totalW} ${totalH}`);
      for (const t of TECHS) {
        const to = posMap[t.id];
        const toDone = g.unlockedTechs.includes(t.id);
        for (const reqId of (t.reqs || [])) {
          const from = posMap[reqId];
          if (!from || !to) continue;
          const fromDone = g.unlockedTechs.includes(reqId);
          const x1 = from.x + NODE_W;
          const y1 = from.cy;
          const x2 = to.x;
          const y2 = to.cy;
          const dx = Math.max(26, (x2 - x1) * 0.5);
          const path = document.createElementNS(svgNS, 'path');
          path.setAttribute('d', `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`);
          path.setAttribute('fill', 'none');
          if (fromDone && toDone) {
            path.setAttribute('stroke', '#e6bc66');
            path.setAttribute('stroke-width', '3');
          } else if (fromDone) {
            path.setAttribute('stroke', '#57c4ad');
            path.setAttribute('stroke-width', '2.5');
          } else {
            path.setAttribute('stroke', 'rgba(184, 166, 138, 0.3)');
            path.setAttribute('stroke-width', '2');
            path.setAttribute('stroke-dasharray', '5,4');
          }
          svg.appendChild(path);
        }
      }
      stage.appendChild(svg);

      // 科技节点卡片
      for (const t of TECHS) {
        const pos = posMap[t.id];
        const done = g.unlockedTechs.includes(t.id);
        const canReq = (t.reqs || []).every(r => g.unlockedTechs.includes(r));
        const cls = done ? 'done' : canReq ? 'available' : 'locked';
        const node = document.createElement('div');
        node.className = `tech-node ${cls}`;
        node.title = `${t.name}：${t.desc || ''}`;
        node.style.left = `${pos.x}px`;
        node.style.top = `${pos.y}px`;
        const shortDesc = String(t.desc || '');
        node.innerHTML = `
          <div class="tech-node-head">
            <span style="display:inline-flex;align-items:center;gap:4px;">${this._uiIco(done ? 'status_ok' : 'tech', 12)} ${this._esc(t.name)}</span>
          </div>
          <div class="tech-node-desc">${this._esc(shortDesc)}</div>
          <div class="tech-node-foot">
            <span class="tech-cost-pill">${done ? '已掌握' : `科研 ${t.cost}`}</span>
            ${!done && canReq ? `<button class="btn-primary btn-sm" style="padding:2px 8px;font-size:10.5px;">研究</button>` : `<span style="font-size:10px;color:var(--text-muted)">${done ? '完备' : '未前置'}</span>`}
          </div>
        `;
        if (!done && canReq) {
          node.addEventListener('click', () => {
            if (researchTech(g, t.id)) {
              evaluateTutorial(g);
              this.renderModal();
            }
          });
        }
        stage.appendChild(node);
      }

      scroll.appendChild(stage);
      bodyEl.appendChild(scroll);
    } else if (tab === 'era') {
      // Tab 2: 文明发展阶段树（6纪演进里程碑）
      const count = g.unlockedTechs.length;
      const top = document.createElement('div');
      top.className = 'tree-header-bar';
      top.innerHTML = `
        <div>文明演进进度：已掌握 <b style="color:var(--gold)">${count}/${TECHS.length}</b> 项核心科技 · 当前处于 <b style="color:var(--neon-cyan)">${(ERAS[g.era] || ERAS[0]).name}</b></div>
        <div style="font-size:11.5px;color:var(--text-muted)">研究科技即可自动跨越纪元，永久激活全局农商税政红利！</div>
      `;
      bodyEl.appendChild(top);

      // 终极大道：多元宇宙之主（六重天史诗总目标一览）
      const ult = getUltimateQuestStatus(g);
      const ultBox = document.createElement('div');
      ultBox.className = 'ultimate-quest-box';
      ultBox.innerHTML = `
        <div class="ultimate-quest-head">
          <span><b>${this._esc(ult.title)}</b></span>
          <span class="badge-tag">${ult.victory ? '已加冕 · 永恒自由纪元' : `当前第 ${Math.min(ult.stageIndex + 1, ult.total)}/${ult.total} 重天`}</span>
        </div>
        <div class="ultimate-stage-row">
          ${ult.stages.map(s => `
            <div class="ultimate-stage-chip ${s.done ? 'done' : s.current ? 'current' : ''}" title="${this._esc(s.desc)}">
              <div class="us-title">${s.done ? '[已成] ' : ''}${this._esc(s.name)}</div>
              <div class="us-sub">${this._esc(s.progressText || s.desc)}</div>
            </div>
          `).join('')}
        </div>
      `;
      bodyEl.appendChild(ultBox);

      const spine = document.createElement('div');
      spine.className = 'era-spine-wrap';
      for (const era of ERAS) {
        const status = era.id < g.era ? 'passed' : era.id === g.era ? 'current' : 'future';
        const eraTechIds = TECHS.filter(t => t.era === era.id).map(t => t.id);
        const unlocks = [];
        for (const b of Object.values(BUILDINGS)) {
          if (b.reqTech && eraTechIds.includes(b.reqTech)) unlocks.push({ key: b.id, icon: b.icon, name: b.name });
        }
        for (const w of Object.values(EQUIPMENT.weapons)) {
          if (w.reqTech && eraTechIds.includes(w.reqTech)) unlocks.push({ key: w.id, icon: w.icon, name: w.name });
        }
        if (era.id === 0) {
          unlocks.push({ key: 'campfire', icon: '', name: '聚灵篝火' }, { key: 'bed_house', icon: '', name: '青瓦弟子居' }, { key: 'academy', icon: '', name: '天工书院' });
        }
        const el = document.createElement('div');
        el.className = `era-milestone ${status}`;
        el.dataset.roman = ROMANS[era.id] || String(era.id + 1);
        el.innerHTML = `
          <div class="era-milestone-head">
            <span class="era-milestone-title">${era.name}</span>
            <span class="badge-tag">${status === 'current' ? '当前纪元' : status === 'passed' ? '[已成] 已跨越' : `需累计 ${era.reqTechs} 项科技`}</span>
          </div>
          ${era.desc ? `<div style="font-size:11.5px;color:var(--text-muted)">${this._esc(era.desc)}</div>` : ''}
          ${era.bonus ? `<div class="era-bonus-line">永久纪元红利：${this._esc(era.bonus)}</div>` : ''}
          <div class="era-unlocks-chips">
            ${unlocks.slice(0, 7).map(u => `<span class="era-unlock-chip">${this._pxIconHtml(u.key, u.icon, 'px-icon-sm')}${this._esc(u.name)}</span>`).join('')}
          </div>
        `;
        spine.appendChild(el);
      }
      bodyEl.appendChild(spine);
    } else if (tab === 'dao') {
      // Tab 3: 修为大道树（8大境界经脉链 + 3大分支9节点道果技能树）
      const p = g.player;
      const maxRealmIdx = Math.max(0, REALMS.length - 1);
      const safeRealmIdx = Math.max(0, Math.min(maxRealmIdx, Math.floor(Number(p.realm) || 0)));
      const curRealm = REALMS[safeRealmIdx] || REALMS[0];
      const isMaxRealm = safeRealmIdx >= maxRealmIdx;
      const breakEval = CoreOverhaul.evaluateBreakthroughRequirements(g);
      const cultInfo = CoreOverhaul.getCultivationSpeedBreakdown(g);
      const flightPriv = CoreOverhaul.getFlightPrivilege(g);
      const canBreak = !isMaxRealm && breakEval.ok;
      const cultPct = isMaxRealm ? 100 : Math.min(100, Math.round((p.cult / Math.max(1, curRealm.reqCult)) * 100));

      const realmBox = document.createElement('div');
      realmBox.className = 'realm-chain-box';
      const pillarHtml = (!isMaxRealm && breakEval.pillars?.length)
        ? `<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px;">
            ${breakEval.pillars.map(pl => `
              <span style="padding:3px 8px;border-radius:4px;font-size:11px;border:1px solid ${pl.ok ? 'rgba(62,184,154,0.5)' : 'rgba(245,158,11,0.45)'};background:${pl.ok ? 'rgba(20,56,46,0.55)' : 'rgba(54,36,16,0.55)'};color:${pl.ok ? '#86efac' : '#fde68a'};">
                ${pl.ok ? '[齐] ' : '[缺] '}${this._esc(pl.label)}：<b>${this._esc(pl.detail)}</b>
              </span>
            `).join('')}
          </div>
          <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">
            破境解锁：<b style="color:#67e8f9;">${this._esc(breakEval.unlockPrivilege || '境界跃升')}</b>
            · 当前修炼倍率：<b style="color:#facc15;">×${cultInfo.totalMult.toFixed(2)}</b>${cultInfo.mealBuff ? `（${this._esc(cultInfo.mealBuff.name)} 剩 ${Math.round(cultInfo.mealBuff.remainingSec)}s）` : '（食用灵膳可享 ×1.25~1.80 悟道倍率）'}
            ${flightPriv.unlocked ? ` · 飞行特权：<b style="color:${flightPriv.color};">[V] ${flightPriv.label}（穿山越海 ×${flightPriv.speedMult.toFixed(2)}）</b>` : ''}
          </div>`
        : '';
      realmBox.innerHTML = `
        <div class="realm-chain-head">
          <div>
            <b style="font-family:var(--font-serif);font-size:16px;color:var(--gold)">八重修仙境界经脉（十小时四维破境）</b>
            <span style="margin-left:10px;font-size:12px;color:var(--text-muted)">当前：<b>${curRealm.name}</b> · ${isMaxRealm ? `修为 <b style="color:var(--purple)">${Math.floor(p.cult)}</b>（飞升绝巅）` : `修为 <b style="color:var(--purple)">${Math.floor(p.cult)}/${curRealm.reqCult}</b> (${cultPct}%)`}</span>
          </div>
          <div id="daoBreakBtnWrap"></div>
        </div>
        ${pillarHtml}
        <div class="realm-chain-track">
          ${REALMS.map((rm, idx) => `
            <div class="realm-node ${idx < safeRealmIdx ? 'passed' : idx === safeRealmIdx ? 'current' : ''}">
              <div class="realm-node-name">${idx < safeRealmIdx ? '[已成] ' : ''}${rm.name}</div>
              <div class="realm-node-stat">血${rm.maxHp} 攻+${rm.dmgBonus}</div>
            </div>
          `).join('')}
        </div>
      `;
      const bWrap = realmBox.querySelector('#daoBreakBtnWrap');
      const bBtn = document.createElement('button');
      bBtn.className = canBreak ? 'btn-primary btn-sm btn-gold' : 'btn-secondary btn-sm';
      bBtn.disabled = !canBreak;
      bBtn.textContent = isMaxRealm ? '已达飞升绝巅' : canBreak ? `立即渡劫破境 → ${breakEval.toName} (+1 道果点)` : `四维未齐（尚缺 ${breakEval.missing?.length || 1} 项）`;
      bBtn.addEventListener('click', () => {
        if (typeof g.attemptBreakthrough === 'function') {
          g.attemptBreakthrough();
        } else {
          triggerBreakthrough(g);
          evaluateTutorial(g);
        }
        this.renderModal();
      });
      bWrap.appendChild(bBtn);
      bodyEl.appendChild(realmBox);

      // 下方三大分支道果树
      const daoBox = document.createElement('div');
      daoBox.className = 'dao-tree-box';
      const pts = p.daoPoints || 0;
      daoBox.innerHTML = `
        <div class="realm-chain-head">
          <div>
            <b style="font-family:var(--font-serif);font-size:16px;color:var(--gold)">三大道果经脉树</b>
            <span style="margin-left:8px;font-size:11.5px;color:var(--text-muted)">每次渡劫突破或斩杀强敌首领获得 +1 道果点</span>
          </div>
          <span class="badge-tag" style="font-size:12px;padding:3px 10px;border-color:var(--gold);color:var(--gold);">可用道果点：<b>${pts}</b></span>
        </div>
      `;

      const branchList = document.createElement('div');
      branchList.className = 'dao-branch-list';
      for (const br of DAO_BRANCHES) {
        const skills = DAO_SKILLS.filter(s => s.branch === br.id).sort((a, b) => a.tier - b.tier);
        const row = document.createElement('div');
        row.className = 'dao-branch-row';
        row.innerHTML = `
          <div class="dao-branch-label" style="color:${br.color}">
            <span>${this._uiIco("tech", 12)} ${br.name}</span>
            <small>${br.desc}</small>
          </div>
        `;
        const nodesWrap = document.createElement('div');
        nodesWrap.className = 'dao-branch-nodes';

        skills.forEach((sk, idx) => {
          const owned = hasDaoSkill(g, sk.id);
          const reqMet = !sk.req || hasDaoSkill(g, sk.req);
          const avail = !owned && reqMet && pts >= (sk.cost || 1);

          if (idx > 0) {
            const arr = document.createElement('div');
            arr.className = `dao-arrow ${reqMet ? 'lit' : ''}`;
            arr.textContent = '';
            nodesWrap.appendChild(arr);
          }

          const card = document.createElement('div');
          card.className = `dao-skill-node ${owned ? 'unlocked' : avail ? 'available' : 'locked'}`;
          card.innerHTML = `
            <div class="dao-skill-head">
              <span>${this._uiIco("star_gold", 11)} ${sk.name}</span>
              <span style="font-size:10px;color:${owned ? 'var(--gold)' : avail ? 'var(--neon-cyan)' : 'var(--text-muted)'}">${owned ? '[已成] 已悟' : avail ? `参悟(${sk.cost}点)` : reqMet ? `需${sk.cost}点` : ''}</span>
            </div>
            <div class="dao-skill-desc">${sk.desc}</div>
          `;
          if (!owned && reqMet) {
            card.style.cursor = 'pointer';
            card.addEventListener('click', () => {
              if (unlockDaoSkill(g, sk.id)) {
                this.renderModal();
              }
            });
          }
          nodesWrap.appendChild(card);
        });

        row.appendChild(nodesWrap);
        branchList.appendChild(row);
      }
      daoBox.appendChild(branchList);
      bodyEl.appendChild(daoBox);
    } else {
      // Tab 4: 宗门国策槽
      const info = document.createElement('div');
      info.className = 'tree-header-bar';
      info.innerHTML = `<span>已颁布宗门国策：<b style="color:var(--gold)">${g.activePolicies.length}/3</b>（随时免费切换以顺应农耕、天工或征伐周期）</span>`;
      bodyEl.appendChild(info);

      const grid = document.createElement('div');
      grid.className = 'card-grid';
      for (const pol of POLICIES) {
        const active = g.activePolicies.includes(pol.id);
        const card = document.createElement('div');
        card.className = `item-card ${active ? 'active-card' : ''}`;
        card.innerHTML = `
          <div class="item-card-head"><span class="item-card-title">${this._uiIco("log", 12)} ${pol.name}</span><span class="badge-tag">${active ? '生效中' : '未启用'}</span></div>
          <div class="item-card-desc">${pol.desc}</div>
        `;
        const btn = document.createElement('button');
        btn.className = active ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
        btn.textContent = active ? '卸下此国策' : '颁布国策';
        btn.addEventListener('click', () => { togglePolicy(g, pol.id); this.renderModal(); });
        card.appendChild(btn);
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    }
  }

  _unitSpriteUrl(unitId) {
    const c = this.game.sprites?.units?.[unitId];
    if (!c || typeof c.toDataURL !== 'function') return '';
    if (!this._unitUrlCache) this._unitUrlCache = {};
    if (!this._unitUrlCache[unitId]) {
      try { this._unitUrlCache[unitId] = c.toDataURL(); } catch (_) { this._unitUrlCache[unitId] = ''; }
    }
    return this._unitUrlCache[unitId];
  }

  _createArmoryPanel() {
    const g = this.game;
    const stock = Armory.getArmoryStock(g);
    const armoryInfo = Armory.hasOperationalArmory(g);
    const wrap = document.createElement('div');
    wrap.className = 'panel-box';
    wrap.dataset.armoryPanel = '1';
    wrap.style.cssText = 'padding:8px 10px;margin-bottom:10px;';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:8px;';
    const statusPill = armoryInfo.hasArmory
      ? `<span class="ch-status-pill ok">${this._uiIco('status_ok', 11)} 军械库运行中（${armoryInfo.count}座）</span>`
      : `<span class="ch-status-pill warn">${this._uiIco('armory', 11)} 未建宗门军械库（按 B 防御军工建造）</span>`;
    head.innerHTML = `
      <span style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px;font-weight:700;color:#d4a652;">
        ${this._uiIco('armory', 14)} 宗门军械库 · 实物整编与攻城器械部署
      </span>
      ${statusPill}
    `;
    wrap.appendChild(head);

    const stockSpecs = [
      ['army_armor', 'armor', '制式玄铁甲', stock.army_armor, '承伤 -20%'],
      ['army_rifle', 'rifle', '灵能步枪', stock.army_rifle, '射程 225'],
      ['ammo', 'ammo', '灵能弹药', stock.ammo, '远程耗弹'],
      ['siege_ram_crate', 'ram', '破城冲车箱', stock.siege_ram_crate, '380HP · 3.5×破城'],
      ['siege_cannon_crate', 'cannon', '破城火炮箱', stock.siege_cannon_crate, '295射程 · 3.0×建筑伤'],
    ];
    const tbl = document.createElement('table');
    tbl.className = 'work-prio-table';
    tbl.style.marginBottom = '8px';
    tbl.innerHTML = `
      <thead>
        <tr>
          <th style="text-align:left;">军械成品</th>
          <th style="text-align:left;">实战效能</th>
          <th style="text-align:right;width:88px;">在库实物</th>
        </tr>
      </thead>
      <tbody>
        ${stockSpecs.map(([id, icoKey, name, cnt, effect]) => `
          <tr>
            <td style="text-align:left;padding:0 8px;color:#e6ebf2;font-weight:600;">
              <span style="display:inline-flex;align-items:center;gap:5px;">${this._pxIconHtml(id, '', 'px-icon-sm')} ${this._esc(name)}</span>
            </td>
            <td style="text-align:left;padding:0 8px;color:#98a4b7;font-size:11px;">${this._esc(effect)}</td>
            <td style="text-align:right;padding:0 8px;font-family:Consolas,monospace;font-variant-numeric:tabular-nums;font-weight:700;color:${cnt > 0 ? '#3eb89a' : '#6e7a8d'};">${cnt}</td>
          </tr>
        `).join('')}
      </tbody>
    `;
    wrap.appendChild(tbl);

    const actRow = document.createElement('div');
    actRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;align-items:center;';

    const resolveDeployPos = () => {
      const w = g.worlds?.surface;
      const firstAnchor = armoryInfo.anchors?.[0];
      if (firstAnchor) {
        return { x: (firstAnchor.tx + 2.5) * TILE_SIZE, y: (firstAnchor.ty + 1) * TILE_SIZE };
      }
      return { x: ((w?.spawnX ?? 44) + 2) * TILE_SIZE, y: ((w?.spawnY ?? 44) + 2) * TILE_SIZE };
    };

    const btnEquipAll = document.createElement('button');
    btnEquipAll.type = 'button';
    btnEquipAll.className = 'btn-primary btn-sm';
    btnEquipAll.dataset.armoryAction = 'auto-equip';
    btnEquipAll.innerHTML = `${this._uiIco('wargear', 12)} 全军领用军械`;
    btnEquipAll.addEventListener('click', () => {
      const res = Armory.autoEquipArmyFromArmory(g);
      if (res?.ok && (res.armorIssued > 0 || res.rifleIssued > 0 || res.ammoIssued > 0)) {
        g.audio?.play?.('build');
        g.syncInventorySlots?.();
        g.toast(`全军整编完成（${res.equippedUnits}名）：玄铁甲×${res.armorIssued}、灵能步枪×${res.rifleIssued}、弹药×${res.ammoIssued}`, 'good');
      } else {
        g.toast('无可新配发军械（请先在天工装配机生产玄铁甲/步枪/弹药，或全军已满装）', 'warn');
      }
      this.renderModal();
    });

    const btnDeployRam = document.createElement('button');
    btnDeployRam.type = 'button';
    btnDeployRam.className = stock.siege_ram_crate > 0 ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    btnDeployRam.dataset.armoryAction = 'deploy-ram';
    btnDeployRam.disabled = stock.siege_ram_crate < 1;
    btnDeployRam.innerHTML = `${this._uiIco('ram', 12)} 部署冲车（存${stock.siege_ram_crate}）`;
    btnDeployRam.addEventListener('click', () => {
      const pos = resolveDeployPos();
      const res = Armory.deployEngine(g, 'ram', pos.x, pos.y);
      if (res?.ok) {
        g.audio?.play?.('build');
        g.syncInventorySlots?.();
        g.toast(`已部署攻城器械【${res.unit?.name || '破城冲车'}】！`, 'good');
      } else {
        g.toast(`无法部署破城冲车（${res?.reason || '库存不足或地形受阻'}）`, 'warn');
      }
      this.renderModal();
    });

    const btnDeployCannon = document.createElement('button');
    btnDeployCannon.type = 'button';
    btnDeployCannon.className = stock.siege_cannon_crate > 0 ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    btnDeployCannon.dataset.armoryAction = 'deploy-cannon';
    btnDeployCannon.disabled = stock.siege_cannon_crate < 1;
    btnDeployCannon.innerHTML = `${this._uiIco('cannon', 12)} 部署火炮（存${stock.siege_cannon_crate}）`;
    btnDeployCannon.addEventListener('click', () => {
      const pos = resolveDeployPos();
      const res = Armory.deployEngine(g, 'cannon', pos.x + 28, pos.y);
      if (res?.ok) {
        g.audio?.play?.('build');
        g.syncInventorySlots?.();
        g.toast(`已部署重炮组【${res.unit?.name || '破城火炮'}】！`, 'good');
      } else {
        g.toast(`无法部署破城火炮（${res?.reason || '库存不足或地形受阻'}）`, 'warn');
      }
      this.renderModal();
    });

    actRow.append(btnEquipAll, btnDeployRam, btnDeployCannon);
    wrap.appendChild(actRow);
    return wrap;
  }

  _renderColonyBody(bodyEl, tab) {
    const g = this.game;
    if (tab === 'army') {
      renderGraphicalArmyDock(this, bodyEl);
      return;
    }
    if (tab === 'disciples' || tab === 'beasts') {
      renderGraphicalColonyRoster(this, bodyEl, tab);
      return;
    }
    if (tab === 'army_legacy_unused') {
      const soldiers = g.disciples.filter(d => d.hp > 0 && (d.role === 'soldier' || d.unitClass));
      const banner = document.createElement('div');
      banner.className = 'tree-header-bar';
      banner.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:5px;">${this._uiIco('order_charge', 14)} <b>天工军工整编</b> · 现役战团 <b style="color:var(--gold)" class="mono">${soldiers.length}</b> 名</span>
        <span style="font-size:11px;color:var(--text-muted)">攻城战可用底部战术五令 [集结/冲锋/破门/集火/撤退] 直接指挥冲车火炮破门</span>
      `;
      bodyEl.appendChild(banner);
      bodyEl.appendChild(this._createArmoryPanel());

      const grid = document.createElement('div');
      grid.className = 'card-grid';
      const unitIconKeys = { vanguard: 'shield', rifleman: 'rifle', siege_ram: 'ram', siege_cannon: 'cannon', mecha_guard: 'armor' };
      for (const u of Object.values(ARMY_UNITS || {})) {
        const locked = u.reqTech && !g.hasTech(u.reqTech);
        const reqName = u.reqTech ? (TECHS.find(t => t.id === u.reqTech)?.name || u.reqTech) : '';
        const countOwned = soldiers.filter(d => d.unitClass === u.id).length;
        const sprUrl = this._unitSpriteUrl(u.id);
        const card = document.createElement('div');
        card.className = `item-card ${locked ? 'locked' : countOwned > 0 ? 'unlocked' : ''}`;
        card.innerHTML = `
          <div class="item-card-head">
            <div style="display:flex;align-items:center;gap:8px;">
              ${sprUrl ? `<img class="px-icon-unit" src="${sprUrl}" alt="" draggable="false" />` : this._uiIco(unitIconKeys[u.id] || 'order_charge', 18)}
              <span class="item-card-title">${this._esc(u.name)}</span>
            </div>
            <span class="badge-tag">${countOwned > 0 ? `已列装 ${countOwned}` : (u.ranged ? '远程火力' : '破城近战')}</span>
          </div>
          <div class="inv-stat-tags" style="margin-bottom:2px;">
            <span class="inv-stat-chip">${this._uiIco('hp', 11)} ${u.hp}</span>
            <span class="inv-stat-chip">${this._uiIco('order_charge', 11)} 攻 ${u.dmg}</span>
            <span class="inv-stat-chip">${this._uiIco('order_focus', 11)} 射程 ${u.range}</span>
            <span class="inv-stat-chip" style="color:var(--gold)">${this._uiIco('fortress', 11)} 破城 ×${u.siegeMult}</span>
          </div>
          <div class="item-card-desc">${this._esc(u.desc)}</div>
          <div class="cost-row">${this._costHtml(u.cost)}</div>
        `;
        const btn = document.createElement('button');
        if (locked) {
          btn.className = 'btn-secondary btn-sm';
          btn.disabled = true;
          btn.innerHTML = `${this._uiIco('lock', 11)} 需科技：${this._esc(reqName)}`;
        } else {
          btn.className = 'btn-primary btn-sm';
          btn.innerHTML = `${this._uiIco('wargear', 12)} 消耗产线军备整编【${this._esc(u.name)}】`;
          btn.addEventListener('click', () => {
            if (!g.consumeCost(u.cost)) {
              g.toast(`军备物资不足！可在工坊 [I] 或天工装配机量产【制式玄铁军备 / 破城火炮套件】`, 'warn');
              return;
            }
            const w = g.worlds.surface;
            const ang = Math.random() * Math.PI * 2;
            const sx = w.spawnX * TILE_SIZE + Math.cos(ang) * 44;
            const sy = w.spawnY * TILE_SIZE + 38 + Math.sin(ang) * 26;
            const unit = typeof createSiegeUnit === 'function'
              ? createSiegeUnit(sx, sy, u.id)
              : createDisciple(sx, sy, 'soldier');
            g.disciples.push(unit);
            g.spawnParticles(sx, sy, '#e6bc66', 12);
            g.audio.play('build');
            g.toast(`【${u.name} · ${unit.name}】已整编入列！`, 'good');
            this.renderModal();
          });
        }
        card.appendChild(btn);
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    } else if (tab === 'disciples') {
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;gap:8px;margin-bottom:10px;align-items:center;flex-wrap:wrap;';
      bar.innerHTML = `<span>宗门现役门人：<b class="mono">${g.disciples.filter(d => d.hp > 0).length}</b> 名</span>`;
      const pickUniqueDiscipleName = () => {
        const used = new Set((g.disciples || []).filter(x => x && x.hp > 0).map(x => x.name));
        const pool = (Config.DISCIPLE_NAMES || []).filter(n => !used.has(n));
        if (pool.length > 0) return pool[Math.floor(Math.random() * pool.length)];
        return null;
      };
      const recW = document.createElement('button');
      recW.className = 'btn-primary btn-sm';
      recW.innerHTML = `${this._uiIco('job_farm', 12)} 招募营建/农耕门人 (60币)`;
      recW.addEventListener('click', () => {
        if ((g.inv.credits || 0) < 60) { g.toast('需要 60 灵石币！', 'warn'); return; }
        g.inv.credits -= 60;
        const w = g.worlds.surface;
        const d = createDisciple(w.spawnX * TILE_SIZE + 32, w.spawnY * TILE_SIZE + 32, 'worker', pickUniqueDiscipleName());
        g.disciples.push(d);
        g.toast(`招募门人【${d.name}】(${d.bg})！`, 'good');
        this.renderModal();
      });
      const recS = document.createElement('button');
      recS.className = 'btn-secondary btn-sm';
      recS.innerHTML = `${this._uiIco('job_guard', 12)} 招募常备护山剑修 (90币)`;
      recS.addEventListener('click', () => {
        if ((g.inv.credits || 0) < 90) { g.toast('需要 90 灵石币！', 'warn'); return; }
        g.inv.credits -= 90;
        const w = g.worlds.surface;
        const s = createDisciple(w.spawnX * TILE_SIZE - 32, w.spawnY * TILE_SIZE + 32, 'soldier', pickUniqueDiscipleName());
        g.disciples.push(s);
        g.toast(`招募护山战兵【${s.name}】加入战团！`, 'good');
        this.renderModal();
      });
      const goWorkBtn = document.createElement('button');
      goWorkBtn.type = 'button';
      goWorkBtn.className = 'btn-secondary btn-sm';
      goWorkBtn.style.marginLeft = 'auto';
      goWorkBtn.innerHTML = `${this._uiIco('colony', 12)} 分工统筹排工`;
      goWorkBtn.title = '切换到「分工统筹」页调节门人 1~4 级工作优先级与一键推荐分工';
      goWorkBtn.addEventListener('click', () => {
        g.audio?.play?.('click');
        this.openModal('colony', 'work');
      });
      bar.append(recW, recS, goWorkBtn);
      bodyEl.appendChild(bar);

      const grid = document.createElement('div');
      grid.className = 'card-grid';
      for (const d of g.disciples) {
        if (d.hp <= 0) continue;
        const card = document.createElement('div');
        card.className = `item-card ${d.drafted ? 'active-card' : ''}`;
        const lvTag = d.level ? `Lv.${d.level}` : '';
        const unitMeta = d.unitClass && ARMY_UNITS?.[d.unitClass];
        const dKey = String(d.id ?? d.name ?? '');
        const dirs = this._getStudioDirs();
        const curDir = dirs.includes(this._disciplePortraitDirs[dKey]) ? this._disciplePortraitDirs[dKey] : 'south';
        const pUrl = this._getPortraitUrlForDir(d, curDir);
        const linMeta = d.appearance ? this._resolveEntityLineageMeta(d) : null;
        const ageMeta = Number.isFinite(Number(d.age)) && typeof ColonySim.getAgeStageMeta === 'function'
          ? ColonySim.getAgeStageMeta(d.age)
          : null;
        const storyBadge = (d.childhood || d.adulthood)
          ? `${d.childhood || '山村牧童'} → ${d.adulthood || '宗门执事'}`
          : '';
        const traitTitle = d.trait?.name || '';
        const titleBadge = unitMeta
          ? `${unitMeta.name} · 破城×${unitMeta.siegeMult}`
          : (storyBadge
              ? (traitTitle ? `${lvTag ? `${lvTag} · ` : ''}${traitTitle}` : (lvTag || '门人'))
              : `${lvTag ? `${lvTag} ` : ''}${d.bg || ''}${traitTitle ? ` · ${traitTitle}` : ''}`);
        const originPills = [];
        if (linMeta) originPills.push(`<span class="disciple-lineage-pill">${this._esc(linMeta.name)}</span>`);
        if (ageMeta) originPills.push(`<span class="disciple-age-pill">${ageMeta.age}岁 · ${this._esc(ageMeta.name)}</span>`);
        if (storyBadge) originPills.push(`<span class="disciple-story-pill">${this._esc(storyBadge)}</span>`);
        const colNeeds = ColonyZones.ensureDiscipleNeeds(d);
        const colThoughtEval = ColonyZones.evaluateDiscipleThoughts(g, d);
        const colThoughts = Array.isArray(colThoughtEval?.thoughts) && colThoughtEval.thoughts.length > 0
          ? colThoughtEval.thoughts
          : (typeof getDiscipleMoodThoughts === 'function' ? getDiscipleMoodThoughts(g, d) : []);
        const thoughtHtml = colThoughts.slice(0, 5).map(t => {
          const delta = Number(t.delta ?? t.mood ?? 0);
          return `<span class="mood-thought-item ${delta >= 0 ? 'pos' : 'neg'}">${this._esc(t.label || t.text || '')} ${delta >= 0 ? `+${delta}` : delta}</span>`;
        }).join('');
        const dMoodLive = this._safeInt(Math.round(Number(d.mood ?? colThoughtEval?.mood ?? 70)), 70);
        const moodTierCls = dMoodLive >= 70 ? 'high' : (dMoodLive >= 35 ? 'mid' : 'low');
        const nHunger = this._safeInt(Math.round(Number(colNeeds?.hunger ?? d.hunger ?? 80)), 80);
        const nRest = this._safeInt(Math.round(Number(colNeeds?.rest ?? 80)), 80);
        const nRec = this._safeInt(Math.round(Number(colNeeds?.recreation ?? 70)), 70);
        const nComf = this._safeInt(Math.round(Number(colNeeds?.comfort ?? 65)), 65);
        const stateTagHtml = d.inspiration?.name
          ? `<span class="mood-badge-inspired">${this._uiIco('star_gold', 11)} ${this._esc(d.inspiration.name)}</span>`
          : (d.mentalState?.name ? `<span class="mood-badge-irritable">${this._uiIco('mood_low', 11)} ${this._esc(d.mentalState.name)}</span>` : '');
        const aff = Math.max(0, Math.min(100, Math.round(d.affinity || 0)));
        const filledHearts = Math.floor(aff / 20);
        const heartsStr = `${filledHearts}/5`;
        const elderDef = d.elderTitle ? ELDER_TITLES?.[d.elderTitle] : null;
        const bondKey = typeof Bonds?.resolveBondKey === 'function' ? Bonds.resolveBondKey(d.portraitKey || d.name) : null;
        const bondSt = bondKey && typeof Bonds?.getBondClimaxStatus === 'function' ? Bonds.getBondClimaxStatus(g, bondKey) : null;
        const oathBadgeHtml = bondSt?.completed
          ? `<span class="bond-oath-badge" title="${this._esc(Bonds.BOND_CLIMAXES?.[bondKey]?.oathBuffSummary || '')}">${this._uiIco(bondSt.oath === 'romance' ? 'star_gold' : 'order_charge', 11)} ${bondSt.oath === 'romance' ? '道侣同契' : '生死至交'}</span>`
          : '';
        const deepTraits = typeof Strategy.ensureDiscipleTraits === 'function'
          ? Strategy.ensureDiscipleTraits(d)
          : [];
        const traitHtml = Array.isArray(deepTraits) && deepTraits.length > 0
          ? deepTraits.map((tr) => {
              const tid = typeof tr === 'string' ? tr : (tr?.id || tr?.name || '');
              const colDef = ColonySim.TRAIT_DEFS?.[tid];
              const stratDef = Strategy.DISCIPLE_TRAITS?.[tid];
              const obj = colDef || stratDef || (typeof tr === 'object' ? tr : null);
              if (!obj && !tid) return '';
              const displayName = colDef?.name || stratDef?.name || (typeof ColonySim.getTraitDisplayName === 'function' ? ColonySim.getTraitDisplayName(tid) : '') || obj?.name || tid;
              const displayDesc = colDef?.desc || stratDef?.desc || obj?.desc || '';
              const col = obj?.color || '#fae6b8';
              return `<span class="trait-chip" style="border-color:${col};color:${col}" title="${this._esc(displayDesc)}">${this._esc(displayName)}</span>`;
            }).join('')
          : '';

        const kinRel = typeof Kinship.getDiscipleRelationships === 'function'
          ? Kinship.getDiscipleRelationships(g, d.id)
          : null;
        const kinPills = [];
        if (kinRel?.mentor) {
          kinPills.push(`<span class="kin-rel-pill mentor" title="师徒传艺：获得额外修炼经验与技艺传承">师尊：${this._esc(kinRel.mentor.mentorName)}</span>`);
        }
        if (kinRel?.apprentices?.length > 0) {
          const appNames = kinRel.apprentices.slice(0, 2).map(a => a.apprenticeName).join('、');
          kinPills.push(`<span class="kin-rel-pill mentor">授业：${this._esc(appNames)}</span>`);
        }
        for (const f of (kinRel?.friends || []).filter(x => (x.friendship || 0) >= 18).slice(0, 2)) {
          kinPills.push(`<span class="kin-rel-pill" title="共同互动 ${this._safeInt(f.interactions, 0)} 次">${this._esc(f.partnerName)} ${this._safeInt(Math.round(f.friendship || 0), 0)}</span>`);
        }
        if (kinRel?.memorials?.length > 0) {
          kinPills.push(`<span class="kin-rel-pill" style="border-color:#94a3b8;color:#cbd5e1;">遗愿×${this._safeInt(kinRel.memorials.length, 0)}</span>`);
        }

        const dHp = this._safeInt(Math.ceil(Number(d.hp) || 0), 0);
        const dMaxHp = this._safeInt(Math.ceil(Number(d.maxHp) || 100), 100);
        const dHunger = this._safeInt(Math.ceil(Number(d.hunger) || 0), 0);
        const dMood = this._safeInt(Math.ceil(Number(d.mood) || 0), 0);
        const gearBadges = [];
        if (d.loadout?.armor === 'army_armor') gearBadges.push(`${this._uiIco('armor', 11)} 玄铁甲`);
        if (d.loadout?.rifle === 'army_rifle') gearBadges.push(`${this._uiIco('rifle', 11)} 步枪(${d.loadout.ammo || 0})`);

        card.innerHTML = `
          <div class="disciple-card-top">
            <button type="button" class="disciple-portrait-btn" title="点击旋转朝向" aria-label="点击旋转朝向">
              <img class="portrait-thumb" src="${pUrl}" alt="" draggable="false" />
            </button>
            <div style="flex:1;min-width:0;">
              <div class="item-card-head">
                <span class="item-card-title">${this._esc(d.name)} ${oathBadgeHtml}</span>
                ${elderDef ? `<span class="elder-badge" title="${this._esc(elderDef.desc)}">${this._esc(elderDef.name)}</span>` : `<span class="badge-tag">${this._esc(titleBadge)}</span>`}
              </div>
              ${originPills.length ? `<div class="disciple-origin-row">${originPills.join('')}</div>` : ''}
              <div class="item-card-desc">状态：${this._esc(d.state)} | ${this._uiIco('hp', 11)} ${dHp}/${dMaxHp} | ${this._uiIco('hunger', 11)} ${dHunger}% | ${this._uiIco(moodTierCls === 'high' ? 'mood_high' : (moodTierCls === 'mid' ? 'mood_mid' : 'mood_low'), 11)} ${dMood}${gearBadges.length ? ` | ${gearBadges.join(' · ')}` : ''}</div>
              ${traitHtml ? `<div class="trait-chips-row">${traitHtml}</div>` : ''}
            </div>
          </div>
          <div class="affinity-row">
            <span>羁绊好感 <span class="affinity-hearts mono">${heartsStr}</span></span>
            <span class="affinity-val mono">${aff}/100</span>
          </div>
          ${kinPills.length ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:2px 0;">${kinPills.join('')}</div>` : ''}
          <div class="mood-meter" style="margin:4px 0;">
            <div class="mood-meter-head">
              <span>心境 ${dMoodLive}/100 ${stateTagHtml}</span>
              <span style="font-size:10.5px;font-weight:500;color:#94a3b8;">饱${nHunger} · 精${nRest} · 趣${nRec} · 舒${nComf}</span>
            </div>
            <div class="mood-bar-track"><div class="mood-bar-fill ${moodTierCls}" style="width:${Math.max(0, Math.min(100, dMoodLive))}%"></div></div>
            ${thoughtHtml ? `<div class="mood-thought-list">${thoughtHtml}</div>` : ''}
          </div>
        `;
        card.querySelector('.disciple-portrait-btn')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const prevDir = dirs.includes(this._disciplePortraitDirs[dKey]) ? this._disciplePortraitDirs[dKey] : 'south';
          const nextDir = dirs[(dirs.indexOf(prevDir) + 1) % dirs.length];
          this._disciplePortraitDirs[dKey] = nextDir;
          const img = card.querySelector('.disciple-portrait-btn img.portrait-thumb');
          if (img) img.src = this._getPortraitUrlForDir(d, nextDir);
          g.audio?.play?.('click');
        });
        const jobsRow = document.createElement('div');
        jobsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
        for (const [jk, jlabel] of [['build','修造'], ['farm','农耕'], ['mine','采矿'], ['repair','修缮'], ['research','科研'], ['guard','守卫']]) {
          const isOn = (jk === 'repair' || (jk === 'build' && d.role === 'worker')) ? (d.jobs[jk] !== false) : !!d.jobs[jk];
          const jb = document.createElement('button');
          jb.className = `priority-toggle ${isOn ? 'on' : ''}`;
          jb.textContent = `${isOn ? '√' : '×'} ${jlabel}`;
          jb.addEventListener('click', () => { d.jobs[jk] = !isOn; this.renderModal(); });
          jobsRow.appendChild(jb);
        }

        const actRow = document.createElement('div');
        actRow.className = 'disciple-actions-row';

        const talkBtn = document.createElement('button');
        talkBtn.className = 'btn-secondary btn-sm';
        talkBtn.textContent = '交谈';
        talkBtn.addEventListener('click', async () => {
          talkBtn.disabled = true;
          talkBtn.textContent = '思索中...';
          let replyText = '';
          let moodBoost = 0;
          let fromLLM = false;
          try {
            if (typeof g.oracle?.talkToDisciple === 'function') {
              const res = await g.oracle.talkToDisciple(g, d);
              if (typeof res === 'string') replyText = res;
              else if (res) {
                replyText = res.text || res.reply || res.content || '';
                moodBoost = res.moodBoost || 0;
                fromLLM = !!res.fromLLM;
              }
            }
          } catch (_) {}
          if (!replyText) {
            replyText = `「掌门安好！我正在${d.state}，定不负宗门重托！」`;
          }
          const fullLine = `${fromLLM ? '【本地GPT】' : ''}${replyText}${moodBoost > 0 ? ` (心情+${moodBoost})` : ''}`;
          this.discipleReplies[d.id] = fullLine;
          g.audio.play('click');
          g.addLog(`${d.name}：${fullLine}`, 'ai');
          const bondData = typeof Strategy.getCompanionBondDialogue === 'function'
            ? Strategy.getCompanionBondDialogue(g, d)
            : null;
          this.closeModal();
          const choices = [];
          if (bondData && bondData.present) {
            const bondLabel = bondData.storyTier
              ? `触发全新羁绊剧情（好感 ${bondData.affinity}）`
              : bondData.activeQuest?.done
                ? `领取羁绊任务奖励「${bondData.activeQuest.title}」`
                : `羁绊秘话与专属任务 (${bondData.hearts})`;
            choices.push({
              label: bondLabel,
              style: 'gold',
              onClick: () => {
                setTimeout(() => {
                  if (typeof Strategy.openCompanionBondDialogue === 'function') {
                    Strategy.openCompanionBondDialogue(g, d);
                  } else {
                    openNpcDialogue(g, bondData);
                  }
                }, 40);
              },
            });
          }
          choices.push(
            { label: '返回门人名录', style: 'primary', onClick: () => this.openModal('colony', 'disciples') },
            { label: '告辞', style: 'ghost', onClick: () => {} }
          );
          openNpcDialogue(g, {
            portraitKey: pKey,
            name: d.name,
            title: `${d.bg || '宗门门人'} · ${d.trait?.name || '门人'}${moodBoost > 0 ? ` (心情+${moodBoost})` : ''}`,
            sealText: elderDef ? elderDef.name.slice(0, 2) : (d.role === 'soldier' ? '战将' : '门人'),
            text: replyText,
            disciple: d,
            choices,
          });
        });

        const giftCandidates = [
          'peach_elixir', 'star_tea', 'peach_fruit', 'star_flower', 'quantum_stew',
          'spirit_meal', 'cyber_noodles', 'spirit_wine', 'iced_americano_qi', 'pill_qi', 'fish', 'rice'
        ];
        const nextGiftId = giftCandidates.find(id => Math.floor(g.inv[id] || 0) >= 1 && ITEMS[id]);
        const giftBtn = document.createElement('button');
        giftBtn.className = 'btn-secondary btn-sm';
        giftBtn.textContent = nextGiftId ? `赠礼` : '无礼';
        giftBtn.title = nextGiftId
          ? `赠送 1 份【${ITEMS[nextGiftId].name}】提升好感（好感达 60 将回赠稀有修仙法诀卷轴！）`
          : '行囊中暂无可赠食物、灵果或丹药';
        giftBtn.addEventListener('click', () => {
          if (!nextGiftId) {
            g.toast('行囊中暂无可赠送的灵膳、仙桃、灵茶或丹药！', 'warn');
            return;
          }
          if (typeof Entities.giftDisciple === 'function') {
            Entities.giftDisciple(g, d, nextGiftId);
          } else {
            g.inv[nextGiftId] -= 1;
            d.affinity = Math.min(100, (d.affinity || 0) + 15);
            d.mood = Math.min(100, (d.mood || 70) + 10);
            g.audio.play('harvest');
            g.toast(`赠予【${d.name}】1份【${ITEMS[nextGiftId].name}】，好感升至 ${d.affinity}！`, 'good');
          }
          g.syncBackpack?.();
          this.renderModal();
        });

        const draftBtn = document.createElement('button');
        draftBtn.className = `draft-toggle-btn ${d.drafted ? 'drafted' : ''}`;
        draftBtn.textContent = d.drafted ? '解除征召' : '征召';
        draftBtn.addEventListener('click', () => {
          const next = !d.drafted;
          ColonyZones.setDiscipleDrafted(d, next);
          g.audio.play('click');
          if (next) g.toast(`已征召【${d.name}】！关闭窗口后右键走位或集火敌寇！`, 'good');
          this.renderModal();
        });

        actRow.append(talkBtn, giftBtn, draftBtn);

        // 册封长老下拉选框（ELDER_TITLES）
        const elderRow = document.createElement('div');
        elderRow.className = 'elder-control-row';
        const elderSel = document.createElement('select');
        elderSel.className = 'elder-select';
        elderSel.title = '册封宗门长老职位，激活全局宗门光环！';
        const optNone = document.createElement('option');
        optNone.value = '';
        optNone.textContent = d.elderTitle ? '—— 卸任长老职位 ——' : '册封宗门长老...';
        elderSel.appendChild(optNone);
        for (const et of Object.values(ELDER_TITLES || {})) {
          const holder = g.disciples.find(x => x.hp > 0 && x.elderTitle === et.id && x.id !== d.id);
          const opt = document.createElement('option');
          opt.value = et.id;
          opt.textContent = `${et.name}${holder ? ` (现:${holder.name})` : ''}`;
          if (d.elderTitle === et.id) opt.selected = true;
          elderSel.appendChild(opt);
        }
        elderSel.addEventListener('change', () => {
          const chosen = elderSel.value || null;
          if (typeof Entities.appointElder === 'function') {
            Entities.appointElder(g, d, chosen);
          } else {
            if (chosen) {
              for (const x of g.disciples) { if (x.elderTitle === chosen) x.elderTitle = null; }
            }
            d.elderTitle = chosen;
            g.audio.play('gong');
            g.toast(chosen ? `已册封【${d.name}】为【${ELDER_TITLES[chosen]?.name}】！` : `已卸任【${d.name}】长老职位`, 'good');
          }
          this.renderModal();
        });
        elderRow.appendChild(elderSel);
        this._enhanceSelectWithLsDropdown(elderSel, { compact: true });

        if (bondKey && (bondSt?.completed || bondSt?.eligible || aff >= 90 || g._devGodMode)) {
          const climaxBtn = document.createElement('button');
          climaxBtn.className = bondSt?.completed ? 'btn-secondary btn-sm' : 'btn-bond-climax btn-sm';
          climaxBtn.style.cssText = 'width:100%;margin-top:2px;';
          climaxBtn.textContent = bondSt?.completed
            ? `重温【${Bonds.BOND_CLIMAXES?.[bondKey]?.ceremonyName || '羁绊终章'}】`
            : `开启羁绊终章 · 缔结誓约 (${Bonds.BOND_CLIMAXES?.[bondKey]?.ceremonyName || '终章仪式'})`;
          climaxBtn.addEventListener('click', () => {
            this.closeModal();
            Bonds.openBondClimax?.(g, bondKey, { allowReplay: !!bondSt?.completed });
          });
          card.append(jobsRow, actRow, climaxBtn, elderRow);
        } else {
          card.append(jobsRow, actRow, elderRow);
        }

        if (this.discipleReplies[d.id]) {
          const bubble = document.createElement('div');
          bubble.className = 'disciple-reply-bubble';
          bubble.textContent = `${this.discipleReplies[d.id]}`;
          card.appendChild(bubble);
        }

        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);

      // v2.8 灵动微表情动画立绘（无痛升级门人名录中的 64×64 头像，弹窗关闭自动停 RAF）
      try { Portraits.animateShowcasePortraits?.(grid); } catch (_) {}

      // 宗门拖拽划区栏（放置于门人立绘卡下方，且仅在划区解锁或已有划区时显示，首日零杂讯）
      const colState = ColonyZones.ensureColonyState(g);
      const colZones = Array.isArray(colState?.zones) ? colState.zones : [];
      if (colZones.length > 0 || this.isUiEntryVisible('zones')) {
        const zBar = document.createElement('div');
        zBar.className = 'zone-toolbar';
        zBar.style.margin = '12px 0 8px';
        const zHead = document.createElement('span');
        zHead.style.cssText = 'font-size:11.5px;font-weight:700;color:#d4a652;margin-right:4px;display:inline-flex;align-items:center;gap:4px;';
        zHead.innerHTML = `${this._uiIco('build', 12)}<span>宗门划区 (${colZones.length})：</span>`;
        zBar.appendChild(zHead);
        for (const [zk, ik, label] of [['growing', 'zone_growing', '种植区'], ['stockpile', 'zone_stockpile', '储存区'], ['home', 'zone_home', '家园区'], ['harvest_mine', 'zone_mine', '采伐区'], ['clear', 'zone_clear', '清除区域']]) {
          const zb = document.createElement('button');
          zb.type = 'button';
          zb.className = `zone-btn ${g.activeZoneTool === zk ? 'active' : ''}`;
          zb.dataset.zone = zk;
          zb.innerHTML = `${this._uiIco(ik, 12)}<span>${label}</span>`;
          zb.addEventListener('click', () => {
            this.closeModal();
            g.setZoneTool(zk);
          });
          zBar.appendChild(zb);
        }
        bodyEl.appendChild(zBar);

        if (colZones.length > 0) {
          const zList = document.createElement('div');
          zList.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;';
          for (const z of colZones.slice(0, 8)) {
            const zDef = ColonyZones.ZONE_DEFS?.[z.kind] || {};
            const pill = document.createElement('div');
            pill.style.cssText = 'display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 8px;border-radius:2px;background:#171b22;border:1px solid #475163;font-size:11.5px;color:#e6ebf2;';
            const nSpan = document.createElement('span');
            nSpan.textContent = `${zDef.name || z.kind} (${z.tiles?.length || 0}格)`;
            pill.appendChild(nSpan);
            if (z.kind === 'growing') {
              const cSel = document.createElement('select');
              cSel.className = 'v29-select';
              cSel.style.cssText = 'padding:2px 5px;font-size:11px;';
              for (const [cid, cdef] of Object.entries(CROPS)) {
                const opt = document.createElement('option');
                opt.value = cid;
                opt.textContent = cdef.name;
                if ((z.cropId || 'rice') === cid) opt.selected = true;
                cSel.appendChild(opt);
              }
              cSel.addEventListener('change', () => {
                ColonyZones.setGrowingZoneCrop(g, z.id, cSel.value);
                g.audio.play('click');
                this.renderModal();
              });
              pill.appendChild(cSel);
            } else if (z.kind === 'stockpile') {
              const catRow = document.createElement('span');
              catRow.style.cssText = 'display:inline-flex;gap:3px;flex-wrap:wrap;';
              for (const catKey of ITEM_CATEGORY_ORDER) {
                const cMeta = ITEM_CATEGORY_META?.[catKey];
                const allowed = Array.isArray(z.allowedCategories) ? z.allowedCategories.includes(catKey) : true;
                const cb = document.createElement('button');
                cb.type = 'button';
                cb.className = `priority-toggle ${allowed ? 'on' : ''}`;
                cb.dataset.stockpileCat = catKey;
                cb.style.cssText = 'font-size:10.5px;padding:1px 6px;border-radius:1px;';
                cb.textContent = cMeta?.label || cMeta?.shortLabel || catKey;
                cb.addEventListener('click', () => {
                  ColonyZones.toggleStockpileCategory(g, z.id, catKey);
                  this.renderModal();
                });
                catRow.appendChild(cb);
              }
              pill.appendChild(catRow);
            }
            zList.appendChild(pill);
          }
          bodyEl.appendChild(zList);
        }
      }

      // 宗门风水、要职敕令、羁绊终章与军械库依次置于门人卡片下方（军械库严格随军工页签解锁渐进呈现）
      const fsCard = this._createFengshuiCard();
      if (fsCard) {
        fsCard.style.marginTop = '10px';
        bodyEl.appendChild(fsCard);
      }

      const fortressCard = this._createNoblesMandatesCard();
      if (fortressCard) bodyEl.appendChild(fortressCard);

      const climaxList = Object.values(Bonds?.BOND_CLIMAXES || {});
      if (climaxList.length > 0) {
        const bBar = document.createElement('div');
        bBar.className = 'bond-companions-bar';
        const bHead = document.createElement('span');
        bHead.style.cssText = 'font-size:11.5px;font-weight:700;color:#fbcfe8;margin-right:4px;';
        bHead.textContent = '羁绊终章誓约：';
        bBar.appendChild(bHead);
        for (const def of climaxList) {
          const st = typeof Bonds.getBondClimaxStatus === 'function' ? Bonds.getBondClimaxStatus(g, def.key) : null;
          const btn = document.createElement('button');
          if (st?.completed) {
            const oathLbl = st.oath === 'romance' ? '道侣' : '挚友';
            btn.className = 'btn-secondary btn-sm';
            btn.style.cssText = 'border-color:#f9a8d4;color:#fce7f3;font-size:11px;padding:3px 8px;';
            btn.textContent = `${oathLbl} · ${def.name}`;
            btn.title = `已完成【${def.ceremonyName}】(${def.oathBuffSummary}) · 点击可重温终章演出`;
            btn.addEventListener('click', () => {
              this.closeModal();
              Bonds.openBondClimax?.(g, def.key, { allowReplay: true });
            });
          } else if (st?.eligible || g._devGodMode) {
            btn.className = 'btn-bond-climax btn-sm';
            btn.style.cssText = 'font-size:11px;padding:3px 9px;';
            btn.textContent = `${def.name} · 开启终章`;
            btn.title = `【${def.ceremonyName}】已就绪！点击开启多幕羁绊终章并缔结誓约`;
            btn.addEventListener('click', () => {
              this.closeModal();
              Bonds.openBondClimax?.(g, def.key);
            });
          } else {
            btn.className = 'btn-secondary btn-sm';
            btn.style.cssText = 'opacity:0.72;font-size:11px;padding:3px 8px;';
            btn.textContent = `${def.name}`;
            btn.title = `${def.ceremonyName}：${st?.reason || def.requirementText}`;
            btn.addEventListener('click', () => {
              this.closeModal();
              Bonds.openBondClimax?.(g, def.key);
            });
          }
          bBar.appendChild(btn);
        }
        bodyEl.appendChild(bBar);
      }

      if (this.isUiEntryVisible('tab:colony:army')) {
        const armStock = Armory.getArmoryStock(g);
        const armInfo = Armory.hasOperationalArmory(g);
        if (armInfo.hasArmory || armStock.army_armor > 0 || armStock.army_rifle > 0 || armStock.siege_ram_crate > 0 || armStock.siege_cannon_crate > 0) {
          bodyEl.appendChild(this._createArmoryPanel());
        }
      }

      // v2.8 「同门关系网、师承谱与署名传奇杰作」展示区
      const kinSec = this._createKinshipSection();
      if (kinSec) bodyEl.appendChild(kinSec);

      // v2.9 「宗门传世传统与空间记忆」展示区（严格渐进隐藏：未解锁零渲染）
      const tradSec = this._createTraditionsSection();
      if (tradSec) bodyEl.appendChild(tradSec);
    } else {
      // v3.8.0 灵兽 · 围栏畜牧（沉静墨炭：牧场概览 / 自动屠宰上限表 / 已驯服动物 / 山海图鉴）
      if (typeof Ranching.ensureRanchState === 'function') {
        try { Ranching.ensureRanchState(g); } catch (_) {}
      }
      const speciesOf = (b) => b?.speciesId || b?.species || '';
      const spName = (id) => BEAST_SPECIES[id]?.name || id || '灵兽';
      const beastIco = (id) => {
        const url = this.game.sprites?.getUnitDataUrl?.(id);
        return url ? `<img class="px-icon" src="${url}" alt="" draggable="false" />` : this._uiIco('beast', 16);
      };
      const penAnimalIds = (() => {
        const fromMod = Array.isArray(Ranching.PEN_ANIMAL_SPECIES) ? Ranching.PEN_ANIMAL_SPECIES
          : (Ranching.PEN_ANIMAL_SPECIES && typeof Ranching.PEN_ANIMAL_SPECIES === 'object' ? Object.keys(Ranching.PEN_ANIMAL_SPECIES) : null);
        const ids = (fromMod && fromMod.length ? fromMod : Object.keys(BEAST_SPECIES).filter(id => BEAST_SPECIES[id]?.penAnimal));
        return ids.filter(id => Object.hasOwn(BEAST_SPECIES, id));
      })();
      const allBeasts = (Array.isArray(g.beasts) ? g.beasts : []).filter(b => b && typeof b === 'object' && Number(b.hp) > 0 && !b.dead);
      const tamed = allBeasts.filter(b => b.tamed);
      const keepScroll = () => { const st = bodyEl.scrollTop; this.renderModal(); bodyEl.scrollTop = st; };

      const head = document.createElement('div');
      head.className = 'cz-toolbar';
      head.innerHTML = `<span class="cz-muted">靠近野生灵兽按 F 喂食结契 · 野兽可在检视卡中标记狩猎 · 宗门畜牧牌插入闭合牧栏即成牧场</span>`;
      if (g.hasTech?.('mecha_beasts') || g._devGodMode) {
        const qilinBtn = document.createElement('button');
        qilinBtn.type = 'button';
        qilinBtn.className = 'cz-btn sm';
        qilinBtn.textContent = '锻造机甲麒麟';
        qilinBtn.title = '消耗 1 天工机甲核 + 20 纯化灵石';
        qilinBtn.addEventListener('click', () => {
          if (!g.hasTech('mecha_beasts')) { g.toast('请先研究【机械山海工程】科技！', 'warn'); return; }
          if (!g.consumeCost({ mech_core: 1, spirit_stone: 20 })) { g.toast('需要 1 天工机甲核 + 20 纯化灵石！', 'warn'); return; }
          const b = createBeast('mecha_qilin', g.player.x + 30, g.player.y, true);
          g.beasts.push(b);
          g.stats.tamedCount += 1;
          g.audio.play('tame');
          g.toast('传说神兽【机甲麒麟】降临宗门！按 R 御空，按 Q 释放等离子光束！', 'good');
          evaluateTutorial(g);
          this.renderModal();
        });
        head.appendChild(qilinBtn);
      }
      bodyEl.appendChild(head);

      // 1. 牧场概览
      if (typeof Ranching.computePenEnclosures === 'function' && g.worlds?.surface) {
        try { Ranching.computePenEnclosures(g, g.worlds.surface); } catch (_) {}
      }
      const pens = Array.isArray(g.ranch?.pens) ? g.ranch.pens : [];
      const penCard = document.createElement('section');
      penCard.className = 'cz-card cz-ranch-pens';
      penCard.dataset.ranchPens = '1';
      penCard.innerHTML = `<div class="cz-card-title">宗门牧场<span class="cz-card-aside">${pens.length} 处</span></div>`;
      if (pens.length === 0) {
        penCard.insertAdjacentHTML('beforeend', '<div class="cz-empty">尚无牧场：用木制牧栏围出闭合区域，再在其中插下宗门畜牧牌</div>');
      } else {
        pens.forEach((pen, i) => {
          const occ = Array.isArray(pen?.occupants) ? pen.occupants.length : Math.max(0, Math.floor(Number(pen?.occupants) || 0));
          const demand = Number(pen?.nutritionDemand) || 0;
          const supply = Number(pen?.nutritionSupply) || 0;
          const short = pen?.enclosed && demand > supply + 0.001;
          const row = document.createElement('div');
          row.className = 'cz-ranch-pen-row';
          row.dataset.penKey = String(pen?.key ?? `${pen?.tx},${pen?.ty}`);
          row.innerHTML = `
            <span class="cz-ranch-pen-name">牧场 #${i + 1}</span>
            <span class="cz-muted">${pen?.enclosed ? `${Math.max(0, Math.floor(Number(pen?.tileCount ?? pen?.area ?? pen?.tiles?.length) || 0))} 格` : '围栏未闭合'}</span>
            <span class="cz-muted">草料 <b class="num${short ? ' bad' : ''}">${demand.toFixed(1)} / ${supply.toFixed(1)}</b></span>
            <span class="cz-muted">放养 <b class="num">${occ}</b> 头</span>
            <span class="cz-ranch-pen-state ${pen?.enclosed ? (short ? 'warn' : 'ok') : 'bad'}">${pen?.enclosed ? (short ? '草料不足' : '运转良好') : '待闭合'}</span>
          `;
          const loc = document.createElement('button');
          loc.type = 'button';
          loc.className = 'cz-btn sm';
          loc.textContent = '查看';
          loc.title = '关闭卷轴并在检视卡中查看该畜牧牌';
          loc.addEventListener('click', () => {
            const w = g.worlds?.surface;
            const t = w && typeof World.getTile === 'function' ? World.getTile(w, pen.tx, pen.ty, false) : null;
            this.closeModal();
            if (t?.building && g.colonyHud?.selectEntity) {
              g.colonyHud.selectEntity({ kind: 'building', ref: t.building, tx: pen.tx, ty: pen.ty });
              g.colonyHud.center?.(g.colonyHud.state?.selectedEntity);
            }
          });
          row.appendChild(loc);
          penCard.appendChild(row);
        });
      }
      bodyEl.appendChild(penCard);

      // 2. 自动屠宰上限表
      const limits = (g.ranch?.autoSlaughter && typeof g.ranch.autoSlaughter === 'object') ? g.ranch.autoSlaughter : {};
      const canSetLimit = typeof Ranching.setAutoSlaughterLimit === 'function';
      const limCard = document.createElement('section');
      limCard.className = 'cz-card cz-ranch-limits';
      limCard.dataset.ranchLimits = '1';
      limCard.innerHTML = `
        <div class="cz-card-title">自动屠宰上限<span class="cz-card-aside">超出上限的牲畜由门人自动宰杀 · 点数值恢复不限</span></div>
        <div class="cz-lim-row cz-lim-head">
          <span></span><span>物种</span><span class="num">公 / 母 / 幼</span><span>成年公上限</span><span>成年母上限</span><span>幼崽上限</span>
        </div>
      `;
      const FIELDS = [['adultM', 'M'], ['adultF', 'F'], ['juvenile', 'J']];
      for (const sid of penAnimalIds) {
        const mine = tamed.filter(b => speciesOf(b) === sid);
        const cM = mine.filter(b => b.ageStage !== 'juvenile' && b.sex === 'M').length;
        const cF = mine.filter(b => b.ageStage !== 'juvenile' && b.sex === 'F').length;
        const cJ = mine.filter(b => b.ageStage === 'juvenile').length;
        const counts = { adultM: cM, adultF: cF, juvenile: cJ };
        const row = document.createElement('div');
        row.className = `cz-lim-row${mine.length ? '' : ' empty'}`;
        row.dataset.ranchSpecies = sid;
        row.innerHTML = `
          <span class="cz-row-ico">${beastIco(sid)}</span>
          <span class="cz-lim-name">${this._esc(spName(sid))}</span>
          <span class="num cz-lim-counts">${cM} / ${cF} / ${cJ}</span>
        `;
        for (const [field] of FIELDS) {
          const raw = limits?.[sid]?.[field];
          const val = (raw === null || raw === undefined || !Number.isFinite(Number(raw))) ? null : Math.max(0, Math.min(50, Math.floor(Number(raw))));
          const step = document.createElement('span');
          step.className = `cz-step${val === null ? ' unlimited' : ''}`;
          const set = (next) => {
            if (!canSetLimit) { g.toast?.('畜牧模块尚未就绪', 'warn'); return; }
            if (g.multiplayer?.connected && !g.multiplayer.isHost) {
              NetAuthority.dispatchCommand(g, 'ranching:set_slaughter_limit', { speciesId: sid, field, value: next }, {
                onAck: () => {
                  g.audio?.play?.('click');
                  keepScroll();
                },
              });
              return;
            }
            Ranching.setAutoSlaughterLimit(g, sid, field, next);
            g.audio?.play?.('click');
            keepScroll();
          };
          const minus = document.createElement('button');
          minus.type = 'button';
          minus.textContent = '-';
          minus.title = '降低上限';
          minus.disabled = !canSetLimit || val === 0;
          minus.addEventListener('click', () => set(val === null ? Math.max(0, counts[field]) : Math.max(0, val - 1)));
          const valBtn = document.createElement('button');
          valBtn.type = 'button';
          valBtn.className = 'cz-step-val num';
          valBtn.textContent = val === null ? '不限' : String(val);
          valBtn.title = '恢复不限';
          valBtn.disabled = !canSetLimit || val === null;
          valBtn.addEventListener('click', () => set(null));
          const plus = document.createElement('button');
          plus.type = 'button';
          plus.textContent = '+';
          plus.title = '提高上限';
          plus.disabled = !canSetLimit || val === null;
          plus.addEventListener('click', () => set(val >= 50 ? null : val + 1));
          step.append(minus, valBtn, plus);
          row.appendChild(step);
        }
        limCard.appendChild(row);
      }
      bodyEl.appendChild(limCard);

      // 3. 已驯服动物
      const tameCard = document.createElement('section');
      tameCard.className = 'cz-card cz-ranch-tamed';
      tameCard.dataset.ranchTamed = '1';
      tameCard.innerHTML = `<div class="cz-card-title">已驯服动物<span class="cz-card-aside">${tamed.length} 头</span></div>`;
      if (tamed.length === 0) {
        tameCard.insertAdjacentHTML('beforeend', '<div class="cz-empty">尚未驯服任何灵兽或家畜</div>');
      }
      const penIndex = new Map(pens.map((p, i) => [String(p?.key ?? `${p?.tx},${p?.ty}`), i + 1]));
      for (const b of tamed) {
        const sid = speciesOf(b);
        const sp = BEAST_SPECIES[sid] || {};
        const ridden = g.player?.mountId === b.id;
        const isPen = !!sp.penAnimal;
        const juvenile = b.ageStage === 'juvenile';
        const sexTxt = b.sex === 'F' ? '母' : b.sex === 'M' ? '公' : '—';
        const pct = (v) => Math.round(Math.max(0, Math.min(1, Number(v) || 0)) * 100);
        let stateTxt = '';
        if (juvenile) stateTxt = `成长 ${pct(b.growthProgress)}%`;
        else if (b.sex === 'F' && Number(b.pregnantProgress) > 0) stateTxt = `怀孕 ${pct(b.pregnantProgress)}%`;
        else if (sp.productId && Number.isFinite(Number(b.productProgress))) stateTxt = `${ITEMS[sp.productId]?.name || '产出'} ${pct(b.productProgress)}%`;
        else stateTxt = isPen ? '待产' : (sp.flying ? '可御空' : '陆行坐骑');
        const penNo = b.penMarkerKey ? penIndex.get(String(b.penMarkerKey)) : null;
        const row = document.createElement('div');
        row.className = `cz-row cz-beast-row${ridden ? ' selected' : ''}`;
        row.dataset.beastId = String(b.id ?? '');
        row.innerHTML = `
          <span class="cz-row-ico">${beastIco(sid)}</span>
          <span class="cz-row-name"><b>${this._esc(b.name || spName(sid))}</b><small>${this._esc(spName(sid))}</small></span>
          <span class="cz-muted">${sexTxt} · ${juvenile ? '幼崽' : '成年'}</span>
          <span class="cz-muted">${this._esc(stateTxt)}</span>
          <span class="cz-muted">${penNo ? `牧场 #${penNo}` : (isPen ? '未入栏' : `气血 ${Math.ceil(Number(b.hp) || 0)}`)}</span>
          <span class="cz-row-act"></span>
        `;
        const act = row.querySelector('.cz-row-act');
        if ((!isPen && sp.rideable !== false) || Number(sp.rideSpeed) > 0) {
          const rb = document.createElement('button');
          rb.type = 'button';
          rb.className = 'cz-btn sm';
          rb.textContent = ridden ? '下马' : '骑乘';
          rb.addEventListener('click', () => {
            g.player.mountId = ridden ? null : b.id;
            b.x = g.player.x; b.y = g.player.y;
            this.closeModal();
          });
          act.appendChild(rb);
        }
        if (isPen && typeof Ranching.slaughterBeast === 'function') {
          const sb = document.createElement('button');
          sb.type = 'button';
          sb.className = 'cz-btn sm cz-btn-danger';
          sb.textContent = '屠宰';
          sb.title = `宰杀【${b.name || spName(sid)}】获取肉、皮、骨`;
          sb.addEventListener('click', () => {
            const res = NetAuthority.dispatchCommand(g, 'ranching:slaughter', { beastId: b.id }, { onAck: keepScroll });
            if (res && res.ok === false && res.reason) g.toast?.('当前无法屠宰该牲畜', 'warn');
            g.syncInventorySlots?.();
            keepScroll();
          });
          act.appendChild(sb);
        }
        tameCard.appendChild(row);
      }
      bodyEl.appendChild(tameCard);

      // 4. 山海灵兽图鉴（默认收起）
      const fold = document.createElement('div');
      fold.className = `cz-fold${this.beastCodexOpen ? ' open' : ''}`;
      const fHead = document.createElement('button');
      fHead.type = 'button';
      fHead.className = 'cz-fold-head';
      fHead.innerHTML = `<span>山海灵兽图鉴 <b>${Object.keys(BEAST_SPECIES).length}</b> 种</span><span class="cz-fold-toggle">${this.beastCodexOpen ? '收起' : '展开'}</span>`;
      fHead.addEventListener('click', () => { this.beastCodexOpen = !this.beastCodexOpen; keepScroll(); });
      const fBody = document.createElement('div');
      fBody.className = 'cz-fold-body';
      const grid = document.createElement('div');
      grid.className = 'cz-icon-grid';
      for (const [sid, sp] of Object.entries(BEAST_SPECIES)) {
        const cell = document.createElement('div');
        cell.className = 'cz-icon-cell';
        cell.dataset.beastSpecies = sid;
        const loot = Array.isArray(sp.huntLoot) ? sp.huntLoot.map(l => {
          const lid = Array.isArray(l) ? l[0] : (l?.id || l?.item);
          const lq = Array.isArray(l) ? l[1] : (l?.qty ?? l?.count ?? 1);
          return lid ? `${ITEMS[lid]?.name || lid}×${lq}` : '';
        }).filter(Boolean).join('、') : '';
        cell.title = `${sp.name} · ${sp.role || '山海灵兽'}\n偏好食物：${ITEMS[sp.food]?.name || sp.food || '—'} · 气血 ${sp.hp ?? '—'} · 攻 ${sp.dmg ?? '—'}${loot ? `\n狩猎所得：${loot}` : ''}`;
        cell.innerHTML = beastIco(sid);
        grid.appendChild(cell);
      }
      fBody.appendChild(grid);
      fold.append(fHead, fBody);
      bodyEl.appendChild(fold);
    }
  }

  _createCaveResonancePanel() {
    const g = this.game;
    const canInd = g._devGodMode || g.isUnlocked('resonance_industry');
    const canAsc = g._devGodMode || g.isUnlocked('mountain_ascension');
    if (!canInd && !canAsc) return null;

    const world = g.worlds?.surface;
    const furnaces = (canInd && world && typeof Resonance.findResonanceFurnaces === 'function')
      ? Resonance.findResonanceFurnaces(world)
      : [];
    const bestCave = (world && typeof Resonance.findBestCaveSanctuary === 'function')
      ? Resonance.findBestCaveSanctuary(world)
      : null;

    const box = document.createElement('div');
    box.className = 'v29-section-box resonance';

    const head = document.createElement('div');
    head.className = 'v29-card-top';
    head.innerHTML = `
      <span class="v29-collapse-title" style="color:#7dd3fc;">山腹洞府共鸣工坊 & 洞府破境大典</span>
      <div class="v29-head-pills">
        ${canInd ? `<span class="v29-pill sky">共鸣炉 ×${furnaces.length}</span>` : ''}
        ${bestCave ? `<span class="v29-pill jade">最佳洞府：${this._esc(bestCave.tierName || '山洞')} · 共鸣 ${this._safeInt(bestCave.score, 0)}</span>` : '<span class="v29-pill">暂未凿出山腹洞府</span>'}
      </div>
    `;
    box.appendChild(head);

    if (canInd) {
      if (furnaces.length > 0) {
        for (const f of furnaces.slice(0, 6)) {
          const row = document.createElement('div');
          row.className = 'v29-furnace-row';
          const isOver = f.mode === 'overclock';
          const rm = f.room || {};
          const spd = Number.isFinite(Number(rm.factorySpeedMult)) ? Number(rm.factorySpeedMult).toFixed(2) : '1.00';
          row.innerHTML = `
            <div>
              <b style="color:#e0f2fe;">地脉共鸣炉 (${this._safeInt(f.tx, 0)}, ${this._safeInt(f.ty, 0)})</b>
              <span class="v29-pill ${rm.score >= 60 ? 'jade' : 'sky'}" style="margin-left:4px;">${this._esc(rm.tierName || '洞府')} · ${this._safeInt(rm.score, 0)}分</span>
              <span style="margin-left:6px;font-size:11px;color:#cbd5e1;">${rm.thermalStable ? '恒温20°C · ' : ''}产速 ×${spd} · ${isOver ? '超频(+45%/升扰动)' : '静默(稳山灵)'}</span>
            </div>
          `;
          const btns = document.createElement('div');
          btns.className = 'v29-btn-row';
          const modeBtn = document.createElement('button');
          modeBtn.type = 'button';
          modeBtn.className = isOver ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
          modeBtn.textContent = isOver ? '切回静默调和' : '切至超频 (+45%)';
          modeBtn.addEventListener('click', () => {
            Resonance.toggleFurnaceMode?.(g, f.tx, f.ty);
            this.renderModal();
          });
          const jumpBtn = document.createElement('button');
          jumpBtn.type = 'button';
          jumpBtn.className = 'btn-secondary btn-sm';
          jumpBtn.textContent = '定位';
          jumpBtn.addEventListener('click', () => {
            this.closeModal();
            g.panCameraToTile?.(f.tx, f.ty);
          });
          btns.append(modeBtn, jumpBtn);
          row.appendChild(btns);
          box.appendChild(row);
        }
      } else {
        const hint = document.createElement('div');
        hint.style.cssText = 'font-size:11px;color:#cbd5e1;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;';
        hint.innerHTML = `<span>掏开天然山岩开辟带山顶覆岩的洞厅，再安放【地脉共鸣炉】即可享恒温与晶脉共鸣提速，并在此切换静默/超频模式。</span>`;
        if (bestCave && Number.isFinite(bestCave.tx) && Number.isFinite(bestCave.ty)) {
          const jBtn = document.createElement('button');
          jBtn.type = 'button';
          jBtn.className = 'btn-secondary btn-sm';
          jBtn.textContent = `跳至洞府 (${bestCave.tx},${bestCave.ty})`;
          jBtn.addEventListener('click', () => {
            this.closeModal();
            g.panCameraToTile?.(bestCave.tx, bestCave.ty);
          });
          hint.appendChild(jBtn);
        }
        box.appendChild(hint);
      }
    }

    if (canAsc) {
      const alive = (g.disciples || []).filter(d => d && d.hp > 0 && !d._isAllyReinforcement);
      const ascRow = document.createElement('div');
      ascRow.className = 'v29-ascension-strip';
      ascRow.innerHTML = `
        <span style="color:#e9d5ff;"><b>山腹洞府破境大典</b> · 借洞府共鸣度大幅提升门人突破品质并赐予「山魂铭器」光环！</span>
      `;
      const ctrl = document.createElement('div');
      ctrl.className = 'v29-btn-row';
      const sel = document.createElement('select');
      sel.className = 'v29-select';
      for (const d of alive) {
        const opt = document.createElement('option');
        opt.value = String(d.id);
        opt.textContent = `${d.name} (Lv.${this._safeInt(d.level, 1)}${d.mountainSoulAura ? ' · 山魂' : ''})`;
        sel.appendChild(opt);
      }
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'btn-primary btn-sm';
      goBtn.disabled = alive.length === 0;
      goBtn.textContent = '开启洞府破境大典';
      goBtn.addEventListener('click', () => {
        const chosenId = sel.value || alive[0]?.id || null;
        Resonance.startMountainAscension?.(g, chosenId);
        this.renderModal();
      });
      if (alive.length > 0) ctrl.appendChild(sel);
      ctrl.appendChild(goBtn);
      ascRow.appendChild(ctrl);
      box.appendChild(ascRow);
    }

    return box;
  }

  _createTraditionsSection() {
    const g = this.game;
    if (!g._devGodMode && !g.isUnlocked('sect_traditions')) return null;
    const st = typeof Traditions.ensureTraditionsState === 'function' ? Traditions.ensureTraditionsState(g) : null;
    if (!st) return null;

    const defs = Object.values(Traditions.TRADITION_DEFS || {});
    const activeIds = Array.isArray(st.active) ? st.active : [];
    const candIds = Array.isArray(st.candidates) ? st.candidates : [];
    const maxActive = Traditions.MAX_ACTIVE_TRADITIONS || 3;

    const sec = document.createElement('div');
    sec.className = 'v29-section-box traditions';

    const head = document.createElement('div');
    head.className = 'v29-card-top';
    head.innerHTML = `
      <span class="v29-collapse-title">宗门传世传统与空间记忆</span>
      <div class="v29-head-pills">
        <span class="v29-pill gold">已立宗法 ${activeIds.length}/${maxActive}</span>
        <span class="v29-pill jade">空间记忆 ${Array.isArray(st.memories) ? st.memories.length : 0} 条</span>
      </div>
    `;
    sec.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'v29-subgrid';
    for (const def of defs) {
      const isActive = activeIds.includes(def.id);
      const isCand = candIds.includes(def.id);
      const card = document.createElement('div');
      card.className = `v29-card ${isActive ? 'active' : ''}`;
      if (!isActive && !isCand && !g._devGodMode) card.style.opacity = '0.72';
      card.innerHTML = `
        <div class="v29-card-top">
          <span class="v29-card-name">${this._esc(def.name)} · <span style="font-weight:400;color:#e6bc66;">${this._esc(def.tagline || '')}</span></span>
          <span class="v29-pill ${isActive ? 'gold' : isCand ? 'jade' : ''}">${isActive ? '已立宗法' : isCand ? '可确立' : '待机缘'}</span>
        </div>
        <div style="font-size:11px;color:#e6dac4;line-height:1.45;">${this._esc(def.desc || '')}</div>
        <div style="font-size:10.5px;color:#b8aa92;">${this._esc(isActive || isCand ? (def.creed || '') : (def.triggerHint || ''))}</div>
      `;
      const actRow = document.createElement('div');
      actRow.className = 'v29-btn-row';
      if (isActive) {
        const revBtn = document.createElement('button');
        revBtn.type = 'button';
        revBtn.className = 'btn-secondary btn-sm';
        revBtn.textContent = '卸下此宗法';
        revBtn.addEventListener('click', () => {
          Traditions.revokeTradition?.(g, def.id);
          g.audio.play('click');
          this.renderModal();
        });
        actRow.appendChild(revBtn);
      } else if (isCand || g._devGodMode) {
        const adoptBtn = document.createElement('button');
        adoptBtn.type = 'button';
        adoptBtn.className = 'btn-primary btn-sm';
        const full = activeIds.length >= maxActive;
        adoptBtn.disabled = full;
        adoptBtn.textContent = full ? `已满 ${maxActive}/${maxActive}（请先卸下一条）` : '立为传世宗法';
        adoptBtn.addEventListener('click', () => {
          Traditions.adoptTradition?.(g, def.id, { force: !!g._devGodMode });
          this.renderModal();
        });
        actRow.appendChild(adoptBtn);
      }
      if (actRow.childElementCount > 0) card.appendChild(actRow);
      grid.appendChild(card);
    }
    sec.appendChild(grid);

    const memories = Array.isArray(st.memories) ? [...st.memories].reverse() : [];
    if (memories.length > 0) {
      const mTitle = document.createElement('div');
      mTitle.style.cssText = 'font-size:11.5px;font-weight:700;color:#fde68a;margin-top:2px;';
      mTitle.textContent = '门人山河空间记忆（锚定真实关隘与洞府坐标，点击可寻迹回望）';
      sec.appendChild(mTitle);

      const mList = document.createElement('div');
      mList.className = 'v29-memory-list';
      for (const m of memories.slice(0, 16)) {
        const row = document.createElement('div');
        row.className = 'v29-memory-item';
        const locTxt = m.location && Number.isFinite(m.location.tx) && Number.isFinite(m.location.ty)
          ? `(${this._safeInt(m.location.tx, 0)}, ${this._safeInt(m.location.ty, 0)})`
          : '';
        const span = document.createElement('span');
        span.innerHTML = `<b style="color:var(--gold)">第${this._safeInt(m.day, 1)}日</b> · ${this._esc(m.label || '山河留痕')} ${locTxt ? `<span style="color:var(--text-muted)">${locTxt}</span>` : ''}`;
        row.appendChild(span);
        if (m.location && Number.isFinite(m.location.tx) && Number.isFinite(m.location.ty)) {
          const jBtn = document.createElement('button');
          jBtn.type = 'button';
          jBtn.className = 'btn-secondary btn-sm';
          jBtn.style.cssText = 'font-size:10px;padding:1px 6px;flex-shrink:0;';
          jBtn.textContent = '寻迹';
          jBtn.addEventListener('click', () => {
            this.closeModal();
            g.panCameraToTile?.(m.location.tx, m.location.ty);
          });
          row.appendChild(jBtn);
        }
        mList.appendChild(row);
      }
      sec.appendChild(mList);
    }
    return sec;
  }

  _createKinshipSection() {
    const g = this.game;
    const st = typeof Kinship.ensureKinshipState === 'function' ? Kinship.ensureKinshipState(g) : null;
    if (!st) return null;
    const masterworks = typeof Kinship.getSectMasterworks === 'function' ? Kinship.getSectMasterworks(g) : [];
    const pairs = Object.values(st.pairs || {})
      .filter(p => p && (p.friendship || 0) >= 20)
      .sort((a, b) => (b.friendship || 0) - (a.friendship || 0));
    const mentors = Object.values(st.mentors || {}).filter(Boolean);
    const memorials = Array.isArray(st.memorials) ? st.memorials : [];

    const sec = document.createElement('div');
    sec.className = 'kinship-section';

    const head = document.createElement('div');
    head.className = 'formation-head';
    head.innerHTML = `
      <span style="font-size:12.5px;font-weight:700;color:#7de8d2;">
        同门关系网、师承谱与署名传奇杰作
        <span style="font-weight:400;font-size:11px;color:var(--text-muted);margin-left:6px;">
          师徒 ${mentors.length} 组 · 知交 ${pairs.length} 对 · 传世杰作 ${masterworks.length} 件
        </span>
      </span>
    `;
    const forgeBtn = document.createElement('button');
    forgeBtn.type = 'button';
    forgeBtn.className = 'btn-secondary btn-sm';
    forgeBtn.style.cssText = 'font-size:11px;padding:3px 9px;border-color:var(--gold);color:#fde68a;';
    forgeBtn.textContent = '邀同门挚友共铸杰作';
    forgeBtn.title = '当两位存活门人友情 ≥60 且含巧匠/高阶门人，备齐精铁/灵石/芯片即可合铸署名传奇杰作（如续阵匣、灵脉聚能芯、青锋斩煞剑）！';
    forgeBtn.addEventListener('click', () => {
      const res = Kinship.triggerMasterworkCreation?.(g, !!g._devGodMode ? { force: true } : false);
      if (res && !res.ok) {
        if (res.reason === 'cooldown') {
          g.toast(`同门巧匠仍在沉淀灵感，还需冷却 ${this._safeInt(res.remaining, 1)} 秒方可再次共铸！`, 'warn');
        } else if (res.reason === 'no_close_friends') {
          g.toast('尚无友情 ≥60 的同门挚友（门人同场施工、围炉夜话、演武切磋与搀扶急救会自然加深友情！）', 'warn');
        } else if (res.reason === 'not_enough_disciples') {
          g.toast('需至少 2 名存活门人方可共铸同门杰作！', 'warn');
        }
      }
      this.renderModal();
    });
    head.appendChild(forgeBtn);
    sec.appendChild(head);

    if (mentors.length > 0 || pairs.length > 0 || memorials.length > 0) {
      const relBar = document.createElement('div');
      relBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;';
      for (const m of mentors.slice(0, 6)) {
        const sp = document.createElement('span');
        sp.className = 'kin-rel-pill mentor';
        sp.textContent = `${m.mentorName} ⟶ 授业 ⟶ ${m.apprenticeName} (传艺×${m.lessons || 1})`;
        relBar.appendChild(sp);
      }
      for (const p of pairs.slice(0, 6)) {
        const sp = document.createElement('span');
        sp.className = 'kin-rel-pill';
        sp.title = p.sharedMemories?.length ? `共同记忆：${p.sharedMemories.map(x => x.label || x.text).slice(0, 3).join('、')}` : '同门情谊';
        sp.textContent = `${p.aName} × ${p.bName} · ${p.tier?.name || '同门'} (${Math.round(p.friendship || 0)})`;
        relBar.appendChild(sp);
      }
      for (const mem of memorials.slice(0, 3)) {
        const sp = document.createElement('span');
        sp.className = 'kin-rel-pill';
        sp.style.cssText = 'border-color:#94a3b8;color:#cbd5e1;';
        sp.textContent = `${mem.mournerName} 铭记故友 ${mem.fallenName} 遗愿`;
        relBar.appendChild(sp);
      }
      sec.appendChild(relBar);
    }

    if (masterworks.length > 0) {
      const mwGrid = document.createElement('div');
      mwGrid.className = 'kinship-grid';
      for (const mw of masterworks.slice(0, 12)) {
        const creators = Array.isArray(mw.creators) ? mw.creators.map(c => c.name).join(' × ') : '宗门巧匠';
        const mwYear = this._safeInt(mw.year, 1);
        const mwDay = this._safeInt(mw.day, 1);
        const mwFriend = this._safeInt(mw.friendshipAtCreation, 60);
        const card = document.createElement('div');
        card.className = 'masterwork-card';
        card.innerHTML = `
          <div class="item-card-head">
            <span style="font-weight:700;color:#fde68a;font-size:12px;">${this._pxIconHtml(mw.itemId, mw.icon || '', 'px-icon-sm')} ${this._esc(mw.name || mw.baseName)}</span>
            <span class="badge-tag">第${mwYear}年·D${mwDay}</span>
          </div>
          <div style="font-size:10.5px;color:#7de8d2;margin:2px 0;">署名：${this._esc(creators)} · 默契 ${mwFriend}</div>
          <div style="font-size:11px;color:#dfd4c2;line-height:1.45;">${this._esc(mw.story || '')}</div>
          <div style="font-size:10.5px;color:#fbbf24;margin-top:3px;">${this._esc(mw.effectDesc || '')}</div>
        `;
        mwGrid.appendChild(card);
      }
      sec.appendChild(mwGrid);
    } else {
      const tip = document.createElement('div');
      tip.style.cssText = 'font-size:11px;color:var(--text-muted);line-height:1.5;';
      tip.textContent = '门人围炉夜话、演武切磋、同场施工与急救搀扶会真实累计友情与师徒传艺；当挚友（友情≥60）与天工巧匠灵感迸发时，将消耗精铁/灵石/芯片共铸带署名与来历故事的传奇杰作（如续阵匣、灵脉聚能芯、青锋斩煞剑）！';
      sec.appendChild(tip);
    }
    return sec;
  }

  // ===== [M] 无限嵌套星图：九州大陆 → 沧澜灵星 → 太初星系 → 紫微星河 → 鸿蒙星海 → 大千宇宙 → 第N重多元宇宙∞ =====
  _renderWorldMapBody(bodyEl) {
    return renderUnifiedSpaceAstrolabe(this, bodyEl, SpaceBattle.startSpaceBattle);
  }

  _renderWorldMapBodyLegacyUnused(bodyEl) {
    const g = this.game;
    ensureCosmicState(g);

    const scaleBar = document.createElement('div');
    scaleBar.className = 'cosmos-scale-bar';
    bodyEl.appendChild(scaleBar);

    const lawsBar = document.createElement('div');
    lawsBar.className = 'cosmic-laws-bar hidden';
    bodyEl.appendChild(lawsBar);

    // v2.8 九州动态风云横条：实时列国战线、盟约徽章、血月盟友恩情与在访外交使者委托
    const diploStrip = document.createElement('div');
    diploStrip.className = 'diplomacy-live-strip hidden';
    bodyEl.appendChild(diploStrip);

    // v3.6.0 灵脉锚点缩地传送网 & 当前环境砖块共鸣条
    const waystones = SandboxFusion.getSpiritWaystones(g);
    const sfState = SandboxFusion.ensureSandboxFusionState(g);
    const fMods = SandboxFusion.getFusionStatModifiers(g);
    if (waystones.length > 0) {
      const wsStrip = document.createElement('div');
      wsStrip.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:8px 10px;margin-bottom:8px;border:1px solid rgba(56,249,215,0.28);border-radius:8px;background:rgba(12,24,34,0.68);font-size:12px;';
      const cdTxt = fMods.zeroTeleportCd ? '零冷却' : (sfState.waystoneCd > 0 ? `冷却 ${Math.ceil(sfState.waystoneCd)}s` : '就绪');
      const resTag = fMods.resonance ? `<span style="color:${fMods.resonance.color};margin-left:6px;">[当前共鸣: ${this._esc(fMods.resonance.name)}]</span>` : '';
      wsStrip.innerHTML = `<span style="font-weight:700;color:#38f9d7;">灵脉锚点传送 (${cdTxt})</span>${resTag}`;
      for (const ws of waystones.slice(0, 8)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-secondary btn-sm';
        b.disabled = !fMods.zeroTeleportCd && sfState.waystoneCd > 0;
        b.textContent = ws.name;
        b.addEventListener('click', () => {
          const res = SandboxFusion.teleportToWaystone(g, ws.id);
          if (res?.ok) this.closeModal();
          else g.toast(res?.reason === 'cooldown' ? `灵脉回充中（剩余 ${res.secondsLeft}s）` : '当前战斗或秘境中不可传送', 'warn');
        });
        wsStrip.appendChild(b);
      }
      bodyEl.appendChild(wsStrip);
    }

    // v3.4.0 高空 3D 可旋转星球大地图 + 侧栏直接置顶，打开 [M] 第一屏即刻聚焦星球与战局！
    const layout = document.createElement('div');
    layout.className = 'worldmap-layout';

    const canvasWrap = document.createElement('div');
    canvasWrap.className = 'globe-canvas-wrap';
    canvasWrap.style.cssText = 'width:100%;height:100%;min-height:0;';

    const mapCanvas = document.createElement('canvas');
    mapCanvas.id = 'worldMapCanvas';
    mapCanvas.className = 'globe-canvas';
    mapCanvas.width = 620;
    mapCanvas.height = 460;
    mapCanvas.style.cssText = 'width:100%;height:100%;max-width:none;aspect-ratio:auto;border:none;';
    canvasWrap.appendChild(mapCanvas);

    // 高空 3D 星球左上角经纬/地貌浮卡 + 右下角缩放/本宗/返回地面快捷钮
    const globeInfoCard = document.createElement('div');
    globeInfoCard.className = 'globe-info-card hidden';
    globeInfoCard.style.top = '44px';
    canvasWrap.appendChild(globeInfoCard);

    const globeControls = document.createElement('div');
    globeControls.className = 'globe-controls hidden';
    globeControls.style.bottom = '36px';
    const mkGlobeBtn = (txt, title, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'globe-action-btn';
      b.textContent = txt;
      b.title = title;
      b.addEventListener('click', onClick);
      return b;
    };
    globeControls.append(
      mkGlobeBtn('＋', '放大星球视角（最高 6.5×）', () => { this._planetGlobe?.setZoom((this._planetGlobe.zoom || 1) * 1.32); }),
      mkGlobeBtn('－', '缩小星球视角', () => { this._planetGlobe?.setZoom((this._planetGlobe.zoom || 1) * 0.76); }),
      mkGlobeBtn('近景', '切换近景勘察与全景星体', () => {
        if (!this._planetGlobe) return;
        const nextZ = this._planetGlobe.zoom < 3.0 ? 3.8 : 1.0;
        this._planetGlobe.focusLonLat(this._planetGlobe.viewLon, this._planetGlobe.viewLat, { zoom: nextZ });
      }),
      mkGlobeBtn('本宗', '镜头对准太初本宗', () => {
        if (this._planetGlobe) this._planetGlobe.focusLonLat(this._planetGlobe._homeLon || 0, this._planetGlobe._homeLat || 24, { zoom: Math.max(this._planetGlobe.zoom, 2.2) });
      }),
      mkGlobeBtn('返回地面', '返回地面方格灵域', () => { this.closeModal(); })
    );
    canvasWrap.appendChild(globeControls);
    layout.appendChild(canvasWrap);

    const side = document.createElement('div');
    side.className = 'worldmap-sidebar';
    side.tabIndex = 0;
    side.setAttribute('aria-label', '势力详情与外交');
    layout.appendChild(side);
    bodyEl.appendChild(layout);

    // v6.0.0 Milestone 6: 天地一体星舰船坞 · 近地轨道星港 · 四大非换皮深空实景航区总控台（拒绝空洞叠盒子，把地表工业与深空玩法真正打通！）
    renderGroundedAerospaceHubPanel(this, bodyEl, SpaceBattle.startSpaceBattle);

    // 次级战略面板置于主星球视口下方，且默认折叠收起，保持高视野清爽布局
    // v2.9 紧凑可折叠「四关镇山河 & 流域山灵」战略面板（严格渐进隐藏，仅在九州层且已解锁相关系统时显现）
    const passEcoWrap = document.createElement('div');
    passEcoWrap.className = 'v29-section-box hidden';
    bodyEl.appendChild(passEcoWrap);

    // v3.0 紧凑可折叠「天机威胁 · 天外升维链 · 巡天母舰」战略面板（严格渐进隐藏）
    const v30ThreatWrap = document.createElement('div');
    v30ThreatWrap.className = 'v29-section-box hidden';
    bodyEl.appendChild(v30ThreatWrap);

    // v2.6 程序化肉鸽秘境快捷入口条（筑基后或自由模式即刻显现）
    const canRealm = (g.player?.realm || 0) >= 1 || g.tutorialDone || !!g._devGodMode;
    if (canRealm) {
      const rStrip = document.createElement('div');
      rStrip.className = 'realm-strip-compact';
      rStrip.innerHTML = `
        <span style="font-size:12px;color:#e9d5ff;"><b>程序化肉鸽秘境</b> · 深入撤离博弈斩获【秘境阵芯】${g.realmBestDepth ? `（最深第 <b style="color:var(--gold)">${g.realmBestDepth}</b> 房）` : ''}</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn-secondary btn-sm" data-realm-go="sword_ruin">上古剑墟</button>
          <button type="button" class="btn-secondary btn-sm" data-realm-go="cyber_vault">天工地库</button>
          <button type="button" class="btn-secondary btn-sm" data-realm-go="void_rift">虚空裂隙</button>
          <button type="button" class="btn-primary btn-sm" id="btnOpenRealmFull">秘境详情</button>
        </div>
      `;
      rStrip.querySelectorAll('[data-realm-go]').forEach(btn => {
        btn.addEventListener('click', () => {
          const tid = btn.dataset.realmGo;
          if (typeof g.enterSecretRealm === 'function') {
            this.closeModal();
            g.enterSecretRealm(tid, { hardMode: this.realmHardMode });
          } else {
            this.openModal('realm', null, { bypassLock: true });
          }
        });
      });
      rStrip.querySelector('#btnOpenRealmFull')?.addEventListener('click', () => {
        this.openModal('realm', null, { bypassLock: true });
      });
      bodyEl.appendChild(rStrip);
    }

    // v2.7 万界归源 · 三阶终极试炼 + 携带法则轮回转生 (NG+) 入口横条（严禁自动代打！）
    if (typeof Cosmos.canStartApexTrial === 'function') {
      const apex = Cosmos.canStartApexTrial(g);
      const ngInfo = typeof Cosmos.canStartNgPlus === 'function' ? Cosmos.canStartNgPlus(g) : null;
      const aStrip = document.createElement('div');
      aStrip.className = 'apex-trial-strip';
      const bondNote = apex.bondedNames?.length > 0
        ? `誓约伙伴已就位（第三阶段切入救场）：<b style="color:#fbcfe8">${this._esc(apex.bondedNames.join('、'))}</b>`
        : '提示：与伙伴完成羁绊终章誓约后，将在第三阶段·归宗亲率星舰切入战场救场！';
      aStrip.innerHTML = `
        <div style="flex:1;min-width:220px;">
          <div style="font-size:12.5px;font-weight:700;color:#fde68a;">
            万界归源 · 三阶终极试炼（天工 → 道法 → 归宗）
            ${apex.cleared ? '<span class="badge-tag" style="margin-left:6px;color:#38f9d7;">已通关</span>' : ''}
            ${g.ngPlus?.active ? `<span class="badge-tag" style="margin-left:4px;color:#fbbf24;">${this._esc(g.ngPlus.title)}</span>` : ''}
          </div>
          <div style="font-size:11px;color:#d6c8b2;margin-top:2px;">
            ${apex.canStart ? bondNote : `${this._esc(apex.reason || '需统御高维星域与强盛战力方可亲征')}（亲征史诗战，禁止自动代打）`}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" id="btnStartApexTrial" class="${apex.canStart ? 'btn-danger' : 'btn-secondary'} btn-sm" ${apex.canStart ? '' : 'disabled'} title="${this._esc(apex.reason || '亲率舰队直面三阶段太初归源星主')}">
            ${apex.canStart ? '亲征万界归源终极试炼' : '未达试炼门槛'}
          </button>
          ${ngInfo?.canAscend ? `<button type="button" id="btnOpenNgPlus" class="btn-primary btn-sm" style="border-color:#fde047;">携带法则轮回转生 (NG+ 第${ngInfo.nextCycle}世)</button>` : ''}
        </div>
      `;
      aStrip.querySelector('#btnStartApexTrial')?.addEventListener('click', () => {
        if (typeof SpaceBattle?.startApexTrial === 'function') {
          this.closeModal();
          SpaceBattle.startApexTrial(g);
        } else {
          g.toast('终极试炼战场引擎准备中，请稍候！', 'warn');
        }
      });
      aStrip.querySelector('#btnOpenNgPlus')?.addEventListener('click', () => {
        this.showNgPlusModal();
      });
      bodyEl.appendChild(aStrip);
    }

    let lastElapsed = 0;
    let lastTickMs = 0;

    const updateGlobeInfoCard = (hit) => {
      if (!this._planetGlobe || !hit || !hit.hit) {
        globeInfoCard.classList.add('hidden');
        return;
      }
      const lonTxt = `${Math.abs(hit.lon ?? 0).toFixed(1)}°${(hit.lon ?? 0) >= 0 ? 'E' : 'W'}`;
      const latTxt = `${Math.abs(hit.lat ?? 0).toFixed(1)}°${(hit.lat ?? 0) >= 0 ? 'N' : 'S'}`;
      const biomeName = hit.biome?.biomeName || hit.biome?.name || hit.biomeName || '';
      const tempVal = Number.isFinite(hit.tempC) ? hit.tempC : (Number.isFinite(hit.biome?.tempC) ? hit.biome.tempC : null);
      const distTxt = hit.distanceLi ? ` · 距本宗 ${Math.round(hit.distanceLi)} 里` : (hit.distanceKm ? ` · 距本宗 ${Math.round(hit.distanceKm)} km` : '');
      if (hit.kind === 'marker') {
        const m = hit.marker || {};
        const title = m.name || hit.node?.name || hit.name || hit.id || '九州地标';
        let relTxt = '';
        if (hit.markerKind === 'capital') {
          relTxt = '本宗圣地 · 点击返回地面方格';
        } else if (hit.markerKind === 'settlement') {
          const facPrefix = m.factionName ? `${m.factionName} · ` : '';
          const relNum = hit.node?.relation ?? m.relation ?? 0;
          const garNum = hit.node?.garrison ?? 16;
          relTxt = `${facPrefix}势力关系 ${relNum} · 守军 ${garNum}`;
        } else {
          relTxt = [m.factionName, m.specialty, hit.subtitle].filter(Boolean).join(' · ') || '九州要塞地标';
        }
        const specLine = (hit.markerKind === 'settlement' && m.specialty)
          ? `<div style="color:#cbd5e1;margin-top:2px;">特产：${this._esc(m.specialty)}</div>`
          : '';
        globeInfoCard.innerHTML = `
          <div class="globe-info-title">${this._esc(title)}</div>
          <div class="globe-info-coords">${lonTxt} · ${latTxt}${distTxt}</div>
          <div>${this._esc(relTxt)}</div>
          ${specLine}
          ${biomeName ? `<div style="color:#94a3b8;margin-top:2px;">地貌：${this._esc(biomeName)}${tempVal !== null ? ` · ${Math.round(tempVal)}°C` : ''}</div>` : ''}
        `;
        globeInfoCard.classList.remove('hidden');
      } else if (hit.kind === 'surface') {
        const spec = hit.biome?.specialty;
        const elev = Number.isFinite(hit.elevation) ? hit.elevation : (Number.isFinite(hit.biome?.elevation) ? hit.biome.elevation : null);
        globeInfoCard.innerHTML = `
          <div class="globe-info-title">${this._esc(biomeName || '九州地表')}</div>
          <div class="globe-info-coords">${lonTxt} · ${latTxt}${distTxt}</div>
          <div>气温：${tempVal !== null ? `${Math.round(tempVal)}°C` : '适宜'}${elev !== null ? ` · 海拔 ${Math.round(elev)}m` : ''}</div>
          ${spec ? `<div style="color:#cbd5e1;margin-top:2px;">物产：${this._esc(spec)}</div>` : ''}
        `;
        globeInfoCard.classList.remove('hidden');
      } else {
        globeInfoCard.classList.add('hidden');
      }
    };

    const syncGlobeViewMode = () => {
      const useGlobe = (g.cosmos.viewingScale === 0 && this._worldMapViewMode === 'globe');
      if (useGlobe) {
        canvasWrap.style.cssText = 'width:100%;height:100%;min-height:0;';
        mapCanvas.width = 620;
        mapCanvas.height = 460;
        mapCanvas.style.cssText = 'width:100%;height:100%;max-width:none;aspect-ratio:auto;border:none;';
        if (!this._planetGlobe) {
          const globe = new PlanetGlobeView({ width: 620, height: 460, maxZoom: 6.5 });
          globe.init(mapCanvas, g);
          globe.selectedMarkerId = this.selectedSettlementId;
          globe.bindPointerEvents(mapCanvas, {
            onReturnToGround: () => {
              g.audio.play('click');
              g.toast('已从高空星穹返回太初本宗地面灵域！', 'good');
              this.closeModal();
            },
            onSettlementClick: (node, hit) => {
              if (node?.id) {
                this.selectedSettlementId = node.id;
                g.audio.play('click');
                renderSidebar();
              }
              updateGlobeInfoCard(hit);
            },
            onMarkerClick: (hit) => {
              if (hit?.node?.id) {
                this.selectedSettlementId = hit.node.id;
                g.audio.play('click');
                renderSidebar();
              }
              updateGlobeInfoCard(hit);
            },
            onHover: (hit) => updateGlobeInfoCard(hit),
            onSurfaceClick: (hit) => updateGlobeInfoCard(hit),
          });
          this._planetGlobe = globe;
        }
        globeControls.classList.remove('hidden');
      } else {
        this._destroyPlanetGlobe();
        canvasWrap.style.cssText = 'width:100%;height:100%;min-height:0;display:grid;place-items:center;background:transparent;border:none;';
        mapCanvas.style.cssText = 'width:auto;height:100%;max-width:100%;';
        mapCanvas.width = 620;
        mapCanvas.height = 560;
        globeInfoCard.classList.add('hidden');
        globeControls.classList.add('hidden');
      }
    };

    const ensureValidSelection = () => {
      const nodes = getCosmicNodes(g, g.cosmos.viewingScale);
      if (!nodes.some(n => n.id === this.selectedSettlementId)) {
        const firstEnemy = nodes.find(n => n.faction !== 'player');
        this.selectedSettlementId = (firstEnemy || nodes[0])?.id || null;
      }
      return nodes;
    };

    const SCALE_PAGE_SIZE = 6;
    let scalePage = Math.floor(Math.max(0, Number(g.cosmos?.viewingScale) || 0) / SCALE_PAGE_SIZE);

    const renderScaleBar = () => {
      scaleBar.innerHTML = '';
      const cosmos = ensureCosmicState(g);
      const safeMax = Math.min(Cosmos.MAX_COSMIC_SCALE || 64, Math.max(0, cosmos.maxScale || 0));
      const totalPages = Math.max(1, Math.ceil((safeMax + 1) / SCALE_PAGE_SIZE));
      if (scalePage >= totalPages) scalePage = totalPages - 1;
      if (scalePage < 0) scalePage = 0;
      const pageStart = scalePage * SCALE_PAGE_SIZE;
      const pageEnd = Math.min(safeMax, pageStart + SCALE_PAGE_SIZE - 1);

      const tabsWrap = document.createElement('div');
      tabsWrap.className = 'cosmos-scale-tabs';
      if (totalPages > 1) {
        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'cosmos-scale-btn';
        prevBtn.textContent = '<';
        prevBtn.title = '上一页星域尺度';
        prevBtn.disabled = scalePage <= 0;
        prevBtn.addEventListener('click', () => {
          scalePage = Math.max(0, scalePage - 1);
          g.audio.play('click');
          renderScaleBar();
        });
        tabsWrap.appendChild(prevBtn);
      }
      // v6.0.0 反空洞叠盒：默认聚焦有真实深度的三大核心层级（九州大陆 · 沧澜母星 · 太初本星系），高维远征折叠按需展开
      const maxGrounded = this._showHighDimScales ? pageEnd : Math.min(pageEnd, 2);
      for (let s = pageStart; s <= maxGrounded; s++) {
        const meta = getScaleMeta(s);
        const btn = document.createElement('button');
        btn.className = `cosmos-scale-btn ${cosmos.viewingScale === s ? 'active' : ''}`;
        btn.textContent = `${meta.shortName}`;
        btn.title = meta.subtitle;
        btn.addEventListener('click', () => {
          cosmos.viewingScale = s;
          scalePage = Math.floor(s / SCALE_PAGE_SIZE);
          g.audio.play('click');
          ensureValidSelection();
          renderScaleBar();
          renderSidebar();
        });
        tabsWrap.appendChild(btn);
      }
      if (safeMax > 2) {
        const foldBtn = document.createElement('button');
        foldBtn.type = 'button';
        foldBtn.className = 'cosmos-scale-btn';
        foldBtn.textContent = this._showHighDimScales ? '收起远古星海' : `展开远域 (+${safeMax - 2})`;
        foldBtn.addEventListener('click', () => {
          this._showHighDimScales = !this._showHighDimScales;
          renderScaleBar();
        });
        tabsWrap.appendChild(foldBtn);
      }
      if (totalPages > 1) {
        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'cosmos-scale-btn';
        nextBtn.textContent = `> ${scalePage + 1}/${totalPages}`;
        nextBtn.title = '下一页星域尺度';
        nextBtn.disabled = scalePage >= totalPages - 1;
        nextBtn.addEventListener('click', () => {
          scalePage = Math.min(totalPages - 1, scalePage + 1);
          g.audio.play('click');
          renderScaleBar();
        });
        tabsWrap.appendChild(nextBtn);
      }
      scaleBar.appendChild(tabsWrap);

      // 九州大陆层 (scale === 0) 提供 1 枚轻量视图切换胶囊：「3D 星球」 / 「平面舆图」
      if (cosmos.viewingScale === 0) {
        const modeWrap = document.createElement('div');
        modeWrap.style.cssText = 'display:inline-flex;gap:2px;padding:2px;border-radius:2px;background:#111419;border:1px solid #475163;';
        for (const [mv, ik, mlbl] of [['globe', 'globe', '3D 星球'], ['flat', 'map', '平面舆图']]) {
          const mBtn = document.createElement('button');
          mBtn.type = 'button';
          mBtn.dataset.worldmapView = mv;
          const isAct = this._worldMapViewMode === mv;
          mBtn.className = isAct ? 'globe-action-btn' : 'btn-secondary btn-sm';
          mBtn.style.cssText = isAct
            ? 'padding:3px 9px;font-size:11.5px;border-color:#d4a652;color:#f3d796;display:inline-flex;align-items:center;gap:4px;'
            : 'padding:3px 9px;font-size:11.5px;border-color:transparent;background:transparent;display:inline-flex;align-items:center;gap:4px;';
          mBtn.innerHTML = `${this._uiIco(ik, 12)}<span>${mlbl}</span>`;
          mBtn.addEventListener('click', () => {
            if (this._worldMapViewMode === mv) return;
            this._worldMapViewMode = mv;
            g.audio.play('click');
            syncGlobeViewMode();
            renderScaleBar();
            renderSidebar();
          });
          modeWrap.appendChild(mBtn);
        }
        scaleBar.appendChild(modeWrap);
      }
      syncGlobeViewMode();

      const asc = canAscendScale(g, safeMax);
      const nextMeta = getScaleMeta(safeMax + 1);
      if (asc.canAscend) {
        const ascBtn = document.createElement('button');
        ascBtn.className = 'cosmos-ascend-btn';
        ascBtn.textContent = `破界升维 · 跃迁【${nextMeta.name}】`;
        ascBtn.addEventListener('click', () => {
          const res = ascendToNextScale(g, false);
          if (res?.ok) {
            scalePage = Math.floor((g.cosmos?.viewingScale || 0) / SCALE_PAGE_SIZE);
            ensureValidSelection();
            renderScaleBar();
            renderSidebar();
          }
        });
        scaleBar.appendChild(ascBtn);
      } else {
        const hint = document.createElement('span');
        hint.style.cssText = 'font-size:11px;color:var(--text-muted);white-space:nowrap;';
        hint.title = asc.reason || '';
        hint.innerHTML = asc.reason
          ? `${this._esc(asc.reason)}`
          : `统御 <b style="color:var(--gold)">${asc.owned}/${asc.needed}</b> 处疆域解锁 <b>${nextMeta.icon}${nextMeta.shortName}</b>`;
        scaleBar.appendChild(hint);
      }

      if (g.cosmos?.pendingRelicChoices?.length > 0) {
        const relBtn = document.createElement('button');
        relBtn.className = 'cosmos-ascend-btn';
        relBtn.textContent = '启封诸天遗物 (3选1)';
        relBtn.addEventListener('click', () => {
          this.closeModal();
          this.showCosmicRelicModal();
        });
        scaleBar.appendChild(relBtn);
      }

      // 渲染当前高维宇宙法则词条 + 已铭刻永久宇宙遗物
      const curScale = g.cosmos.viewingScale;
      const laws = (curScale >= 2 && typeof Cosmos.getCosmicLayerLaws === 'function')
        ? (Cosmos.getCosmicLayerLaws(g, curScale) || [])
        : [];
      const relics = Array.isArray(g.cosmos?.relics) ? g.cosmos.relics : [];
      if (laws.length > 0 || relics.length > 0) {
        lawsBar.classList.remove('hidden');
        const relicCatalog = Cosmos.COSMIC_RELICS || {};
        const lawHtml = laws.map(lw =>
          `<span class="cosmic-law-pill" title="${this._esc(lw.desc || '')}">${this._uiIco("globe", 11)} ${this._esc(lw.name || lw.id)}</span>`
        ).join('');
        const relicHtml = relics.map(r => {
          const rId = typeof r === 'string' ? r : r?.id;
          const def = relicCatalog[rId] || (typeof r === 'object' ? r : null);
          if (!def) return '';
          return `<span class="cosmic-relic-pill" title="${this._esc(def.desc || '')}">${this._esc(def.name || rId)}</span>`;
        }).join('');
        lawsBar.innerHTML = `
          ${laws.length ? `<span style="color:#d6c0ff;font-weight:700;">本重宇宙法则：</span>${lawHtml}` : ''}
          ${relics.length ? `<span style="color:var(--gold);font-weight:700;margin-left:${laws.length ? '8px' : '0'};">诸天遗物：</span>${relicHtml}` : ''}
        `;
      } else {
        lawsBar.classList.add('hidden');
      }

      renderDiplomacyStrip();
      renderPassEcologyPanel();
      this._renderV30WorldThreatPanel(v30ThreatWrap, () => {
        renderScaleBar();
        renderSidebar();
      });
    };

    const renderPassEcologyPanel = () => {
      const unlockedPass = g._devGodMode || g.isUnlocked('pass_gatehouse') || g.isUnlocked('pass_command');
      const unlockedEco = g._devGodMode || g.isUnlocked('ecology_survey') || g.isUnlocked('guardian_encounter');
      if (g.cosmos.viewingScale !== 0 || (!unlockedPass && !unlockedEco)) {
        passEcoWrap.classList.add('hidden');
        passEcoWrap.innerHTML = '';
        return;
      }
      passEcoWrap.classList.remove('hidden');
      passEcoWrap.innerHTML = '';

      const passSummary = typeof PassSiege.getPassDefenseSummary === 'function' ? PassSiege.getPassDefenseSummary(g) : null;
      const ecoSummary = typeof Ecology.getBasinState === 'function' ? Ecology.getBasinState(g) : null;
      const activeSiege = passSummary?.activeSiege || null;
      const southSlice = passSummary?.southPassSlice || null;
      const awakenedBasins = (ecoSummary?.basins || []).filter(b => b.guardianState === 'awakened');

      const head = document.createElement('div');
      head.className = 'v29-collapse-head';
      head.innerHTML = `
        <span class="v29-collapse-title">${this.passEcoCollapsed ? '[+]' : '[-]'} 四关镇山河 & 流域山灵</span>
        <div class="v29-head-pills">
          ${unlockedPass && passSummary ? `<span class="v29-pill jade">稳固关隘 ${this._safeInt(passSummary.securedCount, 0)}/4</span>` : ''}
          ${unlockedPass && passSummary?.totalDailyToll > 0 ? `<span class="v29-pill gold">关市税 +${this._safeInt(passSummary.totalDailyToll, 0)}/日</span>` : ''}
          ${activeSiege ? `<span class="v29-pill danger">攻关战况：${this._esc(PassSiege.getPassDisplayName?.(g, activeSiege.passId) || activeSiege.passId)}</span>` : ''}
          ${southSlice?.status === 'awaiting_choice' ? `<span class="v29-pill danger">《南关一夜》待掌门定夺！</span>` : ''}
          ${awakenedBasins.length > 0 ? `<span class="v29-pill danger">山灵苏醒 ×${awakenedBasins.length}</span>` : ''}
        </div>
      `;
      head.addEventListener('click', () => {
        this.passEcoCollapsed = !this.passEcoCollapsed;
        g.audio.play('click');
        renderPassEcologyPanel();
      });
      passEcoWrap.appendChild(head);

      if (this.passEcoCollapsed) return;

      // 《南关一夜》多结局垂直切片条
      if (southSlice) {
        const spBanner = document.createElement('div');
        spBanner.className = 'v29-south-pass-banner';
        const southPass = passSummary?.passes?.south;
        if (southSlice.status === 'awaiting_choice') {
          spBanner.innerHTML = `
            <div style="flex:1;min-width:220px;">
              <div style="font-size:12.5px;font-weight:700;color:#fde68a;">紧急军情 · 《南关一夜》暴雨临关（${this._esc(southPass?.displayName || '南关·渡云关')}）</div>
              <div style="font-size:11px;color:#f1dfca;margin-top:2px;">暗泉倒涌，难民涌至渡云关，太古山灵【负泉巨螈·洄岫】苏醒并伴敌军趁夜逼关——请掌门即刻定夺！</div>
            </div>
          `;
          const actWrap = document.createElement('div');
          actWrap.className = 'v29-btn-row';
          const choicesDef = [
            ['hold_open', '死守渡口·归灯誓', 'btn-primary btn-sm'],
            ['seal_gate', '急封灵门保城防', 'btn-secondary btn-sm'],
            ['pacify_spring', '鸣钟安抚洄岫·敬山礼', 'btn-secondary btn-sm'],
          ];
          for (const [cid, lbl, cls] of choicesDef) {
            const cb = document.createElement('button');
            cb.type = 'button';
            cb.className = cls;
            cb.textContent = lbl;
            cb.addEventListener('click', () => {
              g.resolveSouthPassChoice(cid);
              renderPassEcologyPanel();
            });
            actWrap.appendChild(cb);
          }
          const dlgBtn = document.createElement('button');
          dlgBtn.type = 'button';
          dlgBtn.className = 'btn-secondary btn-sm';
          dlgBtn.textContent = '沉浸剧情';
          dlgBtn.addEventListener('click', () => {
            this.closeModal();
            if (typeof Portraits.openSouthPassNightDialogue === 'function') {
              Portraits.openSouthPassNightDialogue(g, {
                passName: southPass?.displayName || '南关·渡云关',
                hasWarningBell: !!southPass?.hasWarningBell,
                hasMountainCharm: (g.inv?.mountain_charm || 0) >= 1,
                onChoice: (choiceId) => g.resolveSouthPassChoice(choiceId),
              });
            } else {
              PassSiege.triggerNightOfSouthPass?.(g, { force: true });
            }
          });
          actWrap.appendChild(dlgBtn);
          spBanner.appendChild(actWrap);
          passEcoWrap.appendChild(spBanner);
        } else if (southSlice.status === 'combat') {
          spBanner.innerHTML = `
            <span style="font-size:11.5px;color:#fca5a5;"><b>《南关一夜》渡口守卫战激战中</b> · 请率军击退来犯敌军以守住【${this._esc(southPass?.displayName || '南关·渡云关')}】！</span>
          `;
          passEcoWrap.appendChild(spBanner);
        } else if (southSlice.status === 'resolved') {
          spBanner.innerHTML = `
            <span style="font-size:11.5px;color:#fde68a;"><b>《南关一夜》已载入宗史</b> · 南关永铭【${this._esc(southPass?.displayName || '南关·渡云关')}】</span>
          `;
          passEcoWrap.appendChild(spBanner);
        } else if (g._devGodMode || g.isUnlocked('guardian_encounter')) {
          const busySiegePass = activeSiege
            ? (PassSiege.getPassDisplayName?.(g, activeSiege.passId) || activeSiege.passId || '关隘')
            : null;
          spBanner.innerHTML = busySiegePass
            ? `<span style="font-size:11.5px;color:#fca5a5;">当前【${this._esc(busySiegePass)}】正值常规攻关激战，请先击退来犯敌军后再探查《南关一夜》变局。</span>`
            : `<span style="font-size:11.5px;color:#e2d5be;">南山暗泉隐现异动，可亲往【${this._esc(southPass?.displayName || '南关·渡云关')}】探查《南关一夜》变局。</span>`;
          const trigBtn = document.createElement('button');
          trigBtn.type = 'button';
          trigBtn.className = busySiegePass ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
          trigBtn.textContent = busySiegePass ? '攻关激战中 · 暂不可探查' : '探查《南关一夜》';
          if (busySiegePass) {
            trigBtn.disabled = true;
            trigBtn.title = '常规攻关进行期间不可同时强插《南关一夜》，请先击退当前攻关敌军';
          }
          trigBtn.addEventListener('click', () => {
            if (g.passSiege?.activeSiege) {
              g.toast('当前关隘常规攻防战尚未结束，请先击退敌军后再探查《南关一夜》！', 'warn');
              renderPassEcologyPanel();
              return;
            }
            this.closeModal();
            const res = PassSiege.triggerNightOfSouthPass?.(g);
            if (res && res.ok === false && res.reason === 'active_siege_in_progress') {
              g.toast('当前关隘常规攻防战尚未结束，请先击退敌军后再探查《南关一夜》！', 'warn');
            }
          });
          spBanner.appendChild(trigBtn);
          passEcoWrap.appendChild(spBanner);
        }
      }

      // 1) 四关镇山河（关防评分 / 联网护盾 / 任命关将 / 定位）
      if (unlockedPass && passSummary?.list?.length) {
        const subHead = document.createElement('div');
        subHead.style.cssText = 'font-size:11.5px;font-weight:700;color:#86efac;';
        subHead.textContent = '四大战略关隘防线（建【镇山关楼 / 警世灵钟】提升城防与护盾，任命常驻守将稳固关市商税）';
        passEcoWrap.appendChild(subHead);

        const aliveDisciples = (g.disciples || []).filter(d => d && d.hp > 0 && !d._isAllyReinforcement);
        const canCommand = g._devGodMode || g.isUnlocked('pass_command');
        const pGrid = document.createElement('div');
        pGrid.className = 'v29-subgrid';

        for (const p of passSummary.list) {
          const isUnderSiege = activeSiege && activeSiege.passId === p.id;
          const card = document.createElement('div');
          card.className = `v29-card ${isUnderSiege ? 'alert' : p.secured ? 'active' : ''}`;
          const gh = p.gatehouseDefense;
          const shieldTxt = gh?.active
            ? `关盾 ${this._safeInt(Math.round(gh.shield || 0), 0)}/${this._safeInt(Math.round(gh.maxShield || 0), 0)}${gh.linkedToFormation ? '·联防' : ''}`
            : `关楼×${this._safeInt(p.gatehouseCount, 0)}`;
          card.innerHTML = `
            <div class="v29-card-top">
              <span class="v29-card-name">${this._esc(p.displayName)}</span>
              <span class="v29-pill" style="border-color:${this._esc(p.gradeColor || '#e6bc66')};color:${this._esc(p.gradeColor || '#e6bc66')};">${this._esc(p.grade)} · ${this._safeInt(p.score, 0)}分</span>
            </div>
            <div class="v29-btn-row" style="font-size:11px;color:#d6cab5;">
              <span>${shieldTxt}</span>
              <span>灵钟×${this._safeInt(p.bellCount, 0)}</span>
              <span>士气 ${this._safeInt(p.morale, 80)}</span>
              ${p.tollBonusCredits > 0 ? `<span style="color:var(--gold)">+${this._safeInt(p.tollBonusCredits, 0)}币/日</span>` : ''}
            </div>
          `;
          const ctrlRow = document.createElement('div');
          ctrlRow.className = 'v29-btn-row';
          if (canCommand) {
            const sel = document.createElement('select');
            sel.className = 'v29-select';
            sel.title = '任命常驻门人镇守此关隘';
            const opt0 = document.createElement('option');
            opt0.value = '';
            opt0.textContent = p.commanderName ? '—— 卸任关将 ——' : '任命驻关守将...';
            sel.appendChild(opt0);
            for (const d of aliveDisciples) {
              const opt = document.createElement('option');
              opt.value = String(d.id);
              opt.textContent = `${d.name}${d.role === 'soldier' ? ' (战将)' : ''}${d.assignedPassId && d.assignedPassId !== p.id ? ' [驻他关]' : ''}`;
              if (p.commanderId != null && String(d.id) === String(p.commanderId)) opt.selected = true;
              sel.appendChild(opt);
            }
            sel.addEventListener('change', () => {
              PassSiege.assignPassCommander?.(g, p.id, sel.value || null);
              renderPassEcologyPanel();
            });
            ctrlRow.appendChild(sel);
          }
          const jumpBtn = document.createElement('button');
          jumpBtn.type = 'button';
          jumpBtn.className = 'btn-secondary btn-sm';
          jumpBtn.textContent = '跳转关口';
          jumpBtn.addEventListener('click', () => {
            const wp = World.getPass?.(g.worlds?.surface, p.id);
            const anchor = wp?.innerAnchor || wp?.outerAnchor || wp?.centerline?.[0];
            if (anchor && typeof g.panCameraToTile === 'function') {
              this.closeModal();
              g.panCameraToTile(anchor.tx ?? anchor.x, anchor.ty ?? anchor.y);
            }
          });
          ctrlRow.appendChild(jumpBtn);
          card.appendChild(ctrlRow);
          pGrid.appendChild(card);
        }
        passEcoWrap.appendChild(pGrid);
      }

      // 2) 四大流域生态 & 太古守护山灵（支持 镇杀 / 缔约 / 安抚 / 迁引 4 种决议）
      if (unlockedEco && ecoSummary?.basins?.length) {
        const ecoHead = document.createElement('div');
        ecoHead.style.cssText = 'font-size:11.5px;font-weight:700;color:#7dd3fc;margin-top:2px;';
        ecoHead.textContent = '四大流域生态仪表 & 太古守护山灵（挖山与共鸣超频将牵动流域扰动，山灵苏醒时可择四道决议）';
        passEcoWrap.appendChild(ecoHead);

        const bGrid = document.createElement('div');
        bGrid.className = 'v29-subgrid';
        const stateLabels = { dormant: '蛰伏', stirring: '躁动', awakened: '已苏醒', resolved: '已化解' };
        const canEncounter = g._devGodMode || g.isUnlocked('guardian_encounter');

        for (const b of ecoSummary.basins) {
          const isAwakened = b.guardianState === 'awakened';
          const isResolved = b.guardianState === 'resolved';
          const card = document.createElement('div');
          card.className = `v29-card ${isAwakened ? 'alert' : isResolved ? 'active' : ''}`;
          const stTxt = isResolved && b.resolutionDef
            ? `${b.resolutionDef.label || '已化解'}`
            : (stateLabels[b.guardianState] || '蛰伏');
          card.innerHTML = `
            <div class="v29-card-top">
              <span class="v29-card-name">${this._esc(b.name)} · ${this._esc(b.guardian?.name || '山灵')}</span>
              <span class="v29-pill ${isAwakened ? 'danger' : isResolved ? 'jade' : ''}">${this._esc(stTxt)}</span>
            </div>
            <div class="v29-meter-row">
              <span class="v29-meter">水脉 ${this._safeInt(Math.round(b.waterBalance), 50)}</span>
              <span class="v29-meter ${b.forestHealth >= 65 ? 'good' : ''}">林相 ${this._safeInt(Math.round(b.forestHealth), 50)}</span>
              <span class="v29-meter ${b.spiritualEnergy >= 65 ? 'good' : ''}">灵气 ${this._safeInt(Math.round(b.spiritualEnergy), 50)}</span>
              <span class="v29-meter ${b.disturbance >= 60 ? 'warn' : ''}">扰动 ${this._safeInt(Math.round(b.disturbance), 0)}</span>
            </div>
          `;
          if (canEncounter && isAwakened) {
            const actRow = document.createElement('div');
            actRow.className = 'v29-btn-row';
            const resBtns = [
              ['slay', '镇杀', 'btn-danger btn-sm'],
              ['pact', '缔约', 'btn-primary btn-sm'],
              ['appease', '安抚', 'btn-secondary btn-sm'],
              ['guide', '迁引', 'btn-secondary btn-sm'],
            ];
            const focusGuardianBoss = (res) => {
              const boss = res?.entity || (g.enemies?.surface || []).find(
                (e) => e && e.hp > 0 && (e.guardianId === b.guardianId || e.type === b.guardianId || (e.isGuardian && e.basinId === b.id))
              );
              if (boss && typeof g.panCameraToTile === 'function') {
                this.closeModal();
                g.panCameraToTile(Math.floor(boss.x / TILE_SIZE), Math.floor(boss.y / TILE_SIZE));
                return true;
              }
              return false;
            };
            for (const [rid, rlbl, rcls] of resBtns) {
              const rb = document.createElement('button');
              rb.type = 'button';
              rb.className = rcls;
              rb.style.cssText = 'font-size:10.5px;padding:2px 7px;';
              rb.textContent = rlbl;
              if (rid === 'slay') rb.title = '走单一权威山灵遭遇结算（迎战或斩灭，绝不重复掉宝）';
              rb.addEventListener('click', () => {
                const res = Ecology.resolveGuardianEncounter?.(g, b.id, rid);
                if (rid === 'slay' && (res?.combatInitiated || res?.mode === 'combat')) {
                  if (!focusGuardianBoss(res)) renderPassEcologyPanel();
                  return;
                }
                renderPassEcologyPanel();
              });
              actRow.appendChild(rb);
            }
            if (typeof Portraits.openGuardianEncounterDialogue === 'function') {
              const talkBtn = document.createElement('button');
              talkBtn.type = 'button';
              talkBtn.className = 'btn-secondary btn-sm';
              talkBtn.style.cssText = 'font-size:10.5px;padding:2px 7px;';
              talkBtn.textContent = '灵使面谈';
              talkBtn.addEventListener('click', () => {
                this.closeModal();
                Portraits.openGuardianEncounterDialogue(g, {
                  guardianId: b.guardianId,
                  basinId: b.id,
                  hasMountainCharm: (g.inv?.mountain_charm || 0) >= 1,
                  onResolve: (action) => {
                    const res = Ecology.resolveGuardianEncounter?.(g, b.id, action);
                    if (action === 'slay' && (res?.combatInitiated || res?.mode === 'combat')) {
                      focusGuardianBoss(res);
                    }
                    return res;
                  },
                });
              });
              actRow.appendChild(talkBtn);
            }
            card.appendChild(actRow);
          } else if (isResolved && b.resolutionDef?.summary) {
            const note = document.createElement('div');
            note.style.cssText = 'font-size:10.5px;color:#a7f3d0;';
            note.textContent = `${b.resolutionDef.summary}`;
            card.appendChild(note);
          }
          bGrid.appendChild(card);
        }
        passEcoWrap.appendChild(bGrid);
      }
    };

    const renderDiplomacyStrip = () => {
      if (g.cosmos.viewingScale !== 0) {
        diploStrip.classList.add('hidden');
        return;
      }
      const wars = typeof Factions.getFactionWars === 'function' ? Factions.getFactionWars(g) : [];
      const allies = typeof Factions.getFactionAlliances === 'function' ? Factions.getFactionAlliances(g, { includeTrade: true }) : [];
      const envoy = typeof Factions.getActiveEnvoy === 'function' ? Factions.getActiveEnvoy(g) : (g.factionEnvoy?.active ? g.factionEnvoy : null);
      const debts = Object.entries(g.allyDebts || {}).filter(([, v]) => Number(v) > 0);

      if (wars.length === 0 && allies.length === 0 && debts.length === 0 && !envoy) {
        diploStrip.classList.add('hidden');
        return;
      }
      diploStrip.classList.remove('hidden');
      diploStrip.innerHTML = '';

      const badges = document.createElement('div');
      badges.className = 'diplomacy-badges';
      const title = document.createElement('span');
      title.style.cssText = 'font-size:11.5px;font-weight:700;color:var(--gold);align-self:center;';
      title.textContent = '九州风云：';
      badges.appendChild(title);

      for (const w of wars.slice(0, 4)) {
        const sp = document.createElement('span');
        sp.className = 'war-pill';
        sp.title = `开战于第 ${w.sinceDay || 1} 日 · 每日真实消耗双方城防驻军并推高特产物价`;
        sp.textContent = `${w.nameA} × ${w.nameB} (交战中)`;
        badges.appendChild(sp);
      }
      for (const al of allies.slice(0, 4)) {
        const sp = document.createElement('span');
        sp.className = 'ally-pill';
        sp.title = al.status === 'allied' ? '攻守同盟' : '通商协定';
        sp.textContent = `${al.status === 'allied' ? '' : ''} ${al.nameA}·${al.nameB}`;
        badges.appendChild(sp);
      }
      for (const [fid, cnt] of debts.slice(0, 4)) {
        const prof = Factions.FACTION_PROFILES?.[fid];
        const sp = document.createElement('span');
        sp.className = 'ally-pill';
        sp.style.cssText = 'border-color:var(--gold);color:#fde68a;background:rgba(245,158,11,0.16);';
        sp.title = `血月攻城时【${prof?.name || fid}】将真派援军兵团进场帮掌门打怪守家！`;
        sp.textContent = `驰援恩情·${prof?.name || fid}×${cnt}`;
        badges.appendChild(sp);
      }
      diploStrip.appendChild(badges);

      if (envoy) {
        const evBar = document.createElement('div');
        evBar.className = 'envoy-bar';
        const pUrl = envoy.portraitKey ? getPortraitDataUrl(envoy.portraitKey) : '';
        const left = document.createElement('div');
        left.style.cssText = 'display:flex;align-items:center;gap:8px;flex:1;min-width:220px;';
        const expDay = this._safeInt(envoy.expiresDay, this._safeInt(g.day, 1));
        left.innerHTML = `
          ${pUrl ? `<img class="portrait-thumb" style="width:36px;height:36px;" src="${pUrl}" alt="" draggable="false" />` : ''}
          <div>
            <div style="font-size:12px;font-weight:700;color:#fde68a;">${this._esc(envoy.title || '外交使者来访')} <span style="font-size:10.5px;color:var(--text-muted);font-weight:400;">(${this._esc(envoy.senderName || '')} · 第${expDay}日前回复)</span></div>
            <div style="font-size:11px;color:#dfd4c2;margin-top:1px;">${this._esc(envoy.desc || '')}</div>
          </div>
        `;
        evBar.appendChild(left);

        const acts = document.createElement('div');
        acts.style.cssText = 'display:flex;gap:5px;flex-wrap:wrap;';
        for (const ch of (envoy.choices || [])) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = ch.style === 'gold' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
          b.style.cssText = 'font-size:10.5px;padding:3px 8px;';
          b.textContent = ch.label;
          b.addEventListener('click', () => {
            Factions.respondToEnvoy?.(g, ch.id);
            renderDiplomacyStrip();
            renderSidebar();
          });
          acts.appendChild(b);
        }
        evBar.appendChild(acts);
        diploStrip.appendChild(evBar);
      }
    };

    const drawFactionDiplomacyOverlay = (canvas, elapsed) => {
      if (g.cosmos.viewingScale !== 0) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const wars = typeof Factions.getFactionWars === 'function' ? Factions.getFactionWars(g) : [];
      const allies = typeof Factions.getFactionAlliances === 'function' ? Factions.getFactionAlliances(g, { includeTrade: false }) : [];
      ctx.save();

      // 列国同盟翠绿柔光弧线
      for (const al of allies) {
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 5]);
        ctx.lineDashOffset = elapsed * 10;
        ctx.beginPath();
        ctx.moveTo(al.x1, al.y1);
        ctx.lineTo(al.x2, al.y2);
        ctx.stroke();
      }

      // 列国实时战线流动猩红虚线 + 交战脉冲徽记
      for (const w of wars) {
        const pulse = 0.65 + 0.35 * Math.sin(elapsed * 5.2);
        ctx.strokeStyle = `rgba(248, 113, 113, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.lineDashOffset = -elapsed * 22;
        ctx.beginPath();
        ctx.moveTo(w.x1, w.y1);
        ctx.lineTo(w.x2, w.y2);
        ctx.stroke();

        const mx = (w.x1 + w.x2) * 0.5;
        const my = (w.y1 + w.y2) * 0.5;
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(42, 10, 12, 0.90)';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(mx, my, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fecaca';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('', mx, my + 0.5);
      }

      // 盟友驰援恩情城池角标
      ctx.setLineDash([]);
      const settlements = Array.isArray(g.settlements) ? g.settlements : [];
      for (const st of settlements) {
        if (!st || st.faction === 'player') continue;
        const origFid = Factions.getOriginalFaction?.(st) || st.faction;
        const debt = Number(g.allyDebts?.[origFid] || 0);
        if (debt > 0) {
          ctx.fillStyle = 'rgba(22, 16, 8, 0.88)';
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1;
          ctx.fillRect(st.x + 14, st.y - 24, 38, 14);
          ctx.strokeRect(st.x + 14, st.y - 24, 38, 14);
          ctx.fillStyle = '#fde68a';
          ctx.font = 'bold 9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`援×${debt}`, st.x + 33, st.y - 17);
        }
      }
      ctx.restore();
    };

    const renderSidebar = () => {
      const scaleIdx = g.cosmos.viewingScale;
      const meta = getScaleMeta(scaleIdx);
      const nodes = ensureValidSelection();
      const st = nodes.find(s => s.id === this.selectedSettlementId) || nodes[0];
      const ownedCount = nodes.filter(s => s.faction === 'player').length;
      const power = calculateCosmicPower(g);
      const giftCost = getCosmicGiftCost(scaleIdx);

      const pillarChips = (power.pillars || []).map(pl =>
        `<span class="cost-chip">${pl.label}: <b>${Math.round(pl.value)}</b></span>`
      ).join('');

      const prof = scaleIdx === 0 ? getFactionProfile(st) : null;
      let leaderCardHtml = '';
      let bonusBoxHtml = '';
      if (prof) {
        const pUrl = getPortraitDataUrl(prof.resolvedPortraitKey || prof.portraitKey);
        const isOwned = st.faction === 'player';
        leaderCardHtml = `
          <div class="faction-leader-card">
            <img class="portrait-faction" src="${pUrl}" alt="" draggable="false" />
            <div class="faction-leader-info">
              <div class="faction-leader-name">${this._esc(prof.leaderName)}</div>
              <div class="faction-leader-title">${this._esc(prof.leaderTitle)}</div>
              <div class="faction-motto">${this._esc(prof.motto)}</div>
            </div>
          </div>
        `;
        bonusBoxHtml = `
          <div class="faction-bonus-box ${isOwned ? 'active' : ''}">
            <div>${isOwned ? '已激活永久征服红利' : '征服永久红利'}：<b>${this._esc(prof.conquest?.name || '')}</b></div>
            <div style="margin-top:2px;">${this._esc(prof.conquest?.desc || '')}</div>
            ${!isOwned && prof.siegeTheme ? `<div style="margin-top:3px;font-size:10px;color:#cbb896;">城防特色：<b>${this._esc(prof.siegeTheme.name)}</b> · ${this._esc(prof.fightStyle || '')}</div>` : ''}
          </div>
        `;
      } else if (scaleIdx === 0 && st.id === 'capital') {
        const bonuses = getOwnedFactionBonuses(g);
        const masterUrl = getPortraitDataUrl('player');
        leaderCardHtml = `
          <div class="faction-leader-card">
            <img class="portrait-faction" src="${masterUrl}" alt="" draggable="false" />
            <div class="faction-leader-info">
              <div class="faction-leader-name">${this._esc(g.player.name)}</div>
              <div class="faction-leader-title">${this._esc(g.sectName)} · 宗主</div>
              <div class="faction-motto">「承旧世天工，立太初道统。」</div>
            </div>
          </div>
        `;
        if (bonuses?.names?.length) {
          bonusBoxHtml = `
            <div class="faction-bonus-box active">
              <div>已统御九州势力红利 (${bonuses.names.length}/6)：</div>
              <div style="margin-top:2px;">${bonuses.names.map(n => this._esc(n)).join(' · ')}</div>
            </div>
          `;
        }
      }

      side.innerHTML = `
        <div class="panel-box">
          <h3>${meta.name} · 宗门综合战力</h3>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.55;margin-bottom:6px;">
            本层统御：<b style="color:var(--neon-cyan)">${ownedCount}/${nodes.length}</b> ${meta.unitLabel} ·
            综合战力：<b style="color:var(--gold)">${power.total}</b>
          </div>
          <div class="cost-row">${pillarChips}</div>
        </div>
        <div class="panel-box" id="cityDetailBox">
          <h3>${this._esc(st.name)}</h3>
          ${leaderCardHtml}
          <p style="font-size:11.5px;line-height:1.6;color:#e6dac4;">
            归属势力：<b style="color:${st.color}">${this._esc(getCosmicFactionLabel(st))}</b> · 守备：<b>${st.garrison}</b><br/>
            特产：${this._esc(st.specialty || '灵脉资源')} · 关系：<b>${st.relation}</b>/100<br/>
            每日贡税：${st.tax}${st.sciTax ? ` · ${st.sciTax}` : ''}${st.spiritTax ? ` · ${st.spiritTax}` : ''}
          </p>
          ${bonusBoxHtml}
          <div id="cityActions" style="display:flex;flex-direction:column;gap:6px;margin-top:8px;"></div>
        </div>
      `;

      const actBox = side.querySelector('#cityActions');

      // 六大势力专属外交互动（晋见领袖立绘对话 + 势力特技，征服前后均可互动！）
      if (prof) {
        const diploRow = document.createElement('div');
        diploRow.className = 'faction-diplo-pair';

        const talkBtn = document.createElement('button');
        talkBtn.className = 'btn-secondary btn-sm';
        talkBtn.textContent = `晋见${prof.leaderName}`;
        talkBtn.title = `开启与【${prof.leaderTitle} · ${prof.leaderName}】的 64×64 高清立绘外交觐见`;
        talkBtn.addEventListener('click', () => {
          this.closeModal();
          triggerFactionTalk(g, st);
        });

        const sp = prof.special;
        const chk = canExecuteFactionSpecialAction(g, st);
        const spBtn = document.createElement('button');
        spBtn.className = chk.ok ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
        spBtn.disabled = !chk.ok;
        spBtn.textContent = `${sp.label}`;
        spBtn.title = chk.ok ? sp.desc : `${sp.desc}（${chk.reason || '暂不可用'}）`;
        spBtn.addEventListener('click', () => {
          executeFactionSpecialAction(g, st);
          renderScaleBar();
          renderSidebar();
        });

        diploRow.append(talkBtn, spBtn);
        actBox.appendChild(diploRow);

        // v6.0.0 向友好/商工势力船厂直接花灵石币采购现成星舰！
        if (['qingyun', 'mojia', 'chiyan', 'cybertianting'].includes(st.id)) {
          const buyShipBtn = document.createElement('button');
          buyShipBtn.type = 'button';
          buyShipBtn.className = 'btn-secondary btn-sm';
          const shipId = st.id === 'chiyan' ? 'torpedo_frigate' : st.id === 'mojia' ? 'mining_barge' : 'swift_corvette';
          const shipLabel = st.id === 'chiyan' ? '赤霄重雷驱逐舰 (680币)' : st.id === 'mojia' ? '玄武碎星采矿船 (420币)' : '青鸾轻型护卫舰 (320币)';
          buyShipBtn.textContent = `向${st.name}船厂直购【${shipLabel}】`;
          buyShipBtn.addEventListener('click', () => {
            purchaseShipWithCredits(g, shipId, `${st.name}造船局`);
            this.renderModal();
          });
          actBox.appendChild(buyShipBtn);
        }

        // 势力每日循环委托 + 三级军械改造（普通 → 精制 → 传说）
        if (typeof Factions.getFactionContract === 'function') {
          const fc = Factions.getFactionContract(g, st);
          if (fc) {
            const fcBtn = document.createElement('button');
            fcBtn.className = fc.canComplete ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
            fcBtn.disabled = !fc.canComplete;
            fcBtn.textContent = fc.completedToday
              ? `[已成] 今日委托已交付 · ${fc.title}`
              : `势力委托：${fc.title}（${fc.costText}）`;
            fcBtn.title = fc.completedToday ? '明日刷新' : (fc.canComplete ? (fc.desc || '点击交付领取奖励与关系') : `缺少：${fc.missingText}`);
            fcBtn.addEventListener('click', () => {
              Factions.completeFactionContract?.(g, st);
              renderScaleBar();
              renderSidebar();
            });
            actBox.appendChild(fcBtn);
          }
        }

        if (typeof Factions.getFactionUpgradeInfo === 'function') {
          const upInfo = Factions.getFactionUpgradeInfo(g, st);
          if (upInfo) {
            const upBox = document.createElement('div');
            upBox.className = 'faction-upgrade-box';
            const tierNames = Factions.UPGRADE_TIER_NAMES || ['未改造', '普通', '精制', '传说'];
            const curName = upInfo.gradeName || tierNames[upInfo.currentTier] || `T${upInfo.currentTier}`;
            const branchTitle = upInfo.branchName || upInfo.tree?.branchName || upInfo.tree?.name || '军械改造';
            const levelsList = Array.isArray(upInfo.levels) ? upInfo.levels : (upInfo.tree?.levels || []);
            upBox.innerHTML = `
              <div class="faction-upgrade-head">
                <span>${this._uiIco("build", 11)} ${this._esc(branchTitle)}</span>
                <span class="badge-tag">${this._esc(curName)} (${upInfo.currentTier}/${upInfo.maxTier || 3})</span>
              </div>
              <div class="faction-upgrade-tiers">
                ${levelsList.map((lv, idx) => `
                  <div class="faction-tier-row ${(lv.unlocked || idx < upInfo.currentTier) ? 'owned' : ''}">
                    <span>${(lv.unlocked || idx < upInfo.currentTier) ? '√' : '○'} <b>${this._esc(lv.grade || tierNames[idx + 1] || '')}·${this._esc(lv.name)}</b></span>
                    <span style="color:var(--text-muted);font-size:10px;">${this._esc(lv.desc || lv.short || '')}</span>
                  </div>
                `).join('')}
              </div>
            `;
            if (upInfo.nextDef) {
              const upBtn = document.createElement('button');
              upBtn.className = upInfo.canUpgrade ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
              upBtn.disabled = !upInfo.canUpgrade;
              upBtn.textContent = upInfo.canUpgrade
                ? `改造至【${tierNames[upInfo.currentTier + 1]}】(${upInfo.costText})`
                : `${upInfo.reason || '条件不足'}`;
              upBtn.title = upInfo.costText ? `消耗：${upInfo.costText}` : '';
              upBtn.addEventListener('click', () => {
                Factions.upgradeFactionOrdnance?.(g, st);
                renderScaleBar();
                renderSidebar();
              });
              upBox.appendChild(upBtn);
            }
            actBox.appendChild(upBox);
          }
        }
      } else if (scaleIdx === 0 && st.id === 'capital' && Factions.ARMY_DOCTRINES) {
        // 本宗主页：四大互斥军团流派抉择
        const fu = Factions.ensureFactionUpgrades?.(g) || {};
        const curDoc = fu.doctrine || null;
        const docBox = document.createElement('div');
        docBox.className = 'faction-upgrade-box';
        docBox.innerHTML = `
          <div class="faction-upgrade-head">
            <span>宗门军团专属流派（四选一 · 可切换）</span>
            <span class="badge-tag">${curDoc ? this._esc(Factions.ARMY_DOCTRINES[curDoc]?.name || curDoc) : '未选定'}</span>
          </div>
        `;
        const list = document.createElement('div');
        list.className = 'faction-upgrade-tiers';
        for (const doc of Object.values(Factions.ARMY_DOCTRINES)) {
          const isSel = curDoc === doc.id;
          const row = document.createElement('div');
          row.className = `faction-tier-row ${isSel ? 'owned' : ''}`;
          row.innerHTML = `<span title="${this._esc(doc.desc)}"><b>${this._esc(doc.name)}</b> · <small style="color:var(--text-muted)">${this._esc(doc.short)}</small></span>`;
          const sb = document.createElement('button');
          sb.className = isSel ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
          sb.disabled = isSel;
          sb.style.cssText = 'padding:2px 7px;font-size:10px;';
          sb.textContent = isSel ? '[已成] 当前' : '启用';
          sb.addEventListener('click', () => {
            Factions.selectArmyDoctrine?.(g, doc.id);
            renderScaleBar();
            renderSidebar();
          });
          row.appendChild(sb);
          list.appendChild(row);
        }
        docBox.appendChild(list);
        actBox.appendChild(docBox);
      }

      if (st.faction === 'player') {
        const ownedMsg = document.createElement('div');
        ownedMsg.style.cssText = 'color:var(--neon-cyan);font-weight:700;font-size:12px;';
        ownedMsg.textContent = `此${meta.unitLabel}已归附我宗，每日自动上缴贡税与专属特产！`;
        actBox.appendChild(ownedMsg);
        if (scaleIdx >= 1 && COSMIC_MEGASTRUCTURES) {
          const megaWrap = document.createElement('div');
          megaWrap.className = 'mega-grid';
          const builtList = Array.isArray(st.megastructures) ? st.megastructures : [];
          for (const mega of Object.values(COSMIC_MEGASTRUCTURES)) {
            const isBuilt = builtList.includes(mega.id);
            const mc = document.createElement('div');
            mc.className = `mega-card ${isBuilt ? 'built' : ''}`;
            mc.innerHTML = `
              <div class="mega-head">
                <span style="color:${mega.color || 'var(--gold)'}">${this._uiIco("factory", 12)} ${this._esc(mega.name)}</span>
                <span class="badge-tag">${isBuilt ? '[已成] 已竣工运行' : '宇宙巨构'}</span>
              </div>
              <div class="mega-desc">${this._esc(mega.desc)}</div>
              ${!isBuilt ? `<div class="cost-row">${this._costHtml(mega.cost)}</div>` : ''}
            `;
            if (!isBuilt) {
              const bBtn = document.createElement('button');
              bBtn.className = 'btn-primary btn-sm';
              bBtn.textContent = `建造【${mega.name}】`;
              bBtn.addEventListener('click', () => {
                if (buildCosmicMegastructure(g, scaleIdx, st, mega.id)) {
                  renderScaleBar();
                  renderSidebar();
                }
              });
              mc.appendChild(bBtn);
            }
            megaWrap.appendChild(mc);
          }
          actBox.appendChild(megaWrap);
        }
      } else {
        const btnSiege = document.createElement('button');
        btnSiege.className = 'btn-danger btn-sm';
        btnSiege.textContent = scaleIdx === 0
          ? `亲征攻打【${prof?.siegeTheme?.name || st.name}】`
          : scaleIdx >= 2
            ? '亲率仙舟舰队深空决战'
            : '亲率战团突袭星域要塞守将';
        btnSiege.addEventListener('click', () => {
          this.closeModal();
          g.startSiege(st, scaleIdx);
        });

        const btnAuto = document.createElement('button');
        btnAuto.className = 'btn-secondary btn-sm';
        const supCost = typeof Cosmos.getAutoConquerSupplyCost === 'function'
          ? Cosmos.getAutoConquerSupplyCost(g, scaleIdx, st)
          : null;
        const supTxt = supCost
          ? Object.entries(supCost).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join('+')
          : '';
        btnAuto.textContent = '派遣军团自动推演征伐';
        btnAuto.title = supTxt ? `需消耗真实远征军需：${supTxt}（战力优势不足 1.45× 将产生战损）` : '自动推演征伐';
        btnAuto.addEventListener('click', () => {
          autoConquerCosmicNode(g, scaleIdx, st);
          renderScaleBar();
          renderSidebar();
        });

        const btnGift = document.createElement('button');
        btnGift.className = 'btn-primary btn-sm';
        btnGift.textContent = `派遣使节赠礼 (${giftCost} 币，关系 +25)`;
        btnGift.addEventListener('click', () => {
          diplomacyGiftCosmic(g, st, scaleIdx);
          renderSidebar();
        });

        actBox.append(btnSiege, btnAuto, btnGift);

        if (st.relation >= 85) {
          const btnAnnex = document.createElement('button');
          btnAnnex.className = 'btn-gold btn-sm';
          btnAnnex.textContent = '和平招降纳叛（兵不血刃归附！）';
          btnAnnex.addEventListener('click', () => {
            peacefulAnnexCosmic(g, st, scaleIdx);
            renderScaleBar();
            renderSidebar();
          });
          actBox.appendChild(btnAnnex);
        }
      }
    };

    mapCanvas.addEventListener('click', (e) => {
      if (this._planetGlobe) return;
      const rect = mapCanvas.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * 620;
      const my = ((e.clientY - rect.top) / rect.height) * 560;
      const hit = findCosmicNodeAt(g, g.cosmos.viewingScale, mx, my, lastElapsed, 34);
      if (hit) {
        this.selectedSettlementId = hit.id;
        g.audio.play('click');
        renderSidebar();
      }
    });

    const tickMap = (nowMs) => {
      if (this.currentModal !== 'worldmap' || !mapCanvas.isConnected) {
        this._worldMapRaf = null;
        this._destroyPlanetGlobe();
        return;
      }
      const dt = lastTickMs > 0 ? Math.min(0.05, Math.max(0.001, (nowMs - lastTickMs) * 0.001)) : 0.016;
      lastTickMs = nowMs;
      lastElapsed = nowMs * 0.001;
      if (this._planetGlobe && g.cosmos.viewingScale === 0 && this._worldMapViewMode === 'globe') {
        this._planetGlobe.selectedMarkerId = this.selectedSettlementId;
        this._planetGlobe.render(g, dt);
      } else {
        renderCosmicCanvas(mapCanvas, g, g.cosmos.viewingScale, this.selectedSettlementId, lastElapsed);
        drawFactionDiplomacyOverlay(mapCanvas, lastElapsed);
      }
      this._worldMapRaf = requestAnimationFrame(tickMap);
    };

    ensureValidSelection();
    renderScaleBar();
    renderSidebar();
    if (this._planetGlobe && g.cosmos.viewingScale === 0 && this._worldMapViewMode === 'globe') {
      this._planetGlobe.render(g, 0.016);
    } else {
      renderCosmicCanvas(mapCanvas, g, g.cosmos.viewingScale, this.selectedSettlementId, 0);
      drawFactionDiplomacyOverlay(mapCanvas, 0);
    }
    this._worldMapRaf = requestAnimationFrame(tickMap);
  }

  // ===== v3.4.0 宗门出货箱（投放本宗自产/加工农产，午夜自动享银星 1.35× / 金星 1.75× 品质溢价结算） =====
  _renderShippingBinBody(bodyEl) {
    const g = this.game;
    const state = FarmEconomy.ensureEconomyState(g);
    const bin = Array.isArray(state.shippingBin) ? state.shippingBin : [];
    const PREMIUM = { normal: 1.0, silver: 1.35, gold: 1.75 };

    const topPanel = document.createElement('div');
    topPanel.className = 'shipping-panel';
    topPanel.style.marginBottom = '12px';

    let estBase = 0;
    let estBonus = 0;
    for (const line of bin) {
      const def = ITEMS[line.itemId];
      if (!def) continue;
      const mult = g.marketMults?.[line.itemId];
      const unitP = Math.round(def.price * (Number.isFinite(mult) ? Math.min(1.5, Math.max(0.7, mult)) : 1));
      const base = unitP * line.quantity;
      const qm = PREMIUM[line.quality || 'normal'] || 1;
      const total = Math.round(base * qm);
      estBase += base;
      estBonus += Math.max(0, total - base);
    }

    topPanel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">
        <span style="font-size:13px;font-weight:700;color:#fde047;">宗门出货箱 · 今日待结算队列（${bin.length} 批）</span>
        <span style="font-size:12px;color:#86efac;">预计午夜结算：<b>${estBase + estBonus} 灵币</b>${estBonus > 0 ? `（含品质溢价 +${estBonus}）` : ''}</span>
      </div>
      <div style="font-size:11.5px;color:#94a3b8;margin-bottom:8px;">投入本宗自产灵稻/灵芝或仙酿/干芝，午夜自动结算灵币并享 <span class="quality-star silver">银星 1.35×</span> / <span class="quality-star gold">金星 1.75×</span> 品质溢价（灵市购入货物不可投箱套利）。</div>
    `;

    if (bin.length === 0) {
      const emptyNote = document.createElement('div');
      emptyNote.style.cssText = 'font-size:12px;color:#64748b;padding:6px 0;';
      emptyNote.textContent = '出货箱暂空，请从下方选择本宗自产农货或精制加工品投入。';
      topPanel.appendChild(emptyNote);
    } else {
      const qList = document.createElement('div');
      qList.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
      bin.forEach((line, idx) => {
        const def = ITEMS[line.itemId] || {};
        const qBadge = line.quality === 'gold'
          ? '<span class="quality-star gold">金星</span>'
          : (line.quality === 'silver' ? '<span class="quality-star silver">银星</span>' : '');
        const chip = document.createElement('div');
        chip.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:4px 8px;border-radius:5px;background:rgba(12,17,24,0.88);border:1px solid rgba(216,174,94,0.34);font-size:12px;';
        chip.innerHTML = `${this._pxIconHtml(line.itemId, def.icon || '', 'px-icon-sm')} ${qBadge} <b>${this._esc(def.name || line.itemId)}</b> ×${line.quantity}`;
        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'btn-secondary btn-sm';
        rmBtn.style.cssText = 'padding:1px 6px;font-size:11px;';
        rmBtn.textContent = '取出';
        rmBtn.addEventListener('click', () => {
          g.removeFromShippingBin(idx);
          this.renderModal();
        });
        chip.appendChild(rmBtn);
        qList.appendChild(chip);
      });
      topPanel.appendChild(qList);
    }
    bodyEl.appendChild(topPanel);

    // 汇总本宗可投箱的自产/精制批次
    const grouped = new Map();
    for (const b of (state.ledger || [])) {
      if (!b || b.quantity <= 0) continue;
      const def = ITEMS[b.itemId];
      if (!def || def.noSell || !(def.price > 0)) continue;
      const shippable = b.source === 'farm' || (b.source === 'crafted' && ['food', 'pill', 'med'].includes(def.cat));
      if (!shippable) continue;
      const gk = `${b.itemId}:${b.quality || 'normal'}`;
      if (!grouped.has(gk)) grouped.set(gk, { itemId: b.itemId, quality: b.quality || 'normal', total: 0 });
      grouped.get(gk).total += b.quantity;
    }

    const stockGrid = document.createElement('div');
    stockGrid.className = 'card-grid';
    for (const entry of grouped.values()) {
      const queued = bin
        .filter(l => l && l.itemId === entry.itemId && (l.quality || 'normal') === entry.quality)
        .reduce((a, l) => a + (l.quantity || 0), 0);
      const avail = Math.max(0, entry.total - queued);
      const def = ITEMS[entry.itemId];
      const qBadge = entry.quality === 'gold'
        ? '<span class="quality-star gold">金星 (1.75×)</span>'
        : (entry.quality === 'silver' ? '<span class="quality-star silver">银星 (1.35×)</span>' : '<span class="badge-tag">普通品级</span>');
      const card = document.createElement('div');
      card.className = 'item-card item-card-compact';
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._pxIconHtml(entry.itemId, def.icon || '', 'px-icon-sm')} ${this._esc(def.name)}</span>
          ${qBadge}
        </div>
        <div class="item-card-desc">可投箱自产库存：<b>${avail}</b>（总计 ${entry.total}） · 基础价 ${def.price} 灵币</div>
      `;
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;margin-top:4px;';
      const b1 = document.createElement('button');
      b1.type = 'button';
      b1.className = 'btn-primary btn-sm';
      b1.disabled = avail < 1;
      b1.textContent = '投入 ×1';
      b1.addEventListener('click', () => {
        g.addToShippingBin(entry.itemId, 1, entry.quality);
        this.renderModal();
      });
      const bAll = document.createElement('button');
      bAll.type = 'button';
      bAll.className = 'btn-secondary btn-sm';
      bAll.disabled = avail < 1;
      bAll.textContent = `全部投入 (${avail})`;
      bAll.addEventListener('click', () => {
        if (avail > 0) g.addToShippingBin(entry.itemId, avail, entry.quality);
        this.renderModal();
      });
      row.append(b1, bAll);
      card.appendChild(row);
      stockGrid.appendChild(card);
    }

    if (grouped.size === 0) {
      const empty = document.createElement('div');
      empty.className = 'inv2-empty-state';
      empty.textContent = '暂无本宗自产的可投箱农产或精制加工品（收获灵稻/九叶灵芝，或用仙酿木桶/烘干架加工后即可投入）。';
      bodyEl.appendChild(empty);
    } else {
      bodyEl.appendChild(stockGrid);
    }

    if (state.lastShipment && state.lastShipment.total > 0) {
      const rep = document.createElement('div');
      rep.className = 'shipping-panel';
      rep.style.marginTop = '12px';
      rep.innerHTML = `
        <div style="font-size:12px;font-weight:700;color:#e9c46a;margin-bottom:4px;">上日出货箱结算清单（第 ${state.lastShipment.day} 日）</div>
        <div style="font-size:12px;color:#cbd5e1;">基础货款 ${state.lastShipment.baseCredits} 灵币 + 品质溢价 <b style="color:#fde047;">+${state.lastShipment.qualityBonus}</b> = 实收 <b style="color:#4ade80;">${state.lastShipment.total} 灵币</b></div>
      `;
      bodyEl.appendChild(rep);
    }
  }

  // ===== [V] 青云灵市（今日农产合约 + 每日高价商行悬赏 + 全物品说明 + 16×16像素图标 + 单行按钮 + 防原地刷价） =====
  _renderMarketBody(bodyEl, tab) {
    return renderGraphicalMarketPavilion(this, bodyEl, tab || 'buy');
  }

  _renderMarketBodyLegacyUnused(bodyEl, tab) {
    const g = this.game;
    const extrasMark = bodyEl.childElementCount;

    // v3.4.0 今日农产合约（青云直采 · 限本宗自产/加工 · 反倒卖套利）
    const econState = FarmEconomy.ensureEconomyState(g);
    let farmOffers = [];
    try {
      farmOffers = FarmEconomy.generateDailyOffers(g, g.day || 1) || [];
    } catch (_) {}
    if ((!Array.isArray(farmOffers) || farmOffers.length === 0) && Array.isArray(econState?.offers)) {
      farmOffers = econState.offers;
    }
    if (Array.isArray(farmOffers) && farmOffers.length > 0) {
      const cWrap = document.createElement('div');
      cWrap.className = 'shipping-panel';
      cWrap.style.marginBottom = '12px';
      const headRow = document.createElement('div');
      headRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;';
      const binLen = Array.isArray(econState?.shippingBin) ? econState.shippingBin.length : 0;
      headRow.innerHTML = `
        <span style="display:inline-flex;align-items:center;gap:5px;font-size:12.5px;font-weight:700;color:#d4a652;">${this._uiIco('contract', 13)} 今日青云农产合约（二选一签约 · 仅认本宗自产/工坊加工，严禁灵市倒卖）</span>
      `;
      const binBtn = document.createElement('button');
      binBtn.type = 'button';
      binBtn.className = 'btn-secondary btn-sm';
      binBtn.innerHTML = `${this._uiIco('shipping', 12)} 宗门出货箱 (${binLen})`;
      binBtn.addEventListener('click', () => g.openShippingBinModal());
      headRow.appendChild(binBtn);
      cWrap.appendChild(headRow);

      const gridC = document.createElement('div');
      gridC.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:8px;';
      const statusLabels = {
        open: '可承接',
        accepted: '履行中',
        settled: '已结清',
        declined: '已婉拒',
        expired: '已截止',
      };
      for (const offer of farmOffers) {
        const quote = FarmEconomy.quoteContractProfit(g, offer.id) || { ...offer, eligibleStock: 0, secondsLeft: 0 };
        const def = ITEMS[offer.itemId] || {};
        const qBadge = offer.minQuality === 'gold'
          ? '<span class="quality-star gold">限金星</span>'
          : (offer.minQuality === 'silver' ? '<span class="quality-star silver">限银星+</span>' : '');
        let dlTxt = '启蒙宽限中';
        if (offer.deadline != null) {
          const rawH = Number(offer.deadlineHour);
          const safeH = Number.isFinite(rawH) ? Math.max(0, rawH) : 0;
          const hh = Math.floor(safeH) % 24;
          const mm = Math.min(59, Math.max(0, Math.floor((safeH - Math.floor(safeH)) * 60)));
          const timeStr = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
          dlTxt = `第${Math.max(1, Math.floor(Number(offer.deadlineDay) || 1))}日 ${timeStr}（余约 ${Math.max(0, Math.ceil(quote.secondsLeft || 0))}s）`;
        }
        const card = document.createElement('div');
        card.className = 'contract-card';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span style="font-weight:700;color:#fef3c7;display:inline-flex;align-items:center;gap:4px;">${this._pxIconHtml(offer.itemId, def.icon || '', 'px-icon-sm')} ${this._esc(offer.title)} ×${offer.quantity} ${qBadge}</span>
            <span class="badge-tag">${statusLabels[offer.status] || offer.status}</span>
          </div>
          <div style="font-size:11.5px;color:#cbd5e1;">
            契约货款 <b style="color:#fde047;">${offer.payout} 灵币</b> · 估算净利 <b style="color:#4ade80;">+${offer.netProfit}</b>${offer.retainedFood > 0 ? ` · 留粮 +${offer.retainedFood}` : ''}
          </div>
          <div style="font-size:11px;color:#94a3b8;">
            合规自产库存：<b style="color:${quote.eligibleStock >= offer.quantity ? '#4ade80' : '#f8fafc'};">${quote.eligibleStock}/${offer.quantity}</b> · 截止：${this._esc(dlTxt)}
          </div>
        `;
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        if (offer.status === 'open' && !econState.acceptedId) {
          actBtn.className = 'btn-primary btn-sm';
          actBtn.innerHTML = `${this._uiIco('contract', 12)} 承接【${this._esc(offer.title)}】`;
          actBtn.addEventListener('click', () => {
            const res = NetAuthority.dispatchCommand(g, 'economy:accept_contract', { offerId: offer.id }, {
              onAck: reply => {
                if (!reply.ok) g.toast('合约状态或可用库存已发生变化，请重试', 'warn');
                if (!reply.ok && this.currentModal === 'market') this.renderModal();
              },
            });
            if (res.pending) return;
            if (res?.ok) {
              g.audio.play('coin');
              g.toast(`已承接农产合约【${offer.title}】，请按期交付本宗自产货品！`, 'good');
            } else {
              g.toast('当前无法承接该合约', 'warn');
            }
            this.renderModal();
          });
        } else if (offer.status === 'accepted') {
          const canDeliver = quote.eligibleStock >= offer.quantity;
          actBtn.className = canDeliver ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
          actBtn.disabled = !canDeliver;
          actBtn.innerHTML = canDeliver
            ? `${this._uiIco('shipping', 12)} 立即交付结清 (+${offer.payout}灵币)`
            : `自产库存不足 (${quote.eligibleStock}/${offer.quantity})`;
          actBtn.addEventListener('click', () => {
            const res = NetAuthority.dispatchCommand(g, 'economy:settle_contract', { offerId: offer.id }, {
              onAck: reply => {
                if (!reply.ok) g.toast('合约状态或可用库存已发生变化，请重试', 'warn');
                if (!reply.ok && this.currentModal === 'market') this.renderModal();
              },
            });
            if (res.pending) return;
            if (res?.ok) {
              g.audio.play('gong');
              g.toast(`农产合约【${offer.title}】交付完成，实收 +${res.credits} 灵币！`, 'good');
            } else {
              g.toast('合规自产库存不足，无法交付（灵市买货不计入自产批次）', 'warn');
            }
            this.renderModal();
          });
        } else {
          actBtn.className = 'btn-secondary btn-sm';
          actBtn.disabled = true;
          actBtn.textContent = statusLabels[offer.status] || '已结束';
        }
        card.appendChild(actBtn);
        gridC.appendChild(card);
      }
      cWrap.appendChild(gridC);
      bodyEl.appendChild(cWrap);
    }

    // 每日高价商行悬赏（3 笔 1.65×~2.2× 溢价收购订单）
    const commissions = typeof Strategy.getDailyCommissions === 'function' ? Strategy.getDailyCommissions(g) : [];
    if (Array.isArray(commissions) && commissions.length > 0) {
      const strip = document.createElement('div');
      strip.className = 'commission-strip';
      strip.innerHTML = `
        <div class="commission-strip-head">
          <span>每日商行高价悬赏（加工成品溢价收购 · 每日刷新）</span>
          <span style="font-size:11px;color:var(--text-muted);font-family:var(--font-sans);">同市回收封顶 95%，加工与交悬赏收益最高</span>
        </div>
      `;
      const cGrid = document.createElement('div');
      cGrid.className = 'commission-grid';
      for (const c of commissions) {
        if (!c || typeof c !== 'object' || typeof c.itemId !== 'string' || !Object.hasOwn(ITEMS, c.itemId)) continue;
        const def = ITEMS[c.itemId] || {};
        const have = Math.floor(g.inv[c.itemId] || 0);
        const need = (typeof (c.qty ?? c.amount) === 'number' && Number.isSafeInteger(c.qty ?? c.amount) && (c.qty ?? c.amount) >= 1)
          ? (c.qty ?? c.amount)
          : 1;
        const isDone = !!(c.completed || c.done);
        const canTurnIn = !isDone && have >= need;
        const card = document.createElement('div');
        card.className = `commission-card ${isDone ? 'done' : ''}`;
        const rewardParts = [];
        if (c.rewardCredits || c.credits) rewardParts.push(`${c.rewardCredits || c.credits}灵币`);
        if (c.rewardScience || c.science) rewardParts.push(`科研+${c.rewardScience || c.science}`);
        if (c.rewardReputation || c.rewardRep) rewardParts.push(`声望+${c.rewardReputation || c.rewardRep}`);
        card.innerHTML = `
          <div class="commission-card-top">
            <span style="display:inline-flex;align-items:center;gap:4px;">${this._pxIconHtml(c.itemId, def.icon || '', 'px-icon-sm')} ${this._esc(c.itemName || def.name || c.itemId)} ×${need}</span>
            <span class="badge-tag">${isDone ? '已交付' : `${Math.min(have, need)}/${need}`}</span>
          </div>
          <div class="commission-reward">赏格：${rewardParts.join(' · ') || '丰厚赏金'}${c.premiumMult || c.mult ? ` (${(c.premiumMult || c.mult).toFixed ? (c.premiumMult || c.mult).toFixed(2) : (c.premiumMult || c.mult)}×溢价)` : ''}</div>
        `;
        const btn = document.createElement('button');
        btn.className = isDone ? 'btn-secondary btn-sm' : canTurnIn ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
        btn.disabled = isDone || !canTurnIn;
        btn.textContent = isDone ? '今日已结清' : canTurnIn ? '立即交货领赏' : `还缺 ${Math.max(0, need - have)} 件`;
        btn.addEventListener('click', () => {
          if (typeof Strategy.completeCommission === 'function') {
            Strategy.completeCommission(g, c.id);
            this.renderModal();
          }
        });
        card.appendChild(btn);
        cGrid.appendChild(card);
      }
      strip.appendChild(cGrid);
      bodyEl.appendChild(strip);
    }

    // v3.7.1 合约与悬赏收折为一行摘要（按需展开），把视野还给主清单
    {
      const extraEls = Array.from(bodyEl.children).slice(extrasMark);
      if (extraEls.length > 0) {
        const offerCnt = Array.isArray(farmOffers) ? farmOffers.length : 0;
        const commList = Array.isArray(commissions) ? commissions : [];
        const commReady = commList.filter(c => {
          if (!c || c.completed || c.done || typeof c.itemId !== 'string') return false;
          const need = Number.isSafeInteger(c.qty ?? c.amount) && (c.qty ?? c.amount) >= 1 ? (c.qty ?? c.amount) : 1;
          return Math.floor(g.inv[c.itemId] || 0) >= need;
        }).length;
        const fold = document.createElement('div');
        fold.className = `cz-fold${this.marketExtrasOpen ? ' open' : ''}`;
        fold.dataset.marketExtras = '1';
        const head = document.createElement('button');
        head.type = 'button';
        head.className = 'cz-fold-head';
        const parts = [];
        if (offerCnt) parts.push(`今日农产合约 <b>${offerCnt}</b> 份`);
        if (commList.length) parts.push(`商行悬赏 <b>${commList.length}</b> 笔${commReady ? `<span class="cz-fold-ready"> · ${commReady} 笔可交付</span>` : ''}`);
        head.innerHTML = `<span>${parts.join('<span class="cz-fold-sep">·</span>') || '今日合约与悬赏'}</span><span class="cz-fold-toggle">${this.marketExtrasOpen ? '收起' : '展开'}</span>`;
        head.addEventListener('click', () => {
          this.marketExtrasOpen = !this.marketExtrasOpen;
          g.audio?.play?.('click');
          this.renderModal();
        });
        const foldBody = document.createElement('div');
        foldBody.className = 'cz-fold-body';
        for (const el of extraEls) foldBody.appendChild(el);
        fold.append(head, foldBody);
        bodyEl.appendChild(fold);
      }
    }

    const curSeasonObj = SEASONS[Math.max(0, Math.min(SEASONS.length - 1, Math.floor(Number(g.seasonIdx) || 0)))] || SEASONS[0];
    const curSeasonId = curSeasonObj?.id || 'spring';
    const curSeasonName = curSeasonObj?.name || '春·清明';
    const getSeedSeasons = (id) => {
      const d = ITEMS[id];
      if (!d || d.cat !== 'seed' || !d.crop || !CROPS[d.crop]) return null;
      return Array.isArray(d.seasons) && d.seasons.length ? d.seasons : (CROPS[d.crop]?.seasons || []);
    };
    const isSeedInSeason = (seasons) => !seasons || seasons.length === 0 || seasons.length >= 4 || seasons.includes(curSeasonId);

    // v3.7.1 极简 Master-Detail 灵市：左侧单行清单（38px）+ 右侧固定详情卡
    const seasonLabel = (ss) => (!ss || ss.length === 0 || ss.length >= 4) ? '全季' : ss.map(s => SEASON_CN[s] || s).join('/');
    const keepScroll = () => {
      const st = bodyEl.scrollTop;
      this.renderModal();
      bodyEl.scrollTop = st;
    };
    const doTrade = (mode, id, amt) => {
      const price = mode === 'sell' ? getSellPrice(g, id) : getBuyPrice(g, id);
      if (mode === 'sell') {
        const real = Math.min(Math.floor(g.inv[id] || 0), amt);
        if (real <= 0) return;
        if (typeof Strategy.sellMarketItem === 'function') {
          const res = Strategy.sellMarketItem(g, id, real);
          if (!res?.ok) return;
          g.syncInventorySlots?.();
        } else {
          g.inv[id] -= real;
          g.addItem('credits', real * price);
          g.stats.marketTrades = (g.stats.marketTrades || 0) + 1;
          g.audio.play('coin');
        }
      } else {
        if (amt <= 0) return;
        if (typeof Strategy.buyMarketItem === 'function') {
          const res = Strategy.buyMarketItem(g, id, amt);
          if (!res?.ok) return;
          g.syncInventorySlots?.();
        } else {
          if ((g.inv.credits || 0) < price * amt) { g.toast('灵石币不足', 'warn'); return; }
          g.inv.credits -= price * amt;
          g.addItem(id, amt);
          g.stats.marketTrades = (g.stats.marketTrades || 0) + 1;
          g.audio.play('coin');
        }
      }
      this.marketSelectedId = id;
      evaluateTutorial(g);
      keepScroll();
    };

    const buildMarketMasterDetail = (mode, groups) => {
      const allIds = groups.flatMap(gr => gr.ids);
      const shell = document.createElement('div');
      shell.className = 'cz-md';
      shell.dataset.marketMd = mode;

      const list = document.createElement('div');
      list.className = 'cz-md-list';
      list.dataset.marketTable = mode;
      const head = document.createElement('div');
      head.className = 'cz-row cz-row-head';
      head.innerHTML = `<span></span><span>物品</span><span class="num">持有</span><span class="num">${mode === 'sell' ? '收购价' : '单价'}</span><span></span>`;
      list.appendChild(head);

      const detail = document.createElement('aside');
      detail.className = 'cz-md-detail cz-detail';
      detail.dataset.marketDetail = mode;

      if (!this.marketSelectedId || !allIds.includes(this.marketSelectedId)) this.marketSelectedId = allIds[0] || null;
      const rowEls = new Map();

      const renderDetail = (id) => {
        const def = ITEMS[id];
        if (!def) { detail.innerHTML = '<div class="cz-empty">将鼠标移到左侧物品上查看详情</div>'; return; }
        const qty = Math.floor(g.inv[id] || 0);
        const price = mode === 'sell' ? getSellPrice(g, id) : getBuyPrice(g, id);
        const catMeta = ITEM_CATEGORY_META[getItemCategory(id)];
        const seedSeasons = getSeedSeasons(id);
        const crop = Array.isArray(seedSeasons) ? CROPS[def.crop] : null;
        const rows = [];
        rows.push([mode === 'sell' ? '收购价' : '单价', `${price}<small> 币</small>`]);
        rows.push(['持有', String(qty)]);
        if (mode === 'sell') {
          const mult = g.marketMults[id] || 1;
          const trend = mult >= 1.12 ? '<span class="good">偏高</span>' : (mult <= 0.88 ? '<span class="bad">偏低</span>' : '平稳');
          rows.push(['今日行情', trend]);
        }
        if (crop) {
          const yieldDef = ITEMS[crop.yieldItem];
          const est = yieldDef ? getSellPrice(g, crop.yieldItem) : 0;
          const inSeason = isSeedInSeason(seedSeasons);
          rows.push(['适种季节', `${seasonLabel(seedSeasons)}${inSeason ? '' : '<small class="bad"> · 非当季</small>'}`]);
          if (Number(crop.growTime) > 0) rows.push(['成熟时间', `约 ${Math.round(crop.growTime)} 秒`]);
          rows.push(['单株产量', `${crop.yieldMin}~${crop.yieldMax} 份${this._esc(yieldDef?.name || crop.name || '')}`]);
          if (est > 0) rows.push(['产物估值', `约 ${est}<small> 币/份</small>`]);
          if (crop.regrowTime) rows.push(['复收', `采后每 ${Math.round(crop.regrowTime)} 秒再熟`]);
        }
        const desc = this._cleanUiText(def.desc || '') || this._cleanUiText(this._itemDescWithCropMeta(id, def));
        detail.innerHTML = `
          <div class="cz-detail-hero">
            <div class="cz-detail-icon">${this._pxIconHtml(id, '', 'px-icon-lg')}</div>
            <div class="cz-detail-title">
              <div class="cz-detail-name">${this._esc(def.name)}</div>
              <div class="cz-detail-sub">${this._esc(catMeta?.label || '物资')}${crop ? ` · ${seasonLabel(seedSeasons)}` : ''}</div>
            </div>
          </div>
          <p class="cz-detail-desc">${this._esc(desc)}</p>
          <div class="cz-kv">${rows.map(([k, v]) => `<div class="cz-kv-row"><span class="cz-k">${k}</span><span class="cz-v">${v}</span></div>`).join('')}</div>
          <div class="cz-detail-actions"></div>
        `;
        const acts = detail.querySelector('.cz-detail-actions');
        const opts = mode === 'sell'
          ? [[1, `出售 1 · ${price} 币`, true], [5, '出售 5', false], [qty, `全部 ${qty}`, false]]
          : [[1, `购买 1 · ${price} 币`, true], [5, `购买 5 · ${price * 5}`, false], [10, `购买 10 · ${price * 10}`, false]];
        for (const [amt, txt, main] of opts) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = main ? 'cz-btn main' : 'cz-btn';
          b.textContent = txt;
          if (mode === 'sell' && qty < 1) b.disabled = true;
          if (mode === 'buy' && (g.inv.credits || 0) < price * amt) b.disabled = true;
          b.addEventListener('click', () => doTrade(mode, id, amt));
          acts.appendChild(b);
        }
      };

      const select = (id) => {
        rowEls.get(this.marketSelectedId)?.classList.remove('selected');
        this.marketSelectedId = id;
        rowEls.get(id)?.classList.add('selected');
        renderDetail(id);
      };

      for (const gr of groups) {
        if (gr.ids.length === 0) continue;
        if (gr.label) {
          const lbl = document.createElement('div');
          lbl.className = 'cz-group-label';
          lbl.innerHTML = `<span>${this._esc(gr.label)}</span><span class="cz-group-count">${gr.ids.length}</span>`;
          list.appendChild(lbl);
        }
        for (const id of gr.ids) {
          const def = ITEMS[id];
          if (!def) continue;
          const qty = Math.floor(g.inv[id] || 0);
          const price = mode === 'sell' ? getSellPrice(g, id) : getBuyPrice(g, id);
          const seedSeasons = getSeedSeasons(id);
          const isCropSeed = Array.isArray(seedSeasons);
          let sub = '';
          if (mode === 'buy' && isCropSeed) {
            const inSeason = isSeedInSeason(seedSeasons);
            sub = `${inSeason ? '' : '非当季 · '}${seasonLabel(seedSeasons)}${CROPS[def.crop]?.regrowTime ? ' · 复收' : ''}`;
          } else if (mode === 'sell') {
            const mult = g.marketMults[id] || 1;
            if (mult >= 1.12) sub = '<span class="good">行情偏高</span>';
            else if (mult <= 0.88) sub = '<span class="bad">行情偏低</span>';
          }
          const row = document.createElement('div');
          row.className = `cz-row${id === this.marketSelectedId ? ' selected' : ''}${isCropSeed && !isSeedInSeason(seedSeasons) ? ' off-season' : ''}`;
          row.dataset.itemId = id;
          row.dataset.marketRow = id;
          row.dataset.isSeed = isCropSeed ? '1' : '0';
          row.tabIndex = 0;
          row.innerHTML = `
            <span class="cz-row-ico">${this._pxIconHtml(id, '', 'px-icon')}</span>
            <span class="cz-row-name"><b>${this._esc(def.name)}</b>${sub ? `<small>${sub}</small>` : ''}</span>
            <span class="cz-row-qty num${qty > 0 ? '' : ' zero'}">${qty}</span>
            <span class="cz-row-price num">${price}<small>币</small></span>
            <span class="cz-row-act"></span>
          `;
          const act = row.querySelector('.cz-row-act');
          const quick = mode === 'sell' ? [[1, '卖1'], [5, '卖5']] : [[1, '买1'], [5, '买5']];
          for (const [amt, txt] of quick) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'cz-btn sm';
            b.textContent = txt;
            b.title = mode === 'sell' ? `出售 ${amt} 件 · ${price * amt} 币` : `购买 ${amt} 件 · ${price * amt} 币`;
            if (mode === 'sell' && qty < 1) b.disabled = true;
            b.addEventListener('click', (e) => { e.stopPropagation(); doTrade(mode, id, amt); });
            act.appendChild(b);
          }
          row.addEventListener('mouseenter', () => renderDetail(id));
          row.addEventListener('click', () => select(id));
          row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id); } });
          rowEls.set(id, row);
          list.appendChild(row);
        }
      }
      list.addEventListener('mouseleave', () => renderDetail(this.marketSelectedId));
      renderDetail(this.marketSelectedId);
      shell.append(list, detail);
      return shell;
    };

    // 顶部单行工具条：分类筛选（左）+ 当季信息与切换（右）
    const toolbar = document.createElement('div');
    toolbar.className = 'cz-toolbar';

    if (tab === 'sell') {
      const sellable = Object.entries(ITEMS).filter(([id, def]) =>
        def.price > 0 && !def.noSell && def.cat !== 'currency' && Math.floor(g.inv[id] || 0) >= 1
      );
      if (sellable.length === 0) {
        bodyEl.insertAdjacentHTML('beforeend', '<div class="inv2-empty-state">暂无可出售物资</div>');
        return;
      }
      const countsByCat = Object.create(null);
      for (const k of ITEM_CATEGORY_ORDER) countsByCat[k] = 0;
      for (const [id] of sellable) {
        const ck = getItemCategory(id);
        countsByCat[ck] = (countsByCat[ck] || 0) + 1;
      }
      if (this.marketSellFilter !== 'all' && !ITEM_CATEGORY_ORDER.includes(this.marketSellFilter)) {
        this.marketSellFilter = 'all';
      }
      const catBar = this._buildCategoryBar(this.marketSellFilter, countsByCat, (nextCat) => {
        this.marketSellFilter = nextCat;
        g.audio?.play?.('click');
        this.renderModal();
      });
      toolbar.appendChild(catBar);
      bodyEl.appendChild(toolbar);

      const filteredSell = sellable.map(([id]) => id).filter(id => this.marketSellFilter === 'all' || getItemCategory(id) === this.marketSellFilter);
      const groups = this.marketSellFilter === 'all'
        ? ITEM_CATEGORY_ORDER.map(catId => ({ label: ITEM_CATEGORY_META[catId]?.label || catId, ids: filteredSell.filter(id => getItemCategory(id) === catId) }))
        : [{ label: null, ids: filteredSell }];
      bodyEl.appendChild(buildMarketMasterDetail('sell', groups));
    } else {
      const legacySeeds = [
        'seed_rice', 'seed_lingzhi', 'seed_cyberwheat', 'seed_icelotus',
        'seed_bloodginseng', 'seed_peach', 'seed_starflower', 'seed_quantumshroom',
      ];
      const pastoralSeeds = Object.keys(PASTORAL_ITEMS).filter(id => {
        const d = PASTORAL_ITEMS[id];
        return d?.cat === 'seed' && d.crop && CROPS[d.crop] && !legacySeeds.includes(id);
      });
      const allBuyIds = [
        ...legacySeeds,
        ...pastoralSeeds,
        'fertilizer', 'fert_speed', 'fert_quality', 'fert_retain',
        'wood', 'stone', 'bandage', 'spirit_meal',
        'iron', 'copper', 'spirit_stone', 'ammo', 'antibiotic', 'tranq_dart', 'pill_qi',
      ];
      const fullAccess = !!(g.tutorialDone || g._devGodMode || g.sandbox || g.gameMode === 'sandbox');
      const unlockedBuyIds = allBuyIds.filter(id => {
        const def = ITEMS[id];
        if (!def) return false;
        if (fullAccess) return true;
        if (def.minUnlock) return g.isUnlocked(def.minUnlock);
        return true;
      });
      let unlockedSeedCount = 0;
      let inSeasonSeedCount = 0;
      for (const id of unlockedBuyIds) {
        const ss = getSeedSeasons(id);
        if (!Array.isArray(ss)) continue;
        unlockedSeedCount++;
        if (isSeedInSeason(ss)) inSeasonSeedCount++;
      }
      const visibleBuyIds = unlockedBuyIds.filter(id => {
        const ss = getSeedSeasons(id);
        if (!Array.isArray(ss)) return true;
        if (this.marketShowAllSeasonSeeds) return true;
        return isSeedInSeason(ss);
      });

      const countsByCat = Object.create(null);
      for (const k of ITEM_CATEGORY_ORDER) countsByCat[k] = 0;
      for (const id of visibleBuyIds) {
        const ck = getItemCategory(id);
        countsByCat[ck] = (countsByCat[ck] || 0) + 1;
      }
      if (this.marketBuyFilter !== 'all' && !ITEM_CATEGORY_ORDER.includes(this.marketBuyFilter)) {
        this.marketBuyFilter = 'all';
      }
      const catBar = this._buildCategoryBar(this.marketBuyFilter, countsByCat, (nextCat) => {
        this.marketBuyFilter = nextCat;
        g.audio?.play?.('click');
        this.renderModal();
      });

      const seedBar = document.createElement('div');
      seedBar.className = 'cz-toolbar-aside';
      seedBar.dataset.marketSeedBar = '1';
      const seedInfo = document.createElement('span');
      seedInfo.className = 'cz-muted';
      seedInfo.textContent = this.marketShowAllSeasonSeeds
        ? `${curSeasonName} · 全季种子 ${unlockedSeedCount} 种`
        : `${curSeasonName} · 当季 ${inSeasonSeedCount}/${unlockedSeedCount} 种`;
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.dataset.marketSeedToggle = '1';
      toggleBtn.className = 'cz-btn sm';
      toggleBtn.setAttribute('aria-pressed', String(!this.marketShowAllSeasonSeeds));
      toggleBtn.textContent = this.marketShowAllSeasonSeeds ? '显示全季种子' : '仅当季种子';
      toggleBtn.title = this.marketShowAllSeasonSeeds
        ? '当前展示全部已解锁季节种子，点击切回仅当季种子'
        : '当前仅展示本季可种与全季种子，点击切换为显示全季种子';
      toggleBtn.addEventListener('click', () => {
        this.marketShowAllSeasonSeeds = !this.marketShowAllSeasonSeeds;
        g.audio?.play?.('click');
        this.renderModal();
      });
      seedBar.append(seedInfo, toggleBtn);
      toolbar.append(catBar, seedBar);
      bodyEl.appendChild(toolbar);

      const filteredBuy = visibleBuyIds.filter(id => this.marketBuyFilter === 'all' || getItemCategory(id) === this.marketBuyFilter);
      const groups = this.marketBuyFilter === 'all'
        ? ITEM_CATEGORY_ORDER.map(catId => ({ label: ITEM_CATEGORY_META[catId]?.label || catId, ids: filteredBuy.filter(id => getItemCategory(id) === catId) }))
        : [{ label: null, ids: filteredBuy }];
      bodyEl.appendChild(buildMarketMasterDetail('buy', groups));
    }
  }

  // ===== [U] 角色 · 个人属性（尊享 RPG 纸娃娃神殿 · 8 神槽环绕 · 综合战力 · 六维雷达） =====
  _renderProfileBody(bodyEl) {
    return renderPrestigeCharacterSheet(this, bodyEl);
  }

  _renderProfileBodyLegacyUnused(bodyEl) {
    if (!bodyEl) return;
    const g = this.game;
    const p = g?.player;
    if (!p) {
      bodyEl.innerHTML = '<div class="cz-empty">尚未入世，暂无个人属性</div>';
      return;
    }
    let st = null;
    try { st = Entities.getPlayerStats(g); } catch (_) { st = null; }
    const fus = st?.fusionMods || this._profSafe(() => SandboxFusion.getFusionStatModifiers(g), {}) || {};
    const past = st?.pastoralMods || this._profSafe(() => ArtisanMachines.getActivePastoralBuffModifiers(g), {}) || {};

    const left = this._profHeroHtml(g, p) + this._profEquipHtml(g, p, st) + this._profToolsHtml(g);
    const right = this._profVitalsHtml(g, p, st, fus)
      + this._profStatsHtml(g, p, st, fus, past)
      + this._profBuffsHtml(g, p)
      + this._profSkillsHtml(p);

    bodyEl.innerHTML = `
      <div class="cz-split">
        <div class="cz-col-left">${left}</div>
        <div class="cz-col-right">${right}</div>
      </div>`;

    bodyEl.querySelectorAll('[data-prof-act]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.preventDefault();
        this._profAction(el.getAttribute('data-prof-act'));
      });
    });
  }

  _profSafe(fn, fallback = null) {
    try {
      const v = fn();
      return v === undefined ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }

  _profNum(v, digits = 0) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '0';
    return digits > 0 ? n.toFixed(digits) : String(Math.round(n));
  }

  _profPct(cur, max) {
    const c = Number(cur), m = Number(max);
    if (!Number.isFinite(c) || !Number.isFinite(m) || m <= 0) return 0;
    return Math.max(0, Math.min(100, Math.round((c / m) * 100)));
  }

  _profRealmInfo(p) {
    const maxIdx = Math.max(0, (REALMS?.length || 1) - 1);
    const idx = Math.max(0, Math.min(maxIdx, Math.floor(Number(p?.realm) || 0)));
    const realm = REALMS?.[idx] || REALMS?.[0] || { name: '凡胎初醒', reqCult: 80 };
    const isMax = idx >= maxIdx;
    const cult = Math.max(0, Number(p?.cult) || 0);
    const req = Math.max(1, Number(realm.reqCult) || 1);
    return { idx, maxIdx, realm, isMax, cult, req, canBreak: !isMax && cult >= req, pct: isMax ? 100 : this._profPct(cult, req) };
  }

  _profHeroHtml(g, p) {
    const ri = this._profRealmInfo(p);
    const url = this._profSafe(() => getPortraitDataUrl('player'), '');
    const portrait = url
      ? `<img class="cz-hero-portrait-img" src="${this._esc(url)}" alt="" draggable="false" />`
      : this._pxIconHtml('player', '', 'px-icon-lg');
    const cultTxt = ri.isMax ? `${Math.floor(ri.cult)}` : `${Math.floor(ri.cult)} / ${ri.req}`;
    let action = '';
    if (ri.isMax) action = '<span class="cz-tag">已达飞升绝巅</span>';
    else if (ri.canBreak) action = '<button class="cz-btn main" data-prof-act="breakthrough">渡劫突破</button>';
    else action = `<span class="cz-muted">距突破 ${Math.max(0, Math.ceil(ri.req - ri.cult))}</span>`;
    return `
      <div class="cz-card">
        <div class="cz-hero">
          <div class="cz-hero-portrait">${portrait}</div>
          <div>
            <div class="cz-hero-name">${this._esc(this._cleanUiText(p.name || '掌门'))}</div>
            <div class="cz-hero-sub">${this._esc(this._cleanUiText(g.sectName || '无名宗门'))} · ${this._esc(ri.realm.name)}</div>
            <div class="cz-hero-sub">第 ${ri.idx + 1} / ${ri.maxIdx + 1} 重境界</div>
          </div>
        </div>
        <div class="cz-kv">
          <div class="cz-kv-row"><span class="cz-k">修为</span><span class="cz-v">${cultTxt}</span></div>
        </div>
        <div class="cz-bar xp"><i style="width:${ri.pct}%"></i></div>
        <div class="cz-kv">
          <div class="cz-kv-row"><span class="cz-k">道果点 ${Math.max(0, Math.floor(Number(p.daoPoints) || 0))}</span><span class="cz-v">${action}</span></div>
        </div>
      </div>`;
  }

  _profRelicEffectText(eff) {
    if (!eff) return '';
    const parts = [];
    if (eff.qiRegen) parts.push(`回灵 +${this._profNum(eff.qiRegen, 1)}/s`);
    if (eff.cultMult && eff.cultMult !== 1) parts.push(`修为 +${Math.round((eff.cultMult - 1) * 100)}%`);
    if (eff.speedMult && eff.speedMult !== 1) parts.push(`移速 +${Math.round((eff.speedMult - 1) * 100)}%`);
    if (eff.defBonus) parts.push(`护甲 +${this._profNum(eff.defBonus)}`);
    if (eff.sanityRegen) parts.push(`道心 +${this._profNum(eff.sanityRegen, 1)}/s`);
    if (eff.infectResist) parts.push(`抗毒 ${Math.round(eff.infectResist * 100)}%`);
    if (eff.critBonus) parts.push(`暴击 +${Math.round(eff.critBonus * 100)}%`);
    if (eff.autoZap) parts.push('自动雷击');
    return parts.slice(0, 3).join(' · ');
  }

  _profSlotHtml(label, iconKey, name, meta, act, empty = false) {
    return `
      <div class="cz-slot-row" data-prof-act="${this._esc(act)}" title="${this._esc(label)}">
        <div class="cz-slot${empty ? ' empty' : ''}">${empty ? '' : this._pxIconHtml(iconKey, '', 'px-icon-lg')}</div>
        <div>
          <div class="cz-slot-name">${this._esc(this._cleanUiText(name))}</div>
          <div class="cz-slot-meta">${this._esc(label)}${meta ? ' · ' + this._esc(meta) : ''}</div>
        </div>
      </div>`;
  }

  _profEquipHtml(g, p, st) {
    const W = EQUIPMENT?.weapons || {};
    const A = EQUIPMENT?.armors || {};
    const R = EQUIPMENT?.relics || {};
    const wDef = st?.weapon || W[p.weapon] || W.wood_sword || null;
    const aDef = st?.armor || A[p.armor] || A.cloth_robe || null;
    const rDef = p.relic ? (R[p.relic] || null) : null;
    const wm = wDef ? this._profSafe(() => this._getWeaponMetrics(wDef.id), null) : null;
    const rows = [];

    rows.push(wDef
      ? this._profSlotHtml('主武器', wDef.id, wDef.name || wDef.id,
        wm ? `${wm.typeLabel} · 伤害 ${wm.dmg} · 秒伤 ${wm.dps}` : `伤害 ${this._profNum(wDef.dmg)}`, 'equip')
      : this._profSlotHtml('主武器', '', '未装备', '', 'equip', true));

    rows.push(aDef
      ? this._profSlotHtml('护甲', aDef.id, aDef.name || aDef.id,
        `防御 ${this._profNum(aDef.def)} · 气血 +${this._profNum(aDef.hpBonus)}`, 'equip')
      : this._profSlotHtml('护甲', '', '未装备', '', 'equip', true));

    rows.push(rDef
      ? this._profSlotHtml('本命法宝', rDef.id, rDef.name || rDef.id, this._profRelicEffectText(rDef), 'equip')
      : this._profSlotHtml('本命法宝', '', '未佩戴', '', 'equip', true));

    const FR = SandboxFusion?.FUSED_RELIC_DEFS || {};
    const fusedIds = (Array.isArray(g.sandboxFusion?.fusedRelics) ? g.sandboxFusion.fusedRelics : []).filter((id) => FR[id]);
    if (fusedIds.length) {
      const best = FR[fusedIds[fusedIds.length - 1]];
      const extra = fusedIds.length > 1 ? ` 等 ${fusedIds.length} 件` : '';
      rows.push(this._profSlotHtml('合炼法宝', best.id, `${best.name}${extra}`, this._profRelicEffectText(best.effects), 'fusion'));
    } else {
      rows.push(this._profSlotHtml('合炼法宝', '', '尚未合炼', '', 'fusion', true));
    }

    return `
      <div class="cz-card">
        <div class="cz-card-title">当前穿戴<span class="cz-card-aside">点击换装</span></div>
        ${rows.join('')}
      </div>`;
  }

  _profToolsHtml(g) {
    const order = ['tool_pick', 'tool_axe', 'tool_hoe'];
    const fallbackNames = { tool_pick: '矿镐', tool_axe: '伐木斧', tool_hoe: '灵锄' };
    const TT = SandboxFusion?.TOOL_TIER_DEFS || {};
    const rows = order.map((id) => {
      const tier = this._profSafe(() => SandboxFusion.getToolTier(g, id), 1) || 1;
      const rune = this._profSafe(() => SandboxFusion.getToolRune(g, id), null);
      const name = this._profSafe(() => SandboxFusion.getToolDisplayName(g, id), fallbackNames[id]) || fallbackNames[id];
      const shape = TT[tier]?.shapeLabel || '';
      return `
        <div class="cz-slot-row" data-prof-act="tools">
          <div class="cz-slot">${this._pxIconHtml(id, '', 'px-icon-lg')}</div>
          <div>
            <div class="cz-slot-name">${this._esc(this._cleanUiText(name))}</div>
            <div class="cz-slot-meta">${this._esc(shape)}${rune ? ' · ' + this._esc(rune.name) : ' · 未铭刻灵纹'}</div>
          </div>
          <span class="cz-v">T${tier}</span>
        </div>`;
    });
    return `
      <div class="cz-card">
        <div class="cz-card-title">灵器工具</div>
        ${rows.join('')}
      </div>`;
  }

  // 与 entities.js 主角灵气回复公式同源（4.2 基础 + 法宝/合炼回灵 + qi_breath + 誓约 + 聚灵大阵 + 义体倍率）
  _profQiRegen(g, p, st, fus) {
    let r = 4.2 + Math.max(Number(st?.relic?.qiRegen) || 0, Number(fus?.qiRegenBonus) || 0);
    if (Array.isArray(p.daoSkills) && p.daoSkills.includes('qi_breath')) r *= 1.4;
    if (Number(st?.oathBuff?.qiRegenMult) > 1) r *= st.oathBuff.qiRegenMult;
    if (Number(p.spiritArrayCultMult) > 1) r *= 1.5;
    const am = Number(st?.anatomyMods?.qiRegenMult);
    if (Number.isFinite(am) && am > 0) r *= am;
    return r;
  }

  _profVitalsHtml(g, p, st, fus) {
    const maxHp = Number(p.maxHp) || Number(st?.maxHp) || 100;
    const maxQi = Number(p.maxQi) || Number(st?.maxQi) || 100;
    const maxHunger = Number(p.maxHunger) || 100;
    const maxSanity = Number(p.maxSanity) || 100;
    const qiRegen = this._profQiRegen(g, p, st, fus);
    const vitals = [
      ['气血', 'hp', p.hp, maxHp, ''],
      ['灵气', 'qi', p.qi, maxQi, `+${this._profNum(qiRegen, 1)}/s`],
      ['饱食', 'food', p.hunger, maxHunger, ''],
      ['道心', 'mind', p.sanity, maxSanity, ''],
    ];
    const html = vitals.map(([label, cls, cur, max, extra]) => {
      const pct = this._profPct(cur, max);
      const risk = pct < 25 ? ' bad' : '';
      const curTxt = Math.max(0, Math.ceil(Number(cur) || 0));
      return `
        <div class="cz-kv-row">
          <span class="cz-k">${label}${extra ? ` <span class="cz-muted">${extra}</span>` : ''}</span>
          <span class="cz-v${risk}">${curTxt} / ${Math.round(max)}</span>
        </div>
        <div class="cz-bar ${cls}"><i style="width:${pct}%"></i></div>`;
    }).join('');
    const curRealm = Math.max(0, Math.floor(Number(p.realm) || 0));
    const evoRows = (LivingWorld.REALM_LEFT_CLICK_EVOLUTIONS || []).filter(e => e.realm > 0 && e.realm <= curRealm + 1).map(e => {
      const unlocked = e.realm <= curRealm;
      return `<div class="cz-kv-row" style="align-items:flex-start;gap:8px;opacity:${unlocked ? '1' : '0.52'};">
        <span class="cz-k" style="color:${unlocked ? '#c8a464' : '#9ca3af'};white-space:nowrap;">${unlocked ? '已觉醒' : '下境预览'} · ${this._esc(e.name)}</span>
        <span class="cz-v" style="font-size:11px;text-align:right;font-weight:400;color:#d1d5db;">${this._esc(e.desc)}</span>
      </div>`;
    }).join('');
    return `
      <div class="cz-card">
        <div class="cz-card-title">生存状态</div>
        <div class="cz-kv">${html}</div>
      </div>
      <div class="cz-card">
        <div class="cz-card-title">左键境界招式觉醒（每破一境叠加一招）</div>
        <div class="cz-kv">${evoRows}</div>
      </div>`;
  }

  // 与 entities.js 修为获取乘区同源（法宝/合炼 cultMult 取大 × 天人合一 × 聚灵阵科技 × 灵脉共鸣国策 × 太极 × 佳节 × 轮回 × 传世名器 × 聚灵大阵）
  _profCultMult(g, p, st, fus) {
    let m = Math.max(Number(st?.relic?.cultMult) || 1, Number(fus?.cultMult) || 1);
    if (Array.isArray(p.daoSkills) && p.daoSkills.includes('unity_heaven')) m *= 1.4;
    if (this._profSafe(() => g.hasTech?.('alchemy_array'), false)) m *= 1.2;
    if (this._profSafe(() => g.hasPolicy?.('dao_resonance'), false)) m *= 1.45;
    if (g.hasWonderTaiji) m *= 1.5;
    const fest = Number(g.festivalBuff?.cultMult) || (g.festivalActive ? 1.5 : 1);
    if (fest > 1) m *= fest;
    if (st?.ngMods?.active && Number(st.ngMods.cultMult) > 0) m *= st.ngMods.cultMult;
    if (Number(st?.mwBonus?.cultMult) > 0) m *= st.mwBonus.cultMult;
    if (Number(p.spiritArrayCultMult) > 1) m *= p.spiritArrayCultMult;
    return m;
  }

  _profStatsHtml(g, p, st, fus, past) {
    const ri = this._profRealmInfo(p);
    const wDmg = Number(st?.dmg) || Number(EQUIPMENT?.weapons?.[p.weapon]?.dmg) || 0;
    const crit = Number(st?.critChance) || 0.08;
    const critMult = Number(st?.critMult) || 1.55;
    const def = Number(st?.def) || 0;
    const speed = Number(st?.speed) || (155 + (Number(ri.realm.speedBonus) || 0));
    const cultMult = this._profCultMult(g, p, st, fus);
    const pickPow = Number(this._profSafe(() => SandboxFusion.getToolPowerMultiplier(g, 'tool_pick'), 1)) || 1;
    const mineMult = pickPow * (1 + (Number(past?.mineBonus) || 0));
    const farmPct = Math.round((((Number(fus?.cropGrowthMult) || 1) - 1) + (Number(past?.farmBonus) || 0)) * 100);
    const fishPct = Math.round((Number(past?.fishBonus) || 0) * 100);
    const row = (k, v, cls = '') => `<div class="cz-kv-row"><span class="cz-k">${k}</span><span class="cz-v${cls ? ' ' + cls : ''}">${v}</span></div>`;
    const rows = [
      row('攻击力', this._profNum(wDmg)),
      row('暴击率 / 暴伤', `${Math.round(crit * 100)}% / ×${this._profNum(critMult, 2)}`),
      row('防御 / 减伤', `${this._profNum(def)} / -${Math.round(def * 0.45)}`),
      row('移动速度', this._profNum(speed), speed > 155 * 1.15 ? 'good' : (speed < 155 * 0.8 ? 'bad' : '')),
      row('修炼倍率', `×${this._profNum(cultMult, 2)}`, cultMult > 1.001 ? 'good' : ''),
      row('采矿效率', `×${this._profNum(mineMult, 2)}`, mineMult > 1.001 ? 'good' : ''),
      row('耕作收获', `${farmPct >= 0 ? '+' : ''}${farmPct}%`, farmPct > 0 ? 'good' : ''),
      row('垂钓加成', `${fishPct >= 0 ? '+' : ''}${fishPct}%`, fishPct > 0 ? 'good' : ''),
    ];
    return `
      <div class="cz-card">
        <div class="cz-card-title">核心属性</div>
        <div class="cz-kv cols2">${rows.join('')}</div>
      </div>`;
  }

  // 与 artisanMachines.js 私有 simSeconds() 及 HUD 状态条同源的仙膳计时基准
  _profSimNow(g) {
    if (Number.isFinite(g?.farm?.ticks)) return g.farm.ticks * 0.5 + (g.farm.accumulator ?? 0);
    return g?.elapsed ?? (((g?.day ?? 1) - 1) * 24 + (g?.timeOfDay ?? 0)) * 4;
  }

  _profBuffsHtml(g, p) {
    const rows = [];
    const row = (k, v, cls = '') => rows.push(`<div class="cz-kv-row"><span class="cz-k">${this._esc(k)}</span><span class="cz-v${cls ? ' ' + cls : ''}">${this._esc(v)}</span></div>`);

    // 仙膳限时增益（倒计时）
    if (Array.isArray(p.pastoralBuffs)) {
      const now = this._profSimNow(g);
      for (const b of p.pastoralBuffs) {
        if (!b || !(Number(b.expiresAt) > now)) continue;
        const dishName = PASTORAL_DISH_BUFFS?.[b.id]?.name || b.name || '仙膳';
        row(`仙膳 · ${this._cleanUiText(dishName)}`, `${Math.max(1, Math.ceil(b.expiresAt - now))}s`);
      }
    }
    if ((Number(p.speedBuffTimer) || 0) > 0) row('灵鹿疾行', `${Math.ceil(p.speedBuffTimer)}s`);
    if ((Number(g.overclockTimer) || 0) > 0) row('天工超频', `${Math.ceil(g.overclockTimer)}s`);
    if ((Number(p.shield) || 0) > 0) row('护体灵盾', `${Math.ceil(p.shield)}`);

    // 环境灵脉共鸣
    const res = this._profSafe(() => SandboxFusion.getActiveTileResonance(g), null);
    if (res?.name) row(this._cleanUiText(res.name), '环境');

    // 殿堂 / 大阵 / 国策 / 佳节被动
    if (Number(p.spiritArrayCultMult) > 1) row('聚灵大阵', `修为 ×${this._profNum(p.spiritArrayCultMult, 2)}`);
    if (g.hasWonderTaiji) row('太极聚灵', '修为 ×1.50');
    if (p.seatedAtPalace) row('宗主宝座', '静修');
    const festActive = this._profSafe(() => (typeof Strategy.getActiveFestival === 'function' ? Strategy.getActiveFestival(g) : null), null) || g.festivalActive;
    if (festActive || g.festivalBuff) row('佳节吉运', '×1.50');
    if (this._profSafe(() => g.hasPolicy?.('martial_dao'), false)) row('国策 · 全民尚武', '攻击 ×1.25');
    if (this._profSafe(() => g.hasPolicy?.('dao_resonance'), false)) row('国策 · 灵脉共鸣', '修为 ×1.45');
    const bundles = this._profSafe(() => SandboxFusion.getCompletedBundleIds(g), []) || [];
    if (Array.isArray(bundles) && bundles.length) row('万象供奉', `${bundles.length} 殿圆满`);

    // 风险态（真实风险才标 bad）
    if (p.sanity != null && Number(p.sanity) < 45) row('心魔淬锋', '暴击 +8%', 'bad');
    if ((Number(p.bleeding) || 0) > 0) row('流血', '持续掉血', 'bad');
    if ((Number(p.infected) || 0) > 0) row('尸毒', '侵蚀中', 'bad');

    return `
      <div class="cz-card">
        <div class="cz-card-title">生效增益</div>
        ${rows.length ? `<div class="cz-kv">${rows.join('')}</div>` : '<div class="cz-empty">当前没有生效的增益</div>'}
      </div>`;
  }

  _profSkillsHtml(p) {
    const learned = Array.isArray(p.daoSkills) ? p.daoSkills : [];
    const defs = Array.isArray(DAO_SKILLS) ? DAO_SKILLS : [];
    const rows = learned
      .map((id) => defs.find((s) => s?.id === id))
      .filter(Boolean)
      .map((s) => `<div class="cz-kv-row"><span class="cz-k">${this._esc(this._cleanUiText(s.name))}</span><span class="cz-v cz-muted">${this._esc(this._cleanUiText(s.branchName || ''))}</span></div>`);
    return `
      <div class="cz-card">
        <div class="cz-card-title">已领悟道技<span class="cz-card-aside">${rows.length} / ${defs.length}</span></div>
        ${rows.length ? `<div class="cz-kv">${rows.join('')}</div>` : '<div class="cz-empty">尚未领悟道技</div>'}
        <button class="cz-btn sm" data-prof-act="dao">查看修为演化树</button>
      </div>`;
  }

  _profAction(act) {
    const g = this.game;
    if (!g) return;
    if (act === 'breakthrough') {
      const ri = this._profRealmInfo(g.player);
      if (!ri.canBreak) return;
      if (typeof g.attemptBreakthrough === 'function') {
        g.attemptBreakthrough();
      } else {
        triggerBreakthrough(g);
        this._profSafe(() => evaluateTutorial(g));
      }
      this.renderModal();
    } else if (act === 'equip') {
      this.openModal('inventory', 'warehouse');
    } else if (act === 'fusion' || act === 'tools') {
      if (this._profSafe(() => g.isUnlocked?.('craft'), false)) this.openModal('craft', 'tools_fusion');
      else this.openModal('inventory', 'warehouse');
    } else if (act === 'dao') {
      this.openModal('tech', 'dao', { bypassLock: true });
    }
  }

  _renderOracleBody(bodyEl, tab) {
    const g = this.game;
    if (tab === 'chat') {
      const chatBox = document.createElement('div');
      chatBox.className = 'oracle-chat-box';
      for (const m of g.oracle.history) {
        const d = document.createElement('div');
        d.className = `oracle-msg ${m.role}`;
        d.textContent = m.text;
        chatBox.appendChild(d);
      }
      bodyEl.appendChild(chatBox);
      chatBox.scrollTop = chatBox.scrollHeight;

      const quickRow = document.createElement('div');
      quickRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;';
      for (const q of ['自动化传送带产线怎么搭？', '血月尸潮和废墟怎么打？', '山海灵兽怎么驯服骑乘？', '怎么快速赚钱征伐诸天？']) {
        const qb = document.createElement('button');
        qb.className = 'btn-mini btn-cyan';
        qb.textContent = q;
        qb.addEventListener('click', async () => {
          qb.disabled = true;
          await g.oracle.ask(g, q);
          if (this.currentModal === 'oracle' && this.currentTab === 'chat') this.renderModal();
        });
        quickRow.appendChild(qb);
      }
      const evBtn = document.createElement('button');
      evBtn.className = 'btn-primary btn-sm';
      evBtn.textContent = '推演随机天道奇遇';
      evBtn.addEventListener('click', async () => {
        evBtn.textContent = '推演中...';
        evBtn.disabled = true;
        const dynEv = await g.oracle.generateDynamicEvent(g);
        if (this.currentModal === 'oracle') this.closeModal();
        triggerStorytellerEvent(g, dynEv);
      });
      quickRow.appendChild(evBtn);
      bodyEl.appendChild(quickRow);

      const formRow = document.createElement('div');
      formRow.style.cssText = 'display:flex;gap:8px;';
      const input = document.createElement('input');
      input.className = 'form-input';
      input.style.flex = '1';
      input.placeholder = '向天道灵智或本地GPT提问（支持自由剧情对话与战略参谋）...';
      const sendBtn = document.createElement('button');
      sendBtn.className = 'btn-primary';
      sendBtn.textContent = '发送推演';
      const doSend = async () => {
        const txt = input.value.trim();
        if (!txt) return;
        input.value = '';
        sendBtn.disabled = true;
        sendBtn.textContent = '思考中...';
        await g.oracle.ask(g, txt);
        if (this.currentModal === 'oracle' && this.currentTab === 'chat') this.renderModal();
      };
      sendBtn.addEventListener('click', doSend);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSend(); });
      formRow.append(input, sendBtn);
      bodyEl.appendChild(formRow);
    } else if (tab === 'keybinds') {
      const defs = this._getKeybindDefs();
      const groups = [];
      const groupMap = new Map();
      for (const def of defs) {
        if (!groupMap.has(def.group)) {
          const arr = [];
          groupMap.set(def.group, arr);
          groups.push([def.group, arr]);
        }
        groupMap.get(def.group).push(def);
      }
      const groupsHtml = groups.map(([grpTitle, items]) => `
        <div class="keybind-group-title">${this._esc(grpTitle)}</div>
        <div class="keybind-grid">
          ${items.map(def => {
            const isCap = this._capturingKeybindAction === def.id;
            const lbl = this._getKeybindLabel(def.id, this._formatKeyCodeFallback(def.defaultCode));
            return `
              <div class="keybind-row">
                <span class="keybind-label">${this._esc(def.label)}</span>
                <button type="button" class="keybind-btn ${isCap ? 'is-capturing' : ''}" data-kb-action="${this._esc(def.id)}">
                  ${isCap ? '请按键... (Esc取消)' : this._esc(lbl)}
                </button>
              </div>
            `;
          }).join('')}
        </div>
      `).join('');
      bodyEl.innerHTML = `
        <div class="panel-box keybind-panel">
          <div class="keybind-head-bar">
            <div>
              <h3 style="margin-bottom:2px;">键盘键位自定义</h3>
              <p style="font-size:11.5px;color:var(--text-muted);margin:0;">
                点击键位按钮后按下新键即可生效；若与其他键位冲突将自动互换。
              </p>
            </div>
            <button type="button" id="btnResetAllKeybinds" class="btn-secondary btn-sm">恢复默认键位</button>
          </div>
          ${groupsHtml}
        </div>
      `;
      bodyEl.querySelectorAll('.keybind-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const act = btn.dataset.kbAction;
          if (!act) return;
          this._capturingKeybindAction = (this._capturingKeybindAction === act) ? null : act;
          g.audio?.play?.('click');
          this.renderModal();
        });
      });
      bodyEl.querySelector('#btnResetAllKeybinds')?.addEventListener('click', () => {
        this._capturingKeybindAction = null;
        if (typeof g.resetKeybindsToDefault === 'function') g.resetKeybindsToDefault();
        else if (typeof g.resetKeybinds === 'function') g.resetKeybinds();
        this.refreshKeybindDisplays();
        g.audio?.play?.('click');
        g.toast?.('已恢复默认键位设置', 'good');
        this.renderModal();
      });
    } else {
      const cfg = g.oracle.config;
      const perf = typeof g.getPerfStats === 'function'
        ? g.getPerfStats()
        : { fps: 60, renderMs: 0, gpuEnabled: g.a11y?.gpuEnabled !== false, gpuActive: false, backend: 'Canvas2D' };
      const gpuStatusText = !perf.gpuEnabled
        ? '已关闭 · Canvas2D'
        : (perf.gpuActive ? 'WebGL2 已启用' : 'Canvas2D 自动回退');
      bodyEl.innerHTML = `
        <div class="panel-box" style="margin-bottom:12px;">
          <h3>本地 GPT / Ollama / LM Studio 接口设置</h3>
          <p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">
            一键选择常用 AI 预设，或手动填入任意 OpenAI 兼容接口（未启动时自动使用内置离线天道引擎，绝不卡顿）。
          </p>
          <div class="ai-preset-row">
            <button type="button" class="ai-preset-btn" data-preset="codex" title="使用本机 ChatGPT Pro Codex CLI 免 Key 直连（需先运行 setup_chatgpt_codex.ps1 登录一次）">ChatGPT Pro (本机 Codex CLI)</button>
            <button type="button" class="ai-preset-btn" data-preset="openai" title="OpenAI / ChatGPT 官方 API（填入 API Key 即可）">OpenAI / ChatGPT API</button>
            <button type="button" class="ai-preset-btn" data-preset="ollama" title="本地 Ollama 默认端口 11434">Ollama 本地</button>
            <button type="button" class="ai-preset-btn" data-preset="lmstudio" title="本地 LM Studio 默认端口 1234">LM Studio 本地</button>
          </div>
          <div id="aiPresetNote" style="font-size:11px;color:#e6bc66;margin-bottom:8px;min-height:14px;">
            ${cfg.endpoint === 'codex://cli' ? '提示：使用 ChatGPT Pro (本机 Codex CLI) 需先运行根目录 setup_chatgpt_codex.ps1 登录一次。' : ''}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span>接口地址 (Endpoint)</span>
              <input id="cfgLlmUrl" class="form-input" value="${this._esc(cfg.endpoint)}" />
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span>模型名称 (Model)</span>
              <input id="cfgLlmModel" class="form-input" value="${this._esc(cfg.model)}" />
            </label>
            <label style="display:flex;flex-direction:column;gap:4px;">
              <span>API Key（本地模型可留空）</span>
              <input id="cfgLlmKey" class="form-input" value="${this._esc(cfg.apiKey)}" />
            </label>
            <label style="display:flex;align-items:center;gap:8px;padding-top:18px;">
              <input id="cfgLlmEnable" type="checkbox" ${cfg.enabled ? 'checked' : ''} />
              <span>启用本地 GPT 实时叙事与门人对话</span>
            </label>
          </div>
          <div style="margin-top:11px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
            <button id="btnSaveLlm" class="btn-primary btn-sm">保存设置</button>
            <button id="btnTestLlm" class="btn-secondary btn-sm">测试连接</button>
            <span id="llmTestResult" class="llm-test-status ${this.llmTestState ? (this.llmTestState.ok ? 'ok' : 'err') : ''}">
              ${this.llmTestState ? this._esc(this.llmTestState.text) : '未测试（离线时自动使用内置天道引擎）'}
            </span>
          </div>
        </div>
        <div class="panel-box" style="margin-bottom:12px;">
          <h3>无障碍、性能与操控偏好</h3>
          <div class="a11y-grid">
            <label class="a11y-toggle-row" style="justify-content:space-between;">
              <span style="display:inline-flex;align-items:center;gap:8px;">
                <input id="cfgPerfGpu" type="checkbox" ${g.a11y?.gpuEnabled !== false ? 'checked' : ''} />
                <span>GPU 硬件加速（WebGL2 满帧引擎）</span>
              </span>
              <span id="gpuBackendBadge" class="badge-tag mono" style="font-size:10.5px;">${this._esc(gpuStatusText)}</span>
            </label>
            <label class="a11y-toggle-row">
              <input id="cfgPerfFps" type="checkbox" ${g.a11y?.showFps ? 'checked' : ''} />
              <span>显示极简 FPS 与渲染耗时微标（默认隐藏）</span>
            </label>
            <label class="a11y-toggle-row">
              <input id="cfgA11yFlash" type="checkbox" ${g.a11y?.reducedFlash ? 'checked' : ''} />
              <span>减弱闪光与高频脉冲动效</span>
            </label>
            <label class="a11y-toggle-row">
              <input id="cfgA11yShake" type="checkbox" ${g.a11y?.noScreenShake ? 'checked' : ''} />
              <span>关闭战斗与受击屏幕震动</span>
            </label>
            <label class="a11y-toggle-row">
              <input id="cfgA11yLowFx" type="checkbox" ${g.a11y?.lowFx ? 'checked' : ''} />
              <span>低特效极速流畅模式（精简环境粒子）</span>
            </label>
            <label class="a11y-toggle-row">
              <input id="cfgUiFullMenus" type="checkbox" ${this._uiFullMode ? 'checked' : ''} />
              <span>始终展开全部菜单与高阶页签（关闭渐进式精简界面）</span>
            </label>
            <div class="a11y-toggle-row" style="justify-content:space-between;cursor:default;">
              <span>界面字体缩放</span>
              <div class="a11y-scale-group">
                <button type="button" class="a11y-scale-btn ${(g.a11y?.fontScale || 100) === 100 ? 'active' : ''}" data-scale="100">100%</button>
                <button type="button" class="a11y-scale-btn ${g.a11y?.fontScale === 110 ? 'active' : ''}" data-scale="110">110%</button>
                <button type="button" class="a11y-scale-btn ${g.a11y?.fontScale === 120 ? 'active' : ''}" data-scale="120">120%</button>
              </div>
            </div>
          </div>
          <div style="margin-top:8px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--text-muted);">
            <span>手柄状态：${g._gpState?.connected ? `<b style="color:var(--neon-cyan)">已连接 (${this._esc(g._gpState.name.slice(0, 32))})</b>` : '未检测到手柄（接入后自动启用左摇杆移动 + ABXY 操控）'}</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" id="btnOpenKeybindsFromSet" class="btn-secondary btn-sm">键位设置</button>
              <button type="button" id="btnOpenHotkeysFromSet" class="btn-secondary btn-sm">快捷键速查 [?]</button>
            </div>
          </div>
        </div>
        <div class="panel-box">
          <h3>宗门存档、万象录与模式切换</h3>
          <p style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px;">
            系统每 2 个游戏日会自动存档一次，也可随时手动保存、查阅《万象录》或切换至自由沙盒模式。
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <button id="btnOpenSaveCenterFromSet" class="btn-primary btn-sm" style="border-color:var(--gold);">打开 6 槽位存读档中心</button>
            <button id="btnOpenFeedback" class="btn-primary btn-sm" style="background:linear-gradient(180deg,#25705f,#16463b);border-color:var(--neon-cyan);color:#e6fff9;">给开发者提意见 / 反馈BUG</button>
            <button id="btnSaveSlot1" class="btn-secondary btn-sm">快速保存</button>
            <button id="btnLoadSlot1" class="btn-secondary btn-sm">↺ 快速读取</button>
            <button id="btnExportSave" class="btn-secondary btn-sm" title="下载 JSON 存档文件以便备份或发送给开发者">导出存档 JSON</button>
            <button id="btnImportSave" class="btn-secondary btn-sm" title="导入本地 JSON 存档文件">导入存档 JSON</button>
            <input id="inputImportSaveFile" type="file" accept=".json,application/json" style="display:none;" />
            <button id="btnOpenCodexFromSet" class="btn-secondary btn-sm">查阅《万象录》[H]</button>
            <button id="btnReplayPrologueFromSet" class="btn-secondary btn-sm">重温开场序章</button>
            ${!g.tutorialDone ? '<button id="btnSkipFromSet" class="btn-primary btn-sm">解锁自由沙盒模式</button>' : ''}
            <button id="btnTriggerBlood" class="btn-danger btn-sm">召唤血月尸潮试炼</button>
          </div>
          <div style="margin-top:10px;display:flex;justify-content:flex-end;">
            <span id="btnVersionDev" style="font-size:10.5px;color:var(--text-muted);opacity:0.65;cursor:pointer;" title="灵枢纪元内核版本">灵枢纪元 v3.3 · WebGL2 万象内核</span>
          </div>
        </div>
      `;
      const syncLlmCfg = () => {
        g.oracle.saveConfig({
          endpoint: bodyEl.querySelector('#cfgLlmUrl').value.trim(),
          model: bodyEl.querySelector('#cfgLlmModel').value.trim(),
          apiKey: bodyEl.querySelector('#cfgLlmKey').value.trim(),
          enabled: bodyEl.querySelector('#cfgLlmEnable').checked,
        });
      };
      const aiPresets = {
        codex: {
          endpoint: 'codex://cli', model: 'auto', enabled: true,
          note: '提示：已切换 ChatGPT Pro (本机 Codex CLI)，需先运行 setup_chatgpt_codex.ps1 登录一次，无需填写 API Key！',
        },
        openai: {
          endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', enabled: true,
          note: '提示：已切换 OpenAI / ChatGPT API，请填入你的 API Key 后点击「测试连接」。',
        },
        ollama: {
          endpoint: 'http://127.0.0.1:11434/v1/chat/completions', model: 'qwen2.5:7b', enabled: true,
          note: '提示：已切换 Ollama 本地服务（默认模型 qwen2.5:7b，可按本机已拉取模型名修改）。',
        },
        lmstudio: {
          endpoint: 'http://127.0.0.1:1234/v1/chat/completions', model: 'local-model', enabled: true,
          note: '提示：已切换 LM Studio 本地接口（1234 端口），启动 Local Server 即可连接。',
        },
      };
      bodyEl.querySelectorAll('.ai-preset-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const p = aiPresets[btn.dataset.preset];
          if (!p) return;
          bodyEl.querySelector('#cfgLlmUrl').value = p.endpoint;
          bodyEl.querySelector('#cfgLlmModel').value = p.model;
          bodyEl.querySelector('#cfgLlmEnable').checked = p.enabled;
          const noteEl = bodyEl.querySelector('#aiPresetNote');
          if (noteEl) noteEl.textContent = p.note;
          syncLlmCfg();
          g.audio.play('click');
          g.toast(`已应用 AI 预设：${btn.textContent}`, 'good');
        });
      });
      bodyEl.querySelector('#btnSaveLlm')?.addEventListener('click', () => {
        syncLlmCfg();
        g.audio.play('click');
        g.toast('本地 GPT 接口配置已保存！', 'good');
      });
      const testBtn = bodyEl.querySelector('#btnTestLlm');
      const statusEl = bodyEl.querySelector('#llmTestResult');
      testBtn?.addEventListener('click', async () => {
        syncLlmCfg();
        testBtn.disabled = true;
        testBtn.textContent = '测试中...';
        statusEl.className = 'llm-test-status';
        statusEl.textContent = '正在探测本地模型接口...';
        let ok = false, msg = '';
        const t0 = performance.now();
        try {
          if (typeof g.oracle?.testConnection === 'function') {
            const res = await g.oracle.testConnection({
              endpoint: g.oracle.config.endpoint,
              model: g.oracle.config.model,
              apiKey: g.oracle.config.apiKey,
            });
            const ms = Math.round(res?.latencyMs ?? (performance.now() - t0));
            ok = !!res?.ok;
            msg = res?.message || (ok ? `连接成功 (${ms}ms)` : `连接失败 (${ms}ms)`);
          }
        } catch (err) {
          msg = `请求失败：${err?.message || '网络不可达'}`;
        }
        this.llmTestState = { ok, text: msg };
        if (this.currentModal === 'oracle' && this.currentTab === 'settings') {
          statusEl.className = `llm-test-status ${ok ? 'ok' : 'err'}`;
          statusEl.textContent = msg;
          testBtn.disabled = false;
          testBtn.textContent = '测试连接';
        }
        g.toast(ok ? '本地 GPT 接口连通成功！' : '本地模型未响应，离线天道引擎已兜底就绪', ok ? 'good' : 'warn');
      });
      bodyEl.querySelector('#cfgPerfGpu')?.addEventListener('change', async (e) => {
        const want = !!e.target.checked;
        const active = await g.setGpuEnabled?.(want);
        const badge = bodyEl.querySelector('#gpuBackendBadge');
        if (badge) {
          badge.textContent = !want ? '已关闭 · Canvas2D' : (active ? 'WebGL2 已启用' : 'Canvas2D 自动回退');
        }
        g.toast(
          !want ? '已切换至 Canvas2D 区块渲染模式' : (active ? '已启用 WebGL2 GPU 硬件加速' : '当前环境无 WebGL2，已自动保持 Canvas2D 高速回退'),
          'good'
        );
      });
      bodyEl.querySelector('#cfgPerfFps')?.addEventListener('change', (e) => {
        const show = !!e.target.checked;
        g.setShowFps?.(show);
        g.toast(show ? '已开启左下角极简帧率微标' : '已隐藏帧率微标', 'good');
      });
      bodyEl.querySelector('#cfgA11yFlash')?.addEventListener('change', (e) => {
        g.setA11yOption('reducedFlash', e.target.checked);
        g.toast(e.target.checked ? '已开启「减弱闪光」模式' : '已恢复标准光影动效', 'good');
      });
      bodyEl.querySelector('#cfgA11yShake')?.addEventListener('change', (e) => {
        g.setA11yOption('noScreenShake', e.target.checked);
        g.toast(e.target.checked ? '已关闭屏幕震动' : '已开启屏幕震动反馈', 'good');
      });
      bodyEl.querySelector('#cfgA11yLowFx')?.addEventListener('change', (e) => {
        g.setA11yOption('lowFx', e.target.checked);
        g.toast(e.target.checked ? '已开启低特效极速流畅模式' : '已恢复全效环境粒子', 'good');
      });
      bodyEl.querySelector('#cfgUiFullMenus')?.addEventListener('change', (e) => {
        this.setUiFullMode(e.target.checked, { toast: true });
      });
      bodyEl.querySelectorAll('.a11y-scale-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const sc = Number(btn.dataset.scale || 100);
          g.setA11yOption('fontScale', sc);
          g.audio.play('click');
          this.renderModal();
        });
      });
      bodyEl.querySelector('#btnOpenKeybindsFromSet')?.addEventListener('click', () => {
        g.audio?.play?.('click');
        this.openModal('oracle', 'keybinds', { bypassLock: true });
      });
      bodyEl.querySelector('#btnOpenHotkeysFromSet')?.addEventListener('click', () => {
        this.closeModal();
        this.toggleHotkeyOverlay(true);
      });
      bodyEl.querySelector('#btnOpenFeedback')?.addEventListener('click', () => {
        if (typeof window.openFeedbackModal === 'function') {
          this.closeModal();
          window.openFeedbackModal();
        } else {
          g.toast('反馈模块加载中，请稍候片刻重试！', 'warn');
        }
      });
      bodyEl.querySelector('#btnOpenSaveCenterFromSet')?.addEventListener('click', () => {
        g.audio?.play?.('click');
        this.openModal('saves', null, { bypassLock: true });
      });
      bodyEl.querySelector('#btnSaveSlot1')?.addEventListener('click', () => g.quickSaveF5());
      bodyEl.querySelector('#btnLoadSlot1')?.addEventListener('click', () => this.openQuickLoadConfirm());
      bodyEl.querySelector('#btnExportSave')?.addEventListener('click', () => g.exportSaveJson());
      const fileInp = bodyEl.querySelector('#inputImportSaveFile');
      bodyEl.querySelector('#btnImportSave')?.addEventListener('click', () => fileInp?.click());
      fileInp?.addEventListener('change', (ev) => {
        const f = ev.target.files?.[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => {
          this.closeModal();
          g.importSaveJson(String(reader.result || ''));
        };
        reader.readAsText(f);
      });
      bodyEl.querySelector('#btnOpenCodexFromSet')?.addEventListener('click', () => this.openModal('codex'));
      bodyEl.querySelector('#btnReplayPrologueFromSet')?.addEventListener('click', () => {
        this.closeModal();
        openPrologueReplay(g, null);
      });
      bodyEl.querySelector('#btnSkipFromSet')?.addEventListener('click', () => { this.closeModal(); g.skipTutorial(); });
      bodyEl.querySelector('#btnTriggerBlood')?.addEventListener('click', () => {
        this.closeModal();
        g.bloodMoonWarning = 5;
        g.toast('血月将在 5 秒后降临！', 'warn');
      });
      bodyEl.querySelector('#btnVersionDev')?.addEventListener('click', () => {
        if (typeof window.openDevConsole === 'function') window.openDevConsole();
      });
    }
  }

  // ===== v2.9.1 可视化 6 槽位「宗门存读档中心」、[Esc] 系统菜单与 [F8] 快速读档确认 =====
  async openQuickLoadConfirm() {
    const g = this.game;
    if (!g.running) return;
    const slot = (typeof g.activeSaveSlot === 'string' && g.activeSaveSlot) ? g.activeSaveSlot : 'autosave';
    this._quickLoadSlot = slot;
    const slots = typeof g.listSaveSlots === 'function' ? await g.listSaveSlots() : [];
    const target = slots.find(s => s.slot === slot) || slots.find(s => s.slot === 'autosave');
    if (!target || !target.exists) {
      g.toast(`【${g.getSaveSlotLabel?.(slot) || slot}】暂无存档，请先按 F5 保存或打开存读档中心！`, 'warn');
      return;
    }
    this._quickLoadSlot = target.slot;
    this._quickLoadTargetMeta = target;
    g.audio?.play?.('click');
    this.openModal('quickload', null, { bypassLock: true });
  }

  _renderQuickLoadConfirmBody(bodyEl) {
    const g = this.game;
    const slot = this._quickLoadSlot || g.activeSaveSlot || 'autosave';
    const meta = this._quickLoadTargetMeta;
    const seasonNames = ['春', '夏', '秋', '冬'];
    const box = document.createElement('div');
    box.className = 'quickload-confirm-box';
    const realmName = meta ? (REALMS[meta.realm]?.name || `第${meta.realm + 1}境`) : '';
    const dateLine = meta
      ? `第 ${this._safeInt(meta.year, 1)} 年 · ${seasonNames[meta.seasonIdx] || '春'} 第 ${this._safeInt(meta.day, 1)} 日`
      : '';
    box.innerHTML = `
      <div style="font-size:15px;font-weight:700;color:var(--gold);">↺ 确认读取【${this._esc(g.getSaveSlotLabel?.(slot) || slot)}】？</div>
      ${meta ? `
        <div class="save-slot-card active-slot" style="margin:2px 0;">
          <div class="save-slot-sect">
            <span>${this._esc(meta.sectName)}</span>
            <span class="save-slot-realm">${this._esc(realmName)}</span>
          </div>
          <div class="save-slot-stats">
            <span>${this._esc(dateLine)}</span>
            <span>${this._safeInt(meta.credits, 0)} 灵币</span>
            <span>${this._safeInt(meta.disciples, 0)} 门人</span>
          </div>
          ${meta.savedAtText ? `<div class="save-slot-time">保存于 ${this._esc(meta.savedAtText)}</div>` : ''}
        </div>
      ` : ''}
      <div style="font-size:12px;color:#fcd34d;line-height:1.5;">
        读取后将替换当前正在进行的宗门进度，未保存的改动将丢失。如需挑选其他槽位，可进入 6 槽位存读档中心。
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
        <button type="button" id="btnCancelQuickLoad" class="btn-secondary btn-sm">取消 [Esc]</button>
        <button type="button" id="btnSwitchSaveCenterFromQL" class="btn-secondary btn-sm">打开 6 槽位存读档中心</button>
        <button type="button" id="btnConfirmQuickLoad" class="btn-primary btn-sm">↺ 确认快速读档</button>
      </div>
    `;
    box.querySelector('#btnCancelQuickLoad')?.addEventListener('click', () => this.closeModal());
    box.querySelector('#btnSwitchSaveCenterFromQL')?.addEventListener('click', () => {
      this.openModal('saves', null, { bypassLock: true });
    });
    box.querySelector('#btnConfirmQuickLoad')?.addEventListener('click', async () => {
      this.closeModal();
      await g.loadGame(slot);
    });
    bodyEl.appendChild(box);
  }

  _renderPauseBody(bodyEl) {
    const g = this.game;
    const shell = document.createElement('div');
    shell.className = 'pause-menu-shell';
    const curSlotLbl = g.getSaveSlotLabel?.(g.activeSaveSlot || 'autosave') || '自动存档';

    const hero = document.createElement('button');
    hero.type = 'button';
    hero.id = 'btnPauseOpenSaveCenter';
    hero.className = 'pause-save-hero';
    hero.innerHTML = `
      <div>
        <div style="font-size:16px;font-weight:700;color:#fde68a;">宗门存读档中心（6 槽位管理）</div>
        <div style="font-size:11.5px;color:#e6d6bc;margin-top:3px;">当前活跃槽位：${this._esc(curSlotLbl)} · 支持保存 / 读取 / 删除 / 导入导出 JSON</div>
      </div>
      <span style="font-size:18px;color:var(--gold);"></span>
    `;
    hero.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.openModal('saves', null, { bypassLock: true });
    });
    shell.appendChild(hero);

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.id = 'btnPauseResume';
    resumeBtn.className = 'btn-primary pause-menu-btn';
    resumeBtn.textContent = '继续宗门修行 [Esc]';
    resumeBtn.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.closeModal();
    });
    shell.appendChild(resumeBtn);

    const grid = document.createElement('div');
    grid.className = 'pause-menu-grid';
    const actions = [
      ['btnPauseQuickSave', '快速存档 [F5]', 'btn-secondary pause-menu-btn', async () => { await g.quickSaveF5(); this.renderModal(); }],
      ['btnPauseQuickLoad', '↺ 快速读档 [F8]', 'btn-secondary pause-menu-btn', () => this.openQuickLoadConfirm()],
      ['btnPauseSettings', '系统设置与本地GPT', 'btn-secondary pause-menu-btn', () => this.openModal('oracle', 'settings', { bypassLock: true })],
      ['btnPauseKeybinds', '自定义键位设置', 'btn-secondary pause-menu-btn', () => this.openModal('oracle', 'keybinds', { bypassLock: true })],
      ['btnPauseHotkeys', '快捷键与手柄速查 [?]', 'btn-secondary pause-menu-btn', () => { this.closeModal(); this.toggleHotkeyOverlay(true); }],
      ['btnPauseCodex', '万象录玩法图鉴 [H]', 'btn-secondary pause-menu-btn', () => this.openModal('codex', null, { bypassLock: true })],
      ['btnPauseFeedback', '意见反馈 / 报错', 'btn-secondary pause-menu-btn', () => {
        if (typeof window.openFeedbackModal === 'function') { this.closeModal(); window.openFeedbackModal(); }
        else g.toast('反馈模块加载中，请稍候片刻！', 'warn');
      }],
    ];
    for (const [id, label, cls, fn] of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.className = cls;
      b.textContent = label;
      b.addEventListener('click', fn);
      grid.appendChild(b);
    }
    shell.appendChild(grid);

    if (this._pauseConfirmTitle) {
      const conf = document.createElement('div');
      conf.className = 'save-slot-confirm load-warn';
      conf.innerHTML = `
        <span>确认返回标题画面？建议先按 <b>F5</b> 保存当前宗门进度。</span>
        <div style="display:flex;gap:6px;">
          <button type="button" id="btnPauseCancelTitle" class="btn-secondary btn-sm">留在此局</button>
          <button type="button" id="btnPauseConfirmTitle" class="btn-danger btn-sm">确认返回标题</button>
        </div>
      `;
      conf.querySelector('#btnPauseCancelTitle')?.addEventListener('click', () => {
        this._pauseConfirmTitle = false;
        this.renderModal();
      });
      conf.querySelector('#btnPauseConfirmTitle')?.addEventListener('click', () => {
        this._pauseConfirmTitle = false;
        g.returnToTitleScreen();
      });
      shell.appendChild(conf);
    } else {
      const titleBtn = document.createElement('button');
      titleBtn.type = 'button';
      titleBtn.id = 'btnPauseReturnTitle';
      titleBtn.className = 'btn-danger pause-menu-btn';
      titleBtn.textContent = '返回标题画面';
      titleBtn.addEventListener('click', () => {
        this._pauseConfirmTitle = true;
        g.audio?.play?.('click');
        this.renderModal();
      });
      shell.appendChild(titleBtn);
    }

    bodyEl.appendChild(shell);
  }

  _renderSaveCenterBody(bodyEl) {
    return renderGraphicalSaveCenter(this, bodyEl);
  }

  _renderSaveCenterBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const renderSeq = ++this._saveCenterRenderSeq;
    const loadingDiv = document.createElement('div');
    loadingDiv.style.cssText = 'padding:18px;text-align:center;color:var(--text-muted);font-size:12.5px;';
    loadingDiv.textContent = '正在读取 6 个宗门存档槽位...';
    bodyEl.appendChild(loadingDiv);

    const seasonNames = ['春', '夏', '秋', '冬'];
    const sourceLabels = {
      steam: ['云存档', 'synced'],
      synced: ['本地+服务端', 'synced'],
      server: ['服务端存档', 'synced'],
      local: ['本地浏览器', ''],
      backup: ['备份恢复', ''],
    };

    const drawSlots = (slots) => {
      if (this.currentModal !== 'saves' || this._saveCenterRenderSeq !== renderSeq) return;
      bodyEl.innerHTML = '';

      const header = document.createElement('div');
      header.className = 'save-center-header';
      const storageHtml = g._isStaticHost
        ? '<span class="save-storage-badge static-host">静态网页模式 · 存档保存至本地浏览器（建议导出 JSON 备份）</span>'
        : (window.lingshuDesktop?.isDesktop
          ? '<span class="save-storage-badge">桌面端本地 + 浏览器双备份</span>'
          : '<span class="save-storage-badge">服务端磁盘 + 本地浏览器双备份</span>');
      const curMetaText = g.running
        ? `当前宗门：<b style="color:var(--gold)">${this._esc(g.sectName)}</b> · 第 ${this._safeInt(g.year, 1)} 年 ${seasonNames[g.seasonIdx] || '春'} 第 ${this._safeInt(g.day, 1)} 日`
        : '标题界面读取模式 · 可直接读取已有存档或导入 JSON 至指定槽位';
      header.innerHTML = `
        <div class="save-center-meta-line">
          <span>${curMetaText}</span>
          ${storageHtml}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          ${g.running ? '<button type="button" id="btnSaveCenterQuickF5" class="btn-primary btn-sm">快速保存 [F5]</button>' : ''}
          <button type="button" id="btnSaveCenterRefresh" class="btn-secondary btn-sm">刷新</button>
        </div>
      `;
      header.querySelector('#btnSaveCenterQuickF5')?.addEventListener('click', async () => {
        await g.quickSaveF5();
        this._saveCenterConfirm = null;
        this._renderSaveCenterBody(bodyEl);
      });
      header.querySelector('#btnSaveCenterRefresh')?.addEventListener('click', () => {
        g.audio?.play?.('click');
        this._saveCenterConfirm = null;
        this._renderSaveCenterBody(bodyEl);
      });
      bodyEl.appendChild(header);

      const grid = document.createElement('div');
      grid.className = 'save-center-grid';

      for (const s of slots) {
        const isCurrentActive = g.running && g.activeSaveSlot === s.slot;
        const card = document.createElement('div');
        card.className = `save-slot-card ${s.exists ? '' : 'empty-slot'} ${isCurrentActive ? 'active-slot' : ''}`;
        card.dataset.slot = s.slot;

        const [srcText, srcCls] = sourceLabels[s.source] || ['本地浏览器', ''];
        const slotIcon = '';

        let bodyHtml = '';
        if (s.exists) {
          const realmName = REALMS[s.realm]?.name || `第${s.realm + 1}境`;
          const dateText = `第 ${this._safeInt(s.year, 1)} 年 · ${seasonNames[s.seasonIdx] || '春'} 第 ${this._safeInt(s.day, 1)} 日`;
          bodyHtml = `
            <div class="save-slot-sect">
              <span>${this._esc(s.sectName)}</span>
              <span class="save-slot-realm">${this._esc(realmName)}</span>
            </div>
            <div class="save-slot-stats">
              <span>${this._esc(dateText)}</span>
              <span>${this._safeInt(s.credits, 0)} 灵币</span>
              <span>${this._safeInt(s.disciples, 0)} 门人</span>
            </div>
            <div class="save-slot-time">${s.savedAtText ? `保存时间：${this._esc(s.savedAtText)}` : '本地记录存档'}</div>
          `;
        } else {
          bodyHtml = `<div class="save-slot-empty-msg">空存档槽位 · ${g.running ? '点击「保存」记录当前宗门进度，或点击「导入」载入 JSON 文件' : '点击「导入」将 JSON 存档放入本槽位'}</div>`;
        }

        card.innerHTML = `
          <div class="save-slot-top">
            <span class="save-slot-title">${slotIcon} ${this._esc(s.label)}</span>
            <div class="save-slot-badges">
              ${isCurrentActive ? '<span class="save-src-pill active">当前槽位</span>' : ''}
              ${s.exists ? `<span class="save-src-pill ${srcCls}">${srcText}</span>` : '<span class="save-src-pill">空槽</span>'}
              ${s.hasConflict ? '<span class="save-src-pill conflict" title="存在同时间戳分歧备份 (lingshu_save_conflict_' + this._esc(s.slot) + ')">含冲突备份</span>' : ''}
            </div>
          </div>
          ${bodyHtml}
        `;

        const isPendingConfirm = this._saveCenterConfirm && this._saveCenterConfirm.slot === s.slot;
        if (isPendingConfirm) {
          const act = this._saveCenterConfirm.action;
          const conf = document.createElement('div');
          conf.className = `save-slot-confirm ${act === 'load' ? 'load-warn' : ''}`;
          const msgMap = {
            save: `覆盖【${s.label}】的已有存档（${s.sectName || ''}）？`,
            load: `↺ 读取【${s.label}】将替换当前未保存进度，确认读取？`,
            delete: `彻底删除【${s.label}】（含备份与服务端副本）？不可撤销！`,
          };
          conf.innerHTML = `
            <span>${this._esc(msgMap[act] || '确认执行操作？')}</span>
            <div style="display:flex;gap:5px;">
              <button type="button" class="btn-secondary btn-sm" data-confirm-cancel>取消</button>
              <button type="button" class="${act === 'delete' ? 'btn-danger' : 'btn-primary'} btn-sm" data-confirm-ok>确认</button>
            </div>
          `;
          conf.querySelector('[data-confirm-cancel]')?.addEventListener('click', () => {
            this._saveCenterConfirm = null;
            drawSlots(slots);
          });
          conf.querySelector('[data-confirm-ok]')?.addEventListener('click', async (ev) => {
            const okBtn = ev.currentTarget;
            if (okBtn) {
              okBtn.disabled = true;
              okBtn.textContent = act === 'save' ? '保存中...' : act === 'delete' ? '删除中...' : '读取中...';
            }
            this._saveCenterConfirm = null;
            if (act === 'save') {
              await g.saveGame(s.slot, { auto: false });
              this._renderSaveCenterBody(bodyEl);
            } else if (act === 'load') {
              this.closeModal();
              await g.loadGame(s.slot);
            } else if (act === 'delete') {
              await g.deleteSaveSlot(s.slot);
              this._renderSaveCenterBody(bodyEl);
            }
          });
          card.appendChild(conf);
        }

        const actRow = document.createElement('div');
        actRow.className = 'save-slot-actions';

        if (g.running) {
          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'btn-primary btn-sm';
          saveBtn.dataset.saveAction = 'save';
          saveBtn.textContent = s.exists ? '覆盖保存' : '保存至此槽';
          saveBtn.addEventListener('click', async () => {
            if (s.exists) {
              this._saveCenterConfirm = { slot: s.slot, action: 'save' };
              g.audio?.play?.('click');
              drawSlots(slots);
            } else {
              saveBtn.disabled = true;
              saveBtn.textContent = '保存中...';
              await g.saveGame(s.slot, { auto: false });
              this._renderSaveCenterBody(bodyEl);
            }
          });
          actRow.appendChild(saveBtn);
        }

        if (s.exists) {
          const loadBtn = document.createElement('button');
          loadBtn.type = 'button';
          loadBtn.className = g.running ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
          loadBtn.dataset.saveAction = 'load';
          loadBtn.textContent = '读取';
          loadBtn.addEventListener('click', async () => {
            if (g.running) {
              this._saveCenterConfirm = { slot: s.slot, action: 'load' };
              g.audio?.play?.('click');
              drawSlots(slots);
            } else {
              this.closeModal();
              await g.loadGame(s.slot);
            }
          });
          actRow.appendChild(loadBtn);

          const expBtn = document.createElement('button');
          expBtn.type = 'button';
          expBtn.className = 'btn-secondary btn-sm';
          expBtn.dataset.saveAction = 'export';
          expBtn.textContent = '导出';
          expBtn.title = '导出该槽位为 JSON 备份文件';
          expBtn.addEventListener('click', () => g.exportSaveSlotJson(s.slot));
          actRow.appendChild(expBtn);
        }

        const fileInp = document.createElement('input');
        fileInp.type = 'file';
        fileInp.accept = '.json,application/json';
        fileInp.style.display = 'none';
        fileInp.dataset.slotImportInput = s.slot;
        fileInp.addEventListener('change', (ev) => {
          const f = ev.target.files?.[0];
          fileInp.value = '';
          if (!f) return;
          const reader = new FileReader();
          reader.onload = async () => {
            const res = await g.importSaveJsonToSlot(s.slot, String(reader.result || ''), { switchToSlot: false });
            if (res?.ok) this._renderSaveCenterBody(bodyEl);
          };
          reader.readAsText(f);
        });
        actRow.appendChild(fileInp);

        const impBtn = document.createElement('button');
        impBtn.type = 'button';
        impBtn.className = 'btn-secondary btn-sm';
        impBtn.dataset.saveAction = 'import';
        impBtn.textContent = '导入';
        impBtn.title = '导入本地 JSON 文件至该槽位（不强行切换当前游戏，自动拦截损坏文件）';
        impBtn.addEventListener('click', () => fileInp.click());
        actRow.appendChild(impBtn);

        if (s.exists) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn-danger btn-sm';
          delBtn.dataset.saveAction = 'delete';
          delBtn.textContent = '删除';
          delBtn.addEventListener('click', () => {
            this._saveCenterConfirm = { slot: s.slot, action: 'delete' };
            g.audio?.play?.('click');
            drawSlots(slots);
          });
          actRow.appendChild(delBtn);
        }

        card.appendChild(actRow);
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    };

    Promise.resolve(g.listSaveSlots?.() || []).then(drawSlots).catch(() => {
      if (this.currentModal === 'saves' && this._saveCenterRenderSeq === renderSeq) {
        bodyEl.innerHTML = '<div style="padding:16px;color:#fca5a5;">读取存档槽位失败，请点击关闭后重试。</div>';
      }
    });
  }

  openTownServiceModal(npc) {
    this._activeTownNpc = npc;
    this.openModal('town_service', null, { bypassLock: true });
  }

  _renderTownServiceBody(bodyEl) {
    return renderGraphicalTownServices(this, bodyEl);
  }

  _renderTownServiceBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const npc = this._activeTownNpc;
    if (!npc) return;

    const head = document.createElement('div');
    head.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:14px 16px;margin-bottom:12px;';
    head.innerHTML = `
      <div style="font-size:15px;font-weight:700;color:#c8a464;">${this._esc(npc.townName)} · ${this._esc(npc.name)}</div>
      <div style="font-size:12px;color:#d1d5db;margin-top:6px;line-height:1.55;">${this._esc(npc.greeting || '')}</div>
    `;
    bodyEl.appendChild(head);

    const actions = document.createElement('div');
    actions.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-bottom:14px;';
    const mkCard = (title, desc, btnTxt, fn) => {
      const c = document.createElement('div');
      c.style.cssText = 'background:#1c1f24;border:1px solid #2e333c;border-radius:8px;padding:12px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;';
      c.innerHTML = `<div><div style="font-size:13px;font-weight:700;color:#e5e7eb;">${this._esc(title)}</div><div style="font-size:11.5px;color:#9ca3af;margin-top:4px;line-height:1.45;">${this._esc(desc)}</div></div>`;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-primary btn-sm';
      b.textContent = btnTxt;
      b.addEventListener('click', fn);
      c.appendChild(b);
      actions.appendChild(c);
    };

    mkCard('本地商铺与集市', '与聚落商贩买卖种子、粮肉、矿石、药品与军备。', '进入集市交易', () => {
      this.openModal('market', 'buy', { bypassLock: true });
    });
    mkCard('休整疗伤与温泉', npc.healCost > 0 ? `耗费 ${npc.healCost} 币全满气血、灵气、道心并清除流血感染。` : '免费为你回满气血、灵气、道心并清除流血与感染。', npc.healCost > 0 ? `休整 (${npc.healCost} 币)` : '免费休整疗伤', () => {
      LivingWorld.performTownHeal(g, npc);
      this.renderModal();
    });
    mkCard(npc.recruitLabel || '招揽城中人才', `招募一位自带 12 项技能与特性的永久门人加入宗门。`, `招募 (${npc.recruitCost || 60} 币)`, () => {
      LivingWorld.performTownRecruit(g, npc);
      this.renderModal();
    });
    bodyEl.appendChild(actions);

    // 巨兽悬赏与方位雷达表
    const titans = LivingWorld.getTitanIntelSummary(g);
    const sec = document.createElement('div');
    sec.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 14px;';
    sec.innerHTML = '<div style="font-size:13px;font-weight:700;color:#c8a464;margin-bottom:8px;">撞山跨海巨兽悬赏与方位斥候</div>';
    for (const t of titans) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid #242830;font-size:12px;';
      row.innerHTML = `
        <div>
          <div style="color:#e5e7eb;font-weight:700;">${this._esc(t.name)} <span class="mono" style="color:#9ca3af;font-weight:400;">(${t.dir}方 ${t.distTiles} 格 · 坐标 ${t.tx},${t.ty})</span></div>
          <div style="color:#9ca3af;font-size:11px;margin-top:2px;">${this._esc(t.desc)}</div>
        </div>
      `;
      const stBtn = document.createElement('button');
      stBtn.type = 'button';
      stBtn.className = t.isDefeated && !t.bountyClaimed ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
      stBtn.disabled = !(t.isDefeated && !t.bountyClaimed);
      stBtn.textContent = t.bountyClaimed ? '已领赏' : (t.isDefeated ? `领赏 +${t.bountyCredits}币` : `悬赏 ${t.bountyCredits}币`);
      stBtn.addEventListener('click', () => {
        LivingWorld.claimTitanBounty(g, t.id);
        this.renderModal();
      });
      row.appendChild(stBtn);
      sec.appendChild(row);
    }
    bodyEl.appendChild(sec);
  }

  // ===== 宗门殖民地 1–4 事务优先级矩阵 =====
  _renderColonyWorkTab(bodyEl) {
    const g = this.game;
    const cols = ColonySim.WORK_COLUMNS;
    const disciples = (g.disciples || []).filter(d => d && d.hp > 0 && !d.dead && !d.temporary);
    for (let i = 0; i < disciples.length; i++) ColonySim.ensureDiscipleProfile(disciples[i], i);

    const info = document.createElement('div');
    info.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:10px 14px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px;color:#d1d5db;';
    info.innerHTML = '<span><b style="color:#c8a464;">分工优先级（1 最高 → 4 最低 · 空为不执行）</b> · 左键切换优先级，星标代表门人热情</span><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span style="color:#9ca3af;">悬停人名查看技能与特性</span><button type="button" id="btnAutoAssignWork" class="btn-secondary btn-sm">智能推荐分工</button></div>';
    info.querySelector('#btnAutoAssignWork')?.addEventListener('click', () => {
      if (disciples.length === 0) return;
      for (let i = 0; i < disciples.length; i++) {
        const d = disciples[i];
        d.colonyWorkPriorities = ColonySim.recomputeColonistWorkPriorities(d.skills || {});
        ColonySim.ensureDiscipleProfile(d, i);
      }
      g.audio?.play?.('click');
      g.toast?.('已按每位门人的专长与星标热情自动优化分工优先级', 'good');
      this.renderModal();
    });
    bodyEl.appendChild(info);

    if (disciples.length === 0) {
      bodyEl.innerHTML += '<div style="padding:20px;color:#9ca3af;font-size:12px;">暂无常驻门人，前往【青云镇 / 铁炉堡】或【门人】页招募后即可在此精细排工。</div>';
      return;
    }

    const wrap = document.createElement('div');
    wrap.style.cssText = 'overflow-x:auto;background:#15171a;border:1px solid #2b2f36;border-radius:8px;';
    const tbl = document.createElement('table');
    tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:11.5px;color:#e5e7eb;';
    const thead = document.createElement('thead');
    thead.innerHTML = `<tr style="background:#1c1f24;border-bottom:1px solid #2d323b;">
      <th style="text-align:left;padding:8px 10px;min-width:130px;">门人 / 心情 / 特性</th>
      ${cols.map(c => `<th style="padding:8px 4px;text-align:center;min-width:44px;color:#c8a464;">${c.name}</th>`).join('')}
    </tr>`;
    tbl.appendChild(thead);

    const tbody = document.createElement('tbody');
    const prioColors = { 0: '#272b33', 1: '#15803d', 2: '#b45309', 3: '#1d4ed8', 4: '#475569' };
    for (const d of disciples) {
      const { thoughts, breakThresh } = ColonySim.computeColonistThoughts(g, d);
      const traitNames = (d.traits || []).map(tid => ColonySim.getTraitDisplayName(tid)).join(' · ');
      const moodVal = Math.round(d.mood ?? 75);
      const tr = document.createElement('tr');
      tr.style.cssText = 'border-bottom:1px solid #23272f;';
      const nameTd = document.createElement('td');
      nameTd.style.cssText = 'padding:7px 10px;';
      nameTd.title = `${d.childhood} / ${d.adulthood}\n特性：${traitNames}\n当前想法：${thoughts.map(t => `${t.label}(${t.delta > 0 ? '+' : ''}${t.delta})`).join('、')}`;
      nameTd.innerHTML = `
        <div style="font-weight:700;color:#f3f4f6;">${this._esc(d.name)} <span class="mono" style="font-weight:400;font-size:10.5px;color:${moodVal < breakThresh ? '#ef4444' : '#c8a464'};">心 ${moodVal}</span></div>
        <div style="font-size:10px;color:#9ca3af;">${this._esc(traitNames)}</div>
      `;
      tr.appendChild(nameTd);

      for (const c of cols) {
        const td = document.createElement('td');
        td.style.cssText = 'padding:4px;text-align:center;';
        const val = Number(d.colonyWorkPriorities?.[c.id]) || 0;
        const skLv = c.skill ? (d.skills?.[c.skill] ?? 0) : null;
        const pass = c.skill ? (d.passions?.[c.skill] ?? 0) : 0;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = `width:34px;height:28px;border-radius:4px;border:1px solid #353b45;background:${prioColors[val]};color:${val ? '#fff' : '#6b7280'};font-weight:700;font-size:12px;cursor:pointer;position:relative;`;
        btn.textContent = val ? String(val) : '—';
        btn.title = `${d.name} · ${c.name}${skLv != null ? `（技能 ${skLv} 级${pass === 2 ? ' · 双倍痴迷' : pass === 1 ? ' · 热爱' : ''}）` : ''}`;
        if (pass > 0) {
          const mark = document.createElement('span');
          mark.style.cssText = 'position:absolute;top:1px;right:2px;font-size:8px;color:#fde047;';
          mark.textContent = pass === 2 ? '★★' : '★';
          btn.appendChild(mark);
        }
        btn.addEventListener('click', () => {
          ColonySim.cycleWorkPriority(d, c.id, 1);
          this.renderModal();
        });
        td.appendChild(btn);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    bodyEl.appendChild(wrap);

    // 门人专长技能与精细心情细目总览卡片
    const detailHead = document.createElement('div');
    detailHead.style.cssText = 'margin:12px 0 8px;font-size:12px;font-weight:700;color:#c8a464;';
    detailHead.textContent = '门人人物卡 · 专长技能与实时心情细目';
    bodyEl.appendChild(detailHead);

    const cardGrid = document.createElement('div');
    cardGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(265px,1fr));gap:10px;';
    for (const d of disciples) {
      const { thoughts, breakThresh } = ColonySim.computeColonistThoughts(g, d);
      const top4 = ColonySim.SKILL_DEFS
        .map(sk => ({ name: sk.name, val: d.skills?.[sk.id] || 0, p: d.passions?.[sk.id] || 0 }))
        .sort((a, b) => (b.val + b.p * 3) - (a.val + a.p * 3))
        .slice(0, 4);
      const traitNames = (d.traits || []).map(tid => ColonySim.getTraitDisplayName(tid)).join(' · ');
      const card = document.createElement('div');
      card.style.cssText = 'background:#1c1f24;border:1px solid #2c313a;border-radius:8px;padding:10px 12px;font-size:11.5px;color:#e5e7eb;';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <b style="color:#f3f4f6;">${this._esc(d.name)} <span style="font-weight:400;color:#9ca3af;font-size:10.5px;">${d.age || 24}岁 · ${this._esc(d.childhood)} → ${this._esc(d.adulthood)}</span></b>
          <span class="mono" style="color:${(d.mood ?? 75) < breakThresh ? '#ef4444' : '#3eb89a'};">心 ${Math.round(d.mood ?? 75)}</span>
        </div>
        <div style="font-size:10.5px;color:#d4a652;margin-bottom:6px;">特性：${this._esc(traitNames)}</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:6px;">
          ${top4.map(s => `<div style="background:#14171c;border:1px solid #262b33;border-radius:4px;padding:3px 6px;display:flex;justify-content:space-between;">
            <span>${s.name}</span>
            <span class="mono" style="color:${s.p > 0 ? '#fde047' : '#cbd5e1'};">${s.val}${s.p === 2 ? '★★' : (s.p === 1 ? '★' : '')}</span>
          </div>`).join('')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:4px;">
          ${thoughts.slice(0, 4).map(t => `<span style="padding:2px 6px;border-radius:3px;font-size:10px;background:${t.delta > 0 ? 'rgba(36,183,138,0.14)' : 'rgba(239,68,68,0.16)'};color:${t.delta > 0 ? '#6ee7b7' : '#fca5a5'};">${this._esc(t.label)} ${t.delta > 0 ? '+' : ''}${t.delta}</span>`).join('')}
        </div>
      `;
      cardGrid.appendChild(card);
    }
    bodyEl.appendChild(cardGrid);
  }

  // ===== 宗门殖民地 24 小时作息排班表 =====
  _renderColonyScheduleTab(bodyEl) {
    const g = this.game;
    const disciples = (g.disciples || []).filter(d => d && d.hp > 0 && !d.dead && !d.temporary);
    for (let i = 0; i < disciples.length; i++) ColonySim.ensureDiscipleProfile(disciples[i], i);
    this._scheduleBrush = this._scheduleBrush || 'work';

    const bar = document.createElement('div');
    bar.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:10px 14px;margin-bottom:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px;';
    bar.innerHTML = '<span style="color:#c8a464;font-weight:700;">排班画笔：</span>';
    for (const m of Object.values(ColonySim.SCHEDULE_MODES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = this._scheduleBrush === m.id ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
      b.textContent = `${m.name} (${m.short})`;
      b.style.borderColor = m.color;
      b.addEventListener('click', () => { this._scheduleBrush = m.id; this.renderModal(); });
      bar.appendChild(b);
    }
    bodyEl.appendChild(bar);

    const wrap = document.createElement('div');
    wrap.style.cssText = 'overflow-x:auto;background:#15171a;border:1px solid #2b2f36;border-radius:8px;';
    const tbl = document.createElement('table');
    tbl.style.cssText = 'width:100%;border-collapse:collapse;font-size:11px;color:#e5e7eb;';
    const curHour = Math.floor(g.timeOfDay ?? 12) % 24;
    tbl.innerHTML = `<thead><tr style="background:#1c1f24;border-bottom:1px solid #2d323b;">
      <th style="text-align:left;padding:7px 10px;min-width:96px;">门人</th>
      ${Array.from({ length: 24 }, (_, h) => `<th class="mono" style="padding:5px 2px;text-align:center;color:${h === curHour ? '#fde047' : '#9ca3af'};">${h}</th>`).join('')}
    </tr></thead>`;
    const tbody = document.createElement('tbody');
    for (const d of disciples) {
      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid #23272f';
      const ntd = document.createElement('td');
      ntd.style.cssText = 'padding:6px 10px;font-weight:700;';
      ntd.textContent = d.name;
      tr.appendChild(ntd);
      for (let h = 0; h < 24; h++) {
        const mode = ColonySim.SCHEDULE_MODES[d.schedule?.[h]] || ColonySim.SCHEDULE_MODES.anything;
        const td = document.createElement('td');
        td.style.cssText = 'padding:2px;text-align:center;';
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.style.cssText = `width:24px;height:24px;border-radius:3px;border:1px solid ${h === curHour ? '#fde047' : '#262a33'};background:${mode.color};color:#0b0f17;font-weight:700;font-size:10px;cursor:pointer;`;
        cell.textContent = mode.short;
        cell.addEventListener('click', () => {
          ColonySim.setScheduleHour(d, h, this._scheduleBrush);
          this.renderModal();
        });
        td.appendChild(cell);
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    bodyEl.appendChild(wrap);
  }

  // ===== 宗门房间评分、室温与低温冷库总览 =====
  _renderColonyRoomsTab(bodyEl) {
    return renderGraphicalRoomsConstellation(this, bodyEl);
  }

  _renderColonyRoomsTabLegacyUnused(bodyEl) {
    const g = this.game;
    const cs = ColonySim.ensureColonySimState(g);
    const rooms = ColonySim.scanRoomsAndTemperatures(g);
    const wealth = ColonySim.computeColonyWealth(g);
    const amb = cs?.ambientTempC ?? 21;

    const head = document.createElement('div');
    head.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 14px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:12px;';
    head.innerHTML = `
      <div><b style="color:#c8a464;">室外实时气温：${amb}°C</b> · 已识别封闭房间 <b>${rooms.length}</b> 间${cs?.activeCondition ? ` · <span style="color:#f97316;">${this._esc(cs.activeCondition.name)}</span>` : ''}</div>
      <div style="color:#9ca3af;">用墙与门围合空间放置「制冷空调」降至 0°C 以下即成【永不腐烂冷库】；放「宗门餐桌」消除没餐桌吃饭 -3 心情</div>
    `;
    bodyEl.appendChild(head);

    if (rooms.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'background:#15171a;border:1px solid #262a31;border-radius:8px;padding:18px;color:#9ca3af;font-size:12px;margin-bottom:12px;';
      empty.textContent = '尚未检测到封闭房间。用木墙/青砖墙与自动门围出 4 格以上室内空间并放置电暖器、制冷空调、餐桌或监牢床，系统将自动识别房间属性与室温。';
      bodyEl.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin-bottom:14px;';
      for (const r of rooms) {
        const c = document.createElement('div');
        c.style.cssText = `background:#1c1f24;border:1px solid ${r.isFreezer ? '#2563eb' : '#2e333c'};border-radius:8px;padding:12px;font-size:12px;`;
        c.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <b style="color:${r.isFreezer ? '#38bdf8' : '#c8a464'};">${this._esc(r.role)}</b>
            <span class="mono" style="color:${r.isFreezer ? '#38bdf8' : '#e5e7eb'};font-weight:700;">${r.tempC}°C</span>
          </div>
          <div style="color:#9ca3af;font-size:11px;margin-top:6px;">等级：${r.grade} · 面积 ${r.area} 格 · 华丽度 ${r.impressiveness} · 美观 ${r.beauty}</div>
        `;
        grid.appendChild(c);
      }
      bodyEl.appendChild(grid);
    }

    // 基地运营与殖民状态总览条
    const freezers = rooms.filter(r => r.isFreezer).length;
    const hasDining = rooms.some(r => r.tables > 0);
    const prisoners = (cs?.prisoners || []).length;
    const ordersCnt = Object.keys(cs?.orders || {}).length;
    const stDef = ColonySim.STORYTELLERS[cs?.storyteller] || ColonySim.STORYTELLERS.classic_chronicler;
    const summary = document.createElement('div');
    summary.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 14px;font-size:12px;';
    summary.innerHTML = `
      <div><div style="color:#9ca3af;font-size:11px;">冷库保鲜 / 食堂状态</div><div style="margin-top:4px;color:#e5e7eb;">低温冷库 <b style="color:#38bdf8;">${freezers}</b> 间 · 食堂 <b style="color:${hasDining ? '#3eb89a' : '#f59e0b'};">${hasDining ? '已就绪 (+5心)' : '未建造 (-3心)'}</b></div></div>
      <div><div style="color:#9ca3af;font-size:11px;">宗门总财富 / 叙事者</div><div style="margin-top:4px;color:#e5e7eb;"><b class="mono" style="color:#c8a464;">${wealth.total}</b> 币 · ${this._esc(stDef.name.split(' · ')[0])}</div></div>
      <div><div style="color:#9ca3af;font-size:11px;">监牢关押 / 待执行框选指令</div><div style="margin-top:4px;color:#e5e7eb;">俘虏 <b>${prisoners}</b> 名 · 框选标记 <b>${ordersCnt}</b> 处</div></div>
      <div><div style="color:#9ca3af;font-size:11px;">远古遗迹密室</div><div style="margin-top:4px;color:#e5e7eb;">${cs?.ancientDangerOpened ? '<span style="color:#3eb89a;">已破封探索</span>' : '<span style="color:#f5d07a;">西北方封印完好 · 慎破石墙</span>'}</div></div>
    `;
    bodyEl.appendChild(summary);
  }

  // ===== 宗门监牢俘虏与劝降入宗 =====
  _renderColonyPrisonersTab(bodyEl) {
    return renderGraphicalColonyRoster(this, bodyEl, 'prisoners');
  }

  _renderColonyPrisonersTabLegacyUnused(bodyEl) {
    const g = this.game;
    const cs = ColonySim.ensureColonySimState(g);
    const list = cs?.prisoners || [];

    const head = document.createElement('div');
    head.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 14px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;font-size:12px;';
    head.innerHTML = `<span style="color:#c8a464;font-weight:700;">宗门监牢与俘虏劝降（当前关押 ${list.length} 名）</span><span style="color:#9ca3af;">瓦解意志至 0 即可招降为永久门人，或释放换取赏金与势力好感</span>`;
    bodyEl.appendChild(head);

    if (list.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'background:#15171a;border:1px solid #262a31;border-radius:8px;padding:16px;color:#9ca3af;font-size:12px;';
      empty.textContent = '监牢当前空置。遭遇掠夺者袭击或在「叙事者」页触发突袭后，击倒敌人即可捕获押入监牢。';
      bodyEl.appendChild(empty);
      return;
    }

    for (const pr of list) {
      const row = document.createElement('div');
      row.style.cssText = 'background:#1c1f24;border:1px solid #2e333c;border-radius:8px;padding:10px 14px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:12px;';
      row.innerHTML = `
        <div>
          <b style="color:#e5e7eb;">${this._esc(pr.name)}</b> <span style="color:#9ca3af;">(${this._esc(pr.faction)})</span>
          <div style="font-size:11px;color:#c8a464;margin-top:3px;">剩余意志：${pr.resistance} / ${pr.maxResistance} · 气血 ${pr.hp}/${pr.maxHp}</div>
        </div>
      `;
      const btns = document.createElement('div');
      btns.style.cssText = 'display:flex;gap:6px;';
      const b1 = document.createElement('button');
      b1.type = 'button'; b1.className = 'btn-primary btn-sm';
      b1.textContent = pr.resistance > 0 ? '监护劝说' : '正式招降入宗';
      b1.addEventListener('click', () => {
        ColonySim.setPrisonerMode(g, pr.id, 'recruit');
        ColonySim.wardenInteractPrisoner(g, pr.id, 8);
        this.renderModal();
      });
      const b2 = document.createElement('button');
      b2.type = 'button'; b2.className = 'btn-secondary btn-sm';
      b2.textContent = '释放换好感 (+120币)';
      b2.addEventListener('click', () => {
        ColonySim.setPrisonerMode(g, pr.id, 'release');
        ColonySim.wardenInteractPrisoner(g, pr.id, 8);
        this.renderModal();
      });
      btns.appendChild(b1); btns.appendChild(b2);
      row.appendChild(btns);
      bodyEl.appendChild(row);
    }
  }

  // ===== 宗门叙事者切换 + 财富统计 + 事件编年 =====
  _renderColonyStorytellerTab(bodyEl) {
    return renderGraphicalStorytellerAltar(this, bodyEl);
  }

  _renderColonyStorytellerTabLegacyUnused(bodyEl) {
    const g = this.game;
    const cs = ColonySim.ensureColonySimState(g);
    const wealth = ColonySim.computeColonyWealth(g);

    const wBox = document.createElement('div');
    wBox.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 16px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;';
    wBox.innerHTML = `
      <div>
        <div style="font-size:13.5px;font-weight:700;color:#c8a464;">宗门总财富估值：${wealth.total.toLocaleString()} 币</div>
        <div style="font-size:11.5px;color:#9ca3af;margin-top:2px;">建筑 ${wealth.buildings} · 物资 ${wealth.items} · 门人 ${wealth.colonists}${cs.activeCondition ? ` · 当前天象：【${this._esc(cs.activeCondition.name)}】` : ''}</div>
      </div>
    `;
    const trigBtn = document.createElement('button');
    trigBtn.type = 'button'; trigBtn.className = 'btn-secondary btn-sm';
    trigBtn.textContent = '立即推演一次叙事者事件';
    trigBtn.addEventListener('click', () => {
      ColonySim.triggerStorytellerIncident(g);
      this.renderModal();
    });
    wBox.appendChild(trigBtn);
    bodyEl.appendChild(wBox);

    const stGrid = document.createElement('div');
    stGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px;margin-bottom:14px;';
    for (const st of Object.values(ColonySim.STORYTELLERS)) {
      const active = cs.storyteller === st.id;
      const card = document.createElement('div');
      card.style.cssText = `background:${active ? '#232018' : '#1c1f24'};border:1px solid ${active ? '#c8a464' : '#2e333c'};border-radius:8px;padding:12px;cursor:pointer;`;
      card.innerHTML = `
        <div style="font-size:13px;font-weight:700;color:${active ? '#fde047' : '#e5e7eb'};">${this._esc(st.name)}${active ? ' · 生效中' : ''}</div>
        <div style="font-size:11.5px;color:#9ca3af;margin-top:5px;line-height:1.5;">${this._esc(st.desc)}</div>
      `;
      card.addEventListener('click', () => {
        cs.storyteller = st.id;
        if (g.openingConfig) {
          const mapToOpening = { classic_chronicler: 'qingyun', peaceful_keeper: 'songhe_peace', chaos_weaver: 'tianji_chaos' };
          if (mapToOpening[st.id]) g.openingConfig.storyteller = mapToOpening[st.id];
        }
        g.toast?.(`叙事者已切换为【${st.name}】`, 'good');
        this.renderModal();
      });
      stGrid.appendChild(card);
    }
    bodyEl.appendChild(stGrid);

    const logBox = document.createElement('div');
    logBox.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 14px;';
    logBox.innerHTML = '<div style="font-size:12.5px;font-weight:700;color:#e5e7eb;margin-bottom:8px;">殖民地财富与叙事者编年</div>';
    const logs = [...(cs.historyLog || [])].reverse();
    if (logs.length === 0) {
      logBox.innerHTML += '<div style="font-size:11.5px;color:#9ca3af;">暂无叙事者记录。随天数推进或点击上方按钮可推演空投、求救舱、热浪寒潮、耀斑或突袭事件。</div>';
    } else {
      for (const ev of logs.slice(0, 20)) {
        const r = document.createElement('div');
        r.style.cssText = 'padding:6px 0;border-top:1px solid #23272f;font-size:11.5px;color:#d1d5db;';
        r.innerHTML = `<span class="mono" style="color:#c8a464;margin-right:8px;">第${ev.day}日 · 财富${ev.wealth}</span>${this._esc(ev.event)}`;
        logBox.appendChild(r);
      }
    }
    bodyEl.appendChild(logBox);
  }

  _createNoblesMandatesCard() {
    const g = this.game;
    const fState = DwarfFortress.ensureFortressState(g);
    const livingDisciples = (g.disciples || []).filter(d => d && d.hp > 0 && !d.dead && !d.temporary && !d.isTemporary);
    const wrap = document.createElement('div');
    wrap.className = 'fortress-nobles-card';
    wrap.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 14px;margin-bottom:12px;';

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;gap:8px;flex-wrap:wrap;';
    head.innerHTML = `
      <span style="font-size:13px;font-weight:700;color:#e5e7eb;letter-spacing:0.4px;">宗门要职与敕令</span>
      <span style="font-size:11px;color:#9ca3af;">任命要职可享商贸/军备/工坊常驻增益，并定期颁布限期敕令</span>
    `;
    wrap.appendChild(head);

    const roleGrid = document.createElement('div');
    roleGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:8px;margin-bottom:10px;';
    for (const [roleId, rDef] of Object.entries(DwarfFortress.NOBLE_ROLE_DEFS || {})) {
      const assignedId = fState.nobles?.[roleId] ?? null;
      const box = document.createElement('div');
      box.style.cssText = 'background:#1c1f24;border:1px solid #2d323b;border-radius:6px;padding:8px 10px;display:flex;flex-direction:column;gap:5px;';
      const titleRow = document.createElement('div');
      titleRow.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;';
      titleRow.innerHTML = `<b style="font-size:12px;color:#c8a464;">${this._esc(rDef.name)}</b><span style="font-size:10.5px;color:#9ca3af;">${this._esc(rDef.desc || '')}</span>`;
      box.appendChild(titleRow);

      const sel = document.createElement('select');
      sel.style.cssText = 'background:#111317;color:#e5e7eb;border:1px solid #353b45;border-radius:4px;padding:4px 6px;font-size:11.5px;';
      const optNone = document.createElement('option');
      optNone.value = '';
      optNone.textContent = '空缺（未任命）';
      sel.appendChild(optNone);
      for (const d of livingDisciples) {
        const opt = document.createElement('option');
        opt.value = String(d.id);
        opt.textContent = d.name || String(d.id);
        if (String(assignedId) === String(d.id)) opt.selected = true;
        sel.appendChild(opt);
      }
      sel.addEventListener('change', () => {
        const chosen = sel.value || null;
        const res = DwarfFortress.appointNoble(g, roleId, chosen);
        if (res?.ok) {
          g.audio?.play?.('click');
          this.renderModal();
        } else {
          g.toast?.('当前无法调整该要职', 'warn');
        }
      });
      box.appendChild(sel);
      this._enhanceSelectWithLsDropdown(sel, { compact: true });
      roleGrid.appendChild(box);
    }
    wrap.appendChild(roleGrid);

    const mandates = Array.isArray(fState.mandates) ? fState.mandates.filter(m => m && m.status === 'active') : [];
    const mRow = document.createElement('div');
    mRow.style.cssText = 'display:flex;flex-direction:column;gap:6px;border-top:1px solid #262a31;padding-top:8px;';
    if (mandates.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#9ca3af;';
      empty.innerHTML = '<span>当前暂无进行中的要职敕令</span>';
      const activeRoles = Object.entries(fState.nobles || {}).filter(([, did]) => did != null);
      if (activeRoles.length > 0) {
        const issueBtn = document.createElement('button');
        issueBtn.type = 'button';
        issueBtn.className = 'btn-secondary btn-sm';
        issueBtn.textContent = '颁布一项新敕令';
        issueBtn.addEventListener('click', () => {
          const res = DwarfFortress.issueNobleMandate(g, activeRoles[0][0]);
          if (res?.ok) g.audio?.play?.('click');
          this.renderModal();
        });
        empty.appendChild(issueBtn);
      }
      mRow.appendChild(empty);
    } else {
      for (const m of mandates) {
        const itemName = ITEMS[m.itemId]?.name || m.itemId;
        const owned = Math.floor(g.inv?.[m.itemId] || 0);
        const line = document.createElement('div');
        line.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;background:#1c1f24;border:1px solid #2d323b;border-radius:6px;padding:6px 10px;font-size:11.5px;';
        const left = document.createElement('span');
        left.style.color = '#d1d5db';
        left.textContent = `【${DwarfFortress.NOBLE_ROLE_DEFS?.[m.roleId]?.name || m.roleId}敕令】备齐 ${itemName} × ${m.qty}（当前持有 ${owned} · 期限第 ${m.dueDay} 日）`;
        line.appendChild(left);
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'btn-primary btn-sm';
        doneBtn.textContent = '交付结令';
        doneBtn.disabled = owned < m.qty && (m.produced || 0) < m.qty;
        doneBtn.addEventListener('click', () => {
          const res = DwarfFortress.completeNobleMandate(g, m.id);
          if (res?.ok) {
            g.audio?.play?.('gong');
            this.updateHud();
            this.renderModal();
          } else {
            g.toast?.('物资尚未达标，暂不可结令', 'warn');
          }
        });
        line.appendChild(doneBtn);
        mRow.appendChild(line);
      }
    }
    wrap.appendChild(mRow);
    return wrap;
  }

  _renderFortressChronicleBody(bodyEl) {
    const g = this.game;
    const fState = DwarfFortress.ensureFortressState(g);
    const bonuses = DwarfFortress.getArtifactPassiveBonuses(g);
    const artifacts = Array.isArray(fState.artifacts) ? fState.artifacts : [];
    const chronicle = Array.isArray(fState.chronicle) ? [...fState.chronicle].reverse() : [];

    const deepestZ = Math.min(
      0,
      Number(fState.activeDepth || 0),
      ...(fState.depths?.cavern_z3 || g.worlds?.cavern_z3 ? [-3] : []),
      ...(fState.depths?.cavern_z2 || g.worlds?.cavern_z2 ? [-2] : []),
      ...(fState.stairs?.cavern ? [-1] : []),
    );
    const summary = document.createElement('div');
    summary.style.cssText = 'background:#15171a;border:1px solid #2b2f36;border-radius:8px;padding:12px 16px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;';
    summary.innerHTML = `
      <div>
        <div style="font-size:14px;font-weight:700;color:#e5e7eb;">传世神物馆与宗门编年史</div>
        <div style="font-size:11.5px;color:#9ca3af;margin-top:2px;">已最深抵达 Z${deepestZ} 层 · 收藏传世绝品 <b style="color:#c8a464;">${artifacts.length}</b> 件 · 历史纪事 <b style="color:#e5e7eb;">${chronicle.length}</b> 条</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;font-size:11.5px;color:#d1d5db;">
        <span style="background:#1c1f24;border:1px solid #2e333c;border-radius:4px;padding:3px 8px;">攻击 +${bonuses.atkBonus || 0}</span>
        <span style="background:#1c1f24;border:1px solid #2e333c;border-radius:4px;padding:3px 8px;">防御 +${bonuses.defBonus || 0}</span>
        <span style="background:#1c1f24;border:1px solid #2e333c;border-radius:4px;padding:3px 8px;">锻造 +${Math.round(((bonuses.craftMult || 1) - 1) * 100)}%</span>
        <span style="background:#1c1f24;border:1px solid #2e333c;border-radius:4px;padding:3px 8px;">心情 +${bonuses.moodBonus || 0}</span>
      </div>
    `;
    bodyEl.appendChild(summary);

    const artTitle = document.createElement('div');
    artTitle.style.cssText = 'font-size:12.5px;font-weight:700;color:#c8a464;margin:6px 0 8px;letter-spacing:0.4px;';
    artTitle.textContent = '传世绝品陈列';
    bodyEl.appendChild(artTitle);

    if (artifacts.length === 0) {
      const emptyArt = document.createElement('div');
      emptyArt.style.cssText = 'background:#15171a;border:1px solid #262a31;border-radius:6px;padding:14px;color:#9ca3af;font-size:12px;margin-bottom:14px;';
      emptyArt.textContent = '尚未诞生传世绝品。当宗门门人进入【奇思异境】灵感状态，并在右下检视卡交付其索求材料后，将锻造出一件刻录真实存档历史的独一无二绝品。';
      bodyEl.appendChild(emptyArt);
    } else {
      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px;margin-bottom:16px;';
      for (const art of artifacts) {
        const card = document.createElement('div');
        card.style.cssText = 'background:#1c1f24;border:1px solid #353028;border-radius:8px;padding:12px 14px;display:flex;flex-direction:column;gap:6px;';
        const BONUS_NAMES = { atk: '攻击', def: '防御', craft: '锻造', mood: '心情', cult: '修为' };
        const bLbl = art.bonusType === 'craft' || art.bonusType === 'cult'
          ? `${BONUS_NAMES[art.bonusType] || '增益'} +${Math.round((art.bonusValue || 0) * 100)}%`
          : `${BONUS_NAMES[art.bonusType] || '增益'} +${art.bonusValue || 0}`;
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;">
            <span style="font-size:13.5px;font-weight:700;color:#c8a464;">${this._esc(art.name)}</span>
            <span style="font-size:11px;color:#9ca3af;">第 ${art.forgedDay || art.day || 1} 日 · ${this._esc(art.creatorName || '宗门匠师')}</span>
          </div>
          <div style="font-size:11.5px;color:#d1d5db;line-height:1.55;">${this._esc(art.inscription || art.engraving || '铭刻着宗门创业之初的峥嵘岁月。')}</div>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:#9ca3af;border-top:1px solid #2a2e36;padding-top:6px;">
            <span>材质：${this._esc(art.materialSummary || '精金秘材')}</span>
            <span style="color:#c8a464;">${this._esc(bLbl)} · 估值 ${art.value || 1200} 币</span>
          </div>
        `;
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    }

    const logTitle = document.createElement('div');
    logTitle.style.cssText = 'font-size:12.5px;font-weight:700;color:#e5e7eb;margin:6px 0 8px;letter-spacing:0.4px;';
    logTitle.textContent = '宗门编年纪事';
    bodyEl.appendChild(logTitle);

    const logList = document.createElement('div');
    logList.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
    if (chronicle.length === 0) {
      const emptyLog = document.createElement('div');
      emptyLog.style.cssText = 'background:#15171a;border:1px solid #262a31;border-radius:6px;padding:12px;color:#9ca3af;font-size:12px;';
      emptyLog.textContent = '暂无编年纪事。探索地下 Z-1 至 Z-3 岩层、雕刻历史浮雕、铸造绝品或触发要职敕令后，所有重要节点都将自动载入史册。';
      logList.appendChild(emptyLog);
    } else {
      for (const ev of chronicle.slice(0, 40)) {
        const row = document.createElement('div');
        row.style.cssText = 'background:#15171a;border:1px solid #252930;border-radius:6px;padding:8px 12px;display:flex;gap:10px;align-items:baseline;font-size:12px;';
        row.innerHTML = `
          <span class="mono" style="color:#c8a464;flex-shrink:0;font-size:11px;">第 ${ev.day || 1} 日 · Z${ev.zLevel ?? 0}</span>
          <span style="color:#d1d5db;line-height:1.45;">${this._esc(ev.text || '')}</span>
        `;
        logList.appendChild(row);
      }
    }
    bodyEl.appendChild(logList);
  }

  // ===== [H] 万象录（纯原创世界观循环指南，绝无外部游戏名） =====
  _renderCodexBody(bodyEl, tab) {
    if (tab === 'pillars') {
      const intro = document.createElement('div');
      intro.className = 'codex-intro';
      intro.innerHTML = `<b>《灵枢纪元：万象宗门》</b>是一卷融汇<b>灵脉耕植 → 旧世遗珍 → 宗门传承 → 天工灵网 → 诸天征伐</b>的完整修仙工业史诗：你种下的每一畦通电灵田、驯服的每一头山海灵兽、架设的每一座天工电网与参悟的每一枚道果，都将汇聚为跃迁星球、星系、星河乃至无限多元宇宙的浩瀚伟力！`;
      bodyEl.appendChild(intro);

      const chapters = [
        {
          icon: '', title: '灵脉耕植 × 电网充能', tag: '农耕 / 商贸 / 修为',
          body: '四时节气轮转影响灵植长势与青云灵市物价。当【八卦自动灵泉】接入灵能电网时，周围 5×5 灵田将化作灵气充盈沃土，生长提速 35% 且收割时直接反哺掌门修为与灵气！',
          tip: '联动诀窍：九色灵鹿在灵田旁游走时，其灵泉光环还能令作物再提速 50%！',
        },
        {
          icon: '', title: '薪火守夜 × 道心历练', tag: '昼夜 / 篝火 / 寒冬',
          body: '入夜与地脉矿洞阴煞弥漫，久处黑暗将损耗道心并引来虚空影魔；靠近点燃的【聚灵篝火】可获得暖意回血并极速稳定道心，点亮【霓虹聚灵灯】则可永夜无忧。',
          tip: '联动诀窍：严冬将惊动昆仑独眼妖王，提前储备灵米仙膳与御寒篝火。',
        },
        {
          icon: '', title: '旧世废墟 × 悟道科研', tag: '潜行 / 抗尸 / 遗珍',
          body: '东侧旧纪元残城遍布便利店、赛博药房、五金铺与晶圆研究所（每 5 日自动刷新物资）。每次搜刮不仅收获抗生素、芯片与弹药，更能解析旧世遗技直接获得修为与悟道科研！',
          tip: '联动诀窍：按住 Shift 潜行降噪可大幅降低被魔尸发现的风险，并触发近战偷袭暴击！',
        },
        {
          icon: '', title: '门人传承 × 顿悟修缮', tag: '分工 / 交谈 / 战团',
          body: '每位门人皆有独特前世出身与性格特质，会自动农耕、采矿、悟道科研、修补受损城防；心情充盈时可触发【顿悟】献上科研与修为，点击「交谈」还能实时闲聊提振心情！',
          tip: '联动诀窍：按 Tab 切入上帝视角框选门人，右键即可指派战团集结或镇守要道。',
        },
        {
          icon: '', title: '破境渡劫 × 三大道果树', tag: '境界 / 剑丹赛博',
          body: '从凡胎初醒历八重天劫直抵赛博飞升！每次渡劫突破或斩杀上古魔主皆可获赠【道果点】，在 [K] 修为大道树中自由点亮剑道体修、丹道长生、天工赛博三大经脉！',
          tip: '联动诀窍：点亮「天工灵根」可同时强化宗门发电量与书院科研速率。',
        },
        {
          icon: '', title: '山海契约 × 灵兽绝技', tag: '驯兽 / 御空 / Q绝技',
          body: '九色灵鹿滋养灵田、玄铁蛮牛增幅矿机与采矿、雷霆白虎奔雷破阵、青鸾与机甲麒麟更可御空越水！靠近喂食或用镇魂麻醉镖驯服后，按 R 骑乘、按 Q 释放专属山海绝技！',
          tip: '联动诀窍：玄武岩龟按 Q 可展开 100 点护盾并震退血月尸潮。',
        },
        {
          icon: '', title: '天工灵网 × 农工丹合流', tag: '钻机 / 传送带 / 熔炉',
          body: '架设【灵脉钻机 → 符能传送带 → 符篆熔炉 → 天工装配机 → 储物枢纽】，不仅全自动炼铁产弹造芯片，还可将光伏灵麦炼成聚灵电池、将九叶灵芝自动炼成聚气丹！',
          tip: '联动诀窍：走近储物枢纽按 F 可直接打开宗门总仓库；按 T 旋转机器与传送带方向。',
        },
        {
          icon: '', title: '诸天星图 × 无限升维征伐', tag: '九州 / 星系 / 多元宇宙',
          body: '从九州七城起步，统一当前疆域即可点击「破界升维」：从九州大陆跃迁至沧澜灵星、太初星系、紫微星河、鸿蒙星海、大千宇宙直至无限重多元宇宙，所有地上基业共同汇入诸天战力！',
          tip: '联动诀窍：无论哪一重星域，皆可亲率战团与灵兽下场突袭位面守将，也可外交赠礼兵不血刃招降！',
        },
      ];

      const grid = document.createElement('div');
      grid.className = 'codex-grid';
      for (const c of chapters) {
        const card = document.createElement('div');
        card.className = 'codex-card';
        card.innerHTML = `
          <div class="codex-card-head">
            <span class="codex-card-title">${c.title}</span>
            <span class="codex-pillar-tag">${c.tag}</span>
          </div>
          <div class="codex-card-body">${c.body}</div>
          <div class="codex-card-tip">${c.tip}</div>
        `;
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    } else {
      const realmIdx = Math.max(0, Math.floor(Number(this.game?.player?.realm) || 0));
      const rpUnlocked = typeof RealmPowers.isAnyPowerUnlocked === 'function'
        ? RealmPowers.isAnyPowerUnlocked(this.game)
        : (realmIdx >= 3);
      const sfUnlocked = realmIdx >= 4;
      const rKeyDesc = rpUnlocked
        ? '朝鼠标指向施放境界神通 [R]（劈山/断江/裂地/瞬步） · 坐骑骑乘/下马 [Shift+R]'
        : '召唤骑乘/下马 [R]（筑基期后 [R] 解锁境界破地形神通，[Shift+R] 骑乘）';
      const lmbDesc = rpUnlocked
        ? '严格按手持道具生效（武器只战斗 · 矿镐采矿 · 伐木斧砍树 · 灵锄开田 · 种子播熟田）；武器长按 ≥0.35s 释放筑基「青莲剑气」'
        : '严格按手持道具生效：武器战斗 · 青铜矿镐采矿 · 青铜伐木斧砍树 · 开垦灵锄翻地 · 灵种播于已垦灵田 · 空手采摘熟植野果';
      const hotkeys = [
        ['WASD / 方向键', '掌门移动 / 统筹视图漫游'],
        ['鼠标左键', lmbDesc],
        ['鼠标右键', '剑气冲刺 / 取消建造 / 统筹视图派兵移动'],
        ['Shift (按住)', '潜行降噪：躲避魔尸侦测，触发近战偷袭暴击'],
        ['1-0 / 滚轮', '切换底部 10 格快捷栏（与背包第一行同步）；Ctrl+滚轮缩放视野'],
        ['E', '打开/关闭宗门卷轴（背包 / 制作 / 营造 / 灵市 / 门人 / 演化 / 星图）'],
        ['F', '万象交互：大殿宝座 / 游商交易 / 搜刮废墟 / 进出矿洞 / 喂食灵兽 / 秘境传送阵'],
        ['Q (点按 / 长按)', '点按 [Q] 施放灵兽绝技 · 长按 [Q] 唤出 8 扇区慢动作快捷轮盘'],
        ['R / Shift+R', rKeyDesc],
        ...(sfUnlocked ? [['V / Shift+V', '金丹御剑凌波 [V]（踏剑越水提速） · 打开青云灵市 [Shift+V]']] : []),
        ['T / Tab', '旋转建筑方向 [T] · 切换亲身行动 / 统筹视图 / 攻城战术框选 [Tab]'],
        ['Z / X / C', '战团军令：跟随 / 冲锋破门 / 固守防线（常规态 [C] 激活天工超频）'],
        ['B / I / K / P', '营造 / 制作 / 演化树 / 门人与军团'],
        [sfUnlocked ? 'M / Shift+V / G / H / J' : 'M / V / G / H / J', '星图 / 灵市 / 设置 / 万象录 / 成就墙'],
        ['Space', '闪避翻滚（垂钓时收杆）'],
      ];
      const hGrid = document.createElement('div');
      hGrid.className = 'hotkey-grid';
      for (const [key, desc] of hotkeys) {
        const row = document.createElement('div');
        row.className = 'hotkey-row';
        row.innerHTML = `<kbd>${key}</kbd><span>${desc}</span>`;
        hGrid.appendChild(row);
      }
      bodyEl.appendChild(hGrid);
    }
  }

  // ===== v2.6 宗门风水评级卡片 =====
  _createFengshuiCard() {
    const g = this.game;
    if (typeof Strategy.calculateSectFengshui !== 'function') return null;
    const fs = Strategy.calculateSectFengshui(g);
    if (!fs) return null;
    const card = document.createElement('div');
    card.className = 'fengshui-card';
    const breakdownHtml = (fs.breakdown || [])
      .filter(f => f && f.delta !== 0)
      .slice(0, 6)
      .map(f => `<span class="${f.delta > 0 ? 'cost-chip-ok' : 'cost-chip-lack'}">${this._esc(f.label)} ${f.delta > 0 ? `+${f.delta}` : f.delta}</span>`)
      .join('');
    const carPct = Math.round((fs.caravanBonus || 0) * 100);
    card.innerHTML = `
      <div class="fengshui-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span style="font-weight:700;color:#d6fff5;">宗门风水龙脉评级</span>
          <span class="fengshui-grade" style="border-color:${fs.color || 'var(--gold)'};color:${fs.color || '#fde68a'}">${this._esc(fs.grade)} · ${fs.score}/100</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:11px;">
          <span class="throughput-pill">门人心境 ${fs.moodBonus >= 0 ? `+${fs.moodBonus}` : fs.moodBonus}</span>
          <span class="throughput-pill">商队优待 ${carPct >= 0 ? `+${carPct}%` : `${carPct}%`}</span>
        </div>
      </div>
      ${breakdownHtml ? `<div class="fengshui-chips">${breakdownHtml}</div>` : ''}
      ${fs.tips?.[0] ? `<div class="fengshui-tip">风水指点：${this._esc(fs.tips[0])}</div>` : ''}
    `;
    return card;
  }

  // ===== v6.0.0 万妖录 · 图形化妖魔与首领图鉴（含动态舞台、四维属性条与完整掉落物/爆率公示） =====
  _renderBestiaryBody(bodyEl) {
    renderIllustratedBestiaryCodex(this, bodyEl);
  }

  _renderBestiaryBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const loreMap = Config.BESTIARY_LORE || {};
    const entries = Object.values(loreMap);
    const killsMap = g.bestiaryKills || {};
    const discovered = entries.filter(e => (killsMap[e.id] || 0) > 0).length;
    const totalKills = Object.values(killsMap).reduce((s, n) => s + (Number(n) || 0), 0);

    const bar = document.createElement('div');
    bar.className = 'recipe-filter-bar';
    bar.innerHTML = `<span style="font-size:12px;"><b>万象妖魔图鉴</b> · 已收录 <b style="color:var(--gold)">${discovered}/${entries.length}</b> 种 · 累计讨伐 <b style="color:var(--neon-cyan)">${totalKills}</b> 只</span>`;
    const filtWrap = document.createElement('div');
    filtWrap.style.cssText = 'display:flex;gap:5px;';
    for (const [fid, flbl] of [['all', '全部'], ['seen', '已收录'], ['unseen', '未遭遇']]) {
      const fb = document.createElement('button');
      fb.className = `btn-sm ${this.bestiaryFilter === fid ? 'btn-primary' : 'btn-secondary'}`;
      fb.textContent = flbl;
      fb.addEventListener('click', () => {
        this.bestiaryFilter = fid;
        g.audio.play('click');
        this.renderModal();
      });
      filtWrap.appendChild(fb);
    }
    bar.appendChild(filtWrap);
    bodyEl.appendChild(bar);

    const list = entries.filter(e => {
      const k = killsMap[e.id] || 0;
      if (this.bestiaryFilter === 'seen') return k > 0 || !!g._devGodMode;
      if (this.bestiaryFilter === 'unseen') return k <= 0 && !g._devGodMode;
      return true;
    });

    const grid = document.createElement('div');
    grid.className = 'bestiary-grid';
    for (const e of list) {
      const kills = Math.max(0, Math.floor(killsMap[e.id] || 0));
      const seen = kills > 0 || !!g._devGodMode;
      const sprUrl = g.sprites?.getUnitDataUrl?.(e.id);
      const stars = ''.repeat(Math.max(1, Math.min(5, e.danger || 1)));
      const card = document.createElement('div');
      card.className = `bestiary-card ${seen ? '' : 'undiscovered'}`;
      card.innerHTML = `
        <div class="bestiary-head">
          <div class="bestiary-sprite-box ${seen ? '' : 'sil'}">
            ${sprUrl ? `<img src="${sprUrl}" alt="" draggable="false" />` : '<span></span>'}
          </div>
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
              <b style="color:${seen ? '#fff4d8' : '#94a3b8'};font-size:13px;">${seen ? this._esc(e.name) : '???（未遭遇）'}</b>
              <span class="badge-tag">${seen ? `讨伐 ${kills}` : '未收录'}</span>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:2px;">
              <span style="font-size:10.5px;color:var(--text-muted);">${this._esc(e.habitat || '灵域荒野')}</span>
              <span class="bestiary-stars" title="危险评级">${stars}</span>
            </div>
          </div>
        </div>
        ${seen ? `
          <div class="bestiary-lore">${this._esc(e.lore || '')}</div>
          <div class="bestiary-meta">
            <span class="bestiary-weak">破敌：${this._esc(e.weakness || '')}</span>
          </div>
          <div style="font-size:10.5px;color:#fde68a;">掉落：${this._esc(e.lootDesc || '灵石与战利品')}</div>
        ` : `
          <div class="bestiary-lore">尚未在实战中斩获此魔。前往【${this._esc(e.habitat || '外域')}】讨伐 1 只即可解锁完整志异、弱点与掉落图鉴！</div>
        `}
      `;
      grid.appendChild(card);
    }
    bodyEl.appendChild(grid);
  }

  // ===== v3.7.0 万象录 · 山海物产图鉴（139 项原创物产 7 大分组 + 16×16 专属像素图标 + 已拥有进度） =====
  _renderPastoralCodexBody(bodyEl) {
    const g = this.game;
    const inv = g.inv || {};
    const discoveredMap = g.stats?.pastoralDiscovered || {};
    const ledgerSet = new Set();
    for (const lot of g.farmEconomy?.ledger || []) if (lot?.itemId) ledgerSet.add(lot.itemId);
    for (const lot of g.farmEconomy?.shippingBin || []) if (lot?.itemId) ledgerSet.add(lot.itemId);

    const isOwned = (id) => Math.floor(inv[id] || 0) > 0 || Boolean(discoveredMap[id]) || ledgerSet.has(id);

    const groups = [
      { id: 'crop', label: '作物', title: '四季作物、灵种与灵肥', color: '#64b357', ids: [] },
      { id: 'forage', label: '采集', title: '四季山野采集与树蜜', color: '#3eb89a', ids: [] },
      { id: 'ranch', label: '牧场', title: '牧场灵禽灵畜物产', color: '#e0a038', ids: [] },
      { id: 'artisan', label: '工坊', title: '工坊精加工品', color: '#d4a652', ids: [] },
      { id: 'fish', label: '灵鱼', title: '四季全水域灵鱼与水产', color: '#5a9be0', ids: [] },
      { id: 'gem_relic', label: '宝石古物', title: '地脉宝石、晶簇与上古古物', color: '#a572cf', ids: [] },
      { id: 'dish', label: '仙膳', title: '田园仙膳增益料理', color: '#d9534f', ids: [] },
    ];
    const byId = Object.fromEntries(groups.map(gr => [gr.id, gr]));
    const ranchSet = new Set([
      'spirit_egg', 'gold_spirit_egg', 'duck_egg', 'duck_feather',
      'spirit_milk', 'large_spirit_milk', 'goat_milk', 'spirit_wool',
      'rabbit_foot', 'fish_roe',
    ]);
    const cropIds = [];
    const fertIds = [];
    const seedIds = [];
    for (const id of Object.keys(PASTORAL_ITEMS)) {
      if (Object.hasOwn(PASTORAL_CROPS, id)) cropIds.push(id);
      else if (id.startsWith('fert_')) fertIds.push(id);
      else if (id.startsWith('seed_')) seedIds.push(id);
      else if (ranchSet.has(id)) byId.ranch.ids.push(id);
      else if (id.startsWith('artisan_')) byId.artisan.ids.push(id);
      else if (id.startsWith('fish_')) byId.fish.ids.push(id);
      else if (id.startsWith('gem_') || id.startsWith('geode_') || id.startsWith('relic_')) byId.gem_relic.ids.push(id);
      else if (id.startsWith('dish_')) byId.dish.ids.push(id);
      else byId.forage.ids.push(id);
    }
    byId.crop.ids.push(...cropIds, ...fertIds, ...seedIds);

    const allIds = groups.flatMap(gr => gr.ids);
    const totalOwned = allIds.filter(isOwned).length;
    const totalPct = allIds.length ? Math.round((totalOwned / allIds.length) * 100) : 0;

    if (this.pastoralCodexGroup !== 'all' && !byId[this.pastoralCodexGroup]) {
      this.pastoralCodexGroup = 'all';
    }

    // v3.7.1 极简收藏网格（52×52 像素格）+ 右侧固定详情卡
    const headerBox = document.createElement('div');
    headerBox.className = 'cz-codex-head';
    headerBox.dataset.pastoralCodexHeader = '1';
    headerBox.innerHTML = `
      <div class="cz-codex-head-row">
        <span class="cz-codex-title">山海田园物产大全</span>
        <span class="cz-codex-count num">已拥有 ${totalOwned} / ${allIds.length}<small> · ${totalPct}%</small></span>
      </div>
      <div class="cz-bar xp"><i style="width:${totalPct}%"></i></div>
    `;
    bodyEl.appendChild(headerBox);

    const filterRow = document.createElement('div');
    filterRow.className = 'cz-toolbar';
    const groupBtns = document.createElement('div');
    groupBtns.className = 'cz-seg';

    const makeFilterBtn = (gid, labelTxt, countTxt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.pastoralGroupBtn = gid;
      btn.className = `cz-seg-btn${this.pastoralCodexGroup === gid ? ' active' : ''}`;
      btn.innerHTML = `${this._esc(labelTxt)}<small>${this._esc(countTxt)}</small>`;
      btn.addEventListener('click', () => {
        this.pastoralCodexGroup = gid;
        g.audio?.play?.('click');
        this.renderModal();
      });
      return btn;
    };
    groupBtns.appendChild(makeFilterBtn('all', '全部', `${totalOwned}/${allIds.length}`));
    for (const gr of groups) {
      const ownedInGr = gr.ids.filter(isOwned).length;
      groupBtns.appendChild(makeFilterBtn(gr.id, gr.label, `${ownedInGr}/${gr.ids.length}`));
    }

    const ownedToggle = document.createElement('button');
    ownedToggle.type = 'button';
    ownedToggle.dataset.pastoralOwnedToggle = '1';
    ownedToggle.className = 'cz-btn sm';
    ownedToggle.setAttribute('aria-pressed', String(!!this.pastoralCodexOwnedOnly));
    ownedToggle.textContent = this.pastoralCodexOwnedOnly ? '仅看已拥有' : '显示全部';
    ownedToggle.addEventListener('click', () => {
      this.pastoralCodexOwnedOnly = !this.pastoralCodexOwnedOnly;
      g.audio?.play?.('click');
      this.renderModal();
    });
    filterRow.append(groupBtns, ownedToggle);
    bodyEl.appendChild(filterRow);

    const visibleGroups = this.pastoralCodexGroup === 'all' ? groups : [byId[this.pastoralCodexGroup]];
    const visibleIds = visibleGroups.flatMap(gr => (this.pastoralCodexOwnedOnly ? gr.ids.filter(isOwned) : gr.ids));
    if (visibleIds.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inv2-empty-state';
      empty.textContent = '当前筛选条件下暂未拥有对应物产，切换「显示全部」可浏览完整图鉴。';
      bodyEl.appendChild(empty);
      return;
    }
    if (!this.pastoralCodexSelected || !visibleIds.includes(this.pastoralCodexSelected)) {
      this.pastoralCodexSelected = visibleIds.find(isOwned) || visibleIds[0];
    }

    const groupOf = (id) => groups.find(gr => gr.ids.includes(id)) || null;
    const sourceOf = (id, gr) => {
      if (id.startsWith('seed_')) return '青云灵市采购，或作物留种';
      if (id.startsWith('fert_')) return '青云灵市采购，或工坊调配';
      if (id.startsWith('geode_')) return '矿洞开采掉落，背包中砸开得宝石古物';
      if (id.startsWith('gem_')) return '矿洞开采，或砸开晶簇';
      if (id.startsWith('relic_')) return '砸开晶簇、挖掘遗迹';
      switch (gr?.id) {
        case 'crop': return '播种灵田，成熟后收获';
        case 'forage': return '四季山野采集';
        case 'ranch': return '牧场饲养灵禽灵畜';
        case 'artisan': return '投入工坊机器精加工';
        case 'fish': return '水域垂钓';
        case 'dish': return '灶台烹饪仙膳';
        default: return '游历山海获取';
      }
    };

    const shell = document.createElement('div');
    shell.className = 'cz-md cz-md-codex';
    const gridCol = document.createElement('div');
    gridCol.className = 'cz-md-list cz-codex-grid-col';
    const detail = document.createElement('aside');
    detail.className = 'cz-md-detail cz-detail';
    detail.dataset.pastoralDetail = '1';
    const cellEls = new Map();

    const renderDetail = (id) => {
      const def = PASTORAL_ITEMS[id] || ITEMS[id];
      if (!def) { detail.innerHTML = '<div class="cz-empty">将鼠标移到左侧图标上查看详情</div>'; return; }
      const gr = groupOf(id);
      const qty = Math.floor(inv[id] || 0);
      const owned = isOwned(id);
      const cropDef = PASTORAL_CROPS[id] || (def.crop ? PASTORAL_CROPS[def.crop] : null);
      const seasons = Array.isArray(def.seasons) && def.seasons.length ? def.seasons : (cropDef?.seasons || null);
      const buffDef = Object.hasOwn(PASTORAL_DISH_BUFFS, id) ? PASTORAL_DISH_BUFFS[id] : null;
      const isGeode = Boolean(def.isGeode || Object.hasOwn(GEODE_LOOT_TABLES, id));
      const rows = [];
      rows.push(['状态', qty > 0 ? `持有 ${qty}` : owned ? '已收录' : '<span class="cz-muted">未获取</span>']);
      if (def.price > 0) rows.push(['估值', `${def.price}<small> 币</small>`]);
      if (seasons && seasons.length) rows.push(['季节', seasons.length >= 4 ? '全季' : seasons.map(s => SEASON_CN[s] || s).join('/')]);
      if (cropDef?.regrowTime) rows.push(['复收', `采后每 ${Math.round(cropDef.regrowTime)} 秒再熟`]);
      if (buffDef) rows.push(['食用增益', `${this._esc(buffDef.name)} · ${buffDef.durationSec} 秒`]);
      if (isGeode) rows.push(['用法', '在背包中砸开']);
      rows.push(['获取', sourceOf(id, gr)]);
      detail.innerHTML = `
        <div class="cz-detail-hero">
          <div class="cz-detail-icon${owned ? '' : ' unowned'}">${this._pxIconHtml(id, '', 'px-icon-lg')}</div>
          <div class="cz-detail-title">
            <div class="cz-detail-name">${this._esc(def.name)}</div>
            <div class="cz-detail-sub">${this._esc(gr ? `${gr.label} · ${gr.title}` : '山海物产')}</div>
          </div>
        </div>
        <p class="cz-detail-desc">${this._esc(this._cleanUiText(def.desc || '山海田园物产。'))}</p>
        <div class="cz-kv">${rows.map(([k, v]) => `<div class="cz-kv-row"><span class="cz-k">${k}</span><span class="cz-v">${v}</span></div>`).join('')}</div>
      `;
    };
    const select = (id) => {
      cellEls.get(this.pastoralCodexSelected)?.classList.remove('selected');
      this.pastoralCodexSelected = id;
      cellEls.get(id)?.classList.add('selected');
      renderDetail(id);
    };

    for (const gr of visibleGroups) {
      const ownedInGr = gr.ids.filter(isOwned).length;
      const list = this.pastoralCodexOwnedOnly ? gr.ids.filter(isOwned) : gr.ids;
      if (list.length === 0) continue;
      const sec = document.createElement('section');
      sec.className = 'cz-codex-sec';
      sec.dataset.pastoralGroup = gr.id;
      const lbl = document.createElement('div');
      lbl.className = 'cz-group-label';
      lbl.innerHTML = `<span>${this._esc(gr.label)}<small> · ${this._esc(gr.title)}</small></span><span class="cz-group-count">${ownedInGr}/${gr.ids.length}</span>`;
      sec.appendChild(lbl);
      const grid = document.createElement('div');
      grid.className = 'cz-icon-grid';
      for (const id of list) {
        const def = PASTORAL_ITEMS[id] || ITEMS[id];
        if (!def) continue;
        const qty = Math.floor(inv[id] || 0);
        const owned = isOwned(id);
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `cz-icon-cell${owned ? '' : ' unowned'}${id === this.pastoralCodexSelected ? ' selected' : ''}`;
        cell.dataset.pastoralItem = id;
        cell.title = def.name;
        cell.setAttribute('aria-label', def.name);
        cell.innerHTML = `${this._pxIconHtml(id, '', 'px-icon')}${qty > 0 ? `<span class="cz-icon-qty num">${qty > 999 ? '999+' : qty}</span>` : ''}`;
        cell.addEventListener('mouseenter', () => renderDetail(id));
        cell.addEventListener('focus', () => renderDetail(id));
        cell.addEventListener('click', () => select(id));
        cellEls.set(id, cell);
        grid.appendChild(cell);
      }
      sec.appendChild(grid);
      gridCol.appendChild(sec);
    }
    gridCol.addEventListener('mouseleave', () => renderDetail(this.pastoralCodexSelected));
    renderDetail(this.pastoralCodexSelected);
    shell.append(gridCol, detail);
    bodyEl.appendChild(shell);
  }

  // ===== v2.6 程序化肉鸽秘境三主题入口窗口 =====
  _renderRealmPortalBody(bodyEl) {
    const g = this.game;
    const hardUnlocked = typeof Realm?.isHardModeUnlocked === 'function'
      ? Realm.isHardModeUnlocked(g)
      : (!!g.bossesDefeated?.boss_crystal_dragon || !!g.bossesDefeated?.crystal_dragon || !!g._devGodMode);
    if (!hardUnlocked) this.realmHardMode = false;

    const head = document.createElement('div');
    head.className = 'tree-header-bar';
    head.innerHTML = `
      <div>
        <b>肉鸽秘境试炼</b> · 每局生成 6–9 间有向岔路（战室 / 精英 / 秘宝 / 祭坛 / 五行机关 / 灵泉 / 镇守 Boss），第 3 房起可封存战利品入乾坤保险囊，自由博弈撤离或深入！
        <div style="font-size:11px;color:var(--text-muted);margin-top:3px;">当前最深纪录：<b style="color:var(--gold)">第 ${g.realmBestDepth || 0} 房</b> · 秘境阵芯库存：<b style="color:var(--neon-cyan)">${Math.floor(g.inv?.realm_core || 0)}</b></div>
      </div>
      <label class="a11y-toggle-row" style="margin:0;white-space:nowrap;" title="${hardUnlocked ? '困难模式敌人更强但高概率掉落额外秘境阵芯与沧海灵珠' : '在地脉矿洞击败【地宫古龙王】后解锁困难模式'}">
        <input id="chkRealmHard" type="checkbox" ${this.realmHardMode ? 'checked' : ''} ${hardUnlocked ? '' : 'disabled'} />
        <span>困难模式${hardUnlocked ? '' : '（需斩古龙王）'}</span>
      </label>
    `;
    head.querySelector('#chkRealmHard')?.addEventListener('change', (e) => {
      this.realmHardMode = !!e.target.checked;
      g.audio.play('click');
      this.renderModal();
    });
    bodyEl.appendChild(head);

    const fallbackThemes = [
      { id: 'sword_ruin', name: '上古剑墟秘境', icon: '', subtitle: '断剑残碑 · 寒青剑气冲霄', desc: '寒青剑气纵横的上古剑冢，盛产纯化灵石、剑雨卷轴与秘境阵芯。', bossName: '太古镇墟剑灵', lootHighlight: '纯化灵石 · 剑雨卷轴 · 秘境阵芯' },
      { id: 'cyber_vault', name: '旧世天工地库', icon: '', subtitle: '琥珀电路 · 机甲守望遗迹', desc: '封存旧纪元密钥的地下天工库，盛产芯片、机甲核心与秘境阵芯。', bossName: '玄机天枢守望核', lootHighlight: '符篆芯片 · 机甲核心 · 秘境阵芯' },
      { id: 'void_rift', name: '星海虚空裂隙', icon: '', subtitle: '紫金星渊 · 维度法则震荡', desc: '星海撕裂的维度断层，盛产秘境阵芯、沧海灵珠与高阶法诀。', bossName: '星渊裂界魔主', lootHighlight: '秘境阵芯 · 沧海灵珠 · 星海卷轴' },
    ];
    const themes = Realm?.REALM_THEMES ? Object.values(Realm.REALM_THEMES) : fallbackThemes;

    const grid = document.createElement('div');
    grid.className = 'realm-portal-grid';
    for (const th of themes) {
      const check = typeof Realm?.canEnterSecretRealm === 'function'
        ? Realm.canEnterSecretRealm(g, th.id, { hardMode: this.realmHardMode })
        : { ok: (g.player?.realm || 0) >= 1 || !!g._devGodMode, reason: '需突破至筑基期开启' };
      const card = document.createElement('div');
      card.className = `realm-portal-card theme-${th.id}`;
      card.innerHTML = `
        <div class="realm-portal-head">
          <span>${this._esc(th.name)}</span>
          <span class="badge-tag">${this.realmHardMode ? '困难' : '常规'}</span>
        </div>
        <div style="font-size:11.5px;color:${th.accent || 'var(--neon-cyan)'};font-weight:700;">${this._esc(th.subtitle || '')}</div>
        <div class="item-card-desc">${this._esc(th.desc || '')}</div>
        <div style="font-size:11px;color:#fda4af;">镇守首领：<b>${this._esc(th.bossName || '秘境镇守者')}</b></div>
        <div style="font-size:11px;color:#fde68a;">核心产出：${this._esc(th.lootHighlight || '秘境阵芯')}</div>
      `;
      const btn = document.createElement('button');
      if (!check.ok) {
        btn.className = 'btn-secondary btn-sm';
        btn.disabled = true;
        btn.textContent = `${check.reason || '尚未达到进入条件'}`;
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.textContent = `踏入【${th.shortName || th.name}】`;
        btn.addEventListener('click', () => {
          if (typeof g.enterSecretRealm === 'function') {
            this.closeModal();
            g.enterSecretRealm(th.id, { hardMode: this.realmHardMode });
          } else if (typeof Realm?.enterSecretRealm === 'function') {
            this.closeModal();
            Realm.enterSecretRealm(g, th.id, { hardMode: this.realmHardMode });
          } else {
            g.toast('秘境古阵引擎尚未就绪，请稍候片刻！', 'warn');
          }
        });
      }
      card.appendChild(btn);
      grid.appendChild(card);
    }
    bodyEl.appendChild(grid);
  }

  // ===== v2.6 来访实体行商车队交易窗口 =====
  _renderCaravanBody(bodyEl) {
    const g = this.game;
    const cv = typeof Strategy.getVisitingCaravan === 'function'
      ? Strategy.getVisitingCaravan(g)
      : (g.visitingCaravan?.active ? g.visitingCaravan : null);
    if (!cv) {
      bodyEl.innerHTML = '<div class="panel-box"><p style="color:var(--text-muted)">当前暂无行商车队停驻宗门广场。每 3–5 个游戏日车队将慕宗门风水之名造访，并带来 3 件限定稀珍与高价收购单！</p></div>';
      return;
    }

    const head = document.createElement('div');
    head.className = 'fengshui-card';
    head.innerHTML = `
      <div class="fengshui-head">
        <div>
          <b style="font-size:14px;color:var(--gold)">${this._esc(cv.name)}</b>
          <span style="margin-left:8px;font-size:12px;color:#a7f3d0;">领队：${this._esc(cv.leaderName || '行商特使')}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="throughput-pill">停驻至 ${cv.departHour || 22}:00</span>
          <span class="throughput-pill">风水 ${this._esc(cv.fengshuiGrade || '吉')}${cv.discountPct > 0 ? ` · 享 ${cv.discountPct}% 折扣` : ''}</span>
          <span class="throughput-pill">灵币 ${Math.floor(g.inv?.credits || 0)}</span>
        </div>
      </div>
      <div class="fengshui-tip">「${this._esc(cv.greeting || '贵宗气象非凡，快来看看车队带来的三件稀珍吧！')}」</div>
    `;
    bodyEl.appendChild(head);

    const grid = document.createElement('div');
    grid.className = 'card-grid';
    for (const offer of (cv.offers || [])) {
      const sold = !!offer.bought || (offer.stock ?? 1) <= 0;
      const canBuy = !sold && (g.inv?.credits || 0) >= offer.price;
      const card = document.createElement('div');
      card.className = `item-card ${sold ? 'locked' : 'unlocked'}`;
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._pxIconHtml(offer.itemId, offer.icon || '', 'px-icon')} ${this._esc(offer.itemName)} ×${offer.qty}</span>
          <span class="badge-tag">${this._esc(offer.tag || '限定稀珍')}</span>
        </div>
        <div class="item-card-desc">${this._esc(offer.desc || '')}</div>
        <div class="cost-row">
          <span class="${canBuy ? 'cost-chip-ok' : 'cost-chip-lack'}">${offer.price} 灵币${offer.origPrice > offer.price ? ` (原价 ${offer.origPrice})` : ''}</span>
        </div>
      `;
      const btn = document.createElement('button');
      if (sold) {
        btn.className = 'btn-secondary btn-sm';
        btn.disabled = true;
        btn.textContent = '[已成] 已购入';
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.disabled = !canBuy;
        btn.textContent = canBuy ? `抢购 (${offer.price}币)` : `灵币不足 (${offer.price}币)`;
        btn.addEventListener('click', () => {
          Strategy.buyCaravanOffer?.(g, offer.id);
          this.renderModal();
        });
      }
      card.appendChild(btn);
      grid.appendChild(card);
    }

    if (cv.buyback) {
      const bb = cv.buyback;
      const have = Math.floor(g.inv?.[bb.itemId] || 0);
      const canDeliver = !bb.completed && have >= bb.qty;
      const card = document.createElement('div');
      card.className = `item-card ${bb.completed ? 'locked' : 'active-card'}`;
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._pxIconHtml(bb.itemId, ITEMS[bb.itemId]?.icon || '', 'px-icon')} 急购：${this._esc(bb.itemName)} ×${bb.qty}</span>
          <span class="badge-tag" style="color:var(--gold)">高价收购单</span>
        </div>
        <div class="item-card-desc">车队愿以超高溢价收购此宗门特产！交付即得 <b>+${bb.rewardCredits} 灵币</b>、<b>+${bb.rewardScience} 科研</b> 与 <b>+12 宗门声望</b>！</div>
        <div class="cost-row">
          <span class="${canDeliver ? 'cost-chip-ok' : 'cost-chip-lack'}">当前库存 ${have}/${bb.qty}</span>
        </div>
      `;
      const btn = document.createElement('button');
      if (bb.completed) {
        btn.className = 'btn-secondary btn-sm';
        btn.disabled = true;
        btn.textContent = '[已成] 已交货结清';
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.disabled = !canDeliver;
        btn.textContent = canDeliver ? `交付换取 +${bb.rewardCredits}币` : `库存不足 (${have}/${bb.qty})`;
        btn.addEventListener('click', () => {
          Strategy.fulfillCaravanBuyback?.(g);
          this.renderModal();
        });
      }
      card.appendChild(btn);
      grid.appendChild(card);
    }
    bodyEl.appendChild(grid);
  }

  // ===== v3.3.0 极简可选 FPS 与渲染后端遥测微标（默认关闭，不占主视野） =====
  updateFpsBadge(force = false) {
    const g = this.game;
    const show = Boolean(g?.a11y?.showFps);
    if (!show) {
      if (this._fpsBadgeEl) this._fpsBadgeEl.style.display = 'none';
      return;
    }
    if (!this._fpsBadgeEl) {
      const el = document.createElement('div');
      el.dataset.hud = 'perf-fps';
      el.className = 'perf-fps-badge mono';
      el.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:18;pointer-events:none;font-family:Consolas,monospace;font-size:11px;line-height:1.2;padding:3px 8px;border-radius:4px;background:rgba(20,24,32,0.84);border:1px solid rgba(255,255,255,0.10);color:#9aa6b8;letter-spacing:0.2px;';
      document.body.appendChild(el);
      this._fpsBadgeEl = el;
    }
    this._fpsBadgeEl.style.display = 'block';
    const st = typeof g.getPerfStats === 'function'
      ? g.getPerfStats()
      : { fps: 60, renderMs: 0, backend: 'Canvas2D' };
    const text = `${st.fps} FPS · ${Number(st.renderMs || 0).toFixed(1)}ms · ${st.backend}`;
    if (force || this._fpsBadgeEl.textContent !== text) {
      this._fpsBadgeEl.textContent = text;
    }
  }

  // ===== 统一可关闭操作与键位学习指南浮层（[?] 或点击底部「指南 ?」） =====
  toggleHotkeyOverlay(forceState = null) {
    const el = document.getElementById('hotkeyOverlay');
    if (!el) return;
    const next = forceState === null ? !this.hotkeyOverlayOpen : !!forceState;
    this.hotkeyOverlayOpen = next;
    el.classList.toggle('hidden', !next);
    if (!next) return;
    this.game.audio?.play?.('click');
    const body = document.getElementById('hotkeySheetBody');
    if (!body) return;
    const realmIdx = Math.max(0, Math.floor(Number(this.game?.player?.realm) || 0));
    const rpUnlocked = typeof RealmPowers.isAnyPowerUnlocked === 'function'
      ? RealmPowers.isAnyPowerUnlocked(this.game)
      : (realmIdx >= 3);
    const sfUnlocked = realmIdx >= 4;
    const mv = this._getMoveKeysSummary();
    const kDodge = this._getKeybindLabel('dodge', 'Space');
    const kWheel = this._getKeybindLabel('wheel', 'Q');
    const kInteract = this._getKeybindLabel('interact', 'F');
    const kScroll = this._getKeybindLabel('scroll', 'E');
    const kChar = this._getKeybindLabel('character', 'U');
    const kColony = this._getKeybindLabel('colony', 'P');
    const kTech = this._getKeybindLabel('tech', 'K');
    const kMap = this._getKeybindLabel('worldmap', 'M');
    const kSet = this._getKeybindLabel('settings', 'G');

    const coreGroups = [
      {
        title: '一、移动 · 采集 · 种田（开荒必会）',
        items: [
          [`${mv} / 方向键`, '控制掌门移动'],
          ['1 - 0 / 滚轮', '切换底部快捷栏（剑 / 矿镐 / 伐木斧 / 灵锄 / 种子）'],
          ['鼠标左键', '使用当前手持工具砍树、采矿、开垦、播种或挥剑'],
          [kInteract, '与门人、游商、宝箱或丹灶等设施交互'],
          [kDodge, '闪避翻滚（垂钓时按住收杆）'],
        ],
      },
      {
        title: '二、宗门营造与门人分工',
        items: [
          ['B', '打开 / 关闭营造面板（建篝火、弟子居、划区与框选指令）'],
          ['R / 右键', '放置建筑时旋转朝向 [R]，右键或 [Esc] 取消放置'],
          [kColony, '打开门人总览（查看门人状态，可一键「智能推荐分工」）'],
          ['点击门人或建筑', '左下角弹出精巧检视小卡；点击空地自动收起，悬停看地形'],
          ['Ctrl + 滚轮', '拉近或拉远灵域视野缩放'],
        ],
      },
      {
        title: '三、背包 · 存档 · 系统',
        items: [
          [`${kScroll} / ${kChar}`, '打开随身背包 [E] 或掌门个人属性装备 [U]'],
          ['F5 / F8', '快速保存 [F5] · 快速读取 [F8]'],
          ['Esc', '关闭当前窗口，或打开暂停与存读档菜单'],
          ['? / 底部指南钮', '随时开关本操作学习指南，所有键位均支持自定义修改'],
        ],
      },
    ];

    const advGroups = [
      {
        title: '进阶 · 战斗 · 轮盘与神通',
        items: [
          ['鼠标右键 / Shift', '右键疾步冲刺 · 按住 Shift 潜行降噪'],
          [`${kWheel} (点按 / 长按)`, '点按施放灵兽绝技 · 长按唤出 8 扇区快捷轮盘'],
          [rpUnlocked ? 'R / Shift+R' : 'R', rpUnlocked ? '施放境界神通 [R] · 坐骑骑乘 [Shift+R]' : '坐骑骑乘/下马（筑基期解锁 [R] 境界神通）'],
          ...(sfUnlocked ? [['V / Shift+V', '金丹御剑凌波 [V] · 青云灵市 [Shift+V]']] : []),
          ['C / F3 / Tab', '天工超频 [C] · 物流视图 [F3] · 统筹视角 [Tab]'],
        ],
      },
      {
        title: '进阶 · 卷轴直达快捷键',
        items: [
          [`I / V / ${kTech} / ${kMap}`, '制作 [I] · 灵市 [V] · 演化树 [K] · 九州星图 [M]'],
          [`${kSet} / H / J`, '设置 [G] · 万象录 [H] · 成就墙 [J]'],
          ['Z / X / C (战时)', '攻城军令：跟随 / 冲锋破门 / 固守阵线'],
        ],
      },
      {
        title: `手柄操控 (${this.game._gpState?.connected ? '已连接' : '即插即用'})`,
        items: [
          ['左摇杆', '移动角色与走位'],
          ['A / B', '智能交互或攻击 · 冲刺或关闭窗口'],
          ['X / Y', `打开背包卷轴 [${kScroll}] · 释放灵兽绝技 [${kWheel}]`],
          ['LB / RB / Start', '切换快捷栏槽位 · 暂停或继续'],
        ],
      },
    ];

    const renderGroup = (grp) => `
      <div class="hotkey-group">
        <div class="hotkey-group-title">${this._esc(grp.title)}</div>
        ${grp.items.map(([k, d]) => `<div class="hotkey-item"><kbd>${this._esc(k)}</kbd><span>${this._esc(d)}</span></div>`).join('')}
      </div>
    `;

    const showAdv = !!this._hotkeyShowAdvanced;
    body.innerHTML = `
      <div class="hk-intro-banner">
        初入灵域只需先掌握下方三组<b>核心操作</b>即可畅玩；随着宗门建设，其余高阶界面与快捷键会逐步自然显现。点击右上角 <b>×</b> 或按 <b>Esc / ?</b> 随时关闭。
      </div>
      <div class="hk-grid">${coreGroups.map(renderGroup).join('')}</div>
      ${showAdv ? `<div class="hk-grid">${advGroups.map(renderGroup).join('')}</div>` : ''}
      <div class="hotkey-sheet-foot">
        <div class="hotkey-foot-left">
          <button type="button" id="btnHotkeyToggleAdv" class="btn-secondary btn-sm">${showAdv ? '收起进阶与手柄键位' : '展开进阶与手柄键位'}</button>
          <button type="button" id="btnHotkeyToggleCard" class="btn-secondary btn-sm">${this._controlsCardDismissed ? '恢复左上操作速览卡' : '隐藏左上操作速览卡'}</button>
        </div>
        <div class="hotkey-foot-right">
          <button type="button" id="btnHotkeyOpenRebind" class="btn-secondary btn-sm">自定义修改键位</button>
          <button type="button" id="btnHotkeyDone" class="btn-primary btn-sm">我知道了 · 关闭</button>
        </div>
      </div>
    `;
    body.querySelector('#btnHotkeyToggleAdv')?.addEventListener('click', () => {
      this._hotkeyShowAdvanced = !this._hotkeyShowAdvanced;
      this.toggleHotkeyOverlay(true);
    });
    body.querySelector('#btnHotkeyToggleCard')?.addEventListener('click', () => {
      this.setControlsCardDismissed(!this._controlsCardDismissed, { toast: true });
      this.toggleHotkeyOverlay(true);
    });
    body.querySelector('#btnHotkeyOpenRebind')?.addEventListener('click', () => {
      this.toggleHotkeyOverlay(false);
      this.openModal('oracle', 'keybinds', { bypassLock: true });
    });
    body.querySelector('#btnHotkeyDone')?.addEventListener('click', () => {
      this.toggleHotkeyOverlay(false);
    });
  }

  showCosmicRelicModal() {
    const g = this.game;
    const pending = g.cosmos?.pendingRelicChoices;
    if (!Array.isArray(pending) || pending.length === 0) return;
    if (this.currentModal) this.closeModal();
    this._relicModalOpen = true;
    const catalog = Cosmos.COSMIC_RELICS || {};
    document.getElementById('evBadge').textContent = '诸天破界 · 永久遗物仪式';
    document.getElementById('evTitle').textContent = '择一铭刻 · 诸天大道遗物';
    document.getElementById('evDesc').textContent = '宇宙星轨为掌门洞开！从下方三枚永恒诸天遗物中择一铭刻，其伟力将永久贯通地面产线、宗门修为与深空星舰舰队！';
    const box = document.getElementById('evChoices');
    box.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'relic-ceremony-grid';
    for (const entry of pending.slice(0, 3)) {
      const rId = typeof entry === 'string' ? entry : entry?.id;
      const def = catalog[rId] || (typeof entry === 'object' ? entry : { id: rId, name: rId, icon: '', desc: '永久增强宗门综合实力。' });
      const card = document.createElement('div');
      card.className = 'relic-choice-card';
      card.innerHTML = `
        <div class="relic-choice-icon">${def.icon || ''}</div>
        <div class="relic-choice-name">${this._esc(def.name || rId)}</div>
        <div class="relic-choice-desc">${this._esc(def.desc || '')}</div>
        <button type="button" class="btn-primary btn-sm" style="width:100%;">铭刻此遗物</button>
      `;
      card.addEventListener('click', () => {
        if (typeof Cosmos.pickCosmicRelic === 'function') {
          Cosmos.pickCosmicRelic(g, rId);
        } else {
          if (!Array.isArray(g.cosmos.relics)) g.cosmos.relics = [];
          if (!g.cosmos.relics.includes(rId)) g.cosmos.relics.push(rId);
          g.cosmos.pendingRelicChoices = [];
        }
        this._relicModalOpen = false;
        document.getElementById('eventModalBackdrop')?.classList.add('hidden');
        g.audio.play('gong');
        this.updateHud();
      });
      grid.appendChild(card);
    }
    box.appendChild(grid);
    document.getElementById('eventModalBackdrop')?.classList.remove('hidden');
  }

  // ===== v2.7 携带法则轮回飞升 (NG+) 择法大典弹窗 =====
  showNgPlusModal() {
    const g = this.game;
    const info = typeof Cosmos.canStartNgPlus === 'function' ? Cosmos.canStartNgPlus(g) : null;
    if (!info || !info.canAscend) {
      g.toast(info?.reason || '请先通关三阶段【万界归源终极试炼】解锁轮回飞升！', 'warn');
      return;
    }
    if (this.currentModal) this.closeModal();
    document.getElementById('evBadge').textContent = `诸天轮回飞升 · 迈入第 ${info.nextCycle} 世 (NG+)`;
    document.getElementById('evTitle').textContent = '择一宇宙法则 · 携法重开灵枢纪元';
    document.getElementById('evDesc').textContent = `你将保留全部妖魔图鉴、配装预设、配方收藏与 1 件核心永久遗物重回元年！请从下方 6 条宇宙法则中择一铭刻——既得通天神威与轮回称号，也背负更严苛的诸天试炼！`;
    const box = document.getElementById('evChoices');
    box.innerHTML = '';

    const grid = document.createElement('div');
    grid.className = 'ngplus-law-grid';
    for (const law of (info.availableLaws || [])) {
      const card = document.createElement('div');
      card.className = 'ngplus-law-card';
      card.style.borderColor = law.color || 'var(--gold)';
      card.innerHTML = `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
          <b style="color:${law.color || '#fde68a'};font-size:13px;">${this._esc(law.name)}</b>
          <span class="badge-tag">${this._esc(law.title)}</span>
        </div>
        <div style="font-size:11px;color:#86efac;line-height:1.4;">神威：${this._esc(law.boon)}</div>
        <div style="font-size:11px;color:#fda4af;line-height:1.4;">代价：${this._esc(law.curse)}</div>
        <button type="button" class="btn-primary btn-sm" style="margin-top:auto;">携此法则轮回转生</button>
      `;
      card.addEventListener('click', () => {
        document.getElementById('eventModalBackdrop')?.classList.add('hidden');
        if (typeof Cosmos.startNgPlusAscension === 'function') {
          Cosmos.startNgPlusAscension(g, law.id);
        }
      });
      grid.appendChild(card);
    }
    box.appendChild(grid);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn-secondary btn-sm';
    cancelBtn.style.cssText = 'margin-top:10px;width:100%;';
    cancelBtn.textContent = '暂不轮回，继续留在当前纪元探索';
    cancelBtn.addEventListener('click', () => {
      document.getElementById('eventModalBackdrop')?.classList.add('hidden');
    });
    box.appendChild(cancelBtn);
    document.getElementById('eventModalBackdrop')?.classList.remove('hidden');
  }

  showStoryEvent(ev) {
    if (this.currentModal) this.closeModal();
    document.getElementById('evBadge').textContent = ev.badge || '天道奇遇';
    document.getElementById('evTitle').textContent = ev.title;
    document.getElementById('evDesc').textContent = ev.desc;
    const box = document.getElementById('evChoices');
    box.innerHTML = '';
    for (const ch of ev.choices) {
      const btn = document.createElement('button');
      btn.className = 'event-choice-btn';
      btn.textContent = ch.label;
      btn.addEventListener('click', () => {
        document.getElementById('eventModalBackdrop').classList.add('hidden');
        this.game.activeEvent = null;
        ch.run(this.game);
        this.game.audio.play('click');
      });
      box.appendChild(btn);
    }
    document.getElementById('eventModalBackdrop').classList.remove('hidden');
  }

  _getRailcannonFireState(g, singleMega = null) {
    const pwrGen = Number(g?.power?.gen) || 0;
    const defRatio = Number(g?.power?.defenseRatio ?? g?.power?.formationRatio ?? g?.power?.ratio);
    const hasPower = pwrGen > 0 && (Number.isFinite(defRatio) ? defRatio >= 0.25 : true);
    const list = singleMega
      ? [singleMega]
      : (g?.megastructures?.structures || []).filter(m => m && m.kind === 'orbital_railcannon' && m.commissioned === true && Number(m.hp) > 0);
    const maxCharge = list.reduce((mx, m) => Math.max(mx, Number(m.charge) || 0), 0);
    const chargePct = Math.min(100, Math.max(0, Math.floor(maxCharge)));
    const canFire = list.length > 0 && hasPower && maxCharge >= 99.99;
    return { count: list.length, hasPower, chargePct, canFire };
  }

  // ===== v3.0.0 第五境：HUD 条件微条（移山敕令 / 战车驾驶 / 宇宙临凡 / 天机袭击，Day-1 严格隐藏） =====
  _updateV30HudStrips() {
    const g = this.game;
    const onSurface = g.running && g.activeLayer === 'surface';

    // 1) 宇宙舰队临凡 / 天外升维战况条
    const odEl = document.getElementById('orbitalDescentRibbon');
    if (odEl) {
      const odActive = onSurface && !!OrbitalDescent.isOrbitalDescentActive?.(g);
      const offAct = onSurface && g.raidDirector?.activeOffworld?.status === 'active' ? g.raidDirector.activeOffworld : null;
      if (odActive) {
        const info = OrbitalDescent.getOrbitalDescentHudInfo?.(g) || {};
        const phaseTxt = info.phase === 'climax' ? '终末决战' : info.phase === 'engagement' ? '星海交锋' : info.phase === 'aftermath' ? '残骸扫荡' : '临凡逼近';
        const strikeTxt = info.incomingStrikes > 0 ? ` · 光矛锁定 ${info.nextStrikeEta}s` : '';
        const podTxt = info.incomingDropPods > 0 ? ` · 空投×${info.incomingDropPods}` : '';
        const rcState = this._getRailcannonFireState(g);
        const sig = `od:${info.enemyShipCount}:${info.totalEnemyHp}:${info.totalEnemyShield}:${info.incomingStrikes}:${info.nextStrikeEta}:${info.incomingDropPods}:${info.railcannonCount}:${info.domeCount}:${phaseTxt}:${rcState.hasPower ? 1 : 0}:${rcState.chargePct}`;
        if (this._lastOrbitalRibbonSig !== sig) {
          this._lastOrbitalRibbonSig = sig;
          odEl.innerHTML = '';
          const txt = document.createElement('span');
          txt.innerHTML = `<b>${this._esc(info.primaryEnemyName || '星海母舰临凡')}</b> (${phaseTxt}) · 敌舰×${this._safeInt(info.enemyShipCount, 0)} · 舰体 ${this._safeInt(info.totalEnemyHp, 0)}/${this._safeInt(info.totalEnemyMaxHp, 1)}${info.totalEnemyMaxShield > 0 ? ` · 盾 ${this._safeInt(info.totalEnemyShield, 0)}` : ''}${strikeTxt}${podTxt}`;
          odEl.appendChild(txt);
          if (info.railcannonCount > 0 && info.enemyShipCount > 0) {
            const fireBtn = document.createElement('button');
            fireBtn.type = 'button';
            fireBtn.className = rcState.canFire ? 'btn-mini btn-cyan' : 'btn-mini btn-secondary';
            fireBtn.style.marginLeft = '8px';
            fireBtn.disabled = !rcState.canFire;
            fireBtn.textContent = !rcState.hasPower
              ? '电力不足 (需防御供电≥25%)'
              : (rcState.canFire ? `拒止炮反击 (×${info.railcannonCount})` : `拒止炮充能中 (${rcState.chargePct}%)`);
            fireBtn.addEventListener('click', () => {
              Megastructures.fireOrbitalRailcannon?.(g);
              this.updateHud();
            });
            odEl.appendChild(fireBtn);
          }
        }
        odEl.classList.remove('hidden');
      } else if (offAct) {
        const actDef = RaidDirector.OFFWORLD_ACTS?.[offAct.actId];
        const scoutHp = offAct.orbitalScout ? Math.ceil(offAct.orbitalScout.hp || 0) : 0;
        const rcState = this._getRailcannonFireState(g);
        const sig = `off:${offAct.actId}:${offAct.remaining || 0}:${scoutHp}:${rcState.hasPower ? 1 : 0}:${rcState.chargePct}`;
        if (this._lastOrbitalRibbonSig !== sig) {
          this._lastOrbitalRibbonSig = sig;
          odEl.innerHTML = '';
          const txt = document.createElement('span');
          txt.innerHTML = `<b>${this._esc(actDef?.name || offAct.name || '天外异变')}</b>${scoutHp > 0 ? ` · 侦察阵列耐久 ${scoutHp}` : ` · 剩余守卫 ${this._safeInt(offAct.remaining, 0)}`}`;
          odEl.appendChild(txt);
          if (offAct.actId === 'act2_orbital_scout' && Megastructures.hasCommissionedMegastructure?.(g, 'orbital_railcannon')) {
            const shotBtn = document.createElement('button');
            shotBtn.type = 'button';
            shotBtn.className = rcState.canFire ? 'btn-mini btn-cyan' : 'btn-mini btn-secondary';
            shotBtn.style.marginLeft = '8px';
            shotBtn.disabled = !rcState.canFire;
            shotBtn.textContent = !rcState.hasPower
              ? '电力不足 (需≥25%)'
              : (rcState.canFire ? '发射拒止炮击落' : `充能中 (${rcState.chargePct}%)`);
            shotBtn.title = rcState.canFire
              ? '发射九霄乾坤拒止巨炮击落高轨侦察阵列'
              : (!rcState.hasPower ? '灵能电网防御回路供电不足（需 gen > 0 且 ≥ 25%）' : `拒止巨炮蓄能中（当前 ${rcState.chargePct}%/100%）`);
            shotBtn.addEventListener('click', () => {
              RaidDirector.fireRailcannonAtScout?.(g);
              this.updateHud();
            });
            odEl.appendChild(shotBtn);
          }
        }
        odEl.classList.remove('hidden');
      } else {
        odEl.classList.add('hidden');
        this._lastOrbitalRibbonSig = '';
      }
    }

    // 2) 天机袭击战术预警微条
    const raidEl = document.getElementById('raidDirectorRibbon');
    if (raidEl) {
      const ar = onSurface && g.raidDirector?.activeRaid?.status === 'active' ? g.raidDirector.activeRaid : null;
      if (ar) {
        const tDef = RaidDirector.RAID_TACTICS?.[ar.tactic];
        const pendingPods = Array.isArray(ar.dropPods) ? ar.dropPods.filter(p => p && !p.landed).length : 0;
        const sig = `raid:${ar.id}:${ar.tactic}:${ar.remaining}:${pendingPods}`;
        if (this._lastRaidRibbonSig !== sig) {
          this._lastRaidRibbonSig = sig;
          raidEl.innerHTML = `<b>天机袭击 · ${this._esc(tDef?.name || ar.name || '敌袭')}</b> · 余敌 <b>${this._safeInt(ar.remaining, 0)}</b>${pendingPods > 0 ? ` · 空降舱×${pendingPods}` : ''}`;
        }
        raidEl.classList.remove('hidden');
      } else {
        raidEl.classList.add('hidden');
        this._lastRaidRibbonSig = '';
      }
    }

    // 3) 陆行战车驾驶微条（仅登车时显现）
    const vehEl = document.getElementById('vehicleHudBar');
    if (vehEl) {
      const av = onSurface && !this.currentModal ? Vehicles.getActiveVehicle?.(g) : null;
      if (av && av.stats) {
        const spd = Math.round(Math.abs(av.speed || 0));
        const hp = Math.round(av.hp ?? av.stats.hp ?? 0);
        const maxHp = Math.max(1, Math.round(av.maxHp ?? av.stats.maxHp ?? 1));
        const en = Math.round(av.energy || 0);
        const maxEn = Math.max(1, Math.round(av.maxEnergy || 1));
        const sig = `veh:${av.id}:${spd}:${hp}/${maxHp}:${en}/${maxEn}:${av.lightsOn ? 1 : 0}:${av.turretsOn ? 1 : 0}:${av.stats.turretCount || 0}`;
        if (this._lastVehicleHudSig !== sig) {
          this._lastVehicleHudSig = sig;
          vehEl.innerHTML = '';
          const infoSpan = document.createElement('span');
          infoSpan.innerHTML = `<b>${this._esc(av.name)}</b> · 速 ${spd} · 护甲 ${hp}/${maxHp} · 储能 ${en}/${maxEn}${av.stats.turretCount > 0 ? ` · 炮塔×${av.stats.turretCount}` : ''}`;
          const lightBtn = document.createElement('button');
          lightBtn.type = 'button';
          lightBtn.className = 'btn-mini';
          lightBtn.textContent = av.lightsOn ? '灯:开' : '灯:关';
          lightBtn.addEventListener('click', () => { av.lightsOn = !av.lightsOn; g.audio?.play?.('click'); this._lastVehicleHudSig = ''; this.updateHud(); });
          const turBtn = document.createElement('button');
          turBtn.type = 'button';
          turBtn.className = 'btn-mini';
          turBtn.textContent = av.turretsOn ? '炮:开' : '炮:关';
          turBtn.addEventListener('click', () => { av.turretsOn = !av.turretsOn; g.audio?.play?.('click'); this._lastVehicleHudSig = ''; this.updateHud(); });
          const garBtn = document.createElement('button');
          garBtn.type = 'button';
          garBtn.className = 'btn-mini btn-gold';
          garBtn.textContent = '车库';
          garBtn.addEventListener('click', () => this.openModal('colony', 'vehicles', { bypassLock: true }));
          const exitBtn = document.createElement('button');
          exitBtn.type = 'button';
          exitBtn.className = 'btn-mini btn-danger';
          exitBtn.textContent = '[F] 下车';
          exitBtn.addEventListener('click', () => { Vehicles.toggleBoardVehicle?.(g, av.id); this._lastVehicleHudSig = ''; this.updateHud(); });
          vehEl.append(infoSpan, lightBtn, turBtn, garBtn, exitBtn);
        }
        vehEl.classList.remove('hidden');
      } else {
        vehEl.classList.add('hidden');
        this._lastVehicleHudSig = '';
      }
    }

    // 4) 移山填海天基敕令快捷栏（严格渐进隐藏：未解锁或弹窗期间零显示）
    const edEl = document.getElementById('edictQuickbar');
    if (edEl) {
      const showEdicts = onSurface
        && !this.currentModal
        && !g.activeEvent
        && !g.npcDialogueOpen
        && !g.spaceBattle?.active
        && (
          !!g._devGodMode
          || g.isUnlocked('terraforming_edicts')
          || !!Megastructures.hasCommissionedMegastructure?.(g, 'terraforming_nexus')
          || !!g.vehicles?.orbitalShip?.stats?.isOperational
        );
      if (showEdicts) {
        const list = OrbitalDescent.getTerraformingEdicts?.(g) || [];
        const sig = list.map(e => `${e.id}:${e.unlocked ? 1 : 0}:${Math.ceil(e.cooldownRemaining || 0)}:${g.activeEdictSelection === e.id ? 1 : 0}`).join('|');
        if (this._lastEdictSig !== sig) {
          this._lastEdictSig = sig;
          edEl.innerHTML = '';
          const lbl = document.createElement('span');
          lbl.style.cssText = 'font-size:10.5px;color:#d8b4fe;font-weight:700;margin-right:2px;';
          lbl.textContent = '天基敕令';
          edEl.appendChild(lbl);
          for (const ed of list) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `edict-pill-btn ${g.activeEdictSelection === ed.id ? 'active' : ''}`;
            const cdSec = Math.ceil(ed.cooldownRemaining || 0);
            btn.disabled = !ed.unlocked && !g._devGodMode;
            btn.title = `${ed.name}：${ed.desc}${!ed.unlocked ? `\n（${ed.unlockHint || '需解锁对应巨构'}）` : ''}`;
            btn.textContent = `${ed.name}${cdSec > 0 ? ` (${cdSec}s)` : ''}`;
            btn.addEventListener('click', () => {
              if (g.activeEdictSelection === ed.id) {
                g.clearBuildSelection();
                this._lastEdictSig = '';
                this.updateHud();
              } else {
                g.selectTerraformingEdict(ed.id);
                this._lastEdictSig = '';
                this.updateHud();
              }
            });
            edEl.appendChild(btn);
          }
        }
        edEl.classList.remove('hidden');
      } else {
        edEl.classList.add('hidden');
        this._lastEdictSig = '';
      }
    }
  }

  // ===== v3.2.0 第六境：上古肉鸽秘境波次条 · 纯图标 3 选 1 赐福卡 · 濒死倒计时条 · Hold Q 零文字环形轮盘 =====
  isRiftBlessingPickerOpen() {
    const el = document.getElementById('riftBlessingOverlay');
    return !!(el && !el.classList.contains('hidden'));
  }

  pickRiftBlessingByIndex(idx) {
    const g = this.game;
    const choices = g.expeditions?.pendingChoices;
    if (!Array.isArray(choices) || idx < 0 || idx >= choices.length) return false;
    const raw = choices[idx];
    const id = typeof raw === 'string' ? raw : raw?.id;
    if (!id) return false;
    const res = Expeditions.chooseRiftBlessing?.(g, id);
    if (res?.ok !== false) {
      g.audio?.play?.('blessing_pick');
      this._lastBlessingSig = '';
      this._lastRiftRibbonSig = '';
      document.getElementById('riftBlessingOverlay')?.classList.add('hidden');
      this.updateHud();
      return true;
    }
    return false;
  }

  restartRiftExpedition(targetTier) {
    const g = this.game;
    if (!g || !g.running || !g.player) return false;
    // #25 濒死严禁靠再刷秘境自救
    if (g.player.downed || g.player.hp <= 0) {
      g.toast?.('重伤濒死状态下无法开启新一轮秘境', 'warn');
      return false;
    }
    const curTier = Math.max(1, Math.min(5, Math.floor(Number(g.expeditions?.tier) || 1)));
    const tier = Math.max(1, Math.min(5, Math.floor(Number(targetTier) || curTier)));
    // 一键续刷前无损收缴地面未拾取的秘境 Boss 爆装，避免玩家手速太快漏捡珍宝
    try { Entities.flushUncollectedLootDrops?.(g, { silent: true }); } catch (_) {}
    const res = typeof Expeditions.rematchRiftExpedition === 'function'
      ? Expeditions.rematchRiftExpedition(g, tier)
      : Expeditions.startRiftExpedition?.(g, tier);
    if (res && res.ok) {
      this._lastRiftRibbonSig = '';
      this._lastRiftVictorySig = '';
      this._lastBlessingSig = '';
      this._dismissedRiftVictoryKey = '';
      document.getElementById('riftVictoryBanner')?.classList.add('hidden');
      const toastWrap = document.getElementById('toastContainer');
      if (toastWrap && toastWrap.style.marginTop) toastWrap.style.marginTop = '';
      g.toast?.(`秘境第 ${tier} 阶再战开启！4 波试炼 + 肉鸽赐福`, 'good');
      this.updateHud();
      return true;
    }
    if (res?.message) g.toast?.(res.message, 'warn');
    return false;
  }

  _formatRiftClock(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  _updateV32Hud() {
    const g = this.game;
    const running = !!g.running;
    const sum = running ? Expeditions.getExpeditionHudSummary?.(g) : null;

    if (!running) {
      this._dismissedRiftVictoryKey = '';
    }

    // 1) 紧凑秘境波次进度条 (#riftWaveRibbon — 手感 #2 真实波次进度 + 3 分钟冲榜计时)
    const riftEl = document.getElementById('riftWaveRibbon');
    if (riftEl) {
      if (sum && sum.active) {
        const wave = Math.max(1, Math.floor(Number(sum.wave) || 1));
        const maxWaves = Math.max(1, Math.floor(Number(sum.maxWaves) || 4));
        const rem = Math.max(0, Math.floor(Number(sum.remainingEnemies ?? sum.enemiesRemaining ?? 0)));
        const blessings = Array.isArray(sum.blessings) ? sum.blessings : (Array.isArray(g.expeditions?.blessings) ? g.expeditions.blessings : []);
        const pendingCnt = Array.isArray(g.expeditions?.pendingChoices) ? g.expeditions.pendingChoices.length : 0;
        const pct = Number.isFinite(Number(sum.waveProgressPct))
          ? Math.min(100, Math.max(0, Math.round(Number(sum.waveProgressPct))))
          : (Number.isFinite(Number(sum.runProgressPct))
            ? Math.min(100, Math.max(0, Math.round(Number(sum.runProgressPct))))
            : Math.min(100, Math.max(0, Math.round(((wave - 1 + (rem === 0 ? 1 : 0)) / maxWaves) * 100))));
        const elapsedSec = Math.max(0, Math.floor(Number(sum.elapsedSec ?? sum.elapsed ?? 0)));
        const parSec = Math.max(60, Math.floor(Number(sum.parSec ?? sum.parTime ?? 180)));
        const speedBonusEligible = sum.speedBonusEligible !== undefined ? !!sum.speedBonusEligible : (elapsedSec <= parSec);
        const inCoop = !!g.multiplayer?.connected;
        const sig = `rift:${wave}/${maxWaves}:${rem}:${pct}:${elapsedSec}:${speedBonusEligible ? 1 : 0}:${pendingCnt}:${blessings.length}:${inCoop ? 1 : 0}`;
        if (this._lastRiftRibbonSig !== sig) {
          this._lastRiftRibbonSig = sig;
          riftEl.innerHTML = '';
          const badge = document.createElement('span');
          badge.className = 'rift-wave-badge';
          const statusTxt = pendingCnt > 0
            ? '选赐福'
            : (wave >= maxWaves ? `秘境魔将 · 余 ${rem}` : `余 ${rem} 敌`);
          badge.textContent = `秘境 ${wave}/${maxWaves} · ${statusTxt}`;

          const bar = document.createElement('div');
          bar.className = 'rift-wave-bar';
          bar.innerHTML = `<div class="rift-wave-fill" style="width:${pct}%;"></div>`;

          const clock = document.createElement('span');
          clock.className = 'rift-par-clock mono';
          clock.style.cssText = `font-size:11px;padding:1px 6px;border-radius:4px;background:rgba(255,255,255,0.06);color:${speedBonusEligible ? '#e2b458' : '#9aa6b8'};`;
          clock.textContent = `${this._formatRiftClock(elapsedSec)}/${this._formatRiftClock(parSec)}${speedBonusEligible ? ' · 速通加码' : ''}`;

          riftEl.append(badge, bar, clock);

          if (blessings.length > 0) {
            const pips = document.createElement('span');
            pips.className = 'rift-blessing-pips';
            for (const bEntry of blessings.slice(0, 6)) {
              const bid = typeof bEntry === 'string' ? bEntry : bEntry?.id;
              const bdef = Expeditions.RIFT_BLESSING_DEFS?.[bid] || (typeof bEntry === 'object' ? bEntry : null);
              const pip = document.createElement('span');
              pip.className = 'rift-pip';
              pip.textContent = bdef?.icon || '';
              pip.title = `${bdef?.name || bid || '赐福'} · ${bdef?.shortDesc || bdef?.effect || bdef?.desc || ''}`;
              pips.appendChild(pip);
            }
            riftEl.appendChild(pips);
          }

          if (inCoop) {
            const invBtn = document.createElement('button');
            invBtn.type = 'button';
            invBtn.className = 'btn-mini btn-cyan';
            invBtn.textContent = '邀队友';
            invBtn.addEventListener('click', () => {
              if (typeof Expeditions.emitCoopRiftInvite === 'function') {
                Expeditions.emitCoopRiftInvite(g, { force: true });
              } else if (typeof Multiplayer.broadcastRiftInvite === 'function') {
                Multiplayer.broadcastRiftInvite(g, Number(g.expeditions?.tier || 1), {
                  runId: g.expeditions?.runId || '',
                  riftId: g.expeditions?.riftId || g.expeditions?.runId || '',
                  wave,
                  seed: g.expeditions?.seed || g.worlds?.surface?.seed || 2026,
                });
              }
              g.toast('已向全房好友发送秘境共斗邀请', 'good');
            });
            riftEl.appendChild(invBtn);
          }

          const exitBtn = document.createElement('button');
          exitBtn.type = 'button';
          exitBtn.className = 'btn-mini btn-danger';
          exitBtn.textContent = '退出';
          exitBtn.addEventListener('click', () => {
            Expeditions.exitRiftExpedition?.(g, 'manual');
            this._lastRiftRibbonSig = '';
            this._lastBlessingSig = '';
            this.updateHud();
          });
          riftEl.appendChild(exitBtn);
        }
        riftEl.classList.remove('hidden');
      } else {
        riftEl.classList.add('hidden');
        this._lastRiftRibbonSig = '';
      }
    }

    // 1b) v3.2.1 秘境通关胜利横幅 + 一键「再刷一把」(#riftVictoryBanner)
    const vicEl = document.getElementById('riftVictoryBanner');
    if (vicEl) {
      const isVictory = Boolean(running && sum && !sum.active && sum.phase === 'victory');
      const victoryKey = isVictory ? `${sum.runId || 'rift'}:${sum.riftsCleared || 0}` : '';
      if (isVictory && this._dismissedRiftVictoryKey !== victoryKey) {
        const tier = Math.max(1, Math.min(5, Math.floor(Number(sum.tier) || 1)));
        const nextTier = Math.min(5, tier + 1);
        const tierName = sum.tierName || `上古秘境·第${tier}阶`;
        const clearSec = Math.max(1, Math.round(Number(sum.elapsed) || 0));
        const speedBonus = clearSec <= (Number(sum.parTime) || 180);
        const kills = Math.max(0, Math.floor(Number(sum.killsThisRun) || 0));
        const clears = Math.max(1, Math.floor(Number(sum.riftsCleared) || 1));
        const sig = `vic:${victoryKey}:${tier}:${nextTier}:${clearSec}:${kills}`;
        if (this._lastRiftVictorySig !== sig) {
          this._lastRiftVictorySig = sig;
          vicEl.innerHTML = '';

          const tag = document.createElement('div');
          tag.className = 'unlock-banner-tag';
          tag.textContent = `${tierName} · ${speedBonus ? `极速 ${clearSec}s` : `用时 ${clearSec}s`}`;

          const title = document.createElement('div');
          title.className = 'unlock-banner-title';
          title.textContent = `秘境第 ${tier} 阶 · 通关大捷！`;

          const sub = document.createElement('div');
          sub.className = 'unlock-banner-sub';
          sub.textContent = `斩敌 ${kills} · 累计 ${clears} 胜 · 爆装磁吸中`;

          const actions = document.createElement('div');
          actions.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:8px;margin-top:10px;flex-wrap:wrap;';

          const replayBtn = document.createElement('button');
          replayBtn.type = 'button';
          replayBtn.id = 'btnRiftPlayAgain';
          replayBtn.className = 'btn-gold';
          replayBtn.dataset.action = 'rift-replay';
          replayBtn.dataset.tier = String(nextTier);
          replayBtn.style.cssText = 'padding:7px 18px;font-size:13.5px;border-radius:3px;cursor:pointer;';
          replayBtn.textContent = tier < 5 ? `再刷一把 · 冲击 ${nextTier} 阶` : '再刷一把 · 巅峰 5 阶';
          replayBtn.addEventListener('click', () => {
            this.restartRiftExpedition(nextTier);
          });
          actions.appendChild(replayBtn);

          if (tier < 5) {
            const sameBtn = document.createElement('button');
            sameBtn.type = 'button';
            sameBtn.id = 'btnRiftReplaySame';
            sameBtn.className = 'btn-cyan';
            sameBtn.dataset.action = 'rift-replay-same';
            sameBtn.dataset.tier = String(tier);
            sameBtn.style.cssText = 'padding:6px 12px;font-size:12px;border-radius:3px;cursor:pointer;';
            sameBtn.textContent = `同阶速刷 (${tier}阶)`;
            sameBtn.addEventListener('click', () => {
              this.restartRiftExpedition(tier);
            });
            actions.appendChild(sameBtn);
          }

          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.id = 'btnRiftVictoryDismiss';
          closeBtn.className = 'btn-mini btn-secondary';
          closeBtn.style.cssText = 'padding:5px 10px;cursor:pointer;';
          closeBtn.title = '收起胜利横幅';
          closeBtn.textContent = '× 收起';
          closeBtn.addEventListener('click', () => {
            this._dismissedRiftVictoryKey = victoryKey;
            this._lastRiftVictorySig = '';
            vicEl.classList.add('hidden');
            const tw = document.getElementById('toastContainer');
            if (tw && tw.style.marginTop) tw.style.marginTop = '';
          });
          actions.appendChild(closeBtn);

          vicEl.append(tag, title, sub, actions);
        }
        vicEl.classList.remove('hidden');
        const toastWrap = document.getElementById('toastContainer');
        if (toastWrap) toastWrap.style.marginTop = '136px';
      } else {
        vicEl.classList.add('hidden');
        this._lastRiftVictorySig = '';
        const toastWrap = document.getElementById('toastContainer');
        if (toastWrap && toastWrap.style.marginTop) toastWrap.style.marginTop = '';
      }
    }

    // 2) 联机濒死倒地救援倒计时条 (#downedBanner)
    const dnEl = document.getElementById('downedBanner');
    if (dnEl) {
      if (running && g.player?.downed) {
        const left = Math.max(0, Number(g.player.downedTimer ?? 25));
        const maxT = Math.max(1, Number(g.player.downedMaxTimer ?? 25));
        const sec = Math.ceil(left);
        const pct = Math.min(100, Math.max(0, Math.round((left / maxT) * 100)));
        const sig = `dn:${sec}:${pct}`;
        if (this._lastDownedSig !== sig) {
          this._lastDownedSig = sig;
          dnEl.innerHTML = '';
          const row = document.createElement('div');
          row.className = 'downed-banner-row';
          row.innerHTML = `<span>重伤倒地 · 队友靠近按 [F] 救援 (${sec}s)</span>`;
          const sosBtn = document.createElement('button');
          sosBtn.type = 'button';
          sosBtn.className = 'btn-mini btn-gold';
          sosBtn.textContent = '呼救';
          sosBtn.addEventListener('click', () => {
            Multiplayer.sendChatBubble?.(g, '我倒地了！快来按 [F] 救我！');
            g.toast('已向队友发送求救信标！', 'warn');
          });
          row.appendChild(sosBtn);
          const track = document.createElement('div');
          track.className = 'downed-bar-track';
          track.innerHTML = `<div class="downed-bar-fill" style="width:${pct}%;"></div>`;
          dnEl.append(row, track);
        }
        dnEl.classList.remove('hidden');
      } else {
        dnEl.classList.add('hidden');
        this._lastDownedSig = '';
      }
    }

    // 3) 纯图标 3 选 1 肉鸽赐福浮层 (#riftBlessingOverlay)
    const blEl = document.getElementById('riftBlessingOverlay');
    if (blEl) {
      const choices = (running && g.expeditions?.active && Array.isArray(g.expeditions.pendingChoices) && g.expeditions.pendingChoices.length > 0)
        ? g.expeditions.pendingChoices.slice(0, 3)
        : null;
      if (choices) {
        const ownedCounts = Object.create(null);
        for (const b of (g.expeditions?.blessings || [])) {
          const bid = typeof b === 'string' ? b : b?.id;
          if (bid) ownedCounts[bid] = (ownedCounts[bid] || 0) + 1;
        }
        const sig = choices.map(c => (typeof c === 'string' ? c : c?.id || '')).join('|') + ':' + (g.expeditions?.wave || 1);
        if (this._lastBlessingSig !== sig) {
          this._lastBlessingSig = sig;
          blEl.innerHTML = '';
          const head = document.createElement('div');
          head.className = 'rift-blessing-header';
          head.innerHTML = `
            <div class="rift-blessing-title">秘境赐福 · 三选一 </div>
            <div class="rift-blessing-sub">点击卡片或按 [1] [2] [3] 秒选强化</div>
          `;
          const grid = document.createElement('div');
          grid.className = 'rift-blessing-cards';
          choices.forEach((rawChoice, idx) => {
            const bid = typeof rawChoice === 'string' ? rawChoice : rawChoice?.id;
            const def = Expeditions.RIFT_BLESSING_DEFS?.[bid] || (typeof rawChoice === 'object' ? rawChoice : null) || {};
            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'rift-blessing-card';
            card.dataset.blessingId = bid || '';
            const shortName = String(def.name || bid || '灵枢赐福').slice(0, 6);
            const shortFx = String(def.shortDesc || def.effect || def.summary || def.desc || '战力飙升').slice(0, 12);
            const stacks = ownedCounts[bid] || 0;
            card.innerHTML = `
              <span class="rift-bless-key">[${idx + 1}]</span>
              ${stacks > 0 ? `<span class="rift-bless-stack">已有 ×${stacks}</span>` : ''}
              <div class="rift-bless-icon">${this._uiIco('star_gold', 20)}</div>
              <div class="rift-bless-name">${this._esc(shortName)}</div>
              <div class="rift-bless-effect">${this._esc(shortFx)}</div>
            `;
            card.addEventListener('click', () => this.pickRiftBlessingByIndex(idx));
            grid.appendChild(card);
          });
          blEl.append(head, grid);
        }
        blEl.classList.remove('hidden');
      } else {
        blEl.classList.add('hidden');
        this._lastBlessingSig = '';
      }
    }
  }

  getRadialWheelSectors() {
    const g = this.game;
    const inCoop = !!g.multiplayer?.connected;
    const inRift = !!g.expeditions?.active;
    const hasVeh = !!Vehicles.getActiveVehicle?.(g);
    return [
      { id: 'weapon', icon: '', label: '切武器', run: () => g.cycleOwnedWeapon?.() },
      { id: 'beast', icon: '', label: '兽绝技', run: () => g._handleBeastSkillKey?.() },
      { id: 'dash', icon: '', label: '灵气闪', run: () => g.triggerQiDashForward?.() },
      { id: 'overclock', icon: '', label: '超频', run: () => g.triggerOverclock?.() },
      {
        id: 'vehicle',
        icon: '',
        label: hasVeh ? '下战车' : '战车',
        run: () => {
          if (Vehicles.getActiveVehicle?.(g)) {
            Vehicles.toggleBoardVehicle?.(g);
            this.updateHud();
            return;
          }
          const nearVeh = Vehicles.findNearestVehicle?.(g, g.player?.x || 0, g.player?.y || 0, 144);
          if (nearVeh) {
            Vehicles.toggleBoardVehicle?.(g, nearVeh.id);
            this.updateHud();
          } else {
            this.openModal('colony', 'vehicles', { bypassLock: true });
          }
        },
      },
      {
        id: 'rift',
        icon: '',
        label: inRift ? '退秘境' : '刷秘境',
        run: () => g.enterOrToggleRiftExpedition?.(),
      },
      {
        id: 'sig_focus',
        icon: '',
        label: inCoop ? '集火!' : '全军冲',
        run: () => {
          if (inCoop) Multiplayer.sendChatBubble?.(g, '集火！跟我冲！');
          else g.setSquadOrder?.('charge');
        },
      },
      {
        id: 'sig_sos',
        icon: '',
        label: inCoop ? '求援!' : '回宗门',
        run: () => {
          if (inCoop) Multiplayer.sendChatBubble?.(g, '救命！快过来支援！');
          else g.recallToSectHome?.();
        },
      },
    ];
  }

  openRadialWheel() {
    const g = this.game;
    if (!g.running || this.currentModal || this.isRiftBlessingPickerOpen() || g.activeEvent || g.npcDialogueOpen) {
      return false;
    }
    const ov = document.getElementById('radialWheelOverlay');
    if (!ov) return false;
    const sectors = this.getRadialWheelSectors();
    this._radialSectors = sectors;
    this.radialWheelOpen = true;
    this.radialSelectedIdx = -1;

    ov.innerHTML = '';
    const ring = document.createElement('div');
    ring.className = 'radial-wheel-ring';
    const center = document.createElement('div');
    center.className = 'radial-center-badge';
    center.id = 'radialCenterBadge';
    center.innerHTML = `<span class="radial-center-icon"></span><span class="radial-center-label">松开 Q 执行</span>`;
    ring.appendChild(center);

    const radius = 114;
    const cx = 156, cy = 156;
    sectors.forEach((sec, idx) => {
      const ang = -Math.PI / 2 + idx * (Math.PI * 2 / sectors.length);
      const sx = Math.round(cx + Math.cos(ang) * radius);
      const sy = Math.round(cy + Math.sin(ang) * radius);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'radial-sector';
      btn.dataset.sectorIdx = String(idx);
      btn.dataset.sectorId = sec.id;
      btn.style.left = `${sx}px`;
      btn.style.top = `${sy}px`;
      btn.innerHTML = `<span class="radial-sector-icon">${this._esc(sec.icon)}</span><span class="radial-sector-lbl">${this._esc(sec.label)}</span>`;
      btn.addEventListener('mouseenter', () => this._setRadialSelected(idx));
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this._setRadialSelected(idx);
        this.commitRadialWheel();
      });
      ring.appendChild(btn);
    });
    ov.appendChild(ring);
    ov.classList.remove('hidden');

    if (this._radialMouseHandler) {
      window.removeEventListener('mousemove', this._radialMouseHandler);
    }
    this._radialMouseHandler = (ev) => this.updateRadialWheelHover(ev.clientX, ev.clientY);
    window.addEventListener('mousemove', this._radialMouseHandler);
    g.audio?.play?.('click');
    return true;
  }

  _setRadialSelected(idx) {
    this.radialSelectedIdx = idx;
    const ov = document.getElementById('radialWheelOverlay');
    if (!ov) return;
    ov.querySelectorAll('.radial-sector').forEach((el, i) => {
      el.classList.toggle('active', i === idx);
    });
    const center = ov.querySelector('.radial-center-badge');
    if (center) {
      const sec = idx >= 0 ? this._radialSectors[idx] : null;
      center.innerHTML = sec
        ? `<span class="radial-center-icon">${this._esc(sec.icon)}</span><span class="radial-center-label">${this._esc(sec.label)}</span>`
        : `<span class="radial-center-icon"></span><span class="radial-center-label">松开取消</span>`;
    }
  }

  updateRadialWheelHover(clientX, clientY) {
    if (!this.radialWheelOpen || !this._radialSectors.length) return;
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 34) {
      if (this.radialSelectedIdx !== -1) this._setRadialSelected(-1);
      return;
    }
    const n = this._radialSectors.length;
    const step = (Math.PI * 2) / n;
    let rel = Math.atan2(dy, dx) + Math.PI / 2 + step / 2;
    while (rel < 0) rel += Math.PI * 2;
    const idx = Math.floor(rel / step) % n;
    if (idx !== this.radialSelectedIdx) this._setRadialSelected(idx);
  }

  commitRadialWheel() {
    if (!this.radialWheelOpen) return false;
    const idx = this.radialSelectedIdx;
    const sec = (idx >= 0 && idx < this._radialSectors.length) ? this._radialSectors[idx] : null;
    this.closeRadialWheel();
    if (sec && typeof sec.run === 'function') {
      try { sec.run(); } catch (_) {}
      return true;
    }
    return false;
  }

  closeRadialWheel() {
    this.radialWheelOpen = false;
    this.radialSelectedIdx = -1;
    if (this._radialMouseHandler) {
      window.removeEventListener('mousemove', this._radialMouseHandler);
      this._radialMouseHandler = null;
    }
    document.getElementById('radialWheelOverlay')?.classList.add('hidden');
  }

  // ===== [I] 伤病诊疗 · 赛博灵枢义体 · 山海血脉蜕变 =====
  _renderAnatomyBody(bodyEl) {
    return renderGraphicalCraftSpecials(this, bodyEl, 'anatomy');
  }

  _renderAnatomyBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const sum = Anatomy.getAnatomySummary?.(g);
    if (!sum) {
      bodyEl.innerHTML = '<p style="color:var(--text-muted)">生理诊疗与灵枢义体模块暂未就绪。</p>';
      return;
    }

    // 1) 五部位健康 + 活跃创伤精准救治
    const sec1 = document.createElement('div');
    sec1.className = 'v30-section';
    sec1.innerHTML = `
      <div class="v30-section-head">
        <span class="v30-section-title">五部位体魄与创伤诊疗</span>
        <span style="font-size:11px;color:var(--text-muted);">针对头颅/躯干/双臂/双腿/丹田对症施治，避免带伤远征</span>
      </div>
    `;
    const partGrid = document.createElement('div');
    partGrid.className = 'v30-anatomy-grid';
    for (const part of sum.parts) {
      const val = this._safeInt(part.value, 100);
      const fillCls = val < 45 ? 'low' : val < 78 ? 'mid' : '';
      const card = document.createElement('div');
      card.className = `v30-body-part-card ${val < 75 ? 'injured' : ''}`;
      card.title = part.effectDesc || '';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:700;">
          <span>${this._uiIco("wargear", 12)} ${this._esc(part.name)}</span>
          <span class="mono" style="color:${val < 45 ? '#f87171' : val < 78 ? '#fbbf24' : '#38f9d7'}">${val}%</span>
        </div>
        <div class="v30-hp-bar"><div class="v30-hp-fill ${fillCls}" style="width:${Math.max(0, Math.min(100, val))}%"></div></div>
        <div style="font-size:10px;color:var(--text-muted);line-height:1.35;">${this._esc(part.effectDesc || '')}</div>
      `;
      partGrid.appendChild(card);
    }
    sec1.appendChild(partGrid);

    const condWrap = document.createElement('div');
    condWrap.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-top:4px;';
    if (!sum.conditions.length) {
      condWrap.innerHTML = '<div style="font-size:11.5px;color:#86efac;">掌门当前体魄安泰，无流血、尸毒、骨折、冻伤或灵脉灼伤病灶。</div>';
    } else {
      for (const c of sum.conditions) {
        const def = c.def || Anatomy.CONDITION_DEFS?.[c.id];
        const partName = Anatomy.BODY_PARTS?.[c.part]?.name || c.part || '躯干';
        const row = document.createElement('div');
        row.className = 'v30-mini-card';
        row.style.borderColor = def?.color || '#f87171';
        row.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <b style="color:${def?.color || '#fca5a5'}">${this._uiIco("warning", 11)} ${this._esc(def?.name || c.id)}（${this._esc(partName)} · 严重度 ${Math.round(c.severity || 0)}%）</b>
            <span style="font-size:11px;color:var(--text-muted);">预计余 ${Math.ceil(c.timer || 0)}s</span>
          </div>
          <div style="font-size:11px;color:#d6cab5;">${this._esc(def?.desc || '')}</div>
        `;
        const actRow = document.createElement('div');
        actRow.className = 'v29-btn-row';
        const treats = def?.treatments || [];
        let shownAny = false;
        for (const tid of treats) {
          const cnt = Math.floor(g.inv?.[tid] || 0);
          if (cnt <= 0 && !g._devGodMode) continue;
          shownAny = true;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn-primary btn-sm';
          b.textContent = `使用 ${ITEMS[tid]?.name || tid} (余${cnt})`;
          b.addEventListener('click', () => {
            Anatomy.treatCondition?.(g, tid, c.id);
            g.syncBackpack?.();
            this.renderModal();
          });
          actRow.appendChild(b);
        }
        if (!shownAny) {
          const hint = document.createElement('span');
          hint.style.cssText = 'font-size:11px;color:#fbbf24;';
          const needNames = treats.slice(0, 3).map(id => ITEMS[id]?.name || id).join(' / ');
          hint.textContent = `背包暂无对症药物（可在炼丹合成或灵市制备：${needNames}）`;
          actRow.appendChild(hint);
        }
        row.appendChild(actRow);
        condWrap.appendChild(row);
      }
    }
    sec1.appendChild(condWrap);
    bodyEl.appendChild(sec1);

    // 2) 赛博灵枢义体（8 种独立开关）
    const sec2 = document.createElement('div');
    sec2.className = 'v30-section orbital';
    const sec2Head = document.createElement('div');
    sec2Head.className = 'v30-section-head';
    sec2Head.innerHTML = `
      <span class="v30-section-title">灵枢义体（独立开关 · 储能与散热）</span>
      <div class="v29-head-pills">
        <span class="v29-pill jade">储能 ${Math.round(sum.energy)}/${Math.round(sum.maxEnergy)}</span>
        <span class="v29-pill ${sum.overheated ? 'danger' : 'sky'}">热量 ${Math.round(sum.heat)}/100${sum.overheated ? ' · 过热!' : ''}</span>
      </div>
    `;
    if ((g.inv?.battery || 0) > 0 || (g.inv?.power_cell || 0) > 0) {
      const chgBtn = document.createElement('button');
      chgBtn.type = 'button';
      chgBtn.className = 'btn-secondary btn-sm';
      chgBtn.textContent = '电池瞬充义体';
      chgBtn.addEventListener('click', () => {
        Anatomy.rechargeBionicEnergy?.(g, 1);
        g.syncBackpack?.();
        this.renderModal();
      });
      sec2Head.appendChild(chgBtn);
    }
    sec2.appendChild(sec2Head);

    const bGrid = document.createElement('div');
    bGrid.className = 'v30-subgrid';
    const installedMap = new Map(sum.implants.map(im => [im.id, im]));
    for (const def of Object.values(Anatomy.BIONIC_DEFS || {})) {
      const inst = installedMap.get(def.id);
      const itemKeys = [def.itemId, ...(def.altItemIds || [])];
      const invQty = itemKeys.reduce((acc, k) => acc + Math.floor(g.inv?.[k] || 0), 0);
      const card = document.createElement('div');
      card.className = `v30-mini-card ${inst?.active ? 'active' : inst ? 'equipped' : ''}`;
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <b>${this._esc(def.name)}</b>
          <span class="badge-tag">${inst ? (inst.active ? '● 运行中' : '○ 待机') : (invQty > 0 ? `持有×${invQty}` : '未装配')}</span>
        </div>
        <div style="font-size:11px;color:#d6cab5;line-height:1.4;">${this._esc(def.desc)}</div>
        <div style="font-size:10px;color:#93c5fd;">${this._esc(def.costDesc || '')}</div>
      `;
      const btnRow = document.createElement('div');
      btnRow.className = 'v29-btn-row';
      if (inst) {
        const togBtn = document.createElement('button');
        togBtn.type = 'button';
        togBtn.className = inst.active ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
        togBtn.textContent = inst.active ? '关闭' : '启动';
        togBtn.addEventListener('click', () => {
          Anatomy.toggleBionic?.(g, def.id);
          this.renderModal();
        });
        const remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'btn-danger btn-sm';
        remBtn.textContent = '拆下';
        remBtn.addEventListener('click', () => {
          Anatomy.removeBionic?.(g, def.id);
          g.syncBackpack?.();
          this.renderModal();
        });
        btnRow.append(togBtn, remBtn);
      } else {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = (invQty > 0 || g._devGodMode) ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
        addBtn.disabled = invQty <= 0 && !g._devGodMode;
        addBtn.textContent = (invQty > 0 || g._devGodMode) ? '植入义体' : `需先在【合成】锻造 ${ITEMS[def.itemId]?.name || def.name}`;
        addBtn.addEventListener('click', () => {
          Anatomy.installBionic?.(g, def.id);
          g.syncBackpack?.();
          this.renderModal();
        });
        btnRow.appendChild(addBtn);
      }
      card.appendChild(btnRow);
      bGrid.appendChild(card);
    }
    sec2.appendChild(bGrid);
    bodyEl.appendChild(sec2);

    // 3) 山海灵兽血脉变异（4 组互斥分支）
    const sec3 = document.createElement('div');
    sec3.className = 'v30-section';
    const activeMutSet = new Set(sum.mutations.map(m => m.id));
    sec3.innerHTML = `
      <div class="v30-section-head">
        <span class="v30-section-title">灵兽血脉蜕变（${activeMutSet.size}/${Anatomy.MAX_MUTATIONS || 4}）</span>
      </div>
    `;
    const mGrid = document.createElement('div');
    mGrid.className = 'v30-subgrid';
    for (const def of Object.values(Anatomy.MUTATION_DEFS || {})) {
      const hasIt = activeMutSet.has(def.id);
      const blockedBy = def.exclusiveWith && activeMutSet.has(def.exclusiveWith)
        ? Anatomy.MUTATION_DEFS?.[def.exclusiveWith]?.name
        : null;
      const card = document.createElement('div');
      card.className = `v30-mini-card ${hasIt ? 'equipped' : ''}`;
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <b>${this._esc(def.name)}</b>
          <span class="badge-tag">${hasIt ? '已觉醒' : (blockedBy ? `与${blockedBy}互斥` : '可觉醒')}</span>
        </div>
        <div style="font-size:11px;color:#86efac;">收益：${this._esc(def.benefit || '')}</div>
        <div style="font-size:11px;color:#fca5a5;">代价：${this._esc(def.tradeoff || '')}</div>
        ${!hasIt ? `<div class="cost-row">${this._costHtmlRich(def.cost)}</div>` : ''}
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      if (hasIt) {
        btn.className = 'btn-secondary btn-sm';
        btn.textContent = '洗髓净化此血脉';
        btn.addEventListener('click', () => {
          Anatomy.purgeMutation?.(g, def.id);
          this.renderModal();
        });
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.disabled = !!blockedBy;
        btn.textContent = blockedBy ? `需先净化【${blockedBy}】` : `觉醒【${def.name}】`;
        btn.addEventListener('click', () => {
          Anatomy.awakenMutation?.(g, def.id);
          g.syncBackpack?.();
          this.renderModal();
        });
      }
      card.appendChild(btn);
      mGrid.appendChild(card);
    }
    sec3.appendChild(mGrid);
    bodyEl.appendChild(sec3);
  }

  // ===== [I] 废墟拆解与神兵多槽改装 =====
  _renderScavengeModBody(bodyEl) {
    return renderGraphicalCraftSpecials(this, bodyEl, 'modding');
  }

  _renderScavengeModBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const sum = ScavengeMod.getScavengeModSummary?.(g);
    if (!sum) {
      bodyEl.innerHTML = '<p style="color:var(--text-muted)">废墟拆解与武器改装模块暂未就绪。</p>';
      return;
    }

    const curWepId = sum.weaponId || g.player?.weapon || 'wood_sword';
    const wepDef = EQUIPMENT.weapons?.[curWepId] || { id: curWepId, name: curWepId, icon: '', type: 'melee' };
    const wepType = wepDef.type || (wepDef.ranged ? 'ranged' : 'melee');
    const mods = sum.weaponModifiers || {};
    const mag = sum.magazine;

    // 1) 当前神兵改装槽 & 弹匣装填
    const sec1 = document.createElement('div');
    sec1.className = 'v30-section vehicle';
    const head1 = document.createElement('div');
    head1.className = 'v30-section-head';
    head1.innerHTML = `
      <span class="v30-section-title">当前武器改装：${this._pxIconHtml(curWepId, wepDef.icon || '', 'px-icon-sm')} ${this._esc(wepDef.name)}</span>
      <div class="v29-head-pills">
        <span class="v29-pill sky">声波 ×${(mods.noiseMult || 1).toFixed(2)}</span>
        ${mods.critBonus > 0 ? `<span class="v29-pill gold">暴击 +${Math.round(mods.critBonus * 100)}%</span>` : ''}
        ${mods.projSpeedMult > 1 ? `<span class="v29-pill jade">弹速 ×${mods.projSpeedMult.toFixed(2)}</span>` : ''}
        ${mods.qiOnHit > 0 ? `<span class="v29-pill jade">命中回气 +${mods.qiOnHit}</span>` : ''}
      </div>
    `;
    sec1.appendChild(head1);

    if (mag) {
      const magBar = document.createElement('div');
      magBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:6px 9px;background:rgba(12,18,22,0.85);border:1px solid rgba(148,163,184,0.3);border-radius:2px;font-size:11.5px;';
      const reserve = Math.floor(g.inv?.ammo || 0);
      magBar.innerHTML = `<span>弹匣容量：<b>${mag.loaded}/${mag.capacity}</b> 发 · 背包备弹：<b>${reserve}</b> 发（严格弹药守恒）</span>`;
      const relBtn = document.createElement('button');
      relBtn.type = 'button';
      relBtn.className = 'btn-primary btn-sm';
      relBtn.disabled = mag.loaded >= mag.capacity || reserve <= 0;
      relBtn.textContent = mag.loaded >= mag.capacity ? '[已成] 弹匣已满' : '立即换弹';
      relBtn.addEventListener('click', () => {
        ScavengeMod.reloadWeapon?.(g, curWepId);
        g.syncBackpack?.();
        this.renderModal();
      });
      magBar.appendChild(relBtn);
      sec1.appendChild(magBar);
    }

    const equippedModIds = new Set((sum.equippedMods || []).map(m => m?.id).filter(Boolean));
    const modGrid = document.createElement('div');
    modGrid.className = 'v30-subgrid';
    for (const def of Object.values(ScavengeMod.WEAPON_MOD_DEFS || {})) {
      const installed = equippedModIds.has(def.id);
      const compat = !def.compatTypes || def.compatTypes.includes(wepType);
      const cands = [def.itemId, ...(def.altItemIds || [])];
      const haveQty = cands.reduce((acc, k) => acc + Math.floor(g.inv?.[k] || 0), 0);
      const card = document.createElement('div');
      card.className = `v30-mini-card ${installed ? 'active' : ''}`;
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <b>${this._esc(def.name)}</b>
          <span class="badge-tag">${installed ? '[已成] 已装配' : (compat ? `库存×${haveQty}` : '槽位不兼容')}</span>
        </div>
        <div style="font-size:11px;color:#d6cab5;line-height:1.4;">${this._esc(def.desc)}</div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      if (installed) {
        btn.className = 'btn-danger btn-sm';
        btn.textContent = '卸下配件（返还行囊）';
        btn.addEventListener('click', () => {
          ScavengeMod.removeWeaponMod?.(g, curWepId, def.id);
          g.syncBackpack?.();
          this.renderModal();
        });
      } else {
        btn.className = (compat && (haveQty > 0 || g._devGodMode)) ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
        btn.disabled = !compat || (haveQty <= 0 && !g._devGodMode);
        btn.textContent = !compat ? '此武器不支持该改装槽' : (haveQty > 0 || g._devGodMode) ? '安装到当前神兵' : `缺少配件 ${ITEMS[def.itemId]?.name || def.name}`;
        btn.addEventListener('click', () => {
          ScavengeMod.installWeaponMod?.(g, curWepId, def.id);
          g.syncBackpack?.();
          this.renderModal();
        });
      }
      card.appendChild(btn);
      modGrid.appendChild(card);
    }
    sec1.appendChild(modGrid);
    bodyEl.appendChild(sec1);

    // 2) 物资精细拆解台
    const sec2 = document.createElement('div');
    sec2.className = 'v30-section';
    sec2.innerHTML = `
      <div class="v30-section-head">
        <span class="v30-section-title">废料与军备拆解台</span>
        <span style="font-size:11px;color:var(--text-muted);">已拆废墟/残骸总计 ${this._safeInt(sum.completedCount, 0)} 处</span>
      </div>
    `;
    const dGrid = document.createElement('div');
    dGrid.className = 'v30-subgrid';
    for (const [key, spec] of Object.entries(ScavengeMod.DISASSEMBLE_RECIPES || {})) {
      if (!spec.reqQty) continue; // 仅在面板列出背包可拆物件（废墟/坠骸通过地图 [F] 现场拆解）
      const have = Math.floor(g.inv?.[key] || 0);
      const canDo = have >= spec.reqQty || !!g._devGodMode;
      const yieldsTxt = (spec.yields || []).map(([pId, q, fb]) => `${ITEMS[pId]?.name || ITEMS[fb]?.name || pId}×${q}`).join('、');
      const card = document.createElement('div');
      card.className = 'v30-mini-card';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <b>${this._pxIconHtml(key, ITEMS[key]?.icon || '', 'px-icon-sm')} ${this._esc(spec.label)}</b>
          <span class="badge-tag">需 ${spec.reqQty} / 持 ${have}</span>
        </div>
        <div style="font-size:11px;color:#a7f3d0;">产出：${this._esc(yieldsTxt)}</div>
        <div style="font-size:10px;color:var(--text-muted);">手工声波 ${spec.noise}px · 电动声波 ${spec.powerNoise}px（潜行降噪 45%）</div>
      `;
      const row = document.createElement('div');
      row.className = 'v29-btn-row';
      const quietBtn = document.createElement('button');
      quietBtn.type = 'button';
      quietBtn.className = canDo ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
      quietBtn.disabled = !canDo;
      quietBtn.textContent = '手工静音拆解';
      quietBtn.addEventListener('click', () => {
        ScavengeMod.disassembleTarget?.(g, { kind: 'item', itemId: key }, { mode: 'manual' });
        g.syncBackpack?.();
        this.renderModal();
      });
      const pwrBtn = document.createElement('button');
      pwrBtn.type = 'button';
      pwrBtn.className = canDo ? 'btn-secondary btn-sm' : 'btn-secondary btn-sm';
      pwrBtn.disabled = !canDo;
      pwrBtn.textContent = '电动高速拆解';
      pwrBtn.addEventListener('click', () => {
        ScavengeMod.disassembleTarget?.(g, { kind: 'item', itemId: key }, { mode: 'power' });
        g.syncBackpack?.();
        this.renderModal();
      });
      row.append(quietBtn, pwrBtn);
      card.appendChild(row);
      dGrid.appendChild(card);
    }
    sec2.appendChild(dGrid);
    bodyEl.appendChild(sec2);
  }

  // ===== [B] 真多格分阶段巨构 · 运载火箭升空 · 星舰坠骸采掘 =====
  _renderMegastructuresBody(bodyEl) {
    const g = this.game;
    const sum = Megastructures.getMegastructuresSummary?.(g) || { structures: [], wrecks: [] };

    // 1) 四座多格巨构奠基蓝图
    const sec1 = document.createElement('div');
    sec1.className = 'v30-section orbital';
    sec1.innerHTML = `
      <div class="v30-section-head">
        <span class="v30-section-title">多格巨构蓝图</span>
        <div class="v29-head-pills">
          <span class="v29-pill jade">竣工 ${this._safeInt(sum.commissionedCount, 0)} 座</span>
          <span class="v29-pill sky">火箭升空 ${this._safeInt(sum.totalLaunches, 0)} 次</span>
          <span class="v29-pill gold">拒止炮击射 ${this._safeInt(sum.totalShotsFired, 0)} 次</span>
        </div>
      </div>
    `;
    const bpGrid = document.createElement('div');
    bpGrid.className = 'card-grid';
    for (const def of Object.values(Megastructures.MEGASTRUCTURE_DEFS || {})) {
      const builtCount = (sum.structures || []).filter(m => m.kind === def.id).length;
      const card = document.createElement('div');
      card.className = `item-card ${builtCount > 0 ? 'unlocked' : ''}`;
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._esc(def.name)}</span>
          <span class="badge-tag">${def.width}×${def.height} · -${def.powerUse}kW</span>
        </div>
        <div class="item-card-desc">${this._esc(def.desc)}</div>
        <div class="cost-row">${this._costHtmlRich(def.cost)}</div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-primary btn-sm';
      btn.textContent = builtCount > 0 ? `再建一座【${def.shortName}】` : `选址奠基【${def.shortName}】`;
      btn.addEventListener('click', () => {
        g.selectMegastructureBuild(def.id);
      });
      card.appendChild(btn);
      bpGrid.appendChild(card);
    }
    sec1.appendChild(bpGrid);
    bodyEl.appendChild(sec1);

    // 2) 已奠基 / 已竣工巨构总控台
    const sec2 = document.createElement('div');
    sec2.className = 'v30-section';
    sec2.innerHTML = `
      <div class="v30-section-head">
        <span class="v30-section-title">宗门现役巨构总控台（${(sum.structures || []).length} 座）</span>
      </div>
    `;
    if (!sum.structures || sum.structures.length === 0) {
      sec2.insertAdjacentHTML('beforeend', '<div style="font-size:11.5px;color:var(--text-muted);">尚未奠基任何多格巨构。选定上方蓝图并在宗门平整空地左键落地，即可展开三阶段巨构工程！</div>');
    } else {
      for (const m of sum.structures) {
        const card = document.createElement('div');
        card.className = `v30-mini-card ${m.commissioned ? 'equipped' : ''}`;
        const pct = Math.round((m.stageProgress || 0) * 100);
        const pipsHtml = (Megastructures.MEGA_STAGES || []).map(st => {
          const done = m.commissioned || m.stage > st.stage;
          const cur = !m.commissioned && m.stage === st.stage;
          return `<span class="v30-stage-pip ${done ? 'done' : ''}">${done ? '[已]' : cur ? '[当前]' : '[待]'} ${st.stage}.${st.name}</span>`;
        }).join('');
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
            <b>${this._uiIco("factory", 12)} ${this._esc(m.name)} (${m.anchorTx},${m.anchorTy} · ${m.width}×${m.height})</b>
            <div class="v30-stage-pips">${pipsHtml}</div>
          </div>
          <div style="font-size:11px;color:#d6cab5;">
            耐久 <b>${Math.round(m.hp)}/${Math.round(m.maxHp)}</b> · ${m.commissioned ? '<span style="color:#86efac;">已竣工启阵</span>' : `当前阶段进度 ${pct}%（门人自动施工或掌门督工）`}
            ${m.kind === 'orbital_railcannon' && m.commissioned ? ` · 充能 ${Math.round(m.charge || 0)}/${m.maxCharge || 100}%` : ''}
            ${m.kind === 'planetary_dome' && m.commissioned ? ` · 星穹盾 ${Math.round(m.shieldCharge || 0)}/${m.maxShieldCharge || 1000}` : ''}
            ${m.kind === 'rocket_starport' && m.commissioned ? ` · 累计升空 ${this._safeInt(m.launchesCount, 0)} 次` : ''}
          </div>
        `;
        const actRow = document.createElement('div');
        actRow.className = 'v29-btn-row';
        const locBtn = document.createElement('button');
        locBtn.type = 'button';
        locBtn.className = 'btn-secondary btn-sm';
        locBtn.textContent = '定位';
        locBtn.addEventListener('click', () => {
          this.closeModal();
          g.panCameraToTile?.(m.anchorTx + Math.floor(m.width / 2), m.anchorTy + Math.floor(m.height / 2), m.name);
        });
        actRow.appendChild(locBtn);

        if (!m.commissioned) {
          const workBtn = document.createElement('button');
          workBtn.type = 'button';
          workBtn.className = 'btn-primary btn-sm';
          workBtn.textContent = '亲临督工 (+8s)';
          workBtn.addEventListener('click', () => {
            Megastructures.contributeConstructionWork?.(g, m.id, 8);
            this.renderModal();
          });
          actRow.appendChild(workBtn);
        } else if (m.kind === 'orbital_railcannon') {
          const rcState = this._getRailcannonFireState(g, m);
          const fireBtn = document.createElement('button');
          fireBtn.type = 'button';
          fireBtn.className = rcState.canFire ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
          fireBtn.disabled = !rcState.canFire;
          fireBtn.textContent = !rcState.hasPower
            ? '电力不足 (需防御供电≥25%)'
            : (rcState.canFire ? '发射乾坤拒止炮 (100%)' : `充能中 (${rcState.chargePct}%)`);
          fireBtn.addEventListener('click', () => {
            Megastructures.fireOrbitalRailcannon?.(g);
            this.renderModal();
          });
          actRow.appendChild(fireBtn);
        } else if (m.kind === 'terraforming_nexus') {
          for (const edId of ['move_mountain', 'raise_mountain', 'fill_sea', 'carve_river']) {
            const ed = OrbitalDescent.TERRAFORMING_EDICTS?.[edId];
            if (!ed) continue;
            const eb = document.createElement('button');
            eb.type = 'button';
            eb.className = 'btn-secondary btn-sm';
            eb.textContent = `${ed.name}`;
            eb.addEventListener('click', () => {
              this.closeModal();
              g.selectTerraformingEdict(edId);
            });
            actRow.appendChild(eb);
          }
        } else if (m.kind === 'rocket_starport') {
          const ORBITAL_ONLY_IDS = new Set([
            ...Object.keys(Vehicles.ORBITAL_MODULE_DEFS || {}),
            'rocket_module', 'ship_hull', 'ship_bridge', 'warp_engine', 'fusion_core',
            'shield_emitter', 'orbital_lance', 'bio_dome', 'cult_chamber', 'drop_bay',
          ]);
          const validRocketMods = (Megastructures.ROCKET_MODULE_ALLOWLIST || [])
            .filter(id => ORBITAL_ONLY_IDS.has(id));
          const payloadEntries = Object.entries(m.rocketPayload || {}).filter(([k, q]) => q > 0 && ORBITAL_ONLY_IDS.has(k));
          const payloadTxt = payloadEntries.length > 0
            ? payloadEntries.map(([k, q]) => `${Vehicles.ORBITAL_MODULE_DEFS?.[k]?.name || ITEMS[k]?.name || k}×${q}`).join('、')
            : '空载（请装填至少 1 枚轨道模块后再点火升空）';
          const pInfo = document.createElement('div');
          pInfo.style.cssText = 'width:100%;font-size:11px;color:#bae6fd;margin:2px 0;';
          pInfo.textContent = `火箭载荷舱：${payloadTxt}`;
          card.appendChild(pInfo);

          const sel = document.createElement('select');
          sel.className = 'v29-select';
          const ownedMods = validRocketMods.filter(id => Math.floor(g.inv?.[id] || 0) >= 1);
          const optList = ownedMods.length > 0
            ? ownedMods
            : ['hull_keel', 'command_bridge', 'fusion_reactor', 'warp_drive', 'shield_gen', 'bow_orbital_lance'];
          for (const id of optList) {
            const opt = document.createElement('option');
            opt.value = id;
            const label = Vehicles.ORBITAL_MODULE_DEFS?.[id]?.name || ITEMS[id]?.name || id;
            opt.textContent = `${label} (仓:${Math.floor(g.inv?.[id] || 0)})`;
            sel.appendChild(opt);
          }
          const loadBtn = document.createElement('button');
          loadBtn.type = 'button';
          loadBtn.className = 'btn-secondary btn-sm';
          loadBtn.disabled = ownedMods.length === 0 && !g._devGodMode;
          loadBtn.textContent = (ownedMods.length > 0 || g._devGodMode) ? '装填轨道模块' : '暂无轨道模块';
          loadBtn.title = '仅允许装填合法巡天母舰轨道模块（不可装填普通生铁/灵材）';
          loadBtn.addEventListener('click', () => {
            if (!ORBITAL_ONLY_IDS.has(sel.value)) {
              g.toast('仅允许装填合法轨道舰船模块！', 'warn');
              return;
            }
            const lRes = Megastructures.loadRocketPayload?.(g, m.id, sel.value, 1, { free: !!g._devGodMode });
            if (lRes?.ok === false && lRes?.message) g.toast(lRes.message, 'warn');
            else if (lRes?.ok) g.toast(`已装填【${Vehicles.ORBITAL_MODULE_DEFS?.[lRes.canonicalId]?.name || ITEMS[sel.value]?.name || sel.value}】×1 至火箭载荷舱！`, 'good');
            g.syncBackpack?.();
            this.renderModal();
          });
          const launchBtn = document.createElement('button');
          launchBtn.type = 'button';
          launchBtn.className = 'btn-primary btn-sm';
          launchBtn.textContent = '点火升空入轨';
          launchBtn.addEventListener('click', () => {
            const res = Megastructures.launchRocket?.(g, m.id, { free: !!g._devGodMode });
            if (res?.ok) {
              g.syncBackpack?.();
              this.closeModal();
              g.panCameraToTile?.(m.anchorTx + 2, m.anchorTy + 1, '破穹运载火箭点火升空！');
            } else {
              if (res?.message) g.toast(res.message, 'warn');
              this.renderModal();
            }
          });
          const dockBtn = document.createElement('button');
          dockBtn.type = 'button';
          dockBtn.className = 'btn-secondary btn-sm';
          dockBtn.textContent = '前往轨道船坞';
          dockBtn.addEventListener('click', () => this.openModal('colony', 'orbital', { bypassLock: true }));
          actRow.append(sel, loadBtn, launchBtn, dockBtn);
        }

        const demBtn = document.createElement('button');
        demBtn.type = 'button';
        demBtn.className = 'btn-danger btn-sm';
        demBtn.textContent = '拆除';
        demBtn.addEventListener('click', () => {
          Megastructures.demolishMegastructure?.(g, m.id);
          g.syncBackpack?.();
          this.renderModal();
        });
        actRow.appendChild(demBtn);
        card.appendChild(actRow);
        sec2.appendChild(card);
      }
    }
    bodyEl.appendChild(sec2);

    // 3) 3×3 燃烧星舰坠骸采掘清单
    if (sum.wrecks && sum.wrecks.length > 0) {
      const sec3 = document.createElement('div');
      sec3.className = 'v30-section';
      sec3.innerHTML = `<div class="v30-section-head"><span class="v30-section-title">星舰坠骸拆解（${sum.wrecks.length} 处）</span></div>`;
      for (const w of sum.wrecks) {
        const card = document.createElement('div');
        card.className = 'v30-mini-card';
        card.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;"><b>${this._esc(w.name || '星舰坠骸')} (${w.anchorTx},${w.anchorTy})</b><span class="badge-tag">剩余拆解段 ${w.stagesRemaining}/${w.maxStages || 3}</span></div>`;
        const row = document.createElement('div');
        row.className = 'v29-btn-row';
        const loc = document.createElement('button');
        loc.type = 'button';
        loc.className = 'btn-secondary btn-sm';
        loc.textContent = '定位坠骸';
        loc.addEventListener('click', () => {
          this.closeModal();
          g.panCameraToTile?.(w.anchorTx + 1, w.anchorTy + 1, w.name || '星舰坠骸');
        });
        const sal = document.createElement('button');
        sal.type = 'button';
        sal.className = 'btn-primary btn-sm';
        sal.textContent = '精密拆解 (-1段)';
        sal.addEventListener('click', () => {
          Megastructures.salvageCrashWreck?.(g, w.id);
          g.syncBackpack?.();
          this.renderModal();
        });
        row.append(loc, sal);
        card.appendChild(row);
        sec3.appendChild(card);
      }
      bodyEl.appendChild(sec3);
    }
  }

  // ===== [P] 陆行灵能战车逐格拼装车库（3×3 ~ 5×5 真实可交互网格） =====
  _renderVehicleGarageBody(bodyEl) {
    const g = this.game;
    const st = Vehicles.ensureVehiclesState?.(g);
    if (!st) return;

    const topSec = document.createElement('div');
    topSec.className = 'v30-section vehicle';
    const topHead = document.createElement('div');
    topHead.className = 'v30-section-head';
    topHead.innerHTML = `<span class="v30-section-title">战车拼装车库（左键安装 · 右键卸除）</span>`;
    const createRow = document.createElement('div');
    createRow.className = 'v29-btn-row';
    for (const [presetKey, label] of [['starter_rig', '+ 造探索战车'], ['siege_tank', '+ 造破城重坦'], ['empty', '+ 空底盘车架']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-primary btn-sm';
      b.textContent = label;
      b.addEventListener('click', () => {
        const created = Vehicles.createVehicle?.(g, { preset: presetKey, free: !!g._devGodMode });
        if (created && created.id) this.selectedVehicleId = created.id;
        g.syncBackpack?.();
        this.renderModal();
      });
      createRow.appendChild(b);
    }
    topHead.appendChild(createRow);
    topSec.appendChild(topHead);

    if (!st.vehicles.length) {
      topSec.insertAdjacentHTML('beforeend', '<div style="font-size:12px;color:#cbd5e1;">车库暂无战车。点击上方按钮新建一辆 3×3 灵能战车，即可在网格中逐格拼装引擎、履带、悬浮阵、装甲与自动炮塔！</div>');
      bodyEl.appendChild(topSec);
      return;
    }

    if (!this.selectedVehicleId || !st.vehicles.some(v => v.id === this.selectedVehicleId)) {
      this.selectedVehicleId = st.activeVehicleId || st.vehicles[0].id;
    }
    const veh = st.vehicles.find(v => v.id === this.selectedVehicleId) || st.vehicles[0];
    const vs = veh.stats || {};

    // 车辆切换条 + 关键遥测指标
    const selRow = document.createElement('div');
    selRow.className = 'v29-btn-row';
    for (const v of st.vehicles) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = v.id === veh.id ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
      vb.textContent = `${v.name} (${v.gridSize}×${v.gridSize})${st.activeVehicleId === v.id ? ' · 驾驶中' : ''}`;
      vb.addEventListener('click', () => {
        this.selectedVehicleId = v.id;
        this.renderModal();
      });
      selRow.appendChild(vb);
    }
    topSec.appendChild(selRow);

    const tele = document.createElement('div');
    tele.style.cssText = 'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:6px 9px;background:rgba(10,16,18,0.85);border:1px solid rgba(87,196,173,0.35);border-radius:2px;font-size:11.5px;';
    tele.innerHTML = `
      <div class="v29-head-pills">
        <span class="v29-pill jade">护甲 ${Math.round(veh.hp ?? vs.hp ?? 0)}/${Math.round(veh.maxHp ?? vs.maxHp ?? 0)}</span>
        <span class="v29-pill sky">极速 ${Math.round(vs.maxSpeed || 0)} · 重 ${Math.round(vs.massKg || 0)}kg</span>
        <span class="v29-pill gold">储能 ${Math.round(veh.energy || 0)}/${Math.round(veh.maxEnergy || 0)} · 净电 ${Math.round((vs.powerGen || 0) - (vs.powerUse || 0))}</span>
        <span class="v29-pill">炮塔×${vs.turretCount || 0} · 货箱 ${Math.round(vs.cargoWeight || 0)}/${vs.cargoCap || 0}</span>
        ${!vs.canDrive ? '<span class="v29-pill danger">需驾驶座+引擎+轮/履带/悬浮才可行驶</span>' : '<span class="v29-pill jade">可驾驶出征</span>'}
      </div>
    `;
    const vehActs = document.createElement('div');
    vehActs.className = 'v29-btn-row';
    const boardBtn = document.createElement('button');
    boardBtn.type = 'button';
    boardBtn.className = st.activeVehicleId === veh.id ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
    boardBtn.textContent = st.activeVehicleId === veh.id ? '离开战车' : '登乘出发';
    boardBtn.addEventListener('click', () => {
      if (st.activeVehicleId !== veh.id) {
        const dist = Math.hypot((veh.x ?? 0) - (g.player?.x ?? 0), (veh.y ?? 0) - (g.player?.y ?? 0));
        if (dist > 4.5 * TILE_SIZE) {
          g.toast(`【${veh.name}】距离过远（${Math.round(dist / TILE_SIZE)} 格），请先走到 4.5 格内或点「定位」前往再登乘！`, 'warn');
          return;
        }
      }
      const res = Vehicles.toggleBoardVehicle?.(g, veh.id);
      if (res?.ok && res.boarded) this.closeModal();
      else this.renderModal();
    });
    const repBtn = document.createElement('button');
    repBtn.type = 'button';
    repBtn.className = 'btn-secondary btn-sm';
    repBtn.textContent = '修复';
    repBtn.addEventListener('click', () => {
      Vehicles.repairVehicle?.(g, veh.id);
      g.syncBackpack?.();
      this.renderModal();
    });
    vehActs.append(boardBtn, repBtn);
    if (veh.gridSize < 5) {
      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'btn-secondary btn-sm';
      expBtn.textContent = `扩容 ${veh.gridSize + 1}×${veh.gridSize + 1}`;
      expBtn.addEventListener('click', () => {
        Vehicles.expandVehicleGrid?.(g, veh.id, veh.gridSize + 1);
        g.syncBackpack?.();
        this.renderModal();
      });
      vehActs.appendChild(expBtn);
    }
    const locBtn = document.createElement('button');
    locBtn.type = 'button';
    locBtn.className = 'btn-secondary btn-sm';
    locBtn.textContent = '定位';
    locBtn.addEventListener('click', () => {
      this.closeModal();
      g.panCameraToTile?.(Math.floor(veh.x / TILE_SIZE), Math.floor(veh.y / TILE_SIZE), veh.name);
    });
    vehActs.appendChild(locBtn);
    tele.appendChild(vehActs);
    topSec.appendChild(tele);

    // 交互式 N×N 拼装网格 + 右侧 13 部件调色板
    const layout = document.createElement('div');
    layout.className = 'v30-grid-layout';

    const gridWrap = document.createElement('div');
    const gridEl = document.createElement('div');
    gridEl.className = 'v30-chassis-grid';
    gridEl.id = 'v30VehicleGrid';
    gridEl.style.gridTemplateColumns = `repeat(${veh.gridSize}, minmax(0, 1fr))`;
    for (let gy = 0; gy < veh.gridSize; gy++) {
      for (let gx = 0; gx < veh.gridSize; gx++) {
        const key = `${gx},${gy}`;
        const cell = veh.parts?.[key];
        const def = cell ? Vehicles.GROUND_PART_DEFS?.[cell.partId] : null;
        const rDef = cell?.roofPartId ? Vehicles.GROUND_PART_DEFS?.[cell.roofPartId] : null;
        const cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.className = `v30-grid-cell ${cell ? 'filled' : ''}`;
        cBtn.dataset.gx = String(gx);
        cBtn.dataset.gy = String(gy);
        if (cell && def) {
          cBtn.innerHTML = `
            <span style="display:inline-flex;align-items:center;justify-content:center;">${this._pxIconHtml(cell.partId, '', 'px-icon-sm')}</span>
            <span style="font-weight:700;line-height:1.15;">${this._esc(def.name.slice(0, 4))}</span>
            <span class="mono" style="font-size:9px;color:#93c5fd;">${Math.round((cell.hp / Math.max(1, cell.maxHp)) * 100)}%</span>
          `;
          cBtn.title = `${def.name}${rDef ? ` + 顶装 ${rDef.name}` : ''} (${gx},${gy})\n左键可加装顶置炮塔/探照灯或拆卸；右键直接拆卸`;
        } else {
          cBtn.innerHTML = `<span style="opacity:0.45;">+</span><span style="font-size:9px;opacity:0.55;">(${gx},${gy})</span>`;
          cBtn.title = `空底盘位 (${gx},${gy})：点击安装当前选中部件`;
        }
        cBtn.addEventListener('click', () => {
          if (this.selectedGroundPartId === '__remove__') {
            if (cell) Vehicles.removeVehiclePart?.(g, veh.id, gx, gy);
          } else {
            const res = Vehicles.installVehiclePart?.(g, veh.id, gx, gy, this.selectedGroundPartId);
            if (!res?.ok && res?.reason === 'cell_occupied') {
              Vehicles.removeVehiclePart?.(g, veh.id, gx, gy);
            }
          }
          g.syncBackpack?.();
          this.renderModal();
        });
        cBtn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (cell) {
            Vehicles.removeVehiclePart?.(g, veh.id, gx, gy);
            g.syncBackpack?.();
            this.renderModal();
          }
        });
        gridEl.appendChild(cBtn);
      }
    }
    gridWrap.appendChild(gridEl);

    // 部件选择盘
    const palWrap = document.createElement('div');
    palWrap.className = 'v30-part-palette';
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = `v30-part-btn ${this.selectedGroundPartId === '__remove__' ? 'selected' : ''}`;
    rmBtn.innerHTML = `<b>拆卸模式</b><span style="font-size:9.5px;color:#fca5a5;">点击已装格卸下部件并返还60%材料</span>`;
    rmBtn.addEventListener('click', () => {
      this.selectedGroundPartId = '__remove__';
      this.renderModal();
    });
    palWrap.appendChild(rmBtn);

    for (const def of Object.values(Vehicles.GROUND_PART_DEFS || {})) {
      const costTxt = Object.entries(def.cost || {}).map(([k, q]) => `${ITEMS[k]?.name || k}×${q}`).join(' ');
      const pb = document.createElement('button');
      pb.type = 'button';
      pb.className = `v30-part-btn ${this.selectedGroundPartId === def.id ? 'selected' : ''}`;
      pb.title = `${def.desc}\n耗材：${costTxt}`;
      pb.innerHTML = `
        <b>${this._esc(def.name)}</b>
        <span style="font-size:9.5px;color:#cbd5e1;">${this._esc(costTxt)}</span>
      `;
      pb.addEventListener('click', () => {
        this.selectedGroundPartId = def.id;
        this.renderModal();
      });
      palWrap.appendChild(pb);
    }

    layout.append(gridWrap, palWrap);
    topSec.appendChild(layout);
    bodyEl.appendChild(topSec);

    // 货箱快速装卸区
    if ((vs.cargoCap || 0) > 0) {
      const cargoSec = document.createElement('div');
      cargoSec.className = 'v30-section';
      cargoSec.innerHTML = `<div class="v30-section-head"><span class="v30-section-title">车载货箱（${Math.round(vs.cargoWeight || 0)}/${vs.cargoCap} 格）</span></div>`;
      const cRow = document.createElement('div');
      cRow.className = 'v29-btn-row';
      const cargoItems = Object.entries(veh.cargo || {}).filter(([, q]) => q > 0);
      if (cargoItems.length > 0) {
        for (const [ik, qty] of cargoItems) {
          const ub = document.createElement('button');
          ub.type = 'button';
          ub.className = 'btn-secondary btn-sm';
          ub.textContent = `卸出 ${ITEMS[ik]?.name || ik}×${qty}`;
          ub.addEventListener('click', () => {
            Vehicles.unloadVehicleCargo?.(g, veh.id, ik, qty);
            g.syncBackpack?.();
            this.renderModal();
          });
          cRow.appendChild(ub);
        }
      } else {
        const sp = document.createElement('span');
        sp.style.cssText = 'font-size:11px;color:var(--text-muted);';
        sp.textContent = '货箱当前为空，可装入常用远征补给：';
        cRow.appendChild(sp);
      }
      for (const quickId of ['spirit_stone', 'ammo', 'iron', 'wood', 'scrap']) {
        const have = Math.floor(g.inv?.[quickId] || 0);
        if (have <= 0) continue;
        const lb = document.createElement('button');
        lb.type = 'button';
        lb.className = 'btn-secondary btn-sm';
        lb.textContent = `装入 ${ITEMS[quickId]?.name || quickId}×${Math.min(5, have)}`;
        lb.addEventListener('click', () => {
          Vehicles.loadVehicleCargo?.(g, veh.id, quickId, Math.min(5, have));
          g.syncBackpack?.();
          this.renderModal();
        });
        cRow.appendChild(lb);
      }
      cargoSec.appendChild(cRow);
      bodyEl.appendChild(cargoSec);
    }
  }

  // ===== [P] 近地轨道【巡天母舰】逐格拼装船坞（5×5 ~ 7×5） =====
  _renderOrbitalShipyardBody(bodyEl) {
    const g = this.game;
    const st = Vehicles.ensureVehiclesState?.(g);
    const ship = st?.orbitalShip;
    if (!ship) return;
    const ss = ship.stats || {};

    const sec1 = document.createElement('div');
    sec1.className = 'v30-section orbital';
    const head1 = document.createElement('div');
    head1.className = 'v30-section-head';
    head1.innerHTML = `
      <span class="v30-section-title">${this._esc(ship.name)} · 轨道船坞 (${ship.gridW}×${ship.gridH})</span>
      <div class="v29-head-pills">
        <span class="v29-pill ${ss.isOperational ? 'jade' : 'danger'}">${ss.isOperational ? '战备启航' : '需舰桥+聚变堆+4模块'}</span>
        <span class="v29-pill gold">战力 ${this._safeInt(ss.combatPower, 0)}</span>
        <span class="v29-pill sky">舰盾 ${this._safeInt(ss.shieldCap, 0)} · ${this._safeInt(ss.powerGen, 0)}/${this._safeInt(ss.powerUse, 0)}</span>
        <span class="v29-pill">驻舰 ${this._safeInt(ss.crewCount, 0)}/${this._safeInt(ss.crewCap, 0)}</span>
      </div>
    `;
    const topBtns = document.createElement('div');
    topBtns.className = 'v29-btn-row';
    if (!ss.isOperational) {
      const quickBtn = document.createElement('button');
      quickBtn.type = 'button';
      quickBtn.className = 'btn-primary btn-sm';
      quickBtn.textContent = '一键拼装基础舰体';
      quickBtn.addEventListener('click', () => {
        Vehicles.assembleStarterOrbitalShip?.(g, { free: !!g._devGodMode, useGroundInv: true });
        g.syncBackpack?.();
        this.renderModal();
      });
      topBtns.appendChild(quickBtn);
    }
    if (ship.gridW < 7) {
      const expBtn = document.createElement('button');
      expBtn.type = 'button';
      expBtn.className = 'btn-secondary btn-sm';
      expBtn.textContent = '扩建 7×5 甲板';
      expBtn.addEventListener('click', () => {
        Vehicles.expandOrbitalDeck?.(g, { free: !!g._devGodMode });
        g.syncBackpack?.();
        this.renderModal();
      });
      topBtns.appendChild(expBtn);
    }
    const portBtn = document.createElement('button');
    portBtn.type = 'button';
    portBtn.className = 'btn-secondary btn-sm';
    portBtn.textContent = '前往火箭发射井';
    portBtn.addEventListener('click', () => this.openModal('build', 'mega', { bypassLock: true }));
    topBtns.appendChild(portBtn);
    head1.appendChild(topBtns);
    sec1.appendChild(head1);

    // 轨道库存概览
    const stockEntries = Object.entries(ship.orbitStock || {}).filter(([, q]) => q > 0);
    const stockBar = document.createElement('div');
    stockBar.style.cssText = 'font-size:11px;color:#e9d5ff;padding:5px 8px;background:rgba(16,12,28,0.8);border:1px solid rgba(167,139,250,0.35);border-radius:2px;';
    stockBar.innerHTML = stockEntries.length > 0
      ? `<b>轨道舱模块库存</b>（累计接收火箭 ${this._safeInt(ship.launchesReceived, 0)} 班）：${stockEntries.map(([k, q]) => `${Vehicles.ORBITAL_MODULE_DEFS?.[k]?.name || k}×<b>${q}</b>`).join(' · ')}`
      : `轨道模块库存为空：请先在【营造 B → 巨构与移山】建成【破穹运载发射井】并点火发射模块入轨！`;
    sec1.appendChild(stockBar);

    // 交互式 5×5 ~ 7×5 轨道甲板网格 + 9 模块调色盘
    const layout = document.createElement('div');
    layout.className = 'v30-grid-layout';
    const gridEl = document.createElement('div');
    gridEl.className = 'v30-chassis-grid';
    gridEl.id = 'v30OrbitalGrid';
    gridEl.style.gridTemplateColumns = `repeat(${ship.gridW}, minmax(0, 1fr))`;

    for (let gy = 0; gy < ship.gridH; gy++) {
      for (let gx = 0; gx < ship.gridW; gx++) {
        const key = `${gx},${gy}`;
        const cell = ship.modules?.[key];
        const def = cell ? Vehicles.ORBITAL_MODULE_DEFS?.[cell.moduleId] : null;
        const cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.className = `v30-grid-cell ${cell ? 'filled orbital-cell' : ''}`;
        cBtn.dataset.gx = String(gx);
        cBtn.dataset.gy = String(gy);
        if (cell && def) {
          cBtn.innerHTML = `
            <span style="display:inline-flex;align-items:center;justify-content:center;">${this._pxIconHtml(cell.moduleId, '', 'px-icon-sm')}</span>
            <span style="font-weight:700;line-height:1.15;">${this._esc(def.name.slice(0, 4))}</span>
          `;
          cBtn.title = `${def.name} (${gx},${gy})\n${def.desc}\n右键回收至轨道仓`;
        } else {
          cBtn.innerHTML = `<span style="opacity:0.4;">+</span><span style="font-size:9px;opacity:0.5;">(${gx},${gy})</span>`;
          cBtn.title = `轨道甲板空位 (${gx},${gy})：左键安装所选模块`;
        }
        cBtn.addEventListener('click', () => {
          if (this.selectedOrbitalModId === '__remove__') {
            if (cell) Vehicles.removeOrbitalModule?.(g, gx, gy);
          } else if (cell) {
            Vehicles.removeOrbitalModule?.(g, gx, gy);
          } else {
            Vehicles.installOrbitalModule?.(g, gx, gy, this.selectedOrbitalModId, { free: !!g._devGodMode });
          }
          this.renderModal();
        });
        cBtn.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (cell) {
            Vehicles.removeOrbitalModule?.(g, gx, gy);
            this.renderModal();
          }
        });
        gridEl.appendChild(cBtn);
      }
    }

    const palWrap = document.createElement('div');
    palWrap.className = 'v30-part-palette';
    const rmBtn = document.createElement('button');
    rmBtn.type = 'button';
    rmBtn.className = `v30-part-btn ${this.selectedOrbitalModId === '__remove__' ? 'selected' : ''}`;
    rmBtn.innerHTML = `<b>回收至轨道仓</b><span style="font-size:9.5px;color:#fca5a5;">点击甲板模块无损回收入轨库存</span>`;
    rmBtn.addEventListener('click', () => {
      this.selectedOrbitalModId = '__remove__';
      this.renderModal();
    });
    palWrap.appendChild(rmBtn);

    for (const def of Object.values(Vehicles.ORBITAL_MODULE_DEFS || {})) {
      const stk = Math.floor(ship.orbitStock?.[def.id] || 0);
      const pb = document.createElement('button');
      pb.type = 'button';
      pb.className = `v30-part-btn ${this.selectedOrbitalModId === def.id ? 'selected' : ''}`;
      pb.title = def.desc;
      pb.innerHTML = `
        <b>${this._esc(def.name)}</b>
        <span style="font-size:9.5px;color:${stk > 0 ? '#a7f3d0' : '#94a3b8'};">轨存×${stk} · 战力+${def.combatPower || 0}</span>
      `;
      pb.addEventListener('click', () => {
        this.selectedOrbitalModId = def.id;
        this.renderModal();
      });
      palWrap.appendChild(pb);
    }

    layout.append(gridEl, palWrap);
    sec1.appendChild(layout);
    bodyEl.appendChild(sec1);

    // 驻舰门人与轨道支援 / 跨星域跃迁
    const sec2 = document.createElement('div');
    sec2.className = 'v30-section';
    sec2.innerHTML = `<div class="v30-section-head"><span class="v30-section-title">母舰执勤 · 大陆支援 · 跨星域跃迁</span></div>`;
    const supRow = document.createElement('div');
    supRow.className = 'v29-btn-row';
    for (const [act, lbl] of [['hover_support', '九州悬停护航'], ['orbital_lance', '船首轨道光矛'], ['drop_pod', '空投战备补给舱']]) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = ss.isOperational ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
      sb.disabled = !ss.isOperational;
      sb.textContent = lbl;
      sb.addEventListener('click', () => {
        Vehicles.callOrbitalShipSupport?.(g, act);
        g.syncBackpack?.();
        this.renderModal();
      });
      supRow.appendChild(sb);
    }
    const safeCosmos = ensureCosmicState(g);
    const maxScale = Math.min(Cosmos.MAX_COSMIC_SCALE || 64, Math.max(0, safeCosmos.maxScale || 0));
    const scaleSel = document.createElement('select');
    scaleSel.className = 'v29-select';
    for (let s = 0; s <= maxScale; s++) {
      const opt = document.createElement('option');
      opt.value = String(s);
      opt.textContent = `第${s}重 · ${getScaleMeta(s)?.shortName || `星域${s}`}`;
      if (ship.scaleIndex === s) opt.selected = true;
      scaleSel.appendChild(opt);
    }
    const warpBtn = document.createElement('button');
    warpBtn.type = 'button';
    warpBtn.className = ss.isOperational ? 'btn-secondary btn-sm' : 'btn-secondary btn-sm';
    warpBtn.disabled = !ss.isOperational;
    warpBtn.textContent = '整舰跃迁';
    warpBtn.addEventListener('click', () => {
      const sc = Number(scaleSel.value) || 0;
      if (typeof Cosmos.warpOrbitalShipToScale === 'function') Cosmos.warpOrbitalShipToScale(g, sc, 'capital');
      else Vehicles.warpOrbitalShip?.(g, sc, 'capital');
      this.renderModal();
    });
    supRow.append(scaleSel, warpBtn);
    sec2.appendChild(supRow);

    // 驻舰门人指派
    const living = (g.disciples || []).filter(d => d && !d.dead && d.hp > 0 && !d._isAllyReinforcement && !d.isAllyReinforcement);
    const crewSet = new Set((ship.crewIds || []).map(String));
    const crewRow = document.createElement('div');
    crewRow.className = 'v29-btn-row';
    crewRow.style.marginTop = '4px';
    const crewLbl = document.createElement('span');
    crewLbl.style.cssText = 'font-size:11px;color:#d6cab5;';
    crewLbl.textContent = `驻舰执勤门人 (${ship.crewIds.length}/${ss.crewCap || 0})：`;
    crewRow.appendChild(crewLbl);
    if (living.length === 0) {
      const none = document.createElement('span');
      none.style.cssText = 'font-size:11px;color:var(--text-muted);';
      none.textContent = '宗门暂无常驻门人';
      crewRow.appendChild(none);
    } else {
      for (const d of living.slice(0, 8)) {
        const assigned = crewSet.has(String(d.id));
        const cb = document.createElement('button');
        cb.type = 'button';
        cb.className = assigned ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
        cb.textContent = `${assigned ? '[已成] 驻舰:' : '+ 登舰:'} ${d.name}`;
        cb.addEventListener('click', () => {
          if (assigned) Vehicles.unassignOrbitalCrew?.(g, d.id);
          else Vehicles.assignOrbitalCrew?.(g, d.id);
          this.renderModal();
        });
        crewRow.appendChild(cb);
      }
    }
    sec2.appendChild(crewRow);
    bodyEl.appendChild(sec2);
  }

  // ===== [M] 九州与星海：天机威胁 · 三幕天外升维链 · 巡天母舰状态条（严格渐进隐藏） =====
  _renderV30WorldThreatPanel(wrapEl, onRefresh) {
    const g = this.game;
    const unlockedAny = !!(
      g._devGodMode
      || g.isUnlocked('raid_director')
      || g.isUnlocked('offworld_events')
      || g.isUnlocked('orbital_ship')
      || g.raidDirector?.activeRaid
      || g.raidDirector?.activeOffworld
    );
    if (!unlockedAny) {
      wrapEl.classList.add('hidden');
      wrapEl.innerHTML = '';
      return;
    }
    wrapEl.classList.remove('hidden');
    wrapEl.innerHTML = '';

    const ts = RaidDirector.getThreatSummary?.(g) || {};
    const shipSum = Vehicles.getOrbitalShipCombatSummary?.(g) || {};
    const completedActs = Array.isArray(ts.completedActs) ? ts.completedActs : [];

    const head = document.createElement('div');
    head.className = 'v29-collapse-head';
    head.innerHTML = `
      <span class="v29-collapse-title">${this.v30WorldBarCollapsed ? '[+]' : '[-]'} 天机威胁 · 三幕天外升维链 · 巡天母舰</span>
      <div class="v29-head-pills">
        <span class="v29-pill" style="border-color:${this._esc(ts.tierColor || '#fbbf24')};color:${this._esc(ts.tierColor || '#fbbf24')}">威胁 ${this._safeInt(ts.score, 0)} · ${this._esc(ts.tierLabel || '平静')}</span>
        <span class="v29-pill sky">天外升维 ${completedActs.length}/3 幕</span>
        ${shipSum.isOperational ? `<span class="v29-pill jade">巡天仙舰战力 ${this._safeInt(shipSum.combatPower, 0)}</span>` : ''}
      </div>
    `;
    head.addEventListener('click', () => {
      this.v30WorldBarCollapsed = !this.v30WorldBarCollapsed;
      g.audio?.play?.('click');
      this._renderV30WorldThreatPanel(wrapEl, onRefresh);
    });
    wrapEl.appendChild(head);
    if (this.v30WorldBarCollapsed) return;

    const bd = ts.breakdown || {};
    const metaRow = document.createElement('div');
    metaRow.className = 'v29-meter-row';
    metaRow.innerHTML = `
      <span class="v29-meter">财富 ${this._safeInt(bd.wealth, 0)}</span>
      <span class="v29-meter">电网 ${this._safeInt(bd.power, 0)}</span>
      <span class="v29-meter">巨构 ${this._safeInt(bd.megastructures, 0)}</span>
      <span class="v29-meter">修为 ${this._safeInt(bd.cultivation, 0)}</span>
      <span class="v29-meter">声波 ${this._safeInt(bd.noise, 0)}</span>
      <span class="v29-meter">已破敌袭 ${this._safeInt(ts.totalRaidsDefeated, 0)} 次</span>
    `;
    wrapEl.appendChild(metaRow);

    const actsGrid = document.createElement('div');
    actsGrid.className = 'v30-subgrid';
    for (const act of Object.values(RaidDirector.OFFWORLD_ACTS || {})) {
      const done = completedActs.includes(act.id);
      const isCur = ts.activeOffworldEvent?.actId === act.id;
      const isNext = !done && ts.nextOffworldAct === act.id;
      const card = document.createElement('div');
      card.className = `v30-mini-card ${done ? 'active' : isCur ? 'equipped' : ''}`;
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <b>${this._esc(act.shortName)}</b>
          <span class="badge-tag">${done ? '[已成] 已通关' : isCur ? '进行中' : `第${act.actNumber}幕`}</span>
        </div>
        <div style="font-size:10.5px;color:#d6cab5;line-height:1.35;">${this._esc(act.desc)}</div>
      `;
      if (isNext && !ts.activeOffworldEvent && (g._devGodMode || g.isUnlocked('offworld_events'))) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'btn-primary btn-sm';
        tb.textContent = `侦测并触发第${act.actNumber}幕`;
        tb.addEventListener('click', () => {
          this.closeModal();
          RaidDirector.triggerOffworldEvent?.(g, act.id, { force: !!g._devGodMode });
        });
        card.appendChild(tb);
      } else if (isCur && act.id === 'act2_orbital_scout' && Megastructures.hasCommissionedMegastructure?.(g, 'orbital_railcannon')) {
        const rcState = this._getRailcannonFireState(g);
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = rcState.canFire ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
        sb.disabled = !rcState.canFire;
        sb.textContent = !rcState.hasPower
          ? '电力不足 (需防御供电≥25%)'
          : (rcState.canFire ? '发射拒止炮击落' : `拒止炮充能中 (${rcState.chargePct}%)`);
        sb.title = rcState.canFire
          ? '发射九霄乾坤拒止巨炮击落高轨侦察阵列'
          : (!rcState.hasPower ? '灵能电网防御回路供电不足（需 gen > 0 且 ≥ 25%）' : `拒止巨炮蓄能未满（当前 ${rcState.chargePct}%/100%）`);
        sb.addEventListener('click', () => {
          RaidDirector.fireRailcannonAtScout?.(g);
          onRefresh?.();
        });
        card.appendChild(sb);
      }
      actsGrid.appendChild(card);
    }
    wrapEl.appendChild(actsGrid);

    const footRow = document.createElement('div');
    footRow.className = 'v29-btn-row';
    if (g._devGodMode || g.isUnlocked('megastructures')) {
      const mb = document.createElement('button');
      mb.type = 'button';
      mb.className = 'btn-secondary btn-sm';
      mb.textContent = '巨构与发射井';
      mb.addEventListener('click', () => this.openModal('build', 'mega', { bypassLock: true }));
      footRow.appendChild(mb);
    }
    if (g._devGodMode || g.isUnlocked('orbital_ship') || shipSum.unlocked) {
      const ob = document.createElement('button');
      ob.type = 'button';
      ob.className = 'btn-primary btn-sm';
      ob.textContent = '进入巡天母舰船坞';
      ob.addEventListener('click', () => this.openModal('colony', 'orbital', { bypassLock: true }));
      footRow.appendChild(ob);
    }
    if (footRow.childElementCount > 0) wrapEl.appendChild(footRow);
  }

  // ===== v3.1.0 实时联机房间弹窗 & 底部 Enter 快捷聊天气泡条 =====
  toggleCoopChatBar(forceState = null) {
    const g = this.game;
    const bar = document.getElementById('coopChatBar');
    if (!bar) return false;
    const next = forceState !== null ? !!forceState : !this.coopChatOpen;
    if (next && !g.multiplayer?.connected) {
      bar.classList.add('hidden');
      this.coopChatOpen = false;
      return false;
    }
    this.coopChatOpen = next;
    bar.classList.toggle('hidden', !next);
    if (next) {
      const inp = document.getElementById('coopChatInput');
      if (inp) {
        setTimeout(() => inp.focus(), 10);
      }
    }
    return next;
  }

  _copyTextWithFallback(text) {
    const g = this.game;
    const done = () => {
      g.audio?.play?.('coin');
      g.toast('已复制微信邀请链接！直接发给好友点击即可一键进房开黑！', 'good');
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => {
        try {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          done();
        } catch (_) {
          g.toast(`邀请链接：${text}`, 'info');
        }
      });
    } else {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      } catch (_) {
        g.toast(`邀请链接：${text}`, 'info');
      }
    }
  }

  _updateCoopInviteBanner(mpSt) {
    const g = this.game;
    const realmInv = mpSt?.connected && mpSt?.pendingRealmInvite && !Realm.isSecretRealmActive?.(g)
      ? mpSt.pendingRealmInvite
      : null;
    const spaceInv = mpSt?.connected && mpSt?.pendingSpaceInvite && !SpaceBattle.isSpaceBattleActive?.(g)
      ? mpSt.pendingSpaceInvite
      : null;

    let banner = document.getElementById('coopEndgameInviteBanner');
    if (!realmInv && !spaceInv) {
      if (banner) banner.classList.add('hidden');
      this._lastCoopInviteSig = '';
      return;
    }

    const sig = `${realmInv?.runId || ''}|${spaceInv?.battleId || ''}`;
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'coopEndgameInviteBanner';
      banner.style.cssText = 'position:fixed;top:56px;left:50%;transform:translateX(-50%);z-index:72;display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:7px 12px;border-radius:10px;border:1px solid rgba(56,249,215,0.65);background:rgba(10,18,28,0.94);box-shadow:0 8px 24px rgba(0,0,0,0.45);color:#e2e8f0;font-size:12px;';
      document.body.appendChild(banner);
    }
    banner.classList.remove('hidden');
    if (this._lastCoopInviteSig === sig) return;
    this._lastCoopInviteSig = sig;
    banner.innerHTML = '';

    if (realmInv) {
      const themeName = Realm.REALM_THEMES?.[realmInv.themeId]?.name || '上古秘境';
      const span = document.createElement('span');
      span.innerHTML = `<b style="color:#fde68a;">[秘境邀约]</b> ${this._esc(realmInv.hostName || '仙友')} 邀请共闯 6 层【${this._esc(themeName)}】`;
      const btnJoin = document.createElement('button');
      btnJoin.type = 'button';
      btnJoin.className = 'btn-primary btn-sm';
      btnJoin.textContent = '加入 6 层上古秘境';
      btnJoin.addEventListener('click', () => {
        Multiplayer.acceptPendingRealmInvite?.(g);
        this.updateHud();
      });
      const btnDismiss = document.createElement('button');
      btnDismiss.type = 'button';
      btnDismiss.className = 'btn-secondary btn-sm';
      btnDismiss.textContent = '暂缓';
      btnDismiss.addEventListener('click', () => {
        if (g.multiplayer) g.multiplayer.pendingRealmInvite = null;
        this.updateHud();
      });
      banner.append(span, btnJoin, btnDismiss);
    }

    if (spaceInv) {
      const span = document.createElement('span');
      span.innerHTML = `<b style="color:#38f9d7;">[星战邀约]</b> ${this._esc(spaceInv.hostName || '仙友')} 开启深空会战【${this._esc(spaceInv.targetName || '星域战场')}】`;
      const btnJoin = document.createElement('button');
      btnJoin.type = 'button';
      btnJoin.className = 'btn-primary btn-sm';
      btnJoin.textContent = '跃迁参战 360° 深空星舰战';
      btnJoin.addEventListener('click', () => {
        Multiplayer.acceptPendingSpaceInvite?.(g);
        this.updateHud();
      });
      const btnDismiss = document.createElement('button');
      btnDismiss.type = 'button';
      btnDismiss.className = 'btn-secondary btn-sm';
      btnDismiss.textContent = '暂缓';
      btnDismiss.addEventListener('click', () => {
        if (g.multiplayer) g.multiplayer.pendingSpaceInvite = null;
        this.updateHud();
      });
      banner.append(span, btnJoin, btnDismiss);
    }
  }

  _buildTitleLaunchOptions(nick = '') {
    const cw = this._cwState || null;
    const sectInput = document.getElementById('inputSectName')?.value?.trim() || '';
    const nameInput = document.getElementById('inputPlayerName')?.value?.trim() || '';
    const originInput = document.getElementById('selectOrigin')?.value || '';
    const storytellerInput = document.getElementById('selectStoryteller')?.value || '';

    const playerName = (String(nick || '').trim() || cw?.playerHero?.name || cw?.playerName || nameInput || '御剑仙友').slice(0, 14);
    const sectName = (cw?.sectName || sectInput || '万象联机宗').slice(0, 20);
    const origin = originInput || 'cultivator';
    const storyteller = cw?.storyteller || storytellerInput || 'classic_chronicler';
    const colonists = Array.isArray(cw?.colonists) && cw.colonists.length > 0
      ? cw.colonists
      : (Array.isArray(this._rolledStartingColonists) ? this._rolledStartingColonists : null);

    let playerAppearance = null;
    let playerProfile = null;
    if (cw?.playerHero && typeof cw.playerHero === 'object') {
      const hero = cw.playerHero;
      if (hero.appearance && typeof hero.appearance === 'object') {
        playerAppearance = { ...hero.appearance };
      }
      playerProfile = {
        ...hero,
        name: playerName,
        ...(playerAppearance ? { appearance: { ...playerAppearance } } : {}),
      };
    }

    if (playerAppearance) {
      try {
        window.localStorage?.setItem('lingshu_coop_appearance', JSON.stringify(playerAppearance));
      } catch (_) {}
    } else {
      try {
        const raw = window.localStorage?.getItem('lingshu_coop_appearance');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') playerAppearance = parsed;
        }
      } catch (_) {}
    }

    return {
      sectName,
      playerName,
      origin,
      guided: false,
      skipPrologue: true,
      storyteller,
      ...(colonists ? { colonists, startingColonists: colonists } : {}),
      ...(playerAppearance ? { playerAppearance } : {}),
      ...(playerProfile ? { playerProfile } : {}),
    };
  }

  _renderCoopModalBody(bodyEl) {
    const g = this.game;
    const shell = document.createElement('div');
    shell.className = 'coop-modal-shell';
    bodyEl.appendChild(shell);

    const ensureWorldStarted = (nick, extraOpts = {}) => {
      if (!g.running) {
        const launchOpts = this._buildTitleLaunchOptions(nick);
        g.startNewGame({ ...launchOpts, ...extraOpts, isolateCoopSave: true });
      }
    };

    const draw = () => {
      if (!shell.isConnected || this.currentModal !== 'coop') return;
      const st = Multiplayer.getMultiplayerStatus?.(g) || { active: false, connected: false, peers: [] };
      const curNickEl = shell.querySelector('#coopNickInput');
      const curCodeEl = shell.querySelector('#coopJoinCodeInput');
      const typedNick = curNickEl ? curNickEl.value : (st.nickname || g.player?.name || this._cwState?.playerHero?.name || '太初掌门');
      const typedCode = curCodeEl ? curCodeEl.value : '';
      const activeId = document.activeElement?.id || '';

      shell.innerHTML = '';
      const card = document.createElement('div');
      card.className = 'coop-room-card';

      if (st.connected || st.connecting || st.reconnecting) {
        const statusTxt = st.connected
          ? `已连接 · ${st.playerCount}/${st.maxPlayers}人${st.rttMs ? ` · ${st.rttMs}ms` : ''}`
          : st.reconnecting ? '断线重连中...' : '正在连接云端仙域...';
        const roleTxt = st.isHost ? '房主' : '队友';
        card.innerHTML = `
          <div class="coop-code-banner">
            <div>
              <div style="font-size:11px;color:#94a3b8;">当前联机房间码（好友输入即进）</div>
              <div class="coop-code-digits" id="coopRoomCodeText">${this._esc(st.roomCode)}</div>
            </div>
            <div class="v29-head-pills">
              <span class="v29-pill jade">${this._esc(statusTxt)}</span>
              <span class="v29-pill gold">${roleTxt}</span>
            </div>
          </div>
          <div class="coop-invite-row">
            <input id="coopInviteUrlInput" class="coop-invite-input" type="text" readonly value="${this._esc(st.inviteUrl)}" />
            <button type="button" id="btnCopyCoopInvite" class="btn-primary btn-sm">复制邀请链接</button>
          </div>
          <div id="coopPendingInvitesSlot"></div>
          <div style="font-size:11.5px;color:#cbd5e1;font-weight:700;">同房仙友 (${st.playerCount}/${st.maxPlayers})</div>
          <div class="coop-peer-list" id="coopPeerList"></div>
          <div id="coopTreasurySlot"></div>
          <div class="coop-quick-signals" id="coopModalSignals">
            <span style="font-size:11px;color:#94a3b8;">快捷信号 (游戏内按 Enter)：</span>
            <button type="button" class="coop-sig-btn" data-sig="集火！">集火！</button>
            <button type="button" class="coop-sig-btn" data-sig="来建家">来建家</button>
            <button type="button" class="coop-sig-btn" data-sig="开战车！">开战车！</button>
            <button type="button" class="coop-sig-btn" data-sig="救命！">救命！</button>
          </div>
          <div class="v29-btn-row" style="justify-content:space-between;margin-top:4px;">
            <button type="button" id="btnCoopBackToWorld" class="btn-primary btn-sm">返回联机战场</button>
            <button type="button" id="btnCoopLeaveRoom" class="btn-danger btn-sm">退出房间</button>
          </div>
        `;

        // 1) 终局联机邀约条 (6 层上古秘境 / 360° 深空星舰战)
        const invSlot = card.querySelector('#coopPendingInvitesSlot');
        if (invSlot && (st.pendingRealmInvite || st.pendingSpaceInvite)) {
          const invBox = document.createElement('div');
          invBox.style.cssText = 'display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:8px;border:1px solid rgba(56,249,215,0.45);background:rgba(12,26,38,0.82);margin:4px 0;';
          if (st.pendingRealmInvite) {
            const ri = st.pendingRealmInvite;
            const themeName = Realm.REALM_THEMES?.[ri.themeId]?.name || '上古秘境';
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';
            row.innerHTML = `<span style="font-size:11.5px;color:#fde68a;">[秘境邀约] ${this._esc(ri.hostName || '仙友')} 开启 6 层【${this._esc(themeName)}】</span>`;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'btnCoopJoinRealmInvite';
            btn.className = 'btn-primary btn-sm';
            btn.textContent = '加入 6 层上古秘境';
            btn.addEventListener('click', () => {
              const res = Multiplayer.acceptPendingRealmInvite?.(g);
              if (res?.ok) {
                this.closeModal();
                this.updateHud();
              } else {
                g.toast('加入秘境失败，请确认邀请仍有效', 'warn');
              }
            });
            row.appendChild(btn);
            invBox.appendChild(row);
          }
          if (st.pendingSpaceInvite) {
            const si = st.pendingSpaceInvite;
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';
            row.innerHTML = `<span style="font-size:11.5px;color:#38f9d7;">[星战邀约] ${this._esc(si.hostName || '仙友')} 发起深空会战【${this._esc(si.targetName || '星域战场')}】</span>`;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = 'btnCoopJoinSpaceInvite';
            btn.className = 'btn-primary btn-sm';
            btn.textContent = '跃迁参战 360° 深空星舰战';
            btn.addEventListener('click', () => {
              const res = Multiplayer.acceptPendingSpaceInvite?.(g);
              if (res?.ok) {
                this.closeModal();
                this.updateHud();
              } else {
                g.toast('跃迁参战失败，请确认星战仍在进行', 'warn');
              }
            });
            row.appendChild(btn);
            invBox.appendChild(row);
          }
          invSlot.appendChild(invBox);
        }

        // 2) 同房仙友列表
        const peerList = card.querySelector('#coopPeerList');
        const selfChip = document.createElement('div');
        selfChip.className = 'coop-peer-chip';
        selfChip.innerHTML = `<span class="coop-peer-dot" style="background:${this._esc(st.color || '#38f9d7')}"></span><b>${this._esc(st.nickname)}</b><span style="color:var(--gold);font-size:10px;">${st.isHost ? '房主·我' : '我'}</span>`;
        peerList.appendChild(selfChip);
        for (const p of (st.peers || [])) {
          const pc = document.createElement('div');
          pc.className = 'coop-peer-chip';
          pc.innerHTML = `<span class="coop-peer-dot" style="background:${this._esc(p.color || '#fbbf24')}"></span><b>${this._esc(p.nickname)}</b><span style="font-size:10px;color:#94a3b8;">${p.isHost ? '房主' : `${Math.round(p.hp || 100)}`}</span>`;
          peerList.appendChild(pc);
        }

        // 3) 宗门共修灵库 (Shared Co-op Treasury) + 原地赠予队友
        const trSlot = card.querySelector('#coopTreasurySlot');
        if (trSlot) {
          const treasury = NetAuthority.ensureCoopTreasury(g);
          const trBox = document.createElement('div');
          trBox.style.cssText = 'padding:8px 10px;border-radius:8px;border:1px solid rgba(212,166,82,0.34);background:rgba(15,23,36,0.78);display:flex;flex-direction:column;gap:6px;';
          const trHead = document.createElement('div');
          trHead.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:6px;';
          trHead.innerHTML = '<b style="font-size:12px;color:#e6bc66;">宗门共修灵库（房主权威托管 · 存取互通）</b><span style="font-size:10.5px;color:#94a3b8;">点击快速存入/取出或原地赠礼</span>';
          trBox.appendChild(trHead);

          const trEntries = Object.entries(treasury.items || {}).filter(([, q]) => Number(q) > 0);
          const trList = document.createElement('div');
          trList.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;';
          if (trEntries.length === 0) {
            trList.innerHTML = '<span style="font-size:11px;color:#94a3b8;">共修灵库暂空，可从下方背包一键存入物资供队友取用。</span>';
          } else {
            for (const [itemId, qty] of trEntries.slice(0, 12)) {
              const name = ITEMS[itemId]?.name || itemId;
              const pill = document.createElement('div');
              pill.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border-radius:6px;background:rgba(30,41,59,0.85);border:1px solid rgba(148,163,184,0.22);font-size:11px;';
              pill.innerHTML = `<span style="color:#fde68a;">${this._esc(name)} ×${Math.floor(qty)}</span>`;
              const w1 = document.createElement('button');
              w1.type = 'button';
              w1.className = 'btn-secondary btn-sm';
              w1.style.cssText = 'padding:1px 5px;font-size:10px;';
              w1.textContent = '取1';
              w1.addEventListener('click', () => {
                NetAuthority.dispatchCommand(g, 'treasury:withdraw', { itemId, qty: 1 }, {
                  onAck: (ack) => {
                    if (ack?.ok) g.toast(`已从共修灵库取出【${name} ×1】`, 'good');
                    else g.toast(`取出失败（${ack?.reason || '库存不足'}）`, 'warn');
                    this.updateHud();
                    draw();
                  },
                });
                if (st.isHost) draw();
              });
              pill.appendChild(w1);
              if (qty >= 10) {
                const w10 = document.createElement('button');
                w10.type = 'button';
                w10.className = 'btn-secondary btn-sm';
                w10.style.cssText = 'padding:1px 5px;font-size:10px;';
                w10.textContent = '取10';
                w10.addEventListener('click', () => {
                  NetAuthority.dispatchCommand(g, 'treasury:withdraw', { itemId, qty: 10 }, {
                    onAck: (ack) => {
                      if (ack?.ok) g.toast(`已从共修灵库取出【${name} ×10】`, 'good');
                      this.updateHud();
                      draw();
                    },
                  });
                  if (st.isHost) draw();
                });
                pill.appendChild(w10);
              }
              trList.appendChild(pill);
            }
          }
          trBox.appendChild(trList);

          // 快捷存入 & 原地赠予行
          const depCandidates = Object.entries(g.inv || {})
            .filter(([id, q]) => Math.floor(Number(q) || 0) > 0 && ITEMS[id] && id !== 'science')
            .sort((a, b) => Number(b[1]) - Number(a[1]))
            .slice(0, 6);
          if (depCandidates.length > 0) {
            const depRow = document.createElement('div');
            depRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:5px;padding-top:5px;border-top:1px solid rgba(148,163,184,0.16);';
            for (const [itemId, qty] of depCandidates) {
              const name = ITEMS[itemId]?.name || itemId;
              const chip = document.createElement('div');
              chip.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border-radius:6px;background:rgba(15,23,42,0.85);border:1px solid rgba(56,249,215,0.22);font-size:11px;';
              chip.innerHTML = `<span style="color:#cbd5e1;">${this._esc(name)}(${Math.floor(qty)})</span>`;
              const dBtn = document.createElement('button');
              dBtn.type = 'button';
              dBtn.className = 'btn-primary btn-sm';
              dBtn.style.cssText = 'padding:1px 5px;font-size:10px;';
              const depQty = qty >= 10 ? 5 : 1;
              dBtn.textContent = `存${depQty}`;
              dBtn.addEventListener('click', () => {
                NetAuthority.dispatchCommand(g, 'treasury:deposit', { itemId, qty: depQty }, {
                  onAck: (ack) => {
                    if (ack?.ok) g.toast(`已向共修灵库存入【${name} ×${depQty}】`, 'good');
                    else g.toast(`存入失败（${ack?.reason || '库存不足'}）`, 'warn');
                    this.updateHud();
                    draw();
                  },
                });
                if (st.isHost) draw();
              });
              const giftBtn = document.createElement('button');
              giftBtn.type = 'button';
              giftBtn.className = 'btn-secondary btn-sm';
              giftBtn.style.cssText = 'padding:1px 5px;font-size:10px;';
              giftBtn.textContent = '原地赠予队友';
              giftBtn.addEventListener('click', () => {
                const dropRes = NetAuthority.dropCoopGift(g, itemId, 1, {
                  onAck: (ack) => {
                    if (ack?.ok) g.toast(`已在脚下投放赠礼【${name} ×1】，队友靠近按 [F] 即可拾取！`, 'good');
                    else g.toast(`投放赠礼失败（${ack?.reason || '库存不足'}）`, 'warn');
                    this.updateHud();
                    draw();
                  },
                });
                if (st.isHost && dropRes?.ok) {
                  g.toast(`已在脚下投放赠礼【${name} ×1】，队友靠近按 [F] 即可拾取！`, 'good');
                  draw();
                }
              });
              chip.append(dBtn, giftBtn);
              depRow.appendChild(chip);
            }
            trBox.appendChild(depRow);
          }
          trSlot.appendChild(trBox);
        }

        card.querySelector('#btnCopyCoopInvite')?.addEventListener('click', () => {
          this._copyTextWithFallback(st.inviteUrl);
        });
        card.querySelectorAll('#coopModalSignals .coop-sig-btn').forEach(sb => {
          sb.addEventListener('click', () => {
            Multiplayer.sendChatBubble?.(g, sb.dataset.sig || sb.textContent);
            this.closeModal();
          });
        });
        card.querySelector('#btnCoopBackToWorld')?.addEventListener('click', () => this.closeModal());
        card.querySelector('#btnCoopLeaveRoom')?.addEventListener('click', () => {
          Multiplayer.leaveRoom?.(g);
          g.ui?.updateHud?.();
          draw();
        });
      } else {
        const previewHero = this._cwState?.playerHero || null;
        const previewPortrait = (!g.running && previewHero) ? this._getPortraitUrlForDir(previewHero, 'south') : '';
        card.innerHTML = `
          <div style="font-size:12px;color:#ccfbf1;line-height:1.45;">
            无需注册账号，免费直连联机实时房间（本地/局域网自动直连本机服，公网直连云端仙域）！建房后复制邀请链接发给好友，点开秒进同屏打怪、共修灵库、6 层秘境与深空星舰战！
          </div>
          ${!g.running ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border-radius:8px;border:1px solid rgba(212,166,82,0.32);background:rgba(20,25,38,0.72);">
            <div style="display:flex;align-items:center;gap:8px;">
              ${previewPortrait ? `<img src="${previewPortrait}" alt="hero" style="width:32px;height:32px;border-radius:6px;border:1px solid rgba(212,166,82,0.45);image-rendering:pixelated;" />` : ''}
              <div style="font-size:11px;color:#fde68a;line-height:1.35;">
                <b>掌门定制形象已就绪</b>
                <div style="color:#94a3b8;">建房或加入房间时自动携带你的四向 Q 版外观与道号</div>
              </div>
            </div>
            <button type="button" id="btnCoopOpenStudio" class="btn-secondary btn-sm">先去定制形象</button>
          </div>
          ` : ''}
          <div class="coop-form-row">
            <span style="font-size:12px;color:#fde68a;font-weight:700;min-width:54px;">我的道号</span>
            <input id="coopNickInput" class="coop-text-input" type="text" maxlength="14" value="${this._esc(typedNick)}" placeholder="输入你的昵称" />
          </div>
          <button type="button" id="btnCoopCreateRoom" class="btn-primary btn-lg" style="width:100%;">创建房间 · 一键生成邀请链接</button>
          <div style="display:flex;align-items:center;gap:8px;margin:2px 0;color:#64748b;font-size:11px;">
            <span style="flex:1;height:1px;background:rgba(148,163,184,0.22);"></span>
            <span>或者输入好友房间码加入</span>
            <span style="flex:1;height:1px;background:rgba(148,163,184,0.22);"></span>
          </div>
          <div class="coop-form-row">
            <input id="coopJoinCodeInput" class="coop-text-input mono" type="text" maxlength="12" value="${this._esc(typedCode)}" placeholder="输入 6 位房间码，如 AB12CD" style="text-transform:uppercase;letter-spacing:2px;" />
            <button type="button" id="btnCoopJoinRoom" class="btn-secondary btn-lg">加入房间</button>
          </div>
          ${st.lastError ? `<div style="font-size:11px;color:#fca5a5;">${this._esc(st.lastError)}</div>` : ''}
        `;
        card.querySelector('#btnCoopOpenStudio')?.addEventListener('click', () => {
          const nickVal = (card.querySelector('#coopNickInput')?.value || '').trim();
          if (nickVal && this._cwState) {
            this._cwState.playerName = nickVal;
            if (this._cwState.playerHero) this._cwState.playerHero.name = nickVal;
          }
          this.closeModal();
          this._openColonyWizard({ step: 3, selectHero: true });
        });
        card.querySelector('#btnCoopCreateRoom')?.addEventListener('click', () => {
          const nick = (card.querySelector('#coopNickInput')?.value || '').trim() || '太初掌门';
          ensureWorldStarted(nick, { isCoopIsolatedWorld: false });
          const res = Multiplayer.createRoom?.(g, nick);
          if (res?.ok) {
            g.ui?.updateHud?.();
            this.openModal('coop', null, { bypassLock: true });
          }
        });
        const doJoin = () => {
          const nick = (card.querySelector('#coopNickInput')?.value || '').trim() || '御剑仙友';
          const code = (card.querySelector('#coopJoinCodeInput')?.value || '').trim().toUpperCase();
          if (!code) {
            g.toast('请输入好友分享的 6 位房间码！', 'warn');
            return;
          }
          ensureWorldStarted(nick, { isCoopIsolatedWorld: true });
          const res = Multiplayer.joinRoom?.(g, code, nick);
          if (res?.ok) {
            g.ui?.updateHud?.();
            this.openModal('coop', null, { bypassLock: true });
          }
        };
        card.querySelector('#btnCoopJoinRoom')?.addEventListener('click', doJoin);
        card.querySelector('#coopJoinCodeInput')?.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); doJoin(); }
        });
      }
      shell.appendChild(card);
      if (activeId && shell.querySelector(`#${activeId}`)) {
        try { shell.querySelector(`#${activeId}`).focus(); } catch (_) {}
      }
    };

    draw();
    let lastSig = '';
    this._coopPollTimer = setInterval(() => {
      if (this.currentModal !== 'coop' || !shell.isConnected) {
        clearInterval(this._coopPollTimer);
        this._coopPollTimer = null;
        return;
      }
      const st = Multiplayer.getMultiplayerStatus?.(g);
      const sig = `${st?.connected ? 1 : 0}:${st?.connecting ? 1 : 0}:${st?.roomCode || ''}:${st?.playerCount || 1}:${st?.isHost ? 1 : 0}:${st?.rttMs || 0}:${(st?.peers || []).map(p => p.playerId).join(',')}:${st?.coopTreasury?.rev || 0}:${st?.pendingRealmInvite?.runId || ''}:${st?.pendingSpaceInvite?.battleId || ''}`;
      if (sig !== lastSig) {
        lastSig = sig;
        // 仅当未在输入框键入时自动重绘（连房/进人/灵库变更/邀约到达实时刷新，不打断输入）
        if (st?.connected || st?.connecting || st?.reconnecting) draw();
      }
    }, 650);
  }

  // ============================================================================
  // v3.6.0 五象融合专属交互面板：百味丹鼎 / 淬炼熔合 / 宗门工单 / 万象供奉
  // ============================================================================

  _renderAlchemyPotBody(bodyEl) {
    return renderGraphicalCraftSpecials(this, bodyEl, 'alchemy_pot');
  }

  _renderAlchemyPotBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const sf = SandboxFusion.ensureSandboxFusionState(g);
    if (!Array.isArray(this._alchemyPotSlots) || this._alchemyPotSlots.length !== 4) {
      this._alchemyPotSlots = [null, null, null, null];
    }

    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';

    // 1) 四格自由投料丹鼎区
    const potCard = document.createElement('div');
    potCard.style.cssText = 'padding:12px;border:1px solid rgba(212,166,82,0.35);border-radius:10px;background:rgba(20,25,36,0.72);';
    const filled = this._alchemyPotSlots.filter(Boolean);
    const evalRes = filled.length === 4 ? SandboxFusion.evaluateAlchemyPot(this._alchemyPotSlots) : null;
    const tagSummary = (() => {
      const acc = {};
      for (const id of filled) {
        for (const [k, v] of Object.entries(SandboxFusion.ALCHEMY_INGREDIENT_TAGS[id] || {})) {
          acc[k] = Number(((acc[k] || 0) + v).toFixed(1));
        }
      }
      const mapLbl = { grain: '谷物', herb: '草药', meat: '兽肉', fish: '鱼鲜', spirit: '灵韵', sweet: '甜果', cold: '寒冰', rare: '稀世', fuel: '炭火', inedible: '杂物' };
      const parts = Object.entries(acc).filter(([k]) => mapLbl[k]).map(([k, v]) => `${mapLbl[k]} ${v}`);
      return parts.length ? parts.join(' · ') : '请点击下方已有灵材装入 4 格丹鼎';
    })();

    potCard.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <b style="color:#e6bc66;font-size:14px;">天工百味丹鼎（四格自由配伍 · 已解锁图谱 ${sf.discoveredPotFormulas.length}/${SandboxFusion.ALCHEMY_POT_FORMULAS.length}）</b>
        <span style="font-size:11px;color:#94a3b8;">任意 4 份灵材按灵性标签求值成丹</span>
      </div>
      <div style="font-size:12px;color:#38f9d7;margin-bottom:8px;">当前灵性配比：${this._esc(tagSummary)}</div>
    `;

    const slotRow = document.createElement('div');
    slotRow.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:10px;';
    for (let i = 0; i < 4; i++) {
      const sid = this._alchemyPotSlots[i];
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn-secondary';
      sb.style.cssText = 'padding:10px 6px;min-height:48px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;';
      if (sid && ITEMS[sid]) {
        sb.innerHTML = `<span>${this._pxIconHtml(sid, ITEMS[sid].icon || '', 'px-icon')} ${this._esc(ITEMS[sid].name)}</span><small style="color:#94a3b8;font-size:10px;">点击取出</small>`;
      } else {
        sb.innerHTML = `<span style="color:#64748b;">鼎位 ${i + 1}（空）</span>`;
      }
      sb.addEventListener('click', () => {
        this._alchemyPotSlots[i] = null;
        this.renderModal();
      });
      slotRow.appendChild(sb);
    }
    potCard.appendChild(slotRow);

    const actionRow = document.createElement('div');
    actionRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';
    const previewEl = document.createElement('div');
    previewEl.style.cssText = 'font-size:12px;color:#e2e8f0;';
    if (evalRes?.ok && evalRes.formula) {
      const outName = ITEMS[evalRes.formula.outItem]?.name || evalRes.formula.outItem;
      previewEl.innerHTML = `推演结果：<b style="color:#4ade80;">${this._esc(evalRes.formula.name)}</b> → ${this._esc(outName)}×${evalRes.formula.outQty}`;
    } else {
      previewEl.textContent = `还需投入 ${4 - filled.length} 份灵材方可开火炼鼎`;
    }
    const btnGroup = document.createElement('div');
    btnGroup.style.cssText = 'display:flex;gap:6px;';
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button'; clearBtn.className = 'btn-secondary btn-sm'; clearBtn.textContent = '清空鼎位';
    clearBtn.addEventListener('click', () => { this._alchemyPotSlots = [null, null, null, null]; this.renderModal(); });
    const repeatBtn = document.createElement('button');
    repeatBtn.type = 'button'; repeatBtn.className = 'btn-secondary btn-sm'; repeatBtn.textContent = '重装上炉';
    repeatBtn.disabled = !Array.isArray(this._lastAlchemyPotSlots) || this._lastAlchemyPotSlots.length !== 4;
    repeatBtn.addEventListener('click', () => {
      if (!Array.isArray(this._lastAlchemyPotSlots)) return;
      const counts = {};
      const next = [null, null, null, null];
      for (let i = 0; i < 4; i++) {
        const id = this._lastAlchemyPotSlots[i];
        if (!id) continue;
        counts[id] = (counts[id] || 0) + 1;
        if ((g.inv?.[id] || 0) >= counts[id]) next[i] = id;
      }
      this._alchemyPotSlots = next;
      this.renderModal();
    });
    const brewBtn = document.createElement('button');
    brewBtn.type = 'button'; brewBtn.className = 'btn-primary btn-sm'; brewBtn.textContent = '开火炼鼎';
    brewBtn.disabled = filled.length < 4;
    brewBtn.addEventListener('click', () => {
      const snapshot = [...this._alchemyPotSlots];
      const onBrewRes = (res) => {
        if (res?.ok) {
          evaluateTutorial(g);
          this._lastAlchemyPotSlots = snapshot;
          // 成丹后清空鼎位，保证上方原料数与下方保鲜库存 100% 同步零偏差；可点「重装上炉」一键续炼
          this._alchemyPotSlots = [null, null, null, null];
          this.renderModal();
        } else {
          g.toast('库存不足，请调整鼎位配料', 'warn');
        }
      };
      if (g.multiplayer?.connected && !g.multiplayer.isHost) {
        const rpcRes = NetAuthority.dispatchCommand(g, 'fusion:brew_alchemy', { slotItemIds: snapshot }, { onAck: onBrewRes });
        if (!rpcRes?.ok) onBrewRes(rpcRes);
        return;
      }
      onBrewRes(SandboxFusion.brewAlchemyPot(g, snapshot));
    });
    btnGroup.append(clearBtn, repeatBtn, brewBtn);
    actionRow.append(previewEl, btnGroup);
    potCard.appendChild(actionRow);

    // 可投料食材网格
    const ingGrid = document.createElement('div');
    ingGrid.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid rgba(148,163,184,0.18);';
    const usedCounts = {};
    for (const sid of filled) usedCounts[sid] = (usedCounts[sid] || 0) + 1;
    for (const id of Object.keys(SandboxFusion.ALCHEMY_INGREDIENT_TAGS)) {
      const have = Math.floor(Number(g.inv?.[id]) || 0);
      const avail = have - (usedCounts[id] || 0);
      if (have <= 0) continue;
      const ib = document.createElement('button');
      ib.type = 'button';
      ib.className = 'btn-secondary btn-sm';
      ib.disabled = avail <= 0 || filled.length >= 4;
      ib.innerHTML = `${this._pxIconHtml(id, ITEMS[id]?.icon || '', 'px-icon')} ${this._esc(ITEMS[id]?.name || id)} <span class="mono">(${avail})</span>`;
      ib.addEventListener('click', () => {
        const emptyIdx = this._alchemyPotSlots.indexOf(null);
        if (emptyIdx >= 0) {
          this._alchemyPotSlots[emptyIdx] = id;
          this.renderModal();
        }
      });
      ingGrid.appendChild(ib);
    }
    if (!ingGrid.childNodes.length) {
      ingGrid.innerHTML = '<span style="font-size:12px;color:#94a3b8;">当前仓库暂无可用灵材，请先收获灵稻、采集灵芝或狩猎/垂钓。</span>';
    }
    potCard.appendChild(ingGrid);
    wrap.appendChild(potCard);

    // 2) 灵粮保鲜与堆肥还田面板
    const coldOn = SandboxFusion.hasColdPreservationFacility(g);
    const freshCard = document.createElement('div');
    freshCard.style.cssText = 'padding:12px;border:1px solid rgba(74,222,128,0.28);border-radius:10px;background:rgba(16,28,26,0.65);';
    freshCard.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <b style="color:#4ade80;font-size:13px;">灵粮保鲜与堆肥还田</b>
        <span style="font-size:11px;color:${coldOn ? '#38f9d7' : '#fbbf24'};">${coldOn ? '已建保鲜仓储/丹坊（衰减速 -60%）' : '建仙酿木桶、灵植烘干架或宗门巨仓可保鲜'}</span>
      </div>
    `;
    const fGrid = document.createElement('div');
    fGrid.className = 'card-grid';
    for (const pid of SandboxFusion.PERISHABLE_ITEMS) {
      const stock = Math.floor(Number(g.inv?.[pid]) || 0);
      const fresh = sf.freshness?.[pid] ?? 100;
      const col = fresh >= 60 ? '#4ade80' : (fresh >= 30 ? '#fbbf24' : '#fb7185');
      const fc = document.createElement('div');
      fc.className = 'item-card item-card-compact';
      fc.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._pxIconHtml(pid, ITEMS[pid]?.icon || '', 'px-icon')} ${this._esc(ITEMS[pid]?.name || pid)}</span>
          <span class="mono" style="color:${col};font-size:12px;">鲜度 ${fresh}%</span>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">库存：${stock} 份 · 低鲜余粮将自动转肥不浪费</div>
      `;
      const cb = document.createElement('button');
      cb.type = 'button'; cb.className = 'btn-secondary btn-sm';
      cb.textContent = '手沤草木灰肥 (+2肥 · 鲜度+25%)';
      cb.disabled = stock < 1;
      cb.addEventListener('click', () => {
        if (g.multiplayer?.connected && !g.multiplayer.isHost) {
          NetAuthority.dispatchCommand(g, 'fusion:compost', { itemId: pid, qty: 1 }, {
            onAck: () => this.renderModal(),
          });
          return;
        }
        SandboxFusion.compostPerishableItem(g, pid, 1);
        this.renderModal();
      });
      fc.appendChild(cb);
      fGrid.appendChild(fc);
    }
    freshCard.appendChild(fGrid);
    wrap.appendChild(freshCard);

    // 3) 丹鼎秘录图谱（已解锁显示成丹，未解锁显示配伍口诀）
    const codexCard = document.createElement('div');
    codexCard.style.cssText = 'padding:10px 12px;border:1px solid rgba(192,132,252,0.28);border-radius:10px;background:rgba(20,18,32,0.62);';
    codexCard.innerHTML = `<div style="font-weight:700;color:#c084fc;font-size:13px;margin-bottom:6px;">丹鼎秘录图谱 (${sf.discoveredPotFormulas.length}/${SandboxFusion.ALCHEMY_POT_FORMULAS.length})</div>`;
    const cList = document.createElement('div');
    cList.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px;';
    for (const fm of SandboxFusion.ALCHEMY_POT_FORMULAS) {
      const known = sf.discoveredPotFormulas.includes(fm.id);
      const item = document.createElement('div');
      item.style.cssText = `padding:6px 8px;border-radius:6px;font-size:11px;border:1px solid ${known ? 'rgba(74,222,128,0.35)' : 'rgba(148,163,184,0.18)'};background:rgba(15,23,42,0.52);`;
      const outName = ITEMS[fm.outItem]?.name || fm.outItem;
      item.innerHTML = known
        ? `<div style="color:#4ade80;font-weight:700;">[已悟] ${this._esc(fm.name)} → ${this._esc(outName)}×${fm.outQty}</div><div style="color:#94a3b8;">${this._esc(fm.hint)}</div>`
        : `<div style="color:#e6bc66;">? 未发现丹方（产出：${this._esc(outName)}）</div><div style="color:#94a3b8;">口诀：${this._esc(fm.hint)}</div>`;
      cList.appendChild(item);
    }
    codexCard.appendChild(cList);
    wrap.appendChild(codexCard);

    bodyEl.appendChild(wrap);
  }

  _renderToolAndRelicFusionBody(bodyEl) {
    return renderGraphicalCraftSpecials(this, bodyEl, 'tools_fusion');
  }

  _renderToolAndRelicFusionBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const sf = SandboxFusion.ensureSandboxFusionState(g);
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:14px;';

    // 1) 工具淬炼阶梯 (青铜 1×1 → 玄铁 1×3 → 紫金灵器 3×3) + 三大灵纹附魔
    const toolSec = document.createElement('div');
    toolSec.innerHTML = '<div style="font-weight:700;color:#e6bc66;margin-bottom:8px;">灵器工具淬炼（解锁 1×3 / 3×3 范围挥击）与灵纹铭刻</div>';
    const tGrid = document.createElement('div');
    tGrid.className = 'card-grid';
    for (const tid of SandboxFusion.UPGRADEABLE_TOOLS) {
      const tier = SandboxFusion.getToolTier(g, tid);
      const curDef = SandboxFusion.TOOL_TIER_DEFS[tier];
      const nextDef = SandboxFusion.TOOL_TIER_DEFS[tier + 1] || null;
      const curRune = SandboxFusion.getToolRune(g, tid);
      const card = document.createElement('div');
      card.className = 'item-card';
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._esc(SandboxFusion.getToolDisplayName(g, tid))}</span>
          <span class="mono" style="color:#38f9d7;font-size:11px;">T${tier} · ${this._esc(curDef.shapeLabel)}</span>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${this._esc(curDef.desc)}${curRune ? ` · 已铭刻【${this._esc(curRune.name)}】` : ''}</div>
      `;
      if (nextDef) {
        const costDiv = document.createElement('div');
        costDiv.className = 'cost-row';
        costDiv.innerHTML = this._costHtmlRich(nextDef.cost);
        const upBtn = document.createElement('button');
        upBtn.type = 'button'; upBtn.className = 'btn-primary btn-sm';
        upBtn.textContent = `淬炼升阶 → ${nextDef.prefix} (${nextDef.shapeLabel})`;
        upBtn.addEventListener('click', () => {
          const onRes = (res) => {
            if (!res?.ok) g.toast('淬炼材料或灵石币不足', 'warn');
            this.renderModal();
          };
          if (g.multiplayer?.connected && !g.multiplayer.isHost) {
            const rpcRes = NetAuthority.dispatchCommand(g, 'fusion:upgrade_tool', { toolId: tid }, { onAck: onRes });
            if (!rpcRes?.ok) onRes(rpcRes);
            return;
          }
          onRes(SandboxFusion.upgradeToolTier(g, tid));
        });
        card.append(costDiv, upBtn);
      } else {
        card.insertAdjacentHTML('beforeend', '<div style="font-size:11px;color:#4ade80;margin-bottom:6px;">已臻【紫金灵器 3×3】巅峰！</div>');
      }

      const runeRow = document.createElement('div');
      runeRow.style.cssText = 'display:flex;flex-direction:column;gap:5px;margin-top:8px;padding-top:6px;border-top:1px solid rgba(148,163,184,0.16);';
      for (const rDef of Object.values(SandboxFusion.TOOL_RUNE_DEFS)) {
        const active = curRune?.id === rDef.id;
        const costTxt = Object.entries(rDef.cost).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join(' · ');
        const rLine = document.createElement('div');
        rLine.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;';
        const infoSpan = document.createElement('span');
        infoSpan.style.color = active ? '#4ade80' : '#cbd5e1';
        infoSpan.innerHTML = `<b style="color:${rDef.color};">${this._esc(rDef.name)}</b> <span style="color:#94a3b8;">(${this._esc(costTxt)})</span>`;
        const rb = document.createElement('button');
        rb.type = 'button';
        rb.className = `btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`;
        rb.disabled = active;
        rb.title = rDef.desc;
        rb.textContent = active ? '已铭刻' : `刻·${rDef.shortName}`;
        rb.addEventListener('click', () => {
          const onRes = (res) => {
            if (!res?.ok) g.toast(`铭刻【${rDef.name}】材料不足（需 ${costTxt}）`, 'warn');
            this.renderModal();
          };
          if (g.multiplayer?.connected && !g.multiplayer.isHost) {
            const rpcRes = NetAuthority.dispatchCommand(g, 'fusion:engrave_rune', { toolId: tid, runeId: rDef.id }, { onAck: onRes });
            if (!rpcRes?.ok) onRes(rpcRes);
            return;
          }
          onRes(SandboxFusion.engraveToolRune(g, tid, rDef.id));
        });
        rLine.append(infoSpan, rb);
        runeRow.appendChild(rLine);
      }
      card.appendChild(runeRow);
      tGrid.appendChild(card);
    }
    toolSec.appendChild(tGrid);
    wrap.appendChild(toolSec);

    // 2) 法宝工坊熔合（多法宝复合圣器）
    const relSec = document.createElement('div');
    relSec.innerHTML = '<div style="font-weight:700;color:#c084fc;margin-bottom:8px;">天工法宝熔合（合炼已拥有法宝，永久常驻多词条且不占法宝槽）</div>';
    const rGrid = document.createElement('div');
    rGrid.className = 'card-grid';
    const owned = new Set(Array.isArray(g.ownedEquip) ? g.ownedEquip : []);
    if (g.player?.relic) owned.add(g.player.relic);
    for (const fDef of Object.values(SandboxFusion.FUSED_RELIC_DEFS)) {
      const done = sf.fusedRelics.includes(fDef.id);
      const reqNames = fDef.requires.map(rid => `${EQUIPMENT.relics[rid]?.name || rid}${owned.has(rid) ? '(已有)' : '(缺)'}`).join(' + ');
      const hasAll = fDef.requires.every(rid => owned.has(rid));
      const rc = document.createElement('div');
      rc.className = `item-card ${done ? 'unlocked' : ''}`;
      rc.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._esc(fDef.name)}</span>
          <span style="font-size:11px;color:${done ? '#4ade80' : '#94a3b8'};">${done ? '已常驻生效' : '可合炼'}</span>
        </div>
        <div style="font-size:11px;color:#cbd5e1;margin-bottom:4px;">需要法宝：${this._esc(reqNames)}</div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:6px;">${this._esc(fDef.desc)}</div>
        <div class="cost-row">${this._costHtmlRich(fDef.cost)}</div>
      `;
      const fb = document.createElement('button');
      fb.type = 'button';
      fb.className = done ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
      fb.disabled = done || !hasAll;
      fb.textContent = done ? '已合炼大成' : (hasAll ? '立即合炼圣器' : '缺少前置法宝');
      fb.addEventListener('click', () => {
        const onRes = (res) => {
          if (!res?.ok) g.toast('合炼材料或前置法宝不足', 'warn');
          this.renderModal();
        };
        if (g.multiplayer?.connected && !g.multiplayer.isHost) {
          const rpcRes = NetAuthority.dispatchCommand(g, 'fusion:fuse_relic', { fusedId: fDef.id }, { onAck: onRes });
          if (!rpcRes?.ok) onRes(rpcRes);
          return;
        }
        onRes(SandboxFusion.fuseRelic(g, fDef.id));
      });
      rc.appendChild(fb);
      rGrid.appendChild(rc);
    }
    relSec.appendChild(rGrid);
    wrap.appendChild(relSec);
    bodyEl.appendChild(wrap);
  }

  _renderWorkBillsBody(bodyEl) {
    return renderGraphicalCraftSpecials(this, bodyEl, 'work_bills');
  }

  _renderWorkBillsBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const sf = SandboxFusion.ensureSandboxFusionState(g);
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';

    const onDuty = SandboxFusion.isStewarding(g);
    const watch = SandboxFusion.getNightWatch(g);
    const plan = document.createElement('section');
    plan.className = 'sect-duty';
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.id = 'btnSectDuty';
    toggle.className = onDuty ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
    toggle.setAttribute('aria-pressed', String(onDuty));
    toggle.textContent = onDuty ? '收回内务' : '托付内务';
    toggle.onclick = () => {
      if (!SandboxFusion.setStewardship(g, !onDuty)) return g.toast('内务须由宗主亲授', 'warn');
      this.renderModal();
    };
    const title = document.createElement('strong');
    const night = g.timeOfDay >= 18 || g.timeOfDay < 6;
    title.textContent = '内务轮值 · ' + (!onDuty ? '待授命' : watch ? '当值：' + watch.name : night ? '暂无可值守门人' : '日间务农');
    const guide = document.createElement('div');
    guide.textContent = '缺稻种时以两份灵稻续种一畦；有工位与肉或鱼时，仙膳不足四份则补一炉。'
      + '两项均留六份灵稻。日落、子夜换岗，负伤工匠退养，遵从禁工与征召。读档后收回。';
    const stock = document.createElement('small');
    stock.textContent = '现存 · 灵稻 ' + (g.inv.rice || 0) + '　稻种 ' + (g.inv.seed_rice || 0) + '　仙膳 ' + (g.inv.spirit_meal || 0)
      + '　另有膳食工单时以工单为准';
    plan.append(toggle, title, guide, stock);
    wrap.appendChild(plan);

    // 快捷新增工单条
    const addBar = document.createElement('div');
    addBar.style.cssText = 'padding:10px 12px;border:1px solid rgba(96,165,250,0.32);border-radius:8px;background:rgba(15,23,42,0.68);display:flex;flex-wrap:wrap;align-items:center;gap:8px;';
    const sel = document.createElement('select');
    sel.style.cssText = 'flex:1;min-width:180px;padding:5px 8px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:6px;';
    const unlockedRecipes = RECIPES.filter(r => {
      if (r.reqTech && !g.hasTech?.(r.reqTech) && !g._devGodMode) return false;
      if (r.minUnlock && !g.isUnlocked?.(r.minUnlock) && !g._devGodMode) return false;
      if (String(r.id || '').startsWith('study_')) return false;
      const outKeys = Object.keys(r.out || {});
      return outKeys.length > 0 && outKeys.every(k => ITEMS[k]?.cat !== 'currency');
    });
    for (const r of unlockedRecipes) {
      const opt = document.createElement('option');
      opt.value = r.id;
      const outId = Object.keys(r.out || {}).find(k => ITEMS[k]?.cat !== 'currency') || Object.keys(r.out || {})[0];
      opt.textContent = `${r.name} → ${ITEMS[outId]?.name || outId}（库存 ${Math.floor(g.inv?.[outId] || 0)}）`;
      sel.appendChild(opt);
    }
    const modeSel = document.createElement('select');
    modeSel.style.cssText = 'padding:5px 8px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:6px;';
    modeSel.innerHTML = '<option value="until">维持库存至</option><option value="count">限量炼制次数</option>';
    const qtyInput = document.createElement('input');
    qtyInput.type = 'number'; qtyInput.min = '1'; qtyInput.max = '999'; qtyInput.value = '12';
    qtyInput.style.cssText = 'width:70px;padding:5px 6px;background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:6px;';
    const addBtn = document.createElement('button');
    addBtn.type = 'button'; addBtn.className = 'btn-primary btn-sm'; addBtn.textContent = '+ 添加工单';
    addBtn.addEventListener('click', () => {
      const onRes = (res) => {
        if (res?.ok) { g.toast('已下达宗门自动排产工单！', 'good'); this.renderModal(); }
        else g.toast('工单数量已达上限或配方未解锁', 'warn');
      };
      if (g.multiplayer?.connected && !g.multiplayer.isHost) {
        const rpcRes = NetAuthority.dispatchCommand(g, 'fusion:add_bill', {
          recipeId: sel.value, mode: modeSel.value, target: Number(qtyInput.value) || 10,
        }, { onAck: onRes });
        if (!rpcRes?.ok) onRes(rpcRes);
        return;
      }
      onRes(SandboxFusion.addWorkBill(g, sel.value, { mode: modeSel.value, target: Number(qtyInput.value) || 10 }));
    });
    addBar.append(sel, modeSel, qtyInput, addBtn);
    wrap.appendChild(addBar);

    const hint = document.createElement('div');
    hint.style.cssText = 'font-size:11px;color:#94a3b8;';
    hint.textContent = `机制说明：宗门内有非征召且「炼造」优先级 > 0 的门人及丹灶/熔炉/装配机/大殿时，每 5 秒自动按单补足库存（已累计完成 ${sf.stats?.billsFulfilled || 0} 次工单）。`;
    wrap.appendChild(hint);

    if (sf.bills.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'inv2-empty-state';
      empty.textContent = '暂无生效工单。点击上方添加，例如「维持 灵米仙膳 库存至 12」或「维持 灵能弹药 库存至 60」！';
      wrap.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'card-grid';
      for (const bill of sf.bills) {
        const recipe = RECIPES.find(r => r.id === bill.recipeId);
        const outId = recipe ? (Object.keys(recipe.out || {}).find(k => ITEMS[k]?.cat !== 'currency') || Object.keys(recipe.out || {})[0]) : '';
        const curStock = Math.floor(Number(g.inv?.[outId]) || 0);
        const stDiag = SandboxFusion.getWorkBillStatus(g, bill);
        const card = document.createElement('div');
        card.className = `item-card item-card-compact ${bill.enabled ? 'unlocked' : ''}`;
        card.innerHTML = `
          <div class="item-card-head">
            <span class="item-card-title">${this._esc(recipe?.name || bill.recipeId)}</span>
            <span class="mono" style="font-size:11px;color:${stDiag.color};">${this._esc(stDiag.text)}</span>
          </div>
          <div style="font-size:11px;color:#cbd5e1;margin-bottom:6px;">
            ${bill.mode === 'until' ? `策略：维持【${this._esc(ITEMS[outId]?.name || outId)}】库存至 <b>${bill.target}</b>（当前 ${curStock}）` : `策略：限量炼制（剩余 ${bill.remaining}/${bill.target} 次）`}
          </div>
        `;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;gap:5px;';
        const applyBillPatch = (patch) => {
          if (g.multiplayer?.connected && !g.multiplayer.isHost) {
            NetAuthority.dispatchCommand(g, 'fusion:update_bill', { billId: bill.id, patch }, { onAck: () => this.renderModal() });
            return;
          }
          SandboxFusion.updateWorkBill(g, bill.id, patch);
          this.renderModal();
        };
        const minus = document.createElement('button');
        minus.type = 'button'; minus.className = 'btn-secondary btn-sm'; minus.textContent = '-2';
        minus.addEventListener('click', () => applyBillPatch({ target: Math.max(1, bill.target - 2) }));
        const plus = document.createElement('button');
        plus.type = 'button'; plus.className = 'btn-secondary btn-sm'; plus.textContent = '+2';
        plus.addEventListener('click', () => applyBillPatch({ target: bill.target + 2 }));
        const tog = document.createElement('button');
        tog.type = 'button'; tog.className = 'btn-secondary btn-sm'; tog.textContent = bill.enabled ? '暂停' : '启用';
        tog.addEventListener('click', () => applyBillPatch({ enabled: !bill.enabled }));
        const del = document.createElement('button');
        del.type = 'button'; del.className = 'btn-danger btn-sm'; del.textContent = '删除';
        del.addEventListener('click', () => {
          if (g.multiplayer?.connected && !g.multiplayer.isHost) {
            NetAuthority.dispatchCommand(g, 'fusion:remove_bill', { billId: bill.id }, { onAck: () => this.renderModal() });
            return;
          }
          SandboxFusion.removeWorkBill(g, bill.id);
          this.renderModal();
        });
        row.append(minus, plus, tog, del);
        card.appendChild(row);
        list.appendChild(card);
      }
      wrap.appendChild(list);
    }
    bodyEl.appendChild(wrap);
  }

  _renderOfferingBundlesBody(bodyEl) {
    return renderGraphicalOfferingAltars(this, bodyEl);
  }

  _renderOfferingBundlesBodyLegacyUnused(bodyEl) {
    const g = this.game;
    const sf = SandboxFusion.ensureSandboxFusionState(g);
    const doneCount = SandboxFusion.getCompletedBundleIds(g).length;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;gap:12px;';

    const header = document.createElement('div');
    header.style.cssText = 'padding:10px 12px;border:1px solid rgba(212,166,82,0.35);border-radius:8px;background:rgba(20,24,34,0.72);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;';
    header.innerHTML = `
      <div>
        <b style="color:#e6bc66;font-size:14px;">万象宗门供奉册 · 六殿复兴（${doneCount} / ${SandboxFusion.OFFERING_BUNDLES.length} 殿圆满）</b>
        <div style="font-size:11px;color:#94a3b8;">每殿供齐 4 项即可永久激活对应宗门灵脉奇效，六殿全兴再享全属性 +8%！</div>
      </div>
    `;
    wrap.appendChild(header);

    const grid = document.createElement('div');
    grid.className = 'card-grid';
    for (const bundle of SandboxFusion.OFFERING_BUNDLES) {
      const submitted = new Set(Array.isArray(sf.bundles[bundle.id]) ? sf.bundles[bundle.id] : []);
      const complete = bundle.slots.every(s => submitted.has(s.itemId));
      const card = document.createElement('div');
      card.className = `item-card ${complete ? 'unlocked' : ''}`;
      card.style.borderColor = complete ? bundle.color : '';
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title" style="color:${bundle.color};">${this._esc(bundle.name)}</span>
          <span class="mono" style="font-size:11px;color:${complete ? '#4ade80' : '#cbd5e1'};">${submitted.size}/${bundle.slots.length}${complete ? ' 圆满' : ''}</span>
        </div>
        <div style="font-size:11px;color:#94a3b8;margin-bottom:4px;">${this._esc(bundle.desc)}</div>
        <div style="font-size:11px;color:#e6bc66;margin-bottom:8px;">殿堂奇效：${this._esc(bundle.rewardTitle)}</div>
      `;
      const sList = document.createElement('div');
      sList.style.cssText = 'display:grid;grid-template-columns:repeat(2,1fr);gap:5px;';
      for (const slot of bundle.slots) {
        const isDone = submitted.has(slot.itemId);
        const have = Math.floor(Number(g.inv?.[slot.itemId]) || 0);
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = `btn-sm ${isDone ? 'btn-secondary' : (have >= slot.qty ? 'btn-primary' : 'btn-secondary')}`;
        sb.disabled = isDone || have < slot.qty;
        sb.style.cssText = 'text-align:left;padding:5px 7px;font-size:11px;';
        sb.innerHTML = `${this._pxIconHtml(slot.itemId, ITEMS[slot.itemId]?.icon || '', 'px-icon')} ${this._esc(ITEMS[slot.itemId]?.name || slot.itemId)} ${isDone ? '已供奉' : `${have}/${slot.qty}`}`;
        sb.addEventListener('click', () => {
          const onRes = (res) => {
            if (!res?.ok) g.toast('库存不足，尚未满足该项供奉数量', 'warn');
            this.renderModal();
          };
          if (g.multiplayer?.connected && !g.multiplayer.isHost) {
            const rpcRes = NetAuthority.dispatchCommand(g, 'fusion:submit_offering', { bundleId: bundle.id, itemId: slot.itemId }, { onAck: onRes });
            if (!rpcRes?.ok) onRes(rpcRes);
            return;
          }
          onRes(SandboxFusion.submitOfferingSlot(g, bundle.id, slot.itemId));
        });
        sList.appendChild(sb);
      }
      card.appendChild(sList);
      grid.appendChild(card);
    }
    wrap.appendChild(grid);
    bodyEl.appendChild(wrap);
  }

  // ===== 灵舟坠降 · 宗门初创四步向导（剧本 / 天机难度 / 3D 星球择地 / 四向门人与掌门工坊） =====
  _initColonyWizardState() {
    const defaultScenario = 'crashlanded';
    const seedText = String(Math.floor(Math.random() * 89999) + 10000);
    const playerName = document.getElementById('inputPlayerName')?.value?.trim() || '林玄机';
    const colonists = rollPartyForScenario(defaultScenario).map((c, i) =>
      this._ensureStudioEntity(c, hashSeedString(seedText) + i * 131, false)
    );
    const playerHero = this._ensureStudioEntity(
      { name: playerName, role: 'player', isPlayer: true, age: 24 },
      hashSeedString(playerName) ^ 0x51a3,
      true
    );
    this._cwState = {
      step: 0,
      maxStepReached: 0,
      scenario: defaultScenario,
      storyteller: 'qingyun',
      difficulty: 'standard',
      landingSite: 'qingyun_valley',
      startSeason: 0,
      sectName: document.getElementById('inputSectName')?.value?.trim() || '太初天工宗',
      playerName,
      playerHero,
      studioSelectedIdx: colonists.length > 0 ? 0 : -1,
      seedText,
      guided: false,
      colonists,
      pet: rollStartingPet(defaultScenario),
      planetSeedNum: hashSeedString(seedText),
      planetBaked: null,
      planetSpots: null,
      fengShuiIdx: 0,
      selectedTile: null,
      oceanNotice: '',
    };
    this._rebakeColonyPlanet(this._cwState.planetSeedNum);
  }

  _rebakeColonyPlanet(seedNum, opts = null) {
    const st = this._cwState;
    if (!st) return;
    const cleanSeed = (Math.floor(Number(seedNum)) || 2026) >>> 0;
    st.planetSeedNum = cleanSeed;
    st.oceanNotice = '';
    if (this._cwGlobe && !this._cwGlobe._destroyed) {
      st.planetBaked = this._cwGlobe.setPlanetSeed(cleanSeed, { clearMarkers: true });
    } else {
      st.planetBaked = bakePlanetTexture(cleanSeed, []);
    }
    st.planetSpots = findPlanetLandingSpots(st.planetBaked, cleanSeed);
    const spots = Array.isArray(st.planetSpots?.topSpots) ? st.planetSpots.topSpots : [];
    if (opts?.randomizeSpot && spots.length > 0) {
      const prevStrat = opts.prevStrategy || '';
      const diffPool = prevStrat ? spots.filter(s => s.mapStrategy !== prevStrat) : spots;
      const pool = diffPool.length > 0 ? diffPool : spots;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      st.selectedTile = picked;
      const idx = spots.indexOf(picked);
      st.fengShuiIdx = idx >= 0 ? idx : 0;
    } else {
      st.fengShuiIdx = 0;
      st.selectedTile = st.planetSpots?.best || evaluatePlanetLandingTile(st.planetBaked, 0, 24, cleanSeed);
    }
    this._syncGlobePinToSelection(true);
  }

  _syncGlobePinToSelection(focusCamera = false, minZoom = null) {
    const st = this._cwState;
    const tile = st?.selectedTile;
    if (!tile || !this._cwGlobe || this._cwGlobe._destroyed) return;
    this._cwGlobe.setLandingPin(tile.lon, tile.lat, `${tile.biomeName} · 降落点`);
    if (focusCamera) {
      const opts = { instant: false };
      if (Number.isFinite(minZoom)) {
        opts.zoom = Math.max(this._cwGlobe.zoom || 1, minZoom);
      }
      this._cwGlobe.focusLonLat(tile.lon, tile.lat, opts);
    }
  }

  _teardownColonyWizardGlobe() {
    if (this._cwGlobeRaf) {
      cancelAnimationFrame(this._cwGlobeRaf);
      this._cwGlobeRaf = null;
    }
    if (this._cwGlobe) {
      try { this._cwGlobe.destroy(); } catch (_) {}
      this._cwGlobe = null;
    }
  }

  _openColonyWizard(opts = {}) {
    if (!this._cwState) this._initColonyWizardState();
    const targetStep = Number.isInteger(opts?.step) ? Math.max(0, Math.min(3, opts.step)) : 0;
    this._cwState.step = targetStep;
    this._cwState.maxStepReached = Math.max(this._cwState.maxStepReached || 0, targetStep);
    if (opts?.selectHero) {
      this._cwState.studioSelectedIdx = -1;
    }
    const overlay = document.getElementById('colonyWizardOverlay');
    if (overlay) overlay.classList.remove('hidden');
    this._renderColonyWizard();
  }

  _closeColonyWizard() {
    if (this._cwState?.playerHero?.appearance && typeof this._cwState.playerHero.appearance === 'object') {
      try {
        window.localStorage?.setItem('lingshu_coop_appearance', JSON.stringify(this._cwState.playerHero.appearance));
      } catch (_) {}
    }
    this._stopStudioPreviewAnim();
    this._closeAllCustomSelects(null);
    this._teardownColonyWizardGlobe();
    document.getElementById('colonyWizardOverlay')?.classList.add('hidden');
  }

  _selectColonyScenario(scenarioId) {
    if (!OPENING_SCENARIOS[scenarioId]) return;
    const st = this._cwState;
    if (st.scenario === scenarioId) return;
    st.scenario = scenarioId;
    st.colonists = rollPartyForScenario(scenarioId).map((c, i) =>
      this._ensureStudioEntity(c, Date.now() + i * 131, false)
    );
    st.studioSelectedIdx = st.colonists.length > 0 ? 0 : -1;
    st.pet = rollStartingPet(scenarioId);
    this._renderColonyWizard();
  }

  _renderColonyWizard() {
    const g = this.game;
    const st = this._cwState;
    if (!st) return;
    const sc = OPENING_SCENARIOS[st.scenario] || OPENING_SCENARIOS.crashlanded;
    const dir = STORYTELLERS[st.storyteller] || STORYTELLERS.qingyun;
    const diff = DIFFICULTY_PRESETS[st.difficulty] || DIFFICULTY_PRESETS.standard;
    const site = LANDING_SITES[st.landingSite] || LANDING_SITES.qingyun_valley;

    // 同步顶部四步页签渐进解锁态（仅允许点选已完成步骤或当前步骤，未达步骤锁定）
    const maxReached = Math.max(st.step || 0, Number(st.maxStepReached) || 0);
    st.maxStepReached = maxReached;
    document.querySelectorAll('#cwSteps .cw-step-btn').forEach((btn) => {
      const idx = Number(btn.dataset.step);
      const locked = idx > maxReached;
      const done = idx < maxReached && idx !== st.step;
      btn.disabled = locked;
      btn.classList.toggle('active', idx === st.step);
      btn.classList.toggle('is-done', done);
      btn.classList.toggle('is-locked', locked);
      btn.title = locked ? '请先确认当前步骤并点击右下角「下一步」依次开启' : '';
    });

    // 同步底部摘要与按钮状态
    const summaryEl = document.getElementById('cwSummary');
    if (summaryEl) {
      const partyTxt = sc.colonistCount > 0 ? `${st.colonists.length} 门人` : '独行掌门';
      const petTxt = st.pet ? ` · 灵宠「${st.pet.name}」` : '';
      const spotTxt = st.selectedTile
        ? `${st.selectedTile.biomeName}(${st.selectedTile.coordText}) · ${st.selectedTile.strategy?.shortLabel || ''}`
        : site.name;
      summaryEl.textContent = `${sc.name.split(' · ')[0]} · ${dir.name}（${diff.name}） · ${spotTxt} · ${partyTxt}${petTxt}`;
    }
    const prevBtn = document.getElementById('btnCwPrev');
    const nextBtn = document.getElementById('btnCwNext');
    const launchBtn = document.getElementById('btnCwLaunch');
    if (prevBtn) prevBtn.disabled = st.step <= 0;
    const nextLabels = ['下一步 · 天机难度', '下一步 · 星球择地', '下一步 · 掷骰门人'];
    if (nextBtn) {
      nextBtn.classList.toggle('hidden', st.step >= 3);
      nextBtn.className = `btn-primary btn-lg cw-launch-btn${st.step >= 3 ? ' hidden' : ''}`;
      if (st.step < 3) nextBtn.textContent = nextLabels[st.step] || '下一步';
    }
    if (launchBtn) {
      launchBtn.classList.toggle('hidden', st.step < 3);
      launchBtn.textContent = sc.dropPodLanding
        ? '空降灵域 · 启程'
        : (sc.wildernessStart ? '踏入荒谷 · 启程' : '执掌旧宗 · 启程');
    }

    // 切离第 3 步时释放 3D 星球渲染循环，切离第 4 步时停止动画循环
    if (st.step !== 2) {
      this._teardownColonyWizardGlobe();
    }
    if (st.step !== 3) {
      this._stopStudioPreviewAnim();
    }
    this._closeAllCustomSelects(null);

    const body = document.getElementById('cwBody');
    if (!body) return;
    body.innerHTML = '';

    // ----- 第 1 步：选择开局剧本 -----
    if (st.step === 0) {
      const split = document.createElement('div');
      split.className = 'cw-split';

      const list = document.createElement('div');
      list.className = 'cw-list';
      for (const item of Object.values(OPENING_SCENARIOS)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `cw-card-opt ${st.scenario === item.id ? 'active' : ''}`;
        btn.dataset.scenarioId = item.id;
        btn.innerHTML = `
          <div class="cw-card-opt-head">
            <span class="cw-card-opt-title">${this._esc(item.name)}</span>
            <span class="cw-badge ${item.id === 'crashlanded' ? 'gold' : (item.id === 'naked_brutality' ? 'warn' : '')}">${this._esc(item.tag)}</span>
          </div>
          <div style="font-size:11.5px;color:#99a8b8;">${item.colonistCount > 0 ? `${item.colonistCount} 位可掷骰门人` : '单人独行开局'} · ${item.dropPodLanding ? '灵舱火流星坠降' : (item.wildernessStart ? '荒野白手拓荒' : '预建宗门庭院')}</div>
        `;
        btn.addEventListener('click', () => {
          this._selectColonyScenario(item.id);
          g.audio?.play?.('click');
        });
        list.appendChild(btn);
      }

      const detail = document.createElement('div');
      detail.className = 'cw-detail-box';
      const cargoKeys = ['credits', 'wood', 'stone', 'iron', 'ration', 'rice', 'seed_rice', 'bandage', 'spirit_stone', 'ammo'];
      const cargoChips = cargoKeys
        .filter((k) => Number(sc.inv?.[k] || 0) > 0)
        .map((k) => `<span class="cw-cargo-chip">${this._esc(ITEMS[k]?.name || k)} ×${sc.inv[k]}</span>`)
        .join('');
      detail.innerHTML = `
        <div class="cw-detail-title">${this._esc(sc.name)}</div>
        <div class="cw-detail-desc">${this._esc(sc.summary)}</div>
        <ul class="cw-highlights">
          ${sc.startingHighlights.map((h) => `<li>${this._esc(h)}</li>`).join('')}
        </ul>
        <div style="font-size:12px;color:#a9b5c4;margin-bottom:6px;">起手物资清单（${sc.dropPodLanding ? '部分随补给舱散落空地可拾取' : '随身入库'}）：</div>
        <div class="cw-cargo-row">${cargoChips || '<span class="cw-cargo-chip">身无长物 · 仅靠双手开荒</span>'}</div>
        <div style="margin-top:14px;padding-top:10px;border-top:1px solid #2b3542;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <label style="display:inline-flex;align-items:center;gap:7px;font-size:12px;color:#cbd5e1;cursor:pointer;">
            <input type="checkbox" id="cwGuidedChk" ${st.guided ? 'checked' : ''} />
            <span>开启分步启蒙任务引导（默认关闭）</span>
          </label>
          <span style="font-size:11.5px;color:#8fa0b2;">确认剧本后，点击右下角「下一步」逐项完成天机、择地与门人定制</span>
        </div>
      `;
      detail.querySelector('#cwGuidedChk')?.addEventListener('change', (e) => {
        st.guided = !!e.target.checked;
      });

      split.appendChild(list);
      split.appendChild(detail);
      body.appendChild(split);
      return;
    }

    // ----- 第 2 步：天机叙事官与难度 -----
    if (st.step === 1) {
      const sTitle = document.createElement('div');
      sTitle.style.cssText = 'font-size:13px;color:#e5cda0;font-weight:700;margin-bottom:8px;';
      sTitle.textContent = '选择天机叙事官（决定奇遇频率、袭击节奏与初期保护天数）';
      body.appendChild(sTitle);

      const sGrid = document.createElement('div');
      sGrid.className = 'cw-story-grid';
      for (const item of Object.values(STORYTELLERS)) {
        let pUrl = '';
        try { pUrl = getPortraitDataUrl(item.portraitKey); } catch (_) {}
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `cw-story-card ${st.storyteller === item.id ? 'active' : ''}`;
        card.innerHTML = `
          <div class="cw-story-top">
            ${pUrl ? `<img class="cw-portrait" src="${pUrl}" alt="${this._esc(item.name)}" />` : ''}
            <div>
              <div style="font-size:14px;font-weight:700;color:#f2dc9f;">${this._esc(item.name)}</div>
              <div style="font-size:11px;color:#93d6c4;">${this._esc(item.epithet)}</div>
            </div>
          </div>
          <div style="font-size:12px;line-height:1.6;color:#c9d2dc;">${this._esc(item.desc)}</div>
          <div style="font-size:11px;color:#a5b4c4;margin-top:auto;">开局免扰：${item.graceDays} 日 · 威胁系数 ${Math.round(item.threatMult * 100)}%</div>
        `;
        card.addEventListener('click', () => {
          st.storyteller = item.id;
          this._renderColonyWizard();
          g.audio?.play?.('click');
        });
        sGrid.appendChild(card);
      }
      body.appendChild(sGrid);

      const dTitle = document.createElement('div');
      dTitle.style.cssText = 'font-size:13px;color:#e5cda0;font-weight:700;margin:8px 0;';
      dTitle.textContent = '选择威胁强度';
      body.appendChild(dTitle);

      const dGrid = document.createElement('div');
      dGrid.className = 'cw-diff-grid';
      for (const df of Object.values(DIFFICULTY_PRESETS)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `cw-diff-btn ${st.difficulty === df.id ? 'active' : ''}`;
        b.innerHTML = `
          <div style="font-size:13px;font-weight:700;margin-bottom:4px;">${this._esc(df.name)} <span style="font-size:11px;color:#93d6c4;">${df.threatMult}×</span></div>
          <div style="font-size:11.5px;color:#9aa8b8;line-height:1.45;">${this._esc(df.desc)}</div>
        `;
        b.addEventListener('click', () => {
          st.difficulty = df.id;
          this._renderColonyWizard();
          g.audio?.play?.('click');
        });
        dGrid.appendChild(b);
      }
      body.appendChild(dGrid);
      return;
    }

    // ----- 第 3 步：3D 可旋转星球择地降落（随机种子塑星 + 点选任意陆地 + 堪舆风水与差异化地图生成策略！） -----
    if (st.step === 2) {
      this._teardownColonyWizardGlobe();
      if (!st.planetBaked || !st.selectedTile) {
        this._rebakeColonyPlanet(hashSeedString(st.seedText));
      }
      const split = document.createElement('div');
      split.className = 'cw-planet-split';

      // 左栏：3D 立体星球画布 + 星球种子重塑 + 寻觅风水宝地 + 6 大地貌速寻条
      const leftStage = document.createElement('div');
      leftStage.className = 'cw-planet-stage';
      leftStage.innerHTML = `
        <div class="cw-planet-toolbar">
          <label for="cwSeedInput">星球种子</label>
          <input id="cwSeedInput" type="text" maxlength="18" value="${this._esc(st.seedText)}" />
          <button type="button" id="btnCwApplySeed" class="btn-secondary btn-sm">重塑</button>
          <button type="button" id="btnCwRandSeed" class="btn-secondary btn-sm">随机星球</button>
          <button type="button" id="btnCwNextFengShui" class="btn-primary btn-sm" style="margin-left:auto;">寻觅风水宝地</button>
        </div>
        <div class="cw-planet-canvas-wrap">
          <canvas id="cwPlanetCanvas" class="cw-planet-canvas" width="540" height="356"></canvas>
          <div class="cw-globe-zoom-bar" aria-label="星球缩放控制">
            <button type="button" id="btnCwZoomIn" class="cw-globe-zoom-btn" title="放大星球视角（支持最高 6.5× 近景勘察）">＋</button>
            <button type="button" id="btnCwZoomOut" class="cw-globe-zoom-btn" title="缩小星球视角">－</button>
            <button type="button" id="btnCwZoomClose" class="cw-globe-zoom-btn" title="拉近至选定降落点近景勘察">近景</button>
            <button type="button" id="btnCwZoomReset" class="cw-globe-zoom-btn" title="还原全景星体视角">全景</button>
          </div>
        </div>
        <div id="cwBiomeJumpRow" class="cw-biome-jump-row"></div>
        <div id="cwPlanetStatus" class="cw-planet-status">${this._esc(st.oceanNotice || '')}</div>
      `;

      // 右栏：实时堪舆风水详单 + 本地块地图生成策略 + 宗门名号/掌门/节气
      const rightCol = document.createElement('div');
      rightCol.className = 'cw-planet-right';
      const dossierWrap = document.createElement('div');
      dossierWrap.id = 'cwPlanetDossier';
      rightCol.appendChild(dossierWrap);

      const formBar = document.createElement('div');
      formBar.className = 'cw-form-bar-3';
      formBar.innerHTML = `
        <div class="cw-field">
          <label for="cwSectName">宗门名号</label>
          <input id="cwSectName" type="text" maxlength="14" value="${this._esc(st.sectName)}" />
        </div>
        <div class="cw-field">
          <label for="cwPlayerName">掌门道号</label>
          <input id="cwPlayerName" type="text" maxlength="10" value="${this._esc(st.playerName)}" />
        </div>
        <div class="cw-field">
          <label for="cwSeasonSel">初始节气</label>
          <select id="cwSeasonSel">
            <option value="0" ${st.startSeason === 0 ? 'selected' : ''}>春 · 清明</option>
            <option value="1" ${st.startSeason === 1 ? 'selected' : ''}>夏 · 芒种</option>
            <option value="2" ${st.startSeason === 2 ? 'selected' : ''}>秋 · 白露</option>
            <option value="3" ${st.startSeason === 3 ? 'selected' : ''}>冬 · 大雪</option>
          </select>
        </div>
      `;
      formBar.querySelector('#cwSectName')?.addEventListener('input', (e) => { st.sectName = e.target.value; });
      formBar.querySelector('#cwPlayerName')?.addEventListener('input', (e) => {
        st.playerName = e.target.value;
        if (st.playerHero) st.playerHero.name = e.target.value.trim() || '林玄机';
      });
      const seasonSel = formBar.querySelector('#cwSeasonSel');
      seasonSel?.addEventListener('change', (e) => {
        st.startSeason = Math.max(0, Math.min(3, Number(e.target.value) || 0));
      });
      if (seasonSel) this._enhanceSelectWithLsDropdown(seasonSel, { compact: true });
      rightCol.appendChild(formBar);

      split.appendChild(leftStage);
      split.appendChild(rightCol);
      body.appendChild(split);

      const renderDossierAndJumps = () => {
        const tile = st.selectedTile;
        const strat = tile?.strategy || PLANET_MAP_STRATEGIES.bamboo_valley;
        if (dossierWrap && tile) {
          const waterBonus = tile.nearWater ? '临水' : '内陆';
          const mtnBonus = tile.nearMountain ? '依山' : '开阔';
          dossierWrap.innerHTML = `
            <div class="cw-dossier-card">
              <div class="cw-dossier-head">
                <div class="cw-dossier-title">
                  <span class="cw-swatch" style="background:${this._esc(tile.biomeColor || '#568d54')};"></span>
                  <span>${this._esc(tile.biomeName)}</span>
                  <span class="mono" style="font-size:11.5px;color:#93d6c4;font-weight:400;">${this._esc(tile.coordText)}</span>
                </div>
                <span class="cw-fengshui-pill">风水 ${tile.fengShui} · ${this._esc(tile.fengShuiGrade)}</span>
              </div>
              <div class="cw-telemetry-grid">
                <div class="cw-tele-cell"><small>气候与地形起伏</small><b>${tile.tempC}°C · 海拔 ${tile.elevation}m · ${this._esc(tile.hillinessLabel || '缓丘')}（${mtnBonus}${waterBonus}）</b></div>
                <div class="cw-tele-cell"><small>农耕生长期</small><b>${this._esc(strat.growSeason)}</b></div>
                <div class="cw-tele-cell"><small>矿脉与灵产</small><b>${this._esc(strat.oreRating)}</b></div>
                <div class="cw-tele-cell"><small>水文与危险评级</small><b>${this._esc(strat.waterRating || strat.dangerRating)}</b></div>
              </div>
              <div class="cw-strategy-box">
                <div class="cw-strategy-head">本地块地图生成策略 · ${this._esc(strat.name)}</div>
                <div class="cw-strategy-desc">${this._esc(strat.strategyDesc)}</div>
                <div style="margin-top:6px;font-size:11px;color:#8fa3b5;">星球种子 <span class="mono">#${st.planetSeedNum}</span> · 地块局部种子 <span class="mono">#${tile.localSeed}</span>（分享坐标与种子可与好友复现同图）</div>
              </div>
            </div>
          `;
        }
        const statusEl = leftStage.querySelector('#cwPlanetStatus');
        if (statusEl) statusEl.textContent = st.oceanNotice || '';
        const jumpRow = leftStage.querySelector('#cwBiomeJumpRow');
        if (jumpRow) {
          const allStrategies = Object.values(PLANET_MAP_STRATEGIES);
          const byStrat = st.planetSpots?.byStrategy || {};
          const foundCount = allStrategies.filter((s) => !!byStrat[s.id]).length;
          jumpRow.innerHTML = `<div class="cw-biome-jump-head">14 地貌速寻（本星含 <b>${foundCount}/14</b> 种 · 点任意陆地也可直选）：</div>`;
          const grid = document.createElement('div');
          grid.className = 'cw-biome-jump-grid';
          for (const sDef of allStrategies) {
            const spot = byStrat[sDef.id] || null;
            const jb = document.createElement('button');
            jb.type = 'button';
            jb.className = `cw-biome-jump-btn ${tile?.mapStrategy === sDef.id ? 'active' : ''} ${spot ? '' : 'disabled'}`;
            jb.dataset.strategyId = sDef.id;
            jb.innerHTML = `<span class="cw-dot" style="background:${this._esc(sDef.swatch || '#518753')};"></span>${this._esc(sDef.shortLabel)}`;
            jb.title = spot ? `飞往当前星球上的「${spot.biomeName}」(${spot.coordText})` : '当前星球种子未生成该地貌，点「随机星球」可重塑';
            jb.addEventListener('click', () => {
              if (!spot) {
                st.oceanNotice = `当前星球（#${st.planetSeedNum}）暂无「${sDef.shortLabel}」地块，点「随机星球」即可重塑含该地貌的新星体！`;
                renderDossierAndJumps();
                return;
              }
              st.oceanNotice = '';
              st.selectedTile = spot;
              this._syncGlobePinToSelection(true, 2.2);
              renderDossierAndJumps();
              this._updateColonyWizardSummary();
              g.audio?.play?.('click');
            });
            grid.appendChild(jb);
          }
          jumpRow.appendChild(grid);
        }
      };

      // 挂载 3D 可旋转立体星球引擎
      const canvas = leftStage.querySelector('#cwPlanetCanvas');
      if (canvas) {
        const globe = new PlanetGlobeView({
          width: 540,
          height: 356,
          sphereRes: 180,
          maxZoom: 6.5,
          autoRotateSpeed: 1.2,
          showDayNight: false,
          showClouds: true,
          showGrid: true,
          landingPickerMode: true,
        });
        globe.init(canvas, { seed: st.planetSeedNum });
        globe.setPlanetSeed(st.planetSeedNum, { clearMarkers: true });
        st.planetBaked = globe.baked;
        st.planetSpots = findPlanetLandingSpots(globe.baked, st.planetSeedNum);
        if (!st.selectedTile || st.selectedTile.planetSeed !== st.planetSeedNum) {
          st.selectedTile = st.planetSpots.best;
        }
        globe.setLandingPin(st.selectedTile.lon, st.selectedTile.lat, `${st.selectedTile.biomeName} · 降落点`);
        globe.focusLonLat(st.selectedTile.lon, st.selectedTile.lat, { instant: true, zoom: 1.35 });
        globe.bindPointerEvents(canvas, {
          onSurfaceClick: (hit) => {
            if (!hit || !hit.hit) return;
            const info = evaluatePlanetLandingTile(globe.baked, hit.lon, hit.lat, st.planetSeedNum);
            if (!info.isLand) {
              st.oceanNotice = `此处为【${info.biomeName}】(${info.coordText})，沧溟海域无法直接建宗，请点选陆地、河谷、丘陵或雪原！`;
              renderDossierAndJumps();
              g.audio?.play?.('click');
              return;
            }
            st.oceanNotice = '';
            st.selectedTile = info;
            globe.setLandingPin(info.lon, info.lat, `${info.biomeName} · 降落点`);
            globe.focusLonLat(info.lon, info.lat, { instant: false });
            renderDossierAndJumps();
            this._updateColonyWizardSummary();
            g.audio?.play?.('click');
          },
        });
        this._cwGlobe = globe;
        leftStage.querySelector('#btnCwZoomIn')?.addEventListener('click', () => {
          globe.setZoom(globe.zoom * 1.32);
          g.audio?.play?.('click');
        });
        leftStage.querySelector('#btnCwZoomOut')?.addEventListener('click', () => {
          globe.setZoom(globe.zoom * 0.76);
          g.audio?.play?.('click');
        });
        leftStage.querySelector('#btnCwZoomClose')?.addEventListener('click', () => {
          const targetLon = st.selectedTile?.lon ?? globe.viewLon;
          const targetLat = st.selectedTile?.lat ?? globe.viewLat;
          const nextZ = globe.zoom < 3.0 ? 3.8 : (globe.zoom < 5.2 ? 5.8 : 2.2);
          globe.focusLonLat(targetLon, targetLat, { zoom: nextZ });
          g.audio?.play?.('click');
        });
        leftStage.querySelector('#btnCwZoomReset')?.addEventListener('click', () => {
          const targetLon = st.selectedTile?.lon ?? globe.viewLon;
          const targetLat = st.selectedTile?.lat ?? globe.viewLat;
          globe.focusLonLat(targetLon, targetLat, { zoom: 1.0 });
          g.audio?.play?.('click');
        });
        let lastT = performance.now();
        const tickGlobe = (now) => {
          if (!this._cwGlobe || this._cwGlobe !== globe || globe._destroyed) return;
          const dt = Math.min(0.05, Math.max(0.008, (now - lastT) / 1000));
          lastT = now;
          try { globe.render(dt); } catch (_) {}
          this._cwGlobeRaf = requestAnimationFrame(tickGlobe);
        };
        this._cwGlobeRaf = requestAnimationFrame(tickGlobe);
      }

      const applySeedNow = (rawText, rebakeOpts = null) => {
        st.seedText = String(rawText || '').trim() || String(Math.floor(Math.random() * 89999) + 10000);
        const inp = leftStage.querySelector('#cwSeedInput');
        if (inp) inp.value = st.seedText;
        this._rebakeColonyPlanet(hashSeedString(st.seedText), rebakeOpts);
        renderDossierAndJumps();
        this._updateColonyWizardSummary();
        g.audio?.play?.('click');
      };

      leftStage.querySelector('#cwSeedInput')?.addEventListener('input', (e) => { st.seedText = e.target.value; });
      leftStage.querySelector('#cwSeedInput')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); applySeedNow(e.target.value); }
      });
      leftStage.querySelector('#btnCwApplySeed')?.addEventListener('click', () => {
        applySeedNow(leftStage.querySelector('#cwSeedInput')?.value);
      });
      leftStage.querySelector('#btnCwRandSeed')?.addEventListener('click', () => {
        const prevStrat = st.selectedTile?.mapStrategy || '';
        let nextSeed = st.seedText;
        for (let tries = 0; tries < 8 && nextSeed === st.seedText; tries++) {
          nextSeed = String(Math.floor(Math.random() * 89999) + 10000);
        }
        applySeedNow(nextSeed, { randomizeSpot: true, prevStrategy: prevStrat });
      });
      leftStage.querySelector('#btnCwNextFengShui')?.addEventListener('click', () => {
        const list = st.planetSpots?.topSpots || [];
        if (!list.length) return;
        st.fengShuiIdx = (st.fengShuiIdx + 1) % list.length;
        st.oceanNotice = '';
        st.selectedTile = list[st.fengShuiIdx];
        this._syncGlobePinToSelection(true, 2.2);
        renderDossierAndJumps();
        this._updateColonyWizardSummary();
        g.audio?.play?.('click');
      });

      renderDossierAndJumps();
      return;
    }

    // ----- 第 4 步：四向门人与掌门定制工坊 -----
    if (!st.playerHero) {
      st.playerHero = this._ensureStudioEntity(
        { name: st.playerName || '林玄机', role: 'player', isPlayer: true, age: 24 },
        hashSeedString(st.playerName || '林玄机') ^ 0x51a3,
        true
      );
    } else {
      st.playerHero.name = (st.playerName || st.playerHero.name || '林玄机').trim() || '林玄机';
      this._ensureStudioEntity(st.playerHero, hashSeedString(st.playerHero.name) ^ 0x51a3, true);
    }
    st.colonists.forEach((c, idx) => this._ensureStudioEntity(c, 800 + idx * 131, false));
    if (st.colonists.length === 0) {
      st.studioSelectedIdx = -1;
    } else if (st.studioSelectedIdx < -1 || st.studioSelectedIdx >= st.colonists.length) {
      st.studioSelectedIdx = 0;
    }

    const rosterBar = document.createElement('div');
    rosterBar.className = 'cw-studio-roster-bar';
    const pillsWrap = document.createElement('div');
    pillsWrap.className = 'cw-studio-roster-pills';

    const makeRosterPill = (idx, ent, isHero) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cw-roster-pill ${st.studioSelectedIdx === idx ? 'is-active' : ''}`;
      btn.dataset.studioMember = String(idx);
      const roleText = isHero ? '掌门' : (ent.role === 'soldier' ? '剑修' : '内务');
      const roleCls = isHero ? 'is-hero' : (ent.role === 'soldier' ? 'is-soldier' : '');
      const prefix = isHero ? '掌门' : `门人${idx + 1}`;
      btn.innerHTML = `
        <img src="${this._getPortraitUrlForDir(ent, 'south')}" alt="${this._esc(ent.name)}" />
        <span class="cw-roster-pill-name">${prefix} · <b data-pill-name="1">${this._esc(ent.name)}</b></span>
        <span class="cw-roster-pill-role ${roleCls}">${roleText}</span>
      `;
      btn.addEventListener('click', () => {
        st.studioSelectedIdx = idx;
        g.audio?.play?.('click');
        this._renderColonyWizard();
      });
      return btn;
    };

    pillsWrap.appendChild(makeRosterPill(-1, st.playerHero, true));
    st.colonists.forEach((col, idx) => pillsWrap.appendChild(makeRosterPill(idx, col, false)));
    rosterBar.appendChild(pillsWrap);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'cw-studio-roster-actions';
    if (sc.petEnabled && st.pet) {
      const petBox = document.createElement('div');
      petBox.className = 'cw-pet-strip';
      petBox.innerHTML = `<span class="cw-badge gold">灵宠</span><b>${this._esc(st.pet.speciesName)} · ${this._esc(st.pet.name)}</b>`;
      const petRollBtn = document.createElement('button');
      petRollBtn.type = 'button';
      petRollBtn.className = 'btn-secondary btn-sm';
      petRollBtn.textContent = '换灵宠';
      petRollBtn.addEventListener('click', () => {
        st.pet = rollStartingPet(st.scenario, st.pet);
        this._renderColonyWizard();
        g.audio?.play?.('click');
      });
      petBox.appendChild(petRollBtn);
      actionsWrap.appendChild(petBox);
    }
    const randAllLooksBtn = document.createElement('button');
    randAllLooksBtn.type = 'button';
    randAllLooksBtn.id = 'btnCwRandAllLooks';
    randAllLooksBtn.className = 'btn-secondary btn-sm';
    randAllLooksBtn.textContent = st.colonists.length > 0 ? '全队随机外形' : '随机掌门外形';
    randAllLooksBtn.addEventListener('click', () => {
      const members = [st.playerHero, ...st.colonists].filter(Boolean);
      members.forEach((m) => {
        CharAppearance.rerollEntityAppearance(m);
        if (typeof CharAppearance.normalizeAppearance === 'function') {
          m.appearance = CharAppearance.normalizeAppearance(m.appearance);
        }
        if (m.appearance?.gender) m.gender = m.appearance.gender;
        if (typeof ColonySim.applyColonistProfileEdits === 'function') {
          ColonySim.applyColonistProfileEdits(m, { lineage: m.appearance?.lineage || 'human' });
        }
      });
      this._renderColonyWizard();
      g.audio?.play?.('click');
    });
    actionsWrap.appendChild(randAllLooksBtn);

    const rerollAllBtn = document.createElement('button');
    rerollAllBtn.type = 'button';
    rerollAllBtn.id = 'btnCwRerollAll';
    rerollAllBtn.className = 'btn-secondary btn-sm';
    rerollAllBtn.textContent = st.colonists.length > 0 ? '重掷全队技能' : '重掷掌门技能';
    rerollAllBtn.addEventListener('click', () => {
      const baseSeed = Date.now() + Math.floor(Math.random() * 999999);
      if (st.playerHero) {
        this._rerollColonistStatsPreservingLook(st.playerHero, baseSeed, true);
      }
      st.colonists.forEach((col, i) => this._rerollColonistStatsPreservingLook(col, baseSeed + (i + 1) * 193, false));
      this._renderColonyWizard();
      g.audio?.play?.('click');
    });
    actionsWrap.appendChild(rerollAllBtn);
    rosterBar.appendChild(actionsWrap);
    body.appendChild(rosterBar);

    const isSelectedHero = st.studioSelectedIdx === -1;
    const selectedEntity = isSelectedHero ? st.playerHero : st.colonists[st.studioSelectedIdx];
    const studioHost = document.createElement('div');
    body.appendChild(studioHost);
    this._mountCharacterStudio(studioHost, {
      entity: selectedEntity,
      isPlayer: isSelectedHero,
      allowRoleToggle: !isSelectedHero,
      getExcludeNames: () => [st.playerHero?.name, ...st.colonists.map(c => c?.name)].filter(Boolean),
      onMutate: () => {
        if (isSelectedHero) {
          st.playerName = st.playerHero.name;
          const inpPlayer = document.getElementById('inputPlayerName');
          if (inpPlayer) inpPlayer.value = st.playerName;
        }
        this._renderColonyWizard();
      },
      onNameInput: (newName) => {
        if (isSelectedHero) {
          st.playerName = newName;
          const inpPlayer = document.getElementById('inputPlayerName');
          if (inpPlayer) inpPlayer.value = newName;
        }
        const nameNode = pillsWrap.querySelector(`.cw-roster-pill[data-studio-member="${st.studioSelectedIdx}"] [data-pill-name]`);
        if (nameNode) nameNode.textContent = newName;
      },
      onRerollStats: () => {
        this._rerollColonistStatsPreservingLook(
          selectedEntity,
          Date.now() + Math.floor(Math.random() * 999999),
          isSelectedHero
        );
        g.audio?.play?.('click');
        this._renderColonyWizard();
      },
    });
  }

  _updateColonyWizardSummary() {
    const st = this._cwState;
    if (!st) return;
    const sc = OPENING_SCENARIOS[st.scenario] || OPENING_SCENARIOS.crashlanded;
    const dir = STORYTELLERS[st.storyteller] || STORYTELLERS.qingyun;
    const diff = DIFFICULTY_PRESETS[st.difficulty] || DIFFICULTY_PRESETS.standard;
    const summaryEl = document.getElementById('cwSummary');
    if (summaryEl) {
      const partyTxt = sc.colonistCount > 0 ? `${st.colonists.length} 门人` : '独行掌门';
      const petTxt = st.pet ? ` · 灵宠「${st.pet.name}」` : '';
      const spotTxt = st.selectedTile
        ? `${st.selectedTile.biomeName}(${st.selectedTile.coordText}) · ${st.selectedTile.strategy?.shortLabel || ''}`
        : '青云灵谷';
      summaryEl.textContent = `${sc.name.split(' · ')[0]} · ${dir.name}（${diff.name}） · ${spotTxt} · ${partyTxt}${petTxt}`;
    }
  }

  _launchFromColonyWizard() {
    const g = this.game;
    const st = this._cwState;
    if (!st) return;
    const sc = OPENING_SCENARIOS[st.scenario] || OPENING_SCENARIOS.crashlanded;
    const sectName = (st.sectName || '').trim() || '太初天工宗';
    const playerName = (st.playerHero?.name || st.playerName || '').trim() || '林玄机';
    if (st.playerHero) st.playerHero.name = playerName;
    if (!st.selectedTile) this._rebakeColonyPlanet(hashSeedString(st.seedText));
    const tile = st.selectedTile;
    const seed = tile?.localSeed || hashSeedString(st.seedText);
    const inpSect = document.getElementById('inputSectName');
    const inpPlayer = document.getElementById('inputPlayerName');
    if (inpSect) inpSect.value = sectName;
    if (inpPlayer) inpPlayer.value = playerName;
    this._closeColonyWizard();
    g.startNewGame({
      sectName,
      playerName,
      playerAppearance: st.playerHero?.appearance ? { ...st.playerHero.appearance } : null,
      playerProfile: st.playerHero || null,
      origin: 'cultivator',
      guided: !!st.guided,
      seed,
      scenario: sc.id,
      storyteller: st.storyteller,
      difficulty: st.difficulty,
      landingSite: st.landingSite,
      startSeason: st.startSeason,
      colonists: st.colonists,
      pet: st.pet,
      wildernessStart: sc.wildernessStart,
      planetSeed: st.planetSeedNum,
      planetLon: tile?.lon ?? null,
      planetLat: tile?.lat ?? null,
      planetBiomeId: tile?.biomeId || null,
      planetBiomeName: tile?.biomeName || null,
      planetTempC: tile?.tempC ?? null,
      mapStrategy: tile?.mapStrategy || null,
      mapStrategyName: tile?.strategy?.name || null,
      coordText: tile?.coordText || null,
      hilliness: tile?.hilliness || null,
    });
  }
}
