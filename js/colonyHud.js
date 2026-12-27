// Non-modal map controls. Keep the map and simulation owned by the game loop.
import { BEAST_SPECIES, BUILDINGS, CROPS, ITEMS, ITEM_CATEGORY_META, ITEM_CATEGORY_ORDER, TECHS, TILE_SIZE, getItemCategory } from './config.js';
import * as Ranching from './ranching.js';
import * as DwarfFortress from './dwarfFortress.js';
import * as ColonySim from './colonySim.js';
import { pendingSectLives } from './sectLives.js';
import * as ResearchSystem from './researchSystem.js';
import { ARTISAN_MACHINE_RULES, PASTORAL_BUILDINGS } from './pastoralCatalog.js';
import {
  SPRINKLER_INTERVAL_SEC, SPRINKLER_RADII,
  collectArtisanMachine, getArtisanMachineStatus, getSprinklerCoveredCoords,
  isArtisanBuilding, loadArtisanMachine, resolveArtisanRecipe,
} from './artisanMachines.js';
import { getBuildingAnchorTile, getTile, markTileDirty } from './world.js';
import { getPortraitDataUrl, getPortraitKeyForDisciple } from './portraits.js';
import { getCharacterPortraitDataUrl } from './characterAppearance.js';
import { forecastHarvest } from './farming.js';
import { canUseFactory as factoryAvailable, cycleMachineRecipe, FACTORY_STAMPS, getAssemblerRecipe,
  getMachineDiagnostics, moveDryDrill, surveyDryDrill, salvageFactoryBuilding, setMachineFeedMode } from './factory.js';
import { computeBlueprintCost, rotateBlueprint } from './blueprints.js';
import { setDiscipleDrafted, setGrowingZoneCrop, toggleStockpileCategory, ZONE_DEFS } from './colonyZones.js';
import { cycleStockpilePriority, getFusionStatModifiers, getStockpilePriority, STOCKPILE_PRIORITY_LABELS } from './sandboxFusion.js';
import { hasOperationalArmory, issueLoadout } from './armory.js';
import { issueOrder } from './siegeOrders.js';
import * as CoreRegistry from './coreRegistry.js';
import * as NetAuthority from './netAuthority.js';
import { isSpaceBattleActive } from './spacebattle.js';
import { isSecretRealmActive } from './realm.js';

function isCoopGuest(g) {
  return Boolean(g?.multiplayer?.connected && !g.multiplayer.isHost);
}

export function canUseFactory(game) {
  return factoryAvailable(game);
}

// 门人恰好站在灶上时，灶心留给开炉，外围仍能点选门人。交战、远程与规划选人不受影响。
export function prefersStoveCenter(g, tile, wx, wy) {
  if (g.controlMode !== 'rpg' || g.activeLayer !== 'surface' || !tile?.building ||
      tile.building.hostile || tile.building.blueprint ||
      !['alchemy_stove', 'alchemy_hall'].includes(tile.building.id)) return false;
  const x = (tile.x + 0.5) * TILE_SIZE, y = (tile.y + 0.5) * TILE_SIZE;
  return Math.hypot(wx - x, wy - y) <= TILE_SIZE / 4 && Math.hypot(g.player.x - x, g.player.y - y) <= 128;
}

const CATEGORIES = { basic: '基础营造', farming: '农田灵植', factory: '天工产线', defense: '防御军工', orders: '指令框选', zones: '划区统筹', blueprints: '蓝图' };
const CATEGORY_ALIAS = { survival: 'basic', colony: 'basic', wonder: 'basic', order: 'orders', zone: 'zones', blueprint: 'blueprints', industry: 'factory' };
const GROUPS = { materials: '建材', food: '灵粮', ore: '矿材', wargear: '军械' };
const FEED_LABELS = { hybrid: '混合', belt: '传送带', warehouse: '仓库' };
const FUNCTIONS = [
  ['build', '营造', 'B'], ['zones', '划区', ''], ['colony', '门人', 'P'], ['craft', '制作', 'I'],
  ['market', '灵市', 'V'], ['tech', '演化', 'K'], ['worldmap', '星图', 'M'], ['logistics', '物流', 'F3'],
];
const MOOD = ['#be3648', '#d8932c', '#788aa3', '#24b78a'];
const NEEDS = { hunger: '饱食', rest: '精力', recreation: '雅趣', comfort: '舒适' };
const DIR = ['北', '东', '南', '西'];
const SPRINKLER_LABELS = { sprinkler_basic: '十字 4 格', sprinkler_quality: '3×3（8 格）', sprinkler_jade: '5×5（24 格）' };
const QUALITY_CN = { silver: '银星', gold: '金星' };
const GROUND_LABELS = Object.freeze({
  grass: '青草地', sand: '沙洲', water: '灵泉水', cave_stone: '山腹岩地', dirt: '沃土',
  mountain: '山岩地', bamboo: '翠竹林', snow: '雪原', tundra: '寒霜冻土', stone: '石地',
  rich_loam: '深润黑沃土', jungle_moss: '雨林苔藓土', swamp_mud: '灵泽泥沼土',
  savanna: '暖阳疏草地', desert_sand: '流沙金漠', red_sandstone: '丹霞赤岩地',
  taiga_floor: '寒林松针地', glacier_ice: '太阴玄冰面', volcanic_ash: '赤煞火山灰',
  beach_sand: '金沙海岸滩',
  stone_floor: '神行青砖', road: '宗门青道', courtyard: '宗门庭院', ruins_plain: '旧世荒原',
  ruin_floor: '废墟地砖', ruin_wall: '废墟残垣', cursed: '煞气荒地', siege_stone: '城关青石',
  lava_moat: '熔岩护城河', poison_moat: '瘴毒壕沟', void_space: '星海虚空', space_deck: '仙舰甲板',
  cavern: '地下矿洞', reclaimed_land: '填海灵土', spirit_rift: '地脉裂隙',
  fungus_floor: '幽暗菌毯', lava: '炽热岩浆', magma_tile: '炽热岩浆', basalt: '深层玄武岩',
});
const STARTER_BASIC_BLDGS = new Set([
  'campfire', 'bed_house', 'storage_chest', 'workbench', 'alchemy_stove',
  'wood_table', 'stone_floor', 'spirit_lamp', 'well',
]);
const TIER2_GRAND_BLDGS = new Set([
  'sect_palace', 'alchemy_hall', 'spiral_stair', 'monument', 'hero_monument',
]);
const isPastoralFieldDevice = id => Object.hasOwn(SPRINKLER_RADII, id) || id === 'scarecrow_ward';
const number = value => Math.max(0, Math.floor(Number(value) || 0));
const percent = n => Math.round(Math.max(0, Math.min(1, n || 0)) * 100);
const fmt = n => String(Number((Number(n) || 0).toFixed(2)));
const clean = s => String(s ?? '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '');
const itemName = id => ITEMS[id]?.name || id;
const speciesOf = b => b?.speciesId || b?.species || '';
const lootText = list => (Array.isArray(list) ? list : []).map(l => {
  const id = Array.isArray(l) ? l[0] : (l?.id || l?.item);
  const q = Array.isArray(l) ? l[1] : (l?.qty ?? l?.count ?? 1);
  return id ? itemName(id) + '×' + q : '';
}).filter(Boolean).join(' · ');
const penAnimalIds = () => {
  const src = Ranching.PEN_ANIMAL_SPECIES;
  const ids = Array.isArray(src) ? src : (src && typeof src === 'object' ? Object.keys(src) : []);
  return (ids.length ? ids : Object.keys(BEAST_SPECIES).filter(id => BEAST_SPECIES[id]?.penAnimal)).filter(id => Object.hasOwn(BEAST_SPECIES, id));
};
const isEngine = d => d?.isSiegeEngine || d?.unitClass === 'siege_ram' || d?.unitClass === 'siege_cannon';
const living = d => d && d.hp > 0 && !d.dead && !d._isAllyReinforcement && !d.isAllyReinforcement;
const resident = d => living(d) && !isEngine(d) && !d.temporary && !d.isTemporary && !d.away && !d.onExpedition && d.isResident !== false;
const dev = g => !!(g._devGodMode || g._devUnlocked || g.devMode === true);
const unlocked = (g, key) => dev(g) || !!(g.isUnlocked?.(key) ?? (g.tutorialDone || g.sandbox || g.gameMode === 'sandbox'));
const layer = g => g.activeLayer || 'surface';
const currentWorld = g => g.getCurrentWorld?.() || g.worlds?.[layer(g)];
const worldTile = (w, x, y) => (w?.tiles || w?.chunks) ? getTile(w, x, y, false) : null;
const isIndustrial = b => b?.cat === 'factory' || b?.id === 'armory' || b?.id === 'warehouse_grand';
const groupOf = id => {
  const cat = getItemCategory(id);
  if (cat === 'seed_crop' || cat === 'consumable') return 'food';
  if (['coal', 'iron', 'copper', 'spirit_stone', 'scrap'].includes(id) || ITEMS[id]?.cat === 'ore') return 'ore';
  if (cat === 'industry_war' || cat === 'weapon_tool' || ITEMS[id]?.isArmoryItem) return 'wargear';
  return 'materials';
};

function element(parent, cls, text, tag = 'div') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = clean(text);
  parent?.appendChild(el);
  return el;
}
function label(el, value) {
  const text = clean(value);
  if (el.textContent !== text) el.textContent = text;
}
function button(parent, cls, text, fn) {
  const el = element(parent, cls, text, 'button');
  el.type = 'button';
  el.addEventListener('click', fn);
  return el;
}
function show(el, visible) {
  if (el.hidden === !visible && el.classList.contains('hidden') === !visible) return;
  el.hidden = !visible;
  el.classList.toggle('hidden', !visible);
}
function picture(parent, url, size) {
  const img = element(parent, '', null, 'img');
  img.alt = '';
  img.draggable = false;
  img.width = img.height = size;
  img.style.imageRendering = 'pixelated';
  img.src = url;
  return img;
}

const ICON_KEYS = {
  zones: 'zone_home', worldmap: 'map', drone_hub: 'drone', collector: 'backpack',
  grand_warehouse: 'backpack', warehouse_grand: 'backpack', drill: 'job_mine',
  furnace: 'craft', resonance_furnace: 'formation', assembler: 'factory', splitter: 'overlay_logistics',
  wind_gen: 'power', solar_bagua: 'sun', spirit_reactor: 'energy',
};

const GLYPHS = {
  close: 'M4 4l8 8M12 4L4 12', down: 'M3 6l5 5 5-5', right: 'M6 3l5 5-5 5',
  draft: 'M3 14V2l10 2-3 3 3 3-10-2', rifle: 'M2 6h12M4 5h6v3H6l-3 3H2l2-4M8 8l1 3',
  build: 'M3 13l8-8M7 3l3-1 4 4-2 2z', zones: 'M2 2h12v12H2zM8 2v12M2 8h12',
  colony: 'M5 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M2 14q6-9 12 0',
  logistics: 'M2 4h11l-3-2M14 12H3l3 2M2 7h12v2H2z',
  inventory: 'M2 5l6-3 6 3v7l-6 2-6-2zM2 5l6 3 6-3M8 8v6',
  craft: 'M3 2l11 11M13 2L2 13M4 9l3 3M9 12l3-3', market: 'M2 6l2-4h8l2 4zM3 6v8h10V6M6 14V9h4v5',
  tech: 'M2 8h12M8 2v12M3 3l10 10M13 3L3 13', worldmap: 'M2 8a6 6 0 1 0 12 0 6 6 0 1 0-12 0M2 8h12M8 2q-5 6 0 12 5-6 0-12',
};

export class ColonyHudController {
  constructor(game, options = {}) {
    this.game = game;
    this.options = typeof options === 'function' ? { resolveIcon: options } : options;
    this.resolveIcon = this.options.resolveIcon || game.resolveIcon?.bind(game);
    this.hudState = this.state = {
      selectedEntity: null, architectOpen: false, architectCategory: 'basic', architectSearch: '',
      hoveredBuildId: null, zoneSubMode: false, resourceTreeExpanded: false,
      resourceGroupOpen: { materials: true, food: true, ore: true, wargear: true },
      logisticsOverlay: !!game.logisticsOverlay, lastSig: Object.create(null),
    };
    this.lastSig = this.hudState.lastSig;
    this.cards = new Map();
    this.spriteUrls = new Map();
    this.widgets = [];
    this.onKey = this.onKey.bind(this);
  }

  changed(key, sig) {
    if (this.lastSig[key] === sig) return false;
    this.lastSig[key] = sig;
    return true;
  }

  icon(parent, key, size = 14) {
    const slot = element(parent, 'ui-ico', null, 'span');
    slot.style.width = slot.style.height = size + 'px';
    const resolved = this.resolveIcon?.(ICON_KEYS[key] || key, size);
    if (resolved?.nodeType) slot.appendChild(resolved.cloneNode(true));
    else if (typeof resolved === 'string' && /<svg[\s>]/i.test(resolved)) slot.innerHTML = resolved;
    else {
      const path = GLYPHS[key] || GLYPHS.inventory;
      slot.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="' + path + '"/></svg>';
    }
    return slot;
  }

  sprite(parent, id, size = 24) {
    if (!this.spriteUrls.has(id)) {
      const sprites = this.game.sprites;
      const url = (BUILDINGS[id] && sprites?.getBuildingSprite?.(id)?.toDataURL?.('image/png')) || sprites?.getItemDataUrl?.(id);
      if (url) this.spriteUrls.set(id, url);
    }
    const url = this.spriteUrls.get(id);
    if (url) picture(parent, url, size);
    else this.icon(parent, BUILDINGS[id]?.uiIcon || ITEMS[id]?.uiIcon || id, size);
  }

  unitSprite(parent, key, size = 28) {
    const cacheKey = 'unit:' + key;
    if (!this.spriteUrls.has(cacheKey)) {
      let url = null;
      try { url = this.game.sprites?.getUnitDataUrl?.(key) || null; } catch { url = null; }
      if (url) this.spriteUrls.set(cacheKey, url);
    }
    const url = this.spriteUrls.get(cacheKey);
    if (url) picture(parent, url, size);
    else this.icon(parent, 'beast', size);
  }

  // v3.8.0 狩猎 / 驯服 / 屠宰 / 牧场物种切换（均通过 ranching.js 单账本接口）
  refreshInspector() {
    delete this.lastSig.inspector;
    this.update();
  }

  toggleHunt(b) {
    if (typeof Ranching.toggleMarkForHunt !== 'function') return;
    if (isCoopGuest(this.game)) {
      NetAuthority.dispatchCommand(this.game, 'ranching:mark_hunt', { beastId: b?.id }, {
        onAck: () => this.refreshInspector(),
      });
      return;
    }
    Ranching.toggleMarkForHunt(this.game, b);
    this.refreshInspector();
  }

  tameBeast(b) {
    const g = this.game;
    if (typeof g.ui?.tameBeastFromInspector === 'function') g.ui.tameBeastFromInspector(b);
    this.refreshInspector();
  }

  slaughter(b) {
    const g = this.game;
    if (typeof Ranching.slaughterBeast !== 'function') return;
    if (isCoopGuest(g)) {
      NetAuthority.dispatchCommand(g, 'ranching:slaughter', { beastId: b?.id, opts: { source: 'inspector' } }, {
        onAck: (res) => {
          if (res && res.ok === false) g.toast?.('当前无法屠宰该牲畜', 'warn');
          g.syncInventorySlots?.();
          if (!(g.beasts || []).includes(b) || b.dead || b.hp <= 0) this.clearSelection();
          else this.refreshInspector();
        },
      });
      return;
    }
    const res = Ranching.slaughterBeast(g, b, { source: 'inspector' });
    if (res && res.ok === false) g.toast?.('当前无法屠宰该牲畜', 'warn');
    g.syncInventorySlots?.();
    if (!(g.beasts || []).includes(b) || b.dead || b.hp <= 0) this.clearSelection();
    else this.refreshInspector();
  }

  togglePenSpecies(tx, ty, sid) {
    if (typeof Ranching.togglePenSpecies !== 'function') return;
    if (isCoopGuest(this.game)) {
      NetAuthority.dispatchCommand(this.game, 'ranching:toggle_species', { tx, ty, speciesId: sid }, {
        onAck: () => this.refreshInspector(),
      });
      return;
    }
    Ranching.togglePenSpecies(this.game, tx, ty, sid);
    this.refreshInspector();
  }

  penInfo(tx, ty) {
    try { return typeof Ranching.getPenInfoAt === 'function' ? Ranching.getPenInfoAt(this.game, tx, ty) : null; } catch { return null; }
  }

  portrait(parent, d, size, dirOverride = null) {
    const dir = dirOverride || d?.facingDir || 'south';
    let url;
    try {
      url = getCharacterPortraitDataUrl(d, { dir }) || getPortraitDataUrl(getPortraitKeyForDisciple(d), dir);
    } catch { /* Canvas may be unavailable during startup. */ }
    if (url) picture(parent, url, size);
    else this.icon(parent, 'colony', size);
  }

  mount() {
    if (this.root || typeof document === 'undefined' || !document.body) return this;
    let root = document.getElementById('colonyHudRoot');
    this.ownsRoot = !root;
    if (!root) {
      root = element(document.body, 'ch-root');
      root.id = 'colonyHudRoot';
    }
    this.root = root;
    root.classList.add('ch-root');
    root.style.pointerEvents = 'none';
    const widget = (id, cls, title) => {
      const el = element(root, cls, null, 'section');
      el.id = id;
      el.style.pointerEvents = 'auto';
      el.style.boxSizing = 'border-box';
      el.setAttribute('aria-label', title);
      for (const type of ['pointerdown', 'mousedown', 'click', 'dblclick', 'contextmenu', 'wheel', 'keydown']) {
        el.addEventListener(type, e => {
          if (type === 'keydown' && !e.target?.closest?.('input,textarea,select,[contenteditable=true]')) return;
          e.stopPropagation();
          if (type === 'contextmenu') e.preventDefault();
        });
      }
      this.widgets.push(el);
      show(el, false);
      return el;
    };
    this.bar = widget('chColonistBar', 'ch-colonist-bar', '常驻门人');
    this.bar.style.justifyContent = 'safe center';
    this.tree = widget('chResourceTree', 'ch-resource-tree ch-panel collapsed', '宗门物资');
    // 任务、状态、折跃微条随章节换行；仅在左上区域尺寸改变时避让。
    const left = document.getElementById('topLeftHud');
    if (left && typeof ResizeObserver === 'function') {
      this.leftObserver = new ResizeObserver(() => {
        if (left.offsetHeight) this.tree.style.top = Math.ceil(left.getBoundingClientRect().bottom + 5) + 'px';
      });
      this.leftObserver.observe(left);
    }
    this.inspector = widget('chInspectorCard', 'ch-inspector-card ch-panel', '检视');
    this.drawer = widget('chArchitectDrawer', 'ch-architect-drawer ch-panel', '营造与划区');
    this.functions = widget('chFunctionBar', 'ch-function-bar ch-panel', '宗门功能');
    this.hoverTileCard = element(root, 'ch-hover-tile-card hidden', '', 'div');
    this.hoverTileCard.id = 'chHoverTileCard';
    this.widgets.push(this.hoverTileCard);
    this.resonancePill = element(root, 'ch-reso-pill hidden', '', 'div');
    this.resonancePill.id = 'chResonancePill';
    this.resonancePill.style.cssText = 'position:fixed;right:94px;bottom:86px;z-index:32;pointer-events:none;display:flex;align-items:center;gap:6px;white-space:nowrap;';
    this.widgets.push(this.resonancePill);
    this.depthBar = widget('chDepthBar', 'ch-depth-bar ch-panel', '地层深度');
    this.depthBar.style.cssText = 'position:fixed;right:94px;bottom:86px;z-index:34;pointer-events:auto;display:flex;align-items:center;gap:4px;padding:4px 6px;';
    this.depthButtons = {};
    for (const [z, lbl] of [[0, '地表 Z0'], [-1, '岩穴 Z-1'], [-2, '菌林 Z-2'], [-3, '熔岩 Z-3']]) {
      const btn = button(this.depthBar, 'ch-btn sm', lbl, () => {
        const res = DwarfFortress.requestDepthTravel(this.game, z);
        if (!res?.ok && res?.reason) {
          this.game.toast?.((res.reason === 'stair_required' || res.reason === 'stairs_required') ? '需在本层建造【旋转楼梯】方可继续深入地底' : '当前无法切换该地层', 'warn');
        } else {
          this.game.audio?.play?.('click');
          this.game.ui?.updateHud?.();
        }
        this.update();
      });
      btn.dataset.depthZ = String(z);
      this.depthButtons[z] = btn;
    }
    this.mountResources();
    this.mountDrawer();
    this.mountFunctions();
    if (this.options.bindKeys !== false) window.addEventListener('keydown', this.onKey, true);
    this.update();
    return this;
  }

  destroy() {
    if (!this.root) return;
    this.leftObserver?.disconnect();
    window.removeEventListener('keydown', this.onKey, true);
    for (const el of this.widgets) el.remove();
    if (this.ownsRoot && !this.root.childElementCount) this.root.remove();
    this.widgets = [];
    this.cards.clear();
    this.spriteUrls.clear();
    this.lastSig = this.state.lastSig = Object.create(null);
    this.root = this.inspected = null;
    this.game.logisticsOverlay = this.state.logisticsOverlay = false;
  }

  onKey(e) {
    const g = this.game;
    if (isSpaceBattleActive(g) || isSecretRealmActive(g)) return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || g.running === false ||
        g.ui?.currentModal || g.activeEvent || g.npcDialogueOpen) return;
    const edit = e.target?.closest?.('input,textarea,select,[contenteditable=true]');
    const rawKey = e.code || e.key;
    const key = (typeof g.resolveLogicalKeyCode === 'function' && e.code)
      ? g.resolveLogicalKeyCode(e.code)
      : rawKey;
    if (edit && (key !== 'Escape' || !this.root.contains(edit))) return;
    let handler;
    if (key === 'F3' && canUseFactory(g)) handler = () => this.toggleLogisticsOverlay();
    if (key === 'KeyB' && unlocked(g, 'build') && layer(g) !== 'siege') handler = () => this.toggleArchitect();
    if ((key === 'KeyT' || key === 'KeyR') && (g.buildSelection || g.getActiveSlot?.()?.type === 'build')) handler = () => {
      if (g.activeBlueprint) g.activeBlueprint = rotateBlueprint(g.activeBlueprint) || g.activeBlueprint;
      else g.buildDir = ((g.buildDir ?? 1) + 1) % 4;
      g.audio?.play?.('click');
      g.ui?.updateHud?.();
    };
    if (key === 'Escape') {
      if (this.state.architectOpen) handler = () => this.closeArchitect(true);
      else if (this.state.selectedEntity && !g.buildSelection && !g.activeZoneTool) {
        const inspVisible = !!(this.inspector && !this.inspector.classList.contains('hidden') && this.inspector.style.display !== 'none');
        if (inspVisible) handler = () => this.clearSelection();
        else this.clearSelection();
      }
    }
    if (!handler) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) handler();
  }

  dispatch(action) {
    if (typeof action === 'string') action = { type: action };
    switch (action?.type) {
      case 'OPEN_ARCHITECT': return this.openArchitect(action.category);
      case 'TOGGLE_ARCHITECT': return this.toggleArchitect(action.category);
      case 'CLOSE_ARCHITECT': return this.closeArchitect(true);
      case 'TOGGLE_LOGISTICS_OVERLAY':
      case 'TOGGLE_LOGISTICS': return this.toggleLogisticsOverlay();
      case 'SELECT_ENTITY': return this.selectEntity(action.selection || action.entity || action.sel);
      case 'SELECT_AT_WORLD': return this.selectAtWorld(action.wx, action.wy);
      case 'CLEAR_SELECTION': return this.clearSelection();
      case 'TOGGLE_RESOURCES':
        this.state.resourceTreeExpanded = !this.state.resourceTreeExpanded;
        break;
      case 'TOGGLE_RESOURCE_GROUP':
        if (Object.hasOwn(GROUPS, action.group)) this.state.resourceGroupOpen[action.group] = !this.state.resourceGroupOpen[action.group];
        break;
      case 'SET_ARCHITECT_SEARCH':
        this.state.architectSearch = String(action.value ?? '');
        this.state.hoveredBuildId = null;
        break;
      default: return false;
    }
    this.update();
    return true;
  }

  selectAtWorld(wx, wy, primaryClick = false) {
    const g = this.game, world = currentWorld(g);
    if (!Number.isFinite(wx) || !Number.isFinite(wy)) return this.clearSelection();
    const tx = Math.floor(wx / TILE_SIZE), ty = Math.floor(wy / TILE_SIZE);
    let nearest, dist = Infinity;
    const test = (unit, kind) => {
      if (!unit || unit.dead || unit.hp <= 0 || (unit.layer && unit.layer !== layer(g))) return;
      const d = Math.hypot(unit.x - wx, unit.y - wy);
      if (d <= Math.max(16, unit.radius || 0) && d < dist) {
        nearest = { kind, ref: unit, id: unit.id, tx, ty };
        dist = d;
      }
    };
    for (const d of g.disciples || []) if (this.onMap(d)) test(d, isEngine(d) ? 'siegeUnit' : 'disciple');
    for (const unit of g.siegeUnits || []) test(unit, 'siegeUnit');
    if (layer(g) === 'surface') for (const b of g.beasts || []) if (b && !b.away && !b.onExpedition && b.id !== g.player?.mountId) test(b, 'beast');
    const enemies = g.getCurrentEnemies?.() || (Array.isArray(g.enemies) ? g.enemies : g.enemies?.[layer(g)]);
    for (const enemy of enemies || []) test(enemy, 'enemy');
    const tile = worldTile(world, tx, ty);
    if (nearest && !(primaryClick && nearest.kind === 'disciple' && prefersStoveCenter(g, tile, wx, wy))) {
      return this.selectEntity(nearest);
    }
    if (!tile) return this.clearSelection();
    const anchor = getBuildingAnchorTile(world, tile);
    if (anchor?.building) return this.selectEntity({ kind: 'building', ref: anchor.building, tx: anchor.x, ty: anchor.y });
    if (tile.crop) return this.selectEntity({ kind: 'crop', ref: tile.crop, tx, ty });
    // 点击空地/地板不再弹出大检视卡遮挡视线，改由固定区域悬停微条展示地貌信息，并自动收起旧选区
    return this.clearSelection();
  }

  onMap(d) {
    const g = this.game;
    if (!living(d) || d.away || d.onExpedition || (d.layer && d.layer !== layer(g))) return false;
    if (layer(g) === 'siege') return d.siegeDeployed ?? d._siegeDeployed ?? (d.role === 'soldier' || d.drafted || isEngine(d));
    return layer(g) === 'surface' || d.layer === layer(g);
  }

  selectEntity(sel) {
    if (!sel?.ref) return this.clearSelection();
    const { kind } = sel;
    const ref = kind === 'building' ? sel.ref.building || sel.ref : kind === 'crop' ? sel.ref.crop || sel.ref : sel.ref;
    const unit = ['disciple', 'enemy', 'siegeUnit', 'beast'].includes(kind);
    const tx = sel.tx ?? (unit ? Math.floor(ref.x / TILE_SIZE) : sel.ref.x);
    const ty = sel.ty ?? (unit ? Math.floor(ref.y / TILE_SIZE) : sel.ref.y);
    this.selectionLayer = layer(this.game);
    this.state.selectedEntity = { kind, ref, tx, ty, id: sel.id ?? ref.id ?? (tx + ',' + ty) };
    if (kind === 'disciple' || kind === 'siegeUnit') {
      for (const d of this.game.disciples || []) if (d) d.selected = d === ref;
      ref.selected = true;
    }
    if (this.state.architectOpen) this.closeArchitect(true);
    this.update();
    return this.state.selectedEntity;
  }

  clearSelection() {
    const sel = this.state.selectedEntity;
    if (sel?.kind === 'disciple' || sel?.kind === 'siegeUnit') sel.ref.selected = false;
    this.state.selectedEntity = null;
    this.update();
    return null;
  }

  center(sel) {
    const g = this.game;
    if (!sel || !g.camera) return;
    const unit = ['disciple', 'enemy', 'siegeUnit', 'beast'].includes(sel.kind);
    const x = unit ? sel.ref.x : (sel.tx + 0.5) * TILE_SIZE;
    const y = unit ? sel.ref.y : (sel.ty + 0.5) * TILE_SIZE;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (g.controlMode === 'rpg') {
      g.controlMode = 'colony';
      if (g.player) g.player.seatedAtPalace = false;
    }
    Object.assign(g.camera, { x, y });
  }

  draft(d) {
    if (!resident(d)) return;
    setDiscipleDrafted(d, !d.drafted);
    this.update();
  }

  renderPortraits() {
    const g = this.game;
    const list = (g.disciples || []).filter(d => resident(d) && (layer(g) !== 'siege' || this.onMap(d)));
    show(this.bar, list.length > 0);
    const alive = new Set(list);
    for (const [d, card] of this.cards) if (!alive.has(d)) {
      card.el.remove();
      this.cards.delete(d);
    }
    for (const d of list) {
      let card = this.cards.get(d);
      if (!card) {
        const sel = { kind: 'disciple', ref: d };
        const el = button(this.bar, 'ch-colonist-card ch-pawn-card', '', () => this.selectEntity(sel));
        el.dataset.discipleId = d.id ?? '';
        el.addEventListener('dblclick', () => this.center(sel));
        el.addEventListener('contextmenu', e => { e.preventDefault(); this.draft(d); });
        const mood = element(el, 'ch-pawn-mood-bg');
        const portraitBox = element(el, 'ch-pawn-portrait');
        const initDir = d.facingDir || 'south';
        this.portrait(portraitBox, d, 32, initDir);
        const weapon = element(el, 'ch-pawn-weapon');
        const draft = element(el, 'ch-pawn-draft-badge');
        this.icon(draft, 'draft', 12);
        const hp = element(element(el, 'ch-pawn-hp-track'), 'ch-pawn-hp-fill');
        const name = element(el, 'ch-pawn-name');
        card = { el, mood, hp, name, weapon, draft, portraitBox, dir: initDir, appSig: null };
        this.cards.set(d, card);
      }
      const ratio = percent(d.hp / (d.maxHp || 100)), mood = number(d.mood ?? 75);
      const selected = this.state.selectedEntity?.ref === d || !!d.selected;
      const weapon = d.loadout?.rifle || d.weaponId || d.weapon?.id || (d.role === 'soldier' ? 'sword' : '');
      const dir = d.facingDir || 'south';
      const appSig = d.appearance
        ? `${d.appearance.lineageIdx ?? d.appearance.lineage ?? ''}:${d.appearance.hairIdx ?? d.appearance.hairStyle ?? ''}:${d.appearance.outfitIdx ?? d.appearance.robeColor ?? ''}`
        : '';
      const bio = ColonySim.composeColonistBio(d);
      const ageMeta = ColonySim.getAgeStageMeta(d.age);
      const sig = [ratio, mood, d.drafted, weapon, d.name, selected, d.hp, d.maxHp, dir, appSig, bio.lineageName, ageMeta.age].join('|');
      if (sig === card.sig) continue;
      card.sig = sig;
      if (card.dir !== dir || card.appSig !== appSig) {
        card.portraitBox.replaceChildren();
        this.portrait(card.portraitBox, d, 32, dir);
        card.dir = dir;
        card.appSig = appSig;
      }
      card.el.title = clean(`${d.name} · ${bio.lineageName} · ${ageMeta.age}岁 · 心情 ${mood} · 气血 ${number(d.hp)}/${d.maxHp || 100}\n单击检视 · 双击定位 · 右键征召`);
      card.el.classList.toggle('selected', selected);
      card.el.classList.toggle('drafted', !!d.drafted);
      card.el.setAttribute('aria-pressed', String(selected));
      card.mood.style.background = MOOD[mood >= 75 ? 3 : mood >= 40 ? 2 : mood >= 20 ? 1 : 0];
      card.hp.style.width = ratio + '%';
      card.hp.className = 'ch-pawn-hp-fill' + (ratio < 25 ? ' low' : ratio < 60 ? ' warn' : '');
      if (card.weaponId !== weapon) {
        card.weapon.replaceChildren();
        if (weapon) this.icon(card.weapon, weapon === 'army_rifle' ? 'rifle' : weapon, 12);
        card.weaponId = weapon;
      }
      show(card.weapon, !!weapon);
      show(card.draft, !!d.drafted);
      label(card.name, d.name || '门人');
    }
  }

  mountResources() {
    this.resourceHead = button(this.tree, 'ch-res-header', '', () => this.dispatch('TOGGLE_RESOURCES'));
    const title = element(this.resourceHead, 'ch-res-title');
    this.icon(title, 'inventory');
    element(title, '', '物资', 'span');
    this.resourceTotal = element(this.resourceHead, 'ch-res-toggle ch-num');
    const body = element(this.tree, 'ch-res-body');
    this.groups = {};
    for (const [key, name] of Object.entries(GROUPS)) {
      const el = element(body, 'ch-res-group');
      const head = button(el, 'ch-res-group-head', '', () => this.dispatch({ type: 'TOGGLE_RESOURCE_GROUP', group: key }));
      head.style.width = '100%';
      const title = element(head, 'ch-res-group-name', name);
      const total = element(head, 'ch-res-group-total');
      const rows = element(el, 'ch-res-group-items');
      this.groups[key] = { el, head, title, total, rows, items: new Map() };
    }
  }

  renderResources() {
    const g = this.game, expanded = this.state.resourceTreeExpanded;
    const inv = g.inv || {};
    const reserved = { ...(g.reservedItems || g.reservedStock || g.reserved || {}) };
    for (const line of g.farmEconomy?.shippingBin || []) reserved[line.itemId] = number(reserved[line.itemId]) + number(line.quantity);
    const ids = new Set([...Object.keys(inv), ...Object.keys(reserved)]);
    const groups = { materials: [], food: [], ore: [], wargear: [] };
    let total = 0;
    for (const id of ids) {
      const qty = number(inv[id]), held = number(reserved[id]);
      if (ITEMS[id]?.cat === 'currency' || !qty && !held) continue;
      total += qty;
      if (expanded) groups[groupOf(id)].push([id, qty, held]);
    }
    const visible = !((g.day ?? 1) === 1 && !g.tutorialDone && (g.tutorialStep ?? 0) === 0 && total < 5);
    show(this.tree, visible);
    if (!visible) return;
    if (this.changed('resources', total + '/' + expanded)) {
      this.tree.classList.toggle('collapsed', !expanded);
      this.resourceHead.setAttribute('aria-expanded', String(expanded));
      label(this.resourceTotal, total + ' 件  ' + (expanded ? '收起' : '展开'));
    }
    if (!expanded) return;
    for (const [key, rows] of Object.entries(groups)) {
      const group = this.groups[key], open = this.state.resourceGroupOpen[key];
      if (!this.changed(key, open + JSON.stringify(rows))) continue;
      group.head.setAttribute('aria-expanded', String(open));
      group.el.classList.toggle('collapsed', !open);
      label(group.total, rows.reduce((sum, row) => sum + row[1], 0) + (open ? '  −' : '  +'));
      if (!open) continue;
      const present = new Set();
      for (const [id, qty, held] of rows) {
        present.add(id);
        let view = group.items.get(id);
        if (!view) {
          const el = element(group.rows, 'ch-res-row');
          const name = element(el, 'ch-res-item-label');
          this.sprite(name, id, 14);
          element(name, '', itemName(id), 'span');
          const counts = element(el, 'ch-num');
          view = { el, qty: element(counts, 'ch-res-qty', '', 'span'), held: element(counts, 'ch-res-resv', '', 'span') };
          group.items.set(id, view);
        }
        label(view.qty, qty);
        label(view.held, '预留 ' + held);
      }
      for (const [id, row] of group.items) if (!present.has(id)) {
        row.el.remove();
        group.items.delete(id);
      }
    }
  }

  mountInspector(sel) {
    const g = this.game, b = sel.ref, kind = sel.kind;
    this.inspected = sel;
    this.inspector.replaceChildren();
    const head = element(this.inspector, 'ch-insp-head');
    const left = element(head, 'ch-insp-head-left');
    const icon = element(left, 'ch-insp-icon');
    const initDir = kind === 'disciple' ? (b.facingDir || 'south') : null;
    if (kind === 'disciple') this.portrait(icon, b, 28, initDir);
    else if (kind === 'beast') this.unitSprite(icon, speciesOf(b), 28);
    else this.sprite(icon, kind === 'crop' ? CROPS[b.id]?.yieldItem : b.id || kind, 28);
    const titles = element(left, 'ch-insp-title-wrap');
    const right = element(head, 'ch-insp-head-right');
    const title = element(titles, 'ch-insp-title'), sub = element(titles, 'ch-insp-sub');
    const status = element(right, 'ch-status-pill');
    const close = button(right, 'ch-close-btn', '', () => this.clearSelection());
    close.setAttribute('aria-label', '关闭检视');
    this.icon(close, 'close');
    const body = element(this.inspector, 'ch-insp-body');
    body.style.cssText = 'gap:0;padding:6px 12px';
    const foot = element(this.inspector, 'ch-insp-actions');
    const ui = this.inspectorUI = { title, sub, status, body, icon, portraitDir: initDir, bars: {}, rows: {} };
    const action = (text, fn, cls = '') => {
      const btn = button(foot, 'ch-btn sm ' + cls, text, fn);
      return btn;
    };
    const locate = () => this.center(sel);
    const order = (type, target, ids) => {
      const payload = { kind: type, target: { layer: layer(g), ...target }, unitIds: ids, battleId: g.siegeBattleId };
      const result = this.options.issueOrder ? this.options.issueOrder(g, payload) : issueOrder(g, payload);
      if (!result?.ok) g.toast?.('当前没有可执行此军令的部队。', 'warn');
      this.update();
    };
    if (kind === 'disciple') {
      const grid = element(body, 'ch-need-grid');
      for (const [key, name] of Object.entries({ hp: '气血', mood: '心情', ...NEEDS })) {
        const item = element(grid, 'ch-need-item');
        const meta = element(item, 'ch-need-meta');
        element(meta, '', name, 'span');
        const text = element(meta, 'ch-num', '', 'span');
        const fill = element(element(item, 'ch-need-bar'), 'ch-need-fill ' + key);
        ui.bars[key] = { text, fill };
      }
      ui.draft = action('征召', () => this.draft(b), 'draft-toggle-btn');
      ui.draft.dataset.discipleId = b.id ?? '';
      if (b.strangeMood) {
        ui.strangeMoodBtn = action('交付锻造绝品', () => {
          const res = DwarfFortress.fulfillStrangeMood(g, b);
          if (res?.ok) {
            g.audio?.play?.('gong');
            g.syncBackpack?.();
            g.ui?.updateHud?.();
          } else {
            g.toast?.(res?.reason === 'insufficient_stock' ? '所需奇思材料不足，请先备齐材料' : '当前无法交付奇思材料', 'warn');
          }
          this.refreshInspector();
        }, 'primary');
      }
      action('装备军械', () => this.equip(b));
      action('定位', locate);
      action('详情', () => {
        if (typeof g.ui?.openDiscipleDetails === 'function') g.ui.openDiscipleDetails(b);
        else g.ui?.openModal?.('colony', 'disciples');
      });
    } else if (kind === 'building' && !b.hostile && layer(g) !== 'siege') {
      if (b.id === 'drill') {
        ui.survey = action('勘脉', () => {
          const plan = surveyDryDrill(g, sel.tx, sel.ty);
          if (!plan.ok) { g.toast?.(plan.reason, 'warn'); return; }
          if (plan.drill !== b) return;
          ui.plan?.remove();
          const box = ui.plan = element(body, 'ch-drill-plan');
          element(box, '', itemName(plan.ore) + '（' + plan.tile.x + '，' + plan.tile.y + '）→ ' + plan.dest
            + ' · 续带 ' + plan.belts.length + ' 段');
          const cost = Object.entries(plan.cost).map(([k, n]) => itemName(k) + '×' + n).join('、');
          element(box, '', cost ? '耗 ' + cost : '直连旧线 · 免添料');
          button(box, 'ch-btn sm', '迁机接线', () => {
            if (isCoopGuest(g)) {
              NetAuthority.dispatchCommand(g, 'factory:move_drill', {
                tx: plan.source?.x ?? sel.tx,
                ty: plan.source?.y ?? sel.ty,
                signature: plan.signature,
              }, {
                onAck: (moved) => {
                  if (!moved?.ok) {
                    box.remove();
                    g.toast?.(moved?.reason || '迁机失败', 'warn');
                    return;
                  }
                  box.remove();
                  g.syncBackpack?.();
                  g.toast?.('迁机完毕 · 请查看供电与首批出矿', 'good');
                  this.refreshInspector();
                },
              });
              return;
            }
            const moved = moveDryDrill(g, plan);
            if (!moved.ok) {
              box.remove();
              g.toast?.(moved.reason, 'warn');
              return;
            }
            this.selectEntity({ kind: 'building', ref: moved.tile });
            g.syncBackpack?.();
            g.toast?.('迁机完毕 · 请查看供电与首批出矿', 'good');
          });
        });
      }
      if (b.id === 'assembler') {
        action('切换配方', () => this.editMachine(sel, () => cycleMachineRecipe(b, 1)));
      }
      if (['assembler', 'furnace', 'resonance_furnace'].includes(b.id)) {
        ui.feed = action('供料模式', () => this.editMachine(sel, () => {
          const modes = Object.keys(FEED_LABELS);
          setMachineFeedMode(b, modes[(modes.indexOf(b.production?.feedMode || 'hybrid') + 1) % modes.length]);
        }));
      }
      if (isArtisanBuilding(b.id)) {
        if (!ARTISAN_MACHINE_RULES[b.id]?.passive) {
          ui.artisanLoad = action('投入原料', () => this.loadPastoralMachine(sel), 'primary');
          ui.artisanLoad.dataset.artisanAction = 'load';
        }
        ui.artisanCollect = action('收取成品', () => this.collectPastoralMachine(sel), 'primary');
        ui.artisanCollect.dataset.artisanAction = 'collect';
      }
      if (ResearchSystem.isResearchBenchId(b.id)) {
        ui.researchSelfBtn = action('亲自潜心研习', () => {
          const res = ResearchSystem.startPlayerResearchAtBench(g, sel.tx, sel.ty);
          if (res?.ok) {
            g.ui?.updateHud?.();
          }
          this.refreshInspector();
        }, 'primary');
        action('切换星轨课题', () => {
          g.ui?.openModal?.('tech', 'tree');
        });
      }
      if (b.id === 'butcher_table') {
        ui.butcherBtn = action('屠宰分解', () => {
          const onRes = (res) => {
            if (res?.ok) {
              g.audio?.play?.('craft');
              g.syncBackpack?.();
              g.ui?.renderHotbar?.();
              g.ui?.updateHud?.();
            } else {
              g.toast?.(res?.reason === 'no_carcass' ? '背包暂无猎物尸体，请先狩猎或屠宰牲畜' : '当前无法分解尸体', 'warn');
            }
            this.refreshInspector();
          };
          if (isCoopGuest(g)) {
            const rpcRes = NetAuthority.dispatchCommand(g, 'ranching:butcher', { x: sel.tx * TILE_SIZE, y: sel.ty * TILE_SIZE }, { onAck: onRes });
            if (!rpcRes?.ok) onRes(rpcRes);
            return;
          }
          onRes(Ranching.butcherCarcass(g));
        }, 'primary');
        ui.butcherBtn.dataset.fortressAction = 'butcher';
      }
      if (b.id === 'mech_lever') {
        ui.leverPull = action('拉动机关', () => {
          const onRes = (res) => {
            if (res?.ok) {
              g.audio?.play?.('click');
              g.ui?.updateHud?.();
            } else {
              g.toast?.(res?.reason === 'unlinked_lever' ? '尚未绑定目标，请先点击「绑定附近吊桥」' : '无法拉动拉杆', 'warn');
            }
            this.refreshInspector();
          };
          if (isCoopGuest(g)) {
            const rpcRes = NetAuthority.dispatchCommand(g, 'fortress:pull_lever', { tx: sel.tx, ty: sel.ty, layer: layer(g) }, { onAck: onRes });
            if (!rpcRes?.ok) onRes(rpcRes);
            return;
          }
          onRes(DwarfFortress.pullLever(g, currentWorld(g), sel.tx, sel.ty));
        }, 'primary');
        ui.leverLink = action('绑定附近吊桥', () => {
          const w = currentWorld(g);
          let best = null, bestD = 999;
          for (let dy = -14; dy <= 14; dy++) {
            for (let dx = -14; dx <= 14; dx++) {
              const t = worldTile(w, sel.tx + dx, sel.ty + dy);
              const tb = t?.building;
              if (!tb || tb.blueprint || tb.hostile) continue;
              if (tb.id !== 'drawbridge' && tb.id !== 'auto_door') continue;
              const dd = Math.hypot(dx, dy);
              if (dd < bestD) { bestD = dd; best = { tx: sel.tx + dx, ty: sel.ty + dy }; }
            }
          }
          if (!best) {
            g.toast?.('14 格内未发现已竣工的升降吊桥或自动门', 'warn');
            return;
          }
          const onRes = (res) => {
            if (res?.ok) {
              g.audio?.play?.('build');
              g.toast?.(`机械拉杆已连动至 (${best.tx}, ${best.ty})`, 'good');
            } else {
              g.toast?.(res?.reason === 'insufficient_stock' ? '绑定拉杆需要 1 枚【机械连杆】' : '拉杆连动失败', 'warn');
            }
            this.refreshInspector();
          };
          if (isCoopGuest(g)) {
            const rpcRes = NetAuthority.dispatchCommand(g, 'fortress:link_lever', {
              leverTx: sel.tx, leverTy: sel.ty, targetTx: best.tx, targetTy: best.ty, layer: layer(g),
            }, { onAck: onRes });
            if (!rpcRes?.ok) onRes(rpcRes);
            return;
          }
          onRes(DwarfFortress.linkLeverToTarget(g, sel.tx, sel.ty, best.tx, best.ty, layer(g)));
        });
      }
      if (b.id === 'spiral_stair') {
        action('下潜一层', () => {
          const curZ = layer(g) === 'surface' ? 0 : (layer(g) === 'cavern' ? -1 : (layer(g) === 'cavern_z2' ? -2 : -3));
          const res = DwarfFortress.requestDepthTravel(g, Math.max(-3, curZ - 1));
          if (!res?.ok) g.toast?.('已达最深地层或需楼梯通道', 'warn');
          else g.audio?.play?.('click');
          this.update();
        }, 'primary');
        action('上行一层', () => {
          const curZ = layer(g) === 'surface' ? 0 : (layer(g) === 'cavern' ? -1 : (layer(g) === 'cavern_z2' ? -2 : -3));
          const res = DwarfFortress.requestDepthTravel(g, Math.min(0, curZ + 1));
          if (res?.ok) g.audio?.play?.('click');
          this.update();
        });
      }
      if (b.id === 'magma_smelter' || b.id === 'magma_forge') {
        const quickRecipes = b.id === 'magma_smelter'
          ? [['炼精金锭', 'smelt_adamantine_bar'], ['炼精铁', 'smelt_iron']]
          : [['铸机械连杆', 'craft_mechanism_gear'], ['炼精金锭', 'smelt_adamantine_bar']];
        for (const [btnLbl, rid] of quickRecipes) {
          action(btnLbl, () => {
            const onRes = (res) => {
              if (res?.ok) {
                g.audio?.play?.('craft');
                g.toast?.(`已排入免燃料地热队列：${btnLbl}${isCoopGuest(g) ? '，原料和产物使用共享金库' : ''}`, 'good');
              } else {
                g.toast?.(res?.reason === 'no_magma' ? '请将地热炉建造在岩浆池相邻格方可免燃料运转' : '原料库存不足', 'warn');
              }
              this.refreshInspector();
            };
            if (isCoopGuest(g)) {
              const rpcRes = NetAuthority.dispatchCommand(g, 'fortress:craft_magma', {
                tx: sel.tx, ty: sel.ty, layer: layer(g), recipeId: rid, quantity: 1,
              }, { onAck: onRes });
              if (!rpcRes?.ok) onRes(rpcRes);
              return;
            }
            onRes(DwarfFortress.craftAtMagmaStation(g, currentWorld(g), sel.tx, sel.ty, rid, 1));
          }, 'primary');
        }
      }
      const regInspMount = CoreRegistry.getRegisteredBuildingInspectorInfo(g, b, sel);
      if (Array.isArray(regInspMount?.actions)) {
        for (const act of regInspMount.actions) {
          if (!act || typeof act.label !== 'string' || typeof act.onClick !== 'function') continue;
          const btn = action(act.label, () => {
            act.onClick(g, b, sel);
            this.refreshInspector();
          }, act.tone || '');
          if (act.id) btn.dataset.registryAction = act.id;
          if (act.title) btn.title = act.title;
        }
      }
      if (isIndustrial(BUILDINGS[b.id] || b)) {
        action('旋转', () => this.editMachine(sel, () => { b.dir = ((b.dir ?? 1) + 1) % 4; }));
        ui.overlay = action('物流视图 F3', () => this.toggleLogisticsOverlay());
      } else action('定位', locate);
      action('拆除', () => this.demolish(sel), 'danger');
    } else if (kind === 'beast') {
      ui.beastTamed = !!b.tamed;
      if (!b.tamed) {
        ui.hunt = action('标记狩猎', () => this.toggleHunt(b), 'primary');
        ui.hunt.dataset.ranchAction = 'hunt';
        ui.tame = action('安抚驯服', () => this.tameBeast(b));
        ui.tame.dataset.ranchAction = 'tame';
      } else if (BEAST_SPECIES[speciesOf(b)]?.penAnimal) {
        ui.slaughter = action('屠宰', () => this.slaughter(b), 'danger');
        ui.slaughter.dataset.ranchAction = 'slaughter';
      }
      action('定位', locate);
    } else {
      action('定位', locate);
      if (kind === 'enemy') action('集火', () => order('focus', { enemyId: b.id, enemy: b }));
      if (kind === 'building' && b.hostile) action('破门', () => order('attackBuilding', { tx: sel.tx, ty: sel.ty }));
      if (kind === 'siegeUnit') {
        if (b.unitClass === 'siege_cannon') action('装填', () => this.equip(b));
        if (layer(g) === 'siege') action('破门', () => order('breach', {}, [b.id]));
        action('撤退', () => order('retreat', {}, [b.id]));
      }
      if ((kind === 'tile' || kind === 'crop') && layer(g) === 'surface' && unlocked(g, 'build')) {
        if (kind === 'tile') action('营造', () => this.openArchitect('basic'));
        action(kind === 'crop' ? '规划种植区' : '划区', () => {
          if (kind === 'crop') g.activeZoneCropId = b.id;
          this.openArchitect('zones');
          if (kind === 'crop') this.chooseZone('growing');
        });
      }
      if (kind === 'tile' && ['cavern', 'cavern_z2', 'cavern_z3'].includes(layer(g)) && !(b.engraving || b.engraved)) {
        action('雕刻历史浮雕', () => {
          const onRes = (res) => {
            if (res?.ok) {
              g.audio?.play?.('craft');
              g.toast?.('已在石面上刻下宗门浮雕，大厅美观度提升！', 'good');
            } else {
              g.toast?.('该格已雕刻或无法雕刻', 'warn');
            }
            this.refreshInspector();
          };
          if (isCoopGuest(g)) {
            const rpcRes = NetAuthority.dispatchCommand(g, 'fortress:engrave_tile', { tx: sel.tx, ty: sel.ty, layer: layer(g) }, { onAck: onRes });
            if (!rpcRes?.ok) onRes(rpcRes);
            return;
          }
          onRes(DwarfFortress.engraveTile(g, currentWorld(g), sel.tx, sel.ty));
        }, 'primary');
      }
    }
    delete this.lastSig.inspector;
  }

  editMachine(sel, change) {
    const g = this.game, world = currentWorld(g);
    const tile = worldTile(world, sel.tx, sel.ty);
    if (tile?.building !== sel.ref || sel.ref.hostile || layer(g) !== 'surface') return;
    change();
    markTileDirty(world, tile);
    g.notifyTileMutation?.(sel.tx, sel.ty, tile, { layer: layer(g) });
    this.update();
  }

  demolish(sel) {
    const g = this.game, world = currentWorld(g), tile = worldTile(world, sel.tx, sel.ty);
    if (tile?.building !== sel.ref || sel.ref.hostile || layer(g) === 'siege') return;
    if (!g._placeBuildingAtHover || !world.tiles) {
      g.clearBuildSelection?.();
      g.buildSelection = '__demolish__';
      this.clearSelection();
      return;
    }
    const previous = g.hoverTile, selection = g.buildSelection;
    try {
      g.hoverTile = { tx: sel.tx, ty: sel.ty };
      g.buildSelection = '__demolish__';
      salvageFactoryBuilding(g, tile, world);
      g._placeBuildingAtHover();
    } finally {
      g.hoverTile = previous;
      g.buildSelection = selection;
    }
    if (!tile.building) this.clearSelection();
  }

  equip(d) {
    const g = this.game;
    if (!hasOperationalArmory(g).hasArmory) return g.toast?.('请先建造军械库。', 'warn');
    const rifle = d.loadout?.rifle || g.inv?.army_rifle > 0;
    const spec = isEngine(d) ? { ammo: 16 } : { armor: true, rifle: !!rifle, ammo: rifle ? 24 : 0 };
    const result = (this.options.issueLoadout || issueLoadout)(g, d, spec, { partial: true });
    if (!result?.ok) g.toast?.('军械库暂缺可领用的装备或弹药。', 'warn');
    this.update();
  }

  pickArtisanInput(buildingId) {
    const g = this.game;
    if (!g || !isArtisanBuilding(buildingId) || ARTISAN_MACHINE_RULES[buildingId]?.passive) return null;
    const inv = g.inv || {};
    const valid = id => typeof id === 'string' && number(inv[id]) >= 1 && !!resolveArtisanRecipe(buildingId, id);
    const bp = Array.isArray(g.backpackSlots) ? g.backpackSlots : [];
    const held = bp[g.activeHotbar ?? 0];
    if (held?.type === 'item' && valid(held.id)) return held.id;
    for (const slot of bp) {
      if (slot?.type === 'item' && valid(slot.id)) return slot.id;
    }
    for (const [id, qty] of Object.entries(inv)) {
      if (number(qty) >= 1 && valid(id)) return id;
    }
    return null;
  }

  hasFlowerNearBeeHouse(world, tx, ty, rules) {
    const r = rules?.flowerRadius || 5;
    const flowers = rules?.flowerCropIds || [];
    if (!world || !flowers.length) return false;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const crop = worldTile(world, tx + dx, ty + dy)?.crop;
        if (crop && !crop.withered && flowers.includes(crop.id)) return true;
      }
    }
    return false;
  }

  loadPastoralMachine(sel) {
    const g = this.game, b = sel?.ref;
    if (!b || !isArtisanBuilding(b.id) || layer(g) !== 'surface') return false;
    const st = getArtisanMachineStatus(g, sel.tx, sel.ty);
    if (!st) {
      g.toast?.('该工坊设施尚未竣工。', 'warn');
      return false;
    }
    if (st.state !== 'idle') {
      g.toast?.('当前状态【' + st.label + '】，暂不可投入原料。', 'warn');
      return false;
    }
    const inputId = this.pickArtisanInput(b.id);
    if (!inputId) {
      g.toast?.('背包暂无适用原料（支持：' + (st.acceptedHint || '对应农牧物产') + '）', 'warn');
      return false;
    }
    const handleLoadRes = (res) => {
      if (res?.ok) {
        g.audio?.play?.('build');
        g.toast?.('已投入【' + itemName(inputId) + '】，约 ' + Math.max(1, Math.ceil(res.duration)) + ' 秒后产出【' + itemName(res.outputId) + '】×' + res.outputCount, 'good');
        g.ui?.renderHotbar?.();
        g.ui?.updateHud?.();
      } else {
        const msg = res?.reason === 'host_only' ? '联机客机暂不可操作田园工坊。'
          : res?.reason === 'machine_busy' ? '工坊正在加工中，请稍候。'
          : res?.reason === 'insufficient_stock' ? '原料库存不足。'
          : '当前无法投入该原料。';
        g.toast?.(msg, 'warn');
      }
      delete this.lastSig.inspector;
      this.update();
      return !!res?.ok;
    };
    if (isCoopGuest(g)) {
      const rpcRes = NetAuthority.dispatchCommand(g, 'artisan:load', { tx: sel.tx, ty: sel.ty, inputItemId: inputId }, { onAck: handleLoadRes });
      if (!rpcRes?.ok) return handleLoadRes(rpcRes);
      return true;
    }
    return handleLoadRes(loadArtisanMachine(g, sel.tx, sel.ty, inputId));
  }

  collectPastoralMachine(sel) {
    const g = this.game, b = sel?.ref;
    if (!b || !isArtisanBuilding(b.id) || layer(g) !== 'surface') return false;
    const handleCollectRes = (res) => {
      if (res?.ok) {
        const stats = g.stats ?? (g.stats = {});
        const disc = stats.pastoralDiscovered ?? (stats.pastoralDiscovered = {});
        disc[res.itemId] = true;
        const qTag = QUALITY_CN[res.quality] ? '（' + QUALITY_CN[res.quality] + '）' : '';
        g.audio?.play?.('harvest');
        g.toast?.('收取成品【' + itemName(res.itemId) + '】' + qTag + '×' + res.count + '！', 'good');
        g.ui?.renderHotbar?.();
        g.ui?.updateHud?.();
      } else {
        const msg = res?.reason === 'host_only' ? '联机客机暂不可收取工坊成品。'
          : res?.reason === 'not_ready' ? '成品尚未加工完成。'
          : '当前暂无可收取的成品。';
        g.toast?.(msg, 'warn');
      }
      delete this.lastSig.inspector;
      this.update();
      return !!res?.ok;
    };
    if (isCoopGuest(g)) {
      const rpcRes = NetAuthority.dispatchCommand(g, 'artisan:collect', { tx: sel.tx, ty: sel.ty }, { onAck: handleCollectRes });
      if (!rpcRes?.ok) return handleCollectRes(rpcRes);
      return true;
    }
    return handleCollectRes(collectArtisanMachine(g, sel.tx, sel.ty));
  }

  row(name, value, progress) {
    const ui = this.inspectorUI;
    let row = ui.rows[name];
    if (!row) {
      const el = element(ui.body, 'ch-insp-row');
      el.style.cssText = 'min-height:18px;padding:1px 5px;flex-shrink:0';
      element(el, 'ch-insp-label', name);
      const fill = progress == null ? null : element(element(el, 'ch-prog-track'), 'ch-prog-fill');
      row = ui.rows[name] = { fill, text: element(el, 'ch-insp-val') };
    }
    label(row.text, value);
    if (row.fill) row.fill.style.width = percent(progress) + '%';
  }

  previewRow(name, itemId, value) {
    const ui = this.inspectorUI;
    let row = ui.rows[name];
    if (!row) {
      const el = element(ui.body, 'ch-insp-row');
      el.style.cssText = 'min-height:18px;padding:1px 5px;flex-shrink:0';
      element(el, 'ch-insp-label', name);
      const val = element(el, 'ch-insp-val');
      val.style.cssText = 'display:inline-flex;align-items:center;justify-content:flex-end;gap:4px';
      const ico = element(val, '', null, 'span');
      ico.style.cssText = 'display:inline-flex;align-items:center;flex-shrink:0';
      const text = element(val, '', '', 'span');
      row = ui.rows[name] = { ico, text, itemId: null };
    }
    if (row.itemId !== (itemId || null)) {
      row.itemId = itemId || null;
      row.ico.replaceChildren();
      if (itemId) this.sprite(row.ico, itemId, 14);
    }
    label(row.text, value);
  }

  renderInspector() {
    const g = this.game, sel = this.state.selectedEntity;
    show(this.inspector, !!sel && !this.state.architectOpen);
    if (!sel || this.state.architectOpen) return;
    const { kind, ref: d, tx, ty } = sel;
    const world = currentWorld(g), tile = worldTile(world, tx, ty);
    const stale = layer(g) !== this.selectionLayer ||
      (kind === 'building' && tile && tile.building !== d) || (kind === 'crop' && tile && tile.crop !== d) ||
      (kind === 'tile' && tile && tile !== d) || (kind === 'disciple' && (!resident(d) || !g.disciples?.includes(d))) ||
      (kind === 'beast' && !(g.beasts || []).includes(d)) ||
      d.dead || d.hp <= 0;
    if (stale) {
      this.state.selectedEntity = null;
      show(this.inspector, false);
      return;
    }
    if (this.inspected !== sel) this.mountInspector(sel);
    const ui = this.inspectorUI;
    const header = (name, sub, text, state = 'ok') => {
      label(ui.title, name);
      label(ui.sub, sub);
      label(ui.status, text);
      ui.status.className = 'ch-status-pill ' + state.replaceAll('_', '-');
    };
    const hp = number(d.hp) + '/' + number(d.maxHp || BUILDINGS[d.id]?.hp || 100);
    const location = '地块 ' + tx + ', ' + ty;
    if (kind === 'disciple') {
      ColonySim.ensureDiscipleProfile(d);
      const mood = number(d.mood ?? 75);
      const values = { hp: number(d.hp), mood, hunger: number(d.needs?.hunger ?? d.hunger ?? 88),
        rest: number(d.needs?.rest ?? 88), recreation: number(d.needs?.recreation ?? 82), comfort: number(d.needs?.comfort ?? 70) };
      const gear = [d.loadout?.armor, d.loadout?.rifle].filter(Boolean).map(itemName).join(' · ') || '未装备';
      const task = d.mentalBreak ? `精神崩溃：${d.mentalBreak.name}` : (d.currentTask?.name || d.activeZoneTask?.name || d.state || (d.drafted ? '征召待命' : '待命'));
      const dir = d.facingDir || 'south';
      const bio = ColonySim.composeColonistBio(d);
      const ageMeta = ColonySim.getAgeStageMeta(d.age);
      const subtitle = `${bio.lineageName} · ${ageMeta.age}岁 ${bio.stageName} · ${task}`;
      const storyTxt = `${bio.childhoodName} → ${bio.adulthoodName}`;
      const thoughtInfo = ColonySim.computeColonistThoughts(g, d);
      const topSkills = ColonySim.SKILL_DEFS
        .map(sk => ({ name: sk.name, val: d.skills?.[sk.id] || 0, p: d.passions?.[sk.id] || 0 }))
        .sort((a, b) => (b.val + b.p * 3) - (a.val + a.p * 3))
        .slice(0, 3)
        .map(s => `${s.name}${s.val}${s.p === 2 ? '◆◆' : (s.p === 1 ? '◆' : '')}`)
        .join(' · ');
      const traitsTxt = (d.traits || []).map(tid => ColonySim.getTraitDisplayName(tid)).join(' · ') || '无特殊性格';
      const thoughtsTxt = (thoughtInfo.thoughts || []).slice(0, 3).map(t => `${t.label}${t.delta > 0 ? '+' : ''}${t.delta}`).join(' · ') || '心境平稳';
      const schedMode = ColonySim.SCHEDULE_MODES[d._scheduleMode || 'anything']?.name || '自由';
      if (!this.changed('inspector', [d.name, subtitle, storyTxt, dir, gear, d.drafted, hp, topSkills, traitsTxt, thoughtsTxt, schedMode, ...Object.values(values)].join('|'))) return;
      if (ui.icon && ui.portraitDir !== dir) {
        ui.icon.replaceChildren();
        this.portrait(ui.icon, d, 28, dir);
        ui.portraitDir = dir;
      }
      header(d.name || '门人', subtitle, d.mentalBreak ? d.mentalBreak.name : (d.drafted ? '已征召' : `心情 ${mood} · ${schedMode}`),
        d.mentalBreak ? 'critical' : (d.drafted ? 'drafted' : mood < 25 ? 'critical' : mood < 45 ? 'warn' : 'ok'));
      for (const [key, value] of Object.entries(values)) {
        const bar = ui.bars[key];
        label(bar.text, key === 'hp' ? hp : value);
        bar.fill.style.width = percent(value / (key === 'hp' ? d.maxHp || 100 : 100)) + '%';
      }
      this.row('生平', storyTxt);
      this.row('专长 / 特性', `${topSkills}  [${traitsTxt}]`);
      this.row('心情细目', thoughtsTxt);
      this.row('军械', gear);
      if (d.strangeMood) {
        const demands = (d.strangeMood.demands || []).map(it => `${itemName(it.itemId)} ${number(g.inv?.[it.itemId])}/${it.count ?? it.qty ?? 1}`).join(' · ');
        this.row('奇思异境', demands || '灵感涌现中');
      }
      label(ui.draft, d.drafted ? '解召' : '征召');
      ui.draft.classList.toggle('drafted', !!d.drafted);
    } else if (kind === 'building') {
      const def = BUILDINGS[d.id] || d;
      const name = def.name || (d.id === 'warehouse_grand' ? '宗门巨仓' : d.id);
      if (d.id === 'pen_marker' && !d.hostile) {
        // v3.8.0 宗门畜牧牌：围栏闭合 / 草料供需 / 放养 / 允许物种
        const info = d.blueprint ? null : this.penInfo(tx, ty);
        const allowed = Array.isArray(info?.allowedSpecies) ? info.allowedSpecies
          : (Array.isArray(d.allowedSpecies) ? d.allowedSpecies : penAnimalIds());
        const area = Math.max(0, Math.floor(Number(info?.tileCount ?? info?.area ?? info?.tiles?.length) || 0));
        const demand = Number(info?.nutritionDemand) || 0, supply = Number(info?.nutritionSupply) || 0;
        const occ = Array.isArray(info?.occupants) ? info.occupants.length : number(info?.occupants);
        const troughs = Array.isArray(info?.troughs) ? info.troughs.length : (Array.isArray(info?.troughCoords) ? info.troughCoords.length : 0);
        if (!this.changed('inspector', [hp, d.blueprint, d.buildProgress, !!info?.enclosed, area, info?.grassTiles, fmt(demand), fmt(supply), occ, troughs, allowed.join(',')].join('|'))) return;
        const short = info?.enclosed && demand > supply + 0.001;
        header(name, location + ' · 耐久 ' + hp, d.blueprint ? '施工中' : info?.enclosed ? (short ? '草料不足' : '闭合围栏') : '围栏未闭合',
          d.blueprint ? 'idle' : info?.enclosed ? (short ? 'warn' : 'ok') : 'warn');
        this.row('围栏', d.blueprint ? '竣工后自动识别' : info?.enclosed ? ('闭合 · ' + area + ' 格（青草 ' + number(info?.grassTiles) + '）') : '未闭合 · 请用木制牧栏围合');
        this.row('草料 需求 / 供给', fmt(demand) + ' / ' + fmt(supply), demand > 0 ? Math.min(1, supply / demand) : (supply > 0 ? 1 : 0));
        this.row('放养', occ + ' 头' + (troughs ? ' · 草料槽 ' + troughs : ''));
        if (!ui.penChips) {
          const box = element(ui.body, 'ch-pen-species');
          element(box, 'ch-pen-species-label', '允许放养');
          const chips = element(box, 'ch-pen-chips');
          ui.penChips = {};
          for (const sid of penAnimalIds()) {
            const chip = button(chips, 'ch-chip', BEAST_SPECIES[sid]?.name || sid, () => this.togglePenSpecies(tx, ty, sid));
            chip.dataset.penSpecies = sid;
            ui.penChips[sid] = chip;
          }
        }
        for (const [sid, chip] of Object.entries(ui.penChips)) {
          const on = allowed.includes(sid);
          chip.classList.toggle('active', on);
          chip.setAttribute('aria-pressed', String(on));
          chip.disabled = !!d.blueprint || !info;
        }
        return;
      }
      if (isArtisanBuilding(d.id) && !d.hostile) {
        const st = getArtisanMachineStatus(g, tx, ty);
        const rules = ARTISAN_MACHINE_RULES[d.id] || {};
        const candidateId = (!d.blueprint && st?.state === 'idle' && !rules.passive) ? this.pickArtisanInput(d.id) : null;
        const candRecipe = candidateId ? resolveArtisanRecipe(d.id, candidateId) : null;
        const beeFlower = d.id === 'bee_house' && !d.blueprint ? this.hasFlowerNearBeeHouse(world, tx, ty, rules) : false;
        const sigParts = [
          hp, d.blueprint, d.buildProgress, st?.state, st?.label, st?.inputName, st?.outputName,
          percent(st?.progress), Math.ceil(st?.remainingSec || 0),
          d.artisan?.outputId, d.artisan?.outputCount, d.artisan?.quality,
          candidateId, number(g.inv?.[candidateId]), g.activeHotbar, beeFlower,
          g.seasonIdx, g.weather?.id || g.weather,
        ];
        if (!this.changed('inspector', sigParts.join('|'))) return;
        const pillState = d.blueprint ? 'idle'
          : st?.state === 'ready' ? 'ok'
          : st?.state === 'working' ? 'running'
          : st?.state === 'dormant' ? 'warn' : 'idle';
        header(name, location + ' · 耐久 ' + hp, d.blueprint ? '施工中' : (st?.label || '待命'), pillState);
        if (ui._artisanBlueprintMode !== !!d.blueprint) {
          ui._artisanBlueprintMode = !!d.blueprint;
          ui.body.replaceChildren();
          ui.rows = {};
        }
        if (d.blueprint || !st) {
          this.row('施工状态', d.blueprint ? '施工中 ' + percent(d.buildProgress) + '%' : '待竣工', d.blueprint ? (d.buildProgress || 0) : 0);
          this.row('用途', def.desc || '田园工坊设施');
        } else {
          const progText = st.state === 'ready'
            ? '已完成 100% · 可收取'
            : st.state === 'working'
              ? percent(st.progress) + '% · 余 ' + Math.max(1, Math.ceil(st.remainingSec)) + '秒'
              : st.state === 'dormant'
                ? (d.id === 'bee_house' ? '冬季休眠（春夏秋采蜜）' : '等待灵雨/雷暴蓄电')
                : (candidateId ? '待投料 · 可投 ' + itemName(candidateId) : '待投料 · 背包暂无适用料');
          this.row('加工进度', progText, st.progress);
          let previewId = null;
          let previewText = '投入适用原料后显示成品';
          if (d.artisan?.outputId) {
            previewId = d.artisan.outputId;
            const qTag = QUALITY_CN[d.artisan.quality] ? '（' + QUALITY_CN[d.artisan.quality] + '）' : '';
            previewText = (st.inputName ? st.inputName + ' → ' : '') + (st.outputName || itemName(previewId)) + qTag + ' ×' + (d.artisan.outputCount || 1);
          } else if (rules.passive) {
            previewId = d.id === 'bee_house' ? (beeFlower ? rules.flowerOut : rules.defaultOut) : rules.out;
            previewText = itemName(previewId) + ' ×' + (rules.qty || 1) + (d.id === 'bee_house' && beeFlower ? '（灵花升级）' : '');
          } else if (candRecipe) {
            previewId = candRecipe.outputId;
            previewText = '预计 ' + itemName(candidateId) + ' → ' + itemName(previewId) + ' ×' + candRecipe.outputCount + '（' + Math.ceil(candRecipe.duration) + '秒）';
          }
          this.previewRow('成品预览', previewId, previewText);
          this.row(rules.passive ? '运行条件' : '适用原料', st.acceptedHint || def.desc || '投入农牧物产');
          if (def.powerGen) this.row('电网输出', '稳定发电 +' + def.powerGen + ' kW');
        }
        if (ui.artisanLoad) {
          const canLoad = !d.blueprint && st?.state === 'idle';
          ui.artisanLoad.disabled = !canLoad;
          ui.artisanLoad.classList.toggle('primary', canLoad && !!candidateId);
          ui.artisanLoad.title = candidateId
            ? clean('一键投入【' + itemName(candidateId) + '】')
            : clean('适用原料：' + (st?.acceptedHint || ''));
        }
        if (ui.artisanCollect) {
          const canCollect = !d.blueprint && st?.state === 'ready';
          ui.artisanCollect.disabled = !canCollect;
          ui.artisanCollect.classList.toggle('active', canCollect);
          ui.artisanCollect.classList.toggle('primary', canCollect);
        }
      } else if (isPastoralFieldDevice(d.id) && !d.hostile) {
        if (Object.hasOwn(SPRINKLER_RADII, d.id)) {
          const coords = getSprinklerCoveredCoords(tx, ty, d.id);
          let tilledCount = 0, wateredCount = 0;
          for (const [cx, cy] of coords) {
            const plot = worldTile(world, cx, cy);
            if (!plot || (!plot.tilled && !plot.crop)) continue;
            tilledCount++;
            if (plot.watered || (plot.moisture || 0) >= 0.5) wateredCount++;
          }
          const clock = g.farm ?? g;
          const elapsed = Number.isFinite(clock?.sprinklerElapsed) ? clock.sprinklerElapsed : 0;
          const nextSec = Math.max(0, Math.ceil(SPRINKLER_INTERVAL_SEC - elapsed));
          if (!this.changed('inspector', [hp, d.blueprint, d.buildProgress, tilledCount, wateredCount, nextSec].join('|'))) return;
          header(name, location + ' · 耐久 ' + hp, d.blueprint ? '施工中' : '自动灌溉', d.blueprint ? 'idle' : 'ok');
          this.row('灌溉范围', (SPRINKLER_LABELS[d.id] || (coords.length + ' 格')) + ' · 覆盖灵田 ' + tilledCount + '/' + coords.length + ' 格');
          this.row('喷灌周期', d.blueprint ? '竣工后生效' : ('约 ' + nextSec + ' 秒后润泽（破晓全灌）'), d.blueprint ? 0 : Math.min(1, elapsed / SPRINKLER_INTERVAL_SEC));
          this.row('润湿状态', tilledCount ? ('已润湿 ' + wateredCount + '/' + tilledCount + ' 格') : '周边暂未开垦灵田');
          this.row('用途', def.desc || '自动灌溉周边灵田');
        } else {
          const r = PASTORAL_BUILDINGS.scarecrow_ward?.wardRadius || 8;
          let protectedCrops = 0;
          for (let dy = -r; dy <= r; dy++) {
            for (let dx = -r; dx <= r; dx++) {
              const crop = worldTile(world, tx + dx, ty + dy)?.crop;
              if (crop && !crop.withered) protectedCrops++;
            }
          }
          if (!this.changed('inspector', [hp, d.blueprint, d.buildProgress, protectedCrops].join('|'))) return;
          header(name, location + ' · 耐久 ' + hp, d.blueprint ? '施工中' : '镇田护禾', d.blueprint ? 'idle' : 'ok');
          this.row('镇护范围', '半径 ' + r + ' 格（' + (r * 2 + 1) + '×' + (r * 2 + 1) + '）');
          this.row('庇护灵植', protectedCrops + ' 株 · 成熟收获额外 +1 份');
          this.row('耐久', hp, d.hp / (d.maxHp || def.hp || 150));
          this.row('用途', def.desc || '驱散鸟兽并提升田产');
        }
      } else {
        const regInsp = !d.hostile ? CoreRegistry.getRegisteredBuildingInspectorInfo(g, d, sel) : null;
        if (regInsp) {
          const regRows = Array.isArray(regInsp.rows) ? regInsp.rows : [];
          const regSig = [
            hp,
            d.blueprint,
            d.buildProgress,
            regInsp.statusText || '',
            regInsp.statusTone || '',
            ...regRows.map((r) => `${r.label}:${r.value}:${r.progress ?? ''}`),
          ].join('|');
          if (!this.changed('inspector', regSig)) return;
          header(
            name,
            location + ' · 耐久 ' + hp,
            d.blueprint ? '施工中' : (regInsp.statusText || '运行中'),
            d.blueprint ? 'idle' : (regInsp.statusTone || 'ok')
          );
          for (const r of regRows) {
            if (r && r.label) this.row(r.label, r.value ?? '', r.progress);
          }
          if (def.powerUse || def.powerGen) {
            const diag = getMachineDiagnostics(g, world, tile);
            this.row(
              '供电',
              (def.powerUse ? fmt(diag.powerActual) + ' / ' + fmt(diag.powerNeed) + ' kW' : '免耗电') +
                (def.powerGen ? ' · 发电 +' + def.powerGen + ' kW' : '')
            );
          }
          this.row('用途', def.desc || '');
          return;
        }
        const diag = getMachineDiagnostics(g, world, tile);
        const { status, statusLabel, recipe, progress, powerActual, powerNeed, readyOutput, inputBins, outputDir, targetName, throughputPerMin } = diag;
        const p = d.production;
        const mode = FEED_LABELS[p?.feedMode || 'hybrid'];
        const next = d.id === 'assembler' ? getAssemblerRecipe(d.recipeIdx) : null;
        const percentDone = percent(progress);
        const active = p?.activeJob?.inputs || {};
        const needs = recipe?.inputs || {};
        const keys = new Set([...Object.keys(active), ...Object.keys(inputBins), ...Object.keys(needs)]);
        const inputs = [...keys].map(id => {
          const held = (active[id] || 0) + (inputBins[id] || 0);
          return itemName(id) + ' ' + held + (needs[id] ? '/' + needs[id] : '');
        }).join('、') || (d.inputItem ? itemName(d.inputItem) : '空');
        const outputs = readyOutput ? itemName(readyOutput.item) + '×' + readyOutput.count : '空';
        const nextLabel = next && recipe && recipe.id !== next.id ? ' · 已选 ' + next.label : '';
        if (!this.changed('inspector', [hp, status, mode, recipe?.label, nextLabel, percentDone, powerActual, inputs, outputs,
          outputDir, targetName, throughputPerMin, this.state.logisticsOverlay, d.blueprint, d.buildProgress].join('|'))) return;
        header(name, location + ' · 耐久 ' + hp, d.blueprint ? '施工中' : d.hostile ? '敌方' : statusLabel, d.hostile ? 'critical' : status);
        if (isIndustrial(def)) {
          this.row('配方', (recipe?.label || (d.blueprint ? '施工' : '待命')) + nextLabel + '  ' + percentDone + '%', progress);
          this.row('供电', fmt(powerActual) + ' / ' + fmt(powerNeed) + ' kW' + (def.powerGen ? ' · 发电 +' + def.powerGen + ' kW' : '') + (ui.feed ? ' · ' + mode + '供料' : ''));
          this.row('原料 / 成品', inputs + ' / ' + outputs);
          this.row('输出', DIR[outputDir] + ' → ' + targetName + ' · ' + throughputPerMin + '/分');
          ui.overlay?.classList.toggle('active', this.state.logisticsOverlay);
          if (ui.survey) {
            show(ui.survey, !recipe && !d.blueprint);
            if (recipe) ui.plan?.remove();
          }
        } else {
          this.row('耐久', hp, d.hp / (d.maxHp || def.hp || 100));
          if (ResearchSystem.isResearchBenchId(d.id)) {
            const bDef = ResearchSystem.RESEARCH_BENCH_DEFS[d.id];
            const stR = ResearchSystem.ensureResearchState(g);
            const info = stR?.activeTechId ? ResearchSystem.getResearchProgressInfo(g, stR.activeTechId) : null;
            this.row('研究阶位', `最高支持第 ${(bDef?.maxEra ?? 1) + 1} 纪 · 速率 ×${(bDef?.speedMult || 1).toFixed(2)}`);
            if (info) {
              this.row('当前课题', `${info.tech.name} (${info.pct}%)`, info.pct / 100);
            } else {
              this.row('当前课题', '尚未选定（点击「切换星轨课题」）');
            }
            const workers = (stR?.activeResearchers || []).filter(r => r.tx === tx && r.ty === ty).map(r => r.name);
            this.row('台前研习', workers.length ? workers.join('、') : '空闲（靠近按 F 或等待门人入驻）');
          } else if (d.id === 'butcher_table') {
            const sum = Ranching.getHeldCarcassSummary ? Ranching.getHeldCarcassSummary(g) : null;
            const heldTxt = sum?.total > 0
              ? Object.entries(sum.byId).filter(([, n]) => n > 0).map(([cid, n]) => `${itemName(cid)}×${n}`).join(' · ')
              : '暂无猎物尸体';
            this.row('待分解尸体', heldTxt);
          } else if (d.id === 'mech_lever') {
            const links = Array.isArray(d.linkedTargets) ? d.linkedTargets : (d.linkedTarget ? [d.linkedTarget] : []);
            this.row('机关状态', d.pulled ? '已拉下（启动）' : '复位（待命）');
            this.row('连动目标', links.length ? links.map(lt => `(${lt.tx}, ${lt.ty})`).join(' · ') : '未绑定');
          } else if (d.id === 'drawbridge') {
            this.row('桥体状态', d.raised ? '已升起（封锁通道）' : '已放下（允许通行）');
          } else if (d.id === 'magma_smelter' || d.id === 'magma_forge') {
            const nearMagma = DwarfFortress.isAdjacentToMagma(world, tx, ty, def.sizeW || 1, def.sizeH || 1);
            this.row('地热供能', nearMagma ? '岩浆连通 · 免燃料 2× 速' : '未邻接岩浆池');
            if (Array.isArray(d.magmaQueue) && d.magmaQueue.length > 0) {
              this.row('当前队列', `${d.magmaQueue[0].recipeId}（共 ${d.magmaQueue.length} 项）`, d.magmaQueue[0].progress || 0);
            }
          }
          if (powerNeed) this.row('供电', fmt(powerActual) + ' / ' + powerNeed + ' kW');
          if (def.dmg) this.row('伤害 / 射程', def.dmg + ' / ' + def.range);
          this.row('用途', def.desc || '宗门设施');
        }
      }
    } else if (kind === 'crop' || kind === 'tile') {
      const crop = kind === 'crop' ? d : tile?.crop;
      const def = CROPS[crop?.id];
      const moist = percent(tile?.moisture ?? (tile?.watered ? 1 : 0));
      const growth = percent(crop?.growth / (crop?.maxGrowth || def?.growTime || 1));
      if (!this.changed('inspector', [moist, growth, crop?.quality, crop?.stage, tile?.tilled, tile?.ground, tile?.resource?.reserves].join('|'))) return;
      const stage = { seed: '种子', seedling: '幼苗', sprout: '萌芽', growing: '生长', establishing: '扎根', drying: '排干', mature: '成熟', ripe: '可收获' }[crop?.stage] || (growth >= 100 ? '可收获' : '生长中');
      header(def?.name || (tile?.tilled ? '灵田' : '地块'), location, def ? stage : tile?.watered ? '湿润' : '地貌', 'idle');
      this.row('土壤水分', moist + '%', moist / 100);
      if (def) {
        const forecast = forecastHarvest(tile);
        this.row('生长进度', growth + '%', growth / 100);
        this.row('预计产量', itemName(def.yieldItem) + ' × ' + (forecast?.quantity ?? (def.yieldMin + '–' + def.yieldMax)));
        this.row('田间管理', forecast?.nextAction || (growth >= 100 ? '收获' : '等待生长'));
      } else {
        this.row('地表', GROUND_LABELS[tile?.ground] || tile?.ground || '未知');
        if (tile?.engraving || tile?.engraved) this.row('浮雕铭文', tile.engraving || tile.engraved?.text || '历史浮雕');
        this.row('资源', tile?.resource?.name || itemName(tile?.resource?.item) || '无');
        this.row('储量', tile?.resource?.reserves ?? '无');
      }
    } else if (kind === 'beast') {
      if (ui.beastTamed !== !!d.tamed) {
        this.mountInspector(sel);
        return this.renderInspector();
      }
      const sid = speciesOf(d), sp = BEAST_SPECIES[sid] || {};
      const sexTxt = d.sex === 'F' ? '母' : d.sex === 'M' ? '公' : '';
      const juvenile = d.ageStage === 'juvenile';
      const ageTxt = juvenile ? '幼崽' : '成年';
      const maxHp = d.maxHp || sp.hp || 100;
      const layoutKey = [d.tamed ? 1 : 0, juvenile ? 1 : 0, d.sex === 'F' && Number(d.pregnantProgress) > 0 ? 1 : 0, sp.productId && !juvenile ? 1 : 0].join('');
      if (ui.beastLayout !== layoutKey) {
        ui.beastLayout = layoutKey;
        ui.body.replaceChildren();
        ui.rows = {};
      }
      if (!d.tamed) {
        const sig = [hp, d.markedForHunt, d.hostileRevenge, sexTxt, juvenile, number(d.tameProgress ?? d.tame), d.knockedOut].join('|');
        if (!this.changed('inspector', sig)) return;
        header(d.name || sp.name || '野生灵兽', '野生 · ' + [sp.name, sexTxt, ageTxt].filter(Boolean).join(' · '),
          d.hostileRevenge ? '反扑中' : d.markedForHunt ? '已标记狩猎' : d.knockedOut ? '晕厥' : '野生',
          d.hostileRevenge ? 'critical' : d.markedForHunt ? 'warn' : 'idle');
        this.row('气血', hp, d.hp / maxHp);
        this.row('狩猎所得', lootText(sp.huntLoot) || '—');
        this.row('脾性', Number(sp.revengeChance) > 0 ? '受击 ' + Math.round(sp.revengeChance * 100) + '% 反扑' : '温顺 · 受惊逃散');
        this.row('驯服偏好', (sp.food ? itemName(sp.food) : '—') + (sp.tameMode === 'knockout' ? ' · 需先击晕' : ''));
        if (ui.hunt) {
          label(ui.hunt, d.markedForHunt ? '取消狩猎' : '标记狩猎');
          ui.hunt.classList.toggle('primary', !d.markedForHunt);
          ui.hunt.setAttribute('aria-pressed', String(!!d.markedForHunt));
        }
      } else {
        const pct = v => percent(Number(v) || 0);
        const pen = d.penMarkerKey ? (() => { const [px, py] = String(d.penMarkerKey).split(',').map(Number); return this.penInfo(px, py); })() : null;
        const pregnant = d.sex === 'F' && Number(d.pregnantProgress) > 0;
        const sig = [hp, sexTxt, juvenile, pct(d.growthProgress), pct(d.pregnantProgress), pct(d.productProgress), number(d.hunger), d.penMarkerKey, pen?.enclosed].join('|');
        if (!this.changed('inspector', sig)) return;
        const hungry = Number(d.hunger) < 25;
        header(d.name || sp.name || '灵兽', [sp.name, sexTxt, ageTxt].filter(Boolean).join(' · '),
          hungry ? '饥饿' : pregnant ? '怀孕中' : juvenile ? '成长中' : (sp.productId && pct(d.productProgress) >= 100 ? '可产出' : '已驯服'),
          hungry ? 'warn' : 'ok');
        this.row('气血', hp, d.hp / maxHp);
        if (juvenile) this.row('成长', pct(d.growthProgress) + '%', Number(d.growthProgress) || 0);
        if (pregnant) this.row('怀孕', pct(d.pregnantProgress) + '%', Number(d.pregnantProgress) || 0);
        if (sp.productId && !juvenile) this.row('产出 · ' + itemName(sp.productId), pct(d.productProgress) + '%', Number(d.productProgress) || 0);
        this.row('饱食', number(d.hunger) + ' / 100', (Number(d.hunger) || 0) / 100);
        this.row('牧场', pen ? (pen.enclosed ? '闭合牧场 · ' + number(pen.tileCount ?? pen.area ?? pen.tiles?.length) + ' 格' : '围栏未闭合') : (sp.penAnimal ? '未入栏' : '随行灵兽'));
      }
    } else {
      const target = d.activeOrder?.target || d.focusBuilding || d.target || d.draftOrder;
      const goal = target?.name || target?.enemy?.name || (target?.tx != null ? '地块 ' + target.tx + ', ' + target.ty : '无');
      const ammo = d.loadout?.ammo ?? d.ammo ?? '无', damage = d.dmg ?? d.damage ?? d.atk ?? 0;
      if (!this.changed('inspector', [hp, damage, ammo, goal, d.name, d.state, d.range].join('|'))) return;
      header(d.name || (kind === 'enemy' ? '敌军' : '攻城器械'), d.state || '战斗中', kind === 'enemy' ? '敌方' : '我方', kind === 'enemy' ? 'critical' : 'ok');
      this.row('气血', hp, d.hp / (d.maxHp || 100));
      this.row('伤害 / 射程', damage + ' / ' + (d.range ?? '近战'));
      this.row('弹药', ammo);
      this.row('目标', goal);
    }
  }

  toggleArchitect(cat) {
    if (this.state.architectOpen && (!cat || (CATEGORY_ALIAS[cat] || cat) === this.state.architectCategory)) {
      return this.closeArchitect(false);
    }
    return this.openArchitect(cat);
  }

  openArchitect(cat) {
    const g = this.game, s = this.state;
    if (layer(g) === 'siege' || !unlocked(g, 'build')) return false;
    cat = CATEGORY_ALIAS[cat] || cat || s.architectCategory;
    if (!Object.hasOwn(CATEGORIES, cat) || !this.categoryAllowed(cat)) cat = 'basic';
    if (s.architectCategory !== cat) {
      s.architectSearch = '';
      s.hoveredBuildId = null;
      if (g.activeZoneTool) g.clearBuildSelection?.();
    }
    s.architectOpen = true;
    s.architectCategory = cat;
    s.zoneSubMode = cat === 'zones';
    s.orderSubMode = cat === 'orders';
    g.ui?._justUnlocked?.delete('arch:' + cat);
    if ((s.zoneSubMode || s.orderSubMode) && g.buildSelection) g.clearBuildSelection?.();
    this.update();
    return true;
  }

  closeArchitect(cancel) {
    this.state.architectOpen = this.state.zoneSubMode = this.state.orderSubMode = false;
    if (typeof document !== 'undefined' && this.drawer && document.activeElement && this.drawer.contains(document.activeElement)) {
      try { document.activeElement.blur(); } catch (_) {}
    }
    if (cancel) {
      if (this.game.clearBuildSelection) this.game.clearBuildSelection();
      else this.game.buildSelection = this.game.activeZoneTool = this.game.activeOrderTool = null;
    }
    this.update();
    return false;
  }

  categoryAllowed(cat) {
    const g = this.game;
    if ((cat === 'factory' || cat === 'blueprints') && (layer(g) !== 'surface' || !canUseFactory(g))) return false;
    if (cat === 'orders' && layer(g) !== 'surface') return false;
    if (cat === 'zones' && layer(g) !== 'surface') return false;
    if (typeof g.isUiEntryVisible === 'function' && (cat === 'farming' || cat === 'defense' || cat === 'factory' || cat === 'blueprints')) {
      return g.isUiEntryVisible('arch:' + cat);
    }
    return true;
  }

  mountDrawer() {
    const rail = element(this.drawer, 'ch-arch-cats');
    this.categories = {};
    for (const [cat, name] of Object.entries(CATEGORIES)) {
      const btn = button(rail, 'ch-arch-cat-btn', name, () => this.openArchitect(cat));
      btn.dataset.category = cat;
      this.categories[cat] = btn;
    }
    const demolish = button(rail, 'ch-btn danger sm', '拆除工具', () => {
      this.game.clearBuildSelection?.();
      this.game.buildSelection = '__demolish__';
      this.update();
    });
    demolish.style.margin = 'auto 5px 5px';
    const center = element(this.drawer, 'ch-arch-center');
    const top = element(center, 'ch-arch-top');
    this.search = element(top, 'ch-arch-search', null, 'input');
    this.search.type = 'search';
    this.search.placeholder = '搜索建筑或蓝图';
    this.search.setAttribute('aria-label', '搜索建筑或蓝图');
    this.search.addEventListener('input', e => this.dispatch({ type: 'SET_ARCHITECT_SEARCH', value: e.target.value }));
    this.zoneTitle = element(top, 'ch-res-title', '拖动地图划定范围');
    const wrap = element(center, 'ch-arch-grid-wrap');
    this.grid = element(wrap, 'ch-arch-grid');
    this.buildButtons = new Map();
    this.mountZones(wrap);
    this.mountOrders(wrap);
    const detail = element(this.drawer, 'ch-arch-detail');
    const head = element(detail, 'ch-arch-detail-head');
    this.detailName = element(head, 'ch-arch-detail-name');
    const close = button(head, 'ch-close-btn', '', () => this.closeArchitect(true));
    close.setAttribute('aria-label', '关闭营造');
    this.icon(close, 'close');
    this.detailBody = element(detail, 'ch-arch-detail-body');
    this.detailFoot = element(detail, 'ch-arch-detail-foot');
    this.detailFoot.style.fontSize = '11px';
  }

  mountZones(parent) {
    this.zones = element(parent, 'ch-zone-tools');
    const toolbar = element(this.zones, 'zone-toolbar');
    toolbar.dataset.lsZoneToolbar = '1';
    toolbar.style.cssText = 'display:flex;gap:3px;flex-wrap:wrap;position:static;transform:none;padding:3px';
    this.zoneButtons = {};
    for (const kind of [...Object.keys(ZONE_DEFS), 'clear']) {
      const b = button(toolbar, 'ch-btn sm zone-btn', ZONE_DEFS[kind]?.name || '清除', () => this.chooseZone(kind));
      b.dataset.zone = kind;
      this.zoneButtons[kind] = b;
    }
    const select = (name, fn) => {
      const row = element(this.zones, 'ch-insp-row', name, 'label');
      const input = element(row, 'ch-arch-search', null, 'select');
      input.setAttribute('aria-label', name);
      input.addEventListener('change', fn);
      return input;
    };
    this.zoneSelect = select('编辑区域', e => {
      this.zoneId = e.target.value;
      this.update();
    });
    this.cropSelect = select('种植作物', e => {
      const g = this.game;
      g.activeZoneCropId = e.target.value;
      const zone = this.currentZone();
      if (zone?.kind === 'growing') setGrowingZoneCrop(g, zone.id, e.target.value);
      this.update();
    });
    this.cropRow = this.cropSelect.parentElement;
    for (const [id, crop] of Object.entries(CROPS)) element(this.cropSelect, '', crop.name, 'option').value = id;
    this.stockpileSection = element(this.zones, 'ch-stockpile-section');
    const spHead = element(this.stockpileSection, 'ch-stockpile-head');
    element(spHead, 'ch-arch-desc', '储存区允许收纳');
    this.stockpilePrioBtn = button(spHead, 'ch-btn sm', '储存优先级：普通 (2)', () => {
      const zone = this.currentZone();
      if (zone?.kind === 'stockpile') {
        if (isCoopGuest(this.game)) {
          NetAuthority.dispatchCommand(this.game, 'fusion:set_stockpile_priority', { zoneId: zone.id, cycle: true }, {
            onAck: () => this.update(),
          });
          return;
        }
        cycleStockpilePriority(this.game, zone.id);
        this.update();
      }
    });
    const filters = element(this.stockpileSection, 'ch-stockpile-filters');
    filters.style.cssText = 'display:grid;gap:3px;grid-template-columns:repeat(4,minmax(0,1fr))';
    this.filters = {};
    for (const cat of ITEM_CATEGORY_ORDER) {
      const b = button(filters, 'ch-btn sm', ITEM_CATEGORY_META[cat].label, () => {
        const zone = this.currentZone();
        if (zone?.kind === 'stockpile') toggleStockpileCategory(this.game, zone.id, cat);
        else {
          const allowed = new Set(this.game.activeStockpileCategories || ITEM_CATEGORY_ORDER);
          if (!allowed.delete(cat)) allowed.add(cat);
          this.game.activeStockpileCategories = [...allowed];
        }
        this.update();
      });
      b.dataset.category = cat;
      this.filters[cat] = b;
    }
  }

  currentZone() {
    return (this.game.colony?.zones || []).find(z => String(z.id) === this.zoneId);
  }

  getZoneOptions(kind = this.game.activeZoneTool) {
    if (kind === 'stockpile') return { allowedCategories: [...(this.game.activeStockpileCategories || ITEM_CATEGORY_ORDER)] };
    if (kind === 'growing') return { cropId: this.game.activeZoneCropId || 'rice' };
    return {};
  }

  chooseZone(kind) {
    const g = this.game;
    if (layer(g) !== 'surface' || (!Object.hasOwn(ZONE_DEFS, kind) && kind !== 'clear')) return;
    this.zoneId = '';
    const opts = this.getZoneOptions(kind);
    if (g.setZoneTool) g.setZoneTool(kind, opts);
    else { g.buildSelection = null; g.activeZoneTool = kind; }
    this.update();
  }

  renderZones() {
    const g = this.game, kinds = this.zoneButtons;
    const zones = (g.colony?.zones || []).filter(z => z.kind === 'growing' || z.kind === 'stockpile');
    if (this.changed('zoneList', JSON.stringify(zones.map(z => [z.id, z.kind, z.tiles?.length])))) {
      this.zoneSelect.replaceChildren();
      element(this.zoneSelect, '', '新划区域', 'option').value = '';
      for (const z of zones) {
        const numMatch = String(z.id || '').match(/(\d+)$/);
        const shortId = numMatch ? `#${numMatch[1]}` : `#${zones.indexOf(z) + 1}`;
        const text = `${ZONE_DEFS[z.kind].name} ${shortId} · ${z.tiles?.length || 0}格`;
        element(this.zoneSelect, '', text, 'option').value = z.id;
      }
      if (!this.currentZone()) this.zoneId = '';
    }
    const z = this.currentZone();
    const allowed = z?.kind === 'stockpile' ? z.allowedCategories : g.activeStockpileCategories;
    const crop = z?.kind === 'growing' ? z.cropId : g.activeZoneCropId;
    const key = z?.kind || g.activeZoneTool;
    const spPrio = z?.kind === 'stockpile' ? getStockpilePriority(g, z.id) : 2;
    if (!this.changed('zones', [this.zoneId, key, crop, spPrio, (allowed || ITEM_CATEGORY_ORDER).join('/')].join('|'))) return;
    if (this.cropRow) show(this.cropRow, key === 'growing' || !key);
    if (this.stockpileSection) show(this.stockpileSection, key === 'stockpile' || !key);
    if (this.stockpilePrioBtn) {
      const isStock = z?.kind === 'stockpile';
      this.stockpilePrioBtn.disabled = !isStock;
      label(this.stockpilePrioBtn, isStock ? `优先级：${STOCKPILE_PRIORITY_LABELS[spPrio] || '普通'} (${spPrio})` : '选中储存区调优先级');
    }
    this.zoneSelect.value = this.zoneId || '';
    this.cropSelect.value = crop || 'rice';
    for (const [kind, b] of Object.entries(kinds)) b.classList.toggle('active', key === kind);
    for (const [cat, b] of Object.entries(this.filters)) {
      const on = (allowed || ITEM_CATEGORY_ORDER).includes(cat);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    }
    label(this.detailName, ZONE_DEFS[key]?.name || (key === 'clear' ? '清除区域' : '划区统筹'));
    label(this.detailBody, ZONE_DEFS[key]?.desc || (key === 'clear' ? '在地图上拖选范围以清除区域规划。' : '选择区域工具，在地图上拖动框选。也可以编辑已划定的种植区和储存区。'));
    label(this.detailFoot, '[右键/Esc] 取消');
  }

  catalog() {
    const g = this.game, cat = this.state.architectCategory;
    if (cat === 'blueprints') {
      const entries = [{ id: '__capture_bp__', name: '框选蓝图', desc: '在地图上框选现有产线，保存为可旋转的蓝图。' }];
      for (const st of Object.values(FACTORY_STAMPS)) entries.push({ ...st, id: '__stamp__:' + st.id, cost: st.totalCost });
      for (const bp of g.customBlueprints || []) entries.push({ ...bp, id: '__custom_bp__:' + bp.id,
        desc: '自定义产线蓝图，共 ' + bp.items.length + ' 座设施。', cost: computeBlueprintCost(bp.items) });
      return entries;
    }
    const industry = layer(g) === 'surface' && canUseFactory(g);
    const hasSearch = Boolean((this.state.architectSearch || '').trim());
    const tier = (cat === 'basic' && !hasSearch && typeof g.getUiBuildTier === 'function')
      ? g.getUiBuildTier()
      : 3;
    return Object.values(BUILDINGS).filter(b => {
      if (b.hostileOnly || (b.minUnlock && !unlocked(g, b.minUnlock)) || (isIndustrial(b) && !industry)) return false;
      if (cat === 'basic') {
        if (!['survival', 'colony', 'wonder'].includes(b.cat)) return false;
        if (tier < 3 && b.cat === 'wonder') return false;
        if (tier === 0) {
          if (STARTER_BASIC_BLDGS.has(b.id)) return true;
          if (TIER2_GRAND_BLDGS.has(b.id) || b.id === 'mine_shaft') return false;
          const totalCost = Object.values(b.cost || {}).reduce((s, n) => s + (Number(n) || 0), 0);
          return b.cat === 'survival' && !b.reqTech && totalCost <= 30;
        }
        if (tier === 1 && TIER2_GRAND_BLDGS.has(b.id)) return false;
        return true;
      }
      return b.cat === cat;
    });
  }

  techNeeded(def) {
    if (dev(this.game)) return '';
    const defs = def.items ? [def, ...def.items.map(it => BUILDINGS[it.id])] : [def];
    if (defs.some(b => b?.minUnlock && !unlocked(this.game, b.minUnlock))) return '前置营造权限';
    const id = defs.find(b => b?.reqTech && !this.game.hasTech?.(b.reqTech))?.reqTech;
    return id ? TECHS.find(t => t.id === id)?.name || id : '';
  }

  chooseBuild(id) {
    const g = this.game, def = this.catalog().find(d => d.id === id);
    if (!def || !this.categoryAllowed(this.state.architectCategory) || !unlocked(g, 'build') || layer(g) === 'siege') return;
    this.state.hoveredBuildId = id;
    const needed = this.techNeeded(def);
    if (needed) {
      g.toast?.('需先研究' + needed, 'warn');
      this.update();
      return;
    }
    g.clearBuildSelection?.();
    g.activeZoneTool = null;
    if (id === '__capture_bp__') g.startBlueprintCaptureMode?.();
    else if (id.startsWith('__custom_bp__:')) g.selectCustomBlueprint?.(id.slice('__custom_bp__:'.length));
    else g.buildSelection = id;
    this.update();
  }

  mountOrders(parent) {
    this.ordersPanel = element(parent, 'ch-zone-tools');
    const bar = element(this.ordersPanel, 'zone-toolbar');
    bar.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;position:static;transform:none;padding:4px';
    this.orderButtons = {};
    for (const [id, def] of Object.entries(ColonySim.ORDER_TOOLS)) {
      const btn = button(bar, 'ch-btn sm', def.name, () => this.chooseOrderTool(id));
      btn.dataset.orderTool = id;
      btn.style.borderLeft = `3px solid ${def.color}`;
      this.orderButtons[id] = btn;
    }
    this.orderClearBtn = button(this.ordersPanel, 'ch-btn sm danger', '清除当前指令工具', () => this.chooseOrderTool(null));
    this.orderClearBtn.style.marginTop = '4px';
    show(this.ordersPanel, false);
  }

  chooseOrderTool(toolId) {
    const g = this.game;
    if (layer(g) !== 'surface') return;
    g.clearBuildSelection?.();
    g.activeZoneTool = null;
    g.activeOrderTool = toolId && ColonySim.ORDER_TOOLS[toolId] ? toolId : null;
    if (g.activeOrderTool) {
      const def = ColonySim.ORDER_TOOLS[g.activeOrderTool];
      g.toast?.(`已启用【${def.name}】：左键在地图上拖拽框选，右键或 Esc 退出`, 'good');
    }
    this.update();
  }

  renderOrders() {
    const g = this.game;
    const active = g.activeOrderTool || null;
    if (!this.changed('orders', String(active))) return;
    for (const [id, btn] of Object.entries(this.orderButtons || {})) {
      btn.classList.toggle('active', active === id);
      btn.setAttribute('aria-pressed', String(active === id));
    }
    const def = active ? ColonySim.ORDER_TOOLS[active] : null;
    label(this.detailName, def?.name || '指令框选');
    label(this.detailBody, def?.desc || '选择采矿、砍伐、收获、狩猎、拆除或解禁指令，在地图上拖拽框选即可批量下令，门人将按优先级自动执行。');
    label(this.detailFoot, '[左键拖拽框选]  [右键/Esc] 取消');
  }

  renderDrawer() {
    const s = this.state, g = this.game;
    show(this.drawer, s.architectOpen);
    if (!s.architectOpen) return;
    if (!this.categoryAllowed(s.architectCategory)) {
      s.architectCategory = 'basic';
      s.zoneSubMode = false;
      s.orderSubMode = false;
    }
    const cat = s.architectCategory;
    s.zoneSubMode = cat === 'zones';
    s.orderSubMode = cat === 'orders';
    for (const [key, btn] of Object.entries(this.categories)) {
      show(btn, this.categoryAllowed(key));
      btn.classList.toggle('active', cat === key);
      btn.classList.toggle('just-unlocked', Boolean(g.isUiJustUnlocked?.('arch:' + key)));
    }
    const subMode = s.zoneSubMode || s.orderSubMode;
    show(this.grid, !subMode);
    show(this.search, !subMode);
    show(this.zoneTitle, subMode);
    show(this.zones, s.zoneSubMode);
    show(this.ordersPanel, s.orderSubMode);
    if (this.search.value !== s.architectSearch) this.search.value = s.architectSearch;
    if (s.zoneSubMode) {
      label(this.zoneTitle, '拖动地图划定区域');
      delete this.lastSig.detail;
      this.renderZones();
      return;
    }
    if (s.orderSubMode) {
      label(this.zoneTitle, '拖动地图批量下达指令');
      delete this.lastSig.detail;
      this.renderOrders();
      return;
    }
    delete this.lastSig.zones;
    delete this.lastSig.orders;
    const search = s.architectSearch.trim().toLowerCase();
    const list = this.catalog().filter(d => !search || (d.name + ' ' + d.id).toLowerCase().includes(search));
    const key = cat + '|' + list.map(b => b.id + '/' + b.name).join('|');
    if (this.changed('grid', key)) {
      this.grid.replaceChildren();
      this.buildButtons.clear();
      for (const def of list) {
        const btn = button(this.grid, 'ch-arch-tile', '', () => this.chooseBuild(def.id));
        btn.dataset.buildId = def.id;
        btn.title = clean(def.name);
        btn.style.cssText = 'min-height:58px;height:auto;min-width:0';
        this.sprite(element(btn, 'ch-arch-tile-ico'), def.id);
        const tag = element(btn, 'ch-arch-tile-tag', def.name);
        tag.style.cssText = 'white-space:normal;overflow:visible;overflow-wrap:anywhere;line-height:1.2;font-size:10px;color:inherit';
        const hover = () => {
          if (s.hoveredBuildId === def.id) return;
          s.hoveredBuildId = def.id;
          this.renderDetail(def);
        };
        btn.addEventListener('mouseenter', hover);
        btn.addEventListener('focus', hover);
        this.buildButtons.set(def.id, btn);
      }
    }
    for (const def of list) {
      const btn = this.buildButtons.get(def.id);
      const locked = !!this.techNeeded(def);
      const short = Object.entries(def.cost || {}).some(([id, n]) => number(g.inv?.[id]) < n);
      const active = g.buildSelection === def.id;
      const sig = [locked, short, active].join('/');
      if (btn.dataset.state === sig) continue;
      btn.dataset.state = sig;
      btn.classList.toggle('locked', locked);
      btn.classList.toggle('unaffordable', short);
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-disabled', String(locked));
      btn.setAttribute('aria-pressed', String(active));
    }
    this.renderDetail(list.find(d => d.id === s.hoveredBuildId) || list.find(d => d.id === g.buildSelection) || list[0]);
  }

  renderDetail(def) {
    const g = this.game;
    const cost = Object.entries(def?.cost || {}).map(([id, n]) => [id, n, number(g.inv?.[id])]);
    const needed = def && this.techNeeded(def);
    const rotKey = g.ui?._getKeybindLabel?.('rotateBuild', 'T') || 'T';
    if (!this.changed('detail', JSON.stringify([def?.id, def?.name, cost, needed, rotKey]))) return;
    label(this.detailName, def?.name || '没有匹配项');
    label(this.detailFoot, `[${rotKey}]旋转  [右键/Esc]取消`);
    if (!def) {
      label(this.detailBody, '更换搜索词或选择其他分类。');
      return;
    }
    const layout = JSON.stringify([def.id, def.name, cost.map(([id]) => id)]);
    if (this.detailId !== layout || !this.costRows?.isConnected) {
      this.detailId = layout;
      this.detailBody.replaceChildren();
      const meta = element(this.detailBody, 'ch-arch-meta-row');
      element(meta, 'ch-arch-meta-tag', (def.sizeW || def.width || 1) + '×' + (def.sizeH || def.height || 1));
      let gen = def.powerGen || 0, use = def.powerUse || 0;
      for (const part of def.items || []) {
        gen += BUILDINGS[part.id]?.powerGen || 0;
        use += BUILDINGS[part.id]?.powerUse || 0;
      }
      if (gen) element(meta, 'ch-arch-meta-tag power-gen', '发电 +' + gen + ' kW');
      if (use) element(meta, 'ch-arch-meta-tag power-use', '耗电 ' + use + ' kW');
      this.techLabel = element(this.detailBody, 'ch-arch-desc');
      element(this.detailBody, 'ch-arch-desc', (def.desc || '').replace(/按\s*T/g, '按 R'));
      this.costRows = element(this.detailBody, 'ch-cost-list');
      this.costViews = new Map();
      if (cost.length) element(this.costRows, 'ch-arch-desc', '材料 · 拥有 / 需要');
      for (const [id] of cost) {
        const row = element(this.costRows, 'ch-cost-row');
        element(row, 'ch-cost-name', itemName(id));
        this.costViews.set(id, { row, qty: element(row, 'ch-cost-qty ch-num') });
      }
    }
    label(this.techLabel, needed ? '需先研究' + needed : '');
    show(this.techLabel, !!needed);
    for (const [id, need, have] of cost) {
      const view = this.costViews.get(id);
      view.row.className = 'ch-cost-row ' + (have >= need ? 'ok' : 'short');
      label(view.qty, have + ' / ' + need);
    }
  }

  mountFunctions() {
    this.functionButtons = {};
    for (const [key, name, shortcut] of FUNCTIONS) {
      const btn = button(this.functions, 'ch-fn-btn', '', () => {
        this.game.ui?._justUnlocked?.delete(key);
        if (key === 'build') this.toggleArchitect();
        else if (key === 'zones') this.toggleArchitect('zones');
        else if (key === 'logistics') this.toggleLogisticsOverlay();
        else if (this.game.ui?.toggleModal) this.game.ui.toggleModal(key);
        else this.game.ui?.openModal?.(key);
      });
      btn.dataset.action = key;
      if (shortcut) btn.title = name + ' [' + shortcut + ']';
      this.sprite(btn, 'field_' + key, 24);
      element(btn, '', name, 'span');
      btn.setAttribute('aria-label', btn.title || name);
      if (key === 'colony') {
        this.wishButton = button(this.functions, 'ch-wish-counter', '', () => {
          const ui = this.game.ui;
          if (!ui) return;
          ui._selectedDiscipleId = null;
          ui.openModal('colony', 'lives');
        });
        show(this.wishButton, false);
      }
      if (shortcut) element(btn, '', '[' + shortcut + ']', 'kbd');
      this.functionButtons[key] = btn;
    }
  }

  toggleLogisticsOverlay() {
    if (!this.state.logisticsOverlay && !canUseFactory(this.game)) return false;
    this.game.logisticsOverlay = this.state.logisticsOverlay = !this.state.logisticsOverlay;
    this.update();
    return this.state.logisticsOverlay;
  }

  renderFunctions() {
    const g = this.game, s = this.state;
    const access = FUNCTIONS.map(([key]) => {
      const uiVis = typeof g.isUiEntryVisible === 'function' ? g.isUiEntryVisible(key) : true;
      if (key === 'logistics') return layer(g) === 'surface' && canUseFactory(g) && uiVis;
      if (key === 'zones') return layer(g) === 'surface' && unlocked(g, 'build') && uiVis;
      if (key === 'build' && layer(g) === 'siege') return false;
      return unlocked(g, key) && uiVis;
    });
    const pulses = FUNCTIONS.map(([key]) => Boolean(g.isUiJustUnlocked?.(key)));
    const offers = pendingSectLives(g);
    if (!this.changed('functions', [offers, s.architectOpen, s.zoneSubMode, s.logisticsOverlay, ...access, ...pulses].join('/'))) return;
    if (this.wishButton) {
      show(this.wishButton, offers > 0 && access[FUNCTIONS.findIndex(([k]) => k === 'colony')]);
      if (offers > 0) {
        label(this.wishButton, String(offers));
        this.wishButton.title = '门人心愿 · 待答复 ' + offers;
        this.wishButton.setAttribute('aria-label', this.wishButton.title);
      }
    }
    show(this.functions, access.some(Boolean));
    FUNCTIONS.forEach(([key], i) => {
      const btn = this.functionButtons[key];
      show(btn, access[i]);
      const active = key === 'logistics' ? s.logisticsOverlay : key === 'zones' ? s.zoneSubMode : key === 'build' && s.architectOpen && !s.zoneSubMode;
      btn.classList.toggle('active', active);
      btn.classList.toggle('just-unlocked', pulses[i]);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  // Timestamped calls come from the render loop (milliseconds). Actions
  // invalidate immediately. No layout reads or DOM resets on steady frames.
  update(now) {
    if (!this.root) return;
    if (Number.isFinite(now) && now >= this.lastUpdate && now - this.lastUpdate < 80) return;
    this.lastUpdate = now;
    if (this.game.running === false || isSpaceBattleActive(this.game) || isSecretRealmActive(this.game)) {
      for (const el of this.widgets) show(el, false);
      delete this.lastSig.functions;
      return;
    }
    if (layer(this.game) === 'siege' || !unlocked(this.game, 'build')) {
      this.state.architectOpen = this.state.zoneSubMode = false;
    }
    this.renderPortraits();
    this.renderResources();
    this.renderInspector();
    this.renderHoverTile();
    this.renderDrawer();
    this.renderFunctions();
    this.renderResonancePill();
    this.renderDepthBar();
  }

  renderHoverTile() {
    if (!this.hoverTileCard) return;
    const g = this.game;
    const ht = g.hoverTile;
    const validCoord = ht && Number.isFinite(ht.tx ?? ht.x) && Number.isFinite(ht.ty ?? ht.y);
    const hidden = Boolean(
      g.running === false
      || g.ui?.currentModal
      || g.activeEvent
      || g.npcDialogueOpen
      || layer(g) === 'siege'
      || !validCoord
    );
    if (hidden) {
      if (this.changed('hoverTile', 'HIDDEN')) show(this.hoverTileCard, false);
      return;
    }
    const tx = ht.tx ?? ht.x;
    const ty = ht.ty ?? ht.y;
    const tile = worldTile(currentWorld(g), tx, ty);
    if (!tile) {
      if (this.changed('hoverTile', 'NONE')) show(this.hoverTileCard, false);
      return;
    }
    const anchor = getBuildingAnchorTile(currentWorld(g), tile);
    const b = anchor?.building || tile.building;
    const parts = [GROUND_LABELS[tile.ground] || '灵域地表', `(${tx},${ty})`];
    if (b) {
      parts.push(BUILDINGS[b.id]?.name || b.id);
    } else if (tile.crop) {
      const cDef = CROPS[tile.crop.id];
      const pct = percent(tile.crop.growth / (tile.crop.maxGrowth || cDef?.growTime || 1));
      parts.push(`${cDef?.name || '灵植'} ${pct}%`);
    } else if (tile.resource) {
      const rName = tile.resource.name || itemName(tile.resource.item);
      parts.push(tile.resource.reserves ? `${rName} ×${tile.resource.reserves}` : rName);
    } else if (tile.tilled) {
      const moist = percent(tile.moisture ?? (tile.watered ? 1 : 0));
      parts.push(`灵田 · 水分 ${moist}%`);
    } else if (tile.ground === 'stone_floor' || tile.isCourtyard) {
      parts.push('平整步道');
    }
    const text = parts.join(' · ');
    if (this.changed('hoverTile', text)) {
      label(this.hoverTileCard, text);
      show(this.hoverTileCard, true);
    }
  }

  renderDepthBar() {
    if (!this.depthBar) return;
    const g = this.game;
    const curLayer = layer(g);
    const inUnderground = curLayer === 'cavern' || curLayer === 'cavern_z2' || curLayer === 'cavern_z3';
    const fState = DwarfFortress.ensureFortressState(g);
    const hasStair = Boolean(
      inUnderground
      || (fState && ((fState.activeDepth || 0) < 0 || Object.keys(fState.stairs || {}).length > 0))
      || (g.worlds?.surface?.buildingIndex && Array.from(g.worlds.surface.buildingIndex.values()).some(t => t?.building?.id === 'spiral_stair' && !t.building.blueprint))
    );
    const visible = curLayer !== 'siege' && hasStair;
    show(this.depthBar, visible);
    if (!visible) return;
    const curZ = curLayer === 'surface' ? 0 : (curLayer === 'cavern' ? -1 : (curLayer === 'cavern_z2' ? -2 : -3));
    if (!this.changed('depthBar', `${curZ}:${Object.keys(fState?.stairs || {}).length}`)) return;
    for (const [zStr, btn] of Object.entries(this.depthButtons || {})) {
      const z = Number(zStr);
      btn.classList.toggle('active', z === curZ);
      btn.setAttribute('aria-pressed', String(z === curZ));
    }
  }

  renderResonancePill() {
    if (!this.resonancePill) return;
    const g = this.game;
    const mods = getFusionStatModifiers(g);
    const res = mods?.resonance || null;
    const lowSan = Boolean(mods?.lowSanityEdge);
    const visible = Boolean((res || lowSan) && g.running !== false && !g.ui?.currentModal && layer(g) !== 'siege');
    const sig = `${visible ? 1 : 0}|${res?.id || ''}|${lowSan ? 1 : 0}`;
    if (!this.changed('resonancePill', sig)) return;
    show(this.resonancePill, visible);
    if (!visible) return;
    const parts = [];
    if (res) parts.push(`<span class="ch-reso-name">${res.name}</span>`);
    if (lowSan) parts.push('<span class="ch-reso-name warn">心魔淬锋 · 暴击 +8% · 暴伤 +25%</span>');
    this.resonancePill.innerHTML = parts.join('<span class="ch-reso-sep"> · </span>');
  }

  // Union of clipped widget rectangles, in CSS pixels. Only requested by QA.
  getOcclusionArea() {
    if (!this.root) return 0;
    const rects = this.widgets.filter(el => !el.hidden).map(el => el.getBoundingClientRect()).map(r => ({
      l: Math.max(0, r.left), t: Math.max(0, r.top),
      r: Math.min(window.innerWidth, r.right), b: Math.min(window.innerHeight, r.bottom),
    })).filter(r => r.r > r.l && r.b > r.t);
    const xs = [...new Set(rects.flatMap(r => [r.l, r.r]))].sort((a, b) => a - b);
    let area = 0;
    for (let i = 1; i < xs.length; i++) {
      const strip = rects.filter(r => r.l < xs[i] && r.r > xs[i - 1]).sort((a, b) => a.t - b.t);
      let bottom = 0;
      for (const r of strip) {
        area += Math.max(0, r.b - Math.max(bottom, r.t)) * (xs[i] - xs[i - 1]);
        bottom = Math.max(bottom, r.b);
      }
    }
    return Math.round(area);
  }
}
